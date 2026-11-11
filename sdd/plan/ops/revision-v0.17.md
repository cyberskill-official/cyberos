---
id: REV-SDD-017
title: Revision v0.17 — change manifest and review guide (package candidate 1)
date: 2026-11-12
status: draft package for RV17 and Gate 1; not reviewed or approved
derives_from: DEC-259, DEC-261, DEC-262, DEC-263; REC-AUDIT-005 db-gates-1#11
owner: Stephen Cheng (answers, Gate 1); Claude (analyst, draft); Demo (RV17)
branch: rev/v0.17-2026-11-12
---

# Revision v0.17 — the organization owner after the first (SDD-OWNER-01)

The state audit REC-AUDIT-005 (`sdd/records/audit-2026-11-10-state-machines.md`, db-gates-1#11) found that after the first organization owner (S) an installation has no way to appoint a later owner, and none to continue when its only owner cannot sign in. A first fix on the bug path, several owners with an end control, was removed before it merged, because ending an owner is stated nowhere and a second owner could grant the GOD role against C-05a (DEC-259). This package states the behaviour as Stephen decided it (DEC-261 to DEC-263) and adds one work package, SDD-OWNER-01. No code is written before its Gate 1.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.11; §2 one permission row; REQ-DIST-07 one sentence restated (later owners: by handover, or by owner recovery as the one exception); new REQ-DIST-14, REQ-DIST-15; §15 AC-64, AC-65; §16 one paragraph; §17 one row | DEC-259, DEC-261 to DEC-263 |
| `sdd/plan/plan.md` | version 0.16, derives from SPEC v0.11; §6 rows 64 and 65 and a note after the table; new §15 | DEC-259; DEC-248 |
| `sdd/tasks/tasks.md` | version 0.16, derives from SPEC v0.11 and PLAN v0.16; §1 row "v0.17 package"; new §25 SDD-OWNER-01 with T-OWNER01-01 and -02 | DEC-259 |

Not changed: `sdd/constitution.md` (v0.8), `sdd/plan/architecture.md` (v0.3), `sdd/plan/adr/**`, the baselines. One approved sentence is reworded (REQ-DIST-07, on later owners); no other requirement, criterion or task of an earlier revision is.

## 2. What it states

| Stephen's decision | Requirement, criterion, task |
|---|---|
| DEC-261 ("A: one, handed over"): one owner at a time; the current owner hands the role to an admitted person in one recorded act | REQ-DIST-14, AC-64, T-OWNER01-01 |
| DEC-262 ("A: stays until revoked"): a handover leaves the GOD role with its holder until the new owner revokes it | REQ-DIST-14, AC-64, T-OWNER01-01 |
| DEC-263 ("A: installer recovery"): when the only owner cannot sign in, the operator recovers the role with an installer command, recorded as a decision | REQ-DIST-15, AC-65, T-OWNER01-02 |

## 3. Points the approver should know before Gate 1

### 3.1 The baseline sentence

The accepted baseline v0.3 says, in "First organization owner without SQL (D-031)": "It then closes for good, and later owners are appointed only through the GUI by S." Owner recovery (DEC-263) is not an appointment by S, so REQ-DIST-15 is an exception to that sentence, and the specification says the baseline governs where the two disagree (§0).

The package's reading, which RV17 should check: the sentence stands under "Adds (P)", a reviewer proposal and not one of the baseline's decided requirements (Stephen's answer U-09 A covers the first owner's mechanism only), and §0 lets a P be changed by a product decision, which DEC-263 is. The baseline's decided outcomes hold: the first-owner step works once and stays closed (D-031, AC-DIST-08); there is one S, never created by SQL, because the role moves only at a verified sign-in inside the application (D-027); nobody needs an SQL editor (AC-DIST-01). Three conditions go with this reading: spec §16 states it in so many words (done); the next baseline revision rewords the sentence (open item `baseline-later-owners-sentence`); and the Gate 1 verdict names the exception.

If the reading is not accepted, the fallback is a candidate 2 with the handover only (REQ-DIST-14), and owner recovery after a baseline revision.

### 3.2 Choices that are the analyst's, not answers of Stephen's

Gate 1 on this package accepts them; any of them can be changed first. They are listed in spec §16.

1. **When the role moves in an owner recovery.** The command changes no role by itself; the named person takes the role at their next verified sign-in (DEC-263 says first, as at install), under the first owner's identity checks, so there is always exactly one S.
2. **Admission.** That sign-in admits the named person if they are not yet admitted.
3. **Protections around a pending owner recovery.** It is shown on the administration screen with its expiry; it lapses after seven days; the current S can cancel it (a recorded decision); a second command replaces it; a handover ends it. Diagnostics show its time and method, never the email. The command cannot verify that the owner is lost and records the reason for that purpose; the operator's name is recorded as given.
4. **Where the command is refused.** Where no S has ever existed (the first-owner step applies; a wrong first-owner configuration is corrected by installing again), for an email outside the sign-in domain, and for the current owner's own email.
5. **The GOD role in an owner recovery.** DEC-262's rule for the handover is applied to owner recovery too: every GOD holding stays until the new owner revokes it.
6. **Identity checks at a handover.** The new owner's account passes the first owner's checks: a verified Google identity for that exact address, no password, no other identity.
7. **One owner enforced by the database.** T-OWNER01-01 adds a unique index over all current owner rows (the index of migration 0109 only stops one person holding two), behind a count-only check, with a read-only count on each database before its push.
8. **CyberSkill's own installation.** The application offers the handover in every installation and does not check where it runs. Neither a handover nor an owner recovery there makes anyone but Stephen S while the baseline, REQ-DIST-02 and C-05a name him, and the command is run there only under Stephen's own recorded authorization naming it. This is a rule for CyberSkill, written into the specification.

## 4. What the reviewer should examine (RV17, Demo)

1. That the package changes nothing but the items of §1: `git diff a8b16cb8c <package commit> -- sdd/constitution.md sdd/specs sdd/plan/plan.md sdd/plan/architecture.md sdd/plan/adr sdd/tasks`.
2. REQ-DIST-14 against DEC-261 and DEC-262, and REQ-DIST-15 against DEC-263; the restated sentence of REQ-DIST-07.
3. The reading of §3.1: `docs/product/baseline-v0.3.md`, "First organization owner without SQL (D-031)", D-027 and the labels of its §1, against spec §0 and §16.
4. That AC-64 and AC-65 are each testable (C-36), cover their requirement clause by clause, and map to rows 64 and 65 of plan §6 and to T-OWNER01-01 and -02 with a deciding check, judge and Files.
5. That nothing contradicts REQ-DIST-01, REQ-DIST-02, REQ-ACC-04, REQ-ACC-05, AC-DIST-01, AC-DIST-02, AC-DIST-08 or constitution C-05a; and whether a pending owner recovery is protected well enough against a mistaken or stale use (§3.2 point 3).
6. Subject hashes: run them yourself at the package commit (`git show <commit>:<path> | shasum -a 256`) and paste the output (DEC-147).

## 5. Path to governing

1. Done: Stephen's answers (DEC-259, DEC-261 to DEC-263); three local agent review rounds until no medium was open; package candidate 1 committed and hashed in §6.
2. C-11 review RV17 by Demo with own hashes (`rv17`).
3. Gate 1 verdict by Stephen naming the package commit, scope SDD-OWNER-01, and the exception of §3.1; the analyst records it (`gate1-v017`).
4. An implementer session then does T-OWNER01-01 and -02 on one branch and pull request; its migrations go to staging, pilot and main under per-push authorization.

Until the Gate 1 verdict names the package commit, `status.py --check` on this branch reports the approved files as edited; that is expected for a package candidate.

## 6. Package candidate 1 (2026-11-12)

Commit `d00a56183d08cf9a2540d330cbb8e0dc4fc6b1ba` on `rev/v0.17-2026-11-12`, from `impl/first-wave` a8b16cb8c with the records commits of DEC-259 to DEC-263 under it. Subject SHA-256 at that commit (RV17 recomputes them):

| File | SHA-256 |
|---|---|
| `sdd/constitution.md` (unchanged, v0.8) | `76746cc6e87b659792a906db36d539c045683064e2ae5286237891f1743faa62` |
| `sdd/specs/sdd-first-gui/spec.md` (v0.11) | `cb108000febe35692391dd9b788da077cdfd28b32cbfabc552d14ab64066454f` |
| `sdd/plan/plan.md` (v0.16) | `3a7e32ef763f17a908e3e0bdf4104ce713f550cb2443f4d2c9a5049e29722a14` |
| `sdd/plan/architecture.md` (unchanged, v0.3) | `5e4ae61fe57adb3e8acc56963d93f9125f2deecbfcaddefea6dded36dfe08537` |
| `sdd/tasks/tasks.md` (v0.16) | `39343ec4d5ba76fd4283a98a0696302a90745b78260efe5621b493a2996f4d2c` |

Agent pre-review: three local rounds by one fresh-context sub-agent (read only). Round 1 found one high (the plan claimed the 0109 index keeps one owner; it keeps one row per person) and eight mediums, mainly missing protections around a pending owner recovery; all fixed. Round 2 found two mediums (the cancel control had no refusal criterion; two analyst choices were missing from spec §16) and five lows; all fixed. Round 3 found nothing of medium or higher.
