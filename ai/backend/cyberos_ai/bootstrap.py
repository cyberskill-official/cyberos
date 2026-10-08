"""Builds the backing services from settings, for the API (main.py) and the scripts alike."""

import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass

import httpx
from langchain_openai import ChatOpenAI
from neo4j import AsyncGraphDatabase
from openai import AsyncOpenAI
from qdrant_client import AsyncQdrantClient
from redis.asyncio import Redis

from cyberos_ai.core.config import Settings
from cyberos_ai.core.prompts import load_prompt
from cyberos_ai.infrastructure.chat_model import build_chat_model, build_thorough_chat_model
from cyberos_ai.infrastructure.document_store import DocumentStore
from cyberos_ai.infrastructure.neo4j import Neo4jService
from cyberos_ai.infrastructure.openai_client import build_openai_client
from cyberos_ai.infrastructure.tracing import TracedOpenAI, Tracing, build_tracing
from cyberos_ai.services.agent import ChatAgent
from cyberos_ai.services.embedding import EmbeddingService
from cyberos_ai.services.query_entities import QueryEntityExtractor
from cyberos_ai.services.reranker import TeiReranker
from cyberos_ai.services.retrieval import HybridRetriever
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
    qdrant: AsyncQdrantClient
    retriever: HybridRetriever
    tool_context: ToolContext
    memory: SessionMemoryManager
    chat_model: ChatOpenAI
    spec_selector: SpecSelector  # the specs a question needs, read whole on its first tool round
    thorough_chat_model: ChatOpenAI | None  # answers once the specs are read, when LLM_MODEL_THOROUGH is set
    tracing: Tracing  # Langfuse when LANGFUSE_* keys are set (issue 4.1)


@asynccontextmanager
async def services(settings: Settings) -> AsyncIterator[Services]:
    tracing = build_tracing(settings)
    openai_client = build_openai_client(settings, tracing)
    qdrant = AsyncQdrantClient(url=settings.qdrant_url)
    # a search must fail fast when Neo4j is down, not retry for the driver's default 30 s
    neo4j = AsyncGraphDatabase.driver(
        settings.neo4j_uri,
        auth=(settings.neo4j_user, settings.neo4j_password.get_secret_value()),
        connection_timeout=2,
        max_transaction_retry_time=2,
    )
    reranker_http = httpx.AsyncClient(base_url=settings.reranker_url, timeout=10)
    redis = Redis.from_url(settings.redis_url)
    retriever = HybridRetriever(
        embedder=EmbeddingService(
            openai_client, model=settings.embedding_model, dimensions=settings.embedding_dimensions
        ),
        qdrant=qdrant,
        collection=settings.qdrant_collection,
        term_extractor=QueryEntityExtractor(
            openai_client,
            model=settings.llm_model,
            prompt=load_prompt("query_entities"),
            reasoning_effort=settings.llm_reasoning_effort,
        ),
        graph=Neo4jService(neo4j),
        reranker=TeiReranker(reranker_http),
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
    documents = DocumentStore(qdrant, collection=settings.documents_collection)
    try:
        yield Services(
            openai_client,
            qdrant,
            retriever,
            ToolContext(retriever=retriever, documents=documents),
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
        )
    finally:
        await memory.wait_idle()
        await redis.aclose()
        await reranker_http.aclose()
        await neo4j.close()
        await qdrant.close()
        await openai_client.close()
        try:  # the SDK exports in the background; what is left is flushed here, within a bound
            await asyncio.wait_for(asyncio.to_thread(tracing.shutdown), TRACING_SHUTDOWN_SECONDS)
        except TimeoutError:
            log.warning(
                "[Tracing] Langfuse took over %d s to flush: the last traces may be lost", TRACING_SHUTDOWN_SECONDS
            )


def build_chat_agent(built: Services, settings: Settings, tools: ToolRegistry, persona: str) -> ChatAgent:
    """The chat agent over the built services, the same for the API and the scripts."""
    return ChatAgent(
        model=built.chat_model,
        tools=tools,
        memory=built.memory,
        persona=persona,
        max_tool_calls=settings.agent_max_tool_calls,
        selector=built.spec_selector,
        thorough_model=built.thorough_chat_model,
        tracing=built.tracing,
    )
