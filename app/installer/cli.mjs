#!/usr/bin/env node
// The installer (T-DIST01-04 to -06; ADR-009 Decisions 2 and 3; REQ-DIST-05, REQ-DIST-06; AC-DIST-02 to -05); see USAGE.
// Order: (1) preflight, with no connection opened: the installer's own dependency, ambient variables, tool versions, the
// release's signature against the signer pinned in installer/signer.pub, every checksum of release.json, the shipped
// privilege catalog, a report path that does not exist yet (and for upgrade the named target and a new backup directory);
// (2) configuration, from FILE, the environment or the terminal, every value checked offline; (3) the values checked
// against the world (HTTPS origins, keys, the Vercel project, a verified TLS connection to the database); (4) the version
// comparison: the database's applied migrations must be a prefix of the release's.
// install (an empty database) then applies the release and writes the first owner's email (installer/apply.mjs),
// verifies (installer/verify.mjs) and deploys the application build (installer/deploy.mjs). upgrade runs ADR-009
// Decision 3's order (installer/upgrade.mjs: backup, recovery flag, apply, verify, deploy, flag off). restore loads an
// upgrade's backup onto a new, empty project. Each writes its report, secret-scanned first (installer/report.mjs; default
// ./<mode>-report.json, never overwritten). diagnostics (T-DIST01-07) changes nothing and writes no report: after (4) it
// prints the support diagnostics (installer/diagnostics.mjs) and exits 0 when every check passed. --upgrade-report names an upgrade's
// report, which it reads in (1); a report never changes the exit code (T-DIST01-13).
// recover-owner (T-OWNER01-02; REQ-DIST-15, AC-65) takes no release: (1) its preflight is the installer's dependency, the ambient
// environment and the report path, with no connection; (2) the configuration as above, then the email checked against
// GOOGLE_WORKSPACE_DOMAIN (the database does not know the domain) and the operator and reason checked to carry no configured
// secret, and the report as far as it is known before the call (everything but the database's answer) secret-scanned, all before
// any connection; (3) the values against the world; then, in one transaction, end_maintenance_for_owner_recovery, which ends an
// open maintenance window and records the end with the operator and the reason (revision v0.29; T-GOD03-02), and
// start_owner_recovery, which records a pending owner recovery and its decision and changes no role. A refusal rolls back both.
// Its report (default ./recover-owner-report.json) is written only when the owner recovery was recorded; a refusal of the
// database is printed and changes nothing. Should the report still fail to be written after the call, the run prints that the
// owner recovery is recorded, its time and expiry (never its email), and exits 1.
// stop-owner-recovery (REQ-DIST-15) has the same order: it stops the pending owner recovery in one call, which records a decision with the operator and
// the reason. It changes no role. It is the only way to stop one.
// Exit codes: 0 done and verified, 1 refused or failed (the report says what ran), 2 usage. No secret is printed: every
// line of output passes a filter that replaces the configured secrets.
import { createHash, randomUUID } from "node:crypto";
import { accessSync, constants as fsConstants, existsSync, readFileSync } from "node:fs";
import { dirname, resolve as resolvePath } from "node:path";
import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";
import { ApplyError, applyRelease, readAppliedMigrations } from "./apply.mjs";
import { ConfigError, FIELDS, configuredKeks, loadConfig, readConfigFile, secretValues, verifyConfig } from "./config.mjs";
import { KEYS_USAGE, keysMain } from "./keys.mjs";
import { GOD_SECRET_SCAN_USAGE, godSecretScanMain } from "./god-secret-scan.mjs";
import { NOTICES_USAGE, noticesMain } from "./notices.mjs";
import { ENTITLEMENT_USAGE, EntitlementFileError, entitlementMain, entitlementSigner, hasEntitlement, installationIdOf, readEntitlementPath, replacedKeySerial, replacedKeyText, verifyEntitlementFile } from "./entitlement.mjs";
import { DeployError, deployBuild, deployedDetail, notServing } from "./deploy.mjs";
import { DiagnosticsError, diagnose, diagnosticsText, parseUpgradeReport } from "./diagnostics.mjs";
import { blobStore, installationIdentity } from "./god-anchor.mjs";
import { restore, upgrade } from "./upgrade.mjs";
import { PreflightError, RELEASE_NAME, ambientRefusals, compareMigrations, preflight, releaseName } from "./preflight.mjs";
import { refusal } from "./refusals.mjs";
import { REPORT_FORMAT, ReportError, buildReport, configDigest, secretFindings, writeReport } from "./report.mjs";
import { SignatureError, pinnedSigner } from "./signature.mjs";
import { parseCatalog, readOnly, verifyDatabase, verifySignIn } from "./verify.mjs";

export { readAppliedMigrations };

