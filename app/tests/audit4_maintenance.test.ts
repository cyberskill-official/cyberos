// REC-AUDIT-004 F-024, DEC-126: "Recovery in progress" (spec section 13) is an organization-level maintenance flag in the
// database. S sets and clears it through set_maintenance (replay scoped like the other transition functions, logged in
// request_log); each window is one row of maintenance_windows, ended once and never rewritten. While a window is open every
// write function refuses with ERR_MAINTENANCE before anything else; reads keep working.
//
// Write function (the definition this file and migration 0060 share): a function in schema public, not a trigger, that
// service_role may execute and whose body contains a data-changing statement (INSERT INTO, UPDATE ... SET, DELETE FROM).
// Ten are exempt by name: set_maintenance (the switch itself; clearing must work while the flag is set),
// authorize_object_access (it records a read in object_access_log; reads keep working), resolve_paired_credential (the sign-in
// by a paired credential, on reads too; it records the time of last use only when no window is open; T-CH01-01),
// revoke_paired_credential (the person or S revokes a credential during a window too; DEC-452, migration 0170; it logs through
// god_log_and_return) and the act functions propose_god_act,
// approve_god_act, cancel_god_act and use_god_act with create_direction_token (revision v0.26.5, DEC-387; T-GOD02-04a) and
// revoke_direction_token (revision v0.26.8): none calls
// maintenance_guard on entry, their request log is written through god_log_and_return, which calls none; approval, an unattended
// proposal and use call maintenance_guard after their own checks, unless the act names core:maintenance, and proposing an act not
// applied at once and cancelling stay open (tests/god_without.test.ts). pair_device carries the guard, not first: it calls it after
// using its act, skipping it when the act names core:maintenance (DEC-386), so the sweep leaves it out of its guard-first check
// only. A function that writes only by calling a write function is refused by its callee's guard.
// A switch of S in OFF_IN_WINDOW writes during a window with "off" and with no other value (REQ-CH-04, REQ-UPD-03, DEC-592; T-CH01-07).
// Its guard stands in one statement with that condition, still first, and it logs through god_log_and_return.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";

