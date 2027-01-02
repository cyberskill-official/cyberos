// Item second-copy-false-refusal (PRG-4592; spec REQ-UI-03 (7), AC-93; ADR-015 point 2; migration 0237). Two copies of one request that
// arrive at the same time: the second copy waits for the first one and gets the first answer. It gets no refusal, and nothing is
// recorded two times. Six parts:
// - the source test reads each function that looks for a stored answer, and shows that it finds each old body (migration 0236);
// - the add_member defect of the same item: a current membership of an account that is not current;
// - a second copy whose first look came before the end of the first copy: a stand-in for replay() finds nothing one time or two times;
// - a clash on a unique key that is not the request id: another request, and another key;
// - the application's own check before an adapter migration's apply and rollback;
// - the two-session tests, on a real Postgres only: PGlite has one session. They also run the exceptions of the source test
//   whose own effect changes a state that they read after the wait.
// Access rules and GOD functions change here: this work is security-sensitive and gets a review at high effort.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withSessionCode } from "./_session_code";
import { writeSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Fn } from "./_owner_lock";
import { lateRefusals } from "./_second_copy";
import { authStandIn, open, openLocal, openLocalAt, seed, U, withRollback, withSessions, type Db, type Session } from "./db";
import { ADAPTER_VERSIONS } from "@/adapters";
import { applyMigration, dryRunMigration, rollbackMigration } from "@/domain/adapterMigration";
import { fromPostgres } from "@/domain/errors";
import { attestationStatements } from "@/ui/attestation";

const REMOTE = !!process.env.STAGING_DATABASE_URL;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function; the tests read its documented fields
type Json = Record<string, any>;
/** One call: the function and its arguments by name. */
type Call = [fn: string, args: Json];
type On = Pick<Db, "query">;
let db: Db; let project: string;
const rid = () => randomUUID();
const sha = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
const q = async <T = Json>(sql: string, args: unknown[] = [], on: On = db) => (await on.query<T>(sql, args)).rows;
/** Calls a function with its arguments by name; an object or a list goes as JSON. */
const run = async (fn: string, args: Json, on: On = db): Promise<Json> => {
  const keys = Object.keys(args); const values = keys.map((k) => (args[k] !== null && typeof args[k] === "object" ? JSON.stringify(args[k]) : args[k]));
  return (await q<{ r: Json }>(`select ${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`, values, on))[0].r;
};

beforeAll(async () => { db = await open(); ({ project } = await seed(db)); });
afterAll(async () => { await db.close?.(); });

const NO_EFFECT = "each check reads a fact that this call does not change";
const SAME_STATE = "the state that the first copy made passes each check, and the function then comes to the insert of its stored answer";
/** Each function that waits and then refuses with no look for the stored answer between, with the exact refusals and the reason why no
 *  second copy gets one of them because of the first copy. A refusal that is not here makes the test fail, and so does one that is gone. */
const EXCEPTIONS: Record<string, [reason: string, ends: string[]]> = {
  add_member: [SAME_STATE, ["agent:account_not_current", "sdd:not_approver", "sdd:person_not_admitted", "sdd:record_missing"]],
  appoint_approver: [NO_EFFECT, ["sdd:person_not_admitted", "sdd:separation_of_duties"]],
  approve_pairing: [NO_EFFECT, ["core:input_shape", "core:not_admitted"]],
  bind_attachment: ["own_upload refuses a person who is not the uploader or not a member; the look comes directly after its lock", ["own_upload()"]],
  claim_work_item: ["the runner's own state (its stop, caps and profile); a claim changes none of them", ["runner_of_actor()", "runner_refuse()"]],
  clear_runner_stop: [NO_EFFECT, ["core:not_owner", "core:record_missing"]],
  correct_god_entry: [NO_EFFECT, ["append_god_entry()", "core:record_missing"]],
  create_direction_token: ["the identity, the person, the input and the time; a token changes none of them", ["core:input_shape", "core:record_missing",
    "god:direction_expiry_too_far", "god:identity_retired", "god:identity_unattended", "god:not_direction_maker"]],
  create_project: [NO_EFFECT, ["core:not_admitted", "core:record_missing"]],
  create_work_item: [NO_EFFECT, ["C-06-membership", "agent:not_runner_manager", "core:input_shape"]],
  declare_contribution: [NO_EFFECT, ["C-06-membership", "sdd:person_not_admitted", "sdd:revision_decided"]],
  designate_evidence_reviewer: [NO_EFFECT, ["sdd:person_not_admitted", "sdd:person_not_member", "sdd:separation_of_duties"]],
  gate1_approve: ["a revision that is decided answers already_decided before these checks, and that answer is stored; team_case, which review_condition_met and gate_verdict_row call (0270, 0275), refuses only a package that does not exist", ["C-10", "C-11", "gate_override_rule()", "gate_verdict_row()",
    "holder_review_condition_met()", "review_condition_met()", "sdd:attribution_missing", "sdd:not_approver", "sdd:revision_superseded", "sdd:subject_changed",
    "team:independent_review_missing", "team:other_person_not_member", "team_case()"]],
  gate2_accept: ["a version that is decided answers already_decided before these checks, and that answer is stored; team_case, which review_condition_met and gate_verdict_row call (0270, 0275), refuses only a package that does not exist", ["C-11", "C-12", "acceptance_blockers()",
    "delivery_assessed_by()", "gate_override_rule()", "gate_verdict_row()", "generated_scope_proof()", "holder_review_condition_met()", "identity_own_delivery()", "identity_own_delivery_guard()", "review_condition_met()", "runs_to_acknowledge()", "scope_blockers()", "sdd:acknowledgement_not_needed",
    "sdd:attribution_missing", "sdd:coverage_changed", "sdd:generated_scope_mismatch", "sdd:generated_scope_missing", "sdd:input_shape", "sdd:not_approver",
    "sdd:revision_superseded", "sdd:run_not_named", "sdd:run_not_of_project", "sdd:runs_out_of_scope", "sdd:separation_of_duties", "sdd:subject_changed", "sdd:version_superseded",
    "team:independent_review_missing", "team:other_person_not_member", "team_case()"]],
  grant_god: [SAME_STATE, ["core:input_shape", "core:record_missing", "god:holder_not_admitted", "god:identity_retired", "god:standing_statement_missing",
    "god:statement_not_for_person", "god_holding_entry()"]],
  heartbeat_runner: ["the agent account has a runner or not; a heartbeat does not change it", ["runner_of_actor()"]],
  mark_ready: [SAME_STATE, ["sdd:revision_superseded", "sdd:subject_changed"]],
  raise_request: [NO_EFFECT, ["C-06-membership", "agent:request_own_grant", "core:input_shape", "core:merge_request_not_agent", "core:not_admitted",
    "core:record_missing", "god:not_act_party", "sdd:record_missing"]],
  record_attestation: [NO_EFFECT, ["core:not_admitted", "sdd:attestation_too_long", "sdd:device_revoked", "sdd:input_shape", "sdd:not_device_owner", "sdd:statement_not_affirmed"]],
  record_coverage_unit: ["the check refuses a change away from the class generated; after the first copy the unit already has the class of this request", ["sdd:not_approver"]],
  record_independent_review: [NO_EFFECT, ["sdd:input_shape", "sdd:not_approver", "team:independent_review_incomplete", "team:independent_review_names_actor",
    "team:independent_review_subject", "team:not_one_person_case", "team_case()"]],
  record_migration_dry_run: ["the configuration, which a dry run does not change", ["sdd:adapter_not_configured", "sdd:adapter_pinned", "sdd:input_shape"]],
  record_projection: ["the configuration, which a projection does not change", ["sdd:adapter_config_changed", "sdd:adapter_incompatible", "sdd:adapter_not_enabled",
    "sdd:adapter_pinned", "sdd:input_shape", "sdd:projection_invalid"]],
  record_review: [NO_EFFECT, ["C-06-membership", "sdd:input_shape", "sdd:revision_not_ready", "sdd:separation_of_duties", "sdd:subject_changed"]],
  register_service_identity: [NO_EFFECT, ["core:answerable_not_admitted", "core:answerable_not_person", "raises again", "register_service_identity()"]],
  remove_member: [SAME_STATE, ["project_team_case()", "sdd:approver_removal", "sdd:not_approver", "team:removal_lowers_case"]],
  remove_member_by_owner: [SAME_STATE, ["sdd:approver_removal", "sdd:record_missing"]],
  report_runner_spend: ["the runner, the work item and the input; a report changes none of them", ["core:input_shape", "core:record_missing", "runner_of_actor()"]],
  report_work_item: ["runner_of_actor refuses an account with no runner; the look comes directly after its lock", ["runner_of_actor()"]],
  request_decide: [SAME_STATE, ["agent:not_request_granter", "agent:not_request_party", "agent:request_own_grant", "core:input_shape", "core:record_missing"]],
  retire_service_identity: [SAME_STATE, ["core:record_missing", "end_identity_rights()"]],
  revoke_direction_token: ["the token and its person stay; a revoked token answers unchanged before the update, and that answer is stored", ["core:record_missing", "god:not_token_revoker", "update god_direction_tokens"]],
  revoke_god: ["after the lock of the GOD record each update names only the holdings that still hold, so the second copy ends none and writes no entry", ["god_holding_entry()", "update org_admins"]],
  revoke_paired_credential: [SAME_STATE, ["channel:not_credential_party", "core:not_admitted", "core:record_missing"]],
  rotate_service_credential: [NO_EFFECT, ["core:identity_retired", "core:input_shape", "core:record_missing", "god_holding_entry()"]],
  save_draft: ["save_draft_write refuses only a draft that does not exist; for another version it stores a conflict row, and the request id is unique there", ["save_draft_write()"]],
  save_provider_key: [NO_EFFECT, ["answers refused", "core:invariant", "core:record_missing"]],
  select_project_profile: ["the insert waits on the row of the profile first, and then it is an update of that row", ["sdd:invariant"]],
  set_answerable_person: [NO_EFFECT, ["core:answerable_not_admitted", "core:answerable_not_person", "core:record_missing", "god:identity_retired"]],
  set_maintenance: ["the look comes after the exclusive lock of the windows on the path of the owner; this refusal is the path of another person", ["core:not_owner"]],
  set_member_keys: [NO_EFFECT, ["core:member_keys_cloud_only", "core:record_missing", "core:statement_not_confirmed"]],
  set_profile_enabled: [NO_EFFECT, ["core:conditions_not_confirmed", "core:evaluation_missing", "core:record_missing", "module_state()"]],
  set_runner_stop: [NO_EFFECT, ["agent:not_runner_manager", "core:record_missing"]],
  stop_work_item: [NO_EFFECT, ["agent:not_runner_manager", "core:record_missing"]],
  submit_delivery: ["the delivery stays, and a caller who owned it still owns it after a new version", ["sdd:not_delivery_owner", "sdd:record_missing"]],
  withdraw_request: [NO_EFFECT, ["agent:not_request_party", "core:record_missing"]],
};
/** The functions of migration 0237 whose second copy got a false refusal, or `unchanged`, before it. */
const REPAIRED = ["add_catalog_profile", "answer_question", "apply_adapter_migration", "apply_proposal", "cancel_god_act", "cancel_inference_job", "cloud_fail",
  "cloud_result", "connector_fail", "connector_result", "create_direction_token", "create_inference_request", "discard_proposal", "end_admission",
  "import_project_archive", "propose_god_act", "reconcile_capability", "record_handoff", "report_work_item", "resolve_finding", "resolve_review_finding",
  "revoke_attestation", "revoke_device", "rollback_adapter_migration", "select_context", "set_adapter_config", "set_full_separation", "set_module_state",
  "settle_reservation", "stage_attachment"];

