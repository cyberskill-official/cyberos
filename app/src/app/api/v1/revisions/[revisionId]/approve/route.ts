// POST /api/v1/revisions/:id/approve {subjectSha256, requestId, overrideId?, rationale? (one line, REQ-J03-07)} — Gate 1 (architecture §3):
// 200 approved · 403 not current approver · 412 stale subject / newer approved revision / override digest mismatch ·
// 422 not ready, review required, unresolved blocking findings, a rationale of more than one line, override on another subject or for a rule this gate does not check ·
// 409 already decided (returns the existing decision). overrideId: a recorded GOD override on this exact digest that stands in
// for the C-11 review or the C-10 readiness condition (REQ-J05-04, T-GOD-02); the verdict names it (AC-34).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { gate1Approve, optionalRationale, requireSha } from "@/domain/packages";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ revisionId: string }> }) => handle(req, async () => {
  const { revisionId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  const overrideId = b.overrideId == null || b.overrideId === "" ? null : requireUuid(b.overrideId, "overrideId");
  const r = await gate1Approve(transitionClient(), { revisionId, subjectSha256: requireSha(b.subjectSha256), actorId, requestId: requireUuid(b.requestId, "requestId"), overrideId, rationale: optionalRationale(b.rationale) });
  return NextResponse.json(r, { status: r.status === "already_decided" ? 409 : 200 });
});
