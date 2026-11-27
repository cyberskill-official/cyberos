---
id: REV-SDD-023
title: Revision v0.23 — change manifest (first-day use, release names, review rules by team size; baseline v0.5; package candidate 1)
date: 2026-11-28
status: package candidate 1 for Gate 1 in one-person mode (fdb14a18); not approved; Stephen's answers to Q1 to Q7 stated (DEC-314, to be recorded by the analyst); the independent review and its verifications answered (§13); constitution v0.10 proposed, adopted only by Stephen (C-31)
derives_from: DEC-301, DEC-305, DEC-308, DEC-309, DEC-310, DEC-313, DEC-314 (answers to Q1 to Q7) (baseline v0.5, docs/product/baseline-v0.5.md; readable deltas docs/product/baseline-v0.5-draft.md); open items baseline-v05-first-day (DEC-301), records-stale-2026-11 (PRG-2239)
owner: Stephen Cheng (answers given, DEC-314; constitution adoption, Gate 1); Claude (analyst, draft)
branch: rev/v0.23-2026-11-27 (local only)
---

# Revision v0.23 — first-day use, release names, review rules by team size (SDD-DAY-01, SDD-VER-01, SDD-TEAM-01)

Revision v0.23 carries accepted baseline v0.5 (DEC-313) into the approved subject: first-day use (D-038 to D-042, with D-043
stated beside D-045), release names (D-044 and the D-035 clause) and review rules that follow the team's size (D-045). It
builds on the v0.22 package (bc929d91, DEC-306) and takes spec v0.15, plan v0.20, tasks v0.20, criteria from AC-77,
requirements in §21 to §23, plan sections §19 to §21, ADR-012 and ADR-013, and tasks in §29 to §31. It adds three work
packages. It also restates **constitution v0.9 to v0.10** (C-06, C-07, C-11, C-12, C-32, C-34, C-35, C-36, C-40), which
the accepted baseline now contradicts; **a constitution revision is adopted only by Stephen's decision (C-31)**, so the
package needs his adoption beside its Gate 1. And it folds in the recorded debt `records-stale-2026-11` (PRG-2239): the
approved sentences that still call the release-key custody open now cite DEC-225 and DEC-242.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.15; derives from baseline v0.5 (extending v0.4, v0.3, v0.2); constitution line names v0.10 as proposed, v0.9 governing until adopted; custody tag baseline-v0.5-accepted (to follow). §1 REQ-SCOPE-07. §2 appended sentences on actors RV and E; appended notes on the matrix rows for member removal, exact-subject review, Gate 1, assessment and Gate 2; five rows added (S's removal, independent review, review bundle, the setting, one's own email notices). Appended sentences on REQ-ACC-07, REQ-J01-02, REQ-J01-05, REQ-J05-03, REQ-J05-08, REQ-J05-09. §4 one row. §5 four rows. §6 appended text on the Gate 1, assess and Gate 2 rows; five rows added. §8 REQ-EXP-03 one appended sentence (the manifest's `team_size_verdicts`). §13 four rows; REQ-UI-03 (1) names the count and Help; REQ-UI-04 gains Help and Example; REQ-UI-05 (5) and REQ-UI-06 one sentence each. §15 appended sentences on AC-03, AC-10, AC-41, AC-61, AC-DIST-04 and AC-DIST-07 (the last two the baseline's own); AC-77 to AC-84; a block with AC-DAY-01 to 10, AC-TEAM-01 to 06 and AC-VER-01 and 02 in the baseline's text. §16 three paragraphs (decided; DEC-314, Q1 to Q7 and by the analyst) and one sentence on the U-11 paragraph. §17 one row. §18 appended sentences on REQ-DIST-04 (key custody), REQ-DIST-05, -06, -08, -10, -12; REQ-APP-06 one sentence. New §21 REQ-DAY-01…12, §22 REQ-VER-01…05, §23 REQ-TEAM-01…11 | D-038 to D-045 and the clauses; DEC-301, DEC-305, DEC-308, DEC-309, DEC-313; DEC-225, DEC-242 |
| `sdd/plan/plan.md` | version 0.20 (derives from spec v0.15 and baseline v0.5; constitution v0.10 proposed). §2 three rows (ADR-012, ADR-013, ADR-009/011 qualified). §6 rows DAY-01 to DAY-10, TEAM-01 to TEAM-06, VER-01, VER-02, 77 to 83 and their note, and a reading of row DIST-04. §12 two sentences restated (key custody). New §19 (first-day), §20 (release names), §21 (team size): what each adds, what exists, mechanism, order, state rule, environments and what needs Stephen, residual risks R-22 to R-33 and the plan's own R-34, R-35 | D-038 to D-045; DEC-248; DEC-225, DEC-242 |
| `sdd/plan/adr/ADR-012-turn-notices.md` | new, proposed: one count, the setting, when a notice is sent, the content-free template, SMTP (DEC-314, Q1) and the installer's verification, the sent-notice record, no effect on acts | D-040; R-22, R-23 |
| `sdd/plan/adr/ADR-013-team-size-review-rules.md` | new, proposed: the case function and its locks, Gate 1, assessments and proofs, Gate 2, the independent-review record, the label and journal format v3, exports, the setting, removal, statements and codes | D-045, D-043; R-27, R-30 to R-33 |
| `sdd/plan/adr/ADR-009-self-hosted-distribution.md` | Decision 6 one appended sentence (release names and support); Context and Open, one clause each (key custody decided) | D-044, D-035 clause; DEC-225, DEC-242 |
| `sdd/plan/adr/ADR-011-application-shells.md` | point 7 one clause (`apps-v<YEAR.MONTH.BUILD>`, build number `BUILD.N`) | D-044 |
| `sdd/tasks/tasks.md` | version 0.20 (derives from spec v0.15, plan v0.20, baseline v0.5). §1 row "v0.23 package". T-DIST01-12 two clauses (custody decided); T-APPS01-03 one clause (tag form). New §29 SDD-DAY-01 (T-DAY01-01 to -13), §30 SDD-VER-01 (T-VER01-01 to -05), §31 SDD-TEAM-01 (T-TEAM01-01 to -10) | D-038 to D-045 |
| `sdd/constitution.md` | version 0.10, derives from baseline v0.5 for the restated clauses. C-06 and C-07 one sentence each (the D-014 and D-013 clauses); C-11 and C-12 restated by appended sentences to D-045; C-34, C-35, C-36, C-40 one clause or sentence each; C-32 a paragraph on how one-person mode and the product's rule relate (DEC-314, Q4); traceability rows. **Adopted only by Stephen's decision (C-31)** | D-045, D-006, D-013, D-014 clauses; DEC-283, DEC-285, DEC-308, DEC-313 |

