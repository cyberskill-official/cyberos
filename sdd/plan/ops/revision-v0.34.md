---
id: REV-SDD-034
title: Revision v0.34 - change manifest (the reference runner at a failed required check of a dangerous pull request, the end code agent_request_unknown, and auto-merge after a restart)
date: 2026-12-16
status: candidate 7, reviewed to 0 high, 0 medium and 0 low (review rounds 1 to 7 in section 9); nothing changes until a Gate 1 verdict on its package commit (C-13). Section 2 gives the exact wording of each change; section 3 lists the files.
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
| G1. A failed required check of a dangerous pull request | run01-dangerous-check (DEC-537), with the code of section 3 | spec REQ-MERGE-03, AC-RUN-01; plan section 31 "The agent merge path" item 8; T-RUN01-03 (tests) | DEC-537 (L-5 path); audit of 598bb4c6f L-5 | when the latest complete run of a required check fails, or a commit status is `failure` or `error`, the runner withdraws its own pending `dangerous_merge` request of the pull request, then stops the work item with `required_check_failed`; a failed run of `review-evidence` counts only when it started after Stephen's approval covered the head commit |
| G2. A request that the runner cannot find | run01-dangerous-check, with the code of section 3 | spec REQ-RUN-07, AC-RUN-01; plan section 29 "Mechanism"; T-RUN01-02, T-RUN01-03 (tests) | state audit L-3 of the v0.33 code; analyst choice | with no request id from the raise, the runner takes its own request of that kind and project raised at or after its claim of the work item, only when exactly one matches; else `agent_request_unknown` (state `stopped`) |
| G3. Auto-merge after a restart of the runner | run01-dangerous-check, with the code of section 3 | spec REQ-MERGE-03, AC-RUN-01; plan section 31 "The agent merge path" item 8 and "Residual risks"; T-RUN01-03 (tests) | code review of d8ccaf3af; revision v0.33 section 6 (line 191); analyst choice | after a restart the runner adopts the work items that it holds, turns auto-merge off at a person's stop (also at a cap) and while the stop switch is set, once for each process turns it off for a branch whose newest work item a person stopped while no process ran, and withdraws its own pending `dangerous_merge` requests before the `restarted` report |

No question is open. Stephen answered the path for L-5 at about 21:16 +07 (DEC-537).

## 2. The change

### G1. A failed required check of a dangerous pull request (DEC-537)

The problem. A dangerous pull request does not use auto-merge. Revision v0.32 gives `required_check_failed` only "while auto-merge is on" (spec.md:928). So when a required check of a dangerous pull request fails, the work item keeps the step `waiting_checks` for all time, and reads "working" while the runner can read the failure (audit L-5, runner_merge.mjs:270-271 and :382 at 598bb4c6f).

Why `review-evidence` is different. That required check fails on a dangerous pull request of the agent account until Stephen approves its head commit (sdd/tools/review_evidence.py:16-18). Only its re-run on the review (review-evidence-rerun.yml) makes it pass, and that workflow re-runs only `review-evidence`. So a failed run of `review-evidence` from before the approval is the normal path, and it keeps the wait; it counts only when it started after Stephen's approval covered the head commit. Every other required check, and a commit status, counts at once: it gets no re-run, so a wait for it would last for all time.

Decision (DEC-537, "do as for a normal pull request"). When the latest complete run of a required check of the head commit of a dangerous pull request fails, or a commit status has the state `failure` or `error`, the runner first withdraws its own pending `dangerous_merge` request of that pull request. Then it stops the work item with `required_check_failed`. A failed run of `review-evidence` counts only when it started after Stephen's approval covered the head commit. It does not wait for S's grant or Stephen's approval: the request is still pending, and the runner withdraws it because no runner watches the pull request after the stop and a grant of that request must not count. It takes other work. There is no auto-merge to turn off. A person makes a new work item to retry.

