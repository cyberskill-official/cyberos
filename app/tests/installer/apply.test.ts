// Installer apply (T-DIST01-05; ADR-009 Decision 2 "Apply"; AC-DIST-02, AC-DIST-03): the guard applies exactly the release's
// files through the pinned CLI (password only in the child's PGPASSWORD, sslmode=verify-full and the configured CA in the
// URL), refuses before the push when the dry run lists anything but the pending files in order or the database changed
// since, reads the list back equal to the release's, and writes the first owner's email. End to end on PGlite: install,
// verify and the report, from a signed release.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { cliResult, main } from "../../installer/cli.mjs";
import { ApplyError, cliTarget, listedFiles, stageMigrations } from "../../installer/apply.mjs";
import { releaseName, type Manifest } from "../../installer/preflight.mjs";
import { PRIVILEGE_CATALOG } from "../../supabase/privilege-catalog";
import { archiveOf, makeSigner, release, sshsig, type Release } from "./_release";
import { CA_FILE, DB_PASSWORD, configFile, scanReports, tmp, values, world, type World, FIXTURE_DOMAIN } from "./_world";
import { RELEASE_MIGRATIONS, installed } from "./_installed";

const SIGNER = makeSigner();

async function install(w: World, r: Release = release(), extra: string[] = []) {
  const dir = tmp();
  const archive = archiveOf(r);
  const a = join(dir, "sdd.tar.gz");
  writeFileSync(a, archive);
  writeFileSync(`${a}.sig`, sshsig(archive, SIGNER));
  w.io.signer = SIGNER.line;
  const report = join(dir, "install-report.json");
  const code = await main(["install", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(dir), "--operator", "Test Operator", "--report", report, ...extra], w.io);
  return { code, out: w.output(), report: existsSync(report) ? JSON.parse(readFileSync(report, "utf8")) : null, archive };
}

describe("apply on an empty database", () => {
  it("runs the guard's steps in order and writes the first owner's email", async () => {
    const w = world();
    const r = await install(w);
    expect(r.code).toBe(0);
    expect(r.report.steps.map((s: { step: string }) => s.step)).toEqual([
      "migration list (before)", "stage", "dry run", "migration list (before push)", "push", "migration list (after)", "first owner", "deploy"]);
    expect(r.report.steps.every((s: { result: string }) => s.result === "ok")).toBe(true);
    expect(w.state.applied.map((m) => m.version)).toEqual(["0001", "0002", "0003"]);
    expect(w.state.firstOwner).toBe(`owner@${FIXTURE_DOMAIN}`);
    expect(w.calls.vercel.map((c) => c.release)).toEqual([releaseName(release().manifest as unknown as Manifest)]);   // CYBEROS_RELEASE at an install (T-ENT01-04)
  });
  it("gives the CLI a password-free URL with verify-full and the CA, and the password only in PGPASSWORD", async () => {
    const w = world();
    w.io.env = { PATH: "/usr/bin", HOME: "/home/op", SOME_TOKEN: "unrelated-ambient-value" };
    await install(w);
    expect(w.calls.cli.map((c) => c.args.slice(0, 3).join(" "))).toEqual(["db push --dry-run", "db push --yes"]);
    for (const c of w.calls.cli) {
      const url = new URL(c.args[c.args.indexOf("--db-url") + 1]);
      expect(url.password === "").toBe(true);
      expect(url.searchParams.get("sslmode")).toBe("verify-full");
      expect(url.searchParams.get("sslrootcert")).toBe(CA_FILE);
      expect(c.env.PGPASSWORD === DB_PASSWORD).toBe(true);
      expect(c.env.PGSSLMODE).toBe("verify-full");
      // the child environment is built from the installer's own (io.env), keeping only PATH, HOME, TMPDIR and the locale
      expect(Object.keys(c.env).filter((k) => !k.startsWith("PG")).sort()).toEqual(["HOME", "PATH"]);
      expect([c.env.PATH, c.env.HOME]).toEqual(["/usr/bin", "/home/op"]);
      expect(c.staged).toEqual(["0001_init.sql", "0002_members.sql", "0003_first_owner.sql"]);
    }
  });
});

