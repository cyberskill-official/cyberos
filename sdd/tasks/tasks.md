---
id: TASKS-SDD-001
title: SDD first usable GUI — bounded tasks
version: 0.9
approval: derived, never written here — the Gate 1 verdict (or adoption entry) in sdd/records/decisions.md says whether this exact revision governs and for which scope; run sdd/tools/status.py. This header is written before hashing and does not change afterwards (C-13; REC-AUDIT-001 F-2)
derives_from: SPEC-SDD-001 v0.6; PLAN-SDD-001 v0.9; BASELINE-SDD-001 v0.2 accepted subject sha256 2618e24b4ab7f2b22520f403989afb3c1e3523442968669826af587f264747ba (DEC-046)
owner: Stephen Cheng
---

# Bounded tasks

## 0. How to read

- Task IDs are `T-<work package>-<nn>`. Work packages keep the accepted baseline's identifiers (§9). Each task names what it delivers, what it depends on, the deciding check or evidence that closes it, and the authority that judges it. Owner: the implementer named in DEC-041 unless a progress row names another.
- **Status values:** `not started` (the default) → `in progress` → `blocked` → `reported complete` (reporter, time) → closed only by the relevant human gate. Reported completion never accepts anything (C-15).
- Inline notes such as **done (DEC-…)** or **drafted in …** record the state when this revision was written. Current status is the progress log, shown per task by `sdd/tools/status.py` (task board); the file is never edited for status (C-13, C-15).
- **Gate 1 package** = one exact revision of `sdd/constitution.md` (adopted version), `sdd/specs/sdd-first-gui/spec.md`, `sdd/plan/plan.md` + ADRs and this file, identified by file hashes at package-ready time. The first Gate 1 governs the packages marked **first wave**; later packages get their own Gate 1 on a later exact revision (D-007, D-008).
- Tasks marked **manual** require Stephen's own action or decision; tasks marked **spend** require prior authorization; tasks marked **ENG** are engineering proposals or evidence, never a human gate.
- **Planned files (from v0.4 on).** Every task added from revision v0.4 on declares `Files:` — the paths it plans to create or change, written in the grammar of the progress log's `files:` field (repository-relative paths, `{a,b}` alternatives, no wildcards). The status tool flags files a task's completion row reports outside its declared set; a file the task must touch beyond them is stated in the completion row's `deviations:`, never added silently. Tasks written before v0.4 keep their text (REC-AUDIT-002 12.11; PLAN-RW-001 C11).
- **Definition of done and change paths (from v0.4 on).** Tasks follow constitution C-40: *reported complete* only when the row binds its files to a commit, names the checks run with the commit tested, and states `deviations:` and `docs:`; *done* only when the evidence reviewer has approved the evidence; a work package is *accepted* only by a Gate 2 verdict. Work on a task that meets a bug, gap or change against approved scope takes the matching C-33 path (bug: a fix with a test proving the criterion; gap: a criterion addendum, tracked as `spec-debt` until stated; change: a full revision) and is never absorbed into the task. Judge **QA** = the evidence reviewer of C-34/C-35 (Demo, DEC-067), who approves the evidence at Verify before the approver (**A**) judges at Gate 2.

## 1. Gate 1 readiness checklist (proposed, adds no gate)

| Check | Source | Evidence |
|---|---|---|
| Constitution version referenced and adopted | C-31, REQ-J03-02 | DEC entry recording adoption |
| Clarification exit: open inputs listed with owners and due points, none silently defaulted | §10, spec §16 | spec §16 current |
| Plan/ADR consistency with the specification | REQ-J03-04 | review notes |
| Tasks bounded with deciding checks and evidence per criterion | REQ-J03-04, AC-29 | this file, verification map |
| Criterion-to-check coverage complete for the wave | AC-29 | coverage table |
| Contribution attribution for the package declared; RV review if the approver contributed | U-06, C-09, C-11 | declarations + review record |
| Custody complete (second copy confirmed) and roster named | §1, §10 | DEC entries |
| Exact package hashes recorded | C-14 | DEC entry for Gate 1 |
| Override list rendered and the integrity-rule exclusion tested (v0.2 package only) | C-32, AC-34, AC-35 | T-GOD-01/02 checks |
| Resume view items and non-member exclusion tested (v0.3 package) | REQ-J01-04, AC-36 | T-GUI01-05 checks |
| v0.4 package: constitution v0.4 adopted; spec debt DEC-062 and DEC-068 stated in the specification (so `spec-debt-DEC-062` and `spec-debt-DEC-068` are resolved before the verdict); AC-37…AC-42 each mapped to a task of §18–§20 with its deciding check and planned files; readiness, review and verdict records carry one sign-off line per role, naming its holder | C-31, C-34, C-40; spec §15; REV-SDD-004 §1, §3; REC-AUDIT-002 F-05, F-07 | DEC entry recording adoption; `resolves:spec-debt-*` rows; §18–§20 of this file; per-role sign-off lines in the readiness, RV4 and Gate 1 entries |

## 2. SDD-BOOT-01 — bootstrap records and custody (before first Gate 1)

| ID | Task | Depends on | Deciding evidence | Judge |
|---|---|---|---|---|
| T-BOOT-01 | Place the second copy of the accepted record and reviews plus `MANIFEST.sha256` in an access-restricted CyberSkill Workspace Drive folder; record location and confirmation (**manual**) — **done (DEC-028)**; optional download-and-hash spot check | DEC-006 | Hash-verified copy; DEC entry | S |
| T-BOOT-02 | Adopt CONST-SDD-001 v0.1 with any amendments (**manual decision**) — **done: adopted as written, DEC-009** | constitution draft | DEC entry; version bump if amended | S |
| T-BOOT-03 | Name pilot roster, first project approver and eligible second reviewer; record custodian delegate if any (**manual decision**) — **done (DEC-010, DEC-013): approver Stephen Cheng; second reviewer Demo (demo@cyberskill.world), confirmed distinct pilot member; custodian Stephen** | — | DEC entry | S |
| T-BOOT-04 | Align `AGENTS.md` and `README.md` with accepted status and the `sdd/` layout, keeping the standing BA rule verbatim | DEC-005 | Commit; drift finding closed | S review |
| T-BOOT-05 | Define the bootstrap gate record format (Gate 1 verdict, RV review, Gate 2 verdict, handover verification) — **drafted in `sdd/records/gate1-package-and-review.md`** | ADR-006 | Format documented in the log header | A |
| T-BOOT-06 | Decide disposition of legacy `main` (keep, archive under a tag, or repoint default branch) — repository hygiene, not blocking (**manual decision**) — **done: DEC-053** (renamed `legacy/v1`; default branch `impl/first-wave`) | — | DEC entry | S |

