// T-GOD02-04b deciding evidence (spec section 26 REQ-GOD-05 and REQ-GOD-11; ADR-016 point 4; plan section 24 rows GOD-05 and 89;
// migration god_core_guards): each rule code the core's guards raise is set aside by a fixture act applying in the transaction
// that names it and the guard's subject, and refused as before without one, with another subject or with another code. The
// fixture act is written as tests/god_declaration.test.ts writes one (the restore writer, state applying in this transaction); the
// act functions that make a real one are tested in tests/god_acts.test.ts.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { AUTH_STAND_IN, authStandIn, open, openLocal, seed, withRollback, asRole, U, type Db } from "./db";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { GOD_CORE_CODES, GOD_NEVER_SET_ASIDE, GOD_OPERATIONS, godRuleCodes } from "@/domain/god";

let db: Db;
let project: string;
beforeAll(async () => { db = await open(); ({ project } = await seed(db)); });
afterAll(async () => { await db.close?.(); });

const INSTALLATION = "00000000-0000-0000-0000-000000000000";
const q = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;
const one = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await q<T>(sql, params))[0];
/** A fixture act applying in this transaction, naming `codes` and the subject; cyberos.god_act names it, as god_apply_act does.
 *  Returns the act's id. */
/** A fixture act in state applying. Its operation is gate2_accept unless `operation` names another: a handover row comes only
 *  from an act of hand_over_org_admin (revision v0.30, R23; migration 0204). */
