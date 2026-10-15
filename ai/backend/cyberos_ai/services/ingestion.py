"""Ingest SDD Markdown documents into Qdrant (issue 1.2), keeping their history (PoC-A, #297).

Every chunk is keyed by its headings and content (services/provenance.py). Re-ingesting a document embeds only the
chunks it did not have, closes the chunks it no longer has (`valid_to` set; the point stays, for questions about the
past) and leaves the others alone. A point is keyed by (spec_id, chunk key, valid_from), so a chunk put back later
starts a new interval. Points written before PoC-A (no `chunk_key`) are deleted on the document's next ingestion.
"""

import asyncio
import uuid
from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Protocol

from qdrant_client import AsyncQdrantClient, models

from cyberos_ai.infrastructure.document_store import DocumentStore
from cyberos_ai.services.chunking import SpecChunk, chunk_markdown, parse_frontmatter
from cyberos_ai.services.provenance import SourceRevision, keyed_chunks, plan_revision, source_revision

BATCH_SIZE = 100
CONCURRENCY = 4
_POINT_NAMESPACE = uuid.UUID("5f0c1e52-8a9e-4d0b-9a57-3c6a1c9b2e10")


class Embedder(Protocol):
    async def embed(self, texts: Sequence[str]) -> list[list[float]]: ...


@dataclass(frozen=True)
class IngestReport:
    documents: int
    chunks: int  # chunks of the documents as they are now
    added: int = 0  # embedded and written by this run
    closed: int = 0  # no longer in their document: valid_to set by this run


def point_id(spec_id: str, key: str, valid_from: datetime) -> str:
    return str(uuid.uuid5(_POINT_NAMESPACE, f"{spec_id}#{key}#{valid_from.isoformat()}"))


def load_source(path: Path) -> tuple[SourceRevision, list[SpecChunk]]:
    text = path.read_text(encoding="utf-8")
    meta, body = parse_frontmatter(text)
    spec_id = str(meta.get("id") or path.stem)
    # the status the spec declares (APPROVED, DRAFT…); a spec without one keeps the schema's default
    status = str(meta.get("status") or SpecChunk.model_fields["status"].default)
    return source_revision(spec_id, text, meta), chunk_markdown(body, spec_id=spec_id, status=status)


def load_chunks(path: Path) -> list[SpecChunk]:
    return load_source(path)[1]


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
    observed_at: datetime | None = None,
) -> IngestReport:
    """Chunks to `collection`; with `documents`, each whole file too, for get_full_spec_content (issue 2.2)."""
    now = observed_at or datetime.now(UTC)
    sources: dict[str, tuple[SourceRevision, list[SpecChunk], Path]] = {}
    for path in paths:
        source, chunks = load_source(path)
        if source.source_id in sources:
            raise ValueError(f"spec id {source.source_id} appears in more than one document ({path})")
        sources[source.source_id] = (source, chunks, path)

    to_add: list[tuple[SourceRevision, str, SpecChunk]] = []
    closed = 0
    for source, chunks, _ in sources.values():
        await _drop_legacy(qdrant, collection, source.source_id)
        open_points = await _open_points(qdrant, collection, source.source_id)
        plan = plan_revision(set(open_points), keyed_chunks(chunks))
        stale = [pid for key in plan.removed for pid in open_points[key]]
        if stale:
            await qdrant.set_payload(collection, payload={"valid_to": now.isoformat()}, points=stale)
            closed += len(stale)
        to_add += [(source, key, chunk) for key, chunk in plan.added]

    limit = asyncio.Semaphore(CONCURRENCY)

    async def store(batch: list[tuple[SourceRevision, str, SpecChunk]]) -> None:
        async with limit:
            vectors = await embedder.embed([embedding_text(chunk) for _, _, chunk in batch])
            points = [
                models.PointStruct(
                    id=point_id(source.source_id, key, now), vector=vector, payload=_payload(source, key, chunk, now)
                )
                for (source, key, chunk), vector in zip(batch, vectors, strict=True)
            ]
            await qdrant.upsert(collection, points=points)

    await asyncio.gather(*(store(to_add[i : i + BATCH_SIZE]) for i in range(0, len(to_add), BATCH_SIZE)))
    if documents is not None:
        for source, _, path in sources.values():
            text = path.read_text(encoding="utf-8")
            title = str(parse_frontmatter(text)[0].get("title") or source.source_id)
            await documents.put(source.source_id, title=title, content=text)
    return IngestReport(
        documents=len(sources),
        chunks=sum(len(chunks) for _, chunks, _ in sources.values()),
        added=len(to_add),
        closed=closed,
    )


async def delete_source_chunks(qdrant: AsyncQdrantClient, collection: str, spec_id: str) -> int:
    """Every point of the spec, closed ones included: a deleted source leaves nothing behind (PoC-A)."""
    of_spec = models.Filter(must=[_of_spec(spec_id)])
    removed = (await qdrant.count(collection, count_filter=of_spec, exact=True)).count
    await qdrant.delete(collection, points_selector=models.FilterSelector(filter=of_spec))
    return removed


def _payload(source: SourceRevision, key: str, chunk: SpecChunk, now: datetime) -> dict:
    # `revision` is the spec revision the chunk was first written in: an unchanged chunk keeps its point, and so its
    # first revision, across later revisions of the document
    return chunk.model_dump() | {
        "chunk_key": key,
        "revision": source.revision,
        "valid_from": now.isoformat(),
        "valid_to": None,
    }


def _of_spec(spec_id: str) -> models.FieldCondition:
    return models.FieldCondition(key="spec_id", match=models.MatchValue(value=spec_id))


async def _drop_legacy(qdrant: AsyncQdrantClient, collection: str, spec_id: str) -> None:
    legacy = models.Filter(
        must=[_of_spec(spec_id), models.IsEmptyCondition(is_empty=models.PayloadField(key="chunk_key"))]
    )
    await qdrant.delete(collection, points_selector=models.FilterSelector(filter=legacy))


async def _open_points(qdrant: AsyncQdrantClient, collection: str, spec_id: str) -> dict[str, list[str]]:
    """The spec's open points by chunk key (a key normally has one point; more only after a crash mid-run)."""
    still_open = models.Filter(
        must=[_of_spec(spec_id), models.IsEmptyCondition(is_empty=models.PayloadField(key="valid_to"))]
    )
    found: dict[str, list[str]] = defaultdict(list)
    offset = None
    while True:
        points, offset = await qdrant.scroll(
            collection, scroll_filter=still_open, limit=256, offset=offset, with_payload=True, with_vectors=False
        )
        for point in points:
            found[point.payload["chunk_key"]].append(str(point.id))
        if offset is None:
            return found
