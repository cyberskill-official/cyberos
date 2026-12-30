// Installer upgrade and restore (T-DIST01-06; AC-DIST-04, plan §6 DIST-04). On PGlite, installations of two earlier
// releases (the repository's migrations up to 0092 and up to 0093: fixture releases standing in for the two supported
// earlier versions) holding seeded records are upgraded to the release of every migration: the fake Supabase CLI here
// runs the staged migrations' real SQL. Every record, decision and other row present before is equal after. A fault
// injected after apply (the deploy fails) leaves the recovery flag on and the old application serving, prints the restore
// procedure, and that procedure, run (installer restore onto a new, empty database), brings the database back to the
// backup. A write between the backup and the flag stops the upgrade before apply, the flag cleared, nothing changed.
import { createHash, randomUUID } from "node:crypto";
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { asInstallerRole, openLocalAt, seed, U } from "../db";
import { main } from "../../installer/cli.mjs";
import { refusal } from "../../installer/refusals.mjs";
import { releaseName, type Manifest } from "../../installer/preflight.mjs";
import { APP, RELEASE_MIGRATIONS, tableRows } from "./_installed";
import { archiveOf, catalogAt, makeSigner, release, sshsig, type Release } from "./_release";
import { afterMigration, entitlementOptionsFor } from "./_entitlement";
import { configFile, scanReports, tmp, world, type World } from "./_world";

const SIGNER = makeSigner();
const MIG = join(APP, "supabase", "migrations");
const NAMES = RELEASE_MIGRATIONS.map((m) => `${m.version}_${m.name}`);
const S_EMAIL = "approver.synthetic@example.test";   // seed()'s organization admin
const FLAG_TABLES = ["maintenance_windows", "request_log"];   // the upgrade itself writes these
/** The seeded attachment's bytes, kept in the fake project storage (world.state.files) at its storage path. */
const FILE = Buffer.from("seeded file\n");
const FILE_SHA = createHash("sha256").update(FILE).digest("hex");

/** A release holding the repository's migrations up to `upTo` (all when omitted), their real SQL, and the real catalog. */
function realRelease(version: string, upTo?: string): Release {
  const names = NAMES.filter((n) => !upTo || n.slice(0, 4) <= upTo);
  return release({ version, migrations: names, edit: (x) => {
    for (const n of names) x.files.set(`migrations/${n}.sql`, readFileSync(join(MIG, `${n}.sql`)));
    x.files.set("privilege-catalog.json", Buffer.from(JSON.stringify(catalogAt(upTo)) + "\n"));
    x.manifest.files = [...x.files].sort(([p], [q]) => (p < q ? -1 : 1)).map(([path, d]) => ({ path, sha256: createHash("sha256").update(d).digest("hex"), size: d.length }));
  } });
}

/** An installation of the release up to `upTo`: its migrations applied and recorded as the CLI records them, records seeded. */
async function installationAt(upTo: string): Promise<PGlite> {
  const db = await openLocalAt(upTo);
  await recordTable(db);
  for (const n of NAMES.filter((x) => x.slice(0, 4) <= upTo)) await db.query(`insert into supabase_migrations.schema_migrations (version, name) values ($1, $2)`, [n.slice(0, 4), n.slice(5)]);
  const { project } = await seed(db);
  // a record, a decision and an attachment, so the comparison after the upgrade has something to compare (AC-DIST-04)
  const sha = FILE_SHA, subject = "b".repeat(64);
  await db.query(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 12, 'text/plain', $2, $3)`, [sha, `evidence/${project}/${sha}`, U.stephen]);
  await db.query(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3)`, [sha, project, U.stephen]);
  const pkg = (await db.query<{ id: string }>(`insert into packages (project_id, title, created_by) values ($1, 'Seeded package', $2) returning id`, [project, U.stephen])).rows[0].id;
  const rev = (await db.query<{ id: string }>(`insert into package_revisions (package_id, project_id, rev, content, content_sha256, status, created_by)
    values ($1, $2, 1, '{}'::jsonb, $3, 'approved', $4) returning id`, [pkg, project, subject, U.stephen])).rows[0].id;
  await db.query(`insert into decisions (project_id, package_id, revision_id, gate, verdict, subject_sha256, actor_id, request_id)
    values ($1, $2, $3, 1, 'approve', $4, $5, $6)`, [project, pkg, rev, subject, U.stephen, randomUUID()]);
  return db;
}
const recordTable = (db: PGlite) => db.exec(`create schema if not exists supabase_migrations;
  create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text)`);

/** The world, its database PGlite: the fake Supabase CLI applies the staged files' real SQL. */
function onPglite(db: PGlite, w: World) {
  w.state.authDb = db;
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
  return w;
}

async function runUpgrade(db: PGlite, w: World, r: Release = realRelease("1.0.0"), operator = S_EMAIL, prepare: (w: World) => void = () => {}, extra: string[] = [], backupDir?: string) {
  onPglite(db, w);
  for (const o of (await db.query<{ path: string }>(`select storage_path as path from objects where sha256 = $1`, [FILE_SHA])).rows) w.state.files.set(o.path, FILE);
  prepare(w);
  const dir = tmp();
  const archive = archiveOf(r);
  const a = join(dir, "sdd.tar.gz");
  writeFileSync(a, archive);
  writeFileSync(`${a}.sig`, sshsig(archive, SIGNER));
  w.io.signer = SIGNER.line;
  const report = join(dir, "upgrade-report.json"), backup = backupDir ?? join(dir, "backup");
  const code = await main(["upgrade", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(dir), "--operator", operator,
    "--target", releaseName(r.manifest as Manifest), "--backup", backup, "--report", report, ...extra,
    ...await entitlementOptionsFor(db, r, dir, w, extra)], w.io);
  return { code, out: w.output(), report: existsSync(report) ? JSON.parse(readFileSync(report, "utf8")) : null, backup, dir };
}
const openWindows = async (db: PGlite) => Number((await db.query<{ n: number }>(`select count(*)::int as n from maintenance_windows where ended_at is null`)).rows[0].n);

