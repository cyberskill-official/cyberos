---
id: REV-SDD-045
title: Revision v0.45 - change manifest (the notes as built, notes by email, the limit of the organization alert, three open items)
date: 2026-12-25
status: approved at Gate 1 (DEC-590, package c8f2be94a, scope as section 0, in one-person mode with the overrides of DEC-283); the texts of candidate 3. Spec v0.53, plan v0.55, tasks v0.59, ADR-016 and ADR-019 govern from DEC-590. Next: the builds of section 7.
derives_from: the audit of SDD-NOTE-01 (S/audit-note01.md, finding NO-13); Stephen's answer DEC-589; finding H-1 of the review of the organization alert (aaec9d80af95a7dee; S/wt-oa 20a14c224); open items inbox-constitution-path (PRG-4777), god02-mod01-merge-point (PRG-2688) and god-key-invalid-send (PRG-4219)
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/revision-v045-2026-12-25
---

# Revision v0.45 - the notes as built, notes by email, the limit of the organization alert, three open items

## 0. Id, versions and what governs until Gate 1

Id REV-SDD-045. Proposed versions: spec v0.53, plan v0.55, tasks v0.59. The branch starts from the governing commit of revision v0.44 (DEC-585, aa25ead45) and merges its review fixes (3784844f5), so spec v0.52, plan v0.54, tasks v0.58 and constitution v0.18 govern until this Gate 1. The constitution does not change.

Proposed scope for the Gate 1 verdict, only the parts that section 2 names: SDD-NOTE-01 (items A and B, T-NOTE01-03), SDD-MERGE-01 (item D, T-MERGE01-20), SDD-AGT-01 (item C, T-AGT01-02), SDD-GOD-02 (item E, ADR-016 point 3), SDD-KEYS-01 (item F, T-KEYS01-05).

Each "Old" text is quoted from the approved texts at aa25ead45, and occurs once there.

## 1. The items

| Item | What | Stephen's question | Task |
|---|---|---|---|
| A | Plan section 26 and REQ-NOTE-02 do not agree with the build (audit NO-13) | No | T-NOTE01-01 (Files only) |
| B | A customer cannot send a note to a private cyberos | DEC-589 | T-NOTE01-03 |
| C | The inbox knows the constitution by one of two paths only | No | T-AGT01-02 |
| D | The alert sees less than each change with a read-only token (H-1) | No; the baseline part is a separate question | T-MERGE01-20 |
| E | Which guard governs the GOD acts' table | No | None (text only) |
| F | A GOD act sets aside a code that the send reads again | No | T-KEYS01-05 |
| V | Versions and headers | No | None |

## 2. The change

### A and B. REQ-NOTE-02: the notes as built and notes by email

One edit of REQ-NOTE-02 holds both items, because they add two P sentences side by side. Item A is the analyst's text for finding NO-13 of the audit of SDD-NOTE-01 (S/audit-note01.md, at 5b80f50b0 of impl/state02-07-note01-2026-12-24). Item B writes Stephen's answer DEC-589 ("File xuat, gui qua email (Recommended)").

Text:
- sdd/specs/sdd-first-gui/spec.md. Old: "No GOD act sends a note (REQ-CH-06, DEC-578)." New: "No GOD act sends a note (REQ-CH-06, DEC-578). (P, revision v0.45; audit NO-13) In the application the project-content rule reads only the projects that the note names and that the person may read (REQ-ACC-04), so a line copied from another project is not flagged (R-60); and it treats every file as project content, because the application does not know a module's own files. (P, revision v0.45, DEC-589) While the origin repository of a module is private, a person outside CyberSkill cannot open an issue there. So the release names an origin only while it is public; with no origin, the send gives the export file and the address where CyberSkill receives notes by email. (P, revision v0.45, the analyst's proposal that the Gate 1 of revision v0.45 asks Stephen for) That address is a value of the release and of the installation's configuration; this repository does not hold it."

