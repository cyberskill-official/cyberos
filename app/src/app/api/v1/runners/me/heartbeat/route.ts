// POST /api/v1/runners/me/heartbeat {requestId}: the runner reports that it lives, every minute (spec REQ-RUN-05, REQ-RUN-07;
// ADR-019 point 4; T-RUN01-01). Each work item it still holds gets a new 15-minute lease.
// - 200 {status: renewed, runner}. 403 with the runner's write refusal (runner_write_refusal). 404 for an actor that has no runner.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";
import { heartbeatRunner } from "../../_runners";

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  return NextResponse.json(await heartbeatRunner(transitionClient(), { actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
