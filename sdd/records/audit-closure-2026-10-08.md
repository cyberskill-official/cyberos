---
id: REC-AUDIT-CLOSE-001
title: Audit closure ledger — every finding of REC-AUDIT-001, -002, -003 and every open lesson
date: 2026-10-08
status: living record (dated); a row changes only by a dated note below it, with the evidence that changed it
derives_from: DEC-101 (SDD first; findings resolved only with evidence); sdd/records/audit-2026-10-03-sdd-process.md (REC-AUDIT-001), audit-2026-10-04-sdd-benchmark.md (REC-AUDIT-002), audit-2026-10-05-reaudit.md (REC-AUDIT-003); sdd/records/lessons.md; sdd/plan/ops/remediation-wave.md (PLAN-RW-001)
owner: Stephen Cheng (decisions); Claude (analyst) keeps it
---

# Audit closure ledger — 2026-10-08

The three audits name 41 findings and corrections, and the lessons register holds 13 open lessons. This ledger states for each one where it stands **now**, on impl/first-wave at `dd416017`. Each status rests on evidence that was read back, not on a plan task being marked "covered". REC-AUDIT-003 §4 warned against that kind of closure.

Status: **resolved** (evidence named), **partly**, **open**, **delivered** (built, waits for a Gate 2 to accept it), **judgment** (only a decision by Stephen closes it), **accepted** (decided; the residual stays visible).
Work: **K** SDD kit, **P** SDD process checks, **R** revision v0.8, **J** Stephen's judgment, **O** CyberOS operations (not SDD; keeps its own date).

Verified for this ledger (2026-10-08 02:51–03:10 +07):
- default branch `impl/first-wave` (API);
- `tsbuildinfo` untracked (`git ls-files`);
- `architecture.md:4-5` still "0.1-draft … nothing here is selected";
- every action in the workflows pinned by commit (5 + 1 pins, 0 tag refs);
- `.github/dependabot.yml` present;
- ruleset `protect-impl-first-wave` bypass list empty (PRG-546);
- 45 stored reports verified (`archive_evidence.py verify`);
- `sdd-gate.yml` has no ignored-source step and no Python 3.10 job;
- `status.py` lists untracked caveats but does not fail on them;
- LSN-008 closed at PRG-418, though its control text still describes the v0.4 ruleset (1 approval, code-owner review).

Dated notes on the verified list (REC-AUDIT-004 F-014):

- 2026-10-12: "status.py lists untracked caveats but does not fail on them" is no longer true. Since PR #275 (merged acac4fa6, PRG-591) `status.py --check` fails an untracked strong caveat on an enforced row; lessons.md closes LSN-003 on 2026-10-08.
- 2026-10-12: the LSN-008 bullet is superseded. Its control text was restated for revision v0.6 on 2026-10-08 (PRG-589; lessons.md row LSN-008, "restated 2026-10-08").
- 2026-10-12: "`sdd-gate.yml` has ... no Python 3.10 job" still holds at 7396e998 (LSN-015, open).

## 1. REC-AUDIT-001 (2026-10-03, SDD process)

