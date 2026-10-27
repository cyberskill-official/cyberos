"""Chat of the signed-in user: ask (2.3), stream the answer (3.1), list, read and delete sessions (2.1; 3.2)."""

import asyncio
import json
import logging
from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import APIRouter, Depends, Path, Request, Response
from fastapi.responses import StreamingResponse
from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage, ToolMessage
from pydantic import BaseModel, StringConstraints

from cyberos_ai.api.deps import current_access, scoped_context
from cyberos_ai.core.access import Access
from cyberos_ai.core.auth import CurrentUser, current_user
from cyberos_ai.services.agent import STREAM_ERROR, ChatAgent, hidden_for
from cyberos_ai.services.semantic_cache import SemanticCache
from cyberos_ai.services.session_memory import SOURCES, SessionMemoryManager, TranscriptEntry, turn_sources
from cyberos_ai.tools.base import ToolContext

log = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1/chat", tags=["chat"])
# no-cache and no proxy buffering: each event must reach the client as soon as it is written
SSE_HEADERS = {"Cache-Control": "no-cache", "X-Accel-Buffering": "no"}

# letters, digits, - and _ only: a session id becomes part of a Redis key
SessionId = Annotated[str, Path(pattern=r"^[A-Za-z0-9_-]{1,64}$")]
User = Annotated[CurrentUser, Depends(current_user)]


def get_memory(request: Request) -> SessionMemoryManager:
    return request.app.state.memory


Memory = Annotated[SessionMemoryManager, Depends(get_memory)]


def get_agent(request: Request) -> ChatAgent:
    return request.app.state.agent


Agent = Annotated[ChatAgent, Depends(get_agent)]


def get_cache(request: Request) -> SemanticCache | None:
    return getattr(request.app.state, "cache", None)


Cache = Annotated[SemanticCache | None, Depends(get_cache)]
Context = Annotated[ToolContext | None, Depends(scoped_context)]  # the tools read as the caller (PoC-B)


class ChatRequest(BaseModel):
    session_id: Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{1,64}$")]
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000)]


class ChatResponse(BaseModel):
    session_id: str
    answer: str


class ChatMessage(BaseModel):
    role: str
    content: str
    name: str | None = None
    tool_calls: list[dict] | None = None
    tool_call_id: str | None = None


class SessionHistory(BaseModel):
    session_id: str
    messages: list[ChatMessage]


class SessionSummary(BaseModel):
    session_id: str
    title: str
    updated_at: float


class SessionList(BaseModel):
    sessions: list[SessionSummary]


class TranscriptMessage(BaseModel):
    role: str
    content: str
    stopped: bool


class Transcript(BaseModel):
    session_id: str
    messages: list[TranscriptMessage]


def _reads(ctx: ToolContext | None) -> list[str] | None:
    """The documents the turn's tools got: a cached answer keeps them, to tag the turns it is served in."""
    return sorted(ctx.reads) if ctx is not None and ctx.reads is not None else None


async def _cache_version(cache: SemanticCache | None, project_id: str) -> str | None:
    """The cache's epoch when this request starts: its answer is stored under it, so an answer built before a change
    is never stored under the version after it (PoC-B). None, no cache this time, when Redis cannot say."""
    if cache is None:
        return None
    try:
        return await cache.get_version(project_id)
    except Exception as exc:
        log.warning("[SemanticCache] version unreadable, not cached: %s", type(exc).__name__)
        return None


async def _save_cached_turn(memory: SessionMemoryManager, user_id: str, session_id: str, question: str, hit: dict):
    """A turn answered from the cache, tagged with the documents the cached answer was built from."""
    answer = str(hit.get("answer", ""))
    sources = hit.get("citations") or turn_sources([AIMessage(answer)])
    await memory.add_messages(
        user_id,
        session_id,
        [HumanMessage(content=question, additional_kwargs={SOURCES: sources}), AIMessage(content=answer)],
    )
    await memory.add_to_transcript(
        user_id,
        session_id,
        [
            TranscriptEntry(role="user", content=question),
            TranscriptEntry(role="assistant", content=answer, sources=sources),
        ],
    )


