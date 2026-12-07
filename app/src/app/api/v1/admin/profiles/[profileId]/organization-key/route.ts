// POST /api/v1/admin/profiles/:id/organization-key {key, requestId} — S saves or replaces the organization's key for a cloud profile;
// DELETE {requestId} — S removes it (T-KEYS01-02; REQ-KEY-04, REQ-KEY-08, AC-74; ADR-010 point 3). The key arrives once, in this
// body, never in the address; it is encrypted before it reaches the database, written nowhere else, and never returned: the answer
// is the slot's state and time. 200 · 403 `core:not_admitted` (not admitted), else `core:not_owner` on a save or `core:not_key_owner` on a removal · 503 `core:key_unavailable` (no key-encryption key configured; checked after the authority, DEC-416) · 404 · 422.
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { keyAnswer, noAddressKey, removeKey, requireKeyShape, saveKey } from "@/domain/keys";
import { actor, handle, json } from "../../../../../_lib";

export const POST = (req: Request, ctx: { params: Promise<{ profileId: string }> }) => handle(req, async () => {
  noAddressKey(req);
  const { profileId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  return keyAnswer(await saveKey(transitionClient(), { profileId: requireUuid(profileId, "profileId"), ownerKind: "organization", key: requireKeyShape(b.key),
    actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
export const DELETE = (req: Request, ctx: { params: Promise<{ profileId: string }> }) => handle(req, async () => {
  noAddressKey(req);
  const { profileId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  return keyAnswer(await removeKey(transitionClient(), { profileId: requireUuid(profileId, "profileId"), ownerKind: "organization", ownerUser: null,
    cause: "removed_by_owner", actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
