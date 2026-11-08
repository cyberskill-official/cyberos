// T-AIPORT01-03 deciding evidence, workstation side (app/connector/adapters.ts, assurance.ts; plan §4.5, §4.6; spec REQ-AI-03,
// REQ-AI-05, REQ-AI-09, REQ-AI-11; AC-27): LM Studio and Ollama capability detection and local-route classification against
// runtime responses shaped like the runtimes' documented APIs, stateless tool-free bodies, response reading, and tier labelling
// including the actual listener-exposure probe. Fixtures, not live runtimes: the live check is part of evaluation (ADR-005).
import { describe, it, expect, afterAll } from "vitest";
import { createServer, type Server } from "node:net";
import { networkInterfaces } from "node:os";
import { lmstudio, ollama, isCloudModelName, type Detection } from "../connector/adapters.ts";
import { assess, canonical, configDigest, probeExposure } from "../connector/assurance.ts";
import { JobRefused, proposalSchema, validateRequest, type RuntimeConfig } from "../connector/runtime.ts";

type Route = (url: URL, init: RequestInit) => { status?: number; body: unknown };
function fakeRuntime(routes: Record<string, Route>) {
  const calls: string[] = [];
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input)); calls.push(`${init?.method ?? "GET"} ${url.pathname}`);
    const r = routes[url.pathname]; if (!r) return new Response("{}", { status: 404 });
    const out = r(url, init ?? {}); return new Response(JSON.stringify(out.body), { status: out.status ?? 200 });
  }) as typeof fetch;
  return { calls, fetchFn };
}
const sig = () => AbortSignal.timeout(5000);
const LM: RuntimeConfig = { kind: "lmstudio", origin: "http://127.0.0.1:1234", model: "qwen3-8b" };
const OL: RuntimeConfig = { kind: "ollama", origin: "http://127.0.0.1:11434", model: "gemma4:e4b" };
const TOKEN = "lm-token-abcdef";
const lmModels = (data: unknown[], enforce = true): Route => (_u, init) =>
  enforce && new Headers(init.headers).get("authorization") !== `Bearer ${TOKEN}` ? { status: 401, body: { error: "unauthorized" } } : { body: { object: "list", data } };
const QWEN = { id: "qwen3-8b", object: "model", type: "llm", publisher: "qwen", arch: "qwen3", quantization: "Q4_K_M", state: "loaded", max_context_length: 32768 };
const olRoutes = (over: Partial<Record<string, Route>> = {}): Record<string, Route> => ({
  "/api/version": () => ({ body: { version: "0.12.3" } }),
  "/api/tags": () => ({ body: { models: [
    { name: "gemma4:e4b", model: "gemma4:e4b", digest: "a1b2c3", size: 1, details: { family: "gemma3", quantization_level: "Q4_K_M" } },
    { name: "gpt-oss:120b-cloud", model: "gpt-oss:120b-cloud", remote_host: "https://ollama.com:443", remote_model: "gpt-oss:120b", digest: "ffff" },
    { name: "qwen3:8b", model: "qwen3:8b", remote_host: "https://ollama.com:443", digest: "eeee" },
  ] } }),
  "/api/show": () => ({ body: { details: { quantization_level: "Q4_K_M" }, model_info: { "general.architecture": "gemma3", "gemma3.context_length": 131072 }, capabilities: ["completion", "vision"] } }),
  "/api/ps": () => ({ body: { models: [{ name: "gemma4:e4b", model: "gemma4:e4b" }] } }),
  ...over,
} as Record<string, Route>);
const neutral = (rt: RuntimeConfig) => validateRequest({
  schema: "neutral-request/v1", operation: "discovery.propose", project_id: "p", conversation_id: "c", prompt_version: "gen-draft-v1",
  source_draft: { draft_id: "d", version: 1, content_sha256: "x" }, selected_context: [],
  profile: { id: "pr", name: "n", runtime: rt.kind, route_class: "local", model_id: rt.model }, required_capabilities: ["structured_output"],
  limits: { max_output_tokens: 2048 }, timeout_seconds: 600 }, rt);

