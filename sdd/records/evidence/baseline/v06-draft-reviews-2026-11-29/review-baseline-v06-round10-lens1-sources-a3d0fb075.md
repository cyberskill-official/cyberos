Agent review, round 10, SOURCES lens. This is not a human review and not an approval. I changed, committed and pushed nothing.

Subject: the worktree `/Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-a367a41da0f2a7504` at `a3d0fb075`. Files checked:
- `/…/docs/product/baseline-v0.6-draft.md` (the draft)
- `/…/sdd/plan/ops/questions-batch-3-2026-11-29.md` (batch 3)
- `/…/sdd/plan/ops/questions-batch-2-2026-11-29.md` (batch 2)

They were checked against:
- DEC-302, DEC-304, DEC-329, DEC-334 to DEC-337 in `sdd/records/decisions.md`
- PRG-2476 to PRG-2478
- `sdd/plan/ops/revision-v0.25.md` §4 and §6, and spec v0.17 §16 and AC-TEAM-03
- `docs/product/baseline-v0.5.md`
- the batch 1 and batch 2 option texts
- `docs/guide/kit.md`
- STRATEGY.md at tag v1.4.0, extracted with `git show` from `/Users/anhtrinh/Projects/auto-evolve-strategy`. Its SHA-256 is d4e33165…155fe and it has 550 lines, which matches the draft's header.

## Round-9 findings

I tried to refute each fix; where I name a residual problem, it is below.

- **H-1: fixed** at draft l.178-186 and §8 l.1209-1211. It names AC-TEAM-03, R-33's mitigation and the small-teams "Does not change" (v0.5 l.403-405). One wording gap remains (M-5).
- **M-1: fixed** at l.187-194. It covers U-27 A, AC-DAY-09, the D-038 note, the §4 collapse sentence (v0.5 l.200), R-25 and R-28. This matches DEC-336 and revision §4 l.84-87. Keeping the tour question for both walks matches review note N (revision l.189).
- **M-2: fixed** at batch 3 l.36-40 and draft l.976 and l.468-470. Both readings are now given. "Off starts no job" is supported by batch 1 Q4 A ("no new round and no scheduled job starts").
- **L-1 to L-9:**
  - L-1, L-3, L-4, L-7, L-8 and L-9: fixed. The paused-state text at l.462-464 matches C9 L107 word for word. The stop-instruction text at l.628-629 matches L432 and L448.
  - L-2: fixed for feature lanes, fitness and triage. One "owner" sentence remains that contradicts the draft's own definition (M-6).
  - L-5: the option text is changed and is accurate for option A.
  - L-6: changed, but it still overstates what DEC-302 says (L-f).
  - Proposal 24's new extension is itself wrong (M-4).

## High

None found.

## Medium

**M-1. Proposal 36 departs from U-36 A but is not marked "Stephen to confirm".**
- Where: draft l.711-713, l.104 (D-056 boundary), l.1135-1136, AC-EVO-12 (l.1167); §9 point 2 (l.1237-1246); batch 3 l.18.
- What is wrong: l.711 defines "beside SDD" as "with the kit on", so a repository with the kit off behaves as alone.
- Evidence:
  - The option Stephen chose (batch 1 Q6 A, l.39) says "Where SDD is installed, its decisions … go into SDD's records". DEC-334 (6) says "with SDD, SDD's records".
  - D-064 says kit off "is not removal" (l.289) and nothing is uninstalled, so SDD is still installed while the kit is off.
  - The proposal's own "Alternative" (keep writing into SDD's records) is the literal reading of his answer.
  - The draft's rule at l.983-985 says a proposal that goes beyond his recorded words is marked "Stephen to confirm".
- Fix: add "**Stephen to confirm at acceptance**" to proposal 36. Add it to §9 point 2 and to batch 3 l.18, which makes fourteen.

**M-2. Proposal 36 leaves the kit-off and kit-on transitions unspecified.**
- Where: draft l.711-713, l.727-728, AC-EVO-11 (l.1166), AC-EVO-12 (l.1167).
- What is wrong, case 1 (kit goes on again): EVOLVE has written its own decision queue, lessons and hand-over files while the kit was off. With the kit on, D-056 and AC-EVO-11 say none of those files exists after a round. And a pause whose question sits only in EVOLVE's queue can then be released only by a decision row.
- What is wrong, case 2 (kit goes off): if the loop is paused on an SDD open item, AC-EVO-12 says a decision row no longer releases the pause, and EVOLVE's own queue holds no such question. Nobody can release that pause.
- An implementer has to guess both cases.
- Fix: one sentence in D-056 and proposal 36. When the kit changes state, EVOLVE carries its open questions, lessons and hand-over across to the other set of records at its next start, and a pause keeps its question in the new place. Add one AC-EVO-12 case for each direction.

