"""Qdrant connection, collection setup and the Qdrant vector store (PoC-A, PoC-A2 #297).

A point is keyed by (spec_id, chunk key, valid_from), so a chunk put back later starts a new interval. A revision
upserts its new chunks before it closes the removed ones (`valid_to` set; the point stays, for questions about the
past), so a failed embedding writes nothing. Points written before PoC-A (no `chunk_key`) are deleted on their spec's
next revision.
"""

import uuid
from collections import defaultdict
from collections.abc import Sequence
from datetime import UTC, datetime

from qdrant_client import AsyncQdrantClient, models
from qdrant_client.http.exceptions import ResponseHandlingException, UnexpectedResponse

from cyberos_ai.core.access import PUBLIC, Access
from cyberos_ai.core.exceptions import CollectionMismatchError, DependencyUnavailableError
from cyberos_ai.services.chunking import SpecChunk
from cyberos_ai.services.memory_ports import ChunkHit, EmbeddedChunk, VectorRevisionResult
from cyberos_ai.services.provenance import SourceRevision

UPSERT_BATCH = 100
_POINT_NAMESPACE = uuid.UUID("5f0c1e52-8a9e-4d0b-9a57-3c6a1c9b2e10")
_BEFORE_PROVENANCE = datetime(1970, 1, 1, tzinfo=UTC)  # the valid_from a point written before PoC-A reports
_PAYLOAD_INDEXES = {
    "spec_id": models.PayloadSchemaType.KEYWORD,
    "chunk_key": models.PayloadSchemaType.KEYWORD,
    "valid_from": models.PayloadSchemaType.DATETIME,
    "valid_to": models.PayloadSchemaType.DATETIME,
}


def require_public(acl: Sequence[str]) -> None:
    """Qdrant + Neo4j hold public documents only (PoC-B): a document with another ACL needs the Postgres backend."""
    if list(acl) != [PUBLIC]:
        raise ValueError(f"ACL {list(acl)} needs MEMORY_BACKEND=postgres: Qdrant + Neo4j hold public documents only")


def reads_public(access: Access) -> bool:
    return access.unrestricted or PUBLIC in access.principals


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