let db: Db; let project: string;
const rpc = async <T = Record<string, unknown>>(fn: string, args: unknown[]): Promise<T> => {
  const ph = args.map((_, i) => `$${i + 1}`).join(",");
  return (await db.query<{ r: T }>(`select ${fn}(${ph}) as r`, args)).rows[0].r;
};
const rid = () => randomUUID();
// note_content_lines (T-NOTE01-01) only reads: it compares a note with the records by dynamic SQL. A preview works in a window
// when each stored file has its digests; if not, record_object_lines refuses with core:maintenance
const EXEMPT = ["approve_god_act", "authorize_object_access", "cancel_god_act", "create_direction_token", "note_content_lines", "propose_god_act", "resolve_paired_credential", "revoke_direction_token", "revoke_paired_credential", "set_maintenance", "use_god_act"];
/** Carries the guard after its act is used, not first (DEC-386): left out of the guard-first check only. */
const GUARD_AFTER_ACT = ["pair_device"];
/** The switches that S turns off during a window (T-CH01-07): the guard is first, for each value but "off". */
const OFF_IN_WINDOW = ["set_entitlement_fetch", "set_remote_mcp", "set_update_check"];
/** The write functions that carry the guard (god_change and god_delete since 0157; migration 0060; resolve_review_finding since 0083; the two mirror records since 0089;
 *  install_entitlement and set_entitlement_fetch since 0175 (T-ENT01-01, -03); set_update_check and record_update_check since 0255 (T-ENT01-04); export_snapshot since 0091, a read whose dynamic EXECUTE the definition counts; record_export_run since 0092; import_project_archive
 *  since 0093; first_owner and set_first_owner_email since 0094; set_profile_enabled since 0095; add_catalog_profile and select_project_profile since 0100; discard_proposal since 0106; move_org_admin from 0110 to 0171, whose caller hand_over_org_admin writes only through it and log_and_return, both guarded, and carries the guard first too (since 0171, batch 13 S1 A, it is no role's to call, so the sweep does not select it; it carries the guard first all the same, checked below); start_owner_recovery, cancel_owner_recovery and recover_owner since 0111; save, remove, mark-invalid and rotate of the provider keys since 0113 (reset_provider_keys writes only through drop_provider_keys); set_member_keys since 0115; end_admission since 0116; since 0114 the shared cores store_job_result, fail_held_job and job_renew and the server's cloud_claim, while connector_result and connector_fail write only through those cores; cloud_result and cloud_fail write themselves since 0117 (the key rechecks); since 0119 the cores of 0114 are no longer the service role's to call (review L1), so the sweep reads them through their callers); shell_handover_issue and shell_handover_take since 0120; set_full_separation since 0122; record_independent_review since 0123; remove_member_by_owner since 0124; export_review_bundle since 0128; set_module_state since 0143; register_service_identity, rotate_service_credential, retire_service_identity and grant_god's overload for an identity since 0147; propose_god_act, approve_god_act, cancel_god_act and create_direction_token from 0148 to 0150 (revision v0.26.5, DEC-387: exempt since); connector_claim's overload for an identity since 0147, revision v0.26.2, whose renew, result and fail overloads write only through the cores; export_project_archive no longer since 0149, review round 1 L4: its three-argument form, which carries the guard first, is no role's to call, and the four-argument form the service role calls writes only through it; save_draft no longer since 0156, review of 71a615c0f H1: it writes only through save_draft_write, which is no role's to call, and it still carries the guard first, checked below); queue_inference since migration god_change_delete, T-GOD02-05; set_answerable_person since migration god_state_gaps, T-GOD02-09; approve_pairing and redeem_pairing_code since migration paired_credentials, T-CH01-01 (revoke_paired_credential is exempt since 0170, DEC-452; correct_god_entry writes only through append_god_entry and log_and_return, so the sweep does not select it; it carries the guard first, checked below; revoke_direction_token is exempt, as create_direction_token); raise_request and withdraw_request since migration approval_inbox, T-AGT01-02; owner_recovery_users_row from migration owner_recovery_users_row to migration owner_recovery_address_moved, T-GOD03-02, which moved its work into recover_owner (revision v0.30, R22); set_runner, set_runner_stop, clear_runner_stop, create_work_item, stop_work_item, claim_work_item, heartbeat_runner, report_work_item and report_runner_spend since migration runners, T-RUN01-01; settle_journal_break since migration journal_settle_anchor (ADR-014); register_mcp_client and set_remote_mcp since migration mcp_clients, T-CH01-05. */
const GUARDED = `add_catalog_profile add_member admit_user answer_question apply_adapter_migration apply_proposal appoint_approver approve_pairing ask_question
  bind_attachment bootstrap_load bootstrap_prov cancel_inference_job claim_work_item clear_runner_stop cloud_claim cloud_fail cloud_result connector_claim connector_claim
  connector_renew create_draft create_generation_contract create_inference_request create_package create_pairing_code create_project
  create_revision create_work_item declare_contribution deselect_context designate_evidence_reviewer discard_proposal edit_note end_admission expire_jobs
  export_review_bundle export_snapshot export_task_bundle first_owner gate1_approve gate2_accept god_change god_delete grant_god grant_god heartbeat_runner import_project_archive install_entitlement
  log_and_return mark_provider_key_invalid mark_ready pair_device propose queue_inference raise_finding raise_request reconcile_capability record_assessment
  record_assumption record_attestation record_coverage_unit record_export_run record_god_notice record_handoff record_independent_review record_lesson record_mail_state record_mail_verification record_migration_dry_run
  record_mirror_parity record_notice_reach record_object_lines record_object_mirror record_override record_projection record_proof record_release record_review record_run_manifest
  record_submission_review record_update_check recover_owner redeem_pairing_code register_service_identity remove_member remove_member_by_owner remove_provider_key report_progress report_runner_spend report_work_item reserve_allowance resolve_finding
  resolve_review_finding retire_service_identity revoke_attestation revoke_device revoke_god rollback_adapter_migration rotate_provider_key rotate_service_credential
  save_provider_key select_context select_project_profile send_notes set_adapter_config set_ai_pause set_answerable_person set_assumption_status set_authorization
  set_entitlement_fetch set_first_owner_email set_full_separation set_member_keys set_module_state set_notice_setting set_profile_enabled set_remote_mcp set_runner set_runner_stop set_update_check settle_job_reservation settle_reservation shell_handover_issue shell_handover_take stage_attachment start_conversation
  stop_work_item submit_delivery turn_notices_off withdraw_request write_note`.split(/\s+/);
