"""The DocumentStore port on Postgres: whole SDD documents by spec id (PoC-A2, #297)."""

import asyncpg

from cyberos_ai.infrastructure.postgres.pool import postgres_unavailable
from cyberos_ai.infrastructure.postgres.schema import ensure_schema
from cyberos_ai.services.memory_ports import SpecDocument


class PgDocumentStore:
    def __init__(self, pool: asyncpg.Pool, *, schema: str, dimensions: int) -> None:
        self._pool = pool
        self._schema = schema
        self._dimensions = dimensions
        self._table = f"{schema}.documents"

    async def ensure(self) -> None:
        await ensure_schema(self._pool, schema=self._schema, dimensions=self._dimensions)

    async def put(self, spec_id: str, *, title: str, content: str) -> None:
        async with postgres_unavailable():
            await self._pool.execute(
                f"INSERT INTO {self._table} (spec_id, title, content) VALUES ($1, $2, $3) "
                "ON CONFLICT (spec_id) DO UPDATE SET title = EXCLUDED.title, content = EXCLUDED.content",
                spec_id,
                title,
                content,
            )

    async def get(self, spec_id: str) -> SpecDocument | None:
        async with postgres_unavailable():
            row = await self._pool.fetchrow(
                f"SELECT spec_id, title, content FROM {self._table} WHERE spec_id = $1", spec_id
            )
        return SpecDocument(row["spec_id"], row["title"], row["content"]) if row else None

    async def all(self) -> list[SpecDocument]:
        """Every stored spec, by id (the catalog of list_sdd_specs)."""
        async with postgres_unavailable():
            rows = await self._pool.fetch(f"SELECT spec_id, title, content FROM {self._table} ORDER BY spec_id")
        return [SpecDocument(r["spec_id"], r["title"], r["content"]) for r in rows]

    async def delete(self, spec_id: str) -> None:
        async with postgres_unavailable():
            await self._pool.execute(f"DELETE FROM {self._table} WHERE spec_id = $1", spec_id)
