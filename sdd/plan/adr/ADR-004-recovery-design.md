---
id: ADR-004
title: Recovery design — 30-minute logical exports plus content-addressed Vercel Blob mirror (PITR permanently off)
status: decided; amended by DEC-027 (Stephen Cheng, 2026-10-01 02:36 +07), superseding the PITR-based variant of DEC-002; retention qualified by revision v0.26.4 (DEC-376)
derives_from: SPEC-SDD-001 §12; baseline D-025, D-017, §8; PLAN-SDD-001 §3; DEC-002, DEC-017, DEC-023, DEC-026, DEC-027; DEC-376 and SPEC v0.22 (revision v0.26.4)
---

# ADR-004 — Recovery design

**Context.** D-025 requires at most one hour of lost saved changes and a usable GUI within four hours of detection, demonstrated by drill before live use. Supabase automatic backups are daily and exclude Storage object bytes; Storage has no versioning. PITR (7-day ≈ $100/month) was the original mechanism (DEC-002); Stephen decided PITR stays **permanently off** (DEC-026) and chose to keep the 1-hour target by other means (DEC-027).

**Decision (Stephen, DEC-027 — option A of P02-8).**
- **Database:** a scheduled **logical export every 30 minutes** of the production project (`prkbpllelbuiuqntyelk`) to the private Vercel Blob store `cyberos-blob` (`SIN1`), retaining 48 half-hourly and 30 daily exports, and also every export a GOD record `restore` entry cites, until that entry's receipt and manifest copy exist, and every export the record or the newest export's copy does not hold and every export whose manifest records `held: false`, until an operator removes it after reviewing the break or warning; restore receipts, manifest copies and carry markers are never removed by retention, only by an operator after review, receipts and manifest copies only once neither the record of the identity they are under (none, when that project no longer exists) nor a kept export holds their entry and no carried copy exists under another identity (carried copies, a drill's included, removed first, which needs that project gone); a restore by other means into a new project (a Supabase daily backup) is followed by the restore tool's `--carry-from` run (ADR-016 point 5; revision v0.26.4); a restore from the installer's own backup before an upgrade (ADR-009 point 3) writes its pending receipt file and runs the confirm step like any restore, at once with the store's token or afterwards by the restore tool's `--receipt` run; exports are content-hashed and listed in a manifest; a restore test from the latest export runs in the drill.
- **Attachments:** unchanged — write-once objects keyed by SHA-256, copied on evidence bind to `cyberos-blob`, hourly parity sweeper, tombstone deletes.
- **Recovery point:** ≤ 30 minutes plus export duration for the database; near-zero for bound attachments.
- **Restore path:** create a new project (or reuse after a clean reset), apply schema, import the latest export, rehydrate attachments by hash, reconfigure Auth/keys/buckets, disable pg_cron/pg_net before they fire (runbook §3). Late-detected logical corruption follows DEC-011 (restore to the pre-incident export + disclosed reconciliation).

**Alternatives.** PITR 7-day (seconds-level recovery point, managed restore, ≈ $100/month — rejected on cost by Stephen); daily backups only / 24-hour target (rejected: would amend D-025); hourly exports (worst case sits on the 1-hour boundary — rejected).

**Consequences.** Cost ≈ $4.50/month in the scenario (export compute ≈ $2.56, storage ≈ $1.95 at a 1 GB database) instead of ≈ $100; ≈ 16–32 additional engineering hours in year one; the export runner is **unverified feasibility** — candidates: a Node streaming export from a Vercel cron function within the 800 s limit, or a GitHub Actions schedule running `pg_dump` (Actions minutes to be captured before use); restore is import-based and slower than PITR, so the drill must prove ≤ 4 hours; consistency between the half-hourly export and attachment bindings is reconciled by hash at restore. The drill (T-PLAN02-09) remains the deciding evidence for AC-21.
