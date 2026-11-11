// T-DIST01-02 deciding evidence, database part (AC-DIST-08; plan section 6 DIST-08; REQ-DIST-07; ADR-009 Decision 4; U-09 A).
// A fresh installation has no organization admin (S). Its first owner's email is installation configuration, held in the one-row
// installation_settings table (migration 0094; written by the installer through set_first_owner_email, readable by no client
// role). first_owner(actor, request id), called by the sign-in callback as the service role, admits that person as S on their
// first verified sign-in and records the decision (actor, time, method `first-owner`) in the same transaction; any later attempt,
// an unverified email, another email, and an AI or service identity are refused and record nothing; two concurrent first sign-ins
// yield one S. Supabase provides auth.users; PGlite gets a stand-in with the columns the function reads (shim below).
// It runs on PGlite and on a real empty Supabase database (remote mode, first-owner-real-db). Supabase Auth keeps one account per
// email, so in remote mode each case's sign-in of the configured email gets a configured email of its own (ownerEmail); the two
// cases that need two accounts of one email at once are PGlite only, each saying why.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { asRole, open, seed, U, withRollback, withSessions, type Db } from "./db";
import { PRIVILEGE_CATALOG, NO_CLIENT_ACCESS } from "./privilege-catalog";

const REMOTE = !!process.env.STAGING_DATABASE_URL;
/** A function answer or a row read back: plain JSON values (timestamps from PGlite may come back as Date). */
type Json = Record<string, string | number | boolean | null | Date>;
let db: Db;
const call = (fn: string, args: unknown[]) => `select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`;
const rpc = async (fn: string, args: unknown[]) => (await db.query<{ r: Json }>(call(fn, args), args)).rows[0].r;
const firstOwner = (actor: string, req: string = randomUUID()) => rpc("first_owner", [actor, req]);
const setEmail = (email: string | null) => rpc("set_first_owner_email", [email]);
const count = async (sql: string, params: unknown[] = []) => (await db.query<{ n: number }>(`select count(*)::int as n from ${sql}`, params)).rows[0].n;

/** What a first-owner step may write: the S rows, the decisions, the admissions and the request log entries. */
async function recorded() {
  return {
    admins: await count(`org_admins`),
    decisions: await count(`installation_decisions`),
    admitted: await count(`users where admitted_at is not null`),
    logged: await count(`request_log where operation = 'first_owner'`),
  };
}

const ids: string[] = [];
/** A signed-in identity: the auth.users row Supabase Auth keeps and the users row the callback upserts. */
async function person(email: string, o: { verified?: boolean; anonymous?: boolean; role?: string; authRow?: boolean; usersRow?: boolean; identity?: boolean; identityEmail?: string } = {}) {
  const id = randomUUID(); ids.push(id);
  if (o.authRow !== false)
    await db.query(`insert into auth.users (id, email, email_confirmed_at, is_anonymous, role) values ($1, $2, $3, $4, $5)`,
      [id, email, o.verified === false ? null : new Date().toISOString(), o.anonymous ?? false, o.role ?? "authenticated"]);
  if (o.authRow !== false && o.identity !== false)   // the Google identity Supabase Auth keeps beside the account, with the provider's verification
    await db.query(`insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'google')`,
      [`g-${id}`, id, JSON.stringify({ email: o.identityEmail ?? email, email_verified: o.verified !== false })]);
  if (o.usersRow !== false) await db.query(`insert into users (id, email) values ($1, $2)`, [id, email]);
  return id;
}

/** Remote mode: auth accounts a run cut short left behind (its afterAll never ran). Only these tests make auth accounts on the
 *  subdomains of the synthetic domains (LSN-029): every address in tests/first_owner.test.ts and tests/api/first_owner.test.ts is
 *  on them, and only those are deleted, so a fixed address never collides with a leftover on the next run. */
const LEFTOVER_AUTH = `delete from auth.users where email ilike '%@first-owner.example.test' or email ilike '%@first-owner.elsewhere.test'`;
let fresh = 0;
/** The configured email for a case's sign-in. PGlite: the case variant given (accounts may share an email there). Remote: a new
 *  configured email for this case alone, so that no two auth accounts share an email; restoreOwner sets the usual one back. */
async function ownerEmail(variant: string) {
  if (!REMOTE) return variant;
  const email = variant.replace("@", `.case${++fresh}.${randomUUID().slice(0, 8)}@`);   // the variant's casing: matching stays case-insensitive
  await setEmail(email);
  return email;
}
const restoreOwner = () => setEmail("owner@first-owner.example.test");

/** The auth.users stand-in on PGlite (Supabase has the real table; there the statement does nothing). */
async function freshInstallation() {
  if (REMOTE) return;   // hosted Supabase has the real tables and grants no CREATE in auth (staging run 2026-11-02)
  await db.exec(`
    create table if not exists auth.users (id uuid primary key, email text, email_confirmed_at timestamptz,
      is_anonymous boolean not null default false, role text default 'authenticated', encrypted_password text);
    create table if not exists auth.identities (id uuid primary key default gen_random_uuid(), provider_id text not null,
      user_id uuid not null references auth.users(id) on delete cascade, identity_data jsonb not null, provider text not null);`);
}

