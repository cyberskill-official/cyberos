Round 17, lens 1 (sources), of /Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-a367a41da0f2a7504/docs/product/baseline-v0.6-draft.md at 09cfbecfc. The scope was `git diff 480e62df6 09cfbecfc`, and I read the round 16 fixes (0100af76e..09cfbecfc) line by line. I checked them against:
- DEC-340 (the last row of sdd/records/decisions.md), DEC-304 and DEC-334 answer 4
- the status line of the batch 3 questions file
- STRATEGY.md at v1.4.0, lines 379, 383, 516 and C5 line 68

**Round 16 lens 1 findings: I tried to refute each fix, and all six hold.**
1. The pause rule is now proposal 38 (d), it is listed in §9 point 2, and the count is "sixteen". I counted 6, 7, 12, 16, 18, 23, 24 (parts), 26, 29, 32, 33, 34, 35, 36, 37 and 38. That is sixteen, and proposal 38 carries "Stephen to confirm".
2. The Reviews line and the §7 intro both say "9 to 16", and the round 16 reports are stored in the evidence folder.
3. The U-54 row quotes DEC-340 word for word: "merge into an integration branch and never into main, so nothing deploys". In §3 the two-branch claim now carries "(proposal 38)".
4. Vietlott's inputs are now proposal 38 (f), in §3 "Remains open", in §9 point 5 and in D-062.
5. AC-EVO-19 now cites "U-54 follow-up A for the release with release authority on; proposal 34 for the rest". Proposal 34 now covers maintenance mode and the fitness loop, and D-062 and §9 point 2 match it.
6. Line 482 now reads "DEC-304 says off stops the module's jobs". DEC-304 says "stops its jobs", so the fix holds.

**High:** none found.

**Medium:** none found.

**Low**

1. **One claim carries two labels.**
   - Where: D-062 and §3 Pilots (around draft lines 119 and 911) label "Nobody merges the target into vietlott's main branch during the pilot" as "the analyst's reading of DEC-340's 'never into main'". Proposal 38 (c) lists the same claim among what goes "beyond those words", and §9 point 2 lists it as a proposal Stephen confirms.
   - Source: DEC-340 says "never into main" about batches only.
   - Problem: the draft calls the target clause both within Stephen's words (a reading) and beyond them (a P). A reader cannot tell whether it falls away if Stephen declines proposal 38.
   - Fix: in proposal 38 (c), write "during the pilot nobody merges any branch or pull request of the loop into vietlott's main branch (the target clause is the analyst's reading in D-062)". The other choice is to drop the "analyst's reading" label in D-062 and §3 and cite proposal 38 alone.

2. **§1 puts DEC-340's own words under a proposal.**
   - Where: the vietlott row of §1's table, "a target branch that deploys nothing takes the batches, so no batch reaches main (proposal 38)".
   - Source: "never into main" is DEC-340 (1). Only the target branch is proposal 38.
   - Fix: write "a target branch that deploys nothing (proposal 38) takes the batches, so no batch reaches main (DEC-340)".

3. **AC-EVO-19's merge check has no label.**
   - Where: AC-EVO-19, "no merge of the target branch, or of any branch or pull request of the loop, into its main branch".
   - Source: the clause about the loop's other branches and pull requests is proposal 38 (c). AC-EVO-19 cites proposal 38 only for the target-branch sentence before it. The account clause beside it already carries "(if proposal 37 is confirmed)", and R-48's residual covers only proposal 37 falling away.
   - Fix: add "(proposal 38)" after "pull request of the loop". You could also add to R-48's residual: "if proposal 38 is not confirmed, AC-EVO-19's target-branch checks fall away".

**Checked, nothing found**
- The 600 characters of STRATEGY.md L383 I read show that a project whose scheduled jobs read outside input uses a protected state branch. That supports D-062's state branch with no P label.
- A10.11 (L516) ties the bench to "each push to main". Proposal 38 (b) carries the change to the target branch.
- C5 (L68) and L379 support maintenance mode's "weekly audit and monthly mutation testing" in proposal 34.
- Line 481's "the strategy's stopped state" matches DEC-334 (4). Line 482 is consistent with DEC-340 (2), "nothing runs when stopped, hotfixes and release pulls included".
- Proposal 38's alternative and its reasons stay within what DEC-340 offered and did not choose.

Count: high 0, medium 0, low 3.
