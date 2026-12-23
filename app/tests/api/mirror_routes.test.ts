// T-PLAN02-05 route conformance: copy-on-bind runs after a successful bind (next/server `after`), and GET /api/v1/cron/mirror,
// the hourly sweeper Vercel Cron calls with the CRON_SECRET bearer (app/vercel.json). The stores are the in-memory ones of
// tests/mirror-fakes.ts; the source side reads the harness's stored bytes, so the bind route and the job see the same bucket.
// The sweeper alerts the operators (src/ops/alerts.ts) when a sweep leaves unresolved findings or cannot run; fetch is stubbed,
// so the alert webhook is the only network call and is recorded.
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { boot, as, req, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
import { MemoryStore } from "../mirror-fakes";
import { mirrorPath, SOURCE_PREFIX, type Listed, type SourceStore } from "@/domain/mirror";

const mirror = new MemoryStore();
/** The harness bucket (state.blobs, keyed evidence/<storage path>) as the mirror job's source. */
const source: SourceStore = {
  async *list(prefix: string): AsyncIterable<Listed> {
    for (const [k, b] of state.blobs) if (k.startsWith(`evidence/${prefix}`)) yield { path: k.slice("evidence/".length), size: b.byteLength };
  },
  read: async (path: string) => state.blobs.get(`evidence/${path}`) ?? null,
};
const deferred: Array<() => Promise<unknown>> = [];
const env = { configured: true };
vi.mock("@/db/server", () => serverMock());
vi.mock("@/db/mirrorStores", () => ({ mirrorConfigured: () => env.configured, mirrorStores: () => ({ source, mirror }) }));
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: (fn: () => Promise<unknown>) => { deferred.push(fn); } }));
import { POST as stagePost } from "@/app/api/v1/projects/[projectId]/attachments/route";
import { POST as bindPost } from "@/app/api/v1/attachments/[uploadId]/bind/route";
import { GET as cronGet } from "@/app/api/v1/cron/mirror/route";

const rid = () => randomUUID();
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
async function stageAndUpload(text: string) {
  const bytes = new TextEncoder().encode(text); const s = sha(bytes);
  const st = (await res(stagePost(req("POST", { sha256: s, size: bytes.byteLength, mime: "text/plain", requestId: rid() }), ctx({ projectId: state.project })))).body;
  state.blobs.set(`evidence/${st.storage_path}`, bytes); state.blobTypes.set(`evidence/${st.storage_path}`, "text/plain");
  return { bytes, sha: s, uploadId: st.upload_id as string };
}
const status = async (s: string) => (await state.db!.query<{ mirror_status: string }>(`select mirror_status from objects where sha256 = $1`, [s])).rows[0].mirror_status;
const cron = (auth?: string) => res(cronGet(new Request("http://test.local/api/v1/cron/mirror", { headers: auth ? { authorization: auth } : {} })));
const SECRET = ["mirror", "route", "bearer", "value"].join("-");   // built at runtime: no key-like literal in the source
const BEARER = `Bearer ${SECRET}`;
const WEBHOOK = "https://alerts.test/hook";
/** The alert webhook: records each posted text; `webhookStatus` is its answer. */
let posted: string[] = []; let webhookStatus = 200;
const fakeFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url !== WEBHOOK) throw new Error(`unexpected network call to ${url}`);
  posted.push((JSON.parse(String(init?.body)) as { text: string }).text);
  return new Response("ok", { status: webhookStatus });
};

beforeAll(async () => { await boot(); as(U.demo); });
beforeEach(() => {
  deferred.length = 0; env.configured = true; process.env.CRON_SECRET = SECRET; process.env.ALERT_WEBHOOK_URL = WEBHOOK;
  posted = []; webhookStatus = 200; vi.stubGlobal("fetch", fakeFetch);
});
afterEach(() => { vi.unstubAllGlobals(); delete process.env.ALERT_WEBHOOK_URL; });

