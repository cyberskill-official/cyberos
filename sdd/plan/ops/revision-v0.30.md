---
id: REV-SDD-030
title: Revision v0.30 - change manifest (the open text questions that the implementation lanes of SDD-STATE-02, SDD-RUN-01, SDD-GOD-03, SDD-CH-01 and SDD-MERGE-01 found)
date: 2026-12-14
status: candidate 1, for Gate 1 (not approved). Questions Q1 to Q14 of section 5 are open. No approved text is changed yet; section 3 gives the proposed changes and section 2 gives the exact proposed wording of each.
derives_from: the lane rows PRG-3589, PRG-3591 to PRG-3593 (impl/state02-2026-12-13); PRG-3584, PRG-3585, PRG-3587 (impl/run01-2026-12-14); the T-GOD03-02 commit c0b66e7f3 and god.ts of impl/god03-2026-12-13; PRG-3589, PRG-3590 and sdd/records/ch01-02-04-deviations-2026-12-14.md (impl/ch01-note01-2026-12-13); PRG-3582, PRG-3584, PRG-3592, DEC-513 (impl/merge01-19-2026-12-13); PRG-2838, PRG-3566 (ch01-session-setaside-mechanism); PRG-3444 (ruleset-27135947-texts); PRG-3379 (merge01-15-rerun-wording); spec v0.38, plan v0.43, tasks v0.43, ADR-016, ADR-017, ADR-019 (Gate 1 DEC-510); baseline v0.11 (DEC-509)
owner: Stephen Cheng (answers, Gate 1); Claude (analyst, draft)
branch: analyst/rev030-2026-12-14
---

# Revision v0.30 - the open text questions of the implementation lanes

