// T-GOD02-01 deciding evidence, plan §6 row 88's installer part (spec SPEC v0.18 §26 REQ-GOD-06, REQ-GOD-07, AC-88; ADR-016 point
// 5; migration 0146). On PGlite, through the installer's own upgrade (installer/cli.mjs upgrade: backup, recovery flag, apply with
// the migrations' real SQL, verify, deploy), as tests/installer/upgrade_modules.test.ts drives it: an installation of the release
// before the GOD record (migrations up to 0145) holding GOD grants, a revocation and overrides is upgraded to the release of every
// migration; the upgrade succeeds, each grant, revocation and override is one carried entry of the record in time order, the chain
// verifies from the first entry against the head the record reports, and every row the installation had is kept.
import { createHash, randomUUID } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { openLocalAt, seed, U } from "../db";
import { PRIVILEGE_CATALOG } from "../../supabase/privilege-catalog";
import { main } from "../../installer/cli.mjs";
import { releaseName, type Manifest } from "../../installer/preflight.mjs";
import { GOD_CARRIED_STATEMENT } from "@/domain/god";
import { APP, RELEASE_MIGRATIONS, tableRows } from "./_installed";
import { archiveOf, makeSigner, release, sshsig, type Release } from "./_release";
import { afterMigration, entitlementOptionsFor } from "./_entitlement";
import { configFile, tmp, world, type World } from "./_world";

const SIGNER = makeSigner();
const MIG = join(APP, "supabase", "migrations");
const NAMES = RELEASE_MIGRATIONS.map((m) => `${m.version}_${m.name}`);
const S_EMAIL = "approver.synthetic@example.test";   // seed()'s organization admin
const FLAG_TABLES = ["maintenance_windows", "request_log"];   // the upgrade itself writes these
const SHA = "e".repeat(64);

/** A release holding the repository's migrations up to `upTo` (all when omitted), their real SQL, and the real catalog. */
function realRelease(version: string, upTo?: string): Release {
  const names = NAMES.filter((n) => !upTo || n.slice(0, 4) <= upTo);
  return release({ version, migrations: names, edit: (x) => {
    for (const n of names) x.files.set(`migrations/${n}.sql`, readFileSync(join(MIG, `${n}.sql`)));
    const catalog = PRIVILEGE_CATALOG.filter((e) => !upTo || !e.since || e.since <= upTo);
    x.files.set("privilege-catalog.json", Buffer.from(JSON.stringify(catalog) + "\n"));
    x.manifest.files = [...x.files].sort(([p], [q]) => (p < q ? -1 : 1)).map(([path, d]) => ({ path, sha256: createHash("sha256").update(d).digest("hex"), size: d.length }));
  } });
}
const recordTable = (db: PGlite) => db.exec(`create schema if not exists supabase_migrations;
  create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text)`);
/** An installation of the release up to `upTo`, its migrations recorded as the CLI records them, with grants, a revocation and
 *  overrides at known times. */
