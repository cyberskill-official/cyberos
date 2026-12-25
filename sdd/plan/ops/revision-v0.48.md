---
id: REV-SDD-048
title: Revision v0.48 - change manifest (corrections that the state audit REC-AUDIT-007 found, the names in the complete project archive, the check tool of the plain-English rewrite)
date: 2026-12-26
status: draft, candidate 4, not reviewed. Not asked: question A and the Gate 1 question are not sent to Stephen. The DEC and PRG numbers of this branch are provisional until it merges (DEC-178).
derives_from: REC-AUDIT-007 (sdd/records/audit-2026-12-26-five-places.md) M-2, M-4, L-8 and L-14 (v048-state-texts); DEC-612 (v048-archive-persons); DEC-598 and sdd/plan/ops/revision-ste-plan-2026-12-26.md section 4 (STE group 0)
owner: Stephen Cheng (Gate 1; question A); Claude (analyst, draft)
branch: analyst/v0.48-2026-12-26
---

# Revision v0.48 - corrections that the state audit found, the names in the complete project archive, the check tool of the plain-English rewrite

## 0. Id, versions and what governs until Gate 1

Id REV-SDD-048. Proposed versions: plan v0.58 and tasks v0.62; if Stephen chooses option 1 of question A, also spec v0.56, constitution v0.21 (C-32, adopted with this Gate 1, C-31) and baseline v0.14 (D-082, accepted before or with this Gate 1). The branch starts from analyst/v0.47-2026-12-26 at 93e9b9dbe, whose approved texts are those of the Gate 1 of revision v0.47 (DEC-610, subject ee2399641): spec v0.55, plan v0.57, tasks v0.61 and constitution v0.20 govern until this Gate 1.

Proposed scope for the Gate 1 verdict, only the parts that section 2 names: SDD-CH-01 and SDD-GOD-02 (items A and D, the new task T-V048-01), with option 1 of question A also SDD-GOD-03 (item A, plan section 24a), SDD-ENT-01 (item E, T-ENT01-07), SDD-UX-01 (item C, plan row 72), SDD-QUAL-01 (item F, the new task T-QUAL01-07). Item B changes a working rule of docs/guide/agent.md, which a decision row adopts with this Gate 1.

Each "Old" text is quoted from the texts at 93e9b9dbe and occurs once there.

## 1. The items

| Item | What | Which side is wrong | Stephen's question | Task |
|---|---|---|---|---|
| A | A GOD act that sets aside the 30-day limit of a workstation attestation has no effect, and the answer says that it has (M-2) | The build: two places give two expiries | Yes (question A, section 5) | T-V048-01 |
| B | The stored evidence of the end-to-end run on each Gate 2 candidate (M-4) | The rule exists; it does not ask for stored evidence | No (working rule; adopted with this Gate 1) | None |
| C | Plan row 72 names e2e/walk_ai, which does not exist (L-14) | The text | No | None |
| D | The end of a pairing reads the same for three causes (the cause of L-8) | The build and the text: no text names the cause | No | T-V048-01 |
| E | The names in the complete project archive (DEC-612) | The row points to question H; the answer and the coordinator's decision fill it | No (answered, DEC-612) | T-ENT01-07 |
| F | The check tool of the plain-English rewrite (STE group 0) | A new task | No (DEC-598) | T-QUAL01-07 |
| V | Versions and headers | - | No | None |

## 2. The change

### A. The 30-day limit of a workstation attestation (REC-AUDIT-007 M-2)

What the text says now: DEC-083 and migration 0031 limit an attestation to 30 days; REQ-GOD-05 lets a GOD act set aside any rule except the terms that it names, and the 30-day limit is not one of them, so the code `sdd:attestation_too_long` is settable. What the build does: with an applied act, `record_attestation` stores and answers the later expiry and `current_attestation` answers it too, but `attestation_ends_at` and `attestation_listing` limit it to 30 days. So the answer says that the act had an effect that it does not have. Which side is wrong: the build. Two corrections are possible, and the choice is Stephen's (question A): option 1, the limit becomes a term outside a GOD act (REQ-GOD-05, constitution C-32 v0.21, baseline v0.14 D-082); option 2, the act really extends the expiry and every place reads the stored value (a task row only). In both, the answer, `current_attestation` and `attestation_listing` give one expiry. This candidate has no text for item A.

