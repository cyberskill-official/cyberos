import hashlib
from typing import Annotated

from fastapi import APIRouter, Depends, Path
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from cyberos_ai.api.deps import scoped_context
from cyberos_ai.core.auth import current_user
from cyberos_ai.services.chunking import SpecChunk, parse_frontmatter
from cyberos_ai.services.doc_ids import DOC_ID_RE
from cyberos_ai.services.scoped import ScopedDocuments
from cyberos_ai.tools.base import ToolContext

router = APIRouter(prefix="/api/v1/specs", tags=["specs"], dependencies=[Depends(current_user)])

SpecId = Annotated[str, Path(pattern=DOC_ID_RE.pattern)]
DEFAULT_STATUS = SpecChunk.model_fields["status"].default  # ingestion's status when the frontmatter has none


class SpecCard(BaseModel):
    spec_id: str
    title: str
    owner: str | None
    status: str


class SpecContentResponse(BaseModel):
    spec_id: str
    title: str
    owner: str | None
    status: str
    content: str
    content_hash: str  # SHA-256 digest


def get_documents(ctx: Annotated[ToolContext | None, Depends(scoped_context)]) -> ScopedDocuments:
    """The documents as the caller may read them: one they may not read is a 404, like one that does not exist."""
    return ctx.documents


@router.get("/{spec_id}", responses={404: {"description": "no spec with this id"}})
async def spec_card(spec_id: SpecId, documents: Annotated[ScopedDocuments, Depends(get_documents)]) -> SpecCard:
    doc = await documents.get(spec_id)
    if doc is None:
        return JSONResponse(status_code=404, content={"error": "SPEC_NOT_FOUND", "message": f"no spec {spec_id}"})
    meta, _ = parse_frontmatter(doc.content)
    owner = meta.get("owner") or meta.get("author")
    return SpecCard(
        spec_id=doc.spec_id,
        title=doc.title or spec_id,
        owner=str(owner) if owner else None,
        status=str(meta.get("status") or DEFAULT_STATUS),
    )


@router.get("/{spec_id}/content", responses={404: {"description": "no spec with this id"}})
async def spec_content(
    spec_id: SpecId, documents: Annotated[ScopedDocuments, Depends(get_documents)]
) -> SpecContentResponse:
    doc = await documents.get(spec_id)
    if doc is None:
        return JSONResponse(status_code=404, content={"error": "SPEC_NOT_FOUND", "message": f"no spec {spec_id}"})
    meta, _ = parse_frontmatter(doc.content)
    owner = meta.get("owner") or meta.get("author")
    content_hash = hashlib.sha256(doc.content.encode("utf-8")).hexdigest()
    return SpecContentResponse(
        spec_id=doc.spec_id,
        title=doc.title or spec_id,
        owner=str(owner) if owner else None,
        status=str(meta.get("status") or DEFAULT_STATUS),
        content=doc.content,
        content_hash=content_hash,
    )
