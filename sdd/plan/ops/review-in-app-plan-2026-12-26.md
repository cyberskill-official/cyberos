---
id: OPS-REVIEW-IN-APP-2026-12-26
title: The reviews of CyberOS's own gates in the application - what "now" needs
date: 2026-12-26
status: plan for the coordinator and Stephen; no approved file changes by this plan. Section 6 shows a loop in the texts; section 7 has the choices that the texts leave to Stephen, with the coordinator's recommendations; section 8 gives his answers (DEC-606 to DEC-609), which end the loop. Sections 1 to 7 stay as they were written before the answers.
derives_from: Stephen's answer "Chuyen vao ung dung ngay" of 2026-12-26 (this branch's decision row; item review-channel); C-36, C-37, C-11; spec REQ-TEAM-03, REQ-TEAM-05, REQ-SRC-07, REQ-J07-01 and the §1 sentence on U-18 A; DEC-307, DEC-322, DEC-389, DEC-513, DEC-540, DEC-571, DEC-575
owner: Stephen Cheng (the choices and his own steps); Claude (analyst, draft)
---

# The reviews of CyberOS's own gates in the application

Stephen chose that, from the next Gate 2, the review of CyberOS's own gates goes through the review fields of the application, and not through GitHub and the review files of the repository. The option said that this needs a real running installation for this project first. This plan says what that means, what Stephen does, and what waits for it.

## 1. What the application needs for one gate

For a Gate 2 in the application, the project needs, in the application: an admitted S and approver (Stephen, signed in with Google); the package and its approved revision, because Gate 2 accepts a delivery against the revision that Gate 1 approved there; the delivery version with its evidence; and, on a one-person project, the independent review of that exact version, recorded by the approver with the reviewer's report as an attachment that the approver uploads (REQ-TEAM-03, REQ-TEAM-05). The independent reviewer gets no account and reads nothing in the application (C-07, C-11): the approver gives the reviewer the work as an export, and uploads the report.

## 2. Which installation

No installation holds CyberOS's own project today:

- Staging has the migrations to 0239 and later, and it holds test data only (DEC-571, DEC-588); a real review there makes it a real installation.
- Production has the schema of 0088 (status output; main-0169-probe is open). It needs about 150 migrations (main has 0239, and open branches add more), each push with Stephen's word (DEC-066, DEC-575), and its entitlement: no deploy of the entitlement work to production or another real installation before entitlement-issuer closes (DEC-513, narrowed by DEC-571; DEC-540), and without a file that names SDD, S cannot switch SDD on (REQ-ENT-01, REQ-ENT-04).
- A new installation for CyberOS's own project, from the installer of a release: this needs a release, and SDD's first release is not built.

So no way can start now. Production and staging both wait for entitlement-issuer: DEC-571 keeps the test entitlement key and file on staging, and no entitlement work goes to a real installation before entitlement-issuer closes (DEC-513, DEC-571). A new installation waits for the first release, and the first release waits for the Gate 2s (section 6). Section 7 question Q0 asks how the review can start.

## 3. Which data

The texts put the load of CyberOS's records into an installation outside 1.0: "An installation starts empty; loading an earlier record set (REQ-SRC-07 steps 4 and 5 for CyberOS's own seed) is out of 1.0" (spec §1, U-18 A), and the records move into the application after the release (DEC-307; spec, the decision paragraph of SPEC v0.15, Q4 A). So the application can hold the review of the next Gate 2 only in one of these ways, each with its own cost (section 7 question R2):

- The review only: the project in the application holds the package's revision, the delivery and the review; the repository's rows stay the record of the gates (C-31, the verdict rows of decisions.md). The revision in the application needs its own Gate 1 there, a second approval of a subject that Stephen already approved in the repository.
- The seed load now: REQ-SRC-07 steps 4 and 5 (the decisions, the tasks and the evidenced approvals, with their actors and times), which the texts put outside 1.0. This needs a baseline change of U-18 A, a revision and a build.