Text:
- None in this candidate (section 5).

### B. The stored evidence of the end-to-end run on each Gate 2 candidate (REC-AUDIT-007 M-4)

What the text says now: item 2 of the working rules in docs/guide/agent.md already says that before a package is offered to Gate 2 its full test sets pass on the final head, the whole end-to-end set in one run included. It does not say that the run is stored, in which mode, or how a reviewer sees it. What happens: the last stored run is at a074518b3 (2026-12-04); a later run of 42 passed (PRG-4704) has no stored evidence; migration 0175 made the suite fail, and a hand run found it only on 2026-12-23 (PRG-4277). The audit's own run at 0e6c5f76d passed 42. REC-AUDIT-007 M-4 says that no rule names the commit; that part is not correct, because the rule exists. The gap is the stored evidence and a check that someone can read. The smallest correction: the existing sentence names the command, the mode, a clean tree, the candidate commit and the stored row (the commit that stores it changes only sdd/records). DEC-328 makes a decision row change a working rule; one is adopted with this Gate 1. A scheduled workflow can come later and is not in this revision.

Text:
- docs/guide/agent.md. Old: "its full test sets pass on the final head: the unit suite, the whole end-to-end set in one run, and the remote suite where it has migrations." New: "its full test sets pass on the candidate commit: the unit suite, the whole end-to-end set in one run (`npm run test:e2e`, local, clean, its row stored in sdd/records/evidence/e2e/MANIFEST.md by a commit that changes only sdd/records; REC-AUDIT-007 M-4), and the remote suite where it has migrations."

### C. Plan row 72 names a file that does not exist (REC-AUDIT-007 L-14)

What the text says now: plan row 72 names e2e/walk_ai. No such file is in app/e2e or in the history of any branch. The workstation walk-through exists in app/e2e/walk_first_arrival.smoke.spec.ts, which plays the connector's job through the connector's own routes (F-UX-05, PRG-2201), and the paragraph "Measures (P)" of the plan describes it. Which side is wrong: the text. The smallest correction: the row names that file.

Text:
- sdd/plan/plan.md. Old: "| 72 | Journey length (e2e/walk_main, walk_ai, with the counter of e2e/support/steps):" New: "| 72 | Journey length (e2e/walk_main, and e2e/walk_first_arrival for the workstation walk-through (plan v0.58, revision v0.48: the file that plays the connector's job, F-UX-05; no file walk_ai exists), with the counter of e2e/support/steps):"

### D. The end cause of a pairing (the cause of REC-AUDIT-007 L-8)

What the text says now: REQ-CH-03 and REQ-KEY-09 end a person's open pairings with the admission; no text names how a stopped pairing reads. What the build does: `pairing_authorizations.used_at` with no `credential_id` means two things, the end of the admission stopped it (`end_admission`) or a redemption that failed its checks used it (`redeem_pairing_code` sets `used_at` before its checks); the branch of T-GOD02-16 writes the same for `pairing_codes`. Nothing tells the causes apart (DEC-248 clauses 1 and 4). Which side is wrong: both; the text has no word for the cause. The smallest correction: a column `end_cause` with three values, written where `used_at` is written, in the new task T-V048-01. Old rows keep `used_at`; where `credential_id` is set the cause is `redeemed`, else it stays null, and the schema says why. The code part has its owner in PRG-5004 (state-gaps-code).

