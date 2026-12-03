---
id: REV-SDD-026-3
title: Revision v0.26.3 - change manifest (the open SDD-GOD-02 questions of batch 5)
date: 2026-12-04
status: package candidate 7, after review round 6
derives_from: DEC-370 (Stephen: questions batch 5 answered as recommended); sdd/plan/ops/questions-batch-5-2026-12-04.md parts A to C; DEC-369 (Gate 1 of revision v0.26.2, the open point god-directed-read-delivery); REQ-GOD-01, -02, -05, -09, -11; REQ-DIST-02, -07, -15
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/settle-god02-questions-2026-12-04
---

# Revision v0.26.3 - the open SDD-GOD-02 questions

The SDD-GOD-02 build (T-GOD02-02 to -03 review rounds) raised questions the approved text does not answer or answers in more than one way. Questions batch 5 settled ten of them as clarifications within the approved text (part A) and put six to Stephen (part B), who answered all six as recommended (DEC-370). This revision states the answers and aligns the texts that disagreed. It stays within SDD-GOD-02's approved scope and adds work to T-GOD02-02 to -05 and -08 only. No requirement, criterion or package is added, and nothing under `app/` or `sdd/tools/` changes here.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.21; §2 rows "Hand over the organization owner role" and "Register or retire a service identity" (`god:not_owner`, never set aside); AC-64, AC-65 and AC-89 qualified; §5 GOD act row (stale also when the statement built again differs, or the subject comes under REQ-GOD-05's exception); REQ-DIST-02 and REQ-DIST-07 (the first owner holds GOD as S, no self-grant); REQ-GOD-01 (the outgoing owner's holding after a handover; every holding of theirs ends at a recovery); REQ-GOD-02 (never S, never set aside); REQ-GOD-05 (who is S and the holdings terms of U-60 A, so ending S's or a holder's admission, registering an identity, retiring a holding identity and rotating any identity's credential by anyone but S, and ending S's own admission, are never set aside; no GOD change or delete of the installation settings row or a sign-in handover, no GOD change of a `users` row's id or email, and the GOD record, a GOD act and a direction token never a subject or dependent; no GOD change or delete of a holding or of who is S; the directed read's delivery; a file another record names stays; every function a route calls a declared operation); REQ-GOD-09 (who makes a direction token); REQ-GOD-11 (the fourth use of an applied act); REQ-DIST-07 and REQ-DIST-15 restated with REQ-GOD-01; §26's opening qualified; §16 a "Decided for SPEC v0.21" note | DEC-370 B1 to B6; batch 5 A3, A4, A10 |
| `sdd/plan/adr/ADR-016-god-record.md` | status and `derives_from`; point 1 (never S by `org_admins`' trigger); points 1a (`use_god_act` and `cyberos.god_act` for a directed read act; subject kinds `conversations` and `users`, handoff item 0d); point 2 (the outgoing owner's holding at a handover and at a recovery; the refusals of the handover, the recovery cancel, `end_admission`, retirement and rotation); point 3 (columns `holder_ref`, `args`, `run_request_id`, `unattended` and `create_direction_token`'s signature as built; who calls `create_direction_token`; stale on the statement; the trigger as built; `used_at` for a directed read act); point 4 (four uses of an applied act; `god_read` in the directed read's use and its delivery; `god_change` and `god_delete` and the rows of a holding or of who is S; a file another row names stays; `god_operations()` and its test); Consequences | DEC-370; batch 5 A3, A4, C10 |
| `sdd/plan/plan.md` | version 0.26 (derives from spec v0.21); §24 mechanism and residual risks; §6 rows 64, 65, GOD-01, GOD-02, GOD-04 and 89 | DEC-370; batch 5 A8 |
| `sdd/tasks/tasks.md` | version 0.26 (derives from spec v0.21, plan v0.26); §1 row "v0.26.3 package"; T-GOD02-02 (handover and recovery holdings, `god:not_owner`), T-GOD02-03 (`create_direction_token`'s caller, stale on the statement), T-GOD02-04 (`god_operations()` and its test, `god:not_owner` never accepted), T-GOD02-05 (the directed read's route and use, the rows of a holding or of who is S, a file kept; files), T-GOD02-08 (the guide on who makes a token) | DEC-370; batch 5 A3, A4 |

Not changed: the constitution, the architecture, every other ADR, the baselines, and every requirement, criterion, plan row and task not named above.

## 2. What each answer becomes

| Batch 5 | Answer | Where it is stated |
|---|---|---|
| B1 who is S | never set aside; `god:not_owner`, also for ending S's or a holder's admission, registering an identity, retiring a holding identity and rotating any identity's credential by anyone but S, and for ending S's own admission (REQ-GOD-01's "only S revokes"); no GOD change or delete of the installation settings row | §2 rows, REQ-GOD-02, REQ-GOD-05, ADR-016 points 1, 2 and 4, rows GOD-01, GOD-02 and 89, T-GOD02-02, -04, -05 |
| B2 directed read | once-only use at the identity's next request, for an act carrying a direction token whose operation is the GOD read of its own subject, checked against the act's subject digest | REQ-GOD-05, REQ-GOD-11, ADR-016 points 1a, 3, 4, row GOD-02, T-GOD02-05 |
| B3 owner's and holdings' rows | refused at proposal, a delete with such a dependent too; stale when the subject comes under the rule before approval; the installation settings row, sign-in handovers and every `users` row's id and email too; the GOD record, acts and tokens never a subject or dependent (as built) | REQ-GOD-05, ADR-016 point 4, rows GOD-02 and 89, T-GOD02-05 |
| B4 shared file | stays, named in the statement | REQ-GOD-05, ADR-016 point 4, row GOD-02, T-GOD02-05 |
| B5 direction token | the answerable person or S | REQ-GOD-09, ADR-016 point 3, row GOD-04, T-GOD02-03, -08 |
| B6 owner recovery | every holding of the outgoing owner ends, as S and a row of their own | REQ-GOD-01, REQ-DIST-07, REQ-DIST-15, AC-64, AC-65, ADR-016 point 2, rows 64, 65, GOD-01, T-GOD02-02 |
| A3 operations | every function a route calls is declared | REQ-GOD-05, ADR-016 point 4, row 89, T-GOD02-04 |
| A4 stale | also on the statement built again | §5, ADR-016 point 3, T-GOD02-03 |
| A8 AC-GOD-01's act part | rows 89 and GOD-04 | row GOD-01 |
| A10 REQ-DIST-07, -15 | read with REQ-GOD-01 | REQ-DIST-07, REQ-DIST-15 |
| C10 as built | `god_acts` columns, the trigger | ADR-016 point 3 |

Batch 5 clarifications A1 (`god_record.subject_id` text), A2 (`use_god_act` exempt from the maintenance check), A5 (`ERR_NOT_FOUND` for a refused token, under DEC-160 and DEC-163), A6 (vocabulary), A7 (the propose and token controls) and A9 (cancelling an identity's job by an act) need no text change. C10's second note (T-MOD01-05's `publish_event` granted to no role) belongs to SDD-MOD-01 and waits for that package's next revision, tracked as `mod01-publish-event-grant` (PRG-2660), not by `spec-debt-DEC-370`.

## 3. Path to governing (one-person mode)

Independent agent review rounds until none of medium or higher is open; then the Gate 1 question to Stephen naming the package commit, the scope (SDD-GOD-02), one-person mode with the overrides of DEC-369, and the risks of §4. His verdict is recorded with gate and override tokens and `risks:`; `spec-debt-DEC-370` and `god-directed-read-delivery` are resolved by the row that brings the package to Gate 1.

## 4. Risks

The directed read's once-only use adds a fourth exception path to `use_god_act` and one route; a reader who sees the identity's credential can take the rows once within 15 minutes of the approval, as with any credential leak (R-54, plan §24). Refusing GOD changes to the rows of a holding or of who is S is one more thing GOD cannot do, justified only as a guard of U-60 A. Staleness on the statement built again makes an act on a busy project stale more often; the holder proposes again. Ending every holding of the outgoing owner at recovery, a row of their own included, removes GOD from a person who may only have lost access; the new owner grants it again. Eight readings go a step past batch 5's wording and are Stephen's to confirm at Gate 1: (1) B6 ends a `god_holders` row of the outgoing owner as well as their holding as S (round 1, M10); (2) B1 covers, by anyone but S, ending S's or a holder's admission, registering an identity, retiring a holding identity and rotating any identity's credential, and ending S's own admission by anyone, and the installation settings row that decides the next S (rounds 1 and 2, H1); (3) B2's "rows" become one row: a directed read act reads only its own subject, checked against the act's subject digest, so reading several records takes several acts (round 2, M-4); (4) at a handover, a `god_holders` row the outgoing owner already held stays as it is, with its own granter, and only a row made at the handover names them as granter and approver (as built; round 2, L-4); (5) A3's list of functions declared outside `god_operations()` grows by the direction token's function, the sign-in functions, the functions that take no actor, the connector functions, the credential lookup and the functions only the job routes call, none of which an act can run (rounds 2 and 3); (6) the GOD record, a GOD act and a direction token are never the subject of a GOD change or delete nor a delete's dependent, as built, so no holder can redirect another's act or token (round 4, H1); (7) a sign-in handover of a shell (`shell_handovers`) is never the subject of a GOD change or delete, and its two functions are declared outside the act's operations, since its row decides whose session starts (round 5, H1); (8) no GOD change of any `users` row's id or email, the names by which S hands over, grants and recovers and a sign-in finds its row, and `admit_user` run as an act admits only an existing sign-in account under its own address; a handover also checks the named person's `users` email against their sign-in address (round 6, H1).

## 5. Review history

Round 1 (sdd-reviewer, head 278a40302): 1 high, 11 medium, 7 low. H1 (ending, retiring or rotating a holding by a holder who is not S), M1 (stale at approval), M2 (a delete's dependents), M3 and M5 (the directed read: a directed act, its own subject, the act's subject digest), M4 (`cyberos.god_act`), M6 (T-GOD02-03 and -05), M7 (`god_operations()` scope and how the test finds route calls), M8 (AC-89), M9 (AC-64, AC-65, rows 64, 65), M10 (every holding at recovery), M11 (REQ-DIST-07's self-grant) and L1 to L7 fixed in candidate 2, with handoff item 0d (subject kinds `conversations`, `users`).

Round 2 (sdd-reviewer, head a3f62525f): 1 high, 4 medium, 7 low. H-1 (the `installation_settings` row decides the next S, now excepted from GOD change and delete), M-1 (one reading of `end_admission`'s never-set-aside refusals), M-2 (how the declaration test finds route calls; functions declared outside the list), M-3 (REQ-DIST-02's self-grant), M-4 (a third reading flagged) and L-1 to L-7 fixed in candidate 3.

Round 3 (sdd-reviewer, head fdb4fc74d): 1 high, 3 medium, 9 low. H-A (`first_owner` and `recover_owner` declared outside the operations, so no act makes a holder S through the recovered sign-in), M-A (the connector overloads), M-B (REQ-DIST-07 made descriptive), M-C (`app/tests/first_owner.test.ts` in T-GOD02-02's files), L-1 to L-9 (registering an identity added to reading 2; readings 4 and 5 flagged) fixed in candidate 4.

Round 4 (sdd-reviewer, head 6a05225b8): 1 high, 2 medium, 4 low. H1 (the GOD record, GOD acts and direction tokens excepted from GOD change and delete, as built; reading 6), M1 (the files carrying the old owner refusals in T-GOD02-02), M2 (each cause of `not_owner` with its own sentence and remedy), L1 (read-only functions), L2 (wrapper forms with or without a type argument), L3 (history order), L4 (`derives_from`) fixed in candidate 5.

Round 5 (sdd-reviewer, head 9ee2a2348): 1 high, 1 medium, 3 low. H1 (a GOD change of a `shell_handovers` row could start a session as S; the rows refused and the two functions declared outside the operations; reading 7), M1 (`god.ts` in T-GOD02-05's files), L1 (the §16 note), L2 (manifest §1 and §2 for reading 6), L3 (`replay` named rightly) fixed in candidate 6.

Round 6 (sdd-reviewer, head 0204ce9e1; a sweep of all 91 declared record kinds and the 170 functions the routes call): 1 high, no medium, 2 low. H1 (a GOD change of a person's `users` id or email, or `admit_user` as an act, could redirect a handover, a grant or a recovery; reading 8), L1 (god.ts's refused kinds and rows), L2 (§5's stale cause) fixed in candidate 7. Every other kind and function the sweep listed is refused, outside the operations, or without bearing on who is S, whose session acts as whom, or a holding.
