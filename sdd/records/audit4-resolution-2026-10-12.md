---
id: REC-AUDIT-004-RES
kind: resolution-annex
title: REC-AUDIT-004 resolution - what each finding's fix, decision or disposition is, with commits and tests
date: 2026-10-12
status: living annex of the session that starts at PRG-748; dated sections are appended, never rewritten. The audit files stay unchanged; the review session adds dated notes in REC-AUDIT-004 section 9
derives_from: sdd/records/audit-2026-10-11-sdd.md (REC-AUDIT-004); DEC-116 to DEC-123; PRG-748 onward
---

# REC-AUDIT-004 resolution

Every fix is one commit with a regression test written first and seen failing on the code before it (G4). The failing and passing lines for each sit in the implementer reports summarized here; the binding rows in progress.md name the merged commit and the suite counts. Branches were built in parallel from 7396e998 and merged into records/sdd-audit-2026-10-11.

## 1. Batch D and tooling (fix/audit4-gate, head b105e94f; merged 5f75cf1b)

| Finding | Commit | Test (failing first) |
|---|---|---|
| F-002, F-064 | 5048da97 | sdd/tools/test_governed_paths.py, 11 tests; main case test_a_pull_request_adding_ai_backend_fails (before: failures=11) |
| F-077 control | 6200b5be | test_status: test_staging_row_with_a_digest_kept_off_the_records_fails (before: 0 != 1) |
| F-075 | 55c9f606, b105e94f | test_binding_without_checks_fails, test_an_empty_completion_field_fails (before: failures=2) |
| F-066 | 2737cb7a | test_an_enforcement_cut_over_past_the_last_row_fails (before: 0 != 1) |
| F-137 | 4d0372aa | test_review_evidence: test_a_problem_outside_review_keeps_the_approvers (before: tuples differ) |
| F-069 | c3c049d8 | test_status.Precheck, 3 tests (before: two timeouts and "Lists differ") |
| F-073 | 86ef7f36 | test_kit_release signer-key refusal no longer skipped; checked by a mutation that reads the key from the working tree |
| F-070 | none | the Semgrep pip install is already pinned (1.179.0); vendoring rule packs and SHA-pinned actions are left open (section 6) |

Integration fixes made while merging (this session, implementer):

| Finding | Commit | Test (failing first) |
|---|---|---|
| F-077 | ee0753bd | test_a_row_that_only_opens_a_staging_run_is_no_staging_check (before: failures=1; PRG-756 was flagged although it only opens a staging item) |
| F-002 | 04536c2b | test_the_kit_default_governs_codeowners (before: failures=1; the first pull request is judged by the kit default, and batch A changes CODEOWNERS) |
| F-052, F-033, F-037 | 17240b0e | migration 0055: attachments.test.ts bucket policy and replay_scope.test.ts failed after merging 0051 beside 0036 and 0047 |
| F-073, F-129 | e9ca307f | test_kit_release signer-key test builds the declared version (before: refused as an undeclared 0.1.0) |

## 2. Batch C (fix/audit4-gui, head e136315e; merged b54f8cd3; migrations 0050 to 0054)

| Finding | Commit | Test (failing first) |
|---|---|---|
| F-022 | f7134ba3 | exports.test.ts "AC-29 trace reaches check, run and the exact accepted delivery" (before: 2 failed) |
| F-052 | d6c970b4, 950b683e, 8fed83ec | attachments.test.ts and api/attachments.test.ts (before: 7 failed; then the four security-review items: 4 failed, then 1 failed) |
| F-050 | fc2e6593 | deliveries.test.ts bind-record fields (before: 1 failed) |
| F-028 | a80762fc | gate2.test.ts "Gate 2 rechecks evidence attachments" (before: 1 failed) |
| F-053 | 1e603816 | api/admin.test.ts render tests (before: module absent) |
| F-054 | 6fcc4215 | guide_org_admin.test.ts (before: 2 failed) |
| F-055 | c40f9e2f | ui/ai_paused.test.ts (before: module absent) |
| F-056 | fa93a52c | ui/compose_outcome.test.ts (before: 3 failed) |
| F-057 | 86b85b08 | ui/gate2_stale.test.ts (before: module absent) |
| F-060 | a72fd706 | ui/export_summary.test.ts (before: module absent) |
| F-061 | 92ad1f13 | ui/client_fetch.test.ts (before: 2 failed) |
| F-097 | 89caee34 | ui/draft_save.test.ts (before: 3 failed) |
| F-038 | a92414fa | api/errors.test.ts (before: 3 failed) |
| F-039 | e1f4c362 | api/signout.test.ts (before: 3 failed) |
| F-041 | e136315e | api/origin.test.ts (before: 4 failed) |

