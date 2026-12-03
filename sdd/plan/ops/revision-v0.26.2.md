---
id: REV-SDD-026-2
title: Revision v0.26.2 - change manifest (a service identity on the routes that take their own bearer)
date: 2026-12-03
status: package candidate 3, review rounds 1 and 2 answered (§5); not approved
derives_from: DEC-366 (Stephen: the credential is accepted on literally every route, device and job routes included); DEC-360 (Gate 1 of revision v0.26, Q-b); REQ-GOD-02
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/clarify-god02-identity-routes-2026-12-03
---

# Revision v0.26.2 - a service identity on the device and job routes

REQ-GOD-02 accepts a service identity's credential "on every route, as a person's session is". The workstation connector's device routes (`/api/v1/connector/pair`, `/claim`, `/jobs/{id}/renew`, `/result`, `/fail`) and the scheduled jobs' routes (`/api/v1/cron/export`, `/inference`, `/mirror`, `/notices`, `/api/v1/ops/health-check`, `/journal-check`, and `/god-check` once SDD-GOD-02 adds it) take no person's session: they authenticate their own bearer, a device token or the scheduler's secret. The T-GOD02-02 build asked what they do with a credential; Stephen answered that it is accepted on literally every route (DEC-366). The approved text did not say how a route tells the credential apart, what each device function and job route then does, or how a job an identity runs is recorded. This revision says it. Until its Gate 1, T-GOD02-02 is built with those routes refusing a service credential 401.

