---
id: REV-SDD-AGENT-MERGE-DRAFT
title: Plan for the agent merge path revision - automated merge after Gate 1 (draft manifest)
date: 2026-12-07
status: DRAFT, revision 3. Not a package. Revision 1 had an independent agent review (draft-review-r1, 5 high, 12 medium, 9 low). Revision 2 fixed all findings and applied Stephen's answers (DEC-425). Revision 3 applies his answers to three questions of section 8 (DEC-428): the runner merges by the same rule, the agent token keeps Workflows write, and a commit by another account on a pull request of an exempt author needs an approval. It waits for an independent agent review and then for Gate 1. No approved file is changed by this plan. The revision gets its number when it goes to Gate 1.
derives_from: DEC-428 (Stephen's answers: the runner, Workflows write, commits by another account), DEC-425 (Stephen's answers: dangerous pull requests only, review as discipline, the agent merges after approval, every installed project), DEC-424 (after Gate 1 the agent implements, reviews to zero and merges its own pull requests), DEC-423 (DEC-391 held), DEC-391, DEC-389 (the agent account), DEC-362 (Demo left), DEC-360 (v0.11 adoption condition), DEC-340 (U-57 B), DEC-248 (one place decides), DEC-182 (one gate run per task), DEC-150 (code-owner review), DEC-151 (stale approvals dismissed), DEC-122 (settings changes), DEC-097 (access control), DEC-086, DEC-066 (database pushes), DEC-408, DEC-409, DEC-410
owner: Stephen Cheng (Gate 1; adoption under C-31 for the constitution; acceptance of the baseline delta); Claude (analyst, draft)
branch: analyst/dec-391-hold-2026-12-06
---

# Plan for the agent merge path revision

Stephen gave a direction (DEC-424). Questions and discussion happen while a feature is brainstormed. After he settles the plan at Gate 1, the implementation is fully automated. The agent implements, reviews its work to zero findings and merges its own pull requests. Stephen does not approve each pull request. He approves only a dangerous pull request (DEC-425).

Today two things stop this. First, each pull request by `cyberskill-agent` needs Stephen's approval, because DEC-391 is held (DEC-423). Second, the held change had a gap: an exempt author could change the gate itself with no approval. This plan designs the narrowing that DEC-423 asked for and the automated merge that DEC-424 and DEC-425 ask for. It does not contain the changed texts. The package that goes to Gate 1 contains them.

## 1. What the revision decides

1. The approval exemption covers the agent account. `[roles] agent_account` names it (`cyberskill-agent` in CyberOS). The exemption covers every pull request by that account, except a dangerous pull request.
2. A dangerous pull request is a pull request with one or more dangerous changes (DEC-425). A dangerous change is one of these:
   - (a) A gate rule: an enforcement change that `governed_paths.py` reports, the set that needs the `[gate-change]` token. A `[kit]` change is in this set, so the pull request that turns the kit off is dangerous.
   - (b) A change of any path under `/.github/`.
   - (c) A change of any part of `sdd/sdd.toml`, every table, `[approved]` and `[custody]` included.
   - (d) A change of a tool under `sdd/tools/` that a required check runs: each file that `sdd-gate.yml` or `review-evidence.yml` runs, each module that such a file imports, and the `.sdd/kit/` copy of each. Today this is most of `sdd/tools/`: `review_evidence.py`, `governed_paths.py`, `sdd_config.py`, `kit.py`, `status.py`, `sdd_docs.py`, `records_archive.py`, `records_grammar.py`, `archive_evidence.py`, `audit_exception.py` and the tool tests that the gate runs.
   - (e) A change of an approved text: a path that `[approved] paths` of the base branch names.
   - (f) A records row that carries Stephen's act: a row added to or changed in `sdd/records/decisions.md` or `sdd/records/progress.md` that holds a gate verdict, an override token, a GOD grant or a main-database push authorization. The main-database push token is on a progress row, so the check reads both files.