// remote mode: the run's reset leaves no S, no decision and no settings row (tests/db.ts), as on a new installation
beforeAll(async () => { db = await open(); await freshInstallation(); if (REMOTE) await db.query(LEFTOVER_AUTH); });
afterAll(async () => {
  if (REMOTE && ids.length) await db.query(`delete from auth.users where id = any($1::uuid[])`, [ids]);
  await db?.close?.();
});

describe("installation settings (ADR-009 Decision 4: readable by no client role)", () => {
  it("is one row at most; RLS on with no policy; no client role holds anything on it or on the decisions", async () => {
    const t = (await db.query<{ relname: string; rls: boolean; policies: number }>(`
      select c.relname::text, c.relrowsecurity as rls, (select count(*)::int from pg_policy p where p.polrelid = c.oid) as policies
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname in ('installation_settings', 'installation_decisions') order by 1`)).rows;
    expect(t).toEqual([{ relname: "installation_decisions", rls: true, policies: 0 }, { relname: "installation_settings", rls: true, policies: 0 }]);
    await expect(db.query(`insert into installation_settings (id, first_owner_email) values (2, 'x@first-owner.example.test')`)).rejects.toThrow(/check/i);
    // what PUBLIC, anon and authenticated could use on them, directly or through PUBLIC (the catalog sweep checks the same globally)
    const held = (await db.query<{ who: string; what: string }>(`
      select r.rolname as who, o.object as what from unnest($1::text[], $2::text[]) as o(object, kind)
      cross join (select rolname from pg_roles where rolname in ('anon', 'authenticated')) r
      where (o.kind = 'table' and has_table_privilege(r.rolname, o.object, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER'))
         or (o.kind = 'function' and has_function_privilege(r.rolname, o.object, 'EXECUTE'))`,
      [NO_CLIENT_ACCESS.map((o) => o.object), NO_CLIENT_ACCESS.map((o) => o.kind)])).rows;
    expect(held).toEqual([]);
    // declared in the catalog file as client-inaccessible, and never as a client grant
    for (const o of ["public.installation_settings", "public.installation_decisions", "public.first_owner(uuid, uuid, text)", "public.set_first_owner_email(text)"]) {
      expect(NO_CLIENT_ACCESS.map((e) => e.object)).toContain(o);
      expect(PRIVILEGE_CATALOG.some((e) => e.object === o || e.object.startsWith(`${o}.`))).toBe(false);
    }
  });

  it("anon and authenticated can neither read the settings nor call the two functions; the service role can", async () => {
    for (const role of ["anon", "authenticated"] as const)
      await asRole(db, role, async () => {
        await expect(db.query(`select * from installation_settings`)).rejects.toThrow(/permission denied/);
        await expect(db.query(`select * from installation_decisions`)).rejects.toThrow(/permission denied/);
        await expect(db.query(call("first_owner", [U.stephen, randomUUID()]), [U.stephen, randomUUID()])).rejects.toThrow(/permission denied/);
        await expect(db.query(call("set_first_owner_email", ["x@first-owner.example.test"]), ["x@first-owner.example.test"])).rejects.toThrow(/permission denied/);
      }, { sub: U.stephen });
    await asRole(db, "service_role", async () => {
      expect((await db.query<{ r: Json }>(call("first_owner", [randomUUID(), randomUUID()]), [randomUUID(), randomUUID()])).rows[0].r)
        .toEqual({ status: "refused", reason: "not-configured" });
    });
  });

  it("the setter stores the email trimmed and lower-cased, refuses a malformed one by name, and reports an unchanged value", async () => {
    for (const bad of [null, "", "   ", "no-at-sign", "two@@first-owner.example.test", "a@b", "a b@first-owner.example.test", `${"x".repeat(320)}@first-owner.example.test`])
      await expect(setEmail(bad)).rejects.toThrow(/ERR_UNPROCESSABLE: first owner email/);
    expect(await setEmail("  Owner.One@first-owner.Example.TEST ")).toEqual({ status: "set", first_owner_email: "owner.one@first-owner.example.test" });
    expect(await setEmail("owner.one@first-owner.example.test")).toEqual({ status: "unchanged", first_owner_email: "owner.one@first-owner.example.test" });
    expect(await setEmail("owner@first-owner.example.test")).toEqual({ status: "set", first_owner_email: "owner@first-owner.example.test" });
    expect(await count(`installation_settings`)).toBe(1);
  });
});

