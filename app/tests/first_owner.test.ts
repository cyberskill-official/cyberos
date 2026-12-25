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
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { withSessionCode } from "./_session_code";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { AUTH_STAND_IN, asRole, authStandIn, open, openLocal, seed, U, withRollback, withSessions, type Db } from "./db";
import { PRIVILEGE_CATALOG, NO_CLIENT_ACCESS } from "../supabase/privilege-catalog";
import { OWNER_RECOVERY_DAYS } from "@/domain/membership";
import { GOD_CODES, GOD_NEVER_SET_ASIDE, godRuleCodes } from "@/domain/god";

const REMOTE = !!process.env.STAGING_DATABASE_URL;
/** A function answer or a row read back: plain JSON values (timestamps from PGlite may come back as Date). */
type Json = Record<string, string | number | boolean | null | Date>;
let db: Db;
const call = (fn: string, args: unknown[]) => `select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`;
const rpc = async (fn: string, args: unknown[]) => (await db.query<{ r: Json }>(call(fn, args), args)).rows[0].r;
const firstOwner = (actor: string, req: string = randomUUID()) => rpc("first_owner", [actor, req]);
const setEmail = (email: string | null) => rpc("set_first_owner_email", [email]);
const count = async (sql: string, params: unknown[] = []) => (await db.query<{ n: number }>(`select count(*)::int as n from ${sql}`, params)).rows[0].n;
// who is S is never set aside (DEC-370 B1, B3; T-GOD02-04a review round 1, H3): a handover or an owner-recovery cancel by anyone but S
// is raised as god:not_owner, its "also" sentence after the code; the savepoint keeps the test's transaction usable after the raise
const HANDOVER_NOT_OWNER = /^ERR_FORBIDDEN: \[god:not_owner\] Only the organization owner hands over the organization owner's role\.$/;
const CANCEL_NOT_OWNER = /^ERR_FORBIDDEN: \[god:recovery_cancel_not_owner\] Only the organization owner who did not get the role by a GOD act cancels a pending owner recovery, also not by a GOD act\.$/;   // T-GOD03-01: the cancel's own code (DEC-429)
async function raised(fn: () => Promise<unknown>): Promise<string> {
  await db.exec("savepoint raised");
  try { await fn(); } catch (e) { await db.exec("rollback to savepoint raised"); return (e as Error).message; }
  await db.exec("release savepoint raised");
  throw new Error("expected a refusal");
}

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