Screens are tested as server-rendered markup and pure state functions; there is no browser test library, so clicks and live fetches are not exercised (F-026 stays open for the staging-mode Playwright run).

## 3. Batch B and the kit

Batch B (fix/audit4-db, 14 commits, migrations 0036 to 0049) is bound in PRG-756; the kit fixes for release 0.1.3 (fix/audit4-kit, 11 commits) in PRG-755; batch A (fix/audit4-records, 15 commits) in PRG-754.

## 4. Round 2 (merged 2026-10-13: 60ba90dc, 020de452, 2f611aae; integrated head be623e5b)

| Finding | Commit | Test (failing first, or failing under a reverted mutation where the code already met the criterion) |
|---|---|---|
| F-042 rest | 095b6321, migration 0056 | audit4_history.test.ts, owner and service_role (before: 16 failed) |
| F-048 | 7a0541e9, migration 0057 | audit4_out_of_date.test.ts (before: 3 failed) |
| F-094 | 31c41943, migration 0058 | audit4_settlement.test.ts (before: 4 failed) |
| F-033 residual | f0008d30, migration 0059 | audit4_export_log.test.ts (before: 3 failed) |
| F-023 | 38aedbfd | four AC-10 cases in gate1.test.ts and gate2.test.ts; coverage gap, each shown failing under a mutation of 0014 or 0018 |
| F-029 | dce4eb7b | AC-12 edited-copy check and AC-23 shipped-scope case in exports.test.ts; mutations of 0039 and 0007 |
| F-032 | 80eb88e4 | ac22_native_loop.test.ts (database half; the integrated run stays with T-READY01-01); mutation of 0016 |
| F-024 | da82bbb0 | ui/section13_states.test.ts, nine of ten states; nine mutations fail together. Recovery in progress is not implemented (section 6) |
| F-115 | 098a1aa4 | tls.test.ts waits for closes; mutation of scripts/pg-connect.mjs |
| F-016 | dbaf4772, be623e5b | test_status register checks (before: failures=3); be623e5b pins the cut-over in the fixtures |
| F-013 (REC-AUDIT-002 F-04) | 7a1251c3 | test_a_files_path_absent_from_the_bound_commit_fails (before: 0 != 1); enforced from PRG-776 |
| F-106 | 9d85989e | RecordCells tests (before: AttributeError and "Lists differ") |

Checks at be623e5b: Vitest on PGlite 80 files, 628 passed, 3 skipped (run on 020de452, the last app change); sdd/tools unittest 241 OK; status.py --check 0 failures; sdd_docs.py --check ok; governed paths: all changed files governed.

## 5. Status of every finding at be623e5b

Fixed (commit and test above, or in PRG-754 to PRG-757): F-002, F-013, F-014, F-016, F-017, F-019, F-022, F-023, F-024 (nine of ten states), F-028, F-029, F-030, F-031 (proposed in v0.8), F-032 (database half), F-033, F-037, F-038, F-039, F-041, F-042, F-043, F-046, F-047, F-048, F-050, F-052, F-053, F-054, F-055, F-056, F-057, F-060, F-061, F-064, F-066, F-067, F-068, F-069, F-071, F-073, F-074 (no Python 3.10 CI job), F-075, F-077, F-085, F-088, F-089, F-090, F-091, F-094, F-097, F-099, F-101, F-102, F-104, F-105, F-106, F-111, F-112, F-115, F-127, F-129 (tag pending), F-131, F-132, F-136, F-137.

Fixed in code, spec text awaiting Gate 1 of v0.8 (DEC-121, G6): F-034, F-035. Awaiting Gate 1 only: F-006, F-051, F-058.

