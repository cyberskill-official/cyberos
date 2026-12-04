---
id: REV-SDD-026-5
title: Revision v0.26.5 - change manifest (which raises a GOD act sets aside, and T-GOD02-04 in three)
date: 2026-12-04
status: package candidate 2, review round 1 answered, for review round 2
derives_from: DEC-385 (Stephen: questions batch 10 answered as recommended); sdd/plan/ops/questions-batch-10-2026-12-04.md S1 to S3, O1, O2; analyst-handoff-8; REQ-GOD-05; REQ-GOD-11; AC-89; plan §6 row 89; tasks row T-GOD02-04
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/settle-god02-questions-2026-12-04
---

# Revision v0.26.5 - which raises a GOD act sets aside

T-GOD02-04 gives every existing refusal a declared rule code and calls `god_set_aside` from every guard. Measured on the merged GOD-02 tree (local `impl/sdd-god-02-integ`, merge 4e37c66f2), the schema has 726 `raise` statements in 202 of 375 functions, and the routes call about 229 distinct functions. The approved text did not say which raises are refusals of a rule, what subject an operation names when it touches several records or creates one, or how the new codes are qualified and worded. Questions batch 10 put those three points and two points of order to Stephen, who answered all of them as recommended (DEC-385). This revision states the answers. It comes after revision v0.27 (DEC-384) in time, but it keeps the GOD-02 line's number because it changes only SDD-GOD-02's work.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.24; REQ-GOD-05: what a refusal of a rule is, the raises declared not a rule (a fact, an input's shape, an internal invariant, the maintenance check), the schema test failing on a raise in neither list, and one subject kind per declared operation; REQ-GOD-11: codes qualified by the declaration that owns the raising function or table, the not-a-rule list beside them; AC-89: the two test clauses on codes and raises; REQ-GOD-07: the manifest sentence names the GOD record read migration without its number; §16 "Decided for SPEC v0.24" | S1, S2, S3 |
| `sdd/plan/plan.md` | version 0.29 (derives from spec v0.24); §6 rows TEAM-03, GOD-05 and 88 cite T-GOD02-04a; row GOD-03 names the GOD record read migration without its number; row 89: the not-a-rule codes excepted from the fixture-act clause and refused by `god_set_aside`, raises sorted by what they check, the scan's two lists and when it fails, one subject kind per operation and the stale case for a record it reads; §24 planned migrations: after 0148 the files by name, numbered at merge, the set-aside work in three; §24 order: -04a, -04b, -04c, -05 after -04a, -08 after -04c, and the other rows merging before -04a to -04c; row TEAM-03's dash made a hyphen | S1, S2, O1, O2 |
| `sdd/plan/adr/ADR-016-god-record.md` | status and `derives_from` (DEC-385, SPEC v0.24); point 1a: the queuing refusal's code given by T-GOD02-04a to -04c; point 4: the refusal and not-a-rule reading, raises sorted by what they check, the maintenance check, the qualifiers and the ownership rule, the three tasks, and each operation's subject kind with the content digests of the records it reads; point 5: the manifest sentence names the GOD record read migration without its number | S1, S2, S3, O1 |
| `sdd/tasks/tasks.md` | version 0.29 (derives from spec v0.24, plan v0.29); §1 row "v0.26.5 package"; §34's migration sentence; T-GOD02-04 replaced by T-GOD02-04a (the function, `god_operations()` with subjects, the declaration and not-a-rule list, the scan, the sentence patterns, `record_override` as an act, the job gate, pairing), T-GOD02-04b (the core's guards) and T-GOD02-04c (SDD's guards); T-GOD02-05 after -04a in its own migration; T-GOD02-06's migration named without its number and its job gate cited as -04a's; T-GOD02-08 after -04c; T-GOD02-02's and -03's citations of T-GOD02-04 read -04a | S1, S2, S3, O1 |

Not changed: the constitution, the architecture, the baselines, every other ADR, every requirement, criterion, plan row and task not named above, and every file under `app/` or `sdd/tools/`. No requirement, criterion or work package is added: T-GOD02-04a to -04c carry T-GOD02-04's content, criteria and files, and add a test file each for the core's and SDD's codes.

## 2. What each answer becomes

- S1 A (only rule refusals are set aside). REQ-GOD-05 and ADR-016 point 4: a refusal is a raise that forbids an act the data would allow; a raise is sorted by what it checks; a raise for a record that does not exist, an input of the wrong shape or an internal invariant is declared not a rule, with its own code, and never calls `god_set_aside`, which answers no for such a code; `ERR_MAINTENANCE` is declared beside them. AC-89 and plan row 89: the scan sorts every raise into the two lists and fails on one in neither; the fixture-act clause excepts the not-a-rule codes. T-GOD02-04b and -04c: the sorting of each `ERR_UNPROCESSABLE` and each `ERR_NOT_FOUND` raise listed in the delivery for the review.
- S2 A (one subject per operation). REQ-GOD-05, ADR-016 point 4, plan row 89 and T-GOD02-04a: each declared operation names one subject kind, the record it changes or, for a creating operation, the record it creates in; the new record's inputs, and each other record it reads with its content digest, go into `operation_input`, whose digest is in the statement, so a change to any of them before approval makes the act stale (T-GOD02-03's rebuild of the statement).
- S3 A (qualifiers and patterns). REQ-GOD-11 and ADR-016 point 4: `core:` for the core's list, `sdd:` for SDD's, `team:`, `module:` and `god:` unchanged, with the rule for which declaration owns a table, a trigger and a function. T-GOD02-04a: the patterns written in the delivery, the agent review checking each sentence against its guard, Stephen reading the patterns and a sample at Gate 2.
- O1 A (three tasks). Tasks §34 and plan §24: T-GOD02-04a, -04b and -04c, each its own migration and review, the scan failing on an unsorted raise only from -04c. T-GOD02-05 follows -04a, since its operations need the set-aside function and the operations list, not the patched guards.
- O2 A (the other rows merge first). Plan §24's order: the package's other rows except -05 and -08 merge into `impl/first-wave` once each is reviewed, before -04a to -04c; Gate 2 waits for all of them. DEC-385 put this in force at once, since it changes only the order of merges; the plan states it here.

