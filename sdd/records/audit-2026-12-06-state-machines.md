---
id: REC-AUDIT-006
kind: audit-record
title: Second state-machine audit - the code changed since REC-AUDIT-005, with a decision and a destination for each defect
date: 2026-12-06
status: dated record; facts as of impl/first-wave 54f5448e7, plus the unmerged branches of PR #650 (impl/sdd-god-02, T-GOD02-07) and PR #653 (impl/sdd-god-02-04b, T-GOD02-04b) where a finder says so. Read-only audit with one reader for each area; no finding has a second verifier yet. Findings are resolved in later sessions; this file changes only by a dated note in section 8
scope: what changed since REC-AUDIT-005's base 70968eca6 - app/supabase migrations 0102 to 0150 (and 0151 of PR #653), app/src/domain, app/src/app/api, pages and client components, app/src/ui, connector, installer, app/apple, sdd/tools and .github/workflows; REC-AUDIT-005 machines that this code touched were checked again
requested_by: Stephen Cheng (in session 2026-12-06 - "Find all of the implicit state machines in my app. Make the best decision that will elevate all three: the user experience (UX), developer experience (DX), and agent experience (AX) always, without breaking anything." He also asked that no unforeseen edge case or risk is left.)
author: Claude (analyst, recording); five read-only finder agents, one for each area (A database 0102 to 0125, B database 0126 to 0151, C domain and API, D screens and clients, E tools and workflows), started by the coordinating session
---

# Second state-machine audit - 2026-12-06

Identifiers: a defect is `REC-AUDIT-006 <id>`, with the finder's id: `DB1-n` (area A), `DB2-n` (area B), `C-n` (area C), `UI-n` and `L-n` (area D), `TOOL-n` (area E). Open items: `sm2-tools-batch`, `sm2-audit-exception-expiry`, `sm2-god-batch`, `sm2-app-batch`, `sm2-revision`, `sm2-before-gate2` (opened in the progress log, PRG-2832 and PRG-2833).

## How to read this

- Read-only. No finder ran a test or opened a database. Every scenario comes from reading code, so each one is a claim with line references, not a reproduction.
- One reader for each area. REC-AUDIT-005 checked every high and medium with two more readers (a code trace and an intent check) and a break-check reader. This audit did not do that: each finding has one reader, who wrote a break-check in the same report. Area E tried to refute TOOL-1 and failed; no other finding was refuted. So a finding here is not yet confirmed. Each batch below starts by checking each of its findings again (try to refute it first); a finding that does not hold is closed with the reason.
- Decisions. Each finder gave the smallest change that helps at least one of UX, DX and AX and makes none worse, with what it could break. Section 2 gives where each one goes.
- Approved text silent. Where the specification does not decide the behaviour, the change waits for a revision (section 3, revision v0.26.8), never code first.
- The finders' reports are kept whole in appendices A to E, with their machine catalogues. Their headings are two levels lower than in the original files; nothing else is changed.

## Numbers

