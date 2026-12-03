// POST /api/v1/findings/:id/resolutions {status: resolved|reopened, rationale, requestId} — appends to the finding's history
// (T-GUI04-02, AC-16). 201 · 401 · 403 · 404 · 422 (bad body, or no change: already resolved / already open).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { resolveFinding } from "@/domain/deliveries";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ findingId: string }> }) => handle(req, async () => {
  const { findingId } = await ctx.params; const actorId = await actor();
  return NextResponse.json(await resolveFinding(transitionClient(), findingId, await json(req), actorId), { status: 201 });
});
