---
id: SPEC-SDD-001
title: SDD first usable GUI — specification set
version: 0.5
approval: derived, never written here — the Gate 1 verdict (or adoption entry) in sdd/records/decisions.md says whether this exact revision governs and for which scope; run sdd/tools/status.py. This header is written before hashing and does not change afterwards (C-13; REC-AUDIT-001 F-2)
derives_from: BASELINE-SDD-001 v0.2, accepted subject sha256 2618e24b4ab7f2b22520f403989afb3c1e3523442968669826af587f264747ba (DEC-046)
constitution: CONST-SDD-001 v0.7 (C-33…C-41 added in v0.4; C-34 to C-37 amended in v0.5 to v0.7)
custody: tag baseline-v0.2-accepted; v0.1 commit e741369daa96e698db706ac29ae3113d29b4b94b, tag baseline-v0.1-accepted
owner: Stephen Cheng
---

# SDD first usable GUI — specification set

## 0. How to read this document

- **B** = accepted outcome (binding at its stated milestone). **P** = proposed mechanism or representation (engineering may propose a compliant alternative; a change that affects a B outcome needs a product decision). **U** = input still to be decided.
- Requirement IDs are `REQ-<area>-<nn>`. Each cites the accepted baseline sections (§), decisions (D-, U-), journeys (J-) and acceptance criteria (AC-) it restates. Acceptance criteria keep their original identifiers (§15).
- This is the **versioned specification set** that §5 of the baseline calls the authoritative input: behavior and non-goals, domain/API/data contracts, UI states, technical constraints, and references to policy (constitution) and ADRs. Plans and tasks are derived from it and approved as exact snapshots.
- Nothing here relaxes the accepted baseline. Where they disagree, the accepted baseline governs and this document is revised (D-008 applies once approved).

## 1. Scope, outcome and non-goals

- **REQ-SCOPE-01 (B)** The first usable increment is a shared, authenticated browser application for Stephen and a small named pilot team that supports persistent discovery, specifications, questions, plans, tasks, human approval, external-work progress, submitted evidence, reviews and delivery acceptance. [§1, D-001, D-002]
- **REQ-SCOPE-02 (B)** Coding, generation and test execution happen in external tools. The GUI does not embed a coding agent, test runner or execution launcher, and never claims to control external execution. [§1, D-001, D-012]
- **REQ-SCOPE-03 (B)** Specifications govern all work from the first GUI; the GUI records governing inputs, generated/transitional/excluded boundaries and provenance from the start (see §11). [§5, U-05, AC-31]
- **REQ-SCOPE-04 (B) Non-goals for the first increment:** embedded coding agents or test execution; automated Git/CI result ingestion; general structured result-file import; automatic cross-project context retrieval; live co-editing or edit locks; required personal paid-provider API accounts; any prior CyberOS functionality or data; unspecified additional CyberOS modules; a Git/CI enforcement connector; an offline authoritative application; a general cross-instance migration UI. [§8 exclusions, §4, §6]

## 2. Actors and permissions

| Actor | Definition | Source |
|---|---|---|
| **S** — Stephen (organization) | Admits pilot users, appoints/replaces project approvers, sets organization policy, budgets, approved AI/toolkit catalog, assurance policy; holds **release authority**: records a deployed release only for a project S is a current member of (recording a release is not deploying; Gate 2 stays with A) | D-014, D-019, U-04; DEC-062, PRG-138 |
| **A** — designated project approver | One per project; admitted member; manages members (already admitted), project settings, eligible profiles/integrations, complete exports within organization limits; Gate 1 and Gate 2 verdicts; pause/resume | D-005, D-014, U-04, D-007, D-012 |
| **M** — project member | Authors, reports progress, submits results, reviews within assigned projects only | D-013 |
| **RV** — reviewer | A member other than the approver who reviews the approver's own contribution to an exact subject | D-006, U-06 |
| **E** — evidence reviewer | A current project member designated for the project by S (Demo for the first project; DEC-073) who records the per-criterion assessments of submitted evidence; never a declared contributor or the submitter of the delivery assessed, and not the approver; holds no verdict. Process duties (criterion testability at Gate 1, evidence review at Verify) are constitution C-35 | DEC-067, DEC-068; baseline §4 Gate 2 ("humans assess external evidence"), J-05 |
| **G** — GOD | Organization-level override role with one or more human holders (Stephen first); records overrides of process rules only; no content access without membership; granted and revoked by S only | D-026, C-05a, C-32 |
| **AI** | Discovery-inference provider through a neutral contract; produces editable proposals only | D-004, §8 |
| **Connector** | Authenticated per-user workstation bridge supplying inference only | U-03, §8 |
| **External agent/tool** | Cursor, Claude Code or generic tools working from exported files; no authority inside SDD | §8 |

**Permission matrix (B unless noted).** "Current" means checked at the moment each protected retrieval or state change executes, including direct API and attachment requests. [§3]

| Protected action | S | A (own project) | M (own project) | RV | Notes |
|---|---|---|---|---|---|
| Admit user; appoint/replace approver; designate evidence reviewer (DEC-073) | ✔ | — | — | — | Administration does not expose project content [§3] |
| Add/remove already-admitted members; project settings; select eligible profiles/integrations | — | ✔ | — | — | Within S's organization limits [U-04] |
| Read project content, evidence, attachments | member-only | ✔ | ✔ | ✔ | Membership required even for S [§3] |
| Author/edit drafts; apply AI proposals | member-only | ✔ | ✔ | ✔ | AI proposal has no special write authority |
| Mark package ready; declare contributions | — | ✔ | ✔ | ✔ | Attribution mandatory [U-06] |
| Record exact-subject review | — | — | — | ✔ | Only when A contributed to that subject [D-006] |
| **Gate 1 approve** | — | ✔ | — | — | Exact ready revision; RV review present when required |
| Pause/resume authorization | — | ✔ | — | — | Separate from progress [D-012] |
| Report progress | — | ✔ | ✔ | ✔ | Never changes scope or authorization |
| Submit delivery/evidence | — | ✔ | ✔ | ✔ | Submission never accepts |
| Record criterion assessment on submitted evidence | — | — | E only | E only | Only the project's designated evidence reviewer (E, a member who is not the approver), never a declared contributor or the submitter of that delivery [DEC-068, DEC-067] |
| Raise finding | — | ✔ | ✔ | ✔ | Any current member [DEC-068] |
| Resolve finding | — | ✔ | raiser only | raiser only | The approver, or the member who raised it [DEC-068] |
| **Gate 2 accept** | — | ✔ | — | — | Exact delivery; all conditions of the §6 Gate 2 accept row [REQ-J05-02, REQ-J05-03; AC-16, AC-17, AC-42] |
| Record deployed release | member-only | — | — | — | Only S who is a current member of the project; lists only Gate 2-accepted deliveries; Gate 2 stays with A; recording a release is not deploying it [DEC-062, PRG-138; C-15] |
| Export task bundle | — | ✔ | ✔ | ✔ | Least-necessary bundle [§6] |
| Export complete project archive | — | ✔ | — | — | Within S policy; membership still required [U-04] |
| Approve catalog entry; raise shared budget | ✔ | — | — | — | A cannot [U-04] |
| Grant/revoke GOD | ✔ | — | — | — | S only; a holder cannot grant or delegate [D-026, DEC-045] |
| Record GOD override | — | — | — | — | Only a current GOD holder (G); visible decision; process rules only, never integrity rules [C-32] |
| Pair a workstation device to own account | — | ✔ | ✔ | ✔ | Scoped to that user's authorized projects [§8] |