def to_chat_message(message: BaseMessage) -> ChatMessage:
    content = message.content if isinstance(message.content, str) else str(message.content)
    if isinstance(message, HumanMessage):
        return ChatMessage(role="user", content=content)
    if isinstance(message, ToolMessage):
        return ChatMessage(role="tool", content=content, tool_call_id=message.tool_call_id)
    if isinstance(message, AIMessage):
        calls = [{"id": c["id"], "name": c["name"], "args": c["args"]} for c in message.tool_calls] or None
        return ChatMessage(role="assistant", content=content, tool_calls=calls)
    if isinstance(message, SystemMessage):
        return ChatMessage(role="system", content=content, name=message.name)
    return ChatMessage(role=message.type, content=content)


@router.get("/sessions")
async def list_sessions(user: User, memory: Memory) -> SessionList:
    sessions = await memory.list_sessions(user.id)
    return SessionList(
        sessions=[SessionSummary(session_id=s.session_id, title=s.title, updated_at=s.updated_at) for s in sessions]
    )


@router.get("/sessions/{session_id}/transcript")
async def session_transcript(session_id: SessionId, user: User, memory: Memory, ctx: Context) -> Transcript:
    """Every question and answer of the session as the chat window shows them, never summarized (issue 3.2); one
    built on a document the user may no longer read is hidden (PoC-B)."""
    entries = await memory.visible_transcript(user.id, session_id, hidden=hidden_for(ctx))
    return Transcript(
        session_id=session_id,
        messages=[TranscriptMessage(role=e.role, content=e.content, stopped=e.stopped) for e in entries],
    )


@router.get("/sessions/{session_id}/messages")
async def session_history(session_id: SessionId, user: User, memory: Memory, ctx: Context) -> SessionHistory:
    messages = await memory.visible_history(user.id, session_id, hidden=hidden_for(ctx))
    return SessionHistory(session_id=session_id, messages=[to_chat_message(m) for m in messages])


@router.delete("/sessions/{session_id}", status_code=204)
async def delete_session(session_id: SessionId, user: User, memory: Memory) -> Response:
    await memory.clear_session(user.id, session_id)
    return Response(status_code=204)


async def _wrap_stream_with_cache(
    events: AsyncIterator[dict],
    cache: SemanticCache,
    query: str,
    project_id: str,
    access: Access,
    version: str,
    ctx: ToolContext | None,
) -> AsyncIterator[dict]:
    accumulated_text: list[str] = []
    async for event in events:
        if event.get("type") == "text_delta" and "delta" in event:
            accumulated_text.append(event["delta"])
        elif event.get("type") == "reset":
            accumulated_text.clear()
        elif event.get("type") == "done":
            full_answer = "".join(accumulated_text)
            if full_answer:
                asyncio.create_task(
                    cache.set(query, full_answer, _reads(ctx), project_id=project_id, access=access, version=version)
                )
        yield event


@router.post("")
async def chat(
    body: ChatRequest,
    request: Request,
    user: User,
    agent: Agent,
    tool_ctx: Context,
    access: Annotated[Access, Depends(current_access)],
    cache: Cache = None,
) -> ChatResponse:
    """One question, answered once the agent is done (the streaming endpoint is issue 3.1)."""
    project_id = getattr(tool_ctx, "project_id", "CyberOS") if tool_ctx else "CyberOS"
    memory: SessionMemoryManager | None = getattr(request.app.state, "memory", None)
    history = await memory.get_history(user.id, body.session_id) if memory else []

    # Multi-turn context bleed safety: only consult semantic cache when history is empty
    version = await _cache_version(cache, project_id) if len(history) == 0 else None
    if version is not None:
        cached_hit = await cache.get(body.message, project_id=project_id, access=access, version=version)
        if cached_hit:
            answer_text = str(cached_hit.get("answer", ""))
            if memory:
                await _save_cached_turn(memory, user.id, body.session_id, body.message, cached_hit)
            return ChatResponse(session_id=body.session_id, answer=answer_text)

    answer = await agent.ask(user.id, body.session_id, body.message, tool_ctx)
    answer_text = str(answer.content)
    if version is not None and answer_text:
        asyncio.create_task(
            cache.set(
                body.message, answer_text, _reads(tool_ctx), project_id=project_id, access=access, version=version
            )
        )
    return ChatResponse(session_id=body.session_id, answer=answer_text)


