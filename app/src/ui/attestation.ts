// The statements of the T2 workstation attestation (EVAL-ATTEST-T2, sdd/plan/eval/attestation-T2.md; DEC-019, DEC-020, DEC-083),
// keyed as the server checks them (attestation_statements, migration 0029; tests/ui/device_attestation.test.ts keeps them equal).
export type Runtime = "lmstudio" | "ollama";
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
    ["context_set_explicitly", "The context length is set explicitly for the evaluated model (num_ctx through the connector's contextLength, or OLLAMA_CONTEXT_LENGTH)."],
  ],
};
export const attestationStatements = (runtime: Runtime): Array<[string, string]> => [...COMMON, ...SPECIFIC[runtime]];
