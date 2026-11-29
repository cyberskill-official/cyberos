# Agent review: not a human review, not an approval

**Lens:** sources.
**Repository:** /Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-a367a41da0f2a7504
**Branch and head:** claude/baseline-v06-draft-96718f at 4d2cf918e. This review covers f0d837c3c, c232dff31, 67ad2008c and 4d2cf918e.

I worked read-only: no file was changed and nothing was committed, pushed or recorded.

**What I read:**
- `docs/product/baseline-v0.6-draft.md`, all 1,283 lines.
- `sdd/plan/ops/questions-batch-3-2026-11-29.md`, the batch 1 and batch 2 files and the batch 2 addendum.
- DEC-302 to DEC-305 and DEC-329 to DEC-335 in `sdd/records/decisions.md`.
- DEC-336, and §4 and §6 of `sdd/plan/ops/revision-v0.25.md`. Both are on branch analyst/revision-v025-2026-11-29, read with `git show`.
- `docs/product/baseline-v0.5.md` at the lines the draft quotes, plus D-038, U-27, AC-DAY-09, AC-TEAM-03, R-25, R-28 and R-33, line 200 (the collapse sentence) and lines 383-405.
- STRATEGY.md at tag v1.4.0. Its SHA-256 `d4e33165…155fe` matches the draft. I checked the lines newly cited for answer 1 B: 44, 107, 238, 279-291, 305, 311, 313-323, 327-342, 346-351, 379, 383, 440, 446-448, 458, 474, 516 and 537.
- `docs/guide/kit.md` §8-9, `sdd/sdd.toml` and the hand-over note.
- The round 8 reports for both lenses.

**What holds:**
- Every quotation checked is exact: Stephen's words in DEC-335 (draft l.909), DEC-330, DEC-304, DEC-303, DEC-302 point 4, DEC-329, the batch 1 Q7 A sentence, and the v0.5 quotations of l.54, D-028, l.635, l.811 and AC-DIST-06.
- U-31 to U-53 and D-046 to D-064 carry DEC-334 answers 1-13 and DEC-335 answers 1-10 without misstating them.
- The batch 2 mapping (Q1 to U-44 … Q10 to U-48) is right.
- The digest is cited nowhere as a source (l.32), and nothing in the draft contradicts it.
- The new strategy citations for answer 1 B are accurate.
- All six round 8 mediums are answered in the text:
  - Lens 1: M-1 at l.678; M-2 at l.292-301 and l.729.
  - Lens 2: M-1 at l.975; M-2 at l.308-311; M-3 at l.292-301 and §10 item 6; M-4 by U-53 at l.318-321 and 432-433.

## High

**H-1. The draft says DEC-335's answer 12 B, and with it answer 11, do not touch the baseline. DEC-335 and the batch 2 addendum say they restate the baseline's AC-TEAM-03.**
- **Places:**
  - l.909: "(12B answers the addendum, not this baseline)".
  - l.15: "No sentence of v0.5 is removed".
  - §8 l.1152: "every decision D-001 to D-045 and every criterion, except as the clauses of §2 read them".
  - Front matter l.6 (revision_scope) names neither DEC-335 nor the departures.
- **What is wrong:** DEC-335 says the answers shape "baseline v0.6 and the next revision".
  - Answer 12 B: "REQ-TEAM-11 and AC-TEAM-03 are restated first".
  - Addendum Q12 B: "it changes what full separation does, so REQ-TEAM-11 and AC-TEAM-03 are restated first".
  - DEC-335's pending `spec-debt-DEC-335` names AC-TEAM-03.
  - AC-TEAM-03 is a baseline v0.5 criterion (v0.5 l.934): "every request, refusal and gate outcome … is the same as before the change".
  - Answer 11 A changes the wording of a full-separation refusal. Answer 12 B changes a full-separation outcome.
  - Three more v0.5 statements are affected: R-33's mitigation (l.1089, "the full-separation path tested unchanged (AC-TEAM-03)"), and the small-teams "Does not change" (l.403-405, "every rule on a project of three or more people with the setting off").
  - Revision v0.25 §4 (analyst/revision-v025-2026-11-29, `sdd/plan/ops/revision-v0.25.md` l.81-83) says that "baseline v0.6 carries it into the baseline's own text". Its §6 opens `baseline-v06-team-exceptions` due at v0.6 acceptance.
