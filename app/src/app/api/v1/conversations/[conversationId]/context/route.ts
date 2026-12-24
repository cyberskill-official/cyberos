// POST /api/v1/conversations/:id/context {refType, refId, requestId} — only this project's references (404 otherwise). 201;
// status `unchanged` and the first selection when the same reference with the same content is selected already (T-STATE02-09).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireRefType, selectContext } from "@/domain/inference";
import { requireText, requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ conversationId: string }> }) => handle(req, async () => {
  const { conversationId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  const r = await selectContext(transitionClient(), { conversationId, refType: requireRefType(b.refType), refId: requireText(b.refId, "refId", 64), actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: 201 });
});
