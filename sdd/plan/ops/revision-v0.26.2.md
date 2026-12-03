---
id: REV-SDD-026-2
title: Revision v0.26.2 - change manifest (a service identity on the routes that take their own bearer)
date: 2026-12-03
status: package candidate 1; not approved
derives_from: DEC-366 (Stephen: the credential is accepted on literally every route, device and job routes included); DEC-360 (Gate 1 of revision v0.26, Q-b); REQ-GOD-02
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/clarify-god02-identity-routes-2026-12-03
---

# Revision v0.26.2 - a service identity on the device and job routes

REQ-GOD-02 accepts a service identity's credential "on every route, as a person's session is". The workstation connector's device routes (`/api/v1/connector/pair`, `/claim`, `/jobs/{id}/renew`, `/result`, `/fail`) and the scheduled jobs' routes (`/api/v1/cron/export`, `/inference`, `/mirror`, `/notices`, `/api/v1/ops/health-check`, `/journal-check`, and `/god-check` once SDD-GOD-02 adds it) take no person's session: they authenticate their own bearer, a device token or the scheduler's secret. The T-GOD02-02 build asked what they do with a credential; Stephen answered that it is accepted on literally every route (DEC-366). The approved text did not say how a route tells the credential apart, what each device function and job route then does, or how a job an identity runs is recorded. This revision says it. Until its Gate 1, T-GOD02-02 is built with those routes refusing a service credential 401.

It stays within SDD-GOD-02's approved scope and adds work to T-GOD02-02, -03 and -04 only: no requirement, criterion or package is added, no other package is touched, and nothing under `app/` or `sdd/tools/` changes here.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/plan/adr/ADR-016-god-record.md` | point 1a: the prefix, the device routes, the job routes, the run's record | DEC-366 |
| `sdd/specs/sdd-first-gui/spec.md` | version 0.20; REQ-GOD-02's credential sentence extends to the routes with their own bearer; §16 a "Decided for SPEC v0.20" note | DEC-366 |
| `sdd/plan/plan.md` | version 0.25 (derives from spec v0.20); §24 mechanism (the prefix); §6 row GOD-01 (the device and job route cases) | DEC-366 |
| `sdd/tasks/tasks.md` | version 0.25 (derives from spec v0.20, plan v0.25); §1 row "v0.26.2 package"; T-GOD02-02 (the prefix, the device-route overloads, `pair` refused, job routes refused until -04, `started_by`; files), T-GOD02-03 (the operation `run_job`), T-GOD02-04 (the job routes' act path; files) | DEC-366 |

Not changed: the constitution, `architecture.md`, every other ADR, the baselines, and every requirement, criterion, plan row and task not named above.

## 2. The three questions, with the answers this text drafts

Q-a. How `_lib.ts` tells a service credential from a device token or the scheduler secret. Drafted: by a fixed prefix, `cyos_svc_`, on the credential as issued. A value with the prefix is a service credential on every route and nothing else; a value without it is never looked up as one. Device tokens already start `cyb_`; the deployment check refuses a `CRON_SECRET` that starts with `cyos_svc_`. Alternative: try each kind in turn. Rejected: a device route would hash a service credential as a device token, and a lookup failing one way would be retried another, which makes the answer depend on order.

Q-b. What each device function and each job route does with an identity actor. Drafted:
- Device routes: the identity is its own connector, in a device's place, through overloads taking `p_actor`. Every device check applies (maintenance, one active claim, the request refusal, the cloud route, the lease and claim id, the envelope, the replay, the failure reasons), and a result is an editable proposal, never applied. It claims only jobs it queued itself; the claim does not re-check membership, because an identity never holds one and queuing the job already met, or by a GOD act set aside, that rule. A job needing an attestation is not handed to it. `pair` refuses it `[connector:pair_person_only]`, a declared code a GOD act may set aside. Alternative: an identity claims any queued job. Rejected: it would run people's requests on a runtime no one attested, without any act.
- Job routes: refused `[job:scheduler_only]` without GOD. With GOD, each run is a `run_job` GOD act used once: an unattended holder's call proposes and applies it at once under the standing statement; a directed identity names an applied act in `X-God-Act`. The job then runs exactly as for the scheduler. Alternative: any current identity runs a job like the scheduler, with no act. Not drafted: REQ-GOD-02 says without GOD every rule refuses an identity, and "scheduler only" is such a rule.

Q-c. Whether a job an identity runs is recorded differently. Drafted: yes. `export_runs` and `mirror_parity_runs` gain `started_by` (null for the scheduler); the act's GOD record entry names the identity, the approver and the route; the request log row names the identity, and stands with the entry for the jobs that keep no run row; an alert names who started the run. The scheduler's runs are recorded as before.

## 3. Facts checked (2026-12-03, impl/first-wave 83040ccd1)

- Device tokens: `newToken` returns `"cyb_" + randomBytes(32).toString("base64url")`; `bearer()` hashes any `Bearer` value of 20 characters or more (`app/src/domain/connector.ts:12-17`).
- The scheduler: `cronAuthorized` compares `Authorization` with `Bearer ${CRON_SECRET}` in constant time and refuses a secret shorter than 16 (`app/src/ops/alerts.ts:51-56`); every route under `cron/` and `ops/` uses it.
- `connector_claim`, `_renew`, `_result` and `_fail` (latest in 0114) look up `devices` by token hash, check the owner's admission, and claim jobs with `created_by` the device's owner and a current membership.
- Run rows: `export_runs` (0092) and `mirror_parity_runs` (0089); no run table for the notice job, the inference sweep, the health probe or the journal check.

## 4. Path to governing (one-person mode)

Independent agent review rounds until none of medium or higher is open; then the Gate 1 question to Stephen naming the package commit, the scope (SDD-GOD-02), one-person mode with the overrides of DEC-360 and DEC-364, the risks of §6, and Q-a to Q-c with these drafted answers. His verdict is recorded with gate and override tokens and `risks:`; `spec-debt-DEC-366` is resolved by the row that brings the package to Gate 1.

## 5. Review history

(none yet)

## 6. Risks of approving in one-person mode (DEC-350)

The verdict would carry Stephen's GOD override of C-11 and the evidence reviewer's parts of C-12, C-35, C-36 and C-40, as DEC-360 and DEC-364 did. What that risks: no second person reads the change, so a mistake the agent review misses reaches the build; no evidence reviewer other than Stephen approves this scope's evidence (DEC-362); and the change widens the bearer surface of ADR-008 to routes that were the connector's and the scheduler's alone, so a flaw in telling the three bearers apart, or in the act path of the job routes, opens those routes to a holder of a leaked credential. Responsibility rests with Stephen as approver and GOD holder.
