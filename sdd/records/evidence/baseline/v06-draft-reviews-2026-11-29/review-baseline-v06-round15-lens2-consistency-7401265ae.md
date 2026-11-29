Round 15, lens 2 (internal consistency): review of /Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-a367a41da0f2a7504/docs/product/baseline-v0.6-draft.md at 7401265ae. I read the whole draft. Line numbers are at that commit.

**Round 14 findings**
- **Lens 1, items 1 to 6:** all fixed. The account is now proposal 37, and AC-EVO-19 says "if proposal 37 is confirmed". R-48 has DEC-340's single condition. U-54 reads "C in substance", marked as the analyst's reading. The bench cites A10.11 L516. §9 point 3 covers batches 1 to 3. `open_item` names the batch 3 item.
- **Lens 2, items 3, 4 and 6 to 9:** fixed.
- **Lens 2, items 1, 2 and 5:** fixed, but each leaves something behind (new findings 2, 3 and 5 below).
- **Proposal counts match.** §5 marks fifteen proposals "Stephen to confirm": 6, 7, 12, 16, 18, 23, 24, 26, 29, 32, 33, 34, 35, 36 and 37. §9 point 2 lists the same fifteen and says "fifteen". Proposal 25 is marked decided in both places.
- **State branch wording matches** in the U-58 row (l.1010), §3 (l.455-456, l.518-519) and §10 item 6 (l.1340-1341). The two strategy cites both hold: L379 names the wrapper's token, and L383 the protection rule.

**High:** none found.

**Medium**

1. **A person's merge into vietlott's main against DEC-340's condition.**
   - **Where:** D-062 (l.119) and §3 pilots (l.910-911) say merging the target, or the integration branch, into main is "a person's act outside the pilot".
   - **Conflict:** DEC-340 and R-48 (l.1250) keep R-48 retired "while batches never reach vietlott's main branch". R-48's residual says that if a batch reached main, the risk would be back. §1 (l.66) and D-062 also say "nothing deploys". A person's merge of the target carries the batches to main and deploys them. The draft allows the act that its own condition rules out, and an implementer cannot tell whether that act ends the pilot or brings R-48 back.
   - **Fix:** in D-062 and §3 pilots, say that nobody merges the target into main during the pilot, or that such a merge brings R-48 back and pauses the pilot until Stephen decides (mark that as the analyst's reading or a proposal). Change "nothing deploys" to "the loop deploys nothing" where the stronger claim is not meant.

2. **D-062's boundary column still uses the old branch model.**
   - **Where:** D-062, right column (l.119): "Merging vietlott's integration branch into its main branch is a person's act outside the pilot."
   - **Conflict:** D-062's left column and §3 (l.908-911) say lanes combine into the integration branch, batches merge into the target, and "merging the target into main" is the person's act.
   - **Fix:** change "integration branch" to "target branch".

3. **Proposal 35's caveat contradicts its rule.**
   - **Where:** proposal 35 (l.1167-1169) and §9 point 2 (l.1284) say the rule "binds authors who are not exempt only".
   - **Conflict:** D-064 (l.121), §3 (l.283), proposal 35's own first sentence, R-50 and §10 item 13b say "with no author exempt". AC-MOD-07 (l.1202) tests an exempt author who fails without an approval. The rule does bind exempt authors. What fails is the protection, because an exempt owner can turn the kit on and then change the configuration alone.
   - **Fix:** in both places, write "binds exempt authors too, but protects nothing against an exempt owner, who can turn the kit on again and then change the configuration alone".

**Low**

4. **Proposal 34 cited for more than it covers.**
   - **Where:** §3 pilots (l.912-913) and AC-EVO-19 (l.1221).
   - **Conflict:** Both cite proposal 34 for maintenance mode, the fitness loop and a release with release authority on. Proposal 34 now covers only hotfixes and release pulls, and the rest came in with follow-up A's AC-EVO-19 list.
   - **Fix:** cite "(U-54 follow-up A; proposal 34 for hotfixes and release pulls)".

5. **The old justification for proposal 35 is still unqualified.**
   - **Where:** §3 (l.286-288) and R-50 (l.1252).
   - **Conflict:** §3 still says "Without this, a pin pointing at another signer … could merge unreviewed", and R-50's residual names only "turns it off alone". Neither carries the turn-on-then-change path that proposal 35 now admits.
   - **Fix:** add the same caveat as finding 3 to both.

6. **The two-branch reading of DEC-340 is not labelled.**
   - **Where:** §1 (l.66) and D-062 (l.119).
   - **Conflict:** The draft adds a target branch that is separate from the integration branch DEC-340 names. §1 says this openly, but neither place labels it as the analyst's reading, and it is not among §9 point 2's confirmations. The U-54 row labels its own reading.
   - **Fix:** add "(the analyst's reading of DEC-340's 'integration branch')" in D-062.

7. **Vietlott's state branch is not checked or carried into its risk.**
   - **Where:** AC-EVO-19 (l.1221) and R-53's residual (l.1255).
   - **Conflict:** D-062 and §9 point 5 now require vietlott's protected state branch. AC-EVO-19 does not check that it exists before the outside-input jobs run, and R-53's residual names only CyberOS.
   - **Fix:** in AC-EVO-19, add "its outside-input jobs pushed only through the wrapper to its protected state branch". In R-53, write "In CyberOS and vietlott…".

Count: high 0, medium 3, low 4.
