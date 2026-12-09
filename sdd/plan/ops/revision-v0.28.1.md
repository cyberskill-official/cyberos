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

The problem. The probe of PRG-2991 showed that a workflow on an unmerged branch can create a check run named `review-evidence` with the conclusion success, from the app that the branch ruleset requires (baseline v0.10 R-67). DEC-440 then took the Workflows permission from the agent's token, so Stephen commits each workflow change himself. DEC-479 asks for the option that DEC-440 did not choose: make the required check a required workflow of an organization ruleset, which runs from the organization's `.github` repository and not from the pull request's branch. Then the agent's token can get the Workflows permission back, and Stephen only approves.

The same probe applies to `gate`: a branch workflow can create a `gate` check run with the conclusion success, and then a pull request that is not dangerous could merge with tests that never ran. So this revision moves both checks (reading Q2).

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.35. Section 32: REQ-MERGE-04 (P), the required workflows of CyberSkill's installation; AC-MERGE-03, the probe. Section 16: one "Decided for SPEC v0.35" paragraph. Section 17: one trace row | DEC-479 |
| `sdd/plan/plan.md` | version 0.40 (derives from spec v0.35). Section 1: one order bullet. Section 6: row MERGE-03. Section 31: the paragraph "Required workflows" (items 1 to 6) and the residual risks R-71 and R-72 | DEC-479 |
| `sdd/tasks/tasks.md` | version 0.40 (derives from spec v0.35 and plan v0.40). Section 1: the row "v0.28.1 package". Section 42: T-MERGE01-15 to -18; the phase close names them | DEC-479 |
| `sdd/plan/adr/ADR-007-delivery-controls-and-evidence-custody.md` | status and derives_from: revision v0.28.1. Decision 10: the required workflows. The residual R-67 sentence: the probe answered it | DEC-479; PRG-2991 |

The constitution does not change (reading Q3). The baseline does not change: R-67 said "a new fact is put to Stephen again", and DEC-440 and DEC-479 are that.

## 2. What Stephen sets himself

Each setting has a decision row before it and a read-back row after it (C-37, DEC-122). The decision rows can be one row for the whole list.

1. The organization's `.github` repository: its ruleset (a pull request for each change, code-owner review with Stephen as code owner, no bypass actor). The agent's token gets no access to this repository.
2. He commits the two workflow files of T-MERGE01-15 there, through its pull request.
3. An organization ruleset for this repository's integration branch (both names until T-MERGE01-14): "Require workflows to pass before merging", with the two files from the default branch of the `.github` repository, and no bypass actor.
4. The organization setting "Allow GitHub Actions to create and approve pull requests": off.
5. A tag ruleset: only Stephen creates `sdd-v*` and `kit-v*` tags. Reason: with Workflows write, the agent could push a commit with a changed release workflow and a tag on it, and the `release` or `kit-release` environment admits a run from that tag.
6. The list of repository and organization secrets that a branch workflow can read. Today the two signing keys are in the `release` and `kit-release` environments; the list must show no other secret.
7. After the probe (section 3) passes: the Workflows permission back for the agent's token.
8. After the cleanup pull request merges: `review-evidence` and `gate` out of the required status checks of the branch ruleset.

## 3. The read-back and the probe

- The read-back rows of items 1 and 3 to 6 come from the API (`gh api`), each with its source. If GitHub does not offer the rule of item 3 for this repository, the read-back row says so and the package stops there: DEC-440 holds (plan section 31 item 6). This was not checked in this session.
- The probe (T-MERGE01-17, AC-MERGE-03). Stephen pushes a test branch with a workflow that creates check runs named `review-evidence` and `gate`, conclusion success, on the head of a probe pull request (the agent's token cannot push a workflow while DEC-440 holds). The agent reads the merge state from the API: the pull request must stay blocked. A review on the probe pull request must re-run the required `review-evidence` workflow (`review-evidence-rerun.yml`). Then the probe pull request is closed and the branches are deleted.
- The read-back of item 7: the agent pushes a workflow change to a test branch, and the push is accepted.

## 4. Readings for Stephen to confirm at Gate 1

- Q1. Where the two workflows run from. Recommended A: the default branch of the `.github` repository, protected by its own ruleset, with no access for the agent's token; a change there needs Stephen's approval in that repository. Option B: a fixed commit of the `.github` repository; each change of the workflows is then also a change of the organization ruleset (a decision row and a read-back each time).
- Q2. Which checks move. Recommended A: both `review-evidence` and `gate`. Option B: only `review-evidence`, as DEC-479 names it; then a branch workflow can still create a `gate` check run with the conclusion success, and a pull request of the agent that is not dangerous could merge with tests that did not run (a residual to accept).
- Q3. The constitution. Recommended A: no change; C-37's "required checks `gate` and `review-evidence`" covers the same checks when the organization ruleset requires them as workflows (ADR-007 Decision 10). Option B: a constitution revision that names the required workflows (v0.14, adopted by Stephen under C-31).
- Q4. Items 4 to 6 of section 2 as conditions before the Workflows permission comes back. Recommended A: yes. Option B: give the permission back after the probe only, and accept the tag and secret residuals.

## 5. Path to governing (one-person mode)

Independent agent review rounds until none of medium or higher is open; then the Gate 1 question to Stephen naming the package commit, the scope (SDD-MERGE-01, T-MERGE01-15 to -18), one-person mode with the overrides of DEC-283, the risks of section 7 and the readings Q1 to Q4. His verdict is recorded with gate and override tokens and `risks:`. No constitution adoption comes with it when Q3 is A.

## 6. Build work after Gate 1

1. T-MERGE01-15: the implementer prepares the two workflow files with an independent review; Stephen commits them to the `.github` repository.
2. T-MERGE01-16: Stephen's settings of section 2, items 1 and 3 to 6, with their rows.
3. T-MERGE01-17: the probe.
4. T-MERGE01-18: item 7, then one dangerous pull request that removes this repository's copies and changes the texts that name DEC-440 as in force, then item 8.

Until step 4 the current workflows and DEC-440 stay as they are; the K1 and SDD release splits go ahead under DEC-478.

## 7. Risks

- R1. GitHub may not offer "Require workflows to pass before merging" for this repository or this plan. Then the package stops at T-MERGE01-16 and nothing else changes.
- R2. A workflow on an unmerged branch still runs with the repository's token. It can create check runs of other names, which no rule requires, and read the secrets outside the environments (section 2 item 6 makes that list empty) (plan R-71).
- R3. A change to the `.github` repository changes both checks for every later pull request. Its ruleset and its code owner are the control (plan R-72).
- R4. The organization owners other than Stephen (DEC-130) can change the organization rulesets, as they can change the branch ruleset today.
- R5. With Workflows write, the agent's dangerous pull request still needs Stephen's approval; a pull request that changes `.github/` also needs a code owner's approval (C-37). The change of DEC-479 is who commits, not who approves.

## 8. Review history

Candidate 1: drafted by the analyst session of 2026-12-10.
