"""Hybrid retrieval: semantic (vector store) and relational (graph) memory, re-ranked by a cross-encoder (issue 1.4).

The two sides run concurrently: embed the query -> top chunks from the vector store, and LLM terms -> one-hop
neighborhoods from the graph (Qdrant + Neo4j, or Postgres: MEMORY_BACKEND, PoC-A2). Their texts are de-duplicated,
scored together, and the best few above a threshold are returned with the spec ids a citation needs.
"""

import asyncio
import logging
import time
from collections.abc import Awaitable, Iterable, Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import Literal, Protocol, TypeVar

import openai
from pydantic import BaseModel

from cyberos_ai.core.access import Access
from cyberos_ai.core.exceptions import DependencyUnavailableError
from cyberos_ai.services.graph_text import GraphFact
from cyberos_ai.services.memory_ports import VectorStore

log = logging.getLogger(__name__)

SEMANTIC_LIMIT = 15
GRAPH_LIMIT = 10
TOP_K = 5
MIN_SCORE = 0.3
RRF_K = 60
WEIGHT_VECTOR = 0.6
WEIGHT_FTS = 0.4


class Embedder(Protocol):
    async def embed(self, texts: Sequence[str]) -> list[list[float]]: ...


class TermExtractor(Protocol):
    async def terms(self, query: str) -> list[str]: ...


class Graph(Protocol):
    async def neighborhoods(
        self, terms: list[str], limit: int = ..., as_of: datetime | None = ..., *, access: Access
    ) -> list[GraphFact]: ...


class Visibility(Protocol):
    async def visible_ids(self, ids: Iterable[str], *, access: Access) -> set[str]: ...


class Reranker(Protocol):
    async def score(self, query: str, texts: Sequence[str]) -> list[float]: ...


class SearchResult(BaseModel):
    text: str
    score: float
    source: Literal["vector", "graph", "fts"]
    spec_ids: list[str]
    headings: list[str] = []
    revision: str | None = None  # the spec revision a vector result's chunk was first written in (PoC-A)
    project_id: str | None = None


@dataclass(frozen=True)
class _Candidate:
    rerank_text: str  # what the cross-encoder reads: a chunk with its headings, or a graph fact
    result: SearchResult


def _fuse_rrf(
    semantic: list[_Candidate],
    fts: list[_Candidate],
    k: int = RRF_K,
    w_vec: float = WEIGHT_VECTOR,
    w_fts: float = WEIGHT_FTS,
) -> list[_Candidate]:
    """Combine dense (vector) and sparse (fts) chunk candidates via Reciprocal Rank Fusion."""
    if not fts:
        return semantic
    if not semantic:
        return fts

    candidates_by_text: dict[str, _Candidate] = {}
    rrf_scores: dict[str, float] = {}

    for rank, c in enumerate(semantic):
        candidates_by_text[c.rerank_text] = c
        rrf_scores[c.rerank_text] = rrf_scores.get(c.rerank_text, 0.0) + (w_vec / (k + rank + 1))

    for rank, c in enumerate(fts):
        if c.rerank_text not in candidates_by_text:
            candidates_by_text[c.rerank_text] = c
        rrf_scores[c.rerank_text] = rrf_scores.get(c.rerank_text, 0.0) + (w_fts / (k + rank + 1))

    sorted_texts = sorted(rrf_scores.keys(), key=lambda t: rrf_scores[t], reverse=True)
    return [candidates_by_text[t] for t in sorted_texts]


