---
id: REC-GOD02-04A-DEV-001
kind: completion annex
date: 2026-12-06
status: the files T-GOD02-04a and -04d change outside both task rows, with the reason for each, as at review round 10 (b225a73d4) and the CI fixes; cited by PRG-2797
derives_from: DEC-385; DEC-395; DEC-396; PRG-2797
owner: Claude (implementer per DEC-041)
---

# T-GOD02-04a and -04d: files changed outside both rows

Branch impl/sdd-god-02-04a against b7ca05d33, after the review round 10 commits (b225a73d4). The files below are in neither the T-GOD02-04a row nor the T-GOD02-04d row of tasks.md at f9a6477cf. Each line gives its reason.

## Documentation and earlier migrations (comments only)

- `AGENTS.md`: the migration count and latest migration (150, 0150_god_set_aside.sql), which the status check requires to match the tree.
- `README.md`: the same migration count line.
- `app/README.md`: the same migration count line.
- `app/supabase/migrations/0147_service_identities.sql`: header comments only. "T-GOD02-04" becomes -04a, -04b or -04c after the split, and the trigger note now says DEC-370 B1 settled the decision and 0150 redefines the raise to `[god:not_owner]`.
- `app/supabase/migrations/0148_god_acts.sql`: a header comment only (T-GOD02-04 becomes -04a and -05).
- `app/supabase/migrations/0149_god_record_read.sql`: a header comment only, naming the export functions 0149 folds in.

## Routes and domain (who is S raised as god:not_owner, review round 1 H3, DEC-370 B1 and B3)

- `app/src/app/api/v1/admin/identities/route.ts`: the header documents the 403 as `god:not_owner` (never set aside).
- `app/src/app/api/v1/admin/identities/[identityId]/credentials/route.ts`: the same header change.
- `app/src/app/api/v1/admin/identities/[identityId]/retirement/route.ts`: the header documents `god:not_owner` for an identity holding GOD, else `core:not_owner`.
- `app/src/app/api/v1/admin/owner/handover/route.ts`: drops the status-form `core:not_owner` answer, since the handover by anyone but S is now raised `god:not_owner`; the header follows.
- `app/src/app/api/v1/admin/owner/recovery/cancel/route.ts`: the same change, for the owner-recovery cancel.
- `app/src/app/api/v1/admin/users/[userId]/admission/route.ts`: the header documents `god:not_owner`, raised for the owner's own admission and for a non-S ending S's or a holder's admission; "owner" leaves the 409 reasons.
- `app/src/domain/membership.ts`: HANDOVER_REFUSALS and OWNER_RECOVERY_CANCEL_REFUSALS lose `core:not_owner`; ADMISSION_END_REFUSALS keeps `core:not_owner` and loses only `owner`. Each of those is now raised as `god:not_owner`.
- `app/src/app/api/v1/projects/[projectId]/drafts/[draftId]/route.ts`: a comment only (T-GOD02-04 becomes -04b or -04c).
- `app/src/app/god/statement.ts`: `GOD_STATEMENT_SUBJECT_TEXT.reads` ends the statement's shown lines like the dependents line, so the statement lists the records an operation reads (DEC-385 S2). The v0.26.6 manifest states this one.

## Override suites and their helper (record_override only inside an act, review round 1 H1; "edited only by the statement step")

- `app/tests/god-override-step.ts`: new helper `overrideByAct`. It proposes the record_override act and approves its statement, so each suite's direct `record_override` call becomes the statement step.
- `app/tests/gate_overrides.test.ts`: `record_override` calls replaced by `overrideByAct`.
- `app/tests/gate2_overrides.test.ts`: the same, plus the integrity-rule refusal now raised at the proposal ("the rule code ... is not declared"; accepted in review round 3, item 4).
- `app/tests/god.test.ts`: the same, plus the refusals now raised at the proposal (`[god:not_god_holder]`, "the rule code ... is not declared"; accepted in review round 3, item 4), and the C-14 retry: the replayed approval answers applied, and exactly one overrides row exists.
- `app/tests/audit4_gates.test.ts`: the C-10 override through `overrideByAct`.
- `app/tests/exports.test.ts`: overrides through `overrideByAct`.
- `app/tests/team-fixtures.ts`: the fixtures' overrides through `overrideByAct`.
- `app/tests/ui/delivery_gate2_states.test.ts`: the override through `overrideByAct`.
- `app/tests/ui/gate1_two_overrides.test.ts`: the overrides through `overrideByAct`.
- `app/tests/ui/override_rules.test.ts`: the override through `overrideByAct`.
- `app/tests/ui/plain_language.test.ts`: the override through `overrideByAct`.
- `app/tests/ui/section13_states.test.ts`: the override through `overrideByAct`, and the maintenance refusal's message now begins with `[core:maintenance]` and its sentence.
- `app/e2e/ui_states.smoke.spec.ts`: the e2e override as a proposed and approved act. Its digest is read through the granted `god_subject_digest` (review round 9, M2). e2e is not run here.

