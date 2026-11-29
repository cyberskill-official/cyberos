# Agent review: not a human review, not an approval

**Lens:** internal consistency and testability.
**Head:** `4d2cf918e`, branch `claude/baseline-v06-draft-96718f`.
**Mode:** read-only. I changed, committed, pushed and recorded nothing.

**Checked:**
- `docs/product/baseline-v0.6-draft.md`, all 1283 lines.
- `sdd/plan/ops/questions-batch-3-2026-11-29.md`, all 84 lines.
- `sdd/constitution.md` v0.10, in full.
- `sdd/records/standing.md` §7.
- `docs/guide/kit.md` §§6–9.
- `docs/product/baseline-v0.5.md` l.487.
- The round-8 lens-2 report and the hand-over note.
- The draft at `67ad2008c`, for the old R-48 and R-49, and at `9a80a5be7`, for AC-EVO-04.
- Strategy `v1.4.0`, lines 44, 89–97, 106, 327–342, 379, 383, 436–448, 474 and 516.

**Ids:**
- The ids are unique and every cross-reference resolves: D-046 to D-064, AC-MOD-01 to -07, AC-EVO-01 to -24, R-34 to R-50, U-31 to U-58, proposals 1 to 34.
- The nine "Stephen to confirm" proposals (6, 7, 12, 16, 18, 23, 29, 32, 33) agree across §5, §9 point 2 and the batch-3 lead.
- The batch-3 option texts match §4 in substance.

## High

**H-1. While the kit is off, the kit's own trust files can change with no review. The "full check" after turning it on then runs a kit nobody reviewed.**
- **Places:**
  - D-064, l.110: "the first push after that runs every check in full".
  - §3, l.248-251: "the first push after its merge runs every check in full. Rows written while it was off are then checked like any others."
  - R-50, mitigation, l.1148: "the first push after it is on again checks everything".
- **Evidence:**
  - `docs/guide/kit.md` §8, item 2 (l.187): CI "installs the kit with the base branch's `sdd/kit.py` and `[kit]` pin".
  - §9 (l.203): the review decision comes from the base branch's `[review]`.
  - While the kit is off, `review-evidence` passes without checking (l.244). So any pull request can change, with no approval:
    - the pin, including its `signer`;
    - `sdd/kit.py`;
    - `[review]`.
  - The pull request that turns the kit back on is judged with the kit off (l.249-250).
  - The first "full" run then installs whatever pin and installer were merged while it was off, and reports a pass.
  - This reverses the draft's own aim, "so that a passing check never reads as a checked one" (l.245-246).
- **Fix:**
  - D-064 and §3: "While off, `review-evidence` still applies the review rule to any change of the `[kit]` pin, `sdd/kit.py`, `[review]` and the kit's workflow files." Or: "the first run with the kit on fails until each such change since the commit that turned it off carries an approval by a listed approver."
  - Add the matching sentence to AC-MOD-07: a fixture that changes the pin's signer while the kit is off fails the first run after it is on.
  - Amend R-50's mitigation to match.
  - Batch-3 Q4 should state this in its trade-off.

## Medium

**M-1. Jobs that read outside input are told to run their agent with no secret and no network beyond their source. That leaves the agent no model key and no route to the model provider.**
- **Places:**
  - §3 Guardrails, l.407: "has no push rights and no secrets".
  - §3 Guardrails, l.409: "runs with no credentials".
  - AC-EVO-04, l.1106: "no push right and no secret in its environment".
  - AC-EVO-23, l.1125: "runs its agent with no credential and no network beyond its source".
  - R-36, l.1134 and R-49, l.1147: "hold no credential".
- **Against:**
  - D-050, l.96: the loop "needs an AI key as a CI secret".
  - D-055, l.656: the AI key is one of the secrets.
  - At `9a80a5be7`, AC-EVO-04 still allowed "the AI key of its own agent call". That exception has been removed.
- **What is wrong:** on a fixture with a scripted agent the criteria pass. The real triage, fuzzing, corpus and dependency jobs can then only meet them by not calling a model, or meet the job by breaking them. An implementer has to guess where the key lives.
- **Fix:**
  - In all five places: "no credential other than the AI key of its own call (or a proxy that holds it), and no network beyond its source and the model provider."
  - R-36 and R-49 residuals: "a hostile input can reach an agent that holds the AI key; the key is limited to the model provider."

**M-2. The ceilings are incomplete.**
- **The week and month ceilings stop only rounds and batches:**
  - D-055 row, l.101: "no new round starts".
  - §3, l.639-640: "no new round or batch starts".
  - l.323-324: the loop "is still running" at those ceilings.
  - AC-EVO-07: the same.
