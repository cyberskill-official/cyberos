Round 26 review of /Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-a367a41da0f2a7504/docs/product/baseline-v0.6-draft.md at 590b0b340. I changed no file.

**Round 25's findings, checked against `git diff 0bd70e822 590b0b340`.** I tried to show each one is still open.
- M1 is fixed in (h) (l.1212-1216) and §3 pilots (l.919). The carried records now go to the rules file on the target and to the state on the state branch (A7.5, L383). That matches STRATEGY v1.4.0 L383, which says runtime state "is read from and written to ... the state branch if one is used". The fix was not carried into §9 point 2. See M1 below.
- Low 1 is fixed. Its wording leaves a new low (L1 below).
- Low 2 is fixed (D-062, l.119).

**High:** none.

**Medium**

1. **§9 point 2 (l.1320) contradicts (h) and l.919.**
   - Conflict: §9 point 2 says "setup carries what still holds of its records to the target, where setup's pull request goes (proposal 38)". It names the target only.
   - Source: (h) l.1213-1215 and l.919 now say the hand-over, the known gaps and the open feedback go into "the loop's state on the state branch", and that only the rest goes to the target. D-062 l.119 also says the state is kept on the state branch.
   - §9 point 2 is the list Stephen confirms at acceptance, so the item he confirms differs from proposal 38 as written. This is round 25's M1 left in one place.
   - Fix: write "setup carries what still holds of its records into the new rules file on the target and into the loop's state on the state branch, and setup's pull request goes to the target (proposal 38)".

**Low**

1. **(h) l.1212-1213: "the open strategy feedback, which stays in the project's feedback file, proposal 17".**
   - The same sentence lists the feedback among the "removed records". The l.85 row and (h) count it among the state files that the install removes from main (vietlott 9f84d16 `.evolve/strategy-feedback.md`). So "stays" refers to a file the install has removed.
   - Under A7.5 (L383, and the table row "Strategy feedback") the feedback is state, so it goes to the state branch, which the same sentence already says.
   - Fix: write "the open strategy feedback, which then stays in the project's feedback file in the loop's state (proposal 17)".

Nothing else of medium or higher found. I checked the head, the l.85 vietlott row, D-062, §3 pilots, the l.968 departure row, proposals 17, 37 and 38, AC-EVO-04, AC-EVO-19, R-48, R-52, R-53, §9 points 2, 4 and 5, and the count of sixteen proposals in §9 point 2 (it lists 16). The citations L379 and L383 match A7.4 and A7.5 at v1.4.0. vietlott `origin/main` is still 9f84d16 with the listed `.evolve/` files.

Count: high 0, medium 1, low 1.
