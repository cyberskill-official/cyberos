---
id: BASELINE-SDD-001
version: 0.4
status: accepted
acceptance_scope: detailed-engineering-planning
owner: Stephen Cheng
prepared: 2026-11-19
reviewed: 2026-11-19 (Stephen Cheng, the draft and its answers)
accepted_by: Stephen Cheng
acceptance_recorded_at: 2026-11-19T05:52:09Z
derives_from: v0.3 (docs/product/baseline-v0.3.md, sha256 aef1219ae3754f4b5645af981777220399b8783140db2fc0473ebd64c3ad53da, tag baseline-v0.3-accepted)
revision_scope: DEC-284, DEC-287, DEC-288 — member-supplied AI keys and the macOS and iOS application shells, D-036 and D-037 (docs/product/baseline-v0.4-draft.md; inputs U-20 to U-22 answered by Stephen 2026-11-19)
accepted_subject_sha256: 1649ec0edfcd48a824e30d352bc5bf20560de776a72cb5265a9eedb93f977f52
accepted_subject_bytes: 146840
---

# Product Baseline v0.4 — acceptance record

**Accepted by Stephen Cheng for detailed engineering planning** — verdict as written: “chấp nhận baseline v0.4”, answering the question that named subject SHA-256 1649ec0edfcd48a824e30d352bc5bf20560de776a72cb5265a9eedb93f977f52 (DEC-289). Recorded at 2026-11-19T05:52:09Z. This revision changes v0.3 only by the additive deltas of `docs/product/baseline-v0.4-draft.md`; no sentence of v0.3 is removed. Where v0.3 and v0.4 differ, v0.4 governs.

Acceptance of v0.4 is not Gate 1, not adoption of a constitution revision, and not authorization to implement, provision, spend, release, push or deploy.

## Frozen subject

<!-- BEGIN ACCEPTED SUBJECT: BASELINE-SDD-001 v0.4 -->
---
id: BASELINE-SDD-001
version: 0.4
status: pending-acceptance
derives_from: v0.3 accepted subject sha256 aef1219ae3754f4b5645af981777220399b8783140db2fc0473ebd64c3ad53da; v0.2 accepted subject sha256 2618e24b4ab7f2b22520f403989afb3c1e3523442968669826af587f264747ba (v0.1 accepted subject sha256 7f0bba0f2b4123ca121cb978633d586a02cfef64f5c82c737a0fe49ee743681e)
revision_scope: D-026 GOD role with recorded override of process rules (OPS-PROP-001, DEC-044, DEC-045); v0.3: D-027 to D-035 self-hosted distribution of SDD 1.0 (DEC-157; docs/product/baseline-v0.3-draft.md); v0.4: D-036 and D-037, member-supplied AI keys and the macOS and iOS application shells (DEC-284, DEC-287, DEC-288; docs/product/baseline-v0.4-draft.md)
owner: Stephen Cheng
prepared: 2026-09-30
reviewed: 2026-09-30
task: TASK-SDD-001
---

# CyberOS Product Baseline v0.4

**Revision v0.2 (2026-10-02).** Identical to accepted v0.1 except the additive changes proposed in OPS-PROP-001 §1 and decided in DEC-044/DEC-045: new role GOD (§3), new decision D-026 (§2), and "except by a recorded GOD override (D-026)" clauses appended to D-009, the U-04 paragraph, the Gate 1 and Gate 2 paragraphs, AC-16 and U-06 A. No sentence of v0.1 is removed.

**Revision v0.3 (2026-10-20).** Identical to accepted v0.2 except the additive distribution deltas drafted in `docs/product/baseline-v0.3-draft.md` under DEC-157, with Stephen's answers of 2026-10-20 to the open inputs ("On 3 (the baseline): A": every recommendation accepted; U-11, licence terms, stays open with him): new decisions D-027 to D-035 (§2); self-hosted qualifying clauses appended to D-002, D-003, D-013, D-014, D-015, D-018, D-019, D-020, D-022, D-023, D-025, D-026 and U-04 (§2) and a self-hosted paragraph in §3; a new subsection "Self-hosted distribution of SDD 1.0" (§6); criteria AC-DIST-01 to AC-DIST-09 (§9); inputs U-07 to U-19 with their answers (§10); risks R-10 to R-17 (§11). No sentence of v0.2 is removed. No licence term is stated or implied (U-11).

**Revision v0.4 (2026-11-19).** Identical to accepted v0.3 except the additive deltas drafted in `docs/product/baseline-v0.4-draft.md` under DEC-284, DEC-287 and DEC-288: new decisions D-036 and D-037 (§2); qualifying clauses appended to D-001, D-019, D-022 and D-023; a new subsection in §6; one sentence appended to the exclusions of §8; two entries added to the non-goals of 1.0; criteria AC-KEY-01 to AC-KEY-04 and AC-APP-01 to AC-APP-03 (§9); inputs U-20 to U-22 with their answers (§10); risks R-18 to R-21 (§11). No sentence of v0.3 is removed.

**Pending approval.** This is the single working proposal for CyberOS and its first module, SDD. It combines the seed specification, lifecycle, delivery scope, decisions, architecture contracts and critical review. Individual user choices are recorded below; they do not accept the entire baseline or authorize implementation, spending, provisioning, push, merge or deployment.

This document stays at **v0.1** during the current discovery. Earlier split proposals, reviews and downloaded research copies have been consolidated here at the user's request. Source links and research pins are retained in §12. There is no application implementation or verified runtime capability yet.

## 1. Purpose, target and decision status

CyberOS is CyberSkill's brand-new internal working platform. No prior CyberOS functionality, data, runtime, permissions or workflow conventions carry forward as requirements. SDD—Spec-Driven Development—is its first module and the means of managing its own subsequent development: building the builder.

The first usable increment is a shared, authenticated browser application for Stephen and a small named pilot team. Its GUI supports persistent discovery, specifications, questions, plans, tasks, human approval, external-work progress, submitted evidence, reviews and delivery acceptance. A static demonstration, source editor or CLI-only milestone does not meet that outcome. Coding, generation and test execution remain external.

The destination for **both SDD and CyberOS is Spec-as-Truth / Spec-as-Source**: specifications govern intended behavior and implementation becomes a regenerable derivative. The user selected staged adoption: specifications govern all work from the first GUI; a defined slice demonstrates regeneration before pilot use; later coverage expands through explicit milestones while transitional code remains tracked. The whole product must not be described as Spec-as-Source before that coverage is demonstrated. Specification authority does not itself prove implementation correctness.

For reporting, distinguish specification authority (all work) from demonstrated regeneration (identified inventory units and configurations). An old successful proof remains historical evidence; it cannot certify a changed candidate or an unavailable generation route.

The user also selected a **native SDD core with independently optional Spec Kit and OpenSpec export/diagnostic adapters**, both disabled by default, included in the first increment. Manual GUI reconciliation and result submission remain; bidirectional artifact/result ingestion is not included.

Requirements below have different origins:

- **H — Historical choices:** D-001–D-025, summarized in §2. They record discovery choices, not acceptance of this baseline.
- **U — Current user direction/selections:** GUI-first new product, agent/provider independence, optional toolkit scope and staged Spec-as-Source adoption.
- **R — Reference-supported principles:** policy, clarification, maintained specifications, bounded work, traceability, verification and learning. The seminar is instructional material, not a conformance standard.
- **P — Reviewer proposals:** the detailed artifact/adapter contracts and additional validation mechanics. They remain proposed even where they implement a selected direction. Administrative authority was selected separately at U-04.

U-04 is resolved: Stephen retains organization policy, budgets and the approved service/toolkit catalog; project approvers manage their project settings and complete exports within those limits. U-03 is also resolved: use individual workstations initially, including LM Studio and Ollama; a shared CyberSkill-managed host is future direction, not first-increment infrastructure. Concrete versions, connectivity mechanics, support ownership and costs remain engineering/setup inputs in §10. No unanswered question or recommendation is treated as a decision. Baseline acceptance confirms selected product requirements/lifecycle/scope; detailed engineering planning and applicable review still precede Gate 1.

The external reviews have been reconciled in §11. Their advisory verdict on the pre-amendment proposal was **AMEND_FIRST**; those reports remain unchanged. The user has now selected contribution-based review at U-06. The consolidated v0.1 proposal still requires explicit baseline acceptance; this selection does not approve the whole baseline or authorize implementation.

### Structure after baseline acceptance

After explicit acceptance of v0.1, preserve the accepted content and human verdict, then organize the implementation work according to the SDD lifecycle: **Constitution → Specification → Plan → Tasks → Gate 1 → Implement → Verify → Gate 2**. Constitution/policy defines governing constraints; the specification defines required behavior and criteria; the engineering plan defines the approach; bounded tasks link that approach to checks and evidence. Implementation/generation and verification remain external, with evidence and human decisions recorded against exact subjects. Documentation and lessons remain part of the lifecycle described in §4.

The acceptance record must identify the human, time, explicit verdict and exact proposal hash. Preserve those exact bytes before subsequently editing accepted content. Before the first Gate 1, establish durable, access-controlled custody for that record and the external gate/review/evidence records later loaded under D-018; record the handover verification itself. A temporary recovery copy or an untracked working file is not the custody mechanism. The engineering plan proposes its location and backup; no commit, new decision-log file or external storage action is authorized by this wording.

This is an execution structure, not permission to produce another collection of overlapping proposal files. Keep this single v0.1 proposal during discovery. After acceptance, create only the distinct working artifacts needed for the approved workflow, maintain one authoritative location for each, and link them through stable identifiers. Engineering planning determines the minimal physical layout without assuming a Spec Kit or OpenSpec directory structure. Baseline acceptance permits the next planning stage; actual Gate 1 is still required before implementation, and production changes, spending and deployment need their own applicable authorization.

## 2. Decision record

The table preserves identifiers, selections and material trade-offs without duplicating the specification. Later explicit direction qualifies earlier choices as shown.