## 2a. Readings past the answers

Approving the package confirms these.

1. The not-a-rule list is not a list of rules GOD cannot set aside, which §26's opening rules out ("no list of excluded rules"). It lists raises that are not rules: no act can make a missing record exist or a malformed input readable. The batch's option A gave `ERR_NOT_FOUND` as an example of a fact, but its test was "a raise that forbids an act the data would allow", and about 76 of the 176 `ERR_NOT_FOUND` raises are membership checks that answer "not found" so as not to reveal a record (for example `add_member`). REQ-GOD-05 names the membership needed to read a project's content as something an act sets aside, so those raises are rule refusals: a raise is sorted by what it checks, never by its error name, and the caller still gets "not found" without an act. This follows the answer's test over its example; Stephen confirms it at Gate 1.
2. The maintenance check stays as it is, as batch 10 said, but not because no act reaches it: `set_maintenance` is a declared operation, so an act ends the window and no rule is out of reach. It is declared beside the not-a-rule list so that the scan sorts it.
3. Migration numbers after 0148 are taken at merge (tasks §34, as before), so the files are named by what they hold. The implementer session is giving the GOD record read migration, planned as 0150, the number 0149 because it merges first under O2. The spec's and ADR-016's sentence about manifests made before that migration therefore names the migration, not a number.
4. T-GOD02-04a declares every operation in `god_operations()` with its subject kind before -04b and -04c patch the guards. Until a guard is patched it refuses as today (REQ-GOD-11), so a declared operation whose guard is not yet patched opens nothing.
5. `owner_never_service` raising `god:not_owner` (DEC-370 B1) is carried by T-GOD02-04a, where `god.ts` is changed.
6. O2 named T-GOD02-05 among the rows merging first, assuming it was built. It is not, and its `god_change` and `god_delete` need `god_set_aside` and `god_operations()`, so it follows -04a. T-GOD02-08's audit covers every patched guard, so it follows -04c.
7. Each other record an operation reads goes into `operation_input` with its content digest, not only its id; otherwise the statement rebuilt at approval would not change when that record does, and the act would not go stale as S2 says.
8. Which declaration owns a function decides both its code's qualifier and whether -04b or -04c patches it. The module declaration lists tables (record kinds), not functions, so the revision states the rule: a table belongs to the declaration that lists its record kind, a trigger to its table's, a function to the declaration of the operations whose routes call it or, failing that, of the tables it writes, and to the core where more than one would apply.

## 3. Path to governing (one-person mode)

Independent agent review rounds until none of medium or higher is open; then the Gate 1 question to Stephen naming the package commit, the scope (SDD-GOD-02, T-GOD02-04a to -04c and T-GOD02-05's dependency), one-person mode with the overrides of DEC-283, and the risks of section 4. His verdict is recorded with gate and override tokens and `risks:`; spec-debt-DEC-385 closes with the row that brings the package to Gate 1.

## 4. Risks

- No second person reads the package; an error the agent review rounds miss reaches the build.
- The sorting of about 400 `ERR_UNPROCESSABLE` and 176 `ERR_NOT_FOUND` raises is a judgment made per raise: a rule raise sorted as not a rule cannot be set aside by any act, which the baseline does not intend. The sorting is listed in each delivery, and the agent review checks it, but a missed raise stays unsettable until a later fix.
- About 650 sentences are drafted by patterns and checked by the agent review; Stephen reads only the patterns and a sample, so a misleading sentence can reach the statement a person approves.
- Until T-GOD02-04c lands, the scan reports unsorted raises without failing, so -04a and -04b merge with part of the schema not yet sorted; Gate 2 waits for -04c.

## 5. Review history

Round 1 (package commit b6abc4a2a, same content as f2a153e98): 1 high, 5 medium, 5 low. High: `ERR_NOT_FOUND` declared not a rule as a whole, though about 76 of those raises are membership checks. Medium: the order sentence against -05's and -08's dependencies; -08 and other rows still citing T-GOD02-04; the maintenance check's reason false and DEC-283 miscited; the read records' staleness needing their content digests; no rule for which declaration owns a function. Lows: `god_set_aside` for a not-a-rule code, "planned as 0150", ADR-016's `derives_from`, the migration list's order, an old dash on a touched line. All fixed in candidate 2.