Text:
- sdd/tasks/tasks.md. Old: "| T-V047-01 | The corrections of revision v0.47 that need a build: the statement mark of item A in `god.ts` and its test (on the branch of T-KEYS01-05 before it merges); `proof_offered` of item C, the sentence of the delivery page that another evidence reviewer must record the proof, and their tests (on the branch of T-STATE02-04 before it merges); the check of item D in the kit and its test; `release_notes.py` of item F and its tests; item G on the branch of T-CH01-07 before it merges (`revoke_attestation` refuses another channel when S revokes the attestation of a device that S does not own, and is removed from `OWNER_ACTS_OUTSIDE_RULE` in channels.ts; `remove_member` refuses another channel when the caller is S; `add_member` keeps its rule (an agent account only in the session, a person on the bearer path), with a test of both; `propose_god_act` refuses, with `core:input_shape`, an act with the effect of an act of the rule that does not name `channel:approval_needs_session`), each with its test; and, with no new text, the file name of the constitution compared with Unicode case folding in the database rule and in the kit, so that `conſtitution.md` (U+017F) is the constitution as it is on a disk that folds case | T-KEYS01-05, T-STATE02-04, T-AGT01-02, T-QUAL01-05, T-CH01-07 | plan §6 rows KEY-02, 61, INB-01, CH-01 | QA → A | app/src/domain/god.ts, app/supabase/migrations/*_v047_corrections.sql, app/tests/**, sdd/tools/sdd_config.py, sdd/tools/test_sdd_config.py, sdd/tools/release_notes.py, sdd/tools/test_release_notes.py, app/src/domain/channels.ts, docs/guide/kit.md, docs/guide/org-admin.md |
" New: "| T-V047-01 | The corrections of revision v0.47 that need a build: the statement mark of item A in `god.ts` and its test (on the branch of T-KEYS01-05 before it merges); `proof_offered` of item C, the sentence of the delivery page that another evidence reviewer must record the proof, and their tests (on the branch of T-STATE02-04 before it merges); the check of item D in the kit and its test; `release_notes.py` of item F and its tests; item G on the branch of T-CH01-07 before it merges (`revoke_attestation` refuses another channel when S revokes the attestation of a device that S does not own, and is removed from `OWNER_ACTS_OUTSIDE_RULE` in channels.ts; `remove_member` refuses another channel when the caller is S; `add_member` keeps its rule (an agent account only in the session, a person on the bearer path), with a test of both; `propose_god_act` refuses, with `core:input_shape`, an act with the effect of an act of the rule that does not name `channel:approval_needs_session`), each with its test; and, with no new text, the file name of the constitution compared with Unicode case folding in the database rule and in the kit, so that `conſtitution.md` (U+017F) is the constitution as it is on a disk that folds case | T-KEYS01-05, T-STATE02-04, T-AGT01-02, T-QUAL01-05, T-CH01-07 | plan §6 rows KEY-02, 61, INB-01, CH-01 | QA → A | app/src/domain/god.ts, app/supabase/migrations/*_v047_corrections.sql, app/tests/**, sdd/tools/sdd_config.py, sdd/tools/test_sdd_config.py, sdd/tools/release_notes.py, sdd/tools/test_release_notes.py, app/src/domain/channels.ts, docs/guide/kit.md, docs/guide/org-admin.md |
| T-V048-01 | The corrections of revision v0.48 that need a build: item A: as Stephen's answer to question A of the manifest decides; in both cases `record_attestation` and `current_attestation` answer the value of `attestation_ends_at`, with a test that the answer, `current_attestation` and `attestation_listing` give one expiry (REC-AUDIT-007 M-2); item D (REC-AUDIT-007 L-8): `pairing_authorizations` gets `end_cause`, null until the row ends by one of three causes (an expired row that nobody used stays null, and `expires_at` tells it): `redeem_pairing_code` writes `refused` with `used_at` and changes it to `redeemed` when it sets `credential_id`, and `end_admission` writes `admission_ended`; old rows get `redeemed` where `credential_id` is set, else stay null with `used_at` kept, and the schema says why; `pairing_codes` gets `end_cause` too: `pair_device` writes `redeemed`, and the end of an admission (T-GOD02-16, its migration and its repair of the codes of persons who are not admitted) writes `admission_ended`; old code rows get `redeemed` where a device of the code's user has `paired_at` equal to the code's `used_at` (`pair_device` writes both in one transaction), and every other old code row stays null with `used_at` kept, and the schema says why; a test of each cause | T-CH01-07, T-GOD02-16 | plan §6 rows CH-01, GOD-02 | QA → A | app/supabase/migrations/*_v048_corrections.sql, app/supabase/schema.snapshot.sql, app/src/domain/god.ts, app/src/ui/attestation.ts, app/tests/** |
"

### E. The names in the complete project archive (DEC-612; v048-archive-persons)

What the text says now: the row of T-ENT01-07 (revision v0.47) ends "The people that the records name: as question H of the manifest decides". Stephen answered "Ghi ten va email cong viec" (DEC-612): the archive names each person in its records by the name and the work email. DEC-612 gives our proposal for the build, and the coordinator decided that the builder follows it and that this revision writes it into the row. Which side is wrong: neither; the row is incomplete until now. The smallest correction: the row states the proposal of DEC-612, with the coordinator's rule for an empty display name, and a test that a new column of `users` does not reach the file.

Text:
- sdd/tasks/tasks.md. Old: "The people that the records name: as question H of the manifest decides |" New: "The people that the records name (DEC-612; tasks v0.62, revision v0.48): one file `persons.json`, listed in the manifest, gives each user id that occurs in the records that the archive writes (`history.ndjson` included) one time, with the display name and the email of the account; the records keep the id only; no other user and no other contact detail; an account of kind `service` has its name and kind and no email; an empty display name stays empty, with the email only; the values are those at the time of the export (no text erases a person; the legal reading brain-personal-data-law (R-41) can change which names and emails the file holds); before the export, the person who starts it sees one sentence that the file holds the names and the work emails of the people in its records; the importer of `1.1.0` reads `persons.json` as each other file, and its loss report names what it does not restore. A test fails when a column added to `users` would reach `persons.json` |"

### F. The check tool of the plain-English rewrite (STE group 0; DEC-598)

What the text says now: the STE plan (sdd/plan/ops/revision-ste-plan-2026-12-26.md) puts group 0, the word list and the check tool of its section 4, before any group, and DEC-598 keeps the rewrite now. No task builds the tool. The smallest correction: one task row, T-QUAL01-07, with the checks of section 4 points 1 and 2. The word list (sdd/plan/ops/ste-word-list.md) is not approved text and comes on its own branch with its own review; it is not in this revision.

Text:
- sdd/tasks/tasks.md. Old: "| T-QUAL01-06 | Accessibility pass (added by revision v0.8 under DEC-121, REC-AUDIT-004 F-058): every input, select and textarea gets a programmatic label, every status, error or result message an action produces is announced through a live region, and after a refreshing action focus returns to the control that triggered it, or, when that control is gone, to the message announcing the result (REQ-UI-01, DEC-146); the Playwright smoke of T-QUAL01-04 runs an automated accessibility scan on every screenshot state and stores the report with its SHA-256 under sdd/records/evidence/e2e/<commit>/ | T-QUAL01-04 | AC-45: the scan reports no control without a label or accessible name and no status message outside a live region, and the focus assertion after each exercised refreshing action passes, on one commit; a seeded unlabelled input and a seeded case that leaves focus on the page body each make it fail | QA → A | Files: app/src (screens with form controls and status messages), app/e2e, app/package.json, app/package-lock.json, sdd/records/evidence/e2e |
" New: "| T-QUAL01-06 | Accessibility pass (added by revision v0.8 under DEC-121, REC-AUDIT-004 F-058): every input, select and textarea gets a programmatic label, every status, error or result message an action produces is announced through a live region, and after a refreshing action focus returns to the control that triggered it, or, when that control is gone, to the message announcing the result (REQ-UI-01, DEC-146); the Playwright smoke of T-QUAL01-04 runs an automated accessibility scan on every screenshot state and stores the report with its SHA-256 under sdd/records/evidence/e2e/<commit>/ | T-QUAL01-04 | AC-45: the scan reports no control without a label or accessible name and no status message outside a live region, and the focus assertion after each exercised refreshing action passes, on one commit; a seeded unlabelled input and a seeded case that leaves focus on the page body each make it fail | QA → A | Files: app/src (screens with form controls and status messages), app/e2e, app/package.json, app/package-lock.json, sdd/records/evidence/e2e |
| T-QUAL01-07 | The check tool of the plain-English rewrite (DEC-598; sdd/plan/ops/revision-ste-plan-2026-12-26.md section 4; tasks v0.62, revision v0.48): `sdd/tools/ste_check.py` compares the old and the new text of one unit and fails when one of these differs: each identifier (C-, D-, REQ-, AC-, T-, DEC-, PRG-, ADR points, plan row ids) and its order; each backtick literal; each number; the count of headings, of table rows and of list items; each token and status word that a tool reads; it then runs `status.py`, `sdd_docs.py --check` and the tests that read the approved files; it writes a pairing file, the old and the new text of each sentence group side by side under its identifier; a test of each kind of difference, and one of an unchanged unit | — | DEC-598; the checks this row names | QA → A | sdd/tools/ste_check.py, sdd/tools/test_ste_check.py |
"

### V. Versions and headers

Text: tasks v0.62 (its header and one row of section 1, "v0.48 package"), plan v0.58 (its header). With option 1 of question A also spec v0.56 and constitution v0.21 (their headers). The new rows T-V048-01 and T-QUAL01-07 state their task version in their text where they change a rule.

## 3. Files

| File | Items |
|---|---|
| sdd/tasks/tasks.md | D (the new task T-V048-01, with A), E, F (the new task T-QUAL01-07), V |
| sdd/plan/plan.md | A (option 1 only), C, V |
| sdd/specs/sdd-first-gui/spec.md | A (option 1 only), V |
| docs/constitution.md | A (option 1 only), V |
| docs/guide/agent.md | B (a working rule, not approved text) |
| docs/product/baseline-v0.14.md | A (option 1 only; its own acceptance, not in this package) |

## 4. What does not change

No requirement other than REQ-GOD-05 (option 1). The seed load of DEC-608 is a separate revision (v0.49, with its own baseline delta). The word list of the STE rewrite is not in this revision. The other findings of REC-AUDIT-007 are code (PRG-5004) or are on other branches (M-3 on the branch of T-STATE02-04).

## 5. Questions

Question A (draft, in the prepared question file for the coordinator): the 30-day limit. Option 1 "Khong bao gio bo qua (Recommended)" (gloss: never set aside): the limit is a term outside a GOD act. Option 2 "GOD keo dai duoc" (gloss: GOD can extend it): the act extends the expiry, and every place reads it. The coordinator recommends option 1; its harm states the conflict with D-065 and D-082 and the change of the baseline and of C-32. The answer selects the text of item A; the candidate that the Gate 1 question names has that text.

The Gate 1 question names item B in plain words: the rule that the end-to-end suite passes on the final head of each Gate 2 package stays, and the run is now stored with the package, so that a reviewer can see it.

## 6. Checks of this candidate

status.py, plain and with GITHUB_BASE_REF=main: the expected failure "approved content EDITED since Gate 1 (ee239964)" only. sdd_docs.py --check passes. Each Old text occurs once at 93e9b9dbe.

## 7. Path to governing and the build work (ordered, no dates; DEC-359)

1. Question A to Stephen; the candidate takes the text of his answer.
2. With option 1: baseline v0.14 (D-082: the 30-day limit is outside a GOD act), its own review and acceptance question.
3. An independent review of the candidate to 0 high, 0 medium and 0 low.
4. The Gate 1 question to Stephen, naming the package commit; with option 1, the adoption of constitution v0.21 and the acceptance of baseline v0.14 in the same call.
5. Build after Gate 1: T-V048-01 on the branch of state-gaps-code (impl/state-gaps-2026-12-26) or its own; T-ENT01-07 follows item E on S/wt-ent7; T-QUAL01-07 before group 1 of the STE rewrite.

## 8. Review history

- Candidate 1: drafted. Review a45ee3f606dca681e of c8c132c75: 0 high, 3 medium, 7 low. Fixed in candidate 2: M-1 (item B extends the existing rule of agent.md item 2; the manifest says that the rule exists), M-2 (pairing_codes has its own clause), M-3 (the never list of option 1 in the database and a domain list of its own), L-1 (tasks derives_from plan v0.58), L-2 (the comma of the option 1 spec text), L-3 (the mark that option 2 stores), L-4 (mode, candidate commit, the storing commit), L-5 (null until an end; refused then redeemed), L-6 (the acceptance of T-QUAL01-07), L-7 (two STE misses). Also, found by the analyst: option 1 changes two more spec places that list the terms outside a GOD act (the role row G and the introduction of the GOD section).
- Candidate 2. Review a45ee3f606dca681e of f986ad422: 0 high, 4 medium, 2 low. Fixed in candidate 3: M-1 (old code rows: `redeemed` before the merge of T-GOD02-16, else null with the reason), M-2 (option 1: the constitution header names v0.21 and C-32), M-3 (option 1: plan section 24a names five terms), M-4 (option 2: the screen's `attestationEnds` reads the same column), L-1 (row G names the v0.44 term), L-2 (one term, the candidate commit).
- Candidate 3. Review a45ee3f606dca681e of e8faaaf61: 0 high, 1 medium, 1 low. Fixed in candidate 4: M-1 (old code rows: `redeemed` only where a device of the user has `paired_at` equal to `used_at`), L-1 (the scope names SDD-GOD-03 with option 1).
- Candidate 4: not reviewed.
