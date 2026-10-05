// T-AIPORT01-02 deciding evidence, end to end (architecture §7; AC-27 route tests; plan §4.6 negative tests): the real
// connector worker talks to the real route handlers (PGlite) and to a fake loopback runtime. Pairing keeps the token in the
// protected store only; a job runs claim → stateless tool-free runtime call → editable proposal; a tool-call answer ends the job
// failed with nothing proposed; a dropped connection after the server stored the result is retried with the same key and
// yields one proposal; a revoked device loses its lease mid-job and posts nothing; a redirect off the loopback is refused.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, req, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as codes } from "@/app/api/v1/devices/pairing-codes/route";
import { DELETE as revokeRoute } from "@/app/api/v1/devices/[deviceId]/route";
import { POST as pairRoute } from "@/app/api/v1/connector/pair/route";
import { POST as claimRoute } from "@/app/api/v1/connector/claim/route";
import { POST as renewRoute } from "@/app/api/v1/connector/jobs/[jobId]/renew/route";
import { POST as resultRoute } from "@/app/api/v1/connector/jobs/[jobId]/result/route";
import { POST as failRoute } from "@/app/api/v1/connector/jobs/[jobId]/fail/route";
import { POST as attestRoute } from "@/app/api/v1/devices/[deviceId]/attestations/route";
import { DELETE as revokeAttestationRoute } from "@/app/api/v1/attestations/[attestationId]/route";
import { POST as draftsPost } from "@/app/api/v1/projects/[projectId]/drafts/route";
import { POST as conversationsPost } from "@/app/api/v1/projects/[projectId]/conversations/route";
import { POST as inferencePost } from "@/app/api/v1/inference/requests/route";
import { memoryStore } from "../../connector/credentials.ts";
import { serverClient, type Claimed } from "../../connector/server.ts";
import { runJob } from "../../connector/worker.ts";
import type { RuntimeConfig } from "../../connector/runtime.ts";
import { lmstudio } from "../../connector/adapters.ts";
import { configDigest } from "../../connector/assurance.ts";

const SERVER = "https://sdd.test";
const RT: RuntimeConfig = { kind: "lmstudio", origin: "http://127.0.0.1:1234", model: "qwen3-8b" };
const rid = () => randomUUID();
type Handler = (r: Request) => Promise<Response>;

/** Route the connector's server calls to the real handlers; `hook` may observe or drop a response. */
function serverFetch(hook?: (path: string, r: Response) => Response | null): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input)); const r = new Request(url, init); const p = url.pathname;
    let m: RegExpMatchArray | null; let h: Handler;
    if (p === "/api/v1/connector/pair") h = pairRoute;
    else if (p === "/api/v1/connector/claim") h = claimRoute;
    else if ((m = p.match(/^\/api\/v1\/connector\/jobs\/([^/]+)\/(renew|result|fail)$/))) {
      const route = { renew: renewRoute, result: resultRoute, fail: failRoute }[m[2] as "renew" | "result" | "fail"]; const jobId = m[1];
      h = (x) => route(x, ctx({ jobId }));
    } else throw new Error(`unexpected server path ${p}`);
    const out = await h(r);
    const hooked = hook ? hook(p, out) : out;
    if (!hooked) throw new TypeError("fetch failed: connection reset");
    return hooked;
  }) as typeof fetch;
}

