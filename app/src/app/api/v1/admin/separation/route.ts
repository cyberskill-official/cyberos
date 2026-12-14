// PUT /api/v1/admin/separation {required, requestId} — S turns "Require full separation" on or off (spec REQ-TEAM-07, AC-TEAM-06;
// ADR-013 point 8): each change one history row with actor and time; an unchanged value answers unchanged and writes nothing.
// Anyone but S is refused 403 with reason team:not_owner (set_full_separation, migration 0122).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { setFullSeparation } from "@/domain/team";
import { actor, handle, json } from "../../../_lib";

export const PUT = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  return NextResponse.json(await setFullSeparation(transitionClient(), { required: b.required, actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
