// POST /api/v1/reviews/:reviewId/findings/:seq/resolutions {resolution, requestId} — resolves one finding of a Gate 1 review
// (T-PILOT01-03, AC-50, REQ-J03-06): by its raiser or the approver, recorded once with actor and time. 201 · 401 · 403 · 404 · 422.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { DomainError } from "@/domain/errors";
import { requireText, requireUuid } from "@/domain/membership";
import { resolveReviewFinding } from "@/domain/packages";
import { actor, handle, json } from "../../../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ reviewId: string; seq: string }> }) => handle(req, async () => {
  const { reviewId, seq } = await ctx.params; const actorId = await actor(); const b = await json(req);
  if (!/^[1-9][0-9]{0,5}$/.test(seq)) throw new DomainError("NOT_FOUND");
  const r = await resolveReviewFinding(transitionClient(), { reviewId: requireUuid(reviewId, "reviewId"), seq: Number(seq),
    resolution: requireText(b.resolution, "resolution", 2000), actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: 201 });
});
