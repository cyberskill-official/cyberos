// T-AIPORT01-02 deciding evidence, end to end (architecture §7; AC-27 route tests; plan §4.6 negative tests): the real
// connector worker talks to the real route handlers (PGlite) and to a fake loopback runtime. Pairing keeps the token in the
// protected store only; a job runs claim → stateless tool-free runtime call → editable proposal; a tool-call answer ends the job
// failed with nothing proposed; a dropped connection after the server stored the result is retried with the same key and
// yields one proposal; a revoked device loses its lease mid-job and posts nothing; a redirect off the loopback is refused.
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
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
import { POST as cancelRoute } from "@/app/api/v1/inference/jobs/[jobId]/cancel/route";
import { GET as jobViewRoute } from "@/app/api/v1/inference/jobs/[jobId]/route";
import { POST as draftsPost } from "@/app/api/v1/projects/[projectId]/drafts/route";
import { POST as conversationsPost } from "@/app/api/v1/projects/[projectId]/conversations/route";
import { POST as inferencePost } from "@/app/api/v1/inference/requests/route";
import { memoryStore } from "../../connector/credentials.ts";
import { serverClient, type Claimed } from "../../connector/server.ts";
import { runJob } from "../../connector/worker.ts";
import type { RuntimeConfig } from "../../connector/runtime.ts";
import { lmstudio } from "../../connector/adapters.ts";
import { configDigest } from "../../connector/assurance.ts";

/** resultRefusal as connector/worker.ts had it before migration 0156 (no codes, no refusalWords): the copy on a workstation that
 *  was not updated. The connector routes must keep the words this copy reads (review of 29e77c747, M2). */
function preCodeResultRefusal(message: string): "invalid_output" | "tool_call_output" | "assurance_unmet" | null {
  if (message.startsWith("tool-call outputs are rejected")) return "tool_call_output";
  if (/^(invalid_output: |unknown result field |proposal must be an object$|result must be an object$)/.test(message)) return "invalid_output";
  if (/^(result carries no observed assurance$|unknown or reserved assurance tier$|assurance |attestation lapsed )/.test(message)) return "assurance_unmet";
  return null;
}
const SERVER = "https://sdd.test";
const RT: RuntimeConfig = { kind: "lmstudio", origin: "http://127.0.0.1:1234", model: "qwen3-8b" };
const rid = () => randomUUID();
// Against hosted Postgres each route call is a few network round trips, run one at a time (the harness's serial queue): a
// renewal every 50 ms would queue faster than it drains and hold up the calls after the job. Renew each second there, and keep
// the runtime call long enough for at least two renewals.
const REMOTE = !!process.env.STAGING_DATABASE_URL;
const RENEW_MS = REMOTE ? 1000 : 50;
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

/** A fake loopback LM Studio: token-enforced model list (/api/v0/models) and chat; records the chat calls it was sent, and whether
 *  the worker aborted a delayed chat call (`aborted`). */
