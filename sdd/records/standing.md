---
id: REC-SDD-003
kind: standing-register
status: living record — updated in the same session as any DEC row that changes what is in force; `python3 sdd/tools/status.py --check` fails when a decision in `decisions.md` is not listed here
purpose: what is in force now, so an arriving agent reads this instead of the whole decision log; the log stays the authority, this file only points at it
derives_from: sdd/records/decisions.md (DEC-001 … DEC-052 as of 2026-10-03); AGENTS.md arrival protocol; DEC-040
owner: Stephen Cheng (decisions); any agent may update the register from the log
---

# Standing register — what is in force now

Rules
- Every decision id in `decisions.md` appears here exactly as written in the log (`DEC-nnn`), under a heading that says whether it is in force, in force as amended, done, or superseded. The status tool enforces coverage; it does not judge classification — a wrong classification is corrected by editing this file, never the log.
- A line here never restates a decision; it names it and says what it means for the next session. When in doubt, read the cited row.
- `authorized-packages:` lines are machine-read by the status tool to mark the task board. Keep them one per Gate 1 verdict, ending with `— DEC-nnn`.
- Open decisions use the same ids as the `pending:` tokens in `progress.md`, so the two views agree.

## 1. Governing texts and custody

- Baseline v0.2 is the governing product record where it differs from v0.1 — DEC-046 (accepted 2026-10-02; frozen `docs/product/baseline-v0.2.md`, tag `baseline-v0.2-accepted`). Baseline v0.1 remains frozen history and custody — DEC-001.
- Constitution CONST-SDD-001 **v0.6** is adopted (DEC-087; text at `1d7e7b9a`, SHA-256 `2d06dd7f…`) and governs process from adoption: C-37 (pull requests opened by Stephen merge on the required checks, human review on request; batching of related work; agent review of code pull requests; no bypass actor), C-36 and C-34 per DEC-086. The rest of revision v0.6 (ADR-007, plan §1, tasks §17) governs since its Gate 1 (DEC-088, subject `1d7e7b9a`). Revision v0.7 (plan §4.1–§4.4 and §7, ADR-005, T-PLAN03-06; constitution and specification unchanged) governs since its Gate 1 (DEC-090, subject `3c9db733`). v0.5 (DEC-081; revision v0.5 governed work from DEC-082), v0.4 (DEC-074), v0.3 (DEC-055), v0.2 (DEC-047) and v0.1 (DEC-009) are superseded.
- Repository branches: default branch **`impl/first-wave`**, protected by ruleset `protect-impl-first-wave` (restrict deletions, block force pushes; since revision v0.6, PRG-417: pull request required with no required approval and no code-owner review, conversation resolution, merge commits only, required checks `gate` and `review-evidence` with up-to-date branches; `review-evidence` asks a non-author approval of every author not listed in sdd/sdd.toml; no bypass actor — the Repository-admin bypass used once, PR #201, PRG-396, was removed 2026-10-05); legacy product on `legacy/v1` (formerly `main`, head 8b7f7f2d, v1.x tags kept) — DEC-053 (T-BOOT-06 = A, executed by Stephen 2026-10-03, verified PRG-097).
- Custody: private Git repository plus an organization-controlled Drive copy; custodian Stephen — DEC-003 (approach), DEC-004 (repository private), DEC-005 (toolkit-neutral layout and sequencing), DEC-006 (custody executed, tag `baseline-v0.1-accepted`), DEC-028 (Drive copy placed), DEC-032 (Drive copy hash-verified). Gate 1 subjects carry their own tags `gate1-first-wave-2da52a92` and `gate1-god-role-a04a9795` — DEC-052; `gate1-v03-4d33b530`, `gate1-wave3-4d33b530`, `gate1-v04-8b8f8de8` and `gate1-v05-2bd486b4` (the last two created by Stephen 2026-10-05, PRG-340); `gate1-v06-1d7e7b9a` (created by Stephen 2026-10-05, tag object a4e1ca84, PRG-417). Since DEC-097 the tags `baseline-*` and `gate1-*` and the branch `legacy/v1` get their own rulesets (deletion, update and force push blocked, no bypass actor), to be applied by Stephen and read back (PRG-547 onward).
- Approved files keep the frontmatter they had when hashed (since revision v0.3 spec, plan and tasks carry plain versions; `architecture.md` still says "0.1-draft … nothing here is selected", PRG-398); approval state is derived from the gate rows, never from a file header (C-13).

## 2. Authorized work (gates)

authorized-packages: SDD-GUI-01, SDD-GUI-02 (manual paths only), SDD-GUI-03, SDD-PORT-01 (core: T-PORT01-01, T-PORT01-02, T-PORT01-04), SDD-SOURCE-01 (proof slice per architecture §8, T-SOURCE01-01 to T-SOURCE01-04) — DEC-039
authorized-packages: SDD-GOD-01 — DEC-051
authorized-packages: SDD-GUI-04 (and T-GUI01-05, T-GOD-02b) — DEC-061
authorized-packages: SDD-ADAPT-01, SDD-AI-PORT-01, SDD-PLAN-02 (T-PLAN02-05 to T-PLAN02-09), SDD-PLAN-03 (T-PLAN03-02, T-PLAN03-03, T-PLAN03-06, T-PLAN03-07, T-PLAN03-08), SDD-READY-01 (T-READY01-01 to T-READY01-03) — DEC-063
authorized-packages: SDD-SEC-01, SDD-EVID-01, SDD-QUAL-01 — DEC-075

- **Gate 1, first wave** — DEC-039 approves package `2da52a92` (readiness DEC-033; C-11 review by Demo recorded in DEC-038 after the verification facts DEC-034, DEC-035, DEC-037 and the procedure decision DEC-036). Governs the first wave; scope list above.
- **Gate 1, GOD-role revision v0.2** — DEC-051 approves package `a04a9795` (readiness DEC-048; review RV2 facts DEC-049; review record DEC-050). Authorizes SDD-GOD-01 (T-GOD-01, T-GOD-02) only. Explicitly **not** authorized by it: granting GOD to anyone or recording any override before the GOD-role delivery passes Gate 2.
- **Not named by any gate** (future work, needs its own Gate 1 on an exact package): SDD-SETUP-01, SDD-USE-01, and T-PORT01-03 (trusted recovery import) unless F-01 is answered otherwise. (SDD-ADAPT-01, SDD-AI-PORT-01, PLAN-02/03 and READY-01 are authorized by DEC-063.)
- **Gate 1, revision v0.3** — DEC-061 approves package `4d33b530` (readiness DEC-056; review RV3 facts DEC-057, DEC-058, DEC-059; review record DEC-060; path DEC-054). v0.3 is now the governing approved subject for all authorized work, and adds the **second wave**: SDD-GUI-04, T-GUI01-05 (resume view) and T-GOD-02b. Custody tag `gate1-v03-4d33b530`. The first Gate 2 is the integrated first GUI (T-READY01-01), recorded by hand like the first Gate 1 (baseline §5 steps 2–4).
- **Second wave reported complete** (PRG-143): every DEC-061 item implemented and checked on staging; not accepted.
- **Gate 1, third wave** — DEC-063 widens the scope on the same unchanged subject `4d33b530` (re-hashed PRG-145; path PRG-144; C-11 by RV3, DEC-060): SDD-ADAPT-01, SDD-AI-PORT-01, PLAN-02 build and drill (T-PLAN02-05…09), PLAN-03 (T-PLAN03-02, -03, -06…08), READY-01 (T-READY01-01…03, ending in the first Gate 2). Spend, provisioning, production changes, profiles, model pulls, scheduled production jobs, deployment and GOD grants keep their own authorizations.
- **Gate 1, revision v0.4** — DEC-075 approves package `8b8f8de8` (constitution v0.4 adopted DEC-074; choices DEC-072, DEC-073; readiness PRG-242; review RV4 by Demo, PRG-236/240/243). v0.4 is now the governing approved subject for all authorized work and adds SDD-SEC-01, SDD-EVID-01, SDD-QUAL-01 (remediation Phase 3). Main stays pre-pilot (DEC-066).
- **Gate 1, revision v0.5** — DEC-082 approves package `2bd486b4` (constitution v0.5 adopted DEC-081; decision DEC-080; review RV5 by Demo, PRG-330). v0.5 is now the governing approved subject; it changes delivery controls only (C-36, C-37, ADR-007, plan §1, tasks §17) and adds no work package, so the authorized packages above are unchanged.
- **Gate 1, revision v0.6** — DEC-088 approves package `1d7e7b9a` (constitution v0.6 adopted DEC-087; decision DEC-086; review RV6 by Demo with RV6-F2 and RV6-F3 resolved by the approver and the reviewer's hash output recorded as supplied, PRG-414). v0.6 is now the governing approved subject; it changes delivery controls only (C-34, C-36, C-37, ADR-007, plan §1, tasks §17) and adds no work package.
- **Gate 1, revision v0.7** — DEC-090 approves package `3c9db733` (decision DEC-089; review RV7 by Demo: RV7-F1 closed by the reviewer, points 2–3 concluded, hash output posted with a short statement, PRG-429; `spec-debt-DEC-089` resolved). v0.7 is now the governing approved subject; it changes the evaluation path only (plan §4.1–§4.4, §7, ADR-005, T-PLAN03-06) and adds no work package.
- **No Gate 2 has been recorded.** Everything under `app/` is *reported complete*, not accepted (C-15).

## 3. Working mode and standing authorizations

- Agents may author SDD artifacts and living records and commit **locally**; pushes, spend, provisioning, remote settings and gate verdicts stay Stephen's — DEC-007 ("continue until you need my manual work/decision"), reaffirmed in DEC-023 ("autonomous the rest").
- Implementer = a coding agent driven by Stephen; code lives under `app/` on branch `impl/first-wave` in this repository; `sdd/**` stays immutable except the records; the implementer writes `progress.md`, never `decisions.md` — DEC-041. Each implementer session still needs Stephen's session authorization for `app/` writes (practice since PRG-008).
- Cloud sessions (claude.ai/code): the agent commits on the session branch and pushes that branch only (C-37 v0.5, DEC-081); Stephen opens the pull request with Create PR on the session screen or from the compare link the agent gives (Create PR seen and used since PRG-349; PRs open under Stephen's account); DEC-078's no-push route is superseded. The personal cloud environment `cyberos` holds all secrets of `app/.env.local` plus the Supabase CLI token, production included, until SETUP-01 — DEC-078; since DEC-079 cloud sessions do no database work, so removing the production values and the CLI token is open as `cloud-secrets` (PRG-399) (amends DEC-069 for cloud sessions; setup in `sdd/plan/ops/cloud-sessions.md`; first-session checks open: `cloud-first-session`).
- Database steps of cloud-directed work (read-only checks, staging pushes, remote suite, main pushes under DEC-066) run in a Remote Control session on Stephen's Mac (`claude remote-control` in the repository root); Anthropic-hosted cloud sessions cannot reach Postgres (HTTP/HTTPS proxy only) and do not try — DEC-079.
- C-37 revised (DEC-080) and adopted with constitution v0.5 (DEC-081): in a cloud session the agent pushes its own session branch, never impl/first-wave, other branches or tags, never force-pushes, never opens, approves or merges; Stephen opens PRs, a non-author approves. Create PR needs that push (PRG-319). In local and Remote Control sessions the agent still never pushes (DEC-069).
- Session-continuity methodology (status tool, progress log, arrival protocol) — DEC-040.
- Database: migrations 0001–0010 applied to the main Supabase project — DEC-042; 0011–0012 applied to main and staging (PRG-054, PRG-056); 0013–0023 applied to staging and to main (main by DEC-064, PRG-159); 0024 applied to main under DEC-065 (PRG-164); 0025–0027 applied to staging (PRG-290, remote run PRG-291) and to main under DEC-066 per-push authorization (PRG-294), main schema 0027; 0028–0031 (SDD-AI-PORT-01, DEC-083) applied to staging (PRG-356, PRG-374) and to main under DEC-066 per-push authorization (PRG-378); 0032–0033 to staging (PRG-469/470) and main (PRG-474); 0034–0035 to staging (PRG-510/511) and main (PRG-514), main schema 0035 (PRG-085, PRG-090, PRG-118, PRG-123, PRG-127, PRG-131, PRG-135, PRG-140). **Main is a pre-pilot environment until SETUP-01 — DEC-066**: its schema history is not accepted capability; the pilot starts from an accepted release by a clean cut-over. Migrations to main: only with Stephen's explicit per-push authorization naming the files, after they pass staging, each push recorded with file SHA-256, schema version and configuration digest — DEC-066 (DEC-065 superseded); anything else on main still needs its own authorization.
- UI-pass test rows on main (draft, discovery, package, revision #1) exist as labelled test data — DEC-043 (done; rows persist by design).
- Workstation devices and T2 attestations are recorded on main (pre-pilot, labelled test data, not carried into the pilot) through the app run locally on Stephen's Mac; DEC-084 also authorizes synthetic-fixture evaluation jobs and proposals there, but since DEC-085 the harness runs locally and writes no rows on main, so none are written unless a later decision routes evaluation runs through the server — DEC-084, DEC-085.
- The agent corrects Create PR's generated description on pull requests from its own cloud session branches when it misstates contents or checks, and tells Stephen; head commits, CI and approvals untouched — DEC-085. The evaluation harness (T-PLAN03-06) runs locally on the connector code: no server, no enabled profile, no rows on main — DEC-085.
- Pull-request approval becomes optional on PRs opened under Stephen's account (merge on the required checks; human review on request; PRs from anyone else still need a non-author approval); code PRs (app/, sdd/tools/, .github/) get an independent agent review posted as evidence, never approval; the tasks of one feature or work package share one branch and one PR, one commit per task or distinct piece, merge commits only; the ruleset's bypass actor is removed — DEC-086. In force: constitution v0.6 adopted (DEC-087), revision v0.6 approved at Gate 1 (DEC-088). The ruleset matches since 2026-10-05 23:30 +07 (PRG-417).
- Evaluation measures `discovery.propose` as the GUI uses it (drafts plus selected context in, proposed draft out); the local harness on the connector's job path qualifies profiles, with server-side composition, context authorization and allowance decided by AC-05, AC-07 and AC-27 — DEC-089. Stated in the approved plan by revision v0.7 (Gate 1 DEC-090, `spec-debt-DEC-089` resolved PRG-429); fixture authoring (T-PLAN03-02) follows, on the revised §4.2.
- Gold keys of the fixture set EVAL-FIXTURES-v0.2 are reviewed before the freeze by Demo as second judge (plan §4.8) — DEC-091.
- EVAL-FIXTURES-v0.2 is **frozen**: fixtures.json `f7831b3f…5fd045`, fixtures.md `614a607f…86a1c9`; gold keys reviewed by Demo without findings (PRG-443, caveat recorded); FX-10 left to the app tests; any change is a new set v0.3; the hashes go into the evaluation contract at T-PLAN03-04 — DEC-092.
- An AI proposal that does not keep the draft's fields and types is refused as invalid_output: not stored, not flagged; the job ends failed and manual editing stays available. Shape: every draft field kept, only the nine discovery fields added with their FX-07 types, other fields keep the draft's JSON type. Implemented by d6735bf0 and migration 0033 (staging PRG-469/470, main PRG-474) for AI output on the connector job path; the agent review's findings on the rule stay open as `pr257-review-findings` (PRG-469); the approved spec does not state the rule, so `spec-debt-DEC-093` is open until a revision does - DEC-093.
- Members post proposals as manual only: the members' proposals endpoint refuses source "ai" (422), so every AI proposal comes from the connector, shape-checked under DEC-093; implemented by 3208e26b and migration 0035 (staging PRG-510/511, main PRG-514; `member-ai-source-proposals` resolved PRG-515); spec debt `spec-debt-DEC-094`, paid with spec-debt-DEC-093 - DEC-094.
- Members file questions and assumptions as manual only too; source 'ai' in any discovery table is written only by connector_result (0033); same implementation (3208e26b, 0035); joins spec-debt-DEC-094 - DEC-095.
- C-37's independent agent review is not needed for a pull request whose only change under app/, sdd/tools/ or .github/ is the block sdd_docs.py generates (the gate's generated-docs check proves it); any other change there, a hand edit of the block included, still needs it; `spec-debt-DEC-096` until a constitution revision states it - DEC-096.
- Repository access control: B2 through revision v0.8. Every change by anyone but Stephen goes through a pull request with another human's approval (review-evidence, DEC-086); the gap that the review-evidence check can be passed by a workflow the pull request itself edits closes when code-owner review is required with CODEOWNERS owning /.github/ (zintaen, cyberskill-demo), so Stephen's own .github/ pull requests then need Demo. That rule waits for revision v0.8 (ADR-007 Decision 4, C-34, C-37) and its Gate 1: until then the root CODEOWNERS is only the suggested-reviewer list, and new members get Read or Triage, never Write. Tag and legacy/v1 rulesets now. The exemption is sdd.toml's approval_optional_authors, not a GOD override - DEC-097 (read-back PRG-546; draft `sdd/plan/ops/revision-v0.8.md`; open: spec-debt-DEC-097, approver-list, agent-identity, member-write-access).
- CI (since PR #197, 2026-10-04): `sdd-gate.yml` — required check `gate` (app checks, records check, generated docs, tool tests, dependency audit, secret scan) on every push to `impl/first-wave` and every pull request; `review-evidence.yml` — required check `review-evidence` (DEC-070), re-run on reviews by `review-evidence-rerun.yml` (PR #202). Replaces the tests-only workflow (PRG-048) and `records-check.yml`.
- Drafting history: SDD v0.1 drafts authored and committed locally under DEC-007 — DEC-008; PLAN-01 architecture proposals and annexes drafted — DEC-025 (both historical; their content was approved at Gate 1).

## 4. Spend and environment facts

- Spend authorized for the pilot environment — DEC-017, **as amended**: PITR line withdrawn (DEC-027); Vercel Pro platform fee not incremental because the CyberSkill Pro team already exists (DEC-024); extra deploying seat not taken up until an engineer is named (DEC-029). Any other add-on, cloud AI spend or evaluation budget needs its own entry.
- Supabase: new project **CyberOS** `prkbpllelbuiuqntyelk`, Pro organization CyberSkill, Singapore — DEC-016 (new project, old one deleted by Stephen), DEC-022 (created), DEC-026 (compute Small, automatic RLS on, Spend Cap on, Vercel spend alert set). Regions Singapore / `sin1` — DEC-014. DEC-015 was the observation of the old project and is historical.
- Vercel Blob store `cyberos-blob` (private, SIN1) exists, not yet connected; its token is created only when the mirror job is built — DEC-024.
- Recovery design: 30-minute logical exports to Blob plus copy-on-bind attachment mirror; **PITR permanently off**; D-025 unchanged — DEC-027 (P02-8), which supersedes the PITR variant of DEC-002 (the mirror part of DEC-002 stands) and the deferral reading of DEC-023. Export runner still to be settled in T-PLAN02-06 (open: `T-PLAN02-06-runner`).
- Environment snapshot (no secrets): `sdd/plan/ops/environment.md`. Known expiries there: CLI token `cyberos-cli-2026-10b` expires **2027-01-02** (renewed PRG-174; open: `cli-token-renewal-2027-01-02`); SSL enforcement on for staging and main (PRG-287, PRG-298); the new `sb_secret_` key was rejected on the REST path — revisit (open: `sb-secret-key-revisit`).

## 5. Policy constraints in force

- Paid-AI cap **USD 0 / month**, no evaluation budget; local workstation candidates only — DEC-021.
- Assurance tier **T2** for protected content, T1 for synthetic fixtures, T3 reserved — DEC-019. Workstation prompt/output logs and caches kept ≤ 7 days and cleared at re-attestation — DEC-020.
- Late-detected logical corruption: restore to the pre-incident point in a new project, reconcile immutable records by hand, disclose loss — DEC-011 (P02-1).
- Roster: designated approver Stephen Cheng; eligible second reviewer Demo (`demo@cyberskill.world`), confirmed a distinct pilot colleague — DEC-010, DEC-013 (DEC-012 recorded Demo provisionally and is superseded by DEC-013). Demo is admitted and a member of the first project (PRG-074). Demo is also the **evidence reviewer (QA)** — criterion testability at Gate 1, evidence review at Verify and Gate 2, before the approver's verdict — DEC-067, in effect since his written acceptance of 2026-10-04 03:41 +07 (PRG-177). Every pull request into `impl/first-wave` is opened by Stephen and approved by someone other than its author (the author cannot approve) — DEC-069; in cloud sessions the agent pushes its own session branch (DEC-080, DEC-081); the approval message is optional (DEC-077, amending DEC-070's `Checked:` requirement); from the adoption of constitution v0.6 approval is optional on Stephen's own PRs (DEC-086). In the 54 PRs merged since the pull-request rule, approvals carried no review content and 45 merges were made by the cyberskill-demo account (REC-AUDIT-003, PRG-397). GitHub's paid Secret Protection and Code Security stay off; gitleaks and Semgrep in the gate instead; revisit at SETUP-01 or a second committer — DEC-071. Criterion assessments on a delivery are recorded only by the evidence reviewer, never by its contributors or submitter; any member raises findings; the approver or the raiser resolves them — DEC-068 (practice until v0.4 and its migration enforce it; spec-debt-DEC-068).
- Recovery operators: Stephen primary, Demo backup, Saigon business hours; drills before live use, quarterly, and after schema/plan/region changes; primary switches to the implementing engineer once one is named (new entry then) — DEC-018.
- Workstation inventory (two Apple-silicon machines, LM Studio; Ollama installed later) — DEC-030; evaluation candidate set: two LM Studio models plus Ollama `gemma4:e4b` on Stephen's machine; provenance, licence and digests captured at attestation — DEC-031. `gemma4:e4b` is pulled on Stephen's machine (seen by the live inspect, digest `dc35e8d9…`, PRG-359; `ollama-pull` closed).
- Release authority: S (org admin) as a current member of the project records deployed releases; Gate 2 stays with A — DEC-062. Recording a release in the app is not deploying (§7 prohibition stands).
- GOD role design: process rules only, every override recorded and visible — DEC-044; grant and revocation by S only, holders cannot propagate — DEC-045. Both are now embodied in baseline v0.2 / constitution v0.2.
- Revision v0.4 choices (texts of v0.4; govern once it is adopted and approved): no separate designer, evidence reviewer checks screens against Playwright screenshots; Playwright smoke per journey; vulnerability deadline critical 7 d / high 30 d; allowed coding agents per DEC-041, Claude Code in use; monthly process review; Stephen sole human committer, agent commits co-author-trailed; session idle 7 d, HSTS one year, configuration digest definition — DEC-072.
- Workstation attestation (T2) valid at most **30 days**, lapsing earlier on configuration drift or revocation; 0028–0031 go to main together under one later DEC-066 per-push authorization; LM Studio API token authentication to be turned on by Stephen — DEC-083 (token on, T1 confirmed, PRG-375; main push done, PRG-378).
- Evidence-reviewer designation: made and changed only by S, like approver appointment (texts of v0.4) — DEC-073.
- Pull-request approval: any approval by someone other than the author on the head commit counts; message optional; C-11 gate reviews and evidence reviews keep C-36's depth — DEC-077 (amends DEC-070; text of C-36/ADR-007 follows in the next revision).
- Phase 3 PR batch (#205–#219) merged with the up-to-date rule paused for the batch only; ruleset restored — DEC-076.
- Review procedure for C-11 reviews: published package first; reviewer records what was examined and how hashes were checked — DEC-036 (set after RV1; applied to RV2 in DEC-050).

## 6. Open decisions owned by Stephen (same ids as the `pending:` tokens)

| Id | Decision needed | Since |
|---|---|---|
| F-01 | Is T-PORT01-03 (trusted recovery import) in the first wave? Work proceeded on "no" (PRG-042) | PRG-006 |
| P03-2, P03-6, P03-7 | Evaluation threshold values; default profile; re-evaluation cadence | PRG-001 |
| T-PLAN02-06-runner | Export runner: Vercel cron function vs GitHub Actions schedule (DEC-027) | PRG-001 |
| README-licence | **Undefined** — the token was seeded in PRG-001 without a definition anywhere; Stephen to state what it meant or close it | PRG-001 |
| P02-4-extra-seat | Vercel deploying seat, only when an engineer is named (DEC-029) | PRG-001 |
| preview-environment | Isolated environment for the first Gate 2 (T-READY01-01) and the recovery drill (T-PLAN02-09); since revision v0.7 (DEC-090) qualifying evaluation runs need none: Vercel projects are still pending and no decision authorizes a preview deployment | PRG-399 |
| cloud-secrets | Remove the production connection string, service-role key and Supabase CLI token from the cloud environment (unused since DEC-079; supersedes DEC-078 (2)); retire the account-level CLI token at SETUP-01 | PRG-399 |
| approver-list | Should approvals be limited to named accounts (ruleset required reviewers or CODEOWNERS) instead of any non-author with access? Before the v0.8 package is frozen (DEC-097) | PRG-547 |
| agent-identity | Should agents get their own GitHub identity, so their pull requests are not opened under zintaen and need a human approval? Before the v0.8 package is frozen (DEC-097) | PRG-547 |
| member-write-access | No member gets the Write role until the code-owner rule of revision v0.8 is active and read back; Read or Triage until then (DEC-097) | PRG-547 |

## 7. Standing prohibitions (no session does these without a new DEC row)

Push or merge; deploy or release; live pilot use; enable any inference profile or pull models for use; spend beyond §4; apply migrations to main other than with Stephen's per-push authorization under DEC-066 (staging-passed schema migrations, pushed by Stephen); grant GOD or record an override (none before the GOD-role Gate 2 — DEC-051); change GitHub or Supabase settings; give any member the Write role before the v0.8 code-owner rule is active and read back (DEC-097); edit any approved-subject file (a change is a new revision needing renewed Gate 1); touch the legacy branch (`main`, renamed `legacy/v1` under DEC-053), `batch/*` branches or `v1.x` tags. A GOD override is a human action recorded in the GUI or the decision log; agents never invoke, assume or anticipate one (OPS-PROP-001 §6).

## 8. Historical or superseded (recorded; nothing further to act on)

DEC-002 (PITR variant superseded by DEC-027; mirror stands) · DEC-006 (custody executed) · DEC-008 (v0.1 drafts) · DEC-009 (constitution v0.1 → v0.2 by DEC-047) · DEC-012 (provisional reviewer → DEC-013) · DEC-015 (observation of the old Supabase project) · DEC-016 (done — new project exists) · DEC-022 (done) · DEC-023 (PITR deferral reading superseded by DEC-026/DEC-027; working mode stands) · DEC-025 (drafting batch) · DEC-028, DEC-032 (custody complete) · DEC-033, DEC-034, DEC-035, DEC-037, DEC-038 (first Gate 1 readiness and review records) · DEC-043 (UI-pass rows, done) · DEC-048, DEC-049, DEC-050 (GOD-role readiness and review records) · DEC-054 (v0.3 path, done) · DEC-065 (superseded by DEC-066) · DEC-056, DEC-057, DEC-058, DEC-059, DEC-060 (v0.3 readiness and review records) · DEC-052 (tags created, branches retired, issues closed).

## Change log

| Date | Change | By |
|---|---|---|
| 2026-10-03 | Register created from the full decision log (DEC-001 … DEC-052) and the progress log through PRG-091, per the SDD process audit of 2026-10-03 (`sdd/records/audit-2026-10-03-sdd-process.md`) | Claude (analyst), under Stephen's option A |
| 2026-10-03 | DEC-053 registered (T-BOOT-06 = A); T-BOOT-06 removed from the open table | Claude (analyst) |
| 2026-10-03 | T-BOOT-06 executed and verified (PRG-097); branch facts updated in §1 | Claude (analyst) |
| 2026-10-03 | DEC-054 registered (v0.3 path); T-GOD-02-gate2 removed from the open table (decided; the work becomes the Gate 2 half of T-GOD-02 in v0.3) | Claude (analyst) |
| 2026-10-03 | DEC-055 registered (constitution v0.3 adopted as text) | Claude (analyst) |
| 2026-10-03 | DEC-056 registered (v0.3 ready for review) | Claude (analyst) |
| 2026-10-03 | DEC-057 registered (RV3 facts) | Claude (analyst) |
| 2026-10-03 | DEC-058 registered (P-G1-4 = A; #188 edit by the approver's account) | Claude (analyst) |
| 2026-10-03 | DEC-059 registered (Demo's RV3 comment) | Claude (analyst) |
| 2026-10-03 | DEC-060 registered (RV3 review record) | Claude (analyst) |
| 2026-10-03 | DEC-061 registered (Gate 1 v0.3); constitution v0.3 governs; second wave authorized | Claude (analyst) |
| 2026-10-03 | DEC-062 registered (release authority = S as project member); database line updated to 0013–0020 on staging; second wave reported complete (PRG-143) | Claude (analyst) |
| 2026-10-03 | DEC-063 registered (Gate 1 third wave on unchanged 4d33b530); authorized-packages line added | Claude (analyst) |
| 2026-10-04 | DEC-064 registered (0013–0023 to main authorized for a local browser pass); database line updated | Claude (record) |
| 2026-10-04 | Database line: 0013–0023 now on main too (PRG-159) | Claude (record) |
| 2026-10-04 | DEC-065 registered (keep main in step with staging-passed migrations) | Claude (record) |
| 2026-10-04 | DEC-066 registered (main pre-pilot until SETUP-01; per-push authorization replaces DEC-065); DEC-067 registered (evidence reviewer = Demo); remediation wave PLAN-RW-001 and audit REC-AUDIT-002 (PRG-167) | Claude (analyst) |
| 2026-10-04 | DEC-068 registered (assessor roles = evidence reviewer only); assessor-roles removed from §6 | Claude (analyst) |
| 2026-10-04 | DEC-069 registered (Stephen pushes and opens PRs, Demo approves; agent never pushes) | Claude (analyst) |
| 2026-10-04 | DEC-070 registered (review evidence enforced by the required check review-evidence) | Claude (analyst) |
| 2026-10-04 | DEC-071 registered (no spend on GitHub security add-ons for now) | Claude (analyst) |
| 2026-10-04 | §3 CI line restated: sdd-gate and review-evidence workflows replace the tests-only and records-check workflows | Claude (analyst) |
| 2026-10-04 | DEC-072 registered (revision v0.4 open choices, defaults accepted); e2e-automation removed from §6 (decided: Playwright smoke, T-QUAL01-04) | Claude (analyst) |
| 2026-10-04 | DEC-073 registered (evidence-reviewer designation by S) | Claude (analyst) |
| 2026-10-04 | DEC-074 registered (constitution v0.4 adopted); §1 updated | Claude (analyst) |
| 2026-10-04 | DEC-075 registered (Gate 1 approve 8b8f8de8, revision v0.4; SDD-SEC-01, SDD-EVID-01, SDD-QUAL-01 authorized); review-depth-standard removed from §6 (C-36 in force) | Claude (analyst) |
| 2026-10-05 | DEC-076 registered (Phase 3 batch handling); DEC-077 registered (PR review message optional) | Claude (analyst) |
| 2026-10-05 | §3 database line: 0025–0027 on staging and main (PRG-290, PRG-294); §4: CLI token expiry corrected to 2027-01-02 (PRG-174), SSL enforcement on both projects (PRG-287, PRG-298) | Claude (analyst) |
| 2026-10-05 | DEC-078 registered (cloud sessions: agent commits, Stephen uses Create PR; secrets in the personal cloud environment) — §3 | Claude (analyst) |
| 2026-10-05 | DEC-079 registered (database steps via Remote Control on Stephen's Mac) — §3 | Claude (analyst) |
| 2026-10-05 | DEC-080 registered (revise C-37: agent pushes its own cloud session branch; draft rev/v0.5) — §3 | Claude (analyst) |
| 2026-10-05 | DEC-081 registered (constitution v0.5 adopted) — §1, §3 | Claude (analyst) |
| 2026-10-05 | DEC-082 registered (Gate 1 approves revision v0.5, 2bd486b4) — §1, §2 | Claude (analyst) |
| 2026-10-05 | §1 custody: gate1-v04-8b8f8de8 and gate1-v05-2bd486b4 tags listed (PRG-340) | Claude (analyst) |
| 2026-10-05 | §3 cloud-session PR route (Create PR seen, PRG-349) and database line (0028–0030 on staging, PRG-356); §5 gemma4:e4b pulled (PRG-359); §6 ollama-pull removed (closed PRG-359), attestation-cadence added (PRG-350) | Claude (analyst) |
| 2026-10-05 | DEC-083 registered (attestation cadence 30 days; 0028–0031 to main together; LM Studio token on) — §5; attestation-cadence removed from §6 | Claude (analyst) |
| 2026-10-05 | §3 database line: 0028–0031 on staging and main, main schema 0031 (PRG-374, PRG-378); §5 DEC-083 line notes LM Studio token on (PRG-375) | Claude (record) |
| 2026-10-05 | DEC-084 registered (attestations and evaluation runs recorded on main via the local app) — §3 | Claude (analyst) |
| 2026-10-05 | DEC-085 registered (PR-description corrections by the agent; local evaluation harness) — §3 | Claude (analyst) |
| 2026-10-05 | DEC-086 registered (PR approval optional on Stephen's PRs from v0.6 adoption; batching; bypass actor removed) — §3, §5 roster; §1 ruleset and file-header lines corrected, §3 DEC-084/DEC-085 reconciled, §3 cloud-secrets note, §6 eval-path, preview-environment, cloud-secrets, bypass-actor added (REC-AUDIT-003, PRG-396…399) | Claude (analyst) |
| 2026-10-05 | DEC-087 (constitution v0.6 adopted) and DEC-088 (Gate 1 approves revision v0.6, 1d7e7b9a) registered — §1, §2, §3 | Claude (analyst) |
| 2026-10-05 | PR #251 merged, tag gate1-v06-1d7e7b9a, ruleset set to revision v0.6 (PRG-417) — §1, §3; bypass-actor removed from §6 | Claude (analyst) |
| 2026-10-05 | DEC-089 registered (evaluation measures discovery.propose; the local harness qualifies) — §3; eval-path removed from §6 | Claude (analyst) |
| 2026-10-06 | DEC-090 registered (Gate 1 approves revision v0.7, 3c9db733) — §1, §2, §3 | Claude (analyst) |
| 2026-10-06 | §6 preview-environment narrowed (evaluation needs none since DEC-090); plan03-fixtures-freeze added (PRG-433) | Claude (analyst) |
| 2026-10-06 | DEC-091 registered (Demo is second judge for the gold keys) — §3, §6 | Claude (analyst) |
| 2026-10-06 | DEC-092 registered (EVAL-FIXTURES-v0.2 frozen, FX-10 left to app tests) — §3; plan03-fixtures-freeze removed from §6 | Claude (analyst) |
| 2026-10-06 | DEC-093 registered (off-shape AI proposals refused as invalid_output; choice of PRG-461) - section 3; proposal-shape-dec resolved, spec-debt-DEC-093 opened (PRG-478) | Claude (analyst) |
| 2026-10-06 | DEC-094 registered (members post proposals as manual only) - section 3; member-ai-source-other added to section 6 (PRG-482) | Claude (analyst) |
| 2026-10-07 | DEC-095 registered (questions and assumptions manual only, choice of PRG-486) - section 3; member-ai-source-other removed from section 6 (answered PRG-486); section 3 database line through 0035 on main (PRG-514) | Claude (analyst) |
| 2026-10-07 | DEC-096 registered (generated status lines need no agent review) - section 3 | Claude (analyst) |
| 2026-10-07 | DEC-097 registered (repository access control: B2 through revision v0.8; tag and legacy/v1 rulesets now; Read or Triage for new members until then) - sections 1, 3, 6, 7; approver-list, agent-identity, member-write-access added to section 6 (PRG-547) | Claude (analyst) |
