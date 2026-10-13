---
id: REC-READY-2026-10-14
kind: inventory-annex
title: Release readiness before kit 0.2.0 - open items and audit findings checked against the repository, with what this pull request closes and what still needs a decision or access
date: 2026-10-14
status: dated record of the analyst session that starts at PRG-817; later changes are new dated sections, never rewrites
derives_from: Stephen's request of 2026-10-13 23:39 +07 (PRG-807); REC-AUDIT-001 to REC-AUDIT-004, the closure ledger of 2026-10-08, the kit docs audit of 2026-10-10; DEC-123; PRG-807 to PRG-816
---

# Release readiness, 2026-10-14

Stephen asked for the kit release requirements and every audit report to be checked against the repository, for verified closures to be told apart from open findings, and for the actionable items to be fixed in one pull request with staging verification, tests and records. Nothing here is marked closed without evidence that a reader can re-run.

## 1. Method

Four read-only agents checked the repository at impl/first-wave 7a665c91 (PR #291's merge) on 2026-10-13 between 23:40 and 00:00 +07: REC-AUDIT-004 (findings F-001 to F-137, AC-01 to AC-42, gates G1 to G8); the earlier audits (REC-AUDIT-001 to -003, the closure ledger, the kit docs audit, the legacy secret triage); the kit release requirements; and every other open item `status.py` lists. Each ran the named tests on PGlite or cited an archived report, and each classified an item only on evidence. Their claims were then checked again where a record would rest on them, and two were rejected (section 6). The fixes were made by the implementer session PRG-807 to PRG-816 on fix/release-readiness-2026-10-13, reviewed under C-37 by a separate agent in two rounds, and run on staging under the PRG-794 guard.

## 2. Kit release 0.2.0: requirements and state

| Requirement | Source | State | Evidence |
|---|---|---|---|
| The tree declares the release | kit-maintainers section 4, audit4-F129 | met | `sdd/tools/kit-version` = 0.2.0; `kit_release.py build --version 0.2.0` succeeds, any other version is refused (test_kit_release) |
| MINOR bump when a workflow template changes, with a release note | kit-maintainers section 4 | met | 0.1.3 was declared but changes three workflow templates; Stephen chose 0.2.0 (PRG-808, DEC-131); the note is kit.md section 14, which ships in the archive |
| Reproducible archive | kit-maintainers section 4 | met | two builds at f8e7eb4e give sdd-kit-0.2.0.tar.gz sha256 e4eac5b23823824303c35527b12d27461a330428e7a5bd43582ca25857142b0e; the tag's build is from the merged commit, so its digest is read from the release run |
| DEC-123's code fixes (version stamp, Python 3.10 floor, no personal token, tag guard) | DEC-123 | met | kit.py refuses a mislabelled release; kit-update.yml reads `[kit]` without tomllib and uses the workflow token only; publish_release refuses an existing tag |
| `.` as implementation.dir | DEC-115 | met | aa3a8dd5 |
| Agent review of the code to be tagged | DEC-108, C-37 | met for this branch | two review rounds, verdict ready to merge (PRG-814); the tag needs the pre-tag diff from the last reviewed head |
| First-contact address | kit-contact-confirm | met | Stephen confirmed info@cyberskill.world (PRG-808) |
| Token guidance | kit-token-replace (guidance part) | met | kit.md section 2 names a classic token with only read:packages; GitHub's documentation ("Working with the Container registry", read 2026-10-13) says GitHub Packages accepts classic tokens only |
| Signing key and environment | DEC-108 | in place | environment kit-release with tag policy kit-v*, SDD_KIT_SIGNING_KEY set, ruleset protect-kit-release-tags active (read back 2026-10-13) |
| Tag kit-v0.2.0 on the merged commit | DEC-108, DEC-123 | open | Stephen, after this pull request merges |

Not preconditions of the tag but due before kit-pilot (DEC-123): kit-licence, kit-key-custody, the token itself (kit-token-replace: a classic read:packages token on a machine account, which also needs DEC-123's "fine-grained" wording amended), gam-repo-secrets and gam-npm-audit.

## 3. Closed or advanced in this pull request

| Item | What changed | Evidence |
|---|---|---|
| audit4-db-staging (F-088 to F-091, and F-099) | the races run on staging: session B must block on session A's lock, then the invariant is checked; a control shows calls sharing no lock are caught | app/tests/audit4_races.test.ts, 6 of 6 on staging (PRG-813) |
| F-090 residual | Apply is off while an apply is pending | tests/ui/apply_pending.test.ts |
| AC-29 refusal (review4-lows-rest, low 1) | Gate 2 refuses out-of-scope work, and no override stands in for it | migrations 0075 and 0076, tests in exports.test.ts (each fails without its migration); staging at 0076 |
| review4-lows-rest, low 3 | the maintenance-guard test finds writes with only, aliases, quoted names, merge and execute | audit4_maintenance.test.ts |
| review8-L1, review8-L2, review8-notes | governed_paths strips HFS-ignorable code points; --full-history; fail closed on an unreadable base and on git failures; a missing blob is not an absent file | test_governed_paths.py, each new test seen failing first |
| withrollback-nesting, bucket-test-lows L4 | withRollback refuses nesting and keeps fn's error; a failed pinned client is destroyed | db_helpers.test.ts |
| j02-draft-selector | Start discovery picks up a draft created after the first render | tests/ui/draft_selector.test.ts |
| ux-notes-ui-pass (two of three) | breadcrumbs on the draft and discovery pages; empty review, contributor and Gate 1 panels say so | next build; the HTTP 200 of the denial page is left (PRG-059: not a spec requirement) |
| runbook-pitr-stale, F-085 | runbook and environment.md state PITR off, the 30-minute exports and the staging schema token | sdd/plan/ops |
| F-086 | #291's merge CI report archived | MANIFEST row 7a665c91 |
| pr283-nit | the unused `tags` alias removed | kit.py |
| LSN-002, LSN-015, LSN-016, LSN-020 | controls: ignored-source checks (precheck and gate), tool tests under Python 3.10 in the gate, the hand-over rule and precheck's SHA-256 and diff | seeded checks; the 3.10 step runs on the pull request's CI |

## 4. Verified closed before this pull request (sampled with evidence)

REC-AUDIT-004 at 7a665c91: the app findings F-022, F-023, F-024, F-028, F-029, F-032 (database half), F-033, F-037, F-038, F-039, F-041, F-042, F-043, F-046, F-047, F-048, F-050, F-052, F-053, F-054, F-055, F-056, F-057, F-060, F-061, F-094, F-097, F-099, F-102 and F-115, fixed by migrations 0036 to 0074 with tests passing on PGlite and on staging (archived report 01ba34ce at a9b2e22d, whose app/ equals 7a665c91); the tool findings F-013, F-016, F-066, F-069, F-071, F-073, F-075, F-077, F-106, F-127, F-131, F-132, F-136 and F-137, with tests in the tool suite (285 OK); the records-only findings F-014, F-017, F-019, F-030, F-068, F-101, F-104, F-105, F-111 and F-112, spot-checked (no fail-first test by their nature). Acceptance criteria verified under C-40 (reported complete, not done; done needs Demo's evidence review): AC-02, 03, 04, 05, 07, 08, 09, 10, 11, 12, 13, 14, 15, 16, 17, 23, 24, 25, 26, 28, 29, 30, 31, 34, 35, 36, 37, 39, 40, 41 and 42; AC-18 is now backed by the staging races (section 3). Partial: AC-22, AC-27, AC-38; due at a named task: AC-01, AC-06, AC-19, AC-20, AC-32; blocked: AC-21, AC-33. The G2 matrix (annex section 8 of REC-AUDIT-004) uses statuses G2 does not define (partial, due at tasks other than T-READY01-01) and cites reports at b963c924; the review session that writes note 9.2 should restate it on the merged commit. Earlier audits: REC-AUDIT-001 F-1, F-3 to F-10, F-12 to F-16; REC-AUDIT-002 F-03, F-04 (from files_at_commit_from_prg on), F-06, F-08, F-09, F-11, F-12; the remediation-wave tasks RW-ENF-03 to -09, GATE2-01, QUAL-01, REV-04, SEC-01, SAFE-00, -05, -09, -10; the legacy secret triage; the nine kit-docs-audit defects with their tests.

## 5. Still open after this pull request

Needs Stephen's decision:
- storage-truncate-default (owner: an analyst session, Stephen at the v0.8 Gate 1). Facts read back from staging on 2026-10-14 00:36 +07 in a read-only transaction: storage.objects and storage.buckets are owned by supabase_storage_admin, which granted TRUNCATE to anon and authenticated (grantor supabase_storage_admin, not grantable); the migration role postgres holds TRUNCATE with grant option but is not a member of the owner, and a REVOKE by postgres removes only grants postgres made, so no migration can take the platform's grant away, and a BEFORE TRUNCATE trigger needs ownership too. Exposure: clients reach SQL only through PostgREST, which serves the schemas public and graphql_public (app/supabase/config.toml) and issues no TRUNCATE; the Storage API runs as its own role. Options: (A) accept, recording that reason, and add a check that fails if storage ever becomes an exposed schema; (B) ask Supabase to change the platform's grant, and accept until they answer. Not decided here.
- replay-args-hash (deferred by Stephen to its own pull request, PRG-809) and pairing-rate-limit (next batch, PRG-809).
- kit-licence, kit-key-custody (the four questions in docs/guide/kit-signing-key.md section 5), the DEC-123 token wording.
- README-licence (undefined since PRG-001: state its meaning or close it), agent-account-check (the organization has 13 of 13 seats: a machine account needs a new paid seat), review-channel, records-growth, RW-OPT-01, P03-2, P03-6, P03-7, T-PLAN02-06-runner, the dependabot-major-prs rest (Next 16, Vitest 5, TypeScript 7), gate2-governing-revision, gate2-generated-scope, the v0.8 spec debts (DEC-093, -094, -096, -097, -118, -122, -127, -128; DEC-093, -094 and -096 are not in the v0.8 draft yet).

Needs access or a person's hands:
- signed-url-real-bucket and the six leftover staging objects (bucket-test-lows N4): the staging service-role key, which this machine does not hold (Stephen chose to leave both, PRG-808).
- review4-lows-rest rest: nosniff on storage downloads (a Storage API read) and an atomic kit publish (a registry cannot publish atomically; at most the concurrency group serializes it).
- cloud-secrets (overdue since 2026-10-12), sb-secret-key-revisit, review4-ruleset-prt (a DEC row then the ruleset), d130-residual, ai-repo-move and audit4-pr289 (DEC-129), kit-0.2.0 tag, kit-channel-setup, gam-repo-secrets.
- Demo: bugfix-signout-verify and p3-screenshot-review (both overdue since 2026-10-12), two-member-loop, attest-demo-workstation, demo-review-cadence. Stephen: ollama-reattest (due 2026-10-13), the T2 attestation renewal by 2026-11-04 10:28 UTC (F-084; the G8 checklist files it under attest-demo-workstation, which PRG-393 defines as Demo's first attestation: it needs its own id).
- F-110: seven app/.next-check-* directories on Stephen's disk.

Time-gated: cli-token-renewal-2027-01-02 (due 2026-12-26), monthly-review-2026-11 (2026-11-02), LSN-023 (2026-11-02).

Open in code but not taken here, with the reason: T-PORT01-02-zip and org-policy-settings-surface are implementation tasks inside authorized packages, each with its own spec reading and review, so they belong in a task batch; the review lows of this branch (the generated-scope proof in the Gate 2 panel, a separate scope-blocker field from delivery_view, a blob-type check in governed_paths, and two unchanged functions repeated in 0076) are tracked for the next batch.

## 6. Claims checked and rejected

- REC-AUDIT-001 F-11 (concurrent sessions) is not closed: 8eaf4646 reports open sessions on other remote branches, but the ledger keeps it partly because cloud sessions reach the remote only on merge, which that change does not address.
- governed_paths.py is not a newly shipped kit tool (it is not in sdd_init.TOOLS or the 0.2.0 archive); the release note does not say it is.

## 7. Dated 2026-10-14: the scope check after the security review of the pushed branch

After pull request #292 was opened, a background security review of the pushed commits found two issues in migration 0076: any current member could block another delivery's Gate 2 for good, by recording a run manifest with that delivery's output commit and an unrelated task (run manifests are member-recorded and immutable, and 0076 made scope non-overridable); and the run an acceptance cites was scope-checked only after the decision. Stephen chose to count only the runs the delivery's declared humans recorded, plus the cited run, checked at acceptance (DEC-132, PRG-820). Migration 0077 does that, and 0078 makes the trace count the same runs (a review round reproduced the trace saying "accepted, not in scope") and refuses a cited run of another project. Both are on staging (PRG-821, PRG-822); the suite passed there at 3e430f56 (PRG-823).

The security review then flagged 0077 as a control regression, which is the trade-off the question named: a run recorded by a member the delivery does not declare is not counted. Neither rule is complete while nothing binds a run to the delivery it produced; that binding is the open item scope-run-binding, due before the first Gate 2. The smaller review findings are tracked as scope-review-lows, among them the confirmation that operators count as declared humans.
