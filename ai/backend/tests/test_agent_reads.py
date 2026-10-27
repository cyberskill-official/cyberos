"""A turn is tagged with the documents its tools read (PoC-B, #297): what hides it once the reader loses them."""

import fakeredis
from langchain_core.messages import AIMessage, HumanMessage

from cyberos_ai.services.agent import ChatAgent
from cyberos_ai.services.session_memory import SessionMemoryManager
from cyberos_ai.tools.registry import ToolRegistry


def agent(memory):
    return ChatAgent(model=None, tools=ToolRegistry([]), memory=memory, persona="p")


async def test_a_finished_turn_is_tagged_with_its_reads():
    memory = SessionMemoryManager(fakeredis.FakeAsyncRedis(), summarizer=None, threshold_tokens=100_000)
    await agent(memory)._finish("u", "s", [HumanMessage("q"), AIMessage("không trích gì")], reads={"GH-repo-b-1"})
    [question, _] = await memory.get_history("u", "s")
    assert question.additional_kwargs["cyberos_sources"] == ["GH-repo-b-1"]
    assert (await memory.transcript("u", "s"))[1].sources == ["GH-repo-b-1"]


async def test_a_stopped_turn_keeps_the_reads_of_its_tools():
    memory = SessionMemoryManager(fakeredis.FakeAsyncRedis(), summarizer=None, threshold_tokens=100_000)
    await agent(memory)._keep_unfinished("u", "s", "q", "bảng canary_7f3a9c2e51d4_ledger và", reads={"GH-repo-b-1"})
    [question, _] = await memory.get_history("u", "s")
    assert question.additional_kwargs["cyberos_sources"] == ["GH-repo-b-1"]
    assert (await memory.transcript("u", "s"))[1].sources == ["GH-repo-b-1"]