/** Remote mode: auth accounts a run cut short left behind (its afterAll never ran). Only these tests, tests/api/owner_handover.test.ts
 *  and tests/ui/owner_handover.test.ts make auth accounts on the subdomains of the synthetic domains (LSN-029): every address in
 *  tests/first_owner.test.ts and tests/api/first_owner.test.ts is on them, the two owner_handover files add a random part to theirs
 *  and delete them by id, and only addresses on these subdomains are deleted, so a fixed address never collides with a leftover on
 *  the next run. Remotely tests/modules_core_only.test.ts makes auth accounts too, on its own domain (core-only.example.test), and
 *  sweeps and deletes those itself. */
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
  await authStandIn(db);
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
        .toEqual({ status: "refused", reason: "core:owner_email_not_configured" });
    });
  });

  it("the setter stores the email trimmed and lower-cased, refuses a malformed one by name, and reports an unchanged value", async () => {
    for (const bad of [null, "", "   ", "no-at-sign", "two@@first-owner.example.test", "a@b", "a b@first-owner.example.test", `${"x".repeat(320)}@first-owner.example.test`])
      await expect(setEmail(bad)).rejects.toThrow(/ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: first owner email/);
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
      expect(await firstOwner(await person("someone.else@first-owner.example.test"))).toEqual({ status: "refused", reason: "god:not_owner", cause: "other-email" });
      expect(await firstOwner(await person(await ownerEmail("owner@first-owner.example.test"), { verified: false }))).toEqual({ status: "refused", reason: "god:not_owner", cause: "unverified" });
      // an AI or service identity: a principal with no human sign-in (no auth user), an anonymous auth user, a non-user auth role
      expect(await firstOwner(await person("owner@first-owner.example.test", { authRow: false, usersRow: false }))).toEqual({ status: "refused", reason: "god:not_owner", cause: "not-a-person" });
      const svc = randomUUID(); ids.push(svc);
      await db.query(`insert into users (id, email) values ($1, 'agent@first-owner.example.test')`, [svc]);   // a users row with no auth identity
      expect(await firstOwner(svc)).toEqual({ status: "refused", reason: "god:not_owner", cause: "not-a-person" });
      expect(await firstOwner(await person(await ownerEmail("OWNER@first-owner.example.test"), { anonymous: true, usersRow: false }))).toEqual({ status: "refused", reason: "god:not_owner", cause: "not-a-person" });
      expect(await firstOwner(await person(await ownerEmail("Owner@first-owner.Example.test"), { role: "service_role", usersRow: false }))).toEqual({ status: "refused", reason: "god:not_owner", cause: "not-a-person" });
      expect(await firstOwner(await person(await ownerEmail("owner@first-owner.EXAMPLE.test"), { usersRow: false }))).toEqual({ status: "refused", reason: "core:user_row_missing" });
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

// T-OWNER01-02 (AC-65; migration 0111): this block runs while the installation has never had an S (the first owner is admitted below)
describe("AC-65 an owner recovery is refused where no S has ever existed", () => {
  it("never-owned, and nothing is recorded: the first-owner step applies there", async () => {
    expect(await count(`org_admins`)).toBe(0);
    const before = { ...(await recorded()), settings: (await db.query(`select * from installation_settings`)).rows };
    expect(await rpc("start_owner_recovery", ["new.owner@first-owner.example.test", "Operator", "The owner left", randomUUID()]))
      .toEqual({ status: "refused", reason: "core:never_owned" });
    expect({ ...(await recorded()), settings: (await db.query(`select * from installation_settings`)).rows }).toEqual(before);
  });
});

describe("existing installations (CyberSkill's main and pilot already have an S)", () => {
  it("an installation with a current S is closed, configured or not, and records nothing", async () => {
    await withRollback(db, async () => {
      await seed(db);   // Stephen is S, as on main and pilot since the SQL-editor bootstrap
      const p = await person("first.owner@first-owner.example.test");
      const before = await recorded();
      expect(await firstOwner(p)).toEqual({ status: "refused", reason: "god:not_owner", cause: "closed" });
      await db.exec("savepoint refused");   // the refusal aborts the transaction up to here
      await expect(setEmail("first.owner@first-owner.example.test")).rejects.toThrow(/ERR_FORBIDDEN: \[god:not_owner\] The first-owner step is closed once an organization owner exists or has existed\./);
      await db.exec("rollback to savepoint refused");
      expect(await firstOwner(p)).toEqual({ status: "refused", reason: "god:not_owner", cause: "closed" });
      expect(await recorded()).toEqual(before);
    });
  });
  it("an installation with an S and no first-owner decision has had an S: its owner recovery starts (T-GOD03-02)", async () => {
    await withRollback(db, async () => {
      await seed(db);   // the bootstrap wrote the org_admins row and no decision
      expect(await count(`installation_decisions where method = 'first-owner'`)).toBe(0);
      expect(await rpc("start_owner_recovery", ["new.owner@first-owner.example.test", "Operator", "The owner left", randomUUID()]))
        .toMatchObject({ status: "started" });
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
      expect(rs.filter((r) => r.status === "refused").map((r) => [r.reason, r.cause])).toEqual([["god:not_owner", "closed"], ["god:not_owner", "closed"]]);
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
      expect(await rpc("first_owner", [a, randomUUID(), null])).toEqual({ status: "refused", reason: "core:owner_email_not_configured" });
      expect(await rpc("first_owner", [a, randomUUID(), " Owner@first-owner.Example.test "])).toMatchObject({ status: "admitted", user_id: a });
    });
    await withRollback(db, async () => {
      await setEmail("owner@first-owner.example.test");
      const before = await recorded();
      const a = await person("OWNeR@first-owner.example.test");
      expect(await rpc("first_owner", [a, randomUUID(), "someone.else@first-owner.example.test"])).toEqual({ status: "refused", reason: "core:owner_email_misconfigured" });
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
      expect(await firstOwner(linked)).toEqual({ status: "refused", reason: "god:not_owner", cause: "other-identity" });
      expect(await recorded()).toEqual(before);
    });
  });

  it("an account that carries a password, with no email identity (made through the admin API), is refused (2026-11 review, 0097)", async () => {
    await withRollback(db, async () => {
      await setEmail("pw-owner@first-owner.example.test");
      const before = await recorded();
      const withPassword = await person("pw-owner@first-owner.example.test");
      await db.query(`update auth.users set encrypted_password = $2 where id = $1`, [withPassword, "$2a$10$" + "x".repeat(53)]);
      expect(await firstOwner(withPassword)).toEqual({ status: "refused", reason: "god:not_owner", cause: "other-identity" });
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
      expect(await firstOwner(await person("OWner@first-owner.Example.test"))).toEqual({ status: "refused", reason: "god:not_owner", cause: "closed" });
      expect(await recorded()).toEqual(before);
      // pr364-review-lows round 3 nit 4: the setter is closed by the ended S as well, so a later "simplification" of either check
      // back to a current S fails here (the review named ERR_CONFLICT; since 0151 the refusal is god:not_owner)
      expect(await raised(() => setEmail("another@first-owner.example.test"))).toMatch(/^ERR_FORBIDDEN: \[god:not_owner\] The first-owner step is closed once an organization owner exists or has existed/);   // the savepoint keeps the transaction usable
      expect(await recorded()).toEqual(before);
    });
  });

  it("medium 2: an account whose email was changed to the configured one, without a Google identity verified for it, is refused", async () => {
    await withRollback(db, async () => {
      await setEmail("owner@first-owner.example.test");
      const before = await recorded();
      const changed = await person("OWnER@first-owner.example.test", { identityEmail: "someone.else@first-owner.example.test" });   // updateUser({ email })
      expect(await firstOwner(changed)).toEqual({ status: "refused", reason: "god:not_owner", cause: "unverified" });
      const noIdentity = await person(await ownerEmail("OwNER@first-owner.example.test"), { identity: false });
      expect(await firstOwner(noIdentity)).toEqual({ status: "refused", reason: "god:not_owner", cause: "unverified" });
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
    expect(await firstOwner(owner)).toEqual({ status: "refused", reason: "god:not_owner", cause: "closed" });
    // a second account with the configured email exists only on PGlite: hosted Supabase Auth keeps one account per email
    if (!REMOTE) expect(await firstOwner(await person("OWNER@first-owner.example.test"))).toEqual({ status: "refused", reason: "god:not_owner", cause: "closed" });
    expect(await recorded()).toEqual(before);
  });

  it("the configured email cannot be changed once the step has closed", async () => {
    await expect(setEmail("someone.new@first-owner.example.test")).rejects.toThrow(/ERR_FORBIDDEN: \[god:not_owner\] The first-owner step is closed once an organization owner exists or has existed\./);
    expect(await setEmail("owner@first-owner.example.test")).toEqual({ status: "unchanged", first_owner_email: "owner@first-owner.example.test" });
  });

  it("the step never runs again, even with no current S left", async () => {
    await db.query(`update org_admins set effective_to = now() where user_id = $1`, [owner]);
    try {
      expect(await rpc("is_org_admin", [owner])).toBe(false);
      const before = await recorded();
      expect(await firstOwner(owner)).toEqual({ status: "refused", reason: "god:not_owner", cause: "closed" });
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
  // local only, as the next test: 0110's org_admins_one_current (one current row in all) refuses the same insert, so it is dropped
  // inside the rolled-back transaction and the refusal must name this index: without org_admins_current_uq the insert succeeds
  it.skipIf(REMOTE)("a second current row for the same person is refused by the index", async () => {
    await withRollback(db, async () => {
      await db.exec(`drop index org_admins_one_current`);   // rolled back with the rest
      const id = await someone("twice.admin@first-owner.example.test");
      await expect(db.query(`insert into org_admins (user_id, created_by) values ($1, $1)`, [id])).rejects.toThrow(/org_admins_current_uq/);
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
      expect(await raised(() => handOver(heir, other)), "a non-S").toMatch(HANDOVER_NOT_OWNER);
      for (const [what, to, cause] of cases) expect(await handOver(to, s), what).toEqual({ status: "refused", reason: "god:not_owner", cause });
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
      expect(await raised(() => handOver(heir, s))).toMatch(HANDOVER_NOT_OWNER);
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
      // the second is raised (god:not_owner, H3), which aborts the transaction it runs in: it runs after the first under a savepoint
      expect((await handOver(a, s)).status).toBe("moved");
      expect(await raised(() => handOver(b, s))).toMatch(HANDOVER_NOT_OWNER);
      expect(await count(`org_admins where effective_to is null`)).toBe(1);
      expect(await count(`installation_decisions where method = 'handover'`)).toBe(1);
    });
  });

  it("the one move refuses the current owner as the new owner (already-owner) and changes nothing", async () => {
    // hand_over_org_admin refuses oneself first (self) and there is one current owner, so this answer is move_org_admin's own
    await withRollback(db, async () => {
      const [s] = await currentOwner();
      const before = await world();
      expect(await rpc("move_org_admin", [s, "handover", s, randomUUID()])).toEqual({ status: "refused", reason: "god:not_owner", cause: "already-owner" });
      expect(await world()).toEqual(before);
    });
  });

  // 0171 (open item move-org-admin-grant, PRG-3072 L4; batch 13 S1 A, DEC-470): move_org_admin checks no actor. Thus only
  // the migration role calls it. The two callers are SECURITY DEFINER, so they call it as definer. This test runs the
  // handover as service_role. tests/api/first_owner.test.ts runs the recovered sign-in (recover_owner) as service_role.
  it("no client or server role can call the one move; the service role's handover still moves the role (0171)", async () => {
    const sig = "move_org_admin(uuid,text,uuid,uuid)";
    for (const role of ["anon", "authenticated", "service_role"])
      expect((await db.query<{ ok: boolean }>(`select has_function_privilege($1, $2, 'EXECUTE') ok`, [role, sig])).rows[0].ok, role).toBe(false);
    const grantees = (await db.query<{ g: string }>(`select case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end g
      from pg_proc p cross join lateral aclexplode(coalesce(p.proacl, acldefault('f'::"char", p.proowner))) a
      where p.oid = $1::regprocedure and a.privilege_type = 'EXECUTE' and a.grantee <> p.proowner order by 1`, [sig])).rows.map((r) => r.g);
    expect(grantees).toEqual([]);
    await withRollback(db, async () => {
      // the S of the earlier blocks, or, when this test runs alone, an admitted person made S inside this rollback
      let [s] = await currentOwner();
      if (!s) { s = await admitted("service.owner"); await db.query(`insert into org_admins (user_id, created_by) values ($1, $1)`, [s]); }
      const heir = await admitted("service.heir");
      await asRole(db, "service_role", async () => {
        expect(await raised(() => rpc("move_org_admin", [heir, "handover", s, randomUUID()]))).toMatch(/permission denied for function move_org_admin/);
        expect((await handOver(heir, s)).status).toBe("moved");
      });
      expect(await currentOwner()).toEqual([heir]);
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
      pb.catch(() => undefined);   // raised after the commit (god:not_owner, H3): handled here, asserted below
      for (let t = 0; ; t += 50) {
        if (done) throw new Error("hand_over_org_admin did not wait for the other handover: no lock orders them");
        if ((await db.query<{ w: boolean }>(`select $1::int = any(pg_blocking_pids($2::int)) as w`, [sa.pid, sb.pid])).rows[0].w) break;
        if (t > 10_000) throw new Error("the second handover never blocked on the first");
        await new Promise((r) => setTimeout(r, 50));
      }
      await sa.query("commit");
      await expect(pb).rejects.toThrow(HANDOVER_NOT_OWNER);
    });
    expect(await currentOwner()).toEqual([a]);
  });
});

// T-OWNER01-02 (REQ-DIST-15, AC-65; plan section 6 row 65; migration 0111), function level: the operator's command records a pending
// owner recovery and its decision and changes no role; the named person's verified Google-only sign-in (recover_owner, called by the
// sign-in callback) moves the role through move_org_admin, admitting them if needed; every other sign-in gets one answer and changes
// nothing; a second command replaces it, the current S cancels it, a handover ends it, seven days lapse it. Time is controlled by
// writing the stored start time back inside the test's transaction, never by waiting.
describe("AC-65 owner recovery (start_owner_recovery, recover_owner, cancel_owner_recovery; 0111)", () => {
  const SQL = readFileSync(join(__dirname, "..", "supabase", "migrations", "0111_owner_recovery.sql"), "utf8");
  const unique = (name: string) => `${name}.${randomUUID().slice(0, 8)}@first-owner.example.test`;
  const start = (email: string, operator = "Pat Operator", reason = "The owner left; their account is closed", req: string = randomUUID()) =>
    rpc("start_owner_recovery", [email, operator, reason, req]);
  const recover = (actor: string, req: string = randomUUID()) => rpc("recover_owner", [actor, req]);
  /** A cancel of the pending owner recovery named by its decision id (any id when nothing is pending). */
  const cancel = (actor: string, decisionId: unknown = randomUUID(), req: string = randomUUID()) => rpc("cancel_owner_recovery", [actor, decisionId, req]);
  const handOver = (to: string, actor: string) => rpc("hand_over_org_admin", [to, actor, randomUUID()]);
  const currentOwner = async () => (await db.query<{ user_id: string }>(`select user_id from org_admins where effective_to is null`)).rows.map((r) => r.user_id);
  const emailOf = async (id: string) => (await db.query<{ email: string }>(`select lower(email) as email from auth.users where id = $1`, [id])).rows[0].email;
  const at = (v: unknown) => new Date(String(v instanceof Date ? v.toISOString() : v)).toISOString();
  /** A person who signed in (auth account, Google identity, users row), not admitted unless said. */
  const signedIn = async (name: string, o: Parameters<typeof person>[1] & { admitted?: boolean } = {}) => {
    const id = await person(unique(name), o);
    if (o.admitted) await db.query(`update users set admitted_at = now(), admitted_by = id where id = $1`, [id]);
    return id;
  };
  const pending = async () => (await db.query<Json>(`select owner_recovery_email as email, owner_recovery_started_at as started_at,
    owner_recovery_decision_id as decision_id from installation_settings where id = 1`)).rows[0] ?? null;
  /** The decisions recorded between two reads of the world (one transaction gives them one time, so not by position). */
  const added = (before: { decisions: Json[] }, after: { decisions: Json[] }) => after.decisions.filter((d) => !before.decisions.some((b) => b.id === d.id));
  /** Every row an owner recovery may write or must leave alone. */
  const world = async () => {
    const all = async (sql: string) => (await db.query<Json>(sql)).rows;
    return {
      owners: await all(`select * from org_admins order by effective_from, id`),
      decisions: await all(`select * from installation_decisions order by decided_at, id`),
      settings: await all(`select * from installation_settings`),
      users: await all(`select id, email, admitted_at, admitted_by from users order by id`),
      memberships: await all(`select * from memberships order by id`),
      god: await all(`select * from god_holders order by id`),
      logged: await all(`select request_id, operation from request_log where operation in ('recover_owner', 'cancel_owner_recovery') order by request_id`),
    };
  };

  it("one derived state, one move: the functions read owner_recovery_pending under the owner lock, and the role moves only through move_org_admin", () => {
    for (const fn of ["start_owner_recovery", "cancel_owner_recovery", "recover_owner"]) {
      const body = SQL.slice(SQL.indexOf(`create or replace function ${fn}(`), SQL.indexOf("end $$;", SQL.indexOf(`create or replace function ${fn}(`)));
      const lock = body.indexOf("lock table installation_settings in exclusive mode;");
      expect(body.indexOf("perform maintenance_guard();"), fn).toBeLessThan(lock);
      for (const read of ["owner_recovery_pending()", "from org_admins", "is_org_admin(p_actor)", "replay(p_request_id"]) if (body.includes(read)) expect(body.indexOf(read), `${fn} ${read}`).toBeGreaterThan(lock);
      expect(body, fn).not.toMatch(/insert into org_admins|update org_admins/);
    }
    const recoverBody = SQL.slice(SQL.indexOf("create or replace function recover_owner("));
    expect(recoverBody).toContain("move_org_admin(p_actor, 'owner-recovery-sign-in', p_actor, p_request_id)");
    expect(recoverBody).toContain("owner_identity_refusal(p_actor, v_email)");   // the first owner's identity checks, the one function
    expect(SQL).toContain("now() < owner_recovery_started_at + interval '7 days'");
  });

  it("the command records a pending owner recovery and a decision with time, method, operator, reason and email, and changes no role", async () => {
    await withRollback(db, async () => {
      const [s] = await currentOwner();
      const heir = await signedIn("heir");
      const before = await world();
      const req = randomUUID();
      const email = await emailOf(heir);
      const r = await start(`  ${email.toUpperCase()} `, "  Pat Operator ", " The owner left; their account is closed ", req);
      expect(r).toMatchObject({ status: "started", method: "owner-recovery-started", replaced: false });
      expect(new Date(String(r.expires_at)).getTime() - new Date(String(r.started_at)).getTime()).toBe(OWNER_RECOVERY_DAYS * 86_400_000);
      const after = await world();
      expect(added(before, after)).toEqual([expect.objectContaining({ id: r.decision_id, method: "owner-recovery-started",
        actor_id: null, operator: "Pat Operator", reason: "The owner left; their account is closed", email, request_id: req })]);
      expect(at(added(before, after)[0].decided_at)).toBe(at(r.started_at));
      expect(await pending()).toMatchObject({ email, decision_id: r.decision_id });
      expect(at((await pending())!.started_at)).toBe(at(r.started_at));
      for (const k of ["owners", "users", "memberships", "god", "logged"] as const) expect(after[k], k).toEqual(before[k]);
      expect(await currentOwner()).toEqual([s]);
      // the administration screen's read (S only) shows it with its expiry; the diagnostics read shows time and method, never the email
      expect(await rpc("owner_recovery_view", [s])).toEqual({ pending: true, decision_id: r.decision_id, email, started_at: r.started_at, expires_at: r.expires_at,
        operator: "Pat Operator", reason: "The owner left; their account is closed" });
      await db.exec("savepoint view");
      await expect(rpc("owner_recovery_view", [heir])).rejects.toThrow(/ERR_FORBIDDEN/);
      await db.exec("rollback to savepoint view");
      const status = await rpc("owner_recovery_status", []);
      expect(status).toEqual({ pending: true, method: "owner-recovery-started", started_at: r.started_at, expires_at: r.expires_at });
      expect(JSON.stringify(status)).not.toContain("first-owner.example.test");
    });
  });

  it("refused, recording nothing: a malformed email, no operator, no reason, the current owner's own email", async () => {
    await withRollback(db, async () => {
      const [s] = await currentOwner();
      const ownerEmail = (await db.query<{ email: string }>(`select email from users where id = $1`, [s])).rows[0].email;
      const before = await world();
      for (const bad of ["", "   ", "no-at-sign", "two@@first-owner.example.test", "a@b", "a b@first-owner.example.test", `${"x".repeat(320)}@first-owner.example.test`])
        expect(await start(bad), bad).toEqual({ status: "refused", reason: "core:input_shape", cause: "malformed-email" });
      for (const op of ["", "   ", "x".repeat(201)]) expect(await start(unique("x"), op)).toEqual({ status: "refused", reason: "core:input_shape", cause: "malformed-operator" });
      for (const why of ["", "  ", "x".repeat(1001)]) expect(await start(unique("x"), "Op", why)).toEqual({ status: "refused", reason: "core:input_shape", cause: "malformed-reason" });
      expect(await start(` ${ownerEmail.toUpperCase()} `)).toEqual({ status: "refused", reason: "god:not_owner", cause: "current-owner" });
      expect(await world()).toEqual(before);
    });
  });

  it("started for the current owner's present address when their auth account's email has changed since the users row was written: current-owner only while S's users email is the sign-in address (revision v0.29)", async () => {
    // T-GOD03-02: current-owner refuses only while the owner is admitted and their users email is their sign-in address; else the
    // recovery may name S, and the recovered sign-in admits S again and sets S's users email to the verified address
    await withRollback(db, async () => {
      const [s] = await currentOwner();
      const present = unique("renamed.owner");   // the address the recovered sign-in would match: the auth account's
      expect((await db.query(`update auth.users set email = $2 where id = $1 returning id`, [s, present])).rows).toHaveLength(1);
      expect((await db.query<{ email: string }>(`select email from users where id = $1`, [s])).rows[0].email).not.toBe(present);
      const before = await world();
      expect(await start(` ${present.toUpperCase()} `)).toMatchObject({ status: "started", method: "owner-recovery-started" });
      expect(await pending()).toMatchObject({ email: present.toLowerCase() });
      expect((await world()).owners).toEqual(before.owners);
    });
  });

  for (const admittedBefore of [false, true]) {
    it(`the named person's verified Google-only sign-in (${admittedBefore ? "already admitted" : "not yet admitted"}) makes them the only S in one act with a decision; a second sign-in changes nothing; every other GOD holding ended, memberships unchanged`, async () => {
      await withRollback(db, async () => {
        const [s] = await currentOwner();
        await rpc("grant_god", [s, s, randomUUID()]);   // S holds the override right: the sign-in ends it (revision v0.29; T-GOD03-02)
        const heir = await signedIn("heir", { admitted: admittedBefore });
        const email = await emailOf(heir);
        await start(email);
        const before = await world(); const formerRow = before.owners.find((o) => o.user_id === s && o.effective_to === null)!;
        const req = randomUUID();
        const r = await recover(heir, req);
        expect(r).toMatchObject({ status: "moved", method: "owner-recovery-sign-in", from_user_id: s, to_user_id: heir });
        const after = await world();
        expect(await currentOwner()).toEqual([heir]);
        const ended = after.owners.find((o) => o.id === formerRow.id)!;
        expect(at(ended.effective_to)).toBe(at(r.decided_at));
        expect({ ...ended, effective_to: null }).toEqual(formerRow);
        expect(after.owners.find((o) => o.user_id === heir)).toMatchObject({ created_by: heir, effective_to: null });
        expect(after.owners).toHaveLength(before.owners.length + 1);
        expect(added(before, after)).toEqual([expect.objectContaining({ id: r.decision_id, method: "owner-recovery-sign-in",
          actor_id: heir, operator: null, reason: null, email, request_id: req })]);
        expect(await pending()).toMatchObject({ email: null, started_at: null, decision_id: null });   // used: it ends
        const heirRow = (u: Json[]) => u.find((x) => x.id === heir)!;
        if (admittedBefore) expect(heirRow(after.users)).toEqual(heirRow(before.users));
        else { expect(heirRow(after.users).admitted_at).toBeTruthy(); expect(heirRow(after.users).admitted_by).toBe(heir); }
        expect(after.users.filter((u) => u.id !== heir)).toEqual(before.users.filter((u) => u.id !== heir));
        expect(after.memberships).toEqual(before.memberships);
        // every GOD holding but the new S's ends at the sign-in, revoked by the new S (each with its revocation entry: god_grants.test.ts)
        const wasCurrent = new Set(before.god.filter((g) => g.effective_to === null).map((g) => g.id));
        expect(after.god.map((g) => (wasCurrent.has(g.id) ? { ...g, effective_to: null, revoked_by: null } : g))).toEqual(before.god);
        expect(after.god.filter((g) => g.effective_to === null)).toEqual([]);
        expect(after.god.find((g) => g.user_id === s)).toMatchObject({ revoked_by: heir });
        // a second sign-in by them, the former owner's, a retry of the same request: nothing more; the first-owner step stays refused
        expect(await recover(heir)).toEqual({ status: "nothing" });
        expect(await recover(s)).toEqual({ status: "nothing" });
        expect(await recover(heir, req)).toEqual(r);
        expect(await firstOwner(heir)).toEqual({ status: "refused", reason: "god:not_owner", cause: "closed" });
        expect(await rpc("is_admitted", [s])).toBe(true);
        const { logged: _l, decisions: _d, ...rest } = await world(); const { logged: _l2, decisions: _d2, ...restAfter } = after;
        expect(rest).toEqual(restAfter);
        expect((await world()).decisions).toEqual(after.decisions);
      });
    });
  }

  it("another email, an unverified one, a password, a non-Google identity, an AI or service identity: the same answer, nothing changed", async () => {
    await withRollback(db, async () => {
      const [s] = await currentOwner();
      const cases: Array<[string, () => Promise<{ named: string; signer: string }>]> = [
        ["another email", async () => ({ named: unique("named"), signer: await signedIn("someone") })],
        ["an unverified email", async () => { const p = await signedIn("unverified", { verified: false }); return { named: await emailOf(p), signer: p }; }],
        ["a Google identity for another address", async () => { const p = await signedIn("changed", { identityEmail: unique("elsewhere") }); return { named: await emailOf(p), signer: p }; }],
        ["an account with a password", async () => {
          const p = await signedIn("password"); await db.query(`update auth.users set encrypted_password = $2 where id = $1`, [p, "$2a$10$" + "x".repeat(53)]);
          return { named: await emailOf(p), signer: p }; }],
        ["an account with a non-Google identity", async () => {
          const p = await signedIn("linked");
          await db.query(`insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'email')`, [`e-${p}`, p, JSON.stringify({ email: await emailOf(p), email_verified: true })]);
          return { named: await emailOf(p), signer: p }; }],
        ["an anonymous account", async () => { const p = await signedIn("anon", { anonymous: true }); return { named: await emailOf(p), signer: p }; }],
        ["a service role account", async () => { const p = await signedIn("svc", { role: "service_role" }); return { named: await emailOf(p), signer: p }; }],
      ];
      for (const [what, make] of cases) {
        const { named, signer } = await make();
        expect((await start(named)).status, what).toBe("started");
        const before = await world();
        expect(await recover(signer), what).toEqual({ status: "nothing" });
        expect(await world(), what).toEqual(before);
      }
      expect(await currentOwner()).toEqual([s]);
    });
  });

  it("a second command replaces the first: only the latest email is honoured", async () => {
    await withRollback(db, async () => {
      const first = await signedIn("first"); const second = await signedIn("second");
      const a = await start(await emailOf(first)); const b = await start(await emailOf(second));
      expect(b).toMatchObject({ status: "started", replaced: true });
      expect(await pending()).toMatchObject({ email: await emailOf(second), decision_id: b.decision_id });
      expect(await count(`installation_decisions where id = any($1::uuid[]) and method = 'owner-recovery-started'`, [[a.decision_id, b.decision_id]])).toBe(2);
      const before = await world();
      expect(await recover(first)).toEqual({ status: "nothing" });
      expect(await world()).toEqual(before);
      expect(await recover(second)).toMatchObject({ status: "moved", to_user_id: second });
    });
  });

  it("a cancel by the current S ends it, recorded with actor and time; a cancel by anyone else is refused and changes nothing; then the sign-in changes nothing", async () => {
    await withRollback(db, async () => {
      const [s] = await currentOwner();
      const heir = await signedIn("heir"); const member = await signedIn("member", { admitted: true });
      expect(await cancel(s)).toEqual({ status: "refused", reason: "core:record_missing" });
      const email = await emailOf(heir);
      const started = await start(email);
      const before = await world();
      for (const who of [member, heir, randomUUID()]) expect(await raised(() => cancel(who, started.decision_id))).toMatch(CANCEL_NOT_OWNER);
      expect(await world()).toEqual(before);
      const req = randomUUID();
      const r = await cancel(s, started.decision_id, req);
      expect(r).toMatchObject({ status: "cancelled", method: "owner-recovery-cancelled" });
      const after = await world();
      expect(added(before, after)).toEqual([expect.objectContaining({ id: r.decision_id, method: "owner-recovery-cancelled",
        actor_id: s, operator: null, reason: null, email, request_id: req })]);
      expect(at(added(before, after)[0].decided_at)).toBe(at(r.decided_at));
      expect(await pending()).toMatchObject({ email: null });
      expect(await rpc("owner_recovery_view", [s])).toEqual({ pending: false });
      expect(await recover(heir)).toEqual({ status: "nothing" });
      expect(await cancel(s)).toEqual({ status: "refused", reason: "core:record_missing" });
      expect(await cancel(s, started.decision_id, req)).toEqual(r);   // a retry of the same request replays the answer
      const { logged: _l, ...a } = after; const { logged: _l2, ...b } = await world(); expect(b).toEqual(a);
    });
  });

  it("a cancel names the one it means: the one shown, replaced by the operator meanwhile, is refused as replaced and nothing is cancelled", async () => {
    await withRollback(db, async () => {
      const [s] = await currentOwner();
      const shown = await start(unique("shown")); const now = await start(unique("now"));
      const before = await world();
      expect(await cancel(s, shown.decision_id)).toEqual({ status: "refused", reason: "core:recovery_replaced" });
      expect(await cancel(s, null)).toEqual({ status: "refused", reason: "core:recovery_replaced" });   // naming none is not naming this one
      expect(await world()).toEqual(before);
      expect(await pending()).toMatchObject({ decision_id: now.decision_id });
      expect(await cancel(s, now.decision_id)).toMatchObject({ status: "cancelled" });
      expect(await pending()).toMatchObject({ email: null });
    });
  });

  it("a handover ends it; afterwards the named person's sign-in changes nothing", async () => {
    await withRollback(db, async () => {
      const [s] = await currentOwner();
      const heir = await signedIn("heir"); const other = await signedIn("other", { admitted: true });
      await start(await emailOf(heir));
      expect(await handOver(other, s)).toMatchObject({ status: "moved", to_user_id: other });
      expect(await pending()).toMatchObject({ email: null });
      const before = await world();
      expect(await recover(heir)).toEqual({ status: "nothing" });
      expect(await world()).toEqual(before);
      expect(await currentOwner()).toEqual([other]);
    });
  });

  it("seven days after the command it lapses: shown until then, afterwards the sign-in changes nothing and a cancel finds it lapsed", async () => {
    await withRollback(db, async () => {
      const [s] = await currentOwner();
      const heir = await signedIn("heir");
      await start(await emailOf(heir));
      // the transaction's now() is the command's time: written back to one second short of seven days, then to seven days
      await db.query(`update installation_settings set owner_recovery_started_at = owner_recovery_started_at - interval '${OWNER_RECOVERY_DAYS} days' + interval '1 second'`);
      expect(await rpc("owner_recovery_view", [s])).toMatchObject({ pending: true });
      expect(await rpc("owner_recovery_status", [])).toMatchObject({ pending: true });
      await db.query(`update installation_settings set owner_recovery_started_at = owner_recovery_started_at - interval '1 second'`);
      expect(await rpc("owner_recovery_view", [s])).toEqual({ pending: false });
      expect(await rpc("owner_recovery_status", [])).toEqual({ pending: false });
      const before = await world();
      expect(await recover(heir)).toEqual({ status: "nothing" });
      expect(await cancel(s)).toEqual({ status: "refused", reason: "core:recovery_lapsed" });
      expect(await world()).toEqual(before);
      expect(await currentOwner()).toEqual([s]);
    });
  });

  it("a handover and the recovered sign-in, one after the other either way and queued at once: one S, the pending owner recovery used at most once", async () => {
    for (const order of ["recover first", "handover first", "at once"] as const) {
      await withRollback(db, async () => {
        const [s] = await currentOwner();
        const heir = await signedIn("heir"); const other = await signedIn("other", { admitted: true });
        await start(await emailOf(heir));
        // a handover after the recovered sign-in is by a former S: raised god:not_owner (H3), under a savepoint so the test's
        // transaction stays usable, and counted here as the refusal it is
        const handOverAfter = async () => {
          await db.exec("savepoint handover");
          try { const r = await handOver(other, s); await db.exec("release savepoint handover"); return r; } catch (e) {
            await db.exec("rollback to savepoint handover"); expect((e as Error).message).toMatch(HANDOVER_NOT_OWNER); return { status: "refused" }; }
        };
        const rs = order === "recover first" ? [await recover(heir), await handOverAfter()]
          : order === "handover first" ? [await handOverAfter(), await recover(heir)]
          : await Promise.all([recover(heir), handOverAfter()]);   // PGlite: one connection, the calls queue; the race below is real Postgres
        expect(rs.filter((r) => r.status === "moved"), order).toHaveLength(1);
        expect(await count(`org_admins where effective_to is null`)).toBe(1);
        expect(await count(`installation_decisions where method = 'owner-recovery-sign-in'`)).toBeLessThanOrEqual(1);
        expect(await pending()).toMatchObject({ email: null });
      });
    }
  });

  it.skipIf(!REMOTE)("on real Postgres the recovered sign-in and a handover at once: the second waits for the first's open transaction, one S", async () => {
    const [s] = await currentOwner();
    const heir = await signedIn("race.heir"); const other = await signedIn("race.other", { admitted: true });
    await start(await emailOf(heir));
    await withSessions(db, 2, async ([sa, sb]) => {
      await sa.query("begin");
      const ra = (await sa.query<{ r: Json }>(call("recover_owner", [heir, randomUUID()]), [heir, randomUUID()])).rows[0].r;
      expect(ra.status).toBe("moved");
      let done = false;
      const pb = sb.query<{ r: Json }>(call("hand_over_org_admin", [other, s, randomUUID()]), [other, s, randomUUID()]).finally(() => { done = true; });
      pb.catch(() => undefined);   // raised after the commit (god:not_owner, H3): handled here, asserted below
      for (let t = 0; ; t += 50) {
        if (done) throw new Error("hand_over_org_admin did not wait for the recovered sign-in: no lock orders them");
        if ((await db.query<{ w: boolean }>(`select $1::int = any(pg_blocking_pids($2::int)) as w`, [sa.pid, sb.pid])).rows[0].w) break;
        if (t > 10_000) throw new Error("the handover never blocked on the recovered sign-in");
        await new Promise((r) => setTimeout(r, 50));
      }
      await sa.query("commit");
      await expect(pb).rejects.toThrow(HANDOVER_NOT_OWNER);
    });
    expect(await currentOwner()).toEqual([heir]);
    expect(await pending()).toMatchObject({ email: null });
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
      expect((await pb).rows[0].r).toEqual({ status: "refused", reason: "god:not_owner", cause: "closed" });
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
        expect(rs.filter((r) => r.status === "refused"), `round ${round}`).toEqual([{ status: "refused", reason: "god:not_owner", cause: "closed" }]);
      });
      expect(await count(`org_admins where effective_to is null`)).toBe(1);
      expect(await count(`installation_decisions`)).toBe(1);
      expect(await count(`users where admitted_at is not null`)).toBe(1);
    }
  });
});

// T-GOD03-08 the lock-out drill (AC-GOD-06, AC-65; plan section 6 rows GOD-01 and 65; plan section 24a, verification; REQ-DIST-15;
// baseline v0.11 D-082). In a fixture installation whose S came from the first-owner step, a holder who is not S makes each
// lock-out act by a real GOD act (propose_god_act, then approve_god_act). After each act the operator's owner recovery
// (start_owner_recovery, which the installer's command calls, then the named person's verified sign-in, recover_owner) gives the
// installation an S again, and every other GOD holding ends, each with its revocation entry. Each case has an installation of its
// own on PGlite, and each step commits: the cancel's chain reads the times of the decisions and of the org_admins rows, and one
// transaction gives them all one time. So the drill does not run in remote mode, which has one database for the run. Plan section
// 24a also asks for the drill on staging with synthetic people; this file does not do that run.
describe.skipIf(REMOTE)("the lock-out drill (T-GOD03-08; AC-GOD-06, AC-65)", () => {
  type Installation = Awaited<ReturnType<typeof installation>>;
  const DOMAIN = "lock-out.example.test";
  const CANCEL = /^ERR_FORBIDDEN: \[god:recovery_cancel_not_owner\] /;
  const rid = () => randomUUID();
  /** A new installation: the first owner S signed in through the first-owner step, and a holder who is not S, granted by S. A
   *  second holder and S's own holding row are there too, so the recovery has other holdings to end. */
  async function installation() {
    const x = await openLocal();
    await x.exec(AUTH_STAND_IN);
    const xq = async <T = Json>(sql: string, p: unknown[] = []) => (await x.query<T>(sql, p)).rows;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
    const xr = async (fn: string, args: unknown[]): Promise<any> => (await xq<{ r: unknown }>(call(fn, args), args))[0].r;
    /** The message of a refusal, or "ok". Each step commits, so no savepoint is needed. */
    const refusal = async (fn: () => Promise<unknown>) => { try { await fn(); return "ok"; } catch (e) { return (e as Error).message; } };
    /** A person who signed in with a verified Google identity; admitted unless said. */
    const signedIn = async (name: string, o: { admitted?: boolean } = {}) => {
      const id = randomUUID(); const email = `${name}.${id.slice(0, 8)}@${DOMAIN}`;
      await xq(`insert into auth.users (id, email, email_confirmed_at, is_anonymous, role) values ($1, $2, now(), false, 'authenticated')`, [id, email]);
      await xq(`insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'google')`,
        [`g-${id}`, id, JSON.stringify({ email, email_verified: true })]);
      await xq(`insert into users (id, email, admitted_at, admitted_by) values ($1, $2, case when $3 then now() end, case when $3 then $1::uuid end)`,
        [id, email, o.admitted !== false]);
      return { id, email };
    };
    const first = await signedIn("first.owner", { admitted: false });
    expect(await xr("set_first_owner_email", [first.email])).toMatchObject({ status: expect.any(String) });
    expect(await xr("first_owner", [first.id, rid()])).toMatchObject({ status: "admitted", user_id: first.id, method: "first-owner" });
    const holder = await signedIn("holder"); const other = await signedIn("other.holder");
    for (const h of [holder.id, other.id, first.id]) expect(await xr("grant_god", [h, first.id, rid()])).toMatchObject({ status: "granted" });
    /** A real GOD act of `actor`: proposed with the subject's digest as the holder sees it, then approved by them. */
    const act = async (actor: string, op: string, codes: string[], kind: string, id: string, args: Record<string, unknown> = {}) => {
      const a = JSON.stringify(args);
      const [{ d }] = await xq<{ d: string }>(`select god_act_subject_sha256($1, $2, $3, god_operation_input($1, $4::jsonb, $3)) as d`, [op, kind, id, a]);
      const p = await xr("propose_god_act", [op, JSON.stringify(await withSessionCode(xq, op, codes, kind, id, args, actor)), kind, id, d, a, null, null, actor, rid()]);
      return xr("approve_god_act", [p.act_id, p.statement_sha256, actor, rid()]);
    };
    const owners = async () => (await xq<{ user_id: string }>(`select user_id from org_admins where effective_to is null`)).map((r) => r.user_id);
    const holdings = async () => xq<{ id: string; user_id: string }>(`select id, user_id from god_holders where effective_to is null order by id`);
    const start = (email: string) => xr("start_owner_recovery", [email, "Pat Operator", "The drill: the owner is locked out", rid()]);
    const cancel = (actor: string, decision: unknown) => xr("cancel_owner_recovery", [actor, decision, rid()]);
    /** The installer's owner recovery that names `named`, and their verified sign-in: they are the only S, admitted under their
     *  sign-in address, and every GOD holding other than theirs ended at the sign-in, revoked by them, each with its revocation
     *  entry that names the recovery. */
    const recovered = async (named: { id: string; email: string }, from: string | null) => {
      const before = (await holdings()).filter((h) => h.user_id !== named.id);
      expect(before.length).toBeGreaterThan(0);
      expect(await start(named.email)).toMatchObject({ status: "started", method: "owner-recovery-started" });
      const r = await xr("recover_owner", [named.id, rid()]);
      expect(r).toMatchObject({ status: "moved", method: "owner-recovery-sign-in", from_user_id: from, to_user_id: named.id });
      expect(await owners()).toEqual([named.id]);
      expect(await xq(`select email, admitted_at is not null as admitted from users where id = $1`, [named.id])).toEqual([{ email: named.email, admitted: true }]);
      expect((await holdings()).filter((h) => h.user_id !== named.id)).toEqual([]);
      for (const h of before) {
        expect(await xq(`select revoked_by, effective_to is not null as ended from god_holders where id = $1`, [h.id]), h.user_id).toEqual([{ revoked_by: named.id, ended: true }]);
        expect(await xq(`select operation, holder_id, approver_id from god_record where entry_kind = 'revocation' and subject_kind = 'god_holders' and subject_id = $1`, [h.id]), h.user_id)
          .toEqual([{ operation: "owner_recovery_sign_in", holder_id: h.user_id, approver_id: named.id }]);
      }
      expect(await xq(`select count(*)::int as n from owner_recovery_pending()`)).toEqual([{ n: 0 }]);
      return r;
    };
    return { x, xq, xr, refusal, signedIn, first, holder, other, act, owners, holdings, start, cancel, recovered, close: () => x.close() };
  }
  let i: Installation | undefined;
  afterEach(async () => { await i?.close(); i = undefined; });

  it("S's holding revoked by a holder's act: S grants it again with no act, and a recovery that names another person, who hands the role back", async () => {
    i = await installation();
    const { first, holder } = i;
    expect(await i.act(holder.id, "revoke_god", ["god:not_owner", "god:session_only"], "users", first.id)).toMatchObject({ status: "applied", result: { status: "revoked" } });
    expect((await i.holdings()).map((h) => h.user_id)).not.toContain(first.id);
    expect(await i.xr("grant_god", [first.id, first.id, rid()])).toMatchObject({ status: "granted" });
    await i.act(holder.id, "revoke_god", ["god:not_owner", "god:session_only"], "users", first.id);
    const heir = await i.signedIn("heir");
    await i.recovered(heir, first.id);
    expect(await i.xr("hand_over_org_admin", [first.id, heir.id, rid()])).toMatchObject({ status: "moved", to_user_id: first.id });
    expect(await i.owners()).toEqual([first.id]);
  });
  it("the owner role handed to another person by an act that sets aside the handover's channel refusal; the recovery names the former S", async () => {
    i = await installation();
    const { first, holder } = i;
    const next = await i.signedIn("next");
    expect(await i.act(holder.id, "hand_over_org_admin", ["god:not_owner", "channel:approval_needs_session"], "users", next.id))
      .toMatchObject({ status: "applied", result: { status: "moved", from_user_id: first.id, to_user_id: next.id } });
    expect(await i.owners()).toEqual([next.id]);
    await i.recovered(first, next.id);
  });
  it("an identity made S by an act; the recovery names the former S", async () => {
    i = await installation();
    const { first, holder } = i;
    const identity = (await i.xr("register_service_identity", [`agent-${randomUUID().slice(0, 8)}`, first.id, false, new Date(Date.now() + 30 * 86_400_000).toISOString(),
      (randomUUID() + randomUUID()).replace(/-/g, ""), first.id, rid()])).identity_id as string;
    expect(await i.act(holder.id, "hand_over_org_admin", ["god:not_owner", "channel:approval_needs_session"], "users", identity))
      .toMatchObject({ status: "applied", result: { status: "moved", to_user_id: identity } });
    expect(await i.owners()).toEqual([identity]);
    await i.recovered(first, identity);
  });
  for (const how of ["end_admission", "god_change of admitted_at"] as const) {
    it(`S's admission ended by an act (${how}); a recovery that names S's own email admits S again`, async () => {
      i = await installation();
      const { first, holder } = i;
      if (how === "end_admission")
        expect(await i.act(holder.id, "end_admission", ["god:not_owner", "core:not_owner", "channel:approval_needs_session"], "users", first.id, { p_reason: "The drill" }))
          .toMatchObject({ status: "applied", result: { status: "ended" } });
      else
        expect(await i.act(holder.id, "god_change", ["C-26", "god:not_owner"], "users", first.id, { p_fields: { admitted_at: null } })).toMatchObject({ status: "applied" });
      expect(await i.xq(`select admitted_at from users where id = $1`, [first.id])).toEqual([{ admitted_at: null }]);
      await i.recovered(first, first.id);
    });
  }
  it("S's org_admins row deleted by an act; with no current S the recovered sign-in starts the named person's role and ends none", async () => {
    i = await installation();
    const { holder } = i;
    const [{ id: row }] = await i.xq<{ id: string }>(`select id from org_admins where effective_to is null`);
    expect(await i.act(holder.id, "god_delete", ["core:record_immutable", "god:not_owner"], "org_admins", row)).toMatchObject({ status: "applied", result: { status: "deleted" } });
    expect(await i.owners()).toEqual([]);
    const heir = await i.signedIn("heir");
    await i.recovered(heir, null);
  });
  it("S's email changed by an act; a recovery that names S's sign-in address restores the email", async () => {
    i = await installation();
    const { first, holder } = i;
    expect(await i.act(holder.id, "god_change", ["C-26", "god:not_owner"], "users", first.id, { p_fields: { email: `changed.by.an.act@${DOMAIN}` } })).toMatchObject({ status: "applied" });
    expect(await i.xq(`select email from users where id = $1`, [first.id])).toEqual([{ email: `changed.by.an.act@${DOMAIN}` }]);
    await i.recovered(first, first.id);
  });
  it("the first owner's email in installation_settings changed by an act; the recovery names another person", async () => {
    i = await installation();
    const { first, holder } = i;
    expect(await i.act(holder.id, "god_change", ["C-26", "god:not_owner"], "installation_settings", "1", { p_fields: { first_owner_email: `elsewhere@${DOMAIN}` } })).toMatchObject({ status: "applied" });
    expect(await i.xq(`select first_owner_email from installation_settings`)).toEqual([{ first_owner_email: `elsewhere@${DOMAIN}` }]);
    const heir = await i.signedIn("heir");
    await i.recovered(heir, first.id);
  });
  it("every org_admins row deleted by acts: the recovery starts (a first-owner decision exists), and the named person's sign-in makes them S", async () => {
    i = await installation();
    const { first, holder } = i;
    // three rows: the first owner's, a handover with no act and the handover back
    const next = await i.signedIn("next");
    await i.xr("hand_over_org_admin", [next.id, first.id, rid()]); await i.xr("hand_over_org_admin", [first.id, next.id, rid()]);
    const rows = (await i.xq<{ id: string }>(`select id from org_admins order by effective_from`)).map((r) => r.id);
    expect(rows).toHaveLength(3);
    for (const row of rows) expect(await i.act(holder.id, "god_delete", ["core:record_immutable", "god:not_owner"], "org_admins", row)).toMatchObject({ status: "applied" });
    expect(await i.xq(`select count(*)::int as n from org_admins`)).toEqual([{ n: 0 }]);
    const heir = await i.signedIn("heir");
    await i.recovered(heir, null);
  });

  it("while S can sign in, a recovery that names S's own email is refused current-owner, after an act that does not lock S out", async () => {
    i = await installation();
    const { first, holder } = i;
    await i.act(holder.id, "revoke_god", ["god:not_owner", "god:session_only"], "users", first.id);
    for (const email of [first.email, first.email.toUpperCase()])
      expect(await i.start(email)).toEqual({ status: "refused", reason: "god:not_owner", cause: "current-owner" });
    expect(await i.xq(`select count(*)::int as n from owner_recovery_pending()`)).toEqual([{ n: 0 }]);
  });

  it("a holder's act cannot cancel a pending recovery, whatever code it names: no operation runs the cancel, and no change or delete reaches its rows", async () => {
    i = await installation();
    const { holder } = i;
    const heir = await i.signedIn("heir");
    const started = await i.start(heir.email);
    const pending = async () => i!.xq(`select owner_recovery_email as e, owner_recovery_decision_id as d from installation_settings`);
    const before = await pending();
    expect(before).toEqual([{ e: heir.email, d: started.decision_id }]);
    // every code an act may name, at once: each code of the declaration that is not on the never list
    const settable = Object.keys(godRuleCodes()).filter((c) => !(GOD_NEVER_SET_ASIDE as readonly string[]).includes(c));
    expect(settable.length).toBeGreaterThan(50);
    for (const codes of [settable, ["god:not_owner"], ["core:record_immutable"], ["god:recovery_cancel_not_owner"]]) {
      const label = codes.length > 1 ? "every settable code" : codes[0];
      // the cancel is no operation of an act
      expect(await i.refusal(() => i!.act(holder.id, "cancel_owner_recovery", codes, "installation", "00000000-0000-0000-0000-000000000000",
        { p_decision_id: started.decision_id })), label).toMatch(/^ERR_UNPROCESSABLE: \[core:input_shape\] .*the operation cancel_owner_recovery is not one a GOD act runs$/);
      // a change of the pending recovery's columns, a delete of the settings row, and a change or delete of the recovery's decision
      for (const [op, kind, id, args] of [
        ["god_change", "installation_settings", "1", { p_fields: { owner_recovery_email: null, owner_recovery_started_at: null, owner_recovery_decision_id: null } }],
        ["god_change", "installation_settings", "1", { p_fields: { owner_recovery_started_at: "2020-01-01T00:00:00+00:00" } }],
        ["god_delete", "installation_settings", "1", {}],
        ["god_change", "installation_decisions", started.decision_id, { p_fields: { reason: "Changed by an act" } }],
        ["god_delete", "installation_decisions", started.decision_id, {}],
      ] as const) {
        const out = await i.refusal(() => i!.act(holder.id, op, codes, kind, id, args));
        // the settings row is a row of who is S, and a delete of the recovery's decision deletes it too: an act that does not name
        // god:not_owner is refused that first (0187, the review of fc59262e5, H-2); an act that names it meets the pending
        // recovery's own refusal
        expect(out, `${label} ${op} ${kind} ${JSON.stringify(args)}`).toMatch(codes.includes("god:recovery_cancel_not_owner")
          ? /^ERR_UNPROCESSABLE: \[core:input_shape\] .*the rule code god:recovery_cancel_not_owner is never set aside/
          : (kind === "installation_settings" || op === "god_delete") && !codes.includes("god:not_owner") ? /^ERR_FORBIDDEN: \[god:not_owner\] / : CANCEL);
      }
    }
    // the holder's direct cancel is the cancel's own refusal, and a handover by a GOD act keeps the recovery
    expect(await i.refusal(() => i!.cancel(holder.id, started.decision_id))).toMatch(CANCEL);
    const next = await i.signedIn("next");
    expect(await i.act(holder.id, "hand_over_org_admin", ["god:not_owner", "channel:approval_needs_session"], "users", next.id)).toMatchObject({ status: "applied" });
    expect(await pending()).toEqual(before);
    expect(await i.xq(`select count(*)::int as n from installation_decisions where method = 'owner-recovery-cancelled'`)).toEqual([{ n: 0 }]);
    await i.recovered(heir, next.id);
  });

  it("an S who got the role by an act, directly or through a handover with no act, cannot cancel; an identity made S by an act neither; the recovery's sign-in starts the chain again", async () => {
    i = await installation();
    const { first, holder } = i;
    const heir = await i.signedIn("heir"); const p1 = await i.signedIn("p1"); const p2 = await i.signedIn("p2");
    await i.act(holder.id, "hand_over_org_admin", ["god:not_owner", "channel:approval_needs_session"], "users", p1.id);
    const started = await i.start(heir.email);
    expect(await i.refusal(() => i!.cancel(p1.id, started.decision_id))).toMatch(CANCEL);
    // a handover with no act by that S: the next S got the role from a GOD act's S, and the recovery stays pending
    expect(await i.xr("hand_over_org_admin", [p2.id, p1.id, rid()])).toMatchObject({ status: "moved", to_user_id: p2.id });
    expect(await i.xq(`select owner_recovery_decision_id as d from installation_settings`)).toEqual([{ d: started.decision_id }]);
    expect(await i.refusal(() => i!.cancel(p2.id, started.decision_id))).toMatch(CANCEL);
    // an identity made S by an act
    const identity = (await i.xr("register_service_identity", [`agent-${randomUUID().slice(0, 8)}`, p2.id, false, new Date(Date.now() + 30 * 86_400_000).toISOString(),
      (randomUUID() + randomUUID()).replace(/-/g, ""), p2.id, rid()])).identity_id as string;
    await i.act(holder.id, "hand_over_org_admin", ["god:not_owner", "channel:approval_needs_session"], "users", identity);
    expect(await i.owners()).toEqual([identity]);
    expect(await i.refusal(() => i!.cancel(identity, started.decision_id))).toMatch(CANCEL);
    // the recovery's sign-in cuts the chain: the recovered S cancels a later recovery
    await i.recovered(heir, identity);
    const again = await i.start(first.email);
    expect(await i.cancel(heir.id, again.decision_id)).toMatchObject({ status: "cancelled", method: "owner-recovery-cancelled" });
  });

  it("an S made by a GOD change of the current org_admins row cannot cancel", async () => {
    i = await installation();
    const { holder } = i;
    const [{ id: row }] = await i.xq<{ id: string }>(`select id from org_admins where effective_to is null`);
    expect(await i.act(holder.id, "god_change", ["core:range_ended_once", "god:not_owner"], "org_admins", row, { p_fields: { user_id: holder.id } })).toMatchObject({ status: "applied" });
    expect(await i.owners()).toEqual([holder.id]);
    const started = await i.start(`someone@${DOMAIN}`);
    expect(await i.refusal(() => i!.cancel(holder.id, started.decision_id))).toMatch(CANCEL);
  });

  // a reading (migration 0184): a GOD act since the cut on an ended row of the chain counts, also when it changed no column that
  // says who is S; the rule cannot tell which column an act changed, so the cancel is refused and the owner recovery is the way out
  it("a GOD change since the cut of an ended org_admins row of the chain refuses the first owner's cancel (the reading of 0184)", async () => {
    i = await installation();
    const { first, holder } = i;
    const next = await i.signedIn("next");
    await i.xr("hand_over_org_admin", [next.id, first.id, rid()]); await i.xr("hand_over_org_admin", [first.id, next.id, rid()]);
    const [{ id: earlier }] = await i.xq<{ id: string }>(`select id from org_admins where user_id = $1`, [next.id]);
    expect(await i.act(holder.id, "god_change", ["core:range_ended_once", "god:not_owner"], "org_admins", earlier, { p_fields: { created_by: holder.id } }))
      .toMatchObject({ status: "applied", result: { status: "changed" } });
    const started = await i.start(`someone@${DOMAIN}`);
    expect(await i.refusal(() => i!.cancel(first.id, started.decision_id))).toMatch(CANCEL);
  });

  // the review of fc59262e5, H-3 (migration 0186): S's holding as S ends when a GOD act revokes it (REQ-GOD-01). S has no god_holders
  // row here, so only the holding as S makes S a holder
  it("a holder's act revokes S's holding as S, with no god_holders row of S: S holds GOD no more, and S grants it again with no act", async () => {
    i = await installation();
    const { first, holder } = i;
    const god = async () => (await i!.xq<{ g: boolean }>(`select is_current_god($1) as g`, [first.id]))[0].g;
    // S's own revocation with no act ends S's row only; S still holds GOD as S
    expect(await i.xr("revoke_god", [first.id, first.id, rid()])).toMatchObject({ status: "revoked" });
    expect(await i.xq(`select count(*)::int as n from god_holders where user_id = $1 and effective_to is null`, [first.id])).toEqual([{ n: 0 }]);
    expect(await god()).toBe(true);
    expect(await i.act(holder.id, "revoke_god", ["god:not_owner", "god:session_only"], "users", first.id)).toMatchObject({ status: "applied", result: { status: "revoked" } });
    expect(await god()).toBe(false);
    expect(await i.owners()).toEqual([first.id]);
    const [{ id: row }] = await i.xq<{ id: string }>(`select id from org_admins where effective_to is null`);
    expect(await i.xq(`select operation, holder_id, approver_id from god_record where entry_kind = 'revocation' and subject_kind = 'org_admins' and subject_id = $1`, [row]))
      .toEqual([{ operation: "revoke_god", holder_id: first.id, approver_id: holder.id }]);
    expect(await i.xr("grant_god", [first.id, first.id, rid()])).toMatchObject({ status: "granted" });
    expect(await god()).toBe(true);
  });

  // the review of fc59262e5, H-3 (migration 0186): the recovery that names the current S gives S GOD as S again (REQ-DIST-15)
  it("after a holder's act revoked S's holding as S, the recovery that names S gives S GOD as S again, on a new org_admins row with a grant entry", async () => {
    i = await installation();
    const { first, holder } = i;
    expect(await i.act(holder.id, "revoke_god", ["god:not_owner", "god:session_only"], "users", first.id)).toMatchObject({ status: "applied" });
    expect(await i.xq(`select is_current_god($1) as g`, [first.id])).toEqual([{ g: false }]);
    // the recovery may name S when S's sign-in address is no longer S's users email (current-owner, revision v0.29)
    const present = `renamed.${randomUUID().slice(0, 8)}@${DOMAIN}`;
    await i.xq(`update auth.users set email = $2 where id = $1`, [first.id, present]);
    await i.xq(`update auth.identities set identity_data = $2 where user_id = $1`, [first.id, JSON.stringify({ email: present, email_verified: true })]);
    expect(await i.start(present)).toMatchObject({ status: "started" });
    const r = await i.xr("recover_owner", [first.id, rid()]);
    expect(r).toMatchObject({ status: "moved", method: "owner-recovery-sign-in", from_user_id: first.id, to_user_id: first.id });
    expect(await i.xq(`select is_current_god($1) as g`, [first.id])).toEqual([{ g: true }]);
    expect(await i.xq(`select count(*)::int as n from org_admins where user_id = $1`, [first.id])).toEqual([{ n: 2 }]);
    expect(await i.xq(`select holder_id from god_record where entry_kind = 'grant' and subject_kind = 'installation_decisions' and subject_id = $1`, [r.decision_id]))
      .toEqual([{ holder_id: first.id }]);
  });

  // the review of fc59262e5, H-4 (migration 0186): the recovery ends the outgoing S's holding as S with its own revocation entry
  it("the owner recovery writes a revocation entry for the outgoing S's holding as S, also when S has no god_holders row", async () => {
    i = await installation();
    const { first } = i;
    expect(await i.xr("revoke_god", [first.id, first.id, rid()])).toMatchObject({ status: "revoked" });
    const heir = await i.signedIn("heir");
    const r = await i.recovered(heir, first.id);
    expect(await i.xq(`select operation, holder_id, approver_id, granter_id from god_record where entry_kind = 'revocation' and subject_kind = 'installation_decisions' and subject_id = $1`,
      [r.decision_id])).toEqual([{ operation: "owner_recovery_sign_in", holder_id: first.id, approver_id: heir.id, granter_id: null }]);
    expect(await i.xq(`select is_current_god($1) as g`, [first.id])).toEqual([{ g: false }]);
  });

  // the review of fc59262e5, H-5 (migration 0186): no maintenance window starts while a recovery is pending (REQ-DIST-15), so a GOD
  // change does not open an ended window again
  it("while a recovery is pending, a holder's act does not open an ended maintenance window again; the recovered sign-in completes", async () => {
    i = await installation();
    const { first, holder } = i;
    const set = await i.xr("set_maintenance", [true, "The drill", first.id, rid()]);
    await i.xr("set_maintenance", [false, "The drill ends", first.id, rid()]);
    const heir = await i.signedIn("heir");
    await i.start(heir.email);
    expect(await i.refusal(() => i!.act(holder.id, "god_change", ["core:range_ended_once", "core:maintenance"], "maintenance_windows", set.window_id,
      { p_fields: { ended_at: null, ended_by: null, end_reason: null } }))).toMatch(/^ERR_CONFLICT: \[god:recovery_cancel_not_owner\] A maintenance window does not start while an owner recovery is pending/);
    expect(await i.xq(`select count(*)::int as n from maintenance_windows where ended_at is null`)).toEqual([{ n: 0 }]);
    const r = await i.xr("recover_owner", [heir.id, rid()]);
    expect(r).toMatchObject({ status: "moved", to_user_id: heir.id });
  });

  // the review of fc59262e5, M-7 (migration 0186): while a recovery is pending, no GOD change gives its address to another person,
  // so the named person's sign-in does not fail on the unique address
  it("while a recovery is pending, a holder's act does not give the pending address to another person's users row", async () => {
    i = await installation();
    const { holder, other } = i;
    const heir = await i.signedIn("heir");
    await i.start(heir.email);
    // the named person's users row deleted first, so the address is free (the review's case)
    expect(await i.act(holder.id, "god_delete", ["core:record_immutable"], "users", heir.id)).toMatchObject({ status: "applied" });
    expect(await i.refusal(() => i!.act(holder.id, "god_change", ["C-26", "god:not_owner"], "users", other.id, { p_fields: { email: heir.email } })))
      .toBe(`ERR_FORBIDDEN: [god:recovery_cancel_not_owner] ${GOD_CODES.recovery_cancel_not_owner.also.find((a) => a.sentence.includes("address that a pending"))!.sentence}`);
    expect(await i.xq(`select count(*)::int as n from users where lower(email) = lower($1) and id <> $2`, [heir.email, heir.id])).toEqual([{ n: 0 }]);
  });

  // the review of ea4d103c1, M-1, and of 2cb808ceb, M-1 (revision v0.30, R22, Q22 A'; migration 0203): two cases that the guard
  // of M-7 does not cover. The callback's users upsert fails on users_email_key; recover_owner then moves the address off the row
  // that holds it as written, makes the named person's row and records a decision that names the moved row, in its one act.
  const signInRow = (x: Installation, who: { id: string; email: string }) =>
    x.refusal(() => x.xq(`insert into users (id, email) values ($1, $2) on conflict (id) do nothing`, [who.id, who.email]));
  const UNIQUE_ADDRESS = /users_email_key/;
  /** A verified Google sign-in with no users row yet. */
  const signInOnly = async (x: Installation, email?: string) => {
    const id = randomUUID(); const who = { id, email: email ?? `heir.${id.slice(0, 8)}@${DOMAIN}` };
    await x.xq(`insert into auth.users (id, email, email_confirmed_at, is_anonymous, role) values ($1, $2, now(), false, 'authenticated')`, [who.id, who.email]);
    await x.xq(`insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'google')`,
      [`g-${who.id}`, who.id, JSON.stringify({ email: who.email, email_verified: true })]);
    return who;
  };
  const movedDecisions = (x: Installation) =>
    x.xq(`select actor_id, subject_user, email, operator, reason from installation_decisions where method = 'owner-recovery-address-moved' order by decided_at`);
  it("an act gave the address to another person before the start, and the named person has no users row: the recovery moves it, makes the row and completes, with one decision", async () => {
    i = await installation();
    const { first, holder } = i;
    const bystander = await i.signedIn("bystander");
    const heir = await signInOnly(i);
    expect(await i.act(holder.id, "god_change", ["C-26"], "users", bystander.id, { p_fields: { email: heir.email } })).toMatchObject({ status: "applied" });
    // before the start, the recovery changes nothing
    expect(await i.xr("recover_owner", [heir.id, rid(), null])).toEqual({ status: "nothing" });
    await i.start(heir.email);
    expect(await signInRow(i, heir)).toMatch(UNIQUE_ADDRESS);
    // a call for a person whom the recovery does not name changes nothing
    expect(await i.xr("recover_owner", [bystander.id, rid(), null])).toEqual({ status: "nothing" });
    const req = rid();
    const r = await i.xr("recover_owner", [heir.id, req, "Heir Person"]);
    expect(r).toMatchObject({ status: "moved", method: "owner-recovery-sign-in", from_user_id: first.id, to_user_id: heir.id });
    // the other person gets their own sign-in address back; the named person's row is admitted by the recovery
    expect(await i.xq(`select email from users where id = $1`, [bystander.id])).toEqual([{ email: bystander.email }]);
    expect(await i.xq(`select email, display_name, admitted_at is not null as admitted from users where id = $1`, [heir.id]))
      .toEqual([{ email: heir.email, display_name: "Heir Person", admitted: true }]);
    expect(await i.owners()).toEqual([heir.id]);
    expect(await movedDecisions(i)).toEqual([{ actor_id: heir.id, subject_user: bystander.id, email: heir.email, operator: null, reason: null }]);
    // the decision's request id comes from the call's; a replay gives the same answer and adds no decision
    const [{ ok }] = await i.xq<{ ok: boolean }>(`select request_id = md5($1::text || $2::text)::uuid as ok from installation_decisions where method = 'owner-recovery-address-moved'`, [req, bystander.id]);
    expect(ok).toBe(true);
    expect(await i.xr("recover_owner", [heir.id, req, "Heir Person"])).toEqual(r);
    expect((await movedDecisions(i)).length).toBe(1);
  });
  it("an act changed the id of the named person's users row while the recovery is pending: the recovery moves the address off it and completes", async () => {
    i = await installation();
    const { first, holder } = i;
    const heir = await i.signedIn("heir", { admitted: false });
    await i.start(heir.email);
    const moved = randomUUID();
    expect(await i.act(holder.id, "god_change", ["C-26"], "users", heir.id, { p_fields: { id: moved } })).toMatchObject({ status: "applied" });
    expect(await signInRow(i, heir)).toMatch(UNIQUE_ADDRESS);
    expect(await i.xr("recover_owner", [heir.id, rid(), null])).toMatchObject({ status: "moved", from_user_id: first.id, to_user_id: heir.id });
    // the row with the changed id has no sign-in of its own: it gets the fixed address that no mail reaches
    expect(await i.xq(`select email from users where id = $1`, [moved])).toEqual([{ email: `moved-${moved}@invalid` }]);
    expect(await i.owners()).toEqual([heir.id]);
    expect(await movedDecisions(i)).toEqual([{ actor_id: heir.id, subject_user: moved, email: heir.email, operator: null, reason: null }]);
  });
  it("a row whose own sign-in address is the named address keeps it: the answer is nothing, and nothing changes", async () => {
    i = await installation();
    const heir = await signInOnly(i);
    // a second account at the provider with the same sign-in address, and its users row
    const second = await signInOnly(i, heir.email);
    await i.xq(`insert into users (id, email) values ($1, $2)`, [second.id, heir.email]);
    await i.start(heir.email);
    expect(await signInRow(i, heir)).toMatch(UNIQUE_ADDRESS);
    expect(await i.xr("recover_owner", [heir.id, rid(), null])).toEqual({ status: "nothing" });
    expect(await i.xq(`select email from users where id = $1`, [second.id])).toEqual([{ email: heir.email }]);
    expect(await i.xq(`select count(*)::int as n from users where id = $1`, [heir.id])).toEqual([{ n: 0 }]);
    expect(await movedDecisions(i)).toEqual([]);
  });
  it("a recovery cancelled, replaced or lapsed before the sign-in moves nothing", async () => {
    i = await installation();
    const { first, holder } = i;
    const bystander = await i.signedIn("bystander");
    const heir = await signInOnly(i);
    expect(await i.act(holder.id, "god_change", ["C-26"], "users", bystander.id, { p_fields: { email: heir.email } })).toMatchObject({ status: "applied" });
    const unchanged = async () => {
      expect(await i!.xr("recover_owner", [heir.id, rid(), null])).toEqual({ status: "nothing" });
      expect(await i!.xq(`select email from users where id = $1`, [bystander.id])).toEqual([{ email: heir.email }]);
      expect(await movedDecisions(i!)).toEqual([]);
    };
    const one = await i.start(heir.email);
    expect(await i.cancel(first.id, one.decision_id)).toMatchObject({ status: "cancelled" });
    await unchanged();
    await i.start(heir.email); await i.start(`other@${DOMAIN}`);   // replaced by a recovery that names another address
    await unchanged();
    await i.start(heir.email);
    await i.xq(`update installation_settings set owner_recovery_started_at = now() - interval '8 days' where id = 1`);   // lapsed
    await unchanged();
  });
  it("a row whose address differs only in letter case does not block the insert and keeps its address; the recovery completes as before", async () => {
    i = await installation();
    const { first, holder } = i;
    const bystander = await i.signedIn("bystander");
    const heir = await signInOnly(i);
    expect(await i.act(holder.id, "god_change", ["C-26"], "users", bystander.id, { p_fields: { email: heir.email.toUpperCase() } })).toMatchObject({ status: "applied" });
    await i.start(heir.email);
    expect(await signInRow(i, heir)).toBe("ok");
    expect(await i.xr("recover_owner", [heir.id, rid(), null])).toMatchObject({ status: "moved", from_user_id: first.id, to_user_id: heir.id });
    expect(await i.xq(`select email from users where id = $1`, [bystander.id])).toEqual([{ email: heir.email.toUpperCase() }]);
    expect(await movedDecisions(i)).toEqual([]);
  });
  it("no GOD act changes, deletes or inserts an owner-recovery-address-moved decision", async () => {
    i = await installation();
    const { holder } = i;
    const bystander = await i.signedIn("bystander");
    const heir = await signInOnly(i);
    await i.act(holder.id, "god_change", ["C-26"], "users", bystander.id, { p_fields: { email: heir.email } });
    await i.start(heir.email);
    await i.xr("recover_owner", [heir.id, rid(), null]);
    await i.xr("grant_god", [holder.id, heir.id, rid()]);
    const [{ id: decision }] = await i.xq<{ id: string }>(`select id from installation_decisions where method = 'owner-recovery-address-moved'`);
    expect(await i.refusal(() => i!.act(holder.id, "god_change", ["core:record_immutable", "C-26"], "installation_decisions", decision, { p_fields: { email: "x@example.test" } }))).toMatch(CANCEL);
    expect(await i.refusal(() => i!.act(holder.id, "god_delete", ["core:record_immutable", "C-26"], "installation_decisions", decision))).toMatch(CANCEL);
    // an insert inside any act's work, as the case of the other owner methods below does it
    await i.x.exec("begin");
    try {
      const act = randomUUID();
      await i.xq(`select set_config('cyberos.core_write', 'restore', true)`);
      await i.xq(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256,
                    state, applying_txid, approved_by, request_id)
                  values ($1, $2, 'holder:fixture', 'god_change', '{core:record_immutable,C-26}', 'installation_decisions', $3, $4, 's', encode(sha256('s'::bytea), 'hex'),
                    'applying', txid_current(), $2, $5)`, [act, holder.id, decision, "0".repeat(64), rid()]);
      await i.xq(`select set_config('cyberos.core_write', '', true)`);
      await i.xq(`select set_config('cyberos.god_act', $1, true)`, [act]);
      expect(await i.refusal(() => i!.xq(`insert into installation_decisions (method, actor_id, subject_user, email, request_id) values ('owner-recovery-address-moved', $1, $2, $3, $4)`,
        [holder.id, bystander.id, holder.email, rid()]))).toMatch(CANCEL);
    } finally { await i.x.exec("rollback"); }
    expect((await movedDecisions(i)).length).toBe(1);
  });

  // the review of 0177 by the drill (migration 0184): an S whom a holder's GOD change made S cancels the pending recovery, when the same change also moves the row's
  // effective_from to before the last first-owner decision, or gives the row a new id (the GOD record's entry then names no row)
  for (const fields of [{ effective_from: "2000-01-01T00:00:00+00:00" }, { id: "NEWID" }] as Array<Record<string, string>>) {
    it(`an S made by a GOD change of the current org_admins row that also changes ${Object.keys(fields)[0]} cannot cancel`, async () => {
      i = await installation();
      const { holder } = i;
      const [{ id: row }] = await i.xq<{ id: string }>(`select id from org_admins where effective_to is null`);
      const f = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v === "NEWID" ? randomUUID() : v]));
      expect(await i.act(holder.id, "god_change", ["core:range_ended_once", "god:not_owner"], "org_admins", row, { p_fields: { user_id: holder.id, ...f } }))
        .toMatchObject({ status: "applied" });
      expect(await i.owners()).toEqual([holder.id]);
      const started = await i.start(`someone@${DOMAIN}`);
      expect(await i.refusal(() => i!.cancel(holder.id, started.decision_id))).toMatch(CANCEL);
    });
  }
  // revision v0.30, R18 (Q18 A; ADR-016 point 2): the cancel's state counts every act entry on org_admins since the cut, other
  // than a god_read act, whatever row it names, so the first owner cannot cancel after a GOD change of an earlier row; the
  // operator's owner recovery is the way out. The handover's state (handover_keeps_owner_recovery) keeps the row exception, so
  // the first owner's handover still ends the pending recovery (AC-65)
  it("the first owner, S again by an owner recovery, cannot cancel after a GOD change of an earlier org_admins row; the first owner's handover ends the recovery", async () => {
    i = await installation();
    const { first, holder } = i;
    // the role by an act, then the recovery that names the first owner: a cut of the chain
    const p1 = await i.signedIn("p1");
    await i.act(holder.id, "hand_over_org_admin", ["god:not_owner", "channel:approval_needs_session"], "users", p1.id);
    await i.recovered(first, p1.id);
    await i.xr("grant_god", [holder.id, first.id, rid()]);
    // a GOD change of the row the act made, after the cut: that row is from before the cut
    const [{ id: earlier }] = await i.xq<{ id: string }>(`select id from org_admins where user_id = $1`, [p1.id]);
    expect(await i.act(holder.id, "god_change", ["core:range_ended_once", "god:not_owner"], "org_admins", earlier, { p_fields: { created_by: holder.id } }))
      .toMatchObject({ status: "applied", result: { status: "changed" } });
    const started = await i.start(`someone@${DOMAIN}`);
    expect(await i.refusal(() => i!.cancel(first.id, started.decision_id))).toMatch(CANCEL);
    // the handover with no act by the first owner ends the pending recovery: the row lived only before the cut
    const next = await i.signedIn("next");
    expect(await i.xr("hand_over_org_admin", [next.id, first.id, rid()])).toMatchObject({ status: "moved", to_user_id: next.id });
    expect(await i.xq(`select owner_recovery_decision_id as d from installation_settings`)).toEqual([{ d: null }]);
  });
  it("after a holder's god_read of the current org_admins row the first owner cancels, and the first owner's handover ends the recovery", async () => {
    i = await installation();
    const { first, holder } = i;
    const [{ id: row }] = await i.xq<{ id: string }>(`select id from org_admins where effective_to is null`);
    expect(await i.act(holder.id, "god_read", ["C-26"], "org_admins", row)).toMatchObject({ status: "applied" });
    expect(await i.xq(`select count(*)::int as n from god_record where entry_kind = 'act' and operation = 'god_read' and subject_kind = 'org_admins'`)).toEqual([{ n: 1 }]);
    const one = await i.start(`one@${DOMAIN}`);
    expect(await i.cancel(first.id, one.decision_id)).toMatchObject({ status: "cancelled", method: "owner-recovery-cancelled" });
    await i.start(`two@${DOMAIN}`);
    const next = await i.signedIn("next");
    expect(await i.xr("hand_over_org_admin", [next.id, first.id, rid()])).toMatchObject({ status: "moved", to_user_id: next.id });
    expect(await i.xq(`select owner_recovery_decision_id as d from installation_settings`)).toEqual([{ d: null }]);
  });
  it("two acts that move an ended org_admins row of the chain to before the cut leave the first owner's cancel refused (the hole of PRG-3592)", async () => {
    i = await installation();
    const { first, holder } = i;
    const next = await i.signedIn("next");
    await i.xr("hand_over_org_admin", [next.id, first.id, rid()]); await i.xr("hand_over_org_admin", [first.id, next.id, rid()]);
    const [{ id: ended }] = await i.xq<{ id: string }>(`select id from org_admins where user_id = $1`, [next.id]);
    expect(await i.act(holder.id, "god_change", ["core:range_ended_once", "god:not_owner"], "org_admins", ended, { p_fields: { created_by: holder.id } }))
      .toMatchObject({ status: "applied", result: { status: "changed" } });
    expect(await i.act(holder.id, "god_change", ["core:range_ended_once", "god:not_owner"], "org_admins", ended,
      { p_fields: { effective_from: "2000-01-01T00:00:00+00:00", effective_to: "2000-01-02T00:00:00+00:00" } }))
      .toMatchObject({ status: "applied", result: { status: "changed" } });
    expect(await i.xq(`select effective_to < (select max(decided_at) from installation_decisions where method = 'first-owner') as before from org_admins where id = $1`, [ended]))
      .toEqual([{ before: true }]);
    const started = await i.start(`someone@${DOMAIN}`);
    expect(await i.refusal(() => i!.cancel(first.id, started.decision_id))).toMatch(CANCEL);
  });

  it("a start by the operator does not reset the chain: a second command keeps the S who got the role by an act from cancelling", async () => {
    i = await installation();
    const { holder } = i;
    const p1 = await i.signedIn("p1");
    await i.act(holder.id, "hand_over_org_admin", ["god:not_owner", "channel:approval_needs_session"], "users", p1.id);
    const one = await i.start(`one@${DOMAIN}`);
    expect(await i.refusal(() => i!.cancel(p1.id, one.decision_id))).toMatch(CANCEL);
    const two = await i.start(`two@${DOMAIN}`);
    expect(two).toMatchObject({ status: "started", replaced: true });
    expect(await i.refusal(() => i!.cancel(p1.id, two.decision_id))).toMatch(CANCEL);
    expect(await i.xq(`select owner_recovery_decision_id as d from installation_settings`)).toEqual([{ d: two.decision_id }]);
  });

  it("a GOD change or insert of an owner-role decision row is refused with the cancel's code", async () => {
    i = await installation();
    const { first, holder } = i;
    const [{ id: firstOwner }] = await i.xq<{ id: string }>(`select id from installation_decisions where method = 'first-owner'`);
    // a change of the first owner's decision, with the codes that would let another decision change
    expect(await i.refusal(() => i!.act(holder.id, "god_change", ["core:record_immutable", "C-26"], "installation_decisions", firstOwner, { p_fields: { reason: "Changed" } }))).toMatch(CANCEL);
    // another decision changed into one of the owner's role: its method set to owner-recovery-sign-in
    const leaver = await i.signedIn("leaver");
    expect(await i.xr("end_admission", [leaver.id, "Left", first.id, rid()])).toMatchObject({ status: "ended" });
    const [{ id: ended }] = await i.xq<{ id: string }>(`select id from installation_decisions where method = 'admission-ended'`);
    expect(await i.refusal(() => i!.act(holder.id, "god_change", ["core:record_immutable", "C-26"], "installation_decisions", ended,
      { p_fields: { method: "owner-recovery-sign-in", reason: null, subject_user: null } }))).toMatch(CANCEL);
    // an insert: no operation of an act inserts a decision of the first owner or of the owner recovery, so a fixture act applying in
    // the transaction stands for one, as the restore writer writes one; the trigger refuses the insert inside any act's work
    for (const method of ["first-owner", "owner-recovery-started", "owner-recovery-cancelled", "owner-recovery-sign-in"]) {
      await i.x.exec("begin");
      try {
        const act = randomUUID();
        await i.xq(`select set_config('cyberos.core_write', 'restore', true)`);
        await i.xq(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256,
                      state, applying_txid, approved_by, request_id)
                    values ($1, $2, 'holder:fixture', 'god_change', '{core:record_immutable,C-26}', 'installation_decisions', $3, $4, 's', encode(sha256('s'::bytea), 'hex'),
                      'applying', txid_current(), $2, $5)`, [act, holder.id, firstOwner, "0".repeat(64), rid()]);
        await i.xq(`select set_config('cyberos.core_write', '', true)`);
        await i.xq(`select set_config('cyberos.god_act', $1, true)`, [act]);
        expect(await i.refusal(() => i!.xq(`insert into installation_decisions (method, actor_id, email, request_id) values ($1, $2, $3, $4)`,
          [method, holder.id, holder.email, rid()])), method).toMatch(CANCEL);
      } finally { await i.x.exec("rollback"); }
    }
    expect(await i.xq(`select method from installation_decisions order by decided_at, method`)).toEqual([{ method: "first-owner" }, { method: "admission-ended" }]);
  });

  it("a GOD change of a direction token's created_at is refused god:token_created_fixed, also when the act names the token's own code", async () => {
    i = await installation();
    const { first, holder } = i;
    const agent = (await i.xr("register_service_identity", [`agent-${randomUUID().slice(0, 8)}`, first.id, false, new Date(Date.now() + 30 * 86_400_000).toISOString(),
      (randomUUID() + randomUUID()).replace(/-/g, ""), first.id, rid()])).identity_id as string;
    // the token row as create_direction_token writes one (fixture data; the act on it is real)
    const [{ id: token }] = await i.xq<{ id: string }>(`insert into god_direction_tokens (token_sha256, identity, person, session_id, expires_at, request_id)
      values (encode(sha256(convert_to($1, 'UTF8')), 'hex'), $2, $3, 's-drill', now() + interval '1 day', $4) returning id`, [randomUUID(), agent, holder.id, rid()]);
    for (const codes of [["core:range_ended_once"], ["core:range_ended_once", "core:record_immutable", "C-26"]])
      expect(await i.refusal(() => i!.act(holder.id, "god_change", codes, "god_direction_tokens", token, { p_fields: { created_at: "2020-01-01T00:00:00+00:00" } })), codes.join())
        .toBe(`ERR_FORBIDDEN: [god:token_created_fixed] ${GOD_CODES.token_created_fixed.sentence}`);
    expect(await i.xq(`select created_at < now() - interval '1 day' as moved from god_direction_tokens where id = $1`, [token])).toEqual([{ moved: false }]);
  });

  it("a GOD change of S's users id fails on the foreign keys that name it (core:invariant), and S stays S; a GOD change or delete of a GOD record entry stays refused", async () => {
    i = await installation();
    const { first, holder } = i;
    expect(await i.refusal(() => i!.act(holder.id, "god_change", ["C-26", "core:record_immutable", "god:not_owner"], "users", first.id, { p_fields: { id: randomUUID() } })))
      .toMatch(/^ERR_CONFLICT: \[core:invariant\] This would break an internal invariant of the records, which no act changes: the foreign key \S+ of .+ does not hold after this change; nothing changed$/);
    expect(await i.owners()).toEqual([first.id]);
    expect(await i.xq(`select 1 as y from users where id = $1`, [first.id])).toEqual([{ y: 1 }]);
    const [{ seq }] = await i.xq<{ seq: string }>(`select seq::text as seq from god_record order by seq limit 1`);
    for (const op of ["god_change", "god_delete"])
      expect(await i.refusal(() => i!.act(holder.id, op, ["core:record_immutable"], "god_record", seq, op === "god_change" ? { p_fields: { statement: "x" } } : {})), op)
        .toMatch(/god_record is not one|\[god:god_record_append_only\]/);
  });
});

// owner01-review-lows R2#2 (REQ-OWN-01, one current owner): 0110 declares the index; this reads it back from the database under test,
// so a staging run finds a dropped, invalid or widened one, which the PGlite run cannot.
it("the unique index on the current owner is in the database under test, valid, on every current row", async () => {
  const { rows } = await db.query<{ indexdef: string; valid: boolean }>(`select p.indexdef, i.indisunique and i.indisvalid and i.indisready as valid from pg_indexes p
    join pg_class c on c.relname = p.indexname and c.relnamespace = 'public'::regnamespace join pg_index i on i.indexrelid = c.oid
    where p.schemaname = 'public' and p.tablename = 'org_admins' and p.indexname = 'org_admins_one_current'`);
  expect(rows).toEqual([{ indexdef: "CREATE UNIQUE INDEX org_admins_one_current ON public.org_admins USING btree ((true)) WHERE (effective_to IS NULL)", valid: true }]);
});
