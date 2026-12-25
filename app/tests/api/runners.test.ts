// T-RUN01-01 deciding evidence, the runner (plan §6 rows RUN-01, the API part, 91, the runner's part, and CH-01, the runner's
// session-only acts; spec SPEC v0.23 §31 REQ-RUN-01 to REQ-RUN-08, AC-RUN-01, AC-91; REQ-CH-06; ADR-019 points 4 and 6; DEC-248).
// S sets a runner, its profile and its caps, only in a browser session. A run without both caps set, or without an enabled profile,
// is refused. While the stop switch is set or a cap is reached, the API refuses the runner's claims and every write of its agent
// account (the reader's check), except two (revision v0.30; ADR-019 point 4): the spending report, in every state, and a spending
// request whose subject names the account's own runner, while a cap or the shared budget is reached, not while the stop switch is
// set. A spending report counts only while the runner is not stopped, has both caps, stays within its
// daily cap and has not reached a cap; the database records every other report as refused. S, or the approver of a project where the runner's agent
// account works, sets the stop switch; only S clears it, in a session. A granted spending request that names the runner adds an
// allowance. The runner's spending counts against the shared AI budget. The runner's states and refusal codes equal agents.ts's.
// Security-sensitive (access rules and spending): reviewed at high effort.
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { withSessionCode } from "../_session_code";
import { randomUUID } from "node:crypto";
import { vi } from "vitest";
import { boot, as, ctx, res, state, serverMock } from "./_harness";
import { U, withRollback } from "../db";
import { teamFixtures, rid } from "../team-fixtures";
import { credentialDigest, newCredential } from "@/domain/identities";
import { AGENT_CODES, RUNNER_REFUSALS, RUNNER_SILENT_MINUTES, RUNNER_SPEND_REFUSED_CAUSES, RUNNER_SPENDING_REQUEST_REFUSALS, RUNNER_STATES, WORK_ITEM_LEASE_MINUTES, WORK_ITEM_REPORT_STATES } from "@/domain/agents";
import { isApprovalRoute } from "@/domain/modules";
vi.mock("@/db/server", () => serverMock());
import { GET as listRunners, POST as setRunner } from "@/app/api/v1/runners/route";
import { POST as stop } from "@/app/api/v1/runners/[runnerId]/stop/route";
import { POST as clearStop } from "@/app/api/v1/runners/[runnerId]/stop/clearance/route";
import { POST as claim } from "@/app/api/v1/runners/me/claim/route";
import { POST as heartbeat } from "@/app/api/v1/runners/me/heartbeat/route";
import { POST as spend } from "@/app/api/v1/runners/me/spend/route";
import { POST as raise } from "@/app/api/v1/requests/route";
import { POST as grant } from "@/app/api/v1/requests/[requestId]/grant/route";
import { RUNNER_CHECK_EXEMPT, RUNNER_SPENDING_REQUEST_ROUTE } from "@/app/api/_lib";

const later = (days = 30) => new Date(Date.now() + days * 864e5).toISOString();
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await q<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
const send = (method: string, url: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://test.local${url}`, { method, headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const bearer = (credential: string) => ({ authorization: `Bearer ${credential}` });
const f = teamFixtures(() => state.db!);

type Agent = { id: string; credential: string };
let approver: string; let member: string; let project: string; let profile: string;

async function newAgent(name: string, inProject = true): Promise<Agent> {
  const credential = newCredential();
  const r = await rpc("register_service_identity", [name, U.stephen, false, "agent", later(), credentialDigest(credential), U.stephen, randomUUID(), "session"]);
  if (inProject) await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, r.identity_id, U.stephen]);
  return { id: r.identity_id, credential };
}
/** Run a route as the agent account, signed in by its credential (no session). */
async function asAgent<T>(call: () => Promise<T>): Promise<T> {
  as(null);
  try { return await call(); } finally { as(U.stephen); }
}
async function asPerson<T>(who: string, call: () => Promise<T>): Promise<T> {
  as(who);
  try { return await call(); } finally { as(U.stephen); }
}
const runnerBody = (agent: string, o: Partial<{ profileId: string | null; dailyCapUsd: number; monthlyCapUsd: number; providerLimitConfirmed: boolean }> = {}) =>
  ({ agentAccount: agent, name: `Runner ${randomUUID().slice(0, 8)}`, profileId: profile, dailyCapUsd: 10, monthlyCapUsd: 100,
     providerLimitConfirmed: true, requestId: randomUUID(), ...o });
/** S sets a ready runner for the agent account in a session: the route's answer. */
const setReady = (agent: string, o: Parameters<typeof runnerBody>[1] = {}) => res(setRunner(send("POST", "/api/v1/runners", runnerBody(agent, o))));
const claimAs = (a: Agent) => asAgent(() => res(claim(send("POST", "/api/v1/runners/me/claim", { requestId: randomUUID() }, bearer(a.credential)))));
const spendAs = (a: Agent, usd: number) => asAgent(() => res(spend(send("POST", "/api/v1/runners/me/spend", { usd, requestId: randomUUID() }, bearer(a.credential)))));
const raiseAs = (a: Agent, subject: Record<string, unknown> = { amount_usd: 1 }, kind = "spending") =>
  asAgent(() => res(raise(send("POST", "/api/v1/requests", { kind, projectId: project, subject, reason: "A model run.",
    ifGranted: "It runs.", ifDeclined: "It stops.", requestId: randomUUID() }, bearer(a.credential)))));
const today = async () => (await q<{ d: string }>(`select to_char(now() at time zone 'utc', 'YYYY-MM-DD') as d`))[0].d;
const workItem = async (a: Agent, light = false) =>
  (await rpc("create_work_item", [project, a.id, "example-org/example-repo", "main", "T-EX-01", "Do the work.", light, U.stephen, rid()])).work_item.id as string;
const runnerOf = async (a: Agent) => (await q<{ id: string }>(`select id from runners where agent_account = $1`, [a.id]))[0].id;
/** Runs `fn` in a transaction that is rolled back, inside a fixture GOD act applying in it that names `codes` and the subject (as
 *  tests/god_set_aside_core.test.ts writes one; cyberos.god_act names it, as god_run_operation does). */
const inAct = (codes: string[], kind: string, id: string, fn: () => Promise<void>) => withRollback(state.db!, async () => {
  const act = randomUUID();
  await q(`select set_config('cyberos.core_write', 'restore', true)`);
  await q(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256,
             state, applying_txid, approved_by, request_id)
           values ($1, $2, 'owner:fixture', 'gate2_accept', $3, $4, $5, $6, 's', encode(sha256('s'::bytea), 'hex'), 'applying', txid_current(), $2, $7)`,
    [act, U.stephen, codes, kind, id, "0".repeat(64), randomUUID()]);
  await q(`select set_config('cyberos.core_write', '', true)`);
  await q(`select set_config('cyberos.god_act', $1, true)`, [act]);
  await fn();
});
const stateOf = async (runner: string) => (await q<{ s: string }>(`select runner_state(r) as s from runners r where id = $1`, [runner]))[0].s;

beforeAll(async () => {
  await boot();
  approver = await f.person("Runner approver"); member = await f.person("Runner member");
  ({ project } = await f.project(approver, [member]));
  profile = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ($1, 'ollama', 'local', 'm', true, 'T1') returning id`, [`runner-${randomUUID()}`]))[0].id;
}, 120_000);
beforeEach(async () => { await q(`update org_policy set cap_usd = 100000 where id = 1`); });

