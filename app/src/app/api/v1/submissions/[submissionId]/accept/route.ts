// POST /api/v1/submissions/:id/accept {submissionSha256, requestId} — Gate 2 (spec §6; AC-10/14/16/17/18):
// 200 accepted · 409 already decided (returns the existing decision) · 401 · 403 not the current designated approver · 404 ·
// 412 stale digest, superseded revision (AC-14) or not the latest version (AC-17) · 422 acceptance blockers or review required (C-11).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { gate2Accept } from "@/domain/deliveries";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ submissionId: string }> }) => handle(async () => {
  const { submissionId } = await ctx.params; const actorId = await actor();
  const r = await gate2Accept(transitionClient(), submissionId, await json(req), actorId);
  return NextResponse.json(r, { status: r.status === "already_decided" ? 409 : 200 });
});
