# Baseline v0.6 draft — hand-over note (analyst session, 2026-11-29)

Branch `claude/baseline-v06-draft-96718f` (local, not pushed), head `c232dff31`. Started from
`analyst/modules-direction-2026-11-29` at `a7092a366`. No records rows written yet (waiting for the merge slot);
`.sdd/session.lock` is in place.

## Files

- `docs/product/baseline-v0.6-draft.md` (1,178 lines): 18 new decision rows D-046 to D-063; 27 criteria (AC-MOD-01 to
  -06, AC-EVO-01 to -21); 16 risks R-34 to R-49; 32 proposals, 8 of them marked "Stephen to confirm at acceptance"
  (6, 7, 12, 16, 18, 23, 29, 32); inputs U-31 to U-43 (batch 1, answered) and U-44 to U-53 (open); a table of 20-odd
  departures from strategy 1.4.0; section 10 lists what the later revision must change.
- `sdd/plan/ops/questions-batch-2-2026-11-29.md` (179 lines): ten questions.

## Batch 2, one line each (R = recommendation)

1. U-44 scope of the first release's tooling. R: A, the round and what guards it; feature lanes, fitness, fuzzing,
   triage, dependency check, bench, hotfix and pulling a release "not provided".
2. U-45 what the pilots must show. R: A, CyberOS to the stop rule with batches merged; vietlott installed, bootstrap's
   batch merged (it deploys), one round closed on its integration branch.
3. U-46 the loop's account in CyberOS and who merges. R: A, a bot account; a listed approver approves each batch.
4. U-52 beside SDD, who does which human act and what proves it. R: A, by kind of act under SDD's own rule (answers
   are decision rows; pull-request approvals follow the merge rule; kill switch by any named approver; ceilings by
   the owner).
5. U-50 can a module's records be read and exported while it is off. R: A, no.
6. U-47 who connects a repository and who sees its screens. R: A, S registers; S and the people S names see.
7. U-51 the runner cannot reach the installation. R: A, it starts no new step.
8. U-53 does the installation's stop hold after the repository's owner disconnects. R: A, no.
9. U-49 what "switchable in a repository" means for the kit. R: A, nothing new in the first release.
10. U-48 code host and agent tool. R: A, GitHub Actions and Claude Code.

## Review history (sdd-reviewer, high effort; each reviewer fresh)

| Round | Head | High | Medium | Low | Report (in the scratchpad below) |
|---|---|---|---|---|---|
| 1 | 997d97c1b | 2 | 15 | 22 | review-baseline-v06-round1-997d97c1b.md |
| 2 | 4a145c647 | 1 | 4 | 15 | review-baseline-v06-round2-4a145c647.md |
| 3 | a98462371 | 0 | 4 | 13 | review-baseline-v06-round3-a98462371.md |
| 4 | adfcc6a6a | 0 | 4 | 13 | review-baseline-v06-round4-adfcc6a6a.md |
| 5 | bcfd589a3 | 0 | 4 | 12 | review-baseline-v06-round5-bcfd589a3.md |
| 6 | 02013d77e | 0 | 3 | 9 | review-baseline-v06-round6-02013d77e.md |
| 7, lens 1 (sources) | 89896861e | 0 | 1 | 7 | review-baseline-v06-round7-lens1-sources-89896861e.md |
| 7, lens 2 (consistency) | 89896861e | 0 | 9 | 18 | review-baseline-v06-round7-lens2-consistency-89896861e.md |
| 8, lens 1 (sources) | 9a80a5be7 | 0 | 2 | 9 | review-baseline-v06-round8-lens1-sources-9a80a5be7.md |
| 8, lens 2 (consistency) | 9a80a5be7 | 0 | 4 | 18 | review-baseline-v06-round8-lens2-consistency-9a80a5be7.md |

Scratchpad:
`/private/tmp/claude-503/-Users-anhtrinh-Projects-cyberos--claude-worktrees-baseline-v06-draft-96718f/2eb36afd-73f9-4413-8b29-ab48407480fe/scratchpad/`
(a reboot can clear it; copy the ten files if they must be kept).

**The review is not clean.** Every finding of every round is answered in the text, the last ones in `f0d837c3c` and
`c232dff31`, but no reviewer has read those two commits. I stopped after the second double round, as the coordinating
session asked.

## What kept moving, and what I did with it

1. **Who is an approver beside SDD, and what proves an act is theirs** (a medium or high in rounds 2, 3, 4, 5, 6, 7
   and 8). Cause: DEC-334 answer 6 (into SDD's records) and the option text of answer 7 (approvals count where the
   code host verifies them) meet, and in CyberOS and vietlott agents work under the approver's own account, so the
   strategy's account tests prove nothing (A10.1). Now asked as **U-52**; the text is written for its option A.
2. **Whose stop is final over a connected repository** (rounds 1, 2, 6, 7, 8: module off against the strategy's
   stopped state, the stop instruction's timing, where "off" is shown, who lifts which stop, disconnecting as a way
   out). Now asked as **U-53**, beside U-51.