3. A dangerous pull request by the agent account needs Stephen's approval on its head commit. "Stephen's approval" means an approval under C-36: an account in `[review] approvers` that is not the author. Today only `zintaen` can give it, because `cyberskill-demo` is deleted. For `/.github/`, the ruleset code-owner rule also asks a code owner (DEC-150): Stephen or a backup code owner (CODEOWNERS line 10).
4. After Stephen's approval covers the head commit and the required checks pass, the agent merges the dangerous pull request (DEC-425 answer 3). This replaces the sentence of DEC-424 that the agent never merges a gate change or a `.github/` change.
5. The other exempt owners keep U-57 B with no change. Today this is `zintaen`. A pull request by `zintaen` that turns the kit off passes `review-evidence` with no approval, as AC-MOD-07 says.
6. One place decides "is a dangerous change" (DEC-248 clause 2): `governed_paths.dangerous_changes(root, base, head)`. The review-evidence check calls it. It does not copy the list.
7. When the check cannot tell whether a pull request by the agent account is dangerous, the pull request needs an approval (fail closed).
8. Scope (DEC-425 answer 4): the rule holds in every project that installs SDD and sets `[roles] agent_account`, not in CyberOS only. The kit ships it.
9. The exceptions of the agent account also hold while the kit is off. While the kit is off, a dangerous pull request by the agent account still needs an approval.
10. The runner merges by the same rule (DEC-428 answer 1). A runner works under an agent account, so the rule of this section applies to its pull requests with no change. It turns on auto-merge for its own pull request that is not dangerous, and it merges a dangerous pull request after Stephen's approval covers the head commit (section 4.7). This changes D-077, REQ-RUN-01, AC-RUN-01, ADR-019 point 5 and T-RUN01-03, which say today that the runner pushes branches only.
11. A commit by another account removes the exemption (DEC-428 answer 3). The exemption of an exempt author, the agent account and `zintaen` alike, covers a pull request only when the author of each commit of the pull request is the author of the pull request. When one commit has another author, the pull request needs an approval (section 3.12). When the check cannot tell, the pull request needs an approval (fail closed).

## 2. Changes to the approved texts

