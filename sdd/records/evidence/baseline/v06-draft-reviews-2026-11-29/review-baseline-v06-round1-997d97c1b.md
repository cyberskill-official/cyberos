# Agent review — not a human review, not an approval

Round 1 of the independent agent review of baseline v0.6 (draft) and questions batch 2.

Head commit: `997d97c1b12b69be1bc8e029bf71363fbb03ab98` (branch `claude/baseline-v06-draft-96718f`). Read-only: nothing was changed, committed or pushed, no precheck or test suite was run, no fetch was made.

Checked: `docs/product/baseline-v0.6-draft.md` (all 864 lines); `sdd/plan/ops/questions-batch-2-2026-11-29.md`; `sdd/plan/ops/questions-batch-1-2026-11-29.md`; `sdd/records/decisions.md` rows DEC-066, DEC-103, DEC-105, DEC-107, DEC-108, DEC-112, DEC-169, DEC-248, DEC-299, DEC-302 to DEC-305, DEC-307, DEC-310, DEC-325, DEC-328 to DEC-334; `/Users/anhtrinh/Projects/auto-evolve-strategy/STRATEGY.md` in full (tag `v1.4.0` = commit `fedfda8`, file SHA-256 `d4e33165…155fe` confirmed for both the tag and the working file; tree at the tag and at HEAD `b15e4aa`; `check.py` header); `docs/product/baseline-v0.5.md` (§1 l.54, §2 rows D-001, D-004, D-019, D-021 to D-023, D-025, D-027, D-028, D-033, D-035, D-041, D-044, U-03, U-11, U-16, U-23, §3 l.142-144, §6 l.525-550 and non-goals l.631-636, §8 l.759-812, §9 AC-DAY-08, AC-VER-01/02, §10, §11 R-30 to R-33); `docs/product/baseline-v0.5-draft.md` (front matter and section structure); `sdd/constitution.md` v0.10 in full; `AGENTS.md` (grep for modules); `docs/guide/kit.md` lines 7, 14, 19, 65-66, 179, 214; `sdd/tools/kit.py` lines 1-25, 44-64; `sdd/tools/release_names.py` lines 40-46; `sdd/sdd.toml` lines 86-93; `app/vercel.json`; a search of `app/src` and `app/supabase/migrations` for a module table or switch (none found); absence of `evolve/`; `sdd/plan/ops/release-1-plan.md` in full; vietlott `origin/main` at `9f84d16` (log, `.evolve/` tree, `.evolve/STRATEGY.md` line 3, `.evolve/handoff.md` current state, `.evolve/rules.md` lines 20-25, 230-233, 254-257, remote branch list).

Not checked: `sdd/plan/ops/evolve-digest-2026-11-29.md` (not authority); `docs/guide/agent.md`; the full spec.

Every line citation of the strategy in the draft and in batch 2 was compared with the text. Apart from the findings below, the cited lines support the claims, and the quotations from DEC-330, v0.5, the constitution, the strategy (L153) and vietlott's handoff are exact.

## High

**H-1. Switching EVOLVE on releases a pause without an approver's answer.**
Place: §3 "Module off and the kill switch", bullet **Off** ("Switching on sets the state back to running, and the next start continues from the recorded step"); the same rule is implied by D-054's row ("switching on continues from the recorded state").
What is wrong: the loop has one state (running, paused, stopped; §3 "States", A7.1 L357). A loop paused by a circuit breaker or a reached ceiling that S switches off goes to stopped. When S switches it on, this text sets it to running, which clears the pause with no approver's answer.
Evidence: D-053 "only an approver's answer releases a pause"; D-057 boundary "Its two switches narrow what the loop does and never widen it, so they are not approvals"; §3 "Module off", **Does not change**: "The paused state and what releases it (D-053)"; strategy C10 L124 "only an approver's answer releases it". S need not be one of the repository's approvers.
Fix: "Switching on restores the state recorded before off: a loop that was paused stays paused with its cause; one that was running continues from the recorded step." Add to AC-EVO-09 or AC-EVO-18: pause, switch off, switch on, and the state is still paused.

