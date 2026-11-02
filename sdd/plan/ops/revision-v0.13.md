---
id: REV-SDD-013
title: Revision v0.13 — change manifest and review guide (package candidate 1)
date: 2026-11-02
status: draft package for readiness, RV13 and Gate 1; not reviewed or approved
derives_from: spec-debt-DEC-181 (PRG-1302 session); spec-debt-DEC-195 (PRG-1496); DEC-196, DEC-197, DEC-203; DEC-204 EV1-05
owner: Stephen Cheng (Gate 1); Claude (analyst, draft); Demo (RV13)
branch: rev/v0.13-2026-11-02
---

# Revision v0.13 — two spec debts before the first Gate 2 verdict

Revision v0.13 decides nothing new. It states two recorded decisions the approved text does not yet carry, because the records refuse any gate verdict while a spec debt is open (REC-AUDIT-002 F-07): DEC-181 (the first owner is S only and becomes the first GOD holder by their own recorded grant) and DEC-195 (AC-06 and AC-27 leave the first Gate 2). With them it restates T-READY01-01 to the other first-Gate-2 scope decisions (DEC-196, DEC-197, DEC-203) and corrects one stale plan note (EV1-05 of Demo's review DEC-204). No requirement, criterion, task, dependency or authorized scope is added or removed beyond those decisions. The constitution, architecture, ADRs and baselines are unchanged.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.9; §18 the D-026 qualifying clause says the first owner becomes the first GOD holder by granting GOD to themselves as S, a separate recorded act; REQ-DIST-07 says the first-owner step admits S only, never GOD, and that the grant waits for the GOD-role Gate 2 (DEC-051) | DEC-181 |
| `sdd/plan/plan.md` | version 0.13, derives from SPEC v0.9; §6 row 46: the expired-code test exists (tests/audit4_pairing.test.ts, "AC-46 a code past its 10 minutes is refused"), so "still to be written" is replaced by its name | DEC-204 EV1-05; DEC-121 |
| `sdd/tasks/tasks.md` | version 0.13, derives from SPEC v0.9 and PLAN v0.13; §1 a v0.13 readiness row; §14 T-READY01-01: depends also on SDD-GOD-01, SEC-01, EVID-01, QUAL-01 (DEC-196), T-AIPORT01-02 to -04 judged at a later Gate 2 (DEC-203); deciding evidence AC-01–05, 07–18, 22–26, 28–31, 34–42, 44–56, AC-06 and AC-27 at a later Gate 2 (DEC-195), AC-23 without its forged-authority part (DEC-197) | DEC-195, DEC-196, DEC-197, DEC-203 |

Not changed: `sdd/constitution.md` (v0.8), `sdd/plan/architecture.md`, `sdd/plan/adr/**`, the baselines, `docs/product/**`. AC-43 stays unallocated.

## 2. What the reviewer should examine (RV13, Demo)

1. That the package changes nothing but the items of §1: `git diff f6a4ac80 <package commit> -- sdd/constitution.md sdd/specs sdd/plan sdd/tasks`.
2. Spec §18 and REQ-DIST-07 against DEC-181: S only at the first-owner step, GOD by the owner's own recorded grant, no grant before DEC-051's Gate 2; nothing else in §18 moves.
3. T-READY01-01 against DEC-195, DEC-196, DEC-197 and DEC-203, and against the first Gate 2 delivery manifest's scope (sdd/records/gate2-ready01-delivery.md): the same 48 criteria and the same tasks.
4. Plan §6 row 46 against tests/audit4_pairing.test.ts lines 42 to 43.
5. Subject hashes: run them yourself at the package commit (`git show <commit>:<path> | shasum -a 256`) and paste the output (DEC-147).

## 3. Path to governing, and to the first Gate 2 verdict

1. Readiness: Stephen reads this annex and the diff.
2. C-11 review RV13 by Demo, with the hashes run by the reviewer.
3. Gate 1 verdict by Stephen naming the package commit, scope SDD-READY-01 and SDD-DIST-01 (the packages whose text changes); the analyst session then records `resolves:spec-debt-DEC-181`, `resolves:spec-debt-DEC-195` and `resolves:ev1-05-ac46-note`.
4. The first Gate 2: v0.13 then governs, so the v0.12 manifest is superseded (AC-14). A new delivery manifest names v0.13, with the same delivered commit and the same evidence; Demo confirms it in a short review on that digest; Stephen gives the Gate 2 verdict.

Until the Gate 1 verdict names the package commit, `status.py --check` on this branch reports the approved files as edited; that is expected for a package candidate.

## 4. Package candidate 1 (2026-11-02)

Commit `246d2d187dff8bafbb779b9bae21fc23827e6eb5` on `rev/v0.13-2026-11-02`, from `impl/first-wave` f6a4ac80. Subject SHA-256 at that commit (RV13 recomputes them):

| File | SHA-256 |
|---|---|
| `sdd/constitution.md` (unchanged, v0.8) | `76746cc6e87b659792a906db36d539c045683064e2ae5286237891f1743faa62` |
| `sdd/specs/sdd-first-gui/spec.md` | `08d8d4bbc16f2e3273940e8124076657b0195ff6f86f1a650a37ecab18c1d370` |
| `sdd/plan/plan.md` | `e9c961e51d9c0f8c1ede4eb07152e41735f107e10660bad8918bca8f6045c2d4` |
| `sdd/plan/architecture.md` (unchanged) | `2f52906bed901e9896d4b91fcba46f60359d544b719516f0ce3396c57c1e5029` |
| `sdd/tasks/tasks.md` | `c8d122aa5960679ddf502c5a4c96bd5a00d29feac3ed5e116aec3153e53e5c30` |
