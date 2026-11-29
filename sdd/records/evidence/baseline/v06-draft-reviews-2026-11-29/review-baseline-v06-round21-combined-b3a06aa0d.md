Round 21 review of /Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-a367a41da0f2a7504/docs/product/baseline-v0.6-draft.md at b3a06aa0d. Read-only: I changed no file.

**Round 20's findings.** I tried to refute each fix. Medium 1, medium 2, low 2 and low 3 are fixed as asked. Low 1 is fixed too, but the new wording conflicts with other texts (medium 1 below). For proposal 38 (h) I looked for a contradiction with (a) to (g), D-050, AC-EVO-19/20, R-48, §3 pilots and §9 point 2, and found none. The conflicts I could show are below.

**High:** none.

**Medium**

1. **Proposal 38 (h) (l.1208-1209): the update pull request carries "any change of the workflow files".**
   - Conflict: four places say otherwise.
     - AC-EVO-01 (l.1232) says the update pull request "changes only the pin and the installer".
     - D-051's Update bullet (l.591) says the same.
     - The departures row (l.944) and §9 point 4 (l.1325) leave how workflow files follow a newer package as a plan choice.
     - The kit, which D-051 takes as its model, refuses any other path (`docs/guide/kit.md` l.252, l.278).
   - Fix: in (h), replace "(pin, installer and any change of the workflow files)" with "(pin and installer; changed workflow files reach main only by a pull request a person merges, how being §9 point 4's plan choice)".

2. **Proposal 38 (h) and §3 pilots: which pin the jobs install from is not settled.**
   - Conflict: the update merges into vietlott's main, and the workflows "run their jobs against the target". The target receives the new pin only at the orchestrator's next main-to-target merge (b), "before each combine". So a round's audit can run on the old package while main holds the new one. STRATEGY A12 L548 says "the next round follows the new version".
   - The draft also never says the target is cut from main after the install merges. If it is cut earlier, it has no pin or installer.
   - Fix: add to (h): "jobs install from the target's pin; the target is created from main after the install merges; an update takes effect in vietlott from the orchestrator's next merge of main into the target".

3. **D-062 (l.119) against (h) (l.1211-1212): the 1.3.0 copy stays on vietlott's main.**
   - Conflict: D-062 says "the pinned install replaces vietlott's committed 1.3.0 copy of the plan and its rules file". Under (h) and (c), that removal opens into the target and never reaches main.
   - So for the whole pilot, main still holds the 1.3.0 plan and a rules file that records agents working through the maintainer's account, with merges to main that deploy (§1 l.85). A session started by hand from main can still follow those rules, which is R-48's case.
   - Fix: move the removal of the 1.3.0 copy and the old rules file into the install pull request in (h). Or, in D-062, write "on the target" and add that no session runs the 1.3.0 copy during the pilot.

**Low**

1. **R-48 residual (l.1279).** It reads "any branch or pull request of the loop other than those of proposal 38 (h)". That wording counts (h)'s pull requests as the loop's, while (h) says "neither … is the loop's work". Fix: "…of the loop (proposal 38 (h)'s install and update pull requests are not)".
2. **Install record contents.** The words entry (l.370-372), AC-EVO-20 and AC-EVO-02 ("nothing else is excepted") list its contents without the target that (h) adds. (f) also makes the target Stephen's input, while the install record is the owner's act. Fix: add "in vietlott, the target branch (proposal 38 (f), (h))" to the words entry.
3. **(h)'s source.** It cites "GitHub's documentation of the `schedule` event" with no title or read date. kit.md l.19 gives both for its GitHub source. Fix: add the page title and the date it was read.

Count: high 0, medium 3, low 3.