/** Writes during a window for one input, by name (REQ-KEY-08; AC-107; T-KEYS01-10): `keys reset --cause restored`, for a platform backup
 *  that was taken during a window. provider_keys_guard decides it. The writes are in drop_provider_keys, which no role runs, so the
 *  definition above does not select the function. */
const WINDOW_FOR_ONE_INPUT = { reset_provider_keys: "restored" };
/** A body that writes: insert, update (with only, an alias or a quoted name), delete, merge, or dynamic SQL through execute, which
 *  may write anything (agent review 6130228167 low 3: the first pattern, update <name> set, missed all but the plain forms). */
const WRITES = String.raw`(insert\s+into|update\s+(only\s+)?[a-z_."]+(\s+(as\s+)?[a-z_]+)?\s+set\M|delete\s+from|merge\s+into|\mexecute\M)`;
/** The write functions by the definition above (exemptions included, so the test sees them). */
const writeFunctions = async () => (await db.query<{ proname: string; sig: string; call: string; src: string }>(`
  select p.proname, p.oid::regprocedure::text as sig, p.prosrc as src,
         format('select %s(%s)', p.oid::regproc, coalesce((select string_agg(case when p.proargnames[o] = 'p_channel' then quote_literal('session') || '::text'
                                                                    else format('null::%s', format_type(t, null)) end, ', ' order by o)
                                                             from unnest(p.proargtypes) with ordinality as a(t, o)), '')) as call
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prokind = 'f' and p.prorettype not in ('trigger'::regtype, 'event_trigger'::regtype)   -- not callable: row and event triggers (the platform's rls_auto_enable on staging)
    and has_function_privilege('service_role', p.oid, 'EXECUTE')
    and p.prosrc ~* $1
  order by 1, 2`, [WRITES])).rows;
/** owner_way_back_guard() is the guard of the owner's own admission and of the handover: only an owner whose access ended passes an open window (owner_access.test.ts).
 *  The guard's forms (T-OWNER01-03): maintenance_guard(true) also asks for the exclusive mode of the owner lock, and
 *  maintenance_window_guard() is the maintenance half alone, which export_snapshot calls. first_owner and recover_owner make the
 *  same check with no lock first, maintenance_window_check(), and call maintenance_guard(true) after it (revision v0.38).
 *  The guard is the first statement: the body's first `begin`, preceded only by a declare section, is followed by the call. A
 *  function that takes the channel checks the channel first, as its only statement before the guard: it refuses a credential
 *  before anything else, and writes nothing (REQ-CH-06, ADR-017 point 4; T-CH01-01). The sweep calls it with the channel
 *  session, so the guard still refuses each call. */
// the channel check before the guard; S's session-only functions ask god_set_aside for god:session_only in it (revision v0.29; T-GOD03-02)
const CHANNEL_CHECK = String.raw`if p_channel is distinct from 'session'(?: and not god_set_aside\('god:session_only', '[a-z_]+', [a-z_():]+\))? then\s+raise exception '[^']*(?:''[^']*)*' using errcode = 'P0001';\s+end if;\s+`;
/** The form of the switches of OFF_IN_WINDOW: the channel check, then the guard for each value but "off". */
const guardFirstButOff = (src: string) =>
  new RegExp(`\\bbegin\\s+${CHANNEL_CHECK}if p_state is distinct from 'off' then perform maintenance_guard\\(\\); else perform owner_lock\\(\\); end if;`, "i").test(src.replace(/--.*$/gm, ""));