- **REQ-ACC-01 (B)** Sign-in uses Google work accounts through Supabase Auth; authentication is separate from admission and membership. [D-015, D-003]
- **REQ-ACC-02 (B)** Removal or reassignment governs subsequent actions without rewriting historical attribution and never leaves a project without a valid active approver. [§3, AC-03]
- **REQ-ACC-03 (B)** Assignment controls operate on project identifiers without exposing content. [§3]
- **REQ-ACC-04 (P)** Effective-time assignment history is retained while the **current** assignment is checked on each protected action. [PLAN-01]
- **REQ-ACC-05 (B)** GOD may have several holders; grants and revocations are recorded decisions by S only; revocation governs subsequent actions only and never rewrites overrides already recorded by that holder. [D-026, C-05a]
- **REQ-ACC-06 (B — decided by DEC-062)** Release authority is held by S: only an organization admin who is a **current member** of the project records a deployed release for it (membership checked as for every protected action, C-07). The designated approver keeps Gate 2; neither the release record nor Gate 2 manufactures the other (C-15). Recording a release in the GUI is not deploying, and no part of this specification authorizes a deployment. [DEC-062; PRG-137, PRG-138; baseline §4 "separately authorized release", J-07, D-017; added by SPEC v0.4, resolves spec-debt-DEC-062]
- **REQ-ACC-07 (B — decided by DEC-068)** Criterion assessments on submitted evidence are recorded only by the project's designated **evidence reviewer** (E), never by a declared contributor or the submitter of that delivery; any current member may raise a finding; a finding is resolved by the approver or by the member who raised it. Each project records its evidence-reviewer designation (§4 People and policy), made and changed only by S, as approver appointment is, so the approver never chooses who checks the evidence it accepts (DEC-073); with no current designation, no assessment can be recorded and Gate 2 stays blocked by the missing assessments (AC-16). [DEC-068, DEC-067; baseline §4 Gate 2, J-05; added by SPEC v0.4, resolves spec-debt-DEC-068]

## 3. Journeys and behaviors

### J-01 Enter and administer
- **REQ-J01-01 (B)** After sign-in a user sees only projects they are assigned to. [J-01, D-013]
- **REQ-J01-02 (B)** S admits users and appoints approvers; A manages already-admitted members, project policy/settings and complete exports within S's limits. Project creation or initial assignment cannot grant broader rights. [J-01, U-04]
- **REQ-J01-03 (B)** Ordinary members cannot perform administrative actions; direct requests are denied the same way as GUI actions. [AC-02, AC-03]
- **REQ-J01-04 (P) Resume view.** After sign-in, the home screen shows each user what is waiting on them and where they left off, derived only from records that user may currently read: as approver — ready revisions without a decision, reviews recorded on those revisions, paused packages; as reviewer — revisions the approver contributed to that have no review yet; as member — the current open question of their conversations, conflict versions awaiting reconciliation, proposals not yet applied, readiness blockers on revisions they contributed to; their own most recent actions per project; as S — signed-in users not yet admitted. Every item links to its record. The view grants nothing, decides nothing and changes no state. [J-01, J-04, AC-01 persistence, C-07; P — added by SPEC v0.3 under DEC-054, REC-AUDIT-001]

### J-02 Discover and write
- **REQ-J02-01 (B)** Discovery captures intent, questions and answers, non-goals and visible assumptions, persistently. [J-02, D-004]
- **REQ-J02-02 (B)** Guided discovery asks **one clarification question at a time** and offers editable AI proposals; applying a suggestion changes a draft, never approval. [D-004, AC-04]
- **REQ-J02-03 (B)** The selected context sent to AI is shown to the user; it consists of the current conversation/specification/plan plus explicitly selected, authorized current-project references. [D-021, AC-05]
- **REQ-J02-04 (B)** Unsaved work survives failures and conflicts; a stale save cannot overwrite newer saved content; both contributions are preserved and the user must reconcile with the newer version. The same rule applies to AI-generated changes. [D-016, AC-08]
- **REQ-J02-05 (B)** Manual editing remains fully usable when AI is unavailable, paused or capped. [D-023, AC-07, AC-22]

### J-03 Plan and review
- **REQ-J03-01 (B)** One package binds specification, criteria, plan and bounded tasks into a single approvable revision. [J-03, D-007]
- **REQ-J03-02 (P)** The package also carries a policy/constitution version reference, relevant ADRs, change boundaries, verification procedures and documentation obligations. [J-03 proposed additions, §4]
- **REQ-J03-03 (B)** The package view distinguishes resolved requirements, deferred scope and delegated engineering choices, and exposes blockers and required own-contribution review. [J-03]
- **REQ-J03-04 (P)** Readiness checks before Gate 1: policy version present, clarification exit, plan/ADR consistency, bounded tasks, criterion-to-check coverage. These checks add no human gate. [§4 Gate 1]

### J-04 Hand off and track
- **REQ-J04-01 (B)** Users can copy or download identified approved work and a portable checkpoint; the GUI shows current authorization (active/paused) and attributed progress. [J-04, D-010, D-011]
- **REQ-J04-02 (B)** Optional toolkit formats are used independently (see §9). Completion reports do not accept work. External copies cannot be recalled and the GUI says so. [J-04, §7]

### J-05 Submit and accept
- **REQ-J05-01 (B)** The result form records exact package and delivery identifiers, declared accountable human contributors and agent operators (separately from submitter and tool identities), per-criterion evidence, protected attachments and results. [J-05, AC-15]
- **REQ-J05-02 (B)** Findings, resolutions and per-criterion assessments are recorded; mismatches, missing evidence and blocking findings are shown. Who records each is REQ-ACC-07: assessments by the evidence reviewer only; findings raised by any member and resolved by the approver or the raiser. [J-05, AC-16; DEC-068, AC-41]
- **REQ-J05-03 (B)** Only the designated approver accepts eligible exact work; U-06 A determines whether own-contribution review is required. [J-05, AC-10, AC-17]
- **REQ-J05-04 (B)** A GOD override is recorded with rule identifier from a closed list, exact subject digest and non-empty rationale, and is displayed on the revision, the package, the delivery and the project home with a running count. It may stand in for the RV review (AC-10), a Gate 1 readiness condition (AC-09) or Gate 2 evidence sufficiency (AC-16); it never substitutes for actor identity, subject digest or ordering checks (AC-18) and is never available for an integrity rule. [D-026, C-32, AC-34, AC-35]

### J-06 Revise
- **REQ-J06-01 (B)** Every approved-content change creates a replacement draft; current approval continues unless paused; replacement approval supersedes it for unfinished work; previous submissions and decisions are preserved and never relabeled as current evidence. [J-06, D-008, D-012, D-024]

### J-07 Develop SDD using SDD
- **REQ-J07-01 (B)** The stable accepted release manages the next candidate, which is tested separately with isolated data. Authority is preserved during updates, initial import and recovery. Target intent, accepted capability and deployed release are shown separately. A deployed release is recorded only by S as a current project member (REQ-ACC-06, DEC-062); Gate 2 stays with A; recording a release is not deploying. **Readings (P, PRG-138, reversible):** the capability unit is an id listed in a revision's content `capabilities`; an overlap is more than one package with current approved intent or an accepted delivery for one capability since its last reconciliation; A reconciles an overlap by naming an already-accepted submission; a release may include only Gate 2-accepted submissions. [J-07, D-017, D-018, AC-20, AC-30; DEC-062, PRG-138]

## 4. Logical domain model (P unless marked B)

The native core owns identity-scoped access, exact revisions, traceability and human decisions; toolkit projections, external-agent handoffs and inference are separate consumers. [§6]

