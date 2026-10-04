---
id: PLAN-@@UPPER@@-001
title: @@TITLE@@ — engineering plan
version: 0.1
approval: derived, never written here — the Gate 1 verdict in sdd/records/decisions.md says whether this exact revision governs; run sdd/tools/status.py. This header is written before hashing and does not change afterwards
derives_from: SPEC-@@UPPER@@-001 v0.1
constitution: @@CONST_ID@@ v0.1
owner: @@OWNER@@
---

# Engineering plan

What has been implemented, provisioned or paid for is recorded in `sdd/records/`, never in this file.

## 1. Planning structure and sequence

Constitution → Specification → Plan → Tasks → **Gate 1** → external implementation and checks → evidence review → **Gate 2** → separately authorized release.

## 2. Architecture

Decisions with lasting consequences are ADRs in `sdd/plan/adr/` (`ADR-nnn-<slug>.md`).

## 3. Work packages

Work packages are `SDD-<KEY>-nn`; their tasks are listed in `sdd/tasks/tasks.md`.

## 4. Verification

How each acceptance criterion is decided (tests, reviews, evidence), and who judges it.

## 5. Risks and assumptions
