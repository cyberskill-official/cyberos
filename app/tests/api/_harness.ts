// Route-level harness: the real route handlers run with `@/db/server` replaced by a PGlite-backed client, so the
// handlers' validation, transition calls and HTTP status mapping are checked against the real migrations.
// Replaces: Supabase session cookie (actor is set per test), supabase-js rpc (named-notation call into PGlite),
// Storage signed URLs (a fake URL carrying the path and TTL), and the small `from(...)` reads used by pages.
import { stringToBase64URL } from "@supabase/ssr";
import { asRole, open, seed, U, type Db } from "../db";
import { live } from "../running_test";
import { withChannel } from "../../src/db/channel";
import { withRequestHash } from "../../src/db/requestHash";

let actor: string | null = null;
export const state: { db: Db | null; actor: string | null; project: string; blobs: Map<string, Uint8Array<ArrayBuffer>>;
  signedUploads: Map<string, { upsert?: boolean } | undefined>; blobTypes: Map<string, string>;
  /** The storage gives no answer to any call (an outage), as storage-js reports it. */ storageDown: boolean;
  /** The time that the health check's count of the unattended GOD acts reads. A shared database keeps the GOD entries of other
   *  tests, so a test of another alert sets a time before them (T-GOD02-11). */ godCountAt?: string } = { db: null, get actor() { live(); return actor; }, set actor(id) { live(); actor = id; }, project: "", blobs: new Map(), signedUploads: new Map(), blobTypes: new Map(), storageDown: false };
const NO_ANSWER = { data: null, error: { name: "StorageUnknownError", message: "fetch failed" } };

/** The browser's PUT to a signed upload URL (key bucket/path), modelled on storage-api: a path that was never signed is
 *  refused; an existing object is replaced only when the URL was signed with upsert true or, when the server stated no
 *  upsert option at signing, when the uploader sends x-upsert itself (the unverified case of agent review 6130228167 medium 3). */
export function uploadSigned(key: string, bytes: Uint8Array<ArrayBuffer>, xUpsert = false, contentType = "text/plain"): { error: { message: string } | null } {
  if (!state.signedUploads.has(key)) return { error: { message: "invalid signature" } };
  const opts = state.signedUploads.get(key);
  if (state.blobs.has(key) && !(opts?.upsert ?? xUpsert)) return { error: { message: "The resource already exists" } };
  state.blobs.set(key, bytes); state.blobTypes.set(key, contentType); return { error: null };
}

/** Table reads the way pages make them (a select of plain columns or "*", eq filters, maybeSingle): under RLS as the
 *  signed-in user for the session client (anon when no one is signed in), as service_role for the others, as PostgREST runs them
 *  and never as the database's owner (review round 9, L4), so a page that read with another client
 *  than the session one would show a non-member what RLS hides (#321 review L-2). A row RLS hides reads as absent
 *  ({ data: null, error: null }), as in supabase-js; more than one row returns an error, as maybeSingle does. Any query
 *  error (a wrong column, a permission error) throws: it is a test bug, and returning it
 *  would read as "RLS hid it" to pages that ignore `error` (#324 review L-2). Embedded relations (`rel(...)`, `a:rel(...)`,
 *  one level of parentheses) are not implemented: they are dropped from the select and read as absent. */
/** The harness's database calls, one at a time: PGlite is one connection, so a call under a role (asRole) must not overlap
 *  another call, which would run under that role too, or another asRole, which asRole refuses. A route's parallel reads and
 *  function calls are queued here in the order they were made (review round 8, H1). */
/** The role PostgREST runs a call of this client under: the session client as the signed-in user, or anon with no one signed in;
 *  the server's clients as service_role (review round 9, L4). */
const callAs = <T>(rls: boolean, f: () => Promise<T>) =>
  serial(() => (!rls ? asRole(state.db!, "service_role", f) : state.actor ? asRole(state.db!, "authenticated", f, { sub: state.actor }) : asRole(state.db!, "anon", f)));
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(f: () => Promise<T>): Promise<T> {
  const run = queue.then(f, f);
  queue = run.catch(() => undefined);
  return run;
}

