// T-ENT01-01 deciding evidence, the entitlement governs the switch (plan §6 row ENT-01, row 90's database half; spec §29
// REQ-ENT-04 to REQ-ENT-06, AC-ENT-01; ADR-018 points 2, 4, 5 and 5a). Files here carry no signature check (the database checks
// the fingerprint only; tests/entitlement_verify.test.ts verifies real signatures). A file's end is a few seconds ahead, and the
// test waits for it, as the clock moved. The database is a PGlite of its own: the entitlement's tables are append-only, so what this
// file installs would stay on a shared database.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { asRole, entitleModules, openLocal, seed, U, withRollback, type Db } from "./db";
import { ENTITLEMENT_NEVER_SET_ASIDE, ENTITLEMENT_REASON_TEXT, ENTITLEMENT_STATES, entitlementDbSentence } from "@/domain/entitlement";
import { GOD_NEVER_SET_ASIDE } from "@/domain/god";

let db: Db;
let project: string;
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows;
const one = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await q<T>(sql, p))[0];
const status = (m: string) => one<{ state: string; entitlement: string }>(`select state, entitlement from module_status($1)`, [m]);
const setState = (m: string, s: "on" | "off", actor = U.stephen) => q(`select set_module_state($1, $2, $3, $4)`, [m, s, actor, randomUUID()]);
const createPackage = () => asRole(db, "service_role", () => q(`select create_package($1, $2, $3, $4)`, [project, `p-${randomUUID().slice(0, 8)}`, U.stephen, randomUUID()]));
const exportArchive = (actor: string) => asRole(db, "service_role", () => q(`select export_project_archive($1, $2, $3, null::jsonb)`, [project, actor, randomUUID()]));
const soon = (ms: number) => new Date(Date.now() + ms).toISOString().replace(/\.\d+Z$/, "Z");
const until = async (iso: string) => { const wait = Date.parse(iso) - Date.now() + 250; if (wait > 0) await new Promise((r) => setTimeout(r, wait)); };

/** A fixture act applying in this transaction, as tests/god_set_aside_core.test.ts writes one. */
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

beforeAll(async () => { db = await openLocal(); ({ project } = await seed(db)); });
afterAll(async () => { await db.close?.(); });

describe("the harness's start: a file naming SDD and EVOLVE (REQ-ENT-06)", () => {
  it("SDD is on and EVOLVE off, as REQ-MOD-03 gives, and both are entitled; the core is always entitled", async () => {
    expect(await status("sdd")).toEqual({ state: "on", entitlement: "entitled" });
    expect(await status("evolve")).toEqual({ state: "off", entitlement: "entitled" });
    expect(await one(`select entitlement_state('core') as s`)).toEqual({ s: "entitled" });
  });
});

