---
id: REC-GATE1-GUIDE
title: How the first Gate 1 package is assembled and reviewed
version: 0.1
derives_from: CONST-SDD-001 C-09–C-14; baseline §4 Gate 1, D-006, D-007, U-06 A, AC-09, AC-10; DEC-010, DEC-013
audience: Demo (second reviewer), Stephen Cheng (approver)
---

# First Gate 1 — package and review guide

Until the SDD GUI exists, the first Gate 1 is run **by hand** with the same rules the GUI will later enforce. The records produced here are loaded once into SDD with their true provenance (D-018, AC-19).

## 1. What the package is

One exact revision consisting of:

| File | Role |
|---|---|
| `sdd/constitution.md` | adopted governing constraints (DEC-009) |
| `sdd/specs/sdd-first-gui/spec.md` | specification set |
| `sdd/plan/plan.md` + `sdd/plan/adr/*.md` | engineering plan and ADRs |
| `sdd/tasks/tasks.md` | bounded tasks for the **first wave** (SDD-GUI-01, SDD-GUI-02 manual paths, SDD-GUI-03, SDD-PORT-01 core, the named proof slice) |

The package is identified by the commit that contains all of them and by each file's SHA-256, listed in the readiness entry. Any change to any file after that entry creates a new revision and restarts review (C-13).

## 2. Why Demo's review is required

Stephen directed the AI-drafted content of every file and applied it under his identity; under U-06 A that is his contribution. Because he is also the designated approver, C-11 requires **another project member's review of the exact subject** before he may approve it. Demo (DEC-013) is that member. Stephen cannot waive this; Demo cannot approve — only review.

## 3. Readiness (Stephen, with Claude's help) — before the review starts

1. Complete the tasks-file readiness checklist (§1 of `sdd/tasks/tasks.md`): constitution adopted; open inputs listed with owners; plan/ADR consistency; bounded tasks with checks; criterion-to-check coverage for the first wave; custody complete (second copy confirmed); roster named.
2. Name the **proof slice** and its deciding checks inside the plan (T-PLAN01-07) — without it the package is not ready.
3. Append the readiness entry to `sdd/records/decisions.md`: package commit, file hashes, contribution declaration ("content authored by an AI agent under the direction of Stephen Cheng; applied by Stephen Cheng"), and the statement that review by Demo is required.
4. Push, so Demo reviews the exact committed bytes, not a working copy.

## 4. Review (Demo)

Review the committed revision only. For each file, record findings with a stable ID (`RV1-nn`), severity (**blocking** / non-blocking), the file and section, and what would resolve it. Questions to answer:

- **Constitution:** does every clause trace to the accepted baseline? Is anything added that the baseline does not contain?
- **Specification:** are B/P/U labels honest — is any proposed mechanism presented as an accepted outcome, or an accepted outcome weakened? Are AC-01–33 all present with their original meaning? Are the non-goals right?
- **Plan:** do the selected mechanisms respect the specification? Are unverified feasibility items marked? Are the decisions-due tables current with the decision log? Is the proof slice meaningful and bounded?
- **Tasks:** is every first-wave task bounded, with a deciding check and a judging authority? Is anything marked done that has no evidence?
- **Decision log:** do DEC entries match what you know happened; are any entries edited rather than appended?

Do **not** edit the files. Record the review as an entry in `sdd/records/decisions.md`: reviewer, date/time, package commit and hashes reviewed, findings list, and the verdict `reviewed — blocking findings: n`. A review with unresolved blocking findings blocks Gate 1 until a new revision is reviewed.

## 5. Gate 1 (Stephen)

Only after Demo's review entry exists for the **same** commit: Stephen records his verdict as a decision-log entry — approve or reject — naming the package commit and hashes, referencing Demo's review entry, and stating that implementation of the first wave is now authorized (approve) or not. This entry, Demo's review, and the readiness entry are the bootstrap records custody must preserve (C-30). Approval authorizes implementation of the first-wave tasks only; it is not deployment, spend beyond DEC-017, or profile enablement.
