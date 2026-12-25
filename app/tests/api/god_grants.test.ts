// T-GOD02-02 deciding evidence, the grant routes (plan §6 row GOD-01; spec SPEC v0.18 REQ-GOD-01, REQ-GOD-03, AC-GOD-01): through
// POST /api/v1/admin/god/grants and /revocations S grants GOD to a person and to a service identity, the identity's grant refused
// 422 `standing_statement_missing` without the standing statement and recorded with it; S revokes the identity, and at its next
// request it acts without the role; a holder who is not S is refused 403 `not_owner`, also when the holder is an identity using its
// credential. The Organization screen's role list names every holder and marks the agents.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { boot, as, res, state, serverMock } from "./_harness";
import { U } from "../db";
import { GOD_STANDING_RISKS } from "@/domain/god";
import { admitted, endMembership, handedOut, member, outcome, q, queuedAsMember, queuedInAct, REMOVED, rpc, sentByServer, switchSdd, TAKEN_BACK, unattended, WAITS, waitingSetup, type Waiting } from "./_waiting_requests";
vi.mock("@/db/server", () => serverMock());
import { POST as register } from "@/app/api/v1/admin/identities/route";
import { POST as grants } from "@/app/api/v1/admin/god/grants/route";
import { POST as revocations } from "@/app/api/v1/admin/god/revocations/route";

const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://test.local${url}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const grant = (body: Record<string, unknown>, headers: Record<string, string> = {}) => res(grants(post("/api/v1/admin/god/grants", { requestId: randomUUID(), ...body }, headers)));
const revoke = (userId: string, headers: Record<string, string> = {}) => res(revocations(post("/api/v1/admin/god/revocations", { userId, requestId: randomUUID() }, headers)));
const STATEMENT = "This identity runs where no person directs the session; it may set aside any rule, and text it reads may mislead it (R-54).";
/** The statement that the grant keeps: the words, then the two risks that the application adds (T-GOD03-06). */
const FULL = `${STATEMENT}\n\n- ${GOD_STANDING_RISKS.lockOut}\n- ${GOD_STANDING_RISKS.auditLoss}`;
const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
let identity: string; let credential: string;
const newest = async () => (await state.db!.query<{ entry_kind: string; holder_id: string; statement_sha256: string | null }>(
  `select entry_kind, holder_id, statement_sha256 from god_record order by seq desc limit 1`)).rows[0];

beforeAll(async () => {
  await boot();
  const r = await res(register(post("/api/v1/admin/identities", { name: "grant agent", answerableUserId: U.stephen, unattended: true,
    expiresAt: new Date(Date.now() + 864e5).toISOString(), requestId: randomUUID() })));
  identity = r.body.identity_id; credential = r.body.credential;
});

describe("AC-GOD-01 through the routes", () => {
  it("S grants a person; the identity's grant is refused without the statement and recorded with its digest", async () => {
    as(U.stephen);
    expect(await grant({ userId: U.demo })).toMatchObject({ status: 201, body: { status: "granted", user_id: U.demo } });
    expect(await newest()).toMatchObject({ entry_kind: "grant", holder_id: U.demo, statement_sha256: null });
    expect(await grant({ userId: identity })).toMatchObject({ status: 422, body: { error: "UNPROCESSABLE", reason: "god:standing_statement_missing" } });
    expect(await grant({ userId: identity, standingStatement: "" })).toMatchObject({ status: 422, body: { reason: "god:standing_statement_missing" } });
    expect(await grant({ userId: identity, standingStatement: 42 })).toMatchObject({ status: 422 });
    const g = await grant({ userId: identity, standingStatement: STATEMENT });
    expect(g).toMatchObject({ status: 201, body: { status: "granted", user_id: identity, standing_statement: FULL, standing_statement_sha256: sha(FULL) } });
    expect(await newest()).toMatchObject({ entry_kind: "grant", holder_id: identity, statement_sha256: sha(FULL) });
  });
  it("a holder who is not S is refused 403 not_owner: the person by session, the identity by its credential", async () => {
    as(U.demo);
    expect(await grant({ userId: U.outsider })).toMatchObject({ status: 403, body: { error: "FORBIDDEN", reason: "god:not_owner" } });
    expect(await revoke(U.stephen)).toMatchObject({ status: 403, body: { reason: "god:not_owner" } });
    as(null);
    // with a credential, the reader refuses before the function runs: grants and revocations are S's, in a session (REQ-CH-06)
    expect(await grant({ userId: U.outsider }, { authorization: `Bearer ${credential}` })).toMatchObject({ status: 403, body: { reason: "channel:approval_needs_session" } });
    expect(await revoke(U.demo, { authorization: `Bearer ${credential}` })).toMatchObject({ status: 403, body: { reason: "channel:approval_needs_session" } });
    as(U.stephen);
  });
  it("S revokes the identity: one revocation entry, and at its next request it holds nothing", async () => {
    as(U.stephen);
    expect(await revoke(identity)).toMatchObject({ status: 200, body: { status: "revoked", user_id: identity } });
    expect(await newest()).toMatchObject({ entry_kind: "revocation", holder_id: identity });
    expect((await state.db!.query<{ r: boolean }>(`select is_current_god($1) as r`, [identity])).rows[0].r).toBe(false);
  });
});

