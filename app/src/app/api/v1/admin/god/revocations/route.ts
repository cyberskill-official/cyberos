// POST /api/v1/admin/god/revocations {userId, requestId} — S revokes GOD; recorded overrides stay (REQ-ACC-05). 403 unless S.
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
