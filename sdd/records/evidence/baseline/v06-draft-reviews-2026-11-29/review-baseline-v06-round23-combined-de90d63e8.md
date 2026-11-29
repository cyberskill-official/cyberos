Round 23 review of /Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-a367a41da0f2a7504/docs/product/baseline-v0.6-draft.md at de90d63e8. Read-only: I changed no file.

**Round 22's findings, checked against `git diff 5e74f0abf de90d63e8`.** I tried to show each one is still open and could not.
- M1 is fixed: D-062 (l.119) and (h) (l.1209) now remove the templates and the state files too.
- Low 1 is fixed (§3, l.918-919). Low 2 is fixed (§9 point 4 names the question once). Low 3 is fixed: (h) quotes the GitHub page and gives the date it was read.

**High:** none.

**Medium**

1. **§1 (l.85): "the empty state files" is wrong.** The cited clone (`/Users/anhtrinh/Projects/vietlott`, `origin/main` 9f84d16) has `.evolve/decisions.md` at 445 lines, holding the maintainer's answered D1-D17. `handoff.md` has 202 lines, `strategy-feedback.md` 518 and `known-gaps.md` 20. Only backlog, fixed, flaky, inbox and lessons are header-only. Fix: write "the state files (the decision queue with D1-D17 answered, a hand-over, strategy feedback; the rest empty)".

2. **D-062 (l.119) and (h) (l.1209) remove non-empty records and do not say where they go.** This finding is new, caused by this round's fix. The install deletes the state files and the rules file from main, and the rules file is what holds the D1-D17 values. Nothing says whether those answers, the hand-over or the known gaps are carried to the target or the state branch, or are dropped and asked again in setup. An implementer has to guess. Fix: add to (h) "the answered decisions and known gaps are carried to [target/state branch] by setup", or "are dropped; setup asks again", and label it proposal 38 (h).

3. **§9 point 4 (l.1325) contradicts (h) and D-062.** It says committed workflow files and changed templates follow a newer package "(in vietlott, to main, proposal 38 (h))". In vietlott a changed template is a project template made by a lesson (D-051, l.590). It is committed by a batch, and batches merge into the target "and never into vietlott's main branch" (D-062). (h) itself names only workflow files ("how changed workflow files follow") and sends "everything else of the loop … to the target". Fix: write "(in vietlott, workflow files to main and templates to the target, proposal 38 (h))".

**Low**

1. **(h) (l.1211): "they change no page of the site"** is stated as fact with no source. Under §1, every merge to vietlott's main deploys, so these merges still deploy. Fix: mark it as the analyst's reading, or cite vietlott's deploy configuration.

Count: high 0, medium 3, low 1.