Not changed: `sdd/plan/architecture.md`, ADR-001 to ADR-008, ADR-010, the baselines, `docs/**`, `app/**`, `sdd/tools/**`,
and every requirement, criterion, plan row and task not named above.

## 2. Where baseline v0.5 is stated

| Baseline v0.5 | Spec | Plan / ADR | Tasks |
|---|---|---|---|
| D-038 first-day use; no tour unless the walk fails twice | REQ-SCOPE-07, REQ-DAY-11, REQ-DAY-12 | §19 | T-DAY01-10, -11 |
| D-039 first-run panel; §3 "Arrangement by role and first run" | REQ-DAY-01 | §19 declared once, read model | T-DAY01-01, -02 |
| D-039 collapse by role; U-25 A; the starting table (P) | REQ-DAY-02 | §19 declared once | T-DAY01-01, -03 |
| §3 "Approved, being built" adds handoff and progress | REQ-DAY-03 | §19 read model | T-DAY01-01, -09 |
| D-040 count in frame and title | REQ-DAY-04 | §19 count; ADR-012 point 1 | T-DAY01-04 |
| D-040 email, off until configured, hourly, off switch, record, alert; U-23 B | REQ-DAY-05, REQ-DAY-06 | §19 notices; ADR-012 points 2 to 7 | T-DAY01-05, -06, -12 |
| D-029 clause (mail provider an optional account, verified, no default) | REQ-DIST-05 sentence, REQ-DAY-06 | ADR-012 point 5 | T-DAY01-06 |
| D-033 clause; AC-DIST-07 clause | REQ-DIST-08 sentence, AC-DIST-07 | ADR-012 | T-DAY01-12 |
| D-037 clause and push non-goal | REQ-APP-06 sentence, REQ-DAY-12 | — | — |
| §8 exclusion sentence (a notice is in scope, never decides) | REQ-SCOPE-07, REQ-DAY-06 | — | — |
| D-041 help, declarations, stage link, first-use link; signed-in only (P6) | REQ-DAY-07, REQ-DAY-08, REQ-UI-03 (1), REQ-UI-04, REQ-UI-05 (5) | §19 help | T-DAY01-07 |
| D-042 example; U-24 A; D-018 clause | REQ-DAY-09 | §19 help and example | T-DAY01-08 |
| Proposal 9 (three UX lows; "S designates" if Stephen lets pinned tests change) | REQ-DAY-10 (DEC-314, Q5) | §6 row 83 | T-DAY01-09 |
| U-27 A walkers; §10 item 4 | REQ-DAY-11 (DEC-314, Q3) | §19 environments | T-DAY01-11 |
| D-043 small teams said | REQ-TEAM-09 | §21; ADR-013 point 10 | T-TEAM01-07 |
| D-044 names; proposals 10 to 13 (12 confirmed, DEC-313) | REQ-VER-01, REQ-VER-04 | §20; ADR-009 Decision 6, ADR-011 point 7 | T-VER01-01, -02, -04 |
| D-044 notes' first line (P) | REQ-VER-02 | §20 | T-VER01-02, -03 |
| D-035 clause, U-28 A; "latest two minor versions" wherever said; AC-DIST-04 clause | REQ-VER-03, REQ-DIST-06 and -10 sentences, AC-DIST-04 | §6 row DIST-04 reading | — (contractual) |
| §10 item 5 (licence drafts, release tools) | REQ-VER-05 | §20 | T-VER01-05 |
| D-045 who counts; U-30 A; proposal 14 (confirmed) | REQ-TEAM-01 | §21; ADR-013 point 1 | T-TEAM01-01 |
| D-045 when decided; proposals 15, 22 | REQ-TEAM-02 | ADR-013 points 1, 3 | T-TEAM01-03, -04 |
| D-045 table, Gate 1 and Gate 2; D-006 and U-06 A clauses; §4 Gate 1, Gate 2 clauses; AC-10 clause | REQ-TEAM-03, REQ-J05-03, REQ-J05-09, §2 RV, §6 rows, AC-10 | ADR-013 points 2, 4 | T-TEAM01-03, -04 |
| D-045 assessments and proofs; §4 generated-scope clause; proposals 16, 17 | REQ-TEAM-04, REQ-ACC-07, REQ-J01-05, REQ-J05-08, §2 E, AC-41, AC-61 | ADR-013 point 3 | T-TEAM01-04 |
| D-045 independent review; proposals 18 (confirmed), 19; D-013 and §3 roles clauses | REQ-TEAM-05, §2 matrix rows (review, review bundle), AC-81, AC-84 | ADR-013 points 5, 7 | T-TEAM01-02, -10 (review bundle, DEC-314, Q7) |
| D-045 label; proposal 20 | REQ-TEAM-06 | ADR-013 points 6, 7 | T-TEAM01-03, -04, -06 |
| D-045 setting; proposal 21 | REQ-TEAM-07, §2 matrix row | ADR-013 point 8 | T-TEAM01-01 |
| D-014, J-01, AC-03 clauses; proposal 23 (confirmed) | REQ-TEAM-08, REQ-J01-02, §2 matrix rows, AC-03 | ADR-013 point 9 | T-TEAM01-05 |
| §3 U-04 paragraph and §6 D-027 "Does not change" clauses | REQ-TEAM-11; spec §18 intro unchanged (it cites v0.3) | — | — |
| Non-goal "any change to the gates" clause | REQ-DIST-12 sentence | — | — |
| §8 Not changed | REQ-TEAM-11, REQ-DAY-12 | — | T-TEAM01-08 |
| §9 AC-DAY-01 to 10, AC-TEAM-01 to 06, AC-VER-01 and 02 | §15 (verbatim block) | §6 DAY, TEAM, VER rows | §29 to §31 |
| §10 item 7 (constitution) | spec header, §16 | §21 environments | constitution v0.10 (Stephen adopts) |
| §11 R-22 to R-33 | — | §19 to §21 residual risks | T-TEAM01-08 (R-33) |
| DEC-310 (assistant later; help from declarations) | REQ-DAY-07 (generated from declarations) | §19 | — |

