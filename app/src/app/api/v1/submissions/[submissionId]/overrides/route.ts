// POST /api/v1/submissions/:id/overrides {projectId, rule, subjectSha256, rationale, requestId} — a current GOD holder records an
// override of a process rule on this exact delivered version (T-GOD-02b; REQ-J05-04; AC-34 visible, AC-35 refusals). 201 recorded ·
// 403 unless G · 404 not a member or not in this project · 412 digest mismatch · 422 integrity rule or empty rationale.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireText, requireUuid } from "@/domain/membership";
import { requireSha } from "@/domain/packages";
import { recordOverride, requireRule } from "@/domain/god";
import { actor, handle, json } from "../../../../_lib";

export const POST = (req: Request, ctx: { params: Promise<{ submissionId: string }> }) => handle(req, async () => {
  const { submissionId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  const r = await recordOverride(transitionClient(), {
    projectId: requireUuid(b.projectId, "projectId"), rule: requireRule(b.rule), subjectKind: "delivery", subjectId: submissionId,
    subjectSha256: requireSha(b.subjectSha256), rationale: requireText(b.rationale, "rationale", 4000), actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: 201 });
});
