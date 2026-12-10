---
id: REV-SDD-028-2
title: Revision v0.28.2 - change manifest (one bypass actor for Stephen's own changes in the organization's `.github` repository, in one-person mode)
date: 2026-12-10
status: candidate for Gate 1 (not approved)
derives_from: DEC-481, DEC-482, DEC-483 (Stephen's answers of 2026-12-10 about 15:13 and 20:46 +07, as the coordinator relayed them); DEC-480 (Gate 1 of v0.28.1); DEC-283 (one-person mode); DEC-441, DEC-445 and DEC-447 (the Organization admin bypass on the integration branch, and the standing GOD row for it); DEC-443; constitution C-37 (v0.13); spec REQ-MERGE-04; plan section 31 "Required workflows" item 4; ADR-007 Decisions 6 and 10; T-MERGE01-15
owner: Stephen Cheng (Gate 1 and the adoption of constitution v0.14); Claude (analyst, draft)
branch: analyst/v0282-2026-12-10
---

# Revision v0.28.2 - the bypass actor of the `.github` repository

This branch is made from origin/impl/first-wave at 1deb9e47b. It records DEC-481 to DEC-483. Its rows are provisional until the merge slot (DEC-178).

The problem. Revision v0.28.1 (Gate 1 DEC-480) moves `gate` and `review-evidence` to required workflows that run from the organization's `.github` repository. Its approved text gives that repository a ruleset with code-owner review and no bypass actor (plan section 31 item 4, T-MERGE01-15). GitHub does not let an author approve his own pull request, so each change that Stephen makes there needs the approval of a backup code owner, Ryan-LT or Justin-CyberSkill (C-37 for the workflows that produce the required checks). Stephen answered that he merges his own pull requests there with his organization admin rights (DEC-482). The coordinator told him that the approved text does not allow it, and he chose a revision for the bypass.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/constitution.md` | version 0.14 (draft for Stephen's adoption, C-31). C-37 gets one paragraph, "The `.github` repository": in one-person mode the ruleset of that repository has one bypass actor, Stephen's own account or a team with him as its only member, for pull requests only; Stephen's own change merges by it in place of another code owner's approval, with the agent review before the merge and a read-back row after it; it is not a GOD override; a change by another author still needs another code owner's approval; the bypass actor goes when one-person mode ends. The header lines status and adoption | DEC-482 |
| `sdd/specs/sdd-first-gui/spec.md` | version 0.36. REQ-MERGE-04: one sentence for Stephen's own changes in the `.github` repository. Section 16: one "Decided for SPEC v0.36" paragraph. The constitution header line | DEC-482 |
| `sdd/plan/plan.md` | version 0.41 (derives from spec v0.36). Section 1: one sentence. Section 31 "Required workflows" item 4: the settings of DEC-481, the bypass actor and why a team, the merge by the bypass with its agent review and read-back row, the read-back of the bypass list and the team. Residual risk (e) | DEC-481, DEC-482 |
| `sdd/tasks/tasks.md` | version 0.41 (derives from spec v0.36 and plan v0.41). Section 1: the row "v0.28.2 package". T-MERGE01-15: the settings, the bypass actor, the `CODEOWNERS` pull request before the workflow pull request, each merged by the bypass, and the read-back after each | DEC-481, DEC-482 |
| `sdd/plan/adr/ADR-007-delivery-controls-and-evidence-custody.md` | status and derives_from. Decision 6: the `.github` repository is outside it. Decision 10: the bypass actor and why a team. One more alternative (the backup code owner's approval, replaced for Stephen's own changes). One more consequence | DEC-482 |

The architecture and the other ADRs do not change. DEC-481 and DEC-483 need no change of the approved text: DEC-481 agrees with item 4 and adds the two default rules Restrict deletions and Block force pushes; in DEC-483 the pull request is opened by the agent account, so Stephen is not its author, and his approval is the one that REQ-MERGE-01 and C-37 ask for.

## 2. The bypass actor

GitHub Docs ("Creating rulesets for a repository", section on bypass permissions) list these as eligible on the settings page: repository admins, organization owners and enterprise owners; the maintain or write role, or a custom role based on the write role; teams, except secret teams; GitHub Apps; and Dependabot. The REST page "Repository rules" also lists the actor type `User`. This revision did not test `User`, because the review made no writes. The mode "For pull requests only" makes the actor open a pull request for each change, and then lets it merge that pull request past the rules of the ruleset.

- The Organization admin role (as DEC-441 uses it on the integration branch) also covers the other organization owners, duc-minhpham and quang-luu-cyberskill (DEC-130).
- The Repository admin role covers each organization owner too, and each account with admin on that repository.
- Stephen's own account (`User`) covers only him, and no one can add a member to it.
- A visible team with Stephen as its only member and maintainer and no child team covers only him. An organization owner can still add himself or a child team to it, as he can change the rulesets today (plan residual (c)).

So the actor is Stephen's account if GitHub accepts it when he creates the ruleset, and else the team (reading Q1 A). The decision row before the setting names which, and the team's name if a team is used.

The bypass sets aside only the repository ruleset of the `.github` repository. The organization rulesets that target its `main` stay in force for every actor, with no bypass actor: `org-commit-identity` (the required `commit-identity` workflow), `org-require-signed-commits` (signed commits), `baseline-default-branch` and `protect-long-lived-branches` (no deletion, no force push). The `gate` and `review-evidence` jobs skip the `.github` repository itself (plan section 31 item 1), so no check enforces the agent review there: the read-back row shows it after the merge.

## 3. The constitution

