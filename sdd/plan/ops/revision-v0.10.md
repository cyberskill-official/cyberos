---
id: REV-SDD-010
title: Revision v0.10 — change manifest and review guide (package candidate 1)
date: 2026-10-20
status: draft package for readiness, RV10 and Gate 1; not adopted, reviewed or approved
derives_from: RV9-02 (Demo's RV9 review on #314, PRG-1045); spec-debt-ui02-badge (PRG-1056); DEC-153; DEC-156
owner: Stephen Cheng (Gate 1); Claude (analyst, draft); Demo (RV10)
---

# Revision v0.10 — two recorded debts

Revision v0.10 pays two recorded debts of revision v0.9 and decides nothing new: the plan's verification map and the pilot tasks' Files column are completed (RV9-02), and the spec's override badge is restated to the wording the app ships under REQ-UI-02 (spec-debt-ui02-badge). No requirement, criterion, task or scope is added or removed. The constitution and the baselines are unchanged.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.7; §13 row "GOD override recorded": the badge reads `<decision> — <rule> overridden by <holder> (<time>)` with the rule in plain words, and its one-click detail holds the rationale, the rule identifier and that the override was recorded under the GOD role; places (revision, package, delivery, project home) and the count on project home unchanged | spec-debt-ui02-badge (PRG-1056); REQ-UI-02, AC-55 |
| `sdd/plan/plan.md` | version 0.10, derives from SPEC v0.7; §6 rows 47 to 56, restating the deciding checks of tasks §21 and naming their tests; footnote names SPEC v0.6 for rows 47 to 56 and spec §15 v0.7 as governing | RV9-02 |
| `sdd/tasks/tasks.md` | version 0.10, derives from SPEC v0.7 and PLAN v0.10; §21 Files column of T-PILOT01-01 to -10 rewritten as repository-relative paths in the grammar of §0, from the tasks' commits and progress rows; one sentence in §21's preamble says so; §14 T-READY01-01 covers AC-44–56 and depends on T-PILOT01-01 to -10 (candidate 2) | RV9-02, DEC-161 |

Not changed: `sdd/constitution.md` (v0.7), `sdd/plan/architecture.md`, `sdd/plan/adr/**`, the baselines, `docs/product/**`. AC-43 stays unallocated.

## 2. Debts paid

- **RV9-02** (non-blocking, RV9 on #314; pending in PRG-1045):
  - Plan §6 rows 47 to 56. Each restates the deciding check of its task in tasks §21 and the criterion in spec §15, and names the tests the task added (from its commits). The Due cell names the package and task, as rows 34 and 35 do for SDD-GOD-01. Tasks §21 assigns no verification group (V01 to V12), so the Group cell is `—` rather than an invented group.
  - Tasks §21 Files. Sources: the commits bound in PRG-1057 to PRG-1065 (93b742cb, fc127f8b, ddd52c88, 6e3758e2, 80f99abd, 8a48112c, 4bba9fee, 3349c0c4, 0e4a2fd7) and their follow-ups merged in #315 and #317 (a1c1a08f, b77c574f, f67a2b2d, b457e554 for -01; 3675aaa0, 173be365 for -02 and -03; 561d8a00 for -04 and -09; cf2ff07b, 57de5b69, e5ad7783 for -09; 6b9adaf7 for -10), plus the staging bucket probe (c1709138, -06) and the pilot database annex (9c05167e, -10). T-PILOT01-10 has no completion row: its runbook and environment entries are planned paths, and the Vercel settings have no repository path.
  - RV9-02's third observation, that T-READY01-01 (§14) listed AC-44–46 but not AC-47–56: a scope decision, which Stephen made (DEC-161, "2A", 2026-10-20): the first Gate 2 also decides AC-47 to AC-56, so T-READY01-01 lists AC-44–56 and depends on T-PILOT01-01 to -10 (package candidate 2).
- **spec-debt-ui02-badge** (PRG-1056): spec §13 asked for `<decision> — <rule> overridden by GOD <holder> (<time>)`. The app (`app/src/ui/Shell.tsx` `OverrideBadge`, T-PILOT01-09 0e4a2fd7) shows `<decision> — <rule in plain words> overridden by <holder email> (<local time>)` in a `<details>` summary, with `Rationale: …` and `Rule <id>, recorded under the GOD role` one click away; `ruleName()` in `app/src/ui/refusal.tsx` names C-10, C-11 and C-12 in plain words. Pinned by `app/tests/ui/section13_states.test.ts` ("§13 GOD override recorded") and `app/tests/ui/plain_language.test.ts`. The badge is used on the project home, package, revision and delivery pages, and the project home shows "Rule overrides recorded: N". Every element the old text required is kept: decision, rule, holder, time, rationale one click away, count on project home; the rule identifier and the GOD role moved into the detail, as REQ-UI-02 and AC-55 require. No app gap.

## 3. What the reviewer should examine (RV10, Demo)

1. That the package changes nothing but the two debts: no requirement, criterion, task, dependency or scope moves (`git diff <governing>..<package commit> -- sdd/`).
2. Plan §6 rows 47 to 56 against tasks §21 and spec §15 AC-47 to AC-56: nothing added beyond the task's check and the criterion; the tests named exist at the package commit; the empty Group cell is acceptable or a group should be assigned.
3. Tasks §21 Files against `git log --name-only` of the commits listed in §2: each path real, none missing that the task changed, the grammar of §0 (one `{a,b}` group per path, no wildcards).
4. Spec §13's new badge text against `OverrideBadge` and the §13 test: that it keeps every element of AC-34 and REQ-J05-04 shown on the badge or one click away, and that dropping the word "GOD" from the badge line does not make an override silent (C-32).
5. T-READY01-01 (§14) against DEC-161: AC-44–56 listed, T-PILOT01-01 to -10 added to its dependencies, nothing else in §14 changed.
6. Subject hashes: run them yourself at the package commit (`git show <commit>:<path> | shasum -a 256`) and paste the output (demo-own-hash-run, DEC-147).

## 4. Path to governing

1. Readiness: Stephen reads this annex and the diff against `impl/first-wave`.
2. C-11 review RV10 by Demo at C-36 depth, with the hashes run by the reviewer.
3. Gate 1 verdict by Stephen naming the package commit, scope SDD-PILOT-01 (the only package whose text changes).
4. Merge; the main session records `resolves:rv9-02` and `resolves:spec-debt-ui02-badge` after the verdict.

Until the Gate 1 verdict names the package commit, `status.py --check` on this branch reports the approved files as edited; that is expected for a package candidate and clears with the verdict.

## 5. Package candidate 1 (2026-10-20)

Commit `71f5c375f9176fd79fbe98a02b03f178ca521626` on `rev/v0.10-2026-10-20`, from `impl/first-wave` 37d162ae. Subject SHA-256 at that commit (RV10 recomputes them):

| File | SHA-256 |
|---|---|
| `sdd/constitution.md` (unchanged, v0.7) | `6f5709f55d8cd31b4441babdd2c2371e9b7cb11c34cd8651ebd5c6dd6aa6075c` |
| `sdd/specs/sdd-first-gui/spec.md` | `80c610f96a5a80514aa8f517c69c1ca1f692fd5decf2efe455c7919b20b1f3b8` |
| `sdd/plan/plan.md` | `cc2a17d43457df89663eda841cdced70ce942c0323ebfb7a6389c736743fe9c8` |
| `sdd/plan/architecture.md` (unchanged) | `2f52906bed901e9896d4b91fcba46f60359d544b719516f0ce3396c57c1e5029` |
| `sdd/tasks/tasks.md` | `ce5fc9facf0f01c5bb563a936a5467bf82d99f532c71c6814136f1ceec09e3f1` |

## 6. Package candidate 2 (2026-10-20)

Commit `d71bb8f3eb997d4080a276b5e6fc34fd98ac13d1` on `rev/v0.10-2026-10-20`, candidate 1 plus DEC-161 (T-READY01-01 covers AC-44–56). Candidate 1 is superseded; RV10 and Gate 1 name this commit. Subject SHA-256 at that commit (RV10 recomputes them):

| File | SHA-256 |
|---|---|
| `sdd/constitution.md` (unchanged, v0.7) | `6f5709f55d8cd31b4441babdd2c2371e9b7cb11c34cd8651ebd5c6dd6aa6075c` |
| `sdd/specs/sdd-first-gui/spec.md` (as candidate 1) | `80c610f96a5a80514aa8f517c69c1ca1f692fd5decf2efe455c7919b20b1f3b8` |
| `sdd/plan/plan.md` (as candidate 1) | `cc2a17d43457df89663eda841cdced70ce942c0323ebfb7a6389c736743fe9c8` |
| `sdd/plan/architecture.md` (unchanged) | `2f52906bed901e9896d4b91fcba46f60359d544b719516f0ce3396c57c1e5029` |
| `sdd/tasks/tasks.md` | `53104ed2662e3b373deab49a4bd9055bdd433ebced047bd6773025434f5ae00f` |