**M-3. Proposal 35 leaves out kit settings that decide what is checked once the kit is on again.**
- Where: draft l.112, l.272-280, l.1130-1134, AC-MOD-07 (l.1155), R-50 (l.1204).
- What is wrong: the draft says "Rows written while it was off are then checked like any others" (l.280), and AC-MOD-07 says the first push "fails on the broken row". The list of protected files is only `[kit]`, `sdd/kit.py`, `[review]` and the kit's workflows.
- Evidence from `docs/guide/kit.md`:
  - l.140 (`enforcement.from_prg`/`.from_dec`): records are checked only "from these numbers on", and a value may lie "one past the last row". An unreviewed change to `[enforcement]` while the kit is off can therefore exempt every row written during the off period.
  - l.159: narrowing `[evidence]` "narrows enforcement without a message".
  - l.126: `[roles]` decides whose verdicts pass.
  - l.138: `[gate-change]` already treats `[repository]`, `[implementation]`, `[kit]`, `[roles]`, `[review]` and `[enforcement]` as the tables that decide the gate.
- Fix: widen proposal 35, and with it D-064, R-50, U-57's shared sentence, AC-MOD-07 and §10 13b, to every table l.138 names plus `[evidence]`. Otherwise, drop the "checked like any others" claim and state the gap in R-50's residual.

**M-4. Part of proposal 24 is called beyond his words when U-52 A already decided it.**
- Where: draft l.1079-1081, §9 point 2 (l.1242-1243), batch 3 l.18 ("proposals 24 (in part)").
- What is wrong: the draft says "U-35 A names ceilings only; giving the owner alone release authority … goes beyond it".
- Evidence: DEC-335 answer 4 says "ceilings and release authority are the owner's". Batch 2 Q4 A (l.111) has the same words, and the draft's own U-52 row (l.966) repeats them. Only "names the installation" goes beyond his words. Proposal 25 is handled correctly as "decided by U-52 A"; this part of proposal 24 should be handled the same way.
- Fix: in proposal 24 and §9 point 2, say that release authority is decided by U-52 A and only naming the installation remains to confirm. Proposal 24 stays in the count, so the number does not change.

**M-5. The DEC-335 answer 12 clause is narrower than the approved restatement.**
- Where: draft l.183-185.
- What is wrong: the draft offers the control to "the newly designated evidence reviewer".
- Evidence: spec v0.17 AC-TEAM-03 (spec l.464), approved under DEC-337, says "the current evidence reviewer who did not create the run, a newly designated one included". The draft's version leaves out a current reviewer who is not new and leaves out the run-creator exclusion. The baseline would then disagree with the approved spec it governs.
- Fix: take the spec's sentence word for word: "the current evidence reviewer who did not create the run, a newly designated one included, … but not one who recorded, as the evidence reviewer of its time, a proof of that run that does not count for that version".

**M-6. The guardrails and the "owner" definition disagree on who merges rules changes.**
- Where: draft l.424-425 ("a rule changes only by a pull request the owner merges (L103)").
- What is wrong: the draft's own definition gives the owner only the changes that raise a ceiling, turn release authority on or name the installation. Every other change is merged "by the approvers the rules file names for it" (l.333-336, l.684-686, departures row l.919).
- Evidence: strategy L103 says "maintainer", and L135 maps the maintainer to the named approvers. An implementer would have to guess who may merge an ordinary rules-file change.
- Fix: replace l.424-425 with "a rule changes only by a pull request merged as the words above say (the owner's three kinds by the owner, others by the named approvers) (L103; L135)".

## Low

- **L-a** (l.112, D-064 boundary): "While off nothing is checked" contradicts proposal 35 in the same row. Fix: "While off nothing but the kit's trust files is checked".
- **L-b** (AC-MOD-07, l.1155): the test covers only "the pin's signer", while the proposal covers the whole `[kit]` pin. It also does not say whether an exempt author's change to a trust file passes. Under "the project's review rule" (l.272) it would. Fix: test any change of the pin, and state the exempt-author outcome.
- **L-c** (l.266 against l.272): the off key lives in `[kit]`, and "the `[kit]` pin" is protected. It is unclear whether the pull request that turns the kit back on falls under the review rule. Fix: say "the pin's four fields" or "the whole `[kit]` table".
- **L-d** (§10 item 18, l.1350): this item is stale. It calls `spec-debt-DEC-334` open, but PRG-2477 resolved it by f73804968 under DEC-337. Fix: delete the item or mark it resolved.
- **L-e**: revision v0.25 §6 step 4 (l.123-125) says the analyst opens `pending:baseline-v06-team-exceptions`, due at v0.6 acceptance. No row opens it (grep of `sdd/records/*.md`: 0 hits), and the draft's `open_item:` (l.7) does not name it. Fix: open it in a records row and list it in the front matter, so that acceptance resolves it.
- **L-f** (batch 3 l.58, l.64, l.67; draft U-56 l.977): "DEC-302 lets the loop fix defects and propose, nothing more" and "replaces the sentence". DEC-302 scopes that sentence "In CyberOS", and neither it nor DEC-334 (6) says "only". Fix: "goes beyond the sentence … (read as the loop's whole remit beside SDD)".

## Proposals 35 and 36

Both are real proposals: each states an alternative and a reason, and neither is recorded as decided. Proposal 35 is correctly marked as narrowing answer 9 C, but its list of files is incomplete (M-3). Proposal 36 is not marked (M-1) and leaves the transitions open (M-2).

Count at medium or higher: 6 (0 high, 6 medium).
