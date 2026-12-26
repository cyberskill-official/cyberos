// POST /api/v1/projects/:id/members - the project's current approver adds an admitted person or a current agent account, and the
// organization owner adds a current agent account to any project (REQ-AGT-02). 404 for an actor who is not a member (DEC-160), 403
// for a member who is not the approver, 422 for a person not admitted or a job identity, and 403 agent:account_not_current for an
// agent account that is retired or has no current credential.
// The route serves two roles, so it is no approval route. The approver uses it with a credential as in the browser. The organization
// owner's act, an agent account, is done only in the browser: add_member refuses it on each other channel with 403
// `channel:approval_needs_session` (REQ-CH-06, DEC-592; T-CH01-07).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { addMember, requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";

export const POST = (req: Request, ctx: { params: Promise<{ projectId: string }> }) => handle(req, async () => {
  const { projectId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  const r = await addMember(transitionClient(), { projectId, userId: requireUuid(b.userId, "userId"), actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: r.status === "added" ? 201 : 200 });
});