| ID | Recorded choice | Boundary or trade-off |
|---|---|---|
| D-001 | GUI for real persistent specifications, questions, plans, task tracking, external results, reviews and acceptance | Earlier usability through manual handoffs; no embedded coding agent/test runner or GUI execution launch The macOS and iOS applications of D-037 are shells that show this same GUI; they add no second implementation and no offline copy. |
| D-002 | Stephen and a small named pilot team | Shared work and attributable decisions; actual roster remains unset. In a self-hosted installation (D-027), 'Stephen' means that installation's organization owner (S). In CyberSkill's own installation S remains Stephen. |
| D-003 | Authenticated internet-accessible application; Vercel + Supabase | Shared access requires connectivity; no framework, region, service plan or provisioning authorization implied. A self-hosted installation runs on the customer's own accounts: its own Supabase Cloud project and Vercel project in 1.0 (D-027, U-07 A). No CyberSkill region, plan or project applies to it. |
| D-004 | AI-guided discovery from the first GUI, one clarification question at a time | Editable proposals and visible assumptions; human review required; adds integration cost |
| D-005 | One designated approver per project, appointed/replaced by Stephen | Delegated accountability; membership alone grants no approval authority |
| D-006 | Another project member reviews the approver's own authored spec/plan or implemented delivery | Approver retains the verdict; review availability can delay a decision. U-06 defines accountable human contribution, including AI-assisted work |
| D-007 | Two human gates: combined spec/plan/task approval, then exact-delivery acceptance | Planning precedes approval; fewer pauses, but rejected plans may waste effort |
| D-008 | Every edit to approved specification, plan or task scope creates a revision and renews approval | Includes typo corrections; progress/comments/results alone do not revise scope |
| D-009 | All required criteria satisfied with exact-version evidence and no blocking findings | No waivers except a recorded GOD override (D-026); human judgment required; a submitted report is not independently certified by SDD |
| D-010 | SDD/Supabase holds authoritative specifications/plans; identified exports serve external tools | Copies can become stale; Git may retain code. In the Spec-as-Source destination, plans/tasks are derived and their approved snapshots retained |
| D-011 | Copy/download work packages; return results through a human-operated GUI form | Manual effort; general structured result import excluded |
| D-012 | Continue under the current approval while a replacement is drafted unless approver pauses | Rework possible; unapproved drafts cannot govern work; SDD cannot physically stop an external tool |
| D-013 | Explicit project membership for viewing/contributing, including reviewers | Pilot admission does not grant project access; membership administration adds work. In a self-hosted installation (D-027), 'Stephen' means that installation's organization owner (S). In CyberSkill's own installation S remains Stephen. |
| D-014 | Stephen admits users and appoints approvers; approvers manage already-admitted project members | Approvers cannot admit new pilot users; U-04 adds project settings/export authority within Stephen’s organization limits. In a self-hosted installation (D-027), 'Stephen' means that installation's organization owner (S). In CyberSkill's own installation S remains Stephen. |
| D-015 | Google work-account sign-in through Supabase Auth | Authentication is separate from admission/membership; account/domain configuration remains unset. In a self-hosted installation, the sign-in domain and provider configuration are that installation's own values; 1.0 supports Google work accounts only (D-029, U-10 A). |
| D-016 | Detect stale saves, preserve both contributions and require reconciliation, including AI suggestions | No silent overwrite; no editing locks/live coediting; manual reconciliation effort |
| D-017 | Last accepted stable pilot plus separate previews with isolated test data | Additional operating effort/cost; no zero-downtime guarantee; acceptance is separate from deployment |
| D-018 | Load this product's accepted seed and actual initial records once; verify provenance/content in GUI before authority handover | Finite initial external workflow; no fabricated approvals or repeat approvals merely for transfer. A self-hosted installation starts empty. Loading an earlier record set is out of 1.0 (U-18 A). |
| D-019 | CyberSkill controls AI policy, approved profiles and centrally funded service budgets; personal paid-provider API accounts are not required | Originally one service/account. Later independence and U-03 allow user-operated local runtimes; local pairing/runtime tokens are distinct from personal paid-provider credentials. In a self-hosted installation, the installation's S holds AI policy, the approved profile catalog, the budget and provider accounts. Provider evaluation is that organization's responsibility; CyberSkill may publish guidance listing evaluated profiles, as documentation only (U-16 B). A member may supply their own provider key for a profile S has approved, where S allows it for that profile (D-036); it is never required. |
| D-020 | Recorded provider/model evaluation before pilot AI, originally selecting one provider/model | Later direction requires interchangeable eligible profiles and an evaluated default. No model selected; paid evaluation needs a separate budget. In a self-hosted installation, the installation's S holds AI policy, the approved profile catalog, the budget and provider accounts. Provider evaluation is that organization's responsibility; CyberSkill may publish guidance listing evaluated profiles, as documentation only (U-16 B). |
| D-021 | Current conversation/specification/plan plus explicitly selected authorized current-project references | No automatic cross-project retrieval or unselected attachments; selected content cannot confer authority |
| D-022 | No provider training on CyberSkill inputs/outputs; ordinary retention ≤30 days | Actual configuration must be checked; legal/abuse exceptions disclosed and assessed; not a deletion rule for SDD history. In a self-hosted installation, the installation's S holds AI policy, the approved profile catalog, the budget and provider accounts. Provider evaluation is that organization's responsibility; CyberSkill may publish guidance listing evaluated profiles, as documentation only (U-16 B). With a member-supplied key (D-036) the provider account is the member's, so S cannot check its training and retention settings; S's recorded decision to allow member keys for a profile accepts that. |
| D-023 | Shared monthly spending cap, including concurrency/retries; manual GUI during AI pause/outage | Stephen supplies cap/currency/reset inputs and separately authorizes evaluation spend; external tool billing is not automatically controlled. In a self-hosted installation, the installation's S holds AI policy, the approved profile catalog, the budget and provider accounts. Provider evaluation is that organization's responsibility; CyberSkill may publish guidance listing evaluated profiles, as documentation only (U-16 B). Requests on a member-supplied key (D-036) are paid by that member, reserve nothing against the shared cap and are recorded for reporting. |
| D-024 | Reconcile unfinished work to a newly approved replacement before further acceptance | Preserve old evidence/acceptance as history; do not transfer acceptance to changed work |
| D-025 | At most one hour of lost recent changes; usable GUI within four elapsed hours of incident detection | Includes records, attachments and permissions; demonstrated recovery before live use, not a provider guarantee. In a self-hosted installation, the package provides export, restore and a drill procedure. The recovery targets are the operating organization's choice (U-15 A). |
| D-026 | GOD role with recorded override of process rules: Gate 1 approval conditions, Gate 2 evidence sufficiency, own-contribution review (D-006), per-action authorization of agents, admission/membership prerequisites | Overrides are visible decisions, never silent; integrity rules excluded; one or more holders, Stephen first; granted and revoked only by S; revocable without rewriting history. In a self-hosted installation, the first GOD holder is its first owner (D-031), and only that installation's S grants or revokes the role. No CyberSkill person holds GOD in a customer installation. |
| D-027 | SDD 1.0 is distributed as a **self-hosted package**. Each installation serves exactly **one organization** and runs on that organization's own accounts. CyberSkill operates nothing in it and holds no role in it (DEC-157 A) | No multi-tenancy and no CyberSkill-run service. Each customer carries the operating work. Hosted multi-tenant is a later revision. DEC-102 is narrowed, not superseded: self-hosted installations may run the full GUI and the kit-only read-only path stays, recorded in a decision row when v0.3 is accepted (U-17 A) |
| D-028 | A **release** is versioned and signed, and is delivered privately by grant. It contains the SDD module's web application, its ordered database migrations, the kit, an installer, the operator documentation and the licence notice. It never contains CyberOS's own records, other modules, repository history or any CyberSkill secret (DEC-103, DEC-105, DEC-157) | Same trust model as the kit (signed and pinned). The application is delivered as built output only in 1.0 (U-08 A); whether any source is available on request or in escrow is left to the licence terms (U-11, open) |
| D-029 | **Install and configuration**: a guided installer checks prerequisites and configuration, applies the migrations, verifies the result and leaves a recorded install report. Organization-specific values are always asked for and verified, with no CyberSkill defaults. Secrets stay only in the customer's own stores | The supported hosting target in 1.0 is the customer's own Supabase Cloud project and Vercel project (U-07 A). Sign-in in 1.0 is Google work accounts only, domain configured (U-10 A) |
| D-030 | **Upgrade** is customer-authorized and forward-only. It follows the guarded pattern this repository uses for staging, pilot and main: exact files, a dry run, a backup or export first, apply, then read-back checks. A failed check stops the upgrade and gives a restore path | No automatic updates and no downgrade except restore from backup. Supported versions are the latest two minor versions (U-13 B). The customer's operator performs upgrades with the installer (U-14 A) |
| D-031 | **First organization owner without SQL**: a fresh installation designates its first owner (S) through the installer's configuration and the GUI, and records it as a decision with actor and time. The step works once and closes itself | Mechanism (U-09 A): the owner's email is set in installation configuration and admitted on that person's first verified sign-in while no S exists. Relies on the identity provider's email verification |
| D-032 | **Licence**: SDD is proprietary and privately distributed, never open source. Release access and use need a grant under terms that Stephen sets (DEC-103) | Terms are not set by this baseline (U-11, open with Stephen). Enforcement is contract plus channel access only, with nothing in the application (U-12 A) |
| D-033 | **Data ownership and isolation**: all records, attachments, identities and AI traffic of an installation stay in the customer's accounts. The product sends nothing to CyberSkill. Support sees only what the customer chooses to share | No usage telemetry. Support diagnosis depends on customer-supplied output |
| D-034 | **Security baseline carried over**: the controls of ADR-008 (session cookies, security headers, verified TLS, least privilege with the catalog sweep) are requirements of every installation. The installer checks the database part after install and after every upgrade | Customer-side settings outside the package (accounts, keys, network) stay the customer's responsibility and are listed in the operator guide |
| D-035 | **Versioning and support**: SDD releases use semantic versions with release notes and are tagged only by a holder Stephen names (as DEC-112). CyberSkill's own CyberOS installation is installed and upgraded from the same releases | Support window (U-13 B): the latest two minor versions, with security fixes on both; support by email (`info@cyberskill.world`, DEC-131) in business hours; response times belong to the terms (U-11, open). CyberSkill's own environments keep their recorded authorizations (DEC-066, DEC-158, DEC-159) |
| D-036 | **Key source for AI profiles**: each approved profile draws its credential either from the organization's key, held by S, or from a member's own key for that same profile, where S allows member keys for it. A member's key serves that member's requests only. Where a member has no key, or member keys are not allowed, the organization's key is used; where neither exists, AI is unavailable and every manual workflow stays usable (DEC-288) | Member keys are off by default and never required. The profile (provider, model, settings) stays S's catalog entry with its evaluation (D-020): a key changes who pays, not what is approved. Keys are held server-side, are never shown again after saving, never exported, and are removed when the member's admission ends |
| D-037 | **Application shells**: a macOS application and an iOS application show the installation's web GUI at the address the user enters. Sign-in is the same Google work account, through the system's browser session. One build serves every installation (DEC-284, DEC-287) | No second implementation of any screen, no records kept on the device, no call to a CyberSkill host (D-033). Distribution starts with TestFlight or direct distribution to named testers; a public store listing and a native rewrite of the screens are out of 1.0 |
| U-01/U-02 | User selected native core plus both independent optional export/diagnostic adapters, default off | Interoperability now with maintenance cost; production inbound parsing remains excluded |
| U-05 | User selected staged Spec-as-Source adoption | Proof slice before pilot use, then explicit expansion milestones; transitional drift must stay visible |
| U-04 | User selected A: delegate project policy/settings and complete project exports within Stephen’s organization limits | Stephen retains organization policy, budgets and approved AI/toolkit catalog; approvers act only within their project and cannot weaken those limits. Membership and both human gates remain unchanged. In a self-hosted installation (D-027), 'Stephen' means that installation's organization owner (S). In CyberSkill's own installation S remains Stephen. |
| U-03 | User selected B now: individual workstation models, including LM Studio and Ollama; A later: shared CyberSkill-managed inference | Existing team practice informs the pilot route. Workstation availability/setup is an explicit trade-off; no shared-host purchase, migration date, exact runtime/model or implementation is authorized |
| U-06 | User selected A: human contribution-based own-work review, including AI assistance | Record humans who authored/applied relevant spec/plan content or produced, materially directed or changed implementation. Missing attribution blocks the affected gate; approver contribution requires another member's review. Mere upload/administration is not contribution; external declarations remain human-assessed evidence |

## 3. People, permissions and GUI journeys

Stephen admits pilot users, appoints/replaces project approvers and controls the shared AI budget. Administration alone does not expose project content. A designated approver must be an admitted project member. Ordinary members author, report, submit and review only within their project; reviewers also require membership. AI has no admission, permission, approval or acceptance authority.

**GOD** is an organization-level role with one or more human holders; Stephen is the initial holder. Grants and revocations are recorded decisions made only by Stephen as organization owner (S); a holder cannot grant the role to others, cannot delegate it, and it is never held by an AI, agent or service identity. GOD may bypass a *process rule* (listed in D-026) only by recording an **override**: actor, time, rule bypassed, exact subject digest, rationale. The override is an immutable decision shown wherever the bypassed evidence would have appeared. GOD cannot bypass an integrity rule: AI has no authority (D-004); decisions keep actor, time, verdict and immutable subject with coherent ordering (§4, AC-18); a missing approval is never reconstructed as fact (§4); accepted records stay in byte-exact custody (D-018). Membership stays necessary for content access, including for GOD.

Under selected U-06 A, accountable contributors are the humans who authored or applied the relevant specification/plan content, or produced, materially directed or changed the delivered implementation, including through AI agents. Record tools and the submitter separately. Uploading another member's unchanged work, comments, progress reporting or administration alone does not make someone a contributor. Missing or unresolved attribution blocks the affected gate. External contribution declarations are evidence for human assessment, not independently certified authorship.

Check current identity, membership, role, revision and prerequisites when every protected retrieval or state change executes, including direct requests and attachment access. Removal/reassignment governs subsequent actions without rewriting historical attribution or leaving an invalid active approver. Assignment controls can operate on project identifiers without exposing content. Record human actor/time, immutable decision subject and qualifying review; retries must not invent extra decisions.

| Journey | Required GUI behavior |
|---|---|
| J-01 Enter/administer | Sign in; see only assigned projects; Stephen admits/appoints, and approvers manage already-admitted members, project policy/settings and complete project exports within Stephen’s organization limits. Project creation/initial assignment cannot grant broader rights |
| J-02 Discover/write | Capture intent, questions/answers, non-goals and visible assumptions. Ask one question at a time; offer editable AI proposals. Applying a suggestion changes a draft, never approval. Show selected context. Preserve unsaved work after failures/conflicts and require reconciliation with newer saved content |
| J-03 Plan/review | Prepare one package of specification, criteria, plan and bounded tasks. Proposed additions: policy-version reference, relevant ADRs, change boundaries, verification procedures and documentation obligations. Distinguish resolved requirements, deferred scope and delegated engineering choices; expose blockers and own-contribution review |
| J-04 Hand off/track | Copy/download identified approved work and a portable checkpoint; show current authorization/pause and attributed progress. Use optional toolkit formats independently. Completion reports do not accept work; external copies cannot be recalled |
| J-05 Submit/accept | Use a form for exact package/delivery IDs, declared human contributors and agent operators, criterion-linked evidence, attachments and results. Keep submitter and tool identities separate from contribution. Record findings, resolutions and per-criterion assessments. Show mismatches, missing evidence and blocking findings; only the designated human accepts eligible exact work. Apply selected U-06 A to determine required own-contribution review |
| J-06 Revise | Every approved-content change creates a replacement draft. Current approval continues unless paused; replacement approval supersedes it for unfinished work. Preserve previous submissions/decisions without relabeling them as current evidence |
| J-07 Develop SDD using SDD | Use the stable accepted release to manage the next candidate, tested separately. Preserve authority during updates, initial import and recovery. Show target intent, accepted capability and deployed release separately |

Under selected U-04 A, Stephen controls organization policy, budgets and the approved AI/toolkit catalog. Designated project approvers manage their project’s policy, select eligible profiles/integrations and perform complete project exports within those limits. They cannot weaken organization restrictions, raise shared budgets or approve a new catalog entry. Membership remains necessary for project content access/export, including for Stephen; administrative status does not override project privacy. Ordinary members do not acquire these administrative rights. Both human gates and own-contribution review remain unchanged except by a recorded GOD override (D-026).

**Self-hosted installations (v0.3).** In a self-hosted installation (D-027), 'Stephen' means that installation's organization owner (S). In CyberSkill's own installation S remains Stephen. In a self-hosted installation, the first GOD holder is its first owner (D-031), and only that installation's S grants or revokes the role. No CyberSkill person holds GOD in a customer installation. Everything else in this section applies unchanged inside every installation (D-027).

## 4. Lifecycle, gates and change rules

A **work package revision** binds one specification set, criteria, implementation plan and bounded task scope. “Current” means the latest approved revision of that package. Keep implementation authorization, reported progress, human acceptance and deployment as separate facts.

The flow is policy reference/change triage → discovery/clarification → plan/tasks → package review → **Gate 1** → external implementation/generation/checks → delivery/evidence/documentation review → **Gate 2** → separately authorized release. Capture lessons as proposed future work or policy changes; never activate them automatically. Policy, trace and documentation mechanics are P; the two human gates are H.

| State dimension | States and meaning |
|---|---|
| Package | Draft → Ready for approval → Approved/current. Content changes return a pending subject to Draft. A replacement approval makes the older approved revision superseded; its history remains |
| Authorization | Active or Paused under current approval; only approver changes this. Paused external work may still physically run; previously submitted evidence can still be reviewed subject to acceptance rules |
| Progress | Not started / In progress / Blocked / Reported complete, with reporter/time. Reported blocking differs from paused authorization |
| Delivery | Draft submission → Submitted for review → Changes requested or Accepted. A changed delivered version needs a new identifiable submission |
| Eligibility | Out of date is an additional label for superseded scope or mismatched evidence; generated-scope candidates also expose missing/stale regeneration evidence. These labels do not delete historical acceptance |

**Gate 1 — approve for implementation:** the currently designated admitted project-member approver decides on the exact specification/plan/task package. Identify criteria, accountable human contributors and unresolved issues. Under U-06 A, approver contribution to the specification/plan, including authoring or applying AI-proposed content, requires another project member's review of that exact content. Missing or unresolved contribution attribution blocks approval. A recorded GOD override (D-026) may stand in for the other-member review or a readiness condition; the verdict still names the override. Proposed readiness checks cover policy version, clarification exit, plan/ADR consistency, bounded tasks and criterion/check coverage. A stale client cannot substitute changed content. Record the explicit verdict and immutable subject. These checks do not create extra human gates.

**Gate 2 — accept delivery:** the authorized approver explicitly accepts an exact delivery against its package's current approved revision. Every required criterion has matching evidence and a satisfied assessment; no blocking finding remains. Under U-06 A, approver contribution to the delivered implementation, including producing, materially directing or changing work through an agent, requires another project member's review of that exact delivery. Missing or unresolved human contribution attribution prevents acceptance; an approver merely submitting someone else's unchanged work does not trigger review by itself. Missing evidence, a wrong version, superseded scope, an unsatisfied criterion or unresolved blocking finding also prevents acceptance. There is no waiver route other than a recorded GOD override (D-026), which is shown with the acceptance. Toolkit status, an AI answer, an uploaded report or a green result cannot accept work.

For changed generated scope, Gate 2 additionally requires a manifest and regeneration/check evidence for the exact delivered output, matching the approved source/generation contract and independently assessed checks. A code-only patch or a proof for a different configuration/output is insufficient. SDD checks required records and consistency; humans assess external evidence, which is not automatically authenticated merely by upload. An agent identity cannot replace the accountable human attribution required by U-06 A.

Approving a replacement and superseding its predecessor must be consistent. Concurrent acceptance, reassignment and revision approval need coherent ordering: acceptance committed before a valid replacement remains historical; an old-only submission cannot be newly accepted after supersession. Approved content and material relied on by a reviewer cannot be silently overwritten. New evidence/finding resolutions remain attributable.

| Change case | Treatment |
|---|---|
| Typo or other approved-content edit | New revision and renewed Gate 1; no editorial exception |
| Comment/progress/result | Preserve approved scope; no automatic reopening |
| Correct-spec defect | Repair within genuinely unchanged scope; exact corrected delivery needs matching evidence and Gate 2. In generated scope, the enduring repair must survive regeneration |
| Missing criterion/requirement (gap) or changed intent | Revise the source/package; review and Gate 1 before governing implementation |
| Direct patch in generated scope | Diagnostic/provisional and ineligible for Gate 2 until regenerated from sufficient approved inputs. Capture any missing enduring constraints upstream and renew Gate 1; an unchanged-input retry need not invent a spec change. Reclassifying a unit as transitional is an explicit scope/inventory change requiring Gate 1, never an automatic fallback |
| Generation configuration change | Changes to governing inputs or use outside approved configuration bounds renew Gate 1. A retry or agent/model switch within explicitly approved bounds needs fresh candidate/manifest/check evidence and Gate 2, not an invented source change |
| New task or changed plan | New package revision and Gate 1; toolkit-appended tasks cannot bypass this |
| Changed accepted code | Old acceptance stays historical; new exact delivery needs acceptance and Gate 1 if its approved subject changes |
| Policy/constitution change | Record rationale; if governing scope changes, revise the affected package before using it. Administrative access/profile revocation may take effect without rewriting old approval history |
| Restore after incident | Reconcile records/files/permissions and disclose uncertainty. Never reconstruct missing approval as fact |

