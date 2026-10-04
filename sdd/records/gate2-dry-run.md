---
id: REC-GATE2-DRYRUN-001
title: DRY RUN — rehearsal of the hand-recorded first Gate 2 on SDD-GOD-01 (records only)
version: 0.1 (2026-10-04)
derives_from: T-EVID01-04; format sdd/records/gate2-record-and-review.md (REC-GATE2-FORMAT); tasks §15 "First Gate 2", §16 SDD-GOD-01; DEC-051, DEC-061, DEC-067; PRG-083…090, PRG-110, PRG-133…136, PRG-164, PRG-205; sdd/records/evidence/ci/MANIFEST.md
audience: Demo (evidence reviewer — reviews this rehearsal), Stephen Cheng (approver)
---

# DRY RUN — not a Gate 2 verdict, not a review, not acceptance

**DRY RUN.** This annex rehearses the records of `gate2-record-and-review.md` §1–§4 on an existing reported-complete delivery, from the records only: the two logs, git history and the stored test reports. Nothing here is a review, an assessment or a verdict; it carries no gate tokens, and no row in either log carries one for it (C-15). Where evidence does not exist it is written as **missing**, with the record that shows why; nothing is reconstructed (C-17). Prepared by the implementer session of T-EVID01-04 (Claude, coding agent, C-39) on 2026-10-04.

## 1. The delivery rehearsed and why