describe.each(["0092", "0093"])("upgrade from the installation of the release up to %s", (from) => {
  it("keeps every record, decision and other row, applies the rest, deploys, and clears the flag", async () => {
    const db = await installationAt(from);
    const before = await tableRows(db, FLAG_TABLES);
    for (const t of ["decisions", "package_revisions", "objects", "object_bindings", "projects", "users"]) expect((before[t] as unknown[]).length, t).toBeGreaterThan(0);
    const w = world();
    const r = await runUpgrade(db, w);
    expect(r.out).toMatch(/upgraded: database verified, application deployed, recovery flag off \(sdd 1\.0\.0-candidate\.1\)/);
    expect(r.code).toBe(0);
    expect(r.report.outcome).toBe("upgraded");
    expect(r.report.steps.map((s: { step: string }) => s.step)).toEqual(["authorization", "backup", "recovery flag on", "no writes since the backup",
      "stored files", "migration list (before)", "stage", "dry run", "migration list (before push)", "push", "migration list (after)",
      "installation id", "deploy", "recovery flag off", "entitlement file"]);   // the release brings the entitlement (T-ENT01-02)
    const after = await tableRows(db, FLAG_TABLES);
    // a column a later migration adds (0125: decisions.team_label) is compared on the columns the installation had; the kept rows'
    // values are unchanged, and a verdict recorded before the migration keeps no label (plan §21)
    const had = (rows: unknown[], keep: unknown[]) => rows.map((x, i) => Object.fromEntries(Object.keys((keep[i] ?? {}) as object).map((k) => [k, (x as Record<string, unknown>)[k]])));
    for (const [t, rows] of Object.entries(before)) expect(had(after[t] as unknown[], rows as unknown[]), t).toEqual(rows);
    expect((after.decisions as { team_label?: unknown }[]).every((d) => d.team_label === null)).toBe(true);
    expect((await db.query<{ n: number }>(`select count(*)::int as n from supabase_migrations.schema_migrations`)).rows[0].n).toBe(NAMES.length);
    expect(await openWindows(db)).toBe(0);
    expect((await db.query<{ reason: string }>(`select reason from maintenance_windows`)).rows.map((x) => x.reason)).toEqual([`upgrade to sdd 1.0.0-candidate.1, run ${r.report.run}`]);
    expect(r.report.run).toMatch(/^[0-9a-f]{8}$/);
    expect(w.state.deployed).toBe(true);
    expect(w.calls.vercel.map((c) => c.release)).toEqual(["1.0.0-candidate.1"]);   // CYBEROS_RELEASE at an upgrade (T-ENT01-04)
    expect(r.report.backup.manifest_sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(r.report.target).toBe("1.0.0-candidate.1");
    expect(r.report.recovery_flag_on).toBe(false);
  });
});

describe("a fault after apply, and the restore procedure", () => {
  it("leaves the flag on and the old application serving, prints the procedure, and the procedure brings the database back", async () => {
    const db = await installationAt("0093");
    const original = await tableRows(db);
    const w = world({ deploy: { status: 1 } });
    const r = await runUpgrade(db, w);
    expect(r.code).toBe(1);
    expect(r.report.outcome).toBe("upgrade failed to deploy; the database is upgraded, the old application keeps serving read-only");
    expect(await openWindows(db)).toBe(1);
    expect(w.state.deployed).toBe(false);
    expect(r.report.recovery_flag_on).toBe(true);
    expect(r.out).toMatch(/If verify or the deploy failed: fix its cause and run the same upgrade again/);
    expect(r.out).toMatch(/To go back instead, restore:/);
    expect(r.report.restore_procedure.join("\n")).toContain(`--manifest-sha256 ${r.report.backup.manifest_sha256}`);

    // the procedure: the release upgraded from, restored onto a new, empty project
    const target = await openLocalAt("0000");
    const old = realRelease("0.9.0", "0093");
    const w2 = onPglite(target, world());
    const dir = tmp();
    const archive = archiveOf(old);
    const a = join(dir, "sdd-0.9.0.tar.gz");
    writeFileSync(a, archive);
    writeFileSync(`${a}.sig`, sshsig(archive, SIGNER));
    w2.io.signer = SIGNER.line;
    const report = join(dir, "restore-report.json");
    const code = await main(["restore", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(dir), "--operator", "Test Operator",
      "--backup", r.backup, "--manifest-sha256", r.report.backup.manifest_sha256, "--report", report], w2.io);
    expect(w2.output()).toMatch(/restored: the backup is loaded and verified \(sdd 0\.9\.0-candidate\.1\)/);
    expect(code).toBe(0);
    expect(await tableRows(target)).toEqual(original);
    expect(w2.state.deployed).toBe(true);   // the release's own application, onto the restored database
    expect(w2.calls.vercel.map((c) => c.release)).toEqual(["0.9.0-candidate.1"]);   // and its own name (CYBEROS_RELEASE)
    // the sign-in accounts (same ids) and the stored files, from the backup's objects/ (restore-auth-storage)
    const people = (await target.query<{ id: string; email: string }>(`select id::text as id, email from users`)).rows;
    expect([...w2.state.accounts].sort()).toEqual(people.map((p) => [p.id, p.email]).sort());
    expect((await target.query(`select count(*)::int as n, count(nullif(encrypted_password, ''))::int as passwords, (select count(*)::int from auth.identities) as identities from auth.users`)).rows)
      .toEqual([{ n: people.length, passwords: 0, identities: 0 }]);   // Google is their only way to sign in (REQ-ACC-01, REQ-DIST-14)
    expect(w2.output()).toMatch(/ok {3}sign-in accounts: \d+ re-created with their ids, 0 already present \(0 of these keep a password or an email identity\), 0 refused by the Auth admin API/);
    expect(readdirSync(join(r.backup, "objects"))).toEqual([FILE_SHA]);
    expect([...w2.state.files.values()].map((b) => Buffer.from(b).toString())).toEqual([FILE.toString()]);
    expect(JSON.stringify(JSON.parse(readFileSync(report, "utf8")).steps)).not.toMatch(/@/);   // counts only: no email in the report

    // an export restored with the Blob mirror's objects/ copy instead (--objects), and one with the file missing: not deployed
    rmSync(join(r.backup, "objects", FILE_SHA));   // as if storage had not given it back: the mirror's copy (--objects) must supply it
    for (const [label, files, want, extra] of [["mirror copy", [FILE_SHA], 0, []], ["file missing", [], 1, []],
      ["accepted as lost", [], 0, ["--accept-missing", "1"]], ["a wrong count accepted", [], 1, ["--accept-missing", "2"]],
      ["a loss accepted where none is", [FILE_SHA], 1, ["--accept-missing", "1"]], ["an empty count", [], 2, ["--accept-missing", ""]]] as const) {
      const t2 = await openLocalAt("0000"); const w3 = onPglite(t2, world()); w3.io.signer = SIGNER.line;
      const objects = tmp(); for (const f of files) writeFileSync(join(objects, f), FILE);
      const d3 = tmp();
      const c3 = await main(["restore", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(d3), "--operator", "Test Operator",
        "--backup", r.backup, "--manifest-sha256", r.report.backup.manifest_sha256, "--objects", objects, ...extra, "--report", join(d3, "restore-report.json")], w3.io);
      expect([label, c3, w3.state.deployed]).toEqual([label, want, want === 0]);
      if (label === "accepted as lost") expect(JSON.parse(readFileSync(join(d3, "restore-report.json"), "utf8")).accepted_lost).toEqual([FILE_SHA]);   // every one, by hash
      if (label === "accepted as lost") expect(w3.output()).toMatch(new RegExp(`ok   stored files accepted as lost: 1 stored files .*--accept-missing 1 \\(${FILE_SHA}\\)`));
      if (label === "a loss accepted where none is") expect(w3.output()).toMatch(/--accept-missing 1 does not match the 0 stored files not at hand/);
      if (want === 1) {   // refused before the new project is touched (review M1 of PR #382): no migration applied, so it can be run again
        expect(w3.output()).toMatch(/FAIL check backup: (1 stored files the backup names are not in .* intact|--accept-missing \d does not match)/);
        expect((await t2.query<{ n: number }>(`select count(*)::int as n from supabase_migrations.schema_migrations`).catch(() => ({ rows: [{ n: 0 }] }))).rows[0].n).toBe(0);
      }
    }
    // drill-d1: a restore whose deploy production does not serve is not reported restored, and says to promote it
    const t4 = await openLocalAt("0000"); const w4 = onPglite(t4, world({ production: "other" })); w4.io.signer = SIGNER.line;
    const o4 = tmp(); writeFileSync(join(o4, FILE_SHA), FILE);
    const d4 = tmp();
    const c4 = await main(["restore", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(d4), "--operator", "Test Operator",
      "--backup", r.backup, "--manifest-sha256", r.report.backup.manifest_sha256, "--objects", o4, "--report", join(d4, "restore-report.json")], w4.io);
    expect(c4).toBe(1);
    expect(JSON.parse(readFileSync(join(d4, "restore-report.json"), "utf8")).outcome).toBe("restored and verified; deployed, not serving (production-not-promoted); promote the deployment the deploy step names; nothing else to run");
    expect(w4.output()).toMatch(/FAIL deploy: deploy: production-not-promoted: .*vercel promote https:\/\/sdd-example-abc123\.vercel\.app/);
    // pr357-review-lows N-3: a database role that may not set session_replication_role stops the restore before its first write
    const t5 = await openLocalAt("0000"); const w5 = onPglite(t5, world()); w5.io.signer = SIGNER.line;
    const connect5 = w5.io.connect!; let refused5 = "42501";
    w5.io.connect = (url, o) => {
      const c = connect5(url, o) as { query: (s: string, p?: unknown[]) => Promise<unknown> };
      const q = c.query;
      c.query = async (sql: string, params?: unknown[]) => {
        if (/^set local session_replication_role/.test(sql)) throw Object.assign(new Error("permission denied to set parameter"), { code: refused5 });
        return q(sql, params);
      };
      return c as never;
    };
    const o5 = tmp(); writeFileSync(join(o5, FILE_SHA), FILE);
    const d5 = tmp();
    const c5 = await main(["restore", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(d5), "--operator", "Test Operator",
      "--backup", r.backup, "--manifest-sha256", r.report.backup.manifest_sha256, "--objects", o5, "--report", join(d5, "restore-report.json")], w5.io);
    const rep5 = JSON.parse(readFileSync(join(d5, "restore-report.json"), "utf8"));
    expect([c5, rep5.outcome]).toEqual([1, "restore refused before anything was written"]);
    expect(rep5.steps.at(-1)).toMatchObject({ step: "check role", result: "failed", detail: refusal("replica_role_refused") });
    // any other error of the check is an error, not the refusal
    refused5 = "57014";
    const c6 = await main(["restore", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(d5), "--operator", "Test Operator",
      "--backup", r.backup, "--manifest-sha256", r.report.backup.manifest_sha256, "--objects", o5, "--report", join(d5, "restore-report-2.json")], w5.io);
    const rep6 = JSON.parse(readFileSync(join(d5, "restore-report-2.json"), "utf8"));
    expect([c6, rep6.outcome]).toEqual([1, "restore refused before anything was written"]);
    expect(rep6.steps.at(-1)).toMatchObject({ step: "check role", result: "failed", detail: "failed (57014)" });
    expect(w5.calls.cli.length).toBe(0);   // no migration pushed: the new project can take the restore again
    // the same for a role that may not change the sign-in tables, by a right or by a policy that hides rows
    for (const [n, take] of [`revoke delete on auth.identities from installer`, `revoke update on auth.users from installer`, `alter table auth.users enable row level security, force row level security`].entries()) {
      const t6 = await openLocalAt("0000"); await t6.exec(`create role installer; grant all on schema auth, public to installer; grant all on all tables in schema auth to installer; ${take}`);
      const w6 = onPglite(t6, world()); w6.io.signer = SIGNER.line;
      w6.io.connect = () => ({ connect: async () => {}, end: async () => {}, query: async (sql: string, params?: unknown[]) => {
        const run = () => t6.query(sql, params) as never;
        return sql.includes("row_security_active") ? asInstallerRole(t6, run) : run();
      } });
      const c7 = await main(["restore", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(d5), "--operator", "Test Operator",
        "--backup", r.backup, "--manifest-sha256", r.report.backup.manifest_sha256, "--objects", o5, "--report", join(d5, `restore-rights-${n}-report.json`)], w6.io);
      const rep7 = JSON.parse(readFileSync(join(d5, `restore-rights-${n}-report.json`), "utf8"));
      expect([take, c7, rep7.outcome]).toEqual([take, 1, "restore refused before anything was written"]);
      expect(rep7.steps.at(-1)).toMatchObject({ step: "check role", result: "failed", detail: refusal("sign_in_tables_refused") });
      expect(w6.calls.cli.length).toBe(0);
    }
  });
  it("a stored file storage does not give back intact is listed, not fatal: the upgrade goes on, and the restore steps add --objects", async () => {
    const db = await installationAt("0093");
    const r = await runUpgrade(db, world({ deploy: { status: 1 } }), realRelease("1.0.0"), S_EMAIL, (w) => { w.state.files.clear(); });
    expect(r.report.steps.find((s: { step: string }) => s.step === "stored files").detail).toMatch(new RegExp(`0 stored files saved, each checked; 1 not readable intact from storage \\(${FILE_SHA}\\)`));
    expect(readFileSync(join(r.backup, "objects-unreadable.txt"), "utf8")).toBe(`${FILE_SHA}\n`);
    expect(r.report.restore_procedure.join("\n")).toMatch(/--objects <a copy of the Blob store's objects\/ folder>/);
  });
  // REC-AUDIT-005 installer-scripts-1#6: every stored file was downloaded between the backup and the flag, so a write in that
  // (long) window failed the upgrade; they are downloaded under the flag, after the check that nothing was written
  it("the stored files are downloaded under the recovery flag, after the no-writes check; a failure there clears the flag", async () => {
    const db = await installationAt("0093");
    const windowsAtDownload: number[] = [];
    const r = await runUpgrade(db, world(), realRelease("1.0.0"), S_EMAIL, (x) => {
      const f = x.io.fetch!;
      x.io.fetch = (async (url: string | URL, init?: RequestInit) => {
        if (String(url).includes("/storage/v1/object/authenticated/")) windowsAtDownload.push(await openWindows(db));
        return f(url as string, init);
      }) as typeof fetch;
    });
    expect(r.code).toBe(0);
    expect(windowsAtDownload).toEqual([1]);
    expect(r.report.steps.find((s: { step: string }) => s.step === "backup").detail).not.toMatch(/stored files/);

    const db2 = await installationAt("0093");
    const failing = await runUpgrade(db2, world(), realRelease("1.0.0"), S_EMAIL, (x) => {
      const connect = x.io.connect!;
      x.io.connect = (url, o) => {
        const c = connect(url, o) as { query: (s: string, p?: unknown[]) => Promise<unknown> };
        const q = c.query;
        c.query = async (sql: string, params?: unknown[]) => { if (sql.includes("storage_path as path from public.objects")) throw Object.assign(new Error("connection reset"), { code: "ECONNRESET" }); return q(sql, params); };
        return c as never;
      };
    });
    expect(failing.code).toBe(1);
    expect(failing.report.outcome).toBe("upgrade failed before apply; nothing was changed");
    expect(failing.out).toMatch(/FAIL stored files: failed \(ECONNRESET\)/);
    expect(failing.report.steps.map((s: { step: string }) => s.step)).toEqual(["authorization", "backup", "recovery flag on", "no writes since the backup", "stored files", "recovery flag off"]);
    expect(await openWindows(db2)).toBe(0);
  });
  it("more than 20 stored files accepted as lost all reach the report, also when the restore stops after the loss was accepted (review L-a of PR #384)", async () => {
    const db = await installationAt("0093");
    const lostShas = Array.from({ length: 21 }, (_, i) => createHash("sha256").update(`lost file ${i}\n`).digest("hex"));
    const { project } = (await db.query<{ project: string }>(`select project_id::text as project from object_bindings limit 1`)).rows[0];
    for (const sha of lostShas) {   // storage does not give these back, so the backup names them but holds none
      await db.query(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 12, 'text/plain', $2, $3)`, [sha, `evidence/${project}/${sha}`, U.stephen]);
      await db.query(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3)`, [sha, project, U.stephen]);
    }
    const r = await runUpgrade(db, world());
    expect(r.code).toBe(0);
    const old = realRelease("0.9.0", "0093"), dir = tmp(), a = join(dir, "sdd-0.9.0.tar.gz"), archive = archiveOf(old);
    writeFileSync(a, archive);
    writeFileSync(`${a}.sig`, sshsig(archive, SIGNER));
    const target = await openLocalAt("0000");
    const w = onPglite(target, world({ deploy: { status: 1 } }));   // stops after the loss was accepted: the deploy fails
    w.io.signer = SIGNER.line;
    const report = join(dir, "restore-report.json");
    const code = await main(["restore", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(dir), "--operator", "Test Operator",
      "--backup", r.backup, "--manifest-sha256", r.report.backup.manifest_sha256, "--accept-missing", "21", "--report", report], w.io);
    expect(code).toBe(1);
    expect(w.state.deployed).toBe(false);
    const rep = JSON.parse(readFileSync(report, "utf8"));
    expect(rep.outcome).toMatch(/the deploy failed/);
    expect([...rep.accepted_lost].sort()).toEqual([...lostShas].sort());   // all 21, by hash
    expect(w.output()).toMatch(/ok {3}stored files accepted as lost: 21 stored files .*, … \(21 in all\)\)/);
  });
  it("after a failed deploy, the same upgrade run again with --resume resumes under that run's flag: verify, deploy, flag off", async () => {
    const db = await installationAt("0093");
    const first = await runUpgrade(db, world({ deploy: { status: 1 } }));
    expect(first.code).toBe(1);
    expect(first.report.restore_procedure.join("\n")).toContain(`run the same upgrade again with --resume ${first.report.run}`);
    const plain = await runUpgrade(db, world());   // without --resume: refused, the run's window untouched
    expect(plain.out).toMatch(/a recovery is already in progress/);
    expect(await openWindows(db)).toBe(1);
    // REC-AUDIT-005 installer-scripts-1#4: a resume whose deploy fails again names where the first backup's manifest SHA-256 is,
    // and how to compute it from that directory if the first report is lost
    const failedAgain = await runUpgrade(db, world({ deploy: { status: 1 } }), realRelease("1.0.0"), S_EMAIL, () => {}, ["--resume", first.report.run], first.backup);
    expect(failedAgain.code).toBe(1);
    expect(failedAgain.report.restore_procedure.join("\n")).toContain("--manifest-sha256 <its manifest SHA-256, in the first attempt's report (if that is lost: shasum -a 256 / sha256sum <the first attempt's backup directory>/manifest.json)>");
    expect(await openWindows(db)).toBe(1);
    const w = world();
    // the operator names the first run's (existing) backup directory again, as is natural: a resume takes no backup
    expect(existsSync(first.backup)).toBe(true);
    const again = await runUpgrade(db, w, realRelease("1.0.0"), S_EMAIL, () => {}, ["--resume", first.report.run], first.backup);
    expect(again.code).toBe(0);
    expect(again.report.steps[0].detail).toMatch(new RegExp(`resuming run ${first.report.run} in its open recovery window`));
    expect(again.report.steps.map((s: { step: string }) => s.step)).not.toContain("backup");
    expect(await openWindows(db)).toBe(0);
    expect(w.state.deployed).toBe(true);
  });
  it("a deploy production does not serve (an Instant Rollback turned promotion off) stops like a failed deploy; promoted, --resume finishes (drill-d1)", async () => {
    const db = await installationAt("0093");
    const first = await runUpgrade(db, world({ production: "other" }));
    expect(first.code).toBe(1);
    expect(first.report.outcome).toBe("upgrade deployed, not serving (production-not-promoted); promote the deployment the deploy step names; the database is upgraded, the recovery flag stays on until --resume");
    expect(first.out).toMatch(/FAIL deploy: deploy: production-not-promoted: .*vercel promote https:\/\/sdd-example-abc123\.vercel\.app/);
    expect(first.report.recovery_flag_on).toBe(true);
    expect(await openWindows(db)).toBe(1);
    const again = await runUpgrade(db, world(), realRelease("1.0.0"), S_EMAIL, () => {}, ["--resume", first.report.run], first.backup);
    expect(again.code).toBe(0);
    expect(await openWindows(db)).toBe(0);
  });
  it("--resume is refused, and nothing touched, for a window that is not the named run's or a run that did not finish applying", async () => {
    const db = await installationAt("0093");
    await db.query(`select set_maintenance(true, 'upgrade to sdd 1.0.0-candidate.1, run 00000000', $1, $2)`, [U.stephen, randomUUID()]);
    const other = await runUpgrade(db, world(), realRelease("1.0.0"), S_EMAIL, () => {}, ["--resume", "abcdef12"]);
    expect(other.code).toBe(1);
    expect(other.out).toMatch(/no open recovery window of run abcdef12 of this upgrade; nothing to resume/);
    const unfinished = await runUpgrade(db, world(), realRelease("1.0.0"), S_EMAIL, () => {}, ["--resume", "00000000"]);
    expect(unfinished.code).toBe(1);
    expect(unfinished.out).toMatch(/run 00000000 did not finish applying sdd 1\.0\.0-candidate\.1\. If it applied part of the release, restore its backup \(operator guide section 7\)\. If it stopped before it applied anything, end its recovery window \(Organization, Maintenance, End recovery\) and run the upgrade again \(operator guide section 6\)/);
    expect(unfinished.report.recovery_flag_on).toBe(true);   // as the database holds it: that run's window is still open
    expect(unfinished.report.outcome).toBe("resume refused; nothing was changed by this run; run 00000000's recovery window stays open");
    expect(other.report.outcome).toBe("resume refused; nothing was changed by this run");
    expect(await openWindows(db)).toBe(1);
    expect((await db.query<{ n: number }>(`select count(*)::int as n from supabase_migrations.schema_migrations`)).rows[0].n).toBe(NAMES.filter((n) => n <= "0093_~").length);
  });
  it("a window S ends during the upgrade counts as cleared; one S opens after is left open and named", async () => {
    // S ends the upgrade's window while it deploys (and, the second time, opens their own, for an incident say)
    const during = (ownWindow: boolean) => (x: World) => {
      const deploy = x.io.runVercel!;
      x.io.runVercel = async (args, o) => {
        await db.query(`select set_maintenance(false, null, $1, $2)`, [U.stephen, randomUUID()]);
        if (ownWindow) await db.query(`select set_maintenance(true, 'S incident', $1, $2)`, [U.stephen, randomUUID()]);
        return deploy(args, o);
      };
    };
    let db = await installationAt("0093");
    const ended = await runUpgrade(db, world(), realRelease("1.0.0"), S_EMAIL, during(false));
    expect(ended.code).toBe(0);
    expect(ended.report.outcome).toBe("upgraded");
    expect(ended.report.recovery_flag_on).toBe(false);
    db = await installationAt("0093");
    const own = await runUpgrade(db, world(), realRelease("1.0.0"), S_EMAIL, during(true));
    expect(own.code).toBe(1);
    expect(own.report.outcome).toBe(`upgraded and deployed; ${refusal("window_not_own")}`);
    expect(own.out).toContain("FAIL recovery flag off: [installer:window_not_own] The open recovery window is not the window of this upgrade. The organization owner or another run opened it. The upgrade leaves it open.");
    expect((await db.query<{ reason: string }>(`select reason from maintenance_windows where ended_at is null`)).rows.map((x) => x.reason)).toEqual(["S incident"]);
  });
  it("a push that fails after it started keeps the flag on and prints the procedure", async () => {
    const db = await installationAt("0093");
    const r = await runUpgrade(db, world(), realRelease("1.0.0"), S_EMAIL, (x) => {
      const run = x.io.runCli!;
      x.io.runCli = async (args, o) => {
        if (!args.includes("--dry-run")) {
          await db.exec(readFileSync(join(o.cwd, "supabase", "migrations", "0094_first_owner.sql"), "utf8"));   // part of the push landed
          throw Object.assign(new Error("connection reset"), { code: "ECONNRESET" });
        }
        return run(args, o);
      };
    });
    expect(r.code).toBe(1);
    expect(r.report.outcome).toBe("upgrade failed after the push started; the database may have been changed");
    expect(await openWindows(db)).toBe(1);
    expect(r.report.restore_procedure.join("\n")).toContain("To bring the database back to the backup taken before this upgrade");
  });
  it.each([["Google sign-in off", { google: false }, "Google sign-in is not enabled"], ["the Email provider on", { others: ["email"] }, "sign-in methods other than Google are on: email;"]])(
    "%s: upgrade refuses before the backup, and changes nothing (REQ-ACC-01)", async (_what, o, says) => {
      const db = await installationAt("0093");
      const w = world(o);
      const r = await runUpgrade(db, w);
      expect(r.code).toBe(1);
      expect(r.out).toContain(`refused: sign-in: ${says}`);
      expect(r.out).toContain("fix it in the Supabase project and run upgrade again");
      expect([await openWindows(db), existsSync(r.backup), w.state.deployed]).toEqual([0, false, false]);
      expect((await db.query<{ n: string }>(`select max(version) as n from supabase_migrations.schema_migrations`)).rows[0].n).toBe("0093");
    });
  it("verify failing after apply keeps the flag on and deploys nothing", async () => {
    const db = await installationAt("0093");
    const w = world();
    // Google sign-in goes off when the recovery flag is on, after the check before the backup (the test above), so the check after apply finds it
    const r = await runUpgrade(db, w, realRelease("1.0.0"), S_EMAIL, (x) => {
      const ask = x.io.fetch!;
      x.io.fetch = (async (url: string, init?: RequestInit) => (String(url).endsWith("/auth/v1/settings") && (await openWindows(db))
        ? Response.json({ external: { google: false } }) : ask(url, init))) as typeof fetch;
    });
    expect(r.code).toBe(1);
    expect(r.report.outcome).toBe("upgrade failed verify after apply; the new application was not deployed");
    expect(await openWindows(db)).toBe(1);
    expect(w.state.deployed).toBe(false);
    expect(r.report.restore_procedure.join("\n")).toContain("whose newest migration is 0093");
    // REC-AUDIT-005 installer-scripts-1#4: every migration was applied, so the cause fixed (Google sign-in on), --resume finishes
    expect(r.report.restore_procedure.join("\n")).toContain(`If verify or the deploy failed: fix its cause and run the same upgrade again with --resume ${r.report.run}`);
    const w2 = world();
    const again = await runUpgrade(db, w2, realRelease("1.0.0"), S_EMAIL, () => {}, ["--resume", r.report.run], r.backup);
    expect(again.code).toBe(0);
    expect(await openWindows(db)).toBe(0);
    expect(w2.state.deployed).toBe(true);
  });
  it("restore refuses while another way to sign in is on, before writing anything (REQ-ACC-01)", async () => {
    const r = await runUpgrade(await installationAt("0093"), world({ deploy: { status: 1 } }));
    const target = await openLocalAt("0000");
    const w = onPglite(target, world({ others: ["email"] }));
    const dir = tmp(), a = join(dir, "sdd-0.9.0.tar.gz"), archive = archiveOf(realRelease("0.9.0", "0093"));
    writeFileSync(a, archive);
    writeFileSync(`${a}.sig`, sshsig(archive, SIGNER));
    w.io.signer = SIGNER.line;
    expect(await main(["restore", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(dir), "--operator", "Op",
      "--backup", r.backup, "--manifest-sha256", r.report.backup.manifest_sha256, "--report", join(dir, "restore-report.json")], w.io)).toBe(1);
    expect(w.output()).toContain("refused: sign-in: sign-in methods other than Google are on: email;");
    expect((await target.query<{ p: boolean }>(`select to_regclass('supabase_migrations.schema_migrations') is null as p`)).rows[0].p).toBe(true);
    expect(w.state.deployed).toBe(false);
  });
  it("restore refuses a backup taken at another migration than the release's, before writing anything", async () => {
    const db = await installationAt("0093");
    const r = await runUpgrade(db, world({ deploy: { status: 1 } }));
    const target = await openLocalAt("0000");
    const w2 = onPglite(target, world());
    let cliCalls = 0;
    const run = w2.io.runCli!;
    w2.io.runCli = async (args, o) => { cliCalls++; return run(args, o); };
    const dir = tmp();
    const archive = archiveOf(realRelease("0.8.0", "0092"));
    const a = join(dir, "sdd-0.8.0.tar.gz");
    writeFileSync(a, archive);
    writeFileSync(`${a}.sig`, sshsig(archive, SIGNER));
    w2.io.signer = SIGNER.line;
    const code = await main(["restore", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(dir), "--operator", "Op",
      "--backup", r.backup, "--manifest-sha256", r.report.backup.manifest_sha256, "--report", join(dir, "restore-report.json")], w2.io);
    expect(code).toBe(1);
    expect(w2.output()).toMatch(/the backup was taken at migration 0093, this release ends at 0092/);
    // nothing written: the new project still has no migration table at all
    expect((await target.query<{ p: boolean }>(`select to_regclass('supabase_migrations.schema_migrations') is null as p`)).rows[0].p).toBe(true);
    expect(cliCalls).toBe(0);
  });
});