Compact artifacts may suit small work, but cannot omit required fields or weaken a gate. The seminar's separate phase-owner approvals and GitHub enforcement are deliberate differences from this two-gate/manual-evidence design. No claim is made that this GUI prevents external coding or merging. A future Git/CI enforcement connector is separate scope.

## 5. Spec-as-Source and building the builder

The authoritative input is a **versioned specification set** covering the applicable behavior/non-goals, domain/API/data contracts, UI states, technical constraints and policy/ADRs. Its approved generation contract identifies behavior-bearing recipes/prompts/instructions, allowed inputs, dependency pins and permitted agent/model/profile capabilities and configuration bounds. The run manifest records the actual selections and hashes. Required governing inputs cannot be omitted merely because their format is delegated to engineering. Do not hide human-maintained application code inside a “specification” field and call that regeneration.

Within demonstrated generated scope, enduring changes are authored upstream. Plans/tasks are derived implementation arrangements but their exact approved snapshots remain audit subjects. Material corrections found during plan/task review feed upstream; these artifacts must not conceal a second maintained source of behavior. Progress, reviews, decisions and execution evidence remain historical records, never generated as invented facts.

Regenerated plan/task text is a candidate snapshot, not an automatic replacement for approved content. Adopting an edit to an approved specification, plan or task follows D-008, even if the author considers it semantically equivalent. A candidate that differs from required behavior fails verification; revising intended behavior requires an upstream change and Gate 1.

Maintain a coverage inventory of demonstrated generated scope, transitional code and justified external dependencies/exclusions. Specifications govern all work from the first GUI. Before pilot use, a named slice must demonstrate clean regeneration, a repair and a portable agent/model handoff. The detailed plan names its boundaries, inputs, checks, owner and measurable exit conditions before Gate 1, plus the next bounded expansion. No slice, date, staffing assignment or generated-code percentage has been selected here.

Each demonstrated generated unit links its last proof, exact source/configuration/output and current eligibility. For that unit, changed inputs/configuration/output require matching new evidence before a new acceptance or current regeneration claim; retired/unavailable dependencies are visible rather than silently treated as reproducible. Retain historical proofs and accepted deliveries. Transitional first-GUI work retains its stated acceptance criteria and the selected slice's separate pre-pilot proof deadline. The plan must justify why the slice represents meaningful product behavior and how early proof reduces rework. An early persisted GUI slice involving an authorization rule and a data contract is recommended, not a selected feature or an extra gate blocking unrelated packages.

A proposed **generation manifest** records source/package/policy/ADR hashes, task/scope, allowed inputs/assets, dependency/toolchain versions, recipe/command, environment references, actual agent/model/settings when observable, output commit/hashes and criterion-linked results. Unknown metadata is disclosed; required policy/capabilities cannot be waived because a tool omits them. Recipes express inputs and capabilities without mandating a proprietary agent.

Prove regeneration in an isolated workspace without the slice's old generated implementation or private chat history as undeclared inputs. Use declared dependencies and independent validation; a generator producing both code and tests can repeat the same error. Compare required behavior, not an assumed byte-identical AI output. Preserve the exact candidate and evidence; a newly generated output does not inherit acceptance. Never delete live code/data for a proof. Operational data, credentials and third-party tools are separate from generated implementation and retain their security/recovery obligations.

Isolation also excludes undeclared agent memory, global/repository rules, skills, MCP tools, cached implementation and network retrieval. Disable them or explicitly declare, capture and bound their influence; network access needed for approved inference and dependencies is not implicitly prohibited. Approve deciding checks and expected outcomes from the criteria before generating the candidate, protect their recorded versions from candidate-driven replacement, and independently assess results. Extra generated tests may supplement those checks. A separate authoring pass alone does not establish independence; a second machine/container is an engineering option, not a substitute for controlled inputs. Proposed corrections to deciding checks need review and the applicable approved-content revision, not edits solely to make code pass.

Initial creation and ongoing use remain distinct:

1. Accept the product baseline; prepare engineering design and bounded tasks; record actual Gate 1 and required peer review outside SDD with their true provenance.
2. Build and verify the complete first GUI using external tools and isolated data. Partial technical checkpoints are not the usable pilot.
3. Record exact-delivery acceptance with matching evidence, including §4's generated-scope conditions. Complete the selected slice's regeneration proof and other pre-live requirements before live pilot use; this deadline does not require postponing proof until after the complete GUI. Deployment still requires explicit authorization.
4. Load this product's accepted seed/decisions/tasks and evidenced initial approvals/results once. Preserve original actors/times where evidenced and distinguish import time/external origin. Do not promote drafts or manufacture earlier GUI decisions.
5. Verify content, relationships, attachments and provenance through the GUI before SDD becomes authoritative. A safe retry reconciles source records rather than duplicating decisions.
6. Manage a real subsequent SDD change in the stable accepted pilot while implementing/testing separately; capture its own evidence and human decisions. Expand demonstrated source coverage through approved milestones.

Initial loading and trusted recovery are not the excluded general result-file import. During an outage recover the stable pilot; later-entered incident evidence retains its true origin. A candidate cannot accept itself by starting successfully, importing an asserted verdict or changing a status field.

## 6. Architecture, artifacts and portability

The proposed architecture retains Vercel hosting, Supabase data/Auth and Google work-account sign-in. Framework, physical schemas, API implementation, plans/regions and subscriptions are not selected.

```mermaid
flowchart TD
    GUI[CyberOS GUI on Vercel] --> CORE[SDD domain and authorization services]
    CORE --> DATA[Supabase state, history and protected attachments]
    CORE --> PORT[Portable artifacts and handoffs]
    PORT --> SK[Optional Spec Kit adapter]
    PORT --> OS[Optional OpenSpec adapter]
    PORT --> AG[Generic files and optional agent profiles]
    AG --> EXT[External generation and verification tools]
    CORE --> AI[Provider-neutral discovery inference]
    AI --> CLOUD[Approved cloud profile]
    AI --> BRIDGE[Authenticated workstation connection: initial route]
    BRIDGE --> LOCAL[User-operated LM Studio, Ollama or approved runtime]
    AI -. Future direction .-> SHARED[Shared CyberSkill-managed inference host]
```

The core owns access, stable identities, policy, revisions, traceability and human decisions. Toolkit formatting/diagnostics, external-agent handoffs and discovery-inference providers are three separate boundaries. These contracts apply to SDD and shared CyberOS services; future modules must not require a particular agent/provider to access records or participate in core workflows. Agent independence does not mean a vendor-free or fully offline authoritative runtime.

### Portable records and export contract — P

Use UTF-8 Markdown for readable content, JSON for typed records/manifests, JSON or NDJSON for ordered history, and ordinary attachment files. A provider conversation ID or toolkit directory cannot be the sole copy of work.

| Artifact | Required information and relationships |
|---|---|
| Identity/access | User, admission, project, membership and approver assignment; historical attribution and scoped visibility |
| Discovery | Questions, answers, actors, assumptions, resolution state, selected references and source draft revision |
| Source/policy/design | Versioned constitution, specification set, criteria/non-goals, relevant ADRs, documentation obligations and proposed lessons |
| Package/task | Immutable approved package and predecessor IDs; derived plan/bounded tasks; contributors; separate progress reports |
| Decisions | Gate/pause/resume/acceptance actor/time, exact subject/hash, review references and decision provenance |
| Trace graph | Criterion → task → check definition → run/result → exact delivery; reviews/decisions → immutable subjects; explicitly missing or inapplicable coverage |
| Check/evidence | Expected result, command or manual procedure, performer/environment/tool version, observation time, actual result, source/criterion/delivery references, preserved attachment content/hash |
| Capability/release | Target approved intent, exact accepted capability content/delivery, and separately deployed release; overlapping changes require reconciliation |
| Configuration | Adapter/harness/provider profile identities, capabilities, schema/template pins, permissions, configuration generation and non-secret credential references |
| Export manifest | Schema version, project/export IDs, source instance, actor/time, scope/completeness, file hashes, extensions and missing/external-only objects |
| Handoff/generation | Approved source/task, repository/workspace/base revision, bounded files/components, checks, restrictions, attempts/results/open findings, worktree/patch and expected return fields; generation manifest from §5 |

Distinguish least-necessary **task bundles**, authorized **complete project archives**, and **trusted recovery**. Include evidence bytes needed to interpret decisions or explicitly mark them missing; expiring URLs are not archives. Source code can remain in team-controlled Git, but before abandoning an agent/workspace preserve authorized commits and uncommitted work. An SDD archive does not clone all external repositories or override their permissions.

A hash proves bytes, not a claimed approver's authority. Recovery checks integrity/completeness, destination, identity mapping, duplicate events and trusted provenance. Preserve original decision payloads/hashes through representation changes; untrusted imported assertions remain claims and never grant permissions. No general cross-instance migration UI or external-results importer is silently included.

Unknown optional fields survive a round trip. Unknown required extensions/incompatible schema block mutation, with safe read/export where possible and clear incompleteness. No silent field loss. U-04 assigns complete project exports to that project’s designated approver within organization limits; no export includes secrets or bypasses project access.

### Self-hosted distribution of SDD 1.0 — v0.3 (D-027 to D-035)

Labels as in §1: **H** recorded decision (DEC row), **U** input answered by Stephen on 2026-10-20 (U-11 open), **P** proposal. Inputs U-07 to U-19 and their answers are in §10, criteria AC-DIST-01 to 09 in §9, risks R-10 to R-17 in §11.

#### Why a revision is needed

- **H — DEC-157 (2026-10-18):** SDD 1.0 is a complete SDD module, usable to build CyberOS itself and distributable to other projects as a self-hosted package (option A): a versioned release (web app, migrations, kit tools) that each project installs in its own accounts, its data its own, with install, upgrade, first-admin setup without SQL, and licence terms. 1.0 follows the pilot release and readiness criteria R1 to R7 (PRG-1031, DEC-153). Hosted multi-tenant may follow 1.0.
- **v0.2 assumes one organization run by CyberSkill.** Stephen admits users (D-014). GOD is organization-level with Stephen as first holder (D-026). U-04 delegates only within his organization. Hosting is Vercel + Supabase (D-003). CyberSkill controls AI policy and budgets (D-019). DEC-102 states these facts and concluded that serving other organizations from the CyberOS GUI is a baseline revision.
- **Earlier distribution decisions cover the kit only.** The kit is distributed privately, never open source (DEC-103). It is installed from a CyberOS-controlled channel, never committed (DEC-105). Its package is an OCI artifact on `ghcr.io/cyberskill-official/sdd-kit`, fetched and verified by a committed installer (DEC-107, DEC-108). Only Stephen may create `kit-v*` tags (DEC-112). The kit is process tooling, not a product deliverable of the accepted baseline (DEC-142), and outside projects get a read-only view, not the interactive GUI (DEC-102).
- **Today's install path is not distributable.** The first organization admin is created by running `app/scripts/bootstrap-s.sql` in the Supabase SQL editor. The script hard-codes Stephen's address and the first project's name (that file; OPS-PILOT-0083-0085-20261019 "First organization admin"). Sign-in defaults its Google Workspace domain to `cyberskill.world` (`app/src/app/auth/signin/route.ts:8`). The evaluation found "Stephen" hard-coded in the GUI (PRG-1031). Migrations reach each database by hand under per-push authorization with a hand-adapted guard (DEC-066, DEC-159; OPS-PILOT-0083-0085-20261019 "Exact bytes and guard").

#### Who runs what (D-027)

**Adds.** Every party's role in an installation:

| Party | Runs / holds | Never |
|---|---|---|
| Customer organization | Its own database and auth project, its own web hosting, its own Google sign-in client, its own AI provider accounts or workstation runtimes, its own secrets, backups and operators | Receives CyberOS's records or other modules |
| Customer's S (first owner) | Admission, approvers, organization policy, GOD grants, AI catalog and budget, upgrade decisions | Is created by SQL (D-031) |
| CyberSkill | Builds, signs and publishes releases. Grants channel access. Publishes release notes and security advisories. Answers support as the licence terms provide (U-11) | Holds credentials, an account, a role or a data path in the installation (D-033) |
| CyberSkill's own CyberOS | One installation among others, upgraded from the same releases (D-035) | Is a special build |

**P — one organization per installation.** This keeps v0.2's single-organization model intact: one organization policy row, one S, one GOD set. Today's pilot database holds exactly one `org_policy` row (OPS-PILOT-0083-0085-20261019, read-back). A second organization means a second installation. Multi-tenancy (DEC-102's hosted tier, DEC-157's "may follow") stays out.

**Does not change.** The two human gates, own-contribution review (D-006, U-06), integrity rules, staged Spec-as-Source (U-05), the optional adapters (U-01/U-02), and the GUI-first delivery (DEC-153) apply unchanged inside every installation. The kit-only path for repository projects (DEC-102 read-only view, DEC-105 to DEC-108) continues beside the package.

**Answered.** Hosting is the customer's own Supabase Cloud project and Vercel project, the stack CyberOS runs and tests on (U-07 A); a container image for other Node hosts comes when a named customer needs it, and fully self-hosted Supabase or plain Postgres only after a parity evaluation. DEC-102 is narrowed by a decision row, recorded by an analyst session when v0.3 is accepted (U-17 A).

#### The release package (D-028)

**Adds.**
- **Contents (P):** the built web application; the migrations `0001…NNNN` in order with each file's SHA-256; the schema snapshot the release expects; the privilege catalog used by the post-install sweep (ADR-008 point 5); the kit release it pins; the installer; the operator guide (install, configure, upgrade, recover, uninstall); the release notes; the licence notice.
- **Channel (P, by analogy with H):** the kit's model is reused. A private OCI registry is accessed by grant with a read-only token. The archive is signed in CI with a key held in a protected environment and verified offline by the installer against a pinned signer (DEC-105, DEC-107, DEC-108; `.github/workflows/kit-release.yml`). Tags are created only by the holder Stephen names, under a tag ruleset (DEC-112).
- **Exclusions (H, DEC-103):** CyberOS's records (`sdd/records/**`), approved-subject files, other modules, repository history, any CyberSkill environment value or secret.

**Does not change.** The kit's own release line (`kit-v*`) and its pin in project `sdd.toml` files.

**Answered.** The application is delivered as built output only (a prebuilt deploy bundle or image) in 1.0 (U-08 A). Server bundles stay readable, so protection of the code is mainly contractual. Whether source is available on request or in escrow is left to the licence terms (U-11, open).

**Remains open.** Signing-key custody, rotation and revocation are still open for the kit (`kit-key-custody`, DEC-123), and a package signed with the same procedure inherits that item before the first outside release.

#### Install and configuration (D-029)