- **The strategy stops more:**
  - A8.4, L440: "starts no new rounds, batches, fitness runs or features … hotfixes, pulling a release and nightly fuzzing continue".
  - So the draft lets feature lanes and fitness runs start at the week's ceiling. There is no row for this in the departures table.
  - Nothing says whether triage, the corpus run, mutation testing or the dependency check stop. Under the draft, the month's ceiling does not bound scheduled spending.
- **Two amounts sit outside D-055's three:**
  - Triage's own weekly ceiling (l.452-453).
  - The setup ceiling (l.502-503).
  - Nothing says what happens when the triage ceiling is missing. D-055's rule is "With no ceiling … no round starts", and triage is not a round.
  - The strategy rule that triage spending "never counts toward the paused-state spending trigger" (L342) is neither carried over nor departed from.
- **Fix:**
  - At the week's or month's ceiling: "no new round, batch, feature lane, fitness run or other scheduled job that calls a model starts; a hotfix and a release pull still do (A8.4, L440)". Or keep fuzzing as the strategy does, and add a departures row either way.
  - Say that a missing triage ceiling means triage does not run.
  - Carry or depart from L342, and name both amounts in D-055's row.

**M-3. With the kit off, the draft does not say whether a repository is "beside SDD" or "alone". Guards that rely on SDD's records check then hold only in name.**
- **Places:**
  - Definition, l.669-670: "Beside SDD" means "the repository has SDD's repository part, the kit and its records". The kit stays installed when off.
  - D-057, l.719-720: a decision row counts when "SDD's records check accepts it".
  - l.684-685: rounds "leave the repository's records check passing".
  - AC-EVO-12: "the loop's sessions have no way to write a decision row".
- **What is wrong:**
  - While the kit is off, the records check passes without checking (D-064). Every condition that rests on it is met by default.
  - The kit's split of who writes which record (C-35's analyst and implementer sessions, which the status tool enforces) does not run in CI.
  - Either the loop keeps writing SDD rows that nothing checks, or it falls back to its own files. The text says neither.
- **Fix:**
  - Add to D-056: "With the kit off, EVOLVE behaves as beside SDD; an answer counts only as a decision row that the runner itself checks against D-057's conditions."
  - Or: "… EVOLVE behaves as alone until the kit is on."
  - Add one sentence to AC-EVO-12 for a fixture with the kit off.

**M-4. U-58's options do not say which jobs each schedules, so AC-EVO-23's CyberOS sentence cannot be checked, and B and C barely differ.**
- **Places:**
  - Batch-3 Q5, l.80-84 and §4 U-58, l.935. B is "every job that reads no outside input, plus hotfixes and release pulls prepared only". C is "none: CyberOS runs the round only".
  - AC-EVO-23, l.1125: "only the jobs U-58's answer names are scheduled".
- **Evidence:**
  - Strategy A10.11 (L516) lists the scheduled jobs: fuzzing, the corpus run, the bench, the digest, the dependency and upstream check, triage, monthly mutation testing and fitness runs.
  - The draft treats fuzzing, the corpus run, triage and the dependency check as reading outside input (l.408).
  - Q5 says CyberOS has no bench, and U-56 A drops fitness beside SDD.
  - So B leaves only the digest and monthly mutation testing, and both are already part of the round's criteria (AC-EVO-05, AC-EVO-21).
  - The hotfix and release-pull preparation in B are event-driven, not scheduled.
- **What is wrong:** B and C differ only by work proposal 34 already proves on fixtures. Stephen cannot see that from the text, and AC-EVO-23's last sentence has no list to test against.
- **Fix:**
  - Name the jobs in each option of Q5 and U-58: A lists all of them; B: "the digest and monthly mutation testing; hotfixes and release pulls prepared when one is confirmed"; C: say whether it keeps the digest and mutation testing.
  - Rewrite AC-EVO-23's last sentence with B's list.

**M-5. AC-EVO-19's pilot clause cannot pass as written, and it does not prove what other texts say the pilot proves.**
- **The clause:**
  - AC-EVO-19, l.1121 (U-54 B) asks the pilot to run "rounds until one batch merged" and "every scheduled job of U-44 B at least once".
  - Fitness runs and monthly mutation testing are scheduled only "once the switching rule fires" (A10.11, L516; draft l.445). That needs two clean audits, which the pilot is not asked to reach. The clause contradicts itself.
- **Texts that say the pilot proves more:**
  - Feature lanes are not a scheduled job, so the pilot need not run one.
  - Yet batch-3 Q3 A (l.52-53) and §4 U-56 A (l.933) say feature lanes and fitness are "proven only on fixtures or in the second pilot".
  - Q5 B (l.83) says the outside-input jobs are proven "in the second pilot".
  - R-48 rests on the pilot (l.1146).
