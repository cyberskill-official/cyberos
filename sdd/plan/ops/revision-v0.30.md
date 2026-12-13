---
id: REV-SDD-030
title: Revision v0.30 - change manifest (the open text questions that the implementation lanes of SDD-STATE-02, SDD-RUN-01, SDD-GOD-03, SDD-CH-01, SDD-MERGE-01 and SDD-ENT-01 found)
date: 2026-12-14
status: candidate 3, for Gate 1 (not approved). Candidate 3 fixes review round 2 of candidate 2 (d11c0ff6a). Questions Q1 to Q16 of section 5 are open. No approved text is changed yet; section 3 gives the proposed changes and section 2 gives the exact proposed wording of each.
derives_from: the lane rows PRG-3589, PRG-3592, PRG-3593, PRG-3600, PRG-3601 (impl/state02-2026-12-13 at fff82467d, pushed as PR #700); PRG-3584, PRG-3585, PRG-3587, PRG-3592, PRG-3593, PRG-3599 to PRG-3601, PRG-3604 and the code at ee5acfc74 (impl/run01-2026-12-14); the T-GOD03-02 commit c0b66e7f3, god.ts, channels.ts and schema.snapshot.sql of impl/god03-2026-12-13 at fc59262e5 (the pairing functions as at 650adf117); PRG-3589, PRG-3590 and sdd/records/ch01-02-04-deviations-2026-12-14.md (impl/ch01-note01-2026-12-13 at 802d9e524); PRG-3582, PRG-3584, PRG-3592, DEC-513 and AGENTS.md line 85 as 3e038c4ea wrote it (impl/merge01-19-2026-12-13 at 929b76c35); PRG-3582, PRG-3595, modules.ts and migration 0174_entitlement.sql (impl/ent01-2026-12-14 at ad6db2289); PRG-2838, PRG-3566 (ch01-session-setaside-mechanism); PRG-3444 (ruleset-27135947-texts); PRG-3379 (merge01-15-rerun-wording); spec v0.38, plan v0.43, tasks v0.43, ADR-011, ADR-014, ADR-016, ADR-017, ADR-018, ADR-019 (Gate 1 DEC-510); baseline v0.11 (DEC-509)
owner: Stephen Cheng (answers, Gate 1); Claude (analyst, draft)
branch: analyst/rev030-2026-12-14
---

# Revision v0.30 - the open text questions of the implementation lanes

This branch is made from origin/impl/first-wave at 385de3667 (the merge of PR #698). Its rows are provisional until the merge slot (DEC-178). The lane branches that this manifest cites are not merged; of them, only impl/state02-2026-12-13 is pushed (PR #700). Their PRG ids (PRG-3580 and later) overlap with each other and with the rows of this branch. Each lane takes its numbers at merge. So this manifest names a lane row by its lane branch and its id on that branch. It cites the code of a lane at the committed head named in derives_from, never at a working tree.

## 0. Id, versions and what governs until Gate 1

The id is REV-SDD-030 and the version is v0.30. This revision states readings and closes gaps that the built code found. It adds no baseline decision with the recommended answers. Four answers need a baseline delta: Q4 C, Q6 C, Q7 B and Q7 C (section 6). It does not change the constitution. The texts it would make are spec v0.39, plan v0.44 and tasks v0.44, with ADR-007, ADR-014, ADR-016, ADR-017, ADR-018 and ADR-019 amended. Constitution v0.16 (adopted by DEC-511) stays.

Until Stephen approves this package at Gate 1, nothing changes. Spec v0.38, plan v0.43, tasks v0.43 and the ADRs as revision v0.29 left them govern (Gate 1 DEC-510). The lanes keep the readings that their rows record, with the open items that those rows name.

Scope of the Gate 1: SDD-STATE-02, SDD-RUN-01, SDD-GOD-03, SDD-CH-01, SDD-MERGE-01 and SDD-ENT-01, as each item of section 2 names.

## 1. The items

Each row names each open item by one name only: the name of the row that opens it.

| Item | Open items it closes | Package | Texts | Question | Recommended |
|---|---|---|---|---|---|
| R1. The reason of an override-rule refusal | state02-requi02-clarify | SDD-STATE-02 | spec REQ-UI-02, AC-92; plan row 92 | Q1 | A: the bare rule id is its qualified form |
| R2. Requests outside the shared action hook | none open: the text states the reading that PRG-3601 (impl/state02-2026-12-13) recorded when it resolved state02-storage-put-reading | SDD-STATE-02 | spec REQ-UI-03 (7), AC-93; plan row 93; T-STATE02-02 | Q2 | A: name the storage PUT and the no-script fallback form of sign-out |
| R3. The seven new agent codes of the runner | run01-runner-codes-text (codes part) | SDD-RUN-01 | ADR-019 points 4 and 6, "GOD and these rules" | Q3 | A: ordinary rule codes, and the two refusal lists named |
| R4. The bound on a spending report | run01-spend-bound-reading (PRG-3593) | SDD-RUN-01 | spec REQ-RUN-04; ADR-019 point 4 | Q4 | A: state the bound as a reading of the baseline |
| R5. The writes of a refused runner: the spending report and a request | run01-runner-codes-text (exemption part), run01-refused-runner-request (PRG-3601) | SDD-RUN-01 | spec REQ-RUN-07; ADR-019 point 4; T-RUN01-01, T-RUN01-03 | Q5 | Q5a A: the report as built; Q5b A: a spending request passes while a cap or the budget is reached, not while stopped |
| R6. GOD acts and the runner's rules | run01-god-setaside (PRG-3600) | SDD-RUN-01 | spec REQ-AGT-03, REQ-GOD-11, AC-89; plan row 89; ADR-019 "GOD and these rules" | Q6 | A: confirm the built design, and name the reader's runner check as a declared exception |
| R7. How a used GOD act sets aside a code of the act path | ch01-session-setaside-mechanism (the part that stays open) | SDD-GOD-03 | spec REQ-GOD-11, the SPEC v0.27 paragraph; ADR-017 point 4; plan section 24a | Q7 | A: the call names the act, `use_god_act` in the same transaction |
| R8. The paired credential's functions that take no actor | god03-pairing-ops-conflict | SDD-GOD-03 | plan section 24a; spec REQ-GOD-05, AC-89; ADR-016 point 4; T-GOD03-02 | Q8 | A: two declared operations; the other two beside `pair_device` |
| R9. The read functions of the paired credential | ch01-read-migration-plan | SDD-CH-01 | plan section 25; T-CH01-02 | Q9 | A: name the migration |
| R10. A bearer revokes its own credential | ch01-bearer-revoke | SDD-CH-01 | spec section 2 row "Pair or revoke one's own CLI or MCP credential", REQ-CH-03; ADR-017 point 2 | Q10 | A: only the credential that signs the request; the code is not a rule |
| R11. The rows of a former holder | merge01-19-revoke-text | SDD-MERGE-01 | spec REQ-MERGE-06; plan section 31 "A GOD holder acting as Stephen" item 2 | Q11 | A: state the rule of AGENTS.md line 85 (3e038c4ea) |
| R12. A deleted finding comment | merge01-19-comment-delete | SDD-MERGE-01 | plan section 31 holder item 2 and the residual risks; baseline R-71 | Q12 | A: a named residual risk |
| R13. Ruleset 27135947 in the texts | ruleset-27135947-texts | SDD-MERGE-01 | plan section 31 "Required workflows" item 4; ADR-007 Decision 10 | Q13 | A: state what it restricts and its condition |
| R14. The rerun wording | merge01-15-rerun-wording | SDD-MERGE-01 | plan section 31 "The agent merge path" item 7; AGENTS.md line 76 | Q14 | A: no text change, close by a reading |
| R15. The files of T-ENT01-03 | ent01-03-files-conflict | SDD-ENT-01 | T-ENT01-03 | Q15 | A: add the three missing paths to its Files |
| R16. A core writer of kind row trigger | ent01-row-trigger-writer (PRG-3595) | SDD-ENT-01 | ADR-014 points 1 and 4; ADR-018 point 5a | Q16 | A: name the third kind |

Q1 to Q16 are independent of each other, except Q5, which reads with Q4, and Q6, which reads with Q5. Section 6 lists what text cannot settle.

## 2. Each item

### R1. The reason of an override-rule refusal (Q1)

The problem. REQ-UI-02 says that every refusal of the API that carries a declared code answers "the qualified code" in `reason`. It lists the qualifiers `core:`, `sdd:`, `team:`, `module:`, `god:` and a route's (spec.md:324). AC-92 says the same (spec.md:533). An override rule (`C-10`, `C-11`, `C-12`, `C-26`, `C-06-membership`; ADR-016:12, plan.md:651) carries no qualifier. The code answers its bare rule id, for example `C-06-membership` (impl/state02-2026-12-13, e77947f55; `app/src/domain/errors.ts`; `tests/api/refusal_reason.test.ts`).

The analyst recorded the reading on the lane branch: "an override rule's qualified form is its bare rule id (C-06-membership); codes declared before revision v0.26.5 keep their qualifier, and these never had one (spec.md:838 REQ-GOD-11; ...); state02-requi02-clarify stays open for revision v0.30" (PRG-3600 of impl/state02-2026-12-13, which resolves state02-override-qualifier). No approved text says this where REQ-UI-02 and AC-92 are. Item: state02-requi02-clarify (PRG-3592 of that branch, due with the next revision).

Options.
- A (recommended): the bare rule id is the qualified form of an override rule. The text names it in REQ-UI-02 and AC-92. No code changes. The override ids stay as the records and the screens name them (`app/src/ui/refusal.tsx` keys them by the bare id). Trade-off: one form in `reason` that has no colon; a client that splits on the colon must accept it.
- B: a new qualifier, for example `core:C-06-membership`. Trade-off: code changes in `errors.ts`, the screens and the tests; the override records keep the bare id, so two forms of one rule exist; the reading of PRG-3600 is reversed.
- C: no text change; the reading of PRG-3600 stays the only record. Trade-off: state02-requi02-clarify stays open, and the Gate 2 of SDD-STATE-02 waits for it.

Proposed text (A).
- spec REQ-UI-02 (spec.md:324), after "The module-off refusal answers `module:module_off`.": "(SPEC v0.39, revision v0.30) An override rule of the closed list of ADR-016 (`C-10`, `C-11`, `C-12`, `C-26` and `C-06-membership`) answers its bare rule id, for example `C-06-membership`. That is its qualified form: the list was declared before revision v0.26.5, so its codes keep their form (REQ-GOD-11)."
- spec AC-92 (spec.md:533): "qualified (`core:`, `sdd:`, `team:`, `module:`, `god:` or a route's qualifier; an override rule answers its bare rule id, SPEC v0.39)".
- plan row 92 (plan.md:387): "AC-92 on one refused route of each declaration (core, SDD, team, module, GOD and a job route), on an override-rule refusal (`C-06-membership`, its bare id; plan v0.44) and on a not-found answer".

Closes at this Gate 1: state02-requi02-clarify. Section 4 notes the reading row PRG-3600.

### R2. Requests outside the shared action hook (Q2)

The problem. REQ-UI-03 (7) says: "Every action of a screen that sends a request to the server uses the shared action hook with one request id for each intent" (spec.md:325). AC-93 says the same (spec.md:534). Plan row 93 names only the two key saves as exceptions (plan.md:388), and T-STATE02-02 names only them (tasks.md:600). The lane's test `tests/ui/action_intent.test.ts` (impl/state02-2026-12-13 at fff82467d) also passes three other call sites of two kinds by name:
- two call sites of one kind: the PUT of an upload's bytes to the storage bucket's signed upload address, in `SubmitForm.tsx` and `IndependentReviewForm.tsx`. Spec section 7 item 1 says that "Uploads go directly to storage ... never through an application function body" (spec.md:227). ADR-011 says that "uploads go to a signed upload address" (ADR-011:12). The application requests of an upload (the stage and the bind) use the hook. The upload address is the staged upload's own path, and a PUT there does not overwrite. So a retried PUT that storage answers with 409 counts as stored, and the bind measures the bytes (`putStored`).
- one call site of the other kind: the no-script fallback form of `SignOut.tsx` (`<form method="post">`). Sign-out itself uses the hook: with the script, the form's submit handler stops the form and sends the POST through the hook. Only a browser that does not run the script posts the form.

The analyst recorded the reading on the lane branch: "storage PUTs to a signed upload address are outside REQ-UI-03(7), as they do not go to the app server ...; their application requests use the hook. Sign-out is no exception: it uses the hook; the form is only the no-script fallback" (PRG-3601 of impl/state02-2026-12-13, which resolves state02-storage-put-reading). The wording of this item agrees with PRG-3601: the exception is the no-script fallback form, not sign-out. So no correction row is necessary. No approved text names either exception.

Options.
- A (recommended): the text names the two exceptions and why. No code changes. Trade-off: two more named exceptions in the rule.
- B: the storage PUT also goes through the hook (a request id on a storage call). Trade-off: storage does not read a request id, so the id gives no replay; the 409 rule gives the same result now.
- C: remove the no-script fallback form, so that sign-out needs the script. Trade-off: a person in a browser with no script cannot sign out.

Proposed text (A).
- spec REQ-UI-03 (7) (spec.md:325), after its first sentence: "(SPEC v0.39, revision v0.30) Two kinds of request are outside this rule. The PUT of an upload's bytes goes to storage at the signed upload address, not to the application (section 7 item 1; ADR-011); the application requests of the upload (the stage and the bind) use the hook. The address is the staged upload's own path and a PUT there does not overwrite, so a retried PUT that storage answers with 409 counts as stored, and the bind measures the bytes. The sign-out form is a fallback that posts only in a browser that does not run the script; sign-out itself uses the hook."
- spec AC-93 (spec.md:534), after "uses the shared action hook with one request id for each intent": "(the upload's storage PUT and the no-script fallback form of sign-out excepted, REQ-UI-03 (7), SPEC v0.39)".
- plan row 93 (plan.md:388), after the two key saves: "; the PUT of an upload's bytes to its signed upload address (`SubmitForm.tsx`, `IndependentReviewForm.tsx`), where a retried PUT answered 409 counts as stored, and the no-script fallback form of sign-out (`SignOut.tsx`), named (plan v0.44)".
- T-STATE02-02 (tasks.md:600), before "a test lists": "the storage PUT of an upload and the no-script fallback form of sign-out stay outside the hook, named (tasks v0.44, REQ-UI-03 (7));".

### R3. The seven new agent codes of the runner (Q3)

The problem. ADR-019 point 6 lists the declared refusal codes of the agent account, the inbox and the runner (ADR-019:18): `runner_stopped` and `runner_cap_reached` are the only runner codes. The paragraph "GOD and these rules" lists the same codes as ordinary rule codes (ADR-019:20). T-RUN01-01 declared seven more `agent:` codes in `agents.ts` and in migration `0174_runners.sql` (impl/run01-2026-12-14 at ee5acfc74; PRG-3585 and PRG-3587 of that branch). Each code enforces a rule that a text states, but no text names the code:

| Code | Raised by | The rule it enforces |
|---|---|---|
| `runner_caps_unset` | `claim_work_item` (a claim refusal) | REQ-RUN-03, REQ-RUN-07 ("A run is refused while either cap is unset") |
| `runner_profile_not_enabled` | `claim_work_item` (a claim refusal) | REQ-RUN-07, ADR-019 point 4 (the profile is not enabled) |
| `runner_budget_reached` | `claim_work_item`, `heartbeat_runner`, `report_work_item` and the API's runner check (a write refusal) | REQ-RUN-04 (reaching the shared budget pauses the runner) |
| `runner_limit_not_confirmed` | `set_runner` | REQ-RUN-04 (S confirms the provider's own limit before S enables a runner's profile) |
| `not_runner_manager` | `set_runner_stop`, `create_work_item`, `stop_work_item` | REQ-RUN-07 (S or the project's approver) |
| `lease_lost` | `report_work_item` | REQ-RUN-07 (the lease) |
| `runner_spend_refused` | `report_runner_spend` | R4 below |

The lane has two derived lists of refusals (migration lines 221 to 260). `runner_write_refusals(runner)` gives each write refusal that holds, in this order: `runner_stopped`, `runner_cap_reached`, `runner_budget_reached`. Its first element is `runner_write_refusal`, and `may_runner_write` is true when the list is empty. The request reader asks it before each write of the runner's agent account. It asks through `runner_write_check`. This agrees with ADR-019 point 4 ("`may_runner_write` reads the same three", ADR-019:16). `runner_refusals(runner)` gives each claim refusal that holds, in the order of `agents.ts` `RUNNER_REFUSALS`: `runner_stopped`, `runner_caps_unset`, `runner_profile_not_enabled`, `runner_cap_reached`, `runner_budget_reached`. Its first element is `runner_refusal`, which the views show. `claim_work_item` checks each claim refusal. `heartbeat_runner` and `report_work_item` check each write refusal only. So the five-code order is for the claim only. For a person who does not read the runner or the work item, the database raises the rule's code with the not-found status (for example `not_runner_manager`). The API then answers 404 with no code, as REQ-UI-02 and DEC-160 say for a not-found answer. All seven codes are in `god_rule_texts()`, so they are settable rule codes (R6).

Options.
- A (recommended): name the seven codes in ADR-019 point 6 and in "GOD and these rules" as ordinary rule codes, and name the two lists and their orders in point 4. No code changes.
- B: as A, but `lease_lost` and `runner_spend_refused` go on the second list of REQ-GOD-11 (codes that are not a rule). Trade-off: code changes; and baseline v0.11 D-082 lets a GOD act set aside every rule, so the list of codes that no act sets aside grows.
- C: fewer codes (for example, `runner_caps_unset` and `runner_budget_reached` answered as `runner_cap_reached`). Trade-off: code changes, and S sees one sentence for three causes with three different remedies.

Proposed text (A).
- ADR-019 point 4 (ADR-019:16), after "`may_runner_write` reads the same three.": "(revision v0.30) `runner_write_refusals(runner)` gives each write refusal that holds, in this order: `runner_stopped`, `runner_cap_reached`, `runner_budget_reached`; `may_runner_write` is true when none holds. `runner_refusals(runner)` gives each claim refusal that holds, in this order: `runner_stopped`, `runner_caps_unset`, `runner_profile_not_enabled`, `runner_cap_reached`, `runner_budget_reached`. `claim_work_item` checks each claim refusal; `heartbeat_runner` and `report_work_item` check each write refusal. `set_runner` refuses a profile without S's confirmation of the provider's own limit (`runner_limit_not_confirmed`, REQ-RUN-04). `set_runner_stop`, `create_work_item` and `stop_work_item` refuse a person who is neither S nor the approver of a project where the runner's agent account is a current member (`not_runner_manager`). `report_work_item` refuses a work item that the runner no longer holds (`lease_lost`)."
- ADR-019 point 6 (ADR-019:18), after "revision v0.27.6, DEC-468: `account_not_current`": "; revision v0.30: `runner_caps_unset`, `runner_profile_not_enabled`, `runner_budget_reached`, `runner_limit_not_confirmed`, `not_runner_manager`, `lease_lost`, `runner_spend_refused`".
- ADR-019 "GOD and these rules" (ADR-019:20), after "(revision v0.27.6) `account_not_current`": "and (revision v0.30) the seven runner codes of point 6".
- ADR-019 status line: "point 4, point 6 and the paragraph "GOD and these rules" amended in revision v0.30".

### R4. The bound on a spending report (Q4)

The problem. REQ-RUN-04 (B) says: "Its spending counts against the runner's caps and against the organization's shared AI budget" (spec.md:904). Baseline v0.9 proposal 8 says the same (docs/product/baseline-v0.11.md:1776). After the security review of T-RUN01-01, `report_runner_spend` counts a report only within a bound (impl/run01-2026-12-14 at ee5acfc74; PRG-3587 of that branch; migration lines 680 to 715).

The bound has four causes, in this order: the stop switch is set (`stopped`), a cap is not set (`caps_unset`), the amount is above the daily cap (`above_daily_cap`), or a cap of the runner is reached (`cap_reached`). A report with one of these causes does not count, unless an applied GOD act names `agent:runner_spend_refused` (R6). The function records it in the new append-only table `runner_spend_refused` with its cause, and answers 403 `agent:runner_spend_refused`. The runner screens show these reports to S. The shared budget is not a cause: a report counts while the shared budget is reached, if no cause holds.

The reason: a refused, stolen or faulty runner credential can otherwise report up to 100000 USD in one call. Each `runner_spend` row is append-only, so S cannot remove a false report. The shared budget, the other runners and discovery's AI then stay paused until the month ends. With the bound, the counted spending of a UTC day is less than twice the daily cap, plus the day's allowance. The counted spending of a UTC month is less than the monthly cap plus the daily cap, plus the month's allowance (the migration's header).

The cost: real spending after a stop or after a cap is reached (for example the report after a model call that was in flight) does not count against the shared budget. The provider's own limit on the key (REQ-RUN-04, P) still bounds what the runner really spends. Item: run01-spend-bound-reading (PRG-3593 of impl/run01-2026-12-14, owner analyst, due with the next revision).

Options.
- A (recommended): keep the bound, and state it as the reading of "its spending counts": the spending that the runner reports within the bound counts; a report outside it is recorded and shown, and does not count. Stephen confirms at this Gate 1 that this is a reading of baseline v0.9 proposal 8 and needs no baseline delta.
- B: every report counts, as the clause reads word for word. Code changes (remove the bound and the table). Trade-off: one false report can pause every runner and discovery's AI for the rest of the month, and only a GOD act can remove the row.
- C: keep the bound and add a baseline delta (v0.12) that qualifies proposal 8. Trade-off: a baseline acceptance before this Gate 1, for one sentence.

Proposed text (A).
- spec REQ-RUN-04 (spec.md:904), after "as R-64 states.": "(P; SPEC v0.39, revision v0.30) Its spending is what it reports within a bound. A report of more than the runner's daily cap does not count at all, and is refused. While a cap is not set, or while the stop switch is set, or after a cap of the runner is reached, no report counts. Such a report is refused with `runner_spend_refused`, recorded and shown to S on the runner screens, so that a refused, stolen or faulty runner credential cannot use up the shared budget of the others. What the runner spends beyond the counted spending stays within the provider's own limit on its key."
- ADR-019 point 4 (ADR-019:16), after "plus any allowance a granted spending request added for that day or month": "(revision v0.30) A report counts within the bound of spec REQ-RUN-04. A report of more than the runner's daily cap does not count at all, and is refused. A report also does not count while a cap is not set, or while the stop switch is set, or after a cap is reached. Such a report is refused with `runner_spend_refused` and recorded in `runner_spend_refused (runner_id, at, usd, work_item_id, cause)`, append-only, which the runner screens show to S."

Closes at this Gate 1: run01-spend-bound-reading.

### R5. The writes of a refused runner: the spending report and a request (Q5)

The problem. ADR-019 point 4 says: "`may_runner_write(runner)` is the one function the API calls before any write by a runner's agent account: false while the stop switch is set or a cap is reached" (ADR-019:16). REQ-RUN-07 says: "while it is set the API refuses the runner's writes. While a cap is reached the API refuses its claims and writes" (spec.md:907). T-RUN01-03 asks the reference runner to report its spending and to raise "a request where it must stop" (tasks.md:553).

Facts at impl/run01-2026-12-14, ee5acfc74:
- The request reader exempts one write from the runner check: `POST /api/v1/runners/me/spend` (`RUNNER_CHECK_EXEMPT`, `app/src/app/api/_lib.ts:119`). The exemption holds in every state of the runner.
- While the stop switch is set, a cap is not set, the amount is above the daily cap or a cap is reached, `report_runner_spend` records the report in `runner_spend_refused` and does not count it (R4). It answers 403 `agent:runner_spend_refused` with the cause. The answer's `may_write` and `refusal` come from `runner_write_refusal`. That is the same refusal that the reader's check gives (c191dc155; PRG-3604 of that branch). So a stopped runner's report is recorded and never counted, unless an applied GOD act names `agent:runner_spend_refused` (R6).
- Every other write of the agent account goes through the runner check. While the runner is stopped or a cap or the shared budget is reached, the reader refuses it with the write refusal's code. This includes `POST /api/v1/requests`, so a refused runner cannot raise any request, the spending request included. A spending request is the way that a runner at its cap asks S for an allowance (ADR-019 point 4, `runner_allowances`). Item: run01-refused-runner-request (PRG-3601 of that branch, owner analyst, due before the Gate 2 of SDD-RUN-01).

Item run01-runner-codes-text (PRG-3585 of that branch) names the exemption of the report. No approved text names the exemption or says what happens to a request.

Q5a. The spending report.
- A (recommended): as built. The reader takes the report in every state of the runner. The function records a report and does not count it while the stop switch is set, a cap is not set or a cap is reached, and above the daily cap; otherwise it counts, also while the shared budget is reached. Its answer gives the write refusal. No code changes. Trade-off: the spending of a model call in flight when S sets the stop is recorded but not counted against the caps or the shared budget.
- B: count the report while the runner is stopped (within the other causes of the bound). Code change in `report_runner_spend`. Trade-off: the count is nearer to the real spending after a stop, but a stolen or faulty credential of a stopped runner can still use up its caps and part of the shared budget until S revokes the credential; S's stop then does not stop the counting.
- C: no exemption: the reader refuses the report in every refused state, as point 4 reads word for word. Code change in `_lib.ts`. Consequence: a report while the runner is refused is neither counted nor recorded, so S does not see the spending after a stop or a cap, and `runner_spend_refused` then records only the reports above the daily cap or while a cap is not set.

Q5b. A request of a refused runner.
- A (recommended): the reader takes a spending request (`POST /api/v1/requests` with the kind of a spending request) from the runner's agent account while the runner is refused for a cap or the shared budget. It refuses every other kind of request then, and every request while the stop switch is set. The request's own rules stay (`raise_request`). Code change in `_lib.ts` (the exemption reads the request's kind and the write refusal's code). Trade-off: a runner at its cap can ask for an allowance, as T-RUN01-03 says, and asks for nothing else; a stopped runner asks for nothing, because S stopped it. A runner at its cap that must stop for another reason, for example a dangerous merge, cannot ask for it until S grants an allowance or raises the cap.
- B: the reader takes a request of any kind in every refused state, the stopped state included. Trade-off: a stopped runner can still put requests in the inbox of S or the approver.
- C: no exemption, as built. Text change in T-RUN01-03 ("raising a request where it must stop" only while its runner is not refused). Trade-off: a runner at its cap cannot ask for an allowance; a person raises the spending request for it.

Proposed text (Q5a A and Q5b A).
- ADR-019 point 4 (ADR-019:16), after "false while the stop switch is set or a cap is reached.": "(revision v0.30) Two writes pass the API's runner check in other states. The runner's spending report (`report_runner_spend`, `POST /api/v1/runners/me/spend`) passes in every state of the runner, because it records money already spent; the function then counts it or records it as refused, as spec REQ-RUN-04 says, and its answer carries the runner's write refusal. A spending request of the runner's agent account (`POST /api/v1/requests`) passes while the runner is refused for a cap or the shared budget, and not while the stop switch is set, so that the runner can ask for an allowance; every other request is refused then."
- spec REQ-RUN-07 (spec.md:907), after "While a cap is reached the API refuses its claims and writes": "(SPEC v0.39, revision v0.30), except two: the spending report of REQ-RUN-04, which the API takes in every state and records, counted or refused; and a spending request of the agent account, which the API takes while a cap or the shared budget is reached, not while the stop switch is set".
- T-RUN01-01 (tasks.md:551), after "the reader calls `may_runner_write` before every write of a runner's agent account": "(tasks v0.44, revision v0.30), except for the spending report, in every state, and for a spending request of the agent account while a cap or the shared budget is reached (ADR-019 point 4)".

Closes at this Gate 1: run01-runner-codes-text (with R3) and run01-refused-runner-request.

### R6. GOD acts and the runner's rules (Q6)

The problem. REQ-AGT-03 says that, after a grant of GOD to an agent account, "the rules of this section are then rules a GOD act may set aside like any other, with its statement and its entry, the entitlement excepted" (spec.md:893). Baseline v0.11 D-082 lets a GOD act set aside every rule. No approved text says how the runner's functions meet this. The lane opened run01-god-setaside for that gap (PRG-3584 of impl/run01-2026-12-14, owner analyst). After the coordinator's decision H2, the implementer row PRG-3592 resolved it before any text. The lane has now opened it again: PRG-3599 records the provisional reading, and PRG-3600 says "The reader's write check (runner_write_check) asks no god_set_aside; no change before revision v0.30 Q6 is answered, so the item opens again" (pending:run01-god-setaside, owner analyst, due before the Gate 2 of SDD-RUN-01).

The built design at ee5acfc74, as `god.ts` and `0174_runners.sql` state it:
- The five functions that a person calls are declared operations of the act (`GOD_OPERATIONS`), and their guards ask `god_set_aside` with the operation's subject: `set_runner` (`core:not_owner`, `core:identity_retired`, `agent:runner_limit_not_confirmed`; subject the agent account; lines 373, 381, 395), `set_runner_stop` (`agent:not_runner_manager`; the runner; line 424), `clear_runner_stop` (`core:not_owner`; the runner; line 454), `create_work_item` (`C-06-membership`, `agent:not_runner_manager`; the project; lines 485, 490) and `stop_work_item` (`agent:not_runner_manager`; the work item; line 522).
- The runner's own four calls are declared operations too, provisionally (PRG-3599). `claim_work_item` asks `god_set_aside` for each claim refusal that holds, in a loop (subject the agent account; line 600). `heartbeat_runner` asks for each write refusal that holds (the agent account; line 632). `report_work_item` asks for each write refusal that holds and for `agent:lease_lost` (the work item; lines 660, 665). `report_runner_spend` asks for `agent:runner_spend_refused` when a cause of the bound holds, so an applied act that names that code lets the report count (the agent account; line 706; c191dc155 and 49bd2cd80). An act sets aside only the codes it names.
- That is 13 call sites of `god_set_aside` in the 9 functions; three of them are loops over the refusals that hold. The reads are declared outside the operations (`GOD_OUTSIDE_OPERATIONS.read`).
- The request reader's runner check (`runnerWriteGuard` in `_lib.ts`, `runner_write_check` in the migration) asks nothing. While the runner is refused, it refuses every write of the agent account except the spending report (R5). So a refused runner's agent account cannot even propose a GOD act (`POST /api/v1/god/acts`). No act can set aside the reader's refusal. A GOD act of another holder can still change the runner's state through the declared operations (for example `clear_runner_stop` or `set_runner`).

Note on spending. In this repository a holder asks Stephen first before spending (D-081). A GOD act that sets aside a cap, the shared budget or the spending bound lets a runner spend more, or count more. In the product, a customer's S approves each act with its statement (REQ-GOD-04).

Options. Q6 settles the item: A confirms the built design and closes run01-god-setaside at this Gate 1; B and C change the design, with code.
- A (recommended): confirm the built design, as stated above, and name the reader's runner check in the texts as a declared exception to the rule that every guard asks the set-aside function (AC-89, REQ-GOD-11, plan row 89). The nine runner functions are declared operations, and each of their guards asks `god_set_aside`; the reader's check asks nothing. The path to free a refused runner is a GOD act on the runner's state, not a set-aside at the reader. Text changes only, and `tests/god_declaration` lists the exception. Trade-off: an agent account that holds GOD cannot propose or use its own act while its runner is refused.
- B: as A, and the reader's check also asks `god_set_aside` (an applied act of the agent account that names the code lets the write through), and the act routes join the reader's exemption so that the account can propose. Code change in `_lib.ts`. Trade-off: a stolen credential of an account that holds GOD can pass the stop switch with an applied act.
- C: the spending rules of the runner (the caps, the shared budget, the limit confirmation and the spending bound) stay outside every GOD act; only its other rules are settable. Trade-off: a baseline delta to D-082 and to REQ-AGT-03; code changes remove the set-aside of those codes.

Proposed text (A).
- spec REQ-AGT-03 (spec.md:893), after the SPEC v0.38 sentence on the inbox: "(SPEC v0.39, revision v0.30) The runner's nine functions are declared operations of the act, and their guards ask the set-aside function for each refusal that holds; the request reader's runner check asks nothing, so a GOD act frees a refused runner by changing its state (ADR-019)."
- spec AC-89 (spec.md:517), after "(`job:scheduler_only` by a `run_job` act; every refusal pairing a device raises by the act its code was created under) (revision v0.26.2, DEC-368)": "and (SPEC v0.39, revision v0.30) except the request reader's runner check (`runner_write_check`), whose refusals a GOD act reaches by a declared operation that changes the runner's state (ADR-019)".
- spec REQ-GOD-11 (spec.md:838): "called by every guard except two declared exceptions, the job routes' gate and pairing a device, whose refusals are set aside by using an applied act once:" becomes "called by every guard except three declared exceptions: the job routes' gate and pairing a device, whose refusals are set aside by using an applied act once, and (SPEC v0.39, revision v0.30) the request reader's runner check (`runner_write_check`), whose refusals a GOD act reaches by a declared operation that changes the runner's state (ADR-019); for the first two:".
- plan row 89 (plan.md:366), which `tests/god_declaration` reads: "are listed as the two declared exceptions, by function," becomes "are listed as the declared exceptions, by function, with (plan v0.44, revision v0.30) the request reader's runner check (`runner_write_check`, called by `runnerWriteGuard` in `_lib.ts`), whose refusals a GOD act reaches by a declared operation that changes the runner's state (ADR-019),".
- ADR-019 "GOD and these rules" (ADR-019:20), at its end: "(revision v0.30; run01-god-setaside) `set_runner`, `set_runner_stop`, `clear_runner_stop`, `create_work_item`, `stop_work_item`, `claim_work_item`, `heartbeat_runner`, `report_work_item` and `report_runner_spend` are declared operations of the act. Their guards ask `god_set_aside` with the operation's subject, for each refusal that holds, so an act sets aside only the codes it names; an act that names `runner_spend_refused` lets a refused report count. The API's runner check (`runner_write_check`) asks nothing: while the runner is refused, its agent account writes only what point 4 lets through, and a GOD act of another holder changes the runner's state through the declared operations."

Closes at this Gate 1 (with A): run01-god-setaside, by Stephen's answer.

### R7. How a used GOD act sets aside a code of the act path (Q7)

The problem. Three codes of the act path are settable only by "a used GOD act". The first two are `channel:approval_needs_session` of `approve_god_act` and of `create_direction_token` (REQ-GOD-11, spec.md:838; REQ-CH-06, spec.md:850; ADR-017 point 4, ADR-017:16). The third is the 90-day limit when a direction token is made, `god:direction_expiry_too_far`. Plan section 24a says: "`create_direction_token` stays outside the act's operations and asks `god_set_aside` for that code only, as a used GOD act, like the guards of `approval_needs_session`" (plan.md:677). ADR-017 point 4 says that "the bearer then uses that applied act once in its own transaction, as ADR-016 point 1a's used act".

The SPEC v0.27 paragraph says: "The way such an act names these functions is open for SDD-CH-01" (spec.md:597). Plan section 24a says that SDD-GOD-03 settles ch01-session-setaside-mechanism. But its mechanism covers the functions that became declared operations (`revoke_direction_token` among them), not these two. So no text says how a call of `approve_god_act` or `create_direction_token` names the act, which act it may use, or how `god_set_aside` sees it.

The god03 lane builds neither set-aside: "Only a used GOD act sets either aside, and no act is used here yet (ch01-session-setaside-mechanism names how; T-GOD03-02 reports it open)" (`app/src/domain/god.ts`, impl/god03-2026-12-13 at fc59262e5). So both codes are refused today with or without an act. Item: ch01-session-setaside-mechanism (PRG-2838, PRG-3566, owner analyst, due with the Gate 2 of SDD-GOD-03).

Options.
- A (recommended): the call names the act. `approve_god_act` and `create_direction_token` take an optional argument `p_god_act`. When the guard would refuse with one of the two codes and the argument is given, the function calls `use_god_act(p_god_act)` in its own transaction. `use_god_act` uses the act only when these hold: it is applied and unused; its holder is the caller; it names that code among its rule codes; and its subject is the call's own subject. For `approve_god_act` the subject is the act to approve (its id and statement digest); for `create_direction_token` it is the token's person, operation and expiry. The used act then counts as an act applying in the current transaction, so `god_set_aside` returns true for that code once. The act itself is approved in a browser session (REQ-GOD-04, REQ-CH-06). Trade-off: one more argument on two functions of the act path, and two more subject forms.
- B: `create_direction_token` becomes a declared operation that an act runs through `god_run_operation`, and `approve_god_act` keeps `approval_needs_session` with no set-aside (the code moves to the never list). Trade-off: a baseline delta to D-082, because the never list grows; and the act path then runs one of its own functions as an operation, which REQ-GOD-11 forbids for the act functions ("an act that set one aside would decide its own proposal, approval or use").
- C: both codes go on the never list. Trade-off: a baseline delta to D-082 (the 90-day limit at creation is settable under it), and spec REQ-CH-06 and the SPEC v0.27 paragraph change.

Proposed text (A).
- spec REQ-GOD-11 (spec.md:838), after "(`create_direction_token` asks the set-aside function for the 90-day code only, as a used GOD act, P)": "(SPEC v0.39, revision v0.30) A used GOD act of the act path is named by the call. `approve_god_act` and `create_direction_token` take the act as an argument and use it once, by `use_god_act`, in their own transaction. They use it only when it is applied and unused, its holder is the caller, it names the code, and its subject is the call's own subject (for `approve_god_act` the act to approve, by its id and statement digest; for `create_direction_token` the token's person, operation and expiry). Then the set-aside function returns true for that code once."
- spec, the SPEC v0.27 paragraph (spec.md:597): after "The way such an act names these functions is open for SDD-CH-01.": "SPEC v0.39 (revision v0.30) states it in REQ-GOD-11."
- ADR-017 point 4 (ADR-017:16), after "as ADR-016 point 1a's used act": "(revision v0.30) For `approve_god_act` and `create_direction_token`, the call names the act (`p_god_act`), and the function uses it as spec REQ-GOD-11 says."
- plan section 24a (plan.md:677), replace "This settles items agt01-inbox-setaside and ch01-session-setaside-mechanism (Q32 A, DEC-507)." with "This settles item agt01-inbox-setaside and the part of item ch01-session-setaside-mechanism that the declared operations cover (Q32 A, DEC-507); revision v0.30 settles its other part, the used act of `approve_god_act` and `create_direction_token` (spec REQ-GOD-11)."
- tasks section 43, T-GOD03-02 (tasks.md:647), at its end: "(tasks v0.44, revision v0.30) `approve_god_act` and `create_direction_token` take `p_god_act` and use it as spec REQ-GOD-11 says; a test sets aside each of the two codes with a used act and is refused with an act of another subject, holder or code."

### R8. The paired credential's functions that take no actor (Q8)

The problem. Plan section 24a lists `resolve_paired_credential`, `approve_pairing`, `redeem_pairing_code` and `revoke_paired_credential` as declared operations of the act (plan.md:677). REQ-GOD-05 (spec.md:832), ADR-016 point 4 (ADR-016:29) and T-GOD03-02 (tasks.md:647) say the same. But `resolve_paired_credential` (the request reader's check of a presented credential) and `redeem_pairing_code` (the exchange of the single-use code and the verifier for a credential; ADR-017 point 2, ADR-017:14) take no actor: they run before any person is known. `god_run_operation` runs an operation as the act's holder, so no act can run either one in a useful way. The god03 lane made only `approve_pairing` and `revoke_paired_credential` declared operations (c0b66e7f3). It lists the other two with the credential lookups outside the operations (`GOD_OUTSIDE_OPERATIONS.credential`, god.ts at fc59262e5). Item: god03-pairing-ops-conflict (the coordinator's name; no row opens it).

The REQ-GOD-11 exception for "pairing a device" (spec.md:838, revision v0.26.2, DEC-368) is the workstation connector's pairing (`pair_device`), not the paired credential of SDD-CH-01. So it does not cover these two functions.

The refusals of the two functions (schema snapshot, impl/god03-2026-12-13 at fc59262e5; unchanged since 650adf117), split into facts and rules:
- `resolve_paired_credential(p_hash)` raises nothing. It gives no row, which the reader answers 401 `channel:credential_invalid`, when `paired_credential_refusal` gives `credential_invalid`. It gives the reason `remote_mcp_off`, which the reader answers 403, for a remote MCP credential while S's switch is off.
  - Facts: the hash is unknown; the credential is revoked; the credential is expired. No act changes a fact. A person pairs again, and `approve_pairing` is a declared operation.
  - Rule: the credential's person is not admitted. Set-aside path: none at the request; a GOD act admits the person again by `admit_user`, a declared operation.
  - Rule: remote MCP is off. Set-aside path: none at the request; a GOD act changes the switch by `god_change` on `installation_settings`, a declared kind. No function of the lane sets the switch yet.
- `redeem_pairing_code(...)` raises `core:maintenance` (the maintenance guard of every write, its own declaration) and `core:input_shape` (the new credential's digest is not 64 hexadecimal characters; not a rule). It answers `{status: refused, reason: channel:credential_invalid}`, 401, in these cases:
  - Facts: the code is unknown; the client or the redirect address differs from the authorization; the verifier is missing, malformed or does not match the challenge. These are proofs of the flow of ADR-017 point 2; no act changes them.
  - Rules: the code is used (single use); the code is expired (ten minutes); the person is not admitted. Set-aside path: none at the redemption. A GOD act approves a new pairing by `approve_pairing`, which issues a new code, or admits the person by `admit_user`.
- `credential_invalid` and `remote_mcp_off` are channel codes that are not rules: `CHANNEL_RULE_CODES` in `channels.ts` (god03 at fc59262e5) lists only `approval_needs_session`, `paired_not_god` and `not_credential_party`. Each code carries facts and rules together. So no act sets aside a refusal of these two functions at the call. Each rule that a code carries has a path through a declared operation that changes the state. Each fact has none, as REQ-GOD-11 says for every fact.

Options.
- A (recommended): two declared operations (`approve_pairing`, `revoke_paired_credential`). `resolve_paired_credential` and `redeem_pairing_code` join `pair_device` among the functions that take no actor (ADR-016 point 4). Their rules are reached by the declared operations named above, not by a set-aside at the call. No code changes beyond what the lane built.
- B: all four become operations, and the two with no actor get an actor argument. Trade-off: the reader and the token endpoint would need a person before one is known, which changes the pairing design of ADR-017 point 2.
- C: the two stay outside the operations, and each asks `god_set_aside` with an act named by the presented credential's person. Trade-off: a code change, and an applied act could make a revoked person's or an expired code's credential valid at the request.

Proposed text (A).
- plan section 24a (plan.md:677): "and of the paired credential's four functions" becomes "and of `approve_pairing` and `revoke_paired_credential`"; in the list of declared operations, remove `resolve_paired_credential` and `redeem_pairing_code`; add: "(plan v0.44, revision v0.30) `resolve_paired_credential` and `redeem_pairing_code` take no actor, so no act runs them, and no act sets aside their refusals at the call. Their answers `channel:credential_invalid` and `channel:remote_mcp_off` are channel codes that are not rules. Their facts (an unknown hash or code, a revoked or expired credential, a failed proof) stay. The rules that these codes carry are reached by declared operations: `admit_user` for a person not admitted, `approve_pairing` for a used or expired code, a change of `installation_settings` for remote MCP."
- spec REQ-GOD-05 (spec.md:832): "the paired credential's functions (`resolve_paired_credential`, `approve_pairing`, `redeem_pairing_code` and `revoke_paired_credential`; T-CH01-01)" becomes "the paired credential's functions that take an actor (`approve_pairing` and `revoke_paired_credential`; T-CH01-01; SPEC v0.39: `resolve_paired_credential` and `redeem_pairing_code` take no actor, as plan section 24a says)".
- spec AC-89 (spec.md:517): "and the paired credential's functions call it" becomes "and the paired credential's functions that take an actor call it (SPEC v0.39; `resolve_paired_credential` and `redeem_pairing_code` take no actor, plan section 24a)".
- ADR-016 point 4 (ADR-016:29): "the functions that take no actor (`pair_device`)" becomes "the functions that take no actor (`pair_device`; revision v0.30: `resolve_paired_credential` and `redeem_pairing_code`)", and the revision v0.27.5 list of the paired credential's functions keeps `approve_pairing` and `revoke_paired_credential` only.
- T-GOD03-02 (tasks.md:647): "the paired credential's four functions (`resolve_paired_credential`, `approve_pairing`, `redeem_pairing_code`, `revoke_paired_credential`; L6)" becomes "the paired credential's two functions that take an actor (`approve_pairing`, `revoke_paired_credential`; L6; tasks v0.44)".

### R9. The read functions of the paired credential (Q9)

The problem. Plan section 25 "Planned migrations" names `paired_credentials.sql` and `mcp_clients.sql` only (plan.md:699). T-CH01-02 names `app/src/app/connect/**`, `app/src/app/admin/**` and `app/tests/ui/credentials.test.ts` as its files (tasks.md:524). Migration 0163 revokes every privilege on `paired_credentials` and `pairing_authorizations` from `service_role`, so the person's list and S's list cannot read the table. The lane adds migration `0174_paired_credential_lists.sql` (number provisional) with read functions (`my_paired_credentials`, `paired_credentials_admin_view`, `paired_credential_id`, `pairing_code_matches`), and the schema snapshot (impl/ch01-note01-2026-12-13 at 802d9e524; sdd/records/ch01-02-04-deviations-2026-12-14.md; PRG-3589 of that branch). No function reads out a hash.

Options.
- A (recommended): plan section 25 names the migration, and T-CH01-02 names it and the snapshot in its files. Trade-off: none beyond two lines.
- B: no text change; the deviation annex stays the record. Consequence: ch01-read-migration-plan stays open, so the Gate 2 of SDD-CH-01 cannot pass until a later revision closes it, and plan section 25 does not list a migration that the package has.

Proposed text (A).
- plan section 25 "Planned migrations" (plan.md:699), at the end: "(plan v0.44, revision v0.30) `paired_credential_lists.sql` (the read functions of the person's list and of S's list, `my_paired_credentials` and `paired_credentials_admin_view`, and `paired_credential_id` and `pairing_code_matches`; 0163 revokes the table privileges from the service role, so the lists read through functions; no function returns a hash)."
- T-CH01-02 (tasks.md:524), Files: add "app/supabase/migrations/ (the read functions, plan section 25), app/supabase/schema.snapshot.sql".

### R10. A bearer revokes its own credential (Q10)

The problem. Spec section 2 row "Pair or revoke one's own CLI or MCP credential" says: "In the person's own signed-in browser session" (spec.md:89). REQ-CH-03 says that "the person and S each revoke it" and names the refusal order of `revoke_paired_credential` (spec.md:847). `cyberos logout` (T-CH01-04) must revoke the credential that it holds, and it has no browser session. The lane's reading (review M-4, the coordinator's reading): a bearer on `DELETE /connect/credentials/<id>` revokes only the credential that signs the request; for another credential, and for any service credential, the route answers 403 `channel:credential_not_self` before it asks the database. A browser session keeps the rules of migration 0173 (impl/ch01-note01-2026-12-13 at 802d9e524; PRG-3590 of that branch; the deviations annex, "Readings").

Is `channel:credential_not_self` a rule? At 802d9e524 it is not: `CHANNEL_RULE_CODES` in `channels.ts` lists only `approval_needs_session`, `paired_not_god` and `not_credential_party`. The route raises the code itself, and no `god_set_aside` call sees it. The reason that it is not a rule: it states what a bearer is, as `credential_wrong_route` does (a credential acts as itself only). A set-aside would let one credential revoke another, and the browser session already revokes any credential under the rules of `revoke_paired_credential`, which are settable. So nothing that a rule protects is lost.

Options.
- A (recommended): a bearer revokes only the credential that signs the request; every other revocation stays in the browser session. The text adds this and the code `channel:credential_not_self`, declared as a channel code that is not a rule, answered by the route. Trade-off: one more code, with no set-aside.
- B: as A, but the code is a rule code: the route asks `god_set_aside`, so an applied act of the bearer's person lets it revoke another credential. Trade-off: a code change (the route asks the database first), and a leaked credential of a GOD holder can revoke the person's other devices.
- C: revocation only in a browser session. `cyberos logout` then removes only the local copy, and the credential stays valid until it expires or the person revokes it on the screen. Trade-off: a copied credential stays usable after logout.

Proposed text (A).
- spec section 2 row (spec.md:89), the last cell: "In the person's own signed-in browser session; (SPEC v0.39) a credential may also revoke itself (the CLI's logout), and a bearer that names another credential is refused with `channel:credential_not_self`; the credential carries that person's rights only and never approves [D-068; REQ-CH-03]".
- spec REQ-CH-03 (spec.md:847), after the refusal order of `revoke_paired_credential`: "(SPEC v0.39, revision v0.30) A request signed by a paired credential revokes only that credential; for another credential, or with a service credential, the route refuses it with `channel:credential_not_self` (403) before it asks the database. The code is not a rule: like `credential_wrong_route`, it says what a credential is, so no GOD act sets it aside. A browser session keeps the order above."
- ADR-017 point 2 (ADR-017:14), after "`revoke_paired_credential` is the owner's or S's.": "(revision v0.30) A bearer revokes only the credential that signs the request (`channel:credential_not_self`, not a rule code)."

### R11. The rows of a former holder (Q11)

The problem. REQ-MERGE-06 says that a revocation row moves the holder from `[roles] god` to `[[roles.former]]` with `until` set to the time of that row, and that an end by non-renewal moves it with `until` set to the time of the review (spec.md:919). Plan section 31 "A GOD holder acting as Stephen" item 2 says: "A revocation row moves the holder from `[roles] god` to `[[roles.former]]` with `until` set to the time of that row, in the same pull request (a kept change)", and for the end by non-renewal: "moves the holder to `[[roles.former]]` with `until` set to the time of the review, in the same pull request" (plan.md:814). Neither says what happens to the earlier rows of the former holder that carry the label "<holder> for Stephen Cheng".

Review round 3 of T-MERGE01-19 found that `status.py --check` then fails those rows (M-2). Stephen decided to fix the code in that pull request (DEC-513, impl/merge01-19-2026-12-13): `holder_of` reads a `[[roles.former]]` entry with role god up to its `until`. Security review S-1 and S-2 then placed the rows by their position in the log. The coordinator decided the end by non-renewal: "a former holder with no god-revoke: row is placed by the commit that moved it into [[roles.former]] (6c05f5f5d, texts a17ed260c); git cannot place it: no row valid" (PRG-3592 of that branch, which resolves merge01-19-nonrenewal-revoke, owner Stephen). AGENTS.md line 85 of that branch states the rule, as commit 3e038c4ea wrote it. DEC-513 calls it an analyst reading P until a text sentence lands. Item: merge01-19-revoke-text (PRG-3582, PRG-3584 of that branch; due before the T-MERGE01-22 grant row).

The rule of AGENTS.md line 85 (3e038c4ea) has four points:
1. A row of a former holder stays valid only when it is dated up to the `until` of one of its `[[roles.former]]` entries, and it comes in the log before the end of its latest grant.
2. That end is the latest decision row of Stephen with `god-revoke:<login>` after the latest decision row with `god-grant:<login>`. For a progress row, this means a number no higher than the last progress row in the commit before the revocation's commit. When git cannot find that commit, no progress row of the former holder is valid. A row after that point fails, whatever time it states.
3. A former holder with no `god-revoke:` row after its latest `god-grant:` row (an end by non-renewal) is placed by a commit: the oldest commit after the commit of that grant row whose `sdd/sdd.toml` lists it in `[[roles.former]]` with role god and not in `[roles] god`. Its rows count only when their numbers are no higher than the last decision row and the last progress row in the commit before that one.
4. When git cannot find that commit, no row of the former holder is valid.

Options.
- A (recommended): state the four points as built, in REQ-MERGE-06 and plan section 31 item 2. This also confirms the coordinator's decision of PRG-3592 (impl/merge01-19-2026-12-13) that closed merge01-19-nonrenewal-revoke, whose owner is Stephen.
- B: a former holder's rows all fail after the end. Trade-off: each verdict and override that a holder recorded fails `status.py --check` after the holder's end, so the records fail CI.

Proposed text (A).
- spec REQ-MERGE-06 (spec.md:919), after the sentence on the end by non-renewal: "(SPEC v0.39, revision v0.30; DEC-513) A row of a former holder stays valid only when it is dated up to the `until` of one of its `[[roles.former]]` entries, and it comes in the log before the end of its latest grant. That end is the latest decision row of the approver with `god-revoke:<login>` after the latest decision row with `god-grant:<login>`; for a progress row, this means a number no higher than the last progress row in the commit before the revocation's commit, and when git cannot find that commit, no progress row of the former holder is valid. A row after that point fails, whatever time it states. A former holder with no `god-revoke:` row after its latest `god-grant:` row (an end by non-renewal) is placed by a commit: the oldest commit after the commit of that grant row whose `sdd/sdd.toml` lists it in `[[roles.former]]` with role god and not in `[roles] god`; its rows count only when their numbers are no higher than the last decision row and the last progress row in the commit before that one. When git cannot find that commit, no row of the former holder is valid."
- plan section 31 "A GOD holder acting as Stephen" item 2 (plan.md:814), after "with `until` set to the time of the review, in the same pull request (a kept change, so it needs Stephen's approval)": the same text, with "(plan v0.44, revision v0.30; DEC-513)".

### R12. A deleted finding comment (Q12)

The problem. Plan section 31 holder item 2 says that `review_evidence.py` passes a holder's dangerous pull request on "the latest issue comment of the pull request (not a review) by that login whose first line has the form `Independent agent review (not human) - head <40-hex SHA>: <n> high, <n> medium, <n> low`", when it "names the full head commit SHA and all three counts are 0". It adds: "A comment by another account, a comment not in that form, a short SHA, or a later comment of that form with a finding does not pass" (plan.md:814). Round 3 of T-MERGE01-19 (H-1) made an edited comment fail. One case stays: when a writer deletes a later comment with a finding, the earlier clean comment decides again. The REST API of issue comments shows no deletion (1efaee161, impl/merge01-19-2026-12-13; item merge01-19-comment-delete, PRG-3582 of that branch, owner analyst). By GitHub Docs (not read back here), the author of a comment and an account with write access to the repository can delete it. The baseline names the review risk R-71 (docs/product/baseline-v0.11.md:2373) and the self-amendment risk R-76 (:2378).

Options.
- A (recommended): the residual risk is named in plan section 31 "Residual risks of revision v0.29" (plan.md:822) and in the holder's item 2; the arrival list (C-41) and the monthly review already show the holder's pull requests. No code changes.
- B: the check also reads the pull request's timeline for a deleted comment of the agent account after the clean comment, and fails then. Trade-off: kit code changes; the GraphQL timeline has a "comment deleted" event (GitHub Docs, not read back here), but whether a token of the check can read it is not verified, so this option needs a probe first.

Proposed text (A).
- plan section 31 holder item 2 (plan.md:814), after "or a later comment of that form with a finding does not pass.": "(plan v0.44, revision v0.30) The check cannot see a deleted comment: if a later comment with a finding is deleted, the earlier clean comment decides again (R-71, R-76)."
- plan section 31 "Residual risks of revision v0.29" (plan.md:822), at the end: "(Revision v0.30) A deleted finding comment: the REST API of issue comments does not show a deletion. So the author of the comment or an account with write access can delete a later comment with a finding, and an earlier clean comment then passes the check (R-71, R-76)."

### R13. Ruleset 27135947 in the texts (Q13)

The problem. Organization ruleset 27135947 (`owners-only-workflow-changes`) has the target push on all repositories. It restricts the file paths `.github/workflows/**`, `.github/actions/**`, `.github/CODEOWNERS`, `CODEOWNERS` and `docs/CODEOWNERS`. Its bypass actor is Organization admin, with the mode "always" (PRG-3443, read-back from Stephen's terminal, readback-27135947-1140.txt). DEC-498 T16-Q6 = C adds `cyberskill-agent` as a bypass actor (item merge01-16-q6-bypass, open).

By GitHub Docs (an inference recorded in PRG-3444), a push ruleset blocks pushes only to a private or internal repository. Cyberos and `.github` are public, so today the ruleset does not stop the workflow pushes of T-MERGE01-18. If cyberos becomes private, it refuses the workflow pushes of every account that holds no bypass actor.

Since revision v0.29, C-37 (constitution.md:66), plan section 31 holder item 6 and its residual risks (plan.md:818, :822) and ADR-007 Decision 11 (ADR-007:43) name 27135947. They name it only as a ruleset with the Organization admin bypass actor that a holder must not use (R-74). No approved text says what it restricts or that it acts only on a private or internal repository. PRG-3444 says: "The next revision names 27135947 in plan section 31 item 4 and ADR-007 Decision 10, with that condition and risk" (item ruleset-27135947-texts, owner analyst).

Options.
- A (recommended): state what the ruleset restricts, its condition and its risk in plan section 31 "Required workflows" item 4 and ADR-007 Decision 10. The text names the bypass actors that the read-back shows; `cyberskill-agent` enters the text only after its own read-back (section 6). Trade-off: none beyond the text.
- B: no text change; the records keep it. Trade-off: the item stays open, and a reader of the approved texts does not see that a change to private visibility starts a block.

Proposed text (A).
- plan section 31 "Required workflows" item 4 (plan.md:801), at the end: "(plan v0.44, revision v0.30) Organization ruleset 27135947 (`owners-only-workflow-changes`, a push ruleset on all repositories) restricts changes to `.github/workflows/**`, `.github/actions/**`, `.github/CODEOWNERS`, `CODEOWNERS` and `docs/CODEOWNERS`, with the Organization admin role as a bypass actor, mode "always" (PRG-3443). By GitHub Docs a push ruleset acts only on a private or internal repository; cyberos and `.github` are public, so it acts on neither today (PRG-3444, an inference). If either becomes private, it refuses each push of those paths by an account that holds no bypass actor; a change of visibility then needs a decision row that names this effect."
- ADR-007 Decision 10 (ADR-007:41), at the end: "(revision v0.30) Organization ruleset 27135947 restricts the workflow and code-owner paths by push; it acts only while a repository is private or internal (plan section 31 "Required workflows" item 4)."

### R14. The rerun wording (Q14)

The problem. AGENTS.md line 76 and plan section 31 "The agent merge path" item 7 (plan.md:782) say that the agent re-runs each `review evidence` run of the head with `gh run rerun <id>` when the base moved. The workflow `review-evidence-rerun.yml` re-runs the runs by a REST call (`gh api -X POST repos/$GH_REPO/actions/runs/$id/rerun`). Plan section 31 "Required workflows" item 7 (plan.md:804) does not name the command. Item merge01-15-rerun-wording (PRG-3379) asks whether the texts must change. The two texts name two actors: the agent's own step uses `gh run rerun`, and the workflow uses the REST call. Both re-run the same runs by id. `gh run rerun` calls the same REST endpoint (GitHub CLI manual, not read back).

Options.
- A (recommended): no text change. A reading row closes the item: the agent's step and the workflow are two actors, and each text names its own actor's command.
- B: plan item 7 and AGENTS.md name the REST call too. Consequence: a change of AGENTS.md, which the T-MERGE01-19 to -21 lane holds now, so the change waits for that lane's merge; no change of behaviour.

Proposed text (A): none. Section 4 gives the reading row.

### R15. The files of T-ENT01-03 (Q15)

The problem. T-ENT01-03 asks for "the 30-day notice on the Modules tab and its email line" and "the endpoint's address as installation configuration" (tasks.md:566). Its Files are `app/src/app/api/v1/cron/entitlement/route.ts`, `app/src/app/admin/**`, `app/vercel.json` and `app/tests/api/cron_entitlement.test.ts`. The email notices are built in `app/src/domain/notices.ts`, and the installation configuration is read in `app/src/config/installation.ts` and asked for by the installer (`app/installer/**`). These paths are in the Files of other tasks: `app/installer/**` in T-ENT01-02 (the same package), `app/src/config/installation.ts` in T-DIST01-01 (SDD-DIST-01), and `app/src/domain/notices.ts` in T-DIST01-01 and later tasks. Only the Files of T-ENT01-03 lack them. The lane built the fetch switch, the fetch job, the Modules tab view and the 30-day notice on the tab, and read `ENTITLEMENT_ENDPOINT` as installation configuration; it did not build the email line or the installer's part (impl/ent01-2026-12-14, a2c8108e9; PRG-3582 of that branch, T-ENT01-03 in progress at ad6db2289). Item: ent01-03-files-conflict (PRG-3582, owner analyst, due before the Gate 2 of SDD-ENT-01).

Options.
- A (recommended): T-ENT01-03 names the three missing paths: `app/src/domain/notices.ts` (the email line), `app/src/config/installation.ts` and `app/installer/**` (the endpoint's address). The lane then builds the two parts. Trade-off: a wider task that shares files with T-ENT01-02 and T-DIST01-01, so the lane must not change their other behaviour.
- B: move the email line and the installer's part to a new task after T-ENT01-03. Trade-off: one more task and one more review before the Gate 2 of SDD-ENT-01.
- C: remove the two parts from the task text: the notice stays on the Modules tab only, and the operator sets the endpoint as an environment variable. Trade-off: S who does not open the Modules tab sees no notice before the entitlement ends (REQ-ENT-04: "From 30 days before the end, S sees a notice"); a person who reads only mail misses it.

Proposed text (A).
- T-ENT01-03 (tasks.md:566), Files: add "app/src/domain/notices.ts (the email line), app/src/config/installation.ts and app/installer/** (the endpoint's address as installation configuration; tasks v0.44, revision v0.30)".

### R16. A core writer of kind row trigger (Q16)

The problem. ADR-014 point 1 declares the core writers that may write a switchable module's record kinds while it is off, each with its kind: kind `function` (the database functions `end_admission` and the owner handover, and since revision v0.26.8 the function that turns a person's own email notices off) and kind `owner session` (the restore and the upgrade) (ADR-014:18). Point 4 says that the record trigger "accepts a core writer in one of two ways, by its kind" (ADR-014:21). ADR-018 point 5a says that, for a module that is not entitled, the guard and the record trigger let S's exports pass, "the export log's writer being a declared core writer for this case" (ADR-018:18).

The lane added a third kind, `row trigger` (impl/ent01-2026-12-14 at ad6db2289; `modules.ts` `CoreWriter`; migration `0174_entitlement.sql`, `module_write_allowed` and `exports_entitled_export`). While a module is not entitled, `module_write_allowed` lets an insert pass only into a table that a declared writer of kind `row trigger` guards, and that trigger keeps only S's rows. The reason: a writer of kind `function` marks the transaction, and `module_write_allowed` then passes every write of that transaction while the module is off or not entitled. So the export log's writer as a `function` would let other writes of the same transaction through. Item: ent01-row-trigger-writer (PRG-3595 of that branch, owner analyst, due before the Gate 2 of SDD-ENT-01).

Options.
- A (recommended): ADR-014 points 1 and 4 name the third kind, and ADR-018 point 5a names its writer. No code changes. Trade-off: one more kind in the declaration.
- B: the export log's writer is a writer of kind `function`, as the texts allow now. Code change. Trade-off: every write of the export's transaction passes while the module is not entitled.
- C: no core writer for the export log, so S's export after the end is refused. Trade-off: against ADR-018 point 5a, which lets S export a module that is not entitled.

Proposed text (A).
- ADR-014 point 1 (ADR-014:18), after the `owner session` writers: "(revision v0.30) and kind `row trigger`: a trigger function on a module's table that keeps only the rows it allows (ADR-018 point 5a)".
- ADR-014 point 4 (ADR-014:21): "in one of two ways, by its kind" becomes "in one of three ways, by its kind"; add: "(revision v0.30) A writer of kind `row trigger` passes only an insert, only into the table where that trigger is installed, and only while the module is not entitled; the trigger keeps only the rows it allows. It marks no transaction."
- ADR-018 point 5a (ADR-018:18), after "the export log's writer being a declared core writer for this case": "(revision v0.30) of kind `row trigger` (`exports_entitled_export`, ADR-014 point 4): only S's export entries are kept".

## 3. Changes to the approved subject (all after the answers; none made yet)

| File | Change | Items |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.39. REQ-UI-02, REQ-UI-03 (7), AC-92, AC-93; REQ-RUN-04, REQ-RUN-07, REQ-AGT-03; REQ-GOD-05, REQ-GOD-11 (spec.md:838, the declared exceptions and the used act), AC-89 (spec.md:517, the runner check and the paired credential's functions) and the SPEC v0.27 paragraph; section 2 row "Pair or revoke one's own CLI or MCP credential", REQ-CH-03; REQ-MERGE-06. One "Decided for SPEC v0.39" paragraph and one trace row for revision v0.30 | R1, R2, R4 to R8, R10, R11 |
| `sdd/plan/plan.md` | version 0.44 (derives from spec v0.39). section 6 rows 89 (plan.md:366, the runner check), 92 and 93; section 24a mechanism; section 25 planned migrations; section 31 "Required workflows" item 4; section 31 holder item 2 and the residual risks | R1, R2, R6 to R9, R11 to R13 |
| `sdd/tasks/tasks.md` | version 0.44. T-STATE02-02; T-RUN01-01 (and T-RUN01-03 if Q5b is C); T-GOD03-02; T-CH01-02 files; T-ENT01-03 files; the package row of v0.30 in section 1 | R2, R5, R7 to R9, R15 |
| `sdd/plan/adr/ADR-019-agent-account-inbox-runner.md` | status line; point 4; point 6; "GOD and these rules" | R3 to R6 |
| `sdd/plan/adr/ADR-017-access-channels.md` | status line; point 2; point 4 | R7, R10 |
| `sdd/plan/adr/ADR-016-god-record.md` | status line; point 4 (the functions that take no actor; the paired credential's operations) | R8 |
| `sdd/plan/adr/ADR-014-module-declaration-and-switch.md` | status line; points 1 and 4 | R16 |
| `sdd/plan/adr/ADR-018-entitlement.md` | status line; point 5a | R16 |
| `sdd/plan/adr/ADR-007-delivery-controls-and-evidence-custody.md` | status line; Decision 10 | R13 |

The constitution, the architecture, ADR-011 and the other ADRs do not change. The baseline does not change with the recommended answers. Q4 C, Q6 C, Q7 B and Q7 C each need a baseline delta (section 6).

Code changes with the recommended answers: Q5b A (the reader's exemption of a request, `_lib.ts`, in T-RUN01-01) and Q7 A (the `p_god_act` argument, in T-GOD03-02); Q15 A adds the lane's two unbuilt parts of T-ENT01-03. No other code.

## 4. Readings recorded and to record

The analyst recorded the readings of R1 and R2 on impl/state02-2026-12-13: PRG-3600 (resolves state02-override-qualifier; state02-requi02-clarify stays open for this revision) and PRG-3601 (resolves state02-storage-put-reading). The wording of R1 and R2 agrees with both rows, so no correction row is needed.

One reading row stays to record, on impl/first-wave, after Stephen answers Q14 with A:
- R14: "Reading (analyst): AGENTS.md line 76 and plan section 31 merge path item 7 name the agent's own command (`gh run rerun`); review-evidence-rerun.yml uses the same REST endpoint (GitHub CLI manual, not read back). Two actors, no conflict, no text change (revision v0.30 R14). resolves:merge01-15-rerun-wording".

## 5. Questions for Stephen

Each question has options, the trade-off of each and a recommendation. None is decided here. Section 2 gives the problem, the texts and the exact proposed text of each.

- Q1 (R1). The reason of an override-rule refusal. A (recommended): the bare rule id (`C-06-membership`) is its qualified form, as the reading PRG-3600 says; two sentences in the spec; no code change. B: a new qualifier such as `core:C-06-membership`; code and screen changes, and two forms of one rule. C: no text; state02-requi02-clarify stays open and the Gate 2 of SDD-STATE-02 waits.
- Q2 (R2). Requests outside the action hook. A (recommended): name the storage PUT of an upload and the no-script fallback form of sign-out (sign-out itself uses the hook); no code change. B: the storage PUT through the hook; no gain, storage reads no request id. C: remove the no-script fallback form; a browser with no script cannot sign out.
- Q3 (R3). The seven runner codes. A (recommended): ordinary rule codes, named in ADR-019, with the write refusals (three codes) and the claim refusals (five codes) named; no code change. B: `lease_lost` and `runner_spend_refused` are not rules; code changes and a longer never list. C: fewer codes; three causes share one sentence.
- Q4 (R4). The bound on a spending report. A (recommended): keep the bound (not above the daily cap, not while a cap is unset or the stop switch is set, not after a cap is reached), and confirm that it is a reading of baseline v0.9 proposal 8 ("its spending counts"), with no baseline delta. B: every report counts; one false report can pause all AI for the month. C: keep the bound with a baseline v0.12 delta.
- Q5a (R5). The spending report of a refused runner. A (recommended): as built at ee5acfc74: taken in every state, recorded and not counted while stopped, while a cap is unset or after a cap is reached; its answer gives the write refusal; no code change. B: count it while stopped; a stopped runner's credential still uses up its caps. C: refuse it at the reader in every refused state; S then does not see the spending after a stop or a cap.
- Q5b (R5). A request of a refused runner. A (recommended): the reader takes a spending request, and no other kind, while a cap or the shared budget is reached, not while stopped; a code change in the reader. B: any kind of request, also while stopped; a stopped runner can still fill the inbox. C: no exemption, as built; T-RUN01-03 changes, and a person raises the spending request for a runner at its cap.
- Q6 (R6). GOD acts and the runner's rules. This question settles run01-god-setaside, which PRG-3592 resolved before any text and PRG-3600 opened again. A (recommended): confirm the built design at ee5acfc74: nine declared operations, 13 call sites of `god_set_aside` (each refusal that holds, the spending bound included); the reader's check asks nothing, so a GOD act frees a refused runner by changing its state. The text names the check as a declared exception in AC-89 (spec.md:517), REQ-GOD-11 (spec.md:838, three declared exceptions) and plan row 89 (plan.md:366); no code change. B: the reader's check also asks `god_set_aside`, and the act routes pass it; a stolen credential with GOD can pass the stop switch. C: the runner's spending rules stay outside every GOD act; a baseline delta to D-082.
- Q7 (R7). The used act of `approve_god_act` and `create_direction_token`. A (recommended): the call names the act (`p_god_act`), which `use_god_act` uses once in the same transaction when it is applied, unused, the caller's, names the code and has the call's own subject. B: `create_direction_token` as a declared operation, and the session rule of `approve_god_act` on the never list; against REQ-GOD-11, and a baseline delta to D-082. C: both codes on the never list; a baseline delta to D-082.
- Q8 (R8). The paired credential's functions. A (recommended): only `approve_pairing` and `revoke_paired_credential` are declared operations; `resolve_paired_credential` and `redeem_pairing_code` take no actor, like `pair_device`; their answers `credential_invalid` and `remote_mcp_off` are channel codes that are not rules; their facts stay, and the rules that the codes carry (admission, a used or expired code, remote MCP) are reached by declared operations, not by a set-aside at the call. B: all four, with an actor argument on the two that have none; a change of the pairing design. C: a set-aside at the call by an act of the credential's person; a revoked person's credential could pass.
- Q9 (R9). The read functions of the paired credential. A (recommended): plan section 25 and T-CH01-02 name the migration and the snapshot. B: the deviation annex only; ch01-read-migration-plan stays open and blocks the Gate 2 of SDD-CH-01.
- Q10 (R10). A bearer and revocation. A (recommended): a credential revokes only itself; `channel:credential_not_self` for another, not a rule code, so no act sets it aside; other revocations stay in the browser session. B: the same code as a rule code; an applied act lets a credential revoke the person's other devices. C: browser session only; a copied credential stays valid after logout.
- Q11 (R11). The rows of a former holder. A (recommended): state the four points of AGENTS.md line 85 as 3e038c4ea wrote it (valid up to `until` and before the end of the latest grant; the end by the latest `god-revoke:` row, or by the move commit at a non-renewal; no row valid when git cannot find the commit). This confirms the coordinator's decision of PRG-3592 (impl/merge01-19-2026-12-13) that closed merge01-19-nonrenewal-revoke, whose owner is Stephen. B: all rows of a former holder fail; the records then fail CI.
- Q12 (R12). A deleted finding comment. A (recommended): a named residual risk in plan section 31; no code change. B: the check also reads the timeline for a deletion; kit code and a probe first.
- Q13 (R13). Ruleset 27135947. A (recommended): state what it restricts, its condition (private or internal only) and its risk in plan section 31 item 4 and ADR-007 Decision 10; `cyberskill-agent` enters the text after its read-back. B: no text; the item stays open.
- Q14 (R14). The rerun wording. A (recommended): no text change; a reading row closes the item. B: the texts name the REST call too; AGENTS.md waits for the T-MERGE01-19 to -21 lane.
- Q15 (R15). The files of T-ENT01-03. A (recommended): add `notices.ts`, `installation.ts` and the installer to its Files (they are in the Files of T-ENT01-02 and T-DIST01-01 already); the lane builds the email line and the installer's part. B: a new task for the two parts. C: remove the two parts from the task; S sees the notice only on the Modules tab.
- Q16 (R16). A core writer of kind row trigger. A (recommended): ADR-014 names the third kind and ADR-018 point 5a its writer; no code change. B: the export log's writer of kind `function`; other writes of the export's transaction pass while not entitled. C: no export after the end; against ADR-018 point 5a.

## 6. What text cannot settle

- Baseline deltas. Q4 C, Q6 C, Q7 B and Q7 C each need a baseline delta: Q4 C qualifies baseline v0.9 proposal 8, and Q6 C, Q7 B and Q7 C each narrow D-082. The recommended options need none.
- R4 touches a baseline clause. If Stephen reads "its spending counts" (baseline v0.9 proposal 8, REQ-RUN-04 (B)) word for word, option A is a logic conflict with the baseline. Then only Q4 = C (a baseline delta) or Q4 = B (a code change) settles it. This is the reason Q4 asks him to confirm the reading.
- R6. Whether option A agrees with D-082 ("every rule") is Stephen's reading. Under A, no act sets aside the reader's refusal of the agent account's writes; an act of another holder changes the runner's state. If he reads D-082 as requiring a set-aside at the reader, only Q6 = B settles it, with code.
- R12: whether the check can see a deleted comment is a fact of the GitHub API. Option B needs a probe with the check's own token before a text can promise it. The proposed text of option A states only what the REST API does not show.
- R13: the effect of ruleset 27135947 on a public repository is an inference from GitHub Docs (PRG-3444), not a read-back of a blocked push. The proposed text marks it as an inference. The bypass actor `cyberskill-agent` (DEC-498 T16-Q6 = C) is not in the proposed text; it enters a text only after its read-back (item merge01-16-q6-bypass).
- Lane rows. The lane rows that this manifest cites are on branches that are not pushed. Their ids change at merge. Each open item that this manifest closes has its opening row on its lane branch. The Gate 1 question names this manifest's commit, and the rows that close the lane items cite the merged ids.
- Code. Each recommended option keeps the code that the lanes built, except Q5b A (the reader's exemption of a request), Q7 A (a new argument on two functions, in T-GOD03-02) and Q15 A (the two unbuilt parts of T-ENT01-03). No text can stand in for that code.

## 7. Items reviewed and not included

Scope: the open items of the six packages of section 0, and the items that revision v0.29 carried over. `python3 sdd/tools/status.py` on 385de3667 lists the open items of impl/first-wave; the lane items are on their branches. These items are not included, by owner:

- revision-god-dev-mode (PRG-2878) and revision-god-journal-kind (PRG-2862), owner analyst. Section 0 of the v0.29 manifest says that both close at the Gate 1 of v0.29, and that Gate 1 is DEC-510. No row resolved them. The progress row of this branch resolves them, citing DEC-510. No text change.
- agt01-inbox-setaside (PRG-3162), owner analyst: Q32 A (DEC-507) settles it in SDD-GOD-03; it closes with the Gate 2 of SDD-GOD-03, as PRG-3566 says. No text change.
- rev029-baseline-proposals, owner analyst: DEC-512 resolves it on impl/merge01-19-2026-12-13, which is not merged.
- governed-paths-catalog-wording (PRG-3311), db1-10-views-flag (PRG-2907) and merge01-residual3-text (PRG-3010): their owner is the implementer or Stephen, so they are outside the analyst's scope here.
- dotgithub21-l4 (PRG-3400), owner analyst: a low of the `.github` repository's merged text, not of an approved text of this repository.

## 8. Path to governing and the build work after the answers (ordered, no dates; DEC-359)

1. Independent text review rounds of this manifest until none is open at any severity (DEC-408).
2. Stephen answers Q1 to Q16 (Q5 as Q5a and Q5b). A decision row records the answers.
3. The analyst writes the approved-text changes of section 3 under the answers (the next candidate), with independent review rounds to 0 high, 0 medium and 0 low.
4. The reading row of R14 on impl/first-wave (section 4).
5. The Gate 1 question names the package commit, the scope of section 0 and one-person mode with the overrides of DEC-283. Stephen's verdict row closes the items of section 1 that the answers settle.
6. Build: the reader's exemption of a request (if Q5b = A); the `p_god_act` argument of T-GOD03-02 (if Q7 = A); the email line and the installer's part of T-ENT01-03 (if Q15 = A); no other code.

## 9. Review history

Candidate 1 (2ad0141ba). Self-review by the analyst of each citation (file and line at 385de3667 for the approved texts; the lane branch and commit for the code), before any independent round.

Review round 1 of candidate 1 (75f1c18be): 2 high, 7 medium, 12 low. Candidate 2 fixes all of them. R5 and R6 state the built design at 8ed0ce58e (H-1, H-2); T-RUN01-05 is gone. R3 names the two refusal functions (M-1). R4 names run01-spend-bound-reading and the stop switch (M-2). R1 and R2 agree with PRG-3600 and PRG-3601 (M-3). R8 lists the actual refusals of the two functions, split into facts and rules (M-4). R10 says that `channel:credential_not_self` is not a rule, and why (M-5). R11 copies the four points of AGENTS.md line 85 (M-6, L-7). Q7 B is named as a baseline delta (M-7). The lows: the exact quotes of plan.md:814 in R11 and R12; the section 0 citation; the consequences in Q5 C, Q9 B and Q14 B; one name for each item; R13 and section 6 agree; the source note of R14; standing.md; the scope of section 7; shorter sentences in R4, R7 and R13; "three call sites of two kinds" in R2; and no note in a table row.

Candidate 2 also adds the coordinator's addendum: R15 (ent01-03-files-conflict), R16 (ent01-row-trigger-writer), run01-refused-runner-request in R5 (Q5b), and the reopening of run01-god-setaside in R6. Its lane facts are read at the committed heads named in derives_from.

Candidate 2, second commit. R3 to R6, Q3, Q5a, Q6 and section 6 are brought to impl/run01-2026-12-14 at ee5acfc74 (49bd2cd80, 1353d94b1, 2cb6afac7, c191dc155): the two refusal lists, 13 call sites of `god_set_aside` in 9 functions, the set-aside of the spending bound, the spending answer's write refusal, and the rows PRG-3599 to PRG-3601 that open run01-god-setaside again and open run01-refused-runner-request.

Review round 2 of candidate 2 (d11c0ff6a): 1 high, 2 medium, 13 low. Candidate 3 fixes all of them. Q6 A now carries the text that names the reader's runner check as a declared exception in AC-89, REQ-GOD-11 and plan row 89 (H-1). R8 says that `credential_invalid` and `remote_mcp_off` are channel codes that are not rules (M-1). R4 says that a report of more than the daily cap does not count at all (M-2). The lows: the 404 with no code; the function names in R3; the anchor of T-RUN01-01; 3e038c4ea for AGENTS.md line 85; the tasks that hold the paths of R15; PRG-3595 for R16 and the notices-off writer; PR #700; Q5b A limited to a spending request; one name for each item; the source note of the R14 row; the scope of section 7; shorter sentences in R3, R5 and R6; and the row of this branch that states the in-place correction of PRG-3582. The lane heads are those of derives_from.
