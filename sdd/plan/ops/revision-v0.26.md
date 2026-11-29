---
id: REV-SDD-026
title: Revision v0.26 — change manifest (the module core, the kit's off setting, "Spec-Driven Delivery"; baseline v0.6 group 1; package candidate 12)
date: 2026-11-29
status: package candidate 12 for Gate 1 in one-person mode (review rounds 1 to 11 answered, §7); not approved; constitution v0.11 proposed, adopted only by Stephen (C-31)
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
| `sdd/constitution.md` | version 0.11, derives from baseline v0.6 for the restated clauses; custody tag baseline-v0.6-accepted. C-02 in place: "Spec-Driven Delivery", EVOLVE the second module, the switch; C-06 one sentence (the export while SDD is off); C-18 one sentence (the declaration and the stream); C-37 one sentence on the kit's off setting (not used here) and an agent-account passage of four sentences, effective from the account's read-back; traceability rows. **Adopted only by Stephen's decision (C-31)** | §1 clauses, D-014 and U-04 clauses, D-046 to D-048, D-064, proposal 33; DEC-331; DEC-342 answer 3 A |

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

- **`evolve` declared empty, and not switchable on.** AC-MOD-01 names the identifiers `sdd` and `evolve`, and the switch
  must list both. EVOLVE's screens, operations, jobs and kinds come with revision v0.27, so here `evolve` has an
  identifier, a name and its default (off) and nothing else, and `set_module_state` refuses to switch on a module with no
  parts, so that an installation upgraded to v0.27 still has EVOLVE off until S switches the real module on (proposal 5;
  review round 1, M5). AC-MOD-04's case with `evolve` on waits for v0.27. The alternative, leaving `evolve` out until
  v0.27, would make AC-MOD-02's default check and the switch list untestable here.
- **The core's tables (round 8, M3).** `users`, `org_admins`, `god_holders`, `devices`, `request_log`,
  `maintenance_windows`, `installation_decisions`, `installation_settings`, `export_runs`, `mirror_parity_runs`,
  `recovery_imports`, `recovery_claims`, `shell_handovers` (the shells' sign-in hand-over, round 9, H1) and the three
  module tables; every other table is SDD's. So the operator's jobs and the recovery import write SDD's tables only as
  REQ-MOD-04's exceptions say; restore and the recovery import are the operator's work: the recovery import reads SDD's
  records only to compare them, and a restore loads them into an empty installation (round 9, M1; round 10, M2). An operation reads or writes what it touches itself or through the functions it calls, so
  the connector's functions are SDD's guarded entry points (round 9, low 2). The rule leaves out `publish_event`'s
  calls to record operations, and the module core's functions (`publish_event`, `set_module_state`, `module_guard`,
  `module_on`, `module_state_public`, `module_state_view`, `read_module_events`) and `cron/mirror`'s (`mirror_objects`,
  `record_object_mirror`) are named as the core's (round 10, M1 and low 3).
- **What the core owns.** A function that reads or writes no table, itself or through the functions it calls, is the core's (spec REQ-MOD-02), so pure helpers such
  as `try_uuid`, `override_rules` and `cloud_adapter_host` carry no guard; two of them are called by CHECK constraints,
  which fire during a restore, and the schema test fails when such a function calls `module_guard` (round 6, H1).
  Functions granted to no role are assigned too, so `drop_provider_keys`, which `end_admission` calls, is on the exempt
  list (round 6, M1).
- **Three guard layers (review rounds 1 and 2, H1).** SDD reads both through `service_role` functions and through 50
  tables read under the person's session, so no single layer covers every path: a guard call in every `sdd` entry point
  (every `sdd` function granted to `service_role` except trigger functions, functions named in a policy expression and
  the functions on a declared exempt list, so the core's recovery import, restores, policy reads and admission still work
  while `sdd` is off; round 2, M4; round 4, H1. Entry points are defined from the SQL side because the application calls
  most functions through wrappers, round 3, M1. The call graph checks the list and never decides it: the schema test
  fails when a function of a module reachable from a core function, a policy helper or a trigger function, leaving out
  `publish_event`'s calls to record operations, is not on the list, so a new core caller is a reviewed change; record
  operations, `bootstrap_load` and `is_current_approver` are guarded entry points, `replay` and `log_and_return` the
  core's; round 5, H1, M1 to M3), after recovery's, which stays first so that a
  recovery is never reported as a module being off; one restrictive `SELECT` policy `(select module_on('sdd'))` on every
  `sdd` table granted to `authenticated`, `module_on` being `SECURITY DEFINER` and granted to `authenticated` as
  `is_member_here` is (round 2, M1); and the middleware answering the code by the route prefixes of the modules that have
  a switch, `/` matched exactly and left to the page, so sign-in and the waiting statement stay (round 2, H1).
  Service-role table reads, which policies do not bind, are caught by the coverage test's scan of every `.from` and
  embedded `select` resource, whatever variable holds the client (round 2, M3; round 3, M2). Requests without a session
  (signed out, connector, jobs) are left to the page's sign-in, the function guard or the job's `skipped` (round 3, low 3). The database layers decide what is reachable; the middleware gives the person the code.
  Revoking the table grants was weighed and left: right in the end, but it rewrites every direct read of SDD.
- **The registry.** The database cannot read `app/src/modules.ts`, so a migration seeds `module_registry` with the same
  content (switch, parts, event kinds and their record operations, readers) and the coverage test fails on any difference
  (review round 1, M4). `core` is a row with no switch, which the switch refuses (round 2, M7); only the table's owner writes it, the triggers exempting the owner so a release's migration can, and
  the schema test failing on a function body that writes it (round 2, low 2; round 3, low 1; round 4, low 1). Its three
  seeded rows join `MIGRATION_SEEDED` in `restore-export.mjs`, and `module_events.seq` takes a sequence default as
  `proofs.seq` does, so a backup taken after v0.26 restores (round 4, H2).
- **Which jobs, views and tabs are SDD's.** Spec REQ-MOD-02 now says that the operator's work of REQ-MOD-05 is the core's
  even where it reads or writes a module's records (round 7, M2: its bookkeeping, an object's mirror status and log and
  the journal's appends, is REQ-MOD-04's second exception, the analyst's reading of D-047's "the operator's work stays").
  So `cron/inference` and `cron/notices` are `sdd`'s, and `cron/export`,
  `cron/mirror`, `ops/health-check` and `ops/journal-check` (an integrity check) are the core's (review round 1, M1).
  `org_admin_view` is split into a core view and an `sdd` view; the frame reads the turn count only while `sdd` is on; with
  `sdd` off, `/` sends S to the Organization screen and shows anyone else a page saying SDD is off (M2).
