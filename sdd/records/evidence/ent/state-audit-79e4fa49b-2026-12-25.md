# Audit of SDD-ENT-01 (the entitlement) before its Gate 2

## Header

This is an agent audit. It is not a human review, and it is not a Gate 2 verdict.

Commits: main baa9092573df208c57647a46eaa5a47ffb023c8a; S/wt-ent 6a423575e4de50098ebca7435a8399b90c36c375 (T-ENT01-03); S/wt-ent4 79e4fa49b77dca01e7819d9d77e2607055591274 (T-ENT01-04, built on S/wt-ent). I merged main into the head of S/wt-ent4 in my own clone and ran everything there. The clone is deleted. I changed no other worktree.

T-ENT01-04: another agent adapts it to v0.44 now. I read its committed state and its staged change. No finding below is about that work, and I give no verdict on AC-UPD-01.

Approved texts: f26f5ac68ee9a33a3e0d4e6b0e9e942cfd177aba (S/wt-v044): spec.md REQ-ENT-01 to -07 and REQ-UPD-01 to -03 (lines 915-924), AC-CH-03 and AC-ENT-01 to -03 (lines 520-525), the role matrix (lines 50-97); plan.md section 6 rows ENT-01, ENT-02, ENT-03, CH-03 and 90, and section 27; tasks.md section 38 (lines 593-599); ADR-018; constitution C-06.

What I read: migrations 0175 and 0244; installer/entitlement.mjs, and the entitlement parts of cli.mjs, upgrade.mjs and restore-export.mjs; security/entitlement.ts; domain/entitlement.ts; the fetch route; the tools route; the module guard in _lib.ts; the Modules tab; the export routes and functions; operator.md, org-admin.md and member.md; the open record items.

What I ran: the four main test files (48 tests, all pass); four probe tests on PGlite; 36 different mutations, each with the tests that should find it. The tests find 27 and do not find 9.

Severity: high is wrong or unsafe behaviour. Medium is a gap in behaviour or in a criterion that has a way out, or a place where a person must guess. Low is wording, a missing reference or a rare case. If "against an approved text" alone makes a finding high, then EN-1 is high.

This audit is of a tree, not of a diff. So of the four standards of AGENTS.md (DEC-409) only the state rule applies here.

## What T-ENT01-05 still has to build

Done before (PRG-3745 to PRG-3753): operator.md section 15 (the id, installing a file, the upgrade that brings entitlement, a restore into a new project, the fetch), and the default state of the modules in org-admin.md. S/wt-ent adds the 30-day notice to org-admin.md.

Not done:

1. This audit in the records (`sdd/records/evidence/**`), and the fix of each medium finding.
2. The owner's guide (org-admin.md). It must describe the end, the export and the entitlement fetch switch. Today it has one paragraph on the notice, one sentence on the export and nothing on the fetch switch (EN-4).
3. The operator's guide: a release that replaces the key (EN-2), and the sentences on the first file (EN-5). When the real key comes, the paragraph "No key in this release yet" goes.
4. The review of the changed guides (DEC-327).
5. A task row. status.py shows T-ENT01-05 as "not started", because only binding rows name it.

## The journeys