describe("AC-DIST-08 refusals record nothing (plan section 6 DIST-08)", () => {
  it("another email, an unverified email, an AI or service identity, a person without a users row", async () => {
    try {
      const before = await recorded();
      expect(await firstOwner(await person("someone.else@first-owner.example.test"))).toEqual({ status: "refused", reason: "other-email" });
      expect(await firstOwner(await person(await ownerEmail("owner@first-owner.example.test"), { verified: false }))).toEqual({ status: "refused", reason: "unverified" });
      // an AI or service identity: a principal with no human sign-in (no auth user), an anonymous auth user, a non-user auth role
      expect(await firstOwner(await person("owner@first-owner.example.test", { authRow: false, usersRow: false }))).toEqual({ status: "refused", reason: "not-a-person" });
      const svc = randomUUID(); ids.push(svc);
      await db.query(`insert into users (id, email) values ($1, 'agent@first-owner.example.test')`, [svc]);   // a users row with no auth identity
      expect(await firstOwner(svc)).toEqual({ status: "refused", reason: "not-a-person" });
      expect(await firstOwner(await person(await ownerEmail("OWNER@first-owner.example.test"), { anonymous: true, usersRow: false }))).toEqual({ status: "refused", reason: "not-a-person" });
      expect(await firstOwner(await person(await ownerEmail("Owner@first-owner.Example.test"), { role: "service_role", usersRow: false }))).toEqual({ status: "refused", reason: "not-a-person" });
      expect(await firstOwner(await person(await ownerEmail("owner@first-owner.EXAMPLE.test"), { usersRow: false }))).toEqual({ status: "refused", reason: "no-user-row" });
      expect(await recorded()).toEqual(before);
    } finally { await restoreOwner(); }
  });

  it("while recovery is in progress the step is refused like every write (maintenance_guard first) and records nothing", async () => {
    const before = await recorded();
    const owner = await person(await ownerEmail("Owner@first-owner.example.TEST"));   // configured before the window: the setter is a write too
    const w = (await db.query<{ id: string }>(`insert into maintenance_windows (reason, started_by) values ('drill', $1) returning id`, [await person("op@first-owner.example.test")])).rows[0].id;
    try {
      await expect(firstOwner(owner)).rejects.toThrow(/ERR_MAINTENANCE/);
      await expect(setEmail("owner@first-owner.example.test")).rejects.toThrow(/ERR_MAINTENANCE/);
    } finally {
      await db.query(`update maintenance_windows set ended_at = now(), ended_by = started_by, end_reason = 'done' where id = $1`, [w]);
      await restoreOwner();
    }
    expect(await recorded()).toEqual(before);
  });
});

describe("existing installations (CyberSkill's main and pilot already have an S)", () => {
  it("an installation with a current S is closed, configured or not, and records nothing", async () => {
    await withRollback(db, async () => {
      await seed(db);   // Stephen is S, as on main and pilot since the SQL-editor bootstrap
      const p = await person("first.owner@first-owner.example.test");
      const before = await recorded();
      expect(await firstOwner(p)).toEqual({ status: "refused", reason: "closed" });
      await db.exec("savepoint refused");   // the refusal aborts the transaction up to here
      await expect(setEmail("first.owner@first-owner.example.test")).rejects.toThrow(/ERR_CONFLICT: the first-owner step is closed/);
      await db.exec("rollback to savepoint refused");
      expect(await firstOwner(p)).toEqual({ status: "refused", reason: "closed" });
      expect(await recorded()).toEqual(before);
    });
  });
});

describe("AC-DIST-08 two concurrent first sign-ins yield one S", () => {
  it("the function serializes the step: the settings table lock is taken before any state is read", () => {
    const src = readFileSync(join(__dirname, "..", "supabase", "migrations", "0094_first_owner.sql"), "utf8");
    const body = src.slice(src.indexOf("create or replace function first_owner("));
    const lock = body.indexOf("lock table installation_settings in exclusive mode;");
    expect(lock).toBeGreaterThan(0);
    for (const read of ["replay(p_request_id", "from org_admins", "from installation_decisions", "from installation_settings where", "from auth.users"])
      expect(body.indexOf(read), read).toBeGreaterThan(lock);
    expect(src).toMatch(/create unique index if not exists installation_decisions_one_first_owner on installation_decisions \(method\) where method = 'first-owner'/);
  });

  // PGlite only: two accounts of the configured email at once, which Supabase Auth does not allow; the real-database races at the
  // end cover the same person's two callbacks
  it.skipIf(REMOTE)("the same person signing in twice at once (two callbacks) and two identities of the configured email: one S, one decision", async () => {
    // PGlite runs one connection, so the calls queue rather than interleave; the staging race at the end proves the wait itself
    await withRollback(db, async () => {
      const a = await person("oWner@first-owner.example.test"); const b = await person("owNer@first-owner.example.test");
      const rs = await Promise.all([firstOwner(a), firstOwner(a), firstOwner(b)]);
      expect(rs.filter((r) => r.status === "admitted")).toHaveLength(1);
      expect(rs.filter((r) => r.status === "refused").map((r) => r.reason)).toEqual(["closed", "closed"]);
      expect(await count(`org_admins where effective_to is null`)).toBe(1);
      expect(await count(`installation_decisions`)).toBe(1);
    });
  });
});

