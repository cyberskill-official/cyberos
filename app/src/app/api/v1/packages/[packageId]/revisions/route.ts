// POST /api/v1/packages/:id/revisions {predecessorId?, content, requestId} — a new immutable revision (C-13).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { createRevision, requireContent } from "@/domain/packages";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ packageId: string }> }) => handle(req, async () => {
  const { packageId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  const r = await createRevision(transitionClient(), { packageId, predecessorId: b.predecessorId == null ? null : requireUuid(b.predecessorId, "predecessorId"), content: requireContent(b.content), actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: 201 });
});
