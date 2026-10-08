"""Application factory. Run with: uvicorn cyberos_ai.main:create_app --factory"""

import json
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI

from cyberos_ai.api import chat, memory, system
from cyberos_ai.bootstrap import services
from cyberos_ai.core.auth import SupabaseJwtVerifier
from cyberos_ai.core.config import Settings, get_settings
from cyberos_ai.core.exceptions import register_exception_handlers
from cyberos_ai.core.prompts import load_prompt
from cyberos_ai.services.agent import ChatAgent
from cyberos_ai.tools.registry import ToolRegistry


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()  # fail-fast: invalid settings stop the server here
    # uvicorn configures only its own loggers; without this the app's INFO lines (search timings) are dropped
    logging.getLogger("cyberos_ai").setLevel(logging.INFO)
    logging.basicConfig(format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    log = logging.getLogger("cyberos_ai.main")
    # tools are validated here: a tool with a missing or terse description stops the app at startup (issue 2.2)
    tools = ToolRegistry.discover()
    log.info("[ToolRegistry] tools: %s", json.dumps(tools.openai_schemas(), ensure_ascii=False))

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        async with services(settings) as built:
            app.state.qdrant = built.qdrant
            app.state.retriever = built.retriever
            app.state.tool_context = built.tool_context
            app.state.memory = built.memory
            app.state.agent = ChatAgent(
                model=built.chat_model,
                tools=tools,
                memory=built.memory,
                persona=load_prompt("agent_persona").system,
                max_tool_calls=settings.agent_max_tool_calls,
            )
            yield

    app = FastAPI(title="CyberOS AI Core", version="0.1.0", lifespan=lifespan)
    app.state.settings = settings
    app.state.tools = tools
    secret = settings.supabase_jwt_secret
    app.state.auth = SupabaseJwtVerifier(
        supabase_url=settings.supabase_url, jwt_secret=secret.get_secret_value() if secret else None
    )
    register_exception_handlers(app)
    app.include_router(system.router)
    app.include_router(memory.router)
    app.include_router(chat.router)
    return app
