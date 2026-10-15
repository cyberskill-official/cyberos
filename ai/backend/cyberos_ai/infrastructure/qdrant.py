"""Qdrant connection and collection setup."""

from datetime import datetime

from fastapi import Request
from qdrant_client import AsyncQdrantClient, models
from qdrant_client.http.exceptions import ResponseHandlingException, UnexpectedResponse

from cyberos_ai.core.exceptions import CollectionMismatchError, DependencyUnavailableError


def get_qdrant(request: Request) -> AsyncQdrantClient:
    return request.app.state.qdrant


async def ensure_collection(client: AsyncQdrantClient, name: str, dimensions: int) -> bool:
    """Create the collection with cosine distance if it is missing; True when it was created.

    An existing collection of another vector size (a different embedding model) is refused: drop it and re-ingest.
    """
    try:
        if await client.collection_exists(name):
            size = (await client.get_collection(name)).config.params.vectors.size
            if size != dimensions:
                raise CollectionMismatchError(
                    f"collection {name} holds {size}-dimensional vectors but EMBEDDING_DIMENSIONS is {dimensions}; "
                    "delete the collection and ingest again"
                )
            return False
        await client.create_collection(
            name, vectors_config=models.VectorParams(size=dimensions, distance=models.Distance.COSINE)
        )
        return True
    except ResponseHandlingException as exc:
        raise DependencyUnavailableError("qdrant", str(exc)) from exc


def validity_filter(as_of: datetime | None) -> models.Filter:
    """Chunks valid now (`valid_to` unset), or valid at `as_of`: valid_from <= as_of < valid_to (PoC-A, #297).

    A point written before PoC-A has neither field: it counts as current and is left out of questions about the past.
    """
    if as_of is None:
        return models.Filter(must=[models.IsEmptyCondition(is_empty=models.PayloadField(key="valid_to"))])
    return models.Filter(
        must=[
            models.FieldCondition(key="valid_from", range=models.DatetimeRange(lte=as_of)),
            models.Filter(
                should=[
                    models.IsEmptyCondition(is_empty=models.PayloadField(key="valid_to")),
                    models.FieldCondition(key="valid_to", range=models.DatetimeRange(gt=as_of)),
                ]
            ),
        ]
    )


async def search_chunks(
    client: AsyncQdrantClient, collection: str, vector: list[float], limit: int, as_of: datetime | None = None
) -> list[models.ScoredPoint]:
    """The `limit` chunks nearest to `vector` among those valid now, or at `as_of`, with their payloads."""
    try:
        response = await client.query_points(
            collection, query=vector, query_filter=validity_filter(as_of), limit=limit, with_payload=True
        )
    except ResponseHandlingException as exc:
        raise DependencyUnavailableError("qdrant", str(exc)) from exc
    except UnexpectedResponse as exc:
        if exc.status_code == 404:
            detail = f"collection {collection} does not exist: run POST /api/v1/system/init-db, then the ingestion"
            raise DependencyUnavailableError("qdrant", detail) from exc
        raise DependencyUnavailableError("qdrant", f"HTTP {exc.status_code}") from exc
    return response.points
