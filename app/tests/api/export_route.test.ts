// T-PLAN02-06 route conformance: GET /api/v1/cron/export, the 30-minute logical export Vercel Cron calls with the CRON_SECRET
// bearer (app/vercel.json; DEC-179). The Blob store is the in-memory one of tests/mirror-fakes.ts; fetch is stubbed, so the alert
// webhook is the only network call and is recorded. The schedule itself: tests/api/schedules.test.ts.
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, res, state, serverMock } from "./_harness";
import { U } from "../db";
import { MemoryExportStore } from "../mirror-fakes";

const store = new MemoryExportStore();
const env = { configured: true };
vi.mock("@/db/server", () => serverMock());
vi.mock("@/db/mirrorStores", () => ({ mirrorConfigured: () => env.configured, vercelBlobExportStore: () => store }));
import { GET as exportGet } from "@/app/api/v1/cron/export/route";

let minute = 0;
/** One call of the scheduler, 30 minutes after the previous one (each run's export id is its start time). */
const cron = (auth?: string) => {
  vi.setSystemTime(new Date(Date.UTC(2026, 9, 22, 12, 30 * minute++)));
  return res(exportGet(new Request("http://test.local/api/v1/cron/export", { headers: auth ? { authorization: auth } : {} })));
};
const SECRET = ["export", "route", "bearer", "value"].join("-");   // built at runtime: no key-like literal in the source
const BEARER = `Bearer ${SECRET}`;
const WEBHOOK = "https://alerts.test/hook";
let posted: string[] = []; let webhookStatus = 200;
const fakeFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url !== WEBHOOK) throw new Error(`unexpected network call to ${url}`);
  posted.push((JSON.parse(String(init?.body)) as { text: string }).text);
  return new Response("ok", { status: webhookStatus });
};
beforeAll(async () => { await boot(); as(U.demo); });
beforeEach(() => {
  env.configured = true; process.env.CRON_SECRET = SECRET; process.env.ALERT_WEBHOOK_URL = WEBHOOK; process.env.NEXT_PUBLIC_SUPABASE_URL = "https://project-ref.supabase.test";
  posted = []; webhookStatus = 200; vi.stubGlobal("fetch", fakeFetch);
  vi.useFakeTimers({ toFake: ["Date"] });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); delete process.env.ALERT_WEBHOOK_URL; delete process.env.EXPORT_DEADLINE_MS; });

