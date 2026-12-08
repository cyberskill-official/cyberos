---
id: REV-SDD-027-2
title: Revision v0.27.2 - change manifest (the revocation of a paired credential during a maintenance window; the decision numbers of revision v0.27.1; the integration branch renamed main; the agent merge path in practice)
date: 2026-12-08
status: package candidate 3 (review rounds 1 to 3 answered; round 3 found nothing in an approved file), for review rounds and Gate 1; not approved
derives_from: DEC-452 (Stephen: allow the revocation during a maintenance window, as the coordinator reported it, PRG-3072); DEC-453 (Stephen: rename impl/first-wave to main, approved 2026-12-08 18:42 +07, as the coordinator relayed it); PRG-3059 (the number map of PR #668); DEC-448 to DEC-451 (revision v0.27.1); DEC-424, DEC-425, DEC-428 to DEC-432, DEC-439, DEC-440 (the agent merge path); DEC-126 and DEC-386 (the maintenance window); sdd/records/ch01-deviations-2026-12-08.md (review M2 of T-CH01-01)
owner: Stephen Cheng (Gate 1, and the adoption of constitution v0.13); Claude (analyst, draft)
branch: analyst/revision-v0.27.2-2026-12-08
---

# Revision v0.27.2 - four small changes

Numbers (DEC-178): this branch records its decisions as DEC-452 to DEC-456. Its rows were PRG-3076 to PRG-3085 until the merge of #672 (5ffeb09f4), which took those numbers; after the merge of #673 (b0fbf8560, rows PRG-3090 to PRG-3099) and the implementer session row PRG-3100 that closes them, they are PRG-3101 to PRG-3110, with their times kept (PRG-3111, PRG-3112).

This package has four parts. Stephen asked for all four in one revision.

1. A paired credential can be revoked during a maintenance window (DEC-452). The review of T-CH01-01 (M2) found that nobody can revoke a paired credential while a window is open, but the credential still reads. Stephen chose to allow the revocation. The approved texts say that every write is refused during a window, so they change first.
2. The approved texts cite the decisions of revision v0.27.1 by the numbers they had before PR #668 merged. PRG-3059 gives the map: DEC-444 is now DEC-448, DEC-445 is DEC-449, DEC-446 is DEC-450 and DEC-447 is DEC-451. DEC-444 to DEC-447 now hold other decisions (the read-only deploy key, the standing GOD row of the bypass actor, the correction of DEC-444, the GOD row that gives DEC-441 its subject). So the old citations are wrong.
3. The agent merge path of DEC-424 is in force, but in practice Stephen still merges each agent pull request. Section 3, Q5, gives the facts and the proposal.
4. The integration branch `impl/first-wave` becomes `main` (DEC-453). Both names are accepted until the cleanup pull request merges.

Every new sentence follows ASD-STE100 (DEC-410).

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/constitution.md` | version 0.13, for Stephen's adoption (C-31). C-37 only: "work reaches the integration branch `main`"; "The agent never pushes `main`"; the new paragraph "The integration branch (v0.13; DEC-453)" with the rule for the period of the rename; DEC-453 in the clause's sources and in the C-37 row of the traceability table. Header: status, adoption | DEC-453 |
| `sdd/specs/sdd-first-gui/spec.md` | version 0.30. REQ-CH-03: one (P) passage (a revocation works during a maintenance window; a restore can undo it; the operator's guide says so). REQ-DIST-06, the maintenance window: one sentence. Section 13, row "Recovery in progress": one clause. Section 16: the line "Decided for SPEC v0.30". Section 17: one row. Section 16, section 17 and REQ-CH-06: DEC-444 and DEC-445 become DEC-448 and DEC-449 | DEC-452; PRG-3059 |
| `sdd/plan/plan.md` | version 0.35 (derives from spec v0.30); the header's constitution line names v0.13. Section 1: one order bullet for revision v0.27.2; the bullet of revision v0.27.1 cites DEC-448 and DEC-449. Section 1 sequence line, the section 2 row of delivery controls, the section 19 order (SDD-DAY-01) and the section 24 order (SDD-GOD-02): `main` for `impl/first-wave`; the section 1 line keeps the old name in a note. Row MAIN: the old name stays, with "which DEC-453 renames `main`". Section 25 (v0.27.1 round-13 low L4) and row CH-01 (the lock test, L5) as said below the table. Section 22, What exists: `revoke_paired_credential` is an exception to the maintenance check. Row CH-01: the revocation during an open window, and the sweep exemption. Section 25: DEC-448, DEC-449, and DEC-451 beside question Q8. Section 31: the paragraph "The integration branch name" | DEC-452; DEC-453; PRG-3059 |
| `sdd/tasks/tasks.md` | version 0.35 (derives from spec v0.30 and plan v0.35). Section 1: the row "v0.27.2 package"; the v0.27.1 row cites DEC-448 and DEC-449. T-BOOT-06: the old name stays, with "which DEC-453 renames `main`". Section 17, the delivery bullet: `main`. T-CH01-01: the later migration of `revoke_paired_credential`, the sweep exemption, a test and the operator's guide sentence; DEC-449; DEC-451 beside question Q8; two more files. T-MERGE01-07: "(which DEC-453 renames `main`)". New T-MERGE01-12 (both names), T-MERGE01-13 (the rename on GitHub, with its read-back) and T-MERGE01-14 (the cleanup). The phase close of SDD-MERGE-01 names T-MERGE01-01 to -14 | DEC-452; DEC-453; PRG-3059 |
| `sdd/plan/adr/ADR-007-delivery-controls-and-evidence-custody.md` | status and derives_from name revision v0.27.2. Context: "the ruleset on `impl/first-wave` (DEC-453 renames the branch `main`)". Points 1, 2, 4 and the Consequences: `main`. New point 9: the four steps of the rename and the rule for the period between them | DEC-453 |
| `sdd/plan/adr/ADR-009-self-hosted-distribution.md` | status: point 3 qualified by revision v0.27.2; derives_from: DEC-452. Point 3: "so writes refuse (except the writes that REQ-DIST-06's window sentence names)" | DEC-452 |
| `sdd/plan/adr/ADR-013-team-size-review-rules.md` | derives_from and point 1 cite DEC-451 beside DEC-421 and question Q8 | DEC-451 |
| `sdd/plan/adr/ADR-014-module-declaration-and-switch.md` | status: the Context is qualified by revision v0.27.2; derives_from: DEC-452, DEC-453. Context: the app snapshot names the new branch name; one sentence names `revoke_paired_credential` as a later exception to the maintenance check | DEC-452; DEC-453 |
| `sdd/plan/adr/ADR-016-god-record.md` | derives_from: DEC-448, DEC-449 | PRG-3059 |
| `sdd/plan/adr/ADR-017-access-channels.md` | status: point 2 qualified by revision v0.27.2; derives_from: DEC-448, DEC-449 and DEC-452. Point 2: `revoke_paired_credential` makes no maintenance check, writes its request log through the logging helper that makes none (ADR-016 point 4) and is among the sweep's exemptions; a restore can undo the revocation. Point 4: DEC-448, DEC-449 | DEC-452; PRG-3059 |

Review round 1 also brought in: ADR-009 point 3 (the window's writes refuse, except those REQ-DIST-06 names; DEC-452); the spec's and the plan's constitution lines (v0.12 adopted DEC-439, v0.13 drafted); the plan's reading rule for `main` (section 31); and the lows L2 to L5 of revision v0.27.1 round 13, which DEC-408 asks this batch to fix: the tasks section 1 row of v0.27.1 names REQ-GOD-09 and AC-99 (L2), T-GOD02-09 (7) gives `correct_god_entry` the category `owner` (L3), plan section 25's v0.26.8 paragraph puts the DEC-433 sentence after "Its migration" and names the `god_set_aside` check (L4), and row CH-01 names the lock test of T-CH01-01 (L5). L1 and L6 of that round are about the v0.27.1 manifest, a dated annex, so they stay there.

Not changed: the architecture, the baselines, the ADRs not named above, and every requirement, criterion, plan row and task not named above. The spec names no branch, so the rename does not change it. No file under `app/`, `sdd/tools/` or `.github/` changes in this package; after this Gate 1, an implementer lane builds step 2 of the rename (T-MERGE01-12) in its own pull request. `AGENTS.md`, `docs/guide/` and `sdd/sdd.toml` name the old branch too; T-MERGE01-14 changes them. A text that states a past fact keeps the old name with a note: ADR-007's Context, ADR-014's Context, plan row MAIN, T-BOOT-06 and T-MERGE01-07.

Where an approved file cites DEC-444 or DEC-445 at an earlier commit (Gate 1 subject 50145466a, DEC-450), read DEC-448 or DEC-449, as the manifest of revision v0.27.1 says. From this revision on, the files cite the numbers that the log holds.

## 2. The exact changed text

Spec REQ-CH-03, the passage added before the sources:

> (P; revision v0.27.2, DEC-452) The person or S can revoke a credential during a maintenance window. The revoking function makes no maintenance check. A restore from a backup that was made before the revocation undoes it. Then the credential is valid again until someone revokes it again or it expires. The operator's guide says so.

Spec section 13, the row "Recovery in progress", the added clause:

> the revocation of a paired credential also writes during a window (REQ-CH-03; revision v0.27.2, DEC-452)

ADR-017 point 2, the added sentences:

> (Revision v0.27.2, DEC-452) `revoke_paired_credential` makes no maintenance check, so a revocation works during a maintenance window. It writes its request log through the logging helper that makes no maintenance check (ADR-016 point 4), and the maintenance sweep names it among its exemptions. A restore can undo such a revocation, and the operator's guide says so.

T-CH01-01, the added work:

> (tasks v0.35, revision v0.27.2, DEC-452) a later migration replaces `revoke_paired_credential`: it makes no maintenance check; it writes its request log through the logging helper that makes none; `app/tests/audit4_maintenance.test.ts` names it among the sweep's exemptions; a test revokes a credential during an open window, and the credential is refused at its next request; `docs/guide/operator.md` says that a restore can undo a revocation made during a window

Constitution C-37, the added paragraph:

> **The integration branch (v0.13; DEC-453).** The integration branch is `main`. Its old name is `impl/first-wave`. The branch keeps the old name until Stephen renames it on GitHub. Until the cleanup pull request that removes the old name merges, each rule of this constitution and of the approved texts that names `main` applies to the integration branch under each of its two names. From the time the tools and the workflows accept both names, each check that reads the name of the base branch accepts both names. After the cleanup merge, each check accepts only `main`.

ADR-007 point 9:

> 9. **The integration branch name (revision v0.27.2, DEC-453).** The integration branch is `main`. Its old name is `impl/first-wave`. The rename has four steps:
>    - Step 1: this revision changes the approved texts, and Gate 1 approves it (C-10).
>    - Step 2: after that Gate 1, the tools and the workflows accept both names (T-MERGE01-12). Stephen commits the workflow change (DEC-440).
>    - Step 3: Stephen renames the branch on GitHub (T-MERGE01-13). DEC-453 names the change before it, and a read-back row follows it (C-37, DEC-122). The read-back covers the default branch, the branch conditions of each ruleset, the required checks and the base of each open pull request.
>    - Step 4: one cleanup pull request removes the old name from the tools, the workflows and the living texts (T-MERGE01-14).
>    - Until step 4 merges, each rule that names `main` applies to the integration branch under each of its two names. From step 2, each check accepts both names. Dated records and texts that state a past fact keep the old name.

The tasks T-MERGE01-12 to -14 are in tasks section 42.

## 3. Questions for Gate 1

### Q1. A restore can undo a revocation made during a window

A restore after a failed upgrade puts back the database of the backup that was made before the window. A revocation made during the window is not in that backup. So after the restore, the revoked credential is valid again.

- A. Accept it. The operator's guide tells S to revoke again each credential that was revoked during the window, after a restore. This is the rule for a direction token (DEC-386, REQ-GOD-09). Trade-off: a leaked credential can work again after a restore, until S revokes it again.
- B. The restore procedure revokes every paired credential. Trade-off: no revoked credential comes back, but each person pairs each device again after each restore, and the installer gets a new step.

Recommendation: A. A restore is rare, and it already has a manual check list. The text carries A.

### Q2. Turning remote MCP off during a window

S's switch for remote MCP is a write, so a window refuses it. Turning it off ends every credential that the remote flow made (ADR-017 point 2). DEC-452 names only the revocation.

- A. Not in this revision. The switch stays refused during a window. Trade-off: S can stop one credential, but not all remote credentials at once, while an upgrade runs.
- B. Turning remote MCP off is also not refused during a window; turning it on stays refused. Trade-off: one more exception to DEC-126, with the same restore risk as Q1.

Recommendation: A. Stephen's answer names the revocation only. The text carries A.

### Q3. The adoption of constitution v0.13

C-37 names the branch, so the rename changes the constitution. A change of the constitution is adopted by Stephen (C-31).

- A. Stephen adopts v0.13 with the Gate 1 verdict: one answer, then two rows (the verdict and the adoption). Trade-off: none known; v0.13 changes C-37 only.
- B. The adoption comes later. Trade-off: until it, C-37 v0.12 names `impl/first-wave`, so step 3 (the rename on GitHub) waits.

Recommendation: A.

### Q4. Where the tasks of the rename go

The rename changes tools that required checks run. So it needs task rows, with their binding rows and their review.

- A. T-MERGE01-12 to -14 in SDD-MERGE-01, because they change the same checks. Trade-off: the Gate 2 of SDD-MERGE-01 waits for the cleanup.
- B. A new package with these three tasks. Trade-off: its own Gate 2, and one more package on the board.
- C. No tasks: repository hygiene, as T-BOOT-06 was. Trade-off: a change to the required checks without a task row and its binding.

Recommendation: A. The text carries A.

### Q5. The agent merge path of DEC-424 in practice (the proposal)

Facts (read back from the GitHub API on 2026-12-08, about 18:45 +07; the read-back row is PRG-3104):

- The approved text carries the agent merge path (revision v0.28, Gate 1 DEC-432; constitution v0.12, adopted DEC-439). It is in force from the merge of SDD-MERGE-01's second pull request, PR #670, merged at 2026-12-08T09:17:38Z. The open item `revision-agent-merge-path` closed with DEC-432 (PRG-2908).
- PR #668, PR #670 and PR #671 are pull requests of cyberskill-agent. zintaen approved each one and merged each one.
- PR #671 was not dangerous. Its `review-evidence` run 48051258040 says that the approval is optional for cyberskill-agent. The agent could have merged it.
- PR #672 is dangerous (a workflow and tools that a required check runs), and one of its commits is by zintaen, the route of DEC-440 for a workflow change. So it needs Stephen's approval in any case.
- The repository setting "Allow auto-merge" is off (`allow_auto_merge: false`). T-MERGE01-09 has no row, and part 2 of T-MERGE01-10 waits for it.
- Most agent pull requests are dangerous by design: an approved text, a tool that a required check runs or a module that it imports, `AGENTS.md`, or a records line of Stephen's act. Baseline v0.10 D-078 and its proposal 1 set this list.

So no approved text stops DEC-424. Three steps let it take effect:

1. Stephen does T-MERGE01-09: a decision row names the setting, he turns on "Allow auto-merge", and a read-back row follows.
2. The agent runs part 2 of T-MERGE01-10: (e) a dangerous agent pull request fails `review-evidence` with no approval; (f) an ordinary agent pull request merges by auto-merge after its checks pass.
3. From then on, the agent merges its own pull request that is not dangerous, by auto-merge, when the conditions of C-37 hold. Until the setting "Allow auto-merge" is read back, it merges such a pull request with `gh pr merge --merge` (AGENTS.md, the agent merge path). Stephen approves only the dangerous ones.

Options:

- A. No change of the approved texts. The three steps above. Trade-off: most pull requests stay dangerous, so Stephen still approves most of them.
- B. A as well as a new revision with a baseline delta that makes the dangerous set smaller (for example, a change to the tests of a tool only). Trade-off: more pull requests merge without Stephen, but a smaller set lets more code that no human reviewed reach `main` (baseline v0.10 R-65), and it needs a baseline acceptance and its own Gate 1.
- C. A as well as one sentence in C-37: the agent merges its own pull request that is not dangerous itself and does not wait for Stephen. Trade-off: the text says what it already allows; one more constitution change.

Recommendation: A. The text allows it now; the missing parts are a setting and the practice. B is a separate decision for later, after some weeks with A.

### Q6. Work on T-MERGE01-12 before the verdict

T-MERGE01-12 is a new task of this revision. C-10 says that Gate 1 approves the bounded tasks before implementation. The coordinator reports that an implementer lane has started the tools change of the rename in parallel; no record shows that work yet.

- A. The lane stops. It starts T-MERGE01-12 after the verdict. Trade-off: the rename waits for Gate 1, then for the build.
- B. Stephen approves a GOD act row that sets C-10 aside for T-MERGE01-12 only (`override:C-10`, its subject, its risks stated, C-32). The lane keeps its work on a local branch and pushes, opens and merges nothing before the verdict; after the verdict it checks the work against the approved T-MERGE01-12, and its review rounds run. Risks: the work can follow a text that Gate 1 then changes, and the lane must redo it; code exists before its task is approved. Trade-off: faster, but one more GOD row.

Recommendation: A. The tools change is small, and A needs no GOD row. Until Stephen answers, the lane keeps what it has and writes no more code for T-MERGE01-12.

## 4. Where it lands, and the in-flight effect

SDD-CH-01: T-CH01-01 is reported complete and merged (PR #671). The change of DEC-452 goes in a later pull request and a later migration under the same task. Until then, `revoke_paired_credential` refuses during a window (`pending:ch01-revoke-during-maintenance`).

SDD-MERGE-01: T-MERGE01-12 to -14. Gate 1 approves this revision first (C-10). After it, an implementer lane builds step 2 (T-MERGE01-12) in its own pull request; Stephen commits the workflow part (DEC-440). Q6 asks whether a lane may write it on a local branch before the verdict. Step 3 is Stephen's own act on GitHub, after step 2 merges and after the adoption of constitution v0.13 (Q3). Step 4 follows step 3.

Gate 1 scope: SDD-CH-01 (T-CH01-01 as changed) and SDD-MERGE-01 (T-MERGE01-07 as changed, T-MERGE01-12 to -14 new). The adoption of constitution v0.13 goes with the verdict (Q3).

## 5. Risks

- No second person reads the package. An error that the agent review rounds miss reaches the build.
- Q1 A: after a restore, a credential that was revoked during the window is valid again until S revokes it again.
- A revocation during a window writes while the rest of the application is read-only. The window protects the upgrade's consistency. One row of `paired_credentials` and its request log do not touch the tables that an upgrade migrates, unless a release migrates `paired_credentials` itself; then the restore risk of Q1 applies.
- The rename: a clone, a script or an installed project that fetches `impl/first-wave` by name fails after step 3. GitHub moves open pull requests, the default branch and branch protection to the new name, but a ruleset whose condition names the old ref must be read back (T-MERGE01-13). Step 2 lowers this risk for the checks of this repository only.
- The bare word main also names the main Supabase project in the plan and the tasks (for example "pilot and main"). Plan section 31 gives a reading rule: `main` in code format names the branch; main without code format names the database. A later STE revision can write each database use in full.
- Q5 A: until "Allow auto-merge" is on and read back, the agent merges by `gh pr merge --merge`, and Stephen's habit of approving each pull request can continue. That is a practice, not a rule.

## 6. Package candidate hashes

SHA-256 of each changed approved file at the package commit, as `git show <commit>:<path> | shasum -a 256` computes it. The manifest is not hashed here; the progress row of the candidate gives its hash. Package commit: candidate 3 at 09df70539.

| File | SHA-256 |
|---|---|
| `sdd/constitution.md` | d1f2c25ba2ca79bafa4244c388bc9958297e95eb7f7bad68c9887e4f57c19a64 |
| `sdd/specs/sdd-first-gui/spec.md` | 66b4ce3953f0d04b985bc829675dca9dc1a3b6ca0f81093422db3765981f4692 |
| `sdd/plan/plan.md` | e2e1aad0369c9e5cdf0ffba9095ffdffe3cad4c10e14b060024b3e7037967e10 |
| `sdd/tasks/tasks.md` | 60273ef007d4462c4dcb7b0f01e6dcad7e4b69bd534a4684cf09129f0271adf7 |
| `sdd/plan/adr/ADR-007-delivery-controls-and-evidence-custody.md` | 411bc92ccfff016aba8b831225d9e0c6f70417540d6130c9b3572763317eca9a |
| `sdd/plan/adr/ADR-009-self-hosted-distribution.md` | 995aa66265f5117e5376472bbc25f70c15277430add674511eabad164a21106a |
| `sdd/plan/adr/ADR-013-team-size-review-rules.md` | c9d8c98773507764510c586bad8529358665b9da1a1cda0266fad81fa43ef33d |
| `sdd/plan/adr/ADR-014-module-declaration-and-switch.md` | c2d51399d23fa05ce7177b747e55f8e91956b91d56877ec6ff8e7b7870df4c76 |
| `sdd/plan/adr/ADR-016-god-record.md` | c3e4c602ed8a1bcf20e081f566fa9834829c568475a4904363820f67c37abf5f |
| `sdd/plan/adr/ADR-017-access-channels.md` | a84f4e42ff3efc2424466d03ef52dc31ab2eb145cfab691ee280c6af1e608f7d |

## 7. Review history

- Round 3 (independent agent review, candidate 3 at 09df70539 and the records commit fff6faaa0): 0 high, 2 medium, 3 low, none in an approved file; answered in the manifest and the records, so candidate 3 stays the package. M1: Q6 B names the GOD act row that a departure from C-10 needs, and the recommendation is now A. M2, L2: PRG-3103 corrected (PRG-3105). L1: PRG-3104 cites its read-back endpoints. L3: DEC-452 and DEC-453 corrected (PRG-3105).
- Round 2 (independent agent review, candidate 2 at 46fbbb1e9): 0 high, 1 medium, 4 low, answered in candidate 3. M1: the manifest no longer lets a lane write T-MERGE01-12 before the verdict; Q6 asks it. L1: section 1 quotes the current words and names the ADR-014 derives_from entry, plan section 25 and row CH-01. L2: the spec's constitution line. L3: ADR-009 derives_from. L4: step numbers in section 5 and Q5.
- Round 1 (independent agent review, candidate 1 at 6108ff177): 1 high, 8 medium, 8 low, answered in candidate 2. H1: the revision and its Gate 1 are step 1, the tools change is step 2 and merges after Gate 1 (C-10). M1: C-37 says when each rule of the period applies. M2: "which DEC-453 renames `main`" before the rename. M3: ADR-014 says that 0163's function still calls the guard. M4: T-CH01-01's files name the new migration, the schema snapshot, the operator's guide and its test. M5: T-MERGE01-12 names the workflow triggers and `dependabot.yml`. M6: T-MERGE01-14 names README.md and the e2e smoke specs. M7: a reading rule for `main` in plan section 31, and the risk corrected. M8: Q6 removed; L2 to L5 of v0.27.1 round 13 fixed (DEC-408). L1: plan section 22 says "to come". L2: full paths. L3: the constitution lines of the spec and the plan. L4: ADR-014 derives_from. L5: the tasks section 1 row names every place. L6: ADR-009 point 3. L7: the read-back row PRG-3104. L8: STE splits and active voice.