function fromTable(rls: boolean) {
  return (table: string) => {
    let cols = "*"; const orderBy: string[] = []; let lim = ""; const where: Array<[string, unknown, string?]> = []; const nulls: string[] = [];
    const rows = async (limit: string) => {
      const plain = cols.replace(/(\w+:)?[\w!]+\([^)]*\)/g, "").split(",").map((c) => c.trim()).filter(Boolean);
      const conds = [...where.map(([c, v, op], i) => (Array.isArray(v) ? `"${c}" = any($${i + 1})` : `"${c}" ${op ?? "="} $${i + 1}`)), ...nulls.map((c) => `"${c}" is null`)];
      const col = (c: string) => { const m = /^(\w+)::(\w+)$/.exec(c); return c === "*" ? c : m ? `"${m[1]}"::${m[2]} as "${m[1]}"` : `"${c}"`; };   // a cast, as PostgREST names it
      const sql = `select ${plain.map(col).join(", ") || "*"} from public."${table}" where ${conds.join(" and ") || "true"}${orderBy.length ? ` order by ${orderBy.join(", ")}` : ""}${limit}`;
      const q = () => state.db!.query<Record<string, unknown>>(sql, where.map(([, v]) => v));
      try { return (await callAs(rls, q)).rows; }
      catch (e) { throw new Error(`harness from("${table}"): ${(e as Error).message} (query: ${sql})`, { cause: e }); }
    };
    const maybeSingle = async () => {
      const r = await rows(" limit 2");
      return r.length > 1 ? { data: null, error: { message: "more than one row" } } : { data: r[0] ?? null, error: null };
    };
    // A list read is the builder itself awaited, as with supabase-js; is(column, null), in(column, values), gt(column, value), order(column) (each
    // call adds a key, as in supabase-js) and limit(n) are the filters the pages use.
    const then = <T,>(ok: (v: { data: Record<string, unknown>[]; error: null }) => T) => rows(lim).then((data) => ok({ data: data.slice(0, 1000), error: null }));   // the default max-rows of the Data API
    const b = { select: (c: string) => ((cols = c), b), eq: (c: string, v: unknown) => (where.push([c, v]), b),
      in: (c: string, v: unknown[]) => (where.push([c, v]), b), gt: (c: string, v: unknown) => (where.push([c, v, ">"]), b),
      is: (c: string, _v: null) => (nulls.push(c), b),
      // the table's column, as PostgREST orders it, never a `col::text` alias of the same name (which would order as text)
      order: (c: string, o?: { ascending?: boolean }) => (orderBy.push(`"${table}"."${c}"${o?.ascending === false ? " desc" : ""}`), b),
      limit: (n: number) => ((lim = ` limit ${Math.trunc(n)}`), b),
      range: (from: number, to: number) => ((lim = ` limit ${Math.trunc(to - from + 1)} offset ${Math.trunc(from)}`), b), maybeSingle, then,
      upsert: async () => ({ error: null }), _table: table };   // upsert: a no-op, as the stub before it
    return b;
  };
}

/** The functions returning a table that the application reads row by row, answered as PostgREST answers them (an array of rows);
 *  every other function keeps the harness's one-value answer. module_status: migration 0143, read by src/ops/moduleStatus.ts;
 *  resolve_service_credential: migration 0147, read by src/domain/identities.ts; my_projects: read by the home page
 *  (src/app/page.tsx), so the home page renders over the real resume_view for the organization owner (DB1-9). */
export const ROW_FUNCTIONS = new Set(["module_status", "resolve_service_credential", "resolve_paired_credential", "my_projects"]);

/** Each rpc call as the database gets it: after withChannel adds the channel (review M4). A test empties it as it needs. */
export const rpcCalls: Array<{ fn: string; args: Record<string, unknown> }> = [];

