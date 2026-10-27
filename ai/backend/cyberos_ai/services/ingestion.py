"""Ingest documents into the vector memory (issue 1.2), keeping their history (PoC-A, PoC-A2 #297) and who may read
them (PoC-B): any source as a NormalizedDoc, the SDD Markdown files among them.

Every chunk is keyed by its headings and content (services/provenance.py). Re-ingesting a document embeds only the
chunks the store does not hold yet; the store then writes them and closes the chunks the document no longer has, one
revision per document. Embedding comes first, so a failed embedding writes and closes nothing.
"""

import asyncio
from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Protocol

from cyberos_ai.core.access import Access
from cyberos_ai.services.chunking import SpecChunk, chunk_markdown
from cyberos_ai.services.memory_ports import DocumentStore, EmbeddedChunk, VectorStore
from cyberos_ai.services.normalized import NormalizedDoc, normalized_from_path
from cyberos_ai.services.provenance import SourceRevision, keyed_chunks, plan_revision

BATCH_SIZE = 100
CONCURRENCY = 4


class Embedder(Protocol):
    async def embed(self, texts: Sequence[str]) -> list[list[float]]: ...


class SourceConflictError(ValueError):
    """A document id already belongs to another source: ingesting it would take over that document and its ACL."""


@dataclass(frozen=True)
class IngestReport:
    documents: int
    chunks: int  # chunks of the documents as they are now
    added: int = 0  # embedded and written by this run
    closed: int = 0  # no longer in their document: valid_to set by this run
    acl_changed: int = 0  # documents whose chunks moved to a new ACL (PoC-B)
    deleted: int = 0  # documents gone from their source: chunks closed, document removed

    @property
    def changed(self) -> bool:
        """Whether answers cached before this run may be wrong, or readable by someone who may no longer read them."""
        return bool(self.added or self.closed or self.acl_changed or self.deleted)


def doc_chunks(doc: NormalizedDoc) -> list[SpecChunk]:
    """The chunks of a document as it is now; a deleted one has none."""
    if doc.deleted:
        return []
    return chunk_markdown(doc.body, spec_id=doc.doc_id, status=doc.status, project_id=doc.project_id)


def load_source(path: Path) -> tuple[SourceRevision, list[SpecChunk]]:
    doc = normalized_from_path(path)
    return doc.revision, doc_chunks(doc)


def load_chunks(path: Path) -> list[SpecChunk]:
    return load_source(path)[1]


def embedding_text(chunk: SpecChunk) -> str:
    """Headings first, so a chunk is found by the topic of its section as well as by its own words."""
    return "\n".join([*chunk.headings, chunk.content])


async def ingest_documents(
    paths: Sequence[Path],
    *,
    embedder: Embedder,
    vectors: VectorStore,
    documents: DocumentStore | None = None,
    observed_at: datetime | None = None,
) -> IngestReport:
    """SDD Markdown files: public documents of the source `sdd-file`."""
    return await ingest_normalized(
        [normalized_from_path(p) for p in paths],
        embedder=embedder,
        vectors=vectors,
        documents=documents,
        observed_at=observed_at,
    )


async def ingest_normalized(
    docs: Sequence[NormalizedDoc],
    *,
    embedder: Embedder,
    vectors: VectorStore,
    documents: DocumentStore | None = None,
    observed_at: datetime | None = None,
) -> IngestReport:
    """Chunks to `vectors`, each with its document's ACL; with `documents`, each whole text too, for
    get_full_spec_content (issue 2.2)."""
    now = observed_at or datetime.now(UTC)
    by_id: dict[str, tuple[NormalizedDoc, list[SpecChunk]]] = {}
    for doc in docs:
        if doc.doc_id in by_id:
            raise ValueError(f"doc id {doc.doc_id} appears more than once in one run")
        by_id[doc.doc_id] = (doc, doc_chunks(doc))
    if documents is not None:  # a document belongs to the source that first wrote it (PoC-B)
        for doc, _ in by_id.values():
            stored = await documents.get(doc.doc_id, access=Access.everything())
            if stored is not None and stored.source != doc.source:
                raise SourceConflictError(
                    f"{doc.doc_id} belongs to the source {stored.source!r}, not {doc.source!r}: nothing ingested"
                )

    removed: dict[str, set[str]] = {}
    to_embed: list[tuple[str, str, SpecChunk]] = []
    for doc, chunks in by_id.values():
        plan = plan_revision(await vectors.known_chunk_keys(doc.doc_id), keyed_chunks(chunks))
        removed[doc.doc_id] = plan.removed
        to_embed += [(doc.doc_id, key, chunk) for key, chunk in plan.added]

    limit = asyncio.Semaphore(CONCURRENCY)

    async def embed(batch: list[tuple[str, str, SpecChunk]]) -> list[tuple[str, EmbeddedChunk]]:
        async with limit:
            vectors_ = await embedder.embed([embedding_text(chunk) for _, _, chunk in batch])
        return [
            (doc_id, EmbeddedChunk(key, chunk, vector))
            for (doc_id, key, chunk), vector in zip(batch, vectors_, strict=True)
        ]

    try:
        async with asyncio.TaskGroup() as group:
            tasks = [
                group.create_task(embed(to_embed[i : i + BATCH_SIZE])) for i in range(0, len(to_embed), BATCH_SIZE)
            ]
    except ExceptionGroup as failures:
        raise failures.exceptions[0] from None
    embedded: dict[str, list[EmbeddedChunk]] = defaultdict(list)
    for task in tasks:
        for doc_id, chunk in task.result():
            embedded[doc_id].append(chunk)

    added = closed = acl_changed = deleted = 0
    for doc, _ in by_id.values():
        result = await vectors.apply_revision(
            doc.revision, added=embedded[doc.doc_id], removed=removed[doc.doc_id], observed_at=now, acl=doc.acl
        )
        added, closed = added + result.added, closed + result.closed
        acl_changed += result.acl_changed
    if documents is not None:
        for doc, _ in by_id.values():
            if doc.deleted:
                await documents.delete(doc.doc_id)
            else:
                await documents.put(
                    doc.doc_id,
                    title=doc.title,
                    content=doc.content,
                    project_id=doc.project_id,
                    acl=doc.acl,
                    source=doc.source,
                    url=doc.url,
                )
    deleted = sum(doc.deleted for doc, _ in by_id.values())
    return IngestReport(
        documents=len(by_id),
        chunks=sum(len(chunks) for _, chunks in by_id.values()),
        added=added,
        closed=closed,
        acl_changed=acl_changed,
        deleted=deleted,
    )
