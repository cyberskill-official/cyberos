---
id: REC-AUDIT-001
kind: audit-record
title: SDD process audit — records, tooling, consistency and portability
date: 2026-10-03
status: dated record; findings are facts as of HEAD c0ea8496 (impl/first-wave); fixes applied in the same session are listed in §5, everything else is a proposal until a DEC row or a revision package takes it up
scope: AGENTS.md, CLAUDE.md, README.md, constitution v0.2, spec v0.2, plan v0.2, architecture, ADR-001/006, tasks v0.2, decisions.md (DEC-001…052), progress.md (PRG-001…091), gate1 guide, handoff bundle, environment.md, OPS-PROP-001, status.py, CI workflow, app/ tree and migrations 0001–0014, origin/main
requested_by: Stephen Cheng ("deeply analyze … audit and critique … don't just defend the current approach")
author: Claude (analyst), read-only until Stephen chose option A at 12:55 +07
---

# SDD process audit — 2026-10-03

Every claim below was checked against the named file at the stated revision. "Exists" means present in the repository today; "planned" means named in an approved artifact but not built; "neither" means not specified anywhere.

## 1. The arrival protocol's "last ten rows" rule

**Finding.** The rule loses three kinds of state, all present in the records on the audit date.

1. *Standing authorizations and constraints recorded only in old prose.* With 52 decisions, the last ten are DEC-043…052. Outside the window: DEC-039 (first-wave scope — the tool printed only the verdict line), DEC-041 (code lives in `app/` on `impl/first-wave` — not mentioned in AGENTS.md "Where things are" at all), DEC-042 (what is applied to the main database), DEC-021 (cap USD 0), DEC-027 (PITR off). The tool printed the latest six decisions truncated to 150 characters.
2. *Caveats inside "reported complete" rows, never tokenized.* PRG-014 (signed-URL step against the real bucket), PRG-031 (zip packaging of `objects/` + `history.ndjson`), PRG-032 (organization-policy edits deferred to a settings surface), PRG-045 (live LM Studio/Ollama adapter out of this repository), PRG-059 (denial page returns HTTP 200), PRG-061/062 (UX notes). From decisions: DEC-018 (operator switch), DEC-024 (Blob token), DEC-030/031 (attestation captures). From `environment.md`: `sb_secret_` key "revisit", CLI token expiry 2026-10-09, Vercel projects pending.
3. *Tasks never started are invisible.* `tasks.md` defines 73 tasks; 20 had a `task:` row, 8 are marked done inline in the frozen file, 8 PLAN-01 proposals were approved at Gate 1, 6 were mentioned in passing, 31 had no trace anywhere in `progress.md`. The tool had no notion of "not started".

**Ledger drift found.** False opens `T-GOD-01` (closed as `T-GOD-01-impl`/`-staging`) and `god-role-adoption` (completed by DEC-046/047/051) — both corrected by PRG-090 during the audit; `README-licence` carried through four places with no definition anywhere; `F-01` open since PRG-006 with work proceeding on an assumption; the "Progress record" section printed 88 lines because subjects are free text.

**Impact.** An agent following the kickoff literally learned where the code was only by inference from git log lines — the very inference the protocol was designed to remove.

**Fix (applied, §5).** Status tool v2 (task board, open items with origin and age, untracked-caveat heuristic, standing-register coverage, time sanity, live-session warning, `--check`); standing register `sdd/records/standing.md`; AGENTS.md step 2 rewritten; both kickoff prompts changed; CI records check.

## 2. Login dashboard ("where did I leave off")

- **Exists:** home = assigned projects (`app/src/app/page.tsx`, REQ-J01-01); project home = drafts, packages, members; package view = authorization state + progress reports (REQ-J04-01); `request_log` records every operation with `actor_id`, `operation`, `created_at` (idempotency table; no `project_id`); `created_by` on about 29 tables.
- **Planned:** nothing. Spec v0.2 has no resume or dashboard requirement; GUI-04 adds deliveries; J-07 adds target/accepted/deployed views.
- **Proposal:** spec revision v0.3, additive `REQ-J01-04 (P)` resume panel + `AC-36`: for the signed-in user only, derived from existing records, never a new authority — *waiting on you* (as approver: ready revisions without decision, posted reviews, paused packages; as reviewer: revisions the approver contributed to without review; as member: current open question, conflict versions, unapplied proposals, readiness blockers; as S: signed-in-not-admitted users), *your last actions* (from `request_log`, one migration adds `project_id` for membership scoping), *blocked/paused* per project. Bundle with F-2, F-3, F-7, F-8 so one Demo review covers the revision. Until D-018 loading, repo-level open items cannot appear in the GUI: phase 1 = the status tool, phase 2 = GUI panel, phase 3 = GUI as single source after handover.

