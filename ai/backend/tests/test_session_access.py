"""A chat session after its reader lost access to a source (PoC-B, #297): the turns that read that source, and a
summary built on them, no longer reach the model nor the chat window."""

import fakeredis
import pytest
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, ToolMessage, messages_to_dict

from cyberos_ai.services.session_memory import (
    HIDDEN_TURN,
    SUMMARY_NAME,
    SessionMemoryManager,
    TranscriptEntry,
    turn_sources,
)
from cyberos_ai.tools.sdd_knowledge import sources_in

USER = "u1"
CANARY = "7f3a9c2e51d4"


class FakeSummarizer:
    async def summarize(self, previous, messages):
        return "tóm tắt: " + " | ".join(str(m.content)[:40] for m in messages)


def only(*ids):
    async def visible(wanted):
        return set(wanted) & set(ids)

    return visible


def restricted_turn():
    return [
        HumanMessage("Repo B làm gì?"),
        AIMessage("", tool_calls=[{"id": "c1", "name": "get_full_spec_content", "args": {"spec_id": "GH-repo-b-1"}}]),
        ToolMessage(f"GH-repo-b-1 — Bí mật CANARY-{CANARY}\n\nNội dung CANARY-{CANARY}", tool_call_id="c1"),
        AIMessage(f"Repo B chứa CANARY-{CANARY}.\n\nNguồn: [Bí mật CANARY-{CANARY}](GH-repo-b-1)"),
    ]


def public_turn():
    return [HumanMessage("Đặt hàng thế nào?"), AIMessage("Theo quy trình [Đặt hàng](SPC-1).")]


@pytest.fixture
def memory():
    return SessionMemoryManager(fakeredis.FakeAsyncRedis(), summarizer=FakeSummarizer(), threshold_tokens=100_000)


def text_of(messages) -> str:
    return "\n".join(str(m.content) for m in messages)


def test_turn_sources_reads_tools_catalog_and_citations():
    catalog = ToolMessage("Danh mục tài liệu SDD (2).\n- SPC-1: Đặt hàng\n- GH-repo-b-1: Bí mật", tool_call_id="c")
    assert turn_sources([HumanMessage("q"), catalog]) == ["GH-repo-b-1", "SPC-1"]
    assert turn_sources(restricted_turn()) == ["GH-repo-b-1"]
    assert turn_sources(public_turn()) == ["SPC-1"]


def test_fts_results_named_in_sources():
    out = "Kết quả tra cứu SDD cho: x\n\n[1] (GH-repo-b-1 «Bí mật», fts, 0.42) # 1\nnội dung"
    assert sources_in(out) == {"GH-repo-b-1": "Bí mật"}


async def test_turns_are_tagged_with_their_sources(memory):
    await memory.add_messages(USER, "s", [*restricted_turn(), *public_turn()])
    history = await memory.get_history(USER, "s")
    assert history[0].additional_kwargs["cyberos_sources"] == ["GH-repo-b-1"]
    assert history[4].additional_kwargs["cyberos_sources"] == ["SPC-1"]


async def test_turn_hidden_from_the_model_after_revocation(memory):
    await memory.add_messages(USER, "s", [*restricted_turn(), *public_turn()])

    before = await memory.context_for_model(USER, "s", visible=only("SPC-1", "GH-repo-b-1"))
    after = await memory.context_for_model(USER, "s", visible=only("SPC-1"))

    assert CANARY in text_of(before)
    assert CANARY not in text_of(after) and [m.content for m in after] == [m.content for m in public_turn()]


async def test_context_needs_a_visibility_check(memory):
    with pytest.raises(TypeError):
        await memory.context_for_model(USER, "s")


async def test_legacy_turn_without_tag_parsed(memory):
    await memory._redis.set(memory.key(USER, "s"), __import__("json").dumps(messages_to_dict(restricted_turn())))
    assert await memory.context_for_model(USER, "s", visible=only("SPC-1")) == []


async def test_summary_dropped_when_source_revoked():
    memory = SessionMemoryManager(
        fakeredis.FakeAsyncRedis(),
        summarizer=FakeSummarizer(),
        threshold_tokens=60,
        keep_last=2,
        max_context_tokens=4000,
    )
    await memory.add_messages(USER, "s", [*restricted_turn(), *public_turn()])
    await memory.wait_idle()
    [summary, *_] = await memory.get_history(USER, "s")
    assert summary.name == SUMMARY_NAME and summary.additional_kwargs["cyberos_sources"] == ["GH-repo-b-1"]

    after = await memory.context_for_model(USER, "s", visible=only("SPC-1"))

    assert not any(isinstance(m, SystemMessage) for m in after) and CANARY not in text_of(after)


async def test_history_view_hides_revoked_turn(memory):
    await memory.add_messages(USER, "s", [*restricted_turn(), *public_turn()])
    view = await memory.visible_history(USER, "s", visible=only("SPC-1"))
    assert [m.content for m in view[:2]] == [HIDDEN_TURN, HIDDEN_TURN]
    assert CANARY not in text_of(view)


async def test_transcript_hides_revoked_answer(memory):
    await memory.add_to_transcript(
        USER,
        "s",
        [
            TranscriptEntry("user", "Repo B làm gì?"),
            TranscriptEntry("assistant", f"CANARY-{CANARY}", sources=["GH-repo-b-1"]),
            TranscriptEntry("user", "Đặt hàng?"),
            TranscriptEntry("assistant", "[Đặt hàng](SPC-1)"),  # written before PoC-B: no sources, read from it
        ],
    )
    shown = await memory.visible_transcript(USER, "s", visible=only("SPC-1"))
    assert [e.content for e in shown] == [HIDDEN_TURN, HIDDEN_TURN, "Đặt hàng?", "[Đặt hàng](SPC-1)"]
