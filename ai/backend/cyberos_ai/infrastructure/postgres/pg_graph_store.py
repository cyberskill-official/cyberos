"""The GraphStore port on Postgres (PoC-A2, #297), spec sections 5 and 6.2.

An entity or relation holds no time of its own: it is valid while at least one assertion row is, and each assertion
(fact, source, chunk) has its own interval. So a shared fact keeps every source's history apart, and deleting a source
leaves the fact valid exactly while the others stated it. A revision runs in one transaction under a lock per source;
it writes its new assertions before it closes those of removed chunks, so a fact that only moved never closes.
"""

from datetime import datetime

import asyncpg

from cyberos_ai.infrastructure.postgres.pool import postgres_unavailable
from cyberos_ai.infrastructure.postgres.schema import ensure_schema
from cyberos_ai.services.graph_models import GraphExtraction
from cyberos_ai.services.graph_text import GraphFact
from cyberos_ai.services.memory_ports import DeleteResult, RevisionResult
from cyberos_ai.services.provenance import SourceRevision


class PgGraphStore:
    def __init__(self, pool: asyncpg.Pool, *, schema: str, dimensions: int) -> None:
        self._pool = pool
        self._schema = schema
        self._dimensions = dimensions

    async def ensure(self) -> None:
        await ensure_schema(self._pool, schema=self._schema, dimensions=self._dimensions)

    async def known_chunk_keys(self, source_id: str) -> set[str]:
        async with postgres_unavailable():
            keys = await self._pool.fetchval(
                f"SELECT chunk_keys FROM {self._schema}.graph_sources WHERE id = $1", source_id
            )
        return set(keys or [])

    async def apply_revision(
        self,
        source: SourceRevision,
        *,
        added: dict[str, GraphExtraction],
        removed: set[str],
        kept: set[str],
        observed_at: datetime,
    ) -> RevisionResult:
        """One source revision in one transaction: new chunks asserted, then removed chunks retracted (spec 6.2)."""
        s, source_id = self._schema, source.source_id  # s prefixes every table name
        entities: dict[str, tuple[str, str]] = {}  # id -> (label, name)
        entity_keys: set[tuple[str, str]] = set()  # (entity id, chunk key)
        triples: set[tuple[str, str, str]] = set()
        relation_keys: set[tuple[str, str, str, str]] = set()  # (src, type, dst, chunk key)
        for key, extraction in added.items():
            for node in extraction.nodes:
                entities[node.id] = (node.label, node.id.split(":", 1)[1])
                entity_keys.add((node.id, key))
            for edge in extraction.edges:
                triple = (edge.source_id, edge.relation_type, edge.target_id)
                triples.add(triple)
                relation_keys.add((*triple, key))
        gone = sorted(removed)

        async with postgres_unavailable(), self._pool.acquire() as connection, connection.transaction():
            await connection.execute("SELECT pg_advisory_xact_lock(hashtext('graph:' || $1))", source_id)
            # the relations this revision touches, and which of them hold now: opened/closed are counted over them only
            touched = await self._relation_ids(connection, triples) | {
                r["relation_id"]
                for r in await connection.fetch(
                    f"SELECT DISTINCT relation_id FROM {s}.relation_assertions "
                    "WHERE source_id = $1 AND chunk_key = ANY($2::text[]) AND valid_to IS NULL",
                    source_id,
                    gone,
                )
            }
            open_before = await self._open(connection, touched)

            if entities:
                ids = sorted(entities)
                await connection.execute(
                    f"INSERT INTO {s}.entities (id, label, name) "
                    "SELECT * FROM unnest($1::text[], $2::text[], $3::text[]) "
                    "ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name",
                    ids,
                    [entities[i][0] for i in ids],
                    [entities[i][1] for i in ids],
                )
                pairs = sorted(entity_keys)
                await connection.execute(
                    f"INSERT INTO {s}.entity_assertions (entity_id, source_id, chunk_key, valid_from) "
                    "SELECT e, $3, k, $4 FROM unnest($1::text[], $2::text[]) AS t(e, k) "
                    "ON CONFLICT (entity_id, source_id, chunk_key) WHERE valid_to IS NULL DO NOTHING",
                    [e for e, _ in pairs],
                    [k for _, k in pairs],
                    source_id,
                    observed_at,
                )
            if triples:
                rows = sorted(triples)
                await connection.execute(
                    f"INSERT INTO {s}.relations (src, type, dst) "
                    "SELECT * FROM unnest($1::text[], $2::text[], $3::text[]) ON CONFLICT (src, type, dst) DO NOTHING",
                    [r[0] for r in rows],
                    [r[1] for r in rows],
                    [r[2] for r in rows],
                )
                stated = sorted(relation_keys)
                await connection.execute(
                    f"INSERT INTO {s}.relation_assertions (relation_id, source_id, chunk_key, valid_from) "
                    f"SELECT r.id, $5, t.k, $6 FROM unnest($1::text[], $2::text[], $3::text[], $4::text[]) "
                    f"AS t(src, type, dst, k) JOIN {s}.relations r USING (src, type, dst) "
                    "ON CONFLICT (relation_id, source_id, chunk_key) WHERE valid_to IS NULL DO NOTHING",
                    [r[0] for r in stated],
                    [r[1] for r in stated],
                    [r[2] for r in stated],
                    [r[3] for r in stated],
                    source_id,
                    observed_at,
                )
                touched |= await self._relation_ids(connection, triples)
            if gone:
                for table in ("entity_assertions", "relation_assertions"):
                    await connection.execute(
                        f"UPDATE {s}.{table} SET valid_to = $3 "
                        "WHERE source_id = $1 AND chunk_key = ANY($2::text[]) AND valid_to IS NULL",
                        source_id,
                        gone,
                        observed_at,
                    )
            open_after = await self._open(connection, touched)
            await connection.execute(
                f"INSERT INTO {s}.graph_sources (id, revision, content_hash, observed_at, chunk_keys) "
                "VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO UPDATE SET revision = EXCLUDED.revision, "
                "content_hash = EXCLUDED.content_hash, observed_at = EXCLUDED.observed_at, "
                "chunk_keys = EXCLUDED.chunk_keys",
                source_id,
                source.revision,
                source.content_hash,
                observed_at,
                sorted(kept | added.keys()),
            )
        return RevisionResult(opened=len(open_after - open_before), closed=len(open_before - open_after))

    async def delete_source(self, source_id: str, *, observed_at: datetime) -> DeleteResult:
        raise NotImplementedError("PoC-A2 Task 8")

    async def neighborhoods(self, terms: list[str], limit: int = 10, as_of: datetime | None = None) -> list[GraphFact]:
        raise NotImplementedError("PoC-A2 Task 8")

    async def _relation_ids(self, connection: asyncpg.Connection, triples: set[tuple[str, str, str]]) -> set[int]:
        if not triples:
            return set()
        rows = sorted(triples)
        found = await connection.fetch(
            f"SELECT r.id FROM {self._schema}.relations r "
            "JOIN unnest($1::text[], $2::text[], $3::text[]) AS t(src, type, dst) USING (src, type, dst)",
            [r[0] for r in rows],
            [r[1] for r in rows],
            [r[2] for r in rows],
        )
        return {r["id"] for r in found}

    async def _open(self, connection: asyncpg.Connection, relation_ids: set[int]) -> set[int]:
        """The relations among `relation_ids` that at least one open assertion states."""
        if not relation_ids:
            return set()
        found = await connection.fetch(
            f"SELECT DISTINCT relation_id FROM {self._schema}.relation_assertions "
            "WHERE relation_id = ANY($1::bigint[]) AND valid_to IS NULL",
            sorted(relation_ids),
        )
        return {r["relation_id"] for r in found}