const guardFirst = (src: string) => {
  const i = src.search(/\bbegin\b/i);
  if (/^begin\s+perform maintenance_window_check\(\);/i.test(src.slice(i).replace(/--.*$/gm, "")) && !/\bperform maintenance_guard\(true\);/.test(src)) return false;
  return i >= 0 && /^\s*($|declare\b)/i.test(src.slice(0, i)) && new RegExp(`^begin\\s+(${CHANNEL_CHECK})?perform (?:maintenance_guard\\((?:true)?\\)|owner_way_back_guard\\([^;]*\\)|maintenance_window_guard\\(\\)|maintenance_window_check\\(\\));`, "i").test(src.slice(i).replace(/--.*$/gm, ""));
};

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
});

describe("the write-function pattern the guard test selects by (review 6130228167 low 3)", () => {
  it("matches every form of a write, which the first pattern missed", async () => {
    const OLD = String.raw`(insert\s+into|update\s+[a-z_.]+\s+set|delete\s+from)`;
    for (const body of ["update only drafts set title = 'x'", "update drafts d set title = 'x'", "update drafts as d set title = 'x'",
      'update "drafts" set title = \'x\'', "merge into drafts d using x on true when matched then update set title = 'x'",
      "execute format('truncate %I', t)"]) {
      const r = (await db.query<{ wide: boolean; old: boolean }>(`select $1 ~* $2 as wide, $1 ~* $3 as old`, [body, WRITES, OLD])).rows[0];
      expect(r, body).toEqual({ wide: true, old: false });
    }
  });
});

