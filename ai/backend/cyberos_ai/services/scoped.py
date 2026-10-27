"""The memory as one reader sees it (PoC-B, #297): the stores with that reader's Access bound in.

Tools and the specs API read through these and never pass an Access themselves, so a tool cannot forget it; the raw
stores need one on every read and fail when it is missing.
"""

from collections.abc import Iterable

from cyberos_ai.core.access import Access
from cyberos_ai.services.memory_ports import DocumentStore, SpecDocument
from cyberos_ai.services.retrieval import HybridRetriever, SearchResult


class ScopedRetriever:
    def __init__(self, retriever: HybridRetriever, access: Access) -> None:
        self._retriever = retriever
        self.access = access

    async def search(self, query: str, as_of=None, project_id: str | None = None) -> list[SearchResult]:
        return await self._retriever.search(query, as_of, project_id, access=self.access)


class ScopedDocuments:
    def __init__(self, documents: DocumentStore, access: Access) -> None:
        self._documents = documents
        self.access = access

    async def get(self, spec_id: str) -> SpecDocument | None:
        return await self._documents.get(spec_id, access=self.access)

    async def all(self) -> list[SpecDocument]:
        return await self._documents.all(access=self.access)

    async def visible_ids(self, ids: Iterable[str]) -> set[str]:
        return await self._documents.visible_ids(ids, access=self.access)
