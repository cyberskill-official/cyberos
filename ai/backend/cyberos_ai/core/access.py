"""Who may read what (PoC-B, #297): the principals a request carries, resolved from the identity tables.

A document lists the principals allowed to read it (`acl_principals`: `public`, `github_repo:org/repo`,
`google_user:a@x`…); a reader carries a set of principals, and may read a document when the two share one. An empty
ACL is readable by nobody. Nothing defaults to "everything": ingestion and the admin-only data hub pass
Access.everything() explicitly, so a read path that forgets its access fails instead of reading everything.
"""

import hashlib
from collections.abc import Iterable, Sequence
from dataclasses import dataclass

PUBLIC = "public"


def user_principal(user_id: str) -> str:
    return f"user:{user_id}"


@dataclass(frozen=True)
class Access:
    principals: frozenset[str]
    unrestricted: bool = False

    @classmethod
    def everything(cls) -> "Access":
        return cls(frozenset(), unrestricted=True)

    @classmethod
    def of(cls, principals: Iterable[str]) -> "Access":
        return cls(frozenset(principals))

    def allows(self, acl: Sequence[str]) -> bool:
        return self.unrestricted or not self.principals.isdisjoint(acl)

    def cache_tag(self) -> str:
        """Who an answer may be served to again: the same principals, or everything."""
        if self.unrestricted:
            return "all"
        return hashlib.sha256("\n".join(sorted(self.principals)).encode("utf-8")).hexdigest()[:16]

    def sql_principals(self) -> list[str]:
        return sorted(self.principals)


class StaticIdentityStore:
    """Identities without a database (the Qdrant + Neo4j backend, tests): everyone reads what is public."""

    async def resolve(self, user_id: str) -> Access:
        return Access.of({PUBLIC, user_principal(user_id)})
