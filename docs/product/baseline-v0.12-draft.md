---
id: BASELINE-SDD-001
version: 0.12
status: accepted with the merged text (DEC-591, subject sha256 e32ec6de538d8f305a8ddc376947a843320e62a44d96019d401c6ca3d1a45523, 481846 bytes); the readable list of the v0.12 deltas. The merged text docs/product/baseline-v0.12.md is built by sdd/records/evidence/baseline/v012-merge-2026-12-25/merge_v012.py from the accepted v0.11 subject and this file.
derives_from: v0.11 accepted subject sha256 a608461626b402cf656a7ff42c2bf9e0484344e4a19499dd827afb913b0f5d65 (docs/product/baseline-v0.11.md, DEC-509)
revision_scope: D-065 (the outgoing owner at a handover; DEC-584, DEC-585), D-082 (the send of an improvement note, DEC-578; a secret value in the inputs of a GOD act, DEC-585, DEC-586), R-74 (what the organization alert's read-only token sees; revision v0.45 item D)
open_item: none (baseline-d065-outgoing-owner, baseline-d082-note-send and baseline-d082-secret-inputs resolved by DEC-591)
owner: Stephen Cheng
prepared: 2026-12-25 (Claude, analyst)
---

# CyberOS Product Baseline v0.12 - the outgoing owner, two more terms outside a GOD act, the alert's limit (draft)

**What this is.** v0.12 = accepted v0.11 plus the additive clauses below, the same pattern as v0.3 to v0.11. No sentence of v0.11 is removed. Stephen accepts the merged text by a statement that names the SHA-256 of its subject. Accepting v0.12 is not Gate 1. It grants no role, and it authorizes no implementation, setting change, push, merge or release.

**Source labels.** **H** recorded decision (a DEC row). **P** proposal or reading of this draft, which Stephen confirms or changes at acceptance.

## 1. Why a revision is needed

- **H - DEC-578 (2026-12-25):** no GOD act sends an improvement note. Constitution v0.17 names it the third term outside a GOD act, and says that D-082 of the next baseline delta states it. D-082 of v0.11 names two terms.
- **H - DEC-584 and DEC-585 (2026-12-25):** a GOD end ends all that the ordinary end ends. The Gate 1 of revision v0.44 (question 2) approved that an outgoing owner who is not admitted, or is a retired identity, gets no GOD at a handover, and that the next baseline delta states it. D-065 lets S hold GOD for as long as they are S, and the specification's B text keeps GOD for the outgoing owner until the new owner revokes it.
- **H - DEC-585 and DEC-586 (2026-12-25):** no input of a GOD act holds a secret value. Constitution v0.18 names it the fourth term outside a GOD act, for D-082 of the next baseline delta.
- **P - revision v0.45 item D:** the organization alert of proposal 8 reads with a read-only token. It sees less than R-74's mitigation suggests. The clause states what it sees, and it is true whatever Stephen's test of the token shows.

## 2. New decisions (§2 of the baseline)

None. Each delta is a clause on a v0.11 row.

## 3. Qualifying clauses appended to v0.11 sentences

Each clause is appended in the merged text to the end of the sentence that holds the quoted phrase, or to the end of the named table cell, as in v0.11 section 3. Nothing is removed.

| Where | Clause appended |
|---|---|
| D-065, "holds GOD for as long as they are S and grants it to whomever they choose" | Under v0.12 (H, DEC-584, DEC-585) a handover makes no holding for an outgoing owner who may not hold GOD: a person who is not admitted, or a retired identity. The handover still goes through, because it is the way out. A later admission or a change back gives no GOD; a grant does. |
| D-082, "Two terms of the product stay outside a GOD act" | Under v0.12 two more terms stay outside a GOD act: the send of an improvement note, which only the person's own signed-in session does (H, DEC-578; constitution v0.17), and a secret value in the inputs of a GOD act: an act is refused before it writes anything when a declared input holds a secret, and a key typed into free text is not caught (H, DEC-585, DEC-586; constitution v0.18). |
| R-74, the residual cell, "rules that an owner holder can step around" | Under v0.12 (P, revision v0.45 item D) the scheduled read has a read-only token. A ruleset that applies to no repository that the token can read is not in the read, and a ruleset that is not active may not be; when a ruleset leaves the read, the alert opens an issue. It cannot read a bypass list, so it sees a change of a bypass list only if GitHub gives the ruleset a new update time; a change that does not do that goes unseen. |

## 4. New risks (§11)

None. R-74 takes the clause of section 3.

## 5. What acceptance of v0.12 leads to

The texts that cite "D-082 of the next baseline delta" (constitution C-32 of v0.17 and v0.18) and "the next baseline delta" (REQ-GOD-01, revision v0.44) then point to an accepted row. The open items baseline-d065-outgoing-owner, baseline-d082-note-send and baseline-d082-secret-inputs close. No approved text changes for this acceptance: revision v0.44 and v0.45 already state the P texts that these clauses cover.
