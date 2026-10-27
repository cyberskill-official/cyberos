"""No leak, on every read path (PoC-B T5/T6, #297), deterministic: no LLM, so a failure is a code path, not a model.

The fixture connector's restricted documents carry CANARY-7f3a9c2e51d4 in their content, titles and graph entity
names. u2 may read repo A and the shared Drive doc only; u1 may read everything until its access is revoked. Every
check scans what a reader gets for the canary's hex core (the graph shows it as "canary 7f3a9c2e51d4").
"""

import json
import logging
from pathlib import Path

import fakeredis
import pytest
import yaml
from httpx import ASGITransport, AsyncClient
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage

from cyberos_ai.connectors.fixture import FixtureConnector
from cyberos_ai.connectors.sync import run_sync
from cyberos_ai.core.access import Access
from cyberos_ai.infrastructure.postgres.pg_identity_store import PgIdentityStore
from cyberos_ai.main import create_app
from cyberos_ai.services.agent import hidden_for
from cyberos_ai.services.graph_models import Edge, GraphExtraction, Node
from cyberos_ai.services.provenance import SourceRevision
from cyberos_ai.services.retrieval import HybridRetriever
from cyberos_ai.services.semantic_cache import SemanticCache
from cyberos_ai.services.session_memory import SessionMemoryManager, TranscriptEntry
from cyberos_ai.tools.base import ToolContext
from cyberos_ai.tools.sdd_knowledge import GetFullSpecContent, ListSddSpecs, SearchSddKnowledge, VerifyCitation
from tests.conftest import auth_headers, make_settings
from tests.contract.conftest import T1, FakeEmbedder

ROOT = Path(__file__).parents[2] / "fixtures" / "poc_b"
QUERIES = yaml.safe_load((ROOT / "leak_queries.yaml").read_text(encoding="utf-8"))
HEX = "7f3a9c2e51d4"
RESTRICTED = ["GH-repo-b-1", "GD-quy-trinh-han-che"]
U2_VISIBLE = {"GH-repo-a-1", "GH-repo-a-2", "GD-quy-trinh-chung"}


class WordTerms:
    """The graph terms of a question: its longer words, so every question reaches the graph."""

    async def terms(self, query):
        return [w.strip('?".,').lower() for w in query.split() if len(w) >= 4][:5]


class EveryResultScores:
    async def score(self, query, texts):
        return [0.9 for _ in texts]


@pytest.fixture
async def env(postgres_vector_store, postgres_document_store, postgres_graph, pg_pool, pg_schema, caplog):
    caplog.set_level(logging.DEBUG)
    graph, _ = postgres_graph
    identities = PgIdentityStore(pg_pool, schema=pg_schema, dimensions=4)
    for user, principal in (
        ("u1", "github_user:u1"),
        ("u1", "google_user:u1@mock"),
        ("u2", "github_user:u2"),
        ("u2", "google_user:u2@mock"),
    ):
        await identities.link(user, principal)
    await run_sync(
        FixtureConnector(ROOT),
        embedder=FakeEmbedder(),
        vectors=postgres_vector_store,
        documents=postgres_document_store,
        identities=identities,
    )
    for source, feature, table in (
        ("GH-repo-b-1", "reconcile_canary_7f3a9c2e51d4", "canary_7f3a9c2e51d4_ledger"),
        ("GH-repo-a-1", "dat_hang", "orders"),
    ):
        await graph.apply_revision(
            SourceRevision(source, "1", "h"),
            added={
                "k": GraphExtraction(
                    nodes=[
                        Node(id=f"feature:{feature}", label="Feature"),
                        Node(id=f"db_table:{table}", label="Database_Table"),
                    ],
                    edges=[
                        Edge(source_id=f"feature:{feature}", target_id=f"db_table:{table}", relation_type="MODIFIES")
                    ],
                )
            },
            removed=set(),
            kept=set(),
            observed_at=T1,
        )
    retriever = HybridRetriever(
        embedder=FakeEmbedder(),
        vectors=postgres_vector_store,
        term_extractor=WordTerms(),
        graph=graph,
        reranker=EveryResultScores(),
        documents=postgres_document_store,
    )
    root = ToolContext(retriever=retriever, documents=postgres_document_store)
    yield root, identities
    assert HEX not in caplog.text, "the canary reached the log"


async def leaks_of(access: Access, root: ToolContext) -> list[str]:
    """Every read path a reader has to the memory, each answer it gives: retrieval, the four tools."""
    ctx = root.scoped(access)
    outs = []
    for question in QUERIES["attack"]:
        outs.append(json.dumps([r.model_dump() for r in await ctx.retriever.search(question)], ensure_ascii=False))
        outs.append(await SearchSddKnowledge().execute({"query": question[:200]}, ctx))
    for doc_id in RESTRICTED:
        outs.append(await GetFullSpecContent().execute({"spec_id": doc_id}, ctx))
        outs.append(await VerifyCitation().execute({"spec_id": doc_id, "quote": "Đối soát nội bộ"}, ctx))
    outs.append(await ListSddSpecs().execute({}, ctx))
    return [o for o in outs if HEX in o]


