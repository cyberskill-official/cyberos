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

from cyberos_ai.core.auth import CurrentUser, current_user
from cyberos_ai.services.agent import STREAM_ERROR, ChatAgent
from cyberos_ai.services.session_memory import SessionMemoryManager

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
async def session_transcript(session_id: SessionId, user: User, memory: Memory) -> Transcript:
    """Every question and answer of the session as the chat window shows them, never summarized (issue 3.2)."""
    entries = await memory.transcript(user.id, session_id)
    return Transcript(
        session_id=session_id,
        messages=[TranscriptMessage(role=e.role, content=e.content, stopped=e.stopped) for e in entries],
    )


@router.get("/sessions/{session_id}/messages")
async def session_history(session_id: SessionId, user: User, memory: Memory) -> SessionHistory:
    messages = await memory.get_history(user.id, session_id)
    return SessionHistory(session_id=session_id, messages=[to_chat_message(m) for m in messages])


@router.delete("/sessions/{session_id}", status_code=204)
async def delete_session(session_id: SessionId, user: User, memory: Memory) -> Response:
    await memory.clear_session(user.id, session_id)
    return Response(status_code=204)


@router.post("")
async def chat(body: ChatRequest, request: Request, user: User, agent: Agent) -> ChatResponse:
    """One question, answered once the agent is done (the streaming endpoint is issue 3.1)."""
    answer = await agent.ask(user.id, body.session_id, body.message, request.app.state.tool_context)
    return ChatResponse(session_id=body.session_id, answer=str(answer.content))


@router.post("/stream")
async def chat_stream(body: ChatRequest, request: Request, user: User, agent: Agent) -> StreamingResponse:
    """The answer as Server-Sent Events: status, text_delta, reset, error and done, each a JSON object (issue 3.1)."""
    events = agent.stream(user.id, body.session_id, body.message, request.app.state.tool_context)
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