- **Notices after switching on.** The notices job keeps growth not yet notified across runs, so the baseline is taken at
  the switch-on itself: the switch's route records each person's current count without sending before it answers
  (`record_notice_reach` with `p_advance => true`, round 3, M4), and the job falls back to that only for a person whose
  pass failed (round 1, M3; round 2, M6). The pass is built and accepted in T-MOD01-03 and row MOD-03 (round 3, low 5).
- **What SDD publishes.** Three kinds (`sdd.decision`, `sdd.revision`, `sdd.delivery_version`) and the core's
  `core.module_switched`, each with a record operation keyed by the subject identifier that returns the canonical record,
  over whose output the digest is computed as `canonical_sha256`, the operation running with `TimeZone` set to UTC so
  the bytes do not depend on the session (round 2, M5; round 3, M3). The baseline leaves the kinds to the module; these are the acts a later module would need to
  attach to SDD's work, and adding a kind is a release (proposal 27). Events are written by the act's function, not by
  triggers on record tables (ADR-015, Alternatives), under a transaction advisory lock so that `seq` follows commit order
  (review round 1, H2), taken as the act's last statement before its `log_and_return` so it cannot deadlock (round 2,
  low 1; round 4, low 2; round 5, low 4); `publish_event` is granted to no role and `module_events` gives `service_role` no privilege, both revoked
  explicitly from the default privileges and tested, and `set_module_state` is `SECURITY DEFINER` (round 5, low 5;
  round 6, M3); rows written by `bootstrap_load`, `import_project_archive` or a restore publish nothing.
- **The key `off = true` in `[kit]`, and "since which commit".** The baseline leaves the name to the plan. The commit is
  the newest first-parent commit of the base branch that set the key, found from git history, so no extra state is kept.
- **How proposal 33 is enforced.** C-37 says the setting is not used here, and `status.py --check` fails a `[kit] off`
  key in the kit's source repository (where `sdd/tools/kit_release.py` exists), with any value, so that the key cannot be
  added and flipped later without the check noticing.
- **The key takes effect only with workflows of its release (round 4, M1).** An update rewrites only the pin and the
  installer, so the kit refuses `off = true` while a workflow's stamp is missing or older and in vendored mode, rather
  than rewriting workflows on update, which the kit does not support (`docs/guide/kit.md` section 12). In this
  repository the check of AC-85 runs first, so the key fails with any value (round 5, lows 2 and 3).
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
  that login before the last review round (§6).
- (b) Whether its pull requests merge as the agent's do today, with the required checks and the independent agent review
  and no human approval (the clause as drafted; the login is then added to `review.approval_optional_authors` in
  `sdd/sdd.toml`, a `[gate-change]`), or need Stephen's approval on each head commit (more control; every agent pull
  request waits for him). **Recommendation: as drafted**, so speed stays as DEC-332 asks and Stephen's approvals stay for
  what the rules name his.

**Q2. Ending an admission while SDD is off (review round 6, M2).** Spec REQ-MOD-04 says no record of an off module is
changed or deleted, and REQ-MOD-05 keeps admission always on. Ending an admission today ends the person's memberships,
settles or releases their allowance reservations, refuses their queued and claimed jobs and drops their keys (`end_admission`,
schema snapshot l.4211-4229), all of them SDD's records; baseline v0.6 has the same tension between D-047 ("deletes no
record") and AC-KEY-03 ("a member's key is removed when that member's admission ends").
- (A, recommended, written into REQ-MOD-04 as an exception marked "Stephen to confirm at Gate 1") Ending an admission
  while SDD is off still does all four, because they protect access and keys; row MOD-04 tests it.
- (B) Ending an admission is refused while SDD is off: S switches SDD on first. No SDD record changes while off, but a
  person who must lose access keeps it, and their keys stay, until S switches SDD on.
- (C) It ends the admission only and leaves the SDD part until SDD is on again. The person cannot sign in, but their
  memberships and keys remain until then, and something must run the rest at switch-on.

Under (A), spec REQ-MOD-02 also says that ending an admission is the core's, marked "Stephen to confirm at Gate 1"
(review round 8, M1). Under (B) or (C), `end_admission` is `sdd`'s guarded entry point, `drop_provider_keys` leaves the
exempt list, and REQ-MOD-02's sentence, ADR-014 point 4, plan §22, row MOD-04 and T-MOD01-03 change with it.

