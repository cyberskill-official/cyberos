#!/usr/bin/env node
// The installer (T-DIST01-04, T-DIST01-05; ADR-009 Decision 2; REQ-DIST-05, REQ-DIST-06; AC-DIST-02, -03, -05):
//   node installer/cli.mjs install --archive sdd-X.Y.Z.tar.gz --signature sdd-X.Y.Z.tar.gz.sig --operator NAME
//                                  [--config FILE] [--report FILE]
//   node installer/cli.mjs upgrade --archive ... --signature ... [--config FILE]
// Order: (1) preflight, with no connection opened: ambient variables, tool versions, the release's signature against the
// signer pinned in installer/signer.pub, every checksum of release.json, the shipped privilege catalog, and (install) a
// report path that does not exist yet; (2) configuration, from FILE, the environment or the terminal, every value checked
// offline; (3) the values checked against the world (HTTPS origins, keys, a verified TLS connection to the database);
// (4) the version comparison: the database's applied migrations must be a prefix of the release's.
// install, on a database with no migrations, then (5) applies the release and writes the first owner's email
// (installer/apply.mjs), (6) verifies the installation (installer/verify.mjs) and (7) writes the report, secret-scanned
// first (installer/report.mjs; default ./install-report.json, never overwritten). upgrade stops after (4): its order
// (recovery flag, backup, deploy) is T-DIST01-06.
// Exit codes: 0 installed and verified, 1 refused or failed (the report says what ran), 2 usage, 3 upgrade checks passed
// and nothing applied. No secret is printed: every line of output passes a filter that replaces the configured secrets.
import { createHash } from "node:crypto";
import { accessSync, constants as fsConstants, existsSync, readFileSync } from "node:fs";
import { dirname, resolve as resolvePath } from "node:path";
import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";
import { ApplyError, applyRelease, readAppliedMigrations } from "./apply.mjs";
import { ConfigError, FIELDS, loadConfig, readConfigFile, secretValues, verifyConfig } from "./config.mjs";
import { DeployError, deployBuild } from "./deploy.mjs";
import { PreflightError, compareMigrations, preflight } from "./preflight.mjs";
import { ReportError, buildReport, writeReport } from "./report.mjs";
import { SignatureError, pinnedSigner } from "./signature.mjs";
import { parseCatalog, readOnly, verifyDatabase, verifySignIn } from "./verify.mjs";

export { readAppliedMigrations };

const USAGE = "usage: cli.mjs install --archive FILE --signature FILE --operator NAME [--config FILE] [--report FILE]\n" +
              "       cli.mjs upgrade --archive FILE --signature FILE [--config FILE]";

// The one way the installer opens a database connection: installer/pg-connect.mjs (verify-full against the given CA),
// which imports `pg` as installer/package.json pins it. Loading it opens no connection.
const loadPgConnect = () => import("./pg-connect.mjs");
async function defaultConnect(url, opts) {
  const { connectClient } = await loadPgConnect();
  return connectClient(url, opts);
}

const runTool = (cmd, args) => {
  const r = spawnSync(cmd, args, { encoding: "utf8", timeout: 30000 });
  return { status: r.status, stdout: r.stdout ?? "" };
};
/**
 * A spawnSync result as apply reads it: {status, signal, error, stdout}. `error` is Node's code: ENOENT or EACCES when
 * the command never started, ETIMEDOUT (with signal SIGTERM) at the time limit, ENOBUFS past the output bound.
 */
export const cliResult = (r) => ({ status: r.status, signal: r.signal ?? null, error: r.error?.code ?? (r.error ? "error" : null), stdout: `${r.stdout ?? ""}${r.stderr ?? ""}` });
// The pinned Supabase CLI (its version checked in preflight), output and errors together; thirty minutes and 64 MiB of
// output at most.
const runSupabase = (args, { cwd, env }) =>
  cliResult(spawnSync("supabase", args, { cwd, env, encoding: "utf8", timeout: 1800000, maxBuffer: 64 * 1024 * 1024 }));
// The pinned Vercel CLI (deploy), the same bounds.
const runVercelCli = (args, { cwd, env }) =>
  cliResult(spawnSync("vercel", args, { cwd, env, encoding: "utf8", timeout: 1800000, maxBuffer: 64 * 1024 * 1024 }));