describe("a file naming SDD only (AC-ENT-01)", () => {
  let end: string;
  beforeAll(async () => { end = soon(6_000); await entitleModules(db, ["sdd"], { notAfter: end }); });

  it("the upgrade's case: SDD keeps its state under a file naming it; EVOLVE is not named", async () => {
    expect(await status("sdd")).toEqual({ state: "on", entitlement: "entitled" });
    expect(await status("evolve")).toEqual({ state: "off", entitlement: "not_named" });
  });
  it("S switches SDD off and on; switching EVOLVE on is refused naming the module and the reason, with the entitlement's code; switching it off is not", async () => {
    await setState("sdd", "off"); expect((await status("sdd")).state).toBe("off");
    await setState("sdd", "on"); expect((await status("sdd")).state).toBe("on");
    await expect(setState("evolve", "on")).rejects.toThrow(`ERR_UNPROCESSABLE: [entitlement:entitlement_missing] ${entitlementDbSentence("not_named", "evolve")}`);
    await expect(setState("evolve", "off")).resolves.toBeDefined();
  });
  it("a GOD act to switch EVOLVE on is refused with the same code: the act sets aside not_owner, never the entitlement", async () => {
    const inst = (await one<{ id: string }>(`select god_installation_id()::text as id`)).id;
    await withRollback(db, async () => {
      await applyingAct(["module:not_owner"], "installation", inst);
      await expect(setState("evolve", "on", U.demo)).rejects.toThrow(/\[entitlement:entitlement_missing\].*module evolve, reason not_named/);
    });
    await withRollback(db, async () => {
      await applyingAct(["entitlement:entitlement_missing", "module:not_owner"], "installation", inst);
      await expect(setState("evolve", "on", U.demo)).rejects.toThrow(/\[entitlement:entitlement_missing\].*module evolve, reason not_named/);
    });
    expect(ENTITLEMENT_NEVER_SET_ASIDE.every((c) => (GOD_NEVER_SET_ASIDE as readonly string[]).includes(c) || !c.startsWith("god:"))).toBe(true);
    const never = (await q<{ code: string }>(`select code from god_never_set_aside()`)).map((r) => r.code);
    for (const c of ENTITLEMENT_NEVER_SET_ASIDE) expect(never, c).toContain(c);
  });

  describe("at the end", () => {
    let packages: number;
    beforeAll(async () => {
      await createPackage();   // a record written while entitled
      packages = (await one<{ n: number }>(`select count(*)::int as n from packages`)).n;
      await until(end);
    });
    it("SDD turns off with every record kept; its writes are refused with the entitlement's code, not the module-off code", async () => {
      expect(await status("sdd")).toEqual({ state: "off", entitlement: "ended" });
      expect((await one<{ n: number }>(`select count(*)::int as n from packages`)).n).toBe(packages);
      await expect(createPackage()).rejects.toThrow(`[entitlement:entitlement_missing] ${entitlementDbSentence("ended", "sdd")}`);
    });
    it("a GOD act naming module:module_off on the project does not let the write through", async () => {
      await withRollback(db, async () => {
        await applyingAct(["module:module_off"], "projects", project);
        await expect(createPackage()).rejects.toThrow(/\[entitlement:entitlement_missing\].*module sdd, reason ended/);
      });
    });
    it("S still exports its records (REQ-ENT-05); another member's export is refused", async () => {
      const r = (await exportArchive(U.stephen))[0];
      expect(JSON.stringify(r)).toContain("project-archive");
      // a member who is not S: the export's own check refuses first (the archive is the approver's), and nothing is stored
      await expect(exportArchive(U.demo)).rejects.toThrow(/\[sdd:not_approver\]/);
      // the row trigger itself: only S's export log entry is stored while SDD is not entitled
      await withRollback(db, async () => {
        await expect(q(`insert into exports (project_id, kind, scope, manifest, manifest_sha256, request_id, created_by)
          values ($1, 'project-archive', '{}', '{}', $2, $3, $4)`, [project, "0".repeat(64), randomUUID(), U.demo])).rejects.toThrow(/\[entitlement:entitlement_missing\].*module sdd, reason ended/);
      });
    });
    it("switching SDD on is refused while it is not entitled; switching it off works", async () => {
      await expect(setState("sdd", "on")).rejects.toThrow(/\[entitlement:entitlement_missing\].*module sdd, reason ended/);
      await setState("sdd", "off");
      expect((await status("sdd")).state).toBe("off");
    });
    it("a new valid file does not switch SDD on by itself; S's switch does", async () => {
      await entitleModules(db, ["sdd"]);
      expect(await status("sdd")).toEqual({ state: "off", entitlement: "entitled" });
      await setState("sdd", "on");
      expect(await status("sdd")).toEqual({ state: "on", entitlement: "entitled" });
      await expect(createPackage()).resolves.toBeDefined();
    });
    it("an on switch before a lapse stays off after the lapse ends: the lapse derivation (ADR-018 point 4)", async () => {
      // the switch row is from before the lapse below; the file after it names SDD again
      const lapse = soon(1_500);
      await entitleModules(db, ["sdd"], { notAfter: lapse });
      await until(lapse);
      expect(await status("sdd")).toEqual({ state: "off", entitlement: "ended" });
      await entitleModules(db, ["sdd"]);
      expect(await status("sdd")).toEqual({ state: "off", entitlement: "entitled" });
      await setState("sdd", "on");
      expect((await status("sdd")).state).toBe("on");
    });
  });
});