// T-GOD03-11 (spec REQ-GOD-01; revision v0.37, DEC-548)
describe("a revocation ends the holder's waiting AI requests that cannot run any more (AC-GOD-01)", () => {
  let w: Waiting;
  beforeAll(async () => { as(U.stephen); w = await waitingSetup(); });
  const registered = async (purpose: "agent" | null) => {
    as(U.stephen);
    const r = await res(register(post("/api/v1/admin/identities", { name: `waiting ${randomUUID().slice(0, 8)}`, answerableUserId: U.stephen, unattended: false,
      ...(purpose ? { purpose } : {}), expiresAt: new Date(Date.now() + 864e5).toISOString(), requestId: randomUUID() })));
    const id = r.body.identity_id as string;
    await unattended(id);
    expect(await grant({ userId: id, standingStatement: STATEMENT })).toMatchObject({ status: 201 });
    return id;
  };
  /** The revocation by S with SDD on or off. SDD is on again after it. */
  const revokeWhile = async (sdd: "on" | "off", user: string) => {
    if (sdd === "off") await switchSdd("off");
    try { expect(await revoke(user)).toMatchObject({ status: 200, body: { status: "revoked" } }); } finally { if (sdd === "off") await switchSdd("on"); }
  };
  for (const sdd of ["on", "off"] as const) {
    it(`SDD ${sdd}: an agent account that stays a member loses the requests of the revoked holding's acts, queued and handed out, with holding_revoked`, async () => {
      const agent = await registered("agent"); await member(agent);
      const queued = await queuedInAct(w, agent), held = await queuedInAct(w, agent);
      await handedOut(held.job, agent);
      const own = await queuedAsMember(w, agent);
      const another = await registered("agent"); await member(another);
      const control = await queuedInAct(w, another);
      await revokeWhile(sdd, agent);
      expect(await outcome(queued.job)).toBe(TAKEN_BACK);
      expect(await outcome(held.job)).toBe(TAKEN_BACK);
      expect(await outcome(own)).toBe(WAITS);            // the account's own request as a member: no act queued it
      expect(await outcome(control.job)).toBe(WAITS);    // another holder's
      expect(await rpc("inference_job_view", { p_job: queued.job, p_actor: U.stephen })).toMatchObject({ status: "refused", state: "refused", reason: "holding_revoked" });
      expect(await q(`select inference_refusal_code('holding_revoked') as c`)).toEqual([{ c: "sdd:holding_revoked" }]);
    });
    it(`SDD ${sdd}: a revoked service identity that is not an agent account gets requester_not_member`, async () => {
      const job = await registered(null);
      const queued = await queuedInAct(w, job), held = await queuedInAct(w, job);
      await handedOut(held.job, job);
      await revokeWhile(sdd, job);
      expect(await outcome(queued.job)).toBe(REMOVED);
      expect(await outcome(held.job)).toBe(REMOVED);
    });
    it(`SDD ${sdd}: a revoked person keeps the requests of a project of which the person is a member, and loses the others`, async () => {
      const kept = await admitted(), gone = await admitted();
      for (const u of [kept, gone]) expect(await grant({ userId: u })).toMatchObject({ status: 201 });
      await member(kept);
      const own = await queuedAsMember(w, kept), inAct = await queuedInAct(w, kept);
      const outside = await queuedInAct(w, gone);                                  // queued in a GOD act, never a member
      await member(gone); const before = await queuedAsMember(w, gone), sent = await queuedAsMember(w, gone); await endMembership(gone);   // queued as a member, then removed
      await sentByServer(w, sent);
      for (const u of [kept, gone]) await revokeWhile(sdd, u);
      expect(await outcome(own)).toBe(WAITS);
      expect(await outcome(inAct.job)).toBe(WAITS);                               // a person's request names no act
      expect(await outcome(outside.job)).toBe(REMOVED);
      expect(await outcome(before)).toBe(REMOVED);
      // the server sent this one to a paid provider, which may charge for it: its cost counts (REQ-AI-07, DEC-323)
      expect(await outcome(sent)).toBe("refused requester_not_member settled counted");
    });
  }
  it("a revocation that ends no holding ends no request", async () => {
    const u = await admitted(); await member(u); const own = await queuedAsMember(w, u); await endMembership(u);
    as(U.stephen);
    expect(await revoke(u)).toMatchObject({ status: 200, body: { status: "unchanged" } });
    expect(await outcome(own)).toBe(WAITS);
  });
  it("the requests end after the GOD record's lock and before the entry of the holding", async () => {
    const [{ d }] = await q<{ d: string }>(`select pg_get_functiondef('revoke_god(uuid, uuid, uuid, text)'::regprocedure) as d`);
    // the entry takes the stream's lock, which is the last one (ADR-015 point 2)
    expect(d.indexOf("perform end_revoked_requests(")).toBeGreaterThan(d.indexOf("'god:record'"));
    expect(d.indexOf("perform end_revoked_requests(")).toBeLessThan(d.indexOf("perform god_holding_entry("));
  });
});