describe("the declaration equals the database (plan §6 row 91, the runner's part; DEC-248 clause 1)", () => {
  it("each runner refusal is an agents.ts code, and the database's sentence and god_rule_texts() equal its sentence", async () => {
    for (const code of RUNNER_REFUSALS) {
      expect((await q<{ s: string }>(`select runner_refusal_sentence($1) as s`, [`agent:${code}`]))[0].s).toBe(AGENT_CODES[code]);
      // the refusal the claim and the report raise carries the same code and sentence
      await expect(q(`select runner_refuse($1)`, [`agent:${code}`])).rejects.toThrow(`ERR_FORBIDDEN: [agent:${code}] ${AGENT_CODES[code]}`);
    }
    for (const code of [...RUNNER_REFUSALS, "runner_limit_not_confirmed", "not_runner_manager", "lease_lost", "runner_spend_refused"] as const) {
      const rows = await q<{ s: string }>(`select sentence as s from god_rule_texts() where code = $1`, [`agent:${code}`]);
      expect([code, rows.map((r) => r.s)]).toEqual([code, [AGENT_CODES[code]]]);
    }
  });
  it("the silent time and the lease are agents.ts's 15 minutes", async () => {
    const v = await res(listRunners(new Request("http://test.local/api/v1/runners")));
    expect([v.body.silent_minutes, v.body.lease_minutes]).toEqual([RUNNER_SILENT_MINUTES, WORK_ITEM_LEASE_MINUTES]);
    // one function for each, which the functions of the runner call (state audit L-3 of 598bb4c6f)
    const m = (await q<{ s: number; l: number }>(`select extract(epoch from runner_silent_interval()) / 60 as s, extract(epoch from work_item_lease_interval()) / 60 as l`))[0];
    expect([Number(m.s), Number(m.l)]).toEqual([RUNNER_SILENT_MINUTES, WORK_ITEM_LEASE_MINUTES]);
    for (const fn of ["runner_state", "claim_work_item", "heartbeat_runner", "report_work_item", "runners_view"]) {
      const src = (await q<{ s: string }>(`select string_agg(prosrc, ' ') as s from pg_proc where proname = $1`, [fn]))[0].s;
      expect([fn, /interval '15 minutes'|\b15\b/.test(src)]).toEqual([fn, false]);
    }
  });
  it("the causes of a refused spending report are agents.ts's (state audit L-3 of 598bb4c6f)", async () => {
    const def = (await q<{ d: string }>(`select pg_get_constraintdef(oid) as d from pg_constraint where conrelid = 'runner_spend_refused'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%cause%'`))[0].d;
    expect([...def.matchAll(/'([a-z_]+)'::text/g)].map((x) => x[1])).toEqual([...RUNNER_SPEND_REFUSED_CAUSES]);
  });
  it("runner_caps_reached decides a cap reached once, in numeric (state audit L-1 of 598bb4c6f)", async () => {
    const a = await newAgent("Caps reached agent");
    await setReady(a.id);
    const r = await runnerOf(a);
    const reached = async () => (await q<{ c: { day: boolean; month: boolean } }>(`select runner_caps_reached(r) as c from runners r where id = $1`, [r]))[0].c;
    expect(await reached()).toEqual({ day: false, month: false });
    await q(`update runners set daily_cap_usd = 0.3 where id = $1`, [r]);
    await q(`insert into runner_spend (runner_id, usd) values ($1, 0.1), ($1, 0.2)`, [r]);
    expect(await reached()).toEqual({ day: true, month: false });
    expect((await q<{ v: string[] }>(`select runner_refusals(r) as v from runners r where id = $1`, [r]))[0].v).toContain("agent:runner_cap_reached");
  });
  it("runner_state gives each of agents.ts's four states, and no other", async () => {
    const a = await newAgent("States agent");
    await setReady(a.id);
    const r = await runnerOf(a);
    const seen = new Set<string>();
    seen.add(await stateOf(r));                                                  // never heard from
    await claimAs(a); seen.add(await stateOf(r));                                // heard from now
    await q(`update runners set daily_cap_usd = 0.0001 where id = $1`, [r]); await spendAs(a, 0.0001); seen.add(await stateOf(r));
    await rpc("set_runner_stop", [r, U.stephen, rid()]); seen.add(await stateOf(r));
    expect([...seen].sort()).toEqual([...RUNNER_STATES].sort());
  });
  it("the spending report and the heartbeat pass the reader's check in every state; a spending request for the own runner at a cap or the budget; the caps and the clear are approval routes", () => {
    // revision v0.33, DEC-531 (ADR-019 point 4): the heartbeat is the third write that passes in other states
    expect([...RUNNER_CHECK_EXEMPT]).toEqual(["/api/v1/runners/me/spend", "/api/v1/runners/me/heartbeat"]);
    // revision v0.30, Q5b A (ADR-019 point 4): a cap or the shared budget, never the stop switch
    expect([RUNNER_SPENDING_REQUEST_ROUTE, [...RUNNER_SPENDING_REQUEST_REFUSALS]]).toEqual(["POST /api/v1/requests", ["runner_cap_reached", "runner_budget_reached"]]);
    const id = randomUUID();
    expect([isApprovalRoute("POST", "/api/v1/runners"), isApprovalRoute("POST", `/api/v1/runners/${id}/stop/clearance`)]).toEqual([true, true]);
    expect([isApprovalRoute("GET", "/api/v1/runners"), isApprovalRoute("POST", `/api/v1/runners/${id}/stop`),
      isApprovalRoute("POST", "/api/v1/runners/me/claim"), isApprovalRoute("POST", "/api/v1/work-items")]).toEqual([false, false, false, false]);
  });
});

describe("S sets a runner and its caps only in a session (REQ-RUN-03, REQ-RUN-04, REQ-CH-06; plan §6 row CH-01)", () => {
  it("S's session makes the runner and then changes it; one runner for each agent account", async () => {
    const a = await newAgent("Set agent");
    const made = await setReady(a.id);
    expect([made.status, made.body.status, made.body.runner.agent_account]).toEqual([200, "created", a.id]);
    const changed = await setReady(a.id, { dailyCapUsd: 5 });
    expect([changed.status, changed.body.status, changed.body.runner.id, Number(changed.body.runner.daily_cap_usd)]).toEqual([200, "changed", made.body.runner.id, 5]);
    expect((await q(`select 1 from runners where agent_account = $1`, [a.id])).length).toBe(1);
  });
  it("any bearer is refused on the route, the agent's credential included; the function refuses the channel agent", async () => {
    const a = await newAgent("Bearer agent");
    const r = await asAgent(() => res(setRunner(send("POST", "/api/v1/runners", runnerBody(a.id), bearer(a.credential)))));
    expect([r.status, r.body.reason]).toEqual([403, "channel:approval_needs_session"]);
    await expect(rpc("set_runner", [a.id, "R", profile, 10, 100, true, U.stephen, rid(), "agent"])).rejects.toThrow(/\[channel:approval_needs_session\]/);
    await expect(rpc("clear_runner_stop", [randomUUID(), U.stephen, rid(), "paired"])).rejects.toThrow(/\[channel:approval_needs_session\]/);
  });
  it("anyone but S is refused core:not_owner; a profile without S's confirmation of the provider's limit is refused", async () => {
    const a = await newAgent("Owner agent");
    const byApprover = await asPerson(approver, () => res(setRunner(send("POST", "/api/v1/runners", runnerBody(a.id)))));
    expect([byApprover.status, byApprover.body.reason]).toEqual([403, "core:not_owner"]);
    const unconfirmed = await setReady(a.id, { providerLimitConfirmed: false });
    expect([unconfirmed.status, unconfirmed.body.reason]).toEqual([422, "agent:runner_limit_not_confirmed"]);
    expect((await q(`select 1 from runners where agent_account = $1`, [a.id])).length).toBe(0);
  });
  it("a cap of the wrong shape is refused 422; a person or a job identity is no agent account (404)", async () => {
    const a = await newAgent("Shape agent");
    // a cap is above 0 and below 100000000 (review of 8ed0ce58e, M-7)
    for (const caps of [{ dailyCapUsd: 0 }, { dailyCapUsd: -1 }, { dailyCapUsd: 200, monthlyCapUsd: 100 },
      { dailyCapUsd: 1, monthlyCapUsd: 100000000 }, { dailyCapUsd: 100000000, monthlyCapUsd: 100000000 }]) {
      const r = await setReady(a.id, caps);
      expect([JSON.stringify(caps), r.status, r.body.reason]).toEqual([JSON.stringify(caps), 422, "core:input_shape"]);
    }
    expect((await setReady(member)).status).toBe(404);
  });
});

