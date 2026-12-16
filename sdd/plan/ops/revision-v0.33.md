---
id: REV-SDD-033
title: Revision v0.33 - change manifest (the reference runner at a pause, a request decision and a stop, and the Workflows permission of its token; state audit of T-RUN01-04)
date: 2026-12-16
status: candidate 3, not approved. Q-A of section 5 is answered by DEC-535 (option B, a GOD act), so F4 has one text. Spec v0.41, plan v0.46, tasks v0.46 and the ADRs as revision v0.31 left them govern (Gate 1 DEC-530). Section 2 gives the exact wording of each change; section 3 lists the files.
derives_from: DEC-531 to DEC-534 (Stephen's answers of 2026-12-16 about 13:47 +07, as the coordinator reports them); DEC-535 (his GOD act of about 14:18 +07, Q-A option B); migration 0209_runner_state_audit.sql and the runner codes of the implementer branch impl/run01-04-2026-12-16 at 3497512ef (not merged); the state audit of T-RUN01-04 at 598bb4c6f (findings H-1, H-2, M-1 and M-3, confirmed by a verifier); DEC-440; spec v0.41, plan v0.46, tasks v0.46 (governing by DEC-530); REV-SDD-031; REV-SDD-032
owner: Stephen Cheng (answers, Gate 1); Claude (analyst, draft)
branch: analyst/run01-v033-2026-12-16
---

# Revision v0.33 - the reference runner at a pause, after a request decision and at a stop

This branch is made from 8c6129d31, the head of impl/first-wave after PR #714. Its rows are provisional until the merge slot (DEC-178). Line numbers of the approved texts are at 8c6129d31. Line numbers of the code are at 598bb4c6f, the head of the state audit.

## 0. Id, versions and what governs until Gate 1

The id is REV-SDD-033 and the version is v0.33. This revision states four answers of Stephen (DEC-531 to DEC-534) and his GOD act DEC-535. It adds no baseline decision, on the reading of section 4, and does not change the constitution. The texts it would make are spec v0.42, plan v0.47 and tasks v0.47, and ADR-019 point 4.

Until Stephen approves the package of this revision at Gate 1, nothing changes. Under C-13 the texts that apply section 3 are a new revision of the approved files, so they govern only after a Gate 1 verdict on their package commit. Until then the runner keeps the behavior of spec v0.41.

Scope of the Gate 1: SDD-RUN-01.

## 1. The items

| Item | Open items it closes | Texts | Source | Proposed |
|---|---|---|---|---|
| F1. The runner at a pause | spec-debt-DEC-531 (DEC-531), at the package row | spec REQ-RUN-05, REQ-RUN-07, AC-RUN-01; plan section 29 "Mechanism", "Planned migrations" and "Residual risks"; ADR-019 point 4; T-RUN01-01, T-RUN01-02, T-RUN01-03 (tests) | DEC-531 (A); audit H-2, M-1 | the API takes the heartbeat in every state; it records that the runner lives and renews the leases of its held work items, and changes nothing else; at a pause the runner keeps its work items; the screen shows "not heard from" also while the runner is paused or stopped |
| F2. A work item that waits on a request | spec-debt-DEC-532 (DEC-532), at the package row | spec REQ-RUN-07, AC-RUN-01; plan section 29 "Mechanism"; T-RUN01-02, T-RUN01-03 (tests) | DEC-532 (A); audit M-3 | at each tick the runner reads the request; after a grant, a decline, a withdrawal or staleness it ends the item with `agent_request_granted`, `agent_request_declined` or `agent_request_closed` |
| F3. Auto-merge at a stop | spec-debt-DEC-533 (DEC-533), at the package row | spec REQ-MERGE-03, AC-RUN-01; plan section 31 "The agent merge path" item 8 and "Residual risks"; T-RUN01-03 (tests) | DEC-533 (A); audit residual of H-1 and H-2 | when a person stops the work item, or the stop switch is set, while auto-merge is on, the runner turns auto-merge off and reads it back, and makes no other write |
| F4. The Workflows permission of the runner's token | spec-debt-DEC-534 (DEC-534), at the package row; run01-workflows-cyberos is closed by DEC-535 | spec REQ-MERGE-04; plan section 31 "Residual risks" | DEC-534 (B); DEC-535 (Q-A B) | the token of CyberSkill's own runner may hold Workflows write, also on cyberos now, before the read-back of T-MERGE01-18 |

No question is open. DEC-535 answered Q-A of section 5.

## 2. The change

### F1. The runner at a pause (DEC-531)

The problem. While the stop switch is set, or a cap or the shared budget is reached, the API refuses the runner's writes, the heartbeat included (spec REQ-RUN-07, spec.md:916; ADR-019 point 4: "`heartbeat_runner` and `report_work_item` check each write refusal", ADR-019:16). So `heartbeat_runner` renews no lease (0207_runners.sql:627-643), each lease ends after 15 minutes, and `work_item_state` reads the held item queued (0207_runners.sql:284-288). The runner drops the item (runner.mjs:883-884) and later claims it again and runs the coding agent a second time (audit probe P2). A delivered pull request on auto-merge has no watcher. The refused heartbeat also rolls back `last_seen_at`, and `runner_state` puts `stopped` and `paused_at_cap` before `not_heard_from` (0207_runners.sql:274-280), so the screen cannot tell a live runner from a dead one at a pause (REQ-RUN-05; audit M-1, probe P3). The approved text of revision v0.31 section 3 ("The work item keeps its state") and REQ-RUN-07 cannot both hold.

Decision (DEC-531, A). The heartbeat becomes a third write that the API takes in every state of the runner. It records that the runner lives and renews the leases of the work items that the runner holds. It changes nothing else. At a pause the runner keeps its work items until a person stops them or the pause ends, and does no other work for them, except the auto-merge stop of F3 (REQ-MERGE-03). The option text did not name the screen. That the screen shows a runner not heard from for 15 minutes also while it is paused or stopped is an analyst choice for Gate 1 (section 6). The other options of the audit were (b) a held item does not lose its lease while its runner has a write refusal, and (c) the text says that an item returns to the queue after 15 minutes of a pause.

Proposed text.
- spec REQ-RUN-05 (spec.md:914), after "a runner not heard from for 15 minutes is shown as such.": " (SPEC v0.42, revision v0.33, DEC-531) This holds also while the runner is paused at a cap or stopped: the heartbeat records that the runner lives in every state (REQ-RUN-07), and one function decides whether the runner was heard from in the last 15 minutes. The screen then shows that the runner is not heard from, beside the state paused at a cap or stopped."
- spec REQ-RUN-07 (spec.md:916): "refuses its claims and writes (SPEC v0.39, revision v0.30), except two: the spending report of REQ-RUN-04, which the API takes in every state and records, counted or refused; and a spending request" becomes "refuses its claims and writes (SPEC v0.39, revision v0.30), except three (SPEC v0.42, revision v0.33): the spending report of REQ-RUN-04, which the API takes in every state and records, counted or refused; a spending request".
- spec REQ-RUN-07 (spec.md:916): "while it is set the API refuses the runner's writes." becomes "while it is set the API refuses the runner's writes, except the spending report and (SPEC v0.42, revision v0.33) the heartbeat."
- spec REQ-RUN-07 (spec.md:916): "which the API takes while a cap or the shared budget is reached, not while the stop switch is set. [D-077; AC-RUN-01, AC-91]" becomes "which the API takes while a cap or the shared budget is reached, not while the stop switch is set; and (SPEC v0.42, revision v0.33, DEC-531) the heartbeat, which the API takes in every state, the stop switch included. The heartbeat records that the runner lives and renews the leases of the work items that the runner holds, and it changes nothing else. So at a pause the runner keeps its work items, and does no other work for them except the auto-merge stop of REQ-MERGE-03, until a person stops them or the pause ends. [F2 text] [D-077; AC-RUN-01, AC-91]", where "[F2 text] " is the F2 insertion below, followed by one space.
- spec AC-RUN-01 (spec.md:530): "the API refuses the runner's claims and writes (SPEC v0.39, revision v0.30), except two: the spending report of REQ-RUN-04, which the API takes in every state and records, counted or refused; and a spending request" becomes "the API refuses the runner's claims and writes (SPEC v0.39, revision v0.30), except three (SPEC v0.42): the spending report of REQ-RUN-04, which the API takes in every state and records, counted or refused; a spending request".
- spec AC-RUN-01 (spec.md:530), after "which the API takes while a cap or the shared budget is reached, not while the stop switch is set;": " and (SPEC v0.42) the heartbeat, which the API takes in every state; it records that the runner lives and renews the leases of the held work items; at a pause a held work item stays held, does not read queued and is not claimed again, and a runner not heard from for 15 minutes shows as such also while it is paused or stopped;" (then the F2 insertion of AC-RUN-01).
- plan section 29 "Mechanism" (plan.md:745), after "stops a work item while the base branch's `[roles] god` names its login or cannot be read (spec REQ-RUN-02).": " (revision v0.33, DEC-531) `heartbeat_runner` passes the API's runner check in every state of the runner. It sets `last_seen_at` and renews the leases of the work items that the runner holds (their `lease_until` and `updated_at`), and it changes nothing else. At a pause the runner keeps its work items and does no other work for them, except the auto-merge stop of section 31 item 8. `runner_heard_from(runner)` is the one function that decides whether the runner was heard from in the last 15 minutes. `runner_state` and the runner screens call it, and the screens show that the runner is not heard from, beside the state paused at a cap or stopped." (then the F2 insertion of plan section 29).
- plan section 29 "Planned migrations" (plan.md:749), after "`runners.sql` (`runners`, `work_items`, `runner_spend`, `runner_allowances`, `claim_work_item`, `heartbeat`, `may_runner_write`).": " (revision v0.33, DEC-531) `heartbeat_runners.sql`: `heartbeat_runner` without the write refusals, `runner_heard_from`, and `heard_from` in the runner's JSON."
- plan section 29 "Residual risks" (plan.md:753), after "and GitHub does not enforce the rule (as R-72).": " (Revision v0.33) At a pause the runner holds its work items for as long as the pause lasts, so a person stops a work item to free it. A runner whose host is taken over keeps its leases also while it is stopped, until S removes its tokens (R-62)."
- ADR-019 point 4 (ADR-019:16): "(revision v0.30) Two writes pass the API's runner check in other states." becomes "(revision v0.30) Two writes pass the API's runner check in other states ((revision v0.33) and a third, the heartbeat, below)."
- ADR-019 point 4 (ADR-019:16): "`claim_work_item` checks each claim refusal; `heartbeat_runner` and `report_work_item` check each write refusal." becomes "`claim_work_item` checks each claim refusal; `report_work_item` checks each write refusal. (revision v0.33, DEC-531) `heartbeat_runner` checks none. It is a third write that passes the API's runner check, in every state of the runner. It sets `last_seen_at` and renews the leases of the work items that the runner holds in a project where its agent account is a current member (their `lease_until` and `updated_at`), and it changes nothing else. `runner_heard_from(runner)` is true while `last_seen_at` is within the last 15 minutes. `runner_state` calls it, and the runner's JSON carries it as `heard_from`."
- T-RUN01-01 (tasks.md:554), after "whose subject names that runner while a cap or the shared budget is reached (ADR-019 point 4);": " (tasks v0.47, revision v0.33, DEC-531) and for the heartbeat, in every state: a migration `heartbeat_runners.sql` takes the write refusals out of `heartbeat_runner`, which then sets `last_seen_at`, renews the leases of the held work items (`lease_until` and `updated_at`) and changes nothing else; it adds `runner_heard_from`, which `runner_state` calls, and `heard_from` in the runner's JSON; the reader does not refuse the heartbeat route; tests: at the stop switch, at a cap and at the shared budget the heartbeat passes, sets `last_seen_at` and renews the lease, so the held work item does not read queued after 15 minutes and no runner claims it; the heartbeat changes no column other than `runners.last_seen_at` and the `lease_until` and `updated_at` of the held work items; `heard_from` is false after 15 minutes of silence also while the runner is paused or stopped;"
- T-RUN01-02 (tasks.md:555), after "Runner screens: each runner's state, current work and spending against the caps, not heard from after 15 minutes;": " (tasks v0.47, revision v0.33, DEC-531) not heard from also shown beside the state paused at a cap or stopped, when `heard_from` is false;" (then the F2 insertion of T-RUN01-02).
- T-RUN01-03 (tasks.md:556), in the tests, after "a required check or commit status that passes keeps the wait;": " (tasks v0.47, revision v0.33, DEC-531) at the stop switch, at a cap and at the shared budget the runner keeps its held work items, renews their leases by the heartbeat, does no other work for them except the auto-merge stop of F3 and does not claim them again, and after the pause ends it goes on with the same work item;" (then the F2 and F3 insertions of T-RUN01-03).

Closes: spec-debt-DEC-531 at the package row.

### F2. A work item that waits on a request (DEC-532)

The problem. After the runner raises the request that the coding agent asked for, it reports the step `waiting_on_request` (runner.mjs:740-750) and skips the item at each later tick (runner.mjs:885). A grant or a decline changes nothing. The heartbeat renews the lease, so the item stays held and blocks each later heavy work item of the runner (audit M-3, probe P4). Only a person's stop or a restart of the runner ends it.

Decision (DEC-532, A). The item keeps the state waiting on a request. At each tick the runner reads the request. At a grant or a decline it ends the item with a new declared code, and the words of the code tell the person what to do next. The other option was B (the runner ends the item when it raises the request).

Proposed text.
- spec REQ-RUN-07 (spec.md:916), the "[F2 text]" of F1: "(SPEC v0.42, revision v0.33, DEC-532) A work item waiting on a request that the coding agent asked for (a kind other than `dangerous_merge`) stays held. At each tick the runner reads the request. When S grants it, the runner ends the item (state `done`) with the step `agent_request_granted`. When S declines it, the runner ends the item (state `stopped`) with the step `agent_request_declined`. When it is withdrawn or stale, the runner ends the item (state `stopped`) with the step `agent_request_closed`. The words of each step tell the person what to do next."
- spec AC-RUN-01 (spec.md:530), after the F1 insertion of AC-RUN-01: " (SPEC v0.42) a work item waiting on a request that the coding agent asked for (a kind other than `dangerous_merge`) ends with `agent_request_granted` after a grant, `agent_request_declined` after a decline and `agent_request_closed` after a withdrawal or staleness, and a pending request keeps the wait;"
- plan section 29 "Mechanism" (plan.md:745), after the F1 insertion of plan section 29: " (revision v0.33, DEC-532) For a work item waiting on a request that the coding agent asked for (a kind other than `dangerous_merge`), the runner reads the request at each tick and ends the item with `agent_request_granted`, `agent_request_declined` or `agent_request_closed`."
- T-RUN01-02 (tasks.md:555), after the F1 insertion of T-RUN01-02: " (DEC-532) for a request that the coding agent asked for (a kind other than `dangerous_merge`), the words of `agent_request_granted`, `agent_request_declined` and `agent_request_closed`, which tell the person what to do next;"
- T-RUN01-03 (tasks.md:556), after the F1 insertion of T-RUN01-03: " (DEC-532) a work item waiting on a request that the coding agent asked for (a kind other than `dangerous_merge`) ends with `agent_request_granted` (state `done`) after a grant, `agent_request_declined` (state `stopped`) after a decline and `agent_request_closed` (state `stopped`) after a withdrawal or staleness, and then a second heavy work item can be claimed; a pending request keeps the wait; the open pull request stays open with auto-merge off; a work item that waits for S's grant or Stephen's approval of its `dangerous_merge` request (the steps `waiting_grant` and `waiting_approval`) does not end at a grant;"

Closes: spec-debt-DEC-532 at the package row.

### F3. Auto-merge at a stop (DEC-533)

The problem. When a person stops a work item whose pull request has auto-merge on, or while the stop switch is set, auto-merge stays on, and the code host can merge the pull request with no runner that watches it (audit H-1, probe P1; audit H-2). AC-RUN-01 says that the runner "stops at its stop switch before a merge" (spec.md:530), but a merge by auto-merge is not the runner's own act.

Decision (DEC-533, A). In both cases the runner turns auto-merge off and reads it back. This is a write on the code host that the runner makes while stopped, and it makes no other write. After a person's stop, the runner lets the work item go. While the stop switch is set, the runner keeps the work item (DEC-531). After S clears the switch, the runner goes on by the merge path of REQ-MERGE-03.

Proposed text.
- spec REQ-MERGE-03 (spec.md:925), after "A person makes a new work item to retry." and before " The agent never approves": " (SPEC v0.42, revision v0.33, DEC-533) When a person stops the work item, or the stop switch is set, while auto-merge is on, the runner turns auto-merge off and reads it back. It makes no other write then. After a person's stop, it lets the work item go. While the stop switch is set, it keeps the work item (REQ-RUN-07). After S clears the switch, it goes on by this requirement, which turns auto-merge on again only on its own conditions."
- spec AC-RUN-01 (spec.md:530), after "which names the check, when a required check fails while auto-merge is on,": " (SPEC v0.42) turns auto-merge off and reads it back when a person stops the work item or the stop switch is set while auto-merge is on, and makes no other write then,".
- plan section 31 "The agent merge path" item 8 (plan.md:783), after "A person makes a new work item to retry." and before " After Stephen's approval": " (revision v0.33, DEC-533) When a person stops the work item, or the stop switch is set, while auto-merge is on, the runner turns auto-merge off and reads it back, and makes no other write. When the read-back still shows auto-merge on, it tries again at its next tick."
- plan section 31 "Residual risks" (plan.md:795), after "an earlier clean comment decides again (as R-76).": " (Revision v0.33) Between a stop and the runner's next tick, the code host can still merge a pull request on auto-merge." (then the F4 insertion of plan section 31).
- T-RUN01-03 (tasks.md:556), after the F2 insertion of T-RUN01-03: " (DEC-533) when a person stops the work item, or the stop switch is set, while auto-merge is on: auto-merge turned off and read back, and no other write; after a person's stop the work item is let go; after the switch is cleared the merge path goes on; when the read-back still shows auto-merge on, the runner tries again at the next tick;"

Closes: spec-debt-DEC-533 at the package row.

### F4. The Workflows permission of the runner's token (DEC-534, DEC-535)

The problem. DEC-440 took the Workflows permission from the token of cyberskill-agent and left open whether the runner's token keeps Workflows write (open item dec440-runner-workflows). Spec REQ-MERGE-04 (spec.md:926) ends: "The runner's token (REQ-RUN-02) is not decided here (open item dec440-runner-workflows)."

Decision (DEC-534, B). The token of CyberSkill's own runner may hold Workflows write. This agrees with baseline v0.11 D-077 and its v0.10 proposal 7, DEC-432 confirmation 3, spec REQ-RUN-02 ("Workflows write only on CyberSkill's own runner", spec.md:911) and T-RUN01-04. DEC-534 closes dec440-runner-workflows.

Decision (DEC-535, Q-A option B; a GOD act and a security change; overrides of DEC-440, REQ-MERGE-04, plan section 31 item 1 and T-MERGE01-22 for one token, subject e8f03ef95). The runner's token may hold Workflows write also on cyberos now, before the read-back of T-MERGE01-18. DEC-535 sets aside DEC-440 and the REQ-MERGE-04 sentence "Until that read-back, DEC-440 holds" for this one token. What stays: the token of the agent sessions keeps no Workflows permission until T-MERGE01-18; Stephen still commits and pushes each `.github/workflows/` change made outside the runner; a pull request of the runner that changes `.github/` stays dangerous. The risks are in DEC-535. Undo: S removes the Workflows permission from the runner's token and reads it back; the question did not show the undo, so the Gate 1 question asks Stephen to confirm it (section 5).

Proposed text.
- spec REQ-MERGE-04 (spec.md:926): "The runner's token (REQ-RUN-02) is not decided here (open item dec440-runner-workflows)." becomes "(SPEC v0.42, revision v0.33, DEC-534, DEC-535) The token of CyberSkill's own runner (REQ-RUN-02) may hold Workflows write, also on this repository before the read-back of T-MERGE01-18. DEC-440 does not apply to that token. It still applies to the token of the agent sessions until that read-back."
- plan section 31 "A GOD holder acting as Stephen" item 1 (plan.md:813): "(while DEC-440 holds, no token of the account has the Workflows permission)" becomes "(while DEC-440 holds, no token of the account has the Workflows permission, other than the runner's token (REQ-RUN-02; revision v0.33, DEC-535))".
- T-MERGE01-22 (tasks.md:639): "which have no Workflows permission while DEC-440 holds" becomes "which have no Workflows permission while DEC-440 holds ((tasks v0.47, revision v0.33, DEC-535) other than the runner's token, REQ-RUN-02)".
- T-RUN01-04 (the guide): no change. Its words "no workflows permission except on CyberSkill's own runner" (tasks.md:557) already allow it.
- plan section 31 "Residual risks" (plan.md:795), after the F3 insertion of plan section 31: " (Revision v0.33, DEC-534) The token of CyberSkill's own runner may hold Workflows write. So a misled coding agent can make the runner push a workflow that runs with the repository's secrets. The pull request of that change is dangerous and does not merge without S's grant, Stephen's approval and a code owner's approval."

Closes: spec-debt-DEC-534 at the package row. DEC-535 closed run01-workflows-cyberos.

## 3. Changes to the approved subject (applied in the package commit; they govern after its Gate 1 verdict)

| File | Change | Items |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.42. REQ-RUN-05, REQ-RUN-07, AC-RUN-01, REQ-MERGE-03 and REQ-MERGE-04 as section 2 says. One "Decided for SPEC v0.42" paragraph after the "Decided for SPEC v0.41" paragraph (spec.md:623), and one trace row after the trace row of SPEC v0.41 (spec.md:690) | F1 to F4 |
| `sdd/plan/plan.md` | version 0.47; derives_from "SPEC-SDD-001 v0.42 (revision v0.33, DEC-531 to DEC-535)" in place of "SPEC-SDD-001 v0.41 (revision v0.32, DEC-529)". Section 29 "Mechanism", "Planned migrations" and "Residual risks"; section 31 "The agent merge path" item 8 and "Residual risks"; section 31 "A GOD holder acting as Stephen" item 1 | F1 to F4 |
| `sdd/tasks/tasks.md` | version 0.47; derives_from "SPEC-SDD-001 v0.42; PLAN-SDD-001 v0.47 (revision v0.33, DEC-531 to DEC-535)" in place of "SPEC-SDD-001 v0.41; PLAN-SDD-001 v0.46 (revision v0.32, DEC-529)". T-RUN01-01 (text and tests), T-RUN01-02, T-RUN01-03 (tests), T-MERGE01-22; the package row of v0.33 in section 1 after the package row of v0.32 (tasks.md:71) | F1 to F4 |
| `sdd/plan/adr/ADR-019-agent-account-inbox-runner.md` | status line; point 4 | F1 |

One change outside the approved subject goes in the same package pull request: `AGENTS.md` (an agent discipline file, so the pull request is dangerous and merges after Stephen's approval). In the delivery rule (AGENTS.md:67), "Stephen commits and pushes each change under `.github/workflows/`, because the agent account's token has no Workflows permission (DEC-440)." becomes "Stephen commits and pushes each change under `.github/workflows/` made outside the runner, because the token of the agent sessions has no Workflows permission (DEC-440); the token of CyberSkill's own runner may hold it (DEC-535)."

The constitution, the architecture, the baseline and the other ADRs do not change (the constitution does not name the Workflows permission). REQ-RUN-01, REQ-RUN-02, REQ-RUN-03, REQ-RUN-04, REQ-RUN-06, REQ-RUN-08 and REQ-MERGE-05 do not change.

The status line. ADR-019 (ADR-019:4): "points 4 and 5 and Consequences amended in revision v0.31)" becomes "points 4 and 5 and Consequences amended in revision v0.31; point 4 amended in revision v0.33)".

Order at shared anchors. Where two or more items insert at one anchor, the insertions come in the order of section 2: F1, then F2, then F3, then F4. That is:
- spec REQ-RUN-07, before " [D-077; AC-RUN-01, AC-91]": the F1 text, then the F2 text.
- spec AC-RUN-01, after "not while the stop switch is set;": the F1 insertion, then the F2 insertion. The F3 insertion has its own anchor.
- plan section 29 "Mechanism", at the end: F1, then F2.
- plan section 31 "Residual risks", at the end: F3, then F4.
- T-RUN01-02, after "not heard from after 15 minutes;": F1, then F2.
- T-RUN01-03, after "a required check or commit status that passes keeps the wait;": F1, then F2, then F3.

Codes. The new steps of the runner are declared once, in the runner's list of steps and refusal codes in app/cli (MERGE_STEPS, DEC-248 clause 1), each with how the runner reports it and the state of the work item (`report_work_item`, `p_state`):
- `agent_request_granted`: S granted the request that the runner raised for the work item (F2). `report_work_item` with the state `done`. The words: the person carries out the granted act. The pull request of the work item, if one is open, stays open with auto-merge off: a person merges or closes it, or makes a new work item that continues the branch.
- `agent_request_declined`: S declined that request (F2). `report_work_item` with the state `stopped`. The words: the person reads the reason of the decline. The pull request of the work item, if one is open, stays open with auto-merge off: a person closes or merges it, or makes a new work item that continues the branch.
- `agent_request_closed`: that request is withdrawn or stale (F2). `report_work_item` with the state `stopped`. The words: the request closed with no decision. The pull request of the work item, if one is open, stays open with auto-merge off: a person closes or merges it, or makes a new work item that continues the branch.
- `auto_merge_off_at_stop`: the runner turned auto-merge off and read it back because a person stopped the work item or the stop switch is set (F3). The runner writes it to its own log, because the API refuses its report then (the stop switch) or the item is no longer held (a person's stop).
- `auto_merge_still_on`: the read-back after F3 still shows auto-merge on. The runner writes it to its own log and tries again at its next tick.

The codes of the implementer branch impl/run01-04-2026-12-16 (at 3497512ef, not merged). That branch renames the runner step `stopped` (the runner may not write now) to `may_not_write`, and adds `item_not_held`, `item_unreadable`, `worktree_replaced` and `base_update_failed`. The five codes above do not use these names, and this manifest uses no step named `stopped`; the word `stopped` here is the state of a work item. Two texts of that branch meet F3, and the build changes them:
- `item_not_held` says that the runner "lets it go and writes nothing more for it". After a person's stop with auto-merge on, the runner first turns auto-merge off and reads it back (F3, `auto_merge_off_at_stop`), then lets the item go.
- `may_not_write` says that the runner "did not write on the code host". While the stop switch is set and auto-merge is on, the runner turns auto-merge off (F3); that is its only write on the code host then.

The heartbeat (F1) adds no code. Its answer carries the runner's write refusals, so the runner knows that it is paused or stopped.

The proposed paragraph for spec "Decided for SPEC v0.42": "Decided for SPEC v0.42 (revision v0.33, manifest sdd/plan/ops/revision-v0.33.md; DEC-531 to DEC-534, Stephen's answers of 2026-12-16 about 13:47 +07, and DEC-535, his GOD act of about 14:18 +07, as the coordinator reported them; no baseline delta): the API takes the runner's heartbeat in every state, so at a pause the runner keeps its work items, and a runner not heard from shows as such also while it is paused or stopped (REQ-RUN-05, REQ-RUN-07, AC-RUN-01); a work item waiting on a request that the coding agent asked for (a kind other than `dangerous_merge`) ends with `agent_request_granted`, `agent_request_declined` or `agent_request_closed` (REQ-RUN-07, AC-RUN-01); a person's stop and the stop switch turn auto-merge off (REQ-MERGE-03, AC-RUN-01); the token of CyberSkill's own runner may hold Workflows write, also on cyberos before the read-back of T-MERGE01-18, by a GOD override of DEC-440 for that token only (REQ-MERGE-04)."

The proposed trace row: "| DEC-531 to DEC-535 (SPEC v0.42, revision v0.33) | REQ-RUN-05; REQ-RUN-07; REQ-MERGE-03; REQ-MERGE-04; AC-RUN-01; ADR-019 point 4 |".

The proposed package row of tasks section 1: "| v0.33 package: within the approved scope of SDD-RUN-01, the answers on the state audit of T-RUN01-04 (DEC-531 to DEC-535): text and tests of T-RUN01-01 to T-RUN01-03; no new task | manifest sdd/plan/ops/revision-v0.33.md | tasks v0.47 section 1 and section 37 |".

Migration and code changes, in a pull request from impl/first-wave after this Gate 1:
- T-RUN01-01. A new migration with a name that matches the task's Files (`*_runners.sql`): `0210_heartbeat_runners.sql`, because the implementer branch impl/run01-04-2026-12-16 takes 0209 (`0209_runner_state_audit.sql`, which adds `runner_silent_interval()`, `work_item_lease_interval()` and `runner_caps_reached()`, and redefines `runner_state` and `claim_work_item` with them). The new migration builds on those functions. `heartbeat_runner` no longer loops over `runner_write_refusals` (0207_runners.sql:633-636): it sets `last_seen_at`, renews the leases as today (held states, a current member) with `now() + work_item_lease_interval()`, and answers the runner's JSON with its write refusals. A new function `runner_heard_from(r runners)`: `last_seen_at` is not null and is later than `now() - runner_silent_interval()`. `runner_state`, as 0209 defines it, calls it in place of its own test of `last_seen_at`, with the same order of states. `runner_json` adds `heard_from`. `RUNNER_CHECK_EXEMPT` in app/src/app/api/_lib.ts adds `/api/v1/runners/me/heartbeat`. Tests in app/tests/api/runners.test.ts as T-RUN01-01 says.
- T-RUN01-02. The runner screens show "Not heard from" beside "Paused" or "Stopped" when `heard_from` is false (RunnerList.tsx:55-58), and the words of the three request steps (words.ts). Tests in app/tests/ui/runners.test.ts.
- T-RUN01-03. In the tick (runner.mjs:881-885): a held item stays held at a pause, and the runner does not drop it when its lease is renewed; for a held item whose step is `waiting_on_request`, the runner reads its request and ends the item by F2; for a held item that a person stopped, or for each held item while the stop switch is set, the runner turns auto-merge off and reads it back when auto-merge is on (F3). The codes above in MERGE_STEPS. Tests in app/tests/cli/cyberos_runner.test.ts as T-RUN01-03 says.
- F4 changes no code. The operator's guide of T-RUN01-04 names the Workflows permission as tasks.md:557 says; on CyberSkill's own runner it may include cyberos now (DEC-535).
- The guide (docs/guide/runner.md of impl/run01-04-2026-12-16 at 3497512ef, T-RUN01-04). These lines become wrong, and the build corrects them: line 40 ("Until a decision row gives it, CyberSkill's own runner also gets none": wrong already from DEC-534 and DEC-535, so that branch or the build of v0.33 corrects it) and line 41 and line 296 (a push of a change under `.github/workflows/` ends at `deliver_failed`: not on CyberSkill's own runner with the permission), by F4; line 295 and line 300 ("When the runner could not write this code within 15 minutes, the item is queued again instead": a live runner at a pause keeps its lease), by F1; line 305 ("It writes nothing more for the item on the code host": after a person's stop with auto-merge on, it turns auto-merge off first), by F3.

## 4. Readings

R-a. Baseline D-077 and spec REQ-RUN-01 say that the runner "stops at its stop switch before its next push, merge or record write". The reading: a record write is a write of the work's results (progress, evidence, a request, a report). The heartbeat records that the runner lives and renews its leases; it writes no result of the work. Revision v0.30 lets the spending report pass the API's runner check in every state of the runner "because it records money already spent" (ADR-019:16). The heartbeat passes for a like reason: it records a fact, that the runner lives, and writes no result of the work. So F1 needs no baseline delta. Stephen confirms this reading with his Gate 1 verdict.

R-b. Turning auto-merge off (F3) is not a push, a merge or a record write. It stops a merge that the code host would make. So F3 agrees with D-077 and REQ-RUN-01, and needs no baseline delta.

## 5. Questions for Stephen

Q-A (run01-workflows-cyberos, DEC-534). Answered: option B, by Stephen's GOD act DEC-535 (2026-12-16 about 14:18 +07). The question as it was asked follows. The facts:
- The runner works under the agent account (baseline D-075, D-077). In CyberSkill's installation that account is cyberskill-agent (`[roles] agent_account` in sdd/sdd.toml; plan section 29). So the runner's token is a second token of the same account as the token of DEC-440.
- DEC-440: from the merge of SDD-MERGE-01's second pull request, Stephen commits and pushes each change under `.github/workflows/`, because a workflow on an unmerged branch made a passing `review-evidence` check run (R-67, PRG-2991). Spec REQ-MERGE-04: until the read-back of T-MERGE01-18, DEC-440 holds, also while an account holds GOD. T-MERGE01-17 (the probe) and T-MERGE01-18 are not started.
- `[roles] god` lists only Stephen, so the runner may serve cyberos now (REQ-RUN-02 forbids only a repository whose `[roles] god` lists its login).
- A pull request of the runner that changes `.github/` is dangerous: it merges only with S's grant, Stephen's approval and a code owner's approval. But the pushed workflow runs on the push, with the repository's secrets, before any review.

The question: may the token of CyberSkill's own runner hold Workflows on cyberos before the read-back of T-MERGE01-18?
- Option A (recommended): no; on cyberos only from the read-back of T-MERGE01-18, and at once on other repositories. Good: DEC-440 and REQ-MERGE-04 stay as they are; no workflow runs on cyberos that Stephen did not push until the probe shows that GitHub does not count a branch workflow's check run. Bad: until T-MERGE01-18, the runner cannot change the CI of cyberos, and a person pushes those changes.
- Option B: yes, at once. Good: the runner can change the CI of cyberos now. Bad: it sets aside DEC-440 and REQ-MERGE-04 for that token, so it needs a recorded override of Stephen; a misled coding agent can make the runner push a workflow that reads the secrets of cyberos, before the probe of T-MERGE01-17 has run.

Point for the Gate 1 question (DEC-535): the undo of the Workflows permission of the runner's token. S removes the permission and reads it back. The question of Q-A did not show it, so Stephen confirms it with his verdict.

With his Gate 1 verdict Stephen also approves the code names and the analyst's choices of section 6, and the readings of section 4.

## 6. What text cannot settle, and the analyst's choices

- Baseline deltas: none, on the readings of section 4.
- The analyst's choices in the wording, for Gate 1:
  - The code names `agent_request_granted`, `agent_request_declined`, `agent_request_closed`, `auto_merge_off_at_stop` and `auto_merge_still_on` (DEC-532 and DEC-533 leave the names to this revision).
  - The states: `agent_request_granted` takes `done`, because the runner's part ends as planned. `agent_request_declined` and `agent_request_closed` take `stopped`, as the codes of revision v0.31 that end an item without its result do. Audit finding M-2 (which state an ending that is not a success takes) is not answered (section 7). A later answer to it can change these states.
  - A withdrawn or stale request: DEC-532 names only a grant and a decline. A request that is withdrawn or stale is no longer pending and will get no decision, so without a code the item would wait for all time again. The analyst adds `agent_request_closed`.
  - A cap at the end of a request: the API refuses `report_work_item` while a cap or the shared budget is reached. Then the runner keeps the item and the step, and reports it at the first tick at which the API takes the report.
  - The code host at a cap: DEC-533 names a person's stop and the stop switch, not a cap. At a cap `may_runner_write` is false, and the runner checks it before each push and merge (plan section 31 item 8). So it makes no push, a base update included, and no merge (the step `may_not_write` of impl/run01-04-2026-12-16), and auto-merge stays on. The code host can merge a pull request on auto-merge at a cap; that costs no AI money. A report that the API refuses waits as above.
  - The screen (F1): the option text of DEC-531 did not name it. The analyst proposes that the screen shows a runner not heard from for 15 minutes also while it is paused or stopped (REQ-RUN-05, T-RUN01-02), because the heartbeat now makes `last_seen_at` true in every state.
  - The open pull request at the end of F2: when F2 ends a work item, the runner leaves its pull request as it is. Auto-merge is off, because the runner turns it on only in the merge path, which a waiting item has not reached, and no `dangerous_merge` request was raised for it (runner.mjs:737-749). The runner does not close, merge or update the pull request. The words of the three codes tell the person to merge or close it, or to make a new work item that continues the branch.
  - F2 covers only a request that the coding agent asked for (a kind other than `dangerous_merge`). A work item that waits for S's grant or Stephen's approval of its own `dangerous_merge` request (`waiting_grant`, `waiting_approval`) keeps the merge path of REQ-MERGE-03 and does not end at a grant.
  - The read-back after F3: when it still shows auto-merge on, the runner logs `auto_merge_still_on` and tries again at its next tick, while it still sees the stop. F3 does not cover the other ends of a held item while auto-merge is on: a lease that ended, a membership that ended, and a restart of the runner (`item_not_held`, `restarted`). There the runner does not turn auto-merge off.
  - How the runner sees a stop: at each tick it reads each held work item (`GET /api/v1/work-items/:id`) and its own write refusals (the heartbeat's answer). A work item that a person stopped reads `stopped`; the stop switch reads as the refusal `runner_stopped`.
  - The heartbeat route passes the API's runner check (`RUNNER_CHECK_EXEMPT`), as the spending report does. It is still refused for a caller that is not the agent account of a runner, and it still renews no lease of a project that the account left.

## 7. Items reviewed and not included

These findings of the same audit need no answer of Stephen, or are not asked yet. This revision does not include them:
- H-1 (the runner reads the work item only at the start of a tick): a code fix within the approved texts, in T-RUN01-03 (a check before each code-host and API write, and a refusal field from `report_runner_spend`). F3 adds only the part about auto-merge.
- M-2 (an ending that is not a success shows "Done"): the audit says that it needs a decision. It is not asked yet. No text here.
- L-1 to L-8: code and comment fixes, before the next Gate 2 candidate (DEC-408). L-5 (a failed required check on a dangerous pull request) and L-6 (the cause behind `paused_at_cap`) can need text in a later revision.

## 8. Path to governing and the build work (ordered, no dates; DEC-359)

1. Done: Stephen answered Q-A of section 5 with option B (DEC-535, which closes run01-workflows-cyberos).
2. Independent text review rounds of this manifest until none is open at any severity (DEC-408).
3. The analyst writes the approved-text changes of section 3 as the package candidate, with independent review rounds to 0 high, 0 medium and 0 low. The package row closes spec-debt-DEC-531 to spec-debt-DEC-534.
4. The Gate 1 question names the package commit, the scope SDD-RUN-01 and one-person mode with the overrides of DEC-283. Stephen's verdict row closes rev033-gate1.
5. Build, after impl/run01-04-2026-12-16 merges (its 0209 functions and words.ts), in a pull request from impl/first-wave: the migration and code of section 3 in T-RUN01-01, T-RUN01-02 and T-RUN01-03, with their tests. A change of app/cli/runner.mjs or app/cli/runner_merge.mjs is a dangerous pull request (RUNNER_GRANT_FILES), so it merges after Stephen's approval.

## 9. Review history

Candidate 1. Self-review by the analyst of each citation (file and line at 8c6129d31 for the approved texts, at 598bb4c6f for the code), and a check that each quoted anchor occurs once in its file. No independent round has run yet.

Candidate 2. F4 takes variant B after DEC-535, and variant A is removed. The migration of T-RUN01-01 is 0210 and builds on the functions of 0209 of impl/run01-04-2026-12-16. The codes section names the codes of that branch that F3 touches. No independent round has run yet.

Review round 1 of candidate 2 (a0be5c87e): 2 high, 6 medium, 9 low, fixed in candidate 3. H-1: F2 only for a request that the coding agent asked for, and a test that `waiting_grant` and `waiting_approval` do not end at a grant. H-2: the subject of DEC-535's overrides. M-1: the undo, a point for Gate 1. M-2: the open pull request at the end of F2. M-3: the auto-merge stop in F1, and the code host at a cap. M-4: the screen as an analyst choice. M-5: the guide lines that the build corrects. M-6: plan section 31 item 1, T-MERGE01-22 and AGENTS.md. L-1 to L-9: the baseline proposal, three writes, `updated_at`, the reason of revision v0.30, the retry and the uncovered ends, the business summary, `run01-token-workflows`, the build order, and the `agent_request_` names.
