// The organization owner whose access ended (REQ-DIST-14, REQ-GOD-05, D-083; migration owner_access): each act of this owner waits, except the owner's own
// admission and the handover of the role, and these two also pass an open maintenance window. With no other GOD holder, each way back works. For an owner who is a
// person and for an owner that is an agent or service identity. Security-sensitive: access rules. Synthetic data only.
import { beforeAll, describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { AUTH_STAND_IN, authStandIn, open, openLocalAt, seed, U, withRollback, type Db } from "./db";
import { rid, teamFixtures } from "./team-fixtures";

let db: Db; const f = teamFixtures(() => db); const { q, one, rpc } = f; const S = U.stephen;
beforeAll(async () => { db = await open(); await seed(db); await authStandIn(db); }, 120_000);
const ENDED = "[god:owner_access_ended]"; const WINDOW = "[core:maintenance]"; const WAITS = "[god:recovery_cancel_not_owner]";
const raw = async (sql: string, p: unknown[] = []) => { await db.exec("set local session_replication_role = replica"); await q(sql, p); await db.exec("set local session_replication_role = origin"); };
const refusal = async (fn: () => Promise<unknown>): Promise<string | null> => {
  await db.exec("savepoint r"); try { await fn(); return null; } catch (e) { return (e as Error).message; } finally { await db.exec("rollback to savepoint r"); }
};
const owner = async () => (await one<{ u: string }>(`select user_id as u from org_admins where effective_to is null`)).u;
const admitted = async (u: string) => (await one<{ a: boolean }>(`select is_admitted($1) as a`, [u])).a;
const service = async (key = "a") => (await rpc("register_service_identity", ["Agent", S, false, "agent", new Date(Date.now() + 3_600_000).toISOString(), key.repeat(64), S, rid(), "session"])).identity_id as string;
/** The owner is a person whose admission ended, or an identity that is retired; no other account holds GOD. */
const KINDS = {
  "a person": async () => { await raw(`update users set admitted_at = null, admitted_by = null where id = $1`, [S]); return S; },
  "an identity": async () => {
    const a = await service(); await raw(`update org_admins set user_id = $1 where effective_to is null`, [a]);
    await raw(`update service_identities set retired_at = now(), retired_by = $2 where user_id = $1`, [a, S]); return a;
  },
} as const;
const ended = async (kind: keyof typeof KINDS) => { const who = await KINDS[kind](); await raw(`delete from god_holders where user_id <> $1`, [who]); return who; };
const back = (who: string) => who === S ? raw(`update users set admitted_at = now(), admitted_by = $1 where id = $1`, [who]) : raw(`update service_identities set retired_at = null, retired_by = null where user_id = $1`, [who]);
/** An admitted person with a verified Google identity, as a new owner must be. */
const verified = async (name: string) => {
  const p = await f.person(name); const { email } = await one<{ email: string }>(`select email from users where id = $1`, [p]);
  await q(`insert into auth.users (id, email, email_confirmed_at, is_anonymous, role) values ($1, $2, now(), false, 'authenticated')`, [p, email]);
  await q(`insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'google')`, [`g-${p}`, p, JSON.stringify({ email, email_verified: true })]); return p;
};
const openWindow = () => raw(`insert into maintenance_windows (reason, started_by) values ('Test', $1)`, [S]);
type Fn = { name: string; sig: string; call: string; src: string; vol: string };
/** Each function whose body asks if someone is the owner; `call` gives the actor as $1, the channel of a session, and else no value. */
const ownerFunctions = async () => (await q<Fn>(`select p.proname as name, p.oid::regprocedure::text as sig, regexp_replace(p.prosrc, '--[^\\n]*', '', 'g') as src, p.provolatile::text as vol,
    format('select %s(%s)', p.oid::regproc, (select string_agg(case p.proargnames[o] when 'p_actor' then '$1::uuid' when 'p_channel' then '''session''' when 'p_request_id' then 'gen_random_uuid()' else format('null::%s', format_type(t, null)) end, ', ' order by o)
      from unnest(p.proargtypes) with ordinality a(t, o))) as call
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and 'p_actor' = any(p.proargnames)`)).filter((x) => x.src.includes("is_org_admin(")).sort((a, b) => a.sig.localeCompare(b.sig));
const guarded = (x: Fn) => /owner_access_guard\(p_actor\)/.test(x.src);
/** The acts of the owner that ask for the admission of the actor themselves. */
const ASKS_ADMISSION = ["approve_god_act", "create_work_item", "raise_request", "remove_member_by_owner", "remove_provider_key", "revoke_direction_token", "revoke_paired_credential", "save_provider_key",
  "set_entitlement_fetch", "set_full_separation", "set_member_keys", "set_module_state", "set_remote_mcp", "set_runner", "set_update_check"];
const HOLDER_ACTS = ["create_inference_request", "propose_god_act", "record_override"];   // each needs the approval of a GOD act by an admitted person, or an admitted member of the project
/** The first owner, the recovery on the server, a lock, and the triggers: none is an act of the owner. */
const NO_OWNER_ACT = ["exports_entitled_export", "first_owner", "god_act_subject_lock", "org_admins_god_entries", "owner_never_service", "recover_owner", "set_first_owner_email", "start_owner_recovery"];
/** The way back: the handover, and its part. record_release names the owner only to say who releases; it asks for a membership. */
const OTHER = ["hand_over_org_admin", "move_org_admin", "record_release"];

describe("each act of the owner is behind the owner's access", () => {
  it("each function that lets the owner act has the guard, or asks for the admission, or is a way back", async () => {
    const writes = (await ownerFunctions()).filter((x) => x.vol === "v"); const without = writes.filter((x) => !guarded(x));
    expect(without.map((x) => x.name)).toEqual([...ASKS_ADMISSION, ...OTHER].sort());
    for (const x of without.filter((y) => ASKS_ADMISSION.includes(y.name))) expect(x.src, x.name).toMatch(/is_admitted\(p_actor\)/);
    expect([...new Set(writes.filter(guarded).map((x) => x.name))]).toEqual(["add_catalog_profile", "add_member", "admit_user", "appoint_approver", "bootstrap_load", "cancel_god_act", "clear_runner_stop", "correct_god_entry", "create_project",
      "designate_evidence_reviewer", "end_admission", "grant_god", "import_project_archive", "register_service_identity", "retire_service_identity", "revoke_attestation", "revoke_god", "rotate_service_credential",
      "set_answerable_person", "set_maintenance", "set_profile_enabled", "stop_work_item"]);
  });
  it("each other function that writes and reads who the owner is, or who holds the override right, is in this list, whatever its parameters are", async () => {
    const all = (await q<{ name: string; src: string }>(`select p.proname as name, regexp_replace(p.prosrc, '--[^\\n]*', '', 'g') as src from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.provolatile = 'v'`))
      .filter((x) => /\borg_admins\b|\b(?:is_org_admin|is_current_god|god_owner_holds)\(/.test(x.src) && !/owner_access_guard\(p_actor\)/.test(x.src) && !ASKS_ADMISSION.includes(x.name));
    expect([...new Set(all.map((x) => x.name))].sort()).toEqual([...OTHER, ...HOLDER_ACTS, ...NO_OWNER_ACT].sort());
  });
  it("a GOD act that the owner whose access ended proposes waits: nobody approves it until the owner is admitted again", () => withRollback(db, async () => {
    const { project } = await f.project(S); await ended("a person"); const args = JSON.stringify({ p_fields: { name: "Another name" } }); const name = async () => (await one<{ name: string }>(`select name from projects where id = $1`, [project])).name; const before = await name();
    const { s } = await one<{ s: string }>(`select god_act_subject_sha256('god_change', 'projects', $1, god_operation_input('god_change', $2::jsonb, $1)) as s`, [project, args]);
    const p = await rpc("propose_god_act", ["god_change", JSON.stringify(["C-26"]), "projects", project, s, args, null, null, S, rid(), "session"]); const approve = () => rpc("approve_god_act", [p.act_id, p.statement_sha256, S, rid()]);
    expect(await refusal(approve)).toMatch(/\[god:statement_not_approved\].* Its approver is not admitted now/); expect(await name()).toBe(before);
    await back(S); expect(await approve()).toMatchObject({ status: "applied" }); expect(await name()).toBe("Another name");
  }));
  it("the guard is after the first answer of the same request, so a second copy gets that answer", async () => {
    for (const x of (await ownerFunctions()).filter((y) => y.vol === "v" && guarded(y) && y.src.includes("replay(") && y.name !== "set_maintenance")) expect(x.src.indexOf("replay("), x.sig).toBeLessThan(x.src.indexOf("owner_access_guard("));
  });
  it("set_maintenance asks before its locks, so a refused call stops no write, and again under them", async () => {
    const src = (await ownerFunctions()).find((x) => x.name === "set_maintenance")!.src; const at = [...src.matchAll(/owner_access_guard\(/g)].map((m) => m.index); const lock = src.indexOf("lock table");
    expect(at).toHaveLength(2); expect(at[0]).toBeLessThan(lock); expect(at[1]).toBeGreaterThan(lock);
  });
  it.each(Object.keys(KINDS) as (keyof typeof KINDS)[])("%s: each act is refused, and none is refused for this reason when the access is back", (kind) => withRollback(db, async () => {
    const who = await ended(kind); const acts = (await ownerFunctions()).filter((x) => guarded(x) && !["cancel_god_act", "revoke_attestation"].includes(x.name));
    expect(acts.length).toBe(22);
    for (const x of acts) expect(await refusal(() => q(x.call, [who])), x.sig).toContain(ENDED);
    await back(who); for (const x of acts) expect(await refusal(() => q(x.call, [who])) ?? "", x.sig).not.toContain(ENDED);
  }));
  it("the attestation of another person's device waits, and the owner's own ends", () => withRollback(db, async () => {
    const p = await f.person(); await ended("a person");
    for (const [user, waits] of [[p, true], [S, false]] as const) {
      const [d, a] = [rid(), rid()]; await raw(`insert into devices (id, user_id, name, token_hash) values ($1, $2, 'Computer', $3)`, [d, user, d.replaceAll("-", "").repeat(2)]);
      await raw(`insert into device_attestations (id, device_id, runtime, config_sha256, statements, attested_by, request_id) values ($1, $2, 'ollama', $3, '{}', $4, $5)`, [a, d, "a".repeat(64), user, rid()]);
      const m = await refusal(() => rpc("revoke_attestation", [a, S, rid(), "session"])); if (waits) expect(m).toContain(ENDED); else expect(m).toBeNull();
    }
  }));
  it("a person who is not the owner, and an owner with access, never meet the rule", () => withRollback(db, async () => {
    const p = await f.person(); await raw(`update users set admitted_at = null where id = $1`, [p]);
    for (const x of (await ownerFunctions()).filter(guarded)) for (const who of [p, S]) expect(await refusal(() => q(x.call, [who])) ?? "", x.sig).not.toContain(ENDED);
  }));
});

/** One item of each kind that the owner place reads: a note outside a project, a runner, a work item in the project of another approver, and a request that the
 * owner grants. Another person wrote or raised each one. */
type World = { project: string; note: string; runner: string; item: string; request: string; closed: string };
const world = async (): Promise<World> => {
  const p = await f.person(); const { project } = await f.project(p, [await f.person()]); const agent = await service("b");
  const note = rid(); await raw(`insert into improvement_notes (id, project_id, module, module_version, place, problem, proposal, evidence, written_by) values ($1, null, 'sdd', '1', 'place', 'problem', 'proposal', 'evidence', $2)`, [note, p]);
  const runner = rid(); await raw(`insert into runners (id, agent_account, name, created_by) values ($1, $2, 'Runner', $3)`, [runner, agent, S]);
  const item = rid(); await raw(`insert into work_items (id, project_id, agent_account, repository, base_branch, task_ref, instructions, created_by) values ($1, $2, $3, 'repo', 'main', 'T-1', 'Do it.', $4)`, [item, project, agent, S]);
  const request = rid(); const subject = JSON.stringify({ amount_usd: 9, what: "A tool" });
  await raw(`insert into approval_requests (id, kind, subject, subject_sha256, reason, if_granted, if_declined, raised_by) values ($1, 'spending', $2::jsonb, request_subject_sha256('spending', $2::jsonb), 'Why.', 'Goes on.', 'Stops.', $3)`, [request, subject, p]);
  // a closed request that the owner place granted
  const closed = rid(); await raw(`insert into approval_requests (id, kind, subject, subject_sha256, reason, if_granted, if_declined, raised_by, state, closed_at) values ($1, 'spending', $2::jsonb, request_subject_sha256('spending', $2::jsonb), 'Why.', 'Goes on.', 'Stops.', $3, 'declined', now())`, [closed, subject, p]);
  return { project, note, runner, item, request, closed };
};
/** The reads of the owner place: the actor is $1, and `arg` of the world is $2. The flags that offer an act are left out: they stay false while the access is ended. */
const OWNER_READS: Array<[string, string, string[], keyof World | null]> = [
  ["separation_view", "select separation_view($1) as r", [], null], ["update_check_view", "select update_check_view($1) as r", [], null],
  ["entitlement_view", `select entitlement_view('["sdd"]'::jsonb, $1) as r`, [], null], ["entitlement_notice", "select to_jsonb(entitlement_notice($1)) as r", [], null],
  ["runners_view", "select runners_view($1) as r", ["can_set_runners"], null], ["notes_view", "select notes_view($1, null) as r", ["may_write", "may_send", "projects"], null],
  ["note_view", "select note_view($2, $1) as r", [], "note"], ["work_item_view", "select work_item_view($2, $1) as r", [], "item"],
  ["work_items_view", "select work_items_view($1, $2) as r", [], "project"],
  ["requests_waiting", "select requests_waiting($1) as r", [], null], ["request_view", "select request_view($2, $1) as r", [], "request"],
  ["requests_view", "select requests_view($1) as r", [], null],
];
/** Who grants a request: nobody while the access is ended, so the page offers no grant. The rest of each request stays. */
const noGranter = (v: unknown): unknown => Array.isArray(v) ? v.map(noGranter) : v && typeof v === "object"
  ? Object.fromEntries(Object.entries(v).filter(([k]) => !["granter", "as_holder", "holder_may_grant"].includes(k)).map(([k, x]) => [k, noGranter(x)])) : v;
const readAs = async (who: string, w: World) => {
  const out: Record<string, unknown> = {};
  for (const [name, sql, acts, arg] of OWNER_READS) {
    await db.exec("savepoint x");
    try { const { r } = await one<{ r: unknown }>(sql, arg ? [who, w[arg]] : [who]); out[name] = noGranter(r && typeof r === "object" && !Array.isArray(r) ? Object.fromEntries(Object.entries(r).filter(([k]) => !acts.includes(k))) : r); }
    catch (e) { out[name] = `refused ${(e as Error).message.slice(0, 60)}`; } finally { await db.exec("rollback to savepoint x"); }
  }
  return out;
};
const endAccess = async (who: string) => {
  await raw(`delete from god_holders where user_id <> $1`, [who]);
  if (who === S) await raw(`update users set admitted_at = null, admitted_by = null where id = $1`, [S]); else await raw(`update service_identities set retired_at = now(), retired_by = $2 where user_id = $1`, [who, S]);
};
/** Each read that the application can call with an actor: the actor is $1, the items of the world go by the names of the parameters, and the rest has no value. */
const READ_PARAMS: Record<string, keyof World> = { p_project: "project", p_note: "note", p_runner: "runner", p_work_item: "item", p_request: "request" };
const allReads = async (w: World) => q<{ name: string; call: string }>(`select p.oid::regprocedure::text as name,
    format('select to_jsonb(%s(%s)) as r', p.oid::regproc, (select string_agg(case when p.proargnames[o] = 'p_actor' then '$1::uuid' when p.proargnames[o] = 'p_channel' then quote_literal('session')
      when p.proargnames[o] = any($1::text[]) then format('%L::uuid', ($2::jsonb)->>(p.proargnames[o])) else format('null::%s', format_type(t, null)) end, ', ' order by o)
      from unnest(p.proargtypes) with ordinality a(t, o))) as call
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.provolatile = 's' and not p.proretset and 'p_actor' = any(p.proargnames)
   and has_function_privilege('service_role', p.oid, 'execute') order by 1`, [Object.keys(READ_PARAMS), JSON.stringify(Object.fromEntries(Object.entries(READ_PARAMS).map(([k, v]) => [k, w[v]])))]);
/** The flags that offer an act, and who grants a request: they are false or empty while the access is ended, because each act waits. */
const noOffer = (v: unknown): unknown => Array.isArray(v) ? v.map(noOffer) : v && typeof v === "object"
  ? Object.fromEntries(Object.entries(v).filter(([k]) => !/^(may_|can_|holder_may_)/.test(k) && !["granter", "as_holder"].includes(k)).map(([k, x]) => [k, noOffer(x)])) : v;
const readAll = async (who: string, reads: Array<{ name: string; call: string }>) => {
  const out: Record<string, string> = {};
  for (const x of reads) {
    await db.exec("savepoint x");
    try { out[x.name] = JSON.stringify(noOffer((await one<{ r: unknown }>(x.call, [who])).r)); } catch (e) { out[x.name] = `refused ${(e as Error).message.slice(0, 80)}`; } finally { await db.exec("rollback to savepoint x"); }
  }
  return out;
};
/** The reads that change when the admission of the owner ends, each with its reason. */
const READ_CHANGES: Record<string, string> = {
  "projects_for_final_export(uuid)": "the list of the final export waits, because it opens an export (the ruling; the guide and the page say it)",
  "notes_view(uuid,uuid,uuid,text)": "its list of projects is a read as a member, which needs the admission (section 6 of the migration)",
  "resume_view(uuid)": "its projects are reads as a member or as the approver, which need the admission (section 6 of the migration)",
  "org_admin_view(uuid)": "the data changed: the owner is not admitted now, so the owner moves from the list of admitted people to the list of people who wait",
  "my_provider_keys_view(uuid)": "the person's own keys as a member, which need the admission (section 6 of the migration)",
  "notice_setting_view(uuid)": "the notice setting of the person's own account, as for each person who is not admitted; it is not a read of the owner place",
};

describe("the reads of the owner whose access ended (REQ-DIST-14, AC-LAD-20)", () => {
  it.each(Object.keys(KINDS) as (keyof typeof KINDS)[])("%s: each read of the owner place gives what it gives with the access", (kind) => withRollback(db, async () => {
    const w = await world(); const who = await KINDS[kind](); await back(who); const before = await readAs(who, w);
    await endAccess(who);
    expect(await owner()).toBe(who); const after = await readAs(who, w);
    for (const [name] of OWNER_READS) expect(String(after[name]), name).not.toMatch(/^refused/);
    // the owner that is an identity is retired now, so it leaves the list of the agent accounts that are not retired: a change of the data, not of the read
    const drop = (r: Record<string, unknown>) => ({ ...r, runners_view: { ...(r.runners_view as object), agent_accounts: ((r.runners_view as { agent_accounts: Array<{ id: string }> }).agent_accounts).filter((x) => x.id !== who) } });
    expect(drop(after)).toEqual(drop(before));
    const flags = await one<{ r: { can_set_runners: boolean } }>("select runners_view($1) as r", [who]); expect(flags.r.can_set_runners).toBe(false);
    if (who === S) {   // the reads are not empty: each item of the world is in them, also after the end of the access
      expect(after.requests_waiting).toBe(1); expect(after.request_view).toMatchObject({ id: w.request }); expect(JSON.stringify(after.requests_view)).toContain(w.request);
      expect(JSON.stringify(after.requests_view)).toContain(w.closed);   // the closed list too
      expect(JSON.stringify(after.notes_view)).toContain(w.note); expect(JSON.stringify(after.runners_view)).toContain(w.runner); expect(JSON.stringify(after.work_item_view)).toContain(w.item);
      expect(await refusal(() => rpc("grant_request", [w.request, S, rid(), "session"]))).not.toBeNull();   // the reads open no grant
    }
  }));
  it("a person who is not the owner, whose admission ended, reads no request that a rule still names the person for", () => withRollback(db, async () => {
    // a request for a GOD act: the rule names the person who directs the act with no check of the admission, so only the owner check keeps the read closed
    const p = await f.person(); const act = rid(); const request = rid(); const subject = JSON.stringify({ act });
    await q(`select set_config('cyberos.core_write', 'restore', true)`);
    await raw(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256, state, request_id)
      values ($1, $2, 'person:fixture', 'god_change', '{C-26}', 'projects', $3, $4, 's', encode(sha256('s'::bytea), 'hex'), 'proposed', $5)`, [act, p, rid(), "0".repeat(64), rid()]);
    await q(`select set_config('cyberos.core_write', '', true)`);
    await raw(`insert into approval_requests (id, kind, subject, subject_sha256, reason, if_granted, if_declined, raised_by) values ($1, 'god_act', $2::jsonb, request_subject_sha256('god_act', $2::jsonb), 'Why.', 'Goes on.', 'Stops.', $3)`, [request, subject, S]);
    const read = async () => (await one<{ r: unknown }>(`select request_view($1, $2) as r`, [request, p])).r;
    const listed = async () => JSON.stringify((await one<{ r: unknown }>(`select requests_view($1) as r`, [p])).r).includes(request);   // the person holds no GOD, so the request is stale: it is in the list, not in the count
    expect(await read()).toMatchObject({ id: request }); expect(await listed()).toBe(true);   // the person who directs the act, admitted
    await raw(`update users set admitted_at = null, admitted_by = null where id = $1`, [p]);
    expect((await one<{ v: string | null }>(`select request_rule_person($1) as v`, [request])).v).toBe(p);   // the rule still names the person
    expect(await read()).toBeNull(); expect(await listed()).toBe(false);
  }));
  it("each read of the owner gives what it gives with the access, except the reads in READ_CHANGES", () => withRollback(db, async () => {
    const w = await world(); const reads = await allReads(w); expect(reads.length).toBeGreaterThan(50);
    const before = await readAll(S, reads); await endAccess(S); const after = await readAll(S, reads);
    const changed = reads.map((x) => x.name).filter((n) => before[n] !== after[n]);
    expect(changed, JSON.stringify(changed.map((n) => [n, before[n].slice(0, 200), after[n].slice(0, 200)]))).toEqual(Object.keys(READ_CHANGES).sort());
  }));
  it("a former owner and a member whose access ended read nothing of the owner place", () => withRollback(db, async () => {
    const p = await f.person(); const { project } = await f.project(S, [p]); await raw(`update users set admitted_at = null, admitted_by = null where id = $1`, [p]);
    const next = await verified("Next"); await rpc("hand_over_org_admin", [next, S, rid(), "session"]);
    for (const sql of ["select separation_view($1)", "select update_check_view($1)", `select entitlement_view('["sdd"]'::jsonb, $1)`]) expect(await refusal(() => q(sql, [S])), sql).toMatch(/not_owner/);
    expect((await one<{ r: { reads_outside: boolean; agent_accounts: unknown[]; profiles: unknown[] } }>("select jsonb_build_object('reads_outside', notes_view($1, null)->'reads_outside', 'agent_accounts', runners_view($1)->'agent_accounts', 'profiles', runners_view($1)->'profiles') as r", [S])).r)
      .toEqual({ reads_outside: false, agent_accounts: [], profiles: [] });
    void project;
    expect((await one<{ n: number }>("select jsonb_array_length(notes_view($1, null)->'projects') as n", [p])).n).toBe(0);
    expect((await one<{ n: number }>("select jsonb_array_length(runners_view($1)->'projects') as n", [p])).n).toBe(0);
  }));
  it("each write that reaches a reader widened for the owner whose access ended has the guard, or is an act of a runner's own account", async () => {
    // the readers that section 6 of the migration widened, and the functions that call them, followed to each write
    const WIDENED = ["owner_reads_request", "note_reader", "runner_reader", "work_item_reader", "entitlement_notice", "separation_view", "update_check_view", "entitlement_view", "notes_view", "runners_view"];
    /** runner_of_actor refuses a caller that is not the agent account of a runner; runner_json shapes only their answer */
    const RUNNER_OWN = ["claim_work_item", "heartbeat_runner", "report_runner_spend"];
    const fns = await q<{ name: string; src: string; vol: string }>(`select p.proname as name, regexp_replace(p.prosrc, '--[^\\n]*', '', 'g') as src, p.provolatile::text as vol from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'`);
    const reach = new Set(WIDENED); let grew = true;
    while (grew) { grew = false; for (const x of fns) if (!reach.has(x.name) && [...reach].some((r) => new RegExp(`\\b${r}\\(`).test(x.src))) { reach.add(x.name); grew = true; } }
    const writes = fns.filter((x) => x.vol === "v" && reach.has(x.name)).map((x) => x.name);
    const unguarded = [...new Set(fns.filter((x) => writes.includes(x.name) && !/owner_access_guard\(p_actor\)/.test(x.src)).map((x) => x.name))].sort();
    expect(unguarded).toEqual([...RUNNER_OWN, "set_runner"].sort());
    expect(fns.find((x) => x.name === "set_runner")!.src).toMatch(/is_admitted\(p_actor\)/);   // it asks for the admission itself (ASKS_ADMISSION)
    expect(writes).toEqual(expect.arrayContaining(["clear_runner_stop", "edit_note", "send_notes", "set_runner_stop", "stop_work_item"]));
  });
  it.each(Object.keys(KINDS) as (keyof typeof KINDS)[])("%s: the edit of a note outside a project waits", (kind) => withRollback(db, async () => {
    const n = rid(); await raw(`insert into improvement_notes (id, project_id, module, module_version, place, problem, proposal, evidence, written_by) values ($1, null, 'sdd', '1', 'place', 'problem', 'proposal', 'evidence', $2)`, [n, S]);
    const { sha } = await one<{ sha: string }>(`select note_sha256(n) as sha from improvement_notes n where id = $1`, [n]);
    const who = await ended(kind);
    expect(await refusal(() => rpc("edit_note", [n, sha, "sdd", "1", "place", "problem", "proposal", "evidence", who, rid()]))).toContain(ENDED);
    await back(who); expect(await refusal(() => rpc("edit_note", [n, sha, "sdd", "1", "place", "problem", "proposal", "evidence", who, rid()])) ?? "").not.toContain(ENDED);
    // while the access is ended, the owner still reads the note
    await raw(`update users set admitted_at = null, admitted_by = null where id = $1`, [S]); if (who === S) expect((await one<{ n: number }>(`select jsonb_array_length(notes_view($1, null)->'notes') as n`, [S])).n).toBeGreaterThan(0);
  }));
  it.each(Object.keys(KINDS) as (keyof typeof KINDS)[])("%s: a wider read opens no write: the stop of a runner and the send of notes wait", (kind) => withRollback(db, async () => {
    const who = await ended(kind);
    expect(await refusal(() => rpc("set_runner_stop", [rid(), who, rid()]))).toContain(ENDED);
    expect(await refusal(() => rpc("send_notes", [[rid()], ["a".repeat(64)], who, rid(), "session"]))).toContain(ENDED);
    await back(who);
    for (const call of [() => rpc("set_runner_stop", [rid(), who, rid()]), () => rpc("send_notes", [[rid()], ["a".repeat(64)], who, rid(), "session"])]) expect(await refusal(call) ?? "").not.toContain(ENDED);
  }));
});

describe.each(Object.keys(KINDS) as (keyof typeof KINDS)[])("%s: with no other GOD holder the owner has a way back", (kind) => {
  it.each([["with no window", false], ["in an open maintenance window", true]] as const)("the handover works %s, and the new owner acts", (_n, window) => withRollback(db, async () => {
    const who = await ended(kind); const next = await verified("Next"); if (window) await openWindow();
    expect(await rpc("hand_over_org_admin", [next, who, rid(), "session"])).toMatchObject({ status: "moved" }); expect(await owner()).toBe(next);
    if (window) { expect(await refusal(() => rpc("create_project", ["P", next, next, rid(), "session"]))).toContain(WINDOW); await rpc("set_maintenance", [false, null, next, rid(), "session"]); }
    expect(await refusal(() => rpc("create_project", ["P", next, next, rid(), "session"]))).toBeNull();
  }));
  it("the recovery on the server works, also in an open maintenance window, and it stops with no owner in the application", () => withRollback(db, async () => {
    const who = await ended(kind); const p = await verified("Recovered"); const { email } = await one<{ email: string }>(`select email from users where id = $1`, [p]);
    await openWindow(); await rpc("end_maintenance_for_owner_recovery", ["Operator", "The owner lost the access"]);
    expect(await rpc("start_owner_recovery", [email, "Operator", "The owner lost the access", rid()])).toMatchObject({ status: "started" });
    expect(await refusal(() => rpc("hand_over_org_admin", [p, who, rid(), "session"]))).toContain(WAITS);
    await db.exec("savepoint s"); expect(await rpc("stop_owner_recovery", ["Operator", "Not needed", rid()])).toMatchObject({ status: "stopped" }); expect(await rpc("hand_over_org_admin", [p, who, rid(), "session"])).toMatchObject({ status: "moved" }); await db.exec("rollback to savepoint s");
    expect(await rpc("recover_owner", [p, rid()])).toMatchObject({ status: "moved" }); expect(await owner()).toBe(p);
  }));
});

describe("the owner's own admission", () => {
  it("the recovery on the server that names the same person gives the access back too", () => withRollback(db, async () => {
    const p = await verified("Owner"); await raw(`update org_admins set user_id = $1 where effective_to is null`, [p]); await raw(`update users set admitted_at = null, admitted_by = null where id = $1`, [p]); await raw(`delete from god_holders where user_id <> $1`, [p]);
    const { email } = await one<{ email: string }>(`select email from users where id = $1`, [p]); await rpc("start_owner_recovery", [email, "Operator", "The owner lost the access", rid()]); await rpc("recover_owner", [p, rid()]);
    expect([await owner(), await admitted(p)]).toEqual([p, true]); expect(await refusal(() => rpc("create_project", ["P", p, p, rid(), "session"]))).toBeNull();
  }));
  it.each([["with no window", false], ["in an open maintenance window", true]] as const)("it works %s, and then the owner acts and ends the window", (_n, window) => withRollback(db, async () => {
    await ended("a person"); if (window) await openWindow(); const { email } = await one<{ email: string }>(`select email from users where id = $1`, [S]);
    expect(await refusal(() => rpc("set_maintenance", [false, null, S, rid(), "session"]))).toContain(ENDED);
    expect(await rpc("admit_user", [S, email, S, rid(), "session"])).toMatchObject({ status: "admitted" }); expect(await admitted(S)).toBe(true);
    if (window) await rpc("set_maintenance", [false, null, S, rid(), "session"]);
    expect(await refusal(() => rpc("create_project", ["P", S, S, rid(), "session"]))).toBeNull();
  }));
  it("no other act passes an open window: the admission of another person, an owner with access, and a person who is not the owner", () => withRollback(db, async () => {
    const p = await f.person(); await openWindow(); const admit = (u: string, by: string) => refusal(() => rpc("admit_user", [u, "x.synthetic@example.test", by, rid(), "session"]));
    expect(await admit(S, S)).toContain(WINDOW); expect(await refusal(() => rpc("hand_over_org_admin", [p, S, rid(), "session"]))).toContain(WINDOW); expect(await admit(p, p)).toContain(WINDOW);
    await ended("a person"); expect(await admit(p, S)).toContain(WINDOW); expect(await refusal(() => rpc("hand_over_org_admin", [S, p, rid(), "session"]))).toContain(WINDOW);
  }));
});

describe("the upgrade", () => {
  it.each(["on", "off"])("goes on with a pending recovery, decisions of earlier releases and changed identities, keeps each row, and leaves the owner whose access ended a way back (the module: %s)", async (module) => {
    const old = await openLocalAt("0278");
    try {
      await seed(old as unknown as Db); await old.exec(AUTH_STAND_IN); const run = async <R = Record<string, unknown>>(sql: string, v: unknown[] = []) => (await old.query<R>(sql, v)).rows; const next = rid(); const agent = rid();
      await run(`insert into users (id, email, admitted_at) values ($1, 'next@example.test', now())`, [next]);
      // a cancel by the owner, an owner whose admission ended, an identity whose answerable person has no change record
      await run(`insert into installation_decisions (method, actor_id, email, request_id) values ('owner-recovery-cancelled', $1, 'old@example.test', $2)`, [S, rid()]);
      await run(`select register_service_identity('Agent', $1, false, 'agent', now() + interval '1 day', $2, $1, $3, 'session')`, [S, "b".repeat(64), agent]);
      await old.exec(`set session_replication_role = replica`); await run(`update service_identities set answerable_user_id = $1`, [next]); await run(`update users set admitted_at = null, admitted_by = null where id = $1`, [S]); await old.exec(`set session_replication_role = origin`);
      await run(`select start_owner_recovery('new.owner@example.test', 'Operator', 'The owner left', $1)`, [rid()]);
      const facts = () => run(`select (select jsonb_agg(d order by d.id) from installation_decisions d) as d, (select jsonb_agg(s) from installation_settings s) as s, (select jsonb_agg(u order by u.id) from users u) as u, (select jsonb_agg(o) from org_admins o) as o, (select jsonb_agg(i) from service_identities i) as i`);
      const before = await facts(); if (module === "off") await old.exec(`set session_replication_role = replica; insert into module_switches (module, state, set_by, request_id) values ('sdd', 'off', '${S}', gen_random_uuid()); set session_replication_role = origin`);
      const folder = join(__dirname, "..", "supabase", "migrations"); const sql = readFileSync(join(folder, readdirSync(folder).find((n) => n.endsWith("_owner_access.sql"))!), "utf8");
      await old.transaction(async (tx) => { await tx.exec(sql); }); expect(await facts()).toEqual(before); expect(await run(`select tgname from pg_trigger where tgenabled = 'D' and not tgisinternal`)).toEqual([]);
      expect(await run(`select proname from pg_proc where proname ~ '^v0279'`)).toEqual([]);
      const said = (sql2: string, v: unknown[]) => old.query(sql2, v).then(() => null, (e: Error) => e.message);
      expect(await said(`select create_project('P', $1, $2, $3)`, [next, S, rid()])).toContain(ENDED); expect(await said(`select hand_over_org_admin($1, $2, $3)`, [next, S, rid()])).toContain(WAITS);
      expect((await run<{ r: unknown }>(`select stop_owner_recovery('Operator', 'Not needed', $1) as r`, [rid()]))[0].r).toMatchObject({ status: "stopped" });
      expect(await said(`select admit_user($1, 'x@example.test', $1, $2)`, [S, rid()])).toBeNull(); expect(await run(`select is_admitted($1) as a`, [S])).toEqual([{ a: true }]);
    } finally { await old.close(); }
  }, 120_000);
});
