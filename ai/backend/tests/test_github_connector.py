"""Tests for the GitHub connector (PoC-B, #297; T1, T3, T9)."""

import ast
import hashlib
import hmac
from pathlib import Path

import httpx

from cyberos_ai.connectors.github import (
    GitHubConnector,
    github_doc_id,
    verify_webhook_signature,
)
from cyberos_ai.services.doc_ids import DOC_ID_RE

SAMPLE_SPEC = """---
id: SPC-GH-1
title: Đặc tả dịch vụ thanh toán GitHub
status: APPROVED
owner: John Doe
---
# 1. Tổng quan
Dịch vụ thanh toán đồng bộ từ GitHub repository.
## 1.1 Chi tiết
Nội dung chi tiết.
"""


def mock_github_transport() -> httpx.MockTransport:
    def handler(request: httpx.Request) -> httpx.Response:
        url_str = str(request.url)

        # 1. Trees API
        if "/git/trees/" in url_str:
            if request.headers.get("If-None-Match") == "etag-12345":
                return httpx.Response(304, headers={"ETag": "etag-12345"})

            tree_payload = {
                "sha": "tree-sha-abc",
                "tree": [
                    {"path": "docs/specs/spec-1.md", "type": "blob", "sha": "blob-1"},
                    {"path": "docs/architecture.md", "type": "blob", "sha": "blob-2"},
                    {"path": "src/main.py", "type": "blob", "sha": "blob-code"},
                    {"path": "docs/images/arch.png", "type": "blob", "sha": "blob-img"},
                ],
            }
            return httpx.Response(200, json=tree_payload, headers={"ETag": "etag-12345"})

        # 2. Raw contents API
        if "/contents/docs/specs/spec-1.md" in url_str:
            return httpx.Response(200, text=SAMPLE_SPEC)
        if "/contents/docs/architecture.md" in url_str:
            return httpx.Response(200, text="# Kiến trúc chung\nNội dung kiến trúc không có frontmatter.")

        # 3. Collaborators API
        if "/collaborators" in url_str:
            return httpx.Response(
                200,
                json=[
                    {"login": "alice", "permissions": {"pull": True, "push": True}},
                    {"login": "bob", "permissions": {"pull": True, "push": False}},
                ],
            )

        return httpx.Response(404, json={"message": "Not found"})

    return httpx.MockTransport(handler)


def test_github_doc_id_matches_regex_and_length():
    # Standard short path
    id1 = github_doc_id("cyberskill/cyberos", "docs/specs/spec-1.md")
    assert DOC_ID_RE.match(id1)
    assert id1.startswith("GH-cyberskill-cyberos-docs-specs-spec-1.md")
    assert len(id1) <= 64

    # Extremely long nested path exceeding 64 chars
    very_long_path = (
        "nested/deeply/within/directories/and/subdirectories/to/test/length/limits/for/doc/identification.md"
    )
    id2 = github_doc_id("very-long-organization-name/super-long-repository-name", very_long_path)
    assert DOC_ID_RE.match(id2)
    assert len(id2) <= 64
    assert "-" in id2


async def test_full_sync_fetches_markdown_and_normalizes_docs():
    transport = mock_github_transport()
    client = httpx.AsyncClient(transport=transport)
    connector = GitHubConnector("cyberskill/cyberos", client=client)

    batch = await connector.full_sync(cursor=None)

    assert len(batch.docs) == 2  # Only .md files (spec-1.md, architecture.md)
    assert batch.cursor == "etag-12345"

    by_title = {d.title: d for d in batch.docs}
    doc1 = by_title["Đặc tả dịch vụ thanh toán GitHub"]
    assert doc1.source == "github"
    assert doc1.acl == ("github_repo:cyberskill/cyberos",)
    assert doc1.status == "APPROVED"
    assert "Dịch vụ thanh toán đồng bộ" in doc1.body
    assert doc1.url == "https://github.com/cyberskill/cyberos/blob/main/docs/specs/spec-1.md"
    assert DOC_ID_RE.match(doc1.doc_id)

    doc2 = by_title["architecture"]
    assert doc2.source == "github"
    assert doc2.acl == ("github_repo:cyberskill/cyberos",)
    assert doc2.status == "APPROVED"


async def test_full_sync_etag_304_short_circuits():
    transport = mock_github_transport()
    client = httpx.AsyncClient(transport=transport)
    connector = GitHubConnector("cyberskill/cyberos", client=client)

    # First sync caches docs
    batch1 = await connector.full_sync(cursor=None)
    assert len(batch1.docs) == 2
    assert batch1.cursor == "etag-12345"

    # Second sync with same cursor triggers 304 and returns cached docs
    batch2 = await connector.full_sync(cursor="etag-12345")
    assert len(batch2.docs) == 2
    assert batch2.cursor == "etag-12345"


def test_webhook_signature_verification():
    secret = "my-secret-webhook-key-123"
    payload = b'{"action": "push", "ref": "refs/heads/main"}'
    valid_sig = "sha256=" + hmac.new(secret.encode(), payload, hashlib.sha256).hexdigest()

    assert verify_webhook_signature(payload, valid_sig, secret) is True
    assert verify_webhook_signature(payload, "sha256=invalidhash", secret) is False
    assert verify_webhook_signature(payload, "invalid_header_prefix", secret) is False
    assert verify_webhook_signature(payload, None, secret) is False