Decided (decision row; execution tracked by its token): F-001 and F-005 (DEC-116, ai-repo-move), F-063 (DEC-117, d117-write-readback), F-076 (DEC-118, gate2-* tokens), F-118 to F-121 (DEC-122), F-122, F-128, F-130 (DEC-123, kit-token-replace, kit-key-custody, kit-licence; documents written).

Proposed dispositions, each needing Stephen's word before it counts under G7 (owner, due):

| Finding | Severity | Proposed | Owner, due |
|---|---|---|---|
| F-007 | low | awaiting Gate 1 with F-006 (the outside-organization boundary goes into v0.8's kit-as-a-product text) | analyst, v0.8 Gate 1 |
| F-008 | medium | deferred: the Spec-as-Source proof slice (T-SOURCE01-03/04) after the first Gate 2, per DEC-118's order | Stephen, after the first Gate 2 |
| F-011, F-021, F-087, F-114, F-124 | info | accepted, no action (observations; F-114 and F-124 feed records-growth) | - |
| F-024 rest | medium | blocked: Recovery in progress needs a decision on where the maintenance flag lives (the runbook assumes one; none exists) | Stephen, before T-PLAN02-09 |
| F-025 | medium | blocked on preview-environment: the deployed-origin HSTS check of AC-38 | Stephen, with the preview environment |
| F-026 | medium | due at T-READY01-01: a staging-mode Playwright run on the candidate; adding e2e to CI in batch D2 | implementer, before the delivery manifest |
| F-062 | low | deferred: pagination after the first Gate 2 | implementer, after the first Gate 2 |
| F-070 | low | partly fixed (pip pinned); rule-pack vendoring and SHA-pinned actions deferred | implementer, before kit-pilot |
| F-078 | medium | on the Gate 2 path: export runner, mirror, probe and drill after the preview environment (T-PLAN02-09) | Stephen, before the first Gate 2 |
| F-079 | low | Stephen decides whether a backup operator gets recorded access | Stephen, 2026-10-31 |
| F-080 | medium | existing item cloud-secrets: remove the three values from the cloud environment | Stephen, now overdue |
| F-081 | medium | fix: Dependabot #239's schema snapshot under PGlite 0.5.8; needs a dependency install, which this machine's package policy blocks until JFrog routing is set up | implementer, next session with routing |
| F-084 | low | track attest-demo-workstation renewal before 2026-11-04 10:28 UTC | Stephen, 2026-11-04 |
| F-086 | low | fixed going forward: the pull-request head's CI report is archived with archive_evidence.py fetch at merge | implementer, at merge |
| F-095, F-096 | info | deferred to v0.9 (size bounds on content and archives) | analyst, v0.9 |
| F-107, F-108, F-109 | low | deferred maintainability (status.py main(), shared rpc helper, one Auth stand-in) | implementer, after the first Gate 2 |
| F-110 | low | Stephen deletes the seven untracked app/.next-check-* builds (610 MB) on his Mac | Stephen, any time |
| F-113 | low | accepted: three id shapes stay; the tool tolerates them | - |

The range "F-118 to F-121" above names F-118, F-119, F-120 and F-121 (DEC-122); with it, all 105 findings of REC-AUDIT-004 section 7 have a status here.

## 6. Recovery flag (DEC-126; fix/audit4-recovery merged 2026-10-13; head 70bb4b56)

| Finding | Commit | Test (failing first) |
|---|---|---|
| F-024 tenth state | 241ac91a, migration 0060 | audit4_maintenance.test.ts, 9 tests (before: 9 failed); section13_states.test.ts recovery state (before: import failed). 68 write functions carry maintenance_guard() first; the test pins the list |
| F-024, security review of 0060 | 70bb4b56, migration 0061 | "an unadmitted user sees that recovery is in progress and since when, never the reason or who started it" (before: expected not to have property reason) |

Known limits: write controls stay visible and show the 503 refusal rather than being disabled; the users upsert at sign-in is outside the database functions; cron and the connector are refused during a window; the EXCLUSIVE and ROW SHARE locks are exercised on one PGlite connection only.

## 7. Corrections after agent review 6130228167 (2026-10-13)

Batch B main commits (fix/audit4-db, merged 3021a99d), as PRG-756 lists them, with their tests:

| Finding | Commit | Test (failing first) |
|---|---|---|
| F-033 | 9a1418ec, migration 0036 | replay_scope.test.ts (before: 3 failed) |
| F-046 | 210eead8, 0037 | audit4_gates.test.ts F-046 block (before: 2 failed) |
| F-043 | ba88c7c7, 0038 | audit4_gates.test.ts F-043 block (before: 1 failed) |
| F-042 | 3680e9d8, 0039 | audit4_immutability.test.ts (before: 13 failed) |
| F-099, F-088, F-089, F-090, F-091 | 915e9c07, 9bd41f6f, 2657e27b, 80cfa81a, 87b3a3c2 | audit4_locks.test.ts blocks (structure only on PGlite) |
| F-047, F-035, F-037, F-034, F-102 | f440c731, c8b107fb, 4efcd207, 31944ed5, 17e0f0b5 | audit4_evidence_reviewer, audit4_reads, audit4_pairing, audit4_order tests |

Section 5 lists F-002 and F-064 as fixed; both hold only with DEC-117 carried out (d117-write-readback), because a pull request runs its own copy of the gate workflow. The review's medium 1 (review4-M1) is that residual. F-063's record corrections, standing section 6 member-write-access and LSN-008's control text, were made on 2026-10-13 (PRG-766 session).

## 8. G2 matrix: status of AC-01 to AC-42 at b963c924 (2026-10-13 20:10 +07)

"verified" means tests that name the criterion pass in the stored reports CI 0ab39884 and staging 9614e602 (both at b963c924); it is the reported-complete level of C-40, not done: done needs the evidence reviewer's approval (C-35, C-40), which the first Gate 2 path carries (DEC-122 (4)). A criterion counts as named when a test title or the test file's header names it. Counts: blocked 2, due at T-PLAN03-08 1, due at T-READY01-01 1, due at T-READY01-02 2, due at T-SOURCE01-03 1, partial 3, verified 32.

| AC | Status | Evidence or what remains |
|---|---|---|
| AC-01 | due at T-READY01-01 | No test names it; the loop of two admitted members runs only as the local Playwright smoke of 2026-10-04 (F-026). Due with the integrated candidate in the preview environment (DEC-118) |
| AC-02 | verified | drafts, readpaths, audit4_maintenance and 10 more files name it; the real Google sign-in half is a manual step at T-READY01-01 (T-GUI01-02 caveat) |
| AC-03 | verified | membership.test.ts (file header), api/admin.test.ts |
| AC-04 | verified | discovery.test.ts (file header) |
| AC-05 | verified | context_allowance.test.ts, 4 tests |
| AC-06 | due at T-PLAN03-08 | Recorded evaluations per enabled profile; thresholds P03-2 and default profile P03-6 open; attestations attest-demo-workstation, ollama-reattest |
| AC-07 | verified | context_allowance, audit4_settlement (DEC-128) |
| AC-08 | verified | drafts.test.ts; the parallel race ran on staging in PRG-051 |
| AC-09 | verified | gate1, gate_overrides, audit4_gates (F-043) |
| AC-10 | verified | gate1, gate2 and both override files, 10 tests including the F-023 cases |
| AC-11 | verified | gate1.test.ts |
| AC-12 | verified | exports.test.ts, 3 tests including the F-029 edited-copy check |
| AC-13 | verified | gate1.test.ts |
| AC-14 | verified | deliveries, gate1, gate2, audit4_out_of_date |
| AC-15 | verified | deliveries.test.ts 9 tests, attachments; the bucket test is staging-bucket-test |
| AC-16 | verified | assessments, gate2, gate2_overrides, 9 tests |
| AC-17 | verified | gate2.test.ts |
| AC-18 | verified | gate1, gate2 and override files, 10 tests; real races of F-088 to F-091 open (audit4-db-staging) |
| AC-19 | due at T-READY01-02 | Loader and provenance with isolated records; the actual seed at T-SETUP01-02 |
| AC-20 | due at T-READY01-02 | Stable and preview arrangement; needs preview-environment |
| AC-21 | blocked | Recovery drill T-PLAN02-09; needs preview-environment and the export runner (F-078, T-PLAN02-06-runner) |
| AC-22 | partial | Database half verified (ac22_native_loop.test.ts, F-032); the integrated run is due at T-READY01-01 |
| AC-23 | verified | exports.test.ts, 4 tests; trusted recovery import is outside the first Gate 2 (DEC-118, F-01) |
| AC-24 | verified | adapter_toggles.test.ts |
| AC-25 | verified | openspec, speckit, projections, 20 tests |
| AC-26 | verified | handoffs.test.ts; the manual Cursor and Claude Code continuation is due at T-READY01-01 |
| AC-27 | partial | Connector tests verified (12 named tests); two evaluated backends through the GUI due at T-PLAN03-08 |
| AC-28 | verified | adapter_migrations.test.ts, 10 tests |
| AC-29 | verified | exports.test.ts, 5 tests including the F-022 delivery trace |
| AC-30 | verified | capabilities.test.ts |
| AC-31 | verified | api/coverage, source.test.ts |
| AC-32 | due at T-SOURCE01-03 | source.test.ts covers the parts; the clean isolated regeneration of the slice is deferred after the first Gate 2 (DEC-124, F-008), while T-READY01-03 asks it before live use |
| AC-33 | blocked | No test; T-SOURCE01-04 not started; deferred with F-008 (DEC-124) |
| AC-34 | verified | god, gate_overrides, gate2_overrides |
| AC-35 | verified | god.test.ts |
| AC-36 | verified | resume, api/admin, 9 tests |
| AC-37 | verified | api/cookies, api/session, 15 tests |
| AC-38 | partial | Header tests verified (11); the deployed-origin HSTS part is blocked on preview-environment (F-025) |
| AC-39 | verified | privileges.test.ts, 12 tests, on staging too |
| AC-40 | verified | tls.test.ts; the three staging TLS tests ran and passed in the staging run |
| AC-41 | verified | assessments, api/assessments |
| AC-42 | verified | gate2, api/gate2, gate2_overrides, 10 tests |

## 9. G8 checklist: human-only checks (2026-10-13 20:10 +07)

Each row is a step only a person may take. A row leaves this list by a dated line under it naming the progress row that records it done and its read-back. Done in this session, recorded: team core lowered to Triage (DEC-130, PRG-791); staging run of 0036 to 0074, authorized by Stephen and executed by the agent (PRG-794, PRG-795).

| Step | Owner | Due |
|---|---|---|
| Main push of 0036 to 0074 under DEC-066 | Stephen (per-push authorization naming the files) | after staging-bucket-test and audit4-db-staging |
| d130-residual: DattruongRyan1912 and the two organization owners keep push | Stephen | v0.8 code-owner rule active and read back; DattruongRyan1912 after his review |
| ai-repo-move and audit4-pr289: review of the ai/ work, #289 included (DEC-129) | Stephen | after his review |
| cloud-secrets: remove the production values and the CLI token from the cloud environment (F-080) | Stephen | 2026-10-12, overdue |
| kit-0.1.3-tag: tag release 0.1.3 | Stephen | before kit-pilot |
| kit-licence, kit-key-custody, kit-token-replace (DEC-123) | Stephen | before kit-pilot |
| Revision v0.8: constitution v0.7 adoption (C-31) | Stephen | before the v0.8 Gate 1 |
| Revision v0.8: C-11 review RV8 | Demo | before the v0.8 Gate 1 |
| Revision v0.8: Gate 1 verdict | Stephen | before the first Gate 2 (DEC-118) |
| preview-environment: authorize the preview deployment (DEC-118) | Stephen | after the v0.8 Gate 1 |
| Evidence review of the integrated candidate (DEC-122 (4)) | Demo | before the first Gate 2 |
| attest-demo-workstation renewal (F-084) | Stephen | 2026-11-04 10:28 UTC |
| Backup operator access (F-079) | Stephen | 2026-10-31 |
| Delete the seven app/.next-check-* builds (F-110) | Stephen | any time |
| Monthly process review (C-41) | Stephen and Demo | 2026-11-02 |