describe("PR #364 review: the configured email and the provider's verification", () => {
  it("medium 1: with no settings row the configuration's email (passed by the callback) is used; a disagreement with the row refuses", async () => {
    await withRollback(db, async () => {
      await db.query(`delete from installation_settings`);
      const a = await person("OWNEr@first-owner.example.test");
      expect(await rpc("first_owner", [a, randomUUID(), null])).toEqual({ status: "refused", reason: "not-configured" });
      expect(await rpc("first_owner", [a, randomUUID(), " Owner@first-owner.Example.test "])).toMatchObject({ status: "admitted", user_id: a });
    });
    await withRollback(db, async () => {
      await setEmail("owner@first-owner.example.test");
      const before = await recorded();
      const a = await person("OWNeR@first-owner.example.test");
      expect(await rpc("first_owner", [a, randomUUID(), "someone.else@first-owner.example.test"])).toEqual({ status: "refused", reason: "misconfigured" });
      expect(await recorded()).toEqual(before);
    });
  });

  it("low 2: an account that also has a non-Google identity (made in advance with a password) is refused", async () => {
    await withRollback(db, async () => {
      await setEmail("owner@first-owner.example.test");
      const before = await recorded();
      const linked = await person("OWNER@first-owner.Example.test");
      await db.query(`insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'email')`,
        [`e-${linked}`, linked, JSON.stringify({ email: "owner@first-owner.example.test", email_verified: true })]);
      expect(await firstOwner(linked)).toEqual({ status: "refused", reason: "other-identity" });
      expect(await recorded()).toEqual(before);
    });
  });

  it("an account that carries a password, with no email identity (made through the admin API), is refused (2026-11 review, 0097)", async () => {
    await withRollback(db, async () => {
      await setEmail("pw-owner@first-owner.example.test");
      const before = await recorded();
      const withPassword = await person("pw-owner@first-owner.example.test");
      await db.query(`update auth.users set encrypted_password = $2 where id = $1`, [withPassword, "$2a$10$" + "x".repeat(53)]);
      expect(await firstOwner(withPassword)).toEqual({ status: "refused", reason: "other-identity" });
      expect(await recorded()).toEqual(before);
      await db.query(`update auth.users set encrypted_password = '' where id = $1`, [withPassword]);   // a Google-only account keeps it empty
      expect((await firstOwner(withPassword)).status).toBe("admitted");
    });
  });
  it("low 3: an S from before this migration (no decision row), now ended, keeps the step closed for good", async () => {
    await withRollback(db, async () => {
      await setEmail("owner@first-owner.example.test");
      const old = await person("former.admin@first-owner.example.test");
      await db.query(`insert into org_admins (user_id, created_by, effective_to) values ($1, $1, now())`, [old]);
      expect(await count(`org_admins where effective_to is null`)).toBe(0);
      expect(await count(`installation_decisions`)).toBe(0);
      const before = await recorded();
      expect(await firstOwner(await person("OWner@first-owner.Example.test"))).toEqual({ status: "refused", reason: "closed" });
      expect(await recorded()).toEqual(before);
    });
  });

  it("medium 2: an account whose email was changed to the configured one, without a Google identity verified for it, is refused", async () => {
    await withRollback(db, async () => {
      await setEmail("owner@first-owner.example.test");
      const before = await recorded();
      const changed = await person("OWnER@first-owner.example.test", { identityEmail: "someone.else@first-owner.example.test" });   // updateUser({ email })
      expect(await firstOwner(changed)).toEqual({ status: "refused", reason: "unverified" });
      const noIdentity = await person(await ownerEmail("OwNER@first-owner.example.test"), { identity: false });
      expect(await firstOwner(noIdentity)).toEqual({ status: "refused", reason: "unverified" });
      expect(await recorded()).toEqual({ ...before, logged: before.logged });
    });
  });
});