| Group | Records and relationships | Invariants |
|---|---|---|
| People and policy | Admitted user; project; membership; designated-approver assignment (with effective-time history); evidence-reviewer designation (with effective-time history; DEC-068); organization catalog/policy; project settings and selected profiles | **B:** sign-in, admission, membership and appointment are separate facts; administration grants no content access |
| Discovery and source | Conversation → questions/answers; selected-context references; assumptions; source draft with version and explicit base version; versioned specification set; criteria; policy version; ADR references | **B:** one question at a time; AI output is a proposal; stale saves preserve both contributions |
| Approved work | Work-package identity → immutable revisions (specification, criteria, plan, bounded tasks); contribution declarations; exact-subject reviews; Gate 1 decisions; authorization state (active/paused) | **B:** edits create a replacement draft; only the designated eligible human approves an exact revision; replacement approval atomically supersedes the previous current revision |
| Delivery and evidence | Progress reports; delivery identity/version; submissions; declared contributors and operators; check definitions, runs and results; evidence items and attachments; criterion assessments; findings and resolutions; exact-subject reviews; Gate 2 decisions | **B:** acceptance needs all required criteria satisfied, no blocking finding, required own-contribution review; submitting never accepts. **P:** declarations and assessments are versioned, never overwritten |
| Capability and release | Target intent; accepted capability tied to an exact delivery; separately authorized deployed release | **B:** approval, acceptance and deployment cannot manufacture one another; overlapping changes are reconciled |
| Portability and source proof | Export/bundle manifests; adapter configurations and projection operations; agent handoff checkpoints; source coverage units; generation contracts, run manifests, proofs | **B:** neither toolkit is required; proof attaches to exact source, configuration and output |
| Inference and continuity | Approved profiles and configuration generations; paired devices; bounded inference jobs and results; allowance reservations; bootstrap provenance; recovery records | **B:** selected context and current permissions govern requests; local failure preserves manual work; seed loading and recovery invent no decisions |

Physical tables, indexes, API framework and transaction technique are plan choices (see `sdd/plan/plan.md`, ADR-001). Supabase RLS restricts exposed data, but privileged server credentials bypass it; privileged paths must therefore enforce the same domain authorization explicitly and direct-request paths must be tested. [Supabase RLS documentation]

## 5. State model (B)

| Dimension | States | Transitions and who triggers them |
|---|---|---|
| Package | Draft → Ready for approval → Approved/current → Superseded (history retained) | Content change returns a pending subject to Draft (any member); A approves an exact Ready revision (Gate 1); approving a replacement supersedes the predecessor in the same ordered transition |
| Authorization | Active ⇄ Paused (under a current approval) | Only A; paused external work may still physically run; previously submitted evidence can still be reviewed subject to acceptance rules |
| Progress | Not started / In progress / Blocked / Reported complete, with reporter and time | Any member; never changes scope or authorization; "blocked" differs from "paused" |
| Delivery | Draft submission → Submitted for review → Changes requested / Accepted | Members submit; A accepts (Gate 2); a changed delivered version needs a new identifiable submission. Only the delivery's owners add a version to it: its creator, the submitter of any earlier version and the humans an earlier version declares (contributors and operators); anyone else starts a new delivery (DEC-137). Changes requested is not a stored state: a delivery is in it while it has at least one open blocking finding (shown as an acceptance blocker). The database records Gate 2 acceptance only; a reject verdict is a decision-log row in the records-level Gate 2 format (`gate:2 verdict:reject`, `sdd/records/gate2-record-and-review.md` section 4), stating what would change it (DEC-144) |
| Eligibility (label) | Out of date (superseded scope or mismatched evidence); Missing/stale regeneration evidence (generated scope) | Derived; never deletes historical acceptance |

[§4 state table; D-008, D-012, D-024]

## 6. Protected operations contract (P implementing B)

**Common command envelope:** authenticated human identity from the session; project and target stable IDs; expected saved or approved revision; request ID for idempotency; exact subject digest when deciding or reviewing. The server returns the canonical resulting version/decision ID or a specific conflict, authorization or eligibility failure. Client-supplied actor names, agent identities and approval flags are never authority. [PLAN-01]

| Operation | Who may act; decisive checks | Committed effect |
|---|---|---|
| Read content / evidence / attachment | Current admitted project member; scope and object checked per retrieval | Authorized bytes or denial; admin role alone yields nothing |
| Admit, appoint, change project settings | S admits/appoints; A manages admitted members and settings within organization limits | Attributed change; future authority; history retained |
| Save discovery/source draft | Current member; expected draft version; current context authorization | New version, or a conflict that preserves both contributions |
| Mark package ready; record review | Current member; exact immutable subject; contribution declaration | Attributed readiness/review record; unresolved attribution stays blocking |
| Record GOD override | Current GOD holder; exact subject digest; rule id from the closed list (C-32); non-empty rationale | One immutable override record referenced by the later verdict; never silent |
| Gate 1 approve | Current designated admitted approver; exact Ready revision; RV review present when A contributed, or a GOD override for C-11 recorded on this subject; eligibility checked at commit | One immutable verdict naming any override; current approved revision; predecessor superseded atomically |
| Pause/resume; report progress | Only A changes authorization; members report progress separately | Two independent histories; no scope change; no claim over external tools |
| Submit delivery/evidence; assess | Authorized member submits exact IDs and declarations; the project's current evidence reviewer (not a declared contributor or the submitter of that delivery) records criterion assessments against exact evidence; any current member raises a finding; the approver or the raiser resolves it (REQ-ACC-07, DEC-068). The submission names the run manifests that produced the delivered version; each is a run of the project with the version's output commit, recorded before the submission; the list is part of the submission's digest and is immutable. A delivered output reference, trimmed of surrounding whitespace, holds only printable ASCII and plain spaces (DEC-133, DEC-140) | Versioned submission and attributed assessments; no acceptance effect |
| Gate 2 accept | Current designated admitted approver; package still current; delivery/evidence versions match; all criteria satisfied; no blocking finding; required own-work review and generated-scope proof present, or a GOD override recorded on this subject for the specific condition. Scope (AC-29): the counted runs of the version are the runs it names, the runs with its output commit recorded no later than the submission by its submitter or a human it declares (contributor or operator), and the run the acceptance cites, which must be one of the named runs; a run of the delivered commit recorded no later than the submission and not counted, whose task scope is outside the approved revision or unreadable, does not block, but the acceptance acknowledges each such run and the decision records them; acknowledging is not an override and leaves the run uncounted; no override stands in for scope (DEC-132 to DEC-136) | One immutable acceptance of that exact delivery; a changed output gets a new candidate. The decision states whether generated scope applies: the attached proof, or recorded non-applicability (AC-42) |
| Record deployed release | S as a current project member (REQ-ACC-06, DEC-062); every included submission already Gate 2-accepted (PRG-138) | One attributed release record; no acceptance or deployment effect |
| Export bundle / archive / projection | Member for task bundle; current eligible approver for complete archive within policy; current adapter configuration and revision checked | Immutable identified export; cannot write core decisions |
| Inference request/result | Eligible profile; current membership; selected context; allowance reservation; current device/profile configuration; result rechecks draft and authorization | Attributed editable proposal or explicit failure; never automatic application or approval. Only the connector's job result records discovery records (proposals, questions, assumptions) with source AI; a member's request records source manual, and a request naming AI is refused (DEC-094, DEC-095) |

Gate operations race against reassignment, supersession and retries in tests; a decision committed while authority and subject were valid remains historical; an old-only acceptance after supersession fails. [AC-18, §4]

## 7. Evidence and attachment lifecycle (P implementing B)

