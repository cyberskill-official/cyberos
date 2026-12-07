// POST /api/v1/keys {profileId, key, requestId} — the signed-in person saves or replaces their own key for a cloud profile that
// allows member keys; DELETE {profileId, requestId} — they remove it (T-KEYS01-03; REQ-KEY-03, REQ-KEY-07, REQ-KEY-08; ADR-010
// point 3). The owner is always the session's actor: no body field names another person, so nobody saves, replaces or removes
// another person's key here. The key arrives once, in this body, never in the address; it is encrypted before it reaches the
// database and never returned: the answer is the slot's state and time. 200 · 401 · 403 `core:not_admitted` (not admitted) ·
// 403 `core:member_keys_not_allowed` · 503 `core:key_unavailable` (no key-encryption key configured; checked after the authority, DEC-416) · 404 · 422.
// With no key-encryption key, a save on a profile that does not allow member keys answers 503, not 403 `core:member_keys_not_allowed`.
// The application reads member_keys_allowed only inside the key functions. Those functions do not run then (review round 3, L-1).
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { keyAnswer, noAddressKey, removeKey, requireKeyShape, saveKey } from "@/domain/keys";
import { actor, handle, json } from "../../_lib";

export const POST = (req: Request) => handle(req, async () => {
  noAddressKey(req);
  const actorId = await actor(); const b = await json(req);
  return keyAnswer(await saveKey(transitionClient(), { profileId: requireUuid(b.profileId, "profileId"), ownerKind: "member", key: requireKeyShape(b.key),
    actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
export const DELETE = (req: Request) => handle(req, async () => {
  noAddressKey(req);
  const actorId = await actor(); const b = await json(req);
  return keyAnswer(await removeKey(transitionClient(), { profileId: requireUuid(b.profileId, "profileId"), ownerKind: "member", ownerUser: actorId,
    cause: "removed_by_owner", actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
