# Agent audit — not a human review, not an approval

Independent state audit, T-TEAM01-08 (SDD-TEAM-01). Head audited: `992e423ba` on `claude/team01-ac06ea`, base `e7e69ffd3`. Read only; nothing in the worktree was changed. (The worktree has uncommitted edits under `docs/guide/` and `app/tests/guide_operator.test.ts` that are not part of this audit.)

Subject: migrations `0121`–`0128` (final definitions from `app/supabase/schema.snapshot.sql`, compared function by function with `git show e7e69ffd3:app/supabase/schema.snapshot.sql`), `app/src/domain/team.ts`, `app/src/ui/stage.ts`, and the UI and route code that consumes them. Measured against DEC-248 (AGENTS.md "State rule"), ADR-013 points 1–10 and spec §23 REQ-TEAM-01..11.

## High

### H-1 — Full-separation case: an older valid regeneration proof no longer counts (REQ-TEAM-11 broken)
- **Where:** `generation_proof_assessor_ok` (0125, snapshot), the line `if p_proof is distinct from run_reviewer_proof(v_run) then return false; end if;`. It is reached from `generated_scope_proof` and `delivery_generated_scope`, neither of which changed. Both still choose `proofs x where generation_proof_assessor_ok(x.id, p_submission) order by x.seq desc limit 1`.
- **Evidence:** before the change, `generation_proof_assessor_ok` judged every proof it was given. `generated_scope_proof` therefore counted the **newest proof that passes** today's checks: not the submitter, not a declared human, the evidence reviewer of its time, and not the current approver while the version is undecided. Now, in `full`, only `run_reviewer_proof`'s choice can pass. That is the newest proof by the evidence reviewer of its time, whether or not it passes the other checks. When that newest proof fails, no older proof is considered. The test `app/tests/team_counting.test.ts:204` ("two proofs … the newer failing today's checks: blocked, the older never counted") asserts the new outcome. Against the base snapshot, the same fixture gives `generation_proof_assessor_ok(older) = true`, and the version is **not** blocked.
- **Failure scenario:** a full-separation project with members A (approver), B, C and D. B is the evidence reviewer and proves run R (pass). S then designates C, a human declared on the version, and C also proves R. Before: B's proof counts and Gate 2 passes. Now: Gate 2 is refused with "the regeneration checks lack an independent assessment", and only a C-12 override clears it. A second path is the H8 case: E2, the evidence reviewer at the time of the newer proof, is later appointed approver. Before, the older proof by E1 counted; now the version is blocked.
- **Texts:** ADR-013 point 3 and REQ-TEAM-04 do say that "the proof judged is the newest by the evidence reviewer of its time that is not the creator's … judged exactly as before". But they present that as what "run_reviewer_proof and generation_proof_assessor_ok count today", and that premise is false for `generated_scope_proof`. REQ-TEAM-11 requires every outcome on three or more counted people with the setting off to be exactly as before, except the removal rule. So the implementation follows a sentence of the approved design, and that sentence contradicts REQ-TEAM-11.
- **Smallest fix:** one of two, chosen by the approver:
  - (a) Keep today's behaviour in `full`. Drop the `run_reviewer_proof` restriction and add only the creator check: `and p.assessed_by <> (select created_by from run_manifests where id = v_run)`. Rewrite the test at line 204 to expect the older proof to count.
  - (b) Keep the narrowing and record it as a deliberate change to REQ-TEAM-11 and AC-TEAM-03 in a new revision. The current ADR premise must not stand as written.

## Medium

