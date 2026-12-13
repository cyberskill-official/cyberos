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
import { openLocalAt, seed, TEST_INSTALLATION, U } from "../db";
import { PRIVILEGE_CATALOG } from "../../supabase/privilege-catalog";
import { MemoryStore } from "../mirror-fakes";
import { main } from "../../installer/cli.mjs";
import { takeBackup } from "../../installer/backup.mjs";
import { keyFingerprint } from "../../installer/entitlement.mjs";
import { APP, RELEASE_MIGRATIONS } from "./_installed";
import { ENT_KEY, entitlementFile } from "./_entitlement";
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
      await db.query(`insert into supabase_migrations.schema_migrations (version, name) values ($1, $2)`, [f.slice(0, 4), f.slice(5, -4)]);
    }
    return { status: 0, stdout: "Finished supabase db push." };
  };
  w.io.signer = SIGNER.line;
  return w;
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
    const w = onPglite(target, world());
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
});