class QdrantVectorStore:
    """The VectorStore port on one Qdrant collection."""

    def __init__(self, client: AsyncQdrantClient, *, collection: str, dimensions: int) -> None:
        self._client = client
        self._collection = collection
        self._dimensions = dimensions

    async def ensure(self) -> bool:
        created = await ensure_collection(self._client, self._collection, self._dimensions)
        # the filters of a revision and of a search; Postgres has its own indexes, so the comparison stays fair
        for field, schema in _PAYLOAD_INDEXES.items():
            await self._client.create_payload_index(self._collection, field_name=field, field_schema=schema)
        return created

    async def known_chunk_keys(self, source_id: str) -> set[str]:
        return set(await self._open_points(source_id))

    async def apply_revision(
        self,
        source: SourceRevision,
        *,
        added: list[EmbeddedChunk],
        removed: set[str],
        observed_at: datetime,
        acl: Sequence[str],
    ) -> VectorRevisionResult:
        require_public(acl)
        await self._drop_legacy(source.source_id)
        open_points = await self._open_points(source.source_id)
        points = [
            models.PointStruct(
                id=point_id(source.source_id, e.key, observed_at),
                vector=e.vector,
                payload=_payload(source, e.key, e.chunk, observed_at),
            )
            for e in added
        ]
        for i in range(0, len(points), UPSERT_BATCH):
            await self._client.upsert(self._collection, points=points[i : i + UPSERT_BATCH])
        stale = [pid for key in removed for pid in open_points.get(key, [])]
        if stale:
            await self._client.set_payload(
                self._collection, payload={"valid_to": observed_at.isoformat()}, points=stale
            )
        return VectorRevisionResult(added=len(points), closed=len(stale))

    async def delete_source(self, source_id: str) -> int:
        """Every point of the spec, closed ones included: a deleted source leaves nothing behind."""
        of_spec = models.Filter(must=[_of_spec(source_id)])
        removed = (await self._client.count(self._collection, count_filter=of_spec, exact=True)).count
        await self._client.delete(self._collection, points_selector=models.FilterSelector(filter=of_spec))
        return removed

    async def tombstone_source(self, source_id: str, *, superseded_by: str, observed_at: datetime) -> int:
        """Tombstone all open chunks of source_id: sets valid_to and superseded_by without deleting."""
        still_open = models.Filter(
            must=[_of_spec(source_id), models.IsEmptyCondition(is_empty=models.PayloadField(key="valid_to"))]
        )
        count = (await self._client.count(self._collection, count_filter=still_open, exact=True)).count
        if count > 0:
            await self._client.set_payload(
                self._collection,
                payload={"valid_to": observed_at.isoformat(), "superseded_by": superseded_by},
                points=models.FilterSelector(filter=still_open),
            )
        return count

    async def search(
        self,
        vector: list[float],
        limit: int,
        as_of: datetime | None = None,
        project_id: str | None = None,
        *,
        access: Access,
    ) -> list[ChunkHit]:
        if not reads_public(access):
            return []
        points = await search_chunks(self._client, self._collection, vector, limit, as_of)
        hits = [_hit(p) for p in points]
        if project_id and project_id.strip():
            hits = [h for h in hits if h.project_id == project_id.strip()]
        return hits

    async def _drop_legacy(self, spec_id: str) -> None:
        legacy = models.Filter(
            must=[_of_spec(spec_id), models.IsEmptyCondition(is_empty=models.PayloadField(key="chunk_key"))]
        )
        await self._client.delete(self._collection, points_selector=models.FilterSelector(filter=legacy))

    async def _open_points(self, spec_id: str) -> dict[str, list[str]]:
        """The spec's open points by chunk key (a key normally has one point; more only after a crash mid-run)."""
        still_open = models.Filter(
            must=[_of_spec(spec_id), models.IsEmptyCondition(is_empty=models.PayloadField(key="valid_to"))]
        )
        found: dict[str, list[str]] = defaultdict(list)
        offset = None
        while True:
            points, offset = await self._client.scroll(
                self._collection,
                scroll_filter=still_open,
                limit=256,
                offset=offset,
                with_payload=True,
                with_vectors=False,
            )
            for point in points:
                if "chunk_key" in point.payload:  # a point from before PoC-A: the next revision deletes it
                    found[point.payload["chunk_key"]].append(str(point.id))
            if offset is None:
                return found


def point_id(spec_id: str, key: str, valid_from: datetime) -> str:
    return str(uuid.uuid5(_POINT_NAMESPACE, f"{spec_id}#{key}#{valid_from.isoformat()}"))


def _payload(source: SourceRevision, key: str, chunk: SpecChunk, now: datetime) -> dict:
    # `revision` is the spec revision the chunk was first written in: an unchanged chunk keeps its point, and so its
    # first revision, across later revisions of the document
    return chunk.model_dump() | {
        "chunk_key": key,
        "revision": source.revision,
        "valid_from": now.isoformat(),
        "valid_to": None,
    }


def _hit(point: models.ScoredPoint) -> ChunkHit:
    payload = point.payload
    valid_from = payload.get("valid_from")
    return ChunkHit(
        spec_id=payload["spec_id"],
        chunk_key=payload.get("chunk_key", ""),
        valid_from=datetime.fromisoformat(valid_from) if valid_from else _BEFORE_PROVENANCE,
        headings=payload["headings"],
        content=payload["content"],
        revision=payload.get("revision"),
        score=point.score,
        project_id=payload.get("project_id", "CyberOS"),
    )


def _of_spec(spec_id: str) -> models.FieldCondition:
    return models.FieldCondition(key="spec_id", match=models.MatchValue(value=spec_id))
