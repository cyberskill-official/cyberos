---
id: OPS-QUESTIONS-BATCH-3
title: Questions for Stephen, batch 3 — what DEC-335's answers open before baseline v0.6 can be merged and accepted
date: 2026-11-29
status: answered by DEC-340 (2026-11-29): Q1 vietlott as the second pilot, with follow-up A; Q2 A, Q3 A, Q4 B, Q5 A. The answers are recorded in that decision row, not here
derives_from: DEC-333, DEC-335 (its open items evolve-second-pilot and evolve-hotfix-when-stopped); docs/product/baseline-v0.6-draft.md (inputs U-54 to U-58); the auto-evolve strategy 1.4.0 (STRATEGY.md at tag v1.4.0, cited by section and line as in the draft)
owner: Stephen Cheng (answers); Claude (analyst, questions and recommendations)
---

# Batch 3

Each question has options, the main trade-off and a recommendation (R). An answer of "as recommended" takes every R.
The questions are in order of consequence. Two are the open items DEC-335 opened (Q1, Q2); the other three follow from
its answers 1 B (Q3, Q5) and 9 C (Q4). None of the answers authorizes building, spending or a rule change by itself.
The draft is written for every recommendation, so "as recommended" only removes the "open" markers; the draft's §9,
point 1, lists what another answer rewrites.

Beside these, the draft asks Stephen to confirm fourteen proposals at acceptance (its §9, point 2): the eight of batch
2 and proposals 24 (naming the installation, and release authority for a project standing alone), 26, 33, 34, 35 and 36.

**Q1 (U-54, `evolve-second-pilot`). With vietlott out, is there a second pilot, and what must it show?**
DEC-329 asks for "a second pilot"; DEC-335 answer 2 took vietlott out and said nothing of a replacement. CyberOS is the
only pilot left, and it runs EVOLVE beside SDD, so no real agent would run EVOLVE standing alone (the draft's D-056,
"Alone" column) before the release, and the jobs CyberOS does not run (Q5) would be proven only on fixtures.
- A: no second pilot. CyberOS is the only one; everything else is proven on fixtures with a scripted agent. Fastest
  and cheapest; DEC-329's second pilot is dropped.
- B (R): a pilot repository made for it under the organization: a small library with tests and no SDD, released by a
  tag and a release entry, nothing deployed. Installed by the pinned line, it runs at least what the draft's AC-EVO-19
  names: setup with its one-off triage, bootstrap, rounds until a clean audit and one fix batch are merged, a feature lane, nightly fuzzing
  and the corpus run, triage of a planted issue and of an outside pull request, the weekly dependency and upstream
  check, the bench, the digest, and one release with release authority on. Real proof of the alone path and of most
  jobs beyond the round, at small spend and with no product at risk; maintenance mode, the fitness loop, hotfixes and
  release pulls are still proven on fixtures only; one more repository to create and keep, its inputs (ceilings, key,
  secrets, its release) Stephen's, and less realistic than a real project.
- C: an existing repository Stephen names, with what it must show named with it. Most realistic; its own defects,
  deploys and people then sit on the path to the release.

**Q2 (U-55, `evolve-hotfix-when-stopped`). Do a hotfix and pulling a bad release still run when the loop is stopped?**
Answer 1 B brings hotfixes (A4.4) and pulling a release (A4.8) into the first release. The strategy's stopped state
runs only those two (C9, L107), a pending one even with the kill switch set (C3, L44). DEC-334 answer 4 calls module
off "the strategy's stopped state", which reads as keeping them; DEC-304 and the same answer also say off stops the
module's jobs and call the kill switch an immediate stop, which reads as stopping them. In every option, where release authority is off the loop only prepares them and a person
acts; in CyberOS it is always off.
- A (R): no. Nothing runs when stopped (module off, the kill switch, the stop instruction); what was pending is in the
  private place and in the state record the job sent as its last act, and a person ships the fix or rolls back by
  hand. One meaning of "stopped" everywhere; it departs from the first reading of answer 4; a bad release stays
  published until a person pulls it.
- B: the strategy's rule: a confirmed, pending hotfix or release pull still runs under any stop. Fastest repair; a stop,
  the kill switch included, no longer stops everything; it reverses DEC-304's "stops its jobs" and DEC-334 answer 4 for
  these two kinds of work, so it needs a decision row.
- C: they run under the stop instruction and module off, never under the kill switch. Safety work goes on in an
  ordinary stop; two kinds of stop to explain and to test; it reverses the same sentences for those two stops, so it
  needs a decision row.

**Q3 (U-56). Beside SDD, do feature lanes and the fitness loop run?**
The strategy builds features from a plan the maintainer approved (C5, L67; A3.7) and tunes scores in fitness lanes
(A6). Beside SDD, work is approved at Gate 1 and built by implementer sessions, and DEC-302 lets the loop fix defects
and propose (read as the loop's whole remit beside SDD).
- A (R): no. Beside SDD the loop fixes defects and proposes; features and fitness changes are SDD tasks built after
  Gate 1. They still run where EVOLVE stands alone. SDD's lifecycle is unchanged; feature lanes are proven in the pilot
  of Q1 B, the fitness loop on fixtures only.
- B: yes, for work an approved Gate 1 package names: a decision row hands a task to the loop, its lanes build it, and
  its batch is accepted at Gate 2 like any delivery. The loop becomes an implementer, which the constitution revision
  must allow (C-04, C-35), each such task needs its handing row, and
  it goes beyond the sentence of DEC-302 and DEC-334 answer 6 that beside SDD a defect may be fixed and a wrong specification becomes a proposal (read as the loop's whole remit beside SDD).
- C: yes, from the strategy's roadmap file approved by an approver. Simplest for the loop; a second way to approve
  work beside Gate 1, and it goes beyond that same sentence.

**Q4 (U-57). Who may turn the kit off in a repository?**
Answer 9 C gives the kit a setting under which its required checks pass without checking (the draft's D-064). The
setting is read from the base branch, so the pull request that turns it off is judged with the kit on; today such a
pull request passes `review-evidence` like any other, with no approval when its author is exempt
(`docs/guide/kit.md` section 9). In every option the draft keeps the review rule while the kit is off, with no author
exempt, for every change of `sdd/sdd.toml` except the off setting alone and for `sdd/kit.py` and the kit's workflow
files (its proposal 35).
- A (R): a pull request that turns the kit off is never exempt from approval: it needs an approval by an account in
  `review.approvers` other than its author on its head commit (with the list empty, any account other than its
  author). Every off has a second person; `review-evidence` gains one rule; a one-person project cannot turn the kit
  off without a second account.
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
- A: every scheduled job of A10.11 (L516) that applies: the hourly watcher and its rounds, the weekly audit and
  monthly mutation testing in maintenance mode, the weekly digest, nightly fuzzing (or property-based tests) and the
  corpus run, triage of issues and outside pull requests, the weekly dependency and upstream check, the bench if one
  is named, red CI on the main branch; hotfixes and release pulls prepared only. With the state branch and its
  ruleset. Full proof in CyberOS; one more setting and more scheduled spending.
- B (R): the hourly watcher and its rounds, the weekly maintenance audit, the check for red CI on the main branch, the weekly digest, monthly
  mutation testing, and hotfixes and release pulls prepared when confirmed; no fuzzing, corpus run, triage or
  dependency check. No state branch and no ruleset change; the outside-input jobs are proven on fixtures and in the
  pilot of Q1 B.
- C: the round and what guards it only, the digest and monthly mutation testing included, with no hotfix or release
  pull prepared. Least to adopt; CyberOS then proves only what answer 1 A would have built.