- **Fix:**
  1. Add §2 clauses on AC-TEAM-03, R-33 and the small-teams "Does not change". They should state the two exceptions: database sentences use the glossary's words in place of the role letter, and in full separation the proof control and the queue item are offered to the newly designated evidence reviewer. Cite DEC-335 answers 11 A and 12 B.
  2. Delete the parenthesis at l.909.
  3. Add "and the clauses on AC-TEAM-03 and R-33" to §8. Add DEC-335 to the front matter's revision_scope.

## Medium

**M-1. The draft does not carry DEC-336's departures from v0.5.**
- **Places:** none of U-27, AC-DAY-09, R-25, R-28, "collapse", DEC-336 or T-DAY01-11 appears in the draft (searched). §8 l.1152-1154 keeps "first-day use and turn notices (D-038 to D-043)" and "every criterion" unchanged.
- **What is wrong:** DEC-336 moves the walk by people new to SDD from before SDD-DAY-01's Gate 2 to before the candidate is frozen. While Stephen works alone, he walks the four roles himself for that Gate 2. This departs from:
  - v0.5 U-27 A (l.983);
  - AC-DAY-09 (l.930: "fixed and walked again before Gate 2");
  - the §4 collapse sentence (l.200: "checked by the first-session walk");
  - R-25's mitigation (l.1081) and R-28's residual risk (l.1084);
  - D-038's boundary (l.126), which leans on AC-DAY-09.

  Revision v0.25 §4 (l.84-87) says "baseline v0.6 carries it", and §6 (l.124-125) makes it part of `baseline-v06-team-exceptions`.
- **Why medium and not high:** DEC-336 is not on this branch (it is on analyst/release1-tracks and analyst/revision-v025), and it takes effect only with v0.25's Gate 1.
- **Fix:** merge DEC-336's row into this branch, or wait for it. Then add §2 clauses on U-27 A, AC-DAY-09, the §4 collapse sentence, R-25 and R-28, plus a note on D-038, citing DEC-336. Name these clauses in §8. Without them the merged text cannot be accepted, because the open item is due at acceptance.

**M-2. Batch 3 Q2 (U-55) leaves out the part of its premise that speaks for option B.**
- **Places:** `questions-batch-3-2026-11-29.md` l.35-38; draft §4 U-55 (l.932); the departures row (l.869).
- **What is wrong:** Q2 says "DEC-334 answer 4 calls the kill switch an immediate stop and says off starts no job". It leaves out what the same answer also says:
  - Off "is the strategy's stopped state".
  - The kill switch "stays" a separate, immediate stop (batch 1 Q4 A).
  - The strategy defines that state as "Stopped state (a stop instruction or the kill switch): only hotfixes and pulling a bad release (A8.5)" (STRATEGY C9 L107; also C3 L44).

  So the literal reading of DEC-334 answer 4 is closer to B, and the recommended A departs from it. The question can still be asked, and the open item `evolve-hotfix-when-stopped` exists. But Stephen is asked to say "as recommended" on a premise that points only one way.

  The same applies to the departures row at l.868, which credits U-34 A for "nothing runs when stopped". That departs from A8.5 L446, where the combine agent's merge of main and its filing of incoming results still run when stopped, and U-34 A's own words adopt the strategy's stopped state.
- **Fix:**
  1. In Q2's lead and in U-55's row, add: "DEC-334 answer 4 also calls off 'the strategy's stopped state', in which the strategy runs only hotfixes and pulling a bad release (C9, L107), so A departs from that reading and B keeps it."
  2. Re-source the l.868 row as "U-34 A as read by this draft; proposal n", or add it to U-55's scope.

