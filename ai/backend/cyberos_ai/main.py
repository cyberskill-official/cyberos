"""Application factory. Run with: uvicorn cyberos_ai.main:create_app --factory"""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI
from neo4j import AsyncGraphDatabase
from qdrant_client import AsyncQdrantClient
from redis.asyncio import Redis

from cyberos_ai.api import chat, memory, system
from cyberos_ai.core.auth import SupabaseJwtVerifier
from cyberos_ai.core.config import Settings, get_settings
from cyberos_ai.core.exceptions import register_exception_handlers
from cyberos_ai.core.prompts import load_prompt
from cyberos_ai.infrastructure.neo4j import Neo4jService
from cyberos_ai.infrastructure.openai_client import build_openai_client
from cyberos_ai.services.embedding import EmbeddingService
from cyberos_ai.services.query_entities import QueryEntityExtractor
from cyberos_ai.services.reranker import TeiReranker
from cyberos_ai.services.retrieval import HybridRetriever
from cyberos_ai.services.session_memory import SessionMemoryManager
from cyberos_ai.services.summarizer import LlmSummarizer


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()  # fail-fast: invalid settings stop the server here
    # uvicorn configures only its own loggers; without this the app's INFO lines (search timings) are dropped
    logging.getLogger("cyberos_ai").setLevel(logging.INFO)
    logging.basicConfig(format="%(asctime)s %(levelname)s %(name)s: %(message)s")

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        openai_client = build_openai_client(settings)
        qdrant = AsyncQdrantClient(url=settings.qdrant_url)
        # a search must fail fast when Neo4j is down, not retry for the driver's default 30 s
        neo4j = AsyncGraphDatabase.driver(
            settings.neo4j_uri,
            auth=(settings.neo4j_user, settings.neo4j_password.get_secret_value()),
            connection_timeout=2,
            max_transaction_retry_time=2,
        )
        reranker_http = httpx.AsyncClient(base_url=settings.reranker_url, timeout=10)
        app.state.qdrant = qdrant
        app.state.retriever = HybridRetriever(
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
        redis = Redis.from_url(settings.redis_url)
        app.state.memory = SessionMemoryManager(
            redis,
            summarizer=LlmSummarizer(
                openai_client,
                model=settings.llm_model,
                prompt=load_prompt("session_summary"),
                reasoning_effort=settings.llm_reasoning_effort,
            ),
        )
        yield
        await app.state.memory.wait_idle()
        await redis.aclose()
        await reranker_http.aclose()
        await neo4j.close()
        await qdrant.close()
        await openai_client.close()

    app = FastAPI(title="CyberOS AI Core", version="0.1.0", lifespan=lifespan)
    app.state.settings = settings
    secret = settings.supabase_jwt_secret
    app.state.auth = SupabaseJwtVerifier(
        supabase_url=settings.supabase_url, jwt_secret=secret.get_secret_value() if secret else None
    )
    register_exception_handlers(app)
    app.include_router(system.router)
    app.include_router(memory.router)
    app.include_router(chat.router)
    return app