## Suites following the god:not_owner raises (review round 1 H3)

- `app/tests/api/admission_end.test.ts`: the owner's own admission refused 403 `god:not_owner` (moved out of the 409 reasons).
- `app/tests/api/owner_handover.test.ts`: a non-S handover answered 403 `not_owner` with the `[god:not_owner]` sentence.
- `app/tests/api/owner_recovery.test.ts`: a non-S recovery cancel answered the same way.
- `app/tests/api/service_identities.test.ts`: registration by anyone but S refused `god:not_owner`; a comment names T-GOD02-04a.
- `app/tests/first_owner.test.ts`: the handover and cancel raises as `god:not_owner`, read under a savepoint.
- `app/tests/god_grants.test.ts`: four changes. (1) Register and rotate by anyone but S are refused `god:not_owner` with the row's sentences; retiring an identity that holds no GOD stays `core:not_owner`, and only retiring one that holds GOD raises `god:not_owner`. (2) The org_admins trigger's case moves from `core:not_admitted` to `god:not_owner`. (3) The handover and the owner-recovery cancel move from the status form to the raise. (4) The status-form count drops from at least 5 to at least 2.

## Suites following other -04a changes

- `app/tests/api/first_owner.test.ts`: the maintenance refusal now carries `[core:maintenance]` and its sentence first (`maintenance_guard`, DEC-386).
- `app/tests/db/module_record_guard.test.ts`: a comment only. The list of functions naming the god:record lock leaves out `pair_device`, which takes it only through `use_god_act` (CI fixes: review5 low 5 keeps pairing free of a global lock).
- `app/tests/god_record.test.ts`: the same comment on the same list.
- `app/tests/module_events.test.ts`: the same comment on the same list.
- `app/tests/logical_export.test.ts`: the fixture acts become S's own notice setting (grant_god left `god_operations()`; the owner-record guard). Its three-argument `god_subject_digest` calls are unchanged.
- `app/tests/ui/god_statement.test.ts`: the fixture act becomes S's own notice setting, for the same reasons.
- `app/tests/audit4_export_log.test.ts`: a test that the logged digest is the answer's, for `export_review_bundle` and the archive's four-argument form. This covers the 0149 fold-in. An earlier draft tied it to PRG-2773, which is wrong: PRG-2773 (god02-0149-headers) is about 0144's comment, which still names migration 0149 and stays open.

## CI fixes (PR #648, the full suite)

- `app/src/domain/keys.ts`: declares `KEY_FUNCTIONS_WITHOUT_ACTOR` (`mark_provider_key_invalid`, `provider_key_secret`), moved out of god.ts's `GOD_OUTSIDE_OPERATIONS.noActor` so that only the key module and the sender name the secret function (REQ-KEY-08, `tests/api/keys_never_returned.test.ts`); `tests/god_declaration.test.ts` reads both lists.
- `app/tests/keys_scan.test.ts`: S ending S's own admission is answered 403 (`god:not_owner`, DEC-370 B1, the T-GOD02-02 row) instead of 409; the answer is still scanned for the key passed as its reason.
- `app/tests/ui/stale_notice_exit.test.ts`: the `run` helper's message parameter now also takes a function of the answer (-04d's proposed message); the regexes follow that type only and still pin that each action closes the notices first.

## Comments only

- `app/tests/api/god_check.test.ts`: names T-GOD02-04a and its suite in place of "T-GOD02-04, not built".
- `app/tests/api/schedules.test.ts`: the god-check schedule comment gives the UTC time (DEC-376).
- `app/tests/api/service_job_routes.test.ts`: T-GOD02-04 becomes T-GOD02-04a.
- `app/tests/god_agent_acts.test.ts`: T-GOD02-04 becomes T-GOD02-04a to -04c.
- `app/tests/service_actor.test.ts`: T-GOD02-04 becomes T-GOD02-04a to -04c.
- `app/tests/ui/action_inventory_added.ts`: the export route's comment adds REQ-GOD-07.