1. **Stage** — project-scoped upload intent with size/type limits; bytes stored privately; length and SHA-256 verified before eligibility. Orphaned or failed uploads are ineligible. Uploads go directly to storage (a function body limit of 4.5 MB applies on Vercel), never through an application function body.
2. **Bind** — evidence record links the verified object (by hash) to the exact criterion, check/result, package revision and delivery version, with performer, tool/environment, observation time and claimed provenance. Performer, observation time and the delivered output digest are mandatory for evidence that carries an attachment and optional for evidence without one (DEC-127). A hash proves bytes, not the uploader's authority or a test's truth. Objects are **write-once and content-addressed**; deletion is a tombstone during the pilot (see plan PLAN-02).
3. **Review** — bytes and reviewed metadata are preserved; new findings, resolutions, attribution corrections or assessments are attributable additions or revisions. Missing bytes or contradictory declarations block acceptance.
4. **Retrieve/export** — current project access is rechecked per protected download; a removed member must not retain use of a long-lived bearer URL; export is an explicit privileged action with identified scope; expiring links are not an archive.
5. **Recover** — database references, object bytes, permissions, links and history are reconciled before the GUI is declared usable; database backups exclude Storage bytes, so attachment bytes need their own protected copy (plan PLAN-02).

[§6 check/evidence artifact; AC-15, AC-16, AC-21, AC-23]

## 8. Portable records, bundles, archives and handoffs

- **REQ-EXP-01 (B)** Readable content is UTF-8 Markdown; typed records and manifests are JSON; ordered history is JSON or NDJSON; attachments are ordinary files. A provider conversation ID or toolkit directory is never the sole copy of work. [§6]
- **REQ-EXP-02 (B)** Three distinct outputs: the **least-necessary task bundle**, the **authorized complete project archive**, and **trusted recovery**. Bundles and archives include evidence bytes needed to interpret decisions or mark them missing explicitly. [§6]
- **REQ-EXP-03 (P) Manifest fields:** schema version; project/export IDs; source instance; export actor/time; kind and scope; canonical record IDs/versions; file paths, sizes and hashes; extensions; completeness and loss report; attachment and external-repository references; adapter name/version and template/schema digests when projected. Unknown optional fields survive a round trip; unknown required extensions or incompatible schemas block mutation while allowing safe read/export with clear incompleteness. No silent field loss. [§6]
- **REQ-EXP-04 (B)** A hash proves bytes, not a claimed approver's authority. Recovery checks integrity, completeness, destination, identity mapping, duplicate events and trusted provenance; imported assertions remain claims and never grant permissions. [§6, AC-23]
- **REQ-EXP-05 (B)** Complete project exports are performed by that project's approver within S's limits; no export includes secrets or bypasses project access. [U-04, §6]
- **REQ-HND-01 (B)** The universal agent integration is ordinary files plus a copyable prompt/checkpoint; optional Cursor and Claude Code wrappers point to the same neutral package; no SDK, MCP server or paid subscription is required to read records or use the manual workflow. [§8, AC-26]
- **REQ-HND-02 (B)** Switching tools: save code/patch and results; checkpoint task, source revision, attempts and open findings; export authorized work; verify current authorization; continue from files with another agent; submit evidence against the same stable IDs. Proprietary chats, hidden reasoning, caches and unexported hosted state may not transfer and are never authoritative. [§8]
- **REQ-HND-03 (P) Handoff bundle adds:** approved source/task/base revision, bounded files/components, required checks, current authorization, attempts and open findings, worktree/patch references and expected return fields; it does not clone every external repository. [§6 handoff artifact]

## 9. Optional toolkit adapters (Spec Kit, OpenSpec)

