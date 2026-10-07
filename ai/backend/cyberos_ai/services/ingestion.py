"""Ingest SDD Markdown documents into Qdrant (issue 1.2).

Chunks are embedded in batches of BATCH_SIZE, batches run concurrently, and every chunk is upserted under a point id
derived from (spec_id, chunk_index), so running the ingestion again overwrites instead of duplicating. Chunks a
re-ingested document no longer has are deleted.
"""

import asyncio
import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Protocol

from qdrant_client import AsyncQdrantClient, models

from cyberos_ai.infrastructure.document_store import DocumentStore
from cyberos_ai.services.chunking import SpecChunk, chunk_markdown, parse_frontmatter

BATCH_SIZE = 100
CONCURRENCY = 4
_POINT_NAMESPACE = uuid.UUID("5f0c1e52-8a9e-4d0b-9a57-3c6a1c9b2e10")


class Embedder(Protocol):
    async def embed(self, texts: Sequence[str]) -> list[list[float]]: ...


@dataclass(frozen=True)
class IngestReport:
    documents: int
    chunks: int


def point_id(spec_id: str, chunk_index: int) -> str:
    return str(uuid.uuid5(_POINT_NAMESPACE, f"{spec_id}:{chunk_index}"))


def load_chunks(path: Path) -> list[SpecChunk]:
    meta, body = parse_frontmatter(path.read_text(encoding="utf-8"))
    # the status the spec declares (APPROVED, DRAFT…); a spec without one keeps the schema's default
    status = str(meta.get("status") or SpecChunk.model_fields["status"].default)
    return chunk_markdown(body, spec_id=str(meta.get("id") or path.stem), status=status)


def embedding_text(chunk: SpecChunk) -> str:
    """Headings first, so a chunk is found by the topic of its section as well as by its own words."""
    return "\n".join([*chunk.headings, chunk.content])


async def ingest_documents(
    paths: Sequence[Path],
    *,
    embedder: Embedder,
    qdrant: AsyncQdrantClient,
    collection: str,
    documents: DocumentStore | None = None,
) -> IngestReport:
    """Chunks to `collection`; with `documents`, each whole file too, for get_full_spec_content (issue 2.2)."""
    per_spec: dict[str, list[SpecChunk]] = {}
    whole: dict[str, tuple[str, str]] = {}
    for path in paths:
        chunks = load_chunks(path)
        spec_id = chunks[0].spec_id if chunks else None
        if spec_id in per_spec:
            raise ValueError(f"spec id {spec_id} appears in more than one document ({path})")
        if spec_id:
            per_spec[spec_id] = chunks
            text = path.read_text(encoding="utf-8")
            whole[spec_id] = (str(parse_frontmatter(text)[0].get("title") or spec_id), text)

    all_chunks = [chunk for chunks in per_spec.values() for chunk in chunks]
    limit = asyncio.Semaphore(CONCURRENCY)

    async def store(batch: list[SpecChunk]) -> None:
        async with limit:
            vectors = await embedder.embed([embedding_text(c) for c in batch])
            points = [
                models.PointStruct(id=point_id(c.spec_id, c.chunk_index), vector=v, payload=c.model_dump())
                for c, v in zip(batch, vectors, strict=True)
            ]
            await qdrant.upsert(collection, points=points)

    await asyncio.gather(*(store(all_chunks[i : i + BATCH_SIZE]) for i in range(0, len(all_chunks), BATCH_SIZE)))
    for spec_id, chunks in per_spec.items():
        await _delete_from(qdrant, collection, spec_id, first_stale_index=len(chunks))
    if documents is not None:
        for spec_id, (title, text) in whole.items():
            await documents.put(spec_id, title=title, content=text)
    return IngestReport(documents=len(per_spec), chunks=len(all_chunks))


async def _delete_from(qdrant: AsyncQdrantClient, collection: str, spec_id: str, first_stale_index: int) -> None:
    stale = models.Filter(
        must=[
            models.FieldCondition(key="spec_id", match=models.MatchValue(value=spec_id)),
            models.FieldCondition(key="chunk_index", range=models.Range(gte=first_stale_index)),
        ]
    )
    await qdrant.delete(collection, points_selector=models.FilterSelector(filter=stale))