### A. Plan section 26 and T-NOTE01-01 as built (audit NO-13)

Facts (migration 0239_improvement_notes.sql and app/src/domain/notes.ts at 7dd07ae01): the preview is `note_preview`, not `preview_note(ids)`; the table has four columns more than the plan names (`edited_by`, `edited_at`, `edited_by_other`, `sent_channel`); the content rule reads the live records and keeps line digests only for attachments, in `object_line_digests`; the application has no exception for a module's own files; the rule reads only the projects of `note_sources`. The builder recorded the differences as deviations of T-NOTE01-01. A row does not change an approved text, so this item states them. REQ-NOTE-02 (B) says "file contents outside the module's own files"; the application is stricter, because it flags every file, and a stricter P text needs no baseline change. T-NOTE01-01's Files cell takes the four files of the build.

Text:
- sdd/plan/plan.md. Old: "**Planned migrations (P).** `improvement_notes.sql`." New: "**As built (P, revision v0.45; audit NO-13).** The preview is `note_preview`. `improvement_notes` also holds `edited_by`, `edited_at`, `edited_by_other` and `sent_channel` (DEC-574). The project-content rule reads the live records of the projects that `note_sources` gives for the notes, after the access rules (REQ-ACC-04), and keeps line digests only for attachments, in `object_line_digests (sha256, line_digests, left_out, read_at)`. The application does not know a module's own files, so it treats every file as project content and can flag a line of a module's own file; the kit keeps the exception. A line copied from a project that the note does not name, or that the person may not read, is not flagged (R-60).

**Notes by email (P, revision v0.45, DEC-589).** The kit reads the origin of each module and the receiving address from its release configuration, in place of a list in its source; the application reads `MODULE_NOTE_ADDRESS` (name provisional) beside `MODULE_ORIGIN`. With no origin, the send gives the export file and names the address; with no address either, it says to ask the operator. CyberSkill's release names no origin while cyberos is private. That the address is a value of the release and of the installation, and not a text of this repository, is the analyst's proposal that the Gate 1 of revision v0.45 asks Stephen for.

**Planned migrations (P).** `improvement_notes.sql`."
- sdd/tasks/tasks.md. Old: "app/tests/ui/note_preview.test.ts |" New: "app/tests/ui/note_preview.test.ts, app/src/domain/god.ts, app/src/domain/modules.ts, app/src/domain/errors.ts, app/src/config/installation.ts and the shared files that the build also changed (revision v0.45) |"
- sdd/tasks/tasks.md. Old: "; `preview_note` with the exported" New: "; `preview_note` (as built `note_preview`, revision v0.45) with the exported"

### B. Notes by email while the origin is private (DEC-589)

Facts: the kit names cyberos as the origin of sdd, evolve and core (`ORIGINS` in sdd/tools/sdd_note.py); the application reads the optional `MODULE_ORIGIN`, and with none it gives the export file only (app/src/config/installation.ts). Stephen will make cyberos private (DEC-577), so a customer cannot open an issue there. Stephen chose the export file sent by email (DEC-589). His option said only that a receiving address is necessary. That the address is a value of the release and of the installation, and that this repository does not hold it, is our proposal: REQ-NOTE-02 marks it so, and the Gate 1 question of v0.45 asks Stephen for it in plain words. REQ-NOTE-02 (B) already allows "an export file", so the baseline does not change. New task T-NOTE01-03.

