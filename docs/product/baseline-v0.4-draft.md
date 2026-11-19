---
id: BASELINE-SDD-001
version: 0.4
status: draft — inputs answered by Stephen Cheng 2026-11-19; merged full text in baseline-v0.4.md, not accepted
derives_from: v0.3 accepted subject sha256 aef1219ae3754f4b5645af981777220399b8783140db2fc0473ebd64c3ad53da (docs/product/baseline-v0.3.md, DEC-165)
revision_scope: DEC-284, DEC-287, DEC-288 — member-supplied AI keys and the macOS and iOS application shells
open_item: baseline-v04-scope-c (PRG-2127; owner Claude for the draft, Stephen for acceptance)
owner: Stephen Cheng
prepared: 2026-11-19 (Claude, analyst)
merged_text: docs/product/baseline-v0.4.md
---

# CyberOS Product Baseline v0.4 — key and application deltas (draft)

**What this is.** v0.4 = accepted v0.3 plus the additive deltas below, the same pattern as v0.3. No sentence of v0.3
is removed. The merged full text is `docs/product/baseline-v0.4.md`, with the byte count and SHA-256 of its subject in
its header; Stephen accepts it by a statement naming that SHA-256. Accepting v0.4 is not Gate 1 and authorizes no
implementation, provisioning, spending, release, push or deployment.

**Source labels** as in v0.3: **H** recorded decision, **U** input answered by Stephen, **P** proposal of this draft.

## 1. Why a revision is needed

- **H — DEC-284:** 1.0.0 also takes bring-your-own-key AI profiles and the macOS and iOS applications.
- **v0.3 already allows the organization's own cloud provider accounts** (D-019's self-hosted clause; §6 "The
  customer's S adds its own profiles (cloud provider accounts or the workstation connector)"). What it does not allow
  is a member's own key: D-019 speaks only of centrally funded credentials.
- **v0.3 knows only a browser application** (D-001, D-003). A macOS or iOS application is not in it.
- No local model qualified in the evaluation (DEC-238), so 1.0.0 has no AI assistance without a cloud profile.

## 2. New decision rows (§2)

| ID | Recorded choice | Boundary or trade-off |
|---|---|---|
| D-036 | **Key source for AI profiles**: organization's key, or a member's own key for the same approved profile where S allows it; organization's key when the member has none; AI unavailable when neither exists (DEC-288) | Off by default, never required. The profile stays S's catalog entry with its evaluation. Keys server-side, never shown again, never exported, removed when admission ends |
| D-037 | **Application shells**: macOS and iOS applications showing the installation's web GUI at an address the user enters; sign-in through the system's browser session; one build for every installation (DEC-284, DEC-287) | No second implementation, nothing kept on the device, no CyberSkill host. TestFlight or direct distribution first; a store listing and a native rewrite are out of 1.0 |

**Qualifying clauses appended (the v0.3 text stays):** D-001 (the shells show the same GUI), D-019 (a member key is
permitted where S allows it, never required), D-022 (S's recorded decision accepts that members' provider settings are
not checked), D-023 (member-key requests reserve nothing against the shared cap); one sentence on the exclusions of §8.

## 3. Inputs and answers

| ID | Question | Answer |
|---|---|---|
| U-20 | Whose key does a bring-your-own-key profile use? | **C**, both: organization's by default, a member's own where S allows it (DEC-288) |
| U-21 | What kind of macOS and iOS applications? | **A**, shells around the web application (DEC-287) |
| U-22 | How do the applications reach users in 1.0? | **A**, TestFlight and direct distribution to named testers (DEC-287) |

## 4. Proposals of this draft (P), Stephen's to change before acceptance

1. A member key only supplies the credential for a profile S has approved and evaluated; it cannot add a provider or
   model (AC-KEY-04).
2. A member's key is removed when that member's admission ends.
3. Sign-in in the applications runs in the system's browser session, because the identity provider refuses embedded
   web views (R-18).
4. The applications accept only an HTTPS address and keep nothing on the device beyond the web session.
5. Out of 1.0: a native rewrite, offline use, push notifications, a public store listing.

## 5. Criteria and risks

AC-KEY-01 to AC-KEY-04 and AC-APP-01 to AC-APP-03 (§9 of the merged text); R-18 to R-21 (§11).

## 6. Not changed

The gates, the GOD role, Spec-as-Source staging, distribution (D-027 to D-035), the platform (D-003), sign-in
(D-015), context selection (D-021), "AI is off in a fresh installation" (U-16 B), and the rule that a profile is
evaluated before it is enabled (D-020).

## 7. After acceptance

1. Decision rows that the baseline does not hold: CyberSkill's own paid-AI cap (DEC-021 is USD 0 today) and the
   add-profile screen that DEC-257 left out of 1.0.0.
2. A specification, plan and task revision stating D-036 and D-037, then its Gate 1.
3. The evaluation of the first cloud profile under the frozen contract (DEC-232) before it is enabled.
