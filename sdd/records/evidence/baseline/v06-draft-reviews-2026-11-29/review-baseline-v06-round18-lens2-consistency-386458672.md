Round 18, lens 2 (internal consistency), of /Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-a367a41da0f2a7504/docs/product/baseline-v0.6-draft.md at 386458672. I read the whole draft. Line numbers are at that commit.

**Round 17 findings.** I tried to refute each fix.
- Lens 2, 2 to 7: all fixed. Proposal 38 (d) now has the withdrawal sentence (l.1200-1201, mirrored at l.119 and l.916). The orchestrator's pull request is in (b), D-062 and §3. The AC-EVO-19 and proposal 34 wording is changed. (g) is added. The R-48 residual and the R-42 mitigation are changed.
- Lens 1, 2 and 3: fixed (l.85; AC-EVO-19 "(proposal 38)"; the R-48 residual).
- Lens 2, 1 and lens 1, 1 (one claim with two labels): only partly fixed. See finding 2.
- Count: §5 marks sixteen (6, 7, 12, 16, 18, 23, 24 parts, 26, 29, 32, 33, 34, 35, 36, 37, 38), and §9 point 2 lists the same sixteen.

**High:** none found.

**Medium**

1. **The new sync merge is outside what an agent may merge.**
   - Where: proposal 38 (b) (l.1196-1197), D-062 (l.119) and §3 Pilots (l.910-911), against the clause on §3 and D-004 (l.150-153) and "Who does what" (l.411-415).
   - Conflict: the D-004 clause says an EVOLVE agent merges "only" two things. One is, standing alone, a batch pull request with CI green. The other is the release pull request when release authority is on. The orchestrator's pull request that takes vietlott's main into the target is neither. "Who does what" gives the orchestrator no merge.
   - Fix: add to the D-004 clause: "and, in vietlott's pilot, the orchestrator's pull request that takes vietlott's main branch into the target (proposal 38 (b))". Add one sentence to "Who does what", or point it to proposal 38 (b).

**Low**

2. **Proposal 38 (c) still sits under "beyond those words".**
   - Where: l.1193-1194, "beyond those words: (a) … (c) the analyst's reading of 'never into main' …". D-062 (l.119) and §3 (l.914) label the same clause "the analyst's reading …; proposal 38 (c)". The R-48 residual (l.1272) says "if proposal 38 is not confirmed, AC-EVO-19's target-branch checks fall away".
   - Conflict: a reader still cannot tell whether the check "no merge of the target into main" falls away with proposal 38 or stands as DEC-340's reading.
   - Fix: in proposal 38, write "beyond those words (except the first half of (c), which reads them)". In the R-48 residual, write "…target-branch checks fall away, except the check that the target never merges into vietlott's main branch".

3. **"CyberOS's proof ends when it does" is not accurate.**
   - Where: AC-EVO-19 (l.1243) and proposal 34 (l.1169-1170).
   - Conflict: D-062 and AC-EVO-19 require the release candidate to be built "after the batch merges, which a clean audit then read". A batch opens when the loop moves to maintenance mode (l.402; C4 step 6). So that batch and the clean audit of the candidate happen after the switch, and CyberOS's proof does not end at the switching rule.
   - Fix: write "CyberOS's proof ends with the clean audit of its release candidate, before the monthly mutation testing need run". The other choice is to drop the clause.

Count: high 0, medium 1, low 2.
