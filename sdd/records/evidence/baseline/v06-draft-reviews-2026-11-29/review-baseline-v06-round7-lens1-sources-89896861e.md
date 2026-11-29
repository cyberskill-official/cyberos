# Agent review — not a human review, not an approval

Round 7, lens 1 (the draft against its sources), of the independent agent review of baseline v0.6 (draft) and questions batch 2.

Head commit: `89896861e` (branch `claude/baseline-v06-draft-96718f`). I changed no file in the repository, committed nothing, pushed nothing, wrote no record row, ran no precheck or test suite, and fetched nothing.

Checked: `docs/product/baseline-v0.6-draft.md` (all 1092 lines); `sdd/plan/ops/questions-batch-2-2026-11-29.md` (all 147 lines); `sdd/plan/ops/questions-batch-1-2026-11-29.md` (all 87 lines); `git diff 02013d77e 89896861e` (both files); the round-6 report; `sdd/records/decisions.md` rows DEC-302, DEC-303, DEC-304, DEC-305, DEC-307, DEC-310, DEC-328 to DEC-334, and DEC-103, DEC-105, DEC-107, DEC-108, DEC-112, DEC-248, DEC-283 as cited; `/Users/anhtrinh/Projects/auto-evolve-strategy/STRATEGY.md` in full (550 lines); `docs/guide/kit.md` l.7, 14, 179, 200, 202, 204, 214, 218 and the section headings; `sdd/tools/kit.py` l.1-25, 44-62; `sdd/tools/release_names.py` l.38-50; `sdd/sdd.toml` l.86-93; `app/vercel.json`; `sdd/constitution.md` C-02, C-04, C-06, C-08, C-09, C-21, C-22, C-26, C-33 to C-39, C-41; `sdd/records/standing.md` l.155-162, 255-262; `sdd/plan/ops/release-1-plan.md` headings and l.33-41; no `evolve/` directory in the worktree; a search of `app/supabase/migrations` and `app/src` for a module table or switch (none); vietlott `origin/main` at `9f84d16`: `.evolve/STRATEGY.md` l.3, `.evolve/rules.md` l.20-26, 105-112, 140-145, 230-234, 254-258, `.evolve/handoff.md` current-state block.

Not checked: `sdd/plan/ops/evolve-digest-2026-11-29.md` (not authority); `docs/product/baseline-v0.5.md` and the draft's v0.5 clauses (the other reviewer's lens); the specification.

