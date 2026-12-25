// Install report (T-DIST01-05; ADR-009 Decision 2 "Report"; AC-DIST-02): install-report.json lists the release version,
// the digest of the archive and of every file, the schema version, the configuration digest (a SHA-256 over the non-secret
// values and the names of the secret ones), the steps and checks with their results, and the operator. Before it is
// written its text is scanned: a configured secret, or anything shaped like a credential (a JWT, a Supabase secret key, a
// database URL with a password, a private key, a Google OAuth client secret), stops the write. The file is created, never
// overwritten.
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { FIELDS } from "./config.mjs";
import { withoutHidden } from "./unseen.mjs";

export const REPORT_FORMAT = "cyberos/sdd-install-report/v1";

export class ReportError extends Error {
  constructor(message) { super(`report: ${message}`); this.name = "ReportError"; }
}

/** SHA-256 over the non-secret values (name=value) and the names of the secret ones (name=<secret>), in FIELDS order. */
export function configDigest(values) {
  const lines = FIELDS.map((f) => `${f.name}=${f.secret ? "<secret>" : values[f.name] ?? ""}`);
  return createHash("sha256").update(lines.join("\n") + "\n").digest("hex");
}

// Shapes a report never carries, whatever the configuration (the names in this list are the reasons a write is refused).
const SHAPES = [
  ["a JWT", /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/],
  ["a Supabase secret key", /\bsb_secret_[A-Za-z0-9_-]{8,}/],
  ["a database URL with a password", /\bpostgres(?:ql)?:\/\/[^\s:/@"]+:[^\s@/"]+@/i],
  ["a private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["a Google OAuth client secret", /\bGOCSPX-[A-Za-z0-9_-]{8,}/],
];

// a control character as JSON writes it (not the tab and the line feed): the scanned texts are JSON. An escaped backslash is matched
// first and stays, so the letter after it is text and not a part of a control character
const ESCAPED_CONTROL = /\\\\|\\u00[01][0-9a-f]|\\[bfr]/gi;

/** Why `text` may not be written: a configured secret (named by its variable) or a credential shape. Empty when clean. A person types
 *  some of the text (the operator and the reason), and a character that draws nothing hides a secret from a rule. So the text is read
 *  as it is, and again without these characters (unseen-other-scans). */
export function secretFindings(text, secrets = {}) {
  const bare = withoutHidden(text.replace(ESCAPED_CONTROL, (m) => (m === "\\\\" ? m : "")));
  const out = findingsIn(text, secrets);
  if (bare !== text) out.push(...findingsIn(bare, Object.fromEntries(Object.entries(secrets).map(([name, value]) => [name, value && withoutHidden(value)]))));
  return [...new Set(out)];
}
function findingsIn(text, secrets) {
  const out = [];
  // each value as it is, and as JSON writes it (a quote or backslash in it comes out escaped)
  for (const [name, value] of Object.entries(secrets))
    if (value && value.length >= 4 && (text.includes(value) || text.includes(JSON.stringify(value).slice(1, -1)))) out.push(`the value of ${name}`);
  for (const [what, re] of SHAPES) if (re.test(text)) out.push(what);
  return out;
}

/** The report object. `files` are release.json's entries; `steps` and `checks` as recorded. */
export function buildReport({ mode, outcome, operator, startedAt, finishedAt, manifest, archiveSha256, schemaVersion, values, steps, checks, extra = {} }) {
  return {
    ...extra,
    format: REPORT_FORMAT, mode, outcome, operator,
    started_at: startedAt, finished_at: finishedAt,
    release: { version: manifest.version, candidate: Boolean(manifest.candidate), ...(manifest.candidate ? { candidate_number: manifest.candidate_number } : {}), commit: manifest.commit, schema_version: manifest.schema_version, archive_sha256: archiveSha256 },
    schema_version: schemaVersion,
    configuration_digest: configDigest(values),
    configuration: FIELDS.map((f) => f.name),
    files: manifest.files.map((f) => ({ path: f.path, sha256: f.sha256, size: f.size })),
    steps, checks,
  };
}

/**
 * Scan and write the report to `path` (created, never overwritten). `secrets` maps a name to its value (the configured
 * secrets and the database password). Returns the SHA-256 of the written bytes; throws ReportError and writes nothing
 * when the scan finds anything.
 */
export function writeReport(path, report, secrets = {}) {
  const text = JSON.stringify(report, null, 2) + "\n";
  const found = secretFindings(text, secrets);
  if (found.length) throw new ReportError(`not written: it would carry ${[...new Set(found)].join(", ")}`);
  try { writeFileSync(path, text, { flag: "wx", mode: 0o644 }); }
  catch (e) { throw new ReportError(e?.code === "EEXIST" ? `${path} already exists; a report is never overwritten` : `${path} cannot be written`); }
  return createHash("sha256").update(text).digest("hex");
}