| File | Change | Source |
|---|---|---|
| `sdd/constitution.md`, version v0.12 (named `2026.12.12` if the calver revision passes Gate 1 first, DEC-373), adopted under C-31 | The v0.12 text replaces the v0.11 text and its adoption condition. C-37, the paragraph "The agent sessions' own account": the pull requests of that account count as opened under Stephen's account, except a dangerous pull request (section 1.2), which needs Stephen's approval on its head commit. C-37, the delivery sentences: the agent may turn on GitHub auto-merge for its own pull request that is not dangerous (section 4). The agent merges a dangerous pull request after Stephen's approval covers its head commit. The "never" list gets "never merges a pull request of another author" and "never merges a dangerous pull request before Stephen's approval covers its head commit". C-37 no longer names Demo (DEC-362). C-37, the kit's off setting: no change in meaning; the exceptions of the agent account hold while the kit is off. C-34, the last sentence: the same exception as C-37. The adoption condition: v0.12 is adopted after task 7 merges (section 9). | DEC-424, DEC-425, DEC-362 |
| `sdd/plan/adr/ADR-007-delivery-controls-and-evidence-custody.md` | Decision 2 (line 14) and Decision 3 (line 17): the exemption of the agent account and the dangerous set; auto-merge; the agent merges a dangerous pull request after approval. Decision 4 (line 18): remove `@cyberskill-demo`; the code-owner rule is the backstop for `/.github/`. Consequences (lines 52 and 54): the residual risks of section 7; the head fetch and the full history of `review-evidence.yml`. | DEC-424, DEC-425, DEC-362 |
| `sdd/specs/sdd-first-gui/spec.md` | REQ-KITOFF-03: while the kit is off, `review-evidence` applies the review rule, with no author exempt, to a change of any workflow under `.github/workflows/`, not only the kit's three workflow files. REQ-KITOFF-05 and AC-MOD-07: a pull request by the agent account that turns the kit off needs an approval; the other exempt authors keep U-57 B. A new requirement and criterion: the exemption of the agent account does not cover a dangerous pull request. The exceptions hold while the kit is off. A second new requirement and criterion: the exemption of any exempt author covers a pull request only when each of its commits has that author (section 3.12). REQ-RUN-01 and AC-RUN-01 (lines 846 and 527): the runner pushes its branch, opens a pull request and merges it by the agent merge rule; "pushes branches only" goes. The check fails closed when it cannot tell, also when `governed_paths.py` is missing. The rule holds in every project that sets `[roles] agent_account`. A sentence that the kit ships `governed_paths.py`. | DEC-424, DEC-425 |
| `sdd/plan/plan.md` | Section 23 (the kit's off setting): the wider guard while off, and the exceptions of the agent account while off. A new section for the agent merge path: the mechanism of sections 1, 3 and 4 of this plan, and the order of sections 6 and 9. The verification row RUN-01 (line 371): the runner's merge steps of section 4.7, with a test double for the code host. | DEC-424, DEC-425, DEC-428 |
| `sdd/plan/adr/ADR-019-agent-account-inbox-runner.md` | Point 5 (line 17): the runner opens a pull request for its branch, turns on auto-merge for its own pull request that is not dangerous, and merges a dangerous pull request after Stephen's approval covers the head commit. Its code-host token has the permissions of the agent account's token (DEC-389): Contents write, Pull requests write and Workflows write (DEC-428 answer 2), with no administration right. It still checks `may_runner_write` before each push, merge or write. Point 2 (line 14): a new request kind `dangerous_merge`, which the runner raises for a dangerous pull request; `who_grants` names S; the request links to the pull request and closes as granted when the runner reads back Stephen's approval on the head commit (analyst's choice, for the review). | DEC-428 |
| `sdd/tasks/tasks.md` | Section 17 (line 227): the agent's pull requests merge on the required checks, except a dangerous pull request, which needs Stephen's approval and which the agent then merges; remove Demo's code-owner approval (DEC-362). A new package (the analyst proposes the key SDD-MERGE-01) with the tasks of section 6. T-RUN01-03 (line 542): the runner's merge steps of section 4.7, and a dependency on SDD-MERGE-01 task 7. T-AGT01-01 and T-AGT01-02 (lines 527 and 528): the request kind `dangerous_merge`. | DEC-424, DEC-425, DEC-362, DEC-428 |
| `docs/product/baseline-v0.10-draft.md` (new delta), then baseline v0.10 accepted by Stephen | The baseline governs every `sdd/` text, so the departure from U-57 B needs a baseline delta first. A new D-row: the agent account is not exempt for a dangerous pull request; U-57 B holds for the other exempt authors. Proposal 35 of D-064 widened to every workflow file. AC-MOD-07 amended to match. The non-goal of baseline v0.9 line 698 ("except the review rule for sdd/sdd.toml, sdd/kit.py and its workflows") and line 844 amended to match. D-077 amended: the runner pushes its branch, opens a pull request and merges it by the agent merge rule. A new D-row clause: U-57 B holds for an exempt author only when each commit of the pull request has that author. A new R-row for the residual risks of section 7 (rows 1, 4, 5, 8 and 11). | DEC-424, DEC-425, DEC-428 |

Changes outside the approved texts (track B; no Gate 1; ordinary pull requests under DEC-409, each one dangerous where section 1.2 says so):

