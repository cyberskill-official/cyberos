// POST /api/v1/projects/:id/attachments  {sha256, size, mime, requestId} — stage an evidence attachment (spec section 7 step 1;
// architecture section 4 step 1; REC-AUDIT-004 F-052, DEC-120). 201 staged with a signed upload URL to the private bucket
// (the browser PUTs the bytes there directly) · 200 already bound to this project, with the actor's own upload that bound it (upload_id; null if another member's upload or none bound it; L-9) · 401 signed out ·
// 404 unknown project or not a current member · 422 bad digest, size over 100 MB or a type outside the allow-list. Nothing is evidence until bound.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { parseStage, stageAttachment } from "@/domain/attachments";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";

export const POST = (req: Request, ctx: { params: Promise<{ projectId: string }> }) => handle(req, async () => {
  const { projectId } = await ctx.params; const actorId = await actor();
  const r = await stageAttachment(transitionClient(), { projectId: requireUuid(projectId, "projectId"), ...parseStage(await json(req)), actorId });
  return NextResponse.json(r, { status: r.status === "staged" ? 201 : 200, headers: { "cache-control": "no-store" } });
});
