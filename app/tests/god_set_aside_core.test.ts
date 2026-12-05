// T-GOD02-04b deciding evidence (spec section 26 REQ-GOD-05 and REQ-GOD-11; ADR-016 point 4; plan section 24 rows GOD-05 and 89;
// migration god_core_guards): each rule code the core's guards raise is set aside by a fixture act applying in the transaction
// that names it and the guard's subject, and refused as before without one, with another subject or with another code. The
// fixture act is written as tests/god_declaration.test.ts writes one (the restore writer, state applying in this transaction); the
// act functions that make a real one are tested in tests/god_acts.test.ts.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, withRollback, U, type Db } from "./db";
import { GOD_CORE_CODES, godRuleCodes } from "@/domain/god";

let db: Db;
let project: string;
beforeAll(async () => { db = await open(); ({ project } = await seed(db)); });
afterAll(async () => { await db.close?.(); });

const INSTALLATION = "00000000-0000-0000-0000-000000000000";
const q = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;
const one = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await q<T>(sql, params))[0];
/** A fixture act applying in this transaction, naming `codes` and the subject; cyberos.god_act names it, as god_run_operation does. */
async function applyingAct(codes: string[], kind: string, id: string) {
  const act = randomUUID();
  await q(`select set_config('cyberos.core_write', 'restore', true)`);
  await q(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256,
             state, applying_txid, approved_by, request_id)
           values ($1, $2, 'owner:fixture', 'gate2_accept', $3, $4, $5, $6, 's', encode(sha256('s'::bytea), 'hex'), 'applying', txid_current(), $2, $7)`,
    [act, U.stephen, codes, kind, id, "0".repeat(64), randomUUID()]);
  await q(`select set_config('cyberos.core_write', '', true)`);
  await q(`select set_config('cyberos.god_act', $1, true)`, [act]);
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
  [`agent-${randomUUID().slice(0, 8)}`, actor, "b".repeat(64), randomUUID()])).r.identity_id;

describe("the core's new rule codes are declared and asked of god_set_aside (DEC-385 S3; T-GOD02-04b)", () => {
  const added = Object.keys(GOD_CORE_CODES).filter((c) => !["not_owner", "not_admitted", "maintenance"].includes(c));
  it("each is a refusal and what the person can do, a rule code a GOD act names, in god_rule_texts() as god.ts says", async () => {
    expect(added.sort()).toEqual(["answerable_not_admitted", "conditions_not_confirmed", "evaluation_missing", "identity_retired",
      "not_project_reader", "range_ended_once", "record_immutable", "statement_not_confirmed"]);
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
    const id = (await one<{ id: string }>(`insert into installation_decisions (method, actor_id, email, request_id) values ('handover', $1, 'x@example.test', $2) returning id`,
      [U.stephen, randomUUID()])).id;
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
  it("core:identity_retired (rotate_service_credential)", async () => {
    const id = await identity();
    await q(`select retire_service_identity($1, $2, $3)`, [id, U.stephen, randomUUID()]);
    const rotate = () => q(`select rotate_service_credential($1, now() + interval '30 days', $2, $3, $4)`, [id, "d".repeat(64), U.stephen, randomUUID()]);
    await refusedAlways("core:identity_retired", "service_identities", id, rotate);
    await run(async () => { await rotate(); }, [["core:identity_retired"], "service_identities", id]);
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
    await run(async () => { expect(await end()).toEqual({ status: "refused", reason: "core:not_owner" }); });
    await run(async () => { expect(await end()).toEqual({ status: "refused", reason: "core:not_owner" }); }, [["core:not_owner"], "users", randomUUID()]);
    await run(async () => { expect((await end()).status).not.toBe("refused"); }, [["core:not_owner"], "users", person]);
    const p = await cloudProfile();
    const save = async () => (await one<{ r: { status: string; reason?: string } }>(
      `select save_provider_key($1, $2, 'organization', 'Y2lwaGVy', 'bm9uY2U=', 1, $3, $4) as r`, [randomUUID(), p, U.pending, randomUUID()]).catch((e: Error) => ({ r: { status: "raised", reason: e.message } }))).r;
    await run(async () => { expect(await save()).toEqual({ status: "refused", reason: "core:not_admitted" }); });
    // not admitted set aside, the organization slot still needs the owner: core:not_owner, its own rule
    await run(async () => { expect(await save()).toEqual({ status: "refused", reason: "core:not_owner" }); }, [["core:not_admitted"], "profiles", p]);
  });
});
