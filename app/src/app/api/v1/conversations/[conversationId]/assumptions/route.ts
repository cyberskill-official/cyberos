// POST /api/v1/conversations/:id/assumptions {text, source?, requestId}
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { recordAssumption, requireSource } from "@/domain/discovery";
import { requireText, requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ conversationId: string }> }) => handle(req, async () => {
  const { conversationId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  const r = await recordAssumption(transitionClient(), { conversationId, text: requireText(b.text, "text", 2000), source: requireSource(b.source), actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: 201 });
});
