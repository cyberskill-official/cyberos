---
id: PLAN-RW-001
kind: plan-annex (living)
title: Remediation wave — answer to REC-AUDIT-002, target maturity 5 of 5
date: 2026-10-04
status: living annex; plan approved by Stephen ("approve", 03:13 +07) for Phase 0; later phases each need their own session authorization, and settings, spend, production and Gate 1 steps their own explicit decisions. Tracked by RW-* tokens in sdd/records/progress.md (PRG-167); Phase 2 items enter the approved subject only through revision v0.4 and Gate 1
derives_from: REC-AUDIT-002 (sdd/records/audit-2026-10-04-sdd-benchmark.md); DEC-066; DEC-067
owner: Stephen Cheng
---

# Remediation wave — plan and full traceability from REC-AUDIT-002

Every statement in the audit that implies an action, a check, a question or a thing to keep is listed once, with the plan task that handles it.
Status: **covered** (in the first plan), **added-2** (added in the first cross-check), **added-3** (added in this pass), **keep** (a strength — guarded against regression), **info** (no action needed; reason given).

## A. Audit baseline and method

| ID | Audit item | Plan task | Status |
|---|---|---|---|
| A1 | 3 records commits on the Mac not pushed | SAFE-00 | added-2 |
| A2 | Deck read from compiled chunks; extraction confirmed by a second agent | — | info: method note |
| A3 | Scope excludes `legacy/v1` | — | info: unchanged |

## B. Executive assessment

| ID | Audit item | Plan task | Status |
|---|---|---|---|
| B1 | Strength: exact-subject approvals, custody tags, drift check in CI | ENF-09 (records check stays a required check), KIT-01 (carried into the kit) | keep |
| B2 | Strength: state computed from records; register coverage enforced | ENF-04 extends, ENF-09 guards | keep |
| B3 | Strength: authority enforced in the database, probes on real Postgres, criterion-named tests | SEC-01 sweep makes it total; ENF-09 guards | keep |
| B4 | Strength: change requests go spec-first | REV-04 keeps the full path for change requests | keep |
| B5 | Strength: named human authorization; records state their limits | SAFE-02 conventions; REV-04 | keep |
| B6 | Gap: nothing stops a bad merge | F-02 → ENF-01/02/03 | covered |
| B7 | Gap: production ahead of acceptance; production keys on a laptop | F-01 → SAFE-01, REV-04 plan | covered |
| B8 | Gap: one person holds every authority; thin review | F-05 → SAFE-01b, ENF-02, REV-04 | covered |
| B9 | Gap: completion not bound to commits; one false claim | F-04 → SAFE-02, SAFE-09, ENF-04/05 | covered |
| B10 | Security: pipeline weak (code, dependencies, credentials) | F-01, F-03, F-11 tasks | covered |
| B11 | Maintainability: redefined SQL functions, no lint, stale docs | QUAL-01, ENF-06 | covered |
| B12 | Maintainability: knowledge held in 2,000-character log rows | ENF-04 row-length warning; details go to annex files | added-2 |
| B13 | Collaboration: slide-12 multi-role model not operational | REV-04 role register, ENF-02, SAFE-01b | covered |
| B14 | Portability: tool wired to CyberOS paths; no kit | KIT-01 | covered |

## C. Benchmark matrix — every row

