// DELETE /api/v1/admin/projects/:projectId/members/:userId {requestId} — S removes a member on the project identifier, without
// membership, a removal that lowers the case the current members make included (spec REQ-TEAM-08, AC-82; ADR-013 point 9;
// remove_member_by_owner, migration 0124): the membership and any evidence-reviewer designation of that person end; attribution
// and every package's counted people stay. 200 removed or unchanged · 403 not_owner · 422 for the current approver · 404.
// It is an approval route (modules.ts approvals; REQ-CH-06, DEC-592; T-CH01-07): the reader refuses any bearer 403
// `[channel:approval_needs_session]`, and remove_member_by_owner refuses each channel but the session again.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { removeMemberByOwner, requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../../../_lib";

export const DELETE = (req: Request, ctx: { params: Promise<{ projectId: string; userId: string }> }) => handle(req, async () => {
  const { projectId, userId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  return NextResponse.json(await removeMemberByOwner(transitionClient(), { projectId: requireUuid(projectId, "projectId"), userId: requireUuid(userId, "userId"),
    actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
