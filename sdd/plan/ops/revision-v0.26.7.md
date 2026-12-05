---
id: REV-SDD-026-7
title: Revision v0.26.7 - change manifest (the act functions' refusals never set aside, and the core's status-form codes in T-GOD02-04c)
date: 2026-12-06
status: candidate 1, drafted for the independent agent review and Gate 1; not approved
derives_from: DEC-399 (Stephen: a revision states that the act functions' and the direction token's refusals are never set aside); DEC-398 (Stephen: the core's status-form refusals with no declared code are coded in T-GOD02-04c); DEC-385; DEC-386; DEC-387; DEC-370 B3; spec REQ-GOD-05, REQ-GOD-11, AC-89; plan section 2 row "GOD over every rule", section 6 row 89, section 24; ADR-016 point 4; tasks rows T-GOD02-04b and T-GOD02-04c
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/record-god02-04b-answers-2026-12-06
---

# Revision v0.26.7 - the act functions' refusals never set aside, and the core's status-form codes in T-GOD02-04c

Building T-GOD02-04b raised two points the approved text (revision v0.26.5, DEC-385; revision v0.26.6, DEC-389 to DEC-397) does not settle.

First, the GOD act functions (`propose_god_act`, `approve_god_act`, `cancel_god_act`, `god_act_view`, `use_god_act`, `god_apply_act`, `god_run_operation`), `grant_god`, `revoke_god` and `create_direction_token` raise refusals that carry no code (-04b counted 15). REQ-GOD-11 and AC-89 need every refusal to carry a declared code, and AC-89 then requires every guard that refuses with a declared rule code to call `god_set_aside`, with only the job routes' gate and pairing a device excepted. These functions are declared outside `god_operations()` (REQ-GOD-05), so no act ever applies in their transaction and a call to `god_set_aside` there always answers no; and an act that could set aside a refusal of the act functions would decide its own proposal, approval or use. `create_direction_token` already wraps `core:not_admitted` and `core:not_owner` in `god_set_aside` to meet AC-89's literal text. Stephen answered that a revision states that these refusals are never set aside, covering the two wraps (DEC-399).

Second, the core's status-form refusals that carry no declared code (`remove_provider_key`'s `not_owner`; `end_admission`'s `not-admitted`, `approver` and `evidence-reviewer`; `save_provider_key`'s `member_keys_not_allowed`) are rules under REQ-GOD-11, and coding them changes the reason strings the routes answer. Stephen answered that T-GOD02-04c codes them and names the route and screen changes in its delivery (DEC-398). The three functions are the core's (the module declaration's core list: `end_admission` a declared core writer, `provider_keys` and `provider_key_events` the core's record kinds), while T-GOD02-04c's approved row patches the guards of SDD's list and names no domain, route or screen file, so the answer widens -04c's row and is stated here.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.26; REQ-GOD-05: after "raise `god:not_owner`, which no act sets aside;", the refusals that the act functions, `grant_god`, `revoke_god`, the subject digest's read and the direction token's function raise themselves are never set aside either, each carrying a `god:` code declared among the codes never set aside, none of these functions asking the set-aside function, a refusal an operation returns staying the operation's and the maintenance check staying its own; REQ-GOD-11: the set-aside function is called by none of those functions, whose own refusals take `god:` codes whatever declaration owns the function, and the declared codes include theirs; AC-89: those functions are excepted from "every guard that refuses with a declared rule code calls it", calling it not at all; section 16 line "Decided for SPEC v0.26" | DEC-399 |
| `sdd/plan/plan.md` | version 0.31 (derives from spec v0.26); section 2 row "GOD over every rule": no set-aside call in the act functions; section 6 row 89: the `god:` codes of those functions' own refusals never accepted, none of the functions calling `god_set_aside`; section 24's paragraph on `god_set_aside`: those functions excepted beside the two declared exceptions | DEC-399 |
| `sdd/plan/adr/ADR-016-god-record.md` | status and `derives_from` name revision v0.26.7 (DEC-399, SPEC v0.26); point 4: after the two declared exceptions, those functions call no `god_set_aside`, their own refusals carrying `god:` codes never set aside | DEC-399 |
| `sdd/tasks/tasks.md` | version 0.31 (derives from spec v0.26 and plan v0.31); section 1 row "v0.26.7 package"; T-GOD02-04b: the refusals those functions raise themselves get `god:` codes declared among the codes never set aside (an existing one where it fits, each new one with its sentence and remedy), `create_direction_token`'s `core:not_admitted` and `core:not_owner` among them, none of these functions calling `god_set_aside`, and a code never set aside refused with a fixture act too; T-GOD02-04c: the core's status-form refusals with no declared code given declared `core:` codes and asked of `god_set_aside`, the routes' reason strings changing with them, every changed route and screen named in the delivery, AC-89's part widened to those codes, and the domain files, the five routes and four suites added to its files | DEC-398, DEC-399 |