function fakeClient(rls = false) {
  /** A function call runs as PostgREST runs it, never as the database's owner (which the module guard accepts as an owner
   *  session, ADR-014 point 4; review round 8, H1): the session client as the signed-in user (authenticated), the others as
   *  service_role. */
  const asCaller = <T>(f: () => Promise<T>) => callAs(rls, f);
  return {
    from: fromTable(rls),
    rpc: async (fn: string, given: Record<string, unknown>) => {
      const args = fn === "ops_god_unattended" && state.godCountAt ? { ...given, p_now: state.godCountAt } : given;
      rpcCalls.push({ fn, args: { ...args } });
      const keys = Object.keys(args);
      const call = `${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")})`;
      if (ROW_FUNCTIONS.has(fn)) {   // as PostgREST answers a function returning a table: every row, as an array of objects
        try { return { data: (await asCaller(() => state.db!.query<{ r: unknown }>(`select to_jsonb(t) as r from ${call} t`, keys.map((k) => args[k])))).rows.map((x) => x.r), error: null }; }   // JSON values: a time as text
        catch (e) { return { data: null, error: { message: (e as Error).message } }; }
      }
      // the headers of the call, as PostgREST gives them to SQL: set in the statement of this call only (set_config local), with
      // the hash of the write request that runs now or none, so no value is left for the next call (migration 0230)
      const headers = JSON.stringify(Object.fromEntries(withRequestHash(new Headers())));
      const sql = `with h as materialized (select set_config('request.headers', $${keys.length + 1}, true) as s) select ${call} as r from h`;
      // PostgREST gives a JSON array to a parameter of an array type (text[], uuid[]) as that array, and any other object as JSON.
      // The fake does the same: it asks the catalog which named parameters of the function are of an array type.
      // shortcut: the catalog is read by the function name only, so all functions of one name count; upgrade when two functions of one name give one parameter name an array type and another type
      const arrays = keys.some((k) => Array.isArray(args[k])) ? new Set((await state.db!.query<{ n: string }>(
        `select a.n from pg_proc p, unnest(p.proargnames[1:p.pronargs], p.proargtypes::oid[]) a(n, t) join pg_type ty on ty.oid = a.t
          where p.proname = $1 and p.pronamespace = 'public'::regnamespace and ty.typcategory = 'A'`, [fn])).rows.map((x) => x.n)) : new Set<string>();
      const vals = keys.map((k) => { const v = args[k]; return arrays.has(k) ? v : v !== null && typeof v === "object" ? JSON.stringify(v) : v; });
      try { const r = await asCaller(() => state.db!.query<{ r: unknown }>(sql, [...vals, headers])); return { data: r.rows[0]?.r ?? null, error: null }; }
      catch (e) { return { data: null, error: { message: (e as Error).message, code: (e as { code?: string }).code } }; }   // PostgREST answers the SQLSTATE as `code`
    },
    storage: { from: (bucket: string) => ({
      createSignedUrl: async (path: string, ttl: number, opts?: { download?: boolean | string }) => (state.storageDown ? NO_ANSWER : { data: { signedUrl: `https://storage.test/${bucket}/${path}?ttl=${ttl}${opts?.download ? `&download=${opts.download === true ? "" : encodeURIComponent(opts.download)}` : ""}` }, error: null }),
      createSignedUrls: async (paths: string[], ttl: number) => state.storageDown ? NO_ANSWER : { data: paths.map((path) => state.blobs.has(`${bucket}/${path}`)
        ? { path, error: null, signedUrl: `https://storage.test/${bucket}/${path}?ttl=${ttl}` } : { path, error: "Either the object does not exist or you do not have access to it", signedUrl: null }), error: null },
      // stage and bind (F-052): signed upload URLs and the stored bytes the bind route reads back (state.blobs, keyed bucket/path)
      createSignedUploadUrl: async (path: string, opts?: { upsert?: boolean }) => state.storageDown ? NO_ANSWER : (state.signedUploads.set(`${bucket}/${path}`, opts), { data: { signedUrl: `https://storage.test/upload/sign/${bucket}/${path}?token=t-${path.length}`, token: `t-${path.length}`, path }, error: null }),
      download: async (path: string) => {
        if (state.storageDown) return NO_ANSWER;
        const b = state.blobs.get(`${bucket}/${path}`);
        return b ? { data: new Blob([b], { type: state.blobTypes.get(`${bucket}/${path}`) ?? "" }), error: null } : { data: null, error: { name: "StorageApiError", status: 400, statusCode: "404", message: "Object not found" } };   // as storage-js answers it
      },
    }) },
  };
}
/** Pass to vi.mock("@/db/server", serverMock) in each test file (vi.mock is hoisted per test file). */
export const serverMock = () => ({
  currentUserId: async () => state.actor,
  transitionClient: () => withChannel(fakeClient()),   // as the real transition client: the reader's channel on each channel function
  sessionClient: async () => fakeClient(true),
  authClient: async () => fakeClient(),
});

