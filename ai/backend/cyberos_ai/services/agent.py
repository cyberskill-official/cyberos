"""The agent: a LangGraph ReAct state machine over the tool registry, with the session's working memory (issue 2.3).

Agent_Thinking sends the persona, the history and the bound tools to the model. If the model asks for a tool, the
flow goes to Tool_Executor, which runs it and comes back; if it answers in text, the run ends. One tool call per turn
(parallel_tool_calls=False, and a reply that still carries several is cut to the first), at most MAX_TOOL_CALLS per
question: past that the agent stops with an explanation instead of looping (and instead of LangGraph's recursion
error). RECURSION_LIMIT leaves room for that many round trips.
"""

import logging
from collections.abc import Sequence
from typing import Annotated, Any, TypedDict

from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage, ToolMessage
from langgraph.graph import END, START, StateGraph
from langgraph.graph.message import add_messages

from cyberos_ai.services.session_memory import SessionMemoryManager, count_tokens
from cyberos_ai.tools.base import ToolContext
from cyberos_ai.tools.registry import ToolRegistry

log = logging.getLogger(__name__)

AGENT_NODE = "Agent_Thinking"
TOOL_NODE = "Tool_Executor"
MAX_TOOL_CALLS = 5
RECURSION_LIMIT = 2 * MAX_TOOL_CALLS + 2  # each tool round is two steps, plus the first and the last thought


class AgentState(TypedDict):
    messages: Annotated[list[BaseMessage], add_messages]
    tool_calls_made: int


def build_agent_graph(model: BaseChatModel, tools: ToolRegistry, ctx: ToolContext, *, persona: str):
    lc_tools = tools.as_langchain_tools(ctx)
    by_name = {t.name: t for t in lc_tools}
    bound = model.bind_tools(lc_tools, parallel_tool_calls=False) if lc_tools else model

    async def think(state: AgentState) -> dict:
        reply = await bound.ainvoke([SystemMessage(persona), *state["messages"]])
        if reply.tool_calls and state["tool_calls_made"] >= MAX_TOOL_CALLS:
            log.warning("[Agent] %s wanted a tool after %d calls: stopped", AGENT_NODE, MAX_TOOL_CALLS)
            return {
                "messages": [
                    AIMessage(
                        f"Tôi đã dừng sau {MAX_TOOL_CALLS} lần tra cứu (giới hạn an toàn) mà chưa đủ dữ liệu "
                        "để trả lời chắc chắn. Hãy hỏi cụ thể hơn, ví dụ nêu rõ mã spec."
                    )
                ]
            }
        if len(reply.tool_calls) > 1:
            reply = _first_tool_call_only(reply)
        if reply.tool_calls:
            call = reply.tool_calls[0]
            log.info("[Agent] %s -> %s: %s(%s)", AGENT_NODE, TOOL_NODE, call["name"], call["args"])
        else:
            log.info("[Agent] %s -> END", AGENT_NODE)
        return {"messages": [reply]}

    async def run_tools(state: AgentState) -> dict:
        last = state["messages"][-1]
        results = []
        for call in last.tool_calls:
            tool = by_name.get(call["name"])
            content = await tool.ainvoke(call["args"]) if tool else await tools.execute(call["name"], call["args"], ctx)
            log.info("[Agent] %s ran %s", TOOL_NODE, call["name"])
            results.append(ToolMessage(content=content, tool_call_id=call["id"], name=call["name"]))
        return {"messages": results, "tool_calls_made": state["tool_calls_made"] + len(last.tool_calls)}

    def route(state: AgentState) -> str:
        return TOOL_NODE if state["messages"][-1].tool_calls else END

    graph = StateGraph(AgentState)
    graph.add_node(AGENT_NODE, think)
    graph.add_node(TOOL_NODE, run_tools)
    graph.add_edge(START, AGENT_NODE)
    graph.add_conditional_edges(AGENT_NODE, route, {TOOL_NODE: TOOL_NODE, END: END})
    graph.add_edge(TOOL_NODE, AGENT_NODE)
    return graph.compile()


def _first_tool_call_only(reply: AIMessage) -> AIMessage:
    """Keep the first of several tool calls; the model asks again for the others, one turn each."""
    extra = {k: v for k, v in reply.additional_kwargs.items() if k != "tool_calls"}
    return reply.model_copy(update={"tool_calls": reply.tool_calls[:1], "additional_kwargs": extra})


class ChatAgent:
    """One question in a session: memory in, graph run, the new messages (question, tool turns, answer) saved."""

    def __init__(
        self, *, model: BaseChatModel, tools: ToolRegistry, memory: SessionMemoryManager | Any, persona: str
    ) -> None:
        self._model = model
        self._tools = tools
        self._memory = memory
        self._persona = persona

    def graph(self, ctx: ToolContext):
        return build_agent_graph(self._model, self._tools, ctx, persona=self._persona)

    async def ask(self, user_id: str, session_id: str, text: str | None, ctx: ToolContext) -> AIMessage:
        if not text or not text.strip():
            raise ValueError("an empty question")
        history = await self._memory.context_for_model(user_id, session_id)
        inputs = self.initial_state(history, text)
        log.info("[Agent] %d history tokens go to the model", count_tokens(inputs["messages"]))
        result = await self.graph(ctx).ainvoke(inputs, config={"recursion_limit": RECURSION_LIMIT})
        new = result["messages"][len(history) :]
        await self._memory.add_messages(user_id, session_id, new)
        return new[-1]

    @staticmethod
    def initial_state(history: Sequence[BaseMessage], text: str) -> AgentState:
        return {"messages": [*history, HumanMessage(text.strip())], "tool_calls_made": 0}
