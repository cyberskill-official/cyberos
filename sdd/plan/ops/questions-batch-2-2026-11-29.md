---
id: OPS-QUESTIONS-BATCH-2
title: Questions for Stephen, batch 2 — what baseline v0.6 still needs before it can be merged and accepted
date: 2026-11-29
status: drafted by the analyst session that wrote the baseline draft; not asked yet. Answers are recorded as a decision row by the coordinating session, not here
derives_from: DEC-329, DEC-333, DEC-334; docs/product/baseline-v0.6-draft.md (inputs U-44 to U-53); the auto-evolve strategy 1.4.0 (STRATEGY.md at tag v1.4.0, cited by section and line as in the draft)
owner: Stephen Cheng (answers); Claude (analyst, questions and recommendations)
---

# Batch 2

Each question has options, the main trade-off and a recommendation (R). An answer of "as recommended" takes every R.
The questions are in order of consequence. They are the points where DEC-329 to DEC-334 and the strategy are silent, or
say two things, and the choice changes what a person can do. None of the answers authorizes building, spending or a
rule change by itself.

Beside these, the draft asks Stephen to confirm nine proposals at acceptance (its §9, point 2). They go beyond his
recorded words; accepting the merged text confirms them, and he changes any of them by saying so before he accepts.
One of them settles a point where two of his batch-1 answers meet: beside SDD a decision row in SDD's records counts as
his answer to the loop (answer 6), although the option he chose for answer 7 says approvals count where the code host
verifies them (the draft's proposal 25). An approval of a pull request stays where the code host verifies it.

**Q1 (U-44). Which parts of the strategy does the first release's tooling run?**
DEC-329 names "the loop of audit, verification, fix, review and merge with its stop rule, kill switch, spending ceilings
and circuit breakers". The strategy describes more: feature lanes (A3.7), a fitness loop (A6), fuzzing and corpus runs
(A5), triage of issues and outside pull requests (A5), hotfixes and pulling a bad release (A4.4, A4.8).
- A (R): the round and what guards it: setup with bootstrap; rounds in both modes; batch pull requests with their
  review and with the test-erosion check on each batch (A9.2); the scheduled check for red CI on the main branch and
  for a large merged feature, which the stop rule needs (C6, L73); monthly mutation testing in maintenance mode (A9.2,
  L471); the weekly digest; guardrails; circuit breakers; ceilings; the kill switch; preparing a release. Release
  authority can be turned on only in a project whose release is a tag and a release entry on the code host (A11.4,
  L537): there the tooling puts a pre-release tag on the release pull request's head, runs the smoke commands on it,
  and only then creates the final tag and the release entry and merges the pull request; a failed smoke test creates
  no final tag (A4.5, L295; C8, L96). For a project that publishes to a registry or deploys, on is not provided.
  Feature lanes, the fitness loop, fuzzing and corpus runs, triage of issues and outside pull requests (the one-off
  triage of setup included), the weekly check of dependencies and upstream formats, the bench on each push, hotfixes
  and pulling a release stay in the plan's text and are marked "not provided in this release" (for the one-off
  triage this changes when setup's second step counts as done, A10, L507). Smallest build that is the loop DEC-329 names; findings come
  only from audits and from the checks listed here; no job
  reads text from outside the repository, so no state branch is needed for one (A7.5, L383), and nothing reacts to a
  new issue by itself. A confirmed security finding that reproduces at the last release is taken out of the round
  (A8.7, L458) and goes to the approver as a question in the private place; the loop prepares no hotfix for it, and
  it counts as open for the stop rule until a person ships the fix.
- B: everything the strategy describes. Complete as written; about twice the tooling and tests, more scheduled jobs
  that spend, and a later release.
- C: A plus triage of issues. One more source of findings; one more job that reads text from outside, which needs the
  most care (A9.5) and a state branch that only that job's wrapper may push to (A7.5).

If the answer brings hotfixes or pulling a release into the first release (B), one more question follows: whether those
two still run when the module is off or the kill switch is set. The strategy allows them in its stopped state (C3,
L44); DEC-334 answer 4 says off starts no scheduled job and calls the kill switch an immediate stop. Under A the
question does not arise, because the tooling does neither.

**Q2 (U-45). What must the two pilots show before the release?**
No full round of the plan has run in a project the records name. Vietlott has the plan 1.3.0 committed and its setup
pull request merged (2026-11-27); it has no integration branch, no lease and no scheduler, and its bootstrap has not
started (its `.evolve/handoff.md` on `origin/main` at `9f84d16`, as the clone on this machine last fetched it).
Vietlott deploys on every merge to main (its `.evolve/rules.md`, line 143), so each of its batches after bootstrap is a
release: it opens only when the release trigger holds, which needs a clean audit (A3.6, C8), and an approver merges it.
- A (R): CyberOS: the tooling runs rounds until the stop rule (two clean audits in a row, each
  with fewer than 5 low findings; this reading of "stop rule" is the draft's proposal 6, and answering A or B confirms
  it), with its batches merged, and the release candidate built from the commit the last clean audit read. Vietlott: installed by the pinned line in place of its committed copy; setup and
  bootstrap complete, which ends with bootstrap's batch merged into main by an approver, a merge that deploys vietlott
  (A10, L511; A4.7, L311); then one full round closed on its integration branch. No later batch is asked. Rounds a
  person runs by hand count for neither. It proves audit, verification, fix, combine and close in a second repository
  without waiting for that repository to be clean; a batch opened by the release trigger is then proven in CyberOS
  only.
- B: both repositories reach the stop rule, and vietlott's batch is merged by an approver as a release. The strongest
  proof. The release then waits on vietlott's own defects and on its bootstrap, which has not started.
- C: CyberOS to the stop rule; vietlott installed and set up only. The fastest. "Any repository" is then proven by an
  install and not by a round.

**Q3 (U-46). In CyberOS, under which account does the loop work from CI, and who merges its batches?**
C-37 says work reaches the working branch only through pull requests opened under your account, and that anyone else's
pull request needs an approval by a listed approver other than its author. The strategy asks for a separate bot identity
wherever the host allows it (A9.17, A10.1) and waits for any human approval the host requires (A8.2). The constitution
revision needs this answer. In every option your own account stays one that agent sessions use under C-37, so your
raising of a ceiling, and any approval the loop asks of you outside SDD's records, needs a form the strategy accepts
for a shared account (a commit signed with a key no agent can read, a review approval, or a reply on a channel agents
cannot post to as you; A10.1), and the kill switch must sit where that account's credentials cannot write it; the
revision names both. Your answers to the loop's questions are decision rows, as today (the draft's proposal 25). If
CyberOS's working branch comes to deploy on merge (open item `deploy-on-merge`, DEC-283), a batch merge there is a
release and an approver merges it, whatever the option. That revision
is the first step of track B after the baseline
(`sdd/plan/ops/release-1-plan.md`, section 3); it is asked now so that the revision does not wait (DEC-332). Whatever
the answer, C-39 changes, because the scheduled start you chose in batch 1 (answer 1) has no person in the session;
it would stand only if CyberOS ran the loop solely in sessions you start, and then nothing would run without you.
- A (R): a dedicated bot account opens each batch pull request. It waits for the approval of a listed approver other
  than its author on its head commit (today you or Demo, C-36), as C-37 already asks; the loop merges it once that approval,
  the required checks and the independent agent review hold, which C-37 must newly allow a bot account to do. No
  credential of yours sits in CI. A batch opens every
  ten rounds in focused mode, after each weekly round in maintenance mode, when the loop moves to maintenance and at
  the start of a release (C4, L63), so that is how often you approve. Unattended merging can be decided later, on the
  evidence of the first rounds.
