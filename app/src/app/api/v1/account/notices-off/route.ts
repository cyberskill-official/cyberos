// POST /api/v1/account/notices-off {requestId} - the signed-in person turns their own email notices off (REQ-DAY-05, REQ-MOD-02;
// revision v0.26.8, T-STATE02-05, AC-100). The route is the core's, so it answers also while SDD is off. It takes no person identifier
// and no value: the actor is the signed-in person, and any other field is ignored. It cannot turn notices on: PUT /api/v1/me/notices
// does, and that route is SDD's. 200 `set` or `unchanged` · 401 · 403 `core:not_admitted` · 422.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { turnNoticesOff } from "@/domain/notices";
import { actor, handle, json } from "../../../_lib";

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  return NextResponse.json(await turnNoticesOff(transitionClient(), { actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
