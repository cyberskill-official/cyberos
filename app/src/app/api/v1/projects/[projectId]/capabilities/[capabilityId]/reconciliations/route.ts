// POST /api/v1/projects/:id/capabilities/:capabilityId/reconciliations {stateSha256, acceptedSubmissionId?, rationale, requestId} — the
// designated approver reconciles one exact overlap state (T-GUI04-04; AC-30), naming an already-accepted delivery when any exists.
// 201 reconciled · 401 · 403 not the approver · 404 capability unknown here · 412 state changed · 422 no open overlap, unaccepted, bad body.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { reconcileCapability } from "@/domain/capabilities";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ projectId: string; capabilityId: string }> }) => handle(req, async () => {
  const { projectId, capabilityId } = await ctx.params; const actorId = await actor();
  return NextResponse.json(await reconcileCapability(transitionClient(), requireUuid(projectId, "projectId"), decodeURIComponent(capabilityId), await json(req), actorId), { status: 201 });
});
