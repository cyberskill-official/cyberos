---
id: ADR-005
title: Pre-registered, hashed evaluation contract before any inference profile is enabled
status: proposed (Gate 1 review; thresholds pending review)
derives_from: SPEC-SDD-001 §10; baseline §8, AC-06, AC-27, D-019–D-023
---

# ADR-005 — Evaluation before enablement

**Context.** AC-06 requires thresholds fixed before evaluation runs; AC-27 requires two evaluated GUI inference backends and validated LM Studio/Ollama routes; assurance for protected context is Stephen's decision before enablement.

**Decision (proposed).** Scenarios, synthetic fixtures, rubric, metrics, threshold values, judge roster, device classes and pass rule are fixed, reviewed (quality by the project approver, policy/data/cost by Stephen) and hashed before any candidate run. Two blind judges score anonymized outputs; hard gates decide eligibility per device class; the default is the highest comparative score among eligible profiles. Runs go through the real connector from a preview environment. Eligibility lapses on configuration drift.

**Alternatives.** Ad-hoc comparison of preferred models — thresholds drift to fit results; single-judge scoring — no agreement measure.

**Consequences.** Judge time and harness effort; attestation administration; recurring re-evaluation; the contract is versioned and results always cite the version they ran under.
