// T-GOD02-02 deciding evidence, the identity as an actor (plan §6 row GOD-01; spec SPEC v0.18 REQ-GOD-02; ADR-016 point 1; review
// round 2, N9): signed in by its credential, a service identity is the actor _lib.ts passes to every database function the route
// calls, its users row's id, and _lib.ts makes no admission or membership check of its own for it, so each refusal it meets is the
// function's own, with the function's code. Every foreign key that names an actor points at users(id), and nothing in the schema
// limits those keys to persons, so whatever an identity writes names it where a person would be named. It never appears in
// sign-in, admission or the people lists (tests/god_grants.test.ts holds the admission and list cases).
//
// What an identity can write without GOD: nothing, every rule refuses it (REQ-GOD-10); a write it makes under a GOD act, and the
// entry naming it, come with T-GOD02-03 and T-GOD02-04a to -04c, whose suites check the actor in the rows written.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, ctx, res, state, serverMock } from "./api/_harness";
import { U } from "./db";

/** Every rpc the routes make, with its arguments, through the harness's transition client. */
const calls: Array<{ fn: string; args: Record<string, unknown> }> = [];
vi.mock("@/db/server", () => {
  const base = serverMock();
  const wrap = <C extends { rpc: (fn: string, a: Record<string, unknown>) => Promise<unknown> }>(c: C): C =>
    ({ ...c, rpc: (fn: string, a: Record<string, unknown>) => { calls.push({ fn, args: a }); return c.rpc(fn, a); } });
  return { ...base, transitionClient: () => wrap(base.transitionClient()), sessionClient: async () => wrap(await base.sessionClient()) };
});
import { POST as register } from "@/app/api/v1/admin/identities/route";
import { POST as grants } from "@/app/api/v1/admin/god/grants/route";
import { POST as propose } from "@/app/api/v1/god/acts/route";
import { GET as coverage } from "@/app/api/v1/projects/[projectId]/coverage/route";
import { POST as approval } from "@/app/api/v1/god/acts/[actId]/approval/route";
import { POST as directionTokens } from "@/app/api/v1/god/direction-tokens/route";

const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://test.local${url}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
let identity: string; let credential: string;

beforeAll(async () => {
  await boot();
  const r = await res(register(post("/api/v1/admin/identities", { name: "actor agent", answerableUserId: U.stephen, unattended: false,
    expiresAt: new Date(Date.now() + 864e5).toISOString(), requestId: randomUUID() })));
  identity = r.body.identity_id; credential = r.body.credential;
  await res(grants(post("/api/v1/admin/god/grants", { userId: identity, standingStatement: "The risks of acting unattended (R-54).", requestId: randomUUID() })));
});

describe("the identity is the actor passed to the database (review round 2, N9)", () => {
  it("each function the route calls gets the identity's users id as its actor; the refusal is the function's own, with its code", async () => {
    as(null); calls.length = 0;
    // the grant route is an approval route and refuses any credential (REQ-CH-06); the propose route takes it
    const r = await res(propose(post("/api/v1/god/acts", { operation: "no_such_operation", subjectKind: "users", subjectId: U.demo, subjectSha256: "0".repeat(64), ruleCodes: ["C-26"], args: {}, requestId: randomUUID() }, { authorization: `Bearer ${credential}` })));
    as(U.stephen);
    // the call names no direction token: the function refuses that before it reads the operation, which no file declares (T-OWNER01-04)
    expect(r).toMatchObject({ status: 403, body: { reason: "god:direction_missing" } });
    const acting = calls.filter((c) => "p_actor" in c.args);
    // the reader's runner check comes first for each write of a service identity (T-RUN01-01; ADR-019 point 4): it reads the
    // identity's runner, and an identity with no runner passes it
    expect(acting.map((c) => [c.fn, c.args.p_actor])).toEqual([["runner_write_check", identity], ["propose_god_act", identity]]);
    // the only other call is the credential's lookup, by digest; no call checks admission or membership for the identity
    expect(calls.map((c) => c.fn).filter((f) => !["runner_write_check", "propose_god_act"].includes(f))).toEqual(["resolve_service_credential"]);
  });
  it("a membership-limited read answers it as the function answers any non-member: not found, uncoded (DEC-160)", async () => {
    as(null); calls.length = 0;
    const r = await res(coverage(new Request(`http://test.local/api/v1/projects/${state.project}/coverage`, { headers: { authorization: `Bearer ${credential}` } }),
      ctx({ projectId: state.project })));
    as(U.stephen);
    expect(r.status).toBe(404); expect(r.body.reason).toBeUndefined();
    expect(calls.filter((c) => "p_actor" in c.args).every((c) => c.args.p_actor === identity)).toBe(true);
  });
});

