---
id: REV-SDD-031
title: Revision v0.31 - change manifest (the open points of the reference runner of SDD-RUN-01, T-RUN01-03)
date: 2026-12-15
status: draft, candidate 1, for independent review and then Gate 1. Stephen answered four of the points on 2026-12-15 (DEC-522 to DEC-525). Section 2 gives the exact wording of each change. One question stays for Gate 1 (G1, section 5). None of the approved files is changed by this candidate.
derives_from: DEC-522 to DEC-525 (Stephen's answers to Q5, Q1, Q3 and Q4 of the T-RUN01-03 questions draft); the lane rows PRG-3938 to PRG-3944 and the code at 43b99845d of impl/run01-runner-2026-12-15 (app/cli/runner.mjs, runner_github.mjs, runner_merge.mjs; migration 0207_runners.sql, a lane number); the routes under app/src/app/api, app/src/domain/modules.ts, app/src/ui/load.ts and the function `package_view` of app/supabase/schema.snapshot.sql at 1a44554d9 (origin/impl/first-wave); spec v0.39, plan v0.44, tasks v0.44, ADR-007 and ADR-019 (Gate 1 DEC-517); baseline v0.11 (DEC-509: D-077, D-078, R-62, R-70, R-71, R-76)
owner: Stephen Cheng (answers, Gate 1); Claude (analyst, draft)
branch: analyst/run01-v031-2026-12-15
---

# Revision v0.31 - the open points of the reference runner

This branch is made from origin/impl/first-wave at 1a44554d9 (the merge of PR #708). Its rows are provisional until the merge slot (DEC-178). The lane branches that this manifest cites are not merged: impl/run01-2026-12-14 (PR #709) and impl/run01-runner-2026-12-15 (not pushed as a pull request). Their PRG ids overlap with each other and with the rows of this branch, and each lane takes its numbers at merge. So this manifest names a lane row by its lane branch and its id on that branch. It cites the code of a lane at the committed head 43b99845d, never at a working tree. Line numbers of the approved texts are at 1a44554d9.

## 0. Id, versions and what governs until Gate 1

The id is REV-SDD-031 and the version is v0.31. This revision states four answers of Stephen (DEC-522 to DEC-525), one analyst proposal for Gate 1 (G1) and three readings of the approved texts. It adds no baseline decision: DEC-525 confirms that "its own tokens" of baseline D-077 includes the runner's own signing key, and the other changes stay within D-077, D-078 and v0.9 proposal 7 (section 6). It does not change the constitution. The texts it would make are spec v0.40, plan v0.45 and tasks v0.45, with ADR-007 and ADR-019 amended. Constitution v0.16 (adopted by DEC-511) stays.

Until Stephen approves this package at Gate 1, nothing changes. Spec v0.39, plan v0.44, tasks v0.44 and the ADRs as revision v0.30 left them govern (Gate 1 DEC-517). The run01 lanes keep the readings that their rows record, with the open items that those rows name.

Scope of the Gate 1: SDD-RUN-01.

## 1. The items

Each row names each open item by one name only: the name of the row that opens it. The run01 items are opened on impl/run01-runner-2026-12-15, so they close in that lane's pull request, citing the Gate 1 of this revision. On impl/first-wave this revision closes spec-debt-DEC-522 to spec-debt-DEC-525 and rev031-gate1.

| Item | Open items it closes | Texts | Source | Proposed |
|---|---|---|---|---|
| R1. The coding agent runs isolated from the runner | run01-agent-isolation (PRG-3944); spec-debt-DEC-522 | spec REQ-RUN-06, REQ-RUN-08, AC-RUN-01; plan section 29 (Mechanism, residual risks); ADR-019 point 5 and Consequences; T-RUN01-03, T-RUN01-04 | DEC-522 (Q5 A) | a separate OS user or a container that sees only the worktree; the runner checks it at start and refuses to run without it |
| R2. The review that the runner reads | run01-runner-review-form (PRG-3938); spec-debt-DEC-523 | spec REQ-MERGE-03, REQ-RUN-08, AC-RUN-01; plan section 31 "The agent merge path" item 8 and residual risks; ADR-019 point 5; ADR-007 Decision 2; T-RUN01-03, T-RUN01-04 | DEC-523 (Q1 A) | a fresh second AI session; the one-line form of plan section 31 holder item 2; auto-merge only at 0/0/0 on the full head SHA in the latest such comment of the runner's own agent account |
| R3. The amount of the runner's spending request | run01-cap-request-amount (PRG-3941); spec-debt-DEC-524 | spec REQ-RUN-03, AC-RUN-01; ADR-019 point 4; T-RUN01-03 | DEC-524 (Q3 A) | one daily cap, for the period of the cap reached |
| R4. The runner's signing key | run01-commit-signing (PRG-3942); spec-debt-DEC-525 | spec REQ-RUN-02, AC-RUN-01; plan section 29 (Mechanism, residual risks); ADR-019 point 5; T-RUN01-03, T-RUN01-04 | DEC-525 (Q4 A) | its own key on the runner host, registered to the agent account, removed with the tokens at a takeover |
| R5. The runner and a moved base branch | run01-token-scopes (PRG-3939, the rerun part) | spec REQ-MERGE-03, AC-RUN-01; plan section 31 "The agent merge path" item 8; ADR-019 point 5; T-RUN01-03, T-RUN01-04 | analyst proposal, question G1 | A: no Actions write; the runner updates its branch by a signed merge commit, which starts new runs |
| R6. The read scopes of the runner's token | run01-token-scopes (PRG-3939, the read part) | spec REQ-RUN-02; ADR-019 point 5; T-RUN01-04 | reading of REQ-RUN-02 | read-only scopes that the rules need are allowed |
| R7. The project of the runner's evidence | run01-evidence-scope (PRG-3943) | spec REQ-RUN-07, AC-RUN-01; T-RUN01-03 (text and Files) | reading of REQ-RUN-01, REQ-RUN-07, REQ-AGT-02 | results only to the work item's project; one new read route for the project of a package |
| R8. The required workflows and condition 2 | run01-required-workflows (PRG-3940) | none | reading of REQ-RUN-01 and plan section 31 "Required workflows" item 8 | no text change; condition 2 reads the branch's required status checks |

The four items with a DEC row are answered. G1 is the only question (section 5). R6 to R8 are readings that this revision states or records; Stephen's Gate 1 approves them with the package.

## 2. Each item

### R1. The coding agent runs isolated from the runner (DEC-522)

The problem. No approved text asks for or forbids the isolation of the coding agent. REQ-RUN-02 says that the runner holds "Only its own tokens and its own AI key" (spec.md:905). Plan section 29 names a taken-over runner host as residual risk R-62 (plan.md:753). A misled coding agent that reads the runner's code-host token can turn on auto-merge for a change that is not dangerous with no independent review, because GitHub does not check that review (baseline R-65), and it can raise requests as the runner.

Facts at impl/run01-runner-2026-12-15, 43b99845d. The runner removes the agent credential, the code-host token, `GH_TOKEN`, `GITHUB_TOKEN` and `CYBEROS_RUNNER_GIT_HOST` from the coding agent's environment (`AGENT_ENV_REMOVED`, app/cli/runner.mjs:55). It starts the agent with `spawn` under the runner's own OS user (runner.mjs:202). So the agent can read the runner's files and, on most hosts, its process memory. Item: run01-agent-isolation (PRG-3944 of that branch, owner analyst, due before the Gate 2 of SDD-RUN-01).

The decision (DEC-522, Q5 A). Isolation is required. The coding agent runs as a separate OS user or in a container that sees only its worktree. The runner checks this at start and refuses to run without it. The agent still gets the AI key, because it calls the model itself (REQ-RUN-04).

Proposed text.
- spec REQ-RUN-08 (spec.md:911), after "and stops as REQ-RUN-07 says.": "(SPEC v0.40, revision v0.31, DEC-522) It runs the coding agent as a separate OS user, or in a container, that can read and write only the agent's worktree. The agent gets the work item's instructions and the AI key, and nothing else of the runner: not the agent account's credential, not the code-host token and not the signing key (REQ-RUN-02). At start the runner checks the isolation. It starts a probe in the agent's place, which tries to read a file that only the runner can read and the runner's process environment. When the probe reads either of them, or cannot run, the runner refuses to start and claims no work item."
- spec REQ-RUN-06 (spec.md:909), after "a runner host is not hosting of CyberOS.": "(SPEC v0.40, revision v0.31, DEC-522) The host gives the coding agent a separate OS user or a container (REQ-RUN-08); on the code host's CI, the agent runs in a container of the job."
- spec AC-RUN-01 (spec.md:530), before "(SPEC v0.38) Under an agent account that holds GOD": "(SPEC v0.40) The runner refuses to start when its probe in the agent's place reads the runner's file or its process environment, or cannot run; the agent's environment holds no credential, token or signing key of the runner."
- plan section 29 "Mechanism (P; ADR-019)" (plan.md:745), at the end: "(revision v0.31, DEC-522) The reference runner runs the coding agent as a separate OS user or in a container that sees only the agent's worktree, and refuses to start when its probe shows otherwise (spec REQ-RUN-08)."
- plan section 29 "Residual risks" (plan.md:753), after "until its tokens are revoked (R-62)": "(revision v0.31) and its signing key is removed (DEC-525). The coding agent runs isolated from the runner's tokens and key (DEC-522), so a misled coding agent alone does not reach them; an agent that breaks out of its OS user or container reaches what R-62 names".
- ADR-019 point 5 (ADR-019:17), after "and its AI key.": "(revision v0.31, DEC-522) It runs the coding agent as a separate OS user or in a container that sees only the agent's worktree. The agent gets only the work item's instructions and the AI key. At start the runner probes the isolation in the agent's place and refuses to start when the probe reads a file that only the runner can read or the runner's process environment, or cannot run (spec REQ-RUN-08)."
- ADR-019 "Consequences" (ADR-019:22), at the end: "(revision v0.31) A misled coding agent cannot read the runner's tokens or signing key, so it cannot pass the independent review or raise requests as the runner; the host needs a second OS user or a container runtime."
- T-RUN01-03 (tasks.md:554), before "The task row's delivery names": "(tasks v0.45, revision v0.31, DEC-522) It runs the coding agent as a separate OS user or in a container that sees only the agent's worktree, through a wrapper command that the operator names, and refuses to start when its probe in the agent's place reads a file that only the runner can read or the runner's process environment, or cannot run. Tests: the refusal when the probe reads the file, reads the environment or fails to run; the agent's environment holds no credential, token or signing key."
- T-RUN01-04 (tasks.md:555), after "no database credential)": "; (tasks v0.45, revision v0.31) how to set up the separate OS user or the container of the coding agent, on a cloud machine, an office machine and the code host's CI".

Closes at this Gate 1: spec-debt-DEC-522. The lane item run01-agent-isolation closes in the lane's pull request.

### R2. The review that the runner reads (DEC-523)

The problem. REQ-MERGE-03 lets the agent turn on auto-merge for its own pull request that is not dangerous "only when the independent agent review covers the head commit with zero findings, lows included" (spec.md:919). The only machine-readable form of that review is the comment form for the account that holds GOD (plan.md:814 item 2; REQ-MERGE-05, spec.md:921). ADR-007 Decision 2 gives only a heading, with no counts and no commit (ADR-007:14). No text says who reviews the runner's pull request when no person is present.

Facts at 43b99845d. `reviewFindings()` gives `form_open` (app/cli/runner_github.mjs:86 to 89). `runner_merge.mjs` then ends the work item with the step `review_form_open` and never turns on auto-merge (runner_merge.mjs:211 and 212). Item: run01-runner-review-form (PRG-3938 of that branch, owner analyst, due before the Gate 2 of SDD-RUN-01).

The decision (DEC-523, Q1 A). The runner starts a fresh second AI session that has not seen the work. Its result is posted in the one-line form of plan section 31 holder item 2. The runner turns on auto-merge only when the latest such comment of its own agent account reports 0 high, 0 medium and 0 low on the full head SHA.

Two points of the wording are the analyst's, for Gate 1 (section 6). The runner, not the review session, posts the comment: under R1 the review session holds no token. The review session runs with the same isolation as the coding agent, and its spending counts against the runner's caps (REQ-RUN-04).

Proposed text.
- spec REQ-MERGE-03 (spec.md:919), after "and the records check has no failure.": "(SPEC v0.40, revision v0.31, DEC-523) For a pull request of a runner (REQ-RUN-08), that review is a fresh AI session that the runner starts for the head commit. The session has not seen the work, reads the change against the work item's task, and runs with the isolation of REQ-RUN-08; its spending counts against the runner's caps. The runner posts its result as an issue comment whose first line has the form of plan section 31 \"A GOD holder acting as Stephen\" item 2. The runner turns on auto-merge only when the latest comment in that form by its own agent account names the full head commit SHA and reports 0 high, 0 medium and 0 low. A comment by another account, a comment not in that form, a short SHA, or a later comment of that form with a finding does not count."
- spec REQ-RUN-08 (spec.md:911), after "pushes branches, opens pull requests": "(SPEC v0.40, revision v0.31) , starts the review session of REQ-MERGE-03 for each head commit that it would auto-merge".
- spec AC-RUN-01 (spec.md:530), after "a runner under the agent account turns on auto-merge only at zero review findings": "(SPEC v0.40) in the latest comment by its own agent account in the form of plan section 31 \"A GOD holder acting as Stephen\" item 2 on the full head commit SHA, not on a comment of another account, of another form, with a short SHA or followed by a comment with a finding".
- plan section 31 "The agent merge path" item 8 (plan.md:783), after "It checks `may_runner_write` and its stop switch before each push and merge.": "(revision v0.31, DEC-523) For its pull request that is not dangerous, the runner starts a fresh AI session for the head commit, isolated as the coding agent is (spec REQ-RUN-08), which reads the change against the work item's task. The runner posts the session's result as an issue comment whose first line has the form of \"A GOD holder acting as Stephen\" item 2, and turns on auto-merge only when the latest comment in that form by its own agent account names the full head commit SHA with 0 high, 0 medium and 0 low (spec REQ-MERGE-03)."
- plan section 31 residual risks (plan.md:795), at the end: "(Revision v0.31) For a runner's pull request, the review session and the coding agent run under one account and usually one kind of AI, so the review is independent only as a separate session (as R-71). The REST API of issue comments does not show a deletion, so if a later comment with a finding is deleted, an earlier clean comment decides again (as R-76)."
- ADR-019 point 5 (ADR-019:17), after "by the rule of spec REQ-MERGE-03.": "(revision v0.31, DEC-523) The independent review of that rule is a fresh AI session that the runner starts for the head commit, isolated as the coding agent is. The runner posts its result in the one-line form of plan section 31 \"A GOD holder acting as Stephen\" item 2, and turns on auto-merge only when the latest comment in that form by its own agent account reports no finding on the full head commit SHA."
- ADR-007 Decision 2 (ADR-007:14), after "(on a GOD holder's dangerous pull request, the first line has the form of Decision 11)": "(revision v0.31; on a runner's pull request, the first line has the same form, and the runner reads it before it turns on auto-merge: spec REQ-MERGE-03)". The status line adds "Decision 2 amended in revision v0.31".
- T-RUN01-03 (tasks.md:554), the test "auto-merge only at zero review findings" becomes: "(tasks v0.45, revision v0.31, DEC-523) the review session for the head commit, isolated as the coding agent is, and its spending reported; auto-merge only when the latest comment in the form of plan section 31 \"A GOD holder acting as Stephen\" item 2 by its own agent account names the full head commit SHA with 0 high, 0 medium and 0 low; no auto-merge on a comment of another account, of another form, with a short SHA, or followed by a comment with a finding".
- T-RUN01-04 (tasks.md:555), at the end of the guide's list: "; (tasks v0.45, revision v0.31) the AI cost of the review session of each head commit, which counts against the runner's caps".

Closes at this Gate 1: spec-debt-DEC-523. The lane item run01-runner-review-form closes in the lane's pull request.

### R3. The amount of the runner's spending request (DEC-524)

The problem. At a cap the runner pauses "until S grants more by a spending request" (REQ-RUN-03, spec.md:906). A granted request "adds an allowance for the day or the month it names" (REQ-RUN-07, spec.md:910; ADR-019 point 4, ADR-019:16). A request names its exact subject, an amount included (REQ-INB-03, spec.md:899). No text says what amount the runner asks for.

Facts at 43b99845d. A spending subject that names a runner is `{amount_usd, runner, day}` or `{amount_usd, runner, month}` (0207_runners.sql:78 and 786 to 793, a lane number). The runner raises no spending request, because no text gives the amount (runner.mjs:374). Item: run01-cap-request-amount (PRG-3941 of that branch, owner analyst, due before the Gate 2 of SDD-RUN-01).

The decision (DEC-524, Q3 A). At a cap, the runner asks for exactly one daily cap, for the period of the cap it reached.

Two points of the wording are the analyst's, for Gate 1 (section 6). The runner raises no second request for the same period while its first one is pending, so the inbox does not fill. At the shared budget the runner raises no spending request, because a granted allowance raises only the runner's own caps (revision v0.30 R5).

Proposed text.
- spec REQ-RUN-03 (spec.md:906), after "until S grants more by a spending request.": "(P; SPEC v0.40, revision v0.31, DEC-524) At a cap, the runner raises one spending request for exactly its daily cap, for the period of the cap that it reached: the current UTC day at the daily cap, the current UTC month at the monthly cap. While that request is pending, it raises no other spending request for the same period. At the shared budget it raises none, because an allowance raises only its own caps."
- spec AC-RUN-01 (spec.md:530), after "at the daily cap it pauses until S grants more": "(SPEC v0.40) and raises one spending request for its daily cap for the current UTC day; at the monthly cap, one for its daily cap for the current UTC month; no second request for the same period while one is pending, and none at the shared budget".
- ADR-019 point 4 (ADR-019:16), after "written by `grant_request` for a granted spending request naming the runner)": "(revision v0.31, DEC-524) At a cap, the reference runner raises one spending request with the subject `{amount_usd, runner, day}` at the daily cap or `{amount_usd, runner, month}` at the monthly cap, where `amount_usd` is the runner's `daily_cap_usd` and the period is the current UTC day or month. While that request is pending, it raises no other for the same period; at the shared budget it raises none."
- T-RUN01-03 (tasks.md:554), "raising a request where it must stop" becomes: "raising a request where it must stop ((tasks v0.45, revision v0.31, DEC-524) at a cap, one spending request for exactly its daily cap for the period of the cap that it reached; none for the same period while one is pending; none at the shared budget)", and the tests add: "the spending request at the daily cap and at the monthly cap, its amount and its period; no second request while one is pending; none at the shared budget".

REQ-RUN-07 does not change: its sentence on the allowance already reads with the period that the request names.

Closes at this Gate 1: spec-debt-DEC-524. The lane item run01-cap-request-amount closes in the lane's pull request.

### R4. The runner's signing key (DEC-525)

The problem. REQ-MERGE-02 says "Every exempt author signs", and a commit that is not the author's signed commit makes the pull request need an approval (spec.md:918). So a runner that does not sign never merges by itself. REQ-RUN-02 and baseline D-077 say that the runner holds "Only its own tokens and its own AI key" (spec.md:905). The agent account has a signing key for the sessions on Stephen's machine (plan.md:813 item 1: "its signing key stays").

Facts at 43b99845d. The runner signs no commit, and the texts do not say who signs the coding agent's commits. Item: run01-commit-signing (PRG-3942 of that branch, owner analyst, due before the Gate 2 of SDD-RUN-01).

The decision (DEC-525, Q4 A). The runner has its own signing key, kept only on the runner host and registered to the agent account. When the host is taken over, the key is removed together with the tokens. Stephen's choice confirms that "its own tokens" of D-077 includes the runner's own signing key, so no baseline delta is needed.

One point of the wording is the analyst's, for Gate 1 (section 6). Under R1 the coding agent cannot read the key, so the runner makes each commit itself from the agent's worktree and signs it. It pushes no commit that it did not make and sign.

Proposed text.
- spec REQ-RUN-02 (spec.md:905), after "Only its own tokens and its own AI key": "(SPEC v0.40, revision v0.31, DEC-525: its own tokens include its own signing key)". After "never a right to change rulesets.": "(SPEC v0.40, revision v0.31, DEC-525) Its signing key is its own: it is kept only on the runner host, it is registered to the agent account as a signing key, and it is removed together with the runner's tokens when the host is taken over. The runner makes each commit that it pushes from the agent's worktree and signs it with that key (REQ-MERGE-02); it pushes no other commit."
- spec AC-RUN-01 (spec.md:530), after the R1 sentence: "(SPEC v0.40) Each commit that the runner pushes is signed with its own signing key, and its committer is the agent account."
- plan section 29 "Mechanism (P; ADR-019)" (plan.md:745), at the end: "(revision v0.31, DEC-525) The runner's signing key is its own, on the runner host only, registered to the agent account; the agent's other signing key, for the sessions that Stephen directs (section 31 \"A GOD holder acting as Stephen\" item 1), is not on the runner host."
- plan section 29 "Residual risks" (plan.md:753): the R1 sentence names the removal of the key with the tokens.
- ADR-019 point 5 (ADR-019:17), "It holds only the agent account's credential, a code-host token" becomes: "It holds only the agent account's credential, (revision v0.31, DEC-525) its own signing key, registered to the agent account and removed with its tokens when its host is taken over, a code-host token". After "and its AI key.": "It makes and signs each commit that it pushes; it pushes no other commit."
- T-RUN01-03 (tasks.md:554), after "pushing its branch with the token of REQ-RUN-02 (tasks v0.33)": " ((tasks v0.45, revision v0.31, DEC-525) each commit made by the runner from the agent's worktree and signed with its own signing key)", and the tests add: "each pushed commit is signed by the runner's key with the agent account as committer; no commit of the agent is pushed as it is".
- T-RUN01-04 (tasks.md:555), at the end of the guide's list: "; (tasks v0.45, revision v0.31) how to make the runner's signing key on its host, register it to the agent account, and remove it with the tokens when the host is taken over".

Closes at this Gate 1: spec-debt-DEC-525. The lane item run01-commit-signing closes in the lane's pull request.

### R5. The runner and a moved base branch (question G1)

The problem. REQ-MERGE-03 says that the agent, "before each merge that it makes itself", "reruns the review check when the base branch moved" (spec.md:919; plan.md:782 item 7 and :783 item 8; AC-RUN-01, spec.md:530; T-RUN01-03, tasks.md:554). A rerun needs the Actions write permission. That write permission is not in the list of REQ-RUN-02 (spec.md:905) or of baseline D-077 (v0.10 proposal 7). It also lets a token cancel, rerun, turn off or turn on the workflows of the repository and delete their logs. REQ-MERGE-04 already says that, when the base branch moved, "the up-to-date rule of the branch ruleset blocks the merge until the agent updates the branch, and that push starts new runs of both required workflows" (spec.md:920; plan.md:800 item 3, :804 item 7).

Facts at 43b99845d. Before a merge that it makes itself, the runner reruns each `review evidence` run when the base moved after the last run (runner_merge.mjs:227 to 236), through `POST .../actions/runs/{id}/rerun` (runner_github.mjs:114). Item: run01-token-scopes (PRG-3939 of that branch, owner analyst, due before the Gate 2 of SDD-RUN-01; it also names the read scopes of R6).

Stephen was not asked this question. The analyst proposes option A, and Gate 1 decides it (G1).

Options.
- A (proposed): the runner holds no Actions write. When the base branch moved after the last required run, the runner updates its branch: it merges the base tip into its branch in its worktree, as a merge commit that it signs (R4), and pushes. The push starts new runs of the required checks. It does not use the code host's "update branch" call, because that commit is made by the code host (`web-flow`), and the commit check reads it as "cannot tell" (plan section 31 "The agent merge path" item 5). The new head needs a new review session (R2), and for a dangerous pull request a new `dangerous_merge` request and Stephen's approval of the new head. After Stephen approves a dangerous pull request whose base did not move, the runner waits for the repository's own rerun on a review (`review-evidence-rerun.yml` in this repository). Good points: the token gets no new write permission; in CyberSkill's installation the up-to-date rule already asks for this update (plan.md:800 item 3), so the runner goes the way that the rules already go. Bad points: each move of the base runs all the checks again, with more time and more CI minutes; each update needs a new review session and its AI cost; in a customer repository with no rerun workflow, a dangerous pull request waits until the next push.
- B: the runner's token gets Actions write. Good points: REQ-MERGE-03 stays as written; fewer CI runs. Bad points: a leaked token can cancel, turn off or rerun workflows and delete logs; a baseline v0.12 delta to D-077 (v0.10 proposal 7) can be needed, because the baseline names exactly two write permissions.
- C: when the base moved, the runner stops and raises a request for a person to update the branch. Good points: no new permission and no automatic run. Bad points: slow; small work waits for a person; more requests in Stephen's inbox.

Proposed text (A).
- spec REQ-MERGE-03 (spec.md:919), after "it reruns the review check when the base branch moved.": "(SPEC v0.40, revision v0.31) A runner (REQ-RUN-08) reruns no check. When the base branch moved after the last required run, it updates its branch by a merge commit of the base tip that it makes and signs (REQ-RUN-02), not by the code host's update call, and pushes; the push starts new runs of the required checks, as REQ-MERGE-04 says. The new head needs a new review and, for a dangerous pull request, a new grant and a new approval of Stephen. After that approval it waits for the rerun that the repository makes on a review."
- spec AC-RUN-01 (spec.md:530): "reruns the review check when the base moved" becomes "(SPEC v0.40) updates its branch by a signed merge commit when the base moved, with no Actions write in its token".
- plan section 31 "The agent merge path" item 8 (plan.md:783), at the end: "(revision v0.31) The runner does not use `gh run rerun`, and its token has no Actions write. When the base moved after the last required run, it merges the base tip into its branch by a merge commit that it signs, not by the update-branch call (a `web-flow` commit, item 5), and pushes, as item 3 of \"Required workflows\" says. After Stephen's approval of a dangerous pull request, it waits for the rerun of `review-evidence-rerun.yml` or of the repository's own rerun workflow."
- ADR-019 point 5 (ADR-019:17), after "(Workflows write only on CyberSkill's own runner)": "(revision v0.31) and no Actions write: when the base branch moved, it updates its branch by a signed merge commit and pushes, which starts new runs".
- T-RUN01-03 (tasks.md:554), the test "the rerun when the base moved" becomes "(tasks v0.45, revision v0.31) the update of the branch by a signed merge commit when the base moved, with no rerun call; after the update, a new review session and, for a dangerous pull request, a new request".
- T-RUN01-04 (tasks.md:555), in the list of scopes that it must not hold: "(tasks v0.45, revision v0.31) no Actions write".

Under B: REQ-RUN-02 adds Actions write, T-RUN01-04 lists it, and section 6 gets a baseline delta. Under C: REQ-MERGE-03 and AC-RUN-01 say that the runner stops and raises a request, and T-RUN01-03 changes its test.

Closes at this Gate 1, under A: the rerun part of run01-token-scopes (closed in the lane's pull request with R6).

### R6. The read scopes of the runner's token (reading)

The problem. REQ-RUN-02 lists the write permissions of the token (Contents write, Pull requests write), forbids the administration right, and gives Workflows write only to CyberSkill's own runner (spec.md:905). The runner also reads the rules of the base branch, check runs, workflow runs and commit statuses (runner_github.mjs at 43b99845d). The list does not name these reads. Item: run01-token-scopes (PRG-3939, the read part).

The reading. The list of REQ-RUN-02 and of D-077 limits write rights. A read-only permission that the runner needs to apply the rules is not a write right and is not forbidden. So these are allowed: Metadata read, Checks read, Actions read and Commit statuses read. The issue comments of its pull requests are read and written under Pull requests write (GitHub Docs for the issue comments API accept Issues or Pull requests; not read back). This revision states the reading in the text, so that the operator's guide can list the scopes.

Proposed text.
- spec REQ-RUN-02 (spec.md:905), after "with no administration right; Workflows write only on CyberSkill's own runner.": "(P; SPEC v0.40, revision v0.31) It may also hold the read-only permissions that it needs to apply these rules: Metadata read, Checks read, Actions read and Commit statuses read. A read-only permission is not a write right."
- ADR-019 point 5 (ADR-019:17), after the R5 sentence: "(revision v0.31) Its token may also hold Metadata read, Checks read, Actions read and Commit statuses read."
- T-RUN01-04 (tasks.md:555), "with the token scopes it needs" becomes "with the token scopes it needs ((tasks v0.45, revision v0.31) Contents write, Pull requests write, Metadata read, Checks read, Actions read and Commit statuses read)".

Closes at this Gate 1: the read part of run01-token-scopes (closed in the lane's pull request).

### R7. The project of the runner's evidence (reading, with one new route)

The problem. A work item names the project, the repository, the base branch and the approved task that it serves (REQ-RUN-07, spec.md:910). The runner "writes its results back as reported progress and submitted evidence" of that work (REQ-RUN-01, spec.md:904). An agent account submits evidence only "Within its projects" (REQ-AGT-02, spec.md:895). An agent account can be a member of more than one project, so the membership check of the API is not enough to keep a result in its work item's project.

Facts. At 43b99845d the runner passes the agent's evidence to `POST /api/v1/packages/{packageId}/deliveries` with the package id that the agent gives (runner.mjs:451 to 454). At 1a44554d9 no API route gives an agent the project of a package: the routes under app/src/app/api/v1/packages/[packageId]/ are POST progress, revisions, authorization and deliveries, and GET handoffs, and none of them answers the package's project. The function `package_view(p_package, p_actor, p_channel)` (schema.snapshot.sql:11828) answers `package.project_id` to a current member of the package's project and refuses another caller with 404 `C-06-membership`, but only the browser views call it (app/src/ui/load.ts:69). Item: run01-evidence-scope (PRG-3943 of that branch, review L-9, owner analyst, due before the Gate 2 of SDD-RUN-01).

The reading. The results of a work item go only to the project of that work item. The runner submits evidence or progress only to a package of that project. When the coding agent names a package of another project, the runner writes nothing there and reports it (fail closed). The text does not ask for a filter of the content of a delivery: the content comes from the worktree of the repository that the work item names. A match with the work item's task is good to have when the API gives the task of a package, but the text does not ask for it.

The API need. The smallest addition is one read route, `GET /api/v1/packages/[packageId]`. It calls the existing `package_view` with the caller and the caller's channel, and answers only `{id, project_id, title}`. It needs no migration and no new function. Its path is already under `/api/v1/packages/*` of the core module's operations (app/src/domain/modules.ts:264); the route test of the modules confirms it. A caller that is not a current member gets the 404 of `package_view`. Before each write to a package, the runner reads the route and compares `project_id` with the work item's `project_id`. A check in the database (the delivery names its work item) was not chosen: it needs a migration and a change of `submit_delivery`, and the membership check already keeps the agent account within its projects.

Proposed text.
- spec REQ-RUN-07 (spec.md:910), after "the approved task it serves and the instructions;": "(P; SPEC v0.40, revision v0.31) the runner writes the results of a work item only to that work item's project: before each write to a package, it reads the package's project (`GET /api/v1/packages/{id}`), and when it is another project or the read fails it writes nothing there and reports it;".
- spec AC-RUN-01 (spec.md:530), after "writes its result back as reported progress and submitted evidence": "(SPEC v0.40) only to a package of the work item's project; a package of another project gets nothing, and the runner reports it".
- T-RUN01-03 (tasks.md:554), after "submitting evidence": " ((tasks v0.45, revision v0.31) only to a package of the work item's project, which it reads from `GET /api/v1/packages/[packageId]`, a new route that answers `{id, project_id, title}` from `package_view` to a current member)", the tests add "no write to a package of another project, and a report of it; no write when the read fails; the route's 404 for a caller who is not a current member", and its Files add `app/src/app/api/v1/packages/[packageId]/route.ts` and `app/tests/api/package_read.test.ts`.

Closes at this Gate 1: run01-evidence-scope (closed in the lane's pull request).

### R8. The required workflows and condition 2 (reading, no text change)

The problem. REQ-RUN-01 condition 2 is "the base branch's ruleset requires the gate and review checks" (spec.md:904). In CyberSkill's installation `gate` and `review-evidence` run as required workflows of an organization ruleset (REQ-MERGE-04, spec.md:920). The rules API shows a required workflow as a `workflows` rule that names a file path, not a check name. Item: run01-required-workflows (PRG-3940 of that branch, owner analyst, due before the Gate 2 of SDD-RUN-01).

The reading. Plan section 31 "Required workflows" item 8 says that after T-MERGE01-18 "The branch ruleset keeps `gate` and `review-evidence` as required status checks with up-to-date branches. The required workflows' check runs carry those names and satisfy them" (plan.md:805). REQ-MERGE-04 also relies on "the up-to-date rule of the branch ruleset" (spec.md:920). So the branch's rules keep a `required_status_checks` rule that names both checks. Condition 2 is true when the rules of the base branch hold a `required_status_checks` rule that names both `gate` and `review-evidence`. A `workflows` rule is not needed for condition 2, and alone it is not enough, because it names file paths and not checks. The code at 43b99845d reads it so (runner_github.mjs:72 and 73). No text change; section 4 records the reading.

Closes: run01-required-workflows, in the lane's pull request, citing the reading row of section 4.

## 3. Changes to the approved subject (all after Gate 1; none made yet)

| File | Change | Items |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.40. REQ-RUN-02 (the signing key, the read scopes), REQ-RUN-03 (the request amount), REQ-RUN-06 (the host gives the isolation), REQ-RUN-07 (the project of the results), REQ-RUN-08 (the isolation, the review session), REQ-MERGE-03 (the runner's review form, the update of a moved base), AC-RUN-01. One "Decided for SPEC v0.40" paragraph after spec.md:619 and one trace row for DEC-522 to DEC-525 and revision v0.31 after spec.md:684 | R1 to R7 |
| `sdd/plan/plan.md` | version 0.45 (derives from spec v0.40). Section 29 "Mechanism" and "Residual risks"; section 31 "The agent merge path" item 8; section 31 residual risks (plan.md:795) | R1, R2, R4, R5 |
| `sdd/tasks/tasks.md` | version 0.45. T-RUN01-03 (text, tests and Files); T-RUN01-04 (the guide); the package row of v0.31 in section 1 after tasks.md:69 | R1 to R7 |
| `sdd/plan/adr/ADR-019-agent-account-inbox-runner.md` | status line; point 4; point 5; Consequences | R1 to R6 |
| `sdd/plan/adr/ADR-007-delivery-controls-and-evidence-custody.md` | status line; Decision 2 | R2 |

The constitution, the architecture, the baseline and the other ADRs do not change. REQ-RUN-01, REQ-RUN-04, REQ-RUN-05, REQ-MERGE-04 and REQ-MERGE-05 do not change. Plan section 31 "Required workflows" and "A GOD holder acting as Stephen" do not change.

The proposed paragraph for spec "Decided for SPEC v0.40": "Decided for SPEC v0.40 (revision v0.31, manifest sdd/plan/ops/revision-v0.31.md; DEC-522 to DEC-525, Stephen's answers of 2026-12-15 about 20:50 +07, as the coordinator relayed them; G1 at this Gate 1; no baseline delta): the coding agent of a runner runs isolated from the runner's credentials, and the runner refuses to start without it (REQ-RUN-06, REQ-RUN-08, AC-RUN-01); a fresh AI session reviews the runner's pull request, and the runner reads the result in the one-line form of plan section 31 (REQ-MERGE-03, REQ-RUN-08, AC-RUN-01); at a cap the runner asks for one daily cap for the period reached (REQ-RUN-03, AC-RUN-01); the runner signs with its own key, which \"its own tokens\" includes (REQ-RUN-02, AC-RUN-01); the runner updates its branch when the base moved and holds no Actions write (REQ-MERGE-03, AC-RUN-01; G1); the token's read-only permissions (REQ-RUN-02); the results of a work item go only to its project (REQ-RUN-07, AC-RUN-01)."

The proposed trace row: "| DEC-522 to DEC-525 and revision v0.31 G1 (SPEC v0.40) | REQ-RUN-02; REQ-RUN-03; REQ-RUN-06; REQ-RUN-07; REQ-RUN-08; REQ-MERGE-03; AC-RUN-01; ADR-019 points 4 and 5; ADR-007 Decision 2 |".

The proposed package row of tasks section 1: "| v0.31 package: within the approved scope of SDD-RUN-01, the open points of the reference runner, answered by DEC-522 to DEC-525 and G1: text, tests and Files of T-RUN01-03 and the guide of T-RUN01-04; no new task | manifest sdd/plan/ops/revision-v0.31.md | tasks v0.45 section 1 and section 37 |".

Code changes, all in T-RUN01-03 on impl/run01-runner-2026-12-15:
- R1: the wrapper of the coding agent and the start probe, with the tests.
- R2: the review session, the comment and the reading of the latest comment in the form, with the tests; `reviewFindings()` no longer answers `form_open`.
- R3: the spending request at a cap, with the tests.
- R4: the runner's commits from the agent's worktree, signed with its key, with the tests.
- R5 (A): the update of the branch by a signed merge commit in place of the rerun call, with the tests.
- R7: the route `GET /api/v1/packages/[packageId]` and the runner's check before each write to a package, with the tests.

No other code. No migration.

## 4. Readings recorded and to record

Rows of this branch record three readings, so that the lane's pull request can cite them when it closes its items:
- R6: the read-only permissions are allowed by REQ-RUN-02 (this revision states them).
- R7: the results of a work item go only to its project; the route of R7 is the smallest addition.
- R8: condition 2 reads the branch's `required_status_checks` rule (plan.md:805); no text change.

## 5. Questions for Stephen

Four questions are answered (DEC-522 to DEC-525). One question stays, for the Gate 1 of this revision:

- G1 (R5). When the base branch moved after the last check, how does the runner get fresh check results? A (proposed): the runner's token gets no permission to rerun checks; the runner brings its branch up to date with one signed push, which runs every required check again. Good points: no new write permission; the same path that the up-to-date rule already asks for. Bad points: each move of the base runs all the checks again (more time and CI minutes) and needs a new AI review; in a customer repository with no rerun workflow, a dangerous pull request waits until the next push. B: the token gets the permission to rerun checks. Good points: the text stays; fewer CI runs. Bad points: a leaked token can stop, turn off or rerun workflows and delete their logs; possibly a baseline change. C: the runner stops and asks a person. Good points: no new permission. Bad points: slow; more requests in your inbox.

With his Gate 1 verdict Stephen also approves the readings of R6 to R8 and the analyst's points of section 6.

## 6. What text cannot settle, and the analyst's choices

- Baseline deltas: none. DEC-525 confirms that "its own tokens" of D-077 includes the runner's own signing key. G1 A adds no write permission; G1 B can need a v0.12 delta to D-077 (v0.10 proposal 7). R6 adds only read-only permissions, which D-077 does not limit. R1 and R2 add duties to the runner, which D-077 and D-078 allow.
- The analyst's choices in the wording, for Gate 1: the runner, not the review session, posts the review comment (R2), because under R1 the session holds no token; the review session runs isolated as the coding agent does (R2); no second spending request for the same period while one is pending, and none at the shared budget (R3); the runner makes and signs each commit from the agent's worktree and pushes no other commit (R4); the runner updates its branch by its own merge commit, not by the code host's update call (R5 A); the route of R7 answers only three fields.
- R2 and the GOD holder rule. The comment form of R2 is the form that makes `review-evidence` pass a dangerous pull request of the agent account while that account holds GOD (REQ-MERGE-05). A runner never runs under the login of an account that holds GOD in this repository (REQ-RUN-02, plan.md:820 item 8), so a runner's comment never stands in for Stephen's approval here. Elsewhere `review-evidence` does not read the comment, and only the runner reads it, for auto-merge of a pull request that is not dangerous. The safety of the shared form depends on that rule, which GitHub does not enforce (baseline R-72).
- R2 and the residual risks. The review is independent only as a separate session of the same account (as R-71), and a deleted finding comment lets an earlier clean comment decide again (as R-76). These are named in plan section 31; they are candidates for the next baseline, as the risks of revisions v0.28.1 to v0.30 are.
- R1 on the code host's CI. A CI job can run the agent in a container of the job. Whether the hosted runner of a given code host gives that isolation is a fact of that host, for the operator's guide (T-RUN01-04); the start probe refuses to start where it does not hold.
- R7. Whether the route `/api/v1/packages/[packageId]` matches the pattern `/api/v1/packages/*` of modules.ts is a fact of the module route test; if it does not, the T-RUN01-03 change adds the path to the core module's operations, which is not an approved text.
- Lane rows. The lane rows that this manifest cites are on branches that are not merged. Their ids change at merge. The rows that close the lane items cite the merged ids and the Gate 1 of this revision.

## 7. Items reviewed and not included

- dec440-runner-workflows (DEC-440), owner analyst, due the T-RUN01-04 build: whether the runner's token keeps Workflows write. It stays open; this revision does not change "Workflows write only on CyberSkill's own runner" (REQ-RUN-02).
- runner-host-spending, owner Stephen: the host of CyberSkill's own runner is a spending approval. Not text.
- run01-god-setaside, run01-refused-runner-request, run01-runner-codes-text and run01-spend-bound-reading: closed by revision v0.30 (DEC-517) in the run01 lanes.

## 8. Path to governing and the build work (ordered, no dates; DEC-359)

1. Independent text review rounds of this manifest until none is open at any severity (DEC-408).
2. The analyst writes the approved-text changes of section 3 as the package candidate, with independent review rounds to 0 high, 0 medium and 0 low.
3. The Gate 1 question names the package commit, the scope SDD-RUN-01, G1 and one-person mode with the overrides of DEC-283. Stephen's verdict row closes spec-debt-DEC-522 to spec-debt-DEC-525 and rev031-gate1.
4. Build, in T-RUN01-03 on impl/run01-runner-2026-12-15: the code of section 3, with its tests; then the lane's pull request closes its run01 items, citing the verdict row and the reading rows of section 4.
5. T-RUN01-04: the guide of R1, R2, R4, R5 and R6.

## 9. Review history

Candidate 1 (this commit). Self-review by the analyst of each citation (file and line at 1a44554d9 for the approved texts and the API; impl/run01-runner-2026-12-15 at 43b99845d for the code), before any independent round. No independent round has run yet.
