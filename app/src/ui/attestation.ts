// The statements of the T2 workstation attestation (EVAL-ATTEST-T2, sdd/plan/eval/attestation-T2.md; DEC-019, DEC-020, DEC-083),
// keyed as the server checks them (attestation_statements, migration 0029; tests/ui/device_attestation.test.ts keeps them equal).
import type { Runtime } from "@/domain/valueSets";
export type { Runtime };
const COMMON: Array<[string, string]> = [
  ["loopback_only", "The runtime listens on the loopback address only (no serve-on-network, no non-loopback bind)."],
  ["no_cloud_models", "No cloud-routed models are available through the local endpoint (not signed in to a cloud model service; no cloud API key)."],
  ["no_tool_integrations", "No tool, plugin or MCP integration is enabled for API requests."],
  ["chat_storage_off", "Conversation or chat storage is off for API use, or only stateless endpoints are used."],
  ["logs_within_7_days", "Runtime logs or caches that can hold prompt or output text are off where possible, otherwise deleted at least every 7 days and at each re-attestation."],
  ["no_synced_copies", "No prompt or output copies are written to shared drives or synced folders."],
  ["loss_reported_as_incident", "Loss, theft or compromise of this device will be reported as an incident."],
];
const SPECIFIC: Record<Runtime, Array<[string, string]>> = {
  lmstudio: [
    ["runtime_auth_on", "LM Studio's API token authentication is on, and the token is kept only in the connector's protected store."],
    ["lm_link_off", "LM Link is off: no remote device is linked, so requests to localhost are served by this machine only."],
    ["serve_on_network_off", "\"Serve on local network\" is off."],
    ["mcp_via_api_off", "Per-request integrations and MCP through the API are off."],
  ],
  ollama: [
    ["ollama_host_loopback", "OLLAMA_HOST is unset or bound to 127.0.0.1 (no LAN exposure)."],
    ["not_signed_in_cloud", "Not signed in to Ollama cloud, and no :cloud or -cloud model is present."],
    ["no_api_key", "OLLAMA_API_KEY is not set."],
    ["context_set_explicitly", "The context length is set explicitly for the evaluated model, through the connector's contextLength or OLLAMA_CONTEXT_LENGTH."],
  ],
};
export const attestationStatements = (runtime: Runtime): Array<[string, string]> => [...COMMON, ...SPECIFIC[runtime]];

/** When an attestation ends, as attestation_ends_at (0031, 0108) computes it: its expiry, at most 30 days after it was made. */
export const attestationEnds = (a: { attested_at: string; expires_at: string | null }): string => {
  const max = Date.parse(a.attested_at) + 30 * 86400_000;
  return new Date(a.expires_at ? Math.min(Date.parse(a.expires_at), max) : max).toISOString();
};

/** Why a device has no current attestation, for its owner (REC-AUDIT-005 db-discovery-ai-3#7; spec section 13: an unavailable state
 *  with its reason), from its newest attestation not replaced by a newer one: none, revoked (by the owner or an organization owner,
 *  the only two revoke_attestation allows), else expired, the states attestation_listing (0108) gives. `when` words a time. */
export function noAttestationText(last: { attested_at: string; expires_at: string | null; revoked_at: string | null; revoked_by: string | null } | null,
  actorId: string, when: (at: string) => string): string {
  if (!last) return "never attested";
  if (last.revoked_at) return `attestation revoked ${when(last.revoked_at)} by ${last.revoked_by === actorId ? "you" : "an organization owner"}`;
  return `attestation expired ${when(attestationEnds(last))}`;
}
/** Why a paired workstation is revoked, for its owner: when, and by whom (devices.revoked_by, 0269). The end of an admission revokes each
 *  workstation of the person. An override act can revoke it, too. An old row can have no name. */
export const revokedDeviceText = (d: { revoked_at: string; revoked_by: string | null }, actorId: string, when: (at: string) => string): string =>
  `revoked ${when(d.revoked_at)}${d.revoked_by ? ` by ${d.revoked_by === actorId ? "you" : "an organization owner or a holder of the override right"}` : "; who did it is not recorded"}`;
