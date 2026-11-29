Round 20 review of /Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-a367a41da0f2a7504/docs/product/baseline-v0.6-draft.md at f24f25885. Read-only: I changed no file. I read the diff, D-050, D-051, D-062, §3 (runner, package, pilots, the departures table), proposals 34-38, AC-EVO-01/02/19/20, R-48, and §9.

**Round 19.** I tried to refute both fixes, and both hold. AC-EVO-19 now says "by the loop" and "action of the loop under the maintainer's account". The out-of-scope note is answered by proposal 38 (h) and by §9 point 2. The confirm count still holds: 20 hits of the phrase, 16 proposals.

**High:** none.

**Medium**

1. **Proposal 38 (h) (l.1205-1208): an update pull request may count as "a pull request of the loop".**
   - Conflict: (h) says only of the install pull request that it "is not a pull request of the loop". For the update pull request it says only that it "reaches main the same way". But the update pull request comes from the package's weekly scheduled job (D-051 l.108, §3 l.591, AC-EVO-01). STRATEGY A12 L548 has the orchestrator open it, and proposal 37 has the loop's jobs use the loop's account. Read that way, every merged update triggers three things: (c) forbids it; (d) brings R-48 back and requires a stop instruction until Stephen's decision row; and it fails AC-EVO-19 ("no merge … of any branch or pull request of the loop") and R-48's residual.
   - The base branch is also unstated. The kit's job opens into the working branch (`docs/guide/kit.md` l.179, l.204). Under (a), the target stands in for "the main branch", so the update would go to the target and never reach main, which contradicts (h).
   - Fix: in (h), write "the weekly update job opens its pull request into vietlott's main branch with the job's own token, not the loop's account; neither it nor the install pull request is a pull request of the loop under (c) and (d)". Add "other than those of proposal 38 (h)" to AC-EVO-19's main-branch check and to R-48's residual.

2. **Where setup's pull request merges in vietlott is not settled.**
   - Conflict: STRATEGY L140 and A10 L499 send the setup pull request, and later rules-file pull requests, "to main". By (a), "main" here means the target. But the target is named only by the rules file that setup drafts. The install record (l.370-372, l.551-556) does not name it, and (h) places only the install on main "before setup". A setup session that opens against the default branch makes a pull request of the loop into main, which (c), (d) and AC-EVO-19 forbid.
   - This also leaves unsaid where D-062's "the pinned install replaces vietlott's committed 1.3.0 copy of the plan and its rules file" happens.
   - Fix: in (f) or (h), say that the install record names the target branch, and that the setup pull request, later rules-file pull requests and the removal of the 1.3.0 copy open into the target.

**Low**

1. (h) and the departures table (l.944): D-051's update changes only the pin and the installer. Changed workflow files have no stated path to vietlott's main, but scheduled workflows run only from there. Fix: add "and any change of the workflow files" to (h)'s later updates.
2. (h) states GitHub's rule on scheduled workflows with no source, while the draft cites a source for every other claim. Fix: cite GitHub's documentation for the `schedule` event, or label the claim as the analyst's.
3. §9 point 2 (l.1311) summarizes (h) without its "not a pull request of the loop". Placed next to "nobody merges the loop's work into its main branch", the summary reads as a contradiction. Fix: add "neither being the loop's work".

Count: high 0, medium 2, low 3.