Not changed: the constitution, the architecture, the baselines, every other ADR, every requirement, criterion, plan row and task not named above, and every file under `app/` or `sdd/tools/`. No requirement, criterion or work package is added. T-GOD02-04a (reported complete) is not changed: the declaration test's exception for these functions lands in T-GOD02-04b, whose files hold `app/tests/god_declaration.test.ts` and `app/src/domain/god.ts`.

## 2. What each answer becomes

- DEC-399 (never set aside). The never list grows from `god:not_owner`, `god:statement_not_approved` and `god:god_record_append_only` (and the entitlement's code, REQ-ENT-04, once built) to every `god:` code those functions raise themselves: the `god:` codes they already raise (such as `not_god_holder`, `direction_missing`, `act_not_usable` and `standing_statement_missing`, none of which the act path accepts today) and the new `god:` codes T-GOD02-04b gives the uncoded refusals. `create_direction_token`'s two refusals take such codes in place of `core:not_admitted` and `core:not_owner`, since those two codes are set aside elsewhere (an act running `admit_user` or another operation may name them) and putting them on the never list would stop that. So -04b both codes those refusals as `god:` codes on the never list and unwraps `create_direction_token`: no `god_set_aside` call remains in these functions. Three things stay as they are: their input-shape and missing-record raises, already declared not a rule (`core:input_shape`, `core:record_missing`); a refusal an operation returns, which `god_run_operation` raises again, which stays the operation's own, asked of `god_set_aside` inside the operation (an uncoded one there is coded by -04b or -04c with that operation); and `maintenance_guard`'s refusal, which the act functions call for an act not naming `core:maintenance` (DEC-386, DEC-387), and which stays the maintenance check's. T-GOD02-04b carries the code change.
- DEC-398 (status-form codes in -04c). T-GOD02-04c gives each of the five refusals a declared `core:` code (its qualifier by REQ-GOD-11, the functions being the core's), asked of `god_set_aside` as -04b asks the core's coded status-form refusals, with its sentence and remedy by T-GOD02-04a's patterns. The reason strings the routes answer change with them; -04c changes `app/src/domain/keys.ts` (`KEY_REFUSALS`, the status map and the texts), `app/src/domain/membership.ts` (the admission-end texts), the keys route, the three profile key routes and the admission route, and their suites, and names in its delivery every route and screen so changed. `end_admission` stays unreachable through the act path while the owner-kinds block of DEC-401 stands; its codes are tested with a fixture act, as -04b's are.

## 2a. Reading for Gate 1

1. Recoding `create_direction_token`'s `core:not_admitted` and `core:not_owner` as `god:` codes is this package's reading of "never set aside" (DEC-399), chosen because the never list is kept by code: the declaration test and `god_set_aside` read it by code, and a `core:` code cannot be on it without stopping acts elsewhere. The alternative, keeping the `core:` codes unwrapped and excepting the function by name, keeps today's reason strings but leaves one code both settable and not. Stephen confirms the reading at Gate 1.
2. The `god:` qualifier for these functions' new codes departs from REQ-GOD-11's rule that a new code takes the qualifier of the declaration owning its function (these functions are the core's): REQ-GOD-11 now says so for them, as the codes declared before revision v0.26.5 keep `god:`.

## 3. Path to governing (one-person mode)

Independent agent review rounds until none of medium or higher is open; then the Gate 1 question to Stephen naming the package commit, the scope (SDD-GOD-02: spec REQ-GOD-05, REQ-GOD-11 and AC-89, T-GOD02-04b and T-GOD02-04c), one-person mode with the overrides of DEC-283, the readings of section 2a and the risks of section 4. A package row before the verdict closes spec-debt-DEC-398 and spec-debt-DEC-399. Until that verdict the approved text stands: -04b keeps the two wraps and the uncoded refusals as they are, and -04c's row covers SDD's list only. Whether T-GOD02-04b waits for this Gate 1 (so that it carries the code change, as -04a waited for v0.26.6, DEC-395) or merges first with the wraps, the code change then moving to another row, is put to Stephen with the Gate 1 question; the recommendation is to wait.

## 4. Risks

- No second person reads the package; an error the agent review rounds miss reaches the build.
- The reason strings of `create_direction_token`'s two refusals change (`core:` to `god:`), and so do those of the five status-form refusals in -04c; a client that matches the old strings breaks. The routes and screens are in this repository and are changed with them; no outside client is known.
- -04c's file list now holds core files; its delivery must keep the core's and SDD's codes apart by qualifier, as REQ-GOD-11 says.
- The never list grows; a code put on it by mistake stops an act that REQ-GOD-05 allows. The declaration test reads the list against the functions that raise each code.

## 5. Review history

None yet.
