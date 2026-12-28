// The installer's restore of a backup that records a GOD record head (T-GOD02-06; revision v0.26.4 reading 2; ADR-016 point 5;
// review round 1 of v0.26.4, M2, M3 and L7). On PGlite, through installer/cli.mjs restore as tests/installer/upgrade_modules.test.ts
// drives it, the release of every migration (0149 included): the backup is loaded, the restore entry appended, and the "GOD record
// receipt" step writes the receipt under the identity derived from NEXT_PUBLIC_SUPABASE_URL (the one function, installationIdentity),
// or says the entry is not yet confirmed and the final line names the pending file that --receipt confirms; a configuration whose two
// URLs name two projects is refused before anything is written.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { openLocalAt, seed, U, TEST_SIGNER_FINGERPRINT } from "../db";
import { PRIVILEGE_CATALOG } from "../../supabase/privilege-catalog";
import { MemoryStore } from "../mirror-fakes";
import { main } from "../../installer/cli.mjs";
import { takeBackup } from "../../installer/backup.mjs";
import { restore } from "../../installer/upgrade.mjs";
import { confirmPending } from "../../installer/restore-export.mjs";
import { checkGodRecord, installationIdentity, receiptPath } from "../../installer/god-anchor.mjs";
import { releaseKeyFinal } from "./_entitlement";
import { APP, RELEASE_MIGRATIONS } from "./_installed";
import { archiveOf, makeSigner, release, sshsig, type Release } from "./_release";
import { configFile, DB_PASSWORD, REF, tmp, values, world, type World, FIXTURE_DOMAIN } from "./_world";

const SIGNER = makeSigner();
const MIG = join(APP, "supabase", "migrations");
const NAMES = RELEASE_MIGRATIONS.map((m) => `${m.version}_${m.name}`);
const LAST = NAMES[NAMES.length - 1].slice(0, 4);
const SRC = "1111111111111111";
const ID = installationIdentity(`https://${REF}.supabase.co`)!;

function realRelease(version: string): Release {
  return release({ version, migrations: NAMES, edit: (x) => {
    for (const n of NAMES) x.files.set(`migrations/${n}.sql`, readFileSync(join(MIG, `${n}.sql`)));
    x.files.set("privilege-catalog.json", Buffer.from(JSON.stringify(PRIVILEGE_CATALOG) + "\n"));
    x.manifest.files = [...x.files].sort(([p], [q]) => (p < q ? -1 : 1)).map(([path, d]) => ({ path, sha256: createHash("sha256").update(d).digest("hex"), size: d.length }));
  } });
}
const recordTable = (db: PGlite) => db.exec(`create schema if not exists supabase_migrations;
  create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text)`);
/** The world, its database PGlite: the fake Supabase CLI applies the staged files' real SQL (as tests/installer/upgrade_god.test.ts). */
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
      await db.query(`insert into supabase_migrations.schema_migrations (version, name) values ($1, $2)`, [f.slice(0, 4), f.slice(5, -4)]);
      // the release's key: the harness key that the backup's key rows hold (tests/db.ts), as the release migration adds it
      if (releaseKeyFinal(f)) await db.query(`insert into entitlement_signers (fingerprint, release) values ($1, 'test')`, [TEST_SIGNER_FINGERPRINT]);
    }
    return { status: 0, stdout: "Finished supabase db push." };
  };
  w.io.signer = SIGNER.line;
  return w;
}

/** A backup of an installation of the release of every migration whose GOD record holds an entry, as the upgrade takes it. */
async function godBackup() {
  const db = await openLocalAt(LAST); await seed(db);
  await db.query(`select append_god_entry('grant', jsonb_build_object('holder_id', $1::text, 'holder_kind', 'person'))`, [U.stephen]);
  const backup = join(tmp(), "backup");
  const b = await takeBackup(db, { dir: backup, migration: LAST, sourceIdentity: SRC });
  return { backup, sha: b.manifestSha256 };
}
async function runRestore(godStore: MemoryStore | null, vals: Record<string, string> = values()) {
  const { backup, sha } = await godBackup();
  const target = await openLocalAt("0000");
  const w = onPglite(target, world());
  w.io.godStore = godStore;
  const r = realRelease("1.0.0"); const dir = tmp(), a = join(dir, "sdd.tar.gz"), bytes = archiveOf(r);
  writeFileSync(a, bytes); writeFileSync(`${a}.sig`, sshsig(bytes, SIGNER));
  const report = join(dir, "restore-report.json");
  const code = await main(["restore", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(dir, vals), "--operator", "Test Operator",
    "--backup", backup, "--manifest-sha256", sha, "--report", report], w.io);
  return { code, w, target, backup, report: existsSync(report) ? JSON.parse(readFileSync(report, "utf8")) : null };
}
const godStep = (report: { steps: Array<{ step: string; result: string; detail: string }> }) => report.steps.find((s) => s.step === "GOD record receipt");
const restoreEntry = async (db: PGlite) => (await db.query<{ seq: number; e: string }>(`select seq::int as seq, entry_sha256 as e from god_record where entry_kind = 'restore'`)).rows;

