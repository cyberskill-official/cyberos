Round 25 review of /Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-a367a41da0f2a7504/docs/product/baseline-v0.6-draft.md at 0bd70e822. I changed no file.

**Round 24's findings, checked against `git diff 98b34f7d6 0bd70e822`.** I tried to show each one is still open and could not.
- M1 is fixed. (h) (l.1212-1213) now names the open strategy feedback among the records setup carries. Proposal 17 (l.1093) and the §3 departure row (l.968) keep the entries in the project's feedback file, so they no longer conflict with (h). vietlott `origin/main` 9f84d16 `.evolve/strategy-feedback.md` has an `## Open` section (F4, F20-F29) and a `## Closed` section, so "open" names something real.
- Low 1 is fixed (§9 point 2, l.1319).

**High:** none.

**Medium**

1. **Proposal 38 (h) (l.1212-1215) and §3 pilots (l.917-919) contradict the state-branch sentence about where vietlott's hand-over and feedback go.**
   - Conflict: (h) carries "the hand-over, the known gaps, the open strategy feedback" into "the new files on the target" and says "Everything else of the loop ... goes to the target". l.919 says "setup and everything else of the loop go to the target".
   - The same §3 paragraph (l.917) and D-062 (l.119) also say vietlott "keeps its state on a protected state branch (A7.5, L383)".
   - Source: STRATEGY v1.4.0 A7.5 says in-repository runtime state ("handoff, decision queue, inbox, ... strategy feedback ...") is read from and written to "the state branch if one is used".
   - An implementer cannot tell whether the carried hand-over and feedback live on the target or on the state branch, or whether the target only seeds the state branch. Round 22 raised this ("the draft never says which one the loop reads"). Round 23's fix chose the target and did not deal with the state branch.
   - Fix: in (h) and at l.919, write "Everything else of the loop, apart from its state, which is on the state branch (D-062), goes to the target". In (h), write "carries what still holds into the new files on the target, and into the state branch for the loop's state (A7.5, L383)". Or say the setup files on the target seed the state branch.

**Low**

1. **(h) (l.1213): "which moves to the new feedback file as proposal 17 says".** Proposal 17 (l.1093) and l.968 say the feedback "stays" in the project's own file. Neither says anything about moving it from the 1.3.0 file. The move is proposal 38's own proposal. Fix: write "which stays in the project's feedback file (proposal 17)".
2. **D-062 (l.119)** says that setup drafts the new rules file on the target. It does not say that setup carries the removed records, which (h) and §9 point 2 now say. Fix: add "and carries what still holds of its records".

Nothing else of medium or higher found. I checked the §1 vietlott row, D-060, D-062, D-051's commit list, §3 pilots, the departure rows, proposals 17 and 38, AC-EVO-04 and AC-EVO-19, the R-48 head, and §9 points 2 and 4.

Count: high 0, medium 1, low 2.
