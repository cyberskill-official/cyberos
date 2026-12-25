// POST /api/v1/admin/god/revocations {userId, requestId} — S revokes GOD from a person or a service identity, one revocation entry;
// recorded overrides stay (REQ-ACC-05; REQ-GOD-01). S's own holding as S ends when S changes, or when a GOD act revokes it. 403 `not_owner` unless S.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { revokeGod } from "@/domain/god";
import { actor, handle, json } from "../../../../_lib";

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  const r = await revokeGod(transitionClient(), { userId: requireUuid(b.userId, "userId"), actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: 200 });
});
