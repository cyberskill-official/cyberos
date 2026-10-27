"""A connector over a local folder of mock documents (PoC-B, #297): manifest.yaml lists them with their ACLs,
members.yaml the members of each group. It stands in for GitHub and Google Drive until their credentials exist."""

import hashlib
from pathlib import Path

import yaml

from cyberos_ai.connectors.base import SyncBatch
from cyberos_ai.services.chunking import parse_frontmatter
from cyberos_ai.services.normalized import NormalizedDoc
from cyberos_ai.services.provenance import source_revision


class FixtureConnector:
    def __init__(self, root: Path, *, project_id: str = "CyberOS") -> None:
        self._root = root
        self._project_id = project_id
        self.source = str(self._manifest().get("source") or "fixture")

    async def full_sync(self, cursor: str | None) -> SyncBatch:
        """Every document: the folder is small, so each sync reads it whole; the cursor is its content hash."""
        docs = [self._doc(entry) for entry in self._entries()]
        digest = hashlib.sha256("".join(d.revision.content_hash + ",".join(d.acl) for d in docs).encode()).hexdigest()
        return SyncBatch(docs=docs, cursor=digest[:16])

    async def handle_event(self, event: dict) -> list[str]:
        """{"paths": [...]}: the documents of the changed files."""
        paths = set(event.get("paths", []))
        return [entry["id"] for entry in self._entries() if entry["path"] in paths]

    async def resolve_acl(self, doc_id: str) -> tuple[str, ...]:
        entry = next((e for e in self._entries() if e["id"] == doc_id), None)
        return tuple(entry["acl"]) if entry else ()  # unknown: nobody

    async def list_ids(self) -> set[str]:
        return {entry["id"] for entry in self._entries()}

    async def sync_identities(self) -> list[tuple[str, str]]:
        path = self._root / "members.yaml"
        rows = yaml.safe_load(path.read_text(encoding="utf-8")) if path.exists() else []
        return [(str(group), str(member)) for group, member in rows or []]

    def _manifest(self) -> dict:
        return yaml.safe_load((self._root / "manifest.yaml").read_text(encoding="utf-8")) or {}

    def _entries(self) -> list[dict]:
        return list(self._manifest().get("documents") or [])

    def _doc(self, entry: dict) -> NormalizedDoc:
        text = (self._root / entry["path"]).read_text(encoding="utf-8")
        meta, body = parse_frontmatter(text)
        return NormalizedDoc(
            doc_id=entry["id"],
            source=self.source,
            kind=str(entry.get("kind") or "doc"),
            title=str(entry.get("title") or entry["id"]),
            body=body,
            content=text,
            acl=tuple(entry.get("acl") or ()),
            project_id=self._project_id,
            status=str(meta.get("status") or "APPROVED"),
            revision=source_revision(entry["id"], text, meta),
            url=entry.get("url"),
        )
