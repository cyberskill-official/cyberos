---
id: REV-SDD-026-4
title: Revision v0.26.4 - change manifest (how the GOD record's checks hold backups and confirm restores)
date: 2026-12-04
status: package candidate 4, under review (rounds 1 to 3 fixed)
derives_from: DEC-376 (Stephen: questions batch 7 answered as recommended); sdd/plan/ops/questions-batch-7-2026-12-04.md part B, G1 to G3; analyst-handoff-5 items 1, 10, 12 to 17; REQ-GOD-07; AC-GOD-03; R-56
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/settle-god02-questions-2026-12-04
---

# Revision v0.26.4 - the GOD record's checks

The T-GOD02-06 build (implementer branch impl/sdd-god-02-06, eight review rounds) found that REQ-GOD-07 as approved lets a database owner hide changes: a `restore` entry chosen as anchor by a time the database records can move the anchor back, and comparing the record with the newest backup alone lets entries a backup already held be removed before the next backup. Questions batch 7 put three answers to Stephen, who chose all three as recommended (DEC-376). This revision states them. It stays within SDD-GOD-02's approved scope and adds work to T-GOD02-06 only. Part A of batch 7 is clarification within the approved text and changes no file here.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.22; section 16 "Decided for SPEC v0.22"; REQ-GOD-07's two revision v0.26 sentences on the anchor and the restore replaced: every kept backup held against the record (`backup_not_contained`, `backup_regressed`, `backup_not_chain`), the anchor chosen by entry number, the export's own snapshot held, a restore confirmed by its manifest and a receipt outside the database (`restore_unconfirmed`, `restore_below_backup`), retention keeping the backups that are evidence, the job and the diagnostics verifying the chain in application code; R-56's sentence names what stays open; AC-GOD-03 adds the removal before a newer backup and the receipt cases | G1, G2, G3 |
| `sdd/plan/adr/ADR-016-god-record.md` | status; point 5 from `god_record_head()` on: the manifest's head and restores list, `god-anchor.mjs` as the one reader, rules (a) to (f), the application-code check, the receipt written by `restore-export.mjs`, R-56 | G1, G2, G3 |
| `sdd/plan/adr/ADR-004-recovery-design.md` | status; the database bullet's retention also keeps every export a `restore` entry cites and every export the newest one's copy does not hold, until an operator resolves the break | G2 |
| `sdd/plan/plan.md` | version 0.27 (derives from spec v0.22); the database backup row's retention; section 24's mechanism paragraph (the restore, the backups, who computes the check), state rule clause 2 (a second, deliberate derivation of the record's integrity) and residual risks (R-56); section 6 row GOD-03's checks and its restore and backup cases | G1, G2, G3 |
| `sdd/tasks/tasks.md` | version 0.27 (derives from spec v0.22, plan v0.27); section 1 row "v0.26.4 package"; T-GOD02-06's check, restore, receipt and retention work and its file list (`god-anchor.mjs`, `diagnostics.mjs`, `export.ts`, the restore receipt's tests) | G1, G2, G3 |

ADR-009 point 3 and REQ-DIST-06 (the upgrade's restore procedure) are affected but not changed: their restore is confirmed afterwards by the tool's receipt run. Not changed: the constitution, the architecture, every other ADR, the baselines, every requirement, criterion, plan paragraph or row and task not named above, and the done task T-PLAN02-06 (its retention is extended by T-GOD02-06's work, not rewritten).

## 2. What each answer becomes

- G1 A (a receipt outside the database). REQ-GOD-07: the restore tool writes a receipt of the entry's number and digest to the store; a `restore` entry is confirmed only with its cited manifest and its receipt there; unconfirmed is `restore_unconfirmed`, a break on every check; a confirmed restore explains only backups made before its receipt, which warn `restore_below_backup`; the export after a confirmed restore raises a warning naming the restore for them. ADR-016 point 5 (a), (b), (c); T-GOD02-06; plan row GOD-03.
- G2 A (hold every kept backup). REQ-GOD-07 and ADR-016 point 5 (b) to (e): each backup's head in the record, each later copy holding each earlier head, the first differing entry named, the anchor by entry number, the export's own snapshot held and `held` recorded, retention keeping cited manifests and unheld backups with a warning above 4. R-56 in the spec and the plan: entries added after the newest backup, and entries kept out of every backup from the first one, can still be removed undetected. The nightly check does not remember the head it last saw (no text needed; nothing asks it to).
- G3 A (the check in application code). REQ-GOD-07 and ADR-016 point 5: the nightly job and the diagnostics recompute each digest from the record's rows against the store's head; the exports keep `verify_god_chain`. Plan row GOD-03: a replaced `verify_god_chain` does not change the job's or the diagnostics' answer.

## 2a. Readings past the answers

Round 1 found that stating the answers soundly needs these, which go a step past batch 7's wording. Approving the package confirms them.

1. The receipt must record the entry's own number and digest, never overwritten, and a receipt whose entry the record no longer holds is itself a break (`restore_receipt_not_contained`).
2. The restore tool takes the restored installation's identity and writes, beside the receipt, a copy of the manifest it restored from, so a restore from a backup never in the store (the installer's own backup before an upgrade, REQ-DIST-06, ADR-009 point 3) can be confirmed. Without the store's token it still restores, writes a pending receipt file beside the backup, reports itself unconfirmed and prints its `--receipt` run, which takes only that file and checks it against the record and the backup before confirming; recovery is never refused for the receipt. The identity is derived from the target project, never given freely. A restore into a new project carries the source installation's receipts across, every manifest recording `source_identity`.
3. G3 covers every finding of the nightly check and the diagnostics, not only the chain: they compute the backup, copy, restore and receipt rules in application code from a plain read of the rows, calling no database function for their answer.
4. The plan's state rule (DEC-248 clause 2) names two derivations of the record's integrity, on purpose, tested equal.
5. An export after a confirmed restore raises a warning naming the restore, not no alert at all, as built.
6. `backup_not_chain` is a warning, as built.
7. Retention keeps cited exports while the record holds the entry, and receipts, manifest copies, unheld backups and `held: false` manifests until an operator removes them after reviewing the break or warning under the operator guide.
8. A receipt replaced by a later confirmed restore below it is a warning (`restore_receipt_superseded`), not a break; only receipts under this installation's identity are read, so a drill's restore into a test project does not touch production's check.
9. `held` records only whether the record held the export's own snapshot head; the export's other checks raise their own alerts; the 30-minute export computes `held` and its snapshot chain in application code, and a `held: false` manifest is `backup_not_held`.
10. As built and now stated: the explain predicate's conditions, a restore from another installation's backup explaining any earlier backup, `newest_backup_unusable`, `backup_unusable`, `god_record_regressed`, `god_record_missing`, manifests from before migration 0150 passed over, and a backup's time read from its export id against the receipt's Blob upload time.
11. A cited export is kept only until its restore's receipt and manifest copy exist; `retention_pinned` counts only cited exports of restores without a receipt; a check that cannot read the store reports no backup, restore or receipt rule as passed or broken.

## 3. Path to governing (one-person mode)

Independent agent review rounds until none of medium or higher is open; then the Gate 1 question to Stephen naming the package commit, the scope (SDD-GOD-02, T-GOD02-06), one-person mode with the overrides of DEC-369, and the risks of section 4. His verdict is recorded with gate and override tokens and `risks:`; spec-debt-DEC-376 closes with the row that brings the package to Gate 1.

## 4. Risks

- No second person reads the package; an error the agent review rounds miss reaches the build.
- The receipt is only as strong as the Blob store's token: whoever holds both database write access and the store's token can still forge a confirmed restore. R-56 already accepts the owner's power; this narrows it to the two together.
- Retention keeps more files while a break or a restore is unresolved; the warning above 4 tells the operator, and the cost row of the plan (about 1 GB per export) grows with them.
- A restore made without the store's token, the installer's included, is a critical break (`restore_unconfirmed`) until the operator runs the tool's `--receipt` run from the pending receipt file; if that file is lost, the restore stays unconfirmed until the operator reviews it under the operator guide.
- The pending receipt file lives on the operator's machine; whoever can write both the database and that file before the `--receipt` run can confirm a forged restore, which R-56's owner power already covers.
- A database owner who replaces the database's check functions can still make an export's manifest read intact; only the nightly job and the diagnostics are protected (R-56).
- The canonical form of an entry now exists twice, in SQL (`append_god_entry`) and in application code; a difference between them shows as a false break, which T-GOD02-06's tests compare on the same fixtures.

## 5. Review history

Round 1 (package commit 48bd25ff1): 2 high, 9 medium, 10 low. High: the plan's mechanism paragraph kept the time-based anchor; the state rule's clause 2 named one derivation. Medium: the anchor sentence, the restore excuse for `backup_regressed`, the explain rule, the receipt's own number and digest, a restore stuck without a receipt, G3 covering only the chain, the export's check against the previous head, `backup_not_chain`'s severity, retention. All fixed in candidate 2, with readings 1 to 7 of section 2a.

Round 2 (package commit 8d7fea9cf): 2 high, 3 medium, 8 low. High: the upgrade's restore from the installer's own backup could never be confirmed and was refused without a token; a second restore left the first receipt a permanent break. Medium: `held` undefined; receipt retention contradicting the receipt break; receipts not limited to this installation. All fixed in candidate 3: reading 2 changed (never refused, a manifest copy beside the receipt, the `--receipt` run), readings 7 to 10 added.

Round 3 (package commit 32c25b71c): 2 high, 5 medium, 8 low. High: the `--receipt` run could confirm a forged restore entry; a restore into a new project stranded earlier receipts under the old identity. Medium: a backup never in the store wrongly treated as unwritable; the installer's restore files missing from the task; `held` computed by database functions; passed-over manifests; the replaced-function test too narrow. All fixed in candidate 4: reading 2 extended (pending receipt file, identity from the target, receipts carried across), readings 9 and 11.
