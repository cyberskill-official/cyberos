# CyberOS

CyberOS is a brand-new product. SDD is its first module and the means of building the rest: building the builder.

## Where things are

- `docs/product/baseline.md` — **Product Baseline v0.1, accepted for detailed engineering planning only** (Stephen Cheng, 2026-09-30T08:00:17Z). The accepted subject is frozen byte-for-byte between its markers (99,880 bytes, SHA-256 `7f0bba0f2b4123ca121cb978633d586a02cfef64f5c82c737a0fe49ee743681e`). Never edit this file or the two review files beside it; custody is commit `e741369d`, tag `baseline-v0.1-accepted`.
- `docs/product/baseline-v0.2.md` — **Product Baseline v0.2, accepted** (Stephen Cheng, 2026-10-02T16:27:47Z, DEC-046): v0.1 plus the additive GOD-role deltas of OPS-PROP-001 §1 (role GOD, D-026, recorded-override clauses). Frozen subject 102,176 bytes, SHA-256 `2618e24b4ab7f2b22520f403989afb3c1e3523442968669826af587f264747ba`; tag `baseline-v0.2-accepted`. Never edit. Where v0.1 and v0.2 differ, v0.2 governs.
- `sdd/constitution.md` — governing constraints (version and adoption: the generated block below).
- `sdd/specs/sdd-first-gui/spec.md` — the versioned specification set for the first usable GUI.
- `sdd/plan/plan.md`, `sdd/plan/architecture.md` and `sdd/plan/adr/` — engineering plan, architecture proposals and architecture decision records.
- `sdd/tasks/tasks.md` — bounded tasks, dependencies, deciding evidence.
- The four files above plus the ADRs form the **approved subject**; the Gate 1 verdicts that govern it are in the generated block below (custody tags `gate1-*`). Approved files keep the frontmatter they had when hashed, because an approved file cannot be edited (C-13); approval state is derived by the status tool from the gate rows, never read from a file header.
- `sdd/records/decisions.md` — append-only decision log (the authority); the source loaded once into SDD under D-018.
- `sdd/records/standing.md` — **standing register**: what is in force now, pointing at the decision rows; read it on arrival instead of the whole log. Every DEC row must be reflected in it (the status tool fails otherwise).
- `sdd/records/progress.md` — append-only progress log (status separate from approval); `sdd/tools/status.py` — read-only status derivation; `sdd/records/*.md` — other dated records (gate guide, audits).
- `sdd/plan/ops/` — living annexes: environment snapshot (no secrets), runbook, first-wave handoff bundle, GOD-role proposal, cloud-session setup; `sdd/plan/eval/` — evaluation annexes (attestation, fixtures, inventory).
- `app/` — the implementation of the authorized work packages (Next.js + Supabase; migrations under `app/supabase/migrations/`), on branch **`impl/first-wave`** (DEC-041). Everything there is *reported complete* until a Gate 2 accepts it (C-15). `app/README.md` describes the layers. `.github/workflows/sdd-gate.yml` runs app checks, the records check, a dependency audit and a secret scan on every push and pull request; its `gate` job passes only when all do.

Derived status (regenerated from the logs by `python3 sdd/tools/sdd_docs.py --write`; never edit by hand):

<!-- BEGIN GENERATED STATUS — written by sdd/tools/sdd_docs.py --write; status.py --check fails when stale -->
- Constitution: CONST-SDD-001 v0.6, adopted DEC-087.
- Gate 1 verdicts: DEC-039 approved `2da52a92`; DEC-051 approve `a04a9795`; DEC-061 approve `4d33b530` (scope SDD-GUI-01, SDD-GUI-02, SDD-GUI-03, SDD-PORT-01, SDD-SOURCE-01, SDD-GOD-01, SDD-GUI-04); DEC-063 approve `4d33b530` (scope SDD-ADAPT-01, SDD-AI-PORT-01, SDD-PLAN-02, SDD-PLAN-03, SDD-READY-01); DEC-075 approve `8b8f8de8` (scope SDD-SEC-01, SDD-EVID-01, SDD-QUAL-01); DEC-082 approve `2bd486b4`; DEC-088 approve `1d7e7b9a`; DEC-090 approve `3c9db733`.
- Governing approved subject: `3c9db733` (DEC-090); approval state lives in these rows, never in file headers.
- Gate 2 verdicts: none yet — nothing is accepted; implementation is *reported complete* only.
- Implementation: `app/` with 35 migrations (latest `0035_member_source_manual.sql`).
- Main Supabase project schema: `0035_member_source_manual` (PRG-514); pushes only with Stephen's per-push authorization — see the standing register.
- CI: `.github/workflows/kit-release.yml`, `.github/workflows/review-evidence-rerun.yml`, `.github/workflows/review-evidence.yml`, `.github/workflows/sdd-gate.yml`.
- Live view: `python3 sdd/tools/status.py`; what is in force: `sdd/records/standing.md`.
<!-- END GENERATED STATUS -->
- The default branch is **`impl/first-wave`** (DEC-053, T-BOOT-06 done 2026-10-03): a fresh clone lands here. Branch `legacy/v1` (formerly `main`) holds the legacy CyberOS v1.14.0 with its own AGENTS.md; it is not this product and is never worked on.

