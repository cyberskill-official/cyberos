"""Tools read the memory as the asker (PoC-B, #297): a ToolContext scoped to an Access, and none without one."""

import pytest

from cyberos_ai.core.access import PUBLIC, Access
from cyberos_ai.infrastructure.postgres.pg_document_store import PgDocumentStore
from cyberos_ai.services.scoped import ScopedDocuments, ScopedRetriever
from cyberos_ai.tools.base import ToolContext
from cyberos_ai.tools.sdd_knowledge import GetFullSpecContent, ListSddSpecs, SearchSddKnowledge

REPO_B = "github_repo:mock/repo-b"
OUTSIDER = Access.of({PUBLIC, "user:u2"})


class RecordingRetriever:
    def __init__(self):
        self.calls = []

    async def search(self, query, as_of=None, project_id=None, *, access):
        self.calls.append((query, as_of, project_id, access))
        return []


@pytest.fixture
async def documents(pg_pool, pg_schema):
    store = PgDocumentStore(pg_pool, schema=pg_schema, dimensions=4)
    await store.ensure()
    await store.put("SPC-1", title="Đặt hàng", content="đặt hàng", acl=[PUBLIC])
    await store.put("GH-repo-b-1", title="Bí mật CANARY-7f3a9c2e51d4", content="CANARY-7f3a9c2e51d4", acl=[REPO_B])
    return store


async def test_scoped_retriever_binds_access():
    raw = RecordingRetriever()
    await ScopedRetriever(raw, OUTSIDER).search("q", project_id="CyberOS")
    assert raw.calls == [("q", None, "CyberOS", OUTSIDER)]


async def test_scoped_documents_hides_restricted(documents):
    scoped = ScopedDocuments(documents, OUTSIDER)
    assert await scoped.get("GH-repo-b-1") is None
    assert [d.spec_id for d in await scoped.all()] == ["SPC-1"]
    assert await scoped.visible_ids(["SPC-1", "GH-repo-b-1"]) == {"SPC-1"}


async def test_tool_context_scoped(documents):
    root = ToolContext(retriever=RecordingRetriever(), documents=documents)
    ctx = root.scoped(OUTSIDER)
    assert ctx.access == OUTSIDER
    assert isinstance(ctx.documents, ScopedDocuments) and isinstance(ctx.retriever, ScopedRetriever)
    assert root.access is None  # scoping returns a new context; the root stays unscoped


async def test_tools_on_scoped_context_hide_restricted(documents):
    ctx = ToolContext(retriever=RecordingRetriever(), documents=documents).scoped(OUTSIDER)
    hidden = await GetFullSpecContent().execute({"spec_id": "GH-repo-b-1"}, ctx)
    missing = await GetFullSpecContent().execute({"spec_id": "GH-repo-b-404"}, ctx)
    catalog = await ListSddSpecs().execute({}, ctx)

    assert hidden == missing.replace("GH-repo-b-404", "GH-repo-b-1")
    assert "7f3a9c2e51d4" not in catalog and "(1)" in catalog


async def test_unscoped_context_fails_closed(documents):
    root = ToolContext(retriever=RecordingRetriever(), documents=documents)
    for tool, args in ((GetFullSpecContent(), {"spec_id": "GH-repo-b-1"}), (SearchSddKnowledge(), {"query": "bí mật"})):
        out = await tool.execute(args, root)
        assert out.startswith("Lỗi:") and "7f3a9c2e51d4" not in out


async def test_scoped_reads_record_what_the_reader_got(documents):
    ctx = ToolContext(retriever=RecordingRetriever(), documents=documents).scoped(OUTSIDER)
    await ctx.documents.get("SPC-1")
    await ctx.documents.get("GH-repo-b-1")  # hidden: nothing read
    await ctx.documents.visible_ids(["GH-repo-b-1"])  # a check, not a read
    assert ctx.reads == {"SPC-1"}
    await ctx.documents.all()
    assert ctx.reads == {"SPC-1"}  # the catalog lists what the reader may see


async def test_hidden_ids_are_documents_the_reader_may_not_read(documents):
    scoped = ScopedDocuments(documents, OUTSIDER)
    assert await scoped.hidden_ids({"SPC-1", "GH-repo-b-1", "SHA-256"}) == {"GH-repo-b-1"}
