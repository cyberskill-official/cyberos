"""The identity tables on Postgres (PoC-B, #297): admin-seeded links, connector-synced memberships."""

import pytest

from cyberos_ai.core.access import PUBLIC
from cyberos_ai.infrastructure.postgres.pg_identity_store import PgIdentityStore

REPO_B = "github_repo:mock/repo-b"


@pytest.fixture
async def identities(pg_pool, pg_schema):
    store = PgIdentityStore(pg_pool, schema=pg_schema, dimensions=4)
    await store.ensure()
    return store


async def test_resolve_unknown_user_gets_public_and_self(identities):
    access = await identities.resolve("nobody")
    assert access.principals == frozenset({PUBLIC, "user:nobody"})


async def test_resolve_includes_links(identities):
    await identities.link("u1", "github_user:u1")
    assert "github_user:u1" in (await identities.resolve("u1")).principals


async def test_resolve_through_membership(identities):
    await identities.link("u1", "github_user:u1")
    await identities.replace_members("github", [(REPO_B, "github_user:u1")])
    assert REPO_B in (await identities.resolve("u1")).principals
    assert REPO_B not in (await identities.resolve("u2")).principals


async def test_replace_members_revokes(identities):
    await identities.link("u1", "github_user:u1")
    await identities.replace_members("github", [(REPO_B, "github_user:u1")])
    await identities.replace_members("github", [(REPO_B, "github_user:u9")])
    assert REPO_B not in (await identities.resolve("u1")).principals


async def test_replace_members_only_touches_its_source(identities):
    await identities.link("u1", "google_user:u1@mock")
    await identities.replace_members("gdrive", [("google_group:all@mock", "google_user:u1@mock")])
    await identities.replace_members("github", [])
    assert "google_group:all@mock" in (await identities.resolve("u1")).principals


async def test_replace_members_reports_change(identities):
    assert await identities.replace_members("github", [(REPO_B, "github_user:u1")]) is True
    assert await identities.replace_members("github", [(REPO_B, "github_user:u1")]) is False


async def test_unlink_revokes(identities):
    await identities.link("u1", "github_user:u1")
    await identities.replace_members("github", [(REPO_B, "github_user:u1")])
    await identities.unlink("u1", "github_user:u1")
    assert REPO_B not in (await identities.resolve("u1")).principals
