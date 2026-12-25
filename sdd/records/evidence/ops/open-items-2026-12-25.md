---
id: REC-OPS-OPEN-ITEMS-2026-12-25
kind: evidence annex
status: dated record; facts as of the commit that adds this file (base b9c1767c7)
purpose: the evidence for the open items that rows PRG-4951 to PRG-4958 close (corrected by PRG-4961)
owner: Claude (analyst per DEC-041)
---

# Open items closed on 2026-12-25

A triage of 204 open items sorted them into classes before the remaining Gate 2 questions of SDD. This file holds the evidence for two groups. The first group is the items whose work is on the base, read again by the analyst. The second group is the items that the records and the standing decisions settle. An item whose work is only on an open branch stays open and closes with that branch. "On the base" means that `git merge-base --is-ancestor <commit> HEAD` passes.

## 1. Items whose work is on the base

| Item | Opened by | Evidence |
|---|---|---|
| sm-batch-a-review-lows | PRG-1825 | The code parts are in 8b714ea43 and the test part is in 4155bf7df (PRG-4349), both on the base. The H1 attempt bound is DEC-541 (a failing AI job keeps the 10-minute bound), approved at Gate 1 by DEC-542. |
| kitfollow-review-lows | PRG-2442 | fcd35dcf8 (PRG-4338: one published-list text, the names tests run once) and a8f83cdbb (PRG-4379: L-4) are on the base. L-3 (where a tag deletion is recorded) is DEC-540 Q5: one progress row for each deletion. |
| pr367-review-lows | PRG-1309, PRG-1312 | 76422133e (PRG-4345) and a8f83cdbb (PRG-4379, the mtime comment) are on the base. The two-link loop of PRG-1309 is done (PRG-1455: "#367 6450259306 L1, a two-link loop"). UTF-16 inside UTF-8 and base64 of gzip (PRG-1312) are done: sdd/tools/sdd_release.py:53 and :287-295 match the deny-list in those forms. The other pending items of PRG-1309 have their own tokens. |
| pr364-review-lows | PRG-1303 | 19469dce2 (PRG-4245) is on the base. L5 closed by DEC-540 Q9. N8 is kept by design (PRG-4662, resolves pr364-n8-text). Two parts stay open under their own items: R2 L1 as s1-main-alias-query (PRG-4205) and N7 as s1-old-overload-drop (PRG-4204). |
| pr350-review-lows | PRG-1263 | ab5f6d3a5 (L-7 code part, N-7, N-8; PRG-4290) and 133b66ee5 (N-6; PRG-3340) are on the base. N-3 was accepted by review 6344707364 (PRG-3340). The staging users stay open under s1-staging-cleanup (DEC-540 Q13 names "the e2e-pending users"). |
| n2-open-parts | PRG-4290 | PRG-4452 leaves one part, the pr350 staging users. That part is s1-staging-cleanup (DEC-540 Q13). |
| day01-review-lows | PRG-2393 | bfd0c8615 (L-5, L-7 and the notices nit, with a test of each state of `mailStatusText` in app/tests/installer/notices.test.ts) is on the base. R3-L-1 is done (PRG-4839). L-4 is text that DEC-542 approves. R2-L-3 is a defect in a row, and rows are append-only (sdd/plan/ops/lows-triage-2026-12-17.md:53: "a: R2-L-3 append-only"). |
| keys01-delivery-lows | PRG-2456 | 485ff5b1d (EV1-12 to EV1-14, PRG-4242) and abae3d507 (EV1-08, EV1-09, EV1-11) are on the base. EV1-10 is text that DEC-542 approves. |
| db1-9-admission-ended | DEC-416 | `ADMISSION_ENDED` ("admission ended") in app/src/ui/steps.ts:140, `markEndedAdmissions` in app/src/domain/membership.ts, used by app/src/app/page.tsx, with app/tests/ui/admission_ended.test.ts. |
| c8-authority-first | DEC-416 | app/src/domain/keys.ts:123 calls `saveAuthority` before the answer `core:key_unavailable`, and the comment at line 130 names sm2 C-8, option B, DEC-416. |
| denial-page-status | PRG-1124 | app/src/ui/Shell.tsx:72-73 calls `notFound()` and `forbidden()` (DEC-160); app/src/app/not-found.tsx and app/src/app/forbidden.tsx are on the base. |
| mod01-audit-monthly | PRG-2692 | L-1 is text that DEC-542 approves. L-2 is app/tests/modules_literals.test.ts. L-8 is the test at app/tests/modules_switch.test.ts:70, which names "mod01-audit-monthly, audit L-8". |
| owner01-review-lows | PRG-1969 | R1#3 (the lock order of the owner-only writers) is closed by PRG-4688 (resolves owner01-lock-order). R2#2 is done in PRG-4258. |
| sm-audit-lows | PRG-1810 | Class 4 is migration 0211 (PRG-4384). db-gates-2#2 is 0218 (PRG-4391). db-discovery-ai-2#5 is 0219. The class 2 labels and the change of app/src/domain/packages.ts are de7785b30 (app/src/ui/revisionStatus.ts, the revision status in declared words), on the base. The precheck.sh wording (part b of sdd/plan/ops/lows-triage-2026-12-17.md:106) is 26665044d (PRG-4350), on the base. The list of the 42 defects of REC-AUDIT-005 section 2 (9 fixed, 10 at the base, 21 left as they are, with a reason for each) is sdd/records/sm-audit-lows-2026-12-23.md. |
| reserved-budget-one-source | PRG-4266 | Migration 0222 `allowance_sum` (PRG-4394) and its caller in app/src/domain/providers/index.ts (PRG-4424, resolves n2b-reserved-sum-ts). |
| e2e-base-7-fail-2026-12-07 | PRG-2987 | Later full Playwright runs pass: 42 passed at c83a6b110 (PRG-4437) and 42 passed in PRG-4704. |
| profile-add-guide-line | PRG-1876 | The reason is gone. DEC-257 asked for one line that said that 1.0.0 has no path to add a profile. Revision v0.22 gives S that path for cloud profiles (DEC-300, Gate 1 DEC-306), and docs/guide/operator.md section 9 (AI assistance), the paragraph "Cloud profiles and AI keys", now tells the administrator how to add a cloud profile. The line that DEC-257 asked for would now be false. |
| baseline-v011-tag | PRG-3579 | `git ls-remote` gives refs/tags/baseline-v0.11-accepted at 385de3667, the merge of pull request #698. That merge is the first commit that holds DEC-509 (its first parent does not), as standing.md says ("tag baseline-v0.11-accepted is Stephen's, after the merge"). |

