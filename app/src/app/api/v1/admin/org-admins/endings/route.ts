// POST /api/v1/admin/org-admins/endings {userId, requestId} — S ends a current S's role; never the last one (REQ-DIST-07). 403 unless S.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { endOrgAdmin, requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";

export const POST = (req: Request) => handle(async () => {
  const actorId = await actor(); const b = await json(req);
  const r = await endOrgAdmin(transitionClient(), { userId: requireUuid(b.userId, "userId"), actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: 200 });
});
