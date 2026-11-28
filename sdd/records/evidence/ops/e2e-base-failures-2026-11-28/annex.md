# e2e-base-failures: the faults, their owners and the changes (PRG-2428 to PRG-2433)

Branch `impl/e2e-base-failures`, from `impl/first-wave` 1e96d87cc. The open item (PRG-2396) named four smokes failing at the
base. Two more faults were found behind them once those passed. Five faults in all, each fixed where it is. No database change.

## Fault 1, SDD-TEAM-01 (product; affects its Gate 2)

- Smokes: ui_states 4 (missing attribution) and 5 (GOD override recorded).
- Criterion: AC-70, REQ-UI-05 (4); plan section 6 row 70.
- Screen: the revision screen, Independent review section. The record button was named "Record the independent review of
  <subject SHA-256, 12 hex>…" outside any detail and unmarked (T-TEAM01-02, `app/src/ui/IndependentReviewForm.tsx`).
- Same component, not reached by the smokes: the list's full report SHA-256 and its "on a different subject" digest
  (T-TEAM01-02); the trace's subject and report digests (T-TEAM01-06, `app/src/ui/TraceView.tsx`), shown on the capabilities
  screen inside an open details; two result messages ("Report attached and verified (SHA-256 …)", "Review bundle of … exported.").
- Change (8fc25a7b8, c1750231c, a6d1a59ce):
  - The button keeps the fingerprint the approver compares with the review bundle. It is marked as a shown value of a new
    declared kind, `subject to review`, in `SHOWN_VALUES` (`app/src/ui/terms.ts`).
  - The full report SHA-256 sits inside a details, so AC-81 still holds.
  - The other digests go through `sha()`, with a label naming the subject or the report.
  - The two result messages carry no digest.
- Test: `app/tests/ui/independent_review_wording.test.ts` renders the list, the form and the trace and applies the walks' rule.
  It fails at the base and passes here.

## Faults 2 and 3, SDD-KEYS-01 (tests; affect its Gate 2)

- Fault 2, walk_first_arrival:
  - Cause: migration 0114 (T-KEYS01-04) gave `add_catalog_profile` a second definition. The local stand-in
    (`app/e2e/support/local-supabase.mjs`) refused any function with more than one definition.
  - Fix (c8d225c28): the stand-in picks the definition whose argument names match the keys sent, as PostgREST does.
- Fault 3, walk_main:
  - Cause: the walk compared the action inventory with `action_inventory.before.txt` alone. T-KEYS01-02 put the list of routes
    added since only in the unit test.
  - Fix (fb553e9ea): the list moves to `app/tests/ui/action_inventory_added.ts`, read by `tests/ui/action_inventory.test.ts` and
    by `e2e/walk_main.smoke.spec.ts` (as a set). `before.txt` is unchanged.

## Faults 4 and 5, SDD-DAY-01 (affect its Gate 2; hidden until walk_main ran to its end)

- Fault 4 (product): the term-link rule (REQ-DAY-08, plan section 6 row DAY-02; T-DAY01-07) on the delivery screen.
  - What failed: the stage statement's "Delivery acceptance (Gate 2)" was unlinked, and so was the "Delivery" in the open version's
    line "Delivery acceptance: ACCEPTED (Gate 2)".
  - Fix (ae891b65c): StageLine links the glossary term in the stage statement. The version line is written as the glossary name,
    "Delivery acceptance (Gate 2): ACCEPTED", linked, and the earlier versions' summary uses the same words.
  - The old words cannot be linked as they stand: the page rule counts "Delivery" inside a link to another entry as an unlinked use.
- Fault 5 (test): walk_queue's admission item was gone.
  - Cause: walk_first_day (T-DAY01-10) admitted the shared waiting person. This stayed hidden while walk_main's failure restarted
    the worker, because a new worker makes a fresh waiting person.
  - Fix (5cb0f6ab2): walk_first_day uses its own person, `firstday` (`app/e2e/fixtures.ts`).

### Pins edited for fault 4, old words to new

- `app/tests/ui/delivery_gate2_states.test.ts`: "ACCEPTED (Gate 2)" to "Delivery acceptance (Gate 2)</a>: ACCEPTED".
- `app/tests/api/gate2.test.ts`: "ACCEPTED (Gate 2)" to "Delivery acceptance (Gate 2)</a>: ACCEPTED".
- `app/e2e/j05.smoke.spec.ts`: /ACCEPTED \(Gate 2\)/ to /Delivery acceptance \(Gate 2\): ACCEPTED/.
- `app/e2e/walk_main.smoke.spec.ts`: /ACCEPTED \(Gate 2\)/ to /Delivery acceptance \(Gate 2\): ACCEPTED/.
- `app/src/ui/terms.ts`: the example "Delivery acceptance: ACCEPTED (Gate 2)" is removed from a comment.

### Search for the old words

`git grep -I "ACCEPTED (Gate 2)"` and `git grep -I "acceptance: ACCEPTED"` find nothing in sdd/specs, sdd/plan, sdd/tasks,
sdd/constitution.md, docs, AGENTS.md or README.md. They appear only in:
- the e2e evidence of earlier commits (walk-main steps files under 133e3772, b6dec467, ccafe528, fd35c386);
- evidence/ops/gate2-review-2026-11-02;
- audit-2026-11-10-state-machines.md.

Those are records of their time and are never edited. Review round 3 confirmed the old order is written on no other screen.

## Checks

- e2e on the local stand-in at 5cb0f6ab2: 41 of 41 passed, run with no uncommitted changes; evidence in
  `sdd/records/evidence/e2e/5cb0f6ab23ada77a5e73a739398a6080d4099a62/`, SHA256SUMS
  028896982c3f1528af0aa927f77d1b655bded4bf6ea0e87b4c18df57810c5c99.
- Focused unit tests: tests/ui (all), api/gate2, api/independent_reviews, guide_operator, all passing.
- Agent review (separate agent, high effort), four rounds to 5cb0f6ab2:
  - Round 1: one medium, four lows and two nits. Fixed: the medium's two result messages on the independent review form,
    three lows (L-1 to L-3) and one nit (N-1). Open, all predating this branch: the medium's third place, the override
    result message (item 1 below), L-4 and N-2 (items 3 and 4).
  - Rounds 2 to 4: no finding of medium or higher.

## Open lows (pending:e2ebase-review-lows, monthly review 2026-12)

1. The override result message on the revision screen shows a fingerprint (predates this branch).
2. A verdict is shown as "accept" on four screens and as "ACCEPTED" on the delivery screen (L-5, predates).
3. One digest is named "report SHA-256" in the list and "fingerprint" in the form (L-4, predates).
4. A details sits inside a small element (N-2, predates).
5. StageLine links only one term per statement (N-3).
6. The version line's format is written twice in the delivery page (N-4).
7. walk_first_day has no `finally` that admits its person if it fails, which matters on staging (L-6).
8. The example and help smokes depend on sorting before j01, which admits the pending person (N-5).
9. The stand-in answers 404 rather than 300 to an ambiguous overload (none exists today).
