// The runners (spec REQ-RUN-03 to REQ-RUN-05, REQ-RUN-07; ADR-019 point 4; T-RUN01-01).
// GET /api/v1/runners: 200 {runners, can_set_runners, agent_accounts, profiles, projects, silent_minutes, lease_minutes}.
// - S reads every runner. A project's approver reads the runners of the agent accounts that are current members of the project.
//   An agent account reads its own runner. Each runner has its derived state, its refusal, its current work and its spending
//   against its caps. The state paused_at_cap also stands for a refusal that is not a cap (agent:runner_caps_unset,
//   agent:runner_profile_not_enabled): a reader reads `refusal` and `write_refusal` for its cause (state audit L-6 of 598bb4c6f).
//   caps_reached gives {day, month}: whether each cap is reached now (runner_caps_reached, migration 0209).
// - agent_accounts and profiles are for S's form. projects are the projects where the actor makes work items, each with its
//   agent accounts.
// POST /api/v1/runners {agentAccount, name, profileId, dailyCapUsd, monthlyCapUsd, providerLimitConfirmed, requestId}: S makes the
// agent account's runner, or changes it. 200 {status: created | changed, runner}.
// - This is an approval (REQ-CH-06): the reader refuses any bearer 403 `channel:approval_needs_session`.
// - 403 `core:not_owner` for anyone but S. 404 for an agent account that does not exist. 422 `core:identity_retired`.
// - 422 `agent:runner_limit_not_confirmed` when a profile is named without S's confirmation of the provider's own limit (REQ-RUN-04).
// - 422 `core:input_shape` for a name or a cap of the wrong shape.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { DomainError } from "@/domain/errors";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../_lib";
import { runnersView, setRunner } from "./_runners";

const usd = (v: unknown, name: string): number => {
  if (typeof v !== "number" || !Number.isFinite(v)) throw new DomainError("UNPROCESSABLE", `${name} must be a number of USD`);
  return v;
};

export const GET = (req: Request) => handle(req, async () => {
  const actorId = await actor();
  return NextResponse.json(await runnersView(transitionClient(), { actorId }), { headers: { "cache-control": "no-store" } });
});

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  if (typeof b.name !== "string") throw new DomainError("UNPROCESSABLE", "name must be text");
  if (typeof b.providerLimitConfirmed !== "boolean") throw new DomainError("UNPROCESSABLE", "providerLimitConfirmed must be true or false");
  return NextResponse.json(await setRunner(transitionClient(), {
    agentAccount: requireUuid(b.agentAccount, "agentAccount"), name: b.name,
    profileId: b.profileId == null ? null : requireUuid(b.profileId, "profileId"),
    dailyCapUsd: usd(b.dailyCapUsd, "dailyCapUsd"), monthlyCapUsd: usd(b.monthlyCapUsd, "monthlyCapUsd"),
    providerLimitConfirmed: b.providerLimitConfirmed, actorId, requestId: requireUuid(b.requestId, "requestId"),
  }));
});