Apart from the findings below, every strategy line the two files cite supports its claim, and the quotations are exact (A10.1 L506's three forms; A8.4 L442 "name a new limit for the week"; L5; L153; A10.10 L515 on the author field). The kit statements match `kit.py` and `kit.md`. The §1 repository and vietlott facts hold. DEC-334 (1) to (13), DEC-302's four CyberOS rules, DEC-304, DEC-329, DEC-330 and DEC-331 are carried without being misstated or widened. Batch 2 matches §4 in options and recommendations. The eight confirmations agree in §5, §9 point 2 and batch 2.

## Status of round 6's medium findings

| Round 6 | Status at `89896861e` |
|---|---|
| M-1: AC-EVO-17 showed "off" on screens that are hidden while EVOLVE is off | Settled. D-061 (l.103), §3 "Off" (l.670-673) and AC-MOD-02 (l.926) show "off" in the module list on the organization screen. AC-EVO-17 (l.947) no longer lists it, and deliveries are refused while off. The reconciliation of DEC-334 answers (4), (11) and (12) is stated openly. No new problem. |
| M-2: U-45 A denied the deploying merge of bootstrap's batch into vietlott's main | Settled. U-45 A in both files (§4 l.767; batch 2 l.57-64) and AC-EVO-19 (l.949) now ask for bootstrap's batch merged by a person (A10 L511; A4.7 L311). D-058's deploy bullet (l.618-625) states A4.7's first-batch exception. New detail: the text says "a person" merges where the source says the maintainer (L-1 below). |
| M-3: only an approver's answer releases a pause, but nothing tied the decision row to an approver | Settled. §3 (l.586-589), proposal 25 (l.874-876), D-057 (l.99) and AC-EVO-12 (l.942, with the negative case) all require the row to name an approver of the project's roles as the one who answered. This agrees with C10 L124 and D-053. No new problem. |

## High

None.

## Medium

**M-1. U-44 A leaves three of the strategy's scheduled jobs in neither list, while its trade-off says findings come only from audits and from what people write to the inbox. "Everything else in the strategy stands" keeps all three running.**

Place: §4 U-44 option A (l.766) and batch 2 Q1 A (l.27-40); §3 "The loop", "Remains open" (l.351-353); the departures table's closing sentence (l.711-712); §9 point 1 (l.988-989).

What is wrong: option A lists what the tooling runs and what is "not provided": feature lanes, the fitness loop, fuzzing and corpus runs, triage, hotfixes and pulling a release. The strategy schedules three more jobs that write findings to the inbox:
- the weekly dependency and upstream check ("a new version is an inbox finding", A10 step 11 L516; A5 L333);
- the bench on each push to main ("a slowdown beyond the tolerance … is an inbox finding", L516; A5 L334);
- monthly mutation testing in maintenance mode (A9.2 L471; L516; A7.4 L379). Option A includes only the check on each batch.

None of the three is in option A's lists or in §3's U-44 list. So under the draft's own sentence (l.711-712) all three stand. That makes option A's trade-off, "findings come only from audits and from what people write to the inbox, and nothing reacts to a new issue by itself", wrong on the first point. The strategy also has no path for people to write to the inbox: the writers in A5 L336 and A7.5 L397 are signal jobs, triage and fuzz agents and the orchestrator.

This matters beyond wording. The dependency and upstream check reads outside input (A7.4 L379). A project with such a job must use a state branch that only the job's wrapper token can push to (A7.5 L383). The draft leaves this open as "on the integration branch or a state branch" (l.373-374). Option B's trade-off counts "more scheduled jobs that spend" against B, so the number of jobs is one of the things that separate A from B. §9 point 1 also promises a departures row for each part U-44 leaves out, and no such row can be written for these three.

Two texts that disagree: U-44 A (l.766; batch 2 l.36-38) and the closing sentence of the departures table (l.711-712), read with STRATEGY.md A10 step 11 L516 and A9.2 L471. The owner is told A has fewer spending jobs than it does. An implementer must guess whether to build the three jobs and whether a state branch is required.

Evidence: STRATEGY.md A5 L333-336, A7.4 L379, A7.5 L383 and L397, A9.2 L471, A10 step 11 L516; draft l.351-353, 373-374, 711-712, 766; batch 2 l.27-40.

Fix: in U-44 A, in both files and in §3 "Remains open", put each of the three in the list of what runs or in the "not provided" list. A natural split: monthly mutation testing runs, while the dependency and upstream check and the bench are "not provided". Reword the trade-off to "findings come only from audits, the scheduled checks listed and the batch mutation check, and nothing reads outside input by itself".

## Low

- **L-1.** "A person merges it" in D-058's deploy bullet (l.620-622) covers both the first batch and every deploying batch while release authority is off. The source names the maintainer: the first batch "merges on … the maintainer's approval" (A4.7 L311), and it "waits for the maintainer" (A8.1 L420). Within the draft, the alone table equates the maintainer with "the approvers the rules file names" (l.549), while §3 maps "the strategy's word … the maintainer" to the one owner (l.513-514). Fix: write "an approver the rules file names merges it" in l.620-622. Change l.514 to say the owner holds the maintainer's rules-file merge, and that the approvers hold the rest of A1 L135's maintainer role.
- **L-2.** Under U-44 A, setup is provided and triage of issues is not. But A10 step 2 marks step 2 done only after "the one-off triage" has run (L507), and setup is done only when every step reads done or not applicable (L503). U-45 A asks vietlott for "setup and bootstrap complete". Fix: add to U-44 A that the one-off triage of step 2 is recorded as not applicable and step 2 is done without it.
- **L-3.** AC-EVO-20 (l.950) lets audits start once the rules file is merged and the CI gate and bootstrap are recorded done. A10 step 6 starts audits only after two later merges: the maintainer-merged pull request that sets the protected core tests, the mutation scope and the smoke commands, and then the first batch ("Audits start after it merges", L511). The criterion is weaker than its source, and U-45 A depends on that order. Fix: "No audit starts before bootstrap's batch has merged (A10, L511)".
- **L-4.** The strategy's update is a pull request that replaces the pinned copy and "updates the templates and checklist (A10.3) where the change needs it" (A12 L548). The draft's update pull request changes "only the pin and the installer" (l.415; D-051; AC-EVO-01). A template the project changed stays committed as it was. If a newer package's checklist lists a rule that template lacks, A7.2 L363 restores "the last reviewed version" of the template, and the gap is never closed. §9 point 4 names this case for workflow files only, and the departures table has no row for A12 L548. Fix: add a departures row for A12 L548, and add committed templates to §9 point 4's plan choice.
- **L-5.** DEC-303 says "The kit carries the table as a setting after 1.0.0, and EVOLVE reads the same table" (open item `kit-model-table`: "the table as a kit setting a project can change"). D-059 and §3 "Models" (l.636-638) have the EVOLVE package ship its own copy as the rules file's default. Beside SDD, a project that changes the kit's table would then have two tables. Fix: add "beside SDD, the defaults come from the kit's table setting once it exists (DEC-303)".
- **L-6.** §3 carries the strategy's rule that the loop works from "a dedicated identity … wherever the code host allows it" (l.388-390; A9.17 L486; A10.1 L506). U-46 C (Stephen's own account from CI) departs from that rule. So does vietlott's recorded choice to use no bot identity (`.evolve/rules.md` l.108-110), and vietlott is a pilot that moves to the package. Neither U-46 C's text nor §3 "Pilots" says so, and §9 point 1 foresees departures rows for U-44 only. Fix: in U-46 C, add that it needs an exception recorded in CyberOS's rules file (A8.3 L432). In §3 "Pilots", say whether vietlott keeps its exception.
- **L-7.** Proposal 7 makes a repository's stop instruction take effect at the next step boundary in every project. The strategy makes a narrowing instruction take effect at once (C9 L104; A8.3 L432). DEC-334 answer 4 and batch 1 Q4 A speak of switching the module off, not of an approver's stop instruction. The departures row (l.722) exists, but this changes what an approver's stop does, and the proposal is not marked "Stephen to confirm at acceptance". Fix: mark proposal 7 and add it to §9 point 2 and batch 2's count (nine). Or keep the stop instruction immediate, and make module off alone wait for the boundary.