This branch is made from origin/impl/first-wave at 385de3667 (the merge of PR #698). Its rows are provisional until the merge slot (DEC-178). The lane branches that this manifest cites are not pushed. Their PRG ids (PRG-3580 and later) overlap with each other and with the rows of this branch. Each lane takes its numbers at merge. So this manifest names a lane row by its lane branch and its id on that branch.

## 0. Id, versions and what governs until Gate 1

The id is REV-SDD-030 and the version is v0.30. This revision only states readings and closes gaps that the built code found. It adds no baseline decision, unless Stephen answers Q4, Q6 or Q7 with C (section 5). It does not change the constitution. The texts it would make are spec v0.39, plan v0.44 and tasks v0.44, with ADR-016, ADR-017 and ADR-019 amended. Constitution v0.16 (DEC-511) stays.

Until Stephen approves this package at Gate 1, nothing changes. Spec v0.38, plan v0.43, tasks v0.43 and the ADRs as revision v0.29 left them govern. The lanes keep their readings as P (the implementer's reading closest to the text, tasks section 37 and the lane rules), with the open items that their rows name.

Scope of the Gate 1: SDD-STATE-02, SDD-RUN-01, SDD-GOD-03, SDD-CH-01 and SDD-MERGE-01, as each item of section 2 names.

## 1. The items

| Item | Open items it closes | Package | Texts | Question | Recommended |
|---|---|---|---|---|---|
| R1. The reason of an override-rule refusal | state02-requi02-clarify, state02-override-qualifier | SDD-STATE-02 | spec REQ-UI-02, AC-92; plan row 92 | Q1 | A: the bare rule id is its qualified form |
| R2. Requests outside the shared action hook | (the reading of PRG-3593, impl/state02-2026-12-13) | SDD-STATE-02 | spec REQ-UI-03 (7), AC-93; plan row 93; T-STATE02-02 | Q2 | A: name the two exceptions |
| R3. The seven new agent codes of the runner | run01-runner-codes-text (codes part) | SDD-RUN-01 | ADR-019 points 4 and 6, "GOD and these rules" | Q3 | A: ordinary rule codes, all seven |
| R4. The bound on a spending report | run01-runner-codes-text (spending part) | SDD-RUN-01 | spec REQ-RUN-04; ADR-019 point 4 | Q4 | A: state the bound as a reading of the baseline |
| R5. The spending report while the runner is refused | run01-runner-codes-text (exemption part) | SDD-RUN-01 | spec REQ-RUN-07; ADR-019 point 4 | Q5 | A: the one write that the API takes in every state |
| R6. GOD acts and the runner's rules | run01-god-setaside | SDD-RUN-01 | spec REQ-AGT-03; ADR-019 "GOD and these rules"; tasks section 37 | Q6 | A: declared operations, a new task T-RUN01-05 |
| R7. How a used GOD act sets aside a code of the act path | ch01-session-setaside-mechanism (the part that stays open), god03-used-act-mechanism | SDD-GOD-03 | spec REQ-GOD-11, the SPEC v0.27 paragraph; ADR-017 point 4; plan section 24a | Q7 | A: the call names the act, `use_god_act` in the same transaction |
| R8. The paired credential's functions that take no actor | god03-pairing-ops-conflict | SDD-GOD-03 | plan section 24a; spec REQ-GOD-05; ADR-016 point 4; T-GOD03-02 | Q8 | A: two declared operations, two used acts |
| R9. The read functions of the paired credential | ch01-read-migration-plan | SDD-CH-01 | plan section 25; T-CH01-02 | Q9 | A: name the migration |
| R10. A bearer revokes its own credential | ch01-bearer-revoke | SDD-CH-01 | spec section 2 row "Pair or revoke one's own CLI or MCP credential", REQ-CH-03 | Q10 | A: only the credential that signs the request |
| R11. The rows of a former holder | merge01-19-revoke-text | SDD-MERGE-01 | spec REQ-MERGE-06; plan section 31 "A GOD holder acting as Stephen" item 2 | Q11 | A: state the rule of DEC-513 and PRG-3592 |
| R12. A deleted finding comment | merge01-19-comment-delete | SDD-MERGE-01 | plan section 31 holder item 2 and the residual risks; baseline R-71 | Q12 | A: a named residual risk |
| R13. Ruleset 27135947 in the texts | ruleset-27135947-texts | SDD-MERGE-01 | plan section 31 "Required workflows" item 4; ADR-007 Decision 10 | Q13 | A: state what it restricts and its condition |
| R14. The rerun wording | merge01-15-rerun-wording | SDD-MERGE-01 | plan section 31 "The agent merge path" item 7; AGENTS.md line 76 | Q14 | A: no text change, close by a reading |

Q1 to Q14 are independent of each other, except Q5, which reads with Q4. Section 6 lists what text cannot settle.

## 2. Each item

### R1. The reason of an override-rule refusal (Q1)

The problem. REQ-UI-02 says that every refusal of the API that carries a declared code answers "the qualified code" in `reason`, and it lists the qualifiers `core:`, `sdd:`, `team:`, `module:`, `god:` and a route's (spec.md:324). AC-92 says the same (spec.md:533). An override rule (`C-10`, `C-11`, `C-12`, `C-26`, `C-06-membership`; ADR-016:12, plan.md:651) carries no qualifier. The code answers its bare rule id, for example `C-06-membership` (impl/state02-2026-12-13, e77947f55; `app/src/domain/errors.ts`; `tests/api/refusal_reason.test.ts`). The lane read REQ-GOD-11 so: "codes declared before revision v0.26.5 keep their qualifier" (spec.md:838), and the override list is older than v0.26.5, so its codes keep their form, which has no qualifier. No text says this in the place that REQ-UI-02 and AC-92 are. Items: state02-override-qualifier (PRG-3589 of that branch, owner analyst, due before the Gate 2 of SDD-STATE-02, "a spec or ADR line names it") and state02-requi02-clarify (PRG-3592, due with the next revision).

Options.
- A (recommended): the bare rule id is the qualified form of an override rule. The text names it in REQ-UI-02 and AC-92. No code changes. The override ids stay as the records and the screens name them (`app/src/ui/refusal.tsx` keys them by the bare id). Trade-off: one form in `reason` that has no colon; a client that splits on the colon must accept it.
- B: a new qualifier, for example `core:C-06-membership`. Trade-off: code changes in `errors.ts`, the screens and the tests; the override records keep the bare id, so two forms of one rule exist.
- C: no text change; the reading stays P. Trade-off: the two items stay open, and the Gate 2 of SDD-STATE-02 waits for them.

Proposed text (A).
- spec REQ-UI-02 (spec.md:324), after "The module-off refusal answers `module:module_off`.": "(SPEC v0.39, revision v0.30) An override rule of the closed list of ADR-016 (`C-10`, `C-11`, `C-12`, `C-26` and `C-06-membership`) answers its bare rule id, for example `C-06-membership`. That is its qualified form: the list was declared before revision v0.26.5, so its codes keep their form (REQ-GOD-11)."
- spec AC-92 (spec.md:533): "qualified (`core:`, `sdd:`, `team:`, `module:`, `god:` or a route's qualifier; an override rule answers its bare rule id, SPEC v0.39)".
- plan row 92 (plan.md:387): "AC-92 on one refused route of each declaration (core, SDD, team, module, GOD and a job route), on an override-rule refusal (`C-06-membership`, its bare id; plan v0.44) and on a not-found answer".

Closes at this Gate 1: state02-override-qualifier and state02-requi02-clarify. Section 4 gives the reading row that records the lane's reading until then.

### R2. Requests outside the shared action hook (Q2)

The problem. REQ-UI-03 (7) says: "Every action of a screen that sends a request to the server uses the shared action hook with one request id for each intent" (spec.md:325). AC-93 says the same (spec.md:534). Plan row 93 names only the two key saves as exceptions (plan.md:388), and T-STATE02-02 names only them (tasks.md:600). The lane's test `tests/ui/action_intent.test.ts` (impl/state02-2026-12-13, round 2 M-3 and round 3 L-1; PRG-3593 of that branch) also passes three other requests by name:
- the PUT of an upload's bytes to the storage bucket's signed upload address, in `SubmitForm.tsx` and `IndependentReviewForm.tsx`. Spec section 7 item 1 says that "Uploads go directly to storage ... never through an application function body" (spec.md:227), and ADR-011 says that "uploads go to a signed upload address" (ADR-011:12). The application requests of an upload (the stage and the bind) use the hook. The upload address is the staged upload's own path, and a PUT there does not overwrite. So a retried PUT that storage answers with 409 counts as stored, and the bind measures the bytes (`putStored`).
- the sign-out form of `SignOut.tsx`, which posts only in a browser that does not run the script. With the script, sign-out sends its POST through the hook.

The lane reads "the server" of REQ-UI-03 (7) as the application, so the storage PUT is outside the rule. The sign-out fallback is not named in any text.

Options.
- A (recommended): the text names the two exceptions and why. No code changes. Trade-off: two more named exceptions in the rule.
- B: the storage PUT also goes through the hook (a request id on a storage call). Trade-off: storage does not read a request id, so the id gives no replay; the 409 rule gives the same result now.
- C: remove the sign-out fallback, so that sign-out needs the script. Trade-off: a person in a browser with no script cannot sign out.

Proposed text (A).
- spec REQ-UI-03 (7) (spec.md:325), after its first sentence: "(SPEC v0.39, revision v0.30) Two requests are outside this rule. The PUT of an upload's bytes goes to storage at the signed upload address and not to the application (section 7 item 1; ADR-011); the application requests of the upload (the stage and the bind) use the hook. The address is the staged upload's own path and a PUT there does not overwrite, so a retried PUT that storage answers with 409 counts as stored, and the bind measures the bytes. The sign-out form posts without the hook only in a browser that does not run the script; with the script, sign-out uses the hook."
- spec AC-93 (spec.md:534), after "uses the shared action hook with one request id for each intent": "(the two requests of REQ-UI-03 (7) excepted, SPEC v0.39)".
- plan row 93 (plan.md:388), after the two key saves: "; the PUT of an upload's bytes to its signed upload address (`SubmitForm.tsx`, `IndependentReviewForm.tsx`), where a retried PUT answered 409 counts as stored, and the sign-out form's fallback without the script (`SignOut.tsx`), named (plan v0.44)".
- T-STATE02-02 (tasks.md:600), before "a test lists": "the storage PUT of an upload and the sign-out fallback stay outside the hook, named (tasks v0.44, REQ-UI-03 (7));".

Section 4 gives the reading row of PRG-3593.

### R3. The seven new agent codes of the runner (Q3)

The problem. ADR-019 point 6 lists the declared refusal codes of the agent account, the inbox and the runner (ADR-019:18): `runner_stopped` and `runner_cap_reached` are the only runner codes. The paragraph "GOD and these rules" lists the same codes as ordinary rule codes (ADR-019:20). T-RUN01-01 declared seven more `agent:` codes in `agents.ts` and in migration `0174_runners.sql` (impl/run01-2026-12-14, 763d3cb79 and 27257781a; PRG-3585 and PRG-3587 of that branch). Each code enforces a rule that a text states, but no text names the code:

| Code | Raised by | The rule it enforces |
|---|---|---|
| `runner_caps_unset` | `runner_refusal`, so the claim and each write | REQ-RUN-03, REQ-RUN-07 ("A run is refused while either cap is unset") |
| `runner_profile_not_enabled` | `runner_refusal` | REQ-RUN-07, ADR-019 point 4 (the profile is not enabled) |
| `runner_budget_reached` | `runner_refusal` | REQ-RUN-04 (reaching the shared budget pauses the runner) |
| `runner_limit_not_confirmed` | `set_runner` | REQ-RUN-04 (S confirms the provider's own limit before S enables a runner's profile) |
| `not_runner_manager` | `set_runner_stop`, `create_work_item`, `stop_work_item` | REQ-RUN-07 (S or the project's approver) |
| `lease_lost` | `report_work_item` | REQ-RUN-07 (the lease) |
| `runner_spend_refused` | `report_runner_spend` | R4 below |

`runner_refusal` gives one refusal in this order: `runner_stopped`, `runner_caps_unset`, `runner_profile_not_enabled`, `runner_cap_reached`, `runner_budget_reached`; `may_runner_write` is true when it gives none. All seven codes are in `god_rule_texts()`, so they are settable rule codes, but no guard asks `god_set_aside` for them (R6).

Options.
- A (recommended): name the seven codes in ADR-019 point 6 and in "GOD and these rules" as ordinary rule codes, and name the order of `runner_refusal` in point 4. No code changes.
- B: as A, but `lease_lost` and `runner_spend_refused` go on the second list of REQ-GOD-11 (codes that are not a rule). Trade-off: code changes; and baseline v0.11 D-082 lets a GOD act set aside every rule, so the list of codes that no act sets aside grows.
- C: fewer codes (for example, `runner_caps_unset` and `runner_budget_reached` answered as `runner_cap_reached`). Trade-off: code changes, and S sees one sentence for three causes with three different remedies.

Proposed text (A).
- ADR-019 point 4 (ADR-019:16), after "`may_runner_write` reads the same three.": "(revision v0.30) `runner_refusal(runner)` is the one derived refusal of a runner, in this order: `runner_stopped`, `runner_caps_unset`, `runner_profile_not_enabled`, `runner_cap_reached`, `runner_budget_reached`; `may_runner_write` is true when it gives none. `set_runner` refuses a profile without S's confirmation of the provider's own limit (`runner_limit_not_confirmed`, REQ-RUN-04). `set_runner_stop`, `create_work_item` and `stop_work_item` refuse a person who is neither S nor the approver of a project where the runner's agent account is a current member (`not_runner_manager`). `report_work_item` refuses a work item that the runner no longer holds (`lease_lost`)."
- ADR-019 point 6 (ADR-019:18), after "revision v0.27.6, DEC-468: `account_not_current`": "; revision v0.30: `runner_caps_unset`, `runner_profile_not_enabled`, `runner_budget_reached`, `runner_limit_not_confirmed`, `not_runner_manager`, `lease_lost`, `runner_spend_refused`".
- ADR-019 "GOD and these rules" (ADR-019:20), after "(revision v0.27.6) `account_not_current`": "and (revision v0.30) the seven runner codes of point 6".
- ADR-019 status line: "point 4, point 6 and the paragraph "GOD and these rules" amended in revision v0.30".

### R4. The bound on a spending report (Q4)

The problem. REQ-RUN-04 (B) says: "Its spending counts against the runner's caps and against the organization's shared AI budget" (spec.md:904). Baseline v0.9 proposal 8 says the same (docs/product/baseline-v0.11.md:1776). After the security review of T-RUN01-01, `report_runner_spend` counts a report only within a bound (impl/run01-2026-12-14, 27257781a; PRG-3587 of that branch): a report above the runner's daily cap does not count; while a cap is not set, or after a cap of the runner is reached, no report counts. Such a report is refused with `agent:runner_spend_refused` (403), recorded in the new append-only table `runner_spend_refused` and shown to S on the runner screens. The reason: a refused, stolen or faulty runner credential can otherwise report up to 100000 USD in one call. Each `runner_spend` row is append-only, so S cannot remove a false report, and the shared budget, the other runners and discovery's AI stay paused until the month ends. With the bound, the counted spending of a runner on one day is less than its daily cap plus the allowance plus one report (at most the daily cap). The cost: real spending after a cap is reached (for example the report after a model call that was in flight) does not count against the shared budget. The provider's own limit on the key (REQ-RUN-04, P) still bounds what the runner really spends.

Options.
- A (recommended): keep the bound, and state it as the reading of "its spending counts": the spending that the runner reports within the bound counts; a report outside it is recorded and shown, and does not count. Stephen confirms at this Gate 1 that this is a reading of baseline v0.9 proposal 8 and needs no baseline delta.
- B: every report counts, as the clause reads word for word. Code changes (remove the bound and the table). Trade-off: one false report can pause every runner and discovery's AI for the rest of the month, and only a GOD act can remove the row.
- C: keep the bound and add a baseline delta (v0.12) that qualifies proposal 8. Trade-off: a baseline acceptance before this Gate 1, for one sentence.

Proposed text (A).
- spec REQ-RUN-04 (spec.md:904), after "as R-64 states.": "(P; SPEC v0.39, revision v0.30) Its spending is what it reports within a bound. One report counts up to the runner's daily cap. While a cap is not set, or after a cap of the runner is reached, no report counts. Such a report is refused with `runner_spend_refused`, recorded and shown to S on the runner screens, so that a refused, stolen or faulty runner credential cannot use up the shared budget of the others. What the runner spends beyond the counted spending stays within the provider's own limit on its key."
- ADR-019 point 4 (ADR-019:16), after "plus any allowance a granted spending request added for that day or month": "(revision v0.30) A report counts within the bound of spec REQ-RUN-04; a report outside it is refused with `runner_spend_refused` and recorded in `runner_spend_refused (runner_id, at, usd, work_item_id, cause)`, append-only, which the runner screens show to S."

### R5. The spending report while the runner is refused (Q5)

The problem. ADR-019 point 4 says: "`may_runner_write(runner)` is the one function the API calls before any write by a runner's agent account: false while the stop switch is set or a cap is reached" (ADR-019:16). REQ-RUN-07 says: "while it is set the API refuses the runner's writes. While a cap is reached the API refuses its claims and writes" (spec.md:907). The lane's request reader exempts one write from that check: `POST /api/v1/runners/me/spend` (`RUNNER_CHECK_EXEMPT` in `app/src/app/api/_lib.ts`, impl/run01-2026-12-14). The exemption holds in every state of the runner, the stopped state included. `report_runner_spend` itself checks the caps (R4) but not the stop switch, so a report within the bound counts also while the runner is stopped. The reason: a report records money already spent, and its answer carries the refusal, so the runner stops before its next model call. A lost report would let the counted spending fall below the real spending.

Options.
- A (recommended): the text names the exemption: the spending report is the one write that the API takes in every state of a runner, the stopped state included; its answer carries the runner's refusal. No code changes.
- B: the API refuses the report while the stop switch is set, and takes it only while the runner is refused for a cap or the budget. Code changes in `_lib.ts`. Trade-off: the report after a model call that was in flight when S set the stop is lost, so the caps and the shared budget count less than was spent.
- C: refuse the report in every refused state, as point 4 reads word for word. Trade-off: as B, and the report that reaches a cap is the last one that counts, so a runner at its cap reports nothing more.

Proposed text (A).
- ADR-019 point 4 (ADR-019:16), after "false while the stop switch is set or a cap is reached.": "(revision v0.30) One write is exempt: the runner's spending report (`report_runner_spend`, `POST /api/v1/runners/me/spend`). The API takes it in every state of the runner, the stopped state included, because it records money already spent; it counts within the bound of spec REQ-RUN-04, and its answer carries the runner's refusal."
- spec REQ-RUN-07 (spec.md:907), after "while it is set the API refuses the runner's writes.": "(SPEC v0.39) The spending report of REQ-RUN-04 is the one write that the API takes also then, and its answer carries the refusal."

### R6. GOD acts and the runner's rules (Q6)

The problem. REQ-AGT-03 says that, after a grant of GOD to an agent account, "the rules of this section are then rules a GOD act may set aside like any other, with its statement and its entry, the entitlement excepted" (spec.md:893). Baseline v0.11 D-082 lets a GOD act set aside every rule. The lane declares the runner's functions outside the act's operations (`GOD_OUTSIDE_OPERATIONS.runner` in `god.ts`, impl/run01-2026-12-14), so no GOD act runs them and their guards do not call `god_set_aside` (PRG-3584 of that branch, item run01-god-setaside, owner analyst, due before the Gate 2 of SDD-RUN-01). For the inbox, the same gap had an interim text (SPEC v0.32: "Until a revision settles agt01-inbox-setaside, no GOD act sets aside a refusal of the approval inbox's functions") and then a settlement (Q32 A, DEC-507: the inbox's functions became declared operations in SDD-GOD-03). No text says either for the runner.

Note on spending. In this repository a holder asks Stephen first before spending (D-081). A GOD act that sets aside a cap or the shared budget lets a runner spend more. In the product, a customer's S approves each act with its statement (REQ-GOD-04). So A below adds no spending path in this repository without Stephen.

Options.
- A (recommended): settle it as Q32 A settled the inbox. The runner's functions that a person calls (`set_runner`, `set_runner_stop`, `clear_runner_stop`, `create_work_item`, `stop_work_item`) become declared operations of the act, and their guards ask `god_set_aside` for their rule codes. The runner's own calls (`claim_work_item`, `heartbeat_runner`, `report_work_item`, `report_runner_spend`) and the reader's check (`runner_write_check`) ask `god_set_aside` through a used act of the agent account, as the claim of a queued job does (REQ-GOD-11). A new task T-RUN01-05 builds it after T-GOD03-02 merges. Trade-off: one more task before the Gate 2 of SDD-RUN-01.
- B: the interim text only, as SPEC v0.32 did for the inbox: until a revision settles run01-god-setaside, no GOD act sets aside a refusal of the runner's functions. The item moves to the Gate 2 of a later package, and the Gate 2 question of SDD-RUN-01 names the gap. Trade-off: a known gap against D-082 at the Gate 2 of SDD-RUN-01.
- C: the runner's spending rules (the caps, the budget, the limit confirmation and the spending bound) stay outside every GOD act, and only the other runner rules become settable. Trade-off: a baseline delta to D-082 and REQ-AGT-03.

Proposed text (A).
- spec REQ-AGT-03 (spec.md:893), after the SPEC v0.38 sentence on the inbox: "(SPEC v0.39, revision v0.30) The runner's functions are settled the same way: the functions that a person calls become declared operations of the act, and the runner's own calls and the request reader's runner check ask the set-aside function through a used act of the agent account (T-RUN01-05)."
- ADR-019 "GOD and these rules" (ADR-019:20), at its end: "(revision v0.30; run01-god-setaside) `set_runner`, `set_runner_stop`, `clear_runner_stop`, `create_work_item` and `stop_work_item` become declared operations of the act, and their guards ask `god_set_aside`. `claim_work_item`, `heartbeat_runner`, `report_work_item`, `report_runner_spend` and `runner_write_check` take no act through `god_run_operation`; each asks `god_set_aside` for its own codes after `use_god_act` uses an applied act of the agent account once, in the same transaction, as the claim of a queued job does (spec REQ-GOD-11)."
- tasks section 37 (tasks.md:545), a new row: "| T-RUN01-05 | (tasks v0.44, revision v0.30) GOD acts and the runner's rules, as ADR-019 "GOD and these rules" says: the five functions that a person calls become declared operations whose guards ask `god_set_aside`; the runner's own calls and `runner_write_check` use an applied act of the agent account once and then ask `god_set_aside`; each code settable with an act and refused without one | T-RUN01-01, T-GOD03-02 | plan section 6 row 89 (the runner's codes) | QA -> A (the Judge cell in the arrow form of the other rows) | app/supabase/migrations/, app/src/domain/god.ts, app/tests/god_declaration.test.ts, app/tests/api/runners.test.ts |", and the phase close names T-RUN01-01 to -05.

### R7. How a used GOD act sets aside a code of the act path (Q7)

The problem. Three codes of the act path are settable only by "a used GOD act": `channel:approval_needs_session` of `approve_god_act` and of `create_direction_token` (REQ-GOD-11, spec.md:838; REQ-CH-06, spec.md:850; ADR-017 point 4, ADR-017:16), and the 90-day limit when a direction token is made, `god:direction_expiry_too_far` (plan section 24a, plan.md:677: "`create_direction_token` stays outside the act's operations and asks `god_set_aside` for that code only, as a used GOD act, like the guards of `approval_needs_session`"). ADR-017 point 4 says that "the bearer then uses that applied act once in its own transaction, as ADR-016 point 1a's used act". The SPEC v0.27 paragraph says: "The way such an act names these functions is open for SDD-CH-01" (spec.md:597). Plan section 24a says that SDD-GOD-03 settles ch01-session-setaside-mechanism, but its mechanism covers the functions that became declared operations (`revoke_direction_token` among them), not these two. So no text says how a call of `approve_god_act` or `create_direction_token` names the act, which act it may use, or how `god_set_aside` sees it. The god03 lane builds neither set-aside: "Only a used GOD act sets either aside, and no act is used here yet (ch01-session-setaside-mechanism names how; T-GOD03-02 reports it open)" (`app/src/domain/god.ts`, impl/god03-2026-12-13). So both codes are refused today with or without an act. Items: ch01-session-setaside-mechanism (PRG-2838, PRG-3566, owner analyst, due with the Gate 2 of SDD-GOD-03), and god03-used-act-mechanism (the coordinator's name for the same gap; no row opens it).

Options.
- A (recommended): the call names the act. `approve_god_act` and `create_direction_token` take an optional argument `p_god_act`. When the guard would refuse with one of the two codes and the argument is given, the function calls `use_god_act(p_god_act)` in its own transaction. `use_god_act` uses the act only when it is applied and unused, its holder is the caller, it names that code among its rule codes, and its subject is the call's own subject: for `approve_god_act` the act to approve (its id and statement digest), for `create_direction_token` the token's person, operation and expiry. The used act then counts as an act applying in the current transaction, so `god_set_aside` returns true for that code once. The act itself is approved in a browser session (REQ-GOD-04, REQ-CH-06). Trade-off: one more argument on two functions of the act path, and two more subject forms.
- B: `create_direction_token` becomes a declared operation that an act runs through `god_run_operation`, and `approve_god_act` keeps `approval_needs_session` with no set-aside (the code moves to the never list). Trade-off: the act path then runs one of its own functions as an operation, which REQ-GOD-11 forbids for the act functions ("an act that set one aside would decide its own proposal, approval or use"), and the never list grows, against D-082.
- C: both codes go on the never list. Trade-off: a baseline delta to D-082 (the 90-day limit at creation is settable under it), and spec REQ-CH-06 and the SPEC v0.27 paragraph change.

Proposed text (A).
- spec REQ-GOD-11 (spec.md:838), after "(`create_direction_token` asks the set-aside function for the 90-day code only, as a used GOD act, P)": "(SPEC v0.39, revision v0.30) A used GOD act of the act path is named by the call: `approve_god_act` and `create_direction_token` take the act as an argument, and use it once, by `use_god_act`, in their own transaction, only when it is applied and unused, its holder is the caller, it names the code, and its subject is the call's own subject (for `approve_god_act` the act to approve, by its id and statement digest; for `create_direction_token` the token's person, operation and expiry). Then the set-aside function returns true for that code once."
- spec, the SPEC v0.27 paragraph (spec.md:597): after "The way such an act names these functions is open for SDD-CH-01.": "SPEC v0.39 (revision v0.30) states it in REQ-GOD-11."
- ADR-017 point 4 (ADR-017:16), after "as ADR-016 point 1a's used act": "(revision v0.30) For `approve_god_act` and `create_direction_token`, the call names the act (`p_god_act`), and the function uses it as spec REQ-GOD-11 says."
- plan section 24a (plan.md:677), replace "This settles items agt01-inbox-setaside and ch01-session-setaside-mechanism (Q32 A, DEC-507)." with "This settles item agt01-inbox-setaside and the part of item ch01-session-setaside-mechanism that the declared operations cover (Q32 A, DEC-507); revision v0.30 settles its other part, the used act of `approve_god_act` and `create_direction_token` (spec REQ-GOD-11)."
- tasks section 43, T-GOD03-02 (tasks.md:647), at its end: "(tasks v0.44, revision v0.30) `approve_god_act` and `create_direction_token` take `p_god_act` and use it as spec REQ-GOD-11 says; a test sets aside each of the two codes with a used act and is refused with an act of another subject, holder or code."

### R8. The paired credential's functions that take no actor (Q8)

The problem. Plan section 24a lists `resolve_paired_credential`, `approve_pairing`, `redeem_pairing_code` and `revoke_paired_credential` as declared operations of the act (plan.md:677). REQ-GOD-05 (spec.md:832), ADR-016 point 4 (ADR-016:29) and T-GOD03-02 (tasks.md:647) say the same. But `resolve_paired_credential` (the request reader's check of a presented credential) and `redeem_pairing_code` (the exchange of the single-use code and the verifier for a credential; ADR-017 point 2, ADR-017:14) take no actor: they run before any person is known. `god_run_operation` runs an operation as the act's holder, so an act cannot run either one in a useful way. REQ-GOD-11 keeps the older exception for them: pairing a device is set aside "by using an applied act once ... every refusal pairing a device raises by the act its code was created under, since pairing takes no actor" (spec.md:838). The god03 lane made only `approve_pairing` and `revoke_paired_credential` declared operations (impl/god03-2026-12-13, c0b66e7f3). Item god03-pairing-ops-conflict (the coordinator's name; no row opens it).

Options.
- A (recommended): two declared operations (`approve_pairing`, `revoke_paired_credential`). `resolve_paired_credential` and `redeem_pairing_code` stay outside the operations; their refusals are set aside by the used act of REQ-GOD-11 (the act under which the code was created), as today. No code changes beyond what the lane built.
- B: all four become operations, and the two with no actor get an actor argument. Trade-off: the reader and the token endpoint would need a person before one is known, which changes the pairing design of ADR-017 point 2.

Proposed text (A).
- plan section 24a (plan.md:677): "the guards ... of the paired credential's four functions" becomes "the guards ... of `approve_pairing` and `revoke_paired_credential`"; in the list of declared operations, remove `resolve_paired_credential` and `redeem_pairing_code`; add: "(plan v0.44, revision v0.30) `resolve_paired_credential` and `redeem_pairing_code` take no actor, so no act runs them; their refusals are set aside by the used act of spec REQ-GOD-11, as before."
- spec REQ-GOD-05 (spec.md:832): "the paired credential's functions (`resolve_paired_credential`, `approve_pairing`, `redeem_pairing_code` and `revoke_paired_credential`; T-CH01-01)" becomes "the paired credential's functions that take an actor (`approve_pairing` and `revoke_paired_credential`; T-CH01-01; SPEC v0.39: `resolve_paired_credential` and `redeem_pairing_code` take no actor and keep the used act of REQ-GOD-11)".
- ADR-016 point 4 (ADR-016:29) and T-GOD03-02 (tasks.md:647): the same change of the list.

### R9. The read functions of the paired credential (Q9)

The problem. Plan section 25 "Planned migrations" names `paired_credentials.sql` and `mcp_clients.sql` only (plan.md:699). T-CH01-02 names `app/src/app/connect/**`, `app/src/app/admin/**` and `app/tests/ui/credentials.test.ts` as its files (tasks.md:524). Migration 0163 revokes every privilege on `paired_credentials` and `pairing_authorizations` from `service_role`, so the person's list and S's list cannot read the table. The lane adds migration `0174_paired_credential_lists.sql` (number provisional) with read functions (`my_paired_credentials`, `paired_credentials_admin_view`, `paired_credential_id`, `pairing_code_matches`), and the schema snapshot (impl/ch01-note01-2026-12-13; sdd/records/ch01-02-04-deviations-2026-12-14.md; PRG-3589 of that branch). No function reads out a hash.

Options.
- A (recommended): plan section 25 names the migration, and T-CH01-02 names it and the snapshot in its files. Trade-off: none beyond two lines.
- B: no text change; the deviation annex stays the record. Trade-off: the item stays open to the Gate 2 of SDD-CH-01, and plan section 25 does not list a migration that the package has.

Proposed text (A).
- plan section 25 "Planned migrations" (plan.md:699), at the end: "(plan v0.44, revision v0.30) `paired_credential_lists.sql` (the read functions of the person's list and of S's list, `my_paired_credentials` and `paired_credentials_admin_view`, and `paired_credential_id` and `pairing_code_matches`; 0163 revokes the table privileges from the service role, so the lists read through functions; no function returns a hash)."
- T-CH01-02 (tasks.md:524), Files: add "app/supabase/migrations/ (the read functions, plan section 25), app/supabase/schema.snapshot.sql".

### R10. A bearer revokes its own credential (Q10)

The problem. Spec section 2 row "Pair or revoke one's own CLI or MCP credential" says: "In the person's own signed-in browser session" (spec.md:89). REQ-CH-03 says that "the person and S each revoke it" and names the refusal order of `revoke_paired_credential` (spec.md:847). `cyberos logout` (T-CH01-04) must revoke the credential that it holds, and it has no browser session. The lane's reading (review M-4, the coordinator's reading): a bearer on `DELETE /connect/credentials/<id>` revokes only the credential that signs the request; for another credential it gets 403 `channel:credential_not_self`. A browser session keeps the rules of migration 0173 (impl/ch01-note01-2026-12-13; PRG-3590 of that branch; the deviations annex, "Readings").

Options.
- A (recommended): a bearer revokes only the credential that signs the request; every other revocation stays in the browser session. The text adds this and the new code `channel:credential_not_self`. Trade-off: one more refusal code.
- B: revocation only in a browser session. `cyberos logout` then removes only the local copy, and the credential stays valid until it expires or the person revokes it on the screen. Trade-off: a copied credential stays usable after logout.
- C: a bearer revokes any credential of its own person. Trade-off: a leaked credential can revoke the person's other devices.

Proposed text (A).
- spec section 2 row (spec.md:89), the last cell: "In the person's own signed-in browser session; (SPEC v0.39) a credential may also revoke itself (the CLI's logout), and a bearer that names another credential is refused with `channel:credential_not_self`; the credential carries that person's rights only and never approves [D-068; REQ-CH-03]".
- spec REQ-CH-03 (spec.md:847), after the refusal order of `revoke_paired_credential`: "(SPEC v0.39, revision v0.30) A request signed by a paired credential revokes only that credential; for another credential it is refused with the rule code `channel:credential_not_self` (403). A browser session keeps the order above."
- ADR-017 point 2 (ADR-017:14), after "`revoke_paired_credential` is the owner's or S's.": "(revision v0.30) A bearer revokes only the credential that signs the request (`channel:credential_not_self`)."

### R11. The rows of a former holder (Q11)

The problem. REQ-MERGE-06 says that a revocation row moves the holder from `[roles] god` to `[[roles.former]]` with `until` set to the time of that row, and that an end by non-renewal moves it with `until` set to the time of the review (spec.md:919). Plan section 31 "A GOD holder acting as Stephen" item 2 says the same (plan.md:814). Neither says what happens to the earlier rows of the former holder that carry the label "<holder> for Stephen Cheng". Review round 3 of T-MERGE01-19 found that `status.py --check` then fails those rows (M-2). Stephen decided to fix the code in that pull request (DEC-513, impl/merge01-19-2026-12-13): `holder_of` reads a `[[roles.former]]` entry with role god up to its `until`. Security review S-1 and S-2 then placed the rows by their position in the log. After the coordinator's decision of PRG-3592 (that branch), a former holder's row stays valid only when it is dated up to its `until` and comes in the log before the latest `god-revoke:<login>` row; a former holder that ended by non-renewal has no `god-revoke:` row and is placed by the commit that moved it into `[[roles.former]]` (6c05f5f5d, texts a17ed260c). A row dated after `until`, or a row whose time or `until` cannot be read, fails. DEC-513 calls this an analyst reading P until a text sentence lands. Item merge01-19-revoke-text (PRG-3582, PRG-3584 of that branch; due before the T-MERGE01-22 grant row).

Options.
- A (recommended): state the rule as built, in REQ-MERGE-06 and plan section 31 item 2.
- B: a former holder's rows all fail after the revocation. Trade-off: each verdict and override that a holder recorded fails `status.py --check` after the holder's end, so the records fail CI.

Proposed text (A).
- spec REQ-MERGE-06 (spec.md:919), after the sentence on the end by non-renewal: "(SPEC v0.39, revision v0.30; DEC-513) After its end, a row of a former holder labelled "for" the approver stays valid when it is dated up to the `until` of its `[[roles.former]]` entry and it comes in the log before the latest `god-revoke:<login>` row; for an end by non-renewal, which writes no `god-revoke:` row, before the commit that moved the holder into `[[roles.former]]`. A later row, or a row whose time or `until` cannot be read, fails (fail closed)."
- plan section 31 "A GOD holder acting as Stephen" item 2 (plan.md:814), after the same sentence: the same text, with "(plan v0.44, revision v0.30; DEC-513)".

### R12. A deleted finding comment (Q12)

The problem. Plan section 31 holder item 2 says that `review_evidence.py` passes a holder's dangerous pull request on the latest comment of the agent account's login in the form "Independent agent review (not human) - head <SHA>: 0 high, 0 medium, 0 low", and that "a later comment of that form with a finding does not pass" (plan.md:814). Round 3 of T-MERGE01-19 (H-1) made an edited comment fail. One case stays: when a writer deletes a later comment with a finding, the earlier clean comment decides again. The REST API of issue comments shows no deletion (1efaee161, impl/merge01-19-2026-12-13; item merge01-19-comment-delete, owner analyst). By GitHub Docs (not read back here), the author of a comment and an account with write access to the repository can delete it. The baseline names the review risk R-71 (docs/product/baseline-v0.11.md:2373) and the self-amendment risk R-76 (:2378).

Options.
- A (recommended): the residual risk is named in plan section 31 "Residual risks of revision v0.29" (plan.md:822) and in the holder's item 2; the arrival list (C-41) and the monthly review already show the holder's pull requests. No code changes.
- B: the check also reads the pull request's timeline for a deleted comment of the agent account after the clean comment, and fails then. Trade-off: kit code changes; the GraphQL timeline has a "comment deleted" event (GitHub Docs, not read back here), but whether a token of the check can read it is not verified, so this option needs a probe first.

Proposed text (A).
- plan section 31 holder item 2 (plan.md:814), after "or a later comment of that form with a finding does not pass.": "(plan v0.44, revision v0.30) The check cannot see a deleted comment: if a later comment with a finding is deleted, the earlier clean comment decides again (R-71, R-76)."
- plan section 31 "Residual risks of revision v0.29" (plan.md:822), at the end: "(Revision v0.30) A deleted finding comment: the REST API of issue comments does not show a deletion, so the author of the comment or an account with write access can delete a later comment with a finding, and an earlier clean comment then passes the check (R-71, R-76)."

### R13. Ruleset 27135947 in the texts (Q13)

The problem. Organization ruleset 27135947 (`owners-only-workflow-changes`) has the target push on all repositories, a file-path restriction on `.github/workflows/**`, `.github/actions/**`, `.github/CODEOWNERS`, `CODEOWNERS` and `docs/CODEOWNERS`, and the bypass actor Organization admin with the mode "always" (PRG-3443, read-back from Stephen's terminal, readback-27135947-1140.txt). DEC-498 T16-Q6 = C adds `cyberskill-agent` as a bypass actor (item merge01-16-q6-bypass, open). By GitHub Docs (an inference recorded in PRG-3444), a push ruleset blocks pushes only to a private or internal repository; cyberos and `.github` are public, so today it does not stop the workflow pushes of T-MERGE01-18. If cyberos becomes private, it refuses the workflow pushes of every account that holds no bypass actor. Since revision v0.29, C-37 (constitution.md:66), plan section 31 holder item 6 and its residual risks (plan.md:818, :822) and ADR-007 Decision 11 (ADR-007:43) name 27135947, but only as a ruleset with the Organization admin bypass actor that a holder must not use (R-74). No approved text says what it restricts or that it acts only on a private or internal repository (PRG-3444: "The next revision names 27135947 in plan section 31 item 4 and ADR-007 Decision 10, with that condition and risk"; item ruleset-27135947-texts, owner analyst).

Options.
- A (recommended): state what the ruleset restricts, its condition and its risk in plan section 31 "Required workflows" item 4 and ADR-007 Decision 10. Trade-off: none beyond the text.
- B: no text change; the records keep it. Trade-off: the item stays open, and a reader of the approved texts does not see that a change to private visibility starts a block.

Proposed text (A).
- plan section 31 "Required workflows" item 4 (plan.md:801), at the end: "(plan v0.44, revision v0.30) Organization ruleset 27135947 (`owners-only-workflow-changes`, a push ruleset on all repositories) restricts changes to `.github/workflows/**`, `.github/actions/**`, `.github/CODEOWNERS`, `CODEOWNERS` and `docs/CODEOWNERS`, with the Organization admin role as a bypass actor, mode "always" (PRG-3443), and `cyberskill-agent` once DEC-498 T16-Q6 = C is read back. By GitHub Docs a push ruleset acts only on a private or internal repository; cyberos and `.github` are public, so it acts on neither today (PRG-3444, an inference). If either becomes private, it refuses each push of those paths by an account that holds no bypass actor; a change of visibility then needs a decision row that names this effect."
- ADR-007 Decision 10 (ADR-007:41), at the end: "(revision v0.30) Organization ruleset 27135947 restricts the workflow and code-owner paths by push; it acts only while a repository is private or internal (plan section 31 "Required workflows" item 4)."

### R14. The rerun wording (Q14)

The problem. AGENTS.md line 76 and plan section 31 "The agent merge path" item 7 (plan.md:782) say that the agent re-runs each `review evidence` run of the head with `gh run rerun <id>` when the base moved. The workflow `review-evidence-rerun.yml` re-runs the runs by a REST call (`gh api -X POST repos/$GH_REPO/actions/runs/$id/rerun`; plan section 31 "Required workflows" item 7, plan.md:804, does not name the command). Item merge01-15-rerun-wording (PRG-3379) asks whether the texts must change. The two texts name two actors: the agent's own step uses `gh run rerun`, and the workflow uses the REST call. Both re-run the same runs by id; by the GitHub CLI manual (not read back here), `gh run rerun` calls the same REST endpoint.

Options.
- A (recommended): no text change. A reading row closes the item: the agent's step and the workflow are two actors, and each text names its own actor's command.
- B: plan item 7 and AGENTS.md name the REST call too. Trade-off: a change of AGENTS.md, which the T-MERGE01-19 to -21 lane holds now, for no change of behaviour.

Proposed text (A): none. Section 4 gives the reading row.

## 3. Changes to the approved subject (all after the answers; none made yet)

| File | Change | Items |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.39. REQ-UI-02, REQ-UI-03 (7), AC-92, AC-93; REQ-RUN-04, REQ-RUN-07, REQ-AGT-03; REQ-GOD-05, REQ-GOD-11 and the SPEC v0.27 paragraph; section 2 row "Pair or revoke one's own CLI or MCP credential", REQ-CH-03; REQ-MERGE-06. One "Decided for SPEC v0.39" paragraph and one trace row for revision v0.30 | R1, R2, R4 to R8, R10, R11 |
| `sdd/plan/plan.md` | version 0.44 (derives from spec v0.39). section 6 rows 92 and 93; section 24a mechanism; section 25 planned migrations; section 31 "Required workflows" item 4; section 31 holder item 2 and the residual risks | R1, R2, R7 to R9, R11 to R13 |
| `sdd/tasks/tasks.md` | version 0.44. T-STATE02-02; section 37 new row T-RUN01-05 and the phase close; T-GOD03-02; T-CH01-02 files; the package row of v0.30 in section 1 | R2, R6 to R9 |
| `sdd/plan/adr/ADR-019-agent-account-inbox-runner.md` | status line; point 4; point 6; "GOD and these rules" | R3 to R6 |
| `sdd/plan/adr/ADR-017-access-channels.md` | status line; point 2; point 4 | R7, R10 |
| `sdd/plan/adr/ADR-016-god-record.md` | status line; point 4 (the list of the paired credential's operations) | R8 |
| `sdd/plan/adr/ADR-007-delivery-controls-and-evidence-custody.md` | status line; Decision 10 | R13 |

The constitution, the architecture, ADR-011 and the other ADRs do not change. The baseline does not change, unless Q4, Q6 or Q7 is answered C.

## 4. Readings to record now (proposed rows, for the branch that holds the open items)

The pending items of R1, R2 and R14 are defined on lane branches that are not merged (R1, R2) or on impl/first-wave (R14). A reading row records the analyst's reading until the Gate 1 of this revision. Each row goes on the branch where its item is open, by an analyst session, or after that lane merges. The rows of this branch do not resolve lane items, because those items do not exist on its base.

- R1, on impl/state02-2026-12-13 or after its merge: "Reading (analyst): an override rule of the closed list of ADR-016 (C-10, C-11, C-12, C-26, C-06-membership) answers its bare rule id in `reason`. REQ-GOD-11 keeps the form of codes declared before v0.26.5, and the list is older. Revision v0.30 R1 states it in REQ-UI-02 and AC-92; state02-override-qualifier and state02-requi02-clarify close at its Gate 1".
- R2, the same branch: "Reading (analyst) of PRG-3593: the storage PUT of an upload goes to storage, not to the application, so it is outside REQ-UI-03 (7) (spec section 7 item 1, ADR-011); a retried PUT answered 409 counts as stored. The sign-out fallback without the script is outside it too. Revision v0.30 R2 names both".
- R14, on impl/first-wave: "Reading (analyst): AGENTS.md line 76 and plan section 31 merge path item 7 name the agent's own command (`gh run rerun`); review-evidence-rerun.yml uses the same REST endpoint. Two actors, no conflict, no text change (revision v0.30 R14). resolves:merge01-15-rerun-wording", after Stephen answers Q14 with A.

## 5. Questions for Stephen

Each question has options, the trade-off of each and a recommendation. None is decided here. Section 2 gives the problem, the texts and the exact proposed text of each.

- Q1 (R1). The reason of an override-rule refusal. A (recommended): the bare rule id (`C-06-membership`) is its qualified form; two sentences in the spec; no code change. B: a new qualifier such as `core:C-06-membership`; code and screen changes, and two forms of one rule. C: no text; the two items stay open and the Gate 2 of SDD-STATE-02 waits.
- Q2 (R2). Requests outside the action hook. A (recommended): name the storage PUT of an upload and the sign-out fallback as the two exceptions; no code change. B: the storage PUT through the hook; no gain, storage reads no request id. C: remove the sign-out fallback; a browser with no script cannot sign out.
- Q3 (R3). The seven runner codes. A (recommended): ordinary rule codes, named in ADR-019; no code change. B: `lease_lost` and `runner_spend_refused` are not rules; code changes and a longer never list. C: fewer codes; three causes share one sentence.
- Q4 (R4). The bound on a spending report. A (recommended): keep the bound, and confirm that it is a reading of baseline v0.9 proposal 8 ("its spending counts"), with no baseline delta. B: every report counts; one false report can pause all AI for the month. C: keep the bound with a baseline v0.12 delta.
- Q5 (R5). The spending report while the runner is refused. A (recommended): the API takes it in every state, the stopped state included; no code change. B: refuse it while stopped; a report in flight is lost. C: refuse it in every refused state.
- Q6 (R6). GOD acts and the runner's rules. A (recommended): the runner's functions follow the inbox (Q32 A): declared operations and used acts, a new task T-RUN01-05 before the Gate 2 of SDD-RUN-01. B: an interim text only; a known gap at that Gate 2. C: the spending rules of the runner stay outside every GOD act; a baseline delta to D-082.
- Q7 (R7). The used act of `approve_god_act` and `create_direction_token`. A (recommended): the call names the act (`p_god_act`), which `use_god_act` uses once in the same transaction when it is applied, unused, the caller's, names the code and has the call's own subject. B: `create_direction_token` as a declared operation, and the session rule of `approve_god_act` on the never list; against REQ-GOD-11 and D-082. C: both codes on the never list; a baseline delta.
- Q8 (R8). The paired credential's functions. A (recommended): only `approve_pairing` and `revoke_paired_credential` are declared operations; `resolve_paired_credential` and `redeem_pairing_code` keep the used act of REQ-GOD-11 (as the god03 lane built). B: all four, with an actor argument on the two that have none; a change of the pairing design.
- Q9 (R9). The read functions of the paired credential. A (recommended): plan section 25 and T-CH01-02 name the migration and the snapshot. B: the deviation annex only.
- Q10 (R10). A bearer and revocation. A (recommended): a credential revokes only itself (`channel:credential_not_self` for another); other revocations stay in the browser session. B: browser session only; a copied credential stays valid after logout. C: a credential revokes any credential of its person.
- Q11 (R11). The rows of a former holder. A (recommended): state the rule of DEC-513 and PRG-3592 (valid up to `until` and before the latest `god-revoke:` row, or before the move commit at a non-renewal; fail closed). B: all rows of a former holder fail; the records then fail CI.
- Q12 (R12). A deleted finding comment. A (recommended): a named residual risk in plan section 31; no code change. B: the check also reads the timeline for a deletion; kit code and a probe first.
- Q13 (R13). Ruleset 27135947. A (recommended): state what it restricts, its condition (private or internal only) and its risk in plan section 31 item 4 and ADR-007 Decision 10. B: no text; the item stays open.
- Q14 (R14). The rerun wording. A (recommended): no text change; a reading row closes the item. B: the texts name the REST call too.

## 6. What text cannot settle

- R4 touches a baseline clause. If Stephen reads "its spending counts" (baseline v0.9 proposal 8, REQ-RUN-04 (B)) word for word, option A is a logic conflict with the baseline, and only Q4 = C (a baseline delta) or Q4 = B (a code change) settles it. This is the reason Q4 asks him to confirm the reading.
- R6 option C and R7 option C each need a baseline delta to D-082. The recommended options do not.
- R12: whether the check can see a deleted comment is a fact of the GitHub API. Option B needs a probe with the check's own token before a text can promise it. The proposed text of option A states only what the REST API does not show.
- R13: the effect of ruleset 27135947 on a public repository is an inference from GitHub Docs (PRG-3444), not a read-back of a blocked push. The proposed text marks it as an inference. The bypass actor `cyberskill-agent` (DEC-498 T16-Q6 = C) enters the text only after its read-back (item merge01-16-q6-bypass).
- The lane rows that this manifest cites are on branches that are not pushed. Their ids change at merge. The Gate 1 question names this manifest's commit, and the rows that close the lane items cite the merged ids.
- Code. Each recommended option keeps the code that the lanes built, except R6 A (a new task T-RUN01-05) and R7 A (a new argument on two functions, in T-GOD03-02). No text can stand in for that code.

## 7. Items reviewed and not included

`python3 sdd/tools/status.py` on 385de3667 lists the open items. These analyst-owned items need no text change in this revision:

- revision-god-dev-mode (PRG-2878) and revision-god-journal-kind (PRG-2862). Section 0 of the v0.29 manifest says that both close at the Gate 1 of v0.29, and that Gate 1 is DEC-510. No row resolves them. The progress row of this branch resolves them, citing DEC-510.
- agt01-inbox-setaside (PRG-3162): Q32 A (DEC-507) settles it in SDD-GOD-03; it closes with the Gate 2 of SDD-GOD-03, as PRG-3566 says. No text change.
- rev029-baseline-proposals: DEC-512 resolves it on impl/merge01-19-2026-12-13, which is not merged.
- governed-paths-catalog-wording (PRG-3311), db1-10-views-flag (PRG-2907), merge01-residual3-text (PRG-3010): owned by the implementer or by Stephen, not by the analyst.
- dotgithub21-l4 (PRG-3400): a low of the `.github` repository's merged text, not of an approved text of this repository.

## 8. Path to governing and the build work after the answers (ordered, no dates; DEC-359)

1. Independent text review rounds of this manifest until none is open at any severity (DEC-408).
2. Stephen answers Q1 to Q14. A decision row records the answers.
3. The analyst writes the approved-text changes of section 3 under the answers (candidate 2 and later), with independent review rounds to 0 high, 0 medium and 0 low.
4. The reading rows of section 4, each on its branch.
5. The Gate 1 question names the package commit, the scope of section 0 and one-person mode with the overrides of DEC-283. Stephen's verdict row closes the items of section 1 that the answers settle.
6. Build: T-RUN01-05 (if Q6 = A), after T-GOD03-02 merges; the `p_god_act` argument of T-GOD03-02 (if Q7 = A); no other code.

## 9. Review history

Candidate 1 (this branch). Self-review by the analyst of each citation (file and line at 385de3667 for the approved texts; the lane branch and commit for the code), before any independent round.
