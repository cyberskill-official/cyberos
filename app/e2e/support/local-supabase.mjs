#!/usr/bin/env node
// Local stand-in for the Supabase APIs the app calls, backed by in-process PGlite with the real migrations
// (T-QUAL01-04, local mode of the Playwright smoke). It is test harness, never part of the app: the app runs unchanged
// (`next build` + `next start`) with NEXT_PUBLIC_SUPABASE_URL pointing here instead of at the staging branch.
//
// Implemented subset — exactly what the app and the e2e harness call:
//   Auth (GoTrue):   POST /auth/v1/admin/users, POST /auth/v1/token?grant_type=password|refresh_token, GET /auth/v1/user,
//                    POST /auth/v1/logout. Access tokens are HS256 JWTs signed with the fixed test secret of local.json and verified here.
//   Data (PostgREST): POST /rest/v1/rpc/<function> (named arguments, as supabase-js sends them);
//                    GET /rest/v1/<table>?select=…&<col>=eq.<v>… (columns, aliases, one level of embedding, eq/neq/is/in/
//                    gt/gte/lt/lte filters, order, limit); POST (insert, upsert with on_conflict) and PATCH.
//                    The service-role key runs as role `service_role`, a user token as role `authenticated` with auth.uid() =
//                    the token's subject, and the anon key as role `anon`. No role gets a right here that the migrations or the
//                    platform's defaults do not give, so a walk fails on a missing grant (state audit L-13).
//   Storage:         POST /storage/v1/object/sign/<bucket>/<path> (a signed URL that this server does not serve).
// Everything is serialized through one queue: PGlite has one connection, and role switches must not interleave.
// Nothing here listens beyond 127.0.0.1 or reads any secret; all keys are fixed test values.
import { PGlite } from "@electric-sql/pglite";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { installTestEntitlement } from "../../tests/test-entitlement.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const fixed = JSON.parse(readFileSync(join(here, "local.json"), "utf8"));   // shared with e2e/support/env.ts
export const LOCAL = { port: Number(process.env.E2E_SUPABASE_PORT ?? fixed.supabasePort), anonKey: fixed.anonKey, serviceKey: fixed.serviceKey, jwtSecret: fixed.jwtSecret };
const migrationsDir = join(here, "..", "..", "supabase", "migrations");

// ---- database ----------------------------------------------------------------------------------------------------
async function openDb() {
  const db = new PGlite();
  // Supabase-provided pieces the migrations rely on, shimmed as app/tests/db.ts does.
  await db.exec(`
    create schema if not exists auth;
    create or replace function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create role anon nologin;
    grant usage on schema public to authenticated;
    -- the hosted platform's default privileges, as tests/db.ts: the migrations take back what a role must not have
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  `);
  for (const f of readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(join(migrationsDir, f), "utf8"));
  }
  await db.exec(`insert into org_policy (id) values (1) on conflict (id) do nothing;`).catch(() => undefined);
  await entitleLocal(db);
  return db;
}

/** The harness entitlement of the vitest suite (tests/test-entitlement.mjs), so SDD is on in the local walks as in the suite
 *  (since migration 0175 a database with no entitlement file has every module off). Only on the database this process made: an
 *  in-memory PGlite, never a database with a data folder or a connection to a server. It writes through install_entitlement,
 *  as the installer does; the application's checks of the entitlement do not change. */
export async function entitleLocal(db) {
  if (!(db instanceof PGlite) || db.dataDir !== undefined)
    throw new Error("local stand-in: the test entitlement is installed only on the in-memory database of this stand-in");
  await installTestEntitlement(db);
}

let chain = Promise.resolve();
const serialized = (fn) => { const run = chain.then(fn, fn); chain = run.catch(() => undefined); return run; };

/** Run `fn(db)` as the request's role. `who` = { kind: "service" | "anon" | "user", sub? }. */
function asRole(db, who, fn) {
  return serialized(async () => {
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [who.kind === "user" ? who.sub : ""]);
    await db.exec(`set role ${{ service: "service_role", user: "authenticated", anon: "anon" }[who.kind]}`);
    try { return await fn(db); }
    finally { await db.exec(`reset role`); await db.query(`select set_config('request.jwt.claim.sub', '', false)`); }
  });
}

