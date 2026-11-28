# Agent review — not a human review, not an approval, on delivery digest 2f2ebb646f93252ba5332eba863f4ddb1cce22225795e1612a9a5e05e68f2d71

Final confirmation round. I am a Claude agent session, read-only: I wrote no file in the repository, made no commit and ran nothing heavy. **I hold no verdict.** I accept and approve nothing (C-08, C-10, C-15). The assessments below are proposals the owner may adopt (C-32, C-35).

The subject is `sdd/records/gate2-ver01-delivery-2.md`, untracked (`??`) in the working tree of `analyst/gate2-deliveries-2026-11-29`. HEAD has moved to 15cff6ffb, a merge of origin/impl/first-wave that includes PR #605. The delivered commit is unchanged: `ec2f1fea5e4b4131f8bf27531706c5a31a548642`.

## Digest

```
$ python3 -c "import hashlib,sys; b=open(sys.argv[1],'rb').read(); s=b.split(b'<!-- BEGIN DELIVERY MANIFEST -->\n',1)[1].split(b'<!-- END DELIVERY MANIFEST -->',1)[0]; print(hashlib.sha256(s).hexdigest(), len(s))" sdd/records/gate2-ver01-delivery-2.md
2f2ebb646f93252ba5332eba863f4ddb1cce22225795e1612a9a5e05e68f2d71 6742
```

This equals the coordinator's value. It supersedes f28a1351…ce42 and 5e95824e…82d4, which are no longer the subject.

## Only one citation changed between the markers

- Between the markers, `PRG-2453` occurs once and `PRG-2451` does not occur.
- Replacing that one `PRG-2453` with `PRG-2451` reproduces the bytes confirmed in the previous round exactly: SHA-256 `f28a13519cac11f7a94fc98fad656c8056181c7407e4e94c90a8c35aab4cce42`, 6742 bytes.
- So the only change between the markers is that citation on the CI line. Nothing else between the markers changed.
- The citation itself:
  - PRG-2451 at HEAD is now another session's row, the staging remote suite at ec2f1fea5 (progress.md line 1069).
  - PRG-2452 is that session's end row.
  - PRG-2453 is not written yet (no `| PRG-2453 ` row). It is the next free id, and the coordinator says it is written in the same commit as the manifest. As with PRG-2451 in the first round, its absence now is not a finding. The commit that adds the manifest must add that row.

## The CI line's evidence, checked again at HEAD

- `shasum -a 256` of the stored report is d7071106…e7fe.
- `sdd/records/evidence/ci/MANIFEST.md` line 76 is now committed (it arrived with the merge). It has the same commit, run 46178406897, artifact 15277200410, digest and totals 2330/2302/0.
- `python3 sdd/tools/archive_evidence.py verify` prints "98 stored report(s) verified; 0 problem(s)".

## The preamble sentence (outside the markers, so not part of the digest)

It now reads: "Every test set cited as this delivery's evidence ran at the delivered commit (DEC-328, rule 2)." It is true for this package:
- The stored vitest report is of ec2f1fea5 (run 46178406897, head_sha ec2f1fea5).
- The sdd gate run's tool tests ran on ec2f1fea5 on both Pythons: 279 tests in each job's second half, the release-name tests included.
- No staging run applies: the package changes no migration, database function, API route or domain module, and the manifest cites none. PRG-2451's staging suite at ec2f1fea5 exists but is not cited, which is consistent.
- The "Earlier runs" in the tool-tests line (PRG-2440, PRG-2435, PRG-2439, at commits before ec2f1fea5) are labelled as earlier runs, not as this delivery's evidence. So they do not contradict the sentence.

## Governing text unchanged by the branch's merge

- `git diff --stat 84033bafc HEAD -- sdd/specs sdd/tasks sdd/plan sdd/constitution.md sdd/tools .github` is empty.
- DEC-326 is still the newest `gate:1 verdict` row.
- No `gate:2` row exists for SDD-VER-01.

## State of the findings

| Finding | State |
|---|---|
| EV2-01 (generated scope) | closed (manifest line 20) |
| EV2-02 (tool tests, earlier runs) | closed (line 17) |
| EV2-03 (T-VER01-04 commits; follow-up commits) | closed (lines 13 and 15) |
| EV2-04 (EV1-04, EV1-09 in no item) | closed in the manifest (lines 22 and 26). The note stands: the analyst row that resolves ver01-shell-part should name them |
| EV2-05 (release_names.py docstring lines 23–29 name resolved open items) | open, low, non-blocking. It is in no manifest line, the code is unchanged at ec2f1fea5, and it goes to a later pull request |
| Review 1: EV1-01, -02, -05, -06, -08 | closed |
| Review 1: EV1-07 | closed by line 20 |
| Review 1: EV1-03, EV1-04, EV1-09 | open, shell part, not offered here. Carried to SDD-APPS-01's Gate 2 (ver01-shell-part, spec-debt-DEC-334) |

New findings this round: none. Findings of agent severity medium or higher: none.

## Per-criterion assessments the owner can adopt (unchanged from the first round)

Governing text: spec v0.16, plan v0.21 and tasks v0.21 at ec2f1fea5, equal to DEC-326's 31bee1e3.

"Gate run" means run 46178406897 on ec2f1fea5. Its jobs "records and tool tests" (runner python3) and "tool tests on Python 3.10" both succeeded with their test steps run. The release-name tests run through test_release_notes.py.

"This review" means my runs at the working tree, which equals ec2f1fea5 for sdd/tools, on Python 3.14.7: test_release_names 14 OK, test_release_notes 23 OK, test_sdd_release 42 OK, test_kit_release 29 OK.

