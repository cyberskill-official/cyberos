---
id: REC-GOD02-05-DEV-001
kind: completion annex
date: 2026-12-06
status: the parts of T-GOD02-05 (the rest after T-GOD02-07) that differ from its task row, the files it changes outside the row, and the notes of the rest review for the records, as at the rest review fix on branch impl/sdd-god-02-rest-05; cited by the task's completion row
derives_from: DEC-367; DEC-368; DEC-370; DEC-402
owner: Claude (implementer per DEC-041)
---

# T-GOD02-05: deviations, files changed outside the row, and notes for the records

Branch impl/sdd-god-02-rest-05 against c683b85f1. The row is T-GOD02-05 in tasks.md (revision v0.26.5 and v0.26.3). The migration is `0153_god_change_delete.sql`, its number provisional and taken at merge; the base merge renumbered it `0157_god_change_delete.sql`.

## Deviation: one function uses the read act and reads the subject

The row says that `POST /api/v1/god/acts/{id}/read` calls `use_god_act` (operation `god_read`), reads the subject again inside that use, and returns it only when its digest equals the act's `subject_sha256`. As built, the route calls one database function, `use_god_read_act(p_act, p_actor)`, granted to `service_role` only. That function calls `use_god_act`, then `god_read`, then compares the digest. The behaviour is the one the row states.

The reason is the transaction. `use_god_act` names the act for its transaction only (`set_config('cyberos.god_act', ..., true)`), and `god_read` answers a row only while the act's `used_txid` is the current transaction. Each call from the route through the database client is one transaction. Two calls, one to `use_god_act` and one to `god_read`, run in two transactions: the second finds no act named and answers nothing, and the act is used with nothing delivered. So one function must use the act and read the subject in one transaction. An unknown act, or an act of another operation, gets the same `act_not_usable` answer as an act that cannot be used, so the answers do not tell them apart.

## Additions the row does not name (rest review M1 and M3)

- `profile_required_tier(p_profile)` gives the tier a job on a profile needs: the profile's own tier, else T2. An unknown profile also gives T2. `job_required_tier` (0029, redefined in 0157) reads it.
- `profile_needs_attestation(p_profile)` is the one rule that a job on a profile needs an attested workstation. A tier outside T0 to T3 also needs one, so it fails closed.
- `identity_job_unattested(p_profile)` is the one rule that a job never runs on an identity. The job is local and needs an attested workstation. An unknown profile counts as local. The identity's claim filter, `create_inference_request` and the queuing act's digest ask this function. For the tiers T0 to T3, the claim and `create_inference_request` behave as before.
- `god_subject_digest` for `queue_inference` also answers `needs_attestation`. ADR-016 point 1a says that the queuing act names `inference:identity_unattested` when the job's tier needs an attestation. The connector's configuration names a profile, not its tier, so the connector asks the server. The `queue` command adds the code when the answer is true, and logs that the job waits unclaimed. The server decides the need with the same rule as the refusal.
- `inference_jobs_queue_act_id_idx`, a partial index on `inference_jobs (queue_act_id)`, for `god_read`, which finds a queuing act's job by that column.

## Files outside the row

