Agent review, round 1, of impl/team01-11-12-2026-11-29 (6e6c08764..b7e2cf7de). I tried to refute each point below before reporting it.

What I checked and ran:
- `npm run schema:check` passes: "schema snapshot current (141 migrations, sha256 5c4bc45e…)".
- The snapshot diff between base and head shows only the intended changes:
  - the 13 functions from PRG-2466 changed in their sentence text only, with codes, errcodes and the order of checks the same;
  - `proof_offered` added;
  - `delivery_view` changed only in `rp`, `uncounted_proof` and `can_prove`;
  - `resume_view` changed only in the proof branch.
  - Grants are unchanged. `proof_offered` is revoked from public, anon and authenticated, and granted to service_role only (0141:33-34).
- Targeted runs, all pass (22 files, 220 tests):
  - team_wording_db, team_full_proof_views, ui/team_review_condition, team_proof_rule;
  - complete_queues, ui/home_queues, ui/delivery_proof, db/resume_view;
  - team_counting, assessments, audit4_evidence_reviewer, god, audit4_maintenance, team_declaration, recovery_import, capabilities, bootstrap_loader, profile_catalog_default;
  - ui/section13_states, ui/team_wording, privileges, logical_export.
- TEAM-03 files: the only one edited is `app/tests/assessments.test.ts:150-151`. Both lines change `/ERR_FORBIDDEN: only S/` to `/ERR_FORBIDDEN: only the organization owner/`, keeping the code and the outcome, which is TEAM-03's first allowed edit. No other line in a TEAM-03 file changed. `tests/ui/team_review_condition` is not a TEAM-03 file.
- Fidelity to the task rows:
  - `record_proof`, `counted_proof`, `proof_write_rule`, `run_reviewer_proof`, `generation_proof_assessor_ok` and the Gate 2 functions are unchanged.
  - `uncounted_proof` is the same as before. Old: `awaited = cp.id` in one and two, so null when `proof_id` is null. New: `uncounted` is null outside full.
  - In one and two, `can_prove` and the queue item are the same as before: counted_proof null, then no refusal, then offered.
- Completeness of the wording check (my own scan, same extractor): 294 functions, 6406 literals.
  - No literal desynchronised: no other dollar quotes and no `E'` strings in the snapshot.
  - The only one-word literal holding S is `relkind = 'S'` in `export_snapshot` (snapshot:4618).
  - No `S` as a word and no "release authority" appears outside comments anywhere in the snapshot, `bootstrap_load` included.
  - Nothing is missed today, multi-line literals and format strings included.
- `proof_offered` (snapshot:6724-6742):
  - SECURITY DEFINER, `search_path = public`, STABLE.
  - A null from `is_current_evidence_reviewer` is coalesced to false, and a null `evidence_reviewer_at` never excludes anyone.
  - The exclusion is sound: whenever it excludes an actor, a new proof by that actor would also fail `generation_proof_assessor_ok`. The reasons are submitter or declared (fixed for the version), approver (the person cannot also be the current evidence reviewer), or creator (already refused by `proof_write_rule`).
  - A member who proved by direct request before designation is not excluded, because `evidence_reviewer_at(created_at)` was someone else.
  - A former evidence reviewer who is designated again stays excluded, as the spec and ADR-013 point 3 ask.
- Mutations I worked through, each caught by tests/team_full_proof_views:
  - dropping the exclusion fails case 1 (B offered) and case 4 (B designated again);
  - dropping the `evidence_reviewer_at` condition fails case 3;
  - going back to `run_reviewer_proof` for the awaited proof fails case 2.
- DEC-248, the places that decide or show "offered":
  - Decides: `proof_offered` (0141:20-32), and nothing else.
  - Calls it: `delivery_view.can_prove` (snapshot:4071) and `resume_view`'s proof item (snapshot:8217).
  - Shows it: `deliveries/[deliveryId]/page.tsx:138` renders ProofActions when `r.can_prove`. `page.tsx:97` (`primaryProof`) adds `&& !r.proof`, which is redundant now that `can_prove` implies no counted proof, but it decides nothing new.
  - The guard (`record_proof`) asks `proof_write_rule`, which `proof_offered` also asks, so clause 3 holds.
  - No other SQL function calls `proof_write_rule` or works out an awaited proof: I grepped the snapshot.

## High
None.

