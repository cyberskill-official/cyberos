// POST /api/v1/god/direction-tokens {identityId, sessionId, expiresAt?, requestId}: the person who answers for a service identity,
// or the organization owner (S), makes a direction token for one session of that identity, which is not marked unattended (spec
// SPEC v0.18 REQ-GOD-09; ADR-016 point 3; T-GOD02-03): the agent's acts in that session carry it and wait for this person's
// approval. 201 {status: created, token_id, identity_id, session_id, expires_at, token}: the token is shown in this answer once and
// never again (a replayed request answers without it); without expiresAt it lasts an hour. 403 `direction_not_admitted` for anyone
// but an admitted person, a service identity included; 404 with no reason for an unknown or retired identity, and for an admitted
// person who neither answers for the identity nor is S, the same answer, so it does not disclose that the identity exists (ADR-016
// point 3; v0.26.3, DEC-370); 422 `identity_unattended` for an identity marked unattended, and 422 for a session id that is not 1
// to 200 plain characters or an expiry in the past. No GOD act sets its refusals aside, except
// the two that the next paragraph names. The god: codes are god.ts's; before v0.26.7 the first answered `core:not_admitted`.
// {godAct?}: a used GOD act of operation create_direction_token, on the caller as its subject, with this expiry (revision v0.30, R7;
// spec REQ-GOD-11). It sets aside `channel:approval_needs_session` for a bearer and `direction_expiry_too_far` for an expiry past
// 90 days, each when the act names it. Only a request that names it passes a bearer here (_lib.ts).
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
    expiresAt: directionExpiry(b.expiresAt), actorId, requestId: requireUuid(b.requestId, "requestId"),
    ...(b.godAct !== undefined ? { godAct: requireUuid(b.godAct, "godAct") } : {}) });
  return NextResponse.json(r, { status: 201, headers: { "cache-control": "no-store" } });
});
