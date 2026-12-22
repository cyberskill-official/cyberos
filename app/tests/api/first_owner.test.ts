// T-DIST01-02 deciding evidence, route part (AC-DIST-08; plan section 6 DIST-08; REQ-DIST-07; ADR-009 Decision 4).
// The real sign-in callback runs with the real @supabase/ssr and supabase-js clients; `fetch` is stubbed with the fake Supabase
// Auth of the harness, whose PKCE exchange is made to return the identity under test, and with a PostgREST stand-in that runs
// the callback's users upsert and rpc against PGlite with the real migrations (the rpc as service_role, as on the platform).
// The configured email's first verified sign-in lands on the admin page as S (where the first project is created); every
// other sign-in completes as before, unadmitted, and records nothing; a failing first-owner step never blocks the sign-in.
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { AUTH_COOKIE, FakeAuth, authEnv, cookieHeader, makeSession } from "./_harness";
import { asRole, open, type Db } from "../db";
import { GET as callback } from "@/app/auth/callback/route";
import { GET as signin } from "@/app/auth/signin/route";
// PGlite and a real empty Supabase database (remote mode, first-owner-real-db), as tests/first_owner.test.ts: Supabase Auth keeps
// one account per email, so remotely each case's sign-in of the configured email gets a configured email of its own (ownerEmail),
// and the one case that needs a second account of the configured email is PGlite only
const REMOTE = !!process.env.STAGING_DATABASE_URL;

const ORIGIN = "https://sdd.example.test";
let db: Db;
type Identity = { id: string; email: string; verified: boolean; anonymous?: boolean };
let next: Identity;
/** An rpc whose call the database runs but whose answer the network loses (502): a lost response (pr364-review-lows N10). */
let loseAnswerOf: string | null = null;

/** Fake Auth (harness) with its PKCE exchange answering `next`, plus PostgREST for the callback's users upsert and rpc. */
function stubNetwork() {
  const auth = new FakeAuth();
  const fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
    const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
    if (url.pathname === "/auth/v1/token" && url.searchParams.get("grant_type") === "pkce") {
      const s = makeSession(next.id, randomUUID());
      s.user = { ...s.user, email: next.email, email_confirmed_at: next.verified ? "2026-10-22T00:00:00Z" : null, is_anonymous: !!next.anonymous };
      return json(s);
    }
    if (url.pathname === "/rest/v1/users" && init?.method === "POST") {
      // PostgREST answers a broken unique key with 409 and the database's code and message
      try {
        for (const r of Array.isArray(body) ? body : [body])
          await db.query(`insert into users (id, email, display_name) values ($1, $2, $3) on conflict (id) do nothing`, [r.id, r.email, r.display_name]);
      } catch (e) {
        const err = e as { code?: string; message: string };
        if (err.code !== "23505") throw e;
        return json({ code: err.code, message: err.message, details: null, hint: null }, 409);
      }
      return new Response(null, { status: 201 });
    }
    const rpc = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(url.pathname);
    if (rpc) {
      const keys = Object.keys(body);
      try {
        const r = await asRole(db, "service_role", () => db.query<{ r: unknown }>(`select ${rpc[1]}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`, keys.map((k) => body[k])));
        if (rpc[1] === loseAnswerOf) return new Response("bad gateway", { status: 502 });
        return json(r.rows[0].r);
      } catch (e) { return json({ code: "P0001", message: (e as Error).message, details: null, hint: null }, 400); }
    }
    return auth.fetch(input, init);
  };
  vi.stubGlobal("fetch", fetch);
}

/** Remote mode: auth accounts a run cut short left behind (its afterAll never ran). Only these tests, tests/api/owner_handover.test.ts
 *  and tests/ui/owner_handover.test.ts make auth accounts on the subdomains of the synthetic domains (LSN-029): every address in
 *  tests/first_owner.test.ts and tests/api/first_owner.test.ts is on them, the two owner_handover files add a random part to theirs
 *  and delete them by id, and only addresses on these subdomains are deleted, so a fixed address never collides with a leftover on
 *  the next run. Remotely tests/modules_core_only.test.ts makes auth accounts too, on its own domain (core-only.example.test), and
 *  sweeps and deletes those itself. */
