"""Redis Streams event worker & queue management (PoC-B, #297; plan.md §6).

Uses Redis Streams consumer groups (XADD, XREADGROUP, XAUTOCLAIM, XACK) to guarantee at-least-once event delivery
without data loss when worker processes crash or restart (PoC-B T4 criterion).
"""

from __future__ import annotations

import json
import logging
from collections.abc import Awaitable, Callable
from typing import Any

from redis.exceptions import ResponseError

from cyberos_ai.connectors.base import Connector

log = logging.getLogger(__name__)

DEFAULT_STREAM_KEY = "cyberos:events:stream"
DEFAULT_GROUP_NAME = "cyberos:event_workers"


class EventStreamManager:
    """Manages Redis Streams for inbound connector events and worker consumer groups."""

    def __init__(
        self,
        redis: Any,
        *,
        connectors: dict[str, Connector] | None = None,
        stream_key: str = DEFAULT_STREAM_KEY,
        group_name: str = DEFAULT_GROUP_NAME,
        on_doc_ids: Callable[[str, list[str]], Awaitable[None]] | None = None,
    ) -> None:
        self._redis = redis
        self._connectors = connectors or {}
        self._stream_key = stream_key
        self._group_name = group_name
        self._on_doc_ids = on_doc_ids

    def register_connector(self, connector: Connector) -> None:
        self._connectors[connector.source] = connector

    async def ensure_group(self) -> None:
        """Create stream consumer group idempotently (BUSYGROUP is safely ignored)."""
        try:
            await self._redis.xgroup_create(
                self._stream_key,
                self._group_name,
                id="0",
                mkstream=True,
            )
        except ResponseError as exc:
            msg = str(exc).upper()
            if "BUSYGROUP" not in msg and "ALREADY EXISTS" not in msg:
                raise

    async def publish_event(
        self,
        source: str,
        payload: dict[str, Any],
        *,
        delivery_id: str | None = None,
    ) -> str:
        """Push an inbound event to the Redis Stream via XADD."""
        fields = {
            "source": source,
            "payload": json.dumps(payload, ensure_ascii=False),
            "delivery_id": delivery_id or "",
        }
        raw_id = await self._redis.xadd(self._stream_key, fields)
        return raw_id if isinstance(raw_id, str) else raw_id.decode("utf-8")

    async def process_events(
        self,
        consumer_name: str,
        *,
        batch_size: int = 10,
        block_ms: int | None = None,
    ) -> list[tuple[str, list[str]]]:
        """Read and process new unconsumed events (XREADGROUP id='>').

        Acknowledges (XACK) only after successful processing. Unacknowledged events
        remain in the Pending Entries List (PEL) for retry or autoclaim.
        """
        await self.ensure_group()
        kwargs: dict[str, Any] = {"count": batch_size}
        if block_ms is not None:
            kwargs["block"] = block_ms

        entries = await self._redis.xreadgroup(
            self._group_name,
            consumer_name,
            {self._stream_key: ">"},
            **kwargs,
        )
        return await self._process_stream_entries(entries)

    async def autoclaim_abandoned(
        self,
        consumer_name: str,
        *,
        min_idle_time_ms: int = 60_000,
        count: int = 10,
    ) -> list[tuple[str, list[str]]]:
        """Claim and reprocess pending messages whose worker died/stuck (XAUTOCLAIM / XCLAIM).

        Satisfies PoC-B criterion T4 (worker failure recovery).
        """
        await self.ensure_group()
        try:
            claim_res = await self._redis.xautoclaim(
                self._stream_key,
                self._group_name,
                consumer_name,
                min_idle_time=min_idle_time_ms,
                start_id="0-0",
                count=count,
            )
            # xautoclaim returns (next_start_id, messages) or (next_start_id, messages, deleted_ids)
            messages = claim_res[1] if isinstance(claim_res, (list, tuple)) and len(claim_res) >= 2 else []
            return await self._process_messages(messages)
        except (ResponseError, AttributeError):
            # Fallback for Redis/Fakeredis versions where xautoclaim is unsupported: use xpending + xclaim
            return await self._fallback_claim_pending(consumer_name, min_idle_time_ms, count)

    async def _fallback_claim_pending(
        self,
        consumer_name: str,
        min_idle_time_ms: int,
        count: int,
    ) -> list[tuple[str, list[str]]]:
        try:
            pending = await self._redis.xpending_range(
                self._stream_key,
                self._group_name,
                min="-",
                max="+",
                count=count,
            )
            if not pending:
                return []
            ids_to_claim = [
                p["message_id"] for p in pending if p.get("time_since_delivered", p.get("idle", 0)) >= min_idle_time_ms
            ]
            if not ids_to_claim:
                return []
            claimed = await self._redis.xclaim(
                self._stream_key,
                self._group_name,
                consumer_name,
                min_idle_time=min_idle_time_ms,
                message_ids=ids_to_claim,
            )
            return await self._process_messages(claimed)
        except Exception as exc:
            log.warning("[EventStream] Fallback claim failed: %s", exc)
            return []

    async def _process_stream_entries(self, entries: list[Any]) -> list[tuple[str, list[str]]]:
        results: list[tuple[str, list[str]]] = []
        if not entries:
            return results
        for item in entries:
            # xreadgroup returns [[stream_key, messages]]
            if isinstance(item, (list, tuple)) and len(item) == 2:
                stream_messages = item[1]
                results.extend(await self._process_messages(stream_messages))
        return results

    async def _process_messages(self, messages: list[Any]) -> list[tuple[str, list[str]]]:
        processed: list[tuple[str, list[str]]] = []
        for msg in messages:
            if not isinstance(msg, (list, tuple)) or len(msg) != 2:
                continue
            raw_msg_id, raw_fields = msg
            msg_id = raw_msg_id if isinstance(raw_msg_id, str) else raw_msg_id.decode("utf-8")
            fields = {
                (k if isinstance(k, str) else k.decode("utf-8")): (v if isinstance(v, str) else v.decode("utf-8"))
                for k, v in raw_fields.items()
            }
            source = fields.get("source", "")
            raw_payload = fields.get("payload", "{}")
            try:
                payload = json.loads(raw_payload)
            except Exception:
                payload = {}

            connector = self._connectors.get(source)
            doc_ids: list[str] = []
            if connector is not None:
                try:
                    doc_ids = await connector.handle_event(payload)
                except Exception as exc:
                    log.error("[EventStream] Error in connector.handle_event for %s: %s", msg_id, exc)
                    # Don't ack on connector error: leave in PEL for retry
                    continue

            if self._on_doc_ids is not None and doc_ids:
                try:
                    await self._on_doc_ids(source, doc_ids)
                except Exception as exc:
                    log.error("[EventStream] Error in on_doc_ids callback for %s: %s", msg_id, exc)
                    continue

            # Acknowledge processed message
            await self._redis.xack(self._stream_key, self._group_name, msg_id)
            processed.append((msg_id, doc_ids))
        return processed
