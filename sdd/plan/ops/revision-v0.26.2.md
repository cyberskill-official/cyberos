---
id: REV-SDD-026-2
title: Revision v0.26.2 - change manifest (a service identity on the routes that take their own bearer)
date: 2026-12-03
status: package candidate 13, review rounds 1 to 12 answered (§5); round 12 found nothing of medium or higher; brought to Gate 1; not approved
derives_from: DEC-366 (Stephen: the credential is accepted on literally every route, device and job routes included); DEC-367 (Stephen: option B for the device routes); DEC-368 (Stephen: option A, the material at the claim and pairing by a used act); DEC-360 (Gate 1 of revision v0.26, Q-b); REQ-GOD-02
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/clarify-god02-identity-routes-2026-12-03
---

# Revision v0.26.2 - a service identity on the device and job routes

REQ-GOD-02 accepts a service identity's credential "on every route, as a person's session is". The workstation connector's device routes (`/api/v1/connector/pair`, `/claim`, `/jobs/{id}/renew`, `/result`, `/fail`) and the scheduled jobs' routes (`/api/v1/cron/export`, `/inference`, `/mirror`, `/notices`, `/api/v1/ops/health-check`, `/journal-check`, and `/god-check` once SDD-GOD-02 adds it) take no person's session: they authenticate their own bearer, a device token or the scheduler's secret. The T-GOD02-02 build asked what they do with a credential; Stephen answered that it is accepted on literally every route (DEC-366). The approved text did not say how a route tells the credential apart, what each device function and job route then does, or how a job an identity runs is recorded. This revision says it. Until its Gate 1, T-GOD02-02 is built with those routes refusing a service credential 401.

