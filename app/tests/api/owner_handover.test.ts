// T-OWNER01-01 deciding evidence, route part (AC-64; plan section 6 row 64; REQ-DIST-14; migration 0110). POST
// /api/v1/admin/owner/handover runs the real route against PGlite with the real migrations: the current S hands the owner role to
// an admitted person whose account passes the first owner's identity checks; afterwards that person is the only S and the former
// owner is refused the admit, grant-override and handover routes while staying admitted; every refusal (a non-S, oneself, a person
// not admitted, a password, another identity, an unverified Google identity or one for another address, an AI or service
// identity) names its state in `reason` and changes nothing; memberships, approvers, evidence reviewers and override holders stay.
// Supabase provides auth.users and auth.identities; PGlite gets the stand-in tests/first_owner.test.ts uses.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, req, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as handover } from "@/app/api/v1/admin/owner/handover/route";
import { POST as admit } from "@/app/api/v1/admin/users/route";
import { POST as grants } from "@/app/api/v1/admin/god/grants/route";
import { HANDOVER_REFUSALS } from "@/domain/membership";

const REMOTE = !!process.env.STAGING_DATABASE_URL;
const rid = () => randomUUID();
const HANDOVER_NOT_OWNER = "Only the organization owner hands over the organization owner's role, also not by a GOD act.";
const q = (sql: string, params: unknown[] = []) => state.db!.query<Record<string, unknown>>(sql, params);
const ids: string[] = [];
const unique = (name: string) => `${name}.${randomUUID().slice(0, 8)}@first-owner.example.test`;

/** A signed-up person: the auth account Supabase Auth keeps, its Google identity, and the users row (admitted unless said). */
async function person(name: string, o: { admitted?: boolean; verified?: boolean; identityEmail?: string; role?: string; anonymous?: boolean } = {}) {
  const id = randomUUID(); const email = unique(name); ids.push(id);
  await q(`insert into auth.users (id, email, email_confirmed_at, is_anonymous, role) values ($1, $2, $3, $4, $5)`,
    [id, email, o.verified === false ? null : new Date().toISOString(), o.anonymous ?? false, o.role ?? "authenticated"]);
  await q(`insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'google')`,
    [`g-${id}`, id, JSON.stringify({ email: o.identityEmail ?? email, email_verified: o.verified !== false })]);
  await q(`insert into users (id, email, admitted_at) values ($1, $2, ${o.admitted === false ? "null" : "now()"})`, [id, email]);
  return id;
}
/** Every row a handover may write or must leave alone. */
async function world() {
  const all = async (sql: string) => (await q(sql)).rows;
  return {
    owners: await all(`select * from org_admins order by effective_from, id`),
    decisions: await all(`select * from installation_decisions order by decided_at, id`),
    users: await all(`select id, email, admitted_at, admitted_by from users order by id`),
    memberships: await all(`select * from memberships order by id`),
    approvers: await all(`select * from approver_assignments order by id`),
    reviewers: await all(`select * from evidence_reviewer_designations order by id`),
    god: await all(`select * from god_holders order by id`),
  };
}
const post = (body: unknown) => res(handover(req("POST", body)));

beforeAll(async () => {
  await boot();   // Stephen is S, approver and member of the project; demo is a member; pending is not admitted
  if (!REMOTE) await state.db!.exec(`
    create table if not exists auth.users (id uuid primary key, email text, email_confirmed_at timestamptz,
      is_anonymous boolean not null default false, role text default 'authenticated', encrypted_password text);
    create table if not exists auth.identities (id uuid primary key default gen_random_uuid(), provider_id text not null,
      user_id uuid not null references auth.users(id) on delete cascade, identity_data jsonb not null, provider text not null)`);
});
afterAll(async () => { if (REMOTE && ids.length) await q(`delete from auth.users where id = any($1::uuid[])`, [ids]); });

