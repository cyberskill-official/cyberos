// Installer configuration (T-DIST01-04; ADR-009 Decision 2; REQ-DIST-05). Every value of the installation configuration
// (app/src/config/installation.ts, T-DIST01-01) plus what the installer itself needs: the database URL and its CA, the
// project's public and service keys, the Google OAuth client. Each value is read from the operator's configuration file
// (git-ignored, readable by its owner only), else the environment, else asked for on a terminal. There are no defaults: a
// missing or malformed value is named and stops the run. A secret is never printed or put in an error; errors name the
// variable only. The checks follow installation.ts, and a test keeps the two in step; the installer is stricter where
// a real installation needs it (https only, no local database).
import { X509Certificate } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { isIPv4, isIPv6 } from "node:net";

export class ConfigError extends Error {
  constructor(problems) {
    super(`configuration: ${problems.map((p) => `${p.variable} ${p.reason}`).join("; ")}`);
    this.name = "ConfigError";
    this.problems = problems;
  }
}

const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const isDomain = (d) => {
  const labels = d.split(".");
  return d.length <= 253 && labels.length >= 2 && labels.every((l) => LABEL.test(l)) && /^[a-z]{2,63}$/.test(labels[labels.length - 1]);
};
const httpsOrigin = (raw) => {
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password || u.pathname !== "/" || u.search || u.hash || raw.includes("?") || raw.includes("#")) return null;
  return u.origin;
};
/** An https address that may have a path, with no user, query or fragment; the value stays as configured (as entitlementEndpoint of
 *  app/src/config/installation.ts). */
