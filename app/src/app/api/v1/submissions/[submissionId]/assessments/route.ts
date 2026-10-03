// POST /api/v1/submissions/:id/assessments {submissionSha256, criterionId, verdict, rationale, requestId} — a per-criterion
// assessment of one exact submission (T-GUI04-02, AC-16); re-assessing appends version n+1. 201 · 401 · 403 · 404 · 412 stale · 422.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { recordAssessment } from "@/domain/deliveries";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ submissionId: string }> }) => handle(async () => {
  const { submissionId } = await ctx.params; const actorId = await actor();
  return NextResponse.json(await recordAssessment(transitionClient(), submissionId, await json(req), actorId), { status: 201 });
});