describe("AC-64 the handover route", () => {
  let heir: string;

  it("refused and nothing changed: signed out, a bad body, a non-S, oneself, not admitted, a password, another identity, unverified, another address, an AI or service identity", async () => {
    heir = await person("heir");
    const pw = await person("password"); await q(`update auth.users set encrypted_password = $2 where id = $1`, [pw, "$2a$10$" + "x".repeat(53)]);
    const linked = await person("linked");
    await q(`insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'email')`, [`e-${linked}`, linked, JSON.stringify({ email: "x@first-owner.example.test", email_verified: true })]);
    const service = randomUUID(); ids.push(service);
    await q(`insert into users (id, email, admitted_at) values ($1, $2, now())`, [service, unique("agent")]);
    const cases: Array<[string, string, string, number, string]> = [
      ["a non-S", U.demo, heir, 403, "god:not_owner"],
      ["oneself", U.stephen, U.stephen, 422, "self"],
      ["a person not admitted", U.stephen, await person("waiting", { admitted: false }), 422, "not-admitted"],
      ["an account with a password", U.stephen, pw, 422, "other-identity"],
      ["an account with a non-Google identity", U.stephen, linked, 422, "other-identity"],
      ["an unverified Google identity", U.stephen, await person("unverified", { verified: false }), 422, "unverified"],
      ["a Google identity for another address", U.stephen, await person("changed", { identityEmail: unique("elsewhere") }), 422, "unverified"],
      ["a service identity (no sign-in)", U.stephen, service, 422, "not-a-person"],
      ["a service role account", U.stephen, await person("svc", { role: "service_role" }), 422, "not-a-person"],
    ];
    const before = await world();
    for (const [what, actor, to, status, reason] of cases) {
      as(actor);
      const r = await post({ userId: to, requestId: rid() });
      expect(r.status, what).toBe(status);
      // anyone but S: god:not_owner, raised, never set aside (DEC-370 B1, B3; T-GOD02-04a review round 1, H3)
      const message = status === 403 ? `[god:not_owner] ${HANDOVER_NOT_OWNER}` : HANDOVER_REFUSALS[reason as keyof typeof HANDOVER_REFUSALS];
      // each other refusal is a cause of god:not_owner: who becomes S (T-GOD02-04c, DEC-403)
      expect(r.body, what).toEqual(status === 403 ? { error: "FORBIDDEN", reason, message } : { error: "UNPROCESSABLE", reason: "god:not_owner", cause: reason, message });
    }
    as(null); expect((await post({ userId: heir, requestId: rid() })).status).toBe(401);
    as(U.stephen); expect((await post({ userId: "nope", requestId: rid() })).status).toBe(422);
    expect(await world()).toEqual(before);
  });

  it("S hands over to an admitted person: the only S after, the former row ended at that time, the decision; roles and override holders unchanged", async () => {
    as(U.stephen);
    expect((await res(grants(req("POST", { userId: U.stephen, requestId: rid() })))).status).toBe(201);   // S holds the override right
    await q(`select designate_evidence_reviewer($1, $2, $3, $4)`, [state.project, U.demo, U.stephen, rid()]);
    const before = await world(); const formerRow = before.owners.find((o) => o.effective_to === null)!;
    const requestId = rid();
    const r = await post({ userId: heir, requestId });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ status: "moved", method: "handover", from_user_id: U.stephen, to_user_id: heir });
    const after = await world();
    const current = after.owners.filter((o) => o.effective_to === null);
    expect(current.map((o) => o.user_id)).toEqual([heir]);
    const at = (v: unknown) => new Date(String(v instanceof Date ? v.toISOString() : v)).toISOString();
    const ended = after.owners.find((o) => o.id === formerRow.id)!;
    expect(at(ended.effective_to)).toBe(at(r.body.decided_at));
    expect({ ...ended, effective_to: null }).toEqual(formerRow);
    expect(at(current[0].effective_from)).toBe(at(r.body.decided_at));
    const email = (await q(`select email from users where id = $1`, [heir])).rows[0].email;
    expect(after.decisions.slice(before.decisions.length)).toEqual([expect.objectContaining({ id: r.body.decision_id, method: "handover", actor_id: U.stephen, email, request_id: requestId })]);
    expect(at(after.decisions.at(-1)!.decided_at)).toBe(at(r.body.decided_at));
    for (const k of ["users", "memberships", "approvers", "reviewers", "god"] as const) expect(after[k], k).toEqual(before[k]);
    expect(after.god.filter((g) => g.effective_to === null).map((g) => g.user_id)).toEqual([U.stephen]);   // the former owner keeps it (DEC-262)
    // a retry of the same request replays the answer and records nothing
    const again = await post({ userId: heir, requestId });
    expect(again).toEqual(r);
    expect(await world()).toEqual(after);
  });

  it("the former owner is refused admitting, granting the override right and handing over, and stays admitted", async () => {
    as(U.stephen);
    const before = await world();
    expect((await res(admit(req("POST", { userId: U.pending, email: "pending@example.test", requestId: rid() })))).status).toBe(403);
    expect((await res(grants(req("POST", { userId: U.demo, requestId: rid() })))).status).toBe(403);
    const h = await post({ userId: U.demo, requestId: rid() });
    expect(h.status).toBe(403); expect(h.body.reason).toBe("god:not_owner");
    expect(await world()).toEqual(before);
    expect((await q(`select is_admitted($1) as a`, [U.stephen])).rows[0].a).toBe(true);
  });

  it("two handovers by the same S sent together run one after the other through the harness: the first succeeds, the second is refused", async () => {
    // the new owner, handing over twice. The harness queues its database calls in either mode (PGlite or the staging branch), so the
    // two run in turn and this is no race; the real-Postgres race, two sessions, is tests/first_owner.test.ts:549 (review round 9, L3)
    as(heir);
    const a = await person("next.a"); const b = await person("next.b");
    const rs = await Promise.all([post({ userId: a, requestId: rid() }), post({ userId: b, requestId: rid() })]);
    expect(rs.map((r) => r.status).sort()).toEqual([200, 403]);
    expect(rs.find((r) => r.status === 403)!.body.reason).toBe("god:not_owner");
    expect((await q(`select count(*)::int as n from org_admins where effective_to is null`)).rows[0].n).toBe(1);
  });

  it("a second current S row is refused by the index over all current rows", async () => {
    await expect(q(`insert into org_admins (user_id, created_by) values ($1, $1)`, [U.demo])).rejects.toThrow(/org_admins_one_current/);
  });
});
