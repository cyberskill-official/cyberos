// Installer apply (T-DIST01-05; ADR-009 Decision 2 "Apply"; REQ-DIST-05): the migration guard of OPS-PILOT-0083-0085,
// generalized from three reviewed files to a release. Exactly the release's files (bytes from the verified archive, written
// to a private directory and checked again by SHA-256); the database's applied migrations a prefix of the release's; a dry
// run that lists exactly the pending files in order; the applied list read again, unchanged, right before the push; the
// push in order through the pinned Supabase CLI with sslmode=verify-full and the configured CA, the password only in the
// child's PGPASSWORD; the list read back equal to the release's. Then the first owner's email is written to the settings
// table of T-DIST01-02 (set_first_owner_email). Each step is recorded {step, result, detail, at} for the report.
import { createHash } from "node:crypto";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { compareMigrations } from "./preflight.mjs";

export class ApplyError extends Error {
  constructor(step, message, written) { super(`${step}: ${message}`); this.name = "ApplyError"; this.step = step; this.written = written; }
}

/**
 * The database's applied migrations ({version, name}, in order); none when the migration table does not exist yet. The
 * table's presence is read first, so a missing table never aborts the caller's transaction (verify's read-only one).
 */
export async function readAppliedMigrations(client) {
  const present = (await client.query("select to_regclass('supabase_migrations.schema_migrations') is not null as present")).rows[0]?.present;
  if (present === false) return [];
  const r = await client.query("select version, coalesce(name, '') as name from supabase_migrations.schema_migrations order by version");
  return r.rows.map((x) => ({ version: String(x.version), name: String(x.name) }));
}

const fileName = (m) => `${m.version}_${m.name}.sql`;

/**
 * Check that <dir>/supabase/migrations holds exactly the release's migration files, each with release.json's SHA-256.
 * Run after staging and again right before the push.
 */
export function checkStaged(dir, manifest, migrations, step = "stage") {
  const to = join(dir, "supabase", "migrations");
  const listed = new Map(manifest.files.map((f) => [f.path, f.sha256]));
  const want = migrations.map(fileName);
  const have = readdirSync(to).sort();
  if (have.length !== want.length || have.some((f, i) => f !== want[i])) throw new ApplyError(step, "the staged directory holds other files than the release's migrations", false);
  for (const name of want)
    if (createHash("sha256").update(readFileSync(join(to, name))).digest("hex") !== listed.get(`migrations/${name}`))
      throw new ApplyError(step, `migrations/${name} on disk differs from release.json`, false);
}

/**
 * Write the release's migrations to <dir>/supabase/migrations (dir private to the operator), then read each back and
 * compare its SHA-256 with release.json's. Returns dir.
 */
export function stageMigrations(files, manifest, migrations, dir = mkdtempSync(join(tmpdir(), "sdd-install-"))) {
  const to = join(dir, "supabase", "migrations");
  mkdirSync(to, { recursive: true });
  chmodSync(dir, 0o700);
  for (const m of migrations) {
    const path = `migrations/${fileName(m)}`;
    const bytes = files.get(path);
    if (!bytes) throw new ApplyError("stage", `${path} is not in the release`, false);
    writeFileSync(join(to, fileName(m)), bytes, { mode: 0o600 });
  }
  checkStaged(dir, manifest, migrations);
  return dir;
}

/**
 * The CLI's target: a password-free URL with sslmode=verify-full and the CA, and a child environment holding only what
 * the CLI needs plus the password in PGPASSWORD. Returns {url, env, secrets} (secrets: the password, raw and encoded).
 */
