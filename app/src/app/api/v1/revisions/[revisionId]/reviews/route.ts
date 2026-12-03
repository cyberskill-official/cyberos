// POST /api/v1/revisions/:id/reviews {subjectSha256, examined, findings?, blocking?, requestId} — RV review of the exact subject (C-11).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireText, requireUuid } from "@/domain/membership";
import { recordReview, requireSha } from "@/domain/packages";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ revisionId: string }> }) => handle(req, async () => {
  const { revisionId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  const r = await recordReview(transitionClient(), { revisionId, subjectSha256: requireSha(b.subjectSha256), examined: requireText(b.examined, "examined", 10000),
    findings: Array.isArray(b.findings) ? b.findings : [], blocking: Number.isInteger(b.blocking) ? (b.blocking as number) : 0, actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: 201 });
});
