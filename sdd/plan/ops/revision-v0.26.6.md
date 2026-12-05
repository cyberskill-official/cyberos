---
id: REV-SDD-026-6
title: Revision v0.26.6 - change manifest (the handover outside god_operations(), and T-GOD02-04d)
date: 2026-12-05
status: package candidate 1, for the independent agent review rounds, then Gate 1
derives_from: DEC-393 (Stephen: hand_over_org_admin leaves god_operations()); DEC-394 (Stephen: the files outside T-GOD02-04a's row go to a follow-up task); DEC-395 (Stephen: one revision, the task named T-GOD02-04d on -04a's branch and pull request, -04a merging only after this Gate 1); DEC-370 B3; analyst-handoff-10 answers 2 and 3; tasks row T-GOD02-04a; plan section 6 row 89; ADR-016 point 4
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/record-god02-04a-answers-2026-12-05
---

# Revision v0.26.6 - the handover outside god_operations(), and T-GOD02-04d

Building T-GOD02-04a raised two points the approved text (revision v0.26.5, DEC-388) does not settle. First, the list of functions declared outside `god_operations()` is closed and stated alike in three approved files, and the declaration test fails on a function a route calls that is in neither list; no category of that list holds the owner's handover `hand_over_org_admin`, so the literal text makes it a declared operation that a GOD act can run. Stephen read DEC-370 B3 as covering any change of who is S (DEC-393). Second, making `record_override` a GOD act makes the override screens say "recorded" when the overrides routes only propose the act, and a proposal needs the exact subject digest, which a route cannot yet read for the installation or a job route; those files are in no GOD-02 row's file list. Stephen put them in a follow-up task (DEC-394), named T-GOD02-04d and built on -04a's branch and pull request (DEC-395).

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/tasks/tasks.md` | version 0.30 (derives from plan v0.30); section 1 row "v0.26.6 package"; T-GOD02-04a: the handover among the functions declared outside `god_operations()`, and one parenthesis handing the override screens, the overrides routes, `godActs.ts` and the subject digest read from a route to T-GOD02-04d; new row T-GOD02-04d after T-GOD02-04c, depending on -04a, with its criteria (AC-34, AC-88, AC-GOD-05), plan rows 88 and GOD-05 and its nine files | DEC-393, DEC-394, DEC-395 |
| `sdd/plan/plan.md` | version 0.30; section 6 row 88 names the override screens' proposed wording and link (T-GOD02-04d); row 89's outside list gains the handover; section 24's order places T-GOD02-04d after -04a on its branch and pull request, -04a merging with it only after this Gate 1 | DEC-393, DEC-394, DEC-395 |
| `sdd/plan/adr/ADR-016-god-record.md` | status names revision v0.26.6; point 4's outside list gains the handover | DEC-393 |

Not changed: the constitution, the specification (REQ-GOD-05 already says who is S is a term no act sets aside, and the section 1 handover row already says its refusal of anyone but S raises `god:not_owner`), the architecture, the baselines, every other ADR, every requirement, criterion, plan row and task not named above, and every file under `app/` or `sdd/tools/`. No requirement, criterion or work package is added: T-GOD02-04d carries files and behaviour that T-GOD02-04a's own content (`record_override` as an act, `create_project` on the installation, the job routes' act) already requires.

## 2. What each answer becomes

- DEC-393 (the handover outside). Tasks T-GOD02-04a, plan row 89 and ADR-016 point 4, the same words in each: the owner's handover `hand_over_org_admin`, which changes who is S and is never done by a GOD act, is declared outside `god_operations()`. The declaration test then accepts it outside and fails on it inside. `cancel_owner_recovery`, `register_service_identity` and `rotate_service_credential` stay declared operations, as DEC-392 records: they change no one into S, and their refusal of anyone but S raises `god:not_owner`, which no act sets aside.
- DEC-394 and DEC-395 (T-GOD02-04d). A new row after T-GOD02-04c: the two screens say an override is proposed and link to its act (REQ-J05-04, REQ-UI-06); the two overrides routes propose the `record_override` act through `godActs.ts` and record nothing until it is approved; the subjects route answers the installation's and a job route's digest and the acts route accepts them. It depends on -04a, is built on -04a's branch and pull request, and -04a merges with it. The phase close sentence ("T-GOD02-01 to -08") covers it as it covers -04a to -04c.

## 3. Path to governing (one-person mode)

Independent agent review rounds until none of medium or higher is open; then the Gate 1 question to Stephen naming the package commit, the scope (SDD-GOD-02: T-GOD02-04a's outside list and T-GOD02-04d), one-person mode with the overrides of DEC-283, and the risks of section 4. Until that verdict, T-GOD02-04a's approved text keeps the handover a declared operation, and -04a does not merge (DEC-395). The verdict closes spec-debt-DEC-393 and spec-debt-DEC-394 through the row that records the package.

## 4. Risks

- No second person reads the package; an error the agent review rounds miss reaches the build.
- With the handover outside `god_operations()`, no act can run it: during a maintenance window S cannot hand over the owner's role at all, and no GOD act can set aside any of its other refusals. This is the intent of DEC-393; the operator's owner recovery stays the path when S is unavailable.
- T-GOD02-04a's commits on impl/sdd-god-02-04a already move the handover out (commit 6502dbe80) ahead of this text, and its head 6c675f4a2 still changes the two overrides routes and `godActs.ts`; with this revision those changes belong to the -04a and -04d commits as the rows say, and each binding row must list them accordingly.
- -04a waits for this Gate 1 and for -04d, so the GOD-02 push rule (no pilot or main push or release past 0145 until -04a merges) holds longer.

## 5. Review history

None yet.
