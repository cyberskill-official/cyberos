---
id: REV-SDD-025
title: Revision v0.25 — change manifest (DEC-334 answer 14, DEC-335 answers 11 and 12 and DEC-336 stated; two tasks added to SDD-TEAM-01, one to SDD-DAY-01)
date: 2026-11-29
status: package candidate 1, the independent review of rounds 1 to 5 answered, DEC-336 included (§7); not approved
derives_from: DEC-334 (answer 14), DEC-335 (answers 11 and 12), DEC-336 (Stephen's four-role walk; the walk by people new to SDD gates the release; recorded on branch analyst/release1-tracks-2026-11-29), open item day01-new-people-walk; open items spec-debt-DEC-334, spec-debt-DEC-335 (PRG rows of DEC-334 and DEC-335), team01-owner-letter (PRG-2465, list in PRG-2466), team01-full-proof-views (PRG-2413), team01-counts-spec (PRG-2463); review finding EV1-04 of the SDD-VER-01 delivery review (sdd/records/evidence/ver/gate2-review-delivery-1-2026-11-28.md); finding EV1-07 of the SDD-TEAM-01 delivery review (sdd/records/evidence/team/gate2-review-ec2f1fea5-2026-11-29.md)
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/revision-v025-2026-11-29 (local only)
---

# Revision v0.25 — what DEC-334 and DEC-335 settle for SDD

Two spec debts are open (`spec-debt-DEC-334`, `spec-debt-DEC-335`), and while spec debt is open no gate verdict row can
be recorded (REC-AUDIT-002 F-07; PRG-2473). This revision states them, so that the Gate 2 verdicts of SDD-VER-01 and
SDD-KEYS-01 can follow its Gate 1, and so that SDD-TEAM-01 can be finished and offered to its Gate 2 (DEC-335 answer 12:
"a revision, its Gate 1 and a build precede the Gate 2 of SDD-TEAM-01").

Unlike revision v0.24 this revision is not restating only: DEC-335 answers 11 and 12 change what full separation shows
and does, so SDD-TEAM-01 gains two tasks (T-TEAM01-11, T-TEAM01-12), and the full-separation promise of REQ-TEAM-11 and
AC-TEAM-03 is restated first, as answer 12 asks. DEC-336 then moves the walk by people new to SDD out of SDD-DAY-01's
Gate 2: T-DAY01-11 becomes Stephen's own four-role walk and T-DAY01-14 is added for the people walk, which gates the
release. It adds no requirement or criterion, no other task than T-TEAM01-11, -12 and T-DAY01-14, and no work package.

What DEC-334 and DEC-335 decide for EVOLVE, the module core and baseline v0.6 (DEC-334 answers 1 to 13 and 15, DEC-335
answers 1 to 10) is not spec debt of this specification: it waits for baseline v0.6 and the revision after it. Neither
open spec-debt item covers it (their rows name only REQ-VER-04, and REQ-TEAM-11, AC-TEAM-03 and ADR-013 point 3).

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.17. REQ-VER-04: a refused shell tag is deleted and pushed again, so only accepted `apps-v` tags count as published. REQ-TEAM-01: who counts among S and GOD holders. REQ-TEAM-04: the full-separation exceptions for the role letter and for which run awaits a proof. REQ-TEAM-11 and AC-TEAM-03: the same two exceptions. REQ-J05-08 and AC-61: "no proof by the evidence reviewer of that time" read as "no proof that counts". REQ-DAY-11 and AC-DAY-09: Stephen's four-role walk before SDD-DAY-01's Gate 2, the people walk before the candidate is frozen; §17's DEC-314 Q3 sentence. §16: the departures from baseline v0.5 AC-TEAM-03 and R-33 by DEC-335, and from U-27 A and AC-DAY-09 by DEC-336 | §2 |
| `sdd/plan/plan.md` | version 0.22 (derives from spec v0.17). §1: the release bullet, the freeze after T-DAY01-14. §6 rows 61, 70, TEAM-03, TEAM-05, VER-01 and DAY-09. §19 "Order": -11 and -14. §20 "Mechanism": the refused shell tag. §21: criteria, "Mechanism", "Order" and "Residual risks" | §2 |
| `sdd/plan/adr/ADR-013-team-size-review-rules.md` | status and derives_from lines; point 3: the two exceptions to "verbatim" in full, what the views read, the reviewer condition and the one function the views call; "Consequences": the exceptions named | DEC-335 answers 11 and 12 |
| `sdd/tasks/tasks.md` | version 0.22 (derives from spec v0.17, plan v0.22). §1 row "v0.25 package". §29: the authorization sentence, T-DAY01-11 restated, T-DAY01-14 added, the phase close. §30 intro: the authorization of T-VER01-04's restated part. T-VER01-04: the refused shell tag, AC-VER-01 for the shells, two files. §31: the intro and authorization sentence, T-TEAM01-08's file check qualified, T-TEAM01-11 (with the counting case of REQ-TEAM-01) and T-TEAM01-12 added, the phase close | §2 |

Not changed: `sdd/constitution.md`, `sdd/plan/architecture.md`, ADR-001 to ADR-012, the baselines, `docs/**`, `app/**`,
`sdd/tools/**`, and every requirement, criterion, plan row and task not named above. Each changed passage carries the mark
"SPEC v0.17", "plan v0.22", "tasks v0.22" or "revision v0.25".

## 2. Each item, what the text now says, and where

| Item | Decided | Spec | Plan / ADR | Tasks |
|---|---|---|---|---|
| spec-debt-DEC-334 (answer 14; EV1-03 of the SDD-VER-01 review) | A shell tag the name check refused, a candidate tag included, is deleted by the repository owner and pushed again as a refused release tag is (DEC-325), each deletion recorded; so the `apps-v*` tags in git, which are the shells' published list, hold only accepted tags and a refused candidate never fixes a build's name | REQ-VER-04 | §20 Mechanism | T-VER01-04 (work, files) |
| EV1-04 of the SDD-VER-01 review (low) | AC-VER-01 for the shells named in a deciding check | — | — | T-VER01-04 (deciding check) |
| spec-debt-DEC-335 (answer 11), team01-owner-letter | The plain-words rule wins: every database sentence that reaches a screen names the organization owner in the glossary's words, the full-separation sentence included, in one migration; codes and outcomes unchanged | REQ-TEAM-04, REQ-TEAM-11, AC-TEAM-03 | rows 70 and TEAM-03; §21; ADR-013 point 3 | T-TEAM01-11 (new) |
| spec-debt-DEC-335 (answer 12), team01-full-proof-views | In every case a run awaits a proof while the version naming it has no proof that counts (`counted_proof`), so in full separation a recorded proof that does not count no longer leaves the run with no control and no queue item: the current evidence reviewer who did not create the run, a newly designated one included, is offered both; Gate 2's choice of proof unchanged | REQ-J05-08, REQ-TEAM-04, REQ-TEAM-11, AC-61, AC-TEAM-03 | rows 61 and TEAM-03; §21; ADR-013 point 3 (its last sentence, which the build did not follow, now states what is to be built) | T-TEAM01-12 (new) |
| team01-counts-spec | S and a GOD holder count as anyone else does: when they are or were members, or when they are declared on the package | REQ-TEAM-01 | row TEAM-05 (ADR-013 point 1 already states the build) | T-TEAM01-11 (the test renamed, a declared non-member S case) |
| DEC-336, day01-new-people-walk | While Stephen works alone (DEC-283) he walks the four roles himself on a fresh test installation, each walk recorded; that walk passed is what SDD-DAY-01's Gate 2 asks; the walk by CyberSkill people new to SDD (no guides, observed) moves to before the release candidate is frozen and gates the release | REQ-DAY-11, AC-DAY-09, §17 (DEC-314 Q3), §16 | row DAY-09; §19 Order | T-DAY01-11 (restated), T-DAY01-14 (new), §29 authorization and phase close |

## 3. Choices that are the analyst's

- **team01-counts-spec.** REQ-TEAM-01's clause "S and a GOD holder count only when they are or were members" contradicted
  its own sentence before it (a declared human counts, member or not). Baseline v0.5 §4 says "like anyone else", and
  `team_case` counts every declared human; `docs/guide/member.md` already says so. The clause is restated to the baseline
  and the build. The alternative, excluding a declared S who was never a member, would make a package look smaller than
  the people who worked on it, which D-045 counts.
- **Two tasks, not one.** DEC-335 answer 11 asks for "one migration" for the words; answer 12 is a separate behaviour. They
  are two tasks with a migration each, so each commit carries one task (REC-AUDIT-002) and each can be reviewed alone.
- **Row TEAM-03's "no edited line".** The words of answer 11 change sentences that `tests/assessments.test.ts` (a file of
  row TEAM-03) pins (`only S` of `designate_evidence_reviewer`), and answer 12 changes a full-separation outcome. The row
  now allows exactly those two kinds of edit, each listed with its line in the completion row, and no other.
