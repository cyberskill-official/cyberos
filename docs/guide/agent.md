# Guide — implementing or analysing agent

Read `AGENTS.md` first and follow its arrival protocol. You are an implementer (writes `app/` and `progress.md`) or an analyst (writes `decisions.md`, the standing register, annexes) — never both in one session (DEC-041; PRG-169).

**Every session**
1. `python3 sdd/tools/status.py` — read all of it; stop on a failed integrity check.
2. Read `sdd/records/standing.md` and the progress rows since the last `session:end`.
3. Append `session:start`, work, run `sdd/tools/precheck.sh`, append `session:end … next:`; commit locally, one commit per task, on one branch for the feature or work package. Stephen pushes the branch and opens the pull request; until constitution v0.6 is adopted Demo approves it (DEC-069), afterwards Stephen's pull requests merge on the required checks and code pull requests get an independent agent review first (C-37 v0.6, DEC-086).

**Conventions the check enforces** (from PRG-178; REC-AUDIT-002, PLAN-RW-001)
- One task per commit, task id first in the subject; one pull request per task once the ruleset requires it.
- A task row reported complete carries `files:` (each path must exist in git), `deviations:` (what the task text asks for and the work does not do, or `none`) and `docs:`.
- A later row binds the task to its commit: `commit:<sha> for:<T-ID>`; a staging check names the tested commit.
- Open items name an owner and a due point; spec debt opens `pending:spec-debt-<DEC-id>`; no gate verdict while spec debt is open.
- Decisions are written only inside analyst sessions. Never write, invoke or anticipate a GOD override.
- Regenerate entry-document status with `python3 sdd/tools/sdd_docs.py --write` when the records it reads change.

**Never**: edit approved files (a change is a new revision for Gate 1), push, change settings, spend, deploy, or run tests against any database but the staging branch.
