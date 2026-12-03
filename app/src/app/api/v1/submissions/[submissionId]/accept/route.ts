// POST /api/v1/submissions/:id/accept {submissionSha256, requestId, overrideId?, generatedScope} — Gate 2 (spec §6; AC-10/14/16/17/18):
// 200 accepted · 409 already decided (returns the existing decision) · 401 · 403 not the current designated approver · 404 ·
// 412 stale digest, superseded revision (AC-14), not the latest version (AC-17) or override digest mismatch · 422 acceptance blockers,
// review required (C-11), missing attribution, or an override on another subject / for a rule Gate 2 does not check. overrideId
// (T-GOD-02b): a recorded GOD override on this exact delivered version standing in for C-11 (review) or C-12 (evidence sufficiency).
// generatedScope (T-EVID01-01, AC-42; required): {applies, changedUnits, coverageVersion, contractId?, runManifestId?} — the units the
// delivery changes and the coverage-inventory version checked; when a changed unit is generated scope, the generation contract and the
// independently assessed regeneration run for the exact delivered output. 422 when silent, without the version, contradicting the
// inventory or without a sufficient proof (unless a C-12 override on this version is cited) · 412 when the inventory changed since.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { gate2Accept } from "@/domain/deliveries";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ submissionId: string }> }) => handle(req, async () => {
  const { submissionId } = await ctx.params; const actorId = await actor();
  const r = await gate2Accept(transitionClient(), submissionId, await json(req), actorId);
  return NextResponse.json(r, { status: r.status === "already_decided" ? 409 : 200 });
});
