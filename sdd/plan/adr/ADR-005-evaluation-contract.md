---
id: ADR-005
title: Pre-registered, hashed evaluation contract before any inference profile is enabled
status: proposed (Gate 1 review; thresholds pending review; amended in revision v0.7)
derives_from: SPEC-SDD-001 §10; baseline §8, AC-06, AC-27, D-019–D-023; DEC-085, DEC-089
---

# ADR-005 — Evaluation before enablement

**Context.** AC-06 requires thresholds fixed before evaluation runs; AC-27 requires two evaluated GUI inference backends and validated LM Studio/Ollama routes; assurance for protected context is Stephen's decision before enablement.

**Decision (proposed).** Scenarios, synthetic fixtures, rubric, metrics, threshold values, judge roster, device classes and pass rule are fixed, reviewed (quality by the project approver, policy/data/cost by Stephen) and hashed before any candidate run. Two blind judges score anonymized outputs; hard gates decide eligibility per device class; the default is the highest comparative score among eligible profiles. The operation evaluated is `discovery.propose` as the GUI sends it. Runs go through the real connector's job path on the workstation under test (the evaluation harness, T-PLAN03-06), which qualifies a profile; the server-side request composition, selected-context authorization and allowance reservation are decided by AC-05, AC-07 and AC-27 tests, not by evaluation runs (DEC-089). Eligibility lapses on configuration drift.

**Alternatives.** Ad-hoc comparison of preferred models — thresholds drift to fit results; single-judge scoring — no agreement measure; qualifying runs only from a deployed preview through the server (v0.1–v0.6) — needs a deployment and a server mode for profiles that are not yet enabled, and adds no inference-path coverage beyond the harness (DEC-085, DEC-089); fixtures for AI operations the GUI does not offer (one question, criteria or task generation) — the results would describe no use the product has (DEC-089).

**Consequences.** Judge time and harness effort; attestation administration; recurring re-evaluation; the contract is versioned and results always cite the version they ran under.
