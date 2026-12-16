---
id: REV-SDD-034
title: Revision v0.34 - change manifest (the reference runner at a failed required check of a dangerous pull request, and the end code agent_request_unknown)
date: 2026-12-16
status: candidate 1, not reviewed; nothing changes until a Gate 1 verdict on its package commit (C-13). Section 2 gives the exact wording of each change; section 3 lists the files.
derives_from: DEC-537 (Stephen's answer of 2026-12-16 about 21:16 +07 on L-5, "Lam giong PR thuong (Recommended)", as the coordinator reports it); finding L-5 of the state audit of T-RUN01-04 at 598bb4c6f (sdd/records/evidence/run01/state-audit-598bb4c6f-2026-12-16.md); the step agent_request_unknown of the implementer branch impl/run01-audit033-2026-12-16 at d8ccaf3af (not merged; state audit L-3 of the v0.33 code); spec v0.42, plan v0.47, tasks v0.47 (governing by DEC-536); REV-SDD-032; REV-SDD-033
owner: Stephen Cheng (answer, Gate 1); Claude (analyst, draft)
branch: analyst/run01-gate2-2026-12-16
---

# Revision v0.34 - the reference runner at a failed required check of a dangerous pull request, and agent_request_unknown

This branch is made from 0d43a92bc, the head of impl/first-wave after PR #718. Its rows are provisional until the merge slot (DEC-178). Line numbers of the approved texts are at 0d43a92bc. Each quoted anchor occurs once in its file there.

## 0. Id, versions and what governs until Gate 1

The id is REV-SDD-034 and the version is v0.34. This revision states one answer of Stephen (DEC-537, the path for L-5) and one analyst choice (G2, a code that the build added). It adds no baseline decision and does not change the constitution, the architecture or an ADR. The texts it would make are spec v0.43, plan v0.48 and tasks v0.48.

Until Stephen approves the package of this revision at Gate 1, nothing changes, and the runner keeps the behavior of spec v0.42. Scope of the Gate 1: SDD-RUN-01. The Gate 2 of SDD-RUN-01 waits for this Gate 1 and its code (open item run01-dangerous-check, DEC-537).

## 1. The items

| Item | Open items it closes | Texts | Source | Proposed |
|---|---|---|---|---|
| G1. A failed required check of a dangerous pull request | run01-dangerous-check (DEC-537), with the code of section 3 | spec REQ-MERGE-03, AC-RUN-01; plan section 31 "The agent merge path" item 8; T-RUN01-03 (tests) | DEC-537 (L-5 path); audit of 598bb4c6f L-5 | the runner withdraws its own pending `dangerous_merge` request of the pull request, then stops the work item with `required_check_failed`, which names the check |
| G2. A request that the runner cannot find | none (the code is on impl/run01-audit033-2026-12-16) | spec REQ-RUN-07, AC-RUN-01; plan section 29 "Mechanism"; T-RUN01-02, T-RUN01-03 (tests) | state audit L-3 of the v0.33 code; analyst choice | a work item that waits on a request that the runner cannot find ends with `agent_request_unknown` (state `stopped`) |

No question is open. Stephen answered the path for L-5 at about 21:16 +07 (DEC-537).

## 2. The change

### G1. A failed required check of a dangerous pull request (DEC-537)

The problem. A dangerous pull request does not use auto-merge. Revision v0.32 gives `required_check_failed` only "while auto-merge is on" (spec.md:928). So when a required check of a dangerous pull request fails, the work item keeps the step `waiting_checks` for all time, and reads "working" while the runner can read the failure (audit L-5, runner_merge.mjs:270-271 and :382 at 598bb4c6f).

Decision (DEC-537, "do as for a normal pull request"). The runner first withdraws its own pending `dangerous_merge` request of the pull request, because no runner watches the pull request after the stop and a grant of that request must not count. Then it stops the work item with `required_check_failed`, which names the failed check, and takes other work. There is no auto-merge to turn off. A person makes a new work item to retry.

Proposed text.
- spec REQ-MERGE-03 (spec.md:928), after "A person makes a new work item to retry." and before " (SPEC v0.42, revision v0.33, DEC-533)": " (SPEC v0.43, revision v0.34, DEC-537) When a required check of the head commit of a dangerous pull request fails, the runner first withdraws its own pending `dangerous_merge` request of that pull request. Then it stops the work item (state `stopped`) with the step `required_check_failed`, which names the failed check, and takes other work. A dangerous pull request has no auto-merge to turn off. A person makes a new work item to retry."
- spec AC-RUN-01 (spec.md:530), after "which names the check, when a required check fails while auto-merge is on,": " (SPEC v0.43) withdraws its own pending `dangerous_merge` request and then stops the work item with `required_check_failed`, which names the check, when a required check of a dangerous pull request fails,".
- plan section 31 "The agent merge path" item 8 (plan.md:783), after "stops the work item with `required_check_failed`, which names the check, and takes other work. A person makes a new work item to retry." and before " (revision v0.33, DEC-533)": " (revision v0.34, DEC-537) For a dangerous pull request, when a required check fails, the runner withdraws its own pending `dangerous_merge` request of the pull request, then stops the work item with `required_check_failed`, which names the check."
- T-RUN01-03 (tasks.md:557), after "also when the base moved;": " (tasks v0.48, revision v0.34) a required check that fails on a dangerous pull request: the runner's pending `dangerous_merge` request of the pull request withdrawn first, then the work item stopped with `required_check_failed`, which names the check, and no auto-merge call; the same for a required name met by a commit status with the state `failure` or `error`;"

### G2. A request that the runner cannot find (analyst choice)

The problem. Spec v0.42 names three end codes for a work item that waits on a request that the coding agent asked for: `agent_request_granted`, `agent_request_declined` and `agent_request_closed` (spec.md:919). When the raise gave the runner no request id, the build of the v0.33 audit fixes finds the request in the runner's own raised requests by its kind and project, a pending one first, else the newest (runner.mjs:451-457 at d8ccaf3af). When it finds none, the item can wait for nothing. That branch stops the item with a fourth code, `agent_request_unknown` (state `stopped`), which no approved text names.

Proposed text.
- spec REQ-RUN-07 (spec.md:919), after "with the step `agent_request_closed`." and before " The words of each step tell the person what to do next.": " (SPEC v0.43, revision v0.34) When the runner cannot find the request, it ends the item (state `stopped`) with the step `agent_request_unknown`."
- spec AC-RUN-01 (spec.md:530), after "`agent_request_closed` after a withdrawal or staleness,": " (SPEC v0.43) `agent_request_unknown` when the runner cannot find the request,".
- plan section 29 "Mechanism" (plan.md:745): "ends the item with `agent_request_granted`, `agent_request_declined` or `agent_request_closed`." becomes "ends the item with `agent_request_granted`, `agent_request_declined` or `agent_request_closed`, or (revision v0.34) with `agent_request_unknown` when it cannot find the request."
- T-RUN01-02 (tasks.md:556): "the words of `agent_request_granted`, `agent_request_declined` and `agent_request_closed`, which tell the person what to do next;" becomes "the words of `agent_request_granted`, `agent_request_declined`, `agent_request_closed` and (tasks v0.48) `agent_request_unknown`, which tell the person what to do next;".
- T-RUN01-03 (tasks.md:557), after "`agent_request_closed` (state `stopped`) after a withdrawal or staleness, and then a second heavy work item can be claimed;": " (tasks v0.48) with no request id, the request found among the runner's own raised requests by its kind and project, a pending one first, else the newest, and `agent_request_unknown` (state `stopped`) when none is found;".

## 3. Changes to the approved subject (applied in the package commit; they govern after its Gate 1 verdict)

| File | Change | Items |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.43. REQ-RUN-07, AC-RUN-01 and REQ-MERGE-03 as section 2 says. One "Decided for SPEC v0.43" paragraph after the paragraph that starts "Decided for SPEC v0.42" (spec.md:625), and one trace row after the row "\| DEC-531 to DEC-535 (SPEC v0.42, revision v0.33) \|" (spec.md:693) | G1, G2 |
| `sdd/plan/plan.md` | version 0.48; derives_from "SPEC-SDD-001 v0.43 (revision v0.34, DEC-537)" in place of "SPEC-SDD-001 v0.42 (revision v0.33, DEC-531 to DEC-535)". Section 29 "Mechanism"; section 31 "The agent merge path" item 8 | G1, G2 |
| `sdd/tasks/tasks.md` | version 0.48; derives_from "SPEC-SDD-001 v0.43; PLAN-SDD-001 v0.48 (revision v0.34, DEC-537)" in place of "SPEC-SDD-001 v0.42; PLAN-SDD-001 v0.47 (revision v0.33, DEC-531 to DEC-535)". T-RUN01-02, T-RUN01-03 (tests); the package row of v0.34 in section 1 after the package row of v0.33 (tasks.md:72) | G1, G2 |

Order at shared anchors. In AC-RUN-01 the G2 insertion comes before the G1 insertion in the line, and the anchors differ. In T-RUN01-03 the anchors differ.

Codes. No new code for G1: `required_check_failed` keeps its name and its state `stopped`. Its words name the failed check; the words "The runner turned auto-merge off." are true only for a pull request on auto-merge, so the build gives the words for a dangerous pull request without them. G2 adds `agent_request_unknown` to MERGE_STEPS (state `stopped`, words that say what to do next), as d8ccaf3af does.

The proposed paragraph for spec "Decided for SPEC v0.43": "Decided for SPEC v0.43 (revision v0.34, manifest sdd/plan/ops/revision-v0.34.md; DEC-537, Stephen's answer of 2026-12-16 about 21:16 +07 on finding L-5, as the coordinator reported it; no baseline delta): when a required check of a dangerous pull request fails, the runner withdraws its own pending `dangerous_merge` request and stops the work item with `required_check_failed` (REQ-MERGE-03, AC-RUN-01); a work item that waits on a request that the runner cannot find ends with `agent_request_unknown` (REQ-RUN-07, AC-RUN-01)."

The proposed trace row: "| DEC-537 (SPEC v0.43, revision v0.34) | REQ-RUN-07; REQ-MERGE-03; AC-RUN-01 |".

The proposed package row of tasks section 1: "| v0.34 package: within the approved scope of SDD-RUN-01, finding L-5 of the state audit of T-RUN01-04 (DEC-537) and the end code `agent_request_unknown`: tests of T-RUN01-02 and T-RUN01-03; no new task | manifest sdd/plan/ops/revision-v0.34.md | tasks v0.48 section 1, section 37 |".

Code, in a pull request from impl/first-wave after this Gate 1 (dangerous, because it changes app/cli/runner_merge.mjs, RUNNER_GRANT_FILES): in the merge step for a dangerous pull request (runner_merge.mjs, checksPass), a failed required check or a commit status `failure` or `error` withdraws the runner's pending `dangerous_merge` request of the pull request, then gives `required_check_failed` with the check named; tests in app/tests/cli/cyberos_runner.test.ts. G2 needs no new code beyond d8ccaf3af.

## 4. Readings

None. G1 adds no write on the code host. The withdrawal of a request is the runner's own API write, which F2 of revision v0.33 already makes before it ends an item.

## 5. Questions for Stephen

None open. With his Gate 1 verdict Stephen approves the analyst's choices of section 6.

## 6. What text cannot settle, and the analyst's choices

- Baseline deltas: none.
- G1 reuses `required_check_failed` in place of a new code, because the spec defines it by the failed check, and the person's next step (a new work item) is the same.
- G2: the name `agent_request_unknown` and the state `stopped`, as the build chose; the search among the runner's own raised requests (a pending one first, else the newest) is the build's rule, stated in the tests of T-RUN01-03.

## 7. Items reviewed and not included

- The other lows of the state audit of 598bb4c6f and the findings of the state audit of the v0.33 code: code fixes within the approved texts, on impl/run01-audit033-2026-12-16.
- `pull_request_ended_at_stop` of d8ccaf3af: a log step of F3 of revision v0.33 (as `auto_merge_off_at_stop`), which ends no work item, so it needs no approved text.

## 8. Path to governing and the build work (ordered, no dates; DEC-359)

1. Independent text review rounds of this manifest until none is open at any severity (DEC-408).
2. The analyst writes the approved-text changes of section 3 as the package candidate, with independent review rounds to 0 high, 0 medium and 0 low.
3. The Gate 1 question names the package commit, the scope SDD-RUN-01 and one-person mode with the overrides of DEC-283. Stephen's verdict row closes rev034-gate1.
4. Build, after impl/run01-audit033-2026-12-16 merges: the code of G1 with its tests. Its merge closes run01-dangerous-check.

## 9. Review history

Candidate 1. Self-review by the analyst of each citation (approved texts at 0d43a92bc, code at 598bb4c6f and d8ccaf3af) and a check that each quoted anchor occurs once in its file. No independent round has run yet.
