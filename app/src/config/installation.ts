// Installation configuration (T-DIST01-01; spec §18 REQ-DIST-05, REQ-DIST-08; ADR-009 points 2 and 5) — the ONE place the
// application reads an organization's values: application origin, sign-in domain, organization name, first owner's email,
// and the Supabase origin the browser connects to. There are no defaults: a missing or malformed value is refused with an
// InstallationConfigError naming its variable (never echoing the value), so nothing silently falls back to another
// organization's value. The installer (T-DIST01-04) asks for, verifies and sets these; the operator guide lists them.
// Server-side reads: the values come from the hosting environment at request time (process.env by default).

type Env = Record<string, string | undefined>;

/** Variable names, as set in the hosting environment and app/.env.example. */
export const ENV = {
  appOrigin: "APP_ORIGIN",
  signInDomain: "GOOGLE_WORKSPACE_DOMAIN",
  organizationName: "ORGANIZATION_NAME",
  firstOwnerEmail: "FIRST_OWNER_EMAIL",
  supabaseUrl: "NEXT_PUBLIC_SUPABASE_URL",
} as const;

export class InstallationConfigError extends Error {
  constructor(readonly variable: string, readonly reason: "missing" | "malformed", expected: string) {
    super(`installation configuration: ${variable} is ${reason === "missing" ? "not set" : "malformed"} (${expected})`);
    this.name = "InstallationConfigError";
  }
}

const EXPECT = {
  appOrigin: "the application's origin, https://<host>[:port] with no path; http only on localhost",
  signInDomain: "the Google Workspace domain people sign in with, e.g. example.org",
  organizationName: "the organization's name, 1 to 200 characters on one line",
  firstOwnerEmail: "the first owner's email address, inside the sign-in domain",
  supabaseUrl: "the Supabase project URL, https://<ref>.supabase.co with no path; http only on localhost",
} as const;

function read(env: Env, key: keyof typeof ENV): string {
  const v = env[ENV[key]]?.trim();
  if (!v) throw new InstallationConfigError(ENV[key], "missing", EXPECT[key]);
  return v;
}
/** A hosting variable read at request time. Next.js replaces member reads of NEXT_PUBLIC_* variables on process.env with the build machine's
 *  values, and a release is built once for every installation, so those variables are read by name here (review H1 of PR #380). */
export const runtimeEnv = (name: string, env: Env = process.env): string | undefined => env[name];
const bad = (key: keyof typeof ENV) => new InstallationConfigError(ENV[key], "malformed", EXPECT[key]);

// a *.localhost name is local too, as isLocalHost (security/headers.ts) has it (pr361-review-lows nit 2)
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\]|(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+localhost)$/;
/** A bare origin: https (http only for a local host), no credentials, path, query or fragment. */
function origin(key: "appOrigin" | "supabaseUrl", raw: string): string {
  let u: URL;
  try { u = new URL(raw); } catch { throw bad(key); }
  const secure = u.protocol === "https:" || (u.protocol === "http:" && LOCAL.test(u.hostname));
  if (!secure || u.username || u.password || u.pathname !== "/" || u.search || u.hash || raw.includes("?") || raw.includes("#")) throw bad(key);
  return u.origin;
}