describe("LM Studio detection (plan §4.6: API token, models and context from the models endpoint)", () => {
  it("token enforced and configured: model local, context, quantization, loaded state; only allow-listed paths queried", async () => {
    const f = fakeRuntime({ "/api/v0/models": lmModels([QWEN]) });
    const d = await lmstudio.detect({ fetchFn: f.fetchFn, rt: LM, token: TOKEN, signal: sig() });
    expect(d).toMatchObject({ auth: "enforced", model_present: true, model_local: true, context_length: 32768, quantization: "Q4_K_M", loaded: true });
    expect(d.capabilities.structured_output).toBe(true); expect(d.local_basis).toMatch(/LM Link use is not observable/);
    expect(f.calls.every((c) => lmstudio.allowedPaths.includes(c.split(" ")[1]))).toBe(true);
  });
  it("token authentication off on the runtime (an unauthenticated query answers) is labelled open", async () => {
    const d = await lmstudio.detect({ fetchFn: fakeRuntime({ "/api/v0/models": lmModels([QWEN], false) }).fetchFn, rt: LM, token: TOKEN, signal: sig() });
    expect(d.auth).toBe("open");
  });
  it("token missing on the connector while the runtime enforces one: nothing observable, labelled token_missing", async () => {
    const d = await lmstudio.detect({ fetchFn: fakeRuntime({ "/api/v0/models": lmModels([QWEN]) }).fetchFn, rt: LM, token: null, signal: sig() });
    expect(d).toMatchObject({ auth: "token_missing", model_present: false });
  });
  it("a wrong token is a runtime error; a model the runtime does not list is not present; an embeddings model lacks structured output", async () => {
    await expect(lmstudio.detect({ fetchFn: fakeRuntime({ "/api/v0/models": lmModels([QWEN]) }).fetchFn, rt: LM, token: "lm-wrong-token", signal: sig() })).rejects.toThrow(/refused the configured API token/);
    const absent = await lmstudio.detect({ fetchFn: fakeRuntime({ "/api/v0/models": lmModels([QWEN]) }).fetchFn, rt: { ...LM, model: "other" }, token: TOKEN, signal: sig() });
    expect(absent).toMatchObject({ model_present: false, model_local: false });
    const emb = await lmstudio.detect({ fetchFn: fakeRuntime({ "/api/v0/models": lmModels([{ ...QWEN, type: "embeddings" }]) }).fetchFn, rt: LM, token: TOKEN, signal: sig() });
    expect(emb.capabilities.structured_output).toBe(false);
  });
  it("without the native models endpoint it falls back to /v1/models and discloses the unknown context", async () => {
    const f = fakeRuntime({ "/api/v0/models": () => ({ status: 404, body: {} }), "/v1/models": () => ({ body: { data: [{ id: "qwen3-8b", object: "model" }] } }) });
    const d = await lmstudio.detect({ fetchFn: f.fetchFn, rt: LM, token: TOKEN, signal: sig() });
    expect(d).toMatchObject({ model_present: true, context_length: null }); expect(d.warnings[0]).toMatch(/context length and quantization unknown/);
  });
  it("records stats and model instance when the runtime reports them", () => {
    const o = lmstudio.readResponse({ model: "qwen3-8b", model_instance_id: "inst-1", stats: { tokens_per_second: 40 }, choices: [{ message: { content: "{\"proposal\":{\"a\":1}}" }, finish_reason: "stop" }] }, LM, "u", { a: 0 });
    expect(o.observed).toMatchObject({ model_instance_id: "inst-1", stats: { tokens_per_second: 40 } });
  });
});

