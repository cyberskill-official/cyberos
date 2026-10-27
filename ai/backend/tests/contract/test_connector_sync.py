"""Syncing a connector into the memory (PoC-B, #297): documents with their ACLs, removals, memberships, the cache."""

import shutil
from pathlib import Path

import pytest
import yaml

from cyberos_ai.connectors.fixture import FixtureConnector
from cyberos_ai.connectors.sync import run_sync
from cyberos_ai.core.access import Access
from cyberos_ai.infrastructure.postgres.pg_identity_store import PgIdentityStore
from tests.contract.conftest import FakeEmbedder

ROOT = Path(__file__).parents[2] / "fixtures" / "poc_b"
REPO_B = "github_repo:mock/repo-b"


class RecordingCache:
    def __init__(self):
        self.bumped = []

    async def bump_version(self, project_id):
        self.bumped.append(project_id)
        return len(self.bumped)


@pytest.fixture
async def env(tmp_path, postgres_vector_store, postgres_document_store, pg_pool, pg_schema):
    root = Path(shutil.copytree(ROOT, tmp_path / "poc_b"))
    identities = PgIdentityStore(pg_pool, schema=pg_schema, dimensions=4)
    await identities.link("u1", "github_user:u1")
    await identities.link("u2", "github_user:u2")
    cache = RecordingCache()

    async def sync():
        return await run_sync(
            FixtureConnector(root),
            embedder=FakeEmbedder(),
            vectors=postgres_vector_store,
            documents=postgres_document_store,
            identities=identities,
            cache=cache,
        )

    return root, sync, identities, postgres_document_store, cache


async def test_first_sync_writes_every_document_with_its_acl(env):
    _, sync, identities, documents, cache = env
    report = await sync()

    assert report.ingest.documents == 5 and report.ingest.added > 0 and report.members_changed
    assert await documents.get("GH-repo-b-1", access=await identities.resolve("u2")) is None
    assert (await documents.get("GH-repo-b-1", access=await identities.resolve("u1"))).source == "fixture"
    assert cache.bumped == ["CyberOS"]


async def test_second_sync_adds_nothing(env):
    _, sync, _, _, cache = env
    await sync()
    again = await sync()
    assert (again.ingest.added, again.ingest.closed, again.ingest.acl_changed, again.members_changed) == (
        0,
        0,
        0,
        False,
    )
    assert cache.bumped == ["CyberOS"]  # nothing changed the second time


async def test_removed_file_marked_deleted(env):
    root, sync, _, documents, _ = env
    await sync()
    manifest = yaml.safe_load((root / "manifest.yaml").read_text())
    manifest["documents"] = [d for d in manifest["documents"] if d["id"] != "GH-repo-a-2"]
    (root / "manifest.yaml").write_text(yaml.safe_dump(manifest, allow_unicode=True))

    report = await sync()

    assert report.ingest.deleted == 1 and report.ingest.closed > 0
    assert await documents.get("GH-repo-a-2", access=Access.everything()) is None


async def test_membership_change_revokes_on_next_resolve(env):
    root, sync, identities, _, cache = env
    await sync()
    assert REPO_B in (await identities.resolve("u1")).principals
    members = [m for m in yaml.safe_load((root / "members.yaml").read_text()) if m != [REPO_B, "github_user:u1"]]
    (root / "members.yaml").write_text(yaml.safe_dump(members))

    report = await sync()

    assert report.members_changed and REPO_B not in (await identities.resolve("u1")).principals
    assert len(cache.bumped) == 2


async def test_acl_narrowed_in_the_source(env):
    root, sync, identities, documents, _ = env
    await sync()
    manifest = yaml.safe_load((root / "manifest.yaml").read_text())
    for d in manifest["documents"]:
        if d["id"] == "GH-repo-a-1":
            d["acl"] = [REPO_B]
    (root / "manifest.yaml").write_text(yaml.safe_dump(manifest, allow_unicode=True))

    report = await sync()

    assert report.ingest.acl_changed == 1
    assert await documents.get("GH-repo-a-1", access=await identities.resolve("u2")) is None