class HybridRetriever:
    def __init__(
        self,
        *,
        embedder: Embedder,
        vectors: VectorStore,
        term_extractor: TermExtractor,
        graph: Graph,
        reranker: Reranker,
        documents: Visibility,
    ) -> None:
        self._documents = documents
        self._embedder = embedder
        self._vectors = vectors
        self._term_extractor = term_extractor
        self._graph = graph
        self._reranker = reranker

    @property
    def embedder(self) -> Embedder:
        return self._embedder

    async def search(
        self, query: str, as_of: datetime | None = None, project_id: str | None = None, *, access: Access
    ) -> list[SearchResult]:
        """What `access` may read, best first. The stores filter on it; the results are checked once more against
        the documents' ACLs, so a store that lets a chunk through still never reaches the answer (PoC-B)."""
        started = time.perf_counter()
        (semantic, semantic_ms), (fts, fts_ms), (relational, relational_ms) = await asyncio.gather(
            _timed(self._semantic(query, as_of, project_id, access)),
            _timed(self._fts(query, as_of, project_id, access)),
            _timed(self._relational(query, as_of, access)),
        )
        chunk_candidates = _fuse_rrf(semantic, fts)
        candidates = await self._readable(
            list({c.rerank_text: c for c in [*chunk_candidates, *relational]}.values()), access
        )
        try:
            scores, rerank_ms = await _timed(self._reranker.score(query, [c.rerank_text for c in candidates]))
        except DependencyUnavailableError as error:
            # no re-ranker (down, too slow on a CPU, not deployed): the search still answers, unranked (issue 4.3)
            log.warning(
                "[HybridRetriever] reranker unavailable (%s): vector/hybrid hits by score, then graph facts",
                error,
            )
            return [c.result for c in candidates][:TOP_K]
        # the sides overlap: total is about max(semantic, fts, relational) + rerank, not their sum
        log.info(
            "[HybridRetriever] semantic %d ms, fts %d ms, relational %d ms, rerank %d ms (%d candidates), total %d ms",
            semantic_ms,
            fts_ms,
            relational_ms,
            rerank_ms,
            len(candidates),
            (time.perf_counter() - started) * 1000,
        )
        ranked = sorted(
            (c.result.model_copy(update={"score": s}) for c, s in zip(candidates, scores, strict=True)),
            key=lambda r: r.score,
            reverse=True,
        )
        return [r for r in ranked if r.score >= MIN_SCORE][:TOP_K]

    async def _readable(self, candidates: list[_Candidate], access: Access) -> list[_Candidate]:
        """The candidates every source of which the reader may read; a fact with one hidden source is dropped whole."""
        ids = {i for c in candidates for i in c.result.spec_ids}
        visible = await self._documents.visible_ids(ids, access=access) if ids else set()
        kept = [c for c in candidates if c.result.spec_ids and set(c.result.spec_ids) <= visible]
        if len(kept) < len(candidates):
            log.warning("[HybridRetriever] %d results dropped by the ACL re-check", len(candidates) - len(kept))
        return kept

    async def _semantic(
        self, query: str, as_of: datetime | None, project_id: str | None, access: Access
    ) -> list[_Candidate]:
        [vector] = await self._embedder.embed([query])
        hits = await self._vectors.search(vector, SEMANTIC_LIMIT, as_of, project_id=project_id or None, access=access)
        return [
            _Candidate(
                rerank_text="\n".join([*h.headings, h.content]),
                result=SearchResult(
                    text=h.content,
                    score=h.score,
                    source="vector",
                    spec_ids=[h.spec_id],
                    headings=h.headings,
                    revision=h.revision,
                    project_id=getattr(h, "project_id", "CyberOS"),
                ),
            )
            for h in hits
        ]

    async def _fts(
        self, query: str, as_of: datetime | None, project_id: str | None, access: Access
    ) -> list[_Candidate]:
        if not hasattr(self._vectors, "search_fts"):
            return []
        try:
            hits = await self._vectors.search_fts(
                query, SEMANTIC_LIMIT, as_of, project_id=project_id or None, access=access
            )
        except Exception as exc:
            log.warning("[HybridRetriever] fts search failed: %s", exc)
            return []
        return [
            _Candidate(
                rerank_text="\n".join([*h.headings, h.content]),
                result=SearchResult(
                    text=h.content,
                    score=h.score,
                    source="fts",
                    spec_ids=[h.spec_id],
                    headings=h.headings,
                    revision=h.revision,
                    project_id=getattr(h, "project_id", "CyberOS"),
                ),
            )
            for h in hits
        ]

    async def _relational(self, query: str, as_of: datetime | None, access: Access) -> list[_Candidate]:
        # the graph only adds facts to the vector results: when it or the model naming its terms is down, the search
        # still answers from the vector side
        try:
            terms = await self._term_extractor.terms(query)
            facts = (
                await self._graph.neighborhoods(terms, limit=GRAPH_LIMIT, as_of=as_of, access=access) if terms else []
            )
        except (DependencyUnavailableError, openai.OpenAIError) as exc:
            log.warning("[HybridRetriever] graph side unavailable, vector results only: %s", type(exc).__name__)
            return []
        return [
            _Candidate(
                rerank_text=f.text,
                result=SearchResult(text=f.text, score=0.0, source="graph", spec_ids=f.spec_ids),
            )
            for f in facts
        ]


T = TypeVar("T")


async def _timed(work: Awaitable[T]) -> tuple[T, float]:
    started = time.perf_counter()
    result = await work
    return result, (time.perf_counter() - started) * 1000
