---
id: REV-SDD-035
title: Revision v0.35 - change manifest (the text lows of the lows triage of 2026-12-17 and the text parts of Stephen's S1 answers, DEC-540)
date: 2026-12-22
status: candidate 2 with its package e91aa2201, which replaces 1ffd3e8e1 as the subject; not reviewed. Section 2 gives the exact old and new text of each change; section 3 lists the files. Nothing changes until Stephen's Gate 1 verdict on the package commit (C-13).
derives_from: DEC-541 (Stephen's answers of 2026-12-22 to the two questions of candidate 1); DEC-540 (Stephen's answers of 2026-12-17 to the S1 questions, Q1, Q2, Q7 and Q10); the R1 batch of sdd/plan/ops/lows-triage-2026-12-17.md (batch 7 and the section "S1 answers (DEC-540)"); spec v0.43, plan v0.48, tasks v0.48 (governing by DEC-538); ADR-009; ADR-014; REV-SDD-034
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/revision-v035-2026-12-17
---

# Revision v0.35 - the text lows of the lows triage and the text parts of the S1 answers

This branch is made from 072d9fa11 (analyst/s1-decisions-2026-12-17, which holds DEC-540 and is not merged yet). Its rows are provisional until the merge slot (DEC-178). Line numbers of the approved texts are at 072d9fa11. Each quoted old text occurs once in its file there, at the point where its change applies.

## 0. Id, versions and what governs until Gate 1

The id is REV-SDD-035 and the version is v0.35. This revision states four answers of Stephen (DEC-540 Q1, Q2, Q7 and Q10), his answers to the two questions of candidate 1 (DEC-541) and the text lows of the lows triage of 2026-12-17. It adds no baseline decision, no task and no code rule beyond those answers. It does not change the constitution or the architecture. It changes ADR-009 and ADR-014. The texts it would make are spec v0.44, plan v0.49 and tasks v0.49.

Until Stephen approves the package of this revision at Gate 1, nothing changes. Scope of the Gate 1: SDD-PLAN-02 (T-PLAN02-08), SDD-PORT-01 (T-PORT01-03), SDD-DIST-01, SDD-KEYS-01, SDD-MOD-01, SDD-SEC-01 (T-SEC01-03) and SDD-UX-01 (REQ-J01-06), for their text only. The code of Q1 is the D1 migration of the lows triage, which waits for this Gate 1.

## 1. The items

| Item | Open item | Texts | Source | Proposed |
|---|---|---|---|---|
| P1. The helper's path | pr375-review-lows (L4, its last part) | ADR-009 point 2; T-SEC01-03, T-DIST01-05 files | PR #375 review 6479313151 L4 | name `app/installer/pg-connect.mjs`, which `app/scripts/pg-connect.mjs` re-exports |
| P2. Citations of baseline v0.3 | rv12-01 | spec section 15 and section 18 citations, one Decided paragraph; ADR-009 derives_from; tasks section 1 | RV12-01 of Demo's review 5619485257 | each draft section number becomes the section and heading of the accepted baseline v0.3 |
| P3. The server's own failure report after a pause | keys01-delivery-lows (EV1-10) | spec REQ-AI-13, AC-57 | EV1-10 of the KEYS-01 delivery review | state what the code does: checked against the conditions first, refused with the reason when they no longer hold |
| P4. The one reader of the switch history | mod01-audit-monthly (L-1) | plan section 22 clause 2; ADR-014 point 2; T-MOD01-02 | audit L-1 of e7f79ab5f | `module_status` is the one reader; `module_state` returns its state |
| Q1. The settle step of a journal break | pr348-review-lows L-1, pr351-review-lows L-2 (text part) | plan detection row; T-PLAN02-08 | DEC-540 Q1 | a new anchor entry tied to an incident record |
| Q2. S's provenance statement | pr363-review-lows #4 | spec REQ-EXP-04; T-PORT01-03 | DEC-540 Q2 | S's operator-confirmed origin counts as trusted provenance and is kept as S's claim |
| Q7. The installer and the mail values | day01-review-lows L-4 | spec REQ-DIST-05 item 2 | DEC-540 Q7 | read from the file or the environment, verified by `notices verify` |
| Q10. No release version in the database | installer-release-version | ADR-009 point 2 preflight bullet; plan DIST-05 row | DEC-540 Q10 | the preflight compares the migration list; no release version is recorded |
| L3. Paused and blocked work in the work queue | pr566-review-lows L3 | spec REQ-J01-06 | review issuecomment-7025261388 L3; DEC-541 Q1 | the project approver's *your turn* items, not items for information |
| V. Versions | - | spec, plan, tasks headers; ADR-009 and ADR-014 status | the package form of v0.34 | spec v0.44, plan v0.49, tasks v0.49 |

Stephen answered the two questions of candidate 1 (DEC-541, section 5). pr566-review-lows L3 is item L3. Two R1 parts need no text change (section 6): sm-batch-a-review-lows H1 and v07-review-lows.

## 2. The change

### P1. The helper's path (pr375-review-lows L4)

The problem. ADR-009 point 2 says the installer reuses `app/scripts/pg-connect.mjs`. Since installer-runtime-deps the helper lives in `app/installer/pg-connect.mjs`, so that a release's installer carries it, and `app/scripts/pg-connect.mjs` only re-exports it. T-SEC01-03 and T-DIST01-05 name the old path in their files.

Proposed text.
- ADR-009:23. Old: "because it reuses the app's connection helper and checks (`app/scripts/pg-connect.mjs`, `readonly-checks.mjs`):" New: "because it reuses the app's connection helper and checks (`app/installer/pg-connect.mjs`, which the release's installer carries and `app/scripts/pg-connect.mjs` re-exports for the app's tests and scripts, and `app/scripts/readonly-checks.mjs`; revision v0.35):" Source: pr375-review-lows L4 (PRG-1335, review 6479313151); app/installer/pg-connect.mjs:1-5 and app/scripts/pg-connect.mjs:1-3 at 072d9fa11.
- tasks.md:254. Old: "Files: app/scripts/pg-connect.mjs, app/tests/db.ts," New: "Files: app/scripts/pg-connect.mjs (since moved to app/installer/pg-connect.mjs, which it re-exports; tasks v0.49), app/tests/db.ts," Source: pr375-review-lows L4; T-SEC01-03 row.
- tasks.md:308. Old: "app/scripts/{readonly-checks,pg-connect}.mjs," New: "app/scripts/readonly-checks.mjs, app/installer/pg-connect.mjs (tasks v0.49)," Source: pr375-review-lows L4; T-DIST01-05 row.

### P2. Citations of baseline v0.3 (rv12-01)

The problem. Citations of the form "baseline v0.3 §N" use the section numbers of the delta draft `docs/product/baseline-v0.3-draft.md` (§3 to §15). The accepted subject `docs/product/baseline-v0.3.md` holds those sections under §6 "Self-hosted distribution of SDD 1.0", §9 "Distribution criteria", §10 (U-07 to U-19) and §11 "Distribution risks". The stable identifiers (D-027 to D-035, AC-DIST-01 to 09, U-07 to U-19) were never wrong.

The mapping, draft to accepted: §3 to §6 "Who runs what"; §4 to §6 "The release package"; §5 to §6 "Install and configuration"; §6 to §6 "Upgrade and migrations"; §7 to §6 "First organization owner without SQL"; §8 to §6 "Licence, support and versioning"; §9 to §6 "Data ownership, isolation and AI"; §10 to §6 "Security baseline carried over"; §12 to §9 "Distribution criteria"; §13 to §6 "Out of 1.0 (non-goals)"; §15 to §6 "Adoption sequence after acceptance". Each heading is quoted without its D number.

Proposed text.
- spec.md:449. Old: "are kept (baseline v0.3 §12); the text below" New: "are kept (baseline v0.3 §9 "Distribution criteria"; revision v0.35); the text below" Source: rv12-01 (PRG-1285; RV12-01 of Demo's review 5619485257); headings of docs/product/baseline-v0.3.md (accepted) and baseline-v0.3-draft.md.
- spec.md:463. Old: "acceptance criteria of this specification (baseline v0.3 §12)." New: "acceptance criteria of this specification (baseline v0.3 §9 "Distribution criteria")." Source: rv12-01 (PRG-1285; RV12-01 of Demo's review 5619485257); headings of docs/product/baseline-v0.3.md (accepted) and baseline-v0.3-draft.md.
- spec.md:629. Old: "baseline v0.3 §4, §8, §15 step 4)" New: "baseline v0.3 §6 "The release package", "Licence, support and versioning" and "Adoption sequence after acceptance" step 4)" Source: rv12-01 (PRG-1285; RV12-01 of Demo's review 5619485257); headings of docs/product/baseline-v0.3.md (accepted) and baseline-v0.3-draft.md.
- spec.md:702. Old: "(baseline v0.3 §3 "Does not change")" New: "(baseline v0.3 §6 "Who runs what", "Does not change")" Source: rv12-01 (PRG-1285; RV12-01 of Demo's review 5619485257); headings of docs/product/baseline-v0.3.md (accepted) and baseline-v0.3-draft.md.
- spec.md:714. Old: "baseline v0.3 §4; DEC-225, DEC-242]" New: "baseline v0.3 §6 "The release package"; DEC-225, DEC-242]" Source: rv12-01 (PRG-1285; RV12-01 of Demo's review 5619485257); headings of docs/product/baseline-v0.3.md (accepted) and baseline-v0.3-draft.md.
- spec.md:721. Old: "[D-029, D-034; baseline v0.3 §5]" New: "[D-029, D-034; baseline v0.3 §6 "Install and configuration"]" Source: rv12-01 (PRG-1285; RV12-01 of Demo's review 5619485257); headings of docs/product/baseline-v0.3.md (accepted) and baseline-v0.3-draft.md.
- spec.md:728. Old: "U-14 A; baseline v0.3 §6]" New: "U-14 A; baseline v0.3 §6 "Upgrade and migrations"]" Source: rv12-01 (PRG-1285; RV12-01 of Demo's review 5619485257); headings of docs/product/baseline-v0.3.md (accepted) and baseline-v0.3-draft.md.
- spec.md:729. Old: "[D-031, U-09 A; baseline v0.3 §7]" New: "[D-031, U-09 A; baseline v0.3 §6 "First organization owner without SQL"]" Source: rv12-01 (PRG-1285; RV12-01 of Demo's review 5619485257); headings of docs/product/baseline-v0.3.md (accepted) and baseline-v0.3-draft.md.
- spec.md:732. Old: "U-16 B; baseline v0.3 §9]" New: "U-16 B; baseline v0.3 §6 "Data ownership, isolation and AI"]" Source: rv12-01 (PRG-1285; RV12-01 of Demo's review 5619485257); headings of docs/product/baseline-v0.3.md (accepted) and baseline-v0.3-draft.md.
- spec.md:733. Old: "[D-034; baseline v0.3 §10]" New: "[D-034; baseline v0.3 §6 "Security baseline carried over"]" Source: rv12-01 (PRG-1285; RV12-01 of Demo's review 5619485257); headings of docs/product/baseline-v0.3.md (accepted) and baseline-v0.3-draft.md.
- spec.md:735. Old: "[D-035; baseline v0.3 §6]" New: "[D-035; baseline v0.3 §6 "Upgrade and migrations"]" Source: rv12-01 (PRG-1285; RV12-01 of Demo's review 5619485257); headings of docs/product/baseline-v0.3.md (accepted) and baseline-v0.3-draft.md.
- spec.md:736. Old: "[baseline v0.3 §13; baseline v0.5" New: "[baseline v0.3 §6 "Out of 1.0 (non-goals)"; baseline v0.5" Source: rv12-01 (PRG-1285; RV12-01 of Demo's review 5619485257); headings of docs/product/baseline-v0.3.md (accepted) and baseline-v0.3-draft.md.
- ADR-009:5. Old: "baseline v0.3 D-027 to D-035, §3 to §10, §12 AC-DIST-01 to 09, U-07 to U-19" New: "baseline v0.3 D-027 to D-035, §6 "Self-hosted distribution of SDD 1.0", §9 "Distribution criteria" AC-DIST-01 to 09, §10 U-07 to U-19" Source: rv12-01 (PRG-1285; RV12-01 of Demo's review 5619485257); headings of docs/product/baseline-v0.3.md (accepted) and baseline-v0.3-draft.md.
- tasks.md:37. Old: "baseline v0.3 §12, §15 step 3;" New: "baseline v0.3 §9 "Distribution criteria", §6 "Adoption sequence after acceptance" step 3;" Source: rv12-01 (PRG-1285; RV12-01 of Demo's review 5619485257); headings of docs/product/baseline-v0.3.md (accepted) and baseline-v0.3-draft.md.

### P3. The server's own failure report after a pause (keys01-delivery-lows EV1-10)

The problem. REQ-AI-13 says a failure report for a request that no longer meets the conditions "is still accepted and ends it failed", and AC-57 says only "accepted". For a request the server sent on the organization's key, `cloud_fail` checks the conditions first (REQ-KEY-06, review M1 of migration 0119): a failure that arrives after a pause ends the request refused with the reason, not failed. The text does not say which applies to the server's own report.

Decision (text follows the code; no behavior change). The workstation's failure report ends the request failed, as now; the server's own failure report ends it refused with the same reason when the request no longer meets the conditions, else failed.

Proposed text.
- spec.md:271. Old: "The workstation's failure report for such a request is still accepted and ends it failed." New: "The workstation's failure report for such a request is still accepted and ends it failed. (SPEC v0.44, revision v0.35) The server's own failure report for a request that it sent on the organization's key is checked against the conditions first: when the request no longer meets them, it ends refused with the same reason; otherwise it ends failed." Source: keys01-delivery-lows EV1-10 (sdd/records/evidence/keys/gate2-review-delivery-1-2026-11-29.md:406-409); cloud_fail in app/supabase/schema.snapshot.sql (cloud_job_refusal before the failure is marked).
- spec.md:420. Old: "while a failure report for it is accepted;" New: "while a workstation's failure report for it is accepted (SPEC v0.44: the server's own failure report for a request it sent on the organization's key ends it refused with the same reason when the request no longer meets the conditions);" Source: keys01-delivery-lows EV1-10 (sdd/records/evidence/keys/gate2-review-delivery-1-2026-11-29.md:406-409); cloud_fail in app/supabase/schema.snapshot.sql (cloud_job_refusal before the failure is marked).

### P4. The one reader of the switch history (mod01-audit-monthly L-1)

The problem. Plan section 22 clause 2, ADR-014 point 2 and T-MOD01-02 name `module_state` as the only reader of `module_switches`. In the code (migration 0143), `module_status` reads `module_switches` and holds the defaults, and `module_state` is `select state from module_status(p_module)`. Some callers call `module_status` directly (src/ops/moduleStatus.ts, src/domain/notices.ts). The substance holds: one function reads the history and none computes the default itself.

Proposed text.
- plan.md:615. Old: "2. One derived function: `module_state(p_module)` is the only reader of `module_switches`; the guard, the page loader, the job routes, help, the trigger and the Modules tab call it, and none computes the default itself." New: "2. One derived function: `module_status(p_module)` is the only reader of `module_switches` and holds the defaults; `module_state(p_module)` returns its state (revision v0.35); the guard, the page loader, the job routes, help, the trigger and the Modules tab call one of the two, and none computes the default itself." Source: mod01-audit-monthly L-1 (sdd/records/evidence/mod/mod01-audit-2026-12-03/audit-e7f79ab5f.md:21); module_status and module_state in app/supabase/schema.snapshot.sql.
- ADR-014:19. Old: "`module_state(p_module) returns text` reads the newest row or the default; it is the one function every layer calls (DEC-248 clause 2)." New: "`module_status(p_module)` reads the newest row or the default and is the one reader of `module_switches`; `module_state(p_module) returns text` returns its state; every layer calls one of the two (DEC-248 clause 2; revision v0.35)." Source: mod01-audit-monthly L-1 (sdd/records/evidence/mod/mod01-audit-2026-12-03/audit-e7f79ab5f.md:21); module_status and module_state in app/supabase/schema.snapshot.sql.
- tasks.md:477. Old: "adds `module_switches` (append-only, immutable), `module_state` and `set_module_state`" New: "adds `module_switches` (append-only, immutable), `module_status` (its one reader; tasks v0.49), `module_state` and `set_module_state`" Source: mod01-audit-monthly L-1 (sdd/records/evidence/mod/mod01-audit-2026-12-03/audit-e7f79ab5f.md:21); module_status and module_state in app/supabase/schema.snapshot.sql.

### Q1. The settle step of a journal break (DEC-540 Q1)

The problem. The nightly check of the decision journal never appends after a break, and `journal` is immutable. So after one break, every later decision stays unjournaled and the alert is raised every night for all time. A legitimate restore from a logical export rolls the journal back while the Blob heads stay ahead, which makes a break too (pr351 L-2). The approved texts name the nightly hash check (plan detection row, T-PLAN02-08, architecture line 26) and the runbook says the incident record settles a break, but no approved text names how.

Decision (DEC-540 Q1, "a new anchor tied to an incident record"). A break is settled by a new anchor: one journal entry that names the incident record and the entry from which the chain starts again. The nightly check verifies from the newest anchor, lists every anchor, raises no alert for a settled break and journals the decisions recorded since. The code is one migration (batch D1 of the lows triage), which Stephen pushes.

Proposed text.
- plan.md:99. Old: "incident records entered afterwards with true origin | Named (DEC-018) |" New: "incident records entered afterwards with true origin; (revision v0.35, DEC-540 Q1) a break of the decision journal's chain is settled by a new anchor: one journal entry, written only by one function granted to service_role that an operator runs under the runbook, names the incident record and the entry from which the chain starts again; the nightly check verifies the chain from the newest anchor, lists every anchor, raises no alert for a break that an anchor settles, and journals the decisions recorded since; a legitimate restore from a logical export (runbook section 3) is settled the same way | Named (DEC-018) |" Source: DEC-540 Q1; pr348-review-lows L-1 (PRG-1254; review of PR #348 L-1), pr351-review-lows L-2 (PRG-1257); no approved text names a settle step (plan detection row, T-PLAN02-08, architecture line 26).
- tasks.md:110. Old: "nightly journal hash check — operators named (**DEC-018**: Stephen primary, Demo backup, Saigon business hours) | T-PLAN02-04 | Alert test; DEC entry naming operators |" New: "nightly journal hash check — operators named (**DEC-018**: Stephen primary, Demo backup, Saigon business hours); (tasks v0.49, revision v0.35) the settle step of a break: a new anchor tied to an incident record, in one migration (plan detection row) | T-PLAN02-04 | Alert test; DEC entry naming operators; a fixture break settled by an anchor: the alert stops, the anchor is listed, and the decisions since are journaled |" Source: DEC-540 Q1; pr348-review-lows L-1 (PRG-1254; review of PR #348 L-1), pr351-review-lows L-2 (PRG-1257); no approved text names a settle step (plan detection row, T-PLAN02-08, architecture line 26).

### Q2. S's provenance statement (DEC-540 Q2)

The problem. REQ-EXP-04 asks for "trusted provenance", and T-PORT01-03 says the path "verifies origin". The import (migration 0093) also accepts provenance `operator-confirmed`, which is S's free-text statement that nothing verifies. With claims-only storage it grants nothing.

Decision (DEC-540 Q2, "accept, state it"). S's operator-confirmed origin counts as trusted provenance; it is kept as S's claim and is not verified.

Proposed text.
- spec.md:240. Old: "imported assertions remain claims and never grant permissions. [§6, AC-23]" New: "imported assertions remain claims and never grant permissions. (SPEC v0.44, revision v0.35, DEC-540) Provenance is trusted when the archive is one this installation recorded, or when S states its origin (operator-confirmed); S's statement is kept as S's claim with the import, is not verified, and like every imported assertion grants nothing. [§6, AC-23]" Source: DEC-540 Q2; pr363-review-lows #4 (PRG-1300; review of PR #363 low 4; migration 0093 lines 190-194).
- tasks.md:171. Old: "Trusted recovery import path that verifies origin, identity mapping," New: "Trusted recovery import path that verifies origin (an archive this installation recorded, or S's stated origin kept as S's claim; tasks v0.49), identity mapping," Source: DEC-540 Q2; pr363-review-lows #4 (PRG-1300; review of PR #363 low 4; migration 0093 lines 190-194).

### Q7. The installer and the mail values (DEC-540 Q7)

The problem. REQ-DIST-05 item 2 says the mail values "are asked for and verified like the others". The installer asks in a terminal only for a missing required value (`terminalAsk` in app/installer/cli.mjs); the five `NOTICE_` values are optional, so it reads them from the configuration file or the environment, and the separate command `notices verify --to` sends the test message (ADR-012 point 5). The implementer recorded this as a deviation (PRG-2381).

Decision (DEC-540 Q7, "keep the separate command"). The spec sentence follows ADR-012 and the code.

Proposed text.
- spec.md:717. Old: "are asked for and verified like the others, with no CyberSkill default and no default sender, and notices stay off until the installer has verified them with one test message (REQ-DAY-06; added by SPEC v0.15; D-029 clause)." New: "are read from the configuration file or the environment, never asked for in a terminal since they are optional, and verified, with no CyberSkill default and no default sender; notices stay off until the installer's separate command `notices verify` has verified them with one test message (REQ-DAY-06; added by SPEC v0.15; D-029 clause; restated by SPEC v0.44, revision v0.35, DEC-540)." Source: DEC-540 Q7; day01-review-lows L-4 (PRG-2393; deviation of PRG-2381); ADR-012 point 5; app/installer/cli.mjs terminalAsk and config.mjs NOTICE_ fields (optional, not asked).

### Q10. No release version in the database (DEC-540 Q10)

The problem. ADR-009 point 2 says the preflight compares the release's version with "the version recorded in the target database", and plan row DIST-05 names "the database's recorded version". The installation records no release version: the preflight compares the database's applied migrations with the release's list, and diagnostics say "not recorded by the installation" (app/installer/diagnostics.mjs:117). A database newer than the release holds a migration the release does not list, so the migration check refuses it.

Decision (DEC-540 Q10, "fix the ADR text"). The text follows the code. AC-DIST-05 is the baseline's own text ("a release older than the database") and does not change.

Proposed text.
- ADR-009:24. Old: "the release's version against the version recorded in the target database, read only after the other checks pass (a database newer than the release, or holding migrations not a prefix of the release's list, is refused before anything is written)." New: "the target database's applied migrations against the release's migration list, read only after the other checks pass (a database newer than the release, which holds a migration the release does not list, or holding migrations not a prefix of the release's list, is refused before anything is written); the installation records no release version of its own, so diagnostics name the release and the schema version (revision v0.35, DEC-540)." Source: DEC-540 Q10; installer-release-version (PRG-1316); app/installer/diagnostics.mjs:117 (installed_release: not recorded).
- plan.md:297. Old: "and a release older than the database's recorded version are each refused;" New: "and a release older than the database (the database holds a migration that the release does not list; revision v0.35) are each refused;" Source: DEC-540 Q10; installer-release-version (PRG-1316); app/installer/diagnostics.mjs:117 (installed_release: not recorded).

### L3. The paused and blocked items of the work queue (pr566-review-lows L3, DEC-541)

The problem. REQ-J01-06 puts paused and blocked work under *for your information* (spec.md:114), and the work queue follows it (app/src/ui/steps.ts:132-133). But the work queue gives these two items only to the project approver, who must act on them: a paused package waits on the project approver to resume its external work (STAGES.paused, steps.ts:55), and a revision whose unresolved blocking findings stop its Gate 1 decision waits on the raisers or the approver to resolve each (the `blocked` item of the work queue's view, migration 0159). So the approver's own next step shows outside *your turn*, and the count of waiting items (REQ-DAY-04) leaves it out.

Decision (DEC-541 Q1, "Den luot ban", the recommended option). The two items are *your turn* items of the project approver. Nobody else gets a new item. Other approved texts do not state the list: AC-66 names no group for these kinds, and plan row 83, T-UX01-04 and ADR-012 name the groups without their members, so only REQ-J01-06 changes.

Proposed text.
- spec.md:114. Old: "*your turn* (an act that waits on this person: a decision, a review, an assessment, a proof, an answer, a conflict to reconcile, an admission), *in progress* (work any current member of the project may take up next) and *for your information* (what others recorded on this person's work, and paused or blocked work)." New: "*your turn* (an act that waits on this person: a decision, a review, an assessment, a proof, an answer, a conflict to reconcile, an admission; and, for the project approver (revision v0.35, DEC-541), a package whose external work is paused, to resume, and a revision whose unresolved blocking findings stop its Gate 1 decision, to resolve with their raisers), *in progress* (work any current member of the project may take up next) and *for your information* (what others recorded on this person's work)." Source: DEC-541 Q1; pr566-review-lows L3 (review issuecomment-7025261388 L3).
- spec.md:114. Old: "[DEC-281; REQ-J01-04, REQ-J01-05; added by SPEC v0.12; AC-66, AC-98]" New: "[DEC-281; DEC-541; REQ-J01-04, REQ-J01-05; added by SPEC v0.12; AC-66, AC-98]" Source: DEC-541 Q1.

The screen change: the kinds `paused` and `blocked` of QUEUE_KINDS (app/src/ui/steps.ts:132-133) move to the group *your turn*, with their tests (section 3, Code).

### V. Versions and headers

Proposed text.
- spec.md:4. Old: "version: 0.43" New: "version: 0.44" Source: the package form of revision v0.34.
- plan.md:4. Old: "version: 0.48" New: "version: 0.49" Source: the package form of revision v0.34.
- plan.md:6. Old: "derives_from: SPEC-SDD-001 v0.43 (revision v0.34, DEC-537);" New: "derives_from: SPEC-SDD-001 v0.44 (revision v0.35, DEC-540 and DEC-541);" Source: the package form of revision v0.34.
- tasks.md:4. Old: "version: 0.48" New: "version: 0.49" Source: the package form of revision v0.34.
- tasks.md:6. Old: "derives_from: SPEC-SDD-001 v0.43; PLAN-SDD-001 v0.48 (revision v0.34, DEC-537);" New: "derives_from: SPEC-SDD-001 v0.44; PLAN-SDD-001 v0.49 (revision v0.35, DEC-540 and DEC-541);" Source: the package form of revision v0.34.
- ADR-009:4. Old: "revision v0.28.1, DEC-477, changes the catalog path)" New: "revision v0.28.1, DEC-477, changes the catalog path; revision v0.35, DEC-540, restates the derives_from citations, point 2 and its preflight bullet)" Source: the status form of ADR-014 and ADR-019.
- ADR-014:4. Old: "points 1 and 4 qualified by revision v0.30)" New: "points 1 and 4 qualified by revision v0.30; point 2 restated by revision v0.35)" Source: the status form of ADR-014.

## 3. Changes to the approved subject (applied in the package commit; they govern after its Gate 1 verdict)

| File | Change | Items |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.44. REQ-J01-06, REQ-EXP-04, REQ-AI-13, AC-57, REQ-DIST-05 item 2 and the citations of section 2. One "Decided for SPEC v0.44" paragraph after the paragraph that starts "Decided for SPEC v0.43", and one trace row after the row "\| DEC-537 and revision v0.34 G2 and G3 (SPEC v0.43) \|" | L3, P2, P3, Q2, Q7 |
| `sdd/plan/plan.md` | version 0.49; derives_from "SPEC-SDD-001 v0.44 (revision v0.35, DEC-540 and DEC-541)" in place of "SPEC-SDD-001 v0.43 (revision v0.34, DEC-537)". The detection row, row DIST-05, section 22 clause 2 | P4, Q1, Q10 |
| `sdd/tasks/tasks.md` | version 0.49; derives_from "SPEC-SDD-001 v0.44; PLAN-SDD-001 v0.49 (revision v0.35, DEC-540 and DEC-541)" in place of "SPEC-SDD-001 v0.43; PLAN-SDD-001 v0.48 (revision v0.34, DEC-537)". Section 1 citation and the package row of v0.35 after the package row of v0.34; T-PLAN02-08, T-PORT01-03, T-SEC01-03, T-DIST01-05, T-MOD01-02 | P1, P2, P4, Q1, Q2 |
| `sdd/plan/adr/ADR-009-self-hosted-distribution.md` | status and derives_from; point 2 and its preflight bullet | P1, P2, Q10 |
| `sdd/plan/adr/ADR-014-module-declaration-and-switch.md` | status; point 2 | P4 |

The proposed paragraph for spec "Decided for SPEC v0.44": "Decided for SPEC v0.44 (revision v0.35, manifest sdd/plan/ops/revision-v0.35.md; DEC-540, Stephen's answers of 2026-12-17 to the S1 questions of the lows triage, as the coordinator reported them; DEC-541, his answers of 2026-12-22 to the two questions of this revision; and the text lows of that triage; no baseline delta): an operator-confirmed origin of a recovery archive is the statement of S, kept as S's claim (REQ-EXP-04); the server's own failure report for a request it sent on the organization's key ends it refused with the same reason when the request no longer meets the conditions (REQ-AI-13, AC-57); the installer reads the mail values from the configuration file or the environment and verifies them with its separate command (REQ-DIST-05); a package whose external work is paused and a revision whose unresolved blocking findings stop its Gate 1 decision are *your turn* items of the project approver (REQ-J01-06); the citations of baseline v0.3 name the sections of the accepted baseline v0.3 (RV12-01)."

The proposed trace row: "| DEC-540, DEC-541 and revision v0.35 (SPEC v0.44) | REQ-J01-06; REQ-EXP-04; REQ-AI-13; REQ-DIST-05; AC-57 |".

The proposed package row of tasks section 1: "| v0.35 package: the text lows of the lows triage of 2026-12-17 and the text parts of Stephen's S1 answers (DEC-540) and of his answers to its two questions (DEC-541): the settle step of a journal break (T-PLAN02-08), S's provenance statement (T-PORT01-03), the helper's path (T-SEC01-03, T-DIST01-05) and the one reader of the module switch (T-MOD01-02); the paused and blocked items of the work queue are the project approver's *your turn* items (REQ-J01-06; the screen in batch N2 of the lows triage); no new task | manifest sdd/plan/ops/revision-v0.35.md | tasks v0.49 section 1 and the rows named |".

Code: none for P1 to P4, Q2, Q7 and Q10; the texts follow the code. L3: the kinds `paused` and `blocked` of QUEUE_KINDS (app/src/ui/steps.ts:132-133) move to the group *your turn*, with the tests of the groups and of the count of REQ-DAY-04, in batch N2 of the lows triage (ordinary); that part merges only after this Gate 1 (C-10). If N2 is ready before this Gate 1, N2 leaves the part out, and it goes in the next code pull request after this Gate 1. Q1: one migration and its test in batch D1 of the lows triage (dangerous; Stephen approves its head and pushes the migration), with runbook section 3 in batch N1. That code merges only after this Gate 1 (C-10).

## 4. Readings

None. No change adds a write, a permission or a record kind beyond the Q1 anchor, which DEC-540 Q1 decided. L3 changes the group of two items, not who receives them.

## 5. Questions for Stephen (answered)

Stephen answered the two questions of candidate 1 by AskUserQuestion in the coordinator session, on 2026-12-22 at about 23:58 +07, as the coordinator reports it (DEC-541). He chose the recommended option on each.

- pr566-review-lows L3 (header "Viec tam dung"). Answer: "Den luot ban (Recommended)": a paused package or a blocked item shows under *your turn* for the person who must act. In this package as item L3; the screen change goes to batch N2 (section 3, Code).
- sm-batch-a-review-lows H1 (header "Gioi han thu"). Answer: "Giu han 10 phut (Recommended)": no attempt limit; the job's expiry, at most 10 minutes, stays the bound. The question said, as a harm, that a broken job can run again about 10 times and can cost AI calls. No text change (section 6).

## 6. What text cannot settle, and the analyst's choices

- Baseline deltas: none.
- sm-batch-a-review-lows H1 (review of PR #501): no text change. The approved text is not silent on the bound: REQ-AI-09 (B) requires bounded jobs, timeouts and expiry; the request lifecycle of REQ-AI-02 and REQ-AI-13 ends a request expired (spec.md:756); ADR-003 makes job expiry a deciding test. The 10-minute value is a build value, as the lease is, and DEC-541 keeps it with no attempt limit. The analyst closes H1 with this answer as the reason at the Gate 1 of this revision.
- v07-review-lows (round 8 LA of baseline v0.7): the order of one list in the revision note of the accepted baseline (docs/product/baseline-v0.11.md line 50). The baseline is not part of this package, the order changes no meaning, and an accepted baseline changes only by a baseline revision. The analyst closes the item with this reason at the Gate 1 of this revision.
- P1: the files of the done tasks T-SEC01-03 and T-DIST01-05 keep the old path with a note, since the path still exists and re-exports the helper.
- P2: each draft number maps by its heading; the citation in the paragraph "Still open for SPEC v0.8" (spec.md:629) changes too, since it is a citation, not a decision.
- Q1: the anchor is a journal entry written by one function granted to service_role, run by an operator under the runbook; the check lists every anchor, so a settled break stays visible. The exact columns are the D1 build's.
- Q2: only `operator-confirmed` is S's statement; `recorded-export` stays verified against this installation's export record.

## 7. Items reviewed and not included

- pr348-review-lows L-1 and pr351-review-lows L-2, the code part: batch D1.
- The S1 parts that need no text: Q3, Q4 (batches D1 and N1), Q5, Q6, Q9, Q11 (closed by DEC-540), Q8 (batch N2), and the acts Q12 to Q18.
- AC-DIST-05: the baseline's own text, unchanged.

## 8. Path to governing and the build work (ordered, no dates; DEC-359)

1. Independent text review rounds of this manifest and the package commit until none is open at any severity (DEC-408).
2. The Gate 1 question names the package commit and the scope of section 0, in one-person mode with the overrides of DEC-283. Stephen's verdict row closes rev035-gate1, rv12-01 and v07-review-lows, sm-batch-a-review-lows H1 with the reason of section 6, and the text parts of pr566-review-lows L3, pr375-review-lows, keys01-delivery-lows, mod01-audit-monthly, pr363-review-lows #4, day01-review-lows L-4 and installer-release-version.
3. Build: the Q1 migration in batch D1 and the L3 screen change in batch N2, after this Gate 1.

## 9. Review history

Candidate 1. Self-review by the analyst: each old text occurs once in its file at 072d9fa11, at the point where its change applies (checked by script); the code citations read at 072d9fa11. No independent round has run yet.

Candidate 2 (after DEC-541). Section 5 holds Stephen's two answers; item L3 is added to sections 1, 2 and 3; the versions of section 2 V, the Decided paragraph, the trace row and the package row name DEC-541; section 6 closes sm-batch-a-review-lows H1. Self-review by the analyst: the old texts of L3 occur once in spec.md at 072d9fa11 and at 1ffd3e8e1, and the other old texts are unchanged from candidate 1; the code citations read at 072d9fa11. No independent round has run yet.

Package candidate: candidate 1 (3729912d5) was applied in 1ffd3e8e1587877c57e4f070558fbf37ec891bff, which stays in the history. The changes of candidate 2 (0e0e6c917) to sections 2 and 3 are applied on top of it in e91aa22011e1f8099f5313c10833f60780ba3822, which replaces 1ffd3e8e1 as the subject of the Gate 1 question (spec v0.44, plan v0.49, tasks v0.49, ADR-009, ADR-014), byte for byte, with no mechanical correction to the words: the L3 changes of REQ-J01-06, the derives_from lines of plan and tasks, the Decided paragraph for SPEC v0.44, the trace row and the package row. Each old text is unique in its file at the point where its change applies. The files at the package commit: sdd/specs/sdd-first-gui/spec.md sha256 c374ab27ce12206369872a194e3f79c3620da4a26ffc37c7e303f6ae36cd045f, sdd/plan/plan.md sha256 115c682cb2475817b166b1979a7240cf3d62db3b8b0ca6cc33fbc33224871920, sdd/tasks/tasks.md sha256 670c9a1ddd31d4484444c23ac6bc8e68f31ca0db14d7bd9f1c647febbff27a71, sdd/plan/adr/ADR-009-self-hosted-distribution.md sha256 5e9bb7b2710df4854072269b663c6e6e0268a096de54d17f4f0ee726f2ac2a15, sdd/plan/adr/ADR-014-module-declaration-and-switch.md sha256 ff68dc987c9972e4a1d9fcf7bb69638ea31bb5ffb46457b6fd860480119242f7 (ADR-009 and ADR-014 are unchanged from 1ffd3e8e1). Until a Gate 1 verdict names e91aa2201, status.py fails on the approved content edited since the last Gate 1 (C-13), as each package candidate does. No independent review of the manifest or the package has run yet.
