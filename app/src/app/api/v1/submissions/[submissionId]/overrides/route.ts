// POST /api/v1/submissions/:id/overrides {projectId, rule, subjectSha256, rationale, requestId} — a current GOD holder proposes an
// override of a process rule on this exact delivered version (T-GOD-02b; REQ-J05-04; AC-34 visible, AC-35 refusals). Since T-GOD02-04a (revision v0.26.5;
// review rounds 1, H1, and 2, L-a) the override is a GOD act with the statement: this route proposes the act (operation
// record_override on the project, the rule as its code) and answers 201 proposed, with the statement and its digest, nothing
// recorded yet; or, for an unattended identity's act, applied at once under the standing statement, 200 applied with the result,
// as POST /api/v1/god/acts answers (review round 9, L2). A holder that is not a member of the project (an
// identity, or a person) gets an act that names C-06-membership too, so record_override's membership check is set aside (DEC-437; proposeOverride). 403 not a current GOD holder · 412 the project changed since its digest was read · 422 integrity rule or empty
// rationale. The override is recorded when the act's approver approves the statement (POST /api/v1/god/acts/:id/approval), which
// answers 404 for a subject not in the project, 412 for a digest that no longer matches the subject.
// For a current GOD holder the proposal makes the same two checks first (sm2-god-batch C-2): 404 for a subject not in the project and
// 412 for a digest that is not the subject's, and no act is proposed, since such an act could never apply.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireText, requireUuid } from "@/domain/membership";
import { requireSha } from "@/domain/packages";
import { requireRule } from "@/domain/god";
import { proposeOverride } from "@/domain/godActs";
import { actor, handle, json } from "../../../../_lib";

export const POST = (req: Request, ctx: { params: Promise<{ submissionId: string }> }) => handle(req, async () => {
  const { submissionId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  const r = await proposeOverride(transitionClient(), {
    projectId: requireUuid(b.projectId, "projectId"), rule: requireRule(b.rule), subjectKind: "delivery", subjectId: submissionId,
    subjectSha256: requireSha(b.subjectSha256), rationale: requireText(b.rationale, "rationale", 4000), actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: r.status === "proposed" ? 201 : 200 });
});
