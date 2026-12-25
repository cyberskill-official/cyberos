// POST /api/v1/admin/profiles/:id/member-keys {allowed, statementSha256?, requestId} — S allows member keys for one cloud profile, after
// reading the statement about members' own provider accounts (its SHA-256 as shown), or withdraws them, which removes every member
// key of that profile in the same change (T-KEYS01-02; REQ-KEY-02, AC-KEY-01, AC-74; DEC-300). 200 · 403 `core:not_owner` · 404 · 422.
// It is an approval route (modules.ts approvals; REQ-CH-06, DEC-592; T-CH01-07): the reader refuses any bearer 403
// `[channel:approval_needs_session]`, and set_member_keys refuses each channel but the session again.
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { keyAnswer, setMemberKeys } from "@/domain/keys";
import { actor, handle, json } from "../../../../../_lib";

export const POST = (req: Request, ctx: { params: Promise<{ profileId: string }> }) => handle(req, async () => {
  const { profileId } = await ctx.params; const actorId = await actor(); const b = await json(req);
  return keyAnswer(await setMemberKeys(transitionClient(), { profileId: requireUuid(profileId, "profileId"), allowed: b.allowed, statementSha256: b.statementSha256,
    actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
