// T-GOD02-11 deciding evidence, plan section 6 row 105, the alert part (spec REQ-GOD-09, AC-105; ADR-012 point 8; revision v0.44).
// Each run of GET /api/v1/ops/health-check counts the GOD acts of agents that run unattended in the 30 minutes before its quarter
// hour, from the GOD record. A count above zero raises one alert with source god-unattended and the count only. A failed read says
// "count unknown". A maintenance window, SDD off, email off, a changed address and a deleted act row do not stop it. The function
// writes nothing. Real route on PGlite; the network is stubbed.
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, state, serverMock, authEnv, res, SUPA } from "./_harness";
import { asRole, U, withRollback } from "../db";
vi.mock("@/db/server", async (orig) => ({ ...(await orig<object>()), ...serverMock() }));
import { GET } from "@/app/api/v1/ops/health-check/route";
import { godUnattendedAlert } from "@/ops/health";

const SECRET = ["ops", "test", "bearer", "value"].join("-");   // built at runtime: no key-like literal in the source
const WEBHOOK = "https://alerts.test/hook";
let posted: string[] = []; let refuse = 0;
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
const run = () => res(GET(new Request("http://test.local/api/v1/ops/health-check", { headers: { authorization: `Bearer ${SECRET}` } })));
const god = () => posted.filter((t) => t.includes("god-unattended"));
let agent: string;

