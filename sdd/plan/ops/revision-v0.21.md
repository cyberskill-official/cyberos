---
id: REV-SDD-021
title: Revision v0.21 — change manifest (spec debt DEC-293 and DEC-295, package candidate 1)
date: 2026-11-27
status: draft package for Gate 1 in one-person mode; not approved
derives_from: DEC-293, DEC-295
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: rev/v0.21-2026-11-27
---

# Revision v0.21 — restating DEC-293 and DEC-295

Two decisions of the UX round left text in the approved subject that no longer reads as decided:
`spec-debt-DEC-293` (plan §16 still names element Kim and variant steel, which design system major 3 does not have)
and `spec-debt-DEC-295` (spec AC-71 and plan §6 row 71 say nothing under the domain layer differs, while the export's
schema-migration constant follows the newest migration). A gate verdict waits while spec debt is open
(REC-AUDIT-002 F-07), so the SDD-UX-01 Gate 2 answer Stephen gave on 2026-11-27 (PRG-2230) is recorded only after this
revision states both. This revision restates; it adds and removes nothing beyond the two recorded decisions.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.13. §15 AC-71: the domain layer is unchanged except the export's schema-migration constant, which names the newest migration | DEC-295 |
| `sdd/plan/plan.md` | version 0.18 (derives from spec v0.13). §6 row 71: the same exception, naming `SCHEMA_MIGRATION` in `export.ts`. §16 "Design system": major 3 has no element or variant; the default look, light theme, the identity CyberOS Agent Spine by name only; DEC-223's element and variant end with major 2 | DEC-295, DEC-293 |
| `sdd/tasks/tasks.md` | version 0.18 (derives from spec v0.13, plan v0.18). §1: row "v0.21 package" | DEC-293, DEC-295 |

Not changed: `sdd/constitution.md`, `sdd/plan/architecture.md`, `sdd/plan/adr/**`, the baselines, every other
requirement, criterion, plan row and task. Nothing under `app/` is touched: the application already does what both
decisions say (T-UX01-01 removed the two attributes, PRG-2148; T-UX01-04 set the constant, PRG-2160), and Demo's
evidence review read both as decided exceptions (PRG-2228).

## 2. Version numbers and revision v0.19

Revision v0.20's §8 reserved spec v0.13, plan v0.18 and tasks v0.18 for revision v0.19 (keys and application shells),
whose package does not exist yet. This revision takes those numbers; v0.19, when drafted, builds on this package and
takes the next ones (spec v0.14, plan v0.19, tasks v0.19), its criteria from AC-73 and its tasks from §27 as planned.

## 3. Path to governing (one-person mode, REV-SDD-018 §3)

1. Stephen reads this annex and the diff: `git diff 2ff2d5636 <package commit> -- sdd/specs sdd/plan/plan.md sdd/tasks`.
2. The analyst records that the package states both debts (`resolves:spec-debt-DEC-293` and
   `resolves:spec-debt-DEC-295` by the package commit), then asks for the Gate 1 verdict naming the package commit,
   scope SDD-UX-01, in one-person mode; Stephen's words are recorded.
3. With no spec debt open, the SDD-UX-01 Gate 2 verdict is recorded from Stephen's answer of 2026-11-27 (PRG-2230) on
   the same delivery digest 6d188b60.
4. The agent pushes the branch, opens the pull request and merges on the checks; Stephen tags `gate1-v021-<commit>`.

Until the verdict names the package commit, `status.py --check` on this branch reports the approved files as edited;
that is expected for a package candidate.

## 4. Package candidate 1 (2026-11-27)

Commit `e9e154cd5c556e6d883637bb8ac6ddf5a7bad73e` on `rev/v0.21-2026-11-27`, from `records/ux01-gate2` 2ff2d5636
(which carries `impl/first-wave` 560d987c and its read-backs). Subject SHA-256 at that commit
(`git show <commit>:<path> | shasum -a 256`):

| File | SHA-256 |
|---|---|
| `sdd/specs/sdd-first-gui/spec.md` (v0.13) | `a3de28de356e164b65be3ac0caa31e4345149240e6aafb20b1ca96f6154728b5` |
| `sdd/plan/plan.md` (v0.18) | `f822cc68e4bb7cee787913f9b5bc58711375cdd2c2f4a1fecbf94642bce58db6` |
| `sdd/tasks/tasks.md` (v0.18) | `214e2ac0f6bfd68be37ebb725a365fe7dafc6ed55e2a5315653996cd80213c2f` |
| `sdd/constitution.md` (unchanged) | `495add14399ef478eea8f271496dc5f2d19717903ea11087605935df036d1453` |
| `sdd/plan/architecture.md` (unchanged) | `5e4ae61fe57adb3e8acc56963d93f9125f2deecbfcaddefea6dded36dfe08537` |

The diff against 2ff2d5636 on the three files is nine lines: the three version lines, the two `derives_from` lines,
spec AC-71, plan §6 row 71, plan §16's design-system sentence, and the new tasks §1 row. No agent pre-review round was
run on this candidate.
