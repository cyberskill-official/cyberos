"""LLM extraction of graph nodes and edges from one spec chunk (issue 1.3).

A chunk whose output is not valid JSON, breaks the ontology or refers to unlisted nodes is logged and skipped, so one
hallucinated answer never stops a whole ingestion run.
"""

import logging
from typing import Any

from pydantic import ValidationError
from tenacity.wait import wait_base

from cyberos_ai.core.prompts import Prompt
from cyberos_ai.services.chunking import SpecChunk
from cyberos_ai.services.graph_models import GraphExtraction, spec_node_id
from cyberos_ai.services.openai_retry import call_with_retries, openai_retrying

log = logging.getLogger(__name__)

RESPONSE_FORMAT = {
    "type": "json_schema",
    "json_schema": {"name": "graph_extraction", "strict": True, "schema": GraphExtraction.model_json_schema()},
}


class GraphExtractor:
    def __init__(
        self, client: Any, *, model: str, prompt: Prompt, wait: wait_base | None = None, max_attempts: int = 6
    ) -> None:
        self._client = client
        self._model = model
        self._prompt = prompt
        self._retrying = openai_retrying(wait, max_attempts)

    async def extract(self, chunk: SpecChunk) -> GraphExtraction | None:
        user = self._prompt.render_user(
            spec_id=chunk.spec_id,
            spec_node_id=spec_node_id(chunk.spec_id),
            headings=" > ".join(chunk.headings) or "(none)",
            content=chunk.content,
        )
        messages = [{"role": "system", "content": self._prompt.system}, {"role": "user", "content": user}]
        completion = await call_with_retries(
            self._retrying,
            lambda: self._client.chat.completions.create(
                model=self._model, temperature=0, response_format=RESPONSE_FORMAT, messages=messages
            ),
        )
        message = completion.choices[0].message
        where = f"{chunk.spec_id} chunk {chunk.chunk_index}"
        if getattr(message, "refusal", None):
            log.warning("[GraphExtractor] %s skipped: the model refused (%s)", where, message.refusal)
            return None
        try:
            return GraphExtraction.model_validate_json(message.content or "")
        except ValidationError as exc:
            log.warning("[GraphExtractor] %s skipped: invalid extraction (%d errors)", where, exc.error_count())
            return None
