---
id: REV-SDD-018
title: Revision v0.18 — change manifest (one-person mode)
date: 2026-11-19
status: draft package for adoption (C-31) and Gate 1; not adopted or approved
derives_from: DEC-282, DEC-283
owner: Stephen Cheng (adoption, Gate 1); Claude (analyst, draft)
---

# Revision v0.18 — one-person mode, carried by the GOD role

Revision v0.18 states DEC-283 in the constitution and changes nothing else. Under v0.8 every gate the approver
contributed to waits for Demo's review of the exact subject (C-11) and for Demo's evidence review (C-35, C-36, C-40).
Under v0.9, while Stephen is the project's only developer, his gate verdict carries the GOD override of those parts in
the same row. The specification, plan, architecture, ADRs, tasks and baselines do not change, and no work package is
added or widened.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/constitution.md` | version 0.9; adoption line names v0.8 DEC-171 and v0.9 proposed under DEC-283. **C-32**: a paragraph "One-person mode" (who may use it, what the verdict row names, what still holds, the controls that remain, how it ends). **C-34**: the compensating-controls sentence says which two controls the override stands in for. **C-35**: the approver records the criterion assessments in that mode. **C-40**: a task is done when the Gate 2 verdict carrying the override accepts it. Traceability row for C-05a and C-32 cites DEC-282 and DEC-283 | DEC-283 |

Not changed: C-10 (two gates), C-11 and C-12 (they already name the GOD override), C-13 (every edit is a revision),
C-15, C-26, C-37 (pull requests, required checks, the independent agent review, Demo's approval of `.github/`,
DEC-066 for main), C-41; `sdd/specs/**`, `sdd/plan/plan.md`, `sdd/plan/architecture.md`, `sdd/plan/adr/**`,
`sdd/tasks/**`; the baselines; the application.

## 2. What it does and does not give

- **Gone:** waiting for a second person at Gate 1 and Gate 2, and at the evidence review between them.
- **Still two gates.** Gate 1 is Stephen's approval of the exact package before work; Gate 2 his acceptance of the
  exact delivery. Each is one row. Making them one gate changes baseline D-007 and is not in this revision.
- **Still there:** the required checks `gate` and `review-evidence`; the independent agent review of code pull
  requests with no finding of medium or higher open; exact subjects and hashes; every criterion needs its evidence.
- **`.github/` still needs Demo's code-owner approval.** Three other accounts hold push (DEC-130); without the rule
  a pull request could change the workflow that produces the required checks.
- **Deployment on merge** needs no text here: C-26 already lets a GOD holder record a standing authorization naming
  the scope. It is a separate decision row, naming the environments.

## 3. The verdict row in one-person mode

The usual gate tokens, plus one `override:` token per rule and the subject, signed by Stephen:

`gate:2 verdict:accept subject:<commit> override:C-11 override:C-12 override:C-35 override:C-36 override:C-40`

`sdd/tools/status.py` already lists every `override:` row and fails one not signed by a holder in `roles.god`.

## 4. Path to governing

1. Stephen reads this annex and the diff of `sdd/constitution.md`.
2. Adoption of constitution v0.9 (C-31) and the Gate 1 verdict naming the package commit, the verdict carrying
   `override:C-11` under v0.8's C-32 in place of Demo's review of this package.
3. A decision row by Stephen as organization owner recording that the project is in one-person mode.
4. Merge; custody tag `gate1-v018-<commit>` by Stephen.
5. `AGENTS.md` restated to v0.9.
