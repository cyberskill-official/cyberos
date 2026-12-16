// POST /api/v1/work-items/:workItemId/report {state, progress?, requestId}: the runner reports a work item it holds, under its agent
// account's credential (spec REQ-RUN-01, REQ-RUN-07; T-RUN01-01). The state is working, waiting_on_request, done or stopped
// (migration 0208). The lease is renewed; done and stopped end it.
// - 200 {status: <the new state>, work_item}.
// - 403 with the runner's refusal (agent:runner_stopped and the others), from the reader or the function.
// - 409 `agent:lease_lost` when the runner no longer holds the work item, with work_item_state (the item's state now) and
//   current_member (whether the agent account is still a current member of the project). 404 for a work item not of its agent
//   account.
// - 422 `core:input_shape` for another state or a progress over 4000 characters.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { DomainError } from "@/domain/errors";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";
import { reportWorkItem } from "../../../runners/_runners";

type Ctx = { params: Promise<{ workItemId: string }> };

export const POST = (req: Request, ctx: Ctx) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req); const { workItemId } = await ctx.params;
  if (typeof b.state !== "string") throw new DomainError("UNPROCESSABLE", "state must be text");
  if (b.progress != null && typeof b.progress !== "string") throw new DomainError("UNPROCESSABLE", "progress must be text");
  return NextResponse.json(await reportWorkItem(transitionClient(), { workItemId: requireUuid(workItemId, "workItemId"), state: b.state,
    progress: (b.progress as string | null | undefined) ?? null, actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
