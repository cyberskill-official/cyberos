// Installer preflight (T-DIST01-04; ADR-009 Decision 2; AC-DIST-05, plan §6 DIST-05). Everything here runs before any
// connection is opened: the ambient environment, tool versions, the release's signature against the pinned signer, and
// every member of the archive against release.json (the release tool's verify, sdd/tools/sdd_release.py, ported: same
// allow-list, same link rules, same size bounds). compareMigrations is the version comparison with the target database;
// the caller reads the database's applied migrations only after everything else here has passed.
import { createHash } from "node:crypto";
import { TextDecoder } from "node:util";
import { gunzipSync } from "node:zlib";
import { verifySshsig } from "./signature.mjs";

export const FORMAT = "cyberos/sdd-release/v1";
export const MAX_MEMBER = 512 * 1024 * 1024;
export const MAX_ARCHIVE = 2 * 1024 * 1024 * 1024;
const VERSION = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/;

// The tools the installer runs, and the versions it accepts (Supabase CLI: the version pinned for migrations, DEC-066).
export const NODE_MAJOR_MIN = 22;
export const TOOLS = [{ name: "supabase", args: ["--version"], version: "2.119.0" },
  { name: "vercel", args: ["--version"], version: "58.5.1" }];   // deploy, Stephen's choice A (2026-10-29)

export class PreflightError extends Error {
  constructor(message) { super(message); this.name = "PreflightError"; }
}

// ---------- ambient environment ----------
// A database URL or libpq setting in the environment would be used by a tool in place of the configured target, or
// weaken its TLS; Node's TLS settings below would weaken certificate checks of every HTTPS and database connection.
const NODE_OPTIONS_REFUSED = /--(?:use-openssl-ca|use-system-ca|openssl-config|openssl-legacy-provider|openssl-shared-config|tls-min-v1\.[01]|tls-keylog|insecure-http-parser|tls-cipher-list)\b/;

/** The names of the ambient variables the installer refuses, with the reason (never the value). */
export function ambientRefusals(env) {
  const out = [];
  for (const name of Object.keys(env).sort()) {
    const v = env[name];
    if (v === undefined) continue;
    if (name === "DATABASE_URL") out.push(`${name} is set (the installer connects only to the configured database)`);
    else if (/^PG[A-Z_]*$/.test(name)) out.push(`${name} is set (a libpq setting would override the configured connection)`);
    else if (name === "NODE_TLS_REJECT_UNAUTHORIZED" && v !== "1") out.push(`${name} turns off certificate verification`);
    else if (name === "NODE_EXTRA_CA_CERTS" || name === "SSL_CERT_FILE" || name === "SSL_CERT_DIR") out.push(`${name} adds trusted certificate authorities`);
    else if (name === "OPENSSL_CONF" || name === "OPENSSL_MODULES") out.push(`${name} changes how OpenSSL checks certificates`);
    // Node accepts underscores for dashes in option names (review L-1 of PR #369)
    else if (name === "NODE_OPTIONS" && NODE_OPTIONS_REFUSED.test(v.replace(/_/g, "-"))) out.push(`${name} weakens TLS`);
  }
  return out;
}

// ---------- tool versions ----------
/** Refuse a Node older than NODE_MAJOR_MIN and a missing or other-version tool. `run(cmd, args)` → {status, stdout}. */
export function checkTools(run, nodeVersion = process.versions.node) {
  const problems = [];
  if (Number(String(nodeVersion).split(".")[0]) < NODE_MAJOR_MIN) problems.push(`node ${nodeVersion} is older than ${NODE_MAJOR_MIN}`);
  for (const t of TOOLS) {
    let r;
    try { r = run(t.name, t.args); } catch { r = { status: -1, stdout: "" }; }
    const got = String(r?.stdout ?? "").trim().split(/\s+/).pop();
    if (r?.status !== 0) problems.push(`${t.name} is not installed or did not run (version ${t.version} is needed)`);
    else if (got !== t.version) problems.push(`${t.name} is version ${got || "unknown"}; version ${t.version} is needed`);
  }
  if (problems.length) throw new PreflightError(`tool versions: ${problems.join("; ")}`);
}