const httpsAddress = (raw) => {
  let u;
  try { u = new URL(raw); } catch { return null; }
  return u.protocol !== "https:" || u.username || u.password || raw.includes("?") || raw.includes("#") ? null : raw;
};
/** A repository of an OCI registry, as RELEASE_FEED names it. */
const REPOSITORY = /^[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*(?:\/[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*)*$/;
/** A loopback, unspecified or numeric-shorthand host (127.1, 0.0.0.0, ::1, localhost): never an installation's database. It also
 *  refuses a trailing dot (localhost.), hexadecimal labels (0x7f.1, 0x7f000001) and the IPv4-compatible form ([::127.0.0.1], which
 *  normalizes to [::7f00:1]) (pr369-review-lows L-4). */
const isLocal = (raw) => {
  const h = raw.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.startsWith("/")) return true;
  if (/^[0-9.]+$/.test(h)) return isIPv4(h) ? h.startsWith("127.") || h.startsWith("0.") : true;
  if (h.split(".").every((l) => /^(?:0x[0-9a-f]*|[0-9]+)$/.test(l)) && h.includes("0x")) return true;   // inet_aton forms
  if (!isIPv6(h)) return false;
  const n = new URL(`http://[${h}]/`).hostname;   // normalized: [::1], [::], [::ffff:7f00:1], [::7f00:1]
  return n === "[::1]" || n === "[::]" || /^\[::(?:ffff:)?(?:7f|0:)/.test(n);
};
const decode = (s) => { try { return decodeURIComponent(s); } catch { return null; } };
/** The reserved names (RFC 2606, RFC 6761; installer-example-values): the guide shows them as examples, and no installation
 *  can own one, so the installer refuses them as values. One declared list: three domains with their subdomains, and four
 *  top-level names. */
export const RESERVED_DOMAINS = ["example.com", "example.net", "example.org"];
export const RESERVED_TOP_LEVEL = ["example", "test", "invalid", "localhost"];
/** True when `host` is a reserved name. `localhost: true` keeps the present rule for local development, where the value
 *  accepts localhost today (APP_ORIGIN, NOTICE_SMTP_HOST). */
export const isReservedName = (host, { localhost = false } = {}) => {
  const h = String(host).toLowerCase().replace(/\.$/, "");
  const top = h.slice(h.lastIndexOf(".") + 1);
  if (localhost && top === "localhost") return false;
  return RESERVED_DOMAINS.some((d) => h === d || h.endsWith(`.${d}`)) || RESERVED_TOP_LEVEL.includes(top);
};
const domainOf = (address) => address.slice(address.lastIndexOf("@") + 1);
/** The host of each value that names one, by variable, for the reserved-name check. */
const NAMED_HOST = {
  APP_ORIGIN: (v) => [new URL(v).hostname, { localhost: true }],
  GOOGLE_WORKSPACE_DOMAIN: (v) => [v],
  FIRST_OWNER_EMAIL: (v) => [domainOf(v)],
  NEXT_PUBLIC_SUPABASE_URL: (v) => [new URL(v).hostname],
  SDD_DATABASE_URL: (v) => { const u = new URL(v); return [u.searchParams.get("host") ?? decode(u.hostname) ?? ""]; },
  NOTICE_SMTP_HOST: (v) => [v, { localhost: true }],
  NOTICE_FROM: (v) => [domainOf(v)],
  ENTITLEMENT_ENDPOINT: (v) => [new URL(v).hostname],
  RELEASE_FEED: (v) => [new URL(v).hostname],
};
export const RESERVED_REASON = "is a reserved example name [installer:example_value] (example.com, example.net, example.org and their " +
  "subdomains, and names under .example, .test, .invalid and .localhost belong to no installation): give the installation's own value";
const JWT = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const jwtClaims = (t) => { try { return JSON.parse(Buffer.from(t.split(".")[1], "base64url").toString("utf8")); } catch { return null; } };
/** The project ref a Supabase URL or database URL names, or null. */
const supabaseRef = (host, user = "") => {
  let m = /^([a-z0-9]{20})\.supabase\.co$/.exec(host) || /^db\.([a-z0-9]{20})\.supabase\.co$/.exec(host);
  if (m) return m[1];
  m = /\.pooler\.supabase\.com$/.test(host) ? /^[a-z_]+\.([a-z0-9]{20})$/.exec(user) : null;
  return m ? m[1] : null;
};

/**
 * The values, in the order they are asked for. `check(value, values)` returns the normalized value or null when
 * malformed; `secret` values are never printed and stay out of anything written.
 */
export const FIELDS = [
  { name: "APP_ORIGIN", expect: "the application's origin, https://<host>[:port] with no path", check: httpsOrigin },
  { name: "GOOGLE_WORKSPACE_DOMAIN", expect: "the Google Workspace domain people sign in with (the part after @ in your work addresses)",
    check: (v) => (isDomain(v.toLowerCase()) ? v.toLowerCase() : null) },
  { name: "ORGANIZATION_NAME", expect: "the organization's name, 1 to 200 characters on one line",
    // eslint-disable-next-line no-control-regex -- a control character is what this check refuses
    check: (v) => (v.length <= 200 && !/[\u0000-\u001f\u007f]/.test(v) ? v : null) },
  { name: "FIRST_OWNER_EMAIL", expect: "the first owner's email address, inside GOOGLE_WORKSPACE_DOMAIN",
    check: (v, all) => {
      const e = v.toLowerCase();
      const m = /^([a-z0-9.!#$%&'*+/=?^_`{|}~-]+)@([^@\s]+)$/.exec(e);
      const domain = all.GOOGLE_WORKSPACE_DOMAIN?.toLowerCase();
      return m && !m[1].startsWith(".") && !m[1].endsWith(".") && !m[1].includes("..") && m[2] === domain ? e : null;
    } },
  { name: "NEXT_PUBLIC_SUPABASE_URL", expect: "the Supabase project URL, https://<ref>.supabase.co with no path", check: httpsOrigin },
  { name: "NEXT_PUBLIC_SUPABASE_ANON_KEY", expect: "the project's public (anon or publishable) key, never the service key",
    check: (v) => (/^sb_publishable_[A-Za-z0-9_-]{10,}$/.test(v) || (JWT.test(v) && jwtClaims(v)?.role === "anon") ? v : null) },
  { name: "SUPABASE_SERVICE_ROLE_KEY", secret: true, expect: "the project's service-role (or secret) key",
    check: (v) => (/^sb_secret_[A-Za-z0-9_-]{10,}$/.test(v) || (JWT.test(v) && jwtClaims(v)?.role === "service_role") ? v : null) },
  { name: "SDD_DATABASE_URL", secret: true,
    expect: "the database's postgres:// URL with user and a password of 12 characters or more, on a remote host, sslmode absent or verify-full",
    check: (v) => {
      let u;
      try { u = new URL(v); } catch { return null; }
      const host = u.searchParams.get("host") ?? decode(u.hostname);
      const mode = u.searchParams.get("sslmode");
      const ssl = u.searchParams.get("ssl");
      if (!/^postgres(ql)?:$/.test(u.protocol) || !host || isLocal(host) || !u.username || !u.password) return null;
      if (decode(u.username) === null || decode(u.password) === null) return null;
      // 12 characters at least: the output filter and the report's secret scan look for the password, and a short one
      // (four digits) would match a timestamp or a digest by chance and stop the report after a good install
      if (decode(u.password).length < 12) return null;
      if ((mode !== null && mode !== "verify-full") || ssl === "false" || ssl === "0") return null;
      return v;
    } },
  { name: "SDD_DATABASE_CA_FILE", expect: "the path of the database's CA certificate (PEM), current and a CA",
    check: (v) => {
      try {
        const cert = new X509Certificate(readFileSync(v));
        return cert.ca && new Date(cert.validTo) > new Date() && new Date(cert.validFrom) <= new Date() ? v : null;
      } catch { return null; }
    } },
  { name: "GOOGLE_OAUTH_CLIENT_ID", expect: "the Google OAuth client ID, <number>-<id>.apps.googleusercontent.com",
    check: (v) => (/^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(v) ? v : null) },
  { name: "GOOGLE_OAUTH_CLIENT_SECRET", secret: true, expect: "the Google OAuth client secret, one token without spaces",
    check: (v) => (/^[A-Za-z0-9_-]{10,}$/.test(v) ? v : null) },
  // the application's hosting (deploy, Stephen's choice A): the token reaches only the Vercel CLI's environment
  { name: "VERCEL_TOKEN", secret: true, expect: "a Vercel access token that can deploy the project, one token without spaces",
    check: (v) => (/^[A-Za-z0-9_-]{20,}$/.test(v) ? v : null) },
  { name: "VERCEL_ORG_ID", expect: "the Vercel team or account id that owns the project (team_... or the account's id)",
    check: (v) => (/^(team_)?[A-Za-z0-9]{10,}$/.test(v) ? v : null) },
  { name: "VERCEL_PROJECT_ID", expect: "the Vercel project id, prj_...",
    check: (v) => (/^prj_[A-Za-z0-9]{10,}$/.test(v) ? v : null) },
  // email notices (T-DAY01-06; ADR-012 point 5; REQ-DIST-05): optional, all five or none, no default, never asked for on a terminal;
  // the password is kept exactly as configured (untrimmed: it is sent as it is) and is a secret like the others
  { name: "NOTICE_SMTP_HOST", optional: true, expect: "the SMTP server's host name for email notices (with the four other NOTICE_ values)",
    check: (v) => (v.length <= 253 && /^[A-Za-z0-9.-]+$|^\[[0-9A-Fa-f:.]+\]$/.test(v) && !v.startsWith(".") && !v.startsWith("-") ? v : null) },
  { name: "NOTICE_SMTP_PORT", optional: true, expect: "465 (implicit TLS) or 587 (STARTTLS)", check: (v) => (v === "465" || v === "587" ? v : null) },
  { name: "NOTICE_SMTP_USER", optional: true, expect: "the SMTP user name, one line of at most 320 characters",
    // eslint-disable-next-line no-control-regex -- a control character is what this check refuses
    check: (v) => (v.length <= 320 && !/[\u0000-\u001f\u007f]/.test(v) ? v : null) },
  { name: "NOTICE_SMTP_PASSWORD", optional: true, secret: true, untrimmed: true, expect: "the SMTP password (or sending key), one line of at most 1000 characters",
    // eslint-disable-next-line no-control-regex -- a control character is what this check refuses
    check: (v) => (v.length <= 1000 && !/[\u0000-\u001f\u007f]/.test(v) ? v : null) },
  { name: "NOTICE_FROM", optional: true, expect: "the sender address of email notices, name@domain on your verified sending domain",
    check: (v) => (v.length <= 320 && /^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$/.test(v) ? v : null) },
  // the entitlement fetch (T-ENT01-03; ADR-018 point 6): optional and on its own, no default, never asked for on a terminal
  { name: "ENTITLEMENT_ENDPOINT", optional: true, expect: "the issuer's entitlement endpoint, an https address with no user, query or fragment",
    check: httpsAddress },
  // the release feed of the update check (T-ENT01-04; ADR-018 point 7): optional, both or none, no default, never asked for on a terminal
  { name: "RELEASE_FEED", optional: true, expect: "the release feed, https://<registry>/<repository> with no user, query or fragment (with RELEASE_FEED_TOKEN)",
    check: (v) => (httpsAddress(v) && REPOSITORY.test(new URL(v).pathname.slice(1)) && new URL(v).pathname.length <= 256 ? v : null) },
  { name: "RELEASE_FEED_TOKEN", optional: true, secret: true, expect: "the read-only grant token of the release feed, one token without spaces (with RELEASE_FEED)",
    check: (v) => (/^[A-Za-z0-9._~+/=-]{8,2000}$/.test(v) ? v : null) },
];
/** The two values of the release feed, set together or not at all. */
export const FEED_GROUP = ["RELEASE_FEED", "RELEASE_FEED_TOKEN"];
/** The optional values that are set together or not at all: the five of the email notices. */
export const OPTIONAL_GROUP = FIELDS.filter((f) => f.name.startsWith("NOTICE_")).map((f) => f.name);
const BY_NAME = new Map(FIELDS.map((f) => [f.name, f]));

// Provider key-encryption keys (T-KEYS01-01; ADR-010 point 2): optional, never asked for on a terminal. When present each is checked
// (32 random bytes in base64) and CURRENT must name a configured version; a problem names the variable, never the value. The same
// rules as app/src/config/installation.ts (tests/installer/config.test.ts keeps the two in step).
export const KEK_CURRENT = "PROVIDER_KEY_ENCRYPTION_KEY_CURRENT";
export const KEK_VERSION = /^PROVIDER_KEY_ENCRYPTION_KEY_V([1-9][0-9]{0,3})$/;
const KEK_EXPECT = "32 random bytes in base64 (openssl rand -base64 32)";
const isKekName = (n) => n === KEK_CURRENT || KEK_VERSION.test(n);
/** A strict base64 value decoding to exactly 32 bytes, else null. */
export const kekBytes = (raw) => {
  const v = raw.trim();
  if (!/^[A-Za-z0-9+/]{43}=$/.test(v)) return null;
  const b = Buffer.from(v, "base64");
  return b.length === 32 && b.toString("base64") === v ? b : null;
};
/** The key-encryption key values from the file, else the environment, checked; problems are pushed by name. */
function loadKeks(file, env, problems) {
  const names = [...new Set([...Object.keys(file), ...Object.keys(env)].filter(isKekName))].sort();
  const out = {};
  for (const n of names) {
    const fromFile = file[n]?.trim(), fromEnv = env[n]?.trim();
    if (fromFile && fromEnv && fromFile !== fromEnv) { problems.push({ variable: n, reason: "is set in both the file and the environment, differently" }); continue; }
    const v = fromFile || fromEnv;
    if (!v) continue;
    if (n === KEK_CURRENT) {
      if (!/^[1-9][0-9]{0,3}$/.test(v)) problems.push({ variable: n, reason: "is malformed (the version number of a configured PROVIDER_KEY_ENCRYPTION_KEY_V<n>)" });
      else out[n] = v;
    } else if (!kekBytes(v)) problems.push({ variable: n, reason: `is malformed (${KEK_EXPECT})` });
    else out[n] = v;
  }
  if (out[KEK_CURRENT] && !out[`PROVIDER_KEY_ENCRYPTION_KEY_V${out[KEK_CURRENT]}`] && !problems.some((p) => p.variable === `PROVIDER_KEY_ENCRYPTION_KEY_V${out[KEK_CURRENT]}`))
    problems.push({ variable: `PROVIDER_KEY_ENCRYPTION_KEY_V${out[KEK_CURRENT]}`, reason: `is not set (${KEK_CURRENT} names it, ${KEK_EXPECT})` });
  return out;
}
/** The configured key-encryption keys of loaded values: {current, keys: Map<version, Buffer>}, or null without CURRENT. */
export function configuredKeks(values) {
  const keys = new Map();
  for (const [n, v] of Object.entries(values)) { const m = KEK_VERSION.exec(n); if (m) keys.set(Number(m[1]), kekBytes(v)); }
  return values[KEK_CURRENT] ? { current: Number(values[KEK_CURRENT]), keys } : null;
}

/** Parse a KEY=VALUE file (# comments, optional matching quotes); an unknown or repeated key is refused by name. */
export function parseConfigFile(text) {
  const out = {}, problems = [];
  for (const [i, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = /^([A-Z][A-Z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!m) { problems.push({ variable: `line ${i + 1}`, reason: "is not KEY=VALUE" }); continue; }
    let v = m[2];
    if (v.length >= 2 && (v[0] === '"' || v[0] === "'") && v[v.length - 1] === v[0]) v = v.slice(1, -1);
    if (!BY_NAME.has(m[1]) && !isKekName(m[1])) problems.push({ variable: m[1], reason: "is not a configuration value the installer knows" });
    else if (m[1] in out) problems.push({ variable: m[1], reason: "is set twice in the file" });
    else out[m[1]] = v;
  }
  if (problems.length) throw new ConfigError(problems);
  return out;
}

/** Read the configuration file, refusing one that others can read (it holds secrets). */
export function readConfigFile(path, platform = process.platform) {
  let text, mode;
  try { text = readFileSync(path, "utf8"); mode = statSync(path).mode; } catch { throw new ConfigError([{ variable: "--config", reason: "names a file that cannot be read" }]); }
  if (platform !== "win32" && mode & 0o077) throw new ConfigError([{ variable: "--config", reason: "names a file others can read; chmod 600 it" }]);
  return parseConfigFile(text);
}

/**
 * Every value, from `file` (an object from readConfigFile), else `env`, else `ask(field)` when given; then each checked.
 * Throws ConfigError naming every missing, ambiguous or malformed value; returns {name: value}.
 */
export async function loadConfig({ file = {}, env = {}, ask } = {}) {
  const raw = {}, problems = [];
  for (const f of FIELDS) {
    // a value is set when it is not blank; an untrimmed one (the SMTP password) is kept exactly as configured
    const keep = (x) => (x === undefined || x.trim() === "" ? undefined : f.untrimmed ? x : x.trim());
    const fromFile = keep(file[f.name]), fromEnv = keep(env[f.name]);
    if (fromFile && fromEnv && fromFile !== fromEnv) { problems.push({ variable: f.name, reason: "is set in both the file and the environment, differently" }); continue; }
    let v = fromFile || fromEnv;
    if (!v && ask && !f.optional) v = (await ask(f))?.trim();
    if (!v) { if (!f.optional) problems.push({ variable: f.name, reason: `is not set (${f.expect})` }); }
    else raw[f.name] = v;
  }
  for (const [group, words] of [[OPTIONAL_GROUP, "the five NOTICE_ values"], [FEED_GROUP, "RELEASE_FEED and RELEASE_FEED_TOKEN"]]) {
    const some = group.filter((n) => n in raw || problems.some((p) => p.variable === n));
    if (some.length && some.length < group.length)
      for (const n of group.filter((x) => !some.includes(x)))
        problems.push({ variable: n, reason: `is not set (${words} are set together or not at all: ${BY_NAME.get(n).expect})` });
  }
  const values = {};
  for (const f of FIELDS) {
    if (!(f.name in raw)) continue;
    const v = f.check(raw[f.name], raw);
    if (v === null) problems.push({ variable: f.name, reason: `is malformed (${f.expect})` });
    else if (NAMED_HOST[f.name] && isReservedName(...NAMED_HOST[f.name](v))) problems.push({ variable: f.name, reason: RESERVED_REASON });
    else values[f.name] = v;
  }
  Object.assign(values, loadKeks(file, env, problems));
  if (!problems.length) {
    const ref = supabaseRef(new URL(values.NEXT_PUBLIC_SUPABASE_URL).hostname);
    const db = new URL(values.SDD_DATABASE_URL);
    const dbRef = supabaseRef(db.searchParams.get("host") ?? db.hostname, decode(db.username) ?? "");
    if (ref && dbRef && ref !== dbRef) problems.push({ variable: "SDD_DATABASE_URL", reason: "names another Supabase project than NEXT_PUBLIC_SUPABASE_URL" });
    for (const k of ["NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"]) {
      const claimRef = JWT.test(values[k]) ? jwtClaims(values[k])?.ref : undefined;
      if (ref && claimRef && claimRef !== ref) problems.push({ variable: k, reason: "belongs to another Supabase project than NEXT_PUBLIC_SUPABASE_URL" });
    }
  }
  if (problems.length) throw new ConfigError(problems);
  return values;
}

/** The secret values of a configuration, for the output filter: each secret, and the database password on its own. */
export function secretValues(values) {
  const out = FIELDS.filter((f) => f.secret && values[f.name]).map((f) => values[f.name]);
  for (const [n, v] of Object.entries(values)) if (KEK_VERSION.test(n) && v) out.push(v);   // key-encryption keys (ADR-010 point 2)
  if (values.SDD_DATABASE_URL) {
    const pw = new URL(values.SDD_DATABASE_URL).password;
    if (pw) out.push(pw, decode(pw) ?? pw);
  }
  return out;
}

export const keyHeaders = (key) => (JWT.test(key) ? { apikey: key, Authorization: `Bearer ${key}` } : { apikey: key });

/**
 * Check the values against the world: the application origin answers over HTTPS (any HTTP status; the certificate is
 * verified), the project accepts the public key and the service key, and the database accepts a TLS connection verified
 * against the configured CA. `fetch` and `connect(url, {ca})` (a pg client from installer/pg-connect.mjs) are passed
 * in. Throws ConfigError naming every value that failed; nothing it reads is printed.
 */
export async function verifyConfig(values, { fetch, connect, timeoutMs = 15000 }) {
  const problems = [];
  const call = async (url, init) => fetch(url, { redirect: "manual", signal: globalThis.AbortSignal.timeout(timeoutMs), ...init });
  try { await call(values.APP_ORIGIN, { method: "HEAD" }); }
  catch { problems.push({ variable: "APP_ORIGIN", reason: "is not reachable over HTTPS with a verified certificate" }); }
  const supabase = values.NEXT_PUBLIC_SUPABASE_URL;
  for (const [variable, path] of [["NEXT_PUBLIC_SUPABASE_ANON_KEY", "/auth/v1/settings"], ["SUPABASE_SERVICE_ROLE_KEY", "/auth/v1/admin/users?page=1&per_page=1"]]) {
    try {
      const r = await call(`${supabase}${path}`, { headers: keyHeaders(values[variable]) });
      await r.body?.cancel?.();
      if (r.status !== 200) problems.push({ variable, reason: `was not accepted by the project at NEXT_PUBLIC_SUPABASE_URL (HTTP ${r.status})` });
    } catch { problems.push({ variable: "NEXT_PUBLIC_SUPABASE_URL", reason: "is not reachable over HTTPS with a verified certificate" }); }
  }
  // the Vercel token reads the configured project (and so can deploy to it); its answer is not printed
  try {
    const team = values.VERCEL_ORG_ID.startsWith("team_") ? `?teamId=${encodeURIComponent(values.VERCEL_ORG_ID)}` : "";
    const r = await call(`https://api.vercel.com/v9/projects/${encodeURIComponent(values.VERCEL_PROJECT_ID)}${team}`, { headers: { Authorization: `Bearer ${values.VERCEL_TOKEN}` } });
    await r.body?.cancel?.();
    if (r.status !== 200) problems.push({ variable: "VERCEL_TOKEN", reason: `cannot read VERCEL_PROJECT_ID in VERCEL_ORG_ID (HTTP ${r.status})` });
  } catch { problems.push({ variable: "VERCEL_TOKEN", reason: "the Vercel API is not reachable over HTTPS with a verified certificate" }); }
  let client;
  try {
    client = await connect(values.SDD_DATABASE_URL, { ca: readFileSync(values.SDD_DATABASE_CA_FILE, "utf8"), connectionTimeoutMillis: timeoutMs });
    await client.connect();
    await client.query("select 1");
  } catch (e) {
    const code = typeof e?.code === "string" && /^[A-Z0-9_]{1,40}$/.test(e.code) ? `, ${e.code}` : "";
    problems.push({ variable: "SDD_DATABASE_URL", reason: `did not accept a connection verified against SDD_DATABASE_CA_FILE${code}` });
  } finally {
    await client?.end?.().catch(() => {});
  }
  if (problems.length) throw new ConfigError([...new Map(problems.map((p) => [`${p.variable} ${p.reason}`, p])).values()]);
}
