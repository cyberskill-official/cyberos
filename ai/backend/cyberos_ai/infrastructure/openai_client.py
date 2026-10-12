"""The one place an OpenAI client is built: the OpenAI API, or an OpenAI-compatible server (Ollama, LM Studio)."""

from openai import AsyncOpenAI

from cyberos_ai.core.config import Settings


def build_openai_client(settings: Settings) -> AsyncOpenAI:
    # max_retries=0: services/openai_retry.py is the only retry layer
    return AsyncOpenAI(
        api_key=settings.openai_api_key.get_secret_value(),
        base_url=settings.openai_base_url,
        max_retries=0,
        timeout=settings.openai_timeout_seconds,
    )