describe("the upgrade stops before apply, the flag cleared and nothing changed", () => {
  it("when a write lands between the backup and the flag", async () => {
    const db = await installationAt("0093");
    const w = world();
    let seeded = false;
    // a request that writes just before the flag takes its lock
    const r = await runUpgrade(db, w, realRelease("1.0.0"), S_EMAIL, (x) => {
      const connect = x.io.connect!;
      x.io.connect = (url, o) => {
        const c = connect(url, o) as { query: (s: string, p?: unknown[]) => Promise<unknown> };
        const q = c.query;
        c.query = async (sql: string, params?: unknown[]) => {
          if (!seeded && sql.includes("set_maintenance") && params?.[0] === true) {
            seeded = true;
            await db.exec(`insert into projects (name, created_by) values ('Written meanwhile', '${U.stephen}')`);
          }
          return q(sql, params);
        };
        return c as never;
      };
    });
    expect(seeded).toBe(true);
    expect(r.code).toBe(1);
    expect(r.report.outcome).toBe("upgrade failed before apply; nothing was changed");
    expect(r.out).toMatch(/FAIL no writes since the backup: written between the backup and the flag: projects/);
    expect(await openWindows(db)).toBe(0);
    expect((await db.query<{ n: number }>(`select count(*)::int as n from supabase_migrations.schema_migrations`)).rows[0].n).toBe(NAMES.filter((n) => n <= "0093_~").length);
    expect(w.state.deployed).toBe(false);
  });
  // dist01-06-review-lows: the clear reads the open window and ends it in one transaction under the lock set_maintenance takes, so
  // the organization owner cannot end the upgrade's window and open their own between the read and the clear
  it("clears its own window in one transaction that holds the window table's lock from the read to the clear", async () => {
    const db = await installationAt("0093");
    const seen: string[] = [];
    const r = await runUpgrade(db, world(), realRelease("1.0.0"), S_EMAIL, (x) => {
      const connect = x.io.connect!;
      x.io.connect = (url, o) => {
        const c = connect(url, o) as { query: (s: string, p?: unknown[]) => Promise<unknown> };
        const q = c.query;
        c.query = async (sql: string, params?: unknown[]) => { seen.push(sql.includes("set_maintenance") ? `set_maintenance ${params?.[0]}` : sql); return q(sql, params); };
        return c as never;
      };
    });
    expect(r.code).toBe(0);
    const at = seen.lastIndexOf("set_maintenance false");
    expect(seen.slice(at - 3, at + 2)).toEqual(["begin", "lock table maintenance_windows in exclusive mode",
      "select reason from maintenance_windows where ended_at is null", "set_maintenance false", "commit"]);
    expect(await openWindows(db)).toBe(0);
  });
  it("when S opens a recovery window while the backup is taken: the upgrade does not adopt it, nor clear it", async () => {
    const db = await installationAt("0093");
    let opened = false;
    const r = await runUpgrade(db, world(), realRelease("1.0.0"), S_EMAIL, (x) => {
      const connect = x.io.connect!;
      x.io.connect = (url, o) => {
        const c = connect(url, o) as { query: (s: string, p?: unknown[]) => Promise<unknown> };
        const q = c.query;
        c.query = async (sql: string, params?: unknown[]) => {
          if (!opened && sql.includes("set_maintenance") && params?.[0] === true) {
            opened = true;
            await db.query(`select set_maintenance(true, 'S drill', $1, $2)`, [U.stephen, randomUUID()]);
          }
          return q(sql, params);
        };
        return c as never;
      };
    });
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/FAIL recovery flag on: \[installer:other_window_open\] /);
    expect((await db.query<{ reason: string }>(`select reason from maintenance_windows where ended_at is null`)).rows.map((x) => x.reason)).toEqual(["S drill"]);
  });
  it("when the operator is not an organization admin", async () => {
    const db = await installationAt("0093");
    const w = world();
    const r = await runUpgrade(db, w, realRelease("1.0.0"), "outsider@example.test");
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/FAIL authorization: the operator is not an organization admin \(S\)/);
    expect(existsSync(r.backup)).toBe(false);
    expect(await openWindows(db)).toBe(0);
  });
  it("when a recovery is already in progress", async () => {
    const db = await installationAt("0093");
    await db.query(`select set_maintenance(true, 'drill', $1, $2)`, [U.stephen, randomUUID()]);
    const r = await runUpgrade(db, world());
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/a recovery is already in progress/);
    expect(await openWindows(db)).toBe(1);   // S's own window, untouched
  });
});