**Q3. The operator's bookkeeping while SDD is off (review round 8, M2).** AC-MOD-03, the baseline's text, which governs,
and D-047 say no record of an off module is changed. The core's operator jobs keep running while SDD is off (REQ-MOD-05),
and two of them write on SDD's tables: `cron/mirror` sets an object's mirror status and writes its mirror log
(`record_object_mirror`, schema snapshot l.7468-7469), and `ops/journal-check` appends journal entries for decisions not
yet journaled.
- (A, recommended, written into REQ-MOD-04 as its second exception, the analyst's reading of D-047's "the operator's work
  stays", marked "Stephen to confirm at Gate 1") They keep writing; row MOD-03 leaves `objects.mirror_status`,
  `object_mirror_log` and `journal` out of its digest comparison. Backups stay complete while SDD is off.
- (B) While SDD is off, `cron/mirror` and `ops/journal-check` skip SDD's objects and journal, and catch up after it is on
  again. No SDD record changes while off, but an object uploaded just before the switch-off has no second copy, and a
  decision recorded just before it is not journaled, until SDD is on. Under (B), REQ-MOD-02's "or writes" and plan §22's
  sentence on the operator's work change with it.

No other question: every other point is decided by DEC-341, DEC-342 or the analyst's choices above.

## 5. Facts checked (2026-11-29, on `impl/first-wave` c5f2c1a94)

- `app/vercel.json` schedules six jobs: `cron/export` (every 30 minutes), `cron/mirror` (hourly), `cron/inference`
  (every minute), `cron/notices` (every 15 minutes), `ops/health-check` (every 15 minutes), `ops/journal-check` (nightly).
- `app/supabase/schema.snapshot.sql`: `maintenance_guard()` raises `ERR_MAINTENANCE` under a row-share lock on
  `maintenance_windows` and is called in 114 function bodies (`perform maintenance_guard()`); 284 `GRANT EXECUTE … TO
  service_role` lines, one of them the `ALTER DEFAULT PRIVILEGES` line, so 283 functions; 54 tables granted `SELECT` to
  `authenticated` under row policies, read directly under the person's session (for example `readDraft` in
  `app/src/domain/drafts.ts`), of which `users`, `org_admins`, `god_holders` and `devices` are the core's and 50 SDD's;
  `is_member_here` is `SECURITY DEFINER` and granted to `authenticated` (l.5709-5715); 13 trigger functions; the
  default privileges grant `service_role` DML on new tables (l.9913); `decisions` and `submissions` refuse update and
  delete (`forbid_change`), and `package_revision_guard` lets only `status`, `ready_at` and `ready_by` change;
  `fromPostgres` in `app/src/domain/errors.ts` maps `ERR_MAINTENANCE` to `UNAVAILABLE`.
- `app/src/app/admin/page.tsx`: the Organization screen's four tabs People, Projects, AI and Maintenance.
- `app/src/domain/packages.ts`, `deliveries.ts`, `connector.ts`, `notices.ts` and others call database functions through a
  wrapper `call(db, fn, args)`; only 25 literal `.rpc("…")` calls exist. `record_notice_reach` sets `last_count` only when
  `p_advance` is true (l.7430-7448); the failure path passes false (`notices.ts:176`). `canonical_sha256(jsonb)` exists
  (l.3018), and `export_archive_response`, `bootstrap_at` and `keep_archive_files` set `TimeZone` to UTC (l.4364, l.2556,
  l.5785). `maintenance_guard` takes ROW SHARE against `set_maintenance`'s EXCLUSIVE (l.5838, l.9058).
- `app/installer/restore-export.mjs`: `MIGRATION_SEEDED = { org_policy: 1 }` (l.38), a target table holding more rows
  refuses the restore (l.134-137), the load runs under `session_replication_role = replica` and inserts every column
  plainly (l.156). `proofs.seq` is `bigint DEFAULT nextval('proofs_seq_seq')` (l.1472); no table uses an identity.
  `is_member_here` calls `is_current_member` (l.5706); `end_admission` calls it (l.4203); `admit_user`, `first_owner`,
  `grant_god`, `hand_over_org_admin` and `import_project_archive` call `replay` or `log_and_return`. Every kit workflow
  starts with `# sdd-kit-scaffold: X.Y.Z`, and an update rewrites only `sdd/sdd.toml` and `sdd/kit.py`
  (`docs/guide/kit.md` sections 10 and 12).
- `app/src/app/page.tsx`: `/` shows the sign-in `Gate` signed out (l.27) and the waiting statement to a person not
  admitted (l.48); sign-in outcomes redirect to `/?signin=…`. `app/src/ui/load.ts` reads SDD tables through the service
  role (`transitionClient()`, `app/src/db/server.ts:80`), and `app/src/app/layout.tsx:13` reads the turn count for the
  title. An attachment's signed download address lives 60 seconds (`app/src/domain/readpaths.ts:6`).
- The spec spells out no "Spec-Driven Development"; constitution C-02 did.
- `docs/guide/kit.md` sections 8 and 9: the gate and review evidence read the base branch's `sdd/kit.py`, `[kit]` pin and
  `[review]`. This repository's `sdd/sdd.toml` has no `[kit]` table.

## 6. Path to governing (one-person mode, REV-SDD-018 §3)

1. Stephen answers Q1; the analyst fills the `<agent-account>` placeholder of C-37 **before the last review round**, so
   the constitution text adopted is the text reviewed. If the login only arrives after a clean round, one more round
   reads the package with a diff showing that only the placeholder changed.
2. Independent agent reviews of this package against baseline v0.6, DEC-341, DEC-342 and the code, until a round finds
   nothing of medium or higher; their reports stored unchanged with SHA256SUMS in
   `sdd/records/evidence/revision/v026-reviews-2026-11-29/` and answered in §7.
