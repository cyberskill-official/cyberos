---
id: BASELINE-SDD-001
version: 0.14
status: accepted with the merged text (DEC-617, subject sha256 32ed43ae94520b72ba3127f25d01c6ff3a4820fded7a39787f99e4b04284e219, 483842 bytes); the readable list of the v0.14 deltas. The merged text docs/product/baseline-v0.14.md is built by sdd/records/evidence/baseline/v014-merge-2026-12-26/merge_v014.py from the accepted v0.13 subject and this file.
derives_from: v0.13 accepted subject sha256 30a4c5656bde3779393d0b47cccc44e6363df9cd4d3a54f9c81944d4b6b5c98a (docs/product/baseline-v0.13.md, DEC-596)
revision_scope: D-082 (the 30-day limit of a workstation attestation stays outside a GOD act; DEC-614)
open_item: none
owner: Stephen Cheng
prepared: 2026-12-26 (Claude, analyst)
---

# CyberOS Product Baseline v0.14 - the 30-day limit of a workstation attestation outside a GOD act (draft)

**What this is.** v0.14 = accepted v0.13 plus the additive clause below, the same pattern as v0.3 to v0.13. No sentence of v0.13 is removed. Stephen accepts the merged text by a statement that names the SHA-256 of its subject. Accepting v0.14 is not Gate 1. It grants no role, and it authorizes no implementation, setting change, push, merge or release.

**Source labels.** **H** recorded decision (a DEC row). **P** proposal or reading of this draft, which Stephen confirms or changes at acceptance.

## 1. Why a revision is needed

- **H - DEC-614 (2026-12-26):** Stephen chose that no GOD act sets aside the 30-day limit of a workstation attestation (DEC-083). D-082 lets a GOD act set aside every rule except the terms that it names, and this limit is not one of them. The state audit REC-AUDIT-007 (M-2) found that such an act today stores a longer expiry that no other place reads.

## 2. New decisions (§2 of the baseline)

None. The delta is a clause on a v0.13 row.

## 3. Qualifying clauses appended to v0.13 sentences

The merged text appends each clause to the end of the sentence that holds the quoted phrase, or to the end of the named table cell, as in v0.13 section 3; the merge removes nothing.

| Where | Clause appended |
|---|---|
| D-082, "a key typed into free text is not caught (H, DEC-585, DEC-586; constitution v0.18)" | Under v0.14 (H, DEC-614) one more term stays outside a GOD act: the 30-day limit of a workstation attestation (DEC-083); no GOD act extends it, so each workstation confirms again at least every 30 days. |

## 4. New risks (§11)

None.

## 5. What acceptance of v0.14 leads to

The text of revision v0.48 item A then rests on an accepted row: REQ-GOD-05, plan section 24a and constitution v0.21 C-32 (five terms outside a GOD act). No approved text changes for this acceptance.
