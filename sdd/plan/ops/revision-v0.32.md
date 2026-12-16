---
id: REV-SDD-032
title: Revision v0.32 - change manifest (the reference runner and a required check that fails while auto-merge is on, T-RUN01-03)
date: 2026-12-16
status: approved at Gate 1 (DEC-530, package e8f03ef95, scope SDD-RUN-01, in one-person mode with the overrides of DEC-283); section 2 and section 3 applied with no mechanical correction. Spec v0.41, plan v0.46 and tasks v0.46 govern from DEC-530. Before DEC-530, spec v0.40, plan v0.45, tasks v0.45 and the ADRs as revision v0.31 left them governed (Gate 1 DEC-528). Section 2 gives the exact wording of each change; section 3 lists the files.
derives_from: DEC-529 (Stephen's answer A, stop and report, about 2026-12-16 02:12 +07, as the coordinator reports it); PRG-4007 (run01-held-check-failed, review M-2 of f784dd515); the code of app/cli/runner_merge.mjs at 170016cc3 of impl/run01-v031-2026-12-16 (PR #712); spec v0.40, plan v0.45, tasks v0.45 (governing by DEC-528); REV-SDD-031
owner: Stephen Cheng (answer, Gate 1); Claude (analyst, draft)
branch: analyst/run01-v032-2026-12-16
---

# Revision v0.32 - a required check that fails while auto-merge is on

This branch is made from 170016cc3, the head of impl/run01-v031-2026-12-16 (PR #712), which carries DEC-529. Its rows are provisional until the merge slot (DEC-178). This branch merges impl/first-wave after PR #712 merges. Line numbers of the approved texts are at 170016cc3.

## 0. Id, versions and what governs until Gate 1

The id is REV-SDD-032 and the version is v0.32. This revision states one answer of Stephen (DEC-529). It adds no baseline decision and does not change the constitution. The texts it would make are spec v0.41, plan v0.46 and tasks v0.46. No ADR changes.

Until Stephen approves the package of this revision at Gate 1, nothing changes. Under C-13 the texts that apply section 3 are a new revision of the approved files, so they govern only after a Gate 1 verdict on their package commit. Until then the runner keeps the v0.40 behavior, and the T-RUN01-03 pull request of impl/run01-v031-2026-12-16 merges with PRG-4007 open (DEC-529).

Scope of the Gate 1: SDD-RUN-01.

## 1. The item

| Item | Open items it closes | Texts | Source | Proposed |
|---|---|---|---|---|
| F1. A required check fails while auto-merge is on | spec-debt-DEC-529 (DEC-529), at the package row; run01-held-check-failed (PRG-4007), with the T-RUN01-03 code after this Gate 1 | spec REQ-MERGE-03, AC-RUN-01; plan section 31 "The agent merge path" item 8; T-RUN01-03 (tests) | DEC-529 (A) | the runner turns auto-merge off and reads it back, stops the work item (state `stopped`) with `required_check_failed`, which names the failed check, and takes other work; a person makes a new work item to retry |

There is no question for Stephen (section 5).

## 2. The change

### F1. A required check fails while auto-merge is on (DEC-529)

The problem. After the runner turns on auto-merge for a pull request that is not dangerous, it keeps the work item held and watches the base branch (spec REQ-MERGE-03, spec.md:922; plan section 31 item 8, plan.md:783). When a required check of the head commit fails, the code host never merges, and no approved text says when the item ends (review M-2 of f784dd515).

Facts at 170016cc3. In `mergeStep()`, while auto-merge is on and the latest review of the runner is clean for the head, the runner gives `auto_merge_on` (runner_merge.mjs:296), or updates its branch when the base moved. It does not read the required checks there. The step `auto_merge_on` does not end the item (runner_merge.mjs:72). Item: run01-held-check-failed (PRG-4007, owner implementer, due after the v0.32 Gate 1 and before the Gate 2 of SDD-RUN-01).

Decision (DEC-529, A). When a required check fails while the runner waits on auto-merge, the runner turns auto-merge off and reads it back, stops the work item (state `stopped`) with a new declared code that names the failed check, and takes other work. A person makes a new work item to retry. The other options were B (auto-merge off, the item held until a person fixes or closes the pull request) and C (the failure sent to the coding agent to fix). The analyst proposes the code name `required_check_failed`.

Proposed text.
- spec REQ-MERGE-03 (spec.md:922), after "A merge conflict stops the work item (state `stopped`) with the step `base_conflict`.": "(SPEC v0.41, revision v0.32) When a required check of the head commit fails while auto-merge is on, the runner turns auto-merge off and reads it back. Then it stops the work item (state `stopped`) with the step `required_check_failed`, which names the failed check, and takes other work. A person makes a new work item to retry."
- spec REQ-MERGE-03 (spec.md:922), the next sentence: "It never approves, never merges a pull request of another author" becomes "The agent never approves, never merges a pull request of another author", because after the insertion "It" would name the runner.
- spec AC-RUN-01 (spec.md:530), after "and stops the work item with `base_conflict` on a merge conflict,": "(SPEC v0.41) turns auto-merge off, reads it back and then stops the work item with `required_check_failed`, which names the check, when a required check fails while auto-merge is on,".
- plan section 31 "The agent merge path" item 8 (plan.md:783), after "A merge conflict stops the work item with `base_conflict`.": "(revision v0.32) While auto-merge is on, the runner reads the required checks of the head commit. When one fails, it turns auto-merge off and reads it back, stops the work item with `required_check_failed`, which names the check, and takes other work. A person makes a new work item to retry."
- T-RUN01-03 (tasks.md:555), in the tests, after "`base_conflict` on a merge conflict;": "(tasks v0.46, revision v0.32) a required check that fails while auto-merge is on: auto-merge turned off and read back, then the work item stopped with `required_check_failed`, which names the check, also when the base moved; the same for a required name met by a commit status with the state `failure` or `error`; a required check that is still running, or a commit status that is `pending`, keeps the wait; a required check or commit status that passes keeps the wait;".

The Files of T-RUN01-03 do not change: `app/cli/**` and `app/tests/cli/cyberos_runner.test.ts` hold the code and its tests.

Closes: spec-debt-DEC-529 at the package row (before the verdict, because status.py fails a verdict row while spec debt is open); rev032-gate1 at the Gate 1 verdict row on the package commit; run01-held-check-failed (PRG-4007) with the T-RUN01-03 code that the implementer builds after this Gate 1.

## 3. Changes to the approved subject (applied in the package commit; they govern after its Gate 1 verdict)

| File | Change | Items |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.41. REQ-MERGE-03 (the inserted text and "The agent never approves") and AC-RUN-01 as F1 says. One "Decided for SPEC v0.41" paragraph after the "Decided for SPEC v0.40" paragraph (spec.md:621), and one trace row after the trace row of SPEC v0.40 (spec.md:687) | F1 |
| `sdd/plan/plan.md` | version 0.46; derives_from "SPEC-SDD-001 v0.41 (revision v0.32, DEC-529)" in place of "SPEC-SDD-001 v0.40 (revision v0.31, DEC-522 to DEC-526)". Section 31 "The agent merge path" item 8 | F1 |
| `sdd/tasks/tasks.md` | version 0.46; derives_from "SPEC-SDD-001 v0.41; PLAN-SDD-001 v0.46 (revision v0.32, DEC-529)" in place of "SPEC-SDD-001 v0.40; PLAN-SDD-001 v0.45 (revision v0.31, DEC-522 to DEC-526)". T-RUN01-03 (tests); the package row of v0.32 in section 1 after the package row of v0.31 (tasks.md:70) | F1 |

The constitution, the architecture, the baseline and the ADRs do not change. No other requirement changes. A dangerous pull request does not use auto-merge, so its path does not change (section 7).

Codes. The new step is declared once, in the runner's list of steps and refusal codes in app/cli (DEC-248 clause 1), with how the runner reports it and the state of the work item (`report_work_item`, `p_state`):
- `required_check_failed`: a required check of the head commit fails while auto-merge is on (F1), by a check run or by a commit status (section 6). The runner turns auto-merge off and reads it back first. Then `report_work_item` with the state `stopped`, and the report names the failed check. No further write for the item.

The proposed paragraph for spec "Decided for SPEC v0.41": "Decided for SPEC v0.41 (revision v0.32, manifest sdd/plan/ops/revision-v0.32.md; DEC-529, Stephen's answer of 2026-12-16 about 02:12 +07, as the coordinator reported it; no baseline delta): when a required check of the head commit fails while auto-merge is on, the runner turns auto-merge off and reads it back, stops the work item with `required_check_failed`, which names the check, and takes other work; a person makes a new work item to retry (REQ-MERGE-03, AC-RUN-01)."

The proposed trace row: "| DEC-529 (SPEC v0.41, revision v0.32) | REQ-MERGE-03; AC-RUN-01 |".

The proposed package row of tasks section 1: "| v0.32 package: within the approved scope of SDD-RUN-01, a required check that fails while the runner waits on auto-merge, answered by DEC-529: tests of T-RUN01-03; no new task | manifest sdd/plan/ops/revision-v0.32.md | tasks v0.46 section 1 and section 37 |".

Code changes, all in T-RUN01-03, in a pull request from impl/first-wave after this Gate 1: in `mergeStep()`, while auto-merge is on, the read of the required checks of the head commit, auto-merge off and read back, and the step `required_check_failed`, with the tests of F1 and the code declared once. No other code. No migration.

## 4. Readings

None.

## 5. Questions for Stephen

None. DEC-529 answers the item. With his Gate 1 verdict Stephen approves the code name and the analyst's choices of section 6.

## 6. What text cannot settle, and the analyst's choices

- Baseline deltas: none. F1 adds a stop to the runner, which D-077 and D-078 allow.
- The analyst's choices in the wording, for Gate 1:
  - The code name `required_check_failed` (DEC-529 leaves the name to this revision).
  - A failed check: a required name can be met by a check run or by a commit status, and the runner reads both for the head commit. For a check run, the latest run of the required name is complete and does not pass: the code host counts success, neutral and skipped as a pass for a required check, and any other complete result is a failure; a run that is not complete keeps the wait. For a commit status, the latest status of the required name with the state `failure` or `error` is a failure; `pending` keeps the wait, and `success` is a pass.
  - This definition of a pass and a failure applies only to the F1 read while auto-merge is on. `checksPass()` of the dangerous path (runner_merge.mjs:260) does not change.
  - Order: the failed check stops the item also when the base moved. DEC-529 says "stop" with no exception, and an update after a failure can repeat the failure, a new review session and new runs at each move of the base.
  - Auto-merge off and read back: when the read-back shows auto-merge still on, the runner does not stop the item; it gives the step `not_pushed`, as the R5 update does (runner.mjs:512 to 513), and tries again at its next tick.

## 7. Items reviewed and not included

- A dangerous pull request whose required check fails: the runner does not use auto-merge for it, and it waits for the checks before its own merge (plan section 31 item 8). DEC-529 covers only the wait on auto-merge. Not included.
- The records check before auto-merge: it already ends with the step `records_failed`. No change.

## 8. Path to governing and the build work (ordered, no dates; DEC-359)

1. Independent text review rounds of this manifest until none is open at any severity (DEC-408).
2. The analyst writes the approved-text changes of section 3 as the package candidate, with independent review rounds to 0 high, 0 medium and 0 low. The package row closes spec-debt-DEC-529.
3. The Gate 1 question names the package commit, the scope SDD-RUN-01 and one-person mode with the overrides of DEC-283. Stephen's verdict row closes rev032-gate1.
4. Build, in a T-RUN01-03 pull request from impl/first-wave: the code of section 3, with its tests. That pull request closes run01-held-check-failed (PRG-4007).

## 9. Review history

Candidate 1. Self-review by the analyst of each citation (file and line at 170016cc3), before any independent round. No independent round has run yet.

Review round 1 of candidate 1 (ac52d76a3): 0 high, 1 medium, 4 low, fixed in candidate 2. M-1: a required name met by a commit status (`failure` or `error` is a failure, `pending` keeps the wait), in section 6, the codes of section 3 and the T-RUN01-03 tests. L-1: the read-back choice gives `not_pushed`, as the R5 update does. L-2: "The agent never approves" in REQ-MERGE-03. L-3: the pass definition applies only to the F1 read; `checksPass()` does not change. L-4: section 2 is "The change".

Candidate 2 (2bc4c535c): 0 high, 0 medium, 0 low by independent review.

Package candidate: section 2 and section 3 are applied in e8f03ef95 (spec v0.41, plan v0.46, tasks v0.46), byte for byte, with no mechanical correction, for the Gate 1 verdict on that commit.

Gate 1: Stephen approved the package at e8f03ef95 on 2026-12-16 about 03:08 +07 (DEC-530). The verdict row closes rev032-gate1. Next: section 8 step 4, which closes run01-held-check-failed (PRG-4007).
