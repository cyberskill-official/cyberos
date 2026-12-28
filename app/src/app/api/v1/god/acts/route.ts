// POST /api/v1/god/acts {operation, ruleCodes, subjectKind, subjectId, subjectSha256, args?, directionToken?, sessionId?, requestId}
// — a current GOD holder proposes a GOD act (spec SPEC v0.18 REQ-GOD-04, REQ-GOD-05, REQ-GOD-09; ADR-016 point 3; T-GOD02-03). The
// database builds the statement of the risks from the declared texts and answers it with its digest: 201 {status: proposed, act_id,
// statement, statement_sha256, approver_id} for a person's act (its holder approves it) and for an agent's directed act (the person
// who made the direction token approves it, in their own session); 200 {status: applied, entry_seq, result} for an agent marked
// unattended, applied at once under the standing statement. Its approver of record is a person: the approver that the
// entry of the agent's grant names, or, when that is an agent, the approver of record of that agent (revision v0.44, T-GOD02-10);
// 422 `approver_missing` when that person has no account now. 403
// `not_god_holder` for anyone without GOD; 403 `direction_missing` for an agent not marked unattended without a valid token for its
// session; 403 `owner_identity_unattended` for an agent marked unattended that is the organization owner now; 403 with the code itself for a rule no act sets aside (`statement_not_approved`, `god_record_append_only`). An act may name
// `not_owner` and `session_only`: the guards of its operation decide when it applies (revision v0.29; T-GOD03-02). The operations
// are GOD_OPERATIONS, the grant and revocation of GOD, the owner's handover and the approval inbox's functions included;
// 412 `subject_stale` when the subject digest is not the record's now. For an act of end_admission applied at once, 412
// `subject_stale` when a membership of the person started while the act ran (revision v0.27.1). No act is written. 422
// `core:input_shape` for any other code no act sets aside;
// 422 `core:input_shape` for a god_change or a god_delete that does not name each rule code that it sets aside (0275). This check is for a change of the
// records that Gate 1 reads: the state, the content and the approved revision, who is counted, and who approves. It is also for an unattended AI
// account in force. The detail lists the missing codes. The same check is for the records that Gate 2 reads (0277): the act names each code of an
// acceptance that goes away with it. A release item that gets a delivery with no acceptance names `sdd:not_accepted`;
// 422 `core:input_shape` for a god_change that approves and also changes another field. The same is true for one that moves or changes what is
// approved now. The detail says which act comes first;
// 422 `secret_in_input` when an input holds a secret value: a whole provider key (refused before the database is called), or a value
// that god_secret_fields() does not let in. The answer names the field, never the value, and nothing keeps it (T-GOD02-14).
// 422 for an undeclared operation, rule code or argument. subjectId is a
// record's id, the installation's fixed id, or for subjectKind job_route the route's path (T-GOD02-04d, revision v0.26.6). A record's
// id is the value of its table's primary key, of any type; a key of more than one column is one JSON object of those columns. The
// database checks its shape and answers 422 `core:input_shape` for another shape (T-GOD03-04).
// For an act of hand_over_org_admin, god_change or god_delete: 409 `core:owner_lock_busy` when the other writes did not stop in time (T-OWNER01-03):
// nothing changed, and the person tries again.
// The same 409 for an act of set_maintenance when the identity was set to run unattended only while this request waited for its locks.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { DomainError } from "@/domain/errors";
import { proposeGodAct } from "@/domain/godActs";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../../_lib";

const text = (v: unknown, name: string): string => {
  if (typeof v !== "string" || !v) throw new DomainError("UNPROCESSABLE", `${name} must be text`);
  return v;
};
const optional = (v: unknown, name: string): string | undefined => (v === undefined || v === null ? undefined : text(v, name));

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  if (!Array.isArray(b.ruleCodes) || b.ruleCodes.some((c) => typeof c !== "string")) throw new DomainError("UNPROCESSABLE", "ruleCodes must be a list of rule codes");
  if (b.args !== undefined && (typeof b.args !== "object" || b.args === null || Array.isArray(b.args))) throw new DomainError("UNPROCESSABLE", "args must be an object");
  const r = await proposeGodAct(transitionClient(), {
    operation: text(b.operation, "operation"), ruleCodes: b.ruleCodes as string[], subjectKind: text(b.subjectKind, "subjectKind"),
    // a job route is named by its path, any other subject by its id: the value of its primary key, of any type (T-GOD03-04)
    subjectId: text(b.subjectId, "subjectId"), subjectSha256: text(b.subjectSha256, "subjectSha256"),
    args: (b.args ?? {}) as Record<string, unknown>, directionToken: optional(b.directionToken, "directionToken"),
    sessionId: optional(b.sessionId, "sessionId"), actorId, requestId: requireUuid(b.requestId, "requestId") });
  return NextResponse.json(r, { status: r.status === "proposed" ? 201 : 200, headers: { "cache-control": "no-store" } });
});
