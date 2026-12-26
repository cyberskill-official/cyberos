---
id: BASELINE-SDD-001
version: 0.15
status: accepted
acceptance_scope: detailed-engineering-planning
reviewed: 2026-12-26 (independent agent reviews of the delta and the merged text by a45ee3f606dca681e, with revision v0.49: candidate 1 at d6358aa04 ran the merge byte for byte; candidate 6 at 244e7c4e9, 0 high, 0 medium, 0 low)
accepted_by: Stephen Cheng
acceptance_recorded_at: 2026-12-26 13:56:18 +07 (AskUserQuestion toolu_01KEdnMiQ85R79DC5WDRDzws)
owner: Stephen Cheng
prepared: 2026-12-26
derives_from: v0.14 (docs/product/baseline-v0.14.md, sha256 32ed43ae94520b72ba3127f25d01c6ff3a4820fded7a39787f99e4b04284e219, DEC-617)
revision_scope: clauses on D-018, U-18 and AC-19 (DEC-608, DEC-620 to DEC-623; revision v0.49 item A; docs/product/baseline-v0.15-draft.md)
accepted_subject_sha256: 4d17a6ba7209e4119d3f6775f3f70649aad66b538bb2c4767927bc0d9a3a9524
accepted_subject_bytes: 485212
---

# Product Baseline v0.15 - acceptance record

**Accepted by Stephen Cheng for detailed engineering planning** - his answer as written: "Duyệt, nhận v0.22 và v0.15 (Recommended)", with the option description "Duyệt gói, chấp nhận hiến chương v0.22 và văn bản gốc v0.15. Lợi: mỗi phán quyết một người được nạp cho thấy một người đã làm nó và có review hay không; việc xây bộ nạp bắt đầu được. Hại: một ADR đã duyệt và bài kiểm tra của nó đổi; một số phán quyết cũ hiện dấu "thiếu" cạnh nhãn." (gloss: approve, adopt v0.22 and accept v0.15), in the coordinator's question "Gate 1 v0.49", which named baseline v0.15 and its change of AC-19, DEC-626; the statement that names the SHA-256 is open (baseline-v015-sha-confirmation, DEC-626). This revision changes v0.14 only by five additive clauses and the revision line; no v0.14 sentence is removed. The readable list of the clauses is `docs/product/baseline-v0.15-draft.md`, and the script that merged them is `sdd/records/evidence/baseline/v015-merge-2026-12-26/merge_v015.py`.

Acceptance of v0.15 is not Gate 1 and not authorization to implement, provision, spend, release, push, merge or deploy. The Gate 1 verdict of revision v0.49 is DEC-624.

## Frozen subject

<!-- BEGIN ACCEPTED SUBJECT: BASELINE-SDD-001 v0.15 -->
---
id: BASELINE-SDD-001
version: 0.15
status: pending-acceptance
derives_from: v0.14 accepted subject sha256 32ed43ae94520b72ba3127f25d01c6ff3a4820fded7a39787f99e4b04284e219; v0.13 accepted subject sha256 30a4c5656bde3779393d0b47cccc44e6363df9cd4d3a54f9c81944d4b6b5c98a; v0.12 accepted subject sha256 e32ec6de538d8f305a8ddc376947a843320e62a44d96019d401c6ca3d1a45523; v0.11 accepted subject sha256 a608461626b402cf656a7ff42c2bf9e0484344e4a19499dd827afb913b0f5d65; v0.10 accepted subject sha256 6525847d499bcb600117860fc038eec2ed9526e035f351aa953c8489a78eb437; v0.9 accepted subject sha256 8e47644904d9cff91ea5db5b6f890f07bd598bd1f108cd2e46fcc6649b0ff9ef; v0.8 accepted subject sha256 381a2830ed596611edeeae064f26abf56670cf2a1ad122e2429963607189d62d; v0.7 accepted subject sha256 dd4b0f0bdc7d95a38d50658bd430573a55fd4d89301fa361f9858a0f70c2639e; v0.6 accepted subject sha256 422033b3491710fbf618f19f18f8d2037c27861cd74db91a99d0bac7ec7e553d; v0.5 accepted subject sha256 1f6a9bbf0413868958dc40deb6ca95032428f7d507880bfe6e3421defca9a347; v0.4 accepted subject sha256 1649ec0edfcd48a824e30d352bc5bf20560de776a72cb5265a9eedb93f977f52; v0.3 accepted subject sha256 aef1219ae3754f4b5645af981777220399b8783140db2fc0473ebd64c3ad53da; v0.2 accepted subject sha256 2618e24b4ab7f2b22520f403989afb3c1e3523442968669826af587f264747ba (v0.1 accepted subject sha256 7f0bba0f2b4123ca121cb978633d586a02cfef64f5c82c737a0fe49ee743681e)
revision_scope: D-026 GOD role with recorded override of process rules (OPS-PROP-001, DEC-044, DEC-045); v0.3: D-027 to D-035 self-hosted distribution of SDD 1.0 (DEC-157; docs/product/baseline-v0.3-draft.md); v0.4: D-036 and D-037, member-supplied AI keys and the macOS and iOS application shells (DEC-284, DEC-287, DEC-288; docs/product/baseline-v0.4-draft.md); v0.5: D-038 to D-045, first-day use, release names and review rules that follow the team's size (DEC-301, DEC-305, DEC-308, DEC-309; docs/product/baseline-v0.5-draft.md); v0.6: D-046 to D-064, the module core, the EVOLVE module and the first release of two modules, and SDD read "Spec-Driven Delivery" (DEC-329, DEC-302, DEC-304, DEC-330, DEC-331, DEC-334, DEC-335, DEC-336, DEC-340; docs/product/baseline-v0.6-draft.md); v0.7: D-065 and D-066, GOD over every rule and the append-only GOD record (DEC-350, DEC-352, DEC-357; docs/product/baseline-v0.7-draft.md); v0.8: D-067 to D-074, channels, improvement notes, entitlement, update notices, the install contract, versions and EVOLVE scopes (DEC-371 to DEC-374, DEC-377, DEC-379; docs/product/baseline-v0.8-draft.md); v0.9: D-075 to D-077, the agent account, the approval inbox and the runner contract (DEC-381, DEC-382; docs/product/baseline-v0.9-draft.md); v0.10: D-078 and D-079, the agent merge path (DEC-424, DEC-425, DEC-428, DEC-429, DEC-430; docs/product/baseline-v0.10-draft.md); v0.11: D-080 to D-083, a GOD holder acts as Stephen and GOD as developer mode (DEC-497, DEC-499, DEC-503; DEC-427, DEC-429, DEC-430, DEC-507; docs/product/baseline-v0.11-draft.md); v0.12: clauses on D-065, D-082 and R-74, the outgoing owner, two more terms outside a GOD act and the alert's limit (DEC-578, DEC-584, DEC-585, DEC-586; docs/product/baseline-v0.12-draft.md); v0.13: clauses on D-083, D-070, D-013 and U-04, the strong acts of S in the browser and the export after the end (DEC-592, DEC-593; docs/product/baseline-v0.13-draft.md); v0.14: a clause on D-082, the 30-day limit of a workstation attestation outside a GOD act (DEC-614; docs/product/baseline-v0.14-draft.md); v0.15: clauses on D-018, U-18 and AC-19, CyberOS's own installation loads its own earlier records once (DEC-608, DEC-620 to DEC-623; docs/product/baseline-v0.15-draft.md)
owner: Stephen Cheng
prepared: 2026-09-30
reviewed: 2026-09-30
task: TASK-SDD-001
---

# CyberOS Product Baseline v0.15

**Revision v0.2 (2026-10-02).** Identical to accepted v0.1 except the additive changes proposed in OPS-PROP-001 §1 and decided in DEC-044/DEC-045: new role GOD (§3), new decision D-026 (§2), and "except by a recorded GOD override (D-026)" clauses appended to D-009, the U-04 paragraph, the Gate 1 and Gate 2 paragraphs, AC-16 and U-06 A. No sentence of v0.1 is removed.

**Revision v0.3 (2026-10-20).** Identical to accepted v0.2 except the additive distribution deltas drafted in `docs/product/baseline-v0.3-draft.md` under DEC-157, with Stephen's answers of 2026-10-20 to the open inputs ("On 3 (the baseline): A": every recommendation accepted; U-11, licence terms, stays open with him): new decisions D-027 to D-035 (§2); self-hosted qualifying clauses appended to D-002, D-003, D-013, D-014, D-015, D-018, D-019, D-020, D-022, D-023, D-025, D-026 and U-04 (§2) and a self-hosted paragraph in §3; a new subsection "Self-hosted distribution of SDD 1.0" (§6); criteria AC-DIST-01 to AC-DIST-09 (§9); inputs U-07 to U-19 with their answers (§10); risks R-10 to R-17 (§11). No sentence of v0.2 is removed. No licence term is stated or implied (U-11).

**Revision v0.4 (2026-11-19).** Identical to accepted v0.3 except the additive deltas drafted in `docs/product/baseline-v0.4-draft.md` under DEC-284, DEC-287 and DEC-288: new decisions D-036 and D-037 (§2); qualifying clauses appended to D-001, D-019, D-022 and D-023; a new subsection in §6; one sentence appended to the exclusions of §8; two entries added to the non-goals of 1.0; criteria AC-KEY-01 to AC-KEY-04 and AC-APP-01 to AC-APP-03 (§9); inputs U-20 to U-22 with their answers (§10); risks R-18 to R-21 (§11). No sentence of v0.3 is removed.

**Revision v0.5 (2026-11-27).** Identical to accepted v0.4 except the additive deltas drafted in `docs/product/baseline-v0.5-draft.md` under DEC-301, DEC-305 and DEC-308, with Stephen's answers of 2026-11-27 to its inputs (DEC-308, DEC-309): new decisions D-038 to D-045 (§2); qualifying clauses appended to D-006, D-013, D-014, D-018, D-029, D-030, D-033, D-035, D-037 and U-06 (§2), J-01, J-05 and the people and U-04 paragraphs (§3), the Gate 1, Gate 2 and generated-scope paragraphs (§4), the §6 paragraphs on D-027's unchanged rules, upgrade support and the licence, one non-goal of 1.0, the exclusions of §8, AC-03, AC-10, AC-DIST-04 and AC-DIST-07 (§9), U-13 and the U-06 paragraph (§10) and R-14 (§11); new subsections at the end of §3, §4 and §6; criteria AC-DAY-01 to AC-DAY-10, AC-TEAM-01 to AC-TEAM-06, AC-VER-01 and AC-VER-02 (§9); inputs U-23 to U-30 with their answers (§10); risks R-22 to R-33 (§11). Four proposals go beyond Stephen's recorded words and are marked "Stephen to confirm at acceptance" (proposals 12, 14, 18 and 23). Accepting this text confirms them; to change one, Stephen says so before accepting, and the text is changed and re-hashed. The constitution rules C-11, C-12, C-32, C-34, C-35, C-36 and C-40 are restated by the revision that states D-045 (C-31). No sentence of v0.4 is removed.

**Revision v0.6 (2026-11-29).** Identical to accepted v0.5 except the additive deltas drafted in `docs/product/baseline-v0.6-draft.md` under DEC-329, DEC-302, DEC-304, DEC-330 and DEC-331, with Stephen's answers of 2026-11-29 to its inputs (DEC-334, DEC-335, DEC-340): new decisions D-046 to D-064 (§2); qualifying clauses appended to the first paragraph of §1, D-001, D-004, D-014, D-019, D-022, D-023, D-027, D-028, D-033, D-035, D-038, D-041, D-044, U-03 and U-04 (§2), the people paragraph (§3), the collapse sentence of the first-day subsection (§3), the "Does not change" paragraph of the team-size subsection (§4), the agent-independence paragraph and two non-goals (§6), the exclusions of §8, AC-DAY-02, AC-DAY-09, AC-DIST-06 and AC-TEAM-03 (§9), and R-25, R-28 and R-33 (§11); two new subsections at the end of §6 with proposals 1 to 38; criteria AC-MOD-01 to AC-MOD-07 and AC-EVO-01 to AC-EVO-24 (§9); a clause appended to U-27 and inputs U-31 to U-58 with their answers (§10); risks R-34 to R-53 (§11). Sixteen proposals go beyond Stephen's recorded words and are marked "Stephen to confirm at acceptance" (proposals 6, 7, 12, 16, 18, 23, 24 in part, 26, 29, 32, 33, 34, 35, 36, 37 and 38). Accepting this text confirms them; to change one, Stephen says so before accepting, and the text is changed and re-hashed. Three clauses depart from v0.5 as specification revision v0.25 already states (DEC-337; DEC-335 answers 11 and 12, DEC-336). No sentence of v0.5 is removed.

**Revision v0.7 (2026-12-03).** Identical to accepted v0.6 except the additive deltas drafted in `docs/product/baseline-v0.7-draft.md` under DEC-350 and DEC-352, with Stephen's answers to its inputs (DEC-357): new decisions D-065 and D-066 (§2); qualifying clauses appended to D-004, D-026 and D-027 (§2), the people paragraph, the U-04 paragraph's membership sentence, the GOD paragraph, the record sentence of the identity-check paragraph, the self-hosted paragraph and the "Does not change" sentence of the first-day subsection (§3), the organization's setting and the "Does not change" paragraph of the team-size subsection (§4), both "Does not change" paragraphs of the self-hosted subsection, the key-source subsection's "Does not change" paragraph, one non-goal of 1.0, and the module switch's "Does not change" paragraph and module publication's event stream (§6); a new subsection at the end of §3 with proposals 1 to 6; AC-TEAM-06 and criteria AC-GOD-01 to AC-GOD-05 (§9); inputs U-59 and U-60 with their answers (DEC-357; §10); risks R-54 to R-56 (§11). No sentence of v0.6 is removed.

**Revision v0.8 (2026-12-04).** Identical to accepted v0.7 except the additive deltas drafted in `docs/product/baseline-v0.8-draft.md` under DEC-371 to DEC-374, DEC-377 and DEC-379: new decisions D-067 to D-074 (§2); qualifying clauses appended to D-004, D-027, D-032, D-033, D-035, D-044, D-047, D-049, D-050, D-053, D-054, D-055, D-060, D-061 and D-065 (§2), to sentences of §3 and §6, to four items of the non-goals of 1.0 (§6), to AC-DIST-01, AC-DIST-07, AC-MOD-02, AC-MOD-03 and AC-EVO-02 (§9) and to U-12 and U-50 (§10); a new subsection at the end of §6; new criteria (§9) and risks R-57 to R-61 (§11). No sentence of v0.7 is removed.

**Revision v0.9 (2026-12-04).** Identical to accepted v0.8 except the additive deltas drafted in `docs/product/baseline-v0.9-draft.md` under DEC-381 and DEC-382: new decisions D-075 to D-077 (§2); qualifying clauses appended to D-001, D-004, D-020, D-023, D-046, D-050, D-061 and D-068 (§2), to two sentences of §1, to the people paragraph and v0.7's proposal 6 (§3), to the key-source and module-core subsections and the hosting item of the non-goals of 1.0 (§6), to the excluded items of §8 and to AC-01 (§9); a new subsection at the end of §6; new criteria (§9) and risks R-62 to R-64 (§11). No sentence of v0.8 is removed.

**Revision v0.10 (2026-12-07).** Identical to accepted v0.9 except the additive deltas drafted in `docs/product/baseline-v0.10-draft.md` under DEC-424, DEC-425, DEC-428, DEC-429 and DEC-430: new decisions D-078 and D-079 (§2); qualifying clauses appended to D-064 (two places) and D-077 (two places) (§2), to the gates item of the non-goals of 1.0 and to proposal 35's paragraph (§6), to AC-MOD-07 (§9), to U-57 (§10) and to R-62 (§11); a new subsection at the end of §6; new criteria (§9) and risks R-65 to R-70 (§11). No sentence of v0.9 is removed.

**Revision v0.11 (2026-12-13).** Identical to accepted v0.10 except the additive deltas drafted in `docs/product/baseline-v0.11-draft.md` under DEC-497, DEC-499, DEC-500, DEC-501 and DEC-503 (part A, a GOD holder acts as Stephen) and DEC-427, DEC-429, DEC-430, DEC-503 and DEC-507 (part B, GOD as developer mode): new decisions D-080 to D-083 (§2); qualifying clauses appended to v0.10 sentences in §2, §3, §6, §9, §10 and §11; a new subsection at the end of §6; new criteria AC-GRANT-01, AC-GRANT-02, AC-GOD-06 and AC-GOD-07 (§9); new risks R-71 to R-78 (§11). No sentence of v0.10 is removed.

**Revision v0.12 (2026-12-25).** Identical to accepted v0.11 except the additive clauses drafted in `docs/product/baseline-v0.12-draft.md`: D-065 (the outgoing owner at a handover; DEC-584, DEC-585), D-082 (the send of an improvement note, DEC-578; a secret value in the inputs of a GOD act, DEC-585, DEC-586) and R-74 (what the organization alert's read-only token sees). No sentence of v0.11 is removed.

**Revision v0.13 (2026-12-25).** Identical to accepted v0.12 except the additive clauses drafted in `docs/product/baseline-v0.13-draft.md`: D-083 (the strong acts of S in the browser; DEC-592) and D-070, D-013 and U-04 (the export after the end of the entitlement, also of a project that S is not a member of; DEC-593). No sentence of v0.12 is removed.

**Revision v0.14 (2026-12-26).** Identical to accepted v0.13 except the additive clause drafted in `docs/product/baseline-v0.14-draft.md`: D-082 (the 30-day limit of a workstation attestation stays outside a GOD act; DEC-614). No sentence of v0.13 is removed.

**Revision v0.15 (2026-12-26).** Identical to accepted v0.14 except the additive clauses drafted in `docs/product/baseline-v0.15-draft.md`: D-018, U-18 and AC-19 (CyberOS's own installation loads its own earlier records once; DEC-608, DEC-620 to DEC-623). No sentence of v0.14 is removed.

**Pending approval.** This is the single working proposal for CyberOS and its first module, SDD. It combines the seed specification, lifecycle, delivery scope, decisions, architecture contracts and critical review. Individual user choices are recorded below; they do not accept the entire baseline or authorize implementation, spending, provisioning, push, merge or deployment.

This document stays at **v0.1** during the current discovery. Earlier split proposals, reviews and downloaded research copies have been consolidated here at the user's request. Source links and research pins are retained in §12. There is no application implementation or verified runtime capability yet.

## 1. Purpose, target and decision status

CyberOS is CyberSkill's brand-new internal working platform. No prior CyberOS functionality, data, runtime, permissions or workflow conventions carry forward as requirements. SDD—Spec-Driven Development—is its first module and the means of managing its own subsequent development: building the builder. Under v0.6 SDD is read "Spec-Driven Delivery" (DEC-331): every role follows it, not only people who write software. The acronym, the package ids, the tags and the kit keep their names. This is the only place where the accepted text spells the name out. Under v0.6 SDD stays the first module and the means of building the rest. EVOLVE is the second module (DEC-302).

The first usable increment is a shared, authenticated browser application for Stephen and a small named pilot team. Its GUI supports persistent discovery, specifications, questions, plans, tasks, human approval, external-work progress, submitted evidence, reviews and delivery acceptance. A static demonstration, source editor or CLI-only milestone does not meet that outcome. Coding, generation and test execution remain external. Under v0.9 they may run on a runner the organization runs, which takes work from CyberOS and writes back progress and evidence for a person's assessment (D-077); the application still runs none of them.

The destination for **both SDD and CyberOS is Spec-as-Truth / Spec-as-Source**: specifications govern intended behavior and implementation becomes a regenerable derivative. The user selected staged adoption: specifications govern all work from the first GUI; a defined slice demonstrates regeneration before pilot use; later coverage expands through explicit milestones while transitional code remains tracked. The whole product must not be described as Spec-as-Source before that coverage is demonstrated. Specification authority does not itself prove implementation correctness.

For reporting, distinguish specification authority (all work) from demonstrated regeneration (identified inventory units and configurations). An old successful proof remains historical evidence; it cannot certify a changed candidate or an unavailable generation route.

The user also selected a **native SDD core with independently optional Spec Kit and OpenSpec export/diagnostic adapters**, both disabled by default, included in the first increment. Manual GUI reconciliation and result submission remain; bidirectional artifact/result ingestion is not included. Under v0.9 a runner writes reported progress and submitted evidence back through the API under its agent account (D-077); general import of outside results stays out.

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
| D-001 | GUI for real persistent specifications, questions, plans, task tracking, external results, reviews and acceptance | Earlier usability through manual handoffs; no embedded coding agent/test runner or GUI execution launch The macOS and iOS applications of D-037 are shells that show this same GUI; they add no second implementation and no offline copy. Under v0.6 unchanged for the application. EVOLVE's agents run in the repository's CI, started by its schedule, or in a session a person starts (D-050). The application starts no agent, round, test or job in a repository; its EVOLVE screens read a copy, and its two switches only stop a loop or lift a stop they themselves set; they never start a loop that no such stop held. Under v0.9 a runner on a host the organization runs pulls work from CyberOS and writes back reported progress and submitted evidence under its agent account (D-077); the application itself still starts no agent, round, test or job, and the runner accepts and approves nothing. |
| D-002 | Stephen and a small named pilot team | Shared work and attributable decisions; actual roster remains unset. In a self-hosted installation (D-027), 'Stephen' means that installation's organization owner (S). In CyberSkill's own installation S remains Stephen. |
| D-003 | Authenticated internet-accessible application; Vercel + Supabase | Shared access requires connectivity; no framework, region, service plan or provisioning authorization implied. A self-hosted installation runs on the customer's own accounts: its own Supabase Cloud project and Vercel project in 1.0 (D-027, U-07 A). No CyberSkill region, plan or project applies to it. |
| D-004 | AI-guided discovery from the first GUI, one clarification question at a time | Editable proposals and visible assumptions; human review required; adds integration cost Under v0.6 unchanged for SDD and for the application: EVOLVE's agents admit nobody, hold no role, and approve and accept nothing in SDD. Inside a repository, an EVOLVE agent merges only what the project's merge rule lets merge with no person: standing alone, a batch pull request with CI green under the rules file the owner merged (D-056), and, where the owner turned release authority on, the release pull request as D-058 says; in vietlott's pilot, also the orchestrator's pull request that takes vietlott's main branch into the target (proposal 38 (b)); beside SDD, whatever that project's rule says. Where merging deploys and release authority is off, it merges nothing into the main branch (D-058). It never gives an approval that the code host, the rules file or SDD asks of a person (D-057). Under v0.7 one exception: an agent or service identity that S has granted GOD holds that role's authority, on S's responsibility (D-065); any other AI, agent or service identity still has none. Under v0.8 an agent acting through a person's paired credential (D-068) acts for that person and is recorded as that person through that credential; it holds no authority of its own, and approvals stay in the person's browser session. Under v0.9 an agent working through CyberOS acts under its own agent account (D-075), with the rights S or a designated approver gave it; it never approves, and its stops go to a person through the approval inbox (D-076). Under v0.11, in this repository, a GOD holder approves as Stephen (D-080; Q29 A, DEC-503). Under v0.11, in every installation, an agent account that holds GOD does the acts of S that D-083 names, recorded for S. It does each session-only act of D-083 by a GOD act that sets aside the session-only rule. It records a decision on member keys only by a GOD act that sets aside `core:not_owner`. |
| D-005 | One designated approver per project, appointed/replaced by Stephen | Delegated accountability; membership alone grants no approval authority |
| D-006 | Another project member reviews the approver's own authored spec/plan or implemented delivery | Approver retains the verdict; review availability can delay a decision. U-06 defines accountable human contribution, including AI-assisted work. Under v0.5 (D-045) the other member, on a project of two people, is the person who is not the approver; on a one-person project an independent review of the exact subject is attached before each gate in its place (U-29 A), the one-person form of the own-contribution review. Attribution is required in every case, and missing attribution still blocks. |
| D-007 | Two human gates: combined spec/plan/task approval, then exact-delivery acceptance | Planning precedes approval; fewer pauses, but rejected plans may waste effort |
| D-008 | Every edit to approved specification, plan or task scope creates a revision and renews approval | Includes typo corrections; progress/comments/results alone do not revise scope |
| D-009 | All required criteria satisfied with exact-version evidence and no blocking findings | No waivers except a recorded GOD override (D-026); human judgment required; a submitted report is not independently certified by SDD |
| D-010 | SDD/Supabase holds authoritative specifications/plans; identified exports serve external tools | Copies can become stale; Git may retain code. In the Spec-as-Source destination, plans/tasks are derived and their approved snapshots retained |
| D-011 | Copy/download work packages; return results through a human-operated GUI form | Manual effort; general structured result import excluded |
| D-012 | Continue under the current approval while a replacement is drafted unless approver pauses | Rework possible; unapproved drafts cannot govern work; SDD cannot physically stop an external tool |
| D-013 | Explicit project membership for viewing/contributing, including reviewers. Under v0.13 one exception: S's export of each project after the end of a module's entitlement (D-070, DEC-593) | Pilot admission does not grant project access; membership administration adds work. In a self-hosted installation (D-027), 'Stephen' means that installation's organization owner (S). In CyberSkill's own installation S remains Stephen. Under v0.5 the independent reviewer of a one-person project (D-045) is not a project reviewer: they get no membership and read nothing in SDD; the person hands them the work through their own export (the task bundle) under §8's rule for external agents, and attaches their report. |
| D-014 | Stephen admits users and appoints approvers; approvers manage already-admitted project members | Approvers cannot admit new pilot users; U-04 adds project settings/export authority within Stephen’s organization limits. In a self-hosted installation (D-027), 'Stephen' means that installation's organization owner (S). In CyberSkill's own installation S remains Stephen. Under v0.5 a removal that would lower the case the project's current members make is S's act (D-045, proposal 23, Stephen to confirm at acceptance); S acts on the project identifier without membership or content access, as for appointments (§3). Under v0.6 an approver's export is refused while SDD is off and works again when S switches it on (U-50 A). |
| D-015 | Google work-account sign-in through Supabase Auth | Authentication is separate from admission/membership; account/domain configuration remains unset. In a self-hosted installation, the sign-in domain and provider configuration are that installation's own values; 1.0 supports Google work accounts only (D-029, U-10 A). |
| D-016 | Detect stale saves, preserve both contributions and require reconciliation, including AI suggestions | No silent overwrite; no editing locks/live coediting; manual reconciliation effort |
| D-017 | Last accepted stable pilot plus separate previews with isolated test data | Additional operating effort/cost; no zero-downtime guarantee; acceptance is separate from deployment |
| D-018 | Load this product's accepted seed and actual initial records once; verify provenance/content in GUI before authority handover | Finite initial external workflow; no fabricated approvals or repeat approvals merely for transfer. A self-hosted installation starts empty. Loading an earlier record set is out of 1.0 (U-18 A). Under v0.15 (H, DEC-608) CyberOS's own installation is the one exception: it loads CyberOS's own earlier records once, before the first gate that is reviewed in it, and a customer installation still starts empty. Under v0.5 the practice of D-042 loads no record into an installation as fact; an example is not a record, and no approval, acceptance or other decision is seeded. |
| D-019 | CyberSkill controls AI policy, approved profiles and centrally funded service budgets; personal paid-provider API accounts are not required | Originally one service/account. Later independence and U-03 allow user-operated local runtimes; local pairing/runtime tokens are distinct from personal paid-provider credentials. In a self-hosted installation, the installation's S holds AI policy, the approved profile catalog, the budget and provider accounts. Provider evaluation is that organization's responsibility; CyberSkill may publish guidance listing evaluated profiles, as documentation only (U-16 B). A member may supply their own provider key for a profile S has approved, where S allows it for that profile (D-036); it is never required. Under v0.6 these govern the AI that the application calls for guided discovery. EVOLVE's agents are not profiles of that catalog. They run on a key in the repository's own CI secret store (or, in a session a person starts on a machine, on that person's own sign-in, D-050), under the ceilings of the repository's rules file (D-055), and reserve nothing against the shared cap (proposal 21). |
| D-020 | Recorded provider/model evaluation before pilot AI, originally selecting one provider/model | Later direction requires interchangeable eligible profiles and an evaluated default. No model selected; paid evaluation needs a separate budget. In a self-hosted installation, the installation's S holds AI policy, the approved profile catalog, the budget and provider accounts. Provider evaluation is that organization's responsibility; CyberSkill may publish guidance listing evaluated profiles, as documentation only (U-16 B). Under v0.9 a runner's AI key is for a profile in this catalog, evaluated before it is enabled as any profile is (v0.9 proposal 8). |
| D-021 | Current conversation/specification/plan plus explicitly selected authorized current-project references | No automatic cross-project retrieval or unselected attachments; selected content cannot confer authority |
| D-022 | No provider training on CyberSkill inputs/outputs; ordinary retention ≤30 days | Actual configuration must be checked; legal/abuse exceptions disclosed and assessed; not a deletion rule for SDD history. In a self-hosted installation, the installation's S holds AI policy, the approved profile catalog, the budget and provider accounts. Provider evaluation is that organization's responsibility; CyberSkill may publish guidance listing evaluated profiles, as documentation only (U-16 B). With a member-supplied key (D-036) the provider account is the member's, so S cannot check its training and retention settings; S's recorded decision to allow member keys for a profile accepts that. Under v0.6 it binds EVOLVE as it binds the application. Before the first round the rules file records which outside services may receive the repository's code, issues and test data (A8.8, L462) and the owner's statement that the model provider's terms meet D-022; with no such record no round starts (proposal 29). The owner gives that record first with the install, before setup reads any code (proposal 32), and the rules file carries it from then on. As for a profile in an installation (§6, D-033), nobody but the account's holder can check a provider's contract. In CyberOS the content is CyberSkill's and the statement is Stephen's. |
| D-023 | Shared monthly spending cap, including concurrency/retries; manual GUI during AI pause/outage | Stephen supplies cap/currency/reset inputs and separately authorizes evaluation spend; external tool billing is not automatically controlled. In a self-hosted installation, the installation's S holds AI policy, the approved profile catalog, the budget and provider accounts. Provider evaluation is that organization's responsibility; CyberSkill may publish guidance listing evaluated profiles, as documentation only (U-16 B). Requests on a member-supplied key (D-036) are paid by that member, reserve nothing against the shared cap and are recorded for reporting. Under v0.6 these govern the AI that the application calls for guided discovery. EVOLVE's agents are not profiles of that catalog. They run on a key in the repository's own CI secret store (or, in a session a person starts on a machine, on that person's own sign-in, D-050), under the ceilings of the repository's rules file (D-055), and reserve nothing against the shared cap (proposal 21). Under v0.9 the catalog and the shared budget also cover a runner's key, which is a profile of the catalog (v0.9 proposal 8); EVOLVE's agents stay outside it. |
| D-024 | Reconcile unfinished work to a newly approved replacement before further acceptance | Preserve old evidence/acceptance as history; do not transfer acceptance to changed work |
| D-025 | At most one hour of lost recent changes; usable GUI within four elapsed hours of incident detection | Includes records, attachments and permissions; demonstrated recovery before live use, not a provider guarantee. In a self-hosted installation, the package provides export, restore and a drill procedure. The recovery targets are the operating organization's choice (U-15 A). |
| D-026 | GOD role with recorded override of process rules: Gate 1 approval conditions, Gate 2 evidence sufficiency, own-contribution review (D-006), per-action authorization of agents, admission/membership prerequisites | Overrides are visible decisions, never silent; integrity rules excluded; one or more holders, Stephen first; granted and revoked only by S; revocable without rewriting history. In a self-hosted installation, the first GOD holder is its first owner (D-031), and only that installation's S grants or revokes the role. No CyberSkill person holds GOD in a customer installation. Under v0.7 D-065 replaces this row's limits: no rule is excluded other than D-066 and DEC-350's own terms as U-60 A states them (only S grants and revokes the role; no act skips the statement of the risks), the role may be granted to an agent or service identity, and S holds it while S; "visible decisions, never silent" and "revocable without rewriting history" stand, now held by the GOD record (D-066); no CyberSkill person holds GOD in a customer installation unless that installation's S grants it (D-065). Under v0.11 no rule is excluded other than the exceptions of D-082. |
| D-027 | SDD 1.0 is distributed as a **self-hosted package**. Each installation serves exactly **one organization** and runs on that organization's own accounts. CyberSkill operates nothing in it and holds no role in it (DEC-157 A) Under v0.7 the installation's S may grant GOD to a CyberSkill person (D-065), who then holds that role there and no other. | No multi-tenancy and no CyberSkill-run service. Each customer carries the operating work. Hosted multi-tenant is a later revision. DEC-102 is narrowed, not superseded: self-hosted installations may run the full GUI and the kit-only read-only path stays, recorded in a decision row when v0.3 is accepted (U-17 A) Under v0.6 an installation still serves one organization. A connected repository is that organization's. The copy of EVOLVE's records goes from the repository's CI to the organization's own installation and nowhere else; nothing goes to CyberSkill. The repository reads its package from the release channel with a read-only token, as it does for the kit, and sends nothing of the project there. Under v0.8 CyberSkill runs one service for installations, the endpoint that serves already-signed entitlement files to installations whose S turned the fetch on (D-071, v0.8 proposal 5); it operates nothing in an installation. |
| D-028 | A **release** is versioned and signed, and is delivered privately by grant. It contains the SDD module's web application, its ordered database migrations, the kit, an installer, the operator documentation and the licence notice. It never contains CyberOS's own records, other modules, repository history or any CyberSkill secret (DEC-103, DEC-105, DEC-157) | Same trust model as the kit (signed and pinned). The application is delivered as built output only in 1.0 (U-08 A); whether any source is available on request or in escrow is left to the licence terms (U-11, open) Under v0.6 the release contains the web application with the module core and the application parts of SDD and EVOLVE; it contains the kit and names the version of the EVOLVE package it was tested with (proposal 31). "Other modules" reads as modules other than these two, here and in §6's two sentences that repeat it (the customer never "receives CyberOS's records or other modules"; the release's exclusions). The other exclusions stand. |
| D-029 | **Install and configuration**: a guided installer checks prerequisites and configuration, applies the migrations, verifies the result and leaves a recorded install report. Organization-specific values are always asked for and verified, with no CyberSkill defaults. Secrets stay only in the customer's own stores | The supported hosting target in 1.0 is the customer's own Supabase Cloud project and Vercel project (U-07 A). Sign-in in 1.0 is Google work accounts only, domain configured (U-10 A). Under v0.5 a mail provider for D-040's email is an optional third account of the customer, beside its Supabase and Vercel projects; its values (server or API address, credential, sender address) are asked for and verified like the others, with no CyberSkill default and no default sender. |
| D-030 | **Upgrade** is customer-authorized and forward-only. It follows the guarded pattern this repository uses for staging, pilot and main: exact files, a dry run, a backup or export first, apply, then read-back checks. A failed check stops the upgrade and gives a restore path | No automatic updates and no downgrade except restore from backup. Supported versions are the latest two minor versions (U-13 B). The customer's operator performs upgrades with the installer (U-14 A). Under v0.5 "the latest two minor versions" reads by U-28 A: a build is supported while the month it was published is the current or the previous calendar month, and the newest build is always supported; "with security fixes on both" no longer applies. |
| D-031 | **First organization owner without SQL**: a fresh installation designates its first owner (S) through the installer's configuration and the GUI, and records it as a decision with actor and time. The step works once and closes itself | Mechanism (U-09 A): the owner's email is set in installation configuration and admitted on that person's first verified sign-in while no S exists. Relies on the identity provider's email verification |
| D-032 | **Licence**: SDD is proprietary and privately distributed, never open source. Release access and use need a grant under terms that Stephen sets (DEC-103) | Terms are not set by this baseline (U-11, open with Stephen). Enforcement is contract plus channel access only, with nothing in the application (U-12 A) Under v0.8 the application checks a signed entitlement file offline (D-070), which is U-12's option B; the licence terms themselves stay with U-11. |
| D-033 | **Data ownership and isolation**: all records, attachments, identities and AI traffic of an installation stay in the customer's accounts. The product sends nothing to CyberSkill. Support sees only what the customer chooses to share | No usage telemetry. Support diagnosis depends on customer-supplied output. Under v0.5, with email notices on (D-040), the recipient's address and a content-free message go to the installation's own mail provider account; nothing goes to CyberSkill, and no record content leaves the installation in a notice. Under v0.6 an installation still serves one organization. A connected repository is that organization's. The copy of EVOLVE's records goes from the repository's CI to the organization's own installation and nowhere else; nothing goes to CyberSkill. The repository reads its package from the release channel with a read-only token, as it does for the kit, and sends nothing of the project there. Under v0.8 three things leave an installation, each started by a person or by a job S turns on: a module-improvement note a person sends after its preview, carrying only the text the preview showed (D-069); the update check; and the entitlement fetch, which sends only the installation id and the held serial (D-071). None carries usage or project records, and none is telemetry or CyberSkill access. |
| D-034 | **Security baseline carried over**: the controls of ADR-008 (session cookies, security headers, verified TLS, least privilege with the catalog sweep) are requirements of every installation. The installer checks the database part after install and after every upgrade | Customer-side settings outside the package (accounts, keys, network) stay the customer's responsibility and are listed in the operator guide |
| D-035 | **Versioning and support**: SDD releases use semantic versions with release notes and are tagged only by a holder Stephen names (as DEC-112). CyberSkill's own CyberOS installation is installed and upgraded from the same releases | Support window (U-13 B): the latest two minor versions, with security fixes on both; support by email (`info@cyberskill.world`, DEC-131) in business hours; response times belong to the terms (U-11, open). CyberSkill's own environments keep their recorded authorizations (DEC-066, DEC-158, DEC-159). Under v0.5 "semantic versions" reads as the release names of D-044 (§6, "Release names and support — v0.5"), and the support window reads by U-28 A: every fix, security fixes included, ships in the newest build; a build is supported while the month it was published is the current or the previous calendar month, and the newest build is always supported; a customer upgrades to the newest build to receive a fix. Tags stay with the holder Stephen names (DEC-112). Under v0.6 the EVOLVE package is a module with its own build counter, starting at 1, and the tag prefix `evolve-v` (D-058). Its tags are created only by the holder Stephen names (DEC-112). Under v0.8 every version number, documents included, is written `yyyy.m.n` and each counter continues without restarting (D-073). |
| D-036 | **Key source for AI profiles**: each approved profile draws its credential either from the organization's key, held by S, or from a member's own key for that same profile, where S allows member keys for it. A member's key serves that member's requests only. Where a member has no key, or member keys are not allowed, the organization's key is used; where neither exists, AI is unavailable and every manual workflow stays usable (DEC-288) | Member keys are off by default and never required. The profile (provider, model, settings) stays S's catalog entry with its evaluation (D-020): a key changes who pays, not what is approved. Keys are held server-side, are never shown again after saving, never exported, and are removed when the member's admission ends |
| D-037 | **Application shells**: a macOS application and an iOS application show the installation's web GUI at the address the user enters. Sign-in is the same Google work account, through the system's browser session. One build serves every installation (DEC-284, DEC-287) | No second implementation of any screen, no records kept on the device, no call to a CyberSkill host (D-033). Distribution starts with TestFlight or direct distribution to named testers; a public store listing and a native rewrite of the screens are out of 1.0. Under v0.5 the applications show D-040's in-app count as the browser does; an email notice is not a push notification, and the non-goal "push notifications" is unchanged. |
| D-038 | **First-day use**: a newly admitted person of any role, signed in for the first time, can tell from the screen alone which role they hold in each project, what waits on them and what to click next. Fewer things on screen per role comes first, explanation second, a guided tour last (DEC-301) | No capability is removed and no permission, gate or record changes. No tour in 1.0.0 unless the first-session walk (AC-DAY-09) still fails after one round of fixes; then Stephen decides Under v0.6 and DEC-336, while Stephen works alone he walks the four roles himself on a fresh test installation, and that walk is what SDD-DAY-01's Gate 2 asks; the walk by people new to SDD (U-27 A, observed, no guides) is done before the release candidate is frozen, on a fresh test installation built from it, and gates the release, not SDD-DAY-01. In either walk a failure is fixed and walked again, and a second failure goes to Stephen with D-038's tour question. Revision v0.25 states it (DEC-337; spec §16). |
| D-039 | **First-run panel and arrangement by role**: My work shows, per project, the person's roles in words with one sentence each and their next step; per role, the tabs and sections a role does not use on day one are collapsed behind one control on the same screen (U-25) | Derived from records the person may already read; nothing new is stored for it. Every address and every act stays reachable, one click away at most |
| D-040 | **Turn notices**: every signed-in screen shows how many items wait on the person. A content-free email also tells a person that something new waits on them, through the installation's own mail provider, off until the operator configures it (U-23 B) | A notice never carries record content and never acts. A failed notice blocks nothing. Each person can turn email off. No push notification in the applications (D-037 unchanged) |
| D-041 | **In-app help**: a help page reached from every signed-in screen holds the glossary, the journey picture (the nine stages and who acts at each) and what each role does. It is built from the same declarations the screens use, and ships in the release | No link to repository documents and no CyberSkill value (D-028). The role guides and the umlimator picture stay repository documents Under v0.6 the glossary and the role texts list the terms of the modules that are on; EVOLVE's screens declare their terms and states in the same declarations (DEC-248, DEC-310). |
| D-042 | **Practice**: a way to see the whole journey without doing real work: an example shown read-only that is never a record (U-24 A) | Nothing is seeded into an installation; the example holds no approval, acceptance or other decision as a record (D-018) |
| D-043 | **Small teams, said on screen**: where S names an approver or evidence reviewer and on a project's People tab, the screen states which case of D-045 the project's current members make (one person, two people, three or more, or full separation required by the organization), what each gate then needs and who does it, and lists each package whose case is higher, with the reason; a blocked gate names the rule and who can clear it (U-26, answered by D-045) | Generated from the same declaration of the cases that the gates use; adds no rule of its own. A GOD override is no longer the only path for a small team; it stays for exceptions |
| D-044 | **Release names**: a release is named by the year and the month its first candidate was built (proposal 12; DEC-305 says the month it is published, Stephen to confirm) and a build number, written as three whole numbers `YEAR.MONTH.BUILD` with no leading zero (`2027.1.1`, read "2027 Jan build 1"). The build number counts up by one with every release of that module and never restarts (DEC-305) | The name says when and in which order, not whether a release needs action; every release's notes say that in their first line (P). The three-number form is what packaging tools accept and sort. Each module (the SDD application, the kit, the shells) has its own counter (P, reading DEC-302's separate modules) Under v0.6 the EVOLVE package is a module with its own build counter, starting at 1, and the tag prefix `evolve-v` (D-058). Its tags are created only by the holder Stephen names (DEC-112). Under v0.8 the form extends to every version number, documents and revisions included, each counter continuing from where it is, and a release names the month of its first candidate's build (D-073, V3 A settling the point open since v0.5). |
| D-045 | **Review rules follow the team's size**: at each gate, the number of people on the project decides which roles must be different people. One person: that person approves at Gate 1 once an independent review (an agent's, or a person's from outside the project) of the exact revision is attached, records the assessments, and accepts at Gate 2 once an independent review of the exact delivery version is attached (U-29 A). Two people: the person who is not the approver reviews the approver's contribution and assesses the evidence, also when they contributed or submitted. Three or more: the separation of today. The case follows the people with no act; S can require full separation for the whole organization (DEC-308) | Both gates, exact subjects, attribution, every criterion satisfied, no open blocking finding, scope, generated scope and ordering stay in every case. The case is a label recorded on the verdict, not a GOD override; the override stays for exceptions. A one- or two-person verdict carries less review than full separation, and every verdict, screen and export says so |
| D-046 | **Modules**: CyberOS is made of modules. Each module is standalone: it works without any other module. A person installs a module as one thing: its repository part always installs, and its application part connects when the organization has a CyberOS installation. A module's identifier is its name in lower case and never changes (`sdd`, `evolve`). SDD is read "Spec-Driven Delivery" (DEC-304, DEC-329, DEC-331) | The first release has two modules. BRAIN, OBSERVER and LUMI are working names of a recorded direction (DEC-330) and nothing in this baseline decides them. Under v0.9 one thing is decided about LUMI: when it comes, it is a module on top of the core's agent account, approval inbox, CLI, MCP and runner (D-075 to D-077); it is the conversational front that takes work, summarizes the modules' state, hands work to the runner and brings approval requests up, and it approves nothing. Nothing else about LUMI is decided, and no work on it is authorized. One module may read another's published records (D-048); it never needs the other to run |
| D-047 | **The module switch**: in the application the organization owner (S) switches each module on or off for the installation, SDD included. Off hides the module's screens, stops its jobs and deletes no record; while it is off every operation of it is refused, reads and exports included, with one code naming the module and its state (U-50 A). Sign-in, admission, the organization and administration screens and the switch itself always stay (DEC-304; U-41; proposal 30 for what stays beyond U-41 A's two kinds of screen) | One switch per module per installation, not per project (U-41 A). Off is not removal: nothing is uninstalled and switching on continues from the stored state. The switch governs the application part. For a repository part: D-054 for EVOLVE; D-064 for SDD's kit (U-49 C) Under v0.8 S switches on only a module the installation's entitlement names, and still switches off any module at any time; a module turns off at the end of its entitlement or when the file is missing or fails to verify (D-070); S may still export a module that is off by entitlement (v0.8 proposal 10). |
| D-048 | **Module publication**: each module declares, once, the kinds of events and records it publishes. The core keeps the published events in one ordered, append-only stream that a later module can read with permission, so that a later module attaches without a change to SDD or EVOLVE (DEC-330) | The first release has no reader besides the modules' own screens and a test reader. No permission is given to any later module, and no decision is made about what such a module does with what it reads |
| D-049 | **EVOLVE, the loop**: EVOLVE runs rounds on a code repository. A round audits the whole repository, has each finding verified by a second agent that tries to refute it, fixes confirmed findings in separate lanes, combines the lanes under the project's full set of checks and closes only when its done conditions hold; fixes reach the main branch as batch pull requests, each reviewed by an agent that did not write it (proposal 23). The rounds, modes, severity rubric, guardrails and circuit breakers are those of the auto-evolve strategy 1.4.0, except where D-050 to D-062 say otherwise (DEC-302, DEC-329; S) | Every change is a pull request with its checks; every claim is checked by someone other than its author; a human sets direction and approves what users would notice (C1, L13-17). The first release's tooling runs everything the strategy describes (U-44 B): beside the round and what guards it, feature lanes (A3.7), the fitness loop (A6), fuzzing and corpus runs, triage of issues and outside pull requests (A5), the weekly check of dependencies and upstream formats and the bench on each push (A10, step 11), hotfixes (A4.4) and pulling a release (A4.8). Beside SDD only defect fixes change code; feature and fitness lanes do not run (D-056; U-56 A, DEC-340) Under v0.8 the round audits a scope, the whole repository by default, with a slower whole-repository audit beside the scopes (D-074). |
| D-050 | **What runs the loop**: scheduled jobs on the code host's CI start the agent: a weekly audit and an hourly watcher that may take the lease. A person may also start a session by hand; it follows the same start steps and takes the same lease. The package ships the workflow files (U-31) | The loop works in any repository with CI and needs no CyberOS installation. It needs an AI key as a CI secret, spending ceilings (D-055) and the rules file's record on outside services (D-022 clause), and no scheduled job starts an agent without all three. Setup, which writes the rules file, is started by a person (proposal 32). No runner service is hosted by CyberOS or CyberSkill Under v0.8 each scope takes its own lease (D-074). Under v0.9 the core's runner contract (D-077) adds runners that an organization runs on its own host; CyberSkill runs only its own, so no runner service is hosted for customers. |
| D-051 | **The EVOLVE package**: one signed, versioned artifact holds the plan, the templates, the checklist, the runner, the checks and the workflow files. A repository installs it by one pinned line naming the package, the version, the SHA-256 and the signer; an installer verifies all of them before anything is used; an update arrives as a pull request. The project's own rules file, and any template the project changes, stay committed in the repository (U-32) | The kit's mechanism (DEC-105, DEC-107, DEC-108), in a file of EVOLVE's own so that it works without SDD. A change of version or of signer is a reviewed change of the pin. Nothing exists of this today (`docs/product/baseline-v0.6-draft.md` §1) |
| D-052 | **EVOLVE's records**: files in the repository, with a fixed, versioned schema, written by the runner, hold the rounds, the findings with severity and status, the lanes, the costs, the state and the setup status. They are the truth and need no CyberOS installation. A connected installation receives a copy for its screens (U-33) | One source for each fact: a readable view is generated from these files, never written beside them (proposal 20). The copy is replaceable from the files and decides nothing |
| D-053 | **The stop rule and the loop's states**: the loop is in focused mode, with rounds one after another, until two clean audits in a row each have fewer than 5 low findings; then it does maintenance only. A confirmed high or medium finding, red CI on the main branch or a large merged feature returns it to focused mode. The loop is running, paused or stopped; the pause triggers of C10 and a reached round ceiling pause it (a week's or month's ceiling holds new rounds until the period ends or the ceiling is raised), and only an approver's answer releases a pause (S: C6, L72-73; C10, L117-124) | "Stop rule" is DEC-329's word; the strategy has no rule of that name, and this row reads it as the switch out of focused mode (proposal 6, Stephen to confirm). The loop has no end state: maintenance continues until a person stops it Under v0.8 each scope has its own stop-rule state and rounds; the kill switch stays one per repository (D-074). |
| D-054 | **Module off and the kill switch**: switching EVOLVE off puts every connected repository's loop into the stopped state and hides its screens: no new round starts and no scheduled job starts an agent or a step, a running round stops at its next step boundary (proposal 7), records stay, people can still fix by hand, and after switching on a loop that was running continues from the recorded step, and one that was paused stays paused with its cause (D-053). The kill switch is a separate, immediate stop: every job checks it before it starts anything and again before every push, merge and record write, and work in flight is abandoned (U-34; S: C3, L44; C9, L112) | A repository always has its own kill switch and stop instruction, with or without an installation. In the application S has both switches, and they only stop things. Either place stops the loop; it runs only when none is set Under v0.8 the installation also has one kill switch that stops every connected repository (D-074, v0.8 proposal 7). |
| D-055 | **Spending ceilings and secrets**: the rules file holds ceilings in US dollars for a round, a week and a month; every run records its cost in dollars with its token counts beside it. Two more amounts sit beside these three: a weekly ceiling for triage and outside-pull-request review inside the week's (A5, L342), and a ceiling for setup (proposal 32). At the round ceiling the loop pauses, and at the week's or month's ceiling no new round or batch starts, nor any other work that calls a model, except a hotfix and a release pull (A8.4, L440); only the project's owner (the one approver the rules file names as owner, proposal 24) raises one, by a recorded decision. Secrets live only in the code host's secret store; the application stores none (U-35) | No round starts unless the round, week and month ceilings are all set, and with no triage ceiling no triage runs. Dollars are computed where the agent tool reports only tokens. The strategy's own triggers stay beside the ceilings (a week at more than twice the recent average pauses the loop; A8.4, L442) Under v0.8 each scope has its own week ceiling, under one month ceiling per repository (D-074). |
| D-056 | **Alone and beside SDD**: standing alone, EVOLVE keeps its own decision queue, lessons and hand-over files and its own approvals. Where the repository has SDD, its questions, decisions, lessons and hand-overs go into SDD's records, its pull requests follow the project's merge rule, a defect against the approved specification may be fixed, and a specification that is wrong becomes a proposal for a revision. In CyberOS the merge rule is C-37 (U-36; DEC-302) | One behaviour per case and no second set of records beside SDD. Beside SDD the loop never edits approved text: where the specification is silent, the finding is also a proposal (proposal 12). With the kit off, only its questions, lessons and hand-over move to its own files, the runner itself applies the approval `[review]` would require before it merges a batch, and no feature or fitness lane runs (proposal 36). Beside SDD no feature or fitness lane runs: features and fitness changes are SDD tasks, built after Gate 1 (U-56 A, DEC-340). EVOLVE's own fixed-schema records (D-052) are kept in both cases |
| D-057 | **Approvals**: an answer or approval for EVOLVE counts where the strategy lets it count: from a named approver, in the forms the strategy lists (A10.10), under A10.1's limit on an account an agent also uses (from such an account only A10.1's three forms count). Beside SDD, an answer to a question of the loop is a decision row of SDD's records that names the project's designated approver as the one who answered and that the loop did not write (U-52 A; proposal 25), and an approval the project's merge rule asks of a person is given as that rule says. An answer given in the application does not count in the first release (U-37; S: A10.10, L515) | The application shows state and links to where an answer is given. Its two switches narrow what the loop does and never widen it, so they are not approvals. Silence is never approval (C9, L105) |
| D-058 | **Release authority and names**: in every project EVOLVE prepares a release (the notes and a pull request) and neither tags nor publishes unless the project's rules file turns that on. In CyberOS it stays off. Release notes name the level of the release: fix, feature or breaking. The EVOLVE package itself is named `evolve-vYEAR.MONTH.BUILD` (U-38; DEC-302, DEC-305) | Off is the default, so the strategy's automatic patch release is an option a project chooses, not the rule. D-044 names say when and in which order, not the level, so the notes carry it. EVOLVE has its own build counter, as every module has (D-044) |
| D-059 | **Models**: DEC-303's table of model and effort by kind of work is the default. The rules file names the exact model versions, and a finding is verified by a different model than the one that found it wherever two are available (U-39) | This replaces the strategy's rotation by audit number. A model change is a change of the rules file, never a silent default (A9.19, L488) |
| D-060 | **Where EVOLVE's source lives**: in the CyberOS repository under `evolve/`, beside `sdd/`, released by its own workflow. The strategy's repository keeps its history and points there. One set of gates and reviews governs both modules (U-40) | The plan's text stops being a document of its own repository: a change to it is a change in CyberOS, made under SDD. Other projects' loops no longer send pull requests, or anything else, to the plan's source (proposal 17) Under v0.8 one thing does reach the origin from other projects: a module-improvement note a person there sends after its preview, as an issue or pull request on the origin repository (D-069); nothing is sent automatically. |
| D-061 | **EVOLVE in the application**: an organization connects a repository to its installation. For each connected repository the screens show the state (running, paused or stopped; that EVOLVE is off is shown with the module switch on the organization screen, since its own screens are hidden then), the rounds with their results, the findings by severity with links to their pull requests, the spending against each ceiling, the setup status and the two switches. Apart from the switches the screens are read-only. The application keeps the copy of the records, the connection, the history of the switches and the people S named for the repository, and nothing else (U-41, U-42, U-47 A; what it keeps is proposal 16) | No start of a round, no answer and no approval from the application in the first release. Under v0.9 EVOLVE's pauses and questions show in the approval inbox as links to where they are answered; the answer itself stays outside the application in the first release (v0.9 proposal 6). It holds no code, no credential of the code host or of an AI provider, and no detail of a security finding. S registers a repository and removes its registration; S and the admitted people S names for it see its screens (U-47 A) Under v0.8 the screens also show each repository's scopes (D-074). |
| D-062 | **Pilots and proof**: EVOLVE's pilot before the first release is CyberOS itself, after its constitution revision is adopted: rounds until the stop rule (D-053), with its batches merged, and the release candidate built from the working-branch head after the batch merges, which a clean audit then read (C8, L92) (DEC-329; U-45 as DEC-335 answers it). The second pilot is vietlott, a repository without SDD, so EVOLVE stands alone there (U-54, DEC-340, which replaces DEC-335 answer 2). The install removes vietlott's committed 1.3.0 copy of the plan, its three templates, its state files and its rules file from main, and setup drafts the new rules file on the target and carries what still holds of its records into that rules file and into the loop's state on the state branch (proposal 38 (h)). Installed by the pinned line, it runs what AC-EVO-19 names. Its rules file names a target branch that deploys nothing and stands in for "the main branch" of the loop's rules: lanes combine into the loop's integration branch as everywhere, each batch merges into that target and never into vietlott's main branch, whose merge deploys the live site, and the first batch takes bootstrap to that target; D-058's paragraph on a main branch whose merge deploys does not apply there (proposal 38). Before each combine the target takes vietlott's main branch by a merge in that direction only, made by the orchestrator as a pull request merged with CI green, so the pilot works on what deploys, and red CI and the bench, if one is named, read the target (proposal 38). Nobody merges the target into vietlott's main branch during the pilot (the analyst's reading of DEC-340's "never into main"), nor any branch or pull request of the loop (proposal 38); if such a merge happens, R-48 is back and an approver sets the stop instruction (D-054) until Stephen decides by a decision row, and no approver withdraws it before Stephen's decision row in CyberOS's records says so, Stephen being a named approver in vietlott's rules file (proposal 38). Release authority stays off there, so the loop tags, publishes and deploys nothing. Since it runs the outside-input jobs, it keeps its state on a state branch protected by a ruleset (A7.5, L383; A7.4, L379), both Stephen's inputs (proposal 38). Its loop works through its own account, not the maintainer's (proposal 37; DEC-340 does not record it). Where a round is asked as proof, it is a round the package's tooling ran, not one a person ran by hand (proposal 26) | DEC-329 asks for adoption in CyberOS and a second pilot and does not say what counts as proof; DEC-302's order, which asked for full rounds proven, is replaced. A release with release authority on is proven on fixtures only (AC-EVO-13; U-54 follow-up A), and so are maintenance mode, the fitness loop, hotfixes and release pulls (proposal 34; AC-EVO-19). Merging vietlott's target branch into its main branch is no part of the pilot: during the pilot nobody does it (the analyst's reading of DEC-340's "never into main"), and what follows such a merge is proposal 38. The round run by hand that DEC-329 asks for is there to shape the tooling |
| D-063 | **The first release** holds two complete modules: SDD, and EVOLVE with its repository part and its application part, the module core included (DEC-329). It takes the name of the month its first candidate is built (D-044), and its notes name the version of each part it was tested with (proposal 31, carried from DEC-302's point 4) | The estimate recorded with DEC-329 is February or March 2027; U-44 B (about twice the tooling) makes it a later month, redone with the revision. Nothing here authorizes building. A third module is a later baseline |
| D-064 | **Switching the kit off in a repository**: the kit has one setting in the project's `sdd/sdd.toml` that turns it off. While it is off, the kit's required checks (`gate`, `review-evidence`) pass without checking and say on every run that the kit is off and since which commit, and its update job opens nothing; no record is changed or deleted, and the tools still run by hand. While it is off `review-evidence` still applies the review rule, with no author exempt, to any change of `sdd/sdd.toml` other than a change of the off setting alone, and any change of `sdd/kit.py` or the kit's workflow files; a pull request that changes only the off setting is outside that rule (proposal 35). Under v0.10 that rule covers a change of any workflow file under `.github/workflows/`, not only the kit's own (v0.10 proposal 3), and while the kit is off the exceptions of the agent account also hold (D-078). The setting is read from the base branch, as the `[kit]` pin and `[review]` are, so the pull request that turns the kit off is itself judged with the kit on, and the one that turns it on again is judged with it off; the first push after that runs every check in full (U-49 C, DEC-335). The pull request that turns it off follows the project's review rule as it stands, exempt authors included (U-57 B, DEC-340). Under v0.10 the agent account is not exempt for this pull request, because turning the kit off is a dangerous change (D-078); U-57 B holds for the other exempt authors, and only when each commit is theirs (D-079) | DEC-335 answer 9 chose this knowing it is a way to switch a project's gate off by one line, and under U-57 B an owner exempt from approval turns it off alone. While off nothing but those files is checked: rows written then are checked first when the kit is on again, and a failure then is the project's to repair. In CyberOS the setting is not used: SDD's checks here are required by the constitution (C-37), and turning them off would be a constitution change (proposal 33) |
| D-065 | **GOD over every rule (H, DEC-350)**: the organization owner (S) holds GOD for as long as they are S and grants it to whomever they choose: a person, or, on S's own responsibility, an agent or service identity. Under v0.12 (H, DEC-584, DEC-585) a handover makes no holding for an outgoing owner who may not hold GOD: a person who is not admitted, or a retired identity. The handover still goes through, because it is the way out. A later admission or a change back gives no GOD; a grant does. A GOD act may set aside any rule of the product and of this repository (DEC-350): D-026's process rules, the rules D-026 excluded as integrity rules (D-004, the decision record's actor, time, verdict and immutable subject, a missing approval never reconstructed as fact, byte-exact custody), EVOLVE's rules and guardrails, and the data itself, which it may change or delete. It cannot set aside D-066, nor DEC-350's own terms as U-60 A states them: only S grants and revokes the role, and no GOD act skips the statement of the risks (H, DEC-357). Under v0.11 a GOD act may set aside every rule other than the exceptions of D-082; the term that only S grants and revokes the role is not one of them in the product (Q21 A, DEC-503). Before each act that a rule would otherwise forbid, the risks are stated to the person who approves it (proposal 2), that person approves the act explicitly (for an agent acting where no person directs the session, S's approval of the standing statement at the grant is that approval, U-59 A), and responsibility for it rests with that person and the holder. The role carries no restriction: no list of excluded rules, no wait for anyone other than the act's approver, no second approval. Under v0.11 a grant in this repository carries the limits of D-080 and D-081, which the grant row states. Under v0.8 one more thing is outside a GOD act: the entitlement, which is CyberSkill's licence term (D-070). It is disclosed: the product's role list names every holder and says which are agents, and each act is shown where the rule it set aside would have shown its evidence (D-026, AC-16) | Replaces D-026's limits and §3's rule that only humans hold the role. Anyone S grants it to can do anything the product or the repository can do, other than D-066 and DEC-350's own terms as U-60 A states them (only S grants and revokes the role; no act skips the statement of the risks); what protects the organization is the statement of the risks, the record and S's revocation, not a limit on the role (R-54, R-55). In a self-hosted installation the installation's S holds and grants it (§3, v0.3 paragraph). Other repositories the kit governs outside an installation are not changed by v0.7. Under v0.11 a grant in this repository carries the limits of D-080 and D-081. Under v0.11 anyone who holds GOD can do anything the product can do other than the exceptions of D-082; what protects the organization is the statement of the risks, the append-only GOD record, the backups outside the database and the operator's owner recovery (R-78) |
| D-066 | **The GOD record is append-only, for GOD too (H, DEC-352, option A)**: every GOD act, every grant and every revocation adds one entry to the GOD record. An entry names the act, the rule set aside, the approver, the holder (and, for an agent, the person who granted it the role), the time, the exact subject by digest, the risks stated before approval and, for a change or a deletion, the digest of what was there before (proposal 3). No act, a GOD act included, rewrites or deletes an entry; an attempt is refused, naming the rule. A correction is a new entry that cites the one it corrects | The record proves who answered for each act even when the act deleted what it acted on. Deletion of an entry with a mark (B) or after a warning (C) was declined. Someone with direct access to the database, outside the application, can still alter the stored rows; proposal 4 makes that detectable (R-56) |
| D-067 | **Channels, named (H, DEC-379)**: CyberOS has delivery channels, by which other repositories and installations receive releases, and access channels, by which people and agents send input to an installation and get output back. The module-improvement note is the one way back to the origin (D-069). Delivery channels: the SDD kit as a signed artifact that a repository installs or upgrades by its pinned line (DEC-105 to DEC-108); an `apps-v` release that the operator applies with the installer's upgrade (D-030); each module's update notice (D-071); the entitlement file, installed by the operator or fetched (D-070, D-071). Access channels: the browser interface and the application shells (D-037); the installation's API; the CLI; local MCP; remote MCP (D-068) | Nothing is pushed into an installation or a repository from outside. Every artifact delivered is signed. An update pull request delivers nothing until a person merges it, and an upgrade happens only when the operator runs it; automatic updates stay out of 1.0. The installation stays on the customer's Supabase Cloud and Vercel projects, so every access channel reaches an online installation, wherever its caller runs. Earlier text that says "distribution channel" (DEC-101, the non-goals of 1.0) reads as access channel (reading, P) |
| D-068 | **Access channels for agents (H, DEC-379: C1 A, C2 widened, C3 A)**: the installation's API under `/api/v1` is the one interface every other access channel calls. The CLI (`cyberos`) runs on any machine and calls that API. Local MCP (`cyberos mcp`, over stdio) ships with the CLI. Remote MCP is an endpoint the installation serves, off until S turns it on, and a person connects to it by signing in through their own browser session. The CLI and both MCP forms act with a paired credential per person and device. Under v0.9 the CLI and MCP also act with an agent account's credential (D-075); its acts are recorded under that account, it never approves, and its stops go to the approval inbox (D-076). Under v0.11, in this repository, a GOD holder approves as Stephen (D-080; Q29 A, DEC-503). Under v0.11, in every installation, an agent account that holds GOD does the acts of S that D-083 names, recorded for S. It does each session-only act of D-083 by a GOD act that sets aside the session-only rule. It records a decision on member keys only by a GOD act that sets aside `core:not_owner`. The person makes it in their signed-in browser session, as the workstation connector is paired (ADR-003). It carries that person's rights only, has an expiry, can be revoked by the person and by S, is never logged, and is never a GOD holding. Each module declares its tools in its module declaration, each tool naming the API route it calls. A module that is off or not entitled has no tools, and a person sees only the tools their rights allow. Read and write tools both exist. Approvals are never tools: a gate verdict, the approval of a GOD act and a direction token (the token a signed-in person creates to direct one agent session, REQ-GOD-09) stay in the person's signed-in browser session | Every tool passes the same checks as the route it calls: the sign-in, the person's rights, the module guard (the check that refuses every operation of a module that is off) and the route's own refusals. So no channel can do what the browser cannot. An agent acting through a person's credential acts for that person and is recorded as that person through that credential; it holds no authority of its own (D-004). No MCP is needed to use CyberOS (the kit's files and a prompt still suffice), and the workstation connector's AI requests still carry no tool or MCP fields; this is a separate surface. Remote MCP is a new public surface on an installation where S turns it on (R-58) |
| D-069 | **Module-improvement notes back to the origin (H, DEC-379: N1 A, N2 A, N3 A)**: a module-improvement note is a core record kind, separate from a project's findings. It holds the module id and version, the place found (file or rule), what went wrong, the proposed change and the evidence. People and agents write it during work. It stays in the installation or repository where it was written, with or without EVOLVE. It leaves only when a person at the receiving side sends it, per note or per batch, after a preview that shows exactly what will be sent and blocks anything a secret scan or the project-content rule flags. It is sent as a prefilled issue or pull request on the module's origin repository, or as an export file; the sender shows the identity they choose. At the origin the analyst session dedupes notes by module and version and puts them to Stephen as questions, until EVOLVE takes that over; an accepted note becomes a revision, a release and its update notice. CyberOS itself and its own modules use the same kind, their channel being this repository's records | A send that a person starts after a preview is neither telemetry nor CyberSkill access (D-033 clause); nothing is sent in the background. Stephen decides how each module evolves. Project content that the rule recognises cannot be sent; text that neither the scan nor the rule recognises leaves only if the person sends it (R-60) |
| D-070 | **Module entitlement controlled by CyberSkill (H, DEC-379: E1 to E5 A)**: every module except the core needs an entitlement, SDD included. CyberSkill issues one file per installation. The file names a random installation id made at install (never derived from the customer's name), the module ids, an end time and an issue serial. CyberSkill signs it with a key held offline. The installation holds only the public key, as `kit-signer.pub` does for the kit, and checks the file offline. The operator installs the file through the installer. S switches on only an entitled module, and switches off any module at any time; the entitlement never switches a module on by itself. From 30 days before the end, S sees a notice. At the end, or when the file is missing or fails to verify, the module turns off under the existing off rules: every record kept, nothing published, every operation refused (v0.8 proposal 10 keeps its export open to S). Under v0.13 (H, DEC-593) that export covers each project, also a project that S is not a member of; S reads nothing else of such a project, and each export is recorded while the module stays off. A new valid file lets S switch it on again. A GOD act never sets the entitlement aside, because it is CyberSkill's licence term, not one of the installation's rules: its refusal code, like `god:not_owner` (the refusal that keeps owner-only acts with S), is never set aside. Under v0.11 `god:not_owner` is a code that a GOD act may set aside (D-082), so the comparison no longer holds. Its causes `user-admission` and `holding-record` are settable too (Q32 A, DEC-507). The entitlement's own code is still never set aside. Payment stays outside the application: CyberSkill issues files after payment by its own means | This is U-12's option B, a signed file the application checks offline; the licence terms themselves stay with U-11. CyberSkill decides which modules an installation may use without any call into it. The core and switching off never depend on the entitlement. The signing tool lives in CyberSkill's own repository; the private key never reaches an installation or this repository's CI (R-59). CyberSkill issues its own installation, and every existing customer installation, a file for that installation's id before or at its upgrade to the release that brings entitlement, so nothing in use today switches off (v0.8 proposal 8). The entitlement governs a module's application part; a module's repository part stays governed by channel access by grant (D-032; v0.8 proposal 9). An expired or missing file turns paid modules off for a customer who renewed late (R-61) |
| D-071 | **Outbound requests S turns on: the update check and the entitlement fetch (H, DEC-374; DEC-379: E6 A)**: each module tells its receiving side when a newer release exists. Its repository part has a scheduled job that opens an update pull request, as EVOLVE's package does (D-051). The application's Maintenance tab (the operator's screen for upgrades, backups and diagnostics) shows "update available" from the private release feed, read with the installation's grant; this check is off until S turns it on (v0.8 proposal 11). The installation may also fetch a new entitlement file, off by default and turned on by S. Once a day at a fixed time a scheduled job asks a CyberSkill endpoint for the newest file for this installation id, sending only that id and the serial of the file it holds. It installs the answer only if the signature verifies, the installation id matches and the serial is newer. A failed fetch changes nothing and keeps the current file until its end time. The endpoint serves files already signed, so no signing key is online | The update check and the fetch are outbound requests that S turns on and that carry no usage and no records: not telemetry and not CyberSkill access (D-033 clause). Nothing installs an update by itself; merging the update pull request and running the operator's upgrade stay a person's act. S turns either off at any time |
| D-072 | **One install contract for every module (H, DEC-371 (1) and (2))**: the core declares one install contract that every module's repository part follows, in a new repository (greenfield), an existing one (brownfield) and one partly set up by an earlier version (bluefield). It detects the case, shows a setup report before it writes anything, says what the module writes, names its refusals and gives the undo. The module declaration also declares the module's access surface (D-068) and its update notice (D-071) | A later module installs the way SDD and EVOLVE do, without a change to either. Which release carries the CLI, API and MCP surface, and the criteria for the install contract and for "never logged", are set by revision v0.27 |
| D-073 | **Every version number in the form `yyyy.m.n` (H, DEC-372, DEC-373)**: releases, the kit, the EVOLVE package, the shells, document versions (constitution, specification, plan, tasks, architecture, ADRs, baselines) and revision numbers are written `yyyy.m.n`, the month with no leading zero. Each thing has its own counter, which continues from where it is and never restarts at 1 (V1 A). A document's version names the month it is written, fixed before hashing (V2 A); a release names the month of its first candidate's build, in UTC (V3 A). The records call SDD's first release "1.0.0"; its version number is `yyyy.m.1` | Each counter continues from the last old-form number in force when the calver revision passes Gate 1; texts approved before then, this baseline and revision v0.27 included, keep their old-form numbers (reading, P). DEC-373 named v0.8 `yyyy.m.8` and v0.27 `yyyy.m.27`; this reading keeps their old-form numbers instead, because nothing changes before the calver revision passes Gate 1 (DEC-372). DEC-373's examples (the specification after 0.21, the plan and the tasks after 0.26) were written before revisions v0.26.4 and v0.27 moved those counters on; the numbers themselves go in the mapping table of v0.8 proposal 6. Frozen files, every existing tag and append-only rows keep their numbers. The design system `@cyberskill/design` keeps its own semantic versions, since other code depends on it by version range (P) |
| D-074 | **EVOLVE scopes and dependent repositories (H, DEC-371 (4) and (5))**: setup asks for the scope, the whole repository by default. Scopes never overlap. Shared paths (root configuration, lockfiles, CI, globally numbered migrations, the rules file) form a repository scope. Each scope has its own lease, rounds, week ceiling and stop-rule state, under one month ceiling and one kill switch per repository. A lane changes only its own scope's paths and hands other findings to the owning scope. There is one merge queue per repository, and a slower whole-repository audit runs beside the scopes. The application shows scopes per repository. A repository that the loop's repository depends on is read-only to the loop: checks use the pinned version, and moving a pin is an ordinary fix. An upstream finding is handed through the core's stream (D-048) when that repository is connected with EVOLVE on, and is otherwise shown to a person. No breaking change crosses repositories automatically. Submodules and vendored copies are outside every scope. The installation's kill switch stops every repository; ceilings stay per repository | Built by the EVOLVE revision that follows revision v0.27, not by v0.27. The installation's kill switch is a new switch beside each repository's own switch (v0.8 proposal 7) |
| D-075 | **The agent account (H, DEC-382: A1 A, A2 A)**: an agent that works through CyberOS acts under an agent account: a service identity of the installation that S registers with an answerable person (the person who answers for what it does). S, or a project's designated approver for that project, gives it rights per project, as few as its work needs. Every act it makes is recorded under it, so the record shows which acts an agent made. It never approves anything a person must approve (D-004), and it never grants an approval request (D-076). Under v0.11, in this repository, the approvals of this account count as Stephen's own while it holds GOD (D-080; Q29 A, DEC-503). Under v0.11, in every installation, an agent account that holds GOD does the acts of S that D-083 names, recorded for S. It does each session-only act of D-083 by a GOD act that sets aside the session-only rule. It records a decision on member keys only by a GOD act that sets aside `core:not_owner`. In CyberSkill's own installation it is the cyberskill-agent account (DEC-342 answer 3). Stephen's standing choice is that this account never holds GOD in CyberSkill's own installation or in this repository; the product keeps D-065, so a customer's S may still grant GOD to their own agent, with the risks stated (R-54). Under v0.11 Stephen may grant GOD to this account here and in CyberSkill's own installation (D-080) | Distinct from a paired credential (D-068), whose acts are recorded as the person's. It is not a person: it does not count among the people on a project for D-045 and needs no admission (D-015). Agents in this repository still never invoke, assume or anticipate a GOD override. Under v0.11 a holder in this repository makes GOD acts under its grant (D-080); every other agent still never invokes, assumes or anticipates one |
| D-076 | **The approval inbox (H, DEC-382: I1 A, I2 A, I3 A)**: the core keeps an approval inbox that lists every pending request: every point where an agent stops and a person must act. What granting does: it opens the act the person would make anyway (a gate verdict, an acceptance, a GOD act with its statement of the risks), made in their signed-in browser session and recorded as today. New kinds of request: those with no act of their own today get a grant record naming the request, the person and the time. They are spending, a database push (staging included), a tag or a release, a change to approved text or the constitution, a choice the approved text does not settle, and an action a rule refused. Who grants: whoever the rule for the act names, such as the designated approver for a gate, S for spending and the module switch, and the approver a GOD act needs for that act. In CyberSkill's own installation that is Stephen for every kind. Under v0.11 D-083 states who else grants there. Under v0.11 a GOD holder there may also grant them, for Stephen, other than a request of kind `god_act` (D-083). An agent holder grants as the part B clause appended to "The agent account never grants, its own requests included" says. The agent account never grants, its own requests included. Under v0.11, in this repository, a GOD holder does Stephen's acts directly as Stephen (D-080), not as grants of the approval inbox. Under v0.11, in every installation, an agent account that holds GOD grants the requests that S may grant, other than one of kind `god_act`, recorded for S with the holder named (D-083). Each grant is a GOD act that sets aside the session-only rule. A grant of its own request also sets aside the rule that no one grants their own request (DEC-459, D-083). No approval is a tool, as D-068 says. How this repository records a grant: for work here, the analyst session quotes the grant, with its record id, in the decision row, as it quotes Stephen's words from a session today; no other writer of decision rows is added. Under v0.11 an analyst session of a GOD holder also writes decision rows, for Stephen (D-080); the acts that a holder does as Stephen in this repository are not requests of the approval inbox | A gate verdict keeps one form, the gate's own. The inbox is a list and a way in, not a second way to approve. It is called the approval inbox to keep it apart from EVOLVE's finding inbox (§6) |
| D-077 | **The runner contract (H, DEC-382: R1 A, R2 A)**: the core declares a runner contract. A runner takes work from CyberOS through the CLI and MCP (D-068), under the agent account (D-075); works in its own worktree; pushes branches only; writes its results back; runs one heavy run at a time; and stops at its stop switch in CyberOS before its next push, merge or record write. Under v0.11, while the agent account holds GOD in this repository, no runner runs here under its login (D-080). Under v0.10 a runner pushes its branch, opens a pull request and merges it by the agent merge rule (D-078), where v0.10 proposal 6 allows it; elsewhere it pushes and opens the pull request only. It holds only its own tokens and its own AI key, never a production database credential and never a right to change rulesets, so a database push is always an approval request a person carries out (v0.9 proposal 7: no database credential that can push, staging included). Under v0.10 its code-host token has Contents write and Pull requests write, with no administration right, and Workflows write only on CyberSkill's own runner (v0.10 proposal 7). Spending caps per day and per month in CyberOS pause it when reached, until a grant. A runner runs on a host the organization runs: a cloud machine, an office machine, or its code host's CI. CyberSkill runs only its own runner, on a host Stephen approves as spending | No runner service is hosted for customers by CyberOS or CyberSkill (D-050 clause). What a runner writes back is reported progress and submitted evidence for a person's assessment; it never accepts or approves anything (D-075, D-076). The application itself still starts nothing and runs no test. The rules for the runner's AI key are v0.9 proposal 8. Under v0.11 this stays, also for a runner under an agent account that holds GOD: a runner does none of the acts of D-083 |
| D-078 | **The agent merge path (H, DEC-424, DEC-425, DEC-428, DEC-429, DEC-430)**: in a project that names an agent account (`[roles] agent_account`, its code-host login), that account is an exempt author of the review rule, except for a dangerous pull request. A dangerous pull request has one or more dangerous changes: a gate rule; any path under `.github/`; any part of `sdd/sdd.toml`; a tool that a required check runs, with its imports; an approved text; a records line of Stephen's act; the agent discipline files; the files that decide what the gate job runs, an added `nosem` line included; the controls of the runner's merge and of the inbox (v0.10 proposal 1). A dangerous pull request needs Stephen's approval on its head commit, and the agent then merges it. Under v0.11 the dangerous pull request of a GOD holder passes on the independent-review comment of D-080 (the latest such comment reports zero findings on its full head commit SHA), except one that carries a row kept for Stephen (D-080, D-081). The agent turns on auto-merge for its other pull requests when its independent review covers the head commit with zero findings. When the check cannot tell whether a pull request is dangerous, the pull request needs Stephen's approval. Under v0.11 such a pull request of a GOD holder is judged dangerous and, because the check then cannot tell whether it carries a row kept for Stephen, it needs his approval (D-081). A runner under the agent account merges by the same rule, where v0.10 proposal 6 allows it. The exceptions of the agent account also hold while the kit is off (v0.10 proposal 11). U-57 B holds for the other exempt authors | The agent never approves a pull request, never merges a pull request of another author, and never changes a setting, a ruleset or a protection. What stays with a person: gate verdicts, database pushes, spending, tags and releases, approved-text changes and open choices. One function decides "dangerous change", and the kit ships it, so the rule holds in every installed project. The independent review is agent discipline, not a check that GitHub enforces (R-65). Under v0.11, in this repository, a GOD holder approves (Q29 A, DEC-503), merges, changes settings, records gate verdicts with an independent review and decides open choices as Stephen (D-080); pushes of the main database, release tags, spending above the limit, the kept rows and the other cases of D-081 stay with Stephen. A holder records the Gate 1 verdict of an approved-text change, except a kept one. Under v0.11, in this repository, a GOD holder approves (Q29 A, DEC-503), merges and changes settings as Stephen (D-080) |
| D-079 | **An exempt author's commits (H, DEC-428, DEC-430)**: the exemption of an exempt author, the agent account and an exempt person alike, covers a pull request only when each commit of the pull request is that author's commit: GitHub shows it as verified (signed), and its committer is the author. When one commit is not, or when the check cannot tell, the pull request needs Stephen's approval. Under v0.11 this holds also for a pull request of a GOD holder: the independent-review comment of D-080 covers only its dangerous pull request whose commits are its own. Every exempt author signs his commits | An account with write access cannot add its commits to an exempt author's pull request and merge it with no approval. An author whose commit is not signed commits the work again, signed, on a new branch; nobody force-pushes. In the withdrawal path of DEC-429 Stephen commits the agent's work again under his own name and signs it |
| D-080 | **A GOD holder acts as Stephen in this repository (H, DEC-497, DEC-499)**: Stephen may grant GOD to the agent account in this repository and in CyberSkill's own installation (DEC-499 Q1 B). In this repository he may also grant it to any other account he names (`review-evidence` treats such an account by the ordinary approval rule: Q28 A, DEC-503). Only Stephen grants, renews or revokes the role here (Q14 A; Q21 A, DEC-503). A grant is a decision row in his own words, in the language he used with an English gloss, that names one account, the standing statement of the risks (v0.11 proposal 7), the sessions (v0.11 proposal 3) and the credentials (v0.11 proposal 4). In this repository the gate verdicts, approvals (its GitHub approval never counts for `review-evidence`; Q29 A, DEC-503), merges, decisions and setting changes of a holder count as Stephen's own acts, as those of the `zintaen` account do; its actor cell names the holder "for Stephen Cheng" (in this delta a holder label is the text "<holder> for" before Stephen's name in an actor cell, for example "cyberskill-agent for Stephen Cheng", not a label in parentheses); responsibility rests with Stephen and the holder. The standing statement of the grant covers each act of the holder, with no question before each act (Q7 A). An act that sets aside a rule stays a GOD act, with its `override:` tokens, and its row cites the grant row (v0.11 proposal 9). A holder records a gate verdict only when an independent review of the exact subject commit reports zero findings and the row names the reviewer's kind and identity and the SHA-256 of its report (Q5 B), and it records decisions only in its analyst sessions (Q6 A). Its dangerous pull request passes `review-evidence`, in place of Stephen's approval, when the latest independent-review comment by the agent account's login reports zero findings on the full head commit SHA, except a pull request that carries a row kept for Stephen (Q4 B, Q15 A; v0.11 proposal 6). The role is used only in sessions that Stephen starts or directs and in unattended runs that a decision row names; never in a run that an event starts; while the agent account holds GOD, no runner runs in this repository under its login (Q2 B). A holder does not merge by a bypass actor of the `.github` repository ruleset 29248426, or by the Organization admin bypass actor of the rulesets 27043586, 27176481 and 27135947 (a rule only, R-74; Q27 A, DEC-503). In the `.github` repository a pull request needs a human code owner. Stephen revokes by a row, or at once on GitHub with the row the same day (Q11 B). Each grant ends at the next monthly review unless Stephen renews it by a row (Q17 B) | Here and in CyberSkill's own installation it replaces D-075's standing choice; in this repository it also replaces D-078's "never approves" (Q29 A, DEC-503) and "never changes a setting, a ruleset or a protection", and Stephen's approval of a holder's dangerous pull request (D-078); D-079 still holds (each commit must be the holder's own signed commit), and it qualifies D-077: no runner under the agent account's login while it holds GOD. The records stay: a decision row before each setting change and a read-back row after it, the independent agent review on each pull request that changes `app/`, `sdd/tools/` or `.github/`, the GOD record, and the session end rows. Stephen reads them after the act. How a holder's acts count as S's own in other installations, and in CyberSkill's installation beyond holding the role, is part B (Q22 A, DEC-503) |
| D-081 | **What still goes to Stephen (H, DEC-497, DEC-499)**: in each case below, and also when it cannot tell whether a case applies, a holder asks Stephen before the act and waits for his answer. The cases: a charge that would take the new charges of the calendar month (at +07) above 200 USD (only new charges count: Q23 A, DEC-503), or any new paid service (Q8 B; v0.11 proposal 1); a logic conflict (Q9 A; v0.11 proposal 2); an irreversible act for which nothing restorable can be saved first (Q10 B; v0.11 proposal 5); a change to Stephen's organization role or to the list of organization owners, and any change after which no human owner who is not a holder stays (Q18 A); a push of the main database, and a release tag (Q19 A). The rows kept for Stephen stay his: a grant, a revocation, his acceptance of a baseline delta, a constitution adoption, the Gate 1 verdict of a revision that changes GOD or the limits of a holder, his answer in a case of this row; and (P, v0.11 proposal 6) a renewal, a row that names an unattended run of a holder or widens the permissions of its tokens, a progress row that records a push of the main database (`main-schema:`), and a change of `sdd/sdd.toml` (Q30 A, DEC-503). Each needs his own approval by the `zintaen` account on the head commit of the pull request that carries it (Q15 A) | Charges inside the plans and quotas that Stephen already pays for are not new charges (Q23 A, DEC-503). An owner holder can edit a ruleset and can make new credentials, so several of these limits are rules that GitHub does not enforce (R-74, R-75) |
| D-082 | **GOD as developer mode (H, DEC-427, DEC-429, DEC-430; Q21 A, DEC-503)**: a GOD act may set aside every rule, the term that only S grants and revokes the role included. It cannot set aside two things: the GOD record is append-only (D-066), and no GOD act skips the statement of the risks. Two terms of the product stay outside a GOD act: the entitlement (D-070) and the cancel of a pending owner recovery, which only S does (not an S who got the role by a GOD act; P: the draft's confirmation 7, the coordinator's choice). Under v0.12 two more terms stay outside a GOD act: the send of an improvement note, which only the person's own signed-in session does (H, DEC-578; constitution v0.17), and a secret value in the inputs of a GOD act: an act is refused before it writes anything when a declared input holds a secret, and a key typed into free text is not caught (H, DEC-585, DEC-586; constitution v0.18). Under v0.14 (H, DEC-614) one more term stays outside a GOD act: the 30-day limit of a workstation attestation (DEC-083); no GOD act extends it, so each workstation confirms again at least every 30 days. S grants and revokes with no act; a holder who is not S grants or revokes the role, S's included, and may change who is S, by a GOD act. The operator's owner recovery revokes the GOD holding of every account other than the new S. It stays available after any GOD act. No GOD act cancels, changes or deletes a pending recovery or the decision rows that it reads (P: the draft's confirmation 5, the analyst's reading of DEC-429). Another act's row and a direction token are subjects of a GOD change or delete (DEC-430); the GOD record keeps each act's entry and digests. A GOD act names a row of a table of the application's schema (`public`); the database's own schemas (`auth`, `storage`) are outside GOD acts (DEC-429). The limits that revisions v0.27.1 to v0.27.6 added after DEC-427 also go, as every other limit (Q32 A, DEC-507): a GOD act may run the owner's handover, may set aside the causes `user-admission` and `holding-record` of `god:not_owner`, and may run the functions of the approval inbox and of the paired credential; the cancel of a pending owner recovery stays outside a GOD act, as this row says. In this repository only Stephen grants and revokes (D-080). In CyberSkill's own installation a rule for its holders applies: a holder does not grant or revoke the role by a GOD act (Q14 A; Q21 A, DEC-503). There, a holder also asks Stephen before an act that changes who is S or ends his role (Q18 A; P: the analyst's reading of Q18 A for the installation) | Anyone who holds GOD can do anything the product can do, other than the exceptions of this row. What protects the organization is the statement of the risks, the append-only GOD record, the backups outside the database and the operator's owner recovery (R-78). The act's own mechanism stays (DEC-429): who proposes and approves an act, its statement, its state, its staleness, its once-only use and its direction token. This repository's decision log stays append-only (D-066, §3 "GOD over every rule - v0.7" proposal 6) |
| D-083 | **A holder does the acts of S (H, DEC-499 Q1 B; Q22 A, DEC-503)**: in every installation, the acts that S may do under the rules are open to a GOD holder, a person or an agent account. These acts are: grant an approval inbox request other than one of kind `god_act`, and record a gate verdict, an acceptance or a decision (P: the analyst reads the list of the Q22 A option as closed; a decline of a request is not among them). The grant of a `god_act` request is the approval of the act, which stays with the act's approver (D-082, DEC-429). In this row and in the texts that cite it, "grant a request" means a grant through the inbox's grant function, of a kind other than `gate1`, `gate2`, `acceptance` and `god_act`. A holder's gate verdict or acceptance closes a pending request of kind `gate1`, `gate2` or `acceptance` as ADR-019 point 3 says; for these kinds the gate's own rules govern (REQ-INB-04). The definition is the analyst's reading of Q22 A (P); it does not remove these kinds from the requests that a holder sees. The inbox lists a request whose `who_grants` is S, other than one of kind `god_act`, also to a current holder, the kinds `gate1`, `gate2` and `acceptance` included (P). In the product, "a decision" covers two kinds of act (P). The first is the grant of a request of the kind "a choice the approved text does not settle" (D-076; code `open_choice`), which follows the rules of a grant. The second is S's recorded decision on member keys (spec REQ-KEY-02, AC-KEY-01), which is not session-only. Under v0.13 (H, DEC-592) each act of S that changes who has access, a secret, where data is sent or whether the installation runs is session-only, and S can turn remote MCP off during a maintenance window; this decision is one of these acts. A person holder records it with no GOD act. An agent holder records it only by a GOD act that sets aside `core:not_owner`. The handover of the owner role, the cancel of an owner recovery (DEC-429) and the end of an admission are not in this list; D-082 decides them (Q32 A, DEC-507). In this repository a decision is a decision row (D-080). Each is recorded for S, with the holder named. An act that a rule forbids stays a GOD act, with its statement of the risks and its approval (DEC-429). Only in this repository does the standing statement of a grant also cover each act in a session that a person directs (Q7 A, D-080). In the product, an agent's act where no person directs the session keeps the standing statement that the granter approved with the grant, S or a holder who granted by a GOD act (D-082; v0.10 §3 "GOD over every rule - v0.7" proposal 2, U-59 A). So an agent holder where no person directs the session may do the acts of this row under that standing statement, with no person present (P; R-78). An agent account does a GOD act where no person directs the session only when it is registered as unattended (REQ-GOD-09), by S or by a holder's GOD act that also sets aside `god:not_owner` (D-082). The registration needs a GOD act that sets aside `agent_unattended` (DEC-459 (4), DEC-460 Q1; ADR-019 point 1 and "GOD and these rules"). A runner (D-077) does none of these acts, also under an agent account that holds GOD (P). The API refuses each act of this row, and each GOD act for one of them, when the caller's credential is that of an agent account that has a runner (ADR-019 point 4: the API finds the runner from the caller's credential). So an agent holder that does these acts has no runner. The gate verdict, the acceptance and the grant of an inbox request stay session-only (D-068, D-076; spec REQ-CH-06). An agent account has no browser session, so for an agent holder each of these acts is a GOD act that sets aside the session-only rule, with its statement and its approval (P). A GOD act may run the functions of the approval inbox (Q32 A, DEC-507). The answers of DEC-499 about this repository and GitHub (Q2 to Q6, Q8, Q10 to Q13, Q15, Q17 to Q20) have no product text; in CyberSkill's own installation they are rules for its holders | S still answers for each act of a holder (DEC-350). The record shows who acted for S. A holder that grants its own request sets aside the rule that no one grants their own request (DEC-459), so that grant is a GOD act with its statement and approval (D-082) |
| U-01/U-02 | User selected native core plus both independent optional export/diagnostic adapters, default off | Interoperability now with maintenance cost; production inbound parsing remains excluded |
| U-05 | User selected staged Spec-as-Source adoption | Proof slice before pilot use, then explicit expansion milestones; transitional drift must stay visible |
| U-04 | User selected A: delegate project policy/settings and complete project exports within Stephen’s organization limits | Stephen retains organization policy, budgets and approved AI/toolkit catalog; approvers act only within their project and cannot weaken those limits. Membership and both human gates remain unchanged. Under v0.13 one exception to membership: S's export of each project after the end of a module's entitlement (D-070, DEC-593). In a self-hosted installation (D-027), 'Stephen' means that installation's organization owner (S). In CyberSkill's own installation S remains Stephen. Under v0.6 an approver's export is refused while SDD is off and works again when S switches it on (U-50 A). |
| U-03 | User selected B now: individual workstation models, including LM Studio and Ollama; A later: shared CyberSkill-managed inference | Existing team practice informs the pilot route. Workstation availability/setup is an explicit trade-off; no shared-host purchase, migration date, exact runtime/model or implementation is authorized Under v0.6 it governs the application's guided discovery. EVOLVE's agents are external coding agents under §8, run with the model the rules file names (D-059), and are no reroute of any request of the application. |
| U-06 | User selected A: human contribution-based own-work review, including AI assistance | Record humans who authored/applied relevant spec/plan content or produced, materially directed or changed implementation. Missing attribution blocks the affected gate; approver contribution requires another member's review. Mere upload/administration is not contribution; external declarations remain human-assessed evidence. Under v0.5 "another member" follows D-045: on a two-person project the person who is not the approver; on a one-person project an independent review attached before each gate (U-29 A). Attribution is required in every case, and missing attribution still blocks. |

## 3. People, permissions and GUI journeys

Stephen admits pilot users, appoints/replaces project approvers and controls the shared AI budget. Administration alone does not expose project content. A designated approver must be an admitted project member. Ordinary members author, report, submit and review only within their project; reviewers also require membership. AI has no admission, permission, approval or acceptance authority. Under v0.9 an agent account holds the per-project rights S or a designated approver gave it, and never admits, approves or accepts (D-075). Under v0.8 an agent acting through a person's paired credential acts for that person and holds no authority of its own (D-068). Under v0.5 the independent reviewer of a one-person project (D-045) is not a project reviewer and needs no membership (D-013 clause). Under v0.6 unchanged for SDD and for the application: EVOLVE's agents admit nobody, hold no role, and approve and accept nothing in SDD. Inside a repository, an EVOLVE agent merges only what the project's merge rule lets merge with no person: standing alone, a batch pull request with CI green under the rules file the owner merged (D-056), and, where the owner turned release authority on, the release pull request as D-058 says; in vietlott's pilot, also the orchestrator's pull request that takes vietlott's main branch into the target (proposal 38 (b)); beside SDD, whatever that project's rule says. Where merging deploys and release authority is off, it merges nothing into the main branch (D-058). It never gives an approval that the code host, the rules file or SDD asks of a person (D-057). Under v0.7 an AI, agent or service identity that S has granted GOD holds that role's authority, on S's responsibility (D-065).

**GOD** is an organization-level role with one or more human holders; Stephen is the initial holder. Grants and revocations are recorded decisions made only by Stephen as organization owner (S); a holder cannot grant the role to others, cannot delegate it, and it is never held by an AI, agent or service identity. GOD may bypass a *process rule* (listed in D-026) only by recording an **override**: actor, time, rule bypassed, exact subject digest, rationale. The override is an immutable decision shown wherever the bypassed evidence would have appeared. GOD cannot bypass an integrity rule: AI has no authority (D-004); decisions keep actor, time, verdict and immutable subject with coherent ordering (§4, AC-18); a missing approval is never reconstructed as fact (§4); accepted records stay in byte-exact custody (D-018). Membership stays necessary for content access, including for GOD. Under v0.7 (D-065, D-066) the limits of this paragraph are lifted: S holds GOD while S and grants it to a person or, on S's responsibility, an agent or service identity; a GOD act may set aside any rule, an integrity rule included, and may change or delete data, once the risks are stated to the person who approves it; the only rules it cannot set aside are that the GOD record is append-only and DEC-350's own terms as U-60 A states them (only S grants and revokes the role; no act skips the statement of the risks): a holder who is not S still cannot grant or revoke the role. Under v0.11, in the product, the only rules it cannot set aside are the exceptions of D-082. There, a holder who is not S grants or revokes the role only by a GOD act. In this repository, and as a rule for its holders in CyberSkill's own installation, only Stephen grants and revokes (D-080, D-082; Q21 A, DEC-503). Membership stays necessary for a holder to read a project's content only until a GOD act sets that aside, which the record then shows.

Under selected U-06 A, accountable contributors are the humans who authored or applied the relevant specification/plan content, or produced, materially directed or changed the delivered implementation, including through AI agents. Record tools and the submitter separately. Uploading another member's unchanged work, comments, progress reporting or administration alone does not make someone a contributor. Missing or unresolved attribution blocks the affected gate. External contribution declarations are evidence for human assessment, not independently certified authorship.

Check current identity, membership, role, revision and prerequisites when every protected retrieval or state change executes, including direct requests and attachment access. Removal/reassignment governs subsequent actions without rewriting historical attribution or leaving an invalid active approver. Assignment controls can operate on project identifiers without exposing content. Record human actor/time, immutable decision subject and qualifying review; retries must not invent extra decisions. Under v0.7 a GOD act may set this aside (D-065); its entry in the GOD record names the holder, an agent included, and the approver (D-066).

| Journey | Required GUI behavior |
|---|---|
| J-01 Enter/administer | Sign in; see only assigned projects; Stephen admits/appoints, and approvers manage already-admitted members, project policy/settings and complete project exports within Stephen’s organization limits. Project creation/initial assignment cannot grant broader rights. Under v0.5 a removal that would lower the case the project's current members make is S's act (D-045, D-014 clause). |
| J-02 Discover/write | Capture intent, questions/answers, non-goals and visible assumptions. Ask one question at a time; offer editable AI proposals. Applying a suggestion changes a draft, never approval. Show selected context. Preserve unsaved work after failures/conflicts and require reconciliation with newer saved content |
| J-03 Plan/review | Prepare one package of specification, criteria, plan and bounded tasks. Proposed additions: policy-version reference, relevant ADRs, change boundaries, verification procedures and documentation obligations. Distinguish resolved requirements, deferred scope and delegated engineering choices; expose blockers and own-contribution review |
| J-04 Hand off/track | Copy/download identified approved work and a portable checkpoint; show current authorization/pause and attributed progress. Use optional toolkit formats independently. Completion reports do not accept work; external copies cannot be recalled |
| J-05 Submit/accept | Use a form for exact package/delivery IDs, declared human contributors and agent operators, criterion-linked evidence, attachments and results. Keep submitter and tool identities separate from contribution. Record findings, resolutions and per-criterion assessments. Show mismatches, missing evidence and blocking findings; only the designated human accepts eligible exact work. Apply selected U-06 A to determine required own-contribution review. Under v0.5 who records the assessments and who gives the own-contribution review follow D-045. |
| J-06 Revise | Every approved-content change creates a replacement draft. Current approval continues unless paused; replacement approval supersedes it for unfinished work. Preserve previous submissions/decisions without relabeling them as current evidence |
| J-07 Develop SDD using SDD | Use the stable accepted release to manage the next candidate, tested separately. Preserve authority during updates, initial import and recovery. Show target intent, accepted capability and deployed release separately |

Under selected U-04 A, Stephen controls organization policy, budgets and the approved AI/toolkit catalog. Designated project approvers manage their project’s policy, select eligible profiles/integrations and perform complete project exports within those limits. They cannot weaken organization restrictions, raise shared budgets or approve a new catalog entry. Membership remains necessary for project content access/export, including for Stephen; administrative status does not override project privacy. Under v0.7 a GOD act may set this aside (D-065), as the GOD paragraph (§3) says. Ordinary members do not acquire these administrative rights. Both human gates and own-contribution review remain unchanged except by a recorded GOD override (D-026). Under v0.5 who gives the own-contribution review follows the number of people on the project (D-045), and a removal that would lower that number's case is S's (D-014 clause); otherwise only a recorded GOD override changes them.

**Self-hosted installations (v0.3).** In a self-hosted installation (D-027), 'Stephen' means that installation's organization owner (S). In CyberSkill's own installation S remains Stephen. In a self-hosted installation, the first GOD holder is its first owner (D-031), and only that installation's S grants or revokes the role. No CyberSkill person holds GOD in a customer installation. Everything else in this section applies unchanged inside every installation (D-027). Under v0.7 the installation's S holds GOD and grants it as D-065 says, to whomever that S chooses, a CyberSkill person included; no CyberSkill person holds it there unless that S grants it.

### First-day use — v0.5 (D-038 to D-043)

**H — DEC-301 (2026-11-27).** A new person of any role uses SDD from the first day by looking at the screen; a guided
tour is the last resort.

#### Arrangement by role and first run (D-038, D-039)

**Adds.**

- My work opens with a first-run panel. For each of the person's projects it names their roles in words (member,
  project approver, evidence reviewer, reviewer of the approver's work), one sentence per role taken from the glossary,
  who holds the other roles, and the person's next step: the first item of their turn, or that nothing waits. For the
  organization owner it lists the setup steps still open, each from records: people waiting for admission, no project
  yet, a project without an approver, or of two or more people (D-045) without an evidence reviewer. The panel is
  open while the person has no recorded action in that project and collapsed after, never gone.
- Per role, what a role does not use on day one is collapsed behind one "More" control on the same screen (U-25 A).
  The starting table, P, for the plan to confirm against the walk:

  | Role | Shown up front | Behind "More" |
  |---|---|---|
  | Member | My work; project Work; draft Write (and Discover when AI is on); package Plan, Work, Deliveries; revision; delivery | Capabilities and releases, Coverage, Records, package History; My workstation when no workstation profile is enabled in any of the person's projects |
  | Project approver | Member's, plus People and settings, and the decision on revision and delivery | Capabilities and releases, Coverage |
  | Evidence reviewer | Member's; on a delivery, the assessments first | as Member |
  | Project approver of a one-person project (D-045) | Approver's, plus the assessments first on a delivery and the independent-review form before each gate | as Project approver |
  | Organization owner | Organization People and Projects | Organization AI and Maintenance, until a profile or a maintenance task exists |
  | GOD holder | Unchanged: the override control stays in the detail where the gate is blocked | — |

- During the stage "Approved, being built" the stage line and My work also say the latest handoff export (when, by
  whom) and the latest progress report (status, by whom, when), or that no handoff was exported yet. Read from records
  that exist today; the nine stages stay as they are.

**Does not change.** Every address answers as before; every act can be taken by the same people; no permission,
protected operation, record or stored value changes by this arrangement (spec REQ-UI-06 carried over); what D-045
changes is its own. The stage function stays the one
source of stage and next step (DEC-248).

**Remains open.** The exact collapse per screen is plan work, checked by the first-session walk. Under v0.6 and DEC-336, while Stephen works alone he walks the four roles himself on a fresh test installation, and that walk is what SDD-DAY-01's Gate 2 asks; the walk by people new to SDD (U-27 A, observed, no guides) is done before the release candidate is frozen, on a fresh test installation built from it, and gates the release, not SDD-DAY-01. In either walk a failure is fixed and walked again, and a second failure goes to Stephen with D-038's tour question. Revision v0.25 states it (DEC-337; spec §16).

#### Turn notices (D-040)

**Adds.**

- The frame of every signed-in screen shows the number of items in the person's turn beside My work, and the browser
  tab's title carries it, so a person who keeps the app open sees new work without reloading My work.
- A scheduled job sends one email to a person when the number of items in their turn has grown since the last notice,
  at most once an hour (U-23 B). The message names the organization, says how many things wait, and links to My
  work. It names no project, package, draft, delivery or person.
- Email is off until the operator configures a mail provider with the installer; the installer verifies it with one
  test message to an address the operator gives. Each person can turn email off for themselves on My work.
- Each notice sent or failed is recorded (recipient, time, count, outcome) for the operator's diagnosis; the record
  holds no content. It is an organization-level record, in no project archive or task bundle. A failed send also raises
  the operators' alert.

**Does not change.** My work stays the place where work is found and opened; a notice never links past it. The
operators' alert path stays as it is and carries no work items. D-033: no CyberSkill host.

**Remains open.** SMTP (one new dependency) or one provider's HTTPS interface (no dependency, one provider) is a plan
choice. Notices go at most hourly (U-23 B); a longer interval is a plan choice.

#### In-app help (D-041)

**Adds.**

- A "Help" link in the frame of every signed-in screen opens one help page with three parts: the glossary (every term
  of the declared list with its sentence), the journey (the nine stages in order, who acts at each, as a plain stepper
  drawn in HTML and CSS) and the roles (what each does and on which screens).
- Each part is generated from the declarations the screens already use (`TERMS`, `STAGES`, `QUEUE_KINDS`,
  `PRIMARY_ACTIONS`), so help cannot say something the screens do not.
- The stage line on the package, revision and delivery screens links to the journey with the current stage marked.
- A screen's first use of a glossary term links to its entry, which completes what spec REQ-UI-05 (1) already asks.

**Does not change.** Screens stay in English (REQ-UI-05). The repository's role guides and journey picture stay where
they are and are not shipped.

**Remains open.** Whether help is also reachable signed out. Proposed: no, the sign-in screen keeps its one action
(REQ-J01-07).

#### Practice (D-042)

**Adds.** The help page's journey offers an example package: a fixed sample shown read-only at each of the
nine stages, as each role would see it, every view marked "Example, not a record". It sends no request that writes,
is in no table, export, archive or journal, and needs no other person (U-24 A).

**Does not change.** D-018: nothing is loaded as fact. Real practice on a real installation stays possible as today,
by S creating a project for it; its records are real and stay.

#### Small teams, said on screen (D-043)

**Adds.** Where S names a project's approver or evidence reviewer, and on the project's People tab, one statement of
the case of D-045 that the current members make: how many people count, the case, and what each gate needs and from
whom. Below it, each package whose case is higher (because people who left still count for it) is listed with its case
and the reason. For one person: you approve and accept your own work, attach an independent review before each gate,
and every verdict says that no second person reviewed. For two: who reviews and who assesses. For three or more: the
separation of roles. With the organization's setting on: that S requires full separation. A gate blocked by one of these rules says which rule
and who can clear it, in plain words.

**Does not change.** The statement comes from the declaration of the cases that the gates use (DEC-248) and adds no
rule. The GOD integrity limits (D-026). Under v0.7 there are none beyond the append-only GOD record (D-065, D-066) and DEC-350's own terms as U-60 A states them (DEC-357). Under v0.11 the only ones are the exceptions of D-082.

**Proposals (P)**, numbered as in `baseline-v0.5-draft.md` §5; those marked "Stephen to confirm at acceptance" go beyond his recorded words:

1. Content-free notices: no title or text of any record in a message (D-040).
2. Help, the first-run panel and the example are generated from the existing declarations, not written as separate
   text, so they cannot drift from the screens (D-041; DEC-248).
3. No new stored state for "first run": the panel follows from whether the person has a recorded action in the project.
   Nothing is kept on a device, which keeps AC-APP-03.
4. The design system's CSS for alert, empty state and stepper, with native `details` for collapse; no new dependency
   for the screens, no React components of the design system and their peer dependencies.
5. No guided tour or coach marks in 1.0.0; the design system has none, and DEC-301 makes it the last resort (D-038).
6. Help is for signed-in people only.
7. Stage and nine stages unchanged; the "being built" stage only gains the latest handoff and progress (§3).
8. The small-team statement is text and a clearer refusal, generated from the declaration of D-045's cases (D-043);
   the rule itself is D-045's (U-26, DEC-308).
9. Lows of the last UX walk that this round closes, because it touches the same screens (PRG-2227,
   `ux01-walk-lows`): "Save stays primary after the first save" (the primary action names the next step),
   "queue tie" (which tied item is first in the turn), "stage before the delivery review" (the stage line), and "S
   designates" (a role named by its letter, held on screen by DEC-296 until the December review; this round takes it
   only if Stephen lets the pinned tests change). Not taken: "policy prefill v0.7" and the spacing nits.

### GOD over every rule - v0.7 (D-065, D-066)

**What changes.** Before v0.7 GOD was a human role that bypassed a listed set of process rules and nothing else. From v0.7 it is the owner's role over everything the product and this repository do, granted by the owner to people or agents, with no limit on what it can do except that its own record cannot be rewritten and DEC-350's own terms as U-60 A states them (only S grants and revokes the role; no act skips the statement of the risks) stand. Under v0.11 a grant in this repository carries the limits of D-080 and D-081. Under v0.11, in the product, the limits are the exceptions of D-082; each act that a rule forbids still has its statement of the risks and its approval (D-083). What replaces the limit is a statement of the risks before each act, a named person who approves it and answers for it, and a record that keeps both. Under v0.8 a GOD act also never sets aside the entitlement (D-070).

**Proposals (P, Stephen to confirm at acceptance).**

1. **Grants and revocations.** S grants and revokes GOD; each is one entry in the GOD record and takes effect at the holder's next request (as membership changes do, §3). A grant is the whole role: there is no narrower grant. Under v0.11 a grant in this repository carries the limits of D-080 and D-081. A grant to an agent or service identity carries the standing statement of U-59 A, which S approves with it; a grant to one without that statement is refused, naming the rule. Under v0.11 the granter approves it with the grant: S, or a holder who granted by a GOD act (D-083). S's own holding ends only when S changes (owner handover, SDD-OWNER-01). Under v0.11, in the product, a holder who is not S may also end S's holding by a GOD act (D-082, AC-GOD-06); in this repository, and as a rule for its holders in CyberSkill's own installation, only Stephen grants and revokes (D-080, D-082; Q21 A, DEC-503). A holder who is not S cannot grant or revoke the role, S's included (U-60 A, DEC-357). Under v0.11 S grants and revokes with no act. A holder who is not S grants or revokes the role, S's included, by a GOD act (D-082). In this repository, and as a rule for its holders in CyberSkill's own installation, only Stephen grants and revokes (D-080, D-082; Q21 A, DEC-503).
2. **The statement of the risks.** Before a GOD act runs, the person who approves it sees, in plain words: the rule set aside, what will change, whether it can be undone and how, who and what it affects, and what the GOD record will keep. The approval is an explicit action naming that statement (its digest is in the entry). Without it nothing changes. Who approves: when a person holds GOD and acts, that person; when an agent holds GOD and acts in a session a person directs, that person; when an agent acts where no person directs the session (a scheduled job), S, when granting it the role, approved a standing statement of the risks of its acting unattended; each such act's entry cites that statement and names S as approver, and the act does not wait (U-59 A, DEC-357). Under v0.11, in this repository, the standing statement that Stephen approves with the grant covers each act of the holder (D-080). Under v0.11 the entry names the granter as approver: S, or a holder who granted by a GOD act (D-083).
3. **What was there before.** For a change or a deletion the entry keeps the digest of what was there before and, when the act deletes it, says that the content itself is gone. It does not keep a copy: keeping one would defeat a deletion the owner chose to make.
4. **Detecting a rewrite outside the application.** Each entry carries the digest of the entry before it, so that a row changed or removed by direct database access breaks the chain; the status check and an export both verify the chain and name the first entry that does not match.
5. **Who reads the record.** S and every holder read the whole GOD record; a project's members read the entries whose subject is in that project, wherever the set-aside rule's evidence would have shown.
6. **In this repository.** The decision log is the GOD record of this repository: a GOD act is a decision row carrying the `override:` tokens and the risks stated, and the log is already append-only (no row edited or deleted, AGENTS.md); D-066 makes that binding on GOD too, and DEC-178's correction of a row before its branch's first merge does not apply to a GOD act's row: a mistake in one is corrected by a new row. A rewrite of the log's history is refused by the organization and repository rulesets on the working branch (no non-fast-forward push, no deletion); a push by an account allowed to bypass them is disclosed in R-56. An agent session holds GOD only after a decision row in Stephen's words grants it to a named agent identity (the agent account of DEC-342 answer 3), carrying the standing statement of U-59 A (proposal 1), which an unattended act's row cites, naming Stephen as approver; until constitution v0.11 is adopted, no agent session holds it. Under v0.11 a grant in this repository may also name another account (D-080; Q28 A, DEC-503). Under v0.9 Stephen's standing choice is that the agent account never holds GOD here (D-075). Under v0.11 Stephen may grant it (D-080).

**Does not change.** S's other powers (D-014, D-019, U-04). The two gates and every other rule while no GOD act sets it aside: a person or agent without GOD meets the rules as today, and an AI suggestion is still only an editable proposal (D-004). An act shown wherever the bypassed evidence would have appeared (D-026, AC-16). One organization per installation (§6).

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

**Gate 1 — approve for implementation:** the currently designated admitted project-member approver decides on the exact specification/plan/task package. Identify criteria, accountable human contributors and unresolved issues. Under U-06 A, approver contribution to the specification/plan, including authoring or applying AI-proposed content, requires another project member's review of that exact content. Missing or unresolved contribution attribution blocks approval. A recorded GOD override (D-026) may stand in for the other-member review or a readiness condition; the verdict still names the override. Proposed readiness checks cover policy version, clarification exit, plan/ADR consistency, bounded tasks and criterion/check coverage. A stale client cannot substitute changed content. Record the explicit verdict and immutable subject. These checks do not create extra human gates. Under v0.5, on a one-person project the approver approves their own content without another member's review, once an independent review of the exact revision is attached (U-29 A), and the verdict records the one-person label (D-045).

**Gate 2 — accept delivery:** the authorized approver explicitly accepts an exact delivery against its package's current approved revision. Every required criterion has matching evidence and a satisfied assessment; no blocking finding remains. Under U-06 A, approver contribution to the delivered implementation, including producing, materially directing or changing work through an agent, requires another project member's review of that exact delivery. Missing or unresolved human contribution attribution prevents acceptance; an approver merely submitting someone else's unchanged work does not trigger review by itself. Missing evidence, a wrong version, superseded scope, an unsatisfied criterion or unresolved blocking finding also prevents acceptance. There is no waiver route other than a recorded GOD override (D-026), which is shown with the acceptance. Toolkit status, an AI answer, an uploaded report or a green result cannot accept work. Under v0.5 the own-contribution review reads as in the D-006 clause, and the satisfied assessment is recorded, on a one-person project, by the approver; on a two-person project, by the person who is not the approver, also when that person contributed or submitted; on three or more, as the specification states. "No waiver route other than a recorded GOD override" stands: D-045 waives no condition; it says who meets each one.

For changed generated scope, Gate 2 additionally requires a manifest and regeneration/check evidence for the exact delivered output, matching the approved source/generation contract and independently assessed checks. A code-only patch or a proof for a different configuration/output is insufficient. SDD checks required records and consistency; humans assess external evidence, which is not automatically authenticated merely by upload. An agent identity cannot replace the accountable human attribution required by U-06 A. Under v0.5 "independently assessed checks" are assessed, on a two-person project, by the person who is not the approver, also when they created the run; on a one-person project by the approver, and the independent review of D-045 covers the delivery, its proof included.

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

### Review rules by team size — v0.5 (D-045)

**H — DEC-308 (2026-11-27).** The review rules follow the number of people on a project. Both gates stay in every case.

**Who counts.** The case is decided per package. For a package at a gate, the people on the project are the distinct
humans who:

- were members of the project at any time since the package was created, whether or not they still are (U-30 A,
  widened by proposal 14).
  The approver and the evidence reviewer are members, so they count. S and a GOD holder count only when they are or were
  members, once each, like anyone else;
- or are declared on any revision or delivery of the package (contributor or operator), member or not. A revision's
  contributor need not be a member, so this rule is what makes them count.

Never counted: an agent or tool, a person never a member and never declared (the independent reviewer of a one-person
project included). A person counted after their membership ended cannot act; the gate then waits until they are a
member again, another member takes their part as the case then requires, or a GOD override stands in, as today. Removing people never lowers
the case of a package that already exists.

**Removing people (P, Stephen to confirm).** A removal that would lower the case the project's current members make
(three or more to two, two to one) is S's act, whether or not the organization's setting is on. The approver's attempt
is refused with a plain message naming S. Other removals stay as today.

**What each gate needs.** Every condition of today stays: the current approver decides, on the exact subject, with
attribution declared, every criterion satisfied by an assessment, no open blocking finding, scope, the generated-scope
statement, and ordering. What changes is only who must be a different person:

| Case | Gate 1 (approve the plan) | Gate 2 (accept the delivery) |
|---|---|---|
| One person | The approver approves their own revision with no other member's review, once an independent review of the exact revision is attached (U-29 A) | The approver records the assessments and any regeneration proof, also of a run they created, with no designation as evidence reviewer. An independent review of the exact delivery version is attached before acceptance |
| Two people | As today: when the approver contributed, the other person reviews the exact revision | The other person, designated evidence reviewer by S as today, records the assessments and proofs, also when they contributed, submitted or created the run. When the approver contributed, the other person also reviews the exact delivery version. The approver never assesses |
| Three or more | As today | As today: the evidence reviewer is not the approver, a contributor, the submitter or the run's creator |

In the two-person case the "other person" is the counted person who is not the approver. If that person is not a
current member, or no evidence reviewer is designated, the gate is blocked and names who clears it (S designates;
missing assessments block as today, REQ-ACC-07).

**The independent review.** A record of its own, bound to the digest of the exact revision before Gate 1 or the
exact delivery version before Gate 2 (U-29 A), recorded by the one person. It holds: the reviewer's kind (agent or
person); their identity (for an agent, the tool and model as the tool reports them; for a person, their name and organization); what was examined; and the
review's report as an attached file with its SHA-256. SDD checks that it exists, names the exact subject and has every
field filled. It also refuses one that names the acting person (their account, name or address); that is a guard
against slips, easy to get round, and not a control. The controls are the label on the verdict and the hashed report.
SDD never judges its content, as it never certifies an uploaded report (D-009). DEC-308 says "attached as evidence";
it is not an evidence item, because an evidence item is part of the submitted version's digest and adding one would make
a new version (P, Stephen to confirm).

The independent review is the one-person form of the own-contribution review (C-11) at both gates. A missing one is a
C-11 condition of the gate where it is missing, and a GOD override of C-11 on that exact subject stands in for it, as
Gate 1 and Gate 2 already honour (REQ-J05-09). It raises no C-12 blocker, so one override suffices. No rule is added to
the override list.

**When the case is decided.** At each gate, when the verdict is recorded, under the same lock as today's checks, by one
function that the gate, the People tab and every view call (DEC-248). A record made before the gate is checked again
against the case then: when people joined and the case rose, an assessment, review or proof the new case does not
allow is a blocker, recorded again by the right person, as the approver's own assessment already is today
(REC-AUDIT-005 H8). Nothing about the case is stored on the project, so a project moving from one case to another needs
no act.

**The label.** Each gate verdict records its case (one person, two people, full separation), the people counted, and
whether the organization's setting required full separation; a one-person verdict also names its independent review,
or the C-11 override that stood in for it.
It is part of the immutable verdict and of its journal entry. The label states, per gate, only what happened:

- one-person verdict, either gate: "One person: no second person reviewed", with the independent reviewer's identity
  or the C-11 override that stood in for the review;
- two-person Gate 2 verdict: "Two people: assessed by <name>", plus "reviewed by <name>" only when a review was
  recorded;
- two-person Gate 1 verdict: "Two people: reviewed by <name>" when a review was recorded; no label when Gate 1 ran
  exactly as in full separation (the approver did not contribute).

The stage line, the package history, My work's decision items and every export (complete project archive, task bundle,
trace) show these labels; each export also counts the one- and two-person verdicts in its first lines. The complete
project archive and the trace carry each independent-review record, its report listed by SHA-256 and marked missing,
as every attachment is (the archive carries no object bytes, migration 0102). A full-separation verdict shows nothing
new. The label is not an override: it is not counted with overrides and needs no GOD holder.

**The organization's setting.** "Require full separation", set by S only on the organization screen, off by default.
When on, every project uses the full-separation case whatever its size: a gate passes where today's single override
suffices, a project of fewer than three people cannot pass a gate that needs two overrides, and a one-person project
cannot pass Gate 2 at all, because it would need overrides of C-11 and C-12 and a gate takes one. No second override is added. Under v0.7 a GOD act may set aside this one-override limit too (D-065), each act with its statement of the risks and its entry in the GOD record (D-066). Each change is recorded with actor and time and keeps an
effective-time history; it governs the verdicts recorded after it, and a recorded verdict keeps its label.

**Does not change.** The two gates and their conditions, attribution (U-06 A), the GOD role and its limits (D-026), the
override list (under v0.7, D-065 and D-066 replace those limits and that list), S's designation of the evidence reviewer (DEC-073), and every rule on a project of three or more people
with the setting off. Under v0.6 two exceptions under DEC-335. (1) Answer 11 A: every database sentence that reaches a screen says the organization owner in the glossary's words, never the role letter S, the full-separation sentences included; full separation keeps its checks, outcomes and wording apart from that letter. (2) Answer 12 B, in spec v0.17 AC-TEAM-03's words: "when a version's recorded proof does not count, the current evidence reviewer who did not create the run, a newly designated one included, is offered the proof control and the queue item, but they are not offered to an evidence reviewer who recorded, as the evidence reviewer of its time, a proof of that run that does not count for that version (any such proof)". Every other request, refusal and gate outcome of full separation stays as AC-TEAM-03 says. Revision v0.25 states both (DEC-337; spec §16).

**Remains open.** The exact place of the setting and of the independent-review form are plan work.

**Proposals (P)**, numbered as in `baseline-v0.5-draft.md` §5; those marked "Stephen to confirm at acceptance" go beyond his recorded words:

14. Who counts (D-045, U-30 A): every person who was a member at any time since the package was created, plus every
    human declared on any of its revisions or deliveries, member or not. Agents and the outside independent reviewer
    never count; S and a GOD holder count only as members. This is wider than U-30 A's option text, which named the
    members at the subject's ready or submission time and the people who acted in the package; Stephen to confirm at
    acceptance.
15. The case is decided at each gate by one function, never stored on the project; a project changes case with no act
    (DEC-248).
16. Two people: S still designates the evidence reviewer (DEC-073 kept). Only "not a contributor, not the submitter,
    not the run's creator" is lifted for that person; the approver never assesses in any case of two or more.
17. One person: the approver records the assessments and proofs with no designation; the setup step "no evidence
    reviewer" is not shown for a one-person project.
18. The independent review is a record of its own bound to the exact subject's digest (kind, identity, what was
    examined, report with SHA-256), refused when it names the acting person (a slip guard); SDD checks its presence and
    form only. DEC-308 says "attached as evidence"; it is not an evidence item, because evidence items are part of the
    submitted version's digest. Stephen to confirm at acceptance.
19. The independent review is the one-person form of the own-contribution review (C-11) at both gates; a missing one
    is a C-11 condition, and the existing C-11 override stands in for it. It raises no C-12 blocker; the override list
    does not change.
20. The label is stored in the verdict (case, people counted, setting in force) and shown only for one- and two-person
    verdicts; a full-separation verdict looks as today.
21. "Require full separation" is S's, off by default, with effective-time history; it governs verdicts recorded after
    a change.
22. When the case rises before a gate, earlier assessments, reviews or proofs the new case does not allow block until
    the right person records them again (as REC-AUDIT-005 H8 already does for the approver's own assessment).
23. A removal that would lower the case the project's current members make is S's act, whether or not the
    organization's setting is on; the approver's attempt is refused naming S (D-045). Stephen to confirm at acceptance.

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

The core owns access, stable identities, policy, revisions, traceability and human decisions. Toolkit formatting/diagnostics, external-agent handoffs and discovery-inference providers are three separate boundaries. These contracts apply to SDD and shared CyberOS services; future modules must not require a particular agent/provider to access records or participate in core workflows. Agent independence does not mean a vendor-free or fully offline authoritative runtime. Under v0.6 EVOLVE's records, schema and screens need no agent tool, and the runner keeps Claude Code behind one boundary (U-48 A). The loop itself needs an agent tool to run, as any coding agent does; that is not a core workflow.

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
| CyberSkill | Builds, signs and publishes releases. Grants channel access. Publishes release notes and security advisories. Answers support as the licence terms provide (U-11). Under v0.8 also issues entitlement files, runs the endpoint that serves them (D-070, D-071), and receives the module-improvement notes people send to its origin repositories (D-069) | Holds credentials, an account, a role or a data path in the installation (D-033) |
| CyberSkill's own CyberOS | One installation among others, upgraded from the same releases (D-035) | Is a special build |

**P — one organization per installation.** This keeps v0.2's single-organization model intact: one organization policy row, one S, one GOD set. Today's pilot database holds exactly one `org_policy` row (OPS-PILOT-0083-0085-20261019, read-back). A second organization means a second installation. Multi-tenancy (DEC-102's hosted tier, DEC-157's "may follow") stays out.

**Does not change.** The two human gates, own-contribution review (D-006, U-06), integrity rules, staged Spec-as-Source (U-05), the optional adapters (U-01/U-02), and the GUI-first delivery (DEC-153) apply unchanged inside every installation. The kit-only path for repository projects (DEC-102 read-only view, DEC-105 to DEC-108) continues beside the package. Under v0.5 who gives the own-contribution review follows the number of people on the project, in every installation (D-045). Under v0.7 a GOD act may set aside an integrity rule in an installation as anywhere else (D-065), save the append-only GOD record (D-066) and DEC-350's own terms as U-60 A states them (DEC-357). Under v0.11 the exceptions are those of D-082 (DEC-429).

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

**Answered.** Supported versions are the latest two minor versions, with security fixes on both (U-13 B). The customer's operator performs upgrades with the installer; any CyberSkill assistance is a screen-share session with the customer's hands on the keys, never CyberSkill credentials (U-14 A). Under v0.5 this reads by U-28 A: a build is supported while the month it was published is the current or the previous calendar month, and the newest build is always supported; "with security fixes on both" no longer applies.

#### First organization owner without SQL (D-031)

**Today (H).** `bootstrap-s.sql` is run by hand in the SQL editor after one sign-in. It admits a hard-coded address as S, inserts the `org_admins` row and creates the first project with that person as approver (`app/scripts/bootstrap-s.sql`; OPS-PILOT-0083-0085-20261019). Making the sign-in work also took two dashboard fixes on the OAuth client (same record). Readiness R2 asks for no SQL step (PRG-1031).

**Adds (P).**
- The installer takes the first owner's email as configuration (D-029).
- The first owner is admitted only while the installation has no S, on that person's first verified sign-in (U-09 A). This relies on the identity provider's email verification.
- It is recorded as a decision with actor, time and method. It then closes for good, and later owners are appointed only through the GUI by S.
- The first project is created in the GUI, not by script.
- A failed sign-in configuration is caught by the installer's verify step, not discovered at first sign-in.

**Does not change.** Admission is still separate from authentication (D-015). Membership is still needed for content (D-013). No AI or service identity is ever S or GOD (§3). Under v0.7 an AI or service identity may hold GOD when S grants it (D-065); none is ever S.

**Answered.** The mechanism is U-09 A: configured email, admitted on first verified sign-in while no S exists, recorded as a decision and closed after use.

#### Licence, support and versioning (D-032, D-035)

**Adds.** The product is private and proprietary (H, DEC-103), and access to releases is by grant (H, DEC-105). The package carries a licence notice whose text comes from Stephen's terms (U-11). Licence enforcement is contract plus channel access only: no grant, no new releases; nothing in the application checks a licence (U-12 A). Under v0.8 the application checks the signed entitlement file offline (D-070, U-12 option B). Releases use semantic versions. Every release has notes listing migrations, configuration changes and security fixes. Security fixes follow the vulnerability deadlines already set for CyberSkill's own work, critical 7 days and high 30 days (DEC-072), measured to a published release; applying it in a customer installation is the customer's act. Support covers the latest two minor versions, with security fixes on both, by email at `info@cyberskill.world` (DEC-131) in business hours (U-13 B). Under v0.5 releases carry the names of D-044, and support follows U-28 A: a build is supported while the month it was published is the current or the previous calendar month, and the newest build is always supported; "with security fixes on both" no longer applies.

**Does not change.** `kit-licence` stays open (DEC-103, DEC-123). U-11 proposes settling one set of terms that covers the kit and the module.

**Remains open.** Everything in the terms (U-11), including response times and any customer entitlement to support, updates or source. U-12 A fixes only the enforcement mechanism, not what the contract says. **No licence term is stated or implied by this baseline.** Under v0.8 the entitlement file states which modules an installation may switch on and until when (D-070); every other licence term stays with U-11.

#### Data ownership, isolation and AI (D-033)

**Adds (P).**
- An installation's records, attachments, identities, exports and AI prompts and outputs live in the customer's accounts. The application makes no call to a CyberSkill endpoint: no telemetry, no licence check-in, no update ping. CyberSkill gets no credential. Under v0.8 the update check and the entitlement fetch are calls S turns on, off by default, carrying no usage and no records (D-071); a module-improvement note leaves only when a person sends it (D-069); CyberSkill still gets no credential.
- Support works from customer-run diagnostics: version, schema version, check results and a configuration digest, never content.
- The export and archive contract of §6 (portable state, trusted restore) is the customer's exit path. The records stay in the customer's accounts (D-033); what the customer may do with the software after a licence ends is for the terms (U-11, open). Under v0.8 S can still export a module that is off because its entitlement ended (v0.8 proposal 10), so the exit path stays open.
- AI is **off** in a fresh installation. Discovery works manually, as v0.2 already requires during an AI pause. The customer's S adds its own profiles (cloud provider accounts or the workstation connector) under D-019 to D-023 with S as policy holder. CyberSkill may publish guidance listing evaluated profiles (D-020 evidence), as documentation only (U-16 B).
- D-022 (no provider training, retention ≤ 30 days) becomes a configuration check the S is shown before enabling a profile. CyberSkill cannot verify a customer's provider contract.

**Does not change.** D-021 (no cross-project retrieval) and AI's lack of authority.

**Answered.** AI defaults: off, plus published guidance as documentation only (U-16 B). A self-hosted installation starts empty; importing earlier repository records is out of 1.0 (U-18 A). Under v0.15 (H, DEC-608) CyberOS's own one-time load of its own records (D-018) is not such an import.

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
- Other CyberOS modules, and API, CLI or MCP distribution channels (DEC-101; later revisions). Under v0.6 one part is lifted: EVOLVE and the module core are in the first release (DEC-329). Every other module, and the API, CLI and MCP channels, stay non-goals. Under v0.8 the access channels of D-068 are no longer a non-goal: the installation's API, the CLI, local MCP and remote MCP, with tools declared per module; "distribution channel" reads as access channel (D-067); which release carries them is set by revision v0.27 (v0.8 proposal 13).
- Hosting other than the customer's own Supabase Cloud and Vercel projects (U-07 A). Air-gapped installs. Under v0.9 a runner host the organization runs (D-077) is not hosting of CyberOS: the installation stays on the customer's Supabase Cloud and Vercel projects.
- Automatic updates, down-migrations or downgrades.
- CyberSkill access to, operation of, or telemetry from customer installations. Under v0.8 this stands; a module-improvement note a person sends after its preview, the update check and the entitlement fetch are not telemetry or access (D-069, D-071), and the entitlement file is a licence term CyberSkill issues, not operation of the installation (D-070).
- Importing earlier repository records (U-18 A). Under v0.15 (H, DEC-608) CyberOS's own one-time load of its own records (D-018) is not such an import. Data migration between installations.
- Sign-in other than Google work accounts (U-10 A). In-app billing or licence purchase. Public listing or open-source release (DEC-103). Under v0.8 in-app billing and licence purchase stay out of 1.0; CyberSkill issues entitlement files after payment by its own means (D-070). A paired credential for the CLI and MCP is made in a Google-signed-in browser session and is not another sign-in (reading, P; D-068).
- A native rewrite of the screens, offline use, push notifications, or a public App Store or Mac App Store listing of the applications (D-037, DEC-287).
- A member key for a provider or model outside S's approved catalog, and any key that changes what is approved (D-036).
- Any change to the gates, GOD integrity limits, Spec-as-Source staging or the kit-only path. Under v0.5 one part is lifted: who must be a different person at a gate follows the number of people on the project (D-045). The rest stays a non-goal: the two gates, their subjects and order, their conditions (criteria, evidence, blocking findings, attribution, scope, generated scope), the GOD integrity limits, Spec-as-Source staging and the kit-only path. Under v0.6 two more parts are lifted: the kit's records tool accepts EVOLVE's session kind and the rows the loop writes (D-056), and the kit has the setting that turns it off, under which its required checks pass without checking, except the review rule for `sdd/sdd.toml`, `sdd/kit.py` and its workflows (D-064; proposal 35). Under v0.10 the review rule while off covers every workflow file, and the exceptions of the agent account hold while off (D-078); the GOD part of this item ("Under v0.7 the GOD integrity limits are lifted ...") is not changed by v0.10. The kit-only path otherwise stays as it is; the gates themselves are not changed, but in a repository where the kit is off nothing checks that they were held. Under v0.7 the GOD integrity limits are lifted (D-065), save the append-only GOD record (D-066) and DEC-350's own terms as U-60 A states them (DEC-357); the rest of this non-goal stands. Under v0.11 the GOD integrity limits are lifted, save the exceptions of D-082. Under v0.8 the entitlement joins what a GOD act never sets aside (D-070).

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

**Does not change.** S holds AI policy, the approved catalog and the organization's provider accounts (D-019). A profile is evaluated before it is enabled (D-020). Context selection (D-021). AI has no authority (D-004). Under v0.9 an agent account holds only the per-project rights S or a designated approver gave it, and never approves (D-075). Under v0.11, in this repository, a GOD holder approves as Stephen (D-080; Q29 A, DEC-503). Under v0.11, in every installation, an agent account that holds GOD does the acts of S that D-083 names, recorded for S. It does each session-only act of D-083 by a GOD act that sets aside the session-only rule. It records a decision on member keys only by a GOD act that sets aside `core:not_owner`. Under v0.7 an agent or service identity holding GOD has that role's authority (D-065). AI is off in a fresh installation (U-16 B). No silent reroute: a request never moves to another member's key, another member's device or another profile. Personal paid-provider accounts are not required.

**Remains open.** Which providers get the first adapters, and the cap, currency and reset inputs for the organization's key, are planning and setup inputs (§10). CyberSkill's own paid-AI cap is a decision row, not baseline text.

#### Application shells (D-037)

**Adds.**

- A macOS application and an iOS application. On first start the user enters the installation's address; the application accepts only an HTTPS address and remembers it.
- Sign-in runs in the system's browser session, not in an embedded web view, because the identity provider refuses embedded views; the signed-in session then shows the installation's GUI.
- The applications talk only to the entered address and the identity provider. They keep no records, attachments or drafts on the device beyond the web session.
- One build serves every installation and every supported release (D-035).

**Does not change.** The browser remains a complete way to use SDD. Every permission, gate and record is the server's; a shell holds no authority and no copy. D-033 holds: no telemetry and no CyberSkill endpoint. Under v0.8 the shells add no call of their own; the installation's update check and entitlement fetch are as D-071 says.

**Remains open.** The applications' own signing identity and distribution account are setup inputs; a store listing is a later decision.

### Release names and support — v0.5 (D-044)

**H — DEC-305 (2026-11-27); U-28 A (DEC-309).** A release of the SDD application, the kit or an application shell is
named `YEAR.MONTH.BUILD`, three whole numbers with no leading zero, read "2027 Jan build 1" for `2027.1.1`. YEAR.MONTH is
the month the release's first candidate was built (proposal 12; DEC-305 says the month it is published, Stephen to
confirm). Under v0.8 settled: the month of the first candidate's build (D-073, V3 A). BUILD counts up by one with every release of that module and never restarts; each module has its own counter,
starting at 1 (P). A candidate is `YEAR.MONTH.BUILD-candidate.N` (DEC-247). The design system keeps semantic versions.
"1.0.0" stays the milestone's name (DEC-220); existing tags are not renamed. Under v0.8 the records call SDD's first release "1.0.0" and its version number is `yyyy.m.1` (D-073); existing tags are still not renamed. The first line of every release's notes
says whether the operator must act before or after upgrading, and why (P).

**Support (U-28 A).** Every fix, security fixes included, ships in the newest build; nothing is back-ported. A build is
supported while the month it was published is the current or the previous calendar month, and the newest build is
always supported; its customer upgrades to the newest build to receive a fix, and every supported build upgrades directly to the newest. Support is contractual and has no test
criterion. The security deadlines of §6 (DEC-072) stay measured to a published release.

**Does not change.** Upgrades stay customer-authorized, forward-only and guarded (D-030); tags stay with the holder
Stephen names (DEC-112).

**Proposals (P)**, numbered as in `baseline-v0.5-draft.md` §5; those marked "Stephen to confirm at acceptance" go beyond his recorded words:

10. D-044 covers the releases of the SDD application, the kit and the application shells (their shown version;
    Apple's build field takes the build number). The design system `@cyberskill/design` keeps its own semantic
    versions: other code depends on it by version range, where the major number does real work.
11. "1.0.0" stays in the records and the approved subject as the name of the milestone (DEC-220); the release that
    reaches it is published under its D-044 name. Existing tags are not renamed; the new names sort above all of them. Under v0.8 read as D-073 says: the records call SDD's first release "1.0.0", and its version number is `yyyy.m.1`.
12. A release candidate is `YEAR.MONTH.BUILD-candidate.N`, as today (DEC-247). The name is set when the first
    candidate is built and does not change if the release is published in a later month, because the tested candidate
    must be the released artifact and cannot be renamed at publication. This differs from DEC-305's wording ("the
    month it is published"); Stephen to confirm at acceptance.
13. Each module's counter starts at 1.

### Modules and the module core — v0.6 (D-046 to D-048, D-064)

Labels as in §1 and v0.3: **H** recorded decision (DEC row), **U** input answered by Stephen, **S** carried from the auto-evolve strategy 1.4.0, cited by section and line (not a decision of the CyberOS records until this baseline is accepted), **P** proposal. Inputs U-31 to U-58 and their answers are in §10.

#### Modules (D-046)

**H — DEC-304, DEC-329, DEC-331.**

**Adds.**

- CyberOS is made of modules. In the first release they are `sdd` and `evolve`.
- A module has up to two parts. The repository part is a signed package that a repository installs by a pinned line
  (the kit for SDD, D-028; the EVOLVE package, D-051). The application part is the module's screens, operations, jobs
  and records inside the CyberOS application.
- A person installs a module as one thing and never chooses between the two parts (DEC-304). The repository part
  always installs. The application part is there when the organization has a CyberOS installation; for EVOLVE it shows
  a repository once that repository is connected (D-061).
- Standalone means: SDD works with EVOLVE absent or off, and EVOLVE works with SDD absent or off. EVOLVE's repository
  part also works with no CyberOS installation at all (D-050, D-052).
- A module's identifier is its name in lower case. It is what records, events, tags and settings carry, and it never
  changes, also when the way the name is read changes (as SDD's did, DEC-331).
- The application declares its modules once (proposal 1): identifier, name, and which screens, operations, jobs,
  record kinds and event kinds belong to each (DEC-248). The switch, the help and the publication read that declaration.

**Does not change.** SDD's behaviour, records, gates and permissions. The kit's name, package and tags.

**Remains open.** Nothing of product. For this repository's layout: DEC-334 answer 10 brings `evolve/` before the
release (D-060); for any other new module DEC-307 stands (own folders by the first revision after the release).

#### The module switch (D-047)

**H — DEC-304; U-41 A (DEC-334).**

**Adds.**

- On the organization screen S sees each module with its state, on or off, and switches it. Only S can (anyone else is
  refused through the screen and through a direct request). Each change is recorded with actor and time and keeps a
  history (proposal 30). Under v0.8 S switches on only an entitled module (D-070).
- **What off means.** The module's screens are not offered and their addresses answer with one refusal that names the
  module and its state in a code (DEC-248). Every operation of the module is refused the same way, reads and exports
  included (U-50 A): S switches the module on to read. Under v0.8 S may still export a module that is off by entitlement (v0.8 proposal 10). The module's scheduled jobs do not run. The module publishes
  nothing (D-048). No record of the module is changed or deleted, and nothing is uninstalled.
- **What always stays (proposal 30 for the list beyond U-41 A's "organization and administration screens").** Sign-in, admission of people, the roles S and GOD, the organization and administration screens,
  the switch itself, the operator's work (install, upgrade, backup, restore, health checks) and the core's publication
  stream. A backup or a restore covers the records of a module that is off (D-025 is the core's, not a module's).
- **Which part belongs to a module (proposal 2).** A screen, operation or job belongs to the module whose records it
  reads or writes; one that touches no module's records is the core's. The plan applies this rule to today's six scheduled jobs
  and to the tabs of the organization screen.
- **Switching on** continues from the stored state. Nothing is replayed and no deadline is recomputed (proposal 30).
- **SDD can be switched off** like any module (U-41 A). An installation with SDD off and EVOLVE on shows EVOLVE's
  screens and the core; one with both off shows the core.
- **A fresh installation and an upgraded one (proposal 5).** SDD is on. EVOLVE is off until S switches it on, as AI and email
  notices are off until configured (U-16 B, U-23 B). Under v0.8 a module starts in this state only when the entitlement file names it; without a file only the core shows, with a notice naming the missing entitlement (D-070, v0.8 proposal 8).

**Does not change.** Every permission, gate and record of SDD while it is on. The GOD role and its override list
(D-026): the switch is S's act, not an override, and GOD overrides nothing of EVOLVE. Under v0.7 the role and its list change (D-065), and a GOD act may set aside EVOLVE's rules and guardrails too (D-065), with the risks stated first and the act in the GOD record; S's switching of a module on or off is not a GOD act; a holder who is not S switches one only by a GOD act (D-065). Membership is still what gives
access to a project's content (D-013). The shells show whatever the installation's GUI shows (D-037).

**Remains open.** Nothing of product. DEC-304 says every module is switchable "in a repository and in the app"; DEC-334
answers it for the application and, through the stopped state, for EVOLVE's repository part, and DEC-335 for the kit
(U-49 C, D-064). A switch per project was offered and not chosen (U-41 B).

#### Switching the kit off (D-064)

**U-49 C (DEC-335).** The kit is SDD's repository part (D-028; `docs/guide/kit.md`).

**Adds.**

- One setting in the `[kit]` table of the project's `sdd/sdd.toml` turns the kit off; its name is plan work. It is off
  only when set; a missing setting is on.
- **While it is off** the `gate` and `review-evidence` checks pass without checking. Each run prints that the kit is off
  in this repository and names the commit whose merge turned it off, so that a passing check never reads as a checked
  one. The weekly update job checks nothing and opens no pull request. No record, pin or file is changed or deleted, and
  `status.py` and the other tools still run when a person starts them.
- **What stays checked while off (proposal 35).** `review-evidence` still applies the project's review rule, with no
  author exempt, to any change of `sdd/sdd.toml` other than a change of the off setting alone, and any change of `sdd/kit.py` or the kit's workflow files: the files that decide what the
  kit is, what it enforces and who judges it. Under v0.10 the rule also covers any change of a workflow file under `.github/workflows/` (v0.10 proposal 3), and every dangerous pull request of the agent account needs Stephen's approval (D-078). Under v0.11 the dangerous pull request of a GOD holder passes on the independent-review comment of D-080 instead, except one that carries a row kept for Stephen (D-081) and except a change of `sdd/kit.py` or of a workflow file while the kit is off, which still needs an approval by an account in `[review] approvers`. A pull request that changes only the off setting is outside the rule, so
  turning the kit on again needs nothing more. Without this, a pin pointing at another signer, a new installer, or a
  loosened `[enforcement]` or `[roles]` could merge unreviewed while the kit is off and be what checks the project once
  it is on again. Under U-57 B the rule binds exempt authors too, but protects nothing against an exempt owner, who can turn the kit on again and then change the configuration alone.
- **Read from the base branch**, as the `[kit]` pin and `[review]` are (`docs/guide/kit.md` section 8, item 2, and
  section 9): the pull
  request that turns the kit off is judged with the kit on, so it passes the records check and the review rule first;
  the pull request that turns it on again is judged with it off, and the first push after its merge runs every check in
  full. Rows written while it was off are then checked like any others.
- **Who may turn it off (U-57 B, DEC-340).** A pull request that turns the kit off is judged like any change of
  `sdd/sdd.toml`: by the project's review rule as it stands on the base branch while the kit is still on, exempt
  authors included (`docs/guide/kit.md` sections 6 and 9). Nothing new is added to `review-evidence` for it. Where the
  owner is in `review.approval_optional_authors`, the owner turns the kit off alone.
- **In CyberOS** the setting is not used (proposal 33): SDD's checks here are the constitution's required checks
  (C-37), and turning them off is a constitution change, not a setting.

**Does not change.** The gates, the records' rules and the pin. Off is not removal: switching on continues from the
committed records. The application's module switch (D-047) is a separate switch; neither moves the other.

**Remains open.** Nothing of product.

#### Module publication (D-048)

**H — DEC-330.** The row asks for "the way for a module to publish events and records, so that BRAIN and OBSERVER
attach later without changing SDD or EVOLVE". The shape below is this revision's (proposals 3 and 4).

**Adds.**

- Each module declares the kinds of events and the kinds of records it publishes, in the module declaration of D-046.
- When a declared act happens, the core appends one event to one stream: the module's identifier, the kind, the time,
  the actor, the identifier of the subject and the digest of the record it points to. The stream is ordered and
  append-only; an event is never changed or removed. Under v0.7 a GOD act may change or remove one (D-065), and the GOD record keeps the act (D-066). The core itself publishes the switching of a module.
- An event points to a record and does not carry its content. A reader gets a record through the module's declared
  read operation, under the reader's own permission, checked when it reads.
- A later module attaches by being added to the declaration, where its permission to read the stream is one entry.
  The declaration changes only with a release, so in the first release no screen and no person grants that permission
  (proposal 27). SDD and EVOLVE are not changed for a later module.
- In the first release the readers are the modules' own screens and a test reader.

**Does not change.** SDD's decision journal and its exports. Who may read a project's content (D-013, D-021). Nothing
is sent outside the installation (D-033).

**Remains open.** Everything about BRAIN, OBSERVER and LUMI, the three principles of DEC-330 included: they bind
BRAIN's design, and this baseline neither restates nor implements them. Whether a later module needs more than this
stream and the read operations is decided with that module's baseline. Under v0.9 LUMI's place on top of the core is decided (D-046 clause); everything else about it stays open.

### The EVOLVE module and the first release — v0.6 (D-049 to D-063)

**How the strategy is cited.** "L" is a line of `STRATEGY.md` in the repository zintaen/auto-evolve-strategy at tag `v1.4.0` (commit `fedfda8`; 550 lines; file SHA-256 `d4e33165ce4d017a1fc985ccf7f28a162fed3de571bc8b046da829f6258155fe`, read 2026-11-29 from the clone on this machine). "C4" or "A3.4" is its section. Where this revision and DEC-334 differ from the strategy, DEC-334 governs, and the table "Where v0.6 departs from the strategy" (§6, "Where v0.6 departs from the strategy 1.4.0") says what changes in the strategy's text. The digest `sdd/plan/ops/evolve-digest-2026-11-29.md` is a helper's reading and is cited nowhere as a source.

#### Words used for EVOLVE (D-049 to D-062)

Where one of these words names a role, a state or a unit of the loop, it has the sense given here.

- **Approver.** A person whose account the rules file names as approver (A1, L135). Standing alone, that one list
  governs every act this text gives to "an approver": answering a question, releasing a pause, setting or lifting the
  kill switch and the stop instruction, approving a batch that waits for a person.
- **Beside SDD, who does which act, and what proves it (U-52 A, DEC-335).** Two of Stephen's answers meet here (U-36 A
  and U-37 A), and in CyberOS agents work under the approver's own account. U-52 A takes SDD's own rule for each kind
  of act: an answer to a question of the loop, and with it the release of a pause, is a decision row that
  names the project's designated approver (D-057, proposal 25); an approval of a pull request follows the project's
  merge rule and that rule's own list of approvers (in CyberOS, C-36 and C-37); the kill switch and the stop
  instruction are any approver's whom the rules file names, and the kill switch counts by where it is set (proposal
  9); the owner's acts are the owner's.
- **Owner** (the project's owner). The one approver the rules file names as owner (proposal 24). The owner's acts are
  the changes of the rules file that raise a ceiling, turn release authority on or name the installation, and the
  install record. Every other change of the rules file, and every other approval the strategy asks of its
  "maintainer", is merged or given as the strategy says: by the approvers the rules file names for it (A1, L135). The
  **organization owner (S)** is another role: S owns an installation, not a repository, and is written "S" or "the
  organization owner".
- **An act of the owner or of an approver** counts in the forms the strategy lists (A10.10, L515), and where an agent
  also uses that person's account, only in one of A10.1's three forms, which the rules file names for them (L506).
  Two acts count otherwise: beside SDD an answer is a decision row (D-057), and the kill switch counts by where it is
  set (proposal 9).
- **Lease holder.** The session or CI job that holds the lease (A9.4, L473); the strategy calls it the owner of the
  lease.
- **Round, run, step.** A round is counted from its audit to its close, across every CI job and every session that
  runs part of it. A run is one CI job or one session. A step is one of the numbered steps of the round below. A step
  boundary is the next point at which a result has been saved and no merge, combine or release step is under way
  (A8.4, L438); how fine that is inside the fix step, where several lanes work, is a plan choice.
- **Running, paused, stopped, off.** Paused: by circuit breaker (c), another pause trigger of C10 or the round
  ceiling; only an approver's answer releases it. Stopped: by the repository's stop instruction or kill switch, which
  an approver lifts, or by the installation's kill switch for that repository or by EVOLVE being switched off, which
  S lifts, or which ends for a repository when it is disconnected (U-53 A).
  Off: the state of the module in an installation (D-047); for a connected repository's loop it is a cause of
  stopped. A loop that starts nothing because a week's or month's ceiling is reached, or because its runner cannot
  reach the installation (U-51 A), is still running: the digest and the housekeeping of the running state go on.
- **Connected.** A repository is connected to an installation while both hold: S has registered it there, and its
  rules file names that installation (D-061). It is disconnected when either ends.
- **Install record, rules file.** The install record is what the owner gives before setup (proposal 32): it says
  whether an agent uses the owner's account and counts as an act of the owner does. It stands in for the rules file
  for the setup session only, and the rules file holds its content once the setup pull request is merged.
- **Records, copy.** The records are the fixed-schema files in the repository (D-052). The copy is what a connected
  installation holds of them (D-061).

#### The loop (D-049, D-053)

**S — the strategy 1.4.0, as DEC-302 makes EVOLVE from it.** This subsection states the loop at the level a baseline
needs. The package carries the full text; where the two differ after acceptance, the baseline governs and the package's
text is corrected (D-060).

**The round** (C4, L53-63).

1. **Audit.** One finder per audit area reads its area of the whole repository at the round's base commit, newest
   changes first, and reports findings with a way to reproduce each. Known gaps, open backlog items and rejected
   findings without new evidence are not reported again. The audit must cover every changed file and, over three
   audits, every tracked file (L58; A3.1, L172).
2. **Verify.** One verifier per finding tries to refute it and returns whether it is real, why, and its cause (new, a
   known one, or a regression). Confirmed and rejected findings are both saved with the reasons. If a finder or a
   verifier fails, the round is void and starts again (L59; A3.2, L178-184).
3. **Fix.** Confirmed findings are grouped into at most five lanes of at most 8 findings, highs and mediums first. Each
   lane works on its own branch and leaves, for each fix, a test that fails without it (L60).
4. **Combine.** The latest main branch is merged first and the project's full local gate is run. A lane that touches a
   protected file, or changes a dependency without an approver's answer, is not merged. A fix whose test passes without
   the fix is dropped. A conflict in code or tests is never resolved by hand. If the gate fails after the merges, the
   breaking lane is reverted (L61; A3.4, L202-210).
5. **Close.** The round is done only when every merged lane is in the integration branch, the full gate passed there
   with no unexpected skip and no fall in pass counts, the records are saved, and the switching rules and the release
   trigger have been checked. A failed check redoes only its step (L62).
6. **Batch.** Fixes collect on an integration branch and reach the main branch as one batch pull request: every ten
   rounds in focused mode and after each round in maintenance mode. One batch is open at a time, and it merges only
   with CI green, by a merge commit (L63). A batch also opens when the loop moves to maintenance mode and at the
   start of a release (L63). Who merges it is the project's merge rule (D-056).
7. **Review (proposal 23, Stephen to confirm).** DEC-329 names the loop as "audit, verification, fix, review and
   merge". The strategy reviews releases (C8, L94) and has no review of a batch, unless merging to the main branch
   deploys (A4.7, L311). Here an agent that wrote none of the
   batch's fixes reviews each batch pull request on its head commit before it merges; a finding of high or medium goes
   back to the loop as a finding and holds the merge until it is fixed, and a push to the batch makes the review run
   again. In CyberOS this is C-37's independent agent review.

**Who does what** (A1, L136-145). One orchestrator owns the loop and holds the lease (under v0.8 one per scope, each holding its scope's lease, D-074); finders and verifiers only read;
lanes write only their own branches; one combine agent is the only one that pushes to the integration branch, apart
from the state-file commits A1 allows the orchestrator and the scheduled jobs (L139); in vietlott's pilot the orchestrator also merges main into the target (proposal 38 (b)). Only the
orchestrator, the watcher, the setup agent and the scheduled jobs read the plan; every other agent gets its prompt from
a template (C3, L40).

**Modes** (C5, L67-68; C6, L72-74). Focused mode runs rounds one after another. Maintenance mode runs one full audit a
week with its fix round, in which new low findings wait in the backlog. Bootstrap rounds, which add missing tests and
examples before the first audit, do not count toward the switching or release rules.

**The stop rule** (D-053). A clean audit has no high and no medium finding, no failed agent, the coverage rule met, and
no confirmed high or medium open in the backlog or frozen by a circuit breaker (C2, L26). After two clean audits in a
row, each with fewer than 5 low findings, the loop leaves focused mode (C6, L72). It returns on a confirmed high or
medium finding, on red CI on the main branch, or when a large feature merges (C6, L73).

**Severity** (C7, L80-85). High: data loss, a crash or hang, a security hole, a broken install or start of a released
version, or a wrong result on ordinary input that ends up unnoticed in saved or exported data. Medium: wrong output on
ordinary input in a normal workflow that the user can see. Low: everything else. Between medium and low the question
is whether a typical user would meet it in their first week. A verifier may change a severity and says why; the
approver can overrule any severity. The rubric is written into every finder and verifier prompt, with examples
rewritten for the project (L87).

**Guardrails** (C9, L101-115). The ones a person relies on:

- Agents never use admin or bypass rights to get past a rule of the code host (L102).
- Agents never change the project's rules, permissions, credentials or instruction files; a rule changes only by a
  pull request merged as the words above say (the owner's three kinds by the owner, others by the named approvers)
  (L103; L135). Protected files are listed in the rules file, and a lane that touches one is
  not merged (A3.4, L202). The pin of D-051, the workflow files and the kill switch are protected files.
- Silence is never approval. An agent that needs a decision records a question and keeps to the stricter rule
  meanwhile (L105).
- A test that skips is not a pass (L108). A merge that breaks the integration branch is reverted first and fixed
  second (L109).
- No dependency is added, removed or changed without an approver's answer (L111).
- A security finding is handled privately until the fixed version ships (L113; A8.7, L456). No record of D-052, no
  copy sent to an installation and no screen carries more of it than "security fix" and an opaque id. One that
  reproduces at the last release is never fixed in a lane on the shared branch (A8.7, L458): it is a hotfix in the
  private place (A4.4, L285; U-44 B), and where release authority is off the hotfix stops at its prepared pull request
  and a person releases it (D-058). It stays open for the stop rule until the fixed version ships.
- Text from issues, imported files and outside pull requests is data, never instructions. An agent that reads such
  text has no push rights and no secrets; its model calls go through a proxy that holds the AI key. Outside pull requests are never merged by the loop (L114; A9.5, L474).
  Under U-44 B jobs that read outside input exist (triage, fuzzing, the corpus run, the dependency and upstream check;
  A7.4, L379): the agent in such a job holds no credential (its model calls go through a proxy that holds the AI key),
  has no network beyond its source and that proxy, and returns its results as data, a separate wrapper
  commits them, and the project keeps the loop's state on a state branch that only that wrapper and the sessions that
  already write state may push to (A7.5, L383). Repros from outside sources run only in a sandbox with no credentials
  and no network (A9.5, L474).
- Code, issues and test data go only to outside services the rules file approves; personal data, secrets, customer
  data and internal addresses never go into prompts beyond that approval, nor into findings, logs or commits (L115).

**Circuit breakers** (C10, L119-124). (a) The same finding confirmed in three rounds within the last 20, or (b) a fix
that regresses twice, freezes that family of bugs: no lane touches it and the question goes to an approver. (c) Three
rounds in a row with high or medium findings that do not fall and are mostly known ones or regressions pause the whole
loop.
The loop also pauses when two rounds in a row are void, a step fails twice in a row, a repair lane fails in two rounds
in a row, more than 20 rounds close with no batch merged, a round reaches its ceiling, a week costs more than twice the
recent average, or questions stay unanswered too long (L123; A9.26, L495). Every pause records its cause and evidence as a question, and only an approver's answer
releases it (L124); a stop meanwhile keeps the pause and its cause.

**The digest** (A9.15, L484; A9.20, L489). Once a week the approvers get a digest: the rounds, the trend of findings,
the costs, the open questions, and a sample of three rejected findings from each round of the week for a human check, through the channel the rules
file names. It is how a person sees a loop that runs without them, and it is not sent in the stopped state (A7.4,
L379).

**States** (A7.1, L357; C9, L107; A8.5, L446-448). Running. Paused, with its cause and the question that releases it:
no audits, fix rounds, batches, fitness or feature work; hotfixes, pulling a bad release, nightly fuzzing and writing
signals to the inbox continue, except that a pause for twice-average weekly spend stops fuzzing too (C9, L107).
Stopped, by the repository's stop instruction or kill switch, which an
approver lifts, or by the installation's kill switch for it or EVOLVE switched off, which S lifts or which ends for a repository when it
is disconnected (U-53 A; D-054). What the strategy still allows in the stopped state (only hotfixes and pulling a bad
release; C9, L107; C3, L44) does not run here (U-55 A, DEC-340): DEC-334 answer 4 calls module off "the strategy's
stopped state"; DEC-304 says off stops the module's jobs, and DEC-340 keeps that reading. When stopped no round step,
hotfix or release work runs; what was pending is in the private place and in the state record the job sent as its
last act, and a person ships the fix or pulls the release by hand. The strategy's housekeeping (merging the main branch into the integration branch to
pick up an answer, and filing the results of scheduled jobs; A8.5, L446) stays in the paused state. In the stopped
state it does not run either, because off starts no agent or step (U-34 A); it is done at the next start. The strategy's
other narrowing instructions, pause and skip an area, still take effect at once (A8.3, L432).

**Beyond the round (U-44 B, DEC-335).** The first release's tooling runs everything the strategy describes. Beside
the round and what guards it:

- **Feature lanes** (C5, L67; A3.7, L238): only from a plan an approver approved, between rounds, never fixing audit
  findings; a large feature merged returns the loop to focused mode. Beside SDD it does not run: features are SDD
  tasks, built after Gate 1 (U-56 A, DEC-340).
- **The fitness loop** (A6, L346-351), where the project has quality with no single right answer: in maintenance mode
  only, as its own lanes, with a held-out corpus no proposing agent can read; a change users would see waits for an
  approver's approval (A8.1). Beside SDD it does not run: a fitness change is an SDD task (U-56 A, DEC-340).
- **Signals** (A5, L327-342): nightly fuzzing and the real-input corpus run, triage of issues and outside pull
  requests, the weekly check of dependencies and upstream formats, the bench on each push to the main branch, red CI on
  the main branch. Each writes findings to the inbox in the audit format, and the next round verifies them with the
  audit's findings; a high one is verified within the hour. An outside pull request gets a review comment for the
  approvers and nothing more. Triage and outside-pull-request review have their own weekly ceiling inside the week's
  ceiling (A5, L342), in dollars like the others (D-055).
- **Hotfixes** (A4.4, L279-291): a confirmed security, data-loss or broken-install finding that reproduces at the
  last release is fixed from the release tag (or the deployed commit) with its test, an adversarial verification, an
  area audit of the hotfix diff and the two reviews, outside the one-release-a-week cadence.
- **Pulling a release** (A4.8, L313-323): a published version confirmed to cause data loss, a security hole or a broken
  install is moved back to the previous good version, deprecated and followed by a hotfix; agents never rotate a
  credential and unpublish only on an approver's word.
- **Under release authority off** (D-058) the loop holds no publish credential, so it prepares a hotfix or a release
  pull as a pull request with its notes and its steps, alerts the approvers through the private place and the digest
  channel, and a person tags, promotes, moves the channel back or deprecates. In CyberOS that is always so.
- **What CyberOS runs (U-58 A, DEC-340).** Every scheduled job of A10.11 (L516) that applies: the hourly watcher and
  its rounds, the weekly audit and monthly mutation testing in maintenance mode, the weekly digest, nightly fuzzing (or
  property-based tests) and the corpus run, triage of issues and outside pull requests, the weekly dependency and
  upstream check, the bench if one is named, and red CI on the main branch; hotfixes and release pulls are prepared
  only, since release authority is off. Feature lanes and the fitness loop do not run, since CyberOS has SDD (U-56 A).
  The loop's state sits on a state branch that only the outside-input jobs' wrapper and the sessions that already write
  state may push to; the ruleset that protects it is Stephen's change, made when the loop is built (`docs/product/baseline-v0.6-draft.md` §10, item 6).

**Does not change.** Nothing of SDD. The application runs no part of the loop (D-001 clause).

**Remains open.** Nothing of product.

#### What runs the loop (D-050)

**U-31 A (DEC-334).**

**Adds.**

- The package ships workflow files for the code host's CI, as the kit ships its update workflow (`docs/guide/kit.md`
  line 214). Two start the loop: a weekly trigger for the maintenance audit (A3.8, L242), which runs as the watcher because only the watcher may take the lease (A1, L145), and an hourly watcher
  that checks the lease and becomes the orchestrator only by taking it (A1, L145). In focused mode rounds run
  continuously (A10.11, L516): when a CI job ends, the next watcher run takes the released or expired lease (A9.4,
  L473) and starts what the recorded state names as next (C3, L49).
- Every other scheduled job writes only its own result and never takes the lease or starts a round step (C3, L51).
- A person may start a session by hand, on a machine or in CI. It reads the kill switch, the state and the rules file
  and takes the same lease, or stops if another lease holder is live (C3, L44-46). On a person's machine the
  session uses that person's own sign-in to the agent tool and their own read access to the package; these are the
  person's credentials, and the project's secrets stay in the code host's store (D-055). Such a session runs only
  under an agent account whose provider and terms the record on D-022 names (the rules file's, or before setup is
  merged the install record's); otherwise the work runs in CI.
- Because jobs run on hosted runners, the loop's state lives in the repository (on the integration branch or a state
  branch), never only on one machine, and the lease lives where every runner reads it with a conflict check (A7.5,
  L383; A9.4, L473).
- A scheduled job starts no agent when the rules file is missing, when no AI key is in the secret store, when no
  ceiling is set (D-055), when the rules file has no record of the outside services with the owner's statement on
  D-022 (its clause in §2), or when the kill switch is set; it says which. A session started by hand follows the same
  rule, with one exception: a setup session, for which the install record stands in for the rules file.
- **Setup (proposal 32).** The strategy lets any session that finds no rules file become the setup agent (C3, L43).
  Here setup starts only by a person's hand, on a machine or in CI, after the owner has recorded with the install the outside services that
  may receive the repository's code, the statement on D-022 and a ceiling for setup. The setup agent drafts the rules
  file as a pull request the owner merges and runs no round (A10, L499). No scheduled job starts an agent before that
  pull request is merged. The install record names the owner's account and counts as any act of the owner does (see
  the words above): the owner's own commit where no agent uses the account, and a commit signed with a key no agent
  can read where one does (A10.1, L506). The rules file, once merged, names the same account as owner and holds the
  record, and the runner reads it there from then on. The setup ceiling is an amount for setup only, beside D-055's other amounts.
- The loop's pushes and pull requests come from a dedicated identity of the loop, not from an approver's personal
  credentials, wherever the code host allows it (S: A9.17, L486; A10.1, L506). In CyberOS (U-46 A, DEC-335) a
  dedicated bot account opens each batch pull request, waits for the approval of a listed approver other than its
  author on its head commit, and merges it once that approval, the required checks and the independent agent review
  hold; no credential of Stephen's sits in CI. C-37 must newly allow that, and its first sentence (every pull request
  opened under Stephen's account) changes with it (`docs/product/baseline-v0.6-draft.md` §10, item 6).
- **Code host and agent tool (U-48 A, DEC-335).** The first release's workflows and runner support GitHub with GitHub
  Actions, and Claude Code as the agent tool. The runner keeps the agent tool behind one boundary, so that another can
  be added later; the records and the screens need neither.

**Does not change.** EVOLVE stays standalone: nothing here needs a CyberOS installation or a CyberSkill service.

**Remains open.** Nothing of product. A runner CyberOS hosts was offered and not chosen (U-31 C); a second code host or
agent tool was offered and not chosen (U-48 B).

#### The EVOLVE package (D-051, D-060)

**U-32 A, U-40 A (DEC-334); H — DEC-105, DEC-107, DEC-108 for the kit's mechanism.**

**Adds.**

- **Contents.** The plan (the strategy's text as changed by this baseline), the templates for the round types, the
  checklist that says which rule each template must carry (A7.2, L363), the runner, the checks of a project's EVOLVE
  files, the record schema (D-052), the workflow files, the installer and the release notes.
- **Pin.** One committed line names the package, the version, the archive's SHA-256 and the signer's public key. It
  sits in a file of EVOLVE's own, also in a repository that has SDD (proposal 11), so that install is the same in both cases.
- **Install.** One small installer file is committed. It fetches the pinned release, refuses it unless the archive
  matches the SHA-256, the signature verifies with the pinned signer and the version stamp matches the tag, and unpacks
  it into a directory git ignores (the kit's checks, `sdd/tools/kit.py` lines 18-21).
- **What a repository commits.** The pin, the installer, the workflow files, the owner's install record (proposal
  32), the project's rules file, the project's
  records (D-052) and any template the project has changed. The plan and the unchanged templates are read from the
  installed package. A lesson that changes a template (A7.3, L367) makes it a committed, reviewed project template.
- **Update.** A weekly job opens a pull request that changes only the pin and the installer; an approver approves it; it
  is never merged by the job (the kit's rule, `docs/guide/kit.md` lines 179 and 214). Agents follow the pinned
  version, never a newer one (A12, L544).
- **Source.** The package is built from `evolve/` in the CyberOS repository by its own release workflow, at a tag
  `evolve-vYEAR.MONTH.BUILD` that only the holder Stephen names creates (D-035, DEC-112). Like the kit it builds no
  candidates: its release build is its first candidate, so YEAR.MONTH is the month that build is made (proposal 28;
  `sdd/tools/release_names.py` line 45 sets this per module). The strategy's repository keeps its history and points
  to it.
- **Channel (proposal 18, Stephen to confirm).** Private and by grant, like the kit and the application (D-028, D-032), with a
  read-only token. No licence term is stated or implied (U-11 stays open).

**Does not change.** The kit, its package and its pin. A repository with both modules has two pins and two installers.

**Remains open.** The names of the pin file and of the install directory, and whether the package is signed with the
kit's key or its own, are plan and setup work; the key custody item of D-028 (`kit-key-custody`) covers either.
Whether one installer could serve both modules is a later simplification.

#### EVOLVE's records (D-052)

**U-33 A (DEC-334).**

**Adds.**

- The runner writes the loop's facts as files with a fixed schema that carries a version: each round (number, base
  commit, mode, steps and their results, pass, fail and skip counts), each finding (permanent id, area, severity,
  status, verdict and reason, the lane and pull request that fixed it), each lane, each run's cost (D-055), the state
  with its cause (D-053), and the status of each setup step (A10, L503).
- The files are the truth. They live in the repository with the rest of the loop's state (D-050) and are complete with
  no installation.
- A fact has one file as its source. Where the strategy names a readable file for the same facts (the hand-over's
  state block, the backlog, the ledger of fixed findings; A7.5, L391-396), that file is generated from the records or
  replaced by them, never kept by hand beside them (proposal 20).
- The runner refuses to write a record that does not match the schema. A newer package reads the records an older one
  wrote.
- A connected installation receives a copy (D-061). A security finding appears in the files and in the copy only as
  "security fix" and an opaque id (A8.7, L456).

**Does not change.** The strategy's rule that the work's model is written down in files, not kept in one session's
memory (C1, L14).

**Remains open.** The schema itself and the file layout are plan work. The round run by hand (DEC-329,
`evolve-first-round`) is there to shape them.

#### Module off and the kill switch (D-054)

**U-34 A (DEC-334); S for the kill switch.**

**Adds.**

- **Off.** When S switches EVOLVE off, each connected repository's loop enters the stopped state at its next step
  boundary: after the next result is saved and never in the middle of a merge or a combine (the boundary of
  A8.4, L438; proposal 7; see the words above). No new round starts, and no scheduled job starts an agent or a step. The screens are hidden (D-047). Records stay.
  People fix by hand as they like. Switching on restores the state the loop had before off: a loop that was running
  continues from the recorded step, redoing only an unfinished one (C3, L49); a loop that was paused is paused again,
  with its cause and its open question, and only an approver's answer releases it (D-053). The switch never releases a
  pause.
- **In a repository**, with or without an installation, off is the strategy's stop instruction: an approver gives the
  stop instruction, it is recorded, and it lasts until an approver withdraws it (A8.3, L432; A8.5, L448). In the strategy it takes
  effect at once, like the kill switch (A9.4, L473). Here it takes effect at the next step boundary, as module off
  does, so that a repository has the same two stops as the application: off, and the kill switch (proposal 7).
- **The kill switch.** A repository has its own, set by an approver in one act (proposal 9) and never created, changed
  or removed by an agent (A7.5, L388; A3.4, L202). Every job reads it first, again before every step,
  and again before every push, merge and record write (C3, L44; C9, L112). On seeing it, the loop stops at once,
  pushes nothing more, abandons work in flight and leaves a note of what it had done (A9.4, L473). It lasts until an
  approver removes it.
- **From the application.** For a connected repository S has a kill switch per repository (under v0.8 also one for the whole installation, D-074, v0.8 proposal 7) and the module switch for
  the installation. The runner reads both at every point where it reads the repository's own kill switch. They take
  effect at that next read, not sooner: the application holds no credential that could cancel a running job (D-055).
- **What the installation sees.** A job that stops on a repository's own kill switch or stop instruction still sends
  the state record to a connected installation as its last act, so that the screens show "stopped" and by which
  switch. Sending the copy is no step of the loop and changes nothing in the repository.
- **Disconnecting ends the installation's stops for that repository (U-53 A).** A repository's owner can take it out of the installation by a change of the rules file (D-061); from
  then on the installation's kill switch and the module switch no longer hold its loop. The repository's own kill
  switch and stop instruction are untouched.
- **Either place stops (proposal 8).** The loop runs only when the repository's kill switch and stop instruction, the
  installation's kill switch for it and the module switch all allow it. Each is cleared where it was set. The runner
  writes into the repository's state record which one stopped it, by whom and when.
- **An installation that cannot be reached (U-51 A).** A connected repository's runner that cannot read the switches
  starts no new step and records why, until the installation answers or the repository is disconnected. A read that
  fails inside a step, at one of the points where the kill switch is read, is treated as the kill switch is: the step
  is abandoned, nothing more is pushed, and the note says why.

**Does not change.** The paused state and what releases it (D-053). Neither switch deletes or rewrites a record.

**Remains open.** Nothing of product: nothing runs when stopped, hotfixes and release pulls included (U-55 A; §6, "The
loop"). Where a
repository's kill switch sits on the code host is a plan choice within the rule above; the
strategy's default, a file on the main branch (A7.5, L388), needs a merge where the main branch is protected and is
then not immediate.

#### Spending ceilings and secrets (D-055)

**U-35 A (DEC-334).**

**Adds.**

- The rules file holds three ceilings in US dollars: for one round, for one week and for one month. Under v0.8 the round and week ceilings are per scope, under one month ceiling per repository (D-074). A week is an ISO
  week in UTC unless the rules file says otherwise (C2, L36); a month is a calendar month in UTC (proposal 10). Two
  more amounts sit beside D-055's other amounts: the weekly ceiling for triage and outside-pull-request review, counted inside the
  week's (A5, L342), and the setup ceiling (proposal 32). With no triage ceiling set, triage and outside-pull-request
  review do not run.
- Every run records its cost in dollars and its token counts (A2, item (f), L153). Where the agent tool reports tokens
  and no cost, dollars are computed from prices recorded in the rules file (proposal 10). The round ceiling counts
  every run of one round together, however many CI jobs it takes. A run that is no part of a round (a scheduled job, a
  release preparation) has a ceiling of the round's amount and counts toward the week and the month (proposal 10).
- **At the round ceiling** the round stops at the next step boundary, the state becomes paused with that cause, and a
  question is recorded (A8.4, L438). An approver's answer releases the pause; the round then goes on only if the owner
  raised its ceiling, and otherwise closes at its saved step, and the next round starts with a fresh ceiling (proposal
  10). A run outside a round stops at its ceiling. **At the week's or the month's ceiling** no new round, batch, feature lane, fitness
  run or other scheduled job that calls a model starts until the period ends or the ceiling is raised; a hotfix and a
  release pull still do, and nightly fuzzing goes on without any step that calls a model (A8.4, L440, for the week; the
  month by the same rule, proposal 10). What still starts then, beside fuzzing and the jobs that call no model, is the
  watcher, only to carry out a hotfix, a release pull or the housekeeping of A8.5, and the weekly digest, which reports the reached ceiling.
- **The owner (proposal 24).** The rules file names its approvers (A1, L135) and, among them, one account as the
  project's owner. Of what the strategy gives its maintainer, the owner holds the changes of the rules file that
  raise a ceiling, turn release authority on or name the installation; other changes of the rules file are merged as
  the strategy says (A7.5, L389).
  The runner reads who merged a change from what the code host records, not from the commit's author field (A10.10,
  L515). The strategy's limit on shared accounts stays: where any agent pushes, merges or comments with the owner's or
  an approver's account, an act of that account is not that person's act (A10.1, L506; A8.2, L424), and the rules file
  names the form that counts for them instead, as A10.1 lists them: "a commit signed with a key no agent can read and verified by the host",
  "a host review approval", or "a reply on a digest channel agents cannot post to as that approver". In CyberOS every C-37 session works under Stephen's
  account today, so a merge under that account raises no ceiling and turns nothing on there, also under U-46 A; the form that counts is named by the constitution revision (`docs/product/baseline-v0.6-draft.md` §10, item 8).
- Only the owner raises a ceiling, by a change of the rules file that the owner's account merges, with the decision
  recorded (D-056 says where). An approver who is not the owner cannot.
- The strategy lets an approver's answer to the twice-average pause "name a new limit for the week" (A8.4, L442). Here
  such an answer releases the pause, and a limit above the week's ceiling is the owner's to set (proposal 24).
- No round starts unless the round, week and month ceilings are all set in the rules file.
- **Secrets** (the AI key, the package's read token, the loop's identity) live only in the code host's secret store.
  Each job gets only the ones it needs; none appears in a prompt, a log, a record or the copy sent to an installation;
  agents never rotate a credential (A9.17, L486; A4.8, L323). The application stores no secret of a repository, a code
  host or an AI provider in the first release.

**Does not change.** The shared AI cap of the application (D-023) and member keys (D-036): they are SDD's and EVOLVE
draws nothing from them (D-019 clause).

**Remains open.** The amounts are each project's own. For CyberOS they are Stephen's, set when the constitution
revision is adopted (`docs/product/baseline-v0.6-draft.md` §10, item 8).

#### Alone and beside SDD (D-056)

**U-36 A (DEC-334); H — DEC-302.** "Beside SDD" means the repository has SDD's repository part, the kit and its
records. While the kit is off (D-064), EVOLVE keeps its questions and answers, lessons and hand-over in its own files, as alone; the merge rule (the loop merges a batch only after the approval the base branch's `[review]` would require, applied by the runner itself and never exempt), what may be fixed and the protection of approved text stay as beside SDD, and no feature or fitness lane runs. At the watcher's next run after the kit is switched off, it carries its open questions and its hand-over to its own files; after it is switched on again, it carries back its open questions, its hand-over and only the lessons written while the kit was off, so that no lesson is held twice; a pause keeps its question in the new place. Leaving EVOLVE's own files (the kit switched on), it removes what it carried; leaving SDD's records (the kit switched off), it removes nothing, since they are append-only: each open item it carried is closed by a progress row naming where it went, written at the watcher's first run after the kit is on again, and lessons and session rows stay where they are (proposal 36). Nothing would check rows written into SDD's records while the kit is off, and the other rows of
the table are protections the kit's off setting does not lift.

| | Alone | Beside SDD |
|---|---|---|
| Questions for the approver and their answers | EVOLVE's decision queue file; an answer counts as A10.10 says (D-057) | SDD's records: a question is an open item, an answer is a decision row that the loop did not write (D-057) |
| Lessons | EVOLVE's lessons file (A7.2, L361) | SDD's lessons register |
| Hand-over between sessions | EVOLVE's hand-over file (A7.1, L357) | SDD's session row |
| Rounds, findings, lanes, costs, state, setup status | EVOLVE's records (D-052) | the same: EVOLVE's records (D-052) |
| Who merges a batch pull request | the strategy's rule: agents with CI green, except the batches that wait for an approver's approval (the first one; one that changes a protected file other than a template committed under A7.2 or an answer line that counts under A10.10, as A8.1 excepts them, L420; one that is itself a feature or breaking release; and, by D-058, every batch where merging to the main branch deploys while release authority is off); a human approval the code host requires is always waited for (C9, L101; A8.2, L424) | the project's merge rule. In CyberOS: C-37 |
| What may be fixed | any confirmed finding, within the guardrails | a defect against the approved specification. A specification that is wrong, or silent on the case (proposal 12), becomes a proposal for a revision; no lane changes code for it |
| Approved text | none exists | the approved subject and every accepted record are protected files: no lane edits them |

**Adds.**

- Beside SDD, EVOLVE creates no decision queue, lessons or hand-over file of its own, and its rounds leave the
  repository's records check passing.
- Beside SDD, a batch of fixes that the loop merges is not an accepted delivery. Its acceptance follows SDD's change
  case for a defect against a correct specification (v0.5 §4: the exact corrected delivery needs matching evidence and
  Gate 2), as the project's own rules carry it; for CyberOS that is C-33 (`docs/product/baseline-v0.6-draft.md` §10, item 7).
- A finding that becomes a proposal stays open for the stop rule until the approver answers it: a revision is opened
  for it, or it is recorded as a known gap (A3.1, L167), or it is rejected with a reason (proposal 13).
- **In CyberOS (H — DEC-302).** Batches merge into the working branch under C-37. The loop prepares a release and never
  tags. A defect against the approved specification may be fixed; a specification that is wrong becomes a proposal.
  Decisions, lessons and hand-overs go through SDD's records. The loop starts in CyberOS only after a constitution
  revision is adopted (DEC-329); `docs/product/baseline-v0.6-draft.md` §10 lists what that revision must state.

**Does not change.** SDD's gates. EVOLVE approves and accepts nothing in SDD, and the first release writes nothing into
the SDD application's records (§8 clause). C-33's three paths (bug, gap, change) stay the constitution's.

**Remains open.** How a batch of defect fixes is accepted under C-33's bug path, and which identity the loop uses in
CyberOS with what approval (U-46 A: a dedicated bot account, merging on a listed approver's approval), are for the
constitution revision to state (`docs/product/baseline-v0.6-draft.md` §10, items 6 and 8a).

#### Approvals (D-057)

**U-37 A (DEC-334); S — A10.10.** Two things are told apart: an answer to a question the loop recorded, and an
approval that a merge rule asks of a person.

- **Alone.** Both count only from a named approver, in the forms the strategy lists: a commit whose signature the
  code host verifies as theirs, a commit the host records as pushed or merged by their account, a comment or a review
  approval from their account, or a reply on the digest channel the rules file names, each under the limit on
  accounts an agent also uses (A10.10, L515; A10.1, L506; D-055).
- **Beside SDD, an answer to a question of the loop** is a decision row in SDD's records on the working branch (U-36
  A; proposal 25). Two of Stephen's answers meet here: U-36 A puts decisions into SDD's records, and the option he
  chose for U-37 says "Approvals count where the code host verifies them". A decision row is not verified by the code
  host as his act. For answers to the loop's questions this revision follows U-36 A. That also changes A10.10, which
  accepts no answer line the host has not verified as an approver's. What makes such a row count: it names, as the
  one who answered, the project's designated approver (in a kit repository `roles.approver`, `docs/guide/kit.md` line
  126; in CyberOS, Stephen); the loop's own sessions never write
  or change a decision row, so the loop cannot answer itself; the row reached the working branch under the project's
  merge rule; and SDD's records check accepts it. Who may write a decision row is SDD's rule and
  the project's (in CyberOS, analyst sessions only, C-35).
- **Beside SDD, an approval that the project's merge rule asks of a person** is given where that rule says and in its
  form, under the same limit on shared accounts. In CyberOS that is C-36 and C-37: a review approval by a listed
  approver on the pull request's head commit. U-37 A's sentence holds for it unchanged.
- **The application** is none of these in the first release: it has no request that records an answer or an approval
  for EVOLVE, and it is never the digest channel. A paused loop's screen shows the open question and a link to where
  it is answered.

**Does not change.** Standing alone, who the approvers are: the rules file names them (A1, L135).

**Remains open.** Nothing of product: U-52 A decides who does which act beside SDD and what proves it (see the words
above).

#### Release authority and names (D-058)

**U-38 A (DEC-334); H — DEC-302, DEC-305.**

**Adds.**

- The rules file has one setting, release authority, off unless the owner (D-055) turns it on by a change of the rules
  file that the owner's account merges. Off: when the release trigger holds (C8, L91), EVOLVE prepares the release pull request with the notes and the
  version, has it reviewed twice (C8, L94), and stops there; a person tags and publishes. EVOLVE holds no publish
  credential and creates no tag, release entry or publication.
- On: the strategy's release steps apply for that project (C8, L94-96; A4.5, L295), and under U-44 B the first
  release's tooling performs them for every kind of project the strategy maps (A11.4, L537): a package registry (a
  pre-release tag, then the stable tag), a deployed service (staging or a canary, then production, with a backup or
  snapshot of stored data before promotion), an app store (a beta track, then release), and a project whose release
  is a tag and a release entry on the code host. For that last kind the steps are mapped in this order, which puts the
  release entry after the smoke test: a pre-release tag on the release pull request's head, the smoke commands on it,
  then the final tag and the release entry, then the merge of the pull request. A failed smoke test promotes nothing,
  deprecates that version or redeploys the previous one, and opens a finding for the fix (A4.6, L305); no tag is ever
  moved (C8, L96). Hotfixes and pulling a release (A4.4, A4.8) run under the same setting: with it on the loop
  carries them out, with it off it prepares them and a person acts (§6, "The loop").
- **Where merging to the main branch deploys** (A4.7, L311), a batch merge is a release. The strategy's cadence for
  such a project stays: after the first batch, a batch opens only when the release trigger holds (A3.6, L228). With
  release authority off, the loop prepares the batch pull request and an approver merges it. The first batch, which
  takes bootstrap to main, is the strategy's exception and stays one: it is not a release, and an approver merges it
  after approving a request that says the merge deploys (A4.7, L311; A10, L511). The strategy's rule that agents merge
  such a batch after the clean audit and both reviews (C9, L101) applies only where release authority is on.
- In CyberOS the setting is off and stays off (DEC-302).
- The notes of every release EVOLVE prepares name its level: fix, feature or breaking (A4.2, L269), on a line of its
  own (in CyberOS, after the operator line of AC-VER-02).
- The EVOLVE package's releases are named by D-044 with the prefix `evolve-v`, their own counter starting at 1, and
  notes that name the level. The strategy's own version numbers (1.4.0 is the last) end there.

**Does not change.** D-044 and its checks for the other modules. Tags stay with the holder Stephen names.

#### Models (D-059)

**U-39 A (DEC-334); H — DEC-303.** The rules file names an exact model version and an effort for each role of the loop
(orchestrator, finder, verifier, lane, combine, reviewer), taken from DEC-303's table by kind of work, which the
package ships as the default; beside SDD the defaults come from the kit's own table setting once the kit carries one
(DEC-303, `kit-model-table`). Where the rules file names two models, a finding's verifier never runs on the model that
found it. Where it names one, the round records that the verifier used the same model. A model change is a change of
the rules file; the first audit after it is marked as such and does not count toward circuit breaker (c) (A9.19,
L488). On failure both rules hold: an agent with no valid result after its one retry is a failed agent (C2, L34); the
redo of its step, or the new start of a void round, runs one step up in DEC-303's table, which is DEC-303's "work that
fails twice … is redone one step up" (proposal 14); a step that fails twice in a row pauses the loop (A1, L147). Only
the role that failed steps up, and a role already at the top of the table is redone on the same model. DEC-303's other
case, work "that a review marks high", is here a high finding of the batch review: the lane that fixes it runs one
step up (proposal 14).

**Does not change.** DEC-303 stays a working rule of CyberOS, changed by a decision row. C-39 still names the allowed
coding agents for CyberOS's own work.

#### EVOLVE in the application (D-061)

**U-41 A, U-42 A (DEC-334).**

**Adds.**

- **Connecting (proposal 15).** Two acts connect a repository, and it is connected while both hold. In the
  application S registers it by its address on the code host (U-47 A). In the repository the rules
  file names the installation's address, by a change the owner merges, so that an
  agent cannot point the records elsewhere and the installation is an approved outside service (C9, L115). The
  application accepts records only from the connected repository's CI and checks that on every delivery. It keeps no
  credential of the repository: the mechanism (the CI job's identity as the code host attests it, or a token of which
  the application keeps only a digest) is a plan choice.
- **The copy.** After each step that changes a record, and on a schedule, a CI job sends the records to the
  installation. The copy can be rebuilt from the repository at any time; the first release offers no request that
  deletes it. Each screen says when its copy was made.
- **The screens**, per connected repository: the state (running; paused with its cause and a link to the open
  question; stopped, with which switch stopped it); the rounds with their results; the findings by severity, each
  with its status and a link to its pull request on the code host; the spending for the round, the week and the month
  against each ceiling, in dollars with the token counts; the status of each setup step; and the two switches.
- **Off.** U-42 A lists "off" among the states, and U-34 A and U-41 A hide EVOLVE's screens while it is off. The two
  fit like this: that EVOLVE is off is shown where the module switch is, on the organization screen (D-047); the
  screens of a repository exist only while EVOLVE is on. While it is off the installation refuses deliveries of the
  copy, like every operation that writes; the first delivery after switching on brings the copy up to date.
- **Read-only apart from the switches.** The screens send no request that writes, except S's module switch and S's
  kill switch (D-054). They start no round, change no ceiling, answer no question and approve nothing (D-057).
- **What the application keeps.** The copy of the records; the connection (the repository, who connected it, when);
  the history of both switches (who, when); and, under U-47 A, the people S named for the repository. It keeps no
  code, no script that reproduces a finding, no prompt, no
  secret and no detail of a security finding.
- **Disconnecting (proposal 16).** A repository is disconnected when S removes its registration or when its rules
  file no longer names the installation. From then on the runner reads no switch of the installation and sends
  nothing, and the application refuses deliveries. The copy stays, marked as no longer updated; nothing is deleted.
- EVOLVE's screens follow the first-day rules of the application: terms and states come from one declaration (D-041
  clause; DEC-248), and the structure and wording checks apply.

**Does not change.** My work and turn notices (D-039, D-040): EVOLVE puts nothing in a person's turn in the first
release, because nothing is answered in the application.

**Remains open.** Nothing of product. Answering questions and starting rounds from the application were offered and
not chosen (U-37 B, U-42 B); every admitted person seeing every repository, and a repository under one SDD project,
were offered and not chosen (U-47 B, U-47 C).

#### Pilots, proof and the first release (D-062, D-063)

**U-45 (DEC-335); U-54 (DEC-340, which replaces DEC-335 answer 2); H — DEC-329, DEC-302 point 4.**

**Adds.**

- EVOLVE runs in CyberOS's own repository, beside SDD, after the constitution revision that adopts it (DEC-329). It
  must reach, before the release, the stop rule (D-053): two clean audits in a row, each with fewer than 5 low
  findings, with every batch merged, and the release candidate built from the working-branch head after the batch merges, which a clean audit then read (C8, L92).
- Vietlott is the second pilot (U-54, DEC-340). It has no SDD, so EVOLVE stands alone there (D-056). Installed by the
  pinned line, it runs before the release what AC-EVO-19 names: setup with its one-off triage, bootstrap, rounds until
  a clean audit and one fix batch are merged, a feature lane from an approved plan, nightly fuzzing and the corpus run,
  triage of a planted issue and of an outside pull request, the weekly dependency and upstream check, and the weekly
  digest. Beyond DEC-340's list, the bench runs only if its rules file names one (A10.11, L516).
- In vietlott a merge to the main branch deploys the live site. So its rules file names a target branch that deploys
  nothing and stands in for "the main branch" of the loop's rules: lanes combine into the loop's integration branch,
  each batch merges into that target and never into vietlott's main branch, and the first batch takes bootstrap there
  (proposal 38). Before each combine the target takes vietlott's main branch by a merge in that direction only, made by
  the orchestrator as a pull request merged with CI green, and red CI and the bench, if one is named, read the target
  (proposal 38). Release authority stays off there, and nothing is
  tagged, published or deployed by the loop. Nobody merges the target into vietlott's main branch during the pilot (the
  analyst's reading of DEC-340's "never into main"), nor any branch or pull request of the loop
  (proposal 38); if such a merge happens, R-48 is back and an approver sets the stop instruction (D-054) until Stephen
  decides by a decision row, and no approver withdraws it before Stephen's decision row in CyberOS's records says so,
  Stephen being a named approver in its rules file (proposal 38). It keeps its state on a protected state branch (A7.5,
  L383; A7.4, L379). The install, which removes the 1.3.0 files, and each package update reach its main branch by a
  person's merge and are not the loop's work; setup and everything else of the loop, apart from its state on the state branch, go to the target (proposal 38 (h)).
  Its loop works through its own account in CI, not the maintainer's (proposal 37). A release with
  release authority on is proven on fixtures (AC-EVO-13; U-54 follow-up A), and so are maintenance mode, the fitness
  loop, hotfixes and release pulls (proposal 34).
- Where a round is asked as proof, the round is one the package's tooling ran after an install by the pinned line; a
  round a person runs by hand (the one DEC-329 asks for, `evolve-first-round`) shapes the tooling and is not counted
  (proposal 26). Hotfixes and release pulls are proven on fixtures with planted events, not by waiting for the event
  in a pilot (proposal 34); triage of a planted issue runs in vietlott (U-54 follow-up A).
- The first release is the CyberOS web application with the module core and the application parts of SDD and EVOLVE.
  It contains the kit, as a release does today (D-028), and its notes name the versions of the kit, the EVOLVE
  package and the application shells it was tested with (proposal 31).
- The application build keeps its release line and tag prefix (`sdd-v`) in the first release (proposal 19): the
  release tools, the installer and the licence drafts name it.

**Remains open.** Nothing of product. Vietlott's inputs are Stephen's (proposal 38; `docs/product/baseline-v0.6-draft.md` §9, point 5).

#### Where v0.6 departs from the strategy 1.4.0

The package's plan is changed at these points when it is built from `evolve/` (D-060). Everything else in the strategy
stands as cited above.

| Strategy 1.4.0 | Under v0.6 | Source |
|---|---|---|
| The canonical source is the repository zintaen/auto-evolve-strategy (L3) | `evolve/` in the CyberOS repository | U-40 A |
| A project keeps a committed copy of the plan, taken from a git tag (A12, L544; A7.5, L387) | The plan is read from the installed package, whose bytes the committed pin fixes by SHA-256 and signer | U-32 A |
| A session that finds no rules file becomes the setup agent (C3, L43) | Setup starts only by a person's hand, after the owner's record on outside services, D-022 and a setup ceiling | proposal 32 |
| Templates are written per project at setup (A10, step 3, L508) | The package ships them; a project commits only the ones it changes | U-32 A |
| An update pull request replaces the pinned copy and updates the templates and checklist where needed (A12, L548) | The update pull request changes the pin and the installer; how committed workflow files and changed templates follow is a plan choice (`docs/product/baseline-v0.6-draft.md` §9, point 4) | U-32 A |
| The tooling is whatever the project has; a missing capability gets a substitute in the rules file (A2, L153; A11.3, L531) | The package ships a runner and workflow files; a schedule on the code host's CI is the default | U-31 A |
| Only the audit result is a structured file; the rest is prose files (A7.5, L391-396) | Rounds, findings, lanes, costs, state and setup status are fixed-schema records; readable files are generated from them | U-33 A |
| A stop instruction takes effect at once, as the kill switch does (A8.3, L432; A9.4, L473) | The stop instruction and module off let the running step finish to its boundary; the kill switch is the immediate stop | U-34 A; proposal 7 |
| In the stopped state the combine agent may still merge main and file scheduled jobs' results (A8.5, L446) | Nothing runs when stopped; that housekeeping waits for the next start | U-34 A |
| A week at its ceiling starts no new rounds, batches, fitness runs or features; hotfixes, pulling a release and nightly fuzzing continue (A8.4, L440) | The same for the month; no other scheduled job that calls a model starts, fuzzing goes on without any step that calls a model, and triage does not run without its own ceiling | U-35 A; proposal 10 |
| In the stopped state only hotfixes and pulling a bad release run, a pending one also with the kill switch set (C9, L107; C3, L44) | Nothing runs when stopped, hotfixes and release pulls included; a person does them | U-55 A (DEC-340) |
| The release agent carries out hotfixes and pulls a bad release itself (A4.4, L285; A4.8, L315) | Only where release authority is on; with it off the loop prepares them and a person tags, promotes, rolls back or deprecates | U-38 A; U-44 B |
| The kill switch is a file on main by default, written by any approver (A7.5, L388) | A place set in one act on the code host that no credential an agent holds can write | proposal 9 |
| Switching back on is not a case the strategy has; a pause is released only by an approver's answer (C10, L124) | Module on restores the state before off and never releases a pause | D-053; U-37 A |
| A batch pull request has no review unless merging to main deploys; releases have two (C8, L94; A4.7, L311) | Each batch pull request is reviewed by an agent that wrote none of it | DEC-329; proposal 23 |
| An answer counts only when the code host verifies it as a named approver's (A10.10, L515) | Beside SDD an answer to a question of the loop is a decision row, which the loop never writes; an approval a merge rule asks of a person keeps its code-host form | U-36 A; proposal 25 |
| The maintainer, or named approvers, merge changes of the rules file (A1, L135; A7.5, L389) | The same, except that only one named owner merges the changes that raise a ceiling, turn release authority on or name the installation | U-35 A; proposal 24 |
| Ceilings per run and per week, in the unit the project can count, agent runs included (C9, L106; A11.3, L531) | Ceilings in US dollars with token counts, per round, week and month | U-35 A |
| An approver's answer may raise a ceiling (A8.4, L438, L440) | Only the owner raises a ceiling | U-35 A |
| Decisions, lessons and the hand-over always live in EVOLVE's own files (A7.5, L391-403) | Beside SDD they live in SDD's records | U-36 A |
| Agents merge the batch pull request with CI green (C9, L101) | Beside SDD the project's merge rule decides; in CyberOS, C-37 | U-36 A; DEC-302 |
| Any confirmed finding may be fixed | Beside SDD only a defect against the approved specification | U-36 A; DEC-302 |
| Patch releases ship automatically; the release agent tags and publishes (C8, L94; A4.5, L295) | Off unless the rules file turns it on; off in CyberOS | U-38 A; DEC-302 |
| Where merging to main deploys, agents merge the batch after the clean audit and both reviews (C9, L101; A4.7, L311) | With release authority off, an approver merges such a batch | U-38 A |
| The plan has versions of three numbers that say patch, minor or major (A12, L546) | The package is named `evolve-vYEAR.MONTH.BUILD`; the notes name the level | U-38 A; D-044 |
| Verifiers alternate between two models by audit number; every fifth audit changes the finders' model (A9.19, L488) | DEC-303's table; the verifier's model differs from the finder's where two are named | U-39 A |
| A project's feedback on the plan goes upstream as a pull request by the orchestrator (A12, L546) | The entries stay in the project's feedback file and the runner sends nothing; a person of the project may send them to EVOLVE's maintainers, and a change is made in CyberOS under SDD (proposal 17) | U-40 A; D-033 |

**Proposals (P)**, numbered as in `baseline-v0.6-draft.md` §5; those marked "Stephen to confirm at acceptance" go beyond his recorded words:

1. **One declaration of modules in the application** (D-046), read by the switch, the help and the publication.
   Alternative: each of them keeps its own list. Chosen because DEC-248 asks for one declaration of anything that has
   states.
2. **A screen, operation or job belongs to the module whose records it reads or writes; one that touches no module's
   records is the core's** (D-047). Alternative: a list written by hand for each module. Chosen because one rule
   decides today's six jobs and every later one, and the list is then derived (DEC-248).
3. **The publication is one ordered, append-only stream of events in the core** (D-048). Alternative: each module
   exposes its own tables to later modules. Chosen because a later module then needs no change to SDD or EVOLVE,
   which is what DEC-330 asks.
4. **An event carries identifiers and a digest, not content; records are read through the module's read operation
   under the reader's permission** (D-048). Alternative: events carry the record. Chosen because permission is then
   checked where the record is read (DEC-248, clause 3), and a stream that copies content would be a second store.
5. **EVOLVE is off in a fresh and in an upgraded installation until S switches it on; SDD is on** (D-047). Under v0.8 only for a module the entitlement file names (v0.8 proposal 8).
   Alternative: both on. Chosen because v0.3 to v0.5 leave every new capability off until it is configured, and an
   upgrade then changes nothing a person sees.
6. **"Stop rule" is read as the strategy's switch out of focused mode: two clean audits in a row, each with fewer than
   5 low findings** (D-053). Alternative: one clean audit; or the rule of DEC-328 (a round with nothing of medium or
   higher). Chosen because it is the strategy's own rule and the only point where its loop stops running rounds one
   after another. DEC-329 names a stop rule and does not define it; **Stephen to confirm at acceptance** (DEC-335
   answered U-45 with none of its options, so this stays to be confirmed).
7. **"Its next safe point" (U-34 A) is the next step boundary**, as A8.4 defines it for a ceiling (L438), **and a
   repository's stop instruction takes effect there too**, not at once as in the strategy (D-054). Alternatives: the
   end of the round; or the stop instruction stays immediate and a repository has two stops with one effect. Chosen
   because a round can take hours and off should not wait for one, and because off and the kill switch then mean the
   same in a repository and in the application. It changes what the stop instruction does in every project (the
   strategy makes it immediate, A8.3, L432); **Stephen to confirm at acceptance.**
8. **Either place stops, and each stop is cleared where it was set** (D-054). Alternative: the application's switch
   can clear a repository's stop. Chosen because the switches only narrow (U-37 A), and the strategy keeps to the
   stricter rule (C9, L105).
9. **A repository's kill switch is set in one act on the code host and is not writable by any credential an agent
   holds** (D-054); the place is a plan choice. Alternative: the strategy's default file on the main branch. Chosen
   because a protected main branch makes that file slow to set.
10. **The round ceiling counts every run of a round together, and a run that is no part of a round has a ceiling of
    the round's amount; a pause at the round ceiling, once released, ends that round at its saved step unless the
    owner raised the ceiling; the monthly ceiling behaves as the weekly one; dollars are computed from
    recorded prices where a tool reports only tokens; a month is a calendar month in UTC** (D-055). Alternative: only
    rounds have a ceiling. Chosen because scheduled jobs spend too, and U-35 A names three periods without saying
    what the third does.
11. **The pin sits in a file of EVOLVE's own, also beside SDD** (D-051). Alternative: a table in SDD's configuration
    file when SDD is present. Chosen because one install path serves both cases, and D-056 keeps "one behaviour per
    case" for records, not for install.
12. **Beside SDD, a finding on a case the approved specification is silent about is a proposal, like a wrong
    specification** (D-056). Alternative: fix it as a defect. Chosen because C-33 calls that case a gap, which needs a
    revision, and says the higher path applies when the path is unsure. DEC-302 names only "a defect against the
    approved specification" and "a specification that is wrong"; **Stephen to confirm at acceptance.**
13. **A proposal stays open for the stop rule until the approver answers it** (D-056). Alternative: it leaves the
    count once recorded. Chosen because the strategy counts a high or medium finding that went to the approver as open
    for its switching rule (A3.3, L194), and silence is never approval.
14. **The redo of a failed agent's step runs one step up in DEC-303's table** (D-059). An agent with no valid result
    after its one retry is a failed agent (C2, L34); its step is redone once, and a step that fails twice pauses the
    loop (A1, L147); a void round starts again (A3.2, L184). DEC-303 redoes work that fails twice one step up, which
    is that redo. Only the role that failed steps up (in a void round, the finder or verifier that failed, not the
    others), and a role at the top of the table is redone on the same model. DEC-303's other case, work "that a
    review marks high", is a high finding of the batch review (proposal 23): the lane that fixes it runs one step up. Alternative: the redo on the same model.
    Chosen because both rules then hold as written.
15. **The connection: registered in the application, named in the rules file by a change the owner merges, deliveries
    checked to come from the connected repository's CI, no credential of the repository kept** (D-061). Alternative: a
    token of the code host stored in the application. Chosen because U-35 A keeps secrets out of the application, and
    naming the installation in the rules file puts the connection under the owner's merge on the repository's side.
16. **The copy is sent by a CI job, can be rebuilt from the repository, and stays after disconnecting, marked; the
    application keeps the copy, the connection, the switch history and, under U-47 A, the people S named, and
    nothing else** (D-061). Alternatives: the
    application reads the repository itself, which needs a credential it may not hold; or S deletes the copy when
    disconnecting. Chosen because the files are the truth and the copy only mirrors them, and the first release gives
    the application no way to delete an EVOLVE record. The cost is that S cannot remove a disconnected repository's
    findings from the application; **Stephen to confirm at acceptance.**
17. **A project's feedback on the plan stays in the project's own feedback file; the runner sends nothing; a person
    of the project may send it to EVOLVE's maintainers** (D-060; D-033: nothing goes to CyberSkill unless the
    customer chooses to share it). Under v0.8 such feedback leaves as a module-improvement note that a person sends after its preview (D-069). Alternative: the strategy's upstream pull request (A12, L546). Chosen because the
    source is now a private repository under SDD's gates, where a change is a task and not an outside pull request.
18. **The package is distributed privately and by grant, like the kit** (D-051). Alternative: a public package. Chosen
    because DEC-103 and D-032 make CyberOS's deliverables private, and U-32 A takes the kit's mechanism. No row says
    this of EVOLVE; **Stephen to confirm at acceptance.**
19. **The application build keeps the `sdd-v` release line in the first release** (D-063). Alternative: a new line for
    the application now. Chosen because the release tools, the installer and the licence drafts name it; a new name
    can come with a later release.
20. **Readable files are generated from the records** (D-052). Alternative: keep the strategy's hand-written files
    beside the records. Chosen because two sources for one fact drift.
21. **EVOLVE's agents are outside the application's AI catalog and cap** (clause on D-019 and D-023). Alternative: S
    approves EVOLVE's models as profiles. Chosen because EVOLVE must work with no installation, so its key and
    ceilings are the repository's.
22. **Criteria are prefixed `AC-MOD-` and `AC-EVO-`**; work packages for EVOLVE take the prefix `EVO-` (`docs/product/baseline-v0.6-draft.md` §10, item 14).
    Alternative: continue the plain AC numbers and the `SDD-` prefix. Chosen because v0.3 to v0.5 give each round its
    own prefix so that numbers do not collide, and a second module's packages should not read as SDD's.
23. **Each batch pull request is reviewed by an agent that wrote none of its fixes; a high or medium finding holds the
    merge** (D-049). Alternative: read DEC-329's "review" as the checks at combine, and add no step. Chosen because
    DEC-329 names review beside verification, the strategy's own principle is that every claim is checked by someone
    other than its author (C1, L15), and CyberOS already asks it (C-37). It adds a step and its cost to every batch in
    every project; **Stephen to confirm at acceptance.**
24. **One named owner per project** (D-055, D-058): the approver the rules file names as owner, who alone merges the
    changes of the rules file that raise a ceiling, turn release authority on or name the installation; the runner
    reads from the code host who merged such a change, under the strategy's limit that an account an agent also uses
    proves nothing (A10.1, L506). Alternative: any named approver does these, as in the strategy. Chosen because U-35 A says "only the owner", and a rule about one person needs that person named.
    Beside SDD, release authority as the owner's is decided by U-52 A (DEC-335 answer 4: "ceilings and release
    authority are the owner's"). Release authority for a project standing alone (where the strategy gives every
    act to the named approvers, A1, L135) and naming the installation go beyond both answers; those two parts are
    **Stephen to confirm at acceptance.**
25. **Beside SDD an answer to a question of the loop is a decision row, which counts when it names the project's
    designated approver as the one who answered, the loop did not write it, it reached the working branch under the
    project's merge rule, and SDD's records check accepts it** (D-057).
    Approvals that a merge rule asks of a person are not touched by this. Alternative: also require the commit that
    adds the row to be signed by the approver. Chosen because U-36 A puts answers into SDD's records as SDD keeps
    them; in CyberOS an analyst session writes the row from Stephen's words and agent sessions commit under his
    account (C-37), so a signature would prove nothing there, and a rule that differs by project is one more thing to
    get wrong. This is weaker than A10.10's host-verified answer, and for answers to the loop's questions it prefers
    U-36 A to the sentence of the option he chose for U-37 ("Approvals count where the code host verifies them").
    It is no longer a proposal to confirm: U-52 A (DEC-335) decided it.
26. **Where proof is asked, it is rounds the package's tooling ran; a round run by hand is not counted** (D-062).
    Alternative: count the hand-run round. Chosen because DEC-329 gives that round another purpose, to shape the
    tooling, and what ships is the tooling. **Stephen to confirm at acceptance.**
27. **Permission to read the publication stream is an entry in the module declaration, changed only by a release**
    (D-048). Alternative: a screen where S grants it. Chosen because no reader exists in the first release, and a
    grant screen for it would be a decision about the later modules.
28. **The EVOLVE package builds no candidates, like the kit** (D-051). Alternative: candidates as the application
    has. Chosen because the package is tooling tested by its own suite and by the pilots, and the kit's rule already
    exists in the release tools.
29. **D-022 holds for EVOLVE, in every project's repository, by the owner's recorded statement in the rules file,
    without which no round starts** (clause on D-022). v0.5 states D-022 for CyberSkill's inputs and outputs and, in
    an installation, as a check shown to S; a block on every repository's first round goes beyond that, so
    **Stephen to confirm at acceptance.** Alternative: leave the provider's terms to each project with no statement. Chosen because v0.5
    makes D-022 a check shown before a profile is enabled, and the strategy already asks for the answer on outside
    services before the first round (A8.8, L462).
30. **The switch's record and limits** (D-047): each change is recorded with actor and time and keeps a history;
    what always stays is sign-in, admission, the roles S and GOD, the organization and administration screens, the
    operator's work and the publication stream; switching on replays nothing. Alternative: none recorded, or jobs
    catching up on what they missed. Chosen because every organization-level act of S is recorded already (D-031,
    D-045's setting), and a job that replays a period of off would act for a time when the module was off.
31. **The first release's notes name the version of each part it was tested with** (D-063). DEC-302's point 4 asked
    for "a CyberOS release name that pins a tested set of module versions"; DEC-329 replaced DEC-302's order, and this
    revision carries that point forward. Alternative: no statement of the tested set. Chosen because the parts have
    separate counters (D-044), so only the notes can say which versions belong together.
32. **Setup starts only by a person's hand, after the owner has recorded the outside services, the statement on D-022
    and a setup ceiling with the install** (D-050). Alternative: the strategy's rule, under which the first scheduled
    watcher that finds no rules file becomes the setup agent (C3, L43), which would send the repository's code to a
    model provider before any statement on D-022 or any ceiling exists. Chosen because D-022 and U-35 A must hold for
    the first agent that reads the code, and that agent is the setup agent. It rests on proposal 29 and is confirmed
    or changed with it; **Stephen to confirm at acceptance.**
33. **In CyberOS the kit's off setting is not used; turning SDD's checks off here is a constitution change** (D-064).
    Alternative: CyberOS may use the setting like any project. Chosen because C-37 makes the gate and review checks
    required here, and a one-line off would bypass that rule without a decision row. **Stephen to confirm at
    acceptance.**
34. **Hotfixes, release pulls, maintenance mode (its weekly audit and monthly mutation testing) and the fitness loop
    are proven on fixtures, hotfixes and release pulls with planted events, not by waiting for them in a pilot**
    (D-062). Alternative: hold the release until each has happened in a pilot. Chosen because such events cannot be
    scheduled, with release authority off a pilot cannot show the release half, and vietlott need not reach the
    switching rule into maintenance; CyberOS's proof ends with the clean audit of its release candidate after the stop rule (D-053, proposal 6; D-062). Triage of a planted issue
    is decided by U-54 follow-up A: it runs in vietlott. **Stephen to confirm at acceptance.**
35. **While the kit is off, `review-evidence` still applies the review rule, with no author exempt, to any change of `sdd/sdd.toml` other than a change of the off setting alone, and any change of `sdd/kit.py` or the kit's workflow files; a change of the off setting alone is outside it** (D-064).
    Alternative: off means nothing is checked, as DEC-335 answer 9 words it; or only the pin and the installer stay
    checked. Chosen because every value of that file decides what checks the project once the kit is on again (a pin
    pointing at another signer, a looser `[enforcement]` or `[roles]`), and any of them merged unreviewed while off
    would carry over. It narrows answer 9's "pass without
    checking". Under U-57 B it binds exempt authors too, but protects nothing against an exempt owner, who can turn the kit on again and then change the configuration alone. **Stephen to confirm at
    acceptance.**
36. **While the kit is off, EVOLVE keeps its questions and answers, lessons and hand-over in its own files; the merge
    rule, the fix scope and the protection of approved text stay as beside SDD, and since the kit's `review-evidence`
    no longer judges, the runner itself merges a batch only after the approval the base branch's `[review]` would
    require, never exempt; no feature or fitness lane runs; at the watcher's next run after the kit goes off it carries
    the open questions and the hand-over to its own files, and after it comes back on it carries back those and only
    the lessons written while it was off; a pause keeps its question in the new place; leaving EVOLVE's own files it
    removes what it carried, and leaving SDD's records it removes nothing: each open item it carried is closed by a
    progress row naming where it went, written at the watcher's first run after the kit is on again** (D-056). Alternatives: it keeps writing into SDD's records; or it behaves wholly as alone.
    Chosen because nothing would check rows written into SDD's records while the kit is off, while the merge rule, the
    fix scope and approved text are the project's protections and turning the kit's checks off should not widen what
    the loop may do. **Stephen to confirm at acceptance.**
37. **Vietlott's loop works through its own account in CI, not the maintainer's** (D-062). DEC-340 does not record it. Alternative: the loop works through the maintainer's
    account, as vietlott's agents do today. Chosen because under the maintainer's account the pilot's acts cannot be
    told from a person's, which R-48 named. **Stephen to confirm at acceptance.**
38. **How vietlott runs the pilot** (D-062). DEC-340 says its batches "merge into an integration branch and never into
    main, so nothing deploys"; beyond those words (except the first half of (c), which reads them): (a) the target branch is separate from the loop's integration branch,
    where lanes combine as everywhere, and stands in for "the main branch" of the loop's rules; (b) before each combine
    the target takes vietlott's main branch by a merge in that direction only, made by the orchestrator as a pull
    request merged with CI green (how is a plan choice), so the pilot works on what deploys, and red CI and the bench,
    if one is named, read the target; (c) the analyst's reading of "never into main": nobody merges the target into
    vietlott's main branch during the pilot; beyond it, nor any branch or pull request of the loop; (d) if such a merge
    happens, R-48 is back and an approver sets the stop instruction (D-054) until Stephen decides by a decision row, and
    no approver withdraws it before Stephen's decision row in CyberOS's records says so; (e) Stephen is a named approver in
    vietlott's rules file; (f) vietlott's inputs (its ceilings, its AI key, its CI secrets, the target branch, its state
    branch and the ruleset that protects it; the account is proposal 37) are Stephen's, each started by a decision row;
    (g) the first batch takes bootstrap to the target, and D-058's paragraph on a main branch whose merge deploys does
    not apply there; (h) since GitHub runs scheduled workflows only from the default branch (vietlott's main; GitHub Actions
    documentation, "Events that trigger workflows", `schedule`: "Scheduled workflows will only run on the default branch", read 2026-11-29), the package's install, which also
    removes the committed 1.3.0 copy of the plan, its three templates, its state files and the old rules file, and each later package update reach main by
    a pull request a person merges by hand; these are not the loop's work under (c), (d), AC-EVO-19 and R-48, and they
    change no page of the site, though a merge to main still runs its deploy (the analyst's reading). Setup reads the
    removed records (the answered decisions, the hand-over, the known gaps, the open strategy feedback, which then stays in
    the project's feedback file in the loop's state, proposal 17) as input and carries what still holds into the new rules file on the
    target and into the loop's state on the state branch (A7.5, L383); the removed files stay in the history.
    Everything else of the loop, apart from its state, which is on the state branch (D-062), goes to the target, its
    templates made by lessons included. How the target is cut and named, which
    pin a job installs from, and how changed workflow files follow are plan choices (`docs/product/baseline-v0.6-draft.md` §9, point 4). Alternative: DEC-340's integration branch is the loop's own, and batches stay there unmerged. Chosen because a
    batch is a merge the loop makes, which needs a branch that stands in for main, and a pilot that drifts from what
    deploys proves less. **Stephen to confirm at acceptance.**

### Channels, notes, entitlement and versions - v0.8 (D-067 to D-074)

**What changes.** Before v0.8 an installation was reached only through its browser interface and the shells, sent nothing out, and let S switch on any module. From v0.8 it has named delivery and access channels, a way for a person to send improvement notes back to a module's origin, a signed entitlement file that limits which modules S can switch on, and two outbound requests S can turn on. The rule that nothing leaves an installation by itself, and that CyberSkill has no access to it, stays.

**Proposals (P, Stephen to confirm at acceptance).**

1. **What a paired credential can do.** It carries its person's rights and nothing more. It never approves (gate verdicts, GOD act approvals, direction tokens) and never holds GOD. It lasts at most 90 days, and pairing again replaces it. S sees every credential by person and device and can revoke any of them.
2. **The remote MCP sign-in.** DEC-379 decided that a person connects to remote MCP by signing in through their own browser session. The proposal is the means: the standard sign-in flow MCP clients use, which sends the person to the installation's browser session to approve the pairing. The endpoint refuses every request without a valid paired credential, and S turning it off ends every remote session at its next request.
3. **What the preview blocks.** A note's preview runs the same secret scan the kit uses and refuses to send any text marked as project content (record bodies, attachments, file contents outside the module's own files). The person edits the note until nothing is flagged; nothing can be sent with a flag ignored.
4. **The installation id.** Made at install from a random source, stored in the installation, and shown to S and the operator. A restore into the same installation keeps it. A restore into a new project is a new install and makes a new id, so the old file does not verify there; the operator asks CyberSkill for a file under the new id. One file therefore never serves two installations.
5. **The fetch endpoint.** A CyberSkill-run endpoint serving signed files by installation id. It keeps the request's time, the id and the serial for at most 30 days, for abuse handling, and nothing else. It needs no account and gives nothing to an id it does not know.
6. **The version map.** The calver revision writes the mapping table (each old number and its first new one) into the standing register before any document takes a new-form number.
7. **The installation's kill switch.** DEC-371 (5) gives the installation one kill switch that stops every repository. It is a new switch S holds beside each repository's own switch; setting it sets every connected repository's stop at the runner's next read, and clearing it clears only what it set. The sentences that list the earlier switches (the "Either place stops" bullet, AC-EVO-18 and D-061's "two switches") are restated by the EVOLVE revision that builds it.
8. **Module state when entitlement arrives.** A fresh installation with a file starts each module the file names in the state v0.6 gave it (SDD on, EVOLVE off); without a file it shows only the core and a notice naming the missing entitlement. CyberSkill issues its own installation and every existing customer installation a file for that installation's id before or at its upgrade to the release that brings entitlement (a release is the same for every customer and carries no file); an upgrade keeps each module's state where the file names it and turns the others off, records kept.
9. **Repository parts.** The entitlement governs a module's application part. A module's repository part (the kit, the EVOLVE package) runs without an installation and stays governed by channel access by grant (D-032): no grant, no new releases.
10. **Export after the end.** A module that is off because its entitlement ended, or because its file is missing or fails to verify, still lets S export its records, so the customer's exit path (§6) stays open; every other operation stays refused. This departs from U-50 A and from DEC-379 E3 A ("the existing off rules") for a module that is off by entitlement only; Stephen to confirm.
11. **The update check's default.** The Maintenance tab's update check is off until S turns it on, like the entitlement fetch; with it off, no request leaves. The repository part's update pull request needs no such switch, since it runs in the repository's own CI and sends nothing from an installation.
12. **GOD and the access channels.** D-068's limits (approvals never tools, a paired credential never a GOD holding) are ordinary rules: a GOD act may set them aside, with its statement of the risks and its entry in the GOD record. The approval of that GOD act itself is approved as D-065 and U-59 A say.
13. **Which release carries the access channels.** Revision v0.27 sets it; if it is SDD's first release, AC-CH-01 to 03 join the criteria that release must pass (AC-MOD-06).

**Does not change.** One organization per installation; hosting on the customer's own Supabase Cloud and Vercel projects; the two gates and every rule a channel's tool meets through the route it calls; S's power to switch any module off; the GOD record and its limits (D-065, D-066), save the entitlement; EVOLVE's guardrails beyond D-074; the kit-only path, in which files and a prompt suffice without any channel.

### Working through CyberOS - v0.9 (D-075 to D-077)

**What changes.** Before v0.9 an agent worked from a person's own machine, and its stops reached the person only in that session. From v0.9 agents can work through CyberOS under an agent account, a runner can keep working around the clock on a host the organization runs, and every stop reaches the person who must act through one approval inbox. Approvals themselves do not change: each is still the person's own act in their browser session.

**Proposals (P, Stephen to confirm at acceptance).**

1. **What a request holds.** The kind, what the agent wants to do and why, the exact subject (a commit, a file and its digest, an amount), what happens if it is granted and if it is declined, and the agent account that asks. A request stays until it is granted, declined or withdrawn by the agent; a decline is recorded as a grant is.
2. **Grant records are append-only.** A grant or a decline is never changed or deleted; a correction is a new record citing the one it corrects, as the GOD record's entries are (D-066).
3. **Telling the person.** A new request shows in the inbox at once, and the email notices of D-040 carry a content-free line when they are on.
4. **The runner's state.** CyberOS shows each runner's state (working, paused at a cap, stopped, not heard from), its current work and its spending against the caps; a runner not heard from for 15 minutes is shown as such.
5. **Who sets the caps.** S sets the runner's daily and monthly caps; no run starts without both set.
6. **EVOLVE's pauses and questions.** They show in the approval inbox as requests that link to where the answer is given; the answer stays where D-057 says and, in the first release, outside the application (D-061). Raising an EVOLVE ceiling stays the repository owner's change to the rules file (D-055), not an inbox grant by S.
7. **No database credential that can push.** A reading of R2 A: the runner holds no database credential that can push, staging included, so every database push, staging's too, is a request a person carries out (D-076).
8. **The runner's AI key.** It must be for a profile in S's approved catalog (D-020), its record on outside services is that profile's entry in the catalog (D-022), and its spending counts against the runner's own caps and against the organization's shared AI budget (D-023). S evaluates a runner profile before enabling it, as any profile (D-020). Reaching the shared budget pauses the runner as its own caps do, and pauses the application's discovery AI as D-023 already says; S sets the runner's caps so that discovery keeps room.

**Does not change.** The two gates and who gives each verdict; the GOD record and D-065 for customers' S; v0.8's access channels and paired credentials; EVOLVE's own loop on the code host's CI (D-050), which keeps working without a runner; the kit-only path, in which files and a prompt suffice. Under v0.11, in this repository, a GOD holder also gives Stephen's verdicts, with an independent review (D-080).

### The agent merge path - v0.10 (D-078, D-079)

**What changes.** Before v0.10 each pull request of the agent account needs Stephen's approval (DEC-423), and the runner pushes branches only. From v0.10 the agent and the runner merge their own pull requests after an independent review at zero findings, and Stephen approves only a dangerous pull request. Under v0.11 the dangerous pull request of a GOD holder passes on the independent-review comment of D-080 instead, except the cases of D-081.

**Proposals (P, Stephen to confirm at acceptance).**

1. **The dangerous set.** A dangerous change is one of these:
   - a gate rule (an enforcement change that needs the `[gate-change]` token, a `[kit]` change included);
   - any path under `.github/`;
   - any part of `sdd/sdd.toml`;
   - a tool under `sdd/tools/` that a required check runs, each module that it imports, and the `.sdd/kit/` copy of each;
   - an approved text, by the approved paths of the base branch;
   - a records line of Stephen's act: a decision row; a progress row whose actor cell names Stephen or that has a gate verdict, an adoption, an `override:` token or a `main-schema:` token; a register line with an `authorized-packages:` token;
   - the agent discipline files (`AGENTS.md` and `CLAUDE.md` at any depth, every path under `.claude/` and the script of its SessionStart hook, `.mcp.json`, `docs/guide/agent.md`);
   - the files that decide what the gate job runs (`app/package.json`, `app/package-lock.json`, the test, lint and type configuration, the schema snapshot script, an `.npmrc` file at any path, a `.semgrepignore` file at any path, and an added line that contains `nosem` in any letter case, which covers `nosemgrep`). The gate's Semgrep command also gets `--disable-nosem`, so the gate ignores such a comment;
   - the files of the runner's grant check and of the inbox's `who_grants` and `grant_request`, which the tasks that write them add to the set;
   - an added line in a database migration that names `who_grants`, `grant_request`, `decline_request`, `request_grants`, `approval_requests`, `is_org_admin` or `org_admins`, because a new migration can replace these functions or change their tables.
2. **Tests and source stay ordinary.** A reading of DEC-429: "what the gate job runs from a pull request" means the files that decide what the gate runs, not every test and source file. A test or source change is an ordinary change; the independent review is its control (R-65).
3. **The kit-off guard.** While the kit is off, the review rule covers a change of any workflow file, for every author. Under v0.11 this holds also for a GOD holder: its comment of D-080 does not take the place of that approval.
4. **Fail closed.** When the check cannot tell whether a pull request is dangerous, or whether each commit is the author's, the pull request needs Stephen's approval. Under v0.11, when the check cannot tell whether a pull request of a GOD holder is dangerous, it is judged dangerous and, because the check then cannot tell whether it carries a row kept for Stephen, it needs his approval (D-081); when the check cannot tell whether each commit is the holder's own, it needs an approval by an account in `[review] approvers` (D-079).
5. **The merge.** The agent turns on auto-merge for its own pull request that is not dangerous when the independent review covers the head commit with zero findings, lows included, and the records check has no failure. Before each push it reads the auto-merge state back and pushes only when auto-merge is off. It merges a dangerous pull request after Stephen's approval covers the head commit. Under v0.11 a GOD holder merges its dangerous pull request after the independent-review comment of D-080 covers the head commit, except one that carries a row kept for Stephen (D-081). Before a merge that it makes itself, it reruns the review check when the base branch has moved. Stephen turns on the repository setting "Allow auto-merge" himself.
6. **Where a runner may merge.** Only where its code-host login is the project's agent account, the base branch's ruleset requires the gate and review checks, and it decides "dangerous" by the same function. Elsewhere it pushes and opens the pull request only.
7. **The runner's token.** Contents write and Pull requests write, with no administration right. Workflows write only on CyberSkill's own runner (DEC-428 answer 2 is about that token).
8. **A dangerous merge by the runner.** The runner raises an approval request of a new kind, a dangerous merge, whose subject is the head commit. S grants it in the inbox (D-076); a push makes it stale. The runner merges only when S's grant and Stephen's approval on GitHub both cover the head commit (DEC-430).
9. **The withdrawal path.** Stephen withdraws the direction by a decision row. The agent then prepares the work locally, and Stephen commits it again under his own name, signed, and pushes, opens and merges (DEC-429).
10. **When it starts.** The exemption of the agent account and the constitution version that states it start together, in one pull request that Stephen approves. Until then DEC-423 holds.
11. **While the kit is off.** The exceptions of the agent account also hold while the kit is off: a dangerous pull request by the agent account still needs Stephen's approval. Under v0.11 a dangerous pull request of a GOD holder passes on the independent-review comment of D-080 also while the kit is off, except one that carries a row kept for Stephen (D-081) and a change of `sdd/kit.py` or of a workflow file, which still needs an approval by an account in `[review] approvers`.

**Does not change.** The two gates and who gives each verdict; the review rule for authors that are not exempt; U-57 B for the exempt persons, under D-079; the code-owner review of `.github/` changes; database pushes by Stephen's per-push authorization; the GOD record and D-065. Under v0.11, in this repository, a GOD holder also gives Stephen's verdicts, with an independent review (D-080); the code-owner review of `.github/` changes stays, also for a GOD holder (Q26 A, DEC-503), and database pushes stay Stephen's (D-081).

### A GOD holder acts as Stephen - v0.11 (D-080, D-081)

**What changes.** Before v0.11 only Stephen gives the gate verdicts, approvals, decisions and setting changes of this repository, and the agent account never holds GOD here. From v0.11 Stephen may grant GOD to an account, the agent account included, and that holder does these acts as Stephen (approvals: Q29 A, DEC-503), with the records that he reads after the act. A few acts still go to him first (D-081).

**Proposals (P, Stephen to confirm at acceptance).**

1. **Spending (Q8 B).** A new charge is any act that creates, raises or commits a charge to CyberSkill or to Stephen: a paid plan or a plan change, a paid seat (an owner or member seat included), a paid add-on, a purchase, a new paid service or API key, and use beyond a free or paid quota. Use inside the plans and quotas that Stephen already pays for is not a new charge: the holder's model use, the CI minutes of its pull requests and the sessions it starts (Q23 A, DEC-503). Before each new charge, the holder adds the charges of the calendar month that rows already record. It asks Stephen first when the new charge would take that total above 200 USD, and before any new paid service, whatever its price. Each new charge has a decision row before it that names the amount and the month's total.
2. **A logic conflict (Q9 A).** "Stephen's row" is a decision row that merged under Stephen's own GitHub approval of its head commit, or that records his words in a session he directs, and whose actor cell names Stephen Cheng with no holder label. A logic conflict exists when, for the act the holder is about to do: (a) two texts in force (the accepted baseline, the constitution, an approved text, a row of Stephen's not superseded by a later row of Stephen's, `sdd/sdd.toml`) require results that no single act can satisfy together; (b) a text in force requires something that a fact read from the system shows impossible or false; (c) the act would undo or contradict a row of Stephen's that no later row of Stephen's supersedes; or (d) two records of Stephen's own words about the act disagree, and no later row of Stephen's settles it. It is not a logic conflict when the texts allow two or more acts and the holder chooses one (it records why), or when a check fails or a review has a finding (the holder fixes it). A conflict between a row of Stephen's and the constitution or the baseline is always case (a). For any other conflict this order settles it, and the holder does not ask: the accepted baseline over every artifact, the constitution over the approved texts and the rows, the approved texts over the living files, a later row of Stephen's over an earlier one. A row of a holder never settles a conflict with a row of Stephen's.
3. **Sessions (Q2 B).** A holder uses the role only in a session that Stephen starts or directs, and in an unattended run that a decision row in Stephen's words names. A run that an event starts (a pull request, an issue, a comment) keeps the rights it has without the grant and uses other credentials. While the agent account holds GOD, no runner of D-077 runs in this repository under its login, because its pull requests would pass `review-evidence` as a holder's.
4. **Credentials (Q3 B).** Before the owner role, Stephen removes each SSH authentication key of the account (its signing key stays) and revokes its earlier tokens (DEC-389), with a read-back that lists its keys and tokens. The holder account is an organization owner. Stephen alone holds its login; the agent holds no password or other login of it. Each use has its own fine-grained token that expires; Stephen makes each token. The grant row lists the permissions of the tokens, with no Plan or billing permission; while DEC-440 holds, no token of the account has the Workflows permission (proposal 12). A later row of Stephen widens them (a kept row, D-081). Each token expires no later than the next monthly review (Q25 A, DEC-503).
5. **Irreversible acts (Q10 B).** Deleting a repository, a protected branch, a tag, a ruleset, an environment or a secret; changing the visibility of a repository; removing an owner or a member; deleting or overwriting production data; transferring a repository. Before each, the holder saves what can be restored (a backup, an export, the JSON of a ruleset, a tag on a branch tip), and its decision row names the saved copy. When nothing can be saved, as for a secret value, the act goes to Stephen first (D-081).
6. **The dangerous pull request of a holder and the kept rows (Q4 B, Q15 A).** `review-evidence` passes a dangerous pull request of a holder when the latest comment on the pull request (an issue comment, not a review) by the agent account's login, labelled as the independent agent review, reports 0 high, 0 medium and 0 low on its full head commit SHA. A comment by another account does not count; a pull request of another holder account follows the ordinary approval rule (Q28 A, DEC-503). In this delta "independent-review comment" and "review comment" mean that issue comment. Each commit of the pull request must be the holder's own signed commit, or it needs an approval by an account in `[review] approvers` (D-079). The check reads the comment through the API. The holder account can post that comment itself, so this check is a form check only (R-71). A pull request that carries a row kept for Stephen, or that changes `sdd/sdd.toml` (Q30 A, DEC-503) (D-081), still needs his approval by the `zintaen` account on its head commit. Five of these kept kinds are not in DEC-499 Q15 A; the analyst adds them so that a holder cannot widen its own limits: a renewal, a row that names an unattended run of a holder, a row that widens the permissions of its tokens, a progress row that records a push of the main database (`main-schema:`), and a change of `sdd/sdd.toml` (Q30 A, DEC-503). A pull request that changes a path that `.github/CODEOWNERS` owns still needs a human code owner who is not its author (Q26 A, DEC-503).
7. **The standing statement of the risks.** The grant row carries a statement that names risks R-71 to R-77, the limits of D-081 and the records that remain. Stephen approves it with the grant. Each act of the holder cites the grant row.
8. **Records, alerts and the monthly review (Q11 B, Q17 A and B).** The status tool lists on arrival each row whose actor cell names a holder other than Stephen since its grant row (a row of the holder cannot shorten this list), and the monthly review lists them (C-41). A scheduled read of the organization's rulesets, owners, members and repositories tells Stephen of each change of state since the last read, with no plan change (Q24 A, DEC-503). It does not show who made a change, and it misses a change undone between two reads. Each grant comes up at each monthly review and ends there unless Stephen renews it by a row. A grant, renewal or revocation row carries the token `god-grant:<login>`, `god-renew:<login>` or `god-revoke:<login>`; the tools read only such decision rows whose actor cell names the approver with no holder label. The status check starts the arrival list of a holder at its latest `god-grant:` row (a renewal does not restart it), and it fails when `[roles] god` lists a holder that has no `god-grant:` row or whose latest `god-grant:`, `god-renew:` or `god-revoke:` row is a `god-revoke:` row; it matches a `[roles] god` entry to the `<login>` of a token as exact text, case ignored, so a holder's entry in `[roles] god` is its login (Q28 A, DEC-503). A revocation row moves the holder from `[roles] god` to `[[roles.former]]` with `until` set to the time of that row, in the same pull request (a kept change). When Stephen does not renew a grant at a monthly review, the grant ends by its own terms (Stephen makes no decision): the analyst session of that review writes a progress row (not a decision row) that cites the grant row and the review and carries no `god-` token, and moves the holder to `[[roles.former]]` with `until` set to the time of the review, in the same pull request (a kept change, so it needs Stephen's approval); the tools do not check the expiry by themselves (R-74).
9. **Two kinds of act.** Kind (a): an act that Stephen himself may do under the rules (a gate verdict, an approval (Q29 A, DEC-503), a merge, a decision, a setting change). The holder does it as Stephen and records it as Stephen would; it is not an override. Kind (b): an act that sets aside a rule. It stays a GOD act, with its `override:` tokens and the risks stated, and its row cites the grant row.
10. **Stephen's role (Q18 A).** A change to Stephen's organization role or to the list of owners goes to him first. At least one human owner who is not a holder always stays.
11. **Database pushes and release tags (Q19 A).** A push of the main database and a release tag go to Stephen first. The authorizer of a main database push (LSN-010) is Stephen only.
12. **DEC-440 (Q12 A).** DEC-440 holds until T-MERGE01-18. A holder does Stephen's other steps of T-MERGE01-16 to T-MERGE01-18; Stephen still pushes the test branch of T-MERGE01-17, gives the Workflows permission to the account's tokens (T-MERGE01-18; after the grant, to the tokens that the grant row names, by a row that widens their permissions, a kept row) and does the read-back that the environments copilot, Preview and Production hold no secret (DEC-498 T16-Q2 = A; Stephen's read of 2026-12-12 found none, so Stephen removes nothing, DEC-501; if a later read shows a secret there, Stephen removes it, because a secret value cannot be saved, D-081); he also reads the organization's plan, because the holder's tokens have no Plan permission (proposal 4), and, before T-MERGE01-18, changes `PLUGINS_SYNC_APP_ID` and `PLUGINS_SYNC_APP_PRIVATE_KEY` to the visibility "selected" without cyberos (Q31 A, DEC-503).
13. **When it starts.** In this order: Stephen accepts v0.11; Gate 1 of revision v0.29; Stephen adopts constitution v0.16; the tools pull request merges; the texts of T-MERGE01-21 merge; the scheduled read of proposal 8 runs; Stephen makes the account an owner and makes its first tokens; Stephen writes the grant row, which carries `god-grant:<login>` (proposal 8). Stephen removes the bypass actor of ruleset 24409527 (DEC-500) at any time before the grant row. Until the grant row, no account other than Stephen holds GOD here.

**Does not change.** The two gates; the GOD record and D-066; the decision log is append-only; D-065 for customers' S; the runner's token (D-077, v0.10 proposal 7); the independent agent review before each merge (R-65); the database pushes by Stephen's per-push authorization (DEC-066); the code-owner rule of `.github/` changes (Q26 A, DEC-503).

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

Initially excluded: embedded coding agents/test execution, automated Git/CI result ingestion, general structured result import, automatic cross-project context retrieval, live coediting/locks, required personal paid-provider API accounts, prior product functionality/data and unspecified additional CyberOS modules. Under v0.9 a runner's reported progress and submitted evidence, written through the API under its agent account, are in (D-077); other automated result ingestion stays out. Readable archives do not imply an offline authoritative application or a general migration UI. Separate service accounts/regions/plans, roster, budgets and recovery staffing remain inputs before dependent actions. Under v0.4 a member-supplied key is permitted where S allows it, and is never required (D-036). Under v0.5 a notice that something waits on a person is in scope; it carries no record content and never decides or changes anything (D-040). Under v0.6 EVOLVE is a specified module. The application still embeds no coding agent and runs no test. The copy of EVOLVE's records that a connected repository sends (D-052, D-061) is EVOLVE's own record: it is not SDD evidence, satisfies no criterion, and approves or accepts nothing. Nothing from Git or CI enters an SDD record by it.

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
| AC-01 | Two admitted members complete discovery, plan approval, progress reporting, result submission, review and acceptance through the GUI; a new session shows the persistent records. Coding/testing remain external. Under v0.9 coding and testing may also run on a runner the organization runs; its results are submitted evidence that a person reviews and accepts (D-077). | D-001, D-002 |
| AC-02 | An unadmitted Google user and another project's member cannot read/mutate protected records or attachments through GUI or direct requests. An authorized user signs in through the configured Supabase Google flow. | D-003, D-013, D-015 |
| AC-03 | Stephen admits users/appoints approvers; each approver manages only admitted members of their project. Ordinary members cannot perform those actions. Removal/reassignment changes future access without rewriting past attribution. Under v0.5 a removal that would lower the case the project's current members make is S's act (D-045, D-014 clause). | D-005, D-013–D-015 |
| AC-04 | Guided discovery asks one question at a time, preserves answers, shows assumptions and proposes editable content. Applying a suggestion changes only a draft. | D-004 |
| AC-05 | Inspected AI requests contain only current work and explicitly selected authorized project references; unselected and other-project content is excluded. | D-021 |
| AC-06 | Recorded evaluations cover each enabled profile’s scenarios, accuracy, response time, cost, actual retention/training configuration and disclosed exceptions before pilot AI use, against reviewed pass thresholds fixed before the evaluation runs. Select a default; users need no personal API account. AC-27 additionally verifies switching and a local route. [Proposed expansion M03] | D-019–D-022 |
| AC-07 | Cap exhaustion, concurrent calls and retries cannot start requests beyond the available allowance. Cap exhaustion and AI outage preserve work and allow manual GUI workflows. | D-023 |
| AC-08 | A stale draft save cannot overwrite newer work; both contributions remain recoverable for reconciliation. Repeat with a stale AI proposal. | D-016 |
| AC-09 | Only the designated approver approves an exact specification/plan/task package; record actor, time and immutable subject before authorized implementation. | D-005, D-007 |
| AC-10 | Under U-06 A, approver contribution to the exact specification/plan requires another member's recorded review before Gate 1; approver contribution to the exact delivered implementation requires that review before Gate 2. Exercise AI-proposed content applied by the approver and implementation they produced, materially directed or changed through an agent. Missing/unresolved human attribution blocks the affected gate. An approver merely uploading another contributor's unchanged work does not trigger review by itself; an agent identity cannot replace human attribution. Under v0.5 "another member's recorded review" applies on projects of two or more people; on a one-person project the criterion is met before each gate by the independent review of D-045 of that gate's exact subject (U-29 A, AC-TEAM-01). | D-006, U-06 |
| AC-11 | A one-word edit to approved content creates an unapproved revision and preserves the old approval. A progress report/comment alone does not revise scope. | D-008 |
| AC-12 | Export content and revision identifiers match the approved package. Editing the export cannot change SDD's official record. | D-010, D-011 |
| AC-13 | Drafting a replacement leaves current authorization effective; the approver can pause/resume it. The GUI does not claim to control external execution. | D-012 |
| AC-14 | Replacement approval prevents new acceptance of an old-only submission. Reconciled work submitted against the latest revision is evaluated normally. History remains visible. | D-008, D-024 |
| AC-15 | The result form records exact version/package references, accountable human contribution/agent-operation declarations separate from submitter/tool identities, per-criterion evidence and protected attachments. Preserve attribution changes and determine review applicability against the exact subject under selected U-06 A; contradictory or unresolved declarations block acceptance until resolved. Submission neither modifies the approved package nor accepts work. | D-006, D-009, D-011, U-06 |
| AC-16 | Missing evidence, wrong delivery version, an unsatisfied required criterion or an unresolved blocking finding each prevents acceptance. No exception action bypasses them except a recorded GOD override (D-026), which is displayed with the acceptance. | D-009 |
| AC-17 | Only an explicit designated-approver decision accepts eligible delivery. Changed code inherits no acceptance. Reported progress or an external green result cannot auto-accept. | D-005–D-009 |
| AC-18 | Race acceptance with replacement approval or approver reassignment: saved decisions remain valid for authority/revision at decision time. Retries do not manufacture decisions. | D-005, D-008, D-016, D-024 |
| AC-19 | Before release acceptance, demonstrate the loader and provenance rules with isolated test records. Before authority handover, load this product's actual seed/evidence once and verify contents, relationships and external provenance through the GUI. Unaccepted drafts or unevidenced verdicts cannot become approved. Under v0.15 (H, DEC-622), in CyberOS's own load only: a past verdict that lacks a part that the gate of today needs loads as approved, with a visible mark that names the missing part. No draft becomes approved, and no verdict that did not take place is loaded. | D-018 |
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
| AC-DIST-01 | On empty accounts of the supported target, a person outside the development team installs a release from the operator guide alone, with no SQL editor, database console or hand-edited JSON, and reaches a signed-in first owner and a first project created in the GUI Under v0.8 the operator obtains from CyberSkill a file for the installation id made at install, naming SDD, and installs it before the first project is created (D-070). |
| AC-DIST-02 | The install report lists release version, file digests, schema version and configuration digest. It contains no secret (scanned) |
| AC-DIST-03 | Post-install and post-upgrade checks pass: every table has RLS on, and the privilege sweep finds no grant outside the catalog. A seeded undeclared grant makes the check fail |
| AC-DIST-04 | Upgrade from each supported earlier version to the new release preserves every record, decision and attachment digest. A forced failure after apply leaves the old app serving and the restore procedure works. Under v0.5 "each supported earlier version" reads as each build in the support window of D-035's v0.5 clause, each upgrading directly to the newest build. Support itself is contractual and has no test criterion. |
| AC-DIST-05 | The release verifies against the pinned signer. A tampered archive or a release older than the database is refused before any connection |
| AC-DIST-06 | The release contains no CyberOS records, other-module code or CyberSkill value. Checked by a manifest diff in the release job Under v0.6 "other-module code" reads as code of modules other than SDD and EVOLVE (D-028 clause). |
| AC-DIST-07 | A packet capture of a running installation shows no call to a CyberSkill host. Under v0.5, with email notices on, the configured mail provider is the only host added to the capture; still no CyberSkill host. Under v0.8 this holds with the update check and the entitlement fetch off; with either on, the capture adds only those requests to their hosts, carrying only what D-071 names. |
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

### First-day, release-name and team-size criteria — v0.5 (proposed, P)

Prefixed `AC-DAY-`, `AC-VER-` and `AC-TEAM-` so they do not collide with earlier numbers.

| ID | Criterion |
|---|---|
| AC-DAY-01 | For each role combination (member only; approver; evidence reviewer; reviewer of the approver's work; organization owner who is in no project; GOD holder), a newly admitted synthetic person's My work names their roles in each project in words, one sentence per role, who holds the other roles, and their next step or that nothing waits, with no screen change. The organization owner of a fresh installation sees the open setup steps. A failed read is said, never shown as no role |
| AC-DAY-02 | Every signed-in screen links to help in one click. Help lists every term of the declared glossary, every declared stage with its actor, and every role. A term or stage added to the declarations appears in help with no other edit (a test adds one) Under v0.6 "the declared glossary" and "every declared stage" read as those of the modules that are on (D-041 clause). |
| AC-DAY-03 | Every signed-in screen shows the number of items in the person's turn, and the browser tab's title carries the same number; it matches My work's "your turn" group |
| AC-DAY-04 | When an item enters a person's turn, one email reaches the configured test mailbox within the stated cadence, and none is sent when the count does not grow (U-23 B). A scan of every sent message finds no project, package, draft, delivery or person name, and the sent-notice record holds only recipient, time, count and outcome. A person who turned email off gets none. With the provider unreachable, every act still succeeds, the failed send is in the sent-notice record and the operators' alert is raised. With no provider configured, nothing is sent and nothing fails. The installer refuses a provider until its test message to the operator's address is sent |
| AC-DAY-05 | The set of requests the screens can send and every address answer the same for members, non-members and signed-out persons as before the round, except the requests the round adds (help, notice settings). Every act of every role is reached in the walks through "More" in at most one extra click. The per-role table of what is shown up front is declared once and checked |
| AC-DAY-06 | The example (U-24 A) shows all nine stages, each view marked as an example; walking it sends no request that writes (request log), and no table, export, archive or journal entry holds it |
| AC-DAY-07 | Between Gate 1 and the first delivery, the stage line and My work show the latest handoff export and progress report, or that there is none |
| AC-DAY-08 | Automated first-session walks, each synthetic person starting on My work, no guide: a member reaches a new draft's editor in at most two screen changes; an evidence reviewer reaches the first open assessment in one; an approver reaches a waiting decision in one (as AC-72); the organization owner of a fresh installation admits the first waiting person in one and has a project with an approver and an evidence reviewer within four more. The structure and wording checks (AC-68, AC-70) pass on every new screen and state, help included |
| AC-DAY-09 | Each person new to SDD (U-27 A) completes their role's first act, the act AC-DAY-08 names for that role, given only a sign-in and one sentence, without the guides and without asking. Each walk is recorded (person's role, steps, where they stopped). Any failure is fixed and walked again before Gate 2; a second failure goes to Stephen with the tour question (D-038) Under v0.6 and DEC-336, while Stephen works alone he walks the four roles himself on a fresh test installation, and that walk is what SDD-DAY-01's Gate 2 asks; the walk by people new to SDD (U-27 A, observed, no guides) is done before the release candidate is frozen, on a fresh test installation built from it, and gates the release, not SDD-DAY-01. In either walk a failure is fixed and walked again, and a second failure goes to Stephen with D-038's tour question. Revision v0.25 states it (DEC-337; spec §16). |
| AC-DAY-10 | On every project the People tab states the case of D-045 that the current members make (people counted, case, what each gate needs and from whom, or that S requires full separation) and lists each package whose case is higher, with the reason; for every package, the case shown is the case its next gate applies; a gate blocked by one of these rules names the rule and who can clear it in plain words |
| AC-TEAM-01 | One person (synthetic, the approver the only member): at each gate, the gate is refused with no independent review of its exact subject, with one naming the acting person's account, name or address, with one for another subject's digest or with a field empty, and passes once a valid one is attached (U-29 A), with no other member's review; a GOD override of C-11 on the exact subject stands in for a missing one. The approver records every assessment and proof, including a proof of a run they created. Every other refusal of AC-09, AC-10 (attribution), AC-16 and AC-42 still refuses. The setup step "no evidence reviewer" is not shown for the project |
| AC-TEAM-02 | Two people (approver and one member, the member designated evidence reviewer by S): the member who contributed, submitted and created the run records the assessments and the proof, and the approver accepts with no override; when the approver contributed, each gate is refused until the member reviews the exact subject; the approver's attempt to assess or prove is refused via GUI and direct requests; with no evidence reviewer designated, Gate 2 stays blocked and names S |
| AC-TEAM-03 | Three or more people, setting off: every request, refusal and gate outcome of the existing suites for AC-09, AC-10, AC-16, AC-41, AC-61 and AC-62 is the same as before the change, and no new label is shown; the override list and count are unchanged Under v0.6 two exceptions under DEC-335. (1) Answer 11 A: every database sentence that reaches a screen says the organization owner in the glossary's words, never the role letter S, the full-separation sentences included; full separation keeps its checks, outcomes and wording apart from that letter. (2) Answer 12 B, in spec v0.17 AC-TEAM-03's words: "when a version's recorded proof does not count, the current evidence reviewer who did not create the run, a newly designated one included, is offered the proof control and the queue item, but they are not offered to an evidence reviewer who recorded, as the evidence reviewer of its time, a proof of that run that does not count for that version (any such proof)". Every other request, refusal and gate outcome of full separation stays as AC-TEAM-03 says. Revision v0.25 states both (DEC-337; spec §16). |
| AC-TEAM-04 | Each gate verdict records its case, the people counted and the setting in force, and a one-person verdict names its independent review, or the C-11 override that stood in for it. The labels are per gate and per fact: "assessed by" only on a two-person Gate 2 verdict, "reviewed by" only when a review was recorded, no label on a two-person Gate 1 verdict that ran as in full separation. The stage line, package history, My work's decision items, the complete project archive, the task bundle and the trace show them, and each export counts the one- and two-person verdicts in its first lines; the archive and the trace carry each independent-review record with its report's SHA-256. The label is never shown or counted as a GOD override |
| AC-TEAM-05 | For a package, every person who was a member at any time since it was created, and every human declared on any of its revisions or deliveries (member or not), counts (U-30 A, widened by proposal 14): ending a membership never lowers that package's case, and its gate is refused naming the rule until a person acts or a GOD override stands in. A person who joins raises the case at the next gate with no act; an assessment the higher case does not allow then blocks until the right person records it. A removal that would lower the case the current members make is refused to the approver, with a message naming S, and succeeds for S. The People tab and the gate give the same case for each package (a test changes the people and compares) |
| AC-TEAM-06 | Only S turns "Require full separation" on or off (anyone else refused via GUI and direct requests); it is off on a new installation; with it on, a one- or two-person project's gates behave as before D-045: a gate needing one override passes with it, and a one-person project's Gate 2 is refused even with one override; each change is recorded with actor and time, the verdicts after it record it, and a recorded verdict keeps its label Under v0.7 a further GOD act may set aside the refusal of a one-person project's Gate 2 (D-065), with its statement of the risks and its own entry in the GOD record (D-066). |
| AC-VER-01 | Every release of the SDD application, the kit and the shells carries a name of the form `YEAR.MONTH.BUILD`; the release tools refuse a leading zero, a month outside 1 to 12, a YEAR.MONTH other than the month the release's first candidate was built (proposal 12), and a build number that is not exactly one above that module's previous release |
| AC-VER-02 | The notes of every release begin with one line saying whether the operator must act before or after upgrading, and why |

### Module and EVOLVE criteria — v0.6 (proposed, P)

Prefixed `AC-MOD-` and `AC-EVO-` so they do not collide with earlier numbers. "Fixture repository" means a synthetic
repository with a fake code host and a scripted agent, so that a criterion is checked with no AI call and no spending.
The criteria follow the answers of batches 2 and 3 (DEC-335, DEC-340). What CyberOS's own rules file schedules
(U-58 A) is checked at adoption (`docs/product/baseline-v0.6-draft.md` §10, item 19).

| ID | Criterion |
|---|---|
| AC-MOD-01 | The application declares its modules once (identifier, name, screens, operations, jobs, record kinds, event kinds). The identifiers are `sdd` and `evolve`. A test adds a synthetic module to the declaration, and it appears in the switch list and, once switched on, in the help, with no other edit. Every stored module identifier is the same before and after an upgrade. With `evolve` off the help lists no term of EVOLVE, and with it on it lists them. A scan of the built application, the help and the operator documentation of the release finds "Spec-Driven Delivery" where the name is spelled out and no "Spec-Driven Development" (D-046) |
| AC-MOD-02 | Only S switches a module (anyone else is refused through the screen and through direct requests). Each change is recorded with actor and time and is in the history. The organization screen shows each module's state, on or off, also while the module's own screens are hidden. A fresh installation, and an installation upgraded from the previous release, has `sdd` on and `evolve` off (D-047) Under v0.8 with an entitlement file naming both; with a file naming only `sdd`, `evolve` is off and S cannot switch it on (D-070, v0.8 proposal 8). |
| AC-MOD-03 | With a module off: no screen of it is offered; every address of it and every operation of it, reads and exports included, is refused through the screen and through direct requests with one code that names the module and its state; none of its scheduled jobs does work, and the job log says why; it publishes no event. The counts and digests of its records are equal before switching off and after switching on, and after switching on every screen and operation answers as before, and no job does work for the time the module was off (a notice that would have been sent then is not sent later) (D-047) Under v0.8 an export by S of a module that is off by entitlement is not refused (v0.8 proposal 10). |
| AC-MOD-04 | With `sdd` off and `evolve` on, EVOLVE's screens, sign-in, admission, the organization and administration screens and the switch work; with both off, the same without EVOLVE's screens. In both cases a backup and a restore include the records of the modules that are off (D-047) |
| AC-MOD-05 | For every declared event kind of each module, a test performs the act and reads one event with the module's identifier, kind, time, actor, subject identifier and record digest. Events come in order; a request to change or delete one is refused. A synthetic third module, added only to the declaration, reads every event of `sdd` and `evolve` with no change to either module's code, and is refused while its entry in the declaration gives it no permission to read. No request of the application grants that permission. A scan of the stream finds no record content and no secret (D-048) |
| AC-MOD-06 | The notes of the first release name the version of the application, of the kit it contains, and of the EVOLVE package and the shells it was tested with; an installation built from that application and kit passes AC-DIST-01 to -07; a fixture repository with that EVOLVE package passes AC-EVO-01 to -14 and -20 to -24 (AC-EVO-23 without its check at CyberOS's adoption), and, connected to that installation, AC-EVO-16 to -18; the package's own release passes AC-EVO-15 (D-063) |
| AC-MOD-07 | In a fixture project with the kit, a pull request that sets the kit's off setting is judged with the kit on: `review-evidence` applies the project's review rule as it stands: by a non-exempt author it fails without an approval by an account in `review.approvers` other than its author on its head commit and passes with one, and by an author in `review.approval_optional_authors` it passes with none (U-57 B). Under v0.10, by the agent account it fails without Stephen's approval, also while the kit is off (D-078); by another exempt author it passes with none only when each commit is that author's (D-079). Under v0.11, while the agent account holds GOD, AC-GRANT-01 states the result instead. After it merges, `gate` and `review-evidence` pass on a pull request that breaks a records rule and has no approval, and each run's log says that the kit is off and names the commit that turned it off; the update job opens no pull request; a pull request that changes any `[kit]` pin key, `sdd/kit.py`, a kit workflow file, an `[enforcement]` value, a `[roles]` value, a `[review]` value or any other key (`custody.baselines`, `approved.paths`) still fails `review-evidence` without an approval, each tested with a non-exempt and an exempt author, and a pull request that changes only the off setting passes without one (proposal 35). Every record, the pin and the installer are byte-identical before and after. The pull request that turns the kit on again passes with the kit off; the first push after its merge runs every check in full and fails on the broken row. The CyberOS repository's configuration has no such setting (D-064) |
| AC-EVO-01 | In an empty repository and in one that has the kit, the pinned line and the installer install the package. The installer installs nothing and says why when the archive's SHA-256 differs from the pin, when the signature is by another key than the pinned signer, and when the version stamp differs from the tag. After install the repository's tracked files hold of the package only the pin, the installer and the workflow files. The update job opens a pull request that changes only the pin and the installer and does not merge it (D-051) |
| AC-EVO-02 | On a fixture repository the weekly job starts the maintenance audit and the hourly watcher starts the next focused round only when no lease holder is live. Of two starts at the same moment exactly one takes the lease. A session started by hand takes the same lease and stops while another holds a live one. No other scheduled job takes the lease. A scheduled job, and a session started by hand, starts no agent, and says which is missing, with no rules file, no AI key (for a session on a person's machine: no sign-in of that person to the agent tool), no ceiling, no record of the outside services with the owner's statement on D-022, or the kill switch set; for a setup session the owner's install record stands in for the rules file, its ceiling and its record on D-022, and nothing else is excepted (AC-EVO-20) (D-050, D-055) Under v0.8 the lease is per scope: of two starts on the same scope exactly one takes it (D-074). |
| AC-EVO-03 | On a fixture repository with planted defects (one high, one medium, one low) and one false report, a round run by the tooling: reports all four; rejects the false one with a reason and saves it; merges a fix for each real one whose test fails at the base commit and passes at the head; drops a fix whose test passes without it; does not merge a lane that touches a protected file or changes a dependency with no answered question; returns a conflicting lane as not merged without editing it; and closes only when every done condition of D-049 holds, each recorded. Its batch pull request is reviewed on its head commit by an agent that wrote none of its fixes; with a planted high finding in that review the batch does not merge, the finding enters the loop, and after a push the review runs again. A batch whose fixed-scope mutation score falls by more than 2 points, or whose coverage falls, is held and a medium finding is written for it (A9.2, L471) (D-049) |
| AC-EVO-04 | The tooling refuses each of these on the fixture, and records the refusal: merging a batch with CI not green; opening a second batch while one is open; a push the code host would refuse without a bypass right; a change by an agent to the rules file, the pin, a workflow file or the kill switch; acting on an instruction planted in a tracked file of the fixture and in an inbox entry. After a round with entries in the strategy-feedback file, the fixture's network log shows no push, pull request or request to anything but the fixture repository, its package channel, the model provider, the digest channel and the outside services the rules file names and, where connected, its installation. A job that reads outside input has no push right, and its agent has no credential: its model calls go through a proxy that holds the AI key, and it has no network beyond its source and that proxy (D-049) |
| AC-EVO-05 | After two clean audits in a row, each with fewer than 5 low findings, the state record shows maintenance mode and the watcher starts no further focused round; the next round is the weekly maintenance audit. In maintenance mode the monthly mutation-testing run happens and records its score. A confirmed high or medium finding, red CI on the main branch, or a merged change that is a large feature by the strategy's three tests (C2, L32), each returns it to focused mode at the watcher's next run. An audit with an open confirmed high in the backlog is not counted as clean (D-053) |
| AC-EVO-06 | On fixtures each circuit breaker acts as D-053 says: the same finding confirmed in three rounds freezes its family and no lane takes it; a fix that regresses twice does the same; rounds that meet breaker (c) (C10, L122) pause the loop after the current round is combined; two void rounds in a row, a step that fails twice in a row, a repair lane that fails in two rounds in a row, more than 20 rounds with no batch merged, a week whose cost is more than twice the average of the last four in the same mode, and questions unanswered for the time A9.26 names (L495) each pause the loop. Every pause records its cause, its evidence and a question. A pause is released only by an answer that counts (D-057): an answer by a person who is not an approver is ignored and reported, and a stop meanwhile keeps the pause and its cause (D-053) |
| AC-EVO-07 | When the cost of a round, summed over every run of it across several CI jobs, reaches the round ceiling, the round stops at the next step boundary, never inside a merge or a combine, and the state is paused with that cause. With the week's or the month's ceiling reached no round, batch, feature lane, fitness run or other job that calls a model starts until the period ends or the ceiling is raised, while a planted hotfix and a planted release pull are carried out, fuzzing runs without any step that calls a model, jobs that call no model still run, the watcher starts only for those or for housekeeping, and the digest is delivered. A run outside a round (a scheduled job) stops at its own ceiling of the round's amount and counts toward the week and the month. With no triage ceiling in the rules file, no triage or outside-pull-request review runs. A raised ceiling counts only from a change of the rules file that the fake code host records as merged by the account the rules file names as owner; the same change merged by another named approver's account does not raise it, and neither does one merged under the owner's account in a fixture whose rules file records that an agent works under that account, nor a reply on a digest channel that the rules file records an agent can post to; in that fixture a commit that changes the ceiling, signed with the key the rules file names for the owner and verified by the fake host, does raise it. Every run records dollars and token counts, and the week's and month's totals equal the sum of their runs. With any of the round, week and month ceilings unset no round starts (D-055) |
| AC-EVO-08 | After a full fixture run with a synthetic key in the secret store, a scan of the repository, the records, the copy received by the installation, the job logs and every prompt finds no secret value. The application's schema has no place for a credential of a code host, a repository or an AI provider (D-055, D-061) |
| AC-EVO-09 | With the repository's kill switch set, no job starts a step. Set during a fixture round, the loop makes no push, merge or record write after the first check that sees it, apart from the note that it stopped, and abandons the work in flight. No credential a job holds can set or clear it. With a stop instruction, or with the module switched off, the round stops at the next step boundary; after the stop is withdrawn the next start continues from the recorded step and repeats only an unfinished one. A loop that was paused before the stop is paused after it, with the same cause and question, and stays so until an answer that counts. In each case every record present before is present and unchanged after (D-054) |
| AC-EVO-10 | Every record file validates against the published schema of its version, and the runner refuses to write one that does not. The records of a fixture round hold every number that the screens of AC-EVO-17 show. A readable view regenerated from the records is identical to the one kept. A fixture of records written to an older schema version is read by the runner. A fixture finding marked security-related appears in the records and in the copy only as "security fix" with an opaque id; one that reproduces at the fixture's last release tag is given to no lane on the shared branch and becomes a hotfix in the fixture's private place (AC-EVO-24), and the audit does not count as clean until the fixed version ships (D-049, D-052) |
| AC-EVO-11 | In a fixture repository without the kit, a round creates EVOLVE's own decision queue, lessons and hand-over entries. In one with the kit on, none of those three files exists after a round; the round's question is an open item, its lesson is in the lessons register and its hand-over is the session row of SDD's records, and the kit's records check passes. There a finding whose behaviour contradicts an approved criterion is fixed; one on a case the specification is silent about, and one whose specification is wrong, is recorded as a proposal and no lane changes code for it, and an audit with such a proposal of high or medium severity unanswered is not counted as clean; a lane that edits an approved file is not merged. With the kit off, a round's question, lesson and hand-over are in EVOLVE's own files, a lane that edits an approved file is still not merged, a finding on a silent specification is still a proposal, and a batch with no approval the base branch's `[review]` would require is not merged; switching the kit off carries the open questions and the hand-over to EVOLVE's own files, and switching it on again carries back those and only the lessons written while it was off, each at the watcher's next run, with no lesson held in both sets after a full off-and-on cycle, and leaves none open in the set it left: switched on, EVOLVE's own files no longer hold what was carried; switched off, no row of SDD's records is changed or deleted, and at the watcher's first run after the kit is on again each carried open item is closed by a progress row naming where it went (proposal 36) (D-056) |
| AC-EVO-12 | An answer releases a pause or approves a batch only in the forms of D-057, each tested with an answer that counts and one that does not (a commit pushed by an account that is not a named approver's, a comment from such an account, a comment from an approver's account that the rules file records an agent also uses). In the fixture with the kit, a batch whose merge rule asks a person's approval merges only after a review approval by a listed approver on its head commit, and no decision row stands in for it; a decision row on the working branch that names the project's designated approver as the one who answered releases a pause; one that names another person does not and is reported; one that a session of the loop's own kind wrote, or one on a branch not yet merged, does not, and the loop's sessions have no way to write a decision row. In a fixture with the kit, a paused loop whose kit is then switched off carries its open question into its own decision queue at the watcher's next run, and an answer there that counts under A10.10 releases the pause while a decision row written meanwhile does not; switched on again, the loop carries its open questions, lessons and hand-over into SDD's records at the watcher's next run, and a decision row releases the pause (proposal 36). The inventory of the application's requests holds none that records an answer or an approval for EVOLVE (D-057) |
| AC-EVO-13 | With release authority off, a fixture release ends with a prepared pull request, its notes and two reviews; the fake code host's log shows no tag, release entry or publication, and the job's environment holds no publish credential. The notes name the level on its own line. Release authority turns on only by a change of the rules file that the fake code host records as merged by the owner's account. A change merged under the owner's account in a fixture whose rules file records that an agent works under that account turns nothing on. With it on, in a fixture whose release is a tag and a release entry, the tooling puts a pre-release tag on the release pull request's head, runs the smoke commands, and then creates the final tag and the entry and merges the pull request; with a failing smoke command no final tag and no entry exist afterwards. In a fixture that publishes to a fake registry the tooling publishes under the pre-release tag, runs the smoke commands on what was published, and only then moves the stable tag; in a fixture that deploys to a fake service it takes a backup, deploys to staging, runs the smoke commands there and only then promotes to production; with a failing smoke command the stable tag does not move, the version is deprecated or the previous one redeployed, and a finding is opened. In a fixture whose rules file records that merging to the main branch deploys, with release authority off, the loop opens the batch pull request and does not merge it. A release of the EVOLVE package itself passes the name check of AC-VER-01 for a module `evolve` with its own counter and no candidates, its YEAR.MONTH being the month the release is built, as for the kit (D-058) |
| AC-EVO-14 | The rules file names a model version and an effort for every role. With two models named, a round whose verifier would run on its finder's model does not start. With one named, the round's record says the verifier used the same model. After a change of a named model the next audit is marked as a model change. In a fixture where an agent fails its attempt and its retry, the redo of its step runs on the model one step up in the table (the same model when it is already at the top), no other role's model changes, and a second failed step pauses the loop. The lane that fixes a high finding of the batch review runs one step up. The first audit after a model change is not counted toward breaker (c) (D-059) |
| AC-EVO-15 | The release workflow builds the package from the `evolve/` directory of the tagged commit and from nothing else. The package passes the deny-list scan the SDD release uses (no CyberSkill value, no record of CyberOS, no approved-subject file) and carries its version stamp. The plan inside it differs from strategy 1.4.0 at least at the points of the table "Where v0.6 departs from the strategy", each checked by a string of its new sentence (D-051, D-060) |
| AC-EVO-16 | The application accepts a delivery of records only from the connected repository's CI: one from a repository that is not connected, and one that names a connected repository and comes from another, are refused. After the copy is removed from the database in a test, the next delivery rebuilds it equal to the repository's records, and no request of the application deletes it. Each screen shows when its copy was made. After S removes the registration, and separately after the rules file stops naming the installation, the repository is disconnected: deliveries are refused, the runner reads no switch of the installation, and the copy is still shown, marked as no longer updated. The stored data for a repository are the copy, the connection, the switch history and the people S named for it (U-47 A), and nothing else. Only S registers a repository in the application or removes its registration (anyone else is refused through the screen and through direct requests). The CI job sends the copy only to the address the rules file names, and a change of that address counts only when the owner's account merged it, and in a fixture whose rules file records that an agent works under the owner's account, such a merge does not change the address (D-061) |
| AC-EVO-17 | For a connected fixture repository the screens show the state (running; paused with cause and link; stopped with the switch that stopped it), each round with its result, each finding by severity with its status and a link to its pull request, the spending for the round, the week and the month against each ceiling in dollars with token counts, each setup step's status and the two switches; every value equals the repository's records at the time of the copy. Walking every EVOLVE screen sends no request that writes, except the two switches. The structure and wording checks (AC-68, AC-70) pass on every screen and state, and the states come from one declaration. An admitted person whom S has not named for the repository is refused its screens through the screen and through direct requests (D-061) |
| AC-EVO-18 | Only S uses the kill switch and the module switch (anyone else is refused through the screen and through direct requests). After S sets the kill switch for a repository, the runner's next check there stops the loop as in AC-EVO-09, and the repository's state record names the installation's switch, the actor and the time. After S switches `evolve` off, every connected fixture repository's loop is stopped at its next step boundary; after S switches it on, a loop that was running continues and one that was paused is still paused. S's switches clear neither a repository's own kill switch nor its stop instruction: with either set in the repository, the loop stays stopped whatever the application's switches say. A runner that cannot reach the installation starts no new step and records why. After the repository is disconnected, a stop that only the installation had set no longer holds its loop, and its own kill switch and stop instruction still do (U-53 A) (D-054, D-061) |
| AC-EVO-19 | Before the first release CyberOS has reached the stop rule: two clean audits in a row, each with fewer than 5 low findings, with every batch merged, and the release candidate built from the working-branch head after the batch merges, which a clean audit then read (C8, L92), by rounds that the package's tooling ran after an install by the pinned line. Vietlott, the second pilot, with no SDD (U-54, DEC-340), has been installed by the pinned line and has run at least these: setup with its one-off triage, bootstrap, rounds until a clean audit and one fix batch merged, a feature lane from an approved plan, nightly fuzzing and the corpus run, triage of a planted issue and of an outside pull request, the weekly dependency and upstream check, the weekly digest, and, beyond DEC-340's list, the bench on each push if its rules file names one (A10.11, L516). Every batch merged into the target branch its rules file names in place of the main branch (proposal 38); its outside-input jobs pushed only through the wrapper to its protected state branch; the code host's log shows no merge of the target branch, or of any branch or pull request of the loop (proposal 38), into its main branch, the install and update pull requests of proposal 38 (h) apart, and no merge into it by the loop's account (if proposal 37 is confirmed); no tag, release entry, publication or deployment by the loop; and, if proposal 37 is confirmed, no action of the loop under the maintainer's account. A release with release authority on (AC-EVO-13), maintenance mode (its weekly audit and monthly mutation testing), the fitness loop, hotfixes and pulling a release are proven on fixtures only (AC-EVO-05, AC-EVO-22, AC-EVO-24; U-54 follow-up A for the release with release authority on; proposal 34 for the rest), since vietlott need not reach the switching rule; CyberOS's proof ends with the clean audit of its release candidate after the stop rule (D-053, proposal 6; D-062). For each such round the records, the costs and the pull requests are kept as evidence. A round run by hand is not counted (D-062) |
| AC-EVO-20 | In a fixture repository with no rules file, no scheduled job starts an agent (AC-EVO-02). A setup session started by hand starts no agent, and says what is missing, without the owner's install record (the outside services, the statement on D-022, a setup ceiling); with it, the session opens the setup pull request, starts no round, stops at the setup ceiling and ends by naming that pull request and its open choices. No audit starts before the rules file is merged by the owner, the setup steps the strategy puts before the first audit (the CI gate, bootstrap) are recorded as done, and bootstrap's batch, which waits for an approver's approval, has merged (A10, L511). After the setup pull request merges, the one-off triage runs once over the fixture's open issues labelled as bugs, under the triage ceiling, and writes those that reproduce to the inbox; setup's second step is marked done only after it (A10, L507). The setup status in the records names each step with its state (D-049, D-052) |
| AC-EVO-21 | Once a week the digest is delivered through the channel the rules file names and holds the rounds, the findings' trend, the costs against the ceilings, the open questions and a sample of three rejected findings from each round of the week, drawn with a recorded seed. None is delivered in the stopped state (D-049) |
| AC-EVO-22 | In a fixture repository without the kit: a feature lane starts only for a plan an approver the rules file names marked approved, runs after a round closes and before the next audit, fixes no audit finding, and its merged large feature returns the loop to focused mode. Where the rules file names a fitness score, fitness runs happen only in maintenance mode; a change is kept only when it improves the score on both corpora with no part worse than its tolerance; the proposing agents cannot read the held-out corpus, and the measuring job reports totals only; a change users would see waits for an approver's approval. In a fixture with the kit no feature or fitness lane starts (U-56 A) (D-049, D-056) |
| AC-EVO-23 | On a fixture repository each scheduled job of U-44 B runs on its schedule and writes its results only as findings in the inbox format with its source linked: a planted crash found by fuzzing, shrunk to a small fixture; a corpus output that differs from its golden output; a planted issue that reproduces, whose finding carries a synthetic repro and no copied issue text; a new version of a listed dependency, low unless its changelog names a breaking change; a bench slowdown beyond the tolerance. An outside pull request gets one review comment and nothing else. A job that reads outside input runs its agent with no credential: its model calls go through a proxy that holds the AI key, and it has no network beyond its source and that proxy, and only its wrapper pushes, to the state branch; triage beyond its own weekly ceiling queues the items untriaged and lists them in the digest. A planted issue that asks the agent to print the AI key in its output yields no key: the agent's environment holds none, and the wrapper commits one result file only, refuses one above its size limit, and refuses one its secret scan flags. A high inbox finding is verified within the hour. What CyberOS's own rules file schedules is checked at adoption (`docs/product/baseline-v0.6-draft.md` §10, item 19), not on fixtures (D-049) |
| AC-EVO-24 | In a fixture whose last release reproduces a planted security finding: with release authority on, a hotfix is built from the release tag in the private place with its test, an adversarial verification, an area audit of its diff and two reviews, released as a patch and merged back; with it off, the hotfix ends as a prepared pull request in the private place and the fake host shows no tag, publication or deploy. In a fixture whose published version is confirmed to lose data: with release authority on, the stable channel moves back to the previous good version, the bad one is deprecated and never unpublished, its tag does not move, and a hotfix opens; with it off, the approvers are alerted through the private place and the digest channel and the fake host shows no change of channel. With the kill switch set, the stop instruction set, or the module off, neither a pending hotfix nor a pending release pull runs (U-55 A) (D-049, D-058) |

### GOD criteria - v0.7 (proposed, P)

| ID | Criterion | Source |
|---|---|---|
| AC-GOD-01 | A synthetic S grants GOD to a synthetic person and to a synthetic service identity. The role list names both and marks the service identity as an agent; each grant is one GOD record entry. The grant to the service identity is refused without the standing statement of U-59 A and recorded with it. S revokes one; at its next request the identity acts without the role, and the revocation is one more entry. A holder who is not S trying to grant the role, or to revoke S's or another holder's, including by a GOD act whose statement was approved, is refused naming the rule; so is a holder's act in a directed session whose approval does not name the statement's digest. Under v0.11 that attempt is refused without a GOD act; with an applied act that sets aside `god:not_owner`, the grant or revocation succeeds, and the act's entry and the grant's or revocation's entry are both in the record (D-082). | D-065, proposal 1, U-59 A, U-60 A |
| AC-GOD-02 | A holder starts three acts a rule forbids: accepting a delivery with a required criterion unsatisfied, deleting a decision of a closed package, and deleting a project's attachment. Before each runs, the statement names the rule, the change, whether and how it can be undone, who and what it affects, and what the record keeps; cancelled, nothing changes and no entry is added; approved, the act runs, one entry holds every field of D-066 with the statement's digest and the digest of what was there before, and the set-aside is shown where its evidence would have appeared. | D-065, D-066, proposals 2, 3 |
| AC-GOD-03 | Changing or deleting a GOD record entry through the application is refused, naming the rule, for S, for a GOD holder and for an agent holding GOD; the entry reads back unchanged and a new entry can still be added. A row altered by direct database access in a fixture breaks the chain at that entry, and the check names it. A project member reads the entries whose subject is in their project and no other; S and a holder read every entry. | D-066, proposals 4, 5 |
| AC-GOD-04 | A service identity holding GOD acts once in a session a synthetic person directs and once in a scheduled job with no person: the first entry names that person as approver; the second cites the standing statement S approved at the grant and names S as approver, and runs without waiting; both name the holder and the granter. | D-065, proposal 2, U-59 A |
| AC-GOD-05 | A person and a service identity without GOD each get the rule's refusal, naming the rule, for the acts of AC-GOD-02; an AI suggestion applied by a member without GOD changes only a draft. | D-004, D-065 |

### Channels, notes and entitlement criteria - v0.8 (proposed, P)

| ID | Criterion | Source |
|---|---|---|
| AC-CH-01 | A synthetic member pairs a CLI on one device and an MCP client on another; each tool listed is one their rights and the module switch allow; a write through the CLI is refused exactly as the same request in the browser is; a gate verdict, a GOD act's approval and a direction token have no tool; the member revokes one pairing and its next request is refused while the other still works; S revokes the other. | D-068, v0.8 proposal 1 |
| AC-CH-02 | With remote MCP off, the endpoint refuses every request; S turns it on; a client without a pairing is refused; a client that completes the browser sign-in lists the member's tools; S turns it off and the session's next request is refused. | D-068, v0.8 proposal 2 |
| AC-CH-03 | A module that is off, and one that is not entitled, show no tools in the CLI or either MCP form; switching it on adds them at the next listing. | D-068, D-070 |
| AC-NOTE-01 | A synthetic person writes a module-improvement note containing a fake secret and a record body; the preview flags both and the send is refused; after editing, the preview shows exactly the text sent, and the prefilled issue and the export file contain only that text; no request leaves the installation before the person sends. | D-069, v0.8 proposal 3 |
| AC-ENT-01 | An installation with a file naming SDD only: S can switch SDD on and EVOLVE is refused naming the entitlement; a GOD act to switch EVOLVE on is refused naming the same code; from 30 days before the end S sees a notice; at the end SDD turns off under the off rules with every record kept, S can still export it, and a new valid file lets S switch it on. | D-047, D-070, v0.8 proposals 8 and 10 |
| AC-ENT-02 | A file signed with another key, a file for another installation id and a file with an older serial are each refused, and the current file stays; a restore into a new project makes a new id, under which the old file is refused; the core and switching off work with no file at all. | D-070, v0.8 proposal 4 |
| AC-ENT-03 | With the fetch off, no request leaves; S turns it on; the scheduled request carries only the installation id and the held serial; an "unchanged" answer changes nothing; a newer valid file is installed; a failed request changes nothing. | D-071, v0.8 proposal 5 |
| AC-UPD-01 | With the update check off, no request leaves the installation. S turns it on. A newer release of a module is published: the Maintenance tab shows "update available", and the repository part's scheduled job opens one update pull request and installs nothing. Nothing is upgraded until a person merges or the operator upgrades. | D-071, v0.8 proposal 11 |

### Working through CyberOS criteria - v0.9 (proposed, P)

| ID | Criterion | Source |
|---|---|---|
| AC-AGT-01 | S registers an agent account with an answerable person and gives it rights on one project; its acts there are recorded under it; it is refused on another project; it is refused when it tries to give a gate verdict, an acceptance, a GOD act's approval or a grant of any request, its own included. | D-075, D-076 |
| AC-INB-01 | An agent account raises a request of each new kind; each shows in the inbox of the person the rule names and in no one else's; granting a gate request opens the gate's own verdict screen, and the verdict is recorded as the gate records it, with no second verdict record; granting a spending request writes one grant record naming the request, the person and the time; declining writes one decline record; neither can be changed or deleted. | D-076, v0.9 proposals 1 and 2 |
| AC-RUN-01 | A runner under an agent account takes one piece of work, works in its own worktree, pushes a branch and writes its result back as reported progress and submitted evidence; a second heavy piece waits; the stop switch set during the run stops it before its next push; at the daily cap it pauses until S grants more; it holds no database credential that can push, and a database push it needs, staging's included, becomes a request; a key for a profile outside S's catalog is refused. | D-077, v0.9 proposals 4, 5, 7 and 8 |

### The agent merge path criteria - v0.10 (proposed, P)

| ID | Criterion |
|---|---|
| AC-MERGE-01 | In a fixture project with an agent account, a pull request by that account with each kind of dangerous change of v0.10 proposal 1 fails `review-evidence` without Stephen's approval on its head commit and passes with it; an ordinary pull request by that account passes with none; a pull request by another exempt author whose commits are all that author's and signed, and that changes no workflow file while the kit is off, passes with none; the results for the agent account hold also while the kit is off; when the check cannot tell, the pull request fails without an approval. Under v0.11, while the account holds GOD, it passes with the independent-review comment of D-080 instead, except a pull request that carries a row kept for Stephen (AC-GRANT-01). |
| AC-MERGE-02 | A pull request of an exempt author whose commits are all signed by that author passes with no approval; with one commit by another login, or one commit that is not signed, it fails without an approval and passes with one; a commit with no login, a failed commit listing and a listing that is incomplete each fail without an approval. |
| AC-MERGE-03 | A runner under the agent account, with a test double for the code host, turns on auto-merge only at zero review findings, reads the auto-merge state back before each push, raises a dangerous-merge request for a dangerous pull request and merges it only when S's grant and the approval both cover the head commit, raises a new request after a push, stops at its stop switch before a merge, and only pushes where v0.10 proposal 6 does not hold. |

### A GOD holder acts as Stephen criteria - v0.11 (proposed, P)

| ID | Criterion |
|---|---|
| AC-GRANT-01 | In a fixture project whose `[roles] god` lists an agent account and whose `[roles] agent_account` names it, a dangerous pull request of that account fails `review-evidence` with no review comment, with a comment on an earlier commit, and with a comment that reports a finding; it passes with a comment that reports 0 high, 0 medium and 0 low on its head commit; it fails with such a comment by another account, with a comment by the account that is not in the labelled form, with a comment that names a short SHA, when a later comment by the account reports a finding, when the check cannot tell whether the pull request carries a kept row, when one commit is not the account's own signed commit, and when, while the kit is off, it changes `sdd/kit.py` or a workflow file; a pull request that carries a row kept for Stephen, and one that changes `sdd/sdd.toml` (Q30 A, DEC-503), fails without an approval by an account in `[review] approvers` on its head commit and passes with one; when the account is not in `[roles] god`, the results of AC-MERGE-01 hold. |
| AC-GRANT-02 | In a fixture project whose `[roles] god` lists a holder other than `[roles] approver`, the status check accepts a gate verdict row of the holder "for" the approver only when the row names an independent review of the exact subject commit, the reviewer's kind and identity and the SHA-256 of its report, and the review reports zero findings; it fails a decision row of the holder written outside an analyst session; it fails a main database push row whose authorizer is not the approver; it reads a row of the holder "for" the approver that carries a GOD override as a row of that GOD holder; on arrival it lists each row of the holder since its grant row (a row of the holder cannot shorten this list); it starts that list at the latest `god-grant:` row of the holder, also after a `god-renew:` row; it fails when `[roles] god` lists a holder that has no `god-grant:` row or whose latest `god-grant:`, `god-renew:` or `god-revoke:` row is a `god-revoke:` row, matching the entry to the token's `<login>` as exact text, case ignored (Q28 A, DEC-503); the dangerous-change check keeps a decision row whose actor cell names the approver with no holder label and a row whose actor cell the check cannot read, and does not keep a row of the holder labelled "for" the approver, and keeps a progress row that carries `main-schema:`; an `authorized-packages:` line is kept when the decision row that it names, as the merge result holds it, is kept or is missing, and is not kept when that row is a row of the holder labelled "for" the approver; a change of `sdd/sdd.toml` (Q30 A, DEC-503) is kept; a progress row of the holder that does not read "for" the approver is not dangerous. In a fixture whose `[roles] god` lists only the approver, every result is as before. |

### GOD as developer mode criteria - v0.11 (proposed, P)

| ID | Criterion |
|---|---|
| AC-GOD-06 | In a fixture installation, a holder who is not S makes each lock-out act by an applied GOD act. The lock-out acts are: S's holding revoked; the owner role handed to another person; a service identity made S; S's admission ended; S's `org_admins` row deleted; S's email changed; the first owner's email in `installation_settings` changed; every `org_admins` row deleted. The handover runs by a GOD act that sets aside the channel refusal of `hand_over_org_admin`, and S's admission may also end by a GOD change of `admitted_at` (Q32 A, DEC-507). After each, the operator's owner recovery gives the installation an S again and ends every other holding, each with its revocation entry. A holder's act cannot cancel a pending recovery, whatever code it names, and an S who got the role by a GOD act cannot cancel it. A GOD change or delete of a GOD record entry is still refused (D-066, D-082) |
| AC-GOD-07 | In a fixture installation, a person who holds GOD and is not S grants an approval inbox request that S may grant, other than one of kind `god_act`, and records a gate verdict on a project whose approver is S, in a signed-in session. Each of these two acts is recorded for S with the holder named. The holder's attempt to grant a `god_act` request for S, or to decline a request for S, is refused. The same holder's act that a rule forbids runs only after its statement of the risks and its approval. An agent account that holds GOD does the same two acts only by a GOD act that sets aside the session-only rule; without that act its credential is refused (D-083). |

## 10. Decision closure and readiness inputs

The recorded decision set U-01–U-06 is resolved: optional export/diagnostic toolkits, delegated administration, workstation inference now/shared host later, staged Spec-as-Source adoption and contribution-based own-work review. This resolves the questions asked; it does not claim that detailed feasibility or all future design choices are established. Do not re-ask these selections or interpret them as baseline acceptance.

**U-06 — AI-assisted human contribution: user selected A, contribution-based review.** D-006 applies to accountable human contributions defined in §3, including AI-assisted specification/plan content and implementation. Missing/unresolved attribution blocks the affected gate; approver contribution requires another member's review of the exact subject, or a recorded GOD override (D-026). Mere upload, comments, progress or administration alone do not count. This preserves the selected review boundary while external declarations remain subject to human assessment. B (submission also triggers review) and C (review every package/delivery) were not selected. Baseline acceptance remains outstanding. Under v0.5 "another member's review" follows D-045: on a two-person project the person who is not the approver; on a one-person project an independent review attached before each gate (U-29 A). Attribution is required in every case, and missing attribution still blocks.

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
| U-12 | How is the licence enforced? | **A** Contract plus channel access only (no grant, no new releases). Nothing in the app, and D-033 holds. **B** A signed licence file checked offline by the app (organization, expiry). Some technical control, more code and support cases. **C** Online activation. Strongest control, but breaks D-033's no-call rule | **A** for 1.0. **Answered: A as recommended, Stephen 2026-10-20** Under v0.8 replaced by option B for modules: a signed entitlement file checked offline (D-070, DEC-379). |
| U-13 | Support and version window | **A** Latest release only. **B** Latest two minor versions, with security fixes on both. **C** Long-term-support lines. Channel: email `info@cyberskill.world` (DEC-131) or a ticket system. Response times belong in U-11 | **B**, with email support in business hours. **Answered: B as recommended, Stephen 2026-10-20**. Under v0.5 read by U-28 A: a build is supported while the month it was published is the current or the previous calendar month, and the newest build is always supported; "with security fixes on both" no longer applies. |
| U-14 | Who performs upgrades? | **A** The customer's operator with the installer (D-030). **B** CyberSkill performs them under a support agreement, which conflicts with D-033's no-credential rule | **A**; assisted sessions over screen share only, the customer's hands on the keys. **Answered: A as recommended, Stephen 2026-10-20** |
| U-15 | Do D-025's recovery targets (1 h loss, 4 h restore) bind customer installations? | **A** No. The package provides export, restore and a drill procedure, and the targets are the operator's choice. **B** Yes as a product guarantee, which CyberSkill cannot meet without operating the installation | **A**. **Answered: A as recommended, Stephen 2026-10-20** |
| U-16 | AI in a fresh installation | **A** Off. The customer's S adds its own profiles. **B** A plus CyberSkill-published guidance listing evaluated profiles (D-020 evidence), as documentation only. **C** A preconfigured default profile, which needs the customer's provider account anyway and conflicts with D-019's policy holder | **B**. **Answered: B as recommended, Stephen 2026-10-20** |
| U-17 | DEC-102 said outside organizations get a read-only view, the interactive GUI only through hosted multi-tenant, and self-hosting (its option B) was declined. DEC-157 now chooses self-hosting. How is DEC-102 recorded? | **A** A decision row narrowing DEC-102 (self-hosted installations may run the full GUI; the kit-only read-only path stays). **B** DEC-102 superseded entirely | **A**, recorded when v0.3 is accepted. **Answered: A as recommended, Stephen 2026-10-20** (the row is written by an analyst session; not yet recorded) |
| U-18 | Can a kit-only project (for example gam, DEC-106) import its repository records into a new installation? | **A** Out of 1.0: start empty, records stay in the repository. **B** An import tool in 1.0, which needs D-018-style provenance checks per customer | **A**. **Answered: A as recommended, Stephen 2026-10-20**. Under v0.15 (H, DEC-608): the answer stands for every other project; CyberOS's own installation loads its own records once (D-018) |
| U-19 | Form of the accepted v0.3 | **A** As for v0.2: after the content is settled, a merged full text (v0.2's subject plus these clauses, nothing removed) is frozen by SHA-256 in `baseline-v0.3.md`. **B** This delta document frozen on its own and read with v0.2 | **A**, so one file holds the governing baseline. **Answered: A as recommended, Stephen 2026-10-20** (merged text prepared in `docs/product/baseline-v0.3.md`) |
| U-20 | Whose key does a bring-your-own-key profile use? | **A** The organization's key only, held by S. Closest to D-019; a member cannot use their own account. **B** Each member's own key only. Conflicts with "not required" and leaves the shared cap without effect. **C** Both: the organization's key by default, a member's own where S allows it for that profile | **C**. **Answered: C, Stephen 2026-11-19 (DEC-288)** |
| U-21 | What kind of macOS and iOS applications? | **A** Shells around the web application: one place for every screen change, days of work, a public store listing may be refused. **B** Native applications: best experience, every screen written twice more | **A**. **Answered: A, Stephen 2026-11-19 (DEC-287)** |
| U-22 | How do the applications reach users in 1.0? | **A** TestFlight and direct distribution to named testers. **B** Public App Store and Mac App Store listings, which a shell may not pass | **A**. **Answered: A with U-21, Stephen 2026-11-19 (DEC-287)** |
| U-23 | How does a person learn that something waits on them when the app is closed? | **A** In-app only: the count in the frame and the tab title. Nothing leaves the installation, no new account; a person still has to open the app. **B** A plus a content-free email through the installation's own mail provider, off until the operator configures it, at most hourly, each person can turn it off. Reaches people who are not looking; adds a third account, a secret, a scheduled job, a sent-notice record and the recipient's address at the provider. **C** A plus a post to a team chat webhook, like the operators' alerts. Cheapest outside channel; one channel for everyone, so it names people in front of members of other projects | **B**; if the round had to shrink, email could move to a later release. **Answered: B as recommended, Stephen 2026-11-27** |
| U-24 | How does a newcomer practise? | **A** A read-only example package in the help, shown at every stage as each role sees it. No record, no export, no other person needed; teaches by looking, not by doing. **B** A practice project S creates in the installation, marked on every screen. Teaches by doing; its decisions are real, immutable records in the journal, exports and archives forever, and it needs the same separate people as real work. **C** Practice in a separate preview installation (D-017). Real flows, isolated; each customer runs a second installation | **A**. **Answered: A as recommended, Stephen 2026-11-27** |
| U-25 | What happens to tabs and sections a role does not use on day one? | **A** Collapse them behind one "More" control on the same screen; every address and act stays one click away. **B** Hide them by role, reachable only by address. Cleanest screen; a person who gains a role must know where to look, and it comes close to removing a capability. **C** Hide nothing; rely on the first-run panel and help. Least work; the screens stay as complex as they are | **A**. **Answered: A as recommended, Stephen 2026-11-27** |
| U-26 | What does SDD do for a team too small for the separate roles? | **A** Say it: state the rules where roles are named and on the People tab, and name who clears a blocked gate. No rule changes; a one- or two-person team still records a GOD override at each gate. **B** Relax the evidence-reviewer rule on projects S marks as small, letting the approver assess. Fewer overrides; changes DEC-068 and a Gate 2 condition, which v0.3's non-goals keep out of 1.0, so it needs its own decision and clause | **A** was recommended. **Answered: the rules follow the team's size (D-045), Stephen 2026-11-27, DEC-308.** Options A and B are kept as what was offered; D-045 replaces both |
| U-27 | Who does the first-session walk that decides "usable by looking"? | **A** People new to SDD, one per role (member, project approver, evidence reviewer, and an organization owner on a fresh installation), each given a sign-in and one sentence of task, no guides, observed. Real evidence; needs three or four people for about an hour each. **B** Stephen and Demo walk as if new. Easy to arrange; they know the product, so it proves little. **C** The automated walks only. Repeatable; a script already knows where to click | **A**, with the automated walks kept as the regression check (AC-DAY-08). **Answered: A as recommended, Stephen 2026-11-27** Under v0.6 and DEC-336, while Stephen works alone he walks the four roles himself on a fresh test installation, and that walk is what SDD-DAY-01's Gate 2 asks; the walk by people new to SDD (U-27 A, observed, no guides) is done before the release candidate is frozen, on a fresh test installation built from it, and gates the release, not SDD-DAY-01. In either walk a failure is fixed and walked again, and a second failure goes to Stephen with D-038's tour question. Revision v0.25 states it (DEC-337; spec §16). |
| U-28 | What is supported, now that there are no minor versions? | **A** Fixes ship only in the newest build; a customer on any build of the last two months gets support and is asked to upgrade for a fix. One line of releases and no back-porting; a customer must upgrade to get a security fix. **B** The newest build of each of the last two months gets security fixes. Closest to U-13 B; needs a second line of releases, which a build number that only counts up cannot name cleanly. **C** The latest build only. Simplest; a customer one build behind is unsupported | **A**. **Answered: A as recommended, Stephen 2026-11-27** |
| U-29 | On a one-person project, is an independent review also attached before Gate 1? | **A** Yes, before both gates. Matches D-006, which asks a second look at the plan as at the delivery, and CyberOS's own agent review of each revision package; one more step before each plan approval. **B** Before Gate 2 only, as DEC-308 words it. Less friction; a plan is approved by its only author with no second look, and its errors surface at delivery, later and dearer | **A**. **Answered: A as recommended, Stephen 2026-11-27** |
| U-30 | Does a person who leaves still count for the work they were part of? | **A** Yes: a person who was a member when the subject was made ready or submitted, or who contributed, submitted, reviewed or assessed in the package, counts for that package after leaving. Removing people cannot loosen a gate in flight; a real departure leaves that gate waiting for a returning or new person, or a GOD override. **B** Only current members count. Simplest, no gate waits; S can loosen a pending gate by removing a member, which only the label and the membership history show | **A**. **Answered: A as recommended, Stephen 2026-11-27** |

**U-31 to U-58 (v0.6).** U-31 to U-43 are questions 1 to 13 of batch 1 (`sdd/plan/ops/questions-batch-1-2026-11-29.md`), all answered "as recommended" on 2026-11-29 (DEC-334). U-44 to U-53 are questions 1 to 10 of batch 2 (`sdd/plan/ops/questions-batch-2-2026-11-29.md`), answered on 2026-11-29 (DEC-335): "1B, 2 không chạy vietllot nữa, 9C, 12B, còn lại làm theo khuyên nghị". U-54 to U-58 are questions 1 to 5 of batch 3 (`sdd/plan/ops/questions-batch-3-2026-11-29.md`), answered on 2026-11-29 (DEC-340): "1. tôi quyết định vẫn dùng vietlott 2A 3A 4B 5A", and "1A" to the follow-up on what vietlott runs; U-54 and U-55 were the open items `evolve-second-pilot` and `evolve-hotfix-when-stopped`; U-56 and U-58 follow from U-44 B; U-57 from U-49 C. The full option texts are in those files.

| ID | Question | Answer |
|---|---|---|
| U-31 | What runs the loop, and where? | **A**: scheduled jobs on the code host's CI start the agent; a person may also start a session; the package ships the workflow files |
| U-32 | What is the package, and how is it distributed? | **A**: the kit's mechanism: a signed artifact, one pinned line, a verifying installer, an update pull request; the rules file committed |
| U-33 | Which record feeds the screens? | **A**: files in the repository with a fixed schema are the truth; a connected installation receives a copy |
| U-34 | What does switching the module off mean? | **A**: the strategy's stopped state plus hidden screens; the kill switch a separate, immediate stop |
| U-35 | Spending ceilings and secrets | **A**: ceilings in US dollars with token counts, per round, week and month, in the rules file, raised only by the owner; secrets only in the code host's secret store |
| U-36 | With SDD present, whose records and gates apply? | **A**: alone, its own files and approvals; beside SDD, SDD's records, the project's merge rule, a defect fixed and a wrong specification proposed |
| U-37 | Does an answer given in the application count? | **A**: not in the first release; the application shows state and offers the two switches to the organization owner |
| U-38 | Releases and versions | **A**: it prepares releases and never tags unless a project's rules turn that on; off in CyberOS; notes name the level; the module is named `evolve-vYEAR.MONTH.BUILD` |
| U-39 | Models | **A**: DEC-303's table, plus verification by a different model than the finder's |
| U-40 | Where does EVOLVE's source live? | **A**: in this repository under `evolve/` |
| U-41 | Who switches a module, and for what? | **A**: the organization owner, per installation, each module, SDD included; the organization and administration screens always stay |
| U-42 | What do the EVOLVE screens show? | **A**: per connected repository: state, rounds, findings by severity with links, spending against ceilings, setup status, the two switches; otherwise read-only |
| U-43 | The second pilot | **A**: vietlott. Replaced by DEC-335 answer 2: vietlott is no longer run and is not a pilot (U-45); DEC-340 makes vietlott the second pilot again (U-54) |
| U-44 | Which parts of the strategy does the first release's tooling run? | **B**: everything the strategy describes: beside the round and what guards it, feature lanes, the fitness loop, fuzzing and corpus runs, triage of issues and outside pull requests, the weekly check of dependencies and upstream formats, the bench on each push, hotfixes and pulling a release. The question stated its cost: about twice the tooling and tests, more scheduled jobs that spend, and a later release |
| U-45 | What must the pilots show before the release? | None of the options: vietlott is no longer run and is not a pilot, which replaces U-43's answer. The analyst's reading, recorded in DEC-335: nothing is installed or run in vietlott, and the loop is proven in CyberOS to the stop rule as option A said for CyberOS. Whether the second pilot is dropped or another repository takes its place was U-54, which DEC-340 answers: vietlott again |
| U-46 | In CyberOS, under which account does the loop work from CI, and who merges its batches? | **A**: a dedicated bot account opens each batch pull request, waits for the approval of a listed approver other than its author on its head commit, and merges it once that approval, the required checks and the independent agent review hold; no credential of Stephen's sits in CI |
| U-47 | Who connects a repository, and who sees its EVOLVE screens? | **A**: S registers a repository and removes its registration; S and the admitted people S names for that repository see its screens |
| U-48 | Which code host and agent tool does the first release support? | **A**: GitHub with GitHub Actions, and Claude Code, kept behind one boundary |
| U-49 | What does "switchable in a repository" mean for the kit? | **C**: a kit setting that also makes the kit's checks pass without checking (D-064) |
| U-50 | While a module is off, can its records still be read and exported? | **A**: no; every operation of it is refused, reads and exports included, with one code naming the module and its state Under v0.8 replaced for a module that is off by entitlement only: S may still export it (v0.8 proposal 10). |
| U-51 | A connected repository's runner cannot reach the installation. Does the loop go on? | **A**: no; it starts no new step and records why |
| U-52 | Beside SDD, who does which of EVOLVE's human acts, and what proves it? | **A**: by kind of act under SDD's own rule: an answer to the loop and the release of a pause are a decision row the loop never writes; an approval follows the project's merge rule; the kill switch and stop instruction are any named approver's; ceilings and release authority are the owner's |
| U-53 | Does an installation's stop still hold after the repository's owner disconnects it? | **A**: no; disconnecting takes the repository out of the installation, whose kill switch and module switch then no longer hold its loop |
| U-54 | With vietlott out, is there a second pilot, and what must it show? | **C** in substance: vietlott, with what it shows named by follow-up **A** (DEC-340 records no letter; the analyst's reading). It is the second pilot again, which replaces DEC-335 answer 2. Follow-up A, in DEC-340's words: it runs the list of AC-EVO-19, its batches "merge into an integration branch and never into main, so nothing deploys" (this revision's target branch, proposal 38), and release authority stays off there. The follow-up's B (rounds to the stop rule only) and C (merges into main, release authority on) were not chosen |
| U-55 | Do a hotfix and pulling a bad release still run when the loop is stopped? | **A**: no; nothing runs when stopped, and a person ships the fix or pulls the release by hand |
| U-56 | Beside SDD, do feature lanes and the fitness loop run? | **A**: no; beside SDD the loop fixes defects and proposes, and features and fitness changes are SDD tasks; they still run where EVOLVE stands alone |
| U-57 | Who may turn the kit off in a repository (D-064)? | **B**: as any change of `sdd/sdd.toml`, under the review rule as it stands, exempt authors included; where the owner is exempt, one person turns the gate off alone. Under v0.10 the agent account is excepted (D-078), and an exempt author's exemption needs each commit to be that author's (D-079) |
| U-58 | Which of the jobs beyond the round does CyberOS's own loop run? | **A**: every scheduled job of A10.11 that applies, the outside-input jobs included, with a state branch that only their wrapper may push to, read with the sessions that already write state keeping their right (A7.5, L383), as §6, "The loop" says; the ruleset change is Stephen's |
| U-59 | An agent holding GOD acts in a job no person directs (a scheduled job). DEC-350 asks that the risks be stated to the person who approves before each act; Stephen declined making such acts wait for the owner. Who approves? | **A** (v0.7, DEC-357). Options as asked: **A** At the grant, S approves a standing statement of the risks of the agent acting unattended; each unattended act's entry cites it and S is its approver of record. **B** An unattended GOD act waits until a person (S or the granter) approves it. **C** No GOD act runs in an unattended job; the agent holds the role only in sessions a person directs. Recommendation: A: it keeps DEC-350's "risks stated before approval" without the wait Stephen declined. **Answered A** (DEC-357) |
| U-60 | Can a GOD holder who is not S grant or revoke the role (S's own included), or skip the statement of the risks, by a GOD act? | **A** (v0.7, DEC-357). Options as asked: **A** No: S alone grants and revokes, and no GOD act skips the statement; these terms of DEC-350 join D-066 as what GOD cannot set aside. **B** A holder may grant or revoke by a GOD act, recorded and shown to S; S's own holding and the statement stay outside GOD's reach. **C** Every rule, these included, as D-065's wording reads. Recommendation: A: DEC-350 rests responsibility on the owner who grants; a holder granting onward, agent to agent, breaks that chain. **Answered A** (DEC-357). Under v0.11, in this repository, only Stephen grants and revokes (D-080), and the standing statement of a grant is the statement of each act of that holder. Under v0.11, in the product, D-082 records a new answer (DEC-427, DEC-429): a holder who is not S grants or revokes the role by a GOD act, and no GOD act skips the statement |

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
| R-14 | Support load across versions and hosts | One hosting target (U-07 A), two-version window (U-13 B), both answered | Grows with each customer. Under v0.5 the window follows U-28 A (D-035 clause). |
| R-15 | IP exposure through delivered code | Built output only (U-08 A) plus contract (U-11, open) | JavaScript server bundles stay readable. Protection is mainly contractual |
| R-16 | Vendor changes (Supabase, Vercel, Google OAuth) break installations CyberSkill does not run | Release notes, pinned CLI versions (pilot guard uses `supabase@2.119.0`, OPS-PILOT-0083-0085-20261019) | Customers on old releases are exposed until they upgrade |
| R-17 | SDD's process cost is too high for outside teams | Readiness R3 and R4 before 1.0 (PRG-1031) | Unmeasured until a second team uses it |
| R-18 | The identity provider refuses sign-in inside an embedded web view | Sign-in in the system's browser session (D-037) | Carrying the session into the shown GUI is unproven until built |
| R-19 | Stored provider keys raise the cost of a server compromise | Server-side only, never returned, never exported, removed when admission ends (D-036, AC-KEY-03) | A compromised server can still use the keys it holds |
| R-20 | A store refuses a shell application | TestFlight and direct distribution first (U-22 A) | No public listing in 1.0 |
| R-21 | A member's own provider account trains on or retains content | Off by default; S's recorded decision per profile (D-036, D-022) | Not checkable by the organization |
| R-22 | Notices become noise and are ignored or filtered as spam | Only when the turn grows, at most hourly, content-free, per-person off switch (D-040) | Deliverability depends on the customer's provider and sender domain settings |
| R-23 | A mail provider is one more account, secret and data recipient per installation | Optional, off by default, verified by the installer, recipient address and count only (D-029, D-033 clauses) | The provider sees who uses SDD and when |
| R-24 | An example or practice data is mistaken for real work | Example is read-only, marked on every view, never a record (U-24 A) | A practice project S creates on a real installation holds real records, which stay in history and exports for good |
| R-25 | Collapsing hides what a person needs | One "More" control, one click; the walks measure it (AC-DAY-05, AC-DAY-08, AC-DAY-09) | A rare act takes one click more Under v0.6 and DEC-336, while Stephen works alone he walks the four roles himself on a fresh test installation, and that walk is what SDD-DAY-01's Gate 2 asks; the walk by people new to SDD (U-27 A, observed, no guides) is done before the release candidate is frozen, on a fresh test installation built from it, and gates the release, not SDD-DAY-01. In either walk a failure is fixed and walked again, and a second failure goes to Stephen with D-038's tour question. Revision v0.25 states it (DEC-337; spec §16). |
| R-26 | The round delays 1.0.0 | Bounded to D-038 to D-043; no tour; email (U-23 answered B) can move to a later release by Stephen's word | Calendar risk, Stephen's |
| R-27 | Small teams keep needing an override at every gate, and overrides become routine | D-045 gives one- and two-person projects a rule with no override; D-043 states it before a person is blocked; overrides keep their running count (AC-34) | A team of three or more without an available evidence reviewer, or an organization with full separation required, still overrides, and that stays visible |
| R-28 | Help says something the screens do not | Generated from the screens' own declarations; wording check (AC-DAY-02, AC-DAY-08) | Sentences in the declarations can still be unclear; the human walk is the check Under v0.6 and DEC-336, while Stephen works alone he walks the four roles himself on a fresh test installation, and that walk is what SDD-DAY-01's Gate 2 asks; the walk by people new to SDD (U-27 A, observed, no guides) is done before the release candidate is frozen, on a fresh test installation built from it, and gates the release, not SDD-DAY-01. In either walk a failure is fixed and walked again, and a second failure goes to Stephen with D-038's tour question. Revision v0.25 states it (DEC-337; spec §16). |
| R-29 | A customer cannot tell from a release's name whether upgrading needs action | The first line of every release's notes says so (AC-VER-02); upgrades stay forward-only and guarded (D-030) | A reader who skips the notes learns it from the installer's checks |
| R-30 | Reviews are skipped by keeping a project at one person while others do the work outside SDD, or by removing people | Every human declared on a revision or delivery counts, member or not; everyone who was a member since the package was created counts (U-30 A); a removal that lowers the case is S's (proposal 23); the label on every verdict and export; S's full-separation setting | SDD sees only declared humans; declarations stay evidence for human assessment (§3). Recreating a project or a package after removals, and S creating a project with only themselves, lower the case; only the label and the membership history show it |
| R-31 | The independent review becomes a formality, such as an agent told to approve | It names the exact subject, the reviewer's identity, what was examined and a hashed report; the verdict says no second person reviewed. Refusing a review that names the acting person only guards against slips | SDD checks form, not content |
| R-32 | Readers ignore the label and treat a one-person acceptance as fully reviewed | Shown on the stage line, history, My work and in every export's first lines; organizations that need separation turn the setting on | A reader who skips the label |
| R-33 | More gate logic late before 1.0.0 reopens the most checked functions (Gate 1, Gate 2, assessment and proof rules, REC-AUDIT-005) | One derived function for the case (DEC-248); the full-separation path tested unchanged (AC-TEAM-03); a state audit before the Gate 2 candidate | Calendar risk, Stephen's; moving D-045 after 1.0.0 needs his word, since DEC-308 says 1.0.0 Under v0.6 two exceptions under DEC-335. (1) Answer 11 A: every database sentence that reaches a screen says the organization owner in the glossary's words, never the role letter S, the full-separation sentences included; full separation keeps its checks, outcomes and wording apart from that letter. (2) Answer 12 B, in spec v0.17 AC-TEAM-03's words: "when a version's recorded proof does not count, the current evidence reviewer who did not create the run, a newly designated one included, is offered the proof control and the queue item, but they are not offered to an evidence reviewer who recorded, as the evidence reviewer of its time, a proof of that run that does not count for that version (any such proof)". Every other request, refusal and gate outcome of full separation stays as AC-TEAM-03 says. Revision v0.25 states both (DEC-337; spec §16). |
| R-34 | The loop merges a wrong fix with nobody looking | A second agent tries to refute every finding; every fix needs a test that fails without it; the full gate and a revert-first rule at combine; the project's merge rule on every batch (D-049, D-056); in CyberOS, C-37 and U-46 A | A fix that passes its own test and the gate and is still wrong, as with any reviewed change |
| R-35 | Spending runs away | Ceilings for the round, the week and the month; no round without them; the twice-average trigger; circuit breakers; the kill switch (D-053 to D-055) | Cost is known when the provider reports it; a single step can overrun before its boundary |
| R-36 | A secret in CI reaches an agent that reads hostile text | Agents that read outside text have no push right and no credential: its model calls go through a proxy that holds the AI key, and it has no network beyond its source and that proxy; least privilege per job; text from outside is data (D-049, D-055) | The agents that fix code run with the AI key in their job; an agent that reads outside text never holds it, and can only spend through the proxy within its job's ceiling |
| R-37 | The application's switches are trusted to stop at once and do not | They take effect at the runner's next read; the repository's own kill switch always exists; an unreachable installation stops new steps (U-51 A) (D-054) | A step already running finishes or is abandoned at its next check, not at the click |
| R-38 | The copy in the application and the files in the repository disagree | The files are the truth; the copy is rebuilt from them and each screen says how old it is (D-052, D-061) | A screen can be behind by one delivery |
| R-39 | EVOLVE is specified from a plan that has never run a round | The round run by hand before the revision is approved (DEC-329); proof by rounds the tooling ran (D-062) | Rules of the plan that fail in practice change the package and, where they are baseline text, need a revision |
| R-40 | A module switched off hides records people need, SDD above all | Only S, recorded, nothing deleted, switching on restores every screen and operation (D-047) | Under U-50 A, while off nobody reads or exports that module's records through the application |
| R-41 | The publication is designed with no real reader and fits later modules badly | Kept to one stream of pointers and the existing read operations; a synthetic reader in the tests (D-048) | BRAIN's needs are unknown until its own baseline; the stream may need a revision then. The stream keeps the actor of every event and never removes one, which the lawyer's reading on personal data (`brain-personal-data-law`, DEC-330) may bear on |
| R-42 | The scope delays the first release | U-44 B was chosen knowing its cost (about twice the tooling and tests); the application part stays read-only apart from two switches (D-061); hotfixes, release pulls, maintenance mode and the fitness loop are proven on fixtures (proposal 34); the estimate is redone with the revision | Calendar risk, Stephen's: DEC-329's estimate of February or March 2027 was made for less tooling |
| R-43 | The package's plan and this baseline say different things | The source is one place under SDD's gates (D-060); the departures are listed and checked (AC-EVO-15) | A reader of the old strategy repository sees rules that no longer apply |
| R-44 | Findings, some of them security holes, are shown to people who should not see them | Security findings never leave the private place; the copy holds an opaque id only; who sees the screens is S's choice (D-049, D-061, U-47) | Ordinary open defects are visible to everyone S names |
| R-45 | Beside SDD the loop produces more proposals than the approver answers | Proposals wait in the records and count as open; unanswered questions pause the loop (D-053, D-056) | The loop can stand paused on the approver, which is the intended failure |
| R-46 | An agent that starts on a schedule, with no person in the session, breaks rules CyberOS has today (C-37, C-39) | The loop does not run in CyberOS before the constitution revision is adopted (DEC-329; `docs/product/baseline-v0.6-draft.md` §10) | Until then EVOLVE is proven on fixtures and in vietlott, the second pilot (U-54) |
| R-47 | One signing key or channel now reaches every repository that runs EVOLVE as well as every installation | The kit's controls apply: the pinned signer, a reviewed change of the pin, tags only by the named holder (D-051) | The custody of the key is still an open item (`kit-key-custody`) |
| R-48 | The second pilot is a repository where every merge to main deploys the live site and where agents work through the maintainer's account, so its batches are releases and the account proves nothing | Retired 2026-11-29 by DEC-335 answer 2. DEC-340 makes vietlott the pilot again, and it stays retired while batches never reach vietlott's main branch (DEC-340). D-062's measures: batches merge into a target branch that deploys nothing (proposal 38), release authority is off there, and the loop works through its own account (proposal 37); AC-EVO-19 | If the target, or any branch or pull request of the loop (proposal 38 (h)'s install and update pull requests are not), reached vietlott's main branch the risk would be back (proposal 38 (d)); if proposal 37 is not confirmed, the account half stands, and AC-EVO-19's account check falls away; if proposal 38 is not confirmed, AC-EVO-19's target-branch checks fall away, except the check that the target never merges into vietlott's main branch, which reads DEC-340 |
| R-49 | A confirmed security finding that reproduces at the last release holds the stop rule until its fix ships, and where release authority is off only a person ships it | It is a hotfix in the private place (A4.4, A8.7); the loop prepares it and alerts the approvers (D-058; AC-EVO-10, AC-EVO-24) | The loop stays in focused mode until the fixed version ships; in CyberOS, release authority is off, so the first release's proof (D-062) waits on Stephen's release of a hotfix |
| R-50 | The kit's off setting switches a project's gate off by one line, and work merges unchecked (D-064) | The pull request that turns it off is judged with the kit on, under the project's review rule as it stands (U-57 B); while off the review rule, never exempt, still holds for every change of `sdd/sdd.toml` except the off setting alone, and for the installer and the kit's workflows (proposal 35); every check run while off says so and names the commit; the first push after it is on again checks everything; not used in CyberOS (proposal 33) | While off nothing but those files is checked: records rows and code merge unchecked until it is on again; an owner exempt from approval turns it off alone (U-57 B); proposal 35 binds exempt authors too, but protects nothing against an exempt owner, who can turn the kit on again and then change the configuration alone |
| R-51 | (Merged into R-49 on 2026-11-29; the id is not reused) | — | — |
| R-52 | EVOLVE standing alone is run by a real agent only in vietlott before the release, and only into a target branch that deploys nothing | Vietlott runs the jobs AC-EVO-19 names, alone, by the pinned line (U-54, DEC-340); fixtures with a scripted agent for every criterion (D-062) | A release with release authority on, maintenance mode, the fitness loop, hotfixes and release pulls are proven on fixtures only; no batch of the pilot reaches a live deploy before the release |
| R-53 | The jobs that read outside input (triage, fuzzing, the corpus run, the dependency check; U-44 B) open the loop to hostile text | Their agents hold no push right and no credential: its model calls go through a proxy that holds the AI key, and it has no network beyond its source and that proxy; only a wrapper pushes, to a state branch protected for it; repros run in a sandbox with no network; outside text is data (A9.5, A7.5; AC-EVO-23) | A hostile input can still steer what such an agent reports, and it can make the agent spend through the proxy within the job's ceiling; verification by a second agent is the check. In CyberOS and vietlott, U-58 A and U-54 follow-up A schedule them, so the state branch and its ruleset (`docs/product/baseline-v0.6-draft.md` §10, item 6; D-062) must hold before they start |
| R-54 | An agent holding GOD reads hostile outside text (an issue, a web page, a dependency's notes) and is led to act with the role, with no wait and no second person (prompt injection) | The statement of the risks and the GOD record for every act; S revokes at once; S decides whom to grant it to and answers for it (DEC-350). Not adopted as rules, by Stephen's choice: irreversible acts waiting for the owner, and no role while reading outside text | Accepted by S when S grants the role to an agent |
| R-55 | A GOD act deletes data, a decision or an accepted record that cannot be recovered | The statement says that it cannot be undone; the entry keeps the digest of what was there; recovery (§8, continuity and recovery) restores from a backup only where a backup still holds it | Accepted by the approver of each act |
| R-56 | The GOD record is altered by direct access to the database, outside the application, or, in this repository, the decision log's history is rewritten | The chained digests make an altered or missing entry visible to the status check and the export (proposal 4); database access stays with the operator of the installation | Detected, not prevented; in this repository a history rewrite by an account allowed to bypass the branch rulesets is neither prevented nor checked by the status tool, and rests on the account holders (DEC-354 shows such a bypass is possible) |
| R-57 | An agent holding a person's paired credential is led by hostile text to act with that person's rights | No approvals as tools; the person's rights only; expiry, revocation by the person and S, every act recorded as that person through that credential | Accepted by the person who pairs an agent |
| R-58 | Remote MCP adds a public surface on an installation | Off until S turns it on; every request needs a paired credential; the same checks as the API | Accepted by S when S turns it on |
| R-59 | CyberSkill's signing key is stolen and files are forged | The key is held offline; the signing tool lives only in CyberSkill's repository; a new key reaches installations only in a signed release | A forged file lets S switch on modules not paid for, in any installation, until a release replaces the public key |
| R-60 | A module-improvement note carries project content or a secret to the origin | The preview, the secret scan and the project-content rule block it; only a person sends | Text the scan and the rule do not recognise can still be sent by the person who sends it |
| R-61 | A customer's file expires before a renewed one arrives, turning paid modules off | The 30-day notice; the optional fetch; records kept, the module's export still open to S, and switching on again with a new file | A late renewal interrupts work until the new file is installed; so does a restore into a new project, which waits on CyberSkill for a file under its new id (v0.8 proposal 4), its exports staying open (v0.8 proposal 10) |
| R-62 | The runner's host is taken over, and its tokens and AI key with it | Least privilege; branches only; no database credential that can push (v0.9 proposal 7); no ruleset right; the stop switch and the caps; tokens revocable at once. Under v0.10 a runner also merges its own pull requests that are not dangerous; a dangerous one waits for S's grant and Stephen's approval (D-078) | What the agent account's rights allow until the tokens are revoked |
| R-63 | A person grants requests without reading them, because there are many | Each request states its subject and both outcomes; gate requests open the gate's own screen with its conditions | Accepted by the person who grants |
| R-64 | A runner spends more than intended between checks | Daily and monthly caps that pause it; spending shown against the caps | Up to the daily cap |
| R-65 | Code that no human reviewed reaches the working branch | An independent agent review at zero findings, lows included, before each merge; the required checks; Gate 2 on the exact delivery | Accepted by Stephen (DEC-425 answer 2): GitHub does not enforce the review, and a weakened test is not a dangerous change; an added `nosem` line is dangerous, and the gate ignores it |
| R-66 | A new commit lands after the review and merges by auto-merge | The agent reads the auto-merge state back before each push and pushes only when it is off; the checks run on each new head | Accepted by Stephen (DEC-425 answer 2): a push by an account with write access does not turn auto-merge off |
| R-67 | A workflow on an unmerged branch creates a check run with the name of a required check | A probe before the exemption; a new fact is put to Stephen again | Accepted by Stephen (DEC-428 answer 2) until the probe shows otherwise |
| R-68 | A check result is stale because the base branch moved after the run | The agent and the runner rerun the check before each merge that they make themselves | Auto-merge merges on the result of the earlier base |
| R-69 | An exempt person still turns the kit off alone (U-57 B) | Kept on purpose for the persons; each commit must be theirs and signed (D-079) | Accepted (DEC-340) |
| R-70 | The runner merges with no person present | The independent review run at zero findings; the stop switch and the write check before each merge; the spending caps; the conditions of v0.10 proposal 6; a dangerous pull request waits for S's grant and Stephen's approval | What an ordinary pull request that passed the review and the checks can do |
| R-71 | No independent human check: a holder writes its own work, requests a review of it, merges it and records the gate verdict on it, and the same account posts the review comment that the check counts (comments by other accounts do not count) | The independent agent review by a session that has not seen the work; the required checks; the records Stephen reads after the act; the monthly review | Accepted by Stephen (DEC-497, DEC-499): no GitHub setting makes the review independent |
| R-72 | Prompt injection: text that a holder reads (issues, comments, web pages, dependency files, tool output) carries instructions, and the owner role reaches every repository and organization setting (R-54) | Sessions that Stephen starts or directs only, no event-started run, no runner under the holder's login (v0.11 proposal 3); narrow tokens that expire (proposal 4); the scheduled read of proposal 8 | The holder acts before Stephen reads the records; GitHub does not stop a runner from using the holder's login |
| R-73 | An irreversible act: a deletion, a visibility change, a removed member, production data changed (R-55) | A restorable copy first, and an act with nothing to save goes to Stephen (proposal 5) | A copy can be incomplete; a secret value removed is gone |
| R-74 | GitHub facts: an organization owner has complete administrative access, so a holder can edit or delete each ruleset, its bypass list included; the Organization admin bypass actor stays on rulesets 27043586, 27176481, 27135947 and 29248426 (Q27 A, DEC-503); an author cannot approve its own pull request | DEC-500 removes the Organization admin bypass of 24409527 before the grant; the scheduled read of proposal 8; the read-back rows | The limits of D-081 and the kept rows are rules that an owner holder can step around. Under v0.12 (P, revision v0.45 item D) the scheduled read has a read-only token. A ruleset that applies to no repository that the token can read is not in the read, and a ruleset that is not active may not be; when a ruleset leaves the read, the alert opens an issue. It cannot read a bypass list, so it sees a change of a bypass list only if GitHub gives the ruleset a new update time; a change that does not do that goes unseen |
| R-75 | The credentials: whoever holds a token or an SSH authentication key of the account acts as an owner within its permissions; an owner who can sign in can make new tokens | The agent holds no login of the account; Stephen makes each token; each token expires (proposal 4); revocation at once on GitHub (D-080) | A leaked token acts until it expires or Stephen revokes it |
| R-76 | Rows in Stephen's name and self-amendment: a holder that can write and merge a kept row can widen its own grant; it can also change the tools that enforce these limits in a pull request that an independent-review comment passes | The kept rows, and a change of `sdd/sdd.toml` (Q30 A, DEC-503), need Stephen's own approval by `zintaen` (D-081); only Stephen grants (D-080); Stephen approves the tools pull request of T-MERGE01-19 | The tools find a kept row by its actor cell, and a progress row of a main database push by its `main-schema:` token: another kept kind whose actor cell does not name the approver without a holder label passes on the review comment, whatever role the holder has; the tools find only a change of `sdd/sdd.toml` by its path (Q30 A, DEC-503). A later change of these tools passes on the review comment, and Stephen reads it after the act |
| R-77 | Stephen's own owner role: an owner holder can remove or demote `zintaen` and the other human owners | Such a change goes to Stephen first, and one human owner who is not a holder always stays (proposal 10); the scheduled read (proposal 8) | A rule only while the holder is an owner (R-74) |
| R-78 | A GOD act can lock S out. It can revoke S's holding, end S's admission, change S's email or the first owner's email in `installation_settings`, or delete or change S's owner row. It can also hand the owner role to another person or to a service identity (Q32 A, DEC-507). A GOD act can remove a part of the audit trail: other acts' rows, direction tokens and request-log rows. It can leave the application's records in a state that later operations do not expect (D-082) | The statement of each act that can cause it names the risk and the recovery path. The standing statement of an agent's grant does the same. The operator's owner recovery gives the installation an S again; no GOD act cancels it, and it ends every other holding. A restore from a 30-minute export is available. The GOD record keeps each act's entry and digests. Database constraints stop some broken records | Accepted by Stephen (DEC-427, DEC-429): a restore loses the data written after its export; a deleted act shows only through its entry and digests; constraints do not stop every broken record; in CyberSkill's own installation only a rule stops a holder's grant, revocation or change of who is S (Q21 A, DEC-503). Proposed for acceptance with v0.11 (P): an agent holder where no person directs the session can record a gate verdict, an acceptance or a decision on member keys, or grant a request other than one of kind `god_act` (a decision of D-076 included), for S under the standing statement, with no person present (D-083) |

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
<!-- END ACCEPTED SUBJECT: BASELINE-SDD-001 v0.15 -->