function terminalAsk() {
  return async (field) => {
    const rl = createInterface({ input: process.stdin, output: process.stderr, terminal: true });
    let muted = false;
    rl._writeToOutput = (s) => { if (!muted) process.stderr.write(s); };
    try {
      const answer = rl.question(`${field.name} (${field.expect}): `);
      muted = Boolean(field.secret);
      return await answer;
    } finally {
      if (muted) process.stderr.write("\n");
      rl.close();
    }
  };
}

const OPTIONS = { "--archive": "archive", "--signature": "signature", "--config": "config", "--operator": "operator", "--report": "report" };
function parseArgs(argv) {
  const [mode, ...rest] = argv;
  if (mode !== "install" && mode !== "upgrade") return null;
  const opts = { mode };
  for (let i = 0; i < rest.length; i += 2) {
    const key = OPTIONS[rest[i]];
    if (!key || rest[i + 1] === undefined || key in opts) return null;
    opts[key] = rest[i + 1];
  }
  if (!opts.archive || !opts.signature) return null;
  if (mode === "upgrade" && (opts.operator || opts.report)) return null;
  // the operator is named in the report: one line, a name or an address, never empty
  // eslint-disable-next-line no-control-regex -- a control character is what this check refuses
  if (mode === "install" && (!opts.operator?.trim() || opts.operator.length > 200 || /[\u0000-\u001f\u007f]/.test(opts.operator))) return null;
  return opts;
}

/**
 * Run the installer; returns the exit code. `io` replaces the world for tests: env, stdout, stderr (each {write}), run
 * (a tool runner), runCli (the Supabase CLI runner), fetch, connect, ask (or null for no terminal), signer (in place of
 * installer/signer.pub), nodeVersion.
 */
