Agent review — not a human review, not an approval

Review round 2 (rule A, DEC-122) of PR #617: head `fae3eb1aae5b1651f6ab257f984406866d8151c9`, round 1 head `9df56fc2b`. The commits under review are `0da2851f4` (app) and `fae3eb1aa` (records).

This round was read only. Nothing in the repository was changed, committed or recorded. The work ran in a detached worktree at `<scratchpad>/wtr2`. The one-line mutation of 0142 made there was reverted with `git checkout`, and `git status` was clean afterwards.

`<scratchpad>` = `/private/tmp/claude-503/-Users-anhtrinh-Projects-cyberos/3174ac69-0bb1-4f35-a910-aa6b5ee36820/scratchpad`

## What I ran

- I read `git diff 9df56fc2b..fae3eb1aa`: 0142, the snapshot, team-fixtures, team_full_proof_views, team_proof_rule, progress.md and the stored round 1 report.
- I checked the decision behind `team_proof_rule.test.ts:52` against REQ-J05-08 (spec.md:131), AC-61 (spec.md:395), AC-TEAM-03 (spec.md:464), REQ-TEAM-04 (spec.md:637), ADR-013 point 3 (line 24), plan §6 row 61, the 0130 header, and the first state audit's M-1 (`state-audit-2026-11-28.md:20-26`).
- Vitest on PGlite at fae3eb1aa:
  - 28 files, 260 passed, 1 skipped. They are every file that uses `teamFixtures` (19), plus complete_queues, privileges, db/resume_view, ui/delivery_proof, ui/home_queues, logical_export, gate2, audit4_evidence_reviewer, team_declaration, team_wording_db and ui/team_wording.
- Flake:
  - `team_full_proof_views` together with `ui/team_review_condition`, run 20 times: 20 of 20 passed, 18 tests each run.
  - Round 1's probe (`<scratchpad>/pr617-probes/zz_flake_probe.test.ts`) at this head, 600 iterations of the "designated again" scenario through the fixture's `designate`: 0 ties, B offered 0 times. Round 1 without the wait gave 10 of 600.
- Mutation: replacing `p_actor is distinct from v_creator` in 0142 with `true` makes two tests fail: the new mixed test in team_full_proof_views and team_proof_rule's mixed test. So the creator check is load-bearing and tested.
- `npm run schema:check`: current, 142 migrations, sha256 1b2ba792…14ba4.
- `sdd_docs.py --check`: exit 0.
- `status.py --check`: 0 failures. The 785 warnings are pre-existing, the same count as round 1.
- `shasum -a 256` of 0142, of the stored round 1 report, and of my round 1 file.

## Round 1 findings

