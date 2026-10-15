"""Hybrid retrieval: semantic (Qdrant) and relational (Neo4j) memory, re-ranked by a cross-encoder (issue 1.4).

The two sides run concurrently: embed the query -> top chunks from Qdrant, and LLM terms -> one-hop neighborhoods
from Neo4j. Their texts are de-duplicated, scored together, and the best few above a threshold are returned with the
spec ids a citation needs.
"""

import asyncio
import logging
import time
from collections.abc import Awaitable, Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import Literal, Protocol, TypeVar

import openai
from pydantic import BaseModel
from qdrant_client import AsyncQdrantClient

from cyberos_ai.core.exceptions import DependencyUnavailableError
from cyberos_ai.infrastructure.neo4j import GraphFact
from cyberos_ai.infrastructure.qdrant import search_chunks

log = logging.getLogger(__name__)

SEMANTIC_LIMIT = 15
GRAPH_LIMIT = 10
TOP_K = 5
MIN_SCORE = 0.3


class Embedder(Protocol):
    async def embed(self, texts: Sequence[str]) -> list[list[float]]: ...


class TermExtractor(Protocol):
    async def terms(self, query: str) -> list[str]: ...


class Graph(Protocol):
    async def neighborhoods(
        self, terms: list[str], limit: int = ..., as_of: datetime | None = ...
    ) -> list[GraphFact]: ...


class Reranker(Protocol):
    async def score(self, query: str, texts: Sequence[str]) -> list[float]: ...


class SearchResult(BaseModel):
    text: str
    score: float
    source: Literal["vector", "graph"]
    spec_ids: list[str]
    headings: list[str] = []
    revision: str | None = None  # the spec revision a vector result's chunk was first written in (PoC-A)


@dataclass(frozen=True)
class _Candidate:
    rerank_text: str  # what the cross-encoder reads: a chunk with its headings, or a graph fact
    result: SearchResult


class HybridRetriever:
    def __init__(
        self,
        *,
        embedder: Embedder,
        qdrant: AsyncQdrantClient,
        collection: str,
        term_extractor: TermExtractor,
        graph: Graph,
        reranker: Reranker,
    ) -> None:
        self._embedder = embedder
        self._qdrant = qdrant
        self._collection = collection
        self._term_extractor = term_extractor
        self._graph = graph
        self._reranker = reranker

    async def search(self, query: str, as_of: datetime | None = None) -> list[SearchResult]:
        started = time.perf_counter()
        (semantic, semantic_ms), (relational, relational_ms) = await asyncio.gather(
            _timed(self._semantic(query, as_of)), _timed(self._relational(query, as_of))
        )
        candidates = list({c.rerank_text: c for c in [*semantic, *relational]}.values())
        try:
            scores, rerank_ms = await _timed(self._reranker.score(query, [c.rerank_text for c in candidates]))
        except DependencyUnavailableError as error:
            # no re-ranker (down, too slow on a CPU, not deployed): the search still answers, unranked (issue 4.3)
            log.warning("[HybridRetriever] reranker unavailable (%s): vector hits by score, then graph facts", error)
            return [c.result for c in candidates][:TOP_K]
        # the two sides overlap: total is about max(semantic, relational) + rerank, not their sum
        log.info(
            "[HybridRetriever] semantic %d ms, relational %d ms, rerank %d ms (%d candidates), total %d ms",
            semantic_ms,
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

    async def _semantic(self, query: str, as_of: datetime | None) -> list[_Candidate]:
        [vector] = await self._embedder.embed([query])
        points = await search_chunks(self._qdrant, self._collection, vector, SEMANTIC_LIMIT, as_of)
        return [
            _Candidate(
                rerank_text="\n".join([*p.payload["headings"], p.payload["content"]]),
                result=SearchResult(
                    text=p.payload["content"],
                    score=p.score,
                    source="vector",
                    spec_ids=[p.payload["spec_id"]],
                    headings=p.payload["headings"],
                    revision=p.payload.get("revision"),
                ),
            )
            for p in points
        ]

    async def _relational(self, query: str, as_of: datetime | None) -> list[_Candidate]:
        # the graph only adds facts to the vector results: when it or the model naming its terms is down, the search
        # still answers from the vector side
        try:
            terms = await self._term_extractor.terms(query)
            facts = await self._graph.neighborhoods(terms, limit=GRAPH_LIMIT, as_of=as_of) if terms else []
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
