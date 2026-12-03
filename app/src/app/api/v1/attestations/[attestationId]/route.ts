// DELETE /attestations/:id?requestId= — the device owner or S revokes an attestation; T2 claims on it lapse at once (migration 0029).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { revokeAttestation } from "@/domain/connector";
import { requireUuid } from "@/domain/membership";
import { actor, handle } from "../../../_lib";
export const DELETE = (req: Request, ctx: { params: Promise<{ attestationId: string }> }) => handle(req, async () => {
  const { attestationId } = await ctx.params; const actorId = await actor();
  return NextResponse.json(await revokeAttestation(transitionClient(), requireUuid(attestationId, "attestationId"), actorId, requireUuid(new URL(req.url).searchParams.get("requestId"), "requestId")));
});
