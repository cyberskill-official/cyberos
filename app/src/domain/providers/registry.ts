// The cloud adapter registry (T-KEYS01-04; spec REQ-KEY-11; ADR-010 point 5): adapter name → provider host, request shape and
// response mapping. Kept free of Node modules so the add-profile form can list it in the browser; the sender is in ./index.ts,
// which re-exports all of this. The database names the same adapters and hosts (profiles_adapter_check, cloud_adapter_host,
// migration 0114); tests/provider_adapter.test.ts pins them to this registry (DEC-248 clause 1).
import { anthropic } from "./anthropic";

/** What an adapter maps: the neutral chat the workstation path builds (connector/runtime.ts buildChatBody) into the provider's
 *  body, and the provider's answer into text, model, finish reason and usage. */
export type CloudAdapter = {
  name: string; label: string; host: string; defaultEndpoint: string;
  /** What every key of this provider looks like, beyond the general shape, and the rule in words (domain/keys.ts saveKey). */
  keyShape: { pattern: RegExp; words: string };
  headers(key: string): Record<string, string>;
  buildBody(chat: { model: string; system: string; user: string; maxTokens: number }): Record<string, unknown>;
  readResponse(raw: unknown): { text: string | null; model: string | null; finishReason: string | null; usage: Record<string, number | null> };
};

/** The general shape of a provider key as it arrives (REQ-KEY-08): one line of printable ASCII without spaces, 20 to 512 characters. */
export const KEY_SHAPE = /^[\x21-\x7e]{20,512}$/;

export const ADAPTERS = { anthropic } as const satisfies Record<string, CloudAdapter>;
export type AdapterName = keyof typeof ADAPTERS;
export const ADAPTER_NAMES = Object.keys(ADAPTERS) as AdapterName[];
export const adapterOf = (name: unknown): CloudAdapter | null =>
  typeof name === "string" && Object.hasOwn(ADAPTERS, name) ? ADAPTERS[name as AdapterName] : null;

/** Whether a whole string looks like a provider key: the general shape, and the shape that one of the adapters declares. */
export const isKeyShaped = (v: string): boolean => KEY_SHAPE.test(v) && Object.values(ADAPTERS).some((a) => a.keyShape.pattern.test(v));

/** Why a cloud profile's adapter, endpoint or estimate is refused, declared once; add_catalog_profile (0114, 0121) raises the same
 *  codes. estimate_required: no estimated cost per request above zero (DEC-318). */
export const CLOUD_PROFILE_REFUSALS = ["adapter_unknown", "endpoint_not_https", "endpoint_wrong_host", "estimate_required"] as const;
export type CloudProfileRefusal = (typeof CLOUD_PROFILE_REFUSALS)[number];

/** null when the endpoint is https:// on the adapter's host exactly (no user information, no port), the rule the database's
 *  profiles_endpoint_check applies; else the refusal's code. */
export function cloudEndpointIssue(adapter: unknown, endpoint: unknown): CloudProfileRefusal | null {
  const a = adapterOf(adapter);
  if (!a) return "adapter_unknown";
  if (typeof endpoint !== "string" || !endpoint.startsWith("https://")) return "endpoint_not_https";
  if (endpoint.length > 500 || endpoint.slice("https://".length).split(/[/?#]/)[0] !== a.host) return "endpoint_wrong_host";
  return null;
}