| ID | Row | Plan task | Status |
|---|---|---|---|
| C1 | 12.1 owner per phase (Partial) | REV-04 role register with named holders and compensating controls | covered |
| C2 | 12.2 PM·BA writes spec (Verified) | ENF-09 | keep |
| C3 | 12.3 product owner approves, recorded (Verified) | ENF-09 | keep |
| C4 | 12.4 designer adds UI states (Partial) | REV-04 designer-role decision | added-2 |
| C5 | 12.5 QA reviews criteria (Partial) | REV-04 review standard: Demo checks testability of each criterion at Gate 1 | added-2 |
| C6 | 12.6 plan covers spec (Verified, thin) | REV-04 review-depth standard | covered |
| C7 | 12.7 architect approves plan + ADR (Partial) | T-BOOT-05 / REV-04: per-role sign-off lines in gate records | added-2 |
| C8 | 12.8 dev lead approves tasks (Partial) | same as C7 | added-2 |
| C9 | 12.9 one PR per task (Missing) | ENF-03 + SAFE-02 convention | added-2 |
| C10 | 12.10 peer review (Missing) | ENF-02 agent identity + ENF-03 code-owner review | covered |
| C11 | 12.11 architect reviews task files (Missing) | REV-04 tasks declare planned files; ENF-04 flags undeclared files | added-2 |
| C12 | 12.12 tests per criterion (Verified, written by agent not QA) | REV-04 review standard: Demo checks each criterion's test really tests it at Verify | **added-3** |
| C13 | 12.13 QA approves evidence (Partial) | SAFE-01b Demo as evidence reviewer; REV-04 | covered |
| C14 | 12.14 designer checks screens (Partial) | REV-04 designer decision; QUAL-01 Playwright screenshots as evidence | added-2 |
| C15 | 12.15 PM·BA marks spec done (Not assessable) | REV-04 definition of done; ENF-04 shows packages as done | added-2 |
| C16 | 12.16 README and user guide (Partial) | ENF-06 | covered |
| C17 | 12.17 lesson → constitution (Partial) | LOOP-01 lessons register | covered |
| C18 | 12.18 done means docs (Missing) | REV-04 definition of done; ENF-04 rejects done without `docs:` | added-2 |
| C19 | 13.1 start from the spec; triage (Partial) | REV-04 three paths; product change-type classification | covered |
| C20 | 13.2 bug: test shows the bug (Verified) | ENF-09 | keep |
| C21 | 13.3 bug: small fix PR (Partial) | ENF-03 | covered |
| C22 | 13.4 bug: Verify ◆ (Partial) | REV-04: Demo approves Verify on the light path | added-2 |
| C23 | 13.5 release note (Missing) | QUAL-01 release notes generated from records | added-2 |
| C24 | 13.6 gap: add criterion ◆ (Partial) | REV-04 gap path (criterion addendum) | covered |
| C25 | 13.7 gap: test, fix (Verified) | ENF-09 | keep |
| C26 | 13.8 gap: Verify ◆ (Partial) | as C22 | added-2 |
| C27 | 13.9 spec covers the case (Missing) | SAFE-02 spec-debt token; REV-04 spec | covered |
| C28 | 13.10 change: spec first (Verified) | ENF-09, REV-04 | keep |
| C29 | 13.11 change: plan, tasks (Verified) | ENF-09 | keep |
| C30 | 13.12 change: build, Verify (Partial) | READY-01 / first Gate 2 (existing third-wave tasks) after this wave | covered |
| C31 | 13.13 change docs: spec, ADR, guide (Partial) | REV-04 ADR-007/008; ENF-06 guides | covered |
| C32 | 13.14 light path (Missing) | REV-04 constitution | covered |
| C33 | 13.15 every path ends with docs (Partial) | ENF-04 `docs:` check; ENF-06 drift check | covered |
| C34 | Slides 6/7 gate recorded before next phase (Verified) | ENF-09 | keep |
| C35 | Slide 10 tests passed on this commit (Partial) | ENF-04/05 binding; ENF-01 optional staging suite in CI; ENF-08 baseline run | covered |
| C36 | Slides 6/11 required checks and code owners (Missing) | ENF-03 | covered |
| C37 | Slide 11 constitution lists allowed AI tools (Partial) | REV-04 lists coding agents; approved catalog and evaluations stay in existing PLAN-03 tasks | added-2 |
| C38 | Slide 16 merge-stopping check (Partial) | ENF-03 | covered |
| C39 | Slide 9 spec as source of truth (Verified) | ENF-09 | keep |

## D. Documentation versus practice

