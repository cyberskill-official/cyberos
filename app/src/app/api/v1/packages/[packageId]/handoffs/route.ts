// GET /api/v1/packages/:id/handoffs — the package's handoffs, newest first, each with its verification now (members).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { packageHandoffs } from "@/domain/handoffs";
import { actor, handle } from "../../../../_lib";
export const GET = (req: Request, ctx: { params: Promise<{ packageId: string }> }) => handle(req, async () => {
  const { packageId } = await ctx.params; const actorId = await actor();
  return NextResponse.json(await packageHandoffs(transitionClient(), packageId, actorId));
});
