"""Integration tests against a real Neo4j: run with `uv run --env-file ../.env pytest` while docker compose is up.
They skip when NEO4J_URI / NEO4J_PASSWORD are not set or the server cannot be reached, and fail instead with
NEO4J_REQUIRED=1 (CI)."""

import os
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from neo4j import AsyncGraphDatabase
from neo4j.exceptions import ServiceUnavailable

from cyberos_ai.infrastructure.neo4j import Neo4jService
from cyberos_ai.services.graph_models import Edge, GraphExtraction, Node
from cyberos_ai.services.provenance import SourceRevision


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


T1 = datetime(2026, 10, 1, tzinfo=UTC)
T2 = T1 + timedelta(days=1)
T3 = T2 + timedelta(days=1)


async def counts(driver, tag: str) -> tuple[int, int]:
    records, _, _ = await driver.execute_query(
        "MATCH (n) WHERE n.id CONTAINS $tag AND NOT n:Source "
        "OPTIONAL MATCH (n)-[r]->() RETURN count(DISTINCT n) AS nodes, count(r) AS rels",
        tag=tag,
    )
    return records[0]["nodes"], records[0]["rels"]


async def apply(service, tag, extraction=None, *, source="SPC-1", key="k1", removed=(), kept=(), at=T1):
    """One revision of the source `<tag>-<source>`: `extraction` stated under `key` (if given), `removed` retracted."""
    added = {key: extraction} if extraction is not None else {}
    revision = SourceRevision(f"{tag}-{source}", "1", "hash")
    return await service.apply_revision(revision, added=added, removed=set(removed), kept=set(kept), observed_at=at)


async def intervals(driver, tag, feature="login") -> list[tuple[datetime, datetime | None]]:
    records, _, _ = await driver.execute_query(
        "MATCH (:Feature {id: $f})-[r:MODIFIES]->() RETURN r.valid_from AS start, r.valid_to AS end ORDER BY start",
        f=f"feature:{tag}_{feature}",
    )
    return [(r["start"].to_native(), r["end"] and r["end"].to_native()) for r in records]


async def test_constraints_make_the_id_of_every_label_unique(neo4j):
    service = Neo4jService(neo4j)

    await service.ensure_constraints()
    await service.ensure_constraints()  # idempotent

    records, _, _ = await neo4j.execute_query("SHOW CONSTRAINTS YIELD type, labelsOrTypes, properties")
    unique_ids = {r["labelsOrTypes"][0] for r in records if "UNIQUENESS" in r["type"] and r["properties"] == ["id"]}
    assert {"Spec", "Feature", "Database_Table", "API_Endpoint", "Role", "Source"} <= unique_ids


async def test_applying_the_same_chunk_twice_creates_nothing_new(neo4j, tag):
    service = Neo4jService(neo4j)
    extraction = graph(tag, "login", f"{tag}_spc_1")

    first = await apply(service, tag, extraction)
    again = await apply(service, tag, extraction, at=T2)

    assert (first.opened, again.opened) == (2, 0)
    assert await counts(neo4j, tag) == (3, 2)  # spec, feature, table; DEFINES and MODIFIES


async def test_features_of_different_specs_share_one_table_node(neo4j, tag):
    service = Neo4jService(neo4j)
    for spec, feature in (("SPC-1", "login"), ("SPC-2", "checkout"), ("SPC-3", "register")):
        await apply(service, tag, graph(tag, feature, f"{tag}_{spec.lower().replace('-', '_')}"), source=spec)

    records, _, _ = await neo4j.execute_query(
        "MATCH (f:Feature)-[r:MODIFIES]->(t:Database_Table {id: $table}) "
        "RETURN t.spec_ids AS table_specs, t.name AS name, collect(f.id) AS features",
        table=f"db_table:{tag}_users",
    )
    assert len(records) == 1
    assert sorted(records[0]["features"]) == sorted(f"feature:{tag}_{f}" for f in ("login", "checkout", "register"))
    assert sorted(records[0]["table_specs"]) == [f"{tag}-SPC-1", f"{tag}-SPC-2", f"{tag}-SPC-3"]
    assert records[0]["name"] == f"{tag}_users"


async def test_relationships_record_the_specs_that_state_them(neo4j, tag):
    service = Neo4jService(neo4j)
    extraction = graph(tag, "login", f"{tag}_spc_1")

    await apply(service, tag, extraction)
    await apply(service, tag, extraction, source="SPC-5", key="k9")

    records, _, _ = await neo4j.execute_query(
        "MATCH (:Feature {id: $f})-[r:MODIFIES]->() RETURN r.spec_ids AS specs, r.asserted_by AS by",
        f=f"feature:{tag}_login",
    )
    assert sorted(records[0]["specs"]) == [f"{tag}-SPC-1", f"{tag}-SPC-5"]
    assert sorted(records[0]["by"]) == [f"{tag}-SPC-1#k1", f"{tag}-SPC-5#k9"]


