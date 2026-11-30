Agent review — not a human review, not an approval

State audit of SDD-TEAM-01, run again for T-TEAM01-08 (sdd/tasks/tasks.md §31, phase close: "T-TEAM01-08's file check and audit run again on the package's new last commit"). Commit audited: `15cfe9fd50df5d9d6bbdd8523e73c1106419838c` (origin/impl/first-wave). Read only: nothing in the repository was changed, committed or recorded. The work ran in a detached worktree under the scratchpad.

Subject: the gate, assessment, proof and removal functions, with their current bodies taken from `app/supabase/schema.snapshot.sql` at 15cfe9fd5, measured against the five clauses of DEC-248 (AGENTS.md, "State rule"). The audit concentrates on what changed since the first audit (`sdd/records/evidence/team/state-audit-2026-11-28.md`, head 992e423ba), which is migrations 0132 to 0141 (0132, 0133, 0139, 0140 and 0141 touch team functions; 0135 adds locks to add_member, appoint_approver and designate_evidence_reviewer).

These are not repeated here: the five review rounds of 0140/0141 (`sdd/records/evidence/team/t-team01-11-12-reviews-2026-11-29/round-1..5`), round 5's L-3 (`pending:counted-proof-decided`), round 5's L-1 narrowing, and the first audit's findings (M-1 to M-3 and L-2 fixed in 0130, H-1 answered by 0131). The first audit's L-1 is still open; see clause 4.

## What I ran

- `git worktree add --detach <scratchpad>/wt 15cfe9fd5` and `git rev-parse origin/impl/first-wave`, which gives 15cfe9fd5.
- I read the current bodies in the snapshot of: `proof_offered`, `proof_write_rule`, `record_proof`, `counted_proof`, `generated_scope_proof`, `generation_proof_assessor_ok`, `run_reviewer_proof`, `delivery_view`, `resume_view`, `record_assessment`, `assessment_refusal`, `acceptance_blockers_unscoped`, `review_condition_met`, `team_case`, `team_case_of`, `project_team_case`, `team_actor_allowed`, `remove_member`, `remove_member_by_owner`, `is_current_approver` and `is_current_evidence_reviewer`. I compared the base definitions of `delivery_view` and `resume_view` with `git show ce1aa5764:app/supabase/schema.snapshot.sql`.
- Vitest on PGlite in the worktree, with app/node_modules linked from the main checkout:
  - 16 files, 126 tests, all passed: team_counting, team_declaration, team_full_proof_views, team_label, team_one_person, team_proof_rule, team_separation, team_two_people, team_wording_db, complete_queues, privileges, db/resume_view, ui/delivery_proof, ui/home_queues, ui/team_review_condition and ui/team_wording.
- Probe `<scratchpad>/wt/app/tests/zz_audit_probe.test.ts` (scratchpad only), with its output in `<scratchpad>/probe1.json`. It covers M-1 below, the proposed fix included.
- The proposed fix applied as a scratch migration `0142_zz_probe_fix.sql`, then deleted. The 14 proof and team suites still pass with it (106 tests): the nine team_* files, db/resume_view, complete_queues, ui/delivery_proof, ui/home_queues and ui/team_review_condition.

`<scratchpad>` is `/private/tmp/claude-503/-Users-anhtrinh-Projects-cyberos/3174ac69-0bb1-4f35-a910-aa6b5ee36820/scratchpad`.

## High

None.

## Medium

### M-1 — `proof_offered` takes the full-separation case from `proof_write_rule`, not from the version it judges. After the organization owner lowers the project's current members, a full-separation package's superseded row offers the proof control again.

