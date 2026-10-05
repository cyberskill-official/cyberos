---
id: REC-AUDIT-003
kind: audit-record
title: Re-audit against REC-AUDIT-001 and REC-AUDIT-002 — what is resolved, what is open, new drift, maturity direction
date: 2026-10-05
status: dated record; facts as of impl/first-wave 7fb5c78f and the GitHub API read on 2026-10-05 18:45–21:30 +07. Read-only audit; nothing was changed while auditing. Corrections are appended in progress.md (PRG-396…399); decisions that follow from it are DEC-086 and the open items it names
scope: AGENTS.md, standing register, decisions.md (DEC-001…085), progress.md (PRG-001…394), lessons.md, remediation-wave.md, cloud-sessions.md, environment.md, constitution v0.5, baseline v0.2 (D-026, gate paragraphs), plan, ADR-007, tasks, status.py and sdd.toml, workflows, app/ (connector, discovery screen, security headers), GitHub repository settings, ruleset, rule suites, pull requests #189–#249 and their reviews
requested_by: Stephen Cheng ("deeply re-audit … be critical of prior conclusions and distinguish verified facts from proposals", 18:42 +07)
author: Claude (analyst); the 14 key claims were re-checked by a separate verification pass that had not seen the analysis (11 confirmed, 3 corrected before delivery)
---

# Re-audit — 2026-10-05

Labels: **[V]** verified this session against the named source; **[I]** inference; **[P]** proposal. Maturity scale as REC-AUDIT-002 (1 ad hoc … 5 measured and improving).

## 1. Assessment

Overall still **3 of 5**, but uneven: delivery mechanics reached 4 (enforced by tooling), while human-judgment controls and the end-to-end loop sit at 1–2. The status tool checks the form of the records, so task closure can read as maturity where the substance has not moved.

Verified gains since REC-AUDIT-002 [V]: every first-parent change on impl/first-wave since 2026-10-04 11:33 +07 is a merged pull request (54 of 54); the required `gate` check runs typecheck, tests, records check, generated docs, tool tests, npm audit, ESLint, schema snapshot, Semgrep and gitleaks, all green at 7fb5c78f; npm audit 0 advisories; tests 48 files, 442 passed, 3 skipped (re-run in a cloud copy; 218 on 2026-10-04); 37 of 42 acceptance criteria named by tests (AC-06, 19, 20, 21, 33 are not, all tied to unstarted work); CSP, HSTS, nosniff and httpOnly/secure cookies in code; privilege sweep test; migration hashes of 0028–0031 match PRG-378; kit configuration with scaffold tests.

## 2. Corrections (highest priority first)

| # | Finding | Evidence | Follow-up |
|---|---|---|---|
| 1 | Records state control events that GitHub contradicts | PRG-224 says PR #201 was "unblocked honestly by re-running the failed run … no bypass"; rule suite 4351718151 shows the merge (2026-10-04T06:13:47Z, actor zintaen) as **bypass** with required check `review-evidence` failing, and run 37181991267 has one attempt only. PRG-326 and PRG-333 say Stephen merged #232 and #234; the API shows merged_by cyberskill-demo for both (45 of 54 merges). standing.md and revision-v0.5.md said "no bypass" although PRG-200 recorded the admin bypass [V] | Correction rows PRG-396, PRG-397; read-back rule (AGENTS.md, LSN-023) |
| 2 | Second-person review is enforced as a click, not as a review | Across 54 merged PRs: 0 review comments, 0 change requests; approval bodies empty from #222 on except #234; 18 of 51 approvals within 60 s of the PR opening (e.g. #240, +1,127 lines, at 26 s, branch pushed 18 min earlier). LSN-008 stays "closed" though DEC-077 removed its control and 96b86745 deleted the tests it cites [V]. Who operates either account cannot be established from the repository [I] | DEC-086; LSN-008 reopened (PRG-398) |
| 3 | Evaluation path conflicts with the approved plan and with the product | plan.md:124 (§4.1): "a standalone screening harness may triage but cannot qualify a profile"; plan.md:249 (§7): "PLAN-02 environments before any evaluation runs (preview with synthetic data)"; DEC-085 addresses only the tasks.md wording, no item opened. The connector accepts only `discovery.propose` (runtime.ts:35); questions are queued by members (Discovery.tsx:38, `source: "manual"`); FX-01, -03, -04, -08 test behaviours the product never requests [V] | `eval-path` (PRG-399) before T-PLAN03-02 is frozen |
| 4 | Production and account secrets in the cloud environment beyond need | cloud-sessions.md:34–43 lists the service-role key, production DB URL and Supabase CLI token; network allows *.supabase.co / *.supabase.com; DEC-079: cloud sessions do no database work; cloud-sessions.md:17 still allowed their use. Plan §3.1 (plan.md:52) rotates project keys at cut-over, but the CLI token is account-level and the cloud copies are not named [V] | `cloud-sessions.md` line corrected; `cloud-secrets` (PRG-399) |
| 5 | Critical path to the first Gate 2 has no environment and no owner | T-READY01-01, T-PLAN02-09 and qualifying evaluation runs need an isolated environment; environment.md:43 "Projects — pending", Blob not connected; no decision authorizes a preview deployment; T-PLAN02-06-runner open since PRG-001; T-PLAN02-05, -06, -08, -09 not started [V] | `preview-environment` (PRG-399) |
| 6 | Stored evidence covers three packages only | sdd.toml `[evidence] packages` = SDD-SEC-01, SDD-EVID-01, SDD-QUAL-01; the seven 2026-10-05 bindings for T-AIPORT01-02…04 and T-PLAN03-06 (PRG-348…390) cite checks run in the agent's container, no stored report; last archive change 02:25 +07 on 2026-10-05; CI artifacts kept until 2027-01-03 [V] | `evidence-scope` (PRG-399) |
| 7 | Record-keeping grows faster than control | 394 progress rows (≈ 290 KB) and 85 decisions in under a week; 80 sessions (36 on 2026-10-05), 42 of them start and end in the same minute, so the live-session warning cannot see cloud sessions; the T-PLAN03-06 harness commit landed 23 s after the decision commit that chose its design; #249 carries two tasks and a decision; constitution v0.4 and v0.5 adopted 21 h apart, the second for a tooling limit; by the analyst's reading 14 of DEC-066…085 govern delivery mechanics rather than the product [V counts; judgment] | [P] delivery logistics into an ops annex in a later revision; batching (DEC-086) |

