# Triage of open items, 2026-12-13 (lane lows-triage, branch impl/lows-triage-2026-12-13, base 385de3667)

This annex is the triage batch that DEC-411 Q2 A asks for before a Gate 2 candidate (DEC-408). Three read-only agents compared each low of the lane table with the code at 385de3667. The agents did not compare the findings marked unverified. The table gives the evidence of the agents for each finding in short form. "FIXED" marks a finding that a commit of this branch fixes. The paragraph "Commits of this branch" lists the commits. fix-open means that the finding still holds and that this lane did not fix it. A finding that waits for a reserved file or another lane is blocked-reserved. A finding that waits for Stephen's push or decision is owner-Stephen. A finding in .github/workflows of this repository is blocked-reserved (DEC-440: only Stephen commits there). A finding in another repository that Stephen commits is owner-Stephen. An item that the analyst or the coordinator owns stays open for its owner, because the lane brief leaves those items to the coordinator.

Commits of this branch: 2c92adea4 mod01-gate2-readme-tense; e089ca94e sm-mediums-c-review-lows; 00871c8ba audit-picomatch-exception-lows; 2ce430fe3 pr496-review-lows; a4a172d25 pr500-review-lows; 49bb7ae9a candidate-numbering-lows; 43dfe1090 sm-mediums-a-review-lows; 6e4757b85 w1r-review-lows; d57a370bb ux01-01-review-lows; dd90ef8ec e2ebase-review-lows; 60a087788 apps01-review-lows; 5ee82bd93 mod01-audit-monthly. Review round 1 fixes: 07c96dd75 sm-mediums-c-review-lows; 15de53bd6 audit-picomatch-exception-lows; 252b34c75 pr496-review-lows; 543483ad3 candidate-numbering-lows. Review round 2 fixes: c7d0587c9 pr496-review-lows; ba4cd9e7b candidate-numbering-lows; a9c30de3b sm-mediums-c-review-lows. Review round 3 fixes: 713e2bb6e candidate-numbering-lows; 1c6e3d5f0 sm-mediums-c-review-lows. Review round 4 fixes: 6fb55c136 candidate-numbering-lows; 66a6ee7d8 sm-mediums-c-review-lows. Review round 5 fixes: 2173a495b candidate-numbering-lows; c69a081c7 sm-mediums-c-review-lows. Review round 6 fixes: 867d96a51 sm-mediums-c-review-lows. Review round 7 fixes: 5da076d2f sm-mediums-c-review-lows. Review round 8 fixes: 472a90600 sm-mediums-c-review-lows. Review round 9 fixes: fd1b45c1a sm-mediums-c-review-lows. Review round 10 had no code finding. The fix of god02-errors-includes (the first ERR_ tag decides the error) waited for the STATE-02 lane, because T-STATE02-01 changes errors.ts. T-STATE02-01 merged in #700, so the implementer can write the fix now.

Source: `python3 sdd/tools/status.py` open-items list (246 items at the base; PRG-3781 and PRG-3782 close four of them). The owner and the Row cell come from the last row that opens the item. Action classes: fixed (every finding is closed, at least one by a commit of this branch), closed-gone (the code or the gap that the finding names is gone at the base), closed-done (the task is done and merged), closed-record (append-only text or merged history), close-with-reason (the finding is closed for the reason in the row), revision (needs a change to an approved text), owner-Stephen, blocked-reserved (a reserved file or a file that another lane changes now), fix-open (the finding still holds; this lane did not fix it), unclear (the finding text is not stored or not clear), unverified (not compared with the code), mixed (more than one class; the text gives one class for each finding).

