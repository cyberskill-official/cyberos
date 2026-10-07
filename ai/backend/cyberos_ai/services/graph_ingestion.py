"""Spec chunks -> LLM graph extraction -> Neo4j (issue 1.3). Extractions run concurrently; a skipped chunk is counted,
never fatal."""

import asyncio
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Protocol

from cyberos_ai.services.chunking import SpecChunk
from cyberos_ai.services.graph_models import GraphExtraction

CONCURRENCY = 4


class Extractor(Protocol):
    async def extract(self, chunk: SpecChunk) -> GraphExtraction | None: ...


class GraphStore(Protocol):
    async def upsert(self, graph: GraphExtraction, *, spec_id: str) -> None: ...


@dataclass(frozen=True)
class GraphReport:
    chunks: int
    stored: int
    skipped: int


async def ingest_graph(chunks: Sequence[SpecChunk], *, extractor: Extractor, store: GraphStore) -> GraphReport:
    limit = asyncio.Semaphore(CONCURRENCY)

    async def process(chunk: SpecChunk) -> bool:
        async with limit:
            graph = await extractor.extract(chunk)
        if graph is None:
            return False
        await store.upsert(graph, spec_id=chunk.spec_id)
        return True

    stored = sum(await asyncio.gather(*(process(c) for c in chunks)))
    return GraphReport(chunks=len(chunks), stored=stored, skipped=len(chunks) - stored)