Proposed text.
- spec REQ-MERGE-03 (spec.md:928), after "A person makes a new work item to retry." and before " (SPEC v0.42, revision v0.33, DEC-533)": " (SPEC v0.43, revision v0.34, DEC-537) When the latest complete run of a required check of the head commit of a dangerous pull request fails, or a commit status has the state `failure` or `error`, the runner first withdraws its own pending `dangerous_merge` request of that pull request. Then it stops the work item (state `stopped`) with the step `required_check_failed`, which names the failed check, and takes other work. A failed run of `review-evidence` counts only when it started after Stephen's approval covered the head commit. A dangerous pull request has no auto-merge to turn off. A person makes a new work item to retry."
- spec AC-RUN-01 (spec.md:530), after "which names the check, when a required check fails while auto-merge is on,": " (SPEC v0.43) withdraws its own pending `dangerous_merge` request and then stops the work item with `required_check_failed`, which names the check, when the latest complete run of a required check of a dangerous pull request fails or a commit status is `failure` or `error`, a failed run of `review-evidence` counting only for a run that started after Stephen's approval covered the head commit,".
- plan section 31 "The agent merge path" item 8 (plan.md:783), after "stops the work item with `required_check_failed`, which names the check, and takes other work. A person makes a new work item to retry." and before " (revision v0.33, DEC-533)": " (revision v0.34, DEC-537) For a dangerous pull request, when the latest complete run of a required check fails, or a commit status is `failure` or `error`, the runner withdraws its own pending `dangerous_merge` request of the pull request, then stops the work item with `required_check_failed`, which names the check. A failed run of `review-evidence` counts only when it started after Stephen's approval covered the head commit."
- T-RUN01-03 (tasks.md:557), after "also when the base moved; the same for a required name met by a commit status with the state `failure` or `error`;": " (tasks v0.48, revision v0.34) on a dangerous pull request, before and after S's grant and Stephen's approval: the latest complete run of a required check that fails, or a commit status with the state `failure` or `error`: the runner's pending `dangerous_merge` request of the pull request withdrawn first, then the work item stopped with `required_check_failed`, which names the check, and no auto-merge call; after the grant, no request to withdraw and the item stopped; a `review-evidence` run that failed before the approval keeps the wait until its re-run completes; a `review-evidence` run that started after Stephen's approval covered the head commit and failed stops the item;"

### G2. A request that the runner cannot find (analyst choice)

The problem. Spec v0.42 names three end codes for a work item that waits on a request that the coding agent asked for: `agent_request_granted`, `agent_request_declined` and `agent_request_closed` (spec.md:919). When the raise gave the runner no request id, the build of the v0.33 audit fixes finds the request in the runner's own raised requests by its kind and project, a pending one first, else the newest (runner.mjs:451-457 at d8ccaf3af). That search can take the request of another work item, or the closed request of an earlier one. When it finds none, that branch stops the item with a fourth code, `agent_request_unknown` (state `stopped`), which no approved text names.

The rule (analyst choice). With no request id, the runner takes its own request of that kind and project raised at or after its claim of the work item, only when exactly one matches; else `agent_request_unknown`. It never takes the closed request of an earlier item, and with two matching requests it takes neither.

Proposed text.
- spec REQ-RUN-07 (spec.md:919), after "with the step `agent_request_closed`." and before " The words of each step tell the person what to do next.": " (SPEC v0.43, revision v0.34) When the raise gave no request id, the runner takes its own request of that kind and project raised at or after its claim of the work item, only when exactly one matches. Else it ends the item (state `stopped`) with the step `agent_request_unknown`."
- spec AC-RUN-01 (spec.md:530), after "`agent_request_closed` after a withdrawal or staleness,": " (SPEC v0.43) `agent_request_unknown` when the raise gave no request id and not exactly one own request of that kind and project was raised since the claim,".
- plan section 29 "Mechanism" (plan.md:745): "ends the item with `agent_request_granted`, `agent_request_declined` or `agent_request_closed`." becomes "ends the item with `agent_request_granted`, `agent_request_declined` or `agent_request_closed`, or (revision v0.34) with `agent_request_unknown` when the raise gave no request id and not exactly one own request of that kind and project was raised since the claim."
- T-RUN01-02 (tasks.md:556): "the words of `agent_request_granted`, `agent_request_declined` and `agent_request_closed`, which tell the person what to do next;" becomes "the words of `agent_request_granted`, `agent_request_declined`, `agent_request_closed` and (tasks v0.48) `agent_request_unknown`, which tell the person what to do next;".
- T-RUN01-03 (tasks.md:557), after "`agent_request_closed` (state `stopped`) after a withdrawal or staleness, and then a second heavy work item can be claimed;": " (tasks v0.48) with no request id, the runner's own request of that kind and project raised at or after the claim taken only when exactly one matches; `agent_request_unknown` (state `stopped`) with none or with two; a closed request of an earlier item never taken;"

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

Codes. No new code for G1: `required_check_failed` keeps its name and its state `stopped`. Its words name the failed check; the words "The runner turned auto-merge off." are true only for a pull request on auto-merge, so the build gives the words for a dangerous pull request without them. G2 adds `agent_request_unknown` to MERGE_STEPS (state `stopped`, words that say what to do next), as d8ccaf3af does, and limits the search of runner.mjs:451-457 to requests raised at or after the claim, with exactly one match.

