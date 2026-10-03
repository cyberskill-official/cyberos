// POST /api/v1/submissions/:id/accept {submissionSha256, requestId, overrideId?} — Gate 2 (spec §6; AC-10/14/16/17/18):
// 200 accepted · 409 already decided (returns the existing decision) · 401 · 403 not the current designated approver · 404 ·
// 412 stale digest, superseded revision (AC-14), not the latest version (AC-17) or override digest mismatch · 422 acceptance blockers,
// review required (C-11), missing attribution, or an override on another subject / for a rule Gate 2 does not check. overrideId
// (T-GOD-02b): a recorded GOD override on this exact delivered version standing in for C-11 (review) or C-12 (evidence sufficiency).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { gate2Accept } from "@/domain/deliveries";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ submissionId: string }> }) => handle(async () => {
  const { submissionId } = await ctx.params; const actorId = await actor();
  const r = await gate2Accept(transitionClient(), submissionId, await json(req), actorId);
  return NextResponse.json(r, { status: r.status === "already_decided" ? 409 : 200 });
});
