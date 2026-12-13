// POST /api/v1/runners/:runnerId/stop {requestId}: the runner's stop switch (spec REQ-RUN-07; ADR-019 point 4; T-RUN01-01). S, or
// the approver of a project where the runner's agent account is a current member, sets it. 200 {status: stopped | unchanged,
// runner}. The runner's claims and writes are then refused `agent:runner_stopped`. Any channel: the stop does not widen authority.
// - 404 for a person who does not read the runner. 403 `agent:not_runner_manager` for the runner's own agent account.
// S clears the switch at POST /api/v1/runners/:runnerId/stop/clearance, an approval route of its own (REQ-CH-06).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";
import { setRunnerStop } from "../../_runners";

type Ctx = { params: Promise<{ runnerId: string }> };

export const POST = (req: Request, ctx: Ctx) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req); const { runnerId } = await ctx.params;
  return NextResponse.json(await setRunnerStop(transitionClient(), { runnerId: requireUuid(runnerId, "runnerId"), actorId,
    requestId: requireUuid(b.requestId, "requestId") }));
});
