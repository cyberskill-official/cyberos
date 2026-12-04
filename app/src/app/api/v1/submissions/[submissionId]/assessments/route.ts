// POST /api/v1/submissions/:id/assessments {submissionSha256, criterionId, verdict, rationale, requestId} — a per-criterion
// assessment of one exact submission (T-GUI04-02, AC-16); re-assessing appends version n+1. 201 · 401 · 403 · 404 · 412 stale · 422.
// 403 also when the caller is not the project's current evidence reviewer, or is the approver, a declared contributor or the submitter
// of this delivery, or when no evidence reviewer is designated (REQ-ACC-07, AC-41; T-EVID01-05, migration 0027).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { recordAssessment } from "@/domain/deliveries";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ submissionId: string }> }) => handle(req, async () => {
  const { submissionId } = await ctx.params; const actorId = await actor();
  return NextResponse.json(await recordAssessment(transitionClient(), submissionId, await json(req), actorId), { status: 201 });
});