## 3. Existing text adjusted, and why

Additive except these sentences, each appended to the text it qualifies, as baseline v0.5 appended its clauses:

- **§2 actors RV and E; matrix rows for member removal, exact-subject review, Gate 1, assessment, Gate 2.** The baseline's
  §10 item 6 names them; each says "a member other than the approver" or "never a contributor or the submitter", which D-045
  makes the full-separation case only.
- **REQ-ACC-07, REQ-J01-05, REQ-J05-03, REQ-J05-08, REQ-J05-09; AC-10, AC-41, AC-61.** Named by §10 item 6: each states who
  must be a different person. REQ-J05-09's list is unchanged; the sentence says a missing independent review is a C-11
  condition at both gates.
- **REQ-J01-02, AC-03.** The D-014, J-01 and AC-03 clause: a case-lowering removal is S's.
- **§6 Gate 1, assess and Gate 2 rows.** They state who meets each condition.
- **REQ-EXP-03.** The manifest gains the named top-level field `team_size_verdicts` (D-045's "counts … in its first lines"); named there rather than under `extensions`, so it can be written first, and the recovery import, which reads only the fields it names, and AC-53 stay unchanged.
- **REQ-UI-03 (1), REQ-UI-04, REQ-UI-05 (5).** The frame gains the count and Help (D-040, D-041); the screen list gains Help and
  Example; the first-use link completes REQ-UI-05 (1) as D-041 says.
- **REQ-UI-06 (B, "nothing is removed").** This revision adds behaviour; without a sentence the requirement would read as
  forbidding it. The sentence says it binds the UX round and that the collapse keeps its reachability rule.
- **REQ-DIST-04, spec §16 U-11 paragraph, plan §12 (two places), ADR-009 (two places), T-DIST01-12.** `records-stale-2026-11`:
  they called the release-key custody open; DEC-225 and DEC-242 decided it. Each keeps its words and gains a clause.
- **REQ-DIST-05, -06, -08, -10, -12; REQ-APP-06; AC-DIST-04, AC-DIST-07.** The D-029, D-035, D-033, D-037 and non-goal clauses.
- **ADR-009 Decision 6, ADR-011 point 7, T-APPS01-03; plan row DIST-04.** "Semantic versions", "two minor versions",
  `apps-v<semver>`.
- **Headers.** Spec, plan and tasks cite baseline v0.5. The constitution's `derives_from` named baseline v0.2 since v0.2 and
  was never moved to v0.3 or v0.4; it now names v0.5 for the restated clauses and v0.2 for the rest.
- **Constitution C-06, C-07, C-11, C-12, C-32, C-34, C-35, C-36, C-40.** §5 below and Q4.

## 4. Questions for Stephen

Stephen answered all seven on 2026-11-27 and 28 (DEC-314, to be recorded by the analyst); the text that depended on each answer now cites "DEC-314, Qn". The questions stay here with their options as the record of what was weighed. Q6 and Q7 were added after the independent review of draft 1 (§13).

**Q1. Which mail path do email notices use?** The baseline leaves it to the plan (D-040 "Remains open"); it is asked because
it fixes what every customer must have.
- **A** SMTP with TLS, through one new dependency (`nodemailer`) in the application and the installer. Works with any mail
  provider a customer already has (their own, Google Workspace, a transactional service); one more dependency to audit.
- **B** One provider's HTTPS interface. No dependency; every customer must open an account with that provider.
- **C** Both. Widest choice; two paths to build, verify and test.
- **Recommendation: A.** Self-hosted customers bring their own mail. Depends on it: REQ-DAY-06, ADR-012 point 5, T-DAY01-05,
  -06.
- **Answered: A as recommended, Stephen 2026-11-28, DEC-314** ("Yes, SMTP only"). He asked about allowing both because CyberSkill uses Resend; Resend accepts SMTP, so one path serves it. The mail module keeps one sending function, so a provider's own interface is a later task (ADR-012 point 5).

**Q2. Which mail account serves the preview and CyberSkill's own installation?** An account, and possibly spend.
- **A** Google Workspace's SMTP (`smtp.gmail.com`) with an app password of a CyberSkill account you name (an existing one or a
  group address you can send as). No new account or fee if the account exists; Google's daily sending limit is far above need.
