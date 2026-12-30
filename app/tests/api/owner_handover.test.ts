// T-OWNER01-01 deciding evidence, route part (AC-64; plan section 6 row 64; REQ-DIST-14; migration 0110). POST
// /api/v1/admin/owner/handover runs the real route against PGlite with the real migrations: the current S hands the owner role to
// an admitted person whose account passes the first owner's identity checks; afterwards that person is the only S and the former
// owner is refused the admit, grant-override and handover routes while staying admitted; every refusal (a non-S, oneself, a person
// not admitted, a password, another identity, an unverified Google identity or one for another address, an AI or service
// identity) names its state in `reason` and changes nothing; memberships, approvers, evidence reviewers and override holders stay.
// Supabase provides auth.users and auth.identities; PGlite gets the stand-in tests/first_owner.test.ts uses.
// T-OWNER01-03 (ADR-015 point 2): the owner lock. A static part reads each database function; a part in one session runs the acts one
// after the other; the part in two sessions needs a real Postgres.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { withSessionCode } from "../_session_code";
import { randomUUID } from "node:crypto";
import { writeSync } from "node:fs";
import { boot, as, req, res, state, serverMock } from "./_harness";
import { U, withSessions, type Session } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as handover } from "@/app/api/v1/admin/owner/handover/route";
import { POST as admit } from "@/app/api/v1/admin/users/route";
import { POST as grants } from "@/app/api/v1/admin/god/grants/route";
import { HANDOVER_REFUSALS } from "@/domain/membership";
import { fromPostgres, type DomainError } from "@/domain/errors";
import { refusalSentence } from "@/ui/refusal";
import { callGraph, dynamicRead, ownerLockReport, reach, tokens, writers, type Fn } from "../_owner_lock";

const REMOTE = !!process.env.STAGING_DATABASE_URL;
const rid = () => randomUUID();
const HANDOVER_NOT_OWNER = "Only the organization owner hands over the organization owner's role.";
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

/** The database functions with their bodies, from the database under test. */
async function functions(): Promise<Fn[]> {
  return (await q(`select p.proname as name, p.prosrc as src, p.prorettype in ('trigger'::regtype, 'event_trigger'::regtype) as trigger,
      has_function_privilege('service_role', p.oid, 'EXECUTE') as service
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_language l on l.oid = p.prolang
    where n.nspname = 'public' and p.prokind = 'f' and l.lanname in ('sql', 'plpgsql') order by 1`)).rows as unknown as Fn[];
}
/** The functions that write with no owner lock, because they read no owner (manifest of revision v0.37, R4, point 7), and
 *  export_snapshot, which writes nothing: its dynamic SQL is a read, so it takes only the maintenance half. */
const NO_OWNER_LOCK = ["connector_held_job", "export_snapshot", "own_upload", "resolve_paired_credential", "staged_attachment"];

/** The functions that make a check with no lock before their first lock, each with the codes that it refuses there (tasks T-OWNER01-03,
 *  revisions v0.38 and v0.39). This is the whole list. An answer with nothing to change has no code. approve_god_act also refuses a
 *  channel that names no used act, which reads no record, and set_maintenance each channel but the session (T-CH01-07); god_act_usable_codes refuses a used act that is not usable. */
const CHECKS_BEFORE_LOCK: Record<string, string[]> = {
  approve_god_act: ["channel:approval_needs_session", "god:not_act_party", "god_act_usable_codes"],
  first_owner: [],
  propose_god_act: ["god:direction_missing", "god:not_god_holder"],
  recover_owner: [],
  set_maintenance: ["channel:approval_needs_session", "core:not_owner"],
};
const CHECK_BEFORE_LOCK = Object.keys(CHECKS_BEFORE_LOCK);