## 2. Items that the records settle (the analyst's reading)

Each entry below is the analyst's reading of the records. It is not Stephen's answer. No entry changes an approved text or accepts a risk.

| Item | Opened by | The analyst's reading and its evidence |
|---|---|---|
| state-audit-standing | DEC-328 | The question was whether each package that adds or changes a state gets an independent state audit before its Gate 2. DEC-409 answers it: "The whole-application state audit before each Gate 2 candidate stays (DEC-248)", and the independent review of each code pull request checks the state rule (standard 1). The rule is in AGENTS.md (state rule) and docs/guide/agent.md rule 3. |
| sm2-before-gate2 | PRG-2832 | The item is a check at each Gate 2 candidate: no low open (DEC-408). DEC-408, DEC-411 Q2 and DEC-566 state it as a standing rule, and standing.md lists it ("Every low before each Gate 2"). A standing rule needs no open item. |
| RW-POST-01 | PRG-167 | PLAN-RW-001 F15: "After SETUP-01, CyberOS's own gate records drive GitHub enforcement". SDD-MERGE-01 does this: the required workflow sdd/required-workflows/gate.yml runs `governed_paths.py` from the repository's own `sdd/sdd.toml`, and REQ-MERGE-01 and REQ-MERGE-02 make GitHub refuse a dangerous pull request without Stephen's approval. |
| RW-OPT-01 | PRG-167 | PLAN-RW-001 G17: publish the audit as a document "only if you want it". The records hold no request for it since PRG-167. The audit stays in sdd/records/audit-2026-10-04-sdd-benchmark.md, so Stephen can ask for it at any time. |
| third-wave-impl | PRG-146 | DEC-063 approves SDD-ADAPT-01, SDD-AI-PORT-01, SDD-PLAN-02, SDD-PLAN-03 and SDD-READY-01. Gate 2 accepts SDD-ADAPT-01 and SDD-AI-PORT-01 (DEC-207), and SDD-PLAN-02 and SDD-READY-01 (DEC-270). SDD-PLAN-03 is the evaluation of AI profiles: no profile qualifies and AI stays off until a new evaluation (DEC-238), and the open item P03-6 holds that work. |

## 3. Items that stay open

Two items stay open for Stephen. The records give them to him. README-licence: PRG-057 lists it among the items that "remain Stephen decisions". audit-hardening-notes: nobody sorted section 6 of the security audit report of PRG-2313, and the report also held one lead that nobody verified ("One lead needs a Mac"). That report is not at the place that PRG-2313 names. If the item closes, the project accepts an unknown gap. The questions to Stephen name both items.

The items of the triage whose work is only on a branch (for example god-act-secret-input, my-turn-agent-account, unseen-other-scans, keys-scan-time-limit, org-alert-plan-text, state01-review-lows, team01-11-12-lows, pr566-review-lows and ux01-05-review-lows) close with the pull request of that branch.