async function installationAt(upTo: string) {
  const db = await openLocalAt(upTo);
  await recordTable(db);
  for (const n of NAMES.filter((x) => x.slice(0, 4) <= upTo)) await db.query(`insert into supabase_migrations.schema_migrations (version, name) values ($1, $2)`, [n.slice(0, 4), n.slice(5)]);
  const { project } = await seed(db);
  const pkg = (await db.query<{ id: string }>(`insert into packages (project_id, title, created_by) values ($1, 'Seeded package', $2) returning id`, [project, U.stephen])).rows[0].id;
  const rev = (await db.query<{ id: string }>(`insert into package_revisions (package_id, project_id, rev, content, content_sha256, status, created_by)
    values ($1, $2, 1, '{}'::jsonb, $3, 'approved', $4) returning id`, [pkg, project, SHA, U.stephen])).rows[0].id;
  await db.query(`insert into god_holders (user_id, effective_from, granted_by) values ($1, '2026-10-01T00:00:00Z', $1)`, [U.stephen]);
  await db.query(`insert into god_holders (user_id, effective_from, granted_by, effective_to, revoked_by) values ($1, '2026-10-02T00:00:00Z', $2, '2026-10-05T00:00:00Z', $2)`, [U.demo, U.stephen]);
  for (const [rule, at] of [["C-11", "2026-10-03T00:00:00Z"], ["C-12", "2026-10-04T00:00:00Z"]])
    await db.query(`insert into overrides (project_id, rule_id, subject_kind, subject_id, subject_sha256, actor_id, rationale, created_at, request_id)
      values ($1, $2, 'revision', $3, $4, $5, 'Synthetic rationale.', $6, $7)`, [project, rule, rev, SHA, U.stephen, at, randomUUID()]);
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
async function runUpgrade(db: PGlite, w: World) {
  onPglite(db, w);
  const r = realRelease("1.0.0"); const dir = tmp(), a = join(dir, "sdd.tar.gz"), bytes = archiveOf(r);
  writeFileSync(a, bytes); writeFileSync(`${a}.sig`, sshsig(bytes, SIGNER));
  const report = join(dir, "upgrade-report.json"), backup = join(dir, "backup");
  const code = await main(["upgrade", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(dir), "--operator", S_EMAIL,
    "--target", releaseName(r.manifest as Manifest), "--backup", backup, "--report", report,
    ...await entitlementOptionsFor(db, r, dir, w)], w.io);
  return { code, report: JSON.parse(readFileSync(report, "utf8")) };
}

describe("the installer's upgrade carries the GOD history into the record (AC-88)", () => {
  it("from the release before the record: every grant, revocation and override is one carried entry in time order, the chain verifies, every row kept", async () => {
    const db = await installationAt("0145");
    const before = await tableRows(db, [...FLAG_TABLES, "module_events"]);
    const r = await runUpgrade(db, world());
    expect([r.code, r.report.outcome]).toEqual([0, "upgraded"]);
    const e = (await db.query<{ seq: number; entry_kind: string; operation: string; rule_codes: string[]; holder_id: string; statement: string }>(
      `select seq::int as seq, entry_kind, operation, rule_codes, holder_id, statement from god_record order by seq`)).rows;
    expect(e.map((x) => [x.seq, x.entry_kind, x.operation, x.rule_codes, x.holder_id])).toEqual([
      [1, "carried", "grant", [], U.stephen],
      [2, "carried", "grant", [], U.demo],
      [3, "carried", "record_override", ["C-11"], U.stephen],
      [4, "carried", "record_override", ["C-12"], U.stephen],
      [5, "carried", "revocation", [], U.demo],
    ]);
    expect(new Set(e.map((x) => x.statement))).toEqual(new Set([GOD_CARRIED_STATEMENT]));
    const head = (await db.query<{ seq: number; sha: string }>(`select seq::int as seq, entry_sha256 as sha from god_record_head()`)).rows[0];
    expect(head.seq).toBe(5);
    expect((await db.query(`select verify_god_chain($1, $2) as v`, [head.seq, head.sha])).rows).toEqual([{ v: null }]);
    const after = await tableRows(db, [...FLAG_TABLES, "module_events"]);
    // every row kept, held to the columns it had: 0147's god_holders statement columns are null, users.kind is person
    // later migrations add declared core writers (0165, T-AGT01-01; 0175, T-ENT01-01; 0232, T-GOD03-11; 0238, T-STATE02-05; 0245, T-GOD02-12): those rows are new, and every row that was
    // there is kept
    const added = (after.module_core_writers as Record<string, unknown>[] | undefined)?.filter((r) =>
      !(before.module_core_writers as Record<string, unknown>[]).some((b) => b.name === r.name)).map((r) => r.name);
    if (added) {
      expect(added).toEqual(["end_admission_rights", "end_identity_rights", "exports_entitled_export", "retire_service_identity", "revoke_god", "service_identity_retired_memberships", "turn_notices_off"]);
      after.module_core_writers = (after.module_core_writers as Record<string, unknown>[]).filter((r) => !added.includes(r.name));
    }
    // 0243 (T-GOD02-11): each present reader of the record starts the email of the unattended acts at the last entry
    expect(after.notice_observations).toEqual([{ user_id: U.stephen, last_count: 0, observed_at: null, god_seq: 5 }]);
    after.notice_observations = [];
    for (const [t, rows] of Object.entries(before)) {
      const old = rows as Record<string, unknown>[]; const cols = old.length ? Object.keys(old[0]) : [];
      const now = (after[t] as Record<string, unknown>[]).map((r) => {
        for (const [k, v] of Object.entries(r)) if (cols.length && !cols.includes(k)) expect(v, `${t}.${k}`).toBe(k === "kind" ? "person" : null);
        return cols.length ? Object.fromEntries(cols.map((k) => [k, r[k]])) : r;
      });
      expect(now, t).toEqual(rows);
    }
  });
});