describe("a run needs both caps and an enabled profile (REQ-RUN-03, REQ-RUN-04, REQ-RUN-07; AC-RUN-01)", () => {
  it("a runner whose cap is unset is refused agent:runner_caps_unset at its claim", async () => {
    const a = await newAgent("Unset agent");
    await q(`insert into runners (agent_account, name, created_by) values ($1, 'Unset', $2)`, [a.id, U.stephen]);
    const r = await claimAs(a);
    expect([r.status, r.body.reason]).toEqual([403, "agent:runner_caps_unset"]);
  });
  it("a runner with no profile, or a profile S disabled, is refused agent:runner_profile_not_enabled", async () => {
    const a = await newAgent("Profile agent");
    await setReady(a.id, { profileId: null });
    expect((await claimAs(a)).body.reason).toBe("agent:runner_profile_not_enabled");
    const off = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ($1, 'ollama', 'local', 'm', false, 'T1') returning id`, [`off-${randomUUID()}`]))[0].id;
    await setReady(a.id, { profileId: off });
    expect((await claimAs(a)).body.reason).toBe("agent:runner_profile_not_enabled");
    await setReady(a.id);
    expect((await claimAs(a)).status).toBe(200);
  });
  it("the reader's write check reads only the stop switch, a cap reached and the shared budget (ADR-019 point 4)", async () => {
    // a cap not set and a profile not enabled refuse the claim only
    const a = await newAgent("Write unset agent");
    await q(`insert into runners (agent_account, name, created_by) values ($1, 'Unset', $2)`, [a.id, U.stephen]);
    expect((await raiseAs(a)).status).toBe(200);
    expect(await rpc("runner_write_check", [a.id])).toMatchObject({ may_write: true, refusal: null });
    const b = await newAgent("Write profile agent");
    await setReady(b.id, { profileId: null });
    expect((await raiseAs(b)).status).toBe(200);
    expect((await claimAs(b)).body.reason).toBe("agent:runner_profile_not_enabled");
  });
  it("an agent account that has no runner gets 404 at the claim", async () => {
    const a = await newAgent("No runner agent");
    expect((await claimAs(a)).status).toBe(404);
  });
});

describe("the stop switch (REQ-RUN-07; AC-RUN-01)", () => {
  it("the project's approver sets it; the claims and every write of the agent account are refused agent:runner_stopped", async () => {
    const a = await newAgent("Stop agent");
    const r = (await setReady(a.id)).body.runner.id as string;
    const set = await asPerson(approver, () => res(stop(send("POST", `/api/v1/runners/${r}/stop`, { requestId: randomUUID() }), ctx({ runnerId: r }))));
    expect([set.status, set.body.status, set.body.runner.state]).toEqual([200, "stopped", "stopped"]);
    expect((await claimAs(a)).body.reason).toBe("agent:runner_stopped");
    // a write on another route: the reader refuses it before the route runs
    const write = await raiseAs(a);
    expect([write.status, write.body.reason]).toEqual([403, "agent:runner_stopped"]);
    // a spending request for its own runner too: a stopped runner asks for nothing (revision v0.30, Q5b A)
    const own = await raiseAs(a, { amount_usd: 1, runner: r, day: await today() });
    expect([own.status, own.body.reason]).toEqual([403, "agent:runner_stopped"]);
    // a spending report of a stopped runner is recorded as refused and never counts (REQ-RUN-07; review of 64814ecab, H1)
    const spent = await spendAs(a, 0.5);
    expect([spent.status, spent.body]).toEqual([403, expect.objectContaining({ reason: "agent:runner_spend_refused", cause: "stopped",
      may_write: false, refusal: "agent:runner_stopped" })]);
    expect(await q(`select usd::text, cause from runner_spend_refused where runner_id = $1`, [r])).toEqual([{ usd: "0.5000", cause: "stopped" }]);
    expect(await q(`select 1 from runner_spend where runner_id = $1`, [r])).toEqual([]);
  });
  it("a member who is not an approver does not see the runner (404); the agent account itself is refused agent:not_runner_manager", async () => {
    const a = await newAgent("Manager agent");
    const r = (await setReady(a.id)).body.runner.id as string;
    const byMember = await asPerson(member, () => res(stop(send("POST", `/api/v1/runners/${r}/stop`, { requestId: randomUUID() }), ctx({ runnerId: r }))));
    expect(byMember.status).toBe(404);
    const bySelf = await asAgent(() => res(stop(send("POST", `/api/v1/runners/${r}/stop`, { requestId: randomUUID() }, bearer(a.credential)), ctx({ runnerId: r }))));
    expect([bySelf.status, bySelf.body.reason]).toEqual([403, "agent:not_runner_manager"]);
  });
  it("only S clears it, in a session: the approver is refused core:not_owner and a bearer channel:approval_needs_session", async () => {
    const a = await newAgent("Clear agent");
    const r = (await setReady(a.id)).body.runner.id as string;
    await rpc("set_runner_stop", [r, approver, rid()]);
    const byApprover = await asPerson(approver, () => res(clearStop(send("POST", `/api/v1/runners/${r}/stop/clearance`, { requestId: randomUUID() }), ctx({ runnerId: r }))));
    expect([byApprover.status, byApprover.body.reason]).toEqual([403, "core:not_owner"]);
    const byBearer = await asAgent(() => res(clearStop(send("POST", `/api/v1/runners/${r}/stop/clearance`, { requestId: randomUUID() }, bearer(a.credential)), ctx({ runnerId: r }))));
    expect([byBearer.status, byBearer.body.reason]).toEqual([403, "channel:approval_needs_session"]);
    const byS = await res(clearStop(send("POST", `/api/v1/runners/${r}/stop/clearance`, { requestId: randomUUID() }), ctx({ runnerId: r })));
    expect([byS.status, byS.body.status]).toEqual([200, "cleared"]);
    expect((await claimAs(a)).status).toBe(200);
  });
});

describe("the caps and the shared budget (REQ-RUN-03, REQ-RUN-04; ADR-019 point 4; AC-RUN-01)", () => {
  it("at the daily cap the runner pauses; its writes are refused; S's grant of a spending request for the day lets it go on", async () => {
    const a = await newAgent("Cap agent");
    const r = (await setReady(a.id, { dailyCapUsd: 2, monthlyCapUsd: 50 })).body.runner.id as string;
    expect((await spendAs(a, 1.5)).body.may_write).toBe(true);
    expect((await spendAs(a, 1)).body).toMatchObject({ may_write: false, refusal: "agent:runner_cap_reached" });
    expect(await stateOf(r)).toBe("paused_at_cap");
    expect((await claimAs(a)).body.reason).toBe("agent:runner_cap_reached");
    expect((await raiseAs(a)).body.reason).toBe("agent:runner_cap_reached");
    // revision v0.30, Q5b A: a spending request whose subject names its own runner passes the reader; one that names another
    // runner, and a request of another kind, are refused with the cap's code
    const day = await today();
    const other = await newAgent("Cap other agent");
    const otherRunner = (await setReady(other.id)).body.runner.id as string;
    const own = await raiseAs(a, { amount_usd: 1, runner: r.toUpperCase(), day });
    expect([own.status, own.body.status, own.body.request?.kind]).toEqual([200, "raised", "spending"]);
    expect((await raiseAs(a, { amount_usd: 1, runner: otherRunner, day })).body.reason).toBe("agent:runner_cap_reached");
    expect((await raiseAs(a, { amount_usd: 1, runner: r, day }, "open_choice")).body.reason).toBe("agent:runner_cap_reached");
    // a person raises the spending request; S grants it in a session
    const asked = await asPerson(approver, () => res(raise(send("POST", "/api/v1/requests", { kind: "spending", projectId: project,
      subject: { amount_usd: 5, runner: r, day }, reason: "The runner needs more today.", ifGranted: "It goes on.", ifDeclined: "It waits.",
      requestId: randomUUID() }))));
    expect(asked.status).toBe(200);
    const g = await res(grant(send("POST", `/api/v1/requests/${asked.body.request.id}/grant`, { requestId: randomUUID() }), ctx({ requestId: asked.body.request.id })));
    expect(g.body.status).toBe("granted");
    expect(await q(`select usd::text, applies_to_day::text, applies_to_month from runner_allowances where request_id = $1`, [asked.body.request.id]))
      .toEqual([{ usd: "5.0000", applies_to_day: day, applies_to_month: null }]);
    expect(await stateOf(r)).not.toBe("paused_at_cap");
    expect((await claimAs(a)).status).toBe(200);
  });
  it("the monthly cap counts the month in UTC; a spend of an earlier month does not count", async () => {
    const a = await newAgent("Month agent");
    const r = (await setReady(a.id, { dailyCapUsd: 5, monthlyCapUsd: 6 })).body.runner.id as string;
    await q(`insert into runner_spend (runner_id, usd, at) values ($1, 100, now() - interval '40 days')`, [r]);
    await q(`insert into runner_spend (runner_id, usd, at) values ($1, 4, date_trunc('month', now() at time zone 'utc') at time zone 'utc')`, [r]);
    expect((await claimAs(a)).status).toBe(200);
    await spendAs(a, 2);
    expect((await claimAs(a)).body.reason).toBe("agent:runner_cap_reached");
  });
  it("the runners' spending counts against the shared AI budget, and reaching it pauses the runner", async () => {
    const a = await newAgent("Budget agent");
    await setReady(a.id, { dailyCapUsd: 1000, monthlyCapUsd: 1000 });
    const before = await rpc("allowance_status", []);
    await spendAs(a, 3);
    const after = await rpc("allowance_status", []);
    expect(Number(after.runner_usd) - Number(before.runner_usd)).toBeCloseTo(3);
    const used = Number(after.reserved_usd) + Number(after.settled_usd) + Number(after.runner_usd);
    await q(`update org_policy set cap_usd = $1 where id = 1`, [used]);
    expect((await claimAs(a)).body.reason).toBe("agent:runner_budget_reached");
    // revision v0.30, Q5b A: at the shared budget a spending request for its own runner passes the reader; another write does not
    const r = await runnerOf(a);
    const own = await raiseAs(a, { amount_usd: 1, runner: r, month: (await today()).slice(0, 7) });
    expect([own.status, own.body.status]).toEqual([200, "raised"]);
    expect((await raiseAs(a)).body.reason).toBe("agent:runner_budget_reached");
    // reserve_allowance counts the runners' spending: a paid AI job finds no room
    expect((await rpc("reserve_allowance", [null, 0.01, U.stephen, rid()])).reason).toBe("sdd:allowance_cap");
  });
  it("a spending subject that names a runner has the shape {amount_usd, runner, day | month}", async () => {
    const a = await newAgent("Shape spend agent");
    const r = (await setReady(a.id)).body.runner.id as string;
    for (const subject of [{ amount_usd: 1, runner: r }, { amount_usd: 1, runner: r, day: "2026-02-30" }, { amount_usd: 1, runner: r, month: "2026-13" },
      { amount_usd: 1, runner: r, day: "2026-12-01", month: "2026-12" }, { amount_usd: 1, runner: randomUUID(), month: "2026-12" },
      { amount_usd: 1, runner: r, month: "2026-12", extra: 1 },
      // the amount: a number above 0 and at most 100000 (review of 64814ecab, M5)
      { amount_usd: 100001, runner: r, month: "2026-12" }, { amount_usd: 0, runner: r, month: "2026-12" },
      { amount_usd: "5", runner: r, month: "2026-12" }, { runner: r, month: "2026-12" },
      // at least 0.0001 and at most 4 decimals, as runner_allowances.usd holds it (review of 8ed0ce58e, M-7)
      { amount_usd: 0.00001, runner: r, month: "2026-12" }, { amount_usd: 1.23456, runner: r, month: "2026-12" }]) {
      const x = await asPerson(approver, () => res(raise(send("POST", "/api/v1/requests", { kind: "spending", projectId: project, subject,
        reason: "r", ifGranted: "g", ifDeclined: "d", requestId: randomUUID() }))));
      expect([JSON.stringify(subject), x.status, x.body.reason]).toEqual([JSON.stringify(subject), 422, "core:input_shape"]);
    }
  });
  it("a spending report below 0 or above 100000 is refused 422", async () => {
    const a = await newAgent("Spend shape agent");
    await setReady(a.id);
    expect((await spendAs(a, -1)).status).toBe(422);
    expect((await spendAs(a, 100001)).status).toBe(422);
  });
  it("an inflated report cannot use up the shared budget: a report above the daily cap, or one after a cap is reached, is refused and recorded (security review, budget integrity)", async () => {
    const a = await newAgent("Inflated spend agent");
    const r = (await setReady(a.id, { dailyCapUsd: 10, monthlyCapUsd: 100 })).body.runner.id as string;
    const shared = async () => Number((await rpc("allowance_status", [])).runner_usd);
    const before = await shared();
    // one report above the daily cap: the provider's limit on the key is no higher than the daily cap (REQ-RUN-04), so a real
    // report is never above it
    const big = await spendAs(a, 99999);
    expect([big.status, big.body.reason]).toEqual([403, "agent:runner_spend_refused"]);
    expect(await shared()).toBeCloseTo(before);
    // the report that reaches the cap counts. Each report after it is refused, and so is each report of a stopped runner.
    expect((await spendAs(a, 10)).body).toMatchObject({ status: "recorded", may_write: false, refusal: "agent:runner_cap_reached" });
    expect((await spendAs(a, 10)).body).toMatchObject({ reason: "agent:runner_spend_refused", cause: "cap_reached", refusal: "agent:runner_cap_reached" });
    await rpc("set_runner_stop", [r, U.stephen, rid()]);
    for (let i = 0; i < 2; i++) expect((await spendAs(a, 10)).body).toMatchObject({ reason: "agent:runner_spend_refused", cause: "stopped" });
    expect(await shared()).toBeCloseTo(before + 10);
    // every refused report is recorded, and the owner sees it on the runner
    expect(await q(`select usd::text, cause from runner_spend_refused where runner_id = $1 order by at, usd`, [r]))
      .toEqual([{ usd: "99999.0000", cause: "above_daily_cap" }, { usd: "10.0000", cause: "cap_reached" }, ...Array(2).fill({ usd: "10.0000", cause: "stopped" })]);
    const v = (await res(listRunners(new Request("http://test.local/api/v1/runners")))).body.runners.find((x: { id: string }) => x.id === r);
    expect([v.refused_spend.month_count, Number(v.refused_spend.month_usd)]).toEqual([4, 100029]);
  });
  it("the sums of the day and of the month count from the start of the UTC day and month (ranges on `at`)", async () => {
    const a = await newAgent("Range agent");
    const r = (await setReady(a.id, { dailyCapUsd: 50, monthlyCapUsd: 500 })).body.runner.id as string;
    await q(`insert into runner_spend (runner_id, usd, at) values ($1, 1, date_trunc('day', now() at time zone 'utc') at time zone 'utc'),
               ($1, 2, (date_trunc('day', now() at time zone 'utc') at time zone 'utc') - interval '1 microsecond'),
               ($1, 4, date_trunc('month', now() at time zone 'utc') at time zone 'utc'),
               ($1, 8, (date_trunc('month', now() at time zone 'utc') at time zone 'utc') - interval '1 microsecond')`, [r]);
    const s = (await q<{ s: { day_usd: number; month_usd: number } }>(`select runner_spending(x) as s from runners x where id = $1`, [r]))[0].s;
    // the start of the day counts, the moment before it does not; the same for the month (on the first day of a month both
    // starts are the same moment)
    const first = (await q<{ f: boolean }>(`select extract(day from now() at time zone 'utc') = 1 as f`))[0].f;
    expect([Number(s.day_usd), Number(s.month_usd)]).toEqual(first ? [5, 5] : [1, 7]);
    // the shared budget's sum gives what the month's text compare gave before the ranges
    expect((await q<{ same: boolean }>(`select runner_spend_in_period(current_period()) = (select coalesce(sum(usd), 0) from runner_spend
      where to_char(at at time zone 'utc', 'YYYY-MM') = current_period()) as same`))[0].same).toBe(true);
  });
});

describe("heard from, and the reads (REQ-RUN-05)", () => {
  it("a runner not heard from for 15 minutes reads not_heard_from; a heartbeat makes it working again", async () => {
    const a = await newAgent("Heartbeat agent");
    const r = (await setReady(a.id)).body.runner.id as string;
    await q(`update runners set last_seen_at = now() - interval '16 minutes' where id = $1`, [r]);
    expect(await stateOf(r)).toBe("not_heard_from");
    const h = await asAgent(() => res(heartbeat(send("POST", "/api/v1/runners/me/heartbeat", { requestId: randomUUID() }, bearer(a.credential)))));
    expect([h.status, h.body.runner.state]).toEqual([200, "working"]);
  });
  it("S reads every runner; the approver reads the runners of its project's agent accounts; a member reads none; an agent reads its own", async () => {
    const a = await newAgent("Read agent"); const other = await newAgent("Other agent", false);
    await setReady(a.id); await setReady(other.id);
    const ids = (b: { runners: { agent_account: string }[] }) => b.runners.map((x) => x.agent_account);
    const byS = await res(listRunners(new Request("http://test.local/api/v1/runners")));
    expect(ids(byS.body)).toEqual(expect.arrayContaining([a.id, other.id]));
    expect(byS.body.can_set_runners).toBe(true);
    const byApprover = await asPerson(approver, () => res(listRunners(new Request("http://test.local/api/v1/runners"))));
    expect(ids(byApprover.body)).toContain(a.id);
    expect(ids(byApprover.body)).not.toContain(other.id);
    expect(byApprover.body.can_set_runners).toBe(false);
    const byMember = await asPerson(member, () => res(listRunners(new Request("http://test.local/api/v1/runners"))));
    expect(byMember.body.runners).toEqual([]);
    const bySelf = await asAgent(() => res(listRunners(new Request("http://test.local/api/v1/runners", { headers: bearer(a.credential) }))));
    expect(ids(bySelf.body)).toEqual([a.id]);
  });
  it("the current work of a runner lists only the work items the reader reads (review of 64814ecab, M3)", async () => {
    const other = await f.project(await f.person("Work other approver"), []);
    const a = await newAgent("Two project agent");
    await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [other.project, a.id, U.stephen]);
    await setReady(a.id);
    const w = (await rpc("create_work_item", [other.project, a.id, "example-org/example-repo", "main", "T-EX-09", "Do it.", false, U.stephen, rid()])).work_item.id;
    expect((await claimAs(a)).body.work_item.id).toBe(w);
    const work = (b: { runners: { agent_account: string; current_work: { id: string }[] }[] }) =>
      b.runners.find((x) => x.agent_account === a.id)!.current_work.map((x) => x.id);
    expect(work((await res(listRunners(new Request("http://test.local/api/v1/runners")))).body)).toEqual([w]);
    // the approver of the first project reads the runner but not the work item of the other project
    expect(work((await asPerson(approver, () => res(listRunners(new Request("http://test.local/api/v1/runners"))))).body)).toEqual([]);
  });
  it("an agent account that left the project no longer reads its work item there (review of 8ed0ce58e, M-6)", async () => {
    const other = await f.project(await f.person("Read left approver"), []);
    const a = await newAgent("Read leaving agent");
    await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [other.project, a.id, U.stephen]);
    await setReady(a.id);
    const w = (await rpc("create_work_item", [other.project, a.id, "example-org/example-repo", "main", "T-EX-11", "Do it.", false, U.stephen, rid()])).work_item.id;
    const ids = async () => ((await rpc("work_items_view", [a.id, null])).work_items as { id: string }[]).map((x) => x.id);
    expect(await ids()).toContain(w);
    expect((await rpc("work_item_view", [w, a.id]))?.id).toBe(w);
    await q(`update memberships set effective_to = now() where project_id = $1 and user_id = $2`, [other.project, a.id]);
    expect(await ids()).not.toContain(w);
    expect(await rpc("work_item_view", [w, a.id])).toBeNull();
    expect((await rpc("work_item_view", [w, U.stephen])).id).toBe(w);   // S still reads it
  });
  it("the heartbeat and the heavy count leave out the work items of a project the account left (review of 64814ecab, M4)", async () => {
    const other = await f.project(await f.person("Left approver"), []);
    const a = await newAgent("Leaving agent");
    await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [other.project, a.id, U.stephen]);
    await setReady(a.id);
    const left = (await rpc("create_work_item", [other.project, a.id, "example-org/example-repo", "main", "T-EX-10", "Do it.", false, U.stephen, rid()])).work_item.id;
    expect((await claimAs(a)).body.work_item.id).toBe(left);
    const here = await workItem(a);
    await q(`update memberships set effective_to = now() where project_id = $1 and user_id = $2`, [other.project, a.id]);
    await q(`update work_items set lease_until = now() + interval '1 minute' where id = $1`, [left]);
    const lease = async (id: string) => (await q<{ l: string }>(`select lease_until::text as l from work_items where id = $1`, [id]))[0].l;
    const before = await lease(left);
    expect((await asAgent(() => res(heartbeat(send("POST", "/api/v1/runners/me/heartbeat", { requestId: randomUUID() }, bearer(a.credential)))))).status).toBe(200);
    expect(await lease(left)).toBe(before);
    // the heavy item of the project it left does not hold back a heavy item of a project where it is a member
    expect((await claimAs(a)).body.work_item.id).toBe(here);
  });
  it("the reader passes an agent account that has no runner, and reads of a refused runner", async () => {
    const a = await newAgent("Free agent");
    expect((await raiseAs(a)).status).toBe(200);
    const b = await newAgent("Read stopped agent");
    const r = (await setReady(b.id)).body.runner.id as string;
    await rpc("set_runner_stop", [r, U.stephen, rid()]);
    const read = await asAgent(() => res(listRunners(new Request("http://test.local/api/v1/runners", { headers: bearer(b.credential) }))));
    expect([read.status, read.body.runners[0].state, read.body.runners[0].refusal]).toEqual([200, "stopped", "agent:runner_stopped"]);
  });
});

describe("the full path of a GOD act on each subject kind of the runner (review of 8ed0ce58e, L-6)", () => {
  /** A person who holds GOD, is no member and manages no runner, proposes the act; the holder approves it, and god_run_operation
   *  runs the operation as the holder in the approval's transaction. All of it is rolled back. */
  const fullPath = async (op: string, codes: string[], kind: string, id: string, args: Record<string, unknown>) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the operation's jsonb answer
    let result: any;
    await withRollback(state.db!, async () => {
      const holder = await f.person("Runner GOD holder");
      await rpc("grant_god", [holder, U.stephen, rid()]);
      const subject = (await q<{ d: string }>(`select god_act_subject_sha256($1, $2, $3, god_operation_input($1, $4::jsonb, $3)) as d`,
        [op, kind, id, JSON.stringify(args)]))[0].d;
      const act = await rpc("propose_god_act", [op, JSON.stringify(await withSessionCode(q, op, codes, kind, id, args, holder)), kind, id, subject, JSON.stringify(args), null, null, holder, rid()]);
      const applied = await rpc("approve_god_act", [act.act_id, act.statement_sha256, holder, rid()]);
      expect(applied, op).toMatchObject({ status: "applied", state: "applied" });
      result = applied.result;
    });
    return result;
  };
  it("users: set_runner, its rule codes set aside for the agent account named", async () => {
    const a = await newAgent("Full path users agent");
    const result = await fullPath("set_runner", ["core:not_owner", "agent:runner_limit_not_confirmed", "channel:approval_needs_session"], "users", a.id,
      { p_name: "Full path runner", p_profile: profile, p_daily_cap_usd: 5, p_monthly_cap_usd: 50, p_provider_limit_confirmed: false });
    expect(result.runner).toMatchObject({ agent_account: a.id, daily_cap_usd: 5 });
  });
  it("runners: set_runner_stop by a person who does not manage the runner", async () => {
    const a = await newAgent("Full path runners agent");
    const r = (await setReady(a.id)).body.runner.id as string;
    expect((await fullPath("set_runner_stop", ["agent:not_runner_manager"], "runners", r, {})).status).toBe("stopped");
  });
  it("work_items: stop_work_item by a person who is not the project's approver", async () => {
    const a = await newAgent("Full path items agent");
    await setReady(a.id);
    const w = await workItem(a);
    expect((await fullPath("stop_work_item", ["agent:not_runner_manager"], "work_items", w, {})).status).toBe("stopped");
  });
  it("projects: create_work_item by a person who is no member of the project", async () => {
    const a = await newAgent("Full path projects agent");
    await setReady(a.id);
    const result = await fullPath("create_work_item", ["C-06-membership", "agent:not_runner_manager"], "projects", project,
      { p_agent_account: a.id, p_repository: "example-org/example-repo", p_base_branch: "main", p_task_ref: "T-EX-12", p_instructions: "Do it.", p_light: false });
    expect(result.work_item).toMatchObject({ project_id: project, agent_account: a.id });
  });
});

describe("a work item heavy or light; the second heavy one waits (REQ-RUN-07; AC-RUN-01)", () => {
  it("a runner holds one heavy work item at a time and still takes a light one", async () => {
    const a = await newAgent("Heavy agent");
    await setReady(a.id);
    const h1 = await workItem(a); const h2 = await workItem(a); const l1 = await workItem(a, true);
    expect((await claimAs(a)).body.work_item.id).toBe(h1);
    expect((await claimAs(a)).body.work_item.id).toBe(l1);
    expect((await claimAs(a)).body.status).toBe("none");
    await rpc("report_work_item", [h1, "done", "Finished.", a.id, rid()]);
    expect((await claimAs(a)).body.work_item.id).toBe(h2);
  });
});

describe("a GOD act that names a runner's rule code sets it aside (AC-89; ADR-019; REQ-AGT-03; review of 64814ecab, H2)", () => {
  it("agent:not_runner_manager: an act on the runner lets a member set its stop switch; another subject or code does not", async () => {
    const a = await newAgent("GOD stop agent");
    const r = (await setReady(a.id)).body.runner.id as string;
    await inAct(["agent:not_runner_manager"], "runners", r, async () => {
      expect((await rpc("set_runner_stop", [r, member, rid()])).status).toBe("stopped");
    });
    // the person does not read the runner: not found, with the rule's code (DEC-160; review of 8ed0ce58e, M-5)
    await inAct(["agent:not_runner_manager"], "runners", randomUUID(), async () => {
      await expect(rpc("set_runner_stop", [r, member, rid()])).rejects.toThrow(/^ERR_NOT_FOUND: \[agent:not_runner_manager\]/);
    });
    await inAct(["C-26"], "runners", r, async () => {
      await expect(rpc("set_runner_stop", [r, member, rid()])).rejects.toThrow(/^ERR_NOT_FOUND: \[agent:not_runner_manager\]/);
    });
  });
  it("agent:runner_stopped and agent:runner_cap_reached: an act on the agent account's own record lets the claim through", async () => {
    const a = await newAgent("GOD claim agent");
    const r = (await setReady(a.id, { dailyCapUsd: 1, monthlyCapUsd: 10 })).body.runner.id as string;
    await rpc("set_runner_stop", [r, U.stephen, rid()]);
    await inAct(["agent:runner_stopped"], "users", a.id, async () => {
      expect((await rpc("claim_work_item", [a.id, rid()])).status).toBe("none");
    });
    await inAct(["agent:runner_stopped"], "users", randomUUID(), async () => {
      await expect(rpc("claim_work_item", [a.id, rid()])).rejects.toThrow(/\[agent:runner_stopped\]/);
    });
    await rpc("clear_runner_stop", [r, U.stephen, rid()]);
    await spendAs(a, 1);
    await inAct(["agent:runner_cap_reached"], "users", a.id, async () => {
      expect((await rpc("claim_work_item", [a.id, rid()])).status).toBe("none");
    });
    await expect(rpc("claim_work_item", [a.id, rid()])).rejects.toThrow(/\[agent:runner_cap_reached\]/);
    // the heartbeat checks no refusal (revision v0.33, DEC-531): it renews with no act
    expect((await rpc("heartbeat_runner", [a.id, rid()])).status).toBe("renewed");
  });
  it("an act sets aside only the codes it names: a runner stopped and at its cap, an act naming only agent:runner_stopped, is refused agent:runner_cap_reached (review of 8ed0ce58e, H-1)", async () => {
    const a = await newAgent("GOD two refusals agent");
    const r = (await setReady(a.id, { dailyCapUsd: 1, monthlyCapUsd: 10 })).body.runner.id as string;
    await spendAs(a, 1);
    await rpc("set_runner_stop", [r, U.stephen, rid()]);
    expect((await q<{ v: string[] }>(`select runner_refusals(r) as v from runners r where id = $1`, [r]))[0].v).toEqual(["agent:runner_stopped", "agent:runner_cap_reached"]);
    await inAct(["agent:runner_stopped"], "users", a.id, async () => {
      await expect(rpc("claim_work_item", [a.id, rid()])).rejects.toThrow(/\[agent:runner_cap_reached\]/);
    });
    // the heartbeat checks no refusal (revision v0.33, DEC-531): a stopped runner at its cap renews with no act
    expect((await rpc("heartbeat_runner", [a.id, rid()])).status).toBe("renewed");
    await inAct(["agent:runner_stopped", "agent:runner_cap_reached"], "users", a.id, async () => {
      expect((await rpc("claim_work_item", [a.id, rid()])).status).toBe("none");
    });
  });
  it("a heartbeat checks no refusal and a report checks only the write refusals: a runner with no enabled profile still renews and reports (review of 8ed0ce58e, M-3)", async () => {
    const a = await newAgent("Write refusals agent");
    await setReady(a.id);
    const w = await workItem(a);
    expect((await claimAs(a)).body.work_item.id).toBe(w);
    await withRollback(state.db!, async () => {
      await q(`update profiles set enabled = false where id = $1`, [profile]);   // a fixture, rolled back: only the claim is refused
      expect((await rpc("heartbeat_runner", [a.id, rid()])).status).toBe("renewed");
      expect((await rpc("report_work_item", [w, "working", "Started.", a.id, rid()])).status).toBe("working");
      await expect(rpc("claim_work_item", [a.id, rid()])).rejects.toThrow(/\[agent:runner_profile_not_enabled\]/);   // last: it ends the transaction
    });
  });
  it("runner_json gives the claim refusal and the write refusal: no enabled profile and a cap reached (review of ee5acfc74, M-1)", async () => {
    const a = await newAgent("Two refusals read agent");
    const r = (await setReady(a.id, { dailyCapUsd: 1, monthlyCapUsd: 10 })).body.runner.id as string;
    await spendAs(a, 1);
    await withRollback(state.db!, async () => {
      await q(`update profiles set enabled = false where id = $1`, [profile]);   // a fixture, rolled back
      const view = (await rpc("runners_view", [U.stephen])).runners.find((x: { id: string }) => x.id === r);
      expect([view.state, view.refusal, view.write_refusal]).toEqual(["paused_at_cap", "agent:runner_profile_not_enabled", "agent:runner_cap_reached"]);
    });
  });
  it("the answer to a spending report gives may_write and the write refusal: a runner with no enabled profile gets may_write true (DEC-248 clause 2)", async () => {
    const a = await newAgent("Spend answer agent");
    await setReady(a.id);
    await withRollback(state.db!, async () => {
      await q(`update profiles set enabled = false where id = $1`, [profile]);   // a fixture, rolled back: only the claim is refused
      expect(await rpc("report_runner_spend", [0.5, null, a.id, rid()])).toMatchObject({ status: "recorded", may_write: true, refusal: null });
    });
  });
  it("agent:runner_spend_refused: an act on the agent account's record lets a report of a stopped runner count (review of 8ed0ce58e, M-2)", async () => {
    const a = await newAgent("GOD spend agent");
    const r = (await setReady(a.id)).body.runner.id as string;
    await rpc("set_runner_stop", [r, U.stephen, rid()]);
    await inAct(["agent:runner_spend_refused"], "users", a.id, async () => {
      expect((await rpc("report_runner_spend", [0.5, null, a.id, rid()])).status).toBe("recorded");
      expect(await q(`select usd::text from runner_spend where runner_id = $1`, [r])).toEqual([{ usd: "0.5000" }]);
    });
    expect((await rpc("report_runner_spend", [0.5, null, a.id, rid()])).status).toBe("refused");
    expect(await q(`select 1 from runner_spend where runner_id = $1`, [r])).toEqual([]);
  });
  it("agent:lease_lost: an act on the work item lets the runner report a work item it does not hold", async () => {
    const a = await newAgent("GOD lease agent");
    await setReady(a.id);
    const w = await workItem(a);
    await inAct(["agent:lease_lost"], "work_items", w, async () => {
      expect((await rpc("report_work_item", [w, "working", "Started.", a.id, rid()])).status).toBe("working");
    });
    await expect(rpc("report_work_item", [w, "working", "Started.", a.id, rid()])).rejects.toThrow(/\[agent:lease_lost\]/);
  });
});

describe("migration 0208: the runner reports stopped, and the runner view gives each write refusal (revision v0.31 Codes, R3)", () => {
  it("report_work_item takes stopped: the hold ends, no later report is taken and no claim takes the item again", async () => {
    const a = await newAgent("Stopped report agent");
    await setReady(a.id);
    const w = await workItem(a);
    expect((await claimAs(a)).body.work_item.id).toBe(w);
    const out = await rpc("report_work_item", [w, "stopped", "[runner:base_conflict] The merge of the base tip has a conflict.", a.id, rid()]);
    expect(out.status).toBe("stopped");
    expect(await q(`select state, claimed_by, lease_until, closed_by from work_items where id = $1`, [w]))
      .toEqual([{ state: "stopped", claimed_by: null, lease_until: null, closed_by: a.id }]);
    await expect(rpc("report_work_item", [w, "working", "Again.", a.id, rid()])).rejects.toThrow(/\[agent:lease_lost\]/);
    expect((await claimAs(a)).body.status).toBe("none");
    await expect(rpc("report_work_item", [w, "paused", null, a.id, rid()])).rejects.toThrow(/\[core:input_shape\] .*working, waiting_on_request, done or stopped/);
    expect([...WORK_ITEM_REPORT_STATES]).toEqual(["working", "waiting_on_request", "done", "stopped"]);
  });
  it("report_work_item with stopped is refused while a write refusal holds, as each report is", async () => {
    const a = await newAgent("Stopped refused agent");
    const r = (await setReady(a.id)).body.runner.id as string;
    const w = await workItem(a);
    expect((await claimAs(a)).body.work_item.id).toBe(w);
    await rpc("set_runner_stop", [r, U.stephen, rid()]);
    await expect(rpc("report_work_item", [w, "stopped", null, a.id, rid()])).rejects.toThrow(/\[agent:runner_stopped\]/);
  });
  it("runner_json gives write_refusals in the order of runner_write_refusals, with write_refusal its first", async () => {
    const a = await newAgent("All refusals agent");
    const r = (await setReady(a.id, { dailyCapUsd: 1, monthlyCapUsd: 1000 })).body.runner.id as string;
    const view = async () => (await rpc("runners_view", [U.stephen])).runners.find((x: { id: string }) => x.id === r);
    expect([(await view()).write_refusal, (await view()).write_refusals]).toEqual([null, []]);
    await spendAs(a, 1);
    const s = await rpc("allowance_status", []);
    await q(`update org_policy set cap_usd = $1 where id = 1`, [Number(s.reserved_usd) + Number(s.settled_usd) + Number(s.runner_usd)]);
    expect([(await view()).write_refusal, (await view()).write_refusals]).toEqual(["agent:runner_cap_reached", ["agent:runner_cap_reached", "agent:runner_budget_reached"]]);
    await rpc("set_runner_stop", [r, U.stephen, rid()]);
    expect((await view()).write_refusals).toEqual(["agent:runner_stopped", "agent:runner_cap_reached", "agent:runner_budget_reached"]);
  });
});

describe("revision v0.33 F1 (DEC-531): the heartbeat in every state of the runner (REQ-RUN-05, REQ-RUN-07; ADR-019 point 4; migration 0210)", () => {
  const beat = (a: Agent) => asAgent(() => res(heartbeat(send("POST", "/api/v1/runners/me/heartbeat", { requestId: randomUUID() }, bearer(a.credential)))));
  /** Each column of the runner and of its work items, as text: the test compares them before and after a heartbeat. */
  const rows = async (runner: string) => ({
    runner: (await q<Record<string, unknown>>(`select to_jsonb(r) as j from runners r where id = $1`, [runner]))[0].j as Record<string, unknown>,
    items: (await q<{ j: Record<string, unknown> }>(`select to_jsonb(w) as j from work_items w where claimed_by = $1 order by id`, [runner])).map((x) => x.j),
  });
  const heldState = async (id: string) => (await q<{ s: string }>(`select work_item_state(w) as s from work_items w where id = $1`, [id]))[0].s;
  // each pause: the stop switch, a cap reached, the shared budget reached
  // each pause, and its end: the stop switch, a cap reached, the shared budget reached
  const pauses: [string, (a: Agent, r: string) => Promise<void>, string, (r: string) => Promise<void>][] = [
    ["the stop switch", async (_a, r) => { await rpc("set_runner_stop", [r, U.stephen, rid()]); }, "agent:runner_stopped",
      async (r) => { await rpc("clear_runner_stop", [r, U.stephen, rid()]); }],
    ["a cap", async (a) => { await spendAs(a, 1); }, "agent:runner_cap_reached",
      async (r) => { await q(`update runners set daily_cap_usd = 100 where id = $1`, [r]); }],
    ["the shared budget", async () => {
      const s = await rpc("allowance_status", []);
      await q(`update org_policy set cap_usd = $1 where id = 1`, [Number(s.reserved_usd) + Number(s.settled_usd) + Number(s.runner_usd)]);
    }, "agent:runner_budget_reached", async () => { await q(`update org_policy set cap_usd = 100000 where id = 1`); }],
  ];
  for (const [name, pause, code, end] of pauses) {
    it(`at ${name} the heartbeat passes the reader, sets last_seen_at and renews the lease; the held item does not read queued and no runner claims it`, async () => {
      const a = await newAgent(`Pause agent ${name}`);
      const r = (await setReady(a.id, { dailyCapUsd: 1, monthlyCapUsd: 1000 })).body.runner.id as string;
      const w = await workItem(a);
      expect((await claimAs(a)).body.work_item.id).toBe(w);
      await pause(a, r);
      expect((await claimAs(a)).body.reason).toBe(code);   // a claim is still refused
      // the lease would end in a minute, and the runner was last heard from 14 minutes ago
      await q(`update work_items set lease_until = now() + interval '1 minute' where id = $1`, [w]);
      await q(`update runners set last_seen_at = now() - interval '14 minutes' where id = $1`, [r]);
      const before = await rows(r);
      const h = await beat(a);
      expect([h.status, h.body.status, h.body.runner.heard_from, h.body.runner.write_refusals[0]]).toEqual([200, "renewed", true, code]);
      const after = await rows(r);
      // the heartbeat changes runners.last_seen_at and the lease_until and updated_at of the held work items, and nothing else
      const others = (o: Record<string, unknown>, keys: string[]) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));
      expect(others(after.runner, ["last_seen_at"])).toEqual(others(before.runner, ["last_seen_at"]));
      expect(after.runner.last_seen_at).not.toEqual(before.runner.last_seen_at);
      expect(after.items.map((x) => others(x, ["lease_until", "updated_at"]))).toEqual(before.items.map((x) => others(x, ["lease_until", "updated_at"])));
      const until = (await q<{ m: number }>(`select extract(epoch from lease_until - now()) / 60 as m from work_items where id = $1`, [w]))[0].m;
      expect(Number(until)).toBeGreaterThan(14);
      // the item is still held: it does not read queued, and after the pause no claim takes it again
      expect(await heldState(w)).toBe("claimed");
      await end(r);
      expect((await claimAs(a)).body.status).toBe("none");
      expect(await q<{ c: string }>(`select claimed_by::text as c from work_items where id = $1`, [w])).toEqual([{ c: r }]);
    });
  }
  it("heard_from is false after 15 minutes of silence also while the runner is paused or stopped; runner_state calls runner_heard_from", async () => {
    const a = await newAgent("Silent paused agent");
    const r = (await setReady(a.id, { dailyCapUsd: 1, monthlyCapUsd: 1000 })).body.runner.id as string;
    const view = async () => (await rpc("runners_view", [U.stephen])).runners.find((x: { id: string }) => x.id === r);
    await beat(a);
    expect([(await view()).state, (await view()).heard_from]).toEqual(["working", true]);
    await q(`update runners set last_seen_at = now() - interval '16 minutes' where id = $1`, [r]);
    expect([(await view()).state, (await view()).heard_from]).toEqual(["not_heard_from", false]);
    await spendAs(a, 1);   // the spending report sets last_seen_at too
    await q(`update runners set last_seen_at = now() - interval '16 minutes' where id = $1`, [r]);
    expect([(await view()).state, (await view()).heard_from]).toEqual(["paused_at_cap", false]);
    await rpc("set_runner_stop", [r, U.stephen, rid()]);
    expect([(await view()).state, (await view()).heard_from]).toEqual(["stopped", false]);
    expect((await beat(a)).status).toBe(200);
    expect([(await view()).state, (await view()).heard_from]).toEqual(["stopped", true]);
    // one function decides it: runner_state and runner_json call runner_heard_from, and neither tests last_seen_at itself
    for (const fn of ["runner_state", "runner_json"]) {
      const src = (await q<{ s: string }>(`select string_agg(prosrc, ' ') as s from pg_proc where proname = $1`, [fn]))[0].s;
      expect([fn, src.includes("runner_heard_from(r)"), /last_seen_at\s*(<|>|is null|is not null)/.test(src)]).toEqual([fn, true, false]);
    }
  });
  it("the heartbeat is still refused for a caller that is not the agent account of a runner", async () => {
    const free = await newAgent("No runner heartbeat agent");
    const h = await beat(free);
    expect(h.status).toBe(404);
    await expect(rpc("heartbeat_runner", [member, rid()])).rejects.toThrow(/\[core:record_missing\]/);
  });
});
