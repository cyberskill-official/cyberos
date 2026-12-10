---
id: REV-SDD-028-2
title: Revision v0.28.2 - change manifest (one bypass actor for Stephen's own changes in the organization's `.github` repository, in one-person mode)
date: 2026-12-10
status: candidate for Gate 1 (not approved)
derives_from: DEC-481, DEC-482, DEC-483 (Stephen's answers of 2026-12-10 about 15:13 and 20:46 +07, as the coordinator relayed them); DEC-480 (Gate 1 of v0.28.1); DEC-283 (one-person mode); DEC-441 and DEC-447 (the Organization admin bypass on the integration branch); constitution C-37 (v0.13); spec REQ-MERGE-04; plan section 31 "Required workflows" item 4; ADR-007 Decisions 6 and 10; T-MERGE01-15
owner: Stephen Cheng (Gate 1 and the adoption of constitution v0.14); Claude (analyst, draft)
branch: analyst/v0282-2026-12-10
---

# Revision v0.28.2 - the bypass actor of the `.github` repository

This branch is made from origin/impl/first-wave at 1deb9e47b. It records DEC-481 to DEC-483. Its rows are provisional until the merge slot (DEC-178).

The problem. Revision v0.28.1 (Gate 1 DEC-480) moves `gate` and `review-evidence` to required workflows that run from the organization's `.github` repository. Its approved text gives that repository a ruleset with code-owner review and no bypass actor (plan section 31 item 4, T-MERGE01-15). GitHub does not let an author approve his own pull request, so each change that Stephen makes there needs the approval of a backup code owner, Ryan-LT or Justin-CyberSkill (C-37 for the workflows that produce the required checks). Stephen answered that he merges his own pull requests there with his organization admin rights (DEC-482). The coordinator told him that the approved text does not allow it, and he chose a revision for the bypass.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/constitution.md` | version 0.14 (draft for Stephen's adoption, C-31). C-37 gets one paragraph, "The `.github` repository": in one-person mode the ruleset of that repository has one bypass actor, a team that holds only Stephen's account, for pull requests only; Stephen's own change merges by it in place of another code owner's approval, with the agent review before the merge and a read-back row after it; it is not a GOD override; a change by another author still needs another code owner's approval; the bypass actor goes when one-person mode ends. The header lines status and adoption | DEC-482 |
| `sdd/specs/sdd-first-gui/spec.md` | version 0.36. REQ-MERGE-04: one sentence for Stephen's own changes in the `.github` repository. Section 16: one "Decided for SPEC v0.36" paragraph. The constitution header line | DEC-482 |
| `sdd/plan/plan.md` | version 0.41 (derives from spec v0.36). Section 1: one sentence. Section 31 "Required workflows" item 4: the settings of DEC-481, the bypass actor and why a team, the merge by the bypass with its agent review and read-back row, the read-back of the bypass list and the team. Residual risk (e) | DEC-481, DEC-482 |
| `sdd/tasks/tasks.md` | version 0.41 (derives from spec v0.36 and plan v0.41). Section 1: the row "v0.28.2 package". T-MERGE01-15: the settings, the bypass actor, the `CODEOWNERS` pull request before the workflow pull request, each merged by the bypass, and the read-back after each | DEC-481, DEC-482 |
| `sdd/plan/adr/ADR-007-delivery-controls-and-evidence-custody.md` | status and derives_from. Decision 6: the `.github` repository is outside it. Decision 10: the bypass actor and why a team. One more alternative (the backup code owner's approval, replaced for Stephen's own changes). One more consequence | DEC-482 |

The architecture and the other ADRs do not change. DEC-481 and DEC-483 need no change of the approved text: DEC-481 agrees with item 4 and adds the two default rules Restrict deletions and Block force pushes; in DEC-483 the pull request is opened by the agent account, so Stephen is not its author, and his approval is the one that REQ-MERGE-01 and C-37 ask for.

## 2. The bypass actor

GitHub Docs ("Creating rulesets for a repository", section on bypass permissions) list these as eligible for bypass: repository admins, organization owners and enterprise owners; the maintain or write role, or a custom role based on the write role; teams, except secret teams; GitHub Apps; and Dependabot. They do not list a single account. The mode "For pull requests only" makes the actor open a pull request for each change.

