// DELETE /devices/:id?requestId= — revoke own device; revocation is immediate on the next connector call.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { revokeDevice } from "@/domain/connector";
import { requireUuid } from "@/domain/membership";
import { actor, handle } from "../../../_lib";
export const DELETE = (req: Request, ctx: { params: Promise<{ deviceId: string }> }) => handle(req, async () => {
  const { deviceId } = await ctx.params; const actorId = await actor();
  return NextResponse.json(await revokeDevice(transitionClient(), requireUuid(deviceId, "deviceId"), actorId, requireUuid(new URL(req.url).searchParams.get("requestId"), "requestId")));
});
