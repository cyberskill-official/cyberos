---
id: REV-SDD-046
title: Revision v0.46 - change manifest (the notes as built, the approver with no account, the strong acts of S in the browser, off in a maintenance window, the export after the end, a gate request whose subject is no longer the newest)
date: 2026-12-25
status: draft, candidate 1, not reviewed. The DEC and PRG numbers of this branch are provisional until it merges (DEC-178).
derives_from: Stephen's answers DEC-592 and DEC-593; the open item note02-sources-text (PRG-4935) and note01-plan-text (PRG-4798, with L-5 of aaec9d80af95a7dee); the review of T-GOD02-10 at fbf6076bd by ad7d6338e80fa6967 (M-1, M-2, L-3) and its build at c37d42313; the state audit of SDD-CH-01 (CH-9); point 3 of the report of a69aef04a58c00762
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/revision-v046-2026-12-25
---

# Revision v0.46 - the notes as built, the approver with no account, the strong acts of S in the browser, off in a maintenance window, the export after the end, a gate request whose subject is no longer the newest

## 0. Id, versions and what governs until Gate 1

Id REV-SDD-046. Proposed versions: spec v0.54, plan v0.56, tasks v0.60, constitution v0.19. The branch starts from the records head of revision v0.45 and baseline v0.12 (f76dea15d, DEC-590 to DEC-593), so spec v0.53, plan v0.55, tasks v0.59 and constitution v0.18 govern until this Gate 1. Constitution v0.19 is adopted with this Gate 1 (C-31).

Proposed scope for the Gate 1 verdict, only the parts that section 2 names: SDD-NOTE-01 (item A, text only), SDD-GOD-02 (item B, T-GOD02-10), SDD-CH-01 (items C and D, T-CH01-07), SDD-ENT-01 (item E, T-ENT01-06), SDD-AGT-01 (item F, T-AGT01-05).

Each "Old" text is quoted from the texts at f76dea15d, and occurs once there.

## 1. The items

| Item | What | Stephen's question | Task |
|---|---|---|---|
| A | The approved v0.45 sentence on the notes' project-content rule is wrong; the rest of NO-13 has no text | Yes: the v0.45 sentence was wrong; we propose that the code stays | None (text only) |
| B | An unattended act with no person of the record; S reads the GOD record without a holding | No (follows DEC-581) | T-GOD02-10 (built) |
| C | The strong acts of S in the browser | DEC-592 | T-CH01-07 |
| D | Off in a maintenance window: remote MCP, the update check, the entitlement fetch | DEC-592 for remote MCP; REQ-UPD-03 for the other two | T-CH01-07 |
| E | The export after the end, every project | DEC-593 | T-ENT01-06 |
| F | A gate request whose subject is no longer the newest | No (follows DEC-573) | T-AGT01-05 |
| V | Versions and headers | No | None |

## 2. The change

### A. The notes as built: the three sets of projects, and the rest of NO-13 (note02-sources-text, PRG-4935; note01-plan-text, PRG-4798)

Facts (0239_improvement_notes.sql and app/src/domain/noteText.ts at S/wt-b1b e174b125e): `note_sources` reads (a) the project of the note, (b) each project where the person who asks is a current member, and (c) the projects of the writer while `edited_by_other` is false, a membership that ended giving only the rows made before its end. The approved v0.45 sentence says that the rule reads only the projects that the note names, so that a line copied from another project is not flagged. That sentence is wrong, in four places: REQ-NOTE-02, the SPEC v0.53 decision paragraph, the "As built" paragraph of plan section 26 and plan row NOTE-01 (and manifest v0.45, a record that stays as it is). The Gate 1 question of v0.45 said the same to Stephen; the coordinator told him in the session that it was wrong and that v0.46 asks again. The code flags more than the text said. We propose that the code stays and the text follows it; the Gate 1 question asks Stephen. The rest of NO-13 (L-5 of aaec9d80af95a7dee): `note_hides` refuses at a write and an edit the characters that can hide text; `note_lines` removes the characters that draw nothing before the two rules; the preview's `unseen` counts them; a writer gives `unknown` for a version that nobody can read. No text named these.