const LEFTOVER_AUTH = `delete from auth.users where email ilike '%@first-owner.example.test' or email ilike '%@first-owner.elsewhere.test'`;
const ids: string[] = [];
/** The configured email for a case's sign-in: the variant given on PGlite, a new configured email for this case alone remotely. */
async function ownerEmail(variant: string) {
  if (!REMOTE) return variant;
  const email = variant.replace("@", `.${randomUUID().slice(0, 8)}@`);   // the variant's casing: matching stays case-insensitive
  await db.query(`select set_first_owner_email($1)`, [email]);
  return email;
}
const restoreOwner = () => db.query(`select set_first_owner_email('owner@first-owner.example.test')`);
/** Supabase Auth's own record of the identity (the function reads verification from it, not from the request). */
async function identity(email: string, o: { verified?: boolean; anonymous?: boolean } = {}): Promise<Identity> {
  const id = randomUUID(); const verified = o.verified ?? true; ids.push(id);
  await db.query(`insert into auth.users (id, email, email_confirmed_at, is_anonymous) values ($1, $2, $3, $4)`, [id, email, verified ? new Date().toISOString() : null, !!o.anonymous]);
  await db.query(`insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'google')`,
    [`g-${id}`, id, JSON.stringify({ email, email_verified: verified })]);
  return { id, email, verified, anonymous: o.anonymous };
}
/** The browser's round trip: the sign-in route writes the PKCE verifier cookies, the provider returns to the callback with a code. */
async function signIn(who: Identity) {
  next = who; stubNetwork();
  const start = await signin(new Request(`${ORIGIN}/auth/signin`));
  const verifier = start.headers.getSetCookie().map((l) => l.split(";")[0])
    .map((p) => ({ name: p.slice(0, p.indexOf("=")), value: decodeURIComponent(p.slice(p.indexOf("=") + 1)) }))
    .filter((c) => c.name.startsWith(AUTH_COOKIE) && c.value);
  expect(verifier.length).toBeGreaterThan(0);
  const res = await callback(new Request(`${ORIGIN}/auth/callback?code=test-code`, { headers: { cookie: cookieHeader(verifier) } }));
  expect(res.status).toBe(307);
  return res.headers.get("location");
}
const recorded = async () => (await db.query<{ a: number; d: number; u: number }>(`select (select count(*)::int from org_admins) a,
  (select count(*)::int from installation_decisions) d, (select count(*)::int from users where admitted_at is not null) u`)).rows[0];

beforeAll(async () => {
  authEnv();
  db = await open();   // remote mode: the run's reset leaves no S, no decision and no settings row (tests/db.ts)
  if (REMOTE) await db.query(LEFTOVER_AUTH);
  if (!REMOTE) await db.exec(`create table if not exists auth.users (id uuid primary key, email text, email_confirmed_at timestamptz,
    is_anonymous boolean not null default false, role text default 'authenticated');
    create table if not exists auth.identities (id uuid primary key default gen_random_uuid(), provider_id text not null,
      user_id uuid not null references auth.users(id) on delete cascade, identity_data jsonb not null, provider text not null)`);
  await db.query(`select set_first_owner_email('owner@first-owner.example.test')`);
  process.env.GOOGLE_WORKSPACE_DOMAIN = "first-owner.example.test";   // these identities sign in from the configured Workspace domain
});
afterEach(() => vi.unstubAllGlobals());
afterAll(async () => {
  process.env.GOOGLE_WORKSPACE_DOMAIN = SAVED_DOMAIN;
  if (REMOTE && ids.length) await db.query(`delete from auth.users where id = any($1::uuid[])`, [ids]);
  await db?.close?.();
});
const SAVED_DOMAIN = process.env.GOOGLE_WORKSPACE_DOMAIN;

