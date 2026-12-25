---
id: REV-SDD-045
title: Revision v0.45 - change manifest (the notes as built, notes by email, the limit of the organization alert)
date: 2026-12-25
status: draft, candidate 1, not reviewed. The DEC and PRG numbers of this branch are provisional until it merges (DEC-178).
derives_from: the audit of SDD-NOTE-01 (S/audit-note01.md, finding NO-13); Stephen's answer DEC-589; finding H-1 of the review of the organization alert (aaec9d80af95a7dee; S/wt-oa 20a14c224)
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/revision-v045-2026-12-25
---

# Revision v0.45 - the notes as built, notes by email, the limit of the organization alert

## 0. Id, versions and what governs until Gate 1

Id REV-SDD-045. Proposed versions: spec v0.53, plan v0.55, tasks v0.59. The branch starts from the governing commit of revision v0.44 (DEC-585, aa25ead45), so spec v0.52, plan v0.54, tasks v0.58 and constitution v0.18 govern until this Gate 1. The constitution does not change.

Proposed scope for the Gate 1 verdict, only the parts that section 2 names: SDD-NOTE-01 (items A and B, T-NOTE01-03), SDD-MERGE-01 (item D, T-MERGE01-20).

Each "Old" text is quoted from the approved texts at aa25ead45, and occurs once there.

## 1. The items

| Item | What | Stephen's question | Task |
|---|---|---|---|
| A | Plan section 26 and REQ-NOTE-02 do not agree with the build (audit NO-13) | No | T-NOTE01-01 (Files only) |
| B | A customer cannot send a note to a private cyberos | DEC-589 | T-NOTE01-03 |
| D | The alert sees less than each change with a read-only token (H-1) | No; the baseline part is a separate question | T-MERGE01-20 |
| V | Versions and headers | No | None |

## 2. The change

### A and B. REQ-NOTE-02: the notes as built and notes by email

One edit of REQ-NOTE-02 holds both items, because they add two P sentences side by side. Item A is the analyst's text for finding NO-13 of the audit of SDD-NOTE-01 (S/audit-note01.md, at 5b80f50b0 of impl/state02-07-note01-2026-12-24). Item B writes Stephen's answer DEC-589 ("File xuat, gui qua email (Recommended)").

Text:
- sdd/specs/sdd-first-gui/spec.md. Old: "No GOD act sends a note (REQ-CH-06, DEC-578)." New: "No GOD act sends a note (REQ-CH-06, DEC-578). (P, revision v0.45; audit NO-13) In the application the project-content rule reads only the projects that the note names and that the person may read (REQ-ACC-04), so a line copied from another project is not flagged (R-60); and it treats every file as project content, because the application does not know a module's own files. (P, revision v0.45, DEC-589) While the origin repository of a module is private, a person outside CyberSkill cannot open an issue there. So the release names an origin only while it is public; with no origin, the send gives the export file and the address where CyberSkill receives notes by email. That address is a value of the release and of the installation's configuration, never a text of this repository."

### A. Plan section 26 and T-NOTE01-01 as built (audit NO-13)

Facts (migration 0239_improvement_notes.sql and app/src/domain/notes.ts at 7dd07ae01): the preview is `note_preview`, not `preview_note(ids)`; the table has four columns more than the plan names (`edited_by`, `edited_at`, `edited_by_other`, `sent_channel`); the content rule reads the live records and keeps line digests only for attachments, in `object_line_digests`; the application has no exception for a module's own files; the rule reads only the projects of `note_sources`. The builder recorded the differences as deviations of T-NOTE01-01. A row does not change an approved text, so this item states them. REQ-NOTE-02 (B) says "file contents outside the module's own files"; the application is stricter, because it flags every file, and a stricter P text needs no baseline change. T-NOTE01-01's Files cell takes the four files of the build.

Text:
- sdd/plan/plan.md. Old: "**Planned migrations (P).** `improvement_notes.sql`." New: "**As built (P, revision v0.45; audit NO-13).** The preview is `note_preview`. `improvement_notes` also holds `edited_by`, `edited_at`, `edited_by_other` and `sent_channel` (DEC-574). The project-content rule reads the live records of the projects that `note_sources` gives for the notes, after the access rules (REQ-ACC-04), and keeps line digests only for attachments, in `object_line_digests (sha256, line_digests, left_out, read_at)`. The application does not know a module's own files, so it treats every file as project content and can flag a line of a module's own file; the kit keeps the exception. A line copied from a project that the note does not name, or that the person may not read, is not flagged (R-60).

