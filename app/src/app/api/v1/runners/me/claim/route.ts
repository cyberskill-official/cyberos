// POST /api/v1/runners/me/claim {requestId}: the runner, under its agent account's credential, claims its next work item (spec
// REQ-RUN-07; ADR-019 point 4; T-RUN01-01). It gets the oldest queued work item made for its agent account, on a project where the
// account is a current member, under a 15-minute lease. It gets a heavy item only while it holds no heavy item.
// - 200 {status: claimed, work_item, runner}, or 200 {status: none, runner} when there is nothing to take.
// - 403 with the runner's refusal: `agent:runner_stopped`, `agent:runner_caps_unset`, `agent:runner_profile_not_enabled`,
//   `agent:runner_cap_reached` or `agent:runner_budget_reached`.
// - 404 for an actor that has no runner.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";
import { claimWorkItem } from "../../_runners";

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  return NextResponse.json(await claimWorkItem(transitionClient(), { actorId, requestId: requireUuid(b.requestId, "requestId") }));
});