**H-2. The D-022 clause turns an accepted data rule into a per-project choice, CyberOS included, unmarked.**
Place: §2 qualifying clause "D-019 and D-023", last sentence ("D-022's rule … is, for EVOLVE, the answer the rules file records before the first round …").
What is wrong: in CyberOS the loop sends CyberSkill code to the model provider. Under this clause CyberOS's own rules file could allow provider training or longer retention. The clause has no P label, is not among the 22 proposals, is not in §9 point 2, and §10 does not list C-21. §10 item 19 (CyberOS's rules file) does not require the D-022 answer either.
Evidence: v0.5 D-022 "No provider training on CyberSkill inputs/outputs; ordinary retention ≤30 days"; v0.5 §8 l.~800 "External agents receiving protected content must satisfy applicable data policy too"; constitution C-21 (l.51) "No provider training on CyberSkill content; ordinary external retention at most 30 days".
Fix: say that for CyberSkill content (CyberOS's own repository) D-022 binds and the rules file records an answer that meets it; label the rest P and add it to the proposals; add C-21 to §10 and the D-022 answer to §10 item 19.

## Medium

**M-1. The stop instruction is described two ways.**
Place: §3 "Module off", bullet "In a repository with no installation" (the stop instruction "takes effect at once"), against AC-EVO-09 ("With a stop instruction, or with the module switched off, the round stops at the next step boundary"). The departure-table row "A stop instruction takes effect at once (A8.3, L432; A9.4, L473) | Module off lets the running step finish to its boundary" does not say whether the stop instruction itself changes.
Evidence: A9.4 L473: on the stopped state the orchestrator "stops at once, pushes nothing more, abandons its in-flight work". The same bullet also says the instruction lasts "until the owner withdraws it", but A8.5 L448 says "until an approver withdraws the instruction".
Fix: choose one. Either the stop instruction stays immediate, in which case AC-EVO-09 tests it separately from module off, or it moves to the step boundary, in which case add it to the departure table. Write "an approver" as L448 does, or list the change.

**M-2. Proposal 14 misstates DEC-303.**
Place: §3 "Models" ("one step up in the table (DEC-303; P)"); §5 proposal 14 ("it keeps both rules as written: DEC-303's 'redone one step up'").
Evidence: DEC-303 says "Work that fails twice, or that a review marks high, is redone one step up". The proposal moves the step up to the first retry, after one failure, so it keeps neither rule as written. The two rules conflict: the strategy pauses after the second failure (A1 L147), and DEC-303 redoes the work one step up after it.
Fix: describe the conflict accurately and keep the choice as a P with its trade-off, or ask it as a question.

**M-3. Beside SDD, a decision row counts as an approver's answer; this changes A10.10 and is not in the departure table.**
Place: D-057 row ("or, beside SDD, as SDD's records count it"); §3 "Approvals" ("Beside SDD an answer is a decision row in SDD's records"); table "Where v0.6 departs".
Evidence: A10.10 L515: an answer counts only as a commit whose signature the host verifies as a named approver's, a commit the host records as pushed or merged by their account, a comment from their account, or a digest reply; "Any other answer line counts only from a commit that passes the test above". In CyberOS, decision rows are written by an agent's analyst session ("recorded by Claude (analyst)" in every DEC row read).
Fix: add a departure row, and say what makes a decision row count for the loop: for example the commit that adds it is verified as the approver's, or it is merged by the approver.

**M-4. DEC-304's "switchable in a repository" is left unmet for SDD, and the draft decides it is not needed.**
Place: D-047 boundary ("stays open for SDD's kit (§9)"); §3 "The module switch", **Remains open**; §9 point 3 ("Not decided here, and not needed for the first release: … what off means for SDD's repository part").
Evidence: DEC-304: "every CyberOS module is standalone and switchable, in a repository and in the app". DEC-329: the first release holds two "complete" modules, and the module core is "of DEC-304". "Not needed for the first release" is a product decision that no row records.
Fix: ask it as a question in batch 2, with options (for example: the kit has no repository switch in the first release; or a kit setting that turns its scheduled workflows off), or record it as a P with "Stephen to confirm".

**M-5. Proposals 2 and 8 should be questions, and batch 2's reason for not asking them is wrong.**
Place: §5 proposals 2 and 8; §9 point 2; batch 2 line 16 ("each has one reading that the records already lean to").
Evidence: proposal 2 goes further than DEC-304 ("hides its screens and stops its jobs") and U-41 A, so the records lean to the narrower reading. It also stops approvers' complete project exports while SDD is off. v0.5 U-04 A and D-014 give approvers that export, and the draft adds no qualifying clause on them; R-40's residual admits it. Proposal 8 makes a connected repository's loop depend on the installation being reachable. DEC-334 (3) ("the truth … work without CyberOS") and DEC-304 ("standalone") lean the other way, and the proposal itself says "It makes a connected loop depend on the installation being reachable".
Fix: move both to batch 2 as U-49 and U-50 with options and trade-offs, and add the qualifying clause on U-04 and D-014 if proposal 2 is kept. Proposals 6, 12 and 18 can stay as confirmations; see L-20 for proposal 6.

**M-6. D-062 decides part of U-45 and cites rows that do not say it.**
Place: D-062 row ("EVOLVE runs in two repositories before the first release … The loop is proven by full rounds that the tooling runs, not by rounds a person runs by hand"; "The round run by hand … proves nothing"), cited as "(U-43; DEC-329)"; §3 "Pilots", second bullet.
Evidence: U-43 (batch 1 Q13) names only vietlott as the second pilot. DEC-329 says "a second pilot" and "one full round run by hand, to shape the tooling", and nothing on what counts as proof. Batch 2 Q2 option C ("vietlott installed and set up only") has vietlott run no round, which contradicts the row as written.
Fix: mark these sentences P and say they apply under U-45 A or B, or move them into U-45's options.

**M-7. DEC-307 is restated as open where D-060 overrides it.**
Place: §3 "Modules", **Remains open** ("Folders and version lines for new modules in this repository come by the first revision after the release (DEC-307)").
Evidence: D-060 (U-40 A, DEC-334 (10), recorded after DEC-307) puts `evolve/` in this repository for the first release; §10 item 15 adds `evolve` to `repository.governed` before it.
Fix: "DEC-334 answer 10 brings `evolve/` before the release; for other modules, DEC-307 stands."

**M-8. DEC-329's "review" stage of the loop has no place in D-049 and no criterion.**
Place: D-049; §3 "The round" (audit, verify, fix, combine, close, batch); AC-EVO-03.
Evidence: DEC-329 says "tooling that runs the loop of audit, verification, fix, review and merge". For a standalone project the draft's batch merges on CI green (D-056 table, "Alone") with no review. Only CyberOS gets C-37's independent agent review.
Fix: say what "review" is (for example an independent agent review of every batch pull request, as A4.3 does for releases), or say that "verification" is DEC-329's review and why. Add a criterion.

**M-9. Circuit breakers and spending triggers are missing from the text and the criteria.**
Place: §3 "Circuit breakers"; AC-EVO-06; AC-EVO-07; D-055 boundary.
Evidence: §3 drops "a repair lane fails in two rounds in a row" (C10 L123). AC-EVO-06 says "each circuit breaker acts as D-053 says" but tests only (a), (b), void rounds, a step failing twice and more than 20 rounds without a batch. It does not test breaker (c) (L122), a week above twice the recent average (L123, A8.4 L442, kept by D-055's boundary), unanswered questions (A9.26 L495) or the repair lane. AC-EVO-07 tests none of them either.
Fix: add the repair-lane breaker to §3, and add the four missing triggers to AC-EVO-06.

**M-10. "The project's owner" is undefined for a repository, so AC-EVO-07 and AC-EVO-13 cannot be built.**
Place: D-055 ("only the project's owner raises one"); §3 "Spending" ("An approver who is not the owner cannot"); §3 "Release" (turned on "by a merged change of the rules file" by "the owner"); AC-EVO-07 ("merged by the owner; the same change merged by another approver does not raise it"); AC-EVO-13.
Evidence: the strategy names approvers and the maintainer (A1 L135; A7.5 L389 "only the maintainer merges"). It has no "owner", and the draft does not say where the owner is named or how the runner checks a merge was by the owner. S is the organization owner, a different role.
Fix: define it, for example "the owner is the approver the rules file names as owner; the runner checks that the merge commit was made by that account".

**M-11. §10 omits constitution clauses the draft's product rules contradict, and §8 claims D-004 is unchanged.**
Place: §10 list; §8 ("AI has no authority (D-004); in EVOLVE it is likewise …").
Evidence: C-08 (l.27) and v0.5 §3 (l.142) say "AI has no admission, permission, approval or acceptance authority". Under D-056 ("Alone": "agents with CI green") agents merge batches into the main branch with no person, and under D-058 with release authority on they tag and publish. C-26 (l.60) asks "exactly one question … at a time", and says consequential execution needs "explicit authorization for the specific action and scope, or a standing authorization recorded by GOD". The loop queues questions and merges without a per-action authorization; §10 item 8 cites C-26 only for "silence is never approval". C-21 is under H-2.
Fix: add a qualifying clause that scopes v0.5 §3's sentence to SDD's records and gates (or state the conflict), and add C-08 and C-26 (and C-21) to §10 with what the revision must say.

**M-12. Batch 2 Q3 (U-46) states a wrong trade-off for option C.**
Place: questions-batch-2 Q3 C ("No rule changes"); draft §4 U-46 C ("No rule changes").
Evidence: draft §10 item 5 says that C-39 ("only under a human's direction and session authorization") must change for any scheduled start, whatever the account. C-37's first sentence covers only "the coding agent he directs". Option A also says each batch "waits for your approval", while C-37 asks for "an approval by a listed approver other than its author", which need not be Stephen. Neither option says who presses merge.
Fix: C: "C-39 still changes for scheduled starts; C-37 does not." A: "waits for a listed approver's approval (today Stephen)", and name who merges.

**M-13. U-44 option A leaves out the signals the stop rule needs.**
Place: batch 2 Q1 A and draft §4 U-44 A; against D-053 and AC-EVO-05.
Evidence: D-053 and AC-EVO-05 send the loop back to focused mode on "red CI on the main branch" and on a large merged feature. In the strategy that detection is event-driven work (A3.8 L245; A5 L340). Option A lists neither among what is provided nor among what is "not provided", and says "findings come only from audits and from what people write to the inbox".
Fix: say in option A that red CI on main and a merged large feature are detected (by a scheduled check), or drop them from D-053 and AC-EVO-05 under A.

**M-14. AC-MOD-05 depends on a permission grant that is not defined.**
Place: AC-MOD-05 ("is refused before S gives it permission"); §3 "Module publication" ("given permission"; "S gives no other reader permission, because no other reader exists"); D-048.
Evidence: nothing says what the grant is (a screen, a declaration entry, an operation), whether it ships in the first release, or that S holds it.
Fix: add one sentence to §3 "Module publication" naming the grant (for example an entry in the module declaration, changed only by a release) and who holds it. Mark it P.

**M-15. Whether `evolve` releases build candidates is undefined, and the name rule depends on it.**
Place: D-044 and D-035 clause; D-058; AC-EVO-13 ("passes the name check of AC-VER-01 for a module `evolve`").
Evidence: AC-VER-01 checks "a YEAR.MONTH other than the month the release's first candidate was built". `sdd/tools/release_names.py` line 45 sets candidates per module (`"kit": False`).
Fix: state whether `evolve` builds candidates. If it does not, say that its month is the month of the tag, as for the kit.

## Low

- **L-1.** §1 table, row 1: the `handoff/` folder is not in the tree at tag `v1.4.0` (`fedfda8`). It is at HEAD `b15e4aa`, two commits later (`6d85a17`). Fix: drop it or say "after the tag".
- **L-2.** §3 "Release", fourth bullet: "fix, feature or breaking (A4.2, L265)". L265 names patch, minor and major; the three levels are at L269. Fix: L269.
- **L-3.** §3 "Who does what": "one combine agent is the only one that pushes to the integration branch". A1 L139 lists exceptions (the orchestrator's state commits, scheduled jobs' incoming files). Fix: add "with the exceptions of A1".
- **L-4.** §3 "States": "nothing runs when stopped". A8.5 L446 lets the combine agent merge main and commit incoming files in the stopped state. Fix: name that exception, or list the change in the departure table.
- **L-5.** §3 "The round", step 6: the batch also opens "when the loop moves to maintenance mode, and at the start of a release" (L63). Batch 2 Q3 A's approval counts rest on the shortened rule.
- **L-6.** §3 "What runs the loop": "does not say what continues them when a CI job ends". The watcher that takes a released or expired lease does this (A1 L145; A5 L338; A9.4 L473). The "(P)" is the strategy's own rule; cite it as S.
- **L-7.** Two "(P)" items in §3 are missing from §5's list: "Which part belongs to a module (P)" and the watcher continuing rounds (P).
- **L-8.** §3's heading puts D-063 under "Modules and the module core", but D-063's text is in "Pilots, proof and the first release (D-062, D-063)".
- **L-9.** v0.5 l.530 ("Receives CyberOS's records or other modules") and l.546 (release exclusions, "other modules") are not qualified; only the D-028 row is. Fix: extend the D-028 clause to both.
- **L-10.** The clause on D-019 and D-023 does not name U-03 or C-23 (workstation inference, "Do not silently reroute … to a cloud model"), although EVOLVE runs on a cloud key in CI. Fix: one sentence scoping U-03 to the application's inference.
- **L-11.** Batch 2 Q3 cites DEC-332 for "that revision is the next thing track B waits on". DEC-332 does not say this; `release-1-plan.md` §2 and §3 do.
- **L-12.** Batch 2 Q5 calls C-18 and C-20 "the baseline's agent independence". They are constitution clauses (from v0.5 §6 and §8).
- **L-13.** §3 "Pilots" and proposal 19 cite DEC-307 for putting renaming of the release line after the release. DEC-307 forbids renaming rows, ids and approved files at the candidate, and says nothing about release lines.
- **L-14.** §1 "No full round has run in any project" rests on DEC-329. STRATEGY.md L5 says the plan "was distilled from the umlimator project". Fix: say "no full round of this plan, as written, has run", or name the evidence.
- **L-15.** AC-EVO-10 ("Records written by the previous package version") has no previous version at the first release. Fix: name a fixture written with an older schema version.
- **L-16.** AC-EVO-19 can be built only after U-45 is answered. Fix: rewrite it with the answer before the merge.
- **L-17.** Batch 2 Q4 (U-47) leaves out an option: tie a connected repository to an SDD project and use that project's membership (D-013), so S keeps no extra list.
- **L-18.** §9 point 7: what the hand-run round shows may change proposals 7, 10, 14 and 20 "before Gate 1". After acceptance these are baseline text, and a change needs a baseline revision. Say so.
- **L-19.** D-047's row puts "refuses its operations" under "(DEC-304; U-41)" without the P mark that §3 gives it. D-054's row has "next step boundary" without proposal 7. D-061's row has "and nothing else" unmarked.
- **L-20.** Proposal 6 is written into U-45 option A ("until the stop rule (two clean audits in a row, each with fewer than 5 low findings)"), so answering U-45 A also confirms proposal 6. Say so, or fold proposal 6 into U-45.
- **L-21.** §3 "Modes": "Bootstrap rounds … count toward no rule" is wider than C6 L74 ("do not count toward the switching or release rules").
- **L-22.** D-048 and AC-MOD-05: the stream keeps the actor of every event and is "never changed or removed", and S is made the grantor of a later module's read permission. This decides nothing about BRAIN, but DEC-330's pending item `brain-personal-data-law` bears on it; name it under R-41.

## Answers to the brief's specific questions

- **DEC-334 answers 1 to 13:** each is carried (U-31 to U-43; D-047 and D-050 to D-062). What is widened or unmarked is in H-1, M-5, M-6 and L-19.
- **DEC-302's CyberOS rules:** all four are carried (D-056 and §3 "In CyberOS"; D-058; D-051; D-063 for point 4).
- **Proposals marked "Stephen to confirm":** 2 and 8 should be questions (M-5). 6 can stay a confirmation but is embedded in U-45 A (L-20). 12 and 18 can stay confirmations. The D-022 clause (H-2), the kit's repository switch (M-4) and D-062's proof sentences (M-6) also need a P mark or a question.
- **Batch 2 questions:** none is unnecessary; no row settles any of U-44 to U-48. U-46's option C has a wrong trade-off (M-12). U-44's option A is incomplete against D-053 (M-13).
- **BRAIN, OBSERVER and LUMI:** nothing goes beyond DEC-330, apart from the small design choices in L-22.
