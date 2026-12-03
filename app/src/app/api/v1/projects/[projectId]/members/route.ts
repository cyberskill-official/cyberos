// POST /api/v1/projects/:id/members — A adds an already-admitted member to own project. 404 unless a current member (DEC-160), 403 a member who is not the current A; 422 not admitted.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { addMember, requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";

export const POST = (req: Request, ctx: { params: Promise<{ projectId: string }> }) => handle(req, async () => {
  const { projectId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  const r = await addMember(transitionClient(), { projectId, userId: requireUuid(b.userId, "userId"), actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: r.status === "added" ? 201 : 200 });
});