| Journey | Owner (S) | Member | Operator | Agent |
|---|---|---|---|---|
| First install, no file | My work and the Modules tab give the reason. The tab shows the id | My work gives the statement. Own settings stay | The report shows the id and the next step (no test: EN-3) | The tool list has only the core's tools. A request gets 422 with the code, the module and the reason |
| The first file | SDD is on at once, with no act of S. Two texts say that S must switch it on: EN-5 | SDD is back | `entitlement FILE` prints the id, the serial, the end and the modules | The tools are back at the next listing |
| A file for another installation, an older serial, another key, a changed file | No change | No change | Refused with its code. The held file stays | Does not apply |
| Renewed before the end | SDD stays on. No act is necessary | No change | A newer serial | No change |
| Ending soon | The tab, and an email line while SDD is on (S/wt-ent) | Nothing, as the text asks | Nothing, and no way to read the end: EN-7 | Nothing |
| Ended | SDD is off with the reason. No screen offers the export: EN-1. No email, because the notice job is SDD's | The statement on each SDD screen | Nothing. The jobs of the core go on | 422 with reason `ended`. A GOD act does not help. The tools are gone |
| Renewed after the end | "off" with a button. S switches SDD on | SDD is back after that | As the first file | The tools are back after that |
| A replaced key | SDD goes off at the upgrade. The tab says so with no next step: EN-8 | The statement | The upgrade report says nothing, and no guide says it: EN-2 | 422 with reason `invalid` |
| A restore from a backup | A new id, only the core. After the new file, S switches SDD on | The statement | The report and the guide say it. The emergency restore after a failed upgrade also waits for the issuer (accepted risk R-61) | As "no file" |
| The module off and on again | Off always works. On works only while SDD is entitled | The module-off statement, not the entitlement's | Not involved | The tools go and come back |

## Criteria: code, test, and does the test fail

"Yes" means that I broke the behaviour and a test failed. "No" means that I broke it and all the tests that I ran passed.

| Criterion | Code | Test | Fails when it breaks |
|---|---|---|---|
| AC-ENT-01, SDD named, EVOLVE refused | 0175 `entitlement_state_at`; `set_module_state` (0237) | entitlement_switch | Yes (2) |
| AC-ENT-01, a GOD act gets the same code | 0175 `module_write_allowed`; `god_never_set_aside` | entitlement_switch | Yes |
| AC-ENT-01, the 30-day notice | 0244 `entitlement_ending_soon`; admin/page.tsx line 335; notices.ts | cron_entitlement (the read), notices (the email) | The read and the email: yes. The Modules tab: **no** (EN-3) |
| AC-ENT-01, the end, records kept | 0175; _lib.ts guard; the jobs | entitlement_switch, tools_modules, core_screens_modules | Yes (2). The records test counts the packages only |
| AC-ENT-01, S can still export | _lib.ts `isExportRoute`; 0175 `exports_entitled_export` | entitlement_switch, tools_modules | Yes (3), for an S who is also the approver, and at the API only (EN-1) |
| AC-ENT-01, a new file does not switch SDD on | 0175 `entitlement_lapsed_after` | entitlement_switch, cron_entitlement | The end: yes. A file that stops naming SDD, and a replaced key: **no** (EN-3) |
| AC-ENT-01, no change or delete of a file | 0175 append-only triggers; `god_kind_named` | entitlement_switch | Yes |
| AC-ENT-01, the upgrade keeps the state | cli.mjs, upgrade.mjs | upgrade_entitlement (8 tests) | Yes (3) |
| AC-ENT-02, another key, another id, an older serial | installer/entitlement.mjs; `install_entitlement` | entitlement_verify, entitlement_install | Yes (4) |
| AC-ENT-02, a restore makes a new id | restore-export.mjs | restore_new_project (6 tests) | Yes (3, a forged file and an older key included) |
| AC-ENT-02, the core and switching off with no file | `entitlement_state_at`, `set_module_state` | upgrade_entitlement, entitlement_switch | By reading only. "No file" is tested for the state, "ended" for switching off |
| REQ-ENT-02, the id at install | cli.mjs line 396 | none | **No.** All tests/installer (399 tests) pass without it (EN-3) |
| AC-ENT-03, the fetch | cron/entitlement/route.ts | cron_entitlement (13 tests) | Yes (2) |
| AC-CH-03, not entitled | tools/route.ts | tools_modules | Yes |
| Plan row 90, declared once | domain/entitlement.ts | entitlement_switch, entitlement_verify, channels_declaration | By reading only |
| Plan row CH-01, the fetch switch is session-only | `set_entitlement_fetch` (0237) | cron_entitlement, paired_credentials | Yes |
| REQ-ENT-07, the repository parts | none: the kit reads no entitlement | none | Nothing to test |

## Findings

### EN-1 (medium): after the end, the owner has no way to the export in the application

