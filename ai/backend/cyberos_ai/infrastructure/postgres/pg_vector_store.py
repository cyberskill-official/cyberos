"""The VectorStore port on Postgres + pgvector (PoC-A2, #297), spec sections 6.1, 6.4 and 6.5.

A chunk version is a row of `chunks`; a revision closes the removed ones (`valid_to` set; the row stays, for questions
about the past). A revision writes in one transaction, under a lock per source: two runs of the same spec wait for each
other and leave one open row per key. A search filters by validity inside the HNSW scan (iterative scan), so closed
rows never crowd out the `limit` hits.
"""

from collections.abc import Sequence
from datetime import datetime

from cyberos_ai.core.access import Access
from cyberos_ai.infrastructure.postgres.pool import PoolLike, postgres_unavailable
from cyberos_ai.infrastructure.postgres.schema import ensure_schema
from cyberos_ai.services.memory_ports import ChunkHit, EmbeddedChunk, VectorRevisionResult
from cyberos_ai.services.provenance import SourceRevision

EF_SEARCH = 100  # pgvector's hnsw.ef_search; Qdrant's hnsw_ef default is 128 (the scale bench records both)

# VALID(t): valid_from <= t < valid_to, or open now; the same rule as Qdrant's validity_filter and Neo4j's _VALID
_VALID_NOW = "valid_to IS NULL"
_VALID_AT = "valid_from <= $3 AND (valid_to IS NULL OR valid_to > $3)"


SEARCH_SETTINGS = f"SET LOCAL hnsw.iterative_scan = relaxed_order; SET LOCAL hnsw.ef_search = {EF_SEARCH}"


def _where(*, at_time: bool, project_filter: bool, acl_filter: bool) -> str:
    """Validity ($3 when at_time), then the project and the readers' principals (PoC-B), each in the next parameter."""
    clauses = [_VALID_AT if at_time else _VALID_NOW]
    n = 4 if at_time else 3
    if project_filter:
        clauses.append(f"project_id = ${n}")
        n += 1
    if acl_filter:  # the readers may read a chunk sharing one principal with its ACL (GIN chunks_acl)
        clauses.append(f"acl_principals && ${n}::text[]")
    return " AND ".join(clauses)


def search_sql(table: str, *, at_time: bool, project_filter: bool = False, acl_filter: bool = False) -> str:
    """The k-nearest chunks valid now ($1 vector, $2 limit) or at $3, under SEARCH_SETTINGS (spec 6.4)."""
    # relaxed_order may return the nearest rows slightly out of order: they are sorted again outside the scan
    where_clause = _where(at_time=at_time, project_filter=project_filter, acl_filter=acl_filter)
    return (
        "WITH nearest AS MATERIALIZED ("
        " SELECT spec_id, chunk_key, valid_from, headings, content, revision, project_id,"
        "  embedding <=> $1::vector AS distance"
        f" FROM {table} WHERE {where_clause} ORDER BY embedding <=> $1::vector LIMIT $2"
        ") SELECT *, 1 - distance AS score FROM nearest ORDER BY distance"
    )


def fts_search_sql(table: str, *, at_time: bool, project_filter: bool = False, acl_filter: bool = False) -> str:
    """Full-text keyword search over tsv column valid now ($1 query, $2 limit) or at $3."""
    where_clause = _where(at_time=at_time, project_filter=project_filter, acl_filter=acl_filter)
    return (
        "SELECT spec_id, chunk_key, valid_from, headings, content, revision, project_id, "
        " ts_rank_cd(tsv, websearch_to_tsquery('simple', $1)) AS score "
        f"FROM {table} "
        f"WHERE {where_clause} AND tsv @@ websearch_to_tsquery('simple', $1) "
        "ORDER BY score DESC LIMIT $2"
    )


def _search_args(first, limit: int, as_of: datetime | None, project_id: str | None, access: Access) -> list:
    args: list = [first, limit]
    if as_of is not None:
        args.append(as_of)
    if project_id and project_id.strip():
        args.append(project_id.strip())
    if not access.unrestricted:
        args.append(access.sql_principals())
    return args


