// Test database: PGlite (in-process Postgres) with the real migrations applied.
// Supabase provides the `auth` schema; here it is shimmed so auth.uid() reads a session setting.
// Real-branch runs (Vitest against a Supabase branch, architecture §1) replace this file's `open()` only.
import { PGlite } from "@electric-sql/pglite";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PoolClient } from "pg";
import { connectPool, isLocalHost } from "../scripts/pg-connect.mjs";
import { REMOTE_POOL_MAX, remoteConnections } from "./db-pool";
import { caller, late, live, type Caller } from "./running_test";
import { installTestEntitlement, testEntitlementBody } from "./test-entitlement.mjs";

/** The subset of PGlite the tests use; the remote (staging-branch) mode implements the same shape over `pg`. */
export type Db = { query<T = unknown>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>; exec(sql: string): Promise<unknown>; close?: () => Promise<void> };

const STAGING_REF = "aizqfuyuyghzzwgyiffm";   // the only remote the suite may truncate

/** Remote mode: STAGING_DATABASE_URL (session pooler, port 5432). Each query takes a pool connection → real concurrency,
 *  except inside asRole and withRollback, which pin one.
 *  The connection goes through the one helper: TLS verified against the pinned Supabase CA (T-SEC01-03, AC-40). */
async function openRemote(url: string): Promise<Db> {
  // or a throwaway local Supabase stack, named host:port by THROWAWAY_DATABASE for that run only (local-realdb-2026-11-03), never
  // the shared local stack: the reset below truncates every public table. Setting up the throwaway stack (after supabase db reset):
  //   docker exec supabase_db_<its project_id> psql -U supabase_admin -d postgres -c "alter database postgres set cyberos.throwaway = 'on'"
  // (a superuser: the postgres role may not set a custom parameter on the database)
  // and the reset runs only on a database that says so in its stored settings (a port-forward or the shared stack does not; the
  // session value is not read, since ?options=-c or PGOPTIONS can set it). A URL whose query names host, hostaddr, port or options
  // is refused: node-postgres connects where those say, not to the host the guard read.
  const u = new URL(url);
  const throwaway = !!process.env.THROWAWAY_DATABASE && isLocalHost(u.hostname) && `${u.hostname}:${u.port}` === process.env.THROWAWAY_DATABASE;
  if (!url.includes(STAGING_REF) && !throwaway) throw new Error("refusing to run destructive tests against a non-staging database");
  if (throwaway && ["host", "hostaddr", "port", "options"].some((k) => u.searchParams.has(k))) throw new Error("refusing a throwaway database URL whose query names host, hostaddr, port or options");
  const pool = connectPool(url, { max: REMOTE_POOL_MAX });
  const remote = remoteConnections(pool, { ready: live });   // never sends a statement of a test two times (tests/db-pool.ts, staging-econnreset)
  if (throwaway && (await remote.query(`select exists (select 1 from pg_db_role_setting s join pg_database d on d.oid = s.setdatabase
      where d.datname = current_database() and s.setrole = 0 and 'cyberos.throwaway=on' = any(s.setconfig)) as on`)).rows[0].on !== true) {
    await pool.end();
    throw new Error("refusing to reset a local database not marked throwaway (alter database postgres set cyberos.throwaway = 'on')");
  }
  // a pinned connection is for the test that pinned it: a test after its time limit can still hold one while the next test runs
  let pinned: { client: PoolClient; by: Caller } | null = null;
  const own = () => {
    const by = live();
    if (!pinned || late(pinned.by)) return null;
    // a hook, or a call that lost its test: another connection would have another role, with no word
    if (pinned.by !== by) throw new Error("the running test holds the connection of this db, and this call is not from that test");
    return pinned.client;
  };
  const db: Db & { pin: (fn: () => Promise<void>) => Promise<void>; session: () => Promise<PoolClient> } = {
    query: async (sql, params) => (own()?.query(sql, params as any[]) ?? remote.query(sql, params)) as any,
    exec: async (sql) => own()?.query(sql) ?? remote.query(sql),
    // re-entrant: inside withRollback, asRole's pin keeps the transaction's connection. A client whose work failed is
    // destroyed, never pooled: its role, claim or transaction may not have been reset (PRG-804 L4)
    pin: async (fn) => {
      if (own()) return fn();
      const mine = pinned = { client: await remote.connect(), by: caller() };
      let failure: Error | undefined;
      try { await fn(); } catch (e) { failure = e instanceof Error ? e : new Error(String(e)); throw e; }
      // a refusal after which asRole or withRollback reset the connection is clean: the client goes back to the pool, so each
      // refused rpc does not open a new connection (aiport01-pin-reconnect)
      finally { if (pinned === mine) pinned = null; mine.client.release(failure && !cleanFailures.has(failure) ? failure : undefined); }
    },
    session: async () => { live(); return remote.connect(); },   // withSessions: a dedicated connection per racing transaction
    close: async () => { live(); await pool.end(); },
  };
  // synthetic data only: wipe public tables before the run (branch only, guarded above)
  // the module declaration's tables (0144) hold the migrations' rows, not test data: the reset leaves them as migrated; the GOD
  // record (0146) refuses TRUNCATE always, also here (D-066), so it keeps its entries from run to run and tests read it from its head.
  // A consequence on staging (review round 1, L6): its entries outlive the users and records they name, and a test that restores a
  // backup into the database or needs an empty record must run on PGlite (openLocal, openLocalAt) or on a fresh branch, never here
  // the installation row and the entitlement tables (migration entitlement) refuse TRUNCATE for everyone too: the reset leaves
  // them, and testEntitlement below gives a run the harness's file when the database holds none
  const t = await remote.query(`select tablename from pg_tables where schemaname = 'public' and tablename not in ('schema_migrations', 'module_record_kinds', 'module_core_writers', 'god_record', 'installation', 'entitlement_signers', 'entitlement_files')`);
  // the immutable tables refuse TRUNCATE (0064) except in this reset: the migration role, one transaction, the setting on. The
  // module guard (0144) has no exit for it: the reset runs as the tables' owner, which it accepts as an owner session (ADR-014
  // point 4); the setting lets no other role past it
  if (t.rows.length) await remote.query(`begin; set local cyberos.staging_reset = 'on'; truncate ${t.rows.map((r: { tablename: string }) => `public."${r.tablename}"`).join(", ")} restart identity cascade; commit;`);
  await remote.query(`insert into org_policy (id) values (1) on conflict (id) do nothing`);
  await testEntitlement(db);
  // No harness grants: the privileges under test are exactly those the migrations declare (T-SEC01-04, ADR-008).
  return db;
}

