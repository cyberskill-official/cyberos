// POST /api/v1/admin/identities/:identityId/credentials {expiresAt, requestId} — S rotates the identity's credential: the old one
// ends at once and the new one is shown in this answer once (REQ-GOD-02; review round 2, N4: for a holder a `credential` entry, the
// holding unchanged; T-GOD02-02). 201 · 403 `god:not_owner` unless S (never set aside, T-GOD02-04a review round 1, H3) · 404 unknown identity · 422 retired, or no expiry in the future.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireExpiry, rotateCredential } from "@/domain/identities";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../../_lib";

type Ctx = { params: Promise<{ identityId: string }> };

export const POST = (req: Request, ctx: Ctx) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req); const { identityId } = await ctx.params;
  const r = await rotateCredential(transitionClient(), { identityId: requireUuid(identityId, "identityId"), expiresAt: requireExpiry(b.expiresAt),
    actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: 201, headers: { "cache-control": "no-store" } });
});
