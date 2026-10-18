"""Internal system endpoints."""

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel

from cyberos_ai.core.auth import current_user
from cyberos_ai.infrastructure.memory_backend import MemoryStores

router = APIRouter(prefix="/api/v1/system", tags=["system"], dependencies=[Depends(current_user)])


class InitDbResponse(BaseModel):
    backend: str  # MEMORY_BACKEND (PoC-A2)
    collection: str  # where the chunks are: the Qdrant collection, or <schema>.chunks in Postgres
    created: bool


@router.post("/init-db")
async def init_db(request: Request) -> InitDbResponse:
    """Create what the memory needs (chunks, documents, graph constraints); safe to run again."""
    settings = request.app.state.settings
    stores: MemoryStores = request.app.state.stores
    created = await stores.vectors.ensure()
    await stores.documents.ensure()
    await stores.graph.ensure()
    collection = (
        settings.qdrant_collection if stores.backend == "qdrant-neo4j" else f"{settings.postgres_schema}.chunks"
    )
    return InitDbResponse(backend=stores.backend, collection=collection, created=created)
