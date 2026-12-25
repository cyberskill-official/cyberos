// T-GOD02-03 deciding evidence, the routes (plan §6 rows GOD-02 and GOD-04; spec SPEC v0.18 REQ-GOD-04, REQ-GOD-05, REQ-GOD-09,
// REQ-GOD-11): POST /api/v1/god/acts proposes an act and answers its statement with the digest (201), or, for an identity marked
// unattended, applies it at once (200); GET /api/v1/god/acts/:actId reads it for its holder, approver and S (404 for anyone else);
// /approval runs it when its approver names the digest, 403 for anyone else, 422 for another digest, 412 when stale; /cancellation
// ends a proposed act; POST /api/v1/god/direction-tokens makes a direction token for one session, shown once; GET
// /api/v1/god/subjects/:kind/:id answers a holder the digest an act names. An agent acts by its credential; a directed agent's act
// waits for the person who made its token, and without one is refused 403 `direction_missing`.
//
// The identities' acts here run a probe operation declared in this file's database only (an operation that succeeds for an
// identity needs T-GOD02-04a to -04c or T-GOD02-05; see tests/god_agent_acts.test.ts).
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { boot, as, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as register } from "@/app/api/v1/admin/identities/route";
import { POST as grants } from "@/app/api/v1/admin/god/grants/route";
import { POST as proposeRoute } from "@/app/api/v1/god/acts/route";
import { GET as viewRoute } from "@/app/api/v1/god/acts/[actId]/route";
import { POST as approvalRoute } from "@/app/api/v1/god/acts/[actId]/approval/route";
import { POST as cancellationRoute } from "@/app/api/v1/god/acts/[actId]/cancellation/route";
import { POST as tokensRoute } from "@/app/api/v1/god/direction-tokens/route";
import { GET as subjectRoute } from "@/app/api/v1/god/subjects/[kind]/[id]/route";
import { DIRECTION_TOKEN_PREFIX } from "@/domain/god";

const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const later = (ms: number) => new Date(Date.now() + ms).toISOString();
const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://test.local${url}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const get = (url: string, headers: Record<string, string> = {}) => new Request(`http://test.local${url}`, { headers });
const bearer = (c: string) => ({ authorization: `Bearer ${c}` });

const digestOf = async (kind: string, id: string) => (await res(subjectRoute(get(`/api/v1/god/subjects/${kind}/${id}`), ctx({ kind, id })))).body.subject_sha256 as string;
const propose = (body: Record<string, unknown>, headers: Record<string, string> = {}) =>
  res(proposeRoute(post("/api/v1/god/acts", { ruleCodes: ["C-26"], args: {}, requestId: randomUUID(), ...body }, headers)));
const view = (actId: string, headers: Record<string, string> = {}) => res(viewRoute(get(`/api/v1/god/acts/${actId}`, headers), ctx({ actId })));
const approve = (actId: string, statementSha256: string, headers: Record<string, string> = {}) =>
  res(approvalRoute(post(`/api/v1/god/acts/${actId}/approval`, { statementSha256, requestId: randomUUID() }, headers), ctx({ actId })));
const cancel = (actId: string, headers: Record<string, string> = {}) =>
  res(cancellationRoute(post(`/api/v1/god/acts/${actId}/cancellation`, { requestId: randomUUID() }, headers), ctx({ actId })));
const makeToken = (body: Record<string, unknown>, headers: Record<string, string> = {}) =>
  res(tokensRoute(post("/api/v1/god/direction-tokens", { requestId: randomUUID(), ...body }, headers)));
const head = async () => Number((await state.db!.query<{ s: string }>(`select coalesce(max(seq), 0) as s from god_record`)).rows[0].s);

let directed: { id: string; credential: string }; let unattended: { id: string; credential: string };
async function identity(name: string, unattendedFlag: boolean) {
  as(U.stephen);
  const r = await res(register(post("/api/v1/admin/identities", { name, answerableUserId: U.demo, unattended: unattendedFlag, expiresAt: later(864e5), requestId: randomUUID() })));
  await res(grants(post("/api/v1/admin/god/grants", { userId: r.body.identity_id, standingStatement: `Standing statement of ${name}.`, requestId: randomUUID() })));
  return { id: r.body.identity_id as string, credential: r.body.credential as string };
}

// PGlite only (staging run 2026-12-09). The probe changes the schema of this file's database. It renames god_operations() and
// adds probe functions. On the staging branch, the change stays after the run. These tests cannot run in one transaction that
// is rolled back. A refused call stops the transaction. The harness uses no savepoint.
const REMOTE = !!process.env.STAGING_DATABASE_URL;