describe("a bearer on the two routes of a used act (revision v0.30, R7; spec REQ-GOD-11)", () => {
  it("with no godAct the reader refuses the bearer first, approval_needs_session, and calls no function of the route", async () => {
    as(null); calls.length = 0;
    const actId = randomUUID();
    const a = await res(approval(post(`/api/v1/god/acts/${actId}/approval`, { statementSha256: "0".repeat(64), requestId: randomUUID() },
      { authorization: `Bearer ${credential}` }), ctx({ actId })));
    const t = await res(directionTokens(post("/api/v1/god/direction-tokens", { identityId: identity, sessionId: "s", expiresAt: new Date(Date.now() + 864e5).toISOString(),
      requestId: randomUUID() }, { authorization: `Bearer ${credential}` })));
    as(U.stephen);
    for (const r of [a, t]) expect(r).toMatchObject({ status: 403, body: { reason: "channel:approval_needs_session" } });
    expect(calls.map((c) => c.fn)).toEqual([]);
  });
  it("with godAct the bearer signs in and the function gets the act; the refusal is the function's own", async () => {
    as(null); calls.length = 0;
    const actId = randomUUID(), godAct = randomUUID();
    const a = await res(approval(post(`/api/v1/god/acts/${actId}/approval`, { statementSha256: "0".repeat(64), requestId: randomUUID(), godAct },
      { authorization: `Bearer ${credential}` }), ctx({ actId })));
    const t = await res(directionTokens(post("/api/v1/god/direction-tokens", { identityId: identity, sessionId: "s", expiresAt: new Date(Date.now() + 864e5).toISOString(),
      requestId: randomUUID(), godAct }, { authorization: `Bearer ${credential}` })));
    as(U.stephen);
    for (const r of [a, t]) expect(r).toMatchObject({ status: 403, body: { reason: "god:act_not_usable" } });   // no such act
    // the channel client below this mock adds p_channel (src/db/channel.ts); the act's refusal shows that the call was not a session
    expect(calls.filter((c) => "p_god_act" in c.args).map((c) => [c.fn, c.args.p_god_act, c.args.p_actor]))
      .toEqual([["approve_god_act", godAct, identity], ["create_direction_token", godAct, identity]]);
    // a godAct that is not text names no act: the bearer is refused first
    calls.length = 0; as(null);
    const n = await res(approval(post(`/api/v1/god/acts/${actId}/approval`, { statementSha256: "0".repeat(64), requestId: randomUUID(), godAct: 7 },
      { authorization: `Bearer ${credential}` }), ctx({ actId })));
    as(U.stephen);
    expect(n).toMatchObject({ status: 403, body: { reason: "channel:approval_needs_session" } });
    expect(calls).toEqual([]);
  });
});

