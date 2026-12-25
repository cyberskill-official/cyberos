// POST /api/v1/god/acts/:actId/approval {statementSha256, requestId} — the act's approver approves the statement of the risks by
// naming its digest, which runs the act in one transaction (spec SPEC v0.18 REQ-GOD-04; ADR-016 point 3; T-GOD02-03): 200 {status:
// applied, entry_seq, result}. 403 `statement_not_approved` for anyone but the approver (the holder of a person's act, the person
// directing an agent's), 422 `statement_not_approved` for another digest; 412 `secret_in_input` when an input of an act proposed before
// migration god_secret_inputs holds a secret value, 412 `statement_stale` when the holding, the subject or what the
// statement lists changed after it was stated, the act then stale; 409 `act_not_proposed` for an act no longer proposed; 404 for anyone not concerned.
// 403 `direction_missing` when an agent's act carries a direction token that is not valid now (revision v0.26.8): the act stays
// proposed, and the organization owner may cancel it. A refusal that the operation raises changes nothing: the act stays proposed.
// 412 `subject_stale` for an act of end_admission when a membership of the person started while the act ran (revision v0.27.1):
// nothing changes, the act stays proposed, and the approver approves it again.
// For an act of hand_over_org_admin, god_change or god_delete: 409 `core:owner_lock_busy` when the other writes did not stop in time (T-OWNER01-03):
// nothing changed, and the person tries again.
// The same 409 for an act of set_maintenance, or of those three, that was stored only while this request waited for its locks.
// {godAct?}: a used GOD act of operation approve_god_act, on this act as its subject (revision v0.30, R7; spec REQ-GOD-11). Only a
// request that names it passes a bearer here (_lib.ts); the database uses it once, else 403 `channel:approval_needs_session` or
// `god:act_not_usable`.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { DomainError } from "@/domain/errors";
import { approveGodAct } from "@/domain/godActs";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../../../_lib";

type Ctx = { params: Promise<{ actId: string }> };

export const POST = (req: Request, ctx: Ctx) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req); const { actId } = await ctx.params;
  if (typeof b.statementSha256 !== "string") throw new DomainError("UNPROCESSABLE", "statementSha256 must name the statement's digest");
  return NextResponse.json(await approveGodAct(transitionClient(), { actId: requireUuid(actId, "actId"), statementSha256: b.statementSha256,
    actorId, requestId: requireUuid(b.requestId, "requestId"), ...(b.godAct !== undefined ? { godAct: requireUuid(b.godAct, "godAct") } : {}) }),
    { headers: { "cache-control": "no-store" } });
});
