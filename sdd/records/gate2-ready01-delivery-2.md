# First Gate 2 — delivery manifest, second (T-READY01-01)

Written once by the implementer session of T-READY01-01 (Claude, coding agent), 2026-11-02, in the format of gate2-record-and-review.md §1; never edited. It supersedes `gate2-ready01-delivery.md` (digest 231acddf01ce4336783855faf7c568025ee29a427e436d19939530cc5a97585e), which named revision v0.12; DEC-205 approved v0.13, so a verdict on the first would be refused (AC-14). Only the governing-revision line changes: the delivered commit, tasks, reports and evidence are the same. Delivery digest (SHA-256 of the bytes between the markers): `38f32ac0bca71d2a693467f100e667852c3c22f009c5c36af28aef255b2398ba`. Verify it with the command in gate2-record-and-review.md §1.

<!-- BEGIN DELIVERY MANIFEST -->
package:            SDD-GUI-01, SDD-GUI-02, SDD-GUI-03, SDD-GUI-04, SDD-PORT-01 (without T-PORT01-03, DEC-118), SDD-ADAPT-01, SDD-AI-PORT-01 (T-AIPORT01-01 only, DEC-203), SDD-PILOT-01 (DEC-161), SDD-GOD-01, SDD-SEC-01, SDD-EVID-01, SDD-QUAL-01 (DEC-196) — T-READY01-01, the first Gate 2
governing revision: DEC-205 246d2d187dff8bafbb779b9bae21fc23827e6eb5 (v0.13) judges every task (DEC-199: the current approved revision; v0.13 restates v0.12 for this scope)
approved revision:  DEC-039 2da52a92c9752b664914cf73778e081b68b7cdf9 — authorizing Gate 1 of: T-GUI01-01, T-GUI01-02, T-GUI01-03, T-GUI01-04, T-GUI02-01, T-GUI02-02, T-GUI02-03, T-GUI02-04, T-GUI03-01, T-GUI03-02, T-GUI03-03, T-GUI03-04, T-GUI03-05, T-PORT01-01, T-PORT01-02, T-PORT01-04
approved revision:  DEC-051 a04a9795a4bc3dd418a04acb0d3170a16d79e1d1 — authorizing Gate 1 of: T-GOD-01, T-GOD-02a
approved revision:  DEC-061 4d33b5309ba387722506f9a2594097ead1c70117 — authorizing Gate 1 of: T-GUI01-05, T-GUI04-01, T-GUI04-02, T-GUI04-03, T-GUI04-04, T-GOD-02b
approved revision:  DEC-063 4d33b5309ba387722506f9a2594097ead1c70117 — authorizing Gate 1 of: T-ADAPT01-01, T-ADAPT01-02, T-ADAPT01-03, T-ADAPT01-04, T-AIPORT01-01, T-AIPORT01-02, T-AIPORT01-03, T-AIPORT01-04
approved revision:  DEC-075 8b8f8de8e3618ee8638fa0e8b1e4a49f2146c1bd — authorizing Gate 1 of: T-SEC01-01, T-SEC01-02, T-SEC01-03, T-SEC01-04, T-SEC01-05, T-EVID01-01, T-EVID01-02, T-EVID01-03, T-EVID01-04, T-EVID01-05, T-QUAL01-01, T-QUAL01-02, T-QUAL01-03, T-QUAL01-04, T-QUAL01-05
approved revision:  DEC-149 a13fd967a30411230d3bea972b9cb2f1fd66fe3a — authorizing Gate 1 of: T-QUAL01-06
approved revision:  DEC-156 7d66c364247ff4053a421781496c4e75ecc20f21 — authorizing Gate 1 of: T-PILOT01-01, T-PILOT01-02, T-PILOT01-03, T-PILOT01-04, T-PILOT01-05, T-PILOT01-06, T-PILOT01-07, T-PILOT01-08, T-PILOT01-09, T-PILOT01-10
approved revision:  DR-02 lines, completed under a later revision: T-QUAL01-06 v0.11 DEC-172 b2001c5cfd799b3bc693e2310764e2dc4637dcba; T-PILOT01-10 v0.12 DEC-180 ef1722a7d2c1215abf018820ae602317807ddab4
delivered commit:   3a378eed33cba129c045042458820b954b64a42e (impl/first-wave, merge of PR #414; app tree 090c16baa36c9b42cf798fdaddbd814c113f7cff) — every task commit below is an ancestor of it
tasks:              T-GUI01-01 · commit 98848a41c0390c76f19b9a52da30984e37b62de6 + ee00d093865fec1205ccd562e9e3b9f44a740350 · completion row PRG-054 · binding row PRG-184
tasks:              T-GUI01-02 · commit fe0947e78a7afb723c5df687f7888683490d4070 · completion row PRG-011 · binding row PRG-184
tasks:              T-GUI01-03 · commit 3d263e0edd2194eae2fcbe5bc6b7ae41c303bf89 · completion row PRG-009 · binding row PRG-184
tasks:              T-GUI01-04 · commit fe0947e78a7afb723c5df687f7888683490d4070 · completion row PRG-014 · binding row PRG-184
tasks:              T-GUI01-05 · commit 2e6c9e26e497e97c3bf8152fb04142fd7d00daf2 · completion row PRG-116 · binding row PRG-184
tasks:              T-GUI02-01 · commit 8a090baa311238f47aa01738a63f18ca2c7d7e4f · completion row PRG-017 · binding row PRG-184
tasks:              T-GUI02-02 · commit 0d0ff8a8b529ed1c15df8e62a9847582eee5e5fa · completion row PRG-020 · binding row PRG-184
tasks:              T-GUI02-03 · commit fa5c9f7e9d3b70d3244d4ec1ffcfd45c4e256931 · completion row PRG-045 · binding row PRG-184
tasks:              T-GUI02-04 · commit 0d0ff8a8b529ed1c15df8e62a9847582eee5e5fa · completion row PRG-021 · binding row PRG-184
tasks:              T-GUI03-01 · commit cc27d437c776495b450c92a2be94d84566490919 · completion row PRG-024 · binding row PRG-184
tasks:              T-GUI03-02 · commit cc27d437c776495b450c92a2be94d84566490919 · completion row PRG-025 · binding row PRG-184
tasks:              T-GUI03-03 · commit cc27d437c776495b450c92a2be94d84566490919 · completion row PRG-026 · binding row PRG-184
tasks:              T-GUI03-04 · commit 98848a41c0390c76f19b9a52da30984e37b62de6 · completion row PRG-037 · binding row PRG-184
tasks:              T-GUI03-05 · commit 9538f08b7629f3a29eec07104628aa0f57067736 · completion row PRG-029 · binding row PRG-184
tasks:              T-GUI04-01 · commit b1636db8c002fdff82847a610a356db6437817ed + d3d2a39fb46c59ffc5a5d57226b7a9cf11a0541d · completion row PRG-121 · binding row PRG-184
tasks:              T-GUI04-02 · commit ab76d93b7d7944ac6358c2e8977ee3f32823708b · completion row PRG-126 · binding row PRG-184
tasks:              T-GUI04-03 · commit ad651c8938acd7958918954b4bfcdb3d3cd19f58 · completion row PRG-130 · binding row PRG-184
tasks:              T-GUI04-04 · commit 6a89b9c11c899ae2fab6e8820f813a5780c5c473 · completion row PRG-139 · binding row PRG-184
tasks:              T-PORT01-01 · commit 9538f08b7629f3a29eec07104628aa0f57067736 · completion row PRG-030 · binding row PRG-184
tasks:              T-PORT01-02 · commit 9538f08b7629f3a29eec07104628aa0f57067736 · completion row PRG-031 · binding row PRG-184
tasks:              T-PORT01-04 · commit 9538f08b7629f3a29eec07104628aa0f57067736 · completion row PRG-032 · binding row PRG-184
tasks:              T-ADAPT01-01 · commit 679335fba5af66de6b91bfaf6ec632ed03c59b50 · completion row PRG-149 · binding row PRG-184
tasks:              T-ADAPT01-02 · commit 131b55fbc056138ce54026760d57d9235f17a9f5 · completion row PRG-150 · binding row PRG-184
tasks:              T-ADAPT01-03 · commit 1d6ef694f86a7b839ddc6eb328918d48e2858491 · completion row PRG-154 · binding row PRG-184
tasks:              T-ADAPT01-04 · commit 0c039713b743782346dcedd55919fec07c64a3f1 · completion row PRG-155 · binding row PRG-184
tasks:              T-AIPORT01-01 · commit ea250a7ac57303868c421d2a909eb65795811003 · completion row PRG-161 · binding row PRG-184
tasks:              T-PILOT01-01 · commit 93b742cb0fc39fe68b67ff993db5273fed16c0af + efee5bf4a830be61c681521bf3f28e54d74c86e4 · completion row PRG-1048 · binding row PRG-1057, PRG-1486
tasks:              T-PILOT01-02 · commit fc127f8b49428d52ef4dde6df293b641c488029b · completion row PRG-1049 · binding row PRG-1058, PRG-1486
tasks:              T-PILOT01-03 · commit ddd52c88dfc64a4f8b26f2ed9b3b79edcf06c47b · completion row PRG-1050 · binding row PRG-1059, PRG-1486
tasks:              T-PILOT01-04 · commit 6e3758e2290412a20935ecdabc35e971bd364931 · completion row PRG-1051 · binding row PRG-1060, PRG-1486
tasks:              T-PILOT01-05 · commit 80f99abdb7e7a18d690fcd08b11234ea9638410c · completion row PRG-1052 · binding row PRG-1061, PRG-1486
tasks:              T-PILOT01-06 · commit 8a48112cb9880bca474828a7be66ecf6a69246ac · completion row PRG-1053 · binding row PRG-1062, PRG-1486
tasks:              T-PILOT01-07 · commit 4bba9fee9a004a5f44f7252f11cac0b13c333503 · completion row PRG-1054 · binding row PRG-1063, PRG-1486
tasks:              T-PILOT01-08 · commit 3349c0c4232353cb076c88cc92f05fcfe9894d48 · completion row PRG-1055 · binding row PRG-1064, PRG-1486
tasks:              T-PILOT01-09 · commit 0e4a2fd75cf3a817191960d143e4a9fa236f28ea · completion row PRG-1056 · binding row PRG-1065, PRG-1486
tasks:              T-PILOT01-10 · commit 4a4d95a0217feea13863c55367757e16bbcb5cf9 · completion row PRG-1510 · binding row PRG-1511
tasks:              T-GOD-01 · commit 1dd3922b7db98fd1de47ea4f3ca272d929955214 · completion row PRG-084 · binding row PRG-184
tasks:              T-GOD-02a · commit c0ea8496ec1d44d069c4c8eea03a9b1b941a19fd · completion row PRG-110 · binding row PRG-184
tasks:              T-GOD-02b · commit 31eb1303a07ca99a13105bcb0e861d47aa47da99 · completion row PRG-134 · binding row PRG-184
tasks:              T-SEC01-01 · commit 5a993e7682e1019ce27d60dc43c785d8211fc49a · completion row PRG-255 · binding row PRG-268
tasks:              T-SEC01-02 · commit 64a2598670831e05e682e343364f8d93e01e620d · completion row PRG-256 · binding row PRG-268
tasks:              T-SEC01-03 · commit 2614c6c33512928702b7e117ebde720b2bb98470 · completion row PRG-257 · binding row PRG-269
tasks:              T-SEC01-04 · commit 4095908c6e3666c4136e51b882ec38d057db5209 · completion row PRG-253 · binding row PRG-268
tasks:              T-SEC01-05 · commit 549cb8553da7a793c5cfcef4f1e5c0dddd649ac3 · completion row PRG-254 · binding row PRG-268
tasks:              T-EVID01-01 · commit 87906637d710965e2cfaf693d1a88da1bd40102e · completion row PRG-259 · binding row PRG-269
tasks:              T-EVID01-02 · commit 873cc89ed66f744e87b95ec4b92918e514a4490e · completion row PRG-261 · binding row PRG-269
tasks:              T-EVID01-03 · commit 07d149326866b8d90c3b2f4d5deda17f9b3087c8 · completion row PRG-258 · binding row PRG-269
tasks:              T-EVID01-04 · commit ca748eefa0a980821732a020c9ad4595ba4bc62e · completion row PRG-262 · binding row PRG-270
tasks:              T-EVID01-05 · commit 7002428416bb53d81d9095168472b2a95951b870 · completion row PRG-260 · binding row PRG-269
tasks:              T-QUAL01-01 · commit aaef69de65d0124ac013ce0cc189c230763554cc · completion row PRG-263 · binding row PRG-270
tasks:              T-QUAL01-02 · commit 26ad81dfcab2fe1f84b495c83e3e4e0d9313b2e7 · completion row PRG-264 · binding row PRG-270
tasks:              T-QUAL01-03 · commit 82d1d8e1eeef95862f864acc4e3c01b4cd07a1e3 · completion row PRG-252 · binding row PRG-268
tasks:              T-QUAL01-04 · commit 013932660739f3d5008f63f647c37945c4a8bd5f · completion row PRG-266 · binding row PRG-270
tasks:              T-QUAL01-05 · commit 823443b6e6d8742b824d532bcc5235c77dfe4cf7 · completion row PRG-265 · binding row PRG-270
tasks:              T-QUAL01-06 · commit 89f6848625cfe1fd9c6352d2f5f1437d1e4eeb36 · completion row PRG-1270 · binding row PRG-1271
delivered, not judged here: T-AIPORT01-02 · commit 19287166a409adec71d6dad3a5368a6c3ae42352 + ff9a3e74b2cb73c2188e96a820e892bd9587fe70 · completion row PRG-347, PRG-383 · binding row PRG-348, PRG-384 — later Gate 2 with AC-27 (DEC-195, DEC-203)
delivered, not judged here: T-AIPORT01-03 · commit 4950e6c44d0e8c40b29bfc8f12592860c53ca1fc + cf4647a800d7133998e9d58006388284d93bf3a7 + ede3bb0473fbc846e1c85d44ca61e099f9cbdd9c · completion row PRG-350, PRG-360, PRG-370 · binding row PRG-351, PRG-361, PRG-371 — later Gate 2 with AC-27 (DEC-195, DEC-203)
delivered, not judged here: T-AIPORT01-04 · commit 6d109f8958ef42417f863975b2d212b84aca4e27 · completion row PRG-352 · binding row PRG-353 — later Gate 2 with AC-27 (DEC-195, DEC-203)
CI reports:         3fcaf8b35d532e0cbcd0e0fb392871c03c69fbed (push run 41353954727; app tree identical to the delivered commit) · report-sha256:ef2068a8e02e05e9b2bb41210bb415fe59573e7f93dee6f8b6fac188f06ac76f · 1306/1296/0 · PRG-1517
staging reports:    3a378eed33cba129c045042458820b954b64a42e · report-sha256:a7de1d7d942c3cb931073433b3061dbb93d67deedb9bbd837cc13c072973f4be · 1306 tests, 1272 passed, 0 failed, 34 skipped · PRG-1515
e2e reports:        3a378eed33cba129c045042458820b954b64a42e · staging mode · 16/16, 31 screenshots, a11y 0 violations, focus 28/28 · SHA256SUMS sha256:2fee4694465c1a549a97e15fee12514e8e74bf18d7dcc15355eeae344fdd4191 · PRG-1516
manual evidence:    AC-01 two-member walk-through on cyberos-gate2 · PRG-1529 · sdd/records/evidence/ops/walkthrough-ac01-2026-11-02/ ; AC-26 handoff run · PRG-1525 · evidence/ops/ac26-handoff-2026-11-02/ ; AC-56 pilot preview run at 6387c0b3 (same app tree) · PRG-1509, PRG-1511
migrations:         0001–0097 (97 files, last 0097_journey_lows.sql) · staging 0089–0097 PRG-1498, check PRG-1499 · pilot PRG-1506 · main 0001–0088 (PRG-1221), 0089–0097 not pushed (main-0089-0097)
outside this verdict: code of T-PORT01-03 (0093, DEC-118), T-PLAN02-05/06/08 (0089–0092), T-DIST01 (0094–0096), T-PLAN03, T-SOURCE01-01/02 is present in the delivered commit and is not accepted by this verdict
generated scope:    not applicable · coverage inventory v1 sdd/records/coverage-inventory-v1.md sha256:ad9bffbfeaaeb47090a074a972bbf309c9eb50d26c41bfa3f1b7ce151d985d7c (DEC-200)
known limits:       AC-23 judged on its reading part (DEC-197); storage origin sends no nosniff (DEC-201); Cursor handoff pairs unverified (AC-26)
open findings:      wt-seed-emails, wt-signout-reason, wt-time-zone, wt-unit-path (DEC-202; fixed after this Gate 2 unless the evidence review calls one blocking)
GOD overrides:      none (no GOD holder; DEC-051)
<!-- END DELIVERY MANIFEST -->

## Annex — per criterion (outside the digest; Demo's input for "sections cited", not an assessment)

Criteria of v0.12 decided here: AC-01–05, 07–18, 22–26, 28–31, 34–42, 44–56. Out: AC-06 and AC-27 (DEC-195), AC-43 reserved, AC-19/20 test parts in T-READY01-02. Test files: T = the AC tag is in a test title, C = only in a comment. Every automated file below ran in the three reports above.

| AC | Deciding check (plan §6, abbreviated) | Tests and evidence |
|---|---|---|
| 01 | Two admitted humans complete the whole GUI loop; new sessions recover records/actor history | **No test tag.** Evidence is manual: walk-through on cyberos-gate2, PRG-1529 (sdd/records/evidence/ops/walkthrough-ac01-2026-11-02/), DEC-198; findings W1–W4, DEC-202 |
| 02 | GUI/API/attachment denials for unadmitted and cross-project users; unadmitted reads 0 rows of org policy/profile catalog; valid Google sign-in | T: tests/audit4_maintenance.test.ts, tests/drafts.test.ts, tests/readpaths.test.ts. C: tests/audit4_export_log.test.ts, tests/audit4_gates.test.ts, tests/audit4_reads.test.ts, tests/replay_scope.test.ts |
| 03 | Role matrix: admission, appointment, member management, removal, reassignment; attribution intact | C only: tests/membership.test.ts (header "T-GUI01-02 deciding evidence: AC-03"), tests/api/admin.test.ts, tests/audit4_history.test.ts |
| 04 | Guided flow one question at a time; persisted answers/assumptions; AI text draft-only | C only: tests/discovery.test.ts (header "T-GUI02-01 deciding evidence: AC-04") |
| 05 | Captured outbound requests contain only current work and selected authorized references | T: tests/context_allowance.test.ts. C: tests/eval_harness.test.ts, tests/ui/client_fetch.test.ts |
| 07 | Parallel-call, retry, cap-exhaustion; cost-0 job settles at estimate (DEC-128); manual continuity during outage | T: tests/context_allowance.test.ts. C: tests/audit4_settlement.test.ts, tests/connector.test.ts, tests/ui/ai_paused.test.ts |
| 08 | Race two saves and a stale AI proposal; both contributions recoverable | T: tests/drafts.test.ts |
| 09 | Approver/non-approver and stale-subject tests; immutable Gate 1 actor/time/subject | T: tests/gate1.test.ts, tests/gate_overrides.test.ts. C: tests/audit4_gates.test.ts |
| 10 | Gate 1/2 contribution cases; second-member exact review or GOD override on same digest | T: tests/gate1.test.ts, tests/gate2.test.ts, tests/gate2_overrides.test.ts, tests/gate_overrides.test.ts. C: tests/audit4_gates.test.ts |
| 11 | Edit one approved word → new unapproved revision; old verdict unchanged | T: tests/gate1.test.ts |
| 12 | Identified export compared with approved source; altered external copy leaves record unchanged | T: tests/exports.test.ts |
| 13 | Replacement draft while approval active; pause/resume changes authorization only | T: tests/gate1.test.ts |
| 14 | Approve replacement; old-only acceptance rejected; history intact | T: tests/deliveries.test.ts, tests/gate1.test.ts, tests/gate2.test.ts. C: tests/audit4_out_of_date.test.ts |
| 15 | Submission with exact versions, evidence, bytes, separate declarations; attachment evidence needs performer/time/digest (DEC-127, 0052) | T: tests/deliveries.test.ts. C: tests/api/attachments.test.ts, tests/attachments.test.ts |
| 16 | Removed evidence, mismatch, failed criterion, blocking finding each block Gate 2; only waiver a GOD override | T: tests/assessments.test.ts, tests/gate2.test.ts, tests/gate2_overrides.test.ts. C: tests/api/gate2_overrides.test.ts |
| 17 | Green report/progress/code cannot accept; only an eligible verdict does; non-owner cannot add a version (DEC-137) | T: tests/gate2.test.ts |
| 18 | Race Gate 2 with reassignment, replacement approval, retries; ordered unique decisions | T: tests/gate1.test.ts, tests/gate2.test.ts, tests/gate2_overrides.test.ts, tests/gate_overrides.test.ts. C: tests/ui/gate2_stale.test.ts |
| 22 | Toolkits and AI disabled; complete native policy, trace, gates, archive, manual work | T: tests/ac22_native_loop.test.ts. C: tests/logical_export.test.ts |
| 23 | Bundle/archive read with generic tools; bytes, IDs, history, missing-object report (**reading part only, DEC-197**) | T: tests/exports.test.ts. C: tests/ui/export_summary.test.ts. Also tagged but **out of scope**: tests/recovery_import.test.ts and tests/api/recovery_import.test.ts (forged-authority part, T-PORT01-03) |
| 24 | Four toggle combinations; missing/incompatible tool; disable in flight; core unchanged | T: tests/adapter_toggles.test.ts. C: tests/ac22_native_loop.test.ts |
| 25 | Fixture-compare both projections; loss reports; external mutations cannot alter approvals | T: tests/adapters/openspec.test.ts, tests/adapters/speckit.test.ts, tests/projections.test.ts |
| 26 | Same task continued between agents; patch, IDs, findings, evidence preserved; unavailable combos marked unverified | T: tests/handoffs.test.ts. Manual run on the candidate: PRG-1525 (evidence/ops/ac26-handoff-2026-11-02/comparison.md; Cursor pairs unverified) |
| 28 | Unknown version/field, conflict, interrupted migration and retry fixtures | T: tests/adapter_migrations.test.ts |
| 29 | Traverse policy/ADR → criterion → task → check → run → delivery; stale/missing coverage blocks; scope tests 0077–0082 | T: tests/exports.test.ts, tests/ui/scope_blockers.test.ts. C: tests/ui/trace_view.test.ts |
| 30 | Target, accepted, deployed shown independently; cannot forge accepted capability | T: tests/capabilities.test.ts |
| 31 | Coverage inventory and governing inputs inspected; proof-slice boundaries approved before dependent work | T: tests/api/coverage.test.ts, tests/source.test.ts |
| 34 | GOD holder records an override; shown on revision, package, delivery, project home with full detail and count | T: tests/gate2_overrides.test.ts, tests/gate_overrides.test.ts, tests/god.test.ts |
| 35 | Override attempts by non-holder, service/anon, mismatched digest, integrity rule refused; revocation keeps overrides | T: tests/god.test.ts |
| 36 | Resume view per REQ-J01-04 for two members across two projects; own items only; no state change | T: tests/api/admin.test.ts, tests/resume.test.ts. C: tests/audit4_gates.test.ts, tests/audit4_out_of_date.test.ts, tests/complete_queues.test.ts |
| 37 | Set-Cookie HttpOnly/SameSite=Lax/Secure; 7-day idle refused; removed member denied next request | T: tests/api/cookies.test.ts, tests/api/session.test.ts. C: tests/api/origin.test.ts |
| 38 | Header test per route class: CSP, nosniff, Referrer-Policy, HSTS on deployed origins; smoke under CSP with no violation | T: tests/api/headers.test.ts. C: e2e/csp-guard.selftest.spec.ts, e2e/csp-guard.ts, e2e/fixtures.ts. Known limit: storage-origin nosniff accepted, DEC-201 |
| 39 | Catalog sweep: every PUBLIC/anon/authenticated privilege declared in app/tests/privilege-catalog.ts; seeded grant fails; `set role` only in asRole | T: tests/privileges.test.ts. C: tests/privilege-catalog.ts |
| 40 | Non-localhost DB connections use verified TLS; disabled/unverifiable fails | T: tests/tls.test.ts. C: tests/db.ts |
| 41 | Assessment refused for contributor/submitter/approver/other/non-member; reviewer's recorded and versioned; finding rules | T: tests/api/assessments.test.ts, tests/assessments.test.ts. C: tests/audit4_evidence_reviewer.test.ts, e2e/j05.smoke.spec.ts and 9 others |
| 42 | Gate 2 generated-scope condition: refusals, acceptance with matching proof; "not applicable" needs inventory version; GOD override on C-12 | T: tests/api/gate2.test.ts, tests/gate2.test.ts, tests/gate2_overrides.test.ts. C: tests/api/gate2_overrides.test.ts, tests/capabilities.test.ts, tests/api/capabilities.test.ts, tests/handoffs.test.ts, e2e/j05.smoke.spec.ts. Statement for this Gate 2: **not applicable** with sdd/records/coverage-inventory-v1.md SHA-256 (DEC-200) |
| 44 | Connector shape and 0033 tests: drop/type-change/extra field → invalid_output, nothing stored; 0035: member source "ai" refused | **No AC-44 tag anywhere.** By content (migration 0033/0035 references): tests/proposal_shape.test.ts, tests/api/member_source.test.ts, tests/connector_client.test.ts, tests/discovery.test.ts |
| 45 | Playwright a11y scan on every screenshot state; focus after refresh checked; seeded body-focus case fails | e2e files (C or multi-line titles): e2e/fixtures.ts, e2e/support/evidence-reporter.ts, e2e/a11y.ts, e2e/a11y.selftest.spec.ts, e2e/j01–j05.smoke.spec.ts. C: tests/ui/a11y_announce.test.ts, tests/ui/a11y_rereview.test.ts, tests/ui/a11y_review_fixes.test.ts. Run on the candidate: PRG-1516 (16/16, 0 violations, 28/28 focus; evidence/e2e/3a378eed…/SHA256SUMS 2fee4694…) |
| 46 | Pairing tests 0065/0072: code format, malformed not counted, used refused, guesses never block, lockout after 1000/10 min | T: tests/audit4_pairing.test.ts. Plan also names tests/review4_pairing.test.ts and tests/api/audit4_pairing.test.ts (exist, no tag). The plan row itself says the expired-code test "is still to be written" |
| 47 | Resume-view queues 0084 | T: tests/complete_queues.test.ts, tests/ui/home_queues.test.ts |
| 48 | Discovery history 0085 | T: tests/discovery.test.ts, tests/ui/discovery_history.test.ts |
| 49 | Revision form from draft | T: tests/ui/package_from_draft.test.ts. C: e2e/j03.smoke.spec.ts |
| 50 | Findings converge 0083; Gate rationale | T: tests/api/findings_converge.test.ts |
| 51 | sdd-result.json import | T: tests/result_file.test.ts |
| 52 | Attachments via expiring signed link; non-member refused; reviewer sees attachments; real staging bucket check | C only: tests/api/attachments.test.ts (comment "T-PILOT01-06 (AC-52 …)"). The real-bucket check needs its own row (not traced here) |
| 53 | Zip downloads match JSON form | T: tests/api/zip_downloads.test.ts |
| 54 | Trace view | T: tests/ui/trace_view.test.ts |
| 55 | Plain language scan and refusal module | T: tests/ui/plain_language.test.ts. C: tests/ui/client_fetch.test.ts, tests/ui/compose_outcome.test.ts, tests/ui/draft_save.test.ts, tests/ui/gate2_stale.test.ts, tests/ui/section13_states.test.ts |
| 56 | Pilot members complete a change on the deployed preview (manual) | **No test (manual by design).** PRG-1509 (cyberos-preview at 6387c0b3, pilot at 0097; evidence/ops/pilot-ac56-2026-11-02). Note: 6387c0b3 is the deployed commit, not the candidate 3a378eed |

Notes for the reviewer:
- AC-44 has no AC tag; its tests are mapped by their 0033/0035 content. AC-03, AC-04 and AC-52 are tagged only in comments.
- Plan v0.13 row 46 now names the expired-code test, tests/audit4_pairing.test.ts "AC-46 a code past its 10 minutes is refused" (EV1-05, DEC-205).
- Caveats from early completions (real provider, branch races, bucket, org-policy surface): the staging suite and e2e above ran them on staging; org-policy-settings-surface stays open.
- Demo's overdue p3-screenshot-review can use the 31 screenshots of the e2e run on the candidate.
