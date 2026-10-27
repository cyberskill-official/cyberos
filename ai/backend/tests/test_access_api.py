"""Every API reads as its caller (PoC-B, #297): specs, memory search and chat scoped to the caller's principals;
the data hub and the approvals for admins only; the MCP server reads public documents only."""

from types import SimpleNamespace

import pytest
from httpx import ASGITransport, AsyncClient
from langchain_core.messages import AIMessage

from cyberos_ai.api.chat import get_agent
from cyberos_ai.api.deps import require_admin
from cyberos_ai.api.memory import get_retriever
from cyberos_ai.core.access import PUBLIC, Access
from cyberos_ai.core.auth import CurrentUser
from cyberos_ai.infrastructure.postgres.pg_document_store import PgDocumentStore
from cyberos_ai.main import create_app
from cyberos_ai.mcp.server import mcp_context
from cyberos_ai.tools.base import ToolContext
from tests.conftest import auth_headers, make_settings

ME = "7b1e0000-0000-4000-8000-000000000001"
REPO_B = "github_repo:mock/repo-b"


async def call(app, method, path, headers=None, **kwargs):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        return await client.request(method, path, headers=auth_headers() if headers is None else headers, **kwargs)


@pytest.fixture
async def documents(pg_pool, pg_schema):
    store = PgDocumentStore(pg_pool, schema=pg_schema, dimensions=4)
    await store.ensure()
    await store.put("GH-repo-b-1", title="Bí mật CANARY-7f3a9c2e51d4", content="CANARY-7f3a9c2e51d4", acl=[REPO_B])
    return store


async def test_spec_404_identical_for_missing_and_forbidden(documents):
    app = create_app(make_settings())
    app.state.tool_context = ToolContext(retriever=None, documents=documents)

    for path in ("/api/v1/specs/{}", "/api/v1/specs/{}/content"):
        hidden = await call(app, "GET", path.format("GH-repo-b-1"))
        missing = await call(app, "GET", path.format("GH-repo-b-9"))
        assert hidden.status_code == missing.status_code == 404
        assert hidden.text == missing.text.replace("GH-repo-b-9", "GH-repo-b-1")
        assert "7f3a9c2e51d4" not in hidden.text


class RecordingRetriever:
    def __init__(self):
        self.accesses = []

    async def search(self, query, as_of=None, *, access):
        self.accesses.append(access)
        return []


async def test_memory_search_scoped_to_the_caller():
    app = create_app(make_settings())
    retriever = RecordingRetriever()
    app.dependency_overrides[get_retriever] = lambda: retriever

    assert (await call(app, "POST", "/api/v1/memory/search", json={"query": "q"})).status_code == 200
    assert retriever.accesses == [Access.of({PUBLIC, f"user:{ME}"})]


class RecordingAgent:
    def __init__(self):
        self.contexts = []

    async def ask(self, user_id, session_id, text, ctx):
        self.contexts.append(ctx)
        return AIMessage("ok")


async def test_chat_builds_a_context_scoped_to_the_caller():
    app = create_app(make_settings())
    app.state.tool_context = ToolContext(retriever=None, documents=None)
    agent = RecordingAgent()
    app.dependency_overrides[get_agent] = lambda: agent

    assert (await call(app, "POST", "/api/v1/chat", json={"session_id": "s1", "message": "hi"})).status_code == 200
    [ctx] = agent.contexts
    assert ctx.access == Access.of({PUBLIC, f"user:{ME}"})


async def test_data_hub_anonymous_401_non_admin_403():
    app = create_app(make_settings(admin_user_ids="someone-else"))
    assert (await call(app, "GET", "/api/v1/data/catalog", headers={})).status_code == 401
    forbidden = await call(app, "GET", "/api/v1/data/catalog")
    assert forbidden.status_code == 403 and forbidden.json()["error"] == "FORBIDDEN"
    assert (await call(app, "DELETE", "/api/v1/data/documents/SPC-1")).status_code == 403


def test_require_admin_lets_admins_through():
    request = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(settings=make_settings(admin_user_ids=ME))))
    assert require_admin(request, CurrentUser(ME, None)).id == ME


async def test_proposal_review_requires_admin(tmp_path):
    app = create_app(make_settings(admin_user_ids="someone-else"))
    for method, path in (
        ("GET", "/api/v1/proposals"),
        ("GET", "/api/v1/proposals/PROP-SEED-001"),
        ("POST", "/api/v1/proposals/PROP-SEED-001/approve"),
        ("POST", "/api/v1/proposals/PROP-SEED-001/reject"),
    ):
        assert (await call(app, method, path, json={})).status_code == 403, path


def test_mcp_reads_public_documents_only():
    assert mcp_context(ToolContext(retriever=None, documents=None)).access == Access.of({PUBLIC})