## 4. Stephen's own steps

In every way: sign in with Google as S and approver; create the project (or accept its load); for each gate, give the independent reviewer the export, upload the reviewer's report and record the independent review (REQ-TEAM-05 makes the approver record it); then give the verdict in the application. For production also: his word for each migration push (DEC-575) and the entitlement file (entitlement-issuer). An agent that holds GOD could do some of these steps for him by GOD acts (DEC-282, C-32): section 7 question R3.

## 5. What waits, and what stays on GitHub

- Before the answers of section 8, our reading was: every remaining Gate 2 waits for this, because the answer applies from the next Gate 2 (the remaining packages: SDD-MOD-01, SDD-KITOFF-01, SDD-GOD-02, SDD-CH-01, SDD-AGT-01, SDD-ENT-01, SDD-NOTE-01 and SDD-INST-01). Each waits for: the installation of Q0 with the migrations of the packages that it shows; the project and its data of R2, the revision of the package included; the delivery with its evidence in the application; the independent review recorded there. Their build does not wait. Section 6 shows that, as the texts stand, the first release cannot be that installation.
- What stays on GitHub: the pull request rules of C-37 do not change. The independent agent review of each code pull request is still posted on the pull request as a comment under the agent account (DEC-322, DEC-389), and the required check `review-evidence` still reads it there; this is the review of a pull request, not of a gate. Stephen's approval of a dangerous pull request stays on GitHub. The verdict rows stay in decisions.md, and the agent review files stay in the repository until a decision moves them.
- What moves: the C-36 content of the gate reviews (the independent review of the revision before Gate 1 and of the delivery version before Gate 2).

Our reading, for review: the text that names GitHub and the review files for CyberOS's own gates is in the records (DEC-322, the review-evidence workflow) and in C-36 and C-37 for pull requests; C-36 does not name a place for a gate review. So the move needs no constitution change; it needs a decision row (this branch) and the answers to section 6.

## 6. A loop: the first release waits for the Gate 2s

The texts make a loop. Every remaining Gate 2 waits for the review in the application (DEC-604, section 5). The first release holds SDD and EVOLVE complete (DEC-329), and SDD complete means its packages accepted at their Gate 2s (DEC-407; DEC-220: every task accepted at a Gate 2 before 1.0.0). So a new installation from the first release cannot hold the review of those Gate 2s: the Gate 2 waits for the release, and the release waits for the Gate 2. One way through is already in the approved order: DEC-220 (3) freezes the release candidate before the final Gate 2s, and DEC-571 gives the real key before the first release. So an installation of the frozen candidate, with the real key from entitlement-issuer, can hold the review of the final Gate 2s, and no decision changes. A test key never goes into a release (DEC-571), so the candidate waits for entitlement-issuer (REQ-ENT-04). Our reading: the candidate is the candidate of the first release, so it holds what that release holds, SDD and EVOLVE complete (DEC-329), after the UI round (DEC-220 (2)); every remaining Gate 2 of SDD then waits for the build of EVOLVE too, the largest cost of this way. Stephen's answer (DEC-604, "Chuyen vao ung dung ngay") stays as he gave it; question Q0 asks how it can start.

## 7. Questions for Stephen

The coordinator gives a recommendation where the facts carry it, and puts it first; this plan does not decide.

