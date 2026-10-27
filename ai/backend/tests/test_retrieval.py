import asyncio
import logging
from datetime import UTC, datetime

import httpx
import openai
import pytest

from cyberos_ai.core.exceptions import DependencyUnavailableError
from cyberos_ai.services.graph_text import GraphFact
from cyberos_ai.services.memory_ports import ChunkHit
from cyberos_ai.services.retrieval import HybridRetriever


class FakeEmbedder:
    def __init__(self, before=None):
        self.before = before  # awaited before answering, to test concurrency

    async def embed(self, texts):
        if self.before:
            await self.before()
        return [[1.0, 0.0, 0.0, 0.0] for _ in texts]


class FakeTerms:
    def __init__(self, terms, on_call=None):
        self._terms, self.on_call = terms, on_call

    async def terms(self, query):
        if self.on_call:
            self.on_call()
        return self._terms


class FakeGraph:
    def __init__(self, facts):
        self.facts, self.calls, self.as_ofs = facts, [], []

    async def neighborhoods(self, terms, limit=10, as_of=None, *, access):
        self.calls.append(terms)
        self.as_ofs.append(as_of)
        return self.facts


class FailingTerms:
    async def terms(self, query):
        raise openai.APIConnectionError(request=httpx.Request("POST", "http://llm/v1/chat/completions"))


class FailingGraph:
    async def neighborhoods(self, terms, limit=10, as_of=None, *, access):
        raise DependencyUnavailableError("neo4j", "connection refused")


class FakeReranker:
    """Scores texts by the first matching keyword in `by_keyword`; 0.5 otherwise. Records what it was asked."""

    def __init__(self, by_keyword=None):
        self.by_keyword, self.texts = by_keyword or {}, []

    async def score(self, query, texts):
        self.texts = list(texts)
        return [next((s for k, s in self.by_keyword.items() if k in t), 0.5) for t in texts]


class FakeVectorStore:
    """Returns its hits best first, at most `limit`; records every search."""

    def __init__(self):
        self.hits: list[ChunkHit] = []
        self.limits, self.as_ofs = [], []

    async def search(self, vector, limit, as_of=None, project_id=None, *, access):
        self.limits.append(limit)
        self.as_ofs.append(as_of)
        return self.hits[:limit]


@pytest.fixture
def vectors():
    return FakeVectorStore()


def add_chunks(vectors, *contents, spec_id="SPC-1", revision=None):
    start = len(vectors.hits)
    vectors.hits += [
        ChunkHit(
            spec_id=spec_id,
            chunk_key=f"k{start + i}-0",
            valid_from=datetime(2026, 10, 1, tzinfo=UTC),
            headings=["# 1. Overview"],
            content=c,
            revision=revision,
            score=1.0 - 0.01 * (start + i),
        )
        for i, c in enumerate(contents)
    ]


def retriever(vectors, *, terms=(), facts=(), reranker=None, embedder=None, term_extractor=None, graph=None):
    return HybridRetriever(
        embedder=embedder or FakeEmbedder(),
        vectors=vectors,
        term_extractor=term_extractor or FakeTerms(list(terms)),
        graph=graph or FakeGraph(list(facts)),
        reranker=reranker or FakeReranker(),
    )


async def test_vector_and_graph_results_are_reranked_together(vectors):
    add_chunks(vectors, "chunk about login", "chunk about checkout")
    fact = GraphFact(
        node_id="api:post_email",
        text="API_Endpoint post_email\n- MODIFIES -> Database_Table outbox",
        spec_ids=["SPC-3"],
    )
    reranker = FakeReranker({"post_email": 0.95, "login": 0.6, "checkout": 0.4})

    results = await retriever(vectors, terms=["email"], facts=[fact], reranker=reranker).search("which table?")

    assert [(r.source, r.score) for r in results] == [("graph", 0.95), ("vector", 0.6), ("vector", 0.4)]
    assert results[0].spec_ids == ["SPC-3"] and results[0].text == fact.text
    assert results[1].spec_ids == ["SPC-1"] and results[1].headings == ["# 1. Overview"]
    assert results[1].text == "chunk about login"


