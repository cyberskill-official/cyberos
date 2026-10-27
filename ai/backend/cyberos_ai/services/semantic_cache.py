"""Semantic and Exact Query Cache on Redis (Phase 2, #297).

Provides sub-20ms instant responses for repeated single-turn queries.
- L1 Exact query matching with SHA-256 hash.
- Served only to readers with the same principals (PoC-B): the key carries Access.cache_tag(), so an answer built
  from a document one reader may read is never served to another, nor to the same reader once a membership is gone.
- O(1) Versioned Cache Invalidation:
  Key format: `kb:cache:{project_id}:{version}:{access_tag}:{query_hash}`
  When documents/proposals change, `bump_version(project_id)` increments
  `kb:cache_version:{project_id}`, instantly invalidating all entries for that project.
- Multi-turn safety: Lookups ONLY occur on single-turn queries (empty history).
- Fails closed (PoC-B): an unreadable version is a miss; a failed bump raises, so the write that made the cache stale
  reports it instead of leaving answers built before it in service. An answer is stored under the version read when
  its request started, so one built before an ACL change is never stored under the version after it.
"""

import hashlib
import json
import logging
import re
import time
from typing import Any

from redis.asyncio import Redis

from cyberos_ai.core.access import Access

log = logging.getLogger(__name__)

DEFAULT_TTL_SECONDS = 7 * 24 * 3600  # 7 days


def normalize_query(query: str) -> str:
    """Normalize query by stripping whitespace, lowercase, and removing redundant spaces."""
    cleaned = re.sub(r"\s+", " ", query.strip().lower())
    return cleaned


def query_hash(normalized_query: str) -> str:
    """Generate SHA-256 digest of normalized query."""
    return hashlib.sha256(normalized_query.encode("utf-8")).hexdigest()


class SemanticCache:
    def __init__(self, redis: Redis, default_ttl: int = DEFAULT_TTL_SECONDS) -> None:
        self._redis = redis
        self._default_ttl = default_ttl

    async def get_version(self, project_id: str) -> str:
        """The project's current epoch ('0' before any bump); raises when Redis cannot say."""
        val = await self._redis.get(f"kb:cache_version:{project_id}")
        if val is None:
            return "0"
        return val.decode("utf-8") if isinstance(val, bytes) else str(val)

    async def bump_version(self, project_id: str) -> int:
        """Increment project cache version, atomically invalidating all project cache keys in O(1); raises when
        Redis fails, so the change that called it is not reported done while stale answers stay in service."""
        ver = await self._redis.incr(f"kb:cache_version:{project_id}")
        log.info("[SemanticCache] Bumped cache version for project %s to %s", project_id, ver)
        return int(ver)

    def _cache_key(self, project_id: str, version: str, access: Access, q_hash: str) -> str:
        return f"kb:cache:{project_id}:{version}:{access.cache_tag()}:{q_hash}"

    async def get(
        self, query: str, project_id: str = "CyberOS", *, access: Access, version: str | None = None
    ) -> dict[str, Any] | None:
        """Look up cached response for single-turn query. Returns None on cache miss or error."""
        normalized = normalize_query(query)
        if not normalized:
            return None
        q_h = query_hash(normalized)
        try:
            version = version if version is not None else await self.get_version(project_id)
            key = self._cache_key(project_id, version, access, q_h)
            raw = await self._redis.get(key)
            if not raw:
                return None
            data = json.loads(raw)
            log.info("[SemanticCache] HIT for '%s' (project: %s, hash: %s)", normalized[:40], project_id, q_h[:8])
            return data
        except Exception as exc:
            log.warning("[SemanticCache] Read error: %s", exc)
            return None

    async def set(
        self,
        query: str,
        answer: str,
        citations: list[str] | None = None,
        project_id: str = "CyberOS",
        *,
        access: Access,
        version: str,
        ttl_seconds: int | None = None,
    ) -> bool:
        """Store response in cache under `version`: the project's epoch read when the request started."""
        normalized = normalize_query(query)
        if not normalized or not answer:
            return False
        q_h = query_hash(normalized)
        ttl = ttl_seconds if ttl_seconds is not None else self._default_ttl
        try:
            key = self._cache_key(project_id, version, access, q_h)
            payload = json.dumps(
                {
                    "query": query,
                    "normalized": normalized,
                    "answer": answer,
                    "citations": citations or [],
                    "project_id": project_id,
                    "version": version,
                    "cached_at": time.time(),
                },
                ensure_ascii=False,
            )
            await self._redis.set(key, payload, ex=ttl)
            log.info("[SemanticCache] SET for '%s' (project: %s, ttl: %ds)", normalized[:40], project_id, ttl)
            return True
        except Exception as exc:
            log.warning("[SemanticCache] Write error: %s", exc)
            return False
