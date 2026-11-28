# Agent review — not a human review, not an approval

Independent review of the Gate 2 delivery of SDD-VER-01 (release names `YEAR.MONTH.BUILD`, T-VER01-01 to -05), in the place of the evidence reviewer's review record of `sdd/records/gate2-record-and-review.md` §2 (one-person mode, constitution C-32; C-11, C-37; DEC-327). The reviewer is a Claude agent session, read-only: it did not write this work, wrote no file in the repository, made no commit and ran no precheck, vitest or e2e. **It holds no verdict.** It accepts nothing and approves nothing (C-08, C-10, C-15). The criterion assessments below are proposals the approver may adopt as his own (C-32, C-35).

## 1. Subject

- Manifest: `sdd/records/gate2-ver01-delivery.md` (written at 77565882f, unchanged on impl/first-wave since).
- Delivered commit: `58129c9a5e931f03f97f106e46171734b6261d71` (impl/first-wave, merge of PR #597; app tree `44d598b656640d7b40a356c1fca52e961f610930`, checked with `git ls-tree 58129c9a5 app`).
- Delivery digest, computed in this clone with the one-line command of §1:

```
$ python3 -c "import hashlib,sys; b=open(sys.argv[1],'rb').read(); s=b.split(b'<!-- BEGIN DELIVERY MANIFEST -->\n',1)[1].split(b'<!-- END DELIVERY MANIFEST -->',1)[0]; print(hashlib.sha256(s).hexdigest(), len(s))" sdd/records/gate2-ver01-delivery.md
8cda72f0b07be441cf2b1ef60976b17beb8c3e41d3f6e9184cf6a69e99410605 4604
```

It equals PRG-2426 (8cda72f0…0605, 4604 bytes).

- Governing text: spec v0.16, plan v0.21, tasks v0.21 at 58129c9a. `git diff --stat 31bee1e35 58129c9a5 -- sdd/specs sdd/plan sdd/tasks sdd/constitution.md` lists only `sdd/plan/ops/revision-v0.24.md` (+19), so spec, plan and tasks equal the Gate 1 subject of DEC-326. DEC-326 is the newest `gate:1 verdict` row, so no newer revision has superseded it. The checkout I tested (e86a49d09, then 77565882f) equals 58129c9a for every file the tests touch: `git diff --stat 58129c9a5 HEAD -- sdd/tools app/apple .github docs/legal docs/guide/operator.md docs/guide/kit-maintainers.md app/tests/installer app/tests/guide_operator.test.ts` prints nothing.

### Manifest lines, one by one

| Line | Result | Evidence |
|---|---|---|
| package | correct | tasks.md §30 at 58129c9a, rows T-VER01-01 to -05 |
| approved revision | correct | DEC-317 names fdb14a18 (spec v0.15, plan v0.20, tasks v0.20); DEC-326 names 31bee1e3 (v0.16/v0.21/v0.21); both commits exist. The first task commit, 4dd0877be, is dated 2026-11-28 03:31 +07, after DEC-317 (02:43 +07) |
| delivered commit | correct | `git log -1 --format=%P 58129c9a5` gives c06111f1f and 076c3ed5d. PR #597 per the API: merged, merge_commit_sha 58129c9a…, head 076c3ed5d. Tree as stated |
| tasks (5 lines) | correct, with deviations the rows state | `git merge-base --is-ancestor <c> 58129c9a5` holds for all 12 task commits. The files are in §2 below. Each binding matches PRG-2359 (4dd0877be, da672b067 and 0820ba898 for -01; 977340368 and 170fe4b54 for -03; 5b6f094c2 and 257036afc for -02; 1683d62f6 and 8bbc1f786 for -04; cf2450c18 and 39318f946 for -05) and PRG-2361 (943826aae for -01). Completion rows PRG-2354 to -2358 say what the manifest says |
| follow-up commits | correct | API, PR #584: merged, merge_commit_sha 916ad1be…, head e8e3c192…. Review by cyberskill-demo: APPROVED on commit_id e8e3c192… (2026-11-28T10:44:32Z), as PRG-2369 says. `git diff 916ad1be1^1 916ad1be1 --stat` changes both workflows. PR #597 is text only: its diff against c06111f1f touches spec, plan, tasks, ADRs, records and the generated blocks of AGENTS.md, README.md and app/README.md |
| CI reports | correct | `shasum -a 256 …/58129c9a…/vitest.json` gives 11f1cdc90a3f903337118e1f8d9c1f145343656a834533d642f1639c06372b2b. The report reads numTotalTests 2325, numPassedTests 2297, numFailedTests 0, numPendingTests 28, success True. `sdd/records/evidence/ci/MANIFEST.md` row 75 has the same commit, run 46155988166 and digest. `python3 sdd/tools/archive_evidence.py verify` prints "96 stored report(s) verified; 0 problem(s)". API, run 46155988166: name "sdd gate", head_sha 58129c9a…, event push, conclusion success. The jobs "records and tool tests", "tool tests on Python 3.10" and "app and quality checks" all succeeded, and their test steps ran rather than being skipped |
| tool tests | misleading (EV1-02) | 90/90 at cf2450c1 is what PRG-2359 records. But cf2450c1 comes before 8bbc1f786, 0820ba898 and 943826aae, which change release_names.py, test_release_names.py, the shell scripts, the workflows and the tests. The gate run on 58129c9a does not run test_release_names.py (sdd-gate.yml lines 351–352 and 409–410 list only test_kit_release, test_release_notes and test_sdd_release; precheck.sh lines 75–78 likewise) |
| staging reports | correct | no file under app/supabase, app/src or any route among the task commits or in `git diff 916ad1be1^1 916ad1be1` |
| migrations | correct | none (same diff) |
| generated scope | correct in substance, incomplete in form (EV1-07) | No coverage-inventory version is named. The latest inventory, `sdd/records/coverage-inventory-v3.md` (sha256 4ee2f01de5acbdedbcbca17ad17059cf96e589a784cf97fcb38696aad8aab2a1), lists as demonstrated generated scope only the slice proof under sdd/records/evidence/source and the transitional draft slice. `sdd/tools` and `docs/guide` are listed "not generated scope". `.github/workflows`, `app/apple` and `docs/legal` are not listed at all (v3 is from candidate.3, before app/apple existed). No changed unit is generated scope |
| agent review | correct, incomplete (EV1-08) | Comment 7228650631 (API: user zintaen, 2026-11-27T21:40:11Z, headed "Agent review — not a human review, not an approval") covers head aad1d173a, not the merged head. Comment 7235174012 covers the merged head e8e3c192a (records-only confirmation: high, medium, low and nit none). Round 1: high 0, medium 5, as stated |
| decided exceptions | correct | DEC-320 (M-1, M-2, M-4 kept open). PRG-2411 resolves ver01-published-source and ver01-shell-release-build by 31bee1e3, and ver01-refused-release-tag by DEC-325. PRG-2409 resolves spec-debt-DEC-320 and -DEC-325 |
| shell part | true, but leaves the verdict's scope open (EV1-01) | PRG-2357: "shell part checked by self-test only, no Xcode archive; decided with SDD-APPS-01's evidence when built" |
| not verified | correct, incomplete | add: the shells' Xcode build with set_version.sh, check_build.sh --release on a built candidate, and TestFlight's "What to Test" text (named only on the shell-part line); test_release_names.py has no CI run at any commit (EV1-02) |
| open findings | correct for PR #584's review | PRG-2361: L-2, L-3, L-5, L-6, N-1, N-4, N-6 (§5). This review adds findings (§7) |
| outside this verdict | correct | PRG-2425; the package changes no screen |
| GOD overrides | correct | as C-32 one-person mode reads |

## 2. Task commits against their planned files (tasks §30)

| Task | Planned files | Changed by its commits | Result |
|---|---|---|---|
| T-VER01-01 | release_names.py, test_release_names.py, sdd_release.py, test_sdd_release.py, sdd-release.yml | 4dd0877be (the four tools), da672b067 (sdd-release.yml), 0820ba898 (both workflows), 943826aae (test_sdd_release, test_kit_release) | matches; 0820ba898 and 943826aae also touch the kit's files (review fixes L-9, N-5) |
| T-VER01-02 | kit_release.py, test_kit_release.py, kit-version, release_notes.py, test_release_notes.py, kit-release.yml | 5b6f094c2 (kit_release and its test), 257036afc (kit-release.yml) | kit-version unchanged (0.2.0) and the notes builder in 977340368; both deviations stated in PRG-2356 |
| T-VER01-03 | release_notes.py, test_release_notes.py, sdd_release.py, test_sdd_release.py, both workflows | 977340368 (tools), 170fe4b54 (sdd-release.yml) | the kit workflow part is in 257036afc, stated in PRG-2355 |
| T-VER01-04 | preflight.test.ts, check_build.sh, set_version.sh, release_notes.sh, app/apple | 1683d62f6, 8bbc1f786 | 8bbc1f786 also changes release_names.py and its test (stated in PRG-2357) |
| T-VER01-05 | the five docs/legal files, operator.md, kit-maintainers.md, guide_operator.test.ts | cf2450c18, 39318f946 | matches |

Later merges changed none of these files: `git diff --stat 916ad1be1 58129c9a5` over them shows only later packages' edits to operator.md, guide_operator.test.ts and docs/legal/third-party-notices-draft.md, none in the VER-01 passages.

## 3. Tests run by this review (Python 3.14.7, checkout equal to 58129c9a for these files)

```
$ python3 -m unittest sdd/tools/test_release_names.py
Ran 13 tests in 0.227s
OK
$ python3 -m unittest sdd/tools/test_release_notes.py
Ran 9 tests in 11.734s
OK
$ python3 -m unittest sdd/tools/test_sdd_release.py
Ran 42 tests in 506.245s
OK
$ python3 -m unittest sdd/tools/test_kit_release.py
Ran 29 tests in 44.240s
OK
```

Total 93/93 on Python 3.14.7 at the delivered tree. The manifest's 90 is the count at cf2450c1; the three added tests came with the review fixes. No test failed, so none was re-run.

Note: test_sdd_release.py ran long (another session's precheck was running the same suite on the same machine). The harness moved it to the background, so test_kit_release.py ran while it was still running. The two runs overlapped and were not strictly one at a time. No failure was seen. Not run, because the brief lists only the four tests above: `app/apple/scripts/check_build.sh --self-test`, Python 3.10, vitest (the stored report is used instead).

A probe of `name_problems` for the shells (a function call, no test suite; script at scratchpad/probe_apps.py):

```
$ python3 -I scratchpad/probe_apps.py sdd/tools
# published apps-v tags: apps-v2027.1.4, apps-v2027.1.5-candidate.1 (tagged 31 Jan, refused at its build on 1 Feb 01:00 UTC)
candidate.1 at build: ["2027.1.5-candidate.1: YEAR.MONTH must be the build's month in UTC, 2027.2, for the first candidate of a build"]
retry named for Feb : ["2027.2.5-candidate.2: build 5's first published candidate is named 2027.1.5; its candidates and release keep that name"]
retry named for Jan : []
shell release, wrong month, no tool runs on it; holder check: ["2027.3.5: build 5's first published candidate is named 2027.1.5; its candidates and release keep that name"]
```

The holder's check catches a wrong shell release name, but nothing else runs on that tag.

## 4. Criteria (governing: spec v0.16, plan v0.21, tasks v0.21)

### AC-VER-01

Text: "Every release of the SDD application, the kit and the shells carries a name of the form `YEAR.MONTH.BUILD`; the release tools refuse a leading zero, a month outside 1 to 12, a YEAR.MONTH other than the month the release's first candidate was built (proposal 12), and a build number that is not exactly one above that module's previous release." REQ-VER-04 (v0.16) defines published: for sdd and kit, a successful run of the release workflow; for the shells, every apps-v tag. It also defines a shell's release (a tag on the promoted candidate's commit, which builds nothing) and the refused release tag (DEC-325).

Deciding check: T-VER01-01, "AC-VER-01 (SDD part): plan §6 row VER-01". T-VER01-02, "AC-VER-01 and AC-VER-02 (kit part)". No task names AC-VER-01 for the shells; T-VER01-04 names AC-79 and AC-VER-02 for them (EV1-04).

Tests:
- sdd/tools/test_release_names.py, class Names:
  - test_the_first_build_of_each_module_is_1_and_old_tags_are_ignored
  - test_leading_zero_and_month_out_of_range_are_refused
  - test_the_month_is_the_build_month_in_utc
  - test_build_is_one_above_the_newest_published_release
  - test_candidates_and_the_release_keep_the_first_candidates_name
  - test_a_refused_tag_uses_up_no_build_number
  - test_the_list_is_per_module_and_ignores_the_name_itself
  - test_the_kit_builds_no_candidates
- sdd/tools/test_release_names.py, class Cli: test_check_passes_a_good_name_and_message_and_names_every_problem.
- sdd/tools/test_sdd_release.py:
  - test_a_name_that_is_not_the_next_build_is_refused_before_anything_is_built (sdd_release.main refuses before `clean_checkout` is called; the test makes that call raise)
  - Workflow.test_the_name_is_checked_against_published_releases_before_anything_is_built (the step's text: `actions: read`, `runs?event=push&status=success`, the check before setup-node and npm ci, no token in that step)
  - Workflow.test_the_tag_names_a_release_or_a_numbered_candidate
- sdd/tools/test_kit_release.py:
  - test_a_kit_release_is_named_by_its_build_month_and_the_next_build (a kit-version from January refused in February, BUILD, leading zero, candidate, old form)
  - test_the_kit_workflow_checks_name_and_tag_message_before_building_and_passes_them_on

Do they really check it? Yes for the SDD application and the kit. The tests call the same `name_problems` that `release_names.py check`, sdd_release.py and kit_release.py call (release_names.py lines 58–91; sdd_release.name_refusal; kit_release.name_refusal), with seeded tags and a fake UTC clock. "Published" is shown only at the workflow's text level (the API URL with `status=success`); no test reads a real run list.

Passed on the delivered commit: test_kit_release and test_sdd_release ran in the gate run 46155988166 on 58129c9a, on Python 3.x and 3.10. test_release_names has no CI run. PRG-2359 reports 13/13 at 0820ba89, whose bytes are identical (`git diff --stat 0820ba898 58129c9a5 -- app/apple sdd/tools/release_names.py sdd/tools/test_release_names.py` is empty). This review's run: 13 OK.

Assessment:
- SDD application and kit: **satisfied**.
- Shells: decided under AC-79 and EV1-01. The probe shows one reachable case where the shell tools refuse the name AC-VER-01 asks for and accept another (EV1-03).

Not covered by any test (unverified in practice, not unsatisfied): the run-list query on a real tag push (that `head_branch` is the tag name); `--paginate`; a first release in the new form; DEC-325's bypass deletion.

### AC-VER-02

Text: "The notes of every release begin with one line saying whether the operator must act before or after upgrading, and why."

Deciding check: plan §6 row VER-02 (T-VER01-02, -03, -04).

Tests:
- sdd/tools/test_release_notes.py: test_a_release_note_begins_with_the_operator_action_line_of_the_tag_message.
- sdd/tools/test_sdd_release.py:
  - Signing.test_the_command_line_builds_and_verifies (`release-notes.md` in the built archive starts with the line)
  - test_a_tag_message_without_the_operator_action_line_is_refused_before_anything_is_built
  - Workflow.test_the_tag_message_is_read_from_the_annotated_tag_and_passed_to_the_notes (runs the step's own shell with a fake `gh`; refuses a lightweight tag and a tag object naming another commit)
- sdd/tools/test_kit_release.py:
  - test_the_kit_release_carries_notes_beginning_with_the_operator_action_line (the line is in the archive's `release-notes.md`, and the archive is still reproducible)
  - test_the_kit_workflow_checks_name_and_tag_message_before_building_and_passes_them_on
- sdd/tools/test_release_names.py: OperatorLine.test_the_first_line_must_begin_with_operator_action.
- Shells: `check_build.sh --self-test` lines 155–168 (release_notes.sh writes release-notes.md and what-to-test.txt, the line first; a message whose first line is not the line is refused).

Do they really check it? They check what row VER-02 makes the mechanism: the first line of the annotated tag's message must begin "Operator action:" and say more (release_names.py lines 94–101), and it becomes the notes' first line. Whether the line says before, after or not at all, and why, is the tag holder's text and no tool can check it.

Passed on the delivered commit: the sdd and kit tests in the gate run and in this review's runs. The shells' self-test is reported only at 0820ba89 (PRG-2359), with identical bytes. No CI job runs it (it needs macOS: plutil, PlistBuddy, codesign), and no output is stored.

Assessment:
- SDD application and kit: **satisfied**.
- Shells: see AC-79 and EV1-01. TestFlight's text is unverified in practice (T-APPS01-07, manual).

### AC-79

Text: "The release tools of the SDD application, the kit and the shells accept a name `YEAR.MONTH.BUILD` and its candidates, and a later candidate and the release of a build only with the name of its first candidate; the kit's release carries notes beginning with REQ-VER-02's line; the installer accepts a target named in this form, candidate included; the month is read in UTC from the build's clock; tags made before this revision still read and are not renamed."

Deciding check: plan §6 row 79 (T-VER01-01, -02, -04). The row adds: "the shells' built version equals the tag's `YEAR.MONTH.BUILD`, with no candidate suffix, and their build field is `BUILD.N`".

Tests:
- The test_release_names tests above, plus:
  - Shells.test_the_version_drops_the_candidate_suffix_and_the_build_field_is_build_dot_n
  - Shells.test_a_retried_candidate_on_the_same_commit_is_the_one_taken
  - Cli.test_shell_version_prints_the_settings_after_the_name_check
- test_kit_release (the two kit tests above).
- app/tests/installer/preflight.test.ts, describe "a target named YEAR.MONTH.BUILD (T-VER01-04; spec §22 REQ-VER-04; plan §6 row 79)":
  - "upgrade accepts --target 2027.1.1-candidate.2 and compares migrations as before": passed in the stored report; the file had 54 passed
  - "refuses a target with a leading zero, and one that is not this release": passed
- app/tests/guide_operator.test.ts: "each command it gives is one the installer accepts (its own argument parser)" (YEAR.MONTH.BUILD filled as 2027.1.1): passed; the file had 20 passed.
- `check_build.sh --self-test` lines 136–162: check_version against a synthetic Info.plist, set_version.sh's printed settings and refusals, shell-tag.

Do they really check it? The installer test runs the real preflight against a built release named 2027.1.1 candidate 2, with migrations applied before and after, so yes. The name clauses for sdd and kit: yes. The UTC clause: yes (test_the_month_is_the_build_month_in_utc, the Saigon case). Old tags: yes (OLD list).

For the shells:
- name_problems("apps", …) is tested.
- The "built version" clause of row 79 is tested only against a synthetic plist. No shell was built with set_version.sh's settings and checked with `check_build.sh --release`.
- The release of a shell build (the tag apps-vY.M.B) is checked by no tool, because it builds nothing (v0.16). Only the holder's `release_names.py check --module apps` would catch a wrong name.

Passed on the delivered commit: the installer and guide tests in the stored report of 58129c9a. Python as above.

Assessment:
- SDD application, kit, installer, UTC and old tags: **satisfied**.
- Shells (the name acceptance, built version and build field of row 79): **not satisfied by evidence for the delivered version as a built shell**. The tool-level logic is shown by the self-test, last reported at 0820ba89 with identical bytes. The approved text lets this part be decided with SDD-APPS-01's evidence (tasks §30 phase close), and PRG-2357 invokes that (EV1-01).

### REQ-VER-05 (T-VER01-05's deciding check; DEC-327 gives the read to this review)

Text: the version wording of the licence drafts, the operator guide and the kit maintainers' guide follows REQ-VER-01 to -03; no licence term is decided.

Grep at the delivered commit:

```
git grep -n -i -E 'semantic version|minor version|two-version|semver|major\.minor|minor bump|X\.Y\.Z|two minor|latest two' 58129c9a5 -- <the seven files>
```

It prints nothing. Read: §6 below.

Assessment: **satisfied**. The two inaccuracies found (EV1-05, EV1-06) concern REQ-VER-04's refused-tag procedure and a tool's help text, not REQ-VER-01 to -03.

### Not covered by any test, and what that leaves

| Gap | Effect |
|---|---|
| The release workflows' steps on a real tag push (the run-list query, `head_branch`, pagination, the API reads of the tag object) | unverified in practice. The steps' shell is run in tests with a fake `gh`; AC-VER-01 and -02 are not left unsatisfied |
| A first release in the new form (DEC-307) | unverified in practice |
| DEC-325's bypass deletion | procedure, unverified |
| An Xcode build or archive with set_version.sh, `check_build.sh --release` on it, and TestFlight's "What to Test" | leaves the shell clause of row 79 and the shell part of AC-VER-02 without evidence from a built shell (EV1-01) |
| test_release_names.py in CI | no CI run at any commit; evidence is PRG-2359 at 0820ba89 and this review's run (EV1-02) |

## 5. T-VER01-04's shell part (question 3)

Tasks §30 phase close: "T-VER01-04's shell part may be decided with SDD-APPS-01's evidence if the shells are built later, stated in its row." PRG-2357 states it: "shell part checked by self-test only, no Xcode archive; decided with SDD-APPS-01's evidence when built".

The sentence offers a deferral. It does not let the shell part be accepted now on reduced evidence. Since the row invokes the deferral, accepting SDD-VER-01 now with the shell part counted as decided is not consistent with that sentence.

The manifest's package and tasks lines offer T-VER01-04 whole, and its shell-part line repeats the deferral without saying whether this verdict decides the shell part. The approver would have to guess. The verdict should say that the shell part is not decided here (EV1-01). The manifest's facts are already right, so no new manifest is needed: the verdict row (and the owner's criterion table) states the split.

One more point: the shells already have Release builds (PRG-2289, T-APPS01-03). "Built later" therefore means a build that takes its version from an apps-v candidate tag, which has not happened.

## 6. Guides and words (question 4; `git diff 916ad1be1^1 916ad1be1 -- docs`, the same seven files as `git diff b55bedbb7 916ad1be1 -- docs`)

- docs/guide/operator.md §1, §4, §5, §6, §7, §8 (archive names `sdd-YEAR.MONTH.BUILD.tar.gz`, `--target YEAR.MONTH.BUILD`, candidate `YEAR.MONTH.BUILD-candidate.N`): accurate.
  - sdd_release.py writes `sdd-{version}.tar.gz`.
  - The installer accepts the form (preflight test).
  - The preflight line reads "sdd 2027.1.1-candidate.2 release candidate verified".
  - guide_operator.test.ts parses every command with the placeholder filled.
- operator.md §6 ("their first line says whether you must act …") and §12 (naming, the UTC month of the first candidate, BUILD never restarting, support window, no back-port): accurate against REQ-VER-01 to -03 and against the archive's `release-notes.md`, which begins with the line.
- docs/legal/README.md, licence-facts-brief.md, release-decisions-for-stephen.md, sdd-licence-terms-draft.md (Supported Versions, 4.4): accurate against REQ-VER-01 and -03. 4.7's bracket changed from "[Major versions are licensed separately.]" to "[Releases published after the term are licensed separately.]". It stays bracketed, so no term is decided (U-11), but it is a new proposal, not a re-wording; noted for the lawyer, no finding.
- docs/legal/sdd-kit-licence-terms-draft.md K.5.3 ("the month the release was built"): accurate for the kit, whose release build is its first candidate. The open point is accurate.
- docs/guide/kit-maintainers.md §4, the naming, kit-version, the refusal of another month, the notes from the previous kit tag beginning with the line, and "the same commit, notes range and tag message give the same bytes": accurate. Kit_release.py checks `--version` against kit-version for build and push, runs the name check before the signer read, and builds `release-notes.md` from `release_notes.build(...)` with the line first. The workflow takes the newest kit-vX.Y.Z tag merged into `$GITHUB_SHA^`.
- kit-maintainers.md §4: "(FILE as that tool's help prints it …)" is **inaccurate** (EV1-06).
- kit-maintainers.md §4, last paragraph: **stale against the governing text** (EV1-05).

## 7. Earlier review lows (question 5; PRG-2361, comment 7228650631)

| Item | What | Medium for Gate 2? |
|---|---|---|
| L-2 | an SDD release with no published candidate is named by its build month | No. REQ-VER-01 treats a release build without candidates as its first candidate (stated for the kit; the same reading holds for an SDD release built without one), and the first release in the new form is a candidate (DEC-307) |
| L-3 | kit notes may start at a refused tag | No. It touches the notes' range, not the first line or the name; DEC-325 now deletes refused tags |
| L-5 | `check_build.sh --release` runs no name check | No on its own; see EV1-09. The name check is in set_version.sh. The documented flow refuses a wrong name by a version mismatch at `--release`, but only if that check is run |
| L-6 | refusals are prose, not codes | No; no criterion asks codes of the release tools |
| N-1 | the workflow's check step and the build each read their own clock | No. At a month boundary the build step refuses, the run fails, nothing is published, and DEC-325 applies |
| N-4 | a kit test fixture can flake at a UTC month boundary | No; it is a test fault, not a product fault |
| N-6 | check_version slices the shell-version output line | No |

None of the listed lows is a criterion not met.

## 8. Findings

**Subject and manifest**

- **EV1-02** (non-blocking; agent severity medium: the line and the CI run disagree on what was tested). Manifest "tool tests" line; sdd-gate.yml lines 351–352 and 409–410; precheck.sh lines 75–78.
  - The line cites 90/90 at cf2450c1. That run comes before 8bbc1f786 (release_names.py +52, test_release_names.py +26, the three shell scripts), 0820ba898 and 943826aae.
  - The line's "the sdd gate check ran on the delivered commit" does not cover test_release_names.py: no CI job or precheck runs it, only the release workflows on a tag push.
  - Evidence for the delivered bytes exists: PRG-2359 "at 0820ba89 release_names 13/13" (identical bytes) and this review's runs (§3).
  - Resolves: the verdict cites §3 of this review and PRG-2359's 0820ba89 line, not cf2450c1. An open item adds test_release_names.py to the gate's two tool-test lists (a `.github/` change, so it needs a code-owner approval).
- **EV1-07** (non-blocking; agent severity low). Manifest "generated scope" line; gate2-record-and-review.md §1 (format) and §4 (verdict row "against coverage inventory <version>").
  - No coverage-inventory version is named.
  - `.github/workflows`, `app/apple` and `docs/legal` are not units of coverage-inventory-v3.
  - Resolves: the verdict names coverage inventory v3, sha256 4ee2f01de5acbdedbcbca17ad17059cf96e589a784cf97fcb38696aad8aab2a1, and states that the three unlisted units are hand-written (authored commits, no generation contract).
- **EV1-08** (non-blocking; agent severity low). Manifest "agent review" line.
  - Comment 7228650631 covers head aad1d173a. The merged head e8e3c192a is covered by comment 7235174012, which the manifest does not cite.
  - 7228650631 was posted 2026-11-27T21:40:11Z (04:40 +07), 18 minutes before DEC-319's row time (04:58 +07). DEC-319 dates the answer only "2026-11-28", so the order cannot be checked from the records.
  - Resolves: the verdict cites both comments.

**AC-79 and AC-VER-02 (shells) — T-VER01-04**

- **EV1-01** (blocking; agent severity medium: two texts disagree). Manifest "package", "tasks" (T-VER01-04) and "shell part" lines against PRG-2357 and the tasks §30 phase close.
  - PRG-2357 invokes the deferral of the shell part to SDD-APPS-01's evidence, but the manifest offers T-VER01-04 whole.
  - The shell clause of plan row 79 ("the shells' built version equals …, build field BUILD.N") and the shell part of AC-VER-02 have no evidence from a built shell. Their tool-level check, `check_build.sh --self-test`, runs in no CI job and has no stored output.
  - As written, these criterion parts are unassessed, which §4 lists as a reason to refuse the verdict.
  - Resolves, either way stated in the verdict row:
    - (a, recommended) T-VER01-04's shell part (the shell clauses of AC-79 / row 79 and AC-VER-02, and AC-VER-01 for the shells) is not decided by this verdict and is decided with SDD-APPS-01's Gate 2 on a built, tagged candidate; an open item names it.
    - (b) The approver assesses them on the self-test, records that PRG-2357's deferral is withdrawn, and stores a self-test run at the delivered tree.
- **EV1-03** (non-blocking if EV1-01 (a) is taken, blocking if the shell part is accepted now; agent severity medium: REQ-VER-01 and AC-VER-01 disagree with REQ-VER-04's "every apps-v tag" in this case). release_names.py lines 81–90 with `PREFIX`/`CANDIDATES` for apps; set_version.sh line 29 (`git tag -l 'apps-v*'` is the published list).
  - For the shells every apps-v tag counts as published, so a candidate tag that set_version.sh refused for its month still fixes the build's name.
  - At a month boundary (tagged 31 January, built 1 February) the retried candidate is refused under the name of the month it is built in and accepted under the refused tag's month (probe, §3).
  - This contradicts REQ-VER-01 ("the month in which the release's first candidate was built … by the clock of the build that makes that candidate"), because the refused candidate was never built.
  - Resolves: either the analyst states the case in the next restating revision (refused shell candidate tags are deleted as DEC-325 does for release tags, or are not counted), or the code counts for the build's name only candidates that were built. Carry it with EV1-01's shell part to SDD-APPS-01's Gate 2.
- **EV1-04** (non-blocking; agent severity low). tasks §30 deciding-check column.
  - AC-VER-01 names the shells, but no task's deciding check names AC-VER-01 for the shells (-01: SDD part; -02: kit part; -04: AC-79 and AC-VER-02).
  - Resolves: the verdict's criterion table assesses AC-VER-01 for the shells together with EV1-01's shell part; the next revision adds it to T-VER01-04's deciding check.
- **EV1-09** (non-blocking; agent severity low). set_version.sh lines 13 and 30; check_build.sh lines 80–84 and 92.
  - Used as documented, `xcodebuild … $(app/apple/scripts/set_version.sh)` goes on with the project's defaults (0.1.0, build 1) when set_version.sh refuses a name, because the failed command substitution stops nothing.
  - Only a later `check_build.sh --release` refuses that build, by the version mismatch. `--release` itself runs no name check (L-5), so a build given a wrong-month tag's settings by hand passes it.
  - Resolves: check_version passes `--published` (the apps-v tags in git) to `shell-version`, which also closes L-5; the APPS-01 release procedure makes `--release` mandatory.

**AC-VER-01 and AC-VER-02 (SDD application and kit):** Findings: none.

**AC-79 (installer, kit, UTC, old tags):** Findings: none.

**REQ-VER-05 and the guides (DEC-327)**

- **EV1-05** (non-blocking; agent severity medium: the guide disagrees with DEC-325 and spec v0.16 REQ-VER-04). docs/guide/kit-maintainers.md §4, last paragraph (unchanged since 916ad1be1).
  - It says how to tag again after a failed tag "is an open item (`ver01-refused-release-tag`): ask Stephen before tagging again", and that a release that fails after its tag is pushed "keeps its tag as the record of the run".
  - At the delivered commit that item is resolved (PRG-2411 by DEC-325). A refused tag under which nothing was published is deleted by the repository owner with his ruleset bypass and pushed again with a correct name and message, the deletion recorded.
  - Not REQ-VER-05's scope (REQ-VER-01 to -03), so it does not make T-VER01-05 unsatisfied.
  - Resolves: the paragraph states DEC-325's procedure, in a later pull request before the first kit release in the new form.
- **EV1-06** (non-blocking; agent severity low). docs/guide/kit-maintainers.md §4: "(FILE as that tool's help prints it; …)".
  - `python3 sdd/tools/release_names.py check --help` prints only the options. The `gh api … runs?event=push&status=success` command that makes FILE is in the module docstring (release_names.py lines 11–15), which `--help` does not print (`ArgumentParser(description="Check a release name …")`).
  - Resolves: the guide says "as the docstring at the top of release_names.py shows", or the parser takes `description=__doc__` with `RawDescriptionHelpFormatter`.

## 9. What this review could not examine

- A real tag push of either release workflow, or the GitHub API's run list for a tag (`head_branch`).
- An Xcode build or archive and TestFlight.
- `check_build.sh --self-test` and Python 3.10, which this review did not run (outside the brief).
- The vitest suite. I read the stored report and did not re-run it.
- The tag rulesets and the owner's bypass.
- Whether Stephen's DEC-319 answer came before the 04:40 +07 post.
- Whether the stored report's tests are exactly those of the delivered commit, beyond the archive's commit binding and the run's head_sha.

Checked: manifest digest (computed); every manifest line against progress.md PRG-2354 to -2362, -2369, -2409, -2411, -2421 to -2427, decisions.md DEC-305, -307, -313, -317, -319, -320, -325 to -327, git ancestry and file lists of the 12 task commits and the two merges, the GitHub API (PR #584 and #597 merge state and heads, cyberskill-demo's approval on e8e3c192a, comments 7228650631 and 7235174012, run 46155988166 and its jobs' steps), the stored vitest report (SHA-256, totals, the preflight and guide_operator results) and `archive_evidence.py verify`; tasks §30, plan §20 and §6 rows VER-01, VER-02 and 79, spec §22 and AC-VER-01, AC-VER-02 and AC-79 at 58129c9a, and their equality with 31bee1e3; the code of release_names.py, sdd_release.py, kit_release.py, release_notes.py, both release workflows, check_build.sh, set_version.sh and release_notes.sh, and the tests named in §4; the four Python tool tests run at the delivered tree; a probe of name_problems for the shells; the docs diff of PR #584, read against the tools; coverage inventory v3; sdd-gate.yml and precheck.sh test lists; constitution C-11, C-12, C-32, C-34 to C-37 and C-40; gate2-record-and-review.md §1, §2 and §4.

evidence review — blocking findings: 1

## Per-criterion assessments the owner can adopt

| Criterion | Deciding check | Tests (file and test) | Passed on 58129c9a | Assessment |
|---|---|---|---|---|
| AC-VER-01, SDD application | plan row VER-01 (T-VER01-01) | test_release_names.py Names (8 tests), Cli.test_check_passes…; test_sdd_release.py test_a_name_that_is_not_the_next_build_is_refused_before_anything_is_built, Workflow.test_the_name_is_checked_against_published_releases_before_anything_is_built, Workflow.test_the_tag_names_a_release_or_a_numbered_candidate | gate run 46155988166 (test_sdd_release); test_release_names: PRG-2359 at 0820ba89 (same bytes) and this review | satisfied |
| AC-VER-01, kit | plan row VER-01 (T-VER01-02) | test_kit_release.py test_a_kit_release_is_named_by_its_build_month_and_the_next_build, test_the_kit_workflow_checks_name_and_tag_message_before_building_and_passes_them_on; test_release_names.py Names | gate run; this review | satisfied |
| AC-VER-01, shells | none named (EV1-04); row 79 | test_release_names.py (apps cases, Cli.test_shell_version…); check_build.sh --self-test | Python yes; self-test only at 0820ba89 | not decided here: with SDD-APPS-01 (EV1-01, EV1-03) |
| AC-VER-02, SDD application | plan row VER-02 (T-VER01-03) | test_release_notes.py test_a_release_note_begins_with_the_operator_action_line_of_the_tag_message; test_sdd_release.py Signing.test_the_command_line_builds_and_verifies, test_a_tag_message_without_the_operator_action_line_is_refused_before_anything_is_built, Workflow.test_the_tag_message_is_read_from_the_annotated_tag_and_passed_to_the_notes; test_release_names.py OperatorLine | gate run; this review | satisfied |
| AC-VER-02, kit | plan row VER-02 (T-VER01-02, -03) | test_kit_release.py test_the_kit_release_carries_notes_beginning_with_the_operator_action_line, test_the_kit_workflow_checks_… | gate run; this review | satisfied |
| AC-VER-02, shells | plan row VER-02 (T-VER01-04) | check_build.sh --self-test (release_notes.sh) | only at 0820ba89; never in CI | not decided here: with SDD-APPS-01 (EV1-01) |
| AC-79, SDD application and kit names, UTC month, old tags | plan row 79 (T-VER01-01, -02) | test_release_names.py Names; test_kit_release.py (two tests above) | gate run; this review | satisfied |
| AC-79, installer | plan row 79 (T-VER01-04) | app/tests/installer/preflight.test.ts "upgrade accepts --target 2027.1.1-candidate.2 and compares migrations as before", "refuses a target with a leading zero, and one that is not this release"; app/tests/guide_operator.test.ts "each command it gives is one the installer accepts" | stored report 11f1cdc9…: passed | satisfied |
| AC-79, shells (built version, BUILD.N, names) | plan row 79 (T-VER01-04) | check_build.sh --self-test; test_release_names.py Shells, Cli.test_shell_version… | Python yes; self-test only at 0820ba89; no built shell | not decided here: with SDD-APPS-01 (EV1-01, EV1-03, EV1-09) |
| REQ-VER-05 (T-VER01-05) | grep and read | the grep at 58129c9a (empty); this review's read (§6) | — | satisfied; guide findings EV1-05, EV1-06 non-blocking |
