---
id: ADR-003
title: Durable inference jobs with an authenticated outbound polling workstation connector
status: proposed (Gate 1 review)
derives_from: SPEC-SDD-001 §10; baseline §8; U-03; DEC-366, DEC-367, DEC-368 and SPEC v0.20 (revision v0.26.2: the recheck for a service identity)
---

# ADR-003 — Workstation inference boundary

**Context.** Initial inference runs on members' workstations (LM Studio, Ollama) behind an authenticated per-user bridge that supplies inference only; no silent fallback; a Vercel process's localhost is not the user's laptop; Vercel Functions have finite duration (300 s default, 800 s max on Pro); Supabase Realtime channel authorization is cached per connection (AC-27).

**Decision (proposed).** Inference requests become durable jobs. A connector paired to a user and device polls bounded HTTPS endpoints, claims jobs with leases, and returns results idempotently. Project access is rechecked at creation, claim and result; for a service identity acting as its own connector, the recheck at claim and result is that it holds GOD, its access at creation coming from the GOD act that queued the job, and the connector run with its credential proposes that act with its `queue` command and receives the job's material in its claim of the job, which uses the act once (ADR-016 point 1a; revision v0.26.2, DEC-367, DEC-368). Credentials live in the workstation's protected store; the connector talks only to configured runtime endpoints, sends stateless requests (or disables storage), never sends tool/MCP fields and rejects tool-call outputs. A Realtime notification may wake the connector but is never the job or authorization record.

**Alternatives.** Realtime as the primary channel (revocation and protected content cannot ride a cached channel policy). A dedicated long-lived relay (new hosting, operations and cost).

**Consequences.** Polling traffic and latency; job expiry and stale-result handling become deciding tests; assurance tiers (PLAN-03 §4.5) attach to results; a sleeping device yields an explicit unavailable state.