const USAGE = "usage: cli.mjs install --archive FILE --signature FILE --operator NAME [--config FILE] [--report FILE]\n" +
              "       cli.mjs upgrade --archive FILE --signature FILE --operator S-EMAIL --target X.Y.Z[-candidate.N] --backup NEW-DIR [--resume RUN-ID] [--installation-id ID --entitlement FILE|core] [--config FILE] [--report FILE]\n" +
              "       cli.mjs restore --archive FILE --signature FILE --operator NAME --backup DIR --manifest-sha256 HEX [--objects DIR] [--accept-missing N] [--config FILE] [--report FILE]\n" +
              "       cli.mjs diagnostics --archive FILE --signature FILE [--upgrade-report FILE] [--config FILE]\n" +
              "       cli.mjs recover-owner --email ADDRESS --operator NAME --reason TEXT [--config FILE] [--report FILE]\n" +
              "       cli.mjs stop-owner-recovery --operator NAME --reason TEXT [--config FILE] [--report FILE]\n" +
              KEYS_USAGE.replace("usage: ", "       ") + "\n" + NOTICES_USAGE.replace("usage: ", "       ") + "\n" + ENTITLEMENT_USAGE.replace("usage: ", "       ") + "\n" + GOD_SECRET_SCAN_USAGE.replace("usage: ", "       ");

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

const OPTIONS = { "--archive": "archive", "--signature": "signature", "--config": "config", "--operator": "operator", "--report": "report",
  "--target": "target", "--backup": "backup", "--manifest-sha256": "manifestSha256", "--resume": "resume", "--objects": "objects", "--accept-missing": "acceptMissing",
  "--email": "email", "--reason": "reason", "--entitlement": "entitlement", "--installation-id": "installationId",
  "--upgrade-report": "upgradeReport" };
// options a mode may take but does not require
const MODE_OPTIONAL = { install: [], upgrade: ["resume", "entitlement", "installationId"], restore: ["objects", "acceptMissing"], diagnostics: ["upgradeReport"], "recover-owner": [], "stop-owner-recovery": [] };
// the options each mode takes beyond --archive, --signature, --config and --report, all required
const MODE_OPTIONS = { install: ["operator"], upgrade: ["operator", "target", "backup"], restore: ["operator", "backup", "manifestSha256"], diagnostics: [], "recover-owner": ["email", "operator", "reason"], "stop-owner-recovery": ["operator", "reason"] };
export function parseArgs(argv) {
  const [mode, ...rest] = argv;
  if (!MODE_OPTIONS[mode]) return null;
  const opts = { mode };
  for (let i = 0; i < rest.length; i += 2) {
    const key = OPTIONS[rest[i]];
    if (!key || rest[i + 1] === undefined || key in opts) return null;
    opts[key] = rest[i + 1];
  }
  const fromRelease = mode !== "recover-owner" && mode !== "stop-owner-recovery";   // every other mode works from a verified release
  if (fromRelease && (!opts.archive || !opts.signature)) return null;
  const allowed = new Set([...(fromRelease ? ["archive", "signature"] : []), "config", ...(mode === "diagnostics" ? [] : ["report"]), ...MODE_OPTIONS[mode], ...MODE_OPTIONAL[mode]]);
  if (opts.resume && !/^[0-9a-f]{8}$/.test(opts.resume)) return null;   // a run id as a report and the procedure print it
  if (Object.keys(opts).some((k) => k !== "mode" && !allowed.has(k)) || MODE_OPTIONS[mode].some((k) => !opts[k]?.trim())) return null;
  // the operator is named in the report: one line, a name or an address (an S's address for upgrade)
  // eslint-disable-next-line no-control-regex -- a control character is what this check refuses
  if (opts.operator !== undefined && (opts.operator.length > 200 || /[\u0000-\u001f\u007f]/.test(opts.operator))) return null;
  // the owner recovery's email and reason are recorded: one line each
  // eslint-disable-next-line no-control-regex -- a control character is what this check refuses
  if ((opts.email !== undefined && opts.email.length > 320) || (opts.reason !== undefined && opts.reason.length > 1000) || /[\u0000-\u001f\u007f]/.test(`${opts.email ?? ""}${opts.reason ?? ""}`)) return null;
  if (opts.target && !RELEASE_NAME.test(opts.target)) return null;
  if (opts.manifestSha256 && !/^[0-9a-f]{64}$/.test(opts.manifestSha256)) return null;
  // the installation id the upgrade's first step showed: a UUID in its lower-case form (REQ-ENT-02)
  if (opts.installationId !== undefined && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(opts.installationId)) return null;
  if (opts.acceptMissing !== undefined && !/^[1-9][0-9]{0,6}$/.test(opts.acceptMissing)) return null;
  return opts;
}

/** A report path that does not exist yet, in a directory that takes the file: checked before anything is changed, or the record
 *  of it is lost. */
function checkReportPath(reportPath) {
  if (existsSync(reportPath)) throw new PreflightError(`${reportPath} already exists; a report is never overwritten (name another with --report)`);
  try { accessSync(dirname(resolvePath(reportPath)), fsConstants.W_OK); }
  catch { throw new PreflightError(`the directory of ${reportPath} does not exist or cannot be written`); }
}
/** The configured secrets by name, and the database password on its own: what an output, a report or a record may not carry. */
function namedSecrets(values) {
  const named = Object.fromEntries(FIELDS.filter((f) => f.secret).map((f) => [f.name, values[f.name]]));
  secretValues(values).forEach((v, i) => { named[`secret ${i + 1}`] = v; });
  return named;
}

