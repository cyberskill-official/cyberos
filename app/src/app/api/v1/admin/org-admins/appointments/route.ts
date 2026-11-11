// POST /api/v1/admin/org-admins/appointments {userId, requestId} — S appoints an admitted user as S (REQ-DIST-07). 403 unless S.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { appointOrgAdmin, requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";

export const POST = (req: Request) => handle(async () => {
  const actorId = await actor(); const b = await json(req);
  const r = await appointOrgAdmin(transitionClient(), { userId: requireUuid(b.userId, "userId"), actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: r.status === "appointed" ? 201 : 200 });
});