describe("it is stored as an actor where a person is (ADR-016 point 1)", () => {
  it("every foreign key naming a person points at users(id), and no trigger limits those keys to persons as actors", async () => {
    const fks = (await state.db!.query<{ tbl: string; col: string }>(`
      select c.conrelid::regclass::text as tbl, a.attname as col
        from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
       where c.contype = 'f' and c.confrelid = 'public.users'::regclass`)).rows;
    expect(fks.length).toBeGreaterThan(40);
    // a check constraint cannot read users, so a limit to persons would be a trigger reading the kind: the only ones are the
    // standing statement's check (REQ-GOD-03), which refuses a service holder's row without its statement, and the role tables'
    // check of the role's holder, never its actor (owner_never_service on org_admins, never S; role_holder_person_only on
    // memberships, approver_assignments and evidence_reviewer_designations, no membership or role; review round 1, L8; round 4, L-d),
    // and the check of a change of the kind itself (users_kind_fixed: the person whom a pending owner recovery names, and a
    // holder with no standing statement, stay persons; T-GOD03-02 and T-GOD03-03, migrations 0180 and 0181), never an actor
    const limits = (await state.db!.query<{ fn: string }>(`
      select distinct p.proname as fn from pg_trigger t join pg_proc p on p.oid = t.tgfoid
       where not t.tgisinternal and p.prosrc ~ $1 order by 1`, ["\\mkind\\M[\\s\\S]*'(person|service)'"])).rows.map((x) => x.fn);
    expect(limits).toEqual(["god_holders_service_statement", "owner_never_service", "role_holder_person_only", "users_kind_fixed"]);
    // the identity's row satisfies them: a users row like any other, of kind service, never admitted
    expect((await state.db!.query(`select kind, admitted_at from users where id = $1`, [identity])).rows).toEqual([{ kind: "service", admitted_at: null }]);
  });
  it("it has no sign-in account: no auth user, an unroutable address", async () => {
    const auth = await state.db!.query<{ n: number }>(`select count(*)::int as n from pg_tables where schemaname = 'auth' and tablename = 'users'`);
    if (auth.rows[0].n > 0) expect((await state.db!.query(`select 1 from auth.users where id = $1`, [identity])).rows).toEqual([]);
    expect((await state.db!.query<{ email: string }>(`select email from users where id = $1`, [identity])).rows[0].email).toMatch(/@service\.invalid$/);
  });
});

describe("the identity as its own connector: the p_actor overloads (revision v0.26.2; ADR-016 point 1a; DEC-367)", () => {
  const overloads = (actor: string): Array<[string, string, unknown[]]> => [
    ["connector_claim", "p_actor => $1::uuid", [actor]],
    ["connector_renew", "p_actor => $1::uuid, p_job => $2::uuid, p_claim => $3::uuid", [actor, randomUUID(), randomUUID()]],
    ["connector_result", "p_actor => $1::uuid, p_job => $2::uuid, p_claim => $3::uuid, p_result => '{}'::jsonb, p_request_id => $4::uuid", [actor, randomUUID(), randomUUID(), randomUUID()]],
    ["connector_fail", "p_actor => $1::uuid, p_job => $2::uuid, p_claim => $3::uuid, p_reason => 'runtime_error', p_detail => null, p_request_id => $4::uuid", [actor, randomUUID(), randomUUID(), randomUUID()]],
  ];
  it("each refuses a person's id, S's included, `[god:not_god_holder]`: only an identity is its own connector", async () => {
    for (const person of [U.demo, U.stephen]) for (const [fn, args, values] of overloads(person))
      await expect(state.db!.query(`select ${fn}(${args})`, values), `${fn} ${person}`).rejects.toThrow(/ERR_FORBIDDEN: \[god:not_god_holder\]/);
  });
  it("each refuses an identity that does not hold GOD, and takes one that does", async () => {
    const other = (await res(register(post("/api/v1/admin/identities", { name: "unheld agent", answerableUserId: U.stephen, unattended: false,
      expiresAt: new Date(Date.now() + 864e5).toISOString(), requestId: randomUUID() })))).body.identity_id as string;
    for (const [fn, args, values] of overloads(other))
      await expect(state.db!.query(`select ${fn}(${args})`, values), fn).rejects.toThrow(/\[god:not_god_holder\]/);
    expect((await state.db!.query<{ r: unknown }>(`select connector_claim(p_actor => $1::uuid) as r`, [identity])).rows[0].r).toEqual({ status: "none" });
  });
  it("the overloads are the service role's only, and the device's text forms keep their grants", async () => {
    const grants = (await state.db!.query<{ sig: string; roles: string }>(`
      select p.oid::regprocedure::text as sig, coalesce(string_agg(distinct a.grantee::regrole::text, ',' order by a.grantee::regrole::text), '') as roles
        from pg_proc p left join lateral aclexplode(p.proacl) a on a.privilege_type = 'EXECUTE' and a.grantee <> p.proowner
       where p.proname in ('connector_claim', 'connector_renew', 'connector_result', 'connector_fail') group by 1 order by 1`)).rows;
    for (const g of grants) expect(g.roles, g.sig).toBe("service_role");
    expect(grants.length).toBe(8);
  });
});