It stays within SDD-GOD-02's approved scope and adds work to T-GOD02-02, -03, -04 and -06 only. REQ-AI-08 and ADR-003 gain a sentence saying how their recheck reads for an identity; it applies only to what SDD-GOD-02 builds, so no other package's tasks change. No requirement, criterion or package is added, and nothing under `app/` or `sdd/tools/` changes here.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/plan/adr/ADR-016-god-record.md` | point 1a (new): the prefix, the device routes with the identity's GOD check, pairing, the job routes' used act, the run's record; point 3: `god_acts.used_at`, `use_god_act`, the trigger's one change to an applied act; point 4: `job:scheduler_only` the one code set aside by a used act, and an act queuing an identity's inference request naming the hand-over of its material; Consequences | DEC-366; round 1 |
| `sdd/plan/adr/ADR-003-*.md` | Decision: for an identity the recheck is that it holds GOD | round 1, H2 |
| `sdd/specs/sdd-first-gui/spec.md` | version 0.20; REQ-GOD-02's credential sentence extends to the routes with their own bearer; REQ-AI-08 a sentence for an identity; REQ-GOD-11 the use of a `run_job` act and `act_not_usable`; AC-89 the one exception; §16 a "Decided for SPEC v0.20" note | DEC-366; round 1 |
| `sdd/plan/plan.md` | version 0.25 (derives from spec v0.20); §24 mechanism (the prefix); §6 rows GOD-01 (prefix, device routes, pairing, the job routes' refusal), GOD-05 (the job routes' act path) and 89 (the exception) | DEC-366; round 1 |
| `sdd/tasks/tasks.md` | version 0.25 (derives from spec v0.20, plan v0.25); §1 row "v0.26.2 package"; T-GOD02-02 (prefix, device-route overloads and cores, cloud requests, pairing, job routes refused until -04, `started_by`, the codes; files), T-GOD02-03 (`run_job`, `used_at`, `use_god_act`), T-GOD02-04 (the act path at the job routes; files) | DEC-366; round 1 |

Not changed: the constitution, `architecture.md`, every other ADR, the baselines, and every requirement, criterion, plan row and task not named above.

## 2. The three questions, with the answers this text drafts

Q-a. How `_lib.ts` tells a service credential from a device token or the scheduler secret. Drafted: by a fixed prefix, `cyos_svc_`, on the credential as issued. A value with the prefix is a service credential on every route and nothing else; a value without it is never looked up as one. Device tokens already start `cyb_`; `cronAuthorized` treats a `CRON_SECRET` that starts with `cyos_svc_` as unset and logs it, and `/api/v1/health` reports a `scheduler_secret` check. Alternative: try each kind in turn. Rejected: a device route would hash a service credential as a device token, and a lookup failing one way would be retried another, which makes the answer depend on order.

Q-b. What each device function and each job route does with an identity actor. Drafted:
- Device routes: the identity is its own connector, in a device's place, through overloads taking `p_actor` and cores that tell a device, an identity and the server apart. Every device check applies (maintenance, one active claim, the request refusal, the cloud route, the lease and claim id, the envelope, the result's assurance, the replay, the failure reasons), and a result is an editable proposal, never applied. One reading for the whole inference path, the server's cloud functions and pairing included: wherever a person's admission or membership is checked, an identity is checked for holding GOD, at every call, so a revocation stops it at its next call. It claims only jobs it queued itself, each queued by a GOD act that reads the job's material in its own transaction and returns it only in its response, so the claim hands it none. A job needing an attestation is not handed to it. It needs no device: `create_pairing_code` refuses it with a declared code; a GOD act setting that aside lets a device be paired that acts as the identity. Alternative: an identity claims any queued job. Rejected: it would run people's requests on a runtime no one attested, without any act.
- Job routes: one shared gate for all seven, `/god-check` included; refused `[job:scheduler_only]` without a usable act. An identity holding GOD proposes a `run_job` act (applied at once when unattended, on its person's approval when directed), then names it in `X-God-Act`; after the job's 503 checks, `use_god_act` marks it used in one conditional update (within 15 minutes, holding current), so one act starts one run. Alternative: any current identity runs a job like the scheduler, with no act. Not drafted: REQ-GOD-02 says without GOD every rule refuses an identity, and "scheduler only" is such a rule. The cost of the drafted answer: `job:scheduler_only` is the one code set aside by using an applied act instead of inside an applying one, because a job outlasts any transaction; REQ-GOD-11 and AC-89 now say so.

Q-c. Whether a job an identity runs is recorded differently. Drafted: yes. `export_runs` and `mirror_parity_runs` gain `started_by` (null for the scheduler); the act's GOD record entry records the approval (the identity, the approver and the route) and `god_acts.used_at` the start; for the five jobs with no run row of their own those are the record; an alert names who started the run. The scheduler's runs are recorded as before.

## 3. Facts checked (2026-12-03, impl/first-wave 83040ccd1)

- Device tokens: `newToken` returns `"cyb_" + randomBytes(32).toString("base64url")`; `bearer()` hashes any `Authorization` value starting `Bearer ` of 20 characters or more in all, so a value of 13 characters passes (`app/src/domain/connector.ts:12-17`).
- The scheduler: `cronAuthorized` compares `Authorization` with `Bearer ${CRON_SECRET}` in constant time and refuses a secret shorter than 16 (`app/src/ops/alerts.ts:51-56`); every route under `cron/` and `ops/` uses it.
- The device functions (latest in 0114): all four look up `devices` by token hash; `connector_claim` and `connector_renew` check the owner's admission; the claim takes jobs with `created_by` the device's owner and a current membership; `job_renew` (0114:228) and `job_held` (0114:138, called by result and fail) recheck membership; `job_held`, `job_renew` treat a null `device_id` as the server's (0114:134, 226, 232), `store_job_result` skips the assurance check for a null device (0114:179), `expire_jobs` records "the server held it" for one (0114:447, 451).
- The server's path: the sweep and `cloud_job_refusal` (0117:45) refuse a requester not admitted and a member (`requester_not_member`); `cloud_renew` (0114:298), `cloud_result` (0117:186) and `cloud_fail` (0119:83) call `job_renew` and `job_held` with the requester, so they recheck its membership too; `create_inference_request` refuses a non-member (0117:77).
- `pair_device(p_code, p_device_name, p_token_hash)` takes no actor and refuses a code whose owner is not admitted (0065:67, kept by 0072); the pair route reads no bearer.
- Run rows: `export_runs` (0092) and `mirror_parity_runs` (0089); no run table for the notice job, the inference sweep, the health probe or the journal check; the job routes write no `request_log` row.

## 4. Path to governing (one-person mode)

Independent agent review rounds until none of medium or higher is open; then the Gate 1 question to Stephen naming the package commit, the scope (SDD-GOD-02), one-person mode with the overrides of DEC-360 and DEC-364, the risks of §6, and Q-a to Q-c with these drafted answers. His verdict is recorded with gate and override tokens and `risks:`; `spec-debt-DEC-366` is resolved by the row that brings the package to Gate 1.

## 5. Review history

**Round 1** (separate agent, on 91f8e8860; round-1.md): 3 high, 7 medium, 7 low. Answered in candidate 2:

| Finding | Answer |
|---|---|
| H1 renew, result and fail recheck membership | The identity's call checks `is_current_god` in place of admission and membership at all four calls. ADR-016 point 1a, row GOD-01, T-GOD02-02 |
| H2 the claim's skipped recheck against REQ-AI-08 and ADR-003; material read outside an act; no holding check | The GOD check at every call; REQ-AI-08 and ADR-003 gain the identity's reading; the act queuing the job names the material's hand-over (point 4) |
| H3 "used" against the act model | `god_acts.used_at` set only by the act function `use_god_act`; point 3's trigger allows that one change; REQ-GOD-11, AC-89, row 89 and point 4 name `job:scheduler_only` as the one code set aside by use |
| M1 the use rule's open points | One conditional update (within 15 minutes, holding current), `act_not_usable` declared, the 503 checks first, a concurrent case in row GOD-05 |
| M2 null `device_id` means the server | `identity_id` matched by the cores, the server's path requires both null, the identity's result passes `check_result_assurance`, `expire_jobs` names it |
| M3 the pair refusal controls nothing | `pair` stays authorised by the code alone; `create_pairing_code` refuses an identity with the declared code, a GOD act able to set it aside |
| M4 the health probe cannot report a bad secret | `cronAuthorized` treats it as unset and logs a fixed error; the installer's diagnostics report it |
| M5 job routes write no request log row | Clause dropped; the entry and `used_at` are the record |
| M6 the act path in T-GOD02-02's deciding row | Moved to row GOD-05 (T-GOD02-04) with `tests/api/god_job_routes` |
| M7 an identity's cloud request | Sent while it holds GOD, refused `requester_not_member` after |
| L1 to L7 | Point 1a restates point 1's credential form; §3 facts corrected; codes and files named in T-GOD02-02 and row GOD-01; the v0.20 note after v0.19's; the tasks row's sources; Consequences; "where the job keeps one" |

**Round 2** (separate agent, on c15c36552; round-2.md): round 1's high findings fixed; no high, 6 medium, 9 low. Answered in candidate 3:

| Finding | Answer |
|---|---|
| M-a the server's cloud path rechecks the requester's membership | One reading: every inference function and core checks `is_current_god` for a user of kind `service` where it checks admission or membership, the cloud functions named; row GOD-01 a completed cloud request |
| M-b pairing for an identity cannot work | `pair_device` reads the same for an owner of kind `service`; an identity's device claims its jobs; a case in row GOD-01; "as today" corrected |
| M-c the material handed at claim | The queuing act reads the material in its own transaction and returns it in its response; a claim for an identity carries none |
| M-d REQ-GOD-11 against AC-89 | REQ-GOD-11 names the exception |
| M-e `/god-check` built by T-GOD02-06 | One shared gate (`_jobGate.ts`) built by -02 and -04, used by -06; row GOD-03 a case; scope widened to -06 |
| M-f the installer cannot see `CRON_SECRET` | `/api/v1/health` reports `scheduler_secret`; Q-a aligned |
| L-1 to L-9 | `identity_id` cleared on requeue and the view names it; the act's rule code, subject and the 15 minutes compared; the declared text of a run's effect; entry for approval, `used_at` for start; files for `started_by` and alerts; row GOD-02 decides `use_god_act`; plan mechanism and "reaches every route"; overloads refuse a person, `not_god_holder`; ADR-003's `derives_from`; the 503 pre-check and `use_god_act` making none |

## 6. Risks of approving in one-person mode (DEC-350)

The verdict would carry Stephen's GOD override of C-11 and the evidence reviewer's parts of C-12, C-35, C-36 and C-40, as DEC-360 and DEC-364 did. What that risks: no second person reads the change, so a mistake the agent review misses reaches the build; no evidence reviewer other than Stephen approves this scope's evidence (DEC-362); and the change widens the bearer surface of ADR-008 to routes that were the connector's and the scheduler's alone, so a flaw in telling the three bearers apart, or in the act path of the job routes, opens those routes to a holder of a leaked credential. Responsibility rests with Stephen as approver and GOD holder.
