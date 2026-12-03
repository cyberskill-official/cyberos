// POST /api/v1/submissions/:id/findings {submissionSha256, severity, criterionId?, text, requestId} — a finding on one exact
// submission (T-GUI04-02, AC-16); a blocking finding blocks acceptance until resolved. 201 · 401 · 403 · 404 · 412 stale · 422.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { raiseFinding } from "@/domain/deliveries";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ submissionId: string }> }) => handle(req, async () => {
  const { submissionId } = await ctx.params; const actorId = await actor();
  return NextResponse.json(await raiseFinding(transitionClient(), submissionId, await json(req), actorId), { status: 201 });
});
