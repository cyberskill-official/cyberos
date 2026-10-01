// POST /api/v1/revisions/:id/approve {subjectSha256, requestId} — Gate 1 (architecture §3):
// 200 approved · 403 not current approver · 412 stale subject / newer approved revision · 422 not ready, review required,
// blocking findings · 409 already decided (returns the existing decision).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { gate1Approve, requireSha } from "@/domain/packages";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ revisionId: string }> }) => handle(async () => {
  const { revisionId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  const r = await gate1Approve(transitionClient(), { revisionId, subjectSha256: requireSha(b.subjectSha256), actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: r.status === "already_decided" ? 409 : 200 });
});
