Round 12, sources lens, on commit `0d1b3981b`: one new medium finding is open (the sentence that removes items from SDD's records when the kit is switched off) and one low remains (the front matter cites PRG-2480, which no branch holds). This is an agent review, not a human review and not an approval. I read only, through `git diff`/`git show`/`git grep`; nothing was checked out, changed, committed or pushed.

What I checked: `git diff 247f8e8cd 0d1b3981b` in `/Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-a367a41da0f2a7504`. It touches `docs/product/baseline-v0.6-draft.md` and `sdd/plan/ops/questions-batch-3-2026-11-29.md`. I compared it with strategy v1.4.0 (C8 L92, A1 L135), DEC-335, batch 2 Q4, `docs/guide/kit.md` at `0d1b3981b`, and the records at `0d1b3981b` and on every local and remote branch.

## Round-11 findings

I tried to refute each fix before accepting it.

- **M-1: fixed.** The candidate is now "the working-branch head after the batch merges, which a clean audit then read (C8, L92)". It is the same at D-062 (l.114), §3 pilots (l.889) and AC-EVO-19 (l.1194). This matches C8 L92: batch to main, audit main's head, release that audited commit.
- **L-1: fixed.** AC-MOD-07 (l.1175) adds `[review]` and "any other key". The two keys it names, `custody.baselines` and `approved.paths`, exist in kit.md l.132 and l.134.
- **L-2: not fixed.**
  - The front matter (l.7) now cites "PRG-2480" for `baseline-v06-team-exceptions`.
  - No row PRG-2480 exists at `0d1b3981b` or on any local or remote branch (`git grep`; the last row is PRG-2478).
  - So the item is still unopened, and the citation points to nothing.
  - Fix: write the row before this branch merges, or cite "revision v0.25 §6 step 4, not yet opened" until it exists.
- **L-3: fixed** (l.690, AC-EVO-07 l.1182).
- **L-4: fixed** (§9 point 4, l.1274).
- **The author's change to proposal 24** (l.1089-1092, §9 point 2 l.1266, batch 3 l.19) is correct to its sources.
  - DEC-335 answer 4 answers batch 2 Q4, which asks only "Beside SDD, who does…" (batch 2 l.103).
  - U-35 A gives the owner only the ceilings, and U-38 A names no owner.
  - So release authority as the owner's act in a project standing alone does go beyond Stephen's recorded answers, and marking it to confirm is right.
- **The consistency lens's items:** I could verify only those that appear in this diff.
  - The setup ceiling is now "an amount for setup only, beside D-055's other amounts" (l.546).
  - §6 says that what CyberOS schedules is checked at adoption (l.1164), and the U-58 row now points to §10 item 19 (l.1259).
  - Proposal 36 now gives the kit-off merge rule.
  - All of these agree with their sources. I did not see the consistency lens's report, so I cannot confirm each of its findings one by one.

## High

None found.

## Medium

**M-1 (new). When the kit is switched off, the loop would remove items from SDD's append-only records.**

Where:
- D-056 intro (l.721): "carries its open questions, its lessons and its hand-over to the other set of records and removes them from the set it leaves"
- Proposal 36 (l.1148-1152): "removes it from the one it leaves"
- AC-EVO-11 (l.1186): "leaves none in the set it left"

What is wrong: when the kit goes off, the set the loop leaves is SDD's records. There, an open question is a `pending:` token in a log row, and a hand-over is a session row in `progress.md`. These cannot be removed:
- kit.md l.96 calls `decisions.md` and `progress.md` "the append-only logs".
- The draft's own D-064 (l.116) says "no record is changed or deleted" while the kit is off.
- §10 item 19 lists "the append-only records" among the protected files.

An implementer would either delete rows, which breaks those rules, or have to guess what "remove" means.

Fix: make the removal one-directional.
- Leaving EVOLVE's own files (kit switched on): it removes what it carried.
- Leaving SDD's records (kit switched off): it removes nothing. Each carried open item is closed by a progress row naming where it went, written at the watcher's first run after the kit is on again. The lessons and session rows stay where they are.

Change D-056, proposal 36 and AC-EVO-11 to match ("leaves none open in the set it left").

## Low

L-2 above (the citation of PRG-2480), still open.

Count at medium or higher: 1 (0 high, 1 medium).
