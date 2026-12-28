// The entitlement file and the installer's entitlement commands (T-ENT01-01 and -02; spec §29 REQ-ENT-01 to REQ-ENT-03, REQ-ENT-06;
// ADR-018 points 1 to 3; plan §27).
// The file is JSON: `format` "cyberos-entitlement/1", `installation_id`, `modules`, `not_after` (UTC), `serial`, `issued_at` (UTC) and
// `signature`, an SSH signature (ssh-keygen -Y sign -n cyberos-entitlement) by an ssh-ed25519 key over the canonical bytes of the other
// fields: their keys in byte order, no whitespace. The SSHSIG check is installer/signature.mjs's, the one used for the release archive.
// This module is the one implementation: the application imports it (app/src/security/entitlement.ts), as it imports signature.mjs.
//   cli.mjs entitlement FILE [--config FILE]
//       verifies FILE's signature against the release's entitlement key (installer/entitlement-signer.pub) before any connection,
//       then installs it through install_entitlement, which checks the installation id, the key's fingerprint and the serial. A refused
//       file stores nothing and the current file stays. It prints the installation id, the serial, the end and the modules, and then the
//       state of each module, and a warning when the file has ended or names a module that this release does not have.
//   cli.mjs entitlement id [--config FILE]
//       prints this installation's id (REQ-ENT-02), for the operator to ask the entitlement issuer for a file, and what the installation
//       holds now: the file's serial, its end and the state of each module.
// scripts/entitlement-signer.mjs puts the issuer's public key into the release. While entitlement-signer.pub holds comment lines only,
// every file is refused `no_signer` (fail closed). Security-sensitive (key handling): reviewed at high effort.
// Exit codes: 0 done, 1 refused or failed (nothing stored), 2 usage.
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { parseSigner, verifySshsig } from "./signature.mjs";

export const ENTITLEMENT_FORMAT = "cyberos-entitlement/1";
/** The SSHSIG namespace of an entitlement signature (ADR-018 point 1). */
export const ENTITLEMENT_NAMESPACE = "cyberos-entitlement";
/** The release's entitlement key: comment lines and at most one `ssh-ed25519` line (ADR-018 point 1). */
export const ENTITLEMENT_SIGNER_FILE = new URL("./entitlement-signer.pub", import.meta.url);
/** The largest file read, in bytes: a file is a few hundred bytes. */
export const ENTITLEMENT_FILE_MAX_BYTES = 16384;
export const ENTITLEMENT_USAGE = "usage: cli.mjs entitlement FILE [--config FILE]\n       cli.mjs entitlement id [--config FILE]";

/** The refusals application code answers before any store, each with the sentence the operator reads
 *  (app/src/domain/entitlement.ts holds the same sentences; tests/entitlement_verify.test.ts keeps the two in step). */
export const FILE_REFUSALS = Object.freeze({
  file_malformed: "The entitlement file is not in the form this release reads.",
  signature_invalid: "The entitlement file's signature does not verify with the key this release holds.",
  no_signer: "This release holds no entitlement key yet, so it accepts no entitlement file.",
});

/** A file refused before any store, with its declared code. */
export class EntitlementFileError extends Error {
  constructor(refusal, detail) {
    super(`[entitlement:${refusal}] ${FILE_REFUSALS[refusal]}${detail ? ` Detail: ${detail}` : ""}`);
    this.name = "EntitlementFileError";
    this.refusal = refusal;
  }
}

