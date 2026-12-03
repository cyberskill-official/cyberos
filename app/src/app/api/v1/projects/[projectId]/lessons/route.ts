// POST /api/v1/projects/:id/lessons {packageId?, revisionId?, text, requestId} — a lesson is a proposal, never an edit (C-13).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { recordLesson } from "@/domain/exports";
import { requireText, requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ projectId: string }> }) => handle(req, async () => {
  const { projectId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  return NextResponse.json(await recordLesson(transitionClient(), { projectId, packageId: b.packageId == null ? null : requireUuid(b.packageId, "packageId"), revisionId: b.revisionId == null ? null : requireUuid(b.revisionId, "revisionId"), text: requireText(b.text, "text", 5000), actorId, requestId: requireUuid(b.requestId, "requestId") }), { status: 201 });
});