## Answers to the brief's points

1. Decision rows, subsections and criteria against DEC-329 to DEC-334, DEC-302, DEC-304 and the batch-1 texts: nothing misstated, weakened or widened in D-046 to D-063. DEC-303's "EVOLVE reads the same table" is carried only as a copy (L-5). AC-EVO-20 is weaker than A10 L511 (L-3).
2. Strategy and kit statements: the cited lines and quotations hold. Rules kept by "Everything else in the strategy stands" collide with the draft in four places: the three unclassified scheduled jobs (M-1), the one-off triage of setup step 2 (L-2), A12 L548's update of templates (L-4), and the bot identity under U-46 C and in vietlott (L-6). "A person" stands where the source says the maintainer (L-1).
3. Premises: none false. EVOLVE is stated as a plan with no installer, runner or full round. No `evolve/` directory, the three release modules, the one package prefix, the six crons and the vietlott facts (plan 1.3.0, no lease, no scheduler, sessions by hand, agents through the maintainer's account, merges deploy, ceilings in agent runs) all hold.
4. Unmarked product choices and questions: U-44 A's trade-off misdescribes which jobs run under A (M-1). Proposal 7 changes what an approver's stop does and is not marked for confirmation (L-7). U-46 C omits that it needs a strategy exception (L-6). No question is unnecessary, and the recommendations follow from the stated trade-offs, with U-44's to be reweighed after M-1's fix.
5. BRAIN, OBSERVER and LUMI: nothing beyond DEC-330. D-046, D-048, §3 "Module publication", proposal 27 and §8 decide nothing about them.