1. `sdd/records/standing.md`: the lines of DEC-391, DEC-423, DEC-424 and DEC-425 change when the package is built.
2. `AGENTS.md` (lines 66 and 68): the delivery bullet and the bullet "Every pull request is opened under Stephen's account" describe the exemption, the dangerous set, the merge after approval and auto-merge.
3. `.github/CODEOWNERS`, the header comment only. This is a `/.github/` change, so it needs a code owner's approval. The sentence "The agent never approves or merges." changes to: "The agent never approves. It merges its own pull requests. A dangerous pull request (DEC-425) merges only after Stephen's approval covers its head commit. A /.github/ change also needs a code owner's approval other than its author's." The owner line does not change.
4. `.claude/agents/*.md` and `docs/guide/*.md`: the steps of section 4.
5. `.github/workflows/review-evidence.yml`, comment residual (2) (lines 9 to 11): it is out of date since DEC-151 (`dismiss_stale_reviews_on_push` is true). Task 6 corrects it.

Not changed: the baselines up to v0.9 (frozen), every ADR other than ADR-007 and ADR-019, the architecture, the other requirements and tasks, C-36 (no change), and the review rule for authors that are not exempt.

## 3. The review-evidence check

1. `review_evidence.decide()` asks for the dangerous changes only when the author is the account that `[roles] agent_account` names on the base branch. It compares logins casefolded, as `decide()` does now. For another exempt author it does not ask, and U-57 B holds.
2. `governed_paths.dangerous_changes(root, base, head)` judges what lands, as `review_evidence.guarded_changes` does now. It writes the merge result with `git merge-tree --write-tree` and compares that tree with the base tip. On git older than 2.38 it uses each merge base and the head commit. The diff uses `--no-renames` and no diff filter, so a deletion counts and both names of a rename count. It reads the approved paths and the WATCHED list from the base branch, never from the pull request.
3. `governed_paths.enforcement_changes` and `text_at()` take a tree id or a commit id, so they can judge the merge result.
4. WATCHED gets each tool of section 1.2 (d). These are `review_evidence.py` and each module that it imports when it judges the agent: `sdd_config.py` and `governed_paths.py` (in WATCHED now) and `kit.py` (when the kit is off). They are also each other file that a required check runs, and the `.sdd/kit/` copy of each. A test reads `sdd-gate.yml`, `review-evidence.yml` and the imports, and fails when a file is missing from WATCHED.
5. Records rows (section 1.2 (f)): the function reads each line that the pull request adds to or changes in `decisions.md` and `progress.md`. A line is dangerous when it has the gate verdict form that `status.py` reads, an override token, the main-database push token, or the GOD grant token. Task 2 adds the GOD grant token (for example `god-grant:<account>`) to the records grammar, and `status.py` asks for it in each decision row that grants GOD (C-32).
6. Fail closed. The check raises its "cannot tell" error in these cases: git cannot read the head commit, the merge result or a merge base; a git command fails; `governed_paths.must()` raises `SystemExit` (the check catches it, because it is a `BaseException`); `governed_paths.py` is not installed. Then a pull request by the agent account needs an approval. For a missing `governed_paths.py` the log has one line: `review-evidence: governed_paths.py is not installed, so a pull request by the agent account needs an approval`.
7. The kit ships `governed_paths.py`. It joins `sdd_init.TOOLS`, so an installed project can decide "dangerous change". The kit's release test checks that the file is in the release.
8. `review-evidence.yml` in this repository checks out the base branch with `fetch-depth: 0` and fetches the head commit before the run, as the installed template `review-evidence-installed.yml` does. Its time limit becomes 10 minutes. This is a dangerous change.
9. Close kit-off-workflow-gap. While the kit is off, `review_evidence.judge()` treats a change of any file under `.github/workflows/` as guarded, as well as the files in `KIT_GUARDED`. Such a pull request does not pass with no approval, for every author. This matches `governed_paths.py`, which counts every workflow as the gate.
10. While the kit is off, `judge()` also asks `dangerous_changes` for a pull request by the agent account. Today `judge()` passes every unguarded change while the kit is off (lines 527 to 530); after this change a dangerous pull request by the agent account does not pass with no approval.
11. The configuration check: when `[roles] agent_account` is empty, the narrowing has no account to apply to. In CyberOS a test makes sure that `cyberskill-agent` is in `[review] approval_optional_authors` only when `[roles] agent_account` is `cyberskill-agent`. The kit documents tell an installed project to set the two together.
12. Commits by another account (DEC-428 answer 3). Before `decide()` applies the exemption of an exempt author, the check reads the commits of the pull request through the API (`GET /repos/{owner}/{repo}/pulls/{number}/commits`, every page). The workflow already has `pull-requests: read`. The exemption holds only when, for each commit, the author's login and the committer's login are the login of the pull request's author, compared casefolded. GitHub's own committer `web-flow` counts as the author when the author's login matches. The check cannot tell, and the pull request needs an approval, in these cases: a commit has no login (its email is not linked to an account), the API call fails, or the pull request has more commits than the API lists (250). The rule holds for every exempt author, the agent account included, and also while the kit is off. One function decides it (`review_evidence.foreign_commits()`, DEC-248 clause 2). The log names each commit that has another author, by its short id and the login.