// ---------- archive paths (sdd_release.py ALLOW, path_refusal) ----------
const NAME = "[A-Za-z0-9_@()\\[\\]+,=~-][A-Za-z0-9_@()\\[\\]+.,=~-]*";
const OUTPUT = "[^/\\x00-\\x1f\\x7f]+";
const ALLOW = [
  "app/(config|flags)\\.json", `app/(static|functions)(/${OUTPUT})+`, `app-files(/${OUTPUT})+`,
  "migrations/\\d{4}_[a-z0-9_]+\\.sql", `installer(/${NAME})+`,
  "schema\\.snapshot\\.sql", "privilege-catalog\\.json", "kit\\.json", "guide/operator\\.md",
  "release-notes\\.md", "licence-notice\\.md", "release\\.json",
].map((p) => new RegExp(`^(?:${p})$`));
const APPROVED = ["sdd/constitution.md", "sdd/specs/", "sdd/plan/", "sdd/tasks/"];

/** Why `path` may not be in a release, or null. */
export function pathRefusal(path) {
  const parts = path.split("/");
  const low = path.toLowerCase();
  const lparts = low.split("/");
  if (parts.some((x) => x === "" || x === "." || x === "..")) return "is not a plain relative path";
  if (lparts.includes(".git")) return "is repository history (.git)";
  if (lparts.some((x) => x.startsWith(".env"))) return "is an .env file";
  if (lparts.includes(".vercel")) return "is a deployment's project link (.vercel)";
  if (`/${low}/`.includes("/sdd/records/")) return "is from sdd/records/";
  // vercel build's records of the build (sdd_release.py BUILD_RECORDS, dist01-09-build-host)
  if (/^app\/(builds\.json|diagnostics\/.*|static\/_next\/__private\/.*)$/s.test(path)) return "is a record of the build, not part of the application";
  if (APPROVED.some((a) => `/${low}`.includes(`/${a}`))) return "is an approved-subject file";
  if (!ALLOW.some((re) => re.test(path))) return "is outside the release allow-list";
  return null;
}

/** Where following the link `name` lands, as an archive path (sdd_release.resolve_link). */
export function resolveLink(name, links, files) {
  let parts = name.split("/");
  const done = [];
  let hops = 0;
  while (parts.length) {
    const part = parts.shift();
    if (part === "" || part === ".") continue;
    if (part === "..") {
      if (done.length <= 2) throw new PreflightError(`${name}: a link resolves outside its top directory`);
      done.pop();
      continue;
    }
    const cur = [...done, part].join("/");
    if (links.has(cur)) {
      if (++hops > 40) throw new PreflightError(`${name}: a link cycle`);
      const t = links.get(cur);
      if (!t || t.startsWith("/") || t.includes("\\") || t.includes("\0")) throw new PreflightError(`${cur}: a link with an absolute or odd target`);
      parts = [...t.split("/"), ...parts];
      continue;
    }
    done.push(part);
  }
  const out = done.join("/");
  if (!out.startsWith("app/")) throw new PreflightError(`${name}: a link resolves outside app/`);
  if (name === out || name.startsWith(`${out}/`)) throw new PreflightError(`${name}: a link to itself or a directory above it (a loop)`);
  if (!files.has(out) && ![...files].some((n) => n.startsWith(`${out}/`))) throw new PreflightError(`${name}: a link to nothing in the release`);
  return out;
}

function linkRefusal(name, target, links, files) {
  const top = name.split("/").slice(0, 2).join("/");
  if (top !== "app/static" && top !== "app/functions") return "is a symlink outside app/static and app/functions";
  if (!target || target.startsWith("/") || target.includes("\\") || target.includes("\0")) return "is a symlink with an absolute or odd target";
  let out;
  try { out = resolveLink(name, links, files); } catch (e) { return `is a symlink that does not resolve inside the release (${e.message})`; }
  if (out !== top && !out.startsWith(`${top}/`)) return `is a symlink out of ${top}/`;
  if (!files.has(out) && dirLinkLoop(name, links, files)) return "is a symlink in a loop of directory links";
  return null;
}