- **B** A transactional provider's account (free tier). Built for this; a new account, data processor and terms.
- **C** None before 1.0.0: email is tested only against the test sink and stays off in CyberSkill's installation.
- **Recommendation: A.** Depends on it: T-DAY01-12 (outside SDD-DAY-01's Gate 2), plan §19 environments.
- **Answered: CyberSkill's existing Resend account over SMTP, Stephen 2026-11-28, DEC-314** ("Our Resend account"), option B made concrete: `smtp.resend.com`, port 465 or 587, user `resend`, a sending-only API key as password that Stephen creates and puts into the preview's hosting himself, a verified domain; no agent sees the key; Resend receives the recipient addresses and that a notice was sent, nothing else.

**Q3. Who walks the first session (U-27 A)?** The baseline asks people new to SDD, one per role, before the Gate 2; only you
can name them.
- **A** CyberSkill staff not involved in CyberOS, three or four, about an hour each, on a test installation or the preview.
  Real newcomers; their time is CyberSkill's.
- **B** People outside CyberSkill (a friendly customer). The strongest evidence; needs access to a test installation and an
  agreement.
- **C** A mix: staff for member, approver and evidence reviewer; an outside person for the organization owner on a fresh
  installation.
- **Recommendation: A**, named by a decision row before T-DAY01-11. Depends on it: REQ-DAY-11, T-DAY01-11.
- **Answered: A as recommended, Stephen 2026-11-28, DEC-314**: CyberSkill people who have never used SDD, named by him in a decision row before T-DAY01-11.

**Q4. How does CyberOS's own one-person mode read beside the product's team-size rule?** Baseline §10 item 7 leaves it to you
at the constitution's adoption.
- **A** Keep one-person mode for this repository as it is: verdict rows carry `override:C-11 … override:C-40`, the status
  tool reads them, the independent agent review is the independent review; C-32 says the product uses a label, the
  repository its tokens. No tool change before 1.0.0; the records keep calling routine one-person verdicts overrides, which
  the product now calls a label.
- **B** Follow D-045 in the repository too: verdict rows carry `case:one-person independent-review:<ref>` instead of
  overrides, the status tool learns the tokens, overrides return to exceptions. Records and product say the same thing; one
  more `sdd/tools` change before 1.0.0.
- **Recommendation: A**, revisited when the records are tidied after the release (DEC-307). Depends on it: constitution
  C-32's v0.10 paragraph, C-35's last sentence, plan §21 environments.
- **Answered: A as recommended, Stephen 2026-11-28, DEC-314**: the repository's verdict rows keep the override tokens for now, the product uses the label; revisited when the records move into the application after the release (DEC-307).

**Q5. Does this round replace the three words DEC-296 held ("by S", "Admit", "Organization administration")?** DEC-296 kept
them until the December review because pinned tests outside `tests/ui` hold them; baseline proposal 9 takes "S designates"
only if you let those tests change. This round rewrites the designation screen (D-043) and the Organization screen's layout.
- **A** Yes, in T-DAY01-09: the pinned tests change with the words, and `ux-pinned-wording-review` closes with this package.
- **B** No: the words stay until the December review.
- **Recommendation: A.** Depends on it: REQ-DAY-10, AC-83, T-DAY01-09.
- **Answered: A as recommended, Stephen 2026-11-28, DEC-314** ("Yes, replace now"). This ends DEC-296's hold for the three words; the analyst records that with DEC-314.

**Q6. In the two-person case, what does "the other person is not a current member" block?** Baseline §4 says that if
the counted person who is not the approver "is not a current member … the gate is blocked"; it does not say what happens to
a review or assessment that person already recorded. Raised by the independent review (M8).
- **A** An act recorded while that person was a member counts after they leave; the gate is blocked only when an act of
  theirs (the required review, or assessments with no current designation) is still missing. Nothing already done is
  undone; a person can leave once their part is recorded.
- **B** The text read literally: the gate is blocked whenever the other counted person is not a current member, until they
  return or a GOD override stands in. Strictest; a departure after the work was reviewed still blocks the gate.
- **Recommendation: A.** Depends on it: REQ-TEAM-03, ADR-013 points 2 and 4, plan row TEAM-02, T-TEAM01-03, -04.
- **Answered: A as recommended, Stephen 2026-11-28, DEC-314** ("Yes, it counts").

**Q7. What does the outside independent reviewer receive?** The baseline says the person's own export, "the task bundle";
`export_task_bundle` serves only an approved revision, and the complete project archive (draft 1's text) holds far more
than the subject. Raised by the coordinator's ruling on the review.
- **A** A narrow *review bundle* of the exact subject only: before Gate 1 the revision in any status with its digest; before
  Gate 2 the delivery version with its declarations, declared evidence list and digest; exported only by the approver of a
  one-person package. Gives the reviewer the subject and nothing else; one more task (T-TEAM01-10) and a criterion (AC-84).
- **B** The complete project archive and the delivered output, as drafted first. No new export; hands an outsider every
  revision, decision and review of the project.
- **Recommendation: A.** Depends on it: REQ-TEAM-05, the §2 and §6 rows, AC-84, ADR-013 point 7, plan row 84, T-TEAM01-10.
- **Answered: A as recommended, Stephen 2026-11-28, DEC-314** ("Only the reviewed item"): the review bundle carries only the item under review with the digest the review cites.

## 5. Choices that are the analyst's, not Stephen's

Each is in the package as written; approving Gate 1 accepts them, and any can change before it.

1. **Three work packages**, with D-043's statement (AC-DAY-10) in SDD-TEAM-01, since it is generated from the team-size
   declaration.
2. **Who counts, as data** (REQ-TEAM-01): every membership whose end is unset or later than the package's creation, plus the
   humans of `contributions` and `submission_declarations` of the package.
3. **The label as one field of the verdict** (`decisions.team_label`, written for every new verdict, shown only for one and
   two people) and the journal's format v3 (ADR-013 point 6).
4. **Codes in the message** (`[team:<code>]`) carried to the API answer as `reason`, rather than a new error mechanism.
5. **`counted_proof`** beside `run_reviewer_proof`, used only in the one- and two-person cases; in the full case every check, refusal and wording is today's, and Gate 2 adds only fixed re-checks (submitter, declared human, run's creator); designations are read at the record's time.
6. **Lock order**: the writers of membership (`add_member`, `appoint_approver`, `remove_member`, S's removal) and of non-member declarations (`declare_contribution`) are ordered against the gates' locks; `submit_delivery` needs none, since its declared humans are already members (draft 1's share lock dropped).
7. **The independent review's slip guard** matches the actor's email address and account identifier as text and their display name as whole words, ignoring case; a gate counts, and its label names, the newest valid review.
8. **The work handed to the independent reviewer**: now Q7, answered A (DEC-314): the review bundle.
9. **Exports' "first lines"** as the manifest's first field, `team_size_verdicts`, written first by the zip builder.
10. **My work's decision items** show the case the coming gate will apply.
11. **S's administration screen** lists each higher-case package by identifier and reason, never its title (coordinator's ruling); members see titles on the People tab.
12. **The setting and the form's places**: the setting on the Organization screen's Projects tab; the form in the revision's
    "Before approval" and on the delivery version (baseline "Remains open").
13. **The count** refreshed every 60 seconds while the page is visible, through `GET /api/v1/me/turn`; no Realtime.
14. **"Grown since the last notice"** read as greater than the count last kept for the person; the count advances only on a send, no growth, email off or an invalid address (`address_invalid`, one alert; the next growth tries again); at most one notice an hour per address; people taken in order of when they were last reached, each reached person's time advanced whatever the outcome; the verification digest a salted `scrypt` over all five mail values in one canonical form, the password included, never the password itself.
15. **The job runs every 15 minutes** so that "at most once an hour" never loses or long delays a notice (ADR-012 point 3); a notice goes within 75 minutes of the growth.
16. **Help and the example for every signed-in person** (baseline proposal 6; the waiting statement carries the Help link), replacing draft 1's admitted-only choice.
17. **`roles.ts`** as the roles' declaration, with four new glossary terms; role words for a member, a reviewer of the
    approver's work and a holder of the rule-override right.
18. **"No workstation profile is enabled"** in the collapse table read as none selected for any of the person's projects.
19. **Release month in UTC**; the kit's release build is its first candidate; the shells' build field `BUILD.N`.
20. **The operator-action line from the annotated tag's message**, refused when missing.
21. **AC-DAY-05's "requests the round adds (help, notice settings)"** read as this revision's additions, the parenthesis as
    examples (REQ-DAY-12).
22. **The three UX lows' readings** (REQ-DAY-10), "stage before the delivery review" in particular.
23. **Criteria AC-77 to AC-84** beside the baseline's, so states, authority and the added protected acts (the review bundle included) have deciding tests.
24. **Constitution C-06 and C-07 also restated** (the D-014 and D-013 clauses), beyond the seven clauses the brief named.
25. **The plan's own risks R-34 and R-35** continue the baseline's numbering.
26. **No new ADR for release names**: the mechanism is a check in existing tools; ADR-009 and ADR-011 are qualified.
27. **Manual and account tasks**: T-DAY01-11 (manual, Stephen names the people), T-DAY01-12 (manual, account, Stephen,
    outside the Gate 2).
28. **Order of the packages**: SDD-TEAM-01 merges first and alone; T-DAY01-01 depends on SDD-TEAM-01 merged; no SDD-TEAM-01 task depends on SDD-DAY-01; SDD-VER-01 is independent (coordinator's ruling, H3).
29. **The diagnostics' mail state** comes from a content-free state the notice job records in `installation_settings`, since diagnostics cannot see the hosting values.
30. **The label's check** is `team_label is null or (shape)`; the C-11 link is checked by the gates; the bootstrap load leaves it null (the recovery import inserts no decision rows; it records claims).
31. **A proof's case at write time** (`record_proof` takes only a run): the case of the packages whose latest undecided delivery version names the run; with none, or with such packages in different cases, the case of the project's current members; `counted_proof` decides at Gate 2 (ADR-013 point 3).
32. **The review bundle's answer** is built by its own `export_review_bundle_response`, its count is its package's verdicts, and the identifiers it may carry are listed in ADR-013 point 7.

## 6. Where the accepted baseline could not be carried as written

- **"Handing them the work is the person's own export (the task bundle)"** (D-013 and §3 roles clause). `export_task_bundle`
  refuses any revision that is not approved, so before Gate 1 no bundle exists, and a bundle never carries a delivery. Stated
  instead (DEC-314, Q7 A): a review bundle, a form of the least-necessary task bundle cut to the exact subject, exported by
  the one person (REQ-TEAM-05, T-TEAM01-10).
- **"Every export (complete project archive, task bundle, trace)"** and "the archive and the trace carry each
  independent-review record". The archive's manifest names a `trace.json` it does not contain, and it exports no override
  rows. Stated: the archive carries labels in its decision records and a new `independent_review` record type; the trace is
  the route, its screen and the bundle's `trace.json`. The missing `trace.json` is not changed here (a records item may want
  it).
- **"Counts … in its first lines".** The exports are JSON and zips; stated as the manifest's first field.
- **AC-DAY-03's tab title at zero** and **AC-DAY-02's "every signed-in screen" links to help** no longer deviate: draft 2 carries the number in the title at zero and gives help to every signed-in person (review M3, M4). Omitting the number at zero would need a baseline clause.
- **D-045 two-person "not a current member … blocked"** is ambiguous for acts already recorded: Q6, answered A (DEC-314).
- **"My work's decision items show these labels".** Those items are decisions not yet taken; stated as the case the gate
  will apply.
- **D-043 on S's screen "lists each package whose case is higher".** S has no content access (§3); each such package is listed
  by its identifier and reason, without its title.
- **"Apple's build field takes the build number"** (proposal 10). Apple needs a distinct build number per upload, and a build
  has several candidates; stated as `BUILD.N`.
- **AC-VER-02 "the notes of every release".** The kit generates no notes; it gains them (REQ-VER-02).
- **D-045 two-person "if that person is not a current member … the gate is blocked".** Applied where that person's act is
  needed and still missing (Q6 A): the review when the approver contributed, and the assessments (which need a designated,
  hence current, evidence reviewer). A two-person Gate 1 with no contribution by the approver is not blocked, as in full
  separation.
- **"At most once an hour" with "grown since the last notice"**: an hourly job with a 60-minute window loses or delays
  notices; the job runs every 15 minutes instead, keeping the hour per address (ADR-012 point 3).
- **The collapse table's "no workstation profile is enabled in any of the person's projects".** Enabling is a catalog act and
  selection a project act; read as none selected.
- **AC-DAY-05's parenthesis** (see §5 item 21): read so that SDD-TEAM-01's added requests do not fail it.
- **"Stage before the delivery review"** (proposal 9, from PRG-2227) is not described anywhere; read as the stage line from
  first submission to last assessment.

## 7. Conflicts and surprises found

- **Constitution and baseline.** C-11, C-12, C-34, C-35, C-36, C-40 and C-32 state the separation of today; baseline v0.5
  governs where they differ (constitution preamble). Restated in v0.10 for Stephen's adoption (C-31); until then v0.9 governs
  CyberOS's own process, and the product is stated by the specification.
- **One-person mode uses overrides where the product now uses a label** (Q4).
- **Refusals are prose.** Gate and assessment refusals reach the client as `ERR_*` plus prose; DEC-248 clause 4 asks a code.
  The team refusals carry codes; the existing ones are not reworded (AC-TEAM-03 keeps them unchanged).
- **The journal hashes every column of `decisions`** and its test fails on a column change, so the label is a new journal
  format and the migration and `journal.ts` must deploy together (R-35).
- **`record_proof` lets any member record a proof**; only the evidence reviewer's counts. Kept in the full case, so it does not
  change; in the one- and two-person cases a proof by anyone the case does not allow is refused and nothing stored (review H2).
- **`resume_view` is changed by both SDD-DAY-01 and SDD-TEAM-01**: SDD-TEAM-01 merges first and alone, and T-DAY01-01 replaces
  the view on top of T-TEAM01-04's version (ruling on H3).
- **`submit_delivery` does not lock the package**, but every human it declares must already be a current member, so it cannot
  change the counted people; draft 1's share lock is dropped (review L1).
- **Full-separation wording is pinned by tests and parsed by `app/src/ui/stage.ts`** (`tests/gate2.test.ts`, `tests/assessments.test.ts`), so the full case keeps today's checks and sentences verbatim (review H1).
- **No version check reads month or counter**, but every regex already accepts `YEAR.MONTH.BUILD`; the installer records the
  release only in its report and compares migrations, so nothing in the application or database changes for D-044.
- **DEC-311's standing staging authorization** covers only SDD-KEYS-01 and SDD-APPS-01; these packages' pushes need their own.
- **Custody tag** `baseline-v0.5-accepted` is not yet made (open item `baseline-v05-tag`, DEC-313); the spec's custody line
  names it as v0.22 named its tag.
- **T-APPS01 not built**: the shells' version part of T-VER01-04 waits on T-APPS01-03.

## 8. Facts checked (2026-11-27/28, on rev/v0.23-2026-11-27 at 440b5f2b)

- Schema snapshot: `gate1_approve`, `gate2_accept`, `acceptance_blockers_unscoped`, `assessment_refusal`, `record_assessment`,
  `record_proof`, `run_reviewer_proof`, `generation_proof_assessor_ok`, `delivery_view`, `record_review`,
  `record_submission_review`, `remove_member`, `add_member`, `declare_contribution`, `designate_evidence_reviewer`,
  `submit_delivery`, `export_project_archive`, `export_task_bundle`, `org_admin_view`, `resume_view`; tables `decisions`
  (immutable), `journal`, `memberships`, `org_policy`, `installation_settings`, `users` (email, display name, admitted at),
  `object_bindings`. Newest migration 0112.
- `app/src/ops/journal.ts` (format v2, all columns); `app/src/domain/errors.ts`; `app/src/ops/alerts.ts`; `app/vercel.json`
  (four crons); `app/installer` (`FIELDS`, commands install, upgrade, restore, diagnostics, recover-owner; dependency `pg`
  only); `app/src/ui/{terms,steps,Shell,Tabs,load,StageLine}`; `app/src/app/{page,layout}.tsx`; no `/help`; no mail code.
- `sdd/tools/kit.py` `VERSION_RE`, `sdd_release.py`, `kit_release.py`, `release_notes.py`, the two release workflows,
  `app/installer/preflight.mjs` and `cli.mjs`; `docs/legal/**` and `docs/guide/{operator,kit-maintainers}.md` version lines.

## 9. Not changed

The two gates, their subjects, order and conditions; attribution; the GOD role, its limits and the override list; DEC-073;
every rule on a project of three or more with the setting off. The nine stages. Sign-in (D-015), member keys (D-036), the
shells (D-037) except their version form. The architecture file and ADR-001 to ADR-008 and ADR-010. Every task of §2 to
§28 except the two clauses named in §1.

## 10. Path to governing, and what follows Gate 1

1. Stephen answered Q1 to Q7 (DEC-314); an analyst session records DEC-314 with the words of §4, and records that Q5 ends
   DEC-296's hold for the three words; the text already cites DEC-314.
2. An independent agent reads the draft branch with the lessons of REV-SDD-022 §9 in its brief; its findings are fixed and
   verified before a package candidate is named here.
3. **Stephen adopts constitution v0.10 by a decision row (C-31)** whose subject cell begins `CONSTITUTION v0.10 — ADOPTED` (the form `sdd_docs.py` reads), naming its SHA-256, before or with the verdict.
4. Gate 1 verdict by Stephen naming the package commit, scope SDD-DAY-01, SDD-VER-01 and SDD-TEAM-01, in one-person mode with
   the gate tokens and the overrides C-32 names (constitution v0.9 or v0.10 as adopted, Q4); the row resolves
   `baseline-v05-first-day` and `records-stale-2026-11`, and `ux-pinned-wording-review` on Q5 A.
5. The agent pushes the branch, opens the pull request and merges on the checks; Stephen tags `gate1-v023-<commit>`.
6. Implementer sessions take §29 to §31, one branch per package; SDD-TEAM-01 first and merged alone (R-33, H3), then SDD-DAY-01; SDD-VER-01 at any time. The mail account, the notice values
   in hosting, the walkers and every database push keep their own authorizations; none is given by Gate 1.

Until the verdict names the package commit, `status.py --check` on this branch reports the approved files as edited; that is
expected for a package candidate. Stephen reads this annex and the diff: `git diff 440b5f2b1 fdb14a181 -- sdd/specs sdd/plan/plan.md sdd/plan/adr sdd/tasks sdd/constitution.md`.

## 11. Package candidate 1 (2026-11-28)

Commit `fdb14a1819f8d39ac64aacd0e3ec39e0e72b6630` on `rev/v0.23-2026-11-27`, from 440b5f2b1 (which carries the v0.22 package bc929d91 as approved by DEC-306,
and baseline v0.5 accepted by DEC-313). Subject SHA-256 at that commit (`git show <commit>:<path> | shasum -a 256`):

| File | SHA-256 |
|---|---|
| `sdd/specs/sdd-first-gui/spec.md` (v0.15) | `e4a9e187ccc5cf3399b7650307a8c9518f213efaf1d1d71139beb07667774e30` |
| `sdd/plan/plan.md` (v0.20) | `4b6d9ff5b7ac13d5e551d382b7978b7a063e16ba5fe0b1be6301f9202c043bba` |
| `sdd/tasks/tasks.md` (v0.20) | `a1a5eb0d4cc7b4331b44cf3057eb3804b2f97eb10a18f5a452034d299f7835fd` |
| `sdd/constitution.md` (v0.10) | `5fb8f641f0eb8456fd4f242c2a31c18e68a200811a5882610726abbc14db024c` |
| `sdd/plan/adr/ADR-012-turn-notices.md` (new) | `c294a79958f37f1c3595a470b5a28c71c9f00e58940a31cd9a180a2c3388057b` |
| `sdd/plan/adr/ADR-013-team-size-review-rules.md` (new) | `76992386bb627bdc36cd137bd6ca9c54af2cc31f6d02c19b023d8b568a6e1b5f` |
| `sdd/plan/adr/ADR-009-self-hosted-distribution.md` (qualified) | `d34970d721fb073443c49048fe59f23babfa3167c37be9d78ccdd5fd1fb9bf24` |
| `sdd/plan/adr/ADR-011-application-shells.md` (qualified) | `584260ecbc2629b055287b88afd9fd389a821819fe19f373abb73c3e0b03b086` |
| `sdd/plan/architecture.md` (unchanged) | `5e4ae61fe57adb3e8acc56963d93f9125f2deecbfcaddefea6dded36dfe08537` |

`git diff --name-only 440b5f2b1 fdb14a181` names these eight approved files and this manifest, nothing else. Unchanged among
the approved paths: `sdd/plan/architecture.md`, ADR-001 to ADR-008 and ADR-010. AC-DAY-01 to 10, AC-TEAM-01 to 06, AC-VER-01
and 02, AC-DIST-04 and AC-DIST-07 in spec §15 at that commit are byte-identical to the frozen subject of
`docs/product/baseline-v0.5.md` (checked by script). Once named, the commit is never amended or rebased.

## 12. Follow-ups after this revision

- **The archive's `trace.json`**: its manifest names a file the archive does not carry (§6); a bug-path item.
- **Q4 B**, if Stephen chooses it later: the status tool's team-size tokens, at the records tidy after the release (DEC-307).
- **`baseline-v05-tag`** (Stephen) and **release-env-setup** (DEC-242) stay open.

## 13. Review history

- **Draft 1, `56c2a2e6`** (2026-11-28): an independent agent review found **4 high, 12 medium and 11 low** findings; the
  coordinator ruled on H3, M4, M5, the outside reviewer's material (now Q7), S's screen and the two-person rule (now Q6).
  Each claim was checked against the code before the text changed (`app/tests/gate2.test.ts` 455-465,
  `app/tests/assessments.test.ts` 130-138, `app/src/ui/stage.ts` 15-21, `submit_delivery`'s declaration check,
  `export_task_bundle`'s status check, `appoint_approver`'s membership insert, the `exports` kind check); all were confirmed
  except that H4's suggested window was replaced by a 15-minute job keeping the hour per address. All are answered in
  draft 2. No review by Demo took place and none is claimed.
- **Draft 3, `48b4a6c3`** (2026-11-28): an independent verification confirmed the 27 findings of draft 1 closed and found
  **1 high, 8 medium and 7 low** (N1 to N9, L-a to L-g) and two wording points on DEC-314 (Q1's "not a revision", Q2's
  "stays off" with no step). Each claim was checked against the code first (`import_project_archive`'s record-type and
  path check and its claims, `export_archive_response` and `export_bundle_response` returning the stored manifest,
  `record_proof(p_run, …)`, `submission_runs`, `add_member`'s admission check, T-KEYS01-06's admission end); all were
  confirmed and are answered in draft 4. Checking N1 also found that `keep_archive_files`, the trigger that keeps an
  archive's record bodies, maps only the four existing types, so without a patch the archive export itself would refuse
  a project holding an independent review; T-TEAM01-06 and ADR-013 point 7 now patch it (draft 4's own finding, N10).
- **Draft 4, `40069cd9`** (2026-11-28): the verification confirmed every earlier finding closed, N10 included, and found
  **2 medium and 3 low** (V1 to V5), each checked against the code first (`generation_proof_assessor_ok` and
  `run_reviewer_proof` do not check the run's creator, `can_prove` does; `installation_settings` is carried by the recovery
  export; the recovery import reads only the manifest fields it names; `ArchiveExport.tsx`'s scope sentence). All confirmed
  and answered in draft 5: the one fixed proof check in the full case, a salted `scrypt` digest over a canonical form,
  AC-84's allowed revision identifier, plan §21's "existing functions" and the capital in REQ-TEAM-04, and
  `team_size_verdicts` named in REQ-EXP-03 (not under `extensions`), first when present.
- **Draft 5, `1b4d5d53`** (2026-11-28): the verification confirmed V1 to V5 closed and found **1 medium and 2 low** (W1 to
  W3), answered in draft 6: in the full case `run_reviewer_proof`'s choice skips the creator's proofs and
  `generation_proof_assessor_ok` judges that one proof exactly as today (with a test that an older proof never counts where
  the newer fails); the password hashed untrimmed; REQ-EXP-03 listed in spec §16 and §17. The reviewer confirmed that no
  proof existing today can be by its run's creator: `record_proof` has refused the creator since migration 0009 and is the
  only function that inserts proofs (checked: the snapshot's only `insert into proofs` is `record_proof`'s).
- **Draft 6, `067fec0a`** (2026-11-28): the confirming look found W1 to W3 closed and two wording slips (ADR-012 point 5, a
  clause moved by an insertion; ADR-013 point 3, "in `full`" twice in one sentence), fixed in package candidate 1. The
  reviewer's sentence: "ready to be named a Gate 1 candidate: yes".
