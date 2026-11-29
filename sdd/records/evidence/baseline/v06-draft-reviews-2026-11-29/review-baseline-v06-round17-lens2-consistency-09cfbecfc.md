Round 17, lens 2 (internal consistency), of /Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-a367a41da0f2a7504/docs/product/baseline-v0.6-draft.md at 09cfbecfc. I read the whole draft. Line numbers are at that commit.

**Round 16 findings.** I tried to refute each fix, and each one holds.
- Lens 2: 1 is fixed in AC-EVO-19 (l.1238). 2 is fixed by proposal 38 (b). 3 is fixed by proposal 38 (d) and (e). 4 is fixed in R-48's residual. 5 is fixed: the readings are now proposal 38. 6 is fixed: l.25 and l.1249 say "9 to 16".
- Lens 1: 1 is fixed: the pause is P, and the count is sixteen. 3 is fixed (l.910, l.1011). 4 is fixed by proposal 38 (f). 5 is fixed: proposal 34 now covers maintenance mode and the fitness loop. 6 is fixed (l.482).
- Count: §5 marks sixteen (6, 7, 12, 16, 18, 23, 24 parts, 26, 29, 32, 33, 34, 35, 36, 37, 38). §9 point 2 lists the same sixteen.

**High:** none found.

**Medium**

1. **One sentence carries two source labels.**
   - Where: D-062 (l.119), §3 (l.912-913), proposal 38 (c) (l.1195) and §9 point 2 (l.1303).
   - Conflict: D-062 and §3 label "Nobody merges the target into vietlott's main branch" as "the analyst's reading of DEC-340's 'never into main'". Proposal 38 lists the same rule under "beyond those words" as (c).
   - Fix: in (c), write "(c) the analyst's reading of 'never into main': nobody merges the target…; beyond it, nor any branch or pull request of the loop".

2. **Who lifts vietlott's stop instruction is unclear.**
   - Where: proposal 38 (d) (l.1196-1197), D-062 and §3 (l.914), against D-054 (l.647-648) and the words section (l.362-363).
   - Conflict: D-054 says the stop instruction "lasts until an approver withdraws it". Proposal 38 says it holds "until Stephen decides by a decision row". Vietlott has no SDD, so nothing says where that row lives. Nothing says whether another approver of vietlott may withdraw the stop first.
   - Fix: add to (d): "no approver withdraws it before Stephen's decision row in CyberOS's records says so".

3. **Nobody is named to merge vietlott's main into the target.**
   - Where: proposal 38 (b) (l.1193-1195), D-062 and §3 (l.910), against "Who does what" (l.411-413).
   - Conflict: the combine agent is the only one that pushes to the integration branch. Batches reach "main", which is the target here, only as batch pull requests. The one-way merge of vietlott's main into the target is a new push to the target that no role is given, and no rule says whether it needs CI green.
   - Fix: say in (b) who makes that merge and how. For example: "the orchestrator, by a pull request merged with CI green", or "an approver".

**Low**

4. **CyberOS's pilot does reach the switching rule.**
   - Where: AC-EVO-19 (l.1238), "since the pilot need not reach the switching rule", and proposal 34 (l.1168), "a pilot need not reach the switching rule into maintenance".
   - Conflict: D-062 and AC-EVO-19 require CyberOS to reach the stop rule. Proposal 6 reads that rule as the switch into maintenance mode.
   - Fix: write "since vietlott need not reach it, and CyberOS's proof ends when it does".

5. **Proposal 38 does not state two things D-062 credits to it.**
   - Where: D-062 (l.119) cites proposal 38 for "the first batch takes bootstrap to that target" and for "D-058's paragraph on a main branch whose merge deploys does not apply there". Proposal 38 (a) to (f) states neither, and neither does §9 point 2.
   - Fix: add both to proposal 38 as item (g).

6. **R-48 and D-062 name different triggers for R-48's return.**
   - Where: R-48 (l.1267) says the risk is back "if a batch reached vietlott's main branch". D-062 and proposal 38 (d) bring it back on a merge of the target, "or any branch or pull request of the loop".
   - Fix: in R-48's residual, write "if the target, or any branch or pull request of the loop, reached vietlott's main branch".

7. **R-42 cites only half of proposal 34.**
   - Where: R-42's mitigation (l.1261) says "hotfixes and release pulls are proven on fixtures (proposal 34)". Proposal 34 now also covers maintenance mode and the fitness loop.
   - Fix: add "maintenance mode and the fitness loop" to R-42's mitigation.

Count: high 0, medium 3, low 4.
