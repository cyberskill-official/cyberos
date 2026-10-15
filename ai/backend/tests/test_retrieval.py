import asyncio
import logging
from datetime import UTC, datetime, timedelta

import httpx
import openai
import pytest
from qdrant_client import AsyncQdrantClient, models

from cyberos_ai.core.exceptions import DependencyUnavailableError
from cyberos_ai.infrastructure.neo4j import GraphFact
from cyberos_ai.infrastructure.qdrant import ensure_collection
from cyberos_ai.services.retrieval import HybridRetriever

COLLECTION = "sdd_specs"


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

    async def neighborhoods(self, terms, limit=10, as_of=None):
        self.calls.append(terms)
        self.as_ofs.append(as_of)
        return self.facts


class FailingTerms:
    async def terms(self, query):
        raise openai.APIConnectionError(request=httpx.Request("POST", "http://llm/v1/chat/completions"))


class FailingGraph:
    async def neighborhoods(self, terms, limit=10, as_of=None):
        raise DependencyUnavailableError("neo4j", "connection refused")


class FakeReranker:
    """Scores texts by the first matching keyword in `by_keyword`; 0.5 otherwise. Records what it was asked."""

    def __init__(self, by_keyword=None):
        self.by_keyword, self.texts = by_keyword or {}, []

    async def score(self, query, texts):
        self.texts = list(texts)
        return [next((s for k, s in self.by_keyword.items() if k in t), 0.5) for t in texts]


@pytest.fixture
async def qdrant():
    client = AsyncQdrantClient(location=":memory:")
    await ensure_collection(client, COLLECTION, 4)
    yield client
    await client.close()


async def add_chunks(qdrant, *contents, spec_id="SPC-1"):
    points = [
        models.PointStruct(
            id=i,
            vector=[1.0, 0.1 * i, 0.0, 0.0],
            payload={
                "spec_id": spec_id,
                "headings": ["# 1. Overview"],
                "content": c,
                "status": "APPROVED",
                "chunk_index": i,
            },
        )
        for i, c in enumerate(contents)
    ]
    await qdrant.upsert(COLLECTION, points=points)


def retriever(qdrant, *, terms=(), facts=(), reranker=None, embedder=None, term_extractor=None, graph=None):
    return HybridRetriever(
        embedder=embedder or FakeEmbedder(),
        qdrant=qdrant,
        collection=COLLECTION,
        term_extractor=term_extractor or FakeTerms(list(terms)),
        graph=graph or FakeGraph(list(facts)),
        reranker=reranker or FakeReranker(),
    )


async def test_vector_and_graph_results_are_reranked_together(qdrant):
    await add_chunks(qdrant, "chunk about login", "chunk about checkout")
    fact = GraphFact(
        node_id="api:post_email",
        text="API_Endpoint post_email\n- MODIFIES -> Database_Table outbox",
        spec_ids=["SPC-3"],
    )
    reranker = FakeReranker({"post_email": 0.95, "login": 0.6, "checkout": 0.4})

    results = await retriever(qdrant, terms=["email"], facts=[fact], reranker=reranker).search("which table?")

    assert [(r.source, r.score) for r in results] == [("graph", 0.95), ("vector", 0.6), ("vector", 0.4)]
    assert results[0].spec_ids == ["SPC-3"] and results[0].text == fact.text
    assert results[1].spec_ids == ["SPC-1"] and results[1].headings == ["# 1. Overview"]
    assert results[1].text == "chunk about login"


async def test_results_below_the_threshold_are_dropped_and_at_most_five_are_kept(qdrant):
    await add_chunks(qdrant, *(f"chunk {i}" for i in range(8)), "weak chunk")
    reranker = FakeReranker({"weak": 0.29})

    results = await retriever(qdrant, reranker=reranker).search("q")

    assert len(results) == 5
    assert all(r.score >= 0.3 for r in results)


async def test_the_reranker_sees_headings_with_chunks_and_each_text_once(qdrant):
    await add_chunks(qdrant, "same text")
    duplicate = GraphFact(node_id="x:y", text="# 1. Overview\nsame text", spec_ids=["SPC-9"])
    reranker = FakeReranker()

    await retriever(qdrant, terms=["t"], facts=[duplicate, duplicate], reranker=reranker).search("q")

    assert reranker.texts == ["# 1. Overview\nsame text"]


async def test_the_semantic_side_asks_qdrant_for_at_most_15_chunks(qdrant):
    await add_chunks(qdrant, *(f"chunk {i}" for i in range(20)))
    reranker = FakeReranker()

    await retriever(qdrant, reranker=reranker).search("q")

    assert len(reranker.texts) == 15


async def test_without_terms_the_graph_is_not_queried(qdrant):
    await add_chunks(qdrant, "a chunk")
    r = retriever(qdrant, terms=[])

    await r.search("q")

    assert r._graph.calls == []


