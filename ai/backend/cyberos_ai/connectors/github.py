"""GitHub connector (PoC-B, #297; research.html Tầng 01 & plan.md).

Pulls Markdown documentation and specifications from a GitHub repository via tree polling (with ETag conditional
requests) and processes push webhook events. Maps repository read access to CyberOS ACL principals.
"""

from __future__ import annotations

import hashlib
import hmac
import re
from pathlib import PurePosixPath
from typing import Any

import httpx
from pydantic import SecretStr

from cyberos_ai.connectors.base import SyncBatch
from cyberos_ai.services.chunking import parse_frontmatter
from cyberos_ai.services.doc_ids import DOC_ID_RE
from cyberos_ai.services.normalized import NormalizedDoc
from cyberos_ai.services.provenance import source_revision


def github_doc_id(repo: str, path: str) -> str:
    """Generate a deterministic, collision-free doc_id matching DOC_ID_RE ([A-Za-z0-9_.-]{1,64})."""
    combined = f"GH-{repo}-{path}"
    # Replace any character outside the permitted set with a hyphen
    sanitized = re.sub(r"[^A-Za-z0-9_.-]+", "-", combined)
    sanitized = re.sub(r"-+", "-", sanitized).strip("-")

    if len(sanitized) <= 64 and DOC_ID_RE.match(sanitized):
        return sanitized

    digest = hashlib.sha256(f"{repo}:{path}".encode()).hexdigest()[:8]
    prefix = sanitized[: 64 - 1 - len(digest)].rstrip("-")
    result = f"{prefix}-{digest}"
    if not DOC_ID_RE.match(result):
        # Fallback to pure hash if prefix was somehow empty or invalid
        result = f"GH-{digest}"
    return result