Text:
- sdd/specs/sdd-first-gui/spec.md. Old: "(P, revision v0.45; audit NO-13) In the application the project-content rule reads only the projects that the note names and that the person may read (REQ-ACC-04), so a line copied from another project is not flagged (R-60); and it treats every file as project content, because the application does not know a module's own files." New: "(P, revision v0.45; audit NO-13; corrected by revision v0.46) In the application the project-content rule reads, after the access rules (REQ-ACC-04), three sets of projects: the project of the note; each project where the person who asks is a current member; and the projects of the writer while no other person changed the text, a membership that ended counting only for what was made before its end. A line copied from a project outside these three is not flagged (R-60), and the answer never names the project of a line. The rule treats every file as project content, because the application does not know a module's own files. (P, revision v0.46) A write and an edit refuse a text with a character that can hide a part of it on a screen (a control character other than the tab and the end of a line, the line and paragraph separators, a direction character or a tag character); the preview shows such a character of a stored note by its name and flags it. Before the two rules compare, the characters that draw nothing are removed, so that one of them hides no copy or secret; the preview counts them, they stop no send, and the sent text keeps them."
- sdd/specs/sdd-first-gui/spec.md. Old: "it stays in the installation or repository where it was written, with or without EVOLVE." New: "it stays in the installation or repository where it was written, with or without EVOLVE. (P, revision v0.46) When nobody can read the version of the module, the writer gives the word `unknown`."
- sdd/specs/sdd-first-gui/spec.md. Old: "in the application the project-content rule reads only the projects that the note names and that the person may read, and treats every file as project content;" New: "in the application the project-content rule reads only the projects that the note names and that the person may read (this reading was wrong: revision v0.46 corrects it, SPEC v0.54), and treats every file as project content;"
- sdd/plan/plan.md. Old: "A line copied from a project that the note does not name, or that the person may not read, is not flagged (R-60)." New: "(Revision v0.46) `note_sources` gives three sets: the project of the note; each project where the person who asks is a current member; and the projects of the writer while `edited_by_other` is false, a membership that ended giving only the rows made before its end. A line copied from a project outside these three is not flagged (R-60), and the answer never names the project of a line. `note_hides` refuses at a write and an edit the characters that can hide text (noteText.ts HIDING, tested equal); the preview names them in a stored note and flags them. `note_lines` and noteText.ts remove the characters that draw nothing (UNSEEN, tested equal with the kit's sdd_note.py) before the secret scan and the content rule; `unseen` in the preview counts them, they stop no send, and the sent text keeps them. A writer who cannot read the module's version gives `unknown` (VERSION_UNKNOWN)."
- sdd/plan/plan.md. Old: "a line of a project that the note does not name is not flagged" New: "a line of a project outside the three sets of `note_sources` is not flagged, and a line of each of the three is (revision v0.46); a hiding character refused at a write and an edit, and named in the preview of a stored note; the `unseen` count"

### B. T-GOD02-10: the approver with no account, and the owner's read (review of fbf6076bd, M-1 and M-2)

Facts (S/wt-g210, committed head c37d42313; migration 0242 at 859ffc5d7). The text of this item describes that head; its last review is not done yet, and if that review changes the code, the next candidate changes this item: `propose_god_act` refuses an unattended act with `god:approver_missing` when `god_unattended_grant` finds no person of the record with an account (`god_acts.approved_by` refers to `users`, so an act cannot name a deleted account). An act function raises it, so the rule of REQ-GOD-05 already puts it among the codes never set aside; the build adds it to `god_never_set_aside()`. `god_reads_record` lets the organization owner read the whole record in the signed-in session also without a holding, for the view, the export (c37d42313: not with a paired device) and a project's entries. REQ-GOD-09 says that the GOD page lists the acts whose holding changed for S, but REQ-GOD-08 gave the read only to S as a holder. Both texts follow DEC-581; no question. L-3 of the review (an old entry can name the approver of an earlier grant) is a limit of entries made before 0242; ADR-016 point 3 names it.

