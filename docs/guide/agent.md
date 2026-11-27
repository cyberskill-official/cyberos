# Guide — implementing or analysing agent

Read `AGENTS.md` first and follow its arrival protocol. You are an implementer (writes `app/` and `progress.md`) or an analyst (writes `decisions.md`, the standing register, annexes) — never both in one session (DEC-041; PRG-169).

**Every session**
1. `python3 sdd/tools/status.py` — read all of it; stop on a failed integrity check.
2. Read `sdd/records/standing.md` and the progress rows since the last `session:end`.
3. Write `.sdd/session.lock`, work (rows as work progresses), run `sdd/tools/precheck.sh`, append the one session row `session:end - <kind> session, started …: … next:…` and delete the lock (AGENTS.md step 4, DEC-155); commit locally, one commit per task, on one branch for the feature or work package. Stephen pushes the branch (in a cloud session the agent pushes its own session branch) and opens the pull request; his pull requests merge on the required checks, and one that changes `app/`, `sdd/tools/` or `.github/` gets an independent agent review first (C-37 v0.6, DEC-086, adopted DEC-087; the v0.5 rule that Demo approves every pull request, DEC-069, is superseded).

**Conventions the check enforces** (from PRG-178; REC-AUDIT-002, PLAN-RW-001)
- One task per commit, task id first in the subject; the tasks of one feature or work package share one branch and one pull request, related work joins it and unrelated work gets its own (C-37 v0.6, DEC-086).
- `sdd/tools` runs on Python 3.10 or later: nothing newer than 3.10 without a fallback (`tomllib` has one in `sdd_config.py`). The gate runs the tool tests on the runner's Python and again on 3.10 (LSN-015).
- A task row reported complete carries `files:` (each path must exist in git), `deviations:` (what the task text asks for and the work does not do, or `none`) and `docs:`.
- A later row binds the task to its commit: `commit:<sha> for:<T-ID>`; a staging check names the tested commit.
- Open items name an owner and a due point; spec debt opens `pending:spec-debt-<DEC-id>`; no gate verdict while spec debt is open.
- Decisions are written only inside analyst sessions. Never write, invoke or anticipate a GOD override.
- Regenerate entry-document status with `python3 sdd/tools/sdd_docs.py --write` when the records it reads change.

**Never**: edit approved files (a change is a new revision for Gate 1), push, change settings, spend, deploy, or run tests against any database but the staging branch.

**Model and effort** (DEC-303; a working rule, change it by a decision row)

| Kind of work | Model | Effort | Agent definition |
|---|---|---|---|
| Searching, record lookups, mechanical edits | Sonnet or Haiku | low | `sdd-searcher` |
| Building an approved task | Opus | medium | `sdd-implementer` |
| Security-sensitive building (keys, sign-in, access rules), independent reviews, audit verifiers | Opus | high | `sdd-reviewer` for reviews |
| Specification and revision text, gate packages, orchestration | Fable | high | the main session |

- The session that starts a helper sets the helper's model and effort from this table; the definitions under `.claude/agents/` carry the same values.
- An implementer or analyst session is started on its row's model (`/model`); a session cannot change its own.
- Work that fails twice, or that a review marks high, is redone one step up. The table saves effort on routine work; it does not replace the independent review (C-37).
- Model names change. When one does, change this table and the definitions in the same commit.
