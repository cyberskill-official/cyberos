---
id: REV-SDD-026-8
title: Revision v0.26.8 - change manifest (the fifteen silent points of REC-AUDIT-006, questions batch 11 R1 to R15)
date: 2026-12-06
status: candidate 2, review round 1 answered; for review rounds and Gate 1; not approved
derives_from: DEC-414 (Stephen: E2 and R1 to R15 as recommended); questions batch 11 (sdd/plan/ops/questions-batch-11-2026-12-06.md); REC-AUDIT-006 (sdd/records/audit-2026-12-06-state-machines.md); DEC-248; DEC-408; DEC-409; DEC-410
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/revision-v0.26.8-2026-12-06 (on top of the records branch analyst/record-four-standards-2026-12-06 at 04a0f5ce9)
---

# Revision v0.26.8 - the fifteen silent points of REC-AUDIT-006

REC-AUDIT-006 found fifteen points where the approved text says nothing. Code cannot fix them until a revision states the text. Stephen chose the recommended option for each (questions batch 11, R1 to R15; DEC-414). This package states them in the specification, the plan, the tasks and ADR-016. Every new sentence follows ASD-STE100 (DEC-410): short sentences, one idea in each, active voice, one word for one meaning.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.27; §3 rows "End a person's admission" (R6), "Turn one's own email notices off or on" (R10) and "Approve a GOD act" (R7), and four new §3 rows: correct a GOD record entry (R5), give an identity another answerable person (R6), revoke a direction token (R11), S's cancel (R8); §5 row "GOD record entry" (R5); §6 rows "Propose, approve or cancel a GOD act" (R11), "Set one's email notices" and "Save, replace or remove a provider key" (R10); REQ-J01-05 (R4); REQ-J05-02 (R12); REQ-J05-08 (R4); REQ-SRC-08 (R9); §13 row "Waiting items" (R3); REQ-UI-02 (R1); REQ-UI-03 clauses (7) (R2) and (8) (R15); REQ-DAY-04 (R3); REQ-VER-04 (R14); REQ-MOD-02 (R10); REQ-KITOFF-02 (R13); REQ-GOD-02 (R6); REQ-GOD-05 and REQ-GOD-11 and AC-89 (R11: the direction token's functions now include the revocation); REQ-GOD-06 (R5); REQ-GOD-09 (R7: "naming S as approver" becomes the person who granted the role; R8; R11); AC-92 to AC-104 added; §16 line "Decided for SPEC v0.27" | DEC-414 |
| `sdd/plan/plan.md` | version 0.32 (derives from spec v0.27); §1 order bullet for revision v0.26.8; §6 rows 92 to 104 and their note; row GOD-04 and §24's residual risks name the granter as approver of record; §24's order puts T-GOD02-09 after -04c and -05; §24 paragraph "Revision v0.26.8"; new §30 | DEC-414 |
| `sdd/plan/adr/ADR-016-god-record.md` | status and derives_from name revision v0.26.8 (DEC-414, SPEC v0.27); point 1: `end_admission`'s new refusal and `set_answerable_person`; point 3: the granter as approver of record, `may_direct`, `direction_token_state`, the 90-day ceiling, `revoke_direction_token`, S's cancel; point 4: the three new functions declared outside `god_operations()`, `revoke_direction_token` among the maintenance sweep's exemptions; point 5: `correct_god_entry` | DEC-414 |
| `sdd/tasks/tasks.md` | version 0.32 (derives from spec v0.27 and plan v0.32); §1 row "v0.26.8 package"; §34 intro (T-GOD02-09's Gate 1), T-GOD02-08 depends on T-GOD02-09, new T-GOD02-09, phase close "-01 to -09"; new §41 SDD-STATE-02 with T-STATE02-01 to -07 | DEC-414 |

The characters § and → stay as the fixed tokens these files already use.

Not changed: the constitution, the architecture, the baselines, every other ADR, and every requirement, criterion, plan row and task not named above. No file under `app/` or `sdd/tools/` changes. REQ-GOD-04 and AC-GOD-04 keep the baseline's words (reading 3).

## 2. Where each answer lands

| Item | Finding | Spec | Task | In-flight effect (impl/sdd-god-02-rest: T-GOD02-04c, -05, -08) |
|---|---|---|---|---|
| R1 qualified `reason` | C-1 | REQ-UI-02, AC-92 | T-STATE02-01 (after T-GOD02-04c and -05) | none; -04c and -05 do not widen, R1 follows them |
| R2 one request id for each intent | UI-2 | REQ-UI-03 (7), AC-93 | T-STATE02-02 | none |
| R3 signed out in the frame | UI-5 | REQ-DAY-04, §13, AC-94 | T-STATE02-03 | none |
| R4 a proof awaits only a bound contract | DB1-3 | REQ-J01-05, REQ-J05-08, AC-95 | T-STATE02-04 (after T-GOD02-04c) | none |
| R5 correction writer | DB2-3 | REQ-GOD-06, §5, AC-96 | T-GOD02-09 (new) | -08 now depends on -09 |
| R6 answerable person and end of admission | DB2-5 | REQ-GOD-02, §3, AC-97 | T-GOD02-09 | as R5 |
| R7 approver of record | DB2-6 | REQ-GOD-09, AC-98 | T-GOD02-09 | as R5 |
| R8 waiting acts, S's cancel | DB2-10 | REQ-GOD-09, AC-98 | T-GOD02-09 | as R5 |
| R9 leaving generated scope | DB1-4 | REQ-SRC-08, AC-95 | T-STATE02-04 | none |
| R10 own key and notices while SDD is off | C-10 | REQ-MOD-02, §3, AC-100 | T-STATE02-05 (after T-GOD02-04c) | none |
| R11 direction token life | C-12, DB2-4 | REQ-GOD-09, AC-99 | T-GOD02-09 (also DB2-4's code: `may_direct`) | as R5 |
| R12 blocker codes | L-1 | REQ-J05-02, AC-101 | T-STATE02-06 (after T-GOD02-04c) | none |
| R13 `--check` while the kit is off | TOOL-7 | REQ-KITOFF-02, AC-103 | T-STATE02-07 (a test only) | none |
| R14 candidate numbers | TOOL-10 | REQ-VER-04, AC-102 | T-STATE02-07 | none |
| R15 fail-open reads | L-11 | REQ-UI-03 (8), AC-104 | T-STATE02-03 (a test only) | none |

The in-flight batch: T-GOD02-04c and T-GOD02-05 do not change. T-GOD02-08 gains one dependency, T-GOD02-09, so its audit runs after T-GOD02-09 and covers its writers. If T-GOD02-08's audit runs before this Gate 1, it must run again over T-GOD02-09. T-GOD02-09 carries its own guide lines, so T-GOD02-08's guide part does not change.

## 2a. Readings for Gate 1

1. R9 needs little new text. The writer exists: only the approver records a version that takes a unit out of generated scope (REQ-SRC-08, T-STATE01-01). This package adds only the mark on the coverage page and the control there (the flag that `state01-review-lows` names). The approver chooses the new classification, because the schema has no class named "hand-written". Stephen confirms that this is R9's "recorded act".
2. R13 and R15 state what the code already does. Their tasks add tests and a comment, no behaviour. For R13, `status.py --check` is read as the gate's mode, so REQ-KITOFF-02's sentence "the tools still run when a person starts them" does not cover it.
3. R7 is stated in REQ-GOD-09 (P) and in the §3 row. REQ-GOD-04 and AC-GOD-04 carry the baseline's words "naming S as approver". This package reads their "S" as the granter, the S who approved the standing statement at the grant. That is the same person unless the owner role was handed over after the grant. An unattended act still applies after the granter's admission ends, because the statement is current while the grant is. Stephen confirms the reading.
4. R6's option A says that S "re-assigns or retires" the identity. No function changes an identity's answerable person today. This package adds one, `set_answerable_person` (S only, the new person admitted, the change kept and shown on the Organization screen). It is not a GOD record entry, and it is declared outside `god_operations()`, so no act sets its refusals aside. REQ-KEY-09 (B) lists the refusals of the ending of an admission; it reads with the added refusal, and the §16 line says so. Stephen confirms these points.
5. R5's correction is S's own act, as a grant is. It is not a GOD act, so it has no statement of the risks, and it is declared outside `god_operations()`. Stephen confirms.
6. R11: the 90-day ceiling also applies to a token made before T-GOD02-09. The token's state function counts its expiry as at most 90 days after its creation, and the stored row does not change. A token whose person may no longer direct the identity has its own state, not_directable. `revoke_direction_token` is exempt from the maintenance check, as `create_direction_token` is, so a revocation made during a window can be lost to a restore. Stephen confirms both.
7. R10: the notice route turns notices off while SDD is off, and turning them on stays SDD's. Saving a key also stays SDD's. The screen `/keys` stays open while SDD is off and offers only these two controls; this is the package's choice of where the controls are. Turning notices off writes an SDD record kind, so T-STATE02-05 adds a separate writer to the core's writers.
8. R2's option A rests on a premise that does not hold. It says that the one-time credential of an identity's register and rotate "is not lost" on a retry. No log keeps a credential (REQ-GOD-02), so the replayed answer has no credential. The text therefore says that a retried register or rotate gets the stored answer without the credential, and the screen says that the credential was shown once and offers a rotation. Stephen confirms, or chooses another behaviour.
9. R1 covers each refusal that carries a declared code, and a not-found answer carries none (DEC-160). The refusals that carry no `reason` today (REC-AUDIT-006 C-3) stay with the app batch.
10. R14 counts from the newest published candidate, the "published" of REQ-VER-04. A refused candidate is pushed again under the same number, after the deletion that REQ-VER-04 already asks for. Today's docstring of `release_names.py` says that a refused candidate takes the next number; T-STATE02-07 changes it.
11. The text adds these points of mechanism (P) beyond the words of the options: one function for the proof test (R4); the GOD record screen as the place of a correction and its display beside the entry (R5); the Organization screen for the answerable person (R6); a link to the statement and the *your turn* group with the count (R8); "also when a person starts it" (R13); route codes in the qualified form (R1).
12. Each task of SDD-STATE-02 that changes the database or the routes' reasons merges after T-GOD02-04c, so that it keeps the set-aside calls that -04c adds; T-STATE02-01 also follows -05, whose tests may assert bare GOD reasons. The Gate 1 scope therefore names two packages: SDD-GOD-02 (T-GOD02-09 and T-GOD02-08's new dependency) and SDD-STATE-02 (new).

## 3. Path to governing (one-person mode)

Independent agent review rounds run until no finding of any severity is open (DEC-408). Then the Gate 1 question to Stephen names the package commit, the scope (SDD-GOD-02: T-GOD02-08's dependency and T-GOD02-09; SDD-STATE-02: T-STATE02-01 to -07), one-person mode with the overrides of DEC-283, the readings of section 2a and the risks of section 4. A package row before the verdict closes `spec-debt-DEC-414`. Until the verdict the approved text stands, and none of these tasks starts.

## 4. Risks

- No second person reads the package. An error that the agent review rounds miss reaches the build.
- The `reason` strings of team, module and GOD refusals change (R1). A client that matches a bare string breaks. The routes and screens are in this repository; no outside client is known.
- `end_admission` gains a refusal (R6). S must act on an identity before the ending of its answerable person's admission.
- A revocation of a direction token made during a maintenance window can be lost to a restore (reading 6).

## 5. Review history

- Round 1 (independent agent review, candidate 1 at 7bac48655): 1 high, 11 medium, 15 low, answered in candidate 2. H1, a retried register or rotate cannot return the credential: the text says what the screen does (reading 8). M1, R1's scope: refusals with a declared code, `sdd:` added, no code on not-found. M2, the §3 row names the granter. M3, plan §24's order places -09. M4, the new S-only functions declared outside `god_operations()` with `god:not_owner`. M5, the revocation named among the token's functions and the maintenance exemptions. M6, REQ-KEY-09 reading. M7, R14 counts published candidates and retries under the same number. M8, no class "hand-written". M9, a core writer for turning notices off. M10, `/keys` offers the two controls while SDD is off. M11, the state not_directable and `direction_token_state`. L1 reading 11; L2 REQ-SRC-09 cited; L3 the manifest's rows and the §6 notices row; L4 labels; L5 the gate's mode; L6 four §3 rows and the §6 approve row; L7 the *your turn* group; L8 the granter's ended admission; L9 test file names; L10 files; L11 one name for the token's person and the granter, active voice, the §16 line in short sentences; L12 § and → kept as fixed tokens; L13 where a token is revoked; L14 -01 follows -05; L15 the changes shown.