- **Undefined term:** "every scheduled job of U-44 B" is listed nowhere; U-44 B also lists hotfixes, which are not scheduled.
- **Fix:**
  - Either the pilot "reaches maintenance mode and runs one feature lane from an approved plan, one fitness run where it names a score, and each job of A10.11's list once", or AC-EVO-19 names exactly the jobs it asks for.
  - Q3 A and U-56 A then say "proven on fixtures" alone, or keep "in the pilot" only for what AC-EVO-19 names.

**M-6. Choosing an option other than the one recommended is not a small, local change, and the draft's list of dependent text is incomplete.**
- **Places:**
  - Batch-3 lead, l.15: "'as recommended' changes no text of it".
  - §6 lead, l.1089-1092: the only criteria named as resting on batch 3 are AC-EVO-19, -24, -22, -11, -23 and AC-MOD-07.
- **What also rests on each question:**
  - **U-55 B or C:**
    - The D-054 row, l.100: the kill switch is "a separate, immediate stop … work in flight is abandoned".
    - §3, l.597-601.
    - AC-EVO-09, l.1111: "With the repository's kill switch set, no job starts a step".
    - AC-EVO-18.
    - The D-047 row and DEC-304's "stops its jobs" (l.44, 93).
    - Departures rows l.868-869.
    - R-37.
    - Q2 cites DEC-334 answer 4 but not DEC-304. B and C (for module off) reverse a recorded H row.
  - **U-57:**
    - §3, l.252-254.
    - R-50, mitigation.
    - §10 item 13b.
  - **U-58:** R-49's residual, "U-58 B schedules none of them".
  - **U-54:**
    - R-46's residual.
    - R-48's mitigation.
  - **U-56 B:**
    - §10 item 4: the loop's session kind.
    - C-35 and C-04.
- **"As recommended" still changes text:** the "(open)" markers at l.252, 434, 444, 447, 463, 840 and 869 must change in any case.
- **Fix:**
  - Add a table to §9 point 1: for each of U-54 to U-58, every row, criterion, risk and §10 item written for its recommendation.
  - Q2 B and C: "reverses DEC-304's 'stops its jobs' and DEC-334 answer 4 for these two kinds of work; needs a decision row".
  - Batch-3 l.15: "'as recommended' only removes the 'open' markers".

**M-7. §10's list of criteria to restate is stale.**
- **Place:** §10 item 11, l.1255-1256: "the criteria AC-MOD-01 to -06 and AC-EVO-01 to -21", and the module-core section is "(D-046 to D-048)".
- **What it misses:** the draft now has AC-MOD-07 and AC-EVO-22 to -24, and D-064. A revision author following item 11 drops four criteria and one decision.
- **Fix:** "AC-MOD-01 to -07 and AC-EVO-01 to -24"; "module core (D-046 to D-048, D-064)".

**M-8. R-48 and R-49 kept their numbers but changed meaning. The old R-49 risk was dropped while it still applies in CyberOS.**
- **The old R-49** (draft at `67ad2008c`, l.1054): a security finding that reproduces at the last release holds the stop rule until a person ships the fix.
- **Under U-44 B it still applies:**
  - §3, l.401-405: with release authority off "the hotfix stops at its prepared pull request and a person releases it … It stays open for the stop rule until the fixed version ships".
  - AC-EVO-10, l.1112: the same.
  - In CyberOS release authority is always off.
  - Releasing is a standing prohibition without a DEC row (`standing.md` §7: "deploy or release").
  - AC-EVO-19 needs two clean audits before the first release.
  - So such a finding holds CyberOS's proof until Stephen authorizes and makes a release. No risk now says so.
- **The renumbering:**
  - The draft is unaccepted, so reusing the ids breaks no accepted text.
  - But committed evidence cites the old meanings: `hand-over-note.md` l.110, "R-42 and R-49"; l.114, "R-48".
- **Fix:**
  - Restore the old R-49 as R-51, with CyberOS's residual: "the first release's proof waits on Stephen's release of a hotfix".
  - Leave R-48 and R-49 as now, and add a note under §7: "R-48 and R-49 were reused in the draft on 2026-11-29; the stored reviews cite their earlier meaning."

**M-9. U-57 A is undefined for an empty approver list. A one-person project can never turn the kit off, and the option's trade-off does not say so.**
- **Places:**
  - §3, l.253-254.
  - AC-MOD-07, l.1102.
  - Batch-3 Q4 A, l.65-67: "an approval by an account in `review.approvers` other than its author".