| Criterion | Deciding check | Tests (file and test) | Passed on ec2f1fea5 | Assessment |
|---|---|---|---|---|
| AC-VER-01, SDD application | plan §6 row VER-01 (T-VER01-01) | sdd/tools/test_release_names.py Names: test_the_first_build_of_each_module_is_1_and_old_tags_are_ignored, test_leading_zero_and_month_out_of_range_are_refused, test_the_month_is_the_build_month_in_utc, test_build_is_one_above_the_newest_published_release, test_candidates_and_the_release_keep_the_first_candidates_name, test_a_refused_tag_uses_up_no_build_number, test_the_list_is_per_module_and_ignores_the_name_itself, test_the_kit_builds_no_candidates; Cli.test_check_passes_a_good_name_and_message_and_names_every_problem; sdd/tools/test_sdd_release.py Signing.test_a_name_that_is_not_the_next_build_is_refused_before_anything_is_built, Workflow.test_the_name_is_checked_against_published_releases_before_anything_is_built, Workflow.test_the_tag_names_a_release_or_a_numbered_candidate | gate run, both Pythons; this review | satisfied |
| AC-VER-01, kit | plan §6 row VER-01 (T-VER01-02) | sdd/tools/test_kit_release.py Release.test_a_kit_release_is_named_by_its_build_month_and_the_next_build, Release.test_the_kit_workflow_checks_name_and_tag_message_before_building_and_passes_them_on; test_release_names.py Names (above) | gate run, both Pythons; this review | satisfied |
| AC-VER-01, shells | — | — | — | not offered here: with SDD-APPS-01's Gate 2 (ver01-shell-part; EV1-03, EV1-04) |
| AC-VER-02, SDD application | plan §6 row VER-02 (T-VER01-03) | sdd/tools/test_release_notes.py ReleaseNotes.test_a_release_note_begins_with_the_operator_action_line_of_the_tag_message; test_sdd_release.py Signing.test_the_command_line_builds_and_verifies, Signing.test_a_tag_message_without_the_operator_action_line_is_refused_before_anything_is_built, Workflow.test_the_tag_message_is_read_from_the_annotated_tag_and_passed_to_the_notes; test_release_names.py OperatorLine.test_the_first_line_must_begin_with_operator_action | gate run, both Pythons; this review | satisfied |
| AC-VER-02, kit | plan §6 rows VER-02 and 79 (T-VER01-02, -03) | test_kit_release.py Release.test_the_kit_release_carries_notes_beginning_with_the_operator_action_line, Release.test_the_kit_workflow_checks_name_and_tag_message_before_building_and_passes_them_on; test_release_names.py OperatorLine (above) | gate run, both Pythons; this review | satisfied |
| AC-VER-02, shells | — | — | — | not offered here: with SDD-APPS-01's Gate 2 (ver01-shell-part) |
| AC-79, SDD and kit names (a later candidate and the release keep the first candidate's name; the kit's notes begin with the line) | plan §6 row 79 (T-VER01-01, -02) | test_release_names.py Names.test_candidates_and_the_release_keep_the_first_candidates_name, Names.test_build_is_one_above_the_newest_published_release, Names.test_the_kit_builds_no_candidates; test_kit_release.py Release.test_a_kit_release_is_named_by_its_build_month_and_the_next_build, Release.test_the_kit_release_carries_notes_beginning_with_the_operator_action_line | gate run, both Pythons; this review | satisfied |
| AC-79, the month in UTC from the build's clock | plan §6 row 79 | test_release_names.py Names.test_the_month_is_the_build_month_in_utc; test_kit_release.py Release.test_a_kit_release_is_named_by_its_build_month_and_the_next_build | gate run, both Pythons; this review | satisfied |
| AC-79, old tags still read and not renamed | plan §6 row 79 | test_release_names.py Names.test_the_first_build_of_each_module_is_1_and_old_tags_are_ignored | gate run, both Pythons; this review | satisfied |
| AC-79, installer accepts a target in this form, candidate included | plan §6 row 79 (T-VER01-04, installer part) | app/tests/installer/preflight.test.ts "a target named YEAR.MONTH.BUILD (T-VER01-04; spec §22 REQ-VER-04; plan §6 row 79)": "upgrade accepts --target 2027.1.1-candidate.2 and compares migrations as before", "refuses a target with a leading zero, and one that is not this release"; app/tests/guide_operator.test.ts "each command it gives is one the installer accepts (its own argument parser)" | stored report d7071106… of ec2f1fea5 (run 46178406897): passed (preflight 54/54, guide_operator 20/20) | satisfied |
| AC-79, shells (built version, BUILD.N, names) | plan §6 row 79 (T-VER01-04, shell part) | — | — | not offered here: with SDD-APPS-01's Gate 2 (ver01-shell-part; EV1-03, EV1-09) |
| REQ-VER-05 (T-VER01-05) | grep of the seven files, and a read (DEC-327 gives the read to this review) | the grep at ec2f1fea5 (empty); review 1's read of the seven files at 58129c9a (unchanged since, except kit-maintainers §4); this review's read of kit-maintainers §4 | — | satisfied (EV2-05 is outside REQ-VER-05's scope, non-blocking) |

Checked:
- the manifest, read in the working tree: its digest (computed as 2f2ebb64…2d71, 6742 bytes), its preamble, and a byte check that undoing the one citation change gives the digest confirmed last round (f28a1351…ce42);
- progress.md PRG-2450 to PRG-2452, and that no PRG-2453 row exists yet;
- the stored report's SHA-256, CI MANIFEST.md line 76, and `archive_evidence.py verify` (98 verified, 0 problems);
- `git diff --stat 84033bafc HEAD` over the governing text, sdd/tools and .github (empty);
- the newest gate:1 row (DEC-326), and that no gate:2 row exists for SDD-VER-01.

Everything else is carried from the rounds below, unchanged. I ran nothing beyond git, grep, shasum, the digest command and the evidence verify.

evidence review — blocking findings: 0

---

# Agent review — not a human review, not an approval, on delivery digest f28a13519cac11f7a94fc98fad656c8056181c7407e4e94c90a8c35aab4cce42

This is the confirmation round on the corrected manifest. Rules as before: a Claude agent session, read-only. It wrote no file in the repository, made no commit and ran nothing heavy. **It holds no verdict**, and it accepts and approves nothing (C-08, C-10, C-15). The round's subject is `sdd/records/gate2-ver01-delivery-2.md` in the working tree of `analyst/gate2-deliveries-2026-11-29` (HEAD 84033bafc, file untracked, `??`). The delivered commit is unchanged: `ec2f1fea5e4b4131f8bf27531706c5a31a548642`.

```
$ python3 -c "import hashlib,sys; b=open(sys.argv[1],'rb').read(); s=b.split(b'<!-- BEGIN DELIVERY MANIFEST -->\n',1)[1].split(b'<!-- END DELIVERY MANIFEST -->',1)[0]; print(hashlib.sha256(s).hexdigest(), len(s))" sdd/records/gate2-ver01-delivery-2.md
f28a13519cac11f7a94fc98fad656c8056181c7407e4e94c90a8c35aab4cce42 6742
```

This equals the coordinator's value. It supersedes the digest 5e95824e…82d4 (5846 bytes) that the round below reviewed. That earlier digest is not a subject any more.

**What changed against the text reviewed below.** I compared the file line by line with the text I read in the first round:
- lines 13, 15, 17, 20, 22 and 26 changed: tasks T-VER01-04, follow-up commits, tool tests, generated scope, answers to that review, and open findings;
- lines 1–12, 14, 16, 18, 19, 21, 23–25, 27 and 28 are byte for byte as reviewed.

So the line-by-line results of the first round stand for every unchanged line.

**The corrected lines**

| Line | Result | Evidence |
|---|---|---|
| tasks, T-VER01-04 (line 13) | true | "without its shell part: the installer test and the part of release_names.py that the SDD application and the kit share". 8bbc1f786 changes release_names.py, including `parse_at`, which `check` uses for sdd and kit, plus the three shell scripts (`git show --stat 8bbc1f786`). Note, no finding: 1683d62f6 also changes the three shell scripts besides the preflight test. "Without its shell part" already excludes them, so the line misleads no one |
| follow-up commits (line 15) | true | b3965b506: kit-maintainers §4 states DEC-325, and the `check` epilog prints the `gh api` command. 9344e301f and 12154740d: PR #602's review rounds, which change the guide's way on after a failed run (M-2, L-6) and add "a published tag never moves" to the guide and to docstring line 7 (L-2). 9344e301f also changes templates/AGENTS.md and an app UI test ("changes of other items") |
| tool tests (line 17) | true | PRG-2440: "test_release_names 14 of 14, test_release_notes 23 of 23 on 3.14 and 3.10 (by the reviewer)". PRG-2435: 93 of 93 at 58129c9a. PRG-2439: "kit tests 157 of 157 on 12154740d". The gate-run clause was already verified (279 tests in each job's second half, both Pythons) |
| generated scope (line 20) | true | `shasum -a 256 sdd/records/coverage-inventory-v3.md` gives 4ee2f01d…a2a1. v3 lists sdd/tools, docs/guide and app/tests under "Not generated scope" (lines 51–52 and the app/tests row). .github/workflows, app/apple and docs/legal are not listed. "None is generated scope" holds: no changed unit has a generation contract |
| answers to that review (line 22) | true | EV1-07 is answered by line 20 and EV1-08 by line 21. EV1-04 and EV1-09 are both shell-part matters and are assigned to ver01-shell-part (PRG-2436) by this line and line 26 |
| open findings (line 26) | true | as line 22. Note, no finding: no progress row yet names EV1-04 or EV1-09 under ver01-shell-part (`grep -n 'EV1-0[49]' progress.md standing.md` finds only the unrelated PRG-1541). Once committed, this manifest is the record of that assignment. The analyst row that resolves ver01-shell-part should name them |

**State of this review's findings**

| Finding | State |
|---|---|
| EV2-01 (generated scope) | closed (line 20) |
| EV2-02 (tool tests, earlier runs) | closed (line 17) |
| EV2-03 (T-VER01-04 commits; follow-up commits) | closed (lines 13 and 15) |
| EV2-04 (EV1-04, EV1-09 in no item) | closed in the manifest (lines 22 and 26). The note above stands |
| EV2-05 (release_names.py docstring lines 23–29 name resolved open items) | open, low, non-blocking: in no manifest line, and goes to a later pull request as the coordinator states. Code unchanged at ec2f1fea5 |

New findings this round: none.

**Per-criterion table: unchanged.** No corrected line changes a test, a report or the delivered commit. The table at the end of the first round stands as written:
- AC-VER-01 and AC-VER-02 for the SDD application and the kit: satisfied;
- AC-79 for the SDD and kit names, the UTC month, old tags and the installer: satisfied;
- REQ-VER-05: satisfied;
- AC-VER-01, AC-VER-02 and AC-79 for the shells: not offered here, decided with SDD-APPS-01's Gate 2 (ver01-shell-part).

Checked:
- the corrected manifest, read in full in the working tree, and its digest (computed: f28a1351…ce42, 6742 bytes);
- a line-by-line comparison against the text reviewed in the first round;
- the six corrected lines, against:
  - progress.md PRG-2435, -2436, -2439, -2440 and -2442;
  - `git show --stat` of 1683d62f6, 8bbc1f786, b3965b506, 9344e301f and 12154740d (read in the first round);
  - coverage-inventory-v3.md and its SHA-256;
- a grep of progress.md and standing.md for EV1-04 and EV1-09.

Nothing was run beyond git, grep and the digest command.

evidence review — blocking findings: 0

---

# Agent review — not a human review, not an approval

Independent review of the second Gate 2 delivery manifest of SDD-VER-01 (release names `YEAR.MONTH.BUILD`), in the place of the evidence reviewer's review record of `sdd/records/gate2-record-and-review.md` §2 (one-person mode, constitution C-32; C-11, C-37; DEC-327). The reviewer is a Claude agent session (sdd-reviewer role), read-only. It did not write this work. It wrote no file in the repository, made no commit, switched no branch and pushed nothing. It ran git with `GIT_OPTIONAL_LOCKS=0` and ran no precheck, vitest or end-to-end suite. **It holds no verdict.** It accepts nothing and approves nothing (C-08, C-10, C-15). The criterion assessments at the end are proposals the owner may adopt as his own (C-32, C-35).

What I examined:
- the manifest, line by line, against the records, git and the GitHub API;
- the code and tests at the delivered commit (`git show ec2f1fea5:<path>`);
- the stored CI report;
- the gate run's jobs, steps and logs;
- the four Python tool tests, run at the working tree;
- the guide PR #602 changed (DEC-327).

What I could not examine is in §6.

## 1. Subject

- Manifest: `sdd/records/gate2-ver01-delivery-2.md`, in the working tree of `analyst/gate2-deliveries-2026-11-29` (HEAD 84033bafc), not committed.
- Delivered commit: `ec2f1fea5e4b4131f8bf27531706c5a31a548642`, the merge of PR #602 into impl/first-wave.
  - Parents: 6084e9d67 and 5e2abe58d (`git log -1 --format=%P ec2f1fea5`).
  - API: PR #602 is merged, merge_commit_sha ec2f1fea5…, head 5e2abe58d.
  - App tree: `23e589775a5aed6b07b3b1a4e16b647b660867df` (`git ls-tree ec2f1fea5 app`).
- Delivery digest, computed in this clone with the one-line command of §1:

```
$ python3 -c "import hashlib,sys; b=open(sys.argv[1],'rb').read(); s=b.split(b'<!-- BEGIN DELIVERY MANIFEST -->\n',1)[1].split(b'<!-- END DELIVERY MANIFEST -->',1)[0]; print(hashlib.sha256(s).hexdigest(), len(s))" sdd/records/gate2-ver01-delivery-2.md
5e95824e26a8b880c5cc243dcb8aa57b1f9034b02913f9f91cb4c1a9243d82d4 5846
```

  This is the expected value (5e95824e…82d4, 5846 bytes). If any line is corrected before the commit (EV2-01 to EV2-04), the digest changes and must be computed again. A review cites one digest.
- Governing text: spec v0.16, plan v0.21, tasks v0.21.
  - `git diff --stat 31bee1e35 ec2f1fea5 -- sdd/specs sdd/plan sdd/tasks sdd/constitution.md` lists only `sdd/plan/ops/revision-v0.24.md | 19 +`. So the governing texts at the delivered commit are the Gate 1 subject of DEC-326.
  - DEC-326 is still the newest `gate:1 verdict` row in `sdd/records/decisions.md` at HEAD.
  - No `gate:2` row exists for SDD-VER-01. The five gate:2 rows have scopes: the first wave (GUI-01 to QUAL-01), PLAN-02/SOURCE-01/READY-01, DIST-01, PORT-01 and UX-01.
- Working tree against the delivered commit, for the tools I ran: `git diff --stat ec2f1fea5 -- sdd/tools` prints nothing, and `git status --short sdd/tools` prints nothing.

### Manifest lines, one by one

| Line | Result | Evidence |
|---|---|---|
| package | correct | tasks.md §30 at ec2f1fea5, rows T-VER01-01 to -05. The shell part is excluded here and again in the "tasks" and "not offered here" lines |
| supersedes | correct | `gate2-ver01-delivery.md` digest recomputed: `8cda72f0b07be441cf2b1ef60976b17beb8c3e41d3f6e9184cf6a69e99410605 4604`. Its delivered commit is 58129c9a (the file itself was written at 77565882f). PRG-2435 records the review, one blocking finding EV1-01, and "No Gate 2 question is asked on this delivery". No gate:2 row exists for it |
| approved revision | correct | DEC-317 names fdb14a18 (v0.23). DEC-326 names 31bee1e3 (spec v0.16, plan v0.21, tasks v0.21). Both commits are ancestors of ec2f1fea5. PRG-2409 lists "DEC-320's three items and DEC-325 in REQ-VER-04, plan section 20, ADR-011 point 7 and T-VER01-01" |
| delivered commit | correct | see §1. `git merge-base --is-ancestor` holds for all 12 task commits, 916ad1be1, e8e3c192a, 58129c9a5, 31cfb09d2, b3965b506, 9344e301f and 12154740d |
| tasks, T-VER01-01, -02, -03, -05 | correct | unchanged from manifest 1, which review 1 checked against PRG-2354 to -2359 and -2361. The rows read the same at HEAD (progress.md lines 972–979) |
| tasks, T-VER01-04 (the installer part only) | correct against binding row PRG-2359; imprecise (EV2-03) | `git show --stat 8bbc1f786` changes check_build.sh, release_notes.sh, set_version.sh, release_names.py (+52) and test_release_names.py, and no installer file. Its release_names.py part includes `parse_at` ("--at Z on 3.10", review L-1), which `check` uses for sdd and kit, so that part is offered code |
| follow-up commits | correct in substance; imprecise (EV2-03) | PR #584 and #597 are unchanged from manifest 1 and were verified again by API: #584 merged at 916ad1be from head e8e3c192; cyberskill-demo APPROVED on commit_id e8e3c192 at 2026-11-28T10:44:32Z. PR #602, commit by commit: 31cfb09d2 changes only test_release_notes.py (+4: imports Cli, Names, OperatorLine and Shells from test_release_names), so EV1-02. b3965b506: kit-maintainers §4 (DEC-325 procedure; `check --help` named) and release_names.py's `check` epilog, with a new test `Cli.test_check_help_prints_the_command_that_makes_the_published_list`, so EV1-05 and EV1-06. 9344e301f: PR #602's review round 1. In VER-01 units it changes kit-maintainers §4 (M-2: the way on after a failed run; L-2: "a published tag never moves, DEC-325") and release_names.py docstring line 7 (L-2), not the help text. It also changes `sdd/tools/templates/AGENTS.md` (kit-agent-rules) and `app/tests/ui/independent_review_wording.test.ts` (override message), which are other items. 12154740d: kit-maintainers §4 (L-6: the way on by whether the upload began). PRG-2440 says the same. PR #602's other commits (a46f09512, 259ecf883, bd7755451, the merge 721ae9f36, records 622f0b935 and 5e2abe58d) touch no VER-01 unit. No `.github/` file changed (`git diff --stat 58129c9a5 ec2f1fea5 -- .github` is empty), so no code-owner approval was needed |
| CI reports | correct | `shasum -a 256 sdd/records/evidence/ci/ec2f1fea5…/vitest.json` gives d7071106dfe5aee37c47728dab09a1b44ac45cb74b7d21ba407826b8ee18e7fe. The report: numTotalTests 2330, numPassedTests 2302, numFailedTests 0, numPendingTests 28, success True. `tests/installer/preflight.test.ts`: 54 passed. `tests/guide_operator.test.ts`: 20 passed. The working-tree MANIFEST.md row (uncommitted; PRG-2451 not yet written, not counted) has the same commit, run 46178406897, artifact 15277200410 and digest. API: run 46178406897 is "sdd gate", event push, head_sha ec2f1fea5…, conclusion success. Its artifact 15277200410 is `vitest-report-ec2f1fea5…`. `python3 sdd/tools/archive_evidence.py verify` prints "97 stored report(s) verified; 0 problem(s)" |
| tool tests | correct for the gate run; the earlier-runs clause is imprecise (EV2-02) | see the analysis below this table |
| staging reports | correct | `git diff --stat 58129c9a5 ec2f1fea5 -- app/supabase app/src/app/api app/src/domain` is empty. No task commit touches them (review 1) |
| migrations | correct | none (same diff) |
| generated scope | conclusion correct, line wrong (EV2-01) | `sdd/records/coverage-inventory-v3.md` (sha256 4ee2f01de5acbdedbcbca17ad17059cf96e589a784cf97fcb38696aad8aab2a1, unchanged since ec2f1fea5) lists `sdd/tools` (line 51), `docs/guide` (line 52) and `app/tests` under "Not generated scope". `.github/workflows`, `app/apple` and `docs/legal` are not listed. The line says review 1 "found none of them in coverage inventory v3", which is not what review 1 says (its §1 table, row "generated scope") |
| agent reviews | correct | API. Comment 7228650631: zintaen, 2026-11-27T21:40:11Z, PR #584, covers head aad1d173a. Comment 7235174012: 2026-11-28T06:14:55Z, PR #584, covers the merged head e8e3c192a. Comment 7243984136: 2026-11-28T18:41:37Z, PR #602. It covers 259ecf883 (round 1: M-1, M-2), 9344e301f (round 2: none medium; L-6), 622f0b935 (final head) and 5e2abe58d, which is PR #602's merged head; at 5e2abe58d: "no finding of medium or higher". `shasum -a 256` of the review 1 file gives 5149afbf…d934, as stated and as PRG-2435 says |
| answers to that review | correct for what it names; incomplete (EV2-04) | EV1-01: see "not offered here". EV1-02, -05, -06: §2 below. EV1-03: DEC-334 answer 14 and `pending:spec-debt-DEC-334` (owner analyst, due before SDD-APPS-01's Gate 2). Batch 1 Q14 (sdd/plan/ops/questions-batch-1-2026-11-29.md line 75) gives the purpose: "so that only accepted tags count as published for a shell". "EV1-04, EV1-07, EV1-08, EV1-09: lows" names no place for them, see EV2-04 |
| not offered here | correct, and it agrees with the approved text | see the analysis below this table |
| decided exceptions | correct | DEC-320. PRG-2409 resolves spec-debt-DEC-320 and -DEC-325 by 31bee1e3. PRG-2411 resolves ver01-published-source and ver01-shell-release-build by 31bee1e3, and ver01-refused-release-tag by DEC-325 |
| not verified | correct | the shell items of review 1's list fall away with the shell part. test_release_names.py now runs in CI (see "tool tests") |
| open findings | correct for medium and higher; incomplete for lows (EV2-04) | ver01-review-lows (PRG-2361) holds PR #584's L-2, L-3, L-5, L-6, N-1, N-4 and N-6. kitfollow-review-lows (PRG-2442) holds PR #602's L-3, L-4 and nits. Neither holds EV1-04 or EV1-09. `grep -rn 'EV1-0[4789]'` over progress.md, standing.md, decisions.md and sdd/plan/ops finds no row for this package's EV1 lows |
| outside this verdict | correct | PR #602's kit-agent-rules and override-message commits fall under it |
| GOD overrides | correct | as C-32 one-person mode reads (constitution unchanged since 31bee1e3) |

**The "tool tests" line.**
- Workflow, at the delivered commit:
  - `.github/workflows/sdd-gate.yml` line 352 (job "records and tool tests", runner python3) and line 410 (job "tool tests on Python 3.10") run `test_kit_release.py`, `test_release_notes.py` and `test_sdd_release.py`.
  - `sdd/tools/precheck.sh` line 78 does the same.
  - `test_release_notes.py` lines 11–14 import the four TestCase classes of test_release_names.py. No module defines `load_tests`, so unittest's loader collects them.
  - Collecting, not running, the second half of the gate step at the working tree (`SDD_TEST_SHARD=1,2/3`, `unittest.defaultTestLoader.loadTestsFromName` per module) gives 279 tests. `test_release_notes` contributes 23: its own 9, plus `test_release_names.Cli` (3), `Names` (8), `OperatorLine` (1) and `Shells` (2).
- Run 46178406897, step by step (API jobs list; logs fetched through the API, read locally):
  - "records and tool tests", step 9 "Status-check, review-evidence, evidence, kit and release-note tests": success. Log: "Ran 172 tests … OK" and "Ran 279 tests in 375.692s … OK".
  - "tool tests on Python 3.10": step 5 (scope) success, step 7 "The same tests under Python 3.10" conclusion success, not skipped. The log shows the step ran with `/opt/hostedtoolcache/Python/3.10.22/x64/bin/python`: "Ran 172 tests … OK (skipped=2)" and "Ran 279 tests in 410.793s … OK".
  - The second half's 279 equals the count collected at the delivered tree, which includes the 14 release-name tests.
- So the claim holds: the gate run on ec2f1fea5 ran the classes of test_release_names.py through test_release_notes.py on both Pythons.
- The earlier-runs clause is imprecise:
  - PRG-2439 says "kit tests 157 of 157 on 12154740d", not "the kit and release-tool tests", and names no files and no Python.
  - By counting `def test_` at 12154740d, 157 = test_kit 65 + test_kit_install 40 + test_kit_release 29 + test_release_notes 9 + test_release_names 14. That is my inference, not the row's text.
  - The direct earlier evidence for the fixed release-name tests is PRG-2440: "test_release_names 14 of 14, test_release_notes 23 of 23 on 3.14 and 3.10 (by the reviewer)". The line does not cite it (EV2-02).

**The "not offered here" line.**
- The shell part is excluded consistently in three lines:
  - "package": "without the shell part of T-VER01-04, which is not offered here";
  - "tasks": "T-VER01-04 (the installer part only)";
  - "not offered here": names AC-79's and AC-VER-02's clauses for the shells, and AC-VER-01 for the shells.
- No reader of the manifest can take those clauses as accepted here.
- It agrees with the approved text:
  - Tasks §30 phase close (tasks.md line 418 at ec2f1fea5): "T-VER01-04's shell part may be decided with SDD-APPS-01's evidence if the shells are built later, stated in its row".
  - PRG-2357, the row: "shell part checked by self-test only, no Xcode archive; decided with SDD-APPS-01's evidence when built".
  - PRG-2436 opens `pending:ver01-shell-part owner analyst due the Gate 2 of SDD-APPS-01 - decided there`.
- The manifest's "decided with SDD-APPS-01's Gate 2" is PRG-2436's reading of "with SDD-APPS-01's evidence". The two are compatible.
- Two points for the records, no finding:
  - SDD-APPS-01's own phase close (tasks.md line 382) does not name T-VER01-04's shell part. Only the open item carries it, so the APPS-01 manifest's "package" line has to name it.
  - The verdict row's `scope:` token is package-level (`scope:SDD-VER-01`). The row's prose must carry the exclusion, as DEC-279 did for T-PORT01-03 ("T-PORT01-03 only … every other task's code in the commit is not accepted here").
- "No shell has been built with set_version.sh or release_notes.sh": `git tag -l 'apps-v*'` in this clone prints nothing, and set_version.sh takes its version from an apps-v candidate tag (line 28). I could not check remote tags or Xcode builds beyond that, so this is consistent with the records but only partly verifiable.

## 2. The findings of review 1 at the delivered commit

| Finding | State at ec2f1fea5 | Evidence |
|---|---|---|
| EV1-01 (blocking) | closed | The shell part is not offered (see §1, "not offered here") |
| EV1-02 | closed | test_release_notes.py lines 11–14 (31cfb09d2). The gate run 46178406897 ran them on both Pythons (§1). This review's runs are in §3. A residue stays open as a low under kitfollow-review-lows L-4: the gate lists do not name test_release_names.py. |
| EV1-03 | open in code, decided, out of what is offered | See below the table |
| EV1-04 | open, not in an item (EV2-04) | tasks §30 unchanged (31bee1e3). The verdict side is handled by "not offered here" naming AC-VER-01 for the shells |
| EV1-05 | closed | See below the table |
| EV1-06 | closed | See below the table |
| EV1-07 | partly closed | Manifest 2 names coverage inventory v3 (sha prefix 4ee2f01d). But it misstates what review 1 found and does not say the three unlisted units are hand-written (EV2-01) |
| EV1-08 | closed | The "agent reviews" line cites both comments and which head each covers |
| EV1-09 | open, not offered, not in an item (EV2-04) | `git diff --stat 58129c9a5 ec2f1fea5 -- app/apple` is empty. set_version.sh line 30 and check_build.sh are unchanged |

**EV1-03.**
- The code is unchanged in the places review 1 named:
  - release_names.py lines 81–90 (`firsts` taken from every published tag of the build);
  - set_version.sh line 29 (`git tag -l 'apps-v*'` is the published list).
- DEC-334 answer 14 decides it: a refused shell candidate tag is deleted and pushed again. `pending:spec-debt-DEC-334` carries the text and the fix to SDD-APPS-01's Gate 2.
- Does it touch what is offered? No, by construction.
  - `name_problems` has one code path for every module. The modules differ only in the list they are given.
  - sdd_release.py `name_refusal` (lines 509–514) and kit_release.py `name_refusal` (lines 103–107) read `--published`, which the workflows build from the runs list with `status=success` (sdd-release.yml line 101; kit-release.yml line 99).
  - So a refused sdd or kit tag, whose run failed, never enters the list and cannot fix a build's name. That is REQ-VER-04's "the counter follows published releases".
  - The apps path (every tag) is reached only through `shell-version` from set_version.sh.
- One forward point. DEC-334's open item says the fix is "in release_names.py", a file that is offered and accepted here. A later edit there changes accepted code. Since 31cfb09d2 the release-name tests, and test_sdd_release and test_kit_release, run on every pull request in both gate jobs, so a regression of the sdd or kit path would fail the gate. SDD-APPS-01's delivery should cite that run. No finding.

**EV1-02: this review's runs.** The four tests, at the working tree (equal to ec2f1fea5 for sdd/tools), one at a time; totals are in §3.

**EV1-05.**
- docs/guide/kit-maintainers.md §4 at ec2f1fea5, last paragraph (line 35), says:
  - a published tag is never deleted or moved;
  - a refused tag with nothing published is deleted by the owner with his ruleset bypass and pushed again with a correct name and message;
  - each deletion is recorded with the tag, the commit, the refusal and the time;
  - run `release_names.py check` first;
  - a refused tag uses up no build number.
- That is DEC-325 (decisions.md line 345) and spec v0.16 REQ-VER-04 ("a release tag that was refused and under which nothing was published is deleted by the repository owner with his ruleset bypass and pushed again with a correct name and message, each deletion recorded, while a tag under which a release was published never moves").
- The way-on sentence ("a run that stopped before any upload has its tag deleted and pushed again as above if the release tools refused it, and otherwise Stephen is asked before tagging again; a run whose publish job began the upload follows that job's steps") stays inside DEC-325: it deletes only a refused tag, and asks in every other case.
- The open item `ver01-refused-release-tag` is no longer cited as open.

**EV1-06.**
- kit-maintainers.md §4 (line 21) now says "`release_names.py check --help` prints the `gh api` command that writes the published list FILE".
- `python3 sdd/tools/release_names.py check --help` prints, after the options, "The published list, as the workflows read it (repository and workflow file of the module: sdd-release.yml, kit-release.yml):", then `gh api --paginate "repos/OWNER/REPO/actions/workflows/sdd-release.yml/runs?event=push&status=success" \ --jq '.workflow_runs[].head_branch' > published.txt`.
- That is REQ-VER-04's "published" for sdd and kit. A kit maintainer substitutes kit-release.yml, which the parenthetical says.
- `test_release_names.Cli.test_check_help_prints_the_command_that_makes_the_published_list` pins it.

## 3. Tests run by this review (Python 3.14.7, working tree equal to ec2f1fea5 for sdd/tools)

```
$ python3 -m unittest sdd/tools/test_release_names.py     # started 19:33:37 UTC
Ran 14 tests in 0.431s
OK
$ python3 -m unittest sdd/tools/test_release_notes.py     # 19:33:39
Ran 23 tests in 26.980s
OK
$ python3 -m unittest sdd/tools/test_sdd_release.py       # 19:34:07
Ran 42 tests in 613.625s
OK
$ python3 -m unittest sdd/tools/test_kit_release.py       # 19:44:22
Ran 29 tests in 34.119s
OK
```

That is 108 runs: 14 + 23 + 42 + 29. The 23 include the 14 release-name tests a second time, so there are 94 distinct tests, all passing. Review 1 counted 93; the one added is EV1-06's help test. They ran one after another in a single background shell, one test file at a time, and the four runs did not overlap. Not run (outside the brief): `app/apple/scripts/check_build.sh --self-test` (shell part, not offered), Python 3.10 locally (the gate run covers it), vitest (the stored report is used), e2e. I also used the unittest loader to count the tests the gate's second half collects, without running them (§1).

## 4. What changed between 58129c9a and ec2f1fea5

```
$ git diff --stat 58129c9a5 ec2f1fea5 -- sdd/tools .github app/apple app/installer app/tests/installer docs/guide docs/legal
 docs/guide/agent.md             | 13 +++++++++++++
 docs/guide/kit-maintainers.md   |  4 ++--
 sdd/tools/release_names.py      |  8 +++++---
 sdd/tools/templates/AGENTS.md   |  5 +++++
 sdd/tools/test_release_names.py |  6 ++++++
 sdd/tools/test_release_notes.py |  4 ++++
 6 files changed, 35 insertions(+), 5 deletions(-)
```

- docs/guide/agent.md (DEC-328, PR #601) and sdd/tools/templates/AGENTS.md (kit-agent-rules) are not VER-01 units. No VER-01 tool, test or workflow reads them. The kit archive ships the template, but no criterion offered here concerns it.
- kit-maintainers.md: §4 text only (EV1-05, EV1-06). REQ-VER-05's grep at ec2f1fea5 over the seven files (`semantic version|minor version|two-version|semver|major\.minor|minor bump|X\.Y\.Z|two minor|latest two`) prints nothing (rc 1). "a MINOR release under DEC-131's rule" in §4 is history, as T-VER01-05's deciding check allows.
- release_names.py:
  - The docstring changed on line 7, which only `--help` and readers see.
  - `main()` gained the epilog (lines 136–137). It slices `__doc__`, so under `python -OO` it would raise in every subcommand. Nothing runs the tool that way, and the failure would stop a release rather than let a wrong one through. Already in kitfollow-review-lows.
  - `name_problems`, `operator_line`, `parse_at`, `shell_tag` and `shell_version` did not change.
  - sdd_release.py and kit_release.py import the module, and the epilog is built only inside `main()`, so their checks are unaffected.
- test_release_names.py: one test added. test_release_notes.py: the import, which makes the release workflows run the release-name tests twice (sdd-release.yml line 108, kit-release.yml line 103). That is harmless. The kit archive excludes `test_*.py` (kit_release.py lines 70–84), so the import does not reach the shipped kit.
- Unchanged: `.github`, `app/apple`, `app/installer`, `app/tests/installer`, `docs/legal`, docs/guide/operator.md, app/tests/guide_operator.test.ts, sdd_release.py, kit_release.py, release_notes.py, test_sdd_release.py and test_kit_release.py.
- So nothing in this range can have broken AC-VER-01, AC-VER-02, AC-79 (installer, kit, SDD names, UTC, old tags) or REQ-VER-05. The tests that decide them passed at ec2f1fea5 (gate run, stored report, §3).

## 5. Findings

**Subject and manifest**

- **EV2-01** (non-blocking; agent severity low: a line of a record that is never edited misstates its source, and the conclusion stands). Manifest "generated scope" line; gate2-record-and-review.md §1 ("coverage-inventory version checked") and §4 ("against coverage inventory <version>").
  - The line says review 1 "found none of them in coverage inventory v3".
  - Coverage inventory v3 lists `sdd/tools` (line 51), `docs/guide` (line 52) and `app/tests` (the installer and guide tests) as "Not generated scope". Review 1 said that. It also said `.github/workflows`, `app/apple` and `docs/legal` are not listed and asked that they be stated as hand-written.
  - Resolves, before the manifest is committed: replace the line's last clause:
    `generated scope:    not applicable against coverage inventory v3 (sha256 4ee2f01de5acbdedbcbca17ad17059cf96e589a784cf97fcb38696aad8aab2a1) · changed units sdd/tools/{release_names.py,release_notes.py,sdd_release.py,kit_release.py} and their tests, .github/workflows/{sdd-release.yml,kit-release.yml}, app/apple/scripts/{check_build.sh,set_version.sh,release_notes.sh}, app/tests/installer/preflight.test.ts, app/tests/guide_operator.test.ts, docs/guide/{operator.md,kit-maintainers.md}, docs/legal · sdd/tools, docs/guide and app/tests are listed there as not generated scope; .github/workflows, app/apple and docs/legal are not listed and are hand-written (authored commits, no generation contract) (EV1-07)`
- **EV2-02** (non-blocking; agent severity low). Manifest "tool tests" line, clause "Earlier runs".
  - PRG-2439 records "kit tests 157 of 157 on 12154740d", not "the kit and release-tool tests".
  - The direct earlier evidence for the fixed release-name tests, PRG-2440, is not cited.
  - Resolves: `Earlier runs: 93 of 93 by the delivery reviewer at 58129c9a on Python 3.14 (PRG-2435); test_release_names 14 of 14 and test_release_notes 23 of 23 on 3.14 and 3.10 by PR #602's reviewer (PRG-2440); kit tests 157 of 157 at 12154740d (PRG-2439)`.
- **EV2-03** (non-blocking; agent severity low). Manifest "tasks" line of T-VER01-04 and "follow-up commits" line.
  - 8bbc1f786 holds no installer file. Its release_names.py part, `parse_at` with "Z", is used by `check` for sdd and kit, so it is offered code. The rest is shell part.
  - 9344e301f does not touch the help text. In VER-01 units it changes kit-maintainers §4 and the docstring's line 7. It also changes `sdd/tools/templates/AGENTS.md` and `app/tests/ui/independent_review_wording.test.ts`, which belong to other items.
  - Resolves:
    - tasks line: `T-VER01-04 (the installer part only) · commits 1683d62f6… (its preflight test), 8bbc1f786… (shell part, and release_names.py's shared parse_at, offered with T-VER01-01) · completion row PRG-2357 · binding row PRG-2359`.
    - follow-up commits: `… b3965b506 (EV1-05, EV1-06: kit maintainers' guide §4 and the help text of release_names.py check), 9344e301f and 12154740d (PR #602's review rounds: kit maintainers' guide §4 and release_names.py's docstring; 9344e301f also carries kit-agent-rules and the override message, outside this verdict), PRG-2440, PRG-2442`.
- **EV2-04** (non-blocking; agent severity low). Manifest "answers to that review" and "open findings" lines.
  - "EV1-04, EV1-07, EV1-08, EV1-09: lows" names no place for them.
  - The "open findings" line implies the open lows are in ver01-review-lows and kitfollow-review-lows. Neither holds EV1-04 or EV1-09, and no row names them (`grep -rn 'EV1-0[4789]'` over the records finds only an unrelated 2026-11-02 row).
  - EV1-07 and EV1-08 are answered by this manifest's own lines.
  - Resolves: `EV1-04 (AC-VER-01 for the shells in no deciding check) and EV1-09 (set_version.sh's failed substitution) go with the shell part to SDD-APPS-01's Gate 2 (ver01-shell-part, PRG-2436); EV1-07 is answered by the generated-scope line and EV1-08 by the agent-reviews line`. If ver01-shell-part is to carry them, the next analyst row names them there.

**AC-VER-01 and AC-VER-02 (SDD application and kit):** Findings: none.

**AC-79 (installer, kit and SDD names, UTC month, old tags):** Findings: none.

**REQ-VER-05 and the guides PR #602 changed (DEC-327)**

- **EV2-05** (non-blocking; agent severity low: wording against the governing text, in a file that is offered). sdd/tools/release_names.py docstring, lines 23–29.
  - It still says "the approved text names a release list that does not exist yet for two of them, open item ver01-published-source" and "(open item ver01-shell-release-build)".
  - At ec2f1fea5 both items are resolved (PRG-2411, by 31bee1e3), and spec v0.16 REQ-VER-04 defines "published" and a shell's release.
  - `--help` does not print these lines (the epilog stops at "published.txt"), so no guide or help text is wrong. set_version.sh line 10 has the same stale reference, but it is shell part.
  - Not REQ-VER-05's scope (the licence drafts and two guides).
  - Resolves: in a later pull request, the docstring cites REQ-VER-04 (spec v0.16) for "published" and drops the two open-item names. set_version.sh's comment goes with the shell part.
- kit-maintainers.md §4 as changed by PR #602 (b3965b506, 9344e301f, 12154740d), read against DEC-325, spec v0.16 REQ-VER-04, release_names.py `check --help`, and kit_release.py / kit-release.yml's published list: accurate (§2, EV1-05 and EV1-06). Findings: none beyond EV2-05.

## 6. What this review could not examine

- A real tag push of either release workflow, and the API's run list for a tag.
- Remote apps-v tags and any Xcode build. This clone has no apps-v tag.
- Whether the stored vitest report is byte-identical to the run's artifact. I did not download the artifact. I relied on the digest, the MANIFEST row and the API's artifact name and id.
- The runner Python version of the "records and tool tests" job. The log does not print it, and the job uses the image's python3.
- `check_build.sh --self-test`, Python 3.10 locally, vitest and e2e (outside the brief).
- The tag rulesets and the owner's bypass.

Checked:
- manifest digest (computed: 5e95824e…82d4, 5846 bytes) and manifest 1's digest;
- every manifest line against:
  - progress.md PRG-2354 to -2362, -2369, -2409, -2411, -2426, -2435, -2436, -2439 to -2447;
  - decisions.md DEC-279, -317, -320, -325 to -328, -334;
  - batch 1 Q14;
- git:
  - ancestry of the 12 task commits, the three merges and the four PR #602 commits;
  - parents and app tree of ec2f1fea5;
  - file lists of 1683d62f6, 8bbc1f786, 31cfb09d2, b3965b506, 9344e301f, 12154740d and PR #602's range;
- the GitHub API:
  - PR #584 and #602 merge state and heads, and cyberskill-demo's approval on e8e3c192a;
  - comments 7228650631, 7235174012 and 7243984136, read in full for 7243984136;
  - run 46178406897, its jobs, steps, artifact, and the two tool-test job logs;
- the stored report (SHA-256, totals, preflight and guide_operator results) and `archive_evidence.py verify`;
- sdd-gate.yml lines 306–412 and precheck.sh lines 74–78 at ec2f1fea5;
- a collection count of the gate's second tool-test half (279) against the logs;
- tasks §30 and SDD-APPS-01's phase close (tasks.md line 382), spec §22 and AC-VER-01, AC-VER-02 and AC-79 at ec2f1fea5, and their equality with 31bee1e3;
- code:
  - release_names.py in full;
  - name_refusal in sdd_release.py and kit_release.py;
  - the release workflows' check and test steps;
  - set_version.sh lines 24–30;
  - kit_release.py's test exclusion;
- the test names cited below, located in their files at ec2f1fea5;
- `release_names.py check --help`;
- kit-maintainers.md §4 at ec2f1fea5;
- coverage inventory v3;
- REQ-VER-05's grep;
- the four Python tool tests, run at the working tree;
- review 1 in full;
- gate2-record-and-review.md §1, §2 and §4.

evidence review — blocking findings: 0

(Findings of agent severity medium or higher: none. Lows: EV2-01 to EV2-05. EV2-01 to EV2-04 are manifest lines that can be corrected before the manifest is committed; doing so changes the digest.)

## Per-criterion assessments the owner can adopt

Governing: spec v0.16, plan v0.21, tasks v0.21 at ec2f1fea5 (equal to DEC-326's 31bee1e3). "Gate run" means run 46178406897 on ec2f1fea5: job "records and tool tests" (runner python3) and job "tool tests on Python 3.10", both success, their test steps run.

| Criterion | Deciding check | Tests (file and test) | Passed on ec2f1fea5 | Assessment |
|---|---|---|---|---|
| AC-VER-01, SDD application | plan §6 row VER-01 (T-VER01-01) | sdd/tools/test_release_names.py Names: test_the_first_build_of_each_module_is_1_and_old_tags_are_ignored, test_leading_zero_and_month_out_of_range_are_refused, test_the_month_is_the_build_month_in_utc, test_build_is_one_above_the_newest_published_release, test_candidates_and_the_release_keep_the_first_candidates_name, test_a_refused_tag_uses_up_no_build_number, test_the_list_is_per_module_and_ignores_the_name_itself, test_the_kit_builds_no_candidates; Cli.test_check_passes_a_good_name_and_message_and_names_every_problem; sdd/tools/test_sdd_release.py Signing.test_a_name_that_is_not_the_next_build_is_refused_before_anything_is_built, Workflow.test_the_name_is_checked_against_published_releases_before_anything_is_built, Workflow.test_the_tag_names_a_release_or_a_numbered_candidate | gate run, both Pythons (release-name tests through test_release_notes.py); this review (§3) | satisfied |
| AC-VER-01, kit | plan §6 row VER-01 (T-VER01-02) | sdd/tools/test_kit_release.py Release.test_a_kit_release_is_named_by_its_build_month_and_the_next_build, Release.test_the_kit_workflow_checks_name_and_tag_message_before_building_and_passes_them_on; test_release_names.py Names (above) | gate run, both Pythons; this review | satisfied |
| AC-VER-01, shells | — | — | — | not offered here: with SDD-APPS-01's Gate 2 (ver01-shell-part; EV1-03, EV1-04) |
| AC-VER-02, SDD application | plan §6 row VER-02 (T-VER01-03) | sdd/tools/test_release_notes.py ReleaseNotes.test_a_release_note_begins_with_the_operator_action_line_of_the_tag_message; test_sdd_release.py Signing.test_the_command_line_builds_and_verifies, Signing.test_a_tag_message_without_the_operator_action_line_is_refused_before_anything_is_built, Workflow.test_the_tag_message_is_read_from_the_annotated_tag_and_passed_to_the_notes; test_release_names.py OperatorLine.test_the_first_line_must_begin_with_operator_action | gate run, both Pythons; this review | satisfied |
| AC-VER-02, kit | plan §6 rows VER-02 and 79 (T-VER01-02, -03) | test_kit_release.py Release.test_the_kit_release_carries_notes_beginning_with_the_operator_action_line, Release.test_the_kit_workflow_checks_name_and_tag_message_before_building_and_passes_them_on; test_release_names.py OperatorLine (above) | gate run, both Pythons; this review | satisfied |
| AC-VER-02, shells | — | — | — | not offered here: with SDD-APPS-01's Gate 2 (ver01-shell-part) |
| AC-79, SDD and kit names (a later candidate and the release keep the first candidate's name; the kit's notes begin with the line) | plan §6 row 79 (T-VER01-01, -02) | test_release_names.py Names.test_candidates_and_the_release_keep_the_first_candidates_name, Names.test_build_is_one_above_the_newest_published_release, Names.test_the_kit_builds_no_candidates; test_kit_release.py Release.test_a_kit_release_is_named_by_its_build_month_and_the_next_build, Release.test_the_kit_release_carries_notes_beginning_with_the_operator_action_line | gate run, both Pythons; this review | satisfied |
| AC-79, the month in UTC from the build's clock | plan §6 row 79 | test_release_names.py Names.test_the_month_is_the_build_month_in_utc; test_kit_release.py Release.test_a_kit_release_is_named_by_its_build_month_and_the_next_build | gate run, both Pythons; this review | satisfied |
| AC-79, old tags still read and not renamed | plan §6 row 79 | test_release_names.py Names.test_the_first_build_of_each_module_is_1_and_old_tags_are_ignored | gate run, both Pythons; this review | satisfied |
| AC-79, installer accepts a target in this form, candidate included | plan §6 row 79 (T-VER01-04, installer part) | app/tests/installer/preflight.test.ts "a target named YEAR.MONTH.BUILD (T-VER01-04; spec §22 REQ-VER-04; plan §6 row 79)": "upgrade accepts --target 2027.1.1-candidate.2 and compares migrations as before", "refuses a target with a leading zero, and one that is not this release"; app/tests/guide_operator.test.ts "each command it gives is one the installer accepts (its own argument parser)" | stored report d7071106… of ec2f1fea5 (run 46178406897): passed (preflight 54/54, guide_operator 20/20) | satisfied |
| AC-79, shells (built version, BUILD.N, names) | plan §6 row 79 (T-VER01-04, shell part) | — | — | not offered here: with SDD-APPS-01's Gate 2 (ver01-shell-part; EV1-03, EV1-09) |
| REQ-VER-05 (T-VER01-05) | grep of the seven files, and a read (DEC-327 gives the read to this review) | the grep at ec2f1fea5 (empty); review 1's read of the seven files at 58129c9a (unchanged since, except kit-maintainers §4); this review's read of kit-maintainers §4 (§2) | — | satisfied (EV2-05 is outside REQ-VER-05's scope, non-blocking) |
