Agent audit - not a human review, not an approval

Commit audited: 598bb4c6f7edea62d4bd474c630549b78510e832 (branch impl/run01-v032-2026-12-16, the merge of impl/first-wave after PR #713), in the scratch worktree wt-run01e. I changed no file in the worktree. During the audit, two commits came on top: c9af888fd (docs/guide/runner.md and docs/guide/README.md) and 590d50b21 (sdd/records/progress.md). They change no file that this audit covers, so the findings hold also for 590d50b21d23285739e3923524b143cdf183476a. I did not audit the guide.

Subject: task T-RUN01-04 (sdd/tasks/tasks.md line 557, package SDD-RUN-01), the state audit part. The audit measures these parts against the five clauses of DEC-248 (sdd/records/decisions.md line 268; AGENTS.md, "State rule"): the work item and its states, the runner and its derived state, the steps and stop codes of MERGE_STEPS, the caps (daily, monthly, the allowances and the shared AI budget), the stop switch, and the spending request at a cap. It also gives the effect on the user, developer and agent experience (UX, DX, AX).

## What I ran

Files read:
- AGENTS.md (state rule) and the form of sdd/records/evidence/god/god02-audit-2026-12-07/audit-559f57523.md and sdd/records/evidence/state02/t01-routes.md.
- sdd/tasks/tasks.md rows T-RUN01-01 to T-RUN01-04.
- spec.md REQ-RUN-01 to REQ-RUN-08 (lines 910 to 917), AC-RUN-01 and AC-91 (lines 530 and 532).
- sdd/plan/ops/revision-v0.31.md section 3 "Codes" (lines 220 to 226) and revision-v0.32.md.
- app/supabase/migrations/0207_runners.sql and 0208_runner_stopped_runners.sql, in full.
- app/cli/runner.mjs, runner_merge.mjs and runner.d.mts, in full; runner_isolation.mjs and runner_github.mjs for the codes only.
- app/src/domain/agents.ts (the runner and request declarations), app/src/domain/god.ts (the runner's operations and GOD_DECLARED_EXCEPTIONS.runnerCheck), app/src/app/api/_lib.ts (runnerWriteGuard).
- The routes under app/src/app/api/v1/runners and app/src/app/api/v1/work-items, and _runners.ts.
- app/src/app/runners (page.tsx, RunnerList.tsx, words.ts).
- The tests tests/api/runners.test.ts, tests/api/work_items.test.ts, tests/ui/runners.test.ts, tests/cli/cyberos_runner.test.ts and tests/agents_declaration.test.ts.

Tests (PGlite, each file alone, under the heavy lock):
- tests/api/runners.test.ts: 44 passed.
- tests/api/work_items.test.ts: 13 passed.
- tests/ui/runners.test.ts: 12 passed.
- tests/cli/cyberos_runner.test.ts: 86 passed.

Probes: I copied tests/cli/cyberos_runner.test.ts to scratchpad/run01-audit-probe/run01_probe.test.ts, with absolute imports, and added five probes. A vitest config in the same folder runs it with the worktree's node_modules. The probe file is not in the worktree. The results are in scratchpad/run01-audit-probe/results.txt.
- P1. A person stops the work item (stop_work_item) after the coding agent's first spending report. Result: the runner pushed the branch, opened the pull request, ran the review session and posted its comment, and submitted the evidence (1 delivery). Then its report failed with agent:lease_lost, and the outcome is "failed". The work item is stopped, with the progress "[runner:working]".
- P2. S sets the stop switch during the agent's run. The heartbeat is refused (agent:runner_stopped), and last_seen_at does not change. The lease ends (15 minutes, done in the probe by an update of lease_until): the work item reads queued. S clears the switch. Result: at the next tick the runner drops its held item, claims the same work item again, runs the coding agent again (6 spending rows in place of 2) and reaches waiting_checks.
- P3. A runner at its daily cap. Result: the heartbeat is refused (agent:runner_cap_reached). With last_seen_at 3 hours old, runner_state is paused_at_cap, not not_heard_from.
- P4. The coding agent asks for a db_push request, and S grants it. Result: after two more ticks the work item is still waiting_on_request and held. A second heavy work item stays queued.
- P5. capRequest with a cap of 0.1, an allowance of 0.2 and day spending of 0.3. Result: capRequest gives no code, raises no request and writes no log line. The database says that the cap is reached (0.3 >= 0.1 + 0.2 is true in numeric).

## High

H-1. Clause 3 (a rule checked when a record is written is checked again where the record is used).
Place: app/cli/runner.mjs:599-622 (runWorkItem runs the agent and then calls deliver), :661-753 (deliver), :554-566 (pushBranch), :415-440 (reviewHead); the only read of the work item is at :881-884, at the start of a tick.
What is wrong: the runner reads the work item's state only at the start of a tick. A claim, the agent's run, the delivery and the first merge step all happen in one tick. A person stops the work item during the agent's run. The runner then still pushes, opens the pull request, runs a review session that spends, submits the evidence and raises the requests. mergeStep runs before the report that fails, so it also turns on auto-merge when the review is clean and the records check passed. The pull request can then merge with no runner that watches it. The server does not stop this: report_runner_spend counts spending for a work item that is not held (0207_runners.sql:700), and the code-host writes do not go through the API.
Failure scenario: an approver sees a wrong instruction and stops the work item. Ten minutes later the change is on the code host with auto-merge on, and the evidence is in the package.
Evidence: probe P1 (push, open, comment, 1 delivery, then agent:lease_lost). No test in cyberos_runner.test.ts stops a work item during the run.
Proposed fix:
- Add one function in runner.mjs, holdsItem(r, h): it reads GET /api/v1/work-items/:id and is true only when claimed_by is the runner and the state is in HELD_STATES.
- Call it with mayWrite before each code-host write and each API write of deliver, pushBranch, reviewHead, updateBranch and mergeStep (pass it as the mayWrite of mergeStep). When it is false, call finish and write nothing.
- In onSpend, end the agent when the item is not held, so the agent stops at its next model call.
- In report_runner_spend, answer a refusal field (agent:lease_lost) when p_work_item is not held by the runner. Keep the record, as REQ-RUN-04 takes the report in every state.
- Add a test: stop_work_item after the first spending report; no push, no pull request, no evidence, no auto-merge.

H-2. Clauses 3 and 4, and the approved text of revision v0.31 section 3 "Codes" (revision-v0.31.md:223: "The work item keeps its state") and REQ-RUN-03 ("Reaching either cap pauses the runner").
Place: 0207_runners.sql:627-643 (heartbeat_runner refuses at each write refusal, so it renews no lease); 0207_runners.sql:284-288 (work_item_state reads a held item queued when its lease ended); runner.mjs:883-884 (the runner drops an item that reads queued); runner_merge.mjs:49-50 and runner.mjs:780-781 (comments that say the work item keeps its state).
What is wrong: while the stop switch is set or a cap or the shared budget is reached, the API refuses the heartbeat, as REQ-RUN-07 says for each write. So each lease ends after 15 minutes. The work item then reads queued. The runner drops it and deletes its worktree, and claims it again after S clears the switch or grants an allowance. So the result of one pause depends on how fast S acts. Within 15 minutes, the item ends done with [runner:agent_stopped] (test cyberos_runner.test.ts:434-449). After 15 minutes, the runner runs the coding agent again on the same item (probe P2). A delivered item (auto_merge_on, waiting_grant, waiting_checks) is dropped too, so nobody watches its pull request for required_check_failed or a moved base, and a second claim runs the agent again on top of the runner's branch. REQ-RUN-07 (the API refuses each write except two) and revision v0.31 (the work item keeps its state) cannot both hold.
Failure scenario: a runner reaches its daily cap at 18:00 UTC with a pull request on auto-merge. S grants the allowance the next morning. The pull request failed a required check at night and stays open with auto-merge on. The runner claims the same work item again and runs the coding agent a second time.
Evidence: probe P2 (heartbeat refused, last_seen_at unchanged, lapsed item queued, the same item claimed again, 6 spending rows).
Proposed fix: this needs a decision, because two approved texts disagree (DEC-328 stop).
- Option (a), recommended: the heartbeat is a third write that the API takes in every state. It records last_seen_at and renews the leases of the held items. It changes nothing else. Spec REQ-RUN-07, AC-RUN-01, ADR-019 point 4, RUNNER_CHECK_EXEMPT and heartbeat_runner change; a revision carries it.
- Option (b): work_item_state does not end a lease while the holding runner has a write refusal, and claim_work_item does not take such an item. The heartbeat stays refused.
- Option (c): keep the code, and change the revision v0.31 text and the comments to say that an item returns to the queue after 15 minutes of a pause. The runner then reports nothing at a pause, and a person decides each re-run.

## Medium

M-1. Clause 4 (every state can be read back) and REQ-RUN-05 ("a runner not heard from for 15 minutes is shown as such").
Place: 0207_runners.sql:274-280 (runner_state puts stopped and paused_at_cap before not_heard_from); 0207_runners.sql:633-638 (the refused heartbeat rolls back last_seen_at); app/src/app/runners/RunnerList.tsx:55-58.
What is wrong: at a write refusal, the server cannot tell a live runner from a dead one. A live runner calls the heartbeat each minute, but the refusal rolls back last_seen_at. So the screen shows "Last heard from: 3 hours ago" for a live runner. A dead runner at a cap or with its stop switch set shows "Paused" or "Stopped", never "Not heard from". S grants an allowance or clears the switch and does not know whether a runner will use it.
Evidence: probe P2 (last_seen_at unchanged after the refused heartbeat) and probe P3 (paused_at_cap with last_seen_at 3 hours old).
Proposed fix: with option (a) of H-2, the heartbeat records last_seen_at in every state. Add one function runner_heard_from(r) (last_seen_at within the silent time). runner_state calls it, and runner_json returns it as heard_from. The screen shows "Not heard from for 15 minutes or more" beside "Paused" or "Stopped" when heard_from is false. A test ties both.

M-2. Clause 4 (a state is read back as a code, not as prose). An implementer had to guess the state of an ending that is not a success.
Place: app/cli/runner_merge.mjs:55-93 (MERGE_STEPS: done true and no stops for failed, restarted, no_repository, not_started, agent_stopped, agent_failed, no_change, pr_closed, deliver_failed, closed, review_findings, review_failed, base_changed and open_only); runner.mjs:310 (stateOf); app/src/app/runners/words.ts:21; RunnerList.tsx:175-177.
What is wrong: the runner reports each of these endings with the work item state done. The screen then says "Done" for an item that failed, an item whose review found findings and an item whose agent the runner stopped. The ending is only the first word of the progress text ("[runner:failed] ..."). An agent or a script must parse prose to know the ending. Revision v0.31 names the state stopped for four codes only, and no approved text says which state the other endings take.
Failure scenario: an approver scans the work item list, sees "Done" for each item and does not make a new work item for the one whose review found findings.
Evidence: cyberos_runner.test.ts:446-449 (agent_stopped gives done) and :492-496 (review_findings gives done).
Proposed fix: this needs a decision.
- Option (a): add an outcome column to work_items, written by report_work_item from a declared list (the MERGE_STEPS keys, tested equal), returned by work_item_json, and worded by the screen ("Done: the review found findings").
- Option (b): report each ending that is not a success with the state stopped, and keep done for merged, open_only and no_change. The list of codes with the state stopped then grows in the next revision.

M-3. Clause 4 and UX. An implementer had to guess what follows a decision on the agent's request.
Place: app/cli/runner.mjs:885 (a held item whose step is waiting_on_request is skipped at each tick); runner.mjs:740-750; runner_merge.mjs:68; words.ts:20.
What is wrong: after the runner raises the request that the coding agent asked for, the work item has no way out. A grant or a decline changes nothing. The heartbeat renews its lease each minute, so the item stays held and blocks each later heavy work item of the runner. Only a person's stop, or a restart of the runner ("restarted", done), ends it. The screen says "Waiting on a request". A person who grants the request expects the work to go on.
Evidence: probe P4 (after the grant: still waiting_on_request and held; the second heavy item stays queued).
Proposed fix: this needs a decision.
- Option (a): at each tick the runner reads the item's request with raised(). When the request is granted or declined, it reports the item done with a declared code (request_granted or request_declined) and lets the item go.
- Option (b): the runner ends the item when it raises the request (a code that says "a person makes a new work item after the decision"), so no item waits held.
- Both options: the screen words say what a person does next.

## Low

L-1. Clause 2 (one function for a derived state).
Place: 0207_runners.sql:235-236 (runner_refusals), :708-709 (report_runner_spend), app/cli/runner.mjs:804-805 (capRequest).
What is wrong: "a cap is reached" is computed in three places. The third is in JavaScript floating point and also decides the period. The server does not give the period that is reached.
Evidence: probe P5 (the runner raises no request and writes no log line; the database says that the cap is reached).
Proposed fix: add one SQL function runner_caps_reached(r) that gives {day, month}. runner_refusals and report_runner_spend call it, and runner_spending returns its two values. capRequest reads them and computes nothing.

L-2. Clause 4.
Place: 0208_runner_stopped_runners.sql:37-42 (report_work_item, agent:lease_lost).
What is wrong: one code names four states: the lease ended, a person stopped the item, the item is done, or the agent account is no longer a member of the project. The runner and a screen cannot tell a person's stop from a lease end. The fix of H-1 needs that difference.
Proposed fix: the answer also carries the item's state from work_item_state and whether the account is a current member, as fields. The code stays.

L-3. Clause 1 (declared once, and each layer imports the declaration or is tested against it).
Place:
- The 15 minutes are literals in runner_state (0207_runners.sql:278), claim_work_item (:617), heartbeat_runner (:640) and report_work_item (0208_runner_stopped_runners.sql:47). runners_view returns a literal 15 (0207_runners.sql:749). The test (tests/api/runners.test.ts:108-111) compares only the view's literal.
- HEARTBEAT_MS (runner.mjs:79) is not tested against WORK_ITEM_HEARTBEAT_SECONDS.
- The causes of a refused spending report are a SQL check (0207_runners.sql:156) and a TypeScript union (_runners.ts:38). agents.ts does not declare them, and no test ties them.
- The request states "pending", "declined" and "granted" are literals in runner.mjs:814-815 and runner_merge.mjs:246. No test ties them to REQUEST_STATES.
- report_work_item's list of states (0208_runner_stopped_runners.sql:26) is not compared with WORK_ITEM_REPORT_STATES. tests/api/work_items.test.ts:73 checks only that each reported state is a work item state. No transitions of a work item are declared.
Proposed fix: one SQL function each for the silent time and the lease, called everywhere and returned by the view; a declaration RUNNER_SPEND_REFUSED_CAUSES in agents.ts, tested equal to the constraint; tests that tie HEARTBEAT_MS and the request state literals to agents.ts; a test that sends each state to report_work_item and expects success only for WORK_ITEM_REPORT_STATES.

L-4. Clause 1 and clause 4.
Place: runner.mjs:101, :112, :182, :574, :612, :396, :947, :263, :272, :121; runner_merge.mjs:55-101.
What is wrong: revision v0.31 says that the runner's step and refusal codes are declared once, in MERGE_STEPS. These codes of the runner are not there: no_credential, no_runner, no_token, bad_config, no_login, git_failed, bad_work_item, agent_not_started, agent_not_ended, runner:spend_unreadable, runner:agent_not_started and runner:unreadable. Also mayWrite and RunnerError put a server code inside a runner code, so the log says "[runner:agent:runner_stopped]" (probes P2 and P3).
Proposed fix: declare these codes in MERGE_STEPS with via "exit" or "log", or in one list beside it that a test checks. Give a server code as it is, not inside "runner:".

L-5. Clause 4.
Place: runner_merge.mjs:270-271 and :382 (checksPass for a dangerous pull request); runner_merge.mjs:352.
What is wrong: a required check that failed on a dangerous pull request keeps the step waiting_checks for all time. The item reads working with "The runner waits for the required checks to pass", while the runner can read the failure. Revision v0.32 limits required_check_failed to auto-merge, so this needs a revision. At :352 the runner throws an Error with no code when the read-back still shows auto-merge on. Then no report is written, and the error repeats at each tick.
Proposed fix: at the next revision, extend required_check_failed (or a new code) to a dangerous pull request. At :352, give the coded step not_pushed with a why, as :347 does.

L-6. Clause 4 and AX; spec debt.
Place: 0207_runners.sql:277; agents.ts:100-102.
What is wrong: runner_state gives paused_at_cap also for agent:runner_profile_not_enabled and agent:runner_caps_unset, which are not caps. REQ-RUN-05 names the state "paused at a cap". agents.ts documents the mapping, and the screen names the cause in the line "Why:". An agent that reads only the state reads a cap.
Proposed fix: record the mapping as spec debt for the next revision of REQ-RUN-05, or let the AX read the refusal: the API comment of GET /api/v1/runners says that the state paused_at_cap needs the refusal to read its cause.

L-7. Clause 3.
Place: 0207_runners.sql:502-505 (create_work_item).
What is wrong: create_work_item checks that the agent account has the purpose agent and is a member of the project. It does not check that the account is current (not retired). claim_work_item checks it (runner_of_actor, :552). So the API takes a work item that no runner can ever claim, and it stays queued. The screen's form lists only accounts that are not retired, so only an API caller meets this.
Proposed fix: create_work_item also requires agent_account_current(p_agent_account), with the existing code core:input_shape or core:identity_retired.

L-8. ASD-STE100 and wrong comments.
Place: 0207_runners.sql:64-66; runner_merge.mjs:93, :85, :49-50; runner.mjs:780-781.
What is wrong:
- 0207:65 ends with the word "A", and the sentence goes on in the next line.
- The step "stopped" (the runner may not write now) uses the word of the work item state stopped and of the runner state stopped for a third meaning.
- The text of head_moved says "writes nothing", but the runner writes a report for it.
- runner_merge.mjs:49-50 and runner.mjs:780-781 say that the work item keeps its state at a cap. This is not true after 15 minutes (H-2).
Proposed fix: rewrite the comment of 0207:62-72 in short sentences. Give the step a new name, for example may_not_write. Say "writes nothing on the code host". Correct the two comments with the decision of H-2.

## The four standards of AGENTS.md (DEC-409)

1. State rule. The findings above cover it. The runner contract improves the user, developer and agent experience in most parts: one declaration of the states, one function for the runner's state and the write refusal, and refusals with codes. It makes the experience worse in four places: H-1 (a person's stop does not stop the work), H-2 (the result of a pause depends on time), M-2 (the screen says "Done" for a failure) and M-3 (an item waits for all time).
2. Review loop. I list every finding, the lows included. Each low must be fixed before the next Gate 2 candidate (DEC-408).
3. Batching. This is an audit of one merged head, not of a diff. I did not check the batching. No finding.
4. ASD-STE100. See L-8. I did not check the other text line by line.

The head audited is not a pull request, so governed_paths.dangerous_changes() does not apply to the audit. A fix of H-1, H-2, M-2, M-3, L-1, L-4, L-5 or L-8 changes app/cli/runner.mjs or app/cli/runner_merge.mjs, which are in RUNNER_GRANT_FILES (sdd/tools/governed_paths.py:469). Such a pull request is dangerous and merges only after Stephen's approval.

Counts: 2 high, 3 medium, 8 low (13 findings).

## Closing: the five clauses

1. Declared once: mostly met. agents.ts declares the work item states, the runner states, the runner refusals and the codes, and tests tie them to the database constraint, runner_state and the screen words. MERGE_STEPS declares the runner's steps, and a test checks the codes with the state stopped. Gaps: L-3 and L-4.
2. One function for a derived state: met for the runner's state (runner_state), the work item's state (work_item_state), the claim refusal (runner_refusal) and the write refusal (runner_write_refusal, may_runner_write). The API reader, the functions, the views and the runner read them. Not met for "a cap is reached" (L-1).
3. The same guard for every writer, checked again where the record is used: met in the database. Each writer of work_items goes through one function, and report_work_item checks the claim again. Not met in the runner, which uses the work item's state from the start of a tick (H-1). Not met for a pause longer than the lease (H-2). Gap: L-7.
4. Read back: met for the runner's state, its refusals, its spending and the refused reports, which the screen loads from the server each time. Not met for liveness at a pause (M-1), the ending of a work item (M-2), the way out of waiting_on_request (M-3), and the four states in agent:lease_lost (L-2). Gaps: L-5 and L-6.
5. Shared action hook: met. RunnerList, RunnerSet, WorkItemForm and WorkItemList send each action as run({url, body}) through useAction: busy until settled, one request id for each intent, the failure announced, and "unchanged" worded with the state from the server. The stop control is hidden while the switch is set, and the screen names that state. Only S gets the clear control.

UX, DX and AX: a person reads the runner's state, its cause and its spending against its caps, and the controls follow the state. A developer has one declaration and one function for each state, with tests. An agent gets codes on each refusal. The four places in item 1 of the standards above make the experience worse, and H-1 and H-2 can let work land or run again with no person's choice.

## Verification

Independent verifiers tried to refute each finding of medium or higher, and two of the lows. These are their results:

- H-1: confirmed. The fix is in the runner: before each code-host write and each API write of deliver, reviewHead, updateBranch and mergeStep, the runner reads the work item again where it reads mayWrite. In its spending report handler, it ends the agent when it no longer holds the item. The API answers do not change for H-1. DEC-248 clause 3 and the contract comment at runner.mjs:882 settle it.
- H-2: the behaviour is confirmed. The text finding is partly confirmed.
- M-1: confirmed.
- M-2: partly confirmed. The smallest fix needs no text change: the screen words map the leading `[runner:<code>]` of the progress to plain words beside the state, and a test ties the map to the MERGE_STEPS keys.
- M-3: confirmed.
- L-5: confirmed. Only the part at runner_merge.mjs:352 (an Error with no code) is fixed now. The failed required check of a dangerous pull request waits for a revision.
- L-7: refuted. No fix.

These findings wait for the owner's revision v0.33, because each needs a change of approved text: H-2 and M-1 (the heartbeat in every state), M-3 (the way out of waiting_on_request), the part of L-5 for a dangerous pull request, and the two comments of L-8 that say that the work item keeps its state at a cap (runner_merge.mjs and runner.mjs). L-6 stays spec debt for REQ-RUN-05; the API comment now says how to read the cause.

## Files and checks of the fixes

These lists were in the progress rows PRG-4048 and PRG-4049. They moved here to keep each row at 400 characters or less (review L-1 of 3497512ef).

- Files of fb3f36512 and e3ba2b984: app/cli (runner.mjs, runner_merge.mjs and their .d.mts files), app/supabase/migrations/0209_runner_state_audit.sql, app/supabase/schema.snapshot.sql, app/src (domain/errors.ts, domain/agents.ts, domain/export.ts, app/api/_lib.ts, app/api/v1/runners/_runners.ts, the runners and report routes, app/runners/words.ts, RunnerList.tsx), app/tests, docs/guide/runner.md and this record.
- Deviations: some files are outside the Files of T-RUN01-04 (files of T-RUN01-01 to T-RUN01-03). The schema snapshot is in its own commit, because amend is not allowed. The findings that need approved text wait (PRG-4050). The comment of migration 0207 is restated in 0209, because an applied migration keeps its bytes.
- Checks of fb3f36512: vitest cli/cyberos_runner 94 (86 before, 8 new), api/runners 46, api/work_items 15, ui/runners with ui/plain_language 32, api/errors 8, api/refusal_reason 10, agents_declaration 6, god_declaration 39, source 9, keys_scan 17, logical_export 32 and 1 skipped, god_carried 9, keys_export_denylist 29, privileges 15, readonly_checks 7. schema:check current (209 migrations), tsc 0, eslint 0 on the changed files, sdd_docs --check 0.
- Review of 3497512ef (0 high, 4 medium, 6 low), fixed in 519be7f44: the hold read before auto-merge off (M-1); a failed item read does not end the agent, and the writes stay closed (M-2); the agent's progress starts with "[agent] " (M-3); tests for a failed read after the agent and during it (M-4); shorter rows (L-1); the update tries start again after a push (L-2); texts (L-3, L-4); three more tests (L-5); shorter sentences (L-6). Checks: cli/cyberos_runner 99, api/runners 46, api/work_items 15, ui/runners 14, ui/plain_language 18, ui/wording 8, tsc 0, eslint 0, schema:check current, sdd_docs --check 0.