**Notes by email (P, revision v0.45, DEC-589).** The kit reads the origin of each module and the receiving address from its release configuration, in place of a list in its source; the application reads `MODULE_NOTE_ADDRESS` (name provisional) beside `MODULE_ORIGIN`. With no origin, the send gives the export file and names the address; with no address either, it says to ask the operator. CyberSkill's release names no origin while cyberos is private.

**Planned migrations (P).** `improvement_notes.sql`."
- sdd/tasks/tasks.md. Old: "app/tests/ui/note_preview.test.ts |" New: "app/tests/ui/note_preview.test.ts, app/src/domain/god.ts, app/src/domain/modules.ts, app/src/domain/errors.ts, app/src/config/installation.ts (revision v0.45: the files of the build) |"

### B. Notes by email while the origin is private (DEC-589)

Facts: the kit names cyberos as the origin of sdd, evolve and core (`ORIGINS` in sdd/tools/sdd_note.py); the application reads the optional `MODULE_ORIGIN`, and with none it gives the export file only (app/src/config/installation.ts). Stephen will make cyberos private (DEC-577), so a customer cannot open an issue there. Stephen chose the export file sent by email (DEC-589) and gives the address later; the repository never holds it. REQ-NOTE-02 (B) already allows "an export file", so the baseline does not change. New task T-NOTE01-03.

Text:
- sdd/tasks/tasks.md. Old: "| T-NOTE01-02 | Notes in a repository: `sdd/tools/sdd_note.py` writing `sdd/records/notes/<module>-<n>.md` and its `send` with the same preview | none | plan §6 row NOTE-01 (kit part) | QA → A | sdd/tools/sdd_note.py, sdd/tools/test_notes.py, docs/guide/kit.md |
" New: "| T-NOTE01-02 | Notes in a repository: `sdd/tools/sdd_note.py` writing `sdd/records/notes/<module>-<n>.md` and its `send` with the same preview | none | plan §6 row NOTE-01 (kit part) | QA → A | sdd/tools/sdd_note.py, sdd/tools/test_notes.py, docs/guide/kit.md |
| T-NOTE01-03 | Notes by email while the origin is private (revision v0.45 item B, DEC-589; plan §26 "Notes by email"): the kit reads each module's origin and the receiving address from its release configuration in place of `ORIGINS`; with no origin, `send` gives the export file and names the address, or says to ask the operator; the application reads `MODULE_NOTE_ADDRESS` beside `MODULE_ORIGIN` and shows the address with the export file; a test for each with no origin and with no address; the guides say where the address is set and that it is never written in a repository | T-NOTE01-01, T-NOTE01-02 | plan §6 row NOTE-01 | QA → A | sdd/tools/sdd_note.py, sdd/tools/test_notes.py, app/src/config/installation.ts, app/src/domain/notes.ts, app/src/app/notes/**, app/tests/api/notes.test.ts, docs/guide/kit.md, docs/guide/member.md, docs/guide/operator.md |
"
- sdd/plan/plan.md. Old: "| NOTE-01 | Notes (tests/api/notes, tests/ui/note_preview, sdd/tools/test_notes.py): AC-NOTE-01 in the application and with the kit; the network test double records no request from the installation during writing, preview and send | SDD-NOTE-01 | - |" New: "| NOTE-01 | Notes (tests/api/notes, tests/ui/note_preview, sdd/tools/test_notes.py): AC-NOTE-01 in the application and with the kit; the network test double records no request from the installation during writing, preview and send; (revision v0.45) with no origin, the export file and the receiving address, and with no address, the sentence to ask the operator; a line of a project that the note does not name is not flagged | SDD-NOTE-01 | - |"

### D. The limit of the organization alert's read-only token (finding H-1 of aaec9d80af95a7dee)

Facts (S/wt-oa 20a14c224, PRG-4904 there; sources in its pull request text): the read-only token has organization "Members" read and repository "Metadata" read. GitHub gives the organization's list of rulesets only to Administration write, and a bypass list only to a token with write access to the ruleset. So the tool reads each ruleset through each repository (`includes_parents=true`). Plan section 31 item 3 and T-MERGE01-20 say that the alert opens an issue for each change; with this token it does not see a ruleset that is not active or that applies to no readable repository, and sees a bypass change only through a new `updated_at`. The text says this limit. R-74 (baseline v0.11) names "the scheduled read of proposal 8" as a mitigation; that stays true, and its residual goes into the baseline delta v0.12 (a separate question for Stephen).

