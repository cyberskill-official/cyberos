// T-PLAN02-08 (plan section 3.2 "Detection and operators"; runbook sections 0 and 1; DEC-018): the detection routes and the
// alert path.
// - GET /api/v1/health: public probe for an uptime monitor; app and database reachability (one indexed read through the server
//   client, no row returned) and Supabase Auth (JWKS). 200 when every check passes, 503 otherwise; the body names only each
//   check's ok/fail, never a row, an error text, a key or a version; no-store; the middleware's security headers.
// - GET /api/v1/ops/health-check and /api/v1/ops/journal-check: the scheduled jobs (Vercel cron convention, Authorization:
//   Bearer CRON_SECRET). They run the probe or the nightly journal hash check and alert the operators through the notifier on a
//   failure or a break. Without CRON_SECRET configured, or with another bearer, they answer 401 and run nothing.
// No real endpoint is called: fetch is stubbed (Supabase Auth JWKS and the alert webhook), the database is PGlite.
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { boot, state, serverMock, authEnv, req, res, SUPA } from "./_harness";
import { U, withRollback, type Db } from "../db";
import { setMigrationRecord } from "../support/migration_record";
import type { JournalEntry } from "@/ops/journal";
vi.mock("@/db/server", async (orig) => ({ ...(await orig<object>()), ...serverMock() }));   // the middleware keeps the real session code
vi.mock("@/ops/journalStore", async () => {
  // the job's store over the harness database as the service role (the supabase-js store is tested on its own below)
  const { asRole: as } = await import("../db");
  const svc = <T>(fn: () => Promise<T>) => as(state.db!, "service_role", fn);
  return { supabaseJournalStore: () => ({
    decisionColumns: () => svc(async () => Object.keys((await state.db!.query<{ r: object }>(`select to_jsonb(d) as r from decisions d limit 1`)).rows[0]?.r ?? {})),
    decisions: () => svc(async () => (await state.db!.query<{ r: unknown }>(`select to_jsonb(d) as r from decisions d order by d.decided_at, d.id`)).rows.map((x) => x.r)),
    entries: () => svc(async () => (await state.db!.query(`select seq::int as seq, decision_id, format, row_sha256, prev_sha256, chain_sha256 from journal order by seq`)).rows),
    maintenanceOpen: async () => false,
    append: (es: JournalEntry[]) => svc(async () => { for (const e of es) await state.db!.query(`insert into journal (seq, decision_id, format, row_sha256, prev_sha256, chain_sha256) values ($1, $2, $3, $4, $5, $6)`, [e.seq, e.decision_id, e.format, e.row_sha256, e.prev_sha256, e.chain_sha256]); }),
  }) };
});
/** The Blob store the journal check keeps its heads in: an in-memory store, configured or not per test (BLOB_READ_WRITE_TOKEN). */
const blob = vi.hoisted(() => ({ configured: false, store: null as unknown as import("../mirror-fakes").MemoryStore }));
vi.mock("@/db/mirrorStores", async () => {
  const { MemoryStore } = await import("../mirror-fakes");
  blob.store = new MemoryStore();
  return { mirrorConfigured: () => blob.configured, vercelBlobMirror: () => blob.store };
});
import { GET as healthRoute } from "@/app/api/v1/health/route";
import { SCHEMA_MIGRATION } from "@/domain/export";
import { PUBLIC_PROBE_MEMO_MS, forgetPublicProbe, publicProbe } from "@/ops/health";
// the public probe keeps a result for 15 s (pr348-review-lows L-5); these tests change a check's state between calls, so each
// call starts with no kept result
const health = (r: Request) => { forgetPublicProbe(); return healthRoute(r); };
import { GET as healthCheck } from "@/app/api/v1/ops/health-check/route";
import { GET as journalCheck } from "@/app/api/v1/ops/journal-check/route";
import { middleware } from "@/middleware";
import { NOSNIFF, REFERRER_POLICY, ROBOTS } from "@/security/headers";
import { cronAuthorized, notifierFromEnv, webhookNotifier, type Alert } from "@/ops/alerts";