const QWEN = { id: "qwen3-8b", object: "model", type: "llm", quantization: "Q4_K_M", state: "loaded", max_context_length: 32768 };
const LM_TOKEN = "lm-test-token-123";
function runtime(reply: (body: Record<string, unknown>) => unknown, opts: { delayMs?: number; status?: number; redirect?: boolean; models?: unknown[]; authOff?: boolean } = {}) {
  const seen: Array<{ url: string; init: RequestInit; body: Record<string, unknown> }> = [];
  const rt = { seen, fetchFn: undefined as unknown as typeof fetch, aborted: false };
  rt.fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.pathname === "/api/v1/models") return new Response("{}", { status: 404 });   // older LM Studio: size and instance settings unknown
    if (url.pathname === "/api/v0/models") {
      const auth = new Headers(init?.headers).get("authorization");
      if (!opts.authOff && auth !== `Bearer ${LM_TOKEN}`) return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 });
      return new Response(JSON.stringify({ object: "list", data: opts.models ?? [QWEN] }), { status: 200 });
    }
    const body = JSON.parse(String(init?.body)); seen.push({ url: String(input), init: init!, body });
    if (opts.redirect) { if (init?.redirect === "error") throw new TypeError("fetch failed: unexpected redirect"); return Response.redirect("https://cloud.example/v1/chat/completions", 307); }
    if (opts.delayMs) await new Promise<void>((resolve, reject) => { const t = setTimeout(resolve, opts.delayMs); init?.signal?.addEventListener("abort", () => { rt.aborted = true; clearTimeout(t); reject(new DOMException("aborted", "AbortError")); }); });
    return new Response(JSON.stringify(reply(body)), { status: opts.status ?? 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return rt;
}
const notExposed = async () => ({ exposed: false, addresses: [] });
const answer = (content: unknown, extra: Record<string, unknown> = {}) => () => ({ model: "qwen3-8b", choices: [{ index: 0, message: { role: "assistant", ...(typeof content === "string" ? { content } : content as object) }, finish_reason: "stop" }], usage: { prompt_tokens: 20, completion_tokens: 8, total_tokens: 28 }, ...extra });

let profile: string; let conversation: string;
const store = memoryStore();
const server = (hook?: (path: string, r: Response) => Response | null) => serverClient(SERVER, () => store.get(SERVER), serverFetch(hook));
async function queueJob(profileId = profile, conversationId = conversation): Promise<string> {
  as(U.demo);
  const q = await res(inferencePost(req("POST", { conversationId, profileId, requestId: rid() }))); expect(q.status).toBe(202);
  return q.body.job_id;
}
async function claimed(): Promise<Claimed> { const c = await server().claim(); expect(c.status).toBe("claimed"); return c as Claimed; }
const jobRow = async (id: string) => (await state.db!.query<{ status: string; result: Record<string, unknown> | null; failure: Record<string, unknown> | null }>(`select status, result, failure from inference_jobs where id = $1`, [id])).rows[0];
const proposalsFor = async (id: string) => (await state.db!.query<{ n: number }>(`select count(*)::int as n from proposals p join inference_jobs j on j.result_proposal_id = p.id where j.id = $1`, [id])).rows[0].n;

beforeAll(async () => {
  await boot();
  profile = (await state.db!.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ('lm-local', 'lmstudio', 'local', 'qwen3-8b', true, 'T1') returning id`)).rows[0].id;
  await state.db!.query(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [state.project, profile, U.stephen]);
  conversation = await newConversation("D");
});
// A test that fails before ending its job leaves it queued or claimed on the shared conversation, and every later request there
// is answered 409 (one open job per conversation, 0030): end any such job after each test, as its requester, who may cancel it.
afterEach(async () => {
  if (!conversation) return;
  const open = (await state.db!.query<{ id: string; created_by: string }>(`select id, created_by from inference_jobs where conversation_id = $1 and status in ('queued', 'claimed')`, [conversation])).rows;
  for (const j of open) { as(j.created_by); expect((await res(cancelRoute(req("POST", { requestId: rid() }), ctx({ jobId: j.id })))).status).toBe(200); }
});
async function newConversation(title: string): Promise<string> {
  as(U.demo);
  const d = (await res(draftsPost(req("POST", { title, requestId: rid() }), ctx({ projectId: state.project })))).body.draft_id;
  return (await res(conversationsPost(req("POST", { draftId: d, intent: "i", requestId: rid() }), ctx({ projectId: state.project })))).body.conversation_id;
}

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
  it("a redirect away from the loopback endpoint is refused (endpoint_refused), nothing proposed", async () => {
    const job = await queueJob(); const c = await claimed();
    const o = await runJob(c, { runtimeToken: LM_TOKEN, probe: notExposed, server: server(), runtime: RT, fetchFn: runtime(answer("{}"), { redirect: true }).fetchFn });
    expect(o).toMatchObject({ kind: "failed", reason: "endpoint_refused" }); expect(await proposalsFor(job)).toBe(0);
  });
  it("the server refuses the posted result (422): the job ends failed invalid_output with the server's message; nothing proposed, no rethrow", async () => {
    // agent review on PR #262, finding 1: a 422 on result was rethrown, and `connector run` (pollLoop) exited
    const job = await queueJob(); const c = await claimed();
    try {
      const message = "invalid_output: proposal does not match the draft's fields: estimate is a null, expected a number";
      const base = serverFetch();
      const refusing = serverClient(SERVER, () => store.get(SERVER), (async (input: RequestInfo | URL, init?: RequestInit) =>
        new URL(String(input)).pathname.endsWith("/result") ? new Response(JSON.stringify({ error: "UNPROCESSABLE", message }), { status: 422 }) : base(input, init)) as typeof fetch);
      const o = await runJob(c, { runtimeToken: LM_TOKEN, probe: notExposed, server: refusing, runtime: RT, fetchFn: runtime(answer(JSON.stringify({ proposal: { intent: "refused" } }))).fetchFn, sleep: async () => {} });
      expect(o).toMatchObject({ kind: "failed", reason: "invalid_output", detail: message });
      const row = await jobRow(job); expect(row.status).toBe("failed"); expect(row.failure).toEqual({ reason: "invalid_output", detail: message });
      expect(await proposalsFor(job)).toBe(0);
    } finally {
      if ((await jobRow(job)).status === "claimed") await server().fail(c.job_id, c.claim_id, "runtime_error", "test cleanup: end the held job", rid());   // see finding 8 below
    }
  });
  it("any other 422 on the result (a failed fetch to the database, a timeout) is rethrown as before: the job is not failed and its lease lapses", async () => {
    // second agent review on PR #262, finding 1: the API maps every RPC error it does not name to 422 (fromPostgres)
    const job = await queueJob(); const c = await claimed();
    const base = serverFetch(); let failCalls = 0;
    const transient = serverClient(SERVER, () => store.get(SERVER), (async (input: RequestInfo | URL, init?: RequestInit) => {
      const p = new URL(String(input)).pathname; if (p.endsWith("/fail")) failCalls++;
      return p.endsWith("/result") ? new Response(JSON.stringify({ error: "UNPROCESSABLE", message: "TypeError: fetch failed" }), { status: 422 }) : base(input, init);
    }) as typeof fetch);
    await expect(runJob(c, { runtimeToken: LM_TOKEN, probe: notExposed, server: transient, runtime: RT, fetchFn: runtime(answer(JSON.stringify({ proposal: { intent: "valid" } }))).fetchFn, sleep: async () => {} }))
      .rejects.toThrow(/answered 422 UNPROCESSABLE TypeError: fetch failed/);
    expect(failCalls).toBe(0);
    const row = await jobRow(job); expect(row.status).not.toBe("failed"); expect(row.failure).toBeNull(); expect(await proposalsFor(job)).toBe(0);
    await server().fail(c.job_id, c.claim_id, "runtime_error", "test cleanup: end the held job", rid());   // the next tests claim afresh
  });
  it.each([
    ["an extra result field", (b: Record<string, unknown>) => ({ ...b, extra: 1 }), "invalid_output", /^unknown result field extra$/],
    ["a nested {type: \"tool_use\"}", (b: Record<string, unknown>) => ({ ...b, warnings: [{ type: "tool_use" }] }), "tool_call_output", /^tool-call outputs are rejected/],
    ["a proposal that is not an object", (b: Record<string, unknown>) => ({ ...b, proposal: "x" }), "invalid_output", /^proposal must be an object$/],
    ["a proposal off the draft's shape (DEC-093)", (b: Record<string, unknown>) => ({ ...b, proposal: { intent: 5 } }), "invalid_output", /^invalid_output: proposal does not match the draft's fields: /],
    // REC-AUDIT-005 db-discovery-ai-2#6: check_result_assurance's refusal, so a rewording of it fails here
    ["an observed assurance below the job's tier", (b: Record<string, unknown>) => ({ ...b, observed: { ...(b.observed as object), assurance: { ...((b.observed as { assurance: object }).assurance), tier: "T0" } } }),
      "assurance_unmet", /^assurance T0 below the required T1$/],
  ] as const)("connector_result's own refusal of %s, through the real route, ends the job failed with its reason; nothing proposed", async (_what, mutate, reason, message) => {
    // third agent review on PR #262, point 1 (result-refusal-route-test), and the review on PR #265, finding 5: resultRefusal must
    // match what connector_result really raises, so a migration that rewords a refusal fails here instead of rethrowing at run time
    // and ending `connector run`
    const job = await queueJob(); const c = await claimed();
    let answered: { message: string; reason?: string } | undefined;
    try {
      const base = serverFetch();
      const rewriting = serverClient(SERVER, () => store.get(SERVER), (async (input: RequestInfo | URL, init?: RequestInit) => {
        if (!new URL(String(input)).pathname.endsWith("/result")) return base(input, init);
        const r = await base(input, { ...init, body: JSON.stringify(mutate(JSON.parse(String(init?.body)))) });
        answered = await r.clone().json() as { message: string; reason?: string };
        return r;
      }) as typeof fetch);
      const o = await runJob(c, { runtimeToken: LM_TOKEN, probe: notExposed, server: rewriting, runtime: RT, fetchFn: runtime(answer(JSON.stringify({ proposal: { intent: "valid" } }))).fetchFn, sleep: async () => {} });
      expect(o).toMatchObject({ kind: "failed", reason }); expect((o as { detail: string }).detail).toMatch(message);
      const row = await jobRow(job); expect(row.status).toBe("failed"); expect(row.failure).toMatchObject({ reason }); expect(String(row.failure!.detail)).toMatch(message);
      expect(await proposalsFor(job)).toBe(0);
      // review of 29e77c747, M2: a workstation installed before 0156 reads the route's `message` with its own resultRefusal, which
      // knows no codes. The message is in the former words, so that copy finds the same reason. The code is in `reason`.
      expect(answered!.message).toMatch(message);
      expect(preCodeResultRefusal(answered!.message)).toBe(reason);
      expect(answered!.reason).toMatch(/^(sdd|core|inference):[a-z_]+$/);
    } finally {
      // on a mismatch the refusal is rethrown and the job stays claimed; end it so the later tests claim afresh (review on PR #265, finding 8)
      if ((await jobRow(job)).status === "claimed") await server().fail(c.job_id, c.claim_id, "runtime_error", "test cleanup: end the held job", rid());
    }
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
  // REC-AUDIT-005 connector-1#1: one renewal answered 503 counted as the lease lost, so the runtime call was aborted and the
  // job waited for its lease to lapse; a renewal is retried on a transport error or 5xx like result and fail
  it("one renewal answered 503 mid-job is retried: the lease is kept and the result is stored", async () => {
    const job = await queueJob(); const c = await claimed();
    let renews = 0;
    const blip = server((path, r) => (path.endsWith("/renew") && renews++ === 0 ? new Response(JSON.stringify({ error: "UNAVAILABLE", message: "try again" }), { status: 503 }) : r));
    const rt = runtime(answer(JSON.stringify({ proposal: { intent: "kept" } })), { delayMs: REMOTE ? 2500 : 300 });
    const o = await runJob(c, { runtimeToken: LM_TOKEN, probe: notExposed, server: blip, runtime: RT, fetchFn: rt.fetchFn, renewEveryMs: RENEW_MS, sleep: async () => {} });
    expect(o.kind).toBe("stored"); expect(renews).toBeGreaterThan(1);
    expect((await jobRow(job)).status).toBe("completed");
  });
  // aiport01-pin-reconnect: a renewal slower than the renewal interval is not joined by a second one; one is in flight at a time
  it("a slow renewal: the next ticks send nothing until it settles, and the result is stored", async () => {
    const job = await queueJob(); const c = await claimed();
    const base = serverFetch(); let inFlight = 0, most = 0, renews = 0;
    const slow = serverClient(SERVER, () => store.get(SERVER), (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (!new URL(String(input)).pathname.endsWith("/renew")) return base(input, init);
      renews++; inFlight++; most = Math.max(most, inFlight);
      try { await new Promise((r) => setTimeout(r, RENEW_MS * 4)); return await base(input, init); } finally { inFlight--; }
    }) as typeof fetch);
    const rt = runtime(answer(JSON.stringify({ proposal: { intent: "kept" } })), { delayMs: REMOTE ? 6000 : 600 });
    const o = await runJob(c, { runtimeToken: LM_TOKEN, probe: notExposed, server: slow, runtime: RT, fetchFn: rt.fetchFn, renewEveryMs: RENEW_MS, sleep: async () => {} });
    expect(o.kind).toBe("stored"); expect(renews).toBeGreaterThan(0); expect(most).toBe(1);
    expect((await jobRow(job)).status).toBe("completed");
  });
  // REC-AUDIT-005 db-discovery-ai-3#4: a 403 about one held job (connector_held_job refuses a membership that ended with
  // ERR_FORBIDDEN) ended `connector run` as "device refused"; it ends that job, and the device goes on claiming
  // REC-AUDIT-006 L-2: that job's outcome is device_refused, not lease_lost, so an operator can tell the two apart
  it("a 403 on the result of one job (membership ended) ends that job as device refused; the next claim is answered, the device is not dropped", async () => {
    // its own conversation, and its held job ended in finally: a failure here leaves no open job for the later tests
    const job = await queueJob(profile, await newConversation("403 on the result")); let c: Claimed | undefined;
    try {
      c = await claimed();
      const base = serverFetch(); let failCalls = 0;
      const forbidding = serverClient(SERVER, () => store.get(SERVER), (async (input: RequestInfo | URL, init?: RequestInit) => {
        const p = new URL(String(input)).pathname; if (p.endsWith("/fail")) failCalls++;
        return p.endsWith("/result") ? new Response(JSON.stringify({ error: "FORBIDDEN", message: "FORBIDDEN" }), { status: 403 }) : base(input, init);
      }) as typeof fetch);
      const o = await runJob(c, { runtimeToken: LM_TOKEN, probe: notExposed, server: forbidding, runtime: RT, fetchFn: runtime(answer(JSON.stringify({ proposal: { intent: "valid" } }))).fetchFn, sleep: async () => {} });
      expect(o).toMatchObject({ kind: "device_refused", jobId: job }); expect((o as { detail: string }).detail).toMatch(/refused the device \(403/);
      expect(failCalls).toBe(0); expect(await proposalsFor(job)).toBe(0);
      const next = await server().claim();   // answered (this device still holds the job until its lease lapses), not refused
      expect(next.status).toBe("busy");
    } finally {
      const status = (await jobRow(job)).status;
      if (status === "claimed" && c) await server().fail(c.job_id, c.claim_id, "runtime_error", "test cleanup: end the held job", rid());
      else if (status === "queued" || status === "claimed") { as(U.demo); await res(cancelRoute(req("POST", { requestId: rid() }), ctx({ jobId: job }))); }   // the claim itself failed
    }
  });
  it("revoked pairing mid-job: the renewal fails, the runtime call is aborted, nothing is posted", async () => {
    const job = await queueJob(); const c = await claimed();
    const dev = (await state.db!.query<{ id: string }>(`select device_id as id from inference_jobs where id = $1`, [job])).rows[0].id;
    as(U.demo); expect((await res(revokeRoute(req("DELETE", undefined, `http://test.local/api/v1/devices/${dev}?requestId=${rid()}`), ctx({ deviceId: dev })))).status).toBe(200);
    const rt = runtime(answer(JSON.stringify({ proposal: { intent: "late" } })), { delayMs: REMOTE ? 5000 : 2000 });
    const o = await runJob(c, { runtimeToken: LM_TOKEN, probe: notExposed, server: server(), runtime: RT, fetchFn: rt.fetchFn, renewEveryMs: RENEW_MS });
    expect(o.kind).toBe("device_refused"); expect((o as { detail: string }).detail).toMatch(/refused the device/); expect(rt.aborted).toBe(true); expect(await proposalsFor(job)).toBe(0);
    expect((await jobRow(job)).status).toBe("claimed");   // the lease lapses on the server (0030 records it as an availability event)
    await expect(server().claim()).rejects.toThrow(/refused the device/);
    as(U.demo); expect((await res(cancelRoute(req("POST", { requestId: rid() }), ctx({ jobId: job })))).body).toMatchObject({ status: "cancelled", was: "claimed" });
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
    as(U.demo); expect((await res(revokeAttestationRoute(req("DELETE", undefined, `http://test.local/api/v1/attestations/${att}?requestId=${rid()}`), ctx({ attestationId: att })))).status).toBe(200);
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

describe("sleep, disconnect and unload end to end (T-AIPORT01-04; REQ-AI-10; AC-27 'sleep/disconnect leaves manual work usable')", () => {
  const go = (c: Claimed, fetchFn: typeof fetch, extra: Partial<Parameters<typeof runJob>[1]> = {}) =>
    runJob(c, { runtimeToken: LM_TOKEN, probe: notExposed, server: server(), runtime: RT, fetchFn, sleep: async () => {}, ...extra });
  const viewOf = async (job: string, who = U.demo) => { as(who); return res(jobViewRoute(req("GET"), ctx({ jobId: job }))); };
  it("the device sleeps mid-job: its lease lapses, it claims again on waking, the result from before sleeping is refused, the new attempt is stored once", async () => {
    const job = await queueJob(); const c1 = await claimed();
    await state.db!.query(`update inference_jobs set lease_until = now() - interval '1 second' where id = $1`, [job]);
    const v = await viewOf(job); expect(v.body).toMatchObject({ status: "queued", availability: [{ event: "lease_lapsed" }] });
    const c2 = await claimed(); expect(c2).toMatchObject({ job_id: job, attempt: 2 });
    const before = await go(c1, ok2("computed before sleeping").fetchFn, { renewEveryMs: 60_000 });
    expect(before.kind).toBe("lease_lost"); expect((before as { detail: string }).detail).toMatch(/earlier claim/);
    const after = await go(c2, ok2("after waking").fetchFn);
    expect(after.kind).toBe("stored"); expect(await proposalsFor(job)).toBe(1);
    expect((await viewOf(job)).body).toMatchObject({ state: "completed", attempts: 2 });
  });
  it("LM Studio is not running: the job ends failed (runtime_unavailable) and the view says so; the draft still saves by hand", async () => {
    const job = await queueJob(); const c = await claimed();
    const down = (async () => { throw Object.assign(new TypeError("fetch failed"), { cause: new Error("connect ECONNREFUSED 127.0.0.1:1234") }); }) as unknown as typeof fetch;
    expect(await go(c, down)).toMatchObject({ kind: "failed", reason: "runtime_unavailable" });
    expect((await viewOf(job)).body).toMatchObject({ state: "failed", reason: "runtime_unavailable", manual_work_available: true });
    const d = (await res(draftsPost(req("POST", { title: "manual while AI is down", requestId: rid() }), ctx({ projectId: state.project })))); expect(d.status).toBe(201);
  });
  it("the model is unloaded mid-call (503): runtime_unavailable, nothing proposed", async () => {
    const job = await queueJob(); const c = await claimed();
    const rt = runtime(answer("{}"), { status: 503 });
    expect(await go(c, rt.fetchFn)).toMatchObject({ kind: "failed", reason: "runtime_unavailable" }); expect(await proposalsFor(job)).toBe(0);
  });
  it("the requester cancels while the workstation is generating: the lease is lost, the call aborted, nothing posted", async () => {
    const job = await queueJob(); const c = await claimed();
    const rt = runtime(answer(JSON.stringify({ proposal: { intent: "too late" } })), { delayMs: REMOTE ? 5000 : 2000 });
    const run = go(c, rt.fetchFn, { renewEveryMs: RENEW_MS });
    as(U.demo); expect((await res(cancelRoute(req("POST", { requestId: rid() }), ctx({ jobId: job })))).status).toBe(200);
    expect((await run).kind).toBe("lease_lost"); expect(rt.aborted).toBe(true); expect(await proposalsFor(job)).toBe(0);
    expect((await viewOf(job)).body).toMatchObject({ state: "cancelled" });
  });
  it("no workstation connected: the view states unavailable with its reason; a non-member gets 404; a second request on the conversation is 409", async () => {
    const job = await queueJob();
    await state.db!.query(`update devices set last_seen_at = now() - interval '5 minutes'`);
    const v = await viewOf(job); expect(v.status).toBe(200);
    expect(v.body).toMatchObject({ state: "unavailable", workstation: { connected: false } }); expect(v.body.reason).toMatch(/never sent elsewhere/);
    expect((await viewOf(job, U.pending)).status).toBe(404);
    as(U.demo); expect((await res(inferencePost(req("POST", { conversationId: conversation, profileId: profile, requestId: rid() })))).status).toBe(409);
    expect((await res(cancelRoute(req("POST", { requestId: rid() }), ctx({ jobId: job })))).status).toBe(200);
  });
});
const ok2 = (intent: string) => runtime(answer(JSON.stringify({ proposal: { intent } })));

describe("a pause while the workstation works (REQ-AI-13, AC-57; T-STATE01-03)", () => {
  it("the result is answered refused through the real route: the worker takes it as final (one post, no retry, no failure report), nothing is proposed, the job ends refused", async () => {
    const job = await queueJob(); const c = await claimed();
    const posts: string[] = []; const base = serverFetch((p, r) => { posts.push(p.split("/").pop()!); return r; });
    const counting = serverClient(SERVER, () => store.get(SERVER), base);
    // the approver pauses AI while the model generates
    const pausing = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (new URL(String(input)).pathname === "/v1/chat/completions")
        await state.db!.query(`select set_ai_pause($1, true, 'budget review', $2, $3)`, [state.project, U.stephen, rid()]);
      return runtime(answer(JSON.stringify({ proposal: { intent: "made before the pause" } }))).fetchFn(input, init);
    }) as typeof fetch;
    const logs: string[] = [];
    try {
      const o = await runJob(c, { runtimeToken: LM_TOKEN, probe: notExposed, server: counting, runtime: RT, fetchFn: pausing, sleep: async () => {}, log: (m) => logs.push(m) });
      expect(o).toEqual({ kind: "refused", jobId: job, reason: "sdd:ai_paused" });
      expect(posts.filter((p) => p === "result")).toHaveLength(1); expect(posts).not.toContain("fail");
      expect(logs.join("\n")).toMatch(/result refused by the server: sdd:ai_paused/);
      expect(await jobRow(job)).toMatchObject({ status: "refused", result: null }); expect(await proposalsFor(job)).toBe(0);
    } finally {
      await state.db!.query(`select set_ai_pause($1, false, null, $2, $3)`, [state.project, U.stephen, rid()]);
    }
  });
});
