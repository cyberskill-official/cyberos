Agent review — not a human review, not an approval

Branch impl/team01-11-12-2026-11-29, head 13c2d3a919c357efee9eda9cd506e49809a3fea7, diff ce1aa5764..13c2d3a, worktree /Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-ad3c0f227b99412d4. I changed, committed, pushed and recorded nothing in the repository. My probe is /private/tmp/claude-503/-Users-anhtrinh-Projects-cyberos/3174ac69-0bb1-4f35-a910-aa6b5ee36820/scratchpad/probe4/r4.test.ts, with its output in /private/tmp/claude-503/-Users-anhtrinh-Projects-cyberos/3174ac69-0bb1-4f35-a910-aa6b5ee36820/scratchpad/probe4/out.txt.

## What I ran
- `npm run schema:check`: current (141 migrations, sha256 6294c911…).
- 18 test files: 160 passed, 1 skipped.
  - The ones you named: team_full_proof_views, team_wording_db, team_proof_rule, ui/team_review_condition, db/resume_view, complete_queues, ui/home_queues, ui/delivery_proof, team_counting.
  - Also: ui/team_wording, assessments, capabilities, god, team_declaration, profile_catalog_default, ui/section13_states, privileges, logical_export.
- Hashes:
  - 0140 is bd2a39c8… and 0141 is 7e1e9a53…, as PRG-2499 says.
  - The review SHA256SUMS all verify OK.
- The 0140 snapshot diff: only the sentence text of the 13 functions changed. Codes, errcodes and the order of checks are the same.
- Probe r4.test.ts, two scenarios (S1 and S2 below). Both ran on PGlite and their output is in out.txt.

## High
**H-1. A run named by two deliveries: the M-1 fix brings the full-separation dead end back for the older delivery, and the home item misses it too.**
- Place:
  - `app/supabase/migrations/0141_team_proof_offered.sql:33` checks `counted_proof` on the submission `proof_write_rule` names.
  - `proof_write_rule` picks that submission as the newest latest-undecided version naming the run, across all deliveries (`(array_agg(s.id order by s.created_at desc, s.id))[1]`, schema.snapshot.sql, proof_write_rule).
  - `0141:246-251`: resume_view's `nd` lateral takes one submission per run (`order by s.created_at desc limit 1`), also across deliveries.
- Evidence (probe S1, full separation; A approves; B, C, D, E are members; D created the run):
  - Delivery X v1 is submitted by C and delivery Y v1 by E, both naming the run.
  - C is designated and proves. `counted_proof(run, X) = null` and `counted_proof(run, Y) = C's proof`, because C submitted X.
  - B is then designated. `proof_write_rule(run, B)` gives `{"case":"full","refusal":null,"submission":<Y v1>}`.
  - X's row for B is `{"proof":null,"uncounted_proof":{"reason":"submitter"},"can_prove":false}` and B's home proof items are `[]`.
  - Nobody else qualifies (only the current evidence reviewer can be offered). So X is left with the uncounted proof shown and no control or queue item for anyone. That is the dead end DEC-335 answer 12 orders fixed.
  - B's direct request does work: after it, `counted_proof(run, X)` is B's proof.
- Against approved texts:
  - T-TEAM01-12 (tasks v0.22): "in every case a run named by a version awaits a proof while `counted_proof(run, version)` is null".
  - Plan §6 row 61: the home item appears "while the latest undecided version names the run and it has no proof that counts". X v1 is that version.
  - DEC-335 answer 12: the control and the item are offered to the newly designated evidence reviewer.
- What changed when:
  - Before 3c356c2c8, line 33 did not exist, so X's row offered B the control.
  - The home half comes from the `limit 1` across deliveries, which 0141 carried over from 0107 into its rewritten resume_view.
- Reachable through the normal flow: DEC-137 tells a non-owner to "start a new delivery", and named runs only have to match the output commit, so two deliveries of the same commit name the same run.
- Smallest fix, in two parts:
  - (a) In `proof_offered`'s full branch, replace line 33 with a check that the given version is the latest version of its own delivery and undecided. This also covers M-1 and M-2 below:
    `and exists (select 1 from submissions s where s.id = p_submission and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id) and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2))`
  - (b) In resume_view's `nd` lateral, prefer a version that awaits a proof: `order by counted_proof(rm.id, s.id) is not null, s.created_at desc limit 1`. The other way is to drop the per-run `limit 1`.
  - Add S1 to tests/team_full_proof_views.test.ts.

## Medium
**M-1. The round-3 M-1 fix is incomplete: once the latest version is decided, a superseded version's row still offers the control.**
- Place: `0141:33`. When no undecided latest version names the run, `proof_write_rule` returns `submission: null`, so the guard `v_rule->>'submission' is null or …` passes.
- Evidence (probe S2, one delivery):
  - v1 is submitted by C and v2 by D. C is designated and proves; the proof counts for v2.
  - C assesses v2 and A accepts v2 at Gate 2 (`status: accepted`, `proof_id` = C's proof).
  - B is then designated. B's v1 row gives `{"proof":null,"uncounted_proof":{"reason":"submitter"},"can_prove":true}`. page.tsx:138 renders ProofActions for it inside the "Earlier versions" panel (page.tsx:175-176, "nothing carries over to a later one").
  - B records `fail` from it. `counted_proof(run, v2)` becomes B's fail proof, and the accepted v2 row now shows `{"verdict":"fail", assessor B}`, while the decision recorded C's pass.
  - At ce1aa5764 this row was not offered, since `run_reviewer_proof(run)` was C's proof.
  - resume_view gives no item here (its `nd` needs an undecided latest version), so the page and the home view disagree again, the same drift round 3 found.
- Fix: H-1(a) covers it. Add an "accepted latest, superseded row" case to tests/team_full_proof_views.test.ts.

Who else could lose an offer under the current fix:
- One and two people: unaffected, because `proof_offered` returns at 0141:29 before line 33. The tests pass.
- One delivery, latest undecided version without a counted proof but an earlier version with one: the latest row is still offered (the rule names that version). Correct.
- The only loss is H-1's case.

## Low
**L-1. PRG-2495's open pending item still gives the old 0141 hash.**
- Place: `sdd/records/progress.md`, PRG-2495, `pending:mig-0140-0141-push … 0141 (ca0928d3)`.
- PRG-2499 notes "0141 sha256 7e1e9a53 (was ca0928d3)" but does not restate the pending item. Whoever pushes and compares against the pending item will see a mismatch.
- A fix for H-1 changes the hash again in any case.
- Fix: restate the pending item with the final hash in the row that records the H-1 fix.

## DEC-248 on the diff
1. States declared once: no new state or enum. "Offered" is a boolean, and the uncounted-proof reasons are 0133's. Holds.
2. One function per derived state: `proof_offered` is the only place that decides it, and `delivery_view` (0141:123) and resume_view (0141:257) both call it. But the two callers pick versions differently: each row's version on the page, against the newest latest-undecided version across deliveries for the home item. Line 33 also takes its version from `proof_write_rule`, which picks across deliveries. That is the root of H-1 and M-1. The function holds; its version scope does not.
3. Every writer passes the same guard: `record_proof` still asks `proof_write_rule`, and `proof_offered` offers a subset of what it allows. Gate 2 rechecks through `counted_proof` and `generation_proof_assessor_ok`, both unchanged. Holds.
4. Readable back, refusals with codes: no new refusal, and the 13 reworded functions keep their codes and errcodes. Holds.
5. Client actions use the shared action hook: no client code changed. Not applicable.

Open finding of medium or higher at 13c2d3a: yes, H-1 (high) and M-1 (medium).
