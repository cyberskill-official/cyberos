---
id: REV-SDD-015
title: Revision v0.15 — change manifest and review guide (package candidate 1)
date: 2026-11-10
status: draft package for RV15 and Gate 1; not reviewed or approved
derives_from: DEC-220, DEC-221, DEC-222, DEC-223, DEC-224, DEC-239
owner: Stephen Cheng (answers, Gate 1); Claude (analyst, draft); Demo (RV15)
branch: rev/v0.15-2026-11-10
---

# Revision v0.15 — the UI round (SDD-UI-01)

DEC-220 puts a UI round between stage 1 and the release-candidate freeze; DEC-221 keeps it within spec §13 (appearance only, every state and wording kept); DEC-222 and DEC-223 name the CyberSkill Design System, identity CyberOS Agent Spine, element Kim, variant steel. tasks.md had no task for it, and every commit needs a task id, so this revision adds one package, SDD-UI-01 (DEC-239).

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/plan/plan.md` | version 0.14; new §13 (what changes, design-system pin rule, source and release checks, licence, evidence); §6 rows UI-01 to UI-03 and a note after the table | DEC-221 to DEC-224, DEC-239 |
| `sdd/tasks/tasks.md` | version 0.14 (derives from plan v0.14); §1 row "v0.15 package"; new §23 SDD-UI-01 with T-UI01-01 to -03 | DEC-239 |

Not changed: `sdd/constitution.md` (v0.8), `sdd/specs/**` (v0.9: §13, REQ-UI-01, REQ-UI-02 and AC-DIST-06 hold as written; a package name is not a CyberSkill environment value under REQ-DIST-03), `sdd/plan/architecture.md` (v0.3), `sdd/plan/adr/**`. Revision v0.14 changed the architecture only, so this revision writes plan v0.14 and tasks v0.14.

## 2. Facts checked (2026-11-10)

- `@cyberskill/design` is public on the npm registry, latest 2.6.0 (published 2026-11-09, tag v2.6.0, gitHead 48ed4be4, tarball SHA-256 4b5afee677702160ff9687169701d84a0db09af70697fc8c17d9ee52cf6e51de); `license: UNLICENSED`; peer React 18 or 19 (the app has React 19.1, Next 15.3). Kim·steel is defined in `tokens/elements.css` at v2.1.0 and v2.6.0. Its consumer grant (`docs/consumer-grant.md`) lists CyberOS Agent Spine and excludes redistribution outside the listed products (`ds-redistribution-grant`, DEC-223).
- `dist/styles.css` at v2.6.0 (231 KB) references no external URL: fonts and images are relative, so the build serves them from the application's origin and the CSP (`font-src 'self'`, `style-src 'self' 'unsafe-inline'`, `app/src/security/headers.ts`) needs no change.
- The app has no stylesheet: about 72 inline `style` attributes across 26 `.tsx` files; the end-to-end smokes assert on text and roles only, so a restyle that keeps wording keeps them.
- Every release ships `app/package.json` (install report of T-DIST01-09 run 2), and the builder refuses the bare name in any file, so the dependency line alone would fail it; hence the exact-name allowance (DEC-239).
- Probe build (throwaway worktree of `impl/first-wave` 60490e10d, removed after): `@cyberskill/design@2.6.0` installed with `--ignore-scripts`, the root layout importing its stylesheet and one component (`Button`), `next build` passed. Scanning `.next` (cache excluded) and every file its `.nft.json` traces with `sdd_release.value_refusal`: 1286 files, 101 refused as they stand, none after removing the exact name except `.next/trace` (a build log, not part of a release); no package file traced into server output; no occurrence of the name in `.next/static`. Not covered: the `vercel build` output the builder actually reads, which T-UI01-01's deciding check runs.

## 3. Questions answered by Stephen (DEC-239)

- **How the round gets its tasks.** Answered "A: revision v0.15" (other option: file the restyle under existing tasks).
- **Version.** Answered "2.6.0, exact pin" (other option: 2.1.0 as DEC-223 recorded). A later 2.x by decision row, a new major by revision, none between freeze and 1.0.0.
- **Consumption.** Answered "A": import the npm package, source check narrowed to the name (other option: copy token values under neutral names).
- **Release builder.** Answered "A: allow exact name" after review found every release ships `app/package.json` (other option: copy the token values after all).

## 4. What the reviewer should examine (RV15, Demo)

1. That the package changes nothing but the items of §1: `git diff 60490e10d <package commit> -- sdd/constitution.md sdd/specs sdd/plan/plan.md sdd/plan/architecture.md sdd/plan/adr sdd/tasks`.
2. Plan §13 against DEC-221 (appearance only, wording kept) and DEC-223/DEC-224 (licence, `ds-redistribution-grant`).
3. That the exact-name allowance of plan §13 lets no CyberSkill host, project reference or other use of the name through, in source or release (T-UI01-01's seeded cases).
4. That T-UI01-01 to -03 each map to a row UI-01 to UI-03 of plan §6 with a deciding check, judge and Files.
5. Subject hashes: run them yourself at the package commit (`git show <commit>:<path> | shasum -a 256`) and paste the output (DEC-147).

## 5. Path to governing

1. Done: Stephen's answers (DEC-239); five local agent review rounds until no medium was open; package candidate 1 committed and hashed in §6.
2. C-11 review RV15 by Demo with own hashes (`rv15`).
3. Gate 1 verdict by Stephen naming the package commit, scope SDD-UI-01; the analyst records it (`gate1-v015`).
4. An implementer session then does T-UI01-01 to -03 on one branch and pull request.

Until the Gate 1 verdict names the package commit, `status.py --check` on this branch reports the approved files as edited; that is expected for a package candidate.

## 6. Package candidate 1 (2026-11-10)

Commit `acd247ffc8a456aa8aceb4c3ecaf94af97a99b2f` on `rev/v0.15-2026-11-10`, from `impl/first-wave` 60490e10d with the records commit of DEC-239 under it. Subject SHA-256 at that commit (RV15 recomputes them):

| File | SHA-256 |
|---|---|
| `sdd/constitution.md` (unchanged, v0.8) | `76746cc6e87b659792a906db36d539c045683064e2ae5286237891f1743faa62` |
| `sdd/specs/sdd-first-gui/spec.md` (unchanged, v0.9) | `08d8d4bbc16f2e3273940e8124076657b0195ff6f86f1a650a37ecab18c1d370` |
| `sdd/plan/plan.md` (v0.14) | `7e338aad8adbd13b165cb2c94228b0b70a2d4bc9f274a7ab7cd3989423c1eed1` |
| `sdd/plan/architecture.md` (unchanged, v0.3) | `5e4ae61fe57adb3e8acc56963d93f9125f2deecbfcaddefea6dded36dfe08537` |
| `sdd/tasks/tasks.md` (v0.14) | `44aaac1296be7459b1e417b211fe21a42a56fb446e78a5f72bf7693ac2d91cf5` |

Agent pre-review: five local rounds (fresh-context sub-agents, read only) until no finding of medium or higher was open; the last found three lows, two fixed in this candidate and one (a label) not a defect.
