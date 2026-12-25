---
id: BASELINE-SDD-001
version: 0.13
status: accepted with the merged text (DEC-596, subject sha256 30a4c5656bde3779393d0b47cccc44e6363df9cd4d3a54f9c81944d4b6b5c98a, 483143 bytes); the readable list of the v0.13 deltas. The merged text docs/product/baseline-v0.13.md is built by sdd/records/evidence/baseline/v013-merge-2026-12-25/merge_v013.py from the accepted v0.12 subject and this file.
derives_from: v0.12 accepted subject sha256 e32ec6de538d8f305a8ddc376947a843320e62a44d96019d401c6ca3d1a45523 (docs/product/baseline-v0.12.md, DEC-591)
revision_scope: D-083 (the strong acts of S in the browser; DEC-592), D-070, D-013 and U-04 (the export after the end of the entitlement, also of a project that S is not a member of; DEC-593)
open_item: none
owner: Stephen Cheng
prepared: 2026-12-25 (Claude, analyst)
---

# CyberOS Product Baseline v0.13 - the strong acts of S in the browser, the export after the end (draft)

**What this is.** v0.13 = accepted v0.12 plus the additive clauses below, the same pattern as v0.3 to v0.12. No sentence of v0.12 is removed. Stephen accepts the merged text by a statement that names the SHA-256 of its subject. Accepting v0.13 is not Gate 1. It grants no role, and it authorizes no implementation, setting change, push, merge or release.

**Source labels.** **H** recorded decision (a DEC row). **P** proposal or reading of this draft, which Stephen confirms or changes at acceptance.

## 1. Why a revision is needed

- **H - DEC-592 (2026-12-25):** each act of S that changes who has access, a secret, where data is sent or whether the installation runs needs the signed-in browser, and S can turn remote MCP off during a maintenance window. D-083 of v0.11 says that S's decision on member keys "is not session-only".
- **H - DEC-593 (2026-12-25):** after the end of the entitlement, S exports each project, also a project that S is not a member of. D-013 gives a project's content only to its members, U-04 A says that membership remains unchanged, and D-070 (v0.8 proposal 10) keeps the export open to S without a word on membership.

## 2. New decisions (§2 of the baseline)

None. Each delta is a clause on a v0.12 row.

## 3. Qualifying clauses appended to v0.12 sentences

The merged text appends each clause to the end of the sentence that holds the quoted phrase, or to the end of the named table cell, as in v0.12 section 3; the merge removes nothing.

| Where | Clause appended |
|---|---|
| D-083, "which is not session-only" | Under v0.13 (H, DEC-592) each act of S that changes who has access, a secret, where data is sent or whether the installation runs is session-only, and S can turn remote MCP off during a maintenance window; this decision is one of these acts. |
| D-070, "v0.8 proposal 10 keeps its export open to S" | Under v0.13 (H, DEC-593) that export covers each project, also a project that S is not a member of; S reads nothing else of such a project, and each export is recorded while the module stays off. |
| D-013, the decision cell, "Explicit project membership for viewing/contributing, including reviewers" | Under v0.13 one exception: S's export of each project after the end of a module's entitlement (D-070, DEC-593). |
| U-04, "Membership and both human gates remain unchanged" | Under v0.13 one exception to membership: S's export of each project after the end of a module's entitlement (D-070, DEC-593). |

## 4. New risks (§11)

None.

## 5. What acceptance of v0.13 leads to

The texts of revision v0.46 items C and E then rest on accepted rows: REQ-CH-06 and REQ-KEY-02 (member keys session-only), REQ-ENT-05, AC-ENT-01, the role matrix row and constitution v0.19 C-06 and C-07 (the export). No approved text changes for this acceptance.
