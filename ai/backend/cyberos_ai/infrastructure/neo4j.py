"""Neo4j access for the knowledge graph (issue 1.3).

Writes use MERGE only, so re-running an extraction never creates duplicate nodes or relationships. Every node and
relationship records in `spec_ids` the specs that state it, which retrieval needs for citations (issue 1.4).
Labels and relationship types cannot be Cypher parameters; they are formatted in from the ontology allow-lists only.
"""

from collections import defaultdict
from dataclasses import dataclass
from typing import get_args

from neo4j import AsyncDriver, AsyncManagedTransaction
from neo4j.exceptions import AuthError, ServiceUnavailable

from cyberos_ai.core.exceptions import DependencyUnavailableError
from cyberos_ai.services.graph_models import ID_PREFIX, GraphExtraction, RelationType
from cyberos_ai.services.graph_text import display_name, relation_line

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


_NEIGHBORHOODS = """
MATCH (n) WHERE n.name IS NOT NULL AND any(t IN $terms WHERE n.name CONTAINS t)
WITH n, size([t IN $terms WHERE n.name CONTAINS t]) AS hits
ORDER BY hits DESC, n.id
LIMIT $limit
OPTIONAL MATCH (n)-[r]-(m)
WITH n, hits, r, m ORDER BY startNode(r) = n DESC, type(r), m.id
WITH n, hits, collect(CASE WHEN r IS NULL THEN NULL ELSE {
    type: type(r), outgoing: startNode(r) = n, other_label: labels(m)[0], other_name: m.name,
    spec_ids: coalesce(r.spec_ids, [])
} END) AS links
RETURN n.id AS id, labels(n)[0] AS label, n.name AS name, coalesce(n.spec_ids, []) AS spec_ids, links
ORDER BY hits DESC, id
"""


@dataclass(frozen=True)
class GraphFact:
    """A matched node and its one-hop links, as text a re-ranker and an LLM can read."""

    node_id: str
    text: str
    spec_ids: list[str]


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

    async def neighborhoods(self, terms: list[str], limit: int = 10) -> list[GraphFact]:
        """Nodes whose name contains any term (most terms first), each with its one-hop neighborhood (issue 1.4)."""
        if not terms:
            return []
        try:
            records, _, _ = await self._driver.execute_query(
                _NEIGHBORHOODS, terms=terms, limit=limit, database_=self._database
            )
        except (ServiceUnavailable, AuthError) as exc:
            raise DependencyUnavailableError("neo4j", str(exc)) from exc
        return [_fact(record) for record in records]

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


def _fact(record) -> GraphFact:
    head = display_name(record["label"], record["name"])
    lines = []
    spec_ids = list(record["spec_ids"])
    for link in record["links"]:
        other = display_name(link["other_label"], link["other_name"])
        lines.append(relation_line(link["type"], link["outgoing"], other))
        spec_ids += [s for s in link["spec_ids"] if s not in spec_ids]
    text = "\n".join([f"{head}:", *lines]) if lines else head
    return GraphFact(node_id=record["id"], text=text, spec_ids=spec_ids)
