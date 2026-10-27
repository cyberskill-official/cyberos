"""One sync of a connector into the memory (PoC-B, #297).

Memberships first (a revoked member stops counting from the next request), then the documents with their ACLs; a
document the source no longer lists is closed and removed. The project's cached answers are dropped when anything
changed. With a graph store and an extractor, the graph follows the documents (slow on a local model: PoC-B T1b).
"""

from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, Protocol

from cyberos_ai.connectors.base import Connector
from cyberos_ai.core.access import Access
from cyberos_ai.services.graph_ingestion import ingest_graph_revision
from cyberos_ai.services.ingestion import Embedder, IngestReport, doc_chunks, ingest_normalized
from cyberos_ai.services.memory_ports import DocumentStore, GraphStore, VectorStore
from cyberos_ai.services.normalized import NormalizedDoc
from cyberos_ai.services.provenance import SourceRevision


class Identities(Protocol):
    async def replace_members(self, source: str, members: list[tuple[str, str]]) -> bool: ...


@dataclass(frozen=True)
class SyncReport:
    ingest: IngestReport
    members_changed: bool
    cursor: str

    @property
    def changed(self) -> bool:
        return self.ingest.changed or self.members_changed


async def run_sync(
    connector: Connector,
    *,
    embedder: Embedder,
    vectors: VectorStore,
    documents: DocumentStore,
    identities: Identities,
    cache: Any | None = None,
    project_id: str = "CyberOS",
    graph: GraphStore | None = None,
    extractor: Any | None = None,
    observed_at: datetime | None = None,
) -> SyncReport:
    now = observed_at or datetime.now(UTC)
    members_changed = await identities.replace_members(connector.source, await connector.sync_identities())
    batch = await connector.full_sync(None)
    live = await connector.list_ids() | {d.doc_id for d in batch.docs}
    stored = await documents.all(access=Access.everything())
    gone = [_tombstone(d.spec_id, connector.source, project_id) for d in stored if d.source == connector.source]
    gone = [d for d in gone if d.doc_id not in live]
    report = await ingest_normalized(
        [*batch.docs, *gone], embedder=embedder, vectors=vectors, documents=documents, observed_at=now
    )
    if graph is not None and extractor is not None:
        for doc in batch.docs:
            await ingest_graph_revision(
                doc.revision, doc_chunks(doc), extractor=extractor, store=graph, observed_at=now
            )
        for doc in gone:
            await graph.delete_source(doc.doc_id, observed_at=now)
    synced = SyncReport(ingest=report, members_changed=members_changed, cursor=batch.cursor)
    if cache is not None and synced.changed:
        await cache.bump_version(project_id)
    return synced


def _tombstone(doc_id: str, source: str, project_id: str) -> NormalizedDoc:
    """A document its source no longer lists: ingesting it closes its chunks and removes it."""
    return NormalizedDoc(
        doc_id=doc_id,
        source=source,
        kind="deleted",
        title=doc_id,
        body="",
        content="",
        acl=(),
        project_id=project_id,
        status="DELETED",
        revision=SourceRevision(doc_id, "deleted", ""),
        deleted=True,
    )
