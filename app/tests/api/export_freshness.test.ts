// PR #357 review M-1 (T-PLAN02-06; DEC-027, DEC-179; runbook sections 0 and 1): a stopped, refused or killed export schedule must
// not go unnoticed. Each verified export is recorded in export_runs (migration 0092); the public GET /api/v1/health, polled by the
// external uptime monitor (outside Vercel Cron), fails its `export` check (503) when export is configured for the deployment
// (BLOB_READ_WRITE_TOKEN) and the newest recorded export is older than EXPORT_MAX_AGE_MINUTES (default 65), or none exists. The
// body carries only ok/fail. The scheduled health check also alerts when a maintenance window has been open longer than
// MAINTENANCE_ALERT_HOURS (default 4): exports and jobs are refused for as long as it stays open.
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, state, serverMock, authEnv, res, SUPA } from "./_harness";
import { U } from "../db";

vi.mock("@/db/server", () => serverMock());
import { GET as health } from "@/app/api/v1/health/route";
import { GET as healthCheck } from "@/app/api/v1/ops/health-check/route";

const SECRET = ["freshness", "test", "bearer", "value"].join("-");   // built at runtime: no key-like literal in the source
const WEBHOOK = "https://alerts.test/hook";
const JWKS = `${SUPA.url}/auth/v1/.well-known/jwks.json`;
let posted: string[] = [];
const fakeFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url === JWKS) return new Response(JSON.stringify({ keys: [] }), { status: 200, headers: { "content-type": "application/json" } });
  if (url === WEBHOOK) { posted.push((JSON.parse(String(init?.body)) as { text: string }).text); return new Response("ok", { status: 200 }); }
  throw new Error(`unexpected network call to ${url}`);
};
const scheduled = () => res(healthCheck(new Request("http://test.local/api/v1/ops/health-check", { headers: { authorization: `Bearer ${SECRET}` } })));
let n = 0;
/** A verified export recorded `minutesAgo` minutes ago (through the service-role function the export job calls). */
const recordRun = async (minutesAgo: number) => {
  const at = new Date(Date.now() - minutesAgo * 60_000).toISOString();
  const id = `20261022T${String(n++).padStart(6, "0")}000Z`;
  await state.db!.query(`select record_export_run($1)`, [JSON.stringify({ export_id: id, manifest_sha256: "c".repeat(64), snapshot_at: at, finished_at: at, tables: 65, rows: 1, bytes: 1 })]);
};

beforeAll(async () => { await boot(); });
beforeEach(() => {
  authEnv(); process.env.CRON_SECRET = SECRET; process.env.ALERT_WEBHOOK_URL = WEBHOOK; posted = [];
  vi.stubGlobal("fetch", fakeFetch); vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals(); vi.restoreAllMocks();
  for (const k of ["CRON_SECRET", "ALERT_WEBHOOK_URL", "BLOB_READ_WRITE_TOKEN", "EXPORT_MAX_AGE_MINUTES", "MAINTENANCE_ALERT_HOURS"]) delete process.env[k];
});

describe("migration 0092: export_runs and ops_freshness", () => {
  it("the functions are server-only; export_runs has no client grant and is history", async () => {
    for (const fn of ["record_export_run(jsonb)", "ops_freshness()"]) {
      for (const role of ["anon", "authenticated"])
        expect((await state.db!.query<{ ok: boolean }>(`select has_function_privilege($1, $2, 'EXECUTE') ok`, [role, fn])).rows[0].ok, `${role} ${fn}`).toBe(false);
      expect((await state.db!.query<{ ok: boolean }>(`select has_function_privilege('service_role', $1, 'EXECUTE') ok`, [fn])).rows[0].ok, fn).toBe(true);
    }
    for (const role of ["anon", "authenticated"])
      expect((await state.db!.query<{ ok: boolean }>(`select has_table_privilege($1, 'export_runs', 'SELECT') ok`, [role])).rows[0].ok, role).toBe(false);
    await recordRun(1);
    await expect(state.db!.query(`update export_runs set bytes = 2`)).rejects.toThrow(/immutable/);
    await expect(state.db!.query(`delete from export_runs`)).rejects.toThrow(/immutable/);
    await expect(state.db!.query(`select record_export_run($1)`, [JSON.stringify({ export_id: "x" })])).rejects.toThrow(/ERR_UNPROCESSABLE/);
  });
});

describe("GET /api/v1/health: the export check (M-1)", () => {
  it("not configured for this deployment (no Blob token): no export check", async () => {
    const r = await res(health());
    expect(r).toMatchObject({ status: 200, body: { status: "ok" } });
    expect(r.body.checks).not.toHaveProperty("export");
  });

  it("configured: 503 with export fail when the newest verified export is too old; 200 when fresh; only ok/fail in the body", async () => {
    process.env.BLOB_READ_WRITE_TOKEN = ["blob", "placeholder"].join("-");
    await state.db!.exec(`set session_replication_role = replica; delete from export_runs; set session_replication_role = origin;`);
    let r = await res(health());   // no export at all yet
    expect(r).toMatchObject({ status: 503, body: { status: "fail", checks: { export: "fail", database: "ok" } } });
    await recordRun(70);
    r = await res(health());
    expect(r).toMatchObject({ status: 503, body: { checks: { export: "fail" } } });
    expect(Object.keys(r.body).sort()).toEqual(["at", "checks", "status"]);
    expect(r.body.checks).toEqual({ app: "ok", export: "fail", database: "ok", auth: "ok" });
    expect(JSON.stringify(r.body)).not.toMatch(/export_id|minutes|finished|c{8}/);
    process.env.EXPORT_MAX_AGE_MINUTES = "90";
    expect((await res(health())).status).toBe(200);
    delete process.env.EXPORT_MAX_AGE_MINUTES;
    await recordRun(5);
    r = await res(health());
    expect(r).toMatchObject({ status: 200, body: { status: "ok", checks: { export: "ok" } } });
  });

  it("the scheduled health check alerts on a stale export too", async () => {
    process.env.BLOB_READ_WRITE_TOKEN = ["blob", "placeholder"].join("-");
    process.env.EXPORT_MAX_AGE_MINUTES = "1";
    const r = await scheduled();
    expect(r).toMatchObject({ status: 503, body: { alerted: true } });
    expect(posted).toHaveLength(1);
    expect(posted[0]).toMatch(/CyberOS ALERT \[critical\] health-probe: export failed/);
  });
});

describe("the scheduled health check: a maintenance window left open (M-1)", () => {
  it("alerts when a window has been open longer than MAINTENANCE_ALERT_HOURS; not before", async () => {
    await state.db!.query(`insert into maintenance_windows (reason, started_at, started_by) values ('drill', now() - interval '5 hours', $1)`, [U.stephen]);
    try {
      let r = await scheduled();
      expect(r).toMatchObject({ status: 200, body: { status: "ok", alerted: true } });
      expect(posted).toHaveLength(1);
      expect(posted[0]).toMatch(/CyberOS ALERT \[critical\] health-probe: recovery in progress \(maintenance\) for more than 4 hours/);
      posted = [];
      process.env.MAINTENANCE_ALERT_HOURS = "6";
      r = await scheduled();
      expect(r).toMatchObject({ status: 200, body: { alerted: false } });
      expect(posted).toEqual([]);
    } finally { await state.db!.query(`select set_maintenance(false, null, $1, $2)`, [U.stephen, randomUUID()]); }
    expect((await scheduled()).body.alerted).toBe(false);
  });
});
