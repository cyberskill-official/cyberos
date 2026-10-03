---
id: REC-AUDIT-002
kind: audit-record
title: SDD implementation audit against the seminar deck (slides 12 and 13 as benchmark)
date: 2026-10-04
status: dated record; facts as of impl/first-wave d9ac29a9 (Stephen's clone; GitHub head ea250a7a) and the GitHub API on 2026-10-04. Read-only audit; nothing was changed while auditing. The remediation is planned in sdd/plan/ops/remediation-wave.md and tracked by RW-* tokens in progress.md
benchmark: https://ubt-global-software.github.io/seminar-sdd — slides 12 ("Who does what, from idea to done") and 13 ("Bug, gap or change request: start from the spec"); other slides for context. Read from the deck's compiled slide chunks (single-page app); text confirmed by a second agent
requested_by: Stephen Cheng (2026-10-04 02:20 +07)
author: Claude (analyst); 43 key claims re-checked by two independent agents (40 confirmed, 3 corrected before delivery)
---

# SDD implementation audit — 2026-10-04

Labels: **[C]** current state (files at d9ac29a9, GitHub API on 2026-10-04); **[H]** a past event as recorded, with its date. Maturity scale: 1 ad hoc · 2 practised, not enforced · 3 defined, mostly followed · 4 enforced by tooling · 5 measured and improving.

## 1. Executive assessment

**Overall maturity: 3 of 5** — defined, recorded and partly machine-checked; not made binding by GitHub; not yet tested by a Gate 2.

Strongest capabilities
- Exact-subject approvals: gate rows name the commit and eleven file hashes (DEC-061, `sdd/records/decisions.md:81`); custody tags; `status.py` reports "unchanged since Gate 1 (4d33b530)" and CI runs it on every records push (`records-check.yml:22`; 16/16 runs green). [C]
- State computed from records: append-only logs with tokens; task board (52/75 tasks with a status), open items with age; CI fails if a decision is missing from the standing register (65/65). [C]
- Authority enforced in the database: RLS on 55/55 tables; all 131 `security definer` functions pin `search_path`; from 0013 each migration revokes EXECUTE on its functions from anon/authenticated; role probes on real Postgres (staging); 31 of 36 acceptance criteria have criterion-named tests. [C]
- Change requests go spec-first: v0.3 went decision → revised package → adoption → second-person review → Gate 1 in 27 minutes, before any of its code (DEC-054…061). [H 2026-10-03]
- Every consequential action has a named human authorization, and records state their limits (DEC-060). [H]

Critical gaps: nothing stops a bad merge (F-02); production schema ahead of acceptance with production credentials on a laptop (F-01); one person holds every authority and the only independent review is thin (F-05); "reported complete" is not bound to commits and one completion claim names files never committed (F-04).

| Dimension | Rating | Conclusion |
|---|---|---|
| Security | data layer 4, pipeline 2 | Secure by design where data is written; not yet in how code, dependencies and credentials move (F-01, F-03, F-11) |
| Maintainability | 3 | Strict TypeScript, criterion-named tests, CI typecheck/test; costs rise from SQL functions redefined across migrations, no lint, stale docs, knowledge in 2,000-character log rows (F-09, F-10, F-12) |
| Collaboration | 2 | Excellent for one owner plus agents handing off through records; slide 12's multi-role model is not operational (F-05) |
| Portability | 2 | Ideas and file formats reusable; tooling wired to CyberOS paths and IDs; no kit (F-13) |

## 2. Benchmark matrix

### Slide 12

| # | Expectation | Evidence | Status |
|---|---|---|---|
| 12.1 | Each phase has a named owner (legend; slide 17 answer 01) | Every owner role is Stephen: constitution owner (`constitution.md:7`), approver (DEC-013), release authority (DEC-062), GOD (C-05a), recovery operator (DEC-018). No QA/designer/architect/dev-lead role in constitution, spec, plan, tasks, AGENTS.md [C] | Partial |
| 12.2 | Spec: PM·BA writes the spec | Spec v0.3 with stable REQ/AC ids (`spec.md:241–276`), drafted by an AI analyst under Stephen's direction (`gate1-package-and-review.md:28`) [C] | Verified |
| 12.3 | Spec: product owner approves ◆, recorded in repo | `gate:1 verdict:approve subject:4d33b530…` with 11 hashes (DEC-061); tags; drift check in CI [C] | Verified |
| 12.4 | Spec: designer adds UI states | Spec §13 "UI states" (`spec.md:215–229`) by the analyst; no designer role [C] | Partial |
| 12.5 | Spec: QA reviews criteria | Only inside the Gate 1 second review (RV3 Q2 "no issue found", #188) [H 2026-10-03] | Partial |
| 12.6 | Plan: PM·BA reviews "plan covers spec" | Guide asks it (`gate1-package-and-review.md:43`); RV3 answered; thin (F-05) [H] | Verified |
| 12.7 | Plan: architect approves plan + ADR ◆ | Plan v0.3 and ADR-001…006 in the Gate 1 subject; single approver [C] | Partial |
| 12.8 | Tasks: dev lead approves ◆ | tasks.md hash in the same subject; same approver [C] | Partial |
| 12.9 | Build: one PR per task | No product PR ever targeted impl/first-wave; 32/32 runs are pushes [C]. Unwritten substitute: one commit per task | Missing |
| 12.10 | Build: peer review | No implementation commit reviewed; reviews only for Gate 1 packages (#186–#188) [C] | Missing |
| 12.11 | Build: architect reviews task files | Task rows list files after the fact; nobody reviews; one listed set never committed (F-04) [C] | Missing |
| 12.12 | Build: QA writes tests per criterion | Criterion-named tests (e.g. `app/tests/gate2.test.ts:40–125`); 31/36; untested AC-06, 19, 20, 21, 27 belong to unstarted tasks; written by the agent, not QA [C] | Verified |
| 12.13 | Verify: QA approves evidence ◆ | Per-change evidence exists (CI per pushed SHA, staging rows) but nobody approves; first Gate 2 accepts the integrated candidate (`tasks.md:178`) [C] | Partial |
| 12.14 | Verify: designer checks screens | Owner's manual browser passes (DEC-043 [H 2026-10-02], after PRG-159 [H 2026-10-04]); Playwright named (`handoff-first-wave.md:54`) but not set up [C] | Partial |
| 12.15 | Docs: PM·BA marks spec done | "Done" (accepted + released) defined (spec `:228`, AC-30), never reached [C] | Not assessable |
| 12.16 | Docs: README, user guide | `app/README.md:3`, `:13` stale; root README/AGENTS describe v0.2; no user guide [C] | Partial |
| 12.17 | Learn: lesson → constitution ◆ | Audit F-7 → v0.3 preamble (DEC-055) [H]; technical lessons stay in prose, one recurred (PRG-085 → PRG-122) [H] | Partial |
| 12.18 | "Done means step 5 is done" | Records CI green while entry docs describe v0.2 [C] | Missing |

### Slide 13 (◆: bug — Verify; gap — Add criterion, Verify; change — all three steps)

| # | Expectation | Evidence | Status |
|---|---|---|---|
| 13.1 | Start from the spec; triage | Practised (PRG-137, `progress.md:155`) [H]; no written bug/gap/change procedure [C] | Partial |
| 13.2 | Bug: test shows the bug | PRG-122 (`progress.md:140`) [H]; probing main → migration 0012 [H] | Verified |
| 13.3 | Bug: small fix PR | `d3d2a39f` pushed directly, no PR [H] | Partial |
| 13.4 | Bug: Verify ◆ | Clean re-run PRG-123; no approval [H] | Partial |
| 13.5 | Bug: release note | None; nothing released [C] | Missing |
| 13.6 | Gap: add criterion ◆ | Answer recorded (PRG-138 → DEC-062) but no criterion added (C-13) [C] | Partial |
| 13.7 | Gap: test, fix | Migration 0020, 11 tests, staging 159/159 (PRG-140) [H] | Verified |
| 13.8 | Gap: Verify ◆ | Staging pass, no approval [H] | Partial |
| 13.9 | Gap docs: spec covers the case | Spec has no release row in §2/§6; DEC-062 defers it, untracked [C] | Missing |
| 13.10 | Change: spec first ◆ | DEC-054 → `4d33b530` → DEC-055 → RV3 → DEC-061, 13:40–14:07 +07 [H]; drift check since [C] | Verified |
| 13.11 | Change: plan, tasks ◆ | Same verdict (DEC-061) [H] | Verified |
| 13.12 | Change: build, Verify ◆ | Second wave built, staging passed [H]; no Gate 2 [C] | Partial |
| 13.13 | Change docs: spec, ADR, guide | Spec revised; ADRs unchanged [H]; no guide; entry docs v0.2 [C] | Partial |
| 13.14 | Light path | C-13 (`constitution.md:35`): every edit is a new revision; none defined [C] | Missing |
| 13.15 | Every path ends with docs | Records docs enforced; spec debt and entry docs not [C] | Partial |

### Context slides

| Slide | Expectation | Status |
|---|---|---|
| 6, 7 | Gate = owner's approval recorded in the repo before the next phase | Verified |
| 10 | Linked tests passed on this commit | Partial (CI per pushed SHA, 30 days; staging rows without SHA) |
| 6, 11 | Required checks and code owners make approvals binding | Missing |
| 11 | Constitution lists allowed AI tools | Partial (coding agents only in DEC-041) |
| 16 | Team fills approval record, evidence per criterion, merge-stopping check | Partial (no merge-stopping check) |
| 9 | Spec is the source of truth after handoff | Verified |

## 3. Documentation versus practice

Aligned: approved files immutable ↔ drift check; register coverage ↔ `--check`; one question at a time ↔ PRG-137, PRG-127; tests never touch production ↔ `tests/db.ts:12–16`; database enforces authority ↔ RLS 55/55, revokes, 11 pinned probes; claims state limits ↔ DEC-060.

Practised but undocumented: one commit per task; full staging re-run after each migration; a CI report per pushed commit.

Diverging: implementer never writes decisions (`handoff-first-wave.md:27`, `standing.md:44`) ↔ DEC-064/065 [H 2026-10-04]; `commit:`/`checks:` return fields (`handoff-first-wave.md:91`) ↔ 0/35 task rows with `commit:` [C]; Vitest + Playwright ↔ no Playwright [C]; Gate 2 → drill → deployment authorization (`tasks.md:165–181`) and DEC-063's exclusion ↔ main at 0024 [C]; C-26/C-32 form ↔ DEC-065 without override token or digest [C]; README "derived from records" ↔ stale [C]; DEC-036 review depth ↔ RV3 with no findings, body edited by the approver's account (DEC-060) [H]; caveat detector ↔ PRG-139's 404 untracked [C]; task board ↔ 12 stale "pending — check-in" captions [C].

## 4. Findings

| ID | Sev. | Finding | Key evidence | Recommendation (owner) | Acceptance |
|---|---|---|---|---|---|
| F-01 | High | Production schema and credentials ahead of acceptance | main 0001–0024 under DEC-065; DEC-063 exclusion; `plan.md:41`; `.env.local` holds main service-role key and production DB URL (names only checked) | Decide DEC-065; no production keys in dev env once pilot exists; release record per production schema change (S + A) | No production key in dev env; release record per change; status shows main schema vs accepted release |
| F-02 | High | No merge-blocking gate | Ruleset: deletion + non_fast_forward only; protection 404; no CODEOWNERS; 0 product PRs | Always-running summary job, then PRs + required checks + code-owner review; logged GOD bypass (S, architect) | Rules API shows pull_request and required_status_checks; failing PR cannot merge; 100% via PR |
| F-03 | High | Secret and dependency protection off | All security_and_analysis disabled; no dependabot.yml; `npm ci --no-audit`; actions by tag; 4 advisories (postcss high via next; next, vitest, @vitest/mocker) | Dependabot config, upgrades, gitleaks + npm audit in CI, SHA pins, GitHub scanning if plan allows (dev lead; S) | Scanners on every PR; 0 high; Dependabot PRs for /app |
| F-04 | High | Completion not bound to commits; one false claim | PRG-046 lists files never in any commit; PRG-139 404 untracked; 0/35 `commit:`; staging rows without SHA; stale board | `--check` for missing files, unbound task rows, staging rows without commit; board refresh; coverage item (analyst, dev lead) | Seeded fault fails; 100% binding; no stale captions |
| F-05 | High | One person holds every authority; thin review; role rule breached | 12.1; RV3 limits (DEC-060); DEC-064/065 by implementer session; assessor-roles open | Role holders with compensating controls; evidence reviewer ≠ agent director; reviews cite sections; enforce analyst/implementer split; decide assessor-roles (S) | Register lists holders; Gate 2 reviewed by second person; `--check` flags; assessor-roles closed |
| F-06 | Medium | Gate 2 evidence perishable; record format unfinished | 30-day artifacts (first expiry 2026-10-31); staging reports not stored; T-BOOT-05 Gate 1 only; audit F-5 untracked | Store reports with SHA-256 before 2026-10-31; commit + digest on staging rows; finish T-BOOT-05 (QA, analyst) | Stored report per task; T-BOOT-05 done |
| F-07 | Medium | No light path; spec debt outside the spec | C-13; DEC-062 and PRG-138 untracked | Three paths under C-31; `spec-debt` tracking; v0.4 clears debt (S, analyst) | Paths written; every deferral tracked; 0 at first Gate 2 |
| F-08 | Medium | Task scope narrowed silently | T-GUI04-03 "generated-scope proof"; no blocker; PRG-130 silent | Record non-applicability or build the blocker; `deviations:` field (A) | Token/DEC; test if built |
| F-09 | Medium | Lessons in prose; lockdown by hand-kept lists | PRG-085 → PRG-122; 11 copied probes; remote-flake open; 0013 misses a trigger function; no sweep test | Shared helper; catalog sweep; lessons register (architect, QA) | Sweep passes; `set role` only in helper |
| F-10 | Medium | Stale entry docs; no user guide | `AGENTS.md:9,13,18`; `README.md:8–11`; `app/README.md:3,13` | Generated status blocks; role guides (dev lead, analyst) | `--check` fails on drift |
| F-11 | Medium | Web hardening unspecified | Cookie defaults httpOnly false, 400 days; no security headers; TLS off in tests | Security criteria in spec; implement (architect, dev lead) | Headers present; cookies httpOnly+secure; tested |
| F-12 | Low | SQL and repo upkeep | 137 definitions / 115 names; no snapshot, no lint; ignored backups | Snapshot in CI; ESLint; remove backups (dev lead) | CI fails on stale snapshot or lint error |
| F-13 | Medium (reuse goal) | Not reusable as a kit | `status.py` hardcodes (`:28,33,104,119,128`); REC-AUDIT-001 §3 not taken up | Config, templates, CI template, init, pilot (architect) | Unmodified tool passes on a second repo |

## 5. Roadmap (as delivered)

Immediate: decide DEC-065; free protections; tracking tokens; preserve CI reports before 2026-10-31; renew CLI token before 2026-10-09. Near-term: summary job then ruleset; status.py checks; role holders and review depth; T-BOOT-05; v0.4 revision; sweep test and lessons register; guides and generated blocks. Longer-term: kit and pilot; snapshot, lint, e2e; after SETUP-01, CyberOS gate records drive GitHub enforcement.

## 6. Limitations

Verified items read directly; corrections before delivery: AC-33 is tested, 0013 misses one trigger function, cloud clone shallow (commit counts from the full history: 110 commits since 2026-09-01, all Stephen's identity, latest 41 with the Claude co-author trailer, none signed). Inferences: PRG-046 files probably created but never committed; default execute rights may reach anon/authenticated (0012 revokes defaults from PUBLIC only); RV3 "1 min" may understate; GitHub scanning may cost money. Not assessable: Dependabot alerts and org rulesets (403); live database state; tests not re-run; Demo's independence beyond DEC-013. Assumptions: main holds only labelled test rows; Stephen is the only human committer; strictness of slide-12 roles for a small team.

## 7. Decisions taken after delivery (same night)

- DEC-065 question: Stephen chose A (main pre-pilot until SETUP-01), then, after the analyst found that C-32 form would breach standing prohibition §7 (DEC-051), "Per-push approval" → DEC-066.
- Evidence reviewer (QA) = Demo → DEC-067 (effective on Demo's acceptance).
- The remediation is the next implementation wave, before T-AIPORT01-02; every audit item is traced in `sdd/plan/ops/remediation-wave.md`.
