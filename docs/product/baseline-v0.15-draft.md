---
id: BASELINE-SDD-001
version: 0.15
status: accepted with the merged text (DEC-626, subject sha256 4d17a6ba7209e4119d3f6775f3f70649aad66b538bb2c4767927bc0d9a3a9524, 485212 bytes; the statement that names the SHA-256 is open (baseline-v015-sha-confirmation, DEC-626)); the readable list of the v0.15 deltas. The merged text docs/product/baseline-v0.15.md is built by sdd/records/evidence/baseline/v015-merge-2026-12-26/merge_v015.py from the accepted v0.14 subject and this file.
derives_from: v0.14 accepted subject sha256 32ed43ae94520b72ba3127f25d01c6ff3a4820fded7a39787f99e4b04284e219 (docs/product/baseline-v0.14.md, DEC-617)
revision_scope: D-018, U-18 and AC-19 (CyberOS's own installation loads its own earlier records once; DEC-608, DEC-620 to DEC-623)
open_item: none
owner: Stephen Cheng
prepared: 2026-12-26 (Claude, analyst)
---

# CyberOS Product Baseline v0.15 - CyberOS's own records loaded once (draft)

**What this is.** v0.15 = accepted v0.14 plus the additive clauses below, the same pattern as v0.3 to v0.14. No sentence of v0.14 is removed. Stephen accepts the merged text by a statement that names the SHA-256 of its subject. Accepting v0.15 is not Gate 1. It grants no role, and it authorizes no implementation, setting change, push, merge or release.

**Source labels.** **H** recorded decision (a DEC row). **P** proposal or reading of this draft, which Stephen confirms or changes at acceptance.

## 1. Why a revision is needed

- **H - DEC-608 (2026-12-26):** Stephen chose that all the earlier records of CyberOS's own project are loaded into the application, with their original actors and times. D-018 and U-18 A say that an installation starts empty and that loading an earlier record set is out of 1.0.
- **H - DEC-620 to DEC-623 (2026-12-26):** Stephen chose how: the decision log and the progress log as files with an index; a former reviewer as a person of the earlier records; a past verdict that lacks a part loads as approved with a mark; a wrong load is taken back by a restore or a new installation. AC-19 says that an unevidenced verdict cannot become approved, so DEC-622 needs a clause on AC-19.

## 2. New decisions (§2 of the baseline)

None. The delta is clauses on v0.14 rows and sentences.

## 3. Qualifying clauses appended to v0.14 sentences

The merged text appends each clause to the end of the sentence that holds the quoted phrase, or to the end of the named table cell, as in v0.14 section 3; the merge removes nothing.

| Where | Clause appended |
|---|---|
| D-018, "Loading an earlier record set is out of 1.0 (U-18 A)" | Under v0.15 (H, DEC-608) CyberOS's own installation is the one exception: it loads CyberOS's own earlier records once, before the first gate that is reviewed in it, and a customer installation still starts empty. |
| Whole text, "importing earlier repository records is out of 1.0 (U-18 A)" | Under v0.15 (H, DEC-608) CyberOS's own one-time load of its own records (D-018) is not such an import. |
| Whole text, "Importing earlier repository records (U-18 A)" | Under v0.15 (H, DEC-608) CyberOS's own one-time load of its own records (D-018) is not such an import. |
| U-18, "**Answered: A as recommended, Stephen 2026-10-20**" | Under v0.15 (H, DEC-608): the answer stands for every other project; CyberOS's own installation loads its own records once (D-018). |
| AC-19, "Unaccepted drafts or unevidenced verdicts cannot become approved" | Under v0.15 (H, DEC-622), in CyberOS's own load only: a past verdict that lacks a part that the gate of today needs loads as approved, with a visible mark that names the missing part. No draft becomes approved, and no verdict that did not take place is loaded. |

## 4. New risks (§11)

None. The risks of the load are in the answers (DEC-620 to DEC-623): the files that stay in the repository can be read while the repository is public; a person of the earlier records is a new kind of person; a marked verdict is not complete by the rule of today; a restore loses each change after its backup.

## 5. What acceptance of v0.15 leads to

The texts of revision v0.49 item A then rest on accepted rows: the §1 sentence and REQ-SRC-07 of the specification, AC-19, plan row 19 and the tasks of the load.
