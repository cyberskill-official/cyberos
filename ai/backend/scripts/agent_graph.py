"""Print the agent's LangGraph as Mermaid (issue 2.3: the graph diagram for the pull request).

Usage:  docker compose exec ai-backend python -m scripts.agent_graph
"""

from cyberos_ai.core.config import get_settings
from cyberos_ai.core.prompts import load_prompt
from cyberos_ai.infrastructure.chat_model import build_chat_model
from cyberos_ai.services.agent import build_agent_graph
from cyberos_ai.tools.base import ToolContext
from cyberos_ai.tools.registry import ToolRegistry

if __name__ == "__main__":
    graph = build_agent_graph(
        build_chat_model(get_settings()),
        ToolRegistry.discover(),
        ToolContext(retriever=None, documents=None),
        persona=load_prompt("agent_persona").system,
    )
    print(graph.get_graph().draw_mermaid())