**Adds (P).** The installer:
1. **Preflight:** verifies the release signature and checksum. Checks tool versions and that the target database is empty or holds a recognized earlier release. Refuses ambient database variables and unverified TLS (generalizing the pilot guard: OPS-PILOT-0083-0085-20261019 "Exact bytes and guard"; ADR-008 point 3).
2. **Configuration:** asks for every organization-specific value and verifies it before use. That covers the application origin (`APP_ORIGIN`), database URL and CA, public and service keys (`app/.env.example`), sign-in domain and OAuth client, first owner identity (D-031), and organization name. This extends Stephen's request that the kit prompt for and verify project values, flagging missing or invalid ones instead of assuming CyberOS defaults (DEC-099, last sentence). No CyberSkill value ships as a default; today's two are listed in "Why a revision is needed".
3. **Apply:** runs the release's migrations through the same guarded path as an upgrade (D-030).
4. **Verify:** runs read-only checks (migration count and latest, RLS on every table, privilege sweep against the catalog, nothing executable by anon beyond the catalog), as today's `readonly-checks` does on pilot (OPS-PILOT-0083-0085-20261019). Writes an **install report** with release version, file digests, schema version and configuration digest without secrets (DEC-066's recording rule, applied to the customer's own record).

**Secrets (P).** Secrets live only in the customer's hosting and database secret stores. The installer reads them from the environment or a git-ignored local file, never prints them, and never writes them to the install report. The service key stays server-only (`app/.env.example`; ADR-008).

**Does not change.** CyberSkill's environments and their authorizations.

**Answered.** The supported target is the customer's own Supabase Cloud project and Vercel project (U-07 A). Sign-in is Google work accounts only, with the domain configured per installation (U-10 A); Microsoft Entra ID is the first addition, in a later revision.

#### Upgrade and migrations (D-030)

