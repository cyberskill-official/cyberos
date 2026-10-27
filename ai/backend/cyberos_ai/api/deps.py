"""Who the caller is, for every API (PoC-B, #297): their principals, the tool context scoped to them, admin or not.

Principals are resolved from the identity tables on every request, never cached in the process, so a revoked
membership stops counting on the next request. Chat, specs and memory search read as the caller, admins included;
the data hub and the proposal approvals need an admin (ADMIN_USER_IDS).
"""

from typing import Annotated

from fastapi import Depends, Request

from cyberos_ai.core.access import Access
from cyberos_ai.core.auth import CurrentUser, current_user
from cyberos_ai.tools.base import ToolContext


class ForbiddenError(Exception):
    """A signed-in user asked for what only an admin may do."""


async def current_access(request: Request, user: Annotated[CurrentUser, Depends(current_user)]) -> Access:
    return await request.app.state.identities.resolve(user.id)


def require_admin(request: Request, user: Annotated[CurrentUser, Depends(current_user)]) -> CurrentUser:
    if user.id not in request.app.state.settings.admin_user_id_set:
        raise ForbiddenError("admins only")
    return user


def scoped_context(request: Request, access: Annotated[Access, Depends(current_access)]) -> ToolContext | None:
    """The tool context as the caller reads it; None when the app runs without one (tests)."""
    root: ToolContext | None = getattr(request.app.state, "tool_context", None)
    return root.scoped(access) if root is not None else None
