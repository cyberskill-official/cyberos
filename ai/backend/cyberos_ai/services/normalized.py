"""A document from any source, in the one shape the pipeline ingests (PoC-B, #297).

A connector turns what it reads (a Markdown file, a GitHub issue, a Google Doc) into a NormalizedDoc: Markdown to chunk,
the whole text to read back, and who may read it. The pipeline behind it never learns which source it was.
"""

from dataclasses import dataclass
from pathlib import Path

from cyberos_ai.core.access import PUBLIC
from cyberos_ai.services.chunking import SpecChunk, parse_frontmatter
from cyberos_ai.services.doc_ids import DOC_ID_RE
from cyberos_ai.services.provenance import SourceRevision, source_revision


@dataclass(frozen=True)
class NormalizedDoc:
    doc_id: str  # services/doc_ids.py: what citations and the specs API use
    source: str  # the connector: "sdd-file", "fixture", "github"…
    kind: str  # spec, issue, doc, sheet…
    title: str
    body: str  # Markdown without frontmatter: what is chunked
    content: str  # the whole text, read back by get_full_spec_content
    acl: tuple[str, ...]  # who may read it; () is nobody
    project_id: str
    status: str
    revision: SourceRevision
    url: str | None = None
    deleted: bool = False  # gone from its source: its chunks close and the document is removed

    def __post_init__(self) -> None:
        if not DOC_ID_RE.match(self.doc_id):
            raise ValueError(f"invalid doc id {self.doc_id!r}: letters, digits, '.', '_' and '-' only, at most 64")


def normalized_from_path(path: Path) -> NormalizedDoc:
    """An SDD Markdown file: public, its id and title from the frontmatter (else the file name)."""
    text = path.read_text(encoding="utf-8")
    meta, body = parse_frontmatter(text)
    doc_id = str(meta.get("id") or path.stem)
    return NormalizedDoc(
        doc_id=doc_id,
        source="sdd-file",
        kind="spec",
        title=str(meta.get("title") or doc_id),
        body=body,
        content=text,
        acl=(PUBLIC,),
        project_id=_project(path, meta),
        # the status the spec declares (APPROVED, DRAFT…); a spec without one keeps the schema's default
        status=str(meta.get("status") or SpecChunk.model_fields["status"].default),
        revision=source_revision(doc_id, text, meta),
    )


def _project(path: Path, meta: dict) -> str:
    """From the frontmatter ('project' or 'project_id'), else a project folder inside knowledge/, else CyberOS."""
    project_id = str(meta.get("project") or meta.get("project_id") or "")
    if not project_id and "knowledge" in path.parts:
        idx = path.parts.index("knowledge")
        if len(path.parts) > idx + 2 and path.parts[idx + 1] not in ("proposals", "docs", "archive", "."):
            project_id = path.parts[idx + 1]
    return project_id or "CyberOS"
