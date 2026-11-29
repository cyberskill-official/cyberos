Round 16, lens 2 (internal consistency): review of /Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-a367a41da0f2a7504/docs/product/baseline-v0.6-draft.md at 0100af76e. I read the whole draft. Line numbers are at that commit.

**Round 15 findings: checked, and I tried to refute each fix**
- **Lens 2, findings 1 to 7:** all fixed.
  - 1: D-062 and §3 l.910-912 now say "Nobody merges the target…", with the R-48 consequence, marked as the analyst's reading. §1 l.66 says "the loop deploys nothing".
  - 2: "target branch" is now in D-062's right column.
  - 3 and 5: the proposal 35 caveat is now in §3 l.288, proposal 35, §9 point 2 and R-50.
  - 4: the proposal 34 cite is narrowed in §3 l.915-916 and AC-EVO-19.
  - 6: the reading is labelled in §1 and D-062.
  - 7: AC-EVO-19 now checks the state branch, and R-53 reads "In CyberOS and vietlott".
- **Lens 1, findings 1 to 6:** all fixed.
  - The D-062 residual is corrected.
  - The citation is now "A7.5, L383; A7.4, L379".
  - The "cost follow-up A named" clause is gone. D-062 and proposal 37 now read "DEC-340 does not record it".
  - The reading is labelled.
  - §9 point 3 lists U-54 A and B.
  - §9 point 1 points to the commits.
- **Proposal count:** §5 marks fifteen proposals "Stephen to confirm": 6, 7, 12, 16, 18, 23, 24 (parts), 26, 29, 32, 33, 34, 35, 36 and 37. §9 point 2 lists the same fifteen and says "fifteen". Proposal 25 is marked decided in both places.
- **State branch:** consistent across U-58 (l.1013), §3 (l.455-456, l.518-519), D-062, §9 point 5, §10 items 6 and 19, AC-EVO-19, AC-EVO-23 and R-53.

**High:** none found.

**Medium**

1. **AC-EVO-19 forbids every merge into vietlott's main. D-062 forbids only the target's.**
   - **Where:** AC-EVO-19 (l.1222), "the code host's log shows no merge into its main branch". Against D-062 (l.119) and §3 (l.910-911), "Nobody merges the target into vietlott's main branch".
   - **Conflict:** vietlott is a live repository whose main deploys (§1 l.85). The draft forbids only merging the target or a batch into main. A maintainer's own merge of unrelated work during the pilot fails AC-EVO-19, yet D-062 allows it. The implementer cannot tell which rule holds.
   - **Fix:** in AC-EVO-19, write "no merge of the target branch, or of any branch or pull request of the loop, into its main branch, and no merge by the loop's account".

2. **How vietlott's main reaches the target is not stated.**
   - **Where:** D-062 (l.119) and §3 (l.907-912). Compare §3 step 4 (l.393): "The latest main branch is merged first".
   - **Conflict:** the target "stands in for 'the main branch' of the loop's rules". So combine merges the target, not vietlott's real main. If people keep merging into main, the pilot audits and fixes a fork that drifts from what deploys. "Red CI on the main branch" (D-053) and "the bench on each push to the main branch" (l.499) are just as unclear: they could mean the target or vietlott's real main.
   - **Fix:** add one sentence to D-062 and §3. Either the target takes vietlott's main by a merge in that direction only, before each combine (mark it as a plan choice or the analyst's reading), or vietlott's main is frozen for the pilot (which would then need Stephen's input in §9 point 5). Then say which branch the red-CI and bench signals read.

**Low**

3. **"Pause the pilot until Stephen decides" has no mechanism in the draft.**
   - **Where:** D-062 (l.119, twice) and §3 (l.911-912).
   - **Conflict:** the draft releases a pause only by an approver's answer (D-053; §3 l.361-362), and C10 lists the pause triggers. A merge into main by a person is not among them. Stephen is not said to be one of vietlott's approvers in its rules file. §9 point 5 lists vietlott's inputs but no approver.
   - **Fix:** write "such a merge brings R-48 back, and an approver sets the stop instruction (D-054) until Stephen decides by a decision row". Alternatively, add "Stephen is a named approver in its rules file" to §9 point 5.

4. **R-48's residual covers only half the risk it retires.**
   - **Where:** R-48 (l.1251).
   - **Conflict:** the risk names two harms: batches as releases, and "the account proves nothing". Its residual names only main. Proposal 37, which carries the account measure, is still "Stephen to confirm". If he changes it at acceptance, the account half is live under a row marked retired.
   - **Fix:** add to the residual: "if proposal 37 is not confirmed, the account half stands, and AC-EVO-19's last check falls away".

5. **The two D-062 readings are missing from §9's acceptance list.**
   - **Where:** D-062 (l.119), §3 (l.912), §9 point 2 (l.1279-1288).
   - **Conflict:** D-062 holds two analyst's readings that change what people may do in vietlott: a separate target branch, and no merge of the target into main during the pilot. Neither is a proposal, and §9 does not name them among what acceptance confirms. U-54's reading is in the same position, but it is only a matter of labelling.
   - **Fix:** add one sentence after the fifteen in §9 point 2: "Accepting also confirms D-062's two readings of DEC-340 (a target branch; no merge of it into main during the pilot)". The count of fifteen stays.

6. **The Reviews line is out of date.**
   - **Where:** l.25-26 and §7 intro (l.1233).
   - **Conflict:** both say "rounds 9 to 14". The round 15 reports are stored in that directory at 0100af76e.
   - **Fix:** write "9 to 15" at l.25. At l.1233, write "9 to 15", or leave it, since round 15 uses the current meanings.

Count: high 0, medium 2, low 4.