C-37 (v0.13) says that "a change to the workflows that produce the required checks always carries a code owner's approval other than its author's". Revision v0.28.1 kept that sentence for the `.github` repository (its reading Q3 A, ADR-007 Decision 10). A bypass merge of Stephen's own change departs from it. One-person mode (C-32, DEC-283) lets his gate verdict carry only the override of C-11 and of the evidence reviewer's parts of C-12, C-35, C-36 and C-40, so the verdict alone does not cover it.

Two ways cover it. (1) A standing GOD row, as DEC-445 does for the bypass actor of the integration branch: C-32 v0.13, "GOD over every rule", lets a GOD act set aside any clause of the constitution, C-37 included. The row carries override:C-37, the exact subject, the risks and the undo, and stays valid until Stephen removes the actor. (2) Constitution v0.14, which writes the bypass, its controls and its end into C-37, adopted by Stephen (C-31) with this Gate 1.

The package drafts (2) and recommends it (reading Q2 A). A GOD row is the record of a departure from a rule. This bypass is a designed control of the one-person project, with conditions for each use (the agent review before the merge, the read-back row after it) and an end (one-person mode). In C-37 it is visible where the rule is, and the next revision of C-37 must keep or remove it. If Stephen chooses (1) (option C), v0.14 is not adopted and stays a draft, C-37 v0.13 governs, and a GOD row as DEC-445 is recorded with the verdict.

## 4. Path to governing (one-person mode)

Independent agent review rounds until none of medium or higher is open, and the lows fixed. Then the Gate 1 question to Stephen names the package commit, the scope (SDD-MERGE-01, T-MERGE01-15 as changed), one-person mode with the overrides of DEC-283, the risks of section 6 and the readings Q1 to Q3. His verdict row carries the gate tokens and `risks:`, and resolves gate1-v0.28.2. The adoption row of constitution v0.14 comes with it when Q2 is A. Until both rows exist, the approved text of v0.28.1 holds, and Stephen does not start the `.github` pull requests of T-MERGE01-15.

## 5. Readings for Stephen to confirm at Gate 1

- Q1. The bypass actor. Recommended A: Stephen's own account if GitHub accepts it, and else a visible team with him as its only member and maintainer, in the mode "For pull requests only" (section 2). Option B: the Organization admin role, as on the integration branch (DEC-441); it also gives the bypass to the other two organization owners. Option C: the Repository admin role; it covers the organization owners too.
- Q2. How the departure from C-37 is covered. Recommended A: constitution v0.14, which adds the paragraph "The `.github` repository" to C-37, adopted with this Gate 1. Option B: no bypass; a backup code owner approves each change of Stephen's there, as the approved text of v0.28.1 says. Option C: a standing GOD row with override:C-37 for this bypass actor, as DEC-445 does for the integration branch, valid until he removes the actor; no constitution change (section 3).
- Q3. The end of the bypass. Recommended A: when one-person mode ends (C-32), the bypass actor is removed before the next change in the `.github` repository, and a code owner other than the author approves again. Option B: the bypass stays until a later revision removes it.

## 6. Risks

- R1. Stephen alone can change both required workflows, and so the checks of every later pull request of this repository. No second person approves his change there. The agent review before the merge is evidence, never an approval (C-08). The controls that remain: that review with no finding of medium or higher open, the read-back row after each merge with the merged commit and the blob SHA of each changed file, the copy under `sdd/required-workflows/` that this repository's `governed_paths.py` reads and that T-MERGE01-16 compares by blob SHA, and the listing at the monthly review (C-41).
- R2. The zintaen login stays in `gh` on Stephen's machine (DEC-441), and zintaen's SSH key is in ssh-agent there with no passphrase (DEC-443). An agent session that used them could open and merge a pull request in the `.github` repository by the bypass. Nothing technical prevents this; the read-back row after each merge shows it after the fact.
- R3. If a team is the actor, the other organization owners can add themselves or a child team to it, as they can change the rulesets today (plan residual (c)). The read-back of T-MERGE01-15 lists the team's members, maintainers, child teams and visibility, and each later read-back of that repository lists them again.
- R4. No check enforces the agent review in the `.github` repository, because `gate` and `review-evidence` skip it (section 2). Stephen confirms the review before each merge, and the read-back row names it.

Deletions and force pushes on `main` of the `.github` repository stay blocked for every actor by the organization rulesets `baseline-default-branch` and `protect-long-lived-branches`, which have no bypass actor; the two rules of DEC-481 repeat them.

## 7. Build work after Gate 1

T-MERGE01-15 as changed: the decision row of the settings names the actor (his account, or the team and its single member), then Stephen creates the ruleset (and the team, if needed), with a read-back row. His `CODEOWNERS` pull request merges by the bypass, after the agent review, with its read-back row. Then the workflow pull request, the same way. The rest of T-MERGE01-15 and T-MERGE01-16 to -18 do not change. The open item merge01-v0281-build covers this work.

## 8. Review history

Candidate 1 (f536c09f7): drafted by the analyst session of 2026-12-10 that starts at 20:49 +07.

Round 1 (independent agent, on f536c09f7, with GitHub Docs and read-only `gh api`): 1 high, 4 medium, 9 low. Candidate 2 answers all of them: H1 a standing GOD row (DEC-445) could cover the bypass, so section 3 and Q2 option C say so, and DEC-482 is corrected before merge (DEC-178); M1 the REST API lists `User`, so the actor is his account if GitHub accepts it, else the team; M2 C-37's "always" sentence names the exception; M3 standing.md lists DEC-481 to DEC-483; M4 T-MERGE01-15 says who reviews each `.github` pull request and how; L1 R4 is now a fact about the organization rulesets; L2 those rulesets stay in force; L3 child teams and visibility in the read-back; L4 DEC-443 in R2; L5 the spec trace row; L6 two steps in order; L7 no section sign; L8 the session:end row; L9 Decision 6 names DEC-445.