async function applyingAct(codes: string[], kind: string, id: string, operation = "gate2_accept"): Promise<string> {
  const act = randomUUID();
  await q(`select set_config('cyberos.core_write', 'restore', true)`);
  await q(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256,
             state, applying_txid, approved_by, request_id)
           values ($1, $2, 'owner:fixture', $8, $3, $4, $5, $6, 's', encode(sha256('s'::bytea), 'hex'), 'applying', txid_current(), $2, $7)`,
    [act, U.stephen, codes, kind, id, "0".repeat(64), randomUUID(), operation]);
  await q(`select set_config('cyberos.core_write', '', true)`);
  await q(`select set_config('cyberos.god_act', $1, true)`, [act]);
  return act;
}
/** Runs `fn` in a transaction that is rolled back, inside the fixture act when one is given. */
const run = (fn: () => Promise<void>, act?: [string[], string, string]) =>
  withRollback(db, async () => { if (act) await applyingAct(...act); await fn(); });
/** The guard refuses with its code: without an act, with an act on another subject, and with an act naming another code. */
async function refusedAlways(code: string, kind: string, id: string, call: () => Promise<unknown>, answer = code) {
  const re = new RegExp(`\\[${answer.replace(/[[\]]/g, "\\$&")}\\]`);
  await run(async () => { await expect(call()).rejects.toThrow(re); });
  await run(async () => { await expect(call()).rejects.toThrow(re); }, [[code], kind, randomUUID()]);
  await run(async () => { await expect(call()).rejects.toThrow(re); }, [["C-26"], kind, id]);
}

/** The same for a status-form refusal, `{status: 'refused', reason: code}`. */
async function refusedAlwaysStatus(code: string, kind: string, id: string, call: () => Promise<unknown>) {
  const refused = { status: "refused", reason: code };
  await run(async () => { expect(await call()).toEqual(refused); });
  await run(async () => { expect(await call()).toEqual(refused); }, [[code], kind, randomUUID()]);
  await run(async () => { expect(await call()).toEqual(refused); }, [["C-26"], kind, id]);
}

const condSha = async () => (await one<{ s: string }>(`select encode(sha256(convert_to(profile_conditions(), 'UTF8')), 'hex') as s`)).s;
const keysSha = async () => (await one<{ s: string }>(`select encode(sha256(convert_to(member_keys_statement(), 'UTF8')), 'hex') as s`)).s;
const workstationProfile = async (evaluated: boolean) => (await one<{ id: string }>(
  `insert into profiles (name, runtime, route_class, model_id, evaluation_sha256) values ($1, 'ollama', 'local', 'x-1', $2) returning id`,
  [`p-${randomUUID()}`, evaluated ? "a".repeat(64) : null])).id;
const cloudProfile = async () => (await one<{ id: string }>(
  `insert into profiles (name, runtime, route_class, model_id, enabled, tier, adapter, endpoint, paid, est_cost_usd)
   values ($1, 'cloud:anthropic', 'cloud', 'm', true, 'T2', 'anthropic', 'https://api.anthropic.com/v1/messages', true, 0.05) returning id`,
  [`c-${randomUUID()}`])).id;
const identity = async (actor = U.stephen) => (await one<{ r: { identity_id: string } }>(
  `select register_service_identity($1, $2, false, now() + interval '30 days', $3, $2, $4) as r`,
  [`agent-${randomUUID().slice(0, 8)}`, actor, (randomUUID() + randomUUID()).replace(/-/g, ""), randomUUID()])).r.identity_id;   // a fresh credential fingerprint each

describe("the core's new rule codes are declared and asked of god_set_aside (DEC-385 S3; T-GOD02-04b)", () => {
  // the status-form codes of T-GOD02-04c (DEC-398): tests/god_set_aside_sdd.test.ts
  // person_is_answerable joins them with revision v0.26.8 (T-GOD02-09)
  const statusForm = ["admission_not_current", "member_keys_not_allowed", "not_key_owner", "person_is_answerable", "person_is_approver", "person_is_evidence_reviewer", "recovery_replaced"];
  const added = Object.keys(GOD_CORE_CODES).filter((c) => !["not_owner", "not_admitted", "maintenance", ...statusForm].includes(c));
  it("each is a refusal and what the person can do, a rule code a GOD act names, in god_rule_texts() as god.ts says", async () => {
    expect(added.sort()).toEqual(["answerable_not_admitted", "catalog_entry_incomplete", "conditions_not_confirmed", "estimate_not_cloud",
      "evaluation_missing", "identity_retired", "member_keys_cloud_only", "not_project_reader", "range_ended_once", "record_immutable",
      "removal_cause_member_only", "run_starter_not_identity", "statement_not_confirmed", "tier_not_allowed", "workstation_route_local",
      "workstation_runtime"]);
    const rows = await q<{ code: string; sentence: string }>(`select code, sentence from god_rule_texts()`);
    for (const c of added) {
      const sentence = GOD_CORE_CODES[c as keyof typeof GOD_CORE_CODES];
      expect(sentence, c).toMatch(/^This is refused because [^.]+\. [A-Z][^.]*\.$/);
      expect(godRuleCodes()[`core:${c}`]?.sentence, c).toBe(sentence);
      expect(rows.find((r) => r.code === `core:${c}`)?.sentence, c).toBe(sentence);
    }
  });
});

describe("each rule code of the core's guards is set aside in a fixture act and refused without one (REQ-GOD-05, REQ-GOD-11)", () => {
  it("core:record_immutable (forbid_change): a decision row is deleted only inside an act naming it and that row", async () => {
    // a decision that the recovery does not read: the decisions of the owner's role refuse with the cancel's code (T-GOD03-03)
    const id = (await one<{ id: string }>(`insert into installation_decisions (method, actor_id, email, request_id, reason, subject_user)
      values ('admission-ended', $1, 'x@example.test', $2, 'Left the organization', $3) returning id`, [U.stephen, randomUUID(), U.demo])).id;
    const del = () => q(`delete from installation_decisions where id = $1`, [id]);
    await refusedAlways("core:record_immutable", "installation_decisions", id, del);
    await run(async () => {
      await del();
      expect(await q(`select 1 from installation_decisions where id = $1`, [id])).toHaveLength(0);
    }, [["core:record_immutable"], "installation_decisions", id]);
    expect(await q(`select 1 from installation_decisions where id = $1`, [id])).toHaveLength(1);   // rolled back
  });
  it("core:record_immutable (forbid_truncate): a TRUNCATE names no row, so no act lets it through", async () => {
    await run(async () => { await expect(q(`truncate module_switches`)).rejects.toThrow(/\[core:record_immutable\].*TRUNCATE is refused/); });
    await run(async () => { await expect(q(`truncate module_switches`)).rejects.toThrow(/\[core:record_immutable\]/); },
      [["core:record_immutable"], "module_switches", randomUUID()]);
  });
  it("core:record_immutable and core:range_ended_once (range_end_guard): an ended window is deleted, or ended again, only inside an act", async () => {
    const id = (await one<{ id: string }>(`insert into maintenance_windows (reason, started_by, ended_at, ended_by) values ('fixture', $1, now(), $1) returning id`, [U.stephen])).id;
    const del = () => q(`delete from maintenance_windows where id = $1`, [id]);
    const reEnd = () => q(`update maintenance_windows set ended_at = now() + interval '1 minute' where id = $1`, [id]);
    const reword = () => q(`update maintenance_windows set reason = 'changed' where id = $1`, [id]);
    await refusedAlways("core:record_immutable", "maintenance_windows", id, del);
    await refusedAlways("core:range_ended_once", "maintenance_windows", id, reEnd);
    await refusedAlways("core:range_ended_once", "maintenance_windows", id, reword);
    await run(async () => { await del(); expect(await q(`select 1 from maintenance_windows where id = $1`, [id])).toHaveLength(0); },
      [["core:record_immutable"], "maintenance_windows", id]);
    await run(async () => { await reEnd(); await reword(); expect((await one<{ reason: string }>(`select reason from maintenance_windows where id = $1`, [id])).reason).toBe("changed"); },
      [["core:range_ended_once"], "maintenance_windows", id]);
    // each code sets aside its own rule only
    await run(async () => { await expect(reEnd()).rejects.toThrow(/\[core:range_ended_once\]/); }, [["core:record_immutable"], "maintenance_windows", id]);
  });
  it("core:record_immutable (object_guard): an object is deleted only inside an act naming it and its sha256", async () => {
    const sha = randomUUID().replace(/-/g, "").padEnd(64, "0");
    await q(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 1, 'text/plain', $2, $3)`, [sha, `fixture/${sha}`, U.stephen]);
    const del = () => q(`delete from objects where sha256 = $1`, [sha]);
    await refusedAlways("core:record_immutable", "objects", sha, del);
    await run(async () => { await del(); }, [["core:record_immutable"], "objects", sha]);
  });
  it("core:evaluation_missing and core:conditions_not_confirmed (set_profile_enabled)", async () => {
    const p = await workstationProfile(false);
    const enable = async (sha: string) => (await one<{ r: { status: string } }>(`select set_profile_enabled($1, true, $2, $3, $4) as r`, [p, sha, U.stephen, randomUUID()])).r;
    const good = await condSha();
    await refusedAlways("core:evaluation_missing", "profiles", p, () => enable(good));
    await run(async () => { expect((await enable(good)).status).toBe("enabled"); }, [["core:evaluation_missing"], "profiles", p]);
    const evaluated = await workstationProfile(true);
    const enableEvaluated = () => q(`select set_profile_enabled($1, true, $2, $3, $4)`, [evaluated, "c".repeat(64), U.stephen, randomUUID()]);
    await refusedAlways("core:conditions_not_confirmed", "profiles", evaluated, enableEvaluated);
    await run(async () => { await enableEvaluated(); }, [["core:conditions_not_confirmed"], "profiles", evaluated]);
  });
  it("core:statement_not_confirmed (set_member_keys)", async () => {
    const p = await cloudProfile();
    const allow = () => q(`select set_member_keys($1, true, $2, $3, $4)`, [p, "c".repeat(64), U.stephen, randomUUID()]);
    expect(await keysSha()).not.toBe("c".repeat(64));
    await refusedAlways("core:statement_not_confirmed", "profiles", p, allow);
    await run(async () => { await allow(); }, [["core:statement_not_confirmed"], "profiles", p]);
  });
  it("core:answerable_not_admitted (register_service_identity): the person answering is admitted, unless an act names it on the installation", async () => {
    const reg = () => q(`select register_service_identity('agent-x', $1, false, now() + interval '30 days', $2, $3, $4)`, [U.pending, "b".repeat(64), U.stephen, randomUUID()]);
    await refusedAlways("core:answerable_not_admitted", "installation", INSTALLATION, reg);
    await run(async () => { await reg(); }, [["core:answerable_not_admitted"], "installation", INSTALLATION]);
  });
  it("core:answerable_not_admitted (set_answerable_person): the same rule, unless an act names it on the identity (T-GOD02-08, audit M-4)", async () => {
    const id = await identity();
    const give = () => q(`select set_answerable_person($1, $2, $3, $4)`, [id, U.pending, U.stephen, randomUUID()]);
    await refusedAlways("core:answerable_not_admitted", "service_identities", id, give);
    await run(async () => {
      await give();
      expect((await one<{ a: string }>(`select answerable_user_id::text as a from service_identities where user_id = $1`, [id])).a).toBe(U.pending);
    }, [["core:answerable_not_admitted"], "service_identities", id]);
  });
  it("core:answerable_not_person: a user that does not exist, or is not a person, is a fact that no act sets aside, in both writers (T-GOD02-08, audit M-4)", async () => {
    const id = await identity(), agent = await identity();
    for (const who of [agent, randomUUID()]) {
      const reg = () => q(`select register_service_identity('agent-y', $1, false, now() + interval '30 days', $2, $3, $4)`, [who, "e".repeat(64), U.stephen, randomUUID()]);
      const give = () => q(`select set_answerable_person($1, $2, $3, $4)`, [id, who, U.stephen, randomUUID()]);
      await refusedAlways("core:answerable_not_admitted", "installation", INSTALLATION, reg, "core:answerable_not_person");
      await run(async () => { await expect(reg()).rejects.toThrow("[core:answerable_not_person]"); }, [["core:answerable_not_admitted"], "installation", INSTALLATION]);
      await refusedAlways("core:answerable_not_admitted", "service_identities", id, give, "core:answerable_not_person");
      await run(async () => { await expect(give()).rejects.toThrow("[core:answerable_not_person]"); }, [["core:answerable_not_admitted"], "service_identities", id]);
    }
    expect((await one<{ c: number }>(`select count(*)::int as c from god_not_a_rule_codes() where code = 'core:answerable_not_person'`)).c).toBe(1);
  });
  it("core:identity_retired (rotate_service_credential)", async () => {
    const id = await identity();
    await q(`select retire_service_identity($1, $2, $3)`, [id, U.stephen, randomUUID()]);
    const rotate = () => q(`select rotate_service_credential($1, now() + interval '30 days', $2, $3, $4)`, [id, "d".repeat(64), U.stephen, randomUUID()]);
    await refusedAlways("core:identity_retired", "service_identities", id, rotate);
    await run(async () => { await rotate(); }, [["core:identity_retired"], "service_identities", id]);
  });
  it("add_catalog_profile's rule codes, each a value the profiles table could store, asked on the installation (review round 1, M1)", async () => {
    type Entry = { runtime: string; route: string; model: string; tier: string | null; ref: string; est: number | null };
    const base: Entry = { runtime: "ollama", route: "local", model: "m-1", tier: "T1", ref: "evaluations/m-1.md", est: null };
    const add = (o: Partial<Entry>) => async () => {
      const e = { ...base, ...o };
      return (await one<{ r: { status: string } }>(`select add_catalog_profile($1, $2, $3, $4, null, $5, $6, $7, now(), null, null, $8, $9, $10) as r`,
        [`p-${randomUUID()}`, e.runtime, e.route, e.model, e.tier, e.ref, "a".repeat(64), e.est, U.stephen, randomUUID()])).r;
    };
    await run(async () => { expect((await add({})()).status).toBe("added"); });
    const cases: [string, Partial<Entry>][] = [
      ["core:catalog_entry_incomplete", { model: " " }],
      ["core:workstation_runtime", { runtime: "vllm" }],
      ["core:workstation_route_local", { route: "cloud" }],
      ["core:estimate_not_cloud", { est: 0.05 }],
      ["core:tier_not_allowed", { tier: "T0" }],
      ["core:evaluation_missing", { ref: "" }],
    ];
    for (const [code, o] of cases) {
      await refusedAlways(code, "installation", INSTALLATION, add(o));
      await run(async () => { expect((await add(o)()).status, code).toBe("added"); }, [[code], "installation", INSTALLATION]);
    }
    // a malformed SHA-256, which profiles cannot store, is an input of the wrong shape, never set aside (review round 2, L-c)
    const badSha = () => q(`select add_catalog_profile($1, 'ollama', 'local', 'm-1', null, 'T1', 'evaluations/m-1.md', 'not-hex', now(), null, null, null, $2, $3)`,
      [`p-${randomUUID()}`, U.stephen, randomUUID()]);
    await run(async () => { await expect(badSha()).rejects.toThrow(/\[core:input_shape\].*evaluation SHA-256/); }, [["core:evaluation_missing"], "installation", INSTALLATION]);
  });
  it("core:not_project_reader (god_entries_for_project): still answered not found without an act", async () => {
    const read = () => q(`select god_entries_for_project($1, $2)`, [project, U.outsider]);
    await refusedAlways("core:not_project_reader", "projects", project, read);
    await run(async () => { expect(await read()).toHaveLength(1); }, [["core:not_project_reader"], "projects", project]);
  });
});

