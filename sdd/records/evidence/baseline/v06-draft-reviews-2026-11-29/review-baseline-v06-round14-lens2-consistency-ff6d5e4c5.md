Round 14, lens 2 (internal consistency): review of docs/product/baseline-v0.6-draft.md at ff6d5e4c5. No "open" markers for U-54 to U-58 are left, and no text still describes a pilot repository made for it, U-57 A's second-person approval or U-58 B's job list. §9 point 2 lists the same fourteen proposals that §5 marks "Stephen to confirm". Findings:

**High:** none found.

**Medium**

1. **What "batch" means in vietlott.** D-062 (l.119), §3 pilots (l.907-909), AC-EVO-19 (l.1213) and R-52 (l.1246) say vietlott's batches "merge into an integration branch and never into its main branch". Three other places use a different meaning:
   - §3 round step 6 (l.400-403) and D-049 (l.106) define a batch as the pull request from the integration branch to the main branch. The integration branch is where lanes combine.
   - D-058 (l.818-823) says that where merging to main deploys, the loop prepares each batch, an approver merges it, and the first batch "takes bootstrap to main".
   - AC-EVO-20 (l.1214) requires bootstrap's batch to merge.

   §1 (l.85) says vietlott has no integration branch today. An implementer would have to guess which branch is the batch target, and whether D-058's deploy-on-merge rule and cadence apply there. **Fix:** in D-062, say that vietlott's rules file names a target branch that deploys nothing and stands in for "the main branch" in the loop's rules. Lanes still combine into the loop's integration branch, the first batch takes bootstrap to that target, and D-058's deploy-on-merge paragraph does not apply.

2. **Who may push to the state branch.** The U-58 row (l.1008) and DEC-340 say "a state branch only their wrapper may push to". §3 (l.455-456 and l.518-519) and §10 item 6 (l.1329-1330) say "that wrapper and the sessions that already write state". **Fix:** use one wording everywhere. Either qualify the U-58 row to say the orchestrator's and the scheduled jobs' state commits under A1 (L139) keep their right, or mark the wider reading as a proposal.

3. **Vietlott needs a state branch too.** Vietlott runs the outside-input jobs: fuzzing, the corpus run, triage and the dependency check (AC-EVO-19, l.1213). By §3 (l.452-456), any project that runs them keeps its state on a protected state branch. But §9 point 5 (l.1290-1292) names the ruleset only for CyberOS, and D-062 and §3 pilots are silent on it. **Fix:** add "its state branch and the ruleset that protects it" to vietlott's inputs in §9 point 5 and to D-062.

4. **Proposal 34 against U-54 A.** Proposal 34 (l.1157-1160) and §3 (l.913-915) count "triage of a real issue" among the event-only parts that are not proven in a pilot. Its reason is that planting events in a real pilot "would release or roll back a real version". Under U-54 A, vietlott triages a planted issue and an outside pull request (l.903-905, AC-EVO-19), and release authority is off there, so nothing planted can release anything. Also, follow-up A took AC-EVO-19's list, which already says hotfixes and release pulls are proven on fixtures only. That part of proposal 34 is therefore arguably decided, as proposal 25 was decided by U-52 A. **Fix:** limit proposal 34 to hotfixes and release pulls, and change the reason to "with release authority off a pilot cannot show the release half". In §9 point 2, say which part U-54 A decided.

5. **Proposal 35 against U-57 B.** Proposal 35 (l.1161-1166), D-064 (l.121), §3 (l.283-288), AC-MOD-07 and R-50 keep the review rule "with no author exempt" while the kit is off. The diff removed its earlier justification, "(as U-57 A)". Under U-57 B an exempt owner can:
   - turn the kit off alone,
   - turn it back on with nothing required (a pull request that changes only the off setting is outside the rule),
   - then change `[kit]`, `[review]` or `[roles]` alone with the kit on.

   So the never-exempt clause binds only exempt authors, and they can step around it. Proposal 35's stated reason ("merged unreviewed while off would carry over") does not hold. Batch 3 Q4's preamble did tell Stephen that this clause holds "in every option". **Fix:** either apply the rule while off "as it stands, exempt authors included", or keep it and state in proposal 35 and §9 point 2 that it adds no protection against an exempt owner under U-57 B.

**Low**

6. **"Own account" in vietlott.** The rule that vietlott's loop "works through its own account, not the maintainer's" appears in D-062, §1 l.85, R-48 and AC-EVO-19. It is not in DEC-340's answer, and it has no source label. R-48's condition for staying retired (l.1242) is stricter than DEC-340's ("while batches never reach vietlott's main"). **Fix:** cite D-050 (A9.17, L486) as the source, or label it P.

7. **Vietlott's existing rules file.** Vietlott already has a 1.3.0 rules file, with ceilings counted in agent runs (§1, l.85). AC-EVO-19 and D-050's setup assume setup drafts a new rules file. The draft does not say whether the old copy and rules file are removed or replaced before the pinned install. **Fix:** one sentence in D-062 or §3 pilots.

8. **Pending item not tracked.** The front matter `open_item` (l.7) omits `baseline-v06-batch3-written`, which DEC-340 opened as pending. DEC-340 also says the rewrites are those "its section 9 point 1 lists", and this commit deleted that table. **Fix:** add the item to `open_item` and close it with a progress row that cites ff6d5e4c5.

9. **Review rounds out of date.** The reviews paragraph (l.24-26) and the §7 intro (l.1224) mention only rounds 9 and 10. Reports for rounds 9 to 13 are stored in sdd/records/evidence/baseline/v06-draft-reviews-2026-11-29/. **Fix:** say "rounds 9 to 13".

Count: high 0, medium 5, low 4.
