Round 11 (sources lens) on `247f8e8cd`: one medium finding is open, and it was introduced by this commit. Agent review only, not a human review or an approval; I changed, committed and pushed nothing.

What I checked:
- Diff: `git diff a3d0fb075 247f8e8cd`, which touches `/…/docs/product/baseline-v0.6-draft.md` (the draft) and `/…/sdd/plan/ops/questions-batch-3-2026-11-29.md` (batch 3), in `/Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-a367a41da0f2a7504`.
- Sources: DEC-302, DEC-329, DEC-334, DEC-335, DEC-337; spec v0.17 AC-TEAM-03 (spec l.464); revision v0.25 §6; `docs/guide/kit.md`; batch 1 Q6 and batch 2 Q4.
- Strategy: STRATEGY.md v1.4.0, extracted from `/Users/anhtrinh/Projects/auto-evolve-strategy`; its SHA-256 matches the one the draft cites.
- Earlier risk ids: compared against the draft at `67ad2008c` and `4d2cf918e`.

## Round-10 findings

I tried to refute each fix before accepting it.

**Medium findings**
- **M-1: fixed.** Proposal 36 is now marked "Stephen to confirm" (l.1146-1152). The count is fourteen in §9 point 2 (l.1257) and in batch 3 (l.18).
- **M-2: fixed.** The kit-off and kit-on handovers are now stated in D-056 (l.722) and the D-056 row (l.108). AC-EVO-12 (l.1184) tests both directions.
- **M-3: fixed.** The review rule now covers every change of `sdd/sdd.toml` except the off setting alone, plus `sdd/kit.py` and the kit's workflows (l.116, l.280-284, l.1140). This covers `[enforcement]`, `[roles]` and `[evidence]` (kit.md l.126, l.140, l.159). "Rows written while it was off are then checked like any others" (l.290) now holds.
- **M-4: fixed.** The quote in proposal 24 (l.1090) matches DEC-335 answer 4 word for word. Only naming the installation is left for Stephen to confirm.
- **M-5: fixed.** The quote at l.187-191 matches spec AC-TEAM-03 v0.17 word for word.
- **M-6: fixed** at l.433-434.

**Low findings**
- **L-a: fixed** (l.116).
- **L-b: mostly fixed.** One gap remains; see L-1 below.
- **L-c: fixed.** "Changes only the off setting" is now stated explicitly.
- **L-d: fixed.** Item 18 is deleted. The gap in §10's numbering (17, then 19) keeps the "item 19" references working.
- **L-e: partly fixed.** See L-2 below.
- **L-f: fixed.** Batch 3 l.58, l.64 and l.67, and the draft's U-56 row, now say "goes beyond" and "read as the loop's whole remit".

## The author's own choices

- **Risk ids.** These are faithful to the stored history.
  - R-48 is restored with its original subject from `67ad2008c` (vietlott, where merging deploys and agents act through the maintainer's account) and marked retired under DEC-335 answer 2.
  - R-49 is restored with its original subject (a security finding that reproduces at the last release), restated for U-44 B.
  - R-51 is marked as merged into R-49 and its id is not reused.
  - R-52 carries the old R-48 text and R-53 the old R-49 text.
  - No reference to an old id remains in the draft (grep).
  - The ten stored reports the note cites exist under `sdd/records/evidence/baseline/v06-draft-reviews-2026-11-29/` (commit 34026f301).
- **Proposal 36's two rejected alternatives** are real alternatives.
  - "Keeps writing into SDD's records" is the literal reading of batch 1 Q6 A.
  - "Behaves wholly as alone" was the round-10 text.
  - The reason given (the kit off should not widen the fix scope or remove the protection of approved text) is consistent with DEC-302 and U-36 A.
- **Proposal 24** quotes DEC-335 correctly and is classified correctly.

## High

None found.

## Medium

**M-1. The release candidate's commit now departs from the strategy's "what ships" rule.**
- **Where:** D-062 (l.114), §3 pilots (l.890), AC-EVO-19 (l.1191).
- **What changed:** the text was "built from the commit the second audit read". It is now "the working-branch commit that merges the batch holding the last clean audit's base, with no other change after it".
- **Why that is a problem:** strategy C6 and L63 open a batch when the loop moves to maintenance mode. That batch carries the fix lanes of the last clean round, and those fixes were merged after the audit's base, so no audit read them. The new commit therefore contains changes no clean audit read.
- **Source it departs from:** strategy C8, L92 (A4.1): "batch to main, run a full audit on main's head, and release only if it is clean … The release is that audited commit plus only the version bump … Fixes merged after the audit wait for the next release."
- **Not stated as a departure:** the table "Where v0.6 departs from the strategy" (l.896-929) does not list this, and the text gives no proposal for it.
- **Fix:** build the candidate from a working-branch commit that a clean audit read, as C8 L92 says. For example: "the release candidate built from the working-branch head after the batch merges, which a clean audit then read (C8, L92)". Apply it at all three places.

## Low

**L-1. AC-MOD-07 no longer tests `[review]`.**
- **Where:** AC-MOD-07 (l.1172).
- **What is wrong:** the list of tested changes is "any `[kit]` pin key, `sdd/kit.py`, a kit workflow file, an `[enforcement]` value or a `[roles]` value". `[review]` was in the round-10 list and has dropped out. It is the table that decides who judges (kit.md l.152-153), and proposal 35 covers it.
- **Fix:** add "a `[review]` value" to the list.

**L-2. The new open item in the front matter cites a row that does not open it.**
- **Where:** front matter `open_item:` (l.7).
- **What is wrong:** it reads `baseline-v06-team-exceptions (DEC-337; …)`, but DEC-337 carries no `pending:` token. Revision v0.25 §6 step 4 (l.123-125) said the analyst would open the item, and still no records row does (`git grep` on `247f8e8cd -- sdd/records` returns nothing).
- **Fix:** open it in a progress row and cite that row instead of DEC-337, or cite "revision v0.25 §6 step 4, not yet opened".

**L-3. The sentence on what still starts at a week's or month's ceiling reads as a complete list but leaves out fuzzing.**
- **Where:** §3 ceilings (l.691-692) and AC-EVO-07 (l.1179).
- **What is wrong:** the sentence before says nightly fuzzing goes on without model calls (strategy L440). "What still starts then is the watcher, … and the weekly digest" can be read as the full list, which would stop fuzzing. It also leaves unclear whether jobs that call no model, such as the bench or the red-CI check, start.
- **Fix:** write "What still starts then, beside fuzzing and the jobs that call no model, is …".

**L-4. The proxy that holds the AI key is a new mechanism, stated as a rule.**
- **Where:** l.446-450, AC-EVO-04, AC-EVO-23, R-36, R-53.
- **What is wrong:** the strategy says only "agents that read it run without push rights or secrets" (L474). The proxy is not a proposal and not listed among the plan choices in §9 point 4, and "no runner service is hosted" (D-050) leaves open where it runs.
- **Fix:** add to §9 point 4: "where the proxy that holds the AI key runs, so that the agent's job cannot read the key".

Count at medium or higher: 1 (0 high, 1 medium).