/** The harness's entitlement (T-ENT01-01; REQ-ENT-06), in tests/test-entitlement.mjs: the e2e stand-in installs the same one.
 *  A test that changes the entitlement runs on a database of its own (openLocal) or inside withRollback: the tables are
 *  append-only, so a staging run keeps what a test adds. */
export { TEST_INSTALLATION, TEST_SIGNER_FINGERPRINT, testEntitlementBody } from "./test-entitlement.mjs";
/** Installs a new harness file of this installation that names these modules (a test's own module too, as a release's file would
 *  name it), with the next serial. Use it on a database of the test's own or inside withRollback. */
export async function entitleModules(db: Pick<Db, "query">, modules: string[], a: { notAfter?: string } = {}): Promise<void> {
  const id = (await db.query<{ id: string }>(`select id::text as id from installation`)).rows[0].id;
  const next = (await db.query<{ n: number }>(`select coalesce(max(serial), 0)::int + 1 as n from entitlement_files where body ->> 'installation_id' = $1`, [id])).rows[0].n;
  const fp = (await db.query<{ f: string }>(`select entitlement_signer_at(clock_timestamp()) as f`)).rows[0].f;
  await db.query(`select install_entitlement($1::jsonb, $2, 'installer')`, [JSON.stringify(testEntitlementBody({ serial: next, installationId: id, modules, notAfter: a.notAfter })), fp]);
}
const testEntitlement = (db: Db): Promise<void> => installTestEntitlement(db);

