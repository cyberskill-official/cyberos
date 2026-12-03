---
id: REV-SDD-026-1
title: Revision v0.26.1 - change manifest (the operator's upgrade a declared core writer; the lock order stated)
date: 2026-12-03
status: approved at Gate 1 by DEC-364 on 2e26ee5bb (candidate 7, review rounds 1 to 6 answered, §5)
derives_from: DEC-361 (Stephen: fix now, through a revision, MOD-01 review round 6 M2); DEC-360 (Gate 1 of revision v0.26); SDD-MOD-01 review round 3 M-A (lock order); REQ-MOD-05
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/revision-v0261-2026-12-03
---

# Revision v0.26.1 - the upgrade with a module off

REQ-MOD-05 keeps the operator's upgrade working while a module is off. ADR-014 points 1 and 6 named only `end_admission`, the owner's handover and the restore path as core writers, so a migration with any statement that inserts, updates or deletes rows of an SDD record kind would be refused `[module:sdd:off]` by the statement-level trigger of migration 0144 while SDD is off, and the upgrade would fail at its apply step. The SDD-MOD-01 build found it (review round 6, M2); Stephen chose to fix it now through a revision rather than carry it as a known limit (DEC-361).

The same revision states the lock order the build uses. ADR-015 point 2 and ADR-016 point 3 said the stream's lock is taken second; the build takes three locks, the GOD record's, the module switch's (`module:switch`, added by review round 2, H1) and the stream's, in that order (SDD-MOD-01 review round 3, M-A).

It is a restatement within the approved scope of SDD-MOD-01 and, for the lock-order sentences of ADR-016 points 2 and 3 and plan §24 only, of SDD-GOD-02, which it binds and to which it adds no work: no requirement, criterion or task is added or removed, no package is added or widened, and nothing under `app/` or `sdd/tools/` changes here.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/plan/adr/ADR-014-module-declaration-and-switch.md` | point 1: `coreWriters` entries carry a kind, `function` (`end_admission`, the handover) or `owner session` (`restore`, `upgrade`); point 2: `set_module_state` takes `module:switch` exclusive; point 4: the two ways the trigger accepts a core writer, the switch lock taken shared, the lock order; point 6: backups, restores and upgrades | DEC-361; M-A |
| `sdd/plan/adr/ADR-015-module-publication-stream.md` | point 2: the lock order GOD record, module switch, stream; point 4: the upgrade in the list of core writers | DEC-361; M-A |
| `sdd/plan/adr/ADR-016-god-record.md` | point 3: the lock order sentence | M-A |
| `sdd/specs/sdd-first-gui/spec.md` | version 0.19; REQ-MOD-09's core-writer sentence names the upgrade and how each kind is accepted; §16 a "Decided for SPEC v0.19" note | DEC-361 |
| `sdd/plan/plan.md` | version 0.24 (derives from spec v0.19); §22 mechanism, state rule clause 3, planned migrations and residual risks; §24 lock order; §6 rows MOD-03 (a non-owner session marked `restore` or `upgrade` is refused) and MOD-04 (an upgrade with `sdd` off applies a migration that writes SDD records) | DEC-361; M-A |
| `sdd/tasks/tasks.md` | version 0.24 (derives from spec v0.19, plan v0.24); §1 row "v0.26.1 package"; T-MOD01-03 (the writers' kinds, the owner-session rule, the switch lock; `modules.ts` in its files), T-MOD01-04 (the upgrade check), T-MOD01-05 (the stream's lock last) | DEC-361; M-A |

Not changed: the constitution (v0.11 draft as approved by DEC-360), `architecture.md`, every other ADR, the baselines, and every requirement, criterion, plan row and task not named above. Each changed passage carries the mark "revision v0.26.1", "SPEC v0.19" or "tasks v0.24".

## 2. How the upgrade's writes stay unforgeable

The settled rule (ADR-014 point 4). A core writer is accepted in one of two ways, by its declared kind:

- A function writer (`end_admission`, `hand_over_org_admin`) marks its own transaction `cyberos.core_write = <its name>`, transaction-scoped. As approved in v0.26: the functions are granted to service_role only, set the flag themselves, take no flag argument, and a route runs one function per transaction through PostgREST, which does not expose the setting.
- An owner-session writer (`restore`, `upgrade`) is accepted when the session's role is a member of the role that owns the guarded table. The session's role is the `role` setting that `SET ROLE` sets or, when none is set, the login role (`session_user`). A name alone is never enough: a write under the role `service_role` that sets `cyberos.core_write = 'upgrade'` is refused, which plan row MOD-03 now tests.

Why no request can take that role. The deployed application reaches the database only through PostgREST, which logs in as `authenticator` and sets the role `service_role` for each request. A security-definer function changes `current_user` but not the `role` setting, and PostgreSQL refuses `SET ROLE` inside one, so no function a route calls can move its session to the owner's role. The application holds no owner credential: in `app/`, only the installer (`app/installer/*.mjs`) and the operator's scripts (`app/scripts/bootstrap-load.mjs`, `readonly-checks.mjs`, `schema-snapshot.mjs`) open direct connections, all with the database password the operator supplies (checked 2026-12-03 on `impl/sdd-mod-01` at 572aed501).

Why the rule reads the role setting and not only `session_user`. The staging suite logs in as the owner; a rule on `session_user` alone could only be tested there with a second login. With the role setting, a test stands for a route by setting the role `service_role`, as PostgREST does, with no new login. The existing backstop tests do not do that yet: they write as the login role (the owner on staging, a superuser on PGlite), which the new rule accepts, so the build moves them to `service_role` (review round 1, M1; T-MOD01-03, plan row MOD-03). The TRUNCATE case changes meaning: the owner's role passes the module guard (`forbid_truncate` still applies on the tables 0064 and 0073 guard), and with `sdd` off, under `service_role`, a TRUNCATE of every guarded table is refused and leaves the table unchanged, by the guard where the role holds the privilege or by PostgreSQL before it (privilege, or a foreign key such as `submissions`' to `deliveries`); the test asserts the refusal, not which layer gave it, because privileges differ between PGlite and the hosted platform. The guard's staging-reset exit goes: it let any role with `cyberos.staging_reset` on past the module guard, and the reset, which runs as the owner's role, now passes by the owner-session way (review round 5, M-1). Every other test expecting `[module:sdd:off]` from the database moves to `service_role` as well.

Why the upgrade has no mark of its own (the analyst's choice, departing from the wording first proposed). The proposal was that the apply transaction set `cyberos.core_write = 'upgrade'`. The installer's apply step pushes the release's migrations through the pinned Supabase CLI (ADR-009, `app/installer/apply.mjs`, step "push"), which opens its own transactions; apply cannot add a statement to them without changing the migration files, whose bytes the signed release fixes and apply checks by SHA-256 just before the push. Passing the setting as a startup option of the CLI's connection would depend on the connection pooler forwarding it, which nothing here proves. The owner's role is what makes either mark unforgeable, so the rule rests on it alone; the restore keeps the mark it already sets, which changes nothing the trigger decides. The upgrade's entry stays in `coreWriters` so that the declaration lists every writer.

What it costs, stated in plan §22's residual risks. Every session that runs as the owner's role or as a superuser (the platform's administrator role), the operator's own SQL sessions included (the hosting provider's SQL editor, psql), and every job the owner schedules in the database, writes an off module's records unrefused. Such a session can already disable any trigger, so the switch never limited the operator.

What the build changes after Gate 1 (SDD-MOD-01, not this package). `modules.ts`'s `coreWriters` gains `upgrade` and a kind per entry; migration 0144 (not yet on staging) mirrors the kind in `module_core_writers` and `module_write_allowed` applies the two ways; the guard's refusal cases move to the role `service_role` (one through a security-definer function; the staging race through `withSessions` given a role option inside the F-09 helper), one marks such a write `upgrade` and expects `[module:sdd:off]`, the TRUNCATE case is restated, the guard's staging-reset exit (0144 line 127) is removed and its comments (lines 125-126, which say no client role holds the privilege, and the header at line 25) corrected to say the reset passes by the owner-session way, a case under `service_role` with `cyberos.staging_reset` on expects the TRUNCATE refused, the owner-session branch applies only while the table lists such a writer, and a staging check shows each guarded table's owner is the migrations' role; the upgrade test applies, with `sdd` off, a migration that inserts, updates and deletes SDD rows; `docs/guide/operator.md`'s "The upgrade with SDD off" drops its known limit. `apply.mjs` needs no change.

## 3. Facts checked (2026-12-03)

- Approved text at DEC-360's subject a6510aa23, merged to `impl/first-wave` as da3ef0246 (PR #633).
- `0144_module_record_guards.sql` at 572aed501: `module_core_writers (name, does)` with `end_admission`, `hand_over_org_admin`, `restore`; `module_write_allowed` accepts any listed name from any session; `module_record_guard` takes `module:switch` shared; `0143` takes it exclusive in `set_module_state`; `0145` takes `module:events` in `publish_event`.
- `docs/guide/operator.md` "The upgrade with SDD off" states the known limit this revision removes.

## 4. Path to governing (one-person mode)

1. An independent agent reviews this package against DEC-360's approved text, DEC-361 and the code; rounds continue until no finding of medium or higher is open (§5).
2. Stephen reads this manifest and the diff, and gives Gate 1 on the package commit, scope SDD-MOD-01 and SDD-GOD-02 (the latter for the lock-order sentence only), in one-person mode, with the risks of §6 stated before he approves (DEC-350).
3. The analyst records the verdict; the package pull request merges on its checks; the SDD-MOD-01 build takes the change in its next review round.

## 5. Review history

**Round 1** (independent agent, sdd-reviewer, on 79628615b; sdd/records/evidence/revision/v0261-reviews-2026-12-03/round-1.md): no high, 3 medium, 9 low. The PostgreSQL facts of §2 confirmed. All answered in candidate 2:

| Finding | Answer |
|---|---|
| M1 the backstop tests write as the owner | They move to `service_role`, one through a security-definer function, the race through `withSessions` with a role option; TRUNCATE restated. ADR-014 point 4, plan row MOD-03, T-MOD01-03, §2 |
| M2 "no other writer can" | REQ-MOD-09 now says no request can, and names the owner's own sessions as plan §22's residual risk |
| M3 SDD-GOD-02's text changed | Scope names SDD-GOD-02 for the lock-order sentence only, adding no work (header, §4, tasks §1 row) |
| L1 superusers, scheduled jobs | Named in ADR-014 point 4, plan §22 and §6 |
| L2 no refusal code | `[module:sdd:off]` in row MOD-03 |
| L3 ADR-014 status | Points 1, 2, 4 and 6 |
| L4 derives_from | DEC-361 and SPEC v0.19 in ADR-014 to 016 |
| L5 three writers listed | Row MOD-03 adds the upgrade (row MOD-04); the 0144 comment is the build's |
| L6 rows do not drive the branch | The branch applies only while the table lists a writer of kind `owner session` |
| L7 GOD lock before the first write | ADR-015 point 2 |
| L8 table ownership assumed | A staging check of each guarded table's owner (row MOD-03, T-MOD01-03) |
| L9 schema-snapshot.mjs | Added to §2 |

**Round 2** (confirmation, separate agent, on 7eac94c92; round-2.md in the same folder): round 1's findings fixed; no high, 1 medium, 4 low. Answered in candidate 3:

| Finding | Answer |
|---|---|
| M-1 `service_role` keeps TRUNCATE on `deliveries` | Restated (option a, no privilege change in a restating revision): the guard refuses that one; ADR-014 point 4, row MOD-03, T-MOD01-03 |
| L-1 other tests expecting the refusal as the login role | All move to `service_role`, named in ADR-014 point 4 and T-MOD01-03 |
| L-2 `tests/db.ts` | In T-MOD01-03's files |
| L-3 the GOD lock before the first write in SDD-GOD-02's text | ADR-016 point 2 |
| L-4 row MOD-03 | Adds the owner-session branch case |

**Round 3** (confirmation, separate agent, on 6bbf659c9; round-3.md): L-1 to L-4 fixed; M-1 half fixed; no high, 1 medium, 4 low. Answered in candidate 4:

| Finding | Answer |
|---|---|
| M-1 the TRUNCATE on `deliveries` never reaches the guard | Restated: PostgreSQL refuses it before any trigger (foreign key from `submissions`, or privilege on `submissions` with CASCADE); no `[module:sdd:off]` expected. ADR-014 point 4, row MOD-03, T-MOD01-03 |
| L-a installer tests in T-MOD01-03's files | Added |
| L-b TRUNCATE in the trigger's events | ADR-014 point 4 |
| L-c the owner passes the module guard only | `forbid_truncate` still applies, in the three places |
| L-d ADR-015's citation | ADR-016 points 2, 3 and 5 |

**Round 4** (confirmation, separate agent, on 3254a3919; round-4.md): round 3 fixed except the new privilege claim; no high, 1 medium, 1 low. Answered in candidate 5:

| Finding | Answer |
|---|---|
| M-1 `service_role` holds TRUNCATE on most guarded tables on the platform | Restated without per-environment privilege claims: under `service_role` every guarded table's TRUNCATE is refused and the table unchanged, by the guard or before it. ADR-014 point 4, row MOD-03, T-MOD01-03, §2. The 0144 comment is the build's to correct |
| L-1 §2's qualifier | Added |

**Round 5** (confirmation, separate agent, on 563909b12; round-5.md): round 4 fixed; the outcome holds on PGlite and staging while SDD is off; no high, 1 medium, 1 low. Answered in candidate 6:

| Finding | Answer |
|---|---|
| M-1 the guard's staging-reset exit lets any role through | The exit is removed; the reset passes as the owner's role; a case under `service_role` with `cyberos.staging_reset` on expects the refusal; the build list names the exit and the line 125 comment. ADR-014 point 4, row MOD-03, T-MOD01-03, §2 |
| L-1 "while SDD is off" missing | Added in T-MOD01-03 and §2 |

**Round 6** (confirmation, separate agent, on 0b4b04913; round-6.md): round 5 fixed; the staging reset still passes both triggers as the owner's role (db.ts:54-58), PGlite never takes the reset path; nothing of medium or higher open; 2 low. Answered in candidate 7:

| Finding | Answer |
|---|---|
| L-1 the build list names only part of the stale 0144 comments | Lines 125-126 and the header at line 25 named. §2, T-MOD01-03 |
| L-2 "only the operator's scripts run as the owner" against the staging suite | "On an installation", the staging suite named. ADR-014 point 4 |

## 6. Risks of approving in one-person mode (DEC-350)

The verdict would carry Stephen's GOD override of C-11 and the evidence reviewer's parts of C-12, C-35, C-36 and C-40, as DEC-360 did. What that risks: no second person reads the change, so a mistake the independent agent review misses reaches the build; the evidence reviewer named in the records (Demo) has left (DEC-362), so no one but Stephen approves evidence for this scope; and the owner's-role rule above is a deliberate opening of the module guard to the database owner, which a second reader might weigh differently; it also lets superusers and jobs the owner schedules through. Responsibility rests with Stephen as approver and GOD holder.