Q0. How can the review in the application start? It comes before R2 and R3. Its answer also says which installation, so no separate question asks that. There are four ways.
- (a) The agent review stays a comment on the pull request, and in the repository's review files, until the first installation of CyberOS's own project runs; from then on each gate review goes into the application (the coordinator's recommendation). Lợi: the remaining Gate 2s do not wait; no rule of the first release changes. Hại: it changes the timing of DEC-604, so it needs your answer; the Gate 2s of SDD have their reviews outside the application.
- (b) entitlement-issuer (a private repository, the real key, the smallest signing tool) and the production pushes come first, and the reviews start on production after that. Lợi: the reviews go into the real installation from the next Gate 2 that comes after. Hại: every remaining Gate 2 waits for entitlement-issuer and for about 150 migration pushes, each with your word, which cannot be undone; a fault there touches real data.
- (c) The frozen release candidate of DEC-220 (3), installed for CyberOS's own project with the real key, and the final Gate 2s reviewed there. Lợi: it changes no decision; the installation is the same as a customer's. Hại: it waits for entitlement-issuer and for the frozen candidate, which holds EVOLVE complete and comes after the UI round (our reading of DEC-329 and DEC-220), so every remaining Gate 2 of SDD waits for EVOLVE too.
- (d) A first release that holds only what the review needs, before the Gate 2s, installed for CyberOS's own project. Lợi: the reviews go into an installation that is the same as a customer's, without waiting for EVOLVE. Hại: it changes DEC-329 (the first release holds SDD and EVOLVE complete); it also needs entitlement-issuer first; a release with packages not yet accepted.

R2 and R3 matter in each of the four ways, at the time the reviews move into the application. Under (a) they can wait until that time.

R2. What data goes in?
- The review only (the coordinator's recommendation: the full load changes the baseline). Lợi: no baseline change; the repository stays the record of the gates. Hại: each package needs a second Gate 1 in the application for a subject that you already approved; two places hold parts of one gate.
- The seed load now (REQ-SRC-07 steps 4 and 5). Lợi: one record, in the application. Hại: a baseline change of U-18 A, a revision and a build before the reviews move; the largest delay.

R3. Who does the steps in the application at each gate?
- You, signed in (the coordinator's recommendation: a gate verdict stays with a person, and Gate 2 evidence that the same agents make is weaker). Lợi: the rules as written; no GOD act. Hại: about four steps of yours at each gate (the export, the upload, the record of the review, the verdict).
- An agent that holds GOD does the export, the upload and the record for you, and you give the verdict. Lợi: one step of yours at each gate. Hại: a GOD act at each gate, each in the GOD record; the agents that made the work also handle its review.

## 8. Stephen's answers (DEC-606 to DEC-609)

Stephen answered Q0, R2 and R3 in one call; the evidence is sdd/records/evidence/stephen-questions-2026-12-26.md.

- Q0 (DEC-606): way (a). The agent review of each gate stays a comment on the pull request and a review file in the repository until the first installation of CyberOS's own project runs; from then on each gate review goes into the application. So the remaining Gate 2s of SDD (SDD-MOD-01, SDD-KITOFF-01, SDD-GOD-02, SDD-CH-01, SDD-AGT-01, SDD-ENT-01, SDD-NOTE-01 and SDD-INST-01) do not wait for the application, and the loop of section 6 ends. Section 5's first item applies from the first installation, not from the next Gate 2.
- R2 (DEC-608): the seed load. All the earlier records of CyberOS's own project go into the application, with their original actors and times. Our reading, read with Q0: the load comes before the first gate reviewed in the application, at the first installation of CyberOS's own project; it does not hold the remaining Gate 2s of SDD. It changes baseline U-18 A and D-018 for CyberOS's own records only (a customer installation still starts empty), the sentence of spec section 1 on REQ-SRC-07 steps 4 and 5, and the time of the record move of DEC-307. A revision with its own Gate 1 writes this (item seed-load-revision). The loader of T-READY01-02 (migration 0098) exists; it loads one time only, and nothing builds its bundle from the repository records yet.
- R3 (DEC-609): Stephen, signed in, does all four steps at each gate. No GOD act does them.
- The question of item G of revision v0.47 (A-1) in the same call (DEC-607): S revokes the attestation of another person's workstation only in a signed-in browser.

Which installation is the first one stays open: it waits for entitlement-issuer in each way (section 2).
