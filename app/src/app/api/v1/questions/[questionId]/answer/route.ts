// POST /api/v1/questions/:id/answer {text, requestId} — only the current question can be answered (422 otherwise).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { answerQuestion } from "@/domain/discovery";
import { requireText, requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ questionId: string }> }) => handle(req, async () => {
  const { questionId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  return NextResponse.json(await answerQuestion(transitionClient(), { questionId, text: requireText(b.text, "text", 10000), actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