- **Which role words.** The glossary's "Organization owner" entry replaces both the letter S and "release authority"
  (`app/src/ui/terms.ts` line 28; plan §16), and `record_release` says "not the release authority (S)". Answer 11's
  "the role letter is replaced by the glossary's words" therefore covers both words of that entry: T-TEAM01-11 replaces
  both, and row 70's database check matches what that entry's `replacedTerms` matches (`tests/capabilities.test.ts`
  line 82 is an expected pin change).
- **The reviewer condition in full separation.** Offering the control to "the current evidence reviewer who did not
  create the run" would offer it again to an evidence reviewer whose own proof does not count (for example because they
  submitted the version). Baseline v0.5's three-or-more row keeps them from proving that version, so the control and the
  item are not offered to them; row 61's test checks both sides.
- **The resume view's mixed-case point** (EV1-07's low: who may prove from `proof_write_rule`'s case, whether the run is
  awaited from the version's) is not restated: with `counted_proof` read in every case it only matters for a run named
  by packages in different cases, and no decision covers it. It stays with `team01-wording-lows` for the 2026-12 review.

## 4. Not taken into this revision

- **Baseline v0.6** (DEC-334 answers 1 to 13 and 15, DEC-335 answers 1 to 10): EVOLVE, the module core, the switches.
  They are baseline matters, then a revision of their own (sdd/plan/ops/release-1-plan.md, track B).
