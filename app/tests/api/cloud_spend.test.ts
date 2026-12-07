// Audit open item audit-failed-job-spend-fix, decided by DEC-323 ("Count it if charged"; REQ-AI-07, REQ-KEY-04, REQ-KEY-05; migration
// 0134): a cloud request on the organization's key counts against the shared cap when the provider may have charged for it. The
// #585 review's scenario (a draft whose answers are always invalid, repeated) now stops at the cap; a provider's error releases; an
// unknown outcome (no answer in time) settles; a lapsed lease settles and the next send reserves again, refused cap when the cap
// cannot cover it; a job the server holds that is cancelled or whose requester's admission ends settles; a member's key still
// reserves nothing. Server send through the routes' own resolver to the stub provider on 127.0.0.1; synthetic keys only.
import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer as httpServer, type Server as HttpServer } from "node:http";
import { createServer as httpsServer } from "node:https";
import { createServer as netServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { as, boot, req, res, serverMock, state } from "./_harness";
import { U } from "../db";
import { startStubProvider, type StubProvider } from "@/domain/providers/stub";

const deferred: Array<() => Promise<unknown>> = [];
vi.mock("@/db/server", () => serverMock());
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: (fn: () => Promise<unknown>) => { deferred.push(fn); } }));
const { POST: requestRoute } = await import("@/app/api/v1/inference/requests/route");
const { transitionClient } = await import("@/db/server");
const { chosenKey, sendCloudJob, notSent, CLOUD_FAILURE_REASONS } = await import("@/domain/providers");
const { saveKey } = await import("@/domain/keys");