describe("the codes declared before T-GOD02-04b are asked of god_set_aside where the core raises them", () => {
  it("core:not_owner (org_admin_view, admit_user) and module:not_owner (set_module_state), each on its subject", async () => {
    const view = () => q(`select org_admin_view($1)`, [U.demo]);
    await refusedAlways("core:not_owner", "installation", INSTALLATION, view);
    await run(async () => { await view(); }, [["core:not_owner"], "installation", INSTALLATION]);
    const admit = () => q(`select admit_user($1, 'pending@example.test', $2, $3)`, [U.pending, U.demo, randomUUID()]);
    await refusedAlways("core:not_owner", "users", U.pending, admit);
    await run(async () => { await admit(); }, [["core:not_owner"], "users", U.pending]);
    const sw = () => q(`select set_module_state('evolve', 'on', $1, $2)`, [U.demo, randomUUID()]);
    await refusedAlways("module:not_owner", "installation", INSTALLATION, sw);
    await run(async () => { await sw(); }, [["module:not_owner"], "installation", INSTALLATION]);
  });
  it("team:not_owner (separation_view)", async () => {
    const view = () => q(`select separation_view($1)`, [U.demo]);
    await refusedAlways("team:not_owner", "installation", INSTALLATION, view);
    await run(async () => { await view(); }, [["team:not_owner"], "installation", INSTALLATION]);
  });
  it("the status-form refusals with a declared code: end_admission's core:not_owner and save_provider_key's core:not_admitted", async () => {
    const person = randomUUID();
    await q(`insert into users (id, email, admitted_at) values ($1, $2, now())`, [person, `p-${person.slice(0, 8)}@example.test`]);
    const end = async () => (await one<{ r: { status: string; reason?: string } }>(`select end_admission($1, 'fixture', $2, $3) as r`, [person, U.demo, randomUUID()])).r;
    await refusedAlwaysStatus("core:not_owner", "users", person, end);
    await run(async () => { expect((await end()).status).not.toBe("refused"); }, [["core:not_owner"], "users", person]);
    const p = await cloudProfile();
    const save = async () => (await one<{ r: { status: string; reason?: string } }>(
      `select save_provider_key($1, $2, 'organization', 'Y2lwaGVy', 'bm9uY2U=', 1, $3, $4) as r`, [randomUUID(), p, U.pending, randomUUID()]).catch((e: Error) => ({ r: { status: "raised", reason: e.message } }))).r;
    await refusedAlwaysStatus("core:not_admitted", "profiles", p, save);
    // not admitted set aside, the organization slot still needs the owner: core:not_owner, its own rule
    await run(async () => { expect(await save()).toEqual({ status: "refused", reason: "core:not_owner" }); }, [["core:not_admitted"], "profiles", p]);
  });
});

describe("read_module_events and the owner's records (review round 1, M2 and L2)", () => {
  // read_module_events is no GOD operation (god.ts GOD_OPERATIONS), so no real act reaches its wraps: they are tested with a
  // fixture act, as the other wraps no act reaches yet are
  const read = (reader: string) => () => q(`select * from read_module_events($1, 0, 10)`, [reader]);
  it("module:stream_not_permitted: no module permits a reader, unless an act names it on the installation", async () => {
    await refusedAlways("module:stream_not_permitted", "installation", INSTALLATION, read("sdd"));
    await run(async () => { expect(await read("sdd")()).toHaveLength(0); }, [["module:stream_not_permitted"], "installation", INSTALLATION]);
  });
  it("module:module_off: a reader that is a module switched off reads nothing, unless an act names it on the installation", async () => {
    const off = () => q(`select set_module_state('evolve', 'off', $1, $2)`, [U.stephen, randomUUID()]);
    const STREAM = "module:stream_not_permitted";
    await run(async () => { await off(); await expect(read("evolve")()).rejects.toThrow(/\[module:stream_not_permitted\]/); });
    // the stream refusal set aside, the module's own refusal stands: with an act on another subject and with one naming another code
    await run(async () => { await off(); await expect(read("evolve")()).rejects.toThrow(/\[module:evolve:off\]/); }, [[STREAM], "installation", INSTALLATION]);
    await run(async () => { await off(); await expect(read("evolve")()).rejects.toThrow(/\[module:stream_not_permitted\]/); }, [[STREAM, "module:module_off"], "installation", randomUUID()]);
    await run(async () => { await off(); await expect(read("evolve")()).rejects.toThrow(/\[module:evolve:off\]/); }, [[STREAM, "C-26"], "installation", INSTALLATION]);
    await run(async () => { await off(); expect(await read("evolve")()).toHaveLength(0); }, [[STREAM, "module:module_off"], "installation", INSTALLATION]);
  });
  it("range_end_guard asks god_set_aside for the owner's record too (revision v0.29, T-GOD03-03): only an act naming the code on the row lets it through", async () => {
    const row = await one<{ id: string }>(`select id from org_admins where effective_to is null limit 1`);
    const del = () => q(`delete from org_admins where id = $1`, [row.id]);
    const rewrite = () => q(`update org_admins set effective_from = effective_from - interval '1 second' where id = $1`, [row.id]);
    await run(async () => { await expect(del()).rejects.toThrow(/\[core:record_immutable\]/); }, [["core:range_ended_once"], "org_admins", row.id]);
    await run(async () => { await expect(rewrite()).rejects.toThrow(/\[core:range_ended_once\]/); }, [["core:range_ended_once"], "org_admins", randomUUID()]);
    await run(async () => { await del(); expect(await q(`select 1 from org_admins where id = $1`, [row.id])).toEqual([]); }, [["core:record_immutable"], "org_admins", row.id]);
    await run(async () => { await rewrite(); }, [["core:range_ended_once"], "org_admins", row.id]);
  });
});

