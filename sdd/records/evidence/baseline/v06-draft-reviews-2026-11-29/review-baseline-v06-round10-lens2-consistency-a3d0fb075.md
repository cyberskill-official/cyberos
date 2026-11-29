Round 10 review of a3d0fb075: internal consistency and testability. This is an agent review, not an approval. I read the whole draft and batch 3. I checked every cited strategy line against STRATEGY.md at v1.4.0; the SHA-256 matches the one the draft states (d4e33165…). I also checked `docs/guide/kit.md`, `sdd/tools/kit.py`, `sdd/constitution.md`, `sdd/records/standing.md` §7 and the DEC-335, DEC-336 and DEC-337 rows. Line numbers below are in `docs/product/baseline-v0.6-draft.md` (written L…) unless a file is named. The batch 3 file is `sdd/plan/ops/questions-batch-3-2026-11-29.md`.

## Round 9 fixes (for each, I first tried to show the fix does not hold)
- **H-1 (kit off: kit trust files change unreviewed): fixed** for the four files it names (L112, L272-275, proposal 35, AC-MOD-07). It is not complete: see the new high below.
- **M-1 (no AI key for outside-input jobs): fixed in the text** (L437-441, AC-EVO-04, AC-EVO-23, R-36, R-49). The fix creates a new medium (M-1 below).
- **M-2 (ceilings): partly fixed.** The triage and setup amounts are stated, and the L342 citation is correct (the strategy says "counted inside the weekly ceiling"). The new week and month rule conflicts with other text (M-2 below).
- **M-3 (kit off: beside SDD or alone): fixed** by proposal 36 (L104, L711-713, AC-EVO-12). Its scope is not stated (M-3 below).
- **M-4 (U-58 / Q5 options did not name jobs): fixed.** Option B leaves out one job (M-4 below).
- **M-5 (AC-EVO-19 pilot clause unpassable): not fixed** (M-5 below).
- **M-6 (non-recommended answers not localized): table added**, but it is incomplete (M-6 below).
- **M-7 (stale ranges in §10 item 11): fixed** (L1330-1331).
- **M-8 (R-48 and R-49 renumbered, old R-49 dropped): fixed.** R-51 restates the old R-49 (commit 67ad2008c) under U-44 B, and the note at L1183 records the reuse. The reuse itself is low L-3.
- **M-9 (U-57 A with an empty approvers list): fixed.** It matches `docs/guide/kit.md` L153 ("`[]` means any account other than the author").
- **Ids and cross-references: no fault.** D-046..064, U-31..58, AC-MOD-01..07, AC-EVO-01..24 and R-34..51 are each defined once, and none collides with v0.5 (which ends at R-33 and D-045). All 36 proposals exist, and each reference outside §5 points at the right subject (I checked all 74). The thirteen "Stephen to confirm" agree in §5, §9 point 2 and batch 3 (the eight of batch 2 at c232dff31 are 6, 7, 12, 16, 18, 23, 29, 32, plus 24 in part, 26, 33, 34, 35).
- **Lows L-1 to L-13 of round 9:** not checked, because no copy of round 9's review is in the repository.

## High

**H-1. With the kit off, `sdd/sdd.toml` values outside `[kit]` and `[review]` still change unreviewed and carry over.** The draft's claim that rows written while off are checked later does not hold.
- **Where:** L112; L272-275 and L280; proposal 35 (L1130-1134); AC-MOD-07 (L1155); R-50 (L1204); U-57 row (L978); batch 3 Q4 (L73-74).
- **What is wrong:** proposal 35 protects only the pin, `sdd/kit.py`, `[review]` and the kit's workflows. While the kit is off, a writer who is not exempt can merge, with no approval, any of these:
  - `enforcement.from_dec` and `from_prg` (kit.md L140: "rows from these numbers on are held…", and they may lie one past the last row). Moving them forward exempts every row written while off.
  - `roles.approver` and `roles.god` (L126-127), which name who signs verdicts and overrides.
  - `custody.baselines` pins (L134) and `approved.paths` (L132).
  All of these are read when the kit is on again. L112 ("rows written then are checked first") and L280 ("Rows written while it was off are then checked like any others") are then false, and so is R-50's mitigation.
- **Fix:** while off, apply the review rule to any change of `sdd/sdd.toml` other than the off setting alone, plus `sdd/kit.py` and the kit's workflows. State that a pull request changing only the off setting back to on is outside this rule; today "the `[kit]` pin" is ambiguous because the setting also sits in `[kit]` (L266). Update AC-MOD-07 so it tests any pin key (it now names only the signer) and an `[enforcement]` or `[roles]` change. Carry the same list into R-50, U-57, Q4 and §10 item 13b.

## Medium

**M-1. Outside-input agents holding the AI key depart from the strategy, but the departures table does not list it, and the residual risk is misstated.**
- **Where:** L437-441, R-36 (L1190), R-49 (L1203), table at L901-929, AC-EVO-23.
- **Evidence:** the strategy says "runs with no credentials" (A7.4, L379) and "without push rights or secrets" (A9.5, L474). AC-EVO-15 checks the package's plan only at the table's rows, so the plan would keep "no credentials". R-36 and R-49 say the key's "use is limited to the model provider". Only the agent's network is limited; a key written into the results leaves with them. No criterion plants an injection that asks the agent to put the key in its output.
- **Fix:** make the proxy mandatory for outside-input jobs, so the agent never holds the key. That keeps the strategy's rule, removes the departure and corrects R-36 and R-49. Otherwise, add a departures row, state the wrapper's checks from L379 (it only adds one file, size-limited, secret-scanned), and add that test to AC-EVO-23.