async def test_a_removed_chunk_closes_the_relationships_only_it_stated(neo4j, tag):
    service = Neo4jService(neo4j)
    extraction = graph(tag, "login", f"{tag}_spc_1")
    await apply(service, tag, extraction, key="k1")
    await apply(service, tag, extraction, source="SPC-5", key="k9")

    still_stated = await apply(service, tag, removed={"k1"}, at=T2)
    gone = await apply(service, tag, source="SPC-5", removed={"k9"}, at=T3)

    assert (still_stated.closed, gone.closed) == (0, 2)
    assert await intervals(neo4j, tag) == [(T1, T3)]
    records, _, _ = await neo4j.execute_query(
        "MATCH (f:Feature {id: $f}) RETURN f.valid_to AS end, f.spec_ids AS specs", f=f"feature:{tag}_login"
    )
    assert records[0]["end"].to_native() == T3
    assert records[0]["specs"] == [f"{tag}-SPC-5"]  # who stated it last, kept for questions about the past


async def test_a_fact_stated_again_after_it_closed_opens_a_new_interval(neo4j, tag):
    service = Neo4jService(neo4j)
    extraction = graph(tag, "login", f"{tag}_spc_1")
    await apply(service, tag, extraction, key="k1", at=T1)
    await apply(service, tag, removed={"k1"}, at=T2)

    reopened = await apply(service, tag, extraction, key="k2", at=T3)

    assert reopened.opened == 2
    assert await intervals(neo4j, tag) == [(T1, T2), (T3, None)]


async def test_a_fact_moved_to_another_chunk_in_one_revision_stays_open(neo4j, tag):
    service = Neo4jService(neo4j)
    extraction = graph(tag, "login", f"{tag}_spc_1")
    await apply(service, tag, extraction, key="k1", at=T1)

    result = await service.apply_revision(
        SourceRevision(f"{tag}-SPC-1", "2", "hash2"),
        added={"k2": extraction},
        removed={"k1"},
        kept=set(),
        observed_at=T2,
    )

    assert (result.opened, result.closed) == (0, 0)
    assert await intervals(neo4j, tag) == [(T1, None)]


async def test_the_source_remembers_the_chunk_keys_it_holds(neo4j, tag):
    service = Neo4jService(neo4j)
    await apply(service, tag, graph(tag, "login", f"{tag}_spc_1"), key="k1")
    await apply(service, tag, graph(tag, "logout", f"{tag}_spc_1"), key="k2", kept={"k1"}, at=T2)
    await apply(service, tag, removed={"k1"}, kept={"k2"}, at=T3)

    assert await service.known_chunk_keys(f"{tag}-SPC-1") == {"k2"}
    assert await service.known_chunk_keys(f"{tag}-SPC-404") == set()


async def test_facts_written_before_provenance_are_counted_and_dropped(neo4j, tag):
    """Drops EVERY pre-PoC-A fact in the database it runs on; in dev that is the mock-data graph Task 8 re-ingests."""
    service = Neo4jService(neo4j)
    await neo4j.execute_query(
        "CREATE (:Feature {id: $a, name: 'old'})-[:MODIFIES {spec_ids: ['SPC-1']}]->"
        "(:Database_Table {id: $b, name: 'old'})",
        a=f"feature:{tag}_old",
        b=f"db_table:{tag}_old",
    )

    assert await service.legacy_count() >= 3
    assert await service.drop_legacy() >= 3
    assert await service.legacy_count() == 0
    assert await counts(neo4j, tag) == (0, 0)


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
    await apply(service, tag, extraction, source="SPC-3")

    facts = await service.neighborhoods([f"{tag}_post_notifications", "nothing_matches_this"])

    assert [f.node_id for f in facts] == [email]
    assert facts[0].spec_ids == [f"{tag}-SPC-3"]
    # readable for a Vietnamese query (the re-ranker scored this form 0.65 against 0.19 for "A -[MODIFIES]-> B")
    assert facts[0].text == (
        f"API {tag.upper()} /post/notifications/email:\n"
        f"- ghi vào bảng {tag}_email_outbox (MODIFIES)\n"
        f"- được gọi bởi API {tag.upper()} /post/auth/register (CALLS)"
    )


async def test_neighborhoods_rank_nodes_matching_more_terms_first_and_respect_the_limit(neo4j, tag):
    service = Neo4jService(neo4j)
    nodes = [Node(id=f"db_table:{tag}_{name}", label="Database_Table") for name in ("users", "user_roles", "orders")]
    await apply(service, tag, GraphExtraction(nodes=nodes, edges=[]), source="SPC-5")

    facts = await service.neighborhoods([f"{tag}_user", f"{tag}_user_roles"], limit=2)

    assert [f.node_id for f in facts] == [f"db_table:{tag}_user_roles", f"db_table:{tag}_users"]


async def test_no_terms_means_no_neighborhoods(neo4j):
    assert await Neo4jService(neo4j).neighborhoods([]) == []