**Adds (P).** One upgrade procedure for every installation, CyberSkill's included, taken from the practice recorded for staging, pilot and main:
- **Authorization:** the customer's S (or a named operator) authorizes an upgrade naming the target release. This is the customer-side analogue of DEC-066's per-push authorization naming the files.
- **Guard:** refuses unless the release verifies, the database's applied migrations are a prefix of the release's list, and only the release's later files are pending. This is the guard of OPS-PILOT-0083-0085-20261019, which refuses before connecting unless the exact files and pinned inputs match.
- **Order:** export or backup → migration list → dry run listing the exact files → apply in order → migration list → read-only checks and privilege sweep → app deploy → upgrade report (as the pilot run's table of steps).
- **Forward-only:** no down-migrations. A failure before apply changes nothing. A failure after apply stops with the restore procedure, and the app is not switched to the new version.
- **Versions:** any supported version upgrades directly to the newest release, because migrations are sequential. The installer refuses a database newer than the release.
- **Maintenance window:** writes are refused while the upgrade runs, using the organization-level recovery flag pattern (DEC-126) or its successor.

**Does not change.** CyberSkill's staging-first, per-push authorization for its own databases (DEC-066, DEC-159) until those environments are themselves upgraded from releases (D-035). That changeover is a separate recorded decision.

**Answered.** Supported versions are the latest two minor versions, with security fixes on both (U-13 B). The customer's operator performs upgrades with the installer; any CyberSkill assistance is a screen-share session with the customer's hands on the keys, never CyberSkill credentials (U-14 A).

#### First organization owner without SQL (D-031)

**Today (H).** `bootstrap-s.sql` is run by hand in the SQL editor after one sign-in. It admits a hard-coded address as S, inserts the `org_admins` row and creates the first project with that person as approver (`app/scripts/bootstrap-s.sql`; OPS-PILOT-0083-0085-20261019). Making the sign-in work also took two dashboard fixes on the OAuth client (same record). Readiness R2 asks for no SQL step (PRG-1031).

**Adds (P).**
- The installer takes the first owner's email as configuration (D-029).
- The first owner is admitted only while the installation has no S, on that person's first verified sign-in (U-09 A). This relies on the identity provider's email verification.
- It is recorded as a decision with actor, time and method. It then closes for good, and later owners are appointed only through the GUI by S.
- The first project is created in the GUI, not by script.
- A failed sign-in configuration is caught by the installer's verify step, not discovered at first sign-in.

**Does not change.** Admission is still separate from authentication (D-015). Membership is still needed for content (D-013). No AI or service identity is ever S or GOD (§3).

**Answered.** The mechanism is U-09 A: configured email, admitted on first verified sign-in while no S exists, recorded as a decision and closed after use.

#### Licence, support and versioning (D-032, D-035)

**Adds.** The product is private and proprietary (H, DEC-103), and access to releases is by grant (H, DEC-105). The package carries a licence notice whose text comes from Stephen's terms (U-11). Licence enforcement is contract plus channel access only: no grant, no new releases; nothing in the application checks a licence (U-12 A). Releases use semantic versions. Every release has notes listing migrations, configuration changes and security fixes. Security fixes follow the vulnerability deadlines already set for CyberSkill's own work, critical 7 days and high 30 days (DEC-072), measured to a published release; applying it in a customer installation is the customer's act. Support covers the latest two minor versions, with security fixes on both, by email at `info@cyberskill.world` (DEC-131) in business hours (U-13 B).

**Does not change.** `kit-licence` stays open (DEC-103, DEC-123). U-11 proposes settling one set of terms that covers the kit and the module.

**Remains open.** Everything in the terms (U-11), including response times and any customer entitlement to support, updates or source. U-12 A fixes only the enforcement mechanism, not what the contract says. **No licence term is stated or implied by this baseline.**

#### Data ownership, isolation and AI (D-033)

**Adds (P).**
- An installation's records, attachments, identities, exports and AI prompts and outputs live in the customer's accounts. The application makes no call to a CyberSkill endpoint: no telemetry, no licence check-in, no update ping. CyberSkill gets no credential.
- Support works from customer-run diagnostics: version, schema version, check results and a configuration digest, never content.
- The export and archive contract of §6 (portable state, trusted restore) is the customer's exit path. The records stay in the customer's accounts (D-033); what the customer may do with the software after a licence ends is for the terms (U-11, open).
- AI is **off** in a fresh installation. Discovery works manually, as v0.2 already requires during an AI pause. The customer's S adds its own profiles (cloud provider accounts or the workstation connector) under D-019 to D-023 with S as policy holder. CyberSkill may publish guidance listing evaluated profiles (D-020 evidence), as documentation only (U-16 B).
- D-022 (no provider training, retention ≤ 30 days) becomes a configuration check the S is shown before enabling a profile. CyberSkill cannot verify a customer's provider contract.

**Does not change.** D-021 (no cross-project retrieval) and AI's lack of authority.

**Answered.** AI defaults: off, plus published guidance as documentation only (U-16 B). A self-hosted installation starts empty; importing earlier repository records is out of 1.0 (U-18 A).

#### Security baseline carried over (D-034)

**Adds.** The four ADR-008 decisions become installation requirements, not only CyberSkill practice:
1. Hardened session cookies with the 7-day idle limit (DEC-072).
2. The security headers, with HSTS on deployed origins.
3. Verified TLS on every non-local Postgres connection.
4. Least privilege with the declared catalog and the sweep that fails on any undeclared grant.

The installer runs (3) and (4) after install and every upgrade (D-029, D-030). The operator guide lists the customer-side settings ADR-008 does not cover: key rotation, auth provider settings, hosting access, and RLS-on-by-default in the database project (CyberSkill's project has automatic RLS on, DEC-026). The release-signing controls (D-028) are part of the security baseline, because one compromised key reaches every customer.

**Does not change.** ADR-008 itself (approved subject). Revision v0.8's security rules.

**Remains open.** Customer-side hardening checks beyond the database stay documentation in 1.0.

#### Out of 1.0 (non-goals)

- A hosted multi-tenant CyberOS, or more than one organization per installation (DEC-102, DEC-157).
- Other CyberOS modules, and API, CLI or MCP distribution channels (DEC-101; later revisions).
- Hosting other than the customer's own Supabase Cloud and Vercel projects (U-07 A). Air-gapped installs.
- Automatic updates, down-migrations or downgrades.
- CyberSkill access to, operation of, or telemetry from customer installations.
- Importing earlier repository records (U-18 A). Data migration between installations.
- Sign-in other than Google work accounts (U-10 A). In-app billing or licence purchase. Public listing or open-source release (DEC-103).
- A native rewrite of the screens, offline use, push notifications, or a public App Store or Mac App Store listing of the applications (D-037, DEC-287).
- A member key for a provider or model outside S's approved catalog, and any key that changes what is approved (D-036).
- Any change to the gates, GOD integrity limits, Spec-as-Source staging or the kit-only path.

#### Adoption sequence after acceptance (as OPS-PROP-001 §0, under DEC-157)

1. Stephen answered U-07 to U-19 on 2026-10-20 (U-11 stays open). He accepts the merged v0.3 text in `docs/product/baseline-v0.3.md` by a statement naming its SHA-256. It gets a custody tag like `baseline-v0.2-accepted`, and v0.2 stays frozen. U-11 does not block acceptance; it blocks the first outside release (step 4).
2. The DEC row for U-17 A and the standing register lines are recorded by an analyst session.
3. A spec, plan and tasks revision states D-027 to D-035 and AC-DIST-01 to 09. It goes through review (C-11) and Gate 1.
4. Implementation, then Gate 2, then a separately authorized first release. The first outside installation waits for U-11's terms (and `kit-licence`, `kit-key-custody`).


### Member-supplied AI keys and application shells — v0.4 (D-036, D-037)

**H — DEC-284, DEC-287, DEC-288 (2026-11-19).** SDD 1.0.0 also takes bring-your-own-key AI profiles and macOS and iOS applications; the applications are shells around the web application; keys may come from the organization or from a member.

#### Key source (D-036)

**Adds.**

- S sets, per approved profile, whether members may use their own key for it. The default is no.
- A member saves, replaces and removes their own key on a personal settings screen. After saving, the key is never returned to any client; the screen shows only that a key exists, its provider and when it was saved.
- Each request records which key source served it: organization or member. A request on a member's key reserves nothing against the shared cap (D-023) and its reported usage is kept for reporting only.
- Allowing member keys for a profile is S's recorded decision. It names the profile and states that the provider's training and retention settings on members' own accounts are not checked by the organization (D-022).
- A member's key is removed when that member's admission ends, and is never part of an export, a bundle, an archive, a diagnostic output or a log.

**Does not change.** S holds AI policy, the approved catalog and the organization's provider accounts (D-019). A profile is evaluated before it is enabled (D-020). Context selection (D-021). AI has no authority (D-004). AI is off in a fresh installation (U-16 B). No silent reroute: a request never moves to another member's key, another member's device or another profile. Personal paid-provider accounts are not required.

**Remains open.** Which providers get the first adapters, and the cap, currency and reset inputs for the organization's key, are planning and setup inputs (§10). CyberSkill's own paid-AI cap is a decision row, not baseline text.

#### Application shells (D-037)

**Adds.**

- A macOS application and an iOS application. On first start the user enters the installation's address; the application accepts only an HTTPS address and remembers it.
- Sign-in runs in the system's browser session, not in an embedded web view, because the identity provider refuses embedded views; the signed-in session then shows the installation's GUI.
- The applications talk only to the entered address and the identity provider. They keep no records, attachments or drafts on the device beyond the web session.
- One build serves every installation and every supported release (D-035).

**Does not change.** The browser remains a complete way to use SDD. Every permission, gate and record is the server's; a shell holds no authority and no copy. D-033 holds: no telemetry and no CyberSkill endpoint.

**Remains open.** The applications' own signing identity and distribution account are setup inputs; a store listing is a later decision.

## 7. Independently optional toolkits

Without either toolkit, the native GUI must provide discovery/manual editing, policy/ADR references, specifications/criteria, plans/tasks, conflicts/revisions, both gates, pause/supersession, traceability/reviews, manual submissions, archives, generic handoffs, accepted-capability history and recovery. AI discovery uses its own provider boundary and manual fallback.

The chosen approach costs more adapter maintenance than selecting a mandatory toolkit, but avoids giving native toolkit statuses authority over the product. Requiring one toolkit could reuse its conventions while coupling lifecycle/upgrades; requiring both compounds dependency and shared-file conflicts. Deferring both would reduce initial scope but was not the user's selection. Neither source requires a particular toolkit as the core. [S02, S09–S10, K01, O01]

Proposed adapter operations are `describe` (version/capabilities), `probe` (availability/compatibility without installation), `project` (isolated export of an identified revision) and `validateProjection` (attributed diagnostics/losses). Future `parseProposal` would quarantine a candidate and diff against a known base; it is excluded initially. Detection must not execute arbitrary upstream hooks. Adapters cannot write approval state, install agents, execute application code, merge or deploy.

For the initial export/diagnostic scope, probes assess the installed CyberOS adapter and its supported pinned format/schema/template contract against the project's declared external-tool configuration. They do not assert that software on an uninspected workstation is installed or working. Report declared versus observed compatibility separately. Toolkit execution remains external; probing does not require running upstream CLIs or adding a sandbox/toolkit host. The physical adapter location remains an engineering choice.

| Native artifact | Spec Kit mapping | OpenSpec mapping | Boundary |
|---|---|---|---|
| Constitution/policy | Constitution, commonly `.specify/memory/constitution.md` | Project context/configuration and explicit policy reference | No complete native OpenSpec equivalent assumed; keep neutral record |
| Specification/criteria | Feature `spec.md`, stories/requirements/scenarios | Capability `specs/<capability>/spec.md` and change scenarios/deltas | Neutral stable IDs map to tool IDs/headings; target intent differs from accepted capability |
| Rationale/non-goals | Spec/plan sections | Rationale in `proposal.md`; non-goals in `design.md` Goals/Non-Goals where present | Preserve unmapped fields in a sidecar; disclose loss; do not invent a native proposal non-goals field |
| Plan/ADRs | `plan.md` and supporting design/research | `design.md` and linked ADRs | Generated plans cannot overwrite approved subjects |
| Tasks | `tasks.md` | Change `tasks.md` | Checkboxes and newly appended tasks are reports/proposals, not authorization |
| Changed capability | Replacement package projection | ADDED/MODIFIED/REMOVED/RENAMED deltas | Preserve full modifications and stable rename/delete mapping; ambiguous matches require reconciliation |
| Evidence/generation manifest | Linked reports plus neutral sidecars | Linked verification output plus neutral sidecars | Tool verification is a claim; no Spec-as-Source certification by command completion |
| Decisions/access/pause/acceptance | Neutral records | Neutral records | No faithful native approval equivalent assumed; archive is not acceptance |

These are common layouts, not invariant paths. Resolve actual tool roots/schema/template versions. Current Spec Kit `converge` can append tasks; OpenSpec synchronization/archive can change specifications. Treat such external mutations as proposals/evidence, never automatic changes to approved core intent. [K02–K04, O01–O04]

| Configuration or event | Required behavior |
|---|---|
| Neither enabled | All native workflows and portable access work |
| Spec Kit only / OpenSpec only | The selected projection works without loading/configuring the other toolkit |
| Both enabled | Isolated projections of the same core revision, separate manifests/namespaces; no competing core writers/shared-instruction overwrites |
| Enabled but unavailable/incompatible | Explain the reason/version range; disable dependent actions only. Keep native/manual work. No silent install, upgrade, toolkit substitution or data rerouting |
| Disabled after use | Stop new operations, invalidate prior configuration-generation write authorization and reject late mutations; retain canonical state, prior exports and provenance |
| Interrupted/retried export | Idempotent operation/base/configuration IDs; publish complete output atomically or visible failure; no half-export labeled complete |

Disabling an adapter does not uninstall user software, delete user files, recall copies or stop an external agent. First-increment external changes return through manual reconciliation and GUI result forms. Under U-04, Stephen controls the approved adapter catalog and the project approver manages project settings within that catalog and organization policy.

### Compatibility and upstream changes — P

Version independently the bundle schema, adapter contract/implementation, toolkit package/commit and schema/templates, agent profile/harness and provider/model profile. Pin tested versions and template/schema digests. Detect required operations/formats, not only a version string. A source snapshot in this document is research evidence, not a deployment pin or certified support range.

An upstream release triggers isolated impact review, fixture tests and explicit update selection, never automatic production upgrade. Maintain a tested compatibility matrix. Preserve the last supported version where available; otherwise native work/manual exports remain usable. Do not force-overwrite existing user-modified rules, skills or templates.

Contract fixtures cover four toggle combinations, absence/failure, capability mismatch, unknown schema/fields, Unicode, rename/delete mappings, field loss, attachments, malicious instruction content, stale/late responses, disabling in flight, conflicts, partial output and idempotent retry. Assert that core permissions and decision subjects cannot be changed. Isolated fixture parsers do not imply a production import endpoint.

For migration, dry-run conversions, show semantic diffs and dropped fields, back up source, retain a migration report and rehearse rollback. Preserve original approval payloads/hashes even when storage representation changes. Incompatible schemas need an explicit migration path; semantic content changes create a revised proposal and follow Gate 1. Failed migration must not corrupt current work. These tests have not run.

## 8. Agents, model providers and operating requirements

### External-agent handoffs — P implementing U

The universal integration is ordinary files plus a copyable prompt/checkpoint. Optional Cursor and Claude Code wrappers point to the same neutral package. Do not overwrite existing agent instructions/skills without a reviewed merge. No native SDK, MCP server or paid agent subscription is required to read SDD records or use the manual workflow.

Profiles declare harness/version, delivery mechanism, workspace and instruction-format version, allowed capabilities and observable routing. External operators grant tool filesystem/process/network permissions; exported instructions are constraints, not a sandbox. Server-side access and human gates remain authoritative.

To switch tools: save code/patch and results; checkpoint current task, source revision, attempts and open findings; export authorized work; verify current authorization; continue from those files using another agent; submit evidence against the same stable IDs. Proprietary chats, hidden reasoning, caches and unexported hosted workspace state may not transfer. Preserve decisions, public work summaries, commands and results as work proceeds. Missing tool features require explicit manual steps, not loss of access or invented compatibility.

### Provider-neutral discovery — P implementing U and D-019–D-023

CyberSkill controls eligible runtime/profile policy and centrally funded service credentials; personal paid-provider API accounts are not required for GUI discovery. Under U-03, users operate their own local runtimes and pair approved workstation connections; local runtime tokens and pairing credentials are allowed and remain distinct from personal cloud-provider keys. Separate eligible profiles from the evaluated default. Configurations must satisfy project/organization restrictions; a narrower setting cannot override a stricter policy. Under U-04, Stephen approves the organization catalog and budget limits; project approvers select eligible project profiles within those limits. The initial workstation route and LM Studio/Ollama runtime targets are selected; exact model/version combinations, bridge implementation and numeric budgets are not.

Neutral requests contain operation/actor/project, source draft revision, selected context IDs/hashes, prompt version, profile, required capabilities, limits, timeout and cost reservation. Responses contain editable proposals, observable actual endpoint/model, usage/cost, provenance, warnings/errors and no permission/decision effects. Validate output and reconcile stale proposals before applying them.

Evaluate representative discovery quality, accuracy, response time, cost and actual training/retention settings before enabling a profile. Detect structured-output, streaming, context/attachment, tool-use, usage-accounting and effort support. Do not equate an API-compatible endpoint with full feature equivalence; unsupported required capabilities block that operation, while optional ones may use an explicit manual/text path. Never silently substitute a provider or relax policy.

Define the evaluation scenarios and measurable pass thresholds before evaluation runs; assess them against the approved quality/data/cost requirements, not whichever results a preferred model happens to achieve. The plan assigns threshold review without inventing a model choice or evaluation budget.

Record runtime/provider, endpoint/routing, model ID/version or weights digest when available, requested/effective effort, capability evidence, region, data terms, credential reference and evaluation date. Unknown identity/details must be disclosed and block dependent compliance claims. Cloud secrets stay server-side; local runtime tokens stay in the workstation connector/OS store and are not placed in exported artifacts or uploaded as paid-provider credentials. Narrow inference credentials cannot read arbitrary projects or approve work. Endpoint configuration is privileged; a URL from an attachment/prompt is not trusted configuration.

Distinguish directly observed facts, runtime-reported attributes, operator attestations and independently checked evidence. Record their configuration, date, assurance and limitations with each result. Pairing authenticates the connection; it does not independently prove everything user-controlled software does. Runtime/model/routing/storage/tool configuration changes require re-evaluation of affected claims. Unknown or changed conditions cannot inherit an earlier local-only or retention assurance. Stephen sets acceptable assurance for protected context before enabling the affected profile, informed by engineering evidence under U-04.

Context remains the current conversation/specification/plan plus explicitly selected authorized current-project references. Prohibit provider training, limit ordinary external retention to 30 days, assess disclosed exceptions and verify the actual account/endpoint configuration. External agents receiving protected content must satisfy applicable data policy too; a tool's ability to read a bundle is not proof of compliance.

Reserve allowance for concurrent/in-flight calls and retries; do not start an unbounded paid request if its charge cannot safely be covered. Show the cap, reset period and reason for suspension. Stephen supplies the amount/currency and separately authorizes evaluation spending. The managed-inference cap does not enforce unrelated Cursor/Claude subscriptions or external compute billing. Local compute is not assumed free. AI outage/cap exhaustion preserves saved work and all manual GUI workflows.

### Local models and unavoidable limitations

U-03 selects **individual workstations for the initial pilot**, reflecting team members’ existing local models through **LM Studio, Ollama and other approved compatible runtimes**. The future direction is a shared CyberSkill-managed inference host; it is not an initial-release dependency, funded commitment or scheduled migration. Both routes use the same provider-neutral contract so a later move preserves specifications, conversations, task/evidence IDs and human decisions.

The proposed initial connection is an authenticated outbound workstation bridge. A Vercel process’s `localhost` is not the user’s laptop, and exposing a runtime on a LAN alone does not connect it securely to the hosted GUI. Pair a device to an authenticated user; scope work to that user’s currently authorized project and selected context. Do not turn paired devices into an automatically shared inference pool. Recheck membership/pairing before dispatch; revoke disconnected/unpaired credentials and reject stale or unauthorized results. The bridge supplies inference only, not arbitrary filesystem access, shell execution or a general coding agent. Exact transport and installation/update mechanics belong in the engineering plan.

Use encrypted authenticated transport for the remote connection, bounded jobs, per-device concurrency limits, cancellation/timeouts and expiry; restrict the local adapter to configured runtime endpoints. Keep local tokens in the workstation connector/OS store. Detect running runtime/model and actual capabilities, including context size, structured output and usage reporting. LM Studio and Ollama are initial compatibility-test targets, not already certified implementations; additional runtimes require the same capability/policy checks. Device pairing within approved runtime profiles does not let a member approve a new provider or weaken U-04 organization/project restrictions.

If a device sleeps, disconnects, unloads its model or lacks resources, mark local assistance unavailable, preserve drafts and keep manual GUI work usable. Do not silently reroute to another member’s device or to a cloud model. Resuming/retrying must avoid duplicate proposals or application of results based on an obsolete draft. Selecting another approved route remains an explicit authorized action. Workstation availability affects AI assistance, not the shared GUI’s recovery requirements. External local-agent use alone does not satisfy GUI local-inference validation.

LM Studio documents optional API-token authentication, off by default. Its LM Link can serve a localhost request on a linked remote machine; its native chat API stores conversation state by default and can use explicitly supplied MCP integrations when enabled. Ollama's local API is unauthenticated and can invoke cloud models. Neither a localhost URL nor a reported model name proves local-only inference. Test supported configurations and label attested versus independently observed routing honestly. CyberOS retains canonical conversation/workflow state independently of runtime chat IDs. [A03–A07]

The proposed inference-only connector uses stateless requests or explicitly disables supported conversation storage, omits tool/MCP integrations and never executes returned tool requests. Validate requests before dispatch: rejecting a result cannot undo a runtime's prior downstream action. Use runtime authentication where supported and assess actual listener exposure, not just the URL the connector uses. A profile claiming local-only execution must reject known remote/cloud routes and remain unavailable when its locality cannot meet the approved assurance policy. Separately approved cloud profiles remain possible. Test runtime configuration drift and the limits of each observation; no blanket claim is made about controlling arbitrary software on a member's machine.

Before route enablement, the operating policy must define workstation prompt/output logs, caches and stored chats: access, retention, cleanup and accountable support. These copies are distinct from SDD history and from D-022's external-provider retention rule. Disabling API chat storage alone does not prove absence of logs or caches. No numeric local-retention period, exception, managed-device mandate or blanket LAN prohibition is selected here.

Cursor documents supported custom-key chat paths and backend routing; some features use its built-in models. Its Zero Data Retention policy does not cover BYOK, so assess the actual provider/account policy; its reviewed documentation does not establish arbitrary local-model support. Anthropic does not support Claude Code routed to non-Claude models through gateways, although Ollama documents a compatible route with partial API support and unvalidated local-server keys. Distinguish third-party interoperability from vendor support. Ollama can also route to cloud models; verify actual inference and data egress. OpenAI-compatible Responses support can be stateless, and reasoning-effort names vary by model. These are candidate configurations, not tested combinations or a promise that every agent supports every model. [A01–A04]

### Continuity, recovery and exclusions

Use the stable accepted pilot and isolated test previews. Control application/schema changes together; reverting the frontend alone does not prove recovery. For recoverable incidents, lose at most one hour of recent saved changes and restore usable GUI within four elapsed hours of detection, including records, attachments, relationships, permissions and decision history. Name an operator and evidence detection time, recovery point, completion and functional checks before live use. Regeneration does not replace backup/recovery of accepted artifacts or operational state.

Supabase's daily database backups alone cannot demonstrate the one-hour target; database backups exclude Storage object contents and database restoration causes downtime. Compare PITR with an equivalent recovery design, protect attachment bytes separately, and demonstrate consistent restoration of records/files/permissions within the existing targets. Include required service plans/compute, operator effort and costs before requesting specific setup/spending authorization. No recovery product is purchased or selected by this evidence. [A08]

Initially excluded: embedded coding agents/test execution, automated Git/CI result ingestion, general structured result import, automatic cross-project context retrieval, live coediting/locks, required personal paid-provider API accounts, prior product functionality/data and unspecified additional CyberOS modules. Readable archives do not imply an offline authoritative application or a general migration UI. Separate service accounts/regions/plans, roster, budgets and recovery staffing remain inputs before dependent actions. Under v0.4 a member-supplied key is permitted where S allows it, and is never required (D-036).

## 9. Delivery plan and acceptance criteria

The whole first usable GUI loop remains required. No schedule, staffing assignment or selected technical framework is invented. Product-baseline acceptance precedes engineering design; actual Gate 1 and necessary service/spending authorizations precede their respective execution.

| Work package | Output and dependencies | Validation |
|---|---|---|
| SDD-PLAN-01 | Detailed architecture, physical schema/APIs, permissions/atomic transitions, protected evidence, export/state contracts, adapter/provider capabilities and setup/migrations; after baseline acceptance | Map all criteria to components/checks; resolve product changes rather than invent defaults |
| SDD-PLAN-02 | Operating plan: environments, accounts/plans/regions, cost, backups, incident detection/operator and compatible recovery | Evidence how 1h/4h targets can be demonstrated; obtain required setup/spend inputs |
| SDD-PLAN-03 | Provider evaluation plan/comparison and eligible profiles/default after authorized evaluation budget | Quality, accuracy, latency, cost, actual data policy and local/cloud capability evidence |
| SDD-GUI-01 | Auth, admission/membership, persistent discovery/manual drafts and conflicts; after design/Gate 1/service authorization | AC-01–03, AC-08 |
| SDD-GUI-02 | Guided discovery, selected context, profile interface, allowance accounting and fallback | AC-04–08 |
| SDD-GUI-03 | Immutable packages, review, Gate 1, pause/revision/supersession, exports and progress | AC-09–14 and concurrency |
| SDD-GUI-04 | Manual result form, attachments, criterion assessments/findings, Gate 2 and history | AC-10, AC-14–18 |
| SDD-PORT-01 | Policy/ADR/trace/capability records and portable task/archive contracts | AC-22–23, AC-29–30; verify the administrative boundaries selected at U-04 |
| SDD-ADAPT-01 | Both optional export/diagnostic adapters, independent toggles, isolated mappings and version fixtures | AC-24–25, AC-28; U-01/U-02 selected |
| SDD-AI-PORT-01 | Generic/agent handoffs, approved runtime profiles and authenticated per-user workstation connection, initially targeting LM Studio/Ollama; future shared-host route remains separately scoped | AC-26–27 and relevant AC-28; U-03 B now/A later and U-04 A selected |
| SDD-SOURCE-01 | Source/coverage inventory, named proof slice, clean regeneration/repair/handoff proof and next bounded expansion | AC-31 from first GUI; AC-32–33 before live pilot, repeated on expansion; U-05 selected |
| SDD-READY-01 | Integrated GUI candidate, isolated environment, controlled-update/recovery capability; record actual human verdict | AC-01–18, AC-21–31, plus test-record capabilities of AC-19–20 |
| SDD-SETUP-01 | After accepted release, pre-live source proof and explicit deployment authorization, load/verify actual seed/evidence | Actual AC-19 with true provenance and safe retry |
| SDD-USE-01 | A real subsequent change managed in stable SDD with separate candidate testing | Actual AC-20; further release separately authorized |

All criteria are required at their stated milestone if the baseline is accepted. Initial release capability tests, actual authority handover and later adoption are separate scoped deliveries. A passed demonstration cannot mark later real-use work complete. AC-01–21 retain their identifiers; AC-06’s expansion beyond a single provider and AC-27’s workstation-route validation are explicit. AC-22–33 are proposed detailed verification mechanics for the added directions. None has been executed.

### Original criteria and explicit provider amendment

| ID | Observable scenario | Decisions |
|---|---|---|
| AC-01 | Two admitted members complete discovery, plan approval, progress reporting, result submission, review and acceptance through the GUI; a new session shows the persistent records. Coding/testing remain external. | D-001, D-002 |
| AC-02 | An unadmitted Google user and another project's member cannot read/mutate protected records or attachments through GUI or direct requests. An authorized user signs in through the configured Supabase Google flow. | D-003, D-013, D-015 |
| AC-03 | Stephen admits users/appoints approvers; each approver manages only admitted members of their project. Ordinary members cannot perform those actions. Removal/reassignment changes future access without rewriting past attribution. | D-005, D-013–D-015 |
| AC-04 | Guided discovery asks one question at a time, preserves answers, shows assumptions and proposes editable content. Applying a suggestion changes only a draft. | D-004 |
| AC-05 | Inspected AI requests contain only current work and explicitly selected authorized project references; unselected and other-project content is excluded. | D-021 |
| AC-06 | Recorded evaluations cover each enabled profile’s scenarios, accuracy, response time, cost, actual retention/training configuration and disclosed exceptions before pilot AI use, against reviewed pass thresholds fixed before the evaluation runs. Select a default; users need no personal API account. AC-27 additionally verifies switching and a local route. [Proposed expansion M03] | D-019–D-022 |
| AC-07 | Cap exhaustion, concurrent calls and retries cannot start requests beyond the available allowance. Cap exhaustion and AI outage preserve work and allow manual GUI workflows. | D-023 |
| AC-08 | A stale draft save cannot overwrite newer work; both contributions remain recoverable for reconciliation. Repeat with a stale AI proposal. | D-016 |
| AC-09 | Only the designated approver approves an exact specification/plan/task package; record actor, time and immutable subject before authorized implementation. | D-005, D-007 |
| AC-10 | Under U-06 A, approver contribution to the exact specification/plan requires another member's recorded review before Gate 1; approver contribution to the exact delivered implementation requires that review before Gate 2. Exercise AI-proposed content applied by the approver and implementation they produced, materially directed or changed through an agent. Missing/unresolved human attribution blocks the affected gate. An approver merely uploading another contributor's unchanged work does not trigger review by itself; an agent identity cannot replace human attribution. | D-006, U-06 |
| AC-11 | A one-word edit to approved content creates an unapproved revision and preserves the old approval. A progress report/comment alone does not revise scope. | D-008 |
| AC-12 | Export content and revision identifiers match the approved package. Editing the export cannot change SDD's official record. | D-010, D-011 |
| AC-13 | Drafting a replacement leaves current authorization effective; the approver can pause/resume it. The GUI does not claim to control external execution. | D-012 |
| AC-14 | Replacement approval prevents new acceptance of an old-only submission. Reconciled work submitted against the latest revision is evaluated normally. History remains visible. | D-008, D-024 |
| AC-15 | The result form records exact version/package references, accountable human contribution/agent-operation declarations separate from submitter/tool identities, per-criterion evidence and protected attachments. Preserve attribution changes and determine review applicability against the exact subject under selected U-06 A; contradictory or unresolved declarations block acceptance until resolved. Submission neither modifies the approved package nor accepts work. | D-006, D-009, D-011, U-06 |
| AC-16 | Missing evidence, wrong delivery version, an unsatisfied required criterion or an unresolved blocking finding each prevents acceptance. No exception action bypasses them except a recorded GOD override (D-026), which is displayed with the acceptance. | D-009 |
| AC-17 | Only an explicit designated-approver decision accepts eligible delivery. Changed code inherits no acceptance. Reported progress or an external green result cannot auto-accept. | D-005–D-009 |
| AC-18 | Race acceptance with replacement approval or approver reassignment: saved decisions remain valid for authority/revision at decision time. Retries do not manufacture decisions. | D-005, D-008, D-016, D-024 |
| AC-19 | Before release acceptance, demonstrate the loader and provenance rules with isolated test records. Before authority handover, load this product's actual seed/evidence once and verify contents, relationships and external provenance through the GUI. Unaccepted drafts or unevidenced verdicts cannot become approved. | D-018 |
| AC-20 | Before release acceptance, demonstrate the supporting GUI and isolated pilot/preview arrangement with test records. After handover, manage a real subsequent SDD change in the stable pilot while testing its candidate separately; acceptance remains distinct from deployment authorization. | D-017, D-018 |
| AC-21 | Recovery drill loses no more than one hour of saved changes and restores GUI use within four elapsed hours of detection. Check sign-in, permissions, records, attachment content/links and decision history. | D-025 |

### Portability and integration criteria

| ID | Observable scenario | Evidence / milestone |
|---|---|---|
| AC-22 | With both toolkits disabled, complete the native GUI loop, including policy references, traceability, archives and manual work during AI outage. | V01–V03; initial release |
| AC-23 | An authorized project archive and task bundle retain stable IDs, content, original decisions/history, findings, evidence bytes and explicit missing objects. Another tool can read them without a toolkit/model service; trusted recovery rejects forged approval authority. | V02/V10; initial release |
| AC-24 | Each toolkit independently enables/disables; all four combinations work with isolated projections. Missing/incompatible tools and disablement preserve core work; late operations cannot mutate core state. | V03; initial release |
| AC-25 | Tested Spec Kit/OpenSpec projections preserve semantic mappings, expose losses and keep native converge/sync/archive actions from changing CyberOS approvals, scope or acceptance. | V04; initial release |
| AC-26 | Start work from the same neutral package with one available agent and continue using another, including tested Cursor/Claude Code profiles where available. Preserve code/patch, IDs, findings, approvals and evidence; generic files work without either wrapper. | V06; initial release independence claim; unavailable coverage remains unverified |
| AC-27 | Use two evaluated inference backends through GUI discovery and validate the selected initial LM Studio and Ollama workstation routes. Check pairing, user/project isolation, observable model/routing and declared assurance, selected context, tokens/listener exposure, storage/tool controls, capabilities, costs and approved policy. Unknown routing or changed configuration cannot retain an unsupported local-only/compliance claim. Switching preserves state; sleeping/disconnected devices leave manual work usable and cannot cause silent fallback or stale-result application. External local-agent use alone does not satisfy this criterion. | V07/V08; initial release independence claim, before enabling each profile and after relevant configuration changes; expanded for selected U-03 |
| AC-28 | Unknown tool/schema/template versions, field loss, conflicts and interrupted migrations fail safely. Pinned supported configurations remain usable or degrade to native/manual work. Original approved subjects survive representation migration unchanged. | V04/V05; before enabling/upgrading an adapter, with release fixtures |
| AC-29 | Trace policy/ADR and criterion through bounded task, check, run and exact delivery. Missing coverage, stale commit, out-of-scope work or blocking findings cannot satisfy acceptance. Capture documentation evidence and a lesson as a proposal without automatically changing policy. | V02/V09; initial release |
| AC-30 | Drafting or approving intent, toolkit archive and deployment cannot manufacture an accepted capability. Show target intent, accepted version and deployed version separately; reconcile overlapping capability changes and keep history. | V09; initial release |

### Staged Spec-as-Source criteria

| ID | Observable scenario | Required stage / source |
|---|---|---|
| AC-31 | The GUI identifies governing specification inputs, generated/transitional/excluded boundaries, rationale and provenance. All work is governed by specifications, and the first proof slice has a bounded plan and criteria before implementation. | Source governance from first GUI; proof scope approved at Gate 1 before dependent work. U-05 selected; detailed mechanism P |
| AC-32 | Regenerate the approved representative slice in an isolated workspace without prior generated code, private chat or undeclared memory/rules/tools/network context. Use approved inputs/configuration bounds and dependencies; retain isolation and generation/output evidence. Satisfy criterion-derived, pre-reviewed deciding checks whose recorded versions the candidate cannot silently replace; independently assess results and record exact-delivery acceptance. | Before live pilot use, alongside existing pre-live requirements. This is a slice proof, not whole-product certification. U-05 selected; detailed mechanism P |
| AC-33 | A repair and an agent/model handoff within declared generated scope survive regeneration without retaining a code-only patch as hidden source. Changed governing inputs or configuration outside approved bounds follow Gate 1; new outputs require matching manifests/checks and Gate 2. Reject a patch or mismatched proof; expose current coverage limits without deleting historical proof/acceptance. Expansion repeats the proof for newly claimed scope. | Proof-slice evidence before pilot use; generated-scope acceptance conditions continue afterwards, with renewed proof at each approved expansion. P validation of U-05 |

### Distribution criteria — v0.3 (proposed, P)

Prefixed `AC-DIST-` so they do not collide with v0.2's AC-01 to AC-33 or the spec's own AC numbers (the spec reaches AC-56).

| ID | Criterion |
|---|---|
| AC-DIST-01 | On empty accounts of the supported target, a person outside the development team installs a release from the operator guide alone, with no SQL editor, database console or hand-edited JSON, and reaches a signed-in first owner and a first project created in the GUI |
| AC-DIST-02 | The install report lists release version, file digests, schema version and configuration digest. It contains no secret (scanned) |
| AC-DIST-03 | Post-install and post-upgrade checks pass: every table has RLS on, and the privilege sweep finds no grant outside the catalog. A seeded undeclared grant makes the check fail |
| AC-DIST-04 | Upgrade from each supported earlier version to the new release preserves every record, decision and attachment digest. A forced failure after apply leaves the old app serving and the restore procedure works |
| AC-DIST-05 | The release verifies against the pinned signer. A tampered archive or a release older than the database is refused before any connection |
| AC-DIST-06 | The release contains no CyberOS records, other-module code or CyberSkill value. Checked by a manifest diff in the release job |
| AC-DIST-07 | A packet capture of a running installation shows no call to a CyberSkill host |
| AC-DIST-08 | The first-owner step works once, is recorded as a decision, and is refused once an S exists |
| AC-DIST-09 | CyberSkill's own CyberOS installation is upgraded from a published release with these same checks (D-035) |

**Order (H, DEC-157):** 1.0 follows the pilot release and readiness R1 to R7. R2 (no SQL, console or hand-written JSON in the last three changes) and R7 (a release of SDD accepted at Gate 2 and deployed, recovery rehearsed once) overlap with AC-DIST-01 and AC-DIST-04 and are evidence for them (PRG-1031).

### Key and application criteria — v0.4 (proposed, P)

Prefixed `AC-KEY-` and `AC-APP-` so they do not collide with earlier numbers.

| ID | Criterion |
|---|---|
| AC-KEY-01 | While member keys are not allowed for a profile, a member's attempt to save or use a key for it is refused and stores nothing; allowing them is recorded as S's decision naming the profile and the unchecked provider settings |
| AC-KEY-02 | With member keys allowed, a member's request uses that member's key, reserves nothing against the shared cap and records the key source and reported usage; a member without a key uses the organization's key under the cap; with neither, the request is refused as unavailable and manual work continues |
| AC-KEY-03 | A saved key, the organization's or a member's, is never returned by any screen or API answer, and is absent from exports, bundles, archives, diagnostics and logs (scanned); a member's key is gone after that member's admission ends |
| AC-KEY-04 | A request never uses another member's key, and a key never makes available a provider or model that is not an enabled catalog profile |
| AC-APP-01 | On macOS and on iOS a member enters the installation's address, signs in with a Google work account through the system's browser session and completes the same journey as in the browser |
| AC-APP-02 | An address that is not HTTPS is refused. A capture of a running application shows connections only to the entered address and the identity provider, and none to a CyberSkill host |
| AC-APP-03 | After sign-out or removal of the application no record, attachment or draft of the installation remains on the device |

## 10. Decision closure and readiness inputs

The recorded decision set U-01–U-06 is resolved: optional export/diagnostic toolkits, delegated administration, workstation inference now/shared host later, staged Spec-as-Source adoption and contribution-based own-work review. This resolves the questions asked; it does not claim that detailed feasibility or all future design choices are established. Do not re-ask these selections or interpret them as baseline acceptance.

**U-06 — AI-assisted human contribution: user selected A, contribution-based review.** D-006 applies to accountable human contributions defined in §3, including AI-assisted specification/plan content and implementation. Missing/unresolved attribution blocks the affected gate; approver contribution requires another member's review of the exact subject, or a recorded GOD override (D-026). Mere upload, comments, progress or administration alone do not count. This preserves the selected review boundary while external declarations remain subject to human assessment. B (submission also triggers review) and C (review every package/delivery) were not selected. Baseline acceptance remains outstanding.

**Current readiness assessment:** ready for the human baseline decision. No further product choice has been identified that must precede that decision; the inputs below retain their stated readiness points and are not assumed resolved. Acceptance permits detailed engineering planning only. Implementation still requires the exact package's Gate 1, and runtime feasibility, recovery and operational readiness remain unproven.

| Readiness input | Resolution point and boundary |
|---|---|
| Workstation runtimes/models, OS/hardware coverage and support ownership | Engineering evaluates actual LM Studio/Ollama configurations and documents installation, pairing, updates, limits and availability before enabling the pilot route; the user’s existing installations are not assumed inspected or compliant |
| Bridge transport and authorization design | Detailed engineering plan before Gate 1; uphold project/context restrictions, protected local credentials, no silent fallback and manual GUI availability |
| Workstation assurance and prompt/output retention | Engineering proposes observable controls and limitations before affected Gate 1; Stephen determines acceptable assurance, local retention/access/cleanup and any explicit exception before protected-context use/profile enablement. D-022 and U-03 remain unchanged; no trust exception is assumed |
| External decision/evidence custody and review roster | Before the first Gate 1, identify durable storage, custodian/backup and actual project approver plus any other member needed for own-contribution review. Preserve exact accepted bytes before later edits. No storage/commit action or automatic peer assignment is authorized here |
| Future shared CyberSkill host | A later scoped plan with host/operator/cost and migration evidence; no present provisioning, expenditure, date or automatic retirement of workstation connections |

Other inputs remain at their original readiness points: Stephen supplies actual pilot identities/assignments, budgets/currency/reset period and service authorizations. Engineering proposes framework, schema/APIs, attachment limits, concurrency, concrete export representation and verification commands within these contracts. The operating plan names recovery coverage/operator/costs and accounts/regions/plans. Provider evaluation selects eligible models; the detailed plan names the first regeneration slice and next bounded expansion before Gate 1. Select the real follow-on SDD change from pilot work, not invented future modules.

**U-07 to U-19 — self-hosted distribution (v0.3).** Stephen answered on 2026-10-20 ("On 3 (the baseline): A"): the recommendation of every input below is accepted, except U-11, which had no recommendation and stays open with him. U-12 was drafted as depending on U-11; its answer fixes only the enforcement mechanism, and the contract's content stays with U-11.

| ID | Question | Options (main trade-off) | Recommendation and answer |
|---|---|---|---|
| U-07 | Which hosting does 1.0 support? | **A** The customer's own Supabase Cloud project + Vercel project, the stack CyberOS runs and tests on (D-003). Least new work, but ties customers to two vendors. **B** A plus the web app as an OCI container image for any Node host (still Supabase Cloud). Wider reach, one more artifact to test. **C** Fully self-hosted, Supabase self-hosted or plain Postgres on the customer's servers. Widest reach, but Auth and Storage parity is unproven and the test matrix is largest | **A** for 1.0; B when a named customer needs it; C only after a parity evaluation. **Answered: A as recommended, Stephen 2026-10-20** |
| U-08 | In what form is the app delivered? | **A** Built output only (prebuilt deploy bundle or image). Keeps DEC-103's "CyberOS code never in a release" closest, though server bundles are still readable. **B** Source included under the proprietary licence. Customers can patch and audit, with the most IP exposure. **C** A, with source available on request or in escrow under the licence | **A** for 1.0, with C left to the licence terms (U-11). **Answered: A as recommended, Stephen 2026-10-20** |
| U-09 | How is the first owner created without SQL? | **A** The owner's email is set in installation configuration and admitted on their first verified sign-in while no S exists. Simple, and relies on the identity provider's email verification. **B** A one-time setup secret printed by the installer and entered on a first-run page. Works whatever the email, but the secret must be handled. **C** An installer command using the service key. No GUI step, but still a privileged console step | **A**, recorded as a decision row and closed after use. **Answered: A as recommended, Stephen 2026-10-20** |
| U-10 | Which sign-in methods does 1.0 support? | **A** Google work accounts only, domain configured (D-015). No new auth work, but excludes non-Google organizations. **B** A plus Microsoft Entra ID. Wider reach, more testing. **C** A plus email magic link. Easiest for anyone, weaker identity assurance | **A** for 1.0; B as the first addition. **Answered: A as recommended, Stephen 2026-10-20** |
| U-11 | Licence terms, Stephen's to set | Inputs needed: licence type; fee model and price; term and renewal; scope (one organization per installation? number of users or projects?); permitted use, modification and internal hosting; source access and escrow (U-08 C); warranty and liability; support and update entitlement (U-13); governing law; termination and the customer's data afterwards (D-033); whether one set of terms also closes `kit-licence` | No recommendation on the terms themselves. Recommend counsel drafts one set covering kit and module, before the first outside release (as DEC-123 requires for the kit). **Open with Stephen: licence terms to be set by him** |
| U-12 | How is the licence enforced? | **A** Contract plus channel access only (no grant, no new releases). Nothing in the app, and D-033 holds. **B** A signed licence file checked offline by the app (organization, expiry). Some technical control, more code and support cases. **C** Online activation. Strongest control, but breaks D-033's no-call rule | **A** for 1.0. **Answered: A as recommended, Stephen 2026-10-20** |
| U-13 | Support and version window | **A** Latest release only. **B** Latest two minor versions, with security fixes on both. **C** Long-term-support lines. Channel: email `info@cyberskill.world` (DEC-131) or a ticket system. Response times belong in U-11 | **B**, with email support in business hours. **Answered: B as recommended, Stephen 2026-10-20** |
| U-14 | Who performs upgrades? | **A** The customer's operator with the installer (D-030). **B** CyberSkill performs them under a support agreement, which conflicts with D-033's no-credential rule | **A**; assisted sessions over screen share only, the customer's hands on the keys. **Answered: A as recommended, Stephen 2026-10-20** |
| U-15 | Do D-025's recovery targets (1 h loss, 4 h restore) bind customer installations? | **A** No. The package provides export, restore and a drill procedure, and the targets are the operator's choice. **B** Yes as a product guarantee, which CyberSkill cannot meet without operating the installation | **A**. **Answered: A as recommended, Stephen 2026-10-20** |
| U-16 | AI in a fresh installation | **A** Off. The customer's S adds its own profiles. **B** A plus CyberSkill-published guidance listing evaluated profiles (D-020 evidence), as documentation only. **C** A preconfigured default profile, which needs the customer's provider account anyway and conflicts with D-019's policy holder | **B**. **Answered: B as recommended, Stephen 2026-10-20** |
| U-17 | DEC-102 said outside organizations get a read-only view, the interactive GUI only through hosted multi-tenant, and self-hosting (its option B) was declined. DEC-157 now chooses self-hosting. How is DEC-102 recorded? | **A** A decision row narrowing DEC-102 (self-hosted installations may run the full GUI; the kit-only read-only path stays). **B** DEC-102 superseded entirely | **A**, recorded when v0.3 is accepted. **Answered: A as recommended, Stephen 2026-10-20** (the row is written by an analyst session; not yet recorded) |
| U-18 | Can a kit-only project (for example gam, DEC-106) import its repository records into a new installation? | **A** Out of 1.0: start empty, records stay in the repository. **B** An import tool in 1.0, which needs D-018-style provenance checks per customer | **A**. **Answered: A as recommended, Stephen 2026-10-20** |
| U-19 | Form of the accepted v0.3 | **A** As for v0.2: after the content is settled, a merged full text (v0.2's subject plus these clauses, nothing removed) is frozen by SHA-256 in `baseline-v0.3.md`. **B** This delta document frozen on its own and read with v0.2 | **A**, so one file holds the governing baseline. **Answered: A as recommended, Stephen 2026-10-20** (merged text prepared in `docs/product/baseline-v0.3.md`) |
| U-20 | Whose key does a bring-your-own-key profile use? | **A** The organization's key only, held by S. Closest to D-019; a member cannot use their own account. **B** Each member's own key only. Conflicts with "not required" and leaves the shared cap without effect. **C** Both: the organization's key by default, a member's own where S allows it for that profile | **C**. **Answered: C, Stephen 2026-11-19 (DEC-288)** |
| U-21 | What kind of macOS and iOS applications? | **A** Shells around the web application: one place for every screen change, days of work, a public store listing may be refused. **B** Native applications: best experience, every screen written twice more | **A**. **Answered: A, Stephen 2026-11-19 (DEC-287)** |
| U-22 | How do the applications reach users in 1.0? | **A** TestFlight and direct distribution to named testers. **B** Public App Store and Mac App Store listings, which a shell may not pass | **A**. **Answered: A with U-21, Stephen 2026-11-19 (DEC-287)** |

## 11. Critical review, amendments and risks

Severity concerns acceptance/design readiness, not an observed production incident. **High** needs amendment or explicit resolution before baseline acceptance; **Medium** needs bounded requirements before affected design/use; **Low** concerns document/process precision. There is no asserted Critical finding. Textual findings have high confidence; proposed solutions have medium confidence; runtime feasibility/cost/interoperability/recovery remain unverified.

| Finding | Severity | Evidence and disposition in this proposal |
|---|---|---|
| F01 Provider/agent coupling | High | Earlier D-019/D-020 formulation picked one service/model without interchangeable contracts. Current user direction requires independence; §8 separates profiles/default from domain state. Actual switching tests remain |
| F02 Content export without complete portable state | High | Original handoff covered approved content/IDs, not all decisions/history/evidence. §6 adds neutral state/archive/provenance and trusted restore; export rights were selected at U-04 and still require implementation/validation |
| F03 Undefined toolkit authority | High | Spec Kit converge can add tasks; OpenSpec sync/archive can change specs [K02, O01–O02]. §7 isolates projections and excludes direct core writes; user selected optional adapters |
| F04 Policy/ADR/docs/learning gaps | High | The seminar includes these [S03, S07]. §§4–6 add lightweight records/readiness; lessons propose rather than silently activate policy |
| F05 Incomplete criterion-to-run trace | High | Criterion evidence links alone omit bounded checks/runs [S04–S05]. §§6/9 require procedure, expected/actual outcome and exact delivery; human evidence assessment remains |
| F06 Confused target/accepted/deployed truth | High | Maintained source/capability concepts [S02, O01] do not equate newest intent with delivered software. Separate views and overlapping-change reconciliation are proposed |
| F07 Overstated decision closure | High | Earlier text said no product decision remained. Recorded U-01–U-06 choices are resolved and setup/engineering inputs remain explicit; selections do not accept the whole baseline |
| F08 Method/gate enforcement mismatch | Medium | Seminar phase approvals and GitHub controls include presenter-specific proposals [S03, S06]. Retain two human gates and disclose external enforcement limitations |
| F09 Local routing/security/cost gaps | Medium | Actual provider/harness routes differ [A01–A04]. §8 separates cloud hosting from private inference, rejects silent routing and scopes managed spending |
| F10 No upstream compatibility lifecycle | Medium | Commands/templates/schemas vary [K01–K04, O01–O04]. §7 adds pins, probes, fixtures, migrations and fail-safe behavior; no certified support matrix yet |
| F11 Initial scope and recovery feasibility | Medium | Complete GUI already includes substantial governance/AI/recovery; added portability/regeneration increases effort. Preserve commitments, sequence scoped work, estimate after acceptance and demonstrate recovery |
| F12 Obsolete supplied instruction paths | Low | The referenced `.cyberos` entry/gate/memory files are absent in this new-product checkout. No missing gate was run or reported passed; do not recreate prior runtime to satisfy a stale reference |
| F13 Incorrect destination assumption | High | An earlier analyst proposal chose spec-anchored as destination. The user clarified Spec-as-Truth / Spec-as-Source; §1 corrects it. The slide presenter's default is not CyberOS policy [S02] |
| F14 Missing regeneration contract/proof | High | A living specification/tool install does not prove regeneration [S02, K01]. §5 proposes declared inputs/scope/manifests and clean proof under selected staged adoption |
| F15 Code-only repair knowledge | High | A permanent manual patch undermines source authority. Generated-scope repairs must survive regeneration; unchanged sufficient inputs may be retried, changed scope follows Gate 1 |
| F16 Truth versus determinism/correctness | Medium | Source authority does not prove behavior or byte-identical AI output. Preserve exact candidates, independent checks and renewed delivery evidence |
| F17 Unbounded maturity claims | Medium | User selected a proof slice before pilot and later expansion. Coverage inventory separates generated/transitional/excluded areas; never label the entire product achieved from one slice |

### External review reconciliation — 2026-09-30

Both supplied reports reviewed the exact previous bytes of this v0.1 proposal: SHA-256 `f795a786fb0bd77747afa9b46357afd469cd9b8fbb48712f0b02602f9e7afad6`. The [Claude review](baseline-review-claude.md) and [Cursor review](baseline-review-cursor.md) are advisory evidence, retained unchanged. Their model identities are self-reported. The drafting agent checked their findings against the baseline, relevant primary documents and independent analytical cross-checks; this is not D-006 human review or acceptance. The original `reviewed` date denotes document review, not an approved gate.

| External finding | Reconciled severity / disposition | Amendment, limitation and readiness point |
|---|---|---|
| IR-02 / BA-R1: AI-assisted own contribution | **High finding — resolved in the proposal by selected U-06 A** | §§3–4/9 define human contribution, exact-subject review and blocked gates for missing/unresolved attribution. Mere submission does not trigger review. Runtime enforcement is still unimplemented and untested; this disposition is not acceptance of the baseline |
| IR-01: lasting regeneration eligibility | **Medium — partially valid** | Existing repair rules/AC-33 already required regeneration; the claim that nothing preserved it was too broad. §§4–5/AC-33 now explicitly link exact manifest/check evidence, current coverage and Gate 2. Historical proofs/acceptance are preserved. No separate E1 choice is needed to reaffirm U-05; manual evidence remains a human-assessed claim |
| IR-04 / BA-R2: hidden inputs and validation independence | **Medium — partially valid** | §§4–5/AC-32 bound governing generation inputs, permitted variation and deciding checks. No mandatory fresh machine/person or blanket network ban; a second authoring pass alone is insufficient. Governing changes renew Gate 1; approved agent/model alternatives need new output evidence. Proof mechanics before affected Gate 1 |
| IR-03 / BA-R3: locality and retention assurance | **Medium — verified vendor hazards; proposed impossibility overstated** | §8 distinguishes observation/report/attestation and configuration drift, bounds inference requests, and requires local storage policy. Pairing/localhost does not prove locality; returned-tool rejection cannot undo prior server actions. Protected-use assurance/retention remains a Stephen policy input after a concrete design, before enablement; no managed-device mandate is inferred |
| IR-05: late proof | **Medium delivery risk — recommendation** | §5 makes early representative proof a planning recommendation and clarifies the pre-pilot deadline. Requiring all unrelated packages to wait before Gate 1 would add an unselected stage lock; not adopted |
| IR-06: Supabase recovery | **Medium engineering risk — mostly already required** | §8 adds daily-backup, Storage-object and restore-downtime evidence [A08]. Preserve 1h/4h targets; compare costed PITR/equivalent designs before setup. E5 purchase selection is premature; no spend approved |
| IR-07: durable pre-SDD records | **Medium readiness gap — partially valid** | §§1/10 add exact-byte preservation and named custody before reliance/first Gate 1. Existing D-018 already requires provenance and handover checks. Untracked pending content is not itself a failed gate. A mandatory pre-acceptance commit/new log is not justified or authorized |
| IR-08: adapter execution boundary | **Medium clarity gap** | §7 defines probe subjects and declared-versus-observed compatibility; tool execution stays external. No new sandbox or mandatory server-side hosting is inferred. Physical location remains engineering work before Gate 1 |
| IR-09(a–f) / BA-R4: source/mapping precision | **Low, except pre-evaluation thresholds are Medium readiness** | §7 corrects non-goals mapping; §8 records vendor-support/BYOK limits and prior thresholds; §12 pins notes and clarifies source snapshot versus release. BA-R4's release-mislabel claim overlooks the existing explicit source/release disclaimer. The old blanket statement that no independent audit ran is clarified to distinguish these AI document reviews from unrun human/runtime verification |

Confidence is **high** for matched text, hashes and directly documented vendor/source behavior; **medium** for proposed controls and sequencing; runtime assurance, implementation effort, compatibility, evaluation results and recovery remain unverified. These amendments operationalize selected directions or are marked proposals/readiness inputs. The seminar supports source authority and criterion-linked evidence; it does not mandate these exact fields, a particular proof environment, a paid recovery plan or new human gates. Neither review authorizes acceptance, and the Cursor report's phrase “accepted planning risk” is not adopted.

The amendment table retains earlier wording where useful, so consolidation does not silently rewrite the rationale. All detailed replacements remain part of this pending baseline.

| ID | Earlier wording or omission | Consolidated treatment and rationale |
|---|---|---|
| M01 | “No unanswered product decision remains in this package.” | Keep historical selections, U-04 A and U-03 B now/A later; distinguish resolved questions from unverified engineering/setup inputs and baseline acceptance |
| M02 | “Use one centrally funded/administered CyberSkill AI service; users supply no API credentials.” | Keep organization policy/cloud budgets and no required personal paid-provider accounts; allow approved user-operated local runtimes and local pairing/tokens under U-03 |
| M03 | “Select one provider/model through a recorded evaluation of representative SDD scenarios, accuracy, response time, cost and data requirements.” | Evaluate eligible profiles/default and switching, including a local route; expand AC-06 explicitly without claiming a selected model |
| M04 | “Copy/download the approved specification, plan, task scope, criteria and revision identifiers.” | Add complete authorized state/evidence portability and trusted provenance; do not imply general result import |
| M05 | “Origin, reporter/uploader, subject/version/criterion references, protected file or reference and preserved submitted content” | Add check/run/procedure/environment/result/integrity metadata; structural links alone do not prove coverage |
| M06 | “Prepare the specification, acceptance criteria, implementation plan and bounded task scope as one revision package.” | Add policy/ADR/change-boundary/check/documentation references within the same combined Gate 1 |
| M07 | Accepted capability view absent | Separate approved future intent, accepted capability and deployment; toolkit archive cannot promote acceptance |
| M08 | Discovery/plan/review without explicit policy/learning | Add phase readiness, documentation evidence and lessons as proposals while retaining two gates |
| M09 | “general structured result-file import” excluded | Retain exclusion; selected toolkit adapters export/diagnose, with manual return/reconciliation |
| M10 | “export format and setup method” delegated to engineering | Bound engineering by explicit artifact/state/adapter/migration contracts; retain choice of implementation |
| M11 | Vercel/Supabase/Google platform choice | Retain stack; add a separate private local-inference route and honest runtime/offline limits |
| M12 | Remaining inputs described as not product-policy decisions | Separate genuine engineering inputs from administrative/local-route decisions |
| M13 | No toggle/round-trip/tool-switch compatibility criteria | Add AC-22–30; retain original milestones/IDs and disclose expanded first-increment scope |
| M14 | Earlier analyst text selected spec-anchored and did not require regeneration | Correct destination to the user's Spec-as-Source target with selected staging; add AC-31–33 and source/repair/proof rules |
| M15 | Gate 2: “Every required criterion has matching evidence”; patch: “Diagnostic/provisional” | Require exact generated-output manifest/check evidence; patches and mismatched proofs cannot satisfy Gate 2. Link coverage to applicable configuration while preserving history. IR-01 |
| M16 | AC-15 named package/evidence but no implementation contributors | Record accountable human contributions/operators separately from submitter/tool. The user selected contribution-based review at U-06 A; §§3–4 and AC-10/15 apply it without making mere submission a trigger. IR-02 / BA-R1 |
| M17 | Source set “potentially including … declared generation/build inputs”; “independent validation” | Require governing generation contract and declared variation; pre-reviewed deciding checks and controlled hidden inputs. Model switching inside approved bounds still needs fresh evidence, not automatic Gate 1. IR-04 / BA-R2 |
| M18 | “Verify the actual loaded model, route and data egress” | Distinguish observable facts from runtime reports/attestations; invalidate unsupported current claims on drift, define inference-only requests and require approved local-retention/assurance policy. IR-03 / BA-R3 |
| M19 | “After explicit acceptance … preserve the accepted content and human verdict”; numbered proof deadline | Bind acceptance to exact bytes and establish durable bootstrap custody; clarify proof may run early without an extra gate. No commit or artifact creation authorized. IR-05 / IR-07 |
| M20 | `probe` “availability/compatibility”; OpenSpec rationale/non-goals → `proposal.md` | Probe adapter/declared format contract without implying workstation inspection or upstream execution; map native non-goals to design where present and preserve other data in sidecars. IR-08 / IR-09(b) |
| M21 | “source package 1.13.2”; limited runtime evidence; evaluation without fixed thresholds | Clarify unreleased commit versus release, add directly verified routing/storage/vendor/recovery constraints, and set thresholds before runs. Preserve existing dates, owners, targets and spending authority. IR-06 / IR-09 / BA-R4 |

Preserved commitments include Stephen Cheng, preparation date 2026-09-30, the new product/GUI-first scope, Vercel/Supabase/Google, admission/membership roles, own-contribution review, two gates, exact-delivery/no-waiver acceptance, revision/pause/supersession, manual external work/results, isolated preview/stable pilot, provenance handover, context/privacy/spending requirements and 1-hour/4-hour recovery. No delivery date or staffing promise is invented.

Residual risks are mapping loss, unsupported model features, manual evidence authenticity, stale external copies, third-party egress, outside-tool billing, migration failure, correlated code/test generation errors, partial source coverage and increased first-release work. Mitigate with explicit loss/provenance reports, least privilege, human assessment, pinned tested configurations, portable checkpoints, independent checks and evidence-based readiness. None establishes that an untested implementation is safe or complete.

### Distribution risks — v0.3

v0.2 has no numbered risk register (its risks are findings F01 to F17 in §11); these distribution risks keep the identifiers R-10 to R-17 under which they were drafted.

| ID | Risk | Mitigation | Residual |
|---|---|---|---|
| R-10 | Customer misconfiguration (exposed service key, RLS off, wrong OAuth domain) | Verified configuration and post-checks (D-029, D-034) | Settings outside the package remain the customer's |
| R-11 | A failed migration on a database CyberSkill cannot see | Guard, dry run, backup first, forward-only with restore (D-030) | Diagnosis depends on customer-supplied output (D-033) |
| R-12 | Signing-key compromise reaches every installation | Protected environment, tag ruleset, offline verification (D-028) | `kit-key-custody` still open (DEC-123). Tags held by one person (DEC-112) is also a continuity risk |
| R-13 | Licence terms delay the first outside release | U-11 named as a precondition | Calendar risk, Stephen's |
| R-14 | Support load across versions and hosts | One hosting target (U-07 A), two-version window (U-13 B), both answered | Grows with each customer |
| R-15 | IP exposure through delivered code | Built output only (U-08 A) plus contract (U-11, open) | JavaScript server bundles stay readable. Protection is mainly contractual |
| R-16 | Vendor changes (Supabase, Vercel, Google OAuth) break installations CyberSkill does not run | Release notes, pinned CLI versions (pilot guard uses `supabase@2.119.0`, OPS-PILOT-0083-0085-20261019) | Customers on old releases are exposed until they upgrade |
| R-17 | SDD's process cost is too high for outside teams | Readiness R3 and R4 before 1.0 (PRG-1031) | Unmeasured until a second team uses it |
| R-18 | The identity provider refuses sign-in inside an embedded web view | Sign-in in the system's browser session (D-037) | Carrying the session into the shown GUI is unproven until built |
| R-19 | Stored provider keys raise the cost of a server compromise | Server-side only, never returned, never exported, removed when admission ends (D-036, AC-KEY-03) | A compromised server can still use the keys it holds |
| R-20 | A store refuses a shell application | TestFlight and direct distribution first (U-22 A) | No public listing in 1.0 |
| R-21 | A member's own provider account trains on or retains content | Off by default; S's recorded decision per profile (D-036, D-022) | Not checkable by the organization |

## 12. Evidence, limitations and validation

The seminar's 19 slides and published speaker notes were read directly on 2026-09-30 using its browser-rendered overview and published assets. The web search/open service failed to retrieve the slide URL; direct HTTP to the root/assets succeeds while deep links can return a 404 app shell. The slide-5 compiled asset `assets/md-DEFOkE4d.js`, not the route's HTML, hashes to `33d37759b04f534b527bfe9063ee1e4a483de39ce228c5243eecc054b1f527f2`. The published notes bundle `assets/index-BwOMsGEJ.js` hashes to `2062d34486609f6a4795c40ba4d7b31f6d1eb3b1c783ffbfc33a5bcd6bd96c37`. Both were re-fetched during external-review reconciliation. The unseen underlying lesson/demo was not reviewed; no content is inferred from it.

Source copies are not kept in the repository after this consolidation. Links and exact toolkit research commits remain below. Source observations are not installation tests or proof of account availability, licensing, policy configuration or runtime compatibility. Upstream HEAD/package source versions are not claims about the latest released package.

| Evidence | Primary source and supported scope |
|---|---|
| S01 | [Slides 1–4 / overview](https://ubt-global-software.github.io/seminar-sdd/overview): versioned intent, measurable acceptance and scope/divergence risks; no mandated product stack |
| S02 | [Slide 5](https://ubt-global-software.github.io/seminar-sdd/5): distinguishes spec-first, spec-anchored and spec-as-source; the level depends on practice. CyberOS chooses the latter destination, not the presenter's default |
| S03 | [Slides 6–8](https://ubt-global-software.github.io/seminar-sdd/7): constitution/spec/plan/tasks/implement/verify, roles and clarification; not identical to CyberOS's combined two gates |
| S04–S05 | [Bounded tasks](https://ubt-global-software.github.io/seminar-sdd/9), [criterion/test/result/commit trace](https://ubt-global-software.github.io/seminar-sdd/10): specific checks and fresh version-linked evidence; agent claims alone are insufficient |
| S06–S08 | [Enforcement](https://ubt-global-software.github.io/seminar-sdd/11), [roles/docs/learning](https://ubt-global-software.github.io/seminar-sdd/12), [maintenance](https://ubt-global-software.github.io/seminar-sdd/13): notes label concrete GitHub, designer/PR and triage arrangements as team proposals, not universal mandatory controls |
| S09–S10 | [Tool comparison](https://ubt-global-software.github.io/seminar-sdd/14), [starting small](https://ubt-global-software.github.io/seminar-sdd/18): tools assist artifacts; governance remains separate and choosing a toolkit is not a prerequisite. Version-specific command comparisons need current qualification |
| K01 | [Spec Kit persistence](https://github.com/github/spec-kit/blob/2c0a57abe1e7383a864c7d5e4dfa2457d7537734/docs/concepts/spec-persistence.md), [evolving specs](https://github.com/github/spec-kit/blob/2c0a57abe1e7383a864c7d5e4dfa2457d7537734/docs/guides/evolving-specs.md): persistence/mutation strategy is a team choice; living specs alone do not certify generation |
| K02 | [Spec Kit converge](https://github.com/github/spec-kit/blob/2c0a57abe1e7383a864c7d5e4dfa2457d7537734/templates/commands/converge.md): current artifacts constrain assessment; tasks can be appended; not human acceptance or proof of executed tests |
| K03 | [Spec Kit integrations](https://github.com/github/spec-kit/blob/2c0a57abe1e7383a864c7d5e4dfa2457d7537734/docs/reference/integrations.md): Cursor/Claude Code, multi-install constraints and default-sensitive extensions/templates; forced changes can replace modified files |
| K04 | [Spec](https://github.com/github/spec-kit/blob/2c0a57abe1e7383a864c7d5e4dfa2457d7537734/templates/spec-template.md), [plan](https://github.com/github/spec-kit/blob/2c0a57abe1e7383a864c7d5e4dfa2457d7537734/templates/plan-template.md), [tasks](https://github.com/github/spec-kit/blob/2c0a57abe1e7383a864c7d5e4dfa2457d7537734/templates/tasks-template.md), [constitution](https://github.com/github/spec-kit/blob/2c0a57abe1e7383a864c7d5e4dfa2457d7537734/templates/constitution-template.md): native artifact structures do not carry all CyberOS governance |
| O01 | [OpenSpec concepts](https://github.com/Fission-AI/OpenSpec/blob/c879d13d5f5d045c532a08523316d2d74f2db99a/docs/concepts.md), [workflows](https://github.com/Fission-AI/OpenSpec/blob/c879d13d5f5d045c532a08523316d2d74f2db99a/docs/workflows.md): current capabilities, changes/deltas and synchronization/archive |
| O02 | [OpenSpec commands](https://github.com/Fission-AI/OpenSpec/blob/c879d13d5f5d045c532a08523316d2d74f2db99a/docs/commands.md): verify does not block archive; incomplete tasks can warn rather than prohibit archival. Neither status is a CyberOS gate |
| O03 | [Schema](https://github.com/Fission-AI/OpenSpec/blob/c879d13d5f5d045c532a08523316d2d74f2db99a/schemas/spec-driven/schema.yaml), [customization](https://github.com/Fission-AI/OpenSpec/blob/c879d13d5f5d045c532a08523316d2d74f2db99a/docs/customization.md): schema/configuration affect artifact dependencies |
| O04 | [Supported tools](https://github.com/Fission-AI/OpenSpec/blob/c879d13d5f5d045c532a08523316d2d74f2db99a/docs/supported-tools.md), [team workflow](https://github.com/Fission-AI/OpenSpec/blob/c879d13d5f5d045c532a08523316d2d74f2db99a/docs/team-workflow.md): agent-specific files/commands differ; Markdown conventions do not enforce Git operations |
| A01 | [Cursor API keys](https://cursor.com/help/models-and-usage/api-keys): custom-key feature limitations and backend routing; Cursor ZDR does not cover BYOK; arbitrary local-model operation not established by this page |
| A02 | [Claude Code integrations](https://code.claude.com/docs/en/third-party-integrations), [gateways](https://code.claude.com/docs/en/llm-gateway): configuration/credential/routing requirements and explicit lack of Anthropic support for non-Claude gateway models; endpoint changes do not guarantee equivalent behavior or billing |
| A03–A04 | [Ollama OpenAI compatibility](https://docs.ollama.com/api/openai-compatibility), [Anthropic compatibility](https://docs.ollama.com/api/anthropic-compatibility): partial APIs, local/cloud routing, model-defined effort, stateless Responses and local authentication limitations |
| A05 | [LM Studio local server](https://lmstudio.ai/docs/developer/core/server), [API quickstart](https://lmstudio.ai/docs/developer/rest/quickstart): local/network serving and compatibility APIs; authentication is optional and API tokens are supported; canonical workflow state cannot depend on its stateful-chat IDs |
| A06 | [Ollama authentication](https://docs.ollama.com/api/authentication): local API requires no authentication and can also invoke cloud models; local endpoint placement alone does not establish authentication or local-only inference |
| A07 | LM Studio [LM Link](https://lmstudio.ai/docs/developer/core/lmlink), [chat API](https://lmstudio.ai/docs/developer/rest/chat), [MCP](https://lmstudio.ai/docs/developer/core/mcp) and [authentication](https://lmstudio.ai/docs/developer/core/authentication): remote execution through localhost, native chat storage default, request-selected downstream tools and optional runtime tokens; none proves the pilot devices' actual configuration |
| A08 | [Supabase backups](https://supabase.com/docs/guides/platform/backups): daily backup cadence, PITR option, database backup exclusion of Storage object bytes and restoration downtime. Recovery design/cost and actual 1h/4h performance remain unverified |

Research pins: `github/spec-kit@2c0a57abe1e7383a864c7d5e4dfa2457d7537734`, commit 2026-09-29T16:06:07Z, source package `1.0.14.dev0`; `Fission-AI/OpenSpec@c879d13d5f5d045c532a08523316d2d74f2db99a`, commit 2026-09-29T21:42:57Z, whose `package.json` version field is `1.13.2`. The OpenSpec pin is an unreleased source snapshot, [38 commits after release v1.13.2](https://github.com/Fission-AI/OpenSpec/compare/v1.13.2...c879d13d5f5d045c532a08523316d2d74f2db99a) at `db2309783547a14e150dbcbfc19120e4028446c3`; archive code/schema differ, while cited command docs were read at the pin. Neither artifact was executed. These research pins do not select production dependencies or establish released-package compatibility.

Proposed validation groups retain their review identifiers:

| ID | Planned check |
|---|---|
| V01 | Original GUI/access/gate/concurrency criteria at their original milestones; exercise U-06 A with manual/AI contributions, exact-subject peer review, missing/conflicting attribution and mere uploader cases. Also verify U-04 project settings/export rights and deny ordinary-member administration or project-approver changes to organization policy, catalogs and shared budgets through GUI/direct requests |
| V02 | Criterion/task/check/run/exact-delivery trace, missing coverage, wrong commit, mutable attachment and complete archive content |
| V03 | Four toolkit configurations, unavailable tools, disable in flight and unchanged native authority |
| V04 | Semantic mapping fixtures, rename/delete, unknown fields, losses, two-tool conflicts and shared-file collisions |
| V05 | Unsupported upstream schema/template, malicious instructions, migration failure/rollback and preserved decision subjects |
| V06 | Same-package Cursor/Claude Code/generic handoff with code/patch, IDs, open findings and retained access; include any selected local-model coding-agent profile and disclose vendor support. Absent coverage stays unverified |
| V07 | Two evaluated discovery backends; exercise LM Studio/Ollama through the authenticated workstation route and any enabled cloud profile. Check model/routing evidence and assurance limits, capabilities, selected context, isolation, runtime auth/listener exposure, storage and approved local-log policy |
| V08 | Configuration drift, LM Link/known remote models, hidden/unknown routing, storage defaults and tool/MCP request rejection; distinguish observed refusal from properties the connector cannot independently establish. Also profile changes, sleep/disconnect/unload, pairing revocation, stale results, retries, endpoint permissions, preserved manual GUI and no silent fallback |
| V09 | Policy/ADR/docs/lessons, defect/gap/change, overlapping capabilities and target/accepted/deployed separation |
| V10 | Complete exports enforce the U-04 project-approver and membership boundaries and remain readable without toolkits/providers; trusted restore rejects forged authority and missing evidence |
| V11 | Measured records/files/permissions/history recovery within 1h loss/4h restoration; distinct real handover/adoption evidence |
| V12 | Staged coverage, representative clean regeneration/repair/handoff, declared memory/rules/tools/network controls and protected deciding checks. Reject patched candidates and mismatched proof; test input/profile changes within/outside approved bounds, dependency unavailability and preservation of historical acceptance |

Documentation checks cover unique AC-01–33 identifiers, explicit amendments, decision references, local links, pending status, dates/owner and the two gates. Reconciliation matched both reports to the original subject hash and directly rechecked relevant primary evidence; it changed this proposal only and preserved both supplied reports. A temporary recovery copy outside the repository protects earlier consolidated files but is not the durable bootstrap record. No separate validation artifact is required. The supplied independent AI document reviews have run; application/adapter/generation tests, model evaluations, recovery drills and independent human execution review have not. No baseline approval, implementation, provisioning, spending, commit, push, merge or deployment is recorded.
<!-- END ACCEPTED SUBJECT: BASELINE-SDD-001 v0.4 -->
