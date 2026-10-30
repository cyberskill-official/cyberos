"""Tests for Redis Streams event stream manager and worker crash recovery (PoC-B, #297; T4, T9)."""

import ast
from pathlib import Path
from typing import Any
from unittest.mock import AsyncMock

import fakeredis

from cyberos_ai.connectors.event_stream import EventStreamManager


class MockConnector:
    """Minimal mock connector implementing the handle_event interface."""

    def __init__(self, source: str = "github", return_ids: list[str] | None = None) -> None:
        self.source = source
        self.return_ids = return_ids or ["GH-test-doc-1.md"]
        self.calls: list[dict[str, Any]] = []

    async def handle_event(self, event: dict[str, Any]) -> list[str]:
        self.calls.append(event)
        return list(self.return_ids)


class FailingConnector:
    """Mock connector that simulates a transient failure during event handling."""

    def __init__(self, source: str = "github") -> None:
        self.source = source

    async def handle_event(self, event: dict[str, Any]) -> list[str]:
        raise RuntimeError("Simulated connector webhook processing failure")


async def test_ensure_group_idempotent():
    fake_redis = fakeredis.FakeAsyncRedis()
    manager = EventStreamManager(fake_redis)

    # First call creates group
    await manager.ensure_group()
    # Second call should handle BUSYGROUP cleanly without error
    await manager.ensure_group()


async def test_publish_and_process_events_acks_messages():
    fake_redis = fakeredis.FakeAsyncRedis()
    connector = MockConnector("github", return_ids=["GH-spec-1.md", "GH-spec-2.md"])
    manager = EventStreamManager(
        fake_redis,
        connectors={"github": connector},  # type: ignore[dict-item]
    )

    msg_id = await manager.publish_event(
        "github",
        {"commits": [{"modified": ["docs/spec-1.md"]}]},
        delivery_id="deliv-101",
    )
    assert msg_id

    # Process events with worker-1
    processed = await manager.process_events("worker-1")

    assert len(processed) == 1
    processed_id, doc_ids = processed[0]
    assert processed_id == msg_id
    assert doc_ids == ["GH-spec-1.md", "GH-spec-2.md"]

    # Verify connector was invoked
    assert len(connector.calls) == 1

    # Verify message was acknowledged (PEL is empty)
    pending = await fake_redis.xpending_range(
        manager._stream_key,
        manager._group_name,
        min="-",
        max="+",
        count=10,
    )
    assert len(pending) == 0


async def test_worker_failure_leaves_message_pending_and_autoclaim_recovers():
    """Verify PoC-B criterion T4: Worker crash recovery via XAUTOCLAIM."""
    fake_redis = fakeredis.FakeAsyncRedis()
    connector = MockConnector("github", return_ids=["GH-recovered.md"])
    manager = EventStreamManager(
        fake_redis,
        connectors={"github": connector},  # type: ignore[dict-item]
    )
    await manager.ensure_group()

    # Publish an event
    msg_id = await manager.publish_event("github", {"action": "push"})

    # Simulate worker-crashed reading the event from the group, then dying before XACK
    read_entries = await fake_redis.xreadgroup(
        manager._group_name,
        "worker-crashed",
        {manager._stream_key: ">"},
        count=1,
    )
    assert len(read_entries) == 1

    # Verify message is currently in the Pending Entries List (PEL) belonging to worker-crashed
    pending_before = await fake_redis.xpending_range(
        manager._stream_key,
        manager._group_name,
        min="-",
        max="+",
        count=10,
    )
    assert len(pending_before) == 1
    assert pending_before[0]["consumer"] == b"worker-crashed"

    # Worker-2 comes online and autoclaims abandoned pending messages (min_idle_time_ms=0)
    recovered = await manager.autoclaim_abandoned("worker-2", min_idle_time_ms=0)

    assert len(recovered) == 1
    rec_id, rec_docs = recovered[0]
    assert rec_id == msg_id
    assert rec_docs == ["GH-recovered.md"]

    # Verify that worker-2 acknowledged the message and PEL is now clear
    pending_after = await fake_redis.xpending_range(
        manager._stream_key,
        manager._group_name,
        min="-",
        max="+",
        count=10,
    )
    assert len(pending_after) == 0


async def test_connector_error_does_not_ack_message():
    """If connector fails, message must not be XACKed, preserving it in PEL."""
    fake_redis = fakeredis.FakeAsyncRedis()
    failing_connector = FailingConnector("github")
    manager = EventStreamManager(
        fake_redis,
        connectors={"github": failing_connector},  # type: ignore[dict-item]
    )

    msg_id = await manager.publish_event("github", {"bad": "event"})
    processed = await manager.process_events("worker-1")

    assert len(processed) == 0

    # Message must remain pending in PEL for future retry/inspection
    pending = await fake_redis.xpending_range(
        manager._stream_key,
        manager._group_name,
        min="-",
        max="+",
        count=10,
    )
    assert len(pending) == 1
    assert pending[0]["message_id"] == msg_id.encode("utf-8")


async def test_on_doc_ids_callback_invoked():
    fake_redis = fakeredis.FakeAsyncRedis()
    connector = MockConnector("github", return_ids=["GH-spec-abc.md"])
    callback_mock = AsyncMock()

    manager = EventStreamManager(
        fake_redis,
        connectors={"github": connector},  # type: ignore[dict-item]
        on_doc_ids=callback_mock,
    )

    await manager.publish_event("github", {"data": 123})
    processed = await manager.process_events("worker-1")

    assert len(processed) == 1
    callback_mock.assert_awaited_once_with("github", ["GH-spec-abc.md"])


def test_event_stream_does_not_import_pipeline_internals():
    """T9 invariant: Event stream worker must not import pipeline internals."""
    target = Path(__file__).resolve().parent.parent / "cyberos_ai" / "connectors" / "event_stream.py"
    tree = ast.parse(target.read_text(encoding="utf-8"))

    forbidden_roots = {
        "cyberos_ai.ingestion",
        "cyberos_ai.memory_ports",
        "cyberos_ai.postgres",
        "cyberos_ai.retrieval",
        "cyberos_ai.access",
    }

    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                for forbidden in forbidden_roots:
                    assert not alias.name.startswith(forbidden), f"Forbidden import: {alias.name}"
        elif isinstance(node, ast.ImportFrom) and node.module:
            for forbidden in forbidden_roots:
                assert not node.module.startswith(forbidden), f"Forbidden import from: {node.module}"