export function cliTarget(dbUrl, caFile, ambient = process.env) {
  const u = new URL(dbUrl);
  const password = decodeURIComponent(u.password);
  const encoded = u.password;
  u.password = "";
  for (const p of ["sslmode", "sslrootcert", "ssl", "sslcert", "sslkey", "password"]) u.searchParams.delete(p);
  u.searchParams.set("sslmode", "verify-full");
  u.searchParams.set("sslrootcert", resolve(caFile));
  const env = Object.fromEntries(["PATH", "HOME", "TMPDIR", "LANG", "LC_ALL"].filter((k) => ambient[k] !== undefined).map((k) => [k, ambient[k]]));
  Object.assign(env, { PGPASSWORD: password, PGSSLMODE: "verify-full", PGSSLROOTCERT: resolve(caFile) });
  return { url: u.toString(), env, secrets: [password, encoded].filter((s) => s.length >= 4) };
}

/** Every .sql file name a `db push --dry-run` output lists, in order (any name, so a file of another form also counts). */
export const listedFiles = (output) => String(output).match(/[A-Za-z0-9][A-Za-z0-9_.-]*\.sql\b/g) ?? [];

/**
 * Apply the release to the configured database and write the first owner's email. `connect(url, {ca})` opens a pg client
 * (pg-connect), `runCli(args, {cwd, env})` runs the pinned Supabase CLI → {status, stdout, signal}, `log(line)` prints (the
 * caller filters secrets), `ambient` is the installer's environment (the CLI's child environment takes PATH, HOME, TMPDIR
 * and the locale from it). Returns the steps; throws ApplyError (its `written` is true once the push has started: from
 * then on the database may have been changed).
 */
