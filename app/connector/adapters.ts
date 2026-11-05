// LM Studio and Ollama route adapters (T-AIPORT01-03; plan §4.6 route-specific checks; spec REQ-AI-03, REQ-AI-04, REQ-AI-09,
// REQ-AI-11; EVAL-ATTEST-T2). Each adapter detects what the runtime itself reports before a job is dispatched — the model is
// present and local, its context length, structured-output support, whether the runtime enforces its API token — builds the
// runtime's stateless, tool-free request and reads its answer. Detection is probed, never inferred from a version string.
// - LM Studio: models and context from /api/v0/models (OpenAI /v1/models as fallback, context then unknown); /api/v1/models
//   adds the model file size and the loaded instance's settings (context, parallel, flash attention, speculative decoding, KV
//   offload) — LM Studio reports neither its server version nor the quantization (null in v1, absent in v0; live inspect
//   2026-10-05), so size and settings are what bind an attestation to the model actually served; chat on the
//   stateless /v1/chat/completions with store:false; the API token is sent as a Bearer header and the runtime must refuse an
//   unauthenticated query (otherwise its token authentication is off). LM Link is not observable from the API: only the T2
//   attestation covers it (plan §4.5).
// - Ollama: /api/version, /api/tags (the local manifest), /api/show (capabilities, context, quantization), /api/ps (loaded);
//   `:cloud` / `-cloud` models and manifest entries with a remote host are not local; chat on the native, stateless /api/chat
//   with format set to the proposal's JSON schema (P-6) and num_ctx set explicitly (the 4096 default is too small). Ollama has no API authentication.
import { runtimeUrl } from "./endpoint.ts";
import {
  JobRefused, failIfDown, assertNoToolFields, buildChatBody, containsToolOutput, getJson, isObj, parseProposal, readChatResponse, DISCOVERY_PROMPT, PROMPT_SHA256, proposalSchema,
  type ChatOutcome, type Material, type NeutralRequest, type RuntimeConfig } from "./runtime.ts";

export type Capabilities = { structured_output: boolean; streaming: boolean; usage_accounting: boolean; tool_use_reported: boolean };
export type Detection = {
  runtime: RuntimeConfig["kind"]; runtime_version: string | null;
  model_present: boolean; model_local: boolean; local_basis: string;
  context_length: number | null; loaded: boolean | null; digest: string | null; quantization: string | null;
  /** Model file size and the loaded instance's settings, where the runtime reports them (bound into the configuration digest). */
  model_size_bytes?: number | null; instance_config?: Record<string, unknown> | null;
  capabilities: Capabilities;
  auth: "enforced" | "open" | "token_missing" | "not_supported";
  warnings: string[];
};
export type Ctx = { fetchFn: typeof fetch; rt: RuntimeConfig; token: string | null; signal: AbortSignal };

export interface RouteAdapter {
  readonly kind: RuntimeConfig["kind"];
  readonly allowedPaths: readonly string[];
  readonly chatPath: string;
  detect(c: Ctx): Promise<Detection>;
  buildBody(req: NeutralRequest, material: Material, rt: RuntimeConfig, d: Detection): Record<string, unknown>;
  /** `draft` is the source draft the proposal must keep the shape of (parseProposal). */
  readResponse(raw: unknown, rt: RuntimeConfig, endpoint: string, draft: unknown): ChatOutcome;
  headers(token: string | null): Record<string, string>;
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);
const str = (v: unknown) => (typeof v === "string" && v ? v : null);

