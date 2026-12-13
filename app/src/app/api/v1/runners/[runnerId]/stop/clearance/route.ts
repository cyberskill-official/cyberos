// POST /api/v1/runners/:runnerId/stop/clearance {requestId}: S clears the runner's stop switch (spec REQ-RUN-07, REQ-CH-06;
// ADR-019 point 4; T-RUN01-01). 200 {status: cleared | unchanged, runner}.
// - This is an approval (REQ-CH-06): the reader refuses any bearer 403 `channel:approval_needs_session`.
// - 404 for a person who does not read the runner. 403 `core:not_owner` for a project's approver.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../../_lib";
import { clearRunnerStop } from "../../../_runners";

type Ctx = { params: Promise<{ runnerId: string }> };

export const POST = (req: Request, ctx: Ctx) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req); const { runnerId } = await ctx.params;
  return NextResponse.json(await clearRunnerStop(transitionClient(), { runnerId: requireUuid(runnerId, "runnerId"), actorId,
    requestId: requireUuid(b.requestId, "requestId") }));
});
