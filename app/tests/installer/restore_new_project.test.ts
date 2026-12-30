// T-ENT01-02: a restore into a new project is a new installation with a new id (spec §29 REQ-ENT-02; ADR-018 point 2; plan §6 row
// ENT-02). On PGlite, through installer/cli.mjs restore as tests/installer/restore_god.test.ts drives it: the backup of an installation
// that holds its id and an entitlement file is loaded onto an empty project; the new project makes its own id, never the backup's;
// the backup's accepted files are kept as history but name the old id, so they do not verify here and SDD is off with the reason
// `invalid`; the report names the new id, and a file for it lets S switch SDD on again.
import { createHash, randomUUID } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { openLocal, openLocalAt, openRestoreTarget, seed, TEST_INSTALLATION, TEST_SIGNER_FINGERPRINT, U } from "../db";
import { PRIVILEGE_CATALOG } from "../../supabase/privilege-catalog";
import { MemoryStore } from "../mirror-fakes";
import { main } from "../../installer/cli.mjs";
import { dirSource, restoreExport } from "../../installer/restore-export.mjs";
import { takeBackup } from "../../installer/backup.mjs";
import { keyFingerprint } from "../../installer/entitlement.mjs";
import { APP, RELEASE_MIGRATIONS } from "./_installed";
import { ENT_KEY, entitlementFile, entitlementText, releaseKeyFinal } from "./_entitlement";
import { archiveOf, makeSigner, release, sshsig, type Release } from "./_release";
import { configFile, tmp, world, type World } from "./_world";

const SIGNER = makeSigner();
const MIG = join(APP, "supabase", "migrations");
const NAMES = RELEASE_MIGRATIONS.map((m) => `${m.version}_${m.name}`);
const LAST = NAMES[NAMES.length - 1].slice(0, 4);
const SRC = "1111111111111111";

function realRelease(): Release {
  return release({ version: "1.0.0", migrations: NAMES, edit: (x) => {
    for (const n of NAMES) x.files.set(`migrations/${n}.sql`, readFileSync(join(MIG, `${n}.sql`)));
    x.files.set("privilege-catalog.json", Buffer.from(JSON.stringify(PRIVILEGE_CATALOG) + "\n"));
    x.manifest.files = [...x.files].sort(([p], [q]) => (p < q ? -1 : 1)).map(([path, d]) => ({ path, sha256: createHash("sha256").update(d).digest("hex"), size: d.length }));
  } });
}
const recordTable = (db: PGlite) => db.exec(`create schema if not exists supabase_migrations;
  create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text)`);
function onPglite(db: PGlite, w: World, after: (f: string) => Promise<void> = async () => {}) {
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
      await db.query(`insert into supabase_migrations.schema_migrations (version, name) values ($1, $2)`, [f.slice(0, 4), f.slice(5, -4)]);
      await after(f);
    }
    return { status: 0, stdout: "Finished supabase db push." };
  };
  w.io.signer = SIGNER.line;
  return w;
}

/** The key rows that the release's own migrations bring: none while the release holds no key. */
const releaseKeys = async (db: PGlite) => (await db.query(`select fingerprint, release from entitlement_signers order by seq`)).rows;

async function restoreOnto(target: PGlite, after?: (f: string) => Promise<void>) {
  const source = await openLocalAt(LAST); await seed(source);
  const backup = join(tmp(), "backup");
  const b = await takeBackup(source, { dir: backup, migration: LAST, sourceIdentity: SRC });
  const w = onPglite(target, world(), after);
  w.io.godStore = new MemoryStore();
  const r = realRelease(); const dir = tmp(), a = join(dir, "sdd.tar.gz"), bytes = archiveOf(r);
  writeFileSync(a, bytes); writeFileSync(`${a}.sig`, sshsig(bytes, SIGNER));
  const code = await main(["restore", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(dir), "--operator", "Test Operator",
    "--backup", backup, "--manifest-sha256", b.manifestSha256, "--report", join(dir, "restore-report.json")], w.io);
  return { code, out: w.output(), source };
}