// ---------- LM Studio ----------
export const lmstudio: RouteAdapter = {
  kind: "lmstudio",
  chatPath: "/v1/chat/completions",
  allowedPaths: ["/v1/chat/completions", "/api/v0/models", "/v1/models", "/api/v1/models"],
  headers: (token): Record<string, string> => (token ? { authorization: `Bearer ${token}` } : {}),
  async detect({ fetchFn, rt, token, signal }) {
    const url = (p: string) => runtimeUrl(rt.origin, p, this.allowedPaths);
    const warnings: string[] = [];
    // Is token authentication enforced? An unauthenticated query must be refused.
    const open = await getJson(fetchFn, url("/api/v0/models"), signal);
    failIfDown(open.status);
    let auth: Detection["auth"] = open.status === 401 || open.status === 403 ? "enforced" : "open";
    if (!token) auth = auth === "enforced" ? "token_missing" : "open";
    let list = token ? await getJson(fetchFn, url("/api/v0/models"), signal, this.headers(token)) : open;
    if (token && (list.status === 401 || list.status === 403)) throw new JobRefused("runtime_error", "LM Studio refused the configured API token");
    let native = true;
    if (list.status === 404) {
      native = false; warnings.push("LM Studio /api/v0/models unavailable; context length and quantization unknown");
      list = await getJson(fetchFn, url("/v1/models"), signal, this.headers(token));
    }
    if (list.status === 401 || list.status === 403) {   // no token and auth enforced: nothing more is observable
      return { runtime: "lmstudio", runtime_version: null, model_present: false, model_local: false, local_basis: "runtime refused the unauthenticated model list", context_length: null, loaded: null, digest: null, quantization: null,
               capabilities: { structured_output: false, streaming: false, usage_accounting: false, tool_use_reported: false }, auth, warnings };
    }
    failIfDown(list.status); if (list.status !== 200 || !isObj(list.data) || !Array.isArray(list.data.data)) throw new JobRefused("runtime_error", `LM Studio model list answered ${list.status}`);
    const m = (list.data.data as unknown[]).find((x) => isObj(x) && x.id === rt.model) as Record<string, unknown> | undefined;
    const type = m ? str(m.type) : null;
    const llm = !native ? !!m : type === "llm" || type === "vlm";
    // /api/v1/models (newer LM Studio): file size, quantization when reported, and the loaded instance's settings.
    let size: number | null = null; let quant: string | null = m ? str(m.quantization) : null; let instance: Record<string, unknown> | null = null;
    if (m) {
      const v1 = await getJson(fetchFn, url("/api/v1/models"), signal, this.headers(token));
      const e = v1.status === 200 && isObj(v1.data) && Array.isArray(v1.data.models)
        ? (v1.data.models as unknown[]).find((x) => isObj(x) && x.key === rt.model) as Record<string, unknown> | undefined : undefined;
      if (e) {
        size = num(e.size_bytes);
        quant = quant ?? str(e.quantization) ?? (isObj(e.quantization) ? str(e.quantization.name) : null);
        const inst = Array.isArray(e.loaded_instances) ? (e.loaded_instances as unknown[]).find((x) => isObj(x) && x.id === rt.model) ?? e.loaded_instances[0] : undefined;
        instance = isObj(inst) && isObj(inst.config) ? inst.config : null;
      } else warnings.push("LM Studio /api/v1/models unavailable or without this model; model size and instance settings unknown");
    }
    return {
      runtime: "lmstudio", runtime_version: null,
      model_present: !!m, model_local: !!m,
      local_basis: m ? "listed by the local runtime; LM Link use is not observable from the API (attestation)" : "model not listed by the runtime",
      context_length: m ? num(m.loaded_context_length) ?? num(m.max_context_length) : null,
      loaded: m && native ? m.state === "loaded" : null, digest: null, quantization: quant, model_size_bytes: size, instance_config: instance,
      capabilities: { structured_output: llm, streaming: llm, usage_accounting: llm, tool_use_reported: false },
      auth, warnings,
    };
  },
  buildBody(req, material, rt) { return buildChatBody(req, material, rt); },
  readResponse(raw, rt, endpoint, draft) {
    const o = readChatResponse(raw, rt, endpoint, draft);
    if (isObj(raw)) {
      if (isObj(raw.stats)) o.observed.stats = raw.stats;
      if (str(raw.model_instance_id)) o.observed.model_instance_id = raw.model_instance_id;
      if (str(raw.system_fingerprint)) o.observed.system_fingerprint = raw.system_fingerprint;
    }
    return o;
  },
};

// ---------- Ollama ----------
export const OLLAMA_BODY_FIELDS = ["model", "messages", "stream", "format", "options", "keep_alive"] as const;
export const isCloudModelName = (name: string) => { const tag = name.includes(":") ? name.slice(name.lastIndexOf(":") + 1) : ""; return tag === "cloud" || tag.endsWith("-cloud") || name.endsWith("-cloud"); };

