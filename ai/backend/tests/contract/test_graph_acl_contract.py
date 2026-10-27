"""Graph facts only from sources the reader may read (PoC-B, #297).

A fact is shown when at least one source the reader may read asserts it; a node is matched only through such a
source, so the name of an entity that only a restricted source mentions is never shown either.
"""

import pytest

from cyberos_ai.core.access import PUBLIC, Access
from cyberos_ai.services.graph_models import Edge, GraphExtraction, Node
from cyberos_ai.services.provenance import SourceRevision
from tests.contract.conftest import T1

REPO_B = "github_repo:mock/repo-b"
OUTSIDER = Access.of({PUBLIC, "user:u2"})
MEMBER = Access.of({PUBLIC, "user:u1", REPO_B})


def extraction(tag: str, feature: str, table: str) -> GraphExtraction:
    return GraphExtraction(
        nodes=[
            Node(id=f"feature:{tag}_{feature}", label="Feature"),
            Node(id=f"db_table:{tag}_{table}", label="Database_Table"),
        ],
        edges=[
            Edge(source_id=f"feature:{tag}_{feature}", target_id=f"db_table:{tag}_{table}", relation_type="MODIFIES")
        ],
    )


@pytest.fixture
async def graph(postgres_graph, postgres_document_store, tag):
    """Repo A (public) says checkout writes users; repo B (restricted) says canary_7f3a9c2e51d4 writes users."""
    store, _ = postgres_graph
    for source, acl, graph_ in (
        (f"{tag}-A", [PUBLIC], extraction(tag, "checkout", "users")),
        (f"{tag}-B", [REPO_B], extraction(tag, "canary_7f3a9c2e51d4", "users")),
    ):
        await postgres_document_store.put(source, title=source, content="x", acl=acl)
        await store.apply_revision(
            SourceRevision(source, "1", "h"), added={"k1": graph_}, removed=set(), kept=set(), observed_at=T1
        )
    return store


async def test_neighborhoods_require_access(graph_store, tag):
    with pytest.raises(TypeError):
        await graph_store.neighborhoods([f"{tag}_users"])


async def test_entity_only_in_restricted_source_not_matched(graph, tag):
    assert await graph.neighborhoods(["canary"], access=OUTSIDER) == []
    assert [f.node_id for f in await graph.neighborhoods(["canary"], access=MEMBER)] == [
        f"feature:{tag}_canary_7f3a9c2e51d4"
    ]


async def test_shared_entity_hides_restricted_links(graph, tag):
    [fact] = await graph.neighborhoods([f"{tag}_users"], access=OUTSIDER)
    assert "7f3a9c2e51d4" not in fact.text
    assert fact.spec_ids == [f"{tag}-A"]


async def test_member_sees_restricted_links(graph, tag):
    [fact] = await graph.neighborhoods([f"{tag}_users"], access=MEMBER)
    assert "7f3a9c2e51d4" in fact.text  # shown as "tính năng … canary 7f3a9c2e51d4"
    assert sorted(fact.spec_ids) == [f"{tag}-A", f"{tag}-B"]


async def test_source_without_document_is_hidden(postgres_graph, tag):
    store, _ = postgres_graph
    await store.apply_revision(
        SourceRevision(f"{tag}-X", "1", "h"),
        added={"k1": extraction(tag, "orphan", "logs")},
        removed=set(),
        kept=set(),
        observed_at=T1,
    )
    assert await store.neighborhoods([f"{tag}_orphan"], access=MEMBER) == []
    assert len(await store.neighborhoods([f"{tag}_orphan"], access=Access.everything())) == 1


async def test_neo4j_reader_without_public_sees_nothing(neo4j_graph, tag):
    store, _ = neo4j_graph
    await store.apply_revision(
        SourceRevision(f"{tag}-A", "1", "h"),
        added={"k1": extraction(tag, "checkout", "users")},
        removed=set(),
        kept=set(),
        observed_at=T1,
    )
    assert await store.neighborhoods([f"{tag}_users"], access=Access.of({"user:u9"})) == []
    assert len(await store.neighborhoods([f"{tag}_users"], access=OUTSIDER)) == 1
