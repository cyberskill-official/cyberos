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

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/;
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
  return d.length <= 253 && labels.length >= 2 && labels.every((l) => LABEL.test(l)) && /^[a-z]{2,63}$/.test(labels[labels.length - 1]);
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
/** NEXT_PUBLIC_SUPABASE_URL as an origin — required; the only origin besides the application the browser may connect to. */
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
