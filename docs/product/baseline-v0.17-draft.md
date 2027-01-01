---
id: BASELINE-SDD-001
version: 0.17
status: the text of D-084 and its clauses approved at Gate 1 (DEC-780); the merged text is accepted by Stephen's statement that names its subject SHA-256 045898ab11cbdbf343c17a6c85b7f0684f77a296972072e4d442a36d92f71fd2 (489722 bytes), not yet given; the readable list of the v0.17 deltas. The merged text docs/product/baseline-v0.17.md is built by sdd/records/evidence/baseline/v017-merge-2027-01-01/merge_v017.py from the accepted v0.16 subject and this file.
derives_from: v0.16 accepted subject sha256 c18f6f323abbfcc4e497546b9fcaf464840e870ea559bfd0bf44b757ff2567a2 (docs/product/baseline-v0.16.md, DEC-775, DEC-776)
revision_scope: D-084 and clauses on D-037 and the non-goals of §6 (the Android application; revision v0.53; DEC-778, DEC-780)
open_item: baseline-v017-sha-confirmation (DEC-780)
owner: Stephen Cheng
prepared: 2027-01-01 (Claude, analyst)
---

# CyberOS Product Baseline v0.17 - the Android application (draft)

**What this is.** v0.17 = accepted v0.16 plus the new row and the additive clauses below, the same pattern as v0.3 to v0.16. No sentence of v0.16 is removed. Stephen accepts the merged text by a statement that names the SHA-256 of its subject. Accepting v0.17 is not Gate 1. It grants no role, and it authorizes no implementation, setting change, account, spend, push, merge or release.

**Source labels.** **H** recorded decision (a DEC row). **P** proposal or reading of this draft, which Stephen confirms or changes at acceptance.

## 1. Why a revision is needed

- **H - DEC-778:** Stephen's answer of 2027-01-01: the first release makes the macOS, iOS and Android applications.
- **H - DEC-780:** the Gate 1 verdict of revision v0.53 (sdd/plan/ops/revision-v0.53.md), which confirms the readings of this row: the fallback file, no public listing, the web view's check of dangerous pages, and Windows and Linux after the first customer build.

## 2. New decisions (§2 of the baseline)

| ID | Decision | Consequence |
|---|---|---|
| D-084 | **Android application (H, DEC-778, DEC-780)**: an Android application shows the installation's web GUI at the address the user enters, under the same rules as the applications of D-037 (no second implementation, no records kept on the device, no call to a CyberSkill host, one build for every installation). Sign-in is the same Google work account, through the system browser | Distribution starts with Google Play internal testing to named testers; when Play refuses, named testers get the universal package that Google signs with the same key (DEC-780). No public listing (DEC-780). Windows and Linux applications come after the first customer build; until then those users use the browser (DEC-780). |

## 3. Qualifying clauses appended to v0.16 sentences

The merged text appends each clause to the end of the sentence that holds the quoted phrase, as in v0.16 section 3; the merge removes nothing.

| Where | Clause appended |
|---|---|
| D-037, "a public store listing and a native rewrite of the screens are out of 1.0" | Under v0.17 (H, DEC-780) D-084 adds an Android application under the same rules. |
| D-037, "an email notice is not a push notification" | Under v0.17 (H, DEC-780) the web view's own check of dangerous pages is off in the three applications; the system browser keeps its own check. |
| Whole text, "or a public App Store or Mac App Store listing of the applications" | Under v0.17 (H, DEC-780) a public Google Play listing of the applications is out of 1.0 too (D-084). |

## 4. New risks (§11)

None.

## 5. What acceptance of v0.17 leads to

The texts of revision v0.53 then rest on accepted rows: spec section 20 (REQ-APP-01 to REQ-APP-08, AC-76, AC-APP-01 to AC-APP-03 and AC-APP-05), ADR-011 point 9, plan section 18 and the tasks of SDD-ANDR-01.
