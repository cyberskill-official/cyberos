"""The interface every connector implements (PoC-B, #297; research.html, tầng 01 Ingestion).

The pipeline behind it (services/ingestion.py, connectors/sync.py) only sees NormalizedDocs and (group, member) pairs,
so adding a source is a new connector, never a change to the pipeline.
"""

from dataclasses import dataclass
from typing import Protocol

from cyberos_ai.services.normalized import NormalizedDoc


@dataclass(frozen=True)
class SyncBatch:
    docs: list[NormalizedDoc]
    cursor: str  # where the next sync resumes; opaque to the pipeline


class Connector(Protocol):
    source: str  # names the connector's documents and memberships ("fixture", "github"…)

    async def full_sync(self, cursor: str | None) -> SyncBatch: ...

    async def handle_event(self, event: dict) -> list[str]: ...  # the doc ids an event (webhook, change) touches

    async def resolve_acl(self, doc_id: str) -> tuple[str, ...]: ...

    async def list_ids(self) -> set[str]: ...  # the documents that still exist: the others were removed

    async def sync_identities(self) -> list[tuple[str, str]]: ...  # (group principal, member principal)
