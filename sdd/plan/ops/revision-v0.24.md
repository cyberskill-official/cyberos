---
id: REV-SDD-024
title: Revision v0.24 — change manifest (restating the spec debts of DEC-318, DEC-320, DEC-321, DEC-323, DEC-324 and DEC-325 and the text gaps of the five builds)
date: 2026-11-28
status: package candidate 1 for Gate 1 in one-person mode; not approved; the independent review answered in two rounds (§7)
derives_from: DEC-318, DEC-320, DEC-321, DEC-323, DEC-324, DEC-325; open items keys01-text-gaps (PRG-2277), apps01-files-gap (PRG-2280), apps01-nonadmitted (PRG-2281), team01-display-name-example and team01-report-already-bound (PRG-2326), team01-upgrade-test-column (PRG-2330), team01-trace-count (PRG-2334), team01-plan-rows-81-84 (PRG-2344), ver01-published-source (PRG-2359), ver01-refused-release-tag and ver01-shell-release-build (PRG-2360), day01-text-gaps (PRG-2395)
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: rev/v0.24-2026-11-28 (local only)
---

# Revision v0.24 — restating what was decided and built since revision v0.23

Five work packages were built under revisions v0.22 and v0.23 (SDD-KEYS-01, SDD-APPS-01, SDD-TEAM-01, SDD-VER-01,
SDD-DAY-01). Building and reviewing them, and the security audit of 2026-11-28, left sentences in the approved subject that
no longer read as decided: six decisions of Stephen's that the text does not state yet, and gaps the builds reported where
the text was silent, named a thing that does not exist, or said something other than what could be built. A gate verdict
waits while spec debt is open (REC-AUDIT-002 F-07), so the Gate 2 of each of the five packages follows this revision.