@router.post("/stream")
async def chat_stream(
    body: ChatRequest,
    request: Request,
    user: User,
    agent: Agent,
    tool_ctx: Context,
    access: Annotated[Access, Depends(current_access)],
    cache: Cache = None,
) -> StreamingResponse:
    """The answer as Server-Sent Events: status, text_delta, reset, error and done, each a JSON object (issue 3.1)."""
    project_id = getattr(tool_ctx, "project_id", "CyberOS") if tool_ctx else "CyberOS"
    memory: SessionMemoryManager | None = getattr(request.app.state, "memory", None)
    history = await memory.get_history(user.id, body.session_id) if memory else []

    # Multi-turn context bleed safety: only consult semantic cache when history is empty
    version = await _cache_version(cache, project_id) if len(history) == 0 else None
    if version is not None:
        cached_hit = await cache.get(body.message, project_id=project_id, access=access, version=version)
        if cached_hit:
            answer_text = str(cached_hit.get("answer", ""))

            async def cached_stream() -> AsyncIterator[dict]:
                yield {"type": "status", "message": "⚡ Trả lời tức thì từ Semantic Cache..."}
                yield {"type": "cached", "cached": True}
                yield {"type": "text_delta", "delta": answer_text}
                yield {"type": "done"}
                if memory:
                    await _save_cached_turn(memory, user.id, body.session_id, body.message, cached_hit)

            return StreamingResponse(relay(cached_stream()), media_type="text/event-stream", headers=SSE_HEADERS)

    events = agent.stream(user.id, body.session_id, body.message, tool_ctx)
    if version is not None:
        events = _wrap_stream_with_cache(events, cache, body.message, project_id, access, version, tool_ctx)
    return StreamingResponse(relay(events), media_type="text/event-stream", headers=SSE_HEADERS)


# load balancers and proxies drop a connection idle for about 60 s; a thinking model is silent longer than that
HEARTBEAT_SECONDS = 15.0


async def relay(events: AsyncIterator[dict]) -> AsyncIterator[str]:
    """Runs the agent in its own task and forwards its events. When the client goes away, Starlette stops this
    generator (cancelled while waiting, or closed): the agent's task is cancelled with it, so the model stops."""
    queue: asyncio.Queue[dict | None] = asyncio.Queue()

    async def pump() -> None:
        try:
            async for event in events:
                queue.put_nowait(event)
        except Exception:  # not CancelledError: a client that left gets nothing more
            log.exception("[Chat] the answer stream failed")
            queue.put_nowait({"type": "error", "message": STREAM_ERROR})
        finally:
            queue.put_nowait(None)

    task = asyncio.create_task(pump())
    try:
        while True:
            try:
                event = await asyncio.wait_for(queue.get(), HEARTBEAT_SECONDS)
            except TimeoutError:  # the model is thinking: a comment line keeps proxies from closing the connection
                yield ": ping\n\n"
                continue
            if event is None:
                break
            yield f"event: {event['type']}\ndata: {json.dumps(event, ensure_ascii=False)}\n\n"
    finally:
        if not task.done():
            log.warning("Client disconnected. Cancelling LLM run...")
            task.cancel()
