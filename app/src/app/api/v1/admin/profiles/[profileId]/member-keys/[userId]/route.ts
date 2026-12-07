// DELETE /api/v1/admin/profiles/:id/member-keys/:userId {requestId} — S removes one member's key for a profile, to answer a suspected
// compromise, recorded with the cause removed_by_s (T-KEYS01-06; REQ-KEY-10, AC-74). 200 removed or none · 403 `core:not_admitted` (not admitted) or `core:not_key_owner` ·
// 503 `core:key_unavailable` (no key-encryption key configured; checked after the authority, DEC-416) · 404 · 422. The answer is the slot's state and time, never a key.
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { keyAnswer, noAddressKey, removeKey } from "@/domain/keys";
import { actor, handle, json } from "../../../../../../_lib";

export const DELETE = (req: Request, ctx: { params: Promise<{ profileId: string; userId: string }> }) => handle(req, async () => {
  noAddressKey(req);
  const { profileId, userId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  return keyAnswer(await removeKey(transitionClient(), { profileId: requireUuid(profileId, "profileId"), ownerKind: "member", ownerUser: requireUuid(userId, "userId"),
    cause: "removed_by_s", actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
