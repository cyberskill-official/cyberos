"""Spec cards for the chat's citation badges (issue 3.4): title, owner and status, read from the spec's frontmatter."""

from typing import Annotated

from fastapi import APIRouter, Depends, Path, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from cyberos_ai.core.auth import current_user
from cyberos_ai.infrastructure.document_store import DocumentStore
from cyberos_ai.services.chunking import SpecChunk, parse_frontmatter

router = APIRouter(prefix="/api/v1/specs", tags=["specs"], dependencies=[Depends(current_user)])

SpecId = Annotated[str, Path(pattern=r"^[A-Za-z0-9_.-]{1,64}$")]
DEFAULT_STATUS = SpecChunk.model_fields["status"].default  # ingestion's status when the frontmatter has none


class SpecCard(BaseModel):
    spec_id: str
    title: str
    owner: str | None
    status: str


def get_documents(request: Request) -> DocumentStore:
    return request.app.state.tool_context.documents


@router.get("/{spec_id}", responses={404: {"description": "no spec with this id"}})
async def spec_card(spec_id: SpecId, documents: Annotated[DocumentStore, Depends(get_documents)]) -> SpecCard:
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
