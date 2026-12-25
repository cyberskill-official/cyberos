// T-MOD01-04 deciding evidence, the installer's upgrade and the module identifiers (spec §24 REQ-MOD-01, REQ-MOD-03, REQ-MOD-05,
// AC-MOD-01 upgrade part, AC-MOD-04; ADR-014 points 2 and 6; plan §6 rows MOD-01 and MOD-04). On PGlite, through the installer's own
// upgrade (installer/cli.mjs upgrade: backup, recovery flag, apply with the migrations' real SQL, verify, deploy), as
// tests/installer/upgrade.test.ts drives it:
// - an installation of the release before the modules (migrations up to 0142) upgraded to the release of every migration stores no
//   switch (the defaults by absence: `sdd` on, `evolve` off) and keeps every row it had;
// - an installation where S had switched (`sdd` off, `evolve` on, stored at migration 0143) upgraded with SDD off keeps every stored
//   module identifier and history row as it was, adds none, reads the same states, and keeps every other row;
// - the same upgrade failing at its deploy leaves the restore procedure, and that procedure (installer restore onto an empty
//   database) brings back the backup taken with SDD off whole: every table, the switches included;
// - with SDD off, an upgrade whose release carries a migration that inserts, updates and deletes rows of SDD's record kinds
//   applies it, and SDD is still off after (the upgrade a declared core writer of kind owner session: its migrations run in the
//   owner's session, ADR-014 points 4 and 6, tasks v0.24).
import { createHash, randomUUID } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { asRole, openLocalAt, seed, U } from "../db";
import { PRIVILEGE_CATALOG } from "../../supabase/privilege-catalog";
import { main } from "../../installer/cli.mjs";
import { releaseName, type Manifest } from "../../installer/preflight.mjs";
import { APP, RELEASE_MIGRATIONS, tableRows } from "./_installed";
import { archiveOf, makeSigner, release, sshsig, type Release } from "./_release";
import { afterMigration, entitlementOptionsFor } from "./_entitlement";
import { configFile, tmp, world, type World } from "./_world";

const SIGNER = makeSigner();
const MIG = join(APP, "supabase", "migrations");
const NAMES = RELEASE_MIGRATIONS.map((m) => `${m.version}_${m.name}`);
const S_EMAIL = "approver.synthetic@example.test";   // seed()'s organization admin
const FLAG_TABLES = ["maintenance_windows", "request_log"];   // the upgrade itself writes these
/** Every stored module identifier: the switch history (0143) and the declaration's mirror (0144), wherever the schema has them. */
const IDENTIFIERS = [["module_switches", "id, module, state, set_by, set_at, request_id"], ["module_record_kinds", "record_kind, module"]] as const;

/** A release holding the repository's migrations up to `upTo` (all when omitted), their real SQL, and the real catalog; `extra`
 *  appends one more migration (name, SQL) after them. */
function realRelease(version: string, upTo?: string, extra?: [string, string]): Release {
  const names = NAMES.filter((n) => !upTo || n.slice(0, 4) <= upTo);
  return release({ version, migrations: extra ? [...names, extra[0]] : names, edit: (x) => {
    for (const n of names) x.files.set(`migrations/${n}.sql`, readFileSync(join(MIG, `${n}.sql`)));
    if (extra) x.files.set(`migrations/${extra[0]}.sql`, Buffer.from(extra[1]));
    // an older release's catalog: the entries a later migration brings (since) are not that release's
    const catalog = PRIVILEGE_CATALOG.filter((e) => !upTo || !e.since || e.since <= upTo);
    x.files.set("privilege-catalog.json", Buffer.from(JSON.stringify(catalog) + "\n"));
    x.manifest.files = [...x.files].sort(([p], [q]) => (p < q ? -1 : 1)).map(([path, d]) => ({ path, sha256: createHash("sha256").update(d).digest("hex"), size: d.length }));
  } });
}
const recordTable = (db: PGlite) => db.exec(`create schema if not exists supabase_migrations;
  create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text)`);
