---
id: TASKS-@@UPPER@@-001
title: @@TITLE@@ — bounded tasks
version: 0.1
approval: derived, never written here — the Gate 1 verdict in sdd/records/decisions.md says whether this exact revision governs and for which scope; run @@TOOLS@@/status.py. This header is written before hashing and does not change afterwards
derives_from: SPEC-@@UPPER@@-001 v0.1; PLAN-@@UPPER@@-001 v0.1
owner: @@OWNER@@
---

# Bounded tasks

## 0. How to read

- Task IDs are `T-<KEY><nn>-<nn>` for work package `SDD-<KEY>-<nn>` (T-CORE01-01 belongs to SDD-CORE-01). Section headings name the work packages they hold; a Gate 1 verdict authorizes packages with `scope:SDD-<KEY>-<nn>,…`.
- **Status values:** `not started` (the default) → `in progress` → `blocked` → `reported complete` → closed only by the relevant human gate. Status lives in `sdd/records/progress.md` (`task:<T-ID>` rows), never in this file.

## 1. SDD-CORE-01 — first work package

| ID | Task | Depends on | Deciding check or evidence | Authority |
|---|---|---|---|---|
| T-CORE01-01 | <first bounded task> | spec §1 | <check that closes it> | A |