beforeAll(async () => {
  if (REMOTE) return;
  await boot();
  await state.db!.exec(`
    alter function god_operations() rename to god_operations_declared;
    create function god_operations() returns table (name text, fn text, subject_kind text, id_arg text, kind_arg text, change text, effect text, undo text)
    language sql stable set search_path = public as $f$
      select * from god_operations_declared()
      union all values ('probe', 'god_probe', 'users', 'p_user', null::text, 'none', 'Probes the dispatcher.', 'Nothing to undo.')
    $f$;
    create function god_probe(p_user uuid, p_actor uuid, p_request_id uuid) returns jsonb
    language sql as $f$ select jsonb_build_object('status', 'probed', 'user_id', p_user, 'actor', p_actor) $f$;`);
  directed = await identity("Route Agent", false);
  unattended = await identity("Route Job", true);
}, 120_000);

describe.skipIf(REMOTE)("a person's act through the routes (AC-GOD-02, the statement and states part)", () => {
  it("S proposes: 201 with the statement and digest; S reads it; S approves it naming the digest: 200 applied with the entry", async () => {
    as(U.stephen);
    // grant_god left god_operations() (revision v0.26.5; T-GOD02-04a): S's own notice setting, which names its holder as the subject
    const sub = await digestOf("users", U.stephen);
    expect(sub).toMatch(/^[0-9a-f]{64}$/);
    const p = await propose({ operation: "set_notice_setting", subjectKind: "users", subjectId: U.stephen, subjectSha256: sub, args: { p_on: false } });
    expect(p).toMatchObject({ status: 201, body: { status: "proposed", state: "proposed", approver_id: U.stephen } });
    expect(p.body.statement_sha256).toBe(sha(p.body.statement));
    const v = await view(p.body.act_id);
    expect(v).toMatchObject({ status: 200, body: { act_id: p.body.act_id, state: "proposed", statement: p.body.statement, can_approve: true, can_cancel: true } });
    expect(await approve(p.body.act_id, "0".repeat(64))).toMatchObject({ status: 422, body: { reason: "god:statement_not_approved" } });
    const before = await head();
    const a = await approve(p.body.act_id, p.body.statement_sha256);
    expect(a).toMatchObject({ status: 200, body: { status: "applied", state: "applied", approved_by: U.stephen, entry_seq: before + 1 } });
    expect(await approve(p.body.act_id, p.body.statement_sha256)).toMatchObject({ status: 409 });
    expect((await view(p.body.act_id)).body).toMatchObject({ state: "applied", entry_seq: before + 1, can_approve: false, can_cancel: false });
    await state.db!.query(`select set_notice_setting(true, $1, $2)`, [U.stephen, randomUUID()]);
  });
  it("the installation's digest for an operation's input and a job route's for its path are readable, and the route proposes on each (T-GOD02-04d, revision v0.26.6; AC-GOD-02)", async () => {
    as(U.stephen);
    const zero = "00000000-0000-0000-0000-000000000000";
    const args = { p_name: "Route project", p_approver: U.demo };
    const inst = (q: string) => res(subjectRoute(get(`/api/v1/god/subjects/installation/${zero}${q}`), ctx({ kind: "installation", id: zero })));
    expect(await inst("")).toMatchObject({ status: 422 });                                       // no operation named
    expect(await inst("?operation=create_project&args=%5B%5D")).toMatchObject({ status: 422 });   // args not an object
    const d = await inst(`?operation=create_project&args=${encodeURIComponent(JSON.stringify(args))}`);
    expect(d).toMatchObject({ status: 200, body: { subject_kind: "installation", subject_id: zero } });
    // the digest is the exact input's: another approver's digest names another act, refused 412 for these arguments
    const other = await inst(`?operation=create_project&args=${encodeURIComponent(JSON.stringify({ ...args, p_name: "Another" }))}`);
    expect(other.body.subject_sha256).not.toBe(d.body.subject_sha256);
    expect(await propose({ operation: "create_project", ruleCodes: ["core:not_owner", "channel:approval_needs_session"], subjectKind: "installation", subjectId: zero, subjectSha256: other.body.subject_sha256, args }))
      .toMatchObject({ status: 412, body: { reason: "god:subject_stale" } });   // a god: code never set aside (revision v0.26.7)
    const pi = await propose({ operation: "create_project", ruleCodes: ["core:not_owner", "channel:approval_needs_session"], subjectKind: "installation", subjectId: zero, subjectSha256: d.body.subject_sha256, args });
    expect(pi).toMatchObject({ status: 201, body: { status: "proposed", subject_kind: "installation" } });
    expect(pi.body.statement).toContain("the installation");
    expect(await cancel(pi.body.act_id)).toMatchObject({ status: 200 });
    const path = "/api/v1/ops/journal-check";
    const job = (p: string) => res(subjectRoute(get(`/api/v1/god/subjects/job_route/${encodeURIComponent(p)}`), ctx({ kind: "job_route", id: p })));
    expect(await job(path)).toMatchObject({ status: 200, body: { subject_kind: "job_route", subject_id: path, subject_sha256: sha(path) } });
    expect((await job("/api/v1/ops/no-such-job")).status).toBe(404);
    expect((await job("/api/v1/ops/%")).status).toBe(404);                  // the id as Next decodes it, never decoded again (round 9, M3)
    expect((await job("%E0%A4%A")).status).toBe(404);
    // a kind a GOD act does not name: 422, as the route says (round 9, L3)
    expect((await res(subjectRoute(get(`/api/v1/god/subjects/no_such_kind/${U.demo}`), ctx({ kind: "no_such_kind", id: U.demo })))).status).toBe(422);
    // and the function itself, with an id no uuid, so the refusal is the kind's, not the id's (review round 10, L1)
    await expect(state.db!.query(`select god_subject_digest('no_such_kind', 'x', $1)`, [U.stephen]))
      .rejects.toThrow(/^ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: a GOD act does not name a record of kind no_such_kind$/);
    const pj = await propose({ operation: "run_job", ruleCodes: ["job:scheduler_only"], subjectKind: "job_route", subjectId: path, subjectSha256: sha(path) });
    expect(pj).toMatchObject({ status: 201, body: { status: "proposed", subject_kind: "job_route", subject_id: path } });
    expect(await cancel(pj.body.act_id)).toMatchObject({ status: 200 });
    // any other kind names a record by its primary key: a value not of the key's type is refused in the database (T-GOD03-04)
    expect((await propose({ operation: "create_package", subjectKind: "projects", subjectId: path, subjectSha256: sha(path) })).status).toBe(422);
    expect((await res(subjectRoute(get(`/api/v1/god/subjects/users/x`), ctx({ kind: "users", id: "x" })))).status).toBe(422);
  });
  it("the routes name a row by a primary key of any type: text, and a key of two columns as one JSON object (T-GOD03-04)", async () => {
    as(U.stephen);
    const kind = (await state.db!.query<{ k: string }>(`select record_kind as k from module_record_kinds order by 1 limit 1`)).rows[0].k;
    const one = await res(subjectRoute(get(`/api/v1/god/subjects/module_record_kinds/${encodeURIComponent(kind)}`), ctx({ kind: "module_record_kinds", id: kind })));
    expect(one).toMatchObject({ status: 200, body: { subject_kind: "module_record_kinds", subject_id: kind } });
    expect(one.body.subject_sha256).toMatch(/^[0-9a-f]{64}$/);
    const p = await propose({ operation: "god_read", subjectKind: "module_record_kinds", subjectId: kind, subjectSha256: one.body.subject_sha256 });
    expect(p).toMatchObject({ status: 201, body: { status: "proposed", subject_kind: "module_record_kinds", subject_id: kind } });
    expect(await cancel(p.body.act_id)).toMatchObject({ status: 200 });
    // a key of two columns is one JSON object of both: the shape is taken, so a row not there is 404; a key column missing is 422
    const two = JSON.stringify({ project_id: randomUUID(), profile_id: randomUUID() });
    expect((await res(subjectRoute(get(`/api/v1/god/subjects/project_profiles/${encodeURIComponent(two)}`), ctx({ kind: "project_profiles", id: two })))).status).toBe(404);
    const half = JSON.stringify({ project_id: randomUUID() });
    expect((await res(subjectRoute(get(`/api/v1/god/subjects/project_profiles/${encodeURIComponent(half)}`), ctx({ kind: "project_profiles", id: half })))).status).toBe(422);
  });
  it("a reader not concerned is told nothing: 404 on read, approval and cancellation; a non-holder gets no digest", async () => {
    as(U.stephen);
    const p = await propose({ operation: "set_notice_setting", subjectKind: "users", subjectId: U.stephen, subjectSha256: await digestOf("users", U.stephen), args: { p_on: false } });
    as(U.outsider);
    // the same answer as for no act at all: its code, god:not_act_party, is in the raise's message only (revision v0.26.7)
    const none = randomUUID();
    for (const [mine, missing] of [[await view(p.body.act_id), await view(none)], [await approve(p.body.act_id, p.body.statement_sha256), await approve(none, p.body.statement_sha256)],
      [await cancel(p.body.act_id), await cancel(none)]]) {
      expect(mine.status).toBe(404);
      expect(mine.body).toEqual(missing.body);
    }
    expect(await res(subjectRoute(get(`/api/v1/god/subjects/users/${U.demo}`), ctx({ kind: "users", id: U.demo })))).toMatchObject({ status: 403, body: { reason: "god:not_god_holder" } });
    as(U.stephen);
    expect(await cancel(p.body.act_id)).toMatchObject({ status: 200, body: { status: "cancelled" } });
    // a cancelled act is neither approved nor cancelled again: 409 act_not_proposed, a god: code never set aside (revision v0.26.7)
    expect(await cancel(p.body.act_id)).toMatchObject({ status: 409, body: { reason: "god:act_not_proposed" } });
    expect(await approve(p.body.act_id, p.body.statement_sha256)).toMatchObject({ status: 409, body: { reason: "god:act_not_proposed" } });
    expect(await cancel(p.body.act_id)).toMatchObject({ status: 409 });
  });
  it("refusals at proposal: 403 not_god_holder, 403 with a never-set-aside code, 412 for an old digest, 422 for an undeclared code", async () => {
    as(U.stephen);
    const sub = await digestOf("users", U.stephen);
    as(U.outsider);
    expect(await propose({ operation: "set_notice_setting", subjectKind: "users", subjectId: U.stephen, subjectSha256: sub })).toMatchObject({ status: 403, body: { reason: "god:not_god_holder" } });
    as(U.stephen);
    // a code no act sets aside; god:not_owner is one an act names from revision v0.29 (T-GOD03-02: tests/god_acts.test.ts)
    expect(await propose({ operation: "set_notice_setting", subjectKind: "users", subjectId: U.stephen, subjectSha256: sub, ruleCodes: ["god:statement_not_approved"] })).toMatchObject({ status: 403, body: { reason: "god:statement_not_approved" } });
    expect(await propose({ operation: "set_notice_setting", subjectKind: "users", subjectId: U.stephen, subjectSha256: "0".repeat(64) })).toMatchObject({ status: 412 });
    expect(await propose({ operation: "set_notice_setting", subjectKind: "users", subjectId: U.stephen, subjectSha256: sub, ruleCodes: ["C-99"] })).toMatchObject({ status: 422 });
    expect(await propose({ operation: "set_notice_setting", subjectKind: "users", subjectId: U.stephen, subjectSha256: sub, ruleCodes: "C-26" })).toMatchObject({ status: 422 });
  });
  it("412 statement_stale when the subject changed after the statement; the act is then stale", async () => {
    as(U.stephen);
    const p = await propose({ operation: "probe", subjectKind: "users", subjectId: U.demo, subjectSha256: await digestOf("users", U.demo) });
    await state.db!.query(`update users set display_name = 'Renamed' where id = $1`, [U.demo]);
    expect(await approve(p.body.act_id, p.body.statement_sha256)).toMatchObject({ status: 412, body: { reason: "god:statement_stale" } });
    expect((await view(p.body.act_id)).body.state).toBe("stale");
  });
});