- **Place:**
  - `app/supabase/schema.snapshot.sql:6735` (`0141_team_proof_offered.sql:29`) has `if v_rule->>'case' <> 'full' then return true; end if;`.
  - `proof_write_rule` (`schema.snapshot.sql:6764-6765`): when no latest undecided version names the run, or such versions are in different cases, the case falls back to `project_team_case`, which counts the current members only.
  - The callers are `delivery_view` `can_prove` (`schema.snapshot.sql:4070`) and resume_view's `nd` (`:8216`).
  - The control is rendered at `app/src/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/page.tsx:138`, inside the "Earlier versions" panel (`:175-176`, "nothing carries over to a later one").
- **What is wrong:**
  - `proof_offered` decides "awaited" with `counted_proof(p_run, p_submission)`, which uses the version's package case (`team_case`).
  - It decides which offer rule applies with `proof_write_rule`'s case, which is the write-time case and can be the project's current-members case.
  - `team_case` also counts former members and declared humans, so a package's case is never below the project's case. Once the project's case drops, a `full` package's version gets the one-/two-person branch, and the full-separation checks are skipped:
    - the version must be the latest of its delivery and undecided (rounds 3 and 4);
    - the evidence reviewer must not have recorded an uncounted proof of the run.
  - So the derived state "offered for this version" depends on two different case derivations (DEC-248 clause 2). The page and the home item then disagree for the same person, run and moment.
- **Evidence:** the probe is round 4's M-1 fixture with one added step: the owner removes members through `remove_member_by_owner`. That is allowed: "only the organization owner makes it" (`remove_member`'s `[team:removal_lowers_case]`, REQ-TEAM-08).
  1. Full separation: A approves; B, C, D and E are members; D created run R. v1 is submitted by C and v2 by D, both naming R. C is designated and proves: the proof counts for v2 but not for v1. C assesses v2, A accepts v2, and B is designated.
     - Before the removals: B's v1 row has `can_prove: false` and B has no home items. This is what the test at `team_full_proof_views.test.ts:171-185` pins.
  2. The owner removes C, D and E. The cases are then `team_case(pkg) = full`, `project_team_case = two`, and `proof_write_rule(R, B) = {"case":"two","refusal":null,"submission":null}`.
     - B's v1 row: `{"proof":null,"uncounted_proof":{"reason":"submitter",…},"can_prove":true}`.
     - B's v2 row: `can_prove: false`.
     - B's home proof items: `[]`.
  3. B records `fail` through that control. `counted_proof(R, v2)` becomes B's fail proof, and the accepted v2 row shows `{"verdict":"fail", assessor B}`.
  - **At the base it was different.** At ce1aa5764, `delivery_view` judged the full-separation wait by the package's own case (`v_case = 'full'`, then `run_reviewer_proof(rm.id)`, base `delivery_view` lines 84-90 of the function). There, C's proof ended the wait, so the control was not offered. The regression is new in 0141.
  - **The drift itself is known.** Round 5 recorded it as L-3 (`pending:counted-proof-decided`). What is new is that the screen now offers the control that causes it, against the rule 0141's header states (lines 10-13): "a superseded or decided version's row offers none".
- **Second path, not probed:** a run named by latest undecided versions of two packages in different cases. `proof_write_rule` then also falls back to the project's case, so a `full` package's latest version skips the evidence-reviewer exclusion. The gate2 review flagged the general disagreement as EV1-07 (low, `gate2-review-ec2f1fea5-2026-11-29.md:264`), before 0141 made the full-separation checks depend on it.
- **Why medium:** it is the same behaviour that round 3's M-1 and round 4's M-1 classified as medium. It is reached through a documented owner action (removal, or `end_admission`), and no test covers a lowered project case.
- **Smallest fix:** in `proof_offered`, take the one-/two-person branch only when the version's package is not `full` either:
  ```sql
  if v_rule->>'case' <> 'full'
     and (select team_case(s.package_id)->>'case' from submissions s where s.id = p_submission) <> 'full' then return true; end if;
  ```
  - Make the change in a new migration (0141 is on staging, PRG-2507 to PRG-2510).
  - Add the probe's scenario to `tests/team_full_proof_views.test.ts`.
  - Checked in the probe: with the fix, B's v1 row is `can_prove: false` and there are no items. The 14 proof and team suites pass unchanged, so the TEAM-03 files are unaffected.
  - Nothing in the one- and two-person packages changes. The only effect is on a `full` package whose write-time case is lower.

