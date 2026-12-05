// POST /api/v1/admin/identities/:identityId/retirement {requestId} — S retires a service identity: its credential ends and any
// holding of GOD with it, a revocation entry (REQ-GOD-01, REQ-GOD-02; T-GOD02-02). 200 · 403 `god:not_owner` unless S for an identity holding GOD (never set aside, T-GOD02-04a review round 1, H3), else `core:not_owner` · 404 unknown.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { retireIdentity } from "@/domain/identities";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../../_lib";

type Ctx = { params: Promise<{ identityId: string }> };

export const POST = (req: Request, ctx: Ctx) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req); const { identityId } = await ctx.params;
  return NextResponse.json(await retireIdentity(transitionClient(), { identityId: requireUuid(identityId, "identityId"), actorId,
    requestId: requireUuid(b.requestId, "requestId") }));
});
