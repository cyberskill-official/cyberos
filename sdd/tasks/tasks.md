---
id: TASKS-SDD-001
title: SDD first usable GUI — bounded tasks
version: 0.3
approval: derived, never written here — the Gate 1 verdict (or adoption entry) in sdd/records/decisions.md says whether this exact revision governs and for which scope; run sdd/tools/status.py. This header is written before hashing and does not change afterwards (C-13; REC-AUDIT-001 F-2)
derives_from: SPEC-SDD-001 v0.3; PLAN-SDD-001 v0.3; BASELINE-SDD-001 v0.2 accepted subject sha256 2618e24b4ab7f2b22520f403989afb3c1e3523442968669826af587f264747ba (DEC-046)
owner: Stephen Cheng
---

# Bounded tasks

## 0. How to read

- Task IDs are `T-<work package>-<nn>`. Work packages keep the accepted baseline's identifiers (§9). Each task names what it delivers, what it depends on, the deciding check or evidence that closes it, and the authority that judges it. Owner: the implementer named in DEC-041 unless a progress row names another.
- **Status values:** `not started` (the default) → `in progress` → `blocked` → `reported complete` (reporter, time) → closed only by the relevant human gate. Reported completion never accepts anything (C-15).
- Inline notes such as **done (DEC-…)** or **drafted in …** record the state when this revision was written. Current status is the progress log, shown per task by `sdd/tools/status.py` (task board); the file is never edited for status (C-13, C-15).
- **Gate 1 package** = one exact revision of `sdd/constitution.md` (adopted version), `sdd/specs/sdd-first-gui/spec.md`, `sdd/plan/plan.md` + ADRs and this file, identified by file hashes at package-ready time. The first Gate 1 governs the packages marked **first wave**; later packages get their own Gate 1 on a later exact revision (D-007, D-008).
- Tasks marked **manual** require Stephen's own action or decision; tasks marked **spend** require prior authorization; tasks marked **ENG** are engineering proposals or evidence, never a human gate.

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
| T-PLAN02-09 | Execute the timed recovery drill per plan §3.5 in an isolated preview using the export-based restore (DEC-027); record timings and functional checks | T-PLAN02-05…08 | AC-21 evidence: ≤1 h loss, ≤4 h to usable GUI | A (Gate 2 of SDD-READY-01) |

## 5. SDD-PLAN-03 — evaluation completion