The real control for `/.github/` is the ruleset code-owner rule. A pull request event runs `review-evidence.yml` from the merge commit of the pull request (`review-evidence.yml` line 5), so a pull request that changes `review-evidence.yml` runs its own copy. Only `require_code_owner_review` then stops the merge (PRG-965 probe, 2026-10-16). The check of this section is the first control for every other dangerous change, and the code-owner rule is the backstop for `/.github/`.

## 4. Merge of the agent's own pull requests

1. The agent turns on GitHub auto-merge for its own pull request (`gh pr merge --auto --merge`) only when all of these are true on the current head commit:
   - The independent agent review covers the head commit and has zero open findings, lows included (DEC-408, stricter than rule A of C-37).
   - `python3 sdd/tools/status.py --check` has zero failures.
   - The pull request carries the records rows of the work it delivers. The binding row of the session rides in the next pull request of the same session, never in a records-only pull request (DEC-182, LSN-031).
   - The pull request is not dangerous (section 1.2).
2. GitHub merges the pull request only when the required checks `gate` and `review-evidence` pass. The merge is a merge commit.
3. Before each push to its own pull request, the agent reads back the auto-merge state through the API (`gh pr view --json autoMergeRequest`). When auto-merge is on, the agent turns it off (`gh pr merge --disable-auto`) and reads the state back again. It pushes only when the read-back shows auto-merge off. It turns auto-merge on again only after the review covers the new head commit with zero findings.
4. For a dangerous pull request the agent does not use auto-merge. It merges the pull request (`gh pr merge --merge`) after it reads back from the API that Stephen's approval covers the current head commit and that the required checks pass.
5. The agent never approves a pull request. It never merges a pull request of another author, and it never turns on auto-merge for one. It never merges a dangerous pull request before Stephen's approval covers its head commit. It never changes a setting, a ruleset or a protection.
6. Stephen turns on the repository setting "Allow auto-merge" himself. A decision row names the change before he makes it, and a read-back row follows it (DEC-122).
7. The runner (DEC-428 answer 1) follows items 1 to 5. The independent review is a second run of the coding agent that has not seen the work, started by the runner on the head commit, and the runner turns on auto-merge only when that review has zero findings. For a dangerous pull request it raises an approval request of kind `dangerous_merge` that links to the pull request, and it merges only after it reads back Stephen's approval on the head commit and the required checks. It checks `may_runner_write` and its stop switch before each push and each merge (REQ-RUN-01). It never merges a pull request of another author.

## 5. What stays with a person

These stay with a person, whatever the automation does:

1. Gate verdicts: Gate 1 and Gate 2 (C-10, C-32 one-person mode). The row that records a verdict is dangerous (section 1.2 (f)), so Stephen approves the pull request that adds it.
2. Database pushes: a migration reaches the main database only by Stephen's per-push authorization (DEC-066). The row that records it is dangerous.
3. Spending and provisioning.
4. Tags and releases.
5. Changes to approved texts: only a Gate 1 verdict lets them in. A pull request that changes an approved text is dangerous, so it needs Stephen's approval on its head commit, and then the agent merges it. The `gate` check fails on approved-content drift, and the approved paths are read from the base branch.
6. Choices the approved text does not settle: the agent asks them as questions (DEC-104).
7. Every other dangerous pull request: Stephen approves each one (section 1.3).

## 6. Implementation tasks (an ordered list, no dates)

The coordinator's draft patches (dec391-narrowing-draft.patch and dec391-sddtoml-commit.patch, kept outside the repository) are the starting point. They narrow the exemption for every exempt author. The tasks below narrow it for the agent account only.

1. `governed_paths.py`: `enforcement_changes(root, base, head)` and `text_at()` take a tree id or a commit id; WATCHED gets the tools of section 3.4 with its test; `dangerous_changes(root, base, head)` per sections 3.2 to 3.5, with the merge result, `--no-renames`, the approved paths from the base branch and the records rows. The GOD grant token joins the records grammar, and `status.py` asks for it in a decision row that grants GOD (section 3.5). Tests. This changes `governed_paths.py`, so the pull request carries the `[gate-change]` token.
2. `review_evidence.decide()` and `judge()` call `dangerous_changes` only for the account that `[roles] agent_account` names, casefolded. "Cannot tell", `SystemExit` included, fails closed, with the one-line message when `governed_paths.py` is missing. Tests: each kind of dangerous change by the agent fails with no approval and passes with Stephen's approval on the head commit; the agent's ordinary change passes with none; `zintaen` turns the kit off with none (U-57 B); an author who is not exempt does not change; "cannot tell" fails closed; the agent's dangerous change fails with no approval while the kit is off.
3. Kit-off guard: `judge()` guards every workflow file while the kit is off (kit-off-workflow-gap). Tests, and the AC-MOD-07 fixture with the agent account.
4. The kit ships `governed_paths.py` (`sdd_init.TOOLS`), with its release test and the kit documents, which also tell an installed project to set `agent_account` and `approval_optional_authors` together (section 3.11).
5. The configuration test of section 3.11 for CyberOS.
6. `review-evidence.yml`: `fetch-depth: 0`, the head fetch, the time limit, and the correction of residual (2) (DEC-151).
7. `sdd/sdd.toml`: `cyberskill-agent` joins `[review] approval_optional_authors` and becomes `[roles] agent_account`. Before this pull request merges, task 10 part 1 is done, and the analyst reads back the ruleset of `impl/first-wave` from the API and records it (the code-owner rule, the required checks, no bypass actor). This task closes agent-approval-exempt.
8. Track B texts, in the pull request of task 7: AGENTS.md, `.claude/agents/*.md`, `docs/guide/*.md` and the CODEOWNERS header. So AGENTS.md never describes the old rule after the exemption is set.
9. Stephen turns on "Allow auto-merge", with the decision row before and the read-back after (DEC-122).
10. Probes and read-backs, each recorded from the API. Part 1, before task 7: (a) an agent pull request that changes `review-evidence.yml` to `exit 0` stays BLOCKED without a code owner's approval, and is then closed without merge; (b) a workflow on an unmerged branch tries to create a check run named `review-evidence` on another pull request, and the record says whether the ruleset accepts it. Part 2, after task 9: (c) an agent pull request with a dangerous change fails `review-evidence` with no approval; (d) an ordinary agent pull request merges by auto-merge after its checks pass.
11. Commits by another account: `review_evidence.foreign_commits()` per section 3.12, called by `decide()` and `judge()` for every exempt author. Tests: an exempt author's pull request with only that author's commits passes with no approval; with one commit by another login it fails with no approval and passes with an approval; a commit with no login, an API failure and a list of 250 commits each fail closed; `web-flow` as committer with the author's login passes; the same results while the kit is off.
12. Changes to the tasks of SDD-RUN-01 and SDD-AGT-01, built in those packages, not in SDD-MERGE-01: T-RUN01-03 gets the merge steps of section 4.7 (tests with a test double for the code host: auto-merge only at zero review findings, the auto-merge read-back before each push, a dangerous pull request waits for the request and the approval read-back, the stop switch before a merge); T-AGT01-01 and T-AGT01-02 get the request kind `dangerous_merge` with `who_grants` naming S. The runner merges nothing until task 7 merges.

