// The one Postgres connection helper (T-SEC01-03; spec REQ-SEC-04, AC-40; ADR-008 §3). Every `pg` connection in app/ —
// remote-mode tests (tests/db.ts), scripts (readonly-checks.mjs), the recovery export (T-PLAN02-06) and the installer —
// is opened through it; tests/tls.test.ts fails on a `pg` client opened anywhere else. It lives in installer/ so that a
// release's installer carries it (installer-runtime-deps, Stephen's choice A); scripts/pg-connect.mjs re-exports it, and
// installer/package.json pins the `pg` it imports.
//
// Toward any host other than localhost it requires TLS verified against the pinned Supabase CA: the server certificate
// must chain to that CA and match the host name (libpq's sslmode=verify-full). It refuses, BEFORE connecting:
//   - an sslmode that skips verification (disable, allow, prefer, require, no-verify, verify-ca);
//   - an `ssl` option that is false or turns verification off;
//   - a missing CA file.
// It never retries without TLS or without verification. localhost (and in-process PGlite, which opens no connection)
// is exempt. The CA: the caller's `ca` or `caFile` (the installer always passes the file SDD_DATABASE_CA_FILE names), else
// SUPABASE_CA_FILE, else app/supabase/prod-ca-2021.crt, which exists in the app checkout but not in a release (Supabase
// dashboard → Project Settings → Database → SSL Configuration → Download certificate).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import pg from "pg";

// the app checkout's CA; a release has no ../supabase/ beside installer/ (review L3 of PR #375)
export const DEFAULT_CA_FILE = fileURLToPath(new URL("../supabase/prod-ca-2021.crt", import.meta.url));
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
const NON_VERIFYING = new Set(["disable", "allow", "prefer", "require", "no-verify", "verify-ca"]);
// pg waits forever for a connection by default; a caller may pass its own (review L-5 of PR #369)
export const CONNECT_TIMEOUT_MS = 30000;
// connection-string parameters that would override the ssl object built here (pg-connection-string applies them last)
const SSL_PARAMS = ["sslmode", "ssl", "sslrootcert", "sslcert", "sslkey", "sslnegotiation", "uselibpqcompat"];

export class InsecureConnectionError extends Error {
  constructor(message) { super(`refusing an unverified database connection: ${message}`); this.name = "InsecureConnectionError"; }
}

export function isLocalHost(host) {
  const h = String(host ?? "").toLowerCase();
  return LOCAL_HOSTS.has(h) || h.endsWith(".localhost") || h.startsWith("/");   // "/…" = a local unix socket
}

/** Parse a postgres:// URL; the effective host honours a `host` query parameter, as libpq does. */
function parse(url) {
  let u;
  try { u = new URL(url); } catch { throw new Error("database URL is not a valid postgres:// URL"); }
  if (!/^postgres(ql)?:$/.test(u.protocol)) throw new Error(`unsupported database URL scheme ${u.protocol}`);
  const host = u.searchParams.get("host") ?? decodeURIComponent(u.hostname);
  return { u, host };
}

/**
 * pg Client/Pool configuration for `url`. Extra pg options pass through (max, statement_timeout, stream, …); `ca`
 * (PEM text) or `caFile` override the pinned CA (tests use them). Throws InsecureConnectionError on any setting that
 * would skip TLS or certificate verification toward a non-localhost host.
 */
export function pgConfig(url, opts = {}) {
  const { ca: caText, caFile, ssl, ...given } = opts;
  const rest = { connectionTimeoutMillis: CONNECT_TIMEOUT_MS, ...given };
  const { u, host } = parse(url);
  if (isLocalHost(host)) {
    // exempt: local rehearsal databases have no TLS; an explicit verifying ssl object is still honoured
    if (ssl && typeof ssl === "object" && ssl.rejectUnauthorized === false) throw new InsecureConnectionError("ssl.rejectUnauthorized is false");
    return { connectionString: url, ssl: ssl ?? false, ...rest };
  }
  const mode = u.searchParams.get("sslmode");
  if (mode !== null && mode !== "verify-full")   // the known weak modes, and any mode this helper does not know, are refused alike
    throw new InsecureConnectionError(NON_VERIFYING.has(mode)
      ? `sslmode=${mode} does not verify the server certificate of ${host}; use sslmode=verify-full or omit it`
      : `sslmode=${mode} is not a verifying mode this helper knows (${host}); use sslmode=verify-full or omit it`);
  if (u.searchParams.get("ssl") === "false" || u.searchParams.get("ssl") === "0") throw new InsecureConnectionError(`ssl disabled in the URL for ${host}`);
  if (ssl === false || ssl === true) throw new InsecureConnectionError(`ssl option ${ssl} for ${host}: the helper sets TLS with verification itself`);
  if (ssl && typeof ssl === "object") {
    if (ssl.rejectUnauthorized === false) throw new InsecureConnectionError(`ssl.rejectUnauthorized is false for ${host}`);
    if (ssl.checkServerIdentity) throw new InsecureConnectionError(`custom checkServerIdentity for ${host}`);
  }
  let ca = caText;
  if (!ca) {
    const file = caFile || process.env.SUPABASE_CA_FILE || DEFAULT_CA_FILE;
    try { ca = readFileSync(file, "utf8"); } catch { throw new InsecureConnectionError(`pinned CA file not found: ${file} (pass the CA, set SUPABASE_CA_FILE, or, in the app checkout, add app/supabase/prod-ca-2021.crt)`); }
  }
  if (!/-----BEGIN CERTIFICATE-----/.test(ca)) throw new InsecureConnectionError("the pinned CA is not a PEM certificate");
  for (const p of SSL_PARAMS) u.searchParams.delete(p);
  return { connectionString: u.toString(), ...rest, ssl: { ...(ssl ?? {}), ca, rejectUnauthorized: true } };
}

/** A pg.Client through the helper. */
export function connectClient(url, opts) { return new pg.Client(pgConfig(url, opts)); }
/** A pg.Pool through the helper. */
export function connectPool(url, opts) { return new pg.Pool(pgConfig(url, opts)); }
