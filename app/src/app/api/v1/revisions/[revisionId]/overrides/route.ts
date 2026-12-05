// POST /api/v1/revisions/:id/overrides {projectId, rule, subjectSha256, rationale, requestId} — a current GOD holder records an
// override of a process rule on this exact revision (REQ-J05-04; AC-34 visible, AC-35 refusals). 403 unless G; 404 not a member.
// Since T-GOD02-04a (revision v0.26.5; review round 1, H1) the override is a GOD act with the statement: this route proposes the
// act (operation record_override on the project, the rule as its code) and answers 201 with the statement and its digest; the
// override is recorded when the act's approver approves it (POST /api/v1/god/acts/:id/approval).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireText, requireUuid } from "@/domain/membership";
import { requireSha } from "@/domain/packages";
import { requireRule } from "@/domain/god";
import { proposeOverride } from "@/domain/godActs";
import { actor, handle, json } from "../../../../_lib";

export const POST = (req: Request, ctx: { params: Promise<{ revisionId: string }> }) => handle(req, async () => {
  const { revisionId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  const r = await proposeOverride(transitionClient(), {
    projectId: requireUuid(b.projectId, "projectId"), rule: requireRule(b.rule), subjectKind: "revision", subjectId: revisionId,
    subjectSha256: requireSha(b.subjectSha256), rationale: requireText(b.rationale, "rationale", 4000), actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: 201 });
});