async def test_deleting_a_source_purges_what_only_it_stated_and_keeps_shared_facts(neo4j, tag):
    service = Neo4jService(neo4j)
    shared = graph(tag, "login", f"{tag}_spc_1")
    only_spc_5 = GraphExtraction(
        nodes=[
            Node(id=f"db_table:{tag}_users", label="Database_Table"),
            Node(id=f"db_table:{tag}_audit", label="Database_Table"),
        ],
        edges=[Edge(source_id=f"db_table:{tag}_audit", target_id=f"db_table:{tag}_users", relation_type="DEPENDS_ON")],
    )
    await apply(service, tag, shared, key="k1")
    await apply(service, tag, shared, source="SPC-5", key="k9")
    await apply(service, tag, only_spc_5, source="SPC-5", key="k8", kept={"k9"})

    result = await service.delete_source(f"{tag}-SPC-5", observed_at=T2)

    assert (result.relationships, result.nodes) == (1, 1)  # DEPENDS_ON and the audit table
    named, _, _ = await neo4j.execute_query(
        "MATCH (n) WHERE n.id CONTAINS $tag AND ($s IN coalesce(n.sources, []) OR $s IN coalesce(n.spec_ids, []))"
        " RETURN count(n) AS c",
        tag=tag,
        s=f"{tag}-SPC-5",
    )
    assert named[0]["c"] == 0
    records, _, _ = await neo4j.execute_query(
        "MATCH (:Feature {id: $f})-[r:MODIFIES]->(t) RETURN r.open AS open, r.spec_ids AS specs, t.spec_ids AS table",
        f=f"feature:{tag}_login",
    )
    assert [(r["open"], r["specs"], r["table"]) for r in records] == [(True, [f"{tag}-SPC-1"], [f"{tag}-SPC-1"])]
    assert await service.known_chunk_keys(f"{tag}-SPC-5") == set()


async def test_deleting_a_source_keeps_the_history_other_sources_wrote(neo4j, tag):
    service = Neo4jService(neo4j)
    extraction = graph(tag, "login", f"{tag}_spc_1")
    await apply(service, tag, extraction, key="k1", at=T1)
    await apply(service, tag, removed={"k1"}, at=T2)
    await apply(service, tag, extraction, source="SPC-5", key="k9", at=T3)

    await service.delete_source(f"{tag}-SPC-5", observed_at=T3 + timedelta(days=1))

    assert await intervals(neo4j, tag) == [(T1, T2)]


async def test_neighborhoods_answer_for_now_or_for_a_past_time(neo4j, tag):
    service = Neo4jService(neo4j)
    checkout = f"api:{tag}_post_checkout"

    def writes_to(table: str) -> GraphExtraction:
        return GraphExtraction(
            nodes=[Node(id=checkout, label="API_Endpoint"), Node(id=f"db_table:{tag}_{table}", label="Database_Table")],
            edges=[Edge(source_id=checkout, target_id=f"db_table:{tag}_{table}", relation_type="MODIFIES")],
        )

    await apply(service, tag, writes_to("payments"), key="k1", at=T1)
    await service.apply_revision(
        SourceRevision(f"{tag}-SPC-2", "2", "hash2"),
        added={"k2": writes_to("payment_transactions")},
        removed=set(),
        kept=set(),
        observed_at=T2,
    )
    await apply(service, tag, removed={"k1"}, at=T2)

    now = await service.neighborhoods([f"{tag}_post_checkout"])
    then = await service.neighborhoods([f"{tag}_post_checkout"], as_of=T1 + timedelta(hours=1))
    before = await service.neighborhoods([f"{tag}_post_checkout"], as_of=T1 - timedelta(hours=1))

    assert f"{tag}_payment_transactions (MODIFIES)" in now[0].text
    assert f"{tag}_payments (MODIFIES)" not in now[0].text
    assert f"{tag}_payments (MODIFIES)" in then[0].text
    assert f"{tag}_payment_transactions" not in then[0].text
    assert before == []


@pytest.mark.xfail(
    strict=True,
    reason="PoC-A known limit: a relationship keeps one interval for all its sources, not one per source",
)
async def test_deleting_a_source_leaves_a_shared_fact_valid_only_while_the_other_source_stated_it(neo4j, tag):
    service = Neo4jService(neo4j)
    extraction = graph(tag, "login", f"{tag}_spc_1")
    await apply(service, tag, extraction, key="k1", at=T1)
    await apply(service, tag, extraction, source="SPC-5", key="k9", at=T1)
    await apply(service, tag, removed={"k1"}, at=T2)  # SPC-1 stops; SPC-5 alone keeps it open

    await service.delete_source(f"{tag}-SPC-5", observed_at=T3 + timedelta(days=1))

    # without SPC-5 the fact held only while SPC-1 stated it; today it stays valid until the deletion
    assert await intervals(neo4j, tag) == [(T1, T2)]
