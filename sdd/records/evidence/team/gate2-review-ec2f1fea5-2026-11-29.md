# Agent review — not a human review, not an approval

This is an independent review of the Gate 2 delivery of SDD-TEAM-01, review rules by team size, tasks T-TEAM01-01 to -10. It takes the place of the evidence reviewer's review record of `sdd/records/gate2-record-and-review.md` §2, because the repository runs in one-person mode (constitution C-32; C-11, C-12, C-36, C-37, C-40; DEC-327).

The reviewer is a Claude agent session. It did not write this work and worked read-only: no file changed in the repository, no commit, no branch switch, no precheck, no vitest, no e2e, no database. **It holds no verdict.** It accepts and approves nothing (C-08, C-10, C-15). The criterion assessments in §9 are proposals the approver may adopt as his own (C-32, C-35).

What I examined:
- The manifest.
- Git history and code at ec2f1fea5 (`git show ec2f1fea5:<path>`).
- The stored CI and staging reports.
- `archive_evidence.py verify`.
- The PR comments, PRs and the CI run, through the GitHub API (read only).
- The governing texts at ec2f1fea5: spec v0.16, plan v0.21, tasks v0.21, ADR-013, revision-v0.24.md, and constitution C-11, C-12, C-32, C-36, C-37, C-40.
- The state audit and the e2e-base-failures annex.

