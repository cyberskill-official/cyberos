// The operator's mail command and the notice values' canonical form (T-DAY01-06; ADR-012 point 5; spec REQ-DAY-06, REQ-DIST-05; plan
// §19 "Notices" and §6 rows DAY-04 and 78).
//   cli.mjs notices verify --to ADDRESS [--config FILE]
//       with the configuration as install reads it (installer/config.mjs: the file, else the environment), verified against the world,
//       sends one test message to ADDRESS through the configured SMTP provider (465 implicit TLS or 587 with STARTTLS required,
//       certificates verified, through nodemailer as the application does); only when the provider accepts it does it record, through
//       the one database connection, the host, port, user and sender, a salted scrypt digest of all five values in their canonical form
//       (a random 16-byte salt and the cost parameters stored beside it) and the time (record_mail_verification, migration 0137). The
//       password itself is never stored. It prints a report with no secret.
// The canonical form and the digest are byte-identical to app/src/domain/notices.ts (tests/installer/notices.test.ts keeps the two in
// step): host, user and sender trimmed, the port as a number, the password exactly as configured, in this fixed order.
// Security: the password reaches only the provider's sign-in and the digest; every output line passes the installer's secret filter and
// the report is scanned before it is printed. Exit codes: 0 verified and recorded, 1 refused or failed (nothing recorded), 2 usage.
import { randomBytes, scryptSync } from "node:crypto";
import { readFileSync } from "node:fs";
import { secretFindings } from "./report.mjs";
import { isReservedName } from "./config.mjs";

export const NOTICES_USAGE = "usage: cli.mjs notices verify --to ADDRESS [--config FILE]";
export const NOTICE_FIELDS = ["NOTICE_SMTP_HOST", "NOTICE_SMTP_PORT", "NOTICE_SMTP_USER", "NOTICE_SMTP_PASSWORD", "NOTICE_FROM"];
/** scrypt's cost parameters for a new verification; stored beside the digest, so a later change applies to new verifications only. */
export const DIGEST_PARAMS = Object.freeze({ N: 16384, r: 8, p: 1, keylen: 32 });
const EMAIL = /^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$/;

/** The one canonical form (ADR-012 point 5). */
export const canonicalMail = (v) => JSON.stringify([v.host.trim(), Number(String(v.port).trim()), v.user.trim(), v.password, v.from.trim()]);
/** The salted scrypt digest of the canonical form, hex. */
export const mailDigest = (v, saltHex, params = DIGEST_PARAMS) =>
  scryptSync(Buffer.from(canonicalMail(v), "utf8"), Buffer.from(saltHex, "hex"), params.keylen,
    { N: params.N, r: params.r, p: params.p, maxmem: 256 * params.N * params.r + 1024 * 1024 }).toString("hex");
/** The five values of a loaded configuration, or null when they are not set. */
export const mailValuesOf = (values) => (values.NOTICE_SMTP_HOST === undefined ? null
  : { host: values.NOTICE_SMTP_HOST, port: values.NOTICE_SMTP_PORT, user: values.NOTICE_SMTP_USER, password: values.NOTICE_SMTP_PASSWORD, from: values.NOTICE_FROM });

/** The job's recorded state as diagnostics say it (mail_status, migration 0137). */
export function mailStatusText(s) {
  if (!s?.verified_at) return "not configured";
  const iso = (t) => new Date(t).toISOString();
  return s.state === "changed_since_verification" ? `changed since verification (seen ${iso(s.state_at)})` : `verified at ${iso(s.verified_at)}`;
}

/** `notices verify --to ADDRESS [--config FILE]` → {command, to, config?}, or null for a usage error. */
export function parseNoticesArgs(argv) {
  const [notices, command, ...rest] = argv;
  if (notices !== "notices" || command !== "verify") return null;
  const opts = { command };
  for (let i = 0; i < rest.length; i += 2) {
    const key = { "--to": "to", "--config": "config" }[rest[i]];
    if (!key || rest[i + 1] === undefined || key in opts) return null;
    opts[key] = rest[i + 1];
  }
  if (!opts.to || opts.to.length > 320 || !EMAIL.test(opts.to.trim())) return null;
  opts.to = opts.to.trim();
  return opts;
}

export class NoticesError extends Error {}

/** One test message through the provider; resolves when it was accepted for `to`, else throws NoticesError naming the code only.
 *  `testOnly` (tests): the sink's port and its CA, the only trusted root for that send; verification stays on. */