/** A restore's target, as a new project is: the schema, the release's keys (the harness key), an installation id of its own and
 *  no accepted entitlement file (the restore refuses a target that holds one, installer/restore-export.mjs). The harness file and
 *  id of openLocal are replaced by the tables' owner with triggers off, as nothing in the application can do (the tables are
 *  append-only). The export's files then name another installation: they are history, and a test that writes after the restore
 *  installs a file for the target's id first (entitleModules). */
export async function openRestoreTarget(): Promise<PGlite> {
  const db = await openLocal();
  await db.query("begin"); await db.query("set local session_replication_role = replica");
  await db.query("delete from entitlement_files"); await db.query("delete from installation");
  await db.query("insert into installation (id) values (gen_random_uuid())"); await db.query("commit");
  return db;
}

export async function open(): Promise<Db> {
  live();
  if (process.env.STAGING_DATABASE_URL) return openRemote(process.env.STAGING_DATABASE_URL);
  return migrated();
}
/** In-process PGlite with every migration applied, in either mode: a database of its own (the logical export's restore proof
 *  restores into one; tests/logical_export.test.ts). */
export const openLocal = (): Promise<PGlite> => migrated();
/** In-process PGlite with the migrations up to `version` (e.g. "0092") applied: an installation of an earlier release, for the
 *  installer's upgrade tests (T-DIST01-06). */
export const openLocalAt = async (version: string): Promise<PGlite> => {
  const db = await migrated(version);
  if (version === "0000") await db.exec(AUTH_STAND_IN);   // a new, empty project has the sign-in tables of Supabase already
  return db;
};
/** In-process PGlite with the migrations' own rows only: every migration applied and nothing of the harness, so no test key and no
 *  test entitlement (entitlement_verify.test.ts reads the release's key in it). */
export const openMigrationsOnly = (): Promise<PGlite> => migrated(undefined, false);
/** PGlite only: the auth.users and auth.identities stand-in with the columns the owner functions read (start_owner_recovery
 *  compares the current owner's auth email since the SDD-OWNER-01 review); Supabase has the real tables and grants no CREATE there. */
export const AUTH_STAND_IN = `
  create table if not exists auth.users (id uuid primary key, email text, email_confirmed_at timestamptz,
    is_anonymous boolean not null default false, role text default 'authenticated', encrypted_password text);
  create table if not exists auth.identities (id uuid primary key default gen_random_uuid(), provider_id text not null,
    user_id uuid not null references auth.users(id) on delete cascade, identity_data jsonb not null, provider text not null)`;
/** Makes the auth stand-in in a database that `open()` gave. In remote mode it does nothing: hosted Supabase has the real tables,
 *  and it grants no CREATE in the auth schema (staging runs 2026-11-02 and 2026-12-09). */
export async function authStandIn(db: Db): Promise<void> {
  if (process.env.STAGING_DATABASE_URL) return;
  await db.exec(AUTH_STAND_IN);
}

/** The template of a migrated database: the migration files it holds, and the file in the temporary folder that keeps it. The file
 *  name comes from the content of this file, the harness entitlement, the migrations and the lockfile. */
export function template(upTo?: string, harness = true): { dir: string; files: string[]; cache: string; harness: boolean } {
  const dir = join(__dirname, "..", "supabase", "migrations");
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql") && (!upTo || f.slice(0, 4) <= upTo)).sort();
  const key = createHash("sha256").update(readFileSync(__filename)).update(readFileSync(join(__dirname, "test-entitlement.mjs"))).update(readFileSync(join(__dirname, "..", "package-lock.json"))).update(`upTo:${upTo ?? "all"}${harness ? "" : " no harness"}\0`);
  for (const f of files) key.update(`${f}\0`).update(readFileSync(join(dir, f))).update("\0");
  return { dir, files, harness, cache: join(tmpdir(), `cyberos-pglite-${key.digest("hex").slice(0, 32)}.tar`) };
}

const load = async (tar: Buffer): Promise<PGlite> => { const db = new PGlite({ loadDataDir: new Blob([new Uint8Array(tar)]) }); await db.query("select 1"); return db; };
/** The template that this process uses, by the name of its file. The migrations and the harness write the time of the build into
 *  rows (entitlement_signers.added_at). Two workers that start with no file each build one, and the last one stays on the disk. A
 *  process that read the file at each open then got two databases of different builds (backup-test-two-databases). */
