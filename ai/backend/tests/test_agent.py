import fakeredis
import pytest
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from pydantic import BaseModel, Field

from cyberos_ai.core.prompts import load_prompt
from cyberos_ai.services.agent import AGENT_NODE, MAX_TOOL_CALLS, TOOL_NODE, ChatAgent, build_agent_graph
from cyberos_ai.services.session_memory import SessionMemoryManager
from cyberos_ai.tools.base import BaseAgentTool, ToolContext
from cyberos_ai.tools.registry import ToolRegistry


class SpecArgs(BaseModel):
    spec_id: str = Field(description="Mã spec")


class FakeSpecTool(BaseAgentTool):
    name: str = "get_full_spec_content"
    description: str = "Đọc nguyên văn một spec khi đã biết chắc mã spec, dùng cho phân tích chuyên sâu."
    args_schema: type[BaseModel] = SpecArgs
    calls: list = Field(default_factory=list)

    async def run(self, args, ctx):
        self.calls.append(args.spec_id)
        return f"nội dung của {args.spec_id}"


class ScriptedModel(BaseChatModel):
    """Answers with the scripted messages in turn; records what it saw and how tools were bound."""

    script: list
    seen: list = Field(default_factory=list)
    bound: dict = Field(default_factory=dict)

    @property
    def _llm_type(self) -> str:
        return "scripted"

    def bind_tools(self, tools, **kwargs):
        self.bound.update(kwargs, tools=[t.name for t in tools])
        return self

    def _generate(self, messages, stop=None, run_manager=None, **kwargs):
        self.seen.append(list(messages))
        reply = self.script.pop(0) if self.script else AIMessage("hết kịch bản")
        return ChatResult(generations=[ChatGeneration(message=reply)])


def call(spec_id: str, call_id: str) -> dict:
    return {"id": call_id, "name": "get_full_spec_content", "args": {"spec_id": spec_id}}


def graph_with(script, tool=None):
    tool = tool or FakeSpecTool()
    model = ScriptedModel(script=script)
    graph = build_agent_graph(model, ToolRegistry([tool]), ToolContext(None, None), persona="Bạn là kiến trúc sư.")
    return graph, model, tool


async def visited(graph, messages):
    nodes, final = [], None
    async for update in graph.astream(
        {"messages": messages, "tool_calls_made": 0}, config={"recursion_limit": 12}, stream_mode="updates"
    ):
        for node, change in update.items():
            nodes.append(node)
            final = change["messages"][-1]
    return nodes, final


def test_the_graph_compiles_and_draws_as_mermaid():
    graph, _, _ = graph_with([])

    mermaid = graph.get_graph().draw_mermaid()

    assert AGENT_NODE in mermaid and TOOL_NODE in mermaid


async def test_a_greeting_goes_straight_to_the_end_without_tools():
    graph, model, tool = graph_with([AIMessage("Chào buổi sáng! Tôi có thể giúp gì?")])

    nodes, final = await visited(graph, [HumanMessage("Chào buổi sáng")])

    assert nodes == [AGENT_NODE]
    assert tool.calls == []
    assert final.content.startswith("Chào buổi sáng")


async def test_tools_are_bound_without_parallel_calls_and_the_persona_leads():
    graph, model, _ = graph_with([AIMessage("ok")])

    await visited(graph, [HumanMessage("hi")])

    assert model.bound["parallel_tool_calls"] is False and model.bound["tools"] == ["get_full_spec_content"]
    first = model.seen[0][0]
    assert isinstance(first, SystemMessage) and first.content == "Bạn là kiến trúc sư."


async def test_comparing_two_specs_runs_the_tool_executor_twice_in_a_row():
    script = [
        AIMessage("", tool_calls=[call("SPC-1", "c1")]),
        AIMessage("", tool_calls=[call("SPC-2", "c2")]),
        AIMessage("SPC-1 dùng JWT, SPC-2 dùng VNPay."),
    ]
    graph, _, tool = graph_with(script)

    nodes, final = await visited(graph, [HumanMessage("So sánh SPC-1 và SPC-2")])

    assert nodes == [AGENT_NODE, TOOL_NODE, AGENT_NODE, TOOL_NODE, AGENT_NODE]
    assert tool.calls == ["SPC-1", "SPC-2"]
    assert final.content == "SPC-1 dùng JWT, SPC-2 dùng VNPay."


async def test_parallel_tool_calls_are_taken_one_at_a_time():
    script = [
        AIMessage("", tool_calls=[call("SPC-1", "c1"), call("SPC-2", "c2")]),  # a provider ignoring the flag
        AIMessage("", tool_calls=[call("SPC-2", "c3")]),
        AIMessage("xong"),
    ]
    graph, _, tool = graph_with(script)

    nodes, _ = await visited(graph, [HumanMessage("So sánh")])

    assert nodes.count(TOOL_NODE) == 2
    assert tool.calls == ["SPC-1", "SPC-2"]


async def test_a_model_that_keeps_calling_tools_is_stopped_without_an_error():
    script = [AIMessage("", tool_calls=[call(f"SPC-{i}", f"c{i}")]) for i in range(20)]
    graph, _, tool = graph_with(script)

    nodes, final = await visited(graph, [HumanMessage("vòng lặp")])

    assert len(tool.calls) == MAX_TOOL_CALLS
    assert isinstance(final, AIMessage) and not final.tool_calls
    assert "giới hạn" in final.content


async def test_the_chat_agent_answers_from_memory_and_saves_the_turn():
    memory = SessionMemoryManager(fakeredis.FakeAsyncRedis(), summarizer=None, threshold_tokens=100_000)
    await memory.add_messages("u", "s", [HumanMessage("Tìm luồng thanh toán"), AIMessage("Đó là SPC-2.")])
    model = ScriptedModel(
        script=[AIMessage("", tool_calls=[call("SPC-2", "c1")]), AIMessage("Người viết là Trần Quốc Bảo.")]
    )
    agent = ChatAgent(
        model=model, tools=ToolRegistry([FakeSpecTool()]), memory=memory, persona=load_prompt("agent_persona").system
    )

    answer = await agent.ask("u", "s", "Ai là người viết nó?", ToolContext(None, None))

    assert answer.content == "Người viết là Trần Quốc Bảo."
    sent = model.seen[0]
    assert [m.content for m in sent[1:]] == ["Tìm luồng thanh toán", "Đó là SPC-2.", "Ai là người viết nó?"]
    saved = await memory.get_history("u", "s")
    assert [type(m).__name__ for m in saved[2:]] == ["HumanMessage", "AIMessage", "ToolMessage", "AIMessage"]
    assert isinstance(saved[4], ToolMessage) and saved[4].content == "nội dung của SPC-2"


def test_the_persona_lives_in_a_yaml_file():
    assert "Principal Solution Architect" in load_prompt("agent_persona").system


@pytest.mark.parametrize("bad", [None, ""])
async def test_an_empty_question_is_refused(bad):
    agent = ChatAgent(model=ScriptedModel(script=[]), tools=ToolRegistry([]), memory=None, persona="p")
    with pytest.raises(ValueError):
        await agent.ask("u", "s", bad, ToolContext(None, None))
