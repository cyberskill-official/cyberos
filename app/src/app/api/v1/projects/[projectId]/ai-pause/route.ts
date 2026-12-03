// POST {paused: boolean, reason?, requestId} — A only (§13 paused state; manual workflow unaffected).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { setAiPause } from "@/domain/connector";
import { DomainError } from "@/domain/errors";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ projectId: string }> }) => handle(req, async () => {
  const { projectId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  if (typeof b.paused !== "boolean") throw new DomainError("UNPROCESSABLE", "paused must be a boolean");
  return NextResponse.json(await setAiPause(transitionClient(), projectId, b.paused, typeof b.reason === "string" ? b.reason : null, actorId, requireUuid(b.requestId, "requestId")));
});
