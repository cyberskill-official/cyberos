---
id: BASELINE-SDD-001
version: 0.16
status: accepted with the merged text (DEC-775, subject sha256 c18f6f323abbfcc4e497546b9fcaf464840e870ea559bfd0bf44b757ff2567a2, 488115 bytes); the readable list of the v0.16 deltas. The merged text docs/product/baseline-v0.16.md is built by sdd/records/evidence/baseline/v016-merge-2026-12-31/merge_v016.py from the accepted v0.15 subject and this file.
derives_from: v0.15 accepted subject sha256 4d17a6ba7209e4119d3f6775f3f70649aad66b538bb2c4767927bc0d9a3a9524 (docs/product/baseline-v0.15.md, DEC-626)
revision_scope: D-082 and D-083 (whom an open sign-in handover names stays outside a GOD act; the identity, credential and pairing rules, the id of an account and an agent's own runner under a GOD act; revision v0.52; DEC-775)
open_item: none
owner: Stephen Cheng
prepared: 2026-12-31 (Claude, analyst)
---

# CyberOS Product Baseline v0.16 - the sign-in handover and the identity, credential and pairing rules under a GOD act (draft)

**What this is.** v0.16 = accepted v0.15 plus the additive clauses below, the same pattern as v0.3 to v0.15. No sentence of v0.15 is removed. Stephen accepts the merged text by a statement that names the SHA-256 of its subject. Accepting v0.16 is not Gate 1. It grants no role, and it authorizes no implementation, setting change, push, merge or release.

**Source labels.** **H** recorded decision (a DEC row). **P** proposal or reading of this draft, which Stephen confirms or changes at acceptance.

## 1. Why a revision is needed

- **H - DEC-775:** the Gate 1 verdict of revision v0.52 (sdd/plan/ops/revision-v0.52.md). D-082 lets a GOD act set aside every rule except the terms that it names. Whom an open sign-in handover names is not one of them, and D-082 and D-083 do not limit what an act whose holder is an identity does to identities, credentials and pairings, what a GOD act does to the id of an account or to a pairing of another account, or what an agent's act does to its own runner.

## 2. New decisions (§2 of the baseline)

None. The delta is clauses on v0.15 rows.

## 3. Qualifying clauses appended to v0.15 sentences

The merged text appends each clause to the end of the sentence that holds the quoted phrase, as in v0.15 section 3; the merge removes nothing.

| Where | Clause appended |
|---|---|
| D-082, "so each workstation confirms again at least every 30 days" | Under v0.16 (H, DEC-775) one more term stays outside a GOD act: whom an open sign-in handover names. No GOD act changes it, an act of S included. Also under v0.16 (H, DEC-775): only a GOD act that a person holds changes whether an account is a person or an identity, registers, changes or retires an agent or service identity (its row in `service_identities`), or issues a credential of an identity, changes whom one names or its fingerprint, or makes one valid for longer or valid again; an act whose holder is an identity may make one end sooner, end it or delete it (spec REQ-GOD-05, place 3h of revision v0.52). Also under v0.16 (H, DEC-775): no GOD act changes the id of an account (`users.id`), or the account of an agent or service identity (`service_identities.user_id`), or gives an agent or service identity the account of a person, an act of S included; an account that must change is made new (spec REQ-GOD-05, place 3c of revision v0.52). Also under v0.16 (H, DEC-775): a GOD act, an act of S included, issues a pairing (a pairing code, a pairing authorization, a device or a paired credential) only for the account of its holder; it moves none to another account, changes no value that decides who can use one of another account, and changes no address of a registered client of the remote connection; an earlier end, the end and a delete stay open; an act whose holder is an identity issues no paired credential, changes no value that decides who can use one of its own or makes one of its own valid for longer, on a pairing code, a pairing authorization or a device of any account only makes it end sooner, ends it or deletes it, and it pairs its own workstation by its own act (DEC-368) (spec REQ-GOD-05, place 3m of revision v0.52). |
| D-082, "the cancel of a pending owner recovery stays outside a GOD act, as this row says" | Under v0.16 (H, DEC-775) by a GOD act a holder makes or extends a pairing only for their own account; to end or delete a pairing of another account stays open (REQ-GOD-05). |
| D-083, "by S or by a holder's GOD act that also sets aside `god:not_owner` (D-082)" | Under v0.16 (H, DEC-775) the holder's GOD act that registers it so is an act of a person who holds GOD. |
| D-083, "So an agent holder that does these acts has no runner" | Under v0.16 (H, DEC-775) a GOD act of an agent account does not take its own runner off it; S or another holder does it. |

## 4. New risks (§11)

None.

## 5. What acceptance of v0.16 leads to

The texts of revision v0.52 then rest on accepted rows: REQ-GOD-05, REQ-GOD-11, plan section 24a, ADR-016 point 4, ADR-019 and constitution v0.23 C-32 (six terms outside a GOD act).
