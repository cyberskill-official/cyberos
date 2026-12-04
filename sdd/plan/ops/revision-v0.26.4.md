---
id: REV-SDD-026-4
title: Revision v0.26.4 - change manifest (how the GOD record's checks hold backups and confirm restores)
date: 2026-12-04
status: package candidate 6, under review (rounds 1 to 5 fixed)
derives_from: DEC-376 (Stephen: questions batch 7 answered as recommended); sdd/plan/ops/questions-batch-7-2026-12-04.md part B, G1 to G3; analyst-handoff-5 items 1, 10, 12 to 17; REQ-GOD-07; AC-GOD-03; R-56
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/settle-god02-questions-2026-12-04
---

# Revision v0.26.4 - the GOD record's checks

The T-GOD02-06 build (implementer branch impl/sdd-god-02-06, eight review rounds) found that REQ-GOD-07 as approved lets a database owner hide changes: a `restore` entry chosen as anchor by a time the database records can move the anchor back, and comparing the record with the newest backup alone lets entries a backup already held be removed before the next backup. Questions batch 7 put three answers to Stephen, who chose all three as recommended (DEC-376). This revision states them. It stays within SDD-GOD-02's approved scope and adds work to T-GOD02-06 and to T-GOD02-08's operator guide only. Part A of batch 7 is clarification within the approved text and changes no file here.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.22; section 16 "Decided for SPEC v0.22"; REQ-GOD-07's two revision v0.26 sentences on the anchor and the restore replaced: every kept backup held against the record (breaks `backup_not_contained`, `backup_regressed`, `backup_not_held`; warnings `backup_not_chain`, `anchor_missing`), the anchor chosen by entry number, the export's own snapshot held, a restore confirmed by its manifest and a receipt outside the database written by the restore's confirm step from a pending receipt file (`restore_unconfirmed`, `restore_receipt_not_contained`, `restore_below_backup`, `restore_receipt_superseded`), retention keeping the backups that are evidence, the job, the diagnostics and the 30-minute export's own check computed in application code; R-56's sentence names what stays open; AC-GOD-03 adds the removal before a newer backup and the receipt cases | G1, G2, G3 |
| `sdd/plan/adr/ADR-016-god-record.md` | status; point 5 from `god_record_head()` on: the manifest's head and restores list, `god-anchor.mjs` as the one reader, rules (a) to (f), the application-code check, the pending receipt file and the confirm step of `restore-export.mjs` and the installer's restore, the identity derived from the target, `source_identity`, R-56 | G1, G2, G3 |
| `sdd/plan/adr/ADR-004-recovery-design.md` | status; the database bullet's retention also keeps every export a `restore` entry cites until its receipt and copy exist, receipts and copies while the record or a kept export holds their entry, superseded receipts, exports the record or the newest copy does not hold and `held: false` exports until an operator removes them; the installer's restore confirmed by the confirm step | G1, G2 |
| `sdd/plan/plan.md` | version 0.27 (derives from spec v0.22); the database backup row's retention; section 24's mechanism paragraph (the restore, the backups, who computes the check), state rule clause 2 (a second, deliberate derivation of the record's integrity) and residual risks (R-56); section 6 row GOD-03's checks and its restore and backup cases | G1, G2, G3 |
| `sdd/tasks/tasks.md` | version 0.27 (derives from spec v0.22, plan v0.27); section 1 row "v0.26.4 package"; T-GOD02-06's check, restore, receipt and retention work and its file list; T-GOD02-08's operator guide (the pending file, `--receipt`, removals after review) and `sdd/plan/ops/runbook.md` in its files; (`god-anchor.mjs`, `diagnostics.mjs`, `upgrade.mjs`, `cli.mjs`, `backup.mjs`, `export.ts`, `tests/logical_export.test.ts`, the restore receipt's and the installer restore's tests) | G1, G2, G3 |

ADR-009 point 3 and REQ-DIST-06 (the upgrade's restore procedure) are affected but not changed: their restore runs the same confirm step, at once with the store's token or afterwards by `--receipt`. Not changed: the constitution, the architecture, every other ADR, the baselines, every requirement, criterion, plan paragraph or row and task not named above, and the done task T-PLAN02-06 (its retention is extended by T-GOD02-06's work, not rewritten).

## 2. What each answer becomes

- G1 A (a receipt outside the database). REQ-GOD-07: the restore tool writes a receipt of the entry's number and digest to the store; a `restore` entry is confirmed only with its cited manifest and its receipt there; unconfirmed is `restore_unconfirmed`, a break on every check; a confirmed restore explains only backups made before its receipt, which warn `restore_below_backup`; the export after a confirmed restore raises a warning naming the restore for them. ADR-016 point 5 (a), (b), (c); T-GOD02-06; plan row GOD-03.
- G2 A (hold every kept backup). REQ-GOD-07 and ADR-016 point 5 (b) to (e): each backup's head in the record, each later copy holding each earlier head, the first differing entry named, the anchor by entry number, the export's own snapshot held and `held` recorded, retention keeping cited manifests and unheld backups with a warning above 4. R-56 in the spec and the plan: entries added after the newest backup, and entries kept out of every backup from the first one, can still be removed undetected. The nightly check does not remember the head it last saw (no text needed; nothing asks it to).
- G3 A (the check in application code). REQ-GOD-07 and ADR-016 point 5: the nightly job and the diagnostics recompute each digest from the record's rows against the store's head; the exports keep `verify_god_chain`. Plan row GOD-03: a replaced `verify_god_chain` does not change the job's or the diagnostics' answer.

## 2a. Readings past the answers

Round 1 found that stating the answers soundly needs these, which go a step past batch 7's wording. Approving the package confirms them.

1. The receipt must record the entry's own number and digest, never overwritten, and a receipt whose entry the record no longer holds is itself a break (`restore_receipt_not_contained`).
2. Every restore, the installer's after a failed upgrade included, writes a pending receipt file to the local filesystem right after the load commits and prints it, then runs one confirm step: it carries the source installation's receipts and manifest copies for every earlier `restore` entry, then writes the entry's receipt (last) and a copy of the cited manifest, whose bytes the pending file and the manifest alone fix, skipping identical files and refusing differing ones, and removes the pending file once all writes succeed. With the store's token it runs at once; otherwise, or after a failed write, the operator runs `--receipt <pending file>` against the target, which checks the file against the record and the cited manifest and confirms only the entry it names. An earlier restore with no receipt stops the step, named; its own pending file then confirms it against its own target or any later target whose record holds it. Recovery is never refused because a store write fails; a restore is refused before loading only when the target's project reference cannot be derived. The identity is derived from that reference; every manifest records `source_identity`, which decides whether a restore is from another installation's backup.
3. G3 covers every finding of the nightly check and the diagnostics, not only the chain: they compute the backup, copy, restore and receipt rules in application code from a plain read of the rows, calling no database function for their answer.
4. The plan's state rule (DEC-248 clause 2) names two derivations of the record's integrity, on purpose, tested equal.
5. An export after a confirmed restore raises a warning naming the restore, not no alert at all, as built.
6. `backup_not_chain` is a warning, as built.
7. Retention keeps a cited export until its restore's receipt and manifest copy exist and never removes a receipt or a manifest copy, which only an operator removes after review once neither the record nor any kept backup holds its entry; it keeps unheld backups and `held: false` manifests until an operator removes them after reviewing the break or warning. A carried receipt explains only backups made before its first upload.
8. A receipt replaced by a later confirmed restore below it is a warning (`restore_receipt_superseded`), not a break; only receipts under this installation's identity are read, so a drill's restore into a test project does not touch production's check.
9. `held` records only whether the record held the export's own snapshot head; the export's other checks raise their own alerts; the 30-minute export computes `held` and its snapshot chain in application code, and a `held: false` manifest is `backup_not_held`.
10. As built and now stated: the explain predicate's conditions, a restore from another installation's backup explaining any earlier backup, `newest_backup_unusable`, `backup_unusable`, `god_record_regressed`, `god_record_missing`, manifests from before migration 0150 passed over, and a backup's time read from its export id against the receipt's Blob upload time.
11. `retention_pinned` counts only cited exports of restores lacking their receipt or manifest copy; a check that cannot read the store reports no backup, restore or receipt rule as passed or broken, and the nightly job raises the critical alert; a record with no usable backup of this installation and no confirmed restore warns `anchor_missing`.

## 3. Path to governing (one-person mode)

Independent agent review rounds until none of medium or higher is open; then the Gate 1 question to Stephen naming the package commit, the scope (SDD-GOD-02, T-GOD02-06), one-person mode with the overrides of DEC-369, and the risks of section 4. His verdict is recorded with gate and override tokens and `risks:`; spec-debt-DEC-376 closes with the row that brings the package to Gate 1.

## 4. Risks

- No second person reads the package; an error the agent review rounds miss reaches the build.
- The receipt is only as strong as the Blob store's token: whoever holds both database write access and the store's token can still forge a confirmed restore. R-56 already accepts the owner's power; this narrows it to the two together.
- Retention keeps more files while a break or a restore is unresolved; the warning above 4 tells the operator, and the cost row of the plan (about 1 GB per export) grows with them.
- A restore made without the store's token, the installer's included, or whose store writes fail, is a critical break (`restore_unconfirmed`) until the operator runs `--receipt` from the pending receipt file; if that file is lost, the break stays; T-GOD02-08's operator guide and the runbook say to keep the file with the backup. An earlier restore never confirmed whose pending file is lost stays a break in every later restore.
- The pending receipt file lives beside the backup; whoever can write both the database and that file before its confirm run can confirm a forged restore; R-56 in the spec, ADR-016 and the plan now says so.
- A database owner who replaces the database's check functions can still make the GOD record export's or the project archive's manifest read intact; the nightly job, the diagnostics and the 30-minute export's own check are protected (R-56).
- The canonical form of an entry now exists twice, in SQL (`append_god_entry`) and in application code; a difference between them shows as a false break, which T-GOD02-06's tests compare on the same fixtures.

## 5. Review history

Round 1 (package commit 48bd25ff1): 2 high, 9 medium, 10 low. High: the plan's mechanism paragraph kept the time-based anchor; the state rule's clause 2 named one derivation. Medium: the anchor sentence, the restore excuse for `backup_regressed`, the explain rule, the receipt's own number and digest, a restore stuck without a receipt, G3 covering only the chain, the export's check against the previous head, `backup_not_chain`'s severity, retention. All fixed in candidate 2, with readings 1 to 7 of section 2a.

Round 2 (package commit 8d7fea9cf): 2 high, 3 medium, 8 low. High: the upgrade's restore from the installer's own backup could never be confirmed and was refused without a token; a second restore left the first receipt a permanent break. Medium: `held` undefined; receipt retention contradicting the receipt break; receipts not limited to this installation. All fixed in candidate 3: reading 2 changed (never refused, a manifest copy beside the receipt, the `--receipt` run), readings 7 to 10 added.

Round 3 (package commit 32c25b71c): 2 high, 5 medium, 8 low. High: the `--receipt` run could confirm a forged restore entry; a restore into a new project stranded earlier receipts under the old identity. Medium: a backup never in the store wrongly treated as unwritable; the installer's restore files missing from the task; `held` computed by database functions; passed-over manifests; the replaced-function test too narrow. All fixed in candidate 4: reading 2 extended (pending receipt file, identity from the target, receipts carried across), readings 9 and 11.

Round 4 (package commit a50ef5df7): 1 high, 4 medium, 12 low. High: a restore without the token into a new project never carried the earlier receipts. Medium: the `--receipt` run's connection and identity; R-56 missing the pending-file route; a failure between commit and the store writes left a permanent break; removing a superseded receipt could strand a kept backup. All fixed in candidate 5 by one confirm step every restore runs, at once or later from the pending file always written after commit (readings 2, 7 and 11 restated).

Round 5 (package commit e18bfa838): 2 high, 2 medium, 6 low. High: retention could delete the receipt of a removed restore entry, the evidence of the break; a restore of a backup holding an unconfirmed restore had no defined outcome. Medium: where the pending file is written for a store backup; a receipt's bytes not fixed, so a repeated confirm could refuse itself. All fixed in candidate 6: retention never removes receipts, an earlier unconfirmed restore stops the confirm and is confirmed by its own pending file against a later target, the pending file always local and printed, receipt bytes fixed (readings 2 and 7 restated).