describe("GET /api/v1/cron/export (30-minute logical export)", () => {
  it("401 without or with a wrong bearer, whatever the configuration; 503 only for the scheduler while the Blob token is unset", async () => {
    expect((await cron()).status).toBe(401);
    expect((await cron("Bearer wrong")).status).toBe(401);
    expect((await cron(SECRET)).status).toBe(401);
    env.configured = false;
    expect((await cron()).status).toBe(401);
    expect((await cron(BEARER)).status).toBe(503);
    delete process.env.CRON_SECRET;
    expect((await cron(BEARER)).status).toBe(401);
    expect(posted).toEqual([]);
    expect(store.files.size).toBe(0);
  });

  it("200 with the run's report: a verified export under exports/<identity>/<id>/, no alert", async () => {
    const r = await cron(BEARER);
    expect(r.status).toBe(200);
    const id = (await import("@/ops/journal")).headIdentity(process.env.NEXT_PUBLIC_SUPABASE_URL);
    expect(r.body).toMatchObject({ schema: "logical-export/1", verified: true, alerted: false, prefix: `exports/${id}/${r.body.export_id}/`, retention: { deleted: [] } });
    expect(store.files.has(`${r.body.prefix}manifest.json`)).toBe(true);
    // a URL naming no Supabase project reference: this installation's identity cannot be derived, so the manifest records no
    // source_identity (review round 1 of v0.26.4, M2); its directory stays the URL's hash, as before
    expect(JSON.parse(new TextDecoder().decode(store.files.get(`${r.body.prefix}manifest.json`)!.bytes))).not.toHaveProperty("source_identity");
    expect(r.body.tables).toBeGreaterThan(60);
    const again = await cron(BEARER);
    expect(again.body).toMatchObject({ verified: true, retention: { kept: 2 } });
    expect(again.body.export_id > r.body.export_id).toBe(true);
    expect(posted).toEqual([]);
  });

  it("a URL naming the project reference: the manifest records source_identity, this installation's identity (installationIdentity), under that directory (M2)", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://abcdefghijklmnopqrst.supabase.co";
    const { installationIdentity } = await import("@/ops/godRecord");
    const id = installationIdentity(process.env.NEXT_PUBLIC_SUPABASE_URL)!;
    const r = await cron(BEARER);
    expect(r).toMatchObject({ status: 200, body: { prefix: `exports/${id}/${r.body.export_id}/` } });
    expect(JSON.parse(new TextDecoder().decode(store.files.get(`${r.body.prefix}manifest.json`)!.bytes))).toMatchObject({ identity: id, source_identity: id });
  });

  it("503 while S has recovery in progress, without an alert", async () => {
    await state.db!.query(`select set_maintenance(true, 'drill', $1, $2)`, [U.stephen, randomUUID()]);
    try { expect((await cron(BEARER)).status).toBe(503); }
    finally { await state.db!.query(`select set_maintenance(false, null, $1, $2)`, [U.stephen, randomUUID()]); }
    expect(posted).toEqual([]);
  });

  it("alert: a run that writes no verified export answers 500 and alerts, even when the webhook fails too", async () => {
    store.failWrites = true;
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      expect(await cron(BEARER)).toMatchObject({ status: 500, body: { error: "INTERNAL" } });
      expect(posted).toHaveLength(1);
      expect(posted[0]).toMatch(/^CyberOS ALERT \[critical\] logical-export: the 30-minute logical export failed/);
      expect(posted[0]).toContain("store unavailable");
      webhookStatus = 502;
      expect((await cron(BEARER)).status).toBe(500);
      expect(err.mock.calls.flat().map(String).join("\n")).toMatch(/alert webhook answered 502/);
    } finally { store.failWrites = false; err.mockRestore(); }
  });

  it("alert: a run past its deadline (EXPORT_DEADLINE_MS) writes no manifest and answers 500", async () => {
    process.env.EXPORT_DEADLINE_MS = "200";
    store.beforeWrite = () => new Promise(() => undefined);
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try { expect((await cron(BEARER)).status).toBe(500); } finally { store.beforeWrite = undefined; err.mockRestore(); }
    expect(posted[0]).toMatch(/deadline reached/);
  });

  it("alert: a verified export whose retention failed answers 200 and sends one critical alert", async () => {
    store.files.set("exports/0000000000000000/20200101T000000000Z/manifest.json", { bytes: new Uint8Array([1]), contentType: "application/json" });   // another identity: untouched
    const id = (await import("@/ops/journal")).headIdentity(process.env.NEXT_PUBLIC_SUPABASE_URL);
    // 60 older exports, hourly over 1 to 3 January 2020
    for (let i = 0; i < 60; i++) store.files.set(`exports/${id}/2020010${1 + Math.floor(i / 24)}T${String(i % 24).padStart(2, "0")}0000000Z/manifest.json`, { bytes: new TextEncoder().encode("{}"), contentType: "application/json" });   // readable, no GOD record head: the usual rule
    store.failDeletes = true;
    try {
      const r = await cron(BEARER);
      expect(r).toMatchObject({ status: 200, body: { verified: true, alerted: true, retention: { error: expect.stringMatching(/store unavailable/) } } });
      expect(posted).toHaveLength(1);
      expect(posted[0]).toMatch(/^CyberOS ALERT \[critical\] logical-export: export \d{8}T\d{9}Z written and verified, but the retention failed/);
    } finally { store.failDeletes = false; }
    posted = [];
    const ok = await cron(BEARER);
    // 64 complete: the 4 runs of this file and the 60 older; the 48 newest stay (each day's newest among them), 16 go
    expect(ok.body).toMatchObject({ alerted: false, retention: { kept: 48 } });
    expect(ok.body.retention.deleted).toHaveLength(16);
    expect(ok.body.retention.deleted.every((x: string) => x.startsWith("20200101T"))).toBe(true);
    expect(store.files.has("exports/0000000000000000/20200101T000000000Z/manifest.json")).toBe(true);
  });

  it("is always dynamic, with the 800 s function limit", async () => {
    const m = await import("@/app/api/v1/cron/export/route");
    expect([m.dynamic, m.maxDuration]).toEqual(["force-dynamic", 800]);
  });
});
