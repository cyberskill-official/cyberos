// POST /api/v1/admin/god/grants {userId, requestId} — S grants GOD to an admitted human (REQ-ACC-05, DEC-045). 403 unless S.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { grantGod } from "@/domain/god";
import { actor, handle, json } from "../../../../_lib";

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  const r = await grantGod(transitionClient(), { userId: requireUuid(b.userId, "userId"), actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: r.status === "granted" ? 201 : 200 });
});
