"""Neo4j access for the knowledge graph (issue 1.3), with provenance and validity (PoC-A, #297).

Every node and relationship records `asserted_by`, the open assertions `<source>#<chunk key>` that state it; `sources`,
every source that stated it during its interval; `spec_ids`, the specs a citation names; and `valid_from`/`valid_to`.
A revision first adds its new assertions, then retracts those of removed chunks, so a fact that only moved between
chunks never closes. A relationship closes when nothing asserts it any more; it is merged on `{open: true}`, so a fact
stated again later gets a new interval and the old one stays for questions about the past. A node keeps one interval:
stated again, it simply reopens. `(:Source)` holds each source's chunk keys, so unchanged chunks are never extracted
again. Labels and relationship types cannot be Cypher parameters; they are formatted in from the ontology allow-lists.
"""

from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime
from typing import get_args

from neo4j import AsyncDriver, AsyncManagedTransaction
from neo4j.exceptions import AuthError, ServiceUnavailable

from cyberos_ai.core.exceptions import DependencyUnavailableError
from cyberos_ai.services.graph_ingestion import RevisionResult
from cyberos_ai.services.graph_models import ID_PREFIX, GraphExtraction, RelationType
from cyberos_ai.services.graph_text import display_name, relation_line
from cyberos_ai.services.provenance import SourceRevision, assertion

_SOURCE_LABEL = "Source"

# the specs a citation names: the distinct sources of the open assertions
_SPEC_IDS = (
    "reduce(acc = [], a IN {var}.asserted_by | "
    "CASE WHEN split(a, '#')[0] IN acc THEN acc ELSE acc + split(a, '#')[0] END)"
)

_ASSERT_NODES = """
UNWIND $rows AS row
MERGE (n:{label} {{id: row.id}})
ON CREATE SET n.valid_from = $now, n.asserted_by = [], n.sources = []
SET n.name = row.name,
    n.asserted_by = CASE WHEN $assertion IN n.asserted_by THEN n.asserted_by ELSE n.asserted_by + $assertion END,
    n.sources = CASE WHEN $source_id IN n.sources THEN n.sources ELSE n.sources + $source_id END
REMOVE n.valid_to
SET n.spec_ids = {spec_ids}
"""

_ASSERT_EDGES = """
UNWIND $rows AS row
MATCH (a:{source_label} {{id: row.source}})
MATCH (b:{target_label} {{id: row.target}})
MERGE (a)-[r:{relation} {{open: true}}]->(b)
ON CREATE SET r.valid_from = $now, r.asserted_by = [], r.sources = []
SET r.asserted_by = CASE WHEN $assertion IN r.asserted_by THEN r.asserted_by ELSE r.asserted_by + $assertion END,
    r.sources = CASE WHEN $source_id IN r.sources THEN r.sources ELSE r.sources + $source_id END
SET r.spec_ids = {spec_ids}
"""

_RETRACT_EDGES = """
MATCH ()-[r]->() WHERE r.open AND any(a IN r.asserted_by WHERE a IN $retracted)
SET r.asserted_by = [a IN r.asserted_by WHERE NOT a IN $retracted]
SET r.spec_ids = CASE WHEN size(r.asserted_by) = 0 THEN r.spec_ids ELSE {spec_ids} END
WITH r WHERE size(r.asserted_by) = 0
SET r.open = false, r.valid_to = $now
RETURN count(r) AS closed
"""

_RETRACT_NODES = """
MATCH (n) WHERE n.valid_to IS NULL AND any(a IN coalesce(n.asserted_by, []) WHERE a IN $retracted)
SET n.asserted_by = [a IN n.asserted_by WHERE NOT a IN $retracted]
SET n.spec_ids = CASE WHEN size(n.asserted_by) = 0 THEN n.spec_ids ELSE {spec_ids} END
WITH n WHERE size(n.asserted_by) = 0
SET n.valid_to = $now
RETURN count(n) AS closed
"""

_SOURCE = """
MERGE (s:Source {id: $source_id})
SET s.revision = $revision, s.content_hash = $content_hash, s.observed_at = $now, s.chunk_keys = $chunk_keys
"""

_PURGE_EDGES = """
MATCH ()-[r]->() WHERE $source_id IN coalesce(r.sources, [])
SET r.sources = [s IN r.sources WHERE s <> $source_id],
    r.asserted_by = [a IN r.asserted_by WHERE NOT a STARTS WITH $prefix],
    r.spec_ids = [s IN r.spec_ids WHERE s <> $source_id]
"""