describe("copy-on-bind (architecture section 4 step 2)", () => {
  it("a successful bind answers first, then copies the verified bytes to objects/<sha256>", async () => {
    const u = await stageAndUpload("copy on bind\n");
    const r = await res(bindPost(req("POST", { requestId: rid() }), ctx({ uploadId: u.uploadId })));
    expect(r.status).toBe(200);
    expect(await status(u.sha)).toBe("pending");                    // the response does not wait for the copy
    expect(deferred).toHaveLength(1);
    await deferred[0]();
    expect(mirror.files.get(mirrorPath(u.sha))?.bytes).toEqual(u.bytes);
    expect(await status(u.sha)).toBe("mirrored");
  });

  it("a refused bind schedules nothing; without the Blob token the object stays pending for the sweeper", async () => {
    expect((await res(bindPost(req("POST", { requestId: rid() }), ctx({ uploadId: randomUUID() })))).status).toBe(404);
    expect(deferred).toHaveLength(0);
    env.configured = false;
    const u = await stageAndUpload("no blob token\n");
    expect((await res(bindPost(req("POST", { requestId: rid() }), ctx({ uploadId: u.uploadId })))).status).toBe(200);
    expect(deferred).toHaveLength(0);
    expect(await status(u.sha)).toBe("pending");
  });

  it("a failed copy never fails the bind: the error is logged and the object is left for the sweeper", async () => {
    const u = await stageAndUpload("store down\n");
    expect((await res(bindPost(req("POST", { requestId: rid() }), ctx({ uploadId: u.uploadId })))).status).toBe(200);
    mirror.failWrites = true;
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try { await deferred[0](); } finally { mirror.failWrites = false; err.mockRestore(); }
    expect(await status(u.sha)).toBe("failed");
  });
});

