"""Builds the backing services from settings, for the API (main.py) and the scripts alike."""

import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass, field

import httpx
from langchain_openai import ChatOpenAI
from openai import AsyncOpenAI
from redis.asyncio import Redis

from cyberos_ai.core.access import StaticIdentityStore
from cyberos_ai.core.config import Settings
from cyberos_ai.core.prompts import load_prompt
from cyberos_ai.infrastructure.chat_model import build_chat_model, build_thorough_chat_model
from cyberos_ai.infrastructure.memory_backend import MemoryStores, build_memory
from cyberos_ai.infrastructure.openai_client import build_embedding_client, build_openai_client
from cyberos_ai.infrastructure.postgres.pg_identity_store import PgIdentityStore
from cyberos_ai.infrastructure.tracing import TracedOpenAI, Tracing, build_tracing
from cyberos_ai.services.agent import ChatAgent
from cyberos_ai.services.embedding import EmbeddingService
from cyberos_ai.services.query_entities import QueryEntityExtractor
from cyberos_ai.services.reranker import TeiReranker
from cyberos_ai.services.retrieval import HybridRetriever
from cyberos_ai.services.semantic_cache import SemanticCache
from cyberos_ai.services.session_memory import SessionMemoryManager
from cyberos_ai.services.spec_selector import SpecSelector
from cyberos_ai.services.summarizer import LlmSummarizer
from cyberos_ai.tools.base import ToolContext
from cyberos_ai.tools.registry import ToolRegistry

log = logging.getLogger(__name__)
TRACING_SHUTDOWN_SECONDS = 5  # flushing the last traces must not hold a stopping server


@dataclass(frozen=True)
class Services:
    openai: AsyncOpenAI | TracedOpenAI
    stores: MemoryStores  # the memory backend's stores (MEMORY_BACKEND, PoC-A2)
    retriever: HybridRetriever
    tool_context: ToolContext
    memory: SessionMemoryManager
    chat_model: ChatOpenAI
    spec_selector: SpecSelector  # the specs a question needs, read whole on its first tool round
    thorough_chat_model: ChatOpenAI | None  # answers once the specs are read, when LLM_MODEL_THOROUGH is set
    tracing: Tracing  # Langfuse when LANGFUSE_* keys are set (issue 4.1)
    cache: SemanticCache | None = None
    identities: PgIdentityStore | StaticIdentityStore = field(default_factory=StaticIdentityStore)


@asynccontextmanager
async def services(settings: Settings) -> AsyncIterator[Services]:
    async with build_memory(settings) as stores:
        tracing = build_tracing(settings)
        openai_client = build_openai_client(settings, tracing)
        embedding_client = build_embedding_client(settings, tracing)
        reranker_http = httpx.AsyncClient(base_url=settings.reranker_url, timeout=10)
        redis = Redis.from_url(
            settings.redis_url,
            socket_timeout=30.0,
            socket_connect_timeout=10.0,
            socket_keepalive=True,
            retry_on_timeout=True,
        )
        retriever = HybridRetriever(
            embedder=EmbeddingService(
                embedding_client, model=settings.embedding_model, dimensions=settings.embedding_dimensions
            ),
            vectors=stores.vectors,
            term_extractor=QueryEntityExtractor(
                openai_client,
                model=settings.llm_model,
                prompt=load_prompt("query_entities"),
                reasoning_effort=settings.llm_reasoning_effort,
            ),
            graph=stores.graph,
            reranker=TeiReranker(reranker_http),
            documents=stores.documents,
        )
        memory = SessionMemoryManager(
            redis,
            summarizer=LlmSummarizer(
                openai_client,
                model=settings.llm_model,
                prompt=load_prompt("session_summary"),
                reasoning_effort=settings.llm_reasoning_effort,
            ),
        )
        cache = SemanticCache(redis)
        try:
            yield Services(
                openai_client,
                stores,
                retriever,
                # the root context: raw stores, scoped per reader (ToolContext.scoped) before any tool runs (PoC-B)
                ToolContext(retriever=retriever, documents=stores.documents),
                memory,
                build_chat_model(settings),
                SpecSelector(
                    openai_client,
                    model=settings.llm_model,
                    prompt=load_prompt("spec_selection"),
                    reasoning_effort=settings.llm_reasoning_effort,
                ),
                build_thorough_chat_model(settings),
                tracing,
                cache,
                # who a user is on each source (PoC-B): Postgres only; elsewhere everyone reads public documents
                PgIdentityStore(stores.pg, schema=settings.postgres_schema, dimensions=settings.embedding_dimensions)
                if stores.pg is not None
                else StaticIdentityStore(),
            )
        finally:
            await memory.wait_idle()
            await redis.aclose()
            await reranker_http.aclose()
            if embedding_client is not openai_client:
                await embedding_client.close()
            await openai_client.close()
            try:  # the SDK exports in the background; what is left is flushed here, within a bound
                await asyncio.wait_for(asyncio.to_thread(tracing.shutdown), TRACING_SHUTDOWN_SECONDS)
            except TimeoutError:
                log.warning(
                    "[Tracing] Langfuse took over %d s to flush: the last traces may be lost",
                    TRACING_SHUTDOWN_SECONDS,
                )


def build_chat_agent(built: Services, settings: Settings, tools: ToolRegistry, persona: str) -> ChatAgent:
    """The chat agent over the built services, the same for the API and the scripts."""
    return ChatAgent(
        model=built.chat_model,
        tools=tools,
        memory=built.memory,
        persona=persona,
        max_tool_calls=settings.agent_max_tool_calls,
        selector=built.spec_selector if settings.agent_read_specs else None,
        thorough_model=built.thorough_chat_model,
        tracing=built.tracing,
    )
