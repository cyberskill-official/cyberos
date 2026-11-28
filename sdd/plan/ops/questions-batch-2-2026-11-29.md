---
id: OPS-QUESTIONS-BATCH-2
title: Questions for Stephen, batch 2 — what baseline v0.6 still needs before it can be merged and accepted
date: 2026-11-29
status: drafted by the analyst session that wrote the baseline draft; not asked yet. Answers are recorded as a decision row by the coordinating session, not here
derives_from: DEC-329, DEC-333, DEC-334; docs/product/baseline-v0.6-draft.md (inputs U-44 to U-48); the auto-evolve strategy 1.4.0 (STRATEGY.md at tag v1.4.0, cited by section and line as in the draft)
owner: Stephen Cheng (answers); Claude (analyst, questions and recommendations)
---

# Batch 2

Each question has options, the main trade-off and a recommendation (R). An answer of "as recommended" takes every R.
The questions are in order of consequence. They are the points where DEC-329 to DEC-334 and the strategy are silent and
the choice changes what a person can do. None of the answers authorizes building, spending or a rule change by itself.

Beside these, the draft asks Stephen to confirm five proposals at acceptance (its §9, point 2). They are not questions
of this batch: each has one reading that the records already lean to, and accepting the merged text confirms them.

**Q1 (U-44). Which parts of the strategy does the first release's tooling run?**
DEC-329 names "the loop of audit, verification, fix, review and merge with its stop rule, kill switch, spending ceilings
and circuit breakers". The strategy describes more: feature lanes (A3.7), a fitness loop (A6), fuzzing and corpus runs
(A5), triage of issues and outside pull requests (A5), hotfixes and pulling a bad release (A4.4, A4.8).
- A (R): the round and what guards it. Setup with bootstrap; rounds in focused and maintenance mode; batch pull
  requests, with the test-erosion check on each batch (A9.2); the weekly digest; guardrails; circuit breakers; ceilings;
  the kill switch; preparing a release. Where a project turns release authority on, the tooling tags the prepared
  release and creates its entry on the code host, and nothing more. The other parts stay in the plan's text, and the
  package marks each "not provided in this release", as the strategy allows for missing tooling (A11.3). Smallest build
  that is the loop DEC-329 names. Findings then come only from audits and from what people write to the inbox, and
  nothing reacts to a new issue by itself.
- B: everything the strategy describes. Complete as written. About twice the tooling and its tests, more scheduled jobs
  that spend, and a later release.
- C: A plus triage of issues. One more source of findings; one more job that reads text from outside, which is the
  part that needs the most care (A9.5).

If the answer brings hotfixes or pulling a release into the first release (B), one more question follows: whether those
two still run when the module is off or the kill switch is set. The strategy allows them in its stopped state (C3,
L44); DEC-334 answer 4 says off starts no scheduled job and calls the kill switch an immediate stop. Under A the
question does not arise, because the tooling does neither.

**Q2 (U-45). What must the two pilots show before the release?**
No full round has run anywhere. Vietlott has the plan 1.3.0 committed and its setup pull request merged (2026-11-27);
it has no integration branch, no lease and no scheduler, and its bootstrap has not started (its `.evolve/handoff.md`
on `origin/main` at `9f84d16`, as the clone on this machine last fetched it).
- A (R): CyberOS: the tooling runs rounds on the release candidate until the stop rule (two clean audits in a row, each
  with fewer than 5 low findings). Vietlott: installed by the pinned line in place of its committed copy, setup and
  bootstrap complete, one full round closed and its batch merged. Rounds a person runs by hand count for neither. It
  proves the whole loop once in a second repository without making the release wait for that repository to be clean.
- B: both repositories reach the stop rule. The strongest proof. The release then waits on vietlott's own defects and
  on its bootstrap, which has not started.
- C: CyberOS to the stop rule; vietlott installed and set up only. The fastest. "Any repository" is then proven by an
  install and not by a round.

**Q3 (U-46). In CyberOS, under which account does the loop work from CI, and who merges its batches?**
C-37 says work reaches the working branch only through pull requests opened under your account, and that anyone else's
pull request needs an approval by a listed approver. The strategy asks for a separate bot identity wherever the host
allows it (A9.17, A10.1) and waits for any human approval the host requires (A8.2). The constitution revision needs
this answer; it is asked now because that revision is the next thing track B waits on (DEC-332).
- A (R): a dedicated bot account for the loop. Each batch pull request waits for your approval on its head commit, as
  C-37 already asks of every author other than you; the independent agent review and its rule stay. No credential of
  yours sits in CI. You approve one batch per ten rounds in focused mode and one a week in maintenance mode (C4, L63).
  Unattended merging can be decided later, on the evidence of the first rounds.
- B: the bot account, and the constitution lets its batch merge on the required checks and a clean independent agent
  review, with no approval. Fully unattended. Code that no person read reaches the working branch, and the approval
  check's rule that a bot is never exempt (`docs/guide/kit.md`, section 9) must change.
- C: your own account from CI, as a session you direct works today (DEC-169). No rule changes. Your credential then
  sits where agent-run code executes, which the strategy limits for good reason (A10.1).

**Q4 (U-47). Who connects a repository to an installation, and who sees its EVOLVE screens?**
DEC-334 says the organization owner uses the two switches. It does not say who connects a repository or who may look.
The screens list open defects of a repository.
- A (R): the organization owner connects and disconnects. The owner and the admitted people the owner names for that
  repository see its screens. Findings stay with people chosen for them; the owner keeps one more list.
- B: the owner connects; every admitted person sees every connected repository. Nothing to keep. Open defects of every
  repository are visible to the whole organization.

**Q5 (U-48). Which code host and which agent tool does the first release support?**
DEC-329 says "any repository"; the kit works on GitHub only; both pilots are on GitHub and use Claude Code; DEC-334
answer 9 keeps DEC-303's table, whose models are Claude's.
- A (R): GitHub with GitHub Actions, and Claude Code as the agent tool. The records, the schema and the screens need
  neither. The runner keeps the agent tool behind one boundary, so that another can be added without changing the
  loop, which is what the baseline's agent independence asks of a module (C-18, C-20).
- B: also a second agent tool or a second code host in the first release. A wider claim on the first day. Each one is a
  second set of workflows and tests, and no pilot would exercise it.
