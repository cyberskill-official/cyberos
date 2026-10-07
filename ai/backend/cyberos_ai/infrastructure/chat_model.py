"""The LangChain chat model of the agent: the OpenAI API, or an OpenAI-compatible server (Ollama, LM Studio)."""

from langchain_openai import ChatOpenAI

from cyberos_ai.core.config import Settings


def build_chat_model(settings: Settings) -> ChatOpenAI:
    options: dict = {
        "model": settings.llm_model,
        "api_key": settings.openai_api_key.get_secret_value(),
        "base_url": settings.openai_base_url,
        "temperature": 0,
        "max_retries": 2,
    }
    if settings.llm_reasoning_effort:  # "none" turns qwen3's thinking off on Ollama; gpt-4o-mini refuses the field
        options["reasoning_effort"] = settings.llm_reasoning_effort
    return ChatOpenAI(**options)