const SECRET = ["ops", "test", "bearer", "value"].join("-");   // built at runtime: no key-like literal in the source
const WEBHOOK = "https://alerts.test/hook";
const JWKS = `${SUPA.url}/auth/v1/.well-known/jwks.json`;
/** Stubbed network: the JWKS answers `authStatus`; the webhook records each alert body. */
let authStatus = 200; let posted: Array<{ url: string; body: { text: string } }> = [];
const fakeFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url === JWKS) return new Response(JSON.stringify({ keys: [] }), { status: authStatus, headers: { "content-type": "application/json" } });
  if (url === WEBHOOK) { posted.push({ url, body: JSON.parse(String(init?.body)) }); return new Response("ok", { status: 200 }); }
  throw new Error(`unexpected network call to ${url}`);
};
const get = (path: string, bearer?: string) => new Request(`http://test.local${path}`, { headers: bearer ? { authorization: `Bearer ${bearer}` } : {} });
/** The database unreachable: every query fails as a refused connection would. */
async function withDatabaseDown<T>(fn: () => Promise<T>): Promise<T> {
  const real = state.db;
  state.db = { query: async () => { throw new Error("connect ECONNREFUSED 10.0.0.1:5432"); }, exec: async () => { throw new Error("connect ECONNREFUSED"); } } as Db;
  try { return await fn(); } finally { state.db = real; }
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition function; the tests read its documented fields
const rpc = async (fn: string, args: unknown[]) => (await state.db!.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;

beforeAll(async () => {
  await boot();
  state.godCountAt = "2020-01-01T00:00:00Z";   // this file tests the other alerts
  const pkg = (await rpc("create_package", [state.project, "Ops", U.stephen, randomUUID()])).package_id;
  const rev = await rpc("create_revision", [pkg, null, JSON.stringify({ spec_set: { title: "Ops", text: "t" }, policy_version: "CONST-SDD-001 v0.3", adr_refs: [],
    plan: { text: "p" }, tasks: [{ id: "T-1", title: "Ops" }], criteria: [{ id: "AC-1", text: "c", check: "ops.test" }] }), U.demo, randomUUID()]);
  await rpc("declare_contribution", [rev.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
  await rpc("mark_ready", [rev.revision_id, rev.content_sha256, U.demo, randomUUID()]);
  await rpc("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, randomUUID(), null]);
});
beforeEach(() => {
  authEnv(); process.env.CRON_SECRET = SECRET; process.env.ALERT_WEBHOOK_URL = WEBHOOK;
  authStatus = 200; posted = [];
  vi.stubGlobal("fetch", fakeFetch);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); delete process.env.CRON_SECRET; delete process.env.ALERT_WEBHOOK_URL; });

describe("GET /api/v1/health: the public probe", () => {
  it("200 with each check ok; the body carries only check states and a time; no-store", async () => {
    const r = await health(req("GET"));
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    const body = await r.json();
    expect(Object.keys(body).sort()).toEqual(["at", "checks", "status"]);
    expect(body).toMatchObject({ status: "ok", checks: { app: "ok", database: "ok", auth: "ok" } });
    expect(posted).toEqual([]);   // the public probe never alerts (anyone may call it)
  });
  it("uses a result again for 15 s: calls in that time make no database read or JWKS fetch; a later call runs the checks", async () => {
    forgetPublicProbe();   // the result the call of the test before this one kept
    let runs = 0; let t = 0;
    const run = async () => { runs++; return { status: "ok" as const, checks: { app: "ok" as const }, at: `run ${runs}` }; };
    const [a, b] = await Promise.all([publicProbe(run, () => t), publicProbe(run, () => t)]);   // the second waits for the first's run
    t = PUBLIC_PROBE_MEMO_MS - 1; const c = await publicProbe(run, () => t);
    expect([a.at, b.at, c.at, runs]).toEqual(["run 1", "run 1", "run 1", 1]);
    t = PUBLIC_PROBE_MEMO_MS * 2; const d = await publicProbe(run, () => t);
    expect([d.at, runs]).toEqual(["run 2", 2]);
    forgetPublicProbe();
    const failing = async () => { runs++; throw new Error("boom"); };
    await expect(publicProbe(failing, () => t)).rejects.toThrow("boom");
    expect((await publicProbe(run, () => t)).at).toBe("run 4");   // a run that threw is not kept
  });
  it("503 when the database is unreachable; no error text, host or row in the body", async () => {
    const r = await withDatabaseDown(() => health(req("GET")));
    expect(r.status).toBe(503);
    const text = await r.text();
    expect(JSON.parse(text)).toMatchObject({ status: "fail", checks: { app: "ok", database: "fail", auth: "ok" } });
    expect(text).not.toMatch(/ECONNREFUSED|10\.0\.0\.1|supabase|key/i);
  });
  it("503 when Supabase Auth's JWKS does not answer 200", async () => {
    authStatus = 500;
    const checks = { app: "ok", database: "ok", auth: "fail", scheduler_secret: "ok", request_hash: "ok" };   // CRON_SECRET is set here (revision v0.26.2)
    // with no record of applied migrations the body has no schema check; with one it has
    for (const [record, expected] of [[null, checks], [[SCHEMA_MIGRATION], { ...checks, schema: "ok" }]] as const) {
      await withRollback(state.db!, async () => {
        await setMigrationRecord(state.db!, record && [...record]);
        const r = await res(health(req("GET")));
        expect(r.status).toBe(503);
        expect(r.body.checks).toEqual(expected);
      });
    }
  });
  it("503 (not 500) when the server is not configured: each check fails on its own", async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    const r = await res(health(req("GET")));
    expect(r.status).toBe(503);
    expect(r.body.checks.auth).toBe("fail");
  });
  it("the middleware passes it without a session and puts the security headers on it", async () => {
    const r = await middleware(new NextRequest("https://cyberos.cyberskill.world/api/v1/health", { headers: { host: "cyberos.cyberskill.world" } }));
    expect(r.status).toBe(200);
    expect(r.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(r.headers.get("x-content-type-options")).toBe(NOSNIFF);
    expect(r.headers.get("referrer-policy")).toBe(REFERRER_POLICY);
    expect(r.headers.get("x-robots-tag")).toBe(ROBOTS);
    expect(r.headers.get("strict-transport-security")).toBeTruthy();
  });
});

describe("the scheduled jobs refuse any caller but the scheduler", () => {
  for (const [label, route, path] of [["health-check", healthCheck, "/api/v1/ops/health-check"], ["journal-check", journalCheck, "/api/v1/ops/journal-check"]] as const) {
    it(`${label}: 401 without a bearer, with another bearer, and when CRON_SECRET is not configured; nothing runs or alerts`, async () => {
      expect((await route(get(path))).status).toBe(401);
      expect((await route(get(path, "not-the-secret"))).status).toBe(401);
      delete process.env.CRON_SECRET;
      expect((await route(get(path, SECRET))).status).toBe(401);
      expect((await route(get(path, ""))).status).toBe(401);
      expect(posted).toEqual([]);
    });
  }
  it("cronAuthorized refuses a short secret", () => {
    expect(cronAuthorized(get("/x", "short"), { CRON_SECRET: "short" })).toBe(false);
    expect(cronAuthorized(get("/x", SECRET), { CRON_SECRET: SECRET })).toBe(true);
  });
});

describe("alert test (T-PLAN02-08 deciding evidence): a seeded failure alerts the operators", () => {
  it("health-check: all green answers 200 and sends nothing", async () => {
    const r = await res(healthCheck(get("/api/v1/ops/health-check", SECRET)));
    expect(r).toMatchObject({ status: 200, body: { status: "ok", alerted: false } });
    expect(posted).toEqual([]);
  });
  it("health-check: the database down sends one critical alert to the webhook naming the failed check, and the alert of the unattended GOD acts says count unknown (T-GOD02-11)", async () => {
    const r = await withDatabaseDown(() => res(healthCheck(get("/api/v1/ops/health-check", SECRET))));
    expect(r).toMatchObject({ status: 503, body: { status: "fail", alerted: true } });
    expect(posted).toHaveLength(2);
    expect(posted[1].body.text).toMatch(/CyberOS ALERT \[warning\] god-unattended: count unknown/);
    expect(posted[0].body.text).toMatch(/CyberOS ALERT \[critical\] health-probe: database failed/);
    expect(posted[0].body.text).toMatch(/Runbook: sdd\/plan\/ops\/runbook\.md section 1/);
  });
  it("health-check (review 1b M-4): a schema mismatch alone sends one alert that says it is expected after a rollback and during an upgrade", async () => {
    const db = state.db!;
    await withRollback(db, async () => {   // one connection: the record of applied migrations never commits
      await setMigrationRecord(db, ["0001"]);
      const r = await res(healthCheck(get("/api/v1/ops/health-check", SECRET)));
      expect(r).toMatchObject({ status: 503, body: { status: "fail", alerted: true } });
    });
    expect(posted).toHaveLength(1);
    expect(posted[0].body.text).toMatch(/CyberOS ALERT \[critical\] health-probe: schema failed \(expected alone only after a rollback, runbook section 2, or during an upgrade, runbook section 0; at any other time it is a fault: for example a missing function or a lost grant \(see the server log\)\)/);
  });
  it("journal-check: a decision row changed behind its trigger sends one critical alert listing the break", async () => {
    let r = await res(journalCheck(get("/api/v1/ops/journal-check", SECRET)));
    expect(r).toMatchObject({ status: 200, body: { ok: true, appended: 1, breaks: [], head: { seq: 1 } } });
    expect(posted).toHaveLength(1);   // a clean run posts its heartbeat: the head the operator compares night to night
    expect(posted[0].body.text).toMatch(/^CyberOS HEARTBEAT \[info\] journal-check: heartbeat: journal verified, head seq 1/);
    expect(posted[0].body.text).toContain(`"head_chain_sha256":"${r.body.head.chain_sha256}"`);
    posted = [];
    const db = state.db!;
    await withRollback(db, async () => {   // one connection: the change never commits
      await db.exec(`alter table decisions disable trigger decisions_immutable; update decisions set verdict = 'reject'; alter table decisions enable trigger decisions_immutable;`);
      r = await res(journalCheck(get("/api/v1/ops/journal-check", SECRET)));
    });
    expect(r.status).toBe(500);
    expect(r.body).toMatchObject({ ok: false, breaks: [{ kind: "row_changed", seq: 1 }] });
    expect(posted).toHaveLength(1);
    expect(posted[0].body.text).toMatch(/CyberOS ALERT \[critical\] journal-check: 1 break/);
    expect(posted[0].body.text).toContain("row_changed");
  });
});

describe("journal-check with the Blob token: the chain is checked against the head stored outside the database", () => {
  afterEach(() => { blob.configured = false; });
  it("stores each clean run's head; a journal emptied behind its triggers is a break against the stored head (500, critical alert)", async () => {
    blob.configured = true;
    let r = await res(journalCheck(get("/api/v1/ops/journal-check", SECRET)));
    expect(r).toMatchObject({ status: 200, body: { ok: true, previous_head: null } });
    expect(posted[0].body.text).toMatch(/CyberOS ALERT \[critical\] journal-check: anchor restarted: no stored head for this database while the journal is at seq 1/);
    expect(posted[1].body.text).toMatch(/head seq 1; first stored head/);
    posted.splice(0, 1);
    r = await res(journalCheck(get("/api/v1/ops/journal-check", SECRET)));
    expect(r).toMatchObject({ status: 200, body: { ok: true, previous_head: { seq: 1 } } });
    expect(posted[1].body.text).toMatch(/head seq 1; passes through the stored head seq 1 of /);
    const id = (await import("@/ops/journal")).headIdentity(process.env.NEXT_PUBLIC_SUPABASE_URL);
    expect([...blob.store.files.keys()].filter((k) => k.startsWith(`journal/heads/${id}/`))).toHaveLength(2);
    posted = [];
    const db = state.db!;
    await withRollback(db, async () => {   // one connection: the change never commits
      await db.exec(`alter table journal disable trigger all; delete from journal; alter table journal enable trigger all;`);
      r = await res(journalCheck(get("/api/v1/ops/journal-check", SECRET)));
    });
    expect(r).toMatchObject({ status: 500, body: { ok: false, breaks: [{ kind: "head_truncated", seq: 1 }] } });
    expect(posted).toHaveLength(1);
    expect(posted[0].body.text).toMatch(/CyberOS ALERT \[critical\] journal-check: 1 break/);
  });
});

describe("the notifier", () => {
  const alert: Alert = { source: "health-probe", severity: "critical", summary: "database failed", details: { failed: ["database"] }, at: "2026-10-22T00:00:00.000Z" };
  it("without ALERT_WEBHOOK_URL it logs the alert server-side only", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await notifierFromEnv({}).notify(alert);
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/^CyberOS ALERT \[critical\] health-probe: database failed/));
    expect(posted).toEqual([]);
  });
  it("refuses a webhook that is not https (outside localhost)", () => {
    expect(() => webhookNotifier("http://alerts.example/hook")).toThrow(/https/);
    expect(() => webhookNotifier("not a url")).toThrow();
    expect(() => webhookNotifier("http://localhost:9999/hook")).not.toThrow();
  });
  it("a webhook answering an error fails the notify (the job then answers 500 and the platform logs it)", async () => {
    vi.stubGlobal("fetch", async () => new Response("no", { status: 502 }));
    await expect(notifierFromEnv({ ALERT_WEBHOOK_URL: WEBHOOK }).notify(alert)).rejects.toThrow(/502/);
  });
});

describe("the supabase-js journal store", () => {
  const real = () => vi.importActual<typeof import("@/ops/journalStore")>("@/ops/journalStore");
  /** A minimal PostgREST query builder over in-memory rows: select, order, range, is, limit, insert. */
  type Row = Record<string, unknown>;
  type Builder = Record<string, (...a: never[]) => unknown>;
  function fakeClient(tables: Record<string, Row[]>, inserted: Row[][] = []) {
    const calls: string[] = [];
    return { calls, inserted, client: { from: (t: string) => {
      let rows = [...(tables[t] ?? [])]; let from = 0; let to = Infinity;
      const b: Builder = {
        select: (c: string) => (calls.push(`${t}.select(${c})`), b),
        order: (c: string) => (calls.push(`${t}.order(${c})`), b),
        is: (c: string, v: null) => ((rows = rows.filter((r) => r[c] === v)), b),
        limit: (n: number) => ((to = n - 1), b),
        range: (a: number, z: number) => (calls.push(`${t}.range(${a},${z})`), (from = a), (to = z), b),
        insert: async (r: Row[]) => (inserted.push(r), { error: null }),
        then: (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => Promise.resolve({ data: rows.slice(from, to + 1), error: null }).then(ok, ko),
      };
      return b;
    } } };
  }
  it("pages past the API's row limit, orders the decisions by time and id, and appends in one insert", async () => {
    const decisions = Array.from({ length: 2500 }, (_, i) => ({ id: `d${i}`, decided_at: "2026-10-22T00:00:00Z" }));
    const f = fakeClient({ decisions, journal: [], maintenance_windows: [{ id: "w", ended_at: "2026-10-01T00:00:00Z" }] });
    const s = (await real()).supabaseJournalStore(f.client as never);
    expect((await s.decisions()).length).toBe(2500);
    expect(f.calls.filter((c) => c.startsWith("decisions.range"))).toEqual(["decisions.range(0,999)", "decisions.range(1000,1999)", "decisions.range(2000,2999)"]);
    expect(f.calls).toContain("decisions.order(decided_at)");
    expect(f.calls).toContain("decisions.order(id)");
    expect(await s.maintenanceOpen()).toBe(false);
    await s.append([{ seq: 1, decision_id: "d0", format: "cyberos/decision/v2", row_sha256: "a", prev_sha256: "b", chain_sha256: "c" }]);
    expect(f.inserted).toEqual([[{ seq: 1, decision_id: "d0", format: "cyberos/decision/v2", row_sha256: "a", prev_sha256: "b", chain_sha256: "c" }]]);
  });
  it("reads the columns from one row first; orders only by the key columns present; an empty table is read as no rows", async () => {
    const f = fakeClient({ decisions: [{ id: "a", verdict: "approve" }] });   // decided_at gone
    const s = (await real()).supabaseJournalStore(f.client as never);
    expect(await s.decisionColumns()).toEqual(["id", "verdict"]);
    expect(await s.decisions()).toEqual([{ id: "a", verdict: "approve" }]);
    expect(f.calls).toContain("decisions.order(id)");
    expect(f.calls).not.toContain("decisions.order(decided_at)");
    const e = fakeClient({ decisions: [] });
    const se = (await real()).supabaseJournalStore(e.client as never);
    expect(await se.decisionColumns()).toEqual([]);
    expect(await se.decisions()).toEqual([]);
    expect(e.calls.filter((c) => c.includes(".range("))).toEqual([]);
  });
  it("an API error is thrown, never read as an empty table", async () => {
    const s = (await real()).supabaseJournalStore({ from: () => { const b: Builder = { select: () => b, order: () => b, range: () => b,
      then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: null, error: { message: "permission denied" } }).then(ok) }; return b; } } as never);
    await expect(s.entries()).rejects.toThrow(/permission denied/);
  });
});