const KEK = { PROVIDER_KEY_ENCRYPTION_KEY_V1: Buffer.alloc(32, 7).toString("base64"), PROVIDER_KEY_ENCRYPTION_KEY_CURRENT: "1" };
const ORG = "sk-test-" + "o".repeat(40), DEMO = "sk-test-" + "d".repeat(40);
const GOOD = JSON.stringify({ proposal: { title: "Draft", intent: "AI intent", answered_questions: [], open_questions: [] } });
const INVALID = JSON.stringify({ proposal: { title: "Draft" } });   // not the draft's shape: invalid_output every time (DR-1)
let stub: StubProvider; let draft: string;
const q = <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => state.db!.query<T>(sql, args);
const rpc = async <T = any>(fn: string, args: unknown[]): Promise<T> =>   // eslint-disable-line @typescript-eslint/no-explicit-any -- rows read back
  (await q<{ r: T }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const db = () => transitionClient() as unknown as SupabaseClient;
async function cloud() {   // paid with its estimate (DEC-318, 0121), the organization's key saved
  const id = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier, adapter, endpoint, paid, est_cost_usd)
    values ($1, 'cloud:anthropic', 'cloud', 'claude-model-for-tests', true, 'T2', 'anthropic', 'https://api.anthropic.com/v1/messages', true, 0.05) returning id`,
    [`s-${randomUUID()}`])).rows[0].id;
  await q(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [state.project, id, U.stephen]);
  await saveKey(db(), { profileId: id, ownerKind: "organization", key: ORG, actorId: U.stephen, requestId: randomUUID() });
  return id;
}
async function ask(who: string, profileId: string) {
  deferred.length = 0; as(who);
  const conv = (await rpc("start_conversation", [state.project, draft, "c", who, randomUUID()])).conversation_id;
  return res(requestRoute(req("POST", { conversationId: conv, profileId, requestId: randomUUID() })));
}
const send = (jobId: string, timeoutMs?: number) => sendCloudJob(db(), jobId, { resolveKey: chosenKey(db()), testEndpoint: stub.url, timeoutMs });
const capRoom = (room: number) => q(`update org_policy set cap_usd = coalesce((select sum(amount_usd) from allowance_reservations where status in ('reserved', 'settled')), 0) + $1 where id = 1`, [room]);
const reservations = async (jobId: string) => (await q<{ status: string; amount_usd: string }>(
  `select status, amount_usd from allowance_reservations where job_id = $1 order by created_at, id`, [jobId])).rows;

beforeAll(async () => {
  await boot(); Object.assign(process.env, KEK); stub = await startStubProvider();
  draft = (await rpc("create_draft", [state.project, "D", U.demo, randomUUID()])).draft_id;
  await rpc("save_draft", [state.project, draft, 0, JSON.stringify({ title: "Draft", intent: "v1", answered_questions: [] }), U.demo, randomUUID()]);
  await capRoom(1000);
});
afterAll(async () => { for (const k of Object.keys(KEK)) delete process.env[k]; await stub?.close(); });

describe("count it if charged (DEC-323; REQ-AI-07)", () => {
  it("the #585 review's scenario: answers that are always invalid settle at the estimate, so the cap stops the third request", async () => {
    const p = await cloud(); stub.scenario = "success"; stub.text = INVALID;
    await capRoom(0.1);   // room for two estimates
    for (let i = 0; i < 2; i++) {
      const r = await ask(U.demo, p);
      expect(r.body).toMatchObject({ status: "queued", key_source: "organization" });
      expect(await send(r.body.job_id)).toMatchObject({ status: "failed", reason: "invalid_output" });
      expect(await reservations(r.body.job_id)).toEqual([{ status: "settled", amount_usd: "0.0500" }]);
    }
    expect(await ask(U.demo, p)).toMatchObject({ status: 402, body: { status: "refused", reason: "sdd:allowance_cap" } });
    await capRoom(1000); stub.text = GOOD;
  });

  it("the provider's own error releases; a tool call settles; no answer in time settles", async () => {
    const p = await cloud();
    const cases: Array<[StubProvider["scenario"], string, string, number | undefined]> = [
      ["server_error", "provider_unavailable", "released", undefined], ["forbidden", "provider_forbidden", "released", undefined],
      ["unauthorized", "key_invalid", "released", undefined], ["tool_use", "tool_call_output", "settled", undefined],
      ["slow", "provider_timeout", "settled", 200]];
    for (const [scenario, reason, status, timeout] of cases) {
      if (reason === "provider_forbidden" || reason === "tool_call_output" || reason === "provider_timeout")
        await saveKey(db(), { profileId: p, ownerKind: "organization", key: ORG, actorId: U.stephen, requestId: randomUUID() });   // after the 401
      const r = await ask(U.demo, p);
      stub.scenario = scenario;
      expect(await send(r.body.job_id, timeout)).toMatchObject({ status: "failed", reason });
      expect(await reservations(r.body.job_id)).toEqual([{ status, amount_usd: status === "settled" ? "0.0500" : "0.0000" }]);
    }
    stub.scenario = "success";
  });

  it("a stored answer settles with its usage; a refusal at the result settles too: the provider answered", async () => {
    const p = await cloud(); stub.scenario = "success"; stub.text = GOOD;
    const a = await ask(U.demo, p);
    expect(await send(a.body.job_id)).toMatchObject({ status: "stored" });
    expect(await reservations(a.body.job_id)).toEqual([{ status: "settled", amount_usd: "0.0500" }]);
    const b = await ask(U.demo, p);
    const c = await rpc("cloud_claim", [b.body.job_id]);
    await q(`insert into project_settings (project_id, ai_paused, paused_reason) values ($1, true, 'paused for the test')
      on conflict (project_id) do update set ai_paused = true, paused_reason = excluded.paused_reason`, [state.project]);   // REQ-AI-13 at the result
    try {
      const r = await rpc("cloud_result", [b.body.job_id, c.claim_id, { proposal: JSON.parse(GOOD).proposal, usage: { input_tokens: 1, output_tokens: 1 },
        warnings: [], observed: { runtime: "cloud:anthropic" } }, randomUUID()]);
      expect(r).toMatchObject({ status: "refused" });
    } finally { await q(`update project_settings set ai_paused = false, paused_reason = null where project_id = $1`, [state.project]); }
    expect(await reservations(b.body.job_id)).toEqual([{ status: "settled", amount_usd: "0.0500" }]);
  });

  it("a lapsed lease settles; the next send reserves again, and is refused cap when the cap cannot cover it", async () => {
    const p = await cloud(); stub.scenario = "success"; stub.text = GOOD;
    const lapse = async (jobId: string) => {
      expect(await rpc("cloud_claim", [jobId])).toMatchObject({ status: "claimed" });
      await q(`update inference_jobs set lease_until = now() - interval '1 second' where id = $1`, [jobId]);
      await rpc("expire_jobs", []);
      expect(await q(`select status from inference_jobs where id = $1`, [jobId]).then((x) => x.rows)).toEqual([{ status: "queued" }]);
    };
    const a = await ask(U.demo, p);
    await lapse(a.body.job_id);
    expect(await reservations(a.body.job_id)).toEqual([{ status: "settled", amount_usd: "0.0500" }]);
    expect(await send(a.body.job_id)).toMatchObject({ status: "stored" });   // sent again on a new reservation, settled with its answer
    expect(await reservations(a.body.job_id)).toEqual([{ status: "settled", amount_usd: "0.0500" }, { status: "settled", amount_usd: "0.0500" }]);

    const b = await ask(U.demo, p);
    await lapse(b.body.job_id);
    await capRoom(0);
    stub.requests.length = 0;
    expect(await send(b.body.job_id)).toEqual({ status: "refused", job_id: b.body.job_id, reason: "sdd:allowance_cap" });
    expect(stub.requests).toEqual([]);   // nothing sent
    expect(await q(`select status, refusal_reason from inference_jobs where id = $1`, [b.body.job_id]).then((x) => x.rows)).toEqual([{ status: "refused", refusal_reason: "cap" }]);
    expect(await reservations(b.body.job_id)).toEqual([{ status: "settled", amount_usd: "0.0500" }]);
    await capRoom(1000);
  });

  it("a job the server holds and its requester cancels is settled; a queued one is released (agent review H1)", async () => {
    const p = await cloud();
    const a = await ask(U.demo, p);
    expect(await rpc("cloud_claim", [a.body.job_id])).toMatchObject({ status: "claimed" });
    expect(await rpc("cancel_inference_job", [a.body.job_id, U.demo, randomUUID()])).toMatchObject({ status: "cancelled", was: "claimed" });
    expect(await reservations(a.body.job_id)).toEqual([{ status: "settled", amount_usd: "0.0500" }]);
    const b = await ask(U.demo, p);
    expect(await rpc("cancel_inference_job", [b.body.job_id, U.demo, randomUUID()])).toMatchObject({ status: "cancelled", was: "queued" });
    expect(await reservations(b.body.job_id)).toEqual([{ status: "released", amount_usd: "0.0000" }]);
  });

  it("an admission end settles the person's job the server holds and releases a queued one (agent review H2)", async () => {
    const p = await cloud(); const x = randomUUID();
    await q(`insert into users (id, email, admitted_at) values ($1, $2, now())`, [x, `spend-${x.slice(0, 8)}@example.test`]);
    await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [state.project, x, U.stephen]);
    const a = await ask(x, p); const b = await ask(x, p);
    expect(await rpc("cloud_claim", [a.body.job_id])).toMatchObject({ status: "claimed" });
    expect(await rpc("end_admission", [x, "spend test", U.stephen, randomUUID()])).toMatchObject({ status: "ended", requests_ended: 2 });
    expect(await reservations(a.body.job_id)).toEqual([{ status: "settled", amount_usd: "0.0500" }]);
    expect(await reservations(b.body.job_id)).toEqual([{ status: "released", amount_usd: "0.0000" }]);
  });

  it("a member's key still reserves nothing, whatever the outcome", async () => {
    const p = await cloud();
    await rpc("set_member_keys", [p, true, (await q<{ s: string }>(`select encode(sha256(convert_to(member_keys_statement(), 'UTF8')), 'hex') as s`)).rows[0].s, U.stephen, randomUUID()]);
    await saveKey(db(), { profileId: p, ownerKind: "member", key: DEMO, actorId: U.demo, requestId: randomUUID() });
    await capRoom(0);
    stub.scenario = "success"; stub.text = INVALID;
    const r = await ask(U.demo, p);
    expect(r.body).toMatchObject({ status: "queued", key_source: "member" });
    expect(await send(r.body.job_id)).toMatchObject({ status: "failed", reason: "invalid_output" });
    expect((await q<{ n: string }>(`select coalesce(sum(amount_usd), 0) as n from allowance_reservations where job_id = $1`, [r.body.job_id])).rows[0].n).toMatch(/^0(\.0+)?$/);
    await capRoom(1000); stub.text = GOOD;
  });

  it("one declaration: the charged reasons are exactly the sender's answered or unknown outcomes", async () => {
    const charged = (await q<{ r: string }>(`select r from unnest($1::text[]) r where cloud_failure_charged(r) order by r`, [[...CLOUD_FAILURE_REASONS]])).rows.map((x) => x.r);
    expect(charged).toEqual(["invalid_output", "provider_timeout", "provider_unreachable", "tool_call_output"]);
  });
});

// DEC-324 ("Don't count it"; open item dec324-not-sent-fix; migration 0138): a send that never reached the provider is released, by
// the code of fetch's own error; every other failed send still settles at the estimate (DEC-323). Each case is a real socket on
// 127.0.0.1 or a real lookup of a reserved name, reached through the sender's own fetch call (fetchFn only swaps the address).
const hasOpenssl = (() => { try { execFileSync("openssl", ["version"], { stdio: "ignore" }); return true; } catch { return false; } })();
describe("never sent is not counted (DEC-324; REQ-AI-07)", () => {
  let plain: HttpServer; let base = ""; let closedPort = 0;
  beforeAll(async () => {
    plain = httpServer((rq, rs) => {
      rq.resume();
      rq.on("end", () => {
        if (rq.url === "/redirect") { rs.writeHead(302, { location: "https://api.anthropic.com/v1/messages" }); rs.end(); }
        else if (rq.url === "/reset") rq.socket.resetAndDestroy();   // the request arrived, then the connection is reset
        // "/hang": no answer, until the send's own timeout
      });
    });
    await new Promise<void>((r) => plain.listen(0, "127.0.0.1", r));
    base = `http://127.0.0.1:${(plain.address() as AddressInfo).port}`;
    const probe = netServer(); await new Promise<void>((r) => probe.listen(0, "127.0.0.1", r));
    closedPort = (probe.address() as AddressInfo).port; await new Promise<void>((r) => probe.close(() => r()));   // nothing listens there now
  });
  afterAll(async () => { plain.closeAllConnections(); await new Promise<void>((r) => plain.close(() => r())); });

  const via = (target: string, jobId: string, timeoutMs = 2_000) => sendCloudJob(db(), jobId, { resolveKey: chosenKey(db()), testEndpoint: stub.url, timeoutMs,
    fetchFn: ((_url: string, init: RequestInit) => fetch(target, init)) as typeof fetch });
  async function outcome(target: string, timeoutMs?: number) {
    const p = await cloud(); const r = await ask(U.demo, p);
    expect(r.body).toMatchObject({ status: "queued", key_source: "organization" });
    return { sent: await via(target, r.body.job_id, timeoutMs), resv: await reservations(r.body.job_id) };
  }
  const released = [{ status: "released", amount_usd: "0.0000" }], settled = [{ status: "settled", amount_usd: "0.0500" }];

  it("the connection is refused: released", async () => {
    const o = await outcome(`http://127.0.0.1:${closedPort}/v1/messages`);
    expect(o.sent).toMatchObject({ status: "failed", reason: "provider_not_reached" }); expect(o.resv).toEqual(released);
  });
  it("the provider's name does not resolve: released", async () => {
    const o = await outcome("http://provider.cyberos-test.invalid/v1/messages");   // RFC 6761: .invalid never resolves
    expect(o.sent).toMatchObject({ status: "failed", reason: "provider_not_reached" }); expect(o.resv).toEqual(released);
  });
  it.skipIf(!hasOpenssl)("the TLS certificate check fails: released", async () => {
    const dir = mkdtempSync(join(tmpdir(), "not-sent-tls-"));
    try {
      execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", "k.pem", "-out", "c.pem", "-days", "2", "-subj", "/CN=127.0.0.1"], { cwd: dir, stdio: "ignore" });
      let requests = 0;
      const tls = httpsServer({ key: readFileSync(join(dir, "k.pem")), cert: readFileSync(join(dir, "c.pem")) }, (_q, rs) => { requests++; rs.end("{}"); });
      await new Promise<void>((r) => tls.listen(0, "127.0.0.1", r));
      try {
        const o = await outcome(`https://127.0.0.1:${(tls.address() as AddressInfo).port}/v1/messages`);
        expect(o.sent).toMatchObject({ status: "failed", reason: "provider_not_reached" }); expect(o.resv).toEqual(released);
        expect(requests).toBe(0);   // the self-signed certificate stopped the handshake: no request reached the server
      } finally { tls.closeAllConnections(); await new Promise<void>((r) => tls.close(() => r())); }
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  it("no answer in time, a reset after the request arrived, and a refused redirect still settle at the estimate (DEC-323)", async () => {
    for (const [path, reason, timeout] of [["/hang", "provider_timeout", 300], ["/reset", "provider_unreachable", undefined],
      ["/redirect", "provider_unreachable", undefined]] as const) {
      const o = await outcome(base + path, timeout);
      expect(o.sent, path).toMatchObject({ status: "failed", reason }); expect(o.resv, path).toEqual(settled);
    }
  });
  it("only a listed code on the cause counts as not sent; a multi-address connect only when every attempt is", () => {
    const failed = (cause: unknown) => new TypeError("fetch failed", { cause });
    expect(notSent(failed(Object.assign(new Error("x"), { code: "ECONNREFUSED" })))).toBe(true);
    const attempts = (...codes: string[]) =>   // Node's shape: the AggregateError carries its first attempt's code (agent review M1)
      Object.assign(new AggregateError(codes.map((code) => Object.assign(new Error(code), { code }))), { code: codes[0] });
    expect(notSent(failed(attempts("ECONNREFUSED", "ECONNREFUSED")))).toBe(true);
    for (const code of ["ECONNRESET", "UND_ERR_SOCKET", "UND_ERR_CONNECT_TIMEOUT", "ETIMEDOUT", "EPIPE", "ERR_SSL_WRONG_VERSION_NUMBER", undefined])
      expect(notSent(failed(Object.assign(new Error("x"), { code }))), String(code)).toBe(false);
    expect(notSent(failed(attempts("ECONNREFUSED", "ETIMEDOUT")))).toBe(false);   // one attempt timed out: counted
    expect(notSent(failed(Object.assign(new AggregateError([]), { code: "ECONNREFUSED" })))).toBe(false);
    expect(notSent(new Error("no cause"))).toBe(false);
    expect(notSent(null)).toBe(false);
  });
});