| ID | Audit item | Plan task | Status |
|---|---|---|---|
| D1 | Aligned: approved files immutable, drift check | ENF-09 | keep |
| D2 | Aligned: register coverage enforced | ENF-09 | keep |
| D3 | Aligned: one question at a time; silence not approval | REV-04 keeps C-26 | keep |
| D4 | Aligned: tests never touch production | ENF-09 (staging guard stays) | keep |
| D5 | Aligned: database enforces permissions | SEC-01, ENF-09 | keep |
| D6 | Aligned: claims state their limits | SAFE-02 conventions | keep |
| D7 | Undocumented: one commit per task | SAFE-02 → becomes one PR per task | added-2 |
| D8 | Undocumented: staging re-run per migration | SAFE-02 convention + staging row format | added-2 |
| D9 | Undocumented: CI report per commit | SAFE-02 convention; ENF-01 retention 90 days | added-2 |
| D10 | Diverging: implementer wrote decisions | SAFE-02 correction rows; ENF-04 check; REV-04 split | covered |
| D11 | Diverging: `commit:`/`checks:` return fields unused | ENF-04, ENF-05 | covered |
| D12 | Diverging: Playwright named, not set up | REV-04 test-stack decision; QUAL-01 | covered |
| D13 | Diverging: release order vs main at 0024 | SAFE-01; REV-04 plan §3.1 **and tasks sequence text restated so text matches practice** | **added-3** |
| D14 | Diverging: DEC-065 not in C-32 form | SAFE-01: replaced by per-push authorization, which meets C-26 without an override | covered |
| D15 | Diverging: README "derived from records" but stale | ENF-06 | covered |
| D16 | Diverging: DEC-036 depth standard not carried to RV3 | REV-04 review-depth standard | covered |
| D17 | Diverging: RV3 body edited by the approver's account | REV-04 review integrity: only the reviewer writes the review record | **added-3** |
| D18 | (DEC-060 limit) request template pre-printed expected hashes | REV-04 review integrity: templates never pre-fill expected values | **added-3** |
| D19 | Diverging: caveat detector misses PRG-139 | ENF-04 | covered |
| D20 | Diverging: task board stale for 12 tasks | ENF-04 | covered |

## E. Findings — every recommendation and acceptance criterion

| ID | Audit item | Plan task | Status |
|---|---|---|---|
| E1 | F-01 decide DEC-065 | answered A, then per-push approval → SAFE-01 / DEC-066 | covered |
| E2 | F-01 production keys out of dev env once pilot exists | REV-04 plan; SETUP-01 | covered |
| E3 | F-01 each production schema change: version **and configuration digest** | SAFE-01 per-push row: migration SHA-256 + schema version + config digest | **added-3** (config digest was missing) |
| E4 | F-01 status tool: production schema version vs last accepted release | ENF-04 | added-2 |
| E5 | F-01 README "nothing is deployed" | ENF-06 | added-2 |
| E6 | F-02 summary job, PRs, required checks, CODEOWNERS, logged bypass | ENF-01, ENF-03 | covered |
| E7 | F-02 acceptance: rules API, failing PR cannot merge, 100% via PR | ENF-03 check; ENF-04 metric | covered |
| E8 | F-03 Dependabot config for /app and workflows | SAFE-04 | covered |
| E9 | F-03 upgrade next and vitest (postcss via next) | SAFE-04 | covered |
| E10 | F-03 gitleaks and `npm audit --audit-level=high` in CI | SAFE-04 | covered |
| E11 | F-03 pin actions by commit | SAFE-04 | covered |
| E12 | F-03 GitHub native scanning if the plan allows (may cost money) | ENF-03 settings + **SAFE-08 spend decision** | **added-3** (separate spend decision) |
| E13 | F-03 Dependabot alerts/security updates on; owner + deadline for `dependabot-app-alerts` | ENF-03; SAFE-02 `owner:`/`due:`; REV-04 vulnerability deadline | added-2 |
| E14 | F-03 alerts API refused (403) | SAFE-06 owner checks the alerts page | added-2 |
| E15 | Stale legacy Dependabot PRs #181/#185 | SAFE-06 | added-2 |
| E16 | F-04 `--check` fails: missing files, unbound task rows, staging rows without commit | ENF-04 | covered |
| E17 | F-04 refresh board; widen caveat detector; open coverage item | ENF-04; SAFE-02 | covered |
| E18 | F-04 correction row for PRG-046 | SAFE-02 | added-2 |
| E19 | F-05 role holders + compensating controls | REV-04 | covered |
| E20 | F-05 evidence reviewer ≠ person directing the agent | SAFE-01b (Demo) | covered |
| E21 | F-05 reviews cite sections | REV-04 | covered |
| E22 | F-05 enforce analyst/implementer split or amend DEC-041 | ENF-04 + REV-04 | covered |
| E23 | F-05 decide `assessor-roles` | ENF-07 | added-2 |
| E24 | F-05 correction rows for DEC-064/065 role crossing | SAFE-02 | added-2 |
| E25 | F-05 Demo accepts role; independence in his own words | SAFE-01b | added-2 |
| E26 | F-06 store reports with SHA-256 before 2026-10-31 | SAFE-03 | covered |
| E27 | F-06 commit + digest on staging rows | ENF-04 + SAFE-02 staging row format | covered |
| E28 | F-06 finish T-BOOT-05 | REV-04 tasks / GATE2-01 | covered |
| E29 | F-06 retention 90 days | ENF-01 | added-2 |
| E30 | F-07 three paths under C-31 | REV-04 | covered |
| E31 | F-07 `spec-debt:` token listed by status.py; 0 at first Gate 2 | SAFE-02, ENF-04 | covered |
| E32 | F-08 record non-applicability or build the blocker | SAFE-02 token; GATE2-01 | covered |
| E33 | F-08 `deviations:` field | SAFE-02, ENF-04 | added-2 |
| E34 | F-09 shared helper; catalog sweep; lessons register | SEC-01, LOOP-01 | covered |
| E35 | F-09 close `remote-flake` | ENF-07 | added-2 |
| E36 | F-09 revoke default execute rights from anon/authenticated, not only PUBLIC | SEC-01 migration 0025 | added-2 |
| E37 | F-09 pinning rule into AGENTS.md | SAFE-02 | added-2 |
| E38 | F-10 generated status blocks; role guides; app/README; T-BOOT-04 row | ENF-06 | covered/added-2 |
| E39 | F-11 security criteria in spec; cookies; headers; TLS; test | REV-04 spec; SEC-01 | covered |
| E40 | F-12 schema snapshot; ESLint; remove backups | QUAL-01 | covered |
| E41 | F-13 config file; templates; CI template; init; pilot | KIT-01 | covered |