/** The functions of migration 0237 whose fault the reader does not see: a check before the first wait, or an insert that waits on a
 *  unique key with no handler (the limits in tests/_second_copy.ts). propose_god_act has both faults and is in REPAIRED. */
const NOT_SEEN = ["approve_god_act", "create_generation_contract", "first_owner", "recover_owner", "set_entitlement_fetch", "set_runner"];
/** Functions made after migration 0237 that look again after their wait: their second copy gets the first answer. */
const MADE_LATER = ["set_remote_mcp"];

/** The late refusals of each function in a database, by name, without the names that have none. */
async function lateIn(d: On): Promise<Record<string, string[]>> {
  const fns = await q<Fn>(`select p.proname as name, p.prosrc as src, p.prorettype in ('trigger'::regtype, 'event_trigger'::regtype) as trigger, true as service
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_language l on l.oid = p.prolang
    where n.nspname = 'public' and p.prokind = 'f' and l.lanname in ('sql', 'plpgsql') order by 1`, [], d);
  const once = await q<{ t: string }>(`select t.tgrelid::regclass::text as t from pg_trigger t join pg_proc p on p.oid = t.tgfoid where p.proname = 'range_end_guard'`, [], d);
  expect(once.length).toBeGreaterThan(5);
  const late = lateRefusals(fns, new Set(once.map((x) => x.t.replace(/^public\./, ""))));
  expect(late.size).toBeGreaterThan(100);   // the functions that look for a stored answer
  return Object.fromEntries([...late].filter(([, l]) => l.length).map(([name, l]) => [name, [...new Set(l.map((x) => x.end))].sort()]));
}
const excepted = Object.fromEntries(Object.entries(EXCEPTIONS).map(([name, [, ends]]) => [name, [...ends].sort()]));

describe("the source: after its last look for the stored answer, no function waits and then refuses because of its own first copy", () => {
  it("the reader finds the wait and the refusal, and a look between them, on each path", () => {
    const f = (name: string, src: string, trigger = false): Fn => ({ name, src, trigger, service: true });
    const look = "v := replay(r, 'x', a); if v is not null then return v; end if;"; const lock = "perform 1 from t where id = p for update;";
    const no = "raise exception 'ERR_CONFLICT: [sdd:x] No.';"; const save = "return log_and_return(r, 'x', a, v);";
    const helpers = [f("replay", "begin return null; end"), f("log_and_return", "begin insert into request_log values (1); return v; end"),
      f("held", `begin ${lock} if a then ${no} end if; end`), f("reads", "begin return 1; end")];
    const late = (body: string) => lateRefusals([...helpers, f("x", `begin ${body} end`)], new Set(["ranges"])).get("x")!.map((l) => l.end);
    expect(late(`${look} ${lock} if a then ${no} end if; ${save}`)).toEqual(["sdd:x"]);
    expect(late(`${look} ${lock} ${look} if a then ${no} end if; ${save}`)).toEqual([]);
    expect(late(`${look} if a then ${no} end if; ${lock} ${save}`)).toEqual([]);   // the refusal comes before the wait
    expect(late(`${look} ${lock} insert into request_log values (1); if a then ${no} end if;`)).toEqual([]);   // the second copy stops at the insert
    expect(late(`${look} ${lock} if a then return jsonb_build_object('status', 'unchanged'); end if; ${save}`)).toEqual(["answers unchanged"]);
    // each kind of lock; a shared lock does not order two copies, so a look after it is not enough before a second lock
    for (const l of ["perform pg_advisory_xact_lock(1);", "lock table t in exclusive mode;", "perform 1 from t for no key update;", "perform 1 from t for share;",
      "perform pg_advisory_xact_lock_shared(1);", "update t set a = 1;", "delete from t;"]) expect([l, late(`${look} ${l} if a then ${no} end if;`)]).toEqual([l, ["sdd:x"]]);
    expect(late(`${look} lock table t in row share mode; if a then ${no} end if;`)).toEqual([]);
    expect(late(`${look} perform 1 from t for share; ${look} if a = 1 then ${no} end if; ${lock} if a = 1 then ${no} end if;`)).toEqual(["sdd:x"]);
    // a helper that waits and refuses is one statement: a look after it is too late, a lock and a look before it are not
    expect(late(`${look} perform held(p); ${look}`)).toEqual(["held()"]);
    expect(late(`${look} ${lock} ${look} perform held(p);`)).toEqual([]);
    expect(late(`${look} v := reads(p); if a then ${no} end if;`)).toEqual([]);
    // an update that ends a range again, and the handler of an insert that waits on a unique key
    expect(late(`${look} update ranges set ended = now() where id = p; ${save}`)).toEqual(["update ranges"]);
    expect(late(`${look} update ranges set ended = now() where id = p and ended is null; ${save}`)).toEqual([]);
    const insert = (handler: string) => `${look} begin insert into t values (1); exception when unique_violation then ${handler} end; ${save}`;
    expect(late(insert(no))).toEqual(["sdd:x"]); expect(late(insert(`${look} ${no}`))).toEqual([]);
    // branches: a look on one branch is no look on the other; the same variable is the same choice two times; an ended path is over
    expect(late(`${look} ${lock} if a = 1 then ${look} end if; ${no}`)).toEqual(["sdd:x"]);
    expect(late(`${look} if a = 1 then ${lock} end if; ${no}`)).toEqual(["sdd:x"]);
    expect(late(`${look} if a then ${lock} ${look} end if; if a then ${no} end if;`)).toEqual([]);
    expect(late(`${look} if a then ${lock} else null; end if; a := true; if a then ${no} end if;`)).toEqual(["sdd:x"]);
    expect(late(`${look} if a = 1 then ${lock} return v; end if; ${no}`)).toEqual([]);
    expect(late(`${look} ${lock} raise notice 'x'; ${save}`)).toEqual([]);
    expect(late(`${look} ${lock} update t set a = case when b then 1 else case c when 1 then 2 end end; if a then ${no} end if;`)).toEqual(["sdd:x"]);   // a case expression is no block
    expect(late(`${look} case a when 1 then ${lock} else null; end case; ${no}`)).toEqual(["sdd:x"]);
    expect(() => late(`${look} if a then ${no}`)).toThrow(/did not come to the end/);   // a body that the reader cannot read is no pass
    // a function that does not look for a stored answer, and a trigger, are not read
    expect([...lateRefusals([...helpers, f("y", `begin ${lock} ${no} end`), f("z", `begin ${look} ${lock} ${no} end`, true)], new Set()).keys()]).toEqual([]);
  });
  it("each late refusal in the database is an exception by name with its reason, and each exception is there", async () => {
    expect(await lateIn(db)).toEqual(excepted);
    for (const [name, [reason]] of Object.entries(EXCEPTIONS)) expect(reason.length, name).toBeGreaterThan(20);
  });
  // retire_service_identity ended the holding itself before migration 0245, for the same reason as its exception above
  it("the bodies before migration 0237 fail this test: each repaired function has a late refusal that is no exception", async () => {
    const old = await openLocalAt("0236");
    try {
      const late = await lateIn(old);
      expect(Object.keys(late).filter((name) => late[name].some((end) => !excepted[name]?.includes(end) && !(name === "retire_service_identity" && end === "god_holding_entry()"))).sort()).toEqual(REPAIRED);
    } finally { await old.close(); }
  }, 180_000);
});

