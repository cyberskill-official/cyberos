// PUT /api/v1/me/notices {on, requestId} — the signed-in person turns their own email notices on or off (spec REQ-DAY-05, AC-78;
// ADR-012 point 2). The route takes no person identifier: the actor is the session's, and any other field is ignored. A person not
// admitted is refused 403 (set_notice_setting, migration 0137); an unchanged value answers unchanged.
// While SDD is off, POST /api/v1/account/notices-off turns them off (REQ-MOD-02).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { setNoticeSetting } from "@/domain/notices";
import { actor, handle, json } from "../../../_lib";

export const PUT = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  return NextResponse.json(await setNoticeSetting(transitionClient(), { on: b.on, actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
