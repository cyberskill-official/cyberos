"""The ports the long-term memory is built on (PoC-A2, #297): a vector store, a graph store and a document store.

The services (ingestion, graph ingestion, retrieval, the SDD tools) only know these; Qdrant + Neo4j and Postgres +
pgvector implement them, and one contract test suite (tests/contract) holds both to the same behaviour. Every read
takes the reader's Access and every write the document's ACL (PoC-B), with no default. Times are timezone-aware UTC;
an interval is half-open, valid_from <= t < valid_to, and an open one has no valid_to.
"""

from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import Protocol

from cyberos_ai.core.access import Access
from cyberos_ai.services.chunking import SpecChunk
from cyberos_ai.services.graph_models import GraphExtraction
from cyberos_ai.services.graph_text import GraphFact
from cyberos_ai.services.provenance import SourceRevision


@dataclass(frozen=True)
class EmbeddedChunk:
    key: str  # services/provenance.keyed_chunks
    chunk: SpecChunk
    vector: list[float]


@dataclass(frozen=True)
class ChunkHit:
    spec_id: str
    chunk_key: str
    valid_from: datetime  # (spec_id, chunk_key, valid_from) names one chunk version on every backend
    headings: list[str]
    content: str
    revision: str | None  # the spec revision the chunk was first written in
    score: float  # cosine similarity: higher is nearer
    project_id: str = "CyberOS"


@dataclass(frozen=True)
class VectorRevisionResult:
    added: int
    closed: int
    acl_changed: bool = False  # rows of the source moved to a new ACL (PoC-B)


@dataclass(frozen=True)
class RevisionResult:
    opened: int  # relationships opened by this revision
    closed: int  # relationships closed: every chunk that stated them is gone


@dataclass(frozen=True)
class DeleteResult:
    relationships: int  # deleted: no other source ever stated them
    nodes: int


@dataclass(frozen=True)
class SpecDocument:
    spec_id: str
    title: str
    content: str  # the Markdown file as written, frontmatter included
    project_id: str = "CyberOS"
    acl: tuple[str, ...] = ("public",)  # who may read it (PoC-B)
    source: str = "sdd-file"  # the connector it came from
    url: str | None = None


class StaleRevisionError(Exception):
    """A graph revision was planned from chunk keys another run has changed since; plan it again (PoC-A2)."""


class VectorStore(Protocol):
    async def ensure(self) -> bool: ...  # True when it was created

    async def known_chunk_keys(self, source_id: str) -> set[str]: ...

    async def apply_revision(
        self,
        source: SourceRevision,
        *,
        added: list[EmbeddedChunk],
        removed: set[str],
        observed_at: datetime,
        acl: Sequence[str],
    ) -> VectorRevisionResult: ...

    async def delete_source(self, source_id: str) -> int: ...  # chunks deleted, past ones included

    async def tombstone_source(
        self, source_id: str, *, superseded_by: str, observed_at: datetime
    ) -> int: ...  # chunks tombstoned: valid_to and superseded_by set

    async def search(
        self,
        vector: list[float],
        limit: int,
        as_of: datetime | None = None,
        project_id: str | None = None,
        *,
        access: Access,
    ) -> list[ChunkHit]: ...


class GraphStore(Protocol):
    async def ensure(self) -> None: ...

    async def known_chunk_keys(self, source_id: str) -> set[str]: ...

    async def apply_revision(
        self,
        source: SourceRevision,
        *,
        added: dict[str, GraphExtraction],
        removed: set[str],
        kept: set[str],
        observed_at: datetime,
    ) -> RevisionResult: ...

    async def delete_source(self, source_id: str, *, observed_at: datetime) -> DeleteResult: ...

    async def neighborhoods(
        self, terms: list[str], limit: int = 10, as_of: datetime | None = None, *, access: Access
    ) -> list[GraphFact]: ...


class DocumentStore(Protocol):
    async def ensure(self) -> None: ...

    async def put(
        self,
        spec_id: str,
        *,
        title: str,
        content: str,
        project_id: str = "CyberOS",
        acl: Sequence[str],
        source: str = "sdd-file",
        url: str | None = None,
    ) -> None: ...

    async def get(self, spec_id: str, *, access: Access) -> SpecDocument | None: ...

    async def all(self, *, access: Access) -> list[SpecDocument]: ...

    async def visible_ids(self, ids: Iterable[str], *, access: Access) -> set[str]: ...

    async def delete(self, spec_id: str) -> None: ...