Text:
- sdd/tasks/tasks.md. Old: "| T-NOTE01-02 | Notes in a repository: `sdd/tools/sdd_note.py` writing `sdd/records/notes/<module>-<n>.md` and its `send` with the same preview | none | plan §6 row NOTE-01 (kit part) | QA → A | sdd/tools/sdd_note.py, sdd/tools/test_notes.py, docs/guide/kit.md |
" New: "| T-NOTE01-02 | Notes in a repository: `sdd/tools/sdd_note.py` writing `sdd/records/notes/<module>-<n>.md` and its `send` with the same preview | none | plan §6 row NOTE-01 (kit part) | QA → A | sdd/tools/sdd_note.py, sdd/tools/test_notes.py, docs/guide/kit.md |
| T-NOTE01-03 | Notes by email while the origin is private (revision v0.45 item B, DEC-589; plan §26 "Notes by email"): the kit reads each module's origin and the receiving address from its release configuration in place of `ORIGINS`; with no origin, `send` gives the export file and names the address, or says to ask the operator; the application reads `MODULE_NOTE_ADDRESS` beside `MODULE_ORIGIN` and shows the address with the export file; a test for each with no origin and with no address; the guides say where the address is set and that it is never written in a repository (the analyst's proposal that the Gate 1 of revision v0.45 asks Stephen for) | T-NOTE01-01, T-NOTE01-02 | plan §6 row NOTE-01 | QA → A | sdd/tools/sdd_note.py, sdd/tools/test_notes.py, app/src/config/installation.ts, app/src/domain/notes.ts, app/src/app/notes/**, app/tests/api/notes.test.ts, docs/guide/kit.md, docs/guide/member.md, docs/guide/operator.md |
"
- sdd/plan/plan.md. Old: "| NOTE-01 | Notes (tests/api/notes, tests/ui/note_preview, sdd/tools/test_notes.py): AC-NOTE-01 in the application and with the kit; the network test double records no request from the installation during writing, preview and send | SDD-NOTE-01 | - |" New: "| NOTE-01 | Notes (tests/api/notes, tests/ui/note_preview, sdd/tools/test_notes.py): AC-NOTE-01 in the application and with the kit; the network test double records no request from the installation during writing, preview and send; (revision v0.45) with no origin, the export file and the receiving address, and with no address, the sentence to ask the operator; a line of a project that the note does not name is not flagged | SDD-NOTE-01 | - |"

### C. The constitution in the inbox (inbox-constitution-path, PRG-4777)

Facts (aa25ead45): any admitted person or current agent account raises an `approved_text_change` through `POST /api/v1/requests` (route.ts, `raiseRequest`); no tool raises it by itself. `raise_request` (0166, schema snapshot) refuses without `constitution: true` only the one path `sdd/constitution.md`; revision v0.43 added `docs/constitution.md` to ADR-019, and that is not built. The application keeps a project as records and never reads the project's sdd.toml, so the database cannot read the path from there. One rule that both sides can check: the constitution is the file named `constitution.md`, in any case. The kit refuses a `[approved] paths` list in which no entry has that name (`check_values`); the order of the list keeps no meaning (docs/guide/kit.md; status.py and governed_paths.py read it as a set), so no project that is right today fails. The database checks only the file name of the path. This replaces the list of two paths. Two cases stay with the project's approver, and ADR-019 names them: a path that names the folder that holds the constitution, and a project whose kit is older than the check. A path that only has the name, for example a Spec Kit projection's `.specify/memory/constitution.md`, also goes to S: the rule can send more changes to S, never fewer. The item closes with this text; the build is T-AGT01-02's new sentence.

Text:
- sdd/plan/adr/ADR-019-agent-account-inbox-runner.md. Old: "(`constitution: true`; revision v0.43: `raise_request` refuses a change to `sdd/constitution.md` or `docs/constitution.md` that does not carry `constitution: true`, so a project that keeps the constitution at either path sends the change to S)" New: "(`constitution: true`; revision v0.45, in place of the two paths of revision v0.43: the constitution of a project is the entry of `[approved] paths` in its sdd.toml whose file name is `constitution.md`, in any case; so `raise_request` refuses a change to a path with that file name, in any folder and any case, without `constitution: true`, and the kit refuses a list in which no entry has that file name. Two cases stay with the project's approver: a request whose path names a folder that holds the constitution, and a request from a project whose kit is older than this check)"
- sdd/tasks/tasks.md. Old: "so it is a dangerous pull request | T-AGT01-01, T-MERGE01-07 |" New: "so it is a dangerous pull request. (tasks v0.59, revision v0.45) A new migration makes `raise_request` refuse an `approved_text_change` whose path has the file name `constitution.md`, in any folder and any case, without `constitution: true` (ADR-019 point 2); `check_values` of `sdd/tools/sdd_config.py` refuses an `[approved] paths` list in which no entry has the file name `constitution.md`, in any case, and docs/guide/kit.md says so; a test of each | T-AGT01-01, T-MERGE01-07 |"
- sdd/tasks/tasks.md. Old: "app/tests/db/request_grants_immutable.test.ts, sdd/tools/governed_paths.py, sdd/tools/test_governed_paths.py |" New: "app/tests/db/request_grants_immutable.test.ts, sdd/tools/governed_paths.py, sdd/tools/test_governed_paths.py, sdd/tools/sdd_config.py, sdd/tools/test_sdd_config.py, app/supabase/migrations/*_inbox_constitution_name.sql, docs/guide/kit.md (tasks v0.59) |"

### D. The limit of the organization alert's read-only token (finding H-1 of aaec9d80af95a7dee)

Facts (S/wt-oa 504137327, sdd/tools/org_alert.py; sources in its pull request text): the read-only token has organization "Members" read and repository "Metadata" read. GitHub gives the organization's list of rulesets only to Administration write, and a bypass list only to a token with write access to the ruleset. So the tool reads each ruleset through each repository (`includes_parents=true`). Plan section 31 item 3 and T-MERGE01-20 say that the alert opens an issue for each change; with this token a ruleset that applies to no readable repository is not in the read, a ruleset that is not active may not be, and a bypass change shows only through a new `updated_at`. The code opens `ruleset-removed` when a ruleset leaves the read and `ruleset-hidden-change` for a new `updated_at` with no visible change. The text says this limit with the code's names. R-74 (baseline v0.11) names "the scheduled read of proposal 8" as a mitigation; that stays true, and its residual goes into the baseline delta v0.12 (a separate question for Stephen).

Text:
- sdd/plan/plan.md. Old: "It does not use the organization audit log API, which needs GitHub Enterprise Cloud, so it needs no plan change (the mechanism is a scheduled read: Q24 A, DEC-503)." New: "It does not use the organization audit log API, which needs GitHub Enterprise Cloud, so it needs no plan change (the mechanism is a scheduled read: Q24 A, DEC-503). (P, revision v0.45) The token has organization "Members" read and repository "Metadata" read only. So the workflow reads each ruleset through the repositories (`includes_parents=true`): a ruleset that applies to no repository that it can read is not in the read, and a ruleset that is not active may not be. When a ruleset leaves the read, the workflow opens a `ruleset-removed` issue. It cannot read a bypass list, so for a ruleset with a new `updated_at` and no visible change it opens a `ruleset-hidden-change` issue; before the grant, Stephen's test of the token shows whether a change of the bypass list alone sets a new `updated_at`."
- sdd/tasks/tasks.md. Old: "that compares the organization's rulesets, owners, members and repositories with the last read and opens an issue for each change; a test with a recorded read." New: "that compares the organization's rulesets, owners, members and repositories with the last read and opens an issue for each change; a test with a recorded read. (P, revision v0.45) The token has organization "Members" read and repository "Metadata" read only. So the workflow reads each ruleset through the repositories (`includes_parents=true`): a ruleset that applies to no repository that it can read is not in the read, and a ruleset that is not active may not be. When a ruleset leaves the read, the workflow opens a `ruleset-removed` issue. It cannot read a bypass list, so for a ruleset with a new `updated_at` and no visible change it opens a `ruleset-hidden-change` issue; before the grant, Stephen's test of the token shows whether a change of the bypass list alone sets a new `updated_at`. A test with a recorded read of a ruleset with a new `updated_at` and no visible change."

### E. The GOD and module guards (god02-mod01-merge-point, PRG-2688)

Facts (aa25ead45): `module_write_allowed` (0144, schema snapshot) accepts an owner-session writer by the session's role alone, and guards only the record kinds of a switchable module (`module_record_kinds`). `god_acts` is a core table (app/src/domain/modules.ts, the core's list), so that check never runs on it. `god_acts_guard` (0148, 0151) accepts the insert of the restore only with the mark `restore`, the owner's role and the declared writer `restore`. So each guard governs its own tables, and neither reads the other. `god_acts` has four triggers; none is `module_record_guard`. Revision v0.43 found no text needed; this item states the rule in ADR-016 point 3, so the item closes. The code low that some functions select the applying act inline (revision v0.43 section 8) stays in the lows plan.

Text:
- sdd/plan/adr/ADR-016-god-record.md. Old: "`DELETE` and every other update are refused, so a direct write by `service_role` cannot set `state` or `applying_txid` (review round 2, N6)." New: "`DELETE` and every other update are refused, so a direct write by `service_role` cannot set `state` or `applying_txid` (review round 2, N6). (Revision v0.45) The guard of a table decides alone which writers it accepts: `module_write_allowed` (ADR-014 point 4) guards the record kinds of a switchable module. `god_acts`, a core table, has no `module_record_guard` trigger; its own guard `god_acts_guard` decides, and it accepts the insert of the restore only when the transaction carries the mark `restore`, the session's role is a member of the table owner's role and `restore` is a declared core writer."

### F. A set-aside that the send reads again (god-key-invalid-send, PRG-4219)

Decided, with a reason: REQ-KEY-06 states the reservation of a request refused `key_invalid` (revision v0.35) and the effect of a GOD act that sets aside `sdd:key_invalid`, `sdd:ai_paused` or `sdd:profile_unavailable` (revision v0.43, item F): the check before the send (`cloud_job_refusal`, schema snapshot) reads `inference_request_refusal` and the key's state again and refuses. The open part was the build of the statement line, which only a scratch lows plan named. T-KEYS01-05 now names it with one rule in place of the list of three codes: the codes, through `inference_refusal_code`, of the reasons that `cloud_job_refusal` returns, less the codes that no GOD act sets aside (`sdd:requester_not_member` and `sdd:key_unavailable` are on the never list of god.ts). The item closes with this text.

Text:
- sdd/tasks/tasks.md. Old: "the discovery screen names the reason and keeps manual work | T-KEYS01-02, T-KEYS01-03, T-KEYS01-04 |" New: "the discovery screen names the reason and keeps manual work. (tasks v0.59, revision v0.45) The statement of the risks of a GOD act that sets aside a code that the check before the send (`cloud_job_refusal`) reads again says that the send still refuses the request (REQ-KEY-06, ADR-010 point 4, revision v0.43); `god.ts` marks each such code once, and a test holds the marks equal to the codes, through `inference_refusal_code`, of the reasons that `cloud_job_refusal` returns, less the codes that no GOD act sets aside | T-KEYS01-02, T-KEYS01-03, T-KEYS01-04 |"

### V. Versions and headers

ADR-016 and ADR-019: the status line names revision v0.45. Spec 0.52 to 0.53 (the version line, a "Decided for SPEC v0.53" paragraph after the one of v0.52, a source table row); tasks 0.58 to 0.59 (the version line, derives_from, a changelog row); plan 0.54 to 0.55 (the version line, derives_from).

## 3. Changes to the approved subject

| File | Items |
|---|---|
| sdd/specs/sdd-first-gui/spec.md | A, B, V |
| sdd/plan/plan.md | A, B, D, V |
| sdd/tasks/tasks.md | A, B, C, D, F, T-NOTE01-03, V |
| sdd/plan/adr/ADR-016-god-record.md | E, V |
| sdd/plan/adr/ADR-019-agent-account-inbox-runner.md | C, V |

## 4. The state rule (DEC-248)

| Item | States touched | Clauses |
|---|---|---|
| A | None: the text follows the build | none |
| B | The origin and the receiving address | (1) each declared once, in the release configuration and the installation's configuration; (4) with neither, the send says to ask the operator |
| C | The constitution's path | (1) one rule, the file name `constitution.md` in any case; the kit and the database check the same name |
| D | None: the text states what the alert sees | none |
| E | None: the text states the built guards | none |
| F | The codes that the send reads again | (1) derived: `god.ts` marks them, and a test holds the marks equal to `cloud_job_refusal` |

## 5. Questions for Stephen

Asked by the coordinator on 2026-12-25 (AskUserQuestion toolu_01GzDTBcLbMdWSPf69bZTvpY, answered 12:31:01 +07; verbatim in sdd/records/evidence/stephen-questions-2026-12-25.md): "Gửi góp ý" (item B): "File xuất, gửi qua email (Recommended)" - DEC-589.

The Gate 1 question says in plain words: for item A, that the application flags a line of a module's own file and does not flag a line copied from a project that the note does not name; for item B, our proposal, which Stephen did not decide in DEC-589, that the address is set at release and install and is not written in the repository; for item C, that a change to any file named constitution.md goes to Stephen, and the two cases that stay with the project's approver; for item D, what the alert does not see.

The baseline delta v0.12 (D-065 and D-082 of revision v0.44, and R-74 for item D) is a separate question.

## 6. Items reviewed and not included

None. Candidate 2 adds items C, E and F for the three open items of candidate 1.

## 7. Path to governing and the build work (ordered, no dates; DEC-359)

1. An independent review of candidate 2 to 0 high, 0 medium and 0 low.
2. The Gate 1 question to Stephen, naming the package commit.
3. Build after Gate 1: T-NOTE01-03; the deviation rows of T-NOTE01-01 point to item A; T-MERGE01-20 with the sentence of item D; T-AGT01-02 with the sentence of item C (a dangerous pull request); T-KEYS01-05 with the sentence of item F. Item E needs no build.

## 8. Review history

- Candidate 1: items A, B and D written; not reviewed.
- Candidate 2 (0f29f5200): items C, E and F after a read of the code; the address sentence of item B marked as the analyst's proposal. Review a45ee3f606dca681e: 0 high, 3 medium, 7 low.
- Candidate 3: M-1 (F: the codes through `inference_refusal_code`, less the never list), M-2 and L-1 (C: the kit refuses only a list with no entry named constitution.md, in any case; the order keeps no meaning), M-3 and L-4 (D: the code's names `ruleset-removed` and `ruleset-hidden-change`, source S/wt-oa 504137327), L-2 (C: Files cell), L-3 (C: the two cases that stay with the project's approver), L-5 (A: the shared files; `note_preview`), L-6 (B: the proposal tag in plan and T-NOTE01-03), L-7 (E: no `module_record_guard` trigger); not reviewed.
- The review of candidate 3 at c8f2be94a: 0 high, 0 medium, 0 low. Gate 1 approved it (DEC-590).

## 9. The Gate 1 question (Vietnamese, as Stephen saw it)

Two questions of one AskUserQuestion call in the coordinator session (toolu_01NSbBvVX5tWok5STV4t6xjY), shown 13:39:29 and answered 14:03:20 +07 on 2026-12-25, with two more questions of the same call (the acceptance of baseline v0.12, DEC-591, and the paired devices, DEC-592); each Gate 1 answer: Duyệt (Recommended) (DEC-590). The first question began with a paragraph on pull request 740. The verbatim text, with the options, is in sdd/records/evidence/stephen-questions-2026-12-25.md.