describe("the guard refuses", () => {
  it("a dry run that lists another file: nothing is pushed", async () => {
    const w = world({ cli: { dryRunExtra: " • 0099_unexpected.sql" } });
    const r = await install(w);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/FAIL dry run: dry run: it lists 4 files, not exactly the 3 pending files in order/);
    expect(w.calls.cli.map((c) => c.args[2])).toEqual(["--dry-run"]);
    expect(r.report.outcome).toBe("apply failed before the database was changed");
    expect(w.state.applied).toEqual([]);
    expect(w.state.firstOwner).toBeNull();
  });
  it("a CLI that fails the dry run", async () => {
    const r = await install(world({ cli: { dryRunStatus: 1 } }));
    expect(r.code).toBe(1);
    expect(r.report.outcome).toBe("apply failed before the database was changed");
  });
  it("a push that fails: the report says the database was changed", async () => {
    const w = world({ cli: { pushStatus: 1 } });
    const r = await install(w);
    expect(r.code).toBe(1);
    expect(r.report.outcome).toBe("apply failed after the push started; the database may have been changed");
    expect(r.report.steps.at(-1)).toMatchObject({ step: "push", result: "failed" });
    expect(w.state.firstOwner).toBeNull();
  });
  it("a push after which the list is not the release's", async () => {
    const w = world({ cli: { pushApplies: 1 } });
    const r = await install(w);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/FAIL migration list \(after\): migration list \(after\): 1 applied, not the release's 3/);
  });
  it("a report path that already exists, before any connection", async () => {
    const w = world();
    const dir = tmp();
    const archive = archiveOf(release());
    const a = join(dir, "sdd.tar.gz");
    writeFileSync(a, archive);
    writeFileSync(`${a}.sig`, sshsig(archive, SIGNER));
    writeFileSync(join(dir, "install-report.json"), "earlier\n");
    w.io.signer = SIGNER.line;
    const code = await main(["install", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(dir), "--operator", "Op", "--report", join(dir, "install-report.json")], w.io);
    expect(code).toBe(1);
    expect(w.output()).toMatch(/already exists; a report is never overwritten/);
    expect(w.calls.connect).toBe(0);
    expect(readFileSync(join(dir, "install-report.json"), "utf8")).toBe("earlier\n");
  });
  it("an install without an operator, or an upgrade given one (usage)", async () => {
    const w = world();
    expect(await main(["install", "--archive", "a", "--signature", "s"], w.io)).toBe(2);
    expect(await main(["install", "--archive", "a", "--signature", "s", "--operator", " "], w.io)).toBe(2);
    expect(await main(["upgrade", "--archive", "a", "--signature", "s", "--operator", "Op"], w.io)).toBe(2);
  });
  it("a staged file whose bytes differ from release.json", () => {
    const r = release();
    r.manifest.files = (r.manifest.files as { path: string; sha256: string; size: number }[]).map((f) => (f.path === "migrations/0002_members.sql" ? { ...f, sha256: "0".repeat(64) } : f));
    const migrations = [{ version: "0001", name: "init" }, { version: "0002", name: "members" }];
    expect(() => stageMigrations(r.files, r.manifest as never, migrations, tmp())).toThrow(ApplyError);
    expect(() => stageMigrations(r.files, r.manifest as never, migrations, tmp())).toThrow(/0002_members\.sql on disk differs from release\.json/);
  });
});

