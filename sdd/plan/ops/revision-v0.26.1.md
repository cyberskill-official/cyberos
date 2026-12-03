---
id: REV-SDD-026-1
title: Revision v0.26.1 - change manifest (the operator's upgrade a declared core writer; the lock order stated)
date: 2026-12-03
status: package candidate 1; not approved
derives_from: DEC-361 (Stephen: fix now, through a revision, MOD-01 review round 6 M2); DEC-360 (Gate 1 of revision v0.26); SDD-MOD-01 review round 3 M-A (lock order); REQ-MOD-05
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/revision-v0261-2026-12-03
---

# Revision v0.26.1 - the upgrade with a module off

REQ-MOD-05 keeps the operator's upgrade working while a module is off. ADR-014 points 1 and 6 named only `end_admission`, the owner's handover and the restore path as core writers, so a migration with any statement that inserts, updates or deletes rows of an SDD record kind would be refused `[module:sdd:off]` by the statement-level trigger of migration 0144 while SDD is off, and the upgrade would fail at its apply step. The SDD-MOD-01 build found it (review round 6, M2); Stephen chose to fix it now through a revision rather than carry it as a known limit (DEC-361).

The same revision states the lock order the build uses. ADR-015 point 2 and ADR-016 point 3 said the stream's lock is taken second; the build takes three locks, the GOD record's, the module switch's (`module:switch`, added by review round 2, H1) and the stream's, in that order (SDD-MOD-01 review round 3, M-A).

It is a restatement within SDD-MOD-01's approved scope: no requirement, criterion or task is added or removed, no package is added or widened, and nothing under `app/` or `sdd/tools/` changes here.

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

Why no request can take that role. The deployed application reaches the database only through PostgREST, which logs in as `authenticator` and sets the role `service_role` for each request. A security-definer function changes `current_user` but not the `role` setting, and PostgreSQL refuses `SET ROLE` inside one, so no function a route calls can move its session to the owner's role. The application holds no owner credential: in `app/`, only the installer (`app/installer/*.mjs`) and the operator's scripts (`app/scripts/bootstrap-load.mjs`, `readonly-checks.mjs`) open direct connections, all with the database password the operator supplies (checked 2026-12-03 on `impl/sdd-mod-01` at 572aed501).

Why the rule reads the role setting and not only `session_user`. The staging suite connects as the owner and stands for a route by setting the role `service_role`, as PostgREST does; a rule on `session_user` alone would let those writes through and the backstop tests would pass for the wrong reason, or would need a second login on staging. The role setting keeps them refused with no new login.

Why the upgrade has no mark of its own (the analyst's choice, departing from the wording first proposed). The proposal was that the apply transaction set `cyberos.core_write = 'upgrade'`. The installer's apply step pushes the release's migrations through the pinned Supabase CLI (ADR-009, `app/installer/apply.mjs`, step "push"), which opens its own transactions; apply cannot add a statement to them without changing the migration files, whose bytes the signed release fixes and apply checks by SHA-256 just before the push. Passing the setting as a startup option of the CLI's connection would depend on the connection pooler forwarding it, which nothing here proves. The owner's role is what makes either mark unforgeable, so the rule rests on it alone; the restore keeps the mark it already sets, which changes nothing the trigger decides. The upgrade's entry stays in `coreWriters` so that the declaration lists every writer.

What it costs, stated in plan §22's residual risks. Every session that runs as the owner's role, the operator's own SQL sessions included (the hosting provider's SQL editor, psql), writes an off module's records unrefused. Such a session can already disable any trigger, so the switch never limited the operator.

What the build changes after Gate 1 (SDD-MOD-01, not this package). `modules.ts`'s `coreWriters` gains `upgrade` and a kind per entry; migration 0144 (not yet on staging) mirrors the kind in `module_core_writers` and `module_write_allowed` applies the two ways; the guard's database tests keep standing for a route by the role `service_role`, and one marks such a write `upgrade` and expects the refusal; the upgrade test applies, with `sdd` off, a migration that inserts, updates and deletes SDD rows; `docs/guide/operator.md`'s "The upgrade with SDD off" drops its known limit. `apply.mjs` needs no change.

## 3. Facts checked (2026-12-03)

- Approved text at DEC-360's subject a6510aa23, merged to `impl/first-wave` as da3ef0246 (PR #633).
- `0144_module_record_guards.sql` at 572aed501: `module_core_writers (name, does)` with `end_admission`, `hand_over_org_admin`, `restore`; `module_write_allowed` accepts any listed name from any session; `module_record_guard` takes `module:switch` shared; `0143` takes it exclusive in `set_module_state`; `0145` takes `module:events` in `publish_event`.
- `docs/guide/operator.md` "The upgrade with SDD off" states the known limit this revision removes.

## 4. Path to governing (one-person mode)

1. An independent agent reviews this package against DEC-360's approved text, DEC-361 and the code; rounds continue until no finding of medium or higher is open (§5).
2. Stephen reads this manifest and the diff, and gives Gate 1 on the package commit, scope SDD-MOD-01, in one-person mode, with the risks of §6 stated before he approves (DEC-350).
3. The analyst records the verdict; the package pull request merges on its checks; the SDD-MOD-01 build takes the change in its next review round.

## 5. Review history

Filled in after each round.

## 6. Risks of approving in one-person mode (DEC-350)

The verdict would carry Stephen's GOD override of C-11 and the evidence reviewer's parts of C-12, C-35, C-36 and C-40, as DEC-360 did. What that risks: no second person reads the change, so a mistake the independent agent review misses reaches the build; the evidence reviewer named in the records (Demo) has left (DEC-362), so no one but Stephen approves evidence for this scope; and the owner's-role rule above is a deliberate opening of the module guard to the database owner, which a second reader might weigh differently. Responsibility rests with Stephen as approver and GOD holder.
