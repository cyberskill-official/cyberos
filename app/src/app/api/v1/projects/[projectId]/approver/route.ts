// POST /api/v1/projects/:id/approver — S appoints/replaces the approver (REQ-ACC-02). 403 unless S; 404; 422 not admitted.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { appointApprover, requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";

export const POST = (req: Request, ctx: { params: Promise<{ projectId: string }> }) => handle(req, async () => {
  const { projectId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  const r = await appointApprover(transitionClient(), { projectId, userId: requireUuid(b.userId, "userId"), actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r);
});
