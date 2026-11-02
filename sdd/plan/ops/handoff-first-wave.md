---
id: OPS-HND-001
title: First-wave handoff bundle (manual form of REQ-HND-03)
version: 0.1
status: living annex — dated rows appended; the approved subject it points to never changes
derives_from: DEC-039 (Gate 1, package 2da52a92); DEC-041 (implementer and code location); spec REQ-HND-01..03; architecture §§1–9
---

# First-wave handoff bundle

This is the hand-written form of the handoff bundle the GUI will later produce (REQ-HND-03). It carries ordinary files plus a copyable prompt (REQ-HND-01); nothing proprietary to any agent is authoritative (REQ-HND-02). The implementer reads this file, the approved package at the exact commit below, and the two logs — nothing else is an instruction.

## 1. Approved source, task and base revision

| Field | Value |
|---|---|
| Approved package (Gate 1) | commit `2da52a92c9752b664914cf73778e081b68b7cdf9` on `codex/sdd-product-discovery` — DEC-039 |
| Subject hashes | constitution `8a73cc8e…9cc07`; spec `e5e7ebd0…d5f7`; plan `78a65c3a…1f2f`; architecture `18c903f9…5993`; ADR-001 `9c9cac70…`; ADR-002 `90cce64e…`; ADR-003 `133788f3…`; ADR-004 `b6957f40…`; ADR-005 `2a8f7903…`; ADR-006 `657e3c68…`; tasks `6799b0ee…33c5` (full digests in DEC-033/DEC-039) |
| Baseline the package cites | `docs/product/baseline.md` accepted subject sha256 `7f0bba0f2b4123ca121cb978633d586a02cfef64f5c82c737a0fe49ee743681e` (tag `baseline-v0.1-accepted`) |
| Code base revision | `app/` on branch `impl/first-wave` (DEC-041); first commit 3d263e0e (2026-10-01). Current state: `python3 sdd/tools/status.py` task board and PRG rows — never this file |
| Implementer | a coding agent (Codex / Cursor / Claude Code) driven by Stephen Cheng — DEC-041 |

## 2. Bounded files and components

- **Writable:** `app/**` only (new top-level directory). Suggested shape: Next.js App Router + TypeScript per architecture §1; `app/supabase/migrations/**` for schema v0 (architecture §2) and the `SECURITY DEFINER` transition functions (§3); `app/tests/**` for Vitest and Playwright.
- **Read-only:** everything under `sdd/**` (the approved subject is immutable — AGENTS.md); `docs/**`.
- **Append-only, implementer may write:** `sdd/records/progress.md` (PRG rows with `pending:`/`resolves:` tokens; one session row per session, `session:end - <kind> session, started …` with `next:`, from PRG-1035 (DEC-155)). The implementer never writes `sdd/records/decisions.md`; a needed decision is raised to Stephen as one question.
- **Tasks in scope (first wave, tasks.md §§6–8, 10, 13):**
  - SDD-GUI-01: T-GUI01-01, -02, -03, -04
  - SDD-GUI-02 **manual paths only:** T-GUI02-01, -02; T-GUI02-03 unavailable/paused/capped states and manual fallback; T-GUI02-04 with cap USD 0 (DEC-021). No inference profile is enabled in this wave (ADR-005).
  - SDD-GUI-03: T-GUI03-01, -02, -03, -04, -05
  - SDD-PORT-01 core: T-PORT01-01, -02, -04 (T-PORT01-03 trusted recovery import: treat as out of wave unless Stephen says otherwise — open finding F-01 below)
  - SDD-SOURCE-01 proof slice: T-SOURCE01-01, -02 now; T-SOURCE01-03/-04 execution per architecture §8 once T-GUI01-03 exists
- **Out of scope:** GUI-04, ADAPT-01, AI-PORT-01, PLAN-03 runs, READY-01, any deployment.

## 3. Required checks (deciding evidence)

Per architecture §9, every first-wave AC has a check; a task closes only on its deciding evidence (tasks.md §0) and is *reported complete* until a human gate judges it (C-15).

| AC | Task(s) | Check | Evidence to return |
|---|---|---|---|
| 02 | T-GUI01-01, -04 | sign-in + denial matrix, removed-member URL | test report |
| 03 | T-GUI01-02 | role matrix incl. direct requests | test report |
| 04 | T-GUI02-01 | one-question flow, assumptions visible, drafts only | test report |
| 08 | T-GUI01-03 | race test: two saves + stale proposal, both contributions kept | test report |
| 09, 11, 13, 14, 18 | T-GUI03-01…04 | readiness, exact-subject review, Gate 1 race, pause/resume, supersession order | test report |
| 12 | T-GUI03-05 | export matches approved content | fixture diff |
| 22 | PORT-01 core | native loop with both toolkits off | test report |
| 29 | T-PORT01-01 | trace traversal | fixture |
| 31 | T-SOURCE01-01 | coverage inventory | inspection |
| 32, 33 | proof slice (§8) | isolated regeneration, repair survives, agent handoff matches | manifests + Gate 2 verdict |
| 01 | GUI-01…03 | two-member loop (Stephen + Demo) | session recording + records |

