Agent audit - not a human review, not an approval

Head audited: 0d43a92bc5d3f9de4348caa7ce0d91d8a69c1b88 (origin/impl/first-wave, the merge of PR #718). The scope is the diff e1efcaf10..ecea6d891, which is PR #717 (1386466b3, 7ff918d94, ab537e634, 9eb4c7d9d, 31ee04303 and the records commits), read with the whole runner. The worktree is the scratch worktree wt-audit033. I changed no file in it and made no commit.

## What I ran

I read these files:
- app/cli/runner.mjs, runner_merge.mjs and runner.d.mts.
- app/src/app/api/_lib.ts, the routes of runners, heartbeat and requests (including [requestId] and withdrawal), and _runners.ts.
- The functions of migrations 0207 to 0210 in schema.snapshot.sql.
- app/src/app/runners/words.ts, RunnerList.tsx and page.tsx, and app/src/app/inbox/words.ts.
- spec v0.42 REQ-RUN-01 to 08, REQ-MERGE-03 and AC-RUN-01.
- plan v0.47 section 29 and section 31 item 8 and its residual risks.
- tasks rows T-RUN01-01 to 04.
- sdd/plan/ops/revision-v0.33.md, sections F1 to F3 and 6.
- The earlier audit: sdd/records/evidence/run01/state-audit-598bb4c6f-2026-12-16.md.

Tests: I ran each file alone under the heavy lock, and I released the lock after each run.
- tests/api/runners.test.ts: 51 passed.
- tests/ui/runners.test.ts: 16 passed.
- tests/cli/cyberos_runner.test.ts: 116 passed.

Probes: I copied the runner test file to the scratch file audit033-probe/probe033.test.ts, changed its imports to absolute paths and added three probes. The config is vitest.probe.mts in the same folder. Each result is in P1.json, P2.json and P3.json in that folder. In each probe, a restart is a new newRunner() with the same API, code host and config.
- P1. The item is at auto_merge_on. A person stops it while the runner process is down. The restarted runner ticks two times. Result: autoMerge true, no code-host write and no log line. The item reads stopped.
- P2. The item is at auto_merge_on. S sets the stop switch, and then the runner restarts. Result after two ticks: autoMerge true and no code-host write. The item reads working with the progress "[runner:auto_merge_on] ... The runner keeps watching the base branch". Its claimed_by is still the runner, and the heartbeat renews its lease to 15 minutes. The new process holds 0 items, restartChecked is false, and there is no log line.
- P3. A dangerous item waits on the agent's db_push request, and the runner restarts. Result: the item reads done with "[runner:restarted]". Its dangerous_merge request stays pending, and the agent's request stays pending.

## High

H-1. Clauses 3 and 4. REQ-MERGE-03 (SPEC v0.42, DEC-533), plan section 31 item 8 and AC-RUN-01.
- Place: app/cli/runner.mjs:928-937 (reportRestarted) and :1052-1077 (runnerTick); h.pr lives only in memory (:719).
- What is wrong: after a restart, the runner knows only the items in r.held, which is empty. reportRestarted returns at once while the stop switch is set (:929). So no code path finds the pull request of an item that the earlier process held, and auto-merge stays on. Since v0.33, the heartbeat renews the lease of that item for the whole pause (0210 heartbeat_runner). So the item stays held, and the screen shows it as current work that the runner "keeps watching", but no process watches it.
- Why section 6 does not excuse it: section 6 of revision v0.33 excludes the ends of a held item at a restart (item_not_held, restarted). Neither step occurs here, because the item is still held and not reported.
- Failure scenario: S sets the stop switch at 22:00 because the coding agent is wrong. The runner host reboots at 22:10. The required checks pass at 22:20, and the pull request merges by auto-merge while the switch is still set.
- Evidence: probe P2.
- Smallest fix: at each tick, and before the mayWrite gate of reportRestarted, the runner adopts each work item that its runner holds and that this process does not hold. It sets h.pr from host.findPullRequest(repo, branchName(w)). While the stop switch is set, it calls autoMergeOffAtStop(r, h, "the stop switch is set"). Add a test that restarts the runner at the stop switch with auto-merge on.

## Medium

M-1. REQ-MERGE-03 and revision v0.33 section 6 do not say the same thing.
- Place: runner.mjs:928-937 and :1063-1068.
- What is wrong: a person stops the item while the runner process is down. The stopped item is not in HELD_STATES, stop_work_item sets claimed_by to null, and r.held is empty. So the restarted runner never reads the item and never turns auto-merge off. REQ-MERGE-03 covers every person's stop. Section 6 excludes "a restart of the runner". An implementer must guess which text holds.
- Failure scenario: the approver stops the item during a host reboot. The pull request merges later, and the log has no line about it.
- Evidence: probe P1.
- Smallest fix: one of these two.
  - (a) Code: at the first tick, for each stopped work item of the runner's agent account whose branch has an open pull request with auto-merge on, call autoMergeOffAtStop. Skip a branch that a held item uses.
  - (b) Text: add to plan section 31 "Residual risks" that a stop while the runner process is down does not turn auto-merge off.

M-2. The heartbeat and REQ-RUN-07 ("a lease it renews (every minute, expiring after 15)"), and REQ-RUN-05. This code is outside the v0.33 diff, but it is on the heartbeat path that DEC-531 relies on.
- Place: runner.mjs:604 (runReview calls runAgent with no heartbeat interval); compare :760. The comment at runner.mjs:77-78 is wrong.
- What is wrong: only the coding agent's run sends a heartbeat every minute (setInterval). A review session that runs for more than 15 minutes sends none. Then:
  - The lease ends, and the item reads queued (work_item_state).
  - Before it posts the comment, reviewHead calls mayWriteItem (:557). The read shows the item not held, and letGo removes the worktree.
  - In the same tick, claim_work_item gives the same queued item back, because no heavy item is held. The coding agent then runs again, and it spends again.
  - last_seen_at also ages, so a live runner reads not_heard_from.
- Failure scenario: a large diff and a slow AI profile make a 20-minute review. The work item runs a second time, and the first review's spending is lost.
- Smallest fix: start the same setInterval heartbeat around the runAgent call in runReview, as in workOn. Correct the comment at :77. Add a test that holds a review session for longer than the lease.

M-3. REQ-RUN-07 and AC-RUN-01 (SPEC v0.42: "stays held"; "a pending request keeps the wait") against the restart path. No approved text says what a restart does to a waiting item.
- Place: runner.mjs:915 (h.agentRequestId lives only in memory) and :928-937.
- What is wrong: a restart reports a waiting item done with "restarted". The agent's request and the runner's pending dangerous_merge request stay pending, and a grant of either acts on nothing. Revision v0.33 section 6 gives this same reason to withdraw the dangerous_merge request at an end by F2.
- Evidence: probe P3.
- Smallest fix: one of these two.
  - (a) Code: at the first tick, keep a waiting item held, and find its request in raised() by kind and project.
  - (b) Text: say that a restart ends a waiting item with restarted. Before it reports, reportRestarted withdraws the runner's own pending dangerous_merge requests of the item's pull request.

## Low

L-1. Clause 2 (one function decides each derived state).
- Place: runner.mjs:1064-1068 against letGo at :388-399.
- What is wrong: two code paths decide "a person stopped the item: turn auto-merge off, then let the item go". The runnerTick path writes no item_not_held line, and letGo writes one.
- Fix: in runnerTick, set h.notHeld and h.notHeldState from w, and call letGo.

L-2. Clause 4 (each refusal names its state in a code).
- Place: runner.mjs:434 (the request id is unknown), :416 (the pull request merged or closed before the read-back), and :394 and :1089 (a code-host failure at a stop is logged as "failed: ...").
- What is wrong: these log lines have no code. After a code-host failure, the operator cannot tell that auto-merge can still be on.
- Fix: declare codes with via "log" in MERGE_STEPS, or log auto_merge_still_on when the code host fails at a stop.

L-3. A state that can get stuck.
- Place: runner.mjs:434-435 and :1089.
- What is wrong: with no request id, the item waits for all time. The heartbeat renews its lease in every state, so it blocks the heavy slot. A failed read of the request logs a line at each tick with r.say, not with sayText.
- Fix: find the id in raised(), or end the item with a coded step. Log the failure with sayText.

L-4. Clause 4 (every state can be read back).
- Place: runner.mjs:1075; words.ts (the auto_merge_on words).
- What is wrong: at the stop switch, the runner turns auto-merge off, but the API refuses the report. So the item's progress still says "Auto-merge is on ... keeps watching", and a work item screen without the runner's state shows that wrong state.
- Fix: while the runner's state is stopped, the words of auto_merge_on also say that the runner turns auto-merge off at the stop switch.

L-5. The text says more than the code checks.
- Place: words.ts:83-85 and runner_merge.mjs:207-209 ("stays open with auto-merge off").
- What is wrong: endAgentRequest does not read the pull request. A pull request of an earlier work item on the same branch can have auto-merge on. This happens after one of the ends that section 6 excludes, when the agent made no change, so deliver raises the request with no push.
- Fix: before the report, endAgentRequest reads the pull request. When auto-merge is on, it calls autoMergeOffAtStop.

L-6. ASD-STE100: one word for one meaning.
- Place: app/src/app/runners/words.ts:85 ("it is out of date") against app/src/app/inbox/words.ts:27 ("Stale") and MERGE_STEPS ("stale").
- What is wrong: three texts use two words for one request state.
- Fix: use "stale" in words.ts:85, or use the inbox words.

L-7. Clause 2.
- Place: runner.mjs:409-411 (autoMergeOffAtStop), :700-702 (pushBranch), and runner_merge.mjs:371, :382 and :392.
- What is wrong: five places judge "the pull request is open, with auto-merge on".
- Fix: one helper in runner_merge.mjs that each of them calls.

I found no further finding at any severity. The lease renewal for a membership that ended is correct: the heartbeat does not renew it, and the read answers 404, so the runner lets the item go. The other paths that you named also act correctly:
- A cap at the same time as a stop: runner_refusals puts runner_stopped first.
- A request that goes stale: it ends with agent_request_closed.
- A grant between raised() and the withdrawal: the withdrawal answers unchanged.
- A pull request that merges before the read-back: this is handled at :416. When disableAutoMerge throws, the next tick reads the pull request merged and lets the item go.

## The five clauses

1. Declared once: met. The new codes are in MERGE_STEPS. AGENT_REQUEST_ENDS and REQUEST_STATE are tied to REQUEST_STATES by a test. heard_from is declared in SQL and in _runners.ts. The miss in the words is L-6.
2. One function for each derived state: met for heard_from. runner_heard_from is called by runner_state and runner_json, and the screen does not compute it. Misses: L-1 and L-7.
3. Checked again before each write: met for the new writes. The withdrawal and the report go through mayWriteItem, disableAutoMerge reads the pull request first, and the database checks the heartbeat (runner_of_actor and is_current_member). Misses: H-1, M-1, M-2 and M-3, where a restart or a long review loses the state.
4. Each refusal names its state in a code: mostly met. Misses: L-2, L-3 and L-4.
5. Client actions disabled with the state named: v0.33 adds no client action. The new screen words are correct. No finding.

## The four standards of AGENTS.md (DEC-409)

1. State rule. The findings above cover it. v0.33 makes the user, developer and agent experience better: a pause no longer loses work, a waiting item ends, and a stop turns auto-merge off. It makes the experience worse in one place: after a restart at a pause, the heartbeat keeps an item held that no process watches (H-1).
2. Review loop. I list every finding, the lows included. Each low must be fixed before the next Gate 2 candidate (DEC-408).
3. Batching. PR #717 is one package (SDD-RUN-01 v0.33) on one branch (impl/run01-v033-2026-12-16) in one pull request. Each task commit starts with its id (T-RUN01-01, -02, -03), and the records commits are apart. No finding.
4. ASD-STE100. L-6. I did not see another miss in the new comments and words.

## Danger and Gate 2

governed_paths.dangerous_changes('.', 'e1efcaf10', 'ecea6d891') gives three findings:
- discipline: AGENTS.md
- grant-file: app/cli/runner.mjs
- grant-file: app/cli/runner_merge.mjs

So PR #717 was dangerous. A fix of H-1, M-1, M-2, M-3, L-1 to L-5 or L-7 changes app/cli/runner.mjs or app/cli/runner_merge.mjs. Such a pull request is dangerous, and it merges only after Stephen's approval.

T-RUN01-04 needs H-1, M-1, M-2 and M-3 fixed before Gate 2. M-1 and M-3 can be closed by a text decision in place of code.

Counts: 1 high, 3 medium, 7 low (11 findings).

State audit (agent, not human) - head 0d43a92bc5d3f9de4348caa7ce0d91d8a69c1b88: 1 high, 3 medium, 7 low

## Record

The analyst session of 2026-12-17 (Claude) copied this report from the auditor's final message of 2026-12-16 to this file, for the Gate 2 manifest of SDD-RUN-01. It removed only the local scratch paths, and the first line takes the heading form of the earlier audit record; the auditor wrote "Agent audit. This is not a human review and not an approval." The probe files were in a scratch folder and are not stored. The findings and the counts are as the auditor wrote them. The progress rows PRG-4118 and PRG-4138 to PRG-4141 give the counts and the fixes.

## Fixes

All fixes merged in PR #719 (merge commit ec4423f24b86cadb0e56390a8b7f25fe0d019b50).

- H-1, M-2, L-1, L-2, L-5 and L-7: code in 85bc857dd (T-RUN01-03, PRG-4140, PRG-4141).
- M-1: answer (a), code in 85bc857dd: the start scan by the runner's own agent account. Revision v0.34 (DEC-538) approves the start scan.
- M-3: withdrawal of the runner's own pending dangerous_merge requests before the restarted report, in 85bc857dd. Revision v0.34 (DEC-538) approves the restart path (adoption, auto-merge off) and agent_request_unknown.
- L-3: the request lookup and agent_request_unknown in 85bc857dd (T-RUN01-03); the words of agent_request_unknown in 80f65993e (T-RUN01-02, PRG-4138, PRG-4139).
- L-4 and L-6: the screen words in 80f65993e (T-RUN01-02).
- Review rounds of the fixes, by an independent agent reviewer: round 1 at d8ccaf3af (2 high, 3 medium, 6 low), fixed in 3405e946d and 9633dd52c (PRG-4143, PRG-4144); round 2 at 1196a9cd6, fixed in 02ea9504f (PRG-4149, PRG-4151); round 3 at 292ee0ce3, fixed in d393a88b3 (PRG-4158, PRG-4159); round 4 at 3d3e212a7 (0 high, 0 medium, 3 low), fixed in bed230bca (PRG-4161). The CI fixes of PR #719 are ffa8f3016, ddb71dd87 (PRG-4168, PRG-4169) and the review fix ae7121bab (PRG-4171).
- The agent review comments on PR #719: issuecomment-7778016133 and issuecomment-7779151716.

Open findings of this audit after PR #719: none.
