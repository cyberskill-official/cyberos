Round 13 confirmation on `8df5887af`: the round-12 medium finding is fixed, nothing at medium or higher is open, and two lows remain. This is an agent review, not a human review and not an approval. I used only git diff, show and grep; nothing was changed, committed or pushed.

What I checked: `git diff 0d1b3981b 8df5887af -- docs sdd/plan`. Only `docs/product/baseline-v0.6-draft.md` changed (5 lines added, 4 removed). I compared it with `docs/guide/kit.md` and with D-064 (draft l.116) at `8df5887af`.

## Round-12 M-1: fixed

The draft no longer removes anything from SDD's records when the kit is switched off. The change is at D-056 (l.721), proposal 36 (l.1151-1153) and AC-EVO-11 (l.1187).

- **Switched on:** EVOLVE removes what it carried from its own files.
- **Switched off:** nothing in SDD's records is changed or deleted. Each open item it carried is closed by a progress row naming where it went, written at the watcher's first run after the kit is on again.

I tried to refute this and could not:
- It matches kit.md l.96, which calls `decisions.md` and `progress.md` "the append-only logs".
- It matches D-064's "no record is changed or deleted".
- It matches the draft's own "append-only records" (§10 item 19).
- The closing row is written only once the kit is on again, so it is checked like any other row (D-064, l.290). That rules out an unchecked row written while the kit is off.

## High
None found.

## Medium
None found.

## Low

**L-1 (new): lessons are duplicated across an off-and-on cycle.**
- Where: D-056 intro (l.721) and proposal 36 (l.1151).
- What happens:
  1. When the kit goes off, the loop copies its lessons into EVOLVE's lessons file, and they also stay in SDD's lessons register.
  2. When the kit comes back on, it carries its lessons back into SDD's records and removes them from its own file.
  3. The lessons that never left SDD's register are added to it a second time.
- This breaks "no second set of records" (D-056 row, l.108).
- Fix: when the kit goes off, carry only the open questions and the hand-over. When it comes back on, carry back only the lessons written while it was off.

**L-2 (carried over from round 12): the front matter cites a row that does not exist.**
- Where: front matter l.7 cites "PRG-2480" for `baseline-v06-team-exceptions`.
- `git grep` at `8df5887af` finds no such row.
- Fix: write that row before the branch merges, or change the citation until it exists.

Count at medium or higher: 0.