Text:
- sdd/specs/sdd-first-gui/spec.md. Old: "So the approver of record is always a person, for grants that exist already too; no entry changes." New: "So the approver of record is always a person, for grants that exist already too; no entry changes. (P, revision v0.46) When no person of that chain has an account now, no person answers for an unattended act of that agent, so the application refuses the act with `god:approver_missing`; S revokes the agent's right and grants it again. An act that a person approves is not refused."
- sdd/specs/sdd-first-gui/spec.md. Old: "S and every holder read the whole record;" New: "S and every holder read the whole record; (P, revision v0.46) S reads it, and exports it, in the signed-in session also when a GOD act revoked S's own holding, so that S sees and cancels the acts whose holding changed (REQ-GOD-09);"
- sdd/plan/adr/ADR-016-god-record.md. Old: "and `propose_god_act` passes the result to `god_apply_act`." New: "and `propose_god_act` passes the result to `god_apply_act`. (Revision v0.46) When the search reaches an approver who has no account now and is not an agent of the record, it returns no person, and `propose_god_act` refuses an unattended act with `god:approver_missing`, which an act function raises and so is never set aside (REQ-GOD-05); the owner revokes the agent's right and grants it again. For an entry made before this build, a GOD change that started an ended holding again keeps the old granter, so the search can name the approver of an earlier grant; the comment of `god_approver_of_record` names this limit. `god_reads_record` decides who reads the whole record (REQ-GOD-08) for the view, the export and a project's entries: a current holder, and the organization owner in the signed-in session also without a holding."

### C. The strong acts of S in the browser (DEC-592)

Stephen chose "Quy tac, tat duoc MCP (Recommended)" (DEC-592). The state audit of SDD-CH-01 found that a paired device of S opens and closes a maintenance window (tested), and by reading saves or removes the organization's AI key, allows member keys, adds or enables an AI provider, restores a project from a backup, adds or removes a project member and records a release. One rule replaces the closed list. Two approved texts said that a decision on member keys is not session-only (REQ-CH-06 and REQ-KEY-02); under DEC-592 it is, and both change. Baseline D-083 (v0.11) also says that this decision is not session-only, so a baseline clause follows (section 5).

Text:
- sdd/specs/sdd-first-gui/spec.md. Old: "In this requirement, an approval route is a route that refuses any bearer, also the credential of an agent that REQ-GOD-02 accepts on other routes." New: "In this requirement, an approval route is a route that refuses any bearer, also the credential of an agent that REQ-GOD-02 accepts on other routes. (P, revision v0.46, DEC-592) The lists of this requirement are examples of one rule: each act of S that changes who has access, a secret, where data is sent, or whether the installation runs is session-only, and its route is an approval route. The acts that the rule adds are opening and closing a maintenance window, saving or removing the organization's AI key, allowing or withdrawing member keys, adding or enabling an AI provider, restoring a project from a backup, adding or removing a project member, and recording a release. A new act of S that does one of these four things is session-only from its first build. The revocation of a paired credential stays as REQ-CH-03 says: in the browser, or by the credential itself."
- sdd/specs/sdd-first-gui/spec.md. Old: "A decision on member keys (REQ-KEY-02) is not session-only; a decision by the grant of a request follows the grant (P)." New: "A decision on member keys (REQ-KEY-02) is session-only (revision v0.46, DEC-592; it was not before); a decision by the grant of a request follows the grant (P)."
- sdd/specs/sdd-first-gui/spec.md. Old: "This decision is not session-only (REQ-CH-06)." New: "This decision is session-only (REQ-CH-06; revision v0.46, DEC-592)."
- sdd/plan/plan.md. Old: "`end_admission` and `appoint_approver`, `add_member` or `designate_evidence_reviewer` at the same time on one person and project do not deadlock (tests/admission_end_locks; DEC-421, DEC-451) |" New: "`end_admission` and `appoint_approver`, `add_member` or `designate_evidence_reviewer` at the same time on one person and project do not deadlock (tests/admission_end_locks; DEC-421, DEC-451); (revision v0.46, DEC-592) each writing function of S is either an approval function or named as outside the rule, and a test fails on a new one in neither list; a paired credential is refused `approval_needs_session` for each act that the rule adds |"

### D. Off in a maintenance window (CH-9; the update check)