At the merge of 233d29388 (base after #699, #700, #701, #702 and #703): six items of the other table closed in the base and are removed from it. DEC-517 closes ch01-session-setaside-mechanism, merge01-15-rerun-wording and ruleset-27135947-texts. PRG-3755 and DEC-518 close rev029-baseline-proposals. PRG-3639 closes revision-god-dev-mode and revision-god-journal-kind. Five items are new in the base and are added to the other table: dec-business-review, state02-approval-replay-reading, ent01-03-files-conflict, ent01-row-trigger-writer and merge01-20-workflow-commit. #700 merged T-STATE02-01 to -03, so the findings that waited only for those tasks are now fix-open. #702 merged the MERGE-01 changes to review_evidence.py and governed_paths.py, so kitoff-r12-l1 and kitoff04-l4 are fix-open. Findings that cite T-STATE02-04 to -07 stay blocked-reserved. A line number with "at 385de3667" names the line at the old base.

## Lows and the named items (lane scope)

| Id | Owner | Row | Class | Action and evidence | Files |
|---|---|---|---|---|---|
| pr348-review-lows | Claude | PRG-1254 | mixed | mixed: closed-gone L-2,L-3,L-4; owner-Stephen L-1 (settle mechanism); fix-open L-5 (health probe cache) | app/src/domain/mirror.ts, app/src/app/api/v1/health/route.ts |
| pr351-review-lows | Claude | PRG-1257 | mixed | mixed: closed-gone L-2,L-4,N-2,N-3; fix-open L-3 (rpc deadline) | app/src/domain/mirror.ts |
| pr350-review-lows | Claude | PRG-1263 | mixed | mixed: closed-gone N-6; fix-open L-7 (e2e teardown); blocked-reserved N-7,N-8 (refusal.tsx, announce.tsx: STATE-02); blocked-reserved N-3 (GOD UI) | app/e2e/fixtures.ts, app/src/ui |
| pr357-review-lows | Claude | PRG-1278 | mixed | mixed: closed-gone L-1,L-3,L-4,N-3; fix-open N-4 (FK check after load) | app/installer/restore-export.mjs |
| pr361-review-lows | Claude | PRG-1295 | mixed | mixed: closed-gone L1-L4 (PRG-3345; the callback signs out an account outside the domain); fix-open L5 (one accessor for the Supabase URL: app/src/db/server.ts:47, app/src/app/api/v1/cron/export/route.ts, app/src/app/api/v1/ops/journal-check/route.ts), nit 1 (punycode TLD, installation.ts:57), nit 2 (*.localhost, installation.ts:44) | app/src/app/auth/callback/route.ts, app/src/config/installation.ts, app/src/db/server.ts, app/src/app/api/v1/cron/export/route.ts, app/src/app/api/v1/ops/journal-check/route.ts |
| pr363-review-lows | Claude | PRG-1300 | mixed | mixed: closed-gone 6,13,L3; closed-record 10; owner-Stephen 4 (Stephen decides, read PRG-1300), 5,7,8,9,11,12,L1,L2 (new migration, Stephen pushes) | app/supabase/migrations (import_project_archive) |
| pr364-review-lows | Claude | PRG-1303 | mixed | mixed: owner-Stephen L1,N7,identity read (Stephen decides, read PRG-1303), N8 (new migration, Stephen pushes); fix-open L4 (route test) | app/tests/api/first_owner.test.ts, app/supabase/migrations/0110_owner_handover.sql |
| pr367-review-lows | Claude | PRG-1309 | mixed | mixed: closed-gone link loop; blocked-reserved mtime (.github); fix-open .git/info/exclude; owner-Stephen postal address | sdd/tools/sdd_release.py |
| pr369-review-lows | Claude | PRG-1320 | mixed | mixed: closed-gone #369 L-1,L-4,L-5, #371 L1; closed-record nit; fix-open #369 L-2,L-3 (tests), #371 L2 (gitleaks in archive_evidence) | app/tests/installer, sdd/tools/archive_evidence.py |
| pr375-review-lows | Claude | PRG-1335 | mixed | mixed: closed-gone L1-L3; revision L4 (ADR-009:23, tasks.md:249,303 name app/scripts/pg-connect.mjs) | sdd/plan/adr, sdd/tasks |
| dist01-06-review-lows | Claude | PRG-1337 | mixed | mixed: fix-open own-window atomic, sign-in before restore writes; unclear two untested branches | app/installer/upgrade.mjs |
| pr493-review-lows | Claude | PRG-1792 | mixed | mixed: closed-gone L-2,L-4; closed-record L-3; blocked-reserved L-1,N-1,N-2,N-3 (.github workflows, Stephen commits) | .github/workflows |
| pr496-review-lows | Claude | PRG-1804 | fixed | FIXED L-1 (closed-items and JSON guard); closed-gone L-2 (the test came in bf81562cf, before the base); closed-record nit | sdd/tools/release_notes.py |
| pr500-review-lows | Claude | PRG-1836 | mixed | mixed: closed-gone L-1; closed-record nit 1; FIXED nit --candidate 01; owner-Stephen L-2 (refusal code scheme); fix-open interop test skip | sdd/tools/sdd_release.py, app/tests/installer/preflight.test.ts |
| candidate-numbering-lows | Claude (implementer) | PRG-1815 | mixed | mixed: FIXED JS candidate_number 1.0; blocked-reserved archive name, mis-versioned tag (.github); unclear listing test | app/installer/preflight.mjs |
| drill-lows | the agent | PRG-2017 | mixed | mixed: fix-open D2 (health schema check), D3,D4 (runbook); blocked-reserved D6a,D6b (RevisionActions, RevisionForm: STATE-02), D5, PRG-2033 (docs/guide) | app/src/ops/health.ts, sdd/plan/ops/runbook.md |
| drill-d1-lows | the agent | PRG-2023 | mixed | mixed: fix-open head L1-L5 (deploy.mjs); unclear local-round items (text not stored) | app/installer/deploy.mjs |
| audit-picomatch-exception-lows | the agent | PRG-2097 | fixed | FIXED traceback and offline npm view; closed-gone main() untested (run_main came in 5cf3ddfaf, before the base) | sdd/tools/audit_exception.py |
| dist01-run3-guide-fixes-lows | the agent | PRG-2102 | mixed | mixed: closed-record PR #555 L1,L2; L3 close-with-reason; unclear local-round lows (text not stored) | app/installer/cli.mjs |
| apps01-review-l3 | implementer | PRG-2283 | owner-Stephen | owner-Stephen (race on a real database: apps01-realauth run) | app/tests/api/shell_handover.test.ts |
| apps01-review-lows | implementer | PRG-2299 | mixed | mixed: FIXED V1 (README); closed-record W1; fix-open V2 (check_build self-test) | sdd/records/evidence/apps/README.md, app/apple/scripts/check_build.sh |
| ver01-review-lows | implementer | PRG-2361 | mixed | mixed: blocked-reserved L-3,N-1 (.github); owner-Stephen L-6; unclear L-2; fix-open L-5,N-4,N-6 | app/apple/scripts/check_build.sh, sdd/tools/test_kit_release.py |
| kitfollow-review-lows | analyst | PRG-2442 | mixed | mixed: owner-Stephen L-3; blocked-reserved L-4, double test run (.github), renumbering (status.py); blocked-reserved help epilog (release_names.py: T-STATE02-07) | sdd/tools/release_names.py |
| sm-audit-lows | Claude | PRG-1810 | mixed | mixed: closed-gone classes 5,8 except the sdd/tools/precheck.sh:159 wording; fix-open the sdd/tools/precheck.sh:159 wording; close-with-reason classes 3,6; fix-open class 7 (errors.ts: T-STATE02-01 merged in #700); blocked-reserved, class 4 god_holders/record_lesson (GOD); fix-open class 2 revision status labels, class 4(b) Gate 1 check; class 1 rest unverified | sdd/records/audit-2026-11-10-state-machines.md |
| sm-batch-a-review-lows | Claude | PRG-1825 | mixed | mixed: revision H1 attempt bound; blocked-reserved oddClaim reset (connector: CH-01 lane), test_status nit; other nits unverified | app/connector/worker.ts |
| sm-batch-b-review-lows | Claude | PRG-1832 | mixed | mixed: owner-Stephen h2-loaded-rows-check (main); closed-record PR text nits; close-with-reason inline alive | - |
| sm-h3-review-lows | Claude | PRG-1858 | mixed | mixed: closed-gone db-discovery-ai-1#6 (discard_proposal accepts conflicted, schema.snapshot.sql:5362 at 385de3667, now line 5445; OPEN_PROPOSAL_STATUSES includes conflicted; ConflictState label); unclear nits (PRG-1858 says only nits; their text is not stored) | app/src/app/projects/[projectId]/discovery, app/supabase/schema.snapshot.sql |
| state01-review-lows | Claude | PRG-1895 | mixed | mixed: blocked-reserved coverage flag (T-STATE02-04), busy test (ProofActions: STATE-02); closed-record files-list; closed-gone 0105 | app/tests/ui/delivery_proof.test.ts |
| sm-mediums-a-review-lows | Claude | PRG-1924 | mixed | mixed: FIXED N4 (readpaths statusCode); fix-open hook test (T-STATE02-02 merged in #700); blocked-reserved relative path in plain_language.test.ts (STATE-02 tests); unclear F-n label, flaky mirror test | app/src/domain/readpaths.ts |
| sm-mediums-b-review-lows | Claude | PRG-1934 | mixed | mixed: fix-open HandoffPanel render test; unclear concurrency test | app/tests/handoffs.test.ts |
| sm-mediums-c-review-lows | Claude | PRG-1940 | mixed | mixed: FIXED 1,2,3,5 (records_archive restore), 4 (resume wording), 6 (archive_evidence second row); blocked-reserved 7 (docs/guide/operator.md:256 at 385de3667, now line 255); close-with-reason 8 (dangling symlink) | sdd/tools/records_archive.py, sdd/tools/archive_evidence.py, app/installer/upgrade.mjs |
| owner01-review-lows | Claude | PRG-1969 | mixed | mixed: closed-gone R1#6, R2#1; close-with-reason R2#2 (reviewer: no change); blocked-reserved R1#3 (owner lock: migration, GOD and CH-01 change those functions) | app/supabase/migrations |
| ux01-01-review-lows | Claude | PRG-2152 | mixed | mixed: FIXED --input field border, img height auto; unclear lock dev flags, hover 4.4998 (design token) | app/src/app/globals.css |
| ux01-02-review-lows | Claude | PRG-2155 | mixed | mixed: closed-gone act=false; close-with-reason (by design) inventory set; unclear rest (text only in the row) | app/scripts/action-inventory.mjs |
| ux01-03-review-lows | Claude | PRG-2158 | mixed | mixed: closed-gone trail title; close-with-reason not-found frame (REQ-J01-07); blocked-reserved crumbs prop (app/src/ui: STATE-02); unverified primary | app/src/ui/Shell.tsx |
| ux01-04-review-lows | Claude | PRG-2161 | mixed | mixed: closed-gone waiting count; unverified rest | app/src/app |
| ux01-05-review-lows | Claude | PRG-2164 | mixed | mixed: unclear fromDraft; blocked-reserved blocker naming (T-STATE02-06); unverified rest | app/src/app |
| ux01-06-review-lows | Claude | PRG-2167 | mixed | mixed: fix-open busy flags (T-STATE02-02 merged in #700); unverified rest | app/src/app |
| ux01-07-review-lows | Claude | PRG-2170 | mixed | mixed: fix-open assess busy flag (T-STATE02-02 merged in #700); unverified rest | app/src/app |
| ux01-08-review-lows | Claude | PRG-2173 | fix-open | fix-open (admin page Seed load sentence; app/src/app/admin/page.tsx is in the STATE-02 screens: T-STATE02-01 to -03 merged in #700) | app/src/app/admin/page.tsx |
| ux01-09-review-lows | Claude | PRG-2176 | mixed | mixed: closed-gone device id; unverified rest | app/src/app/devices/page.tsx |
| pr566-review-lows | Claude | PRG-2180 | mixed | mixed: closed-gone L5,L6; revision L3 (queue groups, plan section 16); unclear L4 (latest delivery needs a view change); fix-open device record test | app/src/ui/steps.ts, app/src/ui/stage.ts |
| ux-fixes-review-lows | Claude | PRG-2202 | mixed | mixed: fix-open one PRIMARY constant (action sites: T-STATE02-02 merged in #700); unverified (likely closed-gone) save conflict; unverified rest | app/src/ui, app/src/app |
| ux01-walk-lows | Claude | PRG-2227 | mixed | mixed: closed-gone by T-DAY01-09 (save primary, queue tie, stage); closed-gone S designates (the held word "by S": T-DAY01-09, DEC-314 Q5, PRG-2387; the delivery-page sentence "(S designates one)" of assessment_refusal: T-TEAM01-11, migration 0140, DEC-335 answer 11, PRG-2491); blocked-reserved policy prefill version (RevisionForm.tsx: STATE-02; the same finding as drill D6b); unverified spacing | app/src/app/projects/[projectId]/packages/[packageId]/RevisionForm.tsx |
| keys01-review-lows | Claude (implementer) | PRG-2276 | mixed | mixed: revision M2(a),(b),L8,L9; blocked-reserved L4 (end_admission: CH-01, GOD), L5 (docs/guide); fix-open L6 (T-STATE02-01), L7 (T-STATE02-02), both merged in #700; unclear L3 inference route code; closed-record records note | app/src/domain/keys.ts |
| day01-review-lows | analyst | PRG-2393 | mixed | mixed: owner-Stephen L-4; unclear L-5; closed-record R2-L-3; blocked-reserved L-7 (help example: app/src/ui), R3-L-1 and nit (notices.ts: T-STATE02-05) | app/src/domain/notices.ts |
| e2ebase-review-lows | analyst | PRG-2432 | mixed | mixed: FIXED 9 (stand-in answers 300); blocked-reserved 1 (GOD), 3,4,5,6 (app/src/ui, delivery page: STATE-02); unclear 2; fix-open 7,8 (e2e) | app/e2e |
| keys01-delivery-lows | analyst | PRG-2456 | mixed | mixed: fix-open EV1-09 (test); blocked-reserved EV1-08 (admission_end: CH-01); revision EV1-10; closed-record EV1-11; blocked-reserved EV1-12..14 (docs/guide) | app/tests/api |
| team01-wording-lows | analyst | PRG-2465 | fix-open | fix-open, test only (app/tests/ui/team_wording.test.ts; the team_declaration fixture is in T-STATE02-01's tests, and T-STATE02-01 merged in #700) | app/tests/ui/team_wording.test.ts |
| team01-11-12-lows | implementer | PRG-2495 | blocked-reserved | blocked-reserved (ProofActions.tsx and the delivery page: T-STATE02-04 changes proof offering) | app/src/app/projects/[projectId]/deliveries |
| team01-audit2-lows | analyst | PRG-2511 | owner-Stephen | owner-Stephen (new migration for resume_view; push) | app/supabase/migrations |
| team01-guides-r2-lows | analyst | PRG-2541 | blocked-reserved | blocked-reserved (docs/guide/*) | docs/guide |
| team01-manifest-lows | analyst | PRG-2544 | mixed | mixed: closed-record L-1..L-4; closed-gone L-5 TEAM-01 instance; unclear template part (status.py fixture); the analyst closes the item | sdd/records/gate2-team01-delivery.md |
| day01-walk-p-lows | analyst | PRG-2557 | mixed | mixed: owner-Stephen P-3; blocked-reserved P-1 (RevisionActions.tsx: GOD and STATE-02 lanes) | app/src/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/RevisionActions.tsx |
| w1f1-review-lows | implementer | PRG-2565 | fix-open | fix-open, e2e only (walk_first_day remove/cancel step) | app/e2e/walk_first_day.smoke.spec.ts |
| w1r-review-lows | implementer | PRG-2578 | mixed | mixed: FIXED L1 (reviewerNeed comment); blocked-reserved L2 (docs/guide/org-admin.md) | app/src/domain/team.ts |
| v07-review-lows | analyst | PRG-2630 | closed-record | closed-record (accepted baseline v0.7 cannot change; superseded); stays open for its owner, the analyst | docs/product/baseline-v0.7.md |
| kitoff-r12-l1 | implementer | PRG-2689 | fix-open | fix-open (review_evidence.py:650 at 385de3667, now line 748; the holder was the MERGE-01 lane, T-MERGE01-19 to -21, which merged in #702; the finding was not compared again at 233d29388) | sdd/tools/review_evidence.py |
| kitoff04-l7 | implementer | PRG-2759 | blocked-reserved | blocked-reserved (.github/workflows/sdd-gate.yml:336; Stephen commits) | .github/workflows/sdd-gate.yml |
| kitoff04-l4 | implementer | PRG-2759 | fix-open | fix-open (governed_paths.py; the holder was the MERGE-01 lane, T-MERGE01-19 to -21, which merged in #702; the finding was not compared again at 233d29388) | sdd/tools/governed_paths.py |
| god03-r13-lows | the next implementer touching app/src/app/god or 0148 | PRG-2772 | blocked-reserved | blocked-reserved (GOD-03 lane: god pages, GOD tests, 0148 header) | app/src/app/god, app/supabase/migrations/0148_god_acts.sql |
| agt01-r2-l1 | implementer of T-AGT01-04 | PRG-3124 | owner-Stephen | owner-Stephen (new migration and push; module_record_guard test rule); owner implementer of T-AGT01-04 | app/supabase/migrations |
| grants-ch01-commit-lows | coordinator | PRG-3253 | closed-record | closed-record (PR #686 merged; history is not amended); stays open for its owner, the coordinator | - |
| staging-guard-0173-lows | implementer of the next staging guard | PRG-3326 | unclear | unclear (review text not stored; due with the next staging guard) | - |
| dotgithub21-l4 | analyst | PRG-3400 | closed-record | closed-record (merged PR body of cyberskill-official/.github #21); stays open for its owner, the analyst | - |
| dotgithub26-l2 | analyst (prepares), Stephen (commits) | PRG-3423 | owner-Stephen | owner-Stephen (analyst prepares, Stephen commits in cyberskill-official/.github) | settings.yml in cyberskill-official/.github |
| mod01-audit-journey | implementer | PRG-2682 | blocked-reserved | blocked-reserved: L-4 notices.ts (T-STATE02-05), L-7 pairing guard (CH-01 connect, _lib.ts STATE-02) | app/src/domain/notices.ts, app/src/app/api/_lib.ts |
| mod01-turncount-token | implementer | PRG-2685 | fix-open | fix-open (TurnCount.tsx: T-STATE02-03 merged in #700) | app/src/ui/TurnCount.tsx |
| mod01-off-unread | implementer | PRG-2685 | fix-open | fix-open (TurnCount.tsx: T-STATE02-03 merged in #700) | app/src/ui/TurnCount.tsx |
| mod01-default-address | implementer | PRG-2686 | blocked-reserved | blocked-reserved (71 route test files, across STATE-02, CH-01 and GOD-03 tests; do after those lanes merge) | app/tests/api/_harness.ts |
| mod01-gate2-readme-tense | implementer | PRG-2776 | fixed | FIXED (README kit paragraph in the past tense) | sdd/records/evidence/ops/mod01-gate2-head-2026-12-04/README.md |
| mod01-audit-monthly | implementer | PRG-2692 | mixed | mixed: FIXED L-8 (defaults test both ways); revision L-1 (plan names module_state); blocked-reserved L-2 (0144 functions, notices.ts, membership.ts) | app/tests/modules_switch.test.ts |
| god02-errors-includes | implementer | PRG-2799 | fix-open | fix-open (T-STATE02-01 merged in #700; errors.ts:95-100 still uses includes()); the implementer writes the fix (the first ERR_ tag decides the error) | app/src/domain/errors.ts |
| sm2-god-batch | implementer | PRG-2833 | blocked-reserved | blocked-reserved (GOD-03 lane; REC-AUDIT-006 section 2.2 findings) | app/supabase/migrations (GOD), app/src/app/god |
| T-KITOFF01-04 | implementer | PRG-2662 | closed-done | closed-done (16468b2b5 merged by c728dc881, PR #643; sdd-gate.yml:333 refuses [kit] off) | .github/workflows/sdd-gate.yml |
| god02-lift-owner-block | implementer | DEC-402 | fix-open | fix-open: the block is lifted (0157 god_owner_record_kinds without users and service_identities; app/src/domain/god.ts:1086 at 385de3667, now line 1088; refusals at app/tests/god_acts.test.ts:744), but DEC-402 also asks for an act test of each allowed operation; no test proposes retire_service_identity or rotate_service_credential through propose_god_act | app/supabase/migrations/0157_god_change_delete.sql |

Counts: mixed 48, blocked-reserved 7, fix-open 9, owner-Stephen 4, fixed 3, closed-record 3, unclear 1, closed-done 1

## Other open items (outside the lane brief; listed for the coordinator, no action in this lane)

This lane did not sort this table by severity. Some of its items are review lows or low findings. Examples are replay-args-hash, pairing-rate-limit, staging-leftover-objects, dec178-status-text, counted-proof-decided, god04a-r12-pairing-order, governed-paths-catalog-wording, pr427-provenance-rest and l9-bound-upload-readback. The coordinator triages each item of this table before the next Gate 2 candidate (DEC-408, DEC-411 Q2 A).

| Id | Owner | Row | What |
|---|---|---|---|
| kit-licence | Stephen | DEC-103 | the kit licence, a proposal for Stephen before the first outside project receives the kit (PRG-582) |
| licence-drafts-lawyer-review | Stephen | DEC-299 | owner Stephen due before the first outside release - the lawyer reviews docs/legal; licence-terms-u11, kit-licence and ... |
| evolve-adoption | Stephen | DEC-302 | owner Stephen due after sdd-v1.0.0 - the constitution revision: a session kind for the loop, spending ceilings, the kill switch, how a ... |
| kit-model-table | analyst | DEC-303 | owner analyst due after sdd-v1.0.0 - the table as a kit setting a project can change |
| records-tidy-at-candidate | analyst | DEC-307 | owner analyst due the frozen candidate - archive, open-items cleanup, default branch at the release |
| assistant-shape | Stephen | DEC-310 | owner Stephen due the roadmap after sdd-v1.0.0 - what the assistant is: a module or part of the core, which AI profile and key it uses ... |
| state-audit-standing | analyst | DEC-328 | owner analyst due the 2026-12 monthly review - whether every package that adds or changes a state gets an independent state audit before ... |
| evolve-first-round | analyst | DEC-329 | owner analyst due before the EVOLVE revision is approved - one full round run by hand, to shape the tooling |
| brain-personal-data-law | Stephen | DEC-330 | owner Stephen due before the BRAIN baseline - a lawyer on collecting and deleting personal profiles |
| sdd-non-dev-role-trial | analyst | DEC-330 | owner analyst due after the first release - SDD tried with one role that is not development, and effort actually spent recorded |
| day01-new-people-walk | Stephen | DEC-336 | owner Stephen due before the release candidate is frozen - name the four people and the walk is held |
| rev-v027-evolve | analyst | DEC-342 | owner analyst due before the EVOLVE build - revision v0.27 (EVOLVE, constitution v0.12) after evolve-first-round |
| d022-terms-read | analyst | DEC-342 | owner analyst due before evolve-first-round - read and cite the provider's current terms, then ask Stephen's D-022 statement |
| evo-area-model | analyst | DEC-351 | owner analyst due with revision v0.27's draft - the rules in the draft |
| baseline-v07-tag | Stephen | DEC-358 | owner Stephen due the frozen candidate - tag baseline-v0.7-accepted at the commit that records this. god-unrestricted stays open for ... |
| chat-module | analyst | DEC-359 | owner analyst due when SDD is finished - CHAT's baseline draft (messaging first), with a lawyer check on employees' messages as personal ... |
| demo-left-texts | analyst | DEC-362 | owner analyst due with the adoption of constitution v0.11 - C-34, C-37, C-41, AGENTS.md and sdd.toml without Demo |
| evidence-reviewer-next | Stephen | DEC-362 | owner Stephen due before the first Gate 2 outside one-person mode - name the evidence reviewer after Demo |
| chat-app-push | analyst | DEC-365 | owner analyst due with the CHAT revision - push notifications from the shells (none today) |
| chat-app-drafts | analyst | DEC-365 | owner analyst due with the CHAT revision - REQ-APP-05 keeps no draft on the device; whether an unsent message may stay |
| chat-app-offline | analyst | DEC-365 | owner analyst due with the CHAT revision - REQ-APP-06 shows nothing offline; whether read messages may show |
| chat-app-android | analyst | DEC-365 | owner analyst due with the CHAT revision - Android is not covered |
| chat-app-timing | analyst | DEC-365 | owner analyst due with the CHAT revision - whether the shells release before CHAT or with it |
| v027-evolve-directions | analyst | DEC-371 | owner analyst due with the revision v0.27 and baseline v0.8 drafts |
| calver-revision | analyst | DEC-372 | owner analyst due before the first release candidate is named - inventory, mapping question, baseline delta and revision to Gate 1 |
| baseline-v08-tag | Stephen | DEC-380 | owner Stephen due the frozen candidate - tag baseline-v0.8-accepted at the commit that records this. spec-debt-DEC-379 stays open for ... |
| baseline-v09-tag | Stephen | DEC-383 | owner Stephen due the frozen candidate - tag baseline-v0.9-accepted at the commit that records this. spec-debt-DEC-382 stays open for ... |
| entitlement-issuer | Stephen | DEC-384 | owner Stephen due before a release that brings entitlement - the signing tool, the offline key and the fetch endpoint in CyberSkill's own ... |
| runner-host-spending | Stephen | DEC-384 | owner Stephen due before CyberSkill's own runner runs - the host it runs on, a spending approval (DEC-066) |
| ste-revision | analyst | DEC-410 | owner analyst due as the plan's section 8 orders, after Stephen answers its section 9 questions |
| c37-four-standards-text | analyst | DEC-411 | owner analyst due the STE revision's constitution group - C-37 states the four standards and the lows rule |
| kit-four-standards-setting | analyst | DEC-411 | owner analyst due after the first release |
| ste-dictionary-request | Stephen | DEC-412 | owner Stephen due before the STE word list is final - request the current ASD-STE100 issue from ASD |
| ste-product-text-revision | analyst | DEC-412 | owner analyst due after SDD is finished (DEC-407) |
| db1-9-admission-ended | implementer | DEC-416 | owner implementer due before the next Gate 2 candidate |
| c8-authority-first | implementer | DEC-416 | owner implementer due before the next Gate 2 candidate |
| l9-bound-upload-readback | implementer | DEC-417 | owner implementer due before the next Gate 2 candidate |
| baseline-v010-tag | Stephen | DEC-431 | owner Stephen due the frozen candidate - tag baseline-v0.10-accepted at the commit that records this. revision-agent-merge-path stays open ... |
| dec440-runner-workflows | analyst | DEC-440 | owner analyst due the T-RUN01-04 build - ask Stephen whether the runner's token keeps Workflows write |
| baseline-v011-tag | Stephen | DEC-509 | owner Stephen due after the pull request that carries this row merges - tag baseline-v0.11-accepted at its merge commit |
| P03-6 | not named in the token (read the row) | PRG-001 | (text before the token) (default profile) |
| README-licence | not named in the token (read the row) | PRG-001 | Bootstrap: open items seeded after Gate 1 (DEC-039) |
| P02-4-extra-seat | not named in the token (read the row) | PRG-001 | (text before the token) (taken up only when an engineer is named). Closed since the approved package: P02-1/3/4/5/7/8, P03-1/3/4/5, roster, custody |
| org-policy-settings-surface | not named in the token (read the row) | PRG-094 | (text before the token) (S edits of organization policy and A denials need a settings screen, U-04). caveat:PRG-040 closed by PRG-046 (coverage inventory page ... |
| sb-secret-key-revisit | not named in the token (read the row) | PRG-094 | (text before the token) (new sb_secret_ key rejected on the REST path 2026-10-02, legacy JWT keys in use; environment.md) |
| third-wave-impl | not named in the token (read the row) | PRG-146 | (text before the token) (implementation by the implementer under DEC-041 with a session authorization for app/ writes) |
| RW-POST-01 | not named in the token (read the row) | PRG-167 | Audit recorded and remediation planned: sdd/records/audit-2026-10-04-sdd-benchmark.md (REC-AUDIT-002, sha256 58c6d0ca6ab535f2...; maturity 3 ... |
| RW-OPT-01 | not named in the token (read the row) | PRG-167 | Audit recorded and remediation planned: sdd/records/audit-2026-10-04-sdd-benchmark.md (REC-AUDIT-002, sha256 58c6d0ca6ab535f2...; maturity 3 ... |
| cli-token-renewal-2027-01-02 | Stephen | PRG-174 | the CLI token renewal due 2027-01-02 (read PRG-174 and sdd/plan/ops/environment.md) |
| dependabot-major-prs | implementer | PRG-201 | files: .github/workflows/sdd-gate.yml, .github/dependabot.yml, sdd/tools/precheck.sh, .actrc, docs/guide/local-ci.md ... |
| kit-pilot | Stephen | PRG-247 | owner Stephen due 2026-10-30; LEGACY_TIP is still duplicated in sdd-gate.yml (comment says it must match sdd.toml); some tool messages ... |
| bugfix-signout-verify | Demo | PRG-267 | owner Demo due 2026-10-12 |
| cloud-secrets | Stephen | PRG-399 | owner Stephen due 2026-10-12 (remove the production connection string, service-role key and Supabase CLI token from the cloud environment ... |
| member-write-access | Stephen | PRG-547 | owner Stephen due when the code-owner rule is active and read back after the v0.8 Gate 1 (no member gets the Write role before then; Read ... |
| review-channel | Stephen | PRG-586 | owner Stephen due 2026-11-02 (monthly review): where C-36 review content lives for CyberOS's own gates, GUI review fields or GitHub ... |
| kit-channel-setup | Stephen (GitHub settings, guided one step at a time) | PRG-598 | owner Stephen (GitHub settings, guided one step at a time) due before kit-pilot: the private GitHub Packages entry published from cyberos ... |
| gam-npm-audit | Claude (implementer) with Stephen | PRG-605 | owner Claude (implementer) with Stephen due 2026-10-30: the gam advisories triaged once gam adopts the kit (kit-pilot), fixed or accepted ... |
| gam-repo-secrets | Stephen | PRG-730 | owner Stephen due with kit-pilot: gam's other repository secrets (HOMEBREW_GITHUB_TOKEN, TAURI_SIGNING_PRIVATE_KEY and its password) reach ... |
| ai-repo-move | Stephen | PRG-749 | Stephen creates the ai/ repository, moves the epic branches and pull requests and closes #272, #277, #284, #286 with a pointer to DEC-116 ... |
| kit-token-replace | Stephen | PRG-750 | owner Stephen, due before kit-pilot |
| audit4-deferred | Stephen (for the list) | PRG-761 | the DEC-124 deferrals (F-008, F-026, F-062, F-070 rest, F-078, F-079, F-081, F-084, F-086, F-095, F-096, F-107 to F-109, F-110), each ... |
| review4-ruleset-prt | Stephen (ruleset change, DEC-122 settings row first) | PRG-767 | a pull_request_target required check that runs the base branch's gate on the pull request's commits, owner Stephen (ruleset change ... |
| audit4-pr289 | Stephen | PRG-788 | PR #289 handled per DEC-116 (moved with ai-repo-move or closed with a pointer), owner Stephen, due before d117-write-readback |
| d130-residual | Stephen | PRG-791 | three accounts beyond zintaen and cyberskill-demo still hold push on cyberos (DattruongRyan1912 write, duc-minhpham and ... |
| storage-truncate-default | an analyst session | PRG-795 | the platform's TRUNCATE grant on storage.objects to anon and authenticated judged (revoke if the migration role may, or accept with the ... |
| replay-args-hash | an implementer session | PRG-809 | replay(p_request_id, operation, actor) answers a reused request id with the first response whatever the arguments (review 6130228167 low ... |
| pairing-rate-limit | an implementer session | PRG-809 | a per-source rate limit on the pairing route with a database-backed counter (review 6130228167 low 6), owner an implementer session, due ... |
| staging-leftover-objects | Stephen | PRG-814 | the six evidence objects earlier runs of review4_storage_read left on staging (bucket-test-lows N4), removable only through the Storage ... |
| denial-page-status | Claude (implementer) | PRG-1124 | owner Claude (implementer) due with #321 |
| review-evidence-comment-residual | Claude (implementer) | PRG-969 | owner Claude (implementer) due with the next .github/ pull request: drop residual (2) from review-evidence.yml's header, citing DEC-151 ... |
| licence-terms-u11 | Stephen | PRG-1126 | owner Stephen due before the first outside release |
| gitleaks-tar-test-flaky | Claude | PRG-1824 | owner Claude due monthly review 2026-12 |
| pr-template-v08 | Claude | PRG-1207 | owner Claude due next .github change (Demo approves) |
| plan02-operator-wiring | Stephen | PRG-1254 | owner Stephen due before T-PLAN02-09: env vars, alert channel, monitor, real-store check (runbook section 0) |
| dec178-status-text | Claude | PRG-1271 | owner Claude due monthly review: status.py rules text to name DEC-178 (#350 review L-13) |
| rv12-01 | Claude | PRG-1285 | owner Claude due next revision touching spec, ADR-009 or tasks |
| branch-delete-rev-v012 | Stephen | PRG-1289 | owner Stephen due now |
| zod-override-blob-check | Stephen | PRG-1297 | owner Stephen due before the next preview upload: one Blob upload on preview confirms @vercel/cli-config works with zod 4.6.7 |
| installer-trust-root | Stephen | PRG-1315 | owner Stephen due before the first outside release: the signer reaches the operator by another channel (T-DIST01-08, -12) |
| installer-release-version | Claude | PRG-1316 | owner Claude due with T-DIST01-05: compare the release version the database records once T-DIST01-05 writes it |
| ev-dist01-02 | Claude | PRG-1425 | owner Claude due T-DIST01-12 - the delivery instructions say to take guide/operator.md out of the archive first |
| gate-runs-metric | Stephen | PRG-1479 | owner Stephen due 2026-11-15 - gate runs per PR as a metric |
| p3-cosmetic | Claude | PRG-1541 | owner Claude due after the first Gate 2 - Specification label and empty task_ids line in the export summary |
| main-cutover | Stephen | PRG-1570 | owner Stephen due SETUP-01 |
| ds-redistribution-grant | Stephen | PRG-1587 | owner Stephen due before the first outside release - the @cyberskill/design grant covers redistribution inside SDD release archives (with ... |
| slice-image-build | Stephen | PRG-1605 | owner Stephen due step 6 - never built by the agent |
| pr427-provenance-rest | Claude | PRG-1611 | owner Claude due next candidate - provenance for resolutions, reviews, declarations; one read per page |
| demo-evidence-review | Demo | PRG-1730 | DEC-236 recorded and registered: evaluation option A (fix the 300 s fetch cutoff, new candidates, rerun under v0.1); Ollama swap and ... |
| demo-lmstudio-reattest | Demo | PRG-1730 | DEC-236 recorded and registered: evaluation option A (fix the 300 s fetch cutoff, new candidates, rerun under v0.1); Ollama swap and ... |
| release-notes-names | Stephen | PRG-1801 | owner Stephen due before the first non-candidate release - keep, or narrow tasks to ids too |
| sm-audit-gaps | Claude (analyst) | PRG-1810 | owner Claude (analyst) due before the next Gate 2 candidate |
| mig-0102-push | Stephen | PRG-1830 | owner Stephen due after this branch's PR merges - staging first, then pilot and main |
| h2-loaded-rows-check | Stephen | PRG-1830 | owner Stephen due before 0102 reaches a database with 0098 |
| profile-add-guide-line | Claude (implementer) | PRG-1876 | owner Claude (implementer) due before the release-candidate freeze - one line in docs/guide/operator.md section 9 |
| mig-0103-0108-push | Stephen | PRG-1896 | owner Stephen due before its Gate 2 - staging first |
| mig-0109-push | Stephen | PRG-1935 | owner Stephen due before the freeze tag - staging first |
| staging-econnreset | Claude | PRG-1948 | owner Claude due monthly review 2026-12 - whether the harness retries a dropped connection or the pool settings change |
| baseline-later-owners-sentence | Claude | PRG-1956 | owner Claude due the next baseline revision - reword it in the D-031 subsection |
| mig-0110-0111-push | Stephen | PRG-1970 | owner Stephen due before its Gate 2 - staging first |
| guide-cron-secret-linebreak | the agent | PRG-2006 | owner the agent due the next guide change - operator.md warns of it |
| guide-backup-parent-dir | the agent | PRG-2010 | owner the agent due the next guide change |
| dist01-ev7-01 | Claude | PRG-2112 | owner Claude due before sdd-v1.0.0 |
| dist01-ev7-02 | monthly review | PRG-2112 | owner monthly review due 2026-12 |
| dist01-ev7-03 | analyst | PRG-2112 | owner analyst due with the next coverage inventory |
| post-1-0-roadmap | Stephen | PRG-2125 | owner Stephen due after sdd-v1.0.0 - baseline revision for 1.1 BYOK, 1.2 plugin core with API/MCP, 1.3 macOS and iOS |
| deploy-on-merge | Stephen | PRG-2129 | owner Stephen due next session - the standing GOD authorization naming what deploys on merge and where (C-26) |
| paid-ai-cap | Stephen | PRG-2133 | owner Stephen due before the first cloud profile is enabled |
| sdd-slimming | agent | PRG-2135 | owner agent due before SETUP-01 - DEC-290, the storage location first |
| ux01-evidence-nb | Claude | PRG-2199 | owner Claude due monthly review 2026-12 - NB-1 to NB-4 |
| ux01-evidence-nb2 | Claude | PRG-2216 | owner Claude due monthly review 2026-12 - NB-5, NB-6 |
| pre-1-0-updates | Stephen | PRG-2239 | owner Stephen due before the frozen candidate - the updates he names |
| constitution-c21-c23-cloud | analyst | PRG-2242 | owner analyst due before any cloud profile or member key in CyberSkill's own installation - v0.22 keeps both off there until C-21 and C-23 ... |
| apps01-realauth | implementer with Stephen | PRG-2282 | owner implementer with Stephen due before T-APPS01-01 is reported complete - run the exchange against a throwaway local stack or staging ... |
| apps01-local-https | Stephen with implementer | PRG-2286 | owner Stephen with implementer due T-APPS01-04 - a local https app this Mac trusts |
| apps01-signin-recorded | Stephen | PRG-2287 | owner Stephen due before T-APPS01-01 is reported complete - after apps01-realauth, with T-APPS01-04 |
| apps01-row76-manual | Stephen | PRG-2291 | owner Stephen due T-APPS01-05 - the parts of row 76 listed in sdd/records/evidence/apps/README.md |
| apps01-signed-entitlements | Stephen with implementer | PRG-2295 | owner Stephen with implementer due T-APPS01-07 - run check_build on the first signed builds; widen only by a reviewed change |
| flaky-secret-scan-test | analyst | PRG-2301 | owner analyst due the frozen candidate - why that test fails when several sessions run the suite at once; a shared temporary path is ... |
| audit-shell-address-lead | Stephen | PRG-2313 | owner Stephen due T-APPS01-04 - check on a Mac |
| audit-hardening-notes | analyst | PRG-2314 | owner analyst due the 2026-12 monthly review - section 6 of the audit report, sorted into fix, restate or leave |
| mig-0122-0131-push | Stephen | PRG-2343 | owner Stephen due the Gate 2 delivery of SDD-TEAM-01 - no database has them; a read-only count of one- and two-person projects precedes ... |
| mig-0136-0137-push | Stephen | PRG-2617 | owner Stephen due before the first push to pilot or main, at the latest before the release candidate is frozen - each push under its own ... |
| push-guard-team-count | implementer | PRG-2400 | owner implementer due before the first push of 0122 to 0133 to pilot or main - the guard takes the count of plan section 21 first |
| keys-reset-serving-interval | analyst | PRG-2413 | owner analyst due the 2026-12 monthly review - a runbook step or a guard |
| export-deadline-test-load | implementer | PRG-2419 | owner implementer due the 2026-12 monthly review - make the test's margin independent of machine load |
| ver01-shell-part | analyst | PRG-2436 | owner analyst due the Gate 2 of SDD-APPS-01 - decided there |
| kit-name-delivery | implementer | PRG-2445 | owner implementer due before the frozen candidate - sdd/tools/templates/AGENTS.md and README.md still say Spec-Driven Development ... |
| counted-proof-decided | analyst | PRG-2505 | owner analyst due the monthly review - L-3, a decided version shows the run's newer proof, not its decision's (pre-existing, outside ... |
| team12-latest-version | analyst | PRG-2540 | owner analyst due the next revision - deviation (4), unless the verdict rules on it |
| ux-round | analyst | PRG-2560 | owner analyst due before the release candidate is frozen - the next revision states the audit's items |
| p2-draft-json | analyst | PRG-2561 | owner analyst due with ux-round |
| aiport01-pin-reconnect | implementer | PRG-2687 | owner implementer due the monthly review (DEC-155) - the harness's pin reconnects per refused rpc (released with an error); the connector ... |
| god02-mod01-merge-point | analyst session; Stephen decides if ADR-014 and ADR-016 do not settle it | PRG-2688 | owner analyst session; Stephen decides if ADR-014/ADR-016 do not settle it, due when impl/sdd-mod-01 merges into impl/sdd-god-02 - which ... |
| mod01-publish-event-grant | analyst | PRG-2705 | owner analyst; review round 2 next |
| god04a-r12-pairing-order | the next implementer touching pair_device | PRG-2823 | owner the next implementer touching pair_device due the monthly review (DEC-155) - no test pins that pair_device calls use_god_act before ... |
| pr-template-four-standards | implementer | PRG-2827 | owner implementer due with the next .github pull request - the PR template names the four standards (code owner's approval) |
| sm2-revision | analyst | PRG-2832 | owner analyst due before the Gate 2 candidates it touches - v0.26.8 |
| sm2-before-gate2 | analyst | PRG-2832 | owner analyst due each Gate 2 candidate - none open (DEC-408) |
| tool4-release-header | implementer | PRG-2839 | owner implementer due before SDD-KITOFF-01's Gate 2 - in the TOOL-9 [gate-change] PR (Demo's code-owner approval), two header lines: ... |
| kit-release-note-tool3 | analyst | PRG-2840 | owner analyst due the next kit release - the note says sdd-gate.yml warns "Kit turned on again" only after the template is written again |
| db1-10-views-flag | implementer | PRG-2907 | owner implementer due before the next Gate 2 candidate |
| deps-npm-held-2026-12 | implementer | PRG-2982 | owner implementer due next deps batch |
| e2e-base-7-fail-2026-12-07 | implementer | PRG-2987 | owner implementer due before the next Gate 2 candidate (41/41 at a074518b3, PRG-2696) |
| merge01-residual3-text | Stephen | PRG-3010 | owner Stephen due his next change under .github/workflows/ - DEC-440 makes Stephen commit and push each workflow change, so PR 2 does not ... |
| ci-speed-rust-tools | coordinator | PRG-3082 | owner coordinator due after PR 2 merges - measure the CI time, try Turbopack and oxlint |
| branch-rename-main | Stephen | PRG-3102 | readback:branch-rename-main owner Stephen due after T-MERGE01-12 merges - step 3, the rename on GitHub, read back by T-MERGE01-13 |
| agt01-inbox-setaside | analyst | PRG-3566 | owner analyst due with the Gate 2 of SDD-GOD-03 (DEC-507) |
| t12-workflow-commit | Stephen | PRG-3168 | owner: Stephen, due before merge (DEC-440); then T-MERGE01-13 |
| t12-dependabot | Stephen | PRG-3166 | owner: Stephen, due at step 3 (DEC-440) next: T-MERGE01-13, -14 |
| tls-control-timeout | the next implementer session | PRG-3201 | owner: the next implementer session, due: before the next staging suite run |
| status-multi-scope | implementer | PRG-3229 | owner implementer due the next sdd/tools pull request - status.py reads every scope: token of a verdict row |
| main-0169-probe | coordinator | PRG-3238 | owner: coordinator, due: before the main push of 0169 |
| agt01-gate2-known-gap | analyst | PRG-3577 | owner analyst due with the Gate 2 question of SDD-AGT-01 - name the gap against D-065 there if SDD-GOD-03 has not yet closed ... |
| governed-paths-catalog-wording | implementer | PRG-3311 | owner implementer due with the first code pull request after impl/v0276-build-2026-12-10 that changes governed_paths.py |
| merge01-v0281-build | implementer of SDD-MERGE-01, with Stephen for his settings | PRG-3316 | owner implementer of SDD-MERGE-01, with Stephen for his settings, due before the Gate 2 of SDD-MERGE-01 part 2 - T-MERGE01-15 to ... |
| release-splits-candidate-run | Stephen (tag) and implementer (read back) | PRG-3324 | owner Stephen (tag) and implementer (read back) due before the next kit or SDD release tag - a candidate tag run proves the six-job flow ... |
| dotgithub-squash-20-22-24 | analyst | PRG-3409 | owner analyst due the next monthly review |
| dotgithub-unattributed-approval | Stephen (decides), analyst (records) | PRG-3410 | owner Stephen (decides), analyst (records) due before the next Gate 2 candidate |
| dotgithub-readme-codeowners | analyst (prepares), Stephen (commits) | PRG-3423 | owner analyst (prepares), Stephen (commits) due before the next Gate 2 candidate |
| rule-insights-2026-12-15 | Stephen | PRG-3432 | readback:rule-insights-2026-12-15 owner Stephen due 2026-12-15 |
| merge01-16-q6-bypass | Stephen | PRG-3453 | readback:merge01-16-q6-bypass owner Stephen due after this pull request merges |
| rev029-bypass-24409527 | Stephen | PRG-3466 | readback:rev029-bypass-24409527 owner Stephen due before the v0.29 grant row |
| app-permissions-review | Stephen | PRG-3494 | owner Stephen due with the next revision of SDD-MERGE-01 |
| rev029-q31-act | Stephen | PRG-3514 | readback:rev029-q31-act owner Stephen due before T-MERGE01-18 |
| dec-business-review | Stephen | DEC-512 | owner Stephen due before Gate 2 of SDD-GOD-03 - he checks every DEC against sdd/plan/ops/decisions-business-summary.md (new at 233d29388) |
| state02-approval-replay-reading | analyst | PRG-3635 | owner analyst due before the Gate 2 of SDD-STATE-02 (new at 233d29388) |
| ent01-03-files-conflict | analyst | PRG-3715 | owner analyst due before the Gate 2 of SDD-ENT-01 - task text vs Files list (new at 233d29388) |
| ent01-row-trigger-writer | analyst | PRG-3728 | owner analyst due before the Gate 2 of SDD-ENT-01 - add the kind to ADR-014 points 1 and 4 (new at 233d29388) |
| merge01-20-workflow-commit | Stephen | PRG-3763 | owner Stephen due T-MERGE01-22 (new at 233d29388) |

Counts of other items by owner (rule: an owner cell that starts with Stephen counts as Stephen; else one that names the analyst counts as analyst; else one that names the implementer, the agent or Claude counts as implementer or agent; the rest count as other or not named): Stephen 68, analyst 46, implementer or agent 41, other or not named 14 (169 items at 233d29388)