**SDD-GOD-01 — GOD role and recorded overrides** (tasks §16): T-GOD-01, T-GOD-02a, T-GOD-02b, all reported complete (PRG-084, PRG-110, PRG-134), two of them with a staging check recorded (PRG-085, PRG-135; T-GOD-02a's implementation row PRG-089 has its staging check PRG-090). It is small, complete on the task board, and a real future Gate 2 subject: DEC-051 forbids any GOD grant or override "before the GOD-role delivery passes Gate 2". Whether the GOD role gets its own Gate 2 or is accepted only inside the integrated first GUI (tasks §15: the first Gate 2 accepts T-READY01-01, not each wave) is the approver's decision and is not assumed here.

## 2. Delivery manifest (rehearsed, §1 of the format)

<!-- BEGIN DELIVERY MANIFEST -->
package:            SDD-GOD-01 (T-GOD-01, T-GOD-02a, T-GOD-02b) — DRY RUN, not a Gate 2 subject
approved revision:  T-GOD-01, T-GOD-02a: Gate 1 approval DEC-051 a04a9795a4bc3dd418a04acb0d3170a16d79e1d1; T-GOD-02b: Gate 1 approval DEC-061 4d33b5309ba387722506f9a2594097ead1c70117
delivered commit:   31eb1303a07ca99a13105bcb0e861d47aa47da99 (T-GOD-02b; T-GOD-01 and T-GOD-02a commits are its ancestors)
tasks:              T-GOD-01 · commit 1dd3922b7db98fd1de47ea4f3ca272d929955214 · completion row PRG-084 · binding row none
                    T-GOD-02a · commit c0ea8496ec1d44d069c4c8eea03a9b1b941a19fd · completion rows PRG-089 (as T-GOD-02), PRG-110 (rename) · binding row none
                    T-GOD-02b · commit 31eb1303a07ca99a13105bcb0e861d47aa47da99 · completion row PRG-134 · binding row none
CI reports:         1dd3922b7db98fd1de47ea4f3ca272d929955214 · report-sha256:010fd484abeac6ab821bff5c60f8d419f0700ba745009dd735917a791bccec46 · 94/94/0
                    c0ea8496ec1d44d069c4c8eea03a9b1b941a19fd · report-sha256:864c6bef37080c22e48a37617f96072e147894744a2796591217d6699d5b8c16 · 102/102/0
                    31eb1303a07ca99a13105bcb0e861d47aa47da99 · report-sha256:a06a9770940e8749a01e17496047d12f81a2c7bd0cedd5fca39b7c876cd1b448 · 146/146/0
staging reports:    not stored — PRG-085 (94/94), PRG-090 (102/102), PRG-135 (146/146) record counts only; none of the three rows names the tested commit
migrations:         0013_god_role_overrides.sql, 0014_gate_overrides.sql, 0019_gate2_overrides.sql · staging PRG-085, PRG-090, PRG-135 · main: carried by 0001–0024 (PRG-164, main-schema 0024_handoffs PRG-183)
generated scope:    missing — no coverage-inventory version and no changed-unit list is recorded for this delivery
GOD overrides:      none recorded in the logs (status.py "GOD overrides recorded": none)
<!-- END DELIVERY MANIFEST -->

Delivery digest of the block above, computed with the command of the format §1 on this file as committed (DRY RUN value, cites nothing): `79b029cbfa912c4a6cc90c9e13d21cc850703532fbaf34c97ae2d3338b1ec0fa` (1858 bytes).

The three CI digests were checked against the stored files: `python3 sdd/tools/archive_evidence.py verify` reports every stored report matching its manifest row (23 reports, 0 problems on 2026-10-04), and the three rows above are those of `sdd/records/evidence/ci/MANIFEST.md` for the three commits (head = name: yes, success: True).

## 3. What the records hold per criterion (input to the evidence review — not an assessment)

Criteria per tasks §16. Test names and counts are read from the stored CI reports above; nothing was re-run for this annex.

| Task | Criteria | Deciding check (tasks §16) | Stored evidence at the task's commit | At the delivered commit 31eb1303 |
|---|---|---|---|---|
| T-GOD-01 | AC-34, AC-35 | route-level API tests plus staging-branch privilege probes | 1dd3922b: `tests/god.test.ts` 8/8 (incl. "the anon and authenticated roles cannot execute the transition functions or read holders of others", "is immutable: no update or delete even with full table privileges (C-32)"); `tests/api/god.test.ts` 3/3 | `tests/god.test.ts` 8/8; `tests/api/god.test.ts` 4/4 |
| T-GOD-02a | AC-09, AC-10 (Gate 1 part), AC-18, AC-34 (revision, package, project home) | as above, plus race test override + supersession | c0ea8496: `tests/gate_overrides.test.ts` 7/7 (incl. the C-10 readiness override, the race "exactly one supersedes"); `tests/api/god.test.ts` 4/4 (incl. the T-GOD-02 approve-citing-an-override route case) | `tests/gate_overrides.test.ts` 7/7 |
| T-GOD-02b | AC-10 (Gate 2 part), AC-16, AC-18, AC-34 (delivery surface) | as above, plus race test override + Gate 2 + supersession | 31eb1303: `tests/gate2_overrides.test.ts` 10/10 (incl. "a C-11 override does not clear blockers; C-12 does", "override + Gate 2 racing a replacement Gate 1 approval resolves by order"); `tests/api/gate2_overrides.test.ts` 1/1 | same |

Staging-branch privilege probes, which tasks §16 names as part of the deciding check ("PGlite cannot catch grant gaps"), passed per PRG-085, PRG-090 and PRG-135 by their recorded counts; **their reports are missing** (overwritten on Stephen's machine before RW-ENF-04; MANIFEST.md says so).

## 4. Rehearsal of the reviews and the verdict (format §2–§4)

| Record | State in the records | Consequence for a real Gate 2 |
|---|---|---|
| Evidence reviewer's review (§2) | **missing** — no review of this delivery by Demo exists; no per-criterion assessment, no `Checked:` line | blocks: every criterion would be unassessed (AC-16) |
| Own-contribution review (§3) | **missing** — Stephen directed the coding agent for all three tasks (PRG-083, PRG-133: implementer sessions under DEC-041), so C-11 applies; no review of the delivered commit by another member exists | blocks (C-11); a C-11 GOD override is not available before the GOD-role Gate 2 (DEC-051) |
| Commit binding (C-40) | **missing** — the completion rows predate the convention (PRG-178); the commits above are identified from git history, whose subjects name the tasks and records rows | to be stated in the manifest of a real Gate 2 as found here, not back-filled into old rows |
| Staging reports | **missing** (counts only) | the deciding check's staging part rests on counts in rows; the approver decides whether a new staging run on the delivered commit, stored with its digest, is required |
| Generated scope (AC-42) | **missing** — no coverage-inventory version or changed-unit list is recorded for this delivery; the proof slice (T-SOURCE01-03/04) is not started, so no generated scope is demonstrated in the records, but non-applicability needs the inventory version | blocks: a decision silent on generated scope cannot be recorded |
| Governing revision | the tasks were approved under a04a9795 (DEC-051) and 4d33b530 (DEC-061); the governing approved subject is now 8b8f8de8e3618ee8638fa0e8b1e4a49f2146c1bd (DEC-075, revision v0.4), which adds AC-41 and AC-42 | open question for the approver: which revision's Gate 2 conditions judge a delivery built before v0.4 |
| Verdict entry (§4) | **not written** — the rehearsal stops here; the fields it would carry are listed below without the gate tokens | — |

Fields of the verdict entry as rehearsed (no tokens; DRY RUN): verdict — none; subject — the delivered commit 31eb1303a07ca99a13105bcb0e861d47aa47da99; delivery digest — the value in §2; scope — SDD-GOD-01; implements — DEC-051 a04a9795, DEC-061 4d33b530; evidence review — missing; C-11 review — missing; generated scope — missing; GOD overrides — none. Sign-off lines per C-34 — approver: Stephen Cheng (no verdict given) · evidence reviewer: Demo (no review) · second reviewer: Demo (no C-11 review) · PM·BA: Stephen Cheng · architect: Stephen Cheng · designer: none separate (DEC-072) · developer: Claude Code (tool identity, C-39; no authority).

**Result of the rehearsal:** on the records alone, a Gate 2 of SDD-GOD-01 could not be recorded today: the evidence review, the C-11 review and the generated-scope statement are missing, and the staging evidence exists as counts only.

## 5. What the rehearsal taught about the format (for the evidence reviewer)

- DR-01: pre-convention deliveries have no binding rows; the format's "binding row" field needs "none — from git history" (used above), and the reviewer should check the git subjects himself.
- DR-02: a package delivered across two Gate 1 revisions needs one "approved revision" line per task (used above); the verdict's "Implements" field lists both.
- DR-03: a hand-recorded Gate 2 has no product-side coverage inventory to cite; until the inventory exists in the main project (T-SETUP01-02), the repository needs a recorded inventory version for AC-42, or the approver records why none applies — a decision for the approver, not taken here.
- DR-04: staging runs before RW-ENF-04 cannot be cited by digest; a fresh staging run on the delivered commit, stored with `archive_evidence.py archive --kind staging`, would close that gap.

## 6. Evidence reviewer's review of this dry run

Not yet written. Demo reviews this annex as the evidence reviewer (T-EVID01-04 deciding check): sections cited, findings with ids or an explicit none, and a `Checked:` line, posted from his own account on the pull request of T-EVID01-04 and recorded by an analyst session.