Facts: during a window `set_remote_mcp` (0240, S/wt-b1c) refuses "off" with `core:maintenance` (CH-9), and `set_entitlement_fetch` (0175) and `set_update_check` (0245_update_check.sql at S/wt-ent5 1d2e940e9) call `maintenance_guard()` before they read the state, so "off" is refused too, although REQ-UPD-03 says "S turns either request off at any time". Stephen chose that S can turn remote MCP off during a window (DEC-592). One rule for the three switches: turning off a request that S turns on writes during a window, and turning one on does not. For the update check and the fetch this follows REQ-UPD-03; for remote MCP it follows DEC-592.

Text:
- sdd/specs/sdd-first-gui/spec.md. Old: "the revocation of a paired credential also writes during a window (REQ-CH-03; revision v0.27.2, DEC-452);" New: "the revocation of a paired credential also writes during a window (REQ-CH-03; revision v0.27.2, DEC-452); so does turning off a request that S turns on: remote MCP, the update check and the entitlement fetch (REQ-CH-04, REQ-UPD-03; revision v0.46, DEC-592), while turning one on stays refused;"
- sdd/specs/sdd-first-gui/spec.md. Old: "The revocation of a paired credential is also not refused during a window (REQ-CH-03; revision v0.27.2, DEC-452)." New: "The revocation of a paired credential is also not refused during a window (REQ-CH-03; revision v0.27.2, DEC-452). Turning off remote MCP, the update check or the entitlement fetch is not refused during a window either (revision v0.46, DEC-592); turning one on is."
- sdd/specs/sdd-first-gui/spec.md. Old: "S turns either request off at any time." New: "S turns either request off at any time, also during a maintenance window (revision v0.46)."

### C and D. The build of items C and D

One task builds both, because both change the same approval routes and the maintenance check.

Text:
- sdd/tasks/tasks.md. Old: "| T-CH01-06 | State audit and guides: an independent agent audit of the credential and the reader against DEC-248, findings of medium or higher fixed before the Gate 2; the member's guide to pairing and the owner's guide to remote MCP and revocation | T-CH01-01 to -05 | the audit's record; guides reviewed | QA → A | docs/guide/**, sdd/records/evidence/** |
" New: "| T-CH01-06 | State audit and guides: an independent agent audit of the credential and the reader against DEC-248, findings of medium or higher fixed before the Gate 2; the member's guide to pairing and the owner's guide to remote MCP and revocation | T-CH01-01 to -05 | the audit's record; guides reviewed | QA → A | docs/guide/**, sdd/records/evidence/** |
| T-CH01-07 | The strong acts of S in the browser and off in a window (revision v0.46 items C and D, DEC-592): each route of an act of the rule of REQ-CH-06 an approval route (modules.ts `approvals`) and each function in APPROVAL_FUNCTIONS (channels.ts), refusing another channel with `approval_needs_session`; one test that reads each writing function of S and fails when one is in neither list nor named as outside the rule; `set_remote_mcp`, the update check's switch and `set_entitlement_fetch` with "off" pass the maintenance check, and "on" does not, with one test each; the tools and the CLI commands of these acts removed or answering `approval_needs_session`; org-admin.md and the tool list say so | T-CH01-05, T-ENT01-03, T-ENT01-04 | plan §6 row CH-01 | QA → A | app/src/domain/modules.ts, app/src/domain/channels.ts, app/src/app/api/**, app/supabase/migrations/*_session_only_rule.sql, app/tests/api/approval_routes.test.ts, app/tests/maintenance_off.test.ts, docs/guide/org-admin.md, docs/guide/member.md |
"

### E. The export after the end (DEC-593; finding EN-1)

Stephen chose "Moi du an (Recommended)" (DEC-593): after the end of the entitlement S exports each project, also one that S is not a member of. Constitution C-06 gives the complete export to the approver, and C-07 gives content only to members, Stephen included; so both get one sentence, and constitution v0.19 is adopted with this Gate 1 (C-31). The role matrix row and AC-ENT-01 follow. Baseline: U-04 A says "Membership and both human gates remain unchanged", and D-013 is the source of C-07; v0.8 proposal 10 (REQ-ENT-05) does not say that S needs no membership. So a baseline clause follows (section 5); our reading is that without it the exception rests only on DEC-593.