describe.skipIf(REMOTE)("an agent's acts through the routes (AC-GOD-04)", () => {
  it("directed: the person makes a token (shown once), the agent proposes by credential, waits, and the person approves", async () => {
    as(U.demo);
    const tr = randomUUID();
    const t = await res(tokensRoute(post("/api/v1/god/direction-tokens", { identityId: directed.id, sessionId: "route-session", requestId: tr })));
    expect(t).toMatchObject({ status: 201, body: { status: "created", identity_id: directed.id, session_id: "route-session" } });
    expect(t.body.token.startsWith(DIRECTION_TOKEN_PREFIX)).toBe(true);
    expect(t.body.token_sha256).toBeUndefined();
    const again = await res(tokensRoute(post("/api/v1/god/direction-tokens", { identityId: directed.id, sessionId: "route-session", requestId: tr })));
    expect(again.body.token).toBeNull();   // shown once
    as(U.stephen);
    const sub = await digestOf("users", U.outsider);
    as(null);
    const body = { operation: "probe", subjectKind: "users", subjectId: U.outsider, subjectSha256: sub };
    expect(await propose(body, bearer(directed.credential))).toMatchObject({ status: 403, body: { reason: "god:direction_missing" } });
    expect(await propose({ ...body, directionToken: t.body.token, sessionId: "another" }, bearer(directed.credential))).toMatchObject({ status: 403, body: { reason: "god:direction_missing" } });
    const p = await propose({ ...body, directionToken: t.body.token, sessionId: "route-session" }, bearer(directed.credential));
    expect(p).toMatchObject({ status: 201, body: { status: "proposed", approver_id: U.demo } });
    // the agent reads its act but does not approve it
    expect((await view(p.body.act_id, bearer(directed.credential))).body).toMatchObject({ state: "proposed", can_approve: false });
    // an approval is never given with a credential: the reader refuses it before the function runs (REQ-CH-06; T-CH01-01)
    expect(await approve(p.body.act_id, p.body.statement_sha256, bearer(directed.credential))).toMatchObject({ status: 403, body: { reason: "channel:approval_needs_session" } });
    as(U.demo);
    expect((await view(p.body.act_id)).body).toMatchObject({ holder_kind: "service", directed: true, session_id: "route-session", can_approve: true });
    const a = await approve(p.body.act_id, p.body.statement_sha256);
    expect(a).toMatchObject({ status: 200, body: { status: "applied", approved_by: U.demo, result: { status: "probed", actor: directed.id } } });
    // a token that is not valid: the answer names its state as a field, beside the code (state audit of T-GOD02-08, L-1); a refusal
    // with no token has no such field
    as(U.demo);
    const r = await res(tokensRoute(post("/api/v1/god/direction-tokens", { identityId: directed.id, sessionId: "revoked-session", requestId: randomUUID() })));
    await state.db!.query(`select revoke_direction_token(id, $1, $2) from god_direction_tokens where session_id = 'revoked-session'`, [U.demo, randomUUID()]);
    as(null);
    const refused = await propose({ ...body, directionToken: r.body.token, sessionId: "revoked-session" }, bearer(directed.credential));
    expect(refused).toMatchObject({ status: 403, body: { reason: "god:direction_missing", token_state: "revoked" } });
    expect((await propose(body, bearer(directed.credential))).body.token_state).toBeUndefined();
    // the approval route names the state too, when the token is revoked after the proposal; another refusal of the approval has no
    // such field (review of 7977ca3a9, L-1)
    as(U.demo);
    const w = await res(tokensRoute(post("/api/v1/god/direction-tokens", { identityId: directed.id, sessionId: "approval-session", requestId: randomUUID() })));
    as(null);
    const waiting = await propose({ ...body, directionToken: w.body.token, sessionId: "approval-session" }, bearer(directed.credential));
    expect(waiting).toMatchObject({ status: 201, body: { status: "proposed", approver_id: U.demo } });
    await state.db!.query(`select revoke_direction_token(id, $1, $2) from god_direction_tokens where session_id = 'approval-session'`, [U.demo, randomUUID()]);
    as(U.demo);
    expect(await approve(waiting.body.act_id, waiting.body.statement_sha256)).toMatchObject({ status: 403, body: { reason: "god:direction_missing", token_state: "revoked" } });
    expect((await approve(waiting.body.act_id, "0".repeat(64))).body.token_state).toBeUndefined();
    as(U.stephen);
  });
  it("unattended: the agent's act applies at proposal, 200, S approver of record", async () => {
    as(U.stephen);
    const sub = await digestOf("users", U.outsider);
    as(null);
    const p = await propose({ operation: "probe", subjectKind: "users", subjectId: U.outsider, subjectSha256: sub }, bearer(unattended.credential));
    expect(p).toMatchObject({ status: 200, body: { status: "applied", state: "applied", approved_by: U.stephen, result: { status: "probed", actor: unattended.id } } });
    as(U.stephen);
  });
  it("direction tokens: 403 for an agent's credential, 404 for no such identity and for a person neither answering for it nor S, 422 for an unattended one or a past expiry", async () => {
    // the reasons are god: codes never set aside (revision v0.26.7, DEC-399): direction_not_admitted in place of core:not_admitted
    as(null);
    // a token is made only in a signed-in session: the reader refuses any credential first (REQ-CH-06; T-CH01-01)
    expect(await makeToken({ identityId: directed.id, sessionId: "s" }, bearer(directed.credential))).toMatchObject({ status: 403, body: { reason: "channel:approval_needs_session" } });
    // an admitted person who neither answers for the identity nor is S gets the unknown identity's answer, nothing disclosed (DEC-370)
    as(U.outsider);
    const notMaker = await makeToken({ identityId: directed.id, sessionId: "s" });
    const unknown = await makeToken({ identityId: randomUUID(), sessionId: "s" });
    expect(notMaker.status).toBe(404);
    expect(notMaker.body).toEqual(unknown.body);
    expect(JSON.stringify(notMaker.body)).not.toMatch(/not_direction_maker|not_owner|answers for/);
    as(U.demo);
    expect((await makeToken({ identityId: randomUUID(), sessionId: "s" })).status).toBe(404);
    expect(await makeToken({ identityId: unattended.id, sessionId: "s" })).toMatchObject({ status: 422, body: { reason: "god:identity_unattended" } });
    expect((await makeToken({ identityId: directed.id, sessionId: "s", expiresAt: new Date(Date.now() - 1000).toISOString() })).status).toBe(422);
    expect((await makeToken({ identityId: directed.id, sessionId: "s", expiresAt: "soon" })).status).toBe(422);
    as(U.stephen);
  });
});