- B: the bot account, and the constitution lets its batch merge on the required checks and a clean independent agent
  review, with no approval. Fully unattended. Code that no person read reaches the working branch, and the approval
  check's rule that a bot is never exempt (`docs/guide/kit.md`, section 9) must change.
- C: your own account from CI, as a session you direct works today (DEC-169). C-37's account rule does not change,
  though its sentence on sessions you direct, like C-39, must cover a scheduled start. Your credential
  then sits where agent-run code executes, and the loop's own acts on the code host cannot be told from yours; it is
  also an exception to the strategy's rule of a dedicated identity, to be recorded in CyberOS's rules file (A8.3).

**Q4 (U-52). Beside SDD, who does which of EVOLVE's human acts, and what proves it was that person?**
Review kept moving this point for seven rounds, which is the sign of a missing decision. Two of your batch-1 answers
meet in it: answer 6 puts EVOLVE's decisions into SDD's records, and the option you chose for answer 7 says approvals
count where the code host verifies them. And in CyberOS and in vietlott agents work under the approver's own account,
so the account alone proves nothing (the strategy's A10.1).
- A (R): by kind of act, each under SDD's own rule. An answer to the loop, and with it the release of a pause, is a
  decision row that names the project's designated approver and that the loop never writes. An approval of a pull
  request follows the project's merge rule and its list (in CyberOS a review approval by you or Demo, C-36). The kill
  switch and the stop instruction are any approver's whom the rules file names, guarded by where the kill switch sits.
  Ceilings and release authority are the owner's, in a form the strategy accepts for a shared account. You keep
  answering as you do today; an answer then rests on SDD's records and not on a signature.
- B: the strategy's rule for every act. One list in the rules file, and every answer, release and approval in a form
  the code host verifies as that person's (a commit signed with a key no agent can read, a review approval, or a reply
  on a channel agents cannot post to); SDD's records get a copy. The strongest proof of who acted. You sign or approve
  on the code host for every answer, and "into SDD's records" becomes a copy.

