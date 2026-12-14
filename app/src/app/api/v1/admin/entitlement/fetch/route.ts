// PUT /api/v1/admin/entitlement/fetch {state, requestId} — S turns the daily entitlement fetch on or off (spec §29 REQ-UPD-02,
// REQ-UPD-03; ADR-018 point 6; T-ENT01-03). It is an approval route (REQ-CH-06; ADR-017 point 4; modules.ts CORE approvals): the
// reader refuses a credential with `[channel:approval_needs_session]`, and set_entitlement_fetch refuses every channel but the
// session again. Anyone but S is refused 403 `[core:not_owner]`; a state other than on or off 422; an unchanged state answers
// unchanged and writes nothing. Each change is a history row with actor and time (entitlement_fetch_switches, migration 0175).
// Security-sensitive (access rules): reviewed at high effort.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { fromPostgres } from "@/domain/errors";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../_lib";

export const PUT = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  const { data, error } = await transitionClient().rpc("set_entitlement_fetch", { p_state: b.state, p_actor: actorId, p_request_id: requireUuid(b.requestId, "requestId") });
  if (error) throw fromPostgres(error);
  return NextResponse.json(data as { status: "set" | "unchanged"; state: "on" | "off"; set_at?: string });
});
