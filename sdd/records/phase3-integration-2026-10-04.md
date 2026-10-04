---
id: REC-P3-INT-001
title: Phase 3 integration record — SDD-SEC-01, SDD-EVID-01, SDD-QUAL-01 (DEC-075)
status: record (written by the implementer; cited by the task rows of PRG-251 onward)
---

# Phase 3 integration — one linear chain on impl/first-wave e30a9f98, merged as PRs #205–#219

One linear chain, one commit per task, committed as "Claude (implementer)" with the two trailers; nothing pushed; source
branches phase3/{sec01,evid01,qual01} untouched (409cb428 / 46b16114 / 20f81f2e). 20f81f2e (old evidence) not carried.
Checks at every commit: `cd app && npm run typecheck && npm test` (PGlite), from aaef69de `npm run lint`, from 26ad81df
`npm run schema:check`; `python3 sdd/tools/status.py --check` (0 failures, 2 pre-existing warnings at every commit);
`python3 sdd/tools/sdd_docs.py --check` (ok at every commit); `python3 -m unittest discover -s sdd/tools -p 'test_*.py'`.
"3 skipped" = the remote staging tests of tls.test.ts (no STAGING_DATABASE_URL).
Final: `SEMGREP=<venv>/semgrep sdd/tools/precheck.sh` on HEAD 992e48f0 — passed (no backup files; records 0 failures;
docs current; 23 stored reports / 0 problems; 60 tool tests OK; audit 0 vulnerabilities; ESLint clean; snapshot
current; Semgrep 0 findings; gitleaks no leaks; typecheck; vitest 41 files / 303 tests: 300 passed, 3 skipped).

## Chain

| # | sha | subject | tests |
|---|---|---|---|
| 1 | 82d1d8e1 | tools: T-QUAL01-03 backup files are no longer ignored; precheck fails on any backup file in the tree | vitest 36/218 passed; tools 35 OK |
| 2 | 4095908c | app: T-SEC01-04 asRole helper and privilege catalog sweep (fails on the known gaps) | vitest 37/232: 231 passed, **1 failed by design** (AC-39 sweep); tools 35 OK |
| 3 | 549cb855 | app: T-SEC01-05 migration 0025 privilege lockdown (sweep passes) | vitest 37/233 passed; tools 35 OK |
| 4 | 5a993e76 | app: T-SEC01-01 session cookies, 7-day idle bound and membership on every request | vitest 39/248 passed; tools 35 OK |
| 5 | 64a25986 | app: T-SEC01-02 security response headers on every response | vitest 40/259 passed; tools 35 OK |
| 6 | 2614c6c3 | app: T-SEC01-03 verified TLS for every non-localhost database connection | vitest 41/282: 279 passed, 3 skipped; tools 35 OK |
| 7 | 07d14932 | app: T-EVID01-03 keep the coverage page; it shows provenance (AC-31) | vitest 41/286: 283 passed, 3 skipped; tools 35 OK |
| 8 | 87906637 | app: T-EVID01-01 Gate 2 generated-scope condition, migration 0026 (AC-42) | vitest 41/296: 293 passed, 3 skipped; tools 35 OK |
| 9 | 70024284 | app: T-EVID01-05 assessments by the evidence reviewer only, migration 0027 (AC-41) | vitest 41/303: 300 passed, 3 skipped; tools 35 OK |
| 10 | 873cc89e | tools: T-EVID01-02 store test reports with their SHA-256; the records check verifies them | vitest 41/303: 300 passed, 3 skipped; tools 52 OK; archive verify 23/0 |
| 11 | ca748eef | tools: T-EVID01-04 Gate 2 record format completed; dry run on SDD-GOD-01 | vitest 41/303: 300 passed, 3 skipped; tools 54 OK |
| 12 | 093a1bbc | app: fix sign-out link prefetch logging users out (C-33 bug path; found by T-QUAL01-04 smoke) | vitest 41/303: 300 passed, 3 skipped; tools 54 OK |
| 13 | aaef69de | app: T-QUAL01-01 ESLint (warnings fail) and Semgrep in the gate job and precheck | lint pass; Semgrep 0 findings; vitest 41/303: 300 passed, 3 skipped; tools 54 OK |
| 14 | 26ad81df | app: T-QUAL01-02 schema snapshot from the migrations on PGlite; the gate fails on a stale snapshot | lint pass; schema:check current (27 migrations, sha256 99bdc5f02be176ecedb7216e2e82716d42de865e2a016f530b4502289ccab54c); vitest 41/303: 300 passed, 3 skipped; tools 54 OK |
| 15 | 823443b6 | tools: T-QUAL01-05 release notes generated from the records | lint pass; schema current; vitest 41/303: 300 passed, 3 skipped; tools 60 OK |
| 16 | 01393266 | app: T-QUAL01-04 Playwright smoke J-01…J-05 with screenshots as evidence and a CSP guard | lint pass; schema current; vitest 41/303: 300 passed, 3 skipped; tools 60 OK; Playwright 7/7 (CSP enforced on every document) |
| 17 | 992e48f0 | evidence: T-QUAL01-04 smoke screenshots at 01393266 | precheck passed (above) |

