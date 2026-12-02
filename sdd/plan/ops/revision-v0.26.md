---
id: REV-SDD-026
title: Revision v0.26 - change manifest (the module core, the kit's off setting, GOD over every rule; baselines v0.6 and v0.7 stated)
date: 2026-12-03
status: package candidate draft 1, not yet reviewed (§7); not approved
derives_from: DEC-341 (baseline v0.6 accepted, D-046 to D-048, D-064), DEC-342 (batch 4: v0.26 holds the module core and the kit's off setting, v0.27 EVOLVE; package ids SDD-MOD-01, SDD-KITOFF-01), DEC-343 (team03-third-kind), DEC-350, DEC-352, DEC-357 and DEC-358 (GOD over every rule, the append-only GOD record, U-59 A, U-60 A, baseline v0.7 accepted), DEC-359 (SDD first, ordered lists, no dates); open items rev-v026-baseline-v06, sdd-name-delivery, god-unrestricted, team03-third-kind; sdd/plan/ops/revision-v0.26-outline.md
owner: Stephen Cheng (Gate 1, adoption of constitution v0.11); Claude (analyst, draft)
branch: analyst/revision-v026-2026-12-03 (local only)
---

# Revision v0.26 - what baselines v0.6 and v0.7 settle for SDD's first group

Baseline v0.6 (DEC-341) made SDD one module on a core, gave S a switch per module, asked for a publication stream later modules read, and gave the kit an off setting. Batch 4 (DEC-342) split the work into two revisions: this one carries the module core and the kit's off setting, v0.27 carries EVOLVE and the first release. Baseline v0.7 (DEC-358) then put GOD over every rule, with an append-only GOD record, and DEC-350 asked that it hold in the product and in this repository. This revision states all three in the specification, plans them, and adds three work packages: SDD-MOD-01, SDD-KITOFF-01 and SDD-GOD-02.

It also closes the text part of `team03-third-kind`: plan §6 row TEAM-03 now names the third kind of edit DEC-343 left open. Constitution v0.11, drafted in parallel, belongs to the same package and governs only once Stephen adopts it (C-31); this manifest does not change it.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.18; derives_from names baseline v0.7 (DEC-358) extending v0.6 (DEC-341). REQ-SCOPE-04 qualified, REQ-SCOPE-08 added. §2: the G row and the matrix rows for granting GOD and recording an override qualified; rows added for switching a module, registering a service identity, approving a GOD act and reading the GOD record. REQ-ACC-05 and REQ-J05-04 qualified. §5: states Module, GOD holding, GOD act, GOD record entry. §6: the override row qualified, four rows added. §13: the override row qualified, rows "Module off" and "Statement of the risks", REQ-UI-04's `/god` row and the Organization row's Modules tab. §15: AC-35, AC-TEAM-06 and AC-DIST-06 qualified; AC-MOD-01 to 07 and AC-GOD-01 to 05 with the baselines' text; AC-85 to AC-89 added. REQ-TEAM-07, REQ-TEAM-11, REQ-DIST-03, REQ-DIST-12 and REQ-DIST-14 qualified. §16 "Decided for SPEC v0.18". §17 a trace row. New §24 (REQ-MOD-01 to 10), §25 (REQ-KITOFF-01 to 07), §26 (REQ-GOD-01 to 12) | §2 |
| `sdd/plan/plan.md` | version 0.23 (derives from spec v0.18, baseline v0.7). §1: the order of the v0.26 packages (DEC-359). §2: three rows (modules and switch, publication, GOD). §6: rows 35, 62, TEAM-03 and TEAM-06 qualified; rows MOD-01 to MOD-07, GOD-01 to GOD-05 and 85 to 89 added with their paragraph. New §22 (modules), §23 (kit off), §24 (GOD), each with the state rule (DEC-248), planned migrations, order, environments and residual risks | §2 |
| `sdd/plan/adr/ADR-014-module-declaration-and-switch.md` | new, proposed | D-046, D-047 |
| `sdd/plan/adr/ADR-015-module-publication-stream.md` | new, proposed | D-048 |
| `sdd/plan/adr/ADR-016-god-record.md` | new, proposed | D-065, D-066 |
| `sdd/tasks/tasks.md` | version 0.23 (derives from spec v0.18, plan v0.23). §1 row "v0.26 package". New §32 SDD-MOD-01 (T-MOD01-01 to -08), §33 SDD-KITOFF-01 (T-KITOFF01-01 to -05), §34 SDD-GOD-02 (T-GOD02-01 to -08), each with its authorization sentence and phase close | §2 |

Not changed: `sdd/constitution.md` (v0.11 is drafted separately), `sdd/plan/architecture.md`, ADR-001 to ADR-013, the baselines, `docs/**`, `app/**`, `sdd/tools/**`, `sdd/records/**`, and every requirement, criterion, plan row and task not named above. Each changed passage carries the mark "SPEC v0.18", "plan v0.23", "tasks v0.23" or "revision v0.26".

## 2. Each item, what the text now says, and where

1. The module core (D-046 to D-048; DEC-304, DEC-329 to DEC-331; U-41 A, U-50 A). Spec §24 REQ-MOD-01 to 10 and AC-MOD-01 to 06, AC-85; plan §22; ADR-014, ADR-015; tasks §32. SDD-MOD-01 covers the declaration, S's switch, the guard at every entry with a database backstop, switching on with nothing replayed, the stream and its test reader, the name "Spec-Driven Delivery" (DEC-331), and the SDD release's part of AC-MOD-06.
2. The kit's off setting (D-064; U-49 C, U-57 B; proposals 33 and 35). Spec §25 REQ-KITOFF-01 to 07, AC-MOD-07, AC-86; plan §23; tasks §33. SDD-KITOFF-01 covers the key, the checks while off, the fixture test of AC-MOD-07, CyberOS's refusal and the kit's guide.
3. GOD over every rule (D-065, D-066; DEC-350, DEC-352; U-59 A and U-60 A by DEC-357). Spec §26 REQ-GOD-01 to 12, AC-GOD-01 to 05, AC-87 to AC-89; plan §24; ADR-016; tasks §34. SDD-GOD-02 covers the record and the carried history, service identities and grants, the statement and the act, setting rules aside, change and delete of declared kinds, reading and checking the record, and this repository's checks.
4. This repository under constitution v0.11 (coordinator's points 1 and 2). T-GOD02-07 makes `status.py` check that a decision row with `override:` tokens, a one-person-mode gate verdict row included (baseline v0.7 proposal 6), carries `risks:` and is never edited, and that `[roles] agent_account`, when set, is in `[review] approval_optional_authors` (AC-87). Files: `sdd/tools/status.py`, `test_status.py`, `sdd_config.py`, `test_sdd_config.py`.
5. `team03-third-kind` (DEC-343, PRG-2542). Plan §6 row TEAM-03 allows a third kind of edit: help-link markup that T-DAY01-07 added around unchanged words (`tests/gate2.test.ts:94`, `tests/ui/delivery_gate2_states.test.ts:38-39, 74, 95`, `tests/ui/section13_states.test.ts:88, 142`), and T-TEAM01-11's role-letter edits in the other files (`tests/capabilities.test.ts:82`, `tests/ui/section13_states.test.ts:205`). From SDD-GOD-02 on, an override recorded in those files may also pass the statement step. No requirement or criterion changes for it.

## 3. Choices that are the analyst's

- **Package id SDD-GOD-02.** The brief proposed SDD-GOD-01, but that id is tasks §16's package (D-026, approved under DEC-061). Reusing it would mix two Gate 1 scopes under one name. The new package is SDD-GOD-02 and its tasks are T-GOD02-NN.
- **Service identities.** D-065 lets S grant GOD to an agent, but the product has no identity that is not a person (`users` are Google sign-ins). REQ-GOD-02 adds identities that S registers, each with a bearer credential returned once and stored as a digest, answerable to a named person and never a member. This is a new security surface, covered by the privilege sweep and ADR-008's headers.
- **Directed or unattended.** REQ-GOD-09: an act that names a directing person waits for that person's approval in their own session. An act with no directing person applies at proposal under the standing statement, with S as approver of record (U-59 A).
- **The owner and GOD after a handover.** D-065 says S holds GOD while S. DEC-262 says the outgoing owner keeps GOD until revoked, and the new owner holds it only by a grant. Reading both together: the new S holds GOD as S with no grant, and the outgoing owner keeps their holding row until revoked. REQ-GOD-01 and REQ-DIST-14 say so. Stephen should confirm this (§8).
- **Which screens, routes and jobs are SDD's.** REQ-MOD-02 assigns each of today's pages, routes and the six jobs to `sdd` or `core`. `evolve` is declared with nothing in it until v0.27. A test pins every file to exactly one entry.
- **The Modules tab.** The switch is a fifth tab on the Organization screen. D-047 says only "the organization screen".
- **The guard and its backstop.** The route wrapper, page loader and job routes refuse first, and a trigger on each declared record kind refuses a write that got past them. Changing every database function was the alternative and was not chosen.
- **The stream's contents.** Each event holds the module, kind, time, actor, subject and the record's digest, never the content. It is written by a trigger on each declared kind under one advisory lock, so `seq` follows commit order.
- **The kit's key is `[kit] off = true`.** `kit.py state` names the commit on the base branch that turned it off. CyberOS's refusal is a step of its own gate workflow rather than a kit check, so other projects keep the setting (REQ-KITOFF-06).
- **The GOD act's general path.** One set-aside function sits in every guard that raises a declared code and in every immutability trigger, and change and delete exist for every declared record kind. `record_override` becomes a GOD act, so recording an override needs the statement. The codes of U-60 A and the record's own are never accepted.
- **Carried history.** The existing grants, revocations and overrides are carried into the GOD record as entries of kind `carried`, in time order, before any new entry. Without them, the record would begin with no history (AC-88).
- **The statement's text kept in the entry** with its digest, so a reader sees what the approver confirmed.
- **The `/god` screen** for S and holders, plus the entries on a project for its members (REQ-GOD-08).
- **AC-MOD-06** is restated in the spec, and its check of the first release's notes belongs to revision v0.27 (D-063). T-MOD01-07 checks only the SDD release's part (plan §6 row MOD-06).
- **`agent_account` is checked by T-GOD02-07, set after adoption.** The tool support is a task in SDD-GOD-02, because it is code with tests. Putting the account's login in `sdd/sdd.toml` and in `approval_optional_authors` is a setup step after constitution v0.11 is adopted and the account exists (open item `agent-github-account`), because before C-37 v0.11 governs, no rule names that account.
- **Planned migration numbers** 0143 to 0145 (SDD-MOD-01) and 0146 to 0150 (SDD-GOD-02) assume this merge order. Each task takes the next free number at merge, as the plan already says for every package. SDD-KITOFF-01 has no migration.

## 4. Not taken into this revision

- **EVOLVE and the first release** (D-049 to D-063): revision v0.27, by DEC-342 answer 1.
- **`team12-latest-version`**: no decision covers it, so it stays open for its own answer.
- **CHAT** (DEC-359): recorded as a later module; nothing here declares it.
- **Declined limits on GOD** (DEC-350, DEC-352, DEC-357): irreversible acts waiting for the owner, no role while reading outside text, deleting an entry with a mark (B) or after a warning (C), U-59 B and C, and U-60 B and C. None is planned.

## 5. Changes that follow adoption of constitution v0.11

These are not part of this package's approved subject. They are made after Stephen adopts v0.11, each by its own reviewed change.

1. `AGENTS.md` lines 95 and 96 say a GOD override is a human action only and agents never invoke it. They are reworded to match C-32 v0.11, where an agent may hold GOD by S's grant and act under it.
2. `sdd/sdd.toml`: `[roles] agent_account` is set to the agent sessions' GitHub login once the account exists, and the same login is added to `[review] approval_optional_authors`, so that account's pull requests merge like Stephen's (C-37 v0.11). Until then the key stays empty, which T-GOD02-07's check accepts.

## 6. Facts checked (2026-12-03, on `analyst/revision-v026-2026-12-03` at 1334cc171)

- 142 migrations, the latest `app/supabase/migrations/0142_team_proof_offered_case.sql`.
- `app/vercel.json` declares six jobs: export, mirror, inference, notices, health check, journal check.
- The schema snapshot has `god_holders`, `overrides`, `record_override`, `grant_god`, `revoke_god`, `is_current_god`, `override_rules()` (C-10, C-11, C-12, C-26, C-06-membership), `journal` with chained digests, `org_admins` and `separation_settings`. No table holds a service identity.
- The Organization screen's tabs are People, Projects, AI and Maintenance.
- `sdd/tools/kit.py` has `_PIN_KEYS = ("package","version","sha256","signer")` and refuses an unknown `[kit]` key; the kit's templates include `sdd-gate.yml`, `review-evidence-installed.yml` and `kit-update.yml`; `sdd/sdd.toml` has no `[kit]` table.
- Tasks §16 is SDD-GOD-01 (D-026, DEC-061).
- Baseline v0.7 risks R-54 (an agent with GOD led by hostile text), R-55 (an unrecoverable deletion), R-56 (the record altered outside the application); baseline v0.6 R-40, R-41 and R-50.

## 7. Path to governing (one-person mode, REV-SDD-018 §3)

1. An independent agent reviews this package and constitution v0.11 against the baselines, DEC-341 to DEC-359 and the code (C-37's reviewer, high effort). Its findings are answered in §9 before Stephen is asked.
2. Stephen reads this manifest and the diff of `sdd/specs`, `sdd/plan`, `sdd/tasks` and `sdd/constitution.md`.
3. Stephen adopts constitution v0.11 (C-31), and Gate 1 names the package commit with scope SDD-MOD-01, SDD-KITOFF-01 and SDD-GOD-02, in one-person mode; his words are recorded.
4. The analyst records that the package resolves `rev-v026-baseline-v06`, `sdd-name-delivery` (spec part), `god-unrestricted` (text part) and `team03-third-kind`. The changes of §5 follow adoption.

Until the verdict names the package commit, `status.py --check` on this branch reports the approved files as edited. That is expected for a package candidate.

## 8. For Stephen

- The owner and GOD after a handover (§3): D-065's "S holds GOD while S" and DEC-262's "the new owner holds it only by a grant" disagree. This draft follows D-065 for the new owner and DEC-262 for the outgoing one.
- Service identities with a bearer credential are new to the product (§3). They are the only way to make D-065's agent holder real in the application.
- T-KITOFF01-04 changes `.github/workflows/sdd-gate.yml`, which needs Demo's code-owner approval.

## 9. Review history

None yet.
