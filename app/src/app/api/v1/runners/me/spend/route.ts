// POST /api/v1/runners/me/spend {usd, workItemId?, requestId}: the runner reports what it spent, before and after each model call
// (spec REQ-RUN-04; ADR-019 point 4; T-RUN01-01). The spending counts against the runner's caps and the organization's shared AI
// budget. The reader does not refuse this route while the runner is refused (_lib.ts RUNNER_CHECK_EXEMPT): a lost report would
// let the runner spend past its caps.
// - 200 {status: recorded, may_write, refusal, runner}. `refusal` is the runner's refusal after the report, null when it may go on.
// - 403 `agent:runner_spend_refused` for a report above the runner's daily cap, after a cap is reached, or while a cap is not set.
//   The report is recorded as refused (runner_spend_refused) and does not count against the caps or the shared budget.
// - 422 `core:input_shape` for an amount below 0 or above 100000. 404 for an actor that has no runner, or a work item not of its
//   agent account.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { AGENT_CODES } from "@/domain/agents";
import { DomainError } from "@/domain/errors";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";
import { reportRunnerSpend } from "../../_runners";

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  if (typeof b.usd !== "number" || !Number.isFinite(b.usd)) throw new DomainError("UNPROCESSABLE", "usd must be a number of USD");
  const answer = await reportRunnerSpend(transitionClient(), { usd: b.usd,
    workItemId: b.workItemId == null ? null : requireUuid(b.workItemId, "workItemId"), actorId,
    requestId: requireUuid(b.requestId, "requestId") });
  // the refused report is already recorded: the function's transaction committed it before this answer
  if (answer.status === "refused") throw new DomainError("FORBIDDEN", `[agent:runner_spend_refused] ${AGENT_CODES.runner_spend_refused}`);
  return NextResponse.json(answer);
});
