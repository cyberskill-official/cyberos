---
id: REV-SDD-027-3
title: Revision v0.27.3 - change manifest (a GOD change never starts or ends an admission; the undo note of the end of an admission; the staleness of a dangerous merge request and the other T-AGT01-02 answers)
date: 2026-12-08
status: package candidate 1, for review rounds and Gate 1; not approved
derives_from: DEC-457 (Stephen: refuse a GOD change of users.admitted_at and users.admitted_by, as the coordinator reported it, PRG-3086); DEC-456 (Stephen's answers to the three T-AGT01-02 questions, as the coordinator reported them, PRG-3084); review of 08908d660 on branch impl/sdd-ch-01-fix-credential-revival, H1 and L5 (pending:ch01-godchange-admission, pending:ch01-end-admission-undo-text; sdd/records/ch01-deviations-2026-12-08.md on that branch); REQ-GOD-05; REQ-KEY-09; DEC-300; DEC-370
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/revision-v0.27.3-2026-12-08
---

# Revision v0.27.3 - three small changes

Numbers (DEC-178): this branch is made from the head of revision v0.27.2 (24c5c82a4) and merges after it. It records DEC-457 and its rows from PRG-3086. The pull request that merges second records its rows again with the next free numbers.

This package has three parts.

1. A GOD change never alters a person's `users.admitted_at` or `users.admitted_by` (DEC-457). REQ-GOD-05 lets a GOD change alter a person's `users` row like any record, except its id and its email. REQ-KEY-09 says that an admission ends only by S's recorded act, which also revokes the person's paired credentials (the fix on branch impl/sdd-ch-01-fix-credential-revival). A GOD change that sets `admitted_at` to null ends the admission and leaves the credentials valid (review H1). The revision closes this path. An admission starts only by `admit_user` and ends only by `end_admission`, each run directly or as a GOD act.
2. The undo note of the `end_admission` operation (review L5). The note in `god.ts` and `god_operations()` says "the person is admitted again on the Organization screen". After the fix, a new admission does not bring back the revoked paired credentials. No approved text quotes the note, so the revision changes only the task text: T-CH01-01 corrects the note.
3. Spec debt DEC-456: the staleness of a `dangerous_merge` request. The approved texts say that a push to the pull request makes the request stale. The database cannot see a push. Stephen's answer: a new request of the same kind for the same repository and pull request makes the earlier pending one stale, in one transaction. The same rows state his other two answers (the `acceptance` kind and the constitution field).

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.31; the header's constitution line says v0.13 is adopted (DEC-455). REQ-GOD-05: one clause (no GOD change alters `admitted_at` or `admitted_by`). REQ-KEY-09: one clause. REQ-INB-02: the push sentence replaced. AC-INB-01: the push clause replaced. Section 16: the paragraph "Decided for SPEC v0.31". Section 17: rows DEC-457 and DEC-456 | DEC-457, DEC-456, DEC-455 |
| `sdd/plan/plan.md` | version 0.36 (derives from spec v0.31); the header's constitution line says v0.13 is adopted. Section 1: one order bullet for revision v0.27.3. Row GOD-02: one clause. Row CH-01: one clause | DEC-457, DEC-456 |
| `sdd/tasks/tasks.md` | version 0.36 (derives from spec v0.31 and plan v0.36). Section 1: the row "v0.27.3 package". T-CH01-01: the later migration with the cause `user-admission`, its test, and the corrected undo note. T-AGT01-02: the three answers of DEC-456. T-RUN01-03: the push clause | DEC-457, DEC-456 |
| `sdd/plan/adr/ADR-016-god-record.md` | status: point 4 qualified by revision v0.27.3; derives_from: DEC-457 and spec v0.31. Point 4: one clause | DEC-457 |
| `sdd/plan/adr/ADR-019-agent-account-inbox-runner.md` | status: points 2 and 3 amended in revision v0.27.3; derives_from: DEC-456. Point 2: the push sentence replaced, and one sentence for `who_grants` of `approved_text_change`. Point 3: the `gate2_accept` trigger also closes a request of kind `acceptance` | DEC-456 |

The constitution, the architecture and the other ADRs do not change.

## 2. The exact changed text

REQ-GOD-05, after "and an address changed since the proposal makes the act stale)": "(revision v0.27.3, DEC-457) no GOD change alters any `users` row's `admitted_at` or `admitted_by`, so an admission starts only by S's admit act and ends only by S's end of the admission (REQ-KEY-09), each run directly or as an act,".

REQ-KEY-09: "Admission ends only by S's recorded act on the administration screen, which the application adds (DEC-300), and a GOD change of the person's `users` row never starts or ends an admission (REQ-GOD-05; revision v0.27.3, DEC-457):".

REQ-INB-02, in place of "Its subject is the head commit's SHA, so a push makes it stale.": "Its subject is the head commit's SHA. (revision v0.27.3, DEC-456) The database cannot see a push: the runner raises a new request after each push, and a new request of this kind for the same repository and pull request makes each earlier pending one stale in the same transaction."

AC-INB-01, in place of "and a push to the pull request makes the request stale.": "and a new dangerous merge request for the same repository and pull request, which the runner raises after a push, makes the earlier pending one stale (revision v0.27.3, DEC-456)."

Spec section 16: "Decided for SPEC v0.31 (revision v0.27.3; DEC-457, Stephen's answer as the coordinator reported it; DEC-456). A GOD change never alters a person's `users.admitted_at` or `users.admitted_by`: an admission starts only by S's admit act and ends only by S's end of the admission, which revokes the person's paired credentials. REQ-GOD-05 and REQ-KEY-09 state it. A dangerous merge request becomes stale when the runner raises a new one for the same repository and pull request, since the database cannot see a push (REQ-INB-02, AC-INB-01)."

ADR-016 point 4, after "making the act `stale` at approval;": "(revision v0.27.3, DEC-457) a GOD change of any `users` row's `admitted_at` or `admitted_by` is refused `[god:not_owner]` at proposal (cause `user-admission`), so an admission starts only by `admit_user` and ends only by `end_admission`, each run directly or as an act;".

ADR-019 point 2, in place of "Its `subject_sha256` is the head commit's SHA, so a push to the pull request makes the request stale.": "Its `subject_sha256` is the head commit's SHA. (revision v0.27.3, DEC-456) The database cannot read the head commit: `raise_request` of kind `dangerous_merge` marks each earlier pending request of that kind for the same repository and pull request `stale` in the same transaction, and the runner raises a new request after each push. For an `approved_text_change` request, `who_grants` names S when its subject marks a change to the constitution (`constitution: true`), else the project's designated approver, and S where it names no project."

ADR-019 point 3: "a Gate 2 acceptance (`gate2_accept`; for a request of kind `gate2` or `acceptance`, revision v0.27.3, DEC-456)".

Plan row GOD-02, after "one approved after that address changed, stale),": "a change of any `users` row's `admitted_at` or `admitted_by` refused `god:not_owner` (revision v0.27.3, DEC-457),".

Plan row CH-01, after the DEC-452 clause: "a GOD change of a person's `admitted_at` or `admitted_by` is refused `god:not_owner` at proposal, and the person's paired credentials stay valid only while the admission lasts (revision v0.27.3, DEC-457);".

Plan section 1, the new bullet: "The package of revision v0.27.3 (DEC-456, DEC-457; plan v0.36) comes as an ordered list with no dates (DEC-359). SDD-CH-01's T-CH01-01 gets one more change: a GOD change never alters a person's `admitted_at` or `admitted_by` (DEC-457, row CH-01), and the undo note of the end of an admission says that the revoked credentials stay revoked. SDD-AGT-01's T-AGT01-02 builds the three answers of DEC-456."

T-CH01-01, at the end of its task text: "(tasks v0.36, revision v0.27.3, DEC-457) a later migration adds the cause `user-admission` to the `users`-row refusal of `god_change`: a change of `admitted_at` or `admitted_by` is refused `[god:not_owner]` at proposal, with a test; the undo note of the `end_admission` operation in `god.ts` and `god_operations()` says that S's admit act admits the person again and that the revoked paired credentials stay revoked".

T-AGT01-02, after "and the head commit's SHA as its subject digest": "(tasks v0.36, revision v0.27.3, DEC-456) `raise_request` of kind `dangerous_merge` marks each earlier pending request of that kind for the same repository and pull request `stale` in the same transaction; the `gate2_accept` trigger closes a request of kind `acceptance` as it closes one of kind `gate2`; `who_grants` names S for an `approved_text_change` request whose subject has `constitution: true`."

T-RUN01-03, in place of "a push makes the request stale;": "after a push the runner raises a new request, which makes the earlier one stale (DEC-456);".

## 3. Questions for Gate 1

Q1. Which code refuses the GOD change of `admitted_at` or `admitted_by`?
- A. `god:not_owner`, never set aside, with the new cause `user-admission`, as for a `users` row's id and email. Trade-off: no GOD act can open the gap again.
- B. A settable rule code. Trade-off: a GOD act could set it aside, and the gap of review H1 comes back.
Recommendation: A. The manifest carries A.

Q2. Does a GOD delete of a person's `users` row need a rule too?
- A. No. A delete lists its dependents, and `paired_credentials` references `users`, so the delete removes the credentials with the row or is refused. No valid credential stays for a person whose row is gone.
- B. Yes: refuse a GOD delete of an admitted person's row.
Recommendation: A. The manifest carries A.

Q3. Do `admit_user` and `end_admission` run as a GOD act stay allowed?
- A. Yes. They are S's own acts with their own checks, and `end_admission` run as an act also revokes the credentials.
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

## 4. Where it lands, and the in-flight effect

The revision merges after revision v0.27.2. T-CH01-01 builds the refusal and the undo note in a later migration on the branch of the credential fix, after this Gate 1. T-AGT01-02 builds the three answers of DEC-456. No other task changes. No database push comes with this revision; each push keeps its own authorization (DEC-066).

## 5. Risks

- Until the fix merges, a GOD act can still end an admission without the revocation. This manifest does not know whether such an act was ever applied. Before the migration, the implementer reads the GOD record back for an applied change of a `users` row that names `admitted_at` or `admitted_by`, and reports any it finds.
- The undo note is a declared text in `god.ts` and in `god_operations()`. If a test pins its words, the implementer changes the test with the note.
- A request of kind `acceptance` and one of kind `gate2` for the same subject both close on one `gate2_accept`. That is Stephen's answer; the screens show both as granted.

## 6. Package candidate hashes

SHA-256 of each changed approved file at the package commit, as `git show <commit>:<path> | shasum -a 256` computes it. The manifest is not hashed here. Package commit: candidate 1, the commit that adds this manifest (the approved files are those of ea7e9c46d).

| File | SHA-256 |
|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | 7d3b1f695794decceeccc1af6ef082447ae78fcbc4135a4f8a44bc87cbb63f53 |
| `sdd/plan/plan.md` | d2aaf0d04ccf2f7fa2d836e2825cb57bded22c5879a83f9a0d3c882dcb2125f0 |
| `sdd/tasks/tasks.md` | 98c3e4f567c0bb5bae64695e0c9f29bdf1133cf72620e23df9353d347378f969 |
| `sdd/plan/adr/ADR-016-god-record.md` | 4d660ef1a3c3bb02f8a660cc933f3ddf67683f82cb9b66cc01dba877c0b83487 |
| `sdd/plan/adr/ADR-019-agent-account-inbox-runner.md` | 8b6728082a4f1e1dffc12825c031ffe79b8fd33a975bc82829bafe22c53274c6 |

## 7. Review history

None yet.