## F. Roadmap items

| ID | Audit roadmap item | Plan task | Status |
|---|---|---|---|
| F1–F5 | Immediate safeguards 1–5 | SAFE-01, SAFE-04, SAFE-02, SAFE-03, SAFE-05 | covered |
| F6–F12 | Near-term 6–12 | ENF-01…06, REV-04, SEC-01, LOOP-01 | covered |
| F13–F14 | Kit pilot; snapshot/lint/e2e | KIT-01, QUAL-01 | covered |
| F15 | After SETUP-01, CyberOS's own gate records drive GitHub enforcement | **POST-01** (after SETUP-01) | **added-3** (was missing) |
| F16 | Dependency: summary job before ruleset | order ENF-01 → ENF-03 | covered |
| F17 | Dependency: v0.4 after spec-debt list; kit after status.py v3 | order SAFE-02 → REV-04; ENF-04 → KIT-01 | covered |

## G. Limitations, inferences, open questions

| ID | Audit item | Plan task | Status |
|---|---|---|---|
| G1 | Corrections: AC-33 tested; 0013 trigger revoke; shallow cloud clone | SEC-01 (trigger); rest info | covered/info |
| G2 | Inference: PRG-046 files created but never committed — cause unknown | **SAFE-09** read-only root-cause check on the Mac (reflog, stash, untracked files) | **added-3** |
| G3 | Inference: default execute rights may reach anon/authenticated | SEC-01 migration + sweep; SAFE-07 query | covered |
| G4 | Inference: RV3 "1 min" may understate time | REV-04 depth standard makes it moot | info |
| G5 | Inference: GitHub scanning may cost money | SAFE-08 | added-3 |
| G6 | Not assessable: Dependabot alerts, org rulesets | SAFE-06 | added-2 |
| G7 | Not assessable: live state of main and staging | SAFE-07 | added-2 |
| G8 | Not assessable: test results not re-run | ENF-08 baseline evidence run | added-2 |
| G9 | Not assessable: Demo's independence beyond DEC-013 | SAFE-01b | added-2 |
| G10 | Assumption: main holds only labelled test rows | SAFE-07 count | added-2 |
| G11 | Assumption: Stephen is the only human committer | **SAFE-10** confirm and record in the role register | **added-3** |
| G12 | Assumption: how strictly slide-12 roles apply; designer is "our proposal" | REV-04 designer decision | added-2 |
| G13 | Check needing authorization: privilege query | SAFE-07 | added-2 |
| G14 | Check needing authorization: full suite at HEAD (wipes staging) | ENF-08 | added-2 |
| G15 | Audit not in the ledger | SAFE-02 REC-AUDIT-002 | added-2 |
| G16 | Decision question A/B/C | answered A; form = per-push approval (DEC-066) | covered |
| G17 | Offer to publish the audit as a doc | **OPT-01** (only if you want it) | **added-3** |