/** The refusals of start_owner_recovery (migration 0111), each a state in the operator's words. The database answers a code as
 *  `reason` (T-GOD02-04c, DEC-403): core:input_shape and god:not_owner name the state in `cause`; core:never_owned is its own. */
export const OWNER_RECOVERY_REFUSALS = {
  "malformed-email": "--email is not one address (name@domain)",
  "malformed-operator": "--operator is empty or longer than 200 characters",
  "malformed-reason": "--reason is empty or longer than 1000 characters",
  "never-owned": "this installation has never had an organization owner: the first owner signs in with FIRST_OWNER_EMAIL instead, and a wrong first owner is corrected by installing again",
  "current-owner": "--email is the current organization owner's own address",
};

/** The refusals of stop_owner_recovery that are not of the shape of an option. */
export const OWNER_RECOVERY_STOP_REFUSALS = {
  "core:record_missing": "no owner recovery is pending",
  "core:recovery_lapsed": "the owner recovery has lapsed already; nothing is pending",
};

/** The codes that the database raises for both commands: a write that did not stop in time, and an open maintenance window. */
export const OWNER_COMMAND_BUSY = {
  "core:owner_lock_busy": "other writes did not stop in time; nothing was changed. Run this command again in a moment",
  "core:maintenance": "a maintenance window is open; nothing was changed. The organization owner ends the window. When no owner can sign in, run recover-owner: it ends the window",
};
const ownerCommandError = (e) => {
  const code = Object.keys(OWNER_COMMAND_BUSY).find((c) => String(e?.message ?? "").includes(`[${c}]`));
  return code ? new PreflightError(OWNER_COMMAND_BUSY[code]) : e;
};

/** The part before any connection that the two owner recovery commands share: the environment, the report path, the configuration, and the operator and
 *  the reason. `check` reads the configured values for the options of one command. */
async function ownerCommand(opts, { io, env, out, secrets, reportPath }, check = () => {}) {
  const ambient = ambientRefusals(env);
  if (ambient.length) throw new PreflightError(`ambient environment: ${ambient.join("; ")}; unset them and run again`);
  checkReportPath(reportPath);
  out("preflight: environment and report path checked; no connection opened");
  const file = opts.config ? readConfigFile(opts.config) : {};
  secrets.push(...Object.values(file).filter(Boolean));
  const ask = io.ask === undefined ? (process.stdin.isTTY ? terminalAsk() : undefined) : io.ask ?? undefined;
  const values = await loadConfig({ file, env, ask });
  // until validation every file value is masked (a misplaced secret); after it, only the secret fields (APP_ORIGIN and the
  // other public values print as they are, dist01-run3 I1)
  secrets.splice(0, secrets.length, ...secretValues(values));
  check(values);
  const operator = opts.operator.trim(), reason = opts.reason.trim();
  const named = namedSecrets(values);
  const carried = secretFindings(JSON.stringify({ operator, reason }), named);
  if (carried.length) throw new PreflightError(`--operator or --reason would record ${[...new Set(carried)].join(", ")}; name no secret`);
  const connect = io.connect ?? defaultConnect;
  const verify = async () => {
    await verifyConfig(values, { fetch: io.fetch ?? globalThis.fetch, connect });
    out("configuration: every value set and verified");
    return connect(values.SDD_DATABASE_URL, { ca: readFileSync(values.SDD_DATABASE_CA_FILE, "utf8") });
  };
  return { values, operator, reason, named, verify };
}

/** stop-owner-recovery (REQ-DIST-15): stops the pending owner recovery, in one call, and writes its report. No role changes. */
async function stopOwnerRecovery(opts, ctx) {
  const { out, reportPath } = ctx;
  const { values, operator, reason, named, verify } = await ownerCommand(opts, ctx);
  const report = {
    format: REPORT_FORMAT, mode: opts.mode, outcome: "owner recovery stopped", operator, started_at: new Date().toISOString(), finished_at: null,
    schema_version: null, configuration_digest: configDigest(values), configuration: FIELDS.map((f) => f.name),
    owner_recovery: { email: null, reason, method: "owner-recovery-stopped", decision_id: null, decided_at: null },
  };
  const unsafe = secretFindings(JSON.stringify(report, null, 2), named);
  if (unsafe.length) throw new PreflightError(`the report would carry ${[...new Set(unsafe)].join(", ")}; nothing was changed`);
  const c = await verify();
  let r, applied;
  try {
    await c.connect();
    applied = await readAppliedMigrations(c);
    r = (await c.query("select public.stop_owner_recovery($1, $2, $3) as r", [operator, reason, randomUUID()])).rows[0]?.r;
  } catch (e) {
    if (e?.code === "42883") throw new PreflightError("the database does not have this command yet; upgrade it to a release that has it, then run this again");
    throw ownerCommandError(e);
  } finally { await c.end?.().catch(() => {}); }
  if (r?.status !== "stopped") throw new PreflightError(`${OWNER_RECOVERY_STOP_REFUSALS[r?.reason] ?? OWNER_RECOVERY_REFUSALS[r?.cause] ?? `the database refused (${String(r?.reason ?? "no answer").slice(0, 40)})`}; nothing was changed`);
  Object.assign(report, { finished_at: new Date().toISOString(), schema_version: applied.length ? applied[applied.length - 1].version : "none" });
  Object.assign(report.owner_recovery, { email: r.email, method: r.method, decision_id: r.decision_id, decided_at: r.decided_at });
  let digest;
  try { digest = writeReport(reportPath, report, named); }
  catch (e) {   // stopped all the same: say so, with the time that identifies the decision
    out(`failed: ${e instanceof ReportError ? e.message : "the report could not be written"}`);
    out(`the owner recovery IS stopped (decision at ${r.decided_at}); diagnostics show that none is pending (cli.mjs diagnostics)`);
    return 1;
  }
  out(`report: ${reportPath} sha256 ${digest}`);
  out("owner recovery stopped: nobody takes the organization owner role through it; no role has changed");
  return 0;
}

