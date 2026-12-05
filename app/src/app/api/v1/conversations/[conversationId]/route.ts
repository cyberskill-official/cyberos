// GET /api/v1/conversations/:id — the one current question, remaining count, visible assumptions.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { currentQuestion } from "@/domain/discovery";
import { actor, handle } from "../../../_lib";
export const GET = (req: Request, ctx: { params: Promise<{ conversationId: string }> }) => handle(req, async () => {
  const { conversationId } = await ctx.params;
  return NextResponse.json(await currentQuestion(transitionClient(), conversationId, await actor()), { headers: { "cache-control": "no-store" } });
});