/** sdd_release.py _dir_link_loop: the directory link `name` shows, at any depth through other links, a link leading back to
 *  it, so a walker following directory links would never end (PR #367 review 6450259306 L1: a loop through two links). */
function dirLinkLoop(name, links, files) {
  const targetDir = (l) => { let o; try { o = resolveLink(l, links, files); } catch { return null; } return files.has(o) ? null : o; };
  const seen = new Set(); const todo = [name];
  while (todo.length) {
    const o = targetDir(todo.pop());
    if (o === null) continue;
    for (const m of links.keys()) {
      if (m.startsWith(`${o}/`) && !seen.has(m)) { if (m === name) return true; seen.add(m); todo.push(m); }
    }
  }
  return false;
}

// ---------- archive reading (gzip tar, USTAR as the release tool writes it) ----------
const field = (h, from, len) => { const b = h.subarray(from, from + len); const z = b.indexOf(0); return (z < 0 ? b : b.subarray(0, z)).toString("utf8"); };
const octal = (h, from, len) => {
  const s = field(h, from, len).trim();
  if (!/^[0-7]+$/.test(s)) throw new PreflightError("the archive is not a gzip tar: a header field is not octal");
  return parseInt(s, 8);
};

/** {files: Map<name, Buffer>, links: Map<name, target>} of a release archive, refusing what verify refuses. The bounds are
 *  MAX_MEMBER and MAX_ARCHIVE; the tests give smaller ones (pr369-review-lows L-3), so that each bound is tested without
 *  gigabytes of data. The gunzip output may pass the archive bound by 64 MiB, for the tar headers and padding. */
export function readArchive(archive, { maxMember = MAX_MEMBER, maxArchive = MAX_ARCHIVE } = {}) {
  let tar;
  try { tar = gunzipSync(archive, { maxOutputLength: maxArchive + 64 * 1024 * 1024 }); }
  catch (e) {
    if (e instanceof RangeError || e?.code === "ERR_BUFFER_TOO_LARGE") throw new PreflightError("the archive exceeds its size bound");
    throw new PreflightError("the archive is not a gzip tar");
  }
  const files = new Map(), links = new Map(), lower = new Set();
  let pos = 0, total = 0;
  for (;;) {
    if (pos + 512 > tar.length) throw new PreflightError("the archive is not a gzip tar: it ends inside a header");
    const h = tar.subarray(pos, pos + 512);
    if (h.every((b) => b === 0)) break;
    let sum = 0;
    for (let i = 0; i < 512; i++) sum += i >= 148 && i < 156 ? 32 : h[i];
    if (sum !== octal(h, 148, 8)) throw new PreflightError("the archive is not a gzip tar: a header checksum is wrong");
    const prefix = field(h, 345, 155);
    const name = prefix ? `${prefix}/${field(h, 0, 100)}` : field(h, 0, 100);
    const type = String.fromCharCode(h[156] || 48);
    const size = octal(h, 124, 12);
    pos += 512;
    if (type !== "0" && type !== "2") throw new PreflightError(`${name}: not a regular file or symlink`);
    const why = pathRefusal(name);
    if (why) throw new PreflightError(`${name} ${why}`);
    if (lower.has(name.toLowerCase())) throw new PreflightError(`${name}: listed twice (in any case)`);
    lower.add(name.toLowerCase());
    if (type === "2") { links.set(name, field(h, 157, 100)); continue; }
    if (size > maxMember || total + size > maxArchive) throw new PreflightError(`${name}: the archive exceeds its size bound`);
    if (pos + size > tar.length) throw new PreflightError(`${name}: the archive ends inside this member`);
    total += size;
    files.set(name, Buffer.from(tar.subarray(pos, pos + size)));
    pos += Math.ceil(size / 512) * 512;
  }
  return { files, links };
}

/**
 * Verify a release as the release tool does: the signature against `signer`, then every member against the allow-list
 * and release.json (path, SHA-256 and size; none missing, none extra; symlinks as listed), and the manifest's format
 * and version. Returns {manifest, files, links}; files excludes release.json.
 */