describe("AC-DIST-08 the first verified sign-in of the configured email admits S once, recorded as a decision", () => {
  let owner: string; let first: Json; let req: string;

  it("admits the configured email's verified sign-in (case-insensitive) as S: admission, current S row, decision, request log", async () => {
    const before = await recorded();
    owner = await person("Owner@first-owner.Example.Test"); req = randomUUID();
    first = await firstOwner(owner, req);
    expect(first).toMatchObject({ status: "admitted", user_id: owner, method: "first-owner" });
    expect(first.decision_id).toMatch(/^[0-9a-f-]{36}$/); expect(first.decided_at).toBeTruthy();
    expect(await rpc("is_org_admin", [owner])).toBe(true);
    expect(await rpc("is_admitted", [owner])).toBe(true);
    const u = (await db.query<{ admitted_by: string }>(`select admitted_by from users where id = $1`, [owner])).rows[0];
    expect(u.admitted_by).toBe(owner);   // self-admission, as bootstrap-s.sql recorded it
    const d = (await db.query<Json>(`select id, method, actor_id, email, decided_at, request_id from installation_decisions`)).rows;
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ id: first.decision_id, method: "first-owner", actor_id: owner, email: "owner@first-owner.example.test", request_id: req });
    expect(new Date(String(d[0].decided_at instanceof Date ? d[0].decided_at.toISOString() : d[0].decided_at)).toISOString()).toBe(new Date(String(first.decided_at)).toISOString());
    const a = (await db.query<Json>(`select created_by, effective_to from org_admins where user_id = $1`, [owner])).rows;
    expect(a).toEqual([{ created_by: owner, effective_to: null }]);
    expect(await recorded()).toEqual({ admins: before.admins + 1, decisions: 1, admitted: before.admitted + 1, logged: 1 });
  });

  it("a retry of the same request returns the recorded answer and records nothing more", async () => {
    const before = await recorded();
    expect(await firstOwner(owner, req)).toEqual(first);
    expect(await recorded()).toEqual(before);
  });

  it("any later attempt is refused and records nothing: the same person, another verified sign-in of the configured email", async () => {
    const before = await recorded();
    expect(await firstOwner(owner)).toEqual({ status: "refused", reason: "closed" });
    // a second account with the configured email exists only on PGlite: hosted Supabase Auth keeps one account per email
    if (!REMOTE) expect(await firstOwner(await person("OWNER@first-owner.example.test"))).toEqual({ status: "refused", reason: "closed" });
    expect(await recorded()).toEqual(before);
  });

  it("the configured email cannot be changed once the step has closed", async () => {
    await expect(setEmail("someone.new@first-owner.example.test")).rejects.toThrow(/ERR_CONFLICT: the first-owner step is closed/);
    expect(await setEmail("owner@first-owner.example.test")).toEqual({ status: "unchanged", first_owner_email: "owner@first-owner.example.test" });
  });

  it("the step never runs again, even with no current S left", async () => {
    await db.query(`update org_admins set effective_to = now() where user_id = $1`, [owner]);
    try {
      expect(await rpc("is_org_admin", [owner])).toBe(false);
      const before = await recorded();
      expect(await firstOwner(owner)).toEqual({ status: "refused", reason: "closed" });
      expect(await recorded()).toEqual(before);
    } finally { await db.query(`insert into org_admins (user_id, created_by) values ($1, $1)`, [owner]); }
  });

  it("the decision is history: update, delete and truncate are refused, whatever the role", async () => {
    await expect(db.query(`update installation_decisions set method = 'first-owner'`)).rejects.toThrow(/ERR_FORBIDDEN|immutable|append-only/);
    await expect(db.query(`delete from installation_decisions`)).rejects.toThrow(/ERR_FORBIDDEN|immutable|append-only/);
    await expect(db.query(`truncate installation_decisions`)).rejects.toThrow(/ERR_FORBIDDEN|truncate/i);
    await expect(db.query(`insert into installation_decisions (method, actor_id, email, request_id) values ('first-owner', $1, 'x@first-owner.example.test', $2)`, [owner, randomUUID()]))
      .rejects.toThrow(/unique|duplicate/i);   // one first-owner decision per installation, whatever the caller
    await expect(db.query(`insert into installation_decisions (method, actor_id, email, request_id) values ('setup-secret', $1, 'x@first-owner.example.test', $2)`, [owner, randomUUID()]))
      .rejects.toThrow(/check/i);
  });

  it("the first owner creates the first project through the admin page's transition (create_project, S only)", async () => {
    const r = await rpc("create_project", ["First project", owner, owner, randomUUID()]);
    expect(r).toMatchObject({ status: "created", approver_id: owner });
  });
});

// REC-AUDIT-005 db-gates-1#11, integrity part (migration 0109): one current S row per person; a database that already holds two
// stops the migration with a plain error that counts people and names nobody.
describe("a person holds at most one current S row (0109 org_admins_current_uq)", () => {
  const SQL = readFileSync(join(__dirname, "..", "supabase", "migrations", "0109_state_audit_mediums.sql"), "utf8");
  const precheck = SQL.match(/do \$\$\ndeclare v_people integer;[\s\S]*?end \$\$;/)![0];
  const someone = async (email: string) => {
    const id = randomUUID();
    await db.query(`insert into users (id, email) values ($1, $2)`, [id, email]);
    await db.query(`update org_admins set effective_to = now() where effective_to is null`);   // one current S at a time (0110)
    await db.query(`insert into org_admins (user_id, created_by) values ($1, $1)`, [id]);
    return id;
  };
  it("a second current row for the same person is refused by the index", async () => {
    await withRollback(db, async () => {
      const id = await someone("twice.admin@first-owner.example.test");
      await expect(db.query(`insert into org_admins (user_id, created_by) values ($1, $1)`, [id])).rejects.toThrow(/org_admins_current_uq|duplicate key|unique/);
    });
  });
  // local only: the block is run after dropping the index inside a rolled-back transaction, which a shared remote database should not go through
  it.skipIf(REMOTE)("the migration's check refuses existing duplicates by count, without ids or emails", async () => {
    await withRollback(db, async () => {
      await db.exec(`drop index org_admins_current_uq; drop index org_admins_one_current`);   // the database before 0109 (and 0110); rolled back with the rest
      const id = await someone("dup.admin@first-owner.example.test");
      await db.query(`insert into org_admins (user_id, created_by) values ($1, $1)`, [id]);
      const err = await db.exec(precheck).then(() => null, (e: Error) => e);
      expect(err?.message).toMatch(/^0109 org_admins_current_uq: 1 person\(s\) hold more than one current organization admin row .*end the duplicates before this migration applies$/);
      expect(err?.message).not.toContain(id);
      expect(err?.message).not.toContain("dup.admin");
    });
  });
});

