// POST /api/v1/god/direction-tokens/:tokenId/revocation {requestId}: the token's person or the organization owner (S) revokes a
// direction token (spec REQ-GOD-09; ADR-016 point 3; revision v0.26.8, T-GOD02-09). From then on the token is not valid: an act
// that carries it is not proposed or approved, and S may cancel a proposed act that carries it. 200 {status: revoked | unchanged,
// token_id, state: revoked, revoked_at}: a token already revoked answers unchanged. 404 with no reason for an unknown token and for
// anyone else, the same answer, so it does not disclose the token (`not_token_revoker`, which only a GOD act that names it sets aside). The refusal
// of a paired credential and of an agent account's credential (approval_needs_session) is T-CH01-01's (task row part 8).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { revokeDirectionToken } from "@/domain/godActs";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../../_lib";

type Ctx = { params: Promise<{ tokenId: string }> };

export const POST = (req: Request, ctx: Ctx) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req); const { tokenId } = await ctx.params;
  return NextResponse.json(await revokeDirectionToken(transitionClient(), { tokenId: requireUuid(tokenId, "tokenId"), actorId,
    requestId: requireUuid(b.requestId, "requestId") }));
});