- **The baseline's AC-TEAM-03 and R-33.** The two exceptions this revision makes depart from baseline v0.5 §9 AC-TEAM-03
  and R-33's mitigation; spec §16 records the departure under DEC-335, and baseline v0.6 carries it into the baseline's
  own text.
- **The baseline's U-27 A and AC-DAY-09.** Baseline v0.5 has people new to SDD walk before SDD-DAY-01's Gate 2 (U-27 A,
  AC-DAY-09: "fixed and walked again before Gate 2"), and its §4 collapse sentence ("checked by the first-session walk"),
  R-25's mitigation and R-28's residual risk lean on that walk. DEC-336 moves it to before the candidate is frozen; spec
  §16 records the departure from all five, and baseline v0.6 carries it.
- **`keys-reset-serving-interval`** (PRG-2413): no decision; the 2026-12 monthly review.
- **`ver01-shell-part`**: the shell part of T-VER01-04 is still decided with SDD-APPS-01's Gate 2; this revision only
  states what that part must do about a refused tag.
- **`constitution-c21-c23-cloud`**, the constitution's custody line: a constitution revision, as REV-SDD-024 §4 says.
- **Review lows** of the five packages: the 2026-12 monthly review.

## 5. Facts checked (2026-11-29, on `impl/first-wave` ecd6c8be4)

- `sdd/tools/release_names.py` lines 23 to 29: for apps, published is every `apps-v*` tag in git;
  `app/apple/scripts/set_version.sh` line 29 reads `git tag -l 'apps-v*'` (EV1-03 of the SDD-VER-01 review).
- `app/supabase/schema.snapshot.sql`: `assessment_refusal`'s full branch "nobody can record assessments (S designates
  one)."; `designate_evidence_reviewer` "only S (organization admin) designates the evidence reviewer (DEC-073)"; the
  other sentences with the letter S in the functions PRG-2466 lists.
- `app/tests/assessments.test.ts` lines 150 and 151 match `/ERR_FORBIDDEN: only S/`; `app/tests/ui/team_wording.test.ts`
  line 26 holds the full-branch sentence in `FULL_VERBATIM`.
