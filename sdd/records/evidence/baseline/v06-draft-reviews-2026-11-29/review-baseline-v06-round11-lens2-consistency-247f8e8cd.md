Round 11 review of 247f8e8cd: consistency. This is an agent review, not an approval. I read `git diff a3d0fb075 247f8e8cd`, the whole draft and batch 3 again, spec v0.17 AC-TEAM-03, and the DEC-335 and DEC-337 rows. Line numbers are in `docs/product/baseline-v0.6-draft.md` (written L…) unless batch 3 (`sdd/plan/ops/questions-batch-3-2026-11-29.md`) is named. To read the new commit I ran `git checkout 247f8e8cd` in `/Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-a367a41da0f2a7504`, which detached HEAD there. I put it back on `claude/baseline-v06-draft-96718f`, whose head is that same commit, so no file changed.

## Round 10 findings (for each, I first tried to show the fix does not hold)
- **H-1: fixed.** D-064 (L116), §3 (L278-283), proposal 35 (L1140), AC-MOD-07 (L1172), R-50, U-57, batch 3 Q4 and §10 item 13b now all cover every change of `sdd/sdd.toml` except the off setting alone, with no author exempt. A pull request that only turns the kit on again is outside the rule, which matches AC-MOD-07.
- **M-1: fixed.** The proxy is now mandatory, and every "AI key of its own call" wording is gone. The agent holds no credential, which matches the strategy's "no credentials" (A7.4, L379), so no departures row is needed. AC-EVO-23 tests a planted request to print the key, plus the wrapper's one-file, size and secret-scan checks. R-36 and R-53 now say what is actually left: spending through the proxy.
- **M-2: fixed.** L691-692 names what still starts at the week or month ceiling, and AC-EVO-07 tests each rule.
- **M-3: fixed as worded.** Proposal 36 is narrowed and marked "Stephen to confirm". It opens a new gap (M-1 below).
- **M-4: fixed.** U-58 B and Q5 B add the weekly maintenance audit, and the CyberOS check moves to §10 item 19.
- **M-5: fixed.** The candidate is now "the working-branch commit that merges the batch…", and the pilot runs "at least these" with "a clean audit and one fix batch". One weakness remains (L-4 below).
- **M-6: fixed.** The U-55 row now has D-050 and AC-EVO-02, and the §6 preamble points to the §9 table.
- **L-1: not fixed.** L546 still reads "The setup ceiling is a fourth amount, for setup only, beside the three of D-055". That is the line I cited as L537. The edit went to the D-055 paragraph in §3 (L678) instead.
- **L-2 to L-6: fixed.** Item 18 is deleted; the risk ids are stable; all three ceilings must be set; AC-MOD-07 tests an exempt and a non-exempt author; the U-58 row now names §10 item 6.

**Ids and cross-references: no fault.**
- Risks: R-48 is retired with its original wording (from 67ad2008c). R-49 is back on its original subject. R-51 is a placeholder ("not reused"). R-52 and R-53 are new. The §9 table points to R-52 and R-53.
- Proposals: 1 to 36 are all present, and "Stephen to confirm" appears exactly 14 times in §5 (6, 7, 12, 16, 18, 23, 24, 26, 29, 32, 33, 34, 35, 36). §9 point 2 and batch 3 L18-19 give the same fourteen.
- §10 skips 18, and nothing cites an item 18.
- The AC-TEAM-03 quote matches spec v0.17 word for word.

## High
None.

## Medium

**M-1. With the kit off, proposal 36 keeps "the merge rule … as beside SDD", but the check that enforces that rule passes without checking. The loop is widened, which proposal 36's own reason says must not happen.**
- **Where:** L108 (D-056 row), L722-723, proposal 36 (L1146-1151), AC-EVO-11 and AC-EVO-12 (L1183-1184).
- **Evidence:** beside SDD, the merge rule is the project's rule (L731), and in a kit project that rule is the required `review-evidence` check. Under D-064 (L116) that check passes without checking while off, except for configuration files. Proposal 36 says turning the kit's checks off "should not widen what the loop may do". In fact, with the kit off a batch pull request merges with no person's approval unless the code host itself requires one. Nothing says the runner enforces the approval itself, so an implementer has to guess.
- **Fix:** add that while the kit is off, the loop merges a batch only after the approval the base branch's `[review]` would require (applied by the runner itself, never exempt). Add one assertion to AC-EVO-11: with the kit off and no approval, the loop does not merge a batch.

**M-2. Proposal 24 drops the confirmation for "the owner alone turns release authority on" by citing U-52 A, but U-52 covers only the case beside SDD.**
- **Where:** L1090-1091, §9 point 2, batch 3 L18-19.
- **Evidence:** the U-52 question (L976) reads "Beside SDD, who does which of EVOLVE's human acts…". DEC-335 answer 4 is the answer to that question. Proposal 24 and D-058 give release authority to the owner in every project, including a project standing alone, where the strategy lets the maintainer or the named approvers decide (A1, L135). U-35 A covers ceilings only.
- **Fix:** keep "release authority for a project standing alone" inside proposal 24's part to confirm, and say so in §9 point 2 and in batch 3 L18-19. The count stays fourteen.

## Low
- **L-1.** L546 still says "a fourth amount … beside the three of D-055". Write "beside D-055's other amounts".
- **L-2.** AC-EVO-11 (L1183) says "with the kit on, none of those three files exists after a round". After the kit is switched off and back on, it is not stated whether "carries … to the other set of records" (L722, L1148) also removes EVOLVE's own files. Say that it removes them, or limit the check to a round that started with the kit on. Also in AC-EVO-12 and L1148, "at its next start" is unclear for a paused loop: say "at the watcher's next run".
- **L-3.** AC-MOD-07 (L1172) tests the pin keys, `[enforcement]` and `[roles]`, but not `[review]`, `custody.baselines` or `approved.paths`, which the rule now also covers. Add one of them, or "any other key".
- **L-4.** D-062 (L114) and AC-EVO-19 (L1191) say "with no other change after it", but nothing rules out working-branch changes merged between the second audit's base and the batch's merge. Those changes would be in the candidate without having been audited. Add "and none between that base and that merge other than the batch".
- **L-5.** Two leftovers from moving the CyberOS check out of AC-EVO-23:
  - The §6 preamble (L1161) and the U-58 row still say AC-EVO-23 holds "what CyberOS runs"; it now only points to §10 item 19.
  - AC-EVO-23 has a stray "within the hour. (D-049). What…".
  Point both at §10 item 19 and fix the punctuation.
- **L-6.** The frontmatter `open_item` (L7) names `baseline-v06-team-exceptions`, which no row in `sdd/records/` holds (`baseline-v06-modules` is held). Either open it with a row or remove the id.

**Count at medium or higher: 2 (0 high, 2 medium).**