/** A fake loopback LM Studio: token-enforced model list (/api/v0/models) and chat; records the chat calls it was sent. */
const QWEN = { id: "qwen3-8b", object: "model", type: "llm", quantization: "Q4_K_M", state: "loaded", max_context_length: 32768 };
const LM_TOKEN = "lm-test-token-123";
function runtime(reply: (body: Record<string, unknown>) => unknown, opts: { delayMs?: number; status?: number; redirect?: boolean; models?: unknown[]; authOff?: boolean } = {}) {
  const seen: Array<{ url: string; init: RequestInit; body: Record<string, unknown> }> = [];
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.pathname === "/api/v0/models") {
      const auth = new Headers(init?.headers).get("authorization");
      if (!opts.authOff && auth !== `Bearer ${LM_TOKEN}`) return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 });
      return new Response(JSON.stringify({ object: "list", data: opts.models ?? [QWEN] }), { status: 200 });
    }
    const body = JSON.parse(String(init?.body)); seen.push({ url: String(input), init: init!, body });
    if (opts.redirect) { if (init?.redirect === "error") throw new TypeError("fetch failed: unexpected redirect"); return Response.redirect("https://cloud.example/v1/chat/completions", 307); }
    if (opts.delayMs) await new Promise<void>((resolve, reject) => { const t = setTimeout(resolve, opts.delayMs); init?.signal?.addEventListener("abort", () => { clearTimeout(t); reject(new DOMException("aborted", "AbortError")); }); });
    return new Response(JSON.stringify(reply(body)), { status: opts.status ?? 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return { seen, fetchFn };
}
const notExposed = async () => ({ exposed: false, addresses: [] });
const answer = (content: unknown, extra: Record<string, unknown> = {}) => () => ({ model: "qwen3-8b", choices: [{ index: 0, message: { role: "assistant", ...(typeof content === "string" ? { content } : content as object) }, finish_reason: "stop" }], usage: { prompt_tokens: 20, completion_tokens: 8, total_tokens: 28 }, ...extra });

let profile: string; let conversation: string;
const store = memoryStore();
const server = (hook?: (path: string, r: Response) => Response | null) => serverClient(SERVER, () => store.get(SERVER), serverFetch(hook));
async function queueJob(profileId = profile): Promise<string> {
  as(U.demo);
  const q = await res(inferencePost(req("POST", { conversationId: conversation, profileId, requestId: rid() }))); expect(q.status).toBe(202);
  return q.body.job_id;
}
async function claimed(): Promise<Claimed> { const c = await server().claim(); expect(c.status).toBe("claimed"); return c as Claimed; }
const jobRow = async (id: string) => (await state.db!.query<{ status: string; result: Record<string, unknown> | null; failure: Record<string, unknown> | null }>(`select status, result, failure from inference_jobs where id = $1`, [id])).rows[0];
const proposalsFor = async (id: string) => (await state.db!.query<{ n: number }>(`select count(*)::int as n from proposals p join inference_jobs j on j.result_proposal_id = p.id where j.id = $1`, [id])).rows[0].n;

beforeAll(async () => {
  await boot();
  profile = (await state.db!.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ('lm-local', 'lmstudio', 'local', 'qwen3-8b', true, 'T1') returning id`)).rows[0].id;
  await state.db!.query(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [state.project, profile, U.stephen]);
  as(U.demo);
  const d = (await res(draftsPost(req("POST", { title: "D", requestId: rid() }), ctx({ projectId: state.project })))).body.draft_id;
  conversation = (await res(conversationsPost(req("POST", { draftId: d, intent: "i", requestId: rid() }), ctx({ projectId: state.project })))).body.conversation_id;
});

describe("pairing through the connector client", () => {
  it("exchanges the one-time code; the device token goes to the protected store and nowhere else", async () => {
    as(U.demo);
    const code = (await res(codes(req("POST", { requestId: rid() })))).body.code;
    const r = await server().pair(code, "Demo's MacBook");
    await store.set(SERVER, r.device_token);
    expect(r.device_token).toMatch(/^cyb_/);
    const row = (await state.db!.query<{ token_hash: string }>(`select token_hash from devices where id = $1`, [r.device_id])).rows[0];
    expect(row.token_hash).toMatch(/^[0-9a-f]{64}$/); expect(row.token_hash).not.toContain(r.device_token);
    await expect(server().pair(code, "again")).rejects.toThrow();   // one-time code
  });
});

describe("one job end to end", () => {
  it("claim → stateless tool-free runtime call to the configured loopback endpoint → stored editable proposal with observations", async () => {
    const job = await queueJob(); const c = await claimed(); expect(c.job_id).toBe(job);
    const rt = runtime(answer(JSON.stringify({ proposal: { intent: "from the local model" } })));
    const o = await runJob(c, { runtimeToken: LM_TOKEN, probe: notExposed, server: server(), runtime: RT, fetchFn: rt.fetchFn });
    expect(o).toMatchObject({ kind: "stored", jobId: job, staleDraft: false });
    expect(rt.seen).toHaveLength(1);
    expect(rt.seen[0].url).toBe("http://127.0.0.1:1234/v1/chat/completions"); expect(rt.seen[0].init.redirect).toBe("error");
    expect(rt.seen[0].body).toMatchObject({ model: "qwen3-8b", store: false, stream: false });
    for (const k of ["tools", "tool_choice", "functions", "function_call", "integrations"]) expect(rt.seen[0].body).not.toHaveProperty(k);
    const row = await jobRow(job); expect(row.status).toBe("completed");
    expect(row.result).toMatchObject({ proposal: { intent: "from the local model" }, usage: { total_tokens: 28 }, observed: { runtime: "lmstudio", model: "qwen3-8b", stateless: true, tools_sent: false, context_length: 32768, quantization: "Q4_K_M",
      assurance: { tier: "T1", required_tier: "T1", failed: [], attestation_id: null } } });
    expect(await proposalsFor(job)).toBe(1);
  });
});

describe("negative route tests (plan §4.6)", () => {
  it("tool-call output in a response: the job ends failed with the reason; nothing is proposed", async () => {
    const job = await queueJob(); const c = await claimed();
    const rt = runtime(answer({ content: null, tool_calls: [{ id: "1", type: "function", function: { name: "shell", arguments: "{\"cmd\":\"rm -rf /\"}" } }] }));
    const o = await runJob(c, { runtimeToken: LM_TOKEN, probe: notExposed, server: server(), runtime: RT, fetchFn: rt.fetchFn });
    expect(o).toMatchObject({ kind: "failed", reason: "tool_call_output" });
    const row = await jobRow(job); expect(row.status).toBe("failed"); expect(row.failure).toMatchObject({ reason: "tool_call_output" });
    expect(await proposalsFor(job)).toBe(0);
  });
  it("a job naming another model is refused before dispatch: the runtime is never called", async () => {
    const job = await queueJob(); const c = await claimed();
    const rt = runtime(answer("{}"));
    const o = await runJob(c, { runtimeToken: LM_TOKEN, probe: notExposed, server: server(), runtime: { ...RT, model: "a-different-model" }, fetchFn: rt.fetchFn });
    expect(o).toMatchObject({ kind: "failed", reason: "invalid_request" }); expect(rt.seen).toHaveLength(0);
    expect((await jobRow(job)).status).toBe("failed");
  });
  it("a redirect away from the loopback endpoint is refused (runtime_error), nothing proposed", async () => {
    const job = await queueJob(); const c = await claimed();
    const o = await runJob(c, { runtimeToken: LM_TOKEN, probe: notExposed, server: server(), runtime: RT, fetchFn: runtime(answer("{}"), { redirect: true }).fetchFn });
    expect(o).toMatchObject({ kind: "failed", reason: "runtime_error" }); expect(await proposalsFor(job)).toBe(0);
  });
  it("a dropped connection after the server stored the result: the retry reuses the key and yields one proposal", async () => {
    const job = await queueJob(); const c = await claimed();
    let dropped = 0;
    const flaky = server((path, r) => (path.endsWith("/result") && dropped++ === 0 ? null : r));
    const o = await runJob(c, { runtimeToken: LM_TOKEN, probe: notExposed, server: flaky, runtime: RT, fetchFn: runtime(answer(JSON.stringify({ proposal: { intent: "once" } }))).fetchFn, sleep: async () => {} });
    expect(o.kind).toBe("stored"); expect(dropped).toBe(2);
    expect((await state.db!.query<{ n: number }>(`select count(*)::int as n from proposals where content = '{"intent":"once"}'::jsonb`)).rows[0].n).toBe(1);
    expect((await jobRow(job)).status).toBe("completed");
  });
  it("revoked pairing mid-job: the renewal fails, the runtime call is aborted, nothing is posted", async () => {
    const job = await queueJob(); const c = await claimed();
    const dev = (await state.db!.query<{ id: string }>(`select device_id as id from inference_jobs where id = $1`, [job])).rows[0].id;
    as(U.demo); expect((await res(revokeRoute(req("DELETE", undefined, `http://test.local/x?requestId=${rid()}`), ctx({ deviceId: dev })))).status).toBe(200);
    const rt = runtime(answer(JSON.stringify({ proposal: { intent: "late" } })), { delayMs: 2000 });
    const o = await runJob(c, { runtimeToken: LM_TOKEN, probe: notExposed, server: server(), runtime: RT, fetchFn: rt.fetchFn, renewEveryMs: 50 });
    expect(o.kind).toBe("lease_lost"); expect(await proposalsFor(job)).toBe(0);
    expect((await jobRow(job)).status).toBe("claimed");   // the lease lapses on the server; expiry handles it (T-AIPORT01-04)
    await expect(server().claim()).rejects.toThrow(/refused the device/);
  });
});

