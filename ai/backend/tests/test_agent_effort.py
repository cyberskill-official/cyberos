import fakeredis
import pytest
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from pydantic import BaseModel

from cyberos_ai.services.agent import READER_NODE, THOROUGH, ChatAgent
from cyberos_ai.services.session_memory import SessionMemoryManager
from cyberos_ai.tools.base import ToolContext
from cyberos_ai.tools.registry import ToolRegistry
from tests.test_agent import FakeSpecTool, ScriptedModel, call
from tests.test_agent_stream import StreamingModel


class NoArgs(BaseModel):
    pass


class FakeCatalog(FakeSpecTool):
    name: str = "list_sdd_specs"
    description: str = "Liệt kê mã, tên và người viết của mọi tài liệu Spec trong kho, không kèm nội dung."
    args_schema: type[BaseModel] = NoArgs

    async def run(self, args, ctx):
        return "Danh mục tài liệu SDD (3).\n- SPC-1: Luồng đăng nhập\n- SPC-2: Luồng thanh toán\n- SPC-4: Hồ sơ"


class FakeSelector:
    def __init__(self, ids):
        self.ids, self.asked = ids, []

    async def select(self, question, catalog, limit):
        self.asked.append((question, catalog, limit))
        return self.ids[:limit]


def agent_with(script, ceiling=20, selector=None, model_class=ScriptedModel, thorough_model=None):
    model, tool = model_class(script=script), FakeSpecTool()
    memory = SessionMemoryManager(fakeredis.FakeAsyncRedis(), summarizer=None, threshold_tokens=100_000)
    agent = ChatAgent(
        model=model,
        tools=ToolRegistry([tool, FakeCatalog()]),
        memory=memory,
        persona="p",
        max_tool_calls=ceiling,
        selector=selector,
        thorough_model=thorough_model,
    )
    return agent, model, tool


def endless_tool_calls():
    return [AIMessage("", tool_calls=[call(f"SPC-{i}", f"c{i}")]) for i in range(40)]


@pytest.mark.parametrize(("effort", "budget"), [("low", 5), ("medium", 10), ("high", 20)])
async def test_each_effort_has_its_tool_budget(effort, budget):
    agent, _, tool = agent_with(endless_tool_calls())

    answer = await agent.ask("u", "s", "Kịch bản nhiều bước", ToolContext(None, None), effort=effort)

    assert len(tool.calls) == budget
    assert f"sau {budget} lần tra cứu" in answer.content


async def test_the_server_ceiling_caps_every_effort():
    agent, _, tool = agent_with(endless_tool_calls(), ceiling=3)

    await agent.ask("u", "s", "Kịch bản nhiều bước", ToolContext(None, None), effort="high")

    assert len(tool.calls) == 3


async def test_the_stop_message_suggests_a_more_thorough_effort_until_the_highest():
    low, _, _ = agent_with(endless_tool_calls())
    high, _, _ = agent_with(endless_tool_calls())

    assert "Rất kỹ" in (await low.ask("u", "s", "q", ToolContext(None, None), effort="low")).content
    assert "Rất kỹ" not in (await high.ask("u", "s", "q", ToolContext(None, None), effort="high")).content


@pytest.mark.parametrize(("effort", "told"), [("low", False), ("medium", True), ("high", True)])
async def test_thorough_efforts_tell_the_agent_the_specs_were_read_whole(effort, told):
    agent, model, _ = agent_with([AIMessage("Chào bạn!")], selector=FakeSelector(["SPC-1"]))

    await agent.ask("u", "s", "Kịch bản nhiều bước", ToolContext(None, None), effort=effort)

    prompt = model.seen[0]
    notes = [i for i, m in enumerate(prompt) if isinstance(m, SystemMessage) and m.content == THOROUGH]
    assert bool(notes) is told
    if told:  # right before the question, where the model heeds it
        assert isinstance(prompt[notes[0] + 1], HumanMessage)


async def test_the_note_is_not_kept_in_the_session():
    agent, _, _ = agent_with([AIMessage("Chào bạn!")], selector=FakeSelector(["SPC-1"]))

    await agent.ask("u", "s", "q", ToolContext(None, None), effort="high")

    saved = await agent._memory.get_history("u", "s")
    assert not any(m.content == THOROUGH for m in saved)


async def test_a_thorough_effort_reads_the_specs_the_selector_picks_before_the_agent_thinks():
    selector = FakeSelector(["SPC-2", "SPC-9", "SPC-1"])  # SPC-9 is not in the catalog
    agent, model, tool = agent_with([AIMessage("Đáp án [Luồng thanh toán](SPC-2).")], selector=selector)

    answer = await agent.ask("u", "s", "Kịch bản thanh toán", ToolContext(None, None), effort="medium")

    assert tool.calls == ["SPC-2", "SPC-1"]
    assert selector.asked[0][0] == "Kịch bản thanh toán" and "SPC-4: Hồ sơ" in selector.asked[0][1]
    seen = [m.content for m in model.seen[0] if m.type == "tool"]
    assert [text.split("\n\n")[-1] for text in seen[1:]] == ["nội dung của SPC-2", "nội dung của SPC-1"]
    assert answer.content.startswith("Đáp án")


