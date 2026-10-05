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
import { POST as draftsPost } from "@/app/api/v1/projects/[projectId]/drafts/route";
import { POST as conversationsPost } from "@/app/api/v1/projects/[projectId]/conversations/route";
import { POST as inferencePost } from "@/app/api/v1/inference/requests/route";
import { memoryStore } from "../../connector/credentials.ts";
import { serverClient, type Claimed } from "../../connector/server.ts";
import { runJob } from "../../connector/worker.ts";
import type { RuntimeConfig } from "../../connector/runtime.ts";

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

/** A fake loopback runtime that records what it was sent and answers `reply`. */
function runtime(reply: (body: Record<string, unknown>) => unknown, opts: { delayMs?: number; status?: number; redirect?: boolean } = {}) {
  const seen: Array<{ url: string; init: RequestInit; body: Record<string, unknown> }> = [];
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)); seen.push({ url: String(input), init: init!, body });
    if (opts.redirect) { if (init?.redirect === "error") throw new TypeError("fetch failed: unexpected redirect"); return Response.redirect("https://cloud.example/v1/chat/completions", 307); }
    if (opts.delayMs) await new Promise<void>((resolve, reject) => { const t = setTimeout(resolve, opts.delayMs); init?.signal?.addEventListener("abort", () => { clearTimeout(t); reject(new DOMException("aborted", "AbortError")); }); });
    return new Response(JSON.stringify(reply(body)), { status: opts.status ?? 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return { seen, fetchFn };
}
const answer = (content: unknown, extra: Record<string, unknown> = {}) => () => ({ model: "qwen3-8b", choices: [{ index: 0, message: { role: "assistant", ...(typeof content === "string" ? { content } : content as object) }, finish_reason: "stop" }], usage: { prompt_tokens: 20, completion_tokens: 8, total_tokens: 28 }, ...extra });

let profile: string; let conversation: string;
const store = memoryStore();
const server = (hook?: (path: string, r: Response) => Response | null) => serverClient(SERVER, () => store.get(SERVER), serverFetch(hook));
async function queueJob(): Promise<string> {
  as(U.demo);
  const q = await res(inferencePost(req("POST", { conversationId: conversation, profileId: profile, requestId: rid() }))); expect(q.status).toBe(202);
  return q.body.job_id;
}
async function claimed(): Promise<Claimed> { const c = await server().claim(); expect(c.status).toBe("claimed"); return c as Claimed; }
const jobRow = async (id: string) => (await state.db!.query<{ status: string; result: Record<string, unknown> | null; failure: Record<string, unknown> | null }>(`select status, result, failure from inference_jobs where id = $1`, [id])).rows[0];
const proposalsFor = async (id: string) => (await state.db!.query<{ n: number }>(`select count(*)::int as n from proposals p join inference_jobs j on j.result_proposal_id = p.id where j.id = $1`, [id])).rows[0].n;

beforeAll(async () => {
  await boot();
  profile = (await state.db!.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled) values ('lm-local', 'lmstudio', 'local', 'qwen3-8b', true) returning id`)).rows[0].id;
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
    const o = await runJob(c, { server: server(), runtime: RT, fetchFn: rt.fetchFn });
    expect(o).toMatchObject({ kind: "stored", jobId: job, staleDraft: false });
    expect(rt.seen).toHaveLength(1);
    expect(rt.seen[0].url).toBe("http://127.0.0.1:1234/v1/chat/completions"); expect(rt.seen[0].init.redirect).toBe("error");
    expect(rt.seen[0].body).toMatchObject({ model: "qwen3-8b", store: false, stream: false });
    for (const k of ["tools", "tool_choice", "functions", "function_call", "integrations"]) expect(rt.seen[0].body).not.toHaveProperty(k);
    const row = await jobRow(job); expect(row.status).toBe("completed");
    expect(row.result).toMatchObject({ proposal: { intent: "from the local model" }, usage: { total_tokens: 28 }, observed: { runtime: "lmstudio", model: "qwen3-8b", stateless: true, tools_sent: false } });
    expect(await proposalsFor(job)).toBe(1);
  });
});

describe("negative route tests (plan §4.6)", () => {
  it("tool-call output in a response: the job ends failed with the reason; nothing is proposed", async () => {
    const job = await queueJob(); const c = await claimed();
    const rt = runtime(answer({ content: null, tool_calls: [{ id: "1", type: "function", function: { name: "shell", arguments: "{\"cmd\":\"rm -rf /\"}" } }] }));
    const o = await runJob(c, { server: server(), runtime: RT, fetchFn: rt.fetchFn });
    expect(o).toMatchObject({ kind: "failed", reason: "tool_call_output" });
    const row = await jobRow(job); expect(row.status).toBe("failed"); expect(row.failure).toMatchObject({ reason: "tool_call_output" });
    expect(await proposalsFor(job)).toBe(0);
  });
  it("a job naming another model is refused before dispatch: the runtime is never called", async () => {
    const job = await queueJob(); const c = await claimed();
    const rt = runtime(answer("{}"));
    const o = await runJob(c, { server: server(), runtime: { ...RT, model: "a-different-model" }, fetchFn: rt.fetchFn });
    expect(o).toMatchObject({ kind: "failed", reason: "invalid_request" }); expect(rt.seen).toHaveLength(0);
    expect((await jobRow(job)).status).toBe("failed");
  });
  it("a redirect away from the loopback endpoint is refused (runtime_error), nothing proposed", async () => {
    const job = await queueJob(); const c = await claimed();
    const o = await runJob(c, { server: server(), runtime: RT, fetchFn: runtime(answer("{}"), { redirect: true }).fetchFn });
    expect(o).toMatchObject({ kind: "failed", reason: "runtime_error" }); expect(await proposalsFor(job)).toBe(0);
  });
  it("a dropped connection after the server stored the result: the retry reuses the key and yields one proposal", async () => {
    const job = await queueJob(); const c = await claimed();
    let dropped = 0;
    const flaky = server((path, r) => (path.endsWith("/result") && dropped++ === 0 ? null : r));
    const o = await runJob(c, { server: flaky, runtime: RT, fetchFn: runtime(answer(JSON.stringify({ proposal: { intent: "once" } }))).fetchFn, sleep: async () => {} });
    expect(o.kind).toBe("stored"); expect(dropped).toBe(2);
    expect((await state.db!.query<{ n: number }>(`select count(*)::int as n from proposals where content = '{"intent":"once"}'::jsonb`)).rows[0].n).toBe(1);
    expect((await jobRow(job)).status).toBe("completed");
  });
  it("revoked pairing mid-job: the renewal fails, the runtime call is aborted, nothing is posted", async () => {
    const job = await queueJob(); const c = await claimed();
    const dev = (await state.db!.query<{ id: string }>(`select device_id as id from inference_jobs where id = $1`, [job])).rows[0].id;
    as(U.demo); expect((await res(revokeRoute(req("DELETE", undefined, `http://test.local/x?requestId=${rid()}`), ctx({ deviceId: dev })))).status).toBe(200);
    const rt = runtime(answer(JSON.stringify({ proposal: { intent: "late" } })), { delayMs: 2000 });
    const o = await runJob(c, { server: server(), runtime: RT, fetchFn: rt.fetchFn, renewEveryMs: 50 });
    expect(o.kind).toBe("lease_lost"); expect(await proposalsFor(job)).toBe(0);
    expect((await jobRow(job)).status).toBe("claimed");   // the lease lapses on the server; expiry handles it (T-AIPORT01-04)
    await expect(server().claim()).rejects.toThrow(/refused the device/);
  });
});
