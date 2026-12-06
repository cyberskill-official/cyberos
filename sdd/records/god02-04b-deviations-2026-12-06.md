---
id: REC-GOD02-04B-DEV-001
kind: completion annex
date: 2026-12-06
status: the files T-GOD02-04b changes outside its task row, with the reason for each, and the notes its review rounds 1 to 6 left for the records, as at 1fbc321cb merged with impl/first-wave 54f5448e7 (f5448414b); cited by the task's completion row
derives_from: DEC-385; DEC-398; DEC-399; DEC-403; DEC-405; DEC-406
owner: Claude (implementer per DEC-041)
---

# T-GOD02-04b: files changed outside the row, and notes for the records

Branch impl/sdd-god-02-04b. The row (tasks.md, revision v0.26.7) names `app/supabase/migrations/NNNN_god_core_guards.sql`, `app/supabase/schema.snapshot.sql`, `app/src/domain/god.ts`, `app/src/app/api/v1/god/direction-tokens/route.ts`, `app/tests/god_declaration.test.ts`, `app/tests/god_set_aside_core.test.ts`, `app/tests/api/god_acts.test.ts` and `app/tests/god_agent_acts.test.ts`. The migration is `0151_god_core_guards.sql`, its number provisional and taken at merge. The files below are outside the row; each line gives its reason.

## Domain and migration number

- `app/src/domain/export.ts`: SCHEMA_MIGRATION goes from "0150" to "0151". tests/logical_export.test.ts fails whenever a migration is added without it, and the export manifest records it. It follows the migration's provisional number.

## Route headers (comments only)

- `app/src/app/api/v1/admin/profiles/route.ts` (review round 1, L6): the header said a cloud entry's refusal code leads the message, which is no longer so; it now says the message leads with its GOD code.
- `app/src/app/api/v1/god/acts/route.ts` (review round 5, L4; review round 6, L-a): 412 `subject_stale`, and 422 `core:input_shape` for any other code no act sets aside.
- `app/src/app/api/v1/god/acts/[actId]/approval/route.ts` and `app/src/app/api/v1/god/acts/[actId]/cancellation/route.ts` (review round 5, L4): 409 `act_not_proposed`.
- `app/src/app/api/v1/admin/god/grants/route.ts` (review round 5, L4): 422 `holder_not_admitted`, `statement_not_for_person` and `identity_retired`, and 422 core:record_missing for a userId naming no one. errors.ts sets no reason for core:record_missing (it is not a GodCoreCode), so that 422 carries the code only in its message.

## Tests outside the row

- Tests that asserted a changed raise's former text right after its error name (`ERR_UNPROCESSABLE: <words>`). Each raise now carries its code and sentence before those words (`ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: <words>`, or a new rule code's sentence and `Detail: <words>`), so the assertion names the code too; the words are unchanged. Files: `app/tests/api/admin_profiles.test.ts`, `app/tests/api/god_check.test.ts`, `app/tests/api/god_job_routes.test.ts`, `app/tests/db/god_chain.test.ts`, `app/tests/first_owner.test.ts`, `app/tests/god_acts.test.ts`, `app/tests/god_without.test.ts`, `app/tests/mirror.test.ts`, `app/tests/module_events.test.ts`, `app/tests/module_events_reader.test.ts`, `app/tests/modules_switch.test.ts`, `app/tests/profile_enablement.test.ts` and `app/tests/provider_adapter.test.ts`.
- `app/tests/god_without.test.ts`, besides the text above: the test "an operation's status-form refusal inside an act" proposed a set_member_keys act naming core:not_owner and expected the status-form refusal to be raised. The act now sets that refusal aside, which is the row's point, so the act names C-26 and the refusal is still raised. Setting core:not_owner aside on a status-form refusal is tested in god_set_aside_core.test.ts.
- `app/tests/first_owner.test.ts`, besides the text above (Q3): the closed first-owner step now answers `ERR_FORBIDDEN: [god:not_owner] ...` in place of `ERR_CONFLICT: [core:invariant] ...`.
- `app/tests/god_acts.test.ts` and `app/tests/god_without.test.ts` (v0.26.7): the changed texts of approve and cancel on an act no longer proposed (`[god:act_not_proposed] ... Detail: ...`) and of propose's stale subject (`[god:subject_stale] ...`); assertions only. god_acts.test.ts also gains review round 5 L1's test: each never-list code but the three of U-60 A and the record is refused `[core:input_shape] ... the rule code % is never set aside by a GOD act`, nothing stored.
- `app/tests/ui/plain_language.test.ts` (v0.26.7): its `Record<GodCode, ...>` lists every GOD code, so the nine new codes get their plain-language lines (tsc fails otherwise).
- `app/tests/api/god_job_routes.test.ts`, besides the text above: three started_by assertions were stale since review round 2 (L-d): a person's id is core:run_starter_not_identity, an unknown id core:record_missing. The file failed on the branch from d0422e2d8 until 5ca097883, so no check row may claim it passed on those heads.

## In the row's files, noted

- `app/tests/god_set_aside_core.test.ts`: its TRUNCATE probe used `set local role`, which privileges.test.ts (F-09) refuses outside tests/db.ts; it failed on 7afafedc5 and now goes through asRole.
- `app/tests/god_agent_acts.test.ts` (review round 3, H-2): create_direction_token answers an admitted person who is neither the answerable person nor S with ERR_NOT_FOUND, as for an unknown identity (ADR-016 point 3; DEC-370), so the test expects that answer.

## Notes for the analyst and the records

- Plan row 89 says the declaration test fails on "a code `god_set_aside` does not accept in a fixture act", which is narrower than the spec's text (every GOD code on the never list, credential_expired included since review round 5, M1). A wording note for the analyst; the plan is not edited.
- god02-0149-headers (PRG-2773, PRG-2805): closed by fb74e1b4c. 0151 redefines module_write_allowed, whose body comment named migration 0149 (from 0144:135), with the comment corrected. 0144's line 25 is a file comment of an applied migration and stays.
- PR #648 review round 12, L2 (the comment at god.ts's GOD_OPERATIONS should name keys.ts KEY_FUNCTIONS_WITHOUT_ACTOR): done in fb5223bd1. L1 (no test pins that pair_device calls use_god_act before its `for update`) is not in this row and stays open.
- Review round 1, L3 (object_guard's subject on objects, its sha256, is no record kind a real act names) and L7 (the state checks of settle_reservation and bootstrap_person): no change made.
- AGENTS.md, README.md and app/README.md: the migration count and generated status block are brought up to date in the records commit.
