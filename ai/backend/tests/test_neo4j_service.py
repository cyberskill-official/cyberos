"""Integration tests against a real Neo4j: run with `uv run --env-file ../.env pytest` while docker compose is up.
They skip when NEO4J_URI / NEO4J_PASSWORD are not set or the server cannot be reached, and fail instead with
NEO4J_REQUIRED=1 (CI)."""

import uuid
from datetime import UTC, datetime, timedelta

import pytest

from cyberos_ai.infrastructure.neo4j import Neo4jService
from cyberos_ai.services.graph_models import Edge, GraphExtraction, Node
from cyberos_ai.services.provenance import SourceRevision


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