Smaller drift [V]: register said spec/plan/tasks "still say 0.2-draft" (they say 0.4/0.5/0.5) and `architecture.md` still says "nothing here is selected"; the register roster line still required a `Checked:` line and said the agent never pushes; register lines on DEC-084 and DEC-085 did not say which governs evaluation rows; `sast-semgrep` stayed open although Semgrep runs in the gate; ADR-007 Decision 6 says "No bypass actor" while one is configured; on Stephen's machine both earlier audit files carried uncommitted whitespace-only reformatting saved at 18:39–18:40 +07 (blank line before the front matter, spaces before inline code removed), apparently from an editor — Stephen's to keep or restore; this audit's own session left a stale `.git/index.lock` there on arrival (a `git status` without `GIT_OPTIONAL_LOCKS=0`), removed with Stephen's permission.

## 3. Earlier findings now

REC-AUDIT-001: §1 arrival protocol and register — resolved; §2 resume panel — reported complete (PRG-117); §3 kit — partly (no second-repository pilot); F-1, F-3, F-4, F-6, F-7, F-8, F-9, F-12, F-14, F-16 — resolved; F-2 — mostly (architecture.md); F-5 — partly (correction 6); F-10 — open (the GUI's required review fields never apply because the project's reviews happen on GitHub); F-11 — partly (rule relies on compliance; cloud rows arrive only on merge); F-13 — not re-checked; F-15 — resolved for row order, LSN-017 open for times inside cells.

REC-AUDIT-002: F-01 — partly (per-push records sound; key exposure wider, correction 4); F-02 — resolved in mechanism (one bypass misrecorded); F-03 — resolved; F-04 — partly (binding checks that a commit exists, not what it contains or that its checks ran); F-05 — open, worse in substance (correction 2); F-06 — partly (correction 6); F-07 — partly (bug path used in PRG-267; DEC-085 departure untracked); F-08 — resolved (one case, PRG-389); F-09 — partly (LSN-008); F-10, F-11, F-12 — resolved; F-13 — partly. Matrix 12.9–12.11, 12.13: PRs exist but bundle tasks, no file review, evidence review not yet exercised.

## 4. Where the earlier audits were wrong or too generous

- REC-AUDIT-002's scale counts "enforced by tooling" as level 4, and PLAN-RW-001 aimed for 5 of 5 by turning controls into checks. That works for merges and secrets; for review it measures form, which LSN-009 already concedes. Review is better judged by what it finds.
- The seminar-deck benchmark assumes a multi-role team; the remediation filled the roles on paper (Stephen holds seven of them), so the separation is nominal by design.
- F-01 was closed by reclassifying main as pre-pilot; legitimate as a decision, but the key exposure grew afterwards (DEC-078).
- REC-AUDIT-001 F-10's mitigation lives in the GUI, which the project does not use for its own reviews; the rules the GUI enforces and the rules practised in markdown are drifting apart.
- PLAN-RW-001 marked items "covered" on designation (E20) or labels (E22), not on effect.
- Small errors: no test names AC-33 (source.test.ts covers part of it); LSN-008 says #199 was approved 15 s after opening, the API shows 22 s.

## 5. GOD and review (asked after delivery, 21:37 +07)

Baseline v0.2 (D-026; Gate 1 and Gate 2 paragraphs) and constitution C-11, C-32: a recorded GOD override may stand in for the other-member review and for evidence sufficiency at a gate, one override per exact subject with rationale, shown with the verdict; the gate and its explicit verdict remain (C-10, C-14); integrity rules (C-08, C-14, C-17, C-30) and C-35 assessments are not overridable; C-37 is not on C-32's list, so a GOD override cannot make pull-request approval optional; no grant or override before the GOD-role Gate 2 (DEC-051), which is part of the first Gate 2 (tasks §15). Stephen then chose to revise C-37 and added the batching rule — DEC-086.
