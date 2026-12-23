// The waiting AI requests of one holder, for the tests of T-GOD03-11 (spec REQ-GOD-01): revoke_god in god_grants.test.ts and
// retire_service_identity in service_identities.test.ts. The requests are made by the database functions that the routes call.
import { randomUUID } from "node:crypto";
import { state } from "./_harness";
import { U } from "../db";

const rid = () => randomUUID();
export const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a database function
export const rpc = async (fn: string, args: Record<string, unknown>): Promise<any> =>
  (await q<{ r: unknown }>(`select ${fn}(${Object.keys(args).map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`, Object.values(args)))[0].r;

export type Waiting = { draft: string; local: string; paid: string };
/** A draft of the seed project, a local AI profile and a paid cloud profile with the organization's key. */
export async function waitingSetup(): Promise<Waiting> {
  const draft = (await rpc("create_draft", { p_project: state.project, p_title: "Waiting requests", p_actor: U.stephen, p_request_id: rid() })).draft_id as string;
  await rpc("save_draft", { p_project: state.project, p_draft: draft, p_expected_version: 0, p_content: JSON.stringify({ intent: "v1" }), p_actor: U.stephen, p_request_id: rid() });
  const [{ id: local }] = await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ('waiting-local', 'ollama', 'local', 'm', true, 'T1') returning id`);
  const [{ id: paid }] = await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256, enabled, paid, est_cost_usd)
    values ('waiting-cloud', 'cloud:anthropic', 'cloud', 'm', repeat('a', 64), true, true, 0.05) returning id`);
  for (const p of [local, paid]) await q(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [state.project, p, U.stephen]);
  await q(`update org_policy set cap_usd = 1000 where id = 1`);
  return { draft, local, paid };
}
export const conversation = async (draft: string) =>
  (await rpc("start_conversation", { p_project: state.project, p_draft: draft, p_intent: "c", p_actor: U.stephen, p_request_id: rid() })).conversation_id as string;
const reserve = (job: string, usd: number) =>
  q(`insert into allowance_reservations (job_id, period, amount_usd, status, request_id, created_by) values ($1, current_period(), $2, 'reserved', $3, $4)`, [job, usd, rid(), U.stephen]);

/** A request that the holder queued in a GOD act of its own (queue_inference), with an open reservation. An unattended agent's act
 *  applies at once. A person approves the act. */
export async function queuedInAct(w: Waiting, holder: string): Promise<{ job: string; act: string }> {
  const conv = await conversation(w.draft);
  const args = JSON.stringify({ p_profile: w.local, p_operation: "discovery.propose", p_prompt_version: "gen-draft-v1", p_queue_request_id: rid() });
  const { subject_sha256 } = await rpc("god_subject_digest", { p_kind: "conversations", p_id: conv, p_actor: holder, p_operation: "queue_inference", p_args: args });
  const p = await rpc("propose_god_act", { p_operation: "queue_inference", p_rule_codes: JSON.stringify(["C-06-membership"]), p_subject_kind: "conversations",
    p_subject_id: conv, p_subject_sha256: subject_sha256, p_args: args, p_direction_token_sha256: null, p_session_id: null, p_actor: holder, p_request_id: rid() });
  const done = p.status === "applied" ? p : await rpc("approve_god_act", { p_act: p.act_id, p_statement_sha256: p.statement_sha256, p_actor: holder, p_request_id: rid() });
  if (done.result?.status !== "queued") throw new Error(`the request is not queued: ${JSON.stringify(done)}`);
  await q(`delete from allowance_reservations where job_id = $1`, [done.result.job_id]);
  await reserve(done.result.job_id, 0.05);
  return { job: done.result.job_id, act: p.act_id };
}
/** A request of the person as a member, with no act. */
export async function queuedAsMember(w: Waiting, user: string): Promise<string> {
  const conv = await conversation(w.draft);
  const r = await rpc("create_inference_request", { p_conversation: conv, p_profile: w.local, p_operation: "discovery.propose", p_prompt_version: "gen-draft-v1", p_actor: user, p_request_id: rid() });
  if (r.status !== "queued") throw new Error(`the request is not queued: ${JSON.stringify(r)}`);
  await q(`delete from allowance_reservations where job_id = $1`, [r.job_id]);
  await reserve(r.job_id, 0.05);
  return r.job_id;
}
/** The request handed out: to the identity's own connector, or sent by the server to a paid provider. */
export const handedOut = (job: string, identity: string) =>
  q(`update inference_jobs set status = 'claimed', identity_id = $2, claim_id = gen_random_uuid(), lease_until = now() + interval '1 minute' where id = $1`, [job, identity]);
export const sentByServer = (w: Waiting, job: string) =>
  q(`update inference_jobs set status = 'claimed', profile_id = $2, claim_id = gen_random_uuid(), lease_until = now() + interval '1 minute' where id = $1`, [job, w.paid]);
/** What a request is now: its status, its reason and its reservation. */
export const outcome = async (job: string) => (await q<{ o: string }>(
  `select concat_ws(' ', j.status, j.refusal_reason, r.status, case when r.amount_usd > 0 then 'counted' end) as o
     from inference_jobs j join allowance_reservations r on r.job_id = j.id where j.id = $1`, [job])).map((x) => x.o).join(" | ");
export const WAITS = "queued reserved counted";
export const REMOVED = "refused requester_not_member released";
export const TAKEN_BACK = "refused holding_revoked released";
export const member = (user: string) => q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [state.project, user, U.stephen]);
export const endMembership = (user: string) => q(`update memberships set effective_to = now(), ended_by = $2 where user_id = $1 and effective_to is null`, [user, U.stephen]);
/** An admitted person who holds no GOD and is no member. */
export async function admitted(): Promise<string> {
  const id = rid();
  await q(`insert into users (id, email, admitted_at, admitted_by) values ($1, $2, now(), $3)`, [id, `waiting-${id}@example.test`, U.stephen]);
  return id;
}
/** An agent account is unattended only by a GOD act of S (ADR-019). The fixture marks it, so its acts apply at once. */
export const unattended = (identity: string) => q(`update service_identities set unattended = true where user_id = $1`, [identity]);
export const switchSdd = (to: "on" | "off") => rpc("set_module_state", { p_module: "sdd", p_state: to, p_actor: U.stephen, p_request_id: rid() });