class PgVectorStore:
    def __init__(self, pool: PoolLike, *, schema: str, dimensions: int) -> None:
        self._pool = pool
        self._schema = schema
        self._dimensions = dimensions
        self._chunks = f"{schema}.chunks"

    async def ensure(self) -> bool:
        return await ensure_schema(self._pool, schema=self._schema, dimensions=self._dimensions)

    async def known_chunk_keys(self, source_id: str) -> set[str]:
        async with postgres_unavailable():
            rows = await self._pool.fetch(
                f"SELECT chunk_key FROM {self._chunks} WHERE spec_id = $1 AND valid_to IS NULL", source_id
            )
        return {r["chunk_key"] for r in rows}

    async def apply_revision(
        self,
        source: SourceRevision,
        *,
        added: list[EmbeddedChunk],
        removed: set[str],
        observed_at: datetime,
        acl: Sequence[str],
    ) -> VectorRevisionResult:
        """Writes the new chunks with `acl` and moves every row of the source, closed ones included, to it (PoC-B)."""
        spec_id = source.source_id
        acl = sorted(set(acl))
        async with postgres_unavailable(), self._pool.acquire() as connection, connection.transaction():
            await connection.execute("SELECT pg_advisory_xact_lock(hashtext('vector:' || $1))", spec_id)
            # under the lock the open keys cannot change: a key another run already wrote is not written twice
            already_open = {
                r["chunk_key"]
                for r in await connection.fetch(
                    f"SELECT chunk_key FROM {self._chunks} "
                    "WHERE spec_id = $1 AND valid_to IS NULL AND chunk_key = ANY($2::text[])",
                    spec_id,
                    [e.key for e in added],
                )
            }
            rows = [
                (
                    spec_id,
                    e.key,
                    source.revision,
                    e.chunk.headings,
                    e.chunk.content,
                    e.chunk.status,
                    e.chunk.chunk_index,
                    e.vector,
                    observed_at,
                    getattr(e.chunk, "project_id", "CyberOS") or "CyberOS",
                    acl,
                )
                for e in added
                if e.key not in already_open
            ]
            await connection.executemany(
                f"INSERT INTO {self._chunks} "
                "(spec_id, chunk_key, revision, headings, content, status, chunk_index, embedding, valid_from, "
                "project_id, acl_principals) "
                "VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) "
                "ON CONFLICT (spec_id, chunk_key) WHERE valid_to IS NULL DO NOTHING",
                rows,
            )
            closed = await connection.fetchval(
                f"WITH closed AS (UPDATE {self._chunks} SET valid_to = $3 "
                "WHERE spec_id = $1 AND chunk_key = ANY($2::text[]) AND valid_to IS NULL RETURNING 1) "
                "SELECT count(*) FROM closed",
                spec_id,
                sorted(removed),
                observed_at,
            )
            acl_changed = await connection.fetchval(
                f"WITH moved AS (UPDATE {self._chunks} SET acl_principals = $2::text[] "
                "WHERE spec_id = $1 AND acl_principals IS DISTINCT FROM $2::text[] RETURNING 1) "
                "SELECT count(*) FROM moved",
                spec_id,
                acl,
            )
        return VectorRevisionResult(added=len(rows), closed=closed, acl_changed=acl_changed > 0)

    async def delete_source(self, source_id: str) -> int:
        """Every row of the spec, closed ones included: a deleted source leaves nothing behind."""
        async with postgres_unavailable():
            return await self._pool.fetchval(
                f"WITH gone AS (DELETE FROM {self._chunks} WHERE spec_id = $1 RETURNING 1) SELECT count(*) FROM gone",
                source_id,
            )

    async def search(
        self,
        vector: list[float],
        limit: int,
        as_of: datetime | None = None,
        project_id: str | None = None,
        *,
        access: Access,
    ) -> list[ChunkHit]:
        has_proj = bool(project_id and project_id.strip())
        query = search_sql(
            self._chunks, at_time=as_of is not None, project_filter=has_proj, acl_filter=not access.unrestricted
        )
        args = _search_args(vector, limit, as_of, project_id, access)
        async with postgres_unavailable(), self._pool.acquire() as connection, connection.transaction():
            await connection.execute(SEARCH_SETTINGS)  # SET LOCAL needs the transaction: asyncpg runs in autocommit
            rows = await connection.fetch(query, *args)
        return [
            ChunkHit(
                spec_id=r["spec_id"],
                chunk_key=r["chunk_key"],
                valid_from=r["valid_from"],
                headings=list(r["headings"]),
                content=r["content"],
                revision=r["revision"],
                score=float(r["score"]),
                project_id=r["project_id"] if "project_id" in r else "CyberOS",
            )
            for r in rows
        ]

    async def search_fts(
        self,
        query: str,
        limit: int,
        as_of: datetime | None = None,
        project_id: str | None = None,
        *,
        access: Access,
    ) -> list[ChunkHit]:
        """Full-text keyword search over tsv column with rank score (websearch_to_tsquery)."""
        if not query or not query.strip():
            return []
        import re

        if not re.search(r"\w+", query):
            return []

        has_proj = bool(project_id and project_id.strip())
        sql = fts_search_sql(
            self._chunks, at_time=as_of is not None, project_filter=has_proj, acl_filter=not access.unrestricted
        )
        args = _search_args(query.strip(), limit, as_of, project_id, access)
        try:
            async with postgres_unavailable(), self._pool.acquire() as connection:
                rows = await connection.fetch(sql, *args)
            return [
                ChunkHit(
                    spec_id=r["spec_id"],
                    chunk_key=r["chunk_key"],
                    valid_from=r["valid_from"],
                    headings=list(r["headings"]),
                    content=r["content"],
                    revision=r["revision"],
                    score=float(r["score"]),
                    project_id=r["project_id"] if "project_id" in r else "CyberOS",
                )
                for r in rows
            ]
        except Exception:
            return []