Place: app/src/app/projects/[projectId]/ArchiveExport.tsx and RevisionActions.tsx (the only two export buttons); app/src/domain/modules.ts line 296 (`exports`); `export_project_archive`; org-admin.md line 66; the role matrix in spec.md, row "Export complete project archive".

Evidence, two parts:

- No screen. Both buttons are on SDD screens. While SDD is not entitled, these screens show only the statement. The list of projects is refused too (422), so S cannot read a project id. The Modules tab does not name the export. org-admin.md says "You can still export a project then." and gives no way.
- Not each project. The guard lets S pass, but the function then asks for a member who is the current approver. Probe: S is not a member of a project, SDD is not entitled, `POST /api/v1/exports` answers 404. The test uses a person who is S and also the approver.

Breaks: REQ-ENT-05 ("still lets S export its records, so the customer's exit path stays open") and AC-ENT-01 ("S can still export it").

Two approved texts disagree. REQ-ENT-05 gives the export to S. The matrix and C-06 give the complete archive to the approver only, "membership still required".

Refutation attempt: the operator's backup export holds all records and runs in each state, and operator.md calls it the exit path. So no data is lost, and this is not high. But the criterion names S.

Smallest fix: first a decision (see "Open items"). Then a list of the projects with one export button each on the Modules tab. It is shown to S while SDD is not entitled. Add one test for an S who is not a member.

Kind: approved text, then code and test. Size: M.

### EN-2 (medium): a release that replaces the key turns the modules off, and no text or report says so

Place: app/installer/upgrade.mjs (the steps and the outcome "upgraded"), cli.mjs lines 334-364; operator.md sections 6 and 15.

Evidence: probe. SDD is on, and then a new row comes into `entitlement_signers`, as a release migration does. SDD is off with the reason `invalid`. A file with the old key is refused `key_not_current`. A file with the new key and the same serial is refused `serial_not_newer`. After a file with a newer serial, SDD is still off until S switches it on. The states are right (ADR-018 points 2 and 4). But the upgrade compares nothing and reports "upgraded". The operator cannot install the new file before the upgrade, because the old release refuses it. No guide names this case, and no guide says that the issuer must raise the serial.

Breaks: clause 4 of the state rule. An upgrade ends as good while all projects are off.

Refutation attempt: it is rare (a stolen key, R-59), and the Modules tab gives a reason. But it is the one case where an upgrade stops the work of each customer at the same time.

Smallest fix: before the backup, the upgrade compares the key of the release with the key of the held file. When they differ, it says that the modules go off, and that a new file and S's switch are necessary. The report has one step for it. Add one paragraph to operator.md section 15, and one test.

Kind: code, test, guide. Size: S.

### EN-3 (medium): parts of the criteria have no test that can fail

Place: tests/entitlement_switch.test.ts, tests/ui/admin_modules.test.ts, tests/installer, tests/api/own_settings.test.ts.

Evidence: nine mutations with all related tests green.

- The Modules tab: without the 30-day notice; without the installation id; without the words for a replaced key, for a file of another installation and for no file (5).
- The lapse: a replaced key is no lapse; a file that stops naming the module is no lapse (2). With either fault a later file brings SDD back on by itself. AC-ENT-01 forbids that.
- The installer makes no installation id at install (1). All of tests/installer passes.
- A person's own settings, when SDD is not entitled: the off switch of the email notices is refused (1). The test covers SDD switched off only.

Refutation attempt: the code is right in each case. I read it, and the probe of EN-2 shows the first lapse.

Smallest fix: one test that renders the Entitlement panel in its five forms; two cases in entitlement_switch; one expectation in the install test; one case in own_settings.

Kind: test. Size: S.

### EN-4 (medium): the owner's guide does not describe the end, the export and the fetch switch

Place: docs/guide/org-admin.md, "The end of the entitlement" and line 66.

Evidence: the word "fetch" is in no line of org-admin.md. The paragraph on the end describes only the notice. It does not say that SDD turns off, that all records stay, that a file which comes after the end needs S's switch, or how to export.

