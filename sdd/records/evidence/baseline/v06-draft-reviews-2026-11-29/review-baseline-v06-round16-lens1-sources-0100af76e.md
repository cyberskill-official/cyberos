Round 16, lens 1 (sources). I reviewed /Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-a367a41da0f2a7504/docs/product/baseline-v0.6-draft.md at 0100af76e, in the scope `git diff 480e62df6 0100af76e`. I checked it against DEC-340 (decisions.md L360), DEC-334 (L354), DEC-335 (L355), the batch 3 questions file, kit.md sections 6 and 9, and STRATEGY.md at v1.4.0 (L44, L107, L379, L383, L516). Line numbers are the draft's.

**Round 15 lens 1 findings, all six fixed**
1. The D-062 residual now says "target branch".
2. The state branch now cites A7.5, L383 (with A7.4, L379).
3. "The cost follow-up A named" is gone. D-062 and proposal 37 now say "DEC-340 does not record it".
4. The two-branch reading is labelled in the H entry (L66) and in D-062.
5. §9 point 3 now lists U-54 A and B.
6. §9 point 1 (L1277-1278) points to ff6d5e4c5, 7401265ae and the table at 480e62df6. I checked that the table stands at 480e62df6.

**High:** none found.

**Medium**

1. **The pause rule is a new rule, but it is labelled as a reading and is missing from §9 point 2.**
   - Where: D-062 statement (L119) and §3 Pilots (L910-912): "such a merge would bring R-48 back and pause the pilot until Stephen decides (the analyst's reading of DEC-340's "never into main")". The D-062 right column repeats it with no label.
   - Source: DEC-340 supports "nobody merges into main" and "R-48 back". Its words are "never into main" and "R-48 stays retired while batches never reach vietlott's main". DEC-340 says nothing about pausing the pilot or about who decides. So the pause is new behaviour. Yet §9 point 2 says it lists every proposal "that go[es] beyond his recorded words", and the pause is not there. Two texts disagree.
   - Fix: make the pause a P. Either add it to proposal 37 or make it proposal 38, and list it in §9 point 2 (the count becomes sixteen). Keep "the analyst's reading" only for "nobody merges the target into main", and give the right column the same label.

**Low**

2. **The count of stored review reports is stale.**
   - Where: L25 and L1233, "rounds 9 to 14".
   - Source: 0100af76e adds the two round-15 reports to the evidence folder.
   - Fix: change both to "rounds 9 to 15".

3. **The two-branch reading is unlabelled in §3, and the U-54 row drops DEC-340's word.**
   - Where: §3 Pilots (L907-909) restates the reading with no label. The U-54 row (L1009) gives follow-up A as "its batches never merge into its main branch, so the loop deploys nothing".
   - Source: DEC-340 (1) reads "its batches merge into an integration branch and never into main, so nothing deploys". The answer column leaves out the very term the draft re-reads.
   - Fix: add "(the analyst's reading of DEC-340's 'integration branch')" after L909. In L1009, quote "merge into an integration branch and never into main, so nothing deploys", then add "(the draft's target branch, D-062)".

4. **Vietlott's inputs are attributed to U-54, but U-54 does not say so.**
   - Where: §9 point 5 (L1303-1305), "For vietlott (U-54) they are his too: … each started by a decision row". Also D-062 (L119), "both Stephen's inputs", and §3 (L927).
   - Source: neither DEC-340 nor the U-54 follow-up assigns vietlott's inputs. The earlier text drew this from Q1 B ("its inputs … Stephen's"), and Q1 B was not chosen.
   - Fix: mark it "(the analyst's reading; DEC-340 does not say)", or fold it into proposal 37 as a P.

5. **"Fixtures only" is cited to U-54 follow-up A for more than the follow-up covers.**
   - Where: AC-EVO-19 (L1222) and §3 Pilots (L914-916). Both say maintenance mode and the fitness loop are proven on fixtures only, citing "U-54 follow-up A".
   - Source: DEC-340 records the follow-up as "the AC-EVO-19 list on an integration branch, release authority off". Only the claim about a release with release authority on follows from that. Maintenance mode and the fitness loop used to rest on proposal 34, and proposal 34 now covers only hotfixes and release pulls (L1162-1165). So these two claims now have no P label and no label as a reading.
   - Fix: cite "U-54 follow-up A for the release with authority on; the analyst's reading of it for maintenance mode and the fitness loop", or put both back into proposal 34.

6. **"DEC-340 keeps the second reading" builds on a sentence that DEC-334 answer 4 does not contain.**
   - Where: L481-482: "DEC-334 answer 4 … also says off starts no job, and DEC-340 keeps the second reading". The first half was already in the draft before this diff; the second half is new.
   - Source: the DEC-334 row, answer 4, reads in full "off is the strategy's stopped state plus hidden screens, the kill switch a separate immediate stop". "Stops its jobs" is DEC-304's phrase.
   - Fix: write "DEC-304 says off stops the module's jobs, and DEC-340 keeps that reading".

**Checked, nothing found**
- The quotes of Stephen at L1003 match DEC-340.
- U-55 A (L481-484, L675, L946) matches Q2 A and DEC-340 (2).
- U-56 A (D-049, D-056, L493-497, AC-EVO-22) matches DEC-340 (3).
- U-57 B (D-064, L294-297, AC-MOD-07, R-50) matches DEC-340 (4) and kit.md sections 6 and 9 (L152, L197).
- U-58 A (L513-519, the U-58 row, §10 items 6 and 19) matches DEC-340 (5), Q5 A and L516. "Stephen's, at build time" is kept.
- R-48 has DEC-340's single condition.
- Proposal 37 is labelled P and is counted among the fifteen.
- The questions file's new status line matches DEC-340.

Count: high 0, medium 1, low 5.