describe("GET /api/v1/cron/mirror (hourly sweeper)", () => {
  it("401 without or with a wrong bearer, whatever the configuration (as the ops routes); 503 only for the scheduler while the Blob token is unset", async () => {
    expect((await cron()).status).toBe(401);
    expect((await cron("Bearer wrong")).status).toBe(401);
    expect((await cron(SECRET)).status).toBe(401);
    process.env.CRON_SECRET = "short";   // under 16 characters: never authorizes, as the T-PLAN02-08 jobs
    expect((await cron("Bearer short")).status).toBe(401);
    process.env.CRON_SECRET = SECRET;
    env.configured = false;
    expect((await cron()).status).toBe(401);   // an unauthenticated caller learns nothing about the configuration
    expect((await cron(BEARER)).status).toBe(503);
    delete process.env.CRON_SECRET;
    expect((await cron()).status).toBe(401);
    expect((await cron(BEARER)).status).toBe(401);
    expect(posted).toEqual([]);
  });

  it("200 with the parity report: the objects the copy did not reach are mirrored, and the run is recorded", async () => {
    const r = await cron(BEARER);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ schema: "mirror-parity/1", objects: 3, unresolved: 0, source: { prefix: SOURCE_PREFIX }, counts: { repaired: 2, missing_in_mirror: 2 } });
    for (const s of (await state.db!.query<{ sha256: string; mirror_status: string }>(`select sha256, mirror_status from objects`)).rows) expect(s.mirror_status, s.sha256).toBe("mirrored");
    const again = await cron(BEARER);
    expect(again.body).toMatchObject({ parity: true, unresolved: 0, counts: { hash_verified: 3 } });
    expect((await state.db!.query(`select 1 from mirror_parity_runs`)).rows).toHaveLength(2);
    expect(posted).toEqual([]);   // full parity: no alert
  });

  it("503 while S has recovery in progress", async () => {
    await state.db!.query(`select set_maintenance(true, 'drill', $1, $2)`, [U.stephen, rid()]);
    try { expect((await cron(BEARER)).status).toBe(503); }
    finally { await state.db!.query(`select set_maintenance(false, null, $1, $2)`, [U.stephen, rid()]); }
    expect(posted).toEqual([]);   // a refusal S chose, not a failure: no alert
  });

  it("alert: a sweep leaving unresolved findings (a lost source object, an orphan) sends one critical alert; 200 with the report", async () => {
    const [lost] = [...state.blobs.keys()].filter((k) => k.startsWith("evidence/")).sort();
    const bytes = state.blobs.get(lost)!; const orphan = mirrorPath("e".repeat(64));
    state.blobs.delete(lost); mirror.files.set(orphan, { bytes: new Uint8Array([1]), contentType: "text/plain" });
    try {
      const r = await cron(BEARER);
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ parity: false, unresolved: 2, alerted: true, counts: { missing_in_source: 1, orphans_in_mirror: 1 } });
      expect(posted).toHaveLength(1);
      expect(posted[0]).toMatch(/^CyberOS ALERT \[critical\] mirror-sweeper: 2 unresolved findings in the mirror parity sweep/);
      expect(posted[0]).toContain(lost.slice("evidence/".length));   // the lost object's path, for runbook section 4
      expect(posted[0]).toContain(orphan);
      expect(posted[0]).toContain("missing_in_source");
    } finally { state.blobs.set(lost, bytes); mirror.files.delete(orphan); }
    posted = [];
    expect((await cron(BEARER)).body).toMatchObject({ parity: true, unresolved: 0, alerted: false });
    expect(posted).toEqual([]);
  });

  it("alert: a sweep that throws (a store answering 5xx) is reported to the operators and answers 500, even when the webhook fails too", async () => {
    const list = mirror.list;
    mirror.list = () => ({ [Symbol.asyncIterator]: () => ({ next: async () => { throw new Error("Blob store answered 502"); } }) });
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const r = await cron(BEARER);
      expect(r).toMatchObject({ status: 500, body: { error: "INTERNAL" } });
      expect(posted).toHaveLength(1);
      expect(posted[0]).toMatch(/^CyberOS ALERT \[critical\] mirror-sweeper: the mirror parity sweep could not run/);
      expect(posted[0]).toContain("Blob store answered 502");
      webhookStatus = 502;
      expect((await cron(BEARER)).status).toBe(500);   // the alert failed too: still 500, and both errors reach the function log
      expect(err.mock.calls.flat().map(String).join("\n")).toMatch(/alert webhook answered 502/);
    } finally { mirror.list = list; err.mockRestore(); }
  });

  it("a sweep reaching its deadline (MIRROR_SWEEP_DEADLINE_MS) answers 200 with the partial report and alerts", async () => {
    const [first] = [...mirror.files.keys()].filter((k) => k.startsWith("objects/")).sort();
    mirror.stalled.add(first);
    // against hosted Postgres the sweep's database calls before the listing take longer than 300 ms, and a deadline reached
    // inside the listing is a failure (500), not a partial report; 5 s leaves the listing done and the stalled read to meet it
    // locally 2 s, not 300 ms: under load the PGlite calls before the listing took longer than 300 ms (sm-mediums-a review)
    process.env.MIRROR_SWEEP_DEADLINE_MS = process.env.STAGING_DATABASE_URL ? "5000" : "2000";
    try {
      const r = await cron(BEARER);
      expect(r).toMatchObject({ status: 200, body: { stopped: "deadline", alerted: true } });
      expect(posted).toHaveLength(1);
      expect(posted[0]).toMatch(/^CyberOS ALERT \[critical\] mirror-sweeper: the mirror parity sweep stopped at its deadline/);
    } finally { mirror.stalled.clear(); delete process.env.MIRROR_SWEEP_DEADLINE_MS; }
  });

  it("is always dynamic, as its sibling routes", async () => {
    expect((await import("@/app/api/v1/cron/mirror/route")).dynamic).toBe("force-dynamic");
  });

  it("app/vercel.json schedules the sweeper hourly at this path", () => {
    const v = JSON.parse(readFileSync("vercel.json", "utf8")) as { crons: Array<{ path: string; schedule: string }> };
    expect(v.crons).toContainEqual({ path: "/api/v1/cron/mirror", schedule: expect.stringMatching(/^\d{1,2} \* \* \* \*$/) });   // the other jobs: schedules.test.ts
  });
});