@pytest.mark.parametrize(("effort", "reads"), [("medium", 4), ("high", 8)])
async def test_each_thorough_effort_reads_at_most_its_share(effort, reads):
    selector = FakeSelector([f"SPC-{i}" for i in range(1, 20)])
    agent, _, _ = agent_with([AIMessage("ok")], selector=selector)

    await agent.ask("u", "s", "q", ToolContext(None, None), effort=effort)

    assert selector.asked[0][2] == reads


async def test_the_quick_effort_reads_nothing_up_front():
    selector = FakeSelector(["SPC-1"])
    agent, _, tool = agent_with([AIMessage("Chào bạn!")], selector=selector)

    await agent.ask("u", "s", "Chào", ToolContext(None, None), effort="low")

    assert selector.asked == [] and tool.calls == []


async def test_the_reads_count_against_the_tool_budget():
    selector = FakeSelector(["SPC-1", "SPC-2", "SPC-4"])
    agent, _, tool = agent_with(endless_tool_calls(), selector=selector)

    await agent.ask("u", "s", "q", ToolContext(None, None), effort="medium")

    assert len(tool.calls) == 10 - 1  # the catalog is one of the ten calls


async def test_the_stream_says_it_is_choosing_specs_then_reading_them():
    selector = FakeSelector(["SPC-1"])
    agent, _, _ = agent_with([AIMessage("Đáp án.")], selector=selector, model_class=StreamingModel)

    events = [e async for e in agent.stream("u", "s", "Kịch bản", ToolContext(None, None), effort="high")]

    statuses = [e["message"] for e in events if e["type"] == "status"]
    # think, the catalog tool, choose, the read tool (fake tools keep the default ⚙️ status), synthesize
    assert [s.split()[0] for s in statuses] == ["🤔", "⚙️", "🧭", "⚙️", "🧠"]
    assert events[-1] == {"type": "done"}


def test_the_reader_is_a_node_of_the_graph():
    agent, _, _ = agent_with([], selector=FakeSelector([]))
    from cyberos_ai.tools.base import ToolContext as Ctx

    assert READER_NODE in agent.graph(Ctx(None, None), "high").get_graph().draw_mermaid()


@pytest.mark.parametrize(("effort", "thorough_answers"), [("low", False), ("medium", False), ("high", True)])
async def test_only_the_most_thorough_effort_answers_with_the_thorough_model(effort, thorough_answers):
    thorough = ScriptedModel(script=[AIMessage("Suy luận kỹ.")])
    agent, quick, _ = agent_with([AIMessage("Trả lời nhanh.")], thorough_model=thorough)

    answer = await agent.ask("u", "s", "q", ToolContext(None, None), effort=effort)

    assert answer.content == ("Suy luận kỹ." if thorough_answers else "Trả lời nhanh.")
    assert bool(thorough.seen) is thorough_answers and bool(quick.seen) is not thorough_answers


async def test_without_a_thorough_model_the_most_thorough_effort_uses_the_quick_one():
    agent, quick, _ = agent_with([AIMessage("Trả lời nhanh.")])

    assert (await agent.ask("u", "s", "q", ToolContext(None, None), effort="high")).content == "Trả lời nhanh."


async def test_the_stream_says_the_thorough_model_may_take_minutes():
    thorough = StreamingModel(script=[AIMessage("Đáp án.")])
    agent, _, _ = agent_with([], selector=FakeSelector(["SPC-1"]), model_class=StreamingModel, thorough_model=thorough)

    events = [e async for e in agent.stream("u", "s", "Kịch bản", ToolContext(None, None), effort="high")]

    assert any("vài phút" in e["message"] for e in events if e["type"] == "status")


async def test_thorough_efforts_hide_earlier_answers_so_they_are_derived_again_not_copied():
    earlier = [
        HumanMessage("Lần 6 trả gì?"),
        AIMessage("Lần 6 trả 200 OK [Luồng đăng nhập](SPC-1)."),
    ]
    agent, model, _ = agent_with(
        [AIMessage("Lần 6 vẫn 423 [Luồng đăng nhập](SPC-1).")], selector=FakeSelector(["SPC-1"])
    )
    await agent._memory.add_messages("u", "s", earlier)

    await agent.ask("u", "s", "Lần 6 trả gì?", ToolContext(None, None), effort="high")

    sent = [str(m.content) for m in model.seen[0] if isinstance(m, AIMessage)]
    assert not any("200 OK" in c for c in sent)
    assert any("đã ẩn" in c and "SPC-1" in c for c in sent)
    assert any(m.type == "tool" for m in model.seen[0])  # this turn's reads are untouched


async def test_the_quick_effort_keeps_earlier_answers_for_follow_ups():
    agent, model, _ = agent_with([AIMessage("Ý 2 là…")])
    await agent._memory.add_messages("u", "s", [HumanMessage("Liệt kê"), AIMessage("1. A\n2. B [X](SPC-1)")])

    await agent.ask("u", "s", "Giải thích ý 2", ToolContext(None, None), effort="low")

    assert any(isinstance(m, AIMessage) and "2. B" in str(m.content) for m in model.seen[0])
