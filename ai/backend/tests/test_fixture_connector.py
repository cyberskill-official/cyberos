"""The fixture connector (PoC-B, #297): mock documents and memberships read from fixtures/poc_b."""

import ast
from pathlib import Path

from cyberos_ai.connectors.fixture import FixtureConnector

ROOT = Path(__file__).parents[1] / "fixtures" / "poc_b"
IDS = {"GH-repo-a-1", "GH-repo-a-2", "GH-repo-b-1", "GD-quy-trinh-chung", "GD-quy-trinh-han-che"}


async def test_full_sync_reads_the_manifest():
    batch = await FixtureConnector(ROOT).full_sync(None)

    by_id = {d.doc_id: d for d in batch.docs}
    assert set(by_id) == IDS
    restricted = by_id["GH-repo-b-1"]
    assert restricted.acl == ("github_repo:mock/repo-b",) and restricted.source == "fixture"
    assert "7f3a9c2e51d4" in restricted.title and "7f3a9c2e51d4" in restricted.body
    assert by_id["GD-quy-trinh-han-che"].acl == ("google_user:u1@mock",)
    assert all("7f3a9c2e51d4" not in d.content for i, d in by_id.items() if i in {"GH-repo-a-1", "GD-quy-trinh-chung"})
    assert batch.cursor


async def test_the_cursor_changes_with_the_content(tmp_path):
    root = copy_fixtures(tmp_path)
    connector = FixtureConnector(root)
    before = (await connector.full_sync(None)).cursor
    (root / "repo_a" / "dat-hang.md").write_text("# 1. Mới\nĐổi nội dung.\n", encoding="utf-8")
    assert (await connector.full_sync(before)).cursor != before


async def test_ids_acl_identities_and_events():
    connector = FixtureConnector(ROOT)
    assert await connector.list_ids() == IDS
    assert await connector.resolve_acl("GD-quy-trinh-chung") == ("google_group:all@mock",)
    assert ("github_repo:mock/repo-b", "github_user:u1") in await connector.sync_identities()
    assert ("github_repo:mock/repo-b", "github_user:u2") not in await connector.sync_identities()
    assert await connector.handle_event({"paths": ["repo_b/doi-soat-noi-bo.md", "khong-co.md"]}) == ["GH-repo-b-1"]


def test_connector_module_does_not_import_pipeline_internals():
    # a connector only produces NormalizedDocs: the pipeline behind it never changes for a new source (T9)
    tree = ast.parse((Path(__file__).parents[1] / "cyberos_ai" / "connectors" / "fixture.py").read_text())
    imported = {n.module for n in ast.walk(tree) if isinstance(n, ast.ImportFrom) and n.module}
    ours = {m for m in imported if m.startswith("cyberos_ai")}
    assert ours <= {
        "cyberos_ai.connectors.base",
        "cyberos_ai.services.normalized",
        "cyberos_ai.services.provenance",
        "cyberos_ai.services.chunking",
    }


def copy_fixtures(tmp_path: Path) -> Path:
    import shutil

    return Path(shutil.copytree(ROOT, tmp_path / "poc_b"))
