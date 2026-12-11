---
id: REV-SDD-028-3
title: Revision v0.28.3 - change manifest (the bypass actors of the organization's `.github` repository have the mode "always"; merge commits only there)
date: 2026-12-11
status: candidate for Gate 1 (not approved)
derives_from: DEC-489 (Stephen's answer of 2026-12-11 about 13:13 to 13:15 +07, as the coordinator relayed it); DEC-490 (his answers of about 13:13 to 13:15 and 13:30 +07); DEC-486 and DEC-487 (Gate 1 of v0.28.2, constitution v0.14 adopted); DEC-488; PRG-3394, PRG-3407, PRG-3413, PRG-3416; constitution C-37 (v0.14); spec REQ-MERGE-04; plan section 31 "Required workflows" item 4; ADR-007 Decisions 5 and 10; T-MERGE01-15
owner: Stephen Cheng (Gate 1 and the adoption of constitution v0.15); Claude (analyst, draft)
branch: analyst/v0283-2026-12-11
---

# Revision v0.28.3 - the bypass mode "always" in the `.github` repository

This branch is made from origin/impl/first-wave at 2eeef8cc5 (the merge of PR #693). Its rows are provisional until the merge slot (DEC-178).

The problem. C-37 v0.14 (DEC-487), REQ-MERGE-04, plan section 31 item 4, ADR-007 Decision 10 and T-MERGE01-15 say that each bypass actor of the ruleset of the `.github` repository has the mode "For pull requests only". Version 62187106 of ruleset 29248426, by zintaen on 2026-12-11 at 12:26:34 +07, changed the mode of all three actors to `always`, with no decision row before it (PRG-3407). Stephen keeps the mode "always" and asks for this revision (DEC-489). Until Gate 1 approves it and its constitution is adopted, the ruleset differs from the approved text (item dotgithub-bypass-always). Stephen also answered that "Merge commits only" of C-37 covers the `.github` repository (DEC-490). DEC-490 opens no spec debt, but the approved text does not say it clearly, because the sentence comes after the paragraph on the `.github` repository with no repository named. This revision names it.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/constitution.md` | version 0.15 (draft for Stephen's adoption, C-31). C-37, paragraph "The `.github` repository": each actor has the mode "always" (the GitHub value `always`); with that mode a holder can also act outside a pull request where no other ruleset stops it, for example a holder who is an organization owner can change the default branch and then delete `main` of that repository, and if a later change of the organization rulesets removes a rule there, or lets a holder bypass it, that holder can also do outside a pull request what the rule stopped; so the rules of that ruleset stop only an account that holds no bypass actor. The sentence "Merge commits only" names this repository and the `.github` repository, and its reason adds the read-back rows. The decision list of C-37 adds DEC-489 and DEC-490. The header lines status and adoption, and the Traceability row | DEC-489, DEC-490 |
| `sdd/specs/sdd-first-gui/spec.md` | version 0.37. Section 16: the v0.36 paragraph no longer gives the mode, and one "Decided for SPEC v0.37" paragraph gives the mode "always", what it exposes, and merge commits only in the `.github` repository. REQ-MERGE-04: the mode "always", one sentence on the exposure, one sentence on merge commits, and DEC-489 and DEC-490 in its sources. Trace rows for DEC-489 and DEC-490. The constitution header line | DEC-489, DEC-490 |
| `sdd/plan/plan.md` | version 0.42 (derives from spec v0.37). Section 1: one sentence. Section 31 "Required workflows" item 4: merge commits only (the three settings); the mode "always"; how the mode changed (PRG-3407); the two organization rulesets for deletion and force push and their bypass of the Organization admin role (PRG-3394); what a holder can do with the mode "always" and what still stops a holder; the rules Restrict deletions and Block force pushes stop each account that holds no bypass actor. The residual heading names v0.28.3, and residual (f). The constitution header line | DEC-489, DEC-490 |
| `sdd/tasks/tasks.md` | version 0.42 (derives from spec v0.37 and plan v0.42). Section 1: the row "v0.28.3 package". T-MERGE01-15: merge commits only, with a read-back row; the mode "always", one sentence on the exposure, and how the mode changed | DEC-489, DEC-490 |
| `sdd/plan/adr/ADR-007-delivery-controls-and-evidence-custody.md` | status and derives_from. Decision 5: the `.github` repository allows merge commits only. Decision 10: the mode "always", the two organization rulesets that let the Organization admin role bypass them, what a holder can do and what still stops a holder; the rules of DEC-481 stop each account that holds no bypass actor. The consequence on the `.github` pull requests: one sentence on the exposure | DEC-489, DEC-490 |

The architecture and the other ADRs do not change. A `git grep` for "For pull requests only" on these files at origin/impl/first-wave (2eeef8cc5) finds the places that PRG-3413 lists: C-37, ADR-007 Decision 10, plan section 31 item 4, T-MERGE01-15, and REQ-MERGE-04 and the section 16 paragraph of the spec. After this revision the phrase stays only in the SPEC v0.37 paragraph, which says that the mode is not "For pull requests only". C-32 and C-34 do not name the mode and do not change. No code changes, and no task is added.

## 2. The mode "always": what it exposes

Facts from read-back output (no write by the agent):

- Ruleset 29248426 (repository ruleset on `main` of the `.github` repository): rules deletion, non_fast_forward and pull_request; bypass actors `OrganizationAdmin`, `RepositoryRole` 5 (the Repository admin role) and `User` 9297971 (zintaen), each `always` (evidence/ops/merge01-15-readback-2026-12-11/ruleset-1311.md; history in ruleset-history-1359.md; PRG-3407).
- Organization ruleset 27433105 (`org-commit-identity`): a pull_request rule and the required workflow `commit-identity.yml`, no bypass actor. So it still stops a direct push and a force push to `main` by anyone, holders included (step-a.txt, PRG-3394).
- Organization ruleset 27428207 (`org-require-signed-commits`): signed commits, no bypass actor (step-a.txt).
- Organization rulesets 27043586 (`baseline-default-branch`) and 27176481 (`protect-long-lived-branches`): deletion and non_fast_forward, and the Organization admin role may bypass each one always (step-a.txt).
- All three holders of the bypass (zintaen, Ryan-LT and Justin-CyberSkill, the accounts with admin on the repository) are organization owners (step-a.txt).

So the mode "always" adds this exposure today. A holder who is an organization owner (a holder of the Organization admin role) can delete `main` of the `.github` repository: no ruleset stops it, because the two organization rulesets for deletion let that role bypass them always, and the repository ruleset lets each holder bypass it always. The two organization rulesets still stop a holder of the Repository admin role or of the `User` actor who is not an organization owner. A direct push and a force push stay blocked by `org-commit-identity` for each holder, so today the deletion is the only act outside a pull request that no ruleset stops. If a later change of the organization rulesets removes a rule there, or lets a holder bypass it, that holder can also do outside a pull request what the rule stopped (R8). GitHub does not delete the default branch of a repository, so a deletion of `main` first needs a change of the default branch, which is a setting of the repository and not a rule of a ruleset (R7). ADR-007 Decision 10 and plan item 4 said that the rules Restrict deletions and Block force pushes "stay" and block deletion and force push for the organization owners, because each actor bypasses only through a pull request. With "always" that is no longer true for the holders. The rules stay, and they stop each account that holds no bypass actor (for example the accounts with the write role there).

## 3. Merge commits only in the `.github` repository

DEC-490 records Stephen's answer that "Merge commits only" of C-37 v0.14 covers the `.github` repository. Stephen turned off `allow_squash_merge` and `allow_rebase_merge` there after PR #693 merged. The read-back from his terminal shows `allow_merge_commit` true, `allow_squash_merge` false and `allow_rebase_merge` false (PRG-3416, evidence/ops/merge01-15-readback-2026-12-11/dec490-readback-1519.md). The agent token reads the three fields as null (evidence/ops/merge01-15-readback-2026-12-11/dec490-agent-token-1534.txt), so only his read is evidence. The squash merges #20, #22 and #24 stay in the history (item dotgithub-squash-20-22-24). The `allowed_merge_methods` of ruleset 29248426 do not change (DEC-490).

## 4. Path to governing (one-person mode)

Independent agent review rounds until none of medium or higher is open, and the lows fixed. Stephen answers Q1 (section 5) before the Gate 1 question: the candidate writes option B as the current state, so a Gate 1 approval before the answer would approve option B. If he answers A, a new candidate writes it and gets its own review rounds first. Before the Gate 1 question, a progress row names the package commit and resolves spec-debt-DEC-489, because status.py fails a verdict row while spec debt is open (rule 9e). Then the Gate 1 question to Stephen names the package commit, the scope (SDD-MERGE-01, T-MERGE01-15 as changed), one-person mode with the overrides of DEC-283, and the risks of section 6. His verdict row carries the gate tokens and `risks:`, and resolves gate1-v0.28.3. The adoption row of constitution v0.15 comes with it, and that adoption closes the item dotgithub-bypass-always (PRG-3408). Until both rows exist, C-37 v0.14 and the approved text of v0.28.2 hold, and the ruleset differs from them.

## 5. Questions for the coordinator

DEC-489 and DEC-490 settle the mode and the merge methods. One choice is not settled by them, so this candidate does not write it:

- Q1. Do the records also name a bypass outside a pull request? Today the read-back row comes after each bypass merge, and the monthly review (C-41) lists the bypass merges from GitHub's rule insights (`GET /repos/cyberskill-official/.github/rulesets/rule-suites` with `rule_suite_result` `bypass` and `time_period` `month`). With "always", a holder who is an organization owner can also delete `main` with no pull request, after a change of the default branch. If a later change of the organization rulesets removes a rule there, or lets a holder bypass it, that holder can also do outside a pull request what the rule stopped. Option A: the monthly review lists each rule suite with the result `bypass`, a deletion or a push included, not only the merges, and a bypass outside a pull request opens an item. Trade-off: the same API call, one more line in C-37, plan item 4 and T-MERGE01-15, and a new candidate. Option B: no change; the records name the bypass merges only, and a bypass outside a pull request shows only if someone reads the rule insights for another reason. Trade-off: no more text, but the new exposure has no record. Recommendation: A, because the call already reads every rule suite with the result `bypass`, and the exposure that DEC-489 accepts gets a record after the fact.

## 6. Risks

- R1 to R6 of revision v0.28.2 (DEC-486) stay.
- R7. With the mode "always", a holder who is an organization owner can delete `main` of the `.github` repository with no pull request. All three holders are organization owners today. GitHub does not delete the default branch of a repository, so the holder must first change the default branch, which is a setting of the repository; no ruleset stops either step. The deletion would remove `commit-identity.yml`, which `org-commit-identity` requires from that branch in every repository of the organization, and, from T-MERGE01-17, the two required workflows. So the checks of the pull requests of this repository and of the organization would be in doubt until the branch is restored. No record names the deletion before the next reading of the rule insights (Q1).
- R8. Each holder can make a change on `main` of that repository that the organization rulesets do not cover, outside a pull request. Today `org-commit-identity` stops a direct push and a force push, and `org-require-signed-commits` asks for signed commits. If a later change of those organization rulesets removes a rule or adds a bypass actor, the repository ruleset no longer stops a holder.
- R9. The change of the mode came before its decision row (PRG-3407). This revision makes the text agree with the setting after the fact.

## 7. Build work after Gate 1

None. The ruleset already has the mode `always` (PRG-3407), and the merge methods are already set and read back (PRG-3416). If Stephen answers Q1 with A, a new candidate writes it, and the next monthly review reads it.

## 8. Package candidate hashes

SHA-256 of each changed approved file at the package commit, as `git show <commit>:<path> | shasum -a 256` computes it. The manifest is not hashed here. The progress row that resolves spec-debt-DEC-489 names the package commit.

| File | SHA-256 |
|---|---|
| `sdd/constitution.md` | (filled at the package commit) |
| `sdd/specs/sdd-first-gui/spec.md` | (filled at the package commit) |
| `sdd/plan/plan.md` | (filled at the package commit) |
| `sdd/tasks/tasks.md` | (filled at the package commit) |
| `sdd/plan/adr/ADR-007-delivery-controls-and-evidence-custody.md` | (filled at the package commit) |

## 9. Review history

Candidate 1 (1ad6a4a54): drafted by the analyst session of 2026-12-11 that starts at 15:23 +07.

Round 1 (independent agent, on 1ad6a4a54, with GitHub Docs and read-only `gh api`): 0 high, 2 medium, 9 low. Candidate 2 answers all of them: M-1 C-37, the spec v0.37 paragraph and the ADR-007 consequence say "a holder who is an organization owner" may delete `main`, as plan item 4 says; M-2 plan item 4 says that DEC-130 named duc-minhpham and quang-luu-cyberskill and that Stephen's read of 2026-12-11 lists only zintaen, Ryan-LT and Justin-CyberSkill (PRG-3394); L-1 the decision list of C-37 adds DEC-489 and DEC-490; L-2 each text names the change of the default branch before the deletion; L-3 the change that the organization rulesets do not cover is now a conditional example, for a later change of those rulesets (R8); L-4 PRG-3417 names the three evidence files that 647c7a771 changed (edited in place, DEC-178); L-5 PRG-3416 is shorter; L-6 the agent-token read is in dec490-agent-token-1534.txt; L-7 section 4 puts Q1 before the Gate 1 question; L-8 shorter sentences, and "organization owner" for the Organization admin role; L-9 "plan section 31" in T-MERGE01-15. The reviewer could not verify in GitHub Docs that GitHub does not delete the default branch of a repository; `git push --delete` of the default branch is refused by GitHub ("refusing to delete the current branch"; not tested here), and the texts name the change of the default branch as a step in any case.

Round 2 (independent agent, on a1e30627c, with read-only `gh api`): 0 high, 0 medium, 7 low. Candidate 3 fixes them: L-1 one sentence for a later change of the organization rulesets, "removes a rule there or adds a bypass actor, a holder may also do outside a pull request what that rule stopped", in each place; L-2 the spec trace row of DEC-490 names ADR-007 Decision 5 only; L-3 PRG-3417 is shorter and names the count of standing.md bullets in PRG-3414 (edited in place, DEC-178); L-4 Q1 uses the words of section 2; L-5 "organization owners" and the active voice in section 2; L-6 plan item 4 drops "So"; L-7 the v0.15 tags of C-37 use "v0.15; DEC-...". The round 1 note on L-5 now names only PRG-3416.

Round 3 (independent agent, on ff9a0af58, read-only): 0 high, 1 medium, 3 low. Candidate 4 fixes them: M-1 each exposure sentence says "can", not "may", so that it states a risk and gives no permission (a change of the default branch is a setting change, and C-37 asks for a decision row before it); "may merge ... by the bypass" stays; L-1 the merge-commit tag of C-37 is "(v0.15; DEC-490)"; L-2 one later-change sentence in each place: "If a later change of the organization rulesets removes a rule there, or lets a holder bypass it, that holder can also do outside a pull request what the rule stopped"; L-3 Q1 uses that sentence.