## Medium
**M-1. The deciding test for row 61 does not show "Gate 2 is refused as before".**
- Place: `app/tests/team_full_proof_views.test.ts:53`, in case 1, `await expect(t.accept(sub, A, { contract: k.contract_id, run })).rejects.toThrow(/ERR_/);`
- What is wrong: plan §6 row 61 names this file as the deciding evidence that Gate 2 is refused as before on the dead-end fixture. In that fixture nobody can record the assessments (B submitted the version, and A is the approver), so the gate also refuses for the missing assessment. The assertion `/ERR_/` passes on that refusal alone, and would still pass if Gate 2 started counting B's proof. The header (lines 3-5) claims more than the assertion checks.
- Evidence: I replayed `deadEnd()` in a scratch probe against the head schema. The error is "ERR_UNPROCESSABLE: not acceptable: criterion AC-1 not yet assessed; generated scope (AC-42): the regeneration checks lack an independent assessment (by the project's evidence reviewer, who is neither a declared contributor nor the submitter)".
- Smallest fix: pin the proof's part of the message, for example `.rejects.toThrow(/generated scope \(AC-42\): the regeneration checks lack an independent assessment/)`. Optionally also assert that "not yet assessed" is the only other part.

## Low
**L-1. Comments that no longer match, copied into the replaced definitions.**
- `delivery_view` at snapshot:4052-4054 still says "its proof by the evidence reviewer of that time … while the run awaits a proof", and at 4058-4059 "offered as record_proof allows, by proof_write_rule". In 0141 these are at about lines 97-104.
- `resume_view` at snapshot:8211-8213 still says "the proof awaited by the version's case, as before".
- Outside the diff, and unchangeable under the task: `record_proof`'s comment at snapshot:7614-7615 still says "the one rule delivery_view (can_prove) and resume_view (the proof item) ask too", and `page.tsx:132` still says "beside each without a proof by the evidence reviewer".
- Fix: in 0141, correct the comments in the two replaced functions to name `proof_offered` and counted_proof. Leave `record_proof` as it is, and note the page comment for a later task that touches that file.

**L-2. Files edited outside both task rows' file lists.**
- `app/src/domain/export.ts:26`: `SCHEMA_MIGRATION` moves from 0139 to 0140 to 0141, which logical_export requires.
- `app/tests/privilege-catalog.ts:215-218`: the `proof_write_rule` reason text, plus the new `proof_offered` entry, which the privileges sweep requires.
- Both edits are necessary consequences.
- Fix: list both, with their lines, in the completion rows of T-TEAM01-11 and T-TEAM01-12. Those rows must also list `assessments.test.ts:150-151`, as TEAM-03 requires. No completion rows exist yet on this branch.

**L-3. The one-word exclusion in team_wording_db is wider than row 70 needs.**
- Place: `app/tests/team_wording_db.test.ts:39-41`.
- Any literal without a space is skipped, so a future `'only ' || 'S' || ' may …'`, a `format('… %s …', 'S')` argument, or a returned `'S.'` would not be found. Nothing like that exists today: the scan above shows the only one-word S is relkind, and the self-test seeds no such case.
- Smallest fix: drop the no-space filter and skip only the known catalog comparison (for example, a literal immediately preceded by `relkind = `), or allow-list `export_snapshot`'s one literal. Then add a seeded concatenation case to the self-test.

**L-4. The header of team_proof_rule is still a little out of date.**
- Place: `app/tests/team_proof_rule.test.ts:5-6` (after the edit).
- It says "the control offered to the current evidence reviewer who did not create the run". Since 0141 that is not the whole rule: the control is also withheld from a reviewer who recorded, as the reviewer of its time, a proof that does not count.
- Fix: add "and has no uncounted proof of the run recorded as the evidence reviewer of its time (proof_offered)".

Open findings of medium or higher: yes, one (M-1).

Files: the migrations app/supabase/migrations/0140_team_owner_words.sql and 0141_team_proof_offered.sql; app/supabase/schema.snapshot.sql; the tests app/tests/team_full_proof_views.test.ts, team_wording_db.test.ts, team_proof_rule.test.ts and assessments.test.ts; and the delivery page app/src/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/page.tsx. All are under /Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-ad3c0f227b99412d4/. The scratch probe used for M-1 is at /private/tmp/claude-503/-Users-anhtrinh-Projects-cyberos/8319c841-e2d6-471e-9e06-38df20737a60/scratchpad/probe/probe.test.ts (outside the repo).
