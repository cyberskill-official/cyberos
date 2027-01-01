---
id: REV-SDD-053
title: Revision v0.53 - change manifest (the Android application)
date: 2027-01-01
status: approved at Gate 1 (DEC-780, package manifest SHA-256 fcc3601ad86401152a592a60048e859990fae91f7b475c7a01219c4aaa5523e2, scope SDD-ANDR-01 and T-APPS01-09, in one-person mode with the overrides of DEC-283); baseline v0.17 is not yet accepted: Stephen accepts it by a statement that names its subject SHA-256. Spec v0.60, plan v0.62, tasks v0.66 and ADR-011 govern from DEC-780. The push part of the package is not applied (section 3). Next: section 4, steps 2 to 5.
owner: Stephen Cheng (Gate 1); Claude (analyst, record)
---

# Revision v0.53 - the Android application

## 0. Id, versions, scope and what governs

The id is REV-SDD-053 and the version is v0.53. It puts one answer of Stephen into the approved text: the first release makes the macOS, iOS and Android applications (DEC-778). It adds our readings, which the Gate 1 verdict confirms (DEC-780). The Gate 1 package gave its ids and version numbers at Gate 1; this revision uses the next free numbers of main at d68ce41ec: baseline v0.17, spec v0.60, plan v0.62, tasks v0.66, the new row D-084 and the task T-APPS01-09. The constitution does not change (v0.23). The package was written apart from the other open revisions; it waits for none of them, except its push part and its phone code part (section 3).

