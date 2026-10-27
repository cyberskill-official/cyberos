"""Who a CyberOS user is on each source, on Postgres (PoC-B, #297).

`identity_links` maps a user to their identities on the sources (`github_user:alice`, `google_user:a@x`); an admin
seeds it, since matching on public e-mail breaks when an address is private. `principal_members` holds the groups of
each source (`github_repo:org/repo` has member `github_user:alice`), replaced whole by that source's connector on each
sync. A user's principals are resolved per request, never cached in the process: a revoked membership is gone from
the next request on.
"""

from collections.abc import Iterable

from cyberos_ai.core.access import PUBLIC, Access, user_principal
from cyberos_ai.infrastructure.postgres.pool import PoolLike, postgres_unavailable
from cyberos_ai.infrastructure.postgres.schema import ensure_schema


class PgIdentityStore:
    def __init__(self, pool: PoolLike, *, schema: str, dimensions: int) -> None:
        self._pool = pool
        self._schema = schema
        self._dimensions = dimensions

    async def ensure(self) -> None:
        await ensure_schema(self._pool, schema=self._schema, dimensions=self._dimensions)

    async def resolve(self, user_id: str) -> Access:
        async with postgres_unavailable():
            rows = await self._pool.fetch(
                f"SELECT principal FROM {self._schema}.identity_links WHERE user_id = $1 "
                f"UNION SELECT m.principal FROM {self._schema}.principal_members m "
                f"JOIN {self._schema}.identity_links l ON l.principal = m.member WHERE l.user_id = $1",
                user_id,
            )
        return Access.of({PUBLIC, user_principal(user_id), *(r["principal"] for r in rows)})

    async def link(self, user_id: str, principal: str) -> None:
        async with postgres_unavailable():
            await self._pool.execute(
                f"INSERT INTO {self._schema}.identity_links (user_id, principal) VALUES ($1, $2) "
                "ON CONFLICT DO NOTHING",
                user_id,
                principal,
            )

    async def unlink(self, user_id: str, principal: str) -> None:
        async with postgres_unavailable():
            await self._pool.execute(
                f"DELETE FROM {self._schema}.identity_links WHERE user_id = $1 AND principal = $2", user_id, principal
            )

    async def replace_members(self, source: str, members: Iterable[tuple[str, str]]) -> bool:
        """The memberships of `source` become exactly `members`; True when that changed anything."""
        wanted = sorted(set(members))
        table = f"{self._schema}.principal_members"
        async with postgres_unavailable(), self._pool.acquire() as connection, connection.transaction():
            await connection.execute("SELECT pg_advisory_xact_lock(hashtext('members:' || $1))", source)
            current = sorted(
                (r["principal"], r["member"])
                for r in await connection.fetch(f"SELECT principal, member FROM {table} WHERE source = $1", source)
            )
            if current == wanted:
                return False
            await connection.execute(f"DELETE FROM {table} WHERE source = $1", source)
            await connection.executemany(
                f"INSERT INTO {table} (source, principal, member) VALUES ($1, $2, $3)",
                [(source, principal, member) for principal, member in wanted],
            )
        return True