Breaks: T-ENT01-05, which names "the owner's guide (the notice, the end, the export, the two switches)". The other switch, the update check, is in the guide.

Smallest fix: one paragraph for the end and the renewal, one for the fetch switch (what is sent, off by default, no address means no request), and the way to the export after EN-1.

Kind: guide. Size: S.

### EN-5 (low): two texts say that S must switch each module on, but the first file brings SDD on

Place: operator.md lines 665 and 683 ("The organization owner switches each named module on"); installer/entitlement.mjs line 197, the last line that `entitlement FILE` prints.

Evidence: probe. An installation ran with only the core. The first file names SDD. SDD is on with no act of S. That is right (REQ-ENT-06, ADR-018 point 4), and org-admin.md line 62 says it.

Smallest fix: "The first file brings SDD on. After a time with no entitlement, the organization owner switches it on again."

Kind: text. Size: S.

### EN-6 (low): a file that has ended, or that names no known module, is installed with no warning

Place: `install_entitlement`; `entitlementMain` in installer/entitlement.mjs; the fetch.

Evidence: probe. A file with an end in the past replaces a good one, and SDD is off (`ended`). A file that names only "sddx" does the same (`not_named`). A newer file with the right names is then the only way back. The installer prints the end and the modules, and then says that the owner switches them on.

Refutation attempt: ADR-018 point 3 lists the checks of the database, and the end is not one of them. The issuer signs the file, so this is an error of the issuer.

Smallest fix: the installer asks for a confirmation, or prints one clear line, when the end is in the past or a module is not one of this release.

Kind: code, test. Size: S.

### EN-7 (low): the operator cannot read the held file

Place: `entitlement id` in installer/entitlement.mjs; diagnostics.mjs.

Evidence: the command prints only the id. No command gives the serial, the end or the state. The operator is the person who asks for the next file, and only S sees the end.

Smallest fix: `entitlement id` also prints the serial, the end and the state of each module.

Kind: code, test, guide. Size: S.

### EN-8 (low): with a replaced key, the Entitlement panel gives no next step

Place: app/src/app/admin/page.tsx lines 335-340.

Evidence: for no file and for a file of another installation, the panel says "Ask the issuer of your entitlement for a file". For a replaced key it says only "it is not signed by this release's key". In the last 30 days it also says that "each module it names turns off" at the end, but they are off already: `entitlement_ending_soon` does not look at the key.

Smallest fix: the same sentence for this case, and no 30-day notice while the key is not current.

Kind: code, test. Size: S.

## What the end takes away, and what must stay

| Part | After the end | Proof |
|---|---|---|
| SDD's screens, routes, jobs and tools | Off, with `entitlement:entitlement_missing` and the reason | entitlement_switch, tools_modules, core_screens_modules |
| Each record | Stays. No row changes | entitlement_switch (packages), `forbid` triggers |
| The operator's export every 30 minutes, the mirror, backup, restore, upgrade | Stay (core) | By reading; restore_new_project |
| S's export of a project | Open in the guard, but see EN-1 | tools_modules |
| Own AI key removed, own email notices off | Stay (core writers) | My probe for the notices, by reading for the key. No test (EN-3) |
| Turning own email notices on | Refused | By reading: SDD's writer |
| People, admission, handover, recovery, the GOD record, the Modules tab, the inbox | Stay | core_screens_modules for the screens, by reading for the rest |
| Switching a module off | Always works | entitlement_switch |
| S's switch history | Stays. Nothing writes a row at the end | cron_entitlement |

## The state rule, by clause

1. Declared once: met. `ENTITLEMENT_STATES`, the reasons and the codes are in domain/entitlement.ts, and a test compares them with the database. The sentences of a refused file are in two files, and a test holds them equal.
2. One function for a derived state: met. `entitlement_state_at` is the one source. S/wt-ent makes `entitlement_ending_soon` the one source of the notice.
3. One guard for each writer, checked again at use: met. The route guard, the record trigger and `set_module_state` read the same function. `install_entitlement` is the one writer of files, under the lock of the switch.
4. Each state can be read back, with a true reason in a code: not met in part. EN-1, EN-2, EN-6, EN-7 and EN-8.
5. The shared action hook: met for the module switch and the fetch switch.

