---
id: REV-SDD-036
title: Revision v0.36 - change manifest (the CyberOS product part of the study of three outside repositories, DEC-543; the result value not run, DEC-546; the failed deploy in diagnostics, DEC-544)
date: 2026-12-23
status: candidate 1, draft; not reviewed. Section 2 gives the exact old and new text of each change; section 3 lists the files and the inserted rows.
derives_from: DEC-543, DEC-544 and DEC-546 (Stephen's answers of 2026-12-23, verbatim in sdd/records/evidence/stephen-questions-2026-12-23.md); the study of caveman, ponytail and i-have-adhd (second reading at high effort, takes T11 to T14, as the coordinator relayed it); spec v0.44, plan v0.49, tasks v0.49 (governing by DEC-542); REV-SDD-035
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/revision-v036-2026-12-23
---

# Revision v0.36 - the CyberOS product part of the study of three outside repositories

This branch is made from af6397364 (analyst/revision-v035-2026-12-17, pull request #725, which holds revision v0.35 and DEC-542). Line numbers of the approved texts are at af6397364. Each quoted old text occurs once in its file there, at the point where its change applies. If pull request #725 changes an approved text before it merges, this manifest is checked again against its final head.

## 0. Id, versions and what governs until Gate 1

The id is REV-SDD-036 and the version is v0.36. This revision states three answers of Stephen of 2026-12-23: the CyberOS product part of the study (DEC-543), the value not run in the result file (DEC-546) and the statement of a failed deploy in the diagnostics (DEC-544). It adds no baseline decision. It does not change the constitution, the architecture or an ADR. The texts it would make are spec v0.45, plan v0.50 and tasks v0.50. It adds three tasks: T-PILOT01-11, T-PILOT01-12 and T-DIST01-13.

Until Stephen approves the package of this revision at Gate 1, nothing changes. Scope of the Gate 1: SDD-PILOT-01 (REQ-HND-03, plan section 11 and row 51; T-PILOT01-11 and T-PILOT01-12) and SDD-DIST-01 (REQ-DIST-08, plan row DIST-04; T-DIST01-13).

## 1. The items

| Item | Open item | Texts | Source | Proposed |
|---|---|---|---|---|
| R1. A result for a check that nobody ran | - (DEC-546) | plan section 11, row 51; T-PILOT01-11 | study T12; DEC-546 | schema `sdd-result/2` with four values; the database stores not_applicable apart from not_run; rows stored before the change are marked and shown as either |
| R2. No pre-filled result | - | plan section 11, row 51; T-PILOT01-11 | study T11 | the template and the form choose no result; the import refuses an unfilled slot |
| R3. Working rules in the handoff | - (DEC-543) | spec REQ-HND-03; plan row 51; T-PILOT01-12 | study T13; DEC-543 | three rules in HANDOFF.md and handoff.json |
| R4. The failed deploy in the diagnostics | installer-release-version (its deployed build part) | spec REQ-DIST-08; plan row DIST-04; T-DIST01-13 | DEC-544; audit 2026-11-10 defect #9 | diagnostics read the operator's upgrade report and state which application serves |
| V. Versions | - | spec, plan, tasks headers; spec Decided paragraph and trace row; tasks package row | the package form of v0.35 | spec v0.45, plan v0.50, tasks v0.50 |

## 2. The change

### R1. A result for a check that nobody ran (DEC-546)

The problem. The result file of schema `sdd-result/1` gives each check pass, fail or not-applicable (plan.md:452). The import stores the file's not-applicable as not_run (app/src/handoff/result.ts:4 and :72, reading RV9-01), and the database allows pass, fail and not_run only (`evidence_items_result_check`, app/supabase/migrations/0016_deliveries_submissions.sql:52). The result form offers pass, fail and "not run" (SubmitForm.tsx:146). So an agent has no value for a check it did not run, and a row of not_run can mean either thing.

What holds already and does not change. At Gate 2 only pass counts as passing evidence: `submission_blockers` gives "criterion X has no passing evidence" for a criterion with no evidence item of result pass (app/supabase/schema.snapshot.sql:17244-17247), and acceptance also needs each criterion assessed satisfied by the evidence reviewer (acceptance_blockers_unscoped, schema.snapshot.sql:2743-2750). C-12 requires every required criterion satisfied, with no waiver other than a recorded GOD override. So a check that did not run never counts as passed, now and after this revision, and a criterion that does not apply also blocks acceptance: the way out is a new revision of the package that removes the criterion, or a recorded GOD override (C-32).

Decision (DEC-546, "Thêm 'chưa chạy' (Recommended)"). A separate value for a check that nobody ran. The analyst's choices of section 6 fill the rest: the schema version, the old files and the stored rows.

Proposed text.
- plan.md:452. Old: "**Result file `sdd-result.json`, schema `sdd-result/1` (REQ-J05-06, AC-51).** One JSON object, UTF-8: `schema` ("sdd-result/1");" New: "**Result file `sdd-result.json`, schema `sdd-result/2` (REQ-J05-06, AC-51; revision v0.36, DEC-546).** One JSON object, UTF-8: `schema` ("sdd-result/2");" Source: DEC-546; app/src/handoff/result.ts:7 (RESULT_SCHEMA).
- plan.md:452. Old: "`evidence` (one entry per criterion: `criterion_id`, `result` pass, fail or not-applicable, `summary`, optional `attachments` as `{path, sha256}` the person then attaches). Unknown fields are refused." New: "`evidence` (one entry per criterion: `criterion_id`, `result` pass, fail, not-run or not-applicable, `summary`, optional `attachments` as `{path, sha256}` the person then attaches). Unknown fields are refused. (Revision v0.36, DEC-546) The values of `result`: pass, the check ran and passed; fail, the check ran and failed; not-run, nobody ran the check; not-applicable, the agent states that the check does not apply to this work. `sdd-result/2` differs from `sdd-result/1` only in these values. The import refuses a file of `sdd-result/1` with the reason that the schema is retired and that the person exports the handoff again or fills the form by hand, because a not-applicable of `sdd-result/1` can also mean not run. The template that the handoff prints leaves each `result` empty. The import refuses an evidence entry with no result, and a `delivered_commit`, a `tool` or a `summary` that is still the slot text of the template. The result form starts each criterion with no result chosen and refuses to submit a criterion that has a summary and no result. The database stores pass, fail, not_run and not_applicable (`evidence_items_result_check`, in one migration that also changes the submission function's check of the value); the file's not-run is stored as not_run and its not-applicable as not_applicable. A row stored before that migration keeps not_run, which then meant either value (reading RV9-01): the migration marks each such row in a new column, `evidence_items.result_schema` (1 on each row that exists when it runs, 2 on each later row), which no submission digest includes, and the screens show such a row as "not run or not applicable (recorded before revision v0.36)". The screens name each value in words, not as its stored code. At submission each value is the submitter's claim and is accepted. At Gate 2 only pass is passing evidence: a criterion whose evidence is fail, not-run or not-applicable is a blocker, as before (C-12); a criterion that does not apply needs a new revision of the package or a recorded GOD override (C-32)." Source: DEC-546; app/src/handoff/result.ts:4, :72; app/supabase/migrations/0016_deliveries_submissions.sql:52; submission_blockers (schema.snapshot.sql:17244-17247); C-12.

### R2. No pre-filled result (study T11)

The problem. `resultTemplate` gives each criterion `result: "pass"` and the slots `"<commit id>"`, `"<agent label>"` and `"<what was observed>"` (app/src/handoff/result.ts:28-32). `parseResultFile` accepts each slot: `delivered_commit` must be printable ASCII and not empty, `tool` and `summary` must be text (result.ts:59-64 and :72). The result form starts each criterion at pass (SubmitForm.tsx:23). An agent that returns the template unchanged gives pass for every check, and only the person's own check stops it. The coordinator read the code and confirms this; the analyst read it too.

Does AC-51 cover the fix? No. AC-51 (spec.md:414) refuses a file "not matching the schema", and plan section 11 defines `delivered_commit` as printable ASCII and `result` as one of three values: the unchanged template matches the schema, so AC-51 as written does not refuse it. The form's start value is outside AC-51 (AC-15 covers the form, spec.md:379, and says nothing of a start value). So the fix needs text, and it is in this revision with R1, in plan section 11 (R1's new text above) and in row 51.

Proposed text.
- plan.md:278. Old: "a file for another package or revision, or off the schema, is refused with the reason (T-PILOT01-05) | SDD-PILOT-01 (T-PILOT01-05) | — |" New: "a file for another package or revision, or off the schema, is refused with the reason (T-PILOT01-05); (revision v0.36, DEC-546) a file of `sdd-result/1`, the unchanged template of the handoff, an entry with no result and a slot of the template left in `delivered_commit`, `tool` or a `summary` are each refused with the reason; each of the four values is stored as section 11 states and shown in words; a row stored before the migration shows as not run or not applicable; Gate 2 is refused for a criterion whose only evidence is not-run or not-applicable; the result form starts with no result chosen and refuses to submit a criterion with a summary and no result (T-PILOT01-11); HANDOFF.md and handoff.json carry the three working rules of REQ-HND-03 (T-PILOT01-12) | SDD-PILOT-01 (T-PILOT01-05, T-PILOT01-11, T-PILOT01-12) | — |" Source: DEC-546; study T11 and T13; app/src/handoff/result.ts:28-32, :59-64; SubmitForm.tsx:23.

### R3. Working rules in the handoff (study T13, DEC-543)

The check against REQ-HND-01 to REQ-HND-03 (spec.md:242-244). REQ-HND-01 makes the handoff ordinary files with a copyable prompt; REQ-HND-02 lists what a switch of tools keeps; REQ-HND-03 lists what the handoff bundle adds: the approved source, the bounded files, the required checks, the authorization, the attempts and open findings, the references and the expected return fields. None of the three names rules for how the agent works. The five rules that `render.ts` prints today (app/src/handoff/render.ts:47-51) restate C-13, C-15, C-19 and the last sentence of REQ-HND-02, so they need no text of their own. The three proposed rules are new guidance in every handoff, paid in tokens on the customer's key, so they need text: REQ-HND-03 gets one sentence, and row 51 tests it (R2 above).

The three rules, as the study gives them, checked against the approved text. The first is the handoff part of DEC-543 (rule 1 of the question: the smallest change that is enough, with no cut to security or checks), in two lines. The third uses the value of DEC-546: the study's text says pass only for a check that ran; this revision adds that not-run is the value for a check that did not run. None of them conflicts with REQ-HND-01 to REQ-HND-03, C-13 (anything outside the bounded scope is a proposal) or C-12.

Proposed text.
- spec.md:244. Old: "it does not clone every external repository. [§6 handoff artifact]" New: "it does not clone every external repository. (Revision v0.36, DEC-543 and DEC-546) Its rules for the agent include three working rules: make the smallest change that completes the tasks in scope, and use what the repository has before you add new code; do not remove or weaken validation, authorization, security, protection against data loss, error handling or accessibility; in the result file give pass only for a check that you ran and saw pass, give not-run for a check that you did not run, and say in the summary what you ran and what you saw. [§6 handoff artifact; DEC-543; DEC-546]" Source: DEC-543 (rule 1 of the question); DEC-546; study T13; app/src/handoff/render.ts:47-51, :73.

### R4. The failed deploy in the diagnostics (DEC-544)

The problem. After an upgrade that failed to deploy, the database is at the new release and the earlier application keeps serving read-only. The upgrade report already says so: its outcome is "upgrade failed to deploy; the database is upgraded, the old application keeps serving read-only" (app/installer/upgrade.mjs:187; tasks T-DIST01-06, tasks.md:310). The diagnostics do not: they read the database and the release named, and say that the installed release is not recorded (app/installer/diagnostics.mjs:117); they take no report (app/installer/cli.mjs:115). REQ-DIST-08 lists what the diagnostics give (spec.md:735: version, schema version, check results, configuration digest).

Decision (DEC-544, "Báo cáo nói rõ (Recommended)"). The upgrade report and the diagnostics state that the earlier application serves and that the database is at the new release. The report part holds already. The diagnostics part needs text, because REQ-DIST-08 lists the fields of the diagnostics. No version is recorded in the database (DEC-540 Q10 stays). This closes the deployed build part of installer-release-version when T-DIST01-13 lands in batch D1.

Proposed text.
- spec.md:735. Old: "Support works from customer-run diagnostics (version, schema version, check results, configuration digest), never content." New: "Support works from customer-run diagnostics (version, schema version, check results, configuration digest, and, when the operator gives the report of an upgrade, what that report says of the serving application: after an upgrade that failed to deploy, that the earlier application serves and the database is at the new release; revision v0.36, DEC-544), never content." Source: DEC-544; app/installer/upgrade.mjs:187; app/installer/diagnostics.mjs:117.
- plan.md:296. Old: "brings the database back to the backup (T-DIST01-06) | SDD-DIST-01 (T-DIST01-06) | — |" New: "brings the database back to the backup (T-DIST01-06); (revision v0.36, DEC-544) diagnostics given the report of an upgrade that failed to deploy state that the earlier application serves and that the database is at the new release, given the report of a finished upgrade state that it finished, and given no report state that they cannot tell which application serves; a report that is not an upgrade report, or whose release is not the release named, is refused with the reason (T-DIST01-13) | SDD-DIST-01 (T-DIST01-06, T-DIST01-13) | — |" Source: DEC-544; app/installer/report.mjs:43-55 (mode, outcome, release in the report).

### V. Versions and headers

Proposed text.
- spec.md:4. Old: "version: 0.44" New: "version: 0.45" Source: the package form of revision v0.35.
- plan.md:4. Old: "version: 0.49" New: "version: 0.50" Source: the package form of revision v0.35.
- plan.md:6. Old: "derives_from: SPEC-SDD-001 v0.44 (revision v0.35, DEC-540 and DEC-541);" New: "derives_from: SPEC-SDD-001 v0.45 (revision v0.36, DEC-543, DEC-544 and DEC-546);" Source: the package form of revision v0.35.
- tasks.md:4. Old: "version: 0.49" New: "version: 0.50" Source: the package form of revision v0.35.
- tasks.md:6. Old: "derives_from: SPEC-SDD-001 v0.44; PLAN-SDD-001 v0.49 (revision v0.35, DEC-540 and DEC-541);" New: "derives_from: SPEC-SDD-001 v0.45; PLAN-SDD-001 v0.50 (revision v0.36, DEC-543, DEC-544 and DEC-546);" Source: the package form of revision v0.35.

## 3. Changes to the approved subject (applied in the package commit; they govern after its Gate 1 verdict)

| File | Change | Items |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.45. REQ-HND-03 and REQ-DIST-08 as section 2. One "Decided for SPEC v0.45" paragraph after the paragraph that starts "Decided for SPEC v0.44", and one trace row after the row "\| DEC-540, DEC-541 and revision v0.35 (SPEC v0.44) \|" | R3, R4 |
| `sdd/plan/plan.md` | version 0.50; derives_from as section 2. Section 11 (the result file), row 51, row DIST-04 | R1, R2, R3, R4 |
| `sdd/tasks/tasks.md` | version 0.50; derives_from as section 2. The package row of v0.36 after the package row of v0.35; T-PILOT01-11 and T-PILOT01-12 after T-PILOT01-10; T-DIST01-13 after T-DIST01-12 | R1, R2, R3, R4 |

The proposed paragraph for spec "Decided for SPEC v0.45": "Decided for SPEC v0.45 (revision v0.36, manifest sdd/plan/ops/revision-v0.36.md; DEC-543, DEC-544 and DEC-546, Stephen's answers of 2026-12-23, as the coordinator reported them; no baseline delta): the handoff bundle gives the agent three working rules: the smallest change that completes the tasks in scope, no weaker validation, authorization, security, protection against data loss, error handling or accessibility, and pass only for a check that ran and passed, with not-run for a check that did not run (REQ-HND-03); the result file has a separate value for a check that nobody ran, and only pass counts as passing evidence at Gate 2, as before (plan section 11; C-12); the diagnostics state, from the operator's upgrade report, that the earlier application serves after an upgrade that failed to deploy (REQ-DIST-08)."

The proposed trace row: "| DEC-543, DEC-544, DEC-546 and revision v0.36 (SPEC v0.45) | REQ-HND-03; REQ-DIST-08; AC-51 |".

The proposed package row of tasks section 1: "| v0.36 package: the CyberOS product part of the study of three outside repositories (DEC-543), the value not run in the result file (DEC-546) and the failed deploy in the diagnostics (DEC-544): the result file `sdd-result/2`, no pre-filled result and the marked rows (T-PILOT01-11), the three working rules of the handoff (T-PILOT01-12), the diagnostics with the operator's upgrade report (T-DIST01-13) | manifest sdd/plan/ops/revision-v0.36.md | tasks v0.50 section 1 and the rows named |".

The proposed row T-PILOT01-11: "| T-PILOT01-11 | Result value not run and no pre-filled result (revision v0.36, DEC-546): the result file `sdd-result/2` as plan section 11 states (four values; a file of `sdd-result/1` refused with the reason; the template's result empty; an entry with no result and a slot of the template refused); one migration (the next free number) that adds not_applicable to `evidence_items_result_check` and to the submission function's check of the value, and adds `evidence_items.result_schema` (1 on each existing row, 2 on each later row; in no submission digest); the result form starts with no result chosen and refuses to submit a criterion with a summary and no result; the screens show each value in words and a row of schema 1 with not_run as not run or not applicable (recorded before revision v0.36) | T-PILOT01-05 | AC-51 (plan §6 row 51) | QA → A | app/src/handoff/{render,result}.ts, app/src/domain/deliveries.ts, app/src/app/projects/[projectId]/packages/[packageId]/deliveries/new/SubmitForm.tsx, app/src/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/CriterionTable.tsx, app/src/ui/TraceView.tsx, app/supabase/migrations/NNNN_evidence_not_applicable.sql, app/supabase/schema.snapshot.sql, app/tests/result_file.test.ts, app/tests/api/gate2.test.ts |".

The proposed row T-PILOT01-12: "| T-PILOT01-12 | Working rules in the handoff (revision v0.36, DEC-543 and DEC-546): the three working rules of REQ-HND-03 added to the handoff's rules, so HANDOFF.md and handoff.json carry them, after the five rules of today | T-PILOT01-11 | AC-51 (plan §6 row 51) | QA → A | app/src/handoff/render.ts, app/tests/result_file.test.ts |".

The proposed row T-DIST01-13: "| T-DIST01-13 | Diagnostics with the operator's upgrade report (revision v0.36, DEC-544): `diagnostics` takes an optional upgrade report (`--upgrade-report FILE`); given the report of an upgrade that failed to deploy, it states that the earlier application serves and that the database is at the report's release; given the report of a finished upgrade, that it finished; given none, that it cannot tell which application serves; a file that is not an upgrade report, or whose release is not the release named (--archive), is refused with the reason; the text is secret-scanned as today; the operator guide's section 8 names the option | T-DIST01-06, T-DIST01-07 | AC-DIST-04 (plan §6 DIST-04) | QA → A | app/installer/{cli,diagnostics}.mjs, app/installer/diagnostics.d.mts, app/tests/installer/diagnostics.test.ts, docs/guide/operator.md |".

Code: R1 and R2 are T-PILOT01-11, with a migration (dangerous; Stephen approves its head and pushes the migration), in batch D1. R3 is T-PILOT01-12 (ordinary). R4 is T-DIST01-13 (ordinary) in batch D1, as DEC-544 says. All of it merges only after this Gate 1 (C-10).

## 4. Readings

- R1, the stored rows. A row of not_run stored before the migration can be a check that nobody ran or a check that the agent called not applicable (RV9-01 mapped the file's not-applicable to not_run). This revision does not guess which one: the rows stay as they are (evidence items are immutable, trigger `evidence_immutable`), the migration only marks them, and the screens show both meanings.
- R1, Gate 2. Not applicable blocks acceptance, as not run does. This is C-12, unchanged: the criteria of an approved revision are its required checks. The new value lets the reviewer and the approver see the agent's claim; it does not let a criterion pass.
- R4. The statement depends on the report file that the operator keeps, as the question said as the harm of the option. Without the report, the diagnostics say that they cannot tell; they do not guess.

No change adds a permission, a write path for a role, or a record kind. The new column holds no content.

## 5. Questions for Stephen

None open. The three answers of 2026-12-23 settle the choices (DEC-543, DEC-544, DEC-546). The text settles the rest (section 4) or the analyst chooses (section 6).

## 6. What text cannot settle, and the analyst's choices

- Baseline deltas: none.
- R1, an old file: refused with a reason, not read. A not-applicable of `sdd-result/1` can mean not run, and to read it as either value would be a guess. The person exports the handoff again, which prints the `sdd-result/2` template, or fills the form by hand.
- R1, the marker: a column with the value 1 on old rows and 2 on new rows, not a time. The time of a migration differs on each database, and a column needs no clock. The column is outside every submission digest, so no stored digest changes.
- R1, the names: the file uses not-run and not-applicable (the file's form, with a hyphen, as not-applicable today); the database uses not_run and not_applicable (its form, as not_run today).
- R2, a slot: a value equal to the slot text of the template, not any text in angle brackets, so a summary that quotes `<html>` is not refused.
- R3: the three rules go after the five rules of today, in the order of section 2. The wording is the study's T13 text with the not-run clause added.
- R4: the option name `--upgrade-report`, since `--report` names the output report of the other modes (cli.mjs:115).
- The new tasks go in the packages that hold the code they change (SDD-PILOT-01 and SDD-DIST-01). Each is delivered and accepted at a Gate 2 of its own delivery, as the tasks added by earlier revisions were.

## 7. Items reviewed and not included

- Screens and mail stay as they are. Stephen's question named "screens and mail lead with the next action" as a product point. Screens do so already: REQ-UI-03 (spec.md:325) gives each screen one primary action, and the screen table (spec.md:334-335) names it as the next step of the stage. Mail stays free of content: REQ-DAY-06 and ADR-012 point 4 fix the message to the organization name, the count and the link, so a mail that named the next step would carry content. No change.
- Study T14, the five questions, answered from the code (question 5 first):
  - (5) The runner's git calls on a customer repository: no change. Every git call of the runner runs with `GIT_SAFE_ARGS` (`--no-replace-objects`, `core.hooksPath=/dev/null`, `core.fsmonitor=false`) and `gitEnv` (each GIT_ variable removed; `GIT_CONFIG_NOSYSTEM`, `GIT_CONFIG_GLOBAL=/dev/null`, `GIT_ATTR_NOSYSTEM`, no prompt) (app/cli/runner_merge.mjs:165-172). Git reads only the config of the runner's own bare store or of the worktree repository that the runner makes with `git init` (app/cli/runner.mjs:211, :813), and a fetch copies no config. The worktree is filled by fetch and checkout before the agent starts (runner.mjs:814-815). After the agent runs, the runner reads the worktree with the store as the git folder, so the agent's `.git` is never read, and it refuses `.git` paths (app/cli/runner_isolation.mjs:257-275). The diff for review runs with `--no-ext-diff --no-textconv` (runner.mjs:649). The credential helper answers only for the code host and reads the token from the environment (runner.mjs:177-190). One part runs code from the repository by design: the kit's `governed_paths.py` from the base tip, never from the pull request or the worktree, with Python `-I -B` (runner_merge.mjs:221-243; REQ-RUN-01 condition 3). That is repository content on the protected base branch, not repository configuration. No security defect found.
  - (1) Upgrade notes that open with the action needed: no change. Release notes already begin with the line "Operator action:" from the annotated tag, and a tag without it is refused before a build (plan row VER-02; sdd/tools/release_names.py:48, :95). A closing "limits in this version" part has no requirement and is not proposed.
  - (2) Diagnostics as a closed list that names the serving build: text in this revision (R4). REQ-DIST-08 is the closed list of what diagnostics give.
  - (3) The new database and the old application: no change. In that state the recovery flag stays on, so the earlier application refuses writes; a value that it does not know is shown as text (CriterionTable.tsx:42, TraceView.tsx:38), as not_applicable of R1 would be. The new database accepts the old application's values.
  - (4) The installer and configuration keys: the installer refuses an unknown or repeated key by name (app/installer/config.mjs:169-181), and no configuration template with placeholder values ships: app/.env.example has empty values, which fail as missing, and the release takes it out (sdd/tools/sdd_release.py:377-387). One low code defect: the reserved example domains (example.org, example.com, example.net) pass validation, and the operator guide shows example.org for `GOOGLE_WORKSPACE_DOMAIN` and in the `recover-owner --email` example (docs/guide/operator.md:115, :280). An operator who copies them gets an installation where nobody can sign in, or a pending owner recovery for an address that does not exist. Open item installer-example-values (owner Claude, batch D1): refuse the reserved example domains for those values. No text change: the plan already answers customer misconfiguration with verified configuration (plan.md:466, residual risk R-10).
- The SDD rules of the study (rules 1 to 4 of the question for SDD): not in this revision; they change process files, not the product, and go in their own change (DEC-543).
- AC-51 and AC-15 in the spec: unchanged. Plan section 11 and row 51 carry the change, as they carry the schema today.

## 8. Path to governing and the build work (ordered, no dates; DEC-359)

1. Independent text review rounds of this manifest and the package commit until none is open at any severity (DEC-408).
2. The Gate 1 question names the package commit and the scope of section 0, in one-person mode with the overrides of DEC-283. Stephen's verdict row closes rev036-gate1.
3. Build in batch D1, after this Gate 1: T-PILOT01-11 (with its migration), T-PILOT01-12 and T-DIST01-13. installer-release-version closes when T-DIST01-13 lands. installer-example-values goes with them.

## 9. Review history

Candidate 1: not reviewed.
