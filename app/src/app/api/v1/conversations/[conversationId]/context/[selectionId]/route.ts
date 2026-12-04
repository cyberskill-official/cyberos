// DELETE /api/v1/conversations/:id/context/:selectionId?requestId=…
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { deselectContext } from "@/domain/inference";
import { requireUuid } from "@/domain/membership";
import { actor, handle } from "../../../../../_lib";
export const DELETE = (req: Request, ctx: { params: Promise<{ conversationId: string; selectionId: string }> }) => handle(req, async () => {
  const { selectionId } = await ctx.params; const actorId = await actor();
  const requestId = requireUuid(new URL(req.url).searchParams.get("requestId"), "requestId");
  return NextResponse.json(await deselectContext(transitionClient(), { selectionId: requireUuid(selectionId, "selectionId"), actorId, requestId }));
});
