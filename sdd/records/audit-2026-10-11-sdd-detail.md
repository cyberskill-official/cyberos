---
id: REC-AUDIT-004-DETAIL
kind: audit annex
date: 2026-10-11
status: dated annex of REC-AUDIT-004 (sdd/records/audit-2026-10-11-sdd.md); not edited after recording; corrections go to REC-AUDIT-004 section 9
purpose: the evidence behind each finding of REC-AUDIT-004, with the verifier's notes, each dimension's coverage, the folded duplicates and the refuted candidates
---

# SDD audit 2026-10-11 - detail

Quoted evidence is reproduced as the finders and verifiers read it, including text in Vietnamese from GitHub issues and pull requests. Where a verifier note corrects a count or a citation, the note governs.

## Findings

### F-001 The ai/ workstream (Epics 1-4, PRs #272/#277/#284/#286, about 35,000 added lines) is being built against impl/first-wave outside the approved subject and outside the records

Severity high; category strategic-concern; confidence high; observed True; sources: Strategic alignment with SDD's purpose and CyberOS strategy (baseline destination, sequencing to the first Gate 2, SDD-first and kit distribution, the ai/ workstream, Spec-as-Source, adapters and evaluation); also raised as F-116, F-012

Requirement: C-02, C-04, C-10, C-13, C-18, C-20, C-21, C-23, C-25, C-27, C-34, C-39; REQ-SCOPE-02, REQ-SCOPE-04; baseline section 4 change case "New task or changed plan"; baseline section 9 (no such work package)

Location: GitHub PRs #272, #277, #284, #286 (bodies, read 2026-10-10); issues #266..#269 (author zintaen, 2026-10-07T12:54Z..12:58Z); issue comment 6042481303 and 6045606127 on #266; branches origin/epic-1-memory-fabric..epic-4-observability-handover (roots 2026-10-07, committer ryantruong); sdd/specs/sdd-first-gui/spec.md:23-26; sdd/constitution.md C-18, C-25; ai/README.md and ai/.env.example at epic-4-observability-handover

Evidence: grep -n -i "epic|ai/ |memory-fabric|langfuse|#272|#277|#284|#286|#26[6-9]" over progress.md, decisions.md and standing.md returns nothing; git ls-files ai/ at HEAD returns 0. PR #272 body: "backend FastAPI mới ở ai/backend/ với Qdrant (semantic), Neo4j (relational)", "Draft cho tới khi anh Stephen xong phần SDD/CI cho ai/", "Closes #266"; PR #284 adds ai/frontend (Next.js chat UI, 24,006 additions); PR #286 adds Langfuse Cloud tracing, Ragas evaluation, Docker production images and a handover document. ai/.env.example: "OPENAI_API_KEY=", "Models: the OpenAI defaults are gpt-4o-mini, text-embedding-3-small", "LANGFUSE_PUBLIC_KEY= LANGFUSE_SECRET_KEY=", "SUPABASE_JWT_SECRET=". ai/README.md: "Ingest the SDD Markdown files of backend/mock_data ... into Qdrant" (a second SDD data model of SPC-n Markdown files beside the native core's records). Issue #266 by zintaen specifies "OpenAI model text-embedding-3-small", "gpt-4o-mini", Docker, Qdrant, Redis. Constitution C-25: "The platform is Vercel hosting, Supabase data and Auth ... Changing it is a baseline revision, not an engineering choice"; C-23: "no silent reroute to another device or a cloud model"; C-21: provider retention and training assessed "before use"; REQ-SCOPE-04 non-goals: "unspecified additional CyberOS modules". C-34: "Stephen is the only human committer"; the epic commits are by a human developer (git log origin/epic-1-memory-fabric: author ryantruong).

Impact: A hostile reviewer at the first Gate 2 would find that CyberOS's own repository carries a parallel AI product (a RAG chat over Markdown specs with OpenAI, Langfuse Cloud, Qdrant, Neo4j, Redis and Docker) that no baseline package, specification, plan, task or Gate 1 governs, which is the opposite of C-02 (SDD is the means of managing CyberOS's own development). It touches the platform clause (C-25), the provider policy (C-21, C-23), the single-core rule (C-18, C-27) and the role register (C-34). None of this is wrong in itself as an experiment, but as long as it targets impl/first-wave with Stephen directing it through issue comments, every merge would be an unrecorded scope change (C-13) and the first Gate 2's subject would be ambiguous.

Proposed resolution: Decision for Stephen (one DEC row, reflected in standing section 3): (A) classify Epics 1-4 as an experiment outside SDD governance, kept off impl/first-wave (a separate repository, or a branch namespace the gate refuses to merge) until a baseline revision names an AI module and a Gate 1 names its package; the issues get a label and a sentence saying they are not governed by the approved subject; or (B) start baseline revision v0.3 adding the AI module (platform additions under C-25, provider catalog under C-05/C-21, the module's own package and criteria), then constitution and spec revisions and a Gate 1 before any merge. Either way C-34 and C-39 need a revision if a human developer becomes a committer (C-31). Recommendation: A now, B only after the first Gate 2.

Verification: After the DEC row: grep the standing register for the Epic classification; gh pr view 272 shows the base branch or state the decision names; status.py --check passes; if B, a gate:1 row names a package commit whose tasks.md contains the AI module.

Already tracked: no

Verifier note (evidence): All cited evidence confirmed. Two precision points: C-34's single-committer rule is not yet breached on impl/first-wave because none of the epic PRs has merged (the ryantruong commits exist only on the epic-* branches); and the benchmark accepted in comment 6074987148 was run on local Ollama models, not on OpenAI, so the cloud exposure today is in configuration defaults and intent rather than in observed traffic. F-005 is a sub-point of this finding and could be folded into it.

### F-002 An ai/ pull request can reach impl/first-wave with no test run, no independent agent review and no approval by Stephen

Severity high; category verified-defect; confidence high; observed True; sources: Strategic alignment with SDD's purpose and CyberOS strategy (baseline destination, sequencing to the first Gate 2, SDD-first and kit distribution, the ai/ workstream, Spec-as-Source, adapters and evaluation)

Requirement: C-37 (independent agent review scope; who opens pull requests), C-38 (dependency audit, Semgrep), C-36/DEC-099 (approver list), DEC-097 (Write role)

Location: .github/workflows/sdd-gate.yml:29-45 (change detection pattern); .github/semgrep.yml:14,24,31,44; .github/dependabot.yml:5-6; sdd/sdd.toml [review] approvers = []; sdd/constitution.md C-37; GitHub: PR #272 check rollup; repos/cyberskill-official/cyberos/teams; collaborators

Evidence: sdd-gate.yml app job: `git diff --name-only "$base" HEAD | grep -qE '^(app/|\.github/workflows/sdd-gate\.yml$)'` else "skipped: no app/ change"; on PR #272 the rollup shows "app checks SUCCESS" and "gate SUCCESS" although the PR adds 6,116 lines of Python and a pytest suite that CI never runs. semgrep.yml includes only /app/** and (per its header) p/python for sdd/tools/; dependabot.yml covers /app and github-actions only, so ai/frontend/package-lock.json and ai/backend/uv.lock get no audit and no Dependabot (C-38's 7/30-day windows cannot be met for ai/). C-37: the independent agent review is required only when a pull request changes "app/, sdd/tools/ or .github/"; ai/ is none of these. sdd.toml: `approvers = []` with the comment "an approval by any non-author counts". GitHub: team Core has push (members zintaen, dylan-cyberskill, lucasvu-cyberskill, duc-minhpham, quoc-cuongnguyen-stack, quang-luu-cyberskill, leonjames-cyber, Justin-CyberSkill); DattruongRyan1912 is an outside collaborator with write. review-evidence on #272 fails only for want of one non-author approval.

Impact: Any one of nine accounts other than the author can approve #272 and any Write holder can merge it: a 35,000-line subsystem lands on the default branch with the required check green, no code executed in CI, no agent review and no record. The gate's green on #272 is hollow evidence; the C-37 wording was written when app/ was the only implementation directory.

Proposed resolution: Immediate (sdd/tools and .github change, agent review, Stephen's PR): make the gate fail on any changed path outside an allow-list (app/, sdd/, docs/, .github/, root files) unless sdd.toml lists the directory under [implementation]; extend the change-detection pattern and the C-37 review scope to every implementation directory (constitution text change goes into revision v0.8 under C-31; until then a DEC row states the practice). Bring DEC-099's approver list forward (set approvers = ["zintaen", "cyberskill-demo"] now, as an interim DEC) so that a peer approval cannot satisfy review-evidence. Needs a DEC row; the C-37 wording needs the v0.8 revision.

Verification: Open a throw-away PR adding one file under ai/: gate must fail (or run the new directory's checks) and review-evidence must require a listed approver; sdd/tools/test_review_evidence.py gains a case for an unlisted approver on a non-app path; gh api rulesets shows no change needed.

Already tracked: member-write-access (PRG-547) and agent-account-check (PRG-558) track the Write and identity questions; the gate and review scope gap for a directory outside app/ is not tracked anywhere

Verifier note (evidence): Citation corrections: the change-detection block is at sdd-gate.yml:31-45 (the finding says 29-45); the sdd.toml comment says "C-36 v0.6 counts any non-author approval until then" rather than the quoted "an approval by any non-author counts". The pool of possible approvers is wider than "nine accounts": GitHub lets any account with read access submit an approving review, so the read holders zohanubis, jay-157 and tuyet-kyle-minh-maker and cyberskill-demo (maintain) also satisfy review_evidence.py when the list is empty; only the merge itself needs write. Category could equally be read as spec-gap (C-37 and C-38 were written with app/ as the only implementation directory); the observed behaviour (green required check on a PR whose code CI never ran) justifies keeping verified-defect. Bringing DEC-099's list forward disagrees with that decision's timing; that part is a proposal, not evidence.

### F-022 AC-29 trace stops at Gate 1: trace_revision hard-codes deliveries as an empty placeholder and no test or item tracks the missing delivery/run traversal

Severity high; category verified-defect; confidence high; observed True; sources: Specification to tests traceability (AC-01..AC-42, REQ ids, plan section 6 verification map, spec section 13 UI states, e2e smoke scope, PRG binding rows vs test files)

Requirement: AC-29, REQ-SRC-03 (trace through task, check, run and exact delivery); plan section 6 row 29; T-PORT01-01

Location: app/supabase/migrations/0007_exports_trace_lessons.sql (trace_revision, last line of the returned object: 'deliveries', '[]'::jsonb with comment GUI-04 later wave); app/src/app/api/v1/revisions/[revisionId]/trace/route.ts:1; app/tests/exports.test.ts describe "AC-29 trace and lessons as proposals"; sdd/records/progress.md PRG-030

Evidence: grep -ln 'function trace_revision' app/supabase/migrations/*.sql returns only 0007. The function returns 'deliveries', '[]'::jsonb with the comment "GUI-04 (later wave)". The route comment reads "policy/ADR → criteria coverage → tasks → reviews/decisions/progress (AC-29)". exports.test.ts checks policy_version, adr_refs, criteria covered, decisions[0] gate 1, authorization, an uncovered criterion and a lesson; nothing about submissions, checks or runs. PRG-030 (2026-10-02) reported T-PORT01-01 complete with "deliveries placeholder for GUI-04" in prose and no pending: token; grep over progress.md, standing.md, sdd/plan/ops and docs/guide for the placeholder finds only PRG-030. GUI-04 landed 2026-10-03 (PRG-121..139) and never extended the trace. Plan row 29: "Traverse policy/ADR → criterion → task → check → run → exact delivery; stale/missing coverage blocks". AC-29 also says "stale commit, out-of-scope work ... cannot satisfy acceptance": no test or function relates a delivered output_ref to the bounded tasks or verifies the commit.

Impact: A baseline criterion marked covered by a completed task cannot be demonstrated at the first Gate 2: the only trace surface in the product never reaches a delivery, check or run, so the T-READY01-01 traversal (plan row 29) would fail or be faked by hand. The gap has been invisible for eight days because it lives in prose, not a token (the LSN-003 control).

Proposed resolution: Open a tracked item (pending:trace-deliveries) in a progress row; extend trace_revision (new migration) to list submissions with evidence_items, assessments, run manifests and Gate 2 decisions for the revision, and add a test in exports.test.ts that follows criterion to task to check to run to an accepted exact delivery and that an output not tied to the bounded tasks is shown as out of scope. No approved-subject change needed; a DEC row only if the out-of-scope rule needs a decision on what 'out-of-scope work' means.

Verification: A reviewer runs the new exports.test.ts case and reads trace_revision in the latest migration: the deliveries array carries submission ids, versions, evidence, assessments, run manifest ids and decisions; status.py shows the new token open then resolved.

Already tracked: no (PRG-030 prose only; no pending token; not in standing section 6, the closure ledger or lessons)

Verifier note (evidence): Minor nuance: the stale-commit half of AC-29 is partly enforced elsewhere (0016_deliveries_submissions.sql:129 refuses a submission whose revision digest does not match; 0006 and 0014 ERR_STALE on decisions), so 'stale commit cannot satisfy acceptance' is not wholly absent; what is absent is the traversal from criterion to delivery, check and run, and any out-of-scope relation.

### F-033 Unscoped replay() runs before authorization in 71 transition functions: a signed-in session can read another actor's recorded response (including full project exports) by request id

Severity high; category verified-defect; confidence high; observed True; sources: authorization, security and secrets; also raised as F-045, F-092

Requirement: AC-02, C-07, REQ-J01-03, REQ-SEC-03 (privileged paths still enforce domain authorization)

Location: app/supabase/migrations/0002_admission_and_membership.sql:36-38 (replay), 0006_packages_review_gate1.sql:110-112 (log_and_return), 0002:45-46 (admit_user), 0013_god_role_overrides.sql:57-60 and 93-96 (grant_god, record_override), 0007_exports_trace_lessons.sql:106-107 and 140 (export responses logged whole), 0010_connector.sql:38-42 (pairing code logged), 0020_capabilities_releases.sql:188-189; app/src/app/api/_lib.ts:6-10; app/src/db/server.ts:176-181; app/src/app/api/v1/exports/route.ts:12-17; contrast 0028_connector_hardening.sql:109-114

Evidence: replay(p_request_id) is `select response from request_log where request_id = p_request_id` with no actor or operation predicate (0002:36-38). grep counts 71 occurrences of `v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;` and each sits before the authorization check, e.g. admit_user (0002:45 replay, :46 is_org_admin), grant_god (0013:57-58), record_override (0013:95-96), record_release (0020:188-189). log_and_return stores the full response: export_task_bundle logs manifest plus files (package_revision.json, tasks.json, authorization.json, trace.json) at 0007:106-107 and export_project_archive logs the whole history at 0007:140; create_pairing_code logs the code (0010:42). actor() only requires a session (currentUserId checks the idle marker and auth.getUser, no admission or membership, server.ts:176-181), and the exports route passes the client-supplied requestId straight through and returns the replayed body as 201 (route.ts:12-17). The connector got a scoped connector_replay(request_id, op, user, job) in 0028:109-114 ("the same key replays only the same operation on the same job for the same owner") but the general replay() was never scoped. No row in decisions.md, progress.md, lessons.md or the closure ledger mentions this (grep for replay/idempotency).

Impact: Any authenticated session (admitted or not; Google consent Internal limits this to workspace accounts) that learns a request id of a past call can obtain that call's recorded response through any transition endpoint without membership: a project archive, a task bundle with revision content and trace, a live pairing code within its 10-minute window, override and release records. Request ids are client-chosen v4 UUIDs, so guessing is infeasible, but they travel in request bodies, browser devtools, logs and shared screenshots. A second effect is operation confusion: reusing an id across operations returns the other operation's response shape with a success status, and a collision silently skips the intended write.

Proposed resolution: Scope replay by request id, operation and actor as connector_replay already does: return the stored response only when operation and actor_id match, raise ERR_CONFLICT when the id exists for another actor or operation, and keep request_log's primary key. Apply in one migration that redefines replay(uuid) into replay(uuid, text, uuid) and updates the 71 call sites (or keeps the old signature and adds the two columns to the lookup). Consider not logging export files bodies (store export_id only; the export row already holds the content under RLS). A C-33 bug-path fix inside the approved subject; needs a PRG row and the schema snapshot refresh, no approved-subject revision.

Verification: New Vitest: actor A records an export with request id R; actor B (member of another project, and an unadmitted user) calls POST /api/v1/exports and POST /api/v1/admin/god/grants with R and gets 403 or 409, never A's body; actor A reusing R on a different operation gets 409. grep confirms no call site uses the unscoped form.

Already tracked: no

Verifier note (evidence): All line citations verified as given. Remark: the finding's phrase 'admitted or not' holds because replay precedes is_admitted or is_org_admin in every call site checked; the users row for an unadmitted sign-in is created by auth/callback/route.ts:12-13.

### F-042 Decision, review, contribution and revision rows have no database immutability while service_role holds UPDATE/DELETE on every table

Severity high; category implementation-drift; confidence high; observed True; sources: Data model, state model and migrations (ADR-001; architecture sections 2-3; spec sections 4-7; 35 migrations; schema snapshot; transition tests)

Requirement: C-14, C-32 (immutable), ADR-001 (append-only history of decisions), architecture.md section 2 (immutable tables have no UPDATE grants), AC-09, AC-18, AC-03 (removal never rewrites attribution)

Location: app/supabase/migrations/0011_api_role_grants.sql:8,11; 0016:235, 0017:221, 0018:259, 0020:249 and later (grant all ... to service_role); 0006_packages_review_gate1.sql:58-69 (decisions), :46-56 (reviews), :34-44 (contributions), :17-30 (package_revisions); 0001:60-72 (draft_versions), :77-83 (request_log); 0007:7-17 (exports); 0009 (coverage_units, generation_contracts, run_manifests, proofs); 0001:25-45 and 0002:7-14 and 0013:8-16 (memberships, approver_assignments, org_admins, god_holders); schema.snapshot.sql decisions block; tests/privilege-catalog.ts:13

Evidence: grep of `create trigger` over all migrations lists 17 immutability or history-guard triggers, all on tables created from 0013 onward (overrides, submissions, submission_declarations, evidence_items, assessments, findings, finding_resolutions, submission_reviews, capability_reconciliations, releases, release_items, adapter_configs, projections, adapter_migrations, handoffs, evidence_reviewer_designations); none on decisions, reviews, contributions, package_revisions, draft_versions, request_log, exports, coverage_units, generation_contracts, run_manifests, proofs, authorizations, progress_reports, objects, memberships, approver_assignments, org_admins or god_holders. The snapshot's decisions block shows RLS, two unique indexes and GRANT SELECT to authenticated and no trigger. 0011:8 `grant select, insert, update, delete on all tables in schema public to service_role` and 0011:11 the matching default privilege; grep for a revoke from service_role returns nothing. architecture.md section 2 states `immutable tables have no UPDATE grants`. The transition client runs as service_role (src/db/server.ts header). Tests assert immutability only for the trigger-bearing tables (tests/god.test.ts:102-105 overrides, deliveries.test.ts:96-98, assessments.test.ts:89-90, handoffs.test.ts:121, projections.test.ts:64-65, capabilities.test.ts:102,158); the catalog sweep covers only PUBLIC, anon and authenticated (privilege-catalog.ts:13 `type Grantee`), so service_role's write grant is outside every check.

Impact: A Gate 1 verdict, its reviewer's findings, a contribution declaration, an approved revision's content or digest, a membership or approver effective range, or a request_log response can be changed or deleted by any code path or credential holding the service key, with nothing in the database refusing it and nothing in CI noticing. The record format the first Gate 2 will rely on (history retained, decision immutable) is enforced for GUI-04 era tables but not for the Gate 1 chain the pilot's approvals already live in; a hostile reviewer comparing architecture section 2 to the schema finds the gap in minutes.

Proposed resolution: Migration 0036: `forbid_change()` triggers on decisions, reviews, contributions, draft_versions, request_log, exports, run_manifests, proofs, generation_contracts (frozen rows), coverage_units, authorizations, progress_reports and object_access_log; column-restricted guards in the style of evidence_reviewer_history_guard() for package_revisions (only status, ready_at, ready_by may change, and only draft to ready to approved/superseded), objects (only mirror_status), object_bindings (only tombstoned_at, once) and the four effective-range tables (only effective_to/revoked_by/ended_by, once). Document in the catalog comment that service_role immutability is enforced by triggers, not grants. No approved-subject change: architecture section 2 already states the rule; record as a C-33 bug path with a PRG row, or a DEC row if Stephen prefers a task.

Verification: New tests: `update decisions set verdict = 'reject'`, `delete from reviews`, `update package_revisions set content = '{}'`, `update approver_assignments set effective_from = now()` and `update contributions set human_id = ...` each reject with /immutable/ while running as the migration owner; the regenerated schema.snapshot.sql shows the triggers; staging run row names the commit.

Already tracked: no (REC-AUDIT-002 F-09 concerned EXECUTE on overrides_immutable() and is closed; nothing covers missing triggers on the Gate 1 tables)

Verifier note (evidence): Trigger count correction: 16 immutability/history-guard triggers, not 17 (the finding's own table list has 16). New supporting fact: architecture.md:26 also promises a `journal` table that chains decision-row hashes nightly, but grep 'journal' over the migrations finds no such table and sdd/plan/ops/runbook.md:20 lists the nightly hash check as an unchecked T-PLAN02-08 item, so the compensating detective control is also absent. The actual update/delete success against decisions was not executed here (read-only audit); the conclusion rests on the absence of any trigger, revoke or constraint in the migrations and snapshot.

### F-043 A C-10 GOD override at Gate 1 also stands in for the missing contribution declaration, so a revision with no accountable human can be approved

Severity high; category verified-defect; confidence high; observed True; sources: Data model, state model and migrations (ADR-001; architecture sections 2-3; spec sections 4-7; 35 migrations; schema snapshot; transition tests)

Requirement: C-09 (missing attribution blocks the affected gate), C-32 (override applies to C-10 gate conditions, not C-09), AC-09, AC-10 (missing attribution blocks), REQ-J05-04

Location: app/supabase/migrations/0006_packages_review_gate1.sql:162; 0014_gate_overrides.sql:46-74; compare 0019_gate2_overrides.sql:63-66 and 0026_gate2_evidence_conditions.sql:203-206; app/tests/gate_overrides.test.ts:56-68

Evidence: readiness_blockers() (0006:146-164) returns `no contribution declared (U-06)` as one of its blockers (line 162); mark_ready refuses while any blocker exists. gate1_approve in 0014 checks only `v_status in ('approved','superseded')` (line 49) and then `if v_status <> 'ready' and v_rule is distinct from 'C-10' then raise` (lines 53-55): with a cited C-10 override a draft revision is approved and readiness_blockers is never consulted; no separate `exists (select 1 from contributions where revision_id = p_revision)` check exists in 0014. gate2_accept by contrast checks `no accountable contributor declared (U-06, C-09); attribution is never overridden` before honouring any override (0019:63-66, kept at 0026:203-206). The only test of the C-10 path (gate_overrides.test.ts:57-68) calls declare() on line 60 before approving, so the no-contribution case is untested. status.py reports GOD role holders: none, so the path is latent today.

Impact: Once a GOD holder exists, one override of C-10 (a process rule the constitution allows overriding) also bypasses C-09 attribution, which C-32 does not list as overridable and which C-09 says blocks the gate. An approved revision would then exist with zero accountable humans, and the C-11 own-contribution check (which keys on contributions rows) would be vacuous for it. Gate 1 and Gate 2 enforce the same rule differently.

Proposed resolution: In gate1_approve (migration 0036) add, before the override is honoured, `if not exists (select 1 from contributions where revision_id = p_revision) then raise ERR_UNPROCESSABLE: no contribution declared (U-06, C-09); attribution is never overridden`, mirroring 0019:64-66; keep the other readiness blockers overridable. No approved-subject change (C-09 and C-32 already say this). C-33 bug path.

Verification: Test in gate_overrides.test.ts: a draft revision with no declare() call, a recorded C-10 override on its digest, approve rejects with /attribution is never overridden/; the existing test (with a contribution) still approves. Staging run row names the commit.

Already tracked: no

Verifier note (evidence): One nuance for the fix: mark_ready consults readiness_blockers, so a revision that reached status ready already had a contribution; the exposed path is only draft + cited C-10 override, which is the path the test exercises. The proposed guard mirroring 0019:64-66 closes it without touching the approved subject.

### F-052 Attachment stage and bind path (spec section 7 steps 1-2) has no route, function or screen; AC-15 attachments cannot be attached through the product

Severity high; category implementation-drift; confidence high; observed True; sources: API surface, UI behaviour and accessibility; also raised as F-044

Requirement: AC-15, REQ-J05-01, spec section 7 steps 1-2, architecture section 4 steps 1-2, T-GUI04-01 ("staged->bound attachments"), T-PLAN01-03

Location: app/src/app/api/v1 (no objects intent/bind route; only objects/[sha]/access/route.ts), app/supabase/migrations/0003_objects_and_read_paths.sql:6-49 (tables objects, object_bindings; only authorize_object_access), app/supabase/migrations/0016_deliveries_submissions.sql:160-161, app/src/app/projects/[projectId]/packages/[packageId]/deliveries/new/SubmitForm.tsx:282, sdd/records/progress.md PRG-121, sdd/tasks/tasks.md:123

Evidence: grep -n -i 'function.*(stage|upload|bind_object|bind_attachment|register_object)' over all migrations returned nothing; grep -rn -i 'upload|stage' app/src returned only the coverage page heading. Migration 0016 line 161 raises 'ERR_UNPROCESSABLE: attachment % is not bound to this project (upload and bind it first)', yet nothing in the app uploads or binds; tests seed objects by raw SQL (app/tests/readpaths.test.ts:17-19 'insert into objects ...', 'insert into object_bindings ...'). SubmitForm.tsx:282 offers a free-text 'attachment SHA-256' input only. architecture.md section 4 steps 1-2 specify an upload intent with signed upload URL and a server-side bind that inserts objects. tasks.md:123 T-GUI04-01 names 'staged->bound attachments'; PRG-121 reports it complete with no deviation naming the missing stage/bind step. Not in the status tool's 44 open items; the related token signed-url-real-bucket (PRG-094) covers retrieval only.

Impact: A member cannot submit a protected attachment as evidence from the GUI; any Gate 2 criterion whose evidence is a file (test report, screenshot) cannot be bound, and AC-15 'protected attachments' and the section 7 lifecycle (stage, bind, review, retrieve) are testable only from the retrieve step onward. A hostile Gate 2 reviewer would find a reported-complete task whose named scope is not delivered.

Proposed resolution: Open an item (owner implementer, due before the first Gate 2 candidate) with two options for Stephen: (A) implement POST /api/v1/projects/:id/objects (intent: sha256, size, mime -> signed upload URL) and POST /api/v1/objects/:sha/bind (verify length and digest, insert objects and object_bindings, copy-on-bind) plus a file picker on the result form; or (B) record in a task row a deviation that attachments stay out of the first Gate 2 scope and amend the SQL message. Either needs no approved-subject revision (architecture already states the design) but (B) needs a DEC row because AC-15 scope changes.

Verification: Route tests: intent refused for non-member (403) and oversize (422); bind refused when digest mismatches; after bind, submit_delivery accepts the sha and object access returns a URL. E2E j05 attaches a small file and the delivery page shows its digest. Or, for (B), a DEC row and a task row deviation line, and the SQL message no longer says 'upload and bind it first'.

Already tracked: no (signed-url-real-bucket PRG-094 tracks the retrieval signer only)

Verifier note (evidence): Citation correction: SubmitForm.tsx is 68 lines; the free-text attachment input is at line 58 with its header at line 51, not line 282. New versus the records: T-PLAN01-03 has no progress row, so the design task that the stage/bind step depends on is itself unreported; the task table still says 'proposed in architecture.md section 4'.

### F-053 S has no GUI for J-01 administration: admit, create project, appoint approver, designate evidence reviewer, add/remove members, GOD grants, AI pause are API-only; the resume view's admission item links nowhere

Severity high; category implementation-drift; confidence high; observed True; sources: API surface, UI behaviour and accessibility

Requirement: REQ-J01-02, REQ-J01-04 ("Every item links to its record"), AC-36, AC-03, AC-01 (whole GUI loop); DEC-073 (S designates the evidence reviewer)

Location: app/src/app (grep of /api/v1 paths referenced from *.tsx: none of admin/users, admin/god/*, projects POST, projects/:id/approver, projects/:id/evidence-reviewer, projects/:id/members, projects/:id/ai-pause), app/supabase/migrations/0018_gate2.sql:242 (admission item built without 'href'), app/src/app/page.tsx:11 (renders plain text when href is absent), app/src/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/page.tsx:56

Evidence: grep -rhoE '/api/v1/...' app/src/app --include='*.tsx' lists 43 paths; none of the administrative routes appear. resume_view (0018:242) builds the admission item with kind, label and at only, no href, while every other item kind carries one; page.tsx:11 renders '{w.href ? <Link ...> : w.label}'. The delivery page (line 56) says 'nobody can record assessments until S designates one' and no screen offers that action. e2e/j01.smoke.spec.ts creates the project and membership through the harness, not the GUI, and only asserts the admission text is visible. PRG-011 (T-GUI01-02) lists routes and tests only. Open item org-policy-settings-surface (PRG-032 via PRG-094) covers 'S edits of organization policy and A denials' only.

Impact: The first Gate 2 cannot show AC-01's 'two admitted members complete the whole GUI loop' because admission, project creation and approver appointment happen by curl or SQL; AC-36's 'each linking to its record' is not met for the one item kind S sees; the evidence-reviewer designation that unblocks every assessment has no screen.

Proposed resolution: Open an item (owner implementer, due with the first Gate 2 candidate): an Admission section on the home page with an Admit button per pending user (POST /api/v1/admin/users), a Create project form, and on the project home an approver/evidence-reviewer appointment and member add/remove panel for S and A; give the admission item an href to that section. Alternatively a DEC row stating that first-wave administration is API-only and amending the org-admin guide. No approved-subject revision is needed for the GUI; the AC-36 link clause is met by adding href.

Verification: Resume view test asserts every item, including kind 'admission', has an href; j01 smoke admits the pending user through the GUI and the user then sees 'No projects assigned.' without the not-admitted text; screenshot of the admission panel in the evidence directory.

Already tracked: partly: org-policy-settings-surface (PRG-032/094) tracks policy edits only; admission, project creation, approver and evidence-reviewer designation and the missing href are new

Verifier note (evidence): Citation corrections: the Admission heading in page.tsx is at line 35 (ItemList at 10-11), and the delivery-page sentence is at line 55. One counter-reading to record: tasks.md:95 T-GUI01-02's deciding check is the AC-03 role matrix including direct requests, which the API meets, so the implementer can argue the task is complete; the gap is against AC-36 and REQ-J01-04 (explicit, P) and against AC-01/J-01 by reading. The resume-view item has no record page to link to, so option (A) or a DEC under (B) is needed either way.

### F-063 Nine non-Stephen accounts hold push while DEC-097 says no member gets Write before the v0.8 code-owner rule; each can merge unreviewed by editing the workflow that judges it

Severity high; category implementation-drift; confidence high; observed True; sources: SDD tooling, CI workflows and the kit as control mechanisms; also raised as F-003, F-117

Requirement: C-37 (no bypass; every other author needs a non-author approval), DEC-097 item (4), standing §6 member-write-access, standing §7, ADR-007 Decision 4

Location: gh api repos/cyberskill-official/cyberos/collaborators; gh api repos/cyberskill-official/cyberos/rulesets/24409527; sdd/records/decisions.md:117 (DEC-097); sdd/records/standing.md:66, :124, :128; .github/workflows/review-evidence.yml:5-6; .github/workflows/sdd-gate.yml:13-16

Evidence: Collaborators read back 2026-10-11: zintaen admin, DattruongRyan1912 write, dylan-cyberskill write, lucasvu-cyberskill write, duc-minhpham admin, quoc-cuongnguyen-stack write, quang-luu-cyberskill admin, leonjames-cyber write, cyberskill-demo maintain, Justin-CyberSkill write (push=true for all ten); zohanubis, jay-157, tuyet-kyle-minh-maker read. Ruleset protect-impl-first-wave: "required_approving_review_count":0, "require_code_owner_review":false, "bypass_actors":[], required checks gate and review-evidence from integration 15368 (GitHub Actions). DEC-097 (decisions.md:117): "the ruleset accepts any GitHub Actions check named review-evidence, and the workflow file runs from the pull request, so anyone who can push a branch can make that check pass in their own pull request and merge without an approval" and "(4) until the code-owner rule is active and read back, new members get Read or Triage, never Write". standing.md:124: "No member gets the Write role until the code-owner rule of revision v0.8 is active and read back; Read or Triage until then". review-evidence.yml:5-6: "A pull request cannot change the rule that judges it, short of editing this workflow itself (protect /.github/ with CODEOWNERS)". sdd-gate.yml runs on pull_request with its own file (lines 13-16), so a pull request can also rewrite the gate. With review.approvers = [] (sdd.toml:115) any of the twelve other accounts, including the three read-only ones, can also give the approval that passes review-evidence legitimately.

Impact: The accepted interim risk of DEC-097 rests on a condition that is not met: nine accounts outside Stephen and Demo can today merge a change into impl/first-wave (records, approved subject, tools, workflows) with no human approval and no bypass logged, by editing .github/workflows/*.yml in the same pull request. Closure ledger row REC-AUDIT-002 F-02 ("resolved ... residual workflow gap closes with revision v0.8") and LSN-008 ("yes, ruleset read back") overstate the control. One of these accounts is actively opening pull requests (#272, #277, #284, #286) that the records do not mention.

Proposed resolution: Stephen decides now, not at v0.8: either (a) set every account other than zintaen and cyberskill-demo to Triage or Read until the code-owner rule exists, recorded with a read-back row, or (b) record a DEC that names the Write holders as accepted and turns on the native required approval (DEC-097 option A, which the approved ADR-007 Decision 4 forbids and therefore needs the v0.8 revision under C-13), or (c) restrict workflow edits now by a CODEOWNERS rule on /.github/ with require_code_owner_review on and CODEOWNERS narrowed to /.github/ (also a departure from ADR-007 Decision 4, so it needs a DEC row stating the exception until v0.8). Whichever is chosen, correct standing §6 member-write-access, the closure ledger F-02 row (dated note) and LSN-008's control text.

Verification: gh api repos/cyberskill-official/cyberos/collaborators --jq '.[]|select(.permissions.push)|.login' lists only zintaen and cyberskill-demo (or the admins Stephen names in the DEC); or gh api repos/cyberskill-official/cyberos/rulesets/24409527 shows required_approving_review_count >= 1 or require_code_owner_review true, cited in a PRG row.

Already tracked: DEC-097 / spec-debt-DEC-097 and member-write-access track the decision to defer code-owner review to v0.8; what is new is that the interim condition (no Write role) is not in force: ten push accounts exist, and the closure ledger marks F-02 resolved.

Verifier note (evidence): Count correction: accounts outside Stephen and Demo with push are eight, not nine (the title's 'nine non-Stephen' includes Demo; the impact sentence 'nine accounts outside Stephen and Demo' is off by one). DEC-097 item (4) is worded for new members; whether these Write grants predate 2026-10-07 is not examined, but standing section 6 and 7 state the condition as a standing state, so the finding's reading holds either way. The closure ledger F-02 row does mention the residual gap; what it overstates is that the interim condition is met.

### F-064 A change under ai/ reaches impl/first-wave with no typecheck, lint, test or Semgrep: the gate scans only app/ and sdd/tools, and the app job skips unless app/ changed

Severity high; category strategic-concern; confidence high; observed True; sources: SDD tooling, CI workflows and the kit as control mechanisms; also raised as F-036, F-123

Requirement: C-15 (reported complete only after verification), AC-37..AC-40 scope of SDD-SEC-01 and SDD-QUAL-01 (T-QUAL01-01 Semgrep and ESLint), DEC-071, REC-AUDIT-002 F-03 ("resolved")

Location: .github/workflows/sdd-gate.yml:42, :55, :223-225, :229-237; gh pr view 272 (checks); git ls-tree origin/epic-1-memory-fabric -- ai

Evidence: sdd-gate.yml:42: `if git diff --name-only "$base" HEAD | grep -qE '^(app/|\.github/workflows/sdd-gate\.yml$)'` sets app=true, else "skipped: no app/ change"; line 55 runs `npm run typecheck && npm test` only then. Line 225 ESLint: `working-directory: app`. Lines 235-237 Semgrep: `--config p/python app sdd/tools` (no other path). PR #272 read back: gate SUCCESS, app checks SUCCESS (skipped), review-evidence FAILURE; files under one top-level directory, ai; the branch holds 54 .py files, ai/backend/Dockerfile and ai/backend/pyproject.toml; `git diff --stat <merge-base> origin/epic-1-memory-fabric -- . ':!ai'` is empty. AGENTS.md says the gate "runs app checks, the records check, a dependency audit and a secret scan on every push and pull request". grep of progress.md, decisions.md and standing.md for DattruongRyan, #272, #277, #284, #286 or epic-1-memory: 0 matches.

Impact: 6116 lines of Python, a Dockerfile and a dependency lock would merge with only the secret scan having read them: no dependency audit (npm audit reads app/package-lock.json only), no SAST, no tests, no lint. The closure ledger's "F-03 secret and dependency protection: resolved" holds for app/ only. If ai/ is meant to be part of the product, it bypasses the SDD lifecycle (no task, no gate scope); if it is not, the gate still lets it into the governed branch.

Proposed resolution: Two decisions for Stephen, recorded as DEC rows: whether ai/ belongs in this repository at all before a Gate 1 names it (the records are silent); and, if any non-app/ code may live here, extend the gate: trigger the implementation job on a path list that includes it, run its own test and lint commands, run Semgrep p/python over it, and audit its lock file (pip-audit or equivalent). Until then, a pending: item naming #272 and its stack, with owner and due.

Verification: On the head of #272, `gh run view` of the gate shows a Semgrep step whose command lists ai (or the path list in sdd-gate.yml), a test step for ai/ with a non-zero test count, and an audit step over ai/backend's lock file; or a DEC row stating ai/ is refused in this repository and the pull requests closed.

Already tracked: no (the ai/ pull requests and the gate's scope relative to them appear in no record; spec-debt-DEC-096 concerns which changes need an agent review, not scan scope)

Verifier note (evidence): I did not run git ls-tree on origin/epic-1-memory-fabric or count .py files; the 54-file and Dockerfile details are taken from the finding and the lead's facts, not re-observed. The 70-file, ai-only composition and the check results were re-observed.

### F-076 The first Gate 2 has no candidate commit, no environment, no date and sits outside the ordered work; nine blockers each need a named decision

Severity high; category strategic-concern; confidence high; observed True; sources: Operational readiness and the path to the first Gate 2; also raised as F-004

Requirement: T-READY01-01 (tasks section 14), tasks section 15 'First Gate 2', AC-01, AC-02, AC-08, AC-41, AC-42, C-10, C-11, C-35, C-36; DEC-101

Location: sdd/tasks/tasks.md:166-172,180; sdd/plan/ops/environment.md:43; sdd/records/audit-closure-2026-10-08.md:106-116; sdd/records/gate2-dry-run.md:55-60,71-72,74-76; status.py open items (preview-environment 5d, two-member-loop 8d, F-01 9d, spec-debt-DEC-093/094/096/097, signed-url-real-bucket 7d); DEC-101

Evidence: environment.md:43 'Projects | production + previews — pending'; standing.md section 6 preview-environment: 'Vercel projects are still pending and no decision authorizes a preview deployment'; status.py: T-READY01-01, -02, -03 'not started (no progress row)', T-SOURCE01-03/-04 and T-PORT01-03 not started; grep for 'Vercel project' and 'first Gate 2' in progress.md after PRG-560 returns nothing; audit-closure section 5 lists preview-environment under 'Not SDD, kept on their own dates' with no date; DEC-101 puts the kit and audit closure ahead of everything else, and the last sessions (PRG-701..742) were kit work. gate2-dry-run.md section 4: evidence review 'missing', C-11 review 'missing', generated scope 'missing', governing-revision 'open question for the approver'; section 6 'Not yet written'. grep for DR-03, DR-04 or 'governing revision' in progress.md returns no token. status.py section 9e: a gate verdict row fails while any spec-debt token is open; four are open. F-01 (is T-PORT01-03 in the wave) open since PRG-006 while tasks.md:168 makes T-READY01-01 depend on 'all GUI/PORT/ADAPT/AI-PORT tasks'.

Impact: Nothing on the path to acceptance can start: no isolated environment to exercise the integrated candidate in, no delivered commit to write a manifest for, a status-tool rule that refuses any Gate 2 row until revision v0.8 passes Gate 1, and two approver questions from the dry run that are not even tracked. Every app task stays 'reported complete' indefinitely, which is the state REC-AUDIT-002 F-01 warned about.

Proposed resolution: One analyst session asks Stephen the blockers as separate questions with options (DEC-104): (1) preview-environment: authorize creation of the Vercel project(s) and a preview deployment bound to the staging branch, naming the environment values it may hold and the Auth redirect URLs to add (DEC row; spend within DEC-017/DEC-024); (2) F-01: is T-PORT01-03 in the first Gate 2 scope (DEC row; if no, the scope token of the Gate 2 excludes it); (3) sequence revision v0.8's Gate 1 before the Gate 2 (resolves the four spec-debt tokens) and record agent-account-check or its deferral (DEC-098); (4) the governing revision that judges deliveries built before v0.4 and the AC-42 statement (inventory version or not applicable) as two tokens, gate2-governing-revision and gate2-generated-scope, owner Stephen (A); (5) review-channel (where C-36 content lives) before Demo's first evidence review; (6) two-member-loop and signed-url-real-bucket scheduled as the candidate's exercise. Then an implementer session names the delivered commit, writes gate2-<package>-delivery.md, and stores a fresh CI report, a staging-mode remote run and a staging-mode Playwright run for that exact commit. No approved-subject change is needed except revision v0.8 (already drafted).

Verification: status.py shows T-READY01-01 'in progress' with a PRG row naming the delivery manifest path and the preview URL; sdd/records/gate2-<package>-delivery.md exists with its digest; the four spec-debt tokens resolved at the v0.8 Gate 1 row; the two new tokens appear in the open-items list or are resolved; F-01 resolved.

Already tracked: preview-environment (PRG-399), two-member-loop (PRG-062), F-01 (PRG-006), spec-debt-DEC-093/094/096/097, review-channel (PRG-586), signed-url-real-bucket (PRG-094) are tracked individually; what is new: they are not linked as the Gate 2 critical path, no date or session is planned for any of them, the dry run's DR-03 and governing-revision questions are untokenized, and F-01 silently decides the Gate 2 scope.

Verifier note (evidence): Correction: F-01 does not decide the scope silently. standing.md:36 records that T-PORT01-03 is 'Not named by any gate ... unless F-01 is answered otherwise' and that 'Work proceeded on no' (PRG-042, standing:113). The real gap is that this conflicts with tasks.md:168's dependency on 'all ... PORT tasks', which still needs an approver decision. New relative to the records: the Gate 2 critical path is not linked, no session or date is set, and DR-03 and the governing-revision question have no tokens.

### F-077 Three staging reports after the custody rule (0031, 0032-0033, 0034-0035 runs) were kept only on Stephen's Mac and never archived; the same file overwrites each time

Severity high; category implementation-drift; confidence high; observed True; sources: Operational readiness and the path to the first Gate 2

Requirement: plan section 3.1a 'Staging reports' (approved subject at 8b8f8de8/3c9db733), ADR-007 section 8, LSN-013, C-17

Location: sdd/plan/plan.md:57; sdd/records/evidence/ci/MANIFEST.md:50-58 (three staging rows, latest 9f2b8f97 at schema 0027); sdd/records/progress.md:392 (PRG-374), :488 (PRG-470), :529 (PRG-511); sdd/records/lessons.md:28 (LSN-013); sdd/tools/archive_evidence.py:16

Evidence: plan.md:57: 'Each remote-mode run on the staging branch keeps its report under sdd/records/evidence/staging/<commit>/ with SHA-256 and a manifest row'. MANIFEST.md staging table has exactly three rows (ba367ddb, PRG-051, 9f2b8f97), and the staging directory has three entries. PRG-374: 'tests/reports/vitest.json SHA-256 027f3793... (kept on the Mac)'; PRG-470: 'SHA-256 52e3cbc6... (kept on the Mac, not st[ored]'; PRG-511: 'SHA-256 dda78612... (kept on the Mac, not stored under sdd/records/evidence)'. grep 52e3cbc6 MANIFEST.md returns 0. archive_evidence.py:16 documents 'archive --kind staging --commit ... --report ...', so the tool existed at every run. LSN-013 control column: 'no'. All three runs wrote the same path tests/reports/vitest.json, so at most the last file still exists.

Impact: The staging evidence for migrations 0028-0035, which are on main, exists as counts and digests in rows but not as bytes in custody; this is the exact failure mode LSN-013 recorded for PRG-085..162 and the dry run's DR-04 warned about. A Gate 2 of the integrated candidate cannot cite these runs by stored digest, and the main pushes under DEC-066 (PRG-378, PRG-474, PRG-514) rest on evidence that may already be gone.

Proposed resolution: If tests/reports/vitest.json on the Mac still hashes to dda78612..., archive it now with archive_evidence.py archive --kind staging --commit 7a3cdf25... --progress PRG-511; record the 0031 and 0032-0033 reports as lost (C-17) in a PRG row rather than reconstructing them. Add to AGENTS.md's staging-check convention (and to LSN-013's control) that the archive command runs in the same Remote Control session before the row is written, and let status.py --check fail a staging-check row whose report-sha256 is not stored (the CI rule already does this for cited digests; the staging rows cite 'SHA-256' in prose and so escape it). Pull LSN-013's due date forward from 2026-11-30 to the next staging run. No approved-subject change.

Verification: archive_evidence.py verify lists a staging row for 7a3cdf25 (or a PRG row states the three reports lost); status.py --check fails on a fixture staging row that names a digest not stored; LSN-013 row shows the control present.

Already tracked: LSN-013 (control 'no', due 2026-11-30) and the closure ledger section 4; new here: three further reports were left out after the lesson was recorded and after the tool shipped, the overwrite makes two of them unrecoverable now, and the staging rows cite digests in a form the records check does not enforce.

Verifier note (evidence): There are four runs, not three. PRG-356 (progress.md:374, staging check of 0028-0030 on f602b0a8, SHA-256 461824ba...) is also 'kept on the Mac, not stored', which brings 0028-0030 into scope. 'At most the last file still exists' is inferred from the shared path tests/reports/vitest.json, not observed. The Mac's file was not examined.

### F-005 Decisions Stephen made in GitHub issue comments on the ai/ work (a cloud AI exception, a gate change, a benchmark acceptance, a dataset date) are absent from the decision log

Severity medium; category records-inconsistency; confidence high; observed True; sources: Strategic alignment with SDD's purpose and CyberOS strategy (baseline destination, sequencing to the first Gate 2, SDD-first and kit distribution, the ai/ workstream, Spec-as-Source, adapters and evaluation)

Requirement: C-14 (every decision records actor, time, verdict, subject); C-05/C-21 (AI catalog and provider assessment are Stephen's recorded decisions); AGENTS.md "Nothing in this repository is implemented ... unless the decision log says so"; LSN-023

Location: GitHub issue #266 comments 6042481303 (2026-10-07T16:43Z), 6045606127 (2026-10-07T19:49Z), 6074987148 (2026-10-09T05:35Z); sdd/records/decisions.md DEC-022 (already "Supabase project created"); standing section 7

Evidence: Comment 6042481303 by zintaen: "Anh sẽ trực tiếp soạn và merge DEC-022 để tạo ngoại lệ cho phép phân hệ ai/ sử dụng Cloud AI Services (OpenAI, Langfuse)" (he will draft and merge a DEC-022 to create an exception allowing ai/ to use cloud AI services), "anh sẽ update file sdd-gate.yml để chấp nhận ai/backend/ ai/frontend", "Golden Dataset anh và team PO sẽ chốt và gửi em trước 26/10". DEC-022 in decisions.md is the Supabase project creation row of 2026-10-01; no later row records a cloud AI exception; sdd-gate.yml still matches only app/. Comment 6074987148: "chưa triển khai Cloud nên mình có thể chấp nhận kết quả benchmark đó" (accepts a benchmark measured on the developer's machine). Standing section 7: "enable any inference profile" is prohibited without a new DEC row; OpenAI and Langfuse are not in any recorded catalog (C-05).

Impact: The repository's single source of authority (the decision log) is silent on an exception that, if granted, bypasses C-21 (provider retention and training assessed before use), C-23 (no cloud reroute) and the AC-06 evaluation rule; the developer is waiting on a DEC that cannot carry the id named. A reviewer comparing GitHub with the records (LSN-023) finds decisions taken outside the log by the approver.

Proposed resolution: An analyst session records what was said, as reported by its source and marked as such, in one DEC row that either grants a bounded exception (scope ai/, mock data only, no CyberSkill content to OpenAI or Langfuse until a C-21 assessment is recorded, no profile enabled in the GUI) or withholds it, and reflects it in standing section 3; the issue gets a comment pointing at the row. Needs a DEC row; no approved-file change unless the exception is to govern CyberOS content, which is a C-21 matter for a revision.

Verification: decisions.md has a row citing comment ids 6042481303 and 6074987148 with the quoted words; standing section 3 reflects it; status.py --check passes.

Already tracked: no

Verifier note (evidence): This is the records half of F-001 and could be folded into it. Precision: comment 6042481303 also says API keys will not be used during implementation (local models through LM Studio or Ollama), so the comment itself defers the cloud exception rather than enabling it; the gap is that neither the intent nor the deferral is in the log, and the id named (DEC-022) is already taken.

### F-006 The SDD kit has become a distributable product (private releases, licence, monetization, read-only viewer, pilot) with no specification, criteria, Gate 1 or Gate 2, because sdd/tools is classified as a living annex

Severity medium; category spec-gap; confidence medium; observed True; sources: Strategic alignment with SDD's purpose and CyberOS strategy (baseline destination, sequencing to the first Gate 2, SDD-first and kit distribution, the ai/ workstream, Spec-as-Source, adapters and evaluation)

Requirement: baseline section 1 ("A static demonstration, source editor or CLI-only milestone does not meet that outcome"; product changes by revision), section 9 (no kit package), REQ-SCOPE-04 ("unspecified additional CyberOS modules"); constitution preamble ("Nothing here adds a product requirement that the accepted baseline does not already contain"); C-13, C-27; DEC-101, DEC-102, DEC-103, DEC-105, DEC-107, DEC-108, DEC-115

Location: sdd/records/decisions.md:121-135; sdd/sdd.toml [living] paths; AGENTS.md conventions ("Living records and annexes ... sdd/tools/**"); git log --since=2026-10-03 --no-merges --name-only (sdd/tools 276 commits); sdd/records/audit-closure-2026-10-08.md section 5; docs/guide/kit.md section 12

Evidence: DEC-101: "SDD is one CyberOS module, and every CyberOS module is built to be exposed through CyberOS distribution channels (API, CLI, MCP and others)"; DEC-103: "CyberOS is not open source and we can monetize our modules in the future"; DEC-105/107/108: OCI artifact on ghcr.io, signed releases, installer, pins; DEC-115: gam adopts it. The kit's work is tracked by slugs (kit-install, kit-viewer, kit-channel-setup, impl-root) in implementer sessions "per DEC-041", never by a T-id, and its acceptance evidence is agent reviews, which C-37 defines as "evidence, never an approval". The baseline's section 8 says files and a prompt always suffice (a constraint), but names no distribution channel strategy and no kit product; baseline section 1: "Baseline acceptance confirms selected product requirements/lifecycle/scope" and changes go through revision (D-008). Releases 0.1.0..0.1.2 are published (PRG-714, PRG-722, PRG-726) and gam holds a token for them (PRG-729).

Impact: The thing CyberOS is now distributing first has no acceptance criteria and no human gate; the kit-docs audit (REC-KIT-DOCS-001) found nine code defects in a shipped release by testing against fake projects, which is what deciding checks would have caught earlier. The strategic statement in DEC-101 (API, CLI, MCP channels for every module) is product direction that lives only in a decision row, not in the governing baseline, so a later reader cannot tell whether the GUI-first destination still governs or has been supplemented.

Proposed resolution: Stephen chooses: (A) record in standing section 3 that the kit is process tooling under REC-AUDIT-002 F-13 with no product claim, that its first-party use (gam) is a pilot of the method, and that any outside-organization distribution (DEC-103 customers) waits for a baseline revision; or (B) start a baseline revision v0.3 that adds the distribution strategy of DEC-101 and a package SDD-KIT-01 with criteria (install and verify, pin and signature, read-only view, update path, licence), followed by spec/plan/tasks revision and a Gate 1, so that kit releases get deciding checks and a Gate 2. Either needs a DEC row; B needs C-13 revisions. Recommendation: A now with a dated trigger for B (first outside customer).

Verification: standing section 3 carries the chosen classification; if B, tasks.md in a new Gate 1 package contains SDD-KIT-01 and the task board shows it; kit releases after that cite a stored report and a T-id.

Already tracked: kit-licence (PRG-582) and README-licence (PRG-001, "undefined") are open; the governance gap of the kit as a product is not tracked

Verifier note (evidence): The finding's option A largely restates the current classification (process tooling under F-13, living annex), so the decision Stephen is asked for is narrower than the finding suggests: whether outside distribution (DEC-103) and gam's pilot need criteria and a gate before the first customer. Evidence that the kit's releases cite no T-id and no stored report is confirmed by PRG-714/722/726 citing slugs and agent reviews only.

### F-008 Spec-as-Source is stalled: the proof slice (T-SOURCE01-03/04) has no progress row, no owner or date, and no defined generator route, although the baseline requires it before pilot use and tasks section 15 puts it before READY-01

Severity medium; category strategic-concern; confidence high; observed True; sources: Strategic alignment with SDD's purpose and CyberOS strategy (baseline destination, sequencing to the first Gate 2, SDD-first and kit distribution, the ai/ workstream, Spec-as-Source, adapters and evaluation)

Requirement: C-03; baseline section 5; REQ-SRC-04, REQ-SRC-05; AC-32, AC-33; T-SOURCE01-03, T-SOURCE01-04; plan section 5 and section 7; architecture section 8; tasks section 15

Location: python3 sdd/tools/status.py task board section 13; sdd/records/progress.md PRG-041, PRG-178 (last SOURCE01 rows, 2026-10-02 and 2026-10-04); app/generation/gen-draft-v1.md:1-6 ("status: draft recipe (F-04)"); sdd/plan/architecture.md:106-118; sdd/records/standing.md:126-128 (section 7: "enable any inference profile" prohibited)

Evidence: Task board: T-SOURCE01-01 reported complete (PRG-178), T-SOURCE01-02 reported complete (PRG-041), T-SOURCE01-03 and -04 "not started (no progress row)"; no open item names them, so no owner or due point exists for them (the open-items rule applies only to opened slugs). architecture section 8: "profile bounds = any eligible local profile (DEC-021)" and exit conditions include "a handoff between two available local agents/models within bounds"; standing section 7 prohibits enabling any inference profile before evaluation, and P03-2/6/7 are undecided, so no local profile is eligible. The app was built by Claude Code (C-39), which is a coding agent, not an inference profile; gen-draft-v1.md says "any agent or local model within the approved profile bounds may execute it". Tasks section 15: "SOURCE-01 proof → READY-01 candidate and Gate 2". plan section 7: "proof-slice definition inside the first Gate 1 package that governs dependent work" (approved at DEC-039).

Impact: C-03's staged destination has its first demonstration undated and routed through a generator that cannot yet exist (an eligible local profile), while the only generator that has produced the slice (Claude Code in cloud sessions with memory, rules, skills and MCP tools) is exactly what REQ-SRC-05's isolation excludes unless declared. Gate 2 of the GUI can proceed without the proof (T-READY01-03 gates live use, not the verdict), but the baseline's "before pilot use" is then the SETUP-01 blocker, and the whole product keeps the "not Spec-as-Source" label with no plan to change it.

Proposed resolution: Open a tracked item (owner Claude analyst with Stephen, due before T-READY01-01) that names the proof's generator route: Claude Code as the coding agent of C-39 under a declared isolation procedure (fresh clone, no memory, rules, skills or MCP; captured and hashed), with the handoff to a second allowed agent (Codex or Cursor, DEC-041) rather than a local profile; if that differs from architecture section 8's "any eligible local profile", record it as spec-debt for the next revision (C-33 gap path). Then schedule T-SOURCE01-03 with its deciding checks frozen in a generation_contracts row (T-SOURCE01-02 provides the mechanism). Needs a DEC row for the route and probably a C-13 revision of architecture section 8.

Verification: status.py open items show the new slug with owner and due; a progress row task:T-SOURCE01-03 cites a generation contract digest and an isolation observation; the next revision's change list names architecture section 8.

Already tracked: no (F-04 was resolved by authoring the recipe, PRG-041; nothing tracks the proof run)

Verifier note (evidence): Mark the 'no eligible local profile exists' statement as inference (observed=false): it follows from standing section 7 and open P03-2/6/7, no record states ineligibility. The proof blocks live use via T-READY01-03, not the Gate 2 verdict, as the finding already says.

### F-013 Closure ledger marks REC-AUDIT-002 F-04 and F-02 resolved although the conditions REC-AUDIT-003 named still hold at HEAD

Severity medium; category records-inconsistency; confidence high; observed True; sources: Integrity and consistency of the records and the audit trail

Requirement: DEC-101 (a finding is resolved only with evidence); REC-AUDIT-003 section 3 and section 4; LSN-001

Location: sdd/records/audit-closure-2026-10-08.md section 2 rows F-02 and F-04; sdd/records/audit-2026-10-05-reaudit.md section 3; sdd/tools/status.py:578; sdd/records/decisions.md:117 (DEC-097); sdd/records/progress.md:719 (PRG-701)

Evidence: REC-AUDIT-003 section 3: "F-04 - partly (binding checks that a commit exists, not what it contains or that its checks ran)". status.py:578: known = set(git log --all --format= --name-only) | set(git ls-files), i.e. a files: path passes when it ever existed in any commit on any ref, not when the bound commit contains it. The ledger row F-04: "resolved | commit: binding enforced; stored-report rule bound to the checked commit's history (PR #265); 54/54 completions bound". Ledger row F-02: "resolved | pull request required, gate and review-evidence required, no bypass actor (PRG-546) ... residual workflow gap closes with revision v0.8 (DEC-097)" while DEC-097 itself records: "anyone who can push a branch can make that check pass in their own pull request and merge without an approval"; PRG-701 (2026-10-10) added H-1: "a writer's workflow can approve a pull request as github-actions[bot], which review-evidence counts" (fixed in PR #281 after the ledger). The ledger's own section 3 uses "resolved, one residual" for the smaller-drift row, so the vocabulary existed.

Impact: The ledger is the DEC-101 instrument; a reader takes F-02 and F-04 as closed when REC-AUDIT-003's objection to F-04 is true at HEAD and F-02's gap is open by DEC-097's own words until revision v0.8. REC-AUDIT-003 section 4 warned exactly against closing on form.

Proposed resolution: Append dated notes under both rows reclassifying F-04 as partly (until status.py checks each files: path against the bound commit, e.g. git cat-file -e <commit>:<path>, with a seeded test) and F-02 as partly (until v0.8's code-owner rule is active and read back, PRG-701 H-1 noted). No approved-subject change; a dated ledger note suffices.

Verification: Read the two rows back; for F-04, a test in sdd/tools/test_status.py that seeds a files: path present in an older commit but absent from the bound commit and expects a failure.

Already tracked: no (spec-debt-DEC-097 tracks the v0.8 text, not the ledger classification; LSN-001 is closed)

Verifier note (evidence): One nuance: status.py:694 (holds(bound_commit, report_commit) via merge-base --is-ancestor) is the PR #265 stored-report rule the ledger cites, which does partly answer the reaudit's 'that its checks ran' half; only the 'what it contains' half is unaddressed, so the F-04 row is 'partly' on that half, not wholly unsupported. The F-02 row already states the residual in its own text, so for F-02 only the status word is inconsistent; PRG-701 H-1 (2026-10-10, after the ledger) is new information the ledger does not carry. Whether the same conversation wrote the decision rows is irrelevant here; the claim rests on observed code and record text.

### F-014 The closure ledger has had no dated note since it was written although at least eight of its rows changed state, and one of its verified premises is now false

Severity medium; category records-inconsistency; confidence high; observed True; sources: Integrity and consistency of the records and the audit trail

Requirement: DEC-101; the ledger's own status line ("a row changes only by a dated note below it, with the evidence that changed it")

Location: sdd/records/audit-closure-2026-10-08.md (frontmatter status; "Verified for this ledger" bullet 9; section 1 row "§3 portability"; section 4 rows LSN-003, LSN-010, LSN-017; section 5 step 1); sdd/records/progress.md:608 (PRG-590), :612 (PRG-594), :616 (PRG-598), :664 (PRG-646), :745 (PRG-727); sdd/records/lessons.md Status changes 2026-10-08 and 2026-10-09; sdd/tools/status.py:347-350

Evidence: Ledger bullet: "status.py lists untracked caveats but does not fail on them"; status.py:349-350 now fails a strong caveat on an enforced row (LSN-003 closed 2026-10-08 in lessons.md). Ledger section 4 lists LSN-003, LSN-010 and LSN-017 as open with due dates; lessons.md Status changes close LSN-003 and LSN-017 on 2026-10-08 and LSN-010 on 2026-10-09. Ledger A1 §3 "remaining: ... private distribution and upgrades (DEC-103, kit-release-channel), the read-only view (DEC-102, kit-viewer)": kit-viewer resolved at PRG-594 (2026-10-08 03:24), kit-release-channel resolved at PRG-598 (DEC-105), kit-install at PRG-646, the first release read back at PRG-727 (kit-v0.1.2). Section 5 step 1 "pr271-review2-findings" resolved at PRG-590. git log shows no commit touching the ledger after its creation (file content carries no dated note).

Impact: DEC-101 says a finding counts as resolved only with evidence recorded in this ledger; the evidence is accumulating in progress.md and lessons.md instead, so the ledger no longer states where each finding stands "now" and a reader must re-derive it. The lessons register is explicitly the authority for lessons, so section 4 is the lesser problem; section 1 and 5 are the ledger's own.

Proposed resolution: Append dated notes under the changed rows (A1 §3, section 4 LSN-003/010/017, section 5 step 1, the verified bullet), each citing the PRG or lessons line; adopt the practice that any session resolving an item the ledger names adds the note in the same session (AGENTS.md remediation conventions, no DEC needed, or fold into records-growth).

Verification: Dated notes present under the named rows; grep -c '^- 2026-' sdd/records/audit-closure-2026-10-08.md greater than 0.

Already tracked: no

Verifier note (evidence): Citations hold exactly. The lessons register is explicitly the authority for section 4 (the ledger says so), so the section 4 rows are the lesser part; the verified bullet, the A1 §3 row and section 5 step 1 are the ledger's own statements and are stale. The ledger is the only record claiming to say where each finding stands 'now'.

### F-023 AC-10 scenarios 'mere upload does not trigger' and 'AI-assisted contribution' have no test at either gate although T-GUI03-02 and T-GUI04-03 are reported complete citing AC-10

Severity medium; category implementation-drift; confidence high; observed True; sources: Specification to tests traceability (AC-01..AC-42, REQ ids, plan section 6 verification map, spec section 13 UI states, e2e smoke scope, PRG binding rows vs test files)

Requirement: AC-10, REQ-J05-03, C-09, C-11; plan section 6 row 10 ("approver contribution, AI-assisted contribution, mere upload, unresolved attribution"); T-GUI03-02 (PRG-025), T-GUI04-03 (PRG-130)

Location: app/tests/gate1.test.ts lines 56-71 (AC-10 case); app/tests/gate2.test.ts lines 83-93 (AC-10 at Gate 2); app/tests/api/gate2.test.ts lines 41-52; app/supabase/migrations/0018_gate2.sql lines 34-38 (approver_contributed_to)

Evidence: grep -rn -i 'mere upload' app/tests app/e2e app/src returns nothing. In gate1.test.ts the only AC-10 case creates the revision as U.stephen and declares U.stephen; every other revision is created by the member who is also declared. In gate2.test.ts every submit() passes U.demo as actor; the Gate 2 AC-10 case declares U.stephen as contributor. No case has the approver as creator or submitter without a declaration. approver_contributed_to keys only on submission_declarations joined to approver_assignments, so an implementation that also keyed on submitter identity (the wrong behaviour the spec rules out) would pass every existing test. 'AI-assisted content' is covered only as an agent_label on a declaration (gate1.test.ts line 33, gate_overrides declare with label 'Claude'); no test shows that applying an AI proposal as the approver makes the approver a contributor who needs review.

Impact: The two negative cases the plan names for AC-10 are undemonstrated; a trivially wrong implementation (review required when the approver merely submits, or not required when the approver applied an AI proposal) passes. Both tasks' completion rows claim AC-10 as deciding evidence.

Proposed resolution: Add to gate1.test.ts and gate2.test.ts: (a) the approver creates the revision / submits the delivery while another member is the sole declared contributor, and approval or acceptance proceeds without a review; (b) the approver applies an AI proposal to the draft and declares 'applied' with an agent label, and the review is required. Bind the new cases in a progress row for the two tasks (C-40 deviation: evidence completed later). No subject change.

Verification: vitest run tests/gate1.test.ts tests/gate2.test.ts shows the two new case names; the PRG row cites the commit and report.

Already tracked: no

Verifier note (evidence): Only the category changes. The plan's verification map (row 10) already names the missing cases, which strengthens the finding: the gap is against an approved list, not an inferred one.

### F-024 Spec section 13 UI states: eight of ten binding states have no render or e2e test, and 'Recovery in progress' has no implementation

Severity medium; category implementation-drift; confidence high; observed True; sources: Specification to tests traceability (AC-01..AC-42, REQ ids, plan section 6 verification map, spec section 13 UI states, e2e smoke scope, PRG binding rows vs test files)

Requirement: Spec section 13 (B unless marked): save conflict, stale client on a decision, GOD override badge, superseded scope label, adapter unavailable, export warning, recovery in progress, target vs accepted vs deployed; AC-08, AC-18, AC-34, AC-14, AC-24, AC-23, AC-21, AC-30; T-QUAL01-04 (DEC-072)

Location: app/e2e/j01..j05.smoke.spec.ts (assertions); app/src/app/projects/[projectId]/drafts/[draftId]/ConflictState.tsx:2; app/src/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/RevisionActions.tsx:99; app/src/ui/Shell.tsx:24-37; app/src/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/page.tsx:58; app/src/app/projects/[projectId]/packages/[packageId]/page.tsx:43; sdd/records/progress.md PRG-062

Evidence: The smoke asserts only 'AI assistance unavailable' (j02) and 'no contribution declared (U-06)' (j03). grep over app/e2e and app/tests/api for 'out of date', 'overridden by GOD', 'cannot be recalled', 'both versions'/ConflictState returns no test; the strings exist in source (ConflictState.tsx, RevisionActions.tsx 'Decision refused — your view is out of date', Shell.tsx badge, deliveries page 'Out of date', package page Panel title 'external copies cannot be recalled'). grep -rn -i 'recover' app/src finds only a field name in adapterMigration.ts: no recovery-in-progress state exists. PRG-062 recorded the stale-client state as 'not exercised'. The API tests check the data (409 body with both versions in api/routes.test.ts; override fields in view RPCs) but no component or page render. T-QUAL01-04 is a happy-path smoke by design, so the planned QA screenshot review (p3-screenshot-review) can only judge the two states the smoke reaches.

Impact: Section 13 is binding and is the evidence the evidence reviewer is told to check screenshots against; six implemented states and one missing state would be found unevidenced at the first Gate 2, and the stale-client and conflict states are the ones that protect integrity rules (C-14 ordering, D-016 both contributions).

Proposed resolution: Add page-render tests (the renderToStaticMarkup pattern already used in api/coverage.test.ts and api/assessments.test.ts) for ConflictState, the stale-decision message, the override badge, the Out of date label, the adapter-unavailable reason and the capabilities three-view page; add one 'error path' spec to the smoke (conflict and stale decision). Record 'Recovery in progress' as a spec-debt token or state in a DEC row that it belongs to T-PLAN02-07/T-READY01-03 scope. No subject change.

Verification: vitest lists the new render tests; the e2e MANIFEST row for the error-path spec; status.py shows the recovery-state token.

Already tracked: partly: p3-screenshot-review (open, PRG-271) covers QA review of the 28 screenshots, not the untested states; ux-notes-ui-pass covers UX notes only

Verifier note (evidence): Category change only. The runbook's reliance on an app maintenance flag that does not exist (runbook.md:26 vs no match in app/src) is a concrete anchor for the 'Recovery in progress' half and belongs in the DEC row the finding proposes.

### F-025 AC-38 deployed-origin HSTS check is pending in annex prose only; zero progress rows mention HSTS or AC-38 and no token tracks it

Severity medium; category records-inconsistency; confidence high; observed True; sources: Specification to tests traceability (AC-01..AC-42, REQ ids, plan section 6 verification map, spec section 13 UI states, e2e smoke scope, PRG binding rows vs test files)

Requirement: AC-38, REQ-SEC-02, C-38; T-SEC01-02 deciding check ("AC-38 closes only when all three parts are shown"); C-40 deviations; LSN-003

Location: sdd/records/phase3-integration-2026-10-04.md line 61 (deviation 4); sdd/records/progress.md PRG-256; app/tests/api/headers.test.ts lines 1-9 and it.skipIf(!!REMOTE) HSTS case; sdd/records/standing.md section 6 preview-environment row

Evidence: grep -c -i hsts sdd/records/progress.md prints 0; grep -n AC-38 sdd/records/progress.md prints nothing. The annex says: "(4) AC-38 not closed alone: deployed-origin HSTS pending". PRG-256 reports T-SEC01-02 complete with "checks: vitest 40/259 passed (headers asserted on the built app)" and no pending: token. headers.test.ts asserts HSTS only when the local server is addressed with a deployed Host header, and documents that the real deployed-origin run is "a separate check row once the first deployment exists". The preview-environment open item names Gate 2 and the drill, not this check. status.py --check flags untracked caveats only from caveat: tokens in progress rows, so this one is invisible to the control.

Impact: The one part of AC-38 that depends on a deployment will be forgotten at the moment a preview or production origin first exists; the task row reads as complete while its own deciding check says otherwise.

Proposed resolution: Append a progress row opening pending:hsts-deployed-origin (owner Stephen, due at the first deployment) or extend the preview-environment item text to name it; cite it from the T-SEC01-02 row's deviations when the evidence is produced. No subject change.

Verification: status.py lists the token among open items; the later row cites a headers.test.ts run with HEADERS_TEST_BASE_URL=https://<origin> and its report.

Already tracked: no (annex prose only; preview-environment does not name it)

Verifier note (evidence): Additional support not in the finding: audit-closure ledger row F-11 (line 67) records web hardening as 'resolved' with HSTS 'tested', so the ledger too reads as if AC-38 were whole. Citation of 'line 61' for deviation 4 is approximately right (the T-SEC01-02 block is lines 59-61).

### F-026 Playwright smoke ran once (01393266, 2026-10-04, local PGlite stand-in) and is not in CI; ten app commits and migrations 0028-0035 followed with no re-run, and the harness never exercises sign-in

Severity medium; category strategic-concern; confidence high; observed True; sources: Specification to tests traceability (AC-01..AC-42, REQ ids, plan section 6 verification map, spec section 13 UI states, e2e smoke scope, PRG binding rows vs test files); also raised as F-059, F-083

Requirement: AC-01 (whole GUI loop by two admitted members; persistence across sessions), AC-02 sign-in half, AC-38 CSP-smoke part, spec section 13; T-QUAL01-04, T-READY01-01

Location: sdd/records/evidence/e2e/MANIFEST.md (one row); app/e2e/fixtures.ts signInAs/sessionCookies/lastUseCookie and Harness.approvedRevision; app/e2e/j04.smoke.spec.ts, j05.smoke.spec.ts; .github/workflows/sdd-gate.yml app job (npm test only); git log 013932660739f3d5008f63f647c37945c4a8bd5f..HEAD -- app/src app/supabase app/e2e

Evidence: e2e MANIFEST has a single row: 2026-10-04 commit 01393266, mode local, 7/7, 28 screenshots. git log since that commit on app/src, app/supabase and app/e2e shows 10 commits (migrations 0028-0035: connector, attestation, coverage order, proposal shape, member source). The gate workflow runs 'npm run typecheck && npm test' only; test:e2e is never invoked. Progress rows after PRG-267 mention Playwright only in PRG-352 ("no Playwright journey") and PRG-597 (another repository). fixtures.ts signs in by adding the sb-*-auth-token and cyberos-last-use cookies itself (sessionCookies, lastUseCookie); grep for auth/signin or auth/callback in app/e2e returns nothing. j04 and j05 reach an approved revision through harness.rpc gate1_approve, not the GUI; each journey creates its own project; no spec reopens a new browser context to show persisted records. two-member-loop is still open and T-READY01-01 not started, so no record claims the smoke as AC-01 evidence.

Impact: The smoke is the only GUI-level evidence for AC-38's CSP part and for section 13; it is six days and eight schema migrations stale and nothing forces a re-run before the first Gate 2. Its scope (cookie injection, RPC shortcuts, isolated journeys) means it cannot stand in for AC-01 and should not be read as such when T-READY01-01 is planned.

Proposed resolution: Add a rule to the Gate 2 record format or precheck (C-40 line) that the smoke's MANIFEST row must name the candidate commit; run the smoke in staging mode on the T-READY01-01 candidate; when planning T-READY01-01 write the AC-01 deciding test as one continuous two-member journey in a single project, through /auth/signin on staging, ending with a new browser context that reads the records back. DEC row not required; a plan annex note suffices.

Verification: e2e MANIFEST gains a row at the candidate commit in staging mode; the Gate 2 dry-run format (gate2-record-and-review.md) cites it; the AC-01 spec file exists before T-READY01-01 is reported complete.

Already tracked: partly: two-member-loop (open since PRG-062) tracks the manual loop; nothing tracks re-running the smoke or its CI absence

Verifier note (evidence): Minor: PRG-284 and PRG-291 also mention Playwright after PRG-267 (incidental). The harness-created-session design is what tasks.md T-QUAL01-04 (line 238) asks for, so the sign-in observation describes approved scope rather than a gap; the new and unrecorded part is the absence of any rule forcing a re-run at the Gate 2 candidate and the CI absence.

### F-028 Gate 2 never rechecks that evidence attachments still have live bindings or bytes; AC-16 'missing evidence' is tested only as missing evidence rows or assessments

Severity medium; category implementation-drift; confidence medium; observed True; sources: Specification to tests traceability (AC-01..AC-42, REQ ids, plan section 6 verification map, spec section 13 UI states, e2e smoke scope, PRG binding rows vs test files)

Requirement: AC-16, spec section 7 steps 3 and 4 (missing bytes block acceptance; access rechecked per retrieval), REQ-J05-02; T-GUI04-02/03

Location: app/supabase/migrations/0017_assessments_findings.sql lines 155-172 (acceptance_blockers); app/supabase/migrations/0016_deliveries_submissions.sql submission_blockers and line 160 (tombstone check at submit only); app/tests/gate2.test.ts line 56; app/tests/deliveries.test.ts 'evidence must name the revision's criteria and attachments must already be bound'

Evidence: acceptance_blockers builds its list from submission_blockers (out of date, no contributor, criterion has no/no passing evidence), unassessed or unsatisfied criteria and open blocking findings; grep for tombston, 'missing bytes' or objects in 0016/0017 blockers finds only the submit-time check at 0016:160 (binding must exist and not be tombstoned when submitting). No later migration redefines either function. gate2.test.ts covers unassessed, not satisfied, blocking finding, missing attribution, latest version and stale digest; no test tombstones an object binding between submission and acceptance. Section 7 says deletion is a tombstone during the pilot and "Missing bytes or contradictory declarations block acceptance".

Impact: A delivery whose evidence object was tombstoned (or whose bytes failed the length/hash check) after submission can be accepted at Gate 2 with the criterion marked satisfied against evidence nobody can retrieve; the acceptance is permanent (C-14). Behaviour inferred from code, not executed.

Proposed resolution: Add to acceptance_blockers a blocker for each evidence_items.object_sha256 whose object_bindings row for the project is missing or tombstoned (and, when the bytes check lands, whose object is not verified); add a gate2.test.ts case that tombstones the binding after submission and expects refusal, and a delivery_view line showing the missing object. A C-33 bug-path fix with a test; no subject change.

Verification: vitest gate2.test.ts new case passes; the SQL of the latest acceptance_blockers names object_bindings.

Already tracked: no

Verifier note (evidence): The 'line 56' citation for gate2.test.ts points inside the AC-16 case (lines 49-64); fine. The 0026 accept function (line 249) is the live Gate 2 path and inherits the gap.

### F-034 Pairing-code exchange is an unauthenticated endpoint with a 32-bit code, no attempt counter and no rate limit

Severity medium; category spec-gap; confidence medium; observed True; sources: authorization, security and secrets

Requirement: REQ-AI-08, REQ-AI-09 (pairing, membership on every connector call); no AC states code entropy or attempt limiting

Location: app/supabase/migrations/0010_connector.sql:40-41; 0028_connector_hardening.sql:22-33; app/src/app/api/v1/connector/pair/route.ts:7-10; app/src/middleware.ts (no throttle); app/tests/connector.test.ts:41

Evidence: The code is `upper(substr(encode(sha256(...), 'hex'), 1, 8))`, eight hex characters = 32 bits, valid 10 minutes (0010:40-41). pair_device looks the code up and marks it used; it has no failure counter, lockout or per-code attempt bound (0028:22-33). POST /api/v1/connector/pair takes no session (route.ts:1, :7-10). grep -rni 'rate.limit|429|TOO_MANY' over app/src and migrations returns nothing. The only negative test is reuse of a consumed code (connector.test.ts:41).

Impact: Exhausting the space in the window needs about 7 million attempts per second against one code, more than a Next.js route would serve, but every outstanding code multiplies the odds and nothing detects or slows an attempt. A hit yields a device token acting as that member's workstation: it claims that member's queued jobs (receiving the source draft and selected drafts of the project) and stores proposals, which are never applied automatically. Bounded, but no control exists and the spec is silent.

Proposed resolution: Add to pair_device a per-code failed-attempt counter (invalidate the code after, say, 5 misses) and a per-IP or global throttle on the route (or Supabase-side counting in pairing_codes), lengthen the code to at least 48 bits (for example 10 base32 characters), and state the bound in the next spec revision as a P refinement under REQ-AI-08. The code change is a bug-path fix; the spec sentence needs the C-13 revision cycle.

Verification: Test: five wrong codes for one issued code invalidate it; the sixth correct attempt is refused; a burst of N pair requests from one client gets 429 after the threshold. Read-back of the code length in 0010 or its successor.

Already tracked: no

Verifier note (evidence): Citations verified as given. The route also caps the code field at 16 characters (requireText(b.code, 'code', 16)), which does not change the analysis.

### F-035 org_policy and profiles are readable by any authenticated session without admission (auth.uid() is not null), while AC-02 denies unadmitted users protected records

Severity medium; category spec-gap; confidence high; observed True; sources: authorization, security and secrets

Requirement: AC-02, REQ-ACC-01 (admission separate from authentication), C-07

Location: app/supabase/schema.snapshot.sql policies org_policy_read and profiles_read; app/supabase/migrations/0005_context_allowance_inference.sql:8-31, 82-83; 0025_privilege_lockdown.sql:28-45 (SELECT granted to authenticated); app/tests/privilege-catalog.ts:40

Evidence: Snapshot pass: `org_policy org_policy_read SELECT TO PUBLIC USING (auth.uid() IS NOT NULL)` and `profiles profiles_read SELECT TO PUBLIC USING (auth.uid() IS NOT NULL)`; every other member-scoped policy uses is_current_member or a self-row predicate. authenticated holds SELECT on both (0025:28-45). org_policy carries cap_usd and updated_by; profiles carries runtime, route_class, model_id, model_digest, paid, est_cost_usd, tier, enabled, created_by (0005:8-31). The auth callback creates a users row for every completed Google sign-in before admission (callback/route.ts:12-13); grep of tests for an unadmitted read of these tables found none.

Impact: A workspace account that has signed in but was never admitted can read the organization's spend cap and the inference profile catalog through the Data API with its session JWT. Not project content, and Google consent Internal keeps outsiders out, so the exposure is organizational metadata to insiders; still a direct-request read path AC-02 says an unadmitted user should not have.

Proposed resolution: Either change both policies to `is_admitted(auth.uid())` (a one-line migration each, catalog unchanged) and add a test with an unadmitted session, or record in the spec that org policy and the profile catalog are organization metadata readable by any authenticated account. Recommend the policy change; a DEC row is not needed, a PRG row is.

Verification: Vitest under asRole('authenticated') with an unadmitted user id: select from org_policy and profiles returns zero rows; an admitted member still reads them.

Already tracked: no

Verifier note (evidence): Citation correction: the policy definitions are at 0005_context_allowance_inference.sql:88-89, not 82-83 (82-83 are the enable-RLS lines for org_policy and profiles). Everything else as cited.

### F-046 Both gates return the existing decision (actor, time, override, generated scope) before any membership check

Severity medium; category verified-defect; confidence high; observed True; sources: Data model, state model and migrations (ADR-001; architecture sections 2-3; spec sections 4-7; 35 migrations; schema snapshot; transition tests)

Requirement: AC-02 (other project's member cannot read protected records via direct requests), AC-36 spirit (nothing from projects where the user is not a member)

Location: app/supabase/migrations/0014_gate_overrides.sql:36-47; 0026_gate2_evidence_conditions.sql:183-194; app/src/app/api/v1/revisions/[revisionId]/approve/route.ts:11-15

Evidence: gate1_approve reads the revision by id, locks the package and then `select * into v_existing from decisions where revision_id = p_revision and gate = 1; if found then return log_and_return(... 'already_decided', decision_id, verdict, actor_id, decided_at, override_id)` (0014:42-45) before `if not is_current_approver(...)` at line 47; there is no is_current_member check at all on this path. gate2_accept does the same at 0026:188-193, additionally returning generated_scope. The route calls the function with the session actor and no prior membership check (approve/route.ts:11-15) and maps the result to 409. The log_and_return also writes a request_log row whose project_id the 0015 trigger resolves, so the non-member's call is recorded as recent activity in that project.

Impact: Any admitted signed-in user who knows a revision or submission uuid (they appear in handoff.json files handed to external agents and in export manifests) learns whether and when it was decided, by whom and with which override, for a project they are not a member of.

Proposed resolution: Add `if not is_current_member(v_project, p_actor) then raise ERR_FORBIDDEN` immediately after the revision/submission lookup in both gate functions (keep the already_decided branch ahead of the approver check so a reassigned approver's retry still gets 409). C-33 bug path.

Verification: Tests: U.outsider calling gate1_approve on a decided revision and gate2_accept on a decided submission gets ERR_FORBIDDEN and no request_log row; the approver's retry still gets already_decided.

Already tracked: no

Verifier note (evidence): Small correction to the impact text: request_log's 'your last actions' view is filtered by actor_id and project_id, so the outsider's logged row appears in the outsider's own activity, not as recent activity visible to the project's members. The fix stated (membership check right after the lookup, before the already_decided branch) is consistent with how 0028 treats renew and result.

### F-054 docs/guide/org-admin.md tells S to admit users at "Home -> Admission", a control that does not exist

Severity medium; category records-inconsistency; confidence high; observed True; sources: API surface, UI behaviour and accessibility

Requirement: C-34 (guides reflect the product), REQ-J01-02; none of the AC ids directly

Location: docs/guide/org-admin.md:6; app/src/app/page.tsx:28-34; app/supabase/migrations/0018_gate2.sql:242

Evidence: org-admin.md:6: 'Admit users (Home -> Admission), create projects, appoint and replace a project's approver.' page.tsx renders the Admission heading and an ItemList of labels (lines 28-34); no button, form or link calls /api/v1/admin/users (grep of UI paths). The pilot runbook for S therefore names a screen the user cannot find.

Impact: A pilot S follows the guide and cannot admit anyone; the kit's documentation claim (kit-docs-audit-2026-10-10) is weakened by a guide that describes an absent control.

Proposed resolution: Until the admin surface exists, change the guide line to the actual procedure (the API call with the fields) or to 'ask the implementer'; when the surface lands, restore the wording. Living docs, no DEC needed; cite this audit in the progress row.

Verification: Read-back of org-admin.md against the home page: every named control exists on the screen; sdd_docs.py --check unaffected.

Already tracked: no

Verifier note (evidence): Requirement citation is wrong: constitution C-34 is the role register (slide 12), and grep of the constitution for 'guide' or 'docs' finds no clause saying guides reflect the product; the nearest rule is C-40's `docs:` line on task rows and the RW-ENF-06 role guides row PRG-181. The impact sentence about the kit documentation claim is overstated: REC-KIT-DOCS-001 did not audit org-admin.md. page.tsx line range is 35 (heading) and 10-11 (list), not 28-34. This finding is a consequence of F-053 and could be handled under it.

### F-055 AI 'paused' state is refused by SQL but invisible in the GUI: the reason is dropped by the type, mapped to 423 'profile unavailable', and the discovery banner's reason is a hard-coded string

Severity medium; category verified-defect; confidence high; observed True; sources: API surface, UI behaviour and accessibility

Requirement: Spec section 13 row 1 ("Explicit unavailable state with reason"), REQ-J02-05, REQ-AI-07, AC-07

Location: app/supabase/migrations/0005_context_allowance_inference.sql:229-230; app/src/domain/inference.ts:23 and 33; app/src/app/projects/[projectId]/discovery/[conversationId]/ContextAndRequest.tsx:53 and 67; app/src/app/projects/[projectId]/discovery/[conversationId]/page.tsx:13; app/src/app/api/v1/projects/[projectId]/ai-pause/route.ts

Evidence: 0005:229-230: 'if exists (select 1 from project_settings where project_id = v_project and ai_paused) then v_status := ''refused''; v_reason := ''paused'';'. inference.ts:23 types reason as '"profile_unavailable" | "cap" | null'; line 33 maps anything not 'cap' to 423. ContextAndRequest.tsx:53 maps only cap and profile_unavailable to a sentence, else null, so line 67 renders 'Not sent.' with no reason when paused. page.tsx:13: 'const aiState = { available: false as const, reason: "no evaluated profile is enabled for this project (shared cap USD 0)" }' regardless of pause or profile state. No screen reads project_settings.ai_paused or calls /ai-pause (grep -rn ai_pause app/src/app returns only the route). Only app/tests/connector.test.ts:100 covers 'paused', at the SQL level.

Impact: When A pauses AI, members see 'Not sent' with no reason and a banner that states a different reason; A has no control or indicator for the pause. Bounded now because no profile is enabled (DEC-021 cap USD 0), but it is the section 13 state the first enabled profile will hit.

Proposed resolution: Add 'paused' to the InferenceRequestResult union and the UI reason map; derive the discovery banner from allowance_status plus project_settings (a small view function) instead of a constant; add a Pause/Resume AI control for the approver on the project home with the recorded reason. Living implementation, no DEC needed.

Verification: Route test: with ai_paused true, POST /inference/requests returns reason 'paused' and the UI test (or smoke) shows 'AI assistance unavailable - paused by <approver>: <reason>'; discovery page banner text changes when a profile is enabled on a test project.

Already tracked: no

Verifier note (evidence): The 423 status itself is consistent with the route comment ('423 profile unavailable'); the defect is the dropped reason and the absent approver control, not the HTTP code. The ai-pause route is exercised only by Vitest (connector.test.ts), never by a screen.

### F-056 Composing an AI request on any 401/403/422/500 response crashes the discovery screen client-side (result.allowance dereferenced on an error body)

Severity medium; category verified-defect; confidence high; observed True; sources: API surface, UI behaviour and accessibility

Requirement: REQ-J02-04 (unsaved work survives failures), REQ-J02-05, spec section 13 row 1; AC-07

Location: app/src/app/projects/[projectId]/discovery/[conversationId]/ContextAndRequest.tsx:48-51, 67, 80; app/src/app/api/_lib.ts:19-24; app/src/middleware.ts (401 JSON on idle)

Evidence: ContextAndRequest.tsx:48-51: request() handles only status 409, then 'setJob(null); setResult(await r.json());' for every other status. The route's error bodies are '{ error, message }' (_lib.ts:21) or the middleware's '{ error: "UNAUTHENTICATED", ... }'. Line 67 renders 'result.allowance.cap_usd' and line 80 'result.request_sha256.slice(0, 12)' unconditionally once result is set, so an error body throws TypeError during render; no error boundary exists under src/app (no error.tsx file in the listing). The typed answer, queued question text and proposal JSON live in React state of the same tree (Discovery.tsx:19-23) and are lost when the tree unmounts.

Impact: A removed member, an idle session (7-day rule) or a validation error while composing turns the whole discovery screen blank and discards the unsaved answer and proposal text; the section 13 promise that drafts are preserved and manual actions remain available is broken on that screen until reload.

Proposed resolution: In request(), branch on r.ok: on failure setMsg with the error and leave result unchanged; type the response union to include the error shape; add an app/src/app/error.tsx boundary so a render error shows a recoverable message instead of a blank page. No DEC needed.

Verification: Component or Playwright test: stub /api/v1/inference/requests with 403 and 401; the screen shows 'Not sent: FORBIDDEN' and the answer textarea keeps its text; no uncaught exception in the console (the CSP guard already fails on console errors if extended to page errors).

Already tracked: no

Verifier note (evidence): Citation Discovery.tsx:19-23 is off by one: the state hooks are lines 20-23. The exact runtime presentation (blank page versus Next.js's default 'Application error' page) was not examined; either way the typed answer and proposal are lost.

### F-057 Gate 2 stale client does not show the current subject; 412 and 409 surface as generic 'Refused' text, unlike Gate 1

Severity medium; category verified-defect; confidence high; observed True; sources: API surface, UI behaviour and accessibility

Requirement: Spec section 13 row 3 ("Decision refused with the current subject shown"), AC-18, section 6 Gate 2 row

Location: app/src/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/ReviewActions.tsx:23-25 and 86-90; compare app/src/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/RevisionActions.tsx:33-38 and 99-100

Evidence: ReviewActions.tsx:23-25 'run' sets msg to `Refused (${r.status}): ${r.data?.error} ${r.data?.message ?? ""}` for every failure; the accept call at lines 86-90 goes through run with no 412 or 409 branch. RevisionActions.tsx:33-36 handles 412 by fetching /trace and rendering 'You cited <digest>; the current subject is <digest>. Nothing was substituted.' with a reload button, and 409 as 'Already decided ... Retries manufacture nothing.' The smoke j05 has no stale or already-decided step (grep for stale/412 in e2e returns nothing).

Impact: At the decision that matters most, an approver whose page is stale sees only the server message string and no current digest, so the section 13 behaviour is met at Gate 1 but not at Gate 2; a reviewer checking screens against section 13 would record it.

Proposed resolution: Mirror the Gate 1 handling: on 412 re-read delivery_view for the latest version's content_sha256 and show both digests with a reload control; on 409 show the existing decision. No DEC needed.

Verification: Route-level test exists for 412 on accept (gate2.test.ts, not read here); add a UI test or a smoke step that submits a new version in a second context and then clicks Accept in the stale tab, asserting the two digests are displayed; screenshot stored as 'gate2-stale-client'.

Already tracked: no

Verifier note (evidence): Add: on 409 the Gate 2 screen prints 'Refused (409): undefined ' because the body is the existing decision, not an error envelope. Route-level 412/409 tests for gate2_accept exist in app/tests (gate2*.test.ts, counted in gate2-dry-run.md) but were not read for this verdict.

### F-058 No accessibility criterion exists anywhere in the governing records, and the screens rely on placeholder-only controls and plain-text status messages

Severity medium; category spec-gap; confidence high; observed True; sources: API surface, UI behaviour and accessibility

Requirement: none in the approved subject: grep for accessib, a11y, WCAG, keyboard, screen reader over baseline-v0.2.md, spec.md, constitution.md, plan.md, architecture.md, tasks.md matches only 'internet-accessible' (spec:225, baseline:85); the only candidate anchors are section 13 (UI states) and C-34

Location: docs/product/baseline-v0.2.md (no match), sdd/specs/sdd-first-gui/spec.md section 13, app/src/app/projects/[projectId]/ProjectActions.tsx:10-12, app/src/app/projects/[projectId]/discovery/[conversationId]/Discovery.tsx:71-86, app/src/app/projects/[projectId]/capabilities/CapabilityActions.tsx:39-45, app/src/ui/Shell.tsx:26-31

Evidence: Counts under app/src/app: 43 <input>, 22 <select>, 6 <textarea> against 7 <label> and 5 aria-label; most controls carry only a placeholder (for example ProjectActions.tsx:10 placeholder="New draft title", CapabilityActions.tsx:39-42 four placeholder-only inputs for a release record). Discovery.tsx:73 renders the action result as plain '{msg}' text beside the button, not in a live region (some other components use role="status"). After successful actions components call router.refresh() with no focus management. Colours are inline fixed hex values with no prefers-color-scheme handling (Shell.tsx:26-31, capabilities page 'warn'). The OverrideBadge summary uses listStyle none, hiding the disclosure affordance. Present and sound: html lang="en", main and breadcrumb nav landmarks, headings on every screen, visible button names, role="alert" on the conflict and stale states, checkbox and fieldset/legend in the release form.

Impact: Because nothing governs it, accessibility is neither required nor refusable at Gate 2; a pilot user relying on a screen reader or keyboard would meet unlabeled fields on every screen. For a product that is itself the GUI deliverable and a kit meant for other organizations, the absence of a position is the gap more than the current markup.

Proposed resolution: Analyst session: one DEC row stating the first-wave position (recommended: 'labels, names and live regions for every control and status; WCAG 2.2 AA not claimed'), recorded as spec debt for revision v0.8 (a REQ-UI-xx and an AC with a deciding check, for example an axe or Playwright accessibility assertion in the smoke). Implementer: a label pass (htmlFor or wrapping <label>, aria-live on message paragraphs) that needs no revision.

Verification: grep count of <input|<select|<textarea without an associated label falls to zero; the smoke runs an accessibility scan per screenshot state and the report is stored under evidence/e2e; the v0.8 spec text names the criterion.

Already tracked: no

Verifier note (evidence): Minor count corrections: aria-label 6 not 5; Discovery msg at line 72. Some message paragraphs are already in role="status" (ReviewActions:95, PackageActions:45, RevisionActions:103) or role="alert" (ProjectActions:14), so the live-region point applies to Discovery.tsx and ContextAndRequest.tsx:61, not to every component.

### F-060 Export does not list scope, completeness and missing objects before or after export; the manifest's completeness block never reaches a screen

Severity medium; category verified-defect; confidence high; observed True; sources: API surface, UI behaviour and accessibility

Requirement: Spec section 13 row 8 ("Scope, completeness and missing objects listed; warning that external copies cannot be recalled"), REQ-J04-02, AC-23

Location: app/src/app/projects/[projectId]/packages/[packageId]/PackageActions.tsx:18-21 and 39; app/src/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/RevisionActions.tsx (exportBundle); app/src/app/projects/[projectId]/packages/[packageId]/page.tsx:44; app/src/domain/exports.ts:10; app/e2e/j04.smoke.spec.ts:43-48

Evidence: exports.ts:10 Manifest carries 'completeness: { complete: boolean; missing: string[]; externalOnly: string[] }' and attachments with 'present'. PackageActions.tsx:18-21: exportArchive() calls the route and immediately download(...) the JSON; no confirmation, scope or completeness is shown. page.tsx:44 lists past exports as kind, digest and time under a heading 'Exports (identified; external copies cannot be recalled)'; that heading is the only recall warning. j04.smoke.spec.ts:43-48 asserts only the download filename and that 'project-archive' text appears.

Impact: An approver exporting a complete archive (the privileged action section 7 rule 4 names) is not told what the export contains, whether it is complete or which objects are missing, so AC-23's 'explicit missing objects' exists only inside the downloaded file.

Proposed resolution: Before the download, or in the Exports panel after it, render manifest.completeness and the attachment presence list with the recall warning next to the button; keep the download. No DEC needed.

Verification: j04 smoke asserts 'complete: yes/no' and a missing-objects count on screen after export; a test seeds one tombstoned object and the screen lists it as missing.

Already tracked: no

Verifier note (evidence): The recall warning exists only as the Exports panel heading on the package page (page.tsx:43); the revision page's task-bundle export has no warning at all. The export route (api/v1/exports/route.ts) already returns the manifest, so the data is available to the screen without a schema change.

### F-066 enforcement.from_prg, from_dec, main_push_from_prg and quoted_time_from_* have no upper bound, so one edit of sdd/sdd.toml silences most ledger checks with a green --check

Severity medium; category verified-defect; confidence high; observed True; sources: SDD tooling, CI workflows and the kit as control mechanisms

Requirement: RW-ENF-04 (ledger conventions enforced from PRG-178/DEC-066), LSN-003, LSN-010, LSN-017 controls, sdd.toml:2-3 ("a change here changes what the records check enforces")

Location: sdd/tools/status.py:52-53, :343, :570-636, :670; sdd/sdd.toml:61-68

Evidence: status.py:52: `ENFORCE_PRG, ENFORCE_DEC = CFG["enforcement"]["from_prg"], CFG["enforcement"]["from_dec"]` with no range check anywhere; every failing branch in 8 (caveats, `num(i) >= ENFORCE_PRG`), 8a (verdict signer, `num(i) >= ENFORCE_DEC`), 9a-9e and 9g (`if num(i) < ENFORCE_PRG: continue`) is keyed on it. The only bound is for evidence: status.py:670 `if v > last_prg + 1: fail(f"configuration: evidence.{k} = {v} lies past the last progress row ... so nothing is enforced")`. sdd_config.check_values (lines 330-379) validates names, logins, ids, legacy_tip and branch, not the enforcement keys. sdd/sdd.toml is under living.paths (sdd.toml:25) and a change to it needs only the PR rules of finding 1.

Impact: Setting enforcement.from_prg = 100000 (or quoted_time_from_prg, main_push_from_prg) makes status.py --check report 0 failures while untracked caveats, unbound completions, decisions written in implementer sessions, main-push rows without authorization and quoted times go unchecked; the kit carries the same hole to every project. The tool's own rule for evidence.* shows the authors saw this class of fault.

Proposed resolution: In status.py, apply the evidence.* rule to enforcement.from_prg, from_dec, main_push_from_prg, quoted_time_from_prg and quoted_time_from_dec (fail when the value exceeds the last row id plus one, and warn when it moves later than the value at the approved commit or the previous commit); add a test_status.py fixture; record the change in a PRG row. No approved-subject revision needed.

Verification: python3 -m unittest sdd/tools/test_status.py includes a test that sets enforcement.from_prg past the last row and asserts a FAIL line containing "nothing is enforced"; status.py --check on such a configuration exits 1.

Already tracked: no

Verifier note (evidence): Line corrections: the ENFORCE assignment is status.py:64 (not 52-53); the caveat check is line 349 (not 343); the evidence bound is line 671 (not 670); the [enforcement] block sits around sdd.toml:58-65. sdd/sdd.toml is not listed in living.paths at sdd.toml:25 (that list names sdd/records, sdd/plan/ops, sdd/plan/eval, sdd/tools); it is living by the 'everything else under sdd/' rule at status.py:55, which does not change the point.

### F-067 The release publish job runs repository code (kit_release.py, kit.py) with packages: write, and Stephen's pre-tag read covers .github/workflows only

Severity medium; category strategic-concern; confidence medium; observed True; sources: SDD tooling, CI workflows and the kit as control mechanisms; also raised as F-125

Requirement: DEC-107, DEC-108, DEC-112 (release channel integrity), C-32

Location: .github/workflows/kit-release.yml:14-18, :118-144; sdd/tools/kit_release.py:82-92, :104-118

Evidence: kit-release.yml:17-18: "Before tagging, Stephen reads `git diff --stat <last reviewed commit> <commit to tag> -- .github/workflows/` and every change it lists". Lines 123-125: publish job `permissions: contents: read, packages: write`; line 143 runs `python3 sdd/tools/kit_release.py push` from the tagged commit's checkout with GITHUB_TOKEN. kit_release.py:84-86: the signature check and the "already published" refusal live in that same file. The build job (line 68-69) runs the tagged commit's own tests and status.py.

Impact: A merged change to sdd/tools/kit_release.py or kit.py (both outside the pre-tag read) runs with write access to ghcr.io/cyberskill-official/sdd-kit at the next tag: it could publish archives under any unpublished version (consumers' check-update then tries and refuses them, with a report, but the version numbers are burned for good since a release is never replaced) or alter the manifest. Installers still verify the pinned signature, so a consumer cannot be made to install a forged kit; the exposure is availability and version squatting, bounded by the single tag-creating account (team kit-release: zintaen, read back).

Proposed resolution: Extend the pre-tag read in kit-release.yml:17 and docs/guide/kit-maintainers.md to `-- .github/workflows/ sdd/tools/kit_release.py sdd/tools/kit.py sdd/tools/sdd_init.py`, or move the publish step to a job that downloads the archive, verifies with kit.py verify from the previously released kit, and pushes with a minimal fixed script; record as a PRG row.

Verification: Read kit-release.yml:17 and kit-maintainers.md: the listed paths include the two tool files; or the publish job's checkout is gone and the push uses a pinned script.

Already tracked: kit-release.yml:14-18 states the workflow-file read (reviews 6086357463 H-1, 6087007709 M-1); the tool files the publish job executes are not in that read

Verifier note (evidence): The finding is accurate but adds little. kit-maintainers.md:29 already accepts that the release holds whatever the tagged commit holds, and the build job runs the tagged commit's kit_release.py and kit.py to make the archive that the key then signs. So a malicious merged change to those tools can already ship as a legitimately signed kit, which is worse than version squatting through the publish job. Widening the pre-tag read to the tool files would cover both paths, and that is the real gain. Keep it low.

### F-078 Recovery exists on paper only: no export runner, no mirror, no health probe, no alerting, no drill; the runbook is not executable for any incident class as written

Severity medium; category strategic-concern; confidence high; observed True; sources: Operational readiness and the path to the first Gate 2

Requirement: AC-21, REQ-OPS-01, T-PLAN02-05, -06, -08, -09, T-READY01-03, plan sections 3.2, 3.4, 3.5; DEC-027; runbook OPS-RUNBOOK-001

Location: sdd/plan/ops/runbook.md:13,16-21,30,38,45,49,52,55; sdd/tasks/tasks.md:69-73; sdd/plan/plan.md:67-75,93-94; status.py task board section 4; app/src/app/api (no health route); app/vercel.json (absent); standing.md section 6 T-PLAN02-06-runner

Evidence: status.py: T-PLAN02-05, -06, -08, -09 'not started (no progress row)'; T-PLAN02-06-runner open 10 days since PRG-001 (Stephen's decision: Vercel cron vs GitHub Actions). runbook.md:16-21 setup checklist: every box unchecked. runbook.md:13 'Until PITR is enabled (DEC-023)' and :16 'PITR 7-day enabled before the pre-live drill (DEC-023)' and :38 'PITR restore in place' contradict environment.md:22 'PITR permanently off (DEC-026)' (tracked as runbook-pitr-stale, owner Claude analyst, due 2026-10-30). runbook.md:30 presumes a Vercel production deployment (none exists, environment.md:43); :45 presumes the Blob mirror (T-PLAN02-05 not started); :52 class (g) 'only the daily logical export and the mirror cover this class' (neither exists); :55 'health probe green' (ls app/src/app/api shows _lib.ts and v1 only, no health route; grep health/probe in app/src finds only adapter code). plan.md:93-94 estimates 33-62 h to the first passed drill; nothing schedules it. The only backup today is Supabase's daily 7-day backup (environment.md:23). grep -i drill in progress.md returns no drill run.

Impact: Bounded while main holds labelled test data (DEC-066), and the drill gates live use (T-READY01-03), not the Gate 2 itself. But D-025's 1-hour target is currently unmet by design for every class, incident detection depends on a human noticing, and the 33-62 hours of PLAN-02 work plus one undecided runner choice stand between the Gate 2 and SETUP-01 with no owner session planned.

Proposed resolution: Stephen decides T-PLAN02-06-runner (recommendation in the plan: Vercel cron function; GitHub Actions schedule if the 800 s bound fails the feasibility check) as one DEC row, and authorizes one implementer session for T-PLAN02-05/06/08 (spend already within DEC-017/DEC-024; the Blob token creation is a recorded manual step). The analyst fixes runbook-pitr-stale now (it is a living annex) and adds a 'what exists today' line per class so an operator never follows a path that needs a component not yet built. T-PLAN02-09 is scheduled after the preview environment exists (it shares that dependency with the Gate 2).

Verification: DEC row resolving T-PLAN02-06-runner; PRG task rows for T-PLAN02-05/06/08 with commit bindings and a stored parity report; runbook.md no longer cites DEC-023 or PITR-in-place; an alert test row (T-PLAN02-08 deciding evidence).

Already tracked: T-PLAN02-06-runner (PRG-001, 10 d), runbook-pitr-stale (PRG-237, due 2026-10-30); the task board shows the four tasks not started. New: the runbook's dependence on unbuilt components per class, no health route in the app, and no planned session or date for the PLAN-02 build work.

Verifier note (evidence): The plan line references are approximate (3.2 at about lines 67-75, 3.4 at about line 93). The grep for health finds no hits in app/src, not adapter hits as the finding says. New relative to the records: the runbook depends on unbuilt components class by class, there is no health route, and no session is planned for the PLAN-02 build.

### F-080 Production connection string, service-role key and a Management-API-capable CLI token remain in the cloud environment one day before the cloud-secrets due date, with no progress row

Severity medium; category strategic-concern; confidence high; observed True; sources: Operational readiness and the path to the first Gate 2

Requirement: cloud-secrets (PRG-399, due 2026-10-12); DEC-078(2), DEC-079; plan section 3.1 'Environment separation'; REC-AUDIT-003 correction 4

Location: sdd/plan/ops/cloud-sessions.md:17,36-42,66; sdd/records/decisions.md:98 (DEC-078), :99 (DEC-079); sdd/records/standing.md section 6 cloud-secrets; sdd/records/audit-closure-2026-10-08.md section 3 row 4

Evidence: cloud-sessions.md:36-42 lists SUPABASE_SERVICE_ROLE_KEY, PRODUCTION_DATABASE_URL and SUPABASE_ACCESS_TOKEN as environment variables; :17 says they are unused since DEC-079 and their removal is open as cloud-secrets; :66 records that from the cloud 'the Management API answered 200 with the CLI token', so the token is a live write path to the project's settings even though Postgres is unreachable. DEC-079 notes a session attempted SQL over the Management API and was stopped only by 'the session's safety controls'. standing.md section 6: cloud-secrets since PRG-399; the closure ledger (2026-10-08) lists it 'open ... due 2026-10-12'; no PRG row after PRG-399 records any step on it (grep cloud-secrets shows only session:end next-step mentions).

Impact: A cloud session that reads untrusted text (pull-request bodies, the ai/ PRs, issue text) holds a credential that can change Supabase project settings and a service-role key that can read every row over REST; the data is pre-pilot test data, so exposure today is bounded, but the control is a behavioural one and the removal needs only Stephen's hands in the environment editor.

Proposed resolution: Stephen edits the personal environment cyberos to remove the three variables (keeping NEXT_PUBLIC_* and STAGING_DATABASE_URL, which cloud-sessions.md:18 says the suite needs only for refusal), then rotates the CLI token if it was ever pasted elsewhere; a PRG row records resolves:cloud-secrets with the variable names removed (no values). No DEC row needed (DEC-079 already makes them unused); if Stephen chooses to keep them, record that as a DEC row with the accepted exposure.

Verification: PRG row resolves:cloud-secrets naming the removed variable names; cloud-sessions.md:36-42 updated; a cloud session's env listing shows none of the three.

Already tracked: cloud-secrets (PRG-399, standing section 6, closure ledger row 4) tracks the removal; new: the due date is 2026-10-12 with no progress row since, and cloud-sessions.md:66 shows the CLI token reaches the Management API from the cloud, so it is not merely an unused value.

Verifier note (evidence): This adds nothing beyond the records. The token, its removal and the due date are tracked (standing.md:119; closure ledger rows at lines 57, 79 and 116). The 'new' point, that the CLI token reaches the Management API from the cloud, is already recorded in cloud-sessions.md:66 (PRG-310), and DEC-078 records the accepted trade-off. The due date (2026-10-12) had not passed at audit time (2026-10-10) or today (2026-10-11), so 'no progress row one day before the due date' is not a defect. Re-raise only if the item is still open after 2026-10-12.

### F-081 Dependabot PR #239 has failed the gate for six days because PGlite 0.5.8 renders the schema snapshot as Postgres 18.3; nobody triaged it and the records do not mention it

Severity medium; category enhancement; confidence high; observed True; sources: Operational readiness and the path to the first Gate 2; also raised as F-020, F-065

Requirement: C-38 (vulnerability deadlines; not breached), plan section 3.1 schema snapshot (T-QUAL01-02), dependabot-major-prs (PRG-201), RW-SAFE-04

Location: .github/dependabot.yml:1-27; GitHub PR #239 (gh pr view 239; gh run view 37384778212); app/scripts/schema-snapshot.mjs via sdd-gate.yml step 'Schema snapshot is current'; app/package-lock.json (pglite 0.3.16)

Evidence: gh pr view 239: created 2026-10-05T06:56:49Z, open, not draft, 0 comments, 0 reviews; checks: gate FAILURE, review-evidence FAILURE, app checks SUCCESS. gh run view 37384778212 --json jobs: the failing step is 'Schema snapshot is current (migrations on PGlite; T-QUAL01-02)'; --log-failed: 'supabase/schema.snapshot.sql is stale: first difference at line 6 / committed: -- Rendered by PGlite (Postgres 17.5) ... / migrations: -- Rendered by PGlite (Postgres 18.3)'. gh pr diff 239: @electric-sql/pglite ^0.3.0 -> ^0.5.8, @playwright/test 1.56.0 -> 1.63.0, @supabase/ssr ^0.6.1 -> ^0.12.7, @types/node. grep '#239' in progress.md and decisions.md returns nothing. gh api dependabot alerts: open 0, fixed 93, dismissed 0.

Impact: The version-update channel is stalled: the grouped PR will keep being rebased and keep failing until someone regenerates the snapshot in the same change, and the two 0.x bumps (@supabase/ssr 0.6 -> 0.12, pglite 0.3 -> 0.5) can carry breaking changes that the 'minor and patch' group label hides. The snapshot check is coupled to PGlite's embedded Postgres major, which the records do not state. No security deadline is breached (0 open alerts).

Proposed resolution: Triage #239 in an implementer session Stephen authorizes: split the PGlite bump (regenerate the snapshot in the same commit and record the PGlite/Postgres rendering version in the PRG row), take @playwright/test and @supabase/ssr with the suites run, and record the result as a PRG row citing the PR. Add a line to dependabot.yml or the snapshot header stating that a PGlite upgrade needs 'npm run schema:snapshot' in the same PR (the error text already says so). Consider pinning pglite exactly as @playwright/test is. No DEC row; dependabot-major-prs stays the policy token.

Verification: PR #239 merged or closed with a PRG row naming it; the gate passes on the head; schema.snapshot.sql header shows the new rendering version; dependabot.yml comment updated.

Already tracked: dependabot-major-prs (PRG-201) covers major-version PRs only; PR #239 is a minor/patch group PR and is not in the records.

Verifier note (evidence): One part of the finding is refuted. It says the coupling between the snapshot and PGlite's Postgres version is not stated anywhere. In fact app/supabase/schema.snapshot.sql line 6 says 'a PGlite upgrade that changes the rendering needs a regeneration too', and the gate's error text repeats it, so that part of the proposed resolution already exists. The stalled PR is real and the records are silent on it, but no requirement is breached: there are 0 open Dependabot alerts per the finding, and C-38 deadlines are not affected. Its own category says enhancement, so a severity of medium is inconsistent. Lowered to low.

### F-088 remove_member does not take the project lock that appoint_approver takes, so a concurrent appointment plus removal can leave the project without a usable approver

Severity medium; category verified-defect; confidence medium; observed True; sources: Edge cases, failure paths and concurrency of the protected operations (SQL transition functions, route handlers, domain wrappers, connector worker, race tests)

Requirement: REQ-ACC-02, AC-03, C-14

Location: app/supabase/migrations/0002_admission_and_membership.sql:71-93 (appoint_approver), :114-128 (remove_member), :24-28 (is_current_approver); app/tests/membership.test.ts:87

Evidence: appoint_approver locks the project row only after its checks (`perform 1 from projects where id = p_project for update;` 0002:79) and inserts a membership only `if not is_current_member(p_project, p_user)` (0002:85-87). remove_member takes no lock at all: it checks `exists (select 1 from approver_assignments where ... user_id = p_user and effective_to is null)` (0002:120) and then `update memberships set effective_to = now() where ... user_id = p_user and effective_to is null` (0002:123). is_current_approver requires `and is_current_member(p_project, p_user)` (0002:27). Interleaving under READ COMMITTED: S runs appoint_approver(P, U) while A runs remove_member(P, U); remove_member's approver check sees no open assignment for U (the appointment is uncommitted), appoint_approver sees U as a current member and inserts no membership, both commit: U holds the open approver_assignments row but has no open membership, so is_current_approver(P, U) is false for every gate and the previous approver's assignment is closed. membership.test.ts:87 tests the sequential case only.

Impact: The project has an approver row but nobody who passes is_current_approver: Gate 1, Gate 2, pause/resume, member management and archive export are refused until S appoints again. REQ-ACC-02 says reassignment and removal never leave a project without a valid active approver. The window is one transaction wide and needs S and A acting at the same moment, and S can repair it with another appointment.

Proposed resolution: Add `perform 1 from projects where id = p_project for update;` at the top of remove_member (and add_member) so membership changes serialize with appointments and designations (0027:75 already does this for the evidence reviewer); alternatively make appoint_approver re-open or re-insert the membership under the lock unconditionally. Add a Vitest race (Promise.all of appoint and remove) asserting one current approver who is a current member. C-33 bug path; no spec revision needed.

Verification: New test in app/tests/membership.test.ts: run appoint_approver(P, U) and remove_member(P, U) concurrently from two connections; afterwards `select count(*) from approver_assignments a join memberships m on m.project_id=a.project_id and m.user_id=a.user_id and m.effective_to is null where a.project_id=P and a.effective_to is null` must be 1 in every ordering.

Already tracked: no

Verifier note (evidence): The race is derived from reading the code; it was not executed. PRG-025 notes that PGlite serialises, so a Vitest Promise.all on PGlite would not reproduce it; the proposed verification test needs the staging or remote mode. The window is narrow and S can repair it, but it contradicts REQ-ACC-02 ('never leaves a project without a valid active approver'). Medium is appropriate.

### F-089 Gate checks serialize only on the package row; approver reassignment, membership removal, review recording and contribution declaration are not ordered with the gate's checks, and the AC-18 reassignment test is sequential although its title says 'before commit'

Severity medium; category implementation-drift; confidence medium; observed True; sources: Edge cases, failure paths and concurrency of the protected operations (SQL transition functions, route handlers, domain wrappers, connector worker, race tests)

Requirement: AC-18, C-14, C-11; spec line 160; plan AC map row 18

Location: app/supabase/migrations/0014_gate_overrides.sql:38,47,60-67; 0026_gate2_evidence_conditions.sql:185,194,209-212; 0002_admission_and_membership.sql:79; 0006_packages_review_gate1.sql:199-214 (record_review), :166-178 (declare_contribution); app/tests/gate1.test.ts:91,100-103; app/tests/gate2.test.ts:126-129; sdd/plan/plan.md:219

Evidence: gate1_approve: `perform 1 from packages where id = v_package for update;` (0014:38) then `if not is_current_approver(v_project, p_actor) ...` (0014:47) and the review/contribution checks (0014:60-67), then the decision insert (0014:69-70). appoint_approver locks `projects` (0002:79), not packages; record_review and declare_contribution lock nothing and insert directly (0006:211-212, 0006:176). Each statement in READ COMMITTED takes a fresh snapshot, so appoint_approver (or a blocking record_review) can commit between the gate's check statement and its insert; the decision is then recorded by an actor who was no longer the approver, or over a blocking review whose created_at precedes decided_at. gate2_accept has the same shape (0026:185 lock on packages, :194 approver check, :209-212 review check). The AC-18 test at gate1.test.ts:91 is titled 'reassignment before commit -> 403' but lines 100-103 run appoint_approver and then approve sequentially; gate2.test.ts:126-129 likewise. plan.md:219 promises 'Race Gate 2 with reassignment, replacement approval and retries'.

Impact: AC-18 and C-14 require decisions to resolve 'by authority ... at decision time'; the implementation guarantees this only for the package-level writers (sibling approvals, supersession, handoffs, Gate 2). The remaining window is one statement wide and the result is auditable (timestamps), so no verdict is manufactured, but a hostile reviewer reading the test names and the plan's row 18 would find the reassignment race untested and unlocked. On the path to the first Gate 2 this is a test-claim gap more than a live risk (one organisation, one approver).

Proposed resolution: Lock the project row in gate1_approve and gate2_accept before the authority checks (`perform 1 from projects where id = v_project for update`, taken in a fixed order before the package lock to avoid deadlock with appoint_approver, which should then lock projects then nothing else), and have record_review and declare_contribution lock the package row. Rename or extend the two tests to run appoint_approver and the gate call under Promise.allSettled and assert the ordered outcome. Record the extension as a C-33 bug-path row; the approved text is unchanged.

Verification: gate1.test.ts and gate2.test.ts gain a concurrent reassignment case; read the lock order in 0014/0026 and 0002; `grep -n 'for update' app/supabase/migrations/00{14,26}*.sql` shows the project lock before the package lock.

Already tracked: no

Verifier note (evidence): New: no record tracks the untested and unlocked reassignment race. Add to the evidence that even the Promise.all tests run serialised on PGlite (PRG-025), so a real reassignment race test must run in staging or remote mode. The proposed project-then-package lock order needs care, because appoint_approver currently takes only the project lock.

### F-101 LSN-004 and the closure ledger say the set-role control is missing, but it exists, runs in CI and finds no offender

Severity medium; category records-inconsistency; confidence high; observed True; sources: maintainability, code quality and documentation currency

Requirement: LSN-004; REC-AUDIT-002 F-09; C-41 (lessons carry a control)

Location: sdd/records/lessons.md:19 (LSN-004 row); sdd/records/audit-closure-2026-10-08.md section 4 (LSN-004 row) and section 2 (F-09 row); app/tests/privileges.test.ts:203-230; commit 4095908c

Evidence: lessons.md:19 control column reads "no — written rule only ... At 57d42ec1, `set role` probes are still copied into 11 test files outside app/tests/db.ts", status open, due 2026-10-30. The closure ledger (2026-10-08) repeats "LSN-004 | one role helper in app/tests; check that `set role` appears only there | O | 2026-10-30". At HEAD app/tests/privileges.test.ts:203 is `describe("REC-AUDIT-002 F-09: role changes only in the asRole helper"` with a file sweep over tests/ and e2e/ that fails on any role change outside tests/db.ts and e2e/support/local-supabase.mjs; `git log -S'role changes only in the asRole helper'` shows it added in 4095908c (2026-10-04 13:00 UTC, i.e. 20:00 +07, after 57d42ec1 at 13:23 +07). `grep -rn -iE "set role|set local role" app/tests | grep -v tests/db.ts` returns only two matches that are an UPDATE of a column named role. The test name appears in the stored CI report sdd/records/evidence/ci/f602b0a8.../vitest.json.

Impact: The lessons register and the ledger both claim an open control that has been in force for six days, so the monthly review (2026-11-02) and any Gate 2 reviewer will either chase a non-existent gap or distrust the other rows; it is the exact failure mode REC-AUDIT-003 section 4 warned about, in the opposite direction.

Proposed resolution: Analyst session: add a dated note under LSN-004 naming privileges.test.ts:203-230 and commit 4095908c as the control, set status closed, and add a dated note to the closure ledger rows for LSN-004 and F-09. No DEC row needed (records only); no approved-subject change.

Verification: Read back lessons.md LSN-004 status and the ledger note; `grep -n 'role changes only' app/tests/privileges.test.ts`; the test name in the next stored vitest.json.

Already tracked: LSN-004 is tracked as open; what is new is that the control it names already exists and the register's status is wrong.

Verifier note (evidence): The vitest.json citation was not re-checked. The records, not the control, need the fix. The lessons-register control for C-41 is in place, so medium is acceptable; low would also be defensible because the error is conservative and only overstates what is open.

### F-102 The random tie-break that caused PRG-449 remains in five other functions (created_at desc, uuid id desc)

Severity medium; category implementation-drift; confidence medium; observed True; sources: maintainability, code quality and documentation currency

Requirement: C-33 bug path; PRG-449/PRG-459 (coverage-version-order); none of AC-/REQ- names ordering explicitly

Location: app/supabase/schema.snapshot.sql:1473 (apply_adapter_migration), :4426 (rollback_adapter_migration), :2206 (current_authorization), :2314 (delivery_generated_scope), :2824 (generated_scope_proof); tables adapter_migrations, authorizations, proofs

Evidence: PRG-449 (2026-10-06): "created_at is now() and id is gen_random_uuid(), so two versions of one unit with the same created_at are ordered at random. PGlite clocks tick in milliseconds ... On Postgres the same tie occurs for two versions written in one transaction." PRG-459 fixed only coverage_units (seq column, migration 0032). In the snapshot the same `order by created_at desc, id desc limit 1` picks the latest row of adapter_migrations (lines 1473 and 4426), authorizations (2206: `select state from authorizations where package_id = p_package order by created_at desc, id desc limit 1`) and proofs (2314, 2824). All three tables have `id uuid DEFAULT gen_random_uuid()` and no seq or version column (snapshot CREATE TABLE blocks). adapter_migrations.test.ts calls apply and rollback back to back.

Impact: Under the same millisecond (PGlite) or the same transaction (Postgres), current_authorization can return the older state (authorized instead of withdrawn), apply/rollback can read the wrong last step, and the generated-scope proof can pick an older proof; tests on these paths carry the same latent flake that cost three red runs in PRG-449.

Proposed resolution: C-33 bug path, one implementer session: a migration adding a sequence column (or an insert-order bigserial) to adapter_migrations, authorizations and proofs with backfill by (created_at, id) as 0032 did, the five readers ordered by it, a regression test that ties created_at on purpose (as tests/coverage_order.test.ts does), snapshot regenerated; staging then main under DEC-066. No approved-subject change.

Verification: `grep -n 'order by .*created_at desc, .*id desc limit 1' app/supabase/schema.snapshot.sql` returns none of the five; the new test fails when the reader is reverted; stored report bound to the commit.

Already tracked: no (coverage-version-order was resolved for coverage_units only; the status output lists no item for the other tables)

Verifier note (evidence): Correction: authorizations.state takes 'active'/'paused', not 'authorized'/'withdrawn'; the risk is that current_authorization returns active for a paused package. The bad outcome is inferred from the code pattern. No failure has been observed on these tables, and no AC or stated rule is cited as broken, so 'verified-defect' overstates it. The work departs from the fix pattern PRG-459 set, so 'implementation-drift' fits better. Medium stays, because a misread pause is an authorization control and adapter apply/rollback is on the AC-28 path. Ordering by now(), the transaction start time, can also invert commit order under concurrency, as PRG-459 noted for coverage_units.

### F-118 The compensating controls for one person holding approver, PM, architect, release, custodian and GOD-first are nominal today: Demo has reviewed nothing since 2026-10-06 and the agent reviews are posted and triaged from Stephen's own account

Severity medium; category strategic-concern; confidence high; observed True; sources: Governance practice versus the constitution (C-26..C-41) and the business-analyst rule in AGENTS.md

Requirement: C-34 (compensating controls), C-35, C-36, C-37 (independent agent review), C-11, C-41; DEC-067; LSN-019

Location: sdd/constitution.md:29-30; sdd/records/progress.md:461 (PRG-443); gh api pulls/250..287/reviews; gh api pulls/270..287 (merged_by, requested_reviewers); issue comments "Agent review" on PRs #262..#287 (all by zintaen); sdd/records/audit-closure-2026-10-08.md section 2 rows F-05 and "Matrix 12.9-12.11"

Evidence: Reviews by cyberskill-demo on PRs #250..#287: #250 (empty body), #251 (v0.6 package), #253 (v0.7 package), #255 2026-10-06T02:36:12Z (gold keys) and none after. PRG-443 records on that last review: "the 'Examined' paragraph repeats the reply template given to Stephen in session word for word; the hash lines print ./sdd/... paths, so the command run was not the one shown above them; the review records no per-fixture notes and came 13 minutes after the PR opened" — and DEC-092 froze the fixtures on it the same morning (PRG-444) although LSN-019 says a review counts only with the reviewer's own hash run. Since then 24 pull requests (#256..#265, #270, #271, #273..#276, #278..#283, #285, #287) were authored by zintaen, merged by zintaen, with cyberskill-demo a requested reviewer on each of #270..#287 and no review from him. The 21 "Agent review" comments on the 12 code pull requests since #262 are all issue comments by zintaen (gh api issues/N/comments); the rows record Stephen relaying them ("Stephen: 'review posted'", PRG-600, 607, 612, 617, 625, 629) and deciding what to fix before merging under his "rule A" (PRG-621 onward). No evidence approval by Demo exists (no Gate 2, status.py: 0 verdicts); no Demo mention in progress.md after PRG-575 (2026-10-08 01:26).

Impact: C-34 lists four compensating controls. Of these, only the required CI checks operate independently of Stephen; the C-11 review by Demo has not been needed since v0.7; the "independent" agent review is requested, posted and triaged by the same account that authors and merges, so its independence rests on Stephen's own practice and cannot be shown from the records; and evidence review by Demo has never happened, while his one recorded review carries a caveat that it echoed the template. The first Gate 2 therefore depends on a second person whose practised depth is unknown and whose last activity is five days old.

Proposed resolution: Put to Stephen under DEC-104: (a) exercise Demo's role before the first Gate 2 on a bounded delivery (for example a C-36-depth evidence review of one reported-complete task with Checked: lines and his own hash run), recording it as the first RV of the evidence kind; (b) decide whether the agent review may be posted from a non-author identity (DEC-098 B) so that its independence is visible; (c) restate in standing.md which C-34 controls are live today and which await the first Gate 2. Record as a DEC row; none needs an approved-subject revision.

Verification: A review by cyberskill-demo on GitHub after 2026-10-11 that names what it examined and its findings, read back into a progress row; or a DEC row that records Stephen's choice and the date by which Demo's first evidence review happens.

Already tracked: partly: closure ledger F-05 and Matrix 12.9-12.11 are "judgment" items and say "evidence review by Demo not yet exercised (first Gate 2)"; LSN-009 and LSN-019 are open with Stephen, due 2026-11-02. New here: the zero reviews across 24 merged pull requests since 2026-10-06, the template caveat on the one review that was accepted as the basis of DEC-092, and that every agent review is posted under the author's account

Verifier note (evidence): Lowered from high to medium. Under C-37 and DEC-086, human review of Stephen's pull requests is optional, and the C-11 and evidence reviews apply at Gate 1 and Gate 2. No such gate has happened since v0.7, so Demo's silence violates no clause today. The template caveat on #255 is already recorded in PRG-443 itself, so it is not new. C-37 requires only that the agent review is posted and labelled as not human, not that it comes from another identity. What is new: the count of zero Demo activity across 24 merged pull requests, and the observation that independence of the agent review cannot be shown from the records. It remains a real risk for the first Gate 2.

### F-121 Organization secrets deleted, tokens revoked, Actions permissions and package creation changed by Stephen inside implementer sessions on the agent's recommendation, with no DEC row

Severity medium; category implementation-drift; confidence high; observed True; sources: Governance practice versus the constitution (C-26..C-41) and the business-analyst rule in AGENTS.md

Requirement: C-35, C-26, C-14; standing.md section 7 ("change GitHub or Supabase settings" needs a new DEC row); AGENTS.md line 66

Location: sdd/records/progress.md:719-726 (PRG-701, PRG-704, PRG-705, PRG-706, PRG-707, PRG-708) and :744 (PRG-726); sdd/records/standing.md:128; sdd/records/decisions.md:131-135 (DEC-111..115 do not cover these)

Evidence: PRG-701 opens an implementer session ("Claude (implementer per DEC-041)") and in it: PRG-704 "actions-token-settings done by Stephen ('saved')... default_workflow_permissions read, can_approve_pull_request_reviews false (were write and true)"; PRG-705 "org-secrets: Stephen's answers in session, asked per group with options ... the 12 app-signing secrets 'Dead: delete'; GH_TOKEN and PUSH_TOKEN 'Dead: delete'; NPM_TOKEN 'Dead: delete'; GITLEAKS_LICENSE 'Dead: delete'"; PRG-706 "The 16 organization secrets deleted by Stephen"; PRG-707/708 the three tokens revoked ("on his own report, unverified"). PRG-726 (implementer session): "Stephen allowed private package creation in the organization's settings (his report)". DEC-111/113/114 cover the 18 repository secrets only; no DEC names the 16 organization secrets, the Actions permission change or the package setting. standing.md:128: "Standing prohibitions (no session does these without a new DEC row) ... change GitHub or Supabase settings". Contrast: the same session's team, tag ruleset and environment were made under DEC-112 and DEC-113.

Impact: Irreversible organization-wide actions (deleting 16 secrets that other repositories may have used, revoking three tokens) rest on answers recorded in progress rows written by an implementer, the kind of record C-35 and LSN-005 exist to prevent; the decision log, "the authority", does not show them, and the status tool's authorship check sees nothing because no DEC was written. The actions themselves appear sound (all read back as 0 secrets).

Proposed resolution: Append a DEC row in an analyst session that records the four decisions after the fact with their actor, time, options offered and read-back rows (an after-the-fact record, marked as such; C-17), and reflect it in standing.md section 4 or 5. Add to the revision v0.8 list, or to AGENTS.md, that a settings change made at the agent's suggestion during an implementer session still gets its DEC before the session ends (the implementer ends, the analyst records, as PRG-682/683 did for DEC-111/112).

Verification: decisions.md has a row citing PRG-704..708 and PRG-726; standing.md reflects it; status.py --check passes.

Already tracked: no

Verifier note (evidence): Mitigating: the settings were changed by Stephen himself, not by the session, so the standing-prohibition reading is arguable; the stronger citation is C-35/AGENTS.md (a choice among options was taken and recorded only in implementer rows). Everything else as stated; the tokens' revocation remains unverified per LSN-023, which a retrospective DEC should repeat.

### F-122 SDD_KIT_TOKEN is a classic personal token of the organization admin account, readable by gam's eight writers, with reach beyond the kit and no renewal item for its 90-day expiry

Severity medium; category strategic-concern; confidence medium; observed True; sources: Governance practice versus the constitution (C-26..C-41) and the business-analyst rule in AGENTS.md; also raised as F-010, F-126, F-134

Requirement: C-38, C-30; DEC-110, DEC-115; LSN-010 (no production key in a development environment, carried by cloud-secrets)

Location: sdd/records/progress.md:747 (PRG-729); sdd/records/decisions.md:130 (DEC-110), :135 (DEC-115); sdd/records/standing.md:73-74; status.py open items (no token-expiry item for it; compare cli-token-renewal-2027-01-02)

Evidence: PRG-729: "gam's read-only token made by Stephen (classic token of zintaen, scope read:packages, 90 days, his report) and stored as gam's secret ... SDD_KIT_TOKEN in cyberskill-official/gam, created 2026-10-10T06:31:44Z. gam read back: public ... collaborators who can push: zintaen, duc-minhpham, quang-luu-cyberskill (admin), dylan-cyberskill, lucasvu-cyberskill, quoc-cuongnguyen-stack, leonjames-cyber, Justin-CyberSkill (maintain)". DEC-115 (1) accepts that "any of gam's eight writers (staff) can read SDD_KIT_TOKEN, and through it the private kit". DEC-110 describes the token as "limited to reading packages". zintaen is admin of cyberos and owner-level in the organization (collaborators read-back). The register (standing.md:73-74) repeats the "private kit" framing. grep for a pending token on this expiry: none (cli-token-renewal-2027-01-02 exists for the Supabase token, PRG-174).

Impact: A classic read:packages token is not scoped to one package: it reads every package its owner can read, so the accepted exposure in DEC-115 is wider than the decision text says (inference from GitHub's classic-scope model, not read back). It is the organization owner's credential sitting in a public repository's secrets, reachable by eight accounts, several of whom also hold Write on cyberos. In 90 days (about 2027-01-08) gam's CI stops installing the kit with no item to warn.

Proposed resolution: Put one question to Stephen: replace the classic token with a fine-grained token (or a machine account's token) limited to the sdd-kit package, or keep it and record the full reach explicitly in a DEC that amends DEC-115 (1); either way open pending:kit-token-renewal-2027-01 with owner and due date, and record the expiry date in kit-channel-setup as DEC-110 asks. DEC row needed; no approved-subject revision.

Verification: A DEC row states the token type, package scope and expiry; status.py lists the renewal item; PRG row reads back the gam secret's updated_at after any replacement.

Already tracked: partly: DEC-115 accepts the exposure to gam's writers; the classic-token reach, the owner-account provenance and the missing expiry item are new

Verifier note (evidence): Duplicate of F-126 (same token, same reach argument); merge them, keeping F-122's missing-renewal-item point and F-126's kit.md:19 point (the guide prescribes a classic token for every project). The expiry date is roughly 2027-01-08 if the 90 days run from creation; not read back.

### F-128 No signing-key custody, rotation or revocation procedure: a leaked or lost key cannot be signalled to consumers, and the pinned signer changes only by hand

Severity medium; category spec-gap; confidence high; observed True; sources: The SDD kit as a product for other projects: portability, correctness of the installed form, distribution security (release trust chain, installed workflows, update path, licence, read-only GUI, readiness for kit-pilot 2026-10-30)

Requirement: DEC-105, DEC-108, DEC-112; C-38

Location: docs/guide/kit.md:205; docs/guide/kit-maintainers.md:19-30; sdd/records/progress.md PRG-698; sdd/tools/kit.py:819-823

Evidence: kit.md:205: "A changed signer is a reviewed edit of `kit.signer`; no update changes it." kit-maintainers.md section 4 has no rotation, backup or compromise section. PRG-698: key "made on his Mac with ssh-keygen -t ed25519 (no passphrase ...), the private half never read by the agent; ... stored with gh secret set --env kit-release"; nothing records where the private half lives besides the environment secret (GitHub cannot return it) or whether the Mac copy was deleted. kit.py check_update verifies every newer release "signed by the PINNED key, never a key it names" (kit.py:819).

Impact: Lost key: every consumer must hand-edit kit.signer from an out-of-band message, with no way to tell a genuine new key from an attacker's. Leaked key plus registry write: `update` proposes attacker-signed newer releases and nothing can revoke the trust. The question who may regenerate the key and how consumers verify the new fingerprint is unanswered before the first outside project.

Proposed resolution: Add a key-custody section to kit-maintainers.md (where the private half is kept, who may regenerate, that it is never reused across environments) and record custody in a DEC row; publish the signer fingerprint (SHA256:niAsJxsMTSH8hCUiTmcfNBus8fD7utr7kuk+kNSYWdg per PRG-698) in kit.md section 2 so a first install can compare it out of band; plan a later release where [kit] accepts a list of signers so rotation becomes an update pull request rather than an edit.

Verification: kit-maintainers.md gains a custody and rotation section; kit.md section 2 prints the fingerprint; a DEC row names the key custodian and the rotation rule.

Already tracked: no

Verifier note (evidence): Line anchors are approximate (kit.md 205 sits in section 10; the kit.py comment is in check_update just after line 800). The impact chain 'leaked key plus registry write lets update propose attacker-signed releases' is inference; such a proposal would still arrive as an update pull request. Not tracked anywhere: no open item covers key custody or rotation.

### F-132 Upgrade path: scaffolded workflows carry no kit version stamp and nothing detects template drift, so a template or interface change in a later release can break or silently mis-judge an older project

Severity medium; category spec-gap; confidence high; observed True; sources: The SDD kit as a product for other projects: portability, correctness of the installed form, distribution security (release trust chain, installed workflows, update path, licence, read-only GUI, readiness for kit-pilot 2026-10-30)

Requirement: DEC-103 (upgrade path), DEC-105; kit.md section 12

Location: docs/guide/kit.md:238; sdd/tools/templates/review-evidence-installed.yml:1, 59-66; sdd/tools/sdd_init.py:41-62 (KIT_STEP), 72-82; sdd/tools/kit.py:854-874 (update)

Evidence: kit.md:238: "An update changes `sdd/sdd.toml` and `sdd/kit.py` only. Workflows ... keep the release they were written from; no command updates them from a newer release's templates." Scaffolded headers say "written by sdd_init.py from the installed SDD kit" with no version. The committed review-evidence workflow calls `python3 .sdd/kit/sdd/tools/review_evidence.py` with REPO, PR, AUTHOR, HEAD (lines 59-66) and the gate's KIT_STEP calls `kit.py install --root . --config`; both interfaces are implicit contracts between a committed file and whatever release the pin names. `update` proposes any higher X.Y.Z (newer_versions, kit.py:789-792); no compatibility or semantic-versioning policy is written.

Impact: A project on 0.1.2 that merges a 0.2.0 whose review_evidence.py reads a new variable, or whose status checks assume a new workflow step, keeps running the 0.1.2-era workflow: the check may fail on every pull request (visible) or keep passing with the old meaning (invisible). No one, including status.py, can tell which template version a project's workflows came from.

Proposed resolution: Stamp "kit X.Y.Z" into every scaffolded file header (templates render @@VERSION@@); write the rendered scaffold's hashes into .installed or a committed sdd/kit-scaffold.json so status.py can warn "workflows were written by 0.1.2; the installed release is 0.2.0, run sdd_init.py upgrade --diff"; add that command (print the diff, never overwrite); state in kit.md which changes bump MINOR versus MAJOR and that `update` stops at a MAJOR unless asked.

Verification: test in test_kit_release.py: a scaffold from 0.1.0 checked with a 0.2.0 kit prints the warning; kit.md section 10 and 12 describe the stamp and the upgrade command.

Already tracked: kit.md section 12 states re-rendering as unsupported; no open item plans it and the consequences for the review-evidence interface are not recorded.

Verifier note (evidence): Known and disclosed as unsupported in kit.md section 12, but not tracked as an open item. What is new: DEC-103's stated update path included replacing workflows, which the installed form does not deliver, and the implicit interface between committed workflows and review_evidence.py or kit.py has no version stamp, no drift warning and no semantic-versioning rule. Medium holds because it bites as soon as a second project (gam, due 2026-10-30) takes its first update. Line anchors for kit.py update/newer_versions are approximate.

### F-007 SDD-first (DEC-101) and the read-only GUI (DEC-102) stay inside the single-organization baseline only up to the first outside-organization project; the boundary is not written down, and the gam pilot makes SDD records public before SDD's own GUI has a Gate 2

Severity low; category enhancement; confidence medium; observed True; sources: Strategic alignment with SDD's purpose and CyberOS strategy (baseline destination, sequencing to the first Gate 2, SDD-first and kit distribution, the ai/ workstream, Spec-as-Source, adapters and evaluation)

Requirement: baseline section 1 (single organization, GUI-first, coding external), section 5 steps 2-6 (build, accept, load, then manage a real change in the stable pilot), section 10 (U-04 delegation within Stephen's organization); C-03, C-04; DEC-101, DEC-102, DEC-103, DEC-106, DEC-115

Location: sdd/records/decisions.md DEC-102, DEC-103, DEC-106, DEC-115; sdd/records/standing.md section 3 (lines 46-83); docs/product/baseline-v0.2.md:174-202 (section 5); GitHub repos/cyberskill-official/gam (public, MIT, no sdd/ directory yet)

Evidence: DEC-102 records the agent's facts: "baseline v0.2 is built for one organization (admission by Stephen, D-013; organization-level GOD, D-026; U-04 delegates only within his organization), so serving other organizations from the CyberOS GUI makes CyberOS multi-tenant, a baseline revision". DEC-106: "gam is public, so its own SDD records will be public while the kit stays private". gam API: private false, license MIT, root listing has no sdd/. DEC-103: "customer terms ... needed before the first outside project receives the kit" and kit-licence is open. Baseline section 5 step 6: "Manage a real subsequent SDD change in the stable accepted pilot"; tasks section 14 T-USE01-01 depends on T-SETUP01-02. The gam pilot is a second SDD instance governed by files, started before step 3 (acceptance) of CyberOS's own sequence.

Impact: Within CyberSkill (gam) the reordering is consistent with the baseline: the kit is files and a prompt (section 8), the GUI stays single-organization and read-only outside, and coding stays external. The baseline is left behind the moment an outside organization receives the kit or an interactive GUI, and DEC-101's strategy wording invites that step without naming the revision it needs. Public SDD records in gam also fix the kit's templates and conventions in an MIT repository, which the private-kit decision (DEC-103) did not weigh beyond the one sentence in DEC-106.

Proposed resolution: No baseline revision is needed for gam. Record in standing section 3 one sentence that states the boundary: the kit and SDD-first stay inside baseline v0.2 while every adopting project belongs to CyberSkill and gets only the read-only view; the first outside-organization project, an interactive hosted GUI or any product claim for the kit requires a baseline revision first (DEC-102 already says the second). Stephen confirms whether gam's scaffolded files (templates for AGENTS.md, workflows, sdd/*.md) may carry gam's MIT licence, and closes README-licence (undefined since PRG-001) in the same answer. Needs a DEC row or a register note citing DEC-102/103.

Verification: standing section 3 line present; README-licence resolved in a progress row; kit.md states the licence of scaffolded files.

Already tracked: kit-licence (PRG-582) and README-licence (PRG-001) are open; the explicit boundary statement is not

Verifier note (evidence): The boundary the finding asks for is already in standing section 3 under DEC-102 for the interactive-GUI half; the kit-to-outside-organization half is settled the other way by DEC-102 (allowed now, read-only view). What remains new is one sub-question for kit-licence: the licence of files the kit scaffolds into an MIT repository (kit.md says nothing about it). Downgrade to a low enhancement attached to kit-licence; no DEC row needed beyond that item's closure.

### F-016 Standing register still says "open" for six items the log has resolved, and its frontmatter is three weeks of decisions stale

Severity low; category records-inconsistency; confidence high; observed True; sources: Integrity and consistency of the records and the audit trail; also raised as F-009, F-133

Requirement: standing.md rule line 16 ("Open decisions use the same ids as the pending: tokens in progress.md, so the two views agree"); AGENTS.md arrival protocol step 2

Location: sdd/records/standing.md:6, :50, :62, :71, :72, :75, :77, :97; sdd/records/progress.md:337 (PRG-319), :529 (PRG-511), :250 (PRG-232), :612 (PRG-594), :664 (PRG-646), :719 (PRG-701)

Evidence: standing.md:50 "first-session checks open: cloud-first-session" - resolves:cloud-first-session at PRG-319 (2026-10-05). :62 "the agent review's findings on the rule stay open as pr257-review-findings (PRG-469)" - resolves:pr257-review-findings at PRG-511 (2026-10-07). :71 and :77 "(open: kit-install ...)" - resolves:kit-install at PRG-646 (2026-10-09). :70 "(open: kit-viewer)" - resolves:kit-viewer at PRG-594 (2026-10-08). :75 "(open: legacy-release-env)" - resolves:legacy-release-env at PRG-701 (2026-10-10); gh api environments lists kit-release, Preview, Production only. :97 "spec-debt-DEC-068" - resolves:spec-debt-DEC-068 at PRG-232 (2026-10-04). :6 derives_from "DEC-001 … DEC-052 as of 2026-10-03" while the register covers DEC-115. status.py enforces only that every DEC id appears, not these parentheticals; none of the six ids is in the tool's open list.

Impact: The register is what an arriving agent reads instead of the log; it tells that agent the kit installer, the viewer and the legacy environment clean-up are still undone and that the connector review findings are open, so work could be redone or re-asked.

Proposed resolution: Edit the six lines to "done (PRG-nnn)" and refresh derives_from; optional enhancement: a status.py warning when standing.md contains "(open: <id>)" for an id that is not open in the ledger.

Verification: grep -n 'open: kit-install\|open: kit-viewer\|open: legacy-release-env\|cloud-first-session\|pr257-review-findings\|spec-debt-DEC-068' sdd/records/standing.md shows only closed wording.

Already tracked: no

Verifier note (evidence): Location corrections: the kit-install wording is on lines 71, 72 and 77 (not 71 and 77 only), and lines 71 and 72 also name kit-channel-setup, which is still open, so those lines need a partial edit, not a 'done' replacement. The cited rule (standing.md:16) concerns section 6's open-decision ids, which are consistent; the stale text is outside that table. The frontmatter staleness is real but the register's change log (line 134 onward) carries later dates.

### F-017 Register section 1 omits the fourth ruleset protect-kit-release-tags and its bypass team, which were applied and read back

Severity low; category records-inconsistency; confidence high; observed True; sources: Integrity and consistency of the records and the audit trail

Requirement: DEC-112; LSN-023; standing.md section 1 custody line

Location: sdd/records/standing.md:22-23, :76; sdd/records/progress.md:714 (PRG-696), :745 (PRG-727)

Evidence: gh api rulesets: 24803762 protect-kit-release-tags, target tag, refs/tags/kit-v*, rules creation, update, deletion, bypass_actors [{actor_id 20017017, Team, always}]; org teams: 20017017 = kit-release. PRG-696 read it back on 2026-10-10 00:19; PRG-727 records the first tag push bypassing it as designed. standing.md:23 lists only protect-custody-tags and protect-legacy-v1 under "Since DEC-097 the tags ... get their own rulesets"; :76 (DEC-112) says only "(open: kit-channel-setup)" without "applied, read back PRG-696". Section 1 (:22) states "no bypass actor" for the branch ruleset, which is true, but the register nowhere says that one ruleset now has a bypass team by design.

Impact: A reader of the custody section does not learn that a bypass actor exists on the repository, nor that the kit tag ruleset is in force; low because DEC-112 and PRG-696 hold the facts.

Proposed resolution: Add the ruleset (id, rules, bypass team kit-release holding only Stephen, PRG-696) to section 1 and mark the DEC-112 line applied. Register edit only.

Verification: grep -n '24803762\|protect-kit-release-tags' sdd/records/standing.md returns the section 1 line.

Already tracked: no

Verifier note (evidence): Citations hold. The register line 76 is accurate as a decision statement; what is missing is the applied-and-read-back fact and the ruleset's id in section 1 alongside the other three.

### F-019 LSN-013's evidence cell cites an open item that was resolved five days earlier

Severity low; category records-inconsistency; confidence high; observed True; sources: Integrity and consistency of the records and the audit trail

Requirement: LSN-013; C-41

Location: sdd/records/lessons.md row LSN-013; sdd/records/progress.md:290 (PRG-272)

Evidence: LSN-013 "Control in place?" cell: "archiving new reports is still manual (ci-evidence-archive is open; ledger due 2026-12-15)". PRG-272 (2026-10-05 01:05): "resolves:ci-evidence-archive". The ledger section 4 gives LSN-013 due 2026-11-30, the lessons row also 2026-11-30; the cell's "2026-12-15" matches neither. The tool's open list does not contain ci-evidence-archive.

Impact: The lesson's remaining control (archive each new report before expiry) is real and still manual, but the row points at a closed token and a date that exists nowhere else, so the monthly review cannot find what it should check.

Proposed resolution: A dated Status-changes line under LSN-013 correcting the token reference (manual archiving continues under report-sha256: rows; no open token) and the due date.

Verification: Read the Status-changes line back; grep 'ci-evidence-archive' sdd/records/lessons.md shows it marked resolved at PRG-272.

Already tracked: no

Verifier note (evidence): The '2026-12-15' in the cell is the due date PRG-205 gave the token when it was opened, so it is not invented, only stale after PRG-272 closed the token. Correction is a dated Status-changes line as proposed.

### F-029 AC-12's second clause is asserted by a tautology and AC-23's forged-authority clause has no test while F-01 (T-PORT01-03 in scope or not) stays undecided

Severity low; category enhancement; confidence high; observed True; sources: Specification to tests traceability (AC-01..AC-42, REQ ids, plan section 6 verification map, spec section 13 UI states, e2e smoke scope, PRG binding rows vs test files)

Requirement: AC-12 (editing the export cannot change the official record), AC-23 and REQ-EXP-04 (trusted recovery rejects forged authority); T-GUI03-05, T-PORT01-02, T-PORT01-03; F-01

Location: app/tests/exports.test.ts, describe 'AC-12 identified task bundle' first case (comment 'there is no import path'); sdd/records/standing.md section 6 F-01 row; status.py open items F-01 (9 days)

Evidence: The AC-12 test exports a bundle and then asserts the revision row still has the same digest and status 'approved' without editing or re-importing anything; its own comment says "there is no import path". grep -rn forged app/tests finds adapter and session cases only, none for recovery import. T-PORT01-03 has no progress row; F-01 is listed in standing section 6 as Stephen's open decision since PRG-006 and work proceeded on 'no' (PRG-042).

Impact: Low at this stage: with no importer the record cannot be changed by an edited export. The assertion will stay green and misleading once T-PORT01-03 adds an import path, and AC-23 (B) cannot close without that task.

Proposed resolution: Decide F-01 (a DEC row); when T-PORT01-03 is built, replace the tautology with an import of an edited bundle that is refused and leaves the record unchanged, and add the forged-authority recovery case. Until then, mark the AC-12 case as a placeholder in its title.

Verification: F-01 resolved in the decision log; exports.test.ts contains an import-refusal case.

Already tracked: F-01 open (standing section 6); the tautology itself is not tracked

Verifier note (evidence): The grep for 'forged' also hits adapter_migrations.test.ts and projections.test.ts, not only adapter and session cases; none concerns recovery import, so the point stands. The test's own comment already states why the assertion is weak, which blunts the 'misleading' impact.

### F-030 app/tests/reports/README.md still calls the concurrent race 'a pending check' although PRG-051 resolved AC-08-parallel and AC-18-parallel and staging runs race for real

Severity low; category records-inconsistency; confidence high; observed True; sources: Specification to tests traceability (AC-01..AC-42, REQ ids, plan section 6 verification map, spec section 13 UI states, e2e smoke scope, PRG binding rows vs test files)

Requirement: AC-08, AC-18; PRG-051; T-QUAL01 docs obligations (C-40 docs:)

Location: app/tests/reports/README.md lines 3-5; sdd/records/progress.md PRG-051

Evidence: README: "the true concurrent race (parallel API calls against a Supabase branch) is a pending check." PRG-051 (2026-10-02): "AC-08 double save and AC-18 double approval raced on separate connections ... resolves:AC-08-parallel resolves:AC-18-parallel"; tests/db.ts openRemote uses a pg pool (max 8) and vitest.config.mts documents remote mode; PRG-291 and PRG-511 ran the whole suite remotely.

Impact: A reader of the test directory is told the race evidence is missing; a hostile reviewer would cite it against AC-18.

Proposed resolution: Update the README to describe PGlite serialisation and the remote-mode pool, citing PRG-051 and the staging MANIFEST rows. Docs only.

Verification: Read the README.

Already tracked: no

Verifier note (evidence): The README text also predates the AC-18 remote race detail; the 'separate connections' race on staging is additionally evidenced by the stored 9f2b8f97 staging report row (ci/MANIFEST.md line 56), which the README update can cite.

### F-032 AC-22 (B) has no test that names it and no task but T-READY01-01; the only exercise is a mini native loop inside the AC-24 toggle test

Severity low; category enhancement; confidence high; observed True; sources: Specification to tests traceability (AC-01..AC-42, REQ ids, plan section 6 verification map, spec section 13 UI states, e2e smoke scope, PRG binding rows vs test files)

Requirement: AC-22, REQ-ADP-01, REQ-J02-05; plan section 6 row 22 (V03, due F); T-READY01-01

Location: app/tests/adapter_toggles.test.ts lines 55-64 (neither enabled case, criterion id string 'AC-22'); sdd/tasks/tasks.md section 14 T-READY01-01 (AC-01-18, AC-22-31)

Evidence: grep -rl 'AC-22' app/tests app/e2e app/src returns only adapter_toggles.test.ts, where 'AC-22' is a criterion id in revision content, not a test of the criterion. The 'neither enabled' case exports a bundle and an archive and approves one revision; it does not touch policy references, traceability, manual submissions or AI outage. The e2e smoke runs with both adapters off and AI unavailable (the AC-22 situation) but no record labels it as AC-22 evidence.

Impact: Bounded: due at milestone F and consistent with T-READY01-01 not started. The risk is that the smoke is later cited for AC-22 without the policy-reference and traceability parts.

Proposed resolution: When T-READY01-01 is planned, name the AC-22 deciding test explicitly (plan row 22) and either extend the smoke with a labelled native-only run that also opens the trace and a lesson, or add a labelled Vitest case. No subject change.

Verification: A test or e2e spec whose title names AC-22 and asserts policy references, trace and a manual submission with adapters disabled.

Already tracked: no (T-READY01-01 not started; no item)

Verifier note (evidence): Category corrected from spec-gap to enhancement: plan row 22 states the deciding test in prose and the spec names AC-22 under REQ-ADP-01 and REQ-J02-05, so the approved text is not silent; what is missing is a test that names the criterion, due only at milestone F. The e2e smoke running with adapters off was not examined here.

### F-037 is_current_member(uuid, uuid) is executable by authenticated with caller-chosen arguments, giving a membership oracle for any (project, user) pair

Severity low; category spec-gap; confidence high; observed True; sources: authorization, security and secrets

Requirement: C-07, AC-02 (direct requests)

Location: app/supabase/migrations/0012_function_execute_lockdown.sql:8-10; 0025_privilege_lockdown.sql:47; app/supabase/migrations/0001_schema_v0_people_and_drafts.sql:86-93; app/tests/privilege-catalog.ts:67-68

Evidence: `grant execute on function is_current_member(uuid, uuid) to authenticated` (0012:10, re-granted 0025:47) because RLS policies evaluate it as the calling role. The function is security definer and takes p_user as a parameter (0001:86-93), so a session JWT can call /rest/v1/rpc/is_current_member with any project id and any user id and learn whether that user is a current admitted member, without being a member itself. The catalog reason says it "grants nothing by itself" (privilege-catalog.ts:68).

Impact: Bounded: project ids and other users' ids are not enumerable by a non-member (projects and users rows are RLS-filtered), so the oracle needs ids obtained elsewhere. Still a direct-request probe of membership that a hostile reviewer will list.

Proposed resolution: Replace the policy predicate with a wrapper that binds the user to auth.uid() inside the function (for example is_member_here(p_project) := is_current_member(p_project, auth.uid())), grant EXECUTE on the wrapper only, and revoke it from the two-argument helper; update the catalog entry and the 0012/0025 comments. No spec revision needed.

Verification: Sweep test shows EXECUTE on the wrapper only; a test under asRole('authenticated') calling is_current_member(project, other_user) gets permission denied while policies still work.

Already tracked: no

Verifier note (evidence): Catalog citation holds at privilege-catalog.ts:67-68. Not examined: an actual rpc call against staging. PRG-056 and PRG-343 already record the grant as the one deliberate exception; what is new is that the second argument is caller-chosen.

### F-038 fromPostgres maps every untagged database error to 422 and forwards the raw Postgres message; handoff routes pass unvalidated ids to SQL

Severity low; category enhancement; confidence high; observed True; sources: authorization, security and secrets; also raised as F-093

Requirement: architecture section 3 fixed error taxonomy (cited by errors.ts:1); none of AC-01..42 directly

Location: app/src/domain/errors.ts:12-19; app/src/app/api/v1/handoffs/[handoffId]/route.ts:8; app/src/app/api/v1/handoffs/[handoffId]/verify/route.ts:9; app/src/domain/handoffs.ts:33-35

Evidence: errors.ts:18: `return new DomainError("UNPROCESSABLE", m.replace(/^.*ERR_UNPROCESSABLE:?\s*/, ""))` is the fallthrough for any message without an ERR_ tag, so unique violations, type-cast failures and genuine server faults become 422 with the database text in `message`. The two handoff GET routes pass `handoffId` straight to the rpc (route.ts:8, verify/route.ts:9) and handoffs.ts:33-35 does no requireUuid, so a non-UUID path segment produces a 422 carrying "invalid input syntax for type uuid" from Postgres.

Impact: Internal error text (constraint names, column types) reaches authenticated clients and real server faults are reported as client errors, hiding them from the 500 path and its console.error. Minor disclosure; no authorization effect.

Proposed resolution: Validate ids in the handoff routes with requireUuid; in fromPostgres map only messages that carry an ERR_ tag to 4xx and raise a generic 500 (logged server-side) for everything else. Bug-path fix, PRG row.

Verification: GET /api/v1/handoffs/not-a-uuid returns 422 with the fixed message from requireUuid; a seeded unique violation in a test returns 500 {error: INTERNAL} and the message is in the server log only.

Already tracked: no

Verifier note (evidence): Category corrected to enhancement: no AC or architecture clause requires untagged errors to be 500. Several other [id] routes also lack requireUuid in the route file (grep -rL requireUuid listed 15); whether their domain functions validate was not examined.

### F-039 Sign-out is a GET with SameSite=Lax cookies, so any site can force a logout by top-level navigation

Severity low; category enhancement; confidence high; observed True; sources: authorization, security and secrets

Requirement: AC-37 (cookie attributes are met); REQ-SEC-01; none requires sign-out to be unforgeable

Location: app/src/app/auth/signout/route.ts:5-10; app/src/db/server.ts:42; sdd/records/progress.md PRG-267

Evidence: `export async function GET(req)` revokes the session and clears cookies (signout/route.ts:5-9). sessionCookieOptions sets sameSite "lax" (server.ts:42), which attaches cookies to cross-site top-level GET navigations. PRG-267 records that a prefetch of this link already logged every user out in production builds, fixed by making it a plain link.

Impact: Nuisance only: a third-party page or a crafted link can end a user's session; no data or authority is gained, and state-changing routes are POST with JSON bodies, which Lax does not carry cross-site.

Proposed resolution: Serve sign-out as POST from a form, or keep GET and refuse when the Sec-Fetch-Site header is cross-site. Optional.

Verification: A cross-site navigation to /auth/signout no longer clears the session; the e2e smoke still signs out through the UI.

Already tracked: no

Verifier note (evidence): Citation correction: sameSite is at server.ts:38-40, not :42. The verification text says 'the e2e smoke still signs out through the UI', but app/e2e/fixtures.ts:89-92 signs out by clearing cookies in the Playwright context, not through the sign-out link, so a POST change would not be covered by the current smoke without a new step.

### F-047 Evidence-reviewer invariants are enforced one-way: appoint_approver may appoint the current evidence reviewer and remove_member leaves a removed member's designation current

Severity low; category verified-defect; confidence high; observed True; sources: Data model, state model and migrations (ADR-001; architecture sections 2-3; spec sections 4-7; 35 migrations; schema snapshot; transition tests); also raised as F-098

Requirement: spec section 2 actor E (a member who is not the approver), REQ-ACC-07, AC-41, DEC-073

Location: app/supabase/migrations/0002_admission_and_membership.sql:71-93 (appoint_approver, the only definition) and :114-128 (remove_member); 0027_assessments_by_evidence_reviewer.sql:47-62, 79-81, 123-131

Evidence: designate_evidence_reviewer refuses the current approver (0027:79-81), but appoint_approver (defined once, 0002:71-93; grep shows no later redefinition) has no check against the current evidence reviewer. evidence_reviewer_at() (0027:47-51) and current_evidence_reviewer() (0027:59-62) read the designation table without a membership or approver condition, while is_current_evidence_reviewer requires membership and record_assessment then refuses the approver (0027:129-131). remove_member closes memberships only (0002:123).

Impact: After S appoints the reviewer as approver, or removes the reviewer from the project, the delivery view still shows a designated reviewer, evidence_reviewer_at() is non-null so record_assessment's first guard passes, and the second guard refuses everyone: Gate 2 is blocked with no row saying why until S re-designates. Fails safe, but silently.

Proposed resolution: appoint_approver refuses (422) when p_user is the current evidence reviewer; remove_member ends the designation (effective_to, ended_by) in the same transaction; current_evidence_reviewer and assessment_refusal report a lapsed designation. C-33 bug path.

Verification: Tests in assessments.test.ts: appointing the reviewer as approver is refused; removing the reviewer ends the designation and the delivery view shows none designated.

Already tracked: no

Verifier note (evidence): assessment_refusal (0027:103-113) follows the same guard order, so the UI message in the appointed-reviewer case reads 'The approver does not assess the evidence it accepts' for the reviewer and 'Only the project's evidence reviewer records' for everyone else, with the delivery view still naming a designated reviewer; the silent-block description is accurate.

### F-048 Ready revisions whose predecessor was superseded stay ready forever and keep appearing as waiting for a Gate 1 decision

Severity low; category spec-gap; confidence high; observed True; sources: Data model, state model and migrations (ADR-001; architecture sections 2-3; spec sections 4-7; 35 migrations; schema snapshot; transition tests)

Requirement: spec section 5 Eligibility label (out of date: superseded scope), AC-36 (resume lists exactly the items waiting on the user), AC-14

Location: app/supabase/migrations/0014_gate_overrides.sql:56-58; 0018_gate2.sql:151-156 (resume_view decide items); 0016:95-97 (out-of-date derived for submissions only)

Evidence: gate1_approve refuses a revision whose predecessor is not the current approved revision (0014:56-58) and supersedes only the previous current revision (0014:71); nothing moves a sibling ready revision out of status ready. resume_view lists every ready revision without a Gate 1 decision as `Ready for your Gate 1 decision` (0018:152-156). The spec's out-of-date label is computed only for submissions (submission_blockers, 0016:95-97); revision_view, package_view and resume_view expose no such flag for revisions.

Impact: After one of two competing revisions is approved, the other is a dead end the approver is told to decide and cannot; the state model in spec section 5 names the condition but the schema never derives it for revisions.

Proposed resolution: Derive `out_of_date` (status in draft/ready and predecessor_id is distinct from packages.current_approved_revision) in revision_view, package_view and resume_view, exclude such revisions from the decide items and show the label; no schema change. C-33 bug path or a small task.

Verification: Test: approve r2 while r3 (same predecessor) is ready; resume_view for the approver no longer lists r3 and revision_view(r3).out_of_date is true.

Already tracked: no

Verifier note (evidence): The spec line is 137 (Eligibility label row of the §5 state table), not a numbered subsection; the behaviour and the absence of any derivation for revisions are as described.

### F-050 Bind-record fields the spec names (performer, observation time) are nullable and unvalidated; the delivered output digest is optional

Severity low; category spec-gap; confidence medium; observed True; sources: Data model, state model and migrations (ADR-001; architecture sections 2-3; spec sections 4-7; 35 migrations; schema snapshot; transition tests)

Requirement: spec section 7 step 2 (bind with performer, tool/environment, observation time and claimed provenance), AC-15, AC-23

Location: app/supabase/migrations/0016_deliveries_submissions.sql:27, 47-58, 154-163, 184-186

Evidence: evidence_items.performer and observed_at are nullable (0016:56-57) and submit_delivery validates criterion_id, result and summary only (0016:154-163); observed_at is cast with `(x->>'observed_at')::timestamptz` (0016:185), so a malformed value surfaces as a raw Postgres datatype error mapped to 422 by fromPostgres. submissions.output_sha256 is optional (0016:27), so the exact delivered version is identified by output_ref text alone unless the submitter supplies a digest.

Impact: A submission can satisfy AC-15 with evidence items that carry no performer or observation time, which spec section 7 lists as part of the bind record; whether that is acceptable is a product reading, not a code question.

Proposed resolution: Stephen decides whether performer and observed_at are mandatory (then NOT NULL plus validation in submit_delivery with a domain message) or optional (then a note in spec section 7 at the next revision). Record as a spec-debt token under a DEC row; no code change until decided.

Verification: If mandatory: a submit without performer or observed_at is refused with a domain 422 message; snapshot shows NOT NULL.

Already tracked: no

Verifier note (evidence): The optional output_sha256 half is already disclosed in PRG-121 and adds nothing; the new part is the nullable, unvalidated performer and observed_at and the raw datatype error path. Also observed: evidence_items has no column for 'tool/environment' or 'claimed provenance' at the item level (tool_label is per submission, check_ref is the nearest field), which widens the same spec-section-7 question.

### F-061 Client fetch helpers in the discovery screens parse JSON unguarded, swallow failures silently and remove context selections optimistically without rollback

Severity low; category verified-defect; confidence high; observed True; sources: API surface, UI behaviour and accessibility

Requirement: REQ-J02-03 and AC-05 (the shown selected context must be what is sent), REQ-J02-04; spec section 13 row 1

Location: app/src/app/projects/[projectId]/discovery/[conversationId]/Discovery.tsx:11-14, 37-47; app/src/app/projects/[projectId]/discovery/[conversationId]/ContextAndRequest.tsx:44-47; app/src/app/projects/[projectId]/drafts/[draftId]/DraftEditor.tsx:19

Evidence: Discovery.tsx:13 'body: await r.json()' and DraftEditor.tsx:19 'await res.json()' have no catch, unlike src/ui/api.ts:6 which guards it; a non-JSON response (HTML error page, network failure) rejects inside an onClick handler with no user message. queueQuestion (37-40), addAssumption (41-44) and setAssumption (45-47) show nothing on failure. ContextAndRequest.tsx:44-47 remove(): 'await fetch(..., { method: "DELETE" }); setSelections((s) => s.filter(...))' drops the row whatever the status, so a 403/404/422 leaves the server selection in place while the list no longer shows it; the captured request (line 80) would still reveal it, which bounds the impact.

Impact: Users get no feedback on failed manual actions and may believe a reference was removed from the AI context when it was not; bounded by the inspectable captured request and the USD 0 cap.

Proposed resolution: Use the shared api() helper in these components; check r.ok before mutating local state; surface failures in the existing role="status" paragraph. No DEC needed.

Verification: Component test stubs DELETE context with 403 and asserts the selection stays listed with a message; grep shows no unguarded 'await r.json()' outside src/ui/api.ts.

Already tracked: no

Verifier note (evidence): Citation refinements: remove() is lines 43-46 (not 44-47); cancel() at line 33 is a fourth unguarded parse. Spec section 13 row 1 was not examined by me; the REQ-J02-03/AC-05 basis is confirmed.

### F-062 No list route or view paginates; every screen loads whole collections

Severity low; category enhancement; confidence high; observed True; sources: API surface, UI behaviour and accessibility

Requirement: none: spec, plan and architecture are silent on pagination (grep paginat/page size returns nothing); relevant to the kit distribution and AC-01 persistence at scale only

Location: app/src/app/api/v1/projects/route.ts (GET), projects/[projectId]/drafts/route.ts (GET), projects/[projectId]/coverage/route.ts (GET), supabase migrations view functions project_view, package_view, delivery_view, resume_view

Evidence: grep -rn -i 'limit|offset|cursor|page' app/src/app/api app/src/domain (excluding rate and allowance) returned nothing; resume_view limits only 'recent' to 5 (0015 line with 'limit 5'); package_view returns all revisions, progress rows, exports and lessons; delivery_view returns every submission with full evidence and history.

Impact: None for the single-organization pilot; for a kit customer with hundreds of progress rows or submissions the package and delivery pages grow without bound and the resume view scans every project on each home load.

Proposed resolution: Note it in the kit's known limits (docs/guide/kit.md) now; design cursors for package_view progress and delivery_view submissions when a second organization is onboarded. No DEC needed now.

Verification: kit.md lists the limit; later, a route test for a cursor parameter.

Already tracked: no

Verifier note (evidence): The resume view's limit also appears in 0018_gate2.sql:234 (the later redefinition), so the citation should name 0018 as the current definition.

### F-068 CODEOWNERS and both review-evidence workflows state a code-owner control that the ruleset does not have

Severity low; category records-inconsistency; confidence high; observed True; sources: SDD tooling, CI workflows and the kit as control mechanisms; also raised as F-135

Requirement: LSN-023 (GitHub facts only from read-back), DEC-097 item (3), AGENTS.md:53

Location: CODEOWNERS:1-3; .github/workflows/review-evidence.yml:5-6; sdd/tools/templates/review-evidence-installed.yml:8-9; gh api repos/cyberskill-official/cyberos/rulesets/24409527

Evidence: CODEOWNERS:1-3: "The branch ruleset requires a code-owner approval on every pull request into impl/first-wave. A PR's author can never approve it: Stephen's PRs are approved by Demo, and Dependabot's PRs by Stephen or Demo." Ruleset read back: "require_code_owner_review":false, "required_approving_review_count":0. DEC-097 (3): "a CODEOWNERS file is allowed now as the suggested-reviewer list only". review-evidence.yml:5-6 and the shipped template line 8-9 say "protect /.github/ with CODEOWNERS" as the closing control. CODEOWNERS last changed 80abdca9 (2026-10-04), before DEC-086 removed the approval requirement (standing.md:177, :179). sdd.toml:111 makes Stephen's PRs exempt, contradicting "Stephen's PRs are approved by Demo".

Impact: A reader of the repository (a reviewer, a kit adopter reading the shipped template, or an auditor) is told a control exists that does not; the shipped template tells adopters to protect /.github/ without saying how in the scaffold (docs/guide/kit.md:169 does), so the kit's own gate carries the same unclosed hole into every project.

Proposed resolution: Rewrite the CODEOWNERS comment to DEC-097's wording (suggested reviewers only until v0.8; the exemption of zintaen); in review-evidence.yml and the template, say plainly that a pull request can edit the workflow and that only a ruleset rule (required approval or code-owner review on /.github/) closes it; add that step to docs/guide/kit.md section 7 as mandatory. Records-only change, PRG row.

Verification: grep -n "requires a code-owner approval" CODEOWNERS returns nothing; the three files name the ruleset setting an adopter must turn on.

Already tracked: DEC-097 records the facts; the three file texts still contradict them (not listed in kit-docs-audit-2026-10-10.md)

Verifier note (evidence): The records (standing.md:66, DEC-097 (3)) state the true position, but the CODEOWNERS file comment still states a control that does not exist, and nothing tracks that the file text should be corrected. The template phrase is incomplete rather than wrong (kit.md:169 covers it), so that half is weaker.

### F-069 precheck.sh declares the gate will pass after silently skipping Semgrep and the secret scan, and the two no longer match step for step

Severity low; category implementation-drift; confidence high; observed True; sources: SDD tooling, CI workflows and the kit as control mechanisms

Requirement: PLAN-RW-001 choice B (precheck = same checks as the gate), T-QUAL01-03, docs/guide/local-ci.md:5-9

Location: sdd/tools/precheck.sh:9-12, :20-27, :73-75, :80; .github/workflows/sdd-gate.yml:229-237; docs/guide/local-ci.md:8

Evidence: precheck.sh:26: `echo "semgrep not installed (pipx install semgrep==1.179.0) — CI will still scan"`; line 74 the same for gitleaks; line 80 unconditionally prints "precheck passed — the sdd gate should pass on GitHub too." and exits 0. Line 20: `SEMGREP="${SEMGREP:-semgrep}"` runs whatever version is on PATH while the gate pins 1.179.0 in a venv (sdd-gate.yml:231-234). precheck.sh:9-12 has a backup-file step (T-QUAL01-03) that the gate does not run; the gate's legacy_tip base comparison (sdd-gate.yml:122-134) has no local counterpart (status.py covers form and ancestry only). local-ci.md:8 lists "records check, docs check, fixture tests, audit, secret scan, typecheck + tests" and omits ESLint, Semgrep and the schema snapshot.

Impact: A session that lacks semgrep or gitleaks reads "precheck passed" and pushes; the gate then fails on a Semgrep finding or a secret, which has cost rounds on earlier pull requests. A committed *.bak passes the gate though precheck would have caught it locally.

Proposed resolution: Make precheck.sh print "precheck passed (partial: semgrep, gitleaks not run)" and exit 2 when a scanner is missing unless --allow-partial; add the backup-file find to the gate's records step; update local-ci.md's list. PRG row; no revision needed.

Verification: Run `PATH=/usr/bin:/bin sdd/tools/precheck.sh --skip-app` on a machine without semgrep: the last line names the skipped scanners and the exit code is non-zero; `grep -n 'name: .*backup' .github/workflows/sdd-gate.yml` finds a step.

Already tracked: no

Verifier note (evidence): T-QUAL01-03 (tasks.md:237) only removes the ignore patterns so backups show in git status. It does not require a gate step, so the missing backup check in the gate is drift from precheck's 'same checks' claim, not from the task. The claim that missing scanners 'has cost rounds on earlier pull requests' is inference and was not observed. local-ci.md:11 does say the secret scan is skipped without gitleaks.

### F-070 Semgrep rule packs and the pip install are fetched unpinned at run time, and the repository does not require SHA-pinned actions

Severity low; category strategic-concern; confidence high; observed True; sources: SDD tooling, CI workflows and the kit as control mechanisms

Requirement: DEC-071 (sast-semgrep), ADR-008, REC-AUDIT-002 F-03 (actions pinned by commit), RW-SAFE-04

Location: .github/workflows/sdd-gate.yml:234-237; gh api repos/cyberskill-official/cyberos/actions/permissions

Evidence: sdd-gate.yml:234: `pip install --quiet "semgrep==${SEMGREP_VERSION}"` (no --require-hashes; transitive dependencies unpinned); line 236: `--config p/typescript --config p/react --config p/nextjs --config p/secrets --config p/python` are registry packs resolved from semgrep.dev on each run (only the engine version is pinned). Actions settings read back: "sha_pinning_required":false, "allowed_actions":"all"; the SHA pins exist only in the files.

Impact: The gate's verdict on an unchanged commit can change when a community pack changes, and the gate is unavailable when semgrep.dev is; a pull request can add an action by tag and nothing in the gate refuses it (only review would). Bounded: the engine is pinned, metrics are off, and the packs are read-only inputs.

Proposed resolution: Vendor the five packs as files under .github/semgrep/ refreshed by a dated commit (or pin by `--config r/<pack>@<commit>` where the registry supports it); pin pip with a hashes file; turn on "Require actions to be pinned to a full-length commit SHA" in repository settings and read it back. Operations change, PRG row.

Verification: gh api repos/cyberskill-official/cyberos/actions/permissions shows sha_pinning_required true; the Semgrep step's --config arguments name files in the repository.

Already tracked: no

Verifier note (evidence): This is new relative to the records. The F-03 closure counts pins in the files, but no setting stops a pull request from adding a tag-referenced action, and the rule packs float. It does not violate an approved criterion, so it stays a low strategic concern.

### F-071 The shipped kit-update template asks adopters for a personal access token as a repository secret, which any writer's workflow on any branch can read

Severity low; category spec-gap; confidence medium; observed True; sources: SDD tooling, CI workflows and the kit as control mechanisms

Requirement: DEC-107, DEC-108 (kit distribution), kit-release.yml:6-7 (the kit's own rule on repository secrets)

Location: sdd/tools/templates/kit-update.yml:9-12, :68-70, :81; docs/guide/kit.md:19, :168, :193

Evidence: kit-update.yml:81: `GH_TOKEN: ${{ secrets.SDD_KIT_PR_TOKEN || github.token }}` in a job with `contents: write` and `pull-requests: write` (lines 68-70); lines 11-12: "SDD_KIT_PR_TOKEN, when set, is a personal access token". kit.md:19: SDD_KIT_TOKEN is "a classic GitHub personal access token with only the read:packages scope ... as the repository secret". kit-release.yml:6-7 states the kit's own reasoning: a repository secret "reaches every workflow any writer pushes on any branch". kit.md:168 gives no scope or expiry guidance for SDD_KIT_PR_TOKEN and does not mention an environment.

Impact: In an adopting project, a writer can exfiltrate the PR token (and the package-read token) through a workflow on their own branch; with a classic PAT the blast radius is the token owner's scopes. The kit's own release workflow avoids this pattern, but the template it ships does not say so.

Proposed resolution: In the template and kit.md section 7: recommend a fine-grained token limited to the one repository with pull requests: write and contents: write and a short expiry, placed in an environment named in the propose job; say in one sentence why a repository secret is weaker. Template change, PRG row.

Verification: templates/kit-update.yml propose job carries `environment:` and the guide names the token's scopes and expiry.

Already tracked: no

Verifier note (evidence): Mitigations exist. kit.md:19 says ghcr.io does not accept fine-grained tokens for packages and limits SDD_KIT_TOKEN to read:packages. Section 7 item 1 offers the package access grant instead of a secret for private repositories, and the PR token is optional. The gap is the missing scope, expiry and environment guidance for SDD_KIT_PR_TOKEN. Line citation kit.md:193 was not checked.

### F-073 test_kit_release.py's signer-key refusal test is permanently skipped in this repository, so the lead's '1 skipped' is a check CI never runs here

Severity low; category enhancement; confidence high; observed True; sources: SDD tooling, CI workflows and the kit as control mechanisms

Requirement: none: a test hygiene point (review 6078274992 nit-c-R)

Location: sdd/tools/test_kit_release.py:71-80; .github/workflows/sdd-gate.yml:214; .github/workflows/kit-release.yml:68

Evidence: test_kit_release.py:72-74: `if subprocess.run(["git", "-C", str(HERE), "ls-files", "--error-unmatch", "kit-signer.pub"], ...).returncode == 0: self.skipTest("the signer key is committed in this tree")`; sdd/tools/kit-signer.pub is committed (cat shows the ssh-ed25519 line), so the assertion `assertRaisesRegex(SystemExit, "not committed")` on kit_release.main build never executes in the gate (line 214) or in the release build (kit-release.yml:68). Other skips are environmental (ssh-keygen, gitleaks, tomllib, root).

Impact: The guard that a release never ships an uncommitted signer key is untested wherever the key is committed, which is the only place releases are built.

Proposed resolution: Run the test against a temporary clone of the repository with the key removed from the index (or monkeypatch kit_release.tracked), so it executes here; PRG row.

Verification: python3 -m unittest sdd/tools/test_kit_release.py reports 0 skipped on a machine with ssh-keygen.

Already tracked: no

Verifier note (evidence): The skipped test also covers the --no-replace-objects assertion, so the replace-refs half of nit-c-R goes untested in this tree as well. kit_release.tracked (line 29) is a usable monkeypatch seam for the resolution.

### F-074 The shipped kit-update template needs Python 3.11 (tomllib) while the kit promises 3.10; CI tests no 3.10 interpreter

Severity low; category implementation-drift; confidence high; observed True; sources: SDD tooling, CI workflows and the kit as control mechanisms

Requirement: LSN-015 (open, due 2026-10-16), docs/guide/kit.md:18

Location: sdd/tools/templates/kit-update.yml:89; sdd/tools/test_kit_release.py:293; .github/workflows/sdd-gate.yml:214; docs/guide/kit.md:18

Evidence: kit-update.yml:89: `python3 -I -c 'import tomllib; k = tomllib.load(open("sdd/sdd.toml", "rb"))["kit"]...'` in the propose job (runs on ubuntu-24.04, Python 3.12). test_kit_release.py:293 skips with "the step reads sdd.toml with tomllib (python3 >= 3.11, as on ubuntu-24.04)". kit.md:18: "Python 3.10 or later ... on 3.10 with a built-in parser". sdd-gate.yml has no setup-python step; LSN-015's control column says the gate should run the tool tests under 3.10 (status: partly).

Impact: Bounded: the template runs only on GitHub-hosted ubuntu-24.04. An adopter on a self-hosted runner with Python 3.10 would see the propose job fail after a verified update was found. Adds one item to LSN-015's scope.

Proposed resolution: When LSN-015's 3.10 job is added, either read the two values in the propose job with the kit's subset parser (python3 -I sdd/kit.py already parses the pin) or state the 3.11 requirement for the update workflow in kit.md section 7.

Verification: LSN-015 row's status moves to yes with the gate showing a Python 3.10 matrix entry, and templates/kit-update.yml:89 no longer imports tomllib or kit.md states the floor for that workflow.

Already tracked: LSN-015 (open); the template line is new information

Verifier note (evidence): The template line is new relative to LSN-015. This is an adopter-facing promise (kit.md:18) that the shipped workflow does not keep on a 3.10 runner, so it is low rather than info.

### F-079 Every gating and operating step needs Stephen personally; the backup operator has no recorded access to any account, and nothing tracks the gap

Severity low; category strategic-concern; confidence high; observed True; sources: Operational readiness and the path to the first Gate 2

Requirement: plan section 3.2 Controls row ('>=2 owners on both accounts; 2FA recovery codes in custody'), DEC-018 (backup operator Demo), runbook section 0 and section 5(f), C-26, DEC-066, DEC-079

Location: sdd/plan/plan.md:75; sdd/plan/ops/runbook.md:11,18,51; sdd/plan/ops/environment.md:42; sdd/plan/ops/cloud-sessions.md:74-98; sdd/records/decisions.md:38 (DEC-018); grep results over progress.md, decisions.md, standing.md

Evidence: runbook.md:11 names Demo backup operator and :51 'second owner or break-glass credentials from the password manager'; runbook.md:18 'Two owners on the Supabase organization and the Vercel team; 2FA recovery codes' is unchecked. environment.md:42 'Deploying seats | 1 (Stephen)'. cloud-sessions.md:74-98: every database step runs in Remote Control on Stephen's Mac with app/.env.local and the pinned CA; dashboard settings and browser sign-ins are 'Stephen, by hand'; the cloud environment is personal. DEC-066: main pushes only with Stephen's per-push authorization and pushed by Stephen. grep -i for 'demo' with 'supabase org', 'vercel', 'password manager', 'owner', 'second owner', 'break-glass' across progress.md, decisions.md, standing.md and sdd/plan/ops returns only DEC-018 and PR-approval rows; no row records Demo being added to the Supabase organization, the Vercel team or the password manager. No open item tracks it.

Impact: If Stephen is unavailable, no one can push a branch, open a pull request, run the remote suite, change a dashboard setting, restore the database, or give a Gate 2 verdict; the recovery runbook's class (f) path (owner unavailable) has no second owner to invoke. The authority concentration is a recorded judgment (REC-AUDIT-002 F-05); the operator-access concentration is not recorded anywhere.

Proposed resolution: A DEC row by Stephen naming the second owner on the Supabase organization and the Vercel team (Demo per DEC-018, or a named engineer), the custody of 2FA recovery codes and the Blob/CLI credentials, and recording the read-back once done (Supabase org members, Vercel team members). Tokenize as second-owner-access with an owner and due date before T-PLAN02-09. Needs a DEC row (account settings change, standing section 7); no approved-subject revision.

Verification: A PRG row with the read-back of the Supabase organization member list and the Vercel team member list showing two owners; runbook.md section 0 line 18 checked with the row cited; standing.md section 4 names the second owner.

Already tracked: no (REC-AUDIT-002 F-05 covers decision authority, not operator access)

Verifier note (evidence): The finding says nothing tracks the gap. That overstates it: runbook.md:5 says the runbook is a draft that must be rehearsed in the pre-live drill T-PLAN02-09, and its section 0 checklist (line 18) is the planned control. The plan row marks the control P (planned). So the gap is open but scheduled for before live use, not untracked. A related open item, P02-4-extra-seat (status.py), covers the second Vercel deploying seat but not owner access. The impact list is also partly overstated: in a cloud session the agent pushes the session branch itself (cloud-sessions.md:12-14, C-37 v0.5). Main is pre-pilot and nothing is deployed, so a single-owner outage today blocks progress rather than risking data, and the first Gate 2 does not need a second account owner. Lowered to low. The issue becomes medium if T-PLAN02-09 is scheduled without the item.

### F-084 Both T2 workstation attestations expire 2026-11-04 10:28 UTC and one has already lapsed; the expiry is not listed among the known expiries or tokenized

Severity low; category records-inconsistency; confidence high; observed True; sources: Operational readiness and the path to the first Gate 2

Requirement: DEC-083, EVAL-ATTEST-T2, T-PLAN03-07, T-PLAN03-08, standing section 4 'Known expiries'; ollama-reattest; attest-demo-workstation

Location: sdd/records/progress.md:411 (PRG-393), :473 (PRG-455); sdd/records/standing.md section 4; sdd/plan/eval/attestation-T2.md:12

Evidence: PRG-393: attestations 37557f7a (mac-lmstudio) and 9e01f980 (mac-ollama) 'both expiring 2026-11-04 10:28 UTC (30 days, DEC-083)'. PRG-455 DR-2: Ollama's update 0.35.0 -> 0.35.1 lapsed 9e01f980 (ollama-reattest, owner Stephen, due 2026-10-13). standing.md section 4 'Known expiries' lists only the CLI token; grep 2026-11-04 across standing.md and progress.md matches PRG-393 only. attest-demo-workstation (Demo's LM Studio route) open since PRG-393, due 'before T-PLAN03-08 runs'; T-PLAN03-04 (thresholds) and T-PLAN03-08 not started.

Impact: If the evaluation runs or any T2 use slip past 2026-11-04, the remaining attestation lapses silently (the server enforces it, migration 0031) and the evaluation stalls on a re-attestation nobody scheduled; the Ollama route already needs one and the record shows auto-update is an unsettled cause.

Proposed resolution: Add 'T2 attestations 37557f7a and 9e01f980 expire 2026-11-04' to standing.md section 4 known expiries and open attest-renewal-2026-11-04 (owner Stephen, due 2026-10-30) in a PRG row; Stephen decides on Ollama auto-update as part of ollama-reattest. No DEC row beyond the auto-update choice.

Verification: standing.md section 4 lists the attestation expiry; status.py open items show the token; ollama-reattest resolved with the new attestation id and digest.

Already tracked: ollama-reattest (due 2026-10-13) and attest-demo-workstation; the 2026-11-04 expiry of the LM Studio attestation is in PRG-393 prose only.

Verifier note (evidence): The new point is the untokenized 2026-11-04 expiry of the LM Studio attestation 37557f7a, which PRG-094's practice ('known expiries have ids') would expect to be tokenized. If it lapses, the server makes the profile unavailable (attestation-T2.md:12), so nothing is exposed; the only risk is a stalled schedule. Low is right.

### F-085 environment.md still records main at migrations 0001-0012 and cites superseded DEC-023; its change log stops at 2026-10-02

Severity low; category records-inconsistency; confidence high; observed True; sources: Operational readiness and the path to the first Gate 2

Requirement: plan section 3.5a (environment record), OPS-ENV-001 status line, DEC-066 push rows, PRG-514

Location: sdd/plan/ops/environment.md:6,22,34,55-63; sdd/plan/ops/runbook.md:6; AGENTS.md generated block ('Main Supabase project schema: 0035_member_source_manual (PRG-514)')

Evidence: environment.md:34 '| Schema | migrations 0001-0012 applied to main (DEC-042) and to staging |' while the generated block in AGENTS.md says main is at 0035 (PRG-514) and staging at 0035 (PRG-510). environment.md:6 and runbook.md:6 derive_from DEC-023, which standing.md section 8 lists as superseded. The change log (environment.md:57-63) ends 2026-10-02 although the SSL row (:29) was edited 2026-10-05 (PRG-287, PRG-298) without a change-log row. The runbook's PITR lines are the tracked runbook-pitr-stale.

Impact: An operator following plan section 3.5a to the environment record reads a schema state three weeks behind and a recovery premise (PITR) that was withdrawn; the annex is a living record and the status line promises dated rows.

Proposed resolution: Analyst session updates the schema row to point at the generated status line (or to PRG-514) rather than a number, replaces DEC-023 with DEC-026/DEC-027 in both frontmatters, and appends the missing change-log rows; fold into the runbook-pitr-stale fix (due 2026-10-30). No DEC row.

Verification: environment.md:34 names 0035 or defers to the generated block; change log has rows for 2026-10-05 and the fix; runbook.md and environment.md frontmatter no longer cite DEC-023.

Already tracked: runbook-pitr-stale (PRG-237) covers the runbook's PITR text; the environment.md schema row and change log are not tracked.

Verifier note (evidence): Partly overstated: standing.md:132 supersedes only DEC-023's PITR-deferral reading, and its working mode stands. Citing DEC-023 in derives_from is therefore not wrong in itself; add DEC-026/DEC-027 alongside it rather than replacing it. The stale schema row and the missing change-log rows are new and untracked.

### F-086 Stored CI reports stop at 2026-10-05 (7fb5c78f); the eleven app commits of 2026-10-06/07 and the current HEAD have reports only as 90-day GitHub artifacts

Severity low; category records-inconsistency; confidence high; observed True; sources: Operational readiness and the path to the first Gate 2

Requirement: plan section 3.1a 'CI reports' (archive before expiry), LSN-013, ADR-007 section 8, T-EVID01-02

Location: sdd/records/evidence/ci/MANIFEST.md (last CI row 7fb5c78f 2026-10-05T10:44Z); git log -- app/ (commits 1df5a303 ... 08a74306 of 2026-10-06/07, 9bc55dc3 of 2026-10-08); .github/workflows/sdd-gate.yml:71

Evidence: MANIFEST.md CI table ends with 7fb5c78f (2026-10-05T10:44:53Z); ls sdd/records/evidence/ci shows no directory for any 2026-10-06 or later commit; git log --format='%h %ad' -- app/ lists 11 app commits on 2026-10-06/07 (PRs #256-#265 incl. migrations 0032-0035) and 9bc55dc3 on 2026-10-08. sdd-gate.yml:71 retention-days 90, so these artifacts expire from about 2027-01-04. sdd.toml:77 from_prg = 251 and :97-105 package_from_prg = 522 mean completions after PRG-522 must cite a stored report; the rows for the 0032-0035 work (PRG-459..465, 487..490) predate 522 and so were not required to.

Impact: Bounded by the 90-day retention, but the integrated candidate will be a commit after these, and the rule of plan section 3.1a ('before it expires, the report is copied byte-exact') has no scheduled run; LSN-013's control is still 'no'.

Proposed resolution: Run archive_evidence.py fetch for the merge commits of PRs #256-#265 and the HEAD app commit in the next implementer session (the tool and the PRG-525 merge-commit mapping convention exist); make it part of the session:end checklist in AGENTS.md until LSN-013's control exists.

Verification: archive_evidence.py verify reports more than 45 reports including a row for 9bc55dc3 or its merge commit; LSN-013 control column updated.

Already tracked: LSN-013 (due 2026-11-30) and ci-evidence-archive (plan section 3.1a, due 2026-12-15); new: the concrete list of unarchived commits and that the first Gate 2 candidate will be among them.

Verifier note (evidence): Correction: the finding's 'already_tracked' claims ci-evidence-archive is open and due 2026-12-15. The token was in fact resolved by PRG-272, while LSN-013 still describes it as open. That contradiction is the stronger, new point, and it means nothing currently tracks the archiving of post-7fb5c78f reports. plan section 3.1a only requires a copy 'before it expires' (about 2027-01-04), so no rule is broken yet; that makes implementation-drift premature. Recategorize as records-inconsistency, severity low.

### F-090 apply_proposal reads the proposal status without a row lock, so a double-click or two concurrent applies mark an applied proposal 'conflicted' and write a conflict row of the same content

Severity low; category verified-defect; confidence high; observed True; sources: Edge cases, failure paths and concurrency of the protected operations (SQL transition functions, route handlers, domain wrappers, connector worker, race tests)

Requirement: AC-08 (second half), REQ-J02-04

Location: app/supabase/migrations/0004_discovery.sql:188-207; app/src/app/projects/[projectId]/discovery/[conversationId]/Discovery.tsx:48-56, 95; app/tests/discovery.test.ts:72-80

Evidence: apply_proposal: `select p.project_id, c.draft_id, p.base_version, p.content, p.status into ... from proposals p join conversations c ... where p.id = p_proposal;` (0004:193-194, no `for update`), `if v_status <> 'proposed' then raise ...` (0004:197), then `v_save := save_draft(...)` (0004:198), and `else update proposals set status = 'conflicted' where id = p_proposal` (0004:202). save_draft locks the draft row (0001:121), so two concurrent applies serialize there: the first saves version v+1 and sets status 'applied' (0004:200); the second, having already passed the status check, gets a conflict from save_draft (its base v is now stale), inserts a conflict draft_version with the same content and overwrites status with 'conflicted' while applied_version keeps v+1. The GUI creates a new proposal and a new requestId on every click (`rid()` Discovery.tsx:10, 51, 53) and the Apply button is not disabled while a request is in flight (Discovery.tsx:95), so a double-click produces exactly this: the second click also shows the user a ConflictState whose 'yours' and 'current' are the same content. discovery.test.ts:72-80 covers only the sequential re-apply ('already conflicted').

Impact: Draft content is correct and nothing is lost, but the proposal record contradicts itself (status conflicted, applied_version set) and the user is shown a spurious conflict against their own change. AC-08's 'repeated with a stale AI proposal' is a deciding check for Gate 2; a reviewer exercising a double-click would see the wrong state.

Proposed resolution: Add `for update` to the proposals select in apply_proposal (and keep the status check after it); in Discovery.tsx disable the Apply button while a request is pending or reuse one requestId for the pair of calls. C-33 bug path; no DEC row.

Verification: Test: two concurrent apply_proposal calls on one proposal (Promise.all) end with status 'applied' once and 'already applied' once, exactly one accepted draft version added and no conflict row; read 0004 for the lock; click Apply twice in the GUI and see no ConflictState.

Already tracked: no

Verifier note (evidence): Correction: the stated reproduction ('a double-click produces exactly this') is wrong. A double-click creates two proposals and yields a spurious ConflictState through a different path, which the proposed 'for update' fix would not prevent. The self-contradicting proposal row needs two concurrent API applies of one proposal id with different requestIds (a direct client or retry), not the GUI. Split into two items: (1) the missing row lock in apply_proposal, low, API-only; (2) the GUI Apply button not disabled while pending, which shows a spurious conflict on double-click, low UX. Severity medium is too high: draft content is correct and the path is reachable only by direct API clients.

### F-091 The one-in-flight rule for AI requests is a BEFORE INSERT trigger over committed rows only, so two concurrent requests on one conversation both queue and can yield duplicate proposals

Severity low; category verified-defect; confidence high; observed True; sources: Edge cases, failure paths and concurrency of the protected operations (SQL transition functions, route handlers, domain wrappers, connector worker, race tests)

Requirement: REQ-AI-10 (resume/retry avoids duplicate proposals), REQ-AI-09, AC-27

Location: app/supabase/migrations/0030_connector_availability.sql:15-16 (header), 43-54 (trigger), 0005_context_allowance_inference.sql:213-248 (create_inference_request); app/src/app/projects/[projectId]/discovery/[conversationId]/ContextAndRequest.tsx:48-50; app/tests/connector_availability.test.ts:99-108

Evidence: 0030 header: 'One AI request in flight per conversation: a second one while a job is queued or running is refused (409), so a retry cannot produce duplicate proposals'. The guard is `create trigger inference_jobs_one_in_flight before insert on inference_jobs` (0030:54) whose body runs `exists (select 1 from inference_jobs where conversation_id = new.conversation_id and id <> new.id and status in ('queued','claimed') ...)` (0030:46-48). No unique partial index exists on inference_jobs (the grep of `create unique index` across the migrations lists none for inference_jobs) and create_inference_request locks neither the conversation nor anything else before the insert (0005:214-248; the only lock is reserve_allowance's org_policy row at 0005:103, taken after the insert at 0005:246-251). Two inserts in concurrent transactions each see no committed sibling and both commit as 'queued'. The GUI sends a fresh requestId on every click (ContextAndRequest.tsx:10, 49) and handles the 409 only (line 50). The test at connector_availability.test.ts:99-108 is sequential.

Impact: Two queued jobs for one conversation are claimed one after the other by the requester's workstation (the busy check at 0030:79 is per device), the model runs twice and two AI proposals appear for one draft, which is what REQ-AI-10 and the 0030 design note say cannot happen. Cost impact is nil under the USD 0 cap; the integrity impact is a duplicate proposal pair the user must reconcile.

Proposed resolution: Replace or back the trigger with `create unique index inference_jobs_one_in_flight_uq on inference_jobs (conversation_id) where status in ('queued','claimed')` (expired queued rows must then be expired by expire_jobs before a new request, which create_inference_request can call first), or lock the conversation row (`perform 1 from conversations where id = p_conversation for update`) before the insert. Map the resulting unique violation to ERR_CONFLICT. Add a concurrent test. C-33 bug path.

Verification: Test: Promise.all of two create_inference_request calls on one open conversation yields exactly one 'queued' and one ERR_CONFLICT; `\d inference_jobs` shows the partial unique index.

Already tracked: no

Verifier note (evidence): The impact is overstated for HEAD. ContextAndRequest.tsx:49 always sends profileId: null. The route passes null through (api/v1/inference/requests/route.ts:13), and create_inference_request then sets v_pid null, which refuses the request as 'profile_unavailable' (0005:226-228). Refused rows are excluded from the trigger. So the GUI path the finding cites can never queue a job, and double-clicks from the GUI cannot produce two queued jobs today. The race is reachable only through a direct API call with an enabled, eligible profile, and the records state that no profile is enabled before evaluation. Duplicate proposals are never applied automatically: they are attributed proposals the user chooses between. The defect against REQ-AI-10 and the 0030 design note is real and on the path to enabling a profile, so it stays a verified defect, at low severity. The fix and test proposed are sound. Also worth adding: the GUI button is not disabled while a request is pending (no busy or disabled state in ContextAndRequest.tsx).

### F-094 Reservations of completed jobs are never settled or released, and expiry-driven releases happen only when a claim or a job view runs; settle_reservation has no caller outside tests

Severity low; category spec-gap; confidence high; observed True; sources: Edge cases, failure paths and concurrency of the protected operations (SQL transition functions, route handlers, domain wrappers, connector worker, race tests)

Requirement: AC-07, REQ-AI-07, C-22

Location: app/supabase/migrations/0005_context_allowance_inference.sql:98-128, 104; 0030_connector_availability.sql:24-41, 78, 113-140, 182; app/src/domain/inference.ts, app/connector/* (grep)

Evidence: reserve_allowance counts `status in ('reserved', 'settled')` against the cap (0005:104). connector_result (0033:50-83, the live definition) updates the job to 'completed' and touches no reservation; the only releases are in expire_jobs (0030:38-39), connector_fail (0030:157) and cancel_inference_job (0030:173). `grep -rn settle_reservation src connector` returns nothing; the only caller is app/tests/context_allowance.test.ts:87. expire_jobs is invoked only from connector_claim (0030:78) and inference_job_view (0030:182); `grep -n pg_cron supabase/migrations/*.sql` finds no scheduler. The result body's 'usage' is stored (0033:78) but never applied to the reservation.

Impact: Under DEC-021 (cap USD 0, every reservation 0) nothing is observable. If S later sets a cap and enables a paid profile, every completed job keeps its estimate reserved for the whole period (over-counting, never under-counting, so AC-07 still holds) and an expired job's reservation is released only when someone next polls; the GUI's 'reserved' figure never settles to actual usage. The approved text does not say when a reservation settles.

Proposed resolution: Have connector_result settle the reservation from result.usage (or release it for a zero-cost profile) in the same transaction, and run expire_jobs from a scheduled job (pg_cron or a Vercel cron hitting a service route) so expiry does not depend on polling. Record the settlement rule as a DEC row and open spec-debt for it, since the spec states reservations but not settlement.

Verification: Test: a completed job leaves no 'reserved' row for its id; allowance_status after completion shows settled_usd = usage cost. `grep -n settle app/supabase/migrations/00xx*.sql` shows the call in connector_result.

Already tracked: no

Verifier note (evidence): The evidence holds. The cancel release is at 0030:172 rather than 173. Under DEC-021 nothing is observable and AC-07 still holds, because over-counting is conservative. It becomes a defect only when S grants a cap. Spec-gap at low is fair; the finding correctly proposes a DEC row and spec debt rather than claiming a criterion is violated.

### F-097 DraftEditor shows nothing on a network failure or a non-JSON error body and keeps unsaved text only in page state; the spec's 'unsaved work survives failures' is met server-side but not across a reload

Severity low; category spec-gap; confidence high; observed True; sources: Edge cases, failure paths and concurrency of the protected operations (SQL transition functions, route handlers, domain wrappers, connector worker, race tests)

Requirement: REQ-J02-04, spec section 13 rows 'Save conflict' and 'AI unavailable'

Location: app/src/app/projects/[projectId]/drafts/[draftId]/DraftEditor.tsx:14-23, 29, 33

Evidence: save() awaits fetch and `res.json()` without try/catch (DraftEditor.tsx:15-19); the click handler wraps only JSON.parse: `try { void save(version, JSON.parse(text)); } catch { setMessage("Content must be valid JSON"); }` (line 29), so a rejected fetch (offline) or an HTML 500 page leaves `message` unchanged and the rejection unhandled. 409 is handled (line 20) and other HTTP errors print 'Not saved: <code>' (line 21). `grep -rln localStorage src` finds nothing, so the textarea content is the only copy of unsaved work. 'Re-apply mine on top of current' re-saves the user's stale content over the newer version on the user's explicit click (line 33), which the spec allows as reconciliation.

Impact: A member whose connection drops mid-save sees no message and, after a reload, loses the unsaved text; the server side keeps both contributions only once a save reached it. Section 13 asks for explicit failure states; the AI and conflict states have them, the plain save failure does not.

Proposed resolution: Catch fetch and parse errors in save() and show 'Not saved: network error, your text is still here'; optionally keep an unsaved copy in sessionStorage keyed by draft id. Listed UX notes (ux-notes-ui-pass) could absorb it.

Verification: Playwright: go offline, click Save, expect a visible failure message and the textarea unchanged; reload and see the recovery copy if implemented.

Already tracked: ux-notes-ui-pass (PRG-094) tracks breadcrumbs and empty-section text only; new here: unhandled save failure path

Verifier note (evidence): The textarea keeps the text after a failed fetch (state is not cleared), so REQ-J02-04 holds within the page session; the gaps are the missing failure message and loss on reload. Low is right.

### F-099 Two current membership rows for one user are possible because add_member and appoint_approver check membership without a lock and no partial unique index exists

Severity low; category implementation-drift; confidence high; observed True; sources: Edge cases, failure paths and concurrency of the protected operations (SQL transition functions, route handlers, domain wrappers, connector worker, race tests); also raised as F-049

Requirement: none (data hygiene; REQ-ACC-02 history intact)

Location: app/supabase/migrations/0001_schema_v0_people_and_drafts.sql:25-35; 0002_admission_and_membership.sql:96-111, 85-87

Evidence: memberships has only `create index if not exists memberships_current_idx on memberships (project_id, user_id) where effective_to is null;` (0001:35, not unique; the grep of create unique index lists none for memberships). add_member: `if is_current_member(p_project, p_user) then ... else insert into memberships ...` with no lock (0002:103-106); appoint_approver inserts under the project lock (0002:85-87) but add_member does not take it.

Impact: Two concurrent add_member calls (or add_member racing appoint_approver) leave two open rows; remove_member ends all open rows in one update (0002:123) so access is still revoked correctly, and views that count members may show the user twice.

Proposed resolution: Add `create unique index memberships_one_current on memberships (project_id, user_id) where effective_to is null` and map the violation to 'unchanged'; take the project lock in add_member (see finding 1).

Verification: Concurrent add_member test ends with one open row; the index exists in schema.snapshot.sql.

Already tracked: no

Verifier note (evidence): Calling this 'enhancement' with 'requirement none' undersells it a little: the design applied a partial unique index for the current approver (PRG-010) and not for current membership, so it is a small integrity drift and not only a preference. Severity stays low.

### F-104 Entry documents describe the tools and CI as they were on 2026-10-02

Severity low; category records-inconsistency; confidence high; observed True; sources: maintainability, code quality and documentation currency

Requirement: LSN-012 (done includes the docs; entry-document facts generated); REC-AUDIT-001 F-4

Location: README.md:40, README.md:42; AGENTS.md:18; docs/guide/local-ci.md:8

Evidence: README.md:40 `sdd/tools/               read-only status tool` while sdd/tools holds 10 tools plus the kit installer, release signer and viewer (ls sdd/tools: archive_evidence, kit, kit_release, release_notes, review_evidence, sdd_config, sdd_docs, sdd_init, sdd_view, status, precheck.sh, cloud_session_start.sh). README.md:42 `.github/workflows/       tests-only CI for app/, records check for sdd/` while four workflows exist and the gate runs secret scan, Semgrep, ESLint, schema snapshot, stored-report verification and tool tests (sdd-gate.yml step names at lines 91-238). AGENTS.md:18 says sdd-gate.yml "runs app checks, the records check, a dependency audit and a secret scan". local-ci.md:8 summarizes precheck as "records check, docs check, fixture tests, audit, secret scan, typecheck + tests", omitting ESLint, schema snapshot, stored reports and Semgrep that precheck.sh:15-24 runs. The generated block covers only constitution, gates, migrations, schema and workflow file names, so these hand-written sentences are outside sdd_docs.py --check.

Impact: A new agent or reviewer reading README and AGENTS.md underestimates what the gate enforces and does not learn the kit exists from the root README; the records check stays green while the entry documents are wrong, the exact condition LSN-012 records.

Proposed resolution: One docs commit: rewrite README.md layout lines 40 and 42, AGENTS.md:18 and local-ci.md:8 to name the gate's checks by reference ("the steps of sdd-gate.yml, mirrored by precheck.sh") rather than by list, so they do not go stale again; optionally extend sdd_docs.py's generated block with the gate step names. Records only.

Verification: Read back the four lines; `python3 sdd/tools/sdd_docs.py --check` still ok.

Already tracked: no (F-4 and LSN-012 are closed on the generated block; these sentences are outside it)

Verifier note (evidence): Citations are correct. The documents understate the gate rather than overstate it, so the impact is bounded and the finding is hygiene: low, not medium.

### F-105 The agent guide states both the v0.5 and the v0.6 pull-request rule, and AGENTS.md keeps the retired conditional

Severity low; category records-inconsistency; confidence high; observed True; sources: maintainability, code quality and documentation currency

Requirement: C-37 (v0.6, DEC-086/DEC-087); DEC-109

Location: docs/guide/agent.md:8 and :11; AGENTS.md:57 and :65

Evidence: agent.md:8: "commit locally, one commit per task, on one branch for the feature or work package ... until constitution v0.6 is a[dopted]"; agent.md:11: "One task per commit, task id first in the subject; one pull request per task once the ruleset requires it." AGENTS.md:65: "Until constitution v0.6 is adopted it needs an approval by someone other than its author ... From v0.6 (DEC-086): ...". The generated block in AGENTS.md states "Constitution: CONST-SDD-001 v0.6, adopted DEC-087", so the conditional has been false since DEC-087.

Impact: Two contradictory rules three lines apart in the guide an implementer reads first; an agent following line 11 opens one pull request per task, which DEC-086 replaced, and the retired approval rule invites the wrong expectation of a non-author approval on Stephen's pull requests.

Proposed resolution: Docs commit: state the v0.6 rule once in agent.md and AGENTS.md, move the v0.5 history to a parenthetical citing DEC-069/070/077 as superseded by DEC-086. Records only; no DEC row.

Verification: `grep -n 'per task once the ruleset\|Until constitution v0.6' docs/guide/agent.md AGENTS.md` returns nothing.

Already tracked: no

Verifier note (evidence): Add AGENTS.md:57 as a second retired conditional. agent.md:8 already states the v0.6 rule, and the AGENTS.md conditionals sit beside the v0.6 text, so only agent.md:11 actually misleads. That makes this low hygiene, not medium.

### F-106 The record-table cell parser is copied into four tools and already behaves differently on an unescaped pipe

Severity low; category enhancement; confidence high; observed True; sources: maintainability, code quality and documentation currency

Requirement: AGENTS.md convention (a literal | is written \|); REC-AUDIT-001 F-14/F-16

Location: sdd/tools/status.py:104-108; sdd/tools/sdd_docs.py:38; sdd/tools/release_notes.py:62 and :78; sdd/tools/sdd_view.py:56

Evidence: All four contain `re.split(r"(?<!\\)\|", line.strip().strip("|"))`. status.py:105-107 then joins surplus cells into the last cell with a warning (DEC-033 draws that warning today, per the lead's facts); sdd_docs.py:38, release_notes.py:62/78 and sdd_view.py:56 do not, so the same row yields shifted columns in those tools. sdd_config.py is already imported by all four, so a shared home exists.

Impact: The one row with an unescaped pipe is read as five cells by status.py and six by the viewer and the release-notes generator; any future change to the row grammar (escaped pipes, cell count) must be made four times, and the kit ships all four copies.

Proposed resolution: Add `cells(line)` and `rows(path, prefix, expected)` to sdd_config.py (the surplus-join policy included), use them in the four tools, keep status.py's warning; one unit test over an escaped and an unescaped pipe. Records only.

Verification: `grep -c 're.split(r"(?<!' sdd/tools/*.py` finds the pattern in sdd_config.py only; the fixture test passes; status.py output unchanged at HEAD.

Already tracked: no (F-14 accepted the DEC-033 pipe; the duplicated parser is not recorded)

Verifier note (evidence): The parser exists in seven places across five files (add archive_evidence.py:42 and status.py:437). The claimed difference in behaviour affects only the last cell of DEC-033, which no consumer reads, so the impact is hypothetical. Low enhancement.

### F-107 status.py is 594 lines of module-level script with no main(), testable only end to end by subprocess

Severity low; category enhancement; confidence high; observed True; sources: maintainability, code quality and documentation currency

Requirement: RW-ENF-04 (status tool v3); LSN-003/LSN-010/LSN-017 (each adds a check to this file)

Location: sdd/tools/status.py (854 lines, 62KB); sdd/tools/test_status.py:16

Evidence: python3 ast over status.py: 22 functions, the longest 42 lines (quoted_times), 594 non-comment lines outside any function, the largest contiguous module-level blocks 50 lines (260-309), 42 (4-45) and 30 (412-441); 25 lines over 160 characters (max 229). test_status.py:16 drives it with `subprocess.run([sys.executable, str(TOOL), "--check"]` against a cloned fixture, so each of its 37 tests pays a git clone plus a 3.3 s run and no check can be unit-tested in isolation. kit.py by contrast has 61 functions and 67 module-level lines.

Impact: Every new control (the ledger lists five pending for this file: LSN-003, -010, -017, F-11, LSN-023) lands as more top-level code that can only be tested by seeding a full repository; reading the file to find where a warning comes from means scanning 850 lines of sequential script, and the kit distributes it as the central check.

Proposed resolution: Mechanical refactor in one pull request with an agent review: wrap each `# n. Section` block in a function taking the parsed rows and returning its lines, add `main()`, keep output byte-identical (test_status's fixtures prove it). No behaviour change, no DEC row.

Verification: `python3 sdd/tools/status.py` output diff against HEAD is empty on this clone; test_status.py 37 OK; module-level line count under 60 by the same ast script.

Already tracked: no (records-growth concerns the records, not the tool)

Verifier note (evidence): Correction: the git clone runs once per class in setUpClass (test_status.py:23-24), not once per test. The 3.3 s run time was not measured. This is maintainability only and violates no requirement, so it stays a low enhancement.

### F-108 The rpc test helper is copied into 27 test files instead of exported from tests/db.ts

Severity low; category enhancement; confidence high; observed True; sources: maintainability, code quality and documentation currency

Requirement: LSN-004 principle (the safe way is the only way); ADR-008 section 5

Location: app/tests/capabilities.test.ts:15; app/tests/views.test.ts:5; app/tests/resume.test.ts:11; app/tests/gate1.test.ts:12; app/tests/gate_overrides.test.ts:13 (and 22 more); app/tests/db.ts:35-95

Evidence: `grep -rn -E "^(const|async function|function) rpc\b|const rpc = " app/tests | wc -l` = 27; `grep -rln 'db.query<{ r: any }>(`select ${fn}(${ph}) as r`' app/tests | wc -l` = 28. The body is the same two lines everywhere, and it is the main source of the 135 baseline any-types (`db.query<{ r: any }>`). tests/db.ts exports open, asRole, asUser, U and seed but no rpc.

Impact: A change to how functions are called (for example a typed return or a pinned connection in remote mode, which asRole already needs) must be made in 27 files; the baseline any count cannot shrink without touching each file.

Proposed resolution: Export `rpc<T = unknown>(db, fn, args)` from tests/db.ts, replace the 27 copies (a mechanical edit, no assertion changes), remove cleaned files from the ESLint baseline list as its comment asks. One commit on the next app pull request.

Verification: `grep -rn 'const rpc = ' app/tests | wc -l` = 0; Vitest count unchanged; baseline list shorter.

Already tracked: no

Verifier note (evidence): Corrections: capabilities.test.ts defines rpc at line 13, not 15. The identical body appears in 22 files, not 28, and proposal_shape.test.ts:14 uses a generic variant. The '135 baseline any-types' figure was not verified. Low enhancement.

### F-109 Two hand-written Supabase Auth stand-ins emulate the same endpoints for Vitest and Playwright

Severity low; category enhancement; confidence medium; observed True; sources: maintainability, code quality and documentation currency

Requirement: T-QUAL01-04 (e2e smoke); tests/api conformance

Location: app/tests/api/_harness.ts (103 lines); app/e2e/support/local-supabase.mjs (302 lines)

Evidence: Both implement /auth/v1/token, /auth/v1/user and /auth/v1/logout (grep of each file); the e2e stand-in adds /auth/v1/admin and /rest/v1/rpc, the Vitest one /rest/v1/users. The e2e file is JavaScript (.mjs) outside the TypeScript strictness of the rest of app/, and privileges.test.ts:218-221 has to list it as the second allowed role-switching file.

Impact: A change to session semantics (last-use marker, revocation, JWT expiry) is tested against two different fakes that can diverge from each other and from Supabase; the e2e fake carries its own asRole outside the one-helper rule.

Proposed resolution: Fold the token/user/logout handling into one TypeScript module under tests/support used by both harnesses (Playwright can import TS with Node 22 type stripping, which the connector already relies on), keeping the e2e-only admin and rpc routes as an extension. Optional; next time either file changes.

Verification: One implementation of /auth/v1/token in app/; privileges.test.ts ALLOWED list shrinks to tests/db.ts plus one support file.

Already tracked: no

Verifier note (evidence): The two fakes overlap but are not identical: Vitest emulates the pkce and refresh grants, e2e the password and refresh grants, so 'the same endpoints' is approximate. The ALLOWED entry is at privileges.test.ts:216-219 and is a deliberate, reasoned exception (PostgREST runs each request as its role), so calling it 'outside the one-helper rule' overstates it. The Node type-stripping claim in the resolution was not examined. This is optional hygiene with no violated criterion; it stays low enhancement.

### F-110 Seven .next-check-* verification builds (610MB) from 2026-10-01/02 sit in app/ with nothing that creates, documents or removes them

Severity low; category enhancement; confidence high; observed True; sources: maintainability, code quality and documentation currency

Requirement: REC-AUDIT-002 F-12 (repo upkeep); none of AC-

Location: app/.next-check-1790871027 .. app/.next-check-1790874373; app/next.config.ts:3-8; app/.gitignore:2

Evidence: `ls -d app/.next-check-*` lists seven directories dated Oct 1 23:10 to Oct 2 00:06; `du -sh` 74M-102M each, 610M total, plus 162M in app/.next. next.config.ts:8 `distDir: process.env.NEXT_DIST_DIR ?? ".next"` with the comment "NEXT_DIST_DIR lets a verification build write to a fresh directory on hosts where .next cannot be cleared". app/.gitignore:2 `.next*/` ignores them. `git grep next-check` finds no script, workflow, guide or record that sets NEXT_DIST_DIR; precheck.sh runs no build.

Impact: Disk and confusion only: an agent listing app/ sees seven build trees it cannot explain, and the mechanism that produced them is undocumented, so the next host with an uncleareable .next will reinvent it.

Proposed resolution: Stephen deletes the seven directories (`rm -rf app/.next-check-*`, a local action); add one sentence to app/README.md or local-ci.md on NEXT_DIST_DIR, or remove the override from next.config.ts if no host needs it. No records row needed (housekeeping).

Verification: `ls -d app/.next-check-*` returns nothing; the sentence present or the override gone.

Already tracked: no (the lead noted them as untracked and ignored; origin and size are new)

Verifier note (evidence): Correction: one record does mention the mechanism. PRG-017 (progress.md:35) says 'next build compiles with NEXT_DIST_DIR (host cannot clear .next)'. So the claim that no record covers it is slightly wrong, but there is still no script, guide or cleanup step. Local disk housekeeping only; the directories are git-ignored and do not affect the repository.

### F-111 docs/guide/kit-maintainers.md is linked from nowhere

Severity low; category records-inconsistency; confidence high; observed True; sources: maintainability, code quality and documentation currency

Requirement: DEC-103 (kit distribution); RW-ENF-06 role guides

Location: docs/guide/README.md (role table, 9 rows); docs/guide/kit.md; docs/guide/kit-maintainers.md (7.9KB)

Evidence: `git grep -l kit-maintainers -- . ':!docs/guide/kit-maintainers.md'` returns only sdd/records/kit-docs-audit-2026-10-10.md and progress.md; the guide index docs/guide/README.md has no row for it (grep count 0) and kit.md, kit-release.yml and kit_release.py do not mention it.

Impact: The release procedure (signing key in the kit-release environment, pin recording, failed-release handling) is reachable only by someone who already knows the file name; the kit-docs audit of 2026-10-10 read the file but did not note the missing link.

Proposed resolution: Add a row to docs/guide/README.md ("Anyone releasing the kit") and a cross-link from kit.md's install section. Records only.

Verification: `grep -c kit-maintainers docs/guide/README.md docs/guide/kit.md` both 1 or more.

Already tracked: no

Verifier note (evidence): The resolution needs a caveat. kit.md is shipped to other projects and kit-maintainers.md is not, so a cross-link from kit.md would break in installed projects. The row in CyberOS's docs/guide/README.md, and perhaps a pointer from kit-release.yml or kit_release.py, are the safe fixes. The kit-docs audit row is the only place that names the file.

### F-112 LSN-015's control column says no Python minimum is stated, but kit.md states it

Severity low; category records-inconsistency; confidence high; observed True; sources: maintainability, code quality and documentation currency

Requirement: LSN-015

Location: sdd/records/lessons.md:30 (LSN-015 row); docs/guide/kit.md:18

Evidence: LSN-015 row: "partly — sdd_config.py has a 3.10 fallback parser and test_kit.py re-runs the suite with the fallback forced (in `gate`); CI still runs only the runner's Python 3.12 and no minimum is stated". kit.md:18: "Python 3.10 or later and git. The tools use the standard library only; on 3.11 and later sdd/sdd.toml is read with tomllib, on 3.10 with a built-in parser". sdd-gate.yml has no python-version or setup-python line (grep returns none), so the CI half of the row is still true.

Impact: Small: the row understates what is done; the 2026-10-16 due date is for the CI job, which is still missing.

Proposed resolution: Dated note under LSN-015 naming kit.md:18 as the stated minimum; the Python 3.10 job remains the open half. Records only.

Verification: Read back the note.

Already tracked: LSN-015 open (partly, due 2026-10-16); new is the stale control text.

Verifier note (evidence): New detail: the control column names agent.md as the place for the stated minimum, but the minimum is in kit.md:18 and absent from agent.md. So the stale text is in two places: the status ('no minimum is stated') and the location named in the control. The CI half is still open, as the finding says.

### F-113 Task and item identifiers follow three shapes, which the tool tolerates and humans and greps do not

Severity low; category enhancement; confidence high; observed True; sources: maintainability, code quality and documentation currency

Requirement: AGENTS.md convention "link by stable identifiers"; tasks.md v0.7 (approved, C-13)

Location: sdd/tasks/tasks.md (T-GUI01-05 vs T-GOD-01, T-BOOT-06, T-GOD-02a); sdd/records/progress.md pending: tokens (pr281-lows, pr283-nit, pr271-review2-findings, T-ADAPT01-02-staging, aiport01-03-staging)

Evidence: Id shapes in tasks.md by grep: T-PLANn-n 56, T-GUIn-n 44, T-EVIDn-n 16 ... but T-BOOT-n 12 and T-GOD-01/02/02a/02b hyphenate the family; PRG-117 writes "T-GOD-01-05 / T-GUI01-05" side by side. Open-item slugs: prn-lows 5, prn-prep 5, prn-review-findings 6, prn-reviewn-findings 8, aiportn-n-staging 4 beside T-ADAPTn-n-staging 4 (sed-normalized counts).

Impact: A grep for one family needs two patterns; the status tool's TASK_ID regex hides this, but the kit will carry the mixed convention to other projects as the example to copy.

Proposed resolution: No change to the approved tasks.md (C-13). Record one convention for new ids in AGENTS.md (family-number with a hyphen, lower-case slugs `pr<nn>-<topic>`), and let revision v0.8 keep existing ids. Records only.

Verification: AGENTS.md convention line present; new rows after it follow it (status output).

Already tracked: no

Verifier note (evidence): The T-GUI count is 45, not 44. 'T-GOD-01-05' in PRG-117 looks like a range shorthand (T-GOD-01..05?) rather than a single id, which supports the ambiguity point. tasks.md is approved and immutable (C-13), so only a convention for new ids is possible. Pure hygiene with no violated rule; low enhancement is right.

### F-119 The merge rule applied to agent-review findings ("rule A": merge when no medium or worse remains, lows follow) governs twelve pull requests but exists only in progress rows

Severity low; category records-inconsistency; confidence high; observed True; sources: Governance practice versus the constitution (C-26..C-41) and the business-analyst rule in AGENTS.md

Requirement: C-37 (the agent review is evidence; what blocks a merge is unstated), C-26/DEC-104, C-14; AGENTS.md line 66

Location: sdd/records/progress.md:639 (PRG-621), :643 (PRG-625), :651 (PRG-633), :670 (PRG-652), :685 (PRG-667), :719 (PRG-701), :757 (PRG-739); sdd/records/decisions.md (no match for "rule A" or "medium or worse"); sdd/records/standing.md (no match); sdd/constitution.md:65

Evidence: PRG-621: "Stephen chose A for that review (this session): no medium or worse, so he merged and the lows and nits come in this follow-up". From then on 25 rows apply it as a standing rule: PRG-625 "under his rule A a medium is fixed in the pull request", PRG-633 "Stephen merged under his rule A", PRG-652 "(Stephen's rule A)", PRG-667 "Stephen merged under rule A", PRG-701 "Under rule A, H-1 and M-1 are fixed in PR #281; the lows and nits 2-3 go to the next batch", PRG-739 "Rule A would allow the merge". grep -i "rule A\|medium or worse" sdd/records/decisions.md and standing.md: no row. PRG-621 does not record the options offered, so whether it was asked as DEC-104 requires cannot be seen. C-37 says the agent review "is evidence, never an approval" and says nothing about which findings must be fixed before a merge.

Impact: A rule that decides when the governed branch takes code with known open findings lives only in the narrative of implementer rows; an arriving agent reading standing.md (as AGENTS.md instructs) does not learn it; a reviewer cannot tell whether a merge with open lows followed a decision or a habit. Lows deferred under it were, in PR #279, the very ones that kept LSN-010 open (PRG-658, PRG-667).

Proposed resolution: Record the rule as a DEC row in an analyst session (actor, time, the options that were offered, the rule's text: which severities block a merge, where deferred findings are tracked and by when), reflect it in standing.md section 3, and add it to the revision v0.8 change list for C-37 (spec debt until stated). No approved-subject revision is needed for the DEC itself.

Verification: A DEC row and a standing.md line state the rule; status.py prints it under the session rules or the register; later rows cite the DEC id instead of "rule A".

Already tracked: no

Verifier note (evidence): Lowered to low. Merging is Stephen's prerogative under C-37 once the required checks pass, and each application of rule A is recorded in a progress row with the deferred findings named. So nothing ungoverned merges, and the gap is that a standing practice is not in decisions.md or standing.md. It is still worth a DEC row so arriving agents learn the rule.

### F-120 C-35's analyst/implementer separation is satisfied only in form: zero-minute analyst sessions inside the same conversation or clone, and sessions of both kinds in the same minute

Severity low; category spec-gap; confidence high; observed True; sources: Governance practice versus the constitution (C-26..C-41) and the business-analyst rule in AGENTS.md; also raised as F-015

Requirement: C-35; AGENTS.md line 66 ("end the implementer session first") and the one-writer rule; LSN-005, LSN-006

Location: sdd/records/progress.md:614 (PRG-596), :655-657 (PRG-637..639), :667-669 (PRG-649..651), :670-673 (PRG-652..655), :701-706 (PRG-683..688), :708-712 (PRG-690..694), :747-750 (PRG-729..732); sdd/records/decisions.md:130 (DEC-110 at 11:30), :131-132 (DEC-111/112 at 23:37), :133 (DEC-113 23:54), :134 (DEC-114 00:11), :135 (DEC-115 13:37); sdd/records/lessons.md:21 (LSN-006)

Evidence: PRG-596: "session:start - analyst session in the same cloud session" (preceded by implementer rows PRG-588..595 and followed by implementer PRG-600 in the same conversation); PRG-637 likewise. Since PRG-586 every analyst session is a start/DEC/end triplet stamped with one minute: PRG-649..651 00:43 (DEC-109 00:43); PRG-652..654 11:30 with the implementer session PRG-655 also 11:30 (DEC-110 11:30); PRG-683..685 23:37; PRG-686..688 23:54 with implementer PRG-689 at 23:56; PRG-691..693 00:11 with implementer PRG-694 at 00:11 (DEC-114 00:11); PRG-729..731 13:37 with implementer PRG-732 at 13:38 (DEC-115 13:37). LSN-006's control: "a decision passes when any analyst session contains its time", so a DEC written in an implementer session that shares the minute with a zero-length analyst session is indistinguishable from a compliant one. PRG-690 records two writing sessions on one clone recording opposite answers from Stephen, which produced DEC-113 and its revocation DEC-114 (tracked as a lessons entry under pr281-lows L-2, still open).

Impact: The clause's purpose (REC-AUDIT-002 F-05: the person or context directing the code does not also write the decision) is not achieved; the same agent context that implemented records the decision after a relabelling row. The status tool's check, the only control LSN-005 cites, cannot detect this pattern. The DEC-113/114 contradiction shows the cost when the one-writer rule is also dropped.

Proposed resolution: Decide (DEC row) whether C-35 means a different conversation or only a different labelled window; if the former, require that the analyst session's start row name a session identifier or branch different from the implementer's and that status.py reject a DEC whose minute is also inside an implementer session (tighten LSN-006's rule to "inside an analyst session and outside every implementer session"); if the latter, restate C-35 in revision v0.8 so the text matches the practice. Close pr281-lows L-2 with the lessons entry on two writers per clone.

Verification: test_status.py gains a fixture where a DEC minute lies in both an analyst and an implementer session and the check fails; or revision v0.8 restates C-35; lessons.md gains the two-writers row with a control.

Already tracked: partly: the two-writers incident is in pr281-lows (L-2 of review 6086357463, open); the zero-minute same-conversation pattern and the check's blind spot are new

Verifier note (evidence): Recategorised to spec-gap, low. AGENTS.md:66 defines the practice as 'end the implementer session first', and LSN-006 deliberately accepts the same-minute ordering, so the observed rows comply with the rule as written. What is new is that neither C-35 nor AGENTS.md says whether 'separate session' means a separate agent context, and that the check cannot tell a DEC written in an implementer context after a relabel from a compliant one. Calling C-35 satisfied 'only in form' is an interpretation, not an observed violation. The two-writers incident (PRG-690, DEC-113 and DEC-114) is tracked under pr281-lows, as the finding says.

### F-127 Package write access and tag overwrite on ghcr.io are unexamined; the "never replaced" rule exists only in kit_release.py, so a writer or a leaked publish token can break every consumer's required checks

Severity low; category strategic-concern; confidence medium; observed False; sources: The SDD kit as a product for other projects: portability, correctness of the installed form, distribution security (release trust chain, installed workflows, update path, licence, read-only GUI, readiness for kit-pilot 2026-10-30)

Requirement: DEC-107, DEC-108, DEC-105; kit-channel-setup

Location: sdd/tools/kit_release.py:85-86; docs/guide/kit-maintainers.md:25; gh api /orgs/cyberskill-official/packages/container/sdd-kit; sdd/records/progress.md PRG-598, PRG-727

Evidence: kit_release.py:86: `if version in registry.list_tags(missing_ok=True): raise kit.KitError(f"{version} is already published; a release is never replaced")` is a client-side check. kit-maintainers.md:25: "A version that is already published is refused, so a pinned SHA-256 never changes meaning." The package (gh api, 2026-10-11) is private, linked to repository cyberskill-official/cyberos, created by the publish job's GITHUB_TOKEN (kit-release.yml:140). No progress row records the package's access settings being read back (grep for inherit, Manage Actions access, package access: none); kit-channel-setup remains open. Consumers install on every CI run with no cache (templates/sdd-gate.yml KIT_STEP, review-evidence-installed.yml:54-58); the kept archive in .sdd/kit is never present in CI.

Impact: A package published with GITHUB_TOKEN inherits the repository's permissions by default, so cyberos writers may hold write on it (inference, not readable with this token). Anyone with package write can re-push tag 0.1.2 with other bytes or delete the version: consumers refuse the mismatch (correct) but every gate and review-evidence run then fails until the maintainers repair the registry; signatures protect integrity, not availability or the pinned meaning of a tag.

Proposed resolution: Read back and record the package's access settings in kit-channel-setup (inheritance off, writers none, admins named) and the organisation's package deletion policy; note in kit-maintainers.md that the registry, not kit_release.py, is the last line, and in kit.md section 11 that a descriptor mismatch may mean the registry was altered, with the maintainers to call. Optionally cache the verified archive in CI (actions/cache keyed on the pin's sha256) so a registry outage does not fail every check.

Verification: A PRG row quoting gh api output for the package's permissions and a kit-channel-setup resolves: row; kit-maintainers.md section 4 names the registry-side control.

Already tracked: kit-channel-setup (PRG-598) is open and names the package entry and a read token, not the package's write access or deletion policy.

Verifier note (evidence): Evidence holds, and the finding itself marks the write-access claim as inference (observed=false); writers' package write was not observable here either. Severity lowered: the consumer pin (sha256) and the signature keep integrity, so the guide's 'never changes meaning' stays true; the residual risk is availability (a writer's branch workflow deleting or re-pushing a version breaks gate and review-evidence until repaired), before any outside project and with gam not yet adopted. One part of the resolution is already done: kit.md section 11 row 'archive descriptor ... does not match the pin' already says 'or the registry serves other bytes; check the pin against the maintainers' release note'. What is new against the records: kit-channel-setup does not cover the package's write/admin access or deletion policy, and kit-maintainers.md presents the client-side refusal as the control.

### F-129 Release 0.1.3 is not published, so the released kit still refuses gam's chosen implementation.dir; kit-pilot's other preconditions are also open

Severity low; category strategic-concern; confidence high; observed True; sources: The SDD kit as a product for other projects: portability, correctness of the installed form, distribution security (release trust chain, installed workflows, update path, licence, read-only GUI, readiness for kit-pilot 2026-10-30)

Requirement: DEC-115, DEC-106, kit-pilot (due 2026-10-30), F-13

Location: gh api /orgs/cyberskill-official/packages/container/sdd-kit/versions; sdd/records/decisions.md DEC-115; sdd/records/progress.md PRG-742 (last next:); gh api repos/cyberskill-official/gam/rulesets and branches/main/protection

Evidence: Package versions read 2026-10-11: one version, tag 0.1.2, created 2026-10-10T06:17:16Z; local tags kit-v0.1.0..0.1.2 only. DEC-115: "kit-pilot proceeds after a kit release that accepts '.' as implementation.dir"; HEAD holds the change (test_the_whole_repository_may_be_the_implementation, PR #287 merged) unsigned. status.py last next: "release 0.1.3 (workflow diff against 1a41d7f0, tag, read back, install); then the kit adopted in gam". gam read back: no rulesets, main "Branch not protected", no sdd/kit.py, open items kit-channel-setup, gam-repo-secrets (PRG-730), kit-licence. No row defines what the pilot must demonstrate to count as F-13's "pilot on a real second repository".

Impact: Nineteen days remain. The pilot needs, in order: release 0.1.3 published and read back; package access recorded (kit-channel-setup); gam's working-branch ruleset with required checks gate and review-evidence and code-owner review on /.github/ (kit.md section 7 items 2 and 5); gam-repo-secrets judged; the licence question (next finding); then adopt, the constitution adoption row, spec, plan, tasks and a Gate 1 in gam. Without an acceptance definition, the pilot can end without proving portability.

Proposed resolution: Record a kit-pilot checklist row listing those steps with owners, and define the pilot's acceptance (for example: gam passes gate and review-evidence on a non-Stephen pull request, one kit-update pull request is opened and merged, and status.py --check is green on gam with no CyberOS value). A DEC row is not needed except for the licence.

Verification: status.py shows the checklist row; gh api on gam shows the ruleset and required checks; the package lists 0.1.3; a later row resolves:kit-pilot citing the acceptance evidence.

Already tracked: kit-pilot is open (PRG-247) and the next: line names release 0.1.3; the ordered checklist, the gam ruleset gap and the missing acceptance definition are not recorded.

Verifier note (evidence): Mostly tracked: release 0.1.3 is the recorded next step, and gam's ruleset and required checks are adoption steps in kit.md section 7, which are done during the pilot, so their absence today is expected, not a defect. The claim 'No row defines what the pilot must demonstrate' is partly wrong: REC-AUDIT-002 F-13 (audit-2026-10-04-sdd-benchmark.md:116) gives the verification 'Unmodified tool passes on a second repo', and the closure ledger (audit-closure-2026-10-08.md:69, :112) carries F-13 as 'partly' pending kit-pilot. What is new: that criterion is thin for the installed form (no non-Stephen pull request through review-evidence, no update pull request), and no ordered checklist exists. Lowered to low: these are planning and acceptance-definition gaps on a dated pilot, not on the Gate 2 path.

### F-130 No licence or terms anywhere in the kit, while adopting it commits the installer, workflows and rendered templates into gam, a public MIT repository

Severity low; category strategic-concern; confidence high; observed True; sources: The SDD kit as a product for other projects: portability, correctness of the installed form, distribution security (release trust chain, installed workflows, update path, licence, read-only GUI, readiness for kit-pilot 2026-10-30)

Requirement: DEC-103 (kit-licence), DEC-106, DEC-108

Location: git ls-files (no LICENSE, NOTICE or terms file); sdd/tools/kit_release.py:52-64; sdd/tools/kit.py:1-27; gh api repos/cyberskill-official/gam (license MIT, public); sdd/records/audit-closure-2026-10-08.md:111

Evidence: `git ls-files | grep -i -E 'licen|terms|copying|notice'` returns nothing; grep for licence, terms, proprietary or copyright in kit.md, kit-maintainers.md, kit.py and the templates returns nothing. members() ships tools, templates, two workflows, the signer key and kit.md, no terms. DEC-108: the project commits "the installer file" (sdd/kit.py, 45 KB) "public in gam". gam: visibility public, license MIT. Closure ledger step 4: "`kit-licence` before any outside project"; DEC-103 wants "customer terms (a proprietary licence) ... before the first outside project receives the kit".

Impact: The moment gam adopts the kit, sdd/kit.py, sdd-gate.yml, review-evidence*.yml, kit-update.yml and the rendered AGENTS.md, templates and sdd.toml are published under gam's MIT licence by default, which is the part of the kit any copier needs to reproduce a scaffold; DEC-103's monetisation intent is undercut before the first outside customer exists.

Proposed resolution: Decide before the gam adoption (DEC row under kit-licence): either a copyright and terms header in kit.py and in every scaffolded file (and a LICENSE exclusion in gam for sdd/kit.py and the kit-written workflows), or an explicit acceptance that the committed installer and templates are MIT while the tools stay private. Ship a TERMS file in the archive once terms exist.

Verification: kit-licence resolved by a DEC row; kit.py and the templates carry the header; `tar tzf` of the next release lists the terms file.

Already tracked: kit-licence (DEC-103, PRG-582) is open for customer terms before an outside project; that gam is public and that the committed files fall under MIT is not stated.

Verifier note (evidence): Partly settled: DEC-108 shows Stephen chose, knowingly, a committed installer that is public in gam, so the kit.py part disagrees with a logged decision. gam is CyberSkill's own repository, not an outside project, so kit-licence's trigger has not been reached. What is new: the rendered workflows, AGENTS.md and templates committed into a public MIT repository would plausibly fall under gam's MIT licence, and kit-licence's scope says nothing about the CyberSkill-owned public pilot. That is a real point to decide before adoption, but with low impact: no outside customer exists and the tools themselves stay private. Lowered to low.

### F-131 The kit-update workflow acts against the scaffold's own rules on consequential actions, and a PR token owned by an exempt author makes a new installer mergeable with no human reading it

Severity low; category spec-gap; confidence high; observed True; sources: The SDD kit as a product for other projects: portability, correctness of the installed form, distribution security (release trust chain, installed workflows, update path, licence, read-only GUI, readiness for kit-pilot 2026-10-30)

Requirement: C-37 analogue in consuming projects (templates/AGENTS.md rules), DEC-105, DEC-115 (gam review rules as cyberos), C-36

Location: sdd/tools/templates/kit-update.yml:81, 124-137; sdd/tools/templates/AGENTS.md:55; docs/guide/kit.md:168, 193; sdd/tools/templates/constitution.md

Evidence: templates/AGENTS.md:55: "Consequential actions (push, merge, deploy, spend, provision, delete) need explicit authorization from the owner for that action." kit-update.yml:124-137 pushes a branch, opens a pull request and on failure deletes the branch, weekly, as github-actions[bot] or as the owner of SDD_KIT_PR_TOKEN (line 81: `GH_TOKEN: ${{ secrets.SDD_KIT_PR_TOKEN || github.token }}`). kit.md:193: "The update pull request's author is `github-actions[bot]`, or the owner of `SDD_KIT_PR_TOKEN`; it needs an approval unless that login is exempt." The template constitution has no delivery-controls clause. CyberOS's C-37: the agent "never opens, approves or merges a pull request" and Stephen's pull requests are exempt because he opens them. DEC-115: gam exempts zintaen.

Impact: In gam, storing Stephen's PAT as SDD_KIT_PR_TOKEN (the guide's suggested fix for the Actions setting) makes every update pull request an exempt author's, so review-evidence passes with no approval and the gate judges it with the old release; a new sdd/kit.py, code that runs with SDD_KIT_TOKEN and the repository token in CI, can be merged on green checks without anyone reading it. Projects adopting the scaffold's rules verbatim have a workflow that contradicts them from the first Monday.

Proposed resolution: kit.md section 7 item 4 and the kit-update header: the PR token must belong to an account that is not in review.approval_optional_authors (sdd_init.py verify could warn when SDD_KIT_PR_TOKEN's owner is unknown, at least document it); the scaffold's AGENTS.md should name the kit-update workflow as a standing authorisation for its branch push, pull request and branch deletion; gam's constitution carves it out explicitly. No approved-subject change in CyberOS.

Verification: kit.md section 7 item 4 states the rule; templates/AGENTS.md names the workflow; gam's constitution clause cites it.

Already tracked: no

Verifier note (evidence): Evidence holds, but kit.md section 9 already discloses the consequence (exempt token owner means no approval needed), and kit.md section 8 tells the merger to check an update pull request on its branch before merging. The proposed sdd/kit.py comes from a release verified with the pinned signer, so 'no human reading it' does not mean unverified code. Reading the AGENTS.md rule as binding a workflow the owner installed is a stretch, since the rule addresses agents. What is new: no guidance says the PR token must belong to a non-exempt account, and the scaffold names no standing authorization. Lowered to low.

### F-136 First-contact trust has no defined channel: the guide sends new projects to "the maintainers" for kit.py, the signer line and a token without naming who, how, or the fingerprint to compare

Severity low; category spec-gap; confidence high; observed True; sources: The SDD kit as a product for other projects: portability, correctness of the installed form, distribution security (release trust chain, installed workflows, update path, licence, read-only GUI, readiness for kit-pilot 2026-10-30)

Requirement: DEC-108, DEC-103; kit.md sections 2 and 12

Location: docs/guide/kit.md:20, 240; sdd/records/progress.md PRG-698

Evidence: kit.md:20: "the signer line is what makes every later check meaningful, so take it from the maintainers, not from a copy someone sent you." kit.md:240 (not supported): "A public channel for the installer, the signer line or the pin." The signer fingerprint exists only in PRG-698 (SHA256:niAsJxsMTSH8hCUiTmcfNBus8fD7utr7kuk+kNSYWdg), a private record. kit-maintainers.md names no hand-over step.

Impact: A project that is not CyberOS cannot distinguish a genuine bootstrap bundle from a tampered one; the whole chain (signature, pin, version stamp) rests on an unspecified first message. For gam this is Stephen handing himself the files, so it is a gap for the second customer, not the pilot.

Proposed resolution: Add to kit-maintainers.md a hand-over step (who sends kit.py and kit-signer.pub, by which channel, and that the recipient compares the fingerprint read over a second channel), and print the fingerprint in kit.md section 2. Pair with the key-custody finding.

Verification: kit.md section 2 shows the fingerprint; kit-maintainers.md has the hand-over step.

Already tracked: kit.md section 12 lists the missing public channel; the fingerprint and the hand-over procedure are not planned anywhere.

Verifier note (evidence): Correction: the signer key itself is committed at sdd/tools/kit-signer.pub, so the fingerprint can be derived from that file and from the release archive, and is not held only in PRG-698. The fingerprint text appears only in PRG-698, and the repository is private, so the finding's conclusion (no channel a second customer can use) stands. Severity low is right for the pilot stage, since gam is a CyberSkill repository.

### F-011 Adapters and the connector/evaluation work are proportionate to the destination; their blockers are Stephen's and Demo's open items, not over-building

Severity info; category enhancement; confidence high; observed True; sources: Strategic alignment with SDD's purpose and CyberOS strategy (baseline destination, sequencing to the first Gate 2, SDD-first and kit distribution, the ai/ workstream, Spec-as-Source, adapters and evaluation)

Requirement: U-01, U-02, U-03; AC-06, AC-24, AC-25, AC-27, AC-28; ADR-002, ADR-003, ADR-005; T-ADAPT01-01..04, T-PLAN03-02..09

Location: python3 sdd/tools/status.py task board sections 11, 12, 5 and open items; sdd/records/progress.md PRG-149..156, PRG-389, PRG-393, PRG-448, PRG-453; sdd/plan/plan.md:247-249 (section 7)

Evidence: ADAPT-01: four tasks reported complete with staging checks (PRG-149..156, 2026-10-04), exactly the scope of baseline section 9 and ADR-002 (projections, toggles, pins, fixtures); no further adapter work since. Evaluation: fixtures frozen (DEC-092), dry run 2026-10-06, harness local (DEC-085), attestations for Stephen's two routes (PRG-393), T-PLAN03-07 in progress waiting on attest-demo-workstation (owner Demo) and ollama-reattest; T-PLAN03-04 waits on P03-2/6/7 (Stephen, 9 days). app/connector commits since 2026-10-03: 38, against 276 in sdd/tools.

Impact: None adverse. The evaluation chain is the AC-06/AC-27 evidence that T-READY01-01 needs, so its blockers belong on the Gate 2 path list of the finding on the critical path.

Proposed resolution: No change; include P03-2/6/7, attest-demo-workstation and ollama-reattest in the dated Gate 2 path list.

Verification: status.py open items show those slugs with owners; the path list cites them.

Already tracked: yes: P03-2/6/7 (PRG-001), attest-demo-workstation (PRG-393), ollama-reattest (PRG-455)

Verifier note (evidence): Minor corrections: P03-2/6/7 are 10 days old at HEAD; commit counts by git log --since are 12 (app/connector) and 85 (sdd/tools). The item's only actionable content is to list the three slugs in the Gate 2 path list of the critical-path finding.

### F-021 Which audit record is authoritative for what, and where they still conflict

Severity info; category records-inconsistency; confidence high; observed True; sources: Integrity and consistency of the records and the audit trail

Requirement: none: a map for the lead, with the two live conflicts cited under their own findings

Location: sdd/records/audit-2026-10-03-sdd-process.md (frontmatter); audit-2026-10-04-sdd-benchmark.md (frontmatter); audit-2026-10-05-reaudit.md (frontmatter, section 3, section 4); audit-closure-2026-10-08.md (frontmatter, section 4 preamble); lessons.md (header); standing.md:138, :154, :177, :97, :122-123

Evidence: Each record states its own scope and commit: REC-AUDIT-001 facts at c0ea8496 with fixes applied in section 5; REC-AUDIT-002 facts at d9ac29a9 with remediation in PLAN-RW-001; REC-AUDIT-003 facts at 7fb5c78f, corrections appended as PRG-396..399, decisions DEC-086; the closure ledger states status of all 41 as of dd416017 under DEC-101 and defers to lessons.md for lessons ("The lessons register is the authority for these"). The register cites all three correctly (change log 2026-10-03 names the 001 file; 2026-10-04 names REC-AUDIT-002 with PRG-167; 2026-10-05 names REC-AUDIT-003 with PRG-396..399; section 5 roster cites REC-AUDIT-003/PRG-397; section 6 cites REC-AUDIT-001 F-10 and REC-AUDIT-003 correction 7). Conflicts found: ledger F-04/F-02 vs REC-AUDIT-003 section 3 (finding 2 above); ledger section 4 and bullet 9 vs lessons.md and status.py (finding 3 above). Minor: ledger says LSN-008 closed at PRG-418, lessons.md cites PRG-417 for the read-back; PRG-418 is the row that records the closure, PRG-417 the read-back, so both are right. REC-AUDIT-003 section 3 "F-13 - not re-checked" was later verified by the ledger (proposal-god-role.md:95 dated row, handoff status line); consistent.

Impact: None by itself; the map lets the lead attribute each later finding to the right document.

Proposed resolution: No action beyond findings 2 and 3; optionally the ledger frontmatter could state its precedence over REC-AUDIT-003 section 3 explicitly.

Verification: n/a

Already tracked: n/a

Verifier note (evidence): The two 'live conflicts' it refers to (findings 2 and 3 of its own batch) were not part of this set and are not examined here; only the map's own citations were checked.

### F-031 Plan section 6 heading 'deciding tests; all unrun' is approved immutable text that is now false for most rows, and no record or the v0.8 annex says so

Severity info; category records-inconsistency; confidence high; observed True; sources: Specification to tests traceability (AC-01..AC-42, REQ ids, plan section 6 verification map, spec section 13 UI states, e2e smoke scope, PRG binding rows vs test files)

Requirement: plan section 6; C-13 (approved files immutable); AGENTS.md rule that status is derived by the tool

Location: sdd/plan/plan.md:196; sdd/plan/ops/revision-v0.8.md (no mention); sdd/records/standing.md section 1

Evidence: grep 'all unrun' over sdd/plan, sdd/records and docs returns only plan.md:196. 32 of 42 rows have tests that ran at HEAD (stored vitest.json, 52 files). revision-v0.8.md section 1 lists plan.md changes for DEC-097 and DEC-099 only.

Impact: A reader of the approved plan concludes nothing has run; the per-AC run state exists only by cross-reading tasks and progress rows.

Proposed resolution: Add one line to standing.md section 1 (or the v0.8 revision annex) stating that the section 6 heading reflects the plan's approval date and that run state is derived from PRG binding rows and status.py; optionally carry the heading change into revision v0.8. No DEC needed.

Verification: Read the standing register line or the v0.8 annex row.

Already tracked: no

Verifier note (evidence): The heading is in the approved subject at 3c9db733 (v0.7); the v0.8 annex is still a draft revision (DEC-097 B2), so carrying the heading change into it is the only route that changes the text itself. I did not re-count the 32 of 42 rows.

### F-041 requestOrigin trusts client-supplied X-Forwarded-Host and X-Forwarded-Proto for the Secure cookie decision

Severity info; category enhancement; confidence medium; observed True; sources: authorization, security and secrets

Requirement: AC-37 (Secure on every non-localhost origin)

Location: app/src/db/server.ts:66-71; app/src/middleware.ts:21 (host for HSTS)

Evidence: `const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost"; const proto = h.get("x-forwarded-proto") ?? ...` (server.ts:66-70); sessionCookieOptions derives `secure: !isLocalhost(origin)` from it (server.ts:42). The middleware likewise decides HSTS from the Host header (middleware.ts:21, headers.ts:57).

Impact: Only the requester's own response is affected (a browser cannot set these headers cross-site), so no practical attack; on a self-hosted deployment without a header-stripping proxy a client could obtain its own cookies without Secure. Vercel sets the forwarded headers itself.

Proposed resolution: Derive the Secure and HSTS decisions from a configured application origin (for example NEXT_PUBLIC_APP_ORIGIN or NODE_ENV) rather than request headers, or document the trusted-proxy assumption in sdd/plan/ops/environment.md. Optional.

Verification: cookies.test.ts case: a request with X-Forwarded-Host: localhost on a deployed origin still receives Secure cookies.

Already tracked: no

Verifier note (evidence): Line citations corrected: server.ts:56-60 and :38-40. The trusted-proxy assumption is undocumented in environment.md, which supports the resolution's second option.

### F-051 The state model's Changes-requested state and the reject verdict have no record or transition

Severity info; category spec-gap; confidence high; observed True; sources: Data model, state model and migrations (ADR-001; architecture sections 2-3; spec sections 4-7; 35 migrations; schema snapshot; transition tests)

Requirement: spec section 5 Delivery row (Submitted for review, Changes requested, Accepted), section 4 state table

Location: app/supabase/migrations/0006_packages_review_gate1.sql:64; 0014:69-70; 0026:259-260; spec.md section 5

Evidence: decisions.verdict allows 'reject' (0006:64) but gate1_approve inserts only 'approve' (0014:70) and gate2_accept only 'accept' (0026:260); no function writes a rejection or a changes-requested record. The only negative signal is an open blocking finding (0017) shown through acceptance_blockers.

Impact: A reviewer comparing spec section 5 to the schema will ask where Changes requested lives; the answer (derived from open findings) is not written anywhere.

Proposed resolution: Either state in the delivery view and the spec that Changes requested is derived from open blocking findings, or add an explicit changes_requested decision kind. Spec-debt token; no code change needed for the first reading.

Verification: Read-back of the spec note or the new record in delivery_view.

Already tracked: no

Verifier note (evidence): Citations hold. The records-level Gate 2 format (gate2-record-and-review.md:84) does define a reject verdict in prose, which is worth naming in the spec note the finding proposes so the two readings (records row vs database decision) are reconciled together.

### F-075 status.py accepts task-completion fields by presence only and never checks the checks: field AGENTS.md requires

Severity info; category spec-gap; confidence high; observed True; sources: SDD tooling, CI workflows and the kit as control mechanisms

Requirement: AGENTS.md remediation-wave conventions ("The check row after it names commit:<sha>, checks:<suite: files/tests passed> and ... report-sha256"), RW-ENF-04

Location: sdd/tools/status.py:595-601; AGENTS.md (conventions list, "checks:")

Evidence: status.py:598-599: `for field in ("files:", "deviations:", "docs:"): if field not in c[5]: fail(...)` tests substring presence only (`deviations:` with any text passes); `grep -n "checks:" sdd/tools/status.py` finds no enforcement of the checks: token, while AGENTS.md lists it beside commit: and report-sha256:. The stored-report rule (status.py:684-705) does bind completions of the [evidence] packages to a passing report, which is the substantive control.

Impact: For tasks outside the [evidence] packages a row can say `deviations: see above` and `checks:` nothing; the convention in AGENTS.md is stronger than the tool. Low because the stored-report rule covers every first-Gate-2 package.

Proposed resolution: Either drop checks: from the AGENTS.md convention or have status.py warn when a completion row of an enforced task has no checks: or report-sha256: within its binding window; record the choice.

Verification: AGENTS.md and status.py agree on the field list; a fixture with `deviations:` empty or `checks:` missing produces the documented result.

Already tracked: no

Verifier note (evidence): Citation correction: field check at status.py:613-614 and stored-report rule at 649-706 (the finding gives 595-601 and 684-705).

### F-087 Due dates within the next week cluster on Stephen and Demo while the ordered work is kit-first; none of them is on the Gate 2 critical path by design

Severity info; category strategic-concern; confidence high; observed True; sources: Operational readiness and the path to the first Gate 2

Requirement: DEC-101, DEC-104 (decision handling), closure ledger section 5, standing section 6

Location: sdd/records/audit-closure-2026-10-08.md:106-116; status.py open items; progress.md PRG-271, PRG-399, PRG-455, PRG-393; lessons.md LSN-015, LSN-016

Evidence: Open items with dates: cloud-secrets 2026-10-12 (Stephen), p3-screenshot-review 2026-10-12 (Demo), ollama-reattest 2026-10-13 (Stephen), LSN-015 and LSN-016 2026-10-16 (process checks), runbook-pitr-stale 2026-10-30, kit-pilot 2026-10-30, monthly review 2026-11-02, T2 attestations 2026-11-04; the runner label change 2026-10-19 is already covered. DEC-101 and closure ledger section 5 order the work kit -> process checks -> kit-viewer -> release channel -> kit-pilot -> revision v0.8 -> judgment items, and list cloud-secrets and preview-environment as 'Not SDD, kept on their own dates'. status.py: 44 open items, median age 6 d, last three sessions (PRG-701..742) kit work.

Impact: Informational: the records are consistent with Stephen's stated priority, but a reader looking for when CyberOS itself reaches its first Gate 2 finds no date and no ordered step; the Gate 2 blockers (finding 1) are each individually open and collectively unscheduled.

Proposed resolution: At the next analyst session, add a dated 'CyberOS path to Gate 2' subsection to the closure ledger or standing section 6 with the blocker order from finding 1 and the two due dates already set, so the kit-first order and the product's own path are both visible; Stephen confirms or re-orders it (DEC-104 question).

Verification: A dated section in a living record lists the Gate 2 blockers in order with owners; status.py's last recorded next step names a Gate 2 step at some point.

Already tracked: DEC-101 and the closure ledger section 5 record the priority; the absence of a product-side sequence is what is new.

Verifier note (evidence): Informational and consistent with DEC-101. What is new is the absence of a product-side Gate 2 sequence. Info severity is appropriate.

### F-095 Draft and proposal content, revision content and request bodies have no size bound; only short text fields are bounded at the route layer

Severity info; category enhancement; confidence high; observed True; sources: Edge cases, failure paths and concurrency of the protected operations (SQL transition functions, route handlers, domain wrappers, connector worker, race tests)

Requirement: none (hygiene; spec section 14 lists technical constraints but no payload limits)

Location: app/src/domain/membership.ts:11-14 (requireText max 200); app/src/domain/drafts.ts:39-46 (validateSaveBody); app/src/app/api/_lib.ts:11-15 (json); app/supabase/migrations/0001_schema_v0_people_and_drafts.sql:66, 0006:140-141, 0024:103-114

Evidence: validateSaveBody checks only that content is an object (drafts.ts:43); json() reads the whole body with no length check (_lib.ts:12); `grep -rn 'bodySizeLimit|maxBodySize|content-length' src next.config.*` finds nothing; draft_versions.content and package_revisions.content are unbounded jsonb (0001:67, 0006:140); handoff files are digest- and size-checked but not bounded (0024:109-111). requireText bounds names and labels at 200 characters (membership.ts:11-14, 19 call sites).

Impact: A member can store a multi-megabyte draft version or revision; every later export_task_bundle returns the full content inline (0007:107), canonical_sha256 hashes it on each save, and connector_material ships it to the workstation on each claim. Single organisation, pre-pilot: an availability nuisance, not an exposure.

Proposed resolution: Reject bodies above a fixed size in json() (for example 1 MiB) and add a `check (pg_column_size(content) < ...)` or a length check in save_draft, create_revision and propose; document the bound in section 14 at the next revision.

Verification: Route test posting a 2 MiB draft gets 413 or 422; `select pg_column_size(content)` on the largest row stays under the bound.

Already tracked: no

Verifier note (evidence): The claim of 'no size bound' needs qualifying. On the approved deployment target, each request body is capped by Vercel at 4.5 MB (architecture.md:61; the deployment itself was not examined). The application imposes no bound of its own, and repeated multi-megabyte saves can still accumulate as rows. No requirement is violated and the finding presents itself as an enhancement, so it is not refuted, but info fits better than low.

### F-096 Project archive and task bundle are built and returned as one JSON document with no streaming or size bound; the tracked zip item covers packaging, not size

Severity info; category enhancement; confidence medium; observed True; sources: Edge cases, failure paths and concurrency of the protected operations (SQL transition functions, route handlers, domain wrappers, connector worker, race tests)

Requirement: REQ-EXP-01..05, AC-12; spec section 13 'Export' row

Location: app/supabase/migrations/0007_exports_trace_lessons.sql:111-140 (export_project_archive), 78-108 (export_task_bundle); app/src/app/api/v1/exports/route.ts:13-17; sdd/records/progress.md PRG-094 (pending:T-PORT01-02-zip)

Evidence: export_project_archive aggregates every package_revision, decision, review and draft_version of the project into v_records (0007:119-124), every binding into v_att (0007:125-126) and every matching request_log row into v_history (0007:128-129), stores the manifest in exports and returns manifest plus history in one jsonb (0007:138-140). export_task_bundle returns the revision content, tasks, authorization and the full trace inline under 'files' (0007:107). The route serialises that with NextResponse.json (route.ts:17). PRG-094 tracks 'bytes packaging of objects/ and history.ndjson into a downloadable archive' (T-PORT01-02-zip) and says nothing about size or streaming.

Impact: At pilot scale (one organisation, tens of records) the response is small. As draft_versions grow (every save and every conflict is a row) the archive response grows without bound and is materialised twice (Postgres jsonb, Node JSON). A failed export leaves no partial state (one transaction), which is correct.

Proposed resolution: When T-PORT01-02-zip is implemented, stream the archive (records as separate files, history as ndjson) rather than returning one JSON body, and page draft_versions. Fold into the existing open item rather than a new row.

Verification: Export a project with a few thousand draft_versions on staging and watch response size and time; the zip implementation writes files incrementally.

Already tracked: T-PORT01-02-zip (PRG-094) tracks packaging into a downloadable archive; new here: no size bound or streaming in the current JSON response

Verifier note (evidence): One correction to the evidence. export_project_archive's v_records (0007:119-124) holds one small manifest entry per record (type, id, version, path, sha256), not record content, and v_history holds small entries. The archive response therefore grows by roughly a few hundred bytes per row, not by content size. Only export_task_bundle returns content inline (one revision plus trace, 0007:107). There is a relevant bound the finding missed: architecture.md:61 names Vercel's 4.5 MB function limit, which would become the eventual failure mode for a very large JSON response. That is not observed, and it is far beyond pilot scale. What is new beyond PRG-094 is that size and streaming are not tracked. Folding it into T-PORT01-02-zip, as proposed, is appropriate. Severity info.

### F-114 Records growth measured: progress.md adds about 60KB a day, 27 rows exceed 2000 characters, the tool still runs in 3.3 s

Severity info; category strategic-concern; confidence high; observed True; sources: maintainability, code quality and documentation currency

Requirement: records-growth (REC-AUDIT-003 correction 7); [enforcement] long_row = 2500

Location: sdd/records/progress.md (612,092 bytes, 742 rows); sdd/sdd.toml:65; sdd/tools/status.py:628

Evidence: Rows and bytes per day from the row timestamps: 10-01 23/16KB, 10-02 55/39KB, 10-03 69/61KB, 10-04 103/78KB, 10-05 173/119KB, 10-06 77/69KB, 10-07 51/59KB, 10-08 92/82KB, 10-09 46/45KB, 10-10 53/42KB. 74 rows over 1500 chars, 27 over 2000; long_row = 2500 so only four warn (PRG-509, 510, 514, 701). decisions.md: 115 rows averaging 1258 chars. `time python3 sdd/tools/status.py --check`: 3.25, 3.25, 3.37 s real. Readers of progress.md: status.py, sdd_docs.py (via sdd_config paths), release_notes.py, sdd_view.py and the tests.

Impact: No performance problem yet; the cost is reading, not parsing. At this rate the file passes 1MB in about a week, and GitHub's web view of a markdown file that size was not checked.

Proposed resolution: Input for Stephen's records-growth judgment (already open): if rows are to stay short, lower long_row toward 1500 from the next PRG number on (the warning is prospective) and move detail to annexes as AGENTS.md already says. No new item.

Verification: status.py output after the change; rows over the threshold counted by the same awk.

Already tracked: records-growth open (judgment, PRG-586); new are the measurements.

Verifier note (evidence): Correction: nine rows exceed 2500 characters (PRG-134, 139, 149, 155, 161, 509, 510, 514, 701), not four. Only four warn because rows below from_prg = 178 are exempt, not because of the threshold. So the resolution's claim that lowering long_row is prospective 'from the next PRG number on' is wrong: lowering it to 1500 would warn at once on every existing row from PRG-178 over 1500 (31 rows from PRG-500 alone). A prospective change would also need a separate start number. What the finding adds to the open records-growth item is the measurements.

### F-115 A 300 ms sleep is the only guard in the no-retry assertion of the TLS test

Severity info; category enhancement; confidence high; observed True; sources: maintainability, code quality and documentation currency

Requirement: AC-40 (unverifiable certificate never retried without TLS)

Location: app/tests/tls.test.ts:107

Evidence: tls.test.ts:107 `await new Promise((r) => setTimeout(r, 300));   // time for any (forbidden) retry to show up`. The assertion that no plaintext retry arrived is therefore bounded by wall-clock time; under load a late retry would pass unnoticed. It can only pass falsely, never fail falsely, so it is not a flake.

Impact: Low: the criterion's negative half is checked with a timing window rather than a positive signal.

Proposed resolution: Optional: have the client expose a completed/aborted promise (it already takes an AbortSignal) and await it instead of sleeping. No records action.

Verification: No setTimeout in tls.test.ts; AC-40 tests still pass.

Already tracked: no

Verifier note (evidence): The same helper serves all four AC-40 cases (lines 112-135), so the timing window applies to the wrong-CA, wrong-host and TLS-refused cases alike.

### F-124 Session cadence (156 sessions in ten days, 43 on 2026-10-05) and per-session arrival ritual feed the records-growth question that is still undecided with no date

Severity info; category strategic-concern; confidence medium; observed True; sources: Governance practice versus the constitution (C-26..C-41) and the business-analyst rule in AGENTS.md

Requirement: C-41, C-27; REC-AUDIT-003 correction 7 (records-growth); AGENTS.md arrival protocol steps 1-5

Location: sdd/records/progress.md (session:start rows: 6, 6, 12, 20, 43, 15, 10, 21, 12, 11 per day 2026-10-01..10); sdd/records/standing.md:122 (records-growth "since PRG-586"); sdd/records/audit-closure-2026-10-08.md section 3 row 7 and section 5 step 7; status.py: records-growth open 3d; progress.md 612 KB, 742 rows

Evidence: Count of session:start rows per day from progress.md: 2026-10-05 43, 2026-10-08 21, 2026-10-09 12, 2026-10-10 11; 38 sessions between PRG-586 and PRG-742 over three days, most lasting 10 to 40 minutes, each opening with the arrival protocol (status.py, standing.md, rows since the last session:end) and closing with a session:end row. PRG-586 opened records-growth "owner Stephen due before the v0.8 package is frozen"; the closure ledger lists it as J/R; no later row touches it. status.py warns on four rows over 2,600 characters (PRG-509, 510, 514, 701).

Impact: Each session adds four to eight rows; the governance narrative is now 612 KB that no reviewer reads end to end, which is how finding 1 (an unrecorded owner decision) and finding 4 (a rule living only in rows) can coexist with a green records check. The question of what belongs in the constitution versus an annex, and what belongs in a row versus an annex, has an owner but no date.

Proposed resolution: Give records-growth a date (the v0.8 freeze is itself undated) and fold two concrete choices into it: a cap on rows per session with detail in dated annexes (the status tool already warns), and a shorter arrival protocol for consecutive sessions on the same branch. DEC row; the constitution part goes through C-31 in v0.8.

Verification: standing.md section 6 shows records-growth with a due date; a later status.py run shows fewer long-row warnings and a falling rows-per-session count.

Already tracked: yes: records-growth (PRG-586, standing.md:122, closure ledger correction 7); new here is the session-count evidence and that the item has no date

Verifier note (evidence): Mostly tracked: records-growth is open with owner and due point; new here is only the session-count evidence. The causal link to F-121 and the rows-per-session claim are inference. Session count after PRG-586 is 36 by grep, not 38. As a strategic observation with an existing tracked item it is info rather than low.

### F-137 On a broken base configuration review-evidence drops the approvers list as well as the exemptions, widening who can approve exactly when the base is in a bad state

Severity info; category enhancement; confidence medium; observed True; sources: The SDD kit as a product for other projects: portability, correctness of the installed form, distribution security (release trust chain, installed workflows, update path, licence, read-only GUI, readiness for kit-pilot 2026-10-30)

Requirement: C-36 (approvals by listed accounts, DEC-099), C-37

Location: sdd/tools/review_evidence.py:71-85; docs/guide/kit.md:141, 191; sdd/tools/test_review_evidence.py:76-99

Evidence: review_evidence.py:72-75: "Fails closed (RV6-F3): a missing file, or any configuration problem, exempts nobody. The approver list is then not applied either (any non-author approval counts)". Any check_values problem triggers it, including ones unrelated to [review] (a malformed roles.former.until, kit.signer, docs.constitution_id; sdd_config.py:324-376). kit.md:141 documents it. The base can be broken by an admin's direct push (ruleset bypass actors are empty on cyberos, but gam has no ruleset at all, gh api 2026-10-11).

Impact: With review.approvers set (DEC-099 from the v0.8 Gate 1), a base branch whose sdd.toml is invalid for any reason accepts an approval from any collaborator until repaired; the repair pull request is also judged under the widened rule. Bounded: the records check on the base fails loudly and the exemptions are still off.

Proposed resolution: Keep approvers when the [review] section itself parses and validates, discarding only the exemptions; print which problem caused the widening. Record as a kit enhancement, no DEC row.

Verification: test_configuration_fails_closed gains a case: a problem outside [review] keeps the approvers list.

Already tracked: The behaviour is documented as deliberate (RV6-F3); the widening of the approvers list on unrelated problems is not discussed.

Verifier note (evidence): The cited requirement 'C-36 (approvals by listed accounts, DEC-099)' overstates C-36: the listed-approver rule takes effect only at the v0.8 Gate 1. Narrowing the fallback so it keeps approvers when [review] alone validates is a reasonable kit enhancement for after that Gate 1, but it revisits a reviewed design (RV6-F3) and is not a defect.



## Folded duplicates

| Folded | Kept as |
|---|---|
| F-003 | F-063 |
| F-004 | F-076 |
| F-009 | F-016 |
| F-010 | F-122 |
| F-012 | F-001 |
| F-015 | F-120 |
| F-020 | F-081 |
| F-036 | F-064 |
| F-044 | F-052 |
| F-045 | F-033 |
| F-049 | F-099 |
| F-059 | F-026 |
| F-065 | F-081 |
| F-083 | F-026 |
| F-092 | F-033 |
| F-093 | F-038 |
| F-098 | F-047 |
| F-116 | F-001 |
| F-117 | F-063 |
| F-123 | F-064 |
| F-125 | F-067 |
| F-126 | F-122 |
| F-133 | F-016 |
| F-134 | F-122 |
| F-135 | F-068 |

## Refuted candidates

- F-018 [info] Spec-debt tokens of DEC-093, DEC-094 and DEC-096 were opened without an owner or due point, and the tool's owner/due hygiene check never looks at DEC rows. Refuted: evidence: Evidence: script over decisions.md confirms DEC-093, DEC-094 and DEC-096 rows contain neither 'owner' nor 'due' and status.py:622-627 (9d) iterates prg rows only. But the finding's core claim ('no owner or date anywhere the tool can see'; 'PRG-478 and PRG-482 restate the decisions and add none') is false: progress.md PRG-478 carries 'pending:spec-debt-DEC-093 owner Claude (analyst; drafts the text in a revision, Stephen approves at its Gate 1) due with the Gate 1 of the next revision that changes the specification, and before the first Gate 2'; PRG-482 carries 'pending:spec-debt-DEC-094 owner Claude (analyst; ...) due with spec-debt-DEC-093' plus owner/due for member-ai-source-proposals and member-ai-source-other; PRG-534 carries 'pending:spec-debt-DEC-096 owner Claude (analyst; drafts the C-37 text, Stephen adopts it under C-31) due with the next constitution revision, before the first Gate 2 (T-READY01-01)'. These are the opening progress rows the AGENTS.md:62 convention speaks of, and 9d reads them (it would warn if owner/due were absent). Context: not separately tracked, but nothing is missing. Severity: no requirement is violated; the only residue is that the DEC rows themselves lack owner/due and 9d does not read DEC rows, which is a pure enhancement.; severity: 
- F-027 [medium] Four staging suite reports since 2026-10-05 (PRG-356, 374, 470, 511) were kept on the Mac and never archived, although LSN-013 claims every new staging report is stored. Refuted: evidence: Evidence lens: ls sdd/records/evidence/staging shows only 9f2b8f97..., PRG-051 and ba367ddb; ci/MANIFEST.md staging table (lines 52-56) has three rows (ba367ddb, PRG-051, 9f2b8f97). PRG-356, PRG-374, PRG-470 and PRG-511 (progress.md lines 374, 392, 488, 529) each state the vitest.json SHA-256 'kept on the Mac' and none uses the report-sha256: token, so status.py's stored-report check (lines 700-715, which only fires on REPORT_TOKEN hits on enforced task rows) never sees them. That part holds. But the headline claim that LSN-013 'claims every new staging report is stored' is the opposite of what the record says: lessons.md line 28 LSN-013 has the control column 'no — reports up to 3e1a3bbf are kept ... but archiving new reports is still manual (ci-evidence-archive is open; ledger due 2026-12-15)', status 'open', due 2026-11-30; audit-closure-2026-10-08.md line 96 lists LSN-013 as O (open) and line 116 keeps it on its own date. The register does not overstate the control, and the proposed resolution 'set LSN-013 status to partial' is moot. Context lens: what IS new and unrecorded: LSN-013 relies on a token 'ci-evidence-archive' that no progress row ever opened (grep -rn ci-evidence-archive sdd/records finds it only in lessons.md; status.py open items do not list it), so the four specific unarchived reports behind the DEC-066 pushes of 0028-0035 to main are tracked only by a phantom id. Severity lens: still medium, pre-Gate-2, bounded; the reports exist on one laptop per the rows and can be archived.
- F-040 [info] The objects table is granted SELECT to authenticated and listed in the catalog as 'filtered by its RLS policies' but has no policy, so the grant is dead and the catalog reason is wrong. Refuted: evidence: Evidence refuted: objects does have a policy. app/supabase/migrations/0003_objects_and_read_paths.sql:41-42 `create policy objects_member_read on objects for select using (exists (select 1 from object_bindings b where b.sha256 = objects.sha256 and b.tombstoned_at is null and is_current_member(b.project_id, auth.uid())))`, and schema.snapshot.sql:789 `CREATE POLICY objects_member_read ON public.objects ... FOR SELECT`. My own pass over the snapshot (ALTER TABLE ... ENABLE ROW LEVEL SECURITY minus CREATE POLICY ... ON) returns allowance_reservations, device_attestations, object_access_log, pairing_codes, request_log; objects is not in the list. So the SELECT grant (0025:30, catalog line 38) is live and the catalog reason 'rows filtered by the table's RLS policies' is correct. Context: nothing to add. Severity: with the premise wrong there is no inconsistency and no impact.; severity: 
- F-072 [info] The remote-branch live-session scan (F-11) exists in status.py but has no test, and the closure ledger still says the warning cannot see cloud sessions. Refuted: evidence: The F-11 scan exists in status.py, but at :409-441, not :446-481. The finding's grep searched only test_status.py. A fixture test does exist: sdd/tools/test_kit.py:603 test_an_open_session_on_another_branch_is_reported creates refs/remotes/origin/elsewhere and asserts 'POSSIBLY LIVE elsewhere' (:606-614), and test_kit.py:347 labels the block as REC-AUDIT-001 F-11. PRG-591 (progress.md:609) says 'each has a fixture test'. So the headline 'no test' claim is false. The ledger part holds: audit-closure-2026-10-08.md:46 still reads 'partly ... the warning cannot see them', there is no dated note below it (grep finds F-11 only at :46, :67, :109), and the header at :5 requires one. status.py:409 says cloud sessions push their own branch, which the scan now reads.
- F-082 [low] The status board still shows first-wave caveats on AC-02/AC-08 checks (real-provider sign-in, DB-branch race, parallel-API race) that no row has closed although the remote runs and a real sign-in happened. Refuted: evidence: status.py prints the parenthetical statuses for T-GUI01-02 (PRG-011), T-GUI01-03 (PRG-009), T-GUI01-04 (PRG-014) and T-GUI03-02 (PRG-025), as the finding says, and only caveat:PRG-014 (with others) is tokenized in PRG-094 (progress.md:112). However, PRG-051 (progress.md:69) records 'full suite against the staging branch (Supabase Postgres 17, session pooler) - 83/83 pass; AC-08 double save and AC-18 double approval raced on separate connections' with resolves:AC-08-parallel and resolves:AC-18-parallel. PRG-025 (progress.md:43) opened pending:AC-18-parallel for exactly its 'two concurrent approvals' race. PRG-054 (progress.md:72) records 'Real provider path verified on the main project' for Google sign-in on 2026-10-02, long before PRG-393. The finding's central claim, 'no row states which test exercised the two-saves race or the parallel Gate 1 race on Postgres', is therefore false.
- F-100 [info] The 'one active job per device' check in connector_claim is not serialized, so two connector processes sharing one device token can each claim a job. Refuted: evidence: Read 0030_connector_availability.sql:70-90 and the snapshot version (schema.snapshot.sql ~1795-1815); 0030 is the last migration that defines connector_claim. Before the busy check, line 77 runs `update devices set last_seen_at = now() where id = v_dev.id;`, which takes a row lock on that device. A second concurrent connector_claim with the same token blocks on that UPDATE until the first transaction commits. Under READ COMMITTED each PL/pgSQL statement takes a fresh snapshot, so the busy check at 79-80 then sees the first call's claimed job and returns 'busy'. Claims per device are therefore already serialized, and the claimed race of two 'claimed' results does not happen.; severity: 
- F-103 [low] The UTF-16 and commit-encoding scanners are inline Python duplicated verbatim in sdd-gate.yml and precheck.sh, with no test. Refuted: evidence: Ran grep -n 'python3 -I -c' on sdd-gate.yml and precheck.sh: scanners at sdd-gate.yml:175 and :191 and precheck.sh:44 and :58. Read both copies (sed -n 170,210p / 40,80p); the logic is identical apart from indentation, so the duplication is real. The central claim that 'no test_*.py exercises them' is false. sdd/tools/test_status.py:401-520 defines class SecretScanCommands ('The gate's message and UTF-16 commands, run as written in the workflow on a throw-away repository'). It pulls the commands out of sdd-gate.yml through scan_command() and runs them against fixture repositories, including a UTF-16 BOM file at :513-517 and encoding-header commits at :449-489. test_status.py:103-110 also reads precheck.sh and asserts that both files contain the cat-file pipeline and the BOM tuple line. The claim that 'the kit template carries the same text' is also false: grep for UTF-16 and 'python3 -I -c' in sdd/tools/templates/sdd-gate.yml finds nothing. The audit-closure ledger tracks LEGACY_TIP duplication (line 35 and :108), not this.


## Coverage per dimension

### Strategic alignment with SDD's purpose and CyberOS strategy (baseline destination, sequencing to the first Gate 2, SDD-first and kit distribution, the ai/ workstream, Spec-as-Source, adapters and evaluation)

Examined: Read in full: AGENTS.md; sdd/constitution.md (C-01..C-41); baseline-v0.2.md sections 1, 4, 5, 8, 9, 10 (lines 38-76, 137-202, 293-302, 347-435); spec.md sections 1, 11, 17 and the AC-06/27/31-33 rows; plan.md sections 1, 3.1, 3.5, 3.7, 5, 7, 8; tasks.md sections 4, 11, 13, 14, 15 and T-BOOT-05; architecture.md section 8; ADR-001, 002, 003, 006 (decision parts); decisions.md DEC-101..DEC-115; standing.md sections 2, 3, 6, 7; audit-closure-2026-10-08.md; lessons.md; kit-docs-audit-2026-10-10.md; sdd/plan/ops/revision-v0.8.md; sdd/plan/ops/environment.md (Supabase and Vercel tables); sdd/sdd.toml; app/generation/gen-draft-v1.md header and inputs; gate2-record-and-review.md header; .github/workflows/sdd-gate.yml (triggers and app job), kit-release.yml header, dependabot.yml, semgrep.yml path includes, gitleaks.toml paths, root CODEOWNERS; docs/guide/kit.md scaffold sections; sdd/tools/status.py rule 9e and its test. Ran: python3 sdd/tools/status.py (read-only, full output); git ls-files ai/ (0 files at HEAD); git branch -r; git log --since=2026-10-03 --no-merges --name-only (commit counts per directory and per day); git log on the four epic-* branches; grep of progress.md and decisions.md for epic, ai/, #266..#269, #272..#286, SOURCE01, READY01, PLAN02-09, preview-environment, cloud-secrets, kit-*, P03-2, collaborator and Write; read rows PRG-041, 178, 393, 399, 545..558, 586, 593, 700..742, DEC-022. GitHub read-only: gh pr view 272, 277, 284, 286 (bodies, files, check rollup), gh issue view 266..269 (bodies), issue comments by zintaen on #266 and on the four PRs, check-runs on fa481b29, collaborators (direct and outside) and teams of cyberos, members of team Core, DattruongRyan1912's permission, gam repository metadata, root listing and collaborators, PR #239 metadata; file contents of ai/.env.example, ai/README.md and ai/backend/scripts/dev_token.py at epic-4-observability-handover.

Not examined: The ai/ source code itself beyond the three files named (no review of its security or quality; a separate dimension); when the Write grants to team Core and to DattruongRyan1912 were made (the organization audit log was not queried); the contents of the coverage inventory rows on main (what the GUI classifies as generated versus transitional); whether cloud-secrets (due 2026-10-12) has been acted on outside the records; the gam repository's history beyond its root listing and collaborators; the Vitest, Playwright and tool test suites (run by the lead); the quality of the evaluation fixtures and dry run; the kit's installer and signing code (another dimension); the legacy/v1 branch.

Sound: The approved subject is unchanged since 3c9db733 (status.py: unchanged across all six paths) and every recorded Gate 1 names an exact commit. DEC-102 correctly states that serving other organizations from the CyberOS GUI is multi-tenant and needs a baseline revision, and the kit's read-only view (sdd_view.py, PRG-593) keeps the GUI-first boundary: no server, sign-in or database, so C-04 and REQ-SCOPE-01 are not misstated. The closure ledger (REC-AUDIT-CLOSE-001) rests each status on named evidence and separates operations items with their own dates, as DEC-101 requires. SDD-ADAPT-01 is exactly what baseline U-01/U-02 and ADR-002 ask for (versioned projections, four toggle combinations, pins and fixtures; PRG-149..156) and is proportionate; the connector and evaluation work (ADR-003, DEC-085, DEC-089 to DEC-092, EVAL-FIXTURES-v0.2 frozen, dry run 2026-10-06, T2 attestations PRG-393) follows the approved evaluation path of revision v0.7 and is proportionate to AC-06/AC-27; it is blocked on decisions, not over-built. The generation contract records of T-SOURCE01-02 (PRG-041: contract frozen by digest, run manifests accepted only when inputs are a subset of allowed inputs, self-assessment refused) match REQ-SRC-05/06. The kit-release workflow keeps the signing key in an environment and the tag ruleset limits kit-v* to Stephen (DEC-112), consistent with C-37's no-bypass stance. gitleaks scans the whole commit range, so a secret in ai/ would be caught even though the other gate steps do not look at ai/.

### Integrity and consistency of the records and the audit trail

Examined: Read in full: AGENTS.md, sdd/records/standing.md (207 lines), audit-closure-2026-10-08.md, lessons.md, audit-2026-10-03-sdd-process.md (REC-AUDIT-001), audit-2026-10-04-sdd-benchmark.md (REC-AUDIT-002), audit-2026-10-05-reaudit.md (REC-AUDIT-003), kit-docs-audit-2026-10-10.md, sdd/sdd.toml, CODEOWNERS, the generated status blocks of README.md, AGENTS.md and app/README.md, spec section 16 "Still open", and the whole output of python3 sdd/tools/status.py (0 failures, 5 warnings, 44 open items). Read by grep/sed in decisions.md: DEC-093..101, 103, 111..115 in full; in progress.md: PRG-062, 074, 197, 201, 232, 267, 272, 281, 319, 417, 418, 478, 482, 511, 531, 546, 547, 557, 558, 580, 582, 586, 594, 646, 652..658, 679..701, 704, 708, 729, 730, 742, plus every session row from PRG-715 on. Scripts (python3, read-only) over progress.md and decisions.md: owner/due presence in the opening row of all 16 open items opened after the PRG-178 cut-over and in every DEC row that opens a token; decision timestamps versus implementer/analyst session intervals for DEC-066..115; token open/resolve tracing for kit-viewer, kit-install, legacy-release-env, cloud-first-session, pr257-review-findings, spec-debt-DEC-068, sast-semgrep, evidence-scope, ci-evidence-archive, kit-release-channel, two-member-loop, actions-token-settings, org-secrets, pr271-review2-findings, kit-first-release, pr281-h1, member-ai-source-proposals. Ledger sampling (more than 12 rows across the three sections): A1 F-4, F-6, F-7, F-9, F-12, F-13, F-14; A2 F-02, F-03, F-04, F-07, F-08, F-10, F-11, F-12; A3 3, 6, smaller drift; totals recomputed (24+1+8+2+5+1 = 41; 13 open lessons as of 2026-10-08). Lessons controls: all 24 test names cited by closed lessons grepped in sdd/tools/test_*.py (all present); workflow steps at sdd-gate.yml:205-233; review-evidence.yml:12-13 and review-evidence-rerun.yml:6-8; .actrc, precheck.sh, docs/guide/local-ci.md, .github/dependabot.yml, constitution.md:12, git ls-files for tsbuildinfo (0), docs/guide listing, status.py:340-350 and :578, :622-627. GitHub read-back (gh api, read only, 2026-10-11): rulesets 24409527, 24664780, 24664981, 24803762 with rules and bypass actors; repository default branch and visibility; collaborators (all and affiliation=direct) and DattruongRyan1912's permission; environments; repository secrets count; org teams; actions/permissions/workflow; open PRs; PR #272 files, additions and checks; issues #266..#269.

Not examined: The ~600 KB progress.md was not read row by row; rows outside the ids listed in coverage were reached only through grep and the status tool. decisions.md rows before DEC-093 were not re-read (register coverage of them is enforced by the tool). sdd/plan/ops/remediation-wave.md and revision-v0.8.md were only grepped. The GitHub organization audit log is not readable with this token (404), so when DattruongRyan1912 received Write, and whether that was before or after DEC-097, could not be established. Team membership that grants the six team-based Write roles was not read (org team endpoints not queried beyond the team list). Stored evidence files, app/ code and the Vitest/Playwright suites were not examined (outside this dimension; lead facts taken as given). The ledger's A1 F-5, F-8, F-16, A2 F-01, F-06, F-09, F-13 rows were not re-verified beyond what the status tool prints.

Sound: The records are internally coherent where the tool enforces them: 115/115 decisions registered; standing section 6 and the status tool's open items agree in both directions (every section 6 id is open in the tool; every tool item that is a Stephen decision is in section 6); spec section 16 "Still open" (P03-2, P03-6, P03-7, T-PLAN02-06) matches the register and the tool; the three generated status blocks are identical and sdd_docs.py --check passes; the ledger's totals recompute exactly (41 rows; 24 resolved, 1 accepted, 8 partly, 2 open, 5 judgment, 1 delivered; 13 open lessons on 2026-10-08). Every one of the 16 open items opened after the PRG-178 cut-over names an owner and a due point in its opening row. Every control cited by a closed lesson exists: all 24 test names were found in sdd/tools/test_*.py, the gate steps at sdd-gate.yml:205-233, review-evidence.yml triggers on pull_request only with the rerun workflow on pull_request_review. GitHub state matches the register where the register makes a claim: protect-impl-first-wave (required checks gate and review-evidence, strict, 0 approvals, no code-owner review, merge only, bypass list empty), protect-custody-tags (deletion, update, non_fast_forward) and protect-legacy-v1 (deletion, non_fast_forward only) read back exactly as standing.md:22-23 states; repository secrets 0 (DEC-114, PRG-694); environment legacy-release absent (PRG-701); Actions workflow permissions read / cannot approve (PRG-704); default branch impl/first-wave; actions in all four workflows pinned by SHA. Which document is authoritative for what is clear from their own headers and is consistent: REC-AUDIT-001 for the process findings at c0ea8496, REC-AUDIT-002 for the benchmark findings at d9ac29a9, REC-AUDIT-003 for its seven corrections and the restatement at 7fb5c78f, the closure ledger (REC-AUDIT-CLOSE-001, DEC-101) for the status of all 41 as of dd416017, lessons.md for lesson status (the ledger defers to it), and the standing register for what is in force. Rows written since LSN-023 consistently cite their read-back source (PRG-546, 557, 694, 696, 701, 704, 729).

### Specification to tests traceability (AC-01..AC-42, REQ ids, plan section 6 verification map, spec section 13 UI states, e2e smoke scope, PRG binding rows vs test files)

Examined: Read in full: spec.md sections 2-17 (REQ-ACC-01..07, REQ-J01..J07, REQ-EXP, REQ-HND, REQ-ADP, REQ-AI, REQ-SRC, REQ-OPS, REQ-SEC, section 13 states, section 15 AC-01..42); plan.md section 6 (rows 01-42, heading "all unrun"); tasks.md sections 2-20 (deciding evidence per task); app/tests: gate1, gate2, gate_overrides, gate2_overrides, god, deliveries, assessments, exports, source, capabilities, handoffs, membership, discovery, drafts, resume, readpaths, views, validate, adapter_toggles, adapter_migrations, projections, context_allowance, eval_harness, eval_fixtures, coverage_order, proposal_shape, privileges (+ privilege-catalog header), tls, db.ts; app/tests/api: _harness, routes, cookies, session, headers, gate2, deliveries, coverage, member_source, assessments (lines 94-130); describe/it listings of connector*, route_*, api/connector*, api/capabilities, api/handoffs, api/god, api/gate2_overrides, api/projections, adapters/*; app/e2e: j01..j05 smoke specs, fixtures.ts, playwright.config.ts; migrations 0006/0007 (trace_revision), 0016 (submission_blockers), 0017 (acceptance_blockers), 0018 (approver_contributed_to), 0026 (gate2_accept lines 190-225); .github/workflows/sdd-gate.yml; vitest.config.mts, package.json; stored reports (vitest.json 52 files/497 tests 2026-10-10; vitest-staging.json 13 files/83 tests 2026-10-01, untracked); sdd/records/evidence/{ci,staging,e2e} listings and manifests; progress rows PRG-009, 025, 030, 031, 051, 054, 057, 062, 074, 094, 121, 130, 134, 139, 168, 178, 253-261, 266, 271, 284-304, 356, 374, 470, 510-514; standing.md sections 6-7; audit-closure ledger (test rows); lessons LSN-001..023; phase3-integration-2026-10-04.md sections T-SEC01-02/03; revision-v0.8.md headings; status.py output (44 open items). Commands: grep -rn AC-nn over app/tests app/e2e app/src; grep over records for AC ids, tokens, HSTS, Playwright, staging rows; git log on app/supabase/migrations and on app/ since 01393266 (10 commits).

Per-AC verdict (test file):
AC-01 untested (T-READY01-01 not started; open item two-member-loop; e2e smoke is per-journey happy path with cookie-injected sessions and harness RPC for Gate 1 in j04/j05, no new-session persistence check).
AC-02 partial: denials covered at RPC (drafts.test.ts AC-02 subset, readpaths.test.ts), route (api/routes.test.ts, api/session.test.ts) and RLS; attachment signing uses a fake signer (signed-url-real-bucket open); authorized Google sign-in evidenced manually only (PRG-054/057/074), the e2e never calls /auth/signin.
AC-03 covered (membership.test.ts; api/routes.test.ts admission/members).
AC-04 covered (discovery.test.ts; e2e j02).
AC-05 covered (context_allowance.test.ts; eval_harness.test.ts request capture; connector_hardening claim material).
AC-06 untested (T-PLAN03-08 not started, due E; harness only).
AC-07 covered (context_allowance.test.ts cap/concurrency/retry; connector.test.ts paused; connector_availability.test.ts outage; e2e j02 unavailable state).
AC-08 covered (drafts.test.ts; discovery.test.ts stale proposal; raced on staging PRG-051).
AC-09 covered (gate1.test.ts; gate_overrides.test.ts C-10 only; api/routes.test.ts).
AC-10 partial: approver-contributed review at both gates, self-review refused, C-11 override stand-in, agent label not attribution (gate1, gate2, api/gate2, gate_overrides, gate2_overrides); "mere upload does not trigger" and "AI-assisted contribution" cases untested.
AC-11 covered (gate1.test.ts one-word edit; progress leaves scope in the AC-13 test; no comment record exists).
AC-12 partial/proxy: bundle digest and IDs covered (exports.test.ts); the "editing the export cannot change the record" assertion is tautological.
AC-13 covered (gate1.test.ts T-GUI03-03; handoffs.test.ts paused; e2e j04).
AC-14 covered (gate1, gate2, deliveries).
AC-15 covered (deliveries.test.ts; api/deliveries.test.ts; e2e j05).
AC-16 covered for unassessed/not-satisfied/blocking finding/attribution/latest version and C-12-only override (assessments, gate2, gate2_overrides); missing attachment bytes at Gate 2 untested.
AC-17 covered (gate2.test.ts; capabilities.test.ts submission or export alone accepts nothing).
AC-18 covered (gate1, gate2, gate_overrides, gate2_overrides races; PGlite serialises, real pool on staging PRG-051/291/511).
AC-19, AC-20, AC-21 untested (READY/SETUP/USE and T-PLAN02-09 not started; due F/H/C).
AC-22 proxy-only (adapter_toggles.test.ts "neither enabled" mini loop; smoke runs natively with AI unavailable but is not labelled; only T-READY01-01 names AC-22).
AC-23 partial (exports.test.ts present/missing objects, archive records; forged-authority recovery is T-PORT01-03, not started, F-01 open; zip packaging T-PORT01-02-zip open).
AC-24 covered (adapter_toggles.test.ts; api/projections.test.ts).
AC-25 covered (projections.test.ts; adapters/speckit.test.ts; adapters/openspec.test.ts).
AC-26 covered at records level (handoffs.test.ts; api/handoffs.test.ts); agents simulated by labels.
AC-27 partial: route rules covered (route_adapters, route_assurance, connector_client, connector_availability, connector_hardening, api/connector_worker); "two evaluated backends via GUI" pending T-PLAN03-08 and attest-demo-workstation.
AC-28 covered (adapter_migrations.test.ts).
AC-29 partial: trace policy/ADR to criteria/tasks/Gate 1 decision, missing coverage visible, lesson as proposal (exports.test.ts); traversal to check, run and exact delivery absent; stale commit and out-of-scope work untested.
AC-30 covered (capabilities.test.ts; api/capabilities.test.ts).
AC-31 covered (source.test.ts; api/coverage.test.ts incl. page render; e2e j01).
AC-32, AC-33 partial, records only (source.test.ts); T-SOURCE01-03/04 not started.
AC-34 covered (god, gate_overrides, gate2_overrides views for revision, package, delivery, project); Shell.tsx badge not render-tested.
AC-35 covered (god.test.ts).
AC-36 covered (resume.test.ts).
AC-37 covered (api/cookies.test.ts; api/session.test.ts).
AC-38 partial: route classes on the built app and middleware responses (api/headers.test.ts), CSP smoke 7/7 at 01393266; deployed-origin HSTS not run and untracked.
AC-39 covered (privileges.test.ts incl. nine seeded grants and 0025 convergence; CI app job runs on app/ changes).
AC-40 covered (tls.test.ts helper, local TLS rehearsal, remote under staging PRG-287/291, source check).
AC-41 covered (assessments.test.ts; api/assessments.test.ts incl. page render; e2e j05).
AC-42 covered (gate2.test.ts; gate2_overrides.test.ts; api/gate2.test.ts incl. page render; e2e j05).
Plan section 6 "all unrun": no longer true for 32 of 42 rows (tests exist and ran at HEAD); still true for AC-01, 06, 19, 20, 21 and the actual-run halves of 32/33 and 27.

Not examined: Did not run Vitest or Playwright (lead's results used). Did not open every it() body of the connector, route_* and adapters test files (read their describe/it titles and the connector.test.ts head only). Did not read the 28 stored e2e screenshots. Did not compare every PRG binding row's "checks:" counts against test counts (sampled PRG-025, 121, 130, 134, 253-261, 266, 511). Did not verify the GitHub side (CI artifact contents, PR runs). Did not read migrations 0028-0035 bodies, the Shell.tsx badge rendering path, or the evaluation annexes under sdd/plan/eval beyond fixtures.json references in tests.

Sound: Traceability is strong where tasks are reported complete: 32 of 42 criteria have a test that names them and, on reading, checks the spec scenario rather than a proxy, with both database-level and route-level variants and anon/authenticated privilege probes (gate2.test.ts, gate2_overrides.test.ts, assessments.test.ts, privileges.test.ts, api/session.test.ts, api/headers.test.ts assert real built-app responses). Race tests that PGlite serialises were re-run on the staging pool (PRG-051 resolves AC-08-parallel and AC-18-parallel; PRG-291 and PRG-511 full remote suites). AC-39 sweep imports the catalog and fails on nine seeded grants including EXECUTE on a trigger function. AC-40 includes a local TLS rehearsal with a fake Postgres and a staging run under SSL enforcement (PRG-287). AC-42 and AC-41 tests match the plan row text clause by clause, including the page render. The stored vitest.json at HEAD lists 52 files/497 tests, 0 failed. Open gaps for AC-01, 06, 19-21, 32, 33 are consistent with their tasks being not started and with open items (two-member-loop, F-01, P03-x, attest-demo-workstation).

### authorization, security and secrets

Examined: Read at HEAD 00daa7cc: app/src/app/api/_lib.ts, src/db/server.ts, src/middleware.ts, src/security/headers.ts, the three auth routes, objects/[sha]/access, all connector and device routes, admin/users, admin/god/grants and revocations, exports, handoffs and handoffs/verify, projects/[projectId]/drafts/[draftId], src/app/page.tsx; domain wrappers connector.ts, god.ts, readpaths.ts, errors.ts (and greps of handoffs.ts, exports.ts); migrations 0001 (helpers, request_log), 0002 (admission, replay, admit_user), 0003 (authorize_object_access), 0005 (org_policy, profiles), 0006 (log_and_return), 0007 (export functions), 0010, 0011, 0012, 0013 (whole), 0019 (delivery override digest), 0020 (record_release), 0025 (whole), 0028 (pair_device, connector_replay, connector_result), 0030 (connector_claim); a Python pass over app/supabase/schema.snapshot.sql (57 tables, all RLS-enabled, 52 policies, every grant to anon/authenticated/PUBLIC, no views); app/tests/privilege-catalog.ts and privileges.test.ts in full; test titles of tests/api/session.test.ts, cookies.test.ts, god.test.ts, connector.test.ts; connector/credentials.ts, endpoint.ts, server.ts, config.ts (greps and heads); app/.env.example, app/.gitignore, root .gitignore; app/scripts/bootstrap-s.sql, bootstrap-demo.sql, pg-connect.mjs (TLS section); .github/workflows/sdd-gate.yml (scan steps, app-job gate), kit-release.yml (lines 1-125), review-evidence*.yml triggers and permissions, semgrep.yml, gitleaks.toml header, dependabot.yml, CODEOWNERS; sdd/tools/kit.py (pin, SSHSIG verification, tar member validation, registry token), kit_release.py and sdd_init.py (greps), templates/kit-update.yml (token lines); git grep for secret-like strings across tracked files, git log for any .env file ever added; sdd/records/standing.md sections 6 and 7, audit-closure-2026-10-08.md security rows, lessons.md LSN-004, progress rows PRG-094, PRG-174, PRG-267, PRG-399, PRG-730, DEC-115; python3 -I sdd/tools/status.py (open items).

Not examined: Did not run Vitest, Playwright or any npm command (lead's results used). Did not read every one of the 187 security definer function bodies; sampled the authorization-bearing ones listed in coverage and relied on grep for search_path pinning and the replay pattern. Did not examine the Supabase dashboard (evidence bucket policies, Google provider settings beyond environment.md), the contents of PRs #272/#277/#284/#286, the UI components, e2e specs, review_evidence.py logic, the full gitleaks.toml rule bodies, or the HMAC marker beyond reading its construction. Did not examine whether a deployed proxy strips client-supplied X-Forwarded-Host.

Sound: Sound, with evidence: every one of the 57 tables has RLS enabled and anon/PUBLIC hold nothing (schema.snapshot.sql pass: grants to anon [] and to PUBLIC []); every security definer function pins search_path (grep over migrations: 0 unpinned); the AC-39 sweep (privileges.test.ts:26-118) covers tables, views, sequences, columns, functions incl. trigger functions, explicit and built-in default privileges and effective privileges, with nine seeded-fault tests and a 0025 convergence test. Service role is confined to src/db/server.ts transitionClient and every route derives the actor from the session (actor() or currentUserId) or a hashed bearer (bearer()); route inventory found no handler without one. AC-37: one cookie-options function (server.ts:42), HttpOnly/SameSite=Lax/Secure off localhost, HMAC-signed last-use marker bound to the session id and keyed from a derived key (server.ts:117-167), middleware refuses idle sessions on pages and APIs (middleware.ts:35-45), removed-member-with-live-cookie tested (session.test.ts:96-97). AC-38: nonce CSP with frame-ancestors 'none', object-src 'none', base-uri 'self', HSTS one year off localhost (headers.ts:33-57). AC-40: pg-connect.mjs refuses every non-verifying sslmode and a missing CA (lines 5-56); connector refuses non-https servers except loopback and pins the runtime to loopback (endpoint.ts:20-40). AC-35: record_override checks holder, membership, closed rule list, project binding and digest for revision and delivery subjects (0013:93-119, 0019:24-27), overrides immutable even to service_role (0013:48-52), tested (god.test.ts:46-106). AC-30: record_release requires S and current membership (0020:188-190). Object access re-checks membership and logs every decision, signed URL 60 s (0003:49-66, readpaths.ts:24-30). Auth routes: PKCE through @supabase/ssr, fixed redirect targets (no open redirect), Google consent Internal (environment.md:31). Device token: 256-bit random, only sha256 stored, OS keychain on the workstation (connector.ts:11-17, credentials.ts). Kit: SSHSIG ed25519 verification with small-order key rejection, pinned sha256, tar members restricted to plain files and directories with absolute and dotdot paths refused (kit.py:291-330, 617-644); release signing isolated in a no-checkout job with environment secret (kit-release.yml:83-117). No secret-like string in tracked files; no .env file was ever committed; gitleaks runs on a bare clone over history with its own config; no pull_request_target trigger.

### Data model, state model and migrations (ADR-001; architecture sections 2-3; spec sections 4-7; 35 migrations; schema snapshot; transition tests)

Examined: Read in full: sdd/plan/adr/ADR-001-state-model.md, sdd/plan/architecture.md, spec.md sections 4-7 and 15, tasks.md section 15 and the T-GUI04-01 / T-QUAL01-02 rows, constitution C-09..C-15 and C-32; all 35 files under app/supabase/migrations (0021 and 0022 partly through truncated output, set_adapter_config of 0022 re-read in full); app/scripts/schema-snapshot.mjs; the decisions, reviews, contributions and package_revisions blocks of app/supabase/schema.snapshot.sql; app/src/db/server.ts, src/domain/errors.ts, the approve, drafts and object-access routes, src/domain/readpaths.ts; tests: drafts, gate1 (race test names), gate_overrides (AC-09 block), god (immutability block), db.ts, privilege-catalog.ts header, and a grep of every immutability and replay assertion under app/tests. Commands: grep of every `create trigger` (18 lines, 17 immutability or history triggers), count of `create or replace function` statements (199 under 144 names; snapshot header says 145 names / 145 signatures), grep for `revoke ... service_role` (none) and `on delete` (none), grep for any write to objects/object_bindings or any upload/storage client under app/src (only readpaths.ts:5,27 createSignedUrl for download), `git log --follow` per migration (0005 and 0021 edited once each, both before their first apply per PRG-053 and PRG-151), status.py read-only run (open items, GOD holders none), status.py lines 725-840 (main-schema hash check), sdd.toml main_push_from_prg = 184, the lead's precheck.txt (schema snapshot current, sha256 65cb23f4...). Records searched: audit-closure-2026-10-08.md, the three audits, lessons.md, standing.md sections 6-7, progress.md and decisions.md by keyword (immutab, replay, request_log, idempot, attachment, upload, membership).

Not examined: No SQL was executed; every behaviour claim below comes from reading the function bodies, not from running them (the lead ran the suites). Main and staging databases were not queried, so whether their live schemas equal the snapshot is taken from PRG-514 and precheck.txt only. The GUI pages, e2e journeys and the connector client were not read. Migrations 0021 lines 81-140 and 0022 outside set_adapter_config were read only partially. Index coverage of hot paths was checked by eye for the gate, membership, submission and claim queries, not with EXPLAIN. The 0026 NOT VALID constraint on pre-0026 decisions was not verified against main (the file says none exist there).

Sound: Transition ordering holds: gate1_approve and gate2_accept both lock the packages row (0014:38, 0026:185), re-read status and current revision under the lock, and gate2 refuses a superseded revision and a non-latest version (0026:196-202); a replacement must name the current revision as predecessor (0014:56-58), so AC-14 and AC-18 ordering is in one place as ADR-001 asks. Digests are deterministic: canonical_sha256 hashes jsonb::text (0001:96-99), which Postgres normalizes, and every digest check pairs the digest with a row id, so two same-content subjects cannot be confused. All timestamps are timestamptz and the allowance period is explicit UTC (0005:95). No cascade deletes exist (grep empty). No function redefinition drops an earlier check except the intended C-10 conditional in 0014:53; the 0030, 0033 and 0035 redefinitions only add checks. Stale-save guard: drafts use expected_version (0001:128) and proposals apply on their recorded base_version (0004:198), including connector results (0033:76-78). The 0025 lockdown plus the catalog sweep keep anon and authenticated at SELECT-under-RLS plus one function (0025:15-51). The connector idempotency key is correctly scoped (0028:109-120). The schema snapshot is current per precheck.txt (35 migrations, sha256 65cb23f4847d96ac61491548cd2ca0e9f4d1680786cd11eb81a5f386cc2cfee6) and renders each function once (REC-AUDIT-002 F-12 closed). Migration numbers 0025/0026/0027 are owned as tasks.md section 15 states and their headers name those tasks. The two migration files edited after their first commit (0005 in fa5c9f7e at 00:08 +07 before PRG-053 00:50 +07; 0021 in 131b55fb at 00:19 +07 before PRG-151 00:41 +07) were edited before any apply, and status.py lines 733-823 fails a main-schema row whose recorded SHA-256 no longer matches the file in the tree, so an applied migration cannot be edited silently from PRG-184 on.

### API surface, UI behaviour and accessibility

Examined: Read at HEAD 00daa7cc: spec sections 3, 6, 7, 13, 15, 16, 17; grep of baseline-v0.2.md, constitution, plan, architecture, tasks for accessib/a11y/WCAG/keyboard/screen reader; architecture section 4 (attachments) and section 3 taxonomy rows. Implementation: all 69 route.ts files under app/src/app/api/v1 (methods, requestId usage via grep), app/src/app/api/_lib.ts, src/domain/errors.ts, readpaths.ts, deliveries.ts (requestId), inference.ts (result union, inferenceHttpStatus), drafts.ts (readDraft), exports.ts (Manifest type), src/ui/{Shell,api,load}.tsx/ts, src/app/layout.tsx, src/app/page.tsx, src/middleware.ts, every screen and client component under src/app/projects (24 files, 1289 lines, read in full), migrations 0003 (objects, object_bindings, authorize_object_access), 0005 lines 207-240 (create_inference_request), 0015 and 0018 (resume_view), 0016 lines 151-161 (attachment binding check). E2E: playwright.config.ts, e2e/j01..j05 test titles and screenshot names, j01 and j04 bodies, grep of specs for conflict/stale/412; .github/workflows grep for playwright/e2e; sdd/records/evidence/e2e/MANIFEST.md and directory; git log 01393266..HEAD -- app/ (34 commits). Records: status.py open items (44), standing.md sections 6-8, audit-closure-2026-10-08.md grep, lessons.md LSN titles, progress rows PRG-011, 014, 032, 035, 062, 094, 121, 123, 266, 271, 580, tasks rows T-PLAN01-03, T-GUI01-04, T-GUI04-01, T-QUAL01-04, docs/guide/org-admin.md, member.md, approver.md greps. Form-control counts: 43 input, 22 select, 6 textarea versus 7 label and 5 aria-label under src/app.

Not examined: Did not run the app, the Vitest or Playwright suites, or render any screen (read-only audit; lead ran the suites). Did not execute the client crash path or the stale Gate 2 path; those are read from code. Did not read app/tests/api/*.test.ts bodies beyond listing them and one grep (connector.test.ts:100), so the exact test coverage of each route's error codes is not verified here. Did not read e2e/fixtures.ts, csp-guard.ts or evidence-reporter.ts bodies. Did not inspect the stored screenshots themselves. Did not read connector/** or the connector routes' token handling in detail (outside the UI dimension). Did not check colour contrast numerically.

Sound: Every spec section 6 operation has a route: read paths (view RPCs and POST /objects/:sha/access with per-call re-check, readpaths.ts:24-31), admit/appoint/settings (admin/users, projects, approver, evidence-reviewer, members, adapters), save draft (PUT drafts/:id with expectedVersion, 409 returning both versions), ready/contributions/reviews, overrides on revisions and submissions, Gate 1 approve (200/403/412/422/409 as the header comment states), authorization and progress as separate routes, deliveries/assessments/findings/resolutions, Gate 2 accept, releases, exports/projections/handoffs, inference requests/jobs/connector. Routes outside section 6 (coverage, generation-contracts, run-manifests, lessons, capability reconciliations, devices/attestations, ai-pause, allowance, adapter migrations) each map to REQ-SRC, REQ-AI, AC-30 or AC-42. Error taxonomy is one class (errors.ts:3-9) mapped 401/403/404/409/412/422; handle() in _lib.ts:17-26 returns only {error:"INTERNAL"} on unexpected errors and logs server-side, so no stack reaches a response; the inference route's 402/423 are declared in architecture section 3 line 55. Every mutating route I checked requires a UUID requestId (requireUuid) except the token-authenticated connector flows and the read-only objects/access, and submit_delivery takes it through the domain (deliveries.ts:39). Middleware returns JSON 401 for API and a redirect for pages on an idle session. UI: html lang="en" (layout.tsx:7); strings are English (DEC-030); landmarks main and nav aria-label="Breadcrumb" (Shell.tsx:5-6); conflict state shows both versions with role="alert" and explicit choices (ConflictState.tsx:12-23); Gate 1 stale client shows the cited and current digest and substitutes nothing (RevisionActions.tsx:33-36, 99-100); override badge text matches the section 13 format and counts appear on project home, package rows, revision table and delivery versions (Shell.tsx:26-42, projects page lines 22 and 30); "Out of date" label on superseded delivery versions (delivery page line 59); adapter incompatibility shows reasons and supported range and disables projections only (AdapterSettings.tsx:91); target/accepted/deployed shown as three columns with reconciliation prompts (capabilities page). Explicit "AI assistance unavailable" aside with reason and manual continuation (Discovery.tsx:61-64).

### SDD tooling, CI workflows and the kit as control mechanisms

Examined: Read in full: .github/workflows/sdd-gate.yml (243 lines), review-evidence.yml, review-evidence-rerun.yml, kit-release.yml, CODEOWNERS, .github/dependabot.yml, .github/semgrep.yml, .github/pull_request_template.md, sdd/tools/precheck.sh, sdd/tools/status.py (854 lines, every check listed from the code: configuration and legacy_tip form/ancestry, kit pin vs .installed, custody of two baselines plus pin cross-check, duplicate/gap ids, gate tokens, approved-subject drift, standing coverage, task board, open items, untracked strong caveats (fail from PRG-178), approver-signed verdicts, GOD overrides by roles.god, live session locally and on remote branches, row time order, quoted times (LSN-017), decisions inside analyst sessions, files: existence, task completion fields and commit binding, staging rows name commits, owner/due and long-row warnings, spec-debt blocks verdicts, generated blocks, stored-report custody and citation, main-push rows (LSN-010)), sdd_config.py (522), sdd_docs.py, archive_evidence.py header, review_evidence.py (105), kit.py (header, pin reader, install/check_update/update/main), kit_release.py (125), sdd_init.py (header, KIT_STEP, running_release, verify, next_steps), all four shipped templates (kit-update.yml, sdd-gate.yml, review-evidence-installed.yml, sdd.toml), sdd/sdd.toml, sdd/tools/kit-signer.pub. Records: AGENTS.md, standing.md sections 1 (lines 21-23), 3 (58, 66, 76), 6, 7; decisions DEC-095..DEC-115 rows (DEC-097 in full); PRG-547, PRG-201, PRG-586, PRG-591; lessons LSN-002, -003, -008, -010, -015, -017, -019, -022, -023; audit-closure-2026-10-08.md in full; docs/guide/kit.md and kit-maintainers.md (grep for signer, token, Python floor), local-ci.md. Commands: python3 sdd/tools/status.py (0 failures, 5 warnings, 44 open items); grep of test_*.py for skips; gh api rulesets (4, with rules and bypass actors), branches/impl%2Ffirst-wave/protection (404), collaborators (13 accounts), actions/permissions and permissions/workflow, orgs teams and team 20017017 members; gh pr view 272 and 239 (checks); gh run view 37384778212 (failed step); git log of .github/workflows and CODEOWNERS; git diff of origin/epic-1-memory-fabric against its merge base (only ai/; 54 .py files, Dockerfile, pyproject.toml).

Not examined: Did not execute status.py against a modified sdd.toml (finding 5 is from reading the code; the repository is read-only and a copy was not made). Did not read the 3164-line gitleaks.toml rule by rule. Did not read test_kit.py, test_kit_install.py or test_status.py beyond grep for skips and for a remote-branch live-session test. Did not read kit.py lines 120-760 (registry client, Ed25519, unpack) in detail. Did not read sdd_view.py, release_notes.py or cloud_session_start.sh. Did not fetch the kit release workflow runs, the kit-release environment settings or the SDD_KIT_* secrets (admin-only). Did not read the ai/ Python code itself. Did not verify when each collaborator's Write role was granted (the API gives the current role only).

Sound: Verified sound: the secret scan runs before any repository code, from a checksum-verified gitleaks binary, over a bare clone with the rules copied from .github/gitleaks.toml and gitleaks:allow ignored, and the legacy_tip is read as data by python3 -I and may not move past the base's value on a pull request (sdd-gate.yml:88-204). All actions in the four workflows are pinned by commit SHA (checkout 3d3c42e5, setup-node 82076278, upload-artifact 043fb46d, download-artifact 3e5f45b2). Top-level permissions are contents: read (gate, review-evidence), {} (kit-release); the signing job holds the key with no checkout and calls /usr/bin/ssh-keygen by absolute path. review_evidence.py ignores bot reviews, counts only the latest decisive review per login, requires the approval on the head commit, refuses unfilled template placeholders, fails closed on a broken configuration, and runs from a sparse checkout of the base branch (review-evidence.yml:31-37); test_review_evidence.py:63-116 covers Dependabot as a non-exempt author. The branch ruleset has no bypass actor and requires gate and review-evidence with strict up-to-date policy; custody tags and legacy/v1 are protected with no bypass; the kit-v* tag ruleset's only bypass is team kit-release whose sole member is zintaen (read back). The repository's workflow token cannot approve pull requests (can_approve_pull_request_reviews false). The kit installer pins package, version, sha256 and signer together, verifies the SSHSIG with the pinned key and the version member inside the archive, caps download sizes, and update only ever trusts the pinned signer (kit.py:805); the installed gate and review-evidence templates read the base branch's pin and installer on a pull request (sdd_init.py:60-78, review-evidence-installed.yml:36-58). kit_release.py builds from git objects only, with --no-replace-objects, and refuses to replace a published version. status.py's stored-report rule requires a passing run of a commit in HEAD's history that contains every bound commit (status.py:684-705), and evidence.* cut-overs are bounded by the last row (status.py:670).

### Operational readiness and the path to the first Gate 2

Examined: Read in full: AGENTS.md; sdd/plan/ops/environment.md, runbook.md, handoff-first-wave.md, cloud-sessions.md, revision-v0.8.md (remediation-wave.md headings and token map); plan.md sections 3 (3.1-3.7), 7, 8, 9; tasks.md sections 4, 5, 14, 15; sdd/records/gate2-dry-run.md, gate2-record-and-review.md, gate1-package-and-review.md; standing.md sections 4-8; audit-closure-2026-10-08.md; lessons.md (LSN-013 row); sdd/sdd.toml; sdd/records/evidence/ci/MANIFEST.md (head, tail, staging table), e2e/MANIFEST.md, the three staging report heads; DEC-017, -018, -021, -024, -027, -066, -072, -078, -079, -083, -101 rows; PRG-001, -050, -094, -174, -187, -237, -262, -271, -290, -291, -374, -393, -399, -470, -511, -513, -514 rows and the pending/resolves definitions of preview-environment, cloud-secrets, T-PLAN02-06-runner, cli-token-renewal, attest-demo-workstation, ollama-reattest, signed-url-real-bucket, runbook-pitr-stale, p3-screenshot-review, j02-draft-selector, two-member-loop, dependabot-major-prs. Commands: python3 sdd/tools/status.py (full output, read-only); gh api dependabot alerts (open 0, fixed 93, dismissed 0, auto_dismissed 0); gh pr view 239 (files, checks, comments); gh run view 37384778212 --json jobs and --log-failed; gh pr diff 239; git log -- app/ and git diff --stat since the stored e2e commit; grep of .github/workflows for runs-on, retention-days, setup-node; app/package.json and package-lock.json pins; app/src/app/api listing (no health route), app/vercel.json (absent), app/e2e/support/evidence-reporter.ts and playwright.config.ts (mode semantics); sdd/tools/status.py section 9e and archive_evidence.py staging support.

Not examined: Vercel and Supabase dashboards and the claude.ai cloud environment (no access; their state is taken from the records only). Whether tests/reports/vitest.json for the PRG-511 run still exists on Stephen's Mac. The GitHub Actions artifact list for CI runs after 2026-10-05 (not fetched). The Postgres major version of the main Supabase project. The content of the 45 stored reports beyond their manifest rows. The ai/ pull requests #272, #277, #284, #286 and issues #266..#269 (another dimension). Whether Demo in fact holds Supabase organization or Vercel team membership (only the absence of any record was checked). No Vitest, Playwright or tool suites were run.

Sound: Every workflow is pinned to ubuntu-24.04 with the 2026-10-19 label change named in the comment (.github/workflows/sdd-gate.yml:25; kit-release.yml:35,86,121; review-evidence.yml:24; review-evidence-rerun.yml:15), so the runner-label change is not a time bomb. Node 22 in CI (sdd-gate.yml:50,217), @playwright/test pinned exactly at 1.56.0, next 15.5.27 in the lockfile, actions pinned by commit. Dependabot alerts: 0 open, 93 fixed, 0 dismissed, so the C-38 7-day/30-day deadlines are not breached today. CI artifacts retained 90 days (sdd-gate.yml:71). archive_evidence.py verify reports 45 stored reports, 0 problems; sdd.toml [evidence] packages already widened to the first Gate 2 scope (sdd.toml:82-84). status.py section 9e refuses a gate verdict while spec-debt tokens are open (status.py:630-637) with a fixture test. The CLI token expiry (2027-01-02) is tracked as an open item and in standing section 4. cloud-sessions.md:17 was corrected to DEC-079 (a cloud session uses no database value). The Gate 2 record format is complete and its dry run honestly marks every missing piece of evidence rather than reconstructing it (gate2-dry-run.md:55-65).

### Edge cases, failure paths and concurrency of the protected operations (SQL transition functions, route handlers, domain wrappers, connector worker, race tests)

Examined: Read in full or in the relevant sections, at HEAD 00daa7cc: app/supabase/migrations 0001, 0002, 0003 (1-70), 0004 (60-216), 0005, 0006 (100-291), 0007 (70-140), 0010 (1-66), 0012 (head), 0013 (40-116), 0014 (1-80), 0016 (60-192), 0017 (70-175), 0019 (1-40), 0020 (150-218), 0023 (140-220), 0024 (60-150), 0026 (139-270), 0027 (1-180), 0028 (1-175), 0029 (40-140), 0030 (all), 0031 (1-40), 0032 (36-70), 0033 (45-87); the grep of every create function across the 35 migrations to find each function's latest definition; src/domain/errors.ts, drafts.ts, exports.ts, membership.ts (1-40); src/app/api/_lib.ts; routes for drafts PUT, proposals apply, exports, inference requests, inference job view, members DELETE, connector result; src/db/server.ts (1-80); connector/worker.ts (85-140) and server.ts error mapping; UI DraftEditor.tsx, ConflictState.tsx, Discovery.tsx and ContextAndRequest.tsx (grep plus relevant lines); tests: drafts.test.ts 20-75, gate1.test.ts 85-125, gate2.test.ts 109-130, gate2_overrides.test.ts (grep), gate_overrides.test.ts (grep), context_allowance.test.ts 70-100, connector_availability.test.ts 58-72 and 98-125, connector_hardening.test.ts 94-106, discovery.test.ts 72-81, membership.test.ts (test list), capabilities.test.ts (grep); spec.md sections 13 and 15 rows AC-03/07/08/18/22/27, REQ-ACC-02, REQ-J02-04, REQ-AI-07/10/11, line 160; constitution C-07..C-15, C-22; architecture.md lines 19-21, 42-53, 103; plan.md AC map rows 08 and 18; records: audit-closure-2026-10-08.md, lessons.md, standing.md headings, progress.md PRG-011/017/021/094/462 and the status.py open-item list (44 items). Commands: grep/sed/cat only, plus python3 sdd/tools/status.py (read-only).

Not examined: No test suite was run and no race was executed; every interleaving below is derived from reading the SQL under Postgres READ COMMITTED semantics (PostgREST runs one RPC per transaction). Not read: migrations 0008, 0009, 0011, 0015, 0018 (beyond grep), 0021, 0022, 0025, 0034, 0035; the e2e Playwright specs; tests/api/** harness details; the Supabase storage upload path (none exists in src, objects are only seeded by tests); src/middleware.ts body handling (grep found no size guard); the remote staging reports under sdd/records/evidence; the kit tools. Clock skew between server and connector was examined only through the lease/expiry fields (relative seconds) and the attestation expiry bound; evidence observed_at values were not traced into any check.

Sound: Sound and tested failure paths, all observed in code and in tests: (1) save_draft takes the draft row for update (0001:121) so two saves on one base yield one accepted and one conflict row, both contents returned; test drafts.test.ts:27-45, replay drafts.test.ts:59-66. (2) gate1_approve and gate2_accept lock the package row before re-reading status and current_approved_revision (0014:38-40, 0026:185-186), decisions have unique indexes per revision and per submission (0006:70, 0018:11-12), a second call returns already_decided; tests gate1.test.ts:91-99, gate2.test.ts:109-116, gate_overrides.test.ts:99-105, gate2_overrides.test.ts:179-196; acceptance racing a replacement approval resolves by lock order and the loser is refused as superseded (gate2.test.ts:120-124). (3) Gate 2 and coverage writers share the advisory lock coverage:<project> (0026:228, 0026:146, 0032:52); test gate2.test.ts:254-264. (4) reserve_allowance serializes on the org_policy row and replays by request id (0005:102-103); test context_allowance.test.ts:78-90. (5) Connector: every claim gets a fresh claim_id and renew/result/fail must present it under a row lock (0030:57-68, 86, 106); a result from an earlier claim, a double result after completion and a result for a cancelled job are refused as stale (cancel clears claim_id, 0030:172); the connector replay checks operation, actor and job (0028:110-120); the worker renews every lease/3 and aborts on lease loss (worker.ts:96-99, 112); tests connector_availability.test.ts:58-70 and 110-116, connector_hardening.test.ts:94-105 and 108-131. (6) Expiry releases the reservation (0030:38-39), connector_fail and cancel release it (0030:157, 173); test connector_availability.test.ts:77. (7) submissions, declarations, evidence and overrides are immutable by trigger (0016:65-72, 0013:51-54), so gate2_accept reading the submission before the lock is safe. (8) record_assessment, raise_finding, resolve_finding, reconcile_capability, record_release and the adapter migrations take advisory locks for their version/sequence numbers (0027:140, 0017:122, 0027:162, 0020:159, 0020:205, 0023:152/172/202); test capabilities.test.ts:110. (9) Each protected operation is one transaction, so a retry with the same request id after a partial failure re-executes cleanly (no request_log row survives a rollback); nested calls use fresh ids inside the same transaction (0004:198, 0005:251). (10) Lease and expiry are returned to the connector as relative seconds (0030:87-88), so server/connector clock skew does not affect them; attestation expiry is bounded server-side to 30 days (0031:27-31).

### maintainability, code quality and documentation currency

Examined: Read AGENTS.md, README.md, app/README.md, docs/guide/{README,agent,local-ci,kit,kit-maintainers}.md (greps across all guides), sdd/records/audit-closure-2026-10-08.md, lessons.md (all LSN rows), standing.md sections 6-7, the status.py output at HEAD (286 lines) and progress rows PRG-449, PRG-459, PRG-593. Code: app/tsconfig.json, app/eslint.config.mjs, app/package.json, app/vitest.config.ts, app/next.config.ts, app/src (127 files, 3929 lines; grep for any-types, eslint-disable, ts-ignore, TODO/FIXME/HACK, route prelude repetition), app/tests (31 files in the lint baseline; grep for skip/only, Date.now/setTimeout, set role, the rpc helper), app/tests/db.ts, app/tests/privileges.test.ts:203-230, app/tests/api/_harness.ts, app/e2e/support/local-supabase.mjs, app/connector (12 files, 1274 lines; console calls, token handling, catch blocks), app/supabase/migrations (35 files, 5640 lines; create-or-replace counts per function name), app/supabase/schema.snapshot.sql (328KB; function ordering patterns and table columns), app/scripts/schema-snapshot.mjs. Tools: python3 ast measurement of every sdd/tools/*.py (lines, function count, longest functions, module-level code), the row parsers in status.py:96-110, sdd_docs.py:32-40, release_notes.py:62/78, sdd_view.py:56, sdd/tools/precheck.sh in full, .github/workflows/sdd-gate.yml step list and inline Python at lines 175 and 191, sdd/sdd.toml [enforcement], test file inventory and imports, git log -S for the viewer test and the role-change test. Measurements: status.py --check timed three times (3.25-3.37 s real); progress.md rows and bytes per day; rows over 1500/2000 chars; .next-check-* directories (ls, du, mtime).

Not examined: Vitest, Playwright and the Python tool tests were not run (lead's results used). No coverage tool was run over sdd/tools, so branch coverage of the tool tests is asserted only by test counts and imports. Whether GitHub's web view still renders the 612KB progress.md was not checked (no network use). The UI components under app/src/app/** were not read line by line beyond the inventory and greps. kit.py and sdd_init.py internals were measured, not reviewed for logic. The tie-ordering finding (2) was verified as a code pattern in the snapshot; no failing run was reproduced. The pull requests #272/#277/#284/#286 under ai/ were outside this dimension.

Sound: app/tsconfig.json has "strict": true; app/src carries 2 any-types in 127 files, each with an inline eslint-disable naming its reason (src/ui/api.ts:5-6, src/adapters/markdown.ts:10); no @ts-ignore, no TODO/FIXME/HACK anywhere in app/ or sdd/tools. ESLint runs with --max-warnings=0 and reportUnusedDisableDirectives: "error"; the no-explicit-any baseline totals 135 tokens across the 31 listed files, matching the comment's count, and the files/rules structure prevents adding new files silently. 68 of 71 route files share the handle() wrapper and the domain wrappers in src/domain (16 files); error taxonomy lives in src/domain/errors.ts, not in routes. Tests are criterion-named (AC-40 in tls.test.ts, "REC-AUDIT-002 F-09" in privileges.test.ts), have no .only/.skip (only skipIf on environment), run in parallel on PGlite with each file opening its own database, and the role-change guard in privileges.test.ts:203-230 finds zero offenders at HEAD. The connector prints only e.message on failure (cli.ts:88-91), keeps the device token in the OS keychain and never logs it (server.ts:2). schema.snapshot.sql gives the final definition of each of the 144 functions once, which makes the 6-fold redefinition of delivery_view (5 for gate and connector_result) readable. The viewer's escaping is tested (test_kit.py:625-635). status.py --check completes in 3.3 s on a 612KB log. Actions are pinned by commit (closure ledger) and precheck.sh mirrors the gate.

### Governance practice versus the constitution (C-26..C-41) and the business-analyst rule in AGENTS.md

Examined: Read in full: AGENTS.md (94 lines), sdd/constitution.md (91 lines, C-05..C-17 and C-26..C-41), sdd/records/standing.md sections 3, 6 and 7, sdd/records/lessons.md (23 rows and status changes), sdd/records/audit-closure-2026-10-08.md (127 lines), decision rows DEC-067, -072, -086, -097..-100, -104, -109..-115, progress rows PRG-437..445 and every row from PRG-586 to PRG-742 (lines 604-760 of progress.md, read in four chunks). Ran python3 sdd/tools/status.py (read-only) and read all sections. Counted sessions per day from session:start and session:end rows (156 starts in 10 days; 38 since PRG-586). Grepped progress.md for Demo and cyberskill-demo after PRG-430 (16 rows, none after PRG-575), for monthly, records-growth, human review, "rule A" (26 rows), and for the ten collaborator accounts and the Epic issues and PRs (one hit, PRG-729, about gam). Read back with gh api (GET only): PR list #244..#287 with author, merged_by, draft and requested reviewers; reviews on PRs #250..#287 (Demo's last is #255, 2026-10-06T02:36Z); issue comments containing "Agent review" on the 16 merged PRs that touched code; the 13 collaborators with role_name; rulesets (four) and ruleset 24409527 in full; PR #272 head check runs, body, 11 commits, file list (70 files, all under ai/); issues #266..#269 and their comments, including Stephen's comments 6042481303, 6045606127, 6074987148, 6075068080; sdd/sdd.toml [roles] and [review].

Not examined: The contents of the ai/ code in PRs #272, #277, #284, #286 (only the file list, body and commit subjects were read). Progress rows between PRG-446 and PRG-585 beyond the Demo grep and the rows status.py cites. The audit records REC-AUDIT-001..003 themselves (only the closure ledger). The GitHub organization-level Actions settings (PRG-704 says they are not readable with the token; not retried). Whether the ten Write and admin collaborators were added before or after DEC-097 (the collaborator API does not expose grant dates; the records say nothing). The scope of the SDD_KIT_TOKEN classic token beyond what PRG-729 records (a token's scope cannot be read back from another account). The agent-review comments' bodies beyond their presence, author and time.

Sound: Decisions since DEC-104 are put as questions with options and a recommendation: DEC-110, -111, -112, -113, -114 and -115 each record the options, the trade-off and the choice (decisions.md:130-135); PRG-671, PRG-675 and PRG-715 show the same for in-session choices. The status tool reports 0 failures; no DEC row falls inside an implementer session's window. Every code pull request merged since 2026-10-06 that touched app/, sdd/tools/ or .github/ carries at least one "Agent review" comment before its merge (gh api: #262, #265, #271, #275, #276, #278, #279, #280, #281, #282, #283, #287), and the mediums were fixed in the pull request before merging in each case recorded (PRG-600..636, PRG-652..666, PRG-701..712). LSN-023 is practised: every post-merge session start since PRG-621 reads back the merge, head, merge commit and check runs with gh api (PRG-621, 633, 652, 667, 679, 701, 714, 722, 726, 729), and facts the agent could not read back are marked "his report, unverified" (PRG-707, PRG-708, PRG-726, PRG-729). Corrections found by reviews are recorded as corrections rather than edited away (PRG-601, 608, 640, 652, 679, 701, 719, 726). The C-41 monthly review has an owner and a date (monthly-review-2026-11, Stephen, 2026-11-02, PRG-248) and the closure ledger routes LSN-009, LSN-019 and LSN-021 to it. The kit release channel was set up one step at a time with each GitHub setting read back (PRG-695..698).

### The SDD kit as a product for other projects: portability, correctness of the installed form, distribution security (release trust chain, installed workflows, update path, licence, read-only GUI, readiness for kit-pilot 2026-10-30)

Examined: Read in full: docs/guide/kit.md (250 lines), docs/guide/kit-maintainers.md, sdd/tools/kit.py (922 lines), sdd/tools/sdd_init.py (590), sdd/tools/kit_release.py, sdd/tools/review_evidence.py, .github/workflows/kit-release.yml, .github/workflows/review-evidence-rerun.yml, sdd/records/kit-docs-audit-2026-10-10.md, every file under sdd/tools/templates (sdd-gate.yml, kit-update.yml, review-evidence-installed.yml, sdd.toml, gitignore, constitution.md, AGENTS.md, README.md, CLAUDE.md; heads of spec/plan/tasks/decisions/progress/standing/adr-README), sdd/sdd.toml, sdd/tools/kit-signer.pub. Read selectively: sdd_config.py (root detection, check_values, KIT_FORMS, kit_problems, verify_paths), status.py (kit pin warning, lines 125-145), sdd_view.py docstring, test_kit.py / test_kit_install.py / test_kit_release.py / test_review_evidence.py (all test names; test_kit_release.py lines 45-62 and 103-439 in full; test_review_evidence.py fails-closed test). Records: DEC-102..DEC-115 in full, DEC-069/097/099 headings, standing.md sections 3 and 6 kit lines, progress rows PRG-247, 546, 594, 598, 646, 698, 700, 701, 726..730 and every row mentioning SDD_KIT_TOKEN, SDD_KIT_SIGNING_KEY, the signing key, CODEOWNERS or package access, audit-closure-2026-10-08.md kit rows, lessons.md kit rows, constitution C-34..C-39. Commands: python3 sdd/tools/status.py (open items, warnings), git tag -l 'kit-v*', git ls-files (licence files), git log on CODEOWNERS, gh api GET on the sdd-kit package and its versions, cyberos rulesets 24409527 and 24803762, environment kit-release and its deployment policies, Actions workflow permissions of cyberos and gam, team kit-release members, gam repository metadata, gam secrets names, gam rulesets and branch protection, gam contents of sdd/kit.py. Greps for CyberOS-specific strings and clause ids across shipped tools and templates.

Not examined: The published 0.1.2 archive itself was not downloaded (no token in this session); its contents are inferred from kit_release.py members() and PRG-727. The sdd-kit package's access settings (inherit from repository, per-user grants) are not readable with this token, so the finding on package write access is an inference. The Vitest and Playwright suites and the tool unit tests were not run (lead's results taken). The installed workflows were not executed on GitHub; their behaviour is read from the templates and from the tests that run their shell steps locally. The full text of status.py, sdd_docs.py, archive_evidence.py and sdd_view.py was not read line by line; only their imports, kit-related code and messages. CyberOS's own .github/workflows/sdd-gate.yml and review-evidence.yml were not re-read (outside the shipped set). The private signing key's custody outside GitHub could not be examined. Reviews on PRs #281..#287 were not re-read.

Sound: The installer is sound as read: pin validated before any fetch (read_pin, kit.py:97-131), descriptor checked against the pin before download (kit.py:593-596), SHA-256 and SSHSIG with the pinned key, version member bound inside the signed archive (kit.py:601-605), credentials only to the registry origin and never across redirects (kit.py:386-395, 455-462), hostile-archive refusals (kit.py:617-648), owner-only unpack with atomic swap (kit.py:721-765), downgrade impossible (newer_versions). The release workflow splits build, sign and publish so the key-holding job runs no repository code (kit-release.yml:28-31, 83-117); the ruleset protect-kit-release-tags (creation, update, deletion on refs/tags/kit-v*, bypass only team kit-release whose sole member is zintaen) and the environment kit-release with a tag policy kit-v* were read back and match DEC-112 and PRG-700. Actions workflow permissions are read-only with PR approval off on both cyberos and gam. Shipped tools and templates hold no CyberOS, zintaen, Demo, impl/first-wave, Supabase or app/ hardcode (grep: only comments and the kit.py example pin); messages name installed paths (TOOLS_REL, test_an_installed_release_scaffolds_a_project_that_installs_it). All nine kit-docs-audit defects map to a test: 1 test_read_only_view_of_a_clean_repository_passes; 2, 3, 4, 8 the end-to-end test in test_kit_release.py:103-225 (plus test_init_into_a_new_directory_starts_with_git_init); 5 test_the_adopting_pull_request_installs_its_own_pin; 6 test_a_kit_update_proposes_only_verified_files_on_a_fresh_branch (runs the real shell step); 7 test_an_invalid_configuration_is_reported_not_a_traceback; 9 test_the_archive_is_reproducible_and_holds_only_the_kit. review_evidence.py ignores bot reviews, requires the head commit and fails closed on a broken base configuration (tests test_a_bot_approval_is_no_approval, test_configuration_fails_closed). DEC-102's read-only GUI is delivered: sdd_view.py, test_read_only_view_is_generated_and_escapes_the_records, uploaded by the installed gate. The guide's bootstrap (section 3) is supported step by step by kit.py update/install and running_release() in sdd_init.py, and was run against the real registry (PRG-735, kit-docs-audit record).