describe("Ollama detection (plan §4.6: local manifest only, no :cloud, context from /api/show)", () => {
  it("a manifest model with no remote host: local, version, digest, quantization, context, loaded; Ollama has no API auth", async () => {
    const f = fakeRuntime(olRoutes());
    const d = await ollama.detect({ fetchFn: f.fetchFn, rt: OL, token: null, signal: sig() });
    expect(d).toMatchObject({ auth: "not_supported", runtime_version: "0.12.3", model_present: true, model_local: true, digest: "a1b2c3", quantization: "Q4_K_M", context_length: 131072, loaded: true });
    expect(d.capabilities).toMatchObject({ structured_output: true, tool_use_reported: false });
    expect(f.calls).toEqual(["GET /api/version", "GET /api/tags", "POST /api/show", "GET /api/ps"]);
  });
  it.each([
    ["a -cloud tag", "gpt-oss:120b-cloud", /cloud/], ["a :cloud tag", "deepseek-v3.1:cloud", /cloud/],
    ["a manifest entry served remotely", "qwen3:8b", /served remotely/], ["a model absent from the manifest", "llama3:70b", /absent from the local manifest/],
  ])("%s is not local", async (_l, model, basis) => {
    const d = await ollama.detect({ fetchFn: fakeRuntime(olRoutes()).fetchFn, rt: { ...OL, model }, token: null, signal: sig() });
    expect(d.model_local).toBe(false); expect(d.local_basis).toMatch(basis);
  });
  it("isCloudModelName", () => { expect(isCloudModelName("a:cloud")).toBe(true); expect(isCloudModelName("a:20b-cloud")).toBe(true); expect(isCloudModelName("gemma4:e4b")).toBe(false); });
  it("the body is native, stateless, constrained to the proposal schema (P-6), with num_ctx set explicitly and no tool fields", () => {
    const d = { context_length: 131072 } as Detection;
    const b = ollama.buildBody(neutral(OL), { source_draft: { intent: "v1" }, selected_context: [] }, { ...OL, contextLength: 16384 }, d);
    expect(Object.keys(b).sort()).toEqual(["format", "messages", "model", "options", "stream"]);
    expect(b).toMatchObject({ stream: false, format: proposalSchema({ intent: "v1" }), options: { num_ctx: 16384, num_predict: 2048, temperature: 0 } });
    expect(ollama.buildBody(neutral(OL), { source_draft: {}, selected_context: [] }, OL, { context_length: 4096 } as Detection).options).toMatchObject({ num_ctx: 4096 });
  });
  it("reads the answer with usage counts; refuses tool calls and non-JSON content", () => {
    const o = ollama.readResponse({ model: "gemma4:e4b", message: { role: "assistant", content: "{\"proposal\":{\"intent\":\"x\"}}" }, done: true, done_reason: "stop", prompt_eval_count: 30, eval_count: 9, total_duration: 5e9, load_duration: 1e9 }, OL, "u", {});
    expect(o.proposal).toEqual({ intent: "x" }); expect(o.usage).toMatchObject({ prompt_tokens: 30, completion_tokens: 9 });
    expect(() => ollama.readResponse({ message: { role: "assistant", content: "", tool_calls: [{ function: { name: "x" } }] } }, OL, "u", {})).toThrow(JobRefused);
    expect(() => ollama.readResponse({ message: { role: "assistant", content: "hello" } }, OL, "u", {})).toThrow(/not JSON/);
    expect(ollama.readResponse({ message: { role: "assistant", content: "{\"proposal\":{}}", tool_calls: [] } }, OL, "u", {}).proposal).toEqual({});
  });
});