const FIELDS = ["format", "installation_id", "issued_at", "modules", "not_after", "serial", "signature"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$/;
const MODULE_ID = /^[a-z][a-z_]{0,62}$/;

/** The canonical bytes of a JSON value (ADR-018 point 1): object keys in byte order, no whitespace, strings and integers as JSON
 *  writes them. Only the values a file holds are taken. */
export function canonicalBytes(value) {
  const enc = (v) => {
    if (typeof v === "string") return JSON.stringify(v);
    if (typeof v === "number" && Number.isSafeInteger(v)) return String(v);
    if (Array.isArray(v)) return `[${v.map(enc).join(",")}]`;
    if (v && typeof v === "object") {
      const keys = Object.keys(v).sort((a, b) => Buffer.compare(Buffer.from(a, "utf8"), Buffer.from(b, "utf8")));
      return `{${keys.map((k) => `${JSON.stringify(k)}:${enc(v[k])}`).join(",")}}`;
    }
    throw new EntitlementFileError("file_malformed", "a value is not a string, an integer, a list or an object");
  };
  return Buffer.from(enc(value), "utf8");
}

/** The fingerprint of a key line: the SHA-256, in hex, of its key blob (entitlement_signers.fingerprint). A comment on the line does
 *  not change it. Throws for a line that is not one ssh-ed25519 key. */
export function keyFingerprint(signerLine) {
  return createHash("sha256").update(parseSigner(signerLine)).digest("hex");
}

/** The release's key line from entitlement-signer.pub, or null while it holds comment lines only. A second key line, or a line
 *  that is not a comment and not one ssh-ed25519 key, is refused: the file is read as the release ships it. */
export function entitlementSigner(file = ENTITLEMENT_SIGNER_FILE) {
  const lines = readFileSync(file, "utf8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  if (lines.length === 0) return null;
  if (lines.length > 1) throw new EntitlementFileError("no_signer", "entitlement-signer.pub holds more than one key line");
  try { parseSigner(lines[0]); } catch { throw new EntitlementFileError("no_signer", "entitlement-signer.pub's key line is not one ssh-ed25519 key"); }
  return lines[0];
}

/** The file read from its text, its form checked: exactly the seven fields, each of its type. Throws `file_malformed`. */
export function readEntitlementFile(text) {
  if (typeof text !== "string" || Buffer.byteLength(text, "utf8") > ENTITLEMENT_FILE_MAX_BYTES) throw new EntitlementFileError("file_malformed", "the file is too large");
  let v;
  try { v = JSON.parse(text); } catch { throw new EntitlementFileError("file_malformed", "the file is not JSON"); }
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new EntitlementFileError("file_malformed", "the file is not a JSON object");
  const keys = Object.keys(v).sort();
  if (keys.length !== FIELDS.length || keys.some((k, i) => k !== FIELDS[i])) throw new EntitlementFileError("file_malformed", `the fields are not exactly ${FIELDS.join(", ")}`);
  if (v.format !== ENTITLEMENT_FORMAT) throw new EntitlementFileError("file_malformed", `the format is not ${ENTITLEMENT_FORMAT}`);
  if (typeof v.installation_id !== "string" || !UUID.test(v.installation_id)) throw new EntitlementFileError("file_malformed", "installation_id is not a lower-case uuid");
  if (!Array.isArray(v.modules) || v.modules.length > 64 || v.modules.some((m) => typeof m !== "string" || !MODULE_ID.test(m))
      || new Set(v.modules).size !== v.modules.length) throw new EntitlementFileError("file_malformed", "modules is not a list of distinct module ids");
  for (const k of ["not_after", "issued_at"]) {
    if (typeof v[k] !== "string" || !UTC.test(v[k]) || Number.isNaN(Date.parse(v[k]))) throw new EntitlementFileError("file_malformed", `${k} is not a UTC time`);
  }
  if (typeof v.serial !== "number" || !Number.isSafeInteger(v.serial) || v.serial < 1) throw new EntitlementFileError("file_malformed", "serial is not a positive integer");
  if (typeof v.signature !== "string" || v.signature.length === 0) throw new EntitlementFileError("file_malformed", "signature is not a text");
  return v;
}

/** The bytes the signature covers: every field but the signature, canonical. */
export function signedBytes(file) {
  const { signature: _signature, ...fields } = file;
  return canonicalBytes(fields);
}

/** The file read and its signature verified with the release's key (ADR-018 points 1 and 3). Returns {file, keyFingerprint}, the
 *  fingerprint of the key that verified it, which install_entitlement checks against the release's. Throws EntitlementFileError:
 *  `no_signer` while the release holds no key, `file_malformed`, `signature_invalid`. */
export function verifyEntitlementFile(text, signer) {
  if (!signer) throw new EntitlementFileError("no_signer");
  let fingerprint;
  try { fingerprint = keyFingerprint(signer); } catch { throw new EntitlementFileError("no_signer", "the release's key line is not one ssh-ed25519 key"); }
  const file = readEntitlementFile(text);
  try { verifySshsig(signedBytes(file), file.signature, signer, ENTITLEMENT_NAMESPACE); }
  catch (e) { throw new EntitlementFileError("signature_invalid", e instanceof Error ? e.message : undefined); }
  return { file, keyFingerprint: fingerprint };
}

/** A file's text from a path, bounded in size before it is read. */
export function readEntitlementPath(path) {
  let size;
  try { size = statSync(path).size; } catch { throw new EntitlementFileError("file_malformed", "the file cannot be read"); }
  if (size > ENTITLEMENT_FILE_MAX_BYTES) throw new EntitlementFileError("file_malformed", "the file is too large");
  return readFileSync(path, "utf8");
}

/** Whether the database has the entitlement (REQ-ENT-02). The database answers, not the list of migrations: a release can bring the
 *  entitlement in a migration of any name (DEC-660). */
export async function hasEntitlement(c) {
  return (await c.query("select to_regclass('public.installation') is not null as ok")).rows[0]?.ok === true;
}

/** This installation's id through a connection: the row's, else null (a database before the entitlement, or before the installer
 *  made it). */
export async function installationIdOf(c) {
  if (!(await hasEntitlement(c))) return null;
  return (await c.query("select id::text as id from public.installation")).rows[0]?.id ?? null;
}

/** Makes the installation id when none exists (REQ-ENT-02): the given one (the upgrade's, from the file the operator installs or
 *  from a random source), else a random one in the database. Returns the id the installation holds. */
export async function makeInstallation(c, id = null) {
  return (await c.query("select public.make_installation($1::uuid)::text as id", [id])).rows[0].id;
}

/** Stores a verified file through install_entitlement (ADR-018 point 3). Returns the database's answer; a refusal throws its error,
 *  whose message carries `[entitlement:<code>]`. */
export async function installVerified(c, verified, source = "installer") {
  return (await c.query("select public.install_entitlement($1::jsonb, $2, $3) as r", [JSON.stringify(verified.file), verified.keyFingerprint, source])).rows[0].r;
}

/** The modules of this release that an entitlement file can name: each module of the declaration except the core
 *  (tests/entitlement_verify.test.ts keeps the two in step). */
export const ENTITLED_MODULES = Object.freeze(["sdd", "evolve"]);
/** Why a module is not entitled, in words, by the reason that the database gives (app/src/domain/entitlement.ts has the same words). */
export const REASON_TEXT = Object.freeze({
  not_named: "the entitlement file does not name it",
  ended: "its entitlement ended",
  missing: "no entitlement file is installed",
  invalid: "the entitlement file does not verify on this installation",
});

/** What the installation holds now, as the database decides it: the current file (null when there is none) and each module's state. */
export async function heldEntitlement(c) {
  const file = (await c.query(`select f.v ->> 'serial' as serial, f.v ->> 'not_after' as not_after, f.v -> 'modules' as modules, f.v ->> 'key_fingerprint' as key_fingerprint,
      (f.v ->> 'key_current')::boolean as key_current, (f.v ->> 'installation_id') is distinct from (select id::text from public.installation) as other_installation,
      (f.v ->> 'not_after')::timestamptz <= clock_timestamp() as ended
    from (select public.current_entitlement() as v) f where f.v is not null`)).rows[0] ?? null;
  const modules = (await c.query("select x.m as id, s.state, s.entitlement from unnest($1::text[]) with ordinality as x(m, n) cross join lateral public.module_status(x.m) s order by x.n",
    [[...ENTITLED_MODULES]])).rows;
  return { file, modules };
}
/** What heldEntitlement gives, as lines that the operator reads. A line that starts with "attention:" needs a new file. */
export function heldLines({ file, modules }) {
  const lines = [];
  if (!file) lines.push("entitlement file: none is installed");
  else {
    lines.push(`entitlement file: serial ${file.serial}, until ${file.not_after}, naming ${file.modules.join(", ") || "no module"}`);
    const unknown = file.modules.filter((m) => !ENTITLED_MODULES.includes(m));
    if (file.other_installation) lines.push("attention: the file names another installation, so it entitles nothing here; ask the entitlement issuer for a file for the installation id above");
    else if (!file.key_current) lines.push(`attention: the file is not signed with this release's key, so it entitles nothing here; ask the entitlement issuer for a new file with a serial above ${file.serial}`);
    if (file.ended) lines.push(`attention: the file has ended; ask the entitlement issuer for a new file with a serial above ${file.serial}`);
    if (unknown.length) lines.push(`attention: the file names ${unknown.join(", ")}, which this release does not have`);
  }
  for (const m of modules) lines.push(`module ${m.id}: ${m.state}${m.entitlement !== "entitled" ? `; ${REASON_TEXT[m.entitlement]}`
    : m.state === "off" ? "; it is entitled, and the organization owner switches it on, on the Organization screen's Modules tab" : ""}`);
  return lines;
}
/** The current file's serial when the release's key is another one than the key of that file, else null: the upgrade to that release
 *  turns off each module except the core (ADR-018 point 2). A release that holds no key replaces none. */
export async function replacedKeySerial(c, signer) {
  if (!signer) return null;
  const { file } = await heldEntitlement(c);
  return file && !file.other_installation && file.key_fingerprint !== keyFingerprint(signer) ? file.serial : null;
}
export const replacedKeyText = (serial) => `this release has a new entitlement key, and the installed file (serial ${serial}) is signed with the earlier one. After the upgrade each module except the core is off, and every record is kept. `
  + `Ask the entitlement issuer for a file that is signed with the new key and has a serial above ${serial}. Install it after the upgrade with cli.mjs entitlement FILE. Then the organization owner switches each module on, on the Organization screen's Modules tab`;

/** The database's refusal of a file as the operator reads it: its code and sentence, never the file. */
export function refusalText(e) {
  const m = /\[entitlement:([a-z_]+)\][^\n]*/.exec(String(e?.message ?? ""));
  return m ? m[0] : null;
}

/** `entitlement FILE|id [--config FILE]` → {command: "install", file} | {command: "id"}, with config, or null for a usage error. */
export function parseEntitlementArgs(argv) {
  const [word, target, ...rest] = argv;
  if (word !== "entitlement" || !target) return null;
  const opts = target === "id" ? { command: "id" } : { command: "install", file: target };
  if (target.startsWith("--")) return null;
  for (let i = 0; i < rest.length; i += 2) {
    if (rest[i] !== "--config" || rest[i + 1] === undefined || "config" in opts) return null;
    opts.config = rest[i + 1];
  }
  return opts;
}

/**
 * Runs `entitlement`; returns the exit code. `deps` comes from cli.mjs: loadConfig, readConfigFile, secretValues and io (env, connect,
 * ask), out, err, secrets (the output filter's list); `signer` (tests only) replaces the release's key line.
 */
export async function entitlementMain(argv, deps) {
  const { io, out, err, secrets } = deps;
  const opts = parseEntitlementArgs(argv);
  if (!opts) { err(ENTITLEMENT_USAGE); return 2; }
  try {
    // the file's form and signature first, before any configuration or connection (fail closed)
    const verified = opts.command === "install"
      ? verifyEntitlementFile(readEntitlementPath(opts.file), deps.signer !== undefined ? deps.signer : entitlementSigner()) : null;
    const file = opts.config ? deps.readConfigFile(opts.config) : {};
    secrets.push(...Object.values(file).filter(Boolean));
    const values = await deps.loadConfig({ file, env: io.env, ask: io.ask });
    secrets.splice(0, secrets.length, ...deps.secretValues(values));
    const c = await io.connect(values.SDD_DATABASE_URL, { ca: readFileSync(values.SDD_DATABASE_CA_FILE, "utf8") });
    try {
      await c.connect();
      const id = await installationIdOf(c);
      if (!id) { err("refused: this installation has no installation id yet; upgrade it to the release that brings entitlement first"); return 1; }
      if (opts.command === "id") { out(`installation id: ${id}`); for (const l of heldLines(await heldEntitlement(c))) out(l); return 0; }
      if (verified.file.installation_id !== id) {
        err(`refused: [entitlement:wrong_installation] The entitlement file names another installation id. Detail: this installation is ${id}`);
        return 1;
      }
      const r = await installVerified(c, verified, "installer");
      out(JSON.stringify({ entitlement: "installed", installation_id: id, serial: r.serial, not_after: r.not_after, modules: r.modules }, null, 2));
      for (const l of heldLines(await heldEntitlement(c)).slice(1)) out(l);   // the first line repeats what stands above
      return 0;
    } finally { await c.end?.().catch(() => {}); }
  } catch (e) {
    if (e instanceof EntitlementFileError) { err(`refused: ${e.message}`); return 1; }
    if (e?.name === "ConfigError") { err(`refused: ${e.message}`); return 1; }
    const refusal = refusalText(e);
    if (refusal) { err(`refused: ${refusal}`); return 1; }
    if (e?.code === "42883") { err("refused: the database has no entitlement yet; upgrade it to the release that brings it"); return 1; }
    err(`failed: ${typeof e?.code === "string" && /^[A-Z0-9_]{1,40}$/.test(e.code) ? e.code : "the command did not complete"}`);
    return 1;
  }
}