async def test_results_below_the_threshold_are_dropped_and_at_most_five_are_kept(vectors):
    add_chunks(vectors, *(f"chunk {i}" for i in range(8)), "weak chunk")
    reranker = FakeReranker({"weak": 0.29})

    results = await retriever(vectors, reranker=reranker).search("q")

    assert len(results) == 5
    assert all(r.score >= 0.3 for r in results)


async def test_the_reranker_sees_headings_with_chunks_and_each_text_once(vectors):
    add_chunks(vectors, "same text")
    duplicate = GraphFact(node_id="x:y", text="# 1. Overview\nsame text", spec_ids=["SPC-9"])
    reranker = FakeReranker()

    await retriever(vectors, terms=["t"], facts=[duplicate, duplicate], reranker=reranker).search("q")

    assert reranker.texts == ["# 1. Overview\nsame text"]


async def test_the_semantic_side_asks_the_vector_store_for_at_most_15_chunks(vectors):
    add_chunks(vectors, *(f"chunk {i}" for i in range(20)))
    reranker = FakeReranker()

    await retriever(vectors, reranker=reranker).search("q")

    assert len(reranker.texts) == 15
    assert vectors.limits == [15]


async def test_without_terms_the_graph_is_not_queried(vectors):
    add_chunks(vectors, "a chunk")
    r = retriever(vectors, terms=[])

    await r.search("q")

    assert r._graph.calls == []


async def test_the_semantic_and_relational_sides_run_concurrently(vectors):
    add_chunks(vectors, "a chunk")
    terms_started = asyncio.Event()
    # the embedder only answers once the term extraction has started: a sequential search would wait forever
    r = retriever(
        vectors,
        embedder=FakeEmbedder(before=terms_started.wait),
        term_extractor=FakeTerms(["t"], on_call=terms_started.set),
    )

    results = await asyncio.wait_for(r.search("q"), timeout=2)

    assert results


async def test_each_search_logs_the_time_of_every_stage(vectors, caplog):
    import logging

    caplog.set_level(logging.INFO)
    add_chunks(vectors, "a chunk")

    await retriever(vectors, terms=["t"]).search("q")

    line = next(r.getMessage() for r in caplog.records if "[HybridRetriever]" in r.getMessage())
    for stage in ("semantic", "relational", "rerank", "total"):
        assert f"{stage} " in line and " ms" in line


@pytest.mark.parametrize(
    "side",
    [{"term_extractor": FailingTerms()}, {"terms": ["users"], "graph": FailingGraph()}],
    ids=["term extraction fails", "graph unavailable"],
)
async def test_a_failing_graph_side_leaves_the_vector_results(vectors, caplog, side):
    add_chunks(vectors, "Bảng users lưu tài khoản")
    with caplog.at_level(logging.WARNING, logger="cyberos_ai.services.retrieval"):
        results = await retriever(vectors, **side).search("bảng users")
    assert [r.source for r in results] == ["vector"]
    assert "graph side unavailable" in caplog.text


class DownReranker:
    async def score(self, query, texts):
        from cyberos_ai.core.exceptions import DependencyUnavailableError

        raise DependencyUnavailableError("reranker", "connection refused")


async def test_without_a_reranker_the_search_keeps_the_vector_then_graph_order(vectors, caplog):
    add_chunks(vectors, *(f"chunk {i}" for i in range(7)))
    fact = GraphFact(node_id="api:x", text="API x\n- MODIFIES -> Database_Table y", spec_ids=["SPC-3"])

    results = await retriever(vectors, terms=["x"], facts=[fact], reranker=DownReranker()).search("q")

    assert [r.source for r in results] == ["vector"] * 5  # the best 5 by vector score, graph facts after them
    assert [r.text for r in results] == [f"chunk {i}" for i in range(5)]
    assert "reranker unavailable" in caplog.text