- **REQ-ADP-01 (B)** With both toolkits disabled the native GUI provides discovery and manual editing, policy/ADR references, specifications and criteria, plans and tasks, conflicts and revisions, both gates, pause and supersession, traceability and reviews, manual submissions, archives, generic handoffs, accepted-capability history and recovery. [§7, AC-22]
- **REQ-ADP-02 (B)** Each adapter toggles independently; all four combinations work with isolated projections of the same core revision, separate manifests and namespaces, no competing core writers. [§7, AC-24]
- **REQ-ADP-03 (P) Operations:** `describe` (version/capabilities), `probe` (compatibility of the installed adapter and pinned format/schema/template contract against the project's declared external-tool configuration, without executing upstream CLIs or inspecting workstations), `project` (isolated export of an identified revision), `validateProjection` (attributed diagnostics and losses). `parseProposal` is excluded initially. Adapters cannot write approval state, install agents, execute application code, merge or deploy. [§7]
- **REQ-ADP-04 (B)** Enabled-but-unavailable or incompatible adapters explain the reason and version range and disable only dependent actions; no silent install, upgrade, substitution or data rerouting. Disabling after use stops new operations, invalidates prior configuration-generation write authorization, rejects late mutations and retains canonical state and prior exports. Interrupted exports are idempotent and publish atomically or fail visibly. [§7 configuration table, AC-24]
- **REQ-ADP-05 (B)** External toolkit mutations (Spec Kit `converge` appending tasks; OpenSpec sync/archive changing specifications) are proposals or evidence, never automatic changes to approved intent. Semantic mappings preserve stable IDs, expose losses in sidecars and never invent native fields. [§7 mapping table, AC-25]
- **REQ-ADP-06 (B)** Bundle schema, adapter contract/implementation, toolkit package/commit, schema/templates, agent profile/harness and provider/model profile are versioned independently, pinned, and probed by required operations and formats rather than version strings. Upstream releases trigger isolated impact review and fixture tests, never automatic production upgrade. Migrations dry-run, show semantic diffs and dropped fields, back up source, retain a report and rehearse rollback; failed migration must not corrupt current work. [§7 compatibility, AC-28]

## 10. Provider-neutral discovery and workstation inference

- **REQ-AI-01 (B)** CyberSkill controls eligible runtime/profile policy and centrally funded credentials; personal paid-provider accounts are not required. Under U-03 users operate local runtimes and pair approved workstation connections; local tokens and pairing credentials are distinct from personal cloud keys. Eligible profiles are separate from the evaluated default; a narrower setting cannot override a stricter policy; S approves the catalog and budget limits, A selects eligible project profiles. [§8, D-019, U-03, U-04]
- **REQ-AI-02 (P) Neutral request:** operation, actor, project, source draft revision, selected-context IDs and hashes, prompt version, profile, required capabilities, limits, timeout, cost reservation. **Neutral response:** editable proposals, observed actual endpoint/model, usage/cost, provenance, warnings/errors; no permission or decision effects. Output is validated and stale proposals reconciled before application. An AI proposal keeps every field of its source draft with the draft's JSON type and adds only the nine discovery fields with their types (title and intent: string; answered_questions: list of {question, answer} strings; open_questions, assumptions, requirements, acceptance_criteria, plan_tasks, non_goals: lists of strings). A proposal that does not is refused as invalid_output: it is not stored, the job ends failed with the mismatches as its detail, manual editing stays available, and a retry is a new request (DEC-093). [§8, AC-44]
- **REQ-AI-03 (B)** Before a profile is enabled: evaluate representative discovery quality, accuracy, response time, cost and actual training/retention settings against **thresholds fixed before the runs**; detect structured output, streaming, context/attachment, tool-use, usage-accounting and effort support; unsupported required capabilities block that operation; never silently substitute a provider or relax policy. [§8, AC-06]
- **REQ-AI-04 (B)** Record runtime/provider, endpoint/routing, model ID/version or weights digest, requested/effective effort, capability evidence, region, data terms, credential reference and evaluation date. Unknown details are disclosed and block dependent compliance claims. Cloud secrets stay server-side; local tokens stay in the workstation connector or OS store; endpoint configuration is privileged and never taken from an attachment or prompt. [§8]
- **REQ-AI-05 (B)** Distinguish directly observed facts, runtime-reported attributes, operator attestations and independently checked evidence; record configuration, date, assurance and limitations with each result. Configuration changes invalidate inherited local-only or retention claims. S sets acceptable assurance for protected context before enabling the affected profile. [§8, AC-27]
- **REQ-AI-06 (B)** Context is the current conversation/specification/plan plus explicitly selected authorized current-project references; captured requests exclude unselected and other-project material; external agents receiving protected content must satisfy the same data policy. [D-021, AC-05]
- **REQ-AI-07 (B)** Allowance is reserved for concurrent/in-flight calls and retries; an unbounded paid request is not started if its charge cannot be covered; a completed paid job settles its reservation at its estimate, and the cost the connector reports is stored beside it for reporting only and never changes the settlement, so a reported cost of zero cannot pass the cap (P, added by SPEC v0.5 under DEC-128); the GUI shows cap, reset period and reason for suspension; manual workflows continue during pause or outage. S supplies amount/currency and authorizes evaluation spend separately. [D-023, AC-07]
- **REQ-AI-08 (B) Workstation route:** authenticated outbound bridge; device paired to an authenticated user; work scoped to that user's currently authorized project and selected context; membership and pairing rechecked before dispatch; disconnected/unpaired credentials revoked; stale or unauthorized results rejected; inference only — no filesystem, shell or general agent access. **(P refinement, added by SPEC v0.5 under DEC-121, REC-AUDIT-004 F-034; as built by migrations 0065 and 0072)** A pairing code is 20 hexadecimal characters (80 bits), valid for 10 minutes and single-use; a value not of that form is refused without a lookup and not counted. A valid outstanding code always redeems: no wrong guess, failure count or ceiling invalidates, expires or locks it out, because any lock that refuses a lookup would also refuse members; enumeration is bounded by the code space instead. Wrong guesses are counted organization-wide per minute; past 1000 in a rolling 10 minutes a wrong guess is answered locked with a retry-after hint while a valid code still redeems. Rate limiting the pairing route at the edge is not part of this refinement. [§8 local models, AC-46]
- **REQ-AI-09 (B)** Encrypted authenticated transport, bounded jobs, per-device concurrency limits, cancellation, timeouts and expiry; the local adapter is restricted to configured runtime endpoints; running runtime/model and actual capabilities (context size, structured output, usage reporting) are detected. LM Studio and Ollama are initial compatibility targets, not certified implementations. [§8]
- **REQ-AI-10 (B)** Device sleep, disconnect, model unload or resource exhaustion marks local assistance unavailable, preserves drafts and keeps manual GUI work usable; no silent reroute to another member's device or a cloud model; resume/retry avoids duplicate proposals or application against an obsolete draft; another approved route is an explicit authorized action. [§8, AC-27]
- **REQ-AI-11 (B)** The connector uses stateless requests or explicitly disables supported conversation storage, omits tool/MCP integrations and never executes returned tool requests; requests are validated before dispatch; runtime authentication is used where supported; actual listener exposure is assessed, not just the URL. A local-only profile rejects known remote or cloud routes and is unavailable when locality cannot meet the approved assurance. LM Link, Ollama cloud models and native chat storage are known hazards. [§8, AC-27]
- **REQ-AI-12 (B — policy set by DEC-020)** Workstation prompt/output logs, caches and stored chats: runtime chat storage off; any log or cache that can contain prompt/output text is kept no longer than 7 days and cleared at each re-attestation; disabled entirely where the runtime allows; no copies to shared or synced folders; device loss is an incident. Disabling API chat storage alone does not prove absence of logs, so the attestation inventories them. [§8, DEC-020]

## 11. Source governance — staged Spec-as-Source

- **REQ-SRC-01 (B)** The authoritative input is this versioned specification set (behavior/non-goals, domain/API/data contracts, UI states, technical constraints, policy/ADRs). Its approved **generation contract** identifies behavior-bearing recipes/prompts/instructions, allowed inputs, dependency pins and permitted agent/model/profile capabilities and configuration bounds; the **run manifest** records actual selections and hashes. Human-maintained application code is never hidden inside a "specification" field. [§5]
- **REQ-SRC-02 (B)** Within demonstrated generated scope, enduring changes are authored upstream; plans/tasks are derived arrangements whose approved snapshots remain audit subjects; regenerated plan/task text is a candidate, never an automatic replacement; adopting an edit follows D-008. [§5]
- **REQ-SRC-03 (B)** A coverage inventory records demonstrated generated scope, transitional code and justified external dependencies/exclusions; each generated unit links its last proof, exact source/configuration/output and current eligibility; retired or unavailable dependencies are visible. Historical proofs and accepted deliveries are retained. [§5, AC-31, AC-33]
- **REQ-SRC-04 (B)** Before pilot use, a named representative slice demonstrates clean regeneration, an enduring repair and a portable agent/model handoff; the plan names boundaries, inputs, checks, owner and measurable exit conditions before Gate 1, plus the next bounded expansion. [§5, AC-32, AC-33]
- **REQ-SRC-05 (B)** Regeneration proof runs in an isolated workspace without the slice's old generated implementation, private chat history, undeclared agent memory, global/repository rules, skills, MCP tools, cached implementation or network retrieval (declared inference and dependency access excepted); deciding checks and expected outcomes are approved from the criteria before generation, protected from candidate-driven replacement, and independently assessed. Behavior is compared, not byte-identical output. Live code or data is never deleted for a proof. [§5, AC-32]
- **REQ-SRC-06 (B) Generation manifest (P format):** source/package/policy/ADR hashes; task/scope; allowed inputs/assets; dependency and toolchain versions; recipe/command; environment references; actual agent/model/settings when observable; output commit/hashes; criterion-linked results; unknown metadata disclosed. Recipes express inputs and capabilities without mandating a proprietary agent. [§5]
- **REQ-SRC-07 (B) Initial creation sequence:** (1) accept baseline, prepare design and bounded tasks, record actual Gate 1 and peer review outside SDD with true provenance; (2) build and verify the complete first GUI externally with isolated data; (3) record exact-delivery acceptance, complete the slice proof and other pre-live requirements before live use; (4) load this product's seed, decisions, tasks and evidenced approvals once, preserving original actors/times; (5) verify content, relationships, attachments and provenance through the GUI before SDD becomes authoritative, with safe idempotent retry; (6) manage a real subsequent SDD change in the stable pilot. [§5 numbered steps, AC-19, AC-20]

## 12. Operations requirements (detail in plan PLAN-02)

- **REQ-OPS-01 (B)** Recoverable incidents lose at most one hour of saved changes; a usable GUI (sign-in, permissions, records, attachments, relationships, decision history) is restored within four elapsed hours of detection; a named operator evidences detection time, recovery point, completion and functional checks before live use. [D-025, AC-21]
- **REQ-OPS-02 (B)** Stable accepted pilot and isolated previews with test data; application and schema changes controlled together; frontend-only revert proves nothing. Deployment is authorized separately from acceptance. [D-017, AC-20, AC-30]
- **REQ-OPS-03 (B)** Regeneration does not replace backup and recovery of accepted artifacts and operational state; incident evidence entered later keeps its true origin. [§5, §8]

### Security baseline (added by SPEC v0.4; detail in plan ADR-008; policy C-38)

These requirements refine the baseline's protection of an authenticated, internet-accessible application (D-003, D-015) whose identity, membership and role are checked on every protected retrieval and state change, including direct requests (§3, AC-02), with least privilege named as a mitigation (§11 residual risks). The baseline states that protection in general terms; the mechanisms below are **P** refinements of those **B** outcomes, and any stated value is proposed until confirmed (§16). Source finding: REC-AUDIT-002 F-09, F-11.

- **REQ-SEC-01 (P refining B) Session cookies.** Every authentication/session cookie the application sets is `HttpOnly`, `Secure` on every origin other than `localhost`, `SameSite=Lax`, and has a bounded lifetime: a session unused for **7 days** ends and needs a new sign-in (DEC-072). A cookie's remaining lifetime never extends authority: a removed member's next protected action is still denied (§3). [D-003, D-015, baseline §3, AC-02; F-11; AC-37]
- **REQ-SEC-02 (P refining B) Security response headers.** Every HTML and API response carries a `Content-Security-Policy` that allows scripts only from the application's own origin (inline scripts only by nonce or hash), allows connections only to the application and its declared Supabase and sign-in origins, and sets `frame-ancestors 'none'`; `X-Content-Type-Options: nosniff`; `Referrer-Policy: strict-origin-when-cross-origin` or stricter; and, on every deployed origin (not `localhost`), `Strict-Transport-Security` (max-age one year — ADR-008, DEC-072). [D-003, baseline §3, AC-02; F-11; AC-38]
- **REQ-SEC-03 (P refining B) Database least privilege.** The client-facing database roles (`anon`, `authenticated`) and `PUBLIC` hold no privilege on any table, view, sequence or function beyond a declared privilege catalog, kept in the one location ADR-008 names; default privileges for new objects are revoked from `PUBLIC`, `anon` and `authenticated`; trigger and internal functions are executable by neither. A test sweeps the database system catalog and fails on any privilege outside the declared catalog, so a migration cannot add an undeclared grant. This complements §4: RLS is not the only control, and privileged paths still enforce domain authorization. [baseline §11 "least privilege", §3 direct requests, AC-02; F-09; PLAN-RW-001 E36; AC-39]
- **REQ-SEC-04 (P refining B) Encrypted database connections.** Every connection to a database not on `localhost` — the application, migrations, recovery exports and automated tests — uses TLS with server-certificate verification and fails rather than falling back to an unencrypted connection. In-process or `localhost` test databases are exempt. [D-003, baseline §3, §6 protected state and attachments, §8 "encrypted authenticated transport" for the remote route (consistent); F-11; AC-40]

## 13. UI states (cross-cutting, B unless marked)

| Situation | Required GUI behavior |
|---|---|
| AI unavailable, paused, capped or device asleep | Explicit unavailable state with reason; drafts preserved; every manual action available; no silent fallback |
| Save conflict | Both versions shown; reconciliation required; no silent overwrite |
| Stale client on a decision | Decision refused with the current subject shown; no substitution of changed content |
| Missing attribution | Gate action blocked with the unresolved declaration identified |
| GOD override recorded | Badge `<decision> — <rule> overridden by GOD <holder> (<time>)` on revision, package, delivery and project home; rationale one click away; count on project home |
| Superseded scope / mismatched evidence | "Out of date" label; history intact; reconciled resubmission path shown |
| Adapter unavailable/incompatible | Reason and version range; only dependent actions disabled |
| Export | Scope, completeness and missing objects listed; warning that external copies cannot be recalled |
| Recovery in progress | Read-only or unavailable state disclosed; no reconstructed approvals |
| Target vs accepted vs deployed | Three views shown separately with reconciliation prompts for overlaps (P layout) |

- **REQ-UI-01 (P)** Every input, select and textarea in the GUI has a programmatic label (a visible label element or an accessible name); every status, error or result message an action produces is announced through a live region (role status or alert); after an action that refreshes the screen, focus returns to the control that triggered it, or, when that control is no longer on the screen, to the message announcing the result (DEC-146). The first wave does not claim conformance to WCAG 2.2 AA (added by SPEC v0.5 under DEC-121, REC-AUDIT-004 F-058; not in the accepted baseline, which states no accessibility outcome). [DEC-121, AC-45]

## 14. Technical constraints (verified 2026-09-30; sources in plan §evidence)

- Vercel Functions: 300 s default and 800 s maximum duration on Pro; 4.5 MB request/response body limit → direct-to-storage uploads; short bounded requests rather than waiting on sleeping devices.
- Supabase: RLS protects exposed tables but privileged keys bypass it; database backups exclude Storage object bytes; Storage has no versioning and deleted objects are unrecoverable; restore makes the project inaccessible; restore-to-new-project copies the database only.
- Realtime channel authorization is cached for a connection's life → a notification can never be the authorization or job record.
- LM Studio: API tokens off by default; LM Link serves localhost requests remotely; native chat API stores by default (`store: true`); per-request `integrations`; JIT auto-unload after 60 min idle. Ollama: unauthenticated local API bound to `127.0.0.1:11434`; cloud models runnable through the same endpoint; default context 4096; keep-alive 5 min.

## 15. Acceptance criteria (identifiers preserved; deciding tests in plan §verification)

| AC | Scenario (condensed; the accepted baseline text governs) | Trace |
|---|---|---|
| AC-01 | Two admitted members complete the whole GUI loop; new session shows persistent records; coding/testing external | REQ-SCOPE-01, J-01–J-05 |
| AC-02 | Unadmitted Google user and other project's member cannot read/mutate protected records or attachments via GUI or direct requests; authorized Google sign-in works. Organization policy (including the spend cap) and the inference profile catalog are protected records: an authenticated user who is not admitted reads none of them through the GUI or a direct request (added by SPEC v0.5 under DEC-144, REC-AUDIT-004 F-035; refinement of baseline §3 protected records) | REQ-ACC-01, §2 matrix |
| AC-03 | S admits/appoints; A manages only admitted members of own project; ordinary members cannot; removal changes future access without rewriting attribution | REQ-J01-02, REQ-ACC-02 |
| AC-04 | One question at a time; answers/assumptions preserved; applying a suggestion changes only a draft | REQ-J02-01, REQ-J02-02 |
| AC-05 | Inspected AI requests contain only current work and selected authorized references | REQ-AI-06 |
| AC-06 | Recorded evaluations per enabled profile against thresholds fixed before runs; default selected; no personal API account | REQ-AI-03, REQ-AI-04 |
| AC-07 | Cap exhaustion, concurrency and retries cannot exceed allowance; outage preserves work and manual workflows | REQ-AI-07 |
| AC-08 | Stale draft save cannot overwrite; both contributions recoverable; repeated with a stale AI proposal | REQ-J02-04 |
| AC-09 | Only the designated approver approves an exact package; actor, time and immutable subject recorded; a readiness condition may be stood in for only by a recorded GOD override | §6 Gate 1, REQ-J05-04 |
| AC-10 | U-06 A own-contribution review at Gate 1 and Gate 2 incl. AI-assisted content, or a recorded GOD override (REQ-J05-04); missing attribution blocks; mere upload does not trigger; agent identity is not attribution | REQ-J05-03, REQ-J05-04, C-09, C-11 |
| AC-11 | One-word edit creates an unapproved revision preserving the old approval; comment/progress does not revise scope | REQ-J06-01, C-13 |
| AC-12 | Export content and revision IDs match the approved package; editing the export cannot change the official record | REQ-J04-01, REQ-EXP-02 |
| AC-13 | Drafting a replacement leaves current authorization effective; approver can pause/resume; no claim over external execution | REQ-J06-01, §5 Authorization |
| AC-14 | Replacement approval prevents new acceptance of old-only submission; reconciled work evaluated normally; history visible | REQ-J06-01, §6 Gate 2 |
| AC-15 | Result form records exact references, contribution/operator declarations separately from submitter/tool, per-criterion evidence, protected attachments; contradictory declarations block; submission neither modifies nor accepts | REQ-J05-01, §7 |
| AC-16 | Missing evidence, wrong version, unsatisfied criterion or unresolved blocking finding each prevents acceptance; no exception path other than a recorded GOD override displayed with the acceptance | REQ-J05-02, REQ-J05-04, C-12 |
| AC-17 | Only an explicit approver decision accepts; changed code inherits nothing; progress or green results cannot auto-accept | REQ-J05-03, C-15 |
| AC-18 | Races between acceptance, replacement approval and reassignment resolve by authority/revision at decision time; retries manufacture nothing | §6 contract, C-14 |
| AC-19 | Loader and provenance rules demonstrated with isolated records before release acceptance; actual seed loaded once and verified in GUI before handover; drafts and unevidenced verdicts cannot become approved | REQ-SRC-07 (4)(5) |
| AC-20 | Isolated pilot/preview arrangement demonstrated with test records; after handover a real SDD change is managed with separate candidate testing; acceptance distinct from deployment | REQ-J07-01, REQ-OPS-02 |
| AC-21 | Recovery drill: ≤1 h loss, ≤4 h to usable GUI; sign-in, permissions, records, attachments and decision history checked | REQ-OPS-01 |
| AC-22 | With both toolkits disabled, complete native loop incl. policy references, traceability, archives and manual work during AI outage | REQ-ADP-01 |
| AC-23 | Archive and task bundle retain IDs, content, decisions/history, findings, evidence bytes and explicit missing objects; readable without toolkit/model; trusted recovery rejects forged authority | REQ-EXP-02–05 |
| AC-24 | Independent toggles; four combinations; missing/incompatible tools and disablement preserve core work; late operations cannot mutate | REQ-ADP-02, REQ-ADP-04 |
| AC-25 | Tested projections preserve semantics, expose losses; native converge/sync/archive cannot change approvals, scope or acceptance | REQ-ADP-05 |
| AC-26 | Start with one agent, continue with another (Cursor/Claude Code where available); code/patch, IDs, findings, approvals and evidence preserved; generic files work without wrappers | REQ-HND-01–03 |
| AC-27 | Two evaluated inference backends via GUI; LM Studio and Ollama workstation routes validated for pairing, isolation, routing/assurance, context, tokens/listener exposure, storage/tool controls, capabilities, costs, policy; unknown routing cannot keep a local-only claim; switching preserves state; sleep/disconnect leaves manual work usable | REQ-AI-05, REQ-AI-08–11 |
| AC-28 | Unknown versions/fields, conflicts and interrupted migrations fail safely; pinned configurations remain usable or degrade to native; approved subjects survive migration unchanged | REQ-ADP-06 |
| AC-29 | Trace policy/ADR and criterion through task, check, run and exact delivery; missing coverage, stale commit, out-of-scope work or blocking findings cannot satisfy acceptance; lesson captured as a proposal. A run matches a version's commit when both are equal after trimming and lower-casing, or, when both are hexadecimal of 7 to 64 characters (digits only included), when one is a prefix of the other; a named run equals the commit after trimming and lower-casing; a run's output commit holds only printable ASCII and plain spaces after trimming. The trace counts the same runs as Gate 2, and runs it does not count stay visible in it as not counted, but an uncounted run appears there only when its commit matches the delivered one. Residual: a non-hex reference spelled two ways, such as a tag and its commit id, does not match (added by SPEC v0.5 under DEC-132, DEC-133, DEC-135, DEC-138 and DEC-139; refinement of baseline §4 Gate 2 scope) | §4, REQ-SRC-03 |
| AC-30 | Intent, toolkit archive and deployment cannot manufacture accepted capability; target/accepted/deployed shown separately; overlaps reconciled. A deployed release is recorded only by S as a current project member and may include only Gate 2-accepted submissions; an approver or member who is not S, and S without current membership, are refused, including via direct requests; Gate 2 stays with A; recording a release is not deploying (DEC-062; PRG-138 readings, SPEC v0.4) | REQ-J07-01, REQ-ACC-06, C-15 |
| AC-31 | GUI identifies governing inputs, generated/transitional/excluded boundaries, rationale and provenance from the first GUI; proof slice has a bounded plan and criteria before implementation | REQ-SRC-03, REQ-SRC-04 |
| AC-32 | Clean isolated regeneration of the approved slice with declared inputs and pre-reviewed independent deciding checks; exact-delivery acceptance recorded | REQ-SRC-05, REQ-SRC-06 |
| AC-33 | Repair and agent/model handoff survive regeneration; patches and mismatched proofs rejected; coverage limits exposed without deleting history; expansion repeats proof | REQ-SRC-02, REQ-SRC-03 |
| AC-34 | Every GOD override is visible on the revision, package, delivery and project home with actor, time, rule, subject digest and rationale; none is silent; the count is shown (added by SPEC v0.2 under D-026; not in baseline §9) | REQ-J05-04, C-32 |
| AC-35 | An override cannot be recorded by a non-holder, by an AI or service identity, against a mismatched subject digest, or for an integrity rule; revocation never rewrites recorded overrides (added by SPEC v0.2 under D-026) | REQ-ACC-05, REQ-J05-04, C-32 |
| AC-36 | After sign-in the resume view lists exactly the REQ-J01-04 items for that user, each linking to its record; items from projects where the user is not a current member never appear, including via direct requests; using the view changes nothing (added by SPEC v0.3 under DEC-054; P, not in baseline §9) | REQ-J01-04, C-07 |
| AC-37 | Every authentication/session cookie the application sets is `HttpOnly`, `Secure` on every non-`localhost` origin and `SameSite=Lax`; a session unused for 7 days (DEC-072) is refused and requires a new sign-in; a removed member holding a live cookie is denied on the next protected request. Tested by inspecting `Set-Cookie` on sign-in and refresh and by an expired-session request (added by SPEC v0.4 under F-11; refinement of D-003, baseline §3 and AC-02; not in baseline §9) | REQ-SEC-01, REQ-ACC-01, C-38 |
| AC-38 | Every HTML and API response, including error and redirect responses, carries the REQ-SEC-02 headers: CSP with scripts from the own origin only (inline by nonce or hash), declared connection origins and `frame-ancestors 'none'`; `X-Content-Type-Options: nosniff`; `Referrer-Policy` `strict-origin-when-cross-origin` or stricter; `Strict-Transport-Security` on every deployed origin. Tested per route class (added by SPEC v0.4 under F-11; refinement of D-003, baseline §3 and AC-02; not in baseline §9) | REQ-SEC-02, C-38 |
| AC-39 | A catalog sweep test lists every privilege `PUBLIC`, `anon` and `authenticated` hold on tables, views, sequences and functions, and every default privilege, and fails on any entry not in the declared catalog; a seeded undeclared grant (including execute on a trigger function) makes it fail; it runs in CI on every schema change (added by SPEC v0.4 under F-09 and PLAN-RW-001 E36; refinement of baseline §11 "least privilege", §3 and AC-02; not in baseline §9) | REQ-SEC-03, §4, C-38 |
| AC-40 | Connections to any database not on `localhost` — application, migrations, recovery exports and automated tests — negotiate TLS with server-certificate verification; a test against a non-`localhost` target with TLS disabled or an unverifiable certificate fails to connect instead of falling back (added by SPEC v0.4 under F-11; refinement of D-003, baseline §3 and §6 protected state; not in baseline §9) | REQ-SEC-04, C-38 |
| AC-41 | Criterion assessments on submitted evidence are recorded only by the project's current evidence reviewer: an attempt by a declared contributor, the submitter of that delivery, the approver, another member or a non-member is refused via GUI and direct requests; any current member can raise a finding; only the approver or the raiser can resolve it; assessments stay attributed and versioned (added by SPEC v0.4 under DEC-068, resolving spec-debt-DEC-068; not in baseline §9) | REQ-ACC-07, REQ-J05-02, §6 assess, DEC-067 |
| AC-42 | A Gate 2 acceptance of a delivery that changes any unit the coverage inventory lists as demonstrated generated scope is refused unless a generation manifest and regeneration/check evidence for the exact delivered output, matching the approved source/generation contract with independently assessed checks, are attached (a code-only patch or a proof for another configuration/output does not qualify); for a delivery that changes no such unit, the Gate 2 decision records generated scope as not applicable together with the coverage-inventory version it was checked against; a Gate 2 decision silent on generated scope cannot be recorded. Only exception: a GOD override for this condition as §6 already allows (REQ-J05-04). This is the "generated-scope proof when applicable" condition of T-GUI04-03 (added by SPEC v0.4 under F-08; restates baseline §4 Gate 2 generated-scope paragraph; not a separate baseline §9 criterion) | §6 Gate 2, REQ-SRC-02, REQ-SRC-03, AC-32, AC-33 |
| AC-44 | An AI result that drops a field of its source draft, changes a field's JSON type, or adds a field outside the nine discovery fields is refused with reason invalid_output and stores no proposal, while a conforming result is stored; a member's request to file a proposal, question or assumption with source AI is refused (422) and stores nothing (added by SPEC v0.5 under DEC-093, DEC-094 and DEC-095, resolving spec-debt-DEC-093 and spec-debt-DEC-094; the shape rule refines baseline §8 neutral-response validation, the source rule rests on DEC-094 and DEC-095 only; not a separate baseline §9 criterion) | REQ-AI-02, §6 inference row |
| AC-45 | An automated accessibility scan run by the Playwright smoke on every screenshot state reports no control without a label or accessible name and no status message outside a live region; after each refreshing action the smoke exercises, the focused element is the triggering control or, when that control is gone, the message announcing the result, and a seeded case that leaves focus on the page body fails; the report is stored with its SHA-256 (added by SPEC v0.5 under DEC-121 and DEC-146, REC-AUDIT-004 F-058; not in baseline §9) | REQ-UI-01 |
| AC-46 | An issued pairing code is 20 hexadecimal characters and redeems when entered grouped or lower-cased; a malformed value is refused without a lookup and not counted; a used code and a code past its 10 minutes are refused; wrong guesses, including guesses aimed at the code's own prefix, neither invalidate, expire nor block a valid code; past 1000 wrong guesses in a rolling 10 minutes a wrong guess is answered locked with a retry-after time while a valid code still redeems (added by SPEC v0.5 under DEC-121, REC-AUDIT-004 F-034; refinement of baseline §8 workstation pairing; not a separate baseline §9 criterion) | REQ-AI-08 |

## 16. Open inputs (U) referenced by this specification

Resolved since the first draft (see `sdd/records/decisions.md`): roster — approver Stephen Cheng, reviewer Demo (DEC-013); recovery interpretation P02-1 (DEC-011); regions P02-3 (DEC-014); new Supabase project P02-7 (DEC-016, DEC-022); spend P02-4 (DEC-017, PITR line withdrawn by DEC-027); operators and cadence P02-5 (DEC-018); PITR permanently off with 30-minute exports P02-8 (DEC-027); candidate set P03-1 (DEC-031); assurance tier P03-3 (DEC-019); workstation logs P03-4 (DEC-020); cap and budget P03-5 (DEC-021); specification language English (DEC-030); regeneration slice and exit conditions (architecture §8, approved at Gate 1, DEC-039); GOD role (DEC-044, DEC-045, Gate 1 DEC-051); legacy branch disposition (DEC-053); custodian remains Stephen by default (DEC-003) — a delegate would be a new entry.

Still open: evaluation threshold values (P03-2); default profile (P03-6); re-evaluation cadence (P03-7); export runner selection (T-PLAN02-06). These are as of this revision; afterwards the progress log's open items and the standing register are authoritative.

Resolved for SPEC v0.4: release authority (DEC-062, with the PRG-138 readings) → REQ-ACC-06, REQ-J07-01, AC-30; evidence reviewer Demo (DEC-067) and assessor roles (DEC-068) → REQ-ACC-07, AC-41.

Decided for SPEC v0.4: session idle bound for AC-37 — 7 days; HSTS max-age for AC-38 — one year (ADR-008) (both DEC-072). Decided for SPEC v0.4: a project's evidence-reviewer designation is recorded by S, like approver appointment (DEC-073).

Baseline question (not specified): **AC-43 is not allocated in this revision.** The manifest reserved it for a change-type classification of revision requests (bug / gap / change). The accepted baseline names a "change triage" step (§4 flow) and a change-case table with different treatments (§4), but defines no revision-request record and no GUI classification of one, and treats the seminar's triage arrangements as team proposals rather than mandatory controls (§12, S06–S08). Classification therefore stays a process rule (constitution C-33) until a baseline revision adds it.

## 17. Traceability summary

| Baseline source | Specification sections |
|---|---|
| §1 purpose/destination; D-001–D-002 | §1 |
| §3 people/permissions; D-005, D-013–D-015; U-04, U-06 | §2, §3 J-01 |
| §4 lifecycle/gates/change; D-006–D-009, D-012, D-024 | §5, §6, §15 |
| §5 Spec-as-Source; U-05 | §11 |
| §6 architecture/portability | §4, §7, §8 |
| §7 optional toolkits; U-01/U-02 | §9 |
| §8 agents/providers/operations; D-019–D-023, D-025, U-03 | §10, §12, §14 |
| §9 criteria AC-01–33 | §15 |
| §10 readiness inputs | §16 |
| §3 GOD role; D-026 (baseline v0.2) | §2 G, matrix; REQ-ACC-05; REQ-J05-04; §6; §13; AC-09/10/16, AC-34–35 |
| J-01, J-04; AC-01 persistence (resume view, SPEC v0.3) | REQ-J01-04; AC-36 |
| §4 "separately authorized release", J-07, D-017; DEC-062, PRG-138 (SPEC v0.4) | §2 S, matrix; REQ-ACC-06; REQ-J07-01; §6 release row; AC-30 |
| §4 Gate 2 ("humans assess external evidence"), J-05; DEC-067, DEC-068 (SPEC v0.4) | §2 E, matrix; REQ-ACC-07; REQ-J05-02; §4 People and policy; §6 assess row; AC-41 |
| §4 Gate 2 generated-scope paragraph; T-GUI04-03; REC-AUDIT-002 F-08 (SPEC v0.4) | §6 Gate 2 row; AC-42 |
| §8 neutral response and workstation pairing; §4 Gate 2 scope and delivery states; §3 protected records; DEC-093 to DEC-095, DEC-121, DEC-127, DEC-128, DEC-132 to DEC-140, DEC-144; REC-AUDIT-004 F-034, F-035, F-051 (SPEC v0.5) | §5 Delivery row; §6 submit, Gate 2 and inference rows; §7 bind; REQ-AI-02, REQ-AI-07, REQ-AI-08; AC-02, AC-29; AC-44, AC-46 |
| Not in the accepted baseline: DEC-121, REC-AUDIT-004 F-058 (SPEC v0.5) | REQ-UI-01; AC-45 |
| D-003, D-015, §3 current checks and direct requests, §6 protected state, §11 "least privilege"; REC-AUDIT-002 F-09, F-11; PLAN-RW-001 E36 (SPEC v0.4) | §12 Security baseline (REQ-SEC-01…04); AC-37–40 |
