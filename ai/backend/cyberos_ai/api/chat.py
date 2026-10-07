"""Chat sessions of the signed-in user: list, read and delete their working memory (issue 2.1; sidebar of 3.2)."""

from typing import Annotated

from fastapi import APIRouter, Depends, Path, Request, Response
from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage, ToolMessage
from pydantic import BaseModel, StringConstraints

from cyberos_ai.core.auth import CurrentUser, current_user
from cyberos_ai.services.agent import ChatAgent
from cyberos_ai.services.session_memory import SessionMemoryManager

router = APIRouter(prefix="/api/v1/chat", tags=["chat"])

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


class SessionList(BaseModel):
    sessions: list[str]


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
    return SessionList(sessions=await memory.list_sessions(user.id))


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
