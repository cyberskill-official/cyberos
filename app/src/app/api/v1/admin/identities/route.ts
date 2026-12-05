// POST /api/v1/admin/identities {name, answerableUserId, unattended, expiresAt, requestId} — S registers a service identity
// (REQ-GOD-02; ADR-016 point 1; T-GOD02-02). 201 {status: registered, identity_id, credential_id, expires_at, credential}: the
// credential is shown in this answer once and never again (a replayed request answers without it). 403 `god:not_owner` unless S (never set aside, T-GOD02-04a review round 1, H3);
// 422 without a name, an answerable admitted person, the unattended mark or an expiry in the future.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { DomainError } from "@/domain/errors";
import { registerIdentity, requireExpiry } from "@/domain/identities";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../_lib";

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  if (typeof b.name !== "string") throw new DomainError("UNPROCESSABLE", "name the identity");
  if (typeof b.unattended !== "boolean") throw new DomainError("UNPROCESSABLE", "unattended must be true or false");
  const r = await registerIdentity(transitionClient(), { name: b.name, answerableUserId: requireUuid(b.answerableUserId, "answerableUserId"),
    unattended: b.unattended, expiresAt: requireExpiry(b.expiresAt), actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: 201, headers: { "cache-control": "no-store" } });
});