// T-OWNER01-01 (REQ-DIST-14, AC-64; plan section 6 row 64; migration 0110), function level: the current S hands the owner role to an
// admitted person who passes the first owner's identity checks (the same function, owner_identity_refusal); one act ends S's row,
// starts the next and records the decision; every refusal names its state and changes nothing; at most one current owner row.
describe("AC-64 handing over the organization owner role (hand_over_org_admin, 0110)", () => {
  const SQL = readFileSync(join(__dirname, "..", "supabase", "migrations", "0110_owner_handover.sql"), "utf8");
  const handOver = (to: string, actor: string, req: string = randomUUID()) => rpc("hand_over_org_admin", [to, actor, req]);
  const currentOwner = async () => (await db.query<{ user_id: string }>(`select user_id from org_admins where effective_to is null`)).rows.map((r) => r.user_id);
  const unique = (name: string) => `${name}.${randomUUID().slice(0, 8)}@first-owner.example.test`;
  /** An admitted person (the admission S records) with the sign-in options given. */
  const admitted = async (name: string, o: Parameters<typeof person>[1] = {}) => {
    const id = await person(unique(name), o);
    await db.query(`update users set admitted_at = now() where id = $1`, [id]);
    return id;
  };
  /** Every row a handover must leave alone or may write, read back whole. */
  const world = async () => {
    const all = async (sql: string) => (await db.query<Json>(sql)).rows;
    return {
      owners: await all(`select * from org_admins order by effective_from, id`),
      decisions: await all(`select * from installation_decisions order by decided_at, id`),
      logged: await all(`select request_id, operation, actor_id from request_log where operation = 'hand_over_org_admin' order by request_id`),
      users: await all(`select id, email, admitted_at, admitted_by from users order by id`),
      memberships: await all(`select * from memberships order by id`),
      approvers: await all(`select * from approver_assignments order by id`),
      reviewers: await all(`select * from evidence_reviewer_designations order by id`),
      god: await all(`select * from god_holders order by id`),
    };
  };

  it("first_owner and the handover ask the same identity checks: one function, called by both", () => {
    const snap = readFileSync(join(__dirname, "..", "supabase", "schema.snapshot.sql"), "utf8");
    const body = (fn: string) => snap.slice(snap.indexOf(`CREATE OR REPLACE FUNCTION public.${fn}(`), snap.indexOf("$function$;", snap.indexOf(`CREATE OR REPLACE FUNCTION public.${fn}(`)));
    expect(body("first_owner")).toContain("owner_identity_refusal(p_actor, v_email)");
    expect(body("move_org_admin")).toContain("owner_identity_refusal(p_to, v_email)");
    expect(body("first_owner")).not.toContain("auth.identities");   // no second copy of the checks
    expect(body("hand_over_org_admin")).toContain("move_org_admin(p_to, 'handover', p_actor, p_request_id)");
  });

  it("each refusal names its state and changes nothing: a non-S, oneself, not admitted, a password, another identity, unverified, another address, an AI or service identity", async () => {
    await withRollback(db, async () => {
      const [s] = await currentOwner();
      const other = await admitted("member");
      const heir = await admitted("heir");
      const cases: Array<[string, string, string]> = [
        ["oneself", s, "self"],
        ["not admitted", await person(unique("waiting")), "not-admitted"],
      ];
      const pw = await admitted("password"); await db.query(`update auth.users set encrypted_password = $2 where id = $1`, [pw, "$2a$10$" + "x".repeat(53)]);
      const linked = await admitted("linked");
      await db.query(`insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'email')`,
        [`e-${linked}`, linked, JSON.stringify({ email: "linked@first-owner.example.test", email_verified: true })]);
      const unconfirmed = await admitted("unconfirmed", { verified: false });
      const unverifiedGoogle = await admitted("unverified.google", { identity: false });
      await db.query(`insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'google')`,
        [`g-${unverifiedGoogle}`, unverifiedGoogle, JSON.stringify({ email: (await db.query<{ email: string }>(`select email from auth.users where id = $1`, [unverifiedGoogle])).rows[0].email, email_verified: false })]);
      const service = randomUUID(); ids.push(service);   // an AI or service principal: an admitted users row with no human sign-in
      await db.query(`insert into users (id, email, admitted_at) values ($1, $2, now())`, [service, unique("agent")]);
      cases.push(
        ["an account with a password", pw, "other-identity"],
        ["an account with a non-Google identity", linked, "other-identity"],
        ["an account whose email is unconfirmed", unconfirmed, "unverified"],
        ["a Google identity not verified", unverifiedGoogle, "unverified"],
        ["a Google identity for another address", await admitted("changed", { identityEmail: unique("elsewhere") }), "unverified"],
        ["a service identity (no auth account)", service, "not-a-person"],
        ["a service role account", await admitted("svc", { role: "service_role" }), "not-a-person"],
        ["an anonymous account", await admitted("anon", { anonymous: true }), "not-a-person"],
      );
      const before = await world();
      expect(await handOver(heir, other), "a non-S").toEqual({ status: "refused", reason: "not-owner" });
      for (const [what, to, reason] of cases) expect(await handOver(to, s), what).toEqual({ status: "refused", reason });
      expect(await world()).toEqual(before);
    });
  });

  it("S hands over to an admitted person: one current S, the former row ended at that time and otherwise unchanged, the decision, nothing else changed", async () => {
    await withRollback(db, async () => {
      const [s] = await currentOwner();
      const project = (await db.query<{ id: string }>(`select project_id as id from approver_assignments where user_id = $1 and effective_to is null limit 1`, [s])).rows[0].id;
      const heir = await admitted("heir");
      // roles that must stay: S holds the override right, the heir is a member and the evidence reviewer
      await rpc("grant_god", [s, s, randomUUID()]);
      await rpc("add_member", [project, heir, s, randomUUID()]);
      await rpc("designate_evidence_reviewer", [project, heir, s, randomUUID()]);
      const before = await world(); const formerRow = before.owners.find((r) => r.user_id === s && r.effective_to === null) as Json;
      const req = randomUUID();
      const r = await handOver(heir, s, req);
      expect(r).toMatchObject({ status: "moved", method: "handover", from_user_id: s, to_user_id: heir });
      const after = await world();
      expect(await currentOwner()).toEqual([heir]);
      const ended = after.owners.find((o) => o.id === formerRow.id) as Json;
      const at = (v: unknown) => new Date(String(v instanceof Date ? v.toISOString() : v)).toISOString();
      expect(at(ended.effective_to)).toBe(at(r.decided_at));
      expect({ ...ended, effective_to: null }).toEqual(formerRow);   // ended, never rewritten otherwise
      const started = after.owners.find((o) => o.user_id === heir) as Json;
      expect(started).toMatchObject({ created_by: s, effective_to: null }); expect(at(started.effective_from)).toBe(at(r.decided_at));
      expect(after.owners).toHaveLength(before.owners.length + 1);
      const heirEmail = (await db.query<{ email: string }>(`select lower(email) as email from auth.users where id = $1`, [heir])).rows[0].email;
      expect(after.decisions).toHaveLength(before.decisions.length + 1);
      expect(after.decisions.at(-1)).toMatchObject({ id: r.decision_id, method: "handover", actor_id: s, email: heirEmail, request_id: req });
      for (const k of ["users", "memberships", "approvers", "reviewers", "god"] as const) expect(after[k], k).toEqual(before[k]);
      // the former owner: refused the owner's acts, still admitted; a retry of the request replays the answer and records nothing
      await db.exec("savepoint former");
      await expect(rpc("admit_user", [randomUUID(), unique("new"), s, randomUUID()])).rejects.toThrow(/ERR_FORBIDDEN/);
      await db.exec("rollback to savepoint former");
      await expect(rpc("grant_god", [heir, s, randomUUID()])).rejects.toThrow(/ERR_FORBIDDEN/);
      await db.exec("rollback to savepoint former");
      expect(await handOver(heir, s)).toEqual({ status: "refused", reason: "not-owner" });
      expect(await rpc("is_admitted", [s])).toBe(true);
      expect(await handOver(heir, s, req)).toEqual(r);
      expect(await world()).toEqual(after);
    });
  });

  it("two handovers by the same S at once: one succeeds, the other is refused (the owner lock is taken before the actor is read)", async () => {
    const body = SQL.slice(SQL.indexOf("create or replace function hand_over_org_admin("));
    const lock = body.indexOf("lock table installation_settings in exclusive mode;");
    expect(body.indexOf("perform maintenance_guard();")).toBeLessThan(lock);
    for (const read of ["replay(p_request_id", "is_org_admin(p_actor)", "is_admitted(p_to)", "move_org_admin("]) expect(body.indexOf(read), read).toBeGreaterThan(lock);
    // PGlite runs one connection, so the calls queue rather than interleave; the real-database race below proves the wait itself
    await withRollback(db, async () => {
      const [s] = await currentOwner();
      const a = await admitted("first.heir"); const b = await admitted("second.heir");
      const rs = await Promise.all([handOver(a, s), handOver(b, s)]);
      expect(rs.map((r) => r.status).sort()).toEqual(["moved", "refused"]);
      expect(rs.find((r) => r.status === "refused")).toEqual({ status: "refused", reason: "not-owner" });
      expect(await count(`org_admins where effective_to is null`)).toBe(1);
      expect(await count(`installation_decisions where method = 'handover'`)).toBe(1);
    });
  });

  it("a second current S row is refused by the index over all current rows", async () => {
    await withRollback(db, async () => {
      const other = await admitted("second.owner");
      await expect(db.query(`insert into org_admins (user_id, created_by) values ($1, $1)`, [other])).rejects.toThrow(/org_admins_one_current/);
    });
  });

  // local only: the block is run after dropping the index inside a rolled-back transaction, as the 0109 block's test does
  it.skipIf(REMOTE)("the migration's check stops on more than one current S row, by count, without ids or emails", async () => {
    const precheck = SQL.match(/do \$\$\ndeclare v_rows integer;[\s\S]*?end \$\$;/)![0];
    await withRollback(db, async () => {
      await db.exec(`drop index org_admins_one_current`);   // the database before 0110; rolled back with the rest
      expect(await db.exec(precheck).then(() => "passed")).toBe("passed");   // one current row passes
      const other = await admitted("extra.owner");
      await db.query(`insert into org_admins (user_id, created_by) values ($1, $1)`, [other]);
      const err = await db.exec(precheck).then(() => null, (e: Error) => e);
      expect(err?.message).toMatch(/^0110 org_admins_one_current: 2 current organization admin rows .*end all but one before this migration applies$/);
      expect(err?.message).not.toContain(other);
      expect(err?.message).not.toContain("extra.owner");
    });
  });

  it.skipIf(!REMOTE)("on real Postgres the second handover waits for the first's open transaction, then is refused as no longer S", async () => {
    const [s] = await currentOwner();
    const a = await admitted("race.first"); const b = await admitted("race.second");
    await withSessions(db, 2, async ([sa, sb]) => {
      await sa.query("begin");
      const ra = (await sa.query<{ r: Json }>(call("hand_over_org_admin", [a, s, randomUUID()]), [a, s, randomUUID()])).rows[0].r;
      expect(ra.status).toBe("moved");
      let done = false;
      const pb = sb.query<{ r: Json }>(call("hand_over_org_admin", [b, s, randomUUID()]), [b, s, randomUUID()]).finally(() => { done = true; });
      for (let t = 0; ; t += 50) {
        if (done) throw new Error("hand_over_org_admin did not wait for the other handover: no lock orders them");
        if ((await db.query<{ w: boolean }>(`select $1::int = any(pg_blocking_pids($2::int)) as w`, [sa.pid, sb.pid])).rows[0].w) break;
        if (t > 10_000) throw new Error("the second handover never blocked on the first");
        await new Promise((r) => setTimeout(r, 50));
      }
      await sa.query("commit");
      expect((await pb).rows[0].r).toEqual({ status: "refused", reason: "not-owner" });
    });
    expect(await currentOwner()).toEqual([a]);
  });
});

