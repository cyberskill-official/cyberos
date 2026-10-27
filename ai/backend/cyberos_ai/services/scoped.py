"""The memory as one reader sees it (PoC-B, #297): the stores with that reader's Access bound in.

Tools and the specs API read through these and never pass an Access themselves, so a tool cannot forget it; the raw
stores need one on every read and fail when it is missing. Every document a read returns is added to `reads`: the
chat tags a turn with them, to hide it once the reader loses one of them.
"""

from collections.abc import Iterable

from cyberos_ai.core.access import Access
from cyberos_ai.services.memory_ports import DocumentStore, SpecDocument
from cyberos_ai.services.retrieval import HybridRetriever, SearchResult


class ScopedRetriever:
    def __init__(self, retriever: HybridRetriever, access: Access, reads: set[str] | None = None) -> None:
        self._retriever = retriever
        self.access = access
        self.reads = reads if reads is not None else set()

    async def search(self, query: str, as_of=None, project_id: str | None = None) -> list[SearchResult]:
        results = await self._retriever.search(query, as_of, project_id, access=self.access)
        self.reads.update(i for r in results for i in r.spec_ids)
        return results


class ScopedDocuments:
    def __init__(self, documents: DocumentStore, access: Access, reads: set[str] | None = None) -> None:
        self._documents = documents
        self.access = access
        self.reads = reads if reads is not None else set()

    async def get(self, spec_id: str) -> SpecDocument | None:
        doc = await self._documents.get(spec_id, access=self.access)
        if doc is not None:
            self.reads.add(doc.spec_id)
        return doc

    async def all(self) -> list[SpecDocument]:
        docs = await self._documents.all(access=self.access)
        self.reads.update(d.spec_id for d in docs)  # the catalog shows their titles
        return docs

    async def visible_ids(self, ids: Iterable[str]) -> set[str]:
        return await self._documents.visible_ids(ids, access=self.access)

    async def hidden_ids(self, ids: Iterable[str]) -> set[str]:
        """The ids among `ids` of documents that exist and the reader may not read; other ids are no documents."""
        wanted = set(ids)
        existing = await self._documents.visible_ids(wanted, access=Access.everything())
        return existing - await self._documents.visible_ids(existing, access=self.access)