async def test_without_a_reranker_graph_facts_fill_the_results_after_the_vector_hits(vectors):
    add_chunks(vectors, "only chunk")
    fact = GraphFact(node_id="api:x", text="API x", spec_ids=["SPC-3"])

    results = await retriever(vectors, terms=["x"], facts=[fact], reranker=DownReranker()).search("q")

    assert [(r.source, r.text) for r in results] == [("vector", "only chunk"), ("graph", "API x")]


async def test_the_time_asked_about_reaches_the_graph_too(vectors):
    graph = FakeGraph([])
    at = datetime(2026, 10, 1, tzinfo=UTC)

    await retriever(vectors, terms=["payments"], graph=graph).search("q", as_of=at)
    await retriever(vectors, terms=["payments"], graph=graph).search("q")

    assert graph.as_ofs == [at, None]


async def test_the_time_asked_about_reaches_the_vector_store_and_revisions_reach_the_results(vectors):
    add_chunks(vectors, "bảng payment_transactions", revision="2")
    at = datetime(2026, 10, 2, tzinfo=UTC)

    results = await retriever(vectors).search("bảng nào?", as_of=at)

    assert vectors.as_ofs == [at]
    assert [(r.text, r.revision, r.spec_ids) for r in results] == [("bảng payment_transactions", "2", ["SPC-1"])]


class FakeHybridVectorStore(FakeVectorStore):
    """Vector store that also supports FTS keyword search."""

    def __init__(self):
        super().__init__()
        self.fts_hits: list[ChunkHit] = []
        self.fts_queries: list[str] = []

    async def search_fts(self, query, limit, as_of=None, project_id=None, *, access):
        self.fts_queries.append(query)
        return self.fts_hits[:limit]


async def test_rrf_promotes_chunks_found_in_both_vector_and_fts():
    vectors = FakeHybridVectorStore()
    vectors.hits = [
        ChunkHit(
            spec_id="SPC-1",
            chunk_key="k1",
            valid_from=datetime(2026, 10, 1, tzinfo=UTC),
            headings=["# Vector Doc 1"],
            content="vector only chunk",
            revision="1",
            score=0.9,
        ),
        ChunkHit(
            spec_id="SPC-1",
            chunk_key="k2",
            valid_from=datetime(2026, 10, 1, tzinfo=UTC),
            headings=["# Common Doc"],
            content="both vector and fts chunk",
            revision="1",
            score=0.8,
        ),
    ]
    vectors.fts_hits = [
        ChunkHit(
            spec_id="SPC-1",
            chunk_key="k2",
            valid_from=datetime(2026, 10, 1, tzinfo=UTC),
            headings=["# Common Doc"],
            content="both vector and fts chunk",
            revision="1",
            score=0.95,
        ),
        ChunkHit(
            spec_id="SPC-2",
            chunk_key="k3",
            valid_from=datetime(2026, 10, 1, tzinfo=UTC),
            headings=["# FTS Doc"],
            content="fts only keyword match chunk",
            revision="1",
            score=0.7,
        ),
    ]
    # Without reranker: RRF fusion should rank the overlapping chunk top
    results = await retriever(vectors, reranker=DownReranker()).search("keyword")
    assert len(results) >= 2
    assert results[0].text == "both vector and fts chunk"
    assert "reranker unavailable" in "" or any(r.text == "fts only keyword match chunk" for r in results)


async def test_fts_only_chunks_are_included_and_not_dropped():
    vectors = FakeHybridVectorStore()
    vectors.hits = []
    vectors.fts_hits = [
        ChunkHit(
            spec_id="SPC-FTS",
            chunk_key="k_fts",
            valid_from=datetime(2026, 10, 1, tzinfo=UTC),
            headings=["# Exact Code"],
            content="DEF-404: exact error token",
            revision="1",
            score=0.99,
        )
    ]
    reranker = FakeReranker({"DEF-404": 0.92})
    results = await retriever(vectors, reranker=reranker).search("DEF-404")
    assert len(results) == 1
    assert results[0].text == "DEF-404: exact error token"
    assert results[0].source == "fts"
    assert results[0].score == 0.92

