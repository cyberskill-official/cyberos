// POST /api/v1/packages/:id/authorization {state: active|paused, reason?, requestId} — A only (AC-13).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { DomainError } from "@/domain/errors";
import { requireUuid } from "@/domain/membership";
import { setAuthorization } from "@/domain/packages";
import { AUTHORIZATION_STATES, inSet } from "@/domain/valueSets";
import { actor, handle, json } from "../../../../_lib";
export const POST = (req: Request, ctx: { params: Promise<{ packageId: string }> }) => handle(req, async () => {
  const { packageId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  if (!inSet(AUTHORIZATION_STATES, b.state)) throw new DomainError("UNPROCESSABLE", "state must be active or paused");
  return NextResponse.json(await setAuthorization(transitionClient(), { packageId, state: b.state, reason: typeof b.reason === "string" ? b.reason : null, actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
