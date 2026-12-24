// DELETE /api/v1/account/keys {profileId, requestId} - the signed-in person removes their own key for a cloud profile (REQ-KEY-03,
// REQ-MOD-02; revision v0.26.8, T-STATE02-05, AC-100). The route is the core's, so it answers also while SDD is off; it saves no key.
// It makes the same checks as DELETE /api/v1/keys, which is SDD's: the owner is always the signed-in person, a query string is
// refused, and remove_provider_key checks the admission and the key's owner. 200 · 401 · 403 `core:not_admitted` ·
// 503 `core:key_unavailable` (no key-encryption key configured) · 422.
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { keyAnswer, noAddressKey, removeKey } from "@/domain/keys";
import { actor, handle, json } from "../../../_lib";

export const DELETE = (req: Request) => handle(req, async () => {
  noAddressKey(req);
  const actorId = await actor(); const b = await json(req);
  return keyAnswer(await removeKey(transitionClient(), { profileId: requireUuid(b.profileId, "profileId"), ownerKind: "member", ownerUser: actorId,
    cause: "removed_by_owner", actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