describe("add_member: a membership that is current stays one membership, also when the account is not current", () => {
  /** An agent account of the owner that is a member of the project and then not current: S ended it. Its membership row stays current. */
  async function agent(): Promise<string> {
    const id = (await run("register_service_identity", { p_name: `agent ${rid()}`, p_answerable: U.stephen, p_unattended: false, p_purpose: "agent",
      p_expires_at: new Date(Date.now() + 864e5).toISOString(), p_credential_sha256: sha(rid()), p_actor: U.stephen, p_request_id: rid() })).identity_id as string;
    expect(await run("add_member", { p_project: project, p_user: id, p_actor: U.stephen, p_request_id: rid() })).toMatchObject({ status: "added" });
    return id;
  }
  const current = async (id: string) => (await q(`select 1 from memberships where project_id = $1 and user_id = $2 and effective_to is null`, [project, id])).length;
  /** An act of S in this transaction that sets the code aside for the project, as god_run_operation does. */
  async function setAside(code: string) {
    const act = rid();
    await q(`select set_config('cyberos.core_write', 'restore', true)`);
    await q(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256, state, applying_txid, approved_by, request_id)
      values ($1, $2, 'owner:fixture', 'add_member', $3, 'projects', $4, $5, 's', encode(sha256('s'::bytea), 'hex'), 'applying', txid_current(), $2, $6)`, [act, U.stephen, [code], project, "0".repeat(64), rid()]);
    await q(`select set_config('cyberos.core_write', '', true)`);
    await q(`select set_config('cyberos.god_act', $1, true)`, [act]);
  }
  it("a GOD act that sets agent:account_not_current aside answers unchanged and adds no second row; before 0237 this was a 500", async () => {
    await withRollback(db, async () => {
      const id = await agent();
      await q(`update service_credentials set ended_at = now() where identity = $1`, [id]);   // the account is not current; its membership row is
      expect((await q<{ c: boolean; m: boolean }>(`select agent_account_current($1) as c, is_current_member($2, $1) as m`, [id, project]))[0]).toEqual({ c: false, m: false });
      expect(await current(id)).toBe(1);
      await setAside("agent:account_not_current");
      expect(await run("add_member", { p_project: project, p_user: id, p_actor: U.stephen, p_request_id: rid() })).toEqual({ status: "unchanged", project_id: project, user_id: id });
      expect(await current(id)).toBe(1);
    });
  });
  it("without the act the same call is refused as before, and a person who is not a member is added", async () => {
    await withRollback(db, async () => {
      expect(await run("add_member", { p_project: project, p_user: U.outsider, p_actor: U.stephen, p_request_id: rid() })).toMatchObject({ status: "added" });
      expect(await run("add_member", { p_project: project, p_user: U.outsider, p_actor: U.stephen, p_request_id: rid() })).toMatchObject({ status: "unchanged" });
      const id = await agent();
      await q(`update service_credentials set ended_at = now() where identity = $1`, [id]);
      await expect(run("add_member", { p_project: project, p_user: id, p_actor: U.stephen, p_request_id: rid() })).rejects.toThrow(/\[agent:account_not_current\]/);
    });
  });
});

/** The answer that both copies get and the state they leave, for one function. `fixture` makes what the call needs and gives the call.
 *  `answer` gives the stored form of the first answer, for a function that keeps a part of its answer out of the request log. */
type Case = [title: string, fixture: () => Promise<Call>, answer?: (r: Json) => Json];

/** The fixtures of the calls: each case has a project and a person of its own, so no case changes the result of another. */
const fixtures = () => {
  const S = { p_actor: U.stephen };
  const id = () => ({ p_request_id: rid() });
  /** A call of the owner of the installation, who is also the approver of each project here. */
  const byOwner = async (fn: string, args: Json) => run(fn, { ...args, ...S, ...id() });
  async function person(): Promise<string> {
    const user = rid();
    await q(`insert into users (id, email, display_name, admitted_at) values ($1, $2, 'Second Copy', now())`, [user, `copy.${user.slice(0, 8)}.synthetic@example.test`]);
    return user;
  }
  async function place() {
    const user = await person();
    const p = (await q<{ id: string }>(`insert into projects (name, created_by) values ('second copy', $1) returning id`, [U.stephen]))[0].id;
    await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $2), ($1, $3, $2)`, [p, U.stephen, user]);
    await q(`insert into approver_assignments (project_id, user_id, created_by) values ($1, $2, $2)`, [p, U.stephen]);
    return { p, user };
  }
  /** A revision of a package, ready for Gate 1. */
  async function revision(p: string, user: string, o: { approved?: boolean; draft?: boolean } = {}) {
    const pkg = (await byOwner("create_package", { p_project: p, p_title: "Two copies" })).package_id as string;
    const r = await run("create_revision", { p_package: pkg, p_predecessor: null, p_actor: user, ...id(), p_content: { spec_set: { title: "S", text: "..." }, policy_version: "CONST-SDD-001 v0.3", adr_refs: [],
      plan: { text: pkg }, tasks: [{ id: "T-1", title: "t" }], criteria: [{ id: "AC-1", text: "works", check: "t1" }], capabilities: ["CAP-resume"] } });
    const rev = { id: r.revision_id as string, sha: r.content_sha256 as string, pkg };
    await run("declare_contribution", { p_revision: rev.id, p_human: user, p_kind: "authored", p_agent_label: null, p_actor: user, ...id() });
    if (!o.draft) await run("mark_ready", { p_revision: rev.id, p_subject_sha256: rev.sha, p_actor: user, ...id() });
    if (o.approved) await byOwner("gate1_approve", { p_revision: rev.id, p_subject_sha256: rev.sha });
    return rev;
  }
  const delivery = (rev: { id: string; sha: string; pkg: string }, user: string) => run("submit_delivery", { p_package: rev.pkg, p_delivery: null, p_title: "Result", p_revision: rev.id, p_revision_sha256: rev.sha,
    p_output_ref: "commit abc", p_output_sha256: null, p_tool_label: "Claude Code", p_declarations: [{ human_id: user, role: "contributor" }],
    p_evidence: [{ criterion_id: "AC-1", result: "pass", summary: "ok" }], p_note: null, p_actor: user, ...id() });
  /** A delivery of the approved revision that Gate 2 can accept: another member assessed it. */
  async function assessed(p: string, user: string, rev: { id: string; sha: string; pkg: string }) {
    const reviewer = await person();
    await byOwner("add_member", { p_project: p, p_user: reviewer }); await byOwner("designate_evidence_reviewer", { p_project: p, p_user: reviewer });
    const delivered = await delivery(rev, user);
    await run("record_assessment", { p_submission: delivered.submission_id, p_submission_sha256: delivered.content_sha256, p_criterion: "AC-1", p_verdict: "satisfied", p_rationale: "checked", p_actor: reviewer, ...id() });
    const coverage = (await q<{ v: string }>(`select coverage_inventory_version($1) as v`, [p]))[0].v;
    return { delivered, scope: { applies: false, changed_units: ["app/src/hand-written.ts"], coverage_version: coverage } };
  }
  /** An open request of a member. */
  async function asked() {
    const { p, user } = await place();
    const r = await run("raise_request", { p_kind: "open_choice", p_project: p, p_subject: { choice: "Which?" }, p_reason: "A choice.", p_if_granted: "It goes on.", p_if_declined: "It stops.", p_actor: user, ...id() });
    return { p, user, request: r.request.id as string };
  }
  /** An open conversation on a draft with content. */
  async function conversation() {
    const { p, user } = await place();
    const draft = (await run("create_draft", { p_project: p, p_title: "D", p_actor: user, ...id() })).draft_id as string;
    await run("save_draft", { p_project: p, p_draft: draft, p_expected_version: 0, p_content: { intent: "v1" }, p_actor: user, ...id() });
    const conv = (await run("start_conversation", { p_project: p, p_draft: draft, p_intent: "c", p_actor: user, ...id() })).conversation_id as string;
    return { p, user, draft, conv };
  }
  async function proposal() {
    const c = await conversation();
    const made = await run("propose", { p_conversation: c.conv, p_base_version: 1, p_content: { intent: "v2" }, p_source: "manual", p_actor: c.user, ...id() });
    return { ...c, proposal: made.proposal_id as string };
  }
  /** A conversation with a profile that its project can use: a workstation's or the server's cloud profile. */
  async function inference(cloud = false) {
    const c = await conversation();
    const profile = (await q<{ id: string }>(cloud
      ? `insert into profiles (name, runtime, route_class, model_id, enabled, tier, adapter, endpoint, paid, est_cost_usd)
         values ($1, 'cloud:anthropic', 'cloud', 'claude-model-for-tests', true, 'T2', 'anthropic', 'https://api.anthropic.com/v1/messages', true, 0.05) returning id`
      : `insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ($1, 'ollama', 'local', 'm', true, 'T1') returning id`, [`copy ${rid()}`]))[0].id;
    if (cloud) {
      await q(`update org_policy set cap_usd = 1000 where id = 1`);
      await q(`insert into provider_keys (id, profile_id, owner_kind, provider, state, ciphertext, nonce, kek_version, saved_by)
        values (gen_random_uuid(), $1, 'organization', 'anthropic', 'saved', repeat('A', 40), repeat('B', 16), 1, $2)`, [profile, U.stephen]);
    }
    await q(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [c.p, profile, U.stephen]);
    const request: Json = { p_conversation: c.conv, p_profile: profile, p_operation: "discovery.propose", p_prompt_version: "gen-draft-v1", p_actor: c.user, ...id() };
    return { ...c, request };
  }
  const queued = async (cloud = false) => { const c = await inference(cloud); return { ...c, job: (await run("create_inference_request", c.request)).job_id as string }; };
  async function device(user: string) {
    const token = sha(rid());
    const code = (await run("create_pairing_code", { p_actor: user, ...id() })).code as string;
    const made = await run("pair_device", { p_code: code, p_device_name: "Workstation", p_token_hash: token });
    return { token, device: made.device_id as string };
  }
  const later = (days: number) => new Date(Date.now() + days * 864e5).toISOString();
  /** A service identity that holds GOD and that no person directs. */
  async function unattended(): Promise<string> {
    const made = await byOwner("register_service_identity", { p_name: `job ${rid()}`, p_answerable: U.stephen, p_unattended: true, p_expires_at: later(1), p_credential_sha256: sha(rid()) });
    await byOwner("grant_god", { p_user: made.identity_id, p_standing_statement: "The scheduled job of this test acts only on the records of this test.", p_channel: "session" });
    return made.identity_id as string;
  }
  /** A person who holds GOD. */
  async function holder(): Promise<string> { const user = await person(); await byOwner("grant_god", { p_user: user }); return user; }
  /** A proposed GOD act of the holder. */
  async function act(by: string, operation: string, codes: string[], kind: string, subject: string, args: Json) {
    const d = await run("god_subject_digest", { p_kind: kind, p_id: subject, p_actor: by, p_operation: operation, p_args: args });
    const call: Json = { p_operation: operation, p_rule_codes: await withSessionCode(q, operation, codes, kind, d.subject_id, args, by), p_subject_kind: kind, p_subject_id: d.subject_id, p_subject_sha256: d.subject_sha256, p_args: args,
      p_direction_token_sha256: null, p_session_id: null, p_actor: by, ...id() };
    return call;
  }
  const claimed = async () => { const c = await queued(); const d = await device(c.user); const claim = await run("connector_claim", { p_token_hash: d.token });
    expect(claim.job_id).toBe(c.job); return { ...c, holder: { p_token_hash: d.token } as Json, claim: claim.claim_id as string }; };
  /** A job that the server has. */
  const sent = async () => { const c = await queued(true); return { ...c, claim: (await run("cloud_claim", { p_job: c.job })).claim_id as string }; };
  /** A job that an identity has: the claim of an identity needs an act that queued the job, so the fixture writes the claim. */
  async function held() {
    const c = await queued(); const identity = await unattended(); const claim = rid();
    await q(`update inference_jobs set status = 'claimed', identity_id = $2, claim_id = $3, attempts = 1, lease_until = now() + interval '10 minutes' where id = $1`, [c.job, identity, claim]);
    return { ...c, holder: { p_actor: identity } as Json, claim };
  }
  const result = { proposal: { intent: "AI suggestion" }, usage: { prompt_tokens: 12, completion_tokens: 5 }, observed: { runtime: "ollama", assurance: { tier: "T1" } }, warnings: [] };
  const runner = async (): Promise<Json> => {
    const agent = (await byOwner("register_service_identity", { p_name: `runner ${rid()}`, p_answerable: U.stephen, p_unattended: false, p_purpose: "agent", p_expires_at: later(1), p_credential_sha256: sha(rid()) })).identity_id;
    return { p_agent_account: agent, p_name: `runner ${rid()}`, p_profile: null, p_daily_cap_usd: 10, p_monthly_cap_usd: 100, p_provider_limit_confirmed: false, ...S, ...id() };
  };
  const contract = async (): Promise<Json> => {
    const { p, user } = await place();
    return { p_project: p, p_revision: null, p_name: "generator", p_recipe_sha256: sha("recipe"), p_allowed_inputs: [], p_dependency_pins: {}, p_profile_bounds: {}, p_declared_network: [],
      p_deciding_checks: ["check"], p_actor: user, ...id() };
  };
  /** The other state of the update check. */
  const updateSwitch = async (): Promise<Json> => ({ p_state: (await q<{ s: string }>(`select update_check_switch() as s`))[0].s === "on" ? "off" : "on", ...S, ...id() });
  /** The other state of the entitlement fetch. */
  const fetchSwitch = async (): Promise<Json> => ({ p_state: (await q<{ s: string }>(`select entitlement_fetch_state() as s`))[0].s === "on" ? "off" : "on", ...S, ...id() });
  /** The approval of a proposed act by a channel that is no browser session: it uses an act that names it. */
  const approvalByAct = async (): Promise<Json> => {
    const by = await holder(); const c = await proposal();
    const target = await run("propose_god_act", await act(by, "discard_proposal", ["C-06-membership"], "proposals", c.proposal, {}));
    const used = await run("propose_god_act", await act(by, "approve_god_act", ["channel:approval_needs_session"], "god_acts", target.act_id, {}));
    await run("approve_god_act", { p_act: used.act_id, p_statement_sha256: used.statement_sha256, p_actor: by, ...id() });
    return { p_act: target.act_id, p_statement_sha256: target.statement_sha256, p_actor: by, ...id(), p_god_act: used.act_id, p_channel: "paired" };
  };
  const adapter = async (dry: boolean) => {
    const { p } = await place();
    await byOwner("set_adapter_config", { p_project: p, p_adapter: "speckit", p_enabled: true, p_declared: {}, p_probe: null, p_adapter_version: "0.1.0" });
    const report = dry ? (await byOwner("record_migration_dry_run", { p_project: p, p_adapter: "speckit", p_from: "0.1.0", p_to: "0.2.0", p_report: {}, p_ok: true })).report_sha256 as string : "";
    return { p, call: (p_to: string, extra: Json): Json => ({ p_project: p, p_adapter: "speckit", ...extra, p_probe: { compatible: true, adapterVersion: p_to }, ...S, ...id() }), report };
  };
  return { S, id, byOwner, person, place, revision, delivery, assessed, asked, conversation, proposal, inference, queued, device, later, unattended, holder, act, claimed, sent, held, result, runner, contract, updateSwitch, fetchSwitch, approvalByAct, adapter };
};
const F = fixtures();