**M-2. The week and month ceiling rule contradicts other text, and AC-EVO-07 does not test it.**
- **Where:** L679-682 and D-055 (L103) say no "other scheduled job that calls a model starts".
- **Conflicts:**
  - L354-355 says "the digest and the housekeeping of the running state go on". The strategy's L440 says "the digest reports it", and the digest is a scheduled job (L379).
  - A hotfix and a release pull "still do" start, but they need the watcher to take the lease (C3, L44), and the watcher is a model-calling scheduled job.
- **Not tested by AC-EVO-07 (L1162):** that other jobs are held; that hotfixes, release pulls and fuzzing without model steps go on; the ceiling of a run outside a round (L674-675); "with no triage ceiling no triage runs" (L670-671).
- **Fix:** name which jobs still start at a reached week or month ceiling (the watcher only for a hotfix, a release pull or housekeeping, and the digest), and add one fixture assertion to AC-EVO-07 for each rule.

**M-3. Proposal 36 ("behaves as alone") reaches further than records, and the change between kit off and on is not stated.**
- **Where:** L104, L711-713, proposal 36 (L1135-1136).
- **What is wrong:** the "Alone" column (L721-723) includes:
  - agents merge with CI green (and `review-evidence` passes while off);
  - "any confirmed finding" may be fixed;
  - approved text: "none exists", so nothing protects it.
  U-56 A also runs feature and fitness lanes "where EVOLVE stands alone" (L977). So with the kit off, the loop can edit the approved subject and merge it without a person.
- **Not stated:** what happens to EVOLVE's own queue, lessons, hand-over file and open questions when the kit goes on again. AC-EVO-11 then fails ("none of those three files exists", L1166).
- **Not marked:** proposal 36 departs from U-36 A for a repository that has SDD, yet it is not marked "Stephen to confirm".
- **Fix:** limit proposal 36 to the records rows (the first three rows of the table), keep the merge rule, fix scope and approved-text rows as beside SDD, state how the files move when the kit is switched back on, and mark it to confirm.

**M-4. U-58 B and AC-EVO-23 leave out the weekly maintenance audit.**
- **Where:** U-58 B (L979) and Q5 B (batch 3 L96-99) list the watcher, red CI, the digest, mutation testing and hotfixes, but not "the weekly audit" that option A lists separately. D-050 (L512) makes it one of the two jobs that start the loop. AC-EVO-23 (L1178) says CyberOS's scheduled jobs are "exactly those U-58 B names".
- **Also:** that list includes event-driven work (hotfixes, red CI). And AC-MOD-06 (L1154) requires a fixture repository to pass AC-EVO-23, whose last sentence is about CyberOS's own rules file, which a fixture cannot satisfy.
- **Fix:** add "the weekly maintenance audit" to option B in both files. Split AC-EVO-23's CyberOS sentence into a check at adoption (§10 item 19), and in AC-MOD-06 exclude it from what a fixture must pass.

**M-5. AC-EVO-19 and D-062 are still not passable as written.**
- **Where:** D-062 (L110), L880, AC-EVO-19 (L1174).
- **Candidate commit:** "release candidate built from the commit the second audit read". Audits read the integration branch (L242; the round's base commit). A batch reaches `impl/first-wave` as a merge commit (L390), and other C-37 work merges there too, so the candidate's commit is never the audited one.
- **Release:** the pilot list is "exactly these", but a release needs a clean audit (A4.0, L91), which "rounds until one batch merged" does not include. That one batch can also be bootstrap's first batch (L800-801), with no fix rounds at all.
- **Fix:** say "built from the working-branch commit that merges the batch holding the second audit's base, with no other change after it" (or a commit whose tree equals the audited tree). In the pilot, say "at least these", and add "until a clean audit and one fix batch merged".

**M-6. The §9 point 1 table and the §6 preamble do not fully localize U-55.**
- **Where:** table at L1233; preamble at L1143-1145.
- **Missing from the U-55 row:** D-050 (L526-528) and AC-EVO-02, both of which say no agent starts with the kill switch set. Under answer B that changes for a pending hotfix.
- **Disagreement:** the §6 preamble names only AC-EVO-24 for U-55, while the table names AC-EVO-09, AC-EVO-18 and AC-EVO-24.
- **Fix:** add D-050 and AC-EVO-02 to the row, and make the preamble's list match the table (or point the preamble to it).

## Low
- **L-1.** L537 calls the setup ceiling "a fourth amount … beside the three of D-055", but D-055 now names five amounts. Say "beside D-055's other amounts".
- **L-2.** §10 item 18 (L1350) still calls `spec-debt-DEC-334` open. `sdd/records/standing.md` L75 says "done by DEC-337". Delete the item.
- **L-3.** R-48 and R-49 keep new meanings while stored reviews cite the old ones (L1183). C-27 asks for stable identifiers. Give the new risks R-52 and R-53, and retire the old ids.
- **L-4.** "When no ceiling is set" (L527, L697, AC-EVO-07) could mean any of the three or all of them. Say "unless the round, week and month ceilings are all set".
- **L-5.** AC-MOD-07's trust-file case says "still fails without an approval", but under "the project's review rule" an exempt author passes. Name an author who is not exempt, or make the rule "never exempt", as U-57 A does.
- **L-6.** The U-58 row of the §9 table leaves out that answer A needs a ruleset change, which falls under C-37's rule of a decision row and a read-back. Add §10 item 6.

Nothing that I can show contradicts `sdd/constitution.md` or standing.md §7 without naming the constitution revision: the CyberOS conflicts with C-37, C-39, C-26, C-35 and C-21 are each named in §10.

**Count at medium or higher: 7 (1 high, 6 medium).**
