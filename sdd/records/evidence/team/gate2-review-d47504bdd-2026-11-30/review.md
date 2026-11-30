# Agent review — not a human review, not an approval

This is an independent review of the Gate 2 delivery of SDD-TEAM-01, review rules by team size, tasks T-TEAM01-01 to -12, at d47504bdd. It takes the place of the evidence reviewer's review record of `sdd/records/gate2-record-and-review.md` §2, because the repository runs in one-person mode (constitution C-32; C-11, C-12, C-36, C-37, C-40; DEC-327).

The reviewer is a Claude agent session. It did not write this work. It changed, committed and pushed nothing in the repository. **It holds no verdict.** It accepts and approves nothing (C-08, C-10, C-15). The criterion assessments in §9 are proposals the approver may adopt as his own (C-32, C-35).

What I examined:
- The manifest, in the working tree of `.claude/worktrees/phase-close-d47504bdd` (not committed).
- Git history and code at d47504bdd, in a detached worktree under the session scratchpad (`wt-d475`).
- The records at that worktree's head 9316607aa: progress.md up to PRG-2531, and decisions.md with DEC-343 (uncommitted).
- The stored CI, staging, e2e, TEAM-03 and audit evidence; `archive_evidence.py verify`.
- PRs #607, #615 and #617, their comments and CI run 46352318671, through the GitHub API (read only).
- The governing texts at d47504bdd: spec v0.17, plan v0.22 (§6 rows TEAM-01 to TEAM-06, 61, 70, 80 to 84, DAY-10; §21), tasks v0.22 §31 with its Phase close paragraph, ADR-013, revision-v0.25.md, constitution C-40.
- The coverage inventory v3.

What I ran:
- Vitest on PGlite in the detached worktree (after `npm ci` there): team_full_proof_views, team_proof_rule, db/resume_view, complete_queues, ui/home_queues, ui/delivery_proof, ui/team_review_condition, team_counting, team_wording_db, ui/team_wording. 10 files, 65 passed, none skipped.

What I could not examine: pilot and main (none of these migrations is there); a rendered run by a real person.

Two forks did parts of the reading, both read-only: one read the four guides against the build (§7), and one checked T-TEAM01-11, T-TEAM01-12 and 0142 against their texts and ran the vitest above. I re-checked each of their findings at medium or higher myself in the code at d47504bdd, as cited.

## 1. Subject

