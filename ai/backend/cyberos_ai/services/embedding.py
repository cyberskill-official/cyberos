"""Text embeddings through the OpenAI API, with exponential backoff on rate limits (issue 1.1)."""

from collections.abc import Sequence
from typing import Any

import openai
from tenacity import AsyncRetrying, retry_if_exception_type, stop_after_attempt, wait_random_exponential
from tenacity.wait import wait_base

# The client is built with max_retries=0, so these are retried here and only here.
RETRYABLE = (openai.RateLimitError, openai.APITimeoutError, openai.APIConnectionError, openai.InternalServerError)


class EmbeddingService:
    def __init__(
        self, client: Any, *, model: str, dimensions: int, wait: wait_base | None = None, max_attempts: int = 6
    ) -> None:
        self._client = client
        self._model = model
        self._dimensions = dimensions
        self._retrying = AsyncRetrying(
            retry=retry_if_exception_type(RETRYABLE),
            wait=wait or wait_random_exponential(multiplier=1, max=30),
            stop=stop_after_attempt(max_attempts),
            reraise=True,
        )

    async def embed(self, texts: Sequence[str]) -> list[list[float]]:
        """One vector per text, in the order of `texts`."""
        if not texts:
            return []
        response = await self._retrying(
            self._client.embeddings.create, input=list(texts), model=self._model, dimensions=self._dimensions
        )
        return [item.embedding for item in sorted(response.data, key=lambda item: item.index)]
