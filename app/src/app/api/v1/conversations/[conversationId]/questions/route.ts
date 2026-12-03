// POST /api/v1/conversations/:id/questions {text, source?, requestId} — queue a clarification question.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { askQuestion, requireSource } from "@/domain/discovery";
import { requireText, requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ conversationId: string }> }) => handle(req, async () => {
  const { conversationId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  const r = await askQuestion(transitionClient(), { conversationId, text: requireText(b.text, "text", 2000), source: requireSource(b.source), actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: 201 });
});