- 147 machines: 17 implicit, 70 partly explicit, 60 explicit (A 27, B 35, C 35, D 30, E 20).
- Defects: 1 high, 24 medium, 44 low. None of the high and mediums is tracked by an open item, except TOOL-1 in part (its red run was REC-AUDIT-005 tools-ci-2#3) and TOOL-5 in part (the exception is tracked, its expiry date as a due point is not).
- Fixed since REC-AUDIT-005 and checked again (not findings): end_admission against an owner handover (0135, 0147), run_reviewer_proof against Gate 2's rule (0126, 0132, 0141), acceptance_blockers in the one-person case (0126), concurrent save_provider_key (0119), H7 (task status words), tools-ci-1#3, #4, #7, #8, #9, #11, tools-ci-2#1, #2, #4, the discovery view (ui-client-1), the allowance route (api-routes-1#0).
- Still open from REC-AUDIT-005: sm-audit-lows (with tools-ci-2#0 and the "tooling parses free text" class), sm-audit-gaps. TOOL-14 asked whether sm-audit-lows covers the L-rated defects of REC-AUDIT-005 section 2: it does, from PRG-2832.

## 1. High

### TOOL-1. A kit release published but whose run failed blocks its BUILD number

Where: sdd/tools/kit.py:741-747, .github/workflows/kit-release.yml:94-95, sdd/tools/release_names.py:77-80. The publish step writes the manifest to the registry; a later read-back fails; the run ends red. A re-run is refused ("already published"), the success list never holds the release, and BUILD = newest published + 1 points at a tag that DEC-325 forbids deleting. Kit releases stop until the month changes, and then two releases carry the same BUILD. Decision: publish_release treats a version already in the registry as success when its archive and signature digests equal the ones being published; other content stays refused. Break-check: "a release is never replaced" still holds; it relies on reproducible archive bytes and deterministic signatures; test_kit_release.py needs a case for identical content. Goes to: sm2-tools-batch.

## 2. Every other defect: decision and destination

Each line: id (severity) - the defect in one sentence - the decision in short. Full scenario, file and line, and break-check: the appendix of its area.

### 2.1 Tools batch (sm2-tools-batch, owner implementer, one branch and one pull request, an `sdd/tools/` and `.github/` change: independent review, and the code owner's approval for `.github/`)

- TOOL-1 (high) - section 1.
- TOOL-5 (medium) - audit_exception.py's exception (GHSA-fc5q-39xc-vjpf, picomatch ReDoS, dev tooling only) has EXPIRES 2026-12-18; from 2026-12-19 (UTC) every gate run fails at "Dependency audit", records-only pull requests too. On 2026-12-06 the registry's latest picomatch is 4.0.7, still inside the vulnerable range (npm view, read in this session), so no patch exists yet. Renewing the date extends a risk acceptance that Stephen made (PRG-2094, choice A), so Stephen decides (questions batch 11, E1; item sm2-audit-exception-expiry). Code part, whatever he decides: main() prints a `::warning::` from seven days before EXPIRES. Changing EXPIRES is an `sdd/tools/` change (independent review), not a `.github/` change.
- TOOL-2 (medium) - a local status.py --check reads the kit state at HEAD, so a branch's own unmerged off line passes locally and fails in CI - read refs/remotes/origin/<branch> outside CI and print the ref read.
- TOOL-3 (medium) - a check judged while the kit was off stays green after the kit is turned on - the gate template prints a `::warning::` on the turn-on push to re-run both checks on open pull requests.
- TOOL-4 (medium) - an SDD release counts as published after its only signed copy (a 90-day artifact) expires - document now in docs/releases/README.md and the workflow header that the holder downloads each artifact before 90 days; the real fix comes with T-DIST01-12.
- TOOL-6 (medium, code of PR #650) - the kit-off span is replayed once, in one push run; a failed or timed-out replay is never seen again - keep the rule; print the verdict as one `::error::` annotation and state the template's timeout bound in the guide. Because PR #650 is not merged, this goes into PR #650 before it merges if its implementer can take it there, else into the tools batch. A lasting re-check would slow every later run; it is not proposed.
- TOOL-14 (medium) - REC-AUDIT-005 section 2's L-rated defects had no named item - done by PRG-2832 (sm-audit-lows covers them).
- Lows: TOOL-9 (release notes start from refused tags - start from the newest published tag); TOOL-11 (the status-word message names AGENTS.md, but the kit lists the words in templates/tasks.md - name that file and pin the templates); TOOL-12 (review-evidence-rerun misses a review submitted while a run is finishing - re-fetch reviews at the end, or document); TOOL-8 and TOOL-13 (six kit-state readers by design; prose refusals in CLI tools) - leave, reason recorded in the code comments, and close with that reason if Stephen agrees (questions batch 11, E2). Also REC-AUDIT-005 tools-ci-2#0 and the "tooling parses free text" class (status.py:347, :351, :1097, sdd_docs.py:66, release_notes.py:175, :177), already under sm-audit-lows.

### 2.2 GOD batch (sm2-god-batch, owner implementer, T-GOD02-08 on branch impl/sdd-god-02-rest, or the GOD task that already changes the same function)

These findings are input to T-GOD02-08's own audit; they do not replace it, because T-GOD02-04c to -07 are not finished.

- DB2-1 (medium) - the act page offers Approve on an act that approval will turn stale - one function god_act_stale_reason, called by approve_god_act and by god_act_view, which answers stale_reason and can_approve false. C-9 (low) is the same defect from area C and closes with it. If the approved text fixes god_act_view's fields, the new key goes to revision v0.26.8 first.
- DB2-2 (medium) - whether an applied act can still be used is not readable, and the rule is written twice - one function god_act_use_state used by use_god_act's select and update and by god_act_view; the refusal names the state.
- DB2-4 (medium) - the direction token's "answerable person or S" rule is checked when the token is made, not at proposal or approval - one helper may_direct(identity, person) used by create, propose and approve. The token's revocation and an expiry ceiling need approved text: revision v0.26.8, with C-12.
- C-2 (medium) - an override proposal skips record_override's subject checks, so a proposal that can never apply stays proposed - proposeOverride reads the subject through a member-scoped view first and answers 404 or 412 before it proposes.
- C-3 (medium) - a declared not-a-rule code (core: or sdd:) reaches the API with no `reason` - DomainError sets the qualified reason for GOD_NOT_A_RULE_CODES; a test checks every bracketed code in the snapshot.
- Lows: C-4, GOD part (an act conflict names its state in prose - a code such as `[god:act_not_proposed]`, after C-1 settles the form); C-11 (export alert drops the GOD regression details on two critical branches - spread godDetails); DB2-11 (a revoked or retired identity's queued jobs stay queued - in T-GOD02-05, end them as end_admission does); DB2-12 (end_admission leaves cyberos.core_write set to the end of the transaction - clear it before each return); C-6, GOD part (GOD_HOLDING_STATES has no reader and is compared with a literal - pin it or remove it).

### 2.3 App batch (sm2-app-batch, owner implementer, one branch and one pull request, `app/` with migrations where needed)

- DB1-1 (medium) - an attestation of a revoked device is listed as current, with a revoke control - current_attestation returns null for a revoked device, so the listing and the connector share one rule.
- DB1-2 (medium) - the cloud sweep never requeues a server claim whose lease lapsed, and the stuck job blocks the requester's next job - the sweep calls a write function that runs expire_jobs (maintenance skip kept) before cloud_queued_jobs.
- UI-1 (medium) - the discovery and context forms have no busy state and a new request id for each click, so a double click stores two rows or queues two AI jobs - move both components to useAction's {url, body} form and disable on busy.
- UI-3 (medium) - the recovery import encodes the archive before the hook marks busy - encode inside the guarded call.
- UI-4 (medium) - busy ends before a success navigation lands, so a second click makes a second package or conversation - keep the action busy through the navigation.
- UI-6 (medium) - the devices screen shows pairing state from render time - show the code's expiry and hide it when it passes; refresh on visibility change.
- Lows: DB1-5 (set_member_keys order by now() - a sequence or clock_timestamp()); DB1-6 (alive by the clock restated with mixed operators - one job_alive function); DB1-7 (expire_jobs refusals leave no completed_at); DB1-8 and C-4 proposal part (proposal refusals in prose - a code each); DB1-9 (an ended admission shows as waiting); DB1-10 (independent reviews listed without whether they count); DB1-11 (end_admission ends memberships without the project row lock); DB2-7 (unchanged answers of set_module_state and set_full_separation not logged for replay); DB2-8 (full separation derived three times); DB2-9 (notice default and mail state stored two ways); DB2-13 (views answer an empty project list while SDD is off - add the module state); DB2-14 (publish_event serializes every event-writing transaction - measure before the stream gets readers); C-5 (open save conflict derived twice - a test that holds them equal); C-6, other parts (declared lists not tested against the database - pin them in value_sets.test.ts); C-7 (keyAnswer answers an undeclared reason with no message); C-8 (key actions answer key_unavailable before the authority check); L-2 (connector maps a refused device to lease_lost); L-3 (connector classifies 422s by message prefix); L-4 (renewals can overlap); L-5 (turn count ticks can overlap); L-6 (four components keep their own busy flag); L-7 (Apple shell sign-out flag survives an unreachable answer); L-8 (shell challenge cookie, specified behaviour - a help text line); L-9 (a bound review report cannot be reused after a reload); L-10 (a failed code read fails open on the devices page); L-12 (dead .catch after api(); the home page hides a failed notices read).

### 2.4 Revision v0.26.8 (sm2-revision, owner analyst): the approved text is silent

These wait for a revision; no code before its Gate 1. Each item needs Stephen's choice of the text: sdd/plan/ops/questions-batch-11-2026-12-06.md, section R, with a recommendation for each.

- C-1 (medium) - the form of the refusal `reason`: qualified (`team:not_owner`, `module:module_off`, `god:...`) as core and route codes are, or bare. AC-80 and AC-89 say "its code" only.
- UI-2 (medium) - DEC-248 clause 5 for the promise form of useAction: whether a caller-built request may skip the intent id (about 25 sites, and the one-time credential of identity register and rotate); KeyActions keeps a fresh id so that a typed key never stays in client state.
- UI-5 (medium) - what the frame shows when the session ends while a page is open (the turn count folds 401 into "not known").
- DB1-3 (medium) - whether "awaits a proof" (REQ-J05-08) requires the run's contract to be approved and bound, as Gate 2 does.
- DB2-3 (medium) - the GOD entry kind "correction": who corrects and what a correction carries, or the kind dropped until a writer exists.
- DB2-5 (medium) - an identity whose answerable person's admission ends: refuse the end, re-assign, retire, or flag.
- DB2-6 (medium) - after an owner handover, who is the approver of record for an unattended act under a standing statement the new S did not approve.
- DB2-10 (low) - a list of the acts awaiting a person's approval, and who may cancel a directed act whose director left.
- Lows marked silent by the finders: DB1-4 (how a unit leaves generated scope); C-10 (a member's own key removal and notice setting while SDD is off); C-12 and DB2-4's text part (whether a direction token must still be valid at approval; revocation; an expiry ceiling); L-1 (codes for acceptance blockers); TOOL-7 (whether status.py --check passes while the kit is off, REQ-KITOFF-02 against the guide); TOOL-10 (whether a release candidate number must be the next one; check REQ-VER-01 first); L-11 (the fail-open reads of workstationSelected and aiOn).

## 3. Tie to DEC-408

No Gate 2 candidate goes out while any finding of this audit is open, lows included (DEC-408, DEC-411 Q2 A). Item `sm2-before-gate2` (owner analyst) holds this until the four batch items close. A finding closes by its fix, by its check failing (it does not hold, with the reason), or by its revision's Gate 1 and the code that follows.

## 4. Not audited

- The low-severity notes of REC-AUDIT-005 section 5 were not read again one by one.
- Tests were not read for coverage; a finder read a test only to confirm a claim.
- Migrations and code merged after 54f5448e7, other than the PR #650 and PR #653 branches.
- The second verifier and the break-check reader of REC-AUDIT-005's method (see "How to read this").

## 5. Order of work (an ordered list, no dates)

1. Stephen's decision on the audit exception (sm2-audit-exception-expiry), before 2026-12-18.
2. The tools batch, TOOL-1 and TOOL-5 first.
3. Revision v0.26.8 drafted, reviewed and offered to Gate 1, beside the batches.
4. The GOD batch, inside T-GOD02-08 or the GOD task that changes the same function.
5. The app batch.
6. Each batch: check each finding again, fix, review until no medium or higher is open, fix every low, then merge.
7. The whole-application audit before each Gate 2 candidate (DEC-248) reads this record first.

## 6. Recommendation

The state rule (DEC-248) and the four standards (DEC-409) stay as they are. Two patterns repeat across areas and deserve a check in the review prompt: a derived state computed inside a writer and not offered to the view (DB2-1, DB2-2, C-9, DB1-3), and a rule checked when a record is made but not where it is used (DB2-4, DB2-5, C-2, C-12). Both are clauses 2 and 3 of the state rule; the review prompt can name them as examples.

## 7. Agent experience (from appendix D, and C-1, C-3)

An agent sees the state by code in most refusals. The exceptions are the bare `reason` for team, module and GOD codes (C-1), the missing `reason` for not-a-rule codes (C-3), the connector's prose classification (L-3), blocker kinds (L-1), and replays: on the admin, keys and discovery sites a retried click is a second intent (UI-1, UI-2).

## 8. Dated notes

(none yet)

## Appendix A. Finder report, area A (database, migrations 0102 to 0125)

Kept whole as the finder wrote it (sm2-A.md), headings two levels lower.

### SM2 area A: database, migrations 0102 to 0125

Reviewer: read-only. Code read at origin/impl/first-wave through `git show`. Function bodies are cited at their current definition in `app/supabase/schema.snapshot.sql` (abbreviated "snap"), because migrations 0126 to 0150 re-defined several functions in this area after 0102 to 0125 created them. No tests were run and no database was opened.

No high defect found. Three mediums (DB1-1 to DB1-3) and eight lows (DB1-4 to DB1-11).

#### Suspicions already fixed by later migrations (not findings)

- end_admission racing a handover of the owner role: fixed by 0135 and 0147. end_admission (snap 4842-4908) now takes the god:record advisory lock and locks org_admins FOR UPDATE before it reads the owner.
- run_reviewer_proof bypassing Gate 2's rule: fixed by 0126, 0132 and 0141 (snap 11617-11631 calls the same assessor check as the gate, generation_proof_assessor_ok snap 5886-5911).
- acceptance_blockers in the one-person case: fixed by 0126.
- Concurrent save_provider_key calls: fixed by 0119.

#### Machine catalogue

27 machines. Split: 2 implicit, 9 partly explicit, 16 explicit. "Explicit" means the states are declared once (a check constraint or one domain constant) and the guard and views read that declaration. "Partly" means declared, but a derived state is restated somewhere or one reader or writer does not use the shared rule. "Implicit" means no declaration; the state exists only as a combination of columns.

| # | Machine | States | Declared | Writers | Guards | Read back | Class | DEC-248 notes |
|---|---|---|---|---|---|---|---|---|
| 1 | Inference job status | refused, queued, claimed, completed, expired, cancelled, failed | inference_jobs status check | request (reserve_allowance), connector_claim x2, cloud_claim, job_result, cloud_result, cloud_fail, cancel, expire_jobs, set_profile_enabled (via expire_jobs) | status preconditions in each writer; one_in_flight trigger (snap 7858-7871) | inference_job_view (snap ~7825), connector API, project AI page | explicit | 1 ok; 4 ok (status and refusal_reason returned) |
| 2 | Refusal reason | cap, paused, profile_unavailable, requester_not_member, key_unavailable, key_invalid | refusal_reason check; inference_request_refusal (snap 7885-7898) | reserve_allowance, expire_jobs (snap 5029) | one function decides the reason | job view, request API response | explicit | 2 ok (0105 made pause reach requests through the one function) |
| 3 | Job alive by the clock (lease) | alive, lease lapsed, expired | derived; restated | connector_renew, cloud_renew, job_renew | `expires_at >= now()` (snap 7867) vs `> now()` (snap 8045, 8055, 3683, 3817) | not shown | partly | 2 fails mildly: see DB1-6 |
| 4 | Expiry sweep | lapsed claim requeued, past expiry expired | expire_jobs (snap 4993-5038) | expire_jobs, called from connector_claim, cloud_claim, inference_job_view, set_profile_enabled | skipped in maintenance | none | partly | 3: cloud sweep never runs it, DB1-2 |
| 5 | AI pause | running, paused | installation setting; set_ai_pause (snap ~11916) | set_ai_pause | is_org_admin | admin page, refusal 'paused' | explicit | ok |
| 6 | Profile enabled | enabled, disabled | profiles column; set_profile_enabled (snap 12149-12192) | set_profile_enabled | is_org_admin, module:switch lock, expire_jobs | admin catalogue, refusal profile_unavailable | explicit | ok |
| 7 | Project profile selection | none, selected | select_project_profile (snap ~11820-11850) | select_project_profile | member check, profile enabled | project AI page | explicit | ok |
| 8 | Catalog profile kind and estimate | workstation unpaid, cloud paid with estimate | profiles_cloud_estimate_check (0121 line 31) | add_catalog_profile (0121) | constraint holds for any writer | admin catalogue | explicit | ok; the 0114 overload without an estimate is dropped |
| 9 | Provider key | none, saved, invalid, revoked | provider key table (0113, 0119) | save_provider_key, revoke, cloud_fail (key_invalid) | is_org_admin, lock from 0119 | admin keys page, refusal key_unavailable / key_invalid | explicit | ok |
| 10 | Member keys permission | allowed, not allowed | member_keys_allowed (snap 8225-8235) over installation_decisions | set_member_keys | is_org_admin | admin page, key source | partly | ordering by default now(): DB1-5 |
| 11 | Key source per request | organization key, member key | 0117 key source | reserve_allowance | member_keys_allowed | job view | explicit | ok |
| 12 | Server send (cloud job) | queued, claimed by server, completed, failed, requeued | cloud_claim (snap 3671), cloud_result (3839-3872), cloud_fail (3712-3761) | sweepCloudJobs (app/src/domain/providers/index.ts:229-245) via cloud_queued_jobs (snap 3808-3820) | cloud_claim checks status, expiry, route class | job view | partly | 3: lapsed server claims are not requeued by the sweep, DB1-2 |
| 13 | Device | paired, revoked | devices.revoked_at (snap 504-515) | pairing, unpair, end_admission (snap 4890) | owner of device or S | admin devices list | explicit | ok |
| 14 | Attestation | current, superseded, revoked, expired | ATTESTATION_STATES (app/src/domain/connector.ts:61); attestation_listing (snap 2923-2944); current_attestation (snap 4471-4483) | record_attestation, revoke_attestation (snap 11407), supersede on new attestation | revoke checks state | admin page (app/src/app/admin/page.tsx:206) | partly | 2 fails: listing ignores device revocation, DB1-1 |
| 15 | Coverage unit classification (generated scope) | hand-written, generated, released | record_coverage_unit (snap 9904-9927) | record_coverage_unit, record_proof (copies class, snap ~10411-10446) | writer guard snap 9917-9920 | coverage page, generated_scope_units (snap 5857-5872) | partly | release path: DB1-4 |
| 16 | Generated scope approval | unapproved, approved | 0103 approver | approve call (0103) | approver rule | delivery_generated_scope (snap 4593) | explicit | ok |
| 17 | Generation contract | draft, frozen, approved, bound | create_generation_contract (snap 4264-4290), 0104 approver | create, freeze, approve | approver rule | delivery_generated_scope lists approved only | partly | record_run_manifest accepts any frozen contract: DB1-3 |
| 18 | Run manifest | recorded | run_manifests table | record_run_manifest (snap 10518-10538) | digest match, frozen contract | delivery page named runs (snap 4700-4735) | explicit | see DB1-3 for what it lets through |
| 19 | Proof offered / counted | awaits proof, proof offered, counted | proof_offered (snap 9283-9310), counted_proof (snap 4117-4146) | record_proof | proof_write_rule, case, creator, evidence reviewer | resume 'proof' item, delivery_view can_prove | partly | 3 fails: offered where Gate 2 refuses, DB1-3 |
| 20 | Reviewer proof run | none, run | run_reviewer_proof (snap 11617-11631) | run_reviewer_proof | generation_proof_assessor_ok, same as gate | delivery page | explicit | fixed by 0126/0132/0141 |
| 21 | Proposal | open, applied, discarded | proposal columns | apply_proposal (snap ~2696-2722), discard_proposal (snap 4802-4822, 0106) | status preconditions | proposal list | partly | 4: refusals in prose, DB1-8 |
| 22 | Owner role handover | owner A, owner B | HANDOVER_REFUSALS (app/src/domain/membership.ts) | hand_over_org_admin (snap 7412-7439), move_org_admin (snap 8498-8532) | owner lock (installation_settings exclusive) | admin page | explicit | ok |
| 23 | Owner recovery | none, started, recovered | start_owner_recovery (snap 12358), recover_owner (snap 10572-10596) | both | waiting period, owner lock | admin page, recovery notice | explicit | ok |
| 24 | Admission | not admitted, admitted, ended | is_admitted (snap 7900): admitted_at is not null | admit, end_admission | is_org_admin | admission list (snap ~11170-11177) | implicit | "ended" has no state of its own: DB1-9 |
| 25 | Admission end refusals | owner, last admin, not admitted, and others | ADMISSION_END_REFUSALS (app/src/domain/membership.ts) | end_admission | god:record lock, org_admins FOR UPDATE | admin page | explicit | ok |
| 26 | Project membership end | member, removed | membership rows | end_admission (snap 4884), remove_member (snap 10675), remove_member_by_owner (snap 10704) | each writer checks its actor | team page | explicit | lock difference: DB1-11 |
| 27 | Generated scope release | counted generated, released | none | none found | none | coverage page shows nothing | implicit | see DB1-4 |

Home queue values (0112), shell handover (0120: app/src/domain/shellHandover.ts and app/src/app/auth/shell/exchange/route.ts) and the team migrations 0122 to 0125 were read; shell handover declares its refusals once and has no defect. Home queue items are read back through resume_view (snap 10956); the 'proof' item inherits DB1-3. The team case and independent reviews are counted under machine 26 and DB1-10.

DEC-248 clause 5 (client actions use the shared action hook) is outside the database; area A has no finding for it.

#### Defects

##### DB1-1 (medium): an attestation of a revoked device is listed as current, with a revoke control

Scenario: S unpairs a device, or end_admission revokes the member's devices (snap 4890 sets devices.revoked_at). The device's last attestation has not expired. attestation_listing (snap 2923-2944, from 0108) sets state 'current' when `current_attestation(a.device_id)->>'id' = a.id::text`, and its join to devices has no `d.revoked_at is null` filter. current_attestation (snap 4471-4483) checks only superseded_at, revoked_at of the attestation and attestation_ends_at, not the device. The admin page maps `current: a.state === "current"` (app/src/app/admin/page.tsx:206) and offers revoke on a device that no longer exists for the connector paths. REQ-AI-14 (spec line 267) speaks of "attestations of every paired device".

DEC-248: clause 2 fails. "Current attestation" has two meanings: connector_claim filters revoked devices, the listing does not.

Tracked: no. Not in standing.md, the progress.md pending items, sm-audit-* or REC-AUDIT-005.

Decision: have current_attestation return null when the device is revoked (join devices on id with `revoked_at is null`), so the listing, the connector and any later reader share one rule. Smaller alternative: add `and d.revoked_at is null` to the state expression in attestation_listing, showing such rows as 'revoked'. Helps UX (no stale revoke control) and AX (one answer per device); worsens none. Break-check: tests/api/attestation_listing.test.ts; the admin page; connector paths already refuse revoked devices, so their result does not change.

##### DB1-2 (medium): the cloud sweep never requeues a server claim whose lease lapsed

Scenario: a cloud-only installation (no workstation polling connector_claim). The cron (app/src/app/api/v1/cron/inference/route.ts:20) runs sweepCloudJobs (app/src/domain/providers/index.ts:229-245), which calls cloud_queued_jobs (snap 3808-3820) and then sends each id. The function serving one send dies after cloud_claim. The job stays 'claimed' with lease_until in the past. cloud_queued_jobs is `STABLE` SQL, selects only `status = 'queued'`, and runs no expire_jobs. expire_jobs (snap 5014, 5028) is the only writer that requeues a lapsed claim, and it runs only from connector_claim, cloud_claim (for the one id passed, after it is already chosen), inference_job_view and set_profile_enabled. If nobody opens the job, it is never requeued and retried, and it sits 'claimed' until a later reader expires it. Meanwhile inference_jobs_one_in_flight (snap 7858-7871) counts it alive until expires_at, so the requester cannot queue another job on that profile.

DEC-248: clause 3 fails. The same lifecycle has a sweep on the connector and view paths and none on the server-send path.

Tracked: no. DEC-323 settles server sends but names no requeue on this path; no pending item mentions it.

Decision: the sweep calls a write RPC that runs expire_jobs (respecting the maintenance skip) before cloud_queued_jobs. Do not make cloud_queued_jobs volatile: god.ts:738 classifies it as a read. Helps AX (the job retries) and UX (the requester is not blocked); worsens none. Break-check: tests/cloud_jobs.test.ts; the maintenance window (expire_jobs must stay skipped); the sweep's per-minute cost is one extra call.

##### DB1-3 (medium, approved text silent): a proof is offered for a run whose contract Gate 2 will refuse

Scenario: an engineer records a run with record_run_manifest (snap 10518-10538) against a contract that is frozen but not approved, not bound, or for another revision; the function reads `generation_contracts where id = p_contract and frozen_at is not null` and checks only the digest. proof_offered (snap 9283-9310) then offers the evidence reviewer a proof: it checks counted_proof, proof_write_rule, the case, the creator, the evidence reviewer and the latest undecided version, but not the contract. The resume 'proof' item and delivery_view can_prove show it. generated_scope_proof (snap 5817-5820) refuses such a run at Gate 2, so the reviewer's work cannot count. delivery_generated_scope (snap 4593) lists only approved contracts, so the delivery page and the proof queue disagree about the same run.

DEC-248: clause 3 fails (a rule checked at use, Gate 2, is not checked where the proof is offered).

Tracked: no.

Decision: REQ-J05-08 (spec line 142) defines "awaits a proof" without contract approval, so the spec is silent and this needs a revision first. Smallest change after the revision: proof_offered calls the same contract test generated_scope_proof applies (snap 5817-5820), extracted into one function, or the row carries a blocker code naming the contract state. Helps UX and AX (no dead proof work); worsens none. Break-check: tests for proof_offered and delivery_view; resume_view's proof count.

##### DB1-4 (low, approved text silent): a generated unit has no path out of "generated"

generated_scope_units (snap 5857-5872) and record_coverage_unit's guard (snap 9917-9920) let a unit become generated, and record_proof copies the class to each new coverage version (snap ~10411-10446). No writer releases a unit back to hand-written, and the coverage page does not flag a unit that Gate 2 still counts as generated. Partly tracked: state01-review-lows names the missing flag. The spec does not say how a unit leaves generated scope; needs a revision before code.

##### DB1-5 (low): concurrent opposite set_member_keys calls can invert

member_keys_allowed (snap 8225-8235) takes the latest installation_decisions row by decided_at, whose default is now() (snap 1070). now() is the transaction start, so two overlapping transactions can commit in the opposite order of their timestamps and the earlier commit wins. Fix: order by a sequence id, or default to clock_timestamp(). Not tracked (keys01-review-lows covers other points).

##### DB1-6 (low): "alive by the clock" is restated with mixed operators

inference_jobs_one_in_flight uses `expires_at >= now()` (snap 7867); job_renew (snap 8045, 8055), connector_claim (snap 3893, 3926), cloud_claim (snap 3683) and expire_jobs (snap 5010, 5021, 5028) use strict comparisons. At the exact instant a job is both alive for the trigger and not claimable. Fix: one SQL function job_alive(expires_at, lease_until) used everywhere. Not tracked.

##### DB1-7 (low): expire_jobs refusals leave no completed_at and no availability event

expire_jobs (snap 5029) sets refused jobs without completed_at and appends no availability event. Readers that sort or age by completed_at see a terminal job with no end time. Fix: set completed_at = now() in that branch. Not tracked.

##### DB1-8 (low): proposal refusals are prose, not codes

apply_proposal (snap ~2716) and discard_proposal (snap 4818) raise refusals whose state is only in the message text. DEC-248 clause 4 asks for the state in a code. Fix: prefix each with a refusal code (as membership.ts does). Not tracked.

##### DB1-9 (low): admission ended is shown as "not yet admitted"

is_admitted (snap 7900) tests admitted_at is not null; the admission list (snap ~11170-11177) selects `users where kind = 'person' and admitted_at is null`, so a person whose admission S ended reappears as waiting for admission. Fix: an ended_at column (or reuse the end record) and exclude or label it. Not tracked.

##### DB1-10 (low): independent reviews are listed without saying whether they count

The views at snap 4688 and 11399 list independent reviews (0123) without the counts flag that review_condition_met (snap 11241-11264) computes. Team area; noted for the area owner. Not tracked.

##### DB1-11 (low): end_admission ends memberships without the project row lock

end_admission ends project memberships (snap 4884) without taking the project row lock that ADR-013 point 1 asks for, unlike remove_member (snap 10675) and remove_member_by_owner (snap 10704). Impact is small because end_admission already holds god:record and the org_admins row lock. Related to owner01-review-lows ("older owner-only writers take no owner lock"), not the same point.

#### Checked with no defect

0105 inference_request_refusal (one function decides the refusal reason); 0113 and 0119 provider keys; 0118 export excludes keys; 0120 shell handover; 0121 cloud estimate (enforced by a check constraint for any writer); 0110 and 0111 owner handover and recovery as now defined.

## Appendix B. Finder report, area B (database, migrations 0126 to 0151)

Kept whole as the finder wrote it (sm2-B.md), headings two levels lower.

### Second state-machine audit, area B (database, migrations 0126 to 0150, and 0151 of PR #653)

Read-only. Base: origin/impl/first-wave 54f5448e7 (contains 70968eca6). Files read: app/supabase/migrations/0126 to 0150, app/supabase/schema.snapshot.sql, and 0151_god_core_guards.sql from origin/impl/sdd-god-02-04b (PR #653, not merged), against spec.md sections 2, 5, 6, 24, 26, DEC-248 and REC-AUDIT-005 sections 6 and 8. No test was run, no database touched. Line numbers are of the migration files unless a path says otherwise; "snapshot" is app/supabase/schema.snapshot.sql at the base. Every scenario is a claim from reading code.

Scope note: 0126 to 0142 (team rules, cloud spend, admission locks, first day, notices, wording) were read for machines; the team package had its own state audit (0130, "audit of 992e423ba") and 0139/0140 change wording only. Most depth went to 0143 to 0151 (module switch, guard, publication, GOD record, identities, acts, record read, set-aside, core guards), which are new since 70968eca6. T-GOD02-08 is the GOD package's own planned state audit; the GOD findings below are input to it.

#### Numbers

- 35 machines: 11 explicit, 21 partly explicit, 3 implicit.
- Defects: no high; 6 medium (DB2-1 to DB2-6); 8 low (DB2-7 to DB2-14).
- None of the 14 is tracked by an open item (grep of progress.md and standing.md for pending: items, sm-audit-*, and REC-AUDIT-005). Related but different: god03-r13-lows (act page wording), god02-override-200-applied (route status codes), cloud-failed-job-spend, counted-proof-decided, team12-latest-version.
- Approved text silent (needs a revision, not code): DB2-3, DB2-5, DB2-6, DB2-10.

#### Catalogue

| Id | Machine | Explicitness | States | Declared in | Writers | Read back |
|---|---|---|---|---|---|---|
| M1 | Module switch | explicit | on, off; default by absence (sdd on, evolve off) | modules.ts MODULE_STATES; module_switches checks (0143:26-27); module_status default CASE (0143:44), tested equal (tests/modules_switch.test.ts) | set_module_state (0143:61, 0145:206, 0151) | module_status/module_state; Organization screen Modules tab |
| M2 | Module record-kind write guard | partly | allowed (on), allowed (declared function writer flag), allowed (owner session), allowed (GOD act naming module:module_off, PR #653), refused module_off | module_record_kinds, module_core_writers (0144:76-112); transaction setting cyberos.core_write (implicit) | module_record_guard trigger on every SDD kind (0144:141-194); module_write_allowed (0144:120, 0151:2358) | refusal `[module:<id>:off]` |
| M3 | Module read side | partly | readable, hidden (restrictive policy), project lists empty in resume_view/org_admin_view while sdd off | module_readable (0144:169), policies (0144:191) | - | screens read module state separately |
| M4 | Module event stream | explicit | published (seq gap-free), not published (module off) | module_event_kinds() (0145:81, 0146:116), tested equal | publish_event (0145:120) via module_event_trigger, set_module_state, append_god_entry | read_module_events (service role, no reader in release 1) |
| M5 | Stream reader permission | explicit | not permitted, permitted, reader off | module_stream_readers() (0145:106) | migrations only | read_module_events refusals |
| M6 | Membership end attribution | partly | current (ended_by null), ended with actor, ended before 0145 (ended_by null) | memberships_ended_by_with_end check, memberships_ended_by_once trigger (0145:231-248) | end_admission, remove_member, remove_member_by_owner | membership_ended event actor |
| M7 | GOD record and chain | explicit | entries seq 1..n; chain holds, broken at seq k | god_record (0146:56), verify_god_chain (0146:174), god_record_check (0149) | append_god_entry only (0146:142) | god_record_view, god_entries_for_project, exports' manifests |
| M8 | GOD record entry kind | partly | grant, revocation, act, correction, carried, credential, restore | check (0146:59), god.ts GOD_ENTRY_KINDS | every kind but correction has a writer | entry json |
| M9 | GOD holding | partly | not holder, holder as S (implicit, no row), holder by row (person admitted / identity not retired), revoked | is_current_god (0147:179, snapshot 7936), god_holding_ref (snapshot 6378) | grant_god (2 forms), revoke_god, retire_service_identity, end_admission, move_org_admin | org_admin_view role list |
| M10 | Service identity | partly | registered, retired | service_identities (0147:120), retired check | register/retire_service_identity (0147, 0150, 0151) | org_admin_view |
| M11 | Service credential | partly | current, ended, expired (clock) | service_credentials, one-current index (0147:134-145) | register, rotate, retire | resolve_service_credential usable flag |
| M12 | Identity's answerable person | implicit | answerable person admitted, not admitted | checked only in register (0147:300-303; 0151:987-989) | register only (never changes) | org_admin_view answerable_email |
| M13 | Direction token | implicit | valid, expired (clock), person not admitted; no revoked state | god_direction_tokens (0148:146) | create_direction_token (0150:756) | none; checked in propose (0150:888-890) |
| M14 | GOD act | explicit | proposed, applying (in-transaction only), applied, cancelled, stale | god.ts GOD_ACT_STATES and GOD_ACT_TRANSITIONS; check and god_acts_guard (0148:160-261, 0151:2156) | propose, approve, cancel, use (act functions only) | god_act_view (0151:2128; snapshot 5957) |
| M15 | Applied act use | implicit | not usable kind, usable, used, lapsed (15 minutes), holder's holding changed | inline in use_god_act (0150:1043-1068); window god_act_use_window (0150:1021) | use_god_act | none (god_act_view has no used_at) |
| M16 | Act transaction flags | partly | cyberos.god_act (applying act; or used queue_inference act), cyberos.god_act_fn (which act function) | god_acts_guard, god_set_aside (0151:126) | act functions | - |
| M17 | Owner role with GOD carry-over | partly | current S, ended S kept as holder by a row granted by self, new S holding as S | move_org_admin (0147:386) | hand_over_org_admin, recovered sign-in | org_admin_view |
| M18 | User kind | explicit | person, service; never changes | users.kind check, users_kind_fixed, users_service_never_admitted (0147) | register_service_identity inserts service | - |
| M19 | Inference job claimant | partly | device, identity, server (both null) | inference_jobs_one_claimant (0147:684) | connector_claim (both forms), cloud_claim, expire_jobs | inference_job_view |
| M20 | Pairing code with act | partly | issued, used, expired; with or without god_act_id | pairing_codes.god_act_id (0150:1117) | create_pairing_code, pair_device (0150:1119-1198) | devices page |
| M21 | Run starter | partly | scheduler (null), identity | export_runs/mirror_parity_runs.started_by (0150:1203-1204) | record_export_run, record_mirror_parity | - |
| M22 | Team case | partly | one, two, full; package case vs project's current members' case | team_case_of (snapshot 12663), team_case, project_team_case | derived | gates, resume_view, delivery_view, org_admin_view |
| M23 | Full separation setting | partly | required, not required (default by absence) | separation_settings history | set_full_separation | separation_view; read inline in 3 functions |
| M24 | Proof write rule and offer | partly | refused (code), allowed; offered, not offered | proof_write_rule (0130:18), proof_offered (0141, 0142) | record_proof | delivery_view can_prove, resume_view proof item |
| M25 | Independent review condition | partly | missing, wrong subject, incomplete, names actor, met | review_condition_met (0132:15) | record_independent_review | gates, revision_view, delivery_view |
| M26 | Decision team label | explicit | case one/two/full with counted, assessed_by, reviewed_by | decisions_team_label_shape (snapshot) | gate1_approve, gate2_accept | team_label_view, trace_label_names |
| M27 | Person's notice setting | partly | on (default by absence), off | person_notice_settings (0137:29) | set_notice_setting | notice_setting_view, notice_people |
| M28 | Mail verification state | partly | never verified, verified not yet checked (mail_state null), verified, changed_since_verification | installation_settings mail columns (0137:62-77) | record_mail_verification, record_mail_state | notice_setting_view, mail_status |
| M29 | Notice observation | partly | never reached, reached with last kept count | notice_observations (0137:39) | record_notice_reach | notice_people |
| M30 | Sent notice outcome | explicit | sent, smtp_refused, smtp_unreachable, smtp_timeout, address_invalid | sent_notices check (0137:52) | record_notice_reach | notice_people sent_recently |
| M31 | Cloud reservation end by failure reason | explicit | settled (may be charged), released (not sent or provider error) | cloud_failure_charged (0134:43), pinned to the sender's list; provider_not_reached (0138) | cloud_fail, cloud_result, expire_jobs, cancel, end_admission | - |
| M32 | Maintenance window with act exception | partly | open (writes refused), open but act names core:maintenance, closed | maintenance_guard (0150:141) | set_maintenance | maintenance_view |
| M33 | Owner recovery pending | partly | none, pending, lapsed, replaced | owner_recovery_pending; installation_settings | cancel_owner_recovery (0150:1403), move_org_admin | owner_recovery_view |
| M34 | Export manifest GOD head and check | explicit | head recorded; check clean, break at seq with reason | exports_god_record trigger (0149) | every export | manifest |
| M35 | Release record | explicit | recorded, numbered per project | record_release (wording only in 0140) | record_release | release views |

REC-AUDIT-005 machines this code touched, re-checked: "GOD holder grant" (now M9, S holds implicitly; is_current_god is still the one function, god_holding_ref calls it); "GOD override record and rules" (record_override is a GOD act since 0150:1534); "Organization admin role" (the end now has writers, move_org_admin; identities refused by owner_never_service 0150:1262); "User admission" (service rows never admitted, 0147 users_service_never_admitted); "Pairing code and lockout" and "Device paired/revoked/seen" (pair_device now uses a code's act first, 0150:1148). No new defect found in those beyond DB2-4 and DB2-11.

#### Medium

##### DB2-1. The act page offers Approve on an act that approval turns stale

- Machine M14. Clauses failing: 2 (the derived state "stale" is computed only inside approve_god_act), 4 (the screen cannot read it before acting).
- Scenario: person H, a GOD holder, proposes an act. S then revokes H's GOD (or the subject record changes, or an input record changes). H opens /god/acts/<id>: god_act_view answers state proposed and can_approve true (0151:2151; merged form 0148:1105), so the page shows Approve (app/src/app/god/acts/[actId]/page.tsx:52-53). H reads the statement and approves; approve_god_act re-checks holding, subject, input and statement (0150:985-988; 0151:2009-2012), writes stale and the route answers 412 statement_stale (app/src/domain/godActs.ts:50). The person learned the act was dead only after approving it.
- Tracked: no.
- Decision: move the condition at 0150:985-988 into one function, `god_act_stale_reason(a god_acts) returns text` (null when current), called by approve_god_act (unchanged behaviour) and by god_act_view, which adds `stale_reason` and answers can_approve false when it is not null; the stored state stays proposed until approval or cancel, as the spec's state model says. Helps UX (no dead Approve), DX and AX (one derivation, a readable reason).
- Break-check: the view runs god_statement again (one act, no write, STABLE allowed); god_operation_input may read records the viewer cannot otherwise read, but only its digest comparison leaves the function, so nothing is disclosed; the view reads without the locks approval takes, so a race can still end in a 412, which approval keeps deciding; the act tests that pin the view's keys need the new key.

##### DB2-2. Whether an applied act can still be used is not readable, and its rule is written twice

- Machine M15. Clauses failing: 2 (the "usable" derivation is inline twice in use_god_act, 0150:1043-1052 and 1062-1067), 4 (god_act_view returns no used_at and no use state, 0151:2140-2151).
- Scenario: a queue_inference act of an identity is applied at T. Its connector does not claim by T+15 minutes. The act page shows applied with its entry, as for a used act; the claim is refused `[god:act_not_usable]` with a sentence listing five possible causes (0150:1054-1056) and no way to tell which. A create_pairing_code act whose code was not redeemed in time reads the same.
- Tracked: no.
- Decision: one function `god_act_use_state(a god_acts)` answering not_usable_kind, usable, used, lapsed or holding_changed; use_god_act's select and update both use it in their WHERE (the FOR UPDATE row lock is kept); god_act_view returns used_at and the use state, and the refusal names the state. Helps UX, DX and AX.
- Break-check: the guard's use_god_act branch (0151:2193-2203) is unchanged; the conditional update must keep its predicates on the row so concurrent uses still serialize; the refusal text stays act_not_usable's, only a detail is added.

##### DB2-3. The entry kind "correction" is declared and approved but nothing writes it

- Machine M8. Clause failing: 1 (a declared state with no writer); the approved texts disagree (spec section 5 row "GOD record entry", spec.md:185, and REQ-GOD-06, spec.md:756, say an entry is added by a correction citing the entry it corrects; the check at 0146:59 and god.ts GOD_ENTRY_KINDS declare it; no function in 0146 to 0151 or the snapshot appends it, and no task row T-GOD02-01 to -08 in sdd/tasks/tasks.md:490-500 builds it).
- Scenario: an entry recorded with a wrong field (for example a carried override whose subject was mis-recorded before SPEC v0.18) cannot be corrected through the application; the only path is a direct database write, which the chain reports as a break.
- Tracked: no.
- Decision: the approved text is silent on who corrects and what a correction may carry, so this needs a revision: either a task for a correction writer (who may correct, which fields, citing cites_seq), or the kind dropped from the declaration until one exists. No code before that.
- Break-check: dropping the kind changes the check constraint and god.ts together (tested equal); adding a writer must go through append_god_entry and take the GOD record's lock first.

##### DB2-4. The direction token's "answerable person or S" rule is checked when the token is made, not when it is used

- Machine M13. Clause failing: 3 (a rule checked at write and not where the record is used).
- Scenario: S makes a direction token for identity X with an expiry a year away (no upper bound, 0148:146-156; 0150:779-781). S hands the owner role to P; the former S stays admitted and keeps GOD as a holder (move_org_admin, 0147:405-409) but is neither S nor X's answerable person. X proposes with the old token: propose checks only expiry and the person's admission (0150:888-890). The former S approves: approve checks only that the actor is the directing person and admitted (0150:965). REQ-GOD-09 (spec.md:759) says the directing person is the identity's answerable person or S. There is also no way to end a token before its expiry.
- Tracked: no (the "interim" note in 0148's header was settled by DEC-370, which the creation check implements).
- Decision: add `and (d.person = s.answerable_user_id or is_org_admin(d.person))` to propose's token lookup, and the same test of directing_user_id in approve_god_act before it applies (refused `[god:statement_not_approved]`, never set aside). Helps UX and AX (the rule holds at every step), DX (one rule, ideally one helper `may_direct(identity, person)` used by all three).
- Break-check: tokens of the answerable person are unaffected; S's tokens stop working after a handover, which REQ-GOD-09 implies; an act already proposed under such a token becomes unapprovable and its holder can still cancel it. A token revocation path and an expiry ceiling would need approved text (low, part of this item).

##### DB2-5. An identity outlives its answerable person's admission

- Machine M12 with M9 and M10. Clause failing: 3 (answerable_not_admitted is checked at registration only).
- Scenario: S registers identity X with answerable person A (0151:987-989), grants X GOD with a standing statement. S later ends A's admission: end_admission neither refuses nor reports it (0150:1310-1370; its refusals are owner, approver, evidence reviewer). X keeps its holding and credential; org_admin_view still names A as answerable (0151:476); A's tokens stop working (propose checks is_admitted(d.person), 0150:890), A's pending directed acts can no longer be approved by anyone, and no function changes answerable_user_id.
- Tracked: no.
- Decision: the approved text (REQ-GOD-02, REQ-GOD-09) says nothing about this, so a revision decides: refuse the end while the person answers for a current identity (as for an approver), or retire or re-assign the identity's answerable person, or flag it. Code that helps now without a revision: org_admin_view marks an identity whose answerable person is not admitted. 
- Break-check: a refusal in end_admission adds a status reason the route and screen must word; a re-assign needs a new writer and a GOD record entry decision.

##### DB2-6. An unattended act names as approver an S who did not approve the standing statement

- Machine M14 with M17. Approved text silent (which S, after a handover).
- Scenario: S1 grants identity X GOD with a standing statement (REQ-GOD-03). S1 hands the role to S2; every holding stays (REQ-DIST-15, move_org_admin 0147:386-411). X, unattended, proposes an act: it is applied at once with approved_by the current S, S2 (0150:934-936), citing the grant's entry. The entry says S2 approved, under a statement S2 never saw; REQ-GOD-04 (spec.md:755) says S approves "through the standing statement of REQ-GOD-03", which S1 approved.
- Tracked: no.
- Decision: a revision chooses between naming the grant's granter as approver of record (the entry already carries granter_id) and requiring the new S to approve each standing statement again at the handover. No code before that.
- Break-check: AC-GOD-04's case has no handover, so both choices keep its test; naming the granter changes only who approved_by records after a handover.

#### Low

- DB2-7. Machines M1, M23. set_module_state (0145:220-222; 0151:1233) and set_full_separation (snapshot 12013-12015) answer unchanged without writing request_log, so a retry of the same request id decides again and can answer set after another change; set_notice_setting (0137:88-89) and grant_god log their unchanged answers. Decision: log the unchanged answer through log_and_return. Break-check: an unchanged call then occupies its request id, as elsewhere. Not tracked.
- DB2-8. Machine M23. The current full-separation value is computed inline in team_case_of (snapshot 12663), set_full_separation and separation_view (snapshot 11853), clause 2. Decision: one `full_separation_required()` used by all three, as module_status is for modules. Not tracked.
- DB2-9. Machines M27, M28. The notice default "on" is restated in set_notice_setting, notice_setting_view and notice_people (0137:88, 99, 123); a verified mail setting is stored two ways, mail_state null after verification and 'verified' after the job's run, and mail_status reports null for the first (0137:100, 168-170). Decision: one function each for the person's setting and the mail state. Not tracked.
- DB2-10. Machine M14. No function lists the acts awaiting a person's approval; the approver reaches an act only by its id, and S, who may view, cannot cancel (cancel_god_act allows holder and directing person only, 0150:1011-1013), so a directed act whose director left stays proposed with only the agent able to cancel. Approved text silent on a list; decision: a revision if a My work item is wanted. Not tracked.
- DB2-11. Machine M19. Revoking or retiring an identity leaves its queued local jobs queued, shown as waiting for that identity, until they expire (retire_service_identity 0147:347-371 touches no job; connector_claim needs a holder), while end_admission refuses a person's queued jobs at once. Only fixtures make identity jobs until T-GOD02-05. Decision: in T-GOD02-05, end the identity's queued and held jobs refused requester_not_member in revoke_god and retire_service_identity, as end_admission does. Not tracked.
- DB2-12. Machine M2. end_admission sets cyberos.core_write before its authority check and never clears it (0150:1320; 0151:909), so the mark lasts the whole transaction. Today each route runs one function per transaction and god_operations' end_admission entry is stopped at proposal by the interim god_owner_record_kinds block; if that block is lifted, later writes in the act's transaction pass the module guard under the end_admission name. Decision: clear the mark before each return (as god_act_fn_done does for the act flag). Not tracked.
- DB2-13. Machine M3. While sdd is off, resume_view and org_admin_view return an empty project list (0144 resume_view part, org_admin_view 0144:242-243), the same answer as "no projects"; the screens rely on reading module state separately (AC-85). Decision: add the module state to each view's answer. Not tracked.
- DB2-14. Machine M4. publish_event takes the stream's lock exclusively and holds it to commit (0145:127), so every transaction that writes an event kind (every gate, membership, review, finding) runs one at a time from its first publish to its commit. Documented as the cost of gap-free commit order; worth a measurement before the stream gets readers. Not tracked.

#### Nothing found

- No high-severity defect in area B.
- Lock order: grant_god, revoke_god, rotate and retire, end_admission, hand_over_org_admin, move_org_admin, approve and propose take god:record before row locks and before module:switch and module:events; pair_device and use_god_act take it shared first. No cycle found among these and 0135's lock order.
- Module switch races: the shared module:switch lock in module_record_guard and set_profile_enabled against the exclusive one in set_module_state; no write found that can land after a switch to off.
- God act transitions: god_acts_guard's transitions match god.ts GOD_ACT_TRANSITIONS; applying never survives a commit.

## Appendix C. Finder report, area C (domain and API)

Kept whole as the finder wrote it (sm2-C.md), headings two levels lower.

### Second state-machine audit, area C: app/src/domain and app/src/app/api (since 70968eca6)

Read-only. Code read at origin/impl/first-wave 54f5448e7 (the main checkout's branch impl/sdd-god-02 contains it). Schema facts come from that commit's app/supabase/schema.snapshot.sql. No test was run, no database touched. Records searched: standing.md, progress.md (pending: items and REC-AUDIT-005 references), REC-AUDIT-005 sections 2, 5, 6 and 8.

#### Numbers

35 machines: 18 explicit, 14 partly explicit, 3 implicit. Defects: no high, 3 medium, 9 low.

#### Catalogue

Each line: machine; states; where declared; writers; guard; read back; DEC-248 clauses that fail (none means all five hold or do not apply).

1. GOD act. proposed, applying, applied, cancelled, stale, plus the used sub-state of applied (used_at). Declared god.ts:62-71 (GOD_ACT_STATES, GOD_ACT_TRANSITIONS), tested against god_acts_state_check and the act functions (tests/god_declaration.test.ts:210, tests/god_acts.test.ts:81). Writers: propose_god_act, approve_god_act, cancel_god_act, use_god_act (via godActs.ts and _jobGate.ts takeJobAct). Read back: GET /api/v1/god/acts/:id (god_act_view). Explicit. Clause 4 partly fails: approving or cancelling an act no longer proposed answers 409 with the state in prose ("this GOD act is %"), see C-4. See also C-2 and C-9.
2. GOD holding. granted, revoked. Declared god.ts:58 but no code reads GOD_HOLDING_STATES; the database encodes it as god_holders.effective_to null or not; the test compares it with a literal only (god_declaration.test.ts:216-218). Partly explicit; clause 1 fails (C-6).
3. GOD record entry kinds and holder kinds. Declared god.ts:54, 76; tested against god_record_entry_kind_check and god_record_holder_kind_check. Explicit.
4. Override of a process rule, now a GOD act on record_override (godActs.ts:91-97; revisions/[revisionId]/overrides and submissions/[submissionId]/overrides routes). States: the act's states; the override itself is recorded only on approval. Partly explicit. Clause 3 fails: record_override's subject checks run only at approval (C-2).
5. Direction token. valid until expires_at, bound to one session. Implicit (god_direction_tokens.expires_at). Writer create_direction_token (godActs.ts:76). Guard at proposal only (C-12).
6. Service identity and credential. registered, credential current, expired or ended, identity retired; read as one derived `usable` (resolve_service_credential). Declared partly: identities.ts gives the shape and the refusal code `[god:credential_expired]`; the states themselves are implicit columns. Writers: register, rotate, retire routes. Guard: _lib.ts serviceActor on every route (every route file wraps handle(req, ...), checked by grep). Partly explicit; no failing clause found.
7. Module state. on, off, and unread on screens (shownState). Declared modules.ts:20-21, tested against migration 0143. Read by moduleStates from module_state, the one state function. Explicit.
8. Module guard answer. run, refused module_off with module and state, job skipped. Declared modules.ts and _lib.ts moduleGuard. Explicit.
9. Job gate caller. scheduler, service identity naming an act, refused 401 or 403 `[job:scheduler_only]`. _jobGate.ts. All seven job routes call jobGate then takeJobAct (grep). Partly explicit (the caller kind is not a declared list); no failing clause found.
10. Notice job mail state. not_configured, changed_since_verification, verified. Declared only as an inline union in notices.ts:127; installation_settings_mail_state_check holds two of them; notices.test.ts:285 compares the check with a literal, not with the type. Partly explicit; clause 1 fails (C-6).
11. Notice outcome. sent, smtp_refused, smtp_unreachable, smtp_timeout, address_invalid. notices.ts OUTCOMES, tested against sent_notices_outcome_check (notices.test.ts:284). Explicit.
12. Notice decision and kept count. send, suppressed, no_growth, off; advances(). Pure functions in notices.ts, the only place. Explicit.
13. Person notice setting. on, off. set_notice_setting via PUT /api/v1/me/notices. Explicit.
14. Provider key slot. none, saved, invalid, removed. keys.ts:15-17; STORED_STATES pinned in tests/value_sets.test.ts; SLOT_STATES not pinned (C-6). Writers save_provider_key, remove_provider_key, mark_provider_key_invalid, set_member_keys, end_admission. Re-checked at use: cloud_claim rechecks requester and slot, decryptForSend rechecks invalid. Explicit.
15. Key refusal codes. member_keys_not_allowed, key_unavailable, key_invalid, not_owner, plus core codes. keys.ts:33; not tested against what the functions return (C-6, C-7, C-8). Partly explicit.
16. Member-key permission per cloud profile. allowed, withdrawn; installation_decisions methods, pinned (INSTALLATION_DECISION_METHODS). Explicit.
17. Cloud send of a queued job. none, stored, refused, failed with CLOUD_FAILURE_REASONS, lease_lost. providers/index.ts; the reasons pinned (provider_adapter.test.ts); SendOutcome is a TS-only report. Partly explicit; no failing clause found (cloud_claim is the single claim point for the request route's after() send and the sweep).
18. Inference job status and claimant. JOB_STATUSES and REFUSAL_REASONS pinned; JOB_CLAIMANTS (inference.ts:53) and IN_FLIGHT_STATUSES (inference.ts:31) are not tested against inference_job_view's held_by and waiting_for or the inference_jobs_one_in_flight trigger. Partly explicit (C-6).
19. Owner recovery. pending, lapsed, replaced, cancelled, used. membership.ts OWNER_RECOVERY_CANCEL_REFUSALS (tested in one file); pending derived in the database. Partly explicit; no failing clause found.
20. Owner handover. moved or refused with HANDOVER_REFUSALS, pinned. Explicit.
21. Admission end. ended or refused with ADMISSION_END_REFUSALS (tested); the SDD-act refusals read module_state for their remedy. Explicit.
22. Team case and reviewer need. TEAM_CASES and TEAM_CODES tested (team_declaration.test.ts); reviewerNeed is the one function views call. Explicit.
23. Full separation setting. on, off with history. Explicit.
24. Independent review. recorded; reviewer kind agent or person. REVIEWER_KINDS (independentReviews.ts:10) is not tested against independent_reviews_reviewer_kind_check (C-6). Partly explicit.
25. Proposal status. proposed, applied, conflicted, discarded; PROPOSAL_STATUSES pinned; discard added (discovery.ts, POST /api/v1/proposals/:id/discard). OPEN_PROPOSAL_STATUSES equals the database's literal lists but is not tested against them. Explicit. Clause 4 note: "proposal already %" is prose (C-4).
26. Draft save conflict to reconcile. open, reconciled. Derived twice: resume_view in SQL and drafts.ts:45 openConflict in TS. Partly explicit; clause 2 fails (C-5).
27. Shell sign-in hand-over. open, used, lapsed and the refusal codes; shellHandover.ts, tested (shell_handover.test.ts). Explicit.
28. Attestation listing state. current, superseded, expired, revoked; connector.ts ATTESTATION_STATES, tested. Explicit.
29. Export run's GOD record verdict. A set of optional report fields (god_record_not_held, _not_chain, _unverified, _missing, _regressed with or without restore) read by a precedence chain in export.ts exportReportAlert. Implicit (flag set). C-11.
30. Mirror parity object finding. ok, missing, size, hash, unreadable (new). TS union in mirror.ts, stored in a jsonb report. Partly explicit; no failing clause found (unreadable findings count as unresolved and make parity false).
31. Request replay before TS-side checks. done or not done; projections.ts replayed() (maintenance_guard then replay), used by adapterMigration.ts and projections.ts. Partly explicit; no failing clause found.
32. API refusal taxonomy and the `reason` field. errors.ts and _lib.ts handle(). Partly explicit; clauses 1 and 4 fail (C-1, C-3).
33. Progress status. PROGRESS_STATUSES pinned and now imported by the progress route. Explicit.
34. Source coverage classes, eligibility, run kinds. source.ts lists now exported and pinned. Explicit.
35. Request sign-in kind. session, service credential, both (refused 401), pairing with no bearer. _lib.ts serviceActor. Implicit; no failing clause found.

REC-AUDIT-005 machines in this area touched by this code: the API error taxonomy (domain-1#0 is fixed, errors.ts keeps the FORBIDDEN reason; domain-1#2 class-22 mapping is still absent from errors.ts, tracked as REC-AUDIT-004 F-038; domain-1#4 prose state was decided "leave"); caller authority (api-routes-1#0 is fixed, app/src/app/api/v1/allowance/route.ts is deleted); enumerations re-declared (value_sets.test.ts now pins progress, source, override rules, connector failures, job statuses, refusal reasons, proposal statuses, decision methods, key events and causes).

#### Defects

##### C-1 (medium) The refusal `reason` is unqualified for GOD, team and module codes, qualified for core and route codes

Place: app/src/domain/errors.ts:19, 24, 27; answered by app/src/app/api/_lib.ts handle(). Clauses 1 and 4.

Scenario: anyone but S calls PUT /api/v1/admin/separation (team), PUT /api/v1/admin/modules/sdd (module) or POST /api/v1/admin/god/grants (GOD). All three answer 403 with `reason: "not_owner"`; the three route headers say so (admin/separation/route.ts:3, admin/modules/[module]/route.ts:3). Each has a different declared sentence and remedy (team.ts TEAM_CODES.not_owner, modules.ts MODULE_CODE_TEXT.not_owner, god.ts GOD_CODES.not_owner). A core refusal answers `reason: "core:not_owner"` and a route refusal `reason: "job:scheduler_only"`, which equal the rule codes a GOD act names (god.ts godRuleCodes). A team or module refusal's reason does not equal its rule code (`team:not_owner`, `module:module_off`). So an agent client that wants the remedy, or wants to propose a GOD act that sets the refusal aside, has to parse the message prefix. The GUI does that too: refusal.tsx:47 checks that the message starts with `[team:<reason>]` before it trusts the reason, and refusal.tsx:42 reads the module code from the message. god.ts:139-142 states the purpose of qualification ("codes that share a name in two declarations stay apart"), but the API answer does not apply it.

Tracked: no (no pending item, sm-audit item or REC-AUDIT-005 row names it).

Decision: give one form to every `reason`: the qualified rule code (`team:<code>`, `module:<code>`, `god:<code>`), as core and route codes already have. In errors.ts, set `this.reason` to the qualified form for the god and tagged branches. In refusal.tsx:47, strip the `team:` prefix before isTeamCode (or test the qualified form). Break-check: every test that asserts `reason: "not_owner"` or another bare team, module or GOD code (grep app/tests for `reason:`) changes; the GUI refusal sentence must keep working (tests/ui). The approved text is silent on the form of `reason`: AC-80 and AC-89 say a refusal returns "its code" but do not say qualified or bare. That needs a decision row (or a line in the next revision) before code. Until then, record the inconsistency in architecture section 3's error envelope.

##### C-2 (medium) An override proposal skips record_override's subject checks, so a proposal that can never apply stays proposed

Place: app/src/domain/godActs.ts:91-97 (proposeOverride); app/src/app/api/v1/revisions/[revisionId]/overrides/route.ts:20-23 and app/src/app/api/v1/submissions/[submissionId]/overrides/route.ts:20. Database side: propose_god_act (schema snapshot lines 9405-9566) checks the project digest and the argument names, and nothing of p_subject_id, p_subject_kind or p_subject_sha256. record_override (snapshot, its lines 26-34) checks them only when the act is applied. Clause 3.

Scenario: a GOD holder posts an override on revision R with a subjectSha256 that is not R's content_sha256 (a stale screen, a typo), or names a revision of another project. Before T-GOD02-04a, record_override refused at once (412 or 404). Now the route answers 201 proposed, with a statement that names the subject. The approver opens the act: god_act_view answers state "proposed" with can_approve true. Every approval runs record_override, which raises ERR_STALE "subject digest does not match" (412) or ERR_NOT_FOUND. The act stays proposed, because "a refusal the operation raises changes nothing" (approval route header). package_revisions content and submissions are immutable (submissions_immutable; the revision updates touch only status), so the digest can never match later. The act is never marked stale, because record_override declares no `reads` (god.ts GOD_OPERATIONS.record_override). Only the holder's cancel ends it. The 412 text says the subject changed, though it never could.

Tracked: no. The route comment (revisions overrides route.ts:3-9) describes the approval-time 404 and 412 but not the dead proposal.

Decision: before proposing, make the subject checks the direct path used to make. In proposeOverride, read the subject's project and content digest with the caller as actor through an existing member-scoped read (revision_view or delivery_view, which the gate screens already call). Refuse 404 if it is not in the project and 412 if the digest differs, and only then call proposeGodAct. This improves UX (the error appears at the screen that caused it) and AX (no dead act to clean up), and DX is unchanged. Break-check: an identity holds no membership, so its proposal already ends 404 (route comment, tests/api/gate2_overrides). The pre-read keeps that answer, as long as it runs as the holder and answers 404 to a non-member (DEC-160). The unattended path (applied at proposal) is unchanged. Tests that post a wrong digest and expect 201 would change; none was found by name, so check tests/api/gate2_overrides and god_acts. A database-side alternative (propose_god_act dry-running record_override's checks) needs a migration. ADR-016 point 3 ("the act stays proposed") is not contradicted: that rule covers refusals at approval, and this check moves earlier.

##### C-3 (medium) A declared not-a-rule code reaches the API with no `reason`

Place: app/src/domain/errors.ts:25 reads `[core:<code>]` only against GOD_CORE_CODES (god.ts:197-203). god.ts:156-165 declares GOD_NOT_A_RULE_CODES (`core:record_missing`, `core:input_shape`, `core:invariant`, and the `sdd:` three) as REQ-GOD-11's "one code per kind". The `sdd:` prefix has no branch in DomainError at all. Clause 4.

Scenario: S creates a project naming an approver id that is no user. create_project raises `ERR_UNPROCESSABLE: [core:record_missing] The record named does not exist.` (snapshot line 4431). The API answers 422 `{error: "UNPROCESSABLE", message: "[core:record_missing] ..."}` with no `reason`. The same function's next refusal, `[core:not_admitted]`, carries `reason: "core:not_admitted"`. A client tells "no such person" from "person not admitted" only by parsing prose. T-GOD02-04b and -04c will add more of these raises (god.ts:152-158), and each will hit the same gap.

Tracked: no.

Decision: in DomainError, set `reason` to the qualified code when the bracketed `core:` or `sdd:` code is a key of GOD_NOT_A_RULE_CODES, as for GOD_CORE_CODES. Add a test that every bracketed code raised in the schema snapshot is either a declared code that produces a reason or is listed as deliberately reasonless. Break-check: ERR_NOT_FOUND still drops its reason (DEC-160), so a not-a-rule code raised under ERR_NOT_FOUND stays reasonless, which the test must allow. coreReasonCode (god.ts:206) and coreRefusalAnswer must not start treating not-a-rule codes as status-form refusals, so keep them on GOD_CORE_CODES. No GUI change: refusal.tsx shows the message.

##### C-4 (low) A conflict on a GOD act or a proposal names the state in prose

approve_god_act and cancel_god_act raise `ERR_CONFLICT: this GOD act is %; ...` (snapshot approve_god_act line 19), so POST /api/v1/god/acts/:id/approval answers 409 with the state only in the message. apply_proposal and discard_proposal raise `ERR_UNPROCESSABLE: proposal already %`. Clause 4. Tracked as a class: REC-AUDIT-005 domain-1#4, decided "leave" (the envelope is fixed by architecture section 3). If C-1's decision row opens the envelope, add a code here too (for example `[god:act_not_proposed]`).

##### C-5 (low) The open save conflict is derived twice

app/src/domain/drafts.ts:45-56 (openConflict) restates resume_view's "Save conflict to reconcile" rule (snapshot near line 11116: a conflict version by the actor with no later accepted version by the actor). The two agree today. No test holds them equal, so a change to one leaves the draft screen and My work disagreeing. Clause 2. Tracked: no (drafts.ts cites REC-AUDIT-005 db-discovery-ai-1#0 as the reason for the read, not for the duplication). Decision: add a test that seeds conflict and accepted versions in the four orders and compares readDraft's conflict with resume_view's items for that draft. A SQL function both call would be better, but needs a migration.

##### C-6 (low) Declared lists not tested against the database

Each is declared in TS but not compared with the database's set: JOB_CLAIMANTS (inference.ts:53) against inference_job_view's held_by and waiting_for; IN_FLIGHT_STATUSES (inference.ts:31) against the inference_jobs_one_in_flight trigger; REVIEWER_KINDS (independentReviews.ts:10) against independent_reviews_reviewer_kind_check; SLOT_STATES and KEY_REFUSALS (keys.ts:15, 33), although keys.ts:5 says the codes are pinned; GOD_HOLDING_STATES (god.ts:58), compared with a literal only, with no reader; NoticeRun.state (notices.ts:127), an inline union, while the test compares installation_settings_mail_state_check with a literal. Clause 1. Tracked as a class: REC-AUDIT-005 section 5, first class, and state-rule-checks. Decision: add each to tests/value_sets.test.ts, or to the file that already reads that function. Declare NoticeRun's states as a const list.

##### C-7 (low) keyAnswer answers an undeclared refusal reason with no message

app/src/domain/keys.ts:141-145: a `refused` answer whose reason is neither a core code nor a KEY_REFUSALS member gets status 403 (the `?? 403`) and `message: undefined`. Clause 4. Decision: answer 500 and log an undeclared reason, or add it to KEY_REFUSALS. With C-6's pin, it cannot drift silently.

##### C-8 (low) A key action answers key_unavailable before the authority check

app/src/domain/keys.ts:100, 110: with no key-encryption key configured, saveKey and removeKey answer 503 key_unavailable before calling the database. So a signed-in person who is not admitted gets 503 instead of 403 `core:not_admitted`, which tells them about the installation's configuration. Decision: when keks is null, call the function's authority check first (or let the database answer and map), or accept and record the order. Break-check: tests/api for key_unavailable with an admitted member keep 503.

##### C-9 (low) A GOD act that approval would mark stale reads as proposed and approvable

god_act_view returns the stored state and `can_approve: state = 'proposed' and ...`. Staleness (holding changed, subject or input changed) is computed only inside approve_god_act. After a revocation, the approver sees an approvable act, and approving it answers 412 and records stale. This is designed in ADR-016 point 3 (stale is recorded at approval). Clause 2 only in a weak sense. Decision: leave, or have the view compute the same staleness predicate read-only and answer `would_be_stale`. That would be a revision-level change to the view's shape.

##### C-10 (low) While SDD is off a member cannot remove their own provider key or turn off notices

/api/v1/keys and /api/v1/me/* are SDD operations (modules.ts SDD.operations), but provider_keys is a core record kind (modules.ts CORE.recordKinds). While SDD is off, DELETE /api/v1/keys answers 422 module_off, so a member cannot withdraw their own key. S can remove it (core admin route). The approved declaration (REQ-MOD-02, /keys is SDD's screen) decides this. Text-decided: a revision, not code, if Stephen wants a member's own key removal to stay available.

##### C-11 (low) A record or retention failure hides a restore-explained GOD record regression in the export alert

app/src/domain/export.ts:414-421: when a run is both not recorded (or its retention failed) and below the previous backup through a confirmed restore, the critical alert carries `error` and `warnings` but not `god_record_regressed`. The warning that asks the operator to check that the restore was made by an operator is never sent. Every earlier branch spreads `godDetails`. Decision: spread `godDetails` into the two critical branches at lines 414 and 417. Break-check: tests asserting the exact details of those alerts (tests/api/god_check, export tests) gain the field.

##### C-12 (low) The direction token is checked at proposal, not again at approval

propose_god_act checks the token's validity and session. approve_god_act checks that the approver is the directing person and admitted, but not that the token is still within expires_at (snapshot approve_god_act lines 14-21). Clause 3. The approved text (REQ-GOD-09) is silent on whether a token must still be valid when its act is approved. Decision: a revision states it. If it must be, the approval adds `expires_at > now()` and answers `[god:direction_missing]`.

#### Nothing found

No high defect in this area. No route reaches a database function without the shared wrapper and its module guard (every route file contains `handle(req`). Every job route calls jobGate and then takeJobAct.

## Appendix D. Finder report, area D (screens and clients)

Kept whole as the finder wrote it (sm2-D.md), headings two levels lower.

### SM2 area D: screens and clients (UI-n)

Scope: changes since 70968eca6 under app/src/app (pages and layouts, not api/), app/src/components, app/src/ui, app/connector, app/installer and app/apple. Read from a snapshot of the branch impl/sdd-god-02 at ecadedc44. Read-only; no tests were run and no database was opened. Paths below are relative to app/.

DEC-248 clauses as used here: C1 states declared once and imported or tested; C2 one function for a derived state, called by the guard and every view; C3 every writer passes the same guard, and a write-time rule is checked again at use; C4 every state can be read back from the server, and a refusal names the state in a code; C5 a client action uses the shared hook (busy until settled, one request id per intent, failure announced).

Shared pieces referred to below: useAction and useActionStatus (src/ui/announce.tsx), intentIds (src/ui/outcomes.ts), api() which never rejects and answers status 0 on no answer (src/ui/api.ts), refusal() (src/ui/refusal.tsx), loadView and Gate (src/ui/load.ts, src/ui/Shell.tsx), stageOf and deliveryFacts (src/ui/steps.ts, src/ui/stage.ts).

#### Counts

30 machines: 6 implicit, 14 partly explicit, 10 explicit. Defects: 0 high, 6 medium, 12 low.

#### Machine catalogue

##### Implicit

M1. Discovery forms in flight (src/app/projects/[projectId]/discovery/[conversationId]/Discovery.tsx). States: idle, sending, answered, refused, per form (record answer, queue question, add assumption, set assumption status). Declared: implicit; there is no sending state at all. Writers: submitAnswer l.78-82, queueQuestion l.84-87, addAssumption l.89-92, setAssumption l.94-97, each through useActionStatus.call with requestId rid() per click. Guards: the buttons at l.176, l.180, l.194 are disabled only by empty text. Read-back: the page reloads the conversation from the server after success. Transitions: idle to answered or refused; no busy state between. C1 n/a; C2 n/a; C3 the server guards each write, but nothing stops a second identical write; C4 passes (refusal() with code in detail); C5 fails (no busy, a new request id per click). See UI-1.

M2. Context selection list and AI request (ContextAndRequest.tsx). States: selection list (client copy), request idle, sending, queued, not sent. Declared: implicit. Writers: add l.142-147, remove l.149-152, request l.154-161, cancel l.62; each rid() per call. Guards: buttons at l.174 and l.177 disabled only while the list is unread. Read-back: the list is loaded from the server and edited locally after each answer; the request result is shown from the answer. C3: inference_jobs has only UNIQUE (request_id) (supabase/schema.snapshot.sql:1055), so two clicks queue two jobs. C5 fails. See UI-1.

M3. Make package and Start discovery navigation window (src/app/projects/[projectId]/drafts/[draftId]/DraftActions.tsx l.34-35, l.48-50). States: idle, sending, created-and-navigating. Declared: implicit; the third state is not represented. Writer: useAction.run with refresh:false and onOk router.push. Guard: busy from the hook, which drops when run settles, before the navigation lands. C5 partly fails (busy does not cover the navigation). See UI-4.

M4. Pairing code display (src/app/devices/DeviceActions.tsx l.17-25; src/app/devices/page.tsx l.43-47). States: no code, code shown, code expired, code used. Declared: implicit; expired and used are never shown. Writers: PairingCode issue (own busy flag). Read-back: the page reads open codes once at render (openCode at l.45 compares expires_at with Date.now()); the issued code stays in client state after expiry; nothing polls after the CLI uses it. C4 fails for expired and used. See UI-6.

M5. Turn count read state (src/ui/TurnCount.tsx l.15-29). States: number, not known (null), module_off. Declared: TurnRead type, l.16; there is no signed-out state. Writer: the poller (60 s and on visibility change). Read-back: GET /api/v1/me/turn. C4 partly fails: a 401 with code UNAUTHENTICATED is folded into "not known". See UI-5.

M6. Apple shell sign-out flags (apple/Shell/ShellController.swift). States: signingOut, forgetAfterSignOut, handOver, authSession pending. Declared: implicit booleans. Writers: the sign-out and forget actions. Read-back: none from the server; cleared on the next finished load. Low defect L-7.

##### Partly explicit

M7. Shared action hook, intent form (src/ui/announce.tsx l.141-160). States: idle, pending, refreshing, answered ok, refused. Declared in the hook. One request id per intent through intentIds when run is given {url, body}. Passes C5 on that form.

M8. Shared action hook, promise form (announce.tsx l.145-151). The same hook, but when run is given a Promise, key is null (l.148) so the request id is whatever the caller built, usually rid() per click. About 25 call sites in src/app/admin/AdminActions.tsx (l.40, 73, 92, 94, 98, 101, 110, 324, 347, 349, 352, 354, 386, 414, 437, 457, 464, 475, 503, 514) and src/app/keys/KeyActions.tsx. C5 partly fails. See UI-2.

M9. Delivery submission form (src/app/projects/[projectId]/deliveries/new/SubmitForm.tsx). One request id per form mount, so a repeat after success replays. Own busy flag set false before router.push (the same window as M3, but the replay makes it harmless). Low: duplicates the hook.

M10. Attach flow, stage then upload then bind (SubmitForm.tsx and src/ui/IndependentReviewForm.tsx). States: none, uploading, bound. Declared as a local union. rid() per call; a retry after a lost answer stages a second upload. Low.

M11. Draft editor save and conflict (src/app/projects/[projectId]/drafts/[draftId]/DraftEditor.tsx). States: clean, dirty, saving, conflict (STALE). Own saving flag and intent; the unsaved copy is kept in sessionStorage. Read-back on conflict through reload. Passes C4 and C5 in substance; low for not using the hook.

M12. Discovery conversation view (Discovery.tsx). States: loading, failed, loaded. Fixed since REC-AUDIT-005 ui-client-1; page.tsx now uses Gate, checks the UUID and throws on a read error. Passes.

M13. Followed inference job polling (ContextAndRequest.tsx pollJob and nextJob, 3 s setTimeout). States: queued, leased, running, done, failed, cancelled from the server. Read-back each tick. Passes C4; cancel at l.62 uses rid() per click (covered by UI-1).

M14. Delivery stage derivation (src/ui/steps.ts stageOf; src/ui/stage.ts deliveryFacts). stageOf is the one function and every screen calls it (C2 passes). deliveryFacts classifies blockers by regex over database sentences (stage.ts l.17, l.21, l.34). C4 partly fails. See L-1.

M15. Delivery page derived states (src/app/projects/[projectId]/deliveries/[deliveryId]/page.tsx decidableOf, needsReviewOf, assessor). Derived on the client from rows; the server guards the actions again (C3 passes at use). C2 partly fails: these are not shared with the server rule. Predates the baseline; already covered by REC-AUDIT-005 class findings.

M16. Review acceptable flag (ReviewActions.tsx). Mirrors gate2_accept on the client; the server refuses with a code if they disagree. Predates the baseline; tracked under REC-AUDIT-005.

M17. Workstation steps (src/app/devices/steps.ts workstationSteps, nextStep). States: admitted, code open, paired, attested. Declared in steps.ts; inputs read at render. Fails open on a failed code read (codeError folded into openCode false, page.tsx l.43-45). See UI-6, L-10.

M18. Independent review report (src/ui/IndependentReviewForm.tsx). States: none, uploading, bound. After a reload a bound report cannot be reused because uploadId is required. See L-9.

M19. Connector job outcome (connector/worker.ts endsJob, resultRefusal). Kinds: done, failed, lease_lost, refused. DeviceRefused maps to lease_lost; 422s classified by message-prefix regex. See L-2, L-3.

M20. Apple shell screen (apple/Shell/ShellRules.swift, ShellController.swift). States: address, web, unreachable, each with an exit (retry, forget). Passes; no stuck state.

##### Explicit

M21. GOD act state (src/app/god/statement.ts; god/acts/[actId]/StatementActions.tsx and page.tsx). States: proposed, applying, applied, cancelled, stale. Declared once and imported. "applying" exists only inside one transaction and is never read back; no defect.

M22. Module switch (AdminActions.tsx l.206). Intent form of run; refusals coded.

M23. Key slot state (src/app/keys/page.tsx). Server-derived; the screen only renders.

M24. Owner recovery (installer/cli.mjs recover-owner with OWNER_RECOVERY_REFUSALS; AdminActions.tsx l.130, l.154 intent calls).

M25. Shell sign-in hand-over (src/app/auth/shell/start, finish, exchange route.ts; SHELL_EXCHANGE_REFUSALS, SHELL_FINISH_REFUSALS; SIGNIN_REASONS shell-* in src/ui/Shell.tsx). Coded refusals read back on the sign-in screen.

M26. Deploy production state (installer/cli.mjs deploy notServing states).

M27. Restore export pending receipt (installer/restore-export.mjs). Pending receipt written and printed, then confirm; --receipt and --carry-from. Explicit and heavily reviewed.

M28. Page access gate (src/ui/load.ts loadView; Gate in Shell.tsx). NOT_FOUND for a bad UUID; Gate throws on ERROR. Fail-open choices noted in L-11.

M29. Module-off gate (offScreen, moduleStatesNow, offeredIn; src/ui/ModuleOff.tsx). Fails closed.

M30. Notice setting (src/ui/NoticeSetting.tsx). Sends an absolute value; replay-safe.

#### Defects

##### High

None found.

##### Medium

UI-1 (medium). Discovery and context forms have no busy state and send a new request id per click. Scenario: on the discovery screen a member double-clicks "Queue the question" (Discovery.tsx l.180, writer l.84-87 with rid() at l.86) or "Add the assumption" (l.194, writer l.91) or "Add to the context" (ContextAndRequest.tsx l.174, writer l.144); the schema has no uniqueness on questions beyond (conversation_id, seq), on assumptions or on context selections, so two rows are stored. A double click on "Send AI request to your workstation" (l.177, writer l.157) queues two inference jobs, since inference_jobs is unique only on request_id (supabase/schema.snapshot.sql:1055); the workstation runs both and the screen follows only the second. "Record answer" (l.176), Remove (l.151) and Cancel (l.62) show a success followed by a contradicting refusal on the second request. Tracked: no. REC-AUDIT-005 db-delivery-2#5 covered ReviewActions and CapabilityActions only; the sm-audit-lows "loose useState" class names the pattern but not these sites. Decision: move both components to useAction with the {url, body} form (busy until settled, one intent id per identical body), and disable each button on busy. UX: no duplicates, no contradicting messages. DX: one less pattern. AX: the API sees one intent id per intent, so an agent replaying a click gets the first answer. Break-check: the {url, body} key includes the text, so two different questions in a row still get two ids; the DELETE in remove passes requestId as a query parameter, so it needs the intent id moved into the query (or the hook taught a query form); the AI request path must keep composeOutcome's classification of the answer.

UI-2 (medium). The promise form of useAction.run skips intent ids. Scenario: an owner clicks "Import" in RecoveryImportForm (AdminActions.tsx l.386); the import commits but the answer is lost (status 0), and the screen says the server could not be reached; the owner clicks again, the call carries a fresh rid(), and the database refuses 409 "already imported" (recovery_imports_once_by_manifest), so a succeeded import reads as a refusal. The same holds for about 25 sites (AdminActions.tsx l.40, 73, 92, 94, 98, 101, 110, 324, 347-354, 414, 437, 457, 464, 475, 503, 514 and src/app/keys/KeyActions.tsx): a retry after no answer cannot replay; for identity register (l.73) and rotate (l.92) the one-time credential is lost and a second rotation is the only recovery. Root: announce.tsx l.148 sets key null for a Promise, so intentIds is never consulted. Tracked: no. PRG-1920 records "twelve action components share one hook", which is true, but the hook has two forms with different guarantees. Decision: convert these sites to run({url, body, method}); then remove the Promise overload or limit it to non-network results (the local refusal at l.379). UX: a retry after a lost answer shows the first answer. AX: the server's replay of a request id is what an agent relies on. Break-check: KeyActions clears the typed key before sending (deliberate, so a key never lingers); with the intent form the key is part of the body and so of the intent key held in memory, which reintroduces the key into client state; keep KeyActions on a fresh id and document why, or hash the body for the key. Approved text: DEC-248 C5 says "one request id per intent"; it is silent on whether a promise escape hatch is allowed.

UI-3 (medium). Recovery import encodes the archive before the hook marks busy. Scenario: the owner picks a large archive and clicks Import; `await base64Of(file)` at AdminActions.tsx l.386 runs as an argument, before run() calls guard, so the button stays enabled for the whole encoding; a second click starts a second encoding and a second request (different rid), and the second is refused 409 "already imported" after the first succeeds, or both race. Tracked: no. Decision: encode inside the guarded call (pass a thunk to run, or set a local encoding flag that disables the button), together with UI-2's intent form. Break-check: the 422 path for a bad identity map line (l.379) must stay before the encoding.

UI-4 (medium). Busy ends before a success navigation lands. Scenario: a member clicks "Make a package from this draft" (DraftActions.tsx l.48-50); the package is created, run settles and pending drops (announce.tsx guard finally), router.push has not landed yet, and the button is enabled; a second click has the same body and the hook would replay the same intent id only if intents.answered kept it, but answered(key, true) retires the id on success, so the second click gets a new id and creates a second package. The same window exists for "Start a discovery" (l.34-35), creating a second conversation. Tracked: no. Decision: keep the action busy through the navigation (a navigating flag set in onOk and never cleared, since the component unmounts), or keep the id after a success whose onOk navigates. UX: no duplicate package. AX: unchanged. Break-check: if navigation fails the flag would stick; clear it on a route error or after a timeout.

UI-5 (medium). The turn count has no signed-out state. Scenario: a member's session ends while a page is open; the next 60 s tick of readTurn (TurnCount.tsx l.20-29) receives 401 UNAUTHENTICATED and returns null, so the frame shows "not known" indefinitely with no prompt to sign in; any action then fails with "Your session has ended". Tracked: no (REC-AUDIT-005 covered the count's source, not its failure states). Decision: add a signed-out value to TurnRead for status 401 and show "signed out, sign in again" with a link, or stop polling and reload to the sign-in screen. AX: the route already answers with a code; the frame should use it rather than fold it. Break-check: the shell (M20) must still reach its own sign-in screen; 401 from a module that is off is already distinguished by message.

UI-6 (medium). The devices screen shows pairing state from render time. Scenario: a member issues a pairing code (DeviceActions.tsx l.17-25) and leaves the page open; after expiry the code is still shown as usable; or the member pairs on the CLI, and step 1 and step 2 (steps.ts via page.tsx l.43-47) stay "open code, not paired" until a manual reload. An agent following the screen's next step would be told to pair again. Tracked: no. Decision: show the code with its expiry time and hide it when the time passes (client clock, no new request), and refresh the page once on visibility change; a light poll of the steps is the larger option. Break-check: the code must never be re-fetched (it is shown once); hiding it on expiry is safe because the server refuses an expired code anyway.

##### Low

L-1. Blocker classification by sentence (src/ui/stage.ts l.17, l.21, l.34). deliveryFacts reads the sentences acceptance_blockers writes; a wording change in the database silently moves a blocker to the wrong party. Acknowledged in a ponytail comment (l.25). Tracked under the sm-audit-lows error-taxonomy class. The approved text is silent on blocker codes, so a code per blocker needs a revision.

L-2. connector/worker.ts endsJob maps DeviceRefused (membership ended) to kind "lease_lost", and `run --once` exits 1. The name misleads an operator; add a kind "device_refused" or reuse "refused".

L-3. connector/worker.ts resultRefusal classifies 422s by message-prefix regex (now with assurance_unmet). Prose classification, C4. Tracked under sm-audit-lows error taxonomy.

L-4. connector renewer uses withRetry, so a slow renewal and the next interval can overlap. It doubles calls; whether the server treats two overlapping renewals as one was not checked.

L-5. TurnCount ticks can overlap (interval and visibility change); an older answer can overwrite a newer one. Keep a sequence number and drop stale answers.

L-6. ProofActions.tsx, SubmitForm.tsx, DraftEditor.tsx and DeviceActions.tsx each keep their own busy flag and intent, equivalent to the hook. DX only.

L-7. Apple shell: if the sign-out POST fails as unreachable, signingOut stays set (ShellController.swift) and the next finished load (for example after Retry) clears all website data as if a sign-out had completed. Clear the flag on the unreachable branch.

L-8. Shell challenge cookie (src/app/auth/shell/start/route.ts): it lives 10 minutes in the system browser, so an abandoned shell sign-in followed by an ordinary browser sign-in lands on the "Open SDD on this device" page. Specified behaviour; noting it for the help text.

L-9. IndependentReviewForm: a report already bound cannot be reused after a reload because uploadId is required; the user must attach it as a new file.

L-10. devices/page.tsx l.43-45: codeError is folded into openCode false (fails open towards "issue a code"), while other reads on the page report an error.

L-11. src/ui/load.ts: workstationSelected and aiOn answer true on a failed read (fail open), while module state fails closed. Deliberate per comments; the asymmetry is undocumented in the approved text.

L-12. Dead `.catch(() => null)` calls after api(), which never rejects since the H12 fix (for example ContextAndRequest.tsx l.157). DX only. Also the home page (src/app/page.tsx) leaves the notices panel out silently when its read fails.

#### Agent experience (what a CLI or agent sees)

The API answers every refusal with a code in `error`, the status, and a message; refusal() keeps the code in the detail, so an agent reading the API sees the state by code. The exceptions are the connector's 422 classification (L-3) and blocker kinds (L-1), which are prose.

An agent that retries a call after no answer gets a replay only where the screen used the intent form; on the admin, keys and discovery sites (UI-1, UI-2) the same click sent twice is two intents, and the agent sees either a duplicate or a 409 that reads as a refusal of something that succeeded.

The connector's `run --once` exits 1 for a membership that ended (L-2), the same as a lost lease; a script cannot tell them apart without reading the log line.

The installer's recover-owner, deploy and restore-export flows print coded states and write receipts; they are the clearest machines in the area.

#### Where the approved text is silent

DEC-248 C5 does not say whether the shared hook may accept a request built by the caller (UI-2). Nothing approved defines codes for acceptance blockers (L-1). Nothing approved defines what the frame shows when the session ends while a page is open (UI-5). These need a revision before the smallest fix is binding.

## Appendix E. Finder report, area E (tools and workflows)

Kept whole as the finder wrote it (sm2-E.md), headings two levels lower.

### Area E: SDD tools and workflows (state-machine audit 2, finder E)

Scope: sdd/tools (status.py with its kit-off span, governed_paths.py, review_evidence.py, sdd_docs.py, records tools, kit install and release, release names, audit exception) and .github/workflows, as changed between 70968eca6 and origin/impl/first-wave 54f5448e7. Also origin/impl/sdd-god-02 (PR #650, not merged, T-GOD02-07): machines it changes are marked "PR #650". Line numbers are origin/impl/first-wave unless marked "PR #650" (then `git show origin/impl/sdd-god-02:<path>`). Read-only: nothing was run, no test executed.

#### Numbers

- 20 machines: 3 implicit, 12 partly explicit, 5 explicit.
- High and medium defects: 1 high (TOOL-1), 6 medium (TOOL-2 to TOOL-6, TOOL-14). Lows: TOOL-7 to TOOL-13.
- REC-AUDIT-005 items in this area still unfixed: tools-ci-2#0, and the section 5 "SDD process tooling parses state from free text" class decision (four places). Details in the last section.

#### Machines

##### M1. Kit off setting (kit state) - partly explicit (PR #650 adds a reader)

- States: on (no key), off since <commit> (key `off = true`, config clean, setting commit found on the ref's first-parent line), on by doubt with a note (config problem, ref unreadable, shallow clone, kit.py missing, readers disagree), refused form (quoted, dotted, inline, second line, non-true value: kit stays on and kit.py install fails).
- Declared: spec REQ-KITOFF-01 to -07 (sdd/specs/sdd-first-gui/spec.md:739-745); review_evidence.py:14-20 names kit_state() as "the one function".
- Deciders (six): review_evidence.kit_state :201-234 (strict, doubt = on); kit.state :1106 and kit.kit_off :251 (lenient: judges only [kit]); sdd_config.kit_off :481; CyberOS inline refusal step .github/workflows/sdd-gate.yml:323-345 (tomllib, any form, any value); PR #650 status.kit_off_blob / kit_off_text status.py:1215-1254 (lenient, doubt = off, for the replay walk).
- Writers: a person editing sdd/sdd.toml through a pull request; kit.update never writes it (kit.py:999-1003 writes nothing while off).
- Guards: review_evidence.judge :494-533 while off; pin_refusal :331, review_refusal :363, NotRegular :424.
- Read back: `kit off since <commit>` printed by status.py :205, review-evidence :528-530, gate template kit step, `kit.py state`.
- Transitions: on -> off by a PR judged with the kit on (REQ-KITOFF-05); off -> on by a PR that only removes the line, judged with the kit off (REQ-KITOFF-03); the first push after reads on.
- Clause 1 passes (spec declares it). Clause 2 fails by design: six derivations with opposite doubt directions, documented (kit.py:1106-1112 docstring; PR #650 status.py:1229-1233) and held in pairs by test_sdd_config.py (TOOL-8). Clause 3 partly fails: the local run reads a different ref than the gate (TOOL-2). Clause 4 passes. Clause 5 n/a.

##### M2. Review-evidence decision, with the kit-off branch - explicit

- States: exempt author passes; waiting (fail); approved on head (pass); approval not counted (stale commit, unlisted approver, placeholder, app review); changes requested or dismissed (latest per reviewer); base config unreadable (fail, :557-562); kit off and nothing guarded (pass, :527-530); kit off and guarded or untellable (rule applies, no author exempt, :531-533); refused whatever the approvals: ConfigRefused, ReviewRefused, NotRegular (:505-526); ConfigUnfetched (fail, re-run, :501-504).
- Declared: review_evidence.py:2-20; judge() :494.
- Writers: reviews on GitHub; the base branch's sdd/sdd.toml.
- Read back: job log lines; refusals are prose, not codes (TOOL-13).
- Clauses 1, 2, 3 pass. Clause 4: a run judged while off stays green after the kit is turned on (TOOL-3). Clause 5 n/a.

##### M3. CyberOS gate workflow jobs - explicit (PR #650 changes two timeouts)

- New since 70968eca6: the step "CyberOS refuses the kit's off setting (proposal 33)" sdd-gate.yml:323-345 (fails on any off key, any value, or an unparsable file); the dependency audit step now runs sdd/tools/audit_exception.py :262-263, with no `if:`, so it runs on every gate run (M9). PR #650: records job and py310 job timeout 20 -> 35 minutes (sdd-gate.yml:313, :386).
- The refusal step reads the checkout (the merge ref), status.py reads origin/<base> (status.py:201): consistent in CI. Locally nothing refuses the key (precheck.sh has no such step), so a local off setting reads off (TOOL-2).
- Clauses pass; no new defect beyond M9.

##### M4. Kit template gate under the kit state - explicit

- States: kit state on (full), off (records check exits 0, sdd_docs check skipped, tool tests skipped), state unreadable (`|| state=on`). sdd/tools/templates/sdd-gate.yml:27-55.
- Reads the base branch tip fetched by name on a pull request, the pushed commit on a push, and passes SDD_KIT_REF to status.py.
- Clauses pass. Job timeout 10 minutes (templates/sdd-gate.yml:20) matters for the PR #650 replay (TOOL-6).

##### M5. Kit update job under the kit state - explicit

- templates/kit-update.yml:45-57: kit.state (the lenient reader) -> off: no registry, no PR; error -> on. kit.update re-checks the working file (kit.py:1002). Documented divergence from kit_state. No defect.

##### M6. Kit release pipeline and publish - partly explicit

- States: tag form refused; not on impl/first-wave; not annotated or wrong target; name refused (release_names); tests or records check failed; built (artifact, 1-day retention, kit-release.yml:118); signed (:153); published (manifest PUT, kit.py:741-747); publish cut short before the PUT (no tag, rerun completes); published but run failed (read-back or later step); pending run cancelled by a third tag (concurrency, :28-30).
- "Published" for the BUILD counter = a successful run of this workflow (kit-release.yml:94-95, release_names.py:23-29); "published" for the registry = a manifest under the tag (kit.py:741).
- Clause 2 fails: two definitions of published disagree after a failed read-back (TOOL-1). Clause 4 fails for that state: nothing reads the registry back into the counter.

##### M7. SDD release pipeline (sdd-release.yml, new, sm-audit-gaps) - partly explicit

- States: tag form refused (:58-60); not on impl/first-wave (:63-69); not annotated or wrong target (:86-92); name refused (:101); built (:121-136, artifact 1 day); signed (:149-171); verified and stored as the run's artifact for 90 days (:193-217) = "published" for the counter; artifact expired; run deleted (drops out of the published list, release_names.py:26-27); pending run cancelled by a third tag (:25-27, documented "re-run it").
- Clause 2 fails: a release stays "published" for BUILD after its only signed copy expires (TOOL-4). Notes start from any sdd-vX.Y.Z git tag, refused ones included (TOOL-9).

##### M8. Release name counter (release_names.py) - partly explicit

- States per name: well formed or not; BUILD = newest published release + 1; month = build month in UTC, or the first published candidate's month; candidate allowed (sdd, apps) or not (kit). Declared in the docstring :23-38 ("the one definition").
- Inputs: the published list from successful runs (kit, sdd) or all apps-v* tags.
- Defects: TOOL-1 (kit), TOOL-10 (candidate number never checked as the next one, :58-91).

##### M9. Dependency audit exception (audit_exception.py) - explicit, time-driven

- States: excepted (dev-only, range unchanged, no fix, latest inside range, on or before EXPIRES); void by range change, offered fix, newer upstream, production hit; expired (today > 2026-12-18, :22, :58); report unreadable (:33-35).
- Expiry fails the run even when picomatch is no longer flagged at all (:58 is unconditional), and the step has no `if:` (sdd-gate.yml:262-263), so from 2026-12-19 every gate run fails (TOOL-5). Offline `npm view` failing is tracked (audit-picomatch-exception-lows, PRG-2097).

##### M10. Task status board - partly explicit (was implicit)

- H7 fixed: status.py:944-954 fails a task row from ENFORCE_PRG whose status is not one of the four words. CyberOS AGENTS.md declares them and test_status.py:181-186 pins the list. In a kit project the fail message points to AGENTS.md, which the kit's template does not list them in; they live in templates/tasks.md:15 and templates/progress.md:12 (TOOL-11).

##### M11. Open item lifecycle - partly explicit (was implicit)

- tools-ci-1#3 and #4 fixed: IN_TIME replay order status.py:441-454, the lookbehind TOKEN :442, records_archive.py:34, :73-82 use the same grammar. Still different: release_notes.py:175, :177 `resolves:([A-Za-z0-9_.-]+[A-Za-z0-9])`, no lookbehind (section 5 decision, open under sm-audit-lows).

##### M12. Session lifecycle - implicit

- tools-ci-1#7 fixed (status.py:872-875: a stale analyst lock covers no decision row); #8 fixed (:604-611: merged-branch hint or likely closer). States are still declared only in comments and AGENTS.md prose. No new defect.

##### M13. Gate verdict rows - partly explicit

- tools-ci-1#9 fixed (sdd_docs.py:66, :71). Still open (section 5, sm-audit-lows): `v.startswith("appr")` at status.py:347 and :351, mirrored by sdd_docs.py:66, so "approval-pending" would count as a Gate 1 approval in all three.

##### M14. Stored test report custody - partly explicit

- tools-ci-2#2 fixed (archive_evidence.py:152 onward). Still open (section 5, sm-audit-lows): status.py:1097 counts a staging row usable when Failed is "0", with no check that Tests > 0.

##### M15. Records archive move - partly explicit

- tools-ci-2#1 fixed (records_archive.py:220 onward: original bytes restored). No new defect.

##### M16. Project scaffold - implicit

- tools-ci-2#4 fixed per the break-check's revised change (sdd_init.py:379-425: sdd/sdd.toml written last, every path listed before its write, a recovery line per mode, the sdd_docs command printed). No new defect.

##### M17. Local precheck run - partly explicit

- tools-ci-2#0 not fixed: precheck.sh:135-138 has no else that adds a skipped entry, so `--skip-app` still ends with :142 "precheck passed - the sdd gate should pass on GitHub too". precheck.sh:69-70 still gives no notice when origin/<branch> is missing (the revised decision allowed "leave as is, or at most a notice").

##### M18. Kit-off replay (PR #650) - partly explicit

- States per first-parent commit: off, on, no sdd.toml (inherits the nearest older state; on only at the real root), unknown (fails the check and counts as off), shallow boundary (fails). PR #650 status.py:1255-1313.
- Units: each off commit its own push; each run of on commits one push (status.py:1738-1743). Per unit: passed, failed (failures read whole from JSON, :1789-1793), did not complete (:1794-1796), not checked out (:1772-1773).
- Replay identity: SDD_REPLAY_UNIT equal to the nonce in the event file (status.py:206-216), else the run fails. SDD_CHECK_NOW: a whole time cell or the run fails (:222-228).
- Trigger: only a run whose base has the kit off (god_base :1456; the push run of the turn-on merge, since the PR run exits at :241 while the base is off) and only when god_risks_from_dec was set (:1712).
- Clause 3 fails: the off span's line rules are judged once, in one push run; nothing re-judges them if that run fails, times out or is skipped (TOOL-6). Clause 4 fails for that outcome: the failure is visible only in that run's log. Documented in PR #650's guide text (docs/guide/kit.md:146, "must run its push run and pass it").

##### M19. GOD-row enforcement key and base (PR #650) - partly explicit

- States: key 0 (off), set (floor: never lowered or switched off, status.py:1465-1471), adopting change (base without the key), branch-creation push (warn when never set, else fail, :1367-1385), no base (whole log from the cut-over judged, :1438-1445), retargeted PR (fail, :1430-1437). Reviewed in 28 rounds on the PR; read here only for the states. No defect found at medium or higher in what I read.

##### M20. Review-evidence re-run companion (unchanged; sm-audit-gaps item review-evidence-rerun) - implicit

- .github/workflows/review-evidence-rerun.yml:26-39: no run (exit 0), run completed (re-run), still running after 20 x 6 s (warn), re-run refused (fail). The kit template now fetches the base's whole history (review-evidence-installed.yml timeout 3 -> 10 minutes), so the "still running" branch is taken more often in kit projects; it is safe only because review_evidence.main fetches the reviews last (:563). TOOL-12.

#### Defects

##### TOOL-1 (high) - a kit release published but whose run failed blocks its BUILD number

- Place: sdd/tools/kit.py:741-747 (publish refuses a version the registry holds; read-back after the PUT can raise), .github/workflows/kit-release.yml:94-95 (published = runs with status=success), sdd/tools/release_names.py:77-80 (BUILD = newest published + 1).
- Scenario: Stephen tags kit-v2026.12.5; publish PUTs the manifest, then reg.get_manifest fails transiently (or the job times out) and the run ends failed. The registry holds 2026.12.5, the success list does not. Re-running the failed job hits "2026.12.5 is already published; a release is never replaced", so the run never turns green. The next name must be BUILD 5 in the build month, which is the existing tag, and DEC-325 forbids deleting a tag under which a release was published. Kit releases are stuck until the month changes; then kit-v2027.1.5 passes the name check and the registry holds two releases with BUILD 5.
- Tried to refute: concurrency group sdd-kit-release (:28-30) serializes runs but does not change the success list; no step reads the registry into the published list. Refutation failed.
- Tracked: partly. The red run was tools-ci-2#3, left as pr308-lows low 1 / PRG-715 before BUILD numbers existed; the counter effect is new with T-VER01-02 and not tracked. DEC-325 covers refused tags with nothing published, not this case.
- Decision (fix, DX and AX, UX unchanged): in kit.publish_release, when the version is already in the registry, fetch its manifest; if its archive and signature descriptors equal the digests of the archive and signature being published, return the existing manifest digest as success instead of refusing; any other content stays refused. A re-run of the failed job then turns the run green and the success list catches up.
- Break-check: "a release is never replaced" still holds, since nothing is pushed. It relies on reproducible bytes: the archive is (kit_release.py fixed members and times) and Ed25519 SSHSIG signatures are deterministic, so a whole-workflow re-run gives the same digests; if a re-run produced a different signature it would still be refused, as today. test_kit_release.py's "already published" test needs a case for identical content. The fix lands with the next kit release, since publish runs the archive's own kit.py.

##### TOOL-2 (medium) - a local status.py --check reads the kit state at HEAD, not at the base

- Place: sdd/tools/status.py:201 (`SDD_KIT_REF` else `origin/$GITHUB_BASE_REF` else `HEAD`), :204-206; PR #650 status.py:236, :241.
- Scenario: in a kit project, a branch commits `off = true`. Locally `status.py --check` reads HEAD, kit.off_since finds the branch's own unmerged commit, prints "kit off since <unmerged sha>: the check passes without checking" and exits 0. The gate reads the base (still on) and runs every check, which may fail. The same happens in CyberOS itself: precheck.sh's records step passes on a local off line that the gate's refusal step (sdd-gate.yml:323-345) fails. Same class as tools-ci-1#7 (local passes, CI fails). REQ-KITOFF-04 says the setting is read from the base branch.
- Tracked: no (not in standing.md, progress.md pending items or the kitoff01 review records).
- Decision (fix, DX and AX): when neither SDD_KIT_REF nor GITHUB_BASE_REF is set and the run is not in CI, read the kit state at refs/remotes/origin/<implementation.branch> when it resolves, else HEAD, and print which ref was read. Break-check: CI paths are unchanged (the gate template sets SDD_KIT_REF; CyberOS PR runs set GITHUB_BASE_REF; push runs and the release workflows run with GITHUB_ACTIONS set, so they keep HEAD). A clone without the remote ref keeps today's HEAD reading. Locally, a branch that turns the kit on again is then checked as off until merged, which matches CI.

##### TOOL-3 (medium) - a check judged while the kit was off stays green after it is turned on

- Place: sdd/tools/templates/review-evidence-installed.yml:31-33; docs/guide/kit.md:259; same for the gate run.
- Scenario: with the kit off, a pull request passes review-evidence with no approval (review_evidence.py:527-530). The kit is turned on by another merge. The first PR's green check is not re-run, so it can merge with no approval under the review rule now in force.
- Tracked: documented as a manual step (guide section 10, line 259; template comment). No open item.
- Decision (make explicit, UX and AX): in the gate template's kit step (templates/sdd-gate.yml:27-55), on a push whose pushed commit reads on while github.event.before reads off, print a `::warning::` naming the step to take ("the kit was turned on: re-run review-evidence and gate on every open pull request into <branch>"). Break-check: a warning only, no permission change; a push creating the branch (before all zero) prints nothing.

##### TOOL-4 (medium) - an SDD release counts as published after its only signed copy expires

- Place: .github/workflows/sdd-release.yml:211-217 (the archive and signature kept as the run's artifact, retention-days 90); release_names.py:23-29 (published = a successful sdd-release run until the channel of T-DIST01-12).
- Scenario: sdd-v2026.12.1 runs green on 2026-12-10. On 2027-03-10 GitHub deletes the artifact; the run stays successful, so BUILD 1 stays used, but no signed archive of that release exists anywhere the tools know. Nothing warns. docs/releases/README.md:54 states the 90 days but not this consequence.
- Tracked: no.
- Decision (document now, fix with T-DIST01-12): state in docs/releases/README.md and the workflow header that the holder downloads each release's artifact before 90 days and keeps it, until the release channel stores releases. Break-check: text only. If an approved text defines where a release is kept, this needs a revision rather than a guide line.

##### TOOL-5 (medium) - the audit exception expires on 2026-12-18 and nothing is due before it

- Place: sdd/tools/audit_exception.py:22 (EXPIRES 2026-12-18), :58 (expiry fails whether or not the advisory is still found); .github/workflows/sdd-gate.yml:262-263 (no `if:`); precheck.sh:81.
- Scenario: from 2026-12-19 (UTC) every gate run fails at "Dependency audit", records-only pull requests included, until someone edits the constants or deletes the script. The open items are audit-picomatch-exception (closed, PRG-2097) and audit-picomatch-exception-lows (due "the monthly review", which does not name a date before the expiry).
- Tracked: the exception is (PRG-2094, PRG-2097); its expiry date as a due point is not.
- Decision (records plus a small code change): an open item with owner and due "before 2026-12-18" for re-review; and in audit_exception.main print a `::warning::` from seven days before EXPIRES. Break-check: the tests call judge() with dates relative to EXPIRES (test_audit_exception.py:14, :63), so a warning in main() changes none of them.

##### TOOL-6 (medium, PR #650) - the kit-off span is judged once; a failed or timed-out replay is never seen again

- Place: PR #650 sdd/tools/status.py:1456 (replay only when the base has the kit off), :1712-1799; docs/guide/kit.md:146 (PR #650); templates/sdd-gate.yml:20 (job timeout 10 minutes); status.py:1785 (900 s per unit).
- Scenario: a kit project with god_risks_from_dec set turns the kit off; 300 merges land; the kit is turned on. Only the push run of that merge replays the span (its PR run exits at :241, since the base is off). At about 2 s per replayed push (guide figure) the replay takes about 10 minutes and the job times out; a re-run times out again. The next push has the kit on at its base, so no run replays the span again and the gate turns green with the off span's line rules never judged. The same happens if that push run fails on a real finding and the team merges another commit.
- Tracked: documented in PR #650's guide text ("must run its push run and pass it"). No open item; nothing enforces it.
- Decision (leave the rule; make the outcome readable): print the replay's verdict as one `::error::` annotation titled with the turn-on commit when it fails or does not complete, and add to the guide that the template's job timeout bounds the span (about 300 pushes at 10 minutes). A lasting re-check (replay whenever the base's line holds an off span after the key was set) would cost every later run, which worsens DX; it needs Stephen's choice. Break-check: an annotation changes no verdict.

##### TOOL-14 (medium) - section-2 lows of REC-AUDIT-005 have no named open item

- Place: sdd/records/progress.md:428 (PRG-1810 opens sm-audit-lows for "249 low notes in 8 classes (section 5)"); progress.md:615 (PRG-1997 closes sm-audit-mediums); audit record section 2, tools-ci-2#0 (L, decision fix-defect).
- Scenario: tools-ci-2#0 has a fix decision and is not fixed (M17). It is neither a medium nor a section 5 note, so no open item covers it by its words; standing.md:238 lists only sm-audit-lows and sm-audit-gaps as open. A reader must guess whether section 2's L-rated defects are open.
- Decision (records): the analyst states in a progress row that sm-audit-lows also covers the L-rated defects of section 2 (or opens one item for them). Break-check: records only.

##### Lows

- TOOL-7 (low): status.py --check exits 0 while the kit is off for a person too (status.py:204-206); spec REQ-KITOFF-02 says "status.py and the other tools still run when a person starts them" and is silent on --check, while the guide (kit.md:243) says it passes. Two texts read differently; needs a revision line, not code.
- TOOL-8 (low): six deciders of the kit state (M1), with opposite doubt directions, documented and tested in pairs. Leave; reason recorded in the code comments.
- TOOL-9 (low): the notes' start tag is the newest kit-vX.Y.Z or sdd-vX.Y.Z tag in git (kit-release.yml:72-73, sdd-release.yml:74-76), refused or cancelled tags included, while BUILD counts successful runs. Until a refused tag is deleted under DEC-325, the next notes can start from it and omit changes. Fix: start from the newest tag in the published list.
- TOOL-10 (low): release_names.name_problems (:58-91) never checks that candidate N is the next one; candidate.7 after candidate.1 passes. The approved text may be silent; check REQ-VER-01 before coding.
- TOOL-11 (low): status.py:954 says "(AGENTS.md)" but the kit's templates/AGENTS.md:49 lists no status words; they are in templates/tasks.md:15 and templates/progress.md:12, which test_status.py:181-186 does not pin. Fix: name the tasks file in the message and pin the templates too.
- TOOL-12 (low): review-evidence-rerun.yml:34-38 says a run still going "reads the reviews itself when it finishes"; a review submitted after fetch_reviews (review_evidence.py:563) and before the run ends is missed, and the check stays red until another review or a manual re-run. Small window.
- TOOL-13 (low): every refusal of review-evidence and status.py is prose, no stable code (clause 4 asks for a code). Leave for CLI tools unless a reader parses them.

#### REC-AUDIT-005 open items (state as of origin/impl/first-wave 54f5448e7)

- sm-audit-highs: closed, resolves by PRG-2049 (progress.md:667).
- sm-audit-mediums: closed, resolves by PRG-1997 (progress.md:615).
- sm-audit-lows: open (pending by PRG-1810, progress.md:428; no resolves).
- sm-audit-gaps: open (pending by PRG-1810; no resolves). In this area: sdd-release.yml is audited here (M7, TOOL-4, TOOL-9) and review-evidence-rerun here (M20, TOOL-12); the other four gaps are outside area E.
- sm-gap-revision: closed, resolves by PRG-1866 (progress.md:484), by DEC-250.
- state-rule-checks: closed, resolves by PRG-1822 (progress.md:440).
- standing.md:238 says the same (open: sm-audit-lows, sm-audit-gaps).

#### REC-AUDIT-005 defects in this area still not fixed in the code

- tools-ci-2#0 (L, fix-defect): precheck.sh:135-138 has no skipped entry for --skip-app; :142 still prints "the sdd gate should pass on GitHub too". Not covered by a named item (TOOL-14).
- Section 5 class "SDD process tooling parses state from free text" (sm-audit-lows), revised decision:
  - status.py:347 and :351 still use `v.startswith("appr")`; sdd_docs.py:66 copies the same test, so the fix must change all three.
  - status.py:1097 counts a staging report usable with Failed "0" and no Tests > 0 check.
  - release_notes.py:175 and :177 use a resolves: grammar different from status.py:442 (no lookbehind, different id form); the decision's pinning test in test_release_notes.py does not exist.
  - precheck.sh:69-70: no notice when the base is empty (optional in the revised decision).
- Fixed and checked in the code: H7 (status.py:944-954), tools-ci-1#3 and #4 (status.py:441-454, records_archive.py:34, :73-82), #7 (status.py:872-875), #8 (:604-611), #9 (sdd_docs.py:66, :71), #11 (governed_paths.py:405-411), tools-ci-2#1 (records_archive.py:220 onward), #2 (archive_evidence.py:152 onward), #4 (sdd_init.py:379-425).