/** Each function of migration 0237 with an advisory lock, a row lock, an insert or a helper as its wait. */
const CASES: Case[] = [
  ["end_admission", async () => ["end_admission", { p_user: await F.person(), p_reason: "left", ...F.S, ...F.id() }]],
  ["set_full_separation", async () => ["set_full_separation", { p_required: true, ...F.S, ...F.id() }]],
  ["set_module_state", async () => ["set_module_state", { p_module: "evolve", p_state: "off", ...F.S, ...F.id() }]],
  ["set_remote_mcp", async () => ["set_remote_mcp", { p_state: "on", ...F.S, ...F.id() }]],
  ["reconcile_capability", async () => {
    const { p, user } = await F.place();
    const one = await F.revision(p, user, { approved: true }); await F.revision(p, user, { approved: true });
    const { delivered: s, scope } = await F.assessed(p, user, one);
    await F.byOwner("gate2_accept", { p_submission: s.submission_id, p_submission_sha256: s.content_sha256, p_generated_scope: scope });
    const cap = (await run("capability_view", { p_project: p, p_actor: user })).capabilities.find((c: Json) => c.capability_id === "CAP-resume");
    return ["reconcile_capability", { p_project: p, p_capability: "CAP-resume", p_state_sha256: cap.state_sha256, p_accepted_submission: s.submission_id, p_rationale: "One builds on the other.", ...F.S, ...F.id() }];
  }],
  ["import_project_archive", async () => {
    const { p, user } = await F.place(); await F.revision(p, user, { approved: true });
    const a = await F.byOwner("export_project_archive", { p_project: p, p_god_anchor: { source: "none" } });
    return ["import_project_archive", { p_project: p, p_archive: { manifest: a.manifest, files: a.files, history: a.history, objects: {} }, p_identity_map: null, p_origin: null, ...F.S, ...F.id() }];
  }],
  ["set_adapter_config", async () => {
    const { p } = await F.place();
    return ["set_adapter_config", { p_project: p, p_adapter: "speckit", p_enabled: true, p_declared: {}, ...F.S, ...F.id(), p_probe: null, p_adapter_version: "0.1.0" }];
  }],
  ["apply_adapter_migration", async () => {
    const a = await F.adapter(true);
    return ["apply_adapter_migration", a.call("0.2.0", { p_to: "0.2.0", p_report_sha256: a.report })];
  }],
  ["rollback_adapter_migration", async () => {
    const a = await F.adapter(true); await run("apply_adapter_migration", a.call("0.2.0", { p_to: "0.2.0", p_report_sha256: a.report }));
    return ["rollback_adapter_migration", a.call("0.1.0", {})];
  }],
  ["stage_attachment, the 20th open upload", async () => {
    const { p, user } = await F.place();
    const upload = (): Json => ({ p_project: p, p_sha256: sha(rid()), p_size: 1234, p_mime: "application/pdf", p_actor: user, ...F.id() });
    for (let i = 0; i < 19; i++) await run("stage_attachment", upload());
    return ["stage_attachment", upload()];
  }],
  ["resolve_finding", async () => {
    const { p, user } = await F.place(); const s = await F.delivery(await F.revision(p, user, { approved: true }), user);
    const f = await F.byOwner("raise_finding", { p_submission: s.submission_id, p_submission_sha256: s.content_sha256, p_severity: "non_blocking", p_criterion: null, p_text: "two copies" });
    return ["resolve_finding", { p_finding: f.finding_id, p_status: "resolved", p_rationale: "done", ...F.S, ...F.id() }];
  }],
  ["resolve_review_finding", async () => {
    const { p, user } = await F.place(); const reviewer = await F.person(); await F.byOwner("add_member", { p_project: p, p_user: reviewer });
    const rev = await F.revision(p, user);
    const r = await run("record_review", { p_revision: rev.id, p_subject_sha256: rev.sha, p_examined: "all", p_findings: [{ severity: "blocking", text: "two copies" }], p_blocking: 1, p_actor: reviewer, ...F.id() });
    return ["resolve_review_finding", { p_review: r.review_id, p_seq: 1, p_resolution: "answered", ...F.S, ...F.id() }];
  }],
  ["record_handoff", async () => {
    const { p, user } = await F.place(); const rev = await F.revision(p, user, { approved: true });
    const files = [["HANDOFF.md", "# Handoff\n"], ["handoff.json", "{}"]].map(([path, content]) => ({ path, content, bytes: Buffer.byteLength(content), sha256: sha(content) }));
    const handoff = (previous: string | null): Json => ({ p_revision: rev.id, p_revision_sha256: rev.sha, p_task_jsonb: ["T-1"], p_base_ref: "main@def5678", p_patch_ref: null, p_from_agent: null,
      p_to_agent: null, p_previous: previous, p_checkpoint: { done: "part one" }, p_files: files, p_actor: user, ...F.id() });
    return ["record_handoff", handoff((await run("record_handoff", handoff(null))).handoff_id)];
  }],
  ["answer_question", async () => {
    const c = await F.conversation();
    const asked = await run("ask_question", { p_conversation: c.conv, p_text: "Which?", p_source: "manual", p_actor: c.user, ...F.id() });
    return ["answer_question", { p_question: asked.question_id, p_text: "This one.", p_actor: c.user, ...F.id() }];
  }],
  ["select_context", async () => {
    const c = await F.conversation();
    return ["select_context", { p_conversation: c.conv, p_ref_type: "draft", p_ref_id: c.draft, p_actor: c.user, ...F.id() }];
  }],
  ["apply_proposal", async () => { const c = await F.proposal(); return ["apply_proposal", { p_proposal: c.proposal, p_content: null, p_actor: c.user, ...F.id() }]; }],
  ["discard_proposal", async () => { const c = await F.proposal(); return ["discard_proposal", { p_proposal: c.proposal, p_actor: c.user, ...F.id() }]; }],
  ["create_inference_request", async () => ["create_inference_request", (await F.inference()).request]],
  ["cancel_inference_job", async () => { const c = await F.queued(); return ["cancel_inference_job", { p_job: c.job, p_actor: c.user, ...F.id() }]; }],
  ["cloud_result", async () => { const c = await F.sent(); return ["cloud_result", { p_job: c.job, p_claim: c.claim, p_result: F.result, ...F.id() }]; }],
  ["cloud_fail", async () => { const c = await F.sent(); return ["cloud_fail", { p_job: c.job, p_claim: c.claim, p_reason: "provider_unavailable", p_http_status: 503, p_detail: "x", ...F.id() }]; }],
  ["connector_result of a workstation", async () => { const c = await F.claimed(); return ["connector_result", { ...c.holder, p_job: c.job, p_claim: c.claim, p_result: F.result, ...F.id() }]; }],
  ["connector_result of an identity", async () => { const c = await F.held(); return ["connector_result", { ...c.holder, p_job: c.job, p_claim: c.claim, p_result: F.result, ...F.id() }]; }],
  ["connector_fail of a workstation", async () => { const c = await F.claimed(); return ["connector_fail", { ...c.holder, p_job: c.job, p_claim: c.claim, p_reason: "runtime_error", p_detail: "x", ...F.id() }]; }],
  ["connector_fail of an identity", async () => { const c = await F.held(); return ["connector_fail", { ...c.holder, p_job: c.job, p_claim: c.claim, p_reason: "runtime_error", p_detail: "x", ...F.id() }]; }],
  ["revoke_device", async () => { const user = await F.person(); return ["revoke_device", { p_device: (await F.device(user)).device, p_actor: user, ...F.id() }]; }],
  ["revoke_attestation", async () => {
    const user = await F.person(); const d = await F.device(user);
    const a = await run("record_attestation", { p_device: d.device, p_runtime: "ollama", p_config_sha256: sha("config"), p_statements: Object.fromEntries(attestationStatements("ollama").map(([k]) => [k, true])),
      p_expires_at: null, p_actor: user, ...F.id() });
    return ["revoke_attestation", { p_attestation: a.attestation_id, p_actor: user, ...F.id() }];
  }],
  ["settle_reservation", async () => {
    await q(`update org_policy set cap_usd = 1000 where id = 1`);
    const r = await F.byOwner("reserve_allowance", { p_job: null, p_amount: 1 });
    return ["settle_reservation", { p_reservation: r.reservation_id, p_final_status: "settled", p_actual_usd: 0.5, ...F.S, ...F.id() }];
  }],
  ["report_work_item", async () => {
    const { p } = await F.place(); const profile = (await F.inference()).request.p_profile;
    const agent = (await F.byOwner("register_service_identity", { p_name: `runner ${rid()}`, p_answerable: U.stephen, p_unattended: false, p_purpose: "agent", p_expires_at: F.later(1), p_credential_sha256: sha(rid()) })).identity_id;
    await F.byOwner("add_member", { p_project: p, p_user: agent });
    await F.byOwner("set_runner", { p_agent_account: agent, p_name: `runner ${rid()}`, p_profile: profile, p_daily_cap_usd: 10, p_monthly_cap_usd: 100, p_provider_limit_confirmed: true });
    const w = (await F.byOwner("create_work_item", { p_project: p, p_agent_account: agent, p_repository: "example-org/example-repo", p_base_branch: "main", p_task_ref: "T-EX-01", p_instructions: "Do the work.", p_light: false })).work_item.id;
    expect(await run("claim_work_item", { p_actor: agent, ...F.id() })).toMatchObject({ status: "claimed" });
    return ["report_work_item", { p_work_item: w, p_state: "done", p_progress: "finished", p_actor: agent, ...F.id() }];
  }],
  ["add_catalog_profile", async () => ["add_catalog_profile", { p_name: `copy ${rid()}`, p_runtime: "ollama", p_route_class: "local", p_model_id: "m", p_model_digest: sha("m"), p_tier: "T1",
    p_evaluation_ref: "docs/evaluation.md", p_evaluation_sha256: sha("e"), p_evaluated_at: "2026-12-01T00:00:00Z", p_adapter: null, p_endpoint: null, p_est_cost_usd: null, ...F.S, ...F.id() }]],
  ["cancel_god_act", async () => {
    const by = await F.holder(); const c = await F.proposal();
    const made = await run("propose_god_act", await F.act(by, "discard_proposal", ["C-06-membership"], "proposals", c.proposal, {}));
    return ["cancel_god_act", { p_act: made.act_id, p_actor: by, ...F.id() }];
  }],
  ["propose_god_act of an unattended identity", async () => {
    const by = await F.unattended(); const c = await F.proposal();
    return ["propose_god_act", await F.act(by, "discard_proposal", ["C-06-membership"], "proposals", c.proposal, {})];
  }, ({ result: _, ...stored }) => stored],   // the operation's own answer is only in the answer of the first call (0148)
  ["create_direction_token with a used act", async () => {
    const by = await F.holder(); const expires = F.later(1);
    const agent = (await F.byOwner("register_service_identity", { p_name: `agent ${rid()}`, p_answerable: by, p_unattended: false, p_expires_at: F.later(2), p_credential_sha256: sha(rid()) })).identity_id;
    const made = await run("propose_god_act", await F.act(by, "create_direction_token", ["channel:approval_needs_session"], "users", by, { p_expires_at: expires }));
    await run("approve_god_act", { p_act: made.act_id, p_statement_sha256: made.statement_sha256, p_actor: by, ...F.id() });
    return ["create_direction_token", { p_identity: agent, p_session_id: "session-1", p_expires_at: expires, p_token_sha256: sha(rid()), p_actor: by, ...F.id(), p_god_act: made.act_id, p_channel: "paired" }];
  }, ({ token_sha256: _, ...stored }) => stored],   // the digest of the token is only in the answer of the first call
  ["create_generation_contract", async () => ["create_generation_contract", await F.contract()]],
  ["set_runner of a new runner", async () => ["set_runner", await F.runner()]],
  ["approve_god_act with a used act", async () => ["approve_god_act", await F.approvalByAct()], ({ result: _, ...stored }) => stored],   // the operation's own answer is only in the answer of the first call
];
/** Functions made after migration 0237 that look for the stored answer again directly after their first lock. */
const LATER: Case[] = [
  ["turn_notices_off", async () => ["turn_notices_off", { p_actor: await F.person(), ...F.id() }]],   // migration 0238, T-STATE02-05
  ["set_update_check", async () => ["set_update_check", await F.updateSwitch()]],   // migration 0255, T-ENT01-04
];
/** The writes of a module-improvement note that lock the note first (T-NOTE01-01), so a second copy waits and gets the first answer. */
const aNote = async () => {
  const { p, user } = await F.place(); const text = { p_module: "sdd", p_module_version: "1.0", p_place: "the screen", p_problem: "a", p_proposal: "b", p_evidence: "c" };
  const { note } = await run("write_note", { p_project: p, ...text, p_actor: user, ...F.id() }); return { note, text, user };
};
const NOTES: Case[] = [
  ["edit_note", async () => { const { note, text, user } = await aNote(); return ["edit_note", { p_note: note.id, p_expected_sha256: note.content_sha256, ...text, p_problem: "other", p_actor: user, ...F.id() }]; }],
  ["send_notes", async () => { const { note, user } = await aNote(); return ["send_notes", { p_notes: `{${note.id}}`, p_sha256s: `{${note.content_sha256}}`, p_actor: user, ...F.id() }]; }],
];
/** Exceptions of the source test whose own effect changes a state that they read again after the wait, and set_entitlement_fetch. Their
 *  second copy gets no refusal of that state: it comes to the insert of its stored answer, and the application says that the request runs. */