// The two other lapses of ADR-018 point 4 (the audit of SDD-ENT-01, EN-3): a file that no longer names the module, and a replaced key.
describe("a lapse that is not the end of a file: a later file does not switch SDD on by itself (AC-ENT-01)", () => {
  const back = async () => {
    await entitleModules(db, ["sdd"]);
    expect(await status("sdd")).toEqual({ state: "off", entitlement: "entitled" });
    await setState("sdd", "on"); expect((await status("sdd")).state).toBe("on");
  };
  beforeAll(async () => { await entitleModules(db, ["sdd"]); await setState("sdd", "on"); expect((await status("sdd")).state).toBe("on"); });
  it("a file that no longer names SDD", async () => {
    await entitleModules(db, ["evolve"]);
    expect(await status("sdd")).toEqual({ state: "off", entitlement: "not_named" });
    await back();
  });
  it("a release that replaces the key", () => withRollback(db, async () => {
    await q(`insert into entitlement_signers (fingerprint, release) values (repeat('b', 64), 'a later release')`);
    expect(await status("sdd")).toEqual({ state: "off", entitlement: "invalid" });
    await back();
  }));
});

describe("the accepted files and the installation id are kept as written (ADR-018 point 5)", () => {
  it("update, delete and truncate are refused for the owner too, and no GOD act names them", async () => {
    for (const sql of [`update entitlement_files set source = 'fetch'`, `delete from entitlement_files`, `truncate entitlement_files`,
      `update installation set id = gen_random_uuid()`, `delete from installation`, `truncate installation`,
      `update entitlement_signers set release = 'x'`, `delete from entitlement_signers`, `truncate entitlement_signers`]) {
      await expect(withRollback(db, async () => { await q(sql); }), sql).rejects.toThrow(/\[entitlement:append_only\]/);
    }
    for (const kind of ["installation", "entitlement_signers", "entitlement_files"])
      expect(await one(`select god_kind_named($1) as n`, [kind]), kind).toEqual({ n: false });
  });
});

describe("a replaced key never becomes current again (ADR-018 point 2; revision v0.30 Q16b)", () => {
  it("a row that repeats a fingerprint is refused with the unique violation", async () => {
    const fp = (await one(`select entitlement_signer_at(clock_timestamp()) as f`)).f as string;
    await expect(withRollback(db, async () => { await q(`insert into entitlement_signers (fingerprint, release) values ($1, 'again')`, [fp]); }))
      .rejects.toMatchObject({ code: "23505", message: expect.stringMatching(/entitlement_signers_fingerprint_once/) });
  });
});

describe("the declaration equals the database (plan §6 row 90, the entitlement's half)", () => {
  it("the states and reasons are entitlement_state's answers, and each reason's sentence is the one the database raises", async () => {
    const body = (await one<{ d: string }>(`select pg_get_functiondef('public.entitlement_state_at(text, timestamptz)'::regprocedure) as d`)).d;
    const answered = [...body.matchAll(/return '([a-z_]+)'/g)].map((m) => m[1]);
    expect([...new Set(answered)].sort()).toEqual([...ENTITLEMENT_STATES].sort());
    const refuse = (await one<{ d: string }>(`select pg_get_functiondef('public.entitlement_refuse(text)'::regprocedure) as d`)).d;
    const raised = [...refuse.matchAll(/\[entitlement:entitlement_missing\] (This module is not entitled on this installation: [^']*)'/g)].map((m) => m[1]);
    const reasons = raised.map((t) => /reason ([a-z_]+)$/.exec(t)?.[1] ?? "");
    expect([...reasons].sort()).toEqual(Object.keys(ENTITLEMENT_REASON_TEXT).sort());
    for (const [i, text] of raised.entries()) expect(text, reasons[i]).toBe(entitlementDbSentence(reasons[i] as keyof typeof ENTITLEMENT_REASON_TEXT, "%"));
  });
  it("module_state stays the one state function: off for a module that is not entitled, whatever its switch", async () => {
    expect(await one(`select module_state('evolve') as s`)).toEqual({ s: "off" });
  });
});