describe("AC-64 the owner lock comes first on each path (T-OWNER01-03; ADR-015 point 2)", () => {
  it("the path reader finds a lock, a write or an owner read before the owner lock, also in one branch and through a helper", () => {
    const f = (name: string, src: string): Fn => ({ name, src, trigger: false, service: true });
    const base = [f("is_org_admin", "select exists (select 1 from org_admins)"), f("owner_lock", "begin perform pg_advisory_xact_lock(1); end"),
      f("maintenance_guard", "begin lock table maintenance_windows in row share mode; perform owner_lock(p); end"), f("helper", "begin return is_org_admin(p); end")];
    const early = (src: string) => { const r = ownerLockReport([...base, f("x", src)]).get("x")!; return r.early.length + r.unlocked.length > 0; };
    expect(early("begin perform maintenance_guard(); if not is_org_admin(p) then raise exception 'x'; end if; end")).toBe(false);
    expect(early("begin perform owner_lock(); select 1 from users for update; end")).toBe(false);
    expect(early("begin if not is_org_admin(p) then raise exception 'x'; end if; perform owner_lock(); end")).toBe(true);
    expect(early("begin if helper(p) then null; end if; perform maintenance_guard(); end")).toBe(true);
    expect(early("declare v boolean := helper(p); begin perform maintenance_guard(); end")).toBe(true);
    expect(early("begin select 1 from users for update; perform owner_lock(); end")).toBe(true);
    expect(early("begin lock table installation_settings in exclusive mode; perform owner_lock(true); end")).toBe(true);
    expect(early("begin if a then perform maintenance_guard(); end if; update users set email = 'x'; end")).toBe(true);
    expect(early("begin if a then perform maintenance_guard(); else return; end if; update users set email = 'x'; end")).toBe(false);
    expect(early("begin if a then perform maintenance_guard(); else perform owner_lock(); end if; update users set email = 'x'; end")).toBe(false);
    expect(early("begin loop perform owner_lock(); end loop; end")).toBe(false);
    expect(early("begin for r in select 1 loop perform owner_lock(); end loop; delete from users; end")).toBe(true);
    const report = (src: string) => ownerLockReport([...base, f("x", src)]).get("x")!;
    expect(report("begin perform owner_lock(); perform maintenance_guard(true); end").upgrade).toHaveLength(1);
    expect(report("begin perform maintenance_guard(true); perform owner_lock(); end").upgrade).toEqual([]);
    expect(report("begin perform owner_lock(); lock table maintenance_windows in exclusive mode; end").late).toHaveLength(1);
    // a check with no lock is not a lock or a write, and EXCLUSIVE of the window's lock never comes after ROW SHARE
    expect(report("begin if not is_org_admin(p) then raise exception 'x'; end if; perform owner_lock(); end")).toMatchObject({ early: [], unlocked: [expect.any(String)] });
    expect(report("begin if a then update users set email = 'x'; end if; perform owner_lock(); end")).toMatchObject({ early: [expect.any(String)], unlocked: [] });
    expect(report("begin lock table maintenance_windows in row share mode; lock table maintenance_windows in exclusive mode; end").upgrade).toHaveLength(1);
    expect(report("begin if a then lock table maintenance_windows in exclusive mode; else lock table maintenance_windows in row share mode; end if; perform maintenance_guard(); end").upgrade).toEqual([]);
    // a lock on one branch, in the function or in a function that it calls (review of 31e0bb8fd, M-1)
    const mode = (m: string) => `lock table maintenance_windows in ${m} mode;`;
    const of = (src: string) => ownerLockReport([...base, f("window_on_one_branch", `begin if a then ${mode("row share")} end if; end`),
      f("exclusive_on_one_branch", `begin if a then ${mode("exclusive")} end if; end`), f("x", src)]).get("x")!;
    expect(of(`begin if a then perform owner_lock(); end if; ${mode("row share")} end`).late).toHaveLength(1);
    expect(of("begin perform owner_lock(); perform window_on_one_branch(); end").late).toHaveLength(1);
    expect(of(`begin if a then perform maintenance_guard(); end if; ${mode("exclusive")} end`).upgrade).toHaveLength(1);
    expect(of("begin perform maintenance_guard(); perform exclusive_on_one_branch(); end").upgrade).toHaveLength(1);
    // no path has the owner lock without the window's lock here, so nothing is late
    expect(of(`begin if a then perform maintenance_guard(); end if; ${mode("row share")} end`)).toMatchObject({ late: [], upgrade: [] });
    expect(of(`begin if a then perform owner_lock(); return; end if; ${mode("exclusive")} end`)).toMatchObject({ late: [], upgrade: [] });
    // labels, the second round of a loop, exit and continue (review of 02ea85ec9, L-1)
    const loop = (body: string, rest = "") => of(`begin for r in select 1 loop ${body} end loop; ${rest} end`);
    const write = "insert into users values (1);";
    expect(of(`begin <<l>> for r in select 1 loop perform helper(); end loop; ${write} end`).early).toHaveLength(1);
    expect(of(`begin <<l>> for r in select 1 loop perform helper(); end loop l; ${write} end`).early).toHaveLength(1);
    expect(loop(`if a then ${mode("row share")} end if; perform owner_lock();`).late).toHaveLength(1);
    expect(loop("if a then perform owner_lock(true); end if; perform owner_lock();").upgrade).toHaveLength(1);
    expect(of(`begin loop exit when a; perform maintenance_guard(); end loop; ${write} end`).early).toHaveLength(1);
    expect(of(`begin loop if a then exit; end if; perform maintenance_guard(); end loop; ${write} end`).early).toHaveLength(1);
    expect(of(`begin loop perform maintenance_guard(); exit when a; end loop; ${write} end`)).toMatchObject({ early: [], late: [], upgrade: [] });
    expect(loop(`if a then continue; end if; perform maintenance_guard(); ${write}`).early).toEqual([]);
    expect(loop("if a then continue; end if; perform maintenance_guard();", write).early).toHaveLength(1);
    expect(of(`begin <<l>> begin if a then exit l; end if; perform maintenance_guard(); end; ${write} end`).early).toHaveLength(1);
    expect(of(`begin <<l>> declare v int; begin if a then exit l; end if; raise exception 'x'; end l; perform maintenance_guard(); ${write} end`).early).toEqual([]);
    for (const level of ["notice", "warning", "info", "log", "debug"]) expect(of(`begin raise ${level} 'x'; ${write} end`).early, level).toHaveLength(1);   // the body goes on
    for (const end of ["raise exception 'x';", "raise 'x';", "raise;"]) expect(of(`begin ${end} ${write} end`).early, end).toEqual([]);
    // a body that the reader cannot read to its last word is an error, never a pass
    for (const src of [`begin null; end x; end; ${write} end`, "begin if a then null; end; end", "begin loop null; end if; end", "begin exit x; end", "begin null;"])
      expect(() => of(src), src).toThrow(/^the path reader cannot read x: /);
  });

  it("no database function that writes takes a lock, writes or reads the owner before the owner lock, on any path; only the five functions of the list check with no lock", async () => {
    const fns = await functions(); const report = ownerLockReport(fns); const writes = writers(fns);
    const roots = [...new Set(fns.filter((f) => f.service && !f.trigger && writes.has(f.name)).map((f) => f.name))];
    expect(roots.length).toBeGreaterThan(100);
    expect(roots.filter((n) => !NO_OWNER_LOCK.includes(n) && report.get(n)!.early.length).map((n) => `${n}: ${report.get(n)!.early[0]}`)).toEqual([]);
    expect(roots.filter((n) => !NO_OWNER_LOCK.includes(n) && report.get(n)!.unlocked.length).sort()).toEqual(CHECK_BEFORE_LOCK);
    // the functions with no owner lock do not ask if a person is the owner, directly or through a helper. (connector_held_job reads
    // if an agent holds GOD; it makes no act of the owner.)
    const g = callGraph(fns);
    expect(NO_OWNER_LOCK.filter((n) => reach(g, n).has("is_org_admin"))).toEqual([]);
  });

  it("each function of the list refuses with no lock only the callers that the list names (revision v0.39: also an agent with no valid direction token)", async () => {
    const fns = await functions();
    for (const [name, codes] of Object.entries(CHECKS_BEFORE_LOCK)) {
      const src = fns.find((f) => f.name === name)!.src.replace(/--.*$/gm, "");
      const lock = src.search(/lock table|owner_lock\(|maintenance_guard\(/); expect(lock, name).toBeGreaterThan(0);
      expect([...new Set([...src.slice(0, lock).matchAll(/raise exception '[^']*?\[([\w:-]+)\]|\b(god_act_usable_codes)\(/g)].map((m) => m[1] ?? m[2]))].sort(), name).toEqual(codes);
    }
    // under the locks, propose_god_act makes the check of the direction token right after its check of a current GOD holder, so the two orders agree
    const src = fns.find((f) => f.name === "propose_god_act")!.src.replace(/--.*$/gm, ""); const locked = src.slice(src.indexOf("owner_lock("));
    expect([...locked.matchAll(/\[([\w:-]+)\]/g)].slice(0, 5).map((m) => m[1])).toEqual(["god:not_god_holder", "core:input_shape", "god:direction_missing", "god:direction_missing", "core:input_shape"]);
  });

  it("no function asks for the exclusive mode when it has the shared mode; each table lock of the owner has the exclusive mode just before it", async () => {
    const fns = await functions(); const report = ownerLockReport(fns);
    expect([...report].filter(([, r]) => r.upgrade.length).map(([n, r]) => `${n}: ${r.upgrade[0]}`)).toEqual([]);
    const locks = fns.filter((f) => /lock table installation_settings/i.test(f.src));
    expect(locks.map((f) => f.name).sort()).toEqual(["approve_god_act", "cancel_owner_recovery", "first_owner", "hand_over_org_admin", "move_org_admin",
      "propose_god_act", "recover_owner", "set_first_owner_email", "start_owner_recovery"]);
    for (const f of locks) {
      const src = f.src.replace(/--.*$/gm, "");
      expect(src, f.name).toMatch(["approve_god_act", "propose_god_act"].includes(f.name)
        ? /perform owner_lock\(v_owner\);\s+if v_owner then lock table installation_settings in exclusive mode; end if;/
        : /perform maintenance_guard\(true\);\s+lock table installation_settings in exclusive mode;/);
    }
  });

  it("the maintenance window's lock comes before the owner lock", async () => {
    const report = ownerLockReport(await functions());
    expect([...report].filter(([, r]) => r.late.length).map(([n, r]) => `${n}: ${r.late[0]}`)).toEqual([]);
  });

  it("each function that applies a GOD act takes the window's lock in EXCLUSIVE mode at its start for an act of set_maintenance", async () => {
    const fns = await functions();
    const src = (n: string) => fns.find((f) => f.name === n)!.src.replace(/--.*$/gm, "");
    expect(fns.filter((f) => /lock table maintenance_windows in exclusive mode/i.test(f.src.replace(/--.*$/gm, ""))).map((f) => f.name).sort())
      .toEqual(["approve_god_act", "end_maintenance_for_owner_recovery", "propose_god_act", "set_maintenance"]);   // the second is an operator's, and it is its first lock
    const g = callGraph(fns);
    expect([...g].filter(([, c]) => c.has("god_apply_act")).map(([n]) => n).sort()).toEqual(["approve_god_act", "propose_god_act"]);
    for (const n of ["approve_god_act", "propose_god_act"]) {
      expect(src(n), n).toMatch(/v_window := coalesce\((?:v_op|p_operation) = 'set_maintenance', false\)[^;]*;\s+if v_window then lock table maintenance_windows in exclusive mode; else lock table maintenance_windows in row share mode; end if;\s+perform owner_lock\(v_owner\);/);
      expect(src(n), n).toMatch(/'set_maintenance' and not v_window/);
    }
  });

  it("only a handover, a GOD change and a GOD delete can write who the owner is; each act of them takes the exclusive mode", async () => {
    const fns = await functions(); const g = callGraph(fns);
    const text = new Map(fns.map((f) => [f.name, tokens(f.src).map((t) => t.v).join(" ")]));
    // a write of the owner row, except the one field god_revoked_at, which is_org_admin does not read (revoke_god)
    expect(text.get("is_org_admin")).not.toContain("god_revoked_at");
    const owner = (n: string) => /\b(insert into|delete from|merge into) org_admins\b|\bupdate org_admins (?!set god_revoked_at = now \( \) where)/.test(text.get(n)!);
    // the tables whose deleted row deletes an owner row with it, by a foreign key that cascades or by a set-null or set-default
    const fks = (await q(`select c.confrelid::regclass::text as parent, c.conrelid::regclass::text as child from pg_constraint c
      where c.contype = 'f' and c.confdeltype <> 'a' and c.confdeltype <> 'r'`)).rows as { parent: string; child: string }[];
    const above = new Set(["org_admins"]);
    for (const x of above) for (const k of fks) if (k.child === x) above.add(k.parent);
    const removes = (n: string) => [...above].some((x) => new RegExp(`\\bdelete from ${x}\\b`).test(text.get(n)!));
    // dynamic SQL that is no read can write each table
    const dynamicFns = new Set(fns.filter((f) => { const t = tokens(f.src); return t.some((x, i) => x.v === "execute" && !dynamicRead(t, i)); }).map((f) => f.name));
    const dynamic = (n: string) => dynamicFns.has(n);
    const ops = (await q(`select name, fn, god_changes_owner(name) as says from god_operations()`)).rows as { name: string; fn: string | null; says: boolean }[];
    const can = ops.filter((o) => o.fn && [...reach(g, o.fn)].some((n) => owner(n) || removes(n) || dynamic(n))).map((o) => o.name).sort();
    expect(can).toEqual(["god_change", "god_delete", "hand_over_org_admin"]);
    expect(ops.filter((o) => o.says).map((o) => o.name).sort()).toEqual(can);
  });
});

// The acts that the two-session test runs against a change of the owner. The first part runs them one after the other in one session,
// so each run of the tests proves the calls. The second part needs two sessions.
type Call = { what: string; sql: string; args: unknown[]; /** the refusal that a person who is no longer the owner gets */ refused?: RegExp };
const sql = (fn: string, n: number) => `select ${fn}(${Array.from({ length: n }, (_, i) => `$${i + 1}`).join(", ")}) as r`;
const owner = async () => (await q(`select user_id from org_admins where effective_to is null`)).rows[0]?.user_id as string | undefined;
const one = { query: q } as unknown as Pick<Session, "query">;
const run = async (c: Call, on: Pick<Session, "query"> = one) => (await on.query<{ r: Record<string, unknown> }>(c.sql, c.args)).rows[0].r;
const hex = () => (rid() + rid()).replace(/-/g, "");
/** One act of each kind by `s`, each on new records: behind the guard, and with the owner half only. */
async function ownerActs(s: string): Promise<Call[]> {
  const other = await person("other"); const far = new Date(Date.now() + 86_400_000).toISOString();
  const agent = (await q(sql("register_service_identity", 7), [`lock-${rid().slice(0, 8)}`, other, false, far, hex(), s, rid()])).rows[0].r as { identity_id: string };
  const cred = (await q(`insert into paired_credentials (user_id, device_label, source, hash, expires_at) values ($1, 'laptop', 'cli', $2, now() + interval '1 day') returning id`,
    [other, hex()])).rows[0].id;
  const guest = await person("guest", { admitted: false });
  const mail = (await q(`select email from users where id = $1`, [guest])).rows[0].email;
  return [
    { what: "admit_user", sql: sql("admit_user", 4), args: [guest, mail, s, rid()], refused: /\[core:not_owner\]/ },
    { what: "create_direction_token", sql: sql("create_direction_token", 6), args: [agent.identity_id, "lock-session", far, hex(), s, rid()], refused: /\[god:not_direction_maker\]/ },
    { what: "revoke_paired_credential", sql: sql("revoke_paired_credential", 3), args: [cred, s, rid()], refused: /\[channel:not_credential_party\]/ },
  ];
}
/** An act of a person who is not the owner. */
const memberAct = (): Call => ({ what: "create_draft", sql: sql("create_draft", 4), args: [state.project, "During a change of the owner", U.demo, rid()] });
/** A proposed GOD act of `holder`: the call that approves it. */
async function proposed(holder: string, op: string, codes: string[], kind: string, id: string, args: Record<string, unknown> = {}): Promise<Call> {
  const a = JSON.stringify(args);
  const sha = (await q(`select god_act_subject_sha256($1, $2, $3, god_operation_input($1, $4::jsonb, $3)) as d`, [op, kind, id, a])).rows[0].d;
  const p = (await q(`select propose_god_act($1, $2::jsonb, $3, $4, $5, $6::jsonb, null, null, $7, $8) as r`, [op, JSON.stringify(await withSessionCode((s, p) => q(s, p).then((r) => r.rows), op, codes, kind, id, args, holder)), kind, id, sha, a, holder, rid()])).rows[0].r as { act_id: string; statement_sha256: string };
  return { what: `the approval of ${op} on ${kind}`, sql: sql("approve_god_act", 4), args: [p.act_id, p.statement_sha256, holder, rid()] };
}
/** The changes of the owner `s`. `holder` holds GOD and is not the owner. */
const CHANGES: Record<string, (s: string, holder: string) => Promise<Call>> = {
  "a handover": async (s) => ({ what: "hand_over_org_admin", sql: sql("hand_over_org_admin", 3), args: [await person("lock.heir"), s, rid()] }),
  "an owner recovery": async () => {
    const heir = await person("lock.recovered"); const mail = (await q(`select email from users where id = $1`, [heir])).rows[0].email;
    expect(await run({ what: "", sql: sql("start_owner_recovery", 4), args: [mail, "operator", "lock test", rid()] })).toMatchObject({ status: "started" });
    return { what: "recover_owner", sql: sql("recover_owner", 2), args: [heir, rid()] };
  },
  "a GOD change of the owner row": async (s, holder) => proposed(holder, "god_change", ["core:range_ended_once", "god:not_owner"], "org_admins",
    (await q(`select id from org_admins where effective_to is null and user_id = $1`, [s])).rows[0].id as string, { p_fields: { user_id: await person("lock.changed") } }),
  "a GOD delete of a users row whose dependents hold the owner row": async (s, holder) =>
    proposed(holder, "god_delete", ["C-26", "core:record_immutable", "god:not_owner"], "users", s),
};
/** Two new people: the owner, by a handover from the present owner, and another holder of GOD. */
async function ownerAndHolder(): Promise<{ s: string; holder: string }> {
  let now = await owner();
  if (!now) { now = await person("lock.first"); await q(`insert into org_admins (user_id, created_by) values ($1, $1)`, [now]); }   // after the GOD delete
  const holder = await person("lock.holder"); const s = await person("lock.owner");
  await q(sql("grant_god", 3), [holder, now, rid()]);
  expect(await run({ what: "", sql: sql("hand_over_org_admin", 3), args: [s, now, rid()] })).toMatchObject({ status: "moved" });
  return { s, holder };
}

describe("AC-64 acts of the owner and of others around a change of the owner, one after the other (one session)", () => {
  for (const [name, change] of Object.entries(CHANGES)) {
    it(`${name}: an act of the owner before it is done, the same act after it is refused, a member's act is done`, async () => {
      const { s, holder } = await ownerAndHolder();
      const deleted = name.startsWith("a GOD delete");
      // a users row that another record names cannot be deleted in this test, so the owner of the delete makes no act before it
      if (!deleted) for (const c of await ownerActs(s)) expect(await run(c), c.what).toMatchObject({ status: expect.stringMatching(/admitted|created|revoked/) });
      const later = deleted ? [] : await ownerActs(s);
      expect((await run(await change(s, holder))).status).toMatch(/moved|applied/);
      expect(await owner()).not.toBe(s);
      for (const c of later) await expect(run(c), c.what).rejects.toThrow(c.refused);
      expect(await run(memberAct())).toHaveProperty("draft_id");
    });
  }
});

// The two-session part needs a real Postgres: PGlite has one session. It runs when STAGING_DATABASE_URL names the staging branch.
// Without it, the name of each test and this line say that it did not run.
if (!REMOTE) writeSync(2, "AC-64: the two-session tests of the owner lock are NOT RUN here (STAGING_DATABASE_URL is not set; PGlite has one session)\n");   // written directly: vitest shows no console line of a file that passes
type Settled = { ok: true; r: Record<string, unknown> } | { ok: false; e: Error & { code?: string } };
const settle = (c: Call, on: Session): Promise<Settled> => run(c, on).then((r) => ({ ok: true as const, r }), (e) => ({ ok: false as const, e }));
const noDeadlock = (s: Settled, what: string) => { if (!s.ok) expect(s.e.code === "40P01" || /deadlock/i.test(s.e.message), `${what}: ${s.e.message}`).toBe(false); };
const BUSY = /^ERR_CONFLICT: \[core:owner_lock_busy\] /;
/** Waits until session `waiter` waits for session `holder`. */
async function blockedOn(waiter: Session, holder: Session, what: string) {
  for (let t = 0; t < 15_000; t += 50) {
    if ((await q(`select $1::int = any(pg_blocking_pids($2::int)) as w`, [holder.pid, waiter.pid])).rows[0].w) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`timed out: ${what}`);
}
/** The call, sent again with the same input while the answer asks the person to try again. */
async function retried(c: Call, on: Session): Promise<Settled> {
  for (let n = 0; ; n++) {
    const s = await settle(c, on);
    if (s.ok || n === 5 || !BUSY.test(s.e.message)) return s;
  }
}

/** set_maintenance by `s`, and the end of an open window. */
const windowCall = (s: string, on: boolean): Call => ({ what: "set_maintenance", sql: sql("set_maintenance", 4), args: [on, "lock test", s, rid()] });
const endWindow = async (s: string) => { if ((await q(`select 1 from maintenance_windows where ended_at is null`)).rows.length) await run(windowCall(s, false)); };
/** A proposed act of set_maintenance: the call that approves it. */
const windowAct = async (holder: string) => proposed(holder, "set_maintenance", ["core:not_owner", "channel:approval_needs_session"], "installation",
  (await q(`select god_installation_id()::text as i`)).rows[0].i as string, { p_active: true, p_reason: "lock test" });
/** The proposal of set_maintenance by an identity that runs unattended, which applies at once. */
async function unattendedWindow(s: string): Promise<Call> {
  const answerable = await person("lock.answerable"); const far = new Date(Date.now() + 86_400_000).toISOString();
  const { identity_id: id } = (await q(sql("register_service_identity", 7), [`lock-${rid().slice(0, 8)}`, answerable, true, far, hex(), s, rid()])).rows[0].r as { identity_id: string };
  await q(sql("grant_god", 5), [id, "Standing statement: the test identity may start a maintenance window.", s, rid(), "session"]);
  const inst = (await q(`select god_installation_id()::text as i`)).rows[0].i as string;
  const a = JSON.stringify({ p_active: true, p_reason: "lock test" });
  const sha = (await q(`select god_act_subject_sha256('set_maintenance', 'installation', $1, god_operation_input('set_maintenance', $2::jsonb, $1)) as d`, [inst, a])).rows[0].d;
  return { what: "propose_god_act", sql: sql("propose_god_act", 10), args: ["set_maintenance", JSON.stringify(["core:not_owner", "channel:approval_needs_session"]), "installation", inst, sha, a, null, null, id, rid()] };
}
const WINDOW_ACTS: Record<string, (s: string, holder: string) => Promise<Call>> = {
  "an approved act of set_maintenance": (_s, holder) => windowAct(holder),
  "an act of set_maintenance that applies at its proposal": (s) => unattendedWindow(s),
};
/** An agent identity that holds GOD and does not run unattended, its answerable person, and a direction token of that person. */
async function directedAgent(s: string) {
  const answers = await person("lock.answers"); const far = new Date(Date.now() + 86_400_000).toISOString();
  const { identity_id: id } = (await q(sql("register_service_identity", 7), [`lock-${rid().slice(0, 8)}`, answers, false, far, hex(), s, rid()])).rows[0].r as { identity_id: string };
  await q(sql("grant_god", 5), [id, "Standing statement: the test agent proposes acts that a person directs.", s, rid(), "session"]);
  const token = async (session: string) => { const sha = hex(); const r = (await q(sql("create_direction_token", 6), [id, session, far, sha, answers, rid()])).rows[0].r as { token_id: string }; return { sha, id: r.token_id }; };
  return { id, answers, token };
}
type Proposal = { op?: string; codes?: unknown; kind?: string; subject: string; args?: unknown; token?: string | null; session?: string | null; channel?: string };
/** A proposal by `who`. Its subject fingerprint matches no record. */
const proposal = (who: string, p: Proposal): Call => ({ what: `propose_god_act ${JSON.stringify({ ...p, subject: undefined })}`, sql: sql("propose_god_act", p.channel ? 11 : 10),
  args: [p.op ?? "god_delete", JSON.stringify(p.codes ?? ["C-26"]), p.kind ?? "users", p.subject, "0".repeat(64), JSON.stringify(p.args ?? {}), p.token ?? null, p.session ?? null, who, rid(), ...(p.channel ? [p.channel] : [])] });
const NO_DIRECTION = /^ERR_FORBIDDEN: \[god:direction_missing\] An act of an agent that does not run unattended needs a valid direction token a signed-in person created for this session\.$/;
/** Each proposal of a directed agent that names no valid direction token, with the answer (T-OWNER01-04). */
async function undirected(s: string): Promise<{ call: Call; answer: RegExp }[]> {
  const agent = await directedAgent(s); const valid = await agent.token("lock-1"); const ended = await agent.token("lock-1");
  await q(sql("revoke_direction_token", 3), [ended.id, agent.answers, rid()]);
  const other = await (await directedAgent(s)).token("lock-1");
  const no = (p: Partial<Proposal>, answer = NO_DIRECTION) => ({ call: proposal(agent.id, { subject: s, ...p }), answer });
  return [no({}), no({ channel: "agent" }), no({ op: "god_change", args: { p_fields: {} } }), no({ op: "set_maintenance", codes: ["core:not_owner"], kind: "installation" }), no({ op: "probe_of_no_file" }),
    no({ token: valid.sha }), no({ session: "lock-1" }), no({ token: valid.sha, session: "lock-2" }), no({ token: other.sha, session: "lock-1" }), no({ token: hex(), session: "lock-1" }),
    no({ token: ended.sha, session: "lock-1" }, /^ERR_FORBIDDEN: \[god:direction_missing\] .* Detail: the direction token is revoked$/)];
}
const signIn = (who: string): Call[] => [{ what: "recover_owner", sql: sql("recover_owner", 2), args: [who, rid()] },
  { what: "first_owner", sql: sql("first_owner", 3), args: [who, rid(), null] }];
/** The approval of `a` by `who` on a channel that is no browser session, with the used act `used`. */
const byBearer = (a: Call, who: string, used: string): Call => ({ what: `${a.what} by a bearer`, sql: sql("approve_god_act", 6), args: [a.args[0], a.args[1], who, rid(), used, "paired"] });
/** An applied act of `holder` that lets a bearer approve `a` once. */
async function usedAct(holder: string, a: Call): Promise<string> {
  const c = await proposed(holder, "approve_god_act", ["channel:approval_needs_session"], "god_acts", a.args[0] as string);
  expect(await run(c)).toMatchObject({ status: "applied" });
  return c.args[0] as string;
}
const unused = async (act: string) => (await q(`select god_act_use_state(a) as s from god_acts a where a.id = $1`, [act])).rows[0].s;
/** Each caller that the checks with no lock answer (revision v0.38), with the answer. */
async function noWait(s: string, holder: string): Promise<{ call: Call; answer: Record<string, unknown> | RegExp }[]> {
  const who = await person("lock.stranger"); const change = await CHANGES["a GOD change of the owner row"](s, holder); const start = await windowAct(holder);
  // another holder of GOD, who is no party to the two acts and has a used act for the approval of each
  const other = await person("lock.other"); await q(sql("grant_god", 3), [other, s, rid()]);
  const NOT_PARTY = /^ERR_NOT_FOUND: \[god:not_act_party\]/; const NOT_USABLE = /^ERR_FORBIDDEN: \[god:act_not_usable\]/;
  const approvals = [];
  for (const a of [change, start]) approvals.push(
    { call: { ...a, args: [a.args[0], a.args[1], who, rid()] }, answer: NOT_PARTY },
    { call: byBearer(a, who, rid()), answer: NOT_USABLE },
    { call: byBearer(a, other, await usedAct(other, a)), answer: NOT_PARTY });
  const [recover, first] = signIn(who);
  const prop: Call = { what: "propose_god_act", sql: sql("propose_god_act", 10), args: ["god_delete", JSON.stringify(["C-26"]), "users", s, "0".repeat(64), "{}", null, null, who, rid()] };
  return [
    { call: recover, answer: { status: "nothing" } },
    { call: first, answer: { status: "refused", reason: "god:not_owner", cause: "closed" } },
    { call: windowCall(who, true), answer: /^ERR_FORBIDDEN: \[core:not_owner\]/ },
    ...approvals,
    { call: prop, answer: /^ERR_FORBIDDEN: \[god:not_god_holder\]/ },
    ...await undirected(s),
    ...["agent", "paired"].map((ch) => ({ call: { ...prop, sql: sql("propose_god_act", 11), args: [...prop.args.slice(0, 9), rid(), ch] }, answer: /^ERR_FORBIDDEN: \[god:not_god_holder\]/ })),
  ];
}

describe("AC-64 the checks with no lock (revision v0.38), in one session", () => {
  it("each answers as it does under the locks, writes nothing and stores no answer; a call with nothing to refuse goes on", async () => {
    const { s, holder } = await ownerAndHolder(); const calls = await noWait(s, holder);
    const stored = async () => (await q(`select count(*)::int as n from request_log`)).rows[0].n;
    const before = await world(); const n = await stored();
    for (const { call, answer } of calls) {
      if (answer instanceof RegExp) await expect(run(call), call.what).rejects.toThrow(answer); else expect(await run(call), call.what).toEqual(answer);
    }
    expect(await world()).toEqual(before); expect(await stored()).toBe(n);
  });
  it("the direction token is checked before the operation, the rule codes, the owner cause, the subject and its fingerprint, for each kind of holder (T-OWNER01-04)", async () => {
    const { s, holder } = await ownerAndHolder(); const agent = await directedAgent(s); const token = await agent.token("lock-1");
    const unattended = (await unattendedWindow(s)).args[8] as string;
    // each call fails one more check, which comes after the check of the direction token
    const calls: [Partial<Proposal>, RegExp][] = [[{ op: "probe_of_no_file" }, /^ERR_UNPROCESSABLE: \[core:input_shape\] .*the operation probe_of_no_file is not one/],
      [{ codes: [] }, /^ERR_UNPROCESSABLE: \[core:input_shape\] .*name every rule code/], [{ codes: ["god:statement_not_approved"] }, /^ERR_FORBIDDEN: \[god:statement_not_approved\]/],
      [{ codes: ["god:god_record_append_only"] }, /^ERR_FORBIDDEN: \[god:god_record_append_only\]/], [{}, /\[god:not_owner\]/],
      [{ subject: rid() }, /^ERR_NOT_FOUND: \[core:record_missing\]/], [{ subject: await person("lock.subject") }, /^ERR_STALE: \[god:subject_stale\]/]];
    const A_TOKEN = { token: hex(), session: "lock-1" };
    for (const [p, later] of calls) {
      const by = (who: string, o: Partial<Proposal> = {}) => proposal(who, { subject: s, ...p, ...o });
      await expect(run(by(agent.id)), by(agent.id).what).rejects.toThrow(NO_DIRECTION);
      await expect(run(by(unattended, A_TOKEN))).rejects.toThrow(/^ERR_UNPROCESSABLE: \[core:input_shape\] .*this identity runs unattended/);
      await expect(run(by(holder, A_TOKEN))).rejects.toThrow(/^ERR_UNPROCESSABLE: \[core:input_shape\] .*a person approves their own act/);
      // with a valid direction, or with none for a holder who needs none, the other check answers as before
      for (const c of [by(agent.id, { token: token.sha, session: "lock-1" }), by(unattended), by(holder)]) await expect(run(c), c.what).rejects.toThrow(later);
    }
  });
  it("a bearer with a usable act who is no party to the act to approve is refused, and the act stays unused; the approver's own act is used", async () => {
    const { s, holder } = await ownerAndHolder(); const a = await CHANGES["a GOD change of the owner row"](s, holder);
    const other = await person("lock.other"); await q(sql("grant_god", 3), [other, s, rid()]);
    const theirs = await usedAct(other, a); const own = await usedAct(holder, a);
    await expect(run(byBearer(a, other, theirs))).rejects.toThrow(/^ERR_NOT_FOUND: \[god:not_act_party\]/);
    expect(await unused(theirs)).toBe("unused");
    expect(await run(byBearer(a, holder, own))).toMatchObject({ status: "applied" });
    expect(await unused(own)).toBe("used");
  });
  it("a maintenance window refuses a bearer's approval whose act does not name core:maintenance, as it does under the locks", async () => {
    const { s, holder } = await ownerAndHolder(); const a = await windowAct(holder); const used = await usedAct(holder, a);
    await run(windowCall(s, true));
    try { await expect(run(byBearer(a, holder, used))).rejects.toThrow(/^ERR_MAINTENANCE: \[core:maintenance\]/); expect(await unused(used)).toBe("unused"); }
    finally { await endWindow(s); }
  });
  it("a maintenance window refuses a sign-in with core:maintenance before the other answers, as it does under the locks", async () => {
    const { s } = await ownerAndHolder(); const who = await person("lock.window");
    expect(await run(windowCall(s, true))).toMatchObject({ status: "set" });
    try { for (const c of signIn(who)) await expect(run(c), c.what).rejects.toThrow(/^ERR_MAINTENANCE: \[core:maintenance\]/); }
    finally { await endWindow(s); }
  });
  it.each(Object.entries(WINDOW_ACTS))("%s is applied, and the window opens", async (_name, make) => {
    const { s, holder } = await ownerAndHolder(); const a = await make(s, holder);
    try { expect(await run(a)).toMatchObject({ status: "applied" }); expect((await q(`select 1 from maintenance_windows where ended_at is null`)).rows).toHaveLength(1); }
    finally { await endWindow(s); }
  });
});

describe.skipIf(!REMOTE)("AC-64 the owner lock on two sessions (NOT RUN without STAGING_DATABASE_URL: PGlite has one session)", () => {
  for (const [name, change] of Object.entries(CHANGES)) {
    it(`${name} that holds the lock: each act waits for it, no deadlock, and an act of the former owner is refused after it`, async () => {
      const { s, holder } = await ownerAndHolder();
      const acts = [...await ownerActs(s), memberAct()]; const c = await change(s, holder);
      await withSessions(state.db!, 2 + acts.length, async ([gate, changer, ...rest]) => {
        // the gate holds the GOD record's lock, so the change stops after it has the owner lock
        await gate.query("begin");
        await gate.query(`select pg_advisory_xact_lock(hashtextextended('god:record', 0))`);
        const pc = settle(c, changer);
        await blockedOn(changer, gate, `${c.what} to wait for the GOD record's lock`);
        const ps = acts.map((a, i) => settle(a, rest[i]));
        for (const [i, a] of acts.entries()) await blockedOn(rest[i], changer, `${a.what} to wait for ${c.what}`);
        await gate.query("commit");
        const done = await pc; noDeadlock(done, c.what);
        const changed = await owner() !== s;
        expect(changed, c.what).toBe(done.ok);
        for (const [i, a] of acts.entries()) {
          const r = await ps[i]; noDeadlock(r, a.what);
          if (!a.refused || !changed) expect(r.ok, `${a.what}: ${r.ok ? "" : r.e.message}`).toBe(true);
          else { expect(r.ok, a.what).toBe(false); if (!r.ok && !name.startsWith("a GOD delete")) expect(r.e.message, a.what).toMatch(a.refused); }
        }
      });
    }, 180_000);

    it(`${name} after an act that runs: the act of the owner is done first, no deadlock`, async () => {
      const { s, holder } = await ownerAndHolder();
      const [act] = await ownerActs(s); const c = await change(s, holder);
      await withSessions(state.db!, 2, async ([a, changer]) => {
        await a.query("begin");
        await run(act, a);
        const pc = retried(c, changer);
        await blockedOn(changer, a, `${c.what} to wait for ${act.what}`);
        await a.query("commit");
        const done = await pc; noDeadlock(done, c.what);
        expect(done.ok, done.ok ? "" : done.e.message).toBe(true);
        // the act of the owner adds a record that names the owner's users row, so the statement of a GOD delete of that row is stale
        const stale = name.startsWith("a GOD delete");
        if (done.ok) expect(done.r, c.what).toMatchObject(stale ? { status: "stale", reason: "statement_stale" } : { status: expect.stringMatching(/moved|applied/) });
        expect(await owner() !== s, c.what).toBe(!stale);
      });
    }, 180_000);
  }

  it("a handover behind a long writing function is refused with the request to try again, changes nothing, and is done after it", async () => {
    const { s } = await ownerAndHolder(); const c = await CHANGES["a handover"](s, s);
    await withSessions(state.db!, 2, async ([long, changer]) => {
      await long.query("begin");
      await run(memberAct(), long);   // a write that does not end
      const before = await world();
      const r = await settle(c, changer);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.e.message).toMatch(BUSY);
      expect(await world()).toEqual(before);
      // the wait's time does not stay on the session
      expect((await changer.query<{ t: string }>(`select current_setting('lock_timeout') as t`)).rows[0].t).toBe((await long.query<{ t: string }>(`select current_setting('lock_timeout') as t`)).rows[0].t);
      await long.query("commit");
      expect(await run(c, changer)).toMatchObject({ status: "moved" });
    });
  }, 180_000);

  it("a maintenance window that starts and ends: each act and a handover wait for it, no deadlock", async () => {
    const { s } = await ownerAndHolder();
    const acts = [...await ownerActs(s), memberAct()]; const c = await CHANGES["a handover"](s, s);
    const window = (on: boolean): Call => ({ what: "set_maintenance", sql: sql("set_maintenance", 4), args: [on, "lock test", s, rid()] });
    await withSessions(state.db!, 2 + acts.length, async ([w, changer, ...rest]) => {
      await w.query("begin");
      expect(await run(window(true), w)).toMatchObject({ status: "set" });
      // the acts that take the maintenance window's lock; the others share the owner lock with the window and are done
      const ps = acts.map((a, i) => settle(a, rest[i]));
      const pc = retried(c, changer);
      await blockedOn(changer, w, "the handover to wait for the window");
      expect(await run(window(false), w)).toMatchObject({ status: "cleared" });
      await w.query("commit");
      const done = await pc; noDeadlock(done, c.what); expect(done.ok, done.ok ? "" : done.e.message).toBe(true);
      for (const [i, a] of acts.entries()) {
        const r = await ps[i]; noDeadlock(r, a.what);
        // done before the handover, or refused after it
        if (!r.ok) expect(r.e.message, a.what).toMatch(a.refused ?? /never/);
      }
    });
  }, 180_000);
});

describe.skipIf(!REMOTE)("AC-64 the window's lock and the checks with no lock on two sessions (NOT RUN without STAGING_DATABASE_URL: PGlite has one session)", () => {
  it.each(Object.entries(WINDOW_ACTS))("%s and a writer that waits for the GOD record's lock: the act waits for the writer, no deadlock", async (_name, make) => {
    const { s, holder } = await ownerAndHolder(); const a = await make(s, holder);
    const grant: Call = { what: "grant_god", sql: sql("grant_god", 3), args: [await person("lock.grant"), s, rid()] };
    try {
      await withSessions(state.db!, 3, async ([gate, approver, writer]) => {
        await gate.query("begin"); await gate.query(`select pg_advisory_xact_lock(hashtextextended('god:record', 0))`);
        const pw = settle(grant, writer); await blockedOn(writer, gate, "the grant to wait for the GOD record's lock");
        const pa = settle(a, approver); await blockedOn(approver, writer, "the act to wait for the grant at the window's lock");
        await gate.query("commit");
        const [rw, ra] = [await pw, await pa];
        expect(rw.ok, rw.ok ? "" : rw.e.message).toBe(true); expect(ra.ok, ra.ok ? "" : ra.e.message).toBe(true);
        if (ra.ok) expect(ra.r).toMatchObject({ status: "applied" });
      });
    } finally { await endWindow(s); }
  }, 180_000);

  // the second check: the first one passes, then the call waits for its locks, and what it checked changes
  it("a former owner whose call waited for the handover is refused under the locks: set_maintenance and an approval", async () => {
    for (const [make, answer] of [[async (s: string) => windowCall(s, true), /\[core:not_owner\]/],
      [async (s: string, a: Call) => ({ ...a, args: [a.args[0], a.args[1], s, rid()] }), /\[god:not_act_party\]/]] as const) {
      const { s, holder } = await ownerAndHolder(); const c = await make(s, await windowAct(holder)); const h = await CHANGES["a handover"](s, s);
      await withSessions(state.db!, 2, async ([changer, late]) => {
        await changer.query("begin"); expect(await run(h, changer)).toMatchObject({ status: "moved" });
        const p = settle(c, late); await blockedOn(late, changer, `${c.what} to wait for the handover`);
        await changer.query("commit");
        const r = await p; expect(r.ok, c.what).toBe(false); if (!r.ok) expect(r.e.message, c.what).toMatch(answer);
      });
      expect((await q(`select 1 from maintenance_windows where ended_at is null`)).rows).toEqual([]);
    }
  }, 180_000);
  it("a sign-in that waited while its owner recovery was cancelled gets nothing, and the owner stays", async () => {
    // an owner who got the role by an owner recovery: one with a GOD act since the last recovery cannot cancel
    const { s: before } = await ownerAndHolder(); const first = await CHANGES["an owner recovery"](before, before);
    expect(await run(first)).toMatchObject({ status: "moved" });
    const s = first.args[0] as string; const c = await CHANGES["an owner recovery"](s, s);
    const decision = (await q(`select decision_id from owner_recovery_pending()`)).rows[0].decision_id;
    await withSessions(state.db!, 2, async ([canceller, late]) => {
      await canceller.query("begin");
      expect(await run({ what: "cancel_owner_recovery", sql: sql("cancel_owner_recovery", 3), args: [s, decision, rid()] }, canceller)).toMatchObject({ status: "cancelled" });
      const p = settle(c, late); await blockedOn(late, canceller, "the sign-in to wait for the cancel");
      await canceller.query("commit");
      expect(await p).toEqual({ ok: true, r: { status: "nothing" } });
    });
    expect(await owner()).toBe(s);
  }, 180_000);

  it("one approval by a bearer, sent two times: the second waits for the first and gets the stored answer", async () => {
    const { holder } = await ownerAndHolder(); const a = await windowAct(holder); const c = byBearer(a, holder, await usedAct(holder, a));
    try { await withSessions(state.db!, 2, async ([first, second]) => {
      await first.query("begin"); expect(await run(c, first)).toMatchObject({ status: "applied" });
      const p = settle(c, second); await blockedOn(second, first, "the second copy to wait for the first");
      await first.query("commit");
      expect(await p).toMatchObject({ ok: true, r: { status: "applied", act_id: a.args[0] } });
    }); } finally { await endWindow((await owner())!); }
  }, 180_000);
  it("two uses of one act at once: the first uses it, the second waits and is refused", async () => {
    const { holder } = await ownerAndHolder(); const a = await windowAct(holder); const used = await usedAct(holder, a);
    const use: Call = { what: "use_god_act", sql: sql("use_god_act", 5), args: [used, "approve_god_act", "god_acts", a.args[0], holder] };
    await withSessions(state.db!, 2, async ([first, second]) => {
      await first.query("begin"); expect(await run(use, first)).toEqual(["channel:approval_needs_session"]);
      const p = settle(use, second); await blockedOn(second, first, "the second use to wait for the first");
      await first.query("commit");
      const r = await p; expect(r.ok).toBe(false); if (!r.ok) expect(r.e.message).toMatch(/^ERR_FORBIDDEN: \[god:act_not_usable\]/);
    });
  }, 180_000);
  it("one proposal, sent two times at once: the second waits, then the application answers that the request runs, and the next copy gets the stored answer", async () => {
    const { holder } = await ownerAndHolder(); const inst = (await q(`select god_installation_id()::text as i`)).rows[0].i as string;
    const args = JSON.stringify({ p_active: true, p_reason: "lock test" });
    const sha = (await q(`select god_act_subject_sha256('set_maintenance', 'installation', $1, god_operation_input('set_maintenance', $2::jsonb, $1)) as d`, [inst, args])).rows[0].d;
    const c: Call = { what: "propose_god_act", sql: sql("propose_god_act", 10), args: ["set_maintenance", JSON.stringify(["core:not_owner", "channel:approval_needs_session"]), "installation", inst, sha, args, null, null, holder, rid()] };
    await withSessions(state.db!, 2, async ([first, second]) => {
      await first.query("begin"); const done = await run(c, first); expect(done).toMatchObject({ status: "proposed" });
      const p = settle(c, second); await blockedOn(second, first, "the second copy to wait for the first");
      await first.query("commit");
      const r = await p; expect(r.ok).toBe(false);
      if (!r.ok) expect(fromPostgres(r.e)).toMatchObject({ code: "UNAVAILABLE", status: 503, reason: "core:request_in_progress" });
      expect(await run(c, second)).toEqual(done);
    });
  }, 180_000);

  it("a directed agent with no direction token: refused at once behind a long writing function, and a write of another person does not wait; with a valid token the proposal waits as before", async () => {
    const { s } = await ownerAndHolder(); const agent = await directedAgent(s); const token = await agent.token("lock-1");
    await withSessions(state.db!, 3, async ([long, agents, writer]) => {
      await long.query("begin"); await run(memberAct(), long);   // a write that does not end
      await agents.query("set lock_timeout = '50ms'"); await writer.query("set lock_timeout = '50ms'");   // a wait for a lock ends as an error
      const none = settle(proposal(agent.id, { subject: s }), agents); const write = settle(memberAct(), writer);
      const r = await none; expect(r.ok).toBe(false); if (!r.ok) expect(r.e.message).toMatch(NO_DIRECTION);
      expect(await write).toMatchObject({ ok: true, r: { draft_id: expect.any(String) } });
      // the valid token: the proposal waits for the long write, a write of another person waits behind it, and the short wait ends
      await agents.query("reset lock_timeout"); await writer.query("reset lock_timeout");
      const directed = settle(proposal(agent.id, { subject: s, token: token.sha, session: "lock-1" }), agents);
      await blockedOn(agents, long, "the proposal with a valid token to wait for the long write");
      const late = settle(memberAct(), writer); await blockedOn(writer, agents, "the write to wait behind the proposal");
      const d = await directed; expect(d.ok).toBe(false); if (!d.ok) expect(d.e.message).toMatch(BUSY);
      expect(await late).toMatchObject({ ok: true });
      await long.query("commit");
    });
  }, 180_000);
  it("a direction token that ends while the proposal waits for its locks: the check under the locks refuses it, before the subject fingerprint", async () => {
    const { s } = await ownerAndHolder(); const agent = await directedAgent(s); const token = await agent.token("lock-1"); const subject = await person("lock.subject");
    await withSessions(state.db!, 2, async ([revoker, agents]) => {
      await revoker.query("begin"); await revoker.query("lock table maintenance_windows in exclusive mode");   // the first lock of each write
      expect(await run({ what: "revoke_direction_token", sql: sql("revoke_direction_token", 3), args: [token.id, agent.answers, rid()] }, revoker)).toMatchObject({ status: "revoked" });
      const p = settle(proposal(agent.id, { subject, token: token.sha, session: "lock-1" }), agents); await blockedOn(agents, revoker, "the proposal to wait for the revocation");
      await revoker.query("commit");
      const r = await p; expect(r.ok).toBe(false); if (!r.ok) expect(r.e.message).toMatch(/^ERR_FORBIDDEN: \[god:direction_missing\] .* Detail: the direction token is revoked$/);
    });
  }, 180_000);

  it("a sign-in with nothing to change and a caller with no right wait for no long writing function", async () => {
    const { s, holder } = await ownerAndHolder(); const calls = await noWait(s, holder);
    await withSessions(state.db!, 2, async ([long, other]) => {
      await long.query("begin"); await run(memberAct(), long);   // a write that does not end
      await other.query("set lock_timeout = '50ms'");             // a wait for a lock ends as an error
      for (const { call, answer } of calls) {
        const r = await settle(call, other);
        if (answer instanceof RegExp) { expect(r.ok, call.what).toBe(false); if (!r.ok) expect(r.e.message, call.what).toMatch(answer); }
        else expect(r, call.what).toEqual({ ok: true, r: answer });
      }
      await long.query("commit");
    });
  }, 180_000);
});

// Local only: the first test expects a refusal inside a transaction. In the remote mode a refused statement closes its connection,
// so the rollback to the savepoint does not reach it.
describe.skipIf(REMOTE)("AC-64 a change of the owner that cannot start asks the person to try again", () => {
  it("an approval that finds the act only under the lock, when the act needs the exclusive mode, is refused and changes nothing", async () => {
    const { s, holder } = await ownerAndHolder();
    const c = await CHANGES["a GOD change of the owner row"](s, holder);
    await q("begin");
    try {
      // the act commits after the approval chose the mode of the lock: the first answer of god_changes_owner is no, the next is yes
      await q("create sequence lock_test_asked");
      await q("create or replace function god_changes_owner(p_operation text) returns boolean language sql volatile as $$ select nextval('public.lock_test_asked') > 1 $$");
      await q("savepoint asked");
      await expect(run(c)).rejects.toThrow(BUSY);
      await q("rollback to savepoint asked");
    } finally { await q("rollback"); }
    expect(await owner()).toBe(s);
    expect(await run(c)).toMatchObject({ status: "applied" });
  });
  it("the refusal reaches the person as 409 with its code and one plain sentence", () => {
    const e = fromPostgres({ message: "ERR_CONFLICT: [core:owner_lock_busy] All other writes must stop while this runs, and they did not stop in time: nothing changed; try again in a moment" }) as DomainError;
    expect(e).toMatchObject({ status: 409, reason: "core:owner_lock_busy" });
    expect(refusalSentence({ status: 409, data: { error: "CONFLICT", reason: e.reason, message: e.message } } as Parameters<typeof refusalSentence>[0]))
      .toBe("All other writes must stop while this runs, and they did not stop in time: nothing changed; try again in a moment.");
  });
});
