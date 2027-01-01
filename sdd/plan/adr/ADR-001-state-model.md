---
id: ADR-001
title: Relational current state with immutable snapshots and append-only decision/evidence history
status: proposed (Gate 1 review)
derives_from: SPEC-SDD-001 §§4–7; baseline §§3–4
---

# ADR-001 — State model

**Context.** Two human gates must bind exact immutable subjects; authorization, progress, acceptance and deployment are separate facts; concurrent decisions need coherent ordering; evidence must link criteria to exact deliveries (AC-09, AC-14, AC-17, AC-18).

**Decision (proposed).** Relational current state for queries, immutable revision snapshots for approvable subjects, and an append-only history of decisions, submissions, assessments and evidence bindings. One domain transition boundary performs identity, membership, holding, approver-assignment, subject-revision, prerequisite and idempotency checks in the same database transaction that records a verdict. Draft saves use expected-version checks. Attachments are staged until bytes and hash are verified, then bound by reference; object storage is not assumed transactional. Privileged server paths enforce the same domain authorization explicitly because privileged Supabase keys bypass RLS.

**Alternatives.** Full event sourcing — stronger replay but more projection, migration and recovery complexity than the pilot needs. Mutable status plus audit log — cheaper initially, vulnerable to races and overwritten decision context.

**Consequences.** Race and retry tests become mandatory deciding checks (AC-18); history grows append-only and needs retention design; recovery reconciliation can use the immutable history (PLAN-02).
