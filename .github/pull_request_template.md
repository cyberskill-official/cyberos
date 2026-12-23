## What
<!-- the change: its tasks or plan ids (T-…, RW-…), one commit per task, and the PRG rows that record it; batch the tasks of one feature or work package in one PR (C-37, DEC-086) -->

## Checks
<!-- what ran and passed: sdd/tools/precheck.sh, staging run (commit, counts), anything else -->

Not checked: <!-- each check that did not run or was blocked, and each part that nobody read, with the reason and the risk; "nothing" only when that is true -->

## Agent review
<!-- for PRs that change app/, sdd/tools/ or .github/: link the comment "Agent review — not a human review, not an approval" posted by a separate session that has not seen the work (evidence, never an approval; C-08) -->
<!-- A GOD holder's dangerous pull request (C-37 v0.16, REQ-MERGE-05, plan section 31 "A GOD holder acting as Stephen" item 2): this applies only while [roles] god in sdd/sdd.toml lists the agent account after Stephen's grant row. The session that reviewed posts the review as a new issue comment on the pull request (not a review), under the agent account's login. The first line of that comment takes the place of the heading above. It has this form and nothing else on the line:
Independent agent review (not human) - head <40-hex SHA>: <n> high, <n> medium, <n> low
Write the full 40-character head commit SHA in lowercase and the real counts. Only the latest comment of this form by the agent account counts. It takes the place of Stephen's approval only when it names the current head commit and all three counts are 0. Do not edit the comment: an edited comment does not count. An edit of a later comment by the agent account also stops the comment from counting. For a new head or new counts, post a new comment. After you post it, re-run each "review evidence" run of the head commit (gh run rerun), so that the check reads the comment. The comment does not count, and the pull request needs an approval by an account in [review] approvers, when the pull request carries a row or a change kept for Stephen (REQ-MERGE-06, a change of sdd/sdd.toml included), when a commit is not the holder's own signed commit, when the check cannot tell, and, while the kit is off, for a change of sdd/kit.py or of a workflow file. -->

## For the reviewer
<!-- only when a human review is requested: what to examine -->

Pull requests opened by Stephen merge when the required checks pass; a human review happens on request (C-37 v0.7, DEC-086). A pull request of the agent account (`[roles] agent_account` in sdd/sdd.toml) that is not dangerous needs no approval. It merges only when the independent agent review covers its latest commit with zero findings, lows included (REQ-MERGE-01, REQ-MERGE-03). These two exemptions hold only when each commit of the pull request is its author's own signed commit (REQ-MERGE-02). Any other pull request, a dangerous one of the agent account included, needs an approval of its latest commit by an account under `[review] approvers` in sdd/sdd.toml, other than its author; a message is optional (DEC-077, DEC-099). A pull request that changes `.github/` or `sdd/required-workflows/`, Stephen's included, also needs an approval of its latest commit by a code owner other than its author (.github/CODEOWNERS, DEC-097, DEC-150). A pull request with an agent review merges only with no finding of medium or higher severity open (rule A, DEC-122).

While Stephen's grant row lets the agent account hold GOD (C-32 and C-37 v0.16, REQ-MERGE-05), its dangerous pull request merges on the independent-review comment above in place of his approval, except for a pull request with a row or a change kept for him. A pull request of a holder that changes a path that .github/CODEOWNERS owns still needs the approval of a human code owner other than its author (Q26 A, DEC-503). A holder's GitHub approval never counts for review-evidence (Q29 A, DEC-503). The check enforces this only for the agent account. For a holder that is another account, it is a rule.
