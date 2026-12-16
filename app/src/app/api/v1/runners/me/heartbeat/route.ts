// POST /api/v1/runners/me/heartbeat {requestId}: the runner reports that it lives, every minute (spec REQ-RUN-05, REQ-RUN-07;
// ADR-019 point 4; T-RUN01-01; revision v0.33, DEC-531). Each work item it still holds gets a new 15-minute lease. The reader does
// not refuse this route while the runner is refused (_lib.ts RUNNER_CHECK_EXEMPT), and the database checks no runner refusal: so
// at a pause the runner keeps its work items. The heartbeat changes nothing else.
// - 200 {status: renewed, runner}, in every state of the runner. runner.write_refusals tells the runner that it is paused or
//   stopped, and runner.heard_from is true. 404 for an actor that has no runner.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";
import { heartbeatRunner } from "../../_runners";

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  return NextResponse.json(await heartbeatRunner(transitionClient(), { actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