const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
function isDomain(d: string): boolean {
  const labels = d.split(".");
  // the top-level label: letters, or an internationalized one in punycode (xn--...; pr361-review-lows nit 1)
  return d.length <= 253 && labels.length >= 2 && labels.every((l) => LABEL.test(l)) && /^(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/.test(labels[labels.length - 1]);
}

/** APP_ORIGIN — required. */
export function appOrigin(env: Env = process.env): string {
  return origin("appOrigin", read(env, "appOrigin"));
}
/** APP_ORIGIN when it is set (validated as appOrigin), else undefined: local runs derive the origin from the request (F-041). */
export function configuredAppOrigin(env: Env = process.env): string | undefined {
  return env[ENV.appOrigin]?.trim() ? appOrigin(env) : undefined;
}
/** GOOGLE_WORKSPACE_DOMAIN — required, lower-cased; sent to Google as `hd` at sign-in. */
export function signInDomain(env: Env = process.env): string {
  const d = read(env, "signInDomain").toLowerCase();
  if (!isDomain(d)) throw bad("signInDomain");
  return d;
}
/** ORGANIZATION_NAME — required, trimmed; shown where the application names the organization. */
export function organizationName(env: Env = process.env): string {
  const n = read(env, "organizationName");
  // eslint-disable-next-line no-control-regex
  if (n.length > 200 || /[\u0000-\u001f\u007f]/.test(n)) throw bad("organizationName");
  return n;
}
/** FIRST_OWNER_EMAIL — required, lower-cased, an address at exactly the sign-in domain (REQ-DIST-07). */
export function firstOwnerEmail(env: Env = process.env): string {
  const domain = signInDomain(env);
  const e = read(env, "firstOwnerEmail").toLowerCase();
  const m = /^([a-z0-9.!#$%&'*+/=?^_`{|}~-]+)@([^@\s]+)$/.exec(e);
  if (!m || m[1].startsWith(".") || m[1].endsWith(".") || m[1].includes("..") || m[2] !== domain) throw bad("firstOwnerEmail");
  return e;
}
/** NEXT_PUBLIC_SUPABASE_URL as an origin — required; the only origin besides the application the browser may connect to. The one
 *  read of it: the server's Supabase clients, the CSP, the health probe and every store identity take it from here, so they cannot
 *  disagree about what is configured (pr361-review-lows L5). */
export function supabaseOrigin(env: Env = process.env): string {
  return origin("supabaseUrl", read(env, "supabaseUrl"));
}

export type InstallationConfig = { appOrigin: string; signInDomain: string; organizationName: string; firstOwnerEmail: string; supabaseOrigin: string };
/** Every value at once, refusing the first missing or malformed one by name. */
export function installationConfig(env: Env = process.env): InstallationConfig {
  return {
    appOrigin: appOrigin(env), signInDomain: signInDomain(env), organizationName: organizationName(env),
    firstOwnerEmail: firstOwnerEmail(env), supabaseOrigin: supabaseOrigin(env),
  };
}

// Provider key-encryption keys (T-KEYS01-01; ADR-010 point 2; REQ-KEY-08). Optional, server-only: PROVIDER_KEY_ENCRYPTION_KEY_V<n>
// holds 32 random bytes in base64 for each version still in use, PROVIDER_KEY_ENCRYPTION_KEY_CURRENT=<n> names the one new saves
// use. Never NEXT_PUBLIC_, never in the database. Without CURRENT the application serves as before. A save and a removal of a key then
// answer core:key_unavailable, and a request that would use a key is refused (app/src/domain/keys.ts configuredKeks). A malformed value is refused by its name only, never echoed.
export const PROVIDER_KEK_CURRENT = "PROVIDER_KEY_ENCRYPTION_KEY_CURRENT";
export const PROVIDER_KEK_VERSION = /^PROVIDER_KEY_ENCRYPTION_KEY_V([1-9][0-9]{0,3})$/;
export const providerKekName = (version: number) => `PROVIDER_KEY_ENCRYPTION_KEY_V${version}`;
const KEK_EXPECT = "32 random bytes in base64 (openssl rand -base64 32)";
/** The configured key-encryption keys, or null when PROVIDER_KEY_ENCRYPTION_KEY_CURRENT is not set. */
export type ProviderKeks = { current: number; keys: ReadonlyMap<number, Buffer> };
/** A strict base64 value decoding to exactly 32 bytes, else null. */
export function kekBytes(raw: string): Buffer | null {
  const v = raw.trim();
  if (!/^[A-Za-z0-9+/]{43}=$/.test(v)) return null;
  const b = Buffer.from(v, "base64");
  return b.length === 32 && b.toString("base64") === v ? b : null;
}
export function providerKeyEncryptionKeys(env: Env = process.env): ProviderKeks | null {
  const keys = new Map<number, Buffer>();
  for (const name of Object.keys(env)) {
    const m = PROVIDER_KEK_VERSION.exec(name);
    if (!m || !env[name]?.trim()) continue;
    const b = kekBytes(env[name]!);
    if (!b) throw new InstallationConfigError(name, "malformed", KEK_EXPECT);
    keys.set(Number(m[1]), b);
  }
  const cur = env[PROVIDER_KEK_CURRENT]?.trim();
  if (!cur) return null;
  if (!/^[1-9][0-9]{0,3}$/.test(cur)) throw new InstallationConfigError(PROVIDER_KEK_CURRENT, "malformed", "the version number of a configured PROVIDER_KEY_ENCRYPTION_KEY_V<n>");
  if (!keys.has(Number(cur))) throw new InstallationConfigError(providerKekName(Number(cur)), "missing", KEK_EXPECT);
  return { current: Number(cur), keys };
}

/** ENTITLEMENT_ENDPOINT (T-ENT01-03; spec REQ-UPD-02; ADR-018 point 6): optional, no default. The address of the issuer's endpoint
 *  that the daily entitlement fetch asks for a newer file. An https address with no user, query or fragment; null when unset
 *  (the fetch then sends nothing), and refused with its name when of another form. Never a value in the source (AC-DIST-06). */
export const ENTITLEMENT_ENDPOINT = "ENTITLEMENT_ENDPOINT";
export function entitlementEndpoint(env: Env = process.env): URL | null {
  const raw = env[ENTITLEMENT_ENDPOINT]?.trim();
  if (!raw) return null;
  const malformed = () => new InstallationConfigError(ENTITLEMENT_ENDPOINT, "malformed", "the issuer's entitlement endpoint, an https address with no user, query or fragment");
  let u: URL;
  try { u = new URL(raw); } catch { throw malformed(); }
  if (u.protocol !== "https:" || u.username || u.password || u.search || u.hash || raw.includes("?") || raw.includes("#")) throw malformed();
  return u;
}
/** What the installation's address of the endpoint is (DEC-572; T-ENT01-03): `set`, `not_set`, or `malformed` (an address that
 *  entitlementEndpoint refuses). The Modules tab says the last two, because the fetch then asks nothing, also while it is on. */
export const ENDPOINT_STATES = ["set", "not_set", "malformed"] as const;
export type EndpointState = (typeof ENDPOINT_STATES)[number];
export function entitlementEndpointState(env: Env = process.env): EndpointState {
  try { return entitlementEndpoint(env) ? "set" : "not_set"; }
  catch (e) { if (e instanceof InstallationConfigError) return "malformed"; throw e; }
}

// The release feed (T-ENT01-04; spec REQ-UPD-01, REQ-CH-08; ADR-018 point 7): optional, both values or none, no default, never values in
// the source (AC-DIST-06). RELEASE_FEED is the https address of the private registry repository that keeps the releases,
// https://<registry>/<repository>. RELEASE_FEED_TOKEN is the read-only grant token of this installation: a server-only secret that
// goes only to that registry and is never logged, stored or shown.
export const RELEASE_FEED = "RELEASE_FEED";
export const RELEASE_FEED_TOKEN = "RELEASE_FEED_TOKEN";
export type ReleaseFeed = { origin: string; repository: string; token: string };
const FEED_EXPECT = "the release feed, https://<registry>/<repository> with no user, query or fragment";
const FEED_TOKEN_EXPECT = "the read-only grant token of the release feed, one token without spaces; RELEASE_FEED and RELEASE_FEED_TOKEN are set together or not at all";
const REPOSITORY = /^[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*(?:\/[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*)*$/;
/** The configured feed, or null when neither value is set (the check then asks nothing). Another case is refused by name. */
export function releaseFeed(env: Env = process.env): ReleaseFeed | null {
  const raw = env[RELEASE_FEED]?.trim(), token = env[RELEASE_FEED_TOKEN]?.trim();
  if (!raw && !token) return null;
  if (!raw) throw new InstallationConfigError(RELEASE_FEED, "missing", FEED_EXPECT);
  let u: URL;
  try { u = new URL(raw); } catch { throw new InstallationConfigError(RELEASE_FEED, "malformed", FEED_EXPECT); }
  const repository = u.pathname.slice(1);
  if (u.protocol !== "https:" || u.username || u.password || raw.includes("?") || raw.includes("#") || repository.length > 255 || !REPOSITORY.test(repository))
    throw new InstallationConfigError(RELEASE_FEED, "malformed", FEED_EXPECT);
  if (!token) throw new InstallationConfigError(RELEASE_FEED_TOKEN, "missing", FEED_TOKEN_EXPECT);
  if (!/^[A-Za-z0-9._~+/=-]{8,2000}$/.test(token)) throw new InstallationConfigError(RELEASE_FEED_TOKEN, "malformed", FEED_TOKEN_EXPECT);
  return { origin: u.origin, repository, token };
}
/** What the feed's configuration is: `set`, `not_set`, or `malformed` (a value that releaseFeed refuses, or one without the other). */
export function releaseFeedState(env: Env = process.env): EndpointState {
  try { return releaseFeed(env) ? "set" : "not_set"; }
  catch (e) { if (e instanceof InstallationConfigError) return "malformed"; throw e; }
}

/** CYBEROS_RELEASE (T-ENT01-04): the name of the release that runs here, YEAR.MONTH.BUILD or a candidate of it. The installer writes
 *  it into the environment of the functions at each install, upgrade and restore (installer/deploy.mjs; ADR-009 point 2). Null when it
 *  is not set, as in an installation that deploys from its repository: the installation then does not know its own release, and the
 *  screen says that. A value of another form also gives null, never a guess. */
export const CYBEROS_RELEASE = "CYBEROS_RELEASE";
export function runningRelease(env: Env = process.env): string | null {
  const v = env[CYBEROS_RELEASE]?.trim() ?? "";
  return /^[1-9][0-9]{3}\.([1-9]|1[0-2])\.[1-9][0-9]{0,5}(-candidate\.[1-9][0-9]{0,5})?$/.test(v) ? v : null;
}
