Round 18, lens 1 (sources), of /Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-a367a41da0f2a7504/docs/product/baseline-v0.6-draft.md at 386458672. I read the round 17 fixes (09cfbecfc..386458672) line by line. I checked them against DEC-340 and Stephen's quoted words, D-053 and D-054 in the draft, and STRATEGY.md v1.4.0 at L55, L63 (A3.6), C6 (L70-73) and C8.

**Round 17 findings: I tried to refute each fix.**
1. Two labels: this one is only half fixed (see Low 1). Proposal 38 (c) now opens with "the analyst's reading of 'never into main'", and §9 point 2 carves the target clause out as that reading. Those two places agree.
2. The §1 vietlott row: fixed. It now reads "(proposal 38) takes the batches, so no batch reaches main (DEC-340)".
3. AC-EVO-19: fixed. It now has "(proposal 38)" after "pull request of the loop". R-48's residual has the "if proposal 38 is not confirmed" clause.

**High:** none found.

**Medium:** none found.

**Low**

1. **One claim still carries two labels.**
   - Where: D-062 in both columns (line 119) and §3 Pilots (around line 914). The text is "(the analyst's reading of DEC-340's 'never into main'; proposal 38 (c))".
   - Source: proposal 38 (c) itself records this clause as the analyst's reading, not as a proposal. The brief allows one label per claim.
   - Fix: delete "; proposal 38 (c)" in all three places.

2. **R-48's residual goes beyond DEC-340 with no label.**
   - Where: the R-48 row, Residual column (around line 1268): "If the target, or any branch or pull request of the loop, reached vietlott's main branch the risk would be back".
   - Source: DEC-340 ties R-48 to batches only: "R-48 stays retired while batches never reach vietlott's main". The extension to any branch or pull request of the loop comes from proposal 38 (c) and (d).
   - Fix: add "(proposal 38 (d))" after "would be back".

3. **"CyberOS's proof ends when it does" has no source and does not match the draft's own criterion.**
   - Where: proposal 34 (line 1170) and AC-EVO-19, which both say "CyberOS's proof ends when it does" after "vietlott need not reach the switching rule".
   - Source: STRATEGY.md L63 (A3.6) opens a batch "when the loop moves to maintenance mode". AC-EVO-19's first sentence, like D-062, also requires "the release candidate built from the working-branch head after the batch merges, which a clean audit then read (C8, L92)". So CyberOS's proof runs past the switch: it ends with that candidate's audit. The sentence also leans on D-053's reading of "stop rule" as the switch out of focused mode, which is proposal 6, and it does not cite it.
   - Fix: in both places, write "CyberOS's proof ends with the audit of the release candidate after the stop rule (D-053, proposal 6; D-062)".

**Checked, nothing found**
- Proposal 38 (b) and its mirrors in D-062, §3 and §9 point 2 all carry the new clause "made by the orchestrator as a pull request merged with CI green", and (b) marks the method as "(how is a plan choice)".
- The new rule in proposal 38 (d), "no approver withdraws it before Stephen's decision row", changes D-054's "lasts until an approver withdraws it" (A8.3, L432). It is carried as a proposal and listed in §9 point 2.
- The new proposal 38 (g) (bootstrap goes to the target; D-058's deploy paragraph does not apply there) is now in §9 point 2. The count of "sixteen" proposals still holds, because (g) is a part of 38, not a new proposal.
- R-42's mitigation now names maintenance mode and the fitness loop, which matches proposal 34.
- The Reviews line and the §8 intro say "9 to 17", and the round 17 reports are stored in `sdd/records/evidence/baseline/v06-draft-reviews-2026-11-29/`.
- Lines 65-66 label the target branch "proposal 38" against DEC-340's "integration branch".

Count: high 0, medium 0, low 3.
