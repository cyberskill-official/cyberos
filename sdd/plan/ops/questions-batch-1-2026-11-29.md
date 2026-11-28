---
id: OPS-QUESTIONS-BATCH-1
title: Questions for Stephen, batch 1 — baseline v0.6 (EVOLVE and the module core) and what tracks A and C wait on
date: 2026-11-29
status: asked in session on 2026-11-29; answers are recorded as a decision row, not here
derives_from: DEC-329, DEC-330, DEC-332, DEC-333; sdd/plan/ops/evolve-digest-2026-11-29.md; sdd/plan/ops/release-1-plan.md
owner: Stephen Cheng (answers); Claude (analyst, questions and recommendations)
---

# Batch 1

Each question has options, the main trade-off and a recommendation (R). An answer of "as recommended" takes every R.
The answers shape baseline v0.6; none of them authorizes building, spending or a rule change by itself.

## Part 1 — EVOLVE, the repository part

**Q1. What runs the loop, and where?**
- A (R): scheduled jobs on the code host's CI start the agent (a weekly audit, an hourly watcher that may take the lease), and a person can also start a session by hand. The package ships the workflow files, as the kit ships `kit-update.yml`. Works in any repository with CI, so EVOLVE stays standalone; needs an AI key as a CI secret and a spending ceiling.
- B: sessions started by a person only, as in vietlott today. Nothing to host, but nothing happens unless someone starts it, so no automatic maintenance.
- C: a runner service that CyberOS hosts. The most control and the largest build, and EVOLVE would no longer work without CyberOS.

**Q2. What is the package, and how is it distributed?**
- A (R): the kit's mechanism. A signed artifact (the plan, templates, checklist, runner, checks, workflow files), one pinned line with version, SHA-256 and signer, an installer that verifies, an update pull request. The project's own rules file and any template it changes stay committed in the repository, so changes to them go through pull requests as the strategy requires.
- B: the strategy's way: a copy of the plan committed from a git tag. Simple, but no signature or hash, and no runner.

**Q3. Which record feeds the screens?**
- A (R): files in the repository with a fixed schema (rounds, findings with severity and status, lanes, costs, state, setup status), written by the runner; they are the truth and work without CyberOS. When the repository is connected to a CyberOS installation, the runner also sends the same records to the application, which keeps a copy for its screens.
- B: the application's database is the truth. Easier screens, but EVOLVE without CyberOS would have no record.

**Q4. What does switching the module off mean?**
- A (R): off is the strategy's "stopped" plus hidden screens: no new round and no scheduled job starts, a running round ends at its next safe point, records stay, people can still fix by hand. The kill switch stays a separate, immediate stop. Switching on continues from the recorded state.
- B: off is "paused" (rounds wait, jobs still collect signals). Less to restart, but "off" would still spend and write.

**Q5. Spending ceilings and secrets**
- A (R): ceilings in money (USD), with token counts recorded beside them, per round, per week and per month, in the project's rules file; the loop stops at a ceiling and only the owner raises one, by a recorded decision. Secrets live only in the code host's secret store; the application stores none in the first release.
- B: ceilings in agent runs or tokens only. Easier to count, but it does not say what a round costs.

**Q6. With SDD present, whose records and gates apply?**
- A (R): EVOLVE has its own files and approvals when it stands alone. Where SDD is installed, its decisions, lessons and hand-overs go into SDD's records, pull requests follow the project's merge rule (in CyberOS, C-37), a defect against the approved specification may be fixed and a specification that is wrong becomes a proposal for a revision (DEC-302).
- B: EVOLVE always keeps its own files, also beside SDD. One behaviour everywhere, but two sets of records in an SDD project.

**Q7. Does an answer given in the application count as an approver's answer?**
- A (R): not in the first release. Approvals count where the code host verifies them (a signed commit, a review or comment from the approver's account). The application shows state and links, and the organization owner can use the two switches there (module off, kill switch), which only stop things.
- B: an answer in the application counts. More convenient, but the application then needs its own verified approval record for EVOLVE and the runner must trust it; a larger build.

**Q8. Releases and versions**
- A (R): in every project EVOLVE prepares a release (notes, a pull request) and never tags or publishes unless the project's rules file turns that on; in CyberOS it stays off (DEC-302). Release notes name the level (fix, feature, breaking), since YEAR.MONTH.BUILD does not carry it. The EVOLVE module itself is named like every CyberOS module (`evolve-vYEAR.MONTH.BUILD`, DEC-305).
- B: patch releases ship automatically by default, as the strategy says. Faster fixes, against CyberOS's own rule that an agent never tags.

**Q9. Models**
- A (R): DEC-303's table stays the default, and the rules file adds the strategy's rule that a finding is verified by a different model than the one that found it where two are available, with exact versions named there.
- B: one model for everything in the first release. Simpler; weaker verification.

**Q10. Where does EVOLVE's source live?**
- A (R): in this repository under `evolve/`, beside `sdd/`, released by its own workflow; the strategy's repository keeps its history and points here. One set of gates and reviews governs both modules.
- B: in its own repository under the organization. Independent releases, but a second place for rules, reviews and custody.

## Part 2 — the application part (module core and EVOLVE screens)

**Q11. Who switches a module, and for what?**
- A (R): the organization owner (S), per installation, for each module; switching off hides the module's screens, stops its jobs and deletes no record (DEC-304). SDD can be switched off like any module; the organization and administration screens always stay.
- B: per project as well as per installation. Finer control; more states to build and test in the first release.

**Q12. What do the EVOLVE screens show in the first release?**
- A (R): per connected repository: state (running, paused, stopped, off), rounds with their results, findings by severity with links to their pull requests, spending against each ceiling, setup status, and the two switches. Read-only apart from the switches.
- B: A plus answering decisions and starting rounds from the application. Depends on Q7 B.

**Q13. The second pilot**
- A (R): vietlott, where the strategy's files already exist.
- B: another repository you name.

## Part 3 — what tracks A and C wait on

**Q14. A refused shell candidate (review finding EV1-03, open item ver01-shell-published)**
- A (R): a shell candidate tag that the name check refused is deleted by the repository owner and pushed again, as DEC-325 says for release tags, so that only accepted tags count as published for a shell.
- B: keep every tag and keep a separate list of refused ones. No deletion; one more file to keep right.

**Q15. Build sessions in the cloud when the EVOLVE build starts**
- A (R): yes, build sessions may run as cloud sessions, each on its own machine, pushing their own branches (C-37 already covers cloud sessions). Heavy test runs then stop competing for one Mac. The environment's secrets are yours to set up.
- B: no, everything stays on this Mac. Nothing to set up; builds queue for the machine.

**Q16. The Apple Developer account of the organization (SDD-APPS-01, the longest wait)**
- A: not started; guide me through it.
- B: started; say where it stands.

**Q17. The people of the first-session walk (T-DAY01-11)**
Name four CyberSkill people who have never used SDD (a member, a project approver, an evidence reviewer, an organization owner), or the day by which you will name them.
