// POST /api/v1/god/direction-tokens {identityId, sessionId, expiresAt?, requestId}: the person who answers for a service identity,
// or the organization owner (S), makes a direction token for one session of that identity, which is not marked unattended (spec
// SPEC v0.18 REQ-GOD-09; ADR-016 point 3; T-GOD02-03): the agent's acts in that session carry it and wait for this person's
// approval. 201 {status: created, token_id, identity_id, session_id, expires_at, token}: the token is shown in this answer once and
// never again (a replayed request answers without it); without expiresAt it lasts an hour. 403 `core:not_admitted` for anyone but
// an admitted person, a service identity included; 403 `core:not_owner` for an admitted person who neither answers for the identity
// nor is S (interim, review round 1, M4); 404 for an unknown or retired identity; 422 for an identity marked unattended, a session
// id that is not 1 to 200 plain characters, or an expiry in the past.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { DomainError } from "@/domain/errors";
import { createDirectionToken, directionExpiry } from "@/domain/godActs";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../_lib";

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  if (typeof b.sessionId !== "string") throw new DomainError("UNPROCESSABLE", "sessionId must name the agent's session");
  const r = await createDirectionToken(transitionClient(), { identityId: requireUuid(b.identityId, "identityId"), sessionId: b.sessionId,
    expiresAt: directionExpiry(b.expiresAt), actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: 201, headers: { "cache-control": "no-store" } });
});
