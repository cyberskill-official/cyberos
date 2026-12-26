// DELETE /api/v1/projects/:id/members/:userId?requestId=… — A removes a member (future access only; attribution kept).
// 403 unless current A; 422 if the user is the current approver.
// The route serves two roles, so it is no approval route. An approver who is not the organization owner uses it with a credential as in the
// browser. The act of the organization owner, who can also be the approver, is done only in the browser: remove_member refuses it on each
// other channel with 403 `channel:approval_needs_session` (REQ-CH-06; T-V047-01).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { removeMember, requireUuid } from "@/domain/membership";
import { actor, handle } from "../../../../../_lib";

export const DELETE = (req: Request, ctx: { params: Promise<{ projectId: string; userId: string }> }) => handle(req, async () => {
  const { projectId, userId } = await ctx.params; const actorId = await actor();
  const requestId = requireUuid(new URL(req.url).searchParams.get("requestId"), "requestId");
  const r = await removeMember(transitionClient(), { projectId, userId: requireUuid(userId, "userId"), actorId, requestId });
  return NextResponse.json(r);
});