describe("assurance tiers (plan §4.5; DEC-019)", () => {
  const det: Detection = { runtime: "ollama", runtime_version: "0.12.3", model_present: true, model_local: true, local_basis: "manifest", context_length: 131072, loaded: true, digest: "a1b2c3", quantization: "Q4_K_M",
    capabilities: { structured_output: true, streaming: true, usage_accounting: true, tool_use_reported: false }, auth: "not_supported", warnings: [] };
  const digest = configDigest(OL, det).sha256;
  it("T1 when every connector-observed check passes; T2 with a current attestation on the same configuration", () => {
    expect(assess(OL, det, { exposed: false }, "T1", null)).toMatchObject({ tier: "T1", failed: [], attestation_id: null });
    expect(assess(OL, det, { exposed: false }, "T2", { id: "att-1", runtime: "ollama", config_sha256: digest })).toMatchObject({ tier: "T2", attestation_id: "att-1", config_sha256: digest });
  });
  it.each([
    ["listener exposed on a non-loopback address", det, { exposed: true }, "listener_not_exposed"],
    ["runtime token authentication off (LM Studio)", { ...det, runtime: "lmstudio", auth: "open" } as Detection, { exposed: false }, "runtime_auth"],
    ["runtime token missing (LM Studio)", { ...det, runtime: "lmstudio", auth: "token_missing" } as Detection, { exposed: false }, "runtime_auth"],
    ["model not local", { ...det, model_local: false } as Detection, { exposed: false }, "model_local"],
  ])("T0 when %s", (_l, d, exp, failed) => {
    const a = assess(OL, d, exp, "T1", { id: "att-1", runtime: "ollama", config_sha256: digest });
    expect(a.tier).toBe("T0"); expect(a.failed).toContain(failed); expect(a.attestation_id).toBeNull();
  });
  it.each([
    ["model digest", { digest: "zzzz" }], ["quantization", { quantization: "Q8_0" }], ["runtime version", { runtime_version: "0.13.0" }], ["context length", { context_length: 8192 }],
  ])("drift in %s after attestation lapses T2 to T1 (V08)", (_l, change) => {
    const a = assess(OL, { ...det, ...change } as Detection, { exposed: false }, "T2", { id: "att-1", runtime: "ollama", config_sha256: digest });
    expect(a.tier).toBe("T1"); expect(a.attestation_note).toMatch(/lapsed: configuration changed/);
  });
  it("an attestation for another runtime does not count; the digest covers endpoint and model", () => {
    expect(assess(OL, det, { exposed: false }, "T2", { id: "a", runtime: "lmstudio", config_sha256: digest }).tier).toBe("T1");
    expect(configDigest({ ...OL, origin: "http://127.0.0.1:11435" }, det).sha256).not.toBe(digest);
    expect(configDigest({ ...OL, model: "gemma4:e2b" }, det).sha256).not.toBe(digest);
  });
});

describe("actual listener exposure, not just the URL (REQ-AI-11)", () => {
  const servers: Server[] = [];
  const listen = (host: string) => new Promise<number>((resolve) => { const s = createServer((c) => c.destroy()); servers.push(s); s.listen(0, host, () => resolve((s.address() as { port: number }).port)); });
  afterAll(() => { for (const s of servers) s.close(); });
  const lan = Object.values(networkInterfaces()).flat().some((a) => a && !a.internal && a.family === "IPv4");
  it.skipIf(!lan)("a listener bound to all interfaces is exposed; one bound to 127.0.0.1 is not", async () => {
    expect((await probeExposure(await listen("0.0.0.0"))).exposed).toBe(true);
    expect((await probeExposure(await listen("127.0.0.1"))).exposed).toBe(false);
  });
});

