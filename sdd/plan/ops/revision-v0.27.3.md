---
id: REV-SDD-027-3
title: Revision v0.27.3 - change manifest (a GOD change never starts or ends an admission; the undo note of the end of an admission; the staleness of a dangerous merge request and the other T-AGT01-02 answers)
date: 2026-12-08
status: package candidate 3 (review rounds 1 to 3 answered; round 3 found nothing in an approved file), for review rounds and Gate 1; not approved
derives_from: DEC-457 (Stephen: refuse a GOD change of users.admitted_at and users.admitted_by, as the coordinator reported it, PRG-3113); DEC-456 (Stephen's answers to the three T-AGT01-02 questions, as the coordinator reported them, PRG-3109); review of 08908d660 on branch impl/sdd-ch-01-fix-credential-revival, H1 and L5 (pending:ch01-godchange-admission, pending:ch01-end-admission-undo-text; sdd/records/ch01-deviations-2026-12-08.md on that branch); REQ-GOD-05; REQ-KEY-09; DEC-300; DEC-370
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/revision-v0.27.3-2026-12-08
---

# Revision v0.27.3 - three small changes

Numbers (DEC-178): this branch is made from the head of revision v0.27.2 (24c5c82a4) and merges after it. Revision v0.27.2 merged PR #672 and PR #673 first and now holds PRG-3090 to PRG-3112 (PR #673 rows PRG-3090 to PRG-3099, the implementer session end PRG-3100, the analyst rows PRG-3101 to PRG-3112). This branch merged that head (d370f18ad) and records its rows again with the next free numbers: DEC-457 recorded PRG-3113, the draft PRG-3114, its session end PRG-3115, the Gate 1 verdict PRG-3116, its session end PRG-3117, and the correction PRG-3118. The rows keep their times.

This package has three parts.

1. A GOD change never alters a person's `users.admitted_at` or `users.admitted_by` (DEC-457). REQ-GOD-05 lets a GOD change alter a person's `users` row like any record, except its id and its email. REQ-KEY-09 says that an admission ends only by S's recorded act, which also revokes the person's paired credentials (the fix on branch impl/sdd-ch-01-fix-credential-revival). A GOD change that sets `admitted_at` to null ends the admission and leaves the credentials valid (review H1). The revision closes this path. An admission starts only by `admit_user` and ends only by `end_admission`, each run directly or as a GOD act.
2. The undo note of the `end_admission` operation (review L5). The note in `god.ts` and `god_operations()` says "the person is admitted again on the Organization screen". After the fix, a new admission does not bring back the revoked paired credentials. No approved text quotes the note, so the revision changes only the task text: T-CH01-01 corrects the note.
3. Spec debt DEC-456: the staleness of a `dangerous_merge` request. The approved texts say that a push to the pull request makes the request stale. The database cannot see a push. Stephen's answer: a new request of the same kind for the same repository and pull request makes the earlier pending one stale, in one transaction. The same rows state his other two answers (the `acceptance` kind and the constitution field).

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.31; the header's constitution line says v0.13 is adopted (DEC-455). REQ-GOD-05: one clause (no GOD change alters `admitted_at` or `admitted_by`). REQ-KEY-09: one sentence. REQ-INB-02: the push sentence replaced. AC-INB-01: the push clause replaced. Section 16: the paragraph "Decided for SPEC v0.31". Section 17: rows DEC-457 and DEC-456 | DEC-457, DEC-456, DEC-455 |
| `sdd/plan/plan.md` | version 0.36 (derives from spec v0.31); the header's constitution line says v0.13 is adopted. Section 1: one order bullet for revision v0.27.3. Row GOD-02, row 89 and row CH-01: one clause each. Row RUN-01: the push clause replaced | DEC-457, DEC-456, DEC-455 |
| `sdd/tasks/tasks.md` | version 0.36 (derives from spec v0.31 and plan v0.36). Section 1: the row "v0.27.3 package". T-GOD02-05: one pointer. T-CH01-01: the later migration with the cause `user-admission` and its declarations, its test, the corrected undo note, and four more planned files. T-AGT01-02: the three answers of DEC-456, the subject keys and the lock. T-RUN01-03: the push clause | DEC-457, DEC-456 |
| `sdd/plan/adr/ADR-016-god-record.md` | status: point 4 qualified by revision v0.27.3; derives_from: DEC-457 and spec v0.31. Point 4: one clause | DEC-457 |
| `sdd/plan/adr/ADR-019-agent-account-inbox-runner.md` | status: points 2 and 3 amended in revision v0.27.3; derives_from: DEC-456. Point 2: the push sentence replaced by the subject keys, the lock and the staleness rule, and one sentence for `who_grants` of `approved_text_change`. Point 3: the `gate2_accept` trigger also closes a request of kind `acceptance` | DEC-456 |

The constitution, the architecture and the other ADRs do not change.

## 2. The exact changed text

REQ-GOD-05, after "and an address changed since the proposal makes the act stale)": "(revision v0.27.3, DEC-457) no GOD change alters any `users` row's `admitted_at` or `admitted_by`, so an admission starts only by `admit_user` and ends only by `end_admission` (REQ-KEY-09), each run directly or as a GOD act,"

REQ-KEY-09, after "It governs their next protected action and rewrites no attribution (REQ-ACC-02, AC-03).": "A GOD change of the person's `users` row never starts or ends an admission (REQ-GOD-05; revision v0.27.3, DEC-457)."

REQ-INB-02, in place of "Its subject is the head commit's SHA, so a push makes it stale.": "Its subject is the head commit's SHA. (revision v0.27.3, DEC-456) The database cannot see a push: the runner raises a new request after each push, and a new request of kind `dangerous_merge` for the same repository and pull request makes each earlier pending one stale in the same transaction."

AC-INB-01, in place of "and a push to the pull request makes the request stale.": "and the runner raises a new request after a push, and a new request of kind `dangerous_merge` for the same repository and pull request makes each earlier pending one stale in the same transaction (revision v0.27.3, DEC-456)."

Spec section 16, new paragraph: "Decided for SPEC v0.31 (revision v0.27.3; DEC-457, Stephen's answer as the coordinator reported it; DEC-456). A GOD change never alters a person's `users.admitted_at` or `users.admitted_by`: an admission starts only by `admit_user` and ends only by `end_admission`, each run directly or as a GOD act. REQ-GOD-05 and REQ-KEY-09 state it. The database cannot see a push, so a new request of kind `dangerous_merge` for the same repository and pull request makes each earlier pending one stale in the same transaction (REQ-INB-02, AC-INB-01)."

Spec section 17, two new rows:

| DEC-457 (SPEC v0.31, revision v0.27.3) | REQ-GOD-05; REQ-KEY-09 |
| DEC-456 (SPEC v0.31, revision v0.27.3) | REQ-INB-02; AC-INB-01 |

Spec, plan and tasks headers: spec `version: 0.31`; plan `version: 0.36` and `derives_from: SPEC-SDD-001 v0.31;`; tasks `version: 0.36` and `derives_from: SPEC-SDD-001 v0.31; PLAN-SDD-001 v0.36;`; the constitution line of the spec and of the plan now ends `v0.13 drafted with revision v0.27.2 (C-37: the integration branch name), adopted DEC-455`.

ADR-016 status and derives_from: the status line ends `points 1, 1a, 3 and 4 qualified by revision v0.27.1; point 4 qualified by revision v0.27.3)`; the derives_from line ends `; DEC-457 and SPEC v0.31 (revision v0.27.3)`.

ADR-016 point 4, after "making the act `stale` at approval;": "(revision v0.27.3, DEC-457) a GOD change of any `users` row's `admitted_at` or `admitted_by` is refused `[god:not_owner]` at proposal (cause `user-admission`), so an admission starts only by `admit_user` and ends only by `end_admission`, each run directly or as an act;"

ADR-019 status and derives_from: the status line is `status: proposed (revision v0.27; amended in revision v0.28; points 2 and 3 amended in revision v0.27.3)`; the derives_from line ends `; revision v0.27.3: DEC-456, spec v0.31 REQ-INB-02, AC-INB-01`.

ADR-019 point 2, in place of "Its `subject_sha256` is the head commit's SHA, so a push to the pull request makes the request stale.": "Its `subject_sha256` is the head commit's SHA. (revision v0.27.3, DEC-456) The database cannot see a push: the runner raises a new request after each push. The `subject` of a `dangerous_merge` request holds `repository`, `pull_request` (its number) and `head_sha`, equal to `subject_sha256`; `raise_request` of that kind takes a transaction advisory lock on the repository and the pull request, then marks each earlier pending request of that kind for the same repository and pull request `stale`, in the same transaction. For an `approved_text_change` request, `who_grants` names S when its subject marks a change to the constitution (`constitution: true`), else the project's designated approver, and S where it names no project."

ADR-019 point 3: "a Gate 2 acceptance (`gate2_accept`; for a request of kind `gate2` or `acceptance`, revision v0.27.3, DEC-456)"

Plan section 1, new bullet: "- The package of revision v0.27.3 (DEC-456, DEC-457; plan v0.36) comes as an ordered list with no dates (DEC-359). SDD-CH-01's T-CH01-01 gets one more change: a GOD change never alters a person's `admitted_at` or `admitted_by` (DEC-457, row CH-01), and the undo note of the end of an admission says that the revoked credentials stay revoked. SDD-AGT-01's T-AGT01-02 builds the three answers of DEC-456, and SDD-RUN-01's T-RUN01-03 and row RUN-01 say how a push makes the request stale. Rows GOD-02 and 89 name the new refusal, and T-GOD02-05 points to it."

Plan row GOD-02, after "one approved after that address changed, stale),": "a change of any `users` row's `admitted_at` or `admitted_by` refused `god:not_owner` (revision v0.27.3, DEC-457),"

Plan row 89, after "(both to `god_change` only)": ", and its `admitted_at` and `admitted_by` (to `god_change` only; revision v0.27.3, DEC-457)"

Plan row CH-01, after the DEC-452 clause: "a GOD change of a person's `admitted_at` or `admitted_by` is refused `god:not_owner` at proposal, and the person's paired credentials stay valid only while the admission lasts (revision v0.27.3, DEC-457);"

Plan row RUN-01, in place of "a push making the request stale,": "after a push the runner raising a new request, which makes each earlier pending one stale (revision v0.27.3, DEC-456),"

Tasks section 1, new row:

| v0.27.3 package: within SDD-CH-01's, SDD-AGT-01's, SDD-RUN-01's and SDD-GOD-02's approved scope. T-CH01-01 gets one more change: a GOD change never alters a person's `users.admitted_at` or `users.admitted_by` (DEC-457), and the undo note of the end of an admission is corrected. T-AGT01-02 states the answers of DEC-456, and T-RUN01-03 says how a push makes the request stale. Places: spec v0.31 REQ-GOD-05, REQ-KEY-09, REQ-INB-02, AC-INB-01, section 16, section 17; plan v0.36 section 1, row GOD-02, row 89, row CH-01, row RUN-01; ADR-016 point 4; ADR-019 points 2 and 3 | manifest sdd/plan/ops/revision-v0.27.3.md | tasks v0.36 section 1, T-GOD02-05 (section 34), T-CH01-01 (section 35), T-AGT01-02 (section 36), T-RUN01-03 (section 37) |

T-GOD02-05, after "(both to `god_change` only), included": "(tasks v0.36: T-CH01-01 adds a `users` row's `admitted_at` and `admitted_by`, DEC-457)"

T-CH01-01, at the end of its task text: "(tasks v0.36, revision v0.27.3, DEC-457) a later migration adds the cause `user-admission` to the `users`-row refusal of `god_change`: a change of `admitted_at` or `admitted_by` is refused `[god:not_owner]` at proposal, with a test; `GOD_NOT_OWNER_CAUSES` in `god.ts`, `god_not_owner_cause_text` and `god_raise_not_owner` get the cause with its sentence; the undo note of the `end_admission` operation in `god.ts` and `god_operations()` says that S's admit act admits the person again and that the revoked paired credentials stay revoked"

T-CH01-01, the files column, appended: "app/supabase/migrations (one more, tasks v0.36), app/tests/god_read.test.ts, app/tests/god_acts.test.ts and the tests that pin the undo note (tasks v0.36)"

T-AGT01-02, after "and the head commit's SHA as its subject digest": "(tasks v0.36, revision v0.27.3, DEC-456) the `subject` of a `dangerous_merge` request holds `repository`, `pull_request` (its number) and `head_sha`, equal to `subject_sha256`; `raise_request` of that kind takes a transaction advisory lock on the repository and the pull request, then marks each earlier pending request of that kind for the same repository and pull request `stale`, in the same transaction; the `gate2_accept` trigger closes a request of kind `acceptance` as it closes one of kind `gate2`; `who_grants` names S for an `approved_text_change` request whose subject has `constitution: true`, else the project's designated approver, and S where the request names no project."

T-RUN01-03, in place of "a push makes the request stale;": "after a push the runner raises a new request, which makes each earlier pending one stale (DEC-456);"

## 3. Questions for Gate 1

Q1. Which code refuses the GOD change of `admitted_at` or `admitted_by`?
- A. `god:not_owner`, never set aside, with the new cause `user-admission`, as for a `users` row's id and email. Trade-off: no GOD act can open the gap again.
- B. A settable rule code. Trade-off: a GOD act could set it aside, and the gap of review H1 comes back.
Recommendation: A. The manifest carries A.

Q2. Does a GOD delete of a person's `users` row need a rule too?
- A. No. In the code (migration 0163, `god_owner_record_kinds()`), `paired_credentials` is a kind that no GOD act changes or deletes, so a GOD delete of a person's row is refused `god:not_owner` (cause `dependent`) while any paired credential row names the person. No valid credential stays for a person whose row is gone.
- B. Yes: refuse a GOD delete of an admitted person's row.
Recommendation: A. The manifest carries A.

Q3. Do `admit_user` and `end_admission` run as a GOD act stay allowed?
- A. Yes. They are S's own acts with their own checks, and `end_admission` run as an act also revokes the credentials after the credential fix of branch impl/sdd-ch-01-fix-credential-revival (migration 0164) merges.
- B. No.
Recommendation: A. The manifest carries A.

Q4. Which task builds the refusal and the undo note?
- A. T-CH01-01, on the branch of the credential fix (impl/sdd-ch-01-fix-credential-revival) after this Gate 1. Its open items ch01-godchange-admission and ch01-end-admission-undo-text close there.
- B. T-GOD02-05, which built `god_change`.
Recommendation: A. The finding belongs to the fix, and SDD-CH-01 has no Gate 2 yet.

Q5. Does this revision carry spec-debt-DEC-456 (the staleness and the two other T-AGT01-02 answers)?
- A. Yes, as section 2 shows.
- B. No, a later revision.
Recommendation: A. The change is small and T-AGT01-02 is not built yet.

Q6. The code of migration 0163 makes `paired_credentials` and `pairing_authorizations` kinds that no GOD act changes or deletes. No approved text says so: REQ-GOD-05 lists the rows that a GOD change or delete does not touch, and these two kinds are not in the list. A GOD change that cleared `revoked_at` would make a revoked credential valid again, the same kind of gap as review H1. What do the texts do?
- A. A later revision adds the two kinds to the list of REQ-GOD-05 and ADR-016 point 4 ("which change only by pairing, revocation and the end of an admission"). Until then the open item `god-paired-credential-kinds` (owner analyst, opened by PRG-3114) records the deviation. Trade-off: this package stays as reviewed; the text lags the code for one more revision.
- B. This revision adds them now. Trade-off: one more candidate and review round before the verdict.
Recommendation: A, unless Stephen wants the text with this verdict. The code already refuses both, so no gap is open.

## 4. Where it lands, and the in-flight effect

The revision merges after revision v0.27.2. T-CH01-01 builds the refusal and the undo note in a later migration on the branch of the credential fix, after this Gate 1. T-AGT01-02 builds the three answers of DEC-456. T-RUN01-03 gets the push clause, and T-GOD02-05 a pointer to the new refusal; no other task changes. No database push comes with this revision; each push keeps its own authorization (DEC-066).

## 5. Risks

- Until the fix merges, a GOD act can still end an admission without the revocation. This manifest does not know whether such an act was ever applied. Before the migration, the implementer reads the GOD record back for an applied change of a `users` row that names `admitted_at` or `admitted_by`, and reports any it finds.
- The undo note is a declared text in `god.ts` and in `god_operations()`. If a test pins its words, the implementer changes the test with the note.
- `approve_god_act` builds the statement again and compares it whole. The new undo note changes the statement of an `end_admission` act, so an act of that operation proposed before the migration becomes stale at approval and is proposed again.
- A request of kind `acceptance` and one of kind `gate2` for the same subject both close on one `gate2_accept`. That is Stephen's answer; the screens show both as granted.

## 6. Package candidate hashes

SHA-256 of each changed approved file at the package commit, as `git show <commit>:<path> | shasum -a 256` computes it. The manifest is not hashed here. Package commit: candidate 3, the commit that answers review round 2.

| File | SHA-256 |
|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | 98c6e5fe96f876e612026faa3228ec231bf50081769f37dd94fd3ad08b5e97b9 |
| `sdd/plan/plan.md` | c6e8cc158d14d93cbe77b8dbc9c1f834703f756071a9f14df0859c3cd00b70cc |
| `sdd/tasks/tasks.md` | 2d78dc2739b0ef3821f4c3f53bf8b035f2775c18aaad6848e0da014aa728f610 |
| `sdd/plan/adr/ADR-016-god-record.md` | 4d660ef1a3c3bb02f8a660cc933f3ddf67683f82cb9b66cc01dba877c0b83487 |
| `sdd/plan/adr/ADR-019-agent-account-inbox-runner.md` | 4f5bdbee151a98258620c4b2a5b105cb6e002514e40a79840ea36504eeb718db |

## 7. Review history

- Round 3 (independent agent review, candidate 3 at c64cbdedf): 0 high, 0 medium, 3 low, none in an approved file; answered in the manifest and the records, so candidate 3 stays the package. L1: the old tasks row removed from section 2. L2: PRG-3114 opens god-paired-credential-kinds. L3: the Q6 A wording names the end of an admission.
- Round 2 (independent agent review, candidate 2 at f19ee8dec): 0 high, 2 medium, 4 low, all answered in candidate 3. M1: the REQ-KEY-09 sentence moved after "It governs their next protected action". M2: Q2 names the code exception, and the new question Q6 asks how the texts state it. L1: build status removed from section 16. L2: `head_sha` equal to `subject_sha256`. L3: the summaries name T-RUN01-03 and T-GOD02-05. L4: the header lines quoted in backticks.
- Round 1 (independent agent review, candidate 1 at 671cb73b9): 0 high, 5 medium, 7 low, all answered in candidate 2. M1: plan row RUN-01. M2: REQ-KEY-09 as its own sentence. M3: plan row 89 and T-GOD02-05. M4: the planned files and declarations of T-CH01-01. M5: the subject keys and the lock of a `dangerous_merge` request. L1, L2: Q2 and Q3 corrected. L3: the full third answer in T-AGT01-02. L4: the summary rows. L5: section 2 quotes all new text. L6: one more risk. L7: one wording for one meaning.
