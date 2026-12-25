// DELETE /attestations/:id?requestId= — the device owner or S revokes an attestation; T2 claims on it lapse at once (migration 0029).
// The route serves two roles, so it is no approval route. The device owner uses it with a credential as in the browser. The act of S, on
// the device of another person, is done only in the browser: revoke_attestation refuses it on each other channel with 403
// `channel:approval_needs_session` (REQ-CH-06, REQ-AI-14; T-V047-01).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { revokeAttestation } from "@/domain/connector";
import { requireUuid } from "@/domain/membership";
import { actor, handle } from "../../../_lib";
export const DELETE = (req: Request, ctx: { params: Promise<{ attestationId: string }> }) => handle(req, async () => {
  const { attestationId } = await ctx.params; const actorId = await actor();
  return NextResponse.json(await revokeAttestation(transitionClient(), requireUuid(attestationId, "attestationId"), actorId, requireUuid(new URL(req.url).searchParams.get("requestId"), "requestId")));
});