**Q5 (U-50). While a module is off, can its records still be read and exported?**
DEC-304 says off "hides its screens and stops its jobs and deletes no record". It does not say whether a person can
still read or export by address. It matters most for SDD, whose approvers have the complete project export (U-04 A).
- A (R): no. Every operation of the module is refused, reads and exports included, with one code that names the module
  and its state; the organization owner switches it on to read. Off is then one state that is simple to say and to
  test, and no screen-less path stays open. Approvers lose their complete project export (U-04 A; constitution C-06)
  for as long as SDD is off; the operator's backup still covers everything.
- B: yes. Screens are hidden and jobs and writes stop, as DEC-304 words it; a person who could read or export still
  can, by address. Nobody loses access to records. "Off" then leaves a working read path that no screen shows.

**Q6 (U-47). Who connects a repository to an installation, and who sees its EVOLVE screens?**
DEC-334 says the organization owner uses the two switches. It does not say who connects a repository or who may look.
The screens list open defects of a repository.
- A (R): the organization owner registers a repository in the application and removes its registration. The organization owner and the admitted people they name
  for that repository see its screens. Findings stay with people chosen for them; the organization owner keeps one
  more list.
- B: the organization owner registers; every admitted person sees every connected repository. Nothing to keep. Open defects of every
  repository are visible to the whole organization.
- C: the organization owner registers a repository under one SDD project, and that project's members see its screens. No new list.
  EVOLVE's screens then need SDD on and a project, which the rule that each module is standalone speaks against.

**Q7 (U-51). A connected repository's runner cannot reach the installation, so it cannot read the two switches. Does the loop go on?**
- A (R): no. It starts no new step and records why, until the installation answers or the repository is disconnected. A kill switch set in the application can then never fail silently. A connected loop depends on
  the installation being reachable, which "standalone" (DEC-304) and "the files work without CyberOS" (DEC-334
  answer 3) speak against; an idle loop harms nothing, and people can still fix by hand.
- B: yes. It goes on and records that the switches could not be read; the repository's own kill switch and stop
  instruction still work. EVOLVE stays independent of the installation. A kill switch set in the application does
  nothing for as long as the installation is unreachable.
- C: it goes on for a time the rules file sets (for example one day), then stops. Between the two; one more setting.

**Q8 (U-53). A stop set in the installation holds a connected repository's loop. Does it still hold after that repository's owner disconnects it?**
A repository is connected while two things hold: the organization owner has registered it, and its rules file names
the installation. The rules file is the repository owner's to change.
- A (R): no. Disconnecting takes the repository out of the installation, and the installation's kill switch and module
  switch no longer hold its loop; the repository's own kill switch and stop instruction do. It keeps each repository
  standalone (DEC-304), and it is the way out that Q7's option A needs. The organization owner's stop is then not the
  last word over a repository whose owner disagrees.
- B: yes. A change of the rules file that removes the installation is refused while one of its stops is in force, so
  only the organization owner ends that stop. Their stop is final. A repository then cannot leave an installation that
  is stopped or cannot be reached.

**Q9 (U-49). DEC-304 says every module is switchable in a repository. What does that mean for SDD's repository part, the kit, in the first release?**
DEC-334 answers the switch for the application and, through the stopped state, for EVOLVE in a repository. No row says
what switching the kit off means.
- A (R): nothing new in the first release. SDD is switched in the application; EVOLVE in a repository has the stop
  instruction and the kill switch; the kit gets no off switch. The kit's checks are a project's required gate, and a
  setting that turns a gate off needs its own design. DEC-304's sentence is then met for the kit only after the first
  release.
- B: a kit setting, changed by a reviewed pull request, that stops the kit's own scheduled job (the update check) and
  nothing else; the checks keep running. Small; "off" then means little.
- C: a kit setting that also makes the kit's checks pass without checking. A real off; it is also a way to switch a
  project's gate off by one line.

**Q10 (U-48). Which code host and which agent tool does the first release support?**
DEC-329 says "any repository"; the kit works on GitHub only; both pilots are on GitHub and use Claude Code; DEC-334
answer 9 keeps DEC-303's table, whose models are Claude's.
- A (R): GitHub with GitHub Actions, and Claude Code as the agent tool. The records, the schema and the screens need
  neither. The runner keeps the agent tool behind one boundary, so that another can be added without changing the
  loop, which is what the baseline asks of every module (its sections 6 and 8; constitution C-18 and C-20).
- B: also a second agent tool or a second code host in the first release. A wider claim on the first day. Each one is a
  second set of workflows and tests, and no pilot would exercise it.
