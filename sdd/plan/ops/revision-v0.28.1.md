---
id: REV-SDD-028-1
title: Revision v0.28.1 - change manifest (review-evidence and gate as required workflows of an organization ruleset; the Workflows permission back for the agent's token)
date: 2026-12-10
status: candidate for Gate 1 (not approved)
derives_from: DEC-479 (Stephen's answer of 2026-12-10 about 01:19 +07, as the coordinator relayed it); DEC-440; PRG-2991 (probe (b) of T-MERGE01-10); baseline v0.10 R-67; spec REQ-MERGE-01 to 03; plan section 31; ADR-007; constitution C-37 (v0.13)
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/batch-14-2026-12-10
---

# Revision v0.28.1 - required workflows for the two required checks

This branch is made from origin/impl/first-wave at 220d7b07b. It records DEC-477 to DEC-479. Its rows are provisional until the merge slot (DEC-178).

The problem. The probe of PRG-2991 showed that a workflow on an unmerged branch can create a check run named `review-evidence` with the conclusion success, from the app that the branch ruleset requires (baseline v0.10 R-67). DEC-440 then took the Workflows permission from the agent account's token, so Stephen commits each workflow change himself. DEC-479 asks for the option that DEC-440 did not choose. The required check becomes a required workflow of an organization ruleset. It runs from the organization's `.github` repository, not from the pull request's branch. Then the agent account's token can get the Workflows permission back, and Stephen only approves.

The same probe applies to `gate`: a branch workflow can create a `gate` check run with the conclusion success, and then a pull request that is not dangerous could merge with tests that never ran. So this revision moves both checks (reading Q2).

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.35. Section 32: REQ-MERGE-04 (P), the required workflows of CyberSkill's installation; AC-MERGE-04, the probe (baseline v0.10 already uses AC-MERGE-03). Section 16: one "Decided for SPEC v0.35" paragraph. Section 17: one trace row | DEC-479 |
| `sdd/plan/plan.md` | version 0.40 (derives from spec v0.35). Section 1: one order bullet. Section 6: row MERGE-03. Section 31: the paragraph "Required workflows" (items 1 to 9) and its residual risks (a) to (d); Mechanism item 7 also re-runs `gate` | DEC-479 |
| `sdd/tasks/tasks.md` | version 0.40 (derives from spec v0.35 and plan v0.40). Section 1: the row "v0.28.1 package". Section 42: T-MERGE01-15 to -18; the phase close says that SDD-MERGE-01's Gate 2 does not wait for them | DEC-479 |
| `sdd/plan/adr/ADR-007-delivery-controls-and-evidence-custody.md` | status and derives_from: revision v0.28.1. Decision 10: the required workflows. The residual R-67 sentence: the probe answered it | DEC-479; PRG-2991 |

The constitution does not change (reading Q3). The baseline does not change: R-67 said "a new fact is put to Stephen again", and DEC-440 and DEC-479 are that.

## 2. What Stephen sets himself

Each setting has a decision row before it and a read-back row after it (C-37, DEC-122). The decision rows can be one row for the whole list. GitHub offers the rule for this repository: the organization ruleset `org-commit-identity` (27433105) already requires `commit-identity.yml` of the `.github` repository on this branch (DEC-390).

1. The organization's `.github` repository (public). Today it has no repository ruleset; `require_code_owner_review` false comes from the organization ruleset `org-commit-identity`, which does not change. Stephen creates a new repository ruleset on `main` of the `.github` repository: a pull request for each change, `require_code_owner_review` true, `dismiss_stale_reviews_on_push` true, no bypass actor. Its root `CODEOWNERS` already names `@zintaen @Ryan-LT @Justin-CyberSkill` for `/.github/workflows/`, and its `*` line names a team. Stephen adds the line `/CODEOWNERS @zintaen @Ryan-LT @Justin-CyberSkill`, so that the team alone cannot remove the workflow line. GitHub does not let an author approve his own pull request, so a backup code owner approves Stephen's change there, on its current head commit, as C-37 asks for the workflows that produce the required checks. The agent account has no write access to this repository. The read-back lists each account and team with write access to it.
2. He commits the two workflow files of T-MERGE01-15 there, through its pull request. In this repository, T-MERGE01-15 is one dangerous pull request. Stephen commits the change of `review-evidence-rerun.yml` in it (DEC-440 applies to that file only). The agent commits the copy under `sdd/required-workflows/`, the dangerous-path rule for it in `governed_paths.py`, its owner line in `CODEOWNERS` and the re-run line of `AGENTS.md`.
3. A new organization ruleset for this repository's integration branch (both names until T-MERGE01-14): "Require workflows to pass before merging", with the two files from the default branch of the `.github` repository, no bypass actor, "do not require workflows on creation" on. He creates it during the probe, after the probe pull request is open, because GitHub Docs describe that case: a required workflow does not run on a pull request that is open when the rule is created.
4. The organization setting "Allow GitHub Actions to create and approve pull requests": off.
5. A read-back of the tag rulesets `protect-sdd-release-tags` and `protect-kit-release-tags` and their bypass teams, which must not include the agent account. Reason: with Workflows write, the agent could push a commit with a changed release workflow and a tag on it, and the `release` or `kit-release` environment admits a run from that tag.
6. The secrets that a branch workflow can read: repository and organization secrets, and the secrets of each environment with no branch or tag policy (today `Preview`, `Production` and `copilot`). Each such environment gets a policy, or its secrets are removed. `COMMIT_IDENTITY_APP_KEY` stays (reading Q4). No cloud identity trust (OIDC) may accept a token of this repository.
7. After the probe (section 3) passes: the Workflows permission back for the agent account's token.

The branch ruleset `protect-impl-first-wave` keeps `gate` and `review-evidence` as required status checks with up-to-date branches (reading Q5).

## 3. The read-back and the probe

- The read-back rows of items 1 and 3 to 6 come from the API (`gh api`), each with its source. They include the organization's plan, each account and team with write access to the `.github` repository, its `CODEOWNERS` lines, and the blob SHA of each required file against the copy under `sdd/required-workflows/`.
- The probe (T-MERGE01-17, AC-MERGE-04). A run is a run of a required workflow when its `workflow_url` contains `/actions/required_workflows/`; the path and the name do not tell, because the required files keep the names of the local workflows. The agent opens a probe pull request that changes no path under `.github/`. Stephen pushes a separate test branch with a workflow that creates check runs named `review-evidence` and `gate`, conclusion success, on the head commit of the probe pull request (the agent account's token cannot push a workflow while DEC-440 holds). Read 1, before the new ruleset exists: mergeable, which shows that the probe can fail. Then Stephen creates the ruleset, active, with a decision row and a read-back. Read 2: the runs API shows no run of a required workflow for the head, beside the forged check runs; `gate` and `review-evidence` succeed as required status checks; the base tip has not changed. This is the case that DEC-440 names. Read 2 must be blocked, so the block comes from the workflows rule. If read 2 finds a run of a required workflow, the probe is not valid: Stephen disables the ruleset, and the probe starts again with a new probe pull request. Read 3, after a new commit: the required workflows succeed, the forged check runs stay on the earlier head, and the pull request is mergeable. Stephen submits a review with a comment only; the read shows a new attempt of each `review evidence` run of the head, with its conclusion. Read 4 tests the main threat after DEC-440 ends: the agent pushes a commit with a dangerous change outside `.github/`, with no approval, and the required `review-evidence` run fails. Then the test branch's workflow creates forged success check runs named `review-evidence` and `gate` on that head. GitHub Docs ("Troubleshooting required status checks") say that such a check run can join any check suite on the commit, so the record names the check suite that each one joined. Read 4 must be blocked. Then the probe pull request is closed and its branches are deleted. If read 2 or read 4 is not blocked, Stephen disables the ruleset again and the package stops: DEC-440 holds.
- The read-back of item 7: the agent pushes a workflow change to a test branch, and the push is accepted.

## 4. What the required workflows do differently

A required workflow runs only on `pull_request` events of the types opened, synchronize and reopened. GitHub ignores the branch and type filters of the file. It does not run the workflow on events that the repository's token starts. Sources: the GitHub Enterprise Cloud Docs pages "Available rules for rulesets" and "Troubleshooting rules" (docs.github.com/en/enterprise-cloud@latest/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/); the Free, Pro and Team versions of these pages have no such section, and the read-back records the organization's plan. So the `edited` and `ready_for_review` triggers of `review-evidence.yml` are lost. When a pull request changes its base, only the re-run before each merge (REQ-MERGE-04, for `gate` and `review-evidence`) or a close and reopen judges it again. The up-to-date rule of the branch ruleset stays, because the required status checks stay. A pull request that is open when the rule is created has no run until a push, a branch update or a reopen; the pull request of DEC-478 can be one. The `pull_request_review` path stays through `review-evidence-rerun.yml`, which finds the runs by `head_sha` and workflow name. After the cleanup, a pull request into a branch other than the integration branch gets no `gate` run.

## 5. Readings for Stephen to confirm at Gate 1

- Q1. Where the two workflows run from. Recommended A: the default branch of the `.github` repository, protected by its own ruleset with code-owner review, with no write access for the agent account. Option B: a fixed commit of the `.github` repository; each change of the workflows is then also a change of the organization ruleset (a decision row and a read-back each time).
- Q2. Which checks move. Recommended A: both `review-evidence` and `gate`. Option B: only `review-evidence`, as DEC-479 names it; then a branch workflow can still create a `gate` check run with the conclusion success, and a pull request of the agent that is not dangerous could merge with tests that did not run (a residual to accept).
- Q3. The constitution. Recommended A: no change; C-37's "required checks `gate` and `review-evidence`" covers the same checks when the organization ruleset requires them as workflows, and its code-owner sentence holds through the `CODEOWNERS` of the `.github` repository (ADR-007 Decision 10). Option B: a constitution revision that names the required workflows (v0.14, adopted by Stephen under C-31).
- Q4. Items 4 to 6 of section 2 as conditions before the Workflows permission comes back, with one exception. `COMMIT_IDENTITY_APP_KEY` stays readable to a branch workflow, because the required `commit-identity` workflow needs it. Its App has Members: read only (plan residual (d)). Recommended A: yes, with that exception. Option B: restrict that secret too, which needs a change of `commit-identity` first. Option C: give the permission back after the probe only, and accept the tag and secret residuals.
- Q5. The local workflows of this repository after the probe. Recommended A: remove `review-evidence.yml` and the `pull_request` trigger of `sdd-gate.yml`, and keep `gate` and `review-evidence` as required status checks of the branch ruleset with up-to-date branches; the required workflows' check runs carry those names, so each pull request runs the checks once and the up-to-date rule stays. Option B: keep the local workflows as a second layer; each pull request runs the checks twice, and the local workflows make no difference to a forged check run.

## 6. Path to governing (one-person mode)

Independent agent review rounds until none of medium or higher is open; then the Gate 1 question to Stephen naming the package commit, the scope (SDD-MERGE-01, T-MERGE01-15 to -18, Gate 2 package SDD-MERGE-01 part 2), one-person mode with the overrides of DEC-283, the risks of section 8 and the readings Q1 to Q5. His verdict is recorded with gate and override tokens and `risks:`. No constitution adoption comes with it when Q3 is A.

## 7. Build work after Gate 1

1. T-MERGE01-15: the implementer prepares the two workflow files, the copy under `sdd/required-workflows/` and the change of `review-evidence-rerun.yml`, with an independent review; Stephen commits them.
2. T-MERGE01-16: Stephen's settings of section 2, items 1 and 4 to 6, with their rows.
3. T-MERGE01-17: the probe, with the creation of the new ruleset (item 3).
4. T-MERGE01-18: item 7, then one dangerous pull request that ends the pull-request runs of the local workflows, makes `governed_paths.py` read the copy, and changes the texts that name DEC-440 as in force.

Until step 4 the current workflows and DEC-440 stay as they are; the K1 and SDD release splits go ahead under DEC-478. The open item dec440-runner-workflows (the runner's token) stays open.

## 8. Risks

- R1. The probe may show that a forged check run satisfies the rule (read 2 or read 4). Then the package stops at T-MERGE01-17, the new ruleset is disabled, and DEC-440 holds.
- R2. A workflow on an unmerged branch still runs with the repository's token. It can create check runs of other names, which no rule requires (plan residual (a)), and it can read `COMMIT_IDENTITY_APP_KEY` (plan residual (d)).
- R3. A change to the `.github` repository changes both checks for every later pull request. Its ruleset and its code owners are the control (plan residual (b)).
- R4. The organization owners other than Stephen (DEC-130) can change the organization rulesets, as they can change the branch ruleset today (plan residual (c)).
- R5. The lost `edited` and `ready_for_review` triggers (section 4): a retargeted pull request keeps the result of its old base until the re-run before the merge.
- R6. With Workflows write, the agent's dangerous pull request still needs Stephen's approval; a pull request that changes `.github/` also needs a code owner's approval (C-37). The change of DEC-479 is who commits, not who approves.

## 9. Review history

Candidate 1 (5ef462b59): drafted by the analyst session of 2026-12-10.

Round 1 (independent agent, on 5ef462b59, with GitHub Docs): 3 high, 5 medium, 11 low. Candidate 2 answers all of them: H1 DEC-478 without angle brackets; H2 the probe with `[skip ci]`, no `.github/` change and three merge-state reads; H3 the `CODEOWNERS` of the `.github` repository with the backup code owners; M1 section 4 and plan item 2, the lost triggers; M2 the eight jobs of `gate`, no cancel-in-progress, `sdd-gate.yml` keeps its push runs; M3 the re-run by workflow path, in T-MERGE01-15; M4 the files of T-MERGE01-18; M5 the environments with no policy and OIDC; L1 the existing tag rulesets; L2 each job skips the `.github` repository; L3 no write access, with a permission read-back; L4 the phase close; L5 Mechanism item 7; L6 residuals (a) to (c) as baseline candidates; L7 "expected"; L8 dec440-runner-workflows stays open; L9 open pull requests; L10 Q5; L11 one term, "Decision 10", shorter task cells.

Round 2 (independent agent, on e5bb94bde): 0 high, 7 medium, 6 low. Candidate 3 answers all of them: M-1 the rule is offered (DEC-390, `org-commit-identity`), a new ruleset with "do not require workflows on creation"; M-2 the probe opens before the ruleset is active, three reads with the runs API, no `[skip ci]`; M-3 the re-run by `head_sha` and workflow name, local runs kept until T-MERGE01-18; M-4 `COMMIT_IDENTITY_APP_KEY` in Q4 and residual (d); M-5 the required status checks stay with up-to-date branches (Q5), and the re-run before a merge covers `gate`; M-6 the copy under `sdd/required-workflows/` that `governed_paths.py` reads; M-7 AC-MERGE-04; L-1 the root `CODEOWNERS` and code-owner review on the `.github` ruleset; L-2 "Decision 3" and the conditions in Decision 10; L-3 the package SDD-MERGE-01 part 2; L-4 shorter sentences; L-5 pull requests into other branches; L-6 backticks.

Round 3 (independent agent, on 4d678a76c, with GitHub Docs and read-only `gh api`): 0 high, 7 medium, 11 low. Candidate 4 answers all of them: M1 read 4, a failed required run with forged check runs on the same head; M2 the new organization ruleset is created during the probe, after the probe pull request is open, and a run at read 2 makes the probe not valid; M3 a required run is known by `workflow_url`, and the required files keep the names `review evidence` and `sdd gate`; M4 REQ-MERGE-04 states the re-run of `gate` and `review-evidence`, Mechanism item 7 and plan item 7 name the runs, and T-MERGE01-15 changes the re-run line of `AGENTS.md`; M5 a new repository ruleset on `main` of the `.github` repository with code-owner review and stale approvals dismissed, `org-commit-identity` unchanged; M6 the `/CODEOWNERS` line and a read-back of write access; M7 T-MERGE01-15 makes `sdd/required-workflows/` a dangerous path with a test; L1 the Enterprise Cloud pages and the organization's plan in the read-back; L2 `ready_for_review`; L3 the head commit of the probe pull request; L4 read 3 and the review; L5 read 2 records the status checks and the base tip; L6 the evidence of pull request #664 and a read-back after T-MERGE01-18; L7 the next record row says that AC-MERGE-03 of candidate 1 is AC-MERGE-04; L8 "local workflows" and "the copy"; L9 shorter sentences and the active voice; L10 DEC-440 for `review-evidence-rerun.yml` only; L11 the `CODEOWNERS` change moves to T-MERGE01-15.