| Finding | Status | Evidence / what remains | Work |
|---|---|---|---|
| §1 arrival protocol, "last ten rows" | resolved | AGENTS.md arrival protocol; standing register; status.py sessions section | — |
| §2 login dashboard (resume panel) | delivered | T-GUI01-05 reported complete, staging check passed (PRG-116/117); accepted only at the first Gate 2 | — |
| §3 portability (SDD kit) | partly | Kit with required project values, init, adopt, configure and verify (PR #271); remaining: a second-repository pilot (`kit-pilot`, 2026-10-30), private distribution and upgrades (DEC-103, `kit-release-channel`), the read-only view (DEC-102, `kit-viewer`), tool messages that still cite CyberOS clause ids, `LEGACY_TIP` duplicated in sdd-gate.yml | K |
| F-1 fresh clone on legacy | resolved | default branch impl/first-wave (API, this ledger); legacy/v1 protected (PRG-550/554) | — |
| F-2 approved files describe themselves as drafts | partly | spec, plan and tasks carry plain versions; `architecture.md:4-5` still "0.1-draft … nothing here is selected" (approved file, C-13): restate it in revision v0.8 | R |
| F-3 T-GOD-02 depends on unauthorized work | resolved | v0.3 split T-GOD-02a/02b (DEC-061) | — |
| F-4 entry documents stale | resolved | generated status blocks, checked by the gate (`sdd_docs.py --check`) | — |
| F-5 Gate 2 evidence may expire | resolved | stored reports with SHA-256 (T-EVID01-02); scope widened (evidence-scope, PRG-524); 45 verified | — |
| F-6 no records validation in CI | resolved | `gate` runs `status.py --check` on every push and pull request | — |
| F-7 constitution preamble | resolved | `constitution.md:12` admits owner-adopted operating rules under C-31 | — |
| F-8 plan contradicts itself on recovery | resolved | plan §3 restated in v0.3 (REC-AUDIT-003 §3) | — |
| F-9 untracked time bombs | resolved | tokenized: `cli-token-renewal-2027-01-02`, `sb-secret-key-revisit`; register §4 | — |
| F-10 thin C-11 evidence; GUI review fields | judgment | the GUI's required review fields never apply, because the project's reviews happen on GitHub (REC-AUDIT-003 §3): either route gate reviews through the GUI once it is used for CyberOS's own gates, or accept that GitHub reviews carry C-36's content (`review-channel`) | J |
| F-11 concurrent sessions | partly | live-session warning and one-writer rule in place; cloud sessions start and end in one minute and reach the remote only on merge, so the warning cannot see them (REC-AUDIT-003 §3) | P |
| F-12 build artifact tracked | resolved | `git ls-files` lists no tsbuildinfo | — |
| F-13 annex headers stale | resolved | proposal-god-role.md and handoff-first-wave.md carry dated status lines; the handoff no longer says `app/` is absent | — |
| F-14 pipe in cells | accepted | parser honours `\|`; DEC-033 keeps its warning (append-only log) | — |
| F-15 timestamps from memory | partly | row order checked (5 historical anomalies kept); times quoted inside cells unchecked (LSN-017) | P |
| F-16 tool bugs | resolved | status.py v2 and later | — |

Dated notes on section 1:

- 2026-10-12, portability row (REC-AUDIT-001 section 3): stays partly, with less remaining (REC-AUDIT-004 F-014). Done since this ledger: tool messages without CyberOS clause ids and `legacy_tip` read from sdd/sdd.toml in CI (kit-hardening, PRG-589, bound in PRG-590); the read-only view (kit-viewer, PRG-594); the release channel (kit-release-channel, PRG-598, DEC-105); the installer (kit-install, PRG-646); the first release kit-v0.1.2, pushed and read back (PRG-727). Remaining: `kit-pilot` (open; DEC-123 makes it wait on kit-licence, kit-key-custody and kit-token-replace) and `kit-channel-setup` (open). REC-AUDIT-004 F-006, the kit as a product without criteria or a gate, goes into revision v0.8 under DEC-121 (v08-audit4-gaps).
- 2026-10-12, F-15: partly -> resolved, one residual (REC-AUDIT-004 F-014). Times quoted inside cells are checked since LSN-017 closed on 2026-10-08 (PR #275, merged acac4fa6). Residual: the `enforcement` cut-overs in sdd/sdd.toml have no upper bound, so one edit can silence the check (REC-AUDIT-004 F-066).

## 2. REC-AUDIT-002 (2026-10-04, benchmark)

| Finding | Status | Evidence / what remains | Work |
|---|---|---|---|
| F-01 production ahead of acceptance; keys in dev | partly | main is pre-pilot with per-push authorization (DEC-066); production keys and the CLI token still in the cloud environment (`cloud-secrets`, due 2026-10-12) | O |
| F-02 no merge-blocking gate | resolved | pull request required, `gate` and `review-evidence` required, no bypass actor (PRG-546); 54 of 54 merges by pull request at REC-AUDIT-003; residual workflow gap closes with revision v0.8 (DEC-097) | R |
| F-03 secret and dependency protection | resolved | dependabot.yml, npm audit, gitleaks, Semgrep in `gate`, actions pinned by commit | — |
| F-04 completion not bound to commits | resolved | `commit:` binding enforced; stored-report rule bound to the checked commit's history (PR #265); 54/54 completions bound (status metrics) | — |
| F-05 one person holds every authority; thin review | judgment | DEC-086 made approval optional on Stephen's pull requests and added independent agent reviews (evidence, not approval); human review substance at the gates stays LSN-009's open control | J |
| F-06 Gate 2 evidence perishable | resolved | see REC-AUDIT-001 F-5; T-BOOT-05 still drafted (Gate 2 record format, `gate2-record-and-review.md`) | — |
| F-07 no light path; spec debt untracked | resolved | C-33 paths; `spec-debt-*` tokens block gate verdicts (status.py 9e); 4 open: DEC-093, -094, -096, -097 | R |
| F-08 task scope narrowed silently | resolved | `deviations:` field enforced; the one case recorded (PRG-389) | — |
| F-09 lessons in prose; hand-kept lockdown | partly | lessons register with controls (C-41); privilege sweep test; LSN-004 (one role helper) still open | O |
| F-10 stale entry docs; no user guide | resolved | generated blocks; docs/guide/ role guides | — |
| F-11 web hardening | resolved | CSP, HSTS, nosniff, httpOnly and secure cookies, tested (REC-AUDIT-003 §1) | — |
| F-12 SQL and repo upkeep | resolved | schema snapshot and ESLint in `gate` | — |
| F-13 not reusable as a kit | partly | see REC-AUDIT-001 §3 | K |
| Matrix 12.9–12.11, 12.13 (PR review practice) | judgment | PRs bundle tasks by design (DEC-086); file-level review is the agent review's; evidence review by Demo not yet exercised (first Gate 2) | J |

Dated notes on section 2:

- 2026-10-12, F-02: resolved -> partly (REC-AUDIT-004 F-013). The row's own text names the residual, and DEC-097 says anyone who can push a branch can make the review check pass in their own pull request and merge without an approval, so "resolved" overstated it. Since this ledger: PRG-701 found that a writer's workflow could approve as github-actions[bot] (H-1, fixed in PR #281, PRG-702); DEC-117 (2026-10-12) records from a collaborators read-back that nine accounts besides zintaen held push, so DEC-097 (4) was not in force, and moves every account except zintaen and cyberskill-demo to Triage (read-back token d117-write-readback); DEC-116 adds a gate path allow-list (audit4-F002, audit4-F064). F-02 is resolved only when the v0.8 code-owner rule is active and read back and the DEC-117 roles are read back.
- 2026-10-12, F-04: resolved -> partly (REC-AUDIT-004 F-013). REC-AUDIT-003 section 3 called it partly because binding checks that a commit exists, not what it contains. That still holds at 7396e998: status.py builds its set of known paths from every commit on every ref plus the index (`git log --all --name-only` and `git ls-files`, status.py line 578), so a `files:` path passes if it ever existed anywhere, not because the bound commit contains it. The stored-report rule of PR #265 (the bound commit must hold the report commit in its history) answers the "that its checks ran" half. F-04 is resolved when status.py checks each `files:` path against the bound commit, with a seeded test.
- 2026-10-12, F-09: partly -> resolved (REC-AUDIT-004 F-101). The remaining part, LSN-004's one role helper, was already in place when this ledger was written: app/tests/privileges.test.ts lines 203-230 (added in 4095908c, 2026-10-04) fail the required `app` check on any role change outside app/tests/db.ts and the listed e2e stand-in. lessons.md closes LSN-004 on 2026-10-12.
- 2026-10-12, F-07: status unchanged; the count in the row is stale (REC-AUDIT-004 F-014). Open spec debt at 7396e998 (status.py open items): DEC-093, DEC-094, DEC-096, DEC-097, DEC-118 and DEC-122.
- 2026-10-12, F-13: as the section 1 note on the portability row.

## 3. REC-AUDIT-003 (2026-10-05, re-audit)

| Correction | Status | Evidence / what remains | Work |
|---|---|---|---|
| 1 records contradicted by GitHub | partly | corrected (PRG-396/397); read-back rule in AGENTS.md; no automated comparison (LSN-023) | P |
| 2 review as a click | judgment | as REC-AUDIT-002 F-05 | J |
| 3 evaluation path vs approved plan | resolved | DEC-089, revision v0.7 Gate 1 (DEC-090) | — |
| 4 secrets in the cloud environment | open | `cloud-secrets`, due 2026-10-12 | O |
| 5 no environment for the first Gate 2 | open | `preview-environment` | O |
| 6 stored evidence covers three packages | resolved | evidence-scope (PRG-524): first Gate 2 packages added | — |
| 7 record-keeping grows faster than control | judgment | proposal: move delivery logistics (C-34…C-41 detail) from the constitution into an operations annex in revision v0.8, and keep rows short (`long_row` warnings PRG-509/510/514) (`records-growth`) | J/R |
| Smaller drift | resolved, one residual | register lines corrected (PRG-398); ADR-007 "no bypass actor" true since PRG-417; `sast-semgrep` closed; residual: `architecture.md` header (F-2 above) | R |

Dated notes on section 3:

- 2026-10-12, correction 5: still open, now placed (REC-AUDIT-004 F-014). DEC-118 puts the first Gate 2 after the Gate 1 of revision v0.8; `preview-environment` follows that Gate 1 and needs its own authorization.
- 2026-10-12, correction 4: still open on its due date; REC-AUDIT-004 F-080 found the production keys and the CLI token still in the cloud environment on 2026-10-11 (`cloud-secrets`).

## 4. Open lessons (sdd/records/lessons.md)

The lessons register is the authority for these; it already names owner and due. This table only places them in the order of work.

| Lesson | Control still missing | Work | Due |
|---|---|---|---|
| LSN-002 | gate step: no source path is ignored by `.gitignore` | P | 2026-10-30 |
| LSN-003 | `status.py --check` fails on an untracked strong caveat, with a fixture test | P | 2026-10-30 |
| LSN-004 | one role helper in app/tests; check that `set role` appears only there | O | 2026-10-30 |
| LSN-009 | review depth: monthly review checks what reviews found (C-41) | J | 2026-11-02 |
| LSN-010 | `status.py --check` fails a main-push row without its authorization, file hashes, schema version and configuration digest | P | 2026-10-30 |
| LSN-013 | archive every new CI and staging report before it expires | O | 2026-11-30 |
| LSN-015 | the tool tests run under Python 3.10 in `gate` | P | 2026-10-16 |
| LSN-016 | transferred files listed with SHA-256 and re-hashed on arrival | P | 2026-10-16 |
| LSN-017 | times quoted inside cells checked against their row | P | 2026-10-30 |
| LSN-019 | reviewer's own hash run recorded | J | 2026-11-02 |
| LSN-020 | `_incoming/` hand-over shows a diff against the branch before `mv` | P | 2026-10-30 |
| LSN-021 | open the next pull request only after the previous one merged | J (practice) | 2026-11-02 |
| LSN-023 | automated comparison of merge rows with the GitHub API | P | 2026-11-02 |
| LSN-008 (closed) | control text still describes the v0.4 ruleset; restate it with the v0.6 controls (DEC-086, PRG-417) | P (text only) | with the next lessons edit |

Dated notes on section 4:

- 2026-10-12, LSN-004: closed, not open (REC-AUDIT-004 F-101). The check that `set role` appears only in the helper exists since 4095908c (app/tests/privileges.test.ts lines 203-230) and runs in the required `app` check; lessons.md records the closure on 2026-10-12.
- 2026-10-12, LSN-003: closed 2026-10-08 (lessons.md Status changes; PR #275, merged acac4fa6; tests `test_an_untracked_strong_caveat_fails_until_a_row_takes_it` and `test_caveat_tracking_rules`) (REC-AUDIT-004 F-014).
- 2026-10-12, LSN-017: closed 2026-10-08 (lessons.md Status changes; PR #275; tests `test_quoted_times_without_a_date_or_in_iso_form`, `test_a_quoted_time_before_the_cut_over_is_reported_only`, `test_an_impossible_quoted_date_fails_with_its_row`) (REC-AUDIT-004 F-014).
- 2026-10-12, LSN-010: closed 2026-10-09 (lessons.md Status changes; PR #279 and PR #280; tests `test_main_push_authorization_must_be_the_approvers_and_not_withheld` and `test_an_agent_name_that_reads_as_a_retraction_does_not_authorize`). Its other half, no production key in the development environment, stays with `cloud-secrets` (REC-AUDIT-004 F-014).
- 2026-10-12, LSN-008 (closed): the control text was restated for v0.6 on 2026-10-08 (PRG-589); nothing remains (REC-AUDIT-004 F-014).
- 2026-10-12: with these notes nine lessons are open: LSN-002, -009, -013, -015, -016, -019, -020, -021 and -023.

## 5. Order of the SDD work (DEC-101)

1. **K: kit hardening.** `pr271-review2-findings`; tool messages without CyberOS clause ids; `LEGACY_TIP` read from sdd.toml in CI. One pull request, with an agent review.
2. **P: process checks that make the kit trustworthy elsewhere.** LSN-003, LSN-017, LSN-015, LSN-002, LSN-010, then F-11 (cloud sessions visible to the live-session warning) and LSN-023 (an optional `--github` read-back mode). One or two pull requests.
3. **K: `kit-viewer`** (DEC-102).
4. **K: release channel and upgrade path.** Once Stephen confirms `kit-release-channel` (DEC-103), and `kit-licence` before any outside project.
5. **K: `kit-pilot`** on a second repository chosen by Stephen (2026-10-30).
6. **R: revision v0.8.** DEC-097 and DEC-099/100 text, the `architecture.md` header (F-2), and `records-growth` if Stephen chooses it; after `agent-account-check` is recorded or deferred.
7. **J: Stephen's judgment items,** one question at a time: `review-channel` (F-10), `records-growth` (correction 7); LSN-009, LSN-019 and LSN-021 at the monthly review (2026-11-02).

Not SDD, kept on their own dates: `cloud-secrets` (2026-10-12), `preview-environment`, LSN-004, LSN-013. LSN-016 and LSN-020 are about hand-over practice, so they sit in step 2 only because the kit will carry the rule to other projects.

Dated notes on section 5 (REC-AUDIT-004 F-014):

- 2026-10-12, step 1: done. kit-hardening and `pr271-review2-findings` resolved at PRG-590 (commit 0e4605e7), including tool messages without CyberOS clause ids and `legacy_tip` read from sdd.toml in CI (PRG-589).
- 2026-10-12, step 2: partly done. LSN-003 and LSN-017 closed 2026-10-08, LSN-010 closed 2026-10-09; LSN-015, LSN-002, F-11 and LSN-023 remain.
- 2026-10-12, step 3: done (kit-viewer, PRG-594).
- 2026-10-12, step 4: the release channel is done (DEC-105, PRG-598; kit-install PRG-646; kit-v0.1.2 read back PRG-727); `kit-licence` is still open and DEC-123 adds kit-key-custody and kit-token-replace before kit-pilot.
- 2026-10-12, step 5: `kit-pilot` waits on the DEC-123 items.
- 2026-10-12, step 6: revision v0.8 now also carries DEC-118's answer to F-01 (spec-debt-DEC-118), the REC-AUDIT-004 spec gaps of DEC-121 (v08-audit4-gaps) and spec-debt-DEC-122; DEC-118 places the first Gate 2 after the v0.8 Gate 1.
- 2026-10-12: LSN-004 is closed (section 4 note), so it leaves the "not SDD" list.

## 6. Totals

Of the 41 findings and corrections:
- **24** resolved with evidence and **1** accepted;
- **8** partly resolved;
- **2** open (both operations);
- **5** need Stephen's judgment;
- **1** delivered and waiting for Gate 2.

13 lessons are open; 1 closed lesson needs only its control text restated.

Dated note on section 6 (REC-AUDIT-004 F-014):

- 2026-10-12: after the notes of 2026-10-12 above (F-15 and F-09 to resolved, F-02 and F-04 to partly) the counts are unchanged in total: 24 resolved, 1 accepted, 8 partly, 2 open, 5 judgment, 1 delivered. Nine lessons are open and none needs its control text restated. REC-AUDIT-004 (sdd/records/audit-2026-10-11-sdd.md) holds the findings of 2026-10-11; any session that resolves an item this ledger names adds the dated note here in the same session.
- 2026-10-14, release-readiness inventory (sdd/records/release-readiness-2026-10-14.md, PRG-817): section 4 lessons LSN-002, LSN-016 and LSN-020 closed and LSN-015's control in place (lessons.md, status changes of 2026-10-14). Section 5 step 2 now leaves LSN-015 (until its CI run), F-11 and LSN-023. F-11 stays partly: a claim that 8eaf4646 resolved it was checked and rejected, since that change reads open sessions on other remote branches and cloud sessions reach the remote only on merge. F-04 is not changed here; its 2026-10-12 note rests on REC-AUDIT-004 F-013, whose fix the inventory verified (files_at_commit_from_prg with its test), so the next review of this ledger can move it to resolved for rows from that point on.
