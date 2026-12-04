// POST /api/v1/projects/:id/conversations {draftId, intent, requestId} — member-only.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { startConversation } from "@/domain/discovery";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ projectId: string }> }) => handle(req, async () => {
  const { projectId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  const r = await startConversation(transitionClient(), { projectId, draftId: requireUuid(b.draftId, "draftId"), intent: typeof b.intent === "string" ? b.intent : "", actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: 201 });
});