describe("who is S: set_first_owner_email's closed step and users_kind_fixed raise god:not_owner, which only an act that names it on the subject sets aside (DEC-370 B3, DEC-395; revision v0.29, T-GOD03-02)", () => {
  // an act naming every rule code a GOD act names, on the refusal's own subject, but not god:not_owner; and one that names
  // god:not_owner on another subject. The act that names it on the subject: the T-GOD03-02 block below
  const every = () => Object.keys(godRuleCodes()).filter((c) => c !== "god:not_owner");
  it("the first-owner step, closed once an organization owner exists, stays closed inside an act that does not name god:not_owner on the installation", async () => {
    const set = () => q(`select set_first_owner_email($1)`, [`new-${randomUUID().slice(0, 8)}@first-owner.example.test`]);
    const re = /ERR_FORBIDDEN: \[god:not_owner\] The first-owner step is closed once an organization owner exists or has existed\./;
    await run(async () => { await expect(set()).rejects.toThrow(re); });
    await run(async () => { await expect(set()).rejects.toThrow(re); }, [every(), "installation", INSTALLATION]);
    await run(async () => { await expect(set()).rejects.toThrow(re); }, [["god:not_owner"], "installation", randomUUID()]);
  });
  it("a person never becomes an identity, nor an identity a person, inside an act that does not name god:not_owner on the person; an admitted person stays a person by the table's check", async () => {
    const id = await identity();
    const toService = () => q(`update users set kind = 'service' where id = $1`, [U.demo]);
    const toPerson = () => q(`update users set kind = 'person' where id = $1`, [id]);
    const re = /ERR_FORBIDDEN: \[god:not_owner\] A person never becomes an agent or service identity, nor an identity a person\./;
    await run(async () => { await expect(toService()).rejects.toThrow(re); });
    await run(async () => { await expect(toService()).rejects.toThrow(re); }, [every(), "users", U.demo]);
    await run(async () => { await expect(toPerson()).rejects.toThrow(re); }, [every(), "users", id]);
    await run(async () => { await expect(toService()).rejects.toThrow(re); }, [["god:not_owner"], "users", id]);
    await run(async () => { await expect(toService()).rejects.toThrow(/users_service_never_admitted/); }, [["god:not_owner"], "users", U.demo]);
  });
});