- **Evidence:**
  - `docs/guide/kit.md` l.153: "`[]` means any account other than the author".
  - "An account in `review.approvers`" has no meaning for `[]`, so an implementer has to guess between "any non-author" and "never".
  - With `approvers = [solo]` and solo exempt (allowed, l.153), no one else can approve. A D-045 one-person project then cannot use DEC-335 answer 9 C at all.
- **Fix:**
  - Define the `[]` case in U-57 A, AC-MOD-07 and §3.
  - Add to Q4 A's trade-off: "a one-person project cannot turn the kit off without a second account".

## Low

- **L-1.** The D-055 row (l.101) says "no new round starts" at the week or month ceiling. §3 (l.640) and AC-EVO-07 say "round or batch". Fix: "no new round or batch".
- **L-2.** "No scheduled job starts" under module off or the kill switch: D-054 row l.100, l.588, and l.437 "off starts no job at all". A job must start in order to read the switches and notice an "on". Compare §3 l.491 ("starts no agent") and AC-EVO-09 ("no job starts a step"). Fix: "no scheduled job starts an agent or a step".
- **L-3.** "Outside the weekly limit" (l.456) can be read as the week's spending ceiling. The strategy means release cadence (C8, "not counting hotfixes"). Fix: "outside the one-release-a-week cadence".
- **L-4.** Under U-51 A, the runner reads the installation's switches before every push, merge and record write (l.603). The text does not say what a failed read does in the middle of a step: carry on, or abandon as on the kill switch. AC-EVO-18 tests only "starts no new step". Fix: say which.
- **L-5.** AC-EVO-16 (l.1118): "a change of that address counts only when the owner's account merged it". Unlike AC-EVO-07 and -13, it has no fixture case where an agent works under the owner's account. Fix: add that case.
- **L-6.** Proposal 33 (l.1076-1079) has no §10 item to enforce it: no sentence in C-37 or `standing.md` §7, and no check that fails the setting in this repository. AC-MOD-07's last sentence checks the configuration at only one moment. Fix: add a §10 item.
- **L-7.** Under U-54 B, the pilot repository needs its own creation, AI key, ceilings and a publish credential (release authority on). Its release falls under `standing.md` §7 ("deploy or release"; GitHub settings). §9 point 5 (l.1186-1187) names CyberOS only. Fix: "and for the pilot repository of U-54 B, the same inputs, Stephen's, with its release authorized by a DEC row".
- **L-8.** U-48 A (Claude Code only) is not set against C-20 ("SDD and CyberOS are agent-agnostic"). It may also conflict with v0.5 §6 l.487 ("future modules must not require a particular agent/provider … to participate in core workflows"). I tried to refute this: the records and screens need no agent (l.511-512), so the v0.5 test arguably holds. But neither a §2 clause nor §10 item 3 (which names C-18 only) says so. Fix: add one clause, and name C-20 in §10 item 3.
- **L-9.** Proposals 26 and 34 decide what counts as proof against DEC-329's "a second pilot". They are not marked "Stephen to confirm", while proposal 6, on a similar footing, is. Fix: mark them, or say why not.
- **L-10.** §9 point 3 ("offered and not chosen") leaves out U-44 A, and U-49 A and B. Fix: add them.
- **L-11.** C-16 and generated scope: a lane's code-only patch in generated scope fails C-16 and C-33's "must survive regeneration". Neither D-056 nor §10 item 7 mentions it. Fix: one sentence in §10 item 7.
- **L-12.** Batch-3 Q2 A (l.39-40) and §4 U-55 A: pending work is carried by "the last digest". A hotfix that became pending after that digest is in no digest, and none is sent while stopped (l.427-428). Fix: "the private place, and the state record sent as the job's last act (l.605-607)".
- **L-13.** Front matter `revision_scope` (l.6) does not cite DEC-335, although D-064 and U-44 to U-53 come from it. Fix: add "DEC-335 — batch 2 answers, the kit's off setting (D-064)".
- **Nit.** §10 numbers items 0, 8a-8d and 13a-13b. Renumber when the merged text is made.

## Count

- High: 1
- Medium: 9
- Low: 13
- Nit: 1

**10 findings at medium or higher.**

**Files:**
- /Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-a367a41da0f2a7504/docs/product/baseline-v0.6-draft.md
- /Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-a367a41da0f2a7504/sdd/plan/ops/questions-batch-3-2026-11-29.md
- /Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-a367a41da0f2a7504/docs/guide/kit.md
- /Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-a367a41da0f2a7504/sdd/constitution.md
- /Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-a367a41da0f2a7504/sdd/records/standing.md
- /Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-a367a41da0f2a7504/sdd/records/evidence/baseline/v06-draft-reviews-2026-11-29/hand-over-note.md