export async function boot() { state.db = await open(); ({ project: state.project } = await seed(state.db)); state.actor = U.stephen; }
export const as = (id: string | null) => { state.actor = id; };
/** A request to a route handler called directly. The default address is a declared core operation (`/api/v1/health`), which the
 *  module guard lets through as the core's, as it let any address through before an undeclared one was refused (T-MOD01-08 audit,
 *  L-6); a test of the module guard passes the route's own address. */
export const req = (method: string, body?: unknown, url = "http://test.local/api/v1/health") =>
  new Request(url, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
export const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });
export async function res(r: Response | Promise<Response>) { const x = await r; let body: any = null; try { body = await x.json(); } catch { /* none */ } return { status: x.status, body }; }

// ---------- fake Supabase Auth (T-SEC01-01): the real @supabase/ssr server client runs against it ----------
// Stub `fetch` with `auth.fetch`; it answers the Auth endpoints the routes and the middleware call (PKCE code exchange,
// refresh-token grant, /user, /logout) and the PostgREST users upsert and first-owner rpc of the callback. Tokens are opaque test JWTs.
export const SUPA = { url: "https://abcdefghijklmnopqrst.supabase.co", ref: "abcdefghijklmnopqrst" };
export const AUTH_COOKIE = `sb-${SUPA.ref}-auth-token`;
export function authEnv() {
  process.env.NEXT_PUBLIC_SUPABASE_URL = SUPA.url;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key-for-tests";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key-for-tests";
}
const b64json = (o: unknown) => stringToBase64URL(JSON.stringify(o));
export type TestSession = { access_token: string; token_type: "bearer"; expires_in: number; expires_at: number; refresh_token: string; user: Record<string, unknown> };
let tokenSeq = 0;
export function makeSession(userId: string, sessionId: string, opts: { expiresInSec?: number } = {}): TestSession {
  const now = Math.floor(Date.now() / 1000); const exp = now + (opts.expiresInSec ?? 3600); const n = ++tokenSeq;
  const access_token = `${b64json({ alg: "HS256", typ: "JWT" })}.${b64json({ sub: userId, session_id: sessionId, iat: now, exp, aud: "authenticated", role: "authenticated", n })}.sig${n}`;
  return { access_token, token_type: "bearer", expires_in: exp - now, expires_at: exp, refresh_token: `rt-${n}`,
    user: { id: userId, aud: "authenticated", role: "authenticated", email: `${userId.slice(-4)}@example.org`, app_metadata: { provider: "google" }, user_metadata: {}, created_at: "2026-10-01T00:00:00Z" } };
}
/** The cookie @supabase/ssr writes for a session (base64url encoding, one chunk). */
export const sessionCookie = (s: TestSession) => ({ name: AUTH_COOKIE, value: `base64-${b64json(s)}` });
export const cookieHeader = (cs: Array<{ name: string; value: string }>) => cs.map((c) => `${c.name}=${encodeURIComponent(c.value)}`).join("; ");

