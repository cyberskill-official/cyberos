// Server-side Supabase clients (architecture §1): the user's session for member-scoped reads under RLS;
// the service role only inside the domain transition layer. The service role never reaches the browser.
//
// Session cookies (T-SEC01-01; spec REQ-SEC-01, AC-37; ADR-008 §1): every auth/session cookie the app writes — from the
// auth routes, the session client and the session refresh in middleware — takes its attributes from sessionCookieOptions()
// alone: HttpOnly, SameSite=Lax, Secure on every host but localhost, Path=/ and a bounded Max-Age. A session unused for
// 7 days (DEC-072) is refused by the server whatever the cookie's lifetime: a server-signed last-use marker, renewed on
// every request, must be younger than the idle bound (checkSessionIdle). The cookie never carries authority —
// membership is checked by the transitions and views on every protected request.
import { createServerClient, combineChunks, stringFromBase64URL } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";
import { configuredAppOrigin, runtimeEnv, supabaseOrigin } from "@/config/installation";
import { withChannel } from "./channel";
import { requestHashFetch } from "./requestHash";

/** Idle bound: a session unused this long needs a new sign-in (DEC-072, AC-37). */
export const SESSION_IDLE_SECONDS = 7 * 24 * 60 * 60;
/** Bounded cookie lifetime (ADR-008 §1): equal to the idle bound, renewed on each use. */
export const SESSION_COOKIE_MAX_AGE = SESSION_IDLE_SECONDS;
/** Server-signed marker of the session's last use. */
export const LAST_USE_COOKIE = "cyberos-last-use";