describe("a restore into a new project makes a new installation id (REQ-ENT-02)", () => {
  it("the new id is the project's own; the backup's files stay as history and do not verify; a file for the new id lets S switch SDD on", async () => {
    // the source: an installation of every migration, its id TEST_INSTALLATION, its file naming both modules (tests/db.ts)
    const source = await openLocalAt(LAST); await seed(source);
    const heldFiles = (await source.query<{ n: number }>(`select count(*)::int as n from entitlement_files`)).rows[0].n;
    expect(heldFiles).toBeGreaterThan(0);
    const backup = join(tmp(), "backup");
    const b = await takeBackup(source, { dir: backup, migration: LAST, sourceIdentity: SRC });

    const target = await openLocalAt("0000");
    const w = onPglite(target, world(), async (f) => {   // the target's release holds the export's key (the harness key)
      if (releaseKeyFinal(f)) await target.query(`insert into entitlement_signers (fingerprint, release) values ($1, 'test')`, [TEST_SIGNER_FINGERPRINT]);
    });
    w.io.godStore = new MemoryStore();
    const r = realRelease(); const dir = tmp(), a = join(dir, "sdd.tar.gz"), bytes = archiveOf(r);
    writeFileSync(a, bytes); writeFileSync(`${a}.sig`, sshsig(bytes, SIGNER));
    const reportPath = join(dir, "restore-report.json");
    const code = await main(["restore", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(dir), "--operator", "Test Operator",
      "--backup", backup, "--manifest-sha256", b.manifestSha256, "--report", reportPath], w.io);
    expect(code, w.output()).toBe(0);

    const ids = (await target.query<{ id: string }>(`select id::text as id from installation`)).rows;
    expect(ids).toHaveLength(1);
    expect(ids[0].id).not.toBe(TEST_INSTALLATION);
    const report = existsSync(reportPath) ? JSON.parse(readFileSync(reportPath, "utf8")) as { steps: Array<{ step: string; detail: string }> } : null;
    expect(report?.steps.find((s) => s.step === "installation id")?.detail).toContain(ids[0].id);
    // the backup's files and keys are the history it held; they name the old id, so nothing is entitled here
    expect((await target.query<{ n: number }>(`select count(*)::int as n from entitlement_files`)).rows[0].n).toBe(heldFiles);
    expect((await target.query(`select entitlement_state('sdd') as sdd, module_state('sdd') as state`)).rows[0]).toEqual({ sdd: "invalid", state: "off" });

    // the operator's file for the new id, signed with the release's key, and S's switch
    await target.query(`insert into entitlement_signers (fingerprint, release) values ($1, 'test release')`, [keyFingerprint(ENT_KEY.line)]);
    const w2 = world(); w2.io.connect = w.io.connect; w2.io.entitlementSigner = ENT_KEY.line;
    const d2 = tmp();
    expect(await main(["entitlement", entitlementFile(d2, { id: ids[0].id, serial: 1 }), "--config", configFile(d2)], w2.io), w2.output()).toBe(0);
    expect((await target.query(`select module_state('sdd') as state`)).rows[0]).toEqual({ state: "off" });   // never on by itself
    await target.query(`select set_module_state('sdd', 'on', $1, $2)`, [U.stephen, randomUUID()]);
    expect((await target.query(`select module_state('sdd') as state`)).rows[0]).toEqual({ state: "on" });
  });

  it("an export key the target's release does not hold: the restore is refused, nothing is loaded and no key is added", async () => {
    const own = makeSigner("the target release's key"); let brought: unknown[] = [];
    const target = await openLocalAt("0000");
    const r = await restoreOnto(target, async (f) => {   // the target's release does not hold the harness key
      if (releaseKeyFinal(f)) brought = await releaseKeys(target);
      if (releaseKeyFinal(f)) await target.query(`insert into entitlement_signers (fingerprint, release) values ($1, 'target release')`, [keyFingerprint(own.line)]);
    });
    expect(r.code).not.toBe(0);
    expect(r.out).toContain(`the export holds entitlement keys this release does not hold: ${TEST_SIGNER_FINGERPRINT} (test)`);
    expect(await releaseKeys(target)).toEqual([...brought, { fingerprint: keyFingerprint(own.line), release: "target release" }]);
    expect((await target.query<{ n: number }>(`select count(*)::int as n from users`)).rows[0].n).toBe(0);
    expect((await target.query<{ n: number }>(`select count(*)::int as n from entitlement_files`)).rows[0].n).toBe(0);
  });

  it("the target holds the export's key and one of its own: the restore adds no key row, keeps its own, and loads the files", async () => {
    const own = makeSigner("the target release's key"); let brought: unknown[] = [];
    const target = await openLocalAt("0000");
    const r = await restoreOnto(target, async (f) => {
      if (releaseKeyFinal(f)) {
        brought = await releaseKeys(target);
        await target.query(`insert into entitlement_signers (fingerprint, release) values ($1, 'test')`, [TEST_SIGNER_FINGERPRINT]);
        await target.query(`insert into entitlement_signers (fingerprint, release) values ($1, 'target release')`, [keyFingerprint(own.line)]);
      }
    });
    expect(r.code, r.out).toBe(0);
    expect(await releaseKeys(target)).toEqual([...brought,
      { fingerprint: TEST_SIGNER_FINGERPRINT, release: "test" }, { fingerprint: keyFingerprint(own.line), release: "target release" }]);
    const files = async (db: PGlite) => (await db.query<{ serial: number }>(`select serial::int as serial from entitlement_files order by seq`)).rows;
    expect(await files(target)).toEqual(await files(r.source));
  });

  it("an export file that names the target's id must verify against the release's key: a forged one refuses the restore, a signed one loads", async () => {
    for (const forged of [true, false]) {
      const source = await openLocal(); await seed(source);
      const target = await openRestoreTarget();
      const id = (await target.query<{ id: string }>(`select id::text as id from installation`)).rows[0].id;
      for (const db of [source, target]) await db.query(`insert into entitlement_signers (fingerprint, release) values ($1, 'test release')`, [keyFingerprint(ENT_KEY.line)]);
      const body = JSON.parse(entitlementText({ id, serial: 7, ...(forged ? { key: makeSigner("not the release key") } : {}) }));
      await source.query(`insert into entitlement_files (serial, body, key_fingerprint, source) values (7, $1::jsonb, $2, 'installer')`, [JSON.stringify(body), keyFingerprint(ENT_KEY.line)]);
      const dir = join(tmp(), "backup");
      const b = await takeBackup(source, { dir, migration: LAST, sourceIdentity: SRC });
      const run = restoreExport({ source: dirSource(dir), db: target, log: () => {}, manifestSha256: b.manifestSha256, identity: "bbbbbbbbbbbbbbbb", pendingDir: tmp(), entitlementSigner: ENT_KEY.line });
      if (forged) {
        await expect(run).rejects.toThrow(/an entitlement file \(serial 7\) for this installation that does not verify against the release's key; nothing was loaded/);
        expect((await target.query<{ n: number }>(`select count(*)::int as n from entitlement_files`)).rows[0].n).toBe(0);
      } else {
        await run;
        expect((await target.query(`select entitlement_state('sdd') as s`)).rows[0]).toEqual({ s: "entitled" });
      }
    }
  });

  it("an export file of the target's older key is history: it loads and entitles nothing now; a key the target never held refuses", async () => {
    for (const fingerprint of [TEST_SIGNER_FINGERPRINT, "1".repeat(64)]) {
      const source = await openLocal(); await seed(source);
      const target = await openRestoreTarget();
      const id = (await target.query<{ id: string }>(`select id::text as id from installation`)).rows[0].id;
      // the target's keys: the harness key, then ENT_KEY (its current key); the source holds the same rows
      for (const db of [source, target]) await db.query(`insert into entitlement_signers (fingerprint, release) values ($1, 'test release')`, [keyFingerprint(ENT_KEY.line)]);
      const body = JSON.parse(entitlementText({ id, serial: 9 }));
      await source.query(`insert into entitlement_files (serial, body, key_fingerprint, source) values (9, $1::jsonb, $2, 'installer')`, [JSON.stringify(body), fingerprint]);
      const dir = join(tmp(), "backup");
      const b = await takeBackup(source, { dir, migration: LAST, sourceIdentity: SRC });
      const run = restoreExport({ source: dirSource(dir), db: target, log: () => {}, manifestSha256: b.manifestSha256, identity: "bbbbbbbbbbbbbbbb", pendingDir: tmp(), entitlementSigner: ENT_KEY.line });
      if (fingerprint === TEST_SIGNER_FINGERPRINT) {
        await run;
        expect((await target.query<{ n: number }>(`select count(*)::int as n from entitlement_files where serial = 9`)).rows[0].n).toBe(1);
        expect((await target.query(`select entitlement_state('sdd') as s`)).rows[0]).not.toEqual({ s: "entitled" });
      } else {
        await expect(run).rejects.toThrow(/an entitlement file \(serial 9\) of a key this release never held \(1{64}\); nothing was loaded/);
        expect((await target.query<{ n: number }>(`select count(*)::int as n from entitlement_files`)).rows[0].n).toBe(0);
      }
    }
  });

  it("a target that already holds an accepted file is not empty: the restore refuses and changes nothing", async () => {
    const target = await openLocalAt("0000");
    const r = await restoreOnto(target, async (f) => {
      if (releaseKeyFinal(f)) {
        await target.query(`insert into entitlement_files (serial, body, key_fingerprint, source) values (1, '{"installation_id": "x"}', $1, 'installer')`, ["0".repeat(64)]);
      }
    });
    expect(r.code).not.toBe(0);
    expect(r.out).toContain("the target is not empty: entitlement_files holds 1 rows");
  });
});