It stays within SDD-GOD-02's approved scope and adds work to T-GOD02-02 to -06 only, one of them (-05) a change to the workstation connector under `app/connector` (DEC-367). REQ-AI-08 and REQ-KEY-06, and ADR-003 and ADR-010, gain a sentence saying how their recheck reads for an identity; it applies only to what SDD-GOD-02 builds, so no other package's tasks change. No requirement, criterion or package is added, and nothing under `app/` or `sdd/tools/` changes here.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/plan/adr/ADR-016-god-record.md` | point 1a (new): the prefix and the `scheduler_secret` check; one reading of an identity in the inference functions; the device routes; how an identity's job is queued (`queue_inference`) and its material reaches the connector; pairing refused; the job routes' shared gate and used act; the run's record; point 3: `god_acts.used_at`, `use_god_act`; point 3: `used_at` for `run_job`, `queue_inference` and pairing acts; point 4: the three uses of an applied act, the queuing act's material read at the claim (the approved delivery of other GOD reads unchanged); `god_acts.operation_input`; Consequences; `derives_from` | DEC-366, DEC-367, DEC-368; rounds 1 to 12 |
| `sdd/plan/adr/ADR-003-workstation-connector.md` | Decision: the recheck for an identity at claim and result, its access at creation from the queuing act, its material at the claim; `derives_from` | rounds 1 to 12 |
| `sdd/plan/adr/ADR-010-provider-keys.md` | point 4: the requester's recheck for an identity; `derives_from` (DEC-366, DEC-367) | round 3, M1; round 5, L-e |
| `sdd/specs/sdd-first-gui/spec.md` | version 0.20; REQ-GOD-02's credential sentence; REQ-AI-08 and REQ-KEY-06 a sentence for an identity; REQ-GOD-05 and REQ-GOD-11 the uses of an applied act where no act is applying (a job route, a pairing code's redemption, an identity's claim of its queued job) and `act_not_usable`; AC-89 the job routes' gate and pairing as the declared exceptions; §16 a "Decided for SPEC v0.20" note | DEC-366, DEC-367, DEC-368; rounds 1 to 12 |
| `sdd/plan/plan.md` | version 0.25 (derives from spec v0.20); §24 mechanism; §6 rows GOD-01 (prefix, the device routes on fixture jobs, cloud, pairing, the job routes' refusal, `scheduler_secret`), GOD-02 (`use_god_act`; an identity's job end to end through `queue_inference` and the connector), GOD-03 (`/god-check` behind the gate), GOD-05 (the job routes' act path) and 89 (the two declared exceptions by function, the 15 minutes); §2's GOD row; §24 (`act_not_usable` in the state rule) | DEC-366, DEC-367, DEC-368; rounds 1 to 12 |
| `sdd/tasks/tasks.md` | version 0.25 (derives from spec v0.20, plan v0.25); §1 row "v0.26.2 package"; T-GOD02-02 (prefix, the inference functions' reading, the device-route overloads and cores, pairing refused, the gate refusing, `scheduler_secret`, the codes; files), T-GOD02-03 (`run_job`, `used_at`, `use_god_act`), T-GOD02-04 (the gate's act path, `started_by`, pairing's used act; files), T-GOD02-05 (`queue_inference`, the claim's use, `identity_unattested`, the connector's `queue` command; files), T-GOD02-06 (`/god-check` behind the gate) | DEC-366, DEC-367, DEC-368; rounds 1 to 12 |
| `sdd/plan/architecture.md` | version 0.4; §7's pairing, jobs, claim and result lines for a service identity; `derives_from` | rounds 5 to 12 |

Not changed: the constitution, every other ADR, the baselines, and every requirement, criterion, plan row and task not named above.

## 2. The three questions, with the answers this text drafts

Q-a. How `_lib.ts` tells a service credential from a device token or the scheduler secret. Drafted: by a fixed prefix, `cyos_svc_`, on the credential as issued. A value with the prefix is a service credential on every route and nothing else; a value without it is never looked up as one. Device tokens already start `cyb_`; `cronAuthorized` treats a `CRON_SECRET` that starts with `cyos_svc_` as unset and logs it, and `/api/v1/health` reports a `scheduler_secret` check. Alternative: try each kind in turn. Rejected: a device route would hash a service credential as a device token, and a lookup failing one way would be retried another, which makes the answer depend on order.

Q-b. What each device function and each job route does with an identity actor. Drafted:
- Device routes (Stephen chose option B after round 3, DEC-367): the identity is its own connector, in a device's place, through overloads taking `p_actor` and cores that tell a device, an identity and the server apart. Every device check applies, and a result is an editable proposal, never applied. One reading for the whole inference path, the server's cloud functions included: wherever a person's admission or membership is checked, an identity is checked for holding GOD, at every call. It claims only jobs it queued itself, each by a `queue_inference` GOD act, which the workstation connector, run with the identity's credential, proposes with a `queue` command, one act per invocation, for a request its own configuration names; it listens on nothing. Applying the act (at proposal when unattended, at the person's approval when directed) creates the job, stores the SHA-256 of the material's exact text on it and returns the job's id; the identity's claim of that job uses the act once, reads the material and returns it only there (Stephen chose option A after round 6, DEC-368; B, a pending request answered by the approval, had no transport in the app; C, refusing a directed identity, was a limit on GOD). It holds the text in memory for that job only and checks it against the digest at the claim. A local T2 job is refused it with a declared code, since only paired devices are attested. Pairing is refused it with a declared code, which a GOD act may set aside: the code's redemption uses the act the code was created under, once (DEC-368). The options put to Stephen after round 3: A, each device call a GOD act in that call's transaction (the analyst's recommendation; an entry per claim and result); B, this; C, the device routes left out, refused with a declared code.
- Job routes: one shared gate for all seven, `/god-check` included; refused `[job:scheduler_only]` without a usable act. An identity holding GOD proposes a `run_job` act (applied at once when unattended, on its person's approval when directed), then names it in `X-God-Act`; after the job's 503 checks, `use_god_act` marks it used in one conditional update (within 15 minutes, holding current), so one act starts one run. Alternative: any current identity runs a job like the scheduler, with no act. Not drafted: REQ-GOD-02 says without GOD every rule refuses an identity, and "scheduler only" is such a rule. The cost of the drafted answer: three things are done by using an applied act once instead of inside an applying one (a job run, a pairing code's redemption, an identity's claim of its queued job), because each happens in a call no act's transaction covers; REQ-GOD-05, REQ-GOD-11 and AC-89 now say so.

Q-c. Whether a job an identity runs is recorded differently. Drafted: yes. `export_runs` and `mirror_parity_runs` gain `started_by` (null for the scheduler); the act's GOD record entry records the approval (the identity, the approver and the route) and `god_acts.used_at` the start; for the five jobs with no run row of their own those are the record; an alert names who started the run. The scheduler's runs are recorded as before.

## 3. Facts checked (2026-12-03, impl/first-wave 83040ccd1)

- Device tokens: `newToken` returns `"cyb_" + randomBytes(32).toString("base64url")`; `bearer()` hashes any `Authorization` value starting `Bearer ` of 20 characters or more in all, so a value of 13 characters passes (`app/src/domain/connector.ts:12-17`).
- The scheduler: `cronAuthorized` compares `Authorization` with `Bearer ${CRON_SECRET}` in constant time and refuses a secret shorter than 16 (`app/src/ops/alerts.ts:51-56`); every route under `cron/` and `ops/` uses it.
- The device functions (latest in 0114): all four look up `devices` by token hash; `connector_claim` and `connector_renew` check the owner's admission; the claim takes jobs with `created_by` the device's owner and a current membership; `job_renew` (0114:228) and `job_held` (0114:138, called by result and fail) recheck membership; `job_held`, `job_renew` treat a null `device_id` as the server's (0114:134, 226, 232), `store_job_result` skips the assurance check for a null device (0114:179), `expire_jobs` records "the server held it" for one (0114:447, 451).
- The server's path: the sweep and `cloud_job_refusal` (0117:45) refuse a requester not admitted and a member (`requester_not_member`); `cloud_renew` (0114:358, its `job_renew` at 369), `cloud_result` (0117:183) and `cloud_fail` (0119:85) call `job_renew` and `job_held` with the requester, so they recheck its membership too; `create_inference_request` refuses a non-member (0117:77).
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

**Round 3** (separate agent, on f3eba3f15; round-3.md): 1 high, 2 medium, 6 low. The high went to Stephen as a design question (A, B or C above); he chose B (DEC-367). Answered in candidate 4:

| Finding | Answer |
|---|---|
| H1 a device paired to an identity can never complete a job; T2 jobs never run on an identity | No device is paired to an identity (`pair_device` refuses it too); the connector run with the identity's credential takes the material from the queuing act's response and checks `material_sha256`; a local T2 job refused the identity `identity_unattested` |
| M1 REQ-KEY-06, ADR-010 point 4 | Both gain the identity's reading; listed in §1 and the §16 note |
| M2 the queuing act built by no task; row GOD-01 needs acts | `queue_inference` declared in T-GOD02-05 with its statement and entry; row GOD-01 uses fixture jobs; the end-to-end case in row GOD-02 |
| L1 to L6 | §1 complete; `scheduler_secret` failed when short or prefixed, skipped when unset, `health.ts` in the files; ADR-003 "at claim and result"; a directed act's delivery and the job's life in the statement; the result as a proposal in the statement; row GOD-03 wording and the job view |

**Round 4** (separate agent, on 256aa1a99; round-4.md): round 3 answered; 1 high, 2 medium, 9 low. Answered in candidate 5:

| Finding | Answer |
|---|---|
| H-1 a directed `queue_inference` act cannot deliver the material without keeping it | Only an identity marked unattended may propose it (`queue_unattended_only`, raised before any act exists); the alternative, applying a directed act at the identity's next call, would have added an act state and amended point 3 again |
| M-1 how the material reaches the connector process | The connector's `run` process proposes the act through a loopback queue endpoint, holds the text in memory for that job only, never on disk; the act's rule codes, subject and digest named; `cli.ts` and `server.ts` in the files |
| M-2 `pair_device`'s refusal set aside by no act | Named as the second declared exception in point 4, REQ-GOD-11, AC-89 and row 89 |
| L-1 to L-9 | `material_sha256` over the exact JSON text the act returns; the T2 claim filter restated; no material for a cloud job; §6 the credential in the workstation's store; ADR-003's `derives_from`; plan mechanism names `material_sha256`; §3 line numbers corrected; plan row 74 (SDD-KEYS-01) left alone, the identity's cloud case being row GOD-01's; the two statement cases in row GOD-02 and AC-GOD-04 in T-GOD02-05 |

**Round 5** (separate agent, on f0f7ce4df; round-5.md): 2 high, 1 medium, 5 low. Candidate 5's answers to round 4's H-1 and M-1 were wrong. Answered in candidate 6:

| Finding | Answer |
|---|---|
| H-A `queue_unattended_only` is a limit no decision made, and approved point 4 already hands a directed act's read to the identity's pending request | `queue_unattended_only` dropped; a directed `queue_inference` act hands the job's id and material to the proposing process's pending request, answered by the approval, as point 4 says; the direction token and session id given to `run` at its start |
| H-B the connector has no local server, and a loopback endpoint would let any local process get acts applied | No endpoint: the `run` process proposes the act only for the requests its own configuration names, through its outbound client (`server.ts`), and listens on nothing |
| M-A REQ-GOD-05 says every refusal can be set aside; every refusal `pair_device` raises is unreachable by an act | REQ-GOD-05's P sentence names the two exceptions; point 4, REQ-GOD-11, AC-89, row 89 and §24 name every refusal `pair_device` raises; `pair_device` checks `pair_person_only` before the owner's admission |
| L-a to L-e | The v0.20 note restated; §1 rows brought up to date; the tasks §1 row and plan §24 name the two exceptions, §24 and §2's GOD row no longer say "every guard"; the act hands over the job's id; ADR-010 cites DEC-367; `architecture.md` §7 said jobs are created by the GUI, so it is amended (0.4) |

**Round 6** (separate agent, on 9d92bb68a; round-6.md): 1 high, 3 medium, 4 low. M-1 and H-1 went to Stephen as options A, B and C; he chose A (DEC-368). Answered in candidate 7:

| Finding | Answer |
|---|---|
| H-1 no act can set aside a refusal `pair_device` raises, a limit no decision made | `create_pairing_code` inside an act records the act's id on the code; `pair_device` uses it once at redemption and skips the refusals whose codes it names; REQ-GOD-05, REQ-GOD-11, AC-89, point 4, row 89 and T-GOD02-04 |
| M-1 the directed path has no route, transport or bounded wait | Option A: the act creates the job and stores the digest; the identity's claim uses the act once, reads the material and returns it; a mismatch or an unusable act ends the job `invalid_request`; a lapsed claim of such a job ends it |
| M-2 nothing says when the connector proposes the act | A `queue` command, one act per invocation; the configuration names conversation, profile, operation and prompt version |
| M-3 whether the approver receives the material | The approver receives the job's id only; point 4 and REQ-GOD-05 say the material goes only to the identity's claim |
| L-1 to L-4 | The "from its response" wording replaced in ADR-016, ADR-003 and the §16 note; `act_not_usable` in plan §24's state rule; the exceptions declared by function, named in T-GOD02-04; architecture §7's claim line covers an identity's connector |

**Round 7** (separate agent, on aaf4bb668; round-7.md): round 6 answered; no high, 5 medium, 5 low. Answered in candidate 8:

| Finding | Answer |
|---|---|
| M-1 point 4's `god_read` sentence kept the pending request and the approver | Restated: applied at proposal to the identity's request; a `queue_inference` act's read only in the identity's claim, never to the approver |
| M-2 REQ-GOD-11 named only the `run_job` use | REQ-GOD-11 names the three uses; row GOD-02's refusal is a use at a call of another kind |
| M-3 REQ-AI-08 and architecture §7 said no device is paired to an identity | "as its own connector, uses no device"; "not paired (refused with a declared code that a GOD act may set aside)" |
| M-4 nothing binds a used act's read to the claim's transaction | `god_acts.used_txid`, recorded by `use_god_act`; `god_read` accepts a used `queue_inference` act only in that transaction and only for the rows `connector_material` names; point 3, plan §24, T-GOD02-03 and -05 |
| M-5 the pairing cases sat in T-GOD02-05's test clause | Moved to row GOD-05 as `tests/god_pairing_act`, which T-GOD02-04 cites |
| L-1 to L-5 | The fixture claims qualified; `use_god_act` generic with each operation named (`create_pairing_code` for pairing); `expired` with `lease_lapsed_used_act`; DEC-368 cited, Consequences' comma, the columns in §24, the snapshot in T-GOD02-05's files; the T1-only limit named for the Gate 1 question (§6) |

**Round 8** (separate agent, on 74181fb01; round-8.md): round 7 answered except M-4's carriage into the task; 1 high, 3 medium, 6 low. Answered in candidate 9:

| Finding | Answer |
|---|---|
| H-1 candidate 8 narrowed point 4 for every directed agent act, a limit no decision made | Point 4's approved delivery restored word for word; only a `queue_inference` act's read is excepted (DEC-368). Whether the approved "next request on that act" path can be built is outside this revision's question and is named in §6 |
| M-1 `used_txid` binding not in T-GOD02-05 or row GOD-02; who sets `cyberos.god_act` | T-GOD02-05 states the exception to "only inside an applying act"; `use_god_act` sets the flag for a `queue_inference` use; row GOD-02 gains the later-transaction and unnamed-row cases |
| M-2 an unusable pairing act's refusal code | `pair_device` skips nothing and refuses with its own codes, never `act_not_usable`; row GOD-05 says so |
| M-3 the queuing act's inputs and digest | `god_acts.operation_input` (jsonb) keeps the five inputs; the subject digest is their sorted-key JSON's SHA-256, recomputed at approval |
| L-1 to L-6 | `use_god_act` in §24's state rule clauses 2 and 3; §24's planned migrations list the v0.26.2 parts; the unreachable example dropped, the case set by fixture; T-GOD02-02 orders `pair_person_only` before admission; the rule-code condition named per operation; `inference.ts` in T-GOD02-02's and -05's files |

**Round 9** (separate agent, on c544c63aa; round-9.md): round 8 answered; no high, 1 medium, 6 low. Answered in candidate 10:

| Finding | Answer |
|---|---|
| M-1 a device paired to an identity claims the identity's other jobs with their material, outside any GOD read | A device's claim never takes a job created by a user of kind `service`; the pairing act's statement says the device claims none of the identity's jobs; ADR-016 point 1a, T-GOD02-05, rows GOD-02 and GOD-05 |
| L-1 to L-6 | The unreachable `stale` case replaced by the trigger's refusal and equal digests; one SQL helper `god_canonical_json` for the digest; `started_by` placed in T-GOD02-04 and migration 0149; a read outside the named rows returns nothing; the claim's `material_text` string hashed before parsing; T-GOD02-05 returns the directed read's delivery to the analyst, a pending item on the Gate 1 row |

**Round 10** (separate agent, on fc4998f1a; round-10.md): round 9 answered; no high, 1 medium, 5 low. Answered in candidate 11:

| Finding | Answer |
|---|---|
| M-1 "draft content reaches only its own connector" is false for an identity's cloud job | Limited to a local job; a cloud job queued by act is sent by the server as a person's is (REQ-KEY-11), its statement naming the provider, its entry keeping the named rows' digests at application; T-GOD02-05, row GOD-02, §6 |
| L-1 to L-5 | §6 says no device claims an identity's job; `god_canonical_json` built by T-GOD02-03 in 0148; T-GOD02-05 carries the directed-read clause and `pending:god-directed-read-delivery`; the device filter built and tested with T-GOD02-02 (row GOD-01); an identity's claim of a local job without `queue_act_id` ends it `invalid_request` |

**Round 11** (separate agent, on cbb0fa348; round-11.md): round 10 answered; no high, 1 medium, 4 low. Answered in candidate 12:

| Finding | Answer |
|---|---|
| M-1 from T-GOD02-05 on, row GOD-01's requeue and no-material cases cannot happen | Both marked "until T-GOD02-05" in row GOD-01 and T-GOD02-02; T-GOD02-05 changes GOD-01's suites (fixture jobs carrying an applied `queue_inference` act, the lapsed claim `expired`, the requeue branch kept for a direct-SQL fixture), lists their files and cites row GOD-01 |
| L-1 to L-4 | REQ-GOD-05's claim use limited to a local job, the cloud case named; the no-act claim answers that no job is waiting; `god_canonical_json` placed with v0.26.2's additions in §24 and Consequences; the entry's digests taken at application for local and cloud jobs alike |

**Round 12** (separate agent, on bbc9868f5; round-12.md): round 11 answered; no high, no medium, 4 low, answered in candidate 13: the claim's answer stated for the mismatch and unusable-act cases in row GOD-02 and T-GOD02-05; row GOD-01's "until T-GOD02-05" marker placed on the requeue alone; "local fixture jobs that the identity claims"; REQ-GOD-05's two citations joined.

## 6. Risks of approving in one-person mode (DEC-350)

The verdict would carry Stephen's GOD override of C-11 and the evidence reviewer's parts of C-12, C-35, C-36 and C-40, as DEC-360 and DEC-364 did. What that risks: no second person reads the change, so a mistake the agent review misses reaches the build; no evidence reviewer other than Stephen approves this scope's evidence (DEC-362); and the change widens the bearer surface of ADR-008 to routes that were the connector's and the scheduler's alone, so a flaw in telling the three bearers apart, or in the act path of the job routes, opens those routes to a holder of a leaked credential; and with option B (DEC-367) an identity holding GOD runs inference on project content through a runtime no attestation covers, limited to T1 jobs (a local T2 job of an identity never runs, since attestations cover paired devices and no device claims an identity's job; a consequence of DEC-367 and DEC-368 that the verdict approves), with the content it receives named in each queuing act's statement (a cloud job's content going to the profile's provider, as any cloud request's does); and the workstation's protected store then holds a credential that, with GOD, reaches every route, where a device token reached only inference. Approved point 4 also returns a directed agent act's GOD read "to the identity's next request on that act, which the act's approval answers in the same transaction"; round 6 found no transport for that path in the app, and this revision leaves it as approved, so its build may need a later revision: T-GOD02-05 builds a directed agent act's GOD read up to that delivery and returns that one point to the analyst rather than inventing a transport (pending: `pending:god-directed-read-delivery` on the Gate 1 row). Responsibility rests with Stephen as approver and GOD holder.