## 3. Portability of the SDD module

- **Exists:** methodology encoded but CyberOS-specific (`status.py` paths and marker strings; absolute path and names in AGENTS.md); product-level exports as API only (manifest v1 task bundle and project archive, T-GUI03-05/T-PORT01-01/02); handoff bundle hand-written.
- **Planned:** T-AIPORT01-01 generic handoff bundle + wrappers; T-PORT01-03 trusted recovery import (later waves). Multi-tenant: out of scope by baseline (single organization).
- **Proposal ("SDD Kit", living tool, no gate):** `sdd/tools/sdd.py init --project X --owner Y` scaffolds `sdd/` from templates, writes `sdd/sdd.json` (approved paths, frozen records and markers, log paths, timezone, roster), generates the AGENTS.md block between markers, installs the `--check` CI job; `sdd.py decision|progress` append rows with the next id and a clock timestamp. `status.py` already reads `SDD_ROOT`; making the remaining constants config-driven keeps CyberOS's approved files byte-identical. Distribute as a small separate repository (`git subtree`/`degit`) or `pipx run`. Constraints: C-20 (ordinary files), C-27 (toolkit-neutral).

## 4. Other findings

| # | Sev. | Finding | Evidence | Impact | Fix |
|---|---|---|---|---|---|
| F-1 | High | A fresh `git clone` lands on the legacy CyberOS v1.14.0 | `origin/HEAD → origin/main`; main's tree is `apps/ modules/ services/…` with its own AGENTS.md pointing to `.cyberos/AGENT-ENTRY.md`; 34 Dependabot alerts (PRG-082) | Anyone but Stephen gets the wrong product and agent instructions; T-BOOT-06 is classed "not blocking" but blocks portability | Decide T-BOOT-06: rename `main` → `legacy/v1`, make the SDD branch default, archive-tag the legacy head (status tool now warns) |
| F-2 | High | Approved artifacts permanently self-describe as drafts / "not authorized" | `tasks.md` frontmatter "T-GOD tasks are not authorized until then"; spec/plan `0.2-draft`; H1 titles "v0.1 (draft)"; DEC-051 approved exactly these hashes | File text contradicts the log; C-13 forbids fixing in place | v0.3: remove status fields from approvable files; "approval state is derived" (DEC-040 principle). Tool and AGENTS.md now say so |
| F-3 | High | T-GOD-02 depends on unauthorized work | tasks §16 depends on T-GUI04-03; AC-34 requires the badge on the delivery; wave "B" undefined; PRG-089/090 defer the Gate 2 half in prose | SDD-GOD-01 cannot meet its deciding check in full; its Gate 2 is partial | Tokenized `T-GOD-02-gate2` (PRG row); v0.3: split T-GOD-02a/02b |
| F-4 | High | Entry documents stale | README "No implementation … has started"; AGENTS.md "still cite v0.1 until … renewed Gate 1"; no mention of `app/` | T-BOOT-04 regressed; protocol pointed nowhere near the code | Rewritten (§5); repository map derived by the tool |
| F-5 | Med | Gate 2 evidence may expire | CI `retention-days: 30`; `tests/reports/*.json` gitignored; READY-01 weeks away | Exact-commit evidence gone before the gate | Commit reports for gate-candidate commits or bind into the `evidence` bucket (open) |
| F-6 | Med | No validation of records in CI | workflow triggers only on `app/**` | Duplicate ids, drift, broken rows reach the remote | `records-check.yml` (§5) |
| F-7 | Med | Constitution contradicts its preamble | C-26/C-28/C-29 cite "AGENTS.md standing rule"; baseline v0.2 has no "standing rule"/"AGENTS.md" text | Formal gap a reviewer could raise | v0.3: preamble admits owner-adopted operating rules under C-31, or baseline §10 revision |
| F-8 | Med | Plan contradicts itself on recovery | §3.2 selects 30-minute exports (DEC-027); §3.3 last sentence says that alternative was "not selected (DEC-002)"; §3.6 "second copy pending" | Confuses T-PLAN02-06 | Correct in v0.3; noted in the register |
| F-9 | Med | Untracked time bombs | CLI token expires 2026-10-09; `sb_secret_` key revisit; Blob token; operator switch | Silent expiry mid-session | Tokenized (§5) or listed in the register |
| F-10 | Med | Thin C-11 evidence, recorded and accepted | DEC-034…038, DEC-049/050 | Decided — not re-asked; residual risk when loaded under D-018 | GUI `reviews.examined` requirement (migration 0006) enforces what the hand process could not |
| F-11 | Med | Concurrent sessions in one working tree | PRG-088 live during this audit; AGENTS.md covered only id collisions across clones; stale `.git/index.lock` recurs (PRG-004/058/087) | Two writers to `progress.md` and the same files | Live-session warning; one-writer rule; `GIT_OPTIONAL_LOCKS=0` (§5) |
| F-12 | Low | Build artifact tracked | `app/tsconfig.tsbuildinfo` in `git ls-files` | Noise in every diff | untrack + ignore |
| F-13 | Low | Annex headers stale | OPS-PROP-001 status "step 1 done"; handoff §1 "`app/` does not exist yet" | Minor confusion | Dated change-log rows (§5) |
| F-14 | Low | Parser claimed pipe tolerance it lacked; three rows contain a `\|` inside a cell | DEC-033 (unescaped), DEC-048, DEC-050 (`\|`) | A stray pipe shifts columns silently | Parser honours `\|`, joins surplus into the last cell with a warning; rule added to AGENTS.md |
| F-15 | Med | Timestamps written from memory | PRG-008, 023, 043, 048, 052 earlier than their predecessors | Ordering of "where I left off" unreliable | Time-sanity section; clock rule in AGENTS.md |
| F-16 | Med | Tool bugs | id compared as strings (`"PRG-1000" < "PRG-999"`); `resolves:` won forever regardless of order; `next:` taken from decisions-then-progress concatenation | Wrong warnings within a month; re-opened items shown closed | Fixed in v2 |

