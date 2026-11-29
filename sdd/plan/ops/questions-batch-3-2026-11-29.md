---
id: OPS-QUESTIONS-BATCH-3
title: Questions for Stephen, batch 3 — what DEC-335's answers open before baseline v0.6 can be merged and accepted
date: 2026-11-29
status: drafted by the analyst; not asked yet. Answers are recorded as a decision row by an analyst session, not here
derives_from: DEC-333, DEC-335 (its open items evolve-second-pilot and evolve-hotfix-when-stopped); docs/product/baseline-v0.6-draft.md (inputs U-54 to U-58); the auto-evolve strategy 1.4.0 (STRATEGY.md at tag v1.4.0, cited by section and line as in the draft)
owner: Stephen Cheng (answers); Claude (analyst, questions and recommendations)
---

# Batch 3

Each question has options, the main trade-off and a recommendation (R). An answer of "as recommended" takes every R.
The questions are in order of consequence. Two are the open items DEC-335 opened (Q1, Q2); the other three follow from
its answers 1 B (Q3, Q5) and 9 C (Q4). None of the answers authorizes building, spending or a rule change by itself.
The draft is written for every recommendation, so "as recommended" changes no text of it.

Beside these, the draft asks Stephen to confirm nine proposals at acceptance (its §9, point 2): the eight of batch 2
and proposal 33 (the kit's off setting is not used in CyberOS).

**Q1 (U-54, `evolve-second-pilot`). With vietlott out, is there a second pilot, and what must it show?**
DEC-329 asks for "a second pilot"; DEC-335 answer 2 took vietlott out and said nothing of a replacement. CyberOS is the
only pilot left, and it runs EVOLVE beside SDD, so no real agent would run EVOLVE standing alone (the draft's D-056,
"Alone" column) before the release, and the jobs CyberOS does not run (Q5) would be proven only on fixtures.
- A: no second pilot. CyberOS is the only one; everything else is proven on fixtures with a scripted agent. Fastest
  and cheapest; DEC-329's second pilot is dropped.
- B (R): a pilot repository made for it under the organization: a small library with tests and no SDD, released by a
  tag and a release entry, nothing deployed. Installed by the pinned line, it runs setup, bootstrap and rounds until
  one batch is merged, every scheduled job of answer 1 B at least once, and one release with release authority on.
  Real proof of the alone path and of the jobs beyond the round, at small spend and with no product at risk; one more
  repository to create and keep, and less realistic than a real project.
- C: an existing repository Stephen names, with what it must show named with it. Most realistic; its own defects,
  deploys and people then sit on the path to the release.

**Q2 (U-55, `evolve-hotfix-when-stopped`). Do a hotfix and pulling a bad release still run when the loop is stopped?**
Answer 1 B brings hotfixes (A4.4) and pulling a release (A4.8) into the first release. The strategy lets a pending,
confirmed one run even with its kill switch set (C3, L44). DEC-334 answer 4 calls the kill switch an immediate stop
and says off starts no job. In every option, where release authority is off the loop only prepares them and a person
acts; in CyberOS it is always off.
- A (R): no. Nothing runs when stopped (module off, the kill switch, the stop instruction); what was pending is in the
  private place and the last digest, and a person ships the fix or rolls back by hand. One meaning of "stopped"
  everywhere; a bad release stays out until a person acts.
- B: the strategy's rule: a confirmed, pending hotfix or release pull still runs under any stop. Fastest repair; a stop,
  the kill switch included, no longer stops everything.
- C: they run under the stop instruction and module off, never under the kill switch. Safety work goes on in an
  ordinary stop; two kinds of stop to explain and to test.

**Q3 (U-56). Beside SDD, do feature lanes and the fitness loop run?**
The strategy builds features from a plan the maintainer approved (C5, L67; A3.7) and tunes scores in fitness lanes
(A6). Beside SDD, work is approved at Gate 1 and built by implementer sessions, and DEC-302 lets the loop fix defects
and propose, nothing more.
- A (R): no. Beside SDD the loop fixes defects and proposes; features and fitness changes are SDD tasks built after
  Gate 1. They still run where EVOLVE stands alone. SDD's lifecycle is unchanged; in CyberOS these two parts are proven
  only on fixtures or in the second pilot (Q1).
- B: yes, for work an approved Gate 1 package names: a decision row hands a task to the loop, its lanes build it, and
  its batch is accepted at Gate 2 like any delivery. The loop becomes an implementer, which the constitution revision
  must allow, and each such task needs its handing row.
- C: yes, from the strategy's roadmap file approved by an approver. Simplest for the loop; a second way to approve
  work beside Gate 1.

**Q4 (U-57). Who may turn the kit off in a repository?**
Answer 9 C gives the kit a setting under which its required checks pass without checking (the draft's D-064). The
setting is read from the base branch, so the pull request that turns it off is judged with the kit on; today such a
pull request passes `review-evidence` like any other, with no approval when its author is exempt
(`docs/guide/kit.md` section 9).
- A (R): a pull request that turns the kit off is never exempt from approval: it needs an approval by an account in
  `review.approvers` other than its author on its head commit. Every off has a second person; `review-evidence` gains
  one rule.
- B: as any change of `sdd/sdd.toml`: the review rule as it stands, exempt authors included. Nothing new; where the
  owner is exempt, one person switches the gate off alone.
- C: only the designated approver (`roles.approver`), which needs the kit to learn that person's login. Narrowest; a
  new value to keep, and the kit has no such mapping today.

**Q5 (U-58). Which of the jobs beyond the round does CyberOS's own loop run?**
Answer 1 B makes the tooling run fuzzing and the corpus run, triage of issues and outside pull requests, the weekly
check of dependencies and upstream formats and the bench. Fuzzing, the corpus run, triage and the dependency check read
outside input, so a project that runs them keeps the loop's state on a state branch that only their wrapper may push
to (A7.4, L379; A7.5, L383); in CyberOS that is a ruleset change Stephen makes. CyberOS has no bench, few outside
issues, and Dependabot already opens its update pull requests. Hotfixes and release pulls are only prepared here,
since release authority is off.
- A: every job that applies, with the state branch and its ruleset. Full proof in CyberOS; one more setting and more
  scheduled spending.
- B (R): every job that reads no outside input, plus hotfixes and release pulls prepared only. No state branch and no
  ruleset change; the outside-input jobs are proven on fixtures and in the second pilot (Q1 B).
- C: none: CyberOS runs the round only. Least to adopt; CyberOS then proves only the round.