const EXCEPTED: Case[] = [
  ["add_member", async () => { const { p } = await F.place(); return ["add_member", { p_project: p, p_user: await F.person(), ...F.S, ...F.id() }]; }],
  ["remove_member", async () => {   // of four members, so the approver can remove one
    const { p, user } = await F.place(); for (let i = 0; i < 2; i++) await F.byOwner("add_member", { p_project: p, p_user: await F.person() });
    return ["remove_member", { p_project: p, p_user: user, ...F.S, ...F.id() }];
  }],
  ["remove_member_by_owner", async () => { const { p, user } = await F.place(); return ["remove_member_by_owner", { p_project: p, p_user: user, ...F.S, ...F.id() }]; }],
  ["appoint_approver", async () => { const { p, user } = await F.place(); return ["appoint_approver", { p_project: p, p_user: user, ...F.S, ...F.id() }]; }],
  ["grant_god", async () => ["grant_god", { p_user: await F.person(), ...F.S, ...F.id() }]],
  ["revoke_god", async () => ["revoke_god", { p_user: await F.holder(), ...F.S, ...F.id() }]],
  ["retire_service_identity", async () => ["retire_service_identity", { p_identity: await F.unattended(), ...F.S, ...F.id() }]],
  ["revoke_direction_token", async () => {
    const agent = (await F.byOwner("register_service_identity", { p_name: `agent ${rid()}`, p_answerable: U.stephen, p_unattended: false, p_expires_at: F.later(2), p_credential_sha256: sha(rid()) })).identity_id;
    const t = await F.byOwner("create_direction_token", { p_identity: agent, p_session_id: "s", p_expires_at: F.later(1), p_token_sha256: sha(rid()) });
    return ["revoke_direction_token", { p_token: t.token_id, ...F.S, ...F.id() }];
  }],
  ["mark_ready", async () => {
    const { p, user } = await F.place(); const rev = await F.revision(p, user, { draft: true });
    return ["mark_ready", { p_revision: rev.id, p_subject_sha256: rev.sha, p_actor: user, ...F.id() }];
  }],
  ["gate1_approve", async () => { const { p, user } = await F.place(); const rev = await F.revision(p, user); return ["gate1_approve", { p_revision: rev.id, p_subject_sha256: rev.sha, ...F.S, ...F.id() }]; }],
  ["gate2_accept", async () => {
    const { p, user } = await F.place(); const { delivered, scope } = await F.assessed(p, user, await F.revision(p, user, { approved: true }));
    return ["gate2_accept", { p_submission: delivered.submission_id, p_submission_sha256: delivered.content_sha256, p_generated_scope: scope, ...F.S, ...F.id() }];
  }],
  ["save_draft", async () => { const c = await F.conversation(); return ["save_draft", { p_project: c.p, p_draft: c.draft, p_expected_version: 1, p_content: { intent: "v2" }, p_actor: c.user, ...F.id() }]; }],
  ["select_project_profile", async () => {
    const c = await F.inference(); const { p } = await F.place();
    return ["select_project_profile", { p_project: p, p_profile: c.request.p_profile, p_selected: true, p_default: true, ...F.S, ...F.id() }];
  }],
  ["set_entitlement_fetch", async () => ["set_entitlement_fetch", await F.fetchSwitch()]],   // no exception: it takes no lock, so its second copy waits at the insert
  ["write_note", async () => { const { p, user } = await F.place();   // no exception: it takes no lock, so its second copy waits at the insert
    return ["write_note", { p_project: p, p_module: "sdd", p_module_version: "1.0", p_place: "the screen", p_problem: "a", p_proposal: "b", p_evidence: "c", p_actor: user, ...F.id() }]; }],
  ["withdraw_request", async () => { const c = await F.asked(); return ["withdraw_request", { p_request: c.request, p_actor: c.user, ...F.id() }]; }],
  ["decline_request", async () => { const c = await F.asked(); return ["decline_request", { p_request: c.request, ...F.S, ...F.id() }]; }],
];
/** What a case leaves that the next one must not see: a setting of the whole installation goes back. */
async function restore(fn: string) {
  if (fn === "set_full_separation") await F.byOwner("set_full_separation", { p_required: false });
  if (fn === "set_remote_mcp") await F.byOwner("set_remote_mcp", { p_state: "off" });
  if (fn === "set_module_state") await F.byOwner("set_module_state", { p_module: "evolve", p_state: "on" });
}
/** The number of rows and a sum of the row hashes of each table of the application, as one session reads them. */
async function contents(on: On): Promise<Json> {
  const tables = await q<{ t: string }>(`select tablename as t from pg_tables where schemaname = 'public' order by 1`, [], on);
  expect(tables.length).toBeGreaterThan(80);
  const rows = await q<{ t: string; v: string }>(tables.map(({ t }) => `select '${t}' as t, count(*) || '/' || coalesce(sum(hashtextextended(x::text, 0)::numeric), 0) as v from public."${t}" x`).join(" union all "), [], on);
  return Object.fromEntries(rows.map((r) => [r.t, r.v]));
}

