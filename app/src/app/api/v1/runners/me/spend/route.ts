// POST /api/v1/runners/me/spend {usd, workItemId?, requestId}: the runner reports what it spent, before and after each model call
// (spec REQ-RUN-04; ADR-019 point 4; T-RUN01-01). The spending counts against the runner's caps and the organization's shared AI
// budget. The reader does not refuse this route while the runner is refused (_lib.ts RUNNER_CHECK_EXEMPT): a lost report would
// let the runner spend past its caps.
// - 200 {status: recorded, may_write, refusal, runner}. `refusal` is the runner's write refusal after the report. It is null when
//   the runner may write.
// - 403 {reason: agent:runner_spend_refused, cause, may_write, refusal} for a report that does not count: the stop switch is set,
//   a cap is not set, the amount is above the daily cap, or a cap is reached. The function records the report in
//   runner_spend_refused. It does not count against the caps or the shared budget.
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
  // The function's transaction committed the refused report before this answer. The body gives the runner's state too, so the
  // runner knows whether it may go on.
  if (answer.status === "refused") return NextResponse.json({ error: "FORBIDDEN", message: `[agent:runner_spend_refused] ${AGENT_CODES.runner_spend_refused}`,
    reason: "agent:runner_spend_refused", cause: answer.cause, may_write: answer.may_write, refusal: answer.refusal }, { status: 403 });
  return NextResponse.json(answer);
});