This revision restates. It adds and removes no requirement, criterion, plan row or task, adds or widens no work package,
and asks Stephen no new question: the two questions it needed are answered (DEC-324, DEC-325).

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.16; the constitution line names v0.10 as adopted (DEC-316) and the custody line the tag `baseline-v0.5-accepted` as made. REQ-AI-07, AC-07, REQ-AI-13, AC-57, REQ-KEY-06: the reservation of a request the server sent on the organization's key. REQ-KEY-11, AC-75: the required cost estimate. REQ-KEY-08: `keys reset` is a guarded write. REQ-APP-03, AC-76: a signed-in account that is not admitted. REQ-DAY-10: one of the three held words was on no screen. REQ-VER-04: what published means, a shell's release, a refused release tag. REQ-TEAM-04: the proof that counts in full separation. REQ-TEAM-05: who is refused the review bundle and how; a report whose bytes the project already holds. REQ-TEAM-06: what the count counts | §2 |
| `sdd/plan/plan.md` | version 0.21 (derives from spec v0.16; constitution v0.10 adopted). §6 rows 07, 57, 74, 75, 76, 81, 84, KEY-01, TEAM-05. §20 "Mechanism": published, a refused release tag, a shell's release. §21 R-35: the upgrade test's comparison | §2 |
| `sdd/plan/adr/ADR-010-provider-keys.md` | status and derives_from lines; points 2, 4, 5 and 6, one clause or sentence each (the log and diagnostics, the sent request's reservation, the estimate, `keys reset`, the deny-list pattern) | DEC-318, DEC-323, DEC-324; keys01-text-gaps |
| `sdd/plan/adr/ADR-011-application-shells.md` | status and derives_from lines; point 4, one sentence (`form-action` on `/auth/shell/finish`); point 7, one clause (candidate tag, the shell's release) | apps01-files-gap; pull request #584 |
| `sdd/plan/adr/ADR-012-turn-notices.md` | status line; point 5: `nodemailer` is MIT-0, not MIT | day01-text-gaps |
| `sdd/plan/adr/ADR-013-team-size-review-rules.md` | status and derives_from lines; point 3, two sentences restated (the proof that counts in `full`); point 5, the display-name example and the already-bound report; point 7, who is refused the review bundle, which trace carries the count, and what the count counts | DEC-321; team01 items |
| `sdd/tasks/tasks.md` | version 0.21 (derives from spec v0.16, plan v0.21). §1 row "v0.24 package". T-KEYS01-03 and T-APPS01-01 file lists; T-KEYS01-04, -05, -07; T-APPS01-01's check; T-STATE01-03; T-VER01-01; T-TEAM01-04 (work and check columns) | §2 |

Not changed: `sdd/constitution.md`, `sdd/plan/architecture.md`, ADR-001 to ADR-009, the baselines, `docs/**`, `app/**`,
`sdd/tools/**`, and every requirement, criterion, plan row and task not named above. Each restated passage carries the
mark "SPEC v0.16", "plan v0.21", "tasks v0.21" or "revision v0.24", so the diff and a search for the mark agree.

## 2. Each item, what the text now says, and where

| Item | Decided or built | Spec | Plan / ADR | Tasks |
|---|---|---|---|---|
| spec-debt-DEC-318 | S adds a cloud profile with an estimated cost per request above zero; it is stored as paid with it; a profile added before the rule takes one first (migration 0121 stops until each has one) | REQ-KEY-11, AC-75 | row 75; ADR-010 point 5 | T-KEYS01-04 |
| spec-debt-DEC-323, spec-debt-DEC-324 | A request the server sent on the organization's key settles at its estimate when the provider answered or the outcome is not known; it is released when the provider refused it with an error or it never reached the provider (address not resolved, connection refused, TLS check failed); every other failed send counts; a request sent again reserves again. A cancellation and an end of admission while the server holds the request also settle (as built, migration 0134) | REQ-AI-07, AC-07, REQ-AI-13, AC-57, REQ-KEY-06 | rows 07, 57 and 74; ADR-010 point 4 | T-KEYS01-05, T-STATE01-03 |
| spec-debt-DEC-321 | In full separation the proof that counts is chosen as before (the newest proof whose assessor passes the checks; that proof's verdict then decides), plus one check: not by the run's creator. The sentence that named "the newest by the evidence reviewer of its time" as the only one judged, and "the older is never counted", is removed | REQ-TEAM-04 | row TEAM-05; ADR-013 point 3 (two places) | T-TEAM01-04 (work and check columns) |
| spec-debt-DEC-320 M-1, ver01-published-source | Published: for the SDD application and the kit, a tag whose release-workflow run ended in success, read from the run list; for the shells every `apps-v*` tag. No "release list" is read | REQ-VER-04 | §20 Mechanism | T-VER01-01 |
| spec-debt-DEC-320 M-2, ver01-shell-release-build | A shell's release is the tag `apps-vYEAR.MONTH.BUILD` on the promoted candidate's commit and builds nothing; builds are archived from candidate tags | REQ-VER-04 | §20 Mechanism; ADR-011 point 7 | — |
| spec-debt-DEC-320 M-4, spec-debt-DEC-325, ver01-refused-release-tag | A release tag that was refused and published nothing is deleted by the repository owner with his bypass and pushed again, each deletion recorded; a tag that published a release never moves | REQ-VER-04 | §20 Mechanism | T-VER01-01 |
| team01-plan-rows-81-84 | A member who is not the current approver is refused `ERR_FORBIDDEN`, the approver of a package in another case `not_one_person_case`, a person who is not a current member of the project (S and a GOD holder included) as not found; the same for the record and for the review bundle | REQ-TEAM-05 | rows 81 and 84; ADR-013 point 7 | — |
| team01-display-name-example | The whole-word rule stands; the example that contradicted it is replaced | — | ADR-013 point 5 | — |
| team01-report-already-bound | A report whose exact bytes the project already holds gets no new upload; the form refuses it and asks for a new file | REQ-TEAM-05 | ADR-013 point 5 | — |
| team01-upgrade-test-column | The upgrade test compares each flag table's rows on the installation's own columns and checks that every earlier decision's `team_label` is null (one existing expectation edited, outside row TEAM-03's list) | — | §21 R-35 | — |
| team01-trace-count | The count is of verdicts recorded with case one or two, shown or not; a manifest counts its export's scope, a trace the revision it traces; only `trace_revision` carries the count | REQ-TEAM-06 | ADR-013 point 7 | — |
| keys01-text-gaps (1) | T-KEYS01-03 needed one migration for the screen's read function | — | — | T-KEYS01-03 files |
| keys01-text-gaps (2) | A request cannot be refused `member_keys_not_allowed`: withdrawal deletes the member keys, so a request created afterwards takes the next source and one created before ends `key_unavailable` | — | row KEY-01 | — |
| keys01-text-gaps (3) | A key that cannot be read is no journal entry: the server's log names the slot and key version, and the installer's diagnostics names the rows whose version its configuration lacks | — | ADR-010 point 2 | — |
| keys01-text-gaps (4) | `keys reset` is a guarded write, refused while a recovery is in progress; it runs once the restore has ended and before the application serves | REQ-KEY-08 | ADR-010 point 6 | T-KEYS01-07 |
| keys01-text-gaps (5) | The release deny-list refuses a set value of the key-encryption configuration names, not the bare name | — | ADR-010 point 6 | T-KEYS01-07 |
| apps01-files-gap | Five files T-APPS01-01 needed and did not list; every answer of `/auth/shell/finish`, and no other page, names the shell's callback scheme in `form-action` | — | ADR-011 point 4 | T-APPS01-01 files |
| apps01-nonadmitted | A signed-in account that is not admitted is handed over and exchanged as any other; admission and memberships unchanged, protected actions refused as in the browser | REQ-APP-03, AC-76 | row 76 | T-APPS01-01 check |
| day01-text-gaps (a) | `nodemailer`'s licence is MIT-0 | — | ADR-012 point 5 | — |
| day01-text-gaps (b) | "Organization administration" was on no screen; its exception is removed all the same | REQ-DAY-10 | — | — |

## 3. Choices that are the analyst's

Where no decision of Stephen's settles an item, the text is restated to what was built, reviewed and merged, because the
build is the only reading that the approved criteria, the tests and an independent review have already met:

- **apps01-nonadmitted.** AC-76 and T-APPS01-01 named a test for a non-admitted account without its answer. The built
  answer is the browser's (REQ-APP-03 "the same admission and membership checks as in the browser", REQ-ACC-01
  "authentication is separate from admission"). Refusing the hand-over instead would make the shell stricter than the
  browser and would stop a person waiting for admission from seeing the waiting statement.
- **Published and a shell's release** follow `release_names.py` as merged in pull request #584; the review kept both
  open only because the text named a release list that does not exist. DEC-320 kept the items open and decided neither,
  so the restated sentences cite the build, not DEC-320.
- **The count** counts by the recorded case, not by the sentence shown. Counting only labelled verdicts would hide a
  two-person Gate 1 that ran as in full separation from the very count D-045 added to make small-team verdicts visible.
- **The other team, keys and day items** restate one sentence each to the build, with no alternative that changes what a
  person can do.

## 4. Not taken into this revision

- **`constitution-c21-c23-cloud`** (PRG-2242): amending C-21 and C-23 is a constitution revision adopted only by Stephen
  (C-31), due before any cloud profile or member key in CyberSkill's own installation, not before a Gate 2.
- **`day01-text-gaps` (c)** and **`e2e-base-failures`** (PRG-2396): the local stand-in lacks `add_catalog_profile`; that
  is a test fault, not a sentence of the approved subject.
- **The DEC-324 code** (`dec324-not-sent-fix`): the text states the decision; the build is the implementer's, with its
  review, before the Gate 2 of SDD-KEYS-01.
- **`ux-pinned-wording-review`** (DEC-296): closed in the records by DEC-314 Q5 and T-DAY01-09, no text change.
- **Review lows** of the five packages and **`audit-hardening-notes`**: the 2026-12 monthly review.
- **Two things this revision's review found beside the text** (§7, L-7 and L-11), recorded as open items for the
  2026-12 monthly review, not restated: in full separation `delivery_view`'s awaited proof with `can_prove`, and
  `resume_view`'s proof item, still read `run_reviewer_proof`'s choice while the gate counts `counted_proof`'s
  (ADR-013 point 3 says both go through `counted_proof`); and neither the runbook nor REQ-KEY-08 says how the
  application is kept from serving between the end of a recovery and `keys reset`.
- **The constitution's custody line** still says the tag `baseline-v0.5-accepted` is to follow; it changes only with a
  constitution revision.

## 5. Facts checked (2026-11-28, on `impl/first-wave` 79eea0605)

- `sdd/tools/release_names.py` lines 23 to 29 define published per module and the shell's release as stated in §2.
- `app/supabase/schema.snapshot.sql`: `team_size_verdicts` counts `decisions` by `team_label->>'case'`, by project in the
  archive, by package in the task and review bundles, by revision in `trace_revision`.
- `app/supabase/migrations/0123_independent_review.sql`, `independent_review_names`: whole words, both sides reduced to
  runs of letters and digits; its own example is "Ann" against "Annabel's agent".
- `app/src/ui/IndependentReviewForm.tsx` line 40: the refusal of a file already in the project.
- `app/supabase/migrations/0134_cloud_spend_if_charged.sql`: `cloud_result` settles before `cloud_job_refusal`;
  `cloud_fail` settles the charged reasons; a cancel and an admission end settle a job the server holds.
- `app/src/domain/keys.ts` line 122: a key that cannot be read is written to the server's log by slot and version.
- `sdd/tools/sdd_release.py` line 107: the deny-list pattern is `PROVIDER_KEY_ENCRYPTION_KEY_(V<n>|CURRENT)` followed
  by a set value.
- `sdd/plan/ops/runbook.md` line 64 already says `keys reset` is refused while a recovery is in progress.
- `export_review_bundle` and `record_independent_review` refuse alike: not found for a person who is not a current
  member, `ERR_FORBIDDEN` for a member who is not the approver, `[team:not_one_person_case]` for the approver of a
  package in another case (the review's reading of the snapshot and of tests/api/review_bundle).
- `generated_scope_proof` and `counted_proof` take the newest proof whose assessor passes
  `generation_proof_assessor_ok`; that proof's verdict then decides.
- `trace_submission` adds each verdict's label and the independent-review records, and no count.
- Migration 0121 adds the check that a cloud profile has an estimate and stops while one lacks it.
- `app/src/middleware.ts` line 29 chooses, and `app/src/security/headers.ts` writes, the callback scheme into `form-action`
  for every answer of `/auth/shell/finish` and for no other page.
- `app/installer/diagnostics.mjs` lines 31 to 46: the key check names rows only when the configuration names a version.

## 6. Path to governing (one-person mode, REV-SDD-018 §3)

1. An independent agent reviews this package against the decisions and the code (C-37's reviewer, high effort); its
   findings are answered in §7 before Stephen is asked.
2. Stephen reads this annex and the diff: `git diff 09257379b <package commit> -- sdd/specs sdd/plan sdd/tasks`.
3. Gate 1 names the package commit, scope SDD-KEYS-01, SDD-APPS-01, SDD-TEAM-01, SDD-VER-01 and SDD-DAY-01 (no package
   added or widened), in one-person mode with Stephen's override of C-11; his words are recorded.
4. The analyst records that the package states the debts (`resolves:` for each spec-debt item and each text-gap item of
   §2), the agent pushes the branch, opens the pull request and merges on the checks; Stephen tags `gate1-v024-<commit>`.

Until the verdict names the package commit, `status.py --check` on this branch reports the approved files as edited;
that is expected for a package candidate.

## 7. Review history

**Round 1** (independent agent, high effort, on draft 5cf90e9ba; every restated sentence tried against its decision and
against the code): 1 high, 7 medium, 12 low, 2 nits. All answered in this package:

| Finding | Answer |
|---|---|
| H-1 T-TEAM01-04's check column still asked for the behaviour DEC-321 removed | restated with the work column |
| M-1 DEC-324's default ("a refused redirect and any failure the server cannot place count") was not stated | REQ-AI-07 names both; ADR-010 point 4 and row 07 use the form "settled unless" |
| M-2 AC-57, row 57 and T-STATE01-03 still released a refused result's reservation without limit | each now points a request the server sent on the organization's key to the sent-request rule |
| M-3 "an older proof that passes" could be read as its verdict | the four places say the assessor checks choose and the chosen proof's verdict decides |
| M-4 the review bundle's refusals disagreed across spec, ADR-013 point 7, rows 81 and 84 and the code | all state the three answers; point 7 restated |
| M-5 "and in diagnostics" held for one case only | ADR-010 point 2 says what the log and the diagnostics each name |
| M-6 "until S gives it one" named an action nobody built | REQ-KEY-11 says what migration 0121 does |
| M-7 definitions cited to DEC-320, which decided none | cited to the build of pull request #584 |
| L-1 to L-6, L-8 to L-10, N-1, N-2 | fixed as proposed (citations, DEC-325's full wording, row KEY-01, the membership rule, the section number, the ADRs' derives_from and status lines, `trace_revision` alone carries the count, the `form-action` sentence in ADR-011 point 4, this manifest's §1) |
| L-7 in full separation two views still read `run_reviewer_proof`'s choice | not restated: an open item for the 2026-12 monthly review (§4) |
| L-11 the interval between the end of a recovery and `keys reset` | not restated: an open item for the runbook (§4) |
| L-12 the constitution's custody line | noted in §4 |

**Round 2** (the same reviewer, on draft d497f82b5): every round 1 finding closed except L-7, L-11 and L-12, kept as
open items by agreement (§4); the reviewer withdrew the part of L-8 about T-TEAM01-06. New: 2 low, 2 nits, all answered
in package candidate 1: R2-L-1, ADR-010 point 2 now says the diagnostics names rows only when its configuration names a
key-encryption key version; R2-L-2, ADR-011 point 4 now says every answer of `/auth/shell/finish` and cites
`middleware.ts`; the two §2 rows that lagged the text and two line references in §5 are corrected. The reviewer found no
fix that goes beyond restating and none of the old phrases left in the subject.

## 8. Package candidate 1 (2026-11-28)

Commit `31bee1e35b46a5e9aa2281db6d7ab697b0ca8d06` on `rev/v0.24-2026-11-28` (local only), from
`analyst/release-tag-2026-11-28` 09257379b, which carries `impl/first-wave` 79eea0605 with DEC-324 and DEC-325. Subject
SHA-256 at that commit (`git show <commit>:<path> | shasum -a 256`):

| File | SHA-256 |
|---|---|
| `sdd/specs/sdd-first-gui/spec.md` (v0.16) | `ae2621cb933cf748ed911f0298dd88e4e3959fa608f6bad2bcaaa946337f9ad5` |
| `sdd/plan/plan.md` (v0.21) | `4130e32a43125447e0236050f252ddda7d38a6c0987ae9a242daffb25f62ba4f` |
| `sdd/tasks/tasks.md` (v0.21) | `2bfb962ed225bb86fce6de7fc337f1d1c7c2a7c9fc71162170201aff869c623c` |
| `sdd/plan/adr/ADR-010-provider-keys.md` | `a647835f1bf56e88468a8d39fc06319597a3db1aa040a0ab8f03c29e8029d6d6` |
| `sdd/plan/adr/ADR-011-application-shells.md` | `e062b47c5f443a17c42a8b49ea3bb33e086210b63ea5cef3cec5c33d7d618824` |
| `sdd/plan/adr/ADR-012-turn-notices.md` | `e2a2e2c985970403f67ac633d87f39f36921bb0e8c422c67ddff6e11284f7e28` |
| `sdd/plan/adr/ADR-013-team-size-review-rules.md` | `e97b32cb08130237a67323daa604938c315cb323be1d2002dffb026f4017d196` |

The diff Stephen reads: `git diff 09257379b 31bee1e35 -- sdd/specs sdd/plan/plan.md sdd/plan/adr sdd/tasks`. The
application code, the tools and the constitution are unchanged by it.
