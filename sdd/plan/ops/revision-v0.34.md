---
id: REV-SDD-034
title: Revision v0.34 - change manifest (the reference runner at a failed required check of a dangerous pull request, the end code agent_request_unknown, and auto-merge after a restart)
date: 2026-12-16
status: candidate 2 (review rounds 1 and 2 in section 9); nothing changes until a Gate 1 verdict on its package commit (C-13). Section 2 gives the exact wording of each change; section 3 lists the files.
derives_from: DEC-537 (Stephen's answer of 2026-12-16 about 21:16 +07 on L-5, "Lam giong PR thuong (Recommended)", as the coordinator reports it); finding L-5 of the state audit of T-RUN01-04 at 598bb4c6f (sdd/records/evidence/run01/state-audit-598bb4c6f-2026-12-16.md); the step agent_request_unknown of the implementer branch impl/run01-audit033-2026-12-16 at d8ccaf3af (not merged; state audit L-3 of the v0.33 code); spec v0.42, plan v0.47, tasks v0.47 (governing by DEC-536); REV-SDD-032; REV-SDD-033
owner: Stephen Cheng (answer, Gate 1); Claude (analyst, draft)
branch: analyst/run01-gate2-2026-12-16
---

# Revision v0.34 - the reference runner at a failed required check of a dangerous pull request, and agent_request_unknown

This branch is made from 0d43a92bc, the head of impl/first-wave after PR #718. Its rows are provisional until the merge slot (DEC-178). Line numbers of the approved texts are at 0d43a92bc. Each quoted anchor occurs once in its file there.

## 0. Id, versions and what governs until Gate 1

The id is REV-SDD-034 and the version is v0.34. This revision states one answer of Stephen (DEC-537, the path for L-5) and two analyst choices (G2, a code that the build added; G3, auto-merge after a restart). It adds no baseline decision and does not change the constitution, the architecture or an ADR. The texts it would make are spec v0.43, plan v0.48 and tasks v0.48.

Until Stephen approves the package of this revision at Gate 1, nothing changes, and the runner keeps the behavior of spec v0.42. Scope of the Gate 1: SDD-RUN-01. The Gate 2 of SDD-RUN-01 waits for this Gate 1 and its code (open item run01-dangerous-check, DEC-537).

## 1. The items

| Item | Open items it closes | Texts | Source | Proposed |
|---|---|---|---|---|
| G1. A failed required check of a dangerous pull request | run01-dangerous-check (DEC-537), with the code of section 3 | spec REQ-MERGE-03, AC-RUN-01; plan section 31 "The agent merge path" item 8; T-RUN01-03 (tests) | DEC-537 (L-5 path); audit of 598bb4c6f L-5 | after S's grant and Stephen's approval both cover the head commit, a required check run that started after that approval and failed makes the runner withdraw its own pending `dangerous_merge` request of the pull request, then stop the work item with `required_check_failed`, which names the check; an earlier failed run keeps the wait |
| G2. A request that the runner cannot find | none (the code is on impl/run01-audit033-2026-12-16) | spec REQ-RUN-07, AC-RUN-01; plan section 29 "Mechanism"; T-RUN01-02, T-RUN01-03 (tests) | state audit L-3 of the v0.33 code; analyst choice | with no request id from the raise, the runner sends the raise again with the same idempotency key and takes the request that the answer names; else its own request of that kind and project raised at or after its claim of the item, only when exactly one matches; in every other case it ends the item with `agent_request_unknown` (state `stopped`) |
| G3. Auto-merge after a restart of the runner | none (the code is on impl/run01-audit033-2026-12-16) | spec REQ-MERGE-03, AC-RUN-01; plan section 31 "The agent merge path" item 8 and "Residual risks"; T-RUN01-03 (tests) | code review of d8ccaf3af; revision v0.33 section 6 (line 191); analyst choice | after a restart the runner adopts the work items that it holds, turns auto-merge off at a person's stop (also at a cap) and while the stop switch is set, once for each process turns it off for a branch whose newest work item a person stopped while no process ran, and withdraws its own pending `dangerous_merge` requests before the `restarted` report |

No question is open. Stephen answered the path for L-5 at about 21:16 +07 (DEC-537).

## 2. The change

### G1. A failed required check of a dangerous pull request (DEC-537)

The problem. A dangerous pull request does not use auto-merge. Revision v0.32 gives `required_check_failed` only "while auto-merge is on" (spec.md:928). So when a required check of a dangerous pull request fails, the work item keeps the step `waiting_checks` for all time, and reads "working" while the runner can read the failure (audit L-5, runner_merge.mjs:270-271 and :382 at 598bb4c6f).

When the rule applies. The required check `review-evidence` fails on a dangerous pull request of the agent account until Stephen approves its head commit (sdd/tools/review_evidence.py:16-18). Only its re-run on the review (review-evidence-rerun.yml) makes it pass, and the latest complete run before that re-run is the failed one. So G1 applies only after S's grant and Stephen's approval both cover the head commit, and a failure counts only for a run that started after that approval. A run that failed before the approval keeps the wait until its re-run completes.

Decision (DEC-537, "do as for a normal pull request"). Then the runner first withdraws its own pending `dangerous_merge` request of the pull request, because no runner watches the pull request after the stop and a grant of that request must not count. Then it stops the work item with `required_check_failed`, which names the failed check, and takes other work. There is no auto-merge to turn off. A person makes a new work item to retry.

Proposed text.
- spec REQ-MERGE-03 (spec.md:928), after "A person makes a new work item to retry." and before " (SPEC v0.42, revision v0.33, DEC-533)": " (SPEC v0.43, revision v0.34, DEC-537) After S's grant and Stephen's approval both cover the head commit of a dangerous pull request, when a run of a required check that started after that approval fails, the runner first withdraws its own pending `dangerous_merge` request of that pull request. Then it stops the work item (state `stopped`) with the step `required_check_failed`, which names the failed check, and takes other work. A dangerous pull request has no auto-merge to turn off. A run that failed before the approval keeps the wait until its re-run completes. A person makes a new work item to retry."
- spec AC-RUN-01 (spec.md:530), after "which names the check, when a required check fails while auto-merge is on,": " (SPEC v0.43) withdraws its own pending `dangerous_merge` request and then stops the work item with `required_check_failed`, which names the check, when a required check of a dangerous pull request fails in a run that started after S's grant and Stephen's approval both covered the head commit, and keeps the wait for a run that failed before that approval,".
- plan section 31 "The agent merge path" item 8 (plan.md:783), after "stops the work item with `required_check_failed`, which names the check, and takes other work. A person makes a new work item to retry." and before " (revision v0.33, DEC-533)": " (revision v0.34, DEC-537) For a dangerous pull request, after S's grant and Stephen's approval both cover the head commit, when a required check fails in a run that started after that approval, the runner withdraws its own pending `dangerous_merge` request of the pull request, then stops the work item with `required_check_failed`, which names the check. A run that failed before the approval keeps the wait until its re-run completes."
- T-RUN01-03 (tasks.md:557), after "also when the base moved; the same for a required name met by a commit status with the state `failure` or `error`;": " (tasks v0.48, revision v0.34) after S's grant and Stephen's approval both cover the head commit of a dangerous pull request, a required check that fails in a run that started after that approval: the runner's pending `dangerous_merge` request of the pull request withdrawn first, then the work item stopped with `required_check_failed`, which names the check, and no auto-merge call; the same for a commit status with the state `failure` or `error`; a `review-evidence` run that failed before the approval keeps the wait until its re-run completes;"

### G2. A request that the runner cannot find (analyst choice)

The problem. Spec v0.42 names three end codes for a work item that waits on a request that the coding agent asked for: `agent_request_granted`, `agent_request_declined` and `agent_request_closed` (spec.md:919). When the raise gave the runner no request id, the build of the v0.33 audit fixes finds the request in the runner's own raised requests by its kind and project, a pending one first, else the newest (runner.mjs:451-457 at d8ccaf3af). That search can take the request of another work item, or the closed request of an earlier one. When it finds none, that branch stops the item with a fourth code, `agent_request_unknown` (state `stopped`), which no approved text names.

The rule (analyst choice). The runner raised the request with an idempotency key (`idFor(h, "raise:agent")`, runner.mjs:950 at d8ccaf3af), and `raise_request` answers a repeated key with the answer it logged for the first raise (`replay`, 0166_approval_inbox.sql:240). So with no request id the runner sends the raise again with the same key, and takes the request that the answer names. The request row does not hold the key. When the answer names no request, the runner takes its own request of that kind and project raised at or after its claim of the work item, only when exactly one matches, so it never takes the closed request of an earlier item. In every other case it ends the item with `agent_request_unknown`.

Proposed text.
- spec REQ-RUN-07 (spec.md:919), after "with the step `agent_request_closed`." and before " The words of each step tell the person what to do next.": " (SPEC v0.43, revision v0.34) When the raise gave no request id, the runner sends the raise again with the same idempotency key and takes the request that the answer names. When the answer names none, it takes its own request of that kind and project raised at or after its claim of the work item, only when exactly one matches. In every other case the runner ends the item (state `stopped`) with the step `agent_request_unknown`."
- spec AC-RUN-01 (spec.md:530), after "`agent_request_closed` after a withdrawal or staleness,": " (SPEC v0.43) `agent_request_unknown` when neither a raise with the same idempotency key nor exactly one own request of that kind and project raised since the claim names the request,".
- plan section 29 "Mechanism" (plan.md:745): "ends the item with `agent_request_granted`, `agent_request_declined` or `agent_request_closed`." becomes "ends the item with `agent_request_granted`, `agent_request_declined` or `agent_request_closed`, or (revision v0.34) with `agent_request_unknown` when the raise gave no request id and neither a raise with the same idempotency key nor exactly one own request of that kind and project raised since the claim names it."
- T-RUN01-02 (tasks.md:556): "the words of `agent_request_granted`, `agent_request_declined` and `agent_request_closed`, which tell the person what to do next;" becomes "the words of `agent_request_granted`, `agent_request_declined`, `agent_request_closed` and (tasks v0.48) `agent_request_unknown`, which tell the person what to do next;".
- T-RUN01-03 (tasks.md:557), after "`agent_request_closed` (state `stopped`) after a withdrawal or staleness, and then a second heavy work item can be claimed;": " (tasks v0.48) with no request id, the raise sent again with the same idempotency key and the request that the answer names taken; else the runner's own request of that kind and project raised at or after the claim, only when exactly one matches; `agent_request_unknown` (state `stopped`) in every other case; a closed request of an earlier item, or one of two matching requests, never taken;".

### G3. Auto-merge after a restart of the runner (analyst choice)

The problem. Revision v0.33 section 6 (revision-v0.33.md:191) reads: F3 "does not cover the other ends of a held item while auto-merge is on: a lease that ended, a membership that ended, and a restart of the runner (`item_not_held`, `restarted`). There the runner does not turn auto-merge off." No approved text carries that reading: REQ-MERGE-03 (spec.md:928) names only a person's stop and the stop switch. The state audit fixes of impl/run01-audit033-2026-12-16 (d8ccaf3af) turn auto-merge off after a restart, so the reading of v0.33 and the code disagree. A restart is the case where no process watches a pull request on auto-merge, so the code is the safer side.

The rule (analyst choice).
- After a restart, the runner adopts each work item that its runner holds and that the process does not hold. It finds the item's pull request. While the stop switch is set, it turns auto-merge off and reads it back.
- When a person stopped an adopted item, the runner turns auto-merge off and reads it back, also at a cap.
- Once for each process, at its first tick, the runner turns auto-merge off and reads it back for a branch whose newest work item a person stopped while no process ran (the item's `closed_by` is not the agent account), only when the code host shows that the runner's own login turned auto-merge on.
- Before it reports `restarted` for an item, the runner withdraws its own pending `dangerous_merge` requests of the item's pull request.
- A lease that ended and a membership that ended stay as revision v0.33 read them: the runner no longer holds the item, and does not turn auto-merge off.

Proposed text.
- spec REQ-MERGE-03 (spec.md:928), after "After S clears the switch, it goes on by this requirement, which turns auto-merge on again only on its own conditions.": " (SPEC v0.43, revision v0.34) After a restart, the runner adopts each work item that it holds and that its process does not hold, and finds the item's pull request. While the stop switch is set, it turns auto-merge off and reads it back. When a person stopped an adopted item, it turns auto-merge off and reads it back, also at a cap. Once for each process, at its first tick, it turns auto-merge off and reads it back for a branch whose newest work item a person stopped while no process ran, only when the code host shows that the runner's own login turned auto-merge on. Before it reports `restarted` for an item, it withdraws its own pending `dangerous_merge` requests of the item's pull request."
- spec AC-RUN-01 (spec.md:530), after "turns auto-merge off and reads it back when a person stops the work item or the stop switch is set while auto-merge is on, and makes no other write then,": " (SPEC v0.43) does the same after a restart for the work items that it adopts, and once for each process for a branch whose newest work item a person stopped while no process ran and on which its own login turned auto-merge on, and withdraws its own pending `dangerous_merge` requests before it reports `restarted`,".
- plan section 31 "The agent merge path" item 8 (plan.md:783), after "When the read-back still shows auto-merge on, it tries again at its next tick.": " (revision v0.34) After a restart, the runner adopts the work items that it holds and turns auto-merge off at their stops in the same way, also at a cap for a person's stop; once for each process, it turns auto-merge off for a branch whose newest work item a person stopped while no process ran, only when its own login turned auto-merge on; before it reports `restarted`, it withdraws its own pending `dangerous_merge` requests of the item's pull request."
- plan section 31 "Residual risks" (plan.md:795), after "(Revision v0.33) Between a stop and the runner's next tick, the code host can still merge a pull request on auto-merge.": " (Revision v0.34) The same holds while no runner process runs, until the first tick of the next process."
- T-RUN01-03 (tasks.md:557), after "when the read-back still shows auto-merge on, the runner tries again at the next tick;": " (tasks v0.48) after a restart: each held work item adopted and its pull request found; auto-merge turned off and read back while the stop switch is set, and for an adopted item that a person stopped, also at a cap; once for each process, auto-merge turned off for a branch whose newest work item a person stopped while no process ran, only when the code host shows the runner's own login turned it on, and not when another login did; the runner's pending `dangerous_merge` requests of the item's pull request withdrawn before the `restarted` report;"

## 3. Changes to the approved subject (applied in the package commit; they govern after its Gate 1 verdict)

| File | Change | Items |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.43. REQ-RUN-07, AC-RUN-01 and REQ-MERGE-03 as section 2 says. One "Decided for SPEC v0.43" paragraph after the paragraph that starts "Decided for SPEC v0.42" (spec.md:625), and one trace row after the row "\| DEC-531 to DEC-535 (SPEC v0.42, revision v0.33) \|" (spec.md:693) | G1, G2, G3 |
| `sdd/plan/plan.md` | version 0.48; derives_from "SPEC-SDD-001 v0.43 (revision v0.34, DEC-537)" in place of "SPEC-SDD-001 v0.42 (revision v0.33, DEC-531 to DEC-535)". Section 29 "Mechanism"; section 31 "The agent merge path" item 8 and "Residual risks" | G1, G2, G3 |
| `sdd/tasks/tasks.md` | version 0.48; derives_from "SPEC-SDD-001 v0.43; PLAN-SDD-001 v0.48 (revision v0.34, DEC-537)" in place of "SPEC-SDD-001 v0.42; PLAN-SDD-001 v0.47 (revision v0.33, DEC-531 to DEC-535)". T-RUN01-02, T-RUN01-03 (tests); the package row of v0.34 in section 1 after the package row of v0.33 (tasks.md:72) | G1, G2, G3 |

Order at shared anchors. In AC-RUN-01 the G2 insertion comes first in the line, then the G1 insertion, then the G3 insertion, each at its own anchor. In REQ-MERGE-03, T-RUN01-03 and plan item 8 the anchors differ.

Codes. No new code for G1: `required_check_failed` keeps its name and its state `stopped`. Its words name the failed check; the words "The runner turned auto-merge off." are true only for a pull request on auto-merge, so the build gives the words for a dangerous pull request without them. G2 adds `agent_request_unknown` to MERGE_STEPS (state `stopped`, words that say what to do next), as d8ccaf3af does, and in the search of runner.mjs:451-457 sends the raise again with the same key first, then takes only a request raised at or after the claim when exactly one matches.

The proposed paragraph for spec "Decided for SPEC v0.43": "Decided for SPEC v0.43 (revision v0.34, manifest sdd/plan/ops/revision-v0.34.md; DEC-537, Stephen's answer of 2026-12-16 about 21:16 +07 on finding L-5, as the coordinator reported it, and the analyst's choices G2 and G3; no baseline delta): after S's grant and Stephen's approval both cover the head commit of a dangerous pull request, when a required check fails in a run that started after that approval, the runner withdraws its own pending `dangerous_merge` request and stops the work item with `required_check_failed` (REQ-MERGE-03, AC-RUN-01); a work item whose raise gave no request id takes the request that a raise with the same idempotency key names, else its runner's only request of that kind and project raised since the claim, and ends with `agent_request_unknown` otherwise (REQ-RUN-07, AC-RUN-01); after a restart the runner adopts its held work items, turns auto-merge off at their stops, and withdraws its pending `dangerous_merge` requests before it reports `restarted` (REQ-MERGE-03, AC-RUN-01)."

The proposed trace row: "| DEC-537 and revision v0.34 G2 and G3 (SPEC v0.43) | REQ-RUN-07; REQ-MERGE-03; AC-RUN-01 |".

The proposed package row of tasks section 1: "| v0.34 package: within the approved scope of SDD-RUN-01, finding L-5 of the state audit of T-RUN01-04 (DEC-537), the end code `agent_request_unknown` and auto-merge after a restart: tests of T-RUN01-02 and T-RUN01-03; no new task | manifest sdd/plan/ops/revision-v0.34.md | tasks v0.48 section 1, section 37 |".

Code, in a pull request from impl/first-wave after this Gate 1 (dangerous, because it changes app/cli/runner.mjs and app/cli/runner_merge.mjs, RUNNER_GRANT_FILES): in the merge step for a dangerous pull request (runner_merge.mjs, checksPass), only after S's grant and the approval read-back both cover the head commit, a required check run or a commit status `failure` or `error` that started after that approval withdraws the runner's pending `dangerous_merge` request of the pull request, then gives `required_check_failed` with the check named; a run that started before the approval (the failed `review-evidence` run before its re-run) keeps the wait. In endAgentRequest (runner.mjs:451-457), the raise sent again with `idFor(h, "raise:agent")` first, then the search limited to requests raised at or after the claim and to exactly one match. G3 as d8ccaf3af builds it, with the once-for-each-process rule limited to the runner's own login. Tests in app/tests/cli/cyberos_runner.test.ts.

## 4. Readings

None. G1 and G2 add no write on the code host; G3 adds only the auto-merge stop of F3 of revision v0.33 at more ends, which R-b of revision v0.33 already reads as no push, merge or record write. The repeated raise of G2 writes no new request when the first raise was recorded (`replay`). The withdrawal of a request is the runner's own API write, which F2 of revision v0.33 already makes before it ends an item.

## 5. Questions for Stephen

None open. With his Gate 1 verdict Stephen approves the analyst's choices of section 6.

## 6. What text cannot settle, and the analyst's choices

- Baseline deltas: none.
- G1 reuses `required_check_failed` in place of a new code, because the spec defines it by the failed check, and the person's next step (a new work item) is the same.
- G1: the start of a run is compared with the approval read-back of the head commit, so a run that failed before the approval never stops the item.
- G3: the restart rule, which replaces the reading of revision v0.33 section 6 (revision-v0.33.md:191) for a restart, and keeps it for a lease or a membership that ended; the once-for-each-process turn-off only on the runner's own login, so the runner never touches auto-merge that a person turned on.
- G2: the name `agent_request_unknown` and the state `stopped`, as the build chose; the request is found by the raise's idempotency key first, then only as the single own request of that kind and project raised at or after the claim (review round 2, M-1).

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

Review round 1 (4481778b8 and 4d5da6add): the records part only; the manifest had no finding. Review round 2 of candidate 1 (4d5da6add): 1 high, 1 medium, 2 low, fixed in candidate 2. H-1: G1 applies only after S's grant and the approval cover the head commit, and only to a run that started after the approval, because `review-evidence` fails until the approval and passes only on its re-run (REQ-MERGE-03, AC-RUN-01, plan item 8, T-RUN01-03, the code paragraph). M-1: G2 finds the request only by the raise's idempotency key, else `agent_request_unknown`. L-1: the T-RUN01-03 anchor of G1. L-2: the trace row and the Decided paragraph name G2. Added in candidate 2 at the coordinator's request: G3, from the code review of d8ccaf3af, and the G2 rule with the idempotency key first.
