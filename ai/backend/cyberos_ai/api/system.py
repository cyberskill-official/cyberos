"""Internal system endpoints."""

from typing import Annotated

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel
from qdrant_client import AsyncQdrantClient

from cyberos_ai.core.auth import current_user
from cyberos_ai.infrastructure.qdrant import ensure_collection, get_qdrant

router = APIRouter(prefix="/api/v1/system", tags=["system"], dependencies=[Depends(current_user)])


class InitDbResponse(BaseModel):
    collection: str
    created: bool


@router.post("/init-db")
async def init_db(request: Request, qdrant: Annotated[AsyncQdrantClient, Depends(get_qdrant)]) -> InitDbResponse:
    settings = request.app.state.settings
    created = await ensure_collection(qdrant, settings.qdrant_collection, settings.embedding_dimensions)
    return InitDbResponse(collection=settings.qdrant_collection, created=created)