## 3. SDD-PLAN-01 — architecture completion (first wave, ENG)

| ID | Task | Depends on | Deciding evidence | Judge |
|---|---|---|---|---|
| T-PLAN01-01 | Select and justify web framework, physical schema, migration tooling, API framework and transaction technique implementing ADR-001 — **proposed in `sdd/plan/architecture.md` §1–2 (draft for Gate 1 review)** | ADR-001 | Plan revision; consistency review | A at Gate 1 |
| T-PLAN01-02 | Specify the protected operations API concretely (envelope, endpoints, error taxonomy) from spec §6 — **proposed in `architecture.md` §3** | spec §6 | API contract document; direct-request test plan | A |
| T-PLAN01-03 | Specify attachment limits, upload intent flow, object-access mechanism and per-retrieval access check — **proposed in `architecture.md` §4** | spec §7 | Design note; test plan for removed-member access | A |
| T-PLAN01-04 | Specify the neutral bundle/archive/handoff manifest schema and round-trip rules — **proposed in `architecture.md` §5** | spec §8 | Schema v1 draft; fixture plan | A |
| T-PLAN01-05 | Specify adapter operation interfaces and pinned Spec Kit/OpenSpec versions — **proposed in `architecture.md` §6** (supported ranges still open) | ADR-002 | Compatibility matrix v0; fixture list | A |
| T-PLAN01-06 | Specify the inference job model, connector pairing, lease/expiry and result idempotency — **proposed in `architecture.md` §7** | ADR-003 | Sequence diagrams; failure-mode table | A |
| T-PLAN01-07 | Define the regeneration proof slice, declared inputs, isolation procedure, pre-approved deciding checks and exit conditions — **proposed in `architecture.md` §8** (discovery draft persistence slice) | spec §11, plan §5 | Slice definition inside the Gate 1 package | A (Gate 1) |
| T-PLAN01-08 | Produce the criterion-to-check coverage table for the first wave — **proposed in `architecture.md` §9** | all above | Coverage table; no AC without a check | A |

## 4. SDD-PLAN-02 — operating plan completion