export async function main(argv, io = {}) {
  const env = io.env ?? process.env;
  const secrets = [];
  const filter = (s) => secrets.filter((x) => x.length >= 4).reduce((t, x) => t.split(x).join("[secret]"), String(s));
  const out = (s) => (io.stdout ?? process.stdout).write(`${filter(s)}\n`);
  const err = (s) => (io.stderr ?? process.stderr).write(`${filter(s)}\n`);
  const opts = parseArgs(argv);
  if (!opts) { err(USAGE); return 2; }
  const reportPath = opts.mode === "install" ? opts.report ?? "install-report.json" : null;
  try {
    // (1) preflight: no connection. First the installer's own dependency (`pg`, installer/package.json): its absence is
    // named before anything else runs
    try { await (io.loadPgConnect ?? loadPgConnect)(); }
    catch { throw new PreflightError("the installer's dependencies are not installed; run `npm ci --omit=dev --ignore-scripts` in the installer directory first"); }
    let archive, signature;
    try { archive = readFileSync(opts.archive); signature = readFileSync(opts.signature); }
    catch { throw new PreflightError("the archive or signature file cannot be read"); }
    const signer = io.signer ?? pinnedSigner();
    const release = preflight({ archive, signature, signer, env, run: io.run ?? runTool, nodeVersion: io.nodeVersion });
    let catalog;
    try { catalog = parseCatalog(release.files.get("privilege-catalog.json") ?? Buffer.alloc(0)); } catch (e) { throw new PreflightError(e.message); }
    if (reportPath && existsSync(reportPath)) throw new PreflightError(`${reportPath} already exists; a report is never overwritten (name another with --report)`);
    if (reportPath) {   // the report's directory must take the file before anything is applied, or the record of it is lost
      try { accessSync(dirname(resolvePath(reportPath)), fsConstants.W_OK); }
      catch { throw new PreflightError(`the directory of ${reportPath} does not exist or cannot be written`); }
    }
    const kind = release.manifest.candidate ? "release candidate" : "release";
    out(`preflight: sdd ${release.manifest.version} ${kind} verified (schema ${release.manifest.schema_version}, ${release.files.size} files)`);
    // (2) configuration
    const file = opts.config ? readConfigFile(opts.config) : {};
    secrets.push(...Object.values(file).filter(Boolean));
    const ask = io.ask === undefined ? (process.stdin.isTTY ? terminalAsk() : undefined) : io.ask ?? undefined;
    const values = await loadConfig({ file, env, ask });
    secrets.push(...secretValues(values));
    // (3) the values against the world
    const fetchFn = io.fetch ?? globalThis.fetch;
    const connect = io.connect ?? defaultConnect;
    await verifyConfig(values, { fetch: fetchFn, connect });
    out("configuration: every value set and verified");
    // (4) the version comparison
    const ca = readFileSync(values.SDD_DATABASE_CA_FILE, "utf8");
    const withClient = async (fn) => {
      const c = await connect(values.SDD_DATABASE_URL, { ca });
      try { await c.connect(); return await fn(c); } finally { await c.end?.().catch(() => {}); }
    };
    const applied = await withClient(readAppliedMigrations);
    const pending = compareMigrations(release.migrations, applied);
    if (opts.mode === "install" && applied.length) throw new PreflightError(`the database already holds ${applied.length} migrations; use upgrade`);
    if (opts.mode === "upgrade" && !applied.length) throw new PreflightError("the database holds no migrations; use install");
    const at = applied.length ? applied[applied.length - 1].version : "none";
    if (!pending.length) out(`database: at ${at}, the same migrations as this release; none pending`);
    else out(`database: at ${at}; ${pending.length} migrations of this release pending (${pending[0].version} to ${pending[pending.length - 1].version})`);
    if (opts.mode === "upgrade") {
      out("stopped: the upgrade order (recovery flag, backup, apply, deploy) is not in this installer yet (T-DIST01-06); nothing was written");
      return 3;
    }

    // (5) apply, (6) verify, (7) report
    const startedAt = new Date().toISOString();
    let steps = [], checks = [], outcome;
    try {
      steps = await applyRelease({ release, values, connect, runCli: io.runCli ?? runSupabase, log: out, ambient: env });
      try { checks = await withClient((c) => readOnly(c, (db) => verifyDatabase(db, { migrations: release.migrations, catalog, firstOwnerEmail: values.FIRST_OWNER_EMAIL }))); }
      catch (e) {
        const code = typeof e?.code === "string" && /^[A-Z0-9_]{1,40}$/.test(e.code) ? ` (${e.code})` : "";
        checks = [{ name: "database", ok: false, detail: `the database checks did not complete${code}` }];
      }
      checks.push(await verifySignIn(values, fetchFn));
      outcome = checks.every((c) => c.ok) ? "installed" : "verify failed";
      if (outcome === "installed") {   // (5b) the application build, only onto a verified database
        try {
          const d = await deployBuild({ files: release.files, links: release.links, values, runVercel: io.runVercel ?? runVercelCli, ambient: env, log: out });
          steps.push({ step: "deploy", result: "ok", detail: `deployed to production (${d.url})`, at: new Date().toISOString() });
        } catch (e) {
          if (!(e instanceof DeployError)) throw e;
          steps.push({ step: "deploy", result: "failed", detail: e.message, at: new Date().toISOString() });
          outcome = "deploy failed; the database is installed, the application is not deployed";
        }
      }
    } catch (e) {
      if (!(e instanceof ApplyError)) throw e;
      steps = e.steps ?? steps;
      outcome = e.written ? "apply failed after the push started; the database may have been changed" : "apply failed before the database was changed";
    }
    for (const s of steps) out(`  ${s.result === "ok" ? "ok  " : "FAIL"} ${s.step}: ${s.detail}`);
    for (const c of checks) out(`  ${c.ok ? "ok  " : "FAIL"} verify ${c.name}: ${c.detail}`);
    const schema = await withClient(readAppliedMigrations).then((l) => (l.length ? l[l.length - 1].version : "none")).catch(() => "unknown");
    const report = buildReport({ mode: "install", outcome, operator: opts.operator.trim(), startedAt, finishedAt: new Date().toISOString(),
      manifest: release.manifest, archiveSha256: createHash("sha256").update(archive).digest("hex"), schemaVersion: schema, values, steps, checks });
    const named = Object.fromEntries(FIELDS.filter((f) => f.secret).map((f) => [f.name, values[f.name]]));
    secretValues(values).forEach((v, i) => { named[`secret ${i + 1}`] = v; });
    const digest = writeReport(reportPath, report, named);
    out(`report: ${reportPath} sha256 ${digest}`);
    out(outcome === "installed" ? `installed: sdd ${release.manifest.version}, database verified and application deployed` : `not installed: ${outcome}`);
    return outcome === "installed" ? 0 : 1;
  } catch (e) {
    if (e instanceof PreflightError || e instanceof SignatureError || e instanceof ConfigError) { err(`refused: ${e.message}`); return 1; }
    if (e instanceof ReportError) { err(`failed: ${e.message}`); return 1; }
    const code = typeof e?.code === "string" && /^[A-Z0-9_]{1,40}$/.test(e.code) ? ` (${e.code})` : "";
    const name = typeof e?.name === "string" && /^[A-Za-z]{1,40}$/.test(e.name) ? e.name : "Error";
    err(`failed: an unexpected ${name}${code}`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; });
}