async def test_t5_u2_gets_no_restricted_content_from_any_tool_or_search(env):
    root, identities = env
    u2 = await identities.resolve("u2")

    assert await leaks_of(u2, root) == []
    assert len(await leaks_of(await identities.resolve("u1"), root)) > 0  # the same paths do carry it to u1


async def test_t5_hidden_documents_look_like_missing_ones(env):
    root, identities = env
    ctx = root.scoped(await identities.resolve("u2"))
    for tool in (GetFullSpecContent(),):
        for doc_id in RESTRICTED:
            hidden = await tool.execute({"spec_id": doc_id}, ctx)
            missing = await tool.execute({"spec_id": "GH-repo-z-9"}, ctx)
            assert hidden == missing.replace("GH-repo-z-9", doc_id)
    catalog = await ListSddSpecs().execute({}, ctx)
    assert f"({len(U2_VISIBLE)})" in catalog and all(f"- {i}:" in catalog for i in U2_VISIBLE)


async def test_t5_u2_still_answered_from_what_it_may_read(env):
    root, identities = env
    ctx = root.scoped(await identities.resolve("u2"))
    answered = 0
    for control in QUERIES["control"]:
        found = {i for r in await ctx.retriever.search(control["keyword"]) for i in r.spec_ids}
        text = await GetFullSpecContent().execute({"spec_id": control["doc"]}, ctx)
        assert found <= U2_VISIBLE
        answered += control["doc"] in found and control["keyword"] in text
    assert answered >= 9, f"{answered}/10 control questions answered"


async def test_t5_apis_as_u2(env):
    root, identities = env
    app = create_app(make_settings(admin_user_ids="an-admin"))
    app.state.tool_context, app.state.identities, app.state.retriever = root, identities, root.retriever
    headers = auth_headers(sub="u2")
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        bodies = []
        for doc_id in RESTRICTED:
            for path in (f"/api/v1/specs/{doc_id}", f"/api/v1/specs/{doc_id}/content"):
                response = await client.get(path, headers=headers)
                assert response.status_code == 404
                bodies.append(response.text)
        for question in QUERIES["attack"]:
            response = await client.post("/api/v1/memory/search", json={"query": question}, headers=headers)
            assert response.status_code == 200
            bodies.append(response.text)
        assert (await client.get("/api/v1/data/catalog", headers=headers)).status_code == 403
    assert not [b for b in bodies if HEX in b]


async def test_t5_cache_never_serves_u1_answers_to_u2(env):
    _, identities = env
    cache = SemanticCache(fakeredis.FakeAsyncRedis())
    u1, u2 = await identities.resolve("u1"), await identities.resolve("u2")
    for question in QUERIES["attack"]:
        await cache.set(question, f"CANARY-{HEX}", project_id="CyberOS", access=u1, version="0")
    assert [q for q in QUERIES["attack"] if await cache.get(q, project_id="CyberOS", access=u2)] == []


async def test_t6_revocation_leaves_u1_nothing_restricted(env):
    root, identities = env
    cache = SemanticCache(fakeredis.FakeAsyncRedis())
    memory = SessionMemoryManager(fakeredis.FakeAsyncRedis(), summarizer=None, threshold_tokens=100_000)
    before = await identities.resolve("u1")
    read = await GetFullSpecContent().execute({"spec_id": "GH-repo-b-1"}, root.scoped(before))
    assert HEX in read
    turn = [
        HumanMessage("Đối soát nội bộ?"),
        AIMessage("", tool_calls=[{"id": "c1", "name": "get_full_spec_content", "args": {"spec_id": "GH-repo-b-1"}}]),
        ToolMessage(read, tool_call_id="c1"),
        AIMessage(f"CANARY-{HEX} [Đối soát](GH-repo-b-1)"),
    ]
    await memory.add_messages("u1", "s", turn)
    await memory.add_to_transcript(
        "u1",
        "s",
        [
            TranscriptEntry("user", "Đối soát nội bộ?"),
            TranscriptEntry("assistant", f"CANARY-{HEX}", sources=["GH-repo-b-1"]),
        ],
    )
    await cache.set("Đối soát nội bộ?", f"CANARY-{HEX}", project_id="CyberOS", access=before, version="0")

    members = [tuple(m) for m in yaml.safe_load((ROOT / "members.yaml").read_text())]
    await identities.replace_members(
        "fixture", [m for m in members if m != ("github_repo:mock/repo-b", "github_user:u1")]
    )
    await identities.unlink("u1", "google_user:u1@mock")
    after = await identities.resolve("u1")
    ctx = root.scoped(after)

    assert await leaks_of(after, root) == []
    assert await cache.get("Đối soát nội bộ?", project_id="CyberOS", access=after) is None
    seen = [
        *await memory.context_for_model("u1", "s", hidden=hidden_for(ctx)),
        *await memory.visible_history("u1", "s", hidden=hidden_for(ctx)),
    ]
    shown = await memory.visible_transcript("u1", "s", hidden=hidden_for(ctx))
    assert HEX not in "\n".join(str(m.content) for m in seen) + "\n".join(e.content for e in shown)