- `delivery_view` takes the awaited proof from `run_reviewer_proof` in `full` (snapshot comment "0132 … the proof awaited
  as before"); `resume_view`'s proof item likewise; `can_prove` is `awaited is null` and the write rule; `counted_proof`
  in `full` takes the newest proof that `generation_proof_assessor_ok` accepts.
- `record_proof` in `full` refuses only the run's creator (through `proof_write_rule`), so a newly designated evidence
  reviewer can record a second proof of the same run, which `counted_proof` then counts.
- `team_case` counts every `contributions.human_id` and `submission_declarations.human_id` (ADR-013 point 1).
- Baseline v0.5 (`docs/product/baseline-v0.5.md`, "Who counts"): "S and a GOD holder count only when they are or were
  members, once each, like anyone else; or are declared on any revision or delivery of the package".

## 6. Path to governing (one-person mode, REV-SDD-018 §3)

1. An independent agent reviews this package against DEC-334, DEC-335, the baseline and the code (C-37's reviewer, high
   effort); its findings are answered in §7 before Stephen is asked.
2. Stephen reads this annex and the diff: `git diff ecd6c8be4 <package commit> -- sdd/specs sdd/plan sdd/tasks`.
3. Gate 1 names the package commit, scope SDD-TEAM-01 (widened by T-TEAM01-11 and -12), SDD-VER-01 (T-VER01-04
   restated) and SDD-DAY-01 (T-DAY01-11 restated, T-DAY01-14 added; DEC-336 takes effect only with this Gate 1), in one-person mode with Stephen's override of C-11; his words are recorded.
4. The analyst records that the package states the debts (`resolves:` for spec-debt-DEC-334, spec-debt-DEC-335,
   team01-owner-letter's text, team01-full-proof-views' text and team01-counts-spec), the agent pushes the branch, opens the
   pull request and merges on the checks; Stephen tags `gate1-v025-<commit>`. Then `manifests-under-v025`: whether the
   recorded manifests of SDD-VER-01 and SDD-KEYS-01 still stand (neither package's delivered text changes here except
   T-VER01-04's shell part, which neither manifest offers). It also opens `pending:baseline-v06-team-exceptions` owner
   analyst due baseline v0.6 acceptance: the baseline's AC-TEAM-03 and R-33 restated to the two exceptions, and U-27 A,
   AC-DAY-09, the §4 collapse sentence, R-25's mitigation and R-28's residual risk to DEC-336 (spec §16).
   `day01-new-people-walk` (DEC-336, owner Stephen, due before the candidate is frozen) is already open; T-DAY01-14
   closes it. DEC-336's row (with PRG-2476) is on the package branch by the merge of analyst/release1-tracks-2026-11-29
   (4dbb06036).

Until the verdict names the package commit, `status.py --check` on this branch reports the approved files as edited;
that is expected for a package candidate.

## 7. Review history

**Round 1** (independent agent, high effort, on draft 7f0580563): 2 high, 3 medium, 7 low, 2 nits. All fixed in the next
commit:

| Finding | Answer |
|---|---|
| H1 the glossary entry replaces "release authority" too | T-TEAM01-11 replaces both; row 70 matches the entry's `replacedTerms`; §3 corrected; `capabilities.test.ts` pin listed |
| H2 the control would be offered again to a reviewer whose own proof does not count | REQ-TEAM-04, AC-61, AC-TEAM-03, ADR-013 point 3 and T-TEAM01-12 exclude them; row 61's test checks both sides; `tests/ui/team_review_condition.test.ts` added to T-TEAM01-12's files |
| M1 promises of unchanged outcomes and unedited suites left unqualified | tasks §31 intro, T-TEAM01-08, ADR-013 "Consequences", plan §21 residual risks now name the exceptions |
| M2 the departure from baseline v0.5 AC-TEAM-03 and R-33 not recorded | spec §16 sentence; §4 line |
| M3 the restated part of T-VER01-04 had no authorization sentence | tasks §30 intro |
| L1 what `run_reviewer_proof` still does | ADR-013 point 3 and T-TEAM01-12 |
| L2 `profile_catalog_default.test.ts` | added to T-TEAM01-11's files |
| L3 what row 70's database check reads | named: `raise exception` messages and string literals returned into a view; `bootstrap_load` (command-line only) excluded, `bootstrap_load_view` checked |
| L4 REQ-TEAM-04's exception list | "and which run awaits a proof" added |
| L5 REQ-J05-08's first sentence | "without a proof that counts" |
| L6 row VER-01 for the shells | the shell cases and `set_version.sh`'s refusal message |
| L7 derives_from | the SDD-TEAM-01 delivery review added |
| N-1 `team_counting.test.ts` comment and a declared non-member S | in T-TEAM01-11, with row TEAM-05 named |
| N-2 the historical T-STATE01-06 note | left as it is, by the reviewer's own advice |

**Round 2** (the same reviewer, on draft 2 f8934e938): 1 medium, 5 low. All fixed in draft 3:

| Finding | Answer |
|---|---|
| M-R2-1 the reviewer condition worded five ways, and it would also refuse a member who proved by direct request before being designated | one wording in REQ-TEAM-04, AC-61, AC-TEAM-03, ADR-013 point 3 and T-TEAM01-12: "whose own proof of that run, recorded as the evidence reviewer of its time, does not count for that version" (the assessor of `run_reviewer_proof(run)`); row 61's test adds the earlier direct-request case |
| L-R2-1 the views' rule not named as one function | T-TEAM01-12: one function gives "offered to this actor for this version", called by `can_prove` and `resume_view`'s proof item; `record_proof` still accepts that reviewer's direct request; `tests/team_proof_rule.test.ts` added with its line-3 claim corrected |
| L-R2-2 row 61 named team_review_condition as new | "a new file tests/team_full_proof_views, and added cases in the existing tests/ui/team_review_condition (not a row TEAM-03 file)" |
| L-R2-3 team_counting's test name and line-3 comment; row TEAM-05 | T-TEAM01-11 renames the test at line 106 and corrects line 3; row TEAM-05 gains the declared non-member S case |
| L-R2-4 manifest §1 and §2 and tasks §1 behind the text | brought up to date |
| L-R2-5 the baseline's AC-TEAM-03 and R-33 not tracked | §6 step 4 opens `baseline-v06-team-exceptions` |

**Round 3** (the same reviewer, on draft 3 11135d44a): 0 medium, 2 low. Both fixed in draft 4:

| Finding | Answer |
|---|---|
| L-R3-1 the condition named only the newest such proof (`run_reviewer_proof`) | the general rule in the same words in all five places: "not to an evidence reviewer who recorded, as the evidence reviewer of its time, a proof of that run that does not count for that version (any such proof)"; the single function checks every such proof |
| L-R3-2 ADR-013 point 3 said who may record in full was the current evidence reviewer | "(in full, any current member but the run's creator; the views offer the control only to the current evidence reviewer)" |

**Draft 5** (after round 3, not yet reviewed): DEC-336 (Stephen's "A") added. T-DAY01-11 restated to Stephen's four-role
walk on a fresh test installation (recording, SHA-256, fix and walk again kept); T-DAY01-14 added for the walk by people new
to SDD, after the release candidate, gating the release, not SDD-DAY-01; §29's authorization sentence and phase close;
plan §6 row DAY-09 and §19 "Order"; REQ-DAY-11, AC-DAY-09 and §17's DEC-314 Q3 sentence; spec §16's second departure
(baseline v0.5 U-27 A and AC-DAY-09); this manifest's §1, §2, §4 and §6.

**Round 4** (the same reviewer, on draft 5 f2ac9fdd1): 0 medium, 6 low, 1 nit. All answered in draft 6:

| Finding | Answer |
|---|---|
| L-R4-1 the departure left out baseline v0.5 §4's collapse sentence, R-25's mitigation and R-28's residual risk | spec §16, §4 above and §6 step 4 name all five |
| L-R4-2 plan §19's environments and risks sentences still put the people walk before the Gate 2 | qualified "(T-DAY01-14, before the candidate is frozen; plan v0.22)"; R-28 adds Stephen's walk as the check before the Gate 2 |
| L-R4-3 T-DAY01-14 depended on DEC-307 | "a release candidate built (DEC-305 naming), before the freeze" |
| L-R4-4 nothing in the plan held the freeze to the walk | plan §1's release bullet: the 1.0.0 candidate is frozen only after T-DAY01-14 passed; T-DAY01-14 says so |
| L-R4-5 DEC-336's row was not on the package's line | analyst/release1-tracks-2026-11-29 (6adcefe82) merged with a signed merge commit, 4dbb06036 |
| L-R4-6 the opening paragraph still said "no other task" | "no other task than T-TEAM01-11, -12 and T-DAY01-14" |
| N the tour question in row DAY-09 and T-DAY01-11 | both keep it for both walks, so row and task agree; no change |

**Round 5** (the same reviewer, confirmation on draft 6 990c75893): 0 medium, 2 low, 1 nit, all answered in package candidate 1 (manifest §1 and tasks §1 name plan §1; plan §19 says the people walk is on a fresh test installation built from the candidate). No finding of medium or higher is open.