export function verifyRelease(archive, signature, signer) {
  verifySshsig(archive, signature, signer);
  const { files, links } = readArchive(archive);
  if (!files.has("release.json")) throw new PreflightError("the archive has no release.json");
  let manifest;
  const manifestText = files.get("release.json").toString("utf8");
  try { manifest = JSON.parse(manifestText); } catch { throw new PreflightError("release.json is not JSON"); }
  files.delete("release.json");
  if (!manifest || typeof manifest !== "object" || manifest.format !== FORMAT || typeof manifest.version !== "string" || !VERSION.test(manifest.version))
    throw new PreflightError(`release.json is not a ${FORMAT} manifest with a version`);
  // a candidate names its number N (sdd-vX.Y.Z-candidate.N, DEC-247), a release names none
  if (manifest.candidate === true) {
    // JSON.parse reads 1.0 and 1e0 as the integer 1, and the Python tools refuse them. The text must write each
    // candidate_number as an integer (candidate-numbering-lows)
    // A wrong value shows as JSON.stringify gives it. A value that is too large shows as Infinity, as in Python. Python's
    // json.dumps can show other wrong values in a different text form, for example 0.0 or {"a": 1}. A good value in a wrong
    // text form shows as the text writes it. (review round 3 L-1, review round 4 F-2, review round 5 L-4, L-5)
    if (!("candidate_number" in manifest)) throw new PreflightError("release.json marks a candidate without its candidate_number");
    const n = manifest.candidate_number;
    if (!Number.isInteger(n) || n < 1 || n > 999999)
      throw new PreflightError(`release.json writes candidate_number as ${typeof n === "number" && !Number.isFinite(n) ? String(n) : JSON.stringify(n)}; write it as an integer from 1 to 999999`);
    const written = [...manifestText.matchAll(/"candidate_number"\s*:\s*([^,}\s]*)/g)].map((m) => m[1]);
    if (!written.length) throw new PreflightError("release.json writes the candidate_number key in an escaped form; write the key as plain text");
    const bad = written.find((w) => !/^[1-9][0-9]{0,5}$/.test(w));
    if (bad !== undefined) throw new PreflightError(`release.json writes candidate_number as ${bad}; write it as an integer from 1 to 999999`);
  } else if (manifest.candidate !== false || "candidate_number" in manifest) throw new PreflightError("release.json is neither a release nor a numbered candidate");
  const entries = manifest.files;
  if (!Array.isArray(entries) || entries.some((f) => !f || typeof f !== "object" || typeof f.path !== "string")) throw new PreflightError("release.json lists no files");
  const listed = new Map();
  for (const f of entries) {
    if (listed.has(f.path) || f.path === "release.json") throw new PreflightError(`release.json lists ${f.path} wrongly (twice, or itself)`);
    listed.set(f.path, f);
  }
  const differ = [...new Set([...listed.keys(), ...files.keys()])].filter((n) => !(listed.has(n) && files.has(n))).sort();
  if (differ.length) throw new PreflightError(`release.json and the archive differ: ${differ.slice(0, 5).join(", ")}`);
  for (const [n, d] of files) {
    const want = listed.get(n);
    if (createHash("sha256").update(d).digest("hex") !== want.sha256 || d.length !== want.size)
      throw new PreflightError(`${n} does not match its SHA-256 and size in release.json`);
  }
  const want = manifest.links ?? [];
  const wantMap = Array.isArray(want) && want.every((l) => l && typeof l === "object") ? new Map(want.map((l) => [l.path, l.target])) : null;
  if (!wantMap || wantMap.size !== want.length || wantMap.size !== links.size || [...links].some(([n, t]) => wantMap.get(n) !== t))
    throw new PreflightError("release.json and the archive's symlinks differ");
  const names = new Set([...files.keys(), "release.json"]);
  for (const [n, t] of links) {
    const why = linkRefusal(n, t, links, names);
    if (why) throw new PreflightError(`${n} ${why}`);
  }
  const under = [...files.keys(), ...links.keys()].sort().find((n) => n.split("/").some((_, i, p) => i > 0 && links.has(p.slice(0, i).join("/"))));
  if (under) throw new PreflightError(`${under} lies beneath a symlink member`);
  // the functions' traced project files travel in app-files/, exactly those the filePathMaps name (sdd_release.traced_mismatch)
  const need = tracedPaths(files);
  const have = new Set([...files.keys()].filter((n) => n.startsWith("app-files/")).map((n) => n.slice("app-files/".length)));
  const missing = [...need].filter((p) => !have.has(p)).sort(), extra = [...have].filter((p) => !need.has(p)).sort();
  if (missing.length || extra.length)
    throw new PreflightError(`the functions' traced files and app-files/ differ: missing ${missing.slice(0, 3).join(", ") || "none"}, extra ${extra.slice(0, 3).join(", ") || "none"}`);
  return { manifest, files, links };
}

