#!/usr/bin/env node
// The installer (T-DIST01-04; ADR-009 Decision 2; REQ-DIST-05, REQ-DIST-06; AC-DIST-05):
//   node installer/cli.mjs install|upgrade --archive sdd-X.Y.Z.tar.gz --signature sdd-X.Y.Z.tar.gz.sig [--config FILE]
// Order: (1) preflight, with no connection opened: ambient variables, tool versions, the release's signature against the
// signer pinned in installer/signer.pub and every checksum of release.json; (2) configuration, from FILE, the environment
// or the terminal, every value checked offline; (3) the values checked against the world (HTTPS origins, keys, a verified
// TLS connection to the database); (4) the version comparison: the database's applied migrations must be a prefix of the
// release's. Apply, deploy, verify and the report are T-DIST01-05: until then the command stops after (4), writes nothing
// and exits 3. Exit codes: 1 refused, 2 usage, 3 checks passed and nothing applied.
// No secret is printed: every line of output passes a filter that replaces the configured secret values.
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";
import { ConfigError, loadConfig, readConfigFile, secretValues, verifyConfig } from "./config.mjs";
import { PreflightError, compareMigrations, preflight } from "./preflight.mjs";
import { SignatureError, pinnedSigner } from "./signature.mjs";

const USAGE = "usage: cli.mjs install|upgrade --archive FILE --signature FILE [--config FILE]";

/** The database's applied migrations ({version, name}, in order); none when the migration table does not exist yet. */
export async function readAppliedMigrations(client) {
  try {
    const r = await client.query("select version, coalesce(name, '') as name from supabase_migrations.schema_migrations order by version");
    return r.rows.map((x) => ({ version: String(x.version), name: String(x.name) }));
  } catch (e) {
    if (e?.code === "42P01" || e?.code === "3F000") return [];
    throw e;
  }
}

// The one way the installer opens a database connection: app/scripts/pg-connect.mjs (verify-full against the given CA).
async function defaultConnect(url, opts) {
  const { connectClient } = await import("../scripts/pg-connect.mjs");
  return connectClient(url, opts);
}

const runTool = (cmd, args) => {
  const r = spawnSync(cmd, args, { encoding: "utf8", timeout: 30000 });
  return { status: r.status, stdout: r.stdout ?? "" };
};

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

function parseArgs(argv) {
  const [mode, ...rest] = argv;
  if (mode !== "install" && mode !== "upgrade") return null;
  const opts = { mode };
  for (let i = 0; i < rest.length; i += 2) {
    const key = { "--archive": "archive", "--signature": "signature", "--config": "config" }[rest[i]];
    if (!key || rest[i + 1] === undefined || key in opts) return null;
    opts[key] = rest[i + 1];
  }
  return opts.archive && opts.signature ? opts : null;
}

/**
 * Run the installer; returns the exit code. `io` replaces the world for tests: env, stdout, stderr (each {write}), run
 * (a tool runner), fetch, connect, ask (or null for no terminal), signer (in place of installer/signer.pub), nodeVersion.
 */
export async function main(argv, io = {}) {
  const env = io.env ?? process.env;
  const secrets = [];
  const filter = (s) => secrets.filter((x) => x.length >= 4).reduce((t, x) => t.split(x).join("[secret]"), String(s));
  const out = (s) => (io.stdout ?? process.stdout).write(`${filter(s)}\n`);
  const err = (s) => (io.stderr ?? process.stderr).write(`${filter(s)}\n`);
  const opts = parseArgs(argv);
  if (!opts) { err(USAGE); return 2; }
  try {
    // (1) preflight: no connection
    let archive, signature;
    try { archive = readFileSync(opts.archive); signature = readFileSync(opts.signature); }
    catch { throw new PreflightError("the archive or signature file cannot be read"); }
    const signer = io.signer ?? pinnedSigner();
    const release = preflight({ archive, signature, signer, env, run: io.run ?? runTool, nodeVersion: io.nodeVersion });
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
    const client = await connect(values.SDD_DATABASE_URL, { ca: readFileSync(values.SDD_DATABASE_CA_FILE, "utf8") });
    let applied;
    try { await client.connect(); applied = await readAppliedMigrations(client); } finally { await client.end?.().catch(() => {}); }
    const pending = compareMigrations(release.migrations, applied);
    if (opts.mode === "install" && applied.length) throw new PreflightError(`the database already holds ${applied.length} migrations; use upgrade`);
    if (opts.mode === "upgrade" && !applied.length) throw new PreflightError("the database holds no migrations; use install");
    const at = applied.length ? applied[applied.length - 1].version : "none";
    // The database records no release version until T-DIST01-05 writes one, so the same migrations do not mean the same
    // release (the application may differ): this run ends at 3 either way.
    if (!pending.length) out(`database: at ${at}, the same migrations as this release; none pending`);
    else out(`database: at ${at}; ${pending.length} migrations of this release pending (${pending[0].version} to ${pending[pending.length - 1].version})`);
    out("stopped: apply, deploy, verify and the report are not in this installer yet (T-DIST01-05); nothing was written");
    return 3;
  } catch (e) {
    if (e instanceof PreflightError || e instanceof SignatureError || e instanceof ConfigError) { err(`refused: ${e.message}`); return 1; }
    const code = typeof e?.code === "string" && /^[A-Z0-9_]{1,40}$/.test(e.code) ? ` (${e.code})` : "";
    const name = typeof e?.name === "string" && /^[A-Za-z]{1,40}$/.test(e.name) ? e.name : "Error";
    err(`refused: an unexpected ${name}${code}; nothing was written`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; });
}