describe("the installer's restore and the GOD record's receipt (review round 1 of v0.26.4: M2, M3, L7)", () => {
  it("with the store: the receipt step writes the receipt under the identity derived from NEXT_PUBLIC_SUPABASE_URL; the check is clean", async () => {
    const store = new MemoryStore();
    const { code, report, target, w } = await runRestore(store);
    expect(code, w.output()).toBe(0);
    expect(godStep(report)).toMatchObject({ result: "ok" });
    const [entry] = await restoreEntry(target);
    expect(await store.read(receiptPath(ID, entry.seq, entry.e))).not.toBeNull();
    expect(w.output()).not.toMatch(/is not yet confirmed/);
    expect(await checkGodRecord(target, { store, identity: ID })).toMatchObject({ ok: true, anchor_source: "restore" });
  });

  it("without the store's token: the step says the entry is not yet confirmed, the final line names it and the pending file, and --receipt with that file confirms it (L7)", async () => {
    const { report, target, w, backup } = await runRestore(null);
    const [entry] = await restoreEntry(target);
    expect(godStep(report)).toMatchObject({ result: "failed", detail: expect.stringMatching(new RegExp(`restore entry ${entry.seq} is not yet confirmed`)) });
    const last = w.output().trim().split("\n").pop()!;
    expect(last).toMatch(new RegExp(`GOD record: the restore entry ${entry.seq} is not yet confirmed .*keep the pending receipt file (\\S+) and run .*--receipt`));
    // the command as the guide gives it: a target whose project reference the tool can derive (review round 2 of v0.26.4, L-2)
    expect(last).toContain(`--target "<the new project's session-pooler URL>" --receipt`);
    expect(godStep(report)!.detail).toContain(`--target "<the new project's session-pooler URL>" --receipt`);
    const pending = /keep the pending receipt file (\S+) and run/.exec(last)![1];
    expect(existsSync(pending)).toBe(true);
    const store = new MemoryStore();
    expect(await checkGodRecord(target, { store, identity: ID })).toMatchObject({ ok: false, first_bad_seq: entry.seq, reason: "restore_unconfirmed" });
    expect(await confirmPending({ store, db: target, identity: ID, pendingPath: pending, dir: backup, log: () => {} })).toEqual({ confirmed: true, missing: [] });
    expect(await checkGodRecord(target, { store, identity: ID })).toMatchObject({ ok: true });
  });

  it("a store whose writes fail: the restore stands, the step failed, the final line names the pending file (L7)", async () => {
    const store = new MemoryStore(); store.failWrites = true;
    const { report, target, w } = await runRestore(store);
    const [entry] = await restoreEntry(target);
    expect(godStep(report)).toMatchObject({ result: "failed" });
    expect(w.output().trim().split("\n").pop()).toMatch(new RegExp(`GOD record: the restore entry ${entry.seq} is not yet confirmed`));
  });

  it("two URLs naming two projects: the configuration is refused, and restore() itself refuses before anything is written (M2)", async () => {
    const other = { ...values(), SDD_DATABASE_URL: `postgresql://postgres:${DB_PASSWORD}@db.zyxwvutsrqponmlkjihg.supabase.co:5432/postgres` };
    const { code, w, target } = await runRestore(new MemoryStore(), other);
    expect(code).not.toBe(0);
    expect(w.output()).toMatch(/SDD_DATABASE_URL.*names another Supabase project/);
    expect((await target.query(`select to_regclass('public.god_record') as t`)).rows).toEqual([{ t: null }]);
    // restore() itself, the configuration's check bypassed: refused at "check target", nothing opened or applied
    const touched: string[] = [];
    for (const vals of [other, { ...values(), NEXT_PUBLIC_SUPABASE_URL: `https://sdd.${FIXTURE_DOMAIN}` }]) {
      const r = await restore({ release: { migrations: [], files: new Map(), links: [] } as never, values: vals, catalog: [] as never,
        connect: (() => { touched.push("connect"); throw new Error("no"); }) as never, runCli: (async () => { touched.push("cli"); return { status: 1, stdout: "" }; }) as never,
        runVercel: (async () => { touched.push("vercel"); return { status: 1, stdout: "" }; }) as never, fetch: (async () => { touched.push("fetch"); return new Response(""); }) as never,
        backupDir: tmp(), manifestSha256: "0".repeat(64), godStore: new MemoryStore() });
      expect(r.steps).toEqual([expect.objectContaining({ step: "check target", result: "failed" })]);
      expect(r.outcome).toBe("restore refused before anything was written");
    }
    expect(touched).toEqual([]);
  });
});
