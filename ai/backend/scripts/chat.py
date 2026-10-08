"""Ask the agent from the terminal (issues 2.3, 2.4): same services, memory and tools as the API.

Usage:  docker compose exec api python -m scripts.chat [--session ID] [--user ID] "câu hỏi"
The log traces the graph: "[Agent] Agent_Thinking -> Tool_Executor: …", "[Agent] Tool_Executor ran …", "-> END".
"""

import argparse
import asyncio
import logging
import uuid

from cyberos_ai.bootstrap import services
from cyberos_ai.core.config import get_settings
from cyberos_ai.core.prompts import load_prompt
from cyberos_ai.services.agent import ChatAgent
from cyberos_ai.tools.registry import ToolRegistry


async def main(user_id: str, session_id: str, question: str, effort: str = "low") -> None:
    settings = get_settings()
    async with services(settings) as built:
        agent = ChatAgent(
            model=built.chat_model,
            tools=ToolRegistry.discover(),
            memory=built.memory,
            persona=load_prompt("agent_persona").system,
            max_tool_calls=settings.agent_max_tool_calls,
            selector=built.spec_selector,
            thorough_model=built.thorough_chat_model,
        )
        answer = await agent.ask(user_id, session_id, question, built.tool_context, effort)
    print(f"\n[session {session_id}]\n{answer.content}")


if __name__ == "__main__":
    logging.basicConfig(level=logging.WARNING, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    logging.getLogger("cyberos_ai").setLevel(logging.INFO)
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("question")
    parser.add_argument("--session", default=f"cli-{uuid.uuid4().hex[:8]}")
    parser.add_argument("--user", default="cli-user")
    parser.add_argument("--effort", choices=["low", "medium", "high"], default="low", help="Nhanh / Kỹ / Rất kỹ")
    options = parser.parse_args()
    asyncio.run(main(options.user, options.session, options.question, options.effort))
