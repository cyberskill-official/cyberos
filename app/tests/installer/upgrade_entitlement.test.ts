// T-ENT01-02: the upgrade that brings the entitlement (spec §29 REQ-ENT-02, REQ-ENT-06, AC-ENT-01 upgrade part, AC-MOD-02; ADR-018
// point 2; plan §6 row ENT-01). On PGlite, through the installer's own upgrade (installer/cli.mjs upgrade), from an installation of
// the release before the entitlement, as tests/installer/upgrade_modules.test.ts drives it:
// - with no file and no choice the upgrade stops at its first step, shows a fresh installation id and changes nothing;
// - a file that does not verify is refused at that step, and nothing changes;
// - with the operator's file the id is the file's, the file is installed after writes resume, and the modules keep S's states;
// - with the choice to go on with only the core the id is made, no file is held, and every module is off with the reason `missing`;
//   a file installed later does not switch a module on by itself (REQ-ENT-04).
// The release key is a throwaway test key (tests/installer/_entitlement.ts): no release key exists until entitlement-issuer closes.
import { createHash, randomUUID } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { openLocalAt, seed, U } from "../db";
import { PRIVILEGE_CATALOG } from "../../supabase/privilege-catalog";
import { main } from "../../installer/cli.mjs";
import { keyFingerprint } from "../../installer/entitlement.mjs";
import { releaseName, type Manifest } from "../../installer/preflight.mjs";
import { APP, RELEASE_MIGRATIONS } from "./_installed";
import { afterMigration, ENT_ID, ENT_KEY, entitlementFile } from "./_entitlement";
import { archiveOf, makeSigner, release, sshsig, type Release } from "./_release";
import { configFile, tmp, world, type World } from "./_world";

const SIGNER = makeSigner();
const MIG = join(APP, "supabase", "migrations");
const NAMES = RELEASE_MIGRATIONS.map((m) => `${m.version}_${m.name}`);
const BEFORE = NAMES[NAMES.findIndex((n) => n.endsWith("_entitlement")) - 1].slice(0, 4);   // the release before the entitlement
const S_EMAIL = "approver.synthetic@example.test";   // seed()'s organization admin
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/;

function realRelease(): Release {
  return release({ version: "1.0.0", migrations: NAMES, edit: (x) => {
    for (const n of NAMES) x.files.set(`migrations/${n}.sql`, readFileSync(join(MIG, `${n}.sql`)));
    x.files.set("privilege-catalog.json", Buffer.from(JSON.stringify(PRIVILEGE_CATALOG) + "\n"));
    x.manifest.files = [...x.files].sort(([p], [q]) => (p < q ? -1 : 1)).map(([path, d]) => ({ path, sha256: createHash("sha256").update(d).digest("hex"), size: d.length }));
  } });
}
const recordTable = (db: PGlite) => db.exec(`create schema if not exists supabase_migrations;
  create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text)`);
async function installationBefore(): Promise<PGlite> {
  const db = await openLocalAt(BEFORE);
  await recordTable(db);
  for (const n of NAMES.filter((x) => x.slice(0, 4) <= BEFORE)) await db.query(`insert into supabase_migrations.schema_migrations (version, name) values ($1, $2)`, [n.slice(0, 4), n.slice(5)]);
  await seed(db);
  return db;
}
function onPglite(db: PGlite, w: World) {
  w.io.connect = () => ({ connect: async () => {}, query: (sql: string, params?: unknown[]) => db.query(sql, params) as never, end: async () => {} });
  w.io.runCli = async (args, { cwd }) => {
    await recordTable(db);
    const staged = readdirSync(join(cwd, "supabase", "migrations")).sort();
    const applied = (await db.query<{ f: string }>(`select version || '_' || name || '.sql' as f from supabase_migrations.schema_migrations`)).rows.map((r) => r.f);
    const pending = staged.filter((f) => !applied.includes(f));
    if (args.includes("--dry-run")) return { status: 0, stdout: pending.map((f) => ` • ${f}`).join("\n") };
    for (const f of pending) {
      await db.exec(readFileSync(join(cwd, "supabase", "migrations", f), "utf8"));
      await afterMigration(db, f);
      await db.query(`insert into supabase_migrations.schema_migrations (version, name) values ($1, $2)`, [f.slice(0, 4), f.slice(5, -4)]);
    }
    return { status: 0, stdout: "Finished supabase db push." };
  };
  w.io.signer = SIGNER.line;
  w.io.entitlementSigner = ENT_KEY.line;
  return w;
}
async function runUpgrade(db: PGlite, extra: (dir: string) => string[], signer: string | null = ENT_KEY.line) {
  const w = onPglite(db, world()); w.io.entitlementSigner = signer;
  const r = realRelease(); const dir = tmp(), a = join(dir, "sdd.tar.gz"), bytes = archiveOf(r);
  writeFileSync(a, bytes); writeFileSync(`${a}.sig`, sshsig(bytes, SIGNER));
  const report = join(dir, "upgrade-report.json"), backup = join(dir, "backup");
  const code = await main(["upgrade", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(dir), "--operator", S_EMAIL,
    "--target", releaseName(r.manifest as Manifest), "--backup", backup, "--report", report, ...extra(dir)], w.io);
  let rep: { outcome?: string; steps?: Array<{ step: string; result: string; detail: string }> } | null = null;
  try { rep = JSON.parse(readFileSync(report, "utf8")); } catch { /* no report: refused before the run */ }
  return { code, out: w.output(), report: rep };
}
const applied = async (db: PGlite) => (await db.query<{ n: number }>(`select count(*)::int as n from supabase_migrations.schema_migrations`)).rows[0].n;
const hasTable = async (db: PGlite) => (await db.query<{ ok: boolean }>(`select to_regclass('public.installation') is not null as ok`)).rows[0].ok;
const states = async (db: PGlite) => (await db.query<{ sdd: string; evolve: string }>(`select module_state('sdd') as sdd, module_state('evolve') as evolve`)).rows[0];
const ent = async (db: PGlite) => (await db.query<{ sdd: string; evolve: string }>(`select entitlement_state('sdd') as sdd, entitlement_state('evolve') as evolve`)).rows[0];
const set = (db: PGlite, m: string, s: string) => db.query(`select set_module_state($1, $2, $3, $4)`, [m, s, U.stephen, randomUUID()]);