Tasks 11 and 12 have the next numbers, so the earlier numbers keep their meaning. Task 11 is built before task 7, in pull request 1. Batching (DEC-409 standard 3, C-37): SDD-MERGE-01 goes out in two pull requests, not one. Pull request 1 holds tasks 1 to 6 and task 11. It is dangerous and a gate change, and it needs a code owner's approval for `review-evidence.yml`. Pull request 2 holds tasks 7 and 8. Reason for the split: the narrowing is on the base branch, tested and probed (task 10 part 1) before the account is exempt. Also, Stephen can remove the exemption alone with one revert of pull request 2, and the code stays. Task 9 is Stephen's setting change, not a pull request.

## 7. Risks and their controls

| Risk | Control |
|---|---|
| 1. Code that no human reviewed reaches `impl/first-wave`. | Residual risk, accepted by Stephen (DEC-425 answer 2), named in the new baseline R-row. No required check reads the independent review, and GitHub does not enforce it. The control is agent discipline: an independent agent review (a session that did not see the work) covers each head commit, and the agent turns on auto-merge only at zero findings, lows included. The required checks `gate` and `review-evidence` must pass. Stephen accepts each package at Gate 2 on its exact delivery. |
| 2. The agent weakens its own gate in an ordinary-looking pull request. | Every dangerous change needs Stephen's approval: the gate rules, `/.github/`, all of `sdd/sdd.toml`, every tool that a required check runs and its imports, the approved texts and the rows with Stephen's acts. The list comes from `governed_paths.py` only, and `review-evidence` runs the base copy of `review_evidence.py`, which reads the approved paths and WATCHED from the base branch. Two pull requests cannot remove the narrowing, because the first one that changes `review_evidence.py` or a module it imports is dangerous. |
| 3. A pull request changes `review-evidence.yml`, which then runs its own copy. | The ruleset code-owner rule (`require_code_owner_review`) blocks the merge without a code owner's approval (PRG-965). The analyst reads the ruleset back before task 7, and task 10 part 1 (a) probes it. |
| 4. A new commit lands after the review and merges by auto-merge. | Residual risk, accepted by Stephen (DEC-425 answer 2), named in the new baseline R-row. GitHub does not turn auto-merge off on a push by an account with write access, and `cyberskill-agent` has Contents write (DEC-389). The control is agent discipline with a read-back: before each push the agent reads the auto-merge state through the API and pushes only when it is off (section 4.3). `review-evidence` and `gate` run on each new head. |
| 5. A workflow on an unmerged branch creates a check run named `review-evidence`. | Not yet known (`review-evidence.yml` residual (3)). The agent token keeps Workflows write (DEC-389; DEC-428 answer 2), and so does the runner's token. Residual risk, accepted by Stephen, named in the new baseline R-row. Task 10 part 1 (b) probes it before the exemption, and the analyst records the result. When the probe shows that such a check run satisfies the ruleset, that is a new fact: the analyst records it and asks Stephen again. The answer of DEC-428 does not change by itself. |
| 6. The agent pushes commits to an open pull request of `zintaen`, which is exempt, and the pull request merges with no approval. | Closed by task 11 (DEC-428 answer 3): a commit by another account removes the exemption, so the pull request needs an approval. The agent also never turns on auto-merge for, and never merges, a pull request of another author (section 4.5). |
| 7. The check cannot tell whether a pull request is dangerous (no history, no head commit, an installed project without `governed_paths.py`). | Fail closed: the pull request by the agent account needs an approval. |
| 8. `zintaen`, an exempt owner, still turns the kit off alone (U-57 B). | Kept on purpose: the direction is about the agent account. CyberOS does not use the kit's off setting (C-37). |
| 9. A missed error reaches the build. | Gate 2 acceptance by Stephen; DEC-408 (no Gate 2 candidate while a low is open); the staging run after a batch with migrations. |
| 10. Stephen withdraws the direction. | C-37 already says how: a decision row, after which the agent commits locally and Stephen pushes, opens and merges. One revert of pull request 2 removes the exemption. |
| 11. The runner merges with no person present. | The same controls as rows 1 and 4, with the runner's own: the independent review run at zero findings, the stop switch and `may_runner_write` before each merge, the spending caps, and a dangerous pull request that waits for Stephen's approval. Residual risk, named in the new baseline R-row. |

