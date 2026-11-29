Round 22 review of /Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-a367a41da0f2a7504/docs/product/baseline-v0.6-draft.md at 5e74f0abf. Read-only: I changed no file.

**Round 21's findings, checked against `git diff b3a06aa0d 5e74f0abf`.** For each one I tried to show it is still open.
- M1 is resolved. (h) no longer puts workflow files in the update pull request. AC-EVO-01 and D-051's Update bullet (pin and installer only), the departures row (l.944) and §9 point 4 now agree, and §9 point 4 lists the vietlott case.
- M2 is resolved as a plan choice. Neither D-051 ("agents follow the pinned version", l.591) nor the strategy's A12 line it cites is contradicted, because either pin is a pinned version.
- M3 is resolved for the plan copy and the rules file. D-062 (l.119) and (h) now both remove them from main in the install pull request.
- Low 1 (R-48 residual) is fixed. Low 2 no longer applies, since (h) dropped "the install record names the target". Low 3 is partly fixed: see low 3 below.
- I found no contradiction with AC-EVO-01/02/19/20, the install record words entry, R-48, §3 pilots or §9 point 2. AC-EVO-19's "the install and update pull requests of proposal 38 (h) apart" matches (h).

**High:** none.

**Medium**

1. **D-062 (l.119) and proposal 38 (h) (l.1206-1207): vietlott's 1.3.0 templates and state files are left with no decision.**
   - Conflict: §1 (l.85) says vietlott commits "a committed copy of the plan at version 1.3.0, a rules file, three templates (audit, fix and combine, checklist) and the empty state files". The install removes only "the committed 1.3.0 copy of the plan" and "the old rules file".
   - Under D-051's commit list (l.587-590), a committed template is a project template, read in place of the package's ("the plan and the unchanged templates are read from the installed package"). So the 1.3.0 templates left on main, and on any target cut from it, would override the package's templates. They were not written against this baseline's checklist (A7.2).
   - The empty 1.3.0 state files also sit beside D-062's state branch, and the draft never says which one the loop reads.
   - An implementer has to guess whether these files are removed, kept, or carried to the target.
   - Fix: in D-062 and (h), write "removes the committed 1.3.0 copy of the plan, its three templates and its state files, and the old rules file". If any is meant to stay, name it and say it is not a project template.

**Low**

1. **§3 pilots (l.903-916)** does not carry the sentence on the install that D-062 and §9 point 2 now have: removal of the 1.3.0 copy, the install and updates reaching main by a person's merge, setup on the target. Fix: add one sentence citing proposal 38 (h).
2. **§9 point 4 (l.1322-1323)** names the workflow-file question twice: "how changed workflow files reach main (proposal 38 (h))" and "how a repository's committed workflow files … follow a newer package". Fix: drop the first, or put "(in vietlott, proposal 38 (h))" on the second.
3. **(h)'s premise (l.1205-1206)** rests on "the page not read for this draft". The disclosure is honest, but the reason given for the whole install path is an unread source. Fix: read "Events that trigger workflows" (`schedule`) and cite it with the date read, as `docs/guide/kit.md` l.19 does.

Count: high 0, medium 1, low 3.