def verify_webhook_signature(
    payload_bytes: bytes,
    signature_header: str | None,
    secret: str | SecretStr,
) -> bool:
    """Verify GitHub webhook payload against HMAC-SHA256 signature header (X-Hub-Signature-256)."""
    if not signature_header or not signature_header.startswith("sha256="):
        return False
    expected_hex = signature_header[7:].strip()
    raw_secret = secret.get_secret_value() if isinstance(secret, SecretStr) else str(secret)
    computed_hex = hmac.new(
        raw_secret.encode("utf-8"),
        payload_bytes,
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(computed_hex, expected_hex)


class GitHubConnector:
    """A connector for syncing Markdown documents from a GitHub repository."""

    source: str = "github"

    def __init__(
        self,
        repo: str,
        *,
        token: SecretStr | str | None = None,
        branch: str = "main",
        client: httpx.AsyncClient | None = None,
        project_id: str = "CyberOS",
        path_prefix: str = "",
    ) -> None:
        self.repo = repo.strip("/")
        self._token = token.get_secret_value() if isinstance(token, SecretStr) else (token or "")
        self.branch = branch
        self._client = client
        self.project_id = project_id
        self.path_prefix = path_prefix.strip("/")
        self._docs_cache: dict[str, NormalizedDoc] = {}
        self._cursor: str | None = None
        self._headers: dict[str, str] = {
            "Accept": "application/vnd.github.v3+json",
            "User-Agent": "CyberOS-AI-Core",
        }
        if self._token:
            self._headers["Authorization"] = f"Bearer {self._token}"

    def _get_client(self) -> httpx.AsyncClient:
        if self._client is not None:
            return self._client
        return httpx.AsyncClient(timeout=20.0)

    async def full_sync(self, cursor: str | None) -> SyncBatch:
        """Fetch all markdown files in repo. Honors cursor/ETag for 304 Not Modified short-circuit."""
        client = self._get_client()
        should_close = self._client is None
        try:
            tree_url = f"https://api.github.com/repos/{self.repo}/git/trees/{self.branch}?recursive=1"
            headers = dict(self._headers)
            if cursor:
                headers["If-None-Match"] = cursor

            res = await client.get(tree_url, headers=headers)
            if res.status_code == 304:
                return SyncBatch(docs=list(self._docs_cache.values()), cursor=cursor or "")

            res.raise_for_status()
            etag = res.headers.get("ETag") or res.headers.get("etag") or hashlib.sha256(res.content).hexdigest()[:16]
            data = res.json()
            tree = data.get("tree", [])

            entries = [
                t
                for t in tree
                if t.get("type") == "blob"
                and str(t.get("path", "")).endswith(".md")
                and (not self.path_prefix or str(t.get("path", "")).startswith(self.path_prefix))
            ]

            docs: list[NormalizedDoc] = []
            for entry in entries:
                path = entry["path"]
                content_url = f"https://api.github.com/repos/{self.repo}/contents/{path}?ref={self.branch}"
                content_res = await client.get(
                    content_url,
                    headers={**self._headers, "Accept": "application/vnd.github.v3.raw"},
                )
                content_res.raise_for_status()
                text = content_res.text
                doc = self._to_normalized_doc(path, text)
                docs.append(doc)
                self._docs_cache[path] = doc

            self._cursor = etag
            return SyncBatch(docs=docs, cursor=etag)
        finally:
            if should_close:
                await client.aclose()

    def _to_normalized_doc(self, path: str, text: str) -> NormalizedDoc:
        meta, body = parse_frontmatter(text)
        doc_id = github_doc_id(self.repo, path)
        title = str(meta.get("title") or PurePosixPath(path).stem)
        url = f"https://github.com/{self.repo}/blob/{self.branch}/{path}"
        return NormalizedDoc(
            doc_id=doc_id,
            source=self.source,
            kind="markdown",
            title=title,
            body=body,
            content=text,
            acl=(f"github_repo:{self.repo}",),
            project_id=self.project_id,
            status=str(meta.get("status") or "APPROVED"),
            revision=source_revision(doc_id, text, meta),
            url=url,
        )

    async def handle_event(self, event: dict[str, Any]) -> list[str]:
        """Map a GitHub push or change event into affected doc_ids."""
        touched_paths: set[str] = set()

        # Handle standard push webhook commits
        commits = event.get("commits") or []
        for commit in commits:
            for p in commit.get("added", []):
                touched_paths.add(p)
            for p in commit.get("modified", []):
                touched_paths.add(p)
            for p in commit.get("removed", []):
                touched_paths.add(p)

        head_commit = event.get("head_commit")
        if head_commit:
            for p in head_commit.get("added", []):
                touched_paths.add(p)
            for p in head_commit.get("modified", []):
                touched_paths.add(p)
            for p in head_commit.get("removed", []):
                touched_paths.add(p)

        # Handle simple paths list event if provided
        for p in event.get("paths", []):
            touched_paths.add(p)

        filtered = [
            p for p in touched_paths if p.endswith(".md") and (not self.path_prefix or p.startswith(self.path_prefix))
        ]
        return [github_doc_id(self.repo, p) for p in filtered]

    async def resolve_acl(self, doc_id: str) -> tuple[str, ...]:
        """Resolve access principal for a document id belonging to this repo."""
        # If the document is known or follows this connector's repo id schema
        repo_prefix = github_doc_id(self.repo, "")
        if doc_id.startswith(repo_prefix) or any(d.doc_id == doc_id for d in self._docs_cache.values()):
            return (f"github_repo:{self.repo}",)
        return ()

    async def list_ids(self) -> set[str]:
        """List all current document IDs for this repository."""
        if self._docs_cache:
            return {d.doc_id for d in self._docs_cache.values()}

        client = self._get_client()
        should_close = self._client is None
        try:
            tree_url = f"https://api.github.com/repos/{self.repo}/git/trees/{self.branch}?recursive=1"
            res = await client.get(tree_url, headers=self._headers)
            if res.status_code == 200:
                tree = res.json().get("tree", [])
                return {
                    github_doc_id(self.repo, t["path"])
                    for t in tree
                    if t.get("type") == "blob"
                    and str(t.get("path", "")).endswith(".md")
                    and (not self.path_prefix or str(t.get("path", "")).startswith(self.path_prefix))
                }
            return set()
        except Exception:
            return set()
        finally:
            if should_close:
                await client.aclose()

    async def sync_identities(self) -> list[tuple[str, str]]:
        """Sync collaborator memberships for this repository: (github_repo:repo, github_user:login)."""
        client = self._get_client()
        should_close = self._client is None
        try:
            url = f"https://api.github.com/repos/{self.repo}/collaborators"
            res = await client.get(url, headers=self._headers)
            if res.status_code == 200:
                members = res.json()
                if isinstance(members, list):
                    return [(f"github_repo:{self.repo}", f"github_user:{m['login']}") for m in members if "login" in m]
            return []
        except Exception:
            return []
        finally:
            if should_close:
                await client.aclose()
