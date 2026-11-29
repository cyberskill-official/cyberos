Agent review — not a human review, not an approval

Branch impl/team01-11-12-2026-11-29, head 52ee224f354ccbe565c4874e0aafef221fed3170, diff ce1aa5764..52ee224. Worktree: /Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-ad3c0f227b99412d4. I changed, committed, pushed and recorded nothing in the repository.

My probe compares the same scenarios on the base and on the head:
- Template: /private/tmp/claude-503/-Users-anhtrinh-Projects-cyberos/3174ac69-0bb1-4f35-a910-aa6b5ee36820/scratchpad/r5/tpl.ts
- Output at the base (ce1aa5764, extracted to scratchpad/r5base): /private/tmp/claude-503/-Users-anhtrinh-Projects-cyberos/3174ac69-0bb1-4f35-a910-aa6b5ee36820/scratchpad/r5/base/out.txt
- Output at the head: /private/tmp/claude-503/-Users-anhtrinh-Projects-cyberos/3174ac69-0bb1-4f35-a910-aa6b5ee36820/scratchpad/r5/head/out.txt

## What I ran
- `npm run schema:check`: current (141 migrations, sha256 a434bac0…).
- 18 test files: 162 passed, 1 skipped.
  - The ones you named: team_full_proof_views, team_wording_db, team_proof_rule, ui/team_review_condition, db/resume_view, complete_queues, ui/home_queues, ui/delivery_proof, team_counting.
  - Also: ui/team_wording, assessments, capabilities, god, team_declaration, profile_catalog_default, ui/section13_states, privileges, logical_export.
- Hashes:
  - 0140 is bd2a39c8… and 0141 is 37e618fd…, as PRG-2501 says.
  - The review SHA256SUMS all verify OK.
- Snapshot diff, base to head, with the sentence lines filtered out. The only changes are:
  - the `proof_offered` addition;
  - in `delivery_view`: the `rp` lateral, `uncounted_proof` and `can_prove`;
  - in `resume_view`: the proof item;
  - the comments.
  - In the 13 reworded functions, no code, errcode or order of checks changed.

