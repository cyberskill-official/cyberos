"""Integration tests against a real Neo4j: run with `uv run --env-file ../.env pytest` while docker compose is up.
They skip when NEO4J_URI / NEO4J_PASSWORD are not set or the server cannot be reached, and fail instead with
NEO4J_REQUIRED=1 (CI)."""

import os
import uuid

import pytest
from neo4j import AsyncGraphDatabase
from neo4j.exceptions import ServiceUnavailable

from cyberos_ai.infrastructure.neo4j import Neo4jService
from cyberos_ai.services.graph_models import Edge, GraphExtraction, Node


@pytest.fixture
async def neo4j():
    # NEO4J_REQUIRED=1 (CI) turns a missing Neo4j into a failure, so a green run always includes these tests
    unavailable = pytest.fail if os.environ.get("NEO4J_REQUIRED") == "1" else pytest.skip
    uri, password = os.environ.get("NEO4J_URI"), os.environ.get("NEO4J_PASSWORD")
    if not uri or not password:
        unavailable("NEO4J_URI / NEO4J_PASSWORD not set")
    driver = AsyncGraphDatabase.driver(uri, auth=("neo4j", password))
    try:
        await driver.verify_connectivity()
    except (ServiceUnavailable, OSError):
        await driver.close()
        unavailable(f"Neo4j not reachable at {uri}")
    yield driver
    await driver.close()


@pytest.fixture
async def tag(neo4j):
    """A unique marker for this test's ids, so tests never touch other data; its nodes are deleted afterwards."""
    marker = f"t{uuid.uuid4().hex[:8]}"
    yield marker
    await neo4j.execute_query("MATCH (n) WHERE n.id CONTAINS $tag DETACH DELETE n", tag=marker)


def graph(tag: str, feature: str, spec: str) -> GraphExtraction:
    return GraphExtraction(
        nodes=[
            Node(id=f"spec:{spec}", label="Spec"),
            Node(id=f"feature:{tag}_{feature}", label="Feature"),
            Node(id=f"db_table:{tag}_users", label="Database_Table"),
        ],
        edges=[
            Edge(source_id=f"spec:{spec}", target_id=f"feature:{tag}_{feature}", relation_type="DEFINES"),
            Edge(source_id=f"feature:{tag}_{feature}", target_id=f"db_table:{tag}_users", relation_type="MODIFIES"),
        ],
    )


async def counts(driver, tag: str) -> tuple[int, int]:
    records, _, _ = await driver.execute_query(
        "MATCH (n) WHERE n.id CONTAINS $tag "
        "OPTIONAL MATCH (n)-[r]->() RETURN count(DISTINCT n) AS nodes, count(r) AS rels",
        tag=tag,
    )
    return records[0]["nodes"], records[0]["rels"]


async def test_constraints_make_the_id_of_every_label_unique(neo4j):
    service = Neo4jService(neo4j)

    await service.ensure_constraints()
    await service.ensure_constraints()  # idempotent

    records, _, _ = await neo4j.execute_query("SHOW CONSTRAINTS YIELD type, labelsOrTypes, properties")
    unique_ids = {r["labelsOrTypes"][0] for r in records if "UNIQUENESS" in r["type"] and r["properties"] == ["id"]}
    assert {"Spec", "Feature", "Database_Table", "API_Endpoint", "Role"} <= unique_ids


async def test_upserting_the_same_graph_twice_creates_nothing_new(neo4j, tag):
    service = Neo4jService(neo4j)
    extraction = graph(tag, "login", f"{tag}_spc_1")

    await service.upsert(extraction, spec_id="SPC-1")
    first = await counts(neo4j, tag)
    await service.upsert(extraction, spec_id="SPC-1")

    assert first == (3, 2)  # spec, feature, table; DEFINES and MODIFIES
    assert await counts(neo4j, tag) == first


async def test_features_of_different_specs_share_one_table_node(neo4j, tag):
    service = Neo4jService(neo4j)

    await service.upsert(graph(tag, "login", f"{tag}_spc_1"), spec_id="SPC-1")
    await service.upsert(graph(tag, "checkout", f"{tag}_spc_2"), spec_id="SPC-2")
    await service.upsert(graph(tag, "register", f"{tag}_spc_3"), spec_id="SPC-3")

    records, _, _ = await neo4j.execute_query(
        "MATCH (f:Feature)-[r:MODIFIES]->(t:Database_Table {id: $table}) "
        "RETURN t.spec_ids AS table_specs, t.name AS name, collect(f.id) AS features",
        table=f"db_table:{tag}_users",
    )
    assert len(records) == 1
    assert sorted(records[0]["features"]) == sorted(f"feature:{tag}_{f}" for f in ("login", "checkout", "register"))
    assert sorted(records[0]["table_specs"]) == ["SPC-1", "SPC-2", "SPC-3"]
    assert records[0]["name"] == f"{tag}_users"


async def test_relationships_record_the_specs_that_state_them(neo4j, tag):
    service = Neo4jService(neo4j)
    extraction = graph(tag, "login", f"{tag}_spc_1")

    await service.upsert(extraction, spec_id="SPC-1")
    await service.upsert(extraction, spec_id="SPC-5")

    records, _, _ = await neo4j.execute_query(
        "MATCH (:Feature {id: $f})-[r:MODIFIES]->() RETURN r.spec_ids AS specs", f=f"feature:{tag}_login"
    )
    assert sorted(records[0]["specs"]) == ["SPC-1", "SPC-5"]


async def test_neighborhoods_describe_matched_nodes_with_their_one_hop_links(neo4j, tag):
    service = Neo4jService(neo4j)
    email = f"api:{tag}_post_notifications_email"
    register = f"api:{tag}_post_auth_register"
    extraction = GraphExtraction(
        nodes=[
            Node(id=email, label="API_Endpoint"),
            Node(id=register, label="API_Endpoint"),
            Node(id=f"db_table:{tag}_email_outbox", label="Database_Table"),
        ],
        edges=[
            Edge(source_id=register, target_id=email, relation_type="CALLS"),
            Edge(source_id=email, target_id=f"db_table:{tag}_email_outbox", relation_type="MODIFIES"),
        ],
    )
    await service.upsert(extraction, spec_id="SPC-3")

    facts = await service.neighborhoods([f"{tag}_post_notifications", "nothing_matches_this"])

    assert [f.node_id for f in facts] == [email]
    assert facts[0].spec_ids == ["SPC-3"]
    # readable for a Vietnamese query (the re-ranker scored this form 0.65 against 0.19 for "A -[MODIFIES]-> B")
    assert facts[0].text == (
        f"API {tag.upper()} /post/notifications/email:\n"
        f"- ghi vào bảng {tag}_email_outbox (MODIFIES)\n"
        f"- được gọi bởi API {tag.upper()} /post/auth/register (CALLS)"
    )


async def test_neighborhoods_rank_nodes_matching_more_terms_first_and_respect_the_limit(neo4j, tag):
    service = Neo4jService(neo4j)
    nodes = [Node(id=f"db_table:{tag}_{name}", label="Database_Table") for name in ("users", "user_roles", "orders")]
    await service.upsert(GraphExtraction(nodes=nodes, edges=[]), spec_id="SPC-5")

    facts = await service.neighborhoods([f"{tag}_user", f"{tag}_user_roles"], limit=2)

    assert [f.node_id for f in facts] == [f"db_table:{tag}_user_roles", f"db_table:{tag}_users"]


async def test_no_terms_means_no_neighborhoods(neo4j):
    assert await Neo4jService(neo4j).neighborhoods([]) == []