| Finding | State at fae3eb1aa | Evidence |
|---|---|---|
| M-1 (creator offered on a full package's row on the mixed path) | Fixed | 0142:29-30 (the `select … created_by` and `return p_actor is distinct from v_creator`) now begins the full-separation return with `p_actor is distinct from v_creator`, and the header at :8-16 says so. The new test (team_full_proof_views:185-209 (test block 185 to 209)) asserts `[false, false]` on vFull's row and `[true, true]` on vTwo's row, and that the home item links vTwo's delivery. Both fail without the check (mutation above). |
| L-1 (millisecond ties in PGlite) | Fixed, at the shared fixture | `team-fixtures.ts:61-66` waits 2 ms before every designation. That covers team_full_proof_views:43/92 and team_review_condition:89-90. The probe at this head shows 0 of 600 ties. |
| L-2 (mixed path untested) | Fixed | The same test's last line asserts, after D's proof, `[false, false, []]` (team_full_proof_views:208). |

## Does the creator check remove an offer that could count?

No. The check sits only in the full-separation branch of `proof_offered`, which is reached in two ways:

- **When `proof_write_rule`'s case is `full`:** the creator is already refused there (snapshot:6772), so the check changes nothing. This covers a one- or two-person package whose run is also named by the latest undecided version of a full package. Its creator was refused by the write rule before 0142 as well.
- **When the rule's case is lower and the version's package is `full`:** a proof by the run's creator never counts for that version, because `generation_proof_assessor_ok` refuses the creator in full separation (snapshot:5140ff). So nothing awaitable is lost.
  - On this path the rule is lower only because a latest undecided version of a lower-case package names the run. That package's row keeps the creator's offer, since the branch returns `true` before the check. The home item comes from that row (team_proof_rule:53 `[true, false]`; team_full_proof_views:203-205).

A creator's proof in a one- or two-person package is untouched: such a row takes the early `return true` whenever the rule is not `full`.

A package that rises in case:
- Its `team_case` can only go up while the setting stays off. Former members, contributions and declarations all keep counting.
- Once it is `full`, its versions can never count a proof by the creator, including one recorded earlier under two people (ADR-013 point 3, the creator check at Gate 2). Removing the offer from its rows therefore loses nothing.
- The only way a case falls is turning the full-separation setting off. The package then leaves the full branch altogether.

## The reversal at team_proof_rule.test.ts:52: do I agree?

Yes. The texts do not all point one way, though, and the record should say which reading was taken.

- **For the change:**
  - REQ-J05-08 (spec.md:131) and AC-61 (spec.md:395) say "the creator's exclusion [is] the full-separation case". ADR-013 point 3 says "`can_prove` already excludes the creator" and "the views offer the control only to the current evidence reviewer".
  - DEC-335 answer 12, as restated in REQ-TEAM-04 and AC-TEAM-03, keys the offer to "that version has no proof that counts". On a full package's version the creator can never supply that proof.
  - The control is drawn per version row, and the row belongs to a full package.
- **Against the change:** REQ-TEAM-04 (spec.md:637) says "The queues of REQ-J01-05 and the proof control of REQ-J05-08 follow the same case". Read with the sentence before it, that is the write-time case: on the mixed path, the current members' case. Under the two-person case the evidence reviewer records "also when they … created the run". This is the reading 0130 implemented ("screens follow the guard's case"), and the first audit's M-1 asked for it as a remedy to divergent derivations (DEC-248 clause 2). It was not asked for as an approved-text requirement.
- **Why the change still holds:**
  - The reading the parent session took (the offer follows the version's own package case, with the write-time case as the outer bound through the refusal check) is not new in round 2. Round 1's 0142, the audit's own M-1 fix, already applies the full rules to a full package's row while the write-time case is two. The creator check only completes that reading.
  - The other reading would offer a control whose proof cannot count for the row it sits on, which is the dead end answer 12 removes.
  - AC-TEAM-03 and DEC-248 clause 3 still hold: the screens offer a subset of what `record_proof` allows.
- See L-1 for what the record lacks.

## High

None.

## Medium

None.

## Low

### L-1 — The deviation names only row 61, not the REQ-TEAM-04 sentence it reads against

- **Place:** `sdd/records/progress.md` PRG-2518 (line 1136): "deviations: team_proof_rule.test.ts:52 now [false, false], reverses 0130's screens-follow-the-guard on the mixed path's full row (row 61)".
- **What is wrong:**
  - REQ-TEAM-04's "The queues … and the proof control … follow the same case" (spec.md:637) supports the opposite outcome on the mixed path, as set out above.
  - 0142 as a whole, not only its creator check, takes the per-version-package reading.
  - Stephen sees the deviation at Gate 2 without the sentence it departs from.
- **Smallest fix:** in the row that closes this round, state the reading taken. For example: "proof control on a version row follows that version's package case, the write-time case bounding it through proof_write_rule's refusal; REQ-TEAM-04 'follow the same case' read so (0142)". Optionally open a spec-debt pending item so the next revision makes that sentence say it.

### L-2 — team_proof_rule's test title still says the opposite of what it now asserts

- **Place:** `app/tests/team_proof_rule.test.ts:31`, "…: the screens follow the guard's case, the current members'".
- **What is wrong:** the full package's row now does not follow the guard's case for the creator (line 52 `[false, false]` while `rule(run, B)` allows B).
- **Fix:** retitle, for example "…: the guard follows the current members' case; the full package's row offers its run's creator nothing (row 61, 0142)".

### L-3 — PRG-2517 says PRG-2514 carried 0142's old hash; it did not

- **Place:** `sdd/records/progress.md` PRG-2517 (line 1135): "its sha256 in PRG-2512 and PRG-2514 (06b1d520)".
- **Evidence:** `grep 06b1d520 sdd/records/progress.md` matches only PRG-2512 (line 1130) and PRG-2517 itself.
- **Fix:** in the next row, note that the correction applies to PRG-2512 only.

## Records

- **PRG-2516:** sha256 `664dabc4…d725` = `sdd/records/evidence/team/pr617-review-9df56fc2b-2026-11-30.md` = my round 1 file, stored unchanged. Its counts (1 medium, 2 low) match.
- **PRG-2517:** the new 0142 hash `f2f39da4…c543` matches the file. `pending:mig-0142-push` is restated with it. Apart from L-3, this is consistent.
- **PRG-2518:** its file list matches `git show --stat 0da2851f4`. See L-1.
- **PRG-2519:** binds `0da2851f4`, an ancestor of fae3eb1aa. "The mixed test fails without the creator check" is confirmed by the mutation, and team_proof_rule fails too.
- **PRG-2520:** the cause it records matches round 1's L-1. `resolves:team-proof-views-flake` is supported (20 of 20 runs, 0 of 600 probe ties).
- **PRG-2521:** consistent with the branch.

## DEC-248, clause by clause, on 9df56fc2b..fae3eb1aa

| Clause | Verdict | Why |
|---|---|---|
| 1 Declared once | Met | No new state, code or enum. |
| 2 One function per derived state | Met | `proof_offered` is still the only decider of "offered", called by `delivery_view` and resume_view's `nd`. The full row's creator rule is now read from the version's package case in the same function, which closes round 1's gap. `proof_write_rule` (write allowed), `generation_proof_assessor_ok` (counts) and `proof_offered` (offered) each check the creator, but they are three different derived states, each with one function. |
| 3 Same guard; checked again where used | Met | The added conjunct only narrows. The refusal check is unchanged and first, so the screens remain a subset of `record_proof`. |
| 4 Read back; refusals name a code | Met | No new refusal or screen state. |
| 5 Shared action hook | Not touched | No client change. The fixture change is test-only. |

Open finding of medium or higher at fae3eb1aa: no