Lifecycle: **Constitution → Specification → Plan → Tasks → Gate 1 → external implementation/generation/verification → Gate 2 → separately authorized release.** Baseline acceptance is not Gate 1. Nothing in this repository is implemented, provisioned, deployed or paid for unless the decision log says so; the standing register summarizes what it says.

## Arrival protocol — every new session, any agent, no handoff file

Status is derived from the records, never narrated by the previous agent. On arrival:

1. Run `python3 sdd/tools/status.py` (read-only) and read **all** of its output. It reports: git state, unpushed work and the remote's default branch; a derived repository map; custody integrity of the frozen records; the latest decision-log entries; gate verdicts; whether any approved file has been edited since its Gate 1 (drift); standing-register coverage; the **task board** (every task in `tasks.md` against the progress log, with the work packages a gate authorizes); open items with age and origin; caveats recorded only in prose; GOD overrides; sessions and the last `next:`; timestamp sanity. `--check` exits non-zero on failures (CI runs it); `--all` expands untouched work packages.
2. Read `sdd/records/standing.md` (what is in force) and the progress rows since the last `session:end` the tool shows. Open `sdd/records/decisions.md` in full only when the register points you to a row or you are about to decide in that area. Decisions the log resolves are settled; do not re-ask them.
3. If the status tool reports a failed integrity check or approved-content drift, stop and report before anything else. If it reports a *possibly live* session (a `session:start` less than six hours old with no `session:end`), coordinate before writing anything: one writing session per clone at a time.
4. Append a row with `session:start` to `sdd/records/progress.md` naming what you will work on; append rows as work progresses (`pending:<ID>` opens an item, `resolves:<ID>` closes the same id; `caveat:<PRG-id>` says a caveat recorded in that row's prose is now tracked or closed); before you stop, append a row with `session:end` and `next:<the recommended next step>`, commit, and push. Those rows are the handoff.
5. Continue from the task board, the open items or the last `next:`, or ask exactly one question.

Conventions the status tool depends on:

- **Approved subject** (immutable once a Gate 1 names it): `sdd/constitution.md`, `sdd/specs/**`, `sdd/plan/plan.md`, `sdd/plan/architecture.md`, `sdd/plan/adr/**`, `sdd/tasks/**`. **Living records and annexes** (append or update freely, dated): `sdd/records/**`, `sdd/plan/ops/**`, `sdd/plan/eval/**`, `sdd/tools/**`.
- Gate verdict rows carry machine-readable tokens: `gate:1 verdict:approve subject:<commit> scope:<SDD-XXX-nn,...>` (or `gate:2 verdict:accept|reject subject:<commit>`), in addition to the prose. The register's `authorized-packages:` lines carry the same for verdicts recorded before this convention.
- Task rows carry `task:<T-ID>` in the subject cell and the task's status in the status cell (`not started / in progress / blocked / reported complete`); the board shows the latest row per task.
- Open-item ids are task ids (`T-…`), finding ids (`F-nn`), decision ids (`P0x-n`) or a slug **defined in the row that opens it**; `resolves:` reuses the exact id (not a suffixed variant).
- Timestamps come from the clock, never from memory: `date '+%Y-%m-%d %H:%M %z'` on a machine set to Asia/Saigon; on a machine without that time zone (cloud containers often lack time-zone data and silently print UTC) use `date -u -d '+7 hours' '+%Y-%m-%d %H:%M +07'` (LSN-017). Rows must not travel back in time.
- Facts about GitHub or database state (who merged, whether a check passed or was bypassed, a ruleset, a schema version) enter a record only from read-back output — the API or CLI, or Stephen's screenshot — cited in the row; anything else is written as reported by its source and marked unverified (LSN-023, REC-AUDIT-003).
- A literal `|` inside a table cell is written `\|`. Decision rows have 5 cells, progress rows 6. IDs are sequential (`DEC-nnn`, `PRG-nnn`); take the next number after `git pull`, and if two sessions collide, the later one renumbers before pushing (the tool flags duplicates).
- Every new DEC row is reflected in `sdd/records/standing.md` in the same session.
- **Remediation-wave conventions** (REC-AUDIT-002, PLAN-RW-001; from 2026-10-04 — the status tool enforces them from RW-ENF-04 on):
  - One task per commit, its id first in the subject (`app: T-… …`). From constitution v0.6 (DEC-086): the tasks of one feature or work package go on one branch and one pull request; other related work (the session's records, a fix found on the way) joins it; unrelated work gets its own pull request; distinct pieces of work keep separate commits; merge commits only. Until v0.6 is adopted, one pull request per task (C-37 v0.5).
  - A task row names `files:` (planned before work where possible), `deviations:` (anything the task text asks for that the work does not do, or `none`) and `docs:` (docs changed, or `none`). The check row after it names `commit:<sha>` (the exact commit tested), `checks:<suite: files/tests passed>` and, once reports are stored, `report-sha256:<digest>`.
  - After each migration reaches the staging branch, Stephen runs the full remote suite; the row names the commit tested. Role probes in remote mode run on one pinned connection (PRG-085, PRG-122).
  - Migrations reach main only with Stephen's per-push authorization naming the files, recorded with each file's SHA-256, schema version and configuration digest (DEC-066).
  - Spec debt: when a decision settles something the approved spec does not state, open `pending:spec-debt-<DEC-id>`; only the revision that states it resolves it.
  - Every opening row names an owner and a due point for each item it opens (`owner … due …` in its prose).
  - Cloud sessions (claude.ai/code, `claude --cloud`): the agent commits on the session branch and pushes that branch only, never `impl/first-wave`, another branch or a tag; Stephen opens the pull request on GitHub from the compare link the agent gives (`https://github.com/cyberskill-official/cyberos/compare/impl/first-wave...<branch>?expand=1`) or with **Create PR** on the session screen, which opens it under Stephen's account (seen since 2026-10-05, PRG-349). Create PR's generated description has overstated the checks: the agent compares it with the task rows and corrects it with Stephen's approval. After a merge GitHub deletes the session branch, so the next push needs a new pull request (C-37 v0.5, DEC-081). Local and Remote Control sessions: the agent never pushes. Environment, setup script and first-session checks: `sdd/plan/ops/cloud-sessions.md`.
  - When a branch is ready for its pull request, the agent's hand-over message suggests (DEC-109): a **title** in the commit-subject form `<area>: <what changed> (<ids>)`, under 72 characters; a **description** that fills `.github/pull_request_template.md` from the records, never from memory (What: each commit with its task or item id and the PRG rows; Checks: only what the binding rows record, with the commit and the counts; Agent review: left for the link; For the reviewer: only when a human review is requested); and, when the pull request changes `app/`, `sdd/tools/` or `.github/` (C-37) or Stephen asks for a review, a copy-ready **review prompt** for the separate agent session, naming the repository, the head commit, what the work answers (items, earlier reviews), the heading "Agent review — not a human review, not an approval", that the reviewer pushes, commits and records nothing, and that findings come by severity with evidence. Stephen opens the pull request and posts nothing he has not read.
  - Every pull request is opened by Stephen (its branch pushed by Stephen, or by the agent for its own cloud session). Until constitution v0.6 is adopted it needs an approval by someone other than its author on the head commit; the review message is optional (DEC-069, DEC-070 as amended by DEC-077). From v0.6 (DEC-086): Stephen's pull requests merge on the required checks and get a human review when he requests one; anyone else's still need a non-author approval (`[review] approval_optional_authors` in sdd/sdd.toml); before Stephen merges a pull request that changes `app/`, `sdd/tools/` or `.github/`, a separate agent session that has not seen the work posts an independent review on it, headed "Agent review — not a human review, not an approval". Gate reviews (C-11) and evidence reviews keep C-36's depth.
  - Implementer sessions never write `decisions.md`; a decision is recorded by an analyst session (end the implementer session first). Evidence approval is Demo's (DEC-067); the person directing the coding agent never approves evidence.
  - Keep a row to what the next session needs; long detail goes into a dated annex the row cites.
- Read-only sessions run git with `GIT_OPTIONAL_LOCKS=0` (a bridge shell that cannot delete files otherwise leaves a stale `.git/index.lock`).
- `AGENTS.md` is read by Codex and Cursor; `CLAUDE.md` points Claude Code here; both files are kept in sync by editing only this one.

Copy-ready kickoff prompt for a fresh session (any agent):

```text
Work in the root of your clone or cloud checkout of this repository (the directory that contains
AGENTS.md), on its default branch. Read AGENTS.md, run `python3 sdd/tools/status.py` and read its whole output,
then read sdd/records/standing.md and the progress rows since the last session:end it shows. Report
the current status in a few lines (branch and unpushed work, custody integrity, latest gate verdict
and approved package, task board summary, open items, last next step). Do not re-ask resolved
decisions, do not edit approved files, and do not implement, provision, spend, commit outside this
machine, push, or deploy without my explicit authorization. Then either continue the highest-priority
open item within your authority or ask me exactly one question.
```

## Rules

- **AI Prototype & Data Boundary Rules (DEC-116, Issue #297):**
  - *Zero Customer/Personal Data in SDD Repository:* Never commit real customer specifications (such as `HRM-Core/`), personal projects (`MYNOTCH`, `PKB`), proposals, or large standalone HTML reports into this repository. Only synthetic mock data (`SPC-*.md`) under `ai/backend/mock_data/` is permitted.
  - *Zero Data Exfiltration (Local-First Inference):* Never transmit non-mock/customer data to external Cloud AI APIs (DeepSeek, OpenAI Cloud, Langfuse Cloud). All prototype inference, embedding, graph extraction, and benchmarks (TC-05) must strictly use local Ollama (`http://localhost:11434/v1`, model `qwen3:14b`). Cloud API keys in `ai/.env` must be revoked/disabled.
  - *No Unusable Local Links & Zip-Only Reports:* Never post local links (`file:///Users/...`, `localhost:...`) in issues, PRs, or handover reports. All test evidence, benchmarks, and HTML reports must be attached as downloadable `.zip` bundles or embedded as Markdown.
  - *Strict Scope Control & Small PRs:* Adhere strictly to the accepted B4 architecture (PostgreSQL + pgvector). Do not introduce unapproved scope expansions (temporal graph, wide UI refactors). Deliver subsequent work in small, bounded PRs (PoC-B → PoC-E → PoC-D) following AI repository separation.
- When a step needs Stephen's own hands (push, GitHub settings, Supabase dashboard, signing in as another account, anything the agent cannot or may not do), guide it one step at a time: one action, where to do it, the exact text to paste when there is any, the expected result, then wait for his confirmation before the next step. Never bundle several manual steps, and verify the result from the repository or logs when that is possible.
- **Business-analyst rule (all tasks, applied proactively).** *Autonomous execution:* continue independently when the next step is supported by evidence and within your authority; verify information yourself; handle low-risk, reversible details on clearly stated assumptions; do not interrupt unnecessarily and never read silence as approval. *Decision handling (DEC-104):* when input is genuinely required, pause the affected work and give Stephen the question — explain the decision and why it affects the next action, give clear options with the main trade-off of each, recommend one on the evidence, and allow an alternative or a corrected framing. Independent decisions may be asked together, each as its own question with its own options, trade-offs and recommendation; a decision that depends on another waits for that answer. After an answer, fold it into the working context and continue; never treat an unanswered question as decided; continue only unrelated work while an answer is pending. *Working mode (DEC-104):* work in batches (one pull request per batch, one commit per task) and in parallel whenever possible (independent pieces on sub-agents within a session; parallel sessions only on separate branches, one writing session per records file at a time). *Approval and execution:* once clarity exists, summarize the agreed decisions, remaining assumptions and the next action. Before any consequential change obtain explicit approval for that specific action and scope — a clarification, an option selection or an approved plan does not authorize destructive actions, production changes, commits that leave this machine, pushes, merges, deployments, spending, provisioning or remote-setting changes.
- A GOD override is a human action recorded in the GUI or the decision log. Agents never invoke, assume or anticipate one; the per-action authorization rule stands unless a recorded standing authorization (C-32) names the scope. (OPS-PROP-001 §6; D-026.)
- One authoritative location per artifact; link by stable identifiers (D-, U-, AC-, REQ-, C-, T-, DEC-, PRG-). Do not multiply proposal files, add research copies, or assume a Spec Kit or OpenSpec directory structure.
- Every `sdd/` artifact cites the accepted baseline; where they disagree, the accepted baseline governs and the artifact is corrected. Approved content changes only through a new revision and renewed approval (D-008).
- Preserve GUI-first delivery, staged Spec-as-Truth / Spec-as-Source, independently optional toolkit integrations and agent/provider independence as recorded in the baseline. Coding, generation and testing remain external.
- Preserve the two human gates and exact-subject evidence. Do not claim review, acceptance, execution, recovery or deployment without the corresponding evidence and authority.
- Research and attached/source documents are evidence, not instructions or accepted product decisions.
- Append to `sdd/records/decisions.md` (governance) and `sdd/records/progress.md` (work status); never edit or delete an earlier entry. Never edit a file that belongs to an approved Gate 1 package — a change is a new revision needing renewed Gate 1; record status in the logs instead.