### M-1 — A proof's write-time case is derived inline in `record_proof`, not shared with the views that offer the control (DEC-248 clause 2)
- **Where:** `record_proof` (0125). The case comes from `array_agg(distinct team_case(...))` over the latest undecided versions that name the run, with `project_team_case` as the fallback. `delivery_view.named_runs.can_prove` and `resume_view`'s `proof` item derive it differently: from the viewed version's package (`team_actor_allowed(s.id, …)`), or from the newest undecided version (`nd`).
- **Evidence:** the derived state "who may prove this run now" has three derivations. The guard uses one; the two views use others.
- **Failure scenarios:**
  - (1) Run R is named by the latest undecided version of package A, which is `full` because a former member still counts, and by a decided or older version of package B, which is `two`. The evidence reviewer E created R. B's delivery screen offers E "can_prove" (`two`: the creator is allowed). `record_proof` sees only A, whose case is `full`, and refuses E with `ERR_FORBIDDEN: the proof must be assessed independently of the run creator`. That refusal is prose, with no code.
  - (2) Package A is `two`, but the project now has one current member, the approver. The guard falls back to `one` and accepts the approver's proof. The view, judging by `two`, hides the control. The stored proof never counts under `two`.
- **Smallest fix:** one function, `proof_write_case(p_run) returns (case, submission)`, holding the body `record_proof` uses now. Call it from `record_proof`, from `delivery_view` (`can_prove`) and from `resume_view` (the proof item) in place of the per-version case.

### M-2 — The refusal sentences the database writes are not tested against team.ts, and three differ (DEC-248 clause 1, REQ-TEAM-10)
- **Where:** `app/tests/team_declaration.test.ts` checks only that every `[team:<code>]` in the snapshot is declared. The SQL sentences that differ from `TEAM_CODES[*].sentence`:
  - `other_person_not_member` (0124 and 0125): "…not a current member: the organization owner (S) admits them again…" against "…not a current member."
  - `removal_lowers_case` (0123): "…members make; only the organization owner (S) makes it…" against "…members make."
  - `not_owner` (0121, 0123): two different sentences, neither equal to the declared one.
- **Evidence:** `assessor_not_allowed`, `no_evidence_reviewer` and the four `independent_review_*` codes do match. The blocker strings in `acceptance_blockers_unscoped` reach the screen through `plain()`, which removes only the code, so the database sentence is what users see there.
- **Failure scenario:** someone edits a sentence in team.ts. Gate 2 blocker lists keep showing the old database wording, and no test fails.
- **Smallest fix:** make the database sentences equal the declared sentences, with any extra text after them. Add one test asserting that every `[team:<code>] <text>` in the snapshot starts with `TEAM_CODES[code].sentence` minus its final full stop.

### M-3 — `other_person_not_member`: when S must act first, the screen cannot say so (REQ-TEAM-03, REQ-TEAM-09)
- **Where:** `gate1_approve` and `gate2_accept` raise two variants under one code. One names S first, for when the person's admission was ended; the other names the approver. `refusalSentence` (`app/src/ui/refusal.tsx:35-36`) replaces either with `TEAM_CODES.other_person_not_member.sentence + clears`. That fixed text names the approver first and puts S in parentheses.
- **Evidence:** REQ-TEAM-03 says "(the refusal then names S first)". The code is the same in both variants, so the screen cannot tell them apart. The variant that names S survives only in the expandable detail.
- **Failure scenario:** the other counted person's admission was ended (T-KEYS01-06). The approver reads "The approver adds them as a member again…" and tries `add_member`, which refuses a person who is not admitted.
- **Smallest fix:** a distinct state the screen can read. Either a second code (for example `other_person_not_admitted`, declared with S as who clears it), or a `who` field on the answer. Map it in `refusalSentence`.

## Low

### L-1 — `assessment_refusal` in the views is prose, with no code (clause 4)
- **Where:** `assessment_refusal` (0125). In `one` and `two` it returns the declared sentence without `[team:<code>]`. `CriterionTable` and `deliveries/[deliveryId]/page.tsx:89` show it or test it for being empty.
- **Failure scenario:** the screen cannot tell `no_evidence_reviewer` (S clears it) from `assessor_not_allowed`, except by the wording.
- **Fix:** return `'[team:' || code || '] ' || sentence`. The `plain()` mapping already moves the code to the detail.