/** An installation of the release up to `upTo`, its migrations recorded as the CLI records them, with SDD records. */
async function installationAt(upTo: string): Promise<PGlite> {
  const db = await openLocalAt(upTo);
  await recordTable(db);
  for (const n of NAMES.filter((x) => x.slice(0, 4) <= upTo)) await db.query(`insert into supabase_migrations.schema_migrations (version, name) values ($1, $2)`, [n.slice(0, 4), n.slice(5)]);
  const { project } = await seed(db);
  const pkg = (await db.query<{ id: string }>(`insert into packages (project_id, title, created_by) values ($1, 'Seeded package', $2) returning id`, [project, U.stephen])).rows[0].id;
  await db.query(`insert into package_revisions (package_id, project_id, rev, content, content_sha256, status, created_by) values ($1, $2, 1, '{}'::jsonb, $3, 'approved', $4)`,
    [pkg, project, "b".repeat(64), U.stephen]);
  return db;
}
/** The world, its database PGlite: the fake Supabase CLI applies the staged files' real SQL (as tests/installer/upgrade.test.ts). */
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
      await afterMigration(db, f);   // the entitlement key's row of the release migration (T-ENT01-02)
      await db.query(`insert into supabase_migrations.schema_migrations (version, name) values ($1, $2)`, [f.slice(0, 4), f.slice(5, -4)]);
    }
    return { status: 0, stdout: "Finished supabase db push." };
  };
  w.io.signer = SIGNER.line;
  return w;
}
function archive(r: Release) {
  const dir = tmp(), a = join(dir, "sdd.tar.gz"), bytes = archiveOf(r);
  writeFileSync(a, bytes); writeFileSync(`${a}.sig`, sshsig(bytes, SIGNER));
  return { dir, a };
}
async function runUpgrade(db: PGlite, w: World, r: Release = realRelease("1.0.0")) {
  onPglite(db, w);
  const { dir, a } = archive(r);
  const report = join(dir, "upgrade-report.json"), backup = join(dir, "backup");
  const code = await main(["upgrade", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(dir), "--operator", S_EMAIL,
    "--target", releaseName(r.manifest as Manifest), "--backup", backup, "--report", report,
    ...await entitlementOptionsFor(db, r, dir, w)], w.io);
  return { code, out: w.output(), report: JSON.parse(readFileSync(report, "utf8")), backup };
}
async function identifiers(db: PGlite) {
  const out: Record<string, unknown> = {};
  for (const [t, cols] of IDENTIFIERS)
    if ((await db.query<{ ok: boolean }>(`select to_regclass($1) is not null as ok`, [`public.${t}`])).rows[0].ok)
      out[t] = (await db.query(`select ${cols} from public.${t} order by 1`)).rows;
  return out;
}
const states = async (db: PGlite) => (await db.query<{ sdd: string; evolve: string }>(`select module_state('sdd') as sdd, module_state('evolve') as evolve`)).rows[0];
/** A table's rows after the upgrade, held to the columns they had before. A column a later migration adds (0145's
 *  memberships.ended_by) must leave every kept row null, so the row is the same row: it is checked here, then dropped. */
function kept(after: unknown, before: unknown): unknown {
  const old = before as Record<string, unknown>[];
  if (!Array.isArray(after) || old.length === 0) return after;
  const cols = Object.keys(old[0]);
  return (after as Record<string, unknown>[]).map((r) => {
    // 0147's users.kind is the one added column with a value: every existing row is a person
    for (const [k, v] of Object.entries(r)) if (!cols.includes(k)) expect(v, `added column ${k}`).toBe(k === "kind" ? "person" : null);
    return Object.fromEntries(cols.map((k) => [k, r[k]]));
  });
}
/** 0243 (T-GOD02-11) adds one row for each present reader of the GOD record, the start of the email of the unattended acts: checked
 *  here, then dropped. */
function withoutNoticeStart(rows: Record<string, unknown>): Record<string, unknown> {
  expect(rows.notice_observations).toEqual([{ user_id: U.stephen, last_count: 0, observed_at: null, god_seq: 0 }]);
  return { ...rows, notice_observations: [] };
}
const set = (db: PGlite, m: string, s: string) => db.query(`select set_module_state($1, $2, $3, $4)`, [m, s, U.stephen, randomUUID()]);