describe("the guard also refuses", () => {
  it("a database that changed between the dry run and the push: nothing is pushed", async () => {
    const w = world({ cli: { duringDryRun: (s) => { s.applied.push({ version: "0001", name: "init" }); } } });
    const r = await install(w);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/FAIL migration list \(before push\): .*the database changed since the dry run/);
    expect(w.calls.cli.map((c) => c.args[2])).toEqual(["--dry-run"]);
    expect(r.report.outcome).toBe("apply failed before the database was changed");
  });
  it("a report directory that does not exist, before any connection", async () => {
    const dir = tmp();
    const archive = archiveOf(release());
    const a = join(dir, "sdd.tar.gz");
    writeFileSync(a, archive);
    writeFileSync(`${a}.sig`, sshsig(archive, SIGNER));
    const w2 = world();
    w2.io.signer = SIGNER.line;
    const code = await main(["install", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(dir), "--operator", "Op", "--report", join(dir, "missing", "r.json")], w2.io);
    expect(code).toBe(1);
    expect(w2.output()).toMatch(/does not exist or cannot be written/);
    expect(w2.calls.connect).toBe(0);
  });
  it("a push whose CLI never started: the report says the database was not changed", async () => {
    const r = await install(world({ cli: { pushError: "ENOENT" } }));
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/FAIL push: push: the CLI did not run \(ENOENT\)/);
    expect(r.report.outcome).toBe("apply failed before the database was changed");
  });
  it("a push stopped at its time limit (SIGTERM with ETIMEDOUT): the database may have been changed", async () => {
    const r = await install(world({ cli: { pushError: "ETIMEDOUT" } }));
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/FAIL push: push: the CLI was stopped at its time limit/);
    expect(r.report.outcome).toBe("apply failed after the push started; the database may have been changed");
  });
  it("a stage that fails: its directory is removed all the same", async () => {
    const w = world();
    let seen = "";
    const { applyRelease } = await import("../../installer/apply.mjs");
    const rel = release();
    const migrations = (["0001_init", "0002_members", "0003_first_owner"]).map((m) => ({ version: m.slice(0, 4), name: m.slice(5) }));
    await expect(applyRelease({ release: { manifest: rel.manifest as never, files: rel.files, migrations }, values: values(), connect: w.io.connect!, runCli: w.io.runCli!,
      stage: (_f, _m, _l, dir) => { seen = dir!; writeFileSync(join(dir!, "partial.sql"), "-- partial\n"); throw new ApplyError("stage", "seeded failure", false); } })).rejects.toThrow(/seeded failure/);
    expect(seen).not.toBe("");
    expect(existsSync(seen)).toBe(false);
  });
  it("pins the CLI to the staged directory with --workdir, and removes that directory afterwards", async () => {
    const w = world();
    await install(w);
    for (const c of w.calls.cli) expect(c.args[c.args.indexOf("--workdir") + 1]).toBe(c.cwd);
    expect(existsSync(w.calls.cli[0].cwd)).toBe(false);
  });
});

describe("the CLI runner reads Node's spawn result (real spawnSync)", () => {
  it("a command that does not exist: never started", () => {
    const r = cliResult(spawnSync("sdd-no-such-command-installer-test", [], { encoding: "utf8" }));
    expect([r.status, r.error]).toEqual([null, "ENOENT"]);
  });
  it("a command stopped at its time limit: SIGTERM with ETIMEDOUT, so it counts as started", () => {
    const r = cliResult(spawnSync(process.execPath, ["-e", "setTimeout(() => {}, 5000)"], { encoding: "utf8", timeout: 200 }));
    expect([r.status, r.signal, r.error]).toEqual([null, "SIGTERM", "ETIMEDOUT"]);
  });
  it("a command that exits non-zero: its status, no error", () => {
    const r = cliResult(spawnSync(process.execPath, ["-e", "process.exit(3)"], { encoding: "utf8" }));
    expect([r.status, r.signal, r.error]).toEqual([3, null, null]);
  });
});

describe("helpers", () => {
  it("cliTarget keeps the host, user and other parameters, drops the password and any TLS parameter", () => {
    const t = cliTarget("postgresql://postgres.abcdefghijklmnopqrst:p%40ss-word@aws-0-eu-west-1.pooler.supabase.com:5432/postgres?sslmode=verify-full&application_name=sdd", CA_FILE, { PATH: "/bin", PGHOST: "x" });
    const u = new URL(t.url);
    expect([u.username, u.password === "", u.hostname, u.port, u.pathname]).toEqual(["postgres.abcdefghijklmnopqrst", true, "aws-0-eu-west-1.pooler.supabase.com", "5432", "/postgres"]);
    expect(u.searchParams.get("application_name")).toBe("sdd");
    const { PGPASSWORD: password, ...env } = t.env;
    expect(password === "p@ss-word").toBe(true);
    expect(env).toEqual({ PATH: "/bin", PGSSLMODE: "verify-full", PGSSLROOTCERT: CA_FILE });
    expect(JSON.stringify(t.secrets) === JSON.stringify(["p@ss-word", "p%40ss-word"])).toBe(true);
  });
  it("listedFiles reads every .sql name of the dry run in order, a timestamp-named file included", () => {
    expect(listedFiles("Would push these migrations:\n • 0083_a.sql\n • 0084_b_c.sql\nFinished.")).toEqual(["0083_a.sql", "0084_b_c.sql"]);
    expect(listedFiles(" • 20261029000000_other.sql\n • 0083_a.sql")).toEqual(["20261029000000_other.sql", "0083_a.sql"]);
    expect(listedFiles("Remote database is up to date.")).toEqual([]);
  });
});