describe("the act path's own refusals are never set aside: a fixture act naming their codes, or every code, lets none through (revision v0.26.7, DEC-399)", () => {
  // an act naming every rule code a GOD act names and every code never set aside, on the refusal's own subject
  const every = () => [...Object.keys(godRuleCodes()), ...GOD_NEVER_SET_ASIDE];
  const token = (identity: string, actor: string) =>
    q(`select create_direction_token($1, 's-04b', now() + interval '1 hour', $2, $3, $4)`, [identity, "d".repeat(64), actor, randomUUID()]);
  it("create_direction_token: core:not_admitted and core:not_owner, which it raised before, and its god: codes let no one through", async () => {
    const admitted = /^ERR_FORBIDDEN: \[god:direction_not_admitted\] Only an admitted person makes a direction token\.$/;
    const notMaker = /^ERR_NOT_FOUND: \[god:not_direction_maker\]/;
    for (const codes of [["core:not_admitted", "core:not_owner"], ["god:direction_not_admitted", "god:not_direction_maker"], every()]) {
      await withRollback(db, async () => {
        const i = await identity();
        await applyingAct(codes, "service_identities", i);
        await expect(token(i, U.pending)).rejects.toThrow(admitted);
      });
      await withRollback(db, async () => {
        const i = await identity();
        await applyingAct(codes, "service_identities", i);
        await expect(token(i, U.demo)).rejects.toThrow(notMaker);   // neither the answerable person nor S: not found, inside any act
      });
    }
    // and its maker still makes one (the identity answers to S here)
    await withRollback(db, async () => { const i = await identity(); expect((await one<{ r: { status: string } }>(`select create_direction_token($1, 's-04b', now() + interval '1 hour', $2, $3, $4) as r`, [i, "e".repeat(64), U.stephen, randomUUID()])).r.status).toBe("created"); });
  });
  it("grant_god: a person not admitted is not granted GOD inside an act naming every code on that person", async () => {
    await run(async () => {
      await expect(q(`select grant_god($1, $2, $3)`, [U.pending, U.stephen, randomUUID()])).rejects.toThrow(/^ERR_UNPROCESSABLE: \[god:holder_not_admitted\] Only an admitted person is granted GOD\. Detail: holder must be an admitted human user$/);
    }, [every(), "users", U.pending]);
    await run(async () => {
      await expect(q(`select grant_god($1, 'a standing statement', $2, $3, 'session')`, [U.demo, U.stephen, randomUUID()])).rejects.toThrow(/^ERR_UNPROCESSABLE: \[god:statement_not_for_person\]/);
    }, [every(), "users", U.demo]);
  });
  it("cancel_god_act and approve_god_act: an act no longer proposed is refused inside an act naming every code on it", async () => {
    await withRollback(db, async () => {
      const done = randomUUID();
      await q(`select set_config('cyberos.core_write', 'restore', true)`);
      await q(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256,
                 state, approved_by, request_id, decided_at)
               values ($1, $2, 'owner:fixture', 'gate2_accept', '{C-26}', 'submissions', $3, $4, 's', encode(sha256('s'::bytea), 'hex'), 'cancelled', null, $5, now())`,
        [done, U.stephen, randomUUID(), "0".repeat(64), randomUUID()]);
      await q(`select set_config('cyberos.core_write', '', true)`);
      await applyingAct(every(), "god_acts", done);
      const conflict = /^ERR_CONFLICT: \[god:act_not_proposed\] Only a proposed GOD act is approved or cancelled\. Detail: this GOD act is cancelled/;
      await db.exec("savepoint a");   // the transaction kept usable for the approval's attempt
      await expect(q(`select cancel_god_act($1, $2, $3)`, [done, U.stephen, randomUUID()])).rejects.toThrow(conflict);
      await db.exec("rollback to savepoint a");
      await expect(q(`select approve_god_act($1, encode(sha256('s'::bytea), 'hex'), $2, $3)`, [done, U.stephen, randomUUID()]))
        .rejects.toThrow(/^ERR_CONFLICT: \[god:act_not_proposed\] Only a proposed GOD act is approved or cancelled\. Detail: this GOD act is cancelled/);
    });
  });
  it("god_set_aside answers no for every code never set aside, even when the applying act names it on the subject asked", async () => {
    await run(async () => {
      for (const c of GOD_NEVER_SET_ASIDE) expect((await one<{ y: boolean }>(`select god_set_aside($1, 'users', $2::text) as y`, [c, U.demo])).y, c).toBe(false);
      expect((await one<{ y: boolean }>(`select god_set_aside('C-26', 'users', $1::text) as y`, [U.demo])).y).toBe(true);
    }, [every(), "users", U.demo]);
  });
});

describe("review round 2: the rule codes of set_member_keys, remove_provider_key and god_run_started_by, and every wrap's subject", () => {
  it("core:member_keys_cloud_only (set_member_keys): a member-keys decision for a workstation profile", async () => {
    const p = await workstationProfile(true);
    const allow = async () => q(`select set_member_keys($1, true, $2, $3, $4)`, [p, await keysSha(), U.stephen, randomUUID()]);
    await refusedAlways("core:member_keys_cloud_only", "profiles", p, allow);
    await run(async () => { await allow(); }, [["core:member_keys_cloud_only"], "profiles", p]);
  });
  it("core:removal_cause_member_only (remove_provider_key): cause removed_by_s for the organization's slot", async () => {
    const p = await cloudProfile();
    const remove = async () => (await one<{ r: { status: string } }>(`select remove_provider_key($1, 'organization', null, 'removed_by_s', $2, $3) as r`,
      [p, U.stephen, randomUUID()])).r;
    await refusedAlways("core:removal_cause_member_only", "profiles", p, remove);
    await run(async () => { expect((await remove()).status).toBe("none"); }, [["core:removal_cause_member_only"], "profiles", p]);
    // the disjuncts the table cannot store stay an input of the wrong shape
    await run(async () => { await expect(q(`select remove_provider_key($1, 'organization', $2, 'removed_by_owner', $2, $3)`, [p, U.stephen, randomUUID()]))
      .rejects.toThrow(/\[core:input_shape\]/); }, [["core:removal_cause_member_only"], "profiles", p]);
  });
  it("core:run_starter_not_identity (god_run_started_by): a person's id as started_by; no act reaches it, so a fixture act", async () => {
    const started = () => q(`select god_run_started_by($1::jsonb)`, [JSON.stringify({ started_by: U.stephen })]);
    await refusedAlways("core:run_starter_not_identity", "installation", INSTALLATION, started);
    await run(async () => { expect(await started()).toHaveLength(1); }, [["core:run_starter_not_identity"], "installation", INSTALLATION]);
    await run(async () => { await expect(q(`select god_run_started_by($1::jsonb)`, [JSON.stringify({ started_by: randomUUID() })])).rejects.toThrow(/\[core:record_missing\]/); });
  });
  it("the status-form wraps: save_provider_key's and set_member_keys' core:not_owner, remove_provider_key's core:not_admitted", async () => {
    const p = await cloudProfile();
    const status = async (sql: string, params: unknown[]) => (await one<{ r: { status: string; reason?: string } }>(sql, params)).r;
    const save = () => status(`select save_provider_key($1, $2, 'organization', 'Y2lwaGVy', 'bm9uY2U=', 1, $3, $4) as r`, [randomUUID(), p, U.demo, randomUUID()]);
    await refusedAlwaysStatus("core:not_owner", "profiles", p, save);
    // set aside, the save goes on to store the key: the fixture's ciphertext is not one the table takes, so its own check answers
    await run(async () => { await expect(save()).rejects.toThrow(/provider_keys_ciphertext_check/); }, [["core:not_owner"], "profiles", p]);
    const members = async () => status(`select set_member_keys($1, true, $2, $3, $4) as r`, [p, await keysSha(), U.demo, randomUUID()]);
    await refusedAlwaysStatus("core:not_owner", "profiles", p, members);
    await run(async () => { expect((await members()).status).not.toBe("refused"); }, [["core:not_owner"], "profiles", p]);
    const remove = () => status(`select remove_provider_key($1, 'organization', null, 'removed_by_owner', $2, $3) as r`, [p, U.pending, randomUUID()]);
    await refusedAlwaysStatus("core:not_admitted", "profiles", p, remove);
    // not admitted set aside, the owner check still applies, with its own code (T-GOD02-04c)
    await run(async () => { expect(await remove()).toEqual({ status: "refused", reason: "core:not_key_owner" }); }, [["core:not_admitted"], "profiles", p]);
  });
  it("every god_set_aside call in an operation's function passes that operation's subject (review round 2, L-a)", () => {
    const snapshot = readFileSync(join(__dirname, "..", "supabase/schema.snapshot.sql"), "utf8");
    const ops = Object.values(GOD_OPERATIONS as Record<string, { fn: string | null; subjectKind: string | null; idArg: string | null; kindArg?: string }>);
    const problems: string[] = [];
    let seen = 0;
    for (const fn of new Set(ops.map((o) => o.fn).filter((f): f is string => !!f))) {
      const allowed = ops.filter((o) => o.fn === fn).map((o) => [o.subjectKind === null ? o.kindArg : `'${o.subjectKind}'`, o.idArg ?? (o.subjectKind === "users" ? "p_actor" : "god_installation_id()")].join(", "));   // users with no idArg: the actor's own record (DEC-385 S2)
      const bodies = [...snapshot.matchAll(new RegExp(`^CREATE OR REPLACE FUNCTION public\\.${fn}\\([\\s\\S]*?\\$function\\$;`, "gm"))].map((m) => m[0]);
      for (const b of bodies) for (const m of b.matchAll(/god_set_aside\('[^']+', ((?:[^()]|\([^()]*\))*)\)/g)) {
        seen++;
        if (!allowed.includes(m[1])) problems.push(`${fn}: ${m[1]}`);
      }
    }
    expect(seen).toBeGreaterThan(20);
    expect(problems).toEqual([]);
  });
});

describe("the module switch is set aside by an act naming module:module_off, asked with the act's own subject (ADR-014 point 4, ADR-016 point 4)", () => {
  // the trigger is per statement and names no row: as maintenance_guard does, module_write_allowed asks with the applying act's
  // subject, whatever tables its operation writes. The writes run under service_role, as a route's request does
  const pkg = async () => (await one<{ id: string }>(`select id from packages limit 1`))?.id ?? randomUUID();
  const sddOff = () => q(`select set_module_state('sdd', 'off', $1, $2)`, [U.stephen, randomUUID()]);
  const OFF = /\[module:sdd:off\]/;
  it("create_package with SDD off: refused without an act and with an act naming another code; an act naming module:module_off on its project writes packages and authorizations", async () => {
    const title = `switch-${randomUUID().slice(0, 8)}`;
    const create = () => asRole(db, "service_role", async () => (await one<{ r: { package_id: string } }>(
      `select create_package($1, $2, $3, $4) as r`, [project, title, U.stephen, randomUUID()])).r);
    await run(async () => { await sddOff(); await expect(create()).rejects.toThrow(OFF); });
    await run(async () => { await sddOff(); await expect(create()).rejects.toThrow(OFF); }, [["C-26"], "projects", project]);
    await run(async () => {
      await sddOff();
      const { package_id } = await create();
      expect(await q(`select 1 from packages where id = $1 and title = $2`, [package_id, title])).toHaveLength(1);
      expect(await q(`select 1 from authorizations where package_id = $1`, [package_id])).toHaveLength(1);
    }, [["module:module_off"], "projects", project]);
    expect(await q(`select 1 from packages where title = $1`, [title])).toHaveLength(0);   // rolled back
  });
  it("a real TRUNCATE under service_role, inside an act naming module:module_off on the table's record, is refused and changes nothing", async () => {
    // SDD's kinds no foreign key references and no other trigger guards against TRUNCATE; service_role is granted TRUNCATE on one
    // inside the rolled-back transaction, so only module_record_guard decides
    const [leaf] = (await q<{ t: string }>(`select k.record_kind as t from module_record_kinds k where k.module = 'sdd'
        and not exists (select 1 from pg_constraint f where f.contype = 'f' and f.confrelid = ('public.' || k.record_kind)::regclass)
        and not exists (select 1 from pg_trigger g join pg_proc p on p.oid = g.tgfoid where g.tgrelid = ('public.' || k.record_kind)::regclass
                        and (g.tgtype::int & 32) <> 0 and p.proname <> 'module_record_guard')
      order by 1`)).map((r) => r.t);
    expect(leaf).toBeTruthy();
    const count = async () => (await one<{ n: number }>(`select count(*)::int as n from public."${leaf}"`)).n;
    await run(async () => {
      await sddOff();
      await q(`grant truncate on public."${leaf}" to service_role`);
      const before = await count();
      await q("savepoint tr");
      // as the route's role, through the one helper (privileges.test.ts, F-09); the savepoint's rollback inside it leaves the
      // transaction usable, so the helper's reset runs
      const err = await asRole(db, "service_role", async () => {
        const e = await q(`truncate public."${leaf}"`).then(() => null, (x: Error) => x);
        await q("rollback to savepoint tr");
        return e;
      });
      expect(err?.message, leaf).toMatch(OFF);
      expect(await count()).toBe(before);
    }, [["module:module_off"], leaf, randomUUID()]);
  });
  it("a TRUNCATE names no record: no act lets it through (module_record_guard marks the statement's kind)", async () => {
    const id = await pkg();
    const allowed = (op: string) => asRole(db, "service_role", async () => {
      await q(`select set_config('cyberos.module_guard_op', $1, true)`, [op]);
      return (await one<{ ok: boolean }>(`select module_write_allowed('sdd', 'public.packages'::regclass) as ok`)).ok;
    });
    await run(async () => { await sddOff(); expect(await allowed("UPDATE")).toBe(true); expect(await allowed("TRUNCATE")).toBe(false); },
      [["module:module_off"], "packages", id]);
  });
});

describe("who is S, the holdings and the operations of an act: each settable code is refused without an act and set aside by one that names it (revision v0.29, Q32 A, DEC-427, DEC-507; T-GOD03-02)", () => {
  const forbidden = (code: string) => new RegExp(`^ERR_[A-Z_]+: \\[${code}\\] `);
  const rid = () => randomUUID();
  const sha = (t: string) => (t + "0".repeat(64)).replace(/[^0-9a-f]/g, "a").slice(0, 64);
  /** A person with a Google sign-in account and a users row, admitted or not: the identity checks of the owner's role pass. */
  const person = async (admitted = true) => {
    const id = randomUUID(); const email = `p.${id.slice(0, 8)}@who-is-s.example.test`;
    await q(`insert into auth.users (id, email, email_confirmed_at, is_anonymous, role) values ($1, $2, now(), false, 'authenticated')`, [id, email]);
    await q(`insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'google')`,
      [`g-${id}`, id, JSON.stringify({ email, email_verified: true })]);
    await q(`insert into users (id, email, admitted_at) values ($1, $2, ${admitted ? "now()" : "null"})`, [id, email]);
    return { id, email };
  };
  const status = async (sql: string, p: unknown[]) => (await one<{ r: { status: string } & Record<string, unknown> }>(sql, p)).r;
  /** Refused with `code` without an act, then the same call inside a fixture act that names `codes` on the subject succeeds. */
  async function settable(code: string, kind: string, id: string, call: () => Promise<unknown>, done: (r: unknown) => void, codes = [code]) {
    await run(async () => { await expect(call()).rejects.toThrow(forbidden(code)); });
    await run(async () => { await expect(call()).rejects.toThrow(forbidden(code)); }, [[code], kind, randomUUID()]);
    await run(async () => { done(await call()); }, [codes, kind, id]);
  }
  beforeAll(async () => { await authStandIn(db); });

  it("grant_god and revoke_god: god:not_owner for anyone but S, and god:session_only on another channel; each a holding entry", async () => {
    // each call grants GOD to a new person, inside a transaction that is rolled back
    const call = (actor: string, channel = "session") => async () => {
      const p = await person();
      return status(`select grant_god($1::uuid, $2::uuid, $3::uuid, $4::text) as r`, [p.id, actor, rid(), channel]);
    };
    await run(async () => { await expect(call(U.demo)()).rejects.toThrow(forbidden("god:not_owner")); });
    await run(async () => { await expect(call(U.stephen, "agent")()).rejects.toThrow(forbidden("god:session_only")); });
    await run(async () => {
      await applyingAct(["god:not_owner", "god:session_only"], "users", "00000000-0000-0000-0000-00000000aaaa");   // another subject
      await expect(call(U.demo, "agent")()).rejects.toThrow(forbidden("god:session_only"));
    });
    await run(async () => {
      const p = await person();
      await applyingAct(["god:not_owner", "god:session_only"], "users", p.id);
      expect(await status(`select grant_god($1::uuid, $2::uuid, $3::uuid, 'agent') as r`, [p.id, U.demo, rid()])).toMatchObject({ status: "granted" });
      expect(await q(`select granted_by from god_holders where user_id = $1 and effective_to is null`, [p.id])).toEqual([{ granted_by: U.demo }]);
      expect(await q(`select entry_kind, operation, granter_id from god_record where holder_id = $1 order by seq`, [p.id]))
        .toEqual([{ entry_kind: "grant", operation: "grant_god", granter_id: U.demo }]);
      expect(await status(`select revoke_god($1, $2, $3, 'agent') as r`, [p.id, U.demo, rid()])).toMatchObject({ status: "revoked" });
      expect(await q(`select entry_kind from god_record where holder_id = $1 order by seq`, [p.id])).toEqual([{ entry_kind: "grant" }, { entry_kind: "revocation" }]);
    });
  });
  it("correct_god_entry (god:not_corrector), set_answerable_person (god:not_answerable_changer) and revoke_direction_token (god:not_token_revoker, on its token row since T-GOD03-03)", async () => {
    // the entry to correct: S's grant of GOD to a person, in the same transaction
    const entry = async () => {
      await q(`select grant_god($1::uuid, $2::uuid, $3::uuid, 'session')`, [U.demo, U.stephen, rid()]);
      return (await one<{ seq: string }>(`select max(seq)::text as seq from god_record`)).seq;
    };
    await settable("god:not_corrector", "installation", INSTALLATION,
      async () => status(`select correct_god_entry($1::bigint, 'The operation was another.', '{"operation": "x"}'::jsonb, $2, $3) as r`, [await entry(), U.demo, rid()]),
      (r) => expect(r).toMatchObject({ status: "recorded" }));
    await withRollback(db, async () => {
      const i = await identity();
      await db.exec("savepoint s");
      await expect(q(`select set_answerable_person($1, $2, $3, $4)`, [i, U.demo, U.demo, rid()])).rejects.toThrow(forbidden("god:not_answerable_changer"));
      await db.exec("rollback to savepoint s");
      await applyingAct(["god:not_answerable_changer"], "service_identities", i);
      expect(await status(`select set_answerable_person($1, $2, $3, $4) as r`, [i, U.demo, U.demo, rid()])).toMatchObject({ status: "changed" });
    });
    await withRollback(db, async () => {
      const i = await identity();
      await q(`select create_direction_token($1, 's-who', now() + interval '1 hour', $2, $3, $4)`, [i, sha("who"), U.stephen, rid()]);
      const [{ id: token }] = await q<{ id: string }>(`select id from god_direction_tokens where identity = $1`, [i]);
      await db.exec("savepoint s");
      await expect(q(`select revoke_direction_token($1, $2, $3)`, [token, U.demo, rid()])).rejects.toThrow(/^ERR_NOT_FOUND: \[god:not_token_revoker\] /);
      await db.exec("rollback to savepoint s");
      // an act on the installation, or on another token, does not set it aside: the token row is the subject (DEC-430)
      await applyingAct(["god:not_token_revoker"], "installation", INSTALLATION);
      await db.exec("savepoint i");
      await expect(q(`select revoke_direction_token($1, $2, $3)`, [token, U.demo, rid()])).rejects.toThrow(/^ERR_NOT_FOUND: \[god:not_token_revoker\] /);
      await db.exec("rollback to savepoint i");
      await q(`select set_config('cyberos.god_act', '', true)`);
      await applyingAct(["god:not_token_revoker"], "god_direction_tokens", token);
      expect(await status(`select revoke_direction_token($1, $2, $3) as r`, [token, U.demo, rid()])).toMatchObject({ status: "revoked" });
    });
  });
  it("the owner's handover: god:not_owner for anyone but S, for the owner's own name and for a person not admitted; by an act it records the act and keeps a pending recovery", async () => {
    await withRollback(db, async () => {
      const p = await person();
      await db.exec("savepoint s");
      await expect(q(`select hand_over_org_admin($1, $2, $3)`, [p.id, U.demo, rid()])).rejects.toThrow(forbidden("god:not_owner"));
      await db.exec("rollback to savepoint s");
      expect(await status(`select hand_over_org_admin($1, $2, $3) as r`, [U.stephen, U.stephen, rid()])).toEqual({ status: "refused", reason: "god:not_owner", cause: "self" });
      const away = await person(false);
      expect(await status(`select hand_over_org_admin($1, $2, $3) as r`, [away.id, U.stephen, rid()])).toEqual({ status: "refused", reason: "god:not_owner", cause: "not-admitted" });
      // a recovery is pending; the act's handover keeps it, and its decision names the act
      expect((await status(`select start_owner_recovery($1, 'Pat Operator', 'Locked out', $2) as r`, [(await person()).email, rid()])).status).toBe("started");
      const act = await applyingAct(["god:not_owner"], "users", away.id, "hand_over_org_admin");
      const r = await status(`select hand_over_org_admin($1, $2, $3) as r`, [away.id, U.demo, rid()]);
      expect(r).toMatchObject({ status: "moved", from_user_id: U.stephen, to_user_id: away.id });
      expect(await q(`select method, god_act_id from installation_decisions where id = $1`, [r.decision_id])).toEqual([{ method: "handover", god_act_id: act }]);
      expect((await one<{ n: number }>(`select count(*)::int as n from owner_recovery_pending()`)).n).toBe(1);
    });
  });
  it("an identity becomes S only by an act that names god:not_owner on it: the handover's identity checks and owner_never_service", async () => {
    await withRollback(db, async () => {
      const i = await identity();
      await db.exec("savepoint s");
      await expect(q(`insert into org_admins (user_id, created_by) values ($1, $2)`, [i, U.stephen])).rejects.toThrow(forbidden("god:not_owner"));
      await db.exec("rollback to savepoint s");
      expect((await status(`select hand_over_org_admin($1, $2, $3) as r`, [i, U.stephen, rid()])).status).toBe("refused");
      await applyingAct(["god:not_owner"], "users", i, "hand_over_org_admin");
      expect(await status(`select hand_over_org_admin($1, $2, $3) as r`, [i, U.stephen, rid()])).toMatchObject({ status: "moved", to_user_id: i });
      expect((await one<{ y: boolean }>(`select is_org_admin($1) as y`, [i])).y).toBe(true);
    });
  });
  it("users_kind_fixed, set_first_owner_email and end_admission of S: god:not_owner, set aside by an act that names it on the record", async () => {
    await settable("god:not_owner", "users", U.pending, () => q(`update users set kind = 'service' where id = $1 returning kind`, [U.pending]),
      (r) => expect(r).toEqual([{ kind: "service" }]));
    await settable("god:not_owner", "installation", INSTALLATION, () => q(`select set_first_owner_email('first.owner@example.test')`),
      (r) => expect(r).toHaveLength(1));
    await settable("god:not_owner", "users", U.stephen,
      () => status(`select end_admission($1, 'Left', $1, $2) as r`, [U.stephen, rid()]), (r) => expect(r).toMatchObject({ status: "ended" }),
      // S's other refusals, which the same act names on S: S is an approver and answers for identities in the seed
      ["god:not_owner", "core:person_is_approver", "core:person_is_evidence_reviewer", "core:person_is_answerable"]);
  });
  it("register_service_identity, rotate_service_credential and retire_service_identity by anyone but S: god:not_owner", async () => {
    await settable("god:not_owner", "installation", INSTALLATION,
      () => status(`select register_service_identity('agent who', $1, false, now() + interval '30 days', $2, $3, $4) as r`, [U.stephen, sha("reg"), U.demo, rid()]),
      (r) => expect(r).toMatchObject({ status: "registered" }));
    await withRollback(db, async () => {
      const i = await identity();
      await db.exec("savepoint s");
      await expect(q(`select rotate_service_credential($1, now() + interval '30 days', $2, $3, $4)`, [i, sha("rot"), U.demo, rid()])).rejects.toThrow(forbidden("god:not_owner"));
      await db.exec("rollback to savepoint s");
      await q(`select grant_god($1, 'This identity may set aside any rule (R-54).', $2, $3, 'session')`, [i, U.stephen, rid()]);
      await db.exec("savepoint t");
      await expect(q(`select retire_service_identity($1, $2, $3)`, [i, U.demo, rid()])).rejects.toThrow(forbidden("god:not_owner"));
      await db.exec("rollback to savepoint t");
      await applyingAct(["god:not_owner", "core:not_owner"], "service_identities", i);
      expect(await status(`select rotate_service_credential($1, now() + interval '30 days', $2, $3, $4) as r`, [i, sha("rot"), U.demo, rid()])).toMatchObject({ status: "rotated" });
      expect((await status(`select retire_service_identity($1, $2, $3) as r`, [i, U.demo, rid()])).status).toBe("retired");
    });
  });
  it("the approval inbox and the paired credential: their guards' rule codes, set aside by an act that names them on the record", async () => {
    await withRollback(db, async () => {
      const raised = await status(`select raise_request('open_choice', null, $1::jsonb, 'r', 'g', 'd', $2, $3) as r`,
        [JSON.stringify({ question: "Held open?" }), U.demo, rid()]);
      const request = (raised.request as { id: string }).id;
      await db.exec("savepoint s");
      await expect(q(`select withdraw_request($1, $2, $3)`, [request, U.outsider, rid()])).rejects.toThrow(/^ERR_NOT_FOUND: \[agent:not_request_party\] /);
      await db.exec("rollback to savepoint s");
      await applyingAct(["agent:not_request_party"], "approval_requests", request);
      expect(await status(`select withdraw_request($1, $2, $3) as r`, [request, U.outsider, rid()])).toMatchObject({ status: "withdrawn" });
    });
    await withRollback(db, async () => {
      const [{ id: cred }] = await q<{ id: string }>(`insert into paired_credentials (user_id, device_label, source, hash, expires_at)
        values ($1, 'who laptop', 'cli', $2, now() + interval '1 day') returning id`, [U.demo, sha("cred-who")]);
      await db.exec("savepoint s");
      await expect(q(`select revoke_paired_credential($1, $2, $3)`, [cred, U.outsider, rid()])).rejects.toThrow(/^ERR_NOT_FOUND: \[channel:not_credential_party\] /);
      await db.exec("rollback to savepoint s");
      await applyingAct(["channel:not_credential_party"], "paired_credentials", cred);
      expect(await status(`select revoke_paired_credential($1, $2, $3) as r`, [cred, U.outsider, rid()])).toMatchObject({ status: "revoked" });
    });
  });
  it("the cancel of a pending recovery: never set aside; refused to an S who got the role by a GOD act and to the S that one handed over to, until the recovery's sign-in (ADR-016 point 2)", async () => {
    // a database of its own: each step commits, as the chain reads the decisions' times, which one transaction would make equal
    const x = await openLocal();
    try {
      await seed(x); await x.exec(AUTH_STAND_IN);
      const xq = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await x.query<T>(sql, p)).rows;
      const xr = async (sql: string, p: unknown[]) => (await xq<{ r: Record<string, unknown> & { status: string } }>(sql, p))[0].r;
      const xperson = async () => {
        const id = randomUUID(); const email = `p.${id.slice(0, 8)}@who-is-s.example.test`;
        await xq(`insert into auth.users (id, email, email_confirmed_at, is_anonymous, role) values ($1, $2, now(), false, 'authenticated')`, [id, email]);
        await xq(`insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'google')`, [`g-${id}`, id, JSON.stringify({ email, email_verified: true })]);
        await xq(`insert into users (id, email, admitted_at) values ($1, $2, now())`, [id, email]);
        return { id, email };
      };
      const refusedCancel = async (actor: string, decision: unknown) => {
        await expect(xq(`select cancel_owner_recovery($1, $2, $3)`, [actor, decision, rid()])).rejects.toThrow(forbidden("god:recovery_cancel_not_owner"));
      };
      const heir = await xperson(); const next = await xperson(); const named = await xperson();
      const started = await xr(`select start_owner_recovery($1, 'Pat Operator', 'Locked out', $2) as r`, [named.email, rid()]);
      // a GOD act hands the role over: its decision names the act, and the recovery stays pending
      await x.exec("begin");
      const act = randomUUID();
      await xq(`select set_config('cyberos.core_write', 'restore', true)`);
      await xq(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256,
                  state, applying_txid, approved_by, request_id)
                values ($1, $2, 'owner:fixture', 'hand_over_org_admin', '{god:not_owner}', 'users', $3, $4, 's', encode(sha256('s'::bytea), 'hex'), 'applying', txid_current(), $2, $5)`,
        [act, U.stephen, heir.id, "0".repeat(64), rid()]);
      await xq(`select set_config('cyberos.core_write', '', true)`);
      await xq(`select set_config('cyberos.god_act', $1, true)`, [act]);
      expect((await xr(`select hand_over_org_admin($1, $2, $3) as r`, [heir.id, U.demo, rid()])).status).toBe("moved");
      await x.exec("commit");
      expect(await xq(`select count(*)::int as n from owner_recovery_pending()`)).toEqual([{ n: 1 }]);
      await refusedCancel(heir.id, started.decision_id);
      // a handover by that S, with no act: the next S got the role from a GOD act's S; refused too, and the recovery stays pending
      expect((await xr(`select hand_over_org_admin($1, $2, $3) as r`, [next.id, heir.id, rid()])).status).toBe("moved");
      expect(await xq(`select count(*)::int as n from owner_recovery_pending()`)).toEqual([{ n: 1 }]);
      await refusedCancel(next.id, started.decision_id);
      // no maintenance window starts while the recovery is pending
      await expect(xq(`select set_maintenance(true, 'upgrade', $1, $2)`, [next.id, rid()])).rejects.toThrow(forbidden("god:recovery_cancel_not_owner"));
      // the recovery's sign-in starts the chain again: the recovered S cancels a later recovery
      expect(await xr(`select recover_owner($1, $2) as r`, [named.id, rid()])).toMatchObject({ status: "moved", to_user_id: named.id });
      const again = await xr(`select start_owner_recovery($1, 'Pat Operator', 'Again', $2) as r`, [heir.email, rid()]);
      expect(await xr(`select cancel_owner_recovery($1, $2, $3) as r`, [named.id, again.decision_id, rid()])).toMatchObject({ status: "cancelled" });
    } finally { await x.close(); }
  }, 120_000);
  it("the decisions of the owner's role: a GOD act changes or deletes none of them, changes no method, time or act, and adds no first-owner or recovery decision; another decision as before (T-GOD03-03)", async () => {
    await withRollback(db, async () => {
      // the decision of a handover by a GOD act (written here without one), and one of a handover without an act
      const [{ id: byAct }] = await q<{ id: string }>(`insert into installation_decisions (method, actor_id, email, request_id, god_act_id)
        values ('handover', $1, 'x@example.test', $2, $3) returning id`, [U.stephen, rid(), randomUUID()]);
      const [{ id: plain }] = await q<{ id: string }>(`insert into installation_decisions (method, actor_id, email, request_id)
        values ('handover', $1, 'y@example.test', $2) returning id`, [U.stephen, rid()]);
      await applyingAct(["core:record_immutable"], "installation_decisions", byAct);
      for (const sql of [`update installation_decisions set method = 'first-owner', god_act_id = null where id = $1`, `update installation_decisions set decided_at = now() - interval '1 day' where id = $1`,
        `update installation_decisions set god_act_id = gen_random_uuid() where id = $1`, `delete from installation_decisions where id = $1`]) {
        await db.exec("savepoint s");
        await expect(q(sql, [byAct]), sql).rejects.toThrow(forbidden("god:recovery_cancel_not_owner"));
        await db.exec("rollback to savepoint s");
      }
      for (const method of ["first-owner", "owner-recovery-started", "owner-recovery-cancelled", "owner-recovery-sign-in"]) {
        await db.exec("savepoint s");
        await expect(q(`insert into installation_decisions (method, actor_id, email, request_id) values ($1, $2, 'x@example.test', $3)`, [method, U.stephen, rid()]), method)
          .rejects.toThrow(forbidden("god:recovery_cancel_not_owner"));
        await db.exec("rollback to savepoint s");
      }
      // a handover without an act is a decision of the owner's role too: refused with the cancel's code (T-GOD03-03)
      for (const sql of [`delete from installation_decisions where id = $1`, `update installation_decisions set reason = 'x' where id = $1`]) {
        await db.exec("savepoint s");
        await expect(q(sql, [plain]), sql).rejects.toThrow(forbidden("god:recovery_cancel_not_owner"));
        await db.exec("rollback to savepoint s");
      }
      // another decision, the act's subject in no way here: forbid_change refuses it, as before (core:record_immutable)
      const [{ id: other }] = await q<{ id: string }>(`insert into installation_decisions (method, actor_id, email, request_id, reason, subject_user)
        values ('admission-ended', $1, 'z@example.test', $2, 'Left the organization', $3) returning id`, [U.stephen, rid(), U.demo]);
      await db.exec("savepoint s");
      await expect(q(`delete from installation_decisions where id = $1`, [other])).rejects.toThrow(/\[core:record_immutable\]/);
      await db.exec("rollback to savepoint s");
    });
  });
  it("start_owner_recovery: not never-owned once a first-owner decision exists; the current owner's address only while that owner is admitted under it; the recovered sign-in admits S again and sets S's email", async () => {
    await withRollback(db, async () => {
      const s = await person();
      expect((await status(`select hand_over_org_admin($1, $2, $3) as r`, [s.id, U.stephen, rid()])).status).toBe("moved");
      expect(await status(`select start_owner_recovery($1, 'Pat Operator', 'Locked out', $2) as r`, [s.email, rid()]))
        .toEqual({ status: "refused", reason: "god:not_owner", cause: "current-owner" });
      // S's admission ended and S's users email changed (as a GOD act may do): the recovery names S's own sign-in address
      await q(`update users set admitted_at = null, email = 'changed.by.an.act@example.test' where id = $1`, [s.id]);
      expect((await status(`select start_owner_recovery($1, 'Pat Operator', 'Locked out', $2) as r`, [s.email, rid()])).status).toBe("started");
      expect(await status(`select recover_owner($1, $2) as r`, [s.id, rid()])).toMatchObject({ status: "moved", from_user_id: s.id, to_user_id: s.id });
      expect(await q(`select email, admitted_at is not null as admitted from users where id = $1`, [s.id])).toEqual([{ email: s.email, admitted: true }]);
      expect((await one<{ y: boolean }>(`select is_org_admin($1) as y`, [s.id])).y).toBe(true);
      expect((await one<{ n: number }>(`select count(*)::int as n from owner_recovery_pending()`)).n).toBe(0);
      expect(await q(`select count(*)::int as n from installation_decisions where method = 'owner-recovery-sign-in' and actor_id = $1`, [s.id])).toEqual([{ n: 1 }]);
    });
  });
});
