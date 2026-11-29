---
id: REV-SDD-026
title: Revision v0.26 — change manifest (the module core, the kit's off setting, "Spec-Driven Delivery"; baseline v0.6 group 1; package candidate 1)
date: 2026-11-29
status: package candidate 1 for Gate 1 in one-person mode; not reviewed, not approved; constitution v0.11 proposed, adopted only by Stephen (C-31)
derives_from: DEC-341 (baseline v0.6 accepted, subject 422033b3…553d, tag baseline-v0.6-accepted), DEC-342 (batch 4: answer 1 B, two revisions; answer 2 A, package ids; answer 3 A, the agent sessions' own account); DEC-304, DEC-329, DEC-330, DEC-331; open items rev-v026-baseline-v06, sdd-name-delivery; sdd/plan/ops/revision-v0.26-outline.md group 1
owner: Stephen Cheng (constitution adoption, Gate 1); Claude (analyst, draft)
branch: rev/v0.26-2026-11-29
---

# Revision v0.26 — the module core, the kit's off setting and the name (SDD-MOD-01, SDD-KITOFF-01)

Revision v0.26 carries the first group of accepted baseline v0.6 into the approved subject, as DEC-342 answer 1 B cuts it:
the module core (D-046 to D-048: the declaration, the switch, publication), the kit's off setting (D-064) and SDD read
"Spec-Driven Delivery" (DEC-331). It builds on the v0.25 package (DEC-337) and takes spec v0.18, plan v0.23, tasks v0.23,
ADR-014 and ADR-015, spec §24 and §25, plan §22 and §23, tasks §32 and §33, and the criterion AC-85. It adds two work
packages, SDD-MOD-01 and SDD-KITOFF-01 (DEC-342 answer 2 A). It also proposes **constitution v0.10 to v0.11** (C-02, C-06,
C-18, C-37), which baseline v0.6 and DEC-342 answer 3 A need; **a constitution revision is adopted only by Stephen's
decision (C-31)**.

EVOLVE (D-049 to D-063, AC-MOD-06, AC-EVO-01 to -24, proposals 6 to 26, 28, 29, 31, 32, 34 and 36 to 38, and the
constitution clauses for the loop) is not in this package: it is revision v0.27 with constitution v0.12, drafted after
the round run by hand (DEC-342 answer 1 B; `rev-v027-evolve`, `evolve-first-round`).

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.18; derives from baseline v0.6 (extending v0.5 to v0.2); constitution line names v0.11 as proposed, v0.10 governing until adopted; custody tag baseline-v0.6-accepted. Appended sentences on REQ-SCOPE-04, REQ-EXP-05, REQ-DIST-03, REQ-DIST-12, REQ-DAY-07, AC-DIST-06 and AC-DAY-02 (the last two the baseline's own words). §15 AC-85 and a block with AC-MOD-01 to -05 and -07 in the baseline's text. §16 one paragraph; §17 one row. New §24 REQ-MOD-01…09 and §25 REQ-KITOFF-01…06 | D-046 to D-048, D-064 and the v0.6 clauses; DEC-331, DEC-341, DEC-342 |
| `sdd/plan/plan.md` | version 0.23 (derives from spec v0.18 and baseline v0.6; constitution v0.11 proposed). §2 two rows (ADR-014 and ADR-015; the kit's off setting). §6 rows 85 and MOD-01 to MOD-05, MOD-07. New §22 (module core) and §23 (kit off): what each adds, what exists, mechanism, order, environments, residual risks R-40, R-41, R-50 and the plan's own R-54 | D-046 to D-048, D-064; DEC-248 |
| `sdd/plan/adr/ADR-014-module-declaration-and-switch.md` | new, proposed: one declaration with a coverage test, the append-only state, the act, the database guard after recovery's, jobs, the frame and help | D-046, D-047; U-41 A, U-50 A; proposals 1, 2, 5, 30 |
| `sdd/plan/adr/ADR-015-module-publication.md` | new, proposed: the event table, who writes (the act's function, in its transaction), what SDD publishes, who reads | D-048; proposals 3, 4, 27 |
| `sdd/tasks/tasks.md` | version 0.23 (derives from spec v0.18, plan v0.23, baseline v0.6). §1 row "v0.26 package". New §32 SDD-MOD-01 (T-MOD01-01 to -06) and §33 SDD-KITOFF-01 (T-KITOFF01-01 to -03) | D-046 to D-048, D-064; DEC-342 answer 2 A |
| `sdd/constitution.md` | version 0.11, derives from baseline v0.6 for the restated clauses; custody tag baseline-v0.6-accepted. C-02 in place: "Spec-Driven Delivery", EVOLVE the second module, the switch; C-06 one sentence (the export while SDD is off); C-18 one sentence (the declaration and the stream); C-37 two sentences (the kit's off setting is not used here; the agent account, effective from its read-back); traceability rows. **Adopted only by Stephen's decision (C-31)** | §1 clauses, D-014 and U-04 clauses, D-046 to D-048, D-064, proposal 33; DEC-331; DEC-342 answer 3 A |

Not changed: `sdd/plan/architecture.md`, ADR-001 to ADR-013, the baselines, `docs/**`, `app/**`, `sdd/tools/**`,
`sdd/sdd.toml`, and every requirement, criterion, plan row and task not named above. Each changed passage carries the mark
"SPEC v0.18", "revision v0.26", "v0.26" or "baseline v0.6".

## 2. Where baseline v0.6 group 1 is stated

| Baseline v0.6 | Spec | Plan / ADR | Tasks |
|---|---|---|---|
| D-046 modules, identifiers; proposal 1 (one declaration) | REQ-MOD-01 | §22 declared once; ADR-014 point 1 | T-MOD01-01 |
| D-047 which part belongs; proposal 2 | REQ-MOD-02 | §22 (the six jobs and four tabs assigned) | T-MOD01-01 |
| D-047 the switch, S only, recorded; U-41 A; proposals 5, 30 | REQ-MOD-03 | §22 switch; ADR-014 points 2, 3 | T-MOD01-02 |
| D-047 what off means; U-50 A | REQ-MOD-04 | §22 off; ADR-014 points 4, 5 | T-MOD01-03 |
| D-047 what always stays; proposal 30 | REQ-MOD-05 | §22; ADR-014 consequences | T-MOD01-03 |
| D-047 switching on; proposal 30 | REQ-MOD-06 | ADR-014 point 5 | T-MOD01-03 |
| D-048 publication; proposals 3, 4, 27 | REQ-MOD-07 | §22 publication; ADR-015 | T-MOD01-04 |
| §1 name clause (DEC-331); D-041 clause | REQ-MOD-08, REQ-DAY-07 | §22 the name; ADR-014 point 6 | T-MOD01-05, -03 |
| D-046 to D-048 "Does not change"; R-40, R-41 | REQ-MOD-09 | §22 residual risks | T-MOD01-06 |
| D-014 and U-04 clauses (export while SDD is off) | REQ-EXP-05 | ADR-014 point 4 | T-MOD01-03 |
| D-028 and AC-DIST-06 clauses (other modules) | REQ-DIST-03, AC-DIST-06 | — | — |
| §8 non-goal clauses | REQ-SCOPE-04, REQ-DIST-12 | — | — |
| D-064 the setting; U-49 C | REQ-KITOFF-01, -02 | §23; §2 row | T-KITOFF01-01, -02 |
| D-064 what stays checked; proposal 35 | REQ-KITOFF-03 | §23 mechanism | T-KITOFF01-02 |
| D-064 turning off and on; U-57 B | REQ-KITOFF-04 | §23 mechanism | T-KITOFF01-02 |
| D-064 not in CyberOS; proposal 33 | REQ-KITOFF-05, AC-85; C-37 | §23 mechanism | T-KITOFF01-01 |
| D-064 "Does not change"; R-50 | REQ-KITOFF-06 | §23 residual risks | T-KITOFF01-03 |
| §9 AC-MOD-01 to -05, -07 | §15 (verbatim block) | §6 rows MOD-01 to MOD-05, MOD-07 | §32, §33 |
| draft §10 items 0 to 3 (constitution C-06, C-02, header, C-18) | spec header | — | constitution v0.11 |
| draft §10 item 13b (proposal 33 held by C-37 and a check) | REQ-KITOFF-05, AC-85 | §23 | T-KITOFF01-01 |

## 3. Choices that are the analyst's (open to review)

- **`evolve` declared empty.** AC-MOD-01 names the identifiers `sdd` and `evolve`, and the switch must list both. EVOLVE's
  screens, operations, jobs and kinds come with revision v0.27, so here `evolve` has an identifier, a name and its default
  (off) and nothing else. The parts of AC-MOD-01, -03 and -04 that name EVOLVE's terms or screens are checked on that
  empty declaration now and again by v0.27's packages. The alternative, leaving `evolve` out until v0.27, would make
  AC-MOD-02's default check and the switch list untestable here.
- **The guard in the database, after recovery's.** Every protected function is reached only through the application's
  routes with `service_role`, so a route-level guard would also work; the database guard is chosen because it is where
  every path meets (DEC-248 clause 3) and because `maintenance_guard` already proves the pattern. Recovery's refusal stays
  first so that a recovery is never reported as a module being off.
- **Which jobs and tabs are SDD's.** By spec REQ-MOD-02's rule, `cron/inference`, `cron/notices` and `ops/journal-check`
  are `sdd`'s; `cron/export`, `cron/mirror` and `ops/health-check` are the core's, because they are the operator's backup,
  parity and health work, which baseline v0.6 keeps for every module. The journal check reads SDD's decisions, so it is
  `sdd`'s; while SDD is off no decision is written, and the first run after it is on checks the whole chain.
- **What SDD publishes.** Three kinds (`sdd.decision`, `sdd.revision`, `sdd.delivery_version`) and the core's
  `core.module_switched`. The baseline leaves the kinds to the module; these are the acts a later module would need to
  attach to SDD's work, and adding a kind is a release (proposal 27). Events are written by the act's function, not by
  triggers on record tables (ADR-015, Alternatives).
- **The key `off = true` in `[kit]`, and "since which commit".** The baseline leaves the name to the plan. The commit is
  the newest first-parent commit of the base branch that set the key, found from git history, so no extra state is kept.
- **How proposal 33 is enforced.** C-37 says the setting is not used here, and `status.py --check` fails a `[kit] off`
  key in the kit's source repository (where `sdd/tools/kit_release.py` exists), with any value, so that the key cannot be
  added and flipped later without the check noticing.
- **Proposal 36 in v0.27.** It is listed with D-064 in the outline, but it says what EVOLVE does while the kit is off;
  it is stated with EVOLVE.
- **The agent account in C-37 takes effect at its read-back.** DEC-342 answer 3 A gives agent sessions their own
  account, which does not exist yet (`agent-github-account`). The clause names it by a placeholder and takes effect only
  from the read-back row that records the account, so v0.11 can be adopted before the account exists and C-37's current
  sentences stand until then. The placeholder is filled before adoption (Q1).
- **SDD-MOD-01 after SDD-TEAM-01.** Both patch many SDD functions; the guard migration patches the newest versions, so it
  follows SDD-TEAM-01's merge (plan §22 Order).

## 4. Questions for Stephen

**Q1. The agent sessions' account (DEC-342 answer 3 A).** Constitution v0.11's C-37 names it `<agent-account>`.
- (a) Its GitHub login: Stephen creates the account (`agent-github-account`) and names it; the placeholder is filled with
  that login before adoption.
- (b) Whether its pull requests merge as the agent's do today, with the required checks and the independent agent review
  and no human approval (the clause as drafted; the login is then added to `review.approval_optional_authors` in
  `sdd/sdd.toml`, a `[gate-change]`), or need Stephen's approval on each head commit (more control; every agent pull
  request waits for him). **Recommendation: as drafted**, so speed stays as DEC-332 asks and Stephen's approvals stay for
  what the rules name his.

No other question: every other point is decided by DEC-341, DEC-342 or the analyst's choices above.

## 5. Facts checked (2026-11-29, on `impl/first-wave` c5f2c1a94)

- `app/vercel.json` schedules six jobs: `cron/export` (every 30 minutes), `cron/mirror` (hourly), `cron/inference`
  (every minute), `cron/notices` (every 15 minutes), `ops/health-check` (every 15 minutes), `ops/journal-check` (nightly).
- `app/supabase/schema.snapshot.sql`: `maintenance_guard()` raises `ERR_MAINTENANCE` under a row-share lock on
  `maintenance_windows` and is called in 116 function bodies; 284 `GRANT EXECUTE … TO service_role` lines;
  `fromPostgres` in `app/src/domain/errors.ts` maps `ERR_MAINTENANCE` to `UNAVAILABLE`.
- `app/src/app/admin/page.tsx`: the Organization screen's four tabs People, Projects, AI and Maintenance.
- The spec spells out no "Spec-Driven Development"; constitution C-02 did.
- `docs/guide/kit.md` sections 8 and 9: the gate and review evidence read the base branch's `sdd/kit.py`, `[kit]` pin and
  `[review]`. This repository's `sdd/sdd.toml` has no `[kit]` table.

## 6. Path to governing (one-person mode, REV-SDD-018 §3)

1. Independent agent reviews of this package against baseline v0.6, DEC-341, DEC-342 and the code, until a round finds
   nothing of medium or higher; their reports stored with SHA256SUMS and answered in §7.
2. Stephen answers Q1; the analyst fills the placeholder.
3. Stephen reads this annex and the diff: `git diff c5f2c1a94 <package commit> -- sdd/constitution.md sdd/specs sdd/plan sdd/tasks`.
4. Stephen adopts constitution v0.11 by a decision row whose subject cell begins `CONSTITUTION v0.11 — ADOPTED`, naming
   its SHA-256, and gives Gate 1 naming the package commit, scope SDD-MOD-01 and SDD-KITOFF-01, in one-person mode with
   his override of C-11; his words are recorded.
5. The analyst records the package (`resolves:` rev-v026-baseline-v06; sdd-name-delivery once C-02 is adopted), the agent
   pushes, opens the pull request and merges on the checks; Stephen tags `gate1-v026-<commit>`.

Until the verdict names the package commit, `status.py --check` on this branch reports the approved files as edited;
that is expected for a package candidate.

## 7. Review history

None yet.

## 8. Package candidate 1

Package commit `94f6ce8da` on `rev/v0.26-2026-11-29` (signed), cut from `impl/first-wave` c5f2c1a94. Subject SHA-256 at
that commit (`git show 94f6ce8da:<path> | shasum -a 256`), as revision v0.23 §11 lists them:

| File | SHA-256 |
|---|---|
| `sdd/constitution.md` (v0.11, proposed; SHA-256 of the whole file, as DEC-316 named v0.10's) | `a8697006f7f22b4a3daa5fd3ae49e1ed3e2fdf20d41d0c285bac88334a14c104` |
| `sdd/specs/sdd-first-gui/spec.md` (v0.18) | `147e9dcaec281316cc6481164bb5e887a7b7144c7e93ff9f9931cca7a0a38dd1` |
| `sdd/plan/plan.md` (v0.23) | `3d7f3d1b0f56fa69685c50518eb0fa19294870a36aab40938cdab50d4cb24adc` |
| `sdd/plan/adr/ADR-014-module-declaration-and-switch.md` | `1611c14b34f6c87cf70703db3e683cd770e19c6acdb6bb771dede62beac2f7c8` |
| `sdd/plan/adr/ADR-015-module-publication.md` | `e93f4756f04198e0c5d5a9f3589e51f1e6119c0c91c8035dd9b64231a8655991` |
| `sdd/tasks/tasks.md` (v0.23) | `564013b845407bbe187ae5a0ee948e059c415f82415c9fdf8544b146689a5315` |

The other approved files are unchanged from c5f2c1a94. A fix after review makes a new candidate with its own commit and
table; Gate 1 names the commit of the candidate it approves.
