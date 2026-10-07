"""Qdrant connection and collection setup."""

from fastapi import Request
from qdrant_client import AsyncQdrantClient, models
from qdrant_client.http.exceptions import ResponseHandlingException

from cyberos_ai.core.exceptions import DependencyUnavailableError


def get_qdrant(request: Request) -> AsyncQdrantClient:
    return request.app.state.qdrant


async def ensure_collection(client: AsyncQdrantClient, name: str, dimensions: int) -> bool:
    """Create the collection with cosine distance if it is missing; True when it was created."""
    try:
        if await client.collection_exists(name):
            return False
        await client.create_collection(
            name, vectors_config=models.VectorParams(size=dimensions, distance=models.Distance.COSINE)
        )
        return True
    except ResponseHandlingException as exc:
        raise DependencyUnavailableError("qdrant", str(exc)) from exc


async def search_chunks(
    client: AsyncQdrantClient, collection: str, vector: list[float], limit: int
) -> list[models.ScoredPoint]:
    """The `limit` chunks nearest to `vector`, with their payloads."""
    try:
        response = await client.query_points(collection, query=vector, limit=limit, with_payload=True)
    except ResponseHandlingException as exc:
        raise DependencyUnavailableError("qdrant", str(exc)) from exc
    return response.points
