---
id: OPS-SCHEMA-SQUASH-001
title: The last run of schema-squash
version: 0.1
status: living list - the person who does the last run follows it and corrects it
derives_from: DEC-660
---

# The last run of schema-squash

The last run replaces all migrations with one start schema. It is the last database change before the frozen candidate. The tool is `app/scripts/start-schema.mjs`. The numbers in this list come from a dry run on 2026-12-28 with 276 migrations (main 75b5d95bc, and 0275 and 0276). On 2026-12-29 the tool ran again with 277 migrations (0277 added): the start schema gives the same database, with the same four fresh values, and the two new test files of 0277 pass on it. With 278 migrations (0278 added) the tool gives the same result, with the same four fresh values. With 279 migrations (0279 added) the tool gives the same result, with the same four fresh values. The tests did not run again on these two start schemas. Where a line gives 2026-12-27, it is from the first dry run, with 274 migrations. Count them again if migrations are added.

## The number

The start schema takes the next free migration number at the merge. It does not take 0001 (decision of the coordinator session, 2026-12-27). There are three reasons:

- With 0001, the installer finds no release number from 0146 on, and it does not do the GOD record check. It gives no message. In the dry run of 2026-12-27, 13 more tests failed.
- A used number would name two different files.
- An old backup names an old number, so the installer does not take it for a backup of the new schema.

The cost: the last `main-schema:` row in the progress record is PRG-1221 (0088). `sdd/tools/status.py` then asks for one SHA-256 for each number that is not in the tree (about 188). First decide if the old rows leave that file (DEC-650, DEC-651).

## The steps

1. Merge all other branches that have a migration.
2. Run `node scripts/start-schema.mjs write --out FILE` in `app`. The output lists each fresh value and its expression. Compare each one with the migration that inserts the row.
3. If the tool stops at a column that no list names, read the migration first. Then add the column to `FRESH_EXPRESSIONS` or `FIXED_DAYS`. The first release key adds a row to `entitlement_signers`, and its `added_at` is such a column.
4. Compare the result with one new Supabase project. The tool uses stand-ins of the platform.
5. Keep the evidence: record the last commit that held the old files, the full output of `compare` at that commit, and the SHA-256 of the start schema. After the last run, nobody can do the proof again without that commit.
6. Delete the old files, add the start schema, and make `app/supabase/schema.snapshot.sql` again. In the dry run, only its header and the parentheses of 5 checks changed.
7. Correct the code and the tests below. Commit the deletion before you run `sdd/tools/sdd_docs.py --write`.

## Code that must change

- `app/src/domain/export.ts`: `SCHEMA_MIGRATION` takes the new number, because `/health` compares it.
- `sdd/tools/governed_paths.py`: `GRANT_MIGRATION` finds the guarded file by the ending `_approval_inbox.sql`. The start schema must become a guarded file.
- `app/installer/diagnostics.mjs`: `GOD_RECORD_MIGRATION` is 0146. It works with a later number.
- `app/installer/cli.mjs`: after an install, and when an upgrade looks for a replaced key, it now asks the database if the entitlement exists. The check before an upgrade uses the two signs: the release has a migration with the name `entitlement`, or the database has the table. A migration makes only the table, and the installer makes the installation id. If a database gets the start schema by a push without the installer, it has no id. The next upgrade then stops, shows a new id, and stores it when the operator runs it again. Nothing more must change here.

## Tests that must change (35 files)

These read an old file by its name or its ending: `discovery`, `first_owner`, `god_pairing_act`, `guide_operator`, `modules_off`, `module_events_reader`, `privileges`, `result_file`, `service_role_grants`, `v048_corrections`, `god_audit_repairs`, `state_gaps_migration`, `api/act_request_state`, `db/god_end`, `installer/recover_owner`, `entitlement_signer_step` (it copies `0175_entitlement.sql`).

These open a database at an old number with `openLocalAt`: `cloud_estimate_stop`, `god_acts`, `god_agent_acts`, `god_carried`, `god_channel_acts`, `god_record`, `module_events`, `modules_switch`, `notices`, `second_copy`, `api/god_check`, `installer/upgrade`, `installer/upgrade_god`, `installer/upgrade_modules`, `installer/upgrade_entitlement`, `installer/accounts_files`, `god_verdict_guard`. For each one, decide if it goes away or if it starts from the start schema. A test that stays must not become weaker.

These have a stand-in that acts after the file `_entitlement.sql`: `installer/restore_god`, `installer/restore_new_project`, and the helper `installer/_entitlement.ts`. The file `installer/apply` did not fail in the dry run.

Two more files:

- `app/tests/start_schema.test.ts` compares the start schema with a copy of itself after the last run. Decide if it stays, and on which source. The part that installs from a start schema stays useful.
- `app/e2e/example.smoke.spec.ts` (line 18) reads the text of the migrations. Its pattern also finds the text in the start schema. This was read, not run.

## Text that names old numbers

`app/supabase/privilege-catalog.ts` (`since`), `docs/guide/operator.md`, `AGENTS.md`, `app/README.md` and `sdd/plan/ops/environment.md`. About 360 files name a number in a comment. That is history, and it can stay.

In the operator guide, these texts name a migration. In section 7: "The GOD record check" (0149) and "A secret value in an override act" (`god_secret_inputs`, by its name). In section 8: the paragraph that starts with "The check "GOD record" runs" (0146).

## A database or a backup from before the last run

- An upgrade of a database with the old list is refused: "the database's migrations are not a prefix of this release's (first difference at 0001); nothing is applied".
- `cli.mjs restore` refuses an old backup before it writes anything. In the dry run of 2026-12-27 it said: "the backup was taken at migration 0274, this release ends at 0275: restore it with the release it was taken from".
- The command `restore-export.mjs` does not compare the number. It compares the tables and the columns. An export at the last old migration loads into a database that was made from the start schema. This was tested on 2026-12-27 with made-up records: GOD acts and GOD record entries, module events, 2 decision journal entries and an entitlement file. The command's own check passed. The GOD record and the decision journal passed their checks. Of 110 tables, 105 are equal to the source. The other five differ, as after each restore: `god_record` has one more entry (the restore entry); `module_events` has one more event (the event of that entry); `installation` has the id of the new database; `entitlement_signers` keeps the key rows of the new database, with another time and number; `pairing_codes` does not have the live code, because an export never holds it.
- For that load, the database must hold the entitlement key rows of the export (fingerprint and release text). If not, the load is refused. The start schema keeps the key rows that the migrations insert.
- An export from an older migration (0273, 0260 and 0200 were tested in the dry run of 2026-12-27) is refused, because its columns are different.
- As after each restore into a new project, the database has its own installation id. The old entitlement file does not work there, and the modules are off until a new file is installed.

A path for such a database is not a part of DEC-660. It needs a decision.