export type CookieOptions = { path: string; httpOnly: boolean; sameSite: "lax"; secure: boolean; maxAge: number };
type CookieToSet = { name: string; value: string; options?: { maxAge?: number } };
export type CookieSink = { set(name: string, value: string, options: CookieOptions): unknown };
export type CookieSource = { getAll(): Array<{ name: string; value: string }> };

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);
/** True for localhost origins (development and in-process tests); `host` may be a URL, an origin or a host[:port]. */
export function isLocalhost(host: string | URL): boolean {
  let h: string;
  try { h = (host instanceof URL ? host : new URL(/^[a-z]+:\/\//i.test(host) ? host : `http://${host}`)).hostname; }
  catch { return false; }
  return LOCAL_HOSTS.has(h) || h.endsWith(".localhost");
}

/** The ONE cookie-options function (AC-37): no route, client or middleware sets its own attributes. */
export function sessionCookieOptions(origin: string | URL, opts: { remove?: boolean } = {}): CookieOptions {
  return { path: "/", httpOnly: true, sameSite: "lax", secure: !isLocalhost(origin), maxAge: opts.remove ? 0 : SESSION_COOKIE_MAX_AGE };
}

/** Write library-requested cookies with the shared options (a removal keeps Max-Age=0). */
export function writeSessionCookies(sink: CookieSink, origin: string | URL, cs: CookieToSet[]) {
  for (const c of cs) sink.set(c.name, c.value, sessionCookieOptions(origin, { remove: c.options?.maxAge === 0 || c.value === "" }));
}

const supabaseUrl = () => supabaseOrigin();   // read by name at request time and validated (installation.ts; pr361-review-lows L5)
const anonKey = () => runtimeEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY")!;

/** A server client over a cookie source and sink, every write through the shared options. */
export function cookieClient(source: CookieSource, sink: CookieSink, origin: string | URL): SupabaseClient {
  return createServerClient(supabaseUrl(), anonKey(), {
    cookies: { getAll: () => source.getAll(), setAll: (cs: CookieToSet[]) => writeSessionCookies(sink, origin, cs) },
  });
}

/** The request's origin for the Secure decision (AC-37; REC-AUDIT-004 F-041). Client-supplied forwarded headers are never trusted
 *  on their own: a configured APP_ORIGIN wins (read through the installation configuration, so a malformed one is refused by name); X-Forwarded-Host/-Proto count only behind a proxy that sets them itself (Vercel, or
 *  TRUST_PROXY_HEADERS=1 for a self-hosted proxy that strips client copies); otherwise the Host header, https unless localhost. */
export function requestOriginFrom(h: { get(name: string): string | null }, env: Record<string, string | undefined> = process.env): string {
  const configured = configuredAppOrigin(env);
  if (configured) return configured;
  const trusted = env.VERCEL === "1" || env.TRUST_PROXY_HEADERS === "1";
  const host = (trusted ? h.get("x-forwarded-host") : null) ?? h.get("host") ?? "localhost";
  const fwdProto = trusted ? h.get("x-forwarded-proto") : null;
  const proto = fwdProto === "http" || fwdProto === "https" ? fwdProto : isLocalhost(host) ? "http" : "https";
  return `${proto}://${host}`;
}
async function requestOrigin(): Promise<string> {
  return requestOriginFrom(await headers());
}

/** Session client for pages and route handlers. It may write refreshed cookies where Next allows (route handlers);
 *  in server components writes are ignored — the middleware refreshes the session before rendering. */
export async function sessionClient(): Promise<SupabaseClient> {
  const store = await cookies();
  const origin = await requestOrigin();
  return cookieClient(store, { set: (n, v, o) => { try { store.set(n, v, o); } catch { /* server component: read-only */ } } }, origin);
}

/** The service role's client for the transition functions. Each call of a function that takes the channel carries the request
 *  reader's channel (withChannel; ADR-017 point 4). Each call also carries the hash of the write request that runs now, which
 *  replay compares (requestHashFetch; migration 0230). */
export function transitionClient(): SupabaseClient {
  return withChannel(createClient(supabaseUrl(), process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: requestHashFetch },
  }));
}

/** Session client for the auth routes (sign-in, callback, sign-out): reads the request's cookies and queues every
 *  write; `withCookies` puts them on the route's response as Set-Cookie — through the shared options only. */
export function authClient(req: Request): {
  supabase: SupabaseClient; origin: string;
  withCookies<R extends { cookies: CookieSink }>(res: R): R;
  markUsed(binding: string): Promise<void>; clearLastUse(): void;
} {
  const origin = new URL(req.url).origin;
  const queued: Array<[string, string, CookieOptions]> = [];
  const sink: CookieSink = { set: (n, v, o) => { queued.push([n, v, o]); } };
  // the request's cookies as this response has changed them so far, as the middleware's sink does: a session written by
  // exchangeCodeForSession is then seen, and removed, by a signOut later in the same request (W2, DEC-202)
  const current = () => {
    const jar = new Map<string, string>();
    for (const c of parseCookieHeader(req.headers.get("cookie"))) if (!jar.has(c.name)) jar.set(c.name, c.value);   // the first of duplicate names, as combineChunks reads them
    for (const [n, v, o] of queued) { if (o.maxAge === 0) jar.delete(n); else jar.set(n, v); }
    return [...jar].map(([name, value]) => ({ name, value }));
  };
  const supabase = cookieClient({ getAll: current }, sink, origin);
  return {
    supabase, origin,
    withCookies: (res) => { for (const [n, v, o] of queued) res.cookies.set(n, v, o); return res; },
    markUsed: async (binding) => { sink.set(LAST_USE_COOKIE, await signLastUse(binding, Date.now()), sessionCookieOptions(origin)); },
    clearLastUse: () => { sink.set(LAST_USE_COOKIE, "", sessionCookieOptions(origin, { remove: true })); },
  };
}

export function parseCookieHeader(header: string | null): Array<{ name: string; value: string }> {
  if (!header) return [];
  return header.split(";").map((p) => p.trim()).filter(Boolean).map((p) => {
    const i = p.indexOf("=");
    const name = i < 0 ? p : p.slice(0, i); const raw = i < 0 ? "" : p.slice(i + 1);
    let value = raw; try { value = decodeURIComponent(raw); } catch { /* keep raw */ }
    return { name, value };
  });
}

// ---------- idle bound (DEC-072): a server-signed last-use marker ----------
// Value: v1.<binding>.<last use, ms>.<HMAC-SHA256>, the key derived from the server-only service-role key. The binding is
// the session id (else the user id) of the Supabase session, so a fresh marker of one session cannot revive another; the
// browser cannot forge a later time, so the newest marker it holds is never later than its last real use.

/** Name of the Supabase auth-token cookie (possibly chunked as .0, .1, …). */
export function authCookieName(): string {
  return `sb-${new URL(supabaseUrl()).hostname.split(".")[0]}-auth-token`;
}

const enc = new TextEncoder();
let keyPromise: Promise<CryptoKey> | null = null; let keySource = "";
async function hmacKey(): Promise<CryptoKey> {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (!secret) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set (needed to sign the session last-use marker)");
  if (!keyPromise || keySource !== secret) {
    keySource = secret;
    keyPromise = (async () => {
      const root = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
      const derived = await crypto.subtle.sign("HMAC", root, enc.encode("cyberos/session-last-use/v1"));
      return crypto.subtle.importKey("raw", derived, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
    })();
  }
  return keyPromise;
}
const b64url = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));