/** recover-owner (REQ-DIST-15): see the header. Returns the exit code; refusals throw as in main. */
async function recoverOwner(opts, ctx) {
  const { out, reportPath } = ctx;
  let email;
  const { values, operator, reason, named, verify } = await ownerCommand(opts, ctx, (configured) => {
    // the sign-in domain is the configuration's: the same rule as the first owner's email, checked here before any connection
    email = FIELDS.find((f) => f.name === "FIRST_OWNER_EMAIL").check(opts.email.trim(), configured);
    if (!email) throw new PreflightError("--email must be one address inside GOOGLE_WORKSPACE_DOMAIN");
  });
  // the report, built and scanned before anything is recorded: only the database's answer is filled in after the call
  const report = {
    format: REPORT_FORMAT, mode: opts.mode, outcome: "owner recovery pending", operator, started_at: new Date().toISOString(), finished_at: null,
    schema_version: null, configuration_digest: configDigest(values), configuration: FIELDS.map((f) => f.name),
    owner_recovery: { email, reason, method: "owner-recovery-started", decision_id: null, started_at: null, expires_at: null, replaced_a_pending_one: null,
      maintenance_window_ended: null },
  };
  const unsafe = secretFindings(JSON.stringify(report, null, 2), named);
  if (unsafe.length) throw new PreflightError(`the report would carry ${[...new Set(unsafe)].join(", ")}; nothing was recorded`);
  const c = await verify();
  let r, applied, ended;
  try {
    await c.connect();
    applied = await readAppliedMigrations(c);
    // an open maintenance window ends first, with its end recorded, so the recovery and the recovered sign-in are not refused
    // by it (REQ-DIST-15; revision v0.29). One transaction: a refusal of the recovery keeps the window open.
    await c.query("begin");
    ended = (await c.query("select public.end_maintenance_for_owner_recovery($1, $2) as r", [operator, reason])).rows[0]?.r;
    r = (await c.query("select public.start_owner_recovery($1, $2, $3, $4) as r", [email, operator, reason, randomUUID()])).rows[0]?.r;
    await c.query(r?.status === "started" ? "commit" : "rollback");
  } catch (e) {
    await c.query("rollback").catch(() => {});
    if (e?.code === "42883") throw new PreflightError("the database has no owner recovery yet; upgrade it to a release that has it, then run this again");
    throw ownerCommandError(e);
  } finally { await c.end?.().catch(() => {}); }
  const state = r?.cause ?? (r?.reason === "core:never_owned" ? "never-owned" : r?.reason);
  if (r?.status !== "started") throw new PreflightError(`${OWNER_RECOVERY_REFUSALS[state] ?? `the database refused (${String(r?.reason ?? "no answer").slice(0, 40)})`}; nothing was changed`);
  Object.assign(report, { finished_at: new Date().toISOString(), schema_version: applied.length ? applied[applied.length - 1].version : "none" });
  Object.assign(report.owner_recovery, { method: r.method, decision_id: r.decision_id, started_at: r.started_at, expires_at: r.expires_at, replaced_a_pending_one: r.replaced,
    maintenance_window_ended: ended?.status === "cleared" ? { window_id: ended.window_id, ended_at: ended.ended_at } : null });
  let digest;
  try { digest = writeReport(reportPath, report, named); }
  catch (e) {   // recorded all the same: say so, with what identifies it (never the email), so the operator is not left without a record
    out(`failed: ${e instanceof ReportError ? e.message : "the report could not be written"}`);
    out(`the owner recovery IS recorded (decision at ${r.started_at}, pending until ${r.expires_at}); diagnostics show it by its time and method (cli.mjs diagnostics), and the command run again replaces it`);
    return 1;
  }
  out(`report: ${reportPath} sha256 ${digest}`);
  if (ended?.status === "cleared") out(`maintenance window ended: the owner recovery ended the window open since before this command, and recorded the end`);
  out(`owner recovery pending${r.replaced ? " (it replaces the one pending before)" : ""}: the person named takes the organization owner role at their next verified sign-in, until ${r.expires_at}; no role has changed`);
  return 0;
}

