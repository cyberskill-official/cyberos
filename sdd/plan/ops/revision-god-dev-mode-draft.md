---
id: REV-SDD-GOD-DEV-MODE-DRAFT
title: Plan for the GOD developer mode revision - GOD with no limit (draft manifest)
date: 2026-12-07
status: DRAFT, revision 1. Not a package. It waits for an independent agent review, then for Stephen's answers to section 8, then for Gate 1. No approved file is changed by this plan. The revision gets its number when it goes to Gate 1.
derives_from: DEC-427 (Stephen's direction: GOD is developer mode, and every limit goes), DEC-426 (GOD read of a provider key row), DEC-422 (queue holder; journal kind), DEC-419 and DEC-420 (GOD change of person rows, as built), DEC-385 to DEC-387 (setting rules aside; maintenance), DEC-370 (who is S), DEC-357 (U-59 A, U-60 A), DEC-352 (the GOD record is append-only), DEC-350 (GOD over every rule), DEC-248 (state rule), DEC-409, DEC-410
owner: Stephen Cheng (answers to section 8; acceptance of the baseline delta; Gate 1; adoption under C-31 for the constitution); Claude (analyst, draft)
branch: analyst/dec-391-hold-2026-12-06
---

# Plan for the GOD developer mode revision

## 1. Intent

Stephen gave this direction on 2026-12-07 (DEC-427). His words: "bạn cứ hiểu như chế độ GOD là chế độ dev mode trong game vậy, được làm mọi thứ mà không bị ràng buộc gì" (gloss: understand GOD mode as the developer mode in a game: it can do everything, with no limit). He first chose to remove the three limits that no approved text asks for (audit rows 8, 9 and 17, Annex A). The analyst then told him that the approved texts ask for the other limits, and that two of them protect the owner: GOD cannot take away the power of S, and the GOD record is append-only, also for GOD. The analyst told him that a wrong act can then lock him out. He chose "Bỏ tuyệt đối tất cả" (gloss: remove absolutely all of them).

So this revision removes every limit on what a GOD act may do. A limit is a refusal that forbids a GOD act something that the data would allow. What stays is only what is a fact, not a rule (section 3). Section 8 asks the few points that his words and the texts do not settle.

Today baseline v0.7 D-065 already gives GOD every rule, with three exceptions: the GOD record is append-only (D-066), only S grants and revokes the role, and no GOD act skips the statement of the risks (U-60 A). Baseline v0.8 adds a fourth: the entitlement (D-070). The specification and the code then add the guards of those terms (audit rows 1 to 7, 10, 12 to 16, 18 to 23), and the code adds three limits that no text asks for (rows 8, 9 and 17). This revision removes the first two exceptions and their guards, and the three limits of the code. Section 8 asks about the statement (question 1) and the entitlement (question 2).

## 2. Approved sentences that limit GOD, and the new text

Line numbers are those of the files on this branch. A line of the specification is often one long paragraph, so each row names the sentence by its first words. "Settable" means: the refusal keeps its code, and a GOD act that names the code sets it aside, as for every other rule code (REQ-GOD-05). Rows marked "Q1", "Q2", "Q3" or "Q4" depend on the answer to that question of section 8; the new text shown is the recommended answer.

### 2.1 Baseline (frozen; the change is a new baseline delta, accepted before Gate 1)

| # | File:line | Sentence (first words) | Limit | New text |
|---|---|---|---|---|
| B1 | docs/product/baseline-v0.9.md:161 (D-065) | "It cannot set aside D-066, nor DEC-350's own terms as U-60 A states them" | The record is append-only; only S grants and revokes | A new D-row replaces this sentence: "A GOD act may set aside every rule, D-066 and the term that only S grants and revokes the role included. No GOD act skips the statement of the risks (Q1)." |
| B2 | docs/product/baseline-v0.9.md:161 (D-065, consequences) | "Anyone S grants it to can do anything the product or the repository can do, other than D-066 and DEC-350's own terms" | Same | "Anyone who holds GOD can do anything the product can do. What protects the organization is the statement of the risks, the record of each act, the backups outside the database and the operator's owner recovery (section 4), not a limit on the role." |
| B3 | docs/product/baseline-v0.9.md:161 (D-065) | "Under v0.8 one more thing is outside a GOD act: the entitlement" | Entitlement | Q2: no change (recommended). With Q2 B: the sentence goes. |
| B4 | docs/product/baseline-v0.9.md:162 (D-066) | "No act, a GOD act included, rewrites or deletes an entry; an attempt is refused, naming the rule" | The record is append-only for GOD | "No act other than a GOD act rewrites or deletes an entry. A GOD act may change or delete an entry. The act's own entry names each entry that it changes or deletes, with the digest of what was there before (Q3)." |
| B5 | docs/product/baseline-v0.9.md:166 (D-070) | "a GOD act never sets the entitlement aside, because it is CyberSkill's licence term" | Entitlement | Q2: no change (recommended). With Q2 B: "a GOD act may set the entitlement aside; the statement says that the module then runs without CyberSkill's licence." |
| B6 | docs/product/baseline-v0.9.md:301 | "Under v0.7 there are none beyond the append-only GOD record (D-065, D-066) and DEC-350's own terms" | Same as B1 | "Under the new delta there are none (Q1, Q2)." |
| B7 | docs/product/baseline-v0.9.md:325 | "with no limit on what it can do except that its own record cannot be rewritten and DEC-350's own terms as U-60 A states them" | Same as B1 | "with no limit on what it can do. Each act still has its statement of the risks and its approval (Q1)." |
| B8 | docs/product/baseline-v0.9.md:329 (proposal 1) | "A holder who is not S cannot grant or revoke the role, S's included (U-60 A, DEC-357)" | Only S grants and revokes | "S grants and revokes with no act. A holder who is not S grants or revokes the role, S's included, by a GOD act." |
| B9 | docs/product/baseline-v0.9.md:334 (proposal 6) | "D-066 makes that binding on GOD too, and DEC-178's correction of a row before its branch's first merge does not apply" | This repository's log is append-only for GOD | Q4: no change (recommended). |

### 2.2 Constitution (sdd/constitution.md; a new version, adopted under C-31)

| # | File:line | Sentence (first words) | Limit | New text |
|---|---|---|---|---|
| C1 | sdd/constitution.md:25 (C-05a) | "Only S grants and revokes it, and S's own holding ends only when S changes; a holder who is not S cannot grant or revoke the role, S's included, by a GOD act or otherwise (U-60 A)" | Only S grants and revokes | "S grants and revokes it with no act. A holder who is not S grants or revokes the role, S's included, by a GOD act. S's own holding ends when S changes or when a GOD act revokes it." |
| C2 | sdd/constitution.md:76 (C-32, "GOD over every rule") | "It cannot set aside three things: the GOD record is append-only (D-066); only S grants and revokes the role (C-05a); and no GOD act skips the statement of the risks (U-60 A)" | Three exceptions | "It may also set aside the GOD record's append-only rule and the rule that only S grants and revokes the role. No GOD act skips the statement of the risks (Q1)." |
| C3 | sdd/constitution.md:76 (C-32) | "The role carries no other restriction: no excluded rule beyond these three" | Same | "The role carries no restriction: no excluded rule, no wait for anyone other than the act's approver, no second approval." |
| C4 | sdd/constitution.md:76 (C-32, "The GOD record") | "No act, a GOD act included, rewrites or deletes an entry; an attempt is refused, naming the rule" | Append-only for GOD | As B4. |
| C5 | sdd/constitution.md:76 (C-32, "In this repository") | "DEC-178's correction of a row before its branch's first merge does not apply to such a row, which only a new row corrects" | This repository's log | Q4: no change (recommended). |

C-07, C-08, C-14, C-17 and C-30 already let a GOD act set them aside (v0.11 text), so they do not change.

### 2.3 Specification (sdd/specs/sdd-first-gui/spec.md)

| # | File:line | Sentence (first words) | Limit | New text |
|---|---|---|---|---|
| S1 | spec.md:771 (section 26, opening) | "with no limit on what it can do except that its own record cannot be rewritten and that only S grants and revokes the role and no act skips the statement of the risks" | Three exceptions | "with no limit on what it can do. No act skips the statement of the risks (Q1)." The sentence on the entitlement: Q2. |
| S2 | spec.md:78 (permissions table, grant or revoke GOD) | "a holder who is not S never grants or revokes, also not by a GOD act" | Only S grants and revokes | "a holder who is not S grants or revokes by a GOD act that sets aside `god:not_owner`" |
| S3 | spec.md:79 (permissions table, hand over the owner role; cancel a pending owner recovery) | "S only" | Who is S | "S, or a holder by a GOD act that sets aside `god:not_owner`" |
| S4 | spec.md:85 (permissions table, correct a GOD record entry) | "S only, in a signed-in session. ... The refusal of anyone else has its own `god:` code" | Only S corrects | "S, in a signed-in session, or a holder by a GOD act that sets that code aside" |
| S5 | spec.md:86 (permissions table, another answerable person) | "S only, in a signed-in session" | Only S | Same form as S4. |
| S6 | spec.md:87 (permissions table, revoke a direction token) | "The token's person or S, in their signed-in session" | Who revokes | Add: "or a holder by a GOD act". |
| S7 | spec.md:189 (state table, GOD record entry) | "Recorded; immutable for everyone, GOD included" | Append-only for GOD | "Recorded; immutable for everyone except a GOD act, whose own entry names each entry it changes or deletes" |
| S8 | spec.md:207 (protected operations, grant or revoke GOD) | "S only" | Only S | "S, or a holder by a GOD act" |
| S9 | spec.md:773 (REQ-GOD-01) | "Only S grants and revokes: a holder who is not S cannot grant the role or revoke anyone's, S's included, also not by a GOD act. S's own holding as S ends only when S changes" | Only S grants and revokes | "S grants and revokes with no act. A holder who is not S grants the role, or revokes anyone's, S's included, by a GOD act that sets aside `god:not_owner`. S's holding as S ends when S changes or when a GOD act revokes it." |
| S10 | spec.md:774 (REQ-GOD-02) | "it can never sign in, be admitted or be S, and no GOD act sets aside that it is never S" | An identity is never S | "It can never sign in or be admitted, because it has no sign-in account (a fact). A GOD act may make it S; the act's statement says that the acts of S that need a signed-in session then have no person who can do them (section 4)." |
| S11 | spec.md:774 (REQ-GOD-02, answerable-person changes) | "No one changes or deletes such a record, and no GOD change or delete alters it" | Record excepted from GOD | "No one changes or deletes such a record, except by a GOD act." |
| S12 | spec.md:774 (REQ-GOD-02) | "No GOD act sets them aside, because only S changes who directs an identity's acts" | Only S | "A GOD act may set them aside." |
| S13 | spec.md:776 (REQ-GOD-04) | "No GOD act skips the statement (U-60 A)" | The statement | Q1: no change (recommended). |
| S14 | spec.md:777 (REQ-GOD-05) | "It cannot set aside REQ-GOD-06 or the terms of REQ-GOD-01 and REQ-GOD-04 that U-60 A names." | Two terms and the record | "It may set aside every rule, the append-only rule of REQ-GOD-06 and the terms of REQ-GOD-01 included. No act skips the statement of REQ-GOD-04 (Q1)." |
| S15 | spec.md:777 (REQ-GOD-05) | "Who is S is one of those terms ... raise `god:not_owner`, which no act sets aside;" | Who is S | "... raise `god:not_owner`, which is settable; the statement of an act that names it carries the lock-out sentence (section 4)." |
| S16 | spec.md:777 (REQ-GOD-05) | "nor are the refusals that the act functions (...), `grant_god`, `revoke_god`, the correction of a GOD record entry and the change of an identity's answerable person ..., the subject digest's read and the direction token's functions ... raise themselves" | Never list | "The refusals that decide an act's own proposal, approval, cancellation and use stay outside the act: who may propose, approve, cancel or use it, its state, its staleness and its direction token (section 3, Q1). The refusals of `grant_god`, `revoke_god`, the correction of an entry, the change of an answerable person and the direction token's expiry are settable, and these functions are declared operations of the act." |
| S17 | spec.md:777 (REQ-GOD-05) | "and no GOD change or delete starts, ends or alters a holding, and no GOD act changes who is S (revision v0.26.6, DEC-393 ...)" | Holdings and who is S | "a GOD change or delete may start, end or alter a holding, and a GOD act may change who is S, the owner's handover included." |
| S18 | spec.md:777 (REQ-GOD-05) | "every record kind of the module declaration (REQ-MOD-02) has a GOD change and a GOD delete, except that none applies to a row of a GOD holding, of the owner role or of a service identity ... the GOD record, a GOD act and a direction token are never the subject of a GOD change or delete" | Excepted rows and tables | "every table of the database has a GOD read, a GOD change and a GOD delete, with no excepted row or table. An act names a row by the table and its primary key, of any type, the journal included. A database constraint that a change breaks (a foreign key, a unique key, a check) is a fact: the act fails with the constraint's not-a-rule code and changes nothing. No GOD change is refused for a `users` row's id or email, or for an admission of an account that has no sign-in." |
| S19 | spec.md:777 (REQ-GOD-05, declared operations) | "except those declared outside it: ... `grant_god` and `revoke_god`, the correction of a GOD record entry and the change of an identity's answerable person ..., the owner's handover (which changes who is S and is never done by a GOD act ...)" | Operations outside the act | Remove `grant_god`, `revoke_god`, the correction, the change of answerable person, the revocation of a direction token and the owner's handover from the list. They become declared operations of the act. |
| S20 | spec.md:777 (REQ-GOD-05) | "Under SPEC v0.23 it also never sets aside the entitlement" | Entitlement | Q2: no change (recommended). |
| S21 | spec.md:778 (REQ-GOD-06) | "No act, a GOD act included, rewrites or deletes an entry: an attempt is refused, naming the rule" | Append-only for GOD | "No act other than a GOD act rewrites or deletes an entry: an attempt without one is refused, naming the rule. A GOD act may change or delete an entry; its own entry names each changed or deleted entry by its number, with the digest of what was there before (Q3)." |
| S22 | spec.md:778 (REQ-GOD-06) | "Only S records a correction" and "The refusal of anyone but S has its own `god:` code, which no GOD act sets aside" | Only S corrects | "S records a correction with no act. A holder records one by a GOD act that sets aside that code." |
| S23 | spec.md:779 (REQ-GOD-07) | "Each check verifies the chain from the first entry, finds no gap in the numbers" | A changed entry is always a break | Add: "An entry that a GOD act changed or deleted is not a break when a later act entry names it with the digest it had; the check reports it as a warning that names the act (Q3)." |
| S24 | spec.md:781 (REQ-GOD-09) | "The token's person, or S, can revoke the token in their signed-in session" | Who revokes | Add: "or a holder by a GOD act". |
| S25 | spec.md:783 (REQ-GOD-11) | "`god_record_append_only`, `not_owner` ..." among the codes, with the codes never set aside | Never list | `god_record_append_only` and every cause of `not_owner` move to the settable codes. |
| S26 | spec.md:784 (REQ-GOD-12) | "DEC-178's correction of a row before its branch's first merge does not apply to it; only a new row corrects it" | This repository's log | Q4: no change (recommended). |
| S27 | spec.md:505 (AC-GOD-01) | "A holder who is not S trying to grant the role, or to revoke S's or another holder's, including by a GOD act whose statement was approved, is refused naming the rule" | Only S grants and revokes | "A holder who is not S who tries to grant the role, or to revoke S's or another holder's, without a GOD act is refused, naming the rule; with an applied act that sets aside `god:not_owner` the grant or revocation succeeds, and the act's entry and the grant's or revocation's entry are both in the record." |
| S28 | spec.md:507 (AC-GOD-03) | "Changing or deleting a GOD record entry through the application is refused, naming the rule, for S, for a GOD holder and for an agent holding GOD" | Append-only for GOD | "Changing or deleting a GOD record entry without a GOD act is refused, naming the rule, for S, for a holder and for an agent holding GOD. A GOD act that names the entry changes or deletes it; the act's entry names the entry and the digest it had, and the check reports a warning that names the act, not a break (Q3)." The fixture sentences on direct database access stay. |
| S29 | spec.md:534 (AC-96) | "the request of anyone but S, and a request with a paired credential or an agent account's credential, is refused" | Only S corrects | "... is refused without a GOD act; with an applied act that sets that code aside, the correction is recorded." |
| S30 | spec.md:535 (AC-97) | "a GOD change or delete of that record is refused" | Record excepted from GOD | "a GOD change or delete of that record succeeds and adds its entry" |
| S31 | spec.md:520 (AC-ENT-01) | "a GOD act to switch EVOLVE on is refused naming the same code" | Entitlement | Q2: no change (recommended). |
| S32 | spec.md:816 (REQ-ENT-04) | "A GOD act never sets the entitlement aside, because it is CyberSkill's licence term" | Entitlement | Q2: no change (recommended). |
| S33 | spec.md:680 (REQ-KEY-08) and spec.md:470 (AC-KEY-03) | "It is never part of a screen, an API answer, ..." | A GOD read of a key row | Add the qualification of DEC-426: "A GOD read of a key row returns its stored form (ciphertext, nonce and key-encryption-key version); no answer returns the plain key (section 3, item 1)." This closes spec-debt-DEC-426. |

### 2.4 Plan, ADRs and tasks

| # | File:line | Sentence (first words) | Limit | New text |
|---|---|---|---|---|
| A1 | sdd/plan/adr/ADR-016-god-record.md:18 (point 1) | "the trigger on `org_admins` refuses a row naming an identity `[god:not_owner]`, which no act sets aside" | An identity is never S | "... `[god:not_owner]`, unless an applying act sets that code aside." |
| A2 | ADR-016:18 (point 1) | "`service_identity_answerable_changes` ..., immutable, a record kind of the core, which no GOD change or delete alters" | Excepted record | "... which only a GOD change or delete alters." |
| A3 | ADR-016:18 (point 1) | "These codes are on the never list, because only S changes who directs an identity's acts" | Never list | "These codes are settable." |
| A4 | ADR-016:23 (point 1a) | The point does not say whether a person may hold a queuing act; the code refuses one with `god:queue_holder_not_identity` (DEC-422) | A person cannot queue an AI job by an act (audit row 12) | "A person may hold a queuing act. The act's fields on the job are set only for a service identity, and `expire_jobs` queues a person's job again as it does any job (DEC-422 option 2)." This closes spec-debt-DEC-422 by the new answer. |
| A5 | ADR-016:23 (point 1a) | "the claim never hands an identity such a job (a filter, with no code)" | Attested job filter (audit row 13) | "the claim filter is a rule with a declared code; a queuing act that names it lets the identity claim the job, and the statement says that the job runs with no attestation." |
| A6 | ADR-016:27 (point 2) | "both refuse anyone but S `[god:not_owner]`, also inside a GOD act (the set-aside function never answers yes for that code)" | Only S grants and revokes | "both refuse anyone but S `[god:not_owner]` unless an applying act sets that code aside." |
| A7 | ADR-016:28 (point 3) | "`create_direction_token` refuses an expiry more than 90 days ahead with a `god:` code on the never list"; "Its refusals carry `god:` codes on the never list" | Never list | "... with a settable `god:` code"; "Its refusals carry settable `god:` codes, except those that decide an act's own state (Q1)." |
| A8 | ADR-016:28 (point 3) | "A trigger on `god_acts` ... allows only the declared changes" | A GOD act row is never a subject (audit rows 7 and 22) | Add: "It also allows a GOD change or delete of another act's row by an applying act that names that row. The applying act's own row stays refused (`core:invariant`), because the act is being written in that transaction." |
| A9 | ADR-016:29 (point 4) | "Nor do the act functions, `grant_god`, `revoke_god`, `god_subject_digest`, `create_direction_token`, `revoke_direction_token`, `correct_god_entry` and `set_answerable_person`" | Never list | "Nor do the act functions, for the refusals that decide an act's own proposal, approval, cancellation and use. `grant_god`, `revoke_god`, `revoke_direction_token`, `correct_god_entry`, `set_answerable_person` and the owner's handover ask `god_set_aside`." |
| A10 | ADR-016:29 (point 4) | "a refusal of who is S (who is or becomes S) is a cause of `god:not_owner`" with the code never set aside | Who is S | The sorting stays; `god:not_owner` is settable. |
| A11 | ADR-016:29 (point 4) | The journal clause ("the journal check will report the break") with no case that can occur (DEC-422, second gap) | The journal is not a subject (audit row 9) | "An act names the journal by its entry number. `journal_immutable` is a settable code. The journal check reports the break that such an act makes, naming the act." This closes revision-god-journal-kind. |
| A12 | ADR-016:30 (point 5) | "A `BEFORE UPDATE OR DELETE` trigger and a `BEFORE TRUNCATE` trigger raise `[god:god_record_append_only]` always: they never call `god_set_aside`, so no act opens them (D-066)" | Append-only for GOD | "The update and delete trigger calls `god_set_aside` with the entry as subject. The truncate trigger stays a refusal, because a truncate names no row and an act names one subject (section 3, item 5). A GOD delete may still remove every entry, one act for each." |
| A13 | ADR-016:30 (point 5, the check) | The chain check reports every changed entry as a break | Same | The explained change of Q3, in `app/src/ops/godRecord.ts` and `app/installer/god-anchor.mjs`. |
| A14 | ADR-016:30 (point 5, correction) | "`correct_god_entry` ... S's only" (with T-GOD02-09) | Only S corrects | Settable, as S22. |
| A15 | sdd/plan/adr/ADR-010-provider-keys.md:27 (point 3) and :30 (point 6) | No answer returns a key or the ciphertext | A GOD read of a key row | The qualification of DEC-426, as S33. |
| A16 | sdd/plan/adr/ADR-018-entitlement.md:17 (point 5) and :22 (consequences) | "which no GOD act sets aside" | Entitlement | Q2: no change (recommended). |
| P1 | sdd/plan/plan.md:54 | "every act, grant and revocation is an entry in an append-only, chained record" | Append-only for GOD | "... in a chained record that only a GOD act changes, each change named by the act's own entry" |
| P2 | sdd/plan/plan.md:349 to 352 (verification rows GOD-01 to GOD-04) | The refusals of AC-GOD-01 and AC-GOD-03 | Same as S27, S28 | The new cases of S27 and S28, and the lock-out drill of task 10 (section 5). |
| P3 | sdd/plan/plan.md (new section) | - | - | The mechanism of this plan: settable codes, the explained change, the lock-out drill, and the order of section 9. |
| T1 | sdd/tasks/tasks.md:487 (section 34, opening) | "keeps each act, grant and revocation in an append-only chained record no one can change" | Append-only for GOD | "... in a chained record that only a GOD act changes" |
| T2 | sdd/tasks/tasks.md:491 (T-GOD02-01) | "and the codes never set aside" | Never list | No change to the row: it is reported complete. The new package's task 1 changes the list. |
| T3 | sdd/tasks/tasks.md:502 (T-GOD02-09) | "`correct_god_entry` is S's only"; "`set_answerable_person` is S's only"; "immutable, declared to the core and excepted from GOD change and delete"; "on the never list" | Only S; excepted record; never list | No change to the row (section 6): T-GOD02-09 builds to its approved text, and the new package's tasks 2 and 3 change its codes. |
| T4 | sdd/tasks/tasks.md (new section) | - | - | A new package (the analyst proposes the key SDD-GOD-03, question 6) with the tasks of section 5. |

## 3. What stays, and why it is a fact, not a rule

These are not limits that a rule makes. No act can change them, because the act has no means to do so. The texts state each one as a fact.

1. The plain key (audit row 24). A provider key is stored as ciphertext. The key-encryption key is outside the database, in the hosting secret store (ADR-010 point 2). A GOD act runs inside the database, so it has no means to decrypt a key. A GOD read of a key row returns the stored form, as built (DEC-426), never the plain key. `core:key_unavailable` stays a not-a-rule code.
2. The act's own entry. Each act adds its entry when it is applied, in the same transaction as its change. An act cannot change or delete its own entry, because the entry does not exist when the act's operation runs. A later act may delete it, but that later act adds its own entry. So the GOD record always keeps the entry of the last act that changed it. The record still exists as a log: each grant, revocation, act and correction adds one entry. Only the earlier entries can go, each by an act that is recorded.
3. Copies outside the database. The 30-minute exports, the daily backups, the mirror, the Blob store's receipts and manifests, git history and copies already made are outside the database. A GOD act changes and deletes rows of the database only, so these copies keep what the record held when they were made (REQ-GOD-05, the sentence on what a delete keeps).
4. The caller's identity. A request without a valid session or credential has no holder, so no act applies to it. An expired or ended credential stays refused (`credential_expired`, AC-89).
5. One subject for each act. An act names one row (REQ-GOD-05, "Each declared operation names one subject kind"). A truncate names no row, so the truncate trigger of the GOD record stays. `installation` and `job_route` are not tables, so a delete cannot name them (audit row 21).
6. The not-a-rule codes (audit row 11): a record that does not exist (`record_missing`), an input of the wrong shape (`input_shape`), an internal invariant (`invariant`), a key that cannot be read (`key_unavailable`), and the owner-email facts. A database constraint that a GOD change breaks joins them with its own not-a-rule code.
7. The act's own mechanism (Q1, recommended answer A). The refusals that decide an act's own proposal, approval, cancellation and use: who proposes (a holder), who approves (REQ-GOD-04), the act's state, staleness of its subject or statement, once-only use, and the direction token that tells a directed act from an unattended one (REQ-GOD-09). An act cannot set aside the checks of its own approval, because it is not applied before they pass. The analyst classes these as the way an act works, not as limits on what it may do. Audit rows 14, 15, 16, 18, 20 and 22 (the state steps) are in this item. Question 1 asks Stephen to confirm it.

## 4. Residual risks

Stephen accepted these risks when he chose "Bỏ tuyệt đối tất cả" (DEC-427). The revision states them in plain words, in the new baseline R-row and in the statement of each act that can cause them.

1. S is locked out. A GOD act can revoke S's holding, hand the owner role to another person, make a service identity S, end S's admission, change S's `users` row (its email or its id), delete S's `org_admins` row or change `installation_settings`. An agent that holds GOD and acts where no person directs the session can do this under the standing statement, with no person present. After such an act, S may have no way to act in the application.
2. The audit trail is lost. A GOD act can change or delete GOD record entries, GOD act rows, direction tokens and the request log. Then the application no longer shows who answered for an earlier act. Item 3.2 still holds: the record keeps the entry of the last act that changed it.
3. A GOD act can break the application's own records in a way that later operations do not expect, for example a holding with no `users` row. Database constraints stop some of these (section 3, item 6), not all.
4. The entitlement (only with Q2 B): every installation's S holds GOD, so every customer can switch on a module that CyberSkill did not license.

Recovery paths that the existing texts already give:

1. The installer's owner recovery (REQ-DIST-14, REQ-DIST-15, AC-65). The operator, on the server, names an email, the operator and a reason. The named person's next verified sign-in makes that person the only S. It runs outside the application with the operator's database connection, which no GOD act can remove. AC-65 refuses it where no S has ever existed; then the first-owner step applies (REQ-DIST-07). Task 10 tests each lock-out act against this path.
2. A restore from a backup (ADR-004; `app/installer/restore-export.mjs`). It brings the database back to a 30-minute export made before the act. Data written after that export is lost. The restore adds its `restore` entry and its receipt (REQ-GOD-07).
3. The backups and the Blob store keep the record as it was (section 3, item 3), and the nightly check names each change that an act made (Q3).
4. The statement of the risks (Q1, answer A). Before an act that can lock S out or remove entries, the approver reads a declared sentence that names that risk and the recovery path. This is a warning, not a refusal.

## 5. Implementation tasks (an ordered list, no dates)

The tasks change `app/` on top of SDD-GOD-02 as merged. Task ids are provisional (T-GOD03-nn). One branch, one pull request, one commit for each task (DEC-409). Each task names the tests that pin the old limits; each such test changes so that the refusal without an act stays, and the same call with an applied act that names the code succeeds and adds its entry. The test lists come from `git grep` on branch `impl/sdd-god-02-rest` at 14b9b85ec.

1. The declaration. `app/src/domain/god.ts`: `GOD_NEVER_SET_ASIDE` and `GOD_STATUS_NEVER_CODES` keep only the codes of section 3, item 7 (and the entitlement code with Q2 A). `not_owner` (each cause in `GOD_NOT_OWNER_CAUSES`), `god_record_append_only`, `session_only`, the direction token's expiry code, the codes of the correction and of the answerable-person change become settable, each with its sentence and undo note. Their sentences no longer say "also not by a GOD act". `queue_holder_not_identity` goes (task 5). A declared risk sentence for lock-out and one for record loss. `errors.ts` reads the result. Tests: `god_declaration.test.ts` (the never-list cases), `value_sets.test.ts`, `ui/plain_language.test.ts`, `team_wording_db.test.ts`.
2. Who is S and the holdings. Migration `god_owner_acts` (its number taken at merge): each raise of `god:not_owner` asks `god_set_aside` (in `grant_god`, `revoke_god`, the owner's handover, the cancel of an owner recovery, the `org_admins` trigger `owner_never_service`, `users_kind_fixed`, `set_first_owner_email`'s closed step, `end_admission` for S or a holder, and the register, retire and rotate functions of an identity; audit rows 1, 4, 5 and 19). `grant_god`, `revoke_god`, the owner's handover, `correct_god_entry`, `set_answerable_person` and `revoke_direction_token` become declared operations of the act in `god_operations()`, and the route `/api/v1/god/acts` accepts them. Tests that pin `god:not_owner`: `god_grants.test.ts`, `api/god_grants.test.ts`, `api/owner_handover.test.ts`, `api/owner_recovery.test.ts`, `first_owner.test.ts`, `api/first_owner.test.ts`, `api/admission_end.test.ts`, `api/service_identities.test.ts`, `service_actor.test.ts`, `god.test.ts`, `god_acts.test.ts`, `api/god_acts.test.ts`, `god_set_aside_core.test.ts`, `god_set_aside_sdd.test.ts`, `keys_scan.test.ts`.
3. The GOD role's own rows as subjects. Migration `god_record_acts`: the GOD record's update and delete trigger asks `god_set_aside` with the entry as subject (the truncate trigger stays, section 3, item 5); the `god_acts` trigger allows a GOD change or delete of another act's row (A8); `god_direction_tokens`, `god_holders`, `org_admins`, `service_identities`, `service_credentials`, `service_identity_answerable_changes`, `installation_settings`, `shell_handovers` and the `users` rows of S, of a holder and of an identity become subjects of `god_change` and `god_delete` (the exclusions at `0148_god_acts.sql` lines 327 to 333 and `0153_god_change_delete.sql` lines 50 to 123 go; audit rows 2, 3, 5, 6, 7, 22 and 23). Tests: `god_record.test.ts`, `db/god_chain.test.ts`, `god_acts.test.ts`, `god_read.test.ts`, `privilege-catalog.ts`, `api/god_acts.test.ts`.
4. Every table a subject. `god_read`, `god_change` and `god_delete` name a row by its table and its primary key of any type (a composite key as one JSON object), so the 16 tables with no `uuid` id column (audit row 8) and the journal (audit row 9, `journal_immutable` settable) are subjects. The schema test fails on a table that an act cannot name. Tests: the `core:input_shape` cases on GOD subject kinds in `god_acts.test.ts`, `api/god_acts.test.ts`, `god_read.test.ts`, `god_set_aside_core.test.ts` and `god_set_aside_sdd.test.ts`.
5. The scope of a rule. (a) A person may hold a queuing act (A4; audit row 12; DEC-422 option 2). (b) The set-aside counts in every project that the act names, and an override of another project can be set aside (audit row 17; `0152_god_sdd_guards.sql` lines 462 to 476 and 2771). (c) The claim filter of an attested local job becomes a rule with a declared code (A5; audit row 13). (d) The remaining codes of audit row 10 that are rules answer `god_set_aside`. Tests: `god_identity_inference.test.ts`, `god_set_aside_sdd.test.ts`, `god_agent_acts.test.ts`, `api/god_job_routes.test.ts`.
6. The check of the record. `app/src/ops/godRecord.ts` and `app/installer/god-anchor.mjs` read an act entry that names changed or deleted entries and report each as an explained change: a warning that names the act. The backup rules (`backup_not_contained`, `backup_regressed`) use the same explanation (Q3). Tests: `db/god_chain.test.ts`, `api/god_check.test.ts`, `installer/restore_god.test.ts`, `installer/upgrade_god.test.ts`.
7. The statement and the screens. The statement of an act that names `god:not_owner` carries the lock-out sentence and the recovery path; an act on the GOD record carries the record-loss sentence and says what stays (section 3, items 2 and 3). The GOD record screen shows an explained change. Tests: `ui/god_statement.test.ts`, `ui/god_badges.test.ts`, `api/god_record_read.test.ts`.
8. The entitlement, only with Q2 B: the entitlement code becomes settable and the accepted files and the installation id become subjects. Tests: the SDD-ENT-01 tests when they exist, `modules_off.test.ts`, `modules_switch.test.ts`. With Q2 A there is no task 8.
9. The key read (DEC-426). The header of `api/keys_never_returned.test.ts` and the scan of `keys_scan.test.ts` accept the stored form in the answer of a GOD read of a key row and still fail on the plain key.
10. The lock-out drill. A test for each lock-out act of section 4 item 1 (S's holding revoked by a holder's act; the owner role handed to another person by an act; an identity made S; S's admission ended; S's `org_admins` row deleted; S's email changed; `installation_settings` changed; every `org_admins` row deleted): after the act, the installer's owner recovery, or the first-owner step where AC-65 refuses the recovery, gives the installation an S again. Tests: `installer/recover_owner.test.ts`, `api/owner_recovery.test.ts`, `first_owner.test.ts`.
11. State audit and guides. An independent agent audit of the changed states against DEC-248, findings of medium or higher fixed before the Gate 2. The operator guide gets the lock-out recovery and the record restore. The owner's guide says what developer mode means and names the risks of section 4.

Order: 1, 2, 3, 4, 5, 6, 7, then 8 (only with Q2 B), 9, 10 and 11. Tasks 2 to 4 each need task 1. Task 6 needs task 3. Task 10 needs tasks 2 and 3.

## 6. The GOD batch in flight

The GOD batch is on branch `impl/sdd-god-02-rest` (not yet a pull request). It carries T-GOD02-04c and T-GOD02-05 to the approved text of revision v0.26.8. T-GOD02-08 (state audit and guides) and T-GOD02-09 (state gaps) are not started.

Recommendation: the batch ships to the current approved text, and this package follows after its own Gate 1. Reasons:

1. The batch is many review rounds deep. A change of its target now restarts those rounds.
2. Every change of this package is a change of a code's category (never set aside to settable) or the removal of an exclusion. Each one is small and separate, on top of the batch's code. The batch's tests then show the old limits, and task 1 to task 5 change each test in one place.
3. Implementation may not run ahead of Gate 1 (C-15). Code that removes the limits before the texts change would conflict with the approved text that the batch's own review checks.

A smaller order is not safer for the batch itself. Two points of order are safer for the work after it:

1. T-GOD02-09 builds to its approved text, with its `god:` codes on the never list. Task 1 of this package then moves those codes. The other order (T-GOD02-09 waits for this package) saves a few lines, but it holds the state-gap fixes that REC-AUDIT-006 asked for.
2. T-GOD02-08's state audit runs on SDD-GOD-02 as approved. The state rule asks for a whole-application audit before each Gate 2 candidate, so task 11 audits the states again after this package. The analyst does not recommend that T-GOD02-08 waits, because SDD-GOD-02 can go to its Gate 2 before this package.

## 7. Changes outside the approved texts

1. `sdd/records/standing.md`: the lines of DEC-350, DEC-352, DEC-357, DEC-422, DEC-426 and DEC-427 change when the package passes Gate 1.
2. The operator guide and the owner's guide (task 11).
3. `AGENTS.md` does not change: its GOD sentences are about how agents treat an override in this repository, not about the product's limits.

## 8. Questions before Gate 1

Stephen's words settle that every limit goes. These six points are not settled by his words or by the texts.

1. The act's own mechanism: the statement of the risks (REQ-GOD-04, "No GOD act skips the statement", a term of U-60 A that the analyst did not name to Stephen), the standing statement of an agent's grant (REQ-GOD-03), staleness, once-only use and the direction token (section 3, item 7; audit rows 14, 15, 16, 18, 20 and 22).
   - (A) Keep them as the way an act works (recommended). They do not forbid any change; they are how an act gets its approver, its statement and its entry. Without them there is no record of who answered for an act, and no place to warn of the lock-out. Trade-off: one confirmation step for each act.
   - (B) Remove them too: a holder may apply an act with no statement and no approval step, and the act still adds its entry. Trade-off: faster, as in a game's developer mode, but no warning before a lock-out act, and an agent's act has no person or standing statement behind it.
2. The entitlement (D-070, REQ-ENT-04, audit row 25). Stephen's words "Bỏ tuyệt đối tất cả" cover it, but the analyst did not state its effect on CyberSkill's licence.
   - (A) Keep it outside a GOD act (recommended). It is CyberSkill's licence term, not one of an installation's rules. Every customer's S holds GOD, so without it every customer can switch on every module with no licence. CyberSkill's own installation holds a file that names every module, so it does not limit Stephen in practice. Trade-off: one exception to "no limit".
   - (B) Remove it, as his words literally say. Trade-off: the entitlement then binds no installation whose S uses GOD, and section 4 item 4 becomes a residual risk.
3. How a GOD change or delete of a GOD record entry shows in the nightly check (REQ-GOD-07).
   - (A) An explained change (recommended). The act's entry names each entry it changed or deleted, with the digest it had. The check verifies the chain with those digests and reports a warning that names the act; a backup that holds the old entry is explained the same way. A change by direct database access with no act stays a break. Trade-off: the check gets one more rule.
   - (B) The act writes the chain again from the changed entry on. Trade-off: the record reads as intact, but every kept backup and the anchor in each export then disagree with it, and the check reports `backup_not_contained` for each.
   - (C) No change to the check: each changed entry stays a break, with the operators' critical alert every night. Trade-off: no code change, but the alert no longer tells a real break from a recorded act.
4. This repository's decision log, which is this repository's GOD record (REQ-GOD-12, C-32 "In this repository", baseline proposal 6).
   - (A) No change (recommended). The log stays append-only. Git history keeps every version of the file anyway, and `status.py`, custody and the archive hashes depend on rows that do not change. Stephen's words are about GOD in the product. Trade-off: a GOD row in this repository corrects an earlier row only by a new row, as today.
   - (B) A decision row in Stephen's words may change an earlier row in place, and `status.py` accepts the change when that row names it. Trade-off: the same rule as the product, with a change to `status.py` and to the archive checks.
5. The version numbers, because the agent merge revision (sdd/plan/ops/revision-agent-merge-path-draft.md) also changes the constitution and the baseline.
   - (A) Two separate packages (recommended). The revision that reaches Gate 1 first takes constitution v0.12 and baseline v0.10; the other takes the next numbers. The agent merge revision is ahead. Trade-off: two acceptance steps and two adoptions.
   - (B) One baseline delta and one constitution version for both revisions. Trade-off: one acceptance and one adoption, but the agent merge revision waits for this one.
6. The package key and scope.
   - (A) A new package SDD-GOD-03 with the tasks of section 5, after SDD-GOD-02 as approved (recommended). SDD-GOD-02 can go to its Gate 2 on its own. Trade-off: T-GOD02-09's codes are built and then changed.
   - (B) Widen SDD-GOD-02 with these tasks, with one Gate 2. Trade-off: no code is built twice, but SDD-GOD-02's Gate 2 waits for this package.

## 9. Order of steps to Gate 1 and Gate 2 (an ordered list, no dates)

1. An independent agent review of this draft, then fixes until zero findings.
2. Stephen answers section 8.
3. The baseline delta (rows B1 to B9 as answered), reviewed and accepted by Stephen, with the R-row of section 4. Its version follows question 5.
4. The analyst writes the package: the approved texts of section 2, the constitution version included, reviewed to zero findings.
5. Gate 1 (one-person mode). It approves the package and authorizes the package of question 6.
6. Stephen adopts the constitution version under C-31 in a decision row.
7. The GOD batch on `impl/sdd-god-02-rest` merges to the current approved text (section 6). T-GOD02-08 and T-GOD02-09 go ahead as approved.
8. The implementer builds tasks 1 to 11 of section 5 on one branch, in that order, reviewed to zero findings (DEC-409), one pull request.
9. The migrations go to staging and the remote suite passes; the main database gets them only with Stephen's per-push authorization (DEC-066).
10. Task 11's state audit has no finding of medium or higher open, and no low is open (DEC-408).
11. Gate 2 on the exact delivery, Stephen's verdict in one-person mode.
12. The open items close: revision-god-dev-mode at Gate 1; spec-debt-DEC-422, spec-debt-DEC-426 and revision-god-journal-kind when the package that states them passes Gate 1.

## Annex A. The limits audit at 60139bd82

The coordinator's audit of the GOD batch (base origin/impl/first-wave), copied here so that this draft is complete. Classes: a = approved text asks for it; b = recent decision; c = implementer added, no text; d = safety outside GOD's power. Stephen removed rows 8, 9 and 17 first, then every row (DEC-427). Row 24 stays as a fact (section 3, item 1).

| # | Limit (GOD cannot) | Location | Code | Source | Class |
|---|---|---|---|---|---|
| 1 | Grant/revoke GOD, hand over S, cancel a recovery, make an identity S, end admission of S or a holder, register an identity, rotate a credential, retire an identity holding GOD | god.ts:91-148; 0152:549,617,721 | god:not_owner | REQ-GOD-01/05, DEC-370 B1/B3, DEC-400 | a |
| 2 | Change/delete god_holders, org_admins, service_credentials | 0153:50, 0153:91 | god:not_owner | REQ-GOD-05, DEC-402 | a |
| 3 | Change/delete service_identities, installation_settings, shell_handovers | 0153:56, 0153:92-95 | god:not_owner | REQ-GOD-05 v0.26.3 | a |
| 4 | Change users row of S, a holder or an identity (except email = own sign-in address) | 0153:63, 0153:113 | god:not_owner | REQ-GOD-05 | a |
| 5 | Change users.id; set email to another address; admit an account with no sign-in | 0153:97-111 | god:not_owner | REQ-GOD-05 v0.26.3 | a |
| 6 | Delete a record whose dependents include a refused row | 0153:115-123 | god:not_owner | REQ-GOD-05 | a |
| 7 | Name god_record, god_acts, god_direction_tokens as subject | 0148:327-333 | core:input_shape | REQ-GOD-05/06 | a |
| 8 | Name a table with no uuid id column (16: pairing_codes, project_settings, org_policy, objects, project_profiles, request_log, module_events, notice_observations, person_notice_settings, submission_runs, export_files, pairing_failures, module_core_writers, module_record_kinds, journal, + row 3 tables) | 0148:327-333 | core:input_shape | REQ-GOD-05 says every record kind; DEC-419 names pairing_codes | c (gap) |
| 9 | Name the decision journal (no uuid id, journal_immutable) | 0148:327; god_read.test.ts:208 | - | DEC-422 spec debt | c |
| 10 | Set aside a never-list code (act-path DEC-399/406; status-form DEC-403; credential_expired AC-89; queue_holder_not_identity DEC-422) | god.ts:226; 0153:1662; 0153:628 | core:input_shape | REQ-GOD-05 v0.26.7 | a/b |
| 11 | Set aside not-a-rule codes (record_missing, input_shape, invariant, key_unavailable, owner-email facts) | 0152:213 | listed | REQ-GOD-05 v0.26.5, DEC-392, DEC-403 | a (key_unavailable d) |
| 12 | A person's act cannot queue an AI job | 0153:638, 0153:981 | god:queue_holder_not_identity | DEC-422 | b |
| 13 | Identity never claims a local job needing attestation (claim filter not settable) | 0153:1472 | none | REQ-GOD-02 | a |
| 14 | Directed read route only for a service holder with a direction token | 0153:1427, 0153:999 | god:act_not_usable | REQ-GOD-05 v0.26.3 | a |
| 15 | Read of a queuing act reads only that job's draft_versions | 0153:1036 | none | ADR-016 1a | a |
| 16 | Changed subject digest at read: nothing returned, act stays used | 0153:1013 | god:act_not_usable | REQ-GOD-05 | a |
| 17 | Set-aside counts only in the act's subject project; override of another project never set aside | 0152:462-476, 0152:2771 | rule's own code | T-GOD02-04c review findings only | c |
| 18 | In maintenance the act must name core:maintenance | 0153:710, 0153:774 | core:maintenance | DEC-386, DEC-387 | a |
| 19 | Owner handover cannot run as an act | god.ts:1038 | - | DEC-393, DEC-397 | a |
| 20 | Lapsed claim of a queued job not queued again | 0153:1537 | lease_lapsed_used_act | ADR-016 1a, DEC-368 | a |
| 21 | Delete cannot name installation or job_route | 0153:646 | core:input_shape | fact | a |
| 22 | Act never deleted; declared state steps; used once | 0153:1386-1449 | core:invariant | REQ-GOD-06/11 | d |
| 23 | GOD record entry never changed | god.ts:89 | god:god_record_append_only | REQ-GOD-06 | a/d |
| 24 | Ciphertext only, never plain key; KEK outside database | ADR-010 | core:key_unavailable | REQ-KEY-08 | d |
| 25 | Entitlement outside a GOD act | spec section 26 | - | REQ-ENT-04 | a |

How each row is treated: rows 1 to 7, 10 (the rule codes), 12, 13, 17, 19 and 23 are removed (section 5, tasks 1 to 5). Rows 8 and 9 are removed (task 4). Rows 11, 21 and 24 stay as facts (section 3). Rows 14, 15, 16, 18, 20 and 22 (the state steps) are the act's own mechanism (question 1; with answer A they stay; row 22's "act never deleted" goes for another act's row, A8). Row 25 follows question 2.
