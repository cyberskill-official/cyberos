# Gate 2 for T-PORT01-03 — delivery manifest, sdd-v1.0.0-candidate.3 (DEC-244, DEC-271)

Written once by the analyst session of 2026-11-13 (Claude), from the records only, in the format of gate2-record-and-review.md §1 with gate2-candidate3-delivery.md (accepted in DEC-270) as the worked example; never edited (a changed delivery is a new manifest, AC-17). It replaces the prepared, unsubmitted gate2-port01-03-delivery.md of 2026-11-03, whose gaps are closed here: Gate 1 by DEC-244, the delivered commit by DEC-271. Delivery digest: computed with the command in gate2-record-and-review.md §1 and stated in the row that records this manifest.

<!-- BEGIN DELIVERY MANIFEST -->
package:            SDD-PORT-01 — T-PORT01-03 only (trusted recovery import, migration 0093); outside the first Gate 2 (DEC-118, DEC-197), added to the authorized work by DEC-244, judged on the frozen candidate (DEC-244, DEC-271)
governing revision: DEC-265 d00a56183d08cf9a2540d330cbb8e0dc4fc6b1ba (v0.17) judges the task (DEC-199: the current approved revision; between acd247ff and d00a5618 no line naming T-PORT01-03, AC-23, REQ-EXP-02 to -05 or recovery import changed)
approved revision:  DEC-244 acd247ffc8a456aa8aceb4c3ecaf94af97a99b2f — authorizing Gate 1 of: T-PORT01-03 (scope widening of SDD-PORT-01; deviation recorded there: the implementation b33fd5da preceded the authorization)
delivered commit:   02ccd18532667c57cee9bb0f85fa7b77fa7efd4d (impl/first-wave, merge of PR #540, tag sdd-v1.0.0-candidate.3; release run 43370663658 built, signed and verified, PRG-2036; app tree 1d731d0f17ae704d63743858685ac628e0bcef69) — every commit below is an ancestor of it, checked with git merge-base --is-ancestor
tasks:              T-PORT01-03 · commit b33fd5da5a09221a29a32458c25a7044517defdd + c22d130f7b92a8e99e5a827e9005f9f0a8b16bf8 · completion row PRG-1300 (PR #363; reviews 6446387074, 6446637307, 6446725506) · binding row PRG-1301 (PR #363 merge 90f0a1b6)
follow-up commits:  T-PORT01-03 · 746d4e86a4f576cbdb3fbbd3c67e49c456bed1ff + 56476dfbe48cf9d78e81543e84fd0364a3c38888 (0097: a non-object record file and an impossible or malformed history time answer 422; pr363 L6, L3) · rows PRG-1451, PRG-1453
CI reports:         90f0a1b6679e5b3b0429f322592f396980e32003 (push run 40536478541, PR #363 merge) · report-sha256:fe2e89177e3dc8dd2de369e80f70d3f29c6ea52b1c10f3b91a4279d23dc4df47 · 1026/1017/0 · PRG-1301
CI reports:         fd9bd3eaed3194b8beb2a0a9548f3d3fa3c1ebc8 (push run 43354849616; app tree 1d731d0f, identical to the delivered commit's; the delivered commit's own push run uploaded no report, records only) · report-sha256:1636291bcef203c3543307369ddd8e617f3c70b59aeb7b025044b44b8d696dd8 · 1701/1687/0 · PRG-2041
staging reports:    18bc86c135be275bb2643168ebc6f684105f61c5 (staging at 0111; its app tree differs from the delivered one only by drill-d1: app/installer and app/tests/installer, app/README.md) · report-sha256:f44126d628e96044292fe8390a2f143dd8a9c8bb25cda94103b8bad187d8a85f · 1695 tests, 1680 passed, 0 failed, 15 skipped · PRG-1976
                    (in both reports above tests/recovery_import.test.ts passed 25/25 and tests/api/recovery_import.test.ts 5/5, per the stored vitest.json)
migrations:         0093_recovery_import.sql sha256:7a0bf34ccd78777ac362c076cf6b52b4efae59bf1789b1e15db2f3d3929b911a + 0097_journey_lows.sql sha256:4fab3d4398c8096e1b9822df20dd6726e3372b2aa7cc094aad77de628aed5485 (its recovery-import part) · staging 0111 PRG-1976 · pilot 0111 PRG-1980 · main 0001–0088 (PRG-1221), 0089–0111 not pushed (main-cutover)
outside this verdict: every other task's code in the delivered commit; AC-23's reading part, accepted at the first Gate 2 (DEC-197, DEC-207)
generated scope:    not applicable for the delivered commit · coverage inventory v2 sdd/records/coverage-inventory-v2.md sha256:3dad091f79ab68b8ba2082975b4d392036f499e88b610eadcbad94132f407098 (the product's units hand-written, DEC-215)
known limits:       PRG-1300 deviations: bytes-verified attachments are not stored; an operator-confirmed origin is S's statement · since 0102 (H10, PRG-1829) an exported archive lists each attachment as present false, so a recovery import of a new archive records each attachment as missing (0093 unchanged)
open findings:      none medium or higher; lows wait for the monthly review (pr363-review-lows)
GOD overrides:      none (no GOD holder)
<!-- END DELIVERY MANIFEST -->

## Annex — per criterion (outside the digest; Demo's input for "sections cited", not an assessment)

Criterion decided here: AC-23's forged-authority part only (spec §15, REQ-EXP-02 to REQ-EXP-05; tasks §10 deciding evidence "AC-23 forged-authority test"). File digests are at the delivered commit 02ccd185 and equal those of the 2026-11-03 manifest (no change between 4b35d601 and 02ccd185).

| Item | Requirement and deciding check | Evidence present | Gap |
|---|---|---|---|
| AC-23 forged authority | REQ-EXP-04: a hash proves bytes, not authority; imported assertions stay claims and never grant permissions | app/tests/recovery_import.test.ts sha256:1edb1b3fb0309ec3335b010020dfb8ae44fbc25e99e8134aa9de046229203690, describe "AC-23 forged authority: imported assertions remain claims and never grant permissions (REQ-EXP-04)"; passed in both reports of the manifest | Evidence review (Demo, DEC-067) |
| Integrity, completeness | REQ-EXP-04 | Same file, "integrity and completeness refusals (nothing written)", including 0097's non-object file and impossible time | none found in the records |
| Destination, who | REQ-EXP-04; "not a general importer" | Same file, "who and where"; app/tests/api/recovery_import.test.ts sha256:6b8bc43cc1d83166571118a58ff7eff15d3809e0c5ad7e9720b0a2dff405cb73 (403 member, 401 signed out, 422 damaged zip or other project) | none found in the records |
| Identity mapping, duplicates | REQ-EXP-04 | Same file: identity map to admitted users only, no relabelling; duplicate event and replayed archive refused | none found in the records |
| Provenance | REQ-EXP-04 | Same file: recorded-export provenance; a manifest differing from the recorded export refused | Known limit: an operator-stated origin is S's statement (PRG-1300) |
| Real database | — | Staging remote suite at 0111, PRG-1976, ran both files on hosted Postgres, all passed | none |
| Code | — | app/src/domain/recovery.ts sha256:98762f0d45101debca93e462b47e3ba525eb7c0a04609f2ffeeb1eef0e1d70a7; app/src/app/api/v1/admin/recovery-imports/route.ts sha256:177e623ea3bcf4e83ec59a8a7d839a39941737459b87914872ef0f2dd1a1e24d; ADR-004 sha256:b6957f40680ea1f5530b58c683b242790eef56bad9b80ea9c55195f89ab99d7b; 0102_state_audit_highs.sql sha256:99a4e96bdba4268414835de9aaac5efa0068604b3e5a1bab0698be4b44d2f366 (export side, H10) | — |

Notes for the reviewer:
- Scope: T-PORT01-03 alone; SDD-PORT-01's other tasks were accepted in DEC-207.
- The approver directed the coding agent, so a C-11 review is needed with the evidence review (gate2-record-and-review.md §3).
- No manual evidence is planned: the deciding evidence is the automated forged-authority test.
