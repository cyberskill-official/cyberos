Round 14, lens 1 (sources). Scope: `git diff 480e62df6 ff6d5e4c5`, checked against DEC-340, DEC-302, DEC-304, DEC-329, DEC-334, DEC-335, the batch 1 and batch 3 question files, `docs/guide/kit.md` §9, and STRATEGY.md at tag v1.4.0 (L44, L107, L379, L383, L516). All line numbers below are in `/Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-a367a41da0f2a7504/docs/product/baseline-v0.6-draft.md` at ff6d5e4c5.

**High:** none found. Nothing in the draft contradicts DEC-340.

**Findings**

1. **Medium. Vietlott's "own account" is cited to DEC-340, which does not record it.**
   - **Where:** L85 ("the loop's own account instead of the maintainer's"), D-062 L119 ("its loop works through its own account, not the maintainer's"), §3 Pilots L908-909, AC-EVO-19 L1213 ("no action under the maintainer's account"), R-48 L1242.
   - **Source:** DEC-340 (1) lists only the AC-EVO-19 jobs, merges into an integration branch never into main, and release authority off. Stephen's quoted words are "1. tôi quyết định vẫn dùng vietlott…" and "1A". No account is mentioned. The U-54 row at L1004 also leaves it out. You say the follow-up named "a bot account" as a cost of option A, but no file in the repository holds that wording. In the files, the requirement exists only in the draft, under the cite "U-54, DEC-340".
   - **Not affected:** §9 point 5 (L1290-1292) is right to list the account as Stephen's setup input.
   - **Fix:** in D-062 and §3 Pilots, say the account is the cost follow-up A named, not recorded in DEC-340. Then do one of two things. Either add it to §9 point 2 as a proposal Stephen confirms at acceptance (the count becomes fifteen), or record it in a correcting decision row that quotes the follow-up's cost. Until then, AC-EVO-19's "no action under the maintainer's account" depends on that confirmation.

2. **Medium. R-48 sets a retirement condition and an action that DEC-340 does not give.**
   - **Where:** R-48 L1242.
   - **Source:** DEC-340 says "R-48 stays retired while batches never reach vietlott's main". That is one condition. The draft says "on one condition" and then lists three: integration branch only, release authority off, and the loop working through its own account. Its last column also adds a rule: "the pilot stops and a person decides". L1222 cites "the condition its row names", which agrees with DEC-340, not with L1242.
   - **Fix:** make DEC-340's single condition the retirement condition. Move release authority off and the own account into the mitigation column as D-062 measures, with the account flagged as in finding 1. Either label "the pilot stops and a person decides" as a proposal or remove it.

3. **Low. U-54 says "None of the options as written", but option C fits the answer.**
   - **Where:** U-54 row L1004.
   - **Source:** batch 3 file, Q1 option C: "an existing repository Stephen names, with what it must show named with it". Stephen named vietlott, and the follow-up named what it must show. DEC-340 itself gives no letter, so the draft's claim is the analyst's reading, stated as fact.
   - **Fix:** "C in substance: vietlott, with what it shows named by follow-up A (DEC-340 records no letter)", or keep the current wording and mark it as the analyst's reading.

4. **Low. The bench is added to vietlott's list.**
   - **Where:** §3 Pilots L906 ("the bench only if its rules file names one") and AC-EVO-19 L1213 ("the bench on each push if its rules file names one").
   - **Source:** DEC-340 (1) lists the pilot's jobs and leaves out the bench. Q1 B, which was not chosen, had "the bench" without a condition. The condition comes from STRATEGY.md A10.11 L516, not from DEC-340.
   - **Fix:** cite A10.11 L516 for the bench clause and say it is beyond DEC-340's list, or remove it from the vietlott list.

5. **Low. §9 point 3 was not updated for batch 3.**
   - **Where:** §9 point 3, L1279-1282 ("Offered in batches 1 and 2 and not chosen").
   - **Source:** batch 3 file. These options were offered and not chosen: Q2 B and C (hotfix or pull under a stop), Q3 B and C (the loop as implementer, roadmap approval), Q4 A and C (never exempt, approver only), Q5 B and C, and follow-up B and C (named in DEC-340). Only the U-54 row (L1004) records follow-up B and C.
   - **Fix:** extend point 3 to "batches 1 to 3" and add U-55 B and C, U-56 B and C, U-57 A and C, and U-54's follow-up C (merges into main with release authority on).

6. **Low. The frontmatter `open_item` does not name DEC-340's open item.**
   - **Where:** frontmatter L7.
   - **Source:** DEC-340 opens `pending:baseline-v06-batch3-written`, owned by the analyst and due at v0.6 acceptance. The line lists `baseline-v06-modules`, `sdd-name-delivery` and `baseline-v06-team-exceptions`, but not this one.
   - **Fix:** add `baseline-v06-batch3-written (DEC-340)`.

**Checked and found consistent with the sources**
- **U-55 A:** L481-488, the U-55 row, the departure row at L941, and AC-EVO-24 match DEC-340 (2) and Q2 A. The phrase "DEC-334 answer 4 … also says off starts no job" is supported by batch 1 Q4 A ("no scheduled job starts"), and C9 L107 and C3 L44 are quoted correctly.
- **U-56 A:** D-049, D-056, the feature-lane and fitness bullets, and "they still run where EVOLVE stands alone" match DEC-340 (3) and Q3 A's option text.
- **U-57 B:** D-064, the bullet at L294-297, AC-MOD-07, R-50 and the U-57 row match DEC-340 (4), Q4 B, and kit.md §9 (exempt authors pass, and approvers from the list count). "Under 4 B one exempt owner can turn the kit off alone" is carried over.
- **U-58 A:** L513-519, §10 item 6, item 19 and R-53 match DEC-340 (5) and Q5 A. "and the sessions that already write state" comes from A7.5 L383, and "Stephen's, at build time" is kept.
- The questions file's new status line and the history entry H (L64-69) agree with DEC-340, apart from finding 1.
- DEC-340's other clauses (DEC-335 answer 2 replaced, R-48 retired, Stephen's ruleset change, release authority off) all appear in the draft.

Count: high 0, medium 2, low 4.