export class FakeAuth {
  calls: string[] = [];
  private byAccess = new Map<string, TestSession & { sid: string }>();
  private byRefresh = new Map<string, { userId: string; sid: string }>();
  /** A session Auth knows (valid until revoked); `expiresInSec` < 0 gives an expired access token. */
  issue(userId: string, sid: string, expiresInSec = 3600) {
    const s = makeSession(userId, sid, { expiresInSec });
    this.byAccess.set(s.access_token, { ...s, sid }); this.byRefresh.set(s.refresh_token, { userId, sid });
    return s;
  }
  revoked = new Set<string>();
  /** the callback's users upsert fails, as with the public schema not exposed in the Data API */
  usersFail = false;
  /** the logout endpoint fails with 500, as when Supabase Auth is down: the session is not revoked */
  logoutFail = false;
  fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const auth = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined)).get("authorization") ?? "";
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
    const ep = `${method} ${url.pathname}${url.searchParams.get("grant_type") ? `?grant_type=${url.searchParams.get("grant_type")}` : ""}`;
    this.calls.push(ep);
    const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
    if (ep === "POST /auth/v1/token?grant_type=pkce") {
      if (!body.auth_code || !body.code_verifier) return json({ code: 400, error_code: "bad_code_verifier", msg: "code verifier missing" }, 400);
      return json(this.issue("00000000-0000-4000-8000-000000000002", "11111111-1111-4111-8111-111111111111"));
    }
    if (ep === "POST /auth/v1/token?grant_type=refresh_token") {
      const known = this.byRefresh.get(body.refresh_token);
      if (!known || this.revoked.has(known.sid)) return json({ code: 400, error_code: "refresh_token_not_found", msg: "Invalid Refresh Token" }, 400);
      this.byRefresh.delete(body.refresh_token);
      return json(this.issue(known.userId, known.sid));
    }
    if (ep === "GET /auth/v1/user") {
      const s = this.byAccess.get(auth.replace(/^Bearer /i, ""));
      if (!s || this.revoked.has(s.sid) || s.expires_at * 1000 < Date.now()) return json({ code: 403, error_code: "bad_jwt", msg: "invalid JWT" }, 403);
      return json(s.user);
    }
    if (ep === "POST /auth/v1/logout") {
      if (this.logoutFail) return json({ code: 500, error_code: "unexpected_failure", msg: "auth down" }, 500);
      const s = this.byAccess.get(auth.replace(/^Bearer /i, ""));
      if (s) this.revoked.add(s.sid);
      return new Response(null, { status: 204 });
    }
    if (url.pathname.startsWith("/rest/v1/users")) return this.usersFail ? json({ message: "permission denied for schema public" }, 403) : json([], 201);
    // the callback's first-owner step (0094): these installations already have an S (tests/api/first_owner.test.ts runs it for real)
    if (ep === "POST /rest/v1/rpc/first_owner") return json({ status: "refused", reason: "closed" });
    return json({ msg: `fake auth: unhandled ${ep}` }, 404);
  };
}

/** The answer of an archive export (T-ENT01-07) with the parts of all its pages joined: manifest, files and history, as the browser reads
 *  them. The next pages come from the route, for the person who is signed in. Another answer stays as it is. */
export async function whole<T extends { status: number; body: any }>(answer: Promise<T> | T): Promise<T> {   // a route's JSON body
  const r = await answer; if (r.status !== 201) return r;
  const { GET } = await import("@/app/api/v1/exports/route"); const { readPages } = await import("@/ui/archive");
  const texts = await readPages(r.body, async (id, from) => { const p = await res(GET(new Request(`http://test.local/api/v1/exports?exportId=${id}&from=${from}`))); return { ok: p.status === 200, status: p.status, data: p.body }; });
  if (!(texts instanceof Map)) throw new Error(`a page was refused: ${JSON.stringify(texts)}`);
  const files = Object.fromEntries([...texts].filter(([p]) => p !== "manifest.json" && p !== "history.ndjson").map(([p, v]) => [p, JSON.parse(v) as unknown]));
  return { ...r, body: { ...r.body, texts, files, manifest: JSON.parse(texts.get("manifest.json")!), history: texts.get("history.ndjson")!.split("\n").filter(Boolean).map((l) => JSON.parse(l) as unknown) } };
}