describe("the upgrade that brings the entitlement (REQ-ENT-02, REQ-ENT-06; ADR-018 point 2)", () => {
  it("without a file or a choice: it stops at its first step, shows a new id X, stores nothing, and changes nothing", async () => {
    const db = await installationBefore();
    const before = await applied(db);
    const r = await runUpgrade(db, () => []);
    expect(r.code).not.toBe(0);
    const m = new RegExp(`no installation id yet\\. The new installation id is (${UUID.source})\\. The upgrade stores it when it runs`).exec(r.out);
    expect(m, r.out).not.toBeNull();
    const x = m![1];
    expect(r.out).toContain(`--installation-id ${x} --entitlement FILE`);
    expect(r.out).toContain(`--installation-id ${x} --entitlement core`);
    expect(await applied(db)).toBe(before);
    expect(await hasTable(db)).toBe(false);
  });

  it("--entitlement without --installation-id, or the id without --entitlement, is refused before anything changes", async () => {
    const db = await installationBefore();
    const before = await applied(db);
    for (const extra of [(dir: string) => ["--entitlement", entitlementFile(dir)], () => ["--installation-id", ENT_ID]]) {
      const r = await runUpgrade(db, extra);
      expect(r.code).not.toBe(0);
      expect(r.out).toContain("--installation-id and --entitlement go together");
    }
    expect(await applied(db)).toBe(before);
  });

  it("a valid file for another installation B is refused on A, before anything changes (REQ-ENT-02)", async () => {
    const db = await installationBefore();
    const before = await applied(db);
    const a = "00000000-0000-4000-8000-00000000000a";
    const r = await runUpgrade(db, (dir) => ["--installation-id", a, "--entitlement", entitlementFile(dir)]);
    expect(r.code).not.toBe(0);
    expect(r.out).toContain(`[entitlement:wrong_installation] The entitlement file names another installation id. Detail: the file names ${ENT_ID}, this installation is ${a}`);
    expect(await applied(db)).toBe(before);
    expect(await hasTable(db)).toBe(false);
  });

  it("a file that does not verify is refused at that step, before anything changes", async () => {
    const db = await installationBefore();
    const before = await applied(db);
    const r = await runUpgrade(db, (dir) => ["--installation-id", ENT_ID, "--entitlement", entitlementFile(dir, { key: makeSigner("not the release key") })]);
    expect(r.code).not.toBe(0);
    expect(r.out).toContain("[entitlement:signature_invalid]");
    expect(await applied(db)).toBe(before);
  });

  it("with X and the operator's file for X: X stored, the file installed after writes resume, and S's states kept (sdd on, evolve off)", async () => {
    const db = await installationBefore();
    const r = await runUpgrade(db, (dir) => ["--installation-id", ENT_ID, "--entitlement", entitlementFile(dir)]);
    expect([r.code, r.report?.outcome], r.out).toEqual([0, "upgraded"]);
    expect(r.out).toContain(`installation id: ${ENT_ID}; the entitlement file for it (serial 1) is installed after the upgrade`);
    expect((await db.query<{ id: string }>(`select id::text as id from installation`)).rows).toEqual([{ id: ENT_ID }]);
    expect((await db.query(`select serial::int as serial, source from entitlement_files`)).rows).toEqual([{ serial: 1, source: "installer" }]);
    const steps = r.report!.steps!.map((s) => s.step);
    expect(steps.indexOf("entitlement file")).toBeGreaterThan(steps.indexOf("recovery flag off"));
    expect(await ent(db)).toEqual({ sdd: "entitled", evolve: "entitled" });
    expect(await states(db)).toEqual({ sdd: "on", evolve: "off" });
    await set(db, "evolve", "on");   // S switches on a module the file names
    expect(await states(db)).toEqual({ sdd: "on", evolve: "on" });
  });

  it("with S's switch of SDD off before: SDD stays off under a file naming it (AC-ENT-01 upgrade part)", async () => {
    const db = await installationBefore();
    await set(db, "sdd", "off");
    const r = await runUpgrade(db, (dir) => ["--installation-id", ENT_ID, "--entitlement", entitlementFile(dir, { modules: ["sdd"] })]);
    expect([r.code, r.report?.outcome], r.out).toEqual([0, "upgraded"]);
    expect(await states(db)).toEqual({ sdd: "off", evolve: "off" });
    expect(await ent(db)).toEqual({ sdd: "entitled", evolve: "not_named" });
  });

  it("with X and the choice to go on with only the core: X stored, no file is held, each module is off with the reason missing", async () => {
    const db = await installationBefore();
    const r = await runUpgrade(db, () => ["--installation-id", ENT_ID, "--entitlement", "core"]);
    expect([r.code, r.report?.outcome], r.out).toEqual([0, "upgraded"]);
    expect((await db.query<{ id: string }>(`select id::text as id from installation`)).rows).toEqual([{ id: ENT_ID }]);
    expect(r.out).toContain(`installation id: ${ENT_ID}; only the core goes on`);
    expect((await db.query(`select 1 from entitlement_files`)).rows).toEqual([]);
    expect(await ent(db)).toEqual({ sdd: "missing", evolve: "missing" });
    expect(await states(db)).toEqual({ sdd: "off", evolve: "off" });
    await expect(set(db, "sdd", "on")).rejects.toThrow(/\[entitlement:entitlement_missing\].*Detail: module sdd, reason missing/);
  });

  it("a release that replaces the key: the operator reads before the backup that the modules turn off and what turns them on again, and the report keeps it (the audit of SDD-ENT-01, EN-2)", async () => {
    const db = await installationBefore();
    const first = await runUpgrade(db, (dir) => ["--installation-id", ENT_ID, "--entitlement", entitlementFile(dir)]);
    expect(first.code, first.out).toBe(0); expect(first.out).not.toContain("entitlement key:");
    expect(await states(db)).toEqual({ sdd: "on", evolve: "off" });
    // the same key: nothing to say
    const same = await runUpgrade(db, () => []);
    expect(same.code, same.out).toBe(0); expect(same.out).not.toContain("entitlement key:"); expect(same.report!.steps!.map((s) => s.step)).not.toContain("entitlement key");
    // a file that entitles nothing already, and a release that holds no key (as this one): no module turns off, so nothing to say
    const { rows: [own] } = await db.query<{ id: string }>(`select id::text as id from installation`);
    const move = async (id: string) => { await db.exec(`begin; set local session_replication_role = replica`); await db.query(`update entitlement_files set body = jsonb_set(body, '{installation_id}', to_jsonb($1::text))`, [id]); await db.exec("commit"); };
    const NEXT = makeSigner("the later entitlement key");
    await move("00000000-0000-4000-8000-00000000beef");
    const quiet = [await runUpgrade(db, () => [], NEXT.line)];
    await move(own.id);
    quiet.push(await runUpgrade(db, () => [], null));
    for (const u of quiet) { expect(u.code, u.out).toBe(0); expect(u.out).not.toContain("entitlement key:"); expect(u.report!.steps!.map((s) => s.step)).not.toContain("entitlement key"); }
    // the next release holds another key: its migration adds the key, as the release migration of entitlement-issuer will
    const NEW = NEXT;
    const r = await runUpgrade(db, () => [], NEW.line);
    expect([r.code, r.report?.outcome], r.out).toEqual([0, "upgraded"]);
    const TEXT = "this release has a new entitlement key, and the installed file (serial 1) is signed with the earlier one. After the upgrade each module except the core is off";
    expect(r.out.indexOf(TEXT)).toBeGreaterThan(-1); expect(r.out.indexOf(TEXT)).toBeLessThan(r.out.indexOf("backup"));
    expect(r.report!.steps!.find((s) => s.step === "entitlement key")).toMatchObject({ result: "ok", detail: expect.stringContaining("has a serial above 1") });
    await db.query(`insert into entitlement_signers (fingerprint, release) values ($1, 'the later release')`, [keyFingerprint(NEW.line)]);
    expect(await ent(db)).toEqual({ sdd: "invalid", evolve: "invalid" }); expect(await states(db)).toEqual({ sdd: "off", evolve: "off" });
  });

  it("a second --entitlement once the installation holds an id is refused: the file is installed with cli.mjs entitlement FILE", async () => {
    const db = await installationBefore();
    expect((await runUpgrade(db, () => ["--installation-id", ENT_ID, "--entitlement", "core"])).code).toBe(0);
    const r = await runUpgrade(db, (dir) => ["--installation-id", ENT_ID, "--entitlement", entitlementFile(dir)]);
    expect(r.code).not.toBe(0);
    expect(r.out).toContain("use cli.mjs entitlement FILE");
  });
});
