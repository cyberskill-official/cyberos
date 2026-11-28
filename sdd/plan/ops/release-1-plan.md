---
id: OPS-RELEASE-1-PLAN
title: Plan to the first release (two complete modules, SDD and EVOLVE) — a living annex
date: 2026-11-29 (updated by each analyst session that changes the plan; the records govern where they differ)
status: working plan of the analyst; it authorizes nothing by itself
derives_from: DEC-329 (scope), DEC-330 (direction after it), DEC-331 (SDD is Spec-Driven Delivery), DEC-332 (speed and continuation), DEC-328 (how agents work), DEC-327, DEC-305, DEC-303
owner: Stephen Cheng (decisions, gates, pushes, tags); Claude (analyst, plan)
---

# Plan to the first release

A session that arrives with `start` reads `python3 sdd/tools/status.py`, `sdd/records/standing.md` and the last `next:`, then
this file for the order of work. Everything here is derived from the records; where a row says otherwise, the row is right
and this file is corrected.

## 1. What the first release is

Two complete modules (DEC-329): **SDD** with its five packages of revisions v0.22 and v0.23 accepted at Gate 2, and
**EVOLVE** with its repository part (a signed, versioned package installed by one pinned line; tooling that runs the loop;
adoption in CyberOS by a constitution revision; a second pilot) and its application part (EVOLVE screens and a switch for
each module: the module core of DEC-304). The release takes the name of the month its first candidate is built (DEC-305);
the analyst's estimate is February or March 2027.

## 2. Tracks, run in parallel

| Track | What | State on 2026-11-29 | Next step | Waits on |
|---|---|---|---|---|
| A. SDD Gate 2s | Delivery manifest, independent delivery review (it also reads the guides, DEC-327), Stephen's verdict, per package | SDD-VER-01: manifest 1 reviewed, one blocking finding (the shell part); its fixes merged in PR #602 (ec2f1fea5), manifest 2 not written yet. SDD-KEYS-01, SDD-TEAM-01: built, on the guarded database at 0138 with the remote suite passed, the end-to-end set 41 of 41; no manifest yet. SDD-DAY-01: the same, and its people walk is not done. SDD-APPS-01: tasks 1 to 3 in progress, 4 to 8 not started | At the final commit ec2f1fea5 or later: the whole end-to-end set run once there and stored, its CI report archived, manifests for VER (2), KEYS and TEAM, three delivery reviews in parallel, then the three Gate 2 questions | Stephen: verdicts; the people of T-DAY01-11; Apple account, devices, TestFlight for SDD-APPS-01 |
| B. EVOLVE and the module core | Baseline v0.6, revision with a constitution revision, Gate 1, build, Gate 2 | Decided in scope only (DEC-329). EVOLVE is a written plan (auto-evolve strategy 1.4.0): no installer, no runner, no full round ever run. Digest: `sdd/plan/ops/evolve-digest-2026-11-29.md` | Batch 1 is answered (DEC-334). A separate analyst session drafts baseline v0.6 on branch `claude/baseline-v06-draft-96718f` (18 decision rows, 25 criteria, a batch 2 of five questions, under independent review); then Stephen's answers to batch 2 and his acceptance; in parallel one full round run by hand (`evolve-first-round`) | Stephen: the answers; acceptance; adoption of the constitution revision; Gate 1 |
| C. Outside work | Things only Stephen or third parties can do | Not started as far as the records show | Start now, they have the longest waits | Apple Developer organization account; the lawyer on the licence drafts and on personal data (BRAIN, later); naming the walkers; pilot and main database pushes; `pre-1-0-updates` |
| D. Candidate and release | Freeze, EVOLVE's loop on the candidate until its stop rule, records tidy (DEC-307), release run, tag by Stephen | Not started | After tracks A and B are accepted | Stephen: tags, release environment |

## 3. Order inside track B (after the baseline is accepted)

1. Revision (spec, plan, ADRs, tasks) and the constitution revision: a session kind for the loop, spending ceilings, the
   kill switch, how a defect fix is accepted (`evolve-adoption`), C-02's wording (`sdd-name-delivery`). Independent review,
   then Gate 1.
2. Build packages in parallel sessions, each in its own worktree, on Opus at medium (DEC-303), security-sensitive parts at
   high: the module core and switch; the EVOLVE package and installer (the kit's mechanism is the model); the loop's runner
   and its machine-readable records; the EVOLVE screens; adoption in this repository. Work-package ids take a prefix of their
   own for EVOLVE (proposed `EVO-`).
3. The loop runs on CyberOS until its stop rule; a second pilot in another repository.
4. Gate 2 for each package, then track D.

## 4. Questions for baseline v0.6, most consequential first

Asked as batch 1 (`sdd/plan/ops/questions-batch-1-2026-11-29.md`) and answered as recommended (DEC-334); kept here as the list of what the baseline must state.

1. What runs the loop and where: agent sessions started by hand, scheduled jobs in CI, or a runner CyberOS provides.
2. What the package holds and how it is distributed: the kit's mechanism (signed artifact, pinned line, update pull request)
   or the strategy's committed, pinned copy.
3. The machine-readable record of rounds, findings, costs and state that the screens read.
4. What switching a module off means beside the strategy's paused and stopped states.
5. Spending ceilings: the unit, where they are set, who raises them; where secrets live.
6. With SDD present, how far SDD's records, gates and C-37 replace the strategy's own files and approvals.
7. Whether an answer given in the application counts as an approver's answer.
8. Release authority: in CyberOS the loop never tags (DEC-302); how the strategy's fix, feature and breaking levels map to
   YEAR.MONTH.BUILD.
9. Models: DEC-303's table against the strategy's rotation between two models.
10. Where the package's source of truth lives (the strategy's repository or this one).

## 5. Rules of speed (DEC-332, DEC-328)

- Work that does not need Stephen never waits for him; what needs him is asked as early as it is known.
- Independent pieces run in parallel sessions or helpers; one merge slot, numbers taken at the merge, one heavy run at a
  time on a machine (DEC-328).
- Fewer, larger pull requests: analyst records, read-backs and review lows ride with the next pull request that must merge
  anyway; a records-only pull request goes up only when a record that never changes must land first (a delivery manifest, a
  gate package) or a session ends with nothing else to carry them (DEC-182).
- A package is offered to Gate 2 only on full sets at one final commit: the unit suite, the whole end-to-end set in one
  run, the remote suite where it has migrations.
- Every session ends with its `session:end` row and everything pushed, so that `start` on another machine, session or agent
  continues from the records alone (DEC-167, DEC-177).

## 6. What a session on another machine needs that the repository cannot hold

- A GitHub token for `gh` with access to this repository (read per command from the machine's keychain or secret store; never printed,
  never written to a file).
- Commit signing set up for the clone (the organization's `commit-identity` check refuses unsigned commits).
- `STAGING_DATABASE_URL` in `app/.env.local` only where a guarded read-only check or Stephen's own push is run; agents never
  push to a database.
- The auto-evolve strategy's repository (zintaen/auto-evolve-strategy) when working on track B.
- Other sessions' worktrees do not travel: anything not pushed is lost to another machine, which is why every session
  pushes before it stops.