_PURGE_NODES = """
MATCH (n) WHERE $source_id IN coalesce(n.sources, [])
SET n.sources = [s IN n.sources WHERE s <> $source_id],
    n.asserted_by = [a IN n.asserted_by WHERE NOT a STARTS WITH $prefix],
    n.spec_ids = [s IN n.spec_ids WHERE s <> $source_id]
"""


# valid now (no valid_to), or at $as_of: valid_from <= $as_of < valid_to
_VALID = (
    "(($as_of IS NULL AND {v}.valid_to IS NULL) OR "
    "($as_of IS NOT NULL AND {v}.valid_from <= $as_of AND ({v}.valid_to IS NULL OR {v}.valid_to > $as_of)))"
)

_NEIGHBORHOODS = f"""
MATCH (n) WHERE n.name IS NOT NULL AND any(t IN $terms WHERE n.name CONTAINS t) AND {_VALID.format(v="n")}
WITH n, size([t IN $terms WHERE n.name CONTAINS t]) AS hits
ORDER BY hits DESC, n.id
LIMIT $limit
OPTIONAL MATCH (n)-[r]-(m) WHERE {_VALID.format(v="r")}
WITH n, hits, r, m ORDER BY startNode(r) = n DESC, type(r), m.id
WITH n, hits, collect(CASE WHEN r IS NULL THEN NULL ELSE {{
    type: type(r), outgoing: startNode(r) = n, other_label: labels(m)[0], other_name: m.name,
    spec_ids: coalesce(r.spec_ids, [])
}} END) AS links
RETURN n.id AS id, labels(n)[0] AS label, n.name AS name, coalesce(n.spec_ids, []) AS spec_ids, links
ORDER BY hits DESC, id
"""


@dataclass(frozen=True)
class DeleteResult:
    relationships: int  # deleted: no other source ever stated them
    nodes: int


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
        """A uniqueness constraint (and its index) on `id` for every node label and Source; safe to run again."""
        for label in [*ID_PREFIX, _SOURCE_LABEL]:
            await self._driver.execute_query(
                f"CREATE CONSTRAINT {label.lower()}_id_unique IF NOT EXISTS FOR (n:{label}) REQUIRE n.id IS UNIQUE",
                database_=self._database,
            )

    async def neighborhoods(self, terms: list[str], limit: int = 10, as_of: datetime | None = None) -> list[GraphFact]:
        """Nodes whose name contains any term (most terms first), each with its one-hop neighborhood (issue 1.4); only
        what holds now, or what held at `as_of` (PoC-A)."""
        if not terms:
            return []
        try:
            records, _, _ = await self._driver.execute_query(
                _NEIGHBORHOODS, terms=terms, limit=limit, as_of=as_of, database_=self._database
            )
        except (ServiceUnavailable, AuthError) as exc:
            raise DependencyUnavailableError("neo4j", str(exc)) from exc
        return [_fact(record) for record in records]

    async def known_chunk_keys(self, source_id: str) -> set[str]:
        records, _, _ = await self._driver.execute_query(
            "MATCH (s:Source {id: $source_id}) RETURN s.chunk_keys AS keys",
            source_id=source_id,
            database_=self._database,
        )
        return set(records[0]["keys"] or []) if records else set()

    async def apply_revision(
        self,
        source: SourceRevision,
        *,
        added: dict[str, GraphExtraction],
        removed: set[str],
        kept: set[str],
        observed_at: datetime,
    ) -> RevisionResult:
        """One source revision in a single transaction: new chunks asserted, removed chunks retracted (PoC-A)."""
        async with self._driver.session(database=self._database) as session:
            return await session.execute_write(_apply, source, added, removed, kept, observed_at)

    async def delete_source(self, source_id: str, *, observed_at: datetime) -> DeleteResult:
        """Forget a source, past included: what only it stated is deleted, what it shared loses its name and assertions,
        and a fact it alone kept open closes now. Questions about the past no longer see it either (PoC-A)."""
        async with self._driver.session(database=self._database) as session:
            return await session.execute_write(_delete_source, source_id, observed_at)

    async def legacy_count(self) -> int:
        """Nodes and relationships written before PoC-A: they have no provenance and would never close."""
        rels, _, _ = await self._driver.execute_query(
            "MATCH ()-[r]->() WHERE r.open IS NULL RETURN count(r) AS c", database_=self._database
        )
        nodes, _, _ = await self._driver.execute_query(
            "MATCH (n) WHERE NOT n:Source AND n.asserted_by IS NULL RETURN count(n) AS c", database_=self._database
        )
        return rels[0]["c"] + nodes[0]["c"]

    async def drop_legacy(self) -> int:
        """Deletes every pre-PoC-A fact; the specs must then be ingested again."""
        dropped = await self.legacy_count()
        await self._driver.execute_query("MATCH ()-[r]->() WHERE r.open IS NULL DELETE r", database_=self._database)
        await self._driver.execute_query(
            "MATCH (n) WHERE NOT n:Source AND n.asserted_by IS NULL DETACH DELETE n", database_=self._database
        )
        return dropped