## DEC-571 and DEC-572

Both hold. No migration adds a row to `entitlement_signers`. installer/entitlement-signer.pub has comment lines only, and `ENTITLEMENT_SIGNER` is null. The test key is only in app/tests and in the local stand-in of the browser tests (app/e2e), and no file of app/src, app/installer or app/supabase names it.

One result to know: a backup of staging holds the test key. A restore refuses each key that its release does not hold (restore-export.mjs line 209). So a backup of staging cannot go into an installation made from a release. The restore drill needs another source.

## Open items, each with its owner

| Item | Owner | Due |
|---|---|---|
| Question for EN-1: after the end, does S export each project, or only a project that he approves? The first closes REQ-ENT-05 as written, but S then exports a project whose content he cannot read (against the matrix and C-06). The second keeps C-06, but projects with another approver then have only the operator's export | Stephen, asked by the analyst | Before the build of EN-1. A changed text needs a revision and a Gate 1 |
| EN-2, EN-3, EN-5 to EN-8 | Implementer | Before the candidate (DEC-408 for the lows) |
| EN-4 and the rest of T-ENT01-05 | Implementer | Before the candidate |
| `ent01-04-files`, `ent01-04-own-release` (S/wt-ent4) | Analyst: DEC-585 answers both. Resolve them in the merge | The merge of T-ENT01-04 |
| `ent01-04-gate-test`: sdd-gate.yml does not run test_update_workflow.py, so CI does not check the kit part of row UPD-01 | Stephen approves the change of .github | The merge of T-ENT01-04 |
| `entitlement-file-terms`: what a file names (PRG-4806) | Stephen | Before the first real file. Not before this Gate 2 |
| `entitlement-issuer`: the real key and the signing tool | Stephen | Before the first release with entitlement. Not before this Gate 2 (tasks.md line 599) |
| `entitlement-fetch-endpoint` | Stephen | With paying customers (DEC-572) |
| The test harness on staging when the real key comes (DEC-571) | Implementer | With the release that brings the key |

## What is missing for a Gate 2 candidate

1. T-ENT01-03 merged. Its review of 6a423575e gave five lows. Their fix was not committed when I read the worktree.
2. T-ENT01-04 adapted to v0.44, reviewed at high effort and merged. This audit then needs a short look at it, because AC-UPD-01 is not judged here.
3. EN-1 to EN-4 fixed, then the lows. EN-1 waits for Stephen's answer.
4. The rest of T-ENT01-05 (above).
5. A merge with main. A trial merge has conflicts in six files: AGENTS.md, README.md, app/README.md, app/src/domain/export.ts (`SCHEMA_MIGRATION`), the schema snapshot and progress.md. Migrations 0244 and 0245 and the rows PRG-4828 to PRG-4835 can need new numbers.
6. The new migrations on staging, with the full remote suite passed there. The push of 0174 to 0239 does not hold them. The agent runs the suite and tells Stephen (DEC-587).
7. The evidence approved (C-40). No row stores a CI report (`report-sha256`) for any task of this package.
8. The delivery text sdd/records/gate2-ent01-delivery.md. It must say that no release goes out before `entitlement-issuer` closes, and that each installation runs with only the core until then.

## Counts

High 0, medium 4 (EN-1 to EN-4), low 4 (EN-5 to EN-8). Total 8.

## What I did not check

- AC-UPD-01, and any part of the update check.
- A hosted database, two sessions at the same time on PostgreSQL, and the order of an install against a write under way. I read the lock only.
- A real browser. No browser test opens the Modules tab (screens.smoke.spec.ts line 55 visits the four other tabs).
- The CLI and the MCP servers against a module that is not entitled. I checked the list that they read.
- The full test suites.
- A real release with a real key. None exists.