Text:
- sdd/specs/sdd-first-gui/spec.md. Old: "an entitled module S switched off is as REQ-MOD-04 says. [v0.8 proposal 10; AC-ENT-01]" New: "an entitled module S switched off is as REQ-MOD-04 says. (P, revision v0.46, DEC-593) S exports the records of each project, also of a project that S is not a member of; this departs from the membership rule (C-07, REQ-ACC-04) for this case only, and S reads nothing else of such a project. While the module is not entitled, the Modules tab lists the projects with an export button, and each export is recorded. [v0.8 proposal 10; AC-ENT-01]"
- sdd/specs/sdd-first-gui/spec.md. Old: "at the end SDD turns off under the off rules with every record kept, S can still export it," New: "at the end SDD turns off under the off rules with every record kept, S can still export it, each project included, also one that S is not a member of, from the list on the Modules tab (revision v0.46, DEC-593),"
- sdd/specs/sdd-first-gui/spec.md. Old: "| Export complete project archive | — | ✔ | — | — | Within S policy; membership still required [U-04] |" New: "| Export complete project archive | while not entitled | ✔ | — | — | Within S policy; membership still required [U-04], except S's export of each project while the module is not entitled, member or not (REQ-ENT-05; revision v0.46, DEC-593) |"
- docs/constitution.md. Old: "the one code that names the module and its state (D-047, U-50 A)." New: "the one code that names the module and its state (D-047, U-50 A). Under v0.19, while a module is not entitled (its file ended, is missing, fails to verify or does not name it), Stephen as organization owner exports the complete records of each project too, also of a project he is not a member of, so the customer's exit path stays open; each such export is recorded (REQ-ENT-05, DEC-593)."
- docs/constitution.md. Old: "administrative status alone grants no content access." New: "administrative status alone grants no content access. Under v0.19 one exception: the export of C-06 while a module is not entitled, which reads nothing else of the project (DEC-593)."
- docs/constitution.md. Old: "status: draft for Stephen's adoption (C-31) with revision v0.44 (REV-SDD-044) and its Gate 1; v0.18 changes only C-32:" New: "status: draft for Stephen's adoption (C-31) with revision v0.46 (REV-SDD-046) and its Gate 1; v0.19 changes only C-06 and C-07: while a module is not entitled, Stephen exports each project's records, also of a project he is not a member of (DEC-593; REQ-ENT-05); v0.18 governs until v0.19 is adopted; whether it is adopted is derived from sdd/records/decisions.md, never from this header. v0.18 (revision v0.44, REV-SDD-044, adopted DEC-586) changes only C-32:"
- sdd/tasks/tasks.md. Old: "| T-ENT01-05 | State audit and guides: an independent agent audit of the entitlement against DEC-248, findings of medium or higher fixed before the Gate 2; the operator's guide (the installation id, installing a file, the upgrade that brings entitlement, a restore into a new project) and the owner's guide (the notice, the end, the export, the two switches) | T-ENT01-01 to -04 | the audit's record; guides reviewed | QA → A | docs/guide/**, sdd/records/evidence/** |
" New: "| T-ENT01-05 | State audit and guides: an independent agent audit of the entitlement against DEC-248, findings of medium or higher fixed before the Gate 2; the operator's guide (the installation id, installing a file, the upgrade that brings entitlement, a restore into a new project) and the owner's guide (the notice, the end, the export, the two switches) | T-ENT01-01 to -04 | the audit's record; guides reviewed | QA → A | docs/guide/**, sdd/records/evidence/** |
| T-ENT01-06 | The export after the end (revision v0.46 item E, DEC-593; finding EN-1): while a module is not entitled, the Modules tab lists each project with an export button; the export function lets S pass without membership only while the module is not entitled, and records each export; a test with S a member and not a member, and one that the same export by S is refused while the module is entitled and S is not a member | T-ENT01-01, T-ENT01-03 | plan §6 row ENT-01 | QA → A | app/supabase/migrations/*_export_after_end.sql, app/src/app/org/**, app/src/domain/entitlement.ts, app/tests/entitlement_switch.test.ts, docs/guide/org-admin.md |
"
- sdd/plan/plan.md. Old: "| ENT-01 | Entitlement governs the switch (tests/entitlement_switch, tests/installer/upgrade_entitlement): AC-ENT-01 with files signed by a test key, the clock moved for the notice and the end;" New: "| ENT-01 | Entitlement governs the switch (tests/entitlement_switch, tests/installer/upgrade_entitlement): AC-ENT-01 with files signed by a test key, the clock moved for the notice and the end; (revision v0.46) after the end, S exports a project that S is not a member of, and each export is recorded;"

### F. A gate request whose subject is no longer the newest (point 3 of the report of a69aef04a58c00762)

Facts: `gate2_accept` (0228) refuses an old version of a delivery with `sdd:version_superseded`, as it refuses a superseded revision with `sdd:revision_superseded`. Revision v0.43 made a gate request stale only for the second code, so a `gate2` request for an old version reads pending, and nobody can grant it. One rule in place of the one code: a gate request is stale when its subject is no longer the newest, and the same function gives the codes to the request and to the gate (DEC-248 clause 2). This follows DEC-573 (a request follows its act); no question.

Text:
- sdd/specs/sdd-first-gui/spec.md. Old: "A request of kind `gate1`, `gate2` or `acceptance` is also stale when the gate's own rule refuses its subject because a newer approved revision exists that the subject does not build on (`sdd:revision_superseded`)." New: "A request of kind `gate1`, `gate2` or `acceptance` is also stale when the gate's own rule refuses its subject because the subject is no longer the newest: a newer approved revision exists that the subject does not build on (`sdd:revision_superseded`), or, for `gate2`, a later version of the delivery exists (`sdd:version_superseded`; revision v0.46). One function gives this class of codes to the request and to the gate."
- sdd/specs/sdd-first-gui/spec.md. Old: "A pending request that is stale only because of `sdd:revision_superseded` (the stale case above) also becomes granted when its act is recorded, for example by a GOD act that sets that rule aside." New: "A pending request that is stale only because its subject is no longer the newest (the stale case above) also becomes granted when its act is recorded, for example by a GOD act that sets that rule aside."
- sdd/plan/adr/ADR-019-agent-account-inbox-runner.md. Old: "`request_state` also reads a pending `gate1`, `gate2` or `acceptance` request stale while the gate's own function would refuse its subject with `sdd:revision_superseded`;" New: "`request_state` also reads a pending `gate1`, `gate2` or `acceptance` request stale while the gate's own function would refuse its subject because the subject is no longer the newest (`sdd:revision_superseded`, and for `gate2` `sdd:version_superseded`, revision v0.46);"
- sdd/plan/adr/ADR-019-agent-account-inbox-runner.md. Old: "They also close as `granted` a pending request that reads stale only because of `sdd:revision_superseded` (the superseded reading of this point)." New: "They also close as `granted` a pending request that reads stale only because its subject is no longer the newest (the superseded reading of this point; revision v0.46 adds the later delivery version)."
- sdd/tasks/tasks.md. Old: "| T-AGT01-04 | State audit and guides: an independent agent audit of the account, the request and the grant against DEC-248, findings of medium or higher fixed before the Gate 2; the owner's guide to agent accounts and the inbox, and the approver's guide to granting | T-AGT01-01 to -03 | the audit's record; guides reviewed | QA → A | docs/guide/**, sdd/records/evidence/** |
" New: "| T-AGT01-04 | State audit and guides: an independent agent audit of the account, the request and the grant against DEC-248, findings of medium or higher fixed before the Gate 2; the owner's guide to agent accounts and the inbox, and the approver's guide to granting | T-AGT01-01 to -03 | the audit's record; guides reviewed | QA → A | docs/guide/**, sdd/records/evidence/** |
| T-AGT01-05 | A gate request whose subject is no longer the newest (revision v0.46 item F): one function gives the codes of this class (`sdd:revision_superseded`, `sdd:version_superseded`) to `request_state` and to the gate's guard; a `gate2` request reads stale when a later version of its delivery exists, and becomes granted when its act is recorded; a test of each | T-AGT01-01 | plan §6 row INB-01 | QA → A | app/supabase/migrations/*_request_newest_subject.sql, app/tests/api/approval_requests.test.ts |
"

### V. Versions and headers

ADR-016 and ADR-019: the status line names revision v0.46. Spec 0.53 to 0.54 (the version line, a "Decided for SPEC v0.54" paragraph after the one of v0.53, a source table row); tasks 0.59 to 0.60 (the version line, derives_from, a changelog row); plan 0.55 to 0.56 (the version line, derives_from); constitution 0.18 to 0.19 (the version line and the status line).

## 3. Changes to the approved subject

| File | Items |
|---|---|
| sdd/specs/sdd-first-gui/spec.md | A, B, C, D, E, F, V |
| sdd/plan/plan.md | A, C, E, V |
| sdd/tasks/tasks.md | C, D, E, F, V |
| sdd/plan/adr/ADR-016-god-record.md | B, V |
| sdd/plan/adr/ADR-019-agent-account-inbox-runner.md | F, V |
| docs/constitution.md | E (C-06, C-07), V |

## 4. The state rule (DEC-248)

| Item | States touched | Clauses |
|---|---|---|
| A | None: the text follows the build | none |
| B | Who reads the whole GOD record; an act with no approver | (1) `god_reads_record` decides the read for the view, the export and a project's entries; (2) the refusal is in `propose_god_act` only |
| C | Which acts of S are session-only | (1) one rule, and one test that holds each writing function of S to it |
| D | Whether a switch writes during a window | (1) one rule for the three switches: off writes, on does not |
| E | Who exports after the end | (1) one function lets S pass without membership, only while the module is not entitled |
| F | When a gate request is stale | (1) one function gives the class of codes to the request and to the gate (clause 2) |

## 5. Questions for Stephen, and the baseline

Answered: "Máy ghép" (items C and D): "Quy tắc, tắt được MCP (Recommended)" - DEC-592; "Xuất khi hết" (item E): "Mọi dự án (Recommended)" - DEC-593. Verbatim in sdd/records/evidence/stephen-questions-2026-12-25.md.

The Gate 1 question says in plain words: for item A, that the sentence that Stephen approved in v0.45 was wrong, that the application compares a note with more projects than it said (the project of the note, each project of the person who asks, and the writer's projects while nobody else changed the note), so it flags more, and that we propose to keep the code and correct the text; for item C, plainly, a conflict that Stephen did not see when he answered DEC-592: the decision on member keys becomes session-only, although accepted baseline D-083 and REQ-KEY-02 say today that it is not, with an option that keeps the older rule; for item E, plainly, a conflict that he did not see when he answered DEC-593: the export lets S read the content of projects that S does not belong to, so C-07 (content for members only, Stephen included) gets an exception, not only C-06, and D-013 and U-04 A get clauses, with an option that keeps C-07 (only the projects of S); constitution v0.19 is adopted with this Gate 1.

Baseline delta v0.13 (docs/product/baseline-v0.13-draft.md; merged text docs/product/baseline-v0.13.md by sdd/records/evidence/baseline/v013-merge-2026-12-25/merge_v013.py), a separate acceptance (as v0.12 was), with four additive clauses on D-083, D-070, D-013 and U-04. Our reading: without them, items C and E rest on DEC-592 and DEC-593 against an accepted baseline sentence.
- D-083: S's decision on member keys is session-only, as is each act of S that changes who has access, a secret, where data is sent or whether the installation runs (DEC-592). Today D-083 says that this decision "is not session-only".
- D-070 (v0.8 proposal 10) with D-013 and U-04 A: after the end of a module's entitlement, S exports the records of each project, also of a project that S is not a member of; this is the one exception for S to the membership rule (DEC-593). Today U-04 A says "Membership and both human gates remain unchanged", and D-013 is the source of C-07.

## 6. Items reviewed and not included

- L-9 of the review of the notes build (REQ-NOTE-01 names a tool for agents that the tool list does not give): not in this package, because the builder has not recorded it as a deviation.
- God02-outgoing-owner (PRG-4901): no text; T-GOD02-15 builds the text of revision v0.44 item M.

## 7. Path to governing and the build work (ordered, no dates; DEC-359)

1. An independent review of this candidate to 0 high, 0 medium and 0 low.
2. The review of the baseline delta v0.13 (drafted on this branch).
3. The Gate 1 question to Stephen, naming the package commit, with the adoption of constitution v0.19 and the acceptance of baseline v0.13.
4. Build after Gate 1: T-CH01-07 before the Gate 2 of SDD-CH-01; T-ENT01-06; T-AGT01-05; T-GOD02-10 merges with its texts here. Item A needs no build.

## 8. Review history

- Candidate 1: items A to F and V; not reviewed.
