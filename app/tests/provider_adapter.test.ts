// AC-75 (adapter and sender part; T-KEYS01-04; spec REQ-KEY-11, REQ-AI-02; ADR-010 points 4 to 6; plan §6 row 75): the Anthropic
// adapter against the stub provider on 127.0.0.1 (no real provider is ever called): the request's shape and headers, the injected
// test key only in x-api-key, the answer mapped into the neutral response and stored through the workstation's validation; 401 is
// key_invalid, 403 and the rest are not; a timeout; a provider's error text is never stored, only its code and HTTP status. And the
// registry, the failure reasons and the database's lists are one declaration (DEC-248 clause 1).
import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { boot, serverMock, state } from "./api/_harness";
import { U } from "./db";
import { DISCOVERY_PROMPT } from "../connector/runtime.ts";
import { startStubProvider, STUB_ERROR_MARKER, type StubProvider } from "@/domain/providers/stub";

vi.mock("@/db/server", () => serverMock());
const { transitionClient } = await import("@/db/server");
const { ADAPTER_NAMES, ADAPTERS, CLOUD_FAILURE_REASONS, CLOUD_PROFILE_REFUSALS, sendCloudJob, placeholderResolveKey } = await import("@/domain/providers");

const KEY = "sk-ant-test-" + "x".repeat(40);   // synthetic, low entropy
const withKey = { resolveKey: async () => ({ ok: true as const, key: KEY }) };
let stub: StubProvider; let project: string; let draft: string; let profile: string;
const q = <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => state.db!.query<T>(sql, args);
const rpc = async <T = any>(fn: string, args: unknown[]): Promise<T> =>   // eslint-disable-line @typescript-eslint/no-explicit-any -- rows read back from PGlite
  (await q<{ r: T }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const db = () => transitionClient() as unknown as SupabaseClient;
const queued = async () => {
  const conv = (await rpc("start_conversation", [project, draft, "c", U.demo, randomUUID()])).conversation_id;
  return (await rpc("create_inference_request", [conv, profile, "discovery.propose", "gen-draft-v1", U.demo, randomUUID()])).job_id as string;
};
const job = async (id: string) => (await q<Record<string, any>>(`select * from inference_jobs where id = $1`, [id])).rows[0];   // eslint-disable-line @typescript-eslint/no-explicit-any -- a row read back
const send = async (scenario: StubProvider["scenario"], o: Record<string, unknown> = {}) => {
  stub.scenario = scenario; stub.requests.length = 0; const id = await queued();
  return { id, out: await sendCloudJob(db(), id, { ...withKey, testEndpoint: stub.url, ...o }) };
};
/** Every stored text a send can reach: the job, the request log, the proposals. */
const everything = async () => JSON.stringify((await q(`select (select jsonb_agg(j) from inference_jobs j) a, (select jsonb_agg(l) from request_log l) b,
  (select jsonb_agg(p) from proposals p) c`)).rows);

beforeAll(async () => {
  await boot(); ({ project } = state); stub = await startStubProvider();
  draft = (await rpc("create_draft", [project, "D", U.demo, randomUUID()])).draft_id;
  await rpc("save_draft", [project, draft, 0, JSON.stringify({ title: "Draft", intent: "v1", answered_questions: [] }), U.demo, randomUUID()]);
  profile = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier, adapter, endpoint, paid, est_cost_usd)
    values ('cloud-anthropic', 'cloud:anthropic', 'cloud', 'claude-model-for-tests', true, 'T2', 'anthropic', 'https://api.anthropic.com/v1/messages', true, 0.05) returning id`)).rows[0].id;
  await q(`update org_policy set cap_usd = 1000 where id = 1`);   // room under the shared cap for the organization-key jobs below (DEC-318: a cloud profile is paid)
  await q(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [project, profile, U.stephen]);
  // the organization's key for the cloud profile, so its requests queue (REQ-KEY-01; 0117); the sends below inject their own key
  await q(`insert into provider_keys (id, profile_id, owner_kind, provider, state, ciphertext, nonce, kek_version, saved_by) values (gen_random_uuid(), $1, 'organization', 'anthropic', 'saved', repeat('A', 40), repeat('B', 16), 1, $2)`, [profile, U.stephen]);
});
afterAll(async () => { await stub?.close(); });

describe("the Anthropic adapter against the stub provider", () => {
  it("sends the Messages API request: POST, the key only in x-api-key, anthropic-version, the profile's model, the instruction and the draft, no tools", async () => {
    stub.text = JSON.stringify({ proposal: { title: "Draft", intent: "AI intent", answered_questions: [], open_questions: ["Who signs off?"] } });
    const { id, out } = await send("success");
    expect(out).toMatchObject({ status: "stored", job_id: id, stale_draft: false });
    expect(stub.requests).toHaveLength(1);
    const r = stub.requests[0]; const body = JSON.parse(r.body);
    expect(r.method).toBe("POST"); expect(r.path).toBe("/v1/messages");
    expect(r.headers["x-api-key"]).toBe(KEY); expect(r.headers["anthropic-version"]).toBe("2023-06-01"); expect(r.headers["content-type"]).toBe("application/json");
    expect(r.headers.authorization).toBeUndefined();
    expect(Object.keys(body).sort()).toEqual(["max_tokens", "messages", "model", "system", "temperature"]);
    expect(body).toMatchObject({ model: "claude-model-for-tests", system: DISCOVERY_PROMPT, max_tokens: 4096, temperature: 0 });
    expect(body.messages).toEqual([{ role: "user", content: JSON.stringify({ draft: { title: "Draft", intent: "v1", answered_questions: [] }, selected_context: [] }) }]);
    expect(r.body).not.toContain(KEY);
  });

  it("maps the answer into the neutral response: the proposal stored, usage as prompt and completion tokens, what was observed", async () => {
    stub.text = JSON.stringify({ proposal: { title: "Draft", intent: "mapped", answered_questions: [] } });
    const { id, out } = await send("success");
    const j = await job(id);
    expect(j.status).toBe("completed");
    expect(j.result).toMatchObject({ proposal: { title: "Draft", intent: "mapped", answered_questions: [] }, usage: { prompt_tokens: 120, completion_tokens: 45 }, warnings: [],
      observed: { runtime: "cloud:anthropic", endpoint: stub.url, model: "claude-model-for-tests", finish_reason: "end_turn", stateless: true, tools_sent: false } });
    expect(j.result.usage.cost_usd).toBeUndefined();
    expect((await q(`select content from proposals where id = $1`, [(out as { proposal_id: string }).proposal_id])).rows[0]).toEqual({ content: { title: "Draft", intent: "mapped", answered_questions: [] } });
  });

  it("an answer without the draft's shape, or with a tool call, ends the job failed and stores no proposal", async () => {
    stub.text = JSON.stringify({ proposal: { intent: 7 } });
    const a = await send("success");
    expect(a.out).toEqual({ status: "failed", job_id: a.id, reason: "invalid_output", http_status: null });
    expect((await job(a.id)).failure).toMatchObject({ reason: "invalid_output", detail: expect.stringMatching(/^proposal does not match the draft's fields: missing title; missing answered_questions; intent is a number, expected a string$/) });
    const t = await send("tool_use");
    expect(t.out).toMatchObject({ status: "failed", reason: "tool_call_output" });
    for (const id of [a.id, t.id]) expect((await job(id)).result_proposal_id).toBeNull();
  });

  it("HTTP 401 (authentication_error) is key_invalid; the provider's text is never stored", async () => {
    const { id, out } = await send("unauthorized");
    expect(out).toEqual({ status: "failed", job_id: id, reason: "key_invalid", http_status: 401 });
    expect((await job(id)).failure).toEqual({ reason: "key_invalid", http_status: 401, detail: "HTTP 401" });
    expect(stub.requests).toHaveLength(1);   // no retry, no other source (REQ-KEY-06)
    // the chosen row is marked invalid with its history entry (0117); later requests on it are refused key_invalid until replaced
    expect((await q<{ state: string }>(`select state from provider_keys where profile_id = $1`, [profile])).rows).toEqual([{ state: "invalid" }]);
    expect((await q(`select 1 from provider_key_events where profile_id = $1 and event = 'marked_invalid' and actor_id is null`, [profile])).rows).toHaveLength(1);
    await q(`update provider_keys set state = 'saved' where profile_id = $1`, [profile]);   // as replaced, for the next cases
  });

  it("HTTP 403 is not a key failure: provider_forbidden with its status; 500 is provider_unavailable", async () => {
    const f = await send("forbidden");
    expect(f.out).toEqual({ status: "failed", job_id: f.id, reason: "provider_forbidden", http_status: 403 });
    const s = await send("server_error");
    expect(s.out).toEqual({ status: "failed", job_id: s.id, reason: "provider_unavailable", http_status: 500 });
    expect((await job(s.id)).failure).toEqual({ reason: "provider_unavailable", http_status: 500, detail: "HTTP 500" });
  });

  it("no answer within the send timeout is provider_timeout", async () => {
    const { id, out } = await send("slow", { timeoutMs: 200 });
    expect(out).toEqual({ status: "failed", job_id: id, reason: "provider_timeout", http_status: null });
  });

  it("no record holds the provider's error text or the key, in any form", async () => {
    const all = await everything();
    expect(all).not.toContain(STUB_ERROR_MARKER);
    for (const form of [KEY, Buffer.from(KEY).toString("base64"), Buffer.from(KEY).toString("hex"), encodeURIComponent(KEY)]) expect(all).not.toContain(form);
  });

  it("without a key nothing is sent: the placeholder resolver, a resolver that throws, an unknown code all end refused key_unavailable", async () => {
    for (const resolveKey of [placeholderResolveKey, async () => { throw new Error(KEY); }, async () => ({ ok: false as const, code: "something_else" })]) {
      const { id, out } = await send("success", { resolveKey });
      expect(out).toEqual({ status: "refused", job_id: id, reason: "key_unavailable" });   // refused, not failed (0117, REQ-KEY-07)
    }
    expect(stub.requests).toHaveLength(0);
    expect(await everything()).not.toContain(KEY);
  });

  it("a test endpoint is honoured only in the test environment and only on loopback; the job is not even claimed otherwise", async () => {
    const id = await queued();
    await expect(sendCloudJob(db(), id, { ...withKey, testEndpoint: stub.url, env: { NODE_ENV: "production" } })).rejects.toThrow(/only in the test environment/);
    await expect(sendCloudJob(db(), id, { ...withKey, testEndpoint: "http://example.test:80/v1/messages" })).rejects.toThrow(/loopback stub/);
    expect((await job(id)).status).toBe("queued");
    await rpc("cancel_inference_job", [id, U.demo, randomUUID()]);
  });

  it("without a test endpoint the profile's endpoint is the destination, checked again: a row off its host ends invalid_request, nothing sent", async () => {
    const fetchFn = vi.fn(async () => new Response("{}", { status: 200 }));
    await q(`alter table profiles drop constraint profiles_endpoint_check`);   // a row no writer could store, to prove the sender's own check
    try {
      await q(`update profiles set endpoint = 'https://evil.example/v1/messages' where id = $1`, [profile]);
      const id = await queued();
      expect(await sendCloudJob(db(), id, { ...withKey, fetchFn })).toEqual({ status: "failed", job_id: id, reason: "invalid_request", http_status: null });
      expect(fetchFn).not.toHaveBeenCalled();
      await q(`update profiles set endpoint = 'https://api.anthropic.com/v1/messages' where id = $1`, [profile]);
      const id2 = await queued(); await sendCloudJob(db(), id2, { ...withKey, fetchFn });
      expect(fetchFn).toHaveBeenCalledTimes(1);
      const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
      expect(url).toBe("https://api.anthropic.com/v1/messages"); expect(init).toMatchObject({ method: "POST", redirect: "error" });
    } finally {
      await q(`alter table profiles add constraint profiles_endpoint_check check (endpoint is null or (length(endpoint) <= 500 and substring(endpoint from '^https://([^/?#]*)') = cloud_adapter_host(adapter)))`);
    }
  });
});

describe("one declaration: the registry and the failure reasons equal the database's (DEC-248 clause 1)", () => {
  const snapshot = async (fn: string) => (await q<{ src: string }>(`select string_agg(prosrc, ' ') src from pg_proc where proname = $1`, [fn])).rows[0].src;
  const quoted = (s: string) => [...s.matchAll(/'([^']*)'/g)].map((m) => m[1]);
  it("profiles_adapter_check names exactly the registry's adapters, and cloud_adapter_host each one's host", async () => {
    const check = (await q<{ def: string }>(`select pg_get_constraintdef(oid) def from pg_constraint where conname = 'profiles_adapter_check'`)).rows[0].def;
    expect(quoted(check).sort()).toEqual([...ADAPTER_NAMES].sort());
    for (const name of ADAPTER_NAMES) expect(await rpc("cloud_adapter_host", [name]), name).toBe(ADAPTERS[name].host);
    expect(await rpc("cloud_adapter_host", ["unknown"])).toBeNull();
  });
  it("cloud_fail's reasons are CLOUD_FAILURE_REASONS, and add_catalog_profile raises each CLOUD_PROFILE_REFUSALS code", async () => {
    const list = /p_reason not in \(([^)]+)\)/.exec(await snapshot("cloud_fail"))![1];
    expect(quoted(list).sort()).toEqual([...CLOUD_FAILURE_REASONS].sort());
    const add = await snapshot("add_catalog_profile");
    for (const code of CLOUD_PROFILE_REFUSALS) expect(add, code).toContain(`ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: ${code}:`);
  });
});