## Per task: files and deviations

### T-QUAL01-03 — 82d1d8e1
files: app/.gitignore, sdd/tools/precheck.sh
deviations: (carried) listing/deletion of backups on Stephen's clone is manual (none in this tree). Integration: none.

### T-SEC01-04 — 4095908c
files: app/tests/db.ts, app/tests/privilege-catalog.ts, app/tests/privileges.test.ts, app/tests/{adapter_migrations,adapter_toggles,assessments,capabilities,deliveries,gate2,gate2_overrides,god,handoffs,projections,resume}.test.ts
deviations: (carried) (1) `npm test` RED by design at this commit — 1 failed (the sweep) until T-SEC01-05; ships in one PR with T-SEC01-05. (2) harness blanket `grant select … to authenticated` removed, not catalogued. (3) platform default entries of supabase_admin tolerated ("*"). Integration: none.

### T-SEC01-05 — 549cb855
files: app/supabase/migrations/0025_privilege_lockdown.sql, app/tests/privileges.test.ts, README.md, AGENTS.md, app/README.md
deviations: (carried) (1) README/AGENTS/app README generated status blocks regenerated (25 migrations). (2) default privileges revoked globally and in schema public. (3) staging apply/sweep, RW-SAFE-07 re-run, main push not done (remote). Integration: none.

### T-SEC01-01 — 5a993e76
files: app/src/app/auth/{callback,signin,signout}/route.ts, app/src/db/server.ts, app/src/middleware.ts, app/supabase/config.toml, app/tests/api/_harness.ts, app/tests/api/cookies.test.ts, app/tests/api/session.test.ts
deviations: (carried) (1) _harness.ts outside Files. (2) app/src/app/api/_lib.ts unchanged. (3) idle bound = server-signed last-use marker cookie (HMAC, service-role-derived key), no table; Auth inactivity_timeout hosted setting pending. (4) page denial shown through loadView(). (5) sign-out keeps global scope. Integration: none.

### T-SEC01-02 — 64a25986
files: app/e2e/csp-guard.ts, app/next.config.ts, app/src/app/layout.tsx, app/src/middleware.ts, app/src/security/headers.ts, app/tests/api/headers.test.ts
deviations: (carried) (1) layout.tsx force-dynamic (outside Files). (2) CSP named exception style-src 'unsafe-inline'; dev-only unsafe-eval/ws:. (3) headers.test builds and serves the app inside vitest (~70 s). (4) AC-38 not closed alone: deployed-origin HSTS pending; the CSP smoke now exists at 01393266 (local mode). Integration: the guard file is extended in the T-QUAL01-04 commit (see there), not here.

### T-SEC01-03 — 2614c6c3
files: app/.env.example, app/scripts/pg-connect.d.mts, app/scripts/pg-connect.mjs, app/scripts/readonly-checks.mjs, app/tests/db.ts, app/tests/tls.test.ts, docs/guide/org-admin.md
deviations: (carried) (1) app/supabase/prod-ca-2021.crt not added (dashboard download, pending Stephen). (2) pg-connect.d.mts outside Files. (3) no T-PLAN02-06 export runner to wire. (4) readonly-checks counts trigger functions. (5) .env.example appended without reading. (6) `supabase db push` sslrootcert handling to confirm on first staging push. Integration: none here (the unused NON_VERIFYING constant is used in the T-QUAL01-01 commit, where lint arrives).