async def test_handle_event_extracts_touched_markdown_doc_ids():
    connector = GitHubConnector("cyberskill/cyberos")
    event = {
        "commits": [
            {
                "added": ["docs/new-flow.md", "src/code.py"],
                "modified": ["docs/specs/spec-1.md"],
                "removed": ["docs/old.png"],
            }
        ],
        "head_commit": {
            "added": [],
            "modified": ["README.md"],
            "removed": ["docs/deprecated.md"],
        },
    }

    doc_ids = await connector.handle_event(event)

    expected_paths = ["docs/new-flow.md", "docs/specs/spec-1.md", "README.md", "docs/deprecated.md"]
    expected_ids = {github_doc_id("cyberskill/cyberos", p) for p in expected_paths}
    assert set(doc_ids) == expected_ids


async def test_list_ids_resolve_acl_and_sync_identities():
    transport = mock_github_transport()
    client = httpx.AsyncClient(transport=transport)
    connector = GitHubConnector("cyberskill/cyberos", client=client)

    # Sync first to populate cache
    await connector.full_sync(cursor=None)

    ids = await connector.list_ids()
    assert len(ids) == 2
    sample_id = next(iter(ids))

    # Resolve ACL for recognized vs unrecognized doc
    assert await connector.resolve_acl(sample_id) == ("github_repo:cyberskill/cyberos",)
    assert await connector.resolve_acl("UNKNOWN-EXTERNAL-DOC") == ()

    # Sync identities
    members = await connector.sync_identities()
    assert ("github_repo:cyberskill/cyberos", "github_user:alice") in members
    assert ("github_repo:cyberskill/cyberos", "github_user:bob") in members


async def test_deletion_updates_list_ids_and_acl_returns_empty_and_no_prefix_spoof():
    """Verify deleted documents lose ACL and prefix-spoofed repos are rejected."""
    tree_files = ["docs/live.md", "docs/deleted.md"]

    def handler(request: httpx.Request) -> httpx.Response:
        url_str = str(request.url)
        if "/git/trees/" in url_str:
            return httpx.Response(
                200,
                json={"tree": [{"path": p, "type": "blob"} for p in tree_files]},
            )
        return httpx.Response(404)

    client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    connector = GitHubConnector("cyberskill/cyberos", client=client)

    # Initial state: 2 files
    ids1 = await connector.list_ids()
    live_id = github_doc_id("cyberskill/cyberos", "docs/live.md")
    deleted_id = github_doc_id("cyberskill/cyberos", "docs/deleted.md")
    assert live_id in ids1
    assert deleted_id in ids1

    # Simulate deletion on remote: remove deleted.md from tree
    tree_files.remove("docs/deleted.md")

    # list_ids queries live tree directly and no longer contains deleted_id
    ids2 = await connector.list_ids()
    assert live_id in ids2
    assert deleted_id not in ids2

    # resolve_acl returns repo ACL only for live docs, () for deleted docs
    assert await connector.resolve_acl(live_id) == ("github_repo:cyberskill/cyberos",)
    assert await connector.resolve_acl(deleted_id) == ()

    # Prefix spoofing defense: repo 'cyberskill/cyberos-secret' must NOT resolve under 'cyberskill/cyberos'
    spoofed_id = github_doc_id("cyberskill/cyberos-secret", "docs/secret.md")
    assert await connector.resolve_acl(spoofed_id) == ()


async def test_list_ids_and_sync_identities_raise_on_http_error():
    """Verify HTTP errors propagate up and do not silently return empty sets/lists."""

    def error_handler(request: httpx.Request) -> httpx.Response:
        if "/git/trees/" in str(request.url):
            return httpx.Response(500, json={"message": "Internal Server Error"})
        if "/collaborators" in str(request.url):
            return httpx.Response(403, json={"message": "Rate limit exceeded"})
        return httpx.Response(404)

    client = httpx.AsyncClient(transport=httpx.MockTransport(error_handler))
    connector = GitHubConnector("cyberskill/cyberos", client=client)

    import pytest

    with pytest.raises(httpx.HTTPStatusError):
        await connector.list_ids()

    with pytest.raises(httpx.HTTPStatusError):
        await connector.sync_identities()


async def test_sync_identities_filters_no_pull_permission():
    """Collaborators with pull=False must not be granted repo access ACL."""

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json=[
                {"login": "reader", "permissions": {"pull": True, "push": False}},
                {"login": "blocked", "permissions": {"pull": False, "push": False}},
            ],
        )

    client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    connector = GitHubConnector("cyberskill/cyberos", client=client)

    members = await connector.sync_identities()
    assert ("github_repo:cyberskill/cyberos", "github_user:reader") in members
    assert ("github_repo:cyberskill/cyberos", "github_user:blocked") not in members


def test_path_prefix_boundary_matching():
    """Verify prefix matching enforces folder boundary and does not cross-match similar names."""
    connector = GitHubConnector("cyberskill/cyberos", path_prefix="docs")

    assert connector._matches_prefix("docs/spec.md") is True
    assert connector._matches_prefix("docs") is True
    assert connector._matches_prefix("docs-secret/spec.md") is False
    assert connector._matches_prefix("other/docs/spec.md") is False


def test_github_connector_does_not_import_pipeline_internals():
    """Ensure T9 invariant: connector is completely decoupled from pipeline internals."""
    file_path = Path(__file__).parents[1] / "cyberos_ai" / "connectors" / "github.py"
    tree = ast.parse(file_path.read_text(encoding="utf-8"))
    imported = {n.module for n in ast.walk(tree) if isinstance(n, ast.ImportFrom) and n.module}
    ours = {m for m in imported if m.startswith("cyberos_ai")}
    assert ours <= {
        "cyberos_ai.connectors.base",
        "cyberos_ai.services.normalized",
        "cyberos_ai.services.provenance",
        "cyberos_ai.services.chunking",
        "cyberos_ai.services.doc_ids",
    }
