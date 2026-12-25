---
id: REV-SDD-044
title: Revision v0.44 - change manifest (the audit of SDD-GOD-02 and Stephen's answers DEC-581 to DEC-584)
date: 2026-12-25
status: draft, candidate 1; not reviewed. The DEC and PRG numbers of this branch are provisional until it merges (DEC-178).
derives_from: the state audit of SDD-GOD-02 at 133e6f568 (GO-7, GO-8, GO-11, open items 2 and 6, the note on notices); the report of the builder of the audit fixes (impl/god02-audit-2026-12-25, cf44f4e39: questions 1 and 2); open item keys-reset-serving-interval (PRG-2413); Stephen's answers DEC-581 to DEC-584 (2026-12-25 09:26 +07)
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/revision-v044-2026-12-25
---

# Revision v0.44 - the audit of SDD-GOD-02 and Stephen's answers DEC-581 to DEC-584

## 0. Id, versions and what governs until Gate 1

Id REV-SDD-044. Proposed versions: spec v0.52, plan v0.54, tasks v0.58. The branch starts from the head of revision v0.43 after its Gate 1 (DEC-579, 20e70b22c), so spec v0.51, plan v0.53, tasks v0.57 and constitution v0.17 govern until this Gate 1. The constitution does not change.

Proposed scope for the Gate 1 verdict, only the parts that section 2 names: SDD-GOD-02 (items A, B, C, D, E, G, H), SDD-KEYS-01 (items F and G), SDD-GOD-03 (item D: T-GOD03-06 before the Gate 2 of SDD-GOD-02).

Each "Old" text is quoted from the approved texts at 20e70b22c, and occurs once there. The code named is the code at 133e6f568 unless a branch is named.

## 1. The items

| # | Item | Stephen | Build after Gate 1 |
|---|---|---|---|
| A | The approver of record of an agent's unattended act when an agent granted the role (GO-7) | DEC-581 | `propose_god_act` takes the grant entry's `approver_id`; the statement text; a migration |
| B | A proposed act whose holding changed has no exit (GO-8) | No: DEC-248 clause 4 settles it | `cancel_god_act` lets S cancel it; the GOD page lists it; a migration |
| C | ADR-016 point 4 against REQ-GOD-05 on the `handover` row (GO-11) | No: the ADR follows the spec and the code | None |
| D | The Gate 2 of SDD-GOD-02 and the parts that T-GOD03-06 builds (open items 6 and 2) | DEC-582 | None (an order of work) |
| E | An unattended GOD act tells nobody (the auditor's note) | DEC-583 | The notice job sends the email; a counter per person; a migration |
| F | Nothing stops the application from serving between the end of a recovery and `keys reset` (keys-reset-serving-interval) | No: REQ-KEY-08 settles the intent | `reset_provider_keys` skips the window guard only; the runbook line; a migration |
| G | A GOD change that ends an admission or an identity keeps the other rights (question 1 of the builder of the audit fixes) | DEC-584 | `end_god_holding` of 0242 widens to all that `end_admission` and `retire_service_identity` end; a migration |
| H | An entry whose act's row and subject are both deleted loses its project (question 2 of the builder of the audit fixes) | No: REQ-GOD-08 (B) settles it | A column of `god_record`, its digest and `god_entry_project`; a migration |
| V | Versions and headers | No | None |

## 2. The change

### A. The approver of record when an agent granted the role (GO-7; DEC-581)

Fact (checked at 133e6f568): the unattended branch of `propose_god_act` reads `granter_id` of the grant's entry and passes it to `god_apply_act` as approver. When agent A granted the role by a GOD act, A is the approver of record of agent B's unattended acts, also after S revokes A. The statement (god.ts:1094, migration 0158:1082) says "the person who granted this agent the override right". The grant's entry already names a person as approver in every case: a grant outside an act names S, and a grant by a GOD act names the act's approver (REQ-GOD-06, SPEC v0.39). Stephen chose "Người đã duyệt cấp quyền (Recommended)" (DEC-581).

Text:
- sdd/specs/sdd-first-gui/spec.md. Old: "Where a holder granted the role by a GOD act, the entry of an unattended act names that holder as approver in place of S." New: "Where a holder granted the role by a GOD act, the entry of an unattended act names that holder as approver in place of S. (P, revision v0.44, DEC-581) More exactly, it names the approver of the grant's entry (REQ-GOD-06). When the holder who granted is a person, that is the same person. When the holder who granted is an agent, that is the person who approved the GOD act that made the grant. So the approver of record of an act is always a person."
- sdd/specs/sdd-first-gui/spec.md. Old: "the holder (and, for an agent, the person who granted it the role)," New: "the holder (and, for an agent, the holder who granted it the role, and, for its unattended acts, the approver of record of REQ-GOD-04; revision v0.44, DEC-581),"
- sdd/specs/sdd-first-gui/spec.md. Old: "naming as approver the granter, the person who granted the role and so approved that statement (revision v0.26.8; S, unless the owner role was handed over or recovered after the grant)." New: "naming as approver the granter, the person who granted the role and so approved that statement (revision v0.26.8; S, unless the owner role was handed over or recovered after the grant). (Revision v0.44, DEC-581) When an agent granted the role, the approver is the approver of the grant's entry, as REQ-GOD-04 says."
- sdd/plan/adr/ADR-016-god-record.md. Old: "The granter is the person named in the grant's entry, who approved that statement: S, or a holder who granted by a GOD act (revision v0.29; D-082)." New: "The granter is the person named in the grant's entry, who approved that statement: S, or a holder who granted by a GOD act (revision v0.29; D-082). (Revision v0.44, DEC-581) The approver of record is the approver named in the grant's entry. It is the granter when the granter is a person, and the person who approved the granting act when the granter is an agent."
- sdd/plan/plan.md. Old: "with the person who granted the role as approver of record (revision v0.26.8)" New: "with the person who granted the role as approver of record (revision v0.26.8; revision v0.44, DEC-581: the approver of the grant's entry, a person also when an agent granted the role)"
- sdd/plan/plan.md. Old: "It names as approver of record of an unattended act the person who granted the role (REQ-GOD-09)." New: "It names as approver of record of an unattended act the person who granted the role (REQ-GOD-09; revision v0.44, DEC-581: the approver of the grant's entry)."

### B. A proposed act whose holding changed (GO-8)

Fact (the audit's probe P25): a person who holds GOD proposes an act that waits; S ends the person's admission; `cancel_god_act` refuses S (`god:not_act_party`); the person cannot sign in; `god_act_approval_state` answers `holding_changed`, so the act can never be applied. REQ-GOD-09 gives S the cancel only for a directed act whose token is not valid. A state with no exit breaks DEC-248 clause 4, so the text settles that it needs one. The smallest exit is the auditor's: S cancels it. Check for the build: whether the GOD page lists the proposed acts of others for S today.

Text:
- sdd/specs/sdd-first-gui/spec.md. Old: "S can cancel a directed act whose token is no longer valid." New: "S can cancel a directed act whose token is no longer valid. (Revision v0.44) S can also cancel a proposed act whose holding changed after its proposal (the holder's admission ended, the holding was revoked or the identity was retired), because that act can never be applied. The GOD page lists each such act for S, with the cancel control."
- sdd/plan/plan.md. Old: "and S's cancel of a directed act whose token is no longer valid." New: "and S's cancel of a directed act whose token is no longer valid (revision v0.44: and of a proposed act whose holding changed)."

### C. The `handover` row in ADR-016 (GO-11)

Fact: REQ-GOD-05 (SPEC v0.39) allows the `handover` row that `hand_over_org_admin` writes in the act that runs it. ADR-016 point 4 refuses every `handover` row. The code follows the spec (migration 0204, PRG-3860).

Text:
- sdd/plan/adr/ADR-016-god-record.md. Old: "a GOD act that adds a row of `installation_decisions` whose method is `first-owner`, `handover` or a method of the owner recovery;" New: "a GOD act that adds a row of `installation_decisions` whose method is `first-owner` or a method of the owner recovery, or a `handover` row other than the one that `hand_over_org_admin` writes in the act that runs it, with `god_act_id` naming that act (revision v0.44, as REQ-GOD-05 of SPEC v0.39 says);"
- sdd/plan/adr/ADR-016-god-record.md. Old: "point 4 amended in revision v0.43)" New: "point 4 amended in revision v0.43; points 4 and 5 amended in revision v0.44)"

### D. The Gate 2 of SDD-GOD-02 (open items 6 and 2; DEC-582)

Fact: the criteria of SDD-GOD-02 hold the lock-out and audit-trail sentences of REQ-GOD-04 and the two risks of the standing statement of REQ-GOD-03. T-GOD03-06 builds them (not started). Today an act that can lock S out runs without the sentence (`GOD_RISK_TEXT` is declared at god.ts:312 and not used). The audit of T-GOD02-08 (PRG-2919) is older than migrations 0177 to 0237. Stephen chose "Sau khi có hai cảnh báo (Recommended)" (DEC-582).

Text:
- sdd/tasks/tasks.md. Old: "Phase close: SDD-GOD-02 is offered to Gate 2 when T-GOD02-01 to -09 are reported complete with their evidence approved (C-40), their migrations are on staging with the remote suite passed, and the audit of T-GOD02-08 has no finding of medium or higher open." New: "Phase close: SDD-GOD-02 is offered to Gate 2 when T-GOD02-01 to -09 are reported complete with their evidence approved (C-40), their migrations are on staging with the remote suite passed, and the audit of T-GOD02-08 has no finding of medium or higher open. (Revision v0.44, DEC-582) The audit can be a later state audit of the package that covers its migrations at the candidate. T-GOD03-06 must also be reported complete, because the lock-out and audit-trail sentences of REQ-GOD-04 and the two risks of REQ-GOD-03 are criteria of this package and T-GOD03-06 builds them."

### E. The email of an unattended GOD act (DEC-583)

Fact: no approved text asks for a notice at a grant, a revocation or an act. An act of an unattended agent is applied at once, and no person reads its statement at that time. The notice job (ADR-012) is SDD's job (modules.ts: the jobs of SDD), it runs every 15 minutes, and it sends only when the mail settings are verified and the person's own email notices are on (`person_notice_settings.email_on`; no row means on; the switch is on My work and, while SDD is off, on My account). Stephen chose "Gửi email ngắn (Recommended)" (DEC-583); its "Hại" said that a person who turned email notices off gets no email. So the email follows that switch, and the Gate 1 question says that Stephen gets none if he turned his own notices off. It also goes only while SDD is on, because the notice job is SDD's.

Text:
- sdd/specs/sdd-first-gui/spec.md. Old: "This holds also when the admission of the granter has ended, because the statement is current while the grant is (REQ-GOD-03)." New: "This holds also when the admission of the granter has ended, because the statement is current while the grant is (REQ-GOD-03). (P, revision v0.44, DEC-583) Such an act tells its approver of record, and S when S is another person. The next run of the notice job (ADR-012) sends each of them one email with the number of acts applied this way since that person's last such email and the address of the GOD page. The email names no rule, subject or holder. It goes only when the person's own email notices are on (REQ-DAY-05) and the mail settings are verified, and only while SDD is on, as for a turn notice. Else nothing is sent, and the GOD page still lists each act."
- sdd/plan/adr/ADR-012-turn-notices.md. Old: "7. **No effect on acts.** Nothing an act does waits for or calls the mail path; the job is the only sender, so a failed or slow provider blocks no act (AC-DAY-04)." New: "7. **No effect on acts.** Nothing an act does waits for or calls the mail path; the job is the only sender, so a failed or slow provider blocks no act (AC-DAY-04). (Revision v0.44, DEC-583; spec REQ-GOD-09) The same run also sends the email of an unattended GOD act. It counts, for each approver of record and for S, the GOD record entries of acts applied at once under a standing statement after the newest entry that the job counted for that person. It sends one email with the count and the address of the GOD page, and nothing else. It keeps the newest entry counted for each person only after a send succeeds, so a failed send is counted again at the next run. Point 2 (the person's setting) and point 5 (the verified mail settings) apply as for a turn notice."
- sdd/plan/adr/ADR-012-turn-notices.md. Old: "status: proposed (revision v0.23; amended in revision v0.24; point 3 amended in revision v0.43)" New: "status: proposed (revision v0.23; amended in revision v0.24; point 3 amended in revision v0.43; point 7 amended in revision v0.44)"

### F. `keys reset` during a recovery (keys-reset-serving-interval, PRG-2413)

The two checks, made at 20e70b22c: (1) during a recovery no provider request is sent: the inference job's route answers 503 while a recovery is in progress (`maintenance_guard`; app/src/app/api/v1/cron/inference/route.ts), and that job is the server's only sender of provider requests; (2) `reset_provider_keys` starts with `perform maintenance_guard()`, which takes the lock of `maintenance_windows`, the owner lock and `maintenance_window_guard()`. The exception keeps the first two and skips only the window guard; the act functions already have a declared exception of this kind (DEC-386). So the text can make `keys reset --cause restored` the one write allowed during a recovery, and the operator runs it before the recovery ends. The maintenance sweep test names the exception.

Text:
- sdd/specs/sdd-first-gui/spec.md. Old: "(the command is a guarded write, refused while a recovery is in progress, so it runs once the restore has ended; SPEC v0.16)" New: "(the command is a guarded write; revision v0.44: it is the one write allowed while a recovery is in progress, so it runs before the recovery ends and the application serves; SPEC v0.16)"
- sdd/plan/adr/ADR-010-provider-keys.md. Old: "(`keys reset --cause restored`; a guarded write, refused while a recovery is in progress, revision v0.24)" New: "(`keys reset --cause restored`; a guarded write, revision v0.24; revision v0.44: the one write allowed while a recovery is in progress, so it runs before the recovery ends)"
- sdd/tasks/tasks.md. Old: "(a guarded write, refused while a recovery is in progress; tasks v0.21)" New: "(a guarded write, refused while a recovery is in progress; tasks v0.21; revision v0.44: the one write allowed while a recovery is in progress, and the line says to run it before the recovery ends)"

### G. A GOD change that ends an admission or an identity (DEC-584)

Fact (the builder of the audit fixes, impl/god02-audit-2026-12-25 at cf44f4e39, migration 0242): a GOD change that ends an admission (`users.admitted_at`) or an identity (`service_identities.retired_at`, `user_id`, or a delete) now ends the GOD holding with one revocation entry (`end_god_holding`). Memberships, paired devices, paired credentials, keys and requests of the person, and the service credentials of the identity, stay; the builder's probe showed that a membership and a service credential work again when the row is put back. REQ-KEY-09 names a GOD change of `admitted_at` as a way to end an admission (SPEC v0.38) and, one sentence later, says that a GOD change never ends one (revision v0.27.3). Stephen chose "Kết thúc tất cả (Recommended)" (DEC-584).

Text:
- sdd/specs/sdd-first-gui/spec.md. Old: "A GOD change of the person's `users` row never starts or ends an admission (REQ-GOD-05; revision v0.27.3, DEC-457)." New: "A GOD change of the person's `users` row never starts or ends an admission (REQ-GOD-05; revision v0.27.3, DEC-457). (Revision v0.44, DEC-584) Since SPEC v0.38 an act that names `god:not_owner` may change `admitted_at` (DEC-507). When such a change ends the admission, it ends in the same change what `end_admission` ends: the keys, the memberships, a GOD holding, the paired devices, the paired credentials and pairing authorizations, and the queued and handed-out requests. A later change that sets `admitted_at` again gives back none of them."
- sdd/specs/sdd-first-gui/spec.md. Old: "another act's row and a direction token (DEC-430)." New: "another act's row and a direction token (DEC-430). (Revision v0.44, DEC-584) A GOD change that sets `service_identities.retired_at`, or a GOD change or delete that ends an identity, ends in the same change what `retire_service_identity` ends: its credentials, a GOD holding and its requests. A later change that clears `retired_at` gives back none of them."
- sdd/plan/adr/ADR-016-god-record.md. Old: "so an admission starts only by `admit_user` and ends only by `end_admission`, each run directly or as an act;" New: "so an admission starts only by `admit_user` and ends only by `end_admission`, each run directly or as an act; (revision v0.44, DEC-584) under revision v0.29 an act that names `god:not_owner` may change `admitted_at`, and an end that it makes ends what `end_admission` ends; the end of an identity by a GOD change or delete ends what `retire_service_identity` ends; triggers on the changed rows call one function for each, and a later change gives nothing back;"

### H. The project of an entry whose subject is deleted too (REQ-GOD-08)

Fact (the builder of the audit fixes, GO-2): `god_entry_project` reads the project of an act's entry from the act's row, and from the entry's subject when a GOD act deleted the act's row. When the subject is deleted too, the entry has no project, and the project's members no longer read it. REQ-GOD-08 (B) says that a project's members read the entries whose subject is in that project. So the entry keeps the project that its subject had when it was written. No question: the B-level text settles it; the form is a column of the record.

Text:
- sdd/specs/sdd-first-gui/spec.md. Old: "S and every holder read the whole record; a project's members read the entries whose subject is in that project, wherever the set-aside rule's evidence would have shown." New: "S and every holder read the whole record; a project's members read the entries whose subject is in that project, wherever the set-aside rule's evidence would have shown. (P, revision v0.44) An entry keeps the project of its subject as it was when the entry was written. So the project's members still read the entry after a GOD act deletes the subject, the act's row, or both."
- sdd/plan/adr/ADR-016-god-record.md. Old: "content_gone boolean, cites_seq, prev_sha256, entry_sha256)`." New: "content_gone boolean, cites_seq, prev_sha256, entry_sha256)`. (Revision v0.44) A column `subject_project` holds the project of the entry's subject when the entry is written, or null. The canonical entry covers it for each entry written after its migration; an earlier entry keeps the project that `god_entry_project` reads."

### V. Versions and headers

Spec 0.51 to 0.52 (the version line, a "Decided for SPEC v0.52" paragraph after the one of v0.51, a source table row); tasks 0.57 to 0.58 (the version line, derives_from, a changelog row); plan 0.53 to 0.54 (the version line, derives_from).

## 3. Changes to the approved subject

| File | Items |
|---|---|
| sdd/specs/sdd-first-gui/spec.md | A, B, E, F, G, H, V |
| sdd/plan/plan.md | A, B, V |
| sdd/tasks/tasks.md | D, F, V |
| sdd/plan/adr/ADR-016-god-record.md | A, C, G, H |
| sdd/plan/adr/ADR-012-turn-notices.md | E |
| sdd/plan/adr/ADR-010-provider-keys.md | F |

## 4. The state rule (DEC-248)

| Item | States touched | Clauses |
|---|---|---|
| A | The approver of record of an unattended act | (2) one source: the grant's entry; (4) the statement names a person |
| B | A proposed act whose holding changed | (4) an exit for a state that had none |
| C | None | none |
| D | None | none |
| E | The count of unattended acts that a person was told about | (1) one counter per person; (3) the job is the only sender |
| F | The provider keys after a restore | (3) the guard keeps its lock order and skips only the window check for one declared writer |
| G | An admission or an identity ended by a GOD change | (3) every writer that ends it passes the same end, read again at use |
| H | The project of a GOD record entry | (1) declared once, when the entry is written |

## 5. Questions for Stephen

Asked by the coordinator on 2026-12-25 (AskUserQuestion toolu_01B2odt57grazAbMpktvZ4LK, shown 09:20:53 and answered 09:26:10 +07; verbatim in sdd/records/evidence/stephen-questions-2026-12-25.md):
- "Trách nhiệm" (item A): "Người đã duyệt cấp quyền (Recommended)" - DEC-581.
- "GOD-02" (item D): "Sau khi có hai cảnh báo (Recommended)" - DEC-582.
- "Báo GOD" (item E): "Gửi email ngắn (Recommended)" - DEC-583.
- "Ngừng quyền" (item G): "Kết thúc tất cả (Recommended)" - DEC-584.

No other question before the Gate 1 question. The Gate 1 question says in plain words, for item E, that the email goes only when Stephen's own email notices are on and only while SDD is on; for item G, that a person or an AI stopped by mistake through GOD must be added again to each project, pair again and save the AI keys again.

## 6. Items reviewed and not included

- GO-1 to GO-6, GO-9 and GO-10: code, tests, a screen or the guide (impl/god02-audit-2026-12-25).
- god03-act-entry-approver: resolved (PRG-3860). mod01-audit-monthly L-1: in v0.35. my-turn-agent-account, ch01-tools-agent-account, read-module-events-not-entitled: code.
- team01-full-proof-views (PRG-2413): DEC-248 clause 2 in the code, not text.

## 7. Path to governing and the build work (ordered, no dates; DEC-359)

1. An independent review of the candidate to 0 high, 0 medium and 0 low.
2. The Gate 1 question to Stephen, naming the package commit.
3. Build after Gate 1: A, B, E, F, G and H, each with a migration (G and H on the branch of the audit fixes or after it merges, because 0242 is there); the runbook line of F. D is an order of work: T-GOD03-06 before the Gate 2 question of SDD-GOD-02.

## 8. Review history

- Candidate 1: items A to H and V. Not reviewed yet.