Test stack: Vitest + Playwright against a Supabase branch with synthetic data (architecture §1); race tests via parallel API calls. No test runs against the production project's data.

## 4. Current authorization (what the implementer may and may not do)

| Authorized | By |
|---|---|
| Implement the tasks in §2 under `app/` on a local branch; commit locally | DEC-039, DEC-041, DEC-007 working mode |
| Spend already authorized: Supabase Small, Vercel Pro + 1 seat, Blob store | DEC-017 (amounts there); Supabase project CyberOS exists (DEC-022); Blob `cyberos-blob` exists (DEC-024) |
| Shared paid-AI cap USD 0 / month | DEC-021 |

| Not authorized without a new DEC row from Stephen |
|---|
| push, remote branch creation, PR/merge, any deployment or Vercel project creation |
| Supabase branching/staging configuration, Google OAuth client creation, Auth provider setup, bucket creation — these are T-PLAN02-04 steps (**in progress, Stephen's manual actions**) |
| enabling any inference profile, model pulls, new spend, permission changes (incl. pending:demo-permission) |
| any edit under `sdd/**` other than appending PRG rows |

## 5. Attempts and open findings

- Attempts: none. This is the first handoff.
- **F-01 (open, Stephen):** whether T-PORT01-03 (trusted recovery import) belongs to "PORT-01 core" for this wave. Bundle assumes *no* until answered.
- **F-02 (open, Stephen, blocks T-GUI01-01 end-to-end):** T-PLAN02-04 prerequisites — Google OAuth client, Supabase Auth provider, staging branch. Until done, T-GUI01-01 is built and tested against Supabase local/branch with a test provider, and marked *blocked* for the real-provider check.
- **F-03 (open, ENG):** architecture §10 items that touch this wave — Next.js middleware vs handler-only session checks; test-data seeding for branches. The implementer proposes in the PRG row; Stephen decides only if it changes approved content.
- **F-04 (open):** `gen-draft-v1` generation contract for the proof slice is "to be authored" (architecture §8) — deliverable of T-SOURCE01-02.
- Other open items (not the implementer's): P03-2/6/7, T-PLAN02-06-runner, T-BOOT-06, README-licence, demo-permission, ollama-pull, P02-4-extra-seat.

## 6. Worktree and patch references

| Field | Value |
|---|---|
| Repository | this repository (`cyberskill-official/cyberos`), any clone or cloud checkout (the agent works in the directory that contains AGENTS.md) |
| Branch | `impl/first-wave` (local; not on the remote until authorized) |
| Directory | `app/` |
| Patches | none yet; each task returns its commit hash on the branch |

## 7. Expected return fields (per task, in a PRG row)

`task:<T-ID>` · `status:<in progress / blocked / reported complete>` · `commit:<hash on impl/first-wave>` · `files:<paths under app/>` · `checks:<AC ids run → pass/fail, report path under app/tests/reports/>` · `contributors:<human and agent/model names, separate from the submitter>` · `findings:<F-ids opened/closed>` · `next:<step>`. Reported completion never accepts anything; Gate 2 of the integrated candidate (T-READY01-01) is the acceptance.

## 8. Copyable kickoff prompt for the implementing agent

```text
Work in the root of your clone or cloud checkout of this repository (the directory that contains AGENTS.md),
on its default branch. Read AGENTS.md, run `python3 sdd/tools/status.py` and read its whole output, read
sdd/records/standing.md and the progress rows since the last session:end it shows, then read
sdd/plan/ops/handoff-first-wave.md. You are the first-wave implementer (DEC-041). Write only under app/ and
append PRG rows; sdd/** is read-only and the approved packages (2da52a92 first wave, a04a9795 GOD role) are the
only source. Do not push, deploy, provision, enable profiles, spend, or change permissions. Continue from the
task board's authorized, unfinished tasks, or ask me exactly one question.
```

## Change log

| Date | Change | By |
|---|---|---|
| 2026-10-01 | Initial bundle after DEC-041 | Claude, under DEC-007 |
| 2026-10-02 | F-04 closed (`app/generation/gen-draft-v1.md`). Implementation status is in PRG rows, not here. | Claude (implementer) |
| 2026-10-03 | §1 code-base row updated; §8 kickoff prompt aligned with the AGENTS.md arrival protocol (register and whole status output instead of the last ten rows; path-independent) | Claude (analyst), SDD process audit |
| 2026-10-05 | §6 and §8: personal clone path removed; any clone or cloud checkout works from the directory that contains AGENTS.md | Claude (implementer) |