- `app/src/app/api/v1/connector/claim/route.ts` and `app/src/domain/connector.ts`: the header and the type of the claim now say that an identity's claim carries `material_text` with `material_sha256`, and when the claim answers `none`. Comments and the answer's type only.
- `app/src/domain/godActs.ts`: `readGodAct`, which the read route calls (see the deviation above), and the type of the digest answer with `needs_attestation`.
- `app/src/app/api/v1/god/subjects/[kind]/[id]/route.ts`: the header says that the answer for `queue_inference` has `needs_attestation`. Comment only.
- `app/tests/connector_identity.test.ts`: the connector's tests (service credential, configuration, `queue`, the worker's digest check, listens on nothing). The row names the connector files and not a test file for them.
- `app/tests/api/service_job_routes.test.ts`: `inference:identity_unattested` is now raised, by `create_inference_request`, so the test of declared and raised route codes no longer leaves it out.
- `app/tests/audit4_maintenance.test.ts`: `queue_inference` is a new write function that carries the maintenance guard, so it joins the list of guarded functions.
- `app/tests/god_set_aside_sdd.test.ts`: `queue_inference` is a new operation that reaches `god_set_aside` (through `create_inference_request`), so it joins the list of operations that reach it.
- `app/tests/ui/plain_language.test.ts`: its `Record<GodCode, ...>` lists every GOD code, so the new code `queue_holder_not_identity` gets its plain-language line (tsc fails otherwise).
- `app/tests/connector_client.test.ts`: its fake `ServerClient` gets the two new members, `subjectDigest` and `proposeAct` (tsc fails otherwise).

## Notes for the analyst and the records

- The journal's chained copy (ADR-016 point 4: "the journal's chained copy of a decision stays unless the act names that kind too, and the statement then says the journal check will report the break"). No act can name the journal kind today. The table `journal` has no uuid `id` column, so `god_kind_named('journal')` is false and an act cannot take it as subject. It has no foreign key to `decisions` (its `decision_id` is only unique), so `god_delete_files` never lists it among a delete's dependents. `god_kind_names()` gives it no plain name, and `journal_immutable` (`forbid_change`) refuses each update and delete. `god_delete` takes `p_kind` and `p_id` only, so no input names a second kind. So the statement always says that the copy stays (`GOD_STATEMENT_TEXT.journalStays`), and `god_read.test.ts` tests each of these facts. To build the other branch, a revision must say how an act names the journal kind (for example a declared input of `god_delete`, or `journal` as a declared dependent kind of `decisions`), and declare the statement text. A text for that line: "This act also deletes the chained copy of this decision in the decision journal. The journal check will report the break in the chain." No kind is added here.
- Rest review M2 answers open question Q-C. Stephen decided it, and DEC-422 records his decision. The analyst writes that decision row; this implementer does not. `propose_god_act` refuses a queuing act of a holder that is not an agent or service identity. The refusal has the declared code `god:queue_holder_not_identity`. god.ts declares the code in GOD_CODES and on the never list GOD_NEVER_SET_ASIDE, and `god_never_set_aside()` has it too. No act is written, and no act stays proposed. `queue_inference` checks the holder again. The approved text does not say that a person is refused. So the next revision must change two texts. ADR-016 point 1a and the task row must state the refusal. ADR-016 point 4 must allow it, because the operation `queue_inference` now raises a code of the never list, and point 4 allows that only for the functions of the act path. `expire_jobs` follows point 1a and the task row. A lapsed claim of a job with a queuing act ends expired, with the event `lease_lapsed_used_act`. A lapsed claim of a job with no queuing act is queued again.
- Open question Q-B of the rest notes: the act's entry keeps the material digests through `operation_input` and the statement, and approval computes them again. The other option is a new `god_record` column. Not chosen here.
- `expire_jobs` is also redefined by migration 0162 of impl/state-audit-2-app. At the merge, keep `and queue_act_id is null` on the requeue and the `lease_lapsed_used_act` branch. `god_identity_inference.test.ts` compares the events that `expire_jobs` writes with `AVAILABILITY_EVENTS`, so a lost branch fails that test.
- The state audit of T-GOD02-08 changed two rules that this work touches. One rule decides the answerable person of an identity: the person exists and is a person (a fact, `core:answerable_not_person`), and the person is admitted (the rule `core:answerable_not_admitted`, which an act of the organization owner sets aside). DEC-433 records it; migration `0160_god_answerable_rule.sql` builds it. A direction token of a retired identity is not valid: its state is `not_directable`. DEC-434 records it; migration `0161_god_retired_not_directable.sql` builds it. Both decision numbers are provisional on PR #659.