## Low

- **L-1.** D-064 (l.110) and §3 (l.248) say the off setting is "read from the base branch, as every (other) kit value is". `docs/guide/kit.md` §8 item 2 and §9 say this only of `sdd/kit.py`, the `[kit]` pin and `[review]`. The records check runs `status.py --check` on the pull request. Fix: "as the `[kit]` pin and `[review]` are (kit.md §8 item 2, §9)".
- **L-2.** "Maintainer" is back in the new answer 1 B text: l.443, l.447, l.452, and AC-EVO-22 at l.1124 ("the rules file's maintainer marked approved"). Round 7 M-3 removed it. The draft's rules file names approvers and an owner, not a maintainer, and A3.7 L238 also accepts an approver's answer. Fix: "an approver" (or "the owner" if meant), and in AC-EVO-22 "an approver of the rules file".
- **L-3.** §10 item 11 (l.1255-1256) still says "AC-MOD-01 to -06 and AC-EVO-01 to -21". AC-MOD-07 and AC-EVO-22 to -24 now exist, and D-064 is in §2. Fix: "AC-MOD-01 to -07 and AC-EVO-01 to -24", and name D-064 in the module-core spec section.
- **L-4.** The batch 2 file's status line (`questions-batch-2-2026-11-29.md` l.5) still reads "not asked yet", but DEC-335 records the answers to it. Fix: "asked in session on 2026-11-29; answered by DEC-335", as batch 1's status says.
- **L-5.** In batch 3 Q2 A (l.41) and in U-55 A (draft l.932), "a bad release stays out until a person acts" can be read as "pulled", when under A the bad release stays published. Fix: "a bad release stays published until a person pulls it".
- **L-6.** Batch 3 Q3 B and C (l.54-58) and U-56 (draft l.933) would replace DEC-302's CyberOS sentence ("a defect … may be fixed, a specification that is wrong becomes a proposal") and DEC-334 answer 6. The options say only that the constitution revision must allow it. Fix: add "and replaces that sentence of DEC-302 and DEC-334 answer 6" to B and C.
- **L-7.** Leftovers from round 8:
  - Lens 2 L-2: "off" still has a second sense in a repository (l.593: "off is the strategy's stop instruction"; proposal 7 at l.967).
  - Lens 1 L-6, in part: proposal 24 (l.1032-1035) still gives the owner "name the installation", which neither U-35 A nor U-52 A says. It is not marked "Stephen to confirm".

  Fix: "the stop instruction" at l.593 and l.967. Either mark proposal 24 for confirmation (that makes ten in §9 point 2 and in batch 3's lead), or leave naming the installation to the approvers.
- **L-8.** Revision v0.25 §4 says baseline v0.6 takes "DEC-334 answers 1 to 13 and 15". The draft takes 1-13 (l.16, l.55) and says nothing of answer 15 (cloud build sessions). Fix one of the two texts: answer 15 is not a baseline matter, so correcting the annex is the smaller change.
- **L-9.** The paused state at l.430-431 lists "no audits, fix rounds, batches or feature work" but leaves out fitness. It also does not say that hotfixes, pulling a release and nightly fuzzing continue (L107; L440 for the week's ceiling), and under answer 1 B these jobs exist. Fix: add "fitness", and "hotfixes, pulling a release, nightly fuzzing and signals continue (C9, L107)".

## Nit

None.

## Batch 3: are the questions real?

- Q1 (U-54) and Q2 (U-55) are the open items DEC-335 opened.
- Q3 to Q5 (U-56 to U-58) are not settled by any decision row, and each follows from answer 1 B or 9 C.
- Each has options, a trade-off and a recommendation.
- Weaknesses: Q2's premise (M-2) and Q3's options (L-6).
- No decision that is still needed is missing from the batch. The DEC-335 11/12 and DEC-336 departures need no question, only text (H-1, M-1).

**Findings at medium or higher: 3** (1 high, 2 medium).
