Round 15, lens 1 (sources). I reviewed `docs/product/baseline-v0.6-draft.md` at 7401265ae, in the scope `git diff 480e62df6 7401265ae`. I checked it against DEC-340 (decisions.md L360), the batch 3 questions file, `docs/guide/kit.md` sections 6 and 9, and STRATEGY.md read with `git show v1.4.0:STRATEGY.md` in /Users/anhtrinh/Projects/auto-evolve-strategy (L44, L107, L139, L379, L383, L486, L516). Line numbers below are the draft's at 7401265ae.

**Round 14 findings: fixed or not**
- Lens 1, findings 1 to 6: fixed. These cover proposal 37 and its count of fifteen, R-48's single condition, the "C in substance" row for U-54 marked as the analyst's reading, the bench as "beyond DEC-340's list (A10.11, L516)", §9 point 3, and `open_item`. L516 does read "run the bench if the rules file names one".
- Lens 2, findings 1 to 7 and 9: fixed. Finding 2 rests on A7.5 L383, which reads "allows pushes only from that job's wrapper token (and the sessions that already write state there)", so the U-58 row's qualifier has a source.
- Lens 2, finding 8: half fixed. See finding 6.

**High:** none found. Nothing new is attributed to Stephen without a label. The vietlott account carries P (proposal 37). The vietlott state branch cites the strategy. Option C on U-54 is marked as the analyst's reading.

**Medium**

1. **The D-062 residual still says "integration branch" where the statement now says "target branch".**
   - Where: D-062 residual (L119): "Merging vietlott's integration branch into its main branch is a person's act outside the pilot."
   - Source: the D-062 statement in the same row says lanes combine into "the loop's integration branch" and that each batch merges into the target. §3 Pilots (L910) says "merging the target into main is a person's act". Under the draft's own terms, merging the integration branch into main would carry unbatched lanes straight to main. That contradicts DEC-340 (1): "never into main, so nothing deploys".
   - Fix: change it to "Merging vietlott's target branch into its main branch".

**Low**

2. **The vietlott state branch cites the wrong strategy line.**
   - Where: D-062 (L119), "(A7.4, L379)", and §3 Pilots (L911), "(A7.4, L379)".
   - Source: L379 has a fallback, "Where no state branch exists, the file goes to the decision queue for an approver to commit". So L379 does not require a state branch. The requirement is A7.5 L383: "A project with any scheduled job that reads outside input (A7.4) uses a state branch…".
   - Fix: cite "A7.5, L383" (with A7.4 L379 beside it if wanted).

3. **"The cost that follow-up A named" has no source in any file.**
   - Where: D-062 (L119), "(proposal 37: the cost follow-up A named, not recorded in DEC-340)", and proposal 37 (L1182-1183).
   - Source: DEC-340 records follow-up A as "(the AC-EVO-19 list on an integration branch, release authority off)" and names no account. Round 14 lens 1, finding 1 already noted that no file holds the follow-up's wording. This sentence states what Stephen was shown without a record behind it.
   - Fix: either cut the clause and keep "DEC-340 does not record it", or have a correcting decision row quote the follow-up's cost text.

4. **The mapping from "integration branch" to "target branch" is the analyst's reading but is not marked as one.**
   - Where: the H entry (L65-66) and the D-062 statement (L119), "names a target branch… lanes combine into the loop's integration branch as everywhere… D-058's paragraph on a main branch whose merge deploys does not apply there".
   - Source: DEC-340 (1) says "its batches merge into an integration branch". In the draft's own terms (§3 step 6, L400), the integration branch is where lanes combine. So taking DEC-340's branch to be a second, separate branch, and setting D-058's deploy paragraph aside, is a reading of DEC-340, not its words. The U-54 row marks its own reading. This one is not marked.
   - Fix: add "(the analyst's reading of DEC-340's 'integration branch')" in the H entry and in D-062.

5. **§9 point 3 leaves out the two batch 3 options for U-54 that were not chosen.**
   - Where: §9 point 3 (L1290-1295).
   - Source: the batch 3 file, Q1, offered A ("no second pilot") and B ("a pilot repository made for it"). Neither was chosen, and neither is listed. Only follow-up B and C are listed.
   - Fix: add "no second pilot, or a pilot repository made for it (U-54 A, B)".

6. **`baseline-v06-batch3-written` is still open, and the place DEC-340 points to is gone.**
   - Where: the frontmatter `open_item` (L7) and §9 point 1 (L1275-1276).
   - Source: the pending text of DEC-340 says answers 1, 4 B and 5 A "rewrite its sections as its section 9 point 1 lists". This commit deleted that table. No progress row in `sdd/records/progress.md` names the item; grep finds it only in decisions.md L360. Lens 2, finding 8 asked for a progress row that cites the commit making the rewrite.
   - Fix: write a progress row that cites 7401265ae and resolves or advances `baseline-v06-batch3-written`. Or give the old table's place a one-line pointer in §9 point 1 ("the rewrites DEC-340 names are in 7401265ae; the table stood at 480e62df6").

**Checked against the sources, nothing found**
- U-55 A, at L481-488, L675-676 and the departure row at L943, matches DEC-340 (2), Q2 A, C9 L107 and C3 L44.
- U-56 A, at D-049, D-056 and the lane bullets, matches DEC-340 (3) and Q3 A.
- U-57 B, at D-064, the bullet at L294-297, AC-MOD-07, R-50 and proposal 35's new caveat, matches DEC-340 (4), Q4 B and kit.md section 9 ("A pull request by an author in `review.approval_optional_authors` passes without an approval").
- U-58 A, at L513-519, §10 items 6 and 19 and R-53, matches DEC-340 (5), Q5 A and L516. "Stephen's, at build time" is kept.
- The vietlott list in §3 Pilots and in AC-EVO-19 matches DEC-340 (1). The only addition is "from an approved plan", which is AC-EVO-19's existing wording and the strategy's (C5, L67).
- The §9 point 2 count of fifteen matches proposals 6, 7, 12, 16, 18, 23, 24, 26, 29, 32, 33, 34, 35, 36 and 37.

Count: high 0, medium 1, low 5.
