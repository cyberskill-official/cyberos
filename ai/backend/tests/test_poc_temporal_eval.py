from datetime import UTC, datetime

from cyberos_ai.infrastructure.memory_backend import MemoryStores
from cyberos_ai.infrastructure.postgres.pg_document_store import PgDocumentStore
from cyberos_ai.infrastructure.postgres.pg_graph_store import PgGraphStore
from cyberos_ai.infrastructure.postgres.pg_vector_store import PgVectorStore
from cyberos_ai.services.graph_models import Edge, GraphExtraction, Node
from cyberos_ai.services.provenance import SourceRevision
from scripts.poc_temporal_eval import PostgresAdmin

T1 = datetime(2026, 10, 1, tzinfo=UTC)


async def test_the_postgres_admin_reports_what_each_spec_states_and_what_a_deleted_spec_left(pg_pool, pg_schema):
    stores = MemoryStores(
        backend="postgres",
        vectors=PgVectorStore(pg_pool, schema=pg_schema, dimensions=4),
        graph=PgGraphStore(pg_pool, schema=pg_schema, dimensions=4),
        documents=PgDocumentStore(pg_pool, schema=pg_schema, dimensions=4),
        qdrant=None,
        neo4j=None,
        pg=pg_pool,
    )
    admin = PostgresAdmin(stores, schema=pg_schema)
    await admin.wipe()
    login = GraphExtraction(
        nodes=[Node(id="feature:login", label="Feature"), Node(id="db_table:users", label="Database_Table")],
        edges=[Edge(source_id="feature:login", target_id="db_table:users", relation_type="MODIFIES")],
    )
    await stores.graph.apply_revision(
        SourceRevision("SPC-1", "1", "hash"), added={"k1": login}, removed=set(), kept=set(), observed_at=T1
    )

    stated = await admin.stated()
    left_open = await admin.leftovers("SPC-1")
    await stores.graph.delete_source("SPC-1", observed_at=T1)
    left = await admin.leftovers("SPC-1")

    assert stated["SPC-1"]["edges"] == {("Feature", "login", "Database_Table", "users")}
    assert stated["SPC-1"]["nodes"] == {("Feature", "login"), ("Database_Table", "users")}
    assert left_open["users_table_open"] and left_open["users_table_specs"] == ["SPC-1"]
    assert (left["nodes"], left["relationships"], left["source_nodes"], left["points"]) == (0, 0, 0, 0)
    assert not left["users_table_open"] and left["users_table_specs"] == []