What I could not examine:
- The e2e evidence of ec2f1fea5 is not on this branch (PRG-2448 is in another session's unmerged PR), so its SHA256SUMS digest is not verifiable here.
- I ran no test myself. Pass status comes only from the stored reports.
- Pilot and main schemas.

Parts of the reading were done by three forks of this same session, all read-only. I re-checked every finding below at medium or higher myself in the code at ec2f1fea5, as cited.

## 1. Subject

- Manifest: `sdd/records/gate2-team01-delivery.md`, working tree, not committed. The whole file is 8101 bytes.
- Delivered commit: `ec2f1fea5e4b4131f8bf27531706c5a31a548642`, the merge of PR #602.
  - Parents: 6084e9d67 and 5e2abe58d.
  - PR #602 per the API: merged, merge_commit_sha ec2f1fea…, head 5e2abe58d.
  - App tree: `git rev-parse ec2f1fea5:app` gives 23e589775a5aed6b07b3b1a4e16b647b660867df, as stated.
- Delivery digest, computed in this clone with the one-line command of §1:

```
$ python3 -c "import hashlib,sys; b=open(sys.argv[1],'rb').read(); s=b.split(b'<!-- BEGIN DELIVERY MANIFEST -->\n',1)[1].split(b'<!-- END DELIVERY MANIFEST -->',1)[0]; print(hashlib.sha256(s).hexdigest(), len(s))" sdd/records/gate2-team01-delivery.md
28a42f0f2e77bffc01337049b09f1149fb2fb171ab723ede88bd4b950a223e5e 7331
```

  It equals the expected digest (28a42f0f…3e5e, 7331 bytes). If the manifest is corrected as §8 asks, it becomes a new manifest with a new digest, and that one is what the verdict must cite.
- Governing text: `git diff --stat 31bee1e35 ec2f1fea5 -- sdd/specs sdd/plan sdd/tasks sdd/constitution.md` lists only `sdd/plan/ops/revision-v0.24.md` (+19). So spec v0.16, plan v0.21 and tasks v0.21 at ec2f1fea5 are the Gate 1 subject of DEC-326. The last three `gate:1 verdict` tokens in decisions.md are bc929d91…, fdb14a18… and 31bee1e3…, so DEC-326 is the newest.

## 2. The manifest, line by line

| Line | Result | Evidence |
|---|---|---|
| package | correct | tasks.md §31 at ec2f1fea5 has rows T-TEAM01-01 to -10 |
| approved revision | correct | DEC-317 (02:43 +07) names fdb14a18…, and the first task commit 4b97e1ab3 is dated 03:34 +07, after it. DEC-326 names 31bee1e3… (v0.24). Both commits exist and are ancestors of ec2f1fea5 |
| delivered commit | correct | As in §1. `git merge-base --is-ancestor <c> ec2f1fea5` holds for every commit the manifest names (23 commits checked) |
| tasks (10 lines) | correct | Each commit exists, is an ancestor, and its subject names its task. The files are compared in §3. The completion and binding rows (PRG-2323 to PRG-2342) cite the same short ids and say what the manifest says. PRG-2332 binds both a050f346e and 3fccfc079. Option A (3fccfc079, 06:24 +07) was built before DEC-321 (10:36 +07) and decided by it, as PRG-2332 states |
| follow-up commits | correct | PR #588 per the API: merged, merge_commit_sha b55bedbb…, head ec50d7ad…. 51761417d adds `0132_team_review_r1.sql` and c17532213 adds `0133_team_review_r2.sql` (`git log --name-status`), matching PRG-2344 and PRG-2347. PR #600: merged, merge_commit_sha 722fe2d4…, head 3e40792a3. 8fc25a7b8 changes IndependentReviewForm and TraceView, c1750231c adds the wording test, and a6d1a59ce changes the form, TraceView, Shell, terms.ts, the test and two e2e files, matching PRG-2428. PR #600 also carried ae891b65c (an SDD-DAY-01 fault), which edits two TEAM-03 test files (see the state-audit line) |
| CI reports | correct | `shasum -a 256 sdd/records/evidence/ci/ec2f1fea5…/vitest.json` gives d7071106…e7fe. The report reads numTotalTests 2330, numPassedTests 2302, numFailedTests 0, numPendingTests 28, success True. The MANIFEST.md working-tree row has run 46178406897 and the same digest. API, run 46178406897: name "sdd gate", head_sha ec2f1fea5…, event push, branch impl/first-wave, conclusion success. `python3 sdd/tools/archive_evidence.py verify` prints "97 stored report(s) verified; 0 problem(s)". PRG-2451 is not yet written, and I do not count that |
| e2e evidence | not verifiable here | There is no `sdd/records/evidence/e2e/ec2f1fea5…` folder and no MANIFEST row on this branch. PRG-2448 is unmerged. No smoke reaches the states of EV1-01 to EV1-03, so 41/41 does not contradict them |
| staging reports (c06111f1f) | correct | sha256 e1ef8fa2…b069b. The report reads 2325 total, 2310 passed, 0 failed, 15 pending, success True. MANIFEST.md staging row 108 matches. The PRG-2449 fact holds: `git diff --stat c06111f1f ec2f1fea5 -- app/supabase app/src/app/api app/src/domain app/installer` prints nothing |
| staging reports (7809e8dd0) | correct | sha256 5ae3fb03…7121. The report reads 2185, 2170, 0, 15 pending, success True. Row 107 matches |
| migrations | correct | The SHA-256 of all twelve files at ec2f1fea5 (`git show ec2f1fea5:app/supabase/migrations/<f> \| shasum -a 256`) equals the manifest. They were renumbered 0121–0130 → 0122–0131 in merge 2eab0a000 (stated by PRG-2343). `git diff --stat 7809e8dd0 ec2f1fea5` over 0122–0133 is empty, so PRG-2402's push at 7809e8dd0 applied these exact files. Pilot and main: records only (open item mig-0122-0131-push) |
| deviation | correct | Plan §21 "Order" requires "a read-only count … before the package's migrations reach a database … stated in the push record". PRG-2400 and PRG-2405 say it was not taken before the push, cannot be reconstructed, and was taken afterwards (12 projects: 9 two, 3 more; 1 package). The open item push-guard-team-count is named |
| generated scope | **wrong form, incomplete list (EV1-05)** | §1 requires "changed units · coverage-inventory version checked · proof or not applicable", and §4 refuses a verdict whose generated scope is not stated (AC-42). The line instead hands the check to the reviewer. It also omits changed units, from the union of the 16 package commits' `git show --name-only`: app/src/domain/{errors,export,exports,membership}.ts, app/src/ops/journal.ts, app/src/app/page.tsx, app/src/app/api/_lib.ts, app/supabase/schema.snapshot.sql and app/e2e (a6d1a59ce). Against `sdd/records/coverage-inventory-v3.md` (sha256 4ee2f01d…2a1, the latest), every changed unit is listed under "Not generated scope". None touches the draft slice (drafts.ts, its routes, 0001's draft tables), and no migration 0122–0133 defines a draft function or table. So generated scope is **not applicable** |
| state audit | **SHA, counts and fixes correct; the TEAM-03 clause wrong at the delivered commit (EV1-04)** | `shasum` of the stored file gives ffb26e48…bbf9, the same at ec2f1fea5. The file reports H-1, M-1, M-2, M-3, L-1 and L-2. At ec2f1fea5: M-1 is fixed by one function `proof_write_rule`, called by `record_proof`, `delivery_view` can_prove and `resume_view`'s proof item. M-2 is fixed (team_declaration "every [team:<code>] text … starts with that code's declared sentence (M-2)"). M-3 is fixed (`clearsNotAdmitted` and `teamClears`). H-1 is answered by 0131 as DEC-321. L-2 is fixed and L-1 stays open (low). Nothing at medium or higher of that audit is open. But "the test files of plan §6 row TEAM-03 unedited (158 of 158)" is not true of ec2f1fea5: see §5, AC-TEAM-03 |
| agent reviews | **correct on substance, imprecise (EV1-06)** | Comments 7233225996 and 7234521514 (zintaen) both cover 56255d145 and 4499b0105. 7234521514 adds a section "Head ec50d7ad5…" (PR #588's merged head): high 0, medium 0, lows R3-L-1 and R4-L-1 open. 7242641002 covers PR #600 up to 9519d1817, but PR #600 merged at head 3e40792a3, a records-only commit (annex.md, +3/−1) that the comment does not name. At that merge, the third place of PR #600's round-1 medium M-1 (the override result message) was left open as "predates, low". It was fixed later by 259ecf883 (PR #602, an ancestor of ec2f1fea5). The lows R3-L-1 (uncounted_proof reasons not tested against team.ts) and R4-L-1 are not in the "open findings" line |
| guides | correct | `git show --stat 8119796eb` lists approver.md, reviewer.md, org-admin.md, member.md and guide_operator.test.ts. My read is in §7 |
| decided exceptions | correct | DEC-321 says the full-case proof is chosen as today plus the creator check. PRG-2409 says resolves:spec-debt-DEC-321 by 31bee1e3 |
| not verified | correct, incomplete | Add: no smoke or unit test reaches a two-person verdict on the capabilities screen's trace, the setting-on statement, or a higher-case package on the Organization screen (EV1-01 to EV1-03); and the e2e evidence of ec2f1fea5 is not stored on this branch |
| open findings | **wrong after this review** | This review raises findings of medium and higher (§8). Also: e2ebase-review-lows item 1 has since been fixed by 259ecf883, and R3-L-1 and R4-L-1 of PR #588 and L-1 of the state audit are not named (state-audit-standing may hold L-1) |
| outside this verdict | correct | |
| GOD overrides | correct | As C-32 one-person mode reads |

## 3. Task commits against their planned files (tasks §31)

The files are from `git show --name-only --format= <commit>`. Every commit also touches `app/src/domain/export.ts`, and the database tasks also touch `schema.snapshot.sql` and `privilege-catalog.ts`.

| Task | Planned (tasks §31) | Changed | Result |
|---|---|---|---|
| -01 | migration, snapshot, team.ts, errors.ts, _lib.ts, separation route, admin page/AdminActions, refusal.tsx, privilege-catalog, team_declaration, team_counting, api/separation | all of these, plus audit4_maintenance and ui/action_inventory (catalog sweeps) | matches |
| -02 | migration, team.ts, independentReviews.ts, two routes, revision/delivery screens, IndependentReviewForm, tests | all except team.ts (its codes come from -01) | matches |
| -03 | migration, journal.ts, journal, team_one_person, team_two_people, team_label, team_separation tests | all of these, plus team-fixtures and installer/upgrade (deviation in PRG-2329; plan v0.21 R-35 restates it) | matches |
| -04 | migration, stage.ts, app/page.tsx, deliveries, team tests, db/resume_view | all except app/page.tsx (in -06); option A in 3fccfc079 | matches |
| -05 | migration, membership.ts, member route, AdminActions, tests, ui/admin_members | all of these, plus a fourth member in six existing tests (PRG-2327). None of the six is in row TEAM-03's list, and no assertion changed | matches |
| -06 | migration, StageLine, TraceView, zip, ItemList, TeamLabel, ArchiveExport, package/revision/delivery pages, app/page.tsx, tests | all of these, plus the trace route and steps.ts | matches |
| -07 | migration, project page, admin page, TeamStatement, refusal.tsx, tests | all except AdminActions | matches |
| -08 | sdd/records/evidence/team | the audit file, plus the fixes (team.ts, refusal.tsx, migration, team_proof_rule) | matches |
| -09 | four guides, guide_operator.test.ts | the same | matches |
| -10 | migration, exports.ts, exports route, zip, IndependentReviewForm, tests | the same | matches |

## 4. Reports bound to the commit

- `report-sha256:d7071106dfe5aee37c47728dab09a1b44ac45cb74b7d21ba407826b8ee18e7fe`: CI at ec2f1fea5, found in MANIFEST.md with the same commit, verified by `archive_evidence.py verify`.
- `report-sha256:e1ef8fa210c136fb3e0dcd382225499b7c56262f62b3327d8a6d214d602b069b`: staging at c06111f1f (row 108). Under DEC-328 rule 2 it stands for ec2f1fea5, because no database, route, domain or installer file differs.
- `report-sha256:5ae3fb032b2f41e574b3236cfb09d95b862b3a19e98e2fbd4464c79c764e7121`: staging at 7809e8dd0 (row 107).

Per-file results of this package's tests, CI at ec2f1fea5 and staging at c06111f1f:

| Test file | CI | Staging |
|---|---|---|
| team_one_person | 14/14 | 14/14 |
| team_two_people | 13/13 | 13/13 |
| team_counting | 16/16 | 16/16 |
| team_label | 7/7 | 7/7 |
| team_separation | 5/5 | 5/5 |
| team_declaration | 9/9 | 9/9 |
| team_proof_rule | 4/4 | 4/4 |
| independent_reviews | 12/12 | 12/12 |
| review_bundle | 6/6 | 6/6 |
| recovery_import_team | 2/2 | 2/2 |
| journal | 36/36 | 34 passed, 2 skipped (override/submission tamper cases, not v3) |
| guide_operator | 20/20 | 20/20 |
| api/independent_reviews | 9/9 | 9/9 |
| api/review_bundle | 7/7 | 7/7 |
| api/separation | 6/6 | 6/6 |
| api/remove_member | 6/6 | 6/6 |
| api/remove_member_owner | 6/6 | 6/6 |
| api/exports_label | 5/5 | 5/5 |
| db/resume_view | 4/4 | 4/4 |
| db/team_statement | 10/10 | 10/10 |
| ui/team_label | 8/8 | 8/8 |
| ui/team_statement | 18/18 | 18/18 |
| ui/admin_members | 3/3 | 3/3 |
| installer/upgrade | 21/21 | 21/21 |
| ui/independent_review_wording | 5/5 | not in the staging run (added after c06111f1f) |

## 5. Criteria (sections cited, tests, assessment)

Texts are those of spec v0.16 §15 and plan v0.21 §6 at ec2f1fea5, as revision v0.24 restated them.

**AC-TEAM-01, one person.**
- Deciding check: row TEAM-01.
- Tests:
  - team_one_person: "with no independent review: refused independent_review_missing, nothing decided"; "an independent review of another revision does not count"; "passes with a valid independent review and no other member's review; the label names the review"; "of two valid independent reviews the label names the newer"; "a C-11 override on the exact subject stands in…"; "rows 09 and 10 still refuse on the one-person fixture…"; the Gate 2 counterparts; "rows 16 and 42 still refuse…"; "the approver records every assessment, with no designation"; "the approver proves a run they created…"; "does not show the setup step 'no evidence reviewer'".
  - independent_reviews and api/independent_reviews: `independent_review_subject`, `_incomplete` per field, and `_names_actor` for email, account id and whole-word name in any case (a part-word is accepted).
- Do the tests check the criterion? Yes. Both gates call `review_condition_met` → `independent_review_ok` (the newest valid review on the exact digest, its report still bound, its identity not naming the current approver).
- Passed: CI and staging, every file.
- Gaps (low, EV1-09):
  - "Remove evidence" and "mismatch delivery" of row 16 are not run on the one-person fixture. Those checks do not depend on the case.
  - The identity, digest and empty-field refusals happen at record time, not at the gate. That is equivalent, because a refused record does not exist.
- **Satisfied.**

**AC-TEAM-02, two people.**
- Deciding check: row TEAM-02.
- Tests: team_two_people (13), covering:
  - the member who contributed, submitted and created the run assesses and proves, and the approver accepts with no override;
  - each gate is refused until the member reviews the exact subject;
  - the approver's assessment and proof are refused `assessor_not_allowed` and `proof_not_allowed` by the function and the route, with nothing stored;
  - with no designation, `no_evidence_reviewer` names S;
  - `other_person_not_member` names the approver, or S first when the admission was ended;
  - a review and assessments still count after the person leaves;
  - the run fallbacks.
  db/resume_view and team_proof_rule support it.
- Passed: yes.
- Gap (low, EV1-09): "refused via GUI" is shown on view data (`can_prove` false, `assessment_refusal` sentence), not on a rendered two-person delivery page.
- **Satisfied.**

**AC-TEAM-03, three or more, setting off, as before.**
- Deciding check: row TEAM-03 (`git diff` of 19 listed files, no edited line, on the package's last commit).
- Against the Gate 1 commit fdb14a18 at the delivered commit, `git diff --stat fdb14a18 ec2f1fea5 -- <the 19 files>` shows three files changed:
  - `app/tests/value_sets.test.ts` (+7): KEYS-01 value-set pins (c725c7d2f, 878991d0d). These were already in the package's base e7e69ffd3, and no existing line changed.
  - `app/tests/api/gate2.test.ts` (1 line) and `app/tests/ui/delivery_gate2_states.test.ts` (+4/−3): ae891b65c, PR #600, an SDD-DAY-01 fault. "ACCEPTED (Gate 2)" pins became "Delivery acceptance (Gate 2)</a>: ACCEPTED", and a help-link-stripping `panel` helper was added.
- Against the package's own base: `git diff --stat e7e69ffd3 b55bedbb7 -- <files>` (and at c17532213 and ec50d7ad5) is empty. No commit of this package touched these files.
- All 19 files pass in CI at ec2f1fea5: 158 tests, 158 passed (per file 12, 24, 8, 13, 11, 3, 14, 5, 2, 7, 22, 3, 2, 1, 5, 2, 13, 4, 7).
- The edited lines change rendered-word pins, not a request, refusal or gate outcome. Full-case views, labels and override counts are unchanged (fork read of the full branches; override_rules suite passing).
- **Satisfied in substance.** "No edited line at the delivered commit" is literally false for two files that a later package edited. EV1-04 corrects the manifest's wording.

**AC-TEAM-04, the label.**
- Deciding check: row TEAM-04.
- Tests:
  - team_label: "the label stored at Gate 1/Gate 2, per case"; "a gate never writes null".
  - ui/team_label (8): words; the stage line, revision screen, Plan and History tabs, My work's decide and accept items, delivery screen; never in the override's style.
  - api/exports_label (5): archive, task bundle and trace route each count first; the count is in the stored manifest under manifest_sha256; independent_review records with the report present:false; a two-person Gate 1 verdict with no review is counted but not shown, as v0.24 says.
  - recovery_import_team (2).
- SQL: archive and project counts use `team_label->>'case' in ('one','two')`; task and review bundles count by package; only `trace_revision` carries the count, by revision. This matches v0.24 (team01-trace-count).
- Passed: yes.
- But the trace screen names the people of a two-person label by user UUID, not by name:
  - `app/src/ui/TraceView.tsx:25` passes `names: {}`, and `TeamLabel.tsx:11` falls back to the id.
  - The test pins this as intended: `app/tests/ui/team_label.test.ts:112`, `expect(r).toContain(LABEL_TEXT.twoAssessed(M)); // the trace names people by id`, where M is a user id.
  - REQ-TEAM-06 fixes the label's words as "Two people: assessed by <name>", and AC-TEAM-04 requires that "the trace show[s] them".
- **Not satisfied** (EV1-01).

**AC-TEAM-05, counting.**
- Deciding check: row TEAM-05.
- Tests:
  - team_counting (16): ended memberships, joins, declared non-members and delivery declarations count; agents never; S and a GOD holder only as members; a join raises the case, and the approver's assessment then blocks `assessor_not_allowed`; a proof stored under the two-person fallback does not count for a full package; DEC-321's "two proofs … the newer failing today's checks: the older counts, as today, and the version is accepted".
  - api/remove_member: 3→2 and 2→1 refused `removal_lowers_case` naming S; S's removal succeeds.
  - db/team_statement: property test with seeds 1, 4, 7 and 10, the shown case compared with `team_case`.
- SQL: `team_case` counts memberships with `effective_to is null or effective_to > created_at`, plus contributions, plus submission_declarations.
- Passed: yes.
- **Satisfied.** The message names the owner by the letter "S", which is EV1-02's wording problem.

**AC-TEAM-06, the setting.**
- Deciding check: row TEAM-06.
- Tests:
  - api/separation (6): off on a new installation with no history row; a member, an approver, a GOD holder and an unadmitted user are refused `not_owner` with nothing written; each change is one history row with actor and time; append-only.
  - team_separation (5): a one-person Gate 1 passes with a C-11 override; a one-person Gate 2 is "refused even with one override, C-11 or C-12"; a two-person Gate 2 passes with C-12; the label records the setting; an earlier verdict keeps its label.
- Passed: yes.
- Gap (low): the GUI part rests on the Organization screen's owner-only guard, which this package does not test again.
- **Satisfied.**

**AC-DAY-10, small teams said.**
- Deciding check: row DAY-10.
- Tests: db/team_statement (10, property test included) and ui/team_statement (18: each case, the setting on, higher-case packages by title for members and by identifier for S, "each team refusal shows its rule and who clears it").
- Passed: yes.
- The content is complete. But the "who can clear it in plain words" clause is not met where the role letter is shown: "S designates a current member…", "S removes the member from the Organization screen.", "S, on the Organization screen.", and the setting-on statement "The organization owner (S) requires full separation" (EV1-02).
- **Not satisfied** for that clause alone.

**AC-80, declaration and journal.**
- Deciding check: row 80.
- Tests:
  - team_declaration (9): cases, eleven codes, raised codes declared, database sentences start with team.ts's, label fields, fromPostgres reason.
  - team_label: the column's NOT VALID shape check, bad shapes refused, a gate never writes null; bootstrap_load is read statically.
  - journal: "T-TEAM01-03: the format cyberos/decision/v3", where the nightly check verifies v2 and v3 entries and tampering a label breaks only v3.
  - Route-level codes for the independent-review codes, not_one_person_case, assessor_not_allowed, proof_not_allowed, removal_lowers_case and not_owner.
- Passed: yes.
- Gaps (low, EV1-09): no gate-route test shows `independent_review_missing`, `other_person_not_member` or `no_evidence_reviewer` as `reason` (they share fromPostgres, which is unit-tested), and bootstrap_load is not executed.
- **Satisfied.**

**AC-81, independent-review authority.**
- Deciding check: row 81 as v0.24 restated it.
- Tests:
  - api/independent_reviews: "signed out 401; a non-member and S who is not a member 404; nothing stored"; "a member and a GOD holder who are not the approver 403; nothing stored"; "the approver of a two-person and of a full-separation package is refused not_one_person_case; nothing stored"; staged-but-unbound and other-project reports refused `_incomplete`; both screens show kind, identity, examined and report SHA-256.
  - independent_reviews: GOD holder not a member → not found; update, delete and truncate refused.
- Passed: yes.
- **Satisfied.**

**AC-82, S's removal.**
- Deciding check: row 82.
- Tests:
  - api/remove_member_owner (6): a member, an approver of another project, a GOD holder who is not S and a non-member are refused `not_owner` and nothing changes; S, not a member, removes the evidence reviewer 3→2 and 2→1, the designation ends, and every package's counted people and case are unchanged; S's removal of the current approver is refused; service_role-only grant.
  - ui/admin_members (3).
- Passed: yes.
- Gap (low): "unchanged after any removal" is asserted for S's removals only. It holds by construction.
- **Satisfied.**

**AC-84, review bundle.**
- Deciding check: row 84.
- Tests:
  - review_bundle (6): a draft, a ready and an approved revision, and a delivery version, each with only allowed identifiers. Seeded decoys (another revision, v2, the decision, both reviews, the draft, the run, a review) appear in no form. Attachments are present:false. A replay goes through `export_review_bundle_response` with one exports row. Not found, forbidden and not_one_person_case are each checked with nothing stored.
  - api/review_bundle (7): the same through POST /api/v1/exports, AC-53's zip digest, the control beside the form.
- Passed: yes.
- **Satisfied.**

**The v0.23 clauses of AC-03, AC-10, AC-41 and AC-61.**
- AC-03: `remove_member` refuses 3→2 and 2→1 whatever the setting; api/remove_member covers these, the setting on, and 4→3 allowed.
- AC-10: team_one_person (an independent review of each gate's exact subject), team_two_people, and the unedited gate suites for three or more.
- AC-41: the one- and two-person cases as above. In full, the only change is the fixed submitter/declared re-check; the assessments suites pass unedited.
- AC-61: db/resume_view ("one person…", "two people…"). In full, the control and queue still follow `run_reviewer_proof`, exactly as before, and complete_queues, ui/home_queues and ui/delivery_proof pass unedited.
- Passed: yes. **Satisfied** (all four).

**The full-separation proof choice that v0.24 restated (DEC-321).** In `full`, `counted_proof` and `generated_scope_proof` both take the newest proof for which `generation_proof_assessor_ok` passes, and its verdict decides. `generated_scope_proof` is byte-identical to e7e69ffd3. `generation_proof_assessor_ok` keeps the base checks and adds `assessed_by <> run creator`, and `run_reviewer_proof` skips the creator's proof. team_counting's DEC-321 case passed in CI and on staging. Correct.

## 6. The two things the records flag

**(a) team01-full-proof-views (PRG-2413).**

In `full`, `delivery_view` computes `awaited` and `can_prove` from `run_reviewer_proof` (snapshot at ec2f1fea5, line 4075), and `resume_view`'s proof item uses `run_reviewer_proof(rm.id) is null` (line 8198). The gate and the proof *shown* use `counted_proof`, as 0132 made them.

They differ only when the newest proof by the evidence reviewer of its time fails one of today's other checks (submitter, declared human, current approver). A scenario:
1. A full project with A (approver), B, C and D. B is the evidence reviewer and submitted the version.
2. B records a pass proof of run R (created by D). `record_proof` in full refuses only the creator.
3. Gate 2 is refused: "the regeneration checks lack an independent assessment".
4. The delivery page shows no counted proof, with 0133's note that a recorded proof does not count because its recorder submitted the version. `can_prove` is false for everyone, and the evidence reviewer's home lists nothing.
5. S designates C. C still gets no control and no home item, because B's proof is still "the evidence reviewer's of its time".
6. Only a direct `POST …/proofs` or a C-12 override clears it.

Classification: a **visible inconsistency, not a criterion failure**.
- AC-61's text, "lists a run as awaiting a proof only while … it has no proof by the evidence reviewer of that time", is met exactly.
- In full, the control and queue are the same as at e7e69ffd3. The pre-package page even showed B's proof as *the* proof while the gate blocked, so AC-TEAM-03 holds and the dead end is older than this package. 0133 now says it on screen.
- But ADR-013 point 3 (as v0.24 restated it) says in its last sentence that "`delivery_view` (`can_prove`, the proof shown) and `resume_view` (the proof item) call `counted_proof`". Its first sentence says `can_prove` keeps its checks verbatim in full. The build follows the first sentence.
- Agent severity medium, non-blocking (EV1-07). It is a disagreement between approved texts that DEC-326 approved knowingly, with the item open, owner analyst, due at the 2026-12 monthly review. Its fix changes AC-61 or ADR-013, so it belongs to a revision.
- A smaller related point: `resume_view` takes *who* may prove from `proof_write_rule`'s case, but *whether it is still awaited* from the version's own case. These can disagree for a run named by packages in different cases (low, EV1-07).

**(b) The fault fixed in PR #600 (fingerprints outside detail).** These places now meet AC-70:
- the record button marked `data-shown-value="subject to review"` (IndependentReviewForm.tsx:77-78; terms.ts:59);
- the report SHA-256 in details (line 21);
- the different subject and the bound report through `sha()` (lines 22, 75);
- result messages without a digest (lines 41, 48, 59);
- the trace's subject and report digests through `sha()` (TraceView.tsx:29);
- the override result message, PR #600's leftover, folded by 259ecf883 (RevisionActions.tsx:42).

Three places of this package's screens still show what AC-70 forbids, in states no smoke reaches:
1. **The trace's two-person labels show user UUIDs.** TraceView.tsx:25 passes `names: {}`. The capabilities screen renders the trace in `<details … open>` (`capabilities/page.tsx:69`), which the walk rule counts as visible (`e2e/support/wording.ts:50-51`: "an open `details` counts whole"; UUID is "record identifier", line 43). On the revision screen the trace is inside a closed details, which is fine. The unit wording test would miss this: it renders only a one-person trace, hides open details too, and keeps only "fingerprint" problems. EV1-01.
2. **The role letter "S".** It appears in team.ts:46, 48, 54, 55-56 and 105, shown through refusal.tsx:36 and TeamStatement. The database copies (snapshot lines 2041, 4815, 4935, 7828, 8883, 9029) reach the Gate 2 blocker list through `plain()`. The glossary replaces "S" (terms.ts:28), and `replacedTerms` matches "(S)". SDD-DAY-01 already replaced "S designates one" in `STATEMENT_TEXT.two` (`git diff b55bedbb7 ec2f1fea5 -- app/src/domain/team.ts`), but not these. The source wording test scans only app/src/app and app/src/ui. EV1-02.
3. **The Organization screen lists higher-case packages as `<code>{package_id}</code>`** (TeamStatement.tsx:24, admin/page.tsx:132). REQ-TEAM-09 requires the identifier, but it is not a declared shown value (terms.ts:59: pairing code, command, stale subject, subject to approve, subject to override, subject to review). EV1-03.

One more place, outside this package's code (RevisionActions.tsx:125 from ddd52c88d and :151 from 992fd4013): a reviewer or decider who is no longer a current member is shown by UUID. DEC-314 Q6 makes that state ordinary for two-person reviews. Low, EV1-10.

## 7. Guides changed by T-TEAM01-09 (DEC-327)

`git diff 8119796eb ec2f1fea5 -- docs/guide/{approver,reviewer,org-admin,member}.md` changes none of the team passages (only "Gate 2" → "delivery acceptance (Gate 2)" in org-admin.md, plus SDD-DAY-01 sections). I read each passage against migrations 0122–0133, team.ts and the components:

- Accurate:
  - who counts (members since the package's creation, current or former; declared humans; never an agent or the independent reviewer);
  - the thresholds, the setting, and that removal never lowers an existing package's case;
  - the case decided at each verdict;
  - one person: the approver assesses and proves, also their own run, and the setup step is hidden;
  - two people: who reviews and who assesses, records counting after a person leaves, and `other_person_not_member` with both clearing variants;
  - full separation as before;
  - re-check at the gate, with the code in the detail;
  - the approver's Remove refused for 3→2 and 2→1, with the quoted sentence;
  - where the independent review is placed and what every member sees;
  - review bundle content, form fields, and the already-bound report refused;
  - the refusal reasons, "a guard, not a control", immutable, several allowed, the newest valid one counts;
  - no review → refused, a C-11 override stands in, no one-person Gate 2 with the setting on;
  - label wording and places, count first, not an override;
  - the owner's setting panel, history, default off;
  - "Remove from project" (not for the approver, designation ends, ending an admission may lower the case);
  - the statement below each project's roles, with identifiers and no titles.
- Inaccurate (all low, EV1-08):
  - G-1: all four guides cite "Who counts on <project>" as a visible place. It exists only as the section's `aria-label` (TeamStatement.tsx:17-19); no visible heading carries it.
  - G-2: reviewer.md says a refused attempt shows `team:assessor_not_allowed` / `team:proof_not_allowed` in the detail, without limiting this to the one- and two-person cases. In full the refusals stay prose with no team code (REQ-TEAM-04).
  - G-3: member.md says the organization owner and a rule-override holder "count only when they are or were members", but `team_case` counts any declared human. Spec REQ-TEAM-01 carries the same tension.
- `guide_operator.test.ts` (20 passing) checks only that quoted names exist, that quoted sentences equal team.ts, that codes are declared, and that some substrings are present. It checks no behaviour claim.

Guides: no finding of medium or higher, and three lows. DEC-327 closes team01-guides-read on a read with no findings, so this read does not close it. That is the owner's call once G-1 to G-3 are fixed or accepted.

## 8. Findings

Severity is given as blocking or non-blocking (§2), then the agent severity (high: wrong behaviour or against an approved text; medium: two texts disagree or an implementer would have to guess; low: wording, a missing reference or a test gap).

**Criteria and product (AC-TEAM-04, AC-DAY-10, AC-70 on this package's screens)**

- **EV1-01: blocking, high.**
  - Place: `app/src/ui/TraceView.tsx:23-25`; `app/tests/ui/team_label.test.ts:112`; `app/src/app/projects/[projectId]/capabilities/page.tsx:69`.
  - What is wrong: the trace screen shows a two-person label as "Two people: assessed by <user UUID>" and "reviewed by <user UUID>". On the capabilities screen this is outside any closed detail. That is against REQ-TEAM-06's "<name>", AC-TEAM-04 ("the trace show[s] them") and AC-70 (no record identifier outside detail), and the unit test pins it as intended. It is the same class of fault PR #600 fixed as "a product fault of this package against AC-70" before this Gate 2 (PRG-2428).
  - Resolution:
    - Give TraceView the names: return a names map, or `team_label_view`, beside each raw label from `trace_revision` and `trace_submission` (new migration), or resolve names on the page. The route and `trace.json` keep ids.
    - Change the pin at team_label.test.ts:112 to expect the name.
    - Add a two-person trace to `independent_review_wording.test.ts`, keep its "record identifier" problems, and treat open details as visible, as the walk rule does.
- **EV1-02: blocking, medium.**
  - Place: `app/src/domain/team.ts:46,48,54,55-56,105`; `app/src/ui/refusal.tsx:36`; `app/src/ui/TeamStatement.tsx:10`; database texts at snapshot lines 2041, 4815, 4935, 7828, 8883, 9029.
  - What is wrong: the role letter "S" is shown in the who-clears texts of `no_evidence_reviewer`, `removal_lowers_case`, `not_owner` and the not-admitted variant of `other_person_not_member`, in the setting-on statement on every People tab and on the Organization screen, and, from the database, in the Gate 2 blocker list. That is against AC-70 ("no role letter"), AC-83 / DEC-314 Q5 (the held "by S" replaced, the check keeping no exception) and the plain-words clause of AC-DAY-10 / REQ-TEAM-09.
  - Resolution:
    - Write "the organization owner" in those team.ts texts and in the database texts. The database texts need a migration, because team_declaration holds them equal.
    - Add team.ts's screen texts to the source wording test.
- **EV1-03: blocking, medium.**
  - Place: `app/src/ui/TeamStatement.tsx:24`; `app/src/app/admin/page.tsx:132`; `app/src/ui/terms.ts:59`.
  - What is wrong: REQ-TEAM-09 requires higher-case packages on the Organization screen "by its identifier … without its title". AC-70 allows a record identifier outside detail only as a declared exception. The build shows the UUID in `<code>` without declaring it, so two approved texts were reconciled by neither.
  - Resolution: add a shown-value kind (for example "package identifier") to `SHOWN_VALUES` and mark the element with `data-shown-value`, as PR #600 did for "subject to review", with a test on the admin page.

**Manifest**

- **EV1-04: blocking until the manifest is corrected, medium.**
  - Place: the "state audit" line.
  - What is wrong: "the test files of plan §6 row TEAM-03 unedited (158 of 158)" is untrue of the delivered commit. Against fdb14a18, value_sets.test.ts (+7, KEYS-01, in the package's base), api/gate2.test.ts and ui/delivery_gate2_states.test.ts (ae891b65c, PR #600, SDD-DAY-01) differ. Against the package's base e7e69ffd3 the files are unedited at the package's merged head b55bedbb7.
  - Corrected line: `state audit:        T-TEAM01-08: sdd/records/evidence/team/state-audit-2026-11-28.md (SHA-256 ffb26e48a32af7661d18361d388ba40c6a87d92792d6136e37fe61b29c67bbf9; PRG-2339, PRG-2340): 1 high, 3 medium, 2 low; the mediums fixed in 0130, the high answered by 0131 and decided by DEC-321, L-2 fixed, L-1 open; the 19 test files of plan §6 row TEAM-03 have no line edited by this package (git diff e7e69ffd3 b55bedbb7 empty) and pass 158 of 158 at the delivered commit; at the delivered commit app/tests/api/gate2.test.ts and app/tests/ui/delivery_gate2_states.test.ts carry the wording pins of ae891b65c (SDD-DAY-01, PR #600) and app/tests/value_sets.test.ts the additive pins of SDD-KEYS-01, which change no request, refusal or gate outcome`
- **EV1-05: blocking until the manifest is corrected, medium.**
  - Place: the "generated scope" line.
  - What is wrong: no coverage-inventory version, no "not applicable", and an incomplete list of changed units (§2), against §1's format and §4's refusal condition (AC-42).
  - Corrected line: `generated scope:    not applicable against coverage inventory v3 (sdd/records/coverage-inventory-v3.md, sha256 4ee2f01de5acbdedbcbca17ad17059cf96e589a784cf97fcb38696aad8aab2a1): changed units app/supabase/migrations (0122 to 0133) and schema.snapshot.sql, app/src/domain (team, independentReviews, errors, export, exports, membership), app/src/ops/journal.ts, app/src/app (api/_lib.ts, api/v1 routes, page.tsx, projects, admin), app/src/ui, app/tests, app/e2e (support/local-supabase.mjs, walk_main), docs/guide, all listed there as not generated scope; none touches the transitional draft slice`
- **EV1-06: non-blocking, low.**
  - Place: the "agent reviews" and "open findings" lines.
  - What is wrong: PR #600 merged at head 3e40792a3 (records only), which comment 7242641002 does not name. At that merge, the third place of round-1 M-1 stayed open as a pre-existing low until 259ecf883 (PR #602). The open lows R3-L-1 and R4-L-1 (PR #588) and the state audit's L-1 are not listed.
  - Corrected lines:
    - `agent reviews:      posted under DEC-319 and DEC-322 as the reviewer's unchanged text: PR #588 (issue comments 7233225996 and 7234521514, the latter covering the merged head ec50d7ad5), PR #600 (7242641002, covering to 9519d1817; the merged head 3e40792a3 changes only the annex); nothing of medium or higher open at PR #588's merged head; at PR #600's merge the third place of round-1 M-1 (the override result message, older than this package) stayed open as a low and was fixed by 259ecf883 in the delivered commit; this delivery's independent review: <its record>`
    - The "open findings" line: add R3-L-1, R4-L-1 and audit L-1, and this review's open findings.
- **EV1-07: non-blocking, medium.**
  - Place: team01-full-proof-views.
  - What is wrong: §6(a). ADR-013 point 3's last sentence and the build disagree, and its first sentence agrees with the build. AC-61 is met.
  - Resolution: the revision the open item already names. Also align `resume_view`'s awaited test with `proof_write_rule`'s case (low).

**Labels, tests and guides (all non-blocking)**

- **EV1-08: non-blocking, low.**
  - (i) `gate2_accept` writes `reviewed_by` only when the approver contributed (snapshot ~5004). REQ-TEAM-06's "who reviewed, when a review was recorded" can be read wider. Restate it as "a review the gate counted", or write any review of the exact digest.
  - (ii) Under a C-12 override, `assessed_by` lists the latest assessor even when that assessment was blocked. State it, or limit it to counting assessments.
  - (iii) Guides G-1, G-2 and G-3 of §7.
- **EV1-09: non-blocking, low.** Test gaps:
  - AC-TEAM-02's GUI refusal is shown on view data only;
  - row 16's "remove evidence" and "mismatch" are not run on the one-person fixture;
  - no gate-route `reason` test for `independent_review_missing`, `other_person_not_member` or `no_evidence_reviewer`;
  - bootstrap_load is read statically;
  - "unchanged after any removal" is asserted for S's removals only;
  - R3-L-1;
  - the stale comment at team_counting.test.ts:205-206 still cites "team01-proof-selection-text … awaits its ruling".
- **EV1-10: non-blocking, low, not this package's code.** RevisionActions.tsx:125 and :151 show a user UUID for a reviewer or decider who is no longer a member. Return the email from the view.

Part 5 checks, with nothing found:
- No path to pass a gate with fewer distinct people than the case requires:
  - The case is read under the project and package locks and `team:separation` (shared); `set_full_separation` takes it exclusively.
  - In two-person reviews `reviewer_id <> actor`, and the reviewer is a counted member.
  - The approver is excluded from two-person assessments and proofs, and designation refuses the approver.
  - Zero counted cannot arise, because the approver is a member.
  - A one-person review naming a later-appointed approver is rejected at read time.
- No removal lowers the case without the organization owner. Only `end_admission` (owner only), `remove_member` (3→2 and 2→1 refused) and `remove_member_by_owner` (owner only) end memberships, and `memberships_guard` and `forbid_truncate` stop any other path.
- Labels say nothing false, apart from EV1-01's ids in place of names and EV1-08's readings.

Findings, AC-TEAM-01, -02, -03, -05, -06, AC-80, -81, -82, -84, AC-03, -10, -41, -61: none at medium or higher. Only the lows of EV1-09 and the manifest wording of EV1-04.

Checked: the manifest and its digest (28a42f0f…3e5e, 7331 bytes, computed here); the 23 commits it names (existence, ancestry, files); the completion and binding rows PRG-2323 to PRG-2342, and PRG-2343, -2344, -2347, -2400, -2402, -2403, -2405, -2409, -2413, -2417, -2428, -2432; DEC-317, -321, -326, -327 and the gate:1 tokens; the CI report (SHA-256, totals, MANIFEST row, run 46178406897 via the API) and `archive_evidence.py verify` (97 verified, 0 problems); both staging reports (SHA-256, totals, rows 107 and 108); the PRG-2449 diff; the SHA-256 of the twelve migrations at ec2f1fea5 and their equality at 7809e8dd0; coverage inventory v3; the state audit (SHA-256) and its findings in the delivered SQL; the review comments 7233225996, 7234521514 and 7242641002 and PRs #588, #600 and #602 via the API; the TEAM-03 diff against fdb14a18 and e7e69ffd3 and its 158 results; spec §15 and §23, plan §6 and §21, tasks §31, ADR-013 point 3 and revision-v0.24.md at ec2f1fea5; the gate, assessment, proof, removal, label, export and view SQL in the ec2f1fea5 schema snapshot; the package's UI components and pages for AC-70; the four guides against the build; and per-file results of 26 test files in the CI and staging reports. Not checked: the e2e evidence of ec2f1fea5 (not on this branch); pilot and main; any test run by me.

evidence review — blocking findings: 5 (EV1-01, EV1-02, EV1-03 product; EV1-04, EV1-05 manifest lines, resolved by correcting them before the manifest is committed)

## 9. Per-criterion assessments the owner can adopt

| Criterion | Deciding check | Tests (file) | Passed at ec2f1fea5 (CI) / c06111f1f (staging) | Assessment |
|---|---|---|---|---|
| AC-TEAM-01 | row TEAM-01 | team_one_person, independent_reviews, api/independent_reviews | 14/14, 12/12, 9/9 both | satisfied (low gaps EV1-09) |
| AC-TEAM-02 | row TEAM-02 | team_two_people, db/resume_view, team_proof_rule | 13/13, 4/4, 4/4 both | satisfied (GUI refusal via view data, EV1-09) |
| AC-TEAM-03 | row TEAM-03 | the 19 listed files | 158/158 (CI) | satisfied: no line edited by this package; two files carry later SDD-DAY-01 wording pins and one carries additive SDD-KEYS-01 pins (EV1-04) |
| AC-TEAM-04 | row TEAM-04 | team_label, api/exports_label, ui/team_label, recovery_import_team | 7/7, 5/5, 8/8, 2/2 both | **not satisfied**: the trace screen names people by UUID (EV1-01) |
| AC-TEAM-05 | row TEAM-05 | team_counting, api/remove_member, db/team_statement | 16/16, 6/6, 10/10 both | satisfied |
| AC-TEAM-06 | row TEAM-06 | api/separation, team_separation | 6/6, 5/5 both | satisfied |
| AC-DAY-10 | row DAY-10 | db/team_statement, ui/team_statement | 10/10, 18/18 both | **not satisfied** for "who can clear it in plain words" only: the role letter S (EV1-02) |
| AC-80 | row 80 | team_declaration, team_label, journal | 9/9, 7/7, 36/36 (staging 34 + 2 skipped, not v3) | satisfied (low gaps EV1-09) |
| AC-81 | row 81 (v0.24) | api/independent_reviews, independent_reviews | 9/9, 12/12 both | satisfied |
| AC-82 | row 82 | api/remove_member_owner, ui/admin_members | 6/6, 3/3 both | satisfied |
| AC-84 | row 84 (v0.24) | review_bundle, api/review_bundle | 6/6, 7/7 both | satisfied |
| AC-03 (v0.23 clause) | row 03 / TEAM-05 | api/remove_member | 6/6 both | satisfied |
| AC-10 (v0.23 clause) | rows 10, TEAM-01, TEAM-02 | team_one_person, team_two_people, gate1, gate2 | passing both | satisfied |
| AC-41 (v0.23 clause) | rows 41, TEAM-01–03 | team_one_person, team_two_people, assessments, api/assessments, audit4_evidence_reviewer | passing | satisfied |
| AC-61 (v0.23 clause) | rows 61, TEAM-01, TEAM-02 | db/resume_view, team_one_person, team_two_people, complete_queues, ui/home_queues, ui/delivery_proof | passing | satisfied (EV1-07 is a text inconsistency, not this criterion) |
