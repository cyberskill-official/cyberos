// POST /api/v1/submissions/:id/reviews {submissionSha256, examined, requestId} — another member's exact-subject review of a delivery
// the approver contributed to (C-11 at Gate 2, AC-10). 201 · 401 · 403 · 404 · 412 stale · 422 (approver as reviewer, nothing examined).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { recordSubmissionReview } from "@/domain/deliveries";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ submissionId: string }> }) => handle(req, async () => {
  const { submissionId } = await ctx.params; const actorId = await actor();
  return NextResponse.json(await recordSubmissionReview(transitionClient(), submissionId, await json(req), actorId), { status: 201 });
});