| Item | Change | Place | Source |
|---|---|---|---|
| A. The baseline row | an Android application under the rules of D-037; Google Play internal testing, the fallback file, no public listing; Windows and Linux after the first customer build | baseline D-084 and clauses on D-037 and the non-goals of §6 (v0.17, docs/product/baseline-v0.17-draft.md) | DEC-778, DEC-780 |
| B. The spec | REQ-SCOPE-06 (an Android application in 1.0); §20 title and text: REQ-APP-01, REQ-APP-03 (Auth Tab or Custom Tab), REQ-APP-04 (the web view's check of dangerous pages off in the three applications; metrics off on Android; the Kotlin standard library and the AndroidX libraries that the build check lists), REQ-APP-05 (no backup or transfer; downloads only to the place the person picks), REQ-APP-07 (Google Play internal testing; Play App Signing; the fallback file), REQ-APP-08 (no Google Play listing; other platforms than the three), AC-76, AC-APP-01 to AC-APP-03 and the new AC-APP-05 | spec §20, §15, §16, §17 | DEC-778, DEC-780 |
| C. The ADR | ADR-011: the Context, points 6 and 7, the new point 9 (Android) with the Android part of point 5, the Apple shell's check of dangerous pages, and two refused alternatives | ADR-011 | DEC-780 |
| D. The plan | §18 title, text, order and environments; rows APP-01 to APP-03 and 76 name the Android tests; new row APP-05 | plan §6, §18 | - |
| E. The tasks | new package SDD-ANDR-01 (T-ANDR-01 to T-ANDR-06, T-ANDR-09, T-ANDR-10), the Apple task T-APPS01-09, the guide words shared with the iPhone part, the phase close and the order | tasks §1, §45 | DEC-780 |
| V. Versions | baseline v0.17, spec v0.60, plan v0.62, tasks v0.66; the `version:` lines, the `derives_from:` lines of the plan and the tasks, the Decided paragraph, a spec revision-table row "Revision v0.53 (SPEC v0.60)", the status of ADR-011, the package row | all | - |

## 1. The text as applied

The approved text is the file 02 of the Gate 1 package, together with the rows and settings of its file 01 that it names; the package is a private working folder and is not in the repository. The text of this revision is that text with these changes only:

- The ids and numbers given at Gate 1: the baseline row is D-084, the Apple task is T-APPS01-09, the baseline is v0.17 and the revision is v0.53.
- Each reading label of the package is replaced by DEC-780, the verdict that confirms the reading.
- Each place where the package said "as 01 says" holds the rows of file 01 that it names: the manifest settings and the clearing moments in ADR-011 point 9.
- The items of section 3 are left out, and the words of the approved text that name them are left out with them.
- The baseline keeps its additive pattern: the non-goal on the public listing is an appended clause, the clauses name their version and their decision, and D-084 is divided over the two cells of its row.
- Where the package gives an instruction and not the words (the plan rows and the paragraphs of plan section 18, the Context and points 6 and 7 of ADR-011, the first paragraph of tasks section 45, the version lines, the Decided paragraph and the package row), this revision holds our words for that instruction.
- Two sentences that the package does not have: the one in REQ-SCOPE-06, which names the Android application in the scope of 1.0, and the one in the phase close of tasks section 45, which says that the phone code part waits (section 3).
- The ids AC-APP-05, ADR-011 point 9 and plan row APP-05 are the ids of the approved text. AC-APP-04, ADR-011 point 8, T-ANDR-07 and T-ANDR-08 are held for the push part.

The readings that the verdict confirms (list A of the Gate page, 24 points, and list B, 1 point). The bad points that the Gate page showed for each reading are not published.

1. The fallback file: when Google Play refuses, named testers get the universal package that Google signs with the same application key; there is no second key; each build's file is downloaded when the build is uploaded (REQ-APP-07, T-ANDR-06).
2. No public Google Play listing in the first release; internal testing for named testers (REQ-APP-08, baseline D-084).
3. The web view's own check of dangerous pages is off in the three applications; the system browser, where sign-in runs, keeps its own check (REQ-APP-04, ADR-011 point 9, T-APPS01-09).
4. The first Android release runs on Android 10 (API 29) and later (ADR-011 point 9).
5. The Google Play account is in the name of the organization CyberSkill, for the same reason as the Apple account (DEC-312) (REQ-APP-07, T-ANDR-04).
6. to 8. The push part (section 3).
9. Sign-in runs in an Auth Tab of the default browser, or in a Custom Tab; where no browser supports either, the application says so and does not sign in (REQ-APP-03).
10. Another application with the same return link: a caught code is useless without the verifier, and a sign-in that another application starts gives no code before the person confirms on the installation's page, as on iOS (AC-APP-05, ADR-011 point 4).
11. On a rooted phone the application does not detect it and claims no protection; the guide says so (tasks §45, guide words).
12. A lost phone: the guide words of tasks §45; the application has no lock of its own.
13. The phone code: the guide advises the owner to keep the authenticator on another device or to lock it with its own code (tasks §45, guide words).
14. Unsaved text lives in the page's session storage; a rotation does not lose it; the tester records what happens at the file picker, at a switch to another application and when the system ends the application (T-ANDR-05).
15. The Kotlin standard library and the AndroidX libraries count as the platform's own frameworks, not as third-party code; only the list that the build check allows (REQ-APP-04, T-ANDR-03).
16. No cross-platform framework and no domain link of each customer (ADR-011, alternatives).
17. A decision row records the package name before the first upload; Stephen confirms it; it cannot change later (T-ANDR-04).
18. The permission list of the application is in the repository and comes from the real build; the build is not debuggable and trusts no user-installed certificate (AC-76, T-ANDR-03).
19. The three applications share one version number and one candidate (ADR-011 point 7, tasks §45).
20. Google keeps the application signing key; Stephen keeps only the upload key (REQ-APP-07).
21. The push part (section 3).
22. The task switcher of the phone shows a picture of the last screen, as on the iPhone; not changed.
23. Google may run the build on its own test devices when it is uploaded; the application then shows only the address field.
24. Tests by hand on one phone, and on an emulator (ADR-011 point 7, T-ANDR-05, T-ANDR-09).

List B, 1: Windows and Linux applications come after the first customer build; until then those users use the browser (baseline D-084). It is our reading of Stephen's answer (DEC-778), told to him on 2027-01-01, and the verdict confirms it; it is not his words.

The costs: the Google Play registration fee (25 USD, one time) is not approved by this verdict; Stephen decides it apart (T-ANDR-04). No account is made and nothing is spent by this revision.

## 2. Files

- docs/product/baseline-v0.17-draft.md: the delta (one new row and appended clauses only, the same pattern as v0.3 to v0.16).
- docs/product/baseline-v0.17.md: the merged baseline, built from the accepted v0.16 subject and the draft.
- sdd/records/evidence/baseline/v017-merge-2027-01-01/merge_v017.py and SHA256SUMS: the merge script and its check.
- sdd/specs/sdd-first-gui/spec.md, sdd/plan/plan.md, sdd/tasks/tasks.md, sdd/plan/adr/ADR-011-application-shells.md: the places of section 0.
- sdd/plan/ops/revision-v0.53.md: this manifest.

## 3. What is not applied, and what does not change

The push part of the package is not applied. Stephen chose that the Android application pushes in the first release, only in CyberSkill's installation (DEC-779). The text of that part rests on the push rule of a revision that is not approved and not on main. It follows with that revision, and it goes to Stephen again with it. Until then no push part of the Android application is built. The items left out:

- the baseline clause on the push rule;
- the push sentences of REQ-APP-04 and REQ-APP-05, of AC-76 and AC-APP-02, and the changes of the push rule and of the other texts of that revision;
- in REQ-APP-08, the words on push in an installation other than CyberSkill's own and on the reading of messages with no network (REQ-APP-08 keeps "push notifications" as a non-goal);
- ADR-011 point 8 (push), the words "except the push library of point 8" of point 9, and the ADR-012 sentences for Android;
- the tasks T-ANDR-07 and T-ANDR-08, the Firebase step of T-ANDR-04, the push part of the capture of T-ANDR-09, and the push sentences of the phase close and the order.
- not left out, but it waits: the act of T-ANDR-05 that asks for the phone code, and the guide words on the phone code, because that code comes with a revision that is not approved.

No requirement other than those of the spec revision-table row "Revision v0.53 (SPEC v0.60)" changes, and no ADR other than ADR-011. The baseline keeps each sentence of v0.16; the draft only adds one row and appended clauses, and merge_v017.py checks that a delete of the added text gives back the v0.16 subject byte for byte.

## 4. Path to governing and the build work (ordered, no dates; DEC-359)

1. The Gate 1 verdict (DEC-780) and the records commit: the DEC rows, this manifest, the merged text of baseline v0.17, prepared for acceptance.
2. Stephen's statement that names the subject SHA-256 of baseline v0.17, before the merge of the pull request that carries this revision.
3. The pull request merges. Stephen approves it, because it changes approved text.
4. Stephen's own steps, in the order of the Gate page: an Android phone with Google Play services or a named tester who has one; the Android SDK licence on the build machine; the Google Play Console organization account and its fee, which he decides apart; the package name; the upload key and Play App Signing; the names of the testers.
5. T-ANDR-01 first, alone; the other tasks in the order of tasks §45.

## 5. Review history

- The package: five reads by an independent agent reviewer before the freeze, the findings of each repaired; after the fifth read three small points were repaired in the reviewer's words. No Android build exists and nothing was tried on a device.
- Approved at Gate 1 (DEC-780), with no point of list A or B excluded.