## 8. Questions before Gate 1

Answered by DEC-425, and removed from this list:

- Which agent pull requests need Stephen's approval: only dangerous ones (section 1.2).
- A mechanical control for the independent review: none; Stephen accepts the risk (section 7 rows 1 and 4).
- Who merges an approved dangerous pull request: the agent (section 4.4).
- The merge of an approved package (old question 3): the agent, after Stephen's approval on its head commit (section 5 item 5).
- Scope: every project that sets `agent_account` (section 1.8).

Answered by DEC-428, and removed from this list:

- The runner: it merges by the same rule; ADR-019 and REQ-RUN-01 change (sections 1.10, 2 and 4.7).
- Workflows write on the agent token: kept (section 7 row 5).
- Commits by another account on a pull request of an exempt author: the pull request needs an approval (sections 1.11 and 3.12, task 11).

The analyst chose that the exceptions of the agent account also hold while the kit is off (section 1.9). This revision closes demo-left-texts (DEC-362): the approved texts and CODEOWNERS no longer name Demo.

Two questions go with the recommendation, as Stephen said (DEC-428). He confirms them at Gate 1:

1. Where the departure from U-57 B lands: (A) a baseline v0.10 delta, accepted before this Gate 1. The baseline governs, so the spec cannot differ from it. The delta also carries the D-077 change and the commit rule (section 2).
2. The package key and its scope: (A) SDD-MERGE-01 with tasks 1 to 11, the kit-off guard (task 3) included, for one rule in one package.

## 9. Order of steps (an ordered list, no dates)

1. An independent agent review of this revision, then fixes until zero findings.
2. The baseline v0.10 delta (section 8 question 1), reviewed and accepted.
3. The analyst asks the GOD dev mode revision's question on the version numbers (sdd/plan/ops/revision-god-dev-mode-draft.md section 8 question 5), because both revisions change the constitution and the baseline.
4. The analyst writes the package: the approved texts of section 2, constitution v0.12 included, reviewed to zero findings.
5. Gate 1 (one-person mode), where Stephen confirms the two questions of section 8. Gate 1 approves the v0.12 text. v0.10 governs until the adoption in step 8.
6. Pull request 1 (tasks 1 to 6 and 11), then task 10 part 1, then the ruleset read-back.
7. Pull request 2 (tasks 7 and 8) merges with Stephen's approval.
8. Stephen adopts constitution v0.12 under C-31 in the decision row that follows the merge of pull request 2. v0.11 is never adopted. DEC-423 ends with this row.
9. Task 9, then task 10 part 2.
10. SDD-AGT-01 and SDD-RUN-01 build to the changed task rows of task 12. The runner merges nothing before task 7 merges.
11. The open items close: revision-agent-merge-path at Gate 1; kit-off-workflow-gap with task 3; agent-approval-exempt with task 7; v011-adoption and demo-left-texts with the adoption in step 8.

Note for the pull request description: commit f79b963ee names PRG-2855 to PRG-2857 in its subject; merge 090db57cf renumbered those rows to PRG-2868 to PRG-2870.
