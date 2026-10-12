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
