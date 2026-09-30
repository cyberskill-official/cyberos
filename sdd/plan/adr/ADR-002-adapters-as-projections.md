---
id: ADR-002
title: Spec Kit and OpenSpec as versioned, isolated format projections
status: proposed (Gate 1 review)
derives_from: SPEC-SDD-001 §9; baseline §7; U-01/U-02
---

# ADR-002 — Optional toolkit adapters

**Context.** Both toolkits are independently optional export/diagnostic adapters, off by default; their statuses carry no authority; native work must be complete without them (AC-22, AC-24, AC-25, AC-28).

**Decision (proposed).** Each adapter is a versioned projection of an identified native revision: `describe`, `probe`, `project`, `validateProjection`. Projections carry stable-ID mappings, neutral sidecars for unmapped fields, loss diagnostics, source/configuration hashes, and publish atomically. Schema/templates are pinned and probed by required operations and formats. No upstream CLI runs inside CyberOS; no inbound parsing in the first increment.

**Alternatives.** Running toolkit CLIs server-side — closer to upstream behavior but adds execution, isolation and upgrade risk and exceeds the accepted boundary. Workstation-side conversion — unverifiable availability, shifts maintenance to users.

**Consequences.** Contract fixtures for four toggle combinations, unknown versions, field loss, interruption and late results; an upstream compatibility matrix must be maintained; toolkit mutations return only as proposals or evidence.