3. Stephen reads this annex and the diff: `git diff c5f2c1a94 <package commit> -- sdd/constitution.md sdd/specs sdd/plan sdd/tasks`.
4. Stephen adopts constitution v0.11 by a decision row whose subject cell begins `CONSTITUTION v0.11 — ADOPTED`, naming
   its SHA-256, and gives Gate 1 naming the package commit, scope SDD-MOD-01 and SDD-KITOFF-01, in one-person mode with
   his override of C-11; his words are recorded.
5. The analyst records the package (`resolves:` rev-v026-baseline-v06; sdd-name-delivery once C-02 is adopted) and opens
   `pending:kit-name-delivery` as a register row if it is still only in the progress log (review round 1, low 4: the kit's
   templates still say "Spec-Driven Development"); the agent
   pushes, opens the pull request and merges on the checks; Stephen tags `gate1-v026-<commit>`.

Until the verdict names the package commit, `status.py --check` on this branch reports the approved files as edited;
that is expected for a package candidate.

## 7. Review history

**Round 1** (independent agent, on 486340400; package commit 94f6ce8da): high 2, medium 6, low 9. Report stored unchanged:
`sdd/records/evidence/revision/v026-reviews-2026-11-29/review-rev-v026-round1-486340400.md` (SHA256SUMS-round-1). All fixed
in package candidate 2:

| Finding | Answer |
|---|---|
| H1 reads of an off module not refused (54 tables read under the session) | Three layers: the function guard, a restrictive `SELECT` policy `module_on('sdd')` on every `sdd` table granted to `authenticated`, and the middleware answering `MODULE_OFF` by the declaration's route prefixes; ADR-014 Context corrected; the coverage and schema tests cover tables; row MOD-03 reads a table and the drafts route directly |
| H2 `seq` not in commit order | `publish_event` takes a transaction advisory lock before its insert, so `seq` follows commit order; the cost stated (plan R-55); row MOD-05 tests reversed commits |
| M1 the job split against REQ-MOD-02 | REQ-MOD-02 says the operator's work is the core's even where it reads a module's records; `ops/journal-check` moved to the core |
| M2 shared views and the frame | `org_admin_view` split into `org_core_view` and `org_projects_view`; the turn count only while `sdd` is on; `/` with `sdd` off named for S and for others |
| M3 notices after switching on | The notices job treats a person last reached before the newest switch-on as new and sends nothing; tested in row MOD-03 |
| M4 the database cannot read the declaration | `module_registry` seeded by migration and checked against `modules.ts`; `module_states` references it; tests add synthetic entries by registry rows; a read operation named per kind; `bootstrap_load` and `import_project_archive` publish nothing |
| M5 the empty `evolve` can be switched on | `set_module_state` refuses `ERR_MODULE_EMPTY` for a module with no parts; REQ-MOD-03, ADR-014, row MOD-02; AC-MOD-04's `evolve` on case waits for v0.27 |
| M6 D-046 not in full | REQ-MOD-01 gains the two parts, installing as one thing, and standalone for SDD; EVOLVE's halves to v0.27 |
| L1 tasks §1 row one cell | Source and Evidence cells filled |
| L2 counts | 114 calls of `maintenance_guard`, 283 functions |
| L3 C-37 sentence count | §1 says one sentence and a four-sentence passage |
| L4 `kit-name-delivery` has no pending row | No records row on this branch (coordinator's instruction); §6 step 5 has the analyst open it when the package is recorded |
| L5 placeholder filled after review | §6 step 1: filled before the last round, or one more round with a diff showing only the placeholder changed |
| L6 no truncate refusal | Triggers refuse update, delete and truncate (ADR-015 point 1, plan §22, T-MOD01-04, row MOD-05) |
| L7 `<agent-account>` and "anyone else" | C-37 says `<agent-account>` is not "anyone else" there |
| L8 readers sentence read as a requirement | REQ-MOD-07 uses D-048's "no reader besides" |
| L9 the §8 clause "nothing checks that they were held" | Appended to REQ-KITOFF-06 |

**Round 2** (independent agent, on 95d193bb2; package commit 43813dcb6): high 1, medium 7, low 5; of round 1's findings 13
fixed, 4 partly (their remainder counted as round 2's findings), low 4 open as intended. Report stored unchanged:
`sdd/records/evidence/revision/v026-reviews-2026-11-29/review-rev-v026-round2-95d193bb2.md` (SHA256SUMS-round-2). All fixed
in package candidate 3:

| Finding | Answer |
|---|---|
| H1 `/` refused while `sdd` is off breaks sign-in and admission | `/` is the core's exact path, matched exactly and left to the page; it keeps the sign-in `Gate` and the waiting statement whatever the states; only a signed-in, admitted person gets My work or, with `sdd` off, the redirect for S and the SDD-is-off page for others; ADR-014 points 4 and 6, plan §22, T-MOD01-03, row MOD-04 tests sign-in through the callback |
| M1 `module_on` not callable inside the policy | `module_on(text)` is `STABLE SECURITY DEFINER`, fixed search path, granted to `authenticated` and `service_role`, used as `(select module_on('sdd'))`; `privilege-catalog.ts` in T-MOD01-03; row MOD-03 checks the selects still return rows while on |
| M2 "54" counts core tables | 50 `sdd` tables; the core's `users`, `org_admins`, `god_holders`, `devices` named and untouched |
| M3 service-role table reads bypass the table layer | The coverage test scans `app/src` for `.from` on `transitionClient()` and fails on a module's table read from a file not listed as that module's direct reader; the frame reads SDD's tables only while `sdd` is on; ADR-014 says so; row MOD-03 plants one |
| M4 the guard would catch triggers and policy helpers | The guard goes into entry points only (`.rpc` from `app/src` or a job); trigger functions, policy helpers and internal helpers are declared but unguarded, and the schema test checks both; `import_project_archive` and `recovery_imports_view` are the core's; row MOD-03 runs the recovery import while off |
| M5 the read operations cannot return the record | One record operation per kind keyed by the subject identifier (`decision_record`, `revision_record`, `submission_record`, `module_switch_record`) returns the subject row as `jsonb` without columns that may change; the digest is over its output; ADR-015 point 3, plan §22, T-MOD01-04, row MOD-05 |
| M6 the notices reset drops notices after the switch-on | The baseline is taken at the switch-on by the switch's route before it answers; the job's no-send fallback only for a person whose pass failed; row MOD-03 tests growth after the switch-on; T-MOD01-02 |
| M7 `core` could be switched off | `core` is a registry row with no switch; `set_module_state` refuses it and the middleware checks only switchable modules; row MOD-04 |
| L1 lock position | `publish_event` is the act's last statement, so the global lock is taken after the act's own locks |
| L2 the registry writable at run time | No DML for `service_role` or a client role, default privileges revoked, triggers refusing update, delete and truncate; row MOD-05 tests a refused insert |
| L3 the empty-module rule unlabelled | REQ-MOD-03 labels it (P, the analyst's, until revision v0.27) and §16 lists it |
| L4 `layout.tsx` reads the turn count | Added to T-MOD01-03; the title reads it only while `sdd` is on |
| L5 signed download address after switch-off | Stated as residual (ADR-014 Consequences, plan §22 residual risks) |

**Round 3** (independent agent, on bb66ce8e0; package commit 897a6a9ec): high 0, medium 4, low 5; of round 2's findings 9
fixed and 4 partly (their remainder counted as round 3's mediums). Report stored unchanged:
`sdd/records/evidence/revision/v026-reviews-2026-11-29/review-rev-v026-round3-bb66ce8e0.md` (SHA256SUMS-round-3). All fixed
in package candidate 4:

| Finding | Answer |
|---|---|
| M1 the `.rpc("<name>")` rule misses wrapper calls | Entry points defined from the SQL side: every function of the module granted to `service_role`, except trigger functions, functions named in a policy expression and a declared list of internal helpers; the test fails when a listed name appears as a string literal in `app/src` (ADR-014 point 4, plan §22, T-MOD01-03) |
| M2 the scan pattern matches no existing read | Any `.from("<t>")` and any embedded `t(` in a `.select`, whatever client or variable, of a module's table from a file neither under its prefixes nor on its list of direct readers (ADR-014 point 1, plan §22, T-MOD01-01) |
| M3 the digest depends on the session's time zone | Each record operation is declared with `SET "TimeZone" TO 'UTC'`; the digest is `canonical_sha256` of its output; row MOD-05 reads from a session in another zone (ADR-015 point 3, plan §22, T-MOD01-04) |
| M4 the baseline pass named the failure-path call | `record_notice_reach(p_user, p_count => <current count>, p_advance => true)`, no recipient or outcome, for the pass and for the job's fallback (ADR-014 point 5, plan §22, T-MOD01-03) |
| L1 registry triggers against the owner | The triggers refuse insert, update, delete and truncate for every role but the table's owner, so a release's migration and the tests can write it |
| L2 `module_guard`'s lock mode | VOLATILE, ROW SHARE as `maintenance_guard`; `set_module_state` takes EXCLUSIVE |
| L3 requests without a session | Not checked by the middleware; left to the page's sign-in, the function guard or the job's `skipped` |
| L4 `module_states` immutability by privilege only | `forbid_change` and `forbid_truncate` triggers, as `decisions` has (ADR-014 point 2, plan §22, T-MOD01-02) |
| L5 the baseline pass accepted by a row without its case | Moved to T-MOD01-03, whose row MOD-03 has the case |

**Round 4** (independent agent, on 86758066b; package commit a8d12349e): high 2, medium 1, low 5; of round 3's findings 8
fixed and M1 partly (its remainder counted as round 4's H1). Report stored unchanged:
`sdd/records/evidence/revision/v026-reviews-2026-11-29/review-rev-v026-round4-86758066b.md` (SHA256SUMS-round-4). All fixed
in package candidate 5:

| Finding | Answer |
|---|---|
| H1 the rule guards `is_current_member` and the shared helpers | Exempt every function reachable in the call graph from a policy helper or a core function; `is_current_member`, `is_current_approver`, `replay` and `log_and_return` named; the schema test computes the set and fails when an exempt function calls `module_guard` (ADR-014 point 4, plan §22, T-MOD01-03) |
| H2 a backup after v0.26 cannot be restored | `module_events.seq` is `bigint default nextval(...)` as `proofs.seq`; `MIGRATION_SEEDED` gains `module_registry: 3`; `restore-export.mjs` in T-MOD01-01 and -04; row MOD-04 restores an export holding events (ADR-014 point 1, ADR-015 point 1) |
| M1 the off logic lives in workflows an update never rewrites | The key takes effect only with workflows stamped from its release; `kit.py state` and `status.py --check` refuse it while a stamp is older and in vendored mode; REQ-KITOFF-01, plan §23, T-KITOFF01-01 and -03, row MOD-07 |
| L1 the owner exemption covers `SECURITY DEFINER` functions | The schema test fails on any function body that writes `module_registry`; tests clean up under `session_replication_role = replica` |
| L2 "last statement" against `log_and_return` | "The last statement before its `log_and_return`" |
| L3 row MOD-05 wording | "also by the table's owner" |
| L4 workflow protection while off rests on the ruleset | REQ-KITOFF-06, plan §23 and T-KITOFF01-03 (kit.md section 7) say so |
| L5 push events have no base | On a push `kit.py state` reads the pushed commit (plan §23, T-KITOFF01-01 and -02) |

**Round 5** (independent agent, on 7358289e9; package commit 35c9c212e): high 1, medium 3, low 5; all 8 of round 4's
findings fixed, H1's fix opening round 5's H1, M1 and M2. Report stored unchanged:
`sdd/records/evidence/revision/v026-reviews-2026-11-29/review-rev-v026-round5-7358289e9.md` (SHA256SUMS-round-5). All fixed
in package candidate 6:

| Finding | Answer |
|---|---|
| H1 the reachable set exempts the record operations | Record operations are entry points with the guard; the graph leaves out `publish_event`'s calls to them; row MOD-03 refuses `decision_record` while `sdd` is off (ADR-014 point 4, plan §22, T-MOD01-03) |
| M1 `is_current_approver` named but not reached; `bootstrap_load` unassigned | `bootstrap_load` is `sdd`'s; `is_current_approver` is a guarded entry point (only `sdd` functions and `sdd` pages reach it) |
| M2 nothing limits the reachable set | A declared exempt list that the call graph only checks: the schema test fails when a reachable function of a module is not on it (ADR-014 point 4, plan §22, T-MOD01-03) |
| M3 trigger functions as roots in some copies only | Trigger functions are roots in every copy; the list holds `request_log_project`, `try_uuid` and `run_manifest_shape`'s helpers |
| L1 the sequence is not owned | Created `owned by module_events.seq`, as migration 0049; row MOD-04 publishes after the restore |
| L2 this repository is in vendored mode | The AC-85 check runs before the boolean validation and the vendored-mode refusal |
| L3 a missing stamp | "a missing or older stamp" in plan §23, spec REQ-KITOFF-01, T-KITOFF01-01, row MOD-07 |
| L4 stale "last statement" in §3 | "the last statement before its `log_and_return`" |
| L5 `publish_event` granted to `service_role` | Granted to no role; the coverage test fails if `app/src` names it (ADR-015 points 1 and 2, plan §22, T-MOD01-04) |

**Round 6** (independent agent, on f409e2eaf; package commit 2772ff39d): high 1, medium 3, low 2; all 9 of round 5's
findings fixed. Report stored unchanged:
`sdd/records/evidence/revision/v026-reviews-2026-11-29/review-rev-v026-round6-f409e2eaf.md` (SHA256SUMS-round-6). Fixed in
package candidate 7, M2 written as the recommended option and asked as Q2:

| Finding | Answer |
|---|---|
| H1 pure helpers declared `sdd`'s; two are called by CHECK constraints | A function that reads or writes no table is the core's; `try_uuid`, `task_scope_ok`, `trim_commit`, `printable_ascii`, `override_rules` and `cloud_adapter_host` are the core's and off the list; the schema test fails when a function named in a CHECK constraint, a column default or an index expression calls `module_guard` (ADR-014 point 4, plan §22, T-MOD01-03) |
| M1 `drop_provider_keys` missing; which functions are assigned | Functions granted to `service_role` or to no role are assigned (ADR-014 point 1, plan §22 and row MOD-01, T-MOD01-01); `drop_provider_keys` on the exempt list |
| M2 ending an admission while `sdd` is off | REQ-MOD-04 states the recommended exception, marked "Stephen to confirm at Gate 1"; §4 Q2; row MOD-04 ends an admission while `sdd` is off and checks memberships and keys |
| M3 "granted to no role" not enforced | The migration revokes all on `module_events` and execute on `publish_event` from `service_role`; row MOD-05 tests both refused; `set_module_state` is `SECURITY DEFINER` (ADR-014 point 3, ADR-015 points 1 and 2, plan §22, T-MOD01-02 and -04) |
| L1 AC-85's order untested | Row 85 also uses `off = "yes"` and checks the proposal 33 and C-37 message |
| L2 two wrong copies in ADR-014 | "they run inside an entry point, a core act or a trigger and answer no record content"; `is_current_approver` "reached only from `sdd` functions (41 today)" |

**Round 7** (independent agent, on 6ef1ca3a9; package commit 9da73ccdc): high 0, medium 2, low 6; of round 6's findings
H1, M1, M3 and L1 fixed, L2 partly (low 4), M2 asked as Q2; the exempt list matches the call graph. Report stored
unchanged: `sdd/records/evidence/revision/v026-reviews-2026-11-29/review-rev-v026-round7-6ef1ca3a9.md`
(SHA256SUMS-round-7). All fixed in package candidate 8:

| Finding | Answer |
|---|---|
| M1 "reads or writes no table" ambiguous | "itself or through the functions it calls" in every copy (ADR-014 points 1 and 4, plan §22, T-MOD01-01 and -03, §3) |
| M2 the operator's jobs write SDD records while off | REQ-MOD-02 says "reads or writes"; REQ-MOD-04 states the operator's bookkeeping (mirror status and log, journal appends) as a second exception, the analyst's reading of D-047, and REQ-MOD-06 names both; ADR-014 point 5; row MOD-03 leaves `objects.mirror_status`, `object_mirror_log` and `journal` out of its digest comparison and mirrors an object uploaded before the switch-off |
| L1 `module_states` keeps `service_role`'s insert | Insert, update and delete revoked; only `set_module_state` writes it; row MOD-02 tests it (ADR-014 point 2, plan §22, T-MOD01-02) |
| L2 the exception names fewer acts | "refuses their queued and claimed jobs, settles or releases their reservations" in REQ-MOD-04, row MOD-04, T-MOD01-03 and §4 Q2 |
| L3 default-privilege line numbers | Tables l.9913, functions l.9912 (ADR-015, plan §22) |
| L4 `bootstrap_load` not a direct caller | "41 direct callers …; `bootstrap_load` reaches it through `acceptance_blockers_unscoped`" |
| L5 row MOD-03's schema test a subset | It adds the list-against-graph, CHECK/default/index and string-literal checks, each with a planted case |
| L6 wording in T-MOD01-02 to -04 | Duplicates removed, grants stated per function, the exception in its own sentence |

**Round 8** (independent agent, on 7bb949e72; package commit 6258e79ca): high 0, medium 3, low 3; all of round 7's
findings fixed, M2's fix incomplete (round 8's M2 and M3). Report stored unchanged:
`sdd/records/evidence/revision/v026-reviews-2026-11-29/review-rev-v026-round8-7bb949e72.md` (SHA256SUMS-round-8). Fixed in
package candidate 9, M2 asked as Q3:

| Finding | Answer |
|---|---|
| M1 REQ-MOD-02 makes `end_admission` SDD's | REQ-MOD-02: "Ending an admission is the core's (REQ-MOD-04's first exception)", marked "Stephen to confirm at Gate 1"; §4 Q2 says so |
| M2 the second exception not asked | §4 Q3 with options A (as written, recommended) and B (the jobs skip SDD's objects and journal while off); REQ-MOD-04's second exception marked "Stephen to confirm at Gate 1" |
| M3 which module owns the operator's other tables | The core's tables named in ADR-014 point 1 and plan §22; every other table is SDD's; the two recovery-import phrases now name what the exemption protects: every act's `request_log` insert and `end_admission` |
| L1 ADR-014 on restores | "a restore" dropped from the trigger clause |
| L2 plan §22's "those" | "the exempt functions are declared to their module but carry no guard" |
| L3 REQ-MOD-02's carve-out marked (B) | Marked (P) |

**Round 9** (independent agent, on fbe697dd3; package commit 110e98403): high 1, medium 1, low 2; all six of round 8's
findings fixed. Report stored unchanged:
`sdd/records/evidence/revision/v026-reviews-2026-11-29/review-rev-v026-round9-fbe697dd3.md` (SHA256SUMS-round-9). All fixed
in package candidate 10:

| Finding | Answer |
|---|---|
| H1 shell sign-in falls to SDD | `shell_handovers` is the core's (ADR-014 point 1, plan §22, §3); `devices` described as the workstations' devices, which `end_admission` revokes; row MOD-04 tests a shell's sign-in hand-over while `sdd` is off |
| M1 REQ-MOD-02 assigns the recovery import to SDD | REQ-MOD-02's operator work names "backup, restore and the recovery import, attachment parity, health and integrity checks", of which the recovery import reads SDD's records only to compare them and a restore loads them into an empty installation (corrected by round 10, M2); ADR-014 point 1 and plan §22 say so |
| L1 Q3's mark not carried | "Stephen to confirm at Gate 1" at ADR-014 point 5, plan row MOD-03 and plan §22, and on REQ-MOD-02's sentence; Q3 says what changes under (B); "first exception" in row MOD-04 and T-MOD01-03 |
| L2 whether callees count | REQ-MOD-02 and ADR-014 point 1: an operation reads or writes what it touches itself or through the functions it calls; `connector_result`, `connector_fail` and `connector_renew` are `sdd`'s guarded entry points |

**Round 10** (independent agent, on e48be4d99; package commit e53c68641): high 0, medium 2, low 3; all four of round 9's
findings fixed; the exempt list matches the recomputed assignment. Report stored unchanged:
`sdd/records/evidence/revision/v026-reviews-2026-11-29/review-rev-v026-round10-e48be4d99.md` (SHA256SUMS-round-10). All
fixed in package candidate 11:

| Finding | Answer |
|---|---|
| M1 the transitive rule makes `publish_event` and `set_module_state` SDD's | The assignment rule leaves out `publish_event`'s calls to record operations, as the exempt-list check does, and names `publish_event`, `set_module_state`, `module_guard`, `module_on`, `module_state_public`, `module_state_view` and `read_module_events` as the core's (ADR-014 point 1, plan §22, T-MOD01-01) |
| M2 restore does not only compare | REQ-MOD-02: the recovery import reads SDD's records only to compare them; a restore loads them into an empty installation (REQ-MOD-05); the bookkeeping's writes are REQ-MOD-04's second exception; §3 and the round 9 row corrected |
| L1 connector functions and `devices` | "which read or write `devices` themselves" |
| L2 the health path | `app/src/ops/health.ts:62` |
| L3 `cron/mirror`'s functions | `mirror_objects` and `record_object_mirror` named as the core's beside `import_project_archive` and `recovery_imports_view` (ADR-014 point 4, plan §22) |

**Round 11** (independent agent, on 0d0487a44; package commit bdaa5bc7d): high 0, medium 0, low 4; all five of round 10's
findings fixed; the assignment and the exempt list recomputed and exact. Report stored unchanged:
`sdd/records/evidence/revision/v026-reviews-2026-11-29/review-rev-v026-round11-0d0487a44.md` (SHA256SUMS-round-11). All
fixed in package candidate 12:

| Finding | Answer |
|---|---|
| L1 the schema test narrower in plan and task | "an exempt function, a trigger function or a policy helper calls `module_guard`" at plan §22 (twice), row MOD-03 and T-MOD01-03 |
| L2 spec §16 names one analyst rule | §16 adds REQ-MOD-04's two exceptions and REQ-MOD-02's matching sentences as the analyst's, Stephen to confirm at Gate 1 (§4 Q2, Q3) |
| L3 Q2 not carried everywhere | "(Q2 (A), Stephen to confirm at Gate 1)" after `end_admission` in ADR-014 point 4 and plan §22; R-40's "nothing deleted except as REQ-MOD-04's first exception says"; §4 Q2 says what changes under (B) or (C) |
| L4 `export_snapshot` not named the core's | Named with the four operator functions in ADR-014 point 4 and plan §22, as the backup |

## 8. Package candidates

**Candidate 12** (current): package commit `5e4143668` on `rev/v0.26-2026-11-29` (signed), after review round 11. Subject
SHA-256 at that commit (`git show 5e4143668:<path> | shasum -a 256`), as revision v0.23 §11 lists them:

| File | SHA-256 |
|---|---|
| `sdd/constitution.md` (v0.11, proposed; SHA-256 of the whole file, as DEC-316 named v0.10's) | `9cc841cccbc06ab623eedc41dcd5117586f247957a62a05e7aa5838579a2aa80` |
| `sdd/specs/sdd-first-gui/spec.md` (v0.18) | `2a2c9952ee863d8c16bf6c5f69893774e9ff73031e6fe568fbf3be54723fa2c9` |
| `sdd/plan/plan.md` (v0.23) | `5ea9c1c6503fd80b9632eaf9d4a39a38e3d9bc9f7da85104688e97b0cb2383d9` |
| `sdd/plan/adr/ADR-014-module-declaration-and-switch.md` | `9a4c52ecb28fc9fe16ce2c4c07fce8cfb18d26f35a433a0a2e056fbde3f957e7` |
| `sdd/plan/adr/ADR-015-module-publication.md` | `162a850c15a1b9727f1a577378e9942e67188d6e16b0760ab63418483155a11c` |
| `sdd/tasks/tasks.md` (v0.23) | `807c508522cf553e20955205ec784aef1efcdaf0fd1147173819627036fd63ca` |

**Candidate 11** (superseded): package commit `bdaa5bc7d`, reviewed in round 11; constitution `9cc841cc…aa80`, spec `5d870b5f…2c54`, plan `5d065770…603d`, ADR-014 `935b4b69…66d6`, ADR-015 `162a850c…a11c`, tasks `39b8f618…01c0`.

**Candidate 10** (superseded): package commit `e53c68641`, reviewed in round 10; constitution `9cc841cc…aa80`, spec `8d7b7fab…980b`, plan `e3b4efd5…5e86`, ADR-014 `306496ed…591b`, ADR-015 `162a850c…a11c`, tasks `9c7841ee…4e5b`.

**Candidate 9** (superseded): package commit `110e98403`, reviewed in round 9; constitution `9cc841cc…aa80`, spec `d52bb764…ade1`, plan `a9171f95…2843`, ADR-014 `d944b1f3…8f0a`, ADR-015 `162a850c…a11c`, tasks `f9da2486…c884`.

**Candidate 8** (superseded): package commit `6258e79ca`, reviewed in round 8; constitution `9cc841cc…aa80`, spec `1b99aa44…38b3`, plan `a815563a…8399`, ADR-014 `21628d93…d45b`, ADR-015 `162a850c…a11c`, tasks `f9da2486…c884`.

**Candidate 7** (superseded): package commit `9da73ccdc`, reviewed in round 7; constitution `9cc841cc…aa80`, spec `5d04b6cd…e2ee`, plan `7748529a…5232`, ADR-014 `81671653…6495`, ADR-015 `ab6a71be…69f7`, tasks `a978e622…0012`.

**Candidate 6** (superseded): package commit `2772ff39d`, reviewed in round 6; constitution `9cc841cc…aa80`, spec `25e666ce…8648`, plan `bd8ee766…5b11`, ADR-014 `972be485…c232`, ADR-015 `bc0dae4b…791b`, tasks `500968e4…51b4`.

**Candidate 5** (superseded): package commit `35c9c212e`, reviewed in round 5; constitution `9cc841cc…aa80`, spec `74225e17…b8d7`, plan `eed3f5e2…716c`, ADR-014 `85ceea59…6a2f`, ADR-015 `5837c6d0…70e4`, tasks `1522a63a…6dd0`.

**Candidate 4** (superseded): package commit `a8d12349e`, reviewed in round 4; constitution `9cc841cc…aa80`, spec `d0de1b36…110e`, plan `70e4d4ce…ca1b`, ADR-014 `cb22efed…97da`, ADR-015 `79048353…b35e`, tasks `c63e515d…bfe3`.

**Candidate 3** (superseded): package commit `897a6a9ec`, reviewed in round 3; constitution `9cc841cc…aa80`, spec `d0de1b36…110e`, plan `0e8a93ff…8a1e`, ADR-014 `02265e90…c2b6`, ADR-015 `096a6d79…73e0`, tasks `48414f6c…b056`.

**Candidate 2** (superseded): package commit `43813dcb6`, reviewed in round 2; constitution `9cc841cc…aa80`, spec `54b5e697…db92`, plan `6a894955…cb60`, ADR-014 `ec2e0f5e…d173`, ADR-015 `08bd2073…4bda`, tasks `775fc98a…3196`.

**Candidate 1** (superseded): package commit `94f6ce8da`, reviewed in round 1; constitution `a8697006…c104`, spec
`147e9dca…8dd1`, plan `3d7f3d1b…4adc`, ADR-014 `1611c14b…f7c8`, ADR-015 `e93f4756…5991`, tasks `564013b8…5315`.

The other approved files are unchanged from c5f2c1a94. A fix after review makes a new candidate with its own commit and
table; Gate 1 names the commit of the candidate it approves. The constitution's hash changes once more when the
`<agent-account>` placeholder is filled (§6 step 1).