describe("refused before any connection", () => {
  it("a --target that is not the release, a backup directory that exists", async () => {
    const w = world();
    const dir = tmp();
    const archive = archiveOf(release());
    const a = join(dir, "sdd.tar.gz");
    writeFileSync(a, archive);
    writeFileSync(`${a}.sig`, sshsig(archive, SIGNER));
    w.io.signer = SIGNER.line;
    const base = ["upgrade", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(dir), "--operator", S_EMAIL];
    expect(await main([...base, "--target", "2.0.0", "--backup", join(dir, "b1"), "--report", join(dir, "r1.json")], w.io)).toBe(1);
    expect(w.output()).toMatch(/\[installer:target_not_release\] .* Detail: --target 2\.0\.0, archive sdd 1\.0\.0-candidate\.1/);
    expect(await main([...base, "--target", "1.0.0-candidate.1", "--backup", dir, "--report", join(dir, "r2.json")], w.io)).toBe(1);
    expect(w.output()).toMatch(/already exists; the backup goes to a new directory/);
    expect(w.calls.connect).toBe(0);
  });
  it("--target names the exact build: candidate N with its number, never its release or another candidate (DEC-247)", async () => {
    const w = world();
    const dir = tmp();
    const archive = archiveOf(release({ edit: (r: Release) => { r.manifest.candidate_number = 2; } }));
    const a = join(dir, "sdd.tar.gz");
    writeFileSync(a, archive);
    writeFileSync(`${a}.sig`, sshsig(archive, SIGNER));
    w.io.signer = SIGNER.line;
    const base = ["upgrade", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(dir), "--operator", S_EMAIL];
    for (const [i, target] of ["1.0.0", "1.0.0-candidate.1", "1.0.0-candidate.3"].entries()) {
      expect(await main([...base, "--target", target, "--backup", join(dir, `b${i}`), "--report", join(dir, `r${i}.json`)], w.io)).toBe(1);
      expect(w.output()).toContain(`Detail: --target ${target}, archive sdd 1.0.0-candidate.2`);
    }
    for (const target of ["1.0.0-candidate", "1.0.0-candidate.0", "1.0.0-candidate.01", "1.0.0-rc1"])   // not a release name: usage
      expect(await main([...base, "--target", target, "--backup", join(dir, "bx"), "--report", join(dir, "rx.json")], w.io)).not.toBe(0);
    expect(w.calls.connect).toBe(0);
  });
  it("restore onto a database that already holds migrations", async () => {
    const db = await installationAt("0093");
    const w = onPglite(db, world());
    const dir = tmp();
    const archive = archiveOf(realRelease("0.9.0", "0093"));
    const a = join(dir, "sdd.tar.gz");
    writeFileSync(a, archive);
    writeFileSync(`${a}.sig`, sshsig(archive, SIGNER));
    writeFileSync(join(dir, "manifest.json"), "{}");
    w.io.signer = SIGNER.line;
    const code = await main(["restore", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(dir), "--operator", "Op",
      "--backup", dir, "--manifest-sha256", "0".repeat(64), "--report", join(dir, "restore-report.json")], w.io);
    expect(code).toBe(1);
    expect(w.output()).toMatch(/a backup is restored onto a new, empty project/);
  });
  it("a command for another state of the database names that cause first, also while another way to sign in is on", async () => {
    // the operator must not repair the sign-in setting for a command that the next run refuses for another cause
    const run = async (mode: "restore" | "upgrade", db: Awaited<ReturnType<typeof openLocalAt>>) => {
      const w = onPglite(db, world({ others: ["email"] }));
      const dir = tmp(), a = join(dir, "sdd.tar.gz"), archive = archiveOf(realRelease("0.9.0", "0093"));
      writeFileSync(a, archive);
      writeFileSync(`${a}.sig`, sshsig(archive, SIGNER));
      writeFileSync(join(dir, "manifest.json"), "{}");
      w.io.signer = SIGNER.line;
      const backup = mode === "restore" ? ["--backup", dir, "--manifest-sha256", "0".repeat(64), "--operator", "Op"]
        : ["--backup", join(dir, "backup"), "--operator", S_EMAIL, "--target", "0.9.0-candidate.1"];
      expect(await main([mode, "--archive", a, "--signature", `${a}.sig`, "--config", configFile(dir),
        ...backup, "--report", join(dir, `${mode}-report.json`)], w.io)).toBe(1);
      expect(w.output()).not.toContain("sign-in methods other than Google");
      expect(w.state.deployed).toBe(false);
      return w.output();
    };
    expect(await run("restore", await installationAt("0093"))).toMatch(/a backup is restored onto a new, empty project/);
    expect(await run("upgrade", await openLocalAt("0000"))).toMatch(/the database holds no migrations; use install/);
  });
});

// keep last: the scan sees every report this file wrote
describe("plan §6 DIST-02", () => {
  it("every report this file wrote passes the gitleaks rules and the configured-value scan", () => {
    const s = scanReports();
    expect(s.reports).toBeGreaterThan(0);
    expect(s.findings).toEqual([]);
  });
});
