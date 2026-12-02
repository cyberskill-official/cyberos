---
id: REV-SDD-026
title: Revision v0.26 - change manifest (the module core, the kit's off setting, GOD over every rule; baselines v0.6 and v0.7 stated)
date: 2026-12-03
status: package candidate 4, independent review rounds 1 to 3 answered (§9), Gate 1 questions Q-a to Q-c drafted with their recommended answers (§10); not approved
derives_from: DEC-341 (baseline v0.6 accepted, D-046 to D-048, D-064), DEC-342 (batch 4: v0.26 holds the module core and the kit's off setting, v0.27 EVOLVE; package ids SDD-MOD-01, SDD-KITOFF-01), DEC-343 (team03-third-kind), DEC-350, DEC-352, DEC-357 and DEC-358 (GOD over every rule, the append-only GOD record, U-59 A, U-60 A, baseline v0.7 accepted), DEC-359 (SDD first, ordered lists, no dates); open items rev-v026-baseline-v06, sdd-name-delivery, god-unrestricted, team03-third-kind, agent-github-account; sdd/plan/ops/revision-v0.26-outline.md; review round 1 (sdd/records/evidence/revision/v026-reviews-2026-12-03/round-1.md)
owner: Stephen Cheng (Gate 1, adoption of constitution v0.11); Claude (analyst, draft)
branch: analyst/revision-v026-2026-12-03 (local only)
---

# Revision v0.26 - what baselines v0.6 and v0.7 settle for SDD's first group

Baseline v0.6 (DEC-341) made SDD one module on a core, gave S a switch per module, asked for a publication stream later modules read, and gave the kit an off setting. Batch 4 (DEC-342) split the work into two revisions: this one carries the module core and the kit's off setting, v0.27 carries EVOLVE and the first release. Baseline v0.7 (DEC-358) then put GOD over every rule, with an append-only GOD record, and DEC-350 asked that it hold in the product and in this repository. This revision states all three in the specification, plans them, and adds three work packages: SDD-MOD-01, SDD-KITOFF-01 and SDD-GOD-02.

It also closes the text part of `team03-third-kind`: plan §6 row TEAM-03 now names the third kind of edit DEC-343 left open. Constitution v0.11, drafted in parallel, belongs to the same package and governs only once Stephen adopts it (C-31); §1 lists it, and §7 states what must hold before its adoption.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.18; derives_from names baseline v0.7 (DEC-358) extending v0.6 (DEC-341). REQ-SCOPE-04 qualified, REQ-SCOPE-08 added. §2: the G row and the matrix rows for granting GOD and recording an override qualified; rows added for switching a module, registering a service identity, approving a GOD act and reading the GOD record. REQ-ACC-05 and REQ-J05-04 qualified. §5: states Module, GOD holding, GOD act, GOD record entry. §6: the override row qualified, four rows added. §13: the override row qualified, rows "Module off" and "Statement of the risks", REQ-UI-04's `/god` row and the Organization row's Modules tab. §15: AC-35, AC-TEAM-06 and AC-DIST-06 qualified; AC-MOD-01 to 07 and AC-GOD-01 to 05 with the baselines' text; AC-85 to AC-89 added. REQ-TEAM-07, REQ-TEAM-11, REQ-DIST-03, REQ-DIST-12 and REQ-DIST-14 qualified. §16 "Decided for SPEC v0.18". §17 a trace row. New §24 (REQ-MOD-01 to 10), §25 (REQ-KITOFF-01 to 07), §26 (REQ-GOD-01 to 12) | §2 |
| `sdd/plan/plan.md` | version 0.23 (derives from spec v0.18, baseline v0.7). §1: the order of the v0.26 packages (DEC-359). §2: three rows (modules and switch, publication, GOD). §6: rows 35, 62, TEAM-03 and TEAM-06 qualified; rows MOD-01 to MOD-07, GOD-01 to GOD-05 and 85 to 89 added with their paragraph. New §22 (modules), §23 (kit off), §24 (GOD), each with the state rule (DEC-248), planned migrations, order, environments and residual risks | §2 |
| `sdd/constitution.md` | version 0.11, a draft for adoption (C-31): C-02, C-05a, C-06 to C-08, C-14, C-17, C-18, C-30, C-32 and C-37 restated to baselines v0.6 and v0.7; after review round 1, C-34 qualified for the agent account's pull requests (L4), C-37's agent account set before adoption (M13), and C-32's "in this repository" paragraph saying how a directed session is known (H1) | DEC-341, DEC-342, DEC-350, DEC-352, DEC-357, DEC-358 |
| `sdd/plan/adr/ADR-014-module-declaration-and-switch.md` | new, proposed | D-046, D-047 |
| `sdd/plan/adr/ADR-015-module-publication-stream.md` | new, proposed | D-048 |
| `sdd/plan/adr/ADR-016-god-record.md` | new, proposed | D-065, D-066 |
| `sdd/tasks/tasks.md` | version 0.23 (derives from spec v0.18, plan v0.23). §1 row "v0.26 package". New §32 SDD-MOD-01 (T-MOD01-01 to -08), §33 SDD-KITOFF-01 (T-KITOFF01-01 to -05), §34 SDD-GOD-02 (T-GOD02-01 to -08), each with its authorization sentence and phase close | §2 |

Not changed: `sdd/plan/architecture.md`, ADR-001 to ADR-013, the baselines, `docs/**`, `app/**`, `sdd/tools/**`, `sdd/records/**`, and every requirement, criterion, plan row and task not named above. Each changed passage carries the mark "SPEC v0.18", "plan v0.23", "tasks v0.23", "revision v0.26" or, in the constitution, "v0.11".

## 2. Each item, what the text now says, and where

1. The module core (D-046 to D-048; DEC-304, DEC-329 to DEC-331; U-41 A, U-50 A). Spec §24 REQ-MOD-01 to 10 and AC-MOD-01 to 06, AC-85; plan §22; ADR-014, ADR-015; tasks §32. SDD-MOD-01 covers the declaration, S's switch, the guard at every entry with a database backstop, switching on with nothing replayed, the stream and its test reader, the name "Spec-Driven Delivery" (DEC-331), and the SDD release's part of AC-MOD-06.
2. The kit's off setting (D-064; U-49 C, U-57 B; proposals 33 and 35). Spec §25 REQ-KITOFF-01 to 07, AC-MOD-07, AC-86; plan §23; tasks §33. SDD-KITOFF-01 covers the key, the checks while off, the fixture test of AC-MOD-07, CyberOS's refusal and the kit's guide.
3. GOD over every rule (D-065, D-066; DEC-350, DEC-352; U-59 A and U-60 A by DEC-357). Spec §26 REQ-GOD-01 to 12, AC-GOD-01 to 05, AC-87 to AC-89; plan §24; ADR-016; tasks §34. SDD-GOD-02 covers the record and the carried history, service identities and grants, the statement and the act, setting rules aside, change and delete of declared kinds, reading and checking the record, and this repository's checks.
4. This repository under constitution v0.11 (coordinator's points 1 and 2). T-GOD02-07 makes `status.py` check that a decision row with `override:` tokens, a one-person-mode gate verdict row included (baseline v0.7 proposal 6), carries `risks:` and is never edited, and that `[roles] agent_account`, when set, is in `[review] approval_optional_authors` (AC-87). Files: `sdd/tools/status.py`, `test_status.py`, `sdd_config.py`, `test_sdd_config.py`.
5. `team03-third-kind` (DEC-343, PRG-2542). Plan §6 row TEAM-03 allows a third kind of edit: help-link markup that T-DAY01-07 added around unchanged words (`tests/gate2.test.ts:94`, `tests/ui/delivery_gate2_states.test.ts:38-39, 74, 95`, `tests/ui/section13_states.test.ts:88, 142`), and T-TEAM01-11's role-letter edits in the other files (`tests/capabilities.test.ts:82`, `tests/ui/section13_states.test.ts:205`). From SDD-GOD-02 on, an override recorded in those files may also pass the statement step. No requirement or criterion changes for it.

## 3. Choices that are the analyst's

- **Package id SDD-GOD-02.** The brief proposed SDD-GOD-01, but that id is tasks §16's package (D-026, approved under DEC-061). Reusing it would mix two Gate 1 scopes under one name. The new package is SDD-GOD-02 and its tasks are T-GOD02-NN.
- **Service identities.** D-065 lets S grant GOD to an agent, but the product has no identity that is not a person (`users` are Google sign-ins). REQ-GOD-02 adds identities that S registers, stored as `users` rows of kind `service` so every actor column accepts them, each with an expiring, rotatable bearer credential returned once, stored as a digest and never logged, answerable to a named person. Which routes accept the credential is Gate 1 question Q-b (§10); the text drafts the recommended answer.
- **Directed or unattended.** Gate 1 question Q-a (§10); the text drafts the recommended answer: S's mark of a scheduled-job credential, or a direction token a signed-in person creates, decide it, never the agent.
- **The owner and GOD after a handover.** D-065 and proposal 1, accepted in baseline v0.7 (DEC-358) after DEC-262, supersede DEC-262 for who holds GOD: the new S holds GOD as S with no grant, and the outgoing owner keeps their holding until revoked. REQ-GOD-01 and REQ-DIST-14 say so; it is not asked again.
- **Which screens, routes and jobs are SDD's.** REQ-MOD-02 assigns each of today's pages, routes and jobs to `sdd` or `core`; the AI tab is Gate 1 question Q-c (§10), drafted as the core's. The GOD record's nightly check is a new core job. `evolve` is declared with nothing in it until v0.27. A test pins every file to exactly one entry.
- **The Modules tab.** The switch is a fifth tab on the Organization screen. D-047 says only "the organization screen".
- **The guard and its backstop.** The route wrapper, page loader and job routes refuse after sign-in and before any other check, and a trigger on each declared record kind refuses a write that got past them, except in the transaction of a declared core writer (`end_admission`, the handover, the restore path). Changing every database function was the alternative and was not chosen.
- **The stream's contents.** Each event holds the module, kind, time, actor, subject and the record's digest, never the content. It is written by an insert-or-update trigger on each declared kind, publishing only the declared insert or change of state, under one advisory lock taken after the GOD record's, so `seq` follows commit order.
- **The kit's key is `[kit] off = true`.** `kit.py state` names the commit on the base branch that turned it off. CyberOS's refusal is a step of its own gate workflow only, in no kit template or tool, so other projects keep the setting (REQ-KITOFF-06).
- **The GOD act's general path.** One set-aside function, true only for an act applying in the current transaction, sits in every guard and every immutability trigger, and every existing refusal gets a declared code; an act names a set of codes; read, change and delete exist for every declared record kind, a delete's dependents and what stays named in the statement. `record_override` becomes a GOD act, so recording an override needs the statement. The codes of U-60 A and the record's own are never accepted.
- **Carried history.** The existing grants, revocations and overrides are carried into the GOD record as entries of kind `carried`, in time order, before any new entry. Without them, the record would begin with no history (AC-88).
- **The statement's text kept in the entry** with its digest, so a reader sees what the approver confirmed.
- **The `/god` screen** for S and holders, plus the entries on a project for its members (REQ-GOD-08).
- **AC-MOD-06** is restated in the spec, and its check of the first release's notes belongs to revision v0.27 (D-063). T-MOD01-07 checks only the SDD release's part (plan §6 row MOD-06).
- **`agent_account` is checked by T-GOD02-07 and set before adoption.** The tool support is a task in SDD-GOD-02, because it is code with tests. DEC-342 makes the account due before constitution v0.11 is adopted, so creating it and setting `agent_account` and `approval_optional_authors` in `sdd/sdd.toml` is a setup step after T-GOD02-07 merges and before adoption, and `enforcement.god_risks_from_dec` is set in the adoption's own change (§7), and C-37 stays bound to the `agent_account` key.
- **Planned migration numbers** 0143 to 0145 (SDD-MOD-01: the switch, the guards, the stream) and 0146 to 0150 (SDD-GOD-02) assume this merge order. Each task takes the next free number at merge, as the plan already says for every package. SDD-KITOFF-01 has no migration.

## 4. Not taken into this revision

- **EVOLVE and the first release** (D-049 to D-063): revision v0.27, by DEC-342 answer 1.
- **`team12-latest-version`**: no decision covers it, so it stays open for its own answer.
- **CHAT** (DEC-359): recorded as a later module; nothing here declares it.
- **Declined limits on GOD** (DEC-350, DEC-352, DEC-357): irreversible acts waiting for the owner, no role while reading outside text, deleting an entry with a mark (B) or after a warning (C), U-59 B and C, and U-60 B and C. None is planned.

## 5. Changes that follow adoption of constitution v0.11

These are not part of this package's approved subject. They are made after Stephen adopts v0.11, each by its own reviewed change.

1. `AGENTS.md` lines 95 and 96 say a GOD override is a human action only and agents never invoke it. They are reworded to match C-32 v0.11, where an agent may hold GOD by S's grant and act under it, a directed session being a fact the agent cannot set.
2. `docs/guide/agent.md`, this repository's guide for agent sessions, says the same (review round 1, L10).

The `sdd/sdd.toml` values are not here: `agent_account` and `approval_optional_authors` precede adoption, and `enforcement.god_risks_from_dec` is set in the adoption's own change (§7).

## 6. Facts checked (2026-12-03, on `analyst/revision-v026-2026-12-03` at 1334cc171)

- 142 migrations, the latest `app/supabase/migrations/0142_team_proof_offered_case.sql`.
- `app/vercel.json` declares six jobs: export, mirror, inference, notices, health check, journal check.
- The schema snapshot has `god_holders`, `overrides`, `record_override`, `grant_god`, `revoke_god`, `is_current_god`, `override_rules()` (C-10, C-11, C-12, C-26, C-06-membership), `journal` with chained digests, `org_admins` and `separation_settings`. No table holds a service identity.
- The Organization screen's tabs are People, Projects, AI and Maintenance.
- `sdd/tools/kit.py` has `_PIN_KEYS = ("package","version","sha256","signer")` and refuses an unknown `[kit]` key; the kit's templates include `sdd-gate.yml`, `review-evidence-installed.yml` and `kit-update.yml`; `sdd/sdd.toml` has no `[kit]` table.
- Tasks §16 is SDD-GOD-01 (D-026, DEC-061).
- The export job runs every 30 minutes and the mirror hourly (`app/vercel.json`); `end_admission` writes `memberships`, `devices`, `inference_jobs`, `allowance_reservations`, `provider_keys` and `god_holders`; about 60 foreign keys point at `users(id)`; an installed kit writes three workflow files, `sdd-gate.yml`, `review-evidence.yml` and `kit-update.yml` (`sdd/tools/sdd_init.py` lines 385 to 416); `kit.py` line 135 refuses an unknown `[kit]` key; `sdd_config.py` refuses unknown keys, so `agent_account` needs T-GOD02-07 before it is set.
- Baseline v0.7 risks R-54 (an agent with GOD led by hostile text), R-55 (an unrecoverable deletion), R-56 (the record altered outside the application); baseline v0.6 R-40, R-41 and R-50.

## 7. Path to governing (one-person mode, REV-SDD-018 §3)

1. An independent agent reviews this package and constitution v0.11 against the baselines, DEC-341 to DEC-359 and the code (C-37's reviewer, high effort). Round 1's findings are answered in §9; later rounds follow until no finding of medium or higher is open.
2. Stephen reads this manifest and the diff of `sdd/specs`, `sdd/plan`, `sdd/tasks` and `sdd/constitution.md`, and answers Q-a to Q-c (§10) in one batch with his Gate 1 (DEC-333).
3. Gate 1 names the package commit with scope SDD-MOD-01, SDD-KITOFF-01 and SDD-GOD-02, in one-person mode; his words are recorded. An answer other than a recommendation is stated in the text by the analyst before any task it touches starts.
4. Preconditions of adopting constitution v0.11 (DEC-342; review round 1, M13): T-GOD02-07 has merged; the agent sessions' GitHub account exists (open item `agent-github-account`); one reviewed change sets `[roles] agent_account` to its login and adds that login to `[review] approval_optional_authors`. Then Stephen adopts v0.11 (C-31), and the change that records the adoption also sets `enforcement.god_risks_from_dec` to the adoption's own row, so the key never names a row that does not exist (review round 2, N8). Until then C-37 v0.10 governs.
5. The analyst records that the package resolves `rev-v026-baseline-v06`, `sdd-name-delivery` (spec part), `god-unrestricted` (text part) and `team03-third-kind`. The changes of §5 follow adoption.

Until the verdict names the package commit, `status.py --check` on this branch reports the approved files as edited. That is expected for a package candidate.

## 8. For Stephen

- Q-a, Q-b and Q-c (§10), answered with Gate 1.
- Service identities with a bearer credential are new to the product. They are the only way to make D-065's agent holder real in the application.
- T-KITOFF01-04 changes `.github/workflows/sdd-gate.yml`, which needs Demo's code-owner approval.
- The agent account must exist before constitution v0.11 is adopted (§7 step 4).

## 9. Review history

**Round 1** (independent agent, sdd-reviewer, on cd914c128; sdd/records/evidence/revision/v026-reviews-2026-12-03/round-1.md): 5 high, 16 medium, 10 low. All answered in the next draft:

| Finding | Answer |
|---|---|
| H1 the agent decides directed or unattended | Decided by facts the agent cannot set: S's unattended mark on a credential, or a direction token a signed-in person creates; else `direction_missing`. REQ-GOD-09, ADR-016 point 3, plan row GOD-04, T-GOD02-03, C-32; Q-a |
| H2 no actor storage for an identity | `users.kind` (`person`, `service`); a service row is never signed in or admitted. REQ-GOD-02, ADR-016 point 1, migration 0147, T-GOD02-02, row GOD-01 |
| H3 the off trigger blocks `end_admission`; no revocation entry | Declared core writers mark their transaction and the trigger accepts them; every end of a holding appends a revocation entry. REQ-MOD-09, REQ-GOD-01, ADR-014 point 4, ADR-016 point 2, plan §22 and §24, T-MOD01-03, T-GOD02-02, rows MOD-03, MOD-04, GOD-01 |
| H4 removal of the newest entries undetected | Gap-free numbers; the newest number and digest written into every export manifest, the backup's included; checked against that anchor. REQ-GOD-07, ADR-016 point 5, T-GOD02-01, T-GOD02-06, row GOD-03 |
| H5 limits on GOD for agents | The credential is accepted on every route; the membership and role rules an identity fails are declared codes a GOD act may set aside. REQ-GOD-02, ADR-016 point 1, T-GOD02-02, rows GOD-01, GOD-05; Q-b |
| M1 the chain check and the GOD export were SDD's | A core nightly job route `/api/v1/ops/god-check` and the core's GOD record export. REQ-MOD-02, REQ-GOD-07, ADR-016 points 5 and 6, T-GOD02-06 |
| M2 publication on insert only | `AFTER INSERT OR UPDATE`, publishing the declared change of state. REQ-MOD-08, ADR-015 point 2, T-MOD01-05, row MOD-05 |
| M3 `god_record_entry` at MOD-01's gate | Declared by T-GOD02-01, which depends on T-MOD01-05; checked under row GOD-03 |
| M4 migration order reversed | 0144 guards (T-MOD01-03), 0145 stream (T-MOD01-05). Plan §22, tasks §32 |
| M5 workflow file names | The three an installed kit writes. REQ-KITOFF-03, plan §23, tasks §33 |
| M6 proposal 35's rule missing from the mechanism | In plan §23 and T-KITOFF01-02 |
| M7 CyberOS's refusal in a kit tool | A step of CyberOS's own workflow only. Plan §23, T-KITOFF01-04, row 86 |
| M8 two code lists | One list in REQ-GOD-11, declared in `god.ts`, read by `errors.ts`. Plan §24 clause 1, ADR-016 point 4, T-GOD02-01 |
| M9 one rule code, no read path | A set of codes per act; `god_read` with its result to holder and approver only. REQ-GOD-05, ADR-016 points 3 and 4, T-GOD02-05, row GOD-02 |
| M10 undeclared tables and raises | A schema scan of every table and every `raise`. REQ-GOD-05, AC-89, T-GOD02-04, row 89 |
| M11 replay of an applied act | State `applying` tied to `txid_current()`. REQ-GOD-11, ADR-016 points 3 and 4, T-GOD02-03, T-GOD02-04, row GOD-02 |
| M12 delete's reach | Dependents of declared kinds deleted and listed; copies outside the database and the journal's chained copy stated. REQ-GOD-05, ADR-016 point 4, T-GOD02-05 |
| M13 account due before adoption | A precondition of adoption (§7 step 4); C-37 says the key is set before adoption |
| M14 `enforcement.god_risks_from_dec` unnamed | Named in AC-87, row 87, T-GOD02-07, ADR-016 point 7, §7 step 4 |
| M15 constitution missing from §1 | Row added; "Not changed" corrected |
| M16 credential lifecycle | Expiry, rotation, revocation entries, never logged. REQ-GOD-02, ADR-016 point 1, T-GOD02-02, row GOD-01; Q-b |
| L1 mirror hourly | REQ-MOD-02 |
| L2 order sentence | Its own bullet in plan §1, with what depends on what and no claim about 1.0.0 |
| L3 v0.6 sha256 | In the plan and tasks headers |
| L4 C-34 | Qualified for the agent account's pull requests |
| L5 refusal before sign-in; navigation | After sign-in; navigation and links hidden. REQ-MOD-09, ADR-014 point 3, T-MOD01-03, row 85 |
| L6 lock order | The GOD record's lock first, the stream's second. ADR-015 point 2, ADR-016 point 3, plan §22 and §24 |
| L7 matrix marks | The four new §2 rows use the matrix's own marks |
| L8 full history; older `kit.py` | REQ-KITOFF-02, plan §23, T-KITOFF01-02, T-KITOFF01-05 |
| L9 "the only GOD holder" | Qualified in the §2 matrix row |
| L10 `agent.md` | Out of T-GOD02-08; changed after adoption (§5) |

**Round 2** (the same reviewer, confirmation, on cd9d74f6f; sdd/records/evidence/revision/v026-reviews-2026-12-03/round-2.md): all 31 round-1 findings confirmed fixed; 4 new medium and 5 new low, all answered in the next draft:

| Finding | Answer |
|---|---|
| N1 core writers publish SDD events while SDD is off | The publishing trigger publishes nothing while the kind's module is off. ADR-015 point 4, REQ-MOD-04, row MOD-03, T-MOD01-05 (with a test) |
| N2 a restore breaks the anchor check | A restore appends a `restore` entry citing the backup and its head, which later checks use as anchor. REQ-GOD-06, REQ-GOD-07, ADR-016 point 5, row GOD-03, T-GOD02-06 (`app/installer/restore-export.mjs`) |
| N3 `god_act_results` keeps content | Removed: a GOD read's result is only in the response to the holder and approver; nothing is kept. REQ-GOD-05, ADR-016 point 4, plan §24, T-GOD02-05, row GOD-02 |
| N4 rotation written as a revocation | A separate entry kind `credential`; revocation only when the holding ends. REQ-GOD-01, REQ-GOD-02, REQ-GOD-06, ADR-016 points 2 and 5, plan §24, T-GOD02-02, row GOD-01 |
| N5 token bound to the session in one text only | The token covers one session id in REQ-GOD-09, ADR-016 point 3, T-GOD02-03 and row GOD-04 |
| N6 direct writes of `god_acts.state` | A trigger on `god_acts` allows only the declared state changes, made by the act functions. ADR-016 point 3, REQ-GOD-11, plan §24, T-GOD02-03, row GOD-02 |
| N7 "applied" in REQ-GOD-11 | Now "applying in the current transaction" |
| N8 the key names a row not yet written | Set in the adoption's own change, to the adoption's row. §7 step 4, ADR-016 point 7, plan §24, T-GOD02-07 |
| N9 a route-level check without a declared code | `_lib.ts` passes an identity's actor to the database function and makes no admission or membership check of its own for it. ADR-016 point 1, plan §24, T-GOD02-02 |

**Round 3** (the same reviewer, confirmation, on 13940fabe; sdd/records/evidence/revision/v026-reviews-2026-12-03/round-3.md): all nine round-2 findings confirmed fixed; 1 new medium and 3 new low, all answered in the next draft:

| Finding | Answer |
|---|---|
| P1 a forged `restore` entry reopens removal of the newest entries | A `restore` entry is the anchor only when the backup manifest it cites exists outside the database with the same head; after a newer backup, that backup's head is the anchor. REQ-GOD-07, ADR-016 point 5, plan §24, T-GOD02-06, row GOD-03 (forged-restore case) |
| P2 "newer" undefined | The `restore` entry wins only when it is later in time than the newest backup. Same places |
| P3 how the `god_acts` trigger knows its caller | A transaction-scoped flag `cyberos.god_act_fn` only the act functions set, as ADR-014 point 4. ADR-016 point 3, plan §24, T-GOD02-03 |
| P4 an off module's core-writer change never published | Stated in REQ-MOD-07 and plan §22's residual risks (R-41) |

## 10. Questions with Gate 1

Each is drafted into the text with its recommendation; Stephen answers them in one batch with his Gate 1 (DEC-333).

**Q-a. How is a directed act of an agent told apart from an unattended one (review H1)?**
- (a) By facts the agent cannot set. A credential S marks as "unattended (scheduled job)" at registration acts only under the standing statement, with S as approver of record. Any other agent act carries a direction token that a signed-in person creates for that session, and that person approves it. Trade-off: one more step for a person who directs an agent (creating the token), and S must mark scheduled jobs when registering them; in return a session led by hostile text cannot skip the approval.
- (b) Every agent act waits for a person's approval. Trade-off: the simplest to verify, but it is the form of U-59 that Stephen declined (U-59 B, DEC-357), and scheduled jobs could not act.
- (c) The agent declares which case applies. Trade-off: no extra step, but an agent led by hostile text declares "unattended" and the act runs with no person looking (R-54). Rejected.
- Recommendation: (a).

**Q-b. Which routes accept a service identity, and what is its credential's lifecycle (review H5, M16)?**
- (a) An identity holding GOD is accepted on every route, as D-065 asks (no restriction); the membership and role rules it would otherwise fail are declared codes that a GOD act may set aside. The credential has an expiry S sets at registration, and S rotates it; retiring an identity or ending a credential that held GOD is a revocation entry in the GOD record; the credential is never written to `request_log` or any log. Trade-off: a leaked credential of a holder acts as that holder on every route until it expires or S ends it; the expiry, rotation and the GOD record limit how long and show what it did.
- (b) A route list per identity. Trade-off: a smaller reach for a leaked credential, but it is a limit on GOD, which Stephen declined (DEC-350: "no restriction"), and every new route would need a list change.
- Recommendation: (a).

**Q-c. Is the Organization screen's AI tab SDD's or the core's?**
- (a) The core's. D-047 keeps the organization and administration screens while a module is off, and EVOLVE may need AI policy with SDD off. Trade-off: the tab shows AI profiles that today only SDD uses, also while SDD is off.
- (b) SDD's. Trade-off: the tab hides with SDD, so AI policy cannot be read or changed while SDD is off, which D-047's "organization and administration screens always stay" may forbid.
- Recommendation: (a).
