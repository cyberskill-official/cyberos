// GET /api/v1/handoffs/:id/verify — may work continue from this handoff? Current approved revision, active authorization, no later
// handoff (REQ-HND-02). Members only; grants nothing.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { verifyHandoff } from "@/domain/handoffs";
import { requireUuid } from "@/domain/membership";
import { actor, handle } from "../../../../_lib";
export const GET = (req: Request, ctx: { params: Promise<{ handoffId: string }> }) => handle(req, async () => {
  const { handoffId: raw } = await ctx.params; const actorId = await actor(); const handoffId = requireUuid(raw, "handoffId");
  return NextResponse.json(await verifyHandoff(transitionClient(), handoffId, actorId));
});
