## What
<!-- the change: its tasks or plan ids (T-…, RW-…), one commit per task, and the PRG rows that record it; batch the tasks of one feature or work package in one PR (C-37, DEC-086) -->

## Checks
<!-- what ran and passed: sdd/tools/precheck.sh, staging run (commit, counts), anything else -->

## Agent review
<!-- for PRs that change app/, sdd/tools/ or .github/: link the comment "Agent review — not a human review, not an approval" posted by a separate session that has not seen the work (evidence, never an approval; C-08) -->

## For the reviewer
<!-- only when a human review is requested: what to examine -->

Pull requests opened by Stephen merge when the required checks pass; a human review happens on request (C-37 v0.7, DEC-086). Any other pull request needs an approval of its latest commit by an account under `[review] approvers` in sdd/sdd.toml, other than its author; a message is optional (DEC-077, DEC-099). A pull request that changes `.github/`, Stephen's included, also needs a code owner's approval of its latest commit (.github/CODEOWNERS, DEC-097, DEC-150). A pull request with an agent review merges only with no finding of medium or higher severity open (rule A, DEC-122).
