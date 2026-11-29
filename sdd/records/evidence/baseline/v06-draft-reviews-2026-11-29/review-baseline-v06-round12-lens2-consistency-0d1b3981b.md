Round 12 (confirmation) of 0d1b3981b, consistency lens. This is an agent review, not an approval. I read it with `git diff` and `git show` only; nothing was checked out. I re-checked the areas the fix touched against the whole draft (`docs/product/baseline-v0.6-draft.md`) and batch 3 (`sdd/plan/ops/questions-batch-3-2026-11-29.md`), and the new release-candidate wording against STRATEGY.md v1.4.0, L91-96.

## Round 11 findings (for each, I first tried to show the fix does not hold)

- **M-1 (merge rule with the kit off): fixed.**
  - D-056, the §3 paragraph and proposal 36 now say the runner itself merges a batch only after the approval the base branch's `[review]` would require, never exempt.
  - AC-EVO-11 tests that "a batch with no approval the base branch's `[review]` would require is not merged".
  - With the kit off, every change to `[review]` still needs a reviewed pull request (proposal 35), so the base branch's rule cannot be loosened unreviewed.
- **M-2 (proposal 24 scope): fixed.**
  - Proposal 24 now limits U-52 A to the case beside SDD. It marks two parts "Stephen to confirm": release authority for a project standing alone, and naming the installation.
  - §9 point 2 and batch 3 (lines 18-19) say the same.
  - "Stephen to confirm at acceptance" appears 14 times; the count of 14 holds.
- **L-1: fixed.** The setup ceiling is now "an amount … beside D-055's other amounts". No "fourth" or "three of D-055" remains.
- **L-2: fixed.** The carry now removes the files from the set the loop leaves, and the time is "the watcher's next run". The wording is the same in AC-EVO-11 and AC-EVO-12.
- **L-3: fixed.** AC-MOD-07 now also tests `[review]`, `custody.baselines` and `approved.paths`.
- **L-4, together with the sources lens's M-1: fixed.**
  - D-062, the §3 pilots text and AC-EVO-19 now build the candidate from "the working-branch head after the batch merges, which a clean audit then read (C8, L92)".
  - That matches L92 of the strategy: "batch to main, run a full audit on main's head … The release is that audited commit plus only the version bump … Fixes merged after the audit wait".
  - So no unaudited change can be in the candidate, and the criterion can be met.
  - R-49's residual and the U-45 row still read correctly.
- **L-5: fixed.** The §6 preamble and the U-58 row now point to the check at adoption (§10 item 19), and the stray "(D-049)." in AC-EVO-23 is gone.
- **L-6: not fixed.** See L-1 below.
- **Sources lens's lows:** not verified. I do not have that report.

The other edits are consistent with the rest of the draft:
- AC-EVO-07 adds that jobs which call no model still run.
- §9 point 4 adds a plan choice: where the proxy that holds the AI key runs.

Ids are unchanged since round 11: R-48 retired, R-49 restored, R-51 placeholder, R-52 and R-53 new; proposals 1 to 36; §10 skips item 18.

## High
None.

## Medium
None.

## Low
- **L-1.** The frontmatter `open_item` (line 7) now cites `baseline-v06-team-exceptions (PRG-2480; …)`. No PRG-2480 row, and no row naming that item, exists in `sdd/records/` at 0d1b3981b or on any branch (`git log --all -S` finds neither). The citation dangles until the main session records that row. Either record PRG-2480 so that it opens the item, or drop the id until a row exists.

**Count at medium or higher: 0.**