// T-GOD02-14 (AC-108): the act route refuses a whole string with the shape of a provider key before it calls the database.
describe.skipIf(REMOTE)("a whole provider key in an input of an act (AC-108)", () => {
  const KEY = ["sk", "test", "k".repeat(30)].join("-");
  it("422 secret_in_input by the field's name, for a person and for an agent, at any depth; the database is not asked and keeps nothing", async () => {
    as(U.stephen);
    const calls: string[] = []; const db = state.db!, query = db.query.bind(db);
    db.query = ((sql: string, p?: unknown[]) => { calls.push(sql); return query(sql, p); }) as typeof db.query;
    try {
      for (const [args, field] of [[{ p_on: KEY }, "p_on"], [{ p_fields: { model_id: KEY } }, "model_id"], [{ p_list: [["x", KEY]] }, "p_list"], [{ [KEY]: "x" }, "an input"],
        [{ p_fields: { [`the key ${KEY}`]: KEY } }, "p_fields"]] as const) {
        const r = await propose({ operation: "set_notice_setting", subjectKind: "users", subjectId: U.stephen, subjectSha256: "0".repeat(64), args });
        expect(r, field).toMatchObject({ status: 422, body: { reason: "god:secret_in_input" } });
        expect(JSON.stringify(r.body)).toContain(`Detail: ${field}`); expect(JSON.stringify(r.body)).not.toContain(KEY);
      }
      as(null);
      expect(await propose({ operation: "probe", subjectKind: "users", subjectId: U.demo, subjectSha256: "0".repeat(64), args: { p_x: KEY } }, bearer(unattended.credential))).toMatchObject({ status: 422, body: { reason: "god:secret_in_input" } });
      expect(calls.filter((c) => c.includes("propose_god_act"))).toEqual([]);
    } finally { db.query = query; }
  });
  it("the approval of an act from before the migration that holds a secret value: 412 with the reason, nothing applied, and the view says it", async () => {
    as(U.stephen);
    const p = await propose({ operation: "probe", subjectKind: "users", subjectId: U.outsider, subjectSha256: await digestOf("users", U.outsider) });
    expect(p).toMatchObject({ status: 201 });
    await state.db!.exec(`alter table god_acts disable trigger user`);
    await state.db!.query(`update god_acts set operation = 'rotate_service_credential', args = '{"p_credential_sha256": "a plain credential"}'::jsonb where id = $1`, [p.body.act_id]);
    await state.db!.exec(`alter table god_acts enable trigger user`);
    expect((await view(p.body.act_id)).body).toMatchObject({ state: "proposed", approval_state: "secret_in_input", can_approve: false });
    const r = await approve(p.body.act_id, p.body.statement_sha256);
    expect(r).toMatchObject({ status: 412, body: { reason: "god:secret_in_input" } }); expect(JSON.stringify(r.body)).not.toContain("a plain credential");
    expect((await view(p.body.act_id)).body).toMatchObject({ state: "stale" });
  });
  it("the start of a key inside words, and a short value, are not refused for that", async () => {
    as(U.stephen); const subjectSha256 = await digestOf("users", U.stephen);
    for (const p_on of [`sk- is how the key starts ${"x".repeat(20)}`, "sk-short"])
      expect((await propose({ operation: "set_notice_setting", subjectKind: "users", subjectId: U.stephen, subjectSha256, args: { p_on } })).body.reason, p_on).not.toBe("god:secret_in_input");
  });
});