describe("the installer's upgrade and the module identifiers (AC-MOD-01 upgrade part, AC-MOD-04)", () => {
  it("from the release before the modules: no switch is stored (no row seeded), sdd reads on and evolve off, every row kept", async () => {
    const db = await installationAt("0142");
    const before = await tableRows(db, FLAG_TABLES);
    const r = await runUpgrade(db, world());
    expect([r.code, r.report.outcome]).toEqual([0, "upgraded"]);
    expect((await db.query<{ n: number }>(`select count(*)::int as n from supabase_migrations.schema_migrations`)).rows[0].n).toBe(NAMES.length);
    expect((await db.query<{ n: number }>(`select count(*)::int as n from module_switches`)).rows[0].n).toBe(0);
    expect(await states(db)).toEqual({ sdd: "on", evolve: "off" });
    const after = withoutNoticeStart(await tableRows(db, FLAG_TABLES));
    for (const [t, rows] of Object.entries(before)) expect(kept(after[t], rows), t).toEqual(rows);
  });

  it("with S's switches stored and SDD off: every stored identifier and history row is the same after, none added, the states the same", async () => {
    const db = await installationAt("0143");
    await set(db, "sdd", "off"); await set(db, "evolve", "on");
    const ids = await identifiers(db);
    expect((ids.module_switches as unknown[]).length).toBe(2);
    const before = await tableRows(db, FLAG_TABLES);
    const r = await runUpgrade(db, world());
    expect([r.code, r.report.outcome]).toEqual([0, "upgraded"]);
    const after = await identifiers(db);
    expect(after.module_switches).toEqual(ids.module_switches);
    // the declaration's mirror arrives with its migration, naming only the declared switchable ids
    expect([...new Set((after.module_record_kinds as { module: string }[]).map((x) => x.module))]).toEqual(["sdd"]);
    expect(await states(db)).toEqual({ sdd: "off", evolve: "on" });
    const rows = withoutNoticeStart(await tableRows(db, FLAG_TABLES));
    for (const [t, v] of Object.entries(before)) expect(kept(rows[t], v), t).toEqual(v);
    // the upgraded installation's SDD is still off: its record kinds refuse a request's write (service_role; 0144's trigger)
    await expect(asRole(db, "service_role", () => db.query(`update projects set name = name`))).rejects.toThrow(/\[module:sdd:off\]/);
  });

  it("an upgrade with SDD off that fails at its deploy: the printed procedure restores the backup taken with SDD off whole", async () => {
    const db = await installationAt("0143");
    await set(db, "sdd", "off"); await set(db, "evolve", "on");
    const original = await tableRows(db);
    const r = await runUpgrade(db, world({ deploy: { status: 1 } }));
    expect(r.code).toBe(1);
    expect(r.report.restore_procedure.join("\n")).toContain(`--manifest-sha256 ${r.report.backup.manifest_sha256}`);
    const target = await openLocalAt("0000");
    const w = onPglite(target, world());
    const { dir, a } = archive(realRelease("0.9.0", "0143"));
    const code = await main(["restore", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(dir), "--operator", "Test Operator",
      "--backup", r.backup, "--manifest-sha256", r.report.backup.manifest_sha256, "--report", join(dir, "restore-report.json")], w.io);
    expect(w.output()).toMatch(/restored: the backup is loaded and verified/);
    expect(code).toBe(0);
    expect(await tableRows(target)).toEqual(original);
    expect(await states(target)).toEqual({ sdd: "off", evolve: "on" });
  });

  it("with SDD off: a release migration that inserts, updates and deletes SDD's records applies, and SDD is still off after", async () => {
    const last = NAMES[NAMES.length - 1].slice(0, 4);
    const db = await installationAt(last);
    await set(db, "sdd", "off");
    const project = (await db.query<{ id: string }>(`select id from projects order by created_at limit 1`)).rows[0].id;
    const name = (await db.query<{ name: string }>(`select name from projects where id = $1`, [project])).rows[0].name;
    const version = String(Number(last) + 1).padStart(4, "0");
    // one statement of each kind on SDD's record kinds (0144's guard meets every one of them)
    const sql = `insert into packages (project_id, title, created_by) values ('${project}', 'Kept by the upgrade', '${U.stephen}'), ('${project}', 'Removed by the upgrade', '${U.stephen}');
update projects set name = name || ' (upgraded)' where id = '${project}';
delete from packages where title = 'Removed by the upgrade';
`;
    const r = await runUpgrade(db, world(), realRelease("1.0.0", undefined, [`${version}_writes_sdd_records`, sql]));
    expect(r.out).not.toMatch(/module:sdd:off/);
    expect([r.code, r.report.outcome]).toEqual([0, "upgraded"]);
    expect((await db.query(`select version from supabase_migrations.schema_migrations where version = $1`, [version])).rows).toEqual([{ version }]);
    expect((await db.query(`select title from packages where title like '% by the upgrade' order by title`)).rows).toEqual([{ title: "Kept by the upgrade" }]);
    expect((await db.query(`select name from projects where id = $1`, [project])).rows).toEqual([{ name: `${name} (upgraded)` }]);
    expect(await states(db)).toEqual({ sdd: "off", evolve: "off" });
    // still off: a request's write is refused
    await expect(asRole(db, "service_role", () => db.query(`update projects set name = name`))).rejects.toThrow(/\[module:sdd:off\]/);
  });
});
