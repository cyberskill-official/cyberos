// DELETE /connect/credentials/:id?requestId= - the person or S revokes a paired credential (T-CH01-02; spec REQ-CH-03; ADR-017
// point 2). revoke_paired_credential decides and refuses (migration 0173): a credential that does not exist 404, an actor not
// admitted 403, an actor who is neither the credential's person nor S 404. The credential is refused at its next request.
// A bearer revokes only the credential that signs the request (the CLI's logout); any other target, and any service credential,
// is refused 403 [channel:credential_not_self] before the database is asked to revoke. This is the coordinator's reading M-4
// (pending:ch01-bearer-revoke): spec §2 row 89 names the browser session, and logout needs the revocation of the credential itself.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { DomainError } from "@/domain/errors";
import { channelRefusal } from "@/domain/channels";
import { requireUuid } from "@/domain/membership";
import { pairedCredentialIdOf, revokePairedCredential } from "@/domain/pairing";
import { actor, actorIsBearer, handle, signingPairedDigest } from "@/app/api/_lib";

export const DELETE = (req: Request, ctx: { params: Promise<{ credentialId: string }> }) => handle(req, async () => {
  const { credentialId } = await ctx.params; const actorId = await actor();
  const target = requireUuid(credentialId, "credentialId");
  if (actorIsBearer()) {
    const digest = signingPairedDigest();
    const self = digest ? await pairedCredentialIdOf(transitionClient(), digest) : null;
    if (self !== target) throw new DomainError("FORBIDDEN", channelRefusal("credential_not_self"));
  }
  return NextResponse.json(await revokePairedCredential(transitionClient(), { credentialId: target, actorId,
    requestId: requireUuid(new URL(req.url).searchParams.get("requestId"), "requestId") }));
});