### T-EVID01-03 — 07d14932
files: app/src/app/projects/[projectId]/coverage/page.tsx, app/tests/api/coverage.test.ts, app/vitest.config.mts
deviations: (carried) vitest.config.mts outside Files (JSX transform); the "page in the T-QUAL01-04 smoke" part is met by J-01 (05-coverage-inventory) at 01393266. Integration: none.

### T-EVID01-01 — 87906637
files: AGENTS.md, README.md, app/README.md, app/src/app/api/v1/submissions/[submissionId]/accept/route.ts, app/src/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/{ReviewActions,page}.tsx, app/src/domain/deliveries.ts, app/supabase/migrations/0026_gate2_evidence_conditions.sql, app/tests/api/{capabilities,gate2,gate2_overrides}.test.ts, app/tests/{capabilities,gate2,gate2_overrides,handoffs}.test.ts
deviations: (carried) (1) capabilities/api capabilities/handoffs tests (and api/gate2_overrides.test.ts, not named in the report) outside Files: Gate 2 calls state generated scope. (2) status blocks regenerated. (3) ProjectActions.tsx unchanged. (4) generated-scope proof attached to the Gate 2 statement, inventory version = coverage_inventory_version(). (5) check constraint NOT VALID. (6) independent assessor tightened by 0027. Integration: status blocks conflicted with 0025's and were regenerated with `sdd_docs.py --write` (26 migrations); 0026 adds no table, so no grant/catalog entry needed (sweep passes).

### T-EVID01-05 — 70024284
files: AGENTS.md, README.md, app/README.md, app/src/app/api/v1/projects/[projectId]/evidence-reviewer/route.ts, app/src/app/api/v1/submissions/[submissionId]/assessments/route.ts, app/src/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/{ReviewActions,page}.tsx, app/src/domain/membership.ts, app/supabase/migrations/0027_assessments_by_evidence_reviewer.sql, app/tests/api/{assessments,capabilities,gate2}.test.ts, app/tests/{assessments,capabilities,gate2,gate2_overrides,handoffs}.test.ts, app/tests/privilege-catalog.ts, app/tests/privileges.test.ts
deviations: (carried) (1) new evidence-reviewer route outside Files. (2) tests outside Files designate a reviewer user. (3) status blocks regenerated. (4) deliveries.ts unchanged. (5) assessments keep 0017 member-read policy. (6) 0027 redefines generation_proof_assessor_ok/generated_scope_proof. (7) designee must be a current member, not the approver. (8) no GUI for designation; org-admin guide not updated. Integration: (a) 0027's explicit `grant select on evidence_reviewer_designations to authenticated` (already in the migration) declared in app/tests/privilege-catalog.ts (`["evidence_reviewer_designations","0027"]`); catalog entries gain `since`; the "migration 0025 converges a drifted database" test now expects, after re-running 0025 alone, exactly the entries granted by later migrations (since > 0025) as MISSING and nothing UNDECLARED (it would otherwise fail once any later table is granted). (b) the new "anon and authenticated cannot designate" probe rewritten with asRole (T-SEC01-04's role-change check). (c) status blocks regenerated (27 migrations). privilege-catalog.ts and privileges.test.ts are outside this task's Files.

