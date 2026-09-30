---
id: ADR-004
title: Recovery design A + B-lite — PITR, content-addressed Vercel Blob mirror, daily logical export
status: decided (DEC-002, Stephen Cheng, 2026-10-01 00:51 +07); spend authorized (DEC-017); PITR enablement deferred until before the pre-live recovery drill (DEC-023)
derives_from: SPEC-SDD-001 §12; baseline D-025, D-017, §8; PLAN-SDD-001 §3
---

# ADR-004 — Recovery design

**Context.** ≤1 h of lost saved changes and a usable GUI within 4 h of detection, demonstrated by drill before live use. Supabase automatic backups are daily and exclude Storage object bytes; Storage has no versioning and deletes are permanent; PITR requires a Small compute add-on; restore makes the project inaccessible; restore-to-new-project copies the database only (facts verified 2026-09-30).

**Decision (Stephen, DEC-002).** PITR (7-day) on Small compute for the production database; write-once, SHA-256-addressed attachments copied on evidence bind to a private Vercel Blob store with an hourly parity sweeper and tombstone deletes; a daily logical export to the same Blob store as insurance against project deletion or account loss.

**Alternatives.** 30-minute logical exports without PITR (≈ $83 vs ≈ $184 per month in the costed scenario, ≈ 20–40 extra engineering hours in year one, 30-minute recovery point, unverified export runner). Daily backups alone (fails the 1-hour target).

**Consequences.** Monthly cost ≈ $184 in the scenario (2 seats); a pre-scripted runbook covering Auth re-creation, key rotation, bucket rehydration and pg_cron/pg_net disablement in a clone; a timed drill before live use; P02-1 resolved (DEC-011: platform-loss reading; reconciliation and disclosure for late-detected corruption); open decisions P02-3 (regions), P02-4 (spend), P02-5 (operators); export runner feasibility to verify.