The proposed paragraph for spec "Decided for SPEC v0.43": "Decided for SPEC v0.43 (revision v0.34, manifest sdd/plan/ops/revision-v0.34.md; DEC-537, Stephen's answer of 2026-12-16 about 21:16 +07 on finding L-5, as the coordinator reported it, and the analyst's choices G2 and G3; no baseline delta): when the latest complete run of a required check of a dangerous pull request fails, or a commit status is `failure` or `error`, the runner withdraws its own pending `dangerous_merge` request and stops the work item with `required_check_failed`, a failed run of `review-evidence` counting only when it started after Stephen's approval covered the head commit (REQ-MERGE-03, AC-RUN-01); a work item whose raise gave no request id takes its runner's only request of that kind and project raised since the claim, and ends with `agent_request_unknown` otherwise (REQ-RUN-07, AC-RUN-01); after a restart the runner adopts its held work items, turns auto-merge off at their stops, and withdraws its pending `dangerous_merge` requests before it reports `restarted` (REQ-MERGE-03, AC-RUN-01)."

The proposed trace row: "| DEC-537 and revision v0.34 G2 and G3 (SPEC v0.43) | REQ-RUN-07; REQ-MERGE-03; AC-RUN-01 |".

The proposed package row of tasks section 1: "| v0.34 package: within the approved scope of SDD-RUN-01, finding L-5 of the state audit of T-RUN01-04 (DEC-537), the end code `agent_request_unknown` and auto-merge after a restart: tests of T-RUN01-02 and T-RUN01-03; no new task | manifest sdd/plan/ops/revision-v0.34.md | tasks v0.48 section 1, section 37 |".

Code: G1, G2 and G3 on impl/run01-audit033-2026-12-16, in one pull request into impl/first-wave. It merges only after this Gate 1 (dangerous, because it changes app/cli/runner.mjs and app/cli/runner_merge.mjs, RUNNER_GRANT_FILES). Its merge closes run01-dangerous-check. The work: on the dangerous path of the merge step (runner_merge.mjs, checksPass), the runner reads the failures before grantCovers: a failed latest complete run of a required check, or a commit status `failure` or `error`, withdraws the runner's pending `dangerous_merge` request of the pull request, then gives `required_check_failed` with the check named; a failed `review-evidence` run counts only when it started after Stephen's approval covered the head commit, so the failed run before the approval keeps the wait. In endAgentRequest (runner.mjs:451-457), the search limited to the runner's own requests of that kind and project raised at or after the claim, with exactly one match. G3: d8ccaf3af adopts the items and turns auto-merge off at the start; the build adds that at each tick the runner reads each adopted item again, and when it reads `stopped`, turns auto-merge off and reads it back (also at a cap), then lets the item go; the once-for-each-process rule is limited to the runner's own login. Tests in app/tests/cli/cyberos_runner.test.ts.

## 4. Readings

None. G1 and G2 add no write on the code host; G3 adds only the auto-merge stop of F3 of revision v0.33 at more ends, which R-b of revision v0.33 already reads as no push, merge or record write. The withdrawal of a request is the runner's own API write, which F2 of revision v0.33 already makes before it ends an item.

## 5. Questions for Stephen

None open. With his Gate 1 verdict Stephen approves the analyst's choices of section 6.

## 6. What text cannot settle, and the analyst's choices

- Baseline deltas: none.
- G1 reuses `required_check_failed` in place of a new code, because the spec defines it by the failed check, and the person's next step (a new work item) is the same.
- G1: the time rule covers only `review-evidence`, the one required check that fails until Stephen's approval and has a re-run; the start of its run is compared with the approval read-back of the head commit. Every other failed required check, and a commit status `failure` or `error`, stops the item at once, also before S's grant, and withdraws the `dangerous_merge` request when it is still pending.
- G3: the restart rule, which replaces the reading of revision v0.33 section 6 (revision-v0.33.md:191) for a restart, and keeps it for a lease or a membership that ended; the once-for-each-process turn-off only on the runner's own login, so the runner never touches auto-merge that a person turned on.
- G2: the name `agent_request_unknown` and the state `stopped`, as the build chose; the request is found only as the single own request of that kind and project raised at or after the claim (review rounds 2 and 3, M-1).

## 7. Items reviewed and not included

- The other lows of the state audit of 598bb4c6f and the findings of the state audit of the v0.33 code: code fixes within the approved texts, on impl/run01-audit033-2026-12-16. That branch also holds the G2 and G3 code of this revision, so the whole branch waits for this Gate 1 (section 8 item 4).
- `pull_request_ended_at_stop` of d8ccaf3af: a log step of F3 of revision v0.33 (as `auto_merge_off_at_stop`), which ends no work item, so it needs no approved text.