describe("DEC-126 maintenance flag (spec section 13 'Recovery in progress')", () => {
  it("only S may set it; a member is refused and nothing is recorded", async () => {
    await expect(rpc("set_maintenance", [true, "restore drill", U.demo, rid()])).rejects.toThrow(/ERR_FORBIDDEN/);
    expect((await db.query<{ n: number }>(`select count(*)::int n from maintenance_windows`)).rows[0].n).toBe(0);
    await expect(rpc("set_maintenance", [true, "  ", U.stephen, rid()])).rejects.toThrow(/ERR_UNPROCESSABLE/);
  });

  it("S sets it with a reason; the window records reason, actor and time; the call is replayed for S alone", async () => {
    const r = rid();
    const set = await rpc<{ status: string; window_id: string; reason: string; started_at: string }>("set_maintenance", [true, "restore drill", U.stephen, r]);
    expect(set.status).toBe("set"); expect(set.reason).toBe("restore drill");
    const w = (await db.query<{ reason: string; started_by: string; started_at: string; ended_at: string | null }>(
      `select reason, started_by, started_at, ended_at from maintenance_windows where id = $1`, [set.window_id])).rows[0];
    expect(w).toMatchObject({ reason: "restore drill", started_by: U.stephen, ended_at: null });
    expect(w.started_at).toBeTruthy();
    expect(await rpc("set_maintenance", [true, "restore drill", U.stephen, r])).toEqual(set);                 // retry: the recorded response
    await expect(rpc("set_maintenance", [true, "restore drill", U.demo, r])).rejects.toThrow(/ERR_FORBIDDEN/);   // another actor, not S: refused before the id is looked up (0068)
    const log = await db.query(`select 1 from request_log where request_id = $1 and operation = 'set_maintenance' and actor_id = $2`, [r, U.stephen]);
    expect(log.rows.length).toBe(1);
    expect((await rpc<{ status: string }>("set_maintenance", [true, "again", U.stephen, rid()])).status).toBe("unchanged");
  });

  it("while it is set a member's write is refused with ERR_MAINTENANCE naming the time, not the reason (0061); S's writes too", async () => {
    await expect(rpc("create_draft", [project, "During recovery", U.demo, rid()])).rejects.toThrow(/ERR_MAINTENANCE: \[core:maintenance\] A write is refused while a maintenance window is open: a restore may be in progress, and a write made during the window can be lost or overwritten by it\. Recovery in progress since \d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC\. The system is read-only/);
    await expect(rpc("create_package", [project, "During recovery", U.stephen, rid()])).rejects.toThrow(/ERR_MAINTENANCE/);
    await expect(rpc("add_member", [project, U.outsider, U.stephen, rid()])).rejects.toThrow(/ERR_MAINTENANCE/);
  });

  it("every write function refuses while it is set, whatever its arguments (the guard runs first)", async () => {
    const fns = (await writeFunctions()).filter((f) => !EXEMPT.includes(f.proname));
    for (const f of fns) await expect(db.query(f.call), f.sig).rejects.toThrow(/ERR_MAINTENANCE/);
    // the complete archive the service role calls: its four-argument form writes only through the three-argument one, which the
    // definition above lists; it refuses too (review round 2, L-c)
    await expect(db.query(`select export_project_archive(null::uuid, null::uuid, null::uuid, null::jsonb, null::text[], null::boolean)`), "export_project_archive(uuid,uuid,uuid,jsonb,text[],boolean)").rejects.toThrow(/ERR_MAINTENANCE/);
    await expect(rpc("export_project_archive", [project, U.stephen, rid(), JSON.stringify({ source: "none" })]), "with real arguments").rejects.toThrow(/ERR_MAINTENANCE/);
  });

  it("a function that writes for one input while it is set is named, and refuses each other input (AC-107)", async () => {
    const reach = (await db.query<{ f: string }>(`select proname as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
      and prosrc like '%provider_keys_guard(%' and proname <> 'provider_keys_guard' and has_function_privilege('service_role', p.oid, 'execute')`)).rows.map((r) => r.f);
    expect(reach).toEqual(Object.keys(WINDOW_FOR_ONE_INPUT));
    for (const [f, input] of Object.entries(WINDOW_FOR_ONE_INPUT)) {
      for (const other of ["kek_unavailable", "admission_ended", null]) await expect(rpc(f, [other, rid()]), `${f} ${other}`).rejects.toThrow(/ERR_MAINTENANCE/);
      expect(await rpc(f, [input, rid()])).toMatchObject({ status: "reset" });
    }
    // no other function asks for the exception by its cause
    expect((await db.query(`select proname as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and prosrc like '%''restored''%' order by 1`)).rows)
      .toEqual([{ f: "provider_keys_guard" }, { f: "reset_provider_keys" }]);
  });

  it("reads keep working while it is set", async () => {
    expect((await rpc<{ project: { id: string } } & Record<string, unknown>>("project_view", [project, U.demo]))).toBeTruthy();
    expect((await db.query(`select * from my_projects($1)`, [U.demo])).rows.length).toBe(1);
    expect(await rpc("resume_view", [U.demo])).toBeTruthy();
    const v = await rpc<{ active: boolean; reason: string; started_at: string }>("maintenance_view", [U.demo]);
    expect(v).toMatchObject({ active: true, reason: "restore drill" }); expect(v.started_at).toBeTruthy();
  });

  it("a member cannot clear it; S clears it, recorded once; writes work again", async () => {
    await expect(rpc("set_maintenance", [false, null, U.demo, rid()])).rejects.toThrow(/ERR_FORBIDDEN/);
    const cleared = await rpc<{ status: string }>("set_maintenance", [false, "restore verified", U.stephen, rid()]);
    expect(cleared.status).toBe("cleared");
    const w = (await db.query<{ ended_by: string; end_reason: string; ended_at: string }>(`select ended_by, end_reason, ended_at from maintenance_windows`)).rows;
    expect(w).toHaveLength(1); expect(w[0]).toMatchObject({ ended_by: U.stephen, end_reason: "restore verified" }); expect(w[0].ended_at).toBeTruthy();
    expect((await rpc<{ status: string }>("set_maintenance", [false, null, U.stephen, rid()])).status).toBe("unchanged");
    expect((await rpc<{ draft_id: string }>("create_draft", [project, "After recovery", U.demo, rid()])).draft_id).toBeTruthy();
    expect(await rpc("maintenance_view", [U.demo])).toMatchObject({ active: false });
  });

  it("the history is not rewritable: a window is ended once, never edited or deleted, whatever the role", async () => {
    const id = (await db.query<{ id: string }>(`select id from maintenance_windows limit 1`)).rows[0].id;
    await expect(db.query(`update maintenance_windows set reason = 'rewritten' where id = $1`, [id])).rejects.toThrow(/immutable/);
    await expect(db.query(`update maintenance_windows set ended_at = now() where id = $1`, [id])).rejects.toThrow(/immutable/);
    await expect(db.query(`delete from maintenance_windows where id = $1`, [id])).rejects.toThrow(/immutable/);
    const ix = await db.query(`select 1 from pg_indexes where schemaname = 'public' and tablename = 'maintenance_windows' and indexdef ilike 'create unique index%where (ended_at is null)%'`);
    expect(ix.rows.length, "at most one open window").toBe(1);
    const s = (await rpc<{ history: unknown[] }>("maintenance_view", [U.stephen])).history;
    expect(Array.isArray(s)).toBe(true);
    expect((await rpc<Record<string, unknown>>("maintenance_view", [U.demo])).history).toBeUndefined();   // history is S's
  });

  it("every write function carries the guard as its first statement, pair_device after its act; the exemptions are exactly the eleven named", async () => {
    const fns = await writeFunctions();
    const names = fns.map((f) => f.proname);
    expect(names.filter((n) => EXEMPT.includes(n)).sort()).toEqual(EXEMPT);
    // The guarded list, pinned: a new write function changes this list in review, and must carry the guard to pass below.
    expect(names.filter((n) => !EXEMPT.includes(n))).toEqual(GUARDED);
    const unguarded = fns.filter((f) => !EXEMPT.includes(f.proname) && !GUARD_AFTER_ACT.includes(f.proname) && !OFF_IN_WINDOW.includes(f.proname) && !guardFirst(f.src)).map((f) => f.sig);
    expect(unguarded).toEqual([]);
    for (const f of fns.filter((x) => GUARD_AFTER_ACT.includes(x.proname))) expect(f.src, f.sig).toMatch(/perform maintenance_guard\(\);/i);
    // "off" writes during a window for exactly these, and the other value asks the guard first (T-CH01-07)
    expect(fns.filter((f) => /p_state is distinct from 'off'/.test(f.src)).map((f) => f.proname)).toEqual(OFF_IN_WINDOW);
    for (const f of fns.filter((x) => OFF_IN_WINDOW.includes(x.proname))) expect(guardFirstButOff(f.src), f.sig).toBe(true);
    // save_draft writes only through save_draft_write (0156), so the sweep does not select it; it carries the guard first all the same
    const save = (await db.query<{ src: string }>(`select prosrc as src from pg_proc where proname = 'save_draft'`)).rows;
    expect(save.length).toBe(1); expect(guardFirst(save[0].src)).toBe(true);
    expect(names).not.toContain("save_draft_write");   // no role's to call
    // move_org_admin is no role's to call since 0171 (batch 13 S1 A, DEC-470): its callers call it as definer. It carries the guard first all the same
    const move = (await db.query<{ src: string }>(`select prosrc as src from pg_proc where proname = 'move_org_admin'`)).rows;
    expect(move.length).toBe(1); expect(guardFirst(move[0].src)).toBe(true);
    expect(names).not.toContain("move_org_admin");
    // the start and the stop of an owner recovery are the operator's commands on the server, and no role's to call; each carries the guard first all the same
    const recovery = (await db.query<{ n: string; src: string }>(`select proname as n, prosrc as src from pg_proc where proname in ('start_owner_recovery', 'stop_owner_recovery') order by 1`)).rows;
    expect(recovery.map((x) => [x.n, guardFirst(x.src)])).toEqual([["start_owner_recovery", true], ["stop_owner_recovery", true]]); for (const x of recovery) expect(names).not.toContain(x.n);
    // correct_god_entry writes only through append_god_entry and log_and_return (T-GOD02-09); it carries the guard first all the same
    const corr = (await db.query<{ src: string }>(`select prosrc as src from pg_proc where proname = 'correct_god_entry'`)).rows;
    expect(corr.length).toBe(1); expect(guardFirst(corr[0].src)).toBe(true);
    for (const f of fns.filter((x) => EXEMPT.includes(x.proname) && x.proname !== "set_maintenance" && x.proname !== "authorize_object_access"))
      expect(f.src, f.sig).not.toMatch(/\blog_and_return\(/);   // the act functions log through god_log_and_return, which calls no guard
  });

  it("the switch and the guard are server-only functions", async () => {
    for (const sig of ["set_maintenance(boolean,text,uuid,uuid,text)", "maintenance_guard(boolean)", "maintenance_view(uuid)"]) {
      for (const role of ["anon", "authenticated"])
        expect((await db.query<{ ok: boolean }>(`select has_function_privilege($1, $2, 'EXECUTE') ok`, [role, sig])).rows[0].ok, `${role} ${sig}`).toBe(false);
    }
  });
});

describe("DEC-126 maintenance flag discloses S's reason only to admitted users (security review of 0060; AC-02, F-035)", () => {
  it("an unadmitted user sees that recovery is in progress and since when, never the reason or who started it", async () => {
    const r = rid();
    await rpc("set_maintenance", [true, "restore from 2026-10-12 backup after a suspected leak", U.stephen, r]);
    try {
      const pending = await rpc<Record<string, unknown>>("maintenance_view", [U.pending]);
      expect(pending.active).toBe(true);
      expect(pending.started_at).toBeTruthy();
      expect(pending).not.toHaveProperty("reason");
      expect(pending).not.toHaveProperty("started_by");
      const member = await rpc<Record<string, unknown>>("maintenance_view", [U.demo]);
      expect(member.reason).toMatch(/suspected leak/);
      expect(member).not.toHaveProperty("started_by");   // the operator's email is S's own view
      const admin = await rpc<Record<string, unknown>>("maintenance_view", [U.stephen]);
      expect(admin.started_by).toBeTruthy();
      // the guard runs before a write function's own authorization, so its refusal names no reason
      await expect(rpc("add_member", [project, U.pending, U.pending, rid()])).rejects.toThrow(/ERR_MAINTENANCE: \[core:maintenance\] .* Recovery in progress since/);
      await expect(rpc("add_member", [project, U.pending, U.pending, rid()])).rejects.not.toThrow(/suspected leak/);
    } finally {
      await rpc("set_maintenance", [false, null, U.stephen, rid()]);
    }
  });
});

describe("S turns a switch off during a window, and never on (REQ-CH-04, REQ-UPD-03, DEC-592; T-CH01-07)", () => {
  for (const [fn, state] of [["set_remote_mcp", "remote_mcp_state"], ["set_entitlement_fetch", "entitlement_fetch_state"], ["set_update_check", "update_check_switch"]] as const) {
    const now = async () => (await db.query<{ s: string }>(`select ${state}() as s`)).rows[0].s;
    const inWindow = async (run: () => Promise<void>) => {
      await rpc("set_maintenance", [true, "restore drill", U.stephen, rid()]);
      try { await run(); } finally { await rpc("set_maintenance", [false, null, U.stephen, rid()]); }
    };
    it(`${fn}: off writes during a window, one time for one request, for S in the browser only`, async () => {
      await rpc(fn, ["on", U.stephen, rid()]);
      await inWindow(async () => {
        await expect(rpc(fn, ["off", U.demo, rid()])).rejects.toThrow("[core:not_owner]");
        for (const channel of ["paired", "agent"]) await expect(rpc(fn, ["off", U.stephen, rid(), channel])).rejects.toThrow("[channel:approval_needs_session]");
        expect(await now()).toBe("on");
        const id = rid();
        const first = await rpc(fn, ["off", U.stephen, id]);
        expect(first).toMatchObject({ status: "set", state: "off" });
        expect(await now()).toBe("off");
        expect(await rpc(fn, ["off", U.stephen, id])).toEqual(first);
        expect((await db.query(`select 1 from request_log where request_id = $1 and operation = $2 and actor_id = $3`, [id, fn, U.stephen])).rows.length).toBe(1);
        expect(await rpc(fn, ["off", U.stephen, rid()])).toEqual({ status: "unchanged", state: "off" });
      });
      expect(await now()).toBe("off");
    });
    it(`${fn}: on is refused during a window, and each value that is not off`, async () => {
      await rpc(fn, ["off", U.stephen, rid()]);
      await inWindow(async () => {
        for (const value of ["on", "OFF", "", null]) await expect(rpc(fn, [value, U.stephen, rid()]), String(value)).rejects.toThrow("ERR_MAINTENANCE: [core:maintenance]");
        expect(await now()).toBe("off");
      });
      await rpc(fn, ["on", U.stephen, rid()]);
      expect(await now()).toBe("on");
      await rpc(fn, ["off", U.stephen, rid()]);
    });
  }
});