describe("bootstrap-s.sql stays out of the release (ADR-009 Decision 4)", () => {
  it("no migration runs or names the one-off script, and the first-owner migration carries no CyberSkill value", () => {
    const dir = join(__dirname, "..", "supabase", "migrations");
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql"))) expect(readFileSync(join(dir, f), "utf8"), f).not.toMatch(/bootstrap-s/);
    expect(readFileSync(join(dir, "0094_first_owner.sql"), "utf8")).not.toMatch(/cyberskill/i);
  });
});

describe("AC-DIST-08 two concurrent first sign-ins on real Postgres (two connections; PGlite is one)", () => {
  /** A new installation (the remote reset) with a configured email no other account in this run carries, and its person. */
  async function newInstallation() {
    await db?.close?.(); db = await open(); await freshInstallation();   // the reset: no S, no decision, no settings row
    const email = `race.owner.${randomUUID().slice(0, 8)}@first-owner.example.test`;
    await setEmail(email);
    return person(email);
  }

  it.skipIf(!REMOTE)("B's first sign-in waits for A's open transaction, then sees A's S and is refused", async () => {
    const a = await newInstallation();
    // B signs in with another email (Supabase Auth keeps one account per email); the lock is taken and "closed" is checked
    // before the email, so B still waits for A and is refused as closed
    const b = await person(`second.person.${randomUUID().slice(0, 8)}@first-owner.example.test`);
    await withSessions(db, 2, async ([sa, sb]) => {
      await sa.query("begin");
      const ra = (await sa.query<{ r: Json }>(call("first_owner", [a, randomUUID()]), [a, randomUUID()])).rows[0].r;
      expect(ra.status).toBe("admitted");
      let done = false;
      const pb = sb.query<{ r: Json }>(call("first_owner", [b, randomUUID()]), [b, randomUUID()]).finally(() => { done = true; });
      for (let t = 0; ; t += 50) {
        if (done) throw new Error("first_owner did not wait for the other first sign-in: no lock orders them");
        if ((await db.query<{ w: boolean }>(`select $1::int = any(pg_blocking_pids($2::int)) as w`, [sa.pid, sb.pid])).rows[0].w) break;
        if (t > 10_000) throw new Error("B never blocked on A");
        await new Promise((r) => setTimeout(r, 50));
      }
      await sa.query("commit");
      expect((await pb).rows[0].r).toEqual({ status: "refused", reason: "closed" });
    });
    expect(await count(`org_admins where effective_to is null`)).toBe(1);
    expect(await count(`installation_decisions`)).toBe(1);
  });

  it.skipIf(!REMOTE)("the configured person's two callbacks race on two connections: exactly one S, one decision (5 rounds)", async () => {
    for (let round = 0; round < 5; round++) {
      const a = await newInstallation();
      await withSessions(db, 2, async (sessions) => {
        const rs = await Promise.all(sessions.map(async (s) =>
          (await s.query<{ r: Json }>(call("first_owner", [a, randomUUID()]), [a, randomUUID()])).rows[0].r));
        expect(rs.filter((r) => r.status === "admitted"), `round ${round}`).toHaveLength(1);
        expect(rs.filter((r) => r.status === "refused"), `round ${round}`).toEqual([{ status: "refused", reason: "closed" }]);
      });
      expect(await count(`org_admins where effective_to is null`)).toBe(1);
      expect(await count(`installation_decisions`)).toBe(1);
      expect(await count(`users where admitted_at is not null`)).toBe(1);
    }
  });
});
