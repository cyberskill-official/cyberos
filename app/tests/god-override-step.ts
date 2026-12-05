// The statement step of an override (REQ-J05-04; revision v0.26.5; T-GOD02-04a review round 1, H1): record_override runs only inside
// a GOD act on its project, so the override suites propose the act (the operation record_override, the rule as its code) and its
// approver approves the statement naming its digest. The arguments are record_override's, in its order; the answer is its answer.
// The request id is the approval's, and the proposal's is derived from it, so a retry replays both: the replayed approval answers
// without the operation's result (approve_god_act logs its answer without it), and then this answers the approval's answer.
import { createHash, randomUUID } from "node:crypto";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function; the tests read its documented fields
type Rpc = (fn: string, args: unknown[]) => Promise<any>;
export async function overrideByAct(rpc: Rpc, [project, rule, kind, subject, sha, rationale, actor, requestId]: unknown[]) {
  const req = (requestId as string | undefined) ?? randomUUID();
  const h = createHash("sha256").update(`propose:${req}`).digest("hex");
  const proposeReq = `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
  const digest = await rpc("god_subject_sha256", ["projects", project]);
  const p = await rpc("propose_god_act", ["record_override", JSON.stringify([rule]), "projects", project, digest,
    JSON.stringify({ p_rule: rule, p_subject_kind: kind, p_subject_id: subject, p_subject_sha256: sha, p_rationale: rationale }), null, null, actor, proposeReq]);
  const a = await rpc("approve_god_act", [p.act_id, p.statement_sha256, actor, req]);
  return a.result ?? a;
}