describe("route assurance end to end (AC-27; plan §4.6; V08 drift and revocation)", () => {
  const LM_STATEMENTS = { loopback_only: true, no_cloud_models: true, no_tool_integrations: true, chat_storage_off: true, logs_within_7_days: true, no_synced_copies: true,
    loss_reported_as_incident: true, runtime_auth_on: true, lm_link_off: true, serve_on_network_off: true, mcp_via_api_off: true };
  let protectedProfile: string; let deviceId: string;
  const ok = () => runtime(answer(JSON.stringify({ proposal: { intent: "protected" } })));
  const run = async (rt: ReturnType<typeof runtime>, profileId: string, cfg: RuntimeConfig = RT) => { const job = await queueJob(profileId); const c = await claimed(); return { job, c, o: await runJob(c, { runtimeToken: LM_TOKEN, probe: notExposed, server: server(), runtime: cfg, fetchFn: rt.fetchFn }) }; };
  beforeAll(async () => {
    protectedProfile = (await state.db!.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled) values ('lm-protected', 'lmstudio', 'local', 'qwen3-8b', true) returning id`)).rows[0].id;
    await state.db!.query(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [state.project, protectedProfile, U.stephen]);
    as(U.demo);
    const code = (await res(codes(req("POST", { requestId: rid() })))).body.code;
    const p = await server().pair(code, "Demo's second Mac"); await store.set(SERVER, p.device_token); deviceId = p.device_id;
  });
  it("a protected (T2) job with no attestation is refused before any content reaches the runtime", async () => {
    const rt = ok(); const { job, o } = await run(rt, protectedProfile);
    expect(o).toMatchObject({ kind: "failed", reason: "assurance_unmet" }); expect((o as { detail: string }).detail).toMatch(/tier T1 below required T2; no attestation/);
    expect(rt.seen).toHaveLength(0); expect((await jobRow(job)).status).toBe("failed");
  });
  it("the owner attests the digest the connector computes; the next protected job runs at T2", async () => {
    const det = await lmstudio.detect({ fetchFn: ok().fetchFn, rt: RT, token: LM_TOKEN, signal: AbortSignal.timeout(5000) });
    as(U.outsider);
    expect((await res(attestRoute(req("POST", { runtime: "lmstudio", configSha256: configDigest(RT, det).sha256, statements: LM_STATEMENTS, requestId: rid() }), ctx({ deviceId })))).status).toBe(404);
    as(U.demo);
    const a = await res(attestRoute(req("POST", { runtime: "lmstudio", configSha256: configDigest(RT, det).sha256, statements: LM_STATEMENTS, requestId: rid() }), ctx({ deviceId })));
    expect(a.status).toBe(200);
    const rt = ok(); const { job, o } = await run(rt, protectedProfile);
    expect(o.kind).toBe("stored"); expect(rt.seen).toHaveLength(1);
    expect((await jobRow(job)).result).toMatchObject({ observed: { assurance: { tier: "T2", required_tier: "T2", attestation_id: a.body.attestation_id } } });
  });
  it("drift after attestation (the runtime now serves another quantization) lapses T2: refused, runtime chat never called", async () => {
    const rt = runtime(answer("{}"), { models: [{ ...QWEN, quantization: "Q8_0" }] }); const { o } = await run(rt, protectedProfile);
    expect(o).toMatchObject({ kind: "failed", reason: "assurance_unmet" }); expect((o as { detail: string }).detail).toMatch(/configuration changed since attestation/); expect(rt.seen).toHaveLength(0);
  });
  it("revocation: after the owner revokes the attestation, protected jobs are refused again", async () => {
    const att = (await state.db!.query<{ id: string }>(`select id from device_attestations where device_id = $1 and revoked_at is null and superseded_at is null`, [deviceId])).rows[0].id;
    as(U.demo); expect((await res(revokeAttestationRoute(req("DELETE", undefined, `http://test.local/x?requestId=${rid()}`), ctx({ attestationId: att })))).status).toBe(200);
    const rt = ok(); const { o } = await run(rt, protectedProfile);
    expect(o).toMatchObject({ kind: "failed", reason: "assurance_unmet" }); expect(rt.seen).toHaveLength(0);
  });
  it("token authentication off on LM Studio drops even a fixtures (T1) job to T0", async () => {
    const rt = runtime(answer("{}"), { authOff: true }); const { o } = await run(rt, profile);
    expect(o).toMatchObject({ kind: "failed", reason: "assurance_unmet" }); expect((o as { detail: string }).detail).toMatch(/T0.*runtime_auth/); expect(rt.seen).toHaveLength(0);
  });
  it("a model without structured output is refused as a missing capability (REQ-AI-03)", async () => {
    const rt = runtime(answer("{}"), { models: [{ ...QWEN, type: "embeddings" }] }); const { o } = await run(rt, profile);
    expect(o).toMatchObject({ kind: "failed", reason: "capability_missing" }); expect(rt.seen).toHaveLength(0);
  });
  it("an Ollama cloud model is refused as not local; nothing is sent", async () => {
    const cloud = (await state.db!.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ('ollama-cloud-misfiled', 'ollama', 'local', 'gpt-oss:120b-cloud', true, 'T1') returning id`)).rows[0].id;
    await state.db!.query(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [state.project, cloud, U.stephen]);
    const posts: string[] = [];
    const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const p = new URL(String(input)).pathname; if (p === "/api/chat") posts.push(p);
      const body = p === "/api/version" ? { version: "0.12.3" } : p === "/api/tags" ? { models: [{ name: "gpt-oss:120b-cloud", remote_host: "https://ollama.com:443" }] } : {};
      void init; return new Response(JSON.stringify(body), { status: 200 });
    }) as typeof fetch;
    const job = await queueJob(cloud); const c = await claimed();
    const o = await runJob(c, { probe: notExposed, server: server(), runtime: { kind: "ollama", origin: "http://127.0.0.1:11434", model: "gpt-oss:120b-cloud" }, fetchFn });
    expect(o).toMatchObject({ kind: "failed", reason: "route_not_local" }); expect(posts).toEqual([]); expect((await jobRow(job)).status).toBe("failed");
  });
});