const ident = (s) => {
  if (!/^[a-z_][a-z0-9_]*$/i.test(s)) throw httpError(400, "PGRST100", `invalid identifier ${s}`);
  return `"${s}"`;
};
const httpError = (status, code, message) => Object.assign(new Error(message), { status, code });

// ---- auth --------------------------------------------------------------------------------------------------------
const b64url = (b) => Buffer.from(b).toString("base64url");
function signJwt(payload) {
  const head = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" })); const body = b64url(JSON.stringify(payload));
  return `${head}.${body}.${createHmac("sha256", LOCAL.jwtSecret).update(`${head}.${body}`).digest("base64url")}`;
}
function verifyJwt(token) {
  const [head, body, sig] = String(token).split(".");
  if (!head || !body || !sig) return null;
  const want = createHmac("sha256", LOCAL.jwtSecret).update(`${head}.${body}`).digest();
  const got = Buffer.from(sig, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  return p.exp && p.exp * 1000 > Date.now() ? p : null;
}
const users = new Map();      // email -> { user, password }
const refresh = new Map();    // refresh token -> { email, sid }
function publicUser(u) { return { id: u.id, aud: "authenticated", role: "authenticated", email: u.email, app_metadata: { provider: "email" }, user_metadata: u.user_metadata ?? {}, created_at: u.created_at }; }
/** A session of `email`. A refresh passes the session id of the sign-in, which Supabase Auth keeps (state audit L-16): the app binds its
 *  last-use marker to that id. */
function session(email, sid = randomUUID()) {
  const u = users.get(email).user; const now = Math.floor(Date.now() / 1000); const expires_in = 3600;
  const rt = randomUUID(); refresh.set(rt, { email, sid });
  return { access_token: signJwt({ sub: u.id, email: u.email, role: "authenticated", aud: "authenticated", iat: now, exp: now + expires_in, session_id: sid }),
    token_type: "bearer", expires_in, expires_at: now + expires_in, refresh_token: rt, user: publicUser(u) };
}
function caller(req) {
  const bearer = (req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
  const key = req.headers.apikey ?? "";
  if (bearer === LOCAL.serviceKey || (!bearer && key === LOCAL.serviceKey)) return { kind: "service" };
  if (!bearer || bearer === LOCAL.anonKey) return { kind: "anon" };
  const p = verifyJwt(bearer);
  if (!p) throw httpError(401, "PGRST301", "JWT invalid or expired");
  return { kind: "user", sub: p.sub, email: p.email };
}

// ---- PostgREST subset -----------------------------------------------------------------------------------------------
async function rpc(db, who, fn, args) {
  const meta = await serialized(() => db.query(
    `select p.proargnames as names, (select array_agg(format_type(t, null) order by i) from unnest(p.proargtypes) with ordinality u(t, i)) as types,
            p.proretset as setof, (select typtype from pg_type where oid = p.prorettype) as rettype, p.pronargs as nargs, p.pronargdefaults as ndefaults
       from pg_proc p where p.proname = $1 and p.pronamespace = 'public'::regnamespace`, [fn]));
  const keys = Object.keys(args ?? {});
  // an overloaded function (add_catalog_profile since 0114): as PostgREST, the one whose input argument names take exactly the keys sent
  const fits = meta.rows.length === 1 ? meta.rows : meta.rows.filter((r) => (r.names ?? []).slice(0, r.nargs - r.ndefaults).every((n) => keys.includes(n))
    && keys.every((k) => { const i = (r.names ?? []).indexOf(k); return i >= 0 && i < r.nargs; }));
  // as PostgREST: more than one fitting overload is 300 PGRST203, none is 404 PGRST202 (e2ebase-review-lows 9)
  if (fits.length > 1) throw httpError(300, "PGRST203", `Could not choose the best candidate function between overloads of public.${fn}`);
  if (fits.length !== 1) throw httpError(404, "PGRST202", `Could not find the function public.${fn}`);
  const { names, types, setof, rettype } = fits[0];
  const params = []; const parts = [];
  for (const k of keys) {
    const i = (names ?? []).indexOf(k);
    if (i < 0) throw httpError(404, "PGRST202", `function public.${fn} has no argument ${k}`);
    const type = types[i]; const v = args[k];
    // a boolean stays a boolean: PGlite refuses the string "true" for a boolean parameter (set_maintenance, set_adapter_config)
    params.push(v === null || v === undefined ? null : typeof v === "boolean" && type === "boolean" ? v : type.endsWith("[]") ? pgArray(v) : /^jsonb?$/.test(type) ? JSON.stringify(v) : typeof v === "object" ? JSON.stringify(v) : String(v));
    parts.push(`${ident(k)} => $${params.length}::${type}`);
  }
  const call = `public.${ident(fn)}(${parts.join(", ")})`;
  const sql = setof ? `select coalesce(json_agg(t), '[]'::json) as r from ${call} t`
    : rettype === "c" ? `select to_json(t) as r from ${call} t` : `select to_json(${call}) as r`;
  const res = await asRole(db, who, (d) => d.query(sql, params));
  return res.rows[0]?.r ?? null;
}
function pgArray(v) {
  if (!Array.isArray(v)) throw httpError(400, "22P02", "array expected");
  return `{${v.map((x) => (x === null ? "NULL" : `"${String(x).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`)).join(",")}}`;
}

/** Split a PostgREST select list on top-level commas. */
function splitTop(s) {
  const out = []; let depth = 0; let cur = "";
  for (const ch of s) {
    if (ch === "(") depth++; if (ch === ")") depth--;
    if (ch === "," && depth === 0) { out.push(cur.trim()); cur = ""; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
const CASTS = new Set(["text", "int", "integer", "bigint", "numeric", "boolean", "json", "jsonb"]);
async function selectSql(db, table, select, alias = "t0", depth = 0) {
  const cols = [];
  for (const item of splitTop(select || "*")) {
    const m = item.match(/^(?:([a-z_][a-z0-9_]*):)?([a-z_][a-z0-9_]*)(?:!inner)?\((.*)\)$/i);
    if (m) {
      if (depth > 0) throw httpError(400, "PGRST100", "nested embedding is not supported here");
      const [, as, rel, inner] = m; const a2 = `t${depth + 1}_${rel}`;
      const fk = await serialized(() => db.query(
        `select c.conrelid::regclass::text as child, c.confrelid::regclass::text as parent,
                (select attname from pg_attribute where attrelid = c.conrelid and attnum = c.conkey[1]) as child_col,
                (select attname from pg_attribute where attrelid = c.confrelid and attnum = c.confkey[1]) as parent_col
           from pg_constraint c where c.contype = 'f' and array_length(c.conkey, 1) = 1
            and ((c.conrelid = $1::regclass and c.confrelid = $2::regclass) or (c.conrelid = $2::regclass and c.confrelid = $1::regclass))`,
        [`public.${table}`, `public.${rel}`]));
      if (!fk.rows.length) throw httpError(400, "PGRST200", `no relationship between ${table} and ${rel}`);
      const f = fk.rows[0]; const sub = await selectSql(db, rel, inner, a2, depth + 1);
      if (f.child.replace(/^public\./, "") === table) {   // many-to-one: object
        cols.push(`(select to_json(x) from (select ${sub} from public.${ident(rel)} ${a2} where ${a2}.${ident(f.parent_col)} = ${alias}.${ident(f.child_col)}) x) as ${ident(as ?? rel)}`);
      } else {                                              // one-to-many: array
        cols.push(`(select coalesce(json_agg(x), '[]'::json) from (select ${sub} from public.${ident(rel)} ${a2} where ${a2}.${ident(f.child_col)} = ${alias}.${ident(f.parent_col)}) x) as ${ident(as ?? rel)}`);
      }
      continue;
    }
    if (item === "*") { cols.push(`${alias}.*`); continue; }
    // a column, with an alias and a cast as PostgREST takes them (`alias:col::type`); the result keeps the column's name, as
    // PostgREST names it (installer/god-anchor.mjs GOD_RECORD_SELECT casts every column to text)
    const c = item.match(/^(?:([a-z_][a-z0-9_]*):)?([a-z_][a-z0-9_]*)(?:::([a-z]+))?$/i);
    if (!c || (c[3] && !CASTS.has(c[3].toLowerCase()))) throw httpError(400, "PGRST100", `unsupported select item ${item}`);
    const col = `${alias}.${ident(c[2])}`;
    cols.push(c[3] ? `cast(${col} as ${c[3].toLowerCase()}) as ${ident(c[1] ?? c[2])}` : `${col}${c[1] ? ` as ${ident(c[1])}` : ""}`);
  }
  return cols.join(", ");
}
const OPS = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=" };
function whereSql(params, url, alias) {
  const conds = [];
  for (const [k, raw] of url.searchParams) {
    if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(k)) continue;
    const m = raw.match(/^(eq|neq|gt|gte|lt|lte|is|in)\.(.*)$/s);
    if (!m) throw httpError(400, "PGRST100", `unsupported filter ${k}=${raw}`);
    const col = `${alias}.${ident(k)}`;
    if (m[1] === "is") conds.push(`${col} is ${m[2] === "null" ? "null" : m[2] === "true" ? "true" : m[2] === "false" ? "false" : "unknown"}`);
    else if (m[1] === "in") {
      const vals = m[2].replace(/^\(|\)$/g, "").split(",").map((x) => x.replace(/^"|"$/g, ""));
      conds.push(`${col}::text in (${vals.map((v) => { params.push(v); return `$${params.length}`; }).join(", ")})`);
    } else { params.push(m[2]); conds.push(`${col}::text ${OPS[m[1]]} $${params.length}`); }
  }
  return conds.length ? ` where ${conds.join(" and ")}` : "";
}
async function getRows(db, who, table, url) {
  const params = []; const select = await selectSql(db, table, url.searchParams.get("select"));
  let sql = `select ${select} from public.${ident(table)} t0${whereSql(params, url, "t0")}`;
  const order = url.searchParams.get("order");
  if (order) sql += ` order by ${order.split(",").map((o) => { const [c, dir] = o.split("."); return `t0.${ident(c)} ${dir === "desc" ? "desc" : "asc"}`; }).join(", ")}`;
  const limit = url.searchParams.get("limit"); if (limit) sql += ` limit ${Number(limit)}`;
  const res = await asRole(db, who, (d) => d.query(`select coalesce(json_agg(x), '[]'::json) as r from (${sql}) x`, params));
  return res.rows[0].r;
}
async function insertRows(db, who, table, url, body, prefer) {
  const rows = Array.isArray(body) ? body : [body];
  if (!rows.length) return [];
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  // typed through json_populate_recordset: the table's column types apply; columns not given keep their defaults
  let sql = `insert into public.${ident(table)} (${cols.map(ident).join(", ")}) select ${cols.map((c) => `x.${ident(c)}`).join(", ")}
    from json_populate_recordset(null::public.${ident(table)}, $1::json) x`;
  const conflict = url.searchParams.get("on_conflict");
  if (conflict) {
    const target = conflict.split(",").map(ident).join(", ");
    sql += /resolution=ignore-duplicates/.test(prefer) ? ` on conflict (${target}) do nothing`
      : ` on conflict (${target}) do update set ${cols.map((c) => `${ident(c)} = excluded.${ident(c)}`).join(", ")}`;
  }
  const res = await asRole(db, who, (d) => d.query(`with ins as (${sql} returning *) select coalesce(json_agg(ins), '[]'::json) as r from ins`, [JSON.stringify(rows)]));
  return res.rows[0].r;
}
async function updateRows(db, who, table, url, body) {
  const params = []; const sets = Object.keys(body).map((c) => { const v = body[c]; params.push(v !== null && typeof v === "object" ? JSON.stringify(v) : v); return `${ident(c)} = $${params.length}`; });
  const where = whereSql(params, url, "t0");
  if (!where) throw httpError(400, "21000", "UPDATE requires a WHERE clause");
  const res = await asRole(db, who, (d) => d.query(`with up as (update public.${ident(table)} t0 set ${sets.join(", ")}${where} returning t0.*) select coalesce(json_agg(up), '[]'::json) as r from up`, params));
  return res.rows[0].r;
}

// ---- HTTP --------------------------------------------------------------------------------------------------------
async function readBody(req) {
  const chunks = []; for await (const c of req) chunks.push(c);
  const s = Buffer.concat(chunks).toString("utf8");
  return s ? JSON.parse(s) : null;
}
function send(res, status, body, headers = {}) {
  const text = body === undefined ? "" : JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", ...headers }); res.end(text);
}

export async function start({ port = LOCAL.port, quiet = false } = {}) {
  const db = await openDb();
  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`); const path = url.pathname;
    try {
      if (path === "/__health") return send(res, 200, { ok: true });
      // auth
      if (path === "/auth/v1/admin/users" && req.method === "POST") {
        if (caller(req).kind !== "service") throw httpError(403, "not_admin", "User not allowed");
        const b = await readBody(req);
        if (users.has(b.email)) throw httpError(422, "email_exists", "A user with this email address has already been registered");
        const user = { id: randomUUID(), email: b.email, user_metadata: b.user_metadata ?? {}, created_at: new Date().toISOString() };
        users.set(b.email, { user, password: b.password });
        return send(res, 200, publicUser(user));
      }
      if (path === "/auth/v1/token" && req.method === "POST") {
        const b = await readBody(req); const grant = url.searchParams.get("grant_type");
        if (grant === "password") {
          const u = users.get(b.email);
          if (!u || u.password !== b.password) throw httpError(400, "invalid_credentials", "Invalid login credentials");
          return send(res, 200, session(b.email));
        }
        if (grant === "refresh_token") {
          const kept = refresh.get(b.refresh_token);
          if (!kept) throw httpError(400, "refresh_token_not_found", "Invalid Refresh Token");
          refresh.delete(b.refresh_token); return send(res, 200, session(kept.email, kept.sid));
        }
        throw httpError(400, "unsupported_grant_type", `grant ${grant} not supported here`);
      }
      if (path === "/auth/v1/user" && req.method === "GET") {
        const who = caller(req);
        if (who.kind !== "user") throw httpError(401, "no_authorization", "This endpoint requires a valid Bearer token");
        const u = [...users.values()].find((x) => x.user.id === who.sub);
        if (!u) throw httpError(403, "user_not_found", "User from sub claim in JWT does not exist");
        return send(res, 200, publicUser(u.user));
      }
      if (path === "/auth/v1/logout") { res.writeHead(204); return res.end(); }
      // storage
      const sign = path.match(/^\/storage\/v1\/object\/sign\/([^/]+)\/(.+)$/);
      if (sign && req.method === "POST") {
        const b = await readBody(req);
        return send(res, 200, { signedURL: `/object/sign/${sign[1]}/${sign[2]}?token=e2e&expires_in=${b?.expiresIn ?? 60}` });
      }
      // data
      const rpcM = path.match(/^\/rest\/v1\/rpc\/([a-z_][a-z0-9_]*)$/i);
      if (rpcM && (req.method === "POST" || req.method === "GET")) {
        const args = req.method === "POST" ? await readBody(req) : Object.fromEntries(url.searchParams);
        return send(res, 200, await rpc(db, caller(req), rpcM[1], args ?? {}));
      }
      const tbl = path.match(/^\/rest\/v1\/([a-z_][a-z0-9_]*)$/i);
      if (tbl) {
        const who = caller(req); const prefer = String(req.headers.prefer ?? "");
        if (req.method === "GET") return send(res, 200, await getRows(db, who, tbl[1], url));
        if (req.method === "POST") { const out = await insertRows(db, who, tbl[1], url, await readBody(req), prefer); return /return=representation/.test(prefer) ? send(res, 201, out) : send(res, 201, undefined); }
        if (req.method === "PATCH") { const out = await updateRows(db, who, tbl[1], url, await readBody(req)); return /return=representation/.test(prefer) ? send(res, 200, out) : send(res, 204, undefined); }
      }
      throw httpError(404, "PGRST000", `not implemented by the local e2e stand-in: ${req.method} ${path}`);
    } catch (e) {
      const status = e.status ?? 400;   // PostgREST answers a raised exception (P0001) with 400
      if (!quiet && status >= 500) console.error(e);
      return send(res, status, { code: e.code ?? "P0001", message: e.message, details: null, hint: null, error: e.code, error_description: e.message, msg: e.message });
    }
  });
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  if (!quiet) console.log(`local supabase stand-in on http://127.0.0.1:${port} (PGlite, ${readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).length} migrations)`);
  return { server, db, close: () => new Promise((r) => server.close(r)) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  start().catch((e) => { console.error(e); process.exit(1); });
}