| ID | Task | Depends on | Deciding evidence | Judge |
|---|---|---|---|---|
| T-PLAN02-01 | Resolve P02-1 (late-detected logical corruption interpretation) (**manual decision**) — **done: A, DEC-011** | plan §3.7 | DEC entry | S |
| T-PLAN02-02 | Resolve P02-3 remainder: regions and data-location policy (**manual decision**) — **done: Singapore, DEC-014**; P02-7 new project in the existing Pro organization — **done, DEC-016** (existing project deletion is Stephen's own action, preceded by a final export of anything worth keeping) | — | DEC entry | S |
| T-PLAN02-03 | Authorize spend: Supabase Small compute, PITR 7-day, branching, Vercel Pro + 1 seat, Blob store (**manual, spend**) — **done: DEC-017** | T-PLAN02-01, -02 | DEC entry with amounts and date | S |
| T-PLAN02-04 | Provision environments per plan §3.1 (authorized by DEC-017): after Stephen deletes the old project, create Supabase project "CyberOS" (Singapore, Small, PITR 7-day, Spend Cap on), staging branch policy, Vercel Pro team/projects (confirm whether a team exists), Blob store `sin1`; record configuration snapshot — **in progress: Supabase project created (DEC-022), snapshot in `sdd/plan/ops/environment.md`; compute size to confirm; Vercel Pro team exists and Blob store `cyberos-blob` created (DEC-024); compute Small, automatic RLS, Spend Cap and Vercel alert confirmed (DEC-026); no extra seat for now (DEC-029); Vercel projects come with implementation** | T-PLAN02-03 | Configuration record; no production data | ENG → A |
| T-PLAN02-05 | Build the copy-on-bind mirror job and hourly parity sweeper; verify list/hash parity on synthetic objects | T-PLAN01-03, T-PLAN02-04 | Parity report on test data | A |
| T-PLAN02-06 | Build the **30-minute logical export** (48 half-hourly + 30 daily retained, hashed, manifest-listed) per DEC-027; settle the runner (Vercel cron function within 800 s vs GitHub Actions schedule; **UF**); prove restore from the latest export in a test project | T-PLAN02-04 | Export produced every 30 min; restore proven; timings recorded | A |
| T-PLAN02-07 | Write the recovery runbook (restore in place, restore to new project, Auth/key/JWT/bucket steps, pg_cron/pg_net disablement, undo-rollback, post-incident reconciliation procedure and loss-disclosure template per DEC-011) — **drafted in `sdd/plan/ops/runbook.md`; rehearsal pending** | T-PLAN02-04 | Runbook reviewed by operator and A | A |
| T-PLAN02-08 | Set up detection: health probe, status feeds, error alerts, nightly journal hash check — operators named (**DEC-018**: Stephen primary, Demo backup, Saigon business hours) | T-PLAN02-04 | Alert test; DEC entry naming operators | S names; A verifies |
| T-PLAN02-09 | Execute the timed recovery drill per plan §3.5 in an isolated preview using the export-based restore (DEC-027); record timings and functional checks | T-PLAN02-05…08 | AC-21 evidence: ≤1 h loss, ≤4 h to usable GUI, assessed by the evidence reviewer (C-35); operators execute | QA → A (Gate 2 of SDD-READY-01) |

## 5. SDD-PLAN-03 — evaluation completion

| ID | Task | Depends on | Deciding evidence | Judge |
|---|---|---|---|---|
| T-PLAN03-01 | Workstation inventory received (DEC-030) and candidate set decided — **done: P03-1 = A, DEC-031** (two LM Studio candidates + Ollama `gemma4:e4b` proposed on Stephen's machine). **Manual follow-up: install Ollama and pull `gemma4:e4b` before the evaluation runs** | plan §4 | Inventory; DEC entry | S |
| T-PLAN03-02 | Author synthetic fixtures FX-01…FX-10 and gold keys; second-judge review; hash — **drafted in `sdd/plan/eval/fixtures.md` — FX-04 excerpt complete, FX-08 padding procedure specified, FX-09 not needed (English only); second-judge gold-key review and freeze pending** | plan §4.2 | Fixture set hash | A |
| T-PLAN03-03 | Dry run on two fixtures to calibrate the rubric; propose [TBD-ENG] values | T-PLAN03-02, harness | Dry-run report | ENG |
| T-PLAN03-04 | Set threshold values: quality [TBD-A] by the approver, policy/data/cost [TBD-S] by Stephen; freeze and hash EVAL-CONTRACT v0.n (**manual decisions**) | T-PLAN03-03 | Contract hash; DEC entry | A, S |
| T-PLAN03-05 | Decide minimum assurance tier (P03-3) — **done: T2/T1/T3, DEC-019** — and workstation log/cache retention (P03-4) — **done: ≤ 7 days, cleared at re-attestation, DEC-020** | plan §4.5 | DEC entries | S |
| T-PLAN03-06 | Build the evaluation harness on the neutral request contract through the real connector's job path on the workstation under test (plan §4.1, DEC-089); request capture for AC-05 | T-PLAN01-06 | Harness demo on synthetic data | A |
| T-PLAN03-07 | Collect signed workstation attestations for participating devices — **checklist drafted in `sdd/plan/eval/attestation-T2.md`** | T-PLAN03-05 | Attestation records | A |
| T-PLAN03-08 | Run candidates (randomized), blind scoring, adjudication, negative tests (plan §4.6), data-policy checks | T-PLAN03-04…07 | Per-class report; AC-06/AC-27 evidence | A |
| T-PLAN03-09 | Propose catalog entries (S approves) and select default project profile (A) (**manual**) | T-PLAN03-08 | DEC entries | S, A |

## 6. SDD-GUI-01 — auth, admission, membership, persistent drafts and conflicts (first wave)

| ID | Task | Depends on | Deciding evidence | Judge |
|---|---|---|---|---|
| T-GUI01-01 | Google sign-in through Supabase Auth; admission separate from authentication | T-PLAN02-04 | AC-02 sign-in and denial tests | A |
| T-GUI01-02 | Admission, project creation, approver appointment, membership management with per-action current checks (spec §2 matrix) | T-PLAN01-01, -02 | AC-03 role matrix incl. direct requests | A |
| T-GUI01-03 | Persistent discovery drafts with version/base-version conflict detection preserving both contributions | T-PLAN01-01 | AC-08 race tests | A |
| T-GUI01-04 | Project-scoped read paths for records and attachments with per-retrieval checks | T-PLAN01-03 | AC-02 attachment denial; removed-member URL test | A |
| T-GUI01-05 | Resume view on the home screen per REQ-J01-04: per-user items derived only from currently readable records, each linking to its record, no state change; `request_log` gains `project_id` so recent actions are membership-scoped; delivery items added when SDD-GUI-04 records exist | T-GUI01-02, T-GUI03-01 | AC-36 | A |

## 7. SDD-GUI-02 — guided discovery, selected context, profile interface, allowance, fallback

| ID | Task | Depends on | Deciding evidence | Judge |
|---|---|---|---|---|
| T-GUI02-01 | One-question-at-a-time discovery flow with visible assumptions and editable proposals applied to drafts only | T-GUI01-03 | AC-04 | A |
| T-GUI02-02 | Selected-context picker limited to authorized current-project references; outbound request capture | T-GUI01-04 | AC-05 | A |
| T-GUI02-03 | Profile interface over the neutral request/response contract; unavailable/paused/capped states; manual fallback | T-PLAN01-06 | AC-07 outage test; spec §13 states | A |
| T-GUI02-04 | Allowance accounting with reservations for concurrent calls and retries; cap and reset display (cap USD 0/month per DEC-021 until changed) | DEC-021 | AC-07 concurrency/cap tests with zero allowance and synthetic reservations | A |

## 8. SDD-GUI-03 — packages, review, Gate 1, pause/revision/supersession, exports, progress

| ID | Task | Depends on | Deciding evidence | Judge |
|---|---|---|---|---|
| T-GUI03-01 | Immutable package revisions (spec, criteria, plan, tasks) with readiness checks and contribution declarations | T-PLAN01-01 | AC-09, AC-11 | A |
| T-GUI03-02 | Exact-subject RV review and Gate 1 transition with authority/subject checks at commit; race tests | T-GUI03-01 | AC-09, AC-10, AC-18 | A |
| T-GUI03-03 | Pause/resume authorization and separate progress reporting | T-GUI03-01 | AC-13 | A |
| T-GUI03-04 | Replacement drafting, approval and supersession ordering | T-GUI03-02 | AC-14 | A |
| T-GUI03-05 | Identified exports (task bundle, work package copy/download) matching approved content | T-PLAN01-04 | AC-12 | A |

## 9. SDD-GUI-04 — result form, attachments, assessments/findings, Gate 2, history

| ID | Task | Depends on | Deciding evidence | Judge |
|---|---|---|---|---|
| T-GUI04-01 | Result form with exact IDs, contributor/operator declarations separate from submitter/tool, criterion evidence, staged→bound attachments | T-PLAN01-03 | AC-15 | A |
| T-GUI04-02 | Findings, resolutions, per-criterion assessments with versioned history | T-GUI04-01 | AC-16 | A |
| T-GUI04-03 | Gate 2 transition with all conditions (matching versions, all criteria, no blocking finding, RV review when required, generated-scope proof when applicable); race tests (v0.4 cross-reference: the generated-scope condition is built by T-EVID01-01, AC-42) | T-GUI04-02, T-GUI03-02 | AC-16, AC-17, AC-18, AC-10 | A |
| T-GUI04-04 | Target/accepted/deployed views and overlap reconciliation | T-GUI04-03 | AC-30 | A |

## 10. SDD-PORT-01 — policy/ADR/trace/capability records and portable contracts

| ID | Task | Depends on | Deciding evidence | Judge |
|---|---|---|---|---|
| T-PORT01-01 | Policy version, ADR and documentation-obligation references inside packages; lessons as proposals | T-GUI03-01 | AC-29 trace traversal | A |
| T-PORT01-02 | Complete project archive and task bundle per manifest schema; explicit missing objects; readable with generic tools | T-PLAN01-04 | AC-23 | A |
| T-PORT01-03 | Trusted recovery import path that verifies origin, identity mapping, integrity and rejects forged authority (not a general importer) | T-PORT01-02 | AC-23 forged-authority test | A |
| T-PORT01-04 | U-04 administrative boundaries: approver settings/exports within organization limits; denials for ordinary members and for approver changes to organization policy | T-GUI01-02 | V01 U-04 checks | A |

## 11. SDD-ADAPT-01 — optional adapters

| ID | Task | Depends on | Deciding evidence | Judge |
|---|---|---|---|---|
| T-ADAPT01-01 | Spec Kit projection with stable-ID mapping, sidecars, loss report, atomic publication | T-PLAN01-05 | AC-25 fixtures | A |
| T-ADAPT01-02 | OpenSpec projection likewise, including delta mappings and rename/delete handling | T-PLAN01-05 | AC-25 fixtures | A |
| T-ADAPT01-03 | Independent toggles, probe, unavailable/incompatible handling, disable-in-flight, idempotent retry | T-ADAPT01-01, -02 | AC-24 four combinations | A |
| T-ADAPT01-04 | Version pins, capability detection, migration dry-run/rollback fixtures | T-ADAPT01-03 | AC-28 | A |

## 12. SDD-AI-PORT-01 — handoffs, profiles, workstation connection

| ID | Task | Depends on | Deciding evidence | Judge |
|---|---|---|---|---|
| T-AIPORT01-01 | Generic handoff bundle and copyable checkpoint; optional Cursor and Claude Code wrappers pointing to the same package | T-PLAN01-04 | AC-26 continue-with-another-agent test | A |
| T-AIPORT01-02 | Workstation connector: pairing, leases, expiry, idempotent results, protected credential store, endpoint restriction, stateless requests, tool-field omission, tool-call rejection | T-PLAN01-06 | AC-27 route tests; plan §4.6 negative tests | A |
| T-AIPORT01-03 | LM Studio and Ollama route adapters with capability detection and local-route classification; assurance-tier labelling | T-AIPORT01-02 | AC-27; V08 drift and revocation tests | A |
| T-AIPORT01-04 | Sleep/disconnect/unload handling with explicit unavailable state and no silent fallback; stale-result rejection | T-AIPORT01-02 | AC-27 | A |

## 13. SDD-SOURCE-01 — coverage inventory and proof slice

| ID | Task | Depends on | Deciding evidence | Judge |
|---|---|---|---|---|
| T-SOURCE01-01 | Coverage inventory in the GUI: governing inputs, generated/transitional/excluded units, rationale, provenance | T-GUI03-01 | AC-31 | A |
| T-SOURCE01-02 | Generation contract and run-manifest records per spec §11 | T-SOURCE01-01 | AC-31/32 record checks | A |
| T-SOURCE01-03 | Execute the approved slice proof: isolated clean regeneration, pre-approved deciding checks, exact output manifest, Gate 2 of the exact output | T-PLAN01-07 approved; T-GUI01-03 | AC-32 | A |
| T-SOURCE01-04 | Repair-upstream and agent/model-handoff proof within approved bounds; reject code-only patch and mismatched proof; record next expansion | T-SOURCE01-03 | AC-33 | A |

## 14. SDD-READY-01 / SDD-SETUP-01 / SDD-USE-01 — integrated candidate, handover, real use

| ID | Task | Depends on | Deciding evidence | Judge |
|---|---|---|---|---|
| T-READY01-01 | Integrated first-GUI candidate in an isolated environment with test records; all first-wave criteria exercised | all GUI/PORT/ADAPT/AI-PORT tasks except T-PORT01-03 (trusted recovery import, outside the first Gate 2, DEC-118) | AC-01–18, AC-22–31, AC-44–46; test records of AC-19/20 | A (Gate 2) |
| T-READY01-02 | Loader and provenance rules demonstrated with isolated records; stable/preview arrangement demonstrated | T-READY01-01 | AC-19/AC-20 test parts | A |
| T-READY01-03 | Recovery drill passed (T-PLAN02-09) and slice proof complete (T-SOURCE01-03/04) before live use | — | AC-21, AC-32, AC-33 | QA → A |
| T-SETUP01-01 | Explicit deployment authorization of the accepted release (**manual**) | T-READY01-03 | DEC entry | S |
| T-SETUP01-02 | Load this product's actual seed, decisions, tasks and evidenced approvals once; verify content, relationships, attachments and provenance in the GUI; safe idempotent retry; record handover verification | T-SETUP01-01; `sdd/records/decisions.md` | AC-19 actual | HO verifier (to name) + A |
| T-USE01-01 | Manage a real subsequent SDD change in the stable pilot with separate candidate testing; separate release authorization | T-SETUP01-02 | AC-20 actual | A; release authority |

## 15. Sequencing summary

SDD-GOD-01 (below, §16) follows the renewed Gate 1 of the v0.2 package and precedes any override being recorded; it does not block the first wave.

**Wave labels.** *First wave* = the scope of Gate 1 DEC-039. *B* = SDD-GOD-01's Gate 1 half (Gate 1 DEC-051). *Second* = SDD-GUI-04, T-GUI01-05 and T-GOD-02b — authorized only by the Gate 1 that names this revision v0.3 (DEC-054). SDD-ADAPT-01, SDD-AI-PORT-01, PLAN-03 runs and READY/SETUP/USE need later Gate 1 verdicts.

**First Gate 2.** Per baseline §5 steps 2–4, the first Gate 2 accepts the integrated first GUI (T-READY01-01), not each wave; it is recorded by hand in `sdd/records/decisions.md` with exact-subject evidence and the C-11 review, like the first Gate 1, using the bootstrap record format of T-BOOT-05, and loaded into SDD later (T-SETUP01-02). No GOD grant precedes it (DEC-051).


BOOT (custody copy, adoption, roster) → PLAN-01 completion and slice definition → **first Gate 1** (first wave: GUI-01, GUI-02 manual paths, GUI-03, PORT-01 core, slice) → PLAN-02 authorization and provisioning in parallel → GUI-04, ADAPT-01, AI-PORT-01, PLAN-03 runs → SOURCE-01 proof → READY-01 candidate and Gate 2 → drill → SETUP-01 deployment authorization and handover → USE-01. Profile enablement, service setup, spending and deployment keep their separate authorizations throughout.

**v0.4 packages (§17–§20).** SDD-SEC-01, SDD-EVID-01 and SDD-QUAL-01 are authorized only by the Gate 1 that names revision v0.4 with those scope tokens (REV-SDD-004 §4), and run before T-AIPORT01-02 (PLAN-RW-001 batch 3). The three packages can run in parallel, each in its own git worktree and branch, one pull request per task (C-37). Migration numbers are owned, never raced: SDD-SEC-01 owns 0025; SDD-EVID-01 takes 0026 (T-EVID01-01) and 0027 (T-EVID01-05), merging in that order after 0025; SDD-QUAL-01 adds no migration, and its schema snapshot (T-QUAL01-02) is regenerated by whichever migration merge lands last. Staging runs are serialized after merges — one remote suite at a time against the single staging branch, each staging row naming the tested commit. Migrations reach main only after passing staging, under one per-push authorization by Stephen under DEC-066 that names the batch's migration files and covers them together, recorded with each file's SHA-256, the schema version and the configuration digest.

**Main database before SETUP-01 (restated in v0.4 so the text matches practice; DEC-066, PLAN-RW-001 D13).** The order Gate 2 → drill → SETUP-01 deployment authorization → handover governs the pilot. The main Supabase project is pre-pilot until SETUP-01: it already carries migrations 0001–0024 (standing register §3), and that schema history is not accepted capability; the pilot starts from an accepted release by a clean cut-over.

**Gate 2 record format.** The first Gate 2 uses T-BOOT-05's bootstrap format as completed by T-EVID01-04 (evidence review, Gate 2 verdict and handover verification parts, rehearsed in a dry run); T-BOOT-05's text stays as approved.

## 16. SDD-GOD-01 — GOD role and recorded overrides (D-026, baseline v0.2)

| Task | Scope | Depends on | Criteria | Wave |
|---|---|---|---|---|
| T-GOD-01 | Role grant/revoke by S only (recorded decisions, effective-time history); append-only override record with closed rule list, exact subject digest and rationale; `is_current_god`; RLS and anon/service probes on the staging branch | T-GUI01-02, T-GUI03-01 | AC-34, AC-35 | B |
| T-GOD-02a | Gate 1 and RV functions accept an override id in place of the C-11 review or a named readiness condition on the same digest; badges and counts on revision, package and project home; `status.py` `override:` token; race test override + supersession ordering (delivered under the id T-GOD-02, PRG-089/090) | T-GOD-01, T-GUI03-02 | AC-09, AC-10 (Gate 1 part), AC-18, AC-34 (revision, package and project-home surfaces) | B |
| T-GOD-02b | Gate 2 function accepts an override id in place of the C-11 review or an evidence-sufficiency condition on the same delivery digest; badge and count on the delivery view and project home; race test override + Gate 2 + supersession | T-GOD-02a, T-GUI04-03 | AC-10 (Gate 2 part), AC-16, AC-18, AC-34 (delivery surface) | second |

Deciding checks: route-level API tests plus staging-branch privilege probes (PGlite cannot catch grant gaps — PRG-056 lesson). Not authorized by this document; authorized only by the renewed Gate 1 that names this revision.

## 17. Packages added by revision v0.4 — common rules

The remediation of REC-AUDIT-002 that needs the approved subject (PLAN-RW-001 Phase 3; identifiers fixed in REV-SDD-004 §1). Authorized only by the Gate 1 that names revision v0.4 (§15); T-QUAL01-06, added by revision v0.8, only by the Gate 1 that names revision v0.8 with scope SDD-QUAL-01. For every task in §18–§20:

- One commit per task; the tasks of one feature or work package share one branch and one pull request, opened by Stephen; his pull requests merge on the required checks, with a human review when he requests one, and, once the code-owner rule is active, those that change `.github/` also need Demo's code-owner approval; pull requests by anyone else need an approval by a listed approver other than their author; code pull requests carry an independent agent review as evidence and merge only when none of its findings of medium or higher severity remains open, except a pull request whose only change there is the generated block (C-37, DEC-096, DEC-122); the coding agent pushes only the branch of its own cloud session and otherwise commits locally for Stephen to push (C-37, DEC-069, DEC-070, DEC-080, DEC-086, DEC-097, DEC-099). Files under `.github/` are prepared by the agent and applied by Stephen (PRG-179).
- The completion row follows C-40 and §0: files bound to a commit, checks run with the commit tested, `deviations:` and `docs:`; files outside the task's `Files:` are a stated deviation. Once T-EVID01-02 is merged, the reports a row cites are stored with their SHA-256.
- Database changes are written test-first and checked on PGlite and on the staging branch; every new or redefined function revokes EXECUTE from PUBLIC, anon and authenticated (the convention since 0013) and, once T-SEC01-04 is merged, passes its catalog sweep.
- Columns: deciding check names the acceptance criterion (spec §15, AC-37…AC-42, and AC-45 for T-QUAL01-06) or the audit finding it closes; judge **QA → A** = the evidence reviewer approves the evidence (done, C-40), the approver judges the package at Gate 2.

## 18. SDD-SEC-01 — security baseline (AC-37…AC-40; ADR-008; REC-AUDIT-002 F-09, F-11)

| ID | Task | Depends on | Deciding check | Judge | Files |
|---|---|---|---|---|---|
| T-SEC01-01 | Session cookies written by the auth routes, the session client and the session refresh (middleware) are httpOnly, `secure` outside localhost, SameSite=Lax and carry a bounded lifetime (value per ADR-008), from one shared cookie-options function so no route sets its own; the server refuses a session unused for 7 days (DEC-072) whatever the cookie's lifetime; membership is checked on every protected request, so a live cookie of a removed member grants nothing | T-GUI01-01 | AC-37: route tests read every Set-Cookie on sign-in, callback, sign-out and on a refresh-token (session refresh) response, for a localhost and a non-localhost origin (localhost without Secure passes); a seeded cookie option without httpOnly fails the test; a request on a session whose last use is backdated past 7 days is refused by the server and sends the user to sign-in (not only a cookie past its Max-Age); a member removed while holding a live cookie is denied on the next protected request (page, API and attachment download) | QA → A | Files: app/src/db/server.ts, app/src/middleware.ts, app/src/app/auth/{signin,callback,signout}/route.ts, app/src/app/api/_lib.ts, app/supabase/config.toml, app/tests/api/cookies.test.ts, app/tests/api/session.test.ts |
| T-SEC01-02 | Security response headers on every response — HTML page, API, attachment download, error and redirect: Content-Security-Policy (scripts by nonce or hash per ADR-008, declared connection origins, `frame-ancestors 'none'`), X-Content-Type-Options nosniff, Referrer-Policy, and Strict-Transport-Security on every deployed origin and never on localhost; the policy text in one module that the app and the tests read | — (the CSP smoke part needs T-QUAL01-04 merged) | AC-38: route tests request real responses from the built app, one or more per route class (HTML page, API, attachment download, error, redirect), and assert each header on the actual response, not the configuration; HSTS asserted absent on localhost and asserted on the responses of every deployed origin (preview or production build) by a check row naming the commit and origin, run when the first deployment exists (milestone F); the T-QUAL01-04 smoke renders every J-01…J-05 screen under the enforced CSP and fails on any reported CSP violation, on a commit carrying both tasks, its row naming the commit. AC-38 closes only when all three parts are shown | QA → A | Files: app/next.config.ts, app/src/middleware.ts, app/src/security/headers.ts, app/tests/api/headers.test.ts, app/e2e/csp-guard.ts |
| T-SEC01-03 | Encrypted database connections with certificate verification outside localhost: one connection helper requires TLS verified against the pinned Supabase CA for every host other than localhost, refuses `sslmode` values or options that skip verification (`rejectUnauthorized: false` included) and never falls back to an unencrypted or unverified connection; every non-localhost connection consumer uses it or an equivalent verifying setting — the application runtime (supabase-js over HTTPS; no direct Postgres client in app/src), migrations (the push procedure connects with `sslmode=verify-full` and the pinned CA), recovery exports (the T-PLAN02-06 runner imports the helper), remote-mode tests and scripts; in-process PGlite and localhost stay exempt | — | AC-40: helper tests — TLS disabled or a non-verifying `sslmode`/option toward a non-localhost host refused before connecting, localhost and PGlite exempt; negative remote tests against the staging host — a connection whose certificate cannot be verified (CA that did not sign it) fails to connect, and none is retried without TLS or verification; a source check fails on a `pg` connection opened outside the helper, on `rejectUnauthorized: false` or a non-verifying `sslmode` in app/ and sdd/tools, and on a direct Postgres client in app/src; the push procedure states the verifying connection; one staging run with verification on, its row naming the commit; closes the deviation stated in PRG-208 | QA → A | Files: app/scripts/pg-connect.mjs, app/tests/db.ts, app/tests/tls.test.ts, app/scripts/readonly-checks.mjs, app/supabase/prod-ca-2021.crt, app/.env.example, docs/guide/org-admin.md |
| T-SEC01-04 | One role helper `asRole` in the test harness replaces the copied `set role` probes; a catalog sweep test lists every table, view, sequence and function privilege held by PUBLIC, anon and authenticated, and every default privilege (including those for the migration role) granted to them, and compares them with the declared privilege catalog `app/tests/privilege-catalog.ts` — code the sweep imports and the single authoritative location (ADR-008), each entry naming grantee, object, privilege and reason. Written first, so it fails on the known gaps (EXECUTE on `overrides_immutable()`, default privileges) until T-SEC01-05 | T-GUI01-02 | AC-39 (sweep part); REC-AUDIT-002 F-09 acceptance "sweep passes; `set role` only in the helper": the sweep's failure on the known gaps is shown before T-SEC01-05 and its pass after it, on PGlite and on staging; a seeded undeclared grant to PUBLIC, anon or authenticated (including EXECUTE on a trigger function) fails the sweep; a check in the test that no other test file issues `set role` | QA → A | Files: app/tests/db.ts, app/tests/privileges.test.ts, app/tests/privilege-catalog.ts, app/tests/{adapter_migrations,adapter_toggles,assessments,capabilities,deliveries,gate2,gate2_overrides,god,handoffs,projections,resume}.test.ts |
| T-SEC01-05 | Migration 0025 (owned by this package, §15): revoke EXECUTE on every trigger and internal function from PUBLIC, anon and authenticated, including `overrides_immutable()` left executable by 0013 (PRG-208); revoke default privileges on functions, tables and sequences in schema public from PUBLIC, anon and authenticated; re-grant only what `app/tests/privilege-catalog.ts` declares; applied to staging after merge, to main only under Stephen's per-push authorization (DEC-066) | T-SEC01-04 | AC-39: the T-SEC01-04 sweep passes on PGlite and on staging (row names the commit); the RW-SAFE-07 read-only check re-run shows no PUBLIC, anon or authenticated EXECUTE beyond the catalog; REC-AUDIT-002 F-09 (E36) | QA → A | Files: app/supabase/migrations/0025_privilege_lockdown.sql, app/tests/privileges.test.ts, app/tests/privilege-catalog.ts |

## 19. SDD-EVID-01 — Gate 2 conditions, evidence and record format (AC-41, AC-42; ADR-007; REC-AUDIT-002 F-04, F-06, F-08)

| ID | Task | Depends on | Deciding check | Judge | Files |
|---|---|---|---|---|---|
| T-EVID01-01 | Gate 2 generated-scope condition in migration 0026 (redefines `gate2_accept`). Generated-scope blocker: when the delivery changes units the coverage inventory classifies as demonstrated generated scope, Gate 2 is refused unless a generation manifest and regeneration/check evidence for the exact delivered output are attached, matching the approved source and generation contract, with the checks independently assessed (by someone who is neither a declared contributor nor the submitter; the evidence reviewer once T-EVID01-05 is merged); when none is in scope, the verdict records the condition as not applicable with the coverage-inventory version it was checked against; a verdict silent on generated scope cannot be recorded; the only exception is a GOD override for this condition (C-12 evidence sufficiency, C-32) on the same delivery digest, shown with the acceptance; the blocker is shown on the delivery view. Builds the generated-scope condition named in T-GUI04-03 (whose text stays as approved). | T-GUI04-03, T-SOURCE01-02; merges after T-SEC01-05 (migration order, §15) | AC-42: database and route tests — in scope refused with no manifest, with a manifest but no regeneration/check evidence for the exact output, with checks lacking an independent assessment, with a manifest whose generation contract or approved source does not match the approved one, with a code-only patch, and with a proof for another configuration or output; accepted with a matching, independently assessed proof; out of scope accepted only with a non-applicability record naming the coverage-inventory version, and refused when the record lacks it; a Gate 2 decision silent on generated scope refused; a GOD override for this condition on the same digest lets Gate 2 proceed and is shown, while an override for another condition or another digest does not; a race with a coverage reclassification; staging run naming the commit; closes `T-GUI04-03-generated-scope` (REC-AUDIT-002 F-08) | QA → A | Files: app/supabase/migrations/0026_gate2_evidence_conditions.sql, app/src/domain/deliveries.ts, app/src/app/api/v1/submissions/[submissionId]/accept/route.ts, app/src/app/projects/[projectId]/ProjectActions.tsx, app/src/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/{page,ReviewActions}.tsx, app/tests/gate2.test.ts, app/tests/gate2_overrides.test.ts, app/tests/api/gate2.test.ts |
| T-EVID01-02 | Evidence storage per the plan's evidence custody (ADR-007): each CI or staging report that a task row or a Gate 2 record cites is stored under sdd/records/evidence/{ci,staging}/<commit>/ with its SHA-256 in the manifest before the CI artifact expires (90-day retention); a tool archives a given commit's report and re-verifies the digests; the status check fails when a v0.4 task row reported complete cites a report that is not stored | RW-SAFE-03 (PRG-205) | REC-AUDIT-002 F-06 acceptance "stored report per task": fixture tests (missing report fails, digest mismatch fails, the real ledger passes); closes `ci-evidence-archive` | QA → A | Files: sdd/tools/archive_evidence.py, sdd/tools/test_archive_evidence.py, sdd/tools/status.py, sdd/tools/test_status.py, sdd/tools/precheck.sh, sdd/records/evidence/ci/MANIFEST.md, .github/workflows/sdd-gate.yml, docs/guide/reviewer.md |
| T-EVID01-03 | Coverage page decision, made in this task: the project home links to /projects/:id/coverage, which returned 404 until the page and route were recovered into git (PRG-139, PRG-168, PRG-178). Check the recovered page on the current commit against AC-31, then either keep the page and its link (it renders the inventory for members and denies non-members) or remove the link until the page meets AC-31; the decision and its reason are stated in the completion row | T-SOURCE01-01 | AC-31 and REC-AUDIT-002 F-04: kept — a test that the linked route serves members and denies non-members, and the page in the T-QUAL01-04 smoke; removed — a test that the home page carries no coverage link. Either way no link points at a missing route; closes `COVERAGE-PAGE` if still open | QA → A | Files: app/src/app/projects/[projectId]/page.tsx, app/src/app/projects/[projectId]/coverage/{page,CoverageActions}.tsx, app/tests/api/coverage.test.ts |
| T-EVID01-04 | Complete T-BOOT-05 (its approved text stays as written): add to the bootstrap record format the parts it lacks — the evidence reviewer's review record (C-36: sections cited, findings or an explicit none, `Checked:` line, reports bound to the exact commit), the Gate 2 verdict entry (`gate:2 verdict:<accept\|reject> subject:<commit>`, delivery digest, scope, one sign-off line per role per C-34) and the handover verification record (T-SETUP01-02). Then a dry run: a rehearsal of the hand-recorded first Gate 2 on an existing reported-complete delivery, kept in an annex marked dry run and written without gate tokens in either log | T-BOOT-05, T-EVID01-01, T-EVID01-02 | REC-AUDIT-002 F-06 acceptance "T-BOOT-05 done": format documented; the dry-run annex reviewed by the evidence reviewer with findings or an explicit none; a fixture test that the format's verdict line parses as a Gate 2 verdict in a fixture ledger, while status.py on the real ledger still reports no Gate 2 verdict | QA → A | Files: sdd/records/gate2-record-and-review.md, sdd/records/gate2-dry-run.md, sdd/tools/test_status.py, docs/guide/{approver,reviewer}.md |
| T-EVID01-05 | Assessments by the evidence reviewer only (DEC-068, REQ-ACC-07) in migration 0027 (redefines the assessment function and its policy): criterion assessments on a delivery are recorded only by the member the project designates as evidence reviewer, never by the delivery's contributors or submitter; any member may still raise a finding, and the approver or the member who raised it resolves it; the evidence-reviewer designation is made and changed only by S, with effective-time history (DEC-073); the delivery view shows who may assess | T-GUI04-02; merges after T-EVID01-01 (migration order, §15) | AC-41: database and route tests — assessment by a contributor, the submitter or another member refused, by the evidence reviewer recorded; designation by A or a member refused, by S recorded; finding raised by any member and resolved by the approver or the raiser; staging run naming the commit | QA → A | Files: app/supabase/migrations/0027_assessments_by_evidence_reviewer.sql, app/src/domain/{deliveries,membership}.ts, app/src/app/api/v1/submissions/[submissionId]/assessments/route.ts, app/src/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/{page,ReviewActions}.tsx, app/tests/assessments.test.ts, app/tests/api/assessments.test.ts |

## 20. SDD-QUAL-01 — code, test and release quality (REC-AUDIT-002 F-12, 12.14, 13.5)

| ID | Task | Depends on | Deciding check | Judge | Files |
|---|---|---|---|---|---|
| T-QUAL01-01 | ESLint for app/ (Next.js and TypeScript rules, warnings fail) and free Semgrep static analysis (DEC-071, item `sast-semgrep`), both inside the required `gate` check and in precheck.sh; existing violations fixed, or each exception listed with its reason | — | REC-AUDIT-002 F-12 acceptance "CI fails on lint error" and C-38: a seeded lint error and a seeded Semgrep finding each fail precheck and the gate on a pull request; closes `sast-semgrep` | QA → A | Files: app/eslint.config.mjs, app/package.json, app/package-lock.json, .github/semgrep.yml, .github/workflows/sdd-gate.yml, sdd/tools/precheck.sh, app/src, app/tests |
| T-QUAL01-02 | Schema snapshot in CI: a script applies all migrations to a fresh PGlite and writes a deterministic snapshot (tables, columns, constraints, policies, grants, and the current definition of each function, once per name, so a function redefined across migrations is read in one place); the snapshot is committed, and the gate regenerates it and fails when it differs | — (regenerated by the last migration merge of the batch, §15) | REC-AUDIT-002 F-12 acceptance "CI fails on stale snapshot": a migration changed without regenerating the snapshot fails the gate; each function appears once (137 definitions under 115 names at audit time) | QA → A | Files: app/scripts/schema-snapshot.mjs, app/supabase/schema.snapshot.sql, app/package.json, .github/workflows/sdd-gate.yml, sdd/tools/precheck.sh |
| T-QUAL01-03 | Remove the ignored backup files: list every backup file git ignores (`*.bak`, `*.bak2`) on Stephen's clone, delete them once Stephen confirms the list (**manual** confirmation), and drop the backup patterns from app/.gitignore so a stray backup shows in git status instead of hiding (the PRG-046 lesson: an ignore pattern hid real files) | — | REC-AUDIT-002 F-12 "ignored backups": the listing before and after is in the completion row; `git status --ignored` on Stephen's clone shows no backup file; precheck fails on any backup file in the tree | QA → A | Files: app/.gitignore, sdd/tools/precheck.sh |
| T-QUAL01-04 | Playwright smoke with screenshots (DEC-072): one happy-path smoke per journey J-01…J-05, with a screenshot of each screen state reached; Vitest stays the test runner for everything else. Runs against a local build on the staging branch with synthetic users whose sessions the harness creates (no test-only route in the app; never against main); once T-SEC01-02 is merged each spec runs under the enforced CSP through its guard and fails on a reported CSP violation (AC-38); screenshots stored with their SHA-256 under sdd/records/evidence/e2e/<commit>/ (plan §3.1a, ADR-007), as the evidence the evidence reviewer checks against spec §13 UI states (DEC-072, C-34) | T-EVID01-02, T-EVID01-03 | REC-AUDIT-002 12.14 and D12 (Playwright named, not set up): five smoke specs pass on one commit; the screenshots are stored and reviewed by QA against spec §13 with findings or an explicit none; closes `e2e-automation` | QA → A | Files: app/playwright.config.ts, app/e2e/{j01,j02,j03,j04,j05}.smoke.spec.ts, app/package.json, app/package-lock.json, sdd/records/evidence/e2e, docs/guide/reviewer.md |
| T-QUAL01-05 | Release notes generated from records: a tool lists, for a commit range or between two gate verdicts, the tasks bound to commits in the range (task id, its title in this file, the PRG row), the decisions recorded, the migrations added and the open items closed — facts from the logs only, no text of its own; used as the release note of a C-33 bug fix and of a recorded release (AC-30) | RW-ENF-05 bindings | REC-AUDIT-002 13.5 (release note missing; PLAN-RW-001 C23): fixture tests (a seeded ledger yields exactly its bound tasks and decisions; an unbound task is listed as unbound, never omitted); a note generated for the v0.4 batch | QA → A | Files: sdd/tools/release_notes.py, sdd/tools/test_release_notes.py, sdd/tools/precheck.sh, .github/workflows/sdd-gate.yml, docs/releases/README.md |
| T-QUAL01-06 | Accessibility pass (added by revision v0.8 under DEC-121, REC-AUDIT-004 F-058): every input, select and textarea gets a programmatic label, every status, error or result message an action produces is announced through a live region, and after a refreshing action focus returns to the control that triggered it, or, when that control is gone, to the message announcing the result (REQ-UI-01, DEC-146); the Playwright smoke of T-QUAL01-04 runs an automated accessibility scan on every screenshot state and stores the report with its SHA-256 under sdd/records/evidence/e2e/<commit>/ | T-QUAL01-04 | AC-45: the scan reports no control without a label or accessible name and no status message outside a live region, and the focus assertion after each exercised refreshing action passes, on one commit; a seeded unlabelled input and a seeded case that leaves focus on the page body each make it fail | QA → A | Files: app/src (screens with form controls and status messages), app/e2e, app/package.json, app/package-lock.json, sdd/records/evidence/e2e |

## 21. SDD-PILOT-01 — the SDD pilot release (revision v0.9; DEC-153, DEC-154)

Closes the seams a real change crosses today (SDD evaluation A1 to A10, PRG-1031): no step of the journey needs SQL, a console or hand-written JSON. Authorized only by the Gate 1 that names revision v0.9 with scope SDD-PILOT-01. The common rules of §17 apply. Tasks may be batched several to a branch and pull request where they share files or a migration (C-37); migrations reach main only under DEC-066. Plan §11 holds the result-file schema and the order.

| ID | Task | Depends on | Deciding check | Judge | Files |
|---|---|---|---|---|---|
| T-PILOT01-01 | Package from a draft: "Create revision from draft" fills specification, criteria, plan, tasks and non-goals from the draft's latest version; a new revision starts from its predecessor's content; specification, criteria (id, text, check) and tasks (id, criteria covered) are form fields | — | AC-49 | QA → A | package page and its actions, revisions route, a revision form component, tests |
| T-PILOT01-02 | Discovery history: the conversation shows answered questions with answers and retracted assumptions with retraction time, in order | — | AC-48 | QA → A | discovery domain and page, conversation view function if needed, tests |
| T-PILOT01-03 | Findings that converge and rationale: review findings shown with their review; a blocking finding resolved by its raiser or the approver (resolution, actor, time); Gate 1 blocked only by unresolved blocking findings; Gate 1 and Gate 2 record and show a one-line rationale | — | AC-50 | QA → A | migration (review-finding resolution, gate functions, rationale), revision and delivery actions, tests |
| T-PILOT01-04 | Zip downloads for handoffs, task bundles, archives and projections, holding the ordinary files and the manifest; the JSON form stays for the API (closes T-PORT01-02's zip residual) | — | AC-53 | QA → A | export and handoff routes, download panels, tests |
| T-PILOT01-05 | Result file: the handoff tells the agent to write `sdd-result.json` (plan §11); the result form imports it, fills its fields, refuses a file for another package or revision or off the schema, and submits nothing by itself | T-PILOT01-04 | AC-51 | QA → A | handoff renderer, result form, a schema module, tests |
| T-PILOT01-06 | Evidence that opens: signed, expiring links for members to open or download evidence attachments; shown beside each criterion in the assessment form; checked against the real staging bucket (closes signed-url-real-bucket) | — | AC-52 | QA → A | object access route caller, delivery page, review actions, tests, staging check |
| T-PILOT01-07 | Complete queues: the resume view adds deliveries awaiting assessment and runs awaiting a proof for the evidence reviewer, findings and assessments for a submitter, blocked (not ready) revisions with unresolved blocking findings, and links on last actions | T-PILOT01-03 | AC-47 | QA → A | resume view migration, home page, tests |
| T-PILOT01-08 | Trace view on the revision page and the capability page: each criterion with its tasks, deliveries, evidence, assessments and verdicts from the trace | T-PILOT01-03 | AC-54 | QA → A | revision page, capabilities page, trace route, tests |
| T-PILOT01-09 | Plain language: rule and record identifiers only in an expandable detail; one refusal-message module mapping each code to a sentence saying what to do; a test that scans rendered screens for C-, DEC-, AC- and REQ- identifiers outside details | — | AC-55 | QA → A | UI modules and pages, a messages module, tests |
| T-PILOT01-10 | Pilot environment: a deployed preview with test data reachable by the pilot members, under its own authorization (DEC-118 preview-environment; **manual** steps by Stephen), with its runbook entry | — | AC-56 | QA → A | runbook, environment annex, deployment settings (Stephen) |

Phase 1 closes when the open `two-member-loop` item closes in the GUI and the first Gate 2 acceptance is recorded (T-READY01-01 to -03 on the integrated candidate); the pilot of Phase 2 then runs real changes on the preview.
