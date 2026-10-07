"""Application factory. Run with: uvicorn cyberos_ai.main:create_app --factory"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from qdrant_client import AsyncQdrantClient

from cyberos_ai.api import system
from cyberos_ai.core.config import Settings, get_settings
from cyberos_ai.core.exceptions import register_exception_handlers


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()  # fail-fast: invalid settings stop the server here

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        app.state.qdrant = AsyncQdrantClient(url=settings.qdrant_url)
        yield
        await app.state.qdrant.close()

    app = FastAPI(title="CyberOS AI Core", version="0.1.0", lifespan=lifespan)
    app.state.settings = settings
    register_exception_handlers(app)
    app.include_router(system.router)
    return app