| ID | Task | Depends on | Deciding evidence | Judge |
|---|---|---|---|---|
| T-PLAN03-01 | Workstation inventory received (DEC-030) and candidate set decided — **done: P03-1 = A, DEC-031** (two LM Studio candidates + Ollama `gemma4:e4b` proposed on Stephen's machine). **Manual follow-up: install Ollama and pull `gemma4:e4b` before the evaluation runs** | plan §4 | Inventory; DEC entry | S |
| T-PLAN03-02 | Author synthetic fixtures FX-01…FX-10 and gold keys; second-judge review; hash — **drafted in `sdd/plan/eval/fixtures.md` — FX-04 excerpt complete, FX-08 padding procedure specified, FX-09 not needed (English only); second-judge gold-key review and freeze pending** | plan §4.2 | Fixture set hash | A |
| T-PLAN03-03 | Dry run on two fixtures to calibrate the rubric; propose [TBD-ENG] values | T-PLAN03-02, harness | Dry-run report | ENG |
| T-PLAN03-04 | Set threshold values: quality [TBD-A] by the approver, policy/data/cost [TBD-S] by Stephen; freeze and hash EVAL-CONTRACT v0.n (**manual decisions**) | T-PLAN03-03 | Contract hash; DEC entry | A, S |
| T-PLAN03-05 | Decide minimum assurance tier (P03-3) — **done: T2/T1/T3, DEC-019** — and workstation log/cache retention (P03-4) — **done: ≤ 7 days, cleared at re-attestation, DEC-020** | plan §4.5 | DEC entries | S |
| T-PLAN03-06 | Build the evaluation harness on the neutral request contract through the real connector in a preview; request capture for AC-05 | T-PLAN01-06, T-PLAN02-04 | Harness demo on synthetic data | A |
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
| T-GUI04-03 | Gate 2 transition with all conditions (matching versions, all criteria, no blocking finding, RV review when required, generated-scope proof when applicable); race tests | T-GUI04-02, T-GUI03-02 | AC-16, AC-17, AC-18, AC-10 | A |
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
| T-READY01-01 | Integrated first-GUI candidate in an isolated environment with test records; all first-wave criteria exercised | all GUI/PORT/ADAPT/AI-PORT tasks | AC-01–18, AC-22–31; test records of AC-19/20 | A (Gate 2) |
| T-READY01-02 | Loader and provenance rules demonstrated with isolated records; stable/preview arrangement demonstrated | T-READY01-01 | AC-19/AC-20 test parts | A |
| T-READY01-03 | Recovery drill passed (T-PLAN02-09) and slice proof complete (T-SOURCE01-03/04) before live use | — | AC-21, AC-32, AC-33 | A |
| T-SETUP01-01 | Explicit deployment authorization of the accepted release (**manual**) | T-READY01-03 | DEC entry | S |
| T-SETUP01-02 | Load this product's actual seed, decisions, tasks and evidenced approvals once; verify content, relationships, attachments and provenance in the GUI; safe idempotent retry; record handover verification | T-SETUP01-01; `sdd/records/decisions.md` | AC-19 actual | HO verifier (to name) + A |
| T-USE01-01 | Manage a real subsequent SDD change in the stable pilot with separate candidate testing; separate release authorization | T-SETUP01-02 | AC-20 actual | A; release authority |

## 15. Sequencing summary

SDD-GOD-01 (below, §16) follows the renewed Gate 1 of the v0.2 package and precedes any override being recorded; it does not block the first wave.

**Wave labels.** *First wave* = the scope of Gate 1 DEC-039. *B* = SDD-GOD-01's Gate 1 half (Gate 1 DEC-051). *Second* = SDD-GUI-04, T-GUI01-05 and T-GOD-02b — authorized only by the Gate 1 that names this revision v0.3 (DEC-054). SDD-ADAPT-01, SDD-AI-PORT-01, PLAN-03 runs and READY/SETUP/USE need later Gate 1 verdicts.

**First Gate 2.** Per baseline §5 steps 2–4, the first Gate 2 accepts the integrated first GUI (T-READY01-01), not each wave; it is recorded by hand in `sdd/records/decisions.md` with exact-subject evidence and the C-11 review, like the first Gate 1, using the bootstrap record format of T-BOOT-05, and loaded into SDD later (T-SETUP01-02). No GOD grant precedes it (DEC-051).


BOOT (custody copy, adoption, roster) → PLAN-01 completion and slice definition → **first Gate 1** (first wave: GUI-01, GUI-02 manual paths, GUI-03, PORT-01 core, slice) → PLAN-02 authorization and provisioning in parallel → GUI-04, ADAPT-01, AI-PORT-01, PLAN-03 runs → SOURCE-01 proof → READY-01 candidate and Gate 2 → drill → SETUP-01 deployment authorization and handover → USE-01. Profile enablement, service setup, spending and deployment keep their separate authorizations throughout.

## 16. SDD-GOD-01 — GOD role and recorded overrides (D-026, baseline v0.2)

| Task | Scope | Depends on | Criteria | Wave |
|---|---|---|---|---|
| T-GOD-01 | Role grant/revoke by S only (recorded decisions, effective-time history); append-only override record with closed rule list, exact subject digest and rationale; `is_current_god`; RLS and anon/service probes on the staging branch | T-GUI01-02, T-GUI03-01 | AC-34, AC-35 | B |
| T-GOD-02a | Gate 1 and RV functions accept an override id in place of the C-11 review or a named readiness condition on the same digest; badges and counts on revision, package and project home; `status.py` `override:` token; race test override + supersession ordering (delivered under the id T-GOD-02, PRG-089/090) | T-GOD-01, T-GUI03-02 | AC-09, AC-10 (Gate 1 part), AC-18, AC-34 (revision, package and project-home surfaces) | B |
| T-GOD-02b | Gate 2 function accepts an override id in place of the C-11 review or an evidence-sufficiency condition on the same delivery digest; badge and count on the delivery view and project home; race test override + Gate 2 + supersession | T-GOD-02a, T-GUI04-03 | AC-10 (Gate 2 part), AC-16, AC-18, AC-34 (delivery surface) | second |

Deciding checks: route-level API tests plus staging-branch privilege probes (PGlite cannot catch grant gaps — PRG-056 lesson). Not authorized by this document; authorized only by the renewed Gate 1 that names this revision.