## Consolidated plan (all passes)

**Phase 0 — safeguards (records and living files; session authorization; no Gate 1)**
- SAFE-00 Stephen pushes the 3 local records commits.
- SAFE-01 DEC-066: main is pre-pilot until SETUP-01; DEC-065 superseded by per-push authorization (Stephen's explicit OK in session per push, one answer may cover the files of one staging run), each push logged with migration SHA-256, schema version and Supabase configuration digest; clean pilot cut-over at SETUP-01. (C-32 form was dropped: standing prohibition §7 forbids recording an override before the GOD-role Gate 2, DEC-051.)
- SAFE-01b DEC-067: Demo = evidence reviewer (QA); Demo's written acceptance and independence statement.
- SAFE-02 REC-AUDIT-002 + this register as the plan annex; tokens (coverage-404, spec-debt DEC-062/PRG-138, generated-scope, evidence-retention, review-depth, assessor-roles and remote-flake owners); correction rows (PRG-046, DEC-064/065); AGENTS.md conventions (one PR per task, staging row format, `spec-debt:`, `deviations:`, `docs:`, `owner:`/`due:`, pinning rule, documented staging re-run and CI report practice).
- SAFE-03 Preserve the 16 CI reports with a SHA-256 manifest (download needs OK).
- SAFE-04 Dependabot config, gitleaks, npm audit job, actions pinned by SHA, upgrade next/vitest.
- SAFE-05 Renew Supabase CLI token before 2026-10-09 (Stephen).
- SAFE-06 Stephen checks Dependabot alerts and organization rulesets in the GitHub UI; close #181/#185.
- SAFE-07 Read-only DB checks: function privileges on staging and main; main row count (authorization).
- SAFE-08 Spend decision: GitHub paid scanning and/or bot seat.
- SAFE-09 Read-only root-cause check for PRG-046.
- SAFE-10 Confirm the sole human committer; record it.

**Phase 1 — enforcement and tooling (living files + GitHub settings; explicit authorization for settings)**
- ENF-01 Always-running `sdd-gate` job (app checks, records check, lint, secret scan, audit); artifact retention 90 days; optional staging suite in CI with a stored secret.
- ENF-02 Agent identity (GitHub App or bot) for agent commits.
- ENF-03 CODEOWNERS; ruleset (PRs, required checks, code-owner review, linear history, logged GOD bypass); Dependabot alerts and security updates; push protection if available.
- ENF-04 status.py v3: missing files, commit/checks binding, staging rows, DEC rows in implementer sessions, entry-doc drift, spec debt at gates, undeclared files touched, `docs:` before done, production schema vs accepted release, package done state, row-length warning, owner/due on open items, wider caveat detector, board refresh, metrics (PR coverage, binding coverage, spec debt, open-item age, vulnerability age, review findings, escaped defects).
- ENF-05 Append binding rows for the 35 existing task rows.
- ENF-06 Generated status blocks (README, AGENTS.md, app/README); role guides; T-BOOT-04 row.
- ENF-07 Decide assessor-roles; investigate and close remote-flake.
- ENF-08 Baseline evidence run at HEAD on staging (authorization; wipes staging).
- ENF-09 Non-regression guards: records check, drift check, register coverage, staging-only test guard and role probes stay required.

**Phase 2 — revision v0.4 (Gate 1)**
- REV-04 Constitution: three paths; role register with per-role sign-off; designer decision; evidence reviewer; analyst/implementer split; review standard (sections cited, criterion testability, criterion-to-test check, reviewer-only records, no pre-filled values); security baseline and vulnerability deadline; allowed coding agents; definition of done; monthly process review and lessons rule. Spec: release authority and PRG-138 readings; generated-scope condition; security criteria (AC-37+); change-type classification; spec debt 0. Plan: §3.1 pre-pilot main and per-push records; evidence custody; environment separation; schema snapshot; test-stack decision; ADR-007, ADR-008; sequence text restated. Tasks: planned files per task; Phase 3 tasks; T-BOOT-05; T-GUI04-03 blocker. Then adoption → readiness → RV4 (Demo) → Gate 1.

**Phase 3 — implementation under v0.4 (PR per task, Demo verifies)**
- SEC-01 cookies, headers/CSP, TLS in tests, asRole helper + sweep, migration 0025 (trigger revoke + default privileges).
- GATE2-01 generated-scope blocker, evidence storage, coverage page or link removal, T-BOOT-05 dry run.
- QUAL-01 ESLint, schema snapshot, remove backups, Playwright smoke + screenshots or drop, release notes from records.

**Phase 4 — portability and improvement**
- KIT-01 config, templates, init, CI template, generated AGENTS block, pilot repository.
- LOOP-01 monthly process review from metrics; lessons register with controls.
- POST-01 after SETUP-01: CyberOS gate records drive GitHub enforcement.
- OPT-01 publish the audit as a shareable doc (only if wanted).

## Batches and parallel work (Stephen's question, 03:16 +07)

Constraints that limit parallelism: one writing session per clone (parallel agents need separate git worktrees and branches); one staging database that every remote run truncates (remote suites run one at a time unless a second branch is paid for); sequential migration numbers (one package owns each new number); Stephen's manual steps and approvals (batched into one checklist per batch).

| Batch | Runs in parallel | Stephen's checklist at the end (one pass) |
|---|---|---|
| 0 — now | Phase 0 records session | Push (SAFE-00); renew CLI token before 2026-10-09 (SAFE-05) |
| 1 — repo hardening | Worktree A: SAFE-04, ENF-01, ENF-04, ENF-05, ENF-06, ENF-07 (tools, CI, docs). Worktree B: REV-04 drafting on `rev/v0.4` (sdd/ only) | Push; one staging run (ENF-08); GitHub settings ENF-02/ENF-03 and Dependabot toggles; SAFE-03 download; SAFE-06 UI checks; SAFE-07 read-only queries; SAFE-08 spend decision |
| 2 — revision v0.4 | Constitution adoption, readiness, RV4 by Demo, Gate 1 (can overlap batch 1's tail) | Adoption answer; Demo's review; verdict |
| 3 — implementation under v0.4 | SEC-01, GATE2-01, QUAL-01 in three worktrees, one PR each; SEC-01 owns migration 0025 | Merge PRs; staging runs serialized after merges; one per-push answer (DEC-066) covering the batch's migrations |
| 4 — portability and loop | KIT-01 and LOOP-01; third-wave T-AIPORT01-02… may start alongside | Pilot repository choice; first monthly review |

## Token map (progress.md)

Each plan task is tracked as `RW-<task>` (e.g. `RW-SAFE-04`, `RW-ENF-03`, `RW-REV-04`). Item-level tokens: `COVERAGE-PAGE` (re-opened), `spec-debt-DEC-062`, `T-GUI04-03-generated-scope`, `evidence-retention`, `review-depth-standard`, `demo-evidence-reviewer-acceptance`; existing `assessor-roles` (ENF-07, owner Stephen) and `remote-flake` (ENF-07, owner implementer).

## Changes after approval (dated; the token ledger in progress.md is authoritative)

- 2026-10-04 — RW-SAFE-01 form: per-push authorization instead of a C-32 standing override (DEC-066; §7 forbids overrides before the GOD-role Gate 2).
- 2026-10-04 — RW-ENF-02: pull requests are pushed and opened by Stephen and approved by Demo; the agent never pushes (DEC-069). The agent-opened-PR option was blocked by the session's safety check.
- 2026-10-04 — RW-ENF-03: "Require linear history" left off on purpose: squash and rebase merges rewrite commit ids and would break the task-to-commit bindings status.py checks; merge commits only.
- 2026-10-04 — CI cost (Stephen's choice B): the sdd gate runs two jobs instead of five, skips the app job when app/ did not change, cancels superseded pull-request runs; local rehearsal with sdd/tools/precheck.sh, and act for workflow changes (docs/guide/local-ci.md). Dependabot ignores semver-major version updates; majors become planned tasks.
- 2026-10-04 — Added from the audit: free static analysis (Semgrep) in the gate, because GitHub Code Security is paid — item sast-semgrep, with RW-QUAL-01.

