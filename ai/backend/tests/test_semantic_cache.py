import fakeredis
import pytest
from langchain_core.messages import AIMessage, HumanMessage

from cyberos_ai.core.access import PUBLIC, Access
from cyberos_ai.services.ingestion import IngestReport
from cyberos_ai.services.semantic_cache import (
    SemanticCache,
    normalize_query,
    query_hash,
)
from cyberos_ai.services.session_memory import SessionMemoryManager, TranscriptEntry

U1 = Access.of({PUBLIC, "user:u1", "github_repo:mock/repo-b"})
U2 = Access.of({PUBLIC, "user:u2"})


@pytest.fixture
def fake_redis():
    return fakeredis.FakeAsyncRedis()


@pytest.fixture
def cache(fake_redis):
    return SemanticCache(fake_redis, default_ttl=3600)


def test_normalize_query_and_hash():
    q1 = "  Điều kiện tính lương   tháng 13?  "
    q2 = "điều kiện tính lương tháng 13?"
    q3 = "điều kiện tính lương tháng 13 khác"

    assert normalize_query(q1) == normalize_query(q2)
    assert query_hash(normalize_query(q1)) == query_hash(normalize_query(q2))
    assert query_hash(normalize_query(q1)) != query_hash(normalize_query(q3))


async def test_cache_hit_and_miss(cache):
    query = "Quy định thử việc"
    assert await cache.get(query, project_id="Project-A", access=U1) is None

    stored = await cache.set(
        query=query,
        answer="Thời gian thử việc tối đa 60 ngày theo SPC-1.",
        citations=["SPC-1"],
        project_id="Project-A",
        access=U1,
        version="0",
    )
    assert stored is True

    hit = await cache.get("  quy định   thử việc  ", project_id="Project-A", access=U1)
    assert hit is not None
    assert hit["answer"] == "Thời gian thử việc tối đa 60 ngày theo SPC-1."
    assert hit["citations"] == ["SPC-1"]
    assert hit["project_id"] == "Project-A"


async def test_cache_invalidation_via_version_bump(cache):
    query = "Mã dự án CyberOS"
    await cache.set(query, "Mã dự án là CYBER-01", project_id="Project-B", access=U1, version="0")

    hit = await cache.get(query, project_id="Project-B", access=U1)
    assert hit is not None
    assert hit["answer"] == "Mã dự án là CYBER-01"

    # Bump version
    new_ver = await cache.bump_version("Project-B")
    assert new_ver >= 1

    # Old cache key should be completely invisible now (O(1) invalidation)
    assert await cache.get(query, project_id="Project-B", access=U1) is None


async def test_cache_isolated_between_projects(cache):
    query = "Cấu trúc tổ chức"
    await cache.set(query, "Project-A org structure", project_id="Project-A", access=U1, version="0")
    await cache.set(query, "Project-B org structure", project_id="Project-B", access=U1, version="0")

    hit_a = await cache.get(query, project_id="Project-A", access=U1)
    hit_b = await cache.get(query, project_id="Project-B", access=U1)

    assert hit_a["answer"] == "Project-A org structure"
    assert hit_b["answer"] == "Project-B org structure"

    # Bump Project-A version only
    await cache.bump_version("Project-A")
    assert await cache.get(query, project_id="Project-A", access=U1) is None
    assert (await cache.get(query, project_id="Project-B", access=U1)) is not None


class FailingRedis:
    async def get(self, *args, **kwargs):
        raise ConnectionError("Redis is down")

    async def set(self, *args, **kwargs):
        raise ConnectionError("Redis is down")

    async def incr(self, *args, **kwargs):
        raise ConnectionError("Redis is down")


async def test_cache_misses_on_redis_error():
    broken_cache = SemanticCache(FailingRedis())
    assert await broken_cache.get("test query", access=U1) is None
    assert await broken_cache.set("test query", "answer", access=U1, version="0") is False


async def test_a_failed_bump_is_reported():
    # an ACL change whose cache bump silently failed would keep serving answers built before it
    with pytest.raises(ConnectionError):
        await SemanticCache(FailingRedis()).bump_version("CyberOS")


async def test_an_answer_is_stored_under_the_version_read_before_the_run(cache):
    before = await cache.get_version("CyberOS")
    await cache.bump_version("CyberOS")  # a sync narrowed an ACL while the agent was answering
    await cache.set("dự án B?", "built before the change", project_id="CyberOS", access=U1, version=before)
    assert await cache.get("dự án B?", project_id="CyberOS", access=U1) is None


async def test_multi_turn_history_guardrail_and_memory_persistence(fake_redis):
    cache = SemanticCache(fake_redis)
    memory = SessionMemoryManager(fake_redis, summarizer=None, threshold_tokens=100_000)
    user_id = "user-123"
    session_id = "sess-abc"

    query = "Lương cơ bản là gì?"
    cached_answer = "Lương cơ bản là mức lương cố định ghi trong HĐLĐ."
    await cache.set(query, cached_answer, project_id="CyberOS", access=U1, version="0")

    # Turn 0: history is empty
    history = await memory.get_history(user_id, session_id)
    assert len(history) == 0

    # Simulate Turn 0 hitting cache
    hit = await cache.get(query, project_id="CyberOS", access=U1)
    assert hit is not None

    # Persist turn
    await memory.add_messages(user_id, session_id, [HumanMessage(content=query), AIMessage(content=hit["answer"])])
    await memory.add_to_transcript(
        user_id,
        session_id,
        [TranscriptEntry(role="user", content=query), TranscriptEntry(role="assistant", content=hit["answer"])],
    )

    # Verify history now has 2 messages
    history_after = await memory.get_history(user_id, session_id)
    assert len(history_after) == 2

    # Turn 1 (Follow-up): history has items -> MUST bypass cache
    assert len(history_after) > 0


async def test_cache_miss_for_other_principals(cache):
    await cache.set("dự án B làm gì?", "Repo B: CANARY-7f3a9c2e51d4", project_id="CyberOS", access=U1, version="0")
    assert await cache.get("dự án B làm gì?", project_id="CyberOS", access=U2) is None
    assert (await cache.get("dự án B làm gì?", project_id="CyberOS", access=U1))["answer"].startswith("Repo B")


async def test_cache_miss_after_revocation(cache):
    await cache.set("dự án B làm gì?", "Repo B: CANARY-7f3a9c2e51d4", project_id="CyberOS", access=U1, version="0")
    revoked = Access.of({PUBLIC, "user:u1"})  # u1 left repo B
    assert await cache.get("dự án B làm gì?", project_id="CyberOS", access=revoked) is None


def test_ingest_report_says_when_the_cache_is_stale():
    assert not IngestReport(documents=1, chunks=3).changed
    for field in ("added", "closed", "acl_changed", "deleted"):
        assert IngestReport(documents=1, chunks=3, **{field: 1}).changed
