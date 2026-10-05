---
id: EVAL-ATTEST-T2
title: Workstation attestation checklist (assurance tier T2)
version: 0.1-draft
derives_from: DEC-019 (T2 for protected content), DEC-020 (≤ 7-day logs), SPEC-SDD-001 REQ-AI-08–12, PLAN-SDD-001 §4.5–4.6
---

# Workstation attestation — tier T2

Protected project content may be sent to a local model on this workstation only while this attestation is current. The connector's own observations (tier T1) are automatic; this checklist covers what the connector cannot see. Attestation is human-assessed evidence, not independent verification (baseline §8).

**Re-attest** on any change to runtime, runtime version, model, quantization, network serving, logging or account sign-in — and at least every **30 days** (DEC-083; enforced by the server as the maximum attestation age, migration 0031). A lapsed attestation makes the profile unavailable for protected content (REQ-AI-11).

## Identity
- Owner (name, work account): ______  · Device class (DC-A/B/C) and declared attributes: ______
- Runtime and version: ______ · Models declared for evaluation/use (ID, digest/quantization): ______

## Common statements (tick each)
- [ ] The runtime listens on the loopback address only (no "serve on network", no non-loopback bind).
- [ ] The runtime's API authentication/token is enabled where the runtime supports it, and the token is stored only in the connector's protected store.
- [ ] No cloud-routed models are available through the local endpoint (not signed in to a cloud model service; no cloud API key configured).
- [ ] No tool, plugin or MCP integration is enabled for API requests.
- [ ] Conversation/chat storage is disabled for API use (or only stateless endpoints are used).
- [ ] Any runtime or server log or cache that can contain prompt or output text is disabled where possible; otherwise it is deleted at least every **7 days** and at each re-attestation (DEC-020).
- [ ] No prompt/output copies are written to shared drives or synced folders.
- [ ] Device loss, theft or compromise will be reported as an incident.

## LM Studio specifics
- [ ] **LM Link is off** (no remote devices linked; requests to localhost are served by this machine only).
- [ ] API token authentication is **on** (Developer → Server Settings; off by default).
- [ ] "Serve on local network" is **off**.
- [ ] Native chat API `store` is not relied upon; the connector sends `store: false`.
- [ ] Per-request `integrations` are never used; MCP-via-API is disabled.
- [ ] JIT auto-unload (default 60 min idle) is understood: a cold load after idle is expected and reported as availability, not a failure.

## Ollama specifics
- [ ] `OLLAMA_HOST` is unset or bound to `127.0.0.1` (default `127.0.0.1:11434`); no LAN exposure.
- [ ] Not signed in to Ollama cloud (`ollama signin` not used) and `OLLAMA_API_KEY` is not set; no `:cloud` / `-cloud` models are present.
- [ ] Context length is set explicitly for the evaluated model (`num_ctx` / `OLLAMA_CONTEXT_LENGTH`; default 4096 is usually too small).
- [ ] Keep-alive (default 5 min) is understood: cold loads are expected after idle.
- [ ] Server logs are checked for prompt content; if present, the 7-day rule applies.

## Signature
Attested by ______ on ______ (date/time) · Recorded as attestation ID ______ in SDD (or, before the GUI exists, in `sdd/records/decisions.md`).
