// Anthropic's Messages API, the first cloud adapter (T-KEYS01-04; spec REQ-KEY-11, DEC-300; ADR-010 point 5). Host
// api.anthropic.com, POST with the key in x-api-key and anthropic-version 2023-06-01; the body carries the model of the profile,
// the instruction as `system`, the draft and selected context as the one user message, max_tokens from the request's limits and
// temperature 0, and nothing else (no tools, no metadata). The answer's text blocks are the model's output; its usage maps to the
// neutral prompt and completion tokens. Pure data and functions, no Node module: the admin form lists the registry in the browser.
import type { CloudAdapter } from "./registry";

export const ANTHROPIC_VERSION = "2023-06-01";

export const anthropic: CloudAdapter = {
  name: "anthropic",
  label: "Anthropic Messages API",
  host: "api.anthropic.com",
  defaultEndpoint: "https://api.anthropic.com/v1/messages",
  // only the first characters that this repository can prove for every key: its secret scan names sk-ant-api03 and sk-ant-admin01, but
  // no source here says that each valid key starts with sk-ant-. So a key of another provider that starts with sk- also passes.
  keyShape: { pattern: /^sk-/, words: "it starts with sk-" },
  headers: (key) => ({ "x-api-key": key, "anthropic-version": ANTHROPIC_VERSION }),
  buildBody: ({ model, system, user, maxTokens }) => ({
    model, system, messages: [{ role: "user", content: user }], max_tokens: maxTokens, temperature: 0,
  }),
  readResponse(raw) {
    const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const blocks = Array.isArray(r.content) ? (r.content as Array<Record<string, unknown>>) : [];
    const texts = blocks.filter((b) => b && b.type === "text" && typeof b.text === "string").map((b) => b.text as string);
    const u = (r.usage && typeof r.usage === "object" ? r.usage : {}) as Record<string, unknown>;
    const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
    return {
      text: texts.length ? texts.join("") : null,
      model: typeof r.model === "string" ? r.model : null,
      finishReason: typeof r.stop_reason === "string" ? r.stop_reason : null,
      usage: { prompt_tokens: n(u.input_tokens), completion_tokens: n(u.output_tokens) },
    };
  },
};