## Low

### L-1 — resume_view's Gate 2 "accept" item derives the review condition itself instead of calling `review_condition_met`

- **Place:** `app/supabase/schema.snapshot.sql:8172-8173` (`0141_team_proof_offered.sql:212-213`, carried over unchanged from 0127 through 0136 and 0141): `case when tc.c = 'one' then independent_review_ok('delivery', s.id, s.content_sha256) is not null else (not approver_contributed_to(s.id) or own_review_present(s.id)) end`.
- **What is wrong:**
  - 0132 created `review_condition_met` as "One function for the gates and the screens" (`0132_team_review_r1.sql:8`). Both gates (`schema.snapshot.sql:4805`, `:4923`) and `delivery_view`/`revision_view` call it (`delivery_view` at `:4034`).
  - The home item keeps its own copy. That copy is logically equal today (`not (a and not b)` is the same as `not a or b`). But a change to the condition would not reach the home item, and no test holds the two equal. This is DEC-248 clause 2, in form only.
  - None of the five rounds raised it; resume_view was rewritten in 0141 without switching.
- **Smallest fix:** replace the `case … end` with `review_condition_met('delivery', s.id, p_actor, tc.c)` in the next migration that replaces resume_view, for example M-1's.

## DEC-248, clause by clause

| Clause | Verdict at 15cfe9fd5 | Why |
|---|---|---|
| 1 Declared once | Met | No new state, code or enum since the first audit. 0139/0140 changed only sentence text, and team_declaration (M-2's prefix test) and team_wording_db pass. "Offered" is a boolean from one function, and the uncounted-proof reasons are 0133's. |
| 2 One function per derived state | Partly met | `proof_offered` is the only decider, and both views call it with the version they show (round 5). But it reads the case from two sources: the version's (`counted_proof`) and the write-time case (`proof_write_rule`). When they differ, a full package's superseded row is offered (M-1). The home accept item keeps a copy of `review_condition_met` (L-1). `team_case` and `project_team_case` remain the single case functions. `record_assessment` and `assessment_refusal` still state the full-separation checks twice, verbatim by REQ-TEAM-11 (pre-existing, audited before). |
| 3 Same guard; checked again where used | Met | `record_proof` asks `proof_write_rule`, and the views offer a subset of what it allows (AC-TEAM-03). The gates check proofs again through `counted_proof`/`generated_scope_proof` and `generation_proof_assessor_ok`, and assessments through `acceptance_blockers_unscoped`, by the case at the gate. Removal writers take the project lock, and 0135 adds the users-row lock to the grant writers. The decided-version drift is the known L-3. |
| 4 Read back; refusals name a code | Met, with the old low open | Every refusal raised in one or two people carries its `[team:<code>]`. The 0140 rewording kept codes and errcodes. The full-separation refusals of `record_proof` (creator) and `record_assessment` stay prose, verbatim by REQ-TEAM-11 and AC-TEAM-03. The first audit's L-1 (`assessment_refusal` returns no code in one and two people) is still open at `schema.snapshot.sql:2403-2406`. |
| 5 Shared action hook | Met | Since 992e423ba, the team client files changed (ProofActions, ReviewActions, IndependentReviewForm, AdminActions, SubmitForm, TeamStatement, TeamLabel) act through the shared hooks: `useAction`, `useAdminAction`, and `useActionStatus` in SubmitForm. The only bare `fetch` calls (IndependentReviewForm.tsx:43, SubmitForm.tsx:70) are storage uploads inside a hooked action. |

Counts: high 0, medium 1, low 1 (and the first audit's L-1 still open, low).

Open finding of medium or higher at 15cfe9fd5: yes