## 8. Path to governing and the build work (ordered, no dates; DEC-359)

1. Independent text review rounds of this manifest until none is open at any severity (DEC-408).
2. The analyst writes the approved-text changes of section 3 as the package candidate, with independent review rounds to 0 high, 0 medium and 0 low.
3. The Gate 1 question names the package commit, the scope SDD-RUN-01 and one-person mode with the overrides of DEC-283. Stephen's verdict row closes rev034-gate1.
4. Build. Code: G1, G2 and G3 on impl/run01-audit033-2026-12-16, in one pull request into impl/first-wave. It merges only after this Gate 1 (dangerous, because it changes app/cli/runner.mjs and app/cli/runner_merge.mjs, RUNNER_GRANT_FILES). Its merge closes run01-dangerous-check. The implementer is building G2 and G3 (agent_request_unknown, the restart path and the start scan) on that branch now; the part that its final head holds is checked against section 3 at the delivery review. Code built before the verdict does not govern until the verdict, and the merge waits for it (C-10, C-33).

## 9. Review history

Candidate 1. Self-review by the analyst of each citation (approved texts at 0d43a92bc, code at 598bb4c6f and d8ccaf3af) and a check that each quoted anchor occurs once in its file. No independent round has run yet.

Review round 1 (4481778b8 and 4d5da6add): the records part only; the manifest had no finding. Review round 2 of candidate 1 (4d5da6add): 1 high, 1 medium, 2 low, fixed in candidate 2. H-1: G1 applies only after S's grant and the approval cover the head commit, and only to a run that started after the approval, because `review-evidence` fails until the approval and passes only on its re-run (REQ-MERGE-03, AC-RUN-01, plan item 8, T-RUN01-03, the code paragraph). M-1: G2 no longer searches by kind and project alone (the final rule is in the round 3 entry). L-1: the T-RUN01-03 anchor of G1. L-2: the trace row and the Decided paragraph name G2. Added in candidate 2 at the coordinator's request: G3, from the code review of d8ccaf3af, and the G2 rule with the idempotency key first.

Review round 3 of candidate 2 (1f3a031a2): 1 high, 3 medium, 1 low, fixed in candidate 3. H-1: the time rule covers only `review-evidence`, because the re-run workflow re-runs only that check; G1 has no precondition of the grant and the approval, and the runner reads the failures before grantCovers, with the request still pending (sections 1, 2 and 6, the Decided paragraph, the code paragraph, T-RUN01-03). M-1: the replay step is removed, because `replay` returns the first answer unchanged and h.ids is lost at a restart; G2 takes its own request of that kind and project raised at or after the claim, only when exactly one matches, else `agent_request_unknown`. M-2: the code paragraph names the build work of G3 that d8ccaf3af does not do (each adopted item read again at each tick; at `stopped`, auto-merge off and read back, also at a cap, then the item let go). M-3: AC-RUN-01 uses the same words for `review-evidence` as the other texts. L-1: the round 2 M-1 summary.

Review round 4 of candidate 3 (3e9875a56): 0 high, 1 medium, 1 low, fixed in candidate 4. M-1: section 1 names run01-dangerous-check for G2 and G3, and section 8 item 4 orders the code of G1, G2 and G3, as the code paragraph does. L-1: the G1 rule applies at every tick, also after the grant (T-RUN01-03, section 6).

Review round 5 of candidate 4 (9c896c72a): 0 high, 1 medium, 0 low, fixed in candidate 5. M-1: section 8 item 4 says that impl/run01-audit033-2026-12-16, which holds the G2 and G3 code, merges only after the Gate 1 verdict (C-10), and section 7 says that the branch waits for this Gate 1.

Review round 6 of candidate 5 (0eaca5e0d): 0 high, 1 medium, 1 low, fixed in candidate 6. M-1: by the coordinator's decision, G1, G2 and G3 go on impl/run01-audit033-2026-12-16 in one pull request, with the same words in the section 3 code paragraph and section 8 item 4; the sentence on a separate G1 branch is removed. L-1: code built before the verdict does not govern until it, and the merge waits for it (C-10, C-33).

Review round 7 of candidate 6 (fece6575c): 0 high, 0 medium, 1 low, fixed in candidate 7. L-1: "in one pull request into impl/first-wave" in section 3 and section 8 item 4. With that one-word fix the manifest is reviewed to 0/0/0.