describe("AC-DIST-08 through the sign-in callback", () => {
  it("another email, an unverified email and an anonymous (non-person) identity sign in unadmitted and record nothing", async () => {
    const before = await recorded();
    try {
      for (const make of [() => identity("someone@first-owner.example.test"), async () => identity(await ownerEmail("owner@first-owner.example.test"), { verified: false }),
        async () => identity(await ownerEmail("Owner@first-owner.example.test"), { anonymous: true })]) {
        const who = await make();
        expect(await signIn(who)).toBe(`${ORIGIN}/`);
        expect((await db.query<{ admitted_at: string | null }>(`select admitted_at from users where id = $1`, [who.id])).rows[0]).toEqual({ admitted_at: null });
      }
      expect(await recorded()).toEqual(before);
    } finally { await restoreOwner(); }
  });

  // REC-AUDIT-005 db-gates-2#0: while no S exists, every refusal of the first-owner step is logged with its reason (never the email),
  // so the operator learns why the owner was not admitted; once an S exists ("closed") nothing is logged
  it("while no S exists, a refused first-owner step logs its reason, never the email", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await signIn(await identity("someone.else@first-owner.example.test"));
      await signIn(await identity(await ownerEmail("owNer@first-owner.example.test"), { verified: false }));
      const logged = errors.mock.calls.flat().join("\n");
      expect(logged).toMatch(/first-owner step refused: god:not_owner \(other-email\)/);
      expect(logged).toMatch(/first-owner step refused: god:not_owner \(unverified\)/);
      expect(logged).not.toMatch(/first-owner\.example\.test/);
    } finally { errors.mockRestore(); await restoreOwner(); }
  });

  // pr364-review-lows L4: a FIRST_OWNER_EMAIL that disagrees with the stored address, through the callback (configuredFirstOwner)
  it("a configured FIRST_OWNER_EMAIL that disagrees with the stored one is refused through the callback, logged, nothing recorded", async () => {
    const before = await recorded();
    const saved = process.env.FIRST_OWNER_EMAIL;
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const configured = await identity(await ownerEmail("oWNer@first-owner.example.test"));   // a casing no other case signs in with
      process.env.FIRST_OWNER_EMAIL = "someone.else@first-owner.example.test";
      expect(await signIn(configured)).toBe(`${ORIGIN}/`);
      const logged = errors.mock.calls.flat().join("\n");
      expect(logged).toMatch(/first-owner step refused: core:owner_email_misconfigured/);
      expect(logged).not.toMatch(/first-owner\.example\.test/);
    } finally {
      errors.mockRestore();
      Reflect.deleteProperty(process.env, "FIRST_OWNER_EMAIL");
      if (saved !== undefined) process.env.FIRST_OWNER_EMAIL = saved;
      await restoreOwner();
    }
    expect(await recorded()).toEqual(before);
  });

  it("a failing first-owner step (recovery in progress) leaves the sign-in working and records nothing", async () => {
    const before = await recorded();
    const configured = await identity(await ownerEmail("OWNER@first-owner.example.test"));   // configured before the window: the setter is a write too
    const op = await identity("op@first-owner.example.test");
    await db.query(`insert into users (id, email) values ($1, $2)`, [op.id, op.email]);
    await db.query(`insert into maintenance_windows (reason, started_by) values ('drill', $1)`, [op.id]);
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(await signIn(configured)).toBe(`${ORIGIN}/`);
      expect(errors.mock.calls.flat().join(" ")).toMatch(/first-owner step failed: \[core:maintenance\] A write is refused while a maintenance window is open: .* Recovery in progress/);   // the code and sentence first (0150)
    } finally {
      errors.mockRestore();
      await db.query(`update maintenance_windows set ended_at = now(), ended_by = started_by, end_reason = 'done' where ended_at is null`);
      await restoreOwner();
    }
    expect(await recorded()).toEqual(before);
  });

  let owner: Identity;
  it("the configured email's first verified sign-in (any case) is admitted as S, recorded, and lands on the admin page", async () => {
    const before = await recorded();
    owner = await identity("Owner@first-owner.Example.Test");
    expect(await signIn(owner)).toBe(`${ORIGIN}/admin`);
    expect((await db.query<{ ok: boolean }>(`select is_org_admin($1) and is_admitted($1) as ok`, [owner.id])).rows[0].ok).toBe(true);
    const d = (await db.query<{ method: string; actor_id: string; decided_at: string }>(`select method, actor_id, decided_at from installation_decisions`)).rows;
    expect(d).toHaveLength(1); expect(d[0]).toMatchObject({ method: "first-owner", actor_id: owner.id }); expect(d[0].decided_at).toBeTruthy();
    expect(await recorded()).toEqual({ a: before.a + 1, d: 1, u: before.u + 1 });
  });

  it("any later sign-in, the owner's own or another verified sign-in of the configured email, is refused and records nothing", async () => {
    const before = await recorded();
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    try { expect(await signIn(owner)).toBe(`${ORIGIN}/`); } finally { errors.mockRestore(); }
    expect(errors.mock.calls.flat().join(" ")).not.toMatch(/first-owner step refused/);   // "closed" is the normal path: not logged (db-gates-2#0)
    if (!REMOTE) {   // a second account of the configured email exists only on PGlite: Supabase Auth keeps one account per email
      const twin = await identity("owner@first-owner.EXAMPLE.TEST");
      expect(await signIn(twin)).toBe(`${ORIGIN}/`);
      expect((await db.query<{ ok: boolean }>(`select is_org_admin($1) as ok`, [twin.id])).rows[0].ok).toBe(false);
    }
    expect(await recorded()).toEqual(before);
  });

  // pr364-review-lows N10: the step ran but its answer was lost; the callback reads the role once more, and S lands on the admin page
  it("a first-owner answer lost on the way back: S lands on the admin page all the same; anyone else on /", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    loseAnswerOf = "first_owner";
    try {
      expect(await signIn(owner)).toBe(`${ORIGIN}/admin`);
      expect(await signIn(await identity("not.owner@first-owner.example.test"))).toBe(`${ORIGIN}/`);
      expect(errors.mock.calls.flat().join(" ")).toMatch(/first-owner step failed/);
    } finally { loseAnswerOf = null; errors.mockRestore(); }
  });

});

