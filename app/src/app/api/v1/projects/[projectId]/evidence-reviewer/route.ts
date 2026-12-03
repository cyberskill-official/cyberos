// GET  /api/v1/projects/:id/evidence-reviewer — the current evidence reviewer and the designation history (members only; 404 otherwise).
// POST /api/v1/projects/:id/evidence-reviewer {userId, requestId} — S designates or replaces the project's evidence reviewer
// (REQ-ACC-07, DEC-073; T-EVID01-05). 200 designated/unchanged · 401 · 403 not S (the approver and members are refused) · 404 ·
// 422 not admitted, not a current member, or the approver.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { designateEvidenceReviewer, evidenceReviewerHistory, requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";
type Ctx = { params: Promise<{ projectId: string }> };
export const GET = (req: Request, ctx: Ctx) => handle(req, async () => {
  const { projectId } = await ctx.params;
  return NextResponse.json(await evidenceReviewerHistory(transitionClient(), projectId, await actor()), { headers: { "cache-control": "no-store" } });
});
export const POST = (req: Request, ctx: Ctx) => handle(req, async () => {
  const { projectId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  return NextResponse.json(await designateEvidenceReviewer(transitionClient(), { projectId, userId: requireUuid(b.userId, "userId"), actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
