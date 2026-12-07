---
id: REC-GOD02-04C-DEV-001
kind: completion annex
date: 2026-12-07
status: the files T-GOD02-04c changes outside its task row, with the reason for each, and every route and screen whose answer reason changed, as at d1d47db69 on branch impl/sdd-god-02-rest (PR #660); cited by the task's completion row
derives_from: DEC-385; DEC-398; DEC-403
owner: Claude (implementer per DEC-041)
---

# T-GOD02-04c: files changed outside the row, and the changed answers

Branch impl/sdd-god-02-rest, PR #660. The commits of the task are 29e77c747 to c683b85f1, and the PR #660 CI fixes 4d7bed3dc and 15aa0597f. The task's commits named the migration `0152_god_sdd_guards.sql`. At the merge with impl/first-wave it became `0156_god_sdd_guards.sql`, and the code comments that say "0152" mean that migration. Its number is still provisional and is taken at merge.

## Routes and screens whose answer reason changed

The row (tasks.md T-GOD02-04c, DEC-398, DEC-403) says that the reason each route answers changes with the code, and that the delivery names every route and screen so changed. This is that list. A second sweep (review round 2) read every status-form reason that 0156 returns and the routes that call each function. It found the two key codes of the inference route, which round 1 left out, and no other.

- `POST /api/v1/inference/requests`: a refusal answers the declared code in `reason`. 423 answers `sdd:profile_unavailable` (was `profile_unavailable`) or `sdd:ai_paused` (was `paused`). 402 answers `sdd:allowance_cap` (was `cap`). For a cloud profile, 423 also answers `sdd:key_unavailable` (was `key_unavailable`) or `sdd:key_invalid` (was `key_invalid`). `create_inference_request` (0157) answers `inference_refusal_code(v_reason)`, and `INFERENCE_REFUSAL_CODES` in `app/src/domain/inference.ts` holds the same map. The stored `refusal_reason` keeps its value. `inferenceHttpStatus` also reads `cap` in a response stored before 0152.
- The discovery screen (`app/src/app/projects/[projectId]/discovery/[conversationId]/page.tsx` and `ContextAndRequest.tsx`): `app/src/ui/outcomes.ts` maps the three codes to the sentences it showed before. The screen text does not change. `aiRefusalText` gives no sentence for `sdd:key_unavailable` or `sdd:key_invalid`, as it gave none for the former words. A job's stored reason is read as before.
- The cloud sender and the per-minute sweep (`GET /api/v1/cron/inference`, through `sweepCloudJobs` in `app/src/domain/providers/index.ts`): `cloud_claim`, `cloud_fail` and `cloud_result` answer a refusal with its code (`sdd:key_unavailable`, `sdd:key_invalid` and the codes above). The sweep answers counts only, so its answer does not change. The stored failure detail keeps the former words (`refusalWords`).
- `POST /api/v1/connector/jobs/[jobId]/result` and `.../fail`: a refusal keeps its former words in `message`, and `reason` carries the code (`inFormerWords` in `app/src/app/api/_lib.ts`). A workstation installed before 0152 classifies the answer as before.
- `POST /api/v1/connector/pair`: 403 answers `sdd:pairing_invalid` or `sdd:pairing_locked` as its reason (was no reason). Both codes are on the never list. The message text changes too (`app/src/domain/connector.ts`, `pairDevice`). It was "invalid or expired pairing code". It is now "[sdd:pairing_invalid] This pairing code is not valid: it is unknown, used or expired." It was "too many wrong pairing codes recently; retry in N s (a valid code is never refused for this)". It is now "[sdd:pairing_locked] Too many wrong pairing codes were tried. Wait, then try again. Detail: retry in N s (a valid code is never refused for this)".
- `POST` and `DELETE /api/v1/keys`, `POST` and `DELETE /api/v1/admin/profiles/[profileId]/organization-key`, and `DELETE /api/v1/admin/profiles/[profileId]/member-keys/[userId]`: 403 answers `core:not_key_owner` (was `not_owner`) or `core:member_keys_not_allowed` (was `member_keys_not_allowed`). 503 answers `core:key_unavailable` (was `key_unavailable`). The answer's `message` comes from `REFUSAL_TEXT` in `app/src/domain/keys.ts`, now keyed by the new codes, so the text that the key screens show does not change.
- `DELETE /api/v1/admin/users/[userId]/admission` (end admission): 409 answers `core:person_is_approver`, `core:person_is_evidence_reviewer` or `core:admission_not_current` (were `approver`, `evidence-reviewer` and `not-admitted`).
- `POST /api/v1/admin/owner/handover`: 422 answers `god:not_owner` in `reason` and the state in `cause`.
- `POST /api/v1/admin/owner/recovery/cancel`: 409 answers `core:record_missing`, `core:recovery_lapsed` or `core:recovery_replaced` (were `none`, `lapsed` and `replaced`). The admin screen (`app/src/app/admin/AdminActions.tsx`) refreshes on `core:recovery_replaced`.
- `GET /auth/callback`: the first-owner step answers `god:not_owner` with its cause, or a fact code. The route answers a redirect as before. Only the server log changes: it names the code and its cause.
- `POST /auth/shell/exchange` and `GET /auth/shell/finish`: `shell_handover_take` and `shell_handover_issue` answer codes. `SHELL_REFUSAL_CODES` maps each code to the word that the confirmation page showed before, so the page does not change.
- `POST /api/v1/objects/[sha]/access`: `authorize_object_access` answers `C-06-membership` or `sdd:record_missing` (were `forbidden` and `not_found`). The route answers 404 for both, as before (DEC-160), so its answer does not change.
- `POST /api/v1/god/acts/[actId]/approval`: `god_run_operation` passes on every declared reason that an operation returns, with its code. Only a reason that no declaration holds is `core:invariant`.
- Every route: `app/src/domain/errors.ts` sets `reason` for an `[sdd:<code>]`, a core not-a-rule or never-list code and an override rule (`[C-06-membership]`), when the declarations hold the code. Before, only `[core:<code>]` set it.
- The installer (`app/installer/cli.mjs`): an owner recovery refusal prints its cause, or `never-owned`, as before.

## Files outside the row

The row names the migration, the snapshot, `god.ts`, `keys.ts`, `membership.ts`, `inference.ts`, `providers/index.ts`, `connector.ts`, `shellHandover.ts`, `readpaths.ts`, the routes named in it, `app/installer/cli.mjs`, and its tests. Each file below is outside the row.

- `app/src/domain/errors.ts`: it reads `sdd:`, `core:` and `C-` codes against the declarations (audit C-3).
- `app/src/domain/export.ts`: SCHEMA_MIGRATION follows the newest migration ("0152" in the task's commits, "0162" at df4ed4bd3). Each new migration must change it.
- `app/src/ui/outcomes.ts`, `app/src/app/admin/AdminActions.tsx`, `app/src/app/api/_lib.ts`, `app/src/app/api/v1/connector/jobs/[jobId]/result/route.ts`, `.../fail/route.ts` and `app/src/app/auth/shell/finish/route.ts`: they read the new codes, as the list above says.
- `app/connector/worker.ts`: `refusalWords()` reads the former words of a coded message, so the workstation classifies `connector_result`'s refusals as before.
- `app/src/config/installation.ts`, `AGENTS.md`, `README.md` and `app/README.md`: the count lines.
- Tests outside the row: each test that pinned a former reason or text now names the code. The files are in the T-GOD02-04c commits (`git log --grep="T-GOD02-04c:"`). `app/tests/api/routes.test.ts` (4d7bed3dc, 15aa0597f) and `app/tests/ui/compose_outcome.test.ts` (15aa0597f) are the PR #660 CI fixes.

## Failure window

`app/tests/api/routes.test.ts` failed from 29e77c747 to 4d7bed3dc: it expected `profile_unavailable` after the route answered `sdd:profile_unavailable`.
