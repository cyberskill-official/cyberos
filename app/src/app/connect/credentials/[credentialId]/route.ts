// DELETE /connect/credentials/:id?requestId= - the person or S revokes a paired credential (T-CH01-02; spec REQ-CH-03; ADR-017
// point 2). revoke_paired_credential decides and refuses (migration 0173): a credential that does not exist 404, an actor not
// admitted 403, an actor who is neither the credential's person nor S 404. The credential is refused at its next request. A
// paired credential may revoke itself through this route (the CLI's logout): a revocation is not an approval.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { revokePairedCredential } from "@/domain/pairing";
import { actor, handle } from "@/app/api/_lib";

export const DELETE = (req: Request, ctx: { params: Promise<{ credentialId: string }> }) => handle(req, async () => {
  const { credentialId } = await ctx.params; const actorId = await actor();
  return NextResponse.json(await revokePairedCredential(transitionClient(), { credentialId: requireUuid(credentialId, "credentialId"), actorId,
    requestId: requireUuid(new URL(req.url).searchParams.get("requestId"), "requestId") }));
});