/** An entry of an act, `minutes` before the start of the present quarter hour. `row`: the state of the act's row. */
async function entry(minutes: number, row: "unattended" | "directed" | "deleted", kind = "act") {
  const id = randomUUID();
  // only propose_god_act makes an act: the test writes the row as the owner of the table
  await q(`alter table god_acts disable trigger god_acts_guard`);
  if (row !== "deleted") await q(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, unattended, statement, statement_sha256, request_id)
    values ($1, $2::uuid, 'r', 'grant_god', array['god:not_owner'], 'users', $2::uuid::text, repeat('a', 64), $3, 's', encode(sha256('s'), 'hex'), gen_random_uuid())`, [id, agent, row === "unattended"]);
  await q(`alter table god_acts enable trigger god_acts_guard`);
  const seq = (await q<{ s: string }>(`select append_god_entry($3, jsonb_build_object('act_id', $1::text, 'operation', 'grant_god', 'holder_id', $2::text, 'holder_kind', 'service',
    'subject_kind', 'users', 'subject_id', $2::text)) as s`, [id, agent, kind]))[0].s;
  // the clock gives the time of an entry and nothing changes it: the test does it as the owner of the table, in a transaction that ends
  await q(`alter table god_record disable trigger god_record_no_change`);
  await q(`update god_record set occurred_at = date_bin('15 minutes', now(), 'epoch') - make_interval(secs => $2 * 60.0) where seq = $1`, [seq, minutes]);
  await q(`alter table god_record enable trigger god_record_no_change`);
}

/** A shared database keeps the GOD entries of other tests (tests/db.ts openRemote): their time moves one day back, in the
 *  transaction that ends with the test. */
const quiet = () => state.db!.exec(`alter table god_record disable trigger god_record_no_change; update god_record set occurred_at = occurred_at - interval '1 day';
  alter table god_record enable trigger god_record_no_change;`);

beforeAll(async () => {
  await boot();
  agent = (await q<{ r: { identity_id: string } }>(`select register_service_identity('Night agent', $1, true, now() + interval '1 day', repeat('a', 64), $1, gen_random_uuid()) as r`, [U.stephen]))[0].r.identity_id;
});
beforeEach(() => {
  authEnv(); process.env.CRON_SECRET = SECRET; process.env.ALERT_WEBHOOK_URL = WEBHOOK; posted = []; refuse = 0;
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url === `${SUPA.url}/auth/v1/.well-known/jwks.json`) return new Response(JSON.stringify({ keys: [] }), { status: 200 });
    if (url !== WEBHOOK) throw new Error(`unexpected network call to ${url}`);
    posted.push(JSON.parse(String(init?.body)).text); return new Response("x", { status: refuse-- > 0 ? 500 : 200 });
  });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); delete process.env.CRON_SECRET; delete process.env.ALERT_WEBHOOK_URL; });

describe("the alert of the unattended GOD acts", () => {
  it("no such act: no alert, and nothing is written", () => withRollback(state.db!, async () => {
    await quiet(); const r = await run(); expect(r.status).toBe(200); expect(r.body.alerted).toBe(false); expect(posted).toEqual([]);
  }));
  it("counts the acts of the 30 minutes before the quarter hour, and only them; an act whose row is deleted counts; a directed act and a grant do not", () => withRollback(state.db!, async () => {
    await quiet();
    for (const [m, row] of [[0.01, "unattended"], [30, "deleted"], [30.01, "unattended"], [-0.01, "unattended"], [5, "directed"]] as const) await entry(m, row);
    await entry(5, "deleted", "grant");
    const r = await run(); expect(r.status).toBe(200); expect(r.body.alerted).toBe(true);
    expect(posted).toHaveLength(1); expect(god()[0]).toContain("2 GOD acts of agents that run unattended");
    for (const x of ["@", agent, "Night agent", "grant_god"]) expect(god()[0]).not.toContain(x);   // the count only
    expect((await q<{ n: number }>(`select ops_god_unattended(date_bin('15 minutes', now(), 'epoch') + interval '15 minutes') as n`))[0].n).toBe(2);   // each act is in two runs
    expect((await q<{ n: number }>(`select ops_god_unattended(date_bin('15 minutes', now(), 'epoch') + interval '45 minutes') as n`))[0].n).toBe(0);
  }));
  it("one act: also in a maintenance window, with SDD off, email off and after a change of the owner's address", () => withRollback(state.db!, async () => {
    await quiet(); await entry(5, "unattended");
    await q(`select set_notice_setting(false, $1, gen_random_uuid())`, [U.stephen]);
    await q(`update users set email = 'moved.synthetic@example.test' where id = $1`, [U.stephen]);
    await q(`select set_module_state('sdd', 'off', $1, gen_random_uuid())`, [U.stephen]);
    await q(`select set_maintenance(true, 'restore drill', $1, gen_random_uuid())`, [U.stephen]);
    const r = await run(); expect(r.status).toBe(200);
    expect(god()).toHaveLength(1); expect(god()[0]).toContain("1 GOD act of agents that run unattended");
  }));
  it("a failed read, no answer in time, or an answer that is no count: count unknown", async () => {
    const real = state.db!;
    state.db = { ...real, query: async (sql: string, p?: unknown[]) => { if (sql.includes("ops_god_unattended")) throw new Error("connection lost for agent-x"); return real.query(sql, p); }, exec: (s: string) => real.exec(s) } as typeof real;
    try { const r = await run(); expect(r.status).toBe(200); expect(r.body.alerted).toBe(true); } finally { state.db = real; }
    expect(god()).toHaveLength(1); expect(god()[0]).toContain("count unknown"); expect(god()[0]).not.toContain("agent-x");
    const client = (rpc: () => unknown) => () => ({ rpc }) as never;
    for (const rpc of [() => new Promise(() => undefined), async () => ({ data: null, error: null }), async () => ({ data: "3", error: null }), async () => ({ data: null, error: { message: "x" } }), () => { throw new Error("x"); }])
      expect(await godUnattendedAlert(client(rpc), undefined, 20)).toMatchObject({ source: "god-unattended", severity: "warning", details: { count: "unknown" } });
    expect(await godUnattendedAlert(client(async () => ({ data: 0, error: null })))).toBeNull();
  });
  it("the channel refuses the first alert: the others are still sent, and the job fails", () => withRollback(state.db!, async () => {
    await entry(5, "unattended"); refuse = 1;
    await q(`select set_maintenance(true, 'restore drill', $1, gen_random_uuid())`, [U.stephen]);
    await q(`alter table maintenance_windows disable trigger user`);
    await q(`update maintenance_windows set started_at = now() - interval '5 hours' where ended_at is null`);
    expect((await run()).status).toBe(500); expect(posted).toHaveLength(2);
  }));
  it("only the server's role runs the count, and the function writes nothing", () => withRollback(state.db!, async () => {
    expect((await q(`select provolatile from pg_proc where proname in ('ops_god_unattended', 'god_notice_people')`)).map((r) => r.provolatile)).toEqual(["s", "s"]);
    await asRole(state.db!, "service_role", () => state.db!.query(`select ops_god_unattended()`));
    for (const role of ["anon", "authenticated"] as const) expect((await q<{ ok: boolean }>(`select has_function_privilege($1, 'ops_god_unattended(timestamptz)', 'execute') as ok`, [role]))[0].ok).toBe(false);
  }));
});