## 5. Applied in this session (living files only; approved subject untouched)

- `sdd/tools/status.py` v2 — sections listed in §1; `--check`, `--all`, `SDD_ROOT`; bug fixes F-14/F-16.
- `sdd/records/standing.md` — standing register covering DEC-001…052 with `authorized-packages:` lines for DEC-039 and DEC-051.
- `AGENTS.md` — "Where things are" (adds `app/`, branch, records, annexes, legacy main), arrival protocol step 2 (register instead of tail-10), live-session rule, token/time/pipe conventions, path-independent kickoff prompt, the OPS-PROP-001 §6 rule (requested in PRG-091 `next:`).
- `README.md` — status rewritten from the records (T-BOOT-04).
- `.github/workflows/records-check.yml` — `status.py --check` on records changes.
- `sdd/plan/ops/handoff-first-wave.md` §8 kickoff prompt and §1 code-base row; `sdd/plan/ops/proposal-god-role.md` status line — dated change-log rows.
- `progress.md` rows: caveats of PRG-014/031/032/040/045 tokenized or closed; `T-GOD-02-gate2`, `cli-token-renewal-2026-10-09`, `sb-secret-key-revisit`, `ux-notes-ui-pass` opened; `README-licence` flagged undefined.
- `app/tsconfig.tsbuildinfo` untracked and ignored (F-12) — see the PRG row for whether the index operation succeeded in this shell.

## 6. Proposed next steps (decisions and work, not done here)

1. **T-BOOT-06** (Stephen, GitHub settings, one step at a time): default branch and legacy disposition.
2. **Revision package v0.3** when the GOD-role delivery reaches Gate 2: resume panel (REQ-J01-04/AC-36), T-GOD-02 split, status-field removal from approvable files, constitution preamble (F-7), plan §3.3/§3.6 (F-8), tasks §16 wave definition.
3. **Gate 2 path for the first deliveries** (`T-GOD-02-gate2`): build SDD-GUI-04 first, or record how hand-run Gate 2 works meanwhile.
4. **SDD Kit** once the conventions above have held for a few sessions.
5. **Evidence retention** (F-5) before the first Gate 2 candidate.