describe("end to end on PGlite: install, verify and report", () => {
  it("installs a signed release with the repository's migrations and catalog; the report lists what AC-DIST-02 asks", async () => {
    // the migrated schema stands in for what the CLI applies; the CLI's list starts empty and no first owner is set
    const db = await installed({ record: false, owner: null });
    // a new project has no installation id: the harness's own goes, by the tables' owner with the triggers off (the tables are append-only)
    await db.exec(`begin; set local session_replication_role = replica; delete from entitlement_files; delete from installation; commit`);
    const w = world();
    w.io.connect = () => ({ connect: async () => {}, query: (sql: string, params?: unknown[]) => db.query(sql, params) as never, end: async () => {} });
    w.io.runCli = async (args, { cwd }) => {
      const staged = readdirSync(join(cwd, "supabase", "migrations")).sort();
      const applied = (await db.query<{ v: string }>(`select version || '_' || name || '.sql' as v from supabase_migrations.schema_migrations`)).rows.map((x) => x.v);
      const pending = staged.filter((f) => !applied.includes(f));
      if (args.includes("--dry-run")) return { status: 0, stdout: pending.map((f) => ` • ${f}`).join("\n") };
      for (const f of pending) await db.query(`insert into supabase_migrations.schema_migrations (version, name) values ($1, $2)`, [f.slice(0, 4), f.slice(5, -4)]);
      return { status: 0, stdout: "Finished supabase db push." };
    };
    const catalog = Buffer.from(JSON.stringify(PRIVILEGE_CATALOG) + "\n");
    const r = release({ migrations: RELEASE_MIGRATIONS.map((m) => `${m.version}_${m.name}`), edit: (x) => {
      x.files.set("privilege-catalog.json", catalog);
      x.manifest.files = [...x.files].sort(([p], [q]) => (p < q ? -1 : 1)).map(([path, d]) => ({ path, sha256: createHash("sha256").update(d).digest("hex"), size: d.length }));
    } });
    const out = await install(w, r);
    expect(out.out).toMatch(/installed: database verified and application deployed \(sdd 1\.0\.0-candidate\.1\)/);
    expect(out.code).toBe(0);
    const rep = out.report;
    expect(rep.format).toBe("cyberos/sdd-install-report/v1");
    expect(rep.release).toMatchObject({ version: "1.0.0", archive_sha256: createHash("sha256").update(out.archive).digest("hex") });
    expect(rep.schema_version).toBe(RELEASE_MIGRATIONS.at(-1)!.version);
    expect(rep.configuration_digest).toMatch(/^[0-9a-f]{64}$/);
    expect(rep.operator).toBe("Test Operator");
    expect(rep.files.length).toBe(r.files.size);
    expect(rep.checks.map((c: { name: string; ok: boolean }) => [c.name, c.ok])).toEqual([
      ["migrations", true], ["row-level security", true], ["privilege catalog", true], ["anon executes nothing beyond the catalog", true], ["private schema", true], ["first owner", true], ["sign-in", true]]);
    // the installation id is made at the install, and the report shows it (REQ-ENT-02; the audit of SDD-ENT-01, EN-3)
    const ids = (await db.query<{ id: string }>(`select id::text as id from installation`)).rows;
    expect(ids).toHaveLength(1);
    expect(rep.steps.find((s: { step: string }) => s.step === "installation id")).toMatchObject({ result: "ok", detail: expect.stringContaining(ids[0].id) });
    expect((await db.query<{ e: string }>(`select first_owner_email as e from installation_settings`)).rows[0].e).toBe(values().FIRST_OWNER_EMAIL);
  });
});

// Keep this block last: vitest runs a file's tests in order, and the scan must see every report written above,
// the end-to-end "installed" report included.
describe("plan §6 DIST-02", () => {
  it("every report this file wrote passes the gitleaks rules and the configured-value scan", () => {
    const s = scanReports();
    expect(s.paths.some((p) => JSON.parse(readFileSync(p, "utf8")).outcome === "installed")).toBe(true);
    expect(s.findings).toEqual([]);
  });
});