describe("the calls of the two-session tests are correct calls: a copy that arrives later gets the first answer", () => {
  it("each repaired function has a case", () => {
    const noRace = ["first_owner", "recover_owner", "set_entitlement_fetch"];   // the first two have a test on a new installation; the third is in EXCEPTED
    expect([...new Set(CASES.map(([title]) => title.split(/[ ,]/)[0]))].sort()).toEqual([...REPAIRED, ...NOT_SEEN, ...MADE_LATER].filter((name) => !noRace.includes(name)).sort());
  });
  it.each([...CASES, ...LATER, ...NOTES, ...EXCEPTED])("%s", async (_title, fixture, answer = (r) => r) => {
    const [fn, args] = await fixture();
    try {
      const first = await run(fn, args); const before = await contents(db);
      expect(await run(fn, args)).toEqual(answer(first));
      expect(await contents(db)).toEqual(before);
    } finally { await restore(fn); }
  });
});

/** Runs the call as a second copy whose first `looks` looks came before the end of the first copy: a stand-in for replay() finds nothing
 *  that number of times. All else in the call reads what the first copy left. The test rolls back everything. */
async function lateCopy(looks: number, call: () => Promise<Json>, on: Db = db): Promise<{ ok: true; r: Json } | { ok: false; message: string; code?: string }> {
  let out: Awaited<ReturnType<typeof lateCopy>> | undefined;
  await withRollback(on, async () => {
    for (const [name, args, names] of [["replay", "uuid, text, uuid", "p_request_id uuid, p_op text, p_actor uuid"], ["connector_replay", "uuid, text, uuid, uuid", "p_request_id uuid, p_op text, p_user uuid, p_job uuid"]]) {
      await on.query(`alter function ${name}(${args}) rename to ${name}_as_built`);
      await on.query(`create function ${name}(${names}) returns jsonb language plpgsql security definer set search_path to 'public' as $f$
        declare n integer := coalesce(nullif(current_setting('test.looks', true), ''), '0')::integer;
        begin
          if n > 0 then perform set_config('test.looks', (n - 1)::text, true); return null; end if;
          return ${name}_as_built(${names.replace(/ \w+(,|$)/g, "$1")});
        end $f$`);
    }
    await on.query(`select set_config('test.looks', $1, true)`, [String(looks)]);
    out = await call().then((r) => ({ ok: true as const, r }), (e: Error & { code?: string }) => ({ ok: false as const, message: e.message, code: e.code }));
    if (out.ok) expect((await q<{ n: string }>(`select current_setting('test.looks') as n`, [], on))[0].n).toBe("0");   // the call made that number of looks
  });
  return out!;
}