## The round-4 fix (acf85aa3b): right and complete
Places: `0141_team_proof_offered.sql:22-39` (`proof_offered`) and `0141:245-254` (resume_view's `nd` lateral).

- H-1 is fixed. The full branch now checks that the given version is the latest of its own delivery and has no Gate 2 decision. It no longer looks at the version `proof_write_rule` names across deliveries, and the `nd` lateral keeps only versions for which `proof_offered` holds.
  - Probe Q1 at the head (X by C, Y by E, C proves, then B is designated): B's X row gives `can:true`, and B's home has one item, for X. At the base: `can:false`, items `[]`.
  - Probe Q5 at the head (B submits X and proves, then C is designated): C's X row gives `can:true`, with an item. At the base: `can:false`, items `[]`. This is the dead end DEC-335 answer 12 orders fixed.
- M-1 is fixed: a decided or superseded version fails the new `exists`. The test at team_full_proof_views.test.ts:171-185 covers it.
- The page and the home view now agree in full separation. The page offers only on a latest undecided version for which `proof_offered` holds. The home item exists exactly when such a version exists, and its href goes to the newest one. Probe Q4: two deliveries both waiting, B offered on both rows, one home item (one item per run, as in 0107).
- One and two people: unchanged from the base. `proof_offered` returns at 0141:29 before the version check, and probe Q4/Q5 behave the same at the base and the head for those cases.
- Probe Q3 is the one intended change outside H-1/M-1. Full separation; v1 names the run, the latest v2 does not, no proof recorded. At the base, the reviewer's v1 row offered the control (`can:true`); at the head it does not. No home item either way. This follows from the rounds 3/4 reading ("nothing carries over to a later one"). See L-1.
- Test strength:
  - The H-1 test (team_full_proof_views.test.ts:149-169) fails if line 33's old "submission proof_write_rule names" check returns, or if `nd` drops its `proof_offered` filter. In both cases, X's row or the item for X disappears.
  - The round-3 and round-4 M-1 tests fail if the latest-undecided `exists` is dropped.

## The implementer's question: B's proof recorded through X's control also counts for Y
It is not new in this diff. The same proof could be recorded at ce1aa5764, with the same effect, by direct request.

- In full separation, `proof_write_rule` refuses only the run's creator (base snapshot, proof_write_rule). So `record_proof` accepted B's request at the base, and `counted_proof(run, Y)` takes the run's newest proof that passes `generation_proof_assessor_ok`. Neither function changed in this diff.
- Probe Q1, the same at the base and the head (Y accepted at Gate 2 with C's pass, then B records `fail`):
  - `counted_proof(run, Y)` becomes B's fail;
  - Y's accepted row then shows `proof: fail`;
  - `counted_proof(run, X)` also becomes B's fail.
- Probe Q2, the same at the base and the head (Y undecided): after B's fail, Gate 2 on Y is refused: "generated scope (AC-42): the independent assessment of the regeneration failed".
- At the base the screen could already record one proof that counted for two deliveries. In probe Q4 at the base, with no proof yet, B was offered the control on both X's and Y's rows.
- What the diff adds is only that X's row and the home item now offer B the control in the situation after C's proof. That is what DEC-335 answer 12 asks for.
- Scope: T-TEAM01-12 says "`record_proof`, `counted_proof` and Gate 2 unchanged". Which proof counts for a version is outside its scope.
- Severity:
  - For an undecided Y: none. A proof judges the run, so the run's newest independent fail rightly blocks every version that names it.
  - For an already decided Y: low. Y's page shows the newer fail in place of the pass the decision counted. The decision itself keeps its `generated_scope.proof_id`, which is shown in the row's `decision` block, so nothing recorded is lost.
  - This drift existed at the base by direct request, and in the round-4 M-2 pattern. Fixing it would mean changing `counted_proof` so that a decided version returns its decision's proof. That needs its own task, not this one.

## High
None.

## Medium
None.

## Low
**L-1. The version rule in full separation is narrower than the task text, and the completion rows record "deviations: none".**
- Place:
  - `0141:33-37`;
  - `sdd/tasks/tasks.md:440` (T-TEAM01-12: "in every case a run named by a version awaits a proof while `counted_proof(run, version)` is null");
  - `sdd/records/progress.md` PRG-2499 and PRG-2501 ("deviations: none").
- What is wrong:
  - In full separation, a run named by a superseded or decided version with `counted_proof` null is now offered to nobody (probe Q3, and the M-1 test).
  - In one and two people it is still offered (0141:29, as at the base).
  - The reading has support: plan §6 row 61 keys the home item on the latest undecided version, and the "Earlier versions" panel says nothing carries over. But only the 0141 header (lines 10-11) and the review files state it, not the task's completion record.
- Smallest fix: in the row that closes this round, record the narrowing as a deviation from the task text, or as the reading taken under rounds 3 and 4. Stephen sees it at Gate 2.

**L-2. The open pending item still gives the old 0141 hash.**
- Place: `sdd/records/progress.md` PRG-2495, `pending:mig-0140-0141-push … 0141 (ca0928d3)`. `status.py` still lists the item with PRG-2495's text.
- PRG-2501 gives the new hash (37e618fd) only as a note. It does not restate the item.
- Fix: restate `pending:mig-0140-0141-push` with 0140 bd2a39c8 and 0141 37e618fd in the next row.

**L-3 (no change asked here). The decided-version proof drift described in the answer above.**
- Place: `counted_proof` (unchanged, snapshot) and `delivery_view` `named_runs.proof` (0141:97-98).
- This is pre-existing and outside T-TEAM01-12's scope. Note it for a later task touching `counted_proof`.

## DEC-248 on the diff
1. States declared once and imported/tested: holds. There is no new state or enum: "offered" is a boolean from one function, and the uncounted reasons are 0133's.
2. One function per derived state, called by the guard and every view: holds.
   - `proof_offered` alone decides "offered". `delivery_view` (0141:123) and resume_view's `nd` (0141:253) both call it with the version they show.
   - The version scope is now the same in both callers: latest undecided of its own delivery, in full separation.
   - `page.tsx:97`'s `!r.proof` is redundant but decides nothing.
3. Every writer passes the same guard, rechecked where used: holds.
   - `record_proof` still asks `proof_write_rule`, and the views offer a subset of what it allows, as AC-TEAM-03 and the task intend.
   - Gate 2 rechecks through the unchanged `counted_proof` and `generation_proof_assessor_ok`.
4. State readable back, refusals name the state in a code: holds. There is no new refusal, and the 13 reworded functions keep their codes and errcodes.
5. Client actions use the shared action hook: not applicable. No client code changed (only `app/src/domain/export.ts:26`, the migration constant).

No finding of medium or higher is open at 52ee224.
