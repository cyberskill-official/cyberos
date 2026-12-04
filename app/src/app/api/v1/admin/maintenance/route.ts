// POST /api/v1/admin/maintenance {active, reason?, requestId} — S starts (reason required) or ends recovery: while a window is open
// every write function refuses and every route answers a write 503 (spec section 13 "Recovery in progress", DEC-126). 403 unless S.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { setMaintenance } from "@/domain/maintenance";
import { actor, handle, json } from "../../../_lib";

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  return NextResponse.json(await setMaintenance(transitionClient(), { active: b.active, reason: b.reason, actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