describe("a second copy whose first look came before the end of the first copy: no state of the first copy refuses it", () => {
  it.each([...CASES, ...LATER, ...NOTES, ...EXCEPTED])("%s", async (_title, fixture, answer = (r) => r) => {
    const [fn, args] = await fixture();
    try {
      const first = await run(fn, args); const second = await lateCopy(1, () => run(fn, args));
      if (second.ok) expect(second.r).toEqual(answer(first));
      else expect(fromPostgres(second)).toMatchObject({ status: 503, reason: "core:request_in_progress" });   // the next copy gets the first answer
    } finally { await restore(fn); }
  });
  /** An act of an unattended identity, which propose_god_act applies at once. `looks`: the looks before the check that the act makes fail.
   *  Not here: the same looks before the second god:not_god_holder and god:direction_missing, god:not_owner and core:owner_lock_busy. The
   *  stand-in cannot make them: the check with no lock refuses first, or the act does not make that check fail. */
  const acts: [title: string, looks: number, fixture: () => Promise<Call>][] = [
    ["the act changes its subject (god:subject_stale)", 2, async () => { const by = await F.unattended(); const c = await F.proposal(); return ["propose_god_act", await F.act(by, "discard_proposal", ["C-06-membership"], "proposals", c.proposal, {})]; }],
    ["the act deletes its subject (core:record_missing)", 2, async () => { const by = await F.unattended(); const c = await F.proposal(); return ["propose_god_act", await F.act(by, "god_delete", ["C-26"], "proposals", c.proposal, {})]; }],
    ["the act ends the GOD of its holder (god:not_god_holder, the check with no lock)", 1, async () => { const by = await F.unattended(); return ["propose_god_act", await F.act(by, "revoke_god", ["god:not_owner", "god:session_only"], "users", by, {})]; }],
  ];
  it.each(acts)("propose_god_act: %s", async (_title, looks, fixture) => {
    const [fn, args] = await fixture();
    const { result: _, ...stored } = await run(fn, args);
    expect(stored.status).toBe("applied");
    expect(await lateCopy(looks, () => run(fn, args))).toEqual({ ok: true, r: stored });
  });
  // PGlite also in a run on a real Postgres: a new installation is a database of its own. There authStandIn makes nothing, so the test is not run
  it.skipIf(REMOTE)("first_owner and recover_owner on a new installation: the check with no lock reads what the first copy made", async () => {
    const own = await openLocal();
    try {
      await authStandIn(own);
      const person = async (name: string) => {
        const id = rid(); const email = `${name}@second-copy.example.test`;
        await own.query(`insert into auth.users (id, email, email_confirmed_at, is_anonymous, role) values ($1, $2, now(), false, 'authenticated')`, [id, email]);
        await own.query(`insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'google')`, [`g-${id}`, id, JSON.stringify({ email, email_verified: true })]);
        await own.query(`insert into users (id, email) values ($1, $2)`, [id, email]);
        return { id, email };
      };
      const owner = await person("owner");
      const args = { p_actor: owner.id, p_request_id: rid(), p_configured_email: owner.email };
      const first = await run("first_owner", args, own);
      expect(first).toMatchObject({ status: "admitted", user_id: owner.id });
      expect(await lateCopy(1, () => run("first_owner", args, own), own)).toEqual({ ok: true, r: first });
      expect(await run("first_owner", { ...args, p_request_id: rid() }, own)).toMatchObject({ status: "refused", cause: "closed" });   // another request is refused as before

      const next = await person("next");
      await run("start_owner_recovery", { p_email: next.email, p_operator: "Pat Operator", p_reason: "The owner left", p_request_id: rid() }, own);
      const sign = { p_actor: next.id, p_request_id: rid() };
      const moved = await run("recover_owner", sign, own);
      expect(moved.status).toBe("moved");
      expect(await lateCopy(1, () => run("recover_owner", sign, own), own)).toEqual({ ok: true, r: moved });
      expect(await run("recover_owner", { ...sign, p_request_id: rid() }, own)).toEqual({ status: "nothing" });
    } finally { await own.close?.(); }
  }, 180_000);
});