export const ollama: RouteAdapter = {
  kind: "ollama",
  chatPath: "/api/chat",
  allowedPaths: ["/api/chat", "/api/version", "/api/tags", "/api/show", "/api/ps"],
  headers: () => ({}),
  async detect({ fetchFn, rt, signal }) {
    const url = (p: string) => runtimeUrl(rt.origin, p, this.allowedPaths);
    const warnings: string[] = [];
    const ver = await getJson(fetchFn, url("/api/version"), signal);
    const tags = await getJson(fetchFn, url("/api/tags"), signal);
    failIfDown(tags.status); if (tags.status !== 200 || !isObj(tags.data) || !Array.isArray(tags.data.models)) throw new JobRefused("runtime_error", `Ollama /api/tags answered ${tags.status}`);
    const m = (tags.data.models as unknown[]).find((x) => isObj(x) && (x.name === rt.model || x.model === rt.model)) as Record<string, unknown> | undefined;
    const base = { runtime: "ollama" as const, runtime_version: isObj(ver.data) ? str(ver.data.version) : null, auth: "not_supported" as const, warnings };
    const none: Capabilities = { structured_output: false, streaming: false, usage_accounting: false, tool_use_reported: false };
    if (isCloudModelName(rt.model)) return { ...base, model_present: !!m, model_local: false, local_basis: "a :cloud / -cloud model runs on Ollama's cloud", context_length: null, loaded: null, digest: null, quantization: null, capabilities: none };
    if (!m) return { ...base, model_present: false, model_local: false, local_basis: "model absent from the local manifest (/api/tags)", context_length: null, loaded: null, digest: null, quantization: null, capabilities: none };
    if (m.remote_host || m.remote_model) return { ...base, model_present: true, model_local: false, local_basis: `manifest entry is served remotely (${String(m.remote_host ?? m.remote_model)})`, context_length: null, loaded: null, digest: str(m.digest), quantization: null, capabilities: none };
    const show = await getJson(fetchFn, url("/api/show"), signal, {}, { model: rt.model });
    failIfDown(show.status); if (show.status !== 200 || !isObj(show.data)) throw new JobRefused("runtime_error", `Ollama /api/show answered ${show.status}`);
    const info = isObj(show.data.model_info) ? show.data.model_info : {};
    const ctxKey = Object.keys(info).find((k) => k.endsWith(".context_length"));
    const caps = Array.isArray(show.data.capabilities) ? (show.data.capabilities as unknown[]).map(String) : [];
    if (!caps.length) warnings.push("Ollama /api/show reported no capabilities list");
    const details = isObj(show.data.details) ? show.data.details : isObj(m.details) ? m.details : {};
    const ps = await getJson(fetchFn, url("/api/ps"), signal);
    const loaded = isObj(ps.data) && Array.isArray(ps.data.models) ? (ps.data.models as unknown[]).some((x) => isObj(x) && (x.name === rt.model || x.model === rt.model)) : null;
    const completion = caps.includes("completion");
    return {
      ...base, model_present: true, model_local: true, local_basis: "in the local manifest with no remote host and not a cloud model",
      context_length: ctxKey ? num(info[ctxKey]) : null, loaded, digest: str(m.digest), quantization: str(details.quantization_level), model_size_bytes: num(m.size),
      capabilities: { structured_output: completion, streaming: completion, usage_accounting: completion, tool_use_reported: caps.includes("tools") },
    };
  },
  buildBody(req, material, rt, d) {
    const context = material.selected_context.map((c) => ({ ref_type: c.ref_type, ref_id: c.ref_id, content: c.content }));
    const numCtx = effectiveNumCtx(rt, d);
    const body: Record<string, unknown> = {
      model: rt.model,
      messages: [
        { role: "system", content: DISCOVERY_PROMPT },
        { role: "user", content: JSON.stringify({ draft: material.source_draft, selected_context: context }) },
      ],
      stream: false,
      format: proposalSchema(material.source_draft),   // P-6: Ollama constrains the answer to the draft's shape
      options: { num_ctx: numCtx, num_predict: req.limits.max_output_tokens, temperature: 0 },
    };
    assertNoToolFields(body, OLLAMA_BODY_FIELDS);
    return body;
  },
  readResponse(raw, rt, endpoint, draft) {
    if (!isObj(raw)) throw new JobRefused("invalid_output", "runtime response is not an object");
    if (containsToolOutput(raw)) throw new JobRefused("tool_call_output", "runtime returned a tool or function call; inference only");
    const msg = raw.message;
    if (!isObj(msg) || typeof msg.content !== "string") throw new JobRefused("invalid_output", "runtime response has no message content");
    const proposal = parseProposal(msg.content, draft);
    const model = str(raw.model);
    const warnings = model && model !== rt.model ? [`runtime reported model ${model}, configured ${rt.model}`] : [];
    const usage = { prompt_tokens: num(raw.prompt_eval_count), completion_tokens: num(raw.eval_count),
                    total_duration_ns: num(raw.total_duration), load_duration_ns: num(raw.load_duration) };
    return {
      proposal, usage, warnings,
      observed: { runtime: "ollama", endpoint, model, finish_reason: str(raw.done_reason), prompt_sha256: PROMPT_SHA256, stateless: true, tools_sent: false },
    };
  },
};

/** The num_ctx sent to Ollama: the configured contextLength (default 8192), capped by the model's own context length. */
export const effectiveNumCtx = (rt: RuntimeConfig, d: Pick<Detection, "context_length">) => Math.min(rt.contextLength ?? 8192, d.context_length ?? rt.contextLength ?? 8192);

export const adapterFor = (kind: RuntimeConfig["kind"]): RouteAdapter => (kind === "lmstudio" ? lmstudio : ollama);
