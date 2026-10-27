"""Whole SDD documents in a vectorless Qdrant collection, read by spec id (point 4 on #266; issue 2.2 tool 2)."""

import uuid
from collections.abc import Iterable, Sequence

from qdrant_client import AsyncQdrantClient, models
from qdrant_client.http.exceptions import ResponseHandlingException

from cyberos_ai.core.access import Access
from cyberos_ai.core.exceptions import DependencyUnavailableError
from cyberos_ai.infrastructure.qdrant import reads_public, require_public
from cyberos_ai.services.memory_ports import SpecDocument

_NAMESPACE = uuid.UUID("0b8f3c2e-4f4a-4c38-9f0e-5c1b6a7d2e91")


class QdrantDocumentStore:
    """The DocumentStore port on one vectorless Qdrant collection."""

    def __init__(self, client: AsyncQdrantClient, *, collection: str) -> None:
        self._client = client
        self._collection = collection

    async def ensure(self) -> None:
        async with _unavailable_as_error():
            if not await self._client.collection_exists(self._collection):
                await self._client.create_collection(self._collection, vectors_config={})

    async def put(
        self,
        spec_id: str,
        *,
        title: str,
        content: str,
        project_id: str = "CyberOS",
        acl: Sequence[str],
        source: str = "sdd-file",
        url: str | None = None,
    ) -> None:
        require_public(acl)
        point = models.PointStruct(
            id=_point_id(spec_id),
            vector={},
            payload={"spec_id": spec_id, "title": title, "content": content, "project_id": project_id},
        )
        async with _unavailable_as_error():
            await self._client.upsert(self._collection, points=[point])

    async def get(self, spec_id: str, *, access: Access) -> SpecDocument | None:
        if not reads_public(access):
            return None
        async with _unavailable_as_error():
            points = await self._client.retrieve(self._collection, ids=[_point_id(spec_id)], with_payload=True)
        if not points:
            return None
        payload = points[0].payload
        return SpecDocument(
            payload["spec_id"], payload.get("title", ""), payload["content"], payload.get("project_id", "CyberOS")
        )

    async def delete(self, spec_id: str) -> None:
        async with _unavailable_as_error():
            await self._client.delete(
                self._collection, points_selector=models.PointIdsList(points=[_point_id(spec_id)])
            )

    async def visible_ids(self, ids: Iterable[str], *, access: Access) -> set[str]:
        return {i for i in set(ids) if await self.get(i, access=access) is not None}

    async def all(self, *, access: Access) -> list[SpecDocument]:
        """Every stored spec, by id (the catalog of list_sdd_specs); everything here is public."""
        if not reads_public(access):
            return []
        docs, offset = [], None
        async with _unavailable_as_error():
            while True:
                points, offset = await self._client.scroll(
                    self._collection, limit=256, offset=offset, with_payload=True, with_vectors=False
                )
                docs += [
                    SpecDocument(
                        p.payload["spec_id"],
                        p.payload.get("title", ""),
                        p.payload["content"],
                        p.payload.get("project_id", "CyberOS"),
                    )
                    for p in points
                ]
                if offset is None:
                    break
        return sorted(docs, key=lambda d: d.spec_id)


def _point_id(spec_id: str) -> str:
    return str(uuid.uuid5(_NAMESPACE, spec_id))


class _unavailable_as_error:
    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc, tb):
        if exc_type is not None and issubclass(exc_type, ResponseHandlingException):
            raise DependencyUnavailableError("qdrant", str(exc)) from exc
        return False