export async function sendTestMessage(v, to, organization, { nodemailer, testOnly = {} }) {
  const port = Number(String(v.port).trim());
  const transport = nodemailer.createTransport({
    host: v.host.trim(), port: testOnly.port ?? port, secure: port === 465, requireTLS: port === 587,
    auth: { user: v.user.trim(), pass: v.password },
    tls: { rejectUnauthorized: true, minVersion: "TLSv1.2", ...(testOnly.ca ? { ca: [testOnly.ca] } : {}) },
    connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 30000, disableFileAccess: true, disableUrlAccess: true,
  });
  try {
    const info = await transport.sendMail({ from: v.from.trim(), to, envelope: { from: v.from.trim(), to: [to] },
      subject: `SDD test message for ${organization}`,
      text: `This is the test message of the SDD installer's notices verify for ${organization}. Email notices are on once it is accepted.\n` });
    if (info.rejected?.length || !info.accepted?.length) throw new NoticesError("the provider did not accept the test message for the address");
  } catch (e) {
    if (e instanceof NoticesError) throw e;
    const code = typeof e?.code === "string" && /^[A-Z0-9_]{1,40}$/.test(e.code) ? e.code : "an error";
    const status = Number.isInteger(e?.responseCode) ? ` ${e.responseCode}` : "";
    throw new NoticesError(`the provider did not accept the test message (${code}${status}); nothing was recorded`);
  } finally { transport.close(); }
}

/**
 * Runs `notices verify`; returns the exit code. `deps` comes from cli.mjs: loadConfig, readConfigFile, secretValues, verifyConfig and
 * io (env, fetch, connect, ask, smtp — tests only), out, err, secrets (the output filter's list) and named (the secrets by name).
 */
export async function noticesMain(argv, deps) {
  const { io, out, err, secrets } = deps;
  const opts = parseNoticesArgs(argv);
  if (!opts) { err(NOTICES_USAGE); return 2; }
  if (isReservedName(opts.to.slice(opts.to.lastIndexOf("@") + 1))) {   // installer-example-values: a test message to a mailbox no one reads
    err("notices: [installer:example_value] --to is an address at a reserved example name; give a mailbox that you read"); return 2;
  }
  try {
    const file = opts.config ? deps.readConfigFile(opts.config) : {};
    secrets.push(...Object.values(file).filter(Boolean));
    const values = await deps.loadConfig({ file, env: io.env, ask: io.ask });
    secrets.splice(0, secrets.length, ...deps.secretValues(values));
    const v = mailValuesOf(values);
    if (!v) throw new NoticesError(`${NOTICE_FIELDS.join(", ")} are not set: set all five in the configuration, then run this again`);
    await deps.verifyConfig(values, { fetch: io.fetch, connect: io.connect });
    out("configuration: every value set and verified");
    const nodemailer = (await import("nodemailer")).default;   // installer/package.json pins it
    await sendTestMessage(v, opts.to, values.ORGANIZATION_NAME, { nodemailer, testOnly: io.smtp });
    out(`test message: accepted by ${v.host.trim()} for ${opts.to}`);
    const salt = randomBytes(16).toString("hex");
    const digest = mailDigest(v, salt, DIGEST_PARAMS);
    const c = await io.connect(values.SDD_DATABASE_URL, { ca: readFileSync(values.SDD_DATABASE_CA_FILE, "utf8") });
    let r;
    try {
      await c.connect();
      r = (await c.query("select public.record_mail_verification($1, $2, $3, $4, $5, $6, $7) as r",
        [v.host.trim(), Number(String(v.port).trim()), v.user.trim(), v.from.trim(), digest, salt, JSON.stringify(DIGEST_PARAMS)])).rows[0]?.r;
    } finally { await c.end?.().catch(() => {}); }
    const report = JSON.stringify({ notices: "verified", host: v.host.trim(), port: Number(String(v.port).trim()), user: v.user.trim(), sender: v.from.trim(),
      verified_at: r?.verified_at ?? null, digest: `scrypt N=${DIGEST_PARAMS.N} r=${DIGEST_PARAMS.r} p=${DIGEST_PARAMS.p}, salted, stored` }, null, 2);
    const found = secretFindings(report, deps.named(values));
    if (found.length) throw new NoticesError(`the report would carry ${[...new Set(found)].join(", ")}; it is not printed (the settings are recorded)`);
    out(report);
    out("email notices: verified; the application sends while its five values match these (cli.mjs diagnostics shows the state)");
    return 0;
  } catch (e) {
    if (e instanceof NoticesError || e?.name === "ConfigError") { err(`refused: ${e.message}`); return 1; }
    if (e?.code === "42883") { err("refused: the database has no email notices yet; upgrade it to a release that has them"); return 1; }
    err(`failed: ${typeof e?.code === "string" && /^[A-Z0-9_]{1,40}$/.test(e.code) ? e.code : "the command did not complete"}`);
    return 1;
  }
}