/**
 * Run the installer; returns the exit code. `io` replaces the world for tests: env, stdout, stderr (each {write}), run
 * (a tool runner), runCli (the Supabase CLI runner), fetch, connect, ask (or null for no terminal), signer (a key line in
 * place of installer/signer.pub), signerFile (a file read in its place when signer is not given), nodeVersion.
 */
export async function main(argv, io = {}) {
  const env = io.env ?? process.env;
  const secrets = [];
  const filter = (s) => secrets.filter((x) => x.length >= 4).reduce((t, x) => t.split(x).join("[secret]"), String(s));
  const out = (s) => (io.stdout ?? process.stdout).write(`${filter(s)}\n`);
  const err = (s) => (io.stderr ?? process.stderr).write(`${filter(s)}\n`);
  if (argv[0] === "keys") {   // the operator's provider key commands (installer/keys.mjs, T-KEYS01-01)
    const ask = io.ask === undefined ? (process.stdin.isTTY ? terminalAsk() : undefined) : io.ask ?? undefined;
    return keysMain(argv, { io: { env, ask, fetch: io.fetch ?? globalThis.fetch, connect: io.connect ?? defaultConnect }, out, err, secrets,
      loadConfig, readConfigFile, secretValues, verifyConfig, configuredKeks });
  }
  if (argv[0] === "god-secret-scan") {   // a secret value in the GOD acts and the GOD record (installer/god-secret-scan.mjs, T-GOD02-14)
    const ask = io.ask === undefined ? (process.stdin.isTTY ? terminalAsk() : undefined) : io.ask ?? undefined;
    return godSecretScanMain(argv, { io: { env, ask, connect: io.connect ?? defaultConnect }, out, err, secrets, loadConfig, readConfigFile, secretValues });
  }
  if (argv[0] === "entitlement") {   // the operator's entitlement file and the installation id (installer/entitlement.mjs, T-ENT01-02)
    const ask = io.ask === undefined ? (process.stdin.isTTY ? terminalAsk() : undefined) : io.ask ?? undefined;
    return entitlementMain(argv, { io: { env, ask, connect: io.connect ?? defaultConnect }, out, err, secrets,
      loadConfig, readConfigFile, secretValues, ...(io.entitlementSigner !== undefined ? { signer: io.entitlementSigner } : {}) });
  }
  if (argv[0] === "notices") {   // the operator's mail verification (installer/notices.mjs, T-DAY01-06)
    const ask = io.ask === undefined ? (process.stdin.isTTY ? terminalAsk() : undefined) : io.ask ?? undefined;
    return noticesMain(argv, { io: { env, ask, fetch: io.fetch ?? globalThis.fetch, connect: io.connect ?? defaultConnect, smtp: io.smtp },
      out, err, secrets, named: namedSecrets, loadConfig, readConfigFile, secretValues, verifyConfig });
  }
  const opts = parseArgs(argv);
  if (!opts) { err(USAGE); return 2; }
  const note = opts.mode === "diagnostics" ? err : out;   // diagnostics: stdout carries only the JSON
  const reportPath = opts.report ?? `${opts.mode}-report.json`;
  try {
    // (1) preflight: no connection. First the installer's own dependency (`pg`, installer/package.json): its absence is
    // named before anything else runs
    try { await (io.loadPgConnect ?? loadPgConnect)(); }
    catch (e) {   // only a missing module means npm ci was not run; any other failure is named as it is (review L1 of PR #375)
      // and only `pg` missing: a missing installer file is not something npm ci can fix (2026-11 local review)
      if ((e?.code !== "ERR_MODULE_NOT_FOUND" && e?.code !== "MODULE_NOT_FOUND") || !/['"]pg['"]/.test(String(e?.message))) throw new PreflightError(`the installer's database helper did not load: ${e?.message ?? e}`);
      throw new PreflightError("the installer's dependencies are not installed; run `npm ci --omit=dev --ignore-scripts` in the installer directory first");
    }
    if (opts.mode === "recover-owner") return await recoverOwner(opts, { io, env, out, secrets, reportPath });
    if (opts.mode === "stop-owner-recovery") return await stopOwnerRecovery(opts, { io, env, out, secrets, reportPath });
    let archive, signature;
    try { archive = readFileSync(opts.archive); signature = readFileSync(opts.signature); }
    catch { throw new PreflightError("the archive or signature file cannot be read"); }
    const signer = io.signer ?? pinnedSigner(io.signerFile);
    const release = preflight({ archive, signature, signer, env, run: io.run ?? runTool, nodeVersion: io.nodeVersion });
    let catalog;
    try { catalog = parseCatalog(release.files.get("privilege-catalog.json") ?? Buffer.alloc(0)); } catch (e) { throw new PreflightError(e.message); }
    if (opts.mode !== "diagnostics") checkReportPath(reportPath);
    let upgradeReport = null;   // diagnostics only (parseArgs)
    if (opts.upgradeReport) {
      let text;
      try { text = readFileSync(opts.upgradeReport, "utf8"); } catch { throw new PreflightError("the file of --upgrade-report cannot be read"); }
      upgradeReport = parseUpgradeReport(text);
    }
    if (opts.mode === "upgrade") {   // authorization names the target; the backup goes to a new directory
      // the exact build: a candidate is named with its number, and no candidate stands for its release (DEC-247)
      if (opts.target !== releaseName(release.manifest)) throw new PreflightError(refusal("target_not_release", `--target ${opts.target}, archive sdd ${releaseName(release.manifest)}`));
      if (!opts.resume) {   // a resume takes no backup: the first run's --backup may be named again
        if (existsSync(opts.backup)) throw new PreflightError(`${opts.backup} already exists; the backup goes to a new directory`);
        try { accessSync(dirname(resolvePath(opts.backup)), fsConstants.W_OK); }
        catch { throw new PreflightError(`the directory of ${opts.backup} does not exist or cannot be written`); }
      }
    }
    if (opts.mode === "restore" && !existsSync(`${opts.backup}/manifest.json`)) throw new PreflightError(`${opts.backup} holds no backup (manifest.json)`);
    const kind = release.manifest.candidate ? "release candidate" : "release";
    note(`preflight: sdd ${releaseName(release.manifest)} ${kind} verified (schema ${release.manifest.schema_version}, ${release.files.size} files)`);
    // (2) configuration
    const file = opts.config ? readConfigFile(opts.config) : {};
    secrets.push(...Object.values(file).filter(Boolean));
    const ask = io.ask === undefined ? (process.stdin.isTTY ? terminalAsk() : undefined) : io.ask ?? undefined;
    const values = await loadConfig({ file, env, ask });
    // until validation every file value is masked (a misplaced secret); after it, only the secret fields (APP_ORIGIN and the
    // other public values print as they are, dist01-run3 I1)
    secrets.splice(0, secrets.length, ...secretValues(values));
    // (3) the values against the world
    const fetchFn = io.fetch ?? globalThis.fetch;
    const connect = io.connect ?? defaultConnect;
    await verifyConfig(values, { fetch: fetchFn, connect });
    note("configuration: every value set and verified");
    // (4) the version comparison
    const ca = readFileSync(values.SDD_DATABASE_CA_FILE, "utf8");
    const withClient = async (fn) => {
      const c = await connect(values.SDD_DATABASE_URL, { ca });
      try { await c.connect(); return await fn(c); } finally { await c.end?.().catch(() => {}); }
    };
    const applied = await withClient(readAppliedMigrations);
    if (opts.mode === "diagnostics") {   // read-only; the text is secret-scanned before it is printed
      const signIn = await verifySignIn(values, fetchFn);
      // the GOD record's anchor (T-GOD02-06): the backups in the Blob store, when its token is in the environment
      const godStore = env.BLOB_READ_WRITE_TOKEN ? await blobStore(env.BLOB_READ_WRITE_TOKEN) : null;
      // this installation's identity from its project reference, as every reader derives it (installationIdentity; null when the URL
      // names none: the check then says so and reports no backup, restore or receipt rule)
      const godIdentity = godStore ? installationIdentity(values.NEXT_PUBLIC_SUPABASE_URL) : null;
      const diag = await withClient((c) => readOnly(c, (db) => diagnose(db, { manifest: release.manifest, migrations: release.migrations, catalog, values, signIn, godStore, godIdentity, upgradeReport })));
      out(diagnosticsText(diag, { ...namedSecrets(values), BLOB_READ_WRITE_TOKEN: env.BLOB_READ_WRITE_TOKEN }));
      return diag.checks.every((c) => c.ok) ? 0 : 1;
    }
    const pending = compareMigrations(release.migrations, applied);
    if (opts.mode === "install" && applied.length) throw new PreflightError(`the database already holds ${applied.length} migrations; use upgrade`);
    if (opts.mode === "restore" && applied.length) throw new PreflightError(`the database already holds ${applied.length} migrations; a backup is restored onto a new, empty project`);
    if (opts.mode === "upgrade" && !applied.length) throw new PreflightError("the database holds no migrations; use install");
    // Before apply, so a sign-in that the check after apply refuses changes nothing (install: dist01-run3 S4; upgrade and restore too).
    // After the refusals of the command itself: the operator does not repair a setting for a command that cannot run.
    {
      const signIn = await verifySignIn(values, fetchFn, { requireSignup: opts.mode === "install" });
      if (!signIn.ok) throw new PreflightError(`sign-in: ${signIn.detail}; fix it in the Supabase project and run ${opts.mode} again`);
    }
    const at = applied.length ? applied[applied.length - 1].version : "none";
    if (!pending.length) out(`database: at ${at}, the same migrations as this release; none pending`);
    else out(`database: at ${at}; ${pending.length} migrations of this release pending (${pending[0].version} to ${pending[pending.length - 1].version})`);
    // the upgrade that brings entitlement (REQ-ENT-02, REQ-ENT-06; ADR-018 point 2): when the database holds no installation id, the
    // first run shows a new id X and stops, changing nothing and storing nothing. The operator asks for a file for X and runs the
    // upgrade again with --installation-id X and --entitlement FILE (verified here, and refused unless it names X) or
    // --entitlement core (go on with only the core). The upgrade then stores X (make_installation). A resumed run waits the same way
    // while the database still holds no id. A migration makes the table, and only the installer makes the id. So two databases need it:
    // one from before the migration "entitlement", and one that has the table from a push without the installer (DEC-660)
    let entitlement = null;
    if (opts.mode === "upgrade" && (release.migrations.some((m) => m.name === "entitlement") || await withClient(hasEntitlement)) && !(await withClient(installationIdOf))) {
      if (!opts.entitlement && !opts.installationId) {
        const id = randomUUID();
        throw new PreflightError(`this release brings entitlement, and the installation has no installation id yet. The new installation id is ${id}. `
          + "The upgrade stores it when it runs. Ask the entitlement issuer for an entitlement file for that id. "
          + `Then run this upgrade again with --installation-id ${id} --entitlement FILE. `
          + `To go on with only the core, run it with --installation-id ${id} --entitlement core. Nothing was changed`);
      }
      if (!opts.entitlement || !opts.installationId) {
        throw new PreflightError("--installation-id and --entitlement go together: give the id the first run showed and the file for it, or core (nothing was changed)");
      }
      const id = opts.installationId;
      if (opts.entitlement === "core") entitlement = { id, verified: null };
      else {
        let verified;
        try { verified = verifyEntitlementFile(readEntitlementPath(opts.entitlement), io.entitlementSigner !== undefined ? io.entitlementSigner : entitlementSigner()); }
        catch (e) { if (e instanceof EntitlementFileError) throw new PreflightError(`--entitlement: ${e.message} (nothing was changed)`); throw e; }
        if (verified.file.installation_id !== id) {
          throw new PreflightError(`--entitlement: [entitlement:wrong_installation] The entitlement file names another installation id. Detail: the file names ${verified.file.installation_id}, this installation is ${id} (nothing was changed)`);
        }
        entitlement = { id, verified };
      }
      out(`installation id: ${id}${entitlement.verified ? `; the entitlement file for it (serial ${entitlement.verified.file.serial}) is installed after the upgrade` : "; only the core goes on until an entitlement file for it is installed"}`);
    } else if (opts.mode === "upgrade" && (opts.entitlement || opts.installationId)) {
      throw new PreflightError("--installation-id and --entitlement are for the upgrade that brings entitlement, while the installation has no id; use cli.mjs entitlement FILE");
    }
    // a release with another entitlement key than the installed file's: the operator reads before the backup that the modules turn off,
    // and what turns them on again, and the report keeps it (T-ENT01-05; ADR-018 points 2 and 4)
    let replacedKey = null;
    if (opts.mode === "upgrade" && !entitlement && await withClient(hasEntitlement)) {
      let signer;
      try { signer = io.entitlementSigner !== undefined ? io.entitlementSigner : entitlementSigner(); }
      catch (e) { if (e instanceof EntitlementFileError) throw new PreflightError(`${e.message} (nothing was changed)`); throw e; }
      replacedKey = await withClient((c) => replacedKeySerial(c, signer));
      if (replacedKey !== null) out(`entitlement key: ${replacedKeyText(replacedKey)}`);
    }

    // (5) apply, (6) verify, (7) report
    const startedAt = new Date().toISOString();
    let steps = [], checks = [], outcome, extra = {}, done, unconfirmed = null;
    const world = { release, values, catalog, connect, runCli: io.runCli ?? runSupabase, log: out, ambient: env, ...(io.wait ? { wait: io.wait } : {}) };
    if (opts.mode === "upgrade") {
      const r = await upgrade({ ...world, runVercel: io.runVercel ?? runVercelCli, fetch: fetchFn, operator: opts.operator.trim(), backupDir: opts.backup, resume: opts.resume ?? null, entitlement });
      ({ steps, checks, outcome } = r);
      if (replacedKey !== null) steps.push({ step: "entitlement key", result: "ok", detail: replacedKeyText(replacedKey), at: new Date().toISOString() });
      // the flag's state as the database holds it at the end, whatever the run believed
      const open = await withClient(async (c) => (await c.query("select count(*)::int as n from maintenance_windows where ended_at is null")).rows[0]?.n).catch(() => null);
      extra = { target: opts.target, run: r.runId, recovery_flag_on: open === null ? r.flagOn : Number(open) > 0,
        backup: r.backup ? { directory: opts.backup, manifest_sha256: r.backup.manifestSha256, migration: r.backup.migration, tables: r.backup.tables, rows: r.backup.rows } : null };
      if (r.restore) { for (const line of r.restore) err(line); extra.restore_procedure = r.restore; }
      done = outcome === "upgraded";
    } else if (opts.mode === "restore") {
      let lost;
      ({ steps, checks, outcome, lost, unconfirmed } = await restore({ ...world, runVercel: io.runVercel ?? runVercelCli, fetch: fetchFn, backupDir: opts.backup, manifestSha256: opts.manifestSha256, objectsDir: opts.objects ?? null, acceptMissing: opts.acceptMissing !== undefined ? Number(opts.acceptMissing) : null,
        ...(io.godStore !== undefined ? { godStore: io.godStore } : {}) }));
      // every stored file accepted as lost, by hash, however many (the step names the first 20; review L-2 of PR #382)
      extra = { backup: { directory: opts.backup, manifest_sha256: opts.manifestSha256 }, ...(lost?.length ? { accepted_lost: lost } : {}) };
      done = outcome === "restored";
    } else try {
      steps = await applyRelease({ release, values, connect, runCli: io.runCli ?? runSupabase, log: out, ambient: env });
      try { checks = await withClient((c) => readOnly(c, (db) => verifyDatabase(db, { migrations: release.migrations, catalog, firstOwnerEmail: values.FIRST_OWNER_EMAIL }))); }
      catch (e) {
        const code = typeof e?.code === "string" && /^[A-Z0-9_]{1,40}$/.test(e.code) ? ` (${e.code})` : "";
        checks = [{ name: "database", ok: false, detail: `the database checks did not complete${code}` }];
      }
      checks.push(await verifySignIn(values, fetchFn, { requireSignup: true }));   // install only (dist01-run3 S4)
      outcome = checks.every((c) => c.ok) ? "installed" : "verify failed";
      if (outcome === "installed" && await withClient(hasEntitlement)) {   // REQ-ENT-02: made at install
        const id = await withClient((c) => c.query("select public.make_installation()::text as id")).then((r) => r.rows[0].id);
        steps.push({ step: "installation id", result: "ok", detail: `${id}: ask the entitlement issuer for an entitlement file for it, then run cli.mjs entitlement FILE; until then only the core is on`, at: new Date().toISOString() });
      }
      if (outcome === "installed") {   // (5b) the application build, only onto a verified database
        try {
          const d = await deployBuild({ files: release.files, links: release.links, release: releaseName(release.manifest), values, runVercel: io.runVercel ?? runVercelCli, fetch: fetchFn, ambient: env, log: out, ...(io.wait ? { wait: io.wait } : {}) });
          steps.push({ step: "deploy", result: "ok", detail: deployedDetail(d), at: new Date().toISOString() });
        } catch (e) {
          if (!(e instanceof DeployError)) throw e;
          steps.push({ step: "deploy", result: "failed", detail: e.message, at: new Date().toISOString() });
          outcome = e.state ? `${notServing(e.state)}; the database is installed, nothing else to run` : "deploy failed; the database is installed, the application is not deployed";
        }
      }
    } catch (e) {
      if (!(e instanceof ApplyError)) throw e;
      steps = e.steps ?? steps;
      outcome = e.written ? "apply failed after the push started; the database may have been changed" : "apply failed before the database was changed";
    }
    if (opts.mode === "install") done = outcome === "installed";
    for (const s of steps) out(`  ${s.result === "ok" ? "ok  " : "FAIL"} ${s.step}: ${s.detail}`);
    for (const c of checks) out(`  ${c.ok ? "ok  " : "FAIL"} verify ${c.name}: ${c.detail}`);
    const schema = await withClient(readAppliedMigrations).then((l) => (l.length ? l[l.length - 1].version : "none")).catch(() => "unknown");
    const report = buildReport({ mode: opts.mode, outcome, operator: opts.operator.trim(), startedAt, finishedAt: new Date().toISOString(),
      manifest: release.manifest, archiveSha256: createHash("sha256").update(archive).digest("hex"), schemaVersion: schema, values, steps, checks, extra });
    const digest = writeReport(reportPath, report, namedSecrets(values));
    out(`report: ${reportPath} sha256 ${digest}`);
    const DONE = { install: "installed: database verified and application deployed", upgrade: "upgraded: database verified, application deployed, recovery flag off", restore: "restored: the backup is loaded and verified" };
    out(done ? `${DONE[opts.mode]} (sdd ${releaseName(release.manifest)})` : `not ${opts.mode === "install" ? "installed" : opts.mode === "upgrade" ? "upgraded" : "restored"}: ${outcome}`);
    // a restore whose GOD record receipt was not written is still a recovery (never refused), but the last line says what stays open
    // (review round 1 of v0.26.4, L7): the unconfirmed entry and the pending receipt file the confirm run takes
    if (unconfirmed) out(`GOD record: the restore entry ${unconfirmed.seq} is not yet confirmed (restore_unconfirmed, a critical break until it is): keep the pending receipt file ${unconfirmed.pending ?? "(not written: save the contents printed above as a file)"} and run node installer/restore-export.mjs --target "<the new project's session-pooler URL>" --receipt <that file> with BLOB_READ_WRITE_TOKEN`);
    return done ? 0 : 1;
  } catch (e) {
    if (e instanceof PreflightError || e instanceof SignatureError || e instanceof ConfigError) { err(`refused: ${e.message}`); return 1; }
    if (e instanceof ReportError || e instanceof DiagnosticsError) { err(`failed: ${e.message}`); return 1; }
    const code = typeof e?.code === "string" && /^[A-Z0-9_]{1,40}$/.test(e.code) ? ` (${e.code})` : "";
    const name = typeof e?.name === "string" && /^[A-Za-z]{1,40}$/.test(e.name) ? e.name : "Error";
    err(`failed: an unexpected ${name}${code}`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; });
}