export async function signLastUse(binding: string, atMs: number): Promise<string> {
  const payload = `v1.${binding}.${atMs}`;
  return `${payload}.${b64url(await crypto.subtle.sign("HMAC", await hmacKey(), enc.encode(payload)))}`;
}

/** Binding of a Supabase session: its session id, else its user id (from the access token's claims; binding only —
 *  the token itself is verified by Supabase Auth on use). */
export function bindingOf(session: { access_token?: string; user?: { id?: string } | null }): string | null {
  try {
    const claims = session.access_token ? JSON.parse(stringFromBase64URL(session.access_token.split(".")[1] ?? "")) as { session_id?: string; sub?: string } : {};
    const b = claims.session_id ?? claims.sub ?? session.user?.id ?? null;
    return b && /^[A-Za-z0-9-]{1,64}$/.test(b) ? b : null;
  } catch { return null; }
}

/** Binding of the session held in the cookies, read without refreshing anything. */
export async function sessionBinding(source: CookieSource): Promise<string | null> {
  const all = source.getAll();
  const raw = await combineChunks(authCookieName(), (n) => all.find((c) => c.name === n)?.value);
  if (!raw) return null;
  try { return bindingOf(JSON.parse(raw.startsWith("base64-") ? stringFromBase64URL(raw.slice(7)) : raw)); }
  catch { return null; }
}

export type IdleState = { state: "none" } | { state: "active"; binding: string } | { state: "idle"; reason: "missing" | "invalid" | "expired" };

/** Is the session in these cookies within the idle bound? "none": no session cookie at all. */
export async function checkSessionIdle(source: CookieSource, nowMs = Date.now()): Promise<IdleState> {
  const name = authCookieName();
  const hasSessionCookie = source.getAll().some((c) => c.name === name || /^\.\d+$/.test(c.name.slice(name.length)) && c.name.startsWith(name));
  if (!hasSessionCookie) return { state: "none" };
  const binding = await sessionBinding(source);
  if (!binding) return { state: "idle", reason: "invalid" };
  const marker = source.getAll().find((c) => c.name === LAST_USE_COOKIE)?.value;
  if (!marker) return { state: "idle", reason: "missing" };
  const m = /^v1\.([A-Za-z0-9-]{1,64})\.(\d{1,15})\.([A-Za-z0-9_-]+)$/.exec(marker);
  if (!m || m[1] !== binding) return { state: "idle", reason: "invalid" };
  const ok = await crypto.subtle.verify("HMAC", await hmacKey(), fromB64url(m[3]), enc.encode(`v1.${m[1]}.${m[2]}`)).catch(() => false);
  if (!ok) return { state: "idle", reason: "invalid" };
  const at = Number(m[2]);
  if (at > nowMs + 60_000 || nowMs - at > SESSION_IDLE_SECONDS * 1000) return { state: "idle", reason: "expired" };
  return { state: "active", binding };
}

/** Identity of the caller from the session cookie, or null — also null for a session past the idle bound (AC-37),
 *  whatever its cookie's lifetime. Admission and membership are checked inside transitions, not here. */
export async function currentUserId(): Promise<string | null> {
  const store = await cookies();
  if ((await checkSessionIdle(store)).state !== "active") return null;
  const { data } = await (await sessionClient()).auth.getUser();
  return data.user?.id ?? null;
}
