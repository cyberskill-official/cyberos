// POST /api/v1/work-items/:workItemId/stop {requestId}: S, or the project's approver, stops a work item that is not done (spec
// REQ-RUN-07; T-RUN01-01). The runner that holds it loses it. 200 {status: stopped | unchanged, work_item}.
// - 404 for a person who does not read the work item. 403 `agent:not_runner_manager` for its agent account.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";
import { stopWorkItem } from "../../../runners/_runners";

type Ctx = { params: Promise<{ workItemId: string }> };

export const POST = (req: Request, ctx: Ctx) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req); const { workItemId } = await ctx.params;
  return NextResponse.json(await stopWorkItem(transitionClient(), { workItemId: requireUuid(workItemId, "workItemId"), actorId,
    requestId: requireUuid(b.requestId, "requestId") }));
});