/** The project paths the prebuilt functions name in their filePathMap (sdd_release.traced_paths): a refused path throws. */
export function tracedPaths(files) {
  const out = new Set();
  for (const [name, data] of files) {
    if (!name.startsWith("app/functions/") || !name.endsWith("/.vc-config.json")) continue;
    let cfg;
    try { cfg = JSON.parse(new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(data)); } catch { cfg = null; }
    if (!cfg || typeof cfg !== "object" || Array.isArray(cfg)) throw new PreflightError(`${name} is not a JSON object`);
    const map = cfg.filePathMap ?? {};
    if (typeof map !== "object" || Array.isArray(map)) throw new PreflightError(`${name}: filePathMap is not an object`);
    for (const v of Object.values(map)) {
      const why = typeof v === "string" && v ? pathRefusal(`app-files/${v}`) : "is not a path";
      if (why) throw new PreflightError(`${name}: filePathMap names ${JSON.stringify(v)}, which ${why}`);
      out.add(v);
    }
  }
  return out;
}

/** X.Y.Z for a release, X.Y.Z-candidate.N for candidate N: the version as its tag names it (DEC-247). */
export const releaseName = (manifest) => manifest.version + (manifest.candidate ? `-candidate.${manifest.candidate_number}` : "");
/** The form of a name that releaseName gives a manifest that verifyRelease accepts: N is 1 to 999999, the range of the
 *  candidate check in verifyRelease. cli.mjs checks --target with it; a test ties the two (pr500-review-lows L-1). */
export const RELEASE_NAME = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-candidate\.[1-9][0-9]{0,5})?$/;

// ---------- version comparison ----------
/** The release's migrations in order, as {version, name} ("migrations/0094_first_owner.sql" → 0094, first_owner). */
export function releaseMigrations(files) {
  return [...files.keys()].filter((n) => n.startsWith("migrations/")).sort()
    .map((n) => { const f = n.slice("migrations/".length, -".sql".length); return { version: f.slice(0, 4), name: f.slice(5) }; });
}

/**
 * Compare the database's applied migrations ({version, name}, in order) with the release's. The applied list must be a
 * prefix of the release's: a database holding a migration the release does not (newer, or diverged) is refused.
 * Returns the release's pending migrations.
 */
export function compareMigrations(release, applied) {
  const at = (l) => (l.length ? l[l.length - 1].version : "none");
  for (let i = 0; i < applied.length; i++) {
    const a = applied[i], r = release[i];
    if (r && a.version === r.version && (a.name ?? "") === r.name) continue;
    if (!r || a.version > at(release))
      throw new PreflightError(`the database is newer than this release (database at ${at(applied)}, release at ${at(release)}); an older release is never applied`);
    throw new PreflightError(`the database's migrations are not a prefix of this release's (first difference at ${a.version}); nothing is applied`);
  }
  return release.slice(applied.length);
}

/**
 * Every check that needs no connection, in order: ambient variables, tool versions, then the release. `run` runs a tool
 * (see checkTools). Returns {manifest, files, links, migrations}.
 */
export function preflight({ archive, signature, signer, env, run, nodeVersion }) {
  const ambient = ambientRefusals(env);
  if (ambient.length) throw new PreflightError(`ambient environment: ${ambient.join("; ")}; unset them and run again`);
  checkTools(run, nodeVersion);
  const release = verifyRelease(archive, signature, signer);
  return { ...release, migrations: releaseMigrations(release.files) };
}
