---
id: REV-SDD-004
title: Revision v0.4 — change manifest and review guide
status: draft (living annex; not part of the approved subject)
derives_from: REC-AUDIT-002 (sdd/records/audit-2026-10-04-sdd-benchmark.md); PLAN-RW-001 (sdd/plan/ops/remediation-wave.md) task RW-REV-04
owner: Stephen Cheng
---

# Revision v0.4 — change manifest

Revision v0.4 changes the approved subject (constitution, specification, plan with ADRs, tasks) to carry the remediation wave's REV-04 items. It is drafted on branch `rev/v0.4`; nothing here governs until the constitution is adopted (C-31) and a Gate 1 verdict names the package commit. This file is a living annex: it fixes identifiers so the four files stay consistent, lists the open choices drafted on a stated default, and is the reviewer's map for RV4.

## 1. Identifier allocation (fixed before drafting)

| Id | File | Subject | Source |
|---|---|---|---|
| C-33 | constitution §3 | Three change paths following the baseline §4 change cases: bug (light path — repair, Verify, Gate 2; no revision), gap (revision limited to the criterion, Gate 1 on it), change (full revision and Gate 1) | baseline §4; F-07; slide 13; C-13, C-31 |
| C-34 | constitution §2 | Role register: one holder per slide-12 role, per-role sign-off lines in gate records, compensating controls where one person holds several roles | F-05; C1–C18 |
| C-35 | constitution §2 | Analyst/implementer split and the evidence reviewer | DEC-041, DEC-067, DEC-068; F-05 |
| C-36 | constitution §3 | Review standard: sections cited, criterion testability at Gate 1, criterion-to-test check at Verify, only the reviewer writes the review record, templates never pre-fill expected values, approvals state what was checked | DEC-036, DEC-060, DEC-070; D16–D18 |
| C-37 | constitution §5 | Delivery controls: pull request per task, required checks, code-owner review, merge commits only (bindings), agent never pushes, main pre-pilot with per-push authorization | DEC-066, DEC-069, DEC-070 |
| C-38 | constitution §4 | Security baseline and vulnerability deadline | F-03, F-11; DEC-071 |
| C-39 | constitution §5 | Allowed coding agents | slide 11 (C37); C-05 catalog |
| C-40 | constitution §3 | Definition of done (task and work package) | C15, C18 |
| C-41 | constitution §5 | Monthly process review and lessons rule | F-09; LOOP-01 |
| AC-37 | spec §15 | Session cookies: httpOnly, secure outside localhost, SameSite=Lax, bounded lifetime | F-11 |
| AC-38 | spec §15 | Security response headers (CSP, frame-ancestors, nosniff, referrer policy, HSTS when deployed) | F-11 |
| AC-39 | spec §15 | Database least privilege: no table, view, sequence or function privilege for PUBLIC/anon/authenticated beyond a declared catalog; default privileges revoked; catalog sweep test | F-09, E36 |
| AC-40 | spec §15 | Encrypted database connections outside localhost, tests included | F-11 |
| AC-41 | spec §15 | Criterion assessments on submitted evidence recorded only by the project's evidence reviewer; any member raises a finding; the approver or the raiser resolves it | DEC-068 (spec-debt-DEC-068) |
| AC-42 | spec §15 | Generated-scope condition for the Gate 2 result (T-GUI04-03) | F-08 |
| AC-43 | — | Reserved, not allocated: the baseline has change cases (§4) but no revision-request record to classify; recorded as a baseline question in spec §16 | C19 |
| REQ-ACC-06, REQ-ACC-07 | spec §2/§4 | Release authority (DEC-062); assessments by the evidence reviewer (DEC-068) | spec debt |
| REQ-SEC-01…04 | spec §12 | Security baseline requirements behind AC-37…AC-40 | F-11, F-09 |
| — | spec | Release authority = org admin who is a current project member (DEC-062) stated in REQ-J07-01 / AC-30 text and §2 permissions; PRG-138 readings | spec-debt-DEC-062 |
| ADR-007 | plan/adr | Delivery controls and evidence custody (PR flow, required checks `gate` and `review-evidence`, merge commits, CI report custody) | DEC-069, DEC-070; SAFE-03 |
| ADR-008 | plan/adr | Security baseline and database privilege model (cookies, headers, TLS, default privileges, function catalog sweep, `asRole` helper) | F-09, F-11 |
| T-SEC01-01…05 | tasks §18 (new) | SEC-01: cookies; headers/CSP; TLS in tests; `asRole` helper + catalog sweep; migration 0025 (trigger-function revoke + default privileges) | SEC-01 |
| T-EVID01-01…05 | tasks §19 (new) | RW-GATE2-01 as package SDD-EVID-01 (the status tool's package pattern takes no digit inside an id): generated-scope blocker, migration 0026 (AC-42); evidence storage; coverage page decision; T-BOOT-05 completion and dry run; assessments by the evidence reviewer only, migration 0027 (AC-41) | RW-GATE2-01 |
| T-QUAL01-01…05 | tasks §20 (new) | QUAL-01: ESLint; schema snapshot in CI; remove backups; Playwright smoke with screenshots; release notes from records | QUAL-01 |
| SDD-SEC-01, SDD-EVID-01, SDD-QUAL-01 | tasks | Work-package ids for Gate 1 scope tokens | — |

## 2. Open choices — drafted on a default; OPEN-1…5, 7, 9 decided by DEC-072 (defaults accepted as a set); OPEN-6, OPEN-8 closed by the baseline

| Id | Choice | Default drafted | Why it matters |
|---|---|---|---|
| OPEN-1 | Designer role | No separate designer in the first wave; the approver (Stephen) accepts screen design; Demo checks every screen's UI states (spec §13) against Playwright screenshots kept as evidence | C-34, AC/UI evidence, T-QUAL01-04 |
| OPEN-2 | Browser test stack | Keep Vitest; add a Playwright smoke per journey J-01…J-05 happy path with screenshots | plan test stack, T-QUAL01-04 |
| OPEN-3 | Vulnerability deadline | Critical 7 days, high 30 days from the alert; moderate and low reviewed monthly; any exception recorded with owner and due date | C-38 |
| OPEN-4 | Allowed coding agents | The agents DEC-041 names (Codex, Cursor, Claude Code), Claude Code in use; adding another is a catalog decision by Stephen (C-05) | C-39 |
| OPEN-5 | Process review cadence | First working day of each month, Stephen and Demo, from `status.py` metrics; each lesson becomes a register row with a control | C-41 |
| OPEN-6 | Light-path approvals | **Closed by the baseline, not a choice:** baseline §4 requires Gate 2 for a defect repair and review plus Gate 1 for a gap; C-33 follows it | C-33 |
| OPEN-7 | Sole human committer (RW-SAFE-10) | Stephen is the only human committer; agent commits carry the co-author trailer. Git evidence 2026-10-04: since the legacy tip 8ea47c62, 128 commits authored by Stephen's identity and 6 GitHub merge commits; 108 of 126 non-merge commits carry the Claude co-author trailer | C-34 role register |
| OPEN-8 | Change-type classification in the product (AC-43) | **Closed:** not added — the baseline does not support it (spec §16 baseline question) | spec scope |
| OPEN-9 | Proposed values | Session idle lifetime 7 days (AC-37); HSTS max-age one year (ADR-008); configuration digest = SHA-256 of canonical JSON of the Supabase settings, falling back to `config.toml` (plan §3.1) | AC-37, ADR-008, DEC-066 per-push rows |
| OPEN-10 | Who records a project's evidence-reviewer designation in the GUI | **Decided: S** (DEC-073) — like approver appointment; the approver does not choose its own checker | REQ-ACC-07, T-EVID01-05 |

## 3. Rules for this revision

- Only the four approved-subject files, ADR-007, ADR-008 and this annex change on `rev/v0.4`; records change only in analyst-session rows.
- Every new clause and criterion cites its source (baseline section, decision row, audit finding). A product requirement the accepted baseline does not contain is not added; it is listed here as a baseline question.
- Existing identifiers are preserved; nothing is renumbered.
- Headers move to version 0.4 before hashing and do not change afterwards.
- Spec debt DEC-062 and DEC-068 is stated in the specification, so the rows that resolve `spec-debt-DEC-062` and `spec-debt-DEC-068` can be written before the Gate 1 verdict.

## 4. Path to Gate 1

Adoption of constitution v0.4 (Stephen, C-31) → readiness (tasks §1 checklist) → RV4 by Demo as a pull-request review citing sections → Gate 1 verdict naming the package commit and scope SDD-SEC-01, SDD-EVID-01, SDD-QUAL-01 → merge into `impl/first-wave`.

## 5. Drafting notes (2026-10-04)

- Drafted in four parallel streams against §1; reconciled by the analyst: AC-41 follows DEC-068 (assessments only — findings stay open to members); C-33 corrected to the baseline §4 change cases; C-39 default aligned with DEC-041; AC-41 given its own task T-EVID01-05.
- Facts found while drafting, for the reviewer: default privileges for postgres-owned functions already exclude anon and authenticated (PRG-208) — the live gap is EXECUTE on `overrides_immutable()`, so 0025's default-privilege revoke is a backstop; remote-mode tests use TLS without certificate verification (`rejectUnauthorized: false`), which AC-40 now forbids; `app/tests/db.ts` grants select on public tables to authenticated in remote mode, which T-SEC01-04 must declare or remove; an HttpOnly session cookie keeps session handling server-side (ADR-008).
- Pre-existing defect kept for RV4: spec §2 matrix cites `REQ-DLV-06`, which no section defines.
- `sdd/records/evidence/ci/MANIFEST.md` says ADR-008 will decide the long-term evidence store; in v0.4 that decision is ADR-007 (ADR-008 is the security baseline). The evidence record is left as written.

## 6. RV4 findings and fixes (2026-10-04)

- **F1** (SEC task checks under-specified): T-SEC01-01 now covers the session-refresh Set-Cookie, server-enforced 7-day inactivity expiry and removed-member denial with a live cookie (Files + middleware.ts, api/_lib.ts, config.toml, api/session.test.ts); T-SEC01-02 asserts headers on real responses per route class (page, API, attachment download, error, redirect), HSTS on deployed origins only, and zero CSP violations in the Playwright smoke (Files + src/security/headers.ts, e2e/csp-guard.ts; T-QUAL01-04 runs under the guard); T-SEC01-03 names every non-localhost consumer (runtime, migrations, exports, remote tests, scripts) behind one verifying helper, with negative tests and no fallback (Files + scripts/pg-connect.mjs, docs/guide/org-admin.md) — tasks.md §18, §20.
- **F2** (privilege catalog location; PUBLIC): one authoritative catalog `app/tests/privilege-catalog.ts` — ADR-008 Decision 4–5, tasks.md §18 T-SEC01-04/05, plan.md §2 (security row) and §6 row 39, spec.md §12 REQ-SEC-03 ("kept with the plan" replaced); PUBLIC, anon and authenticated explicit in the sweep, default-privilege revoke and migration 0025 (also tasks.md §17, spec REQ-SEC-03, this annex §1 AC-39).
- **F3** (recovery evidence assessed by the approver): plan.md §3.5 step 5 — operators execute, the evidence reviewer assesses (C-35, REQ-ACC-07), the approver gives the Gate 2 verdict; tasks.md §4 T-PLAN02-09 and §14 T-READY01-03 judge cells → QA → A. Left as is: plan §4.8 adjudicator (approver) settles judge disagreement inside the AI evaluation, not criterion assessment of delivered evidence.
- **F4** (AC-42 not fully covered): plan.md §6 row 42 and tasks.md §19 T-EVID01-01 enumerate the negative tests (no manifest, no regeneration/check evidence, no independent assessment, mismatched generation contract or approved source, code-only patch, other configuration/output), the coverage-inventory version in the non-applicability record, refusal of a silent decision and the scoped GOD-override path (Files + app/tests/gate2_overrides.test.ts).
- **F5** (a) screenshot custody aligned on plan §3.1a `sdd/records/evidence/e2e/<commit>/` (ADR-007 already matched) — tasks.md §20 T-QUAL01-04; (b) spec.md §2 matrix Gate 2 row cites the §6 Gate 2 accept row with REQ-J05-02, REQ-J05-03, AC-16, AC-17, AC-42 instead of undefined REQ-DLV-06 (the §5 drafting note stands as history); (c) plan.md §3.2 Incident paths — logical corruption restores from the 30-minute export; the PITR-in-place path marked not selected (DEC-026/027). Still stale outside this revision's files: `sdd/plan/ops/runbook.md` §3 class (b) keeps PITR in place; plan §8 still lists PITR restore duration as unverified.
- RV4 follow-up (review 5404906356): F1–F5 resolved; F6 (readiness subject vs reviewed head) answered in the records — the Gate 1 subject is the package commit, later commits add records only; F7 (residual PITR wording) fixed: plan §3.4 effort line and §8 unverified list mark PITR as not selected (DEC-026/027).