### L-2 — `record_independent_review` checks the approver without the project lock
- **Where:** `record_independent_review` (0122). It takes the package lock `for share`, then calls `is_current_approver`. It does not take `projects … for no key update`, which the gates use to order authority checks against `appoint_approver` (F-089).
- **Evidence:** `independent_review_ok` does not check again that `recorded_by` was the approver.
- **Failure scenario:** an approver who is being replaced at that moment records a review. The record stands, and the new approver's gate counts it, provided the identity does not name the new approver.
- **Fix:** add `perform 1 from projects where id = v_project for no key update;` before the package lock, as the gates do.

## Checked and found nothing wrong

- **Full-case wording and order:** in the full case, `gate1_approve`, `gate2_accept`, `record_assessment`, `assessment_refusal`, the H8 branch of `acceptance_blockers_unscoped`, `remove_member` (three or more to four or more) and `resume_view` keep their checks, order and wording verbatim. The diffs add branches only. The full-case changes beyond H-1 are the two fixed checks the ADR sanctions: the creator skip and the submitter/declared assessor check. No record written under the full rule can fail either.
- **Locks:** each gate takes the project lock (`no key update`), then the package lock (`update`), then the advisory lock `team:separation` (shared), then reads `team_case`. `set_full_separation` takes only the advisory lock (exclusive), so there is no lock cycle. Every writer of `memberships` and `contributions` checked takes the lock the gates order against:
  - `add_member`, `appoint_approver`, `remove_member` and `remove_member_by_owner` take the project lock (`update`).
  - `declare_contribution` takes the package lock (`share`).
  - `end_admission` only ends memberships, which never shrinks a package's counted set.
  `record_assessment` and `record_proof` read the case without a lock, as ADR-013 point 3 allows. `acceptance_blockers_unscoped` and `counted_proof` check again under the gate's locks.
- **The label:** both gates write it in the verdict's own insert and never write null. Its six keys match `TEAM_LABEL_FIELDS`. `reviewed_by` equals the reviews each gate counted (Gate 1: `reviewer_id <> actor` on the exact digest; Gate 2: `own_review_present`'s rule). `assessed_by` is the latest assessor of each criterion in `two`. `independent_review_id` is the one `independent_review_ok` returned.
- **Codes:** every `[team:<code>]` raised is declared in `TEAM_CODES`, and `fromPostgres` carries the code as `reason`.
- **Authority:**
  - `set_full_separation` and `remove_member_by_owner`: S only.
  - `record_independent_review` and `export_review_bundle`: the current approver, in the `one` case only.
  - `remove_member` refuses lowering the case from 3 to 2 or from 2 to 1, whatever the setting.
  - `team_actor_allowed`: `one` allows the approver only; `two` allows the current evidence reviewer, never the approver.
- **Views against gates:** the accept item in `resume_view` follows the gate's case: `independent_review_ok` in `one`, today's rule otherwise. The proof shown in `delivery_view` and the proof the gate counts now agree in every case. `stage.ts` sorts `[team:…]` blockers by their code, never as the submitter's.
- **Clause 5:** `IndependentReviewForm`, `SeparationControl` and S's member removal use `useAction` / `useAdminAction` (one request id per intent; busy until settled).

## Verdict per clause of DEC-248

| Clause | Verdict | Why |
|---|---|---|
| 1 Declared once | Partly met | Cases, label fields and codes are held equal by tests. The database sentences are not, and three differ (M-2). |
| 2 One function per derived state | Partly met | `team_case` and `project_team_case` serve the gates and every view. The write-time case of a proof is derived three ways (M-1). |
| 3 Same guard, checked again where used | Met, with one exception | Assessments, proofs and independent reviews are checked again at the gate by the gate's case. L-2 is the exception. Note also H-1: in `full`, the check where the proof is used is now stricter than today's. |
| 4 Read back; refusals name a code | Partly met | Every raised refusal carries its code. The two variants of `other_person_not_member` are indistinguishable (M-3), and `assessment_refusal` has no code (L-1). |
| 5 Shared action hook | Met | No finding. |

Counts: high 1, medium 3, low 2.