- The Organization admin role (as DEC-441 uses it on the integration branch) also covers the other organization owners, duc-minhpham and quang-luu-cyberskill (DEC-130).
- The Repository admin role covers each organization owner too, and each account with admin on that repository.
- A team that holds only `@zintaen`, visible (not secret), with Stephen as its only member and maintainer, covers only him. An organization owner can still add himself to the team, as he can change the rulesets today (plan residual (c)).

So the team is the narrowest actor that GitHub offers (reading Q1 A). The team needs no access to other repositories. Its name is Stephen's choice and goes in the decision row before the setting.

## 3. The constitution

C-37 (v0.13) says that "a change to the workflows that produce the required checks always carries a code owner's approval other than its author's". Revision v0.28.1 kept that sentence for the `.github` repository (its reading Q3 A, ADR-007 Decision 10). A bypass merge of Stephen's own change breaks it. One-person mode (C-32, DEC-283) lets Stephen's gate verdict carry the override of C-11 and of the evidence reviewer's parts of C-12, C-35, C-36 and C-40 only. C-37 is not among them, and C-32 does not list C-37 as a rule that a GOD override may bypass. A GOD act for each merge is therefore not available either. So this revision needs constitution v0.14, adopted by Stephen (C-31) with its Gate 1 (reading Q2 A). v0.13 governs until then.

## 4. Path to governing (one-person mode)

Independent agent review rounds until none of medium or higher is open, and the lows fixed. Then the Gate 1 question to Stephen names the package commit, the scope (SDD-MERGE-01, T-MERGE01-15 as changed), one-person mode with the overrides of DEC-283, the risks of section 6 and the readings Q1 to Q3. His verdict row carries the gate tokens and `risks:`, and resolves gate1-v0.28.2. The adoption row of constitution v0.14 comes with it when Q2 is A. Until both rows exist, the approved text of v0.28.1 holds, and Stephen does not start the `.github` pull requests of T-MERGE01-15.

## 5. Readings for Stephen to confirm at Gate 1

- Q1. The bypass actor. Recommended A: a visible team that holds only Stephen's account, in the mode "For pull requests only" (section 2). Option B: the Organization admin role, as on the integration branch (DEC-441); it also gives the bypass to the other two organization owners. Option C: the Repository admin role; it covers the organization owners too.
- Q2. The constitution. Recommended A: constitution v0.14, which adds the paragraph "The `.github` repository" to C-37, adopted with this Gate 1. Option B: no change of the constitution and no bypass; a backup code owner approves each change of Stephen's there, as the approved text of v0.28.1 says.
- Q3. The end of the bypass. Recommended A: when one-person mode ends (C-32), the bypass actor is removed before the next change in the `.github` repository, and a code owner other than the author approves again. Option B: the bypass stays until a later revision removes it.

## 6. Risks

- R1. Stephen alone can change both required workflows, and so the checks of every later pull request of this repository. No second person approves his change there. The agent review before the merge is evidence, never an approval (C-08). The controls that remain: that review with no finding of medium or higher open, the read-back row after each merge with the merged commit and the blob SHA of each changed file, the copy under `sdd/required-workflows/` that this repository's `governed_paths.py` reads and that T-MERGE01-16 compares by blob SHA, and the listing at the monthly review (C-41).
- R2. The zintaen login stays in `gh` on Stephen's machine (DEC-441). An agent session that switched to it could open and merge a pull request in the `.github` repository by the bypass. Nothing technical prevents this; the read-back row after each merge shows it after the fact.
- R3. The other organization owners can add themselves to the bypass team, as they can change the rulesets today (plan residual (c)). The read-back of T-MERGE01-15 lists the team's members, and each later read-back of that repository lists them again.
- R4. Not verified: whether the mode "For pull requests only" also keeps the rules Restrict deletions and Block force pushes in force for the bypass actor. The read-back reads the ruleset, but it does not test a deletion or a force push.

## 7. Build work after Gate 1

T-MERGE01-15 as changed: the decision row of the settings names the team and its single member, then Stephen creates the team and the ruleset, with a read-back row. His `CODEOWNERS` pull request merges by the bypass, after the agent review, with its read-back row. Then the workflow pull request, the same way. The rest of T-MERGE01-15 and T-MERGE01-16 to -18 do not change. The open item merge01-v0281-build covers this work.

## 8. Review history

Candidate 1: drafted by the analyst session of 2026-12-10 that starts at 20:49 +07.
