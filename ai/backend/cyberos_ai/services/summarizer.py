"""LLM summaries of older chat messages for SessionMemoryManager (issue 2.1); prompt in prompts/session_summary.yaml."""

import json
from collections.abc import Sequence
from typing import Any

from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage, ToolMessage
from tenacity.wait import wait_base

from cyberos_ai.core.prompts import Prompt
from cyberos_ai.services.openai_retry import call_with_retries, openai_retrying


def transcript(messages: Sequence[BaseMessage]) -> str:
    lines = []
    for message in messages:
        if isinstance(message, HumanMessage):
            lines.append(f"user: {message.content}")
        elif isinstance(message, ToolMessage):
            lines.append(f"tool result: {message.content}")
        elif isinstance(message, AIMessage):
            for call in message.tool_calls:
                lines.append(f"assistant called {call['name']}({json.dumps(call['args'], ensure_ascii=False)})")
            if message.content:
                lines.append(f"assistant: {message.content}")
        elif isinstance(message, SystemMessage):
            lines.append(f"note: {message.content}")
    return "\n".join(lines)


class LlmSummarizer:
    def __init__(
        self,
        client: Any,
        *,
        model: str,
        prompt: Prompt,
        wait: wait_base | None = None,
        reasoning_effort: str | None = None,
    ) -> None:
        self._client = client
        self._model = model
        self._prompt = prompt
        self._retrying = openai_retrying(wait)
        self._reasoning_effort = reasoning_effort

    async def summarize(self, previous: str | None, messages: Sequence[BaseMessage]) -> str:
        user = self._prompt.render_user(previous_summary=previous or "(none)", transcript=transcript(messages))
        params: dict[str, Any] = {"model": self._model, "temperature": 0}
        if self._reasoning_effort:
            params["reasoning_effort"] = self._reasoning_effort
        completion = await call_with_retries(
            self._retrying,
            lambda: self._client.chat.completions.create(
                messages=[{"role": "system", "content": self._prompt.system}, {"role": "user", "content": user}],
                **params,
            ),
        )
        return (completion.choices[0].message.content or "").strip()