- Manifest: `sdd/records/gate2-team01-delivery.md`, working tree, not committed. The whole file is 10599 bytes.
- Delivered commit: `d47504bdd6c9f6018262bb21206cf3ebc4da0b0d`, the merge of PR #617.
  - Parents: 15cfe9fd5 and fae3eb1aa.
  - PR #617 per the API: merged, merge_commit_sha d47504bdd…, head fae3eb1aa.
  - App tree: `git rev-parse d47504bdd:app` gives 0332f520bd181edea72365083e3ca335f8986e06, as stated.
  - d47504bdd is an ancestor of origin/impl/first-wave (now 906abc4d5, which adds only staging records, PR #618).
- Delivery digest, computed with the one-line command of `gate2-record-and-review.md` §1:

```
$ python3 -c "import hashlib,sys; b=open(sys.argv[1],'rb').read(); s=b.split(b'<!-- BEGIN DELIVERY MANIFEST -->\n',1)[1].split(b'<!-- END DELIVERY MANIFEST -->',1)[0]; print(hashlib.sha256(s).hexdigest(), len(s))" sdd/records/gate2-team01-delivery.md
54080c88f44e04ddd874fe77e8b1c0b7d8aee3f785a47cbc7269d82e23add2a5 9904
```

  - This review is of that digest: 54080c88…dd2a5, 9904 bytes.
  - The first computation gave d19b7994…dee23 (9904 bytes), the digest the subject named. The coordinator then reported one change, deviation (1) citing DEC-343 instead of DEC-344. That change has the same length, which accounts for the new digest.
  - If the manifest is corrected as §8 asks, it becomes a new manifest with a new digest, and that one is what the verdict must cite.
- Governing text:
  - `git diff --stat f738049688900bb8 d47504bdd -- sdd/specs sdd/plan/plan.md sdd/plan/adr sdd/tasks sdd/constitution.md` is empty. So the texts at the delivered commit are the Gate 1 subject of DEC-337: spec v0.17, plan v0.22, tasks v0.22.
  - The last `gate:1 verdict` token in decisions.md is f7380496… (scope SDD-TEAM-01, SDD-VER-01, SDD-DAY-01).
  - DEC-337 (2026-11-29 11:03 +07) precedes the first T-TEAM01-11/-12 commit, 104a92f43 (19:22 +07).

## 2. The manifest, line by line

| Line | Result | Evidence |
|---|---|---|
| package | correct | tasks.md §31 at d47504bdd has rows T-TEAM01-01 to -12 |
| approved revision | correct; one form gap (EV2-08) | DEC-317 names fdb14a18…, DEC-337 names f7380496…. Both commits exist and are ancestors of d47504bdd. DEC-326 is given without its 40-hex subject (31bee1e35b46a5e9aa2281db6d7ab697b0ca8d06), which §1's format asks for |
| delivered commit | correct | As §1. `git merge-base --is-ancestor <c> d47504bdd` holds for all 25 commits the manifest names, plus ab522a819, ae891b65c and 15cfe9fd5 |
| tasks -01 to -10 | correct | Commits and rows as the earlier review found them at ec2f1fea5 (PRG-2323 to PRG-2342 unchanged) |
| tasks -08 | correct | 6b3384e06, 5ba7ec96b and 0da2851f4 exist and are ancestors. PRG-2512 and PRG-2513 bind 5ba7ec96b; PRG-2518 and PRG-2519 bind 0da2851f4. PRG-2527 and PRG-2528 are the TEAM-03 rerun; PRG-2528 binds the evidence commit b88c1bc5d, a records commit after d47504bdd and not its ancestor, which is expected for evidence and not claimed otherwise |
| tasks -11 | **the commit named is not the task's work (EV2-06)** | c855ea838 changes only `app/tests/team_wording_db.test.ts` (review round 1 L-3). The task's migration 0140, its snapshot and its pins are in **104a92f43**, which the manifest does not name. PRG-2492 binds c855ea838, a descendant, so ancestry and binding hold |
| tasks -12 | same (EV2-06) | cff0042c9 and acf85aa3b are named. 0141 was created by **b7e2cf7de** and changed by **3c356c2c8** (round 3, PRG-2497), and neither is named. PRG-2499 states that acf85aa3b contains 3c356c2c8's change |
| follow-up commits | correct | API: PR #607 merged at e4a95c5b5, head 899855b7e; PR #615 merged at 18d424b22, head 0eb86bc78; PR #617 merged at d47504bdd, head fae3eb1aa. #588 and #600 are as in the earlier review |
| CI reports | correct | `shasum` of `ci/d47504bdd…/vitest.json` gives 0919f947…df5f8. It reads 2350 total, 2322 passed, 0 failed, 28 pending, success. API run 46352318671: "sdd gate", head_sha d47504bdd…, push, impl/first-wave, success. `archive_evidence.py verify`: "103 stored report(s) verified; 0 problem(s)" |
| e2e evidence | correct | `shasum -a 256 -c SHA256SUMS` in `evidence/e2e/d47504bdd…/`: all 219 entries OK. The file's own SHA-256 is 52a89875…0fbd8. run.json: commit d47504bdd, dirty [], status passed, 41 specs, 108 screenshots. PRG-2530's "run from 3bf96e7db": `git diff --stat d47504bdd 3bf96e7db -- . ':!sdd/records'` is empty |
| staging reports (d47504bdd) | correct; runs 1 and 2 not given lines (EV2-08) | sha256 a254f5aa…e799. It reads 2350, 2335, 0, 15 pending, success. PRG-2525 names runs 1 and 2 (timeouts in draft_conflict_read; first_owner, slice_proof_harness). Their reports are not stored, and §1 asks for "one line per run … or not stored" |
| staging reports (18d424b22) | correct | sha256 752e065d…3dff. It reads 2348, 2333, 0, 15 pending. PRG-2509 |
| staging reports (e4a95c5b5) | correct counts; digest omitted (EV2-08) | The report is stored: sha256 07a6499e20da54cfcd8c50ae1e6fef3d5c724cb036d7667776e64b3d9a4a6cd9, 2335, 2320, 0, 15 (PRG-2468). The line omits the digest |
| migrations | correct | `git show d47504bdd:app/supabase/migrations/<f> \| shasum -a 256` equals the manifest for all 16 files: 0122 to 0133 and 0139 to 0142. The staging rows are PRG-2402, -2467, -2508 and -2524, with read-backs. 0142's amended hash f2f39da4 is PRG-2517's |
| deviations | **(1) and (4) incomplete (EV2-02, EV2-03)**; (2) and (3) correct | §5 |
| generated scope | **wrong form, incomplete list (EV2-01)** | The same fault as EV1-05, repeated |
| state audit | correct | ffb26e48…bbf9 and 9b677874…3c26 match the stored files. The second audit is at 15cfe9fd5: 0 high, M-1 (fixed by 0142, PRG-2512), L-1 (team01-audit2-lows). The TEAM-03 folder: `shasum -c SHA256SUMS` all OK, and the file's SHA-256 is e0747cae…9550. team03-vitest.json reads 19 files, 158/158; team-suites-vitest.json reads 14 files, 125/125. CI at d47504bdd gives the same 158/158 over the 19 files. team03.diff shows exactly assessments.test.ts:150-151, api/gate2.test.ts:94 and ui/delivery_gate2_states.test.ts:38-39, 74, 95 |
| agent reviews | **one comment is not a review; round 2 of PR #617 not recorded (EV2-07)** | 7258332951 is a `vercel[bot]` deployment comment. PR #615's only agent review comment is 7258333565 (round 5, head 52ee224; `git diff 52ee224 0eb86bc78` touches only sdd/records). 7246774728 ends "No finding of medium or higher at 899855b7e" (PR #607's merged head). 7268499146 (round 1, 9df56fc2b) and 7268499617 (round 2, fae3eb1aa = merged head) say "Open finding of medium or higher at fae3eb1aa: no". Round 2's lows L-2 and L-3 are in no row or open item, and the round-2 text is not stored under evidence/team. 823fda02…f017 matches the stored ec2f1fea5 review |
| guides | correct as a pointer | My read is in §7 |
| decided exceptions | correct | DEC-321 (v0.24) and DEC-335 answers 11 and 12 (v0.25) |
| not verified | correct | |
| open findings | correct as far as it goes; incomplete (EV2-07) | status.py lists every item named as open: team01-wording-lows, team01-11-12-lows, team01-audit2-lows, e2ebase-review-lows, state-audit-standing, counted-proof-decided, team03-third-kind, mig-0122-0131-push and push-guard-team-count. Missing: PR #617 round 2's L-2 and L-3, and this review's findings |
| outside this verdict, GOD overrides | correct | As C-32 one-person mode reads (C-40's "done" by the Gate 2 verdict carrying C-32's override) |

## 3. Earlier findings EV1-01 to EV1-10

| Finding | State at d47504bdd | Evidence |
|---|---|---|
| EV1-01 trace names by UUID | **closed** | `trace_label_names` (0139; snapshot) maps every id in the trace's labels to `users.email`, former members included. The revision page (`revisions/[revisionId]/page.tsx:20`) and the capabilities page (`capabilities/page.tsx:36, 70`) pass it to `TraceView` as `names`. `team_label.test.ts:33-37` now expects the name. The exported trace keeps ids, as REQ-TEAM-06's export is by id |
| EV1-02 role letter S | **closed** | No `S` role letter is left in team.ts, TeamStatement, refusal.tsx or IndependentReviewForm. In the snapshot, no string literal outside comments names S or "release authority": the only non-comment `S` is `relkind = 'S'` (snapshot:4617). 0139 replaced this package's sentences and 0140 the 13 others. team_wording_db 3/3 and ui/team_wording 5/5 pass in CI and on staging |
| EV1-03 package identifier | **closed** | `terms.ts:59` declares "package identifier". `TeamStatement.tsx:26` marks the `<code>` with `data-shown-value="package identifier"` |
| EV1-04 TEAM-03 wording | superseded | The manifest now states the four lines as deviation (1) under DEC-343. See EV2-03 for what it still omits |
| EV1-05 generated scope | **not closed** | Repeated: EV2-01 |
| EV1-06 agent reviews line | partly | The new line names every PR. EV2-07 covers what is still imprecise |
| EV1-07 full proof views | **closed** by T-TEAM01-12 | PRG-2494 resolves team01-full-proof-views. `proof_offered` decides `can_prove` and the proof item (snapshot:4070, 8220) |
| EV1-08 guide lows G-1 to G-3 | **closed** | §7 |
| EV1-09 stale comment team_counting:205-206 | **closed** | Now :212-213, citing SPEC v0.16 / DEC-321. The other test-gap lows stand as lows |
| EV1-10 RevisionActions UUIDs | not this package | Left by PRG-2463, as stated |

## 4. Task commits and tasks §31's Phase close

Files of -11 and -12 against their planned lists (`git show --stat`):
- **-11 (104a92f43):** 0140, the snapshot, export.ts, and the tests assessments, capabilities, god, profile_catalog_default, team_counting, team_declaration, team_wording_db, ui/section13_states and ui/team_wording. These are within the task's list. The task also requires the following, and each holds:
  - FULL_VERBATIM (`ui/team_wording.test.ts:26`) equals snapshot:2407.
  - team_counting line 3 is corrected; the test at :106 is renamed "S and a GOD holder count like anyone else: as members"; and :116 adds "S, never a member, declared on a revision of the package, counts".
- **-12 (b7e2cf7de, cff0042c9, 3c356c2c8, acf85aa3b):** 0141, the snapshot, team_full_proof_views, team_proof_rule, ui/team_review_condition, privilege-catalog and export.ts. The deviations are stated in PRG-2493.
  - `record_proof`, `counted_proof`, `proof_write_rule`, `generation_proof_assessor_ok`, `run_reviewer_proof`, `generated_scope_proof`, `acceptance_blockers` and `scope_blockers` are byte-identical between ec2f1fea5 and d47504bdd.
  - `gate2_accept` and `acceptance_blockers_unscoped` differ only in 0139's literals.
  - team_proof_rule.test.ts line 3 is corrected; lines 5-7 and the title at :31 are not (EV2-07).

Phase close, condition by condition:

| Condition | Met? | Evidence |
|---|---|---|
| T-TEAM01-01 to -12 reported complete with their evidence | yes | status.py lists all twelve as reported complete. Every completion row added since ec2f1fea5 (PRG-2491, -2493, -2497, -2498, -2512, -2518, -2527) states files, `deviations:` and `docs:`, and its binding row names the checks and the commit (C-40). "Evidence approved" is, in one-person mode, the Gate 2 verdict carrying C-32's override (C-40), which the manifest's last line names |
| Migrations on staging with the remote suite passed | yes | Staging is at 0142 (PRG-2524: 0001 to 0142 local = remote). The suite at d47504bdd passed on run 3 (PRG-2525, a254f5aa…). Plan §21's count was taken first for 0139, 0140/0141 and 0142 (PRG-2467, -2507, -2522) |
| T-TEAM01-08's file check rerun on the new last commit | yes, with deviation (1) | The TEAM-03 rerun at d47504bdd (PRG-2527): 158/158. Edited lines: the allowed first kind (assessments:150-151) and the four DAY-01 lines (DEC-343). See EV2-03 for the "other files" of the same row |
| T-TEAM01-08's audit rerun, nothing of medium or higher open | yes | Rerun at 15cfe9fd5, the last commit after -11 and -12. Its one medium is fixed by 0142, and PR #617's round 2 checked 0142 clause by clause against DEC-248 at the merged head fae3eb1aa: no medium or higher. The audit was not rerun at d47504bdd itself, whose only change is that fix. The manifest states this truthfully |
| T-TEAM01-09's guides read again | done by this review | §7. Findings, so team01-guides-read is not closed by an explicit none |

## 5. The deviations

1. **(1) TEAM-03's four DAY-01 lines (DEC-343): true, but incomplete (EV2-03).**
   - The four lines and their commits are right. ab522a819 made delivery_gate2_states:38-39 and :95; ae891b65c made api/gate2:94 and delivery_gate2_states:74. PRG-2430 cites ae891b65c.
   - Row TEAM-03 also says "the other files that cite those criteria (export, trace, capability, native-loop and §13 tests) change only to add the fields of REQ-TEAM-06". At d47504bdd, against e7e69ffd3:
     - `app/tests/ui/section13_states.test.ts:88` and `:142` carry the same help-link markup from ab522a819. This is the same third kind, in a §13 test, and is not stated.
     - `app/tests/capabilities.test.ts:82` and `ui/section13_states.test.ts:205` carry T-TEAM01-11's role-letter edits. Tasks §31 T-TEAM01-11 names both files and calls these edits the row's first allowed kind, but the row allows the two kinds only "in these files" (the 19). The task text covers them; the plan row's sentence does not.
   - No other export, trace, capability, native-loop or §13 test changed since e7e69ffd3 (`git diff --stat` over capabilities, api/capabilities, exports, logical_export, ac22_native_loop, ui/trace_view, ui/section13_states, ui/export_summary, api/export_route, api/export_freshness, ui/capability_stale_reconciliation).
2. **(2) Plan §21's count: true and complete.** PRG-2400 and PRG-2405 for 0122 to 0133; the count taken first for 0139 to 0142 in PRG-2467, -2507 and -2522.
3. **(3) The proof control on a full package's row: true and complete.**
   - On a full package's row, 0142 applies the full-separation checks even when the write-time case is lower (snapshot:6737-6738), and the run's creator is excluded (:6740). team_proof_rule.test.ts:52 asserts `[false, false]`.
   - The reverse combination arises only on superseded or decided rows, which return false either way.
   - PR #617 round 2's L-1 asked that REQ-TEAM-04's "follow the same case" be named, and the manifest now names it.
4. **(4) The narrowing to the latest undecided version: true, but it names the wrong texts (EV2-02).**
   - In full separation, `proof_offered` offers only on the latest undecided version of the version's own delivery (snapshot:6744-6746). Before 0141, full `can_prove` had no such check: `rp.awaited is null and refusal is null and is_current_evidence_reviewer` (ec2f1fea5 snapshot). So a superseded or decided version's row naming an unproved run offered the control and no longer does. Round 5's probe Q3 records base `can:true`, head `can:false`.
   - The approved texts it departs from are not only the task's sentence:
     - REQ-TEAM-04's last sentence: "In every case a run named by a delivery version awaits a proof while that version has no proof that counts" (spec.md:637).
     - AC-61: "reads, in every case" (spec.md:395).
     - ADR-013 point 3: "in every case a run named by a version awaits a proof while `counted_proof(run, version)` is null".
   - PRG-2505 grounds it on "plan §6 row 61, 'nothing carries over'". That phrase is in no approved text. It is the delivery page's own sentence (`deliveries/[deliveryId]/page.tsx:176`).
   - The narrowing is full-only: in the one- and two-person cases `proof_offered` returns true before the version check (:6737-6738).
   - It blocks nothing that could count, and I found no dead end caused by 0141 or 0142. The home item already follows only the latest undecided version (AC-61).
5. **Missing deviations:** the "other files" part of EV2-03. No other unstated departure was found in -11, -12 or 0142.

## 6. Generated scope

The changed units are the union of the branch diffs of PR #588, #607, #615 and #617 (`git diff --name-only $(git merge-base M^1 M^2) M^2`), plus PR #600's fingerprint part. Outside sdd/, they are:
- app/supabase/migrations: 0122 to 0133 and 0139 to 0142;
- app/supabase/schema.snapshot.sql;
- app/src/domain: errors, export, exports, independentReviews, membership, team;
- app/src/ops/journal.ts;
- app/src/app: api/_lib.ts, api/v1 routes (independent reviews ×2, admin/separation, admin members, exports, trace), page.tsx, admin, projects;
- app/src/ui: 11 files;
- app/tests: 43 files;
- app/e2e (PR #600);
- docs/guide: 4 files;
- the generated blocks of AGENTS.md, README.md and app/README.md.

Against `sdd/records/coverage-inventory-v3.md` (sha256 4ee2f01de5acbdedbcbca17ad17059cf96e589a784cf97fcb38696aad8aab2a1, the latest), every one of these is under "Not generated scope". None touches the transitional draft slice: not drafts.ts, not its routes or pages, and not 0001's draft tables. So generated scope is **not applicable**. The manifest does not say so (EV2-01).

## 7. Guides read again (T-TEAM01-09; DEC-327; plan §21 "for the sentences -11 changes")

The team passages of docs/guide/{approver,reviewer,org-admin,member}.md at d47504bdd, read against the migrations, team.ts, the components and the routes.

- **Closed:**
  - G-1: approver.md:17, reviewer.md:22 and member.md:17 say "in the statement of who counts, above the project's approver and members", matching `projects/[projectId]/page.tsx:67-68`. org-admin.md:12 matches `admin/page.tsx:130-132`.
  - G-2: reviewer.md:26 limits the codes to one and two people, matching `record_assessment`, `assessment_refusal` and `record_proof`.
  - G-3: member.md:16 matches `team_case`.
- **No guide describes when the proof control or the awaiting-proof item appears**, so 0141 and 0142 make nothing in the guides untrue. Every sentence the guides quote equals team.ts.
- **Inaccurate, medium (EV2-04):** approver.md:26, "A file that is already in the project is refused: attach it as a new file (for example with its date in its name)."
  - The form sends only `{sha256, size, mime}` (`IndependentReviewForm.tsx:38`). `stage_attachment` returns `already_bound` for any bound object of that SHA-256 (snapshot, stage_attachment lines 22-23). The form then refuses (`IndependentReviewForm.tsx:40-41`).
  - Renaming changes no byte, so the renamed file is refused again. The product's own message says "with its date in it". The line dates from 8119796eb (T-TEAM01-09).
- **Inaccurate, low (EV2-05):**
  - The role letter S at approver.md:13, 19 (three times), 20 and 21, reviewer.md:23 and 25, and "(S)" at org-admin.md:1, 5 and 6. The screens say "the organization owner" (`terms.ts:28` replaces S). AC-70 governs screens, not guides, so this is low.
  - approver.md:27 says "current digest"; the product says "fingerprint" (0139; `terms.ts:45`).
  - reviewer.md:26 says in full separation "the refusal stays the sentence it was". 0140 changed that sentence's "(S designates one)" to "(the organization owner designates one)" (snapshot:2408). This is exactly the "-11 changes" the reread is for.
  - reviewer.md:46 says "(or "Reviewer of the approver's work" …)". On two or more people `projectRoles` gives both roles (`src/ui/roles.ts:104-109`).
  - approver.md:7-13 state the full-separation steps unqualified. Only :20 scopes them afterwards.
- member.md: none.
- `guide_operator.test.ts` checks that strings exist in the guides and the source. It checks no behaviour claim, none of the above, and "where the statement is" only for member.md.

Guides: one finding of medium (EV2-04) and the lows of EV2-05. team01-guides-read is not closed by this read. Closing it is the owner's call once these are fixed or accepted.

## 8. Findings

Severity is given as blocking or non-blocking (gate2-record-and-review.md §2), then the agent severity (high: wrong or unsafe behaviour, or against an approved text; medium: two texts disagree or an implementer would have to guess; low: wording, a missing reference or a test gap). As in the earlier review, a wrong or incomplete manifest line is blocking until the manifest is corrected. The manifest is not yet committed, so correcting it makes a new digest.

**Manifest**

- **EV2-01: blocking until the manifest is corrected, medium.**
  - Place: the "generated scope" line.
  - What is wrong: it again hands the check to the reviewer. It has no coverage-inventory version and no "not applicable", and its list omits app/src/domain/{errors,exports,membership}.ts, app/src/ops/journal.ts, app/src/app/page.tsx, app/src/app/api/_lib.ts, app/supabase/schema.snapshot.sql and app/e2e. That is against §1's format and §4's refusal condition ("generated scope is not stated", AC-42). It is EV1-05 repeated.
  - Corrected line: `generated scope:    not applicable against coverage inventory v3 (sdd/records/coverage-inventory-v3.md, sha256 4ee2f01de5acbdedbcbca17ad17059cf96e589a784cf97fcb38696aad8aab2a1): changed units app/supabase/migrations (0122 to 0133, 0139 to 0142) and schema.snapshot.sql, app/src/domain (team, independentReviews, errors, export, exports, membership), app/src/ops/journal.ts, app/src/app (api/_lib.ts, api/v1 routes, page.tsx, projects, admin), app/src/ui, app/tests, app/e2e, docs/guide, all listed there as not generated scope; none touches the transitional draft slice`
- **EV2-02: blocking until the manifest is corrected, medium.**
  - Place: deviation (4).
  - What is wrong (§5 item 4): it names only the task's sentence. The narrowing also departs from REQ-TEAM-04's last sentence, AC-61's "in every case" and ADR-013 point 3. Its record basis, PRG-2505's "plan §6 row 61, 'nothing carries over'", is not in row 61 or any approved text; it is page.tsx:176. Also unstated: it applies in full separation only, and it removes the control from a superseded or decided full-separation row that had it before 0141.
  - Corrected text: `(4) in full separation the proof control is offered only on the latest undecided version of its own delivery (proof_offered, 0141 rounds 3 and 4): a superseded or decided version's row that names a run with no proof that counts offers no control, as it did before 0141; this narrows T-TEAM01-12's, REQ-TEAM-04's, AC-61's and ADR-013 point 3's "in every case a run named by a version awaits a proof"; one and two people unchanged; the home item already follows only the latest undecided version (review round 5 L-1, PRG-2505)`. Add an open item for the next revision to state it, or rule on it at the verdict.
- **EV2-03: blocking until the manifest is corrected, medium.**
  - Place: deviation (1).
  - What is wrong (§5 item 1): row TEAM-03's other-files sentence is also departed from, and the manifest does not say so:
    - `app/tests/ui/section13_states.test.ts:88, 142` carry ab522a819's help-link markup;
    - `app/tests/capabilities.test.ts:82` and `ui/section13_states.test.ts:205` carry T-TEAM01-11's role-letter edits, which tasks §31 authorizes but the plan row allows only in the 19 files.
  - Smallest fix: extend (1) with: `; and in the other files row TEAM-03 names (§13 and capability tests), app/tests/ui/section13_states.test.ts:88, 142 carry the same help-link markup (ab522a819), and capabilities.test.ts:82 and section13_states.test.ts:205 carry T-TEAM01-11's role-letter edits, named by tasks §31 T-TEAM01-11 though the row allows its two kinds only in the 19 files`. Let team03-third-kind cover both in the next revision.
- **EV2-06: non-blocking, low.**
  - Place: the tasks lines of -11 and -12.
  - What is wrong: c855ea838 is named as T-TEAM01-11's commit but changes only team_wording_db.test.ts; 104a92f43, which made 0140, is not named. For -12, b7e2cf7de (0141) and 3c356c2c8 (round 3) are not named. The binding rows bind the descendants, so nothing is false.
  - Fix: `T-TEAM01-11 · commits 104a92f43…, c855ea838… (review round 1)` and `T-TEAM01-12 · commits b7e2cf7de…, cff0042c9…, 3c356c2c8…, acf85aa3b…`, with full hashes.
- **EV2-07: non-blocking, low.**
  - Place: the "agent reviews" and "open findings" lines.
  - What is wrong:
    - 7258332951 is a vercel[bot] comment, not a review.
    - PR #617 round 2 (7268499617, no medium or higher) left L-2, the title at `app/tests/team_proof_rule.test.ts:31` that says "the screens follow the guard's case" while :52 asserts otherwise (its header at :5-7 says "as before" for the screens too). It also left L-3 (PRG-2517 says PRG-2514 carried the old hash). Neither is in a row, an open item or the manifest. The round-2 text is not stored under evidence/team, as round 1's is.
  - Fix: drop 7258332951; store round 2 and record its lows (with team11-12 or a new item); name them in "open findings".
- **EV2-08: non-blocking, low.** Form gaps against §1:
  - the e4a95c5b5 staging line omits its stored `report-sha256:07a6499e20da54cfcd8c50ae1e6fef3d5c724cb036d7667776e64b3d9a4a6cd9`;
  - runs 1 and 2 at d47504bdd have no line ("not stored", PRG-2525);
  - DEC-326 has no 40-hex subject (31bee1e35b46a5e9aa2281db6d7ab697b0ca8d06).

**Guides**

- **EV2-04: non-blocking, medium.**
  - Place: `docs/guide/approver.md:26`.
  - What is wrong: the advice to rename an already-bound report leads to the same refusal, because the product matches by SHA-256 only (§7).
  - Fix: "attach it as a new file, with its date written in it (renaming the file is not enough: the same bytes are refused)".
- **EV2-05: non-blocking, low.** The guide lows of §7: S as a role letter in approver.md, reviewer.md and org-admin.md; "digest" at approver.md:27; reviewer.md:26 after 0140; reviewer.md:46's "or"; approver.md:7-13 unqualified.

**Tests (all non-blocking, low)**

- **EV2-09:**
  - No test pins "(any such proof)". Every full-separation exclusion test uses a reviewer whose uncounted proof is also `run_reviewer_proof`'s newest. The code checks every proof (snapshot:6747-6748). Add a case: X proves as evidence reviewer, Y is designated and proves, X is designated again, and X is offered neither.
  - `wordOf("S")` (`terms.ts:62`) does not match "S's" or "S-only", so team_wording_db would miss them. No such literal exists today.

Part 5 checks, with nothing found:
- 0141 and 0142 change no request and no refusal. `record_proof` and `proof_write_rule` are unchanged, and only `can_prove` and the proof item change.
- No dead end is caused by 0141 or 0142. An evidence reviewer whose new proof would count could not have an earlier proof as evidence reviewer of its time that fails to count, because the same `generation_proof_assessor_ok` checks apply.
- 0140 changes literals only; every `ERR_*` prefix and `[team:*]` code is kept.

Checked:
- the manifest and its digest (54080c88…dd2a5, 9904 bytes, computed here; d19b7994…dee23 before the DEC-343 correction);
- the 25 commits it names and 104a92f43, b7e2cf7de, 3c356c2c8, ab522a819, ae891b65c and 15cfe9fd5 (existence, ancestry, files);
- rows PRG-2323 to -2342, -2400, -2402, -2405, -2430, -2432, -2457, -2461 to -2470, -2491 to -2531, and DEC-317, -321, -326, -335, -337 and -343 with the gate:1 tokens;
- the CI report (SHA-256, totals, run 46352318671 via the API) and `archive_evidence.py verify` (103 verified, 0 problems);
- the three staging reports (SHA-256, totals) and per-file results of 40 test files in the CI and staging reports at d47504bdd;
- the e2e SHA256SUMS (219 OK) and run.json, the TEAM-03 folder's SHA256SUMS, diff and runs, and the T-TEAM01-11/12 review rounds' SHA256SUMS;
- the SHA-256 of the 16 migrations;
- both state audits, the stored ec2f1fea5 review and pr617-review-9df56fc2b;
- PRs #607, #615 and #617 and the comments 7246774728, 7258332951, 7258333565, 7268499146 and 7268499617 via the API;
- spec v0.17 (REQ-J05-08, REQ-TEAM-01, -04, -11, AC-61, AC-TEAM-01 to -06, AC-80 to -84, AC-DAY-10), plan §6 rows and §21, tasks §31 with Phase close, ADR-013 point 3, gate2-record-and-review.md §1, §2 and §4, and constitution C-40;
- coverage inventory v3;
- `proof_offered`, `delivery_view`, `resume_view`, `trace_label_names` and `stage_attachment` and the unchanged proof functions in the snapshots of ec2f1fea5 and d47504bdd;
- TraceView, TeamLabel, TeamStatement, terms.ts and IndependentReviewForm;
- the four guides;
- vitest on PGlite of 10 files (65 passed).

Not checked: pilot and main; e2e by me.

evidence review — blocking findings: 3 (EV2-01, EV2-02, EV2-03, all manifest lines, resolved by correcting them before the manifest is committed)

## 9. Per-criterion assessments the owner can adopt

Per-file results are those of CI at d47504bdd and staging at d47504bdd (run 3). They are identical, except journal on staging: 34 passed, 2 skipped (not v3).

| Criterion | Deciding check | Tests (file) | Passed CI / staging | Assessment |
|---|---|---|---|---|
| AC-TEAM-01 | row TEAM-01 | team_one_person, independent_reviews, api/independent_reviews | 14/14, 12/12, 9/9 both | satisfied (EV1-09's low gaps remain) |
| AC-TEAM-02 | row TEAM-02 | team_two_people, db/resume_view, team_proof_rule | 13/13, 4/4, 4/4 both | satisfied |
| AC-TEAM-03 | row TEAM-03 | the 19 listed files | 158/158 (CI; rerun PRG-2527) | satisfied in outcome: requests, refusals, gate outcomes, labels and override counts unchanged, with the two v0.17 exceptions. Not satisfied as row TEAM-03 is worded, by four lines of a third kind (DEC-343) and the other-files edits of EV2-03, so it rests on deviation (1) as corrected. The approver weighs it |
| AC-TEAM-04 | row TEAM-04 | team_label, api/exports_label, ui/team_label, recovery_import_team | 7/7, 5/5, 8/8, 2/2 both | satisfied (EV1-01 closed) |
| AC-TEAM-05 | row TEAM-05 | team_counting, api/remove_member, db/team_statement | 17/17, 6/6, 10/10 both | satisfied (the declared-S case included) |
| AC-TEAM-06 | row TEAM-06 | api/separation, team_separation | 6/6, 5/5 both | satisfied |
| AC-DAY-10 | row DAY-10 | db/team_statement, ui/team_statement | 10/10, 18/18 both | satisfied (EV1-02 closed: who clears in plain words) |
| AC-80 | row 80 | team_declaration, team_label, journal | 9/9, 7/7, 36/36 (staging 34 + 2 skipped) | satisfied |
| AC-81 | row 81 | api/independent_reviews, independent_reviews | 9/9, 12/12 both | satisfied |
| AC-82 | row 82 | api/remove_member_owner, ui/admin_members | 6/6, 3/3 both | satisfied |
| AC-83 | row 83 | — | — | not this package's (SDD-DAY-01, T-DAY01-09); not assessed here |
| AC-84 | row 84 | review_bundle, api/review_bundle | 6/6, 7/7 both | satisfied |
| AC-70 (database sentences) | row 70 (T-TEAM01-11) | team_wording_db, ui/team_wording, ui/independent_review_wording | 3/3, 5/5, 5/5 both | satisfied (EV2-09 latent gap) |
| AC-61 | row 61 | team_full_proof_views, ui/team_review_condition, complete_queues, ui/home_queues, ui/delivery_proof, db/resume_view, team_proof_rule | 10/10, 8/8, 7/7, 2/2, 5/5, 4/4, 4/4 both; 65/65 rerun here | satisfied for the home item and for the dead-end scenario of row 61. On the delivery page, satisfied subject to deviation (4) as EV2-02 restates it, which needs the approver's ruling |

Blocking findings: 3; open finding of medium or higher: yes