Text:
- sdd/plan/plan.md. Old: "It does not use the organization audit log API, which needs GitHub Enterprise Cloud, so it needs no plan change (the mechanism is a scheduled read: Q24 A, DEC-503)." New: "It does not use the organization audit log API, which needs GitHub Enterprise Cloud, so it needs no plan change (the mechanism is a scheduled read: Q24 A, DEC-503). (P, revision v0.45) The token has organization "Members" read and repository "Metadata" read only. So the workflow reads each ruleset through the repositories (`includes_parents=true`), and it does not see a ruleset that is not active or that applies to no repository that it can read. It cannot read a bypass list, so it reports a ruleset with a new `updated_at` as "changed, detail not visible with this token"; before the grant, Stephen's test of the token shows whether a change of the bypass list alone sets a new `updated_at`."
- sdd/tasks/tasks.md. Old: "that compares the organization's rulesets, owners, members and repositories with the last read and opens an issue for each change; a test with a recorded read." New: "that compares the organization's rulesets, owners, members and repositories with the last read and opens an issue for each change; a test with a recorded read. (P, revision v0.45) The token has organization "Members" read and repository "Metadata" read only. So the workflow reads each ruleset through the repositories (`includes_parents=true`), and it does not see a ruleset that is not active or that applies to no repository that it can read. It cannot read a bypass list, so it reports a ruleset with a new `updated_at` as "changed, detail not visible with this token"; before the grant, Stephen's test of the token shows whether a change of the bypass list alone sets a new `updated_at`. A test with a recorded read of a ruleset with a new `updated_at`."

### V. Versions and headers

Spec 0.52 to 0.53 (the version line, a "Decided for SPEC v0.53" paragraph after the one of v0.52, a source table row); tasks 0.58 to 0.59 (the version line, derives_from, a changelog row); plan 0.54 to 0.55 (the version line, derives_from).

## 3. Changes to the approved subject

| File | Items |
|---|---|
| sdd/specs/sdd-first-gui/spec.md | A, B, V |
| sdd/plan/plan.md | A, B, D, V |
| sdd/tasks/tasks.md | A, B, D, T-NOTE01-03, V |

## 4. The state rule (DEC-248)

| Item | States touched | Clauses |
|---|---|---|
| A | None: the text follows the build | none |
| B | The origin and the receiving address | (1) each declared once, in the release configuration and the installation's configuration; (4) with neither, the send says to ask the operator |
| D | None: the text states what the alert sees | none |

## 5. Questions for Stephen

Asked by the coordinator on 2026-12-25 (AskUserQuestion toolu_01GzDTBcLbMdWSPf69bZTvpY, answered 12:31:01 +07; verbatim in sdd/records/evidence/stephen-questions-2026-12-25.md): "Gửi góp ý" (item B): "File xuất, gửi qua email (Recommended)" - DEC-589.

The Gate 1 question says in plain words: for item A, that the application flags a line of a module's own file and does not flag a line copied from a project that the note does not name; for item B, that the address is set at release and install and never written in the repository; for item D, what the alert does not see.

The baseline delta v0.12 (D-065 and D-082 of revision v0.44, and R-74 for item D) is a separate question.

## 6. Items reviewed and not included in candidate 1

- inbox-constitution-path (PRG-4777): revision v0.43 makes `raise_request` refuse a change to `sdd/constitution.md` or `docs/constitution.md` without `constitution: true`. A project that keeps its constitution at a third path (the first path of `[approved] paths` in its sdd.toml) is still not protected. The fix needs a read of who raises an `approved_text_change` and whether the raiser knows the project's paths. Candidate 2 settles it after that read.
- god02-mod01-merge-point (PRG-2688): which check governs, 0144's owner-session check or 0148's `god_acts_guard`. Candidate 2 settles it after a read of the two migrations against ADR-014 and ADR-016.
- god-key-invalid-send (PRG-4219): a key in the state `invalid` and its reservation (REQ-KEY-06, T-KEYS01-05). Candidate 2 decides it or closes it with a reason.

## 7. Path to governing and the build work (ordered, no dates; DEC-359)

1. Candidate 2 with the items of section 6, then an independent review to 0 high, 0 medium and 0 low.
2. The Gate 1 question to Stephen, naming the package commit.
3. Build after Gate 1: T-NOTE01-03; the deviation rows of T-NOTE01-01 point to item A; T-MERGE01-20 with the sentence of item D.

## 8. Review history

- Candidate 1: items A, B and D written; not reviewed.