async def _delete_source(tx: AsyncManagedTransaction, source_id: str, now: datetime) -> DeleteResult:
    params = {"source_id": source_id, "prefix": f"{source_id}#"}
    await tx.run(_PURGE_EDGES, **params)
    edges = await (await tx.run("MATCH ()-[r]->() WHERE r.sources = [] DELETE r RETURN count(*) AS c")).single()
    await tx.run(
        "MATCH ()-[r]->() WHERE r.open AND size(r.asserted_by) = 0 SET r.open = false, r.valid_to = $now", now=now
    )
    await tx.run(_PURGE_NODES, **params)
    nodes = await (await tx.run("MATCH (n) WHERE n.sources = [] DETACH DELETE n RETURN count(*) AS c")).single()
    await tx.run(
        "MATCH (n) WHERE n.valid_to IS NULL AND n.asserted_by = [] AND NOT n:Source SET n.valid_to = $now", now=now
    )
    await tx.run("MATCH (s:Source {id: $source_id}) DELETE s", source_id=source_id)
    return DeleteResult(relationships=edges["c"], nodes=nodes["c"])


async def _apply(
    tx: AsyncManagedTransaction,
    source: SourceRevision,
    added: dict[str, GraphExtraction],
    removed: set[str],
    kept: set[str],
    now: datetime,
) -> RevisionResult:
    opened = 0
    for key, graph in added.items():
        opened += await _assert(tx, graph, source.source_id, assertion(source.source_id, key), now)
    closed = 0
    if removed:
        retracted = [assertion(source.source_id, key) for key in removed]
        result = await tx.run(_RETRACT_EDGES.format(spec_ids=_SPEC_IDS.format(var="r")), retracted=retracted, now=now)
        closed = (await result.single())["closed"]
        await tx.run(_RETRACT_NODES.format(spec_ids=_SPEC_IDS.format(var="n")), retracted=retracted, now=now)
    await tx.run(
        _SOURCE,
        source_id=source.source_id,
        revision=source.revision,
        content_hash=source.content_hash,
        now=now,
        chunk_keys=sorted(kept | added.keys()),
    )
    return RevisionResult(opened=opened, closed=closed)


async def _assert(
    tx: AsyncManagedTransaction, graph: GraphExtraction, source_id: str, stated_by: str, now: datetime
) -> int:
    """MERGE one chunk's nodes and relationships with its assertion; returns how many relationships it opened."""
    params = {"source_id": source_id, "assertion": stated_by, "now": now}
    label_of = {node.id: node.label for node in graph.nodes}

    nodes: dict[str, list[dict]] = defaultdict(list)
    for node in graph.nodes:
        nodes[node.label].append({"id": node.id, "name": node.id.split(":", 1)[1]})
    for label, rows in nodes.items():
        assert label in ID_PREFIX
        await tx.run(_ASSERT_NODES.format(label=label, spec_ids=_SPEC_IDS.format(var="n")), rows=rows, **params)

    opened = 0
    edges: dict[tuple[str, str, str], list[dict]] = defaultdict(list)
    for edge in graph.edges:
        key = (label_of[edge.source_id], edge.relation_type, label_of[edge.target_id])
        edges[key].append({"source": edge.source_id, "target": edge.target_id})
    for (source_label, relation, target_label), rows in edges.items():
        assert relation in get_args(RelationType) and {source_label, target_label} <= ID_PREFIX.keys()
        query = _ASSERT_EDGES.format(
            source_label=source_label,
            relation=relation,
            target_label=target_label,
            spec_ids=_SPEC_IDS.format(var="r"),
        )
        summary = await (await tx.run(query, rows=rows, **params)).consume()
        opened += summary.counters.relationships_created
    return opened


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
