// POST /api/v1/submissions/:id/independent-reviews {subjectSha256, reviewerKind, identity, examined, uploadId, requestId} — the
// approver of a one-person package records an independent review of this exact delivery version (spec REQ-TEAM-05, AC-81; ADR-013
// point 5; migration 0123). 201 · 401 · 403 not the approver · 404 unknown or not a member · 422 with reason not_one_person_case,
// independent_review_subject, independent_review_incomplete or independent_review_names_actor.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { parseIndependentReview, recordIndependentReview } from "@/domain/independentReviews";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ submissionId: string }> }) => handle(req, async () => {
  const { submissionId } = await ctx.params; const actorId = await actor();
  return NextResponse.json(await recordIndependentReview(transitionClient(), { kind: "delivery", subjectId: submissionId, actorId, ...parseIndependentReview(await json(req)) }), { status: 201 });
});