3. Settled by a rule after moving for several rounds (no question needed, but worth a look at acceptance): the first
   start before a rules file exists (proposal 32, the install record); release authority "on" and merges that deploy
   (D-058: vietlott deploys on every merge to main); a round's ceiling across several CI jobs (proposal 10).

## Things I found on the way that the coordinating session may not know

- Vietlott deploys on every merge to main (`.evolve/rules.md` line 143 on `origin/main` `9f84d16`), and its agents
  work through the maintainer's account (lines 108-110). Both shape U-45 and U-52.
- Under U-44 A a confirmed security finding that reproduces at the last release has no automatic path (the strategy
  makes it a hotfix, which A does not provide): it goes to the approver and blocks the stop rule until a person ships
  the fix.
- CyberOS's `[review] approvers` are `zintaen` and `cyberskill-demo`, so under U-46 A Demo's approval would also let a
  loop batch merge.
- The open item `deploy-on-merge` (DEC-283) matters for the loop: if the working branch comes to deploy on merge, a
  batch merge is a release and an approver merges it (D-058).
- Strategy 1.4.0 at tag `v1.4.0` is commit `fedfda8`, file SHA-256
  `d4e33165ce4d017a1fc985ccf7f28a162fed3de571bc8b046da829f6258155fe`; the `handoff/` folder is after the tag.

## Not settled

- The ten questions of batch 2, and the eight proposals to confirm.
- A review of the last two commits. One more double round on `c232dff31` would say whether U-52 and U-53 stopped the
  movement.
- `evolve-first-round` (DEC-329) has not run; what it shows can still change proposals 7, 10, 14 and 20.
- Records: the progress rows for the draft and the reviews and the `session:end` row are not written (no numbers
  before the merge slot and the base named by the coordinating session; `impl/first-wave` is at `84033bafc`).

## State when this session stopped (2026-11-29, on Stephen's word to save and stop)

- Branch `claude/baseline-v06-draft-96718f` is on origin at `30a318654` (merge of `origin/impl/first-wave` at
  `5a9a066ac`; the full precheck passed on it). The draft inside is at `67ad2008c`. No pull request. No records rows
  of this session exist: no progress rows for the draft or the reviews, and no `session:end` row. The session lock is
  deleted. The session started 2026-11-29 01:28 +07.
- The ten reviewer reports and the passing precheck log are copied to `baseline-v06-reviews/` beside this note (this
  machine only; they are in no branch). The session's scratchpad may be gone.
- Review state: not clean. Round 8 (two reviewers, on `9a80a5be7`) found 0 high, 6 medium, 27 low. All are answered
  in `f0d837c3c`, `c232dff31` and `67ad2008c`, and no reviewer has read those three commits.
- Batch 2 is answered (DEC-335, recorded by the coordinating session): 1 B, 2 "vietlott is no longer run", 3 A, 4 A,
  5 A, 6 A, 7 A, 8 A, 9 C, 10 A. The numbers are the batch's question numbers: Q1 U-44, Q2 U-45, Q3 U-46, Q4 U-52,
  Q5 U-50, Q6 U-47, Q7 U-51, Q8 U-53, Q9 U-49, Q10 U-48. None of it is written into the draft.

## What the answers change in the draft (for the session that writes them in)

- **Q1 B (U-44: the whole strategy in the first release).** The draft and its criteria are written for A. To change:
  D-049's boundary; section 3 "The loop" (remains open, the states paragraph, the security bullet); D-058's "on" path
  (registries, deploys, promotion, pulling a release); the departures table (no rows for parts left out; the rows
  that rest on A); AC-EVO-03 to -06, -10, -13, -20, -21; R-42 and R-49. Jobs that read outside text now exist, so the
  state branch rule (A7.5, L383) and the no-secrets rule for those agents (A9.5, L474) bind. **The dependent question
  now arises and must be asked:** do hotfixes and pulling a bad release still run when the module is off or the kill
  switch is set (the strategy allows them in the stopped state, C3 L44).
- **Q2 (U-45: vietlott is no longer run).** None of the options. D-062, section 3 "Pilots", AC-EVO-19, R-48, the
  vietlott row of section 1 and U-43's answer (DEC-334 answer 13) change; DEC-329 still says "a second pilot", and the
  coordinating session opened `evolve-second-pilot` for it. What CyberOS alone must show is then the whole proof.
- **Q9 C (U-49: a kit setting that also makes the kit's checks pass without checking).** This is the option the draft
  describes as a way to switch a project's gate off by one line. It needs a decision row, criteria and a risk of its
  own, and the non-goal "any change to … the kit-only path" needs a wider clause; who may change the setting and how
  the change is reviewed (the base branch's file judges a pull request, `docs/guide/kit.md` section 9) is the point
  to get right.
- Q3 to Q8 and Q10 are the recommended answers: the text already follows them; remove "open" and "written for its
  recommended answer", and turn proposal 25 into U-52's answer.
- After writing the answers in: one double review round (sources; consistency) on that head, which also covers the
  three unreviewed commits; then the merged text `docs/product/baseline-v0.6.md` with its hash, for his acceptance.