describe("live-inspect follow-up: the digest binds what is actually served and sent (aiport01-03-live-inspect, 2026-10-05)", () => {
  // Shapes as returned by LM Studio on Stephen's Mac (raw probe, 2026-10-05 15:4x +07): v0 has no quantization; v1 reports
  // quantization null, the file size and the loaded instance's settings; no server version anywhere.
  const LIVE_V0 = { id: "gemma-4-e4b-uncensored-hauhaucs-aggressive", object: "model", type: "vlm", publisher: "HauhauCS", arch: "gemma4", compatibility_type: "gguf", state: "loaded", max_context_length: 131072, loaded_context_length: 131072, capabilities: ["tool_use"] };
  const config = { context_length: 131072, eval_batch_size: 2048, physical_batch_size: 512, parallel: 4, flash_attention: true, context_checkpoints: 32, reasoning_budget_message: "", speculative_draft_mtp: false, speculative_draft_simple: false, speculative_draft_model: "", speculative_draft_max_tokens: 3, speculative_draft_min_tokens: 0, speculative_draft_min_continue_probability: 0, offload_kv_cache_to_gpu: true };
  const liveV1 = (cfg: Record<string, unknown> = config, size = 9123515296) => ({ models: [{ type: "llm", publisher: "HauhauCS", key: "gemma-4-e4b-uncensored-hauhaucs-aggressive", display_name: "Gemma 4 E4B Uncensored HauhauCS Aggressive Q8 K P", architecture: "gemma4", quantization: null, size_bytes: size, params_string: "7.5B", loaded_instances: [{ id: "gemma-4-e4b-uncensored-hauhaucs-aggressive", config: cfg }], max_context_length: 131072, format: "gguf", capabilities: { vision: true, trained_for_tool_use: true }, description: null }] });
  const LIVE: RuntimeConfig = { kind: "lmstudio", origin: "http://127.0.0.1:1234", model: "gemma-4-e4b-uncensored-hauhaucs-aggressive" };
  const detectLive = (v1: unknown, v1Status = 200) => lmstudio.detect({ fetchFn: fakeRuntime({ "/api/v0/models": () => ({ body: { object: "list", data: [LIVE_V0] } }), "/api/v1/models": () => ({ status: v1Status, body: v1 }) }).fetchFn, rt: LIVE, token: null, signal: sig() });
  it("reads the live LM Studio response: open auth, vlm with structured output, 131072 context, size and instance settings from v1, no quantization or version", async () => {
    const d = await detectLive(liveV1());
    expect(d).toMatchObject({ auth: "open", model_present: true, loaded: true, context_length: 131072, quantization: null, runtime_version: null, model_size_bytes: 9123515296 });
    expect(d.instance_config).toMatchObject({ parallel: 4, flash_attention: true, context_length: 131072 });
    expect(d.capabilities.structured_output).toBe(true); expect(d.warnings).toEqual([]);
  });
  it("LM Studio drift that the old digest missed now lapses an attestation: instance settings or the model file", async () => {
    const base = configDigest(LIVE, await detectLive(liveV1())).sha256;
    expect(configDigest(LIVE, await detectLive(liveV1())).sha256).toBe(base);   // stable
    expect(configDigest(LIVE, await detectLive(liveV1({ ...config, parallel: 1 }))).sha256).not.toBe(base);
    expect(configDigest(LIVE, await detectLive(liveV1({ ...config, speculative_draft_model: "tiny" }))).sha256).not.toBe(base);
    expect(configDigest(LIVE, await detectLive(liveV1(config, 4_500_000_000))).sha256).not.toBe(base);   // e.g. another quantization of the same key
  });
  it("without /api/v1/models the size and settings are disclosed as unknown", async () => {
    const d = await detectLive({}, 404);
    expect(d.model_size_bytes).toBeNull(); expect(d.instance_config).toBeNull(); expect(d.warnings[0]).toMatch(/size and instance settings unknown/);
  });
  it("Ollama: the digest binds the num_ctx actually sent, so changing contextLength lapses an attestation", async () => {
    const d = await ollama.detect({ fetchFn: fakeRuntime(olRoutes()).fetchFn, rt: OL, token: null, signal: sig() });
    const at8k = configDigest({ ...OL, contextLength: 8192 }, d); const at32k = configDigest({ ...OL, contextLength: 32768 }, d);
    expect(at8k.config).toMatchObject({ context_length: 131072, num_ctx: 8192, model_size_bytes: 1 });
    expect(at32k.config.num_ctx).toBe(32768); expect(at32k.sha256).not.toBe(at8k.sha256);
  });
  it("canonical JSON sorts keys at every depth", () => {
    expect(canonical({ b: 1, a: { d: [1, { z: 1, y: 2 }], c: null } })).toBe('{"a":{"c":null,"d":[1,{"y":2,"z":1}]},"b":1}');
  });
});