describe("the sign-in domain is enforced at the callback (PR #361 review low 4; hd is only a hint to Google)", () => {
  it("an account outside GOOGLE_WORKSPACE_DOMAIN is signed out before any users row, and is never the first owner", async () => {
    const before = await recorded();
    const who = await identity("owner@first-owner.elsewhere.test");
    expect(await signIn(who)).toBe(`${ORIGIN}/?signin=wrong-domain`);
    expect((await db.query<{ n: number }>(`select count(*)::int n from users where id = $1`, [who.id])).rows[0].n).toBe(0);
    expect(await recorded()).toEqual(before);
  });
});

// T-OWNER01-02 (REQ-DIST-15, AC-65; plan section 6 row 65; migration 0111), callback part: with an S present and an owner recovery
// pending (recorded as the installer's command records it), the callback offers the recovered sign-in before the ordinary step. The
// named person's verified Google-only sign-in lands on the admin page as the only S, admitted, with a decision; their second sign-in
// and every sign-in the owner recovery does not name get the answer any other sign-in gets and change nothing; nothing logged names
// an email; the first-owner step stays refused.
describe("AC-65 the recovered sign-in through the callback", () => {
  const unique = (name: string) => `${name}.${randomUUID().slice(0, 8)}@first-owner.example.test`;
  const start = async (email: string) => (await db.query<{ r: { status: string } }>(`select start_owner_recovery($1, 'Pat Operator', 'The owner left', $2) as r`, [email, randomUUID()])).rows[0].r;
  const owners = async () => (await db.query<{ user_id: string }>(`select user_id from org_admins where effective_to is null`)).rows.map((r) => r.user_id);
  beforeAll(async () => { if (!REMOTE) await db.exec(`alter table auth.users add column if not exists encrypted_password text`); });

  it("a sign-in the pending owner recovery does not name: the same answer as any other sign-in, nothing changed, no email logged", async () => {
    const baseline = await signIn(await identity(unique("plain")));   // no owner recovery pending: the ordinary answer
    expect(baseline).toBe(`${ORIGIN}/`);
    const s = await owners();
    const cases: Array<[string, () => Promise<{ named: string; who: Identity }>]> = [
      ["another email", async () => ({ named: unique("named"), who: await identity(unique("someone")) })],
      ["an unverified email", async () => { const e = unique("unverified"); return { named: e, who: await identity(e, { verified: false }) }; }],
      ["an account with a password", async () => {
        const e = unique("password"); const who = await identity(e);
        await db.query(`update auth.users set encrypted_password = $2 where id = $1`, [who.id, "$2a$10$" + "x".repeat(53)]);
        return { named: e, who }; }],
      ["an account with a non-Google identity", async () => {
        const e = unique("linked"); const who = await identity(e);
        await db.query(`insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'email')`, [`e-${who.id}`, who.id, JSON.stringify({ email: e, email_verified: true })]);
        return { named: e, who }; }],
    ];
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      for (const [what, make] of cases) {
        const { named, who } = await make();
        expect((await start(named)).status, what).toBe("started");
        const before = await recorded();
        expect(await signIn(who), what).toBe(baseline);
        expect(await recorded(), what).toEqual(before);
        expect((await db.query<{ admitted_at: string | null }>(`select admitted_at from users where id = $1`, [who.id])).rows[0], what).toEqual({ admitted_at: null });
      }
      expect(errors.mock.calls.flat().join("\n")).not.toMatch(/first-owner\.example\.test|owner recovery/);
    } finally { errors.mockRestore(); }
    expect(await owners()).toEqual(s);
  });

  it("the named person's verified sign-in lands on the admin page as the only S, admitted, with a decision; a second sign-in changes nothing; the first-owner step stays refused", async () => {
    const [former] = await owners();
    const heir = await identity(unique("heir"));
    await start(heir.email);
    const before = await recorded();
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    try { expect(await signIn(heir)).toBe(`${ORIGIN}/admin`); } finally { errors.mockRestore(); }
    expect(errors.mock.calls.flat().join("\n")).not.toMatch(/first-owner\.example\.test/);
    expect(await owners()).toEqual([heir.id]);
    expect((await db.query<{ ok: boolean }>(`select is_admitted($1) and not is_org_admin($2) as ok`, [heir.id, former])).rows[0].ok).toBe(true);
    const d = (await db.query<{ method: string; actor_id: string; email: string }>(`select method, actor_id, email from installation_decisions where method = 'owner-recovery-sign-in'`)).rows;
    expect(d).toEqual([{ method: "owner-recovery-sign-in", actor_id: heir.id, email: heir.email }]);
    expect(await recorded()).toEqual({ a: before.a + 1, d: before.d + 1, u: before.u + 1 });
    const after = await recorded();
    expect(await signIn(heir)).toBe(`${ORIGIN}/`);   // a second sign-in: the ordinary answer, nothing changed
    expect(await recorded()).toEqual(after);
    expect((await db.query<{ r: { status: string; reason: string } }>(`select first_owner($1, $2) as r`, [heir.id, randomUUID()])).rows[0].r).toEqual({ status: "refused", reason: "god:not_owner", cause: "closed" });
  });

  // the review of ea4d103c1, M-1 (revision v0.30, R22; migration 0203): another users row holds the address that the pending
  // recovery names. (a) An act gave the address to another person before the start; (b) an act changed the id of the named
  // person's users row. The users upsert fails on users_email_key; the callback calls recover_owner, which moves the address in its
  // one act. The drill makes both states by real GOD acts (tests/first_owner.test.ts); here the rows are written as those acts
  // leave them.
  for (const [what, other] of [
    ["another person's row (a)", async (email: string) => { const o = await identity(unique("bystander")); await db.query(`insert into users (id, email) values ($1, $2)`, [o.id, email]); return { id: o.id, after: o.email }; }],
    ["a row with a changed id (b)", async (email: string) => { const id = randomUUID(); await db.query(`insert into users (id, email) values ($1, $2)`, [id, email]); return { id, after: `moved-${id}@invalid` }; }],
  ] as const) {
    it(`the named person's sign-in while ${what} holds the address: the row is made, the person lands on the admin page as the only S`, async () => {
      const heir = await identity(unique("Heir"));   // capitals in the address: the row holds it as the sign-in gives it, so it blocks
      const o = await other(heir.email);
      await start(heir.email);
      const errors = vi.spyOn(console, "error").mockImplementation(() => {});
      try { expect(await signIn(heir)).toBe(`${ORIGIN}/admin`); } finally { errors.mockRestore(); }
      expect(errors.mock.calls.flat().join("\n")).not.toMatch(/first-owner\.example\.test/);
      expect(await owners()).toEqual([heir.id]);
      expect((await db.query<{ email: string }>(`select email from users where id = $1`, [o.id])).rows).toEqual([{ email: o.after }]);
      expect((await db.query<{ ok: boolean }>(`select is_admitted($1) as ok`, [heir.id])).rows[0].ok).toBe(true);
      // one decision names the moved row
      expect((await db.query(`select actor_id, subject_user from installation_decisions where method = 'owner-recovery-address-moved' and subject_user = $1`, [o.id])).rows)
        .toEqual([{ actor_id: heir.id, subject_user: o.id }]);
    });
  }
  it("another person's sign-in whose address another users row holds, with no recovery for it: the sign-in fails as before, nothing changes", async () => {
    const someone = await identity(unique("someone"));
    const id = randomUUID(); await db.query(`insert into users (id, email) values ($1, $2)`, [id, someone.email]);
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    try { expect(await signIn(someone)).toBe(`${ORIGIN}/?signin=users-row-failed`); } finally { errors.mockRestore(); }
    expect((await db.query<{ email: string }>(`select email from users where id = $1`, [id])).rows).toEqual([{ email: someone.email }]);
    expect((await db.query<{ n: number }>(`select count(*)::int as n from users where id = $1`, [someone.id])).rows[0].n).toBe(0);
  });
});