const templates = new Map<string, Promise<Buffer>>();

/** A new database with every migration applied. The template is built once, then each open loads a copy of that data directory.
 *  A load takes about 150 ms. A build takes about 1 s. All databases of one process are copies of one build. */
async function migrated(upTo?: string, harness = true): Promise<PGlite> {
  const t = template(upTo, harness);
  const known = templates.get(t.cache);
  if (known) return load(await known);
  const first = readOrBuild(t);
  const tar = first.then((f) => f.tar); templates.set(t.cache, tar);
  tar.catch(() => templates.delete(t.cache));   // a failed build is not kept: the next open tries again
  return (await first).db;
}

/** The template from the disk, or a new build of it when there is none, and a first database of it. */
async function readOrBuild({ dir, files, cache, harness }: ReturnType<typeof template>): Promise<{ tar: Buffer; db: PGlite }> {
  try { const tar = readFileSync(cache); return { tar, db: await load(tar) }; } catch { /* none yet, or unreadable (cut short): built again below */ }
  const db = new PGlite();
  await db.exec(`
    create schema if not exists auth;
    create or replace function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create role anon nologin;
    grant usage on schema public to authenticated;
    -- the hosted platform's default privileges for objects the migration role creates in public: without them a table a
    -- migration forgets to revoke from service_role passed here and failed only on staging (0080, scope-binding-lows)
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  `);
  // Supabase Storage stand-in: the tables, the helper and the grants migration 0051 relies on (storage.buckets,
  // storage.objects with row-level security, storage.foldername()), shaped like the platform's (REC-AUDIT-004 F-052, DEC-120).
  await db.exec(`
    create schema if not exists storage;
    create table storage.buckets (id text primary key, name text not null unique, owner uuid, public boolean default false,
      file_size_limit bigint, allowed_mime_types text[], created_at timestamptz default now(), updated_at timestamptz default now());
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid,
      created_at timestamptz default now(), updated_at timestamptz default now(), metadata jsonb, unique (bucket_id, name));
    alter table storage.objects enable row level security;
    create or replace function storage.foldername(name text) returns text[] language plpgsql immutable as
      $$ declare _parts text[]; begin select string_to_array(name, '/') into _parts; return _parts[1:array_length(_parts, 1) - 1]; end $$;
    grant usage on schema storage to authenticated, anon, service_role;
    grant all on storage.objects to authenticated, anon, service_role;
    grant select on storage.buckets to authenticated, anon;
    grant all on storage.buckets to service_role;
    grant execute on function storage.foldername(text) to authenticated, anon, service_role;
  `);
  for (const f of files) await db.exec(readFileSync(join(dir, f), "utf8"));
  if (harness) await testEntitlement(db as unknown as Db);
  const tar = Buffer.from(await (await db.dumpDataDir("none")).arrayBuffer()); await db.close();
  // builds a day old or more go first, about 35 MB each; a newer one may be another checkout's, in use
  const dayAgo = Date.now() - 86_400_000;
  for (const f of readdirSync(tmpdir()).filter((f) => f.startsWith("cyberos-pglite-")))
    try { if (statSync(join(tmpdir(), f)).mtimeMs < dayAgo) rmSync(join(tmpdir(), f)); } catch { /* gone already, or not ours */ }
  const part = `${cache}.${process.pid}`;   // written whole, then renamed: a parallel worker never loads half a file
  writeFileSync(part, tar); renameSync(part, cache);
  return { tar, db: await load(tar) };   // a loaded copy, as every later open gets (the build's own session differs, e.g. client_min_messages)
}

/** Run `fn` under a role `installer` that the test made on its own local database (a restore with fewer rights). It is here because only
 *  this file changes the role (asRole below). asRole is for the roles of the API only. */
export async function asInstallerRole<T>(db: { exec: (sql: string) => Promise<unknown> }, fn: () => Promise<T>): Promise<T> {
  await db.exec("set role installer");
  try { return await fn(); } finally { await db.exec("reset role"); }
}