describe("a clash on a unique key that is not the request id", () => {
  it.each([["set_runner", "runners", () => F.runner()], ["create_generation_contract", "generation_contracts", () => F.contract()]] as const)(
    "%s: the clash of a key that it does not know stays the error that it is", async (fn, table, args) => {
      const one = await args();
      await withRollback(db, async () => {
        await q(`create function clash() returns trigger language plpgsql as $f$ begin raise unique_violation using constraint = 'another_key', message = 'duplicate key value violates unique constraint "another_key"'; end $f$`);
        await q(`create trigger clash before insert on ${table} for each row execute function clash()`);
        await expect(run(fn, one)).rejects.toThrow(/^duplicate key value violates unique constraint "another_key"$/);
      });
    });
});

if (!REMOTE) writeSync(2, "tests/second_copy.test.ts: the two-session tests are NOT RUN here (PGlite has one session)\n");
describe.skipIf(!REMOTE)("two sessions: the second copy waits for the first copy and gets its answer; nothing is recorded two times (NOT RUN without STAGING_DATABASE_URL: PGlite has one session)", () => {
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  type Settled = { ok: true; r: Json } | { ok: false; message: string; code?: string };
  /** A calls and keeps its transaction open; B makes the same call, or the call with the `other` arguments, and must wait for A; A commits. Gives A's answer and the contents
   *  that A leaves, and what B gets. */
  async function race(a: Session, b: Session, [fn, args]: Call, other: Json = args): Promise<{ first: Json; left: Json; second: Settled }> {
    await a.query("begin");
    try {
      const first = await run(fn, args, a); const left = await contents(a);
      let done = false;
      const pending: Promise<Settled> = run(fn, other, b).then((r) => ({ ok: true as const, r }), (e: Error & { code?: string }) => ({ ok: false as const, message: e.message, code: e.code })).finally(() => { done = true; });
      for (let t = 0; ; t += 50) {
        if (done) throw new Error(`the second ${fn} did not wait for the first one: ${JSON.stringify(await pending)}`);
        if ((await q<{ w: boolean }>(`select $1::int = any(pg_blocking_pids($2::int)) as w`, [a.pid, b.pid]))[0].w) break;
        if (t > 15_000) throw new Error(`the second ${fn} did not come to a lock of the first one`);
        await sleep(50);
      }
      await a.query("commit");
      return { first, left, second: await pending };
    } catch (e) { await a.query("rollback").catch(() => {}); throw e; }
  }
  it.each([...CASES, ...LATER, ...NOTES])("%s", async (_title, fixture, answer = (r) => r) => {
    const call = await fixture();
    try {
      await withSessions(db, 2, async ([a, b]) => {
        const { first, left, second } = await race(a, b, call);
        expect(second).toEqual({ ok: true, r: answer(first) });
        expect(await contents(db)).toEqual(left);   // the second copy wrote nothing
        expect((await q(`select 1 from request_log where request_id = $1`, [call[1].p_request_id])).length).toBe(1);
      });
    } finally { await restore(call[0]); }
  }, 180_000);
  it.each([["create_generation_contract", () => F.contract(), "sdd:invariant"], ["set_runner", () => F.runner(), "core:invariant"]] as const)(
    "%s: another request that clashes with the first one is refused with a rule code, and it can be sent again", async (fn, args, code) => {
      const one = await args(); const other = { ...one, p_request_id: rid() };
      await withSessions(db, 2, async ([a, b]) => {
        const { left, second } = await race(a, b, [fn, one], other);
        expect(second.ok ? second : fromPostgres(second)).toMatchObject({ code: "CONFLICT", status: 409 });
        expect(second).toMatchObject({ message: expect.stringContaining(`[${code}]`) });
        expect(await contents(db)).toEqual(left);
        expect((await run(fn, other)).status).toBe(fn === "set_runner" ? "changed" : "frozen");
      });
    }, 180_000);
  /** The table that a third session asks for: the second copy reads it first after its look, at the check or directly before it. */
  const between: [title: string, table: string, fixture: () => Promise<Call>, answer?: (r: Json) => Json][] = [
    ["set_update_check", "org_admins", async () => ["set_update_check", await F.updateSwitch()]],
    ["set_entitlement_fetch", "org_admins", async () => ["set_entitlement_fetch", await F.fetchSwitch()]],
    ["propose_god_act of an unattended identity", "proposals", async () => { const by = await F.unattended(); const c = await F.proposal();
      return ["propose_god_act", await F.act(by, "discard_proposal", ["C-06-membership"], "proposals", c.proposal, {})]; }, ({ result: _, ...stored }) => stored],
  ];
  it.each(between)("%s: the first copy ends between the second copy's look and its check of the state", async (_title, table, fixture, answer = (r) => r) => {
    // the third session waits for the first copy, and the second copy waits behind it, so the second copy goes on only after the first
    // copy is done
    const [fn, args] = await fixture();
    try {
      await withSessions(db, 3, async ([a, b, c]) => {
        const until = async (waits: Session, by: Session) => { for (let t = 0; ; t += 50) {
          if ((await q<{ w: boolean }>(`select $1::int = any(pg_blocking_pids($2::int)) as w`, [by.pid, waits.pid]))[0].w) return;
          if (t > 15_000) throw new Error("no wait");
          await sleep(50);
        } };
        await a.query("begin"); const first = await run(fn, args, a);
        await c.query("begin"); const asked = c.query(`lock table ${table} in access exclusive mode`); asked.catch(() => {}); await until(c, a);
        const pending = run(fn, args, b); pending.catch(() => {}); await until(b, c);
        await a.query("commit"); await asked; await c.query("commit");
        expect(await pending).toEqual(answer(first));
      });
    } finally { await restore(fn); }
  }, 180_000);
  it.each(EXCEPTED)("an exception of the source test: %s answers that the request runs, and the next copy gets the first answer", async (_title, fixture, answer = (r) => r) => {
    const call = await fixture();
    await withSessions(db, 2, async ([a, b]) => {
      const { first, left, second } = await race(a, b, call);
      expect(second.ok ? second : fromPostgres(second)).toMatchObject({ code: "UNAVAILABLE", status: 503, reason: "core:request_in_progress" });
      expect(await contents(db)).toEqual(left);
      expect(await run(...call)).toEqual(answer(first));
    });
  }, 180_000);
});

describe("the application's check before an adapter migration: the first copy ends between its look and its check", () => {
  /** The application's client on the test database. `before` runs one time, before the first call of the function named. */
  const client = (before?: [fn: string, run: () => Promise<unknown>]) => ({ rpc: async (fn: string, args: Json) => {
    if (before && fn === before[0]) { const [, first] = before; before = undefined; await first(); }
    try { return { data: await run(fn, args), error: null }; } catch (e) { return { data: null, error: { message: (e as Error).message, code: (e as { code?: string }).code } }; }
  } }) as unknown as SupabaseClient;
  it("apply and rollback answer with the first copy's stored answer; another request is refused as before", async () => {
    const shipped = ADAPTER_VERSIONS.speckit!; const [from] = Object.keys(shipped); const to = "0.2.0";
    const next = { ...shipped[from], describe: () => ({ ...shipped[from].describe(), adapterVersion: to }) };
    const registry = { ...ADAPTER_VERSIONS, speckit: { ...shipped, [to]: next } };
    await run("set_adapter_config", { p_project: project, p_adapter: "speckit", p_enabled: true, p_declared: { version: "1.0.14.dev0" }, p_actor: U.stephen, p_request_id: rid(), p_adapter_version: from });
    const dry = await dryRunMigration(client(), project, { adapter: "speckit", toVersion: to, requestId: rid() }, U.stephen, registry);
    expect(dry.status).toBe("dry_run");
    const apply = (c: SupabaseClient, requestId: string) => applyMigration(c, project, { adapter: "speckit", toVersion: to, reportSha256: dry.report_sha256, requestId }, U.stephen, registry);
    const id = rid(); let first: Json | undefined;
    const second = await apply(client(["project_projection_sources", async () => { first = await apply(client(), id); }]), id);
    expect(first).toMatchObject({ status: "applied", to_version: to }); expect(second).toEqual(first);
    await expect(apply(client(), rid())).rejects.toMatchObject({ code: "STALE" });
    const rollback = (c: SupabaseClient, requestId: string) => rollbackMigration(c, project, { adapter: "speckit", requestId }, U.stephen, registry);
    const back = rid(); let undone: Json | undefined;
    const again = await rollback(client(["project_adapters", async () => { undone = await rollback(client(), back); }]), back);
    expect(undone).toMatchObject({ status: "rolled_back", to_version: from }); expect(again).toEqual(undone);
    await expect(rollback(client(), rid())).rejects.toMatchObject({ code: "UNPROCESSABLE" });
    expect(await q(`select step from adapter_migrations where project_id = $1 order by seq`, [project])).toEqual([{ step: "dry_run" }, { step: "applied" }, { step: "rolled_back" }]);
  });
});
