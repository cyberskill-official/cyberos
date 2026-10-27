"""The DocumentStore port on Postgres: whole documents by id, each with who may read it (PoC-A2, PoC-B #297)."""

from collections.abc import Iterable, Sequence

from cyberos_ai.core.access import Access
from cyberos_ai.infrastructure.postgres.pool import PoolLike, postgres_unavailable
from cyberos_ai.infrastructure.postgres.schema import ensure_schema
from cyberos_ai.services.memory_ports import SpecDocument

_COLUMNS = "spec_id, title, content, project_id, acl_principals, source, url"


def _document(row) -> SpecDocument:
    return SpecDocument(
        row["spec_id"],
        row["title"],
        row["content"],
        row["project_id"],
        tuple(row["acl_principals"]),
        row["source"],
        row["url"],
    )


class PgDocumentStore:
    def __init__(self, pool: PoolLike, *, schema: str, dimensions: int) -> None:
        self._pool = pool
        self._schema = schema
        self._dimensions = dimensions
        self._table = f"{schema}.documents"

    async def ensure(self) -> None:
        await ensure_schema(self._pool, schema=self._schema, dimensions=self._dimensions)

    async def put(
        self,
        spec_id: str,
        *,
        title: str,
        content: str,
        project_id: str = "CyberOS",
        acl: Sequence[str],
        source: str = "sdd-file",
        url: str | None = None,
    ) -> None:
        async with postgres_unavailable():
            await self._pool.execute(
                f"INSERT INTO {self._table} ({_COLUMNS}) VALUES ($1, $2, $3, $4, $5, $6, $7) "
                "ON CONFLICT (spec_id) DO UPDATE SET title = EXCLUDED.title, content = EXCLUDED.content, "
                "project_id = EXCLUDED.project_id, acl_principals = EXCLUDED.acl_principals, "
                "source = EXCLUDED.source, url = EXCLUDED.url",
                spec_id,
                title,
                content,
                project_id,
                sorted(set(acl)),
                source,
                url,
            )

    async def get(self, spec_id: str, *, access: Access) -> SpecDocument | None:
        """The document, or None when there is none or the reader may not read it: the two look the same."""
        where, args = self._readable(access, [spec_id], start=2)
        async with postgres_unavailable():
            row = await self._pool.fetchrow(f"SELECT {_COLUMNS} FROM {self._table} WHERE spec_id = $1{where}", *args)
        return _document(row) if row else None

    async def all(self, *, access: Access) -> list[SpecDocument]:
        """Every document the reader may read, by id (the catalog of list_sdd_specs)."""
        where, args = self._readable(access, [], start=1)
        async with postgres_unavailable():
            rows = await self._pool.fetch(
                f"SELECT {_COLUMNS} FROM {self._table} WHERE TRUE{where} ORDER BY spec_id", *args
            )
        return [_document(r) for r in rows]

    async def visible_ids(self, ids: Iterable[str], *, access: Access) -> set[str]:
        """The ids among `ids` of documents that exist and the reader may read."""
        wanted = sorted(set(ids))
        if not wanted:
            return set()
        where, args = self._readable(access, [wanted], start=2)
        async with postgres_unavailable():
            rows = await self._pool.fetch(
                f"SELECT spec_id FROM {self._table} WHERE spec_id = ANY($1::text[]){where}", *args
            )
        return {r["spec_id"] for r in rows}

    async def delete(self, spec_id: str) -> None:
        async with postgres_unavailable():
            await self._pool.execute(f"DELETE FROM {self._table} WHERE spec_id = $1", spec_id)

    @staticmethod
    def _readable(access: Access, args: list, *, start: int) -> tuple[str, list]:
        if access.unrestricted:
            return "", args
        return f" AND acl_principals && ${start}::text[]", [*args, access.sql_principals()]
