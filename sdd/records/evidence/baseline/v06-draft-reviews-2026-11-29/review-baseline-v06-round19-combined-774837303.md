Round 19 review (sources and internal consistency) of /Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-a367a41da0f2a7504/docs/product/baseline-v0.6-draft.md at 774837303. Read-only: I changed no file.

**Round 18 findings.** I tried to refute each fix, and all of them hold.
- Lens 1, low 1 (two labels on one claim): fixed. "; proposal 38 (c)" is gone from both columns of D-062 (l.119) and from §3 Pilots (l.914).
- Lens 1, low 2: fixed. The R-48 residual now has "(proposal 38 (d))".
- Lens 1, low 3 and lens 2, low 3: fixed. Proposal 34 (l.1170) and AC-EVO-19 now say "ends with the clean audit of its release candidate after the stop rule (D-053, proposal 6; D-062)". I checked this against STRATEGY.md v1.4.0: C8 runs the release candidate audit as a separate full audit of main's head, not as the weekly maintenance audit. So the claim that maintenance mode is "proven on fixtures only" still holds.
- Lens 2, medium 1: fixed. The D-004 clause (l.152) and "Who does what" (l.413) now name the orchestrator's pull request from main into the target. Neither clashes with STRATEGY A1 L139-147.
- Lens 2, low 2: fixed. Proposal 38 now reads "except the first half of (c)", and the R-48 residual keeps the check of the target's merge, "which reads DEC-340".
- The count holds. Sixteen proposals are marked "Stephen to confirm at acceptance" (6, 7, 12, 16, 18, 23, 24 in part, 26, 29, 32, 33, 34, 35, 36, 37, 38), and §9 point 2 lists the same sixteen. The 20 hits of the phrase include proposal 6's second "stays to be confirmed" and proposal 25's "no longer a proposal to confirm".

**High:** none found.

**Medium**

1. **AC-EVO-19 forbids, without limit, what the pilot itself assumes will happen in vietlott.**
   - Where: AC-EVO-19 (l.1243), "no tag, release entry, publication or deployment; and, if proposal 37 is confirmed, no action under the maintainer's account".
   - Conflict:
     - D-062 (l.119), §3 Pilots (l.910-911) and proposal 38 (b) (l.1195-1197) have the target take vietlott's main branch before each combine "so the pilot works on what deploys". That assumes vietlott's main keeps moving and deploying during the pilot.
     - vietlott `.evolve/rules.md` at 9f84d16: l.108-110 say every agent pushes and opens pull requests through the maintainer's account `zintaen`, and l.143 says merging to main deploys.
     - DEC-340's "so nothing deploys" is about batches. D-062 itself limits the rule to the loop: "the loop tags, publishes and deploys nothing".
     - As AC-EVO-19 is written, any ordinary vietlott deploy, or any act by Stephen's own account during the pilot, fails the criterion. A verifier would have to guess whether the clause means the loop only.
   - Fix: write "no tag, release entry, publication or deployment by the loop; and, if proposal 37 is confirmed, no action of the loop under the maintainer's account".

**Low:** none found. §3 Pilots does not repeat D-062's "D-058's paragraph … does not apply there". This is harmless, because the target deploys nothing.

**Outside the files, not counted.** D-050 and U-48 A run the loop on GitHub Actions schedules. In GitHub's documented behaviour, scheduled workflows run only from the default branch. In vietlott that branch is main, where no pull request of the loop may merge (proposal 38 (c)). The draft does not say where vietlott's workflow files, pin and installer land. You may want to check this before acceptance.

Count: high 0, medium 1, low 0.