### T-EVID01-02 — 873cc89e
files: .github/workflows/sdd-gate.yml, docs/guide/kit.md, docs/guide/reviewer.md, sdd/records/evidence/ci/MANIFEST.md, sdd/sdd.toml, sdd/tools/archive_evidence.py, sdd/tools/precheck.sh, sdd/tools/sdd_config.py, sdd/tools/sdd_init.py, sdd/tools/status.py, sdd/tools/templates/sdd.toml, sdd/tools/test_archive_evidence.py, sdd/tools/test_status.py
deviations: (carried) (1) sdd_config.py, sdd.toml, templates/sdd.toml, sdd_init.py, kit.md outside Files. (2) sdd-gate.yml change applied by Stephen with the PR. (3) from PRG-251 the records PR must cite stored CI reports per v0.4 task (archive first). (4) no expiring-artifacts listing. Integration: applied cleanly (precheck.sh merged automatically with T-QUAL01-03's backup step).

### T-EVID01-04 — ca748eef
files: docs/guide/approver.md, docs/guide/reviewer.md, sdd/records/gate2-dry-run.md, sdd/records/gate2-record-and-review.md, sdd/tools/test_status.py
deviations: (carried) (1) evidence reviewer's review of the dry run is Demo's act, not done. (2) dry-run subject SDD-GOD-01. (3) delivery digest definition; review posted from the reviewer's account. (4) `\|` alternatives in the template row. Integration: none.

### Sign-out fix (outside any task) — 093a1bbc
files: app/src/ui/Shell.tsx
deviations: not a task (C-33 bug path), own commit so it can travel as its own PR; subject rewritten as instructed. Integration: none.

### T-QUAL01-01 — aaef69de
files: .github/semgrep.yml, .github/workflows/sdd-gate.yml, app/eslint.config.mjs, app/package-lock.json, app/package.json, app/scripts/pg-connect.mjs, app/src/adapters/markdown.ts, app/src/app/projects/[projectId]/ProjectActions.tsx, app/src/app/projects/[projectId]/capabilities/CapabilityActions.tsx, app/src/app/projects/[projectId]/packages/[packageId]/PackageActions.tsx, app/src/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/ReviewActions.tsx, app/src/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/{RevisionActions,page}.tsx, app/src/ui/api.ts, app/tests/adapters/openspec.test.ts, app/tests/gate_overrides.test.ts, app/tests/privileges.test.ts, app/tests/validate.test.ts, sdd/tools/precheck.sh
deviations: (carried) (1) no Next.js ESLint plugin (braces high advisory). (2) listed exception no-explicit-any in the 31 pre-lint test files (now 135 casts; counts updated per file in the config; none added). (3) Semgrep OSS 1.179.0 + unpinned community packs. (4) gate: npm cache on setup-node (same SHA pin), no new job/required check. (5) PR-side seeded-fault runs pending Stephen. (6) hooks rules scoped to src/ in the T-QUAL01-04 commit. Integration: (a) the inline nosemgrep in readonly-checks.mjs dropped — T-SEC01-03 already replaced the unverified connection (kept SEC's version); Semgrep on the tree: 0 findings. (b) lint fixed, not excepted, on SEC files: tests/privileges.test.ts types the remote pin (`Db & { pin? }`) instead of `any`; scripts/pg-connect.mjs uses its unused NON_VERIFYING to word the refusal (known weak mode vs unknown mode; both still refused). (c) sdd-gate.yml header comment and precheck.sh merged with T-EVID01-02 (stored-report step kept, ESLint/Semgrep added); all action SHA pins unchanged. (d) app/package-lock.json: QUAL's regenerated lockfile had dropped 7 of next's 8 platform @next/swc-* optional entries (incl. linux-x64-gnu, the CI runner's), so `next build` (headers.test) rewrote the lockfile during every test run; entries restored exactly as in e30a9f98 (audit 0 vulnerabilities; the build no longer touches the lockfile). pg-connect.mjs and privileges.test.ts are outside this task's Files.

### T-QUAL01-02 — 26ad81df
files: .github/workflows/sdd-gate.yml, app/package.json, app/scripts/schema-snapshot.mjs, app/supabase/schema.snapshot.sql, sdd/tools/precheck.sh
deviations: (carried) (1) rendered by PGlite 17.5 with the db.ts shim (matches the post-SEC-04 shim, no harness grant). (2) indexes, triggers, sequences, views, types, extensions, default privileges included. (3) PR-side stale-snapshot run pending Stephen. Integration: snapshot generated here from all 27 migrations (0025–0027 included; 130 functions once per name from 161 definitions; regenerated twice byte-identical; sha256 99bdc5f0…ab54c) — QUAL's deviation (4) "snapshot reflects 0001–0024" is resolved; gate comment merged.

### T-QUAL01-05 — 823443b6
files: .github/workflows/sdd-gate.yml, docs/releases/README.md, sdd/tools/precheck.sh, sdd/tools/release_notes.py, sdd/tools/test_release_notes.py
deviations: (carried) (1) v0.4 batch note not committed (waits for merge and records PR). (2) RW-* ids recognized. (3) titles clipped at 160. (4) bindings from the working-tree ledger by default. Integration: gate/precheck unittest step runs test_status, test_review_evidence, test_archive_evidence (EVID-02), test_kit and test_release_notes, after the stored-report step.

### T-QUAL01-04 — 01393266 (+ evidence 992e48f0)
files: app/.gitignore, app/e2e/csp-guard.selftest.spec.ts, app/e2e/csp-guard.ts, app/e2e/fixtures.ts, app/e2e/j01.smoke.spec.ts, app/e2e/j02.smoke.spec.ts, app/e2e/j03.smoke.spec.ts, app/e2e/j04.smoke.spec.ts, app/e2e/j05.smoke.spec.ts, app/e2e/support/env.ts, app/e2e/support/evidence-reporter.ts, app/e2e/support/local-supabase.mjs, app/e2e/support/local.json, app/eslint.config.mjs, app/package-lock.json, app/package.json, app/playwright.config.ts, app/tests/privileges.test.ts, docs/guide/reviewer.md; evidence commit: sdd/records/evidence/e2e/MANIFEST.md, sdd/records/evidence/e2e/013932660739f3d5008f63f647c37945c4a8bd5f/{SHA256SUMS,run.json,j-01…j-05/*.png (28)}
deviations: (carried) (1) local mode only (stand-in on PGlite); staging mode built, untested. (2) synthetic users/sessions via Auth admin + cookies, seeding through domain functions. (4) sign-out defect fixed in its own commit (093a1bbc). (5) draft-selector state defect NOT fixed; J-02 reloads. (6) evidence in a separate commit naming the tested commit. (8) QA review of screenshots vs spec §13 not done (Demo, DEC-072). (9) evidence 3.3 MB (28 PNG). QUAL deviation (3) (guard in fixtures.ts to avoid an add/add conflict) and (7) (J-05 designation) are resolved here. Integration: (a) one CSP guard — e2e/csp-guard.ts (T-SEC01-02's file) gains installCspGuardOnContext, CSP_GUARD_INIT, isCspConsoleReport, consoleViolation, pageViolations, formatViolations; fixtures.ts imports them (its own copy removed); self-test now 2 specs (context install as the fixtures use it; installCspGuard(page).assertNone() rejects). (b) the harness writes the server-signed last-use marker cookie (T-SEC01-01) as signLastUse() derives it, with the service-role key it already holds; signOut() drops it — without it the middleware refuses every harness session. (c) J-05: S designates the reviewer (designate_evidence_reviewer) before assessing (EVID-05, DEC-073); the approver fills "Units this version changes" and sees "not applicable" before accepting (EVID-01, AC-42). (d) tests/privileges.test.ts (T-SEC01-04's "role changes only in the asRole helper" check, which scans e2e/) lists e2e/support/local-supabase.mjs with its reason (PostgREST stand-in's per-request role switch) — the check failed on it otherwise. (e) csp-guard.ts and privileges.test.ts outside this task's Files. Run on clean HEAD 01393266: 7/7, 28 screenshots, SHA256SUMS sha256 da1ff06e051577b765118549e41d1447b1732501841cc8838b55470d0f7455a8 (sha256sum -c OK), run.json dirty [], CSP "enforced on every document" for J-01…J-05.

## Unresolved / pending (unchanged from the task reports unless noted)
- All remote parts listed as "pending Stephen" in the per-task reports (staging runs naming commits — now the integrated shas above —, CA file, hosted inactivity timeout, deployed-origin HSTS, PR-side seeded-fault runs, Demo's reviews, designate Demo as evidence reviewer before 0027 reaches main).
- Staging/main runs must name the integrated commits (e.g. 549cb855 for 0025, 87906637 for 0026, 70024284 for 0027), not the package-branch shas.
- J-02 draft-selector state defect (found by QUAL, not fixed).
