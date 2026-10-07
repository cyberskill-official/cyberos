"""Neo4j access for the knowledge graph (issue 1.3).

Writes use MERGE only, so re-running an extraction never creates duplicate nodes or relationships. Every node and
relationship records in `spec_ids` the specs that state it, which retrieval needs for citations (issue 1.4).
Labels and relationship types cannot be Cypher parameters; they are formatted in from the ontology allow-lists only.
"""

from collections import defaultdict
from typing import get_args

from neo4j import AsyncDriver, AsyncManagedTransaction

from cyberos_ai.services.graph_models import ID_PREFIX, GraphExtraction, RelationType

_ADD_SPEC = (
    "coalesce({var}.spec_ids, []) + CASE WHEN $spec_id IN coalesce({var}.spec_ids, []) THEN [] ELSE [$spec_id] END"
)

_MERGE_NODES = """
UNWIND $rows AS row
MERGE (n:{label} {{id: row.id}})
SET n.name = row.name, n.spec_ids = {add_spec}
"""

_MERGE_EDGES = """
UNWIND $rows AS row
MATCH (a:{source_label} {{id: row.source}})
MATCH (b:{target_label} {{id: row.target}})
MERGE (a)-[r:{relation}]->(b)
SET r.spec_ids = {add_spec}
"""


class Neo4jService:
    def __init__(self, driver: AsyncDriver, database: str = "neo4j") -> None:
        self._driver = driver
        self._database = database

    async def ensure_constraints(self) -> None:
        """A uniqueness constraint (and its index) on `id` for every node label; safe to run again."""
        for label in ID_PREFIX:
            await self._driver.execute_query(
                f"CREATE CONSTRAINT {label.lower()}_id_unique IF NOT EXISTS FOR (n:{label}) REQUIRE n.id IS UNIQUE",
                database_=self._database,
            )

    async def upsert(self, graph: GraphExtraction, *, spec_id: str) -> None:
        """Write one extraction in a single transaction."""
        async with self._driver.session(database=self._database) as session:
            await session.execute_write(_write, graph, spec_id)


async def _write(tx: AsyncManagedTransaction, graph: GraphExtraction, spec_id: str) -> None:
    label_of = {node.id: node.label for node in graph.nodes}

    nodes: dict[str, list[dict]] = defaultdict(list)
    for node in graph.nodes:
        nodes[node.label].append({"id": node.id, "name": node.id.split(":", 1)[1]})
    for label, rows in nodes.items():
        assert label in ID_PREFIX
        query = _MERGE_NODES.format(label=label, add_spec=_ADD_SPEC.format(var="n"))
        await tx.run(query, rows=rows, spec_id=spec_id)

    edges: dict[tuple[str, str, str], list[dict]] = defaultdict(list)
    for edge in graph.edges:
        key = (label_of[edge.source_id], edge.relation_type, label_of[edge.target_id])
        edges[key].append({"source": edge.source_id, "target": edge.target_id})
    for (source_label, relation, target_label), rows in edges.items():
        assert relation in get_args(RelationType) and {source_label, target_label} <= ID_PREFIX.keys()
        query = _MERGE_EDGES.format(
            source_label=source_label, relation=relation, target_label=target_label, add_spec=_ADD_SPEC.format(var="r")
        )
        await tx.run(query, rows=rows, spec_id=spec_id)