async def test_the_semantic_and_relational_sides_run_concurrently(qdrant):
    await add_chunks(qdrant, "a chunk")
    terms_started = asyncio.Event()
    # the embedder only answers once the term extraction has started: a sequential search would wait forever
    r = retriever(
        qdrant,
        embedder=FakeEmbedder(before=terms_started.wait),
        term_extractor=FakeTerms(["t"], on_call=terms_started.set),
    )

    results = await asyncio.wait_for(r.search("q"), timeout=2)

    assert results


async def test_each_search_logs_the_time_of_every_stage(qdrant, caplog):
    import logging

    caplog.set_level(logging.INFO)
    await add_chunks(qdrant, "a chunk")

    await retriever(qdrant, terms=["t"]).search("q")

    line = next(r.getMessage() for r in caplog.records if "[HybridRetriever]" in r.getMessage())
    for stage in ("semantic", "relational", "rerank", "total"):
        assert f"{stage} " in line and " ms" in line


@pytest.mark.parametrize(
    "side",
    [{"term_extractor": FailingTerms()}, {"terms": ["users"], "graph": FailingGraph()}],
    ids=["term extraction fails", "graph unavailable"],
)
async def test_a_failing_graph_side_leaves_the_vector_results(qdrant, caplog, side):
    await add_chunks(qdrant, "Bảng users lưu tài khoản")
    with caplog.at_level(logging.WARNING, logger="cyberos_ai.services.retrieval"):
        results = await retriever(qdrant, **side).search("bảng users")
    assert [r.source for r in results] == ["vector"]
    assert "graph side unavailable" in caplog.text


class DownReranker:
    async def score(self, query, texts):
        from cyberos_ai.core.exceptions import DependencyUnavailableError

        raise DependencyUnavailableError("reranker", "connection refused")


async def test_without_a_reranker_the_search_keeps_the_vector_then_graph_order(qdrant, caplog):
    await add_chunks(qdrant, *(f"chunk {i}" for i in range(7)))
    fact = GraphFact(node_id="api:x", text="API x\n- MODIFIES -> Database_Table y", spec_ids=["SPC-3"])

    results = await retriever(qdrant, terms=["x"], facts=[fact], reranker=DownReranker()).search("q")

    assert [r.source for r in results] == ["vector"] * 5  # the best 5 by Qdrant score, graph facts after them
    assert [r.text for r in results] == [f"chunk {i}" for i in range(5)]
    assert "reranker unavailable" in caplog.text


async def test_without_a_reranker_graph_facts_fill_the_results_after_the_vector_hits(qdrant):
    await add_chunks(qdrant, "only chunk")
    fact = GraphFact(node_id="api:x", text="API x", spec_ids=["SPC-3"])

    results = await retriever(qdrant, terms=["x"], facts=[fact], reranker=DownReranker()).search("q")

    assert [(r.source, r.text) for r in results] == [("vector", "only chunk"), ("graph", "API x")]


async def test_closed_chunks_are_left_out_unless_asked_about_their_time(qdrant):
    t1 = datetime(2026, 10, 1, tzinfo=UTC)
    t2 = t1 + timedelta(days=1)

    def point(pid, content, revision, valid_from, valid_to):
        payload = {
            "spec_id": "SPC-2",
            "headings": ["# 1. Tổng quan"],
            "content": content,
            "status": "APPROVED",
            "chunk_index": 0,
            "chunk_key": f"k{pid}-0",
            "revision": revision,
            "valid_from": valid_from.isoformat(),
            "valid_to": valid_to and valid_to.isoformat(),
        }
        return models.PointStruct(id=pid, vector=[1.0, 0.0, 0.0, 0.0], payload=payload)

    await qdrant.upsert(
        COLLECTION,
        points=[point(1, "bảng payments", "1", t1, t2), point(2, "bảng payment_transactions", "2", t2, None)],
    )

    now = await retriever(qdrant).search("bảng nào?")
    then = await retriever(qdrant).search("bảng nào?", as_of=t1 + timedelta(hours=1))
    before = await retriever(qdrant).search("bảng nào?", as_of=t1 - timedelta(hours=1))

    assert [(r.text, r.revision) for r in now] == [("bảng payment_transactions", "2")]
    assert [(r.text, r.revision) for r in then] == [("bảng payments", "1")]
    assert before == []


async def test_chunks_written_before_provenance_count_as_current(qdrant):
    await add_chunks(qdrant, "Mật khẩu tối thiểu 12 ký tự")

    results = await retriever(qdrant).search("mật khẩu?")

    assert [(r.text, r.revision) for r in results] == [("Mật khẩu tối thiểu 12 ký tự", None)]


async def test_the_time_asked_about_reaches_the_graph_too(qdrant):
    graph = FakeGraph([])
    at = datetime(2026, 10, 1, tzinfo=UTC)

    await retriever(qdrant, terms=["payments"], graph=graph).search("q", as_of=at)
    await retriever(qdrant, terms=["payments"], graph=graph).search("q")

    assert graph.as_ofs == [at, None]