/** The client-facing database roles a test may assume (plus the server's service role). */
export type DbRole = "anon" | "authenticated" | "service_role";
const DB_ROLES: readonly DbRole[] = ["anon", "authenticated", "service_role"];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Run `fn` under one database role — the ONLY place in the tests that changes role (T-SEC01-04, ADR-008 §5;
 *  privileges.test.ts fails on a role change anywhere else). `sub` sets the JWT subject that auth.uid() reads.
 *  Remote mode pins one pooled connection so the role, the claim and the probes share it (PRG-085, PRG-122);
 *  PGlite is a single connection anyway. The role and the claim are reset even when `fn` throws; inside withRollback
 *  the rollback restores them when a failed statement leaves the transaction unable to run the reset, and `fn`'s
 *  error is the one reported. Not nestable and not concurrent on one db: the inner reset would drop the outer role,
 *  and the pinned connection is shared, so either is refused. */
export async function asRole<T>(db: Db, role: DbRole, fn: () => Promise<T>, opts: { sub?: string | null } = {}): Promise<T> {
  if (!DB_ROLES.includes(role)) throw new Error(`asRole: unknown role ${JSON.stringify(role)}`);
  const sub = opts.sub ?? "";
  if (sub && !UUID_RE.test(sub)) throw new Error(`asRole: sub must be a uuid, got ${JSON.stringify(sub)}`);
  if (held(inRole, db)) throw new Error("asRole: already inside asRole on this db (nested or concurrent)");
  let out!: T;
  const run = async () => {
    await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${sub}', false);`);
    let failed = false, error: unknown;
    try { out = await fn(); } catch (e) { failed = true; error = e; }
    try { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
    catch (e) { if (!failed) throw e; throw dirty(error); }   // an aborted transaction refuses the reset; keep fn's error, not clean
    if (failed) throw clean(error);
  };
  const pin = (db as any).pin as undefined | ((f: () => Promise<void>) => Promise<void>);
  const by = caller(); inRole.set(db, by);
  try { if (pin) await pin(run); else await run(); } finally { if (inRole.get(db) === by) inRole.delete(db); }
  return out;
}
const inRole = new WeakMap<Db, Caller>();
/** Whether another call holds the role or the transaction of `db`. With a pin, a test after its time limit has a connection of its own,
 *  so it does not refuse the next test. PGlite has one connection: there the late test still holds it, and the next test is refused. */
const held = (m: WeakMap<Db, Caller>, db: Db) => { const by = m.get(db); return !!by && !(late(by) && "pin" in db); };

/** Runs fn in one transaction that is always rolled back, on one connection in remote mode: for fixtures the staging
 *  reset cannot remove (it truncates public only), such as rows in storage.buckets and storage.objects, where direct
 *  deletes are refused by the platform's protect_objects_delete trigger. A statement expected to fail inside fn needs a
 *  savepoint, since an error aborts the transaction. Not nestable and not concurrent on one db: a nested begin is a
 *  no-op and the inner rollback would end the outer transaction, so what the outer fn does next would commit (PRG-806).
 *  When the rollback itself fails (a broken connection), fn's error is the one reported. */
export async function withRollback(db: Db, fn: () => Promise<void>) {
  if (held(inTx, db)) throw new Error("withRollback: already inside withRollback on this db (nested or concurrent)");
  const run = async () => {
    await db.exec("begin");
    let failed = false, error: unknown;
    try { await fn(); } catch (e) { failed = true; error = e; }
    try { await db.exec("rollback"); } catch (e) { if (!failed) throw e; throw dirty(error); }
    if (failed) throw clean(error);
  };
  const pin = (db as any).pin as undefined | ((f: () => Promise<void>) => Promise<void>);
  const by = caller(); inTx.set(db, by);
  try { if (pin) await pin(run); else await run(); } finally { if (inTx.get(db) === by) inTx.delete(db); }
}
const inTx = new WeakMap<Db, Caller>();
/** Errors of a run whose connection was reset after the failure (role and claim reset, or the transaction rolled back). */
const cleanFailures = new WeakSet<Error>();
const clean = (e: unknown) => { if (e instanceof Error) cleanFailures.add(e); return e; };
/** An inner run may have marked the error clean; a reset that then failed leaves the connection dirty (N2 review L-3). */
const dirty = (e: unknown) => { if (e instanceof Error) cleanFailures.delete(e); return e; };
/** Whether `e` left its connection reset. pin() then gives the connection back to the pool to use again, and destroys it otherwise
 *  (aiport01-pin-reconnect). Exported for tests/db_pin_release.test.ts (review L-10 of N2). */
export const leftClean = (e: unknown) => e instanceof Error && cleanFailures.has(e);

/** A connection of its own, for races: it holds its own transaction while another session waits on its locks. */
export type Session = { pid: number; query<T = unknown>(sql: string, params?: unknown[]): Promise<{ rows: T[] }> };

/** Remote mode only (PGlite is one connection, so nothing interleaves there): `n` dedicated pool connections for race tests
 *  (REC-AUDIT-004 F-088 to F-091, audit4-db-staging). They run as the login role, as the other tests' function calls do (the
 *  functions authorize by their actor argument), or, given `role`, under that role for the whole session, as a route's request
 *  runs (the module guard accepts the login role, the tables' owner, as an owner session: ADR-014 point 4, tasks v0.24). This
 *  helper is the only other place a test changes role (privileges.test.ts allows this file). The connections are destroyed
 *  afterwards, never pooled, since a race may leave a transaction open or a role set. */
export async function withSessions(db: Db, n: number, fn: (sessions: Session[]) => Promise<void>, opts: { role?: DbRole } = {}) {
  const connect = (db as any).session as undefined | (() => Promise<PoolClient>);
  if (!connect) throw new Error("withSessions: remote mode only (STAGING_DATABASE_URL)");
  if (opts.role !== undefined && !DB_ROLES.includes(opts.role)) throw new Error(`withSessions: unknown role ${JSON.stringify(opts.role)}`);
  const clients: PoolClient[] = [];
  try {
    for (let i = 0; i < n; i++) {
      const c = await connect(); clients.push(c);
      if (opts.role) await c.query(`set role ${opts.role}`);
    }
    const sessions = await Promise.all(clients.map(async (c) => ({
      pid: (await c.query<{ pid: number }>("select pg_backend_pid() as pid")).rows[0].pid,
      query: async (sql: string, params?: unknown[]) => { live(); return c.query(sql, params as any[]) as any; },
    })));
    // The sessions took the pool's open connections. A test looks at a lock through the pool while a call waits, and the owner lock
    // waits only 800 ms (0231). A new connection takes about six trips, so one is opened here, before the race.
    await db.query("select 1");
    await fn(sessions);
  } finally { for (const c of clients) c.release(true); }
}

/** A signed-in user's session: role authenticated with auth.uid() = userId (RLS reads). */
export async function asUser(db: Db, userId: string | null, fn: () => Promise<void>) {
  await asRole(db, "authenticated", fn, { sub: userId });
}

export const U = {
  stephen: "00000000-0000-4000-8000-000000000001",
  demo:    "00000000-0000-4000-8000-000000000002",
  outsider:"00000000-0000-4000-8000-000000000003",
  pending: "00000000-0000-4000-8000-000000000004",
};

// synthetic addresses only (LSN-029; W1, DEC-202): a real member's address here collides with that member's real sign-in on staging
export async function seed(db: Db): Promise<{ project: string }> {
  await db.exec(`
    insert into users (id, email, admitted_at) values
      ('${U.stephen}', 'approver.synthetic@example.test', now()),
      ('${U.demo}',    'reviewer.synthetic@example.test', now()),
      ('${U.outsider}','outsider@example.test', now()),
      ('${U.pending}', 'pending@example.test', null);
  `);
  const r = await db.query<{ id: string }>(
    `insert into projects (name, created_by) values ('First project', '${U.stephen}') returning id`);
  const project = r.rows[0].id;
  await db.exec(`
    insert into memberships (project_id, user_id, created_by) values
      ('${project}', '${U.stephen}', '${U.stephen}'), ('${project}', '${U.demo}', '${U.stephen}'),
      ('${project}', '${U.pending}', '${U.stephen}');
    insert into approver_assignments (project_id, user_id, created_by) values ('${project}', '${U.stephen}', '${U.stephen}');
    insert into org_admins (user_id, created_by) values ('${U.stephen}', '${U.stephen}');
  `);
  return { project };
}