export async function applyRelease({ release, values, connect, runCli, log = () => {}, stage = stageMigrations, ambient = process.env, firstOwner = true }) {
  const steps = [];
  const at = () => new Date().toISOString();
  const ca = readFileSync(values.SDD_DATABASE_CA_FILE, "utf8");
  let written = false;
  const step = async (name, fn) => {
    try { const detail = await fn(); steps.push({ step: name, result: "ok", detail, at: at() }); return detail; }
    catch (e) {
      // only fixed tokens leave a database error: its code, and an ERR_ token our migrations raise (never the message)
      const token = /^(ERR_[A-Z_]{1,40})\b/.exec(String(e?.message ?? ""))?.[1];
      const code = typeof e?.code === "string" && /^[A-Z0-9_]{1,40}$/.test(e.code) ? e.code : null;
      const err = e instanceof ApplyError ? e : new ApplyError(name, [token, code].filter(Boolean).length ? `failed (${[token, code].filter(Boolean).join(", ")})` : "failed", written);
      err.written = written;
      steps.push({ step: name, result: "failed", detail: err.message, at: at() });
      err.steps = steps;
      throw err;
    }
  };
  const withClient = async (fn) => {
    const c = await connect(values.SDD_DATABASE_URL, { ca });
    try { await c.connect(); return await fn(c); } finally { await c.end?.().catch(() => {}); }
  };
  const migrations = release.migrations;
  const target = cliTarget(values.SDD_DATABASE_URL, values.SDD_DATABASE_CA_FILE, ambient);
  // Only these errors mean the CLI never started; anything else (a time limit: ETIMEDOUT with SIGTERM; the output bound:
  // ENOBUFS; an unknown error) counts as started, so the database may have been changed.
  const NEVER_STARTED = new Set(["ENOENT", "EACCES", "ENOTDIR", "EPERM", "E2BIG"]);
  const started = (r) => !NEVER_STARTED.has(r.error);
  const exited = (r) => (!started(r) ? `the CLI did not run (${r.error})`
    : r.error === "ETIMEDOUT" ? "the CLI was stopped at its time limit"
    : r.error === "ENOBUFS" ? "the CLI was stopped (its output passed the bound)"
    : r.signal ? `the CLI was stopped (${r.signal})`
    : r.error ? `the CLI failed (${String(r.error).replace(/[^A-Z0-9_]/gi, "")})` : `the CLI exited ${r.status}`);

  let before = [], pending = [];
  await step("migration list (before)", async () => {
    before = await withClient(readAppliedMigrations);
    try { pending = compareMigrations(migrations, before); } catch (e) { throw new ApplyError("migration list (before)", e.message, false); }
    return `${before.length} applied; ${pending.length} pending`;
  });
  let dir;
  try {
    if (pending.length) await pushPending();
  } finally {
    // cleanup never decides the outcome: a directory that cannot be removed must not hide a push that happened
    if (dir) try { rmSync(dir, { recursive: true, force: true }); } catch { /* left behind: its files are the release's own */ }
  }

  async function pushPending() {
    // dir is set before staging writes anything, so a failed stage is removed by the finally above as well; a directory
    // that cannot be made fails the step (and the report says so) like any other staging failure
    await step("stage", () => {
      dir = mkdtempSync(join(tmpdir(), "sdd-install-"));
      stage(release.files, release.manifest, migrations, dir);
      return `${migrations.length} release files written and checked by SHA-256`;
    });
    // --workdir pins the CLI to the staged directory: without it the CLI walks up to the nearest supabase/config.toml and
    // would read another project's migrations when the temporary directory lies inside one
    const cli = async (args) => {
      const r = await runCli([...args, "--workdir", dir, "--db-url", target.url], { cwd: dir, env: target.env });
      for (const line of String(r.stdout ?? "").split("\n")) if (line.trim()) log(`  supabase: ${line}`);
      return r;
    };
    await step("dry run", async () => {
      const r = await cli(["db", "push", "--dry-run", "--skip-vault"]);
      if (r.status !== 0) throw new ApplyError("dry run", exited(r), false);
      const names = listedFiles(r.stdout), want = pending.map(fileName);
      if (names.length !== want.length || names.some((n, i) => n !== want[i]))
        throw new ApplyError("dry run", `it lists ${names.length} files, not exactly the ${want.length} pending files in order`, false);
      return `${want.length} pending files listed in order (${pending[0].version} to ${pending[pending.length - 1].version})`;
    });
    await step("migration list (before push)", async () => {
      const again = await withClient(readAppliedMigrations);
      if (again.length !== before.length || again.some((a, i) => a.version !== before[i].version || a.name !== before[i].name))
        throw new ApplyError("migration list (before push)", "the database changed since the dry run", false);
      return `${again.length} applied, unchanged`;
    });
    await step("push", async () => {
      checkStaged(dir, release.manifest, migrations, "push");   // the bytes once more, right before they are applied
      written = true;
      const r = await cli(["db", "push", "--yes", "--skip-vault"]);
      if (r.status !== 0) {
        if (!started(r)) written = false;   // the CLI never ran: nothing reached the database
        throw new ApplyError("push", exited(r), written);
      }
      return `${pending.length} migrations applied`;
    });
  }
  await step("migration list (after)", async () => {
    const after = await withClient(readAppliedMigrations);
    const same = after.length === migrations.length && after.every((a, i) => a.version === migrations[i].version && a.name === migrations[i].name);
    if (!same) throw new ApplyError("migration list (after)", `${after.length} applied, not the release's ${migrations.length}`, written);
    return `${after.length} applied, latest ${after[after.length - 1].version}, equal to the release`;
  });
  // install writes the first owner's email; an upgrade (under the recovery flag, which the setter honours) and a restore
  // (whose backup carries the settings row) do not
  if (firstOwner) await step("first owner", () => withClient(async (c) => {
    written = true;
    const r = (await c.query("select public.set_first_owner_email($1) as r", [values.FIRST_OWNER_EMAIL])).rows[0]?.r;
    if (!r || (r.status !== "set" && r.status !== "unchanged") || r.first_owner_email !== values.FIRST_OWNER_EMAIL.toLowerCase())
      throw new ApplyError("first owner", "the settings table did not take FIRST_OWNER_EMAIL", true);
    return `first owner email ${r.status}`;
  }));
  return steps;
}
