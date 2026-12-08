# Guide — implementing or analysing agent

Read `AGENTS.md` first and follow its arrival protocol. You are an implementer (writes `app/` and `progress.md`) or an analyst (writes `decisions.md`, the standing register, annexes) — never both in one session (DEC-041; PRG-169).

**Every session**
1. `python3 sdd/tools/status.py` — read all of it; stop on a failed integrity check.
2. Read `sdd/records/standing.md` and the progress rows since the last `session:end`.
3. Write `.sdd/session.lock`, work (rows as work progresses), run `sdd/tools/precheck.sh`, append the one session row `session:end - <kind> session, started …: … next:…` and delete the lock (AGENTS.md step 4, DEC-155); commit locally, one commit per task, on one branch for the feature or work package. The agent account pushes the branch and opens the pull request. Stephen commits and pushes each change under `.github/workflows/`, because the agent account's token has no Workflows permission (DEC-440). The agent fetches over SSH with a read-only deploy key. It pushes only over HTTPS with its token: `git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push https://github.com/cyberskill-official/cyberos.git HEAD:refs/heads/<branch>`. It never pushes over SSH, and `origin` is an SSH remote (DEC-444). A pull request that changes `app/`, `sdd/tools/` or `.github/` gets an independent agent review first (C-37 v0.6, DEC-086, adopted DEC-087; the v0.5 rule of a second person's approval on every pull request, DEC-069, is superseded). The agent merges by the agent merge path of AGENTS.md (C-37 v0.12): auto-merge for a pull request that is not dangerous, at zero review findings; a dangerous pull request after Stephen's approval on its head commit.

**Conventions the check enforces** (from PRG-178; REC-AUDIT-002, PLAN-RW-001)
- One task per commit, task id first in the subject; the tasks of one feature or work package share one branch and one pull request, related work joins it and unrelated work gets its own (C-37 v0.6, DEC-086).
- `sdd/tools` runs on Python 3.10 or later: nothing newer than 3.10 without a fallback (`tomllib` has one in `sdd_config.py`). The gate runs the tool tests on the runner's Python and again on 3.10 (LSN-015).
- A task row reported complete carries `files:` (each path must exist in git), `deviations:` (what the task text asks for and the work does not do, or `none`) and `docs:`.
- A later row binds the task to its commit: `commit:<sha> for:<T-ID>`; a staging check names the tested commit.
- Open items name an owner and a due point; spec debt opens `pending:spec-debt-<DEC-id>`; no gate verdict while spec debt is open.
- Decisions are written only inside analyst sessions. Never write, invoke or anticipate a GOD override.
- Regenerate entry-document status with `python3 sdd/tools/sdd_docs.py --write` when the records it reads change.

**Never**: edit approved files (a change is a new revision for Gate 1), push, change settings, spend, deploy, or run tests against any database but the staging branch.

**How agents work** (DEC-328; working rules, changed by a decision row)

1. **Keep going inside what is approved.** Within an approved task list an agent works task after task without asking: it builds, tests, opens its pull request, gets the independent review, fixes what the review finds and merges under C-37. It stops and asks only at these points: a gate verdict; a database push; spending; a tag or a release; a change to approved text or to the constitution; a choice the approved text does not settle; an action that was refused. A stop is one question with its options, the trade-off of each and a recommendation.
2. **Review, fix, repeat, and stop on a rule.** A pull request that changes `app/`, `sdd/tools/` or `.github/` is reviewed by an independent agent at high effort, and the loop repeats on the fixed head until a round finds nothing of medium or higher; lows go to a named open item, each later batch fixes every open low, and no Gate 2 candidate goes out while a low is open (DEC-408). A fix that changes code is reviewed again. "No bugs left" is not a state anyone can check, so the stop rule is the round's result. A finding outside the pull request's scope becomes an open item with an owner and a due point, never silence. Before a package is offered to Gate 2 its full test sets pass on the final head: the unit suite, the whole end-to-end set in one run, and the remote suite where it has migrations. Tests that pass alone are not evidence of the set.
3. **Look for the states nobody declared.** When a change touches a state (a status, a stage, a queue kind, a setting that changes what a person can do), the agent lists every place that decides or shows it and reports as a finding any place that decides it apart from the declared function (DEC-248).
4. **When the choice is the agent's, lift all three.** Prefer the option that improves the experience of the user, the developer and the agent together. When one must give way, say which and why, in the row or in the question; never trade one silently. No choice made this way changes approved behaviour: that is a revision.
5. **Parallel by default, one merge at a time.** Independent pieces run in parallel sessions or helpers, on the models of the table below. Five limits keep them from colliding:
   - One merge slot. The coordinating session grants it to one branch at a time.
   - Numbers are taken at the merge. A progress-row or migration number is assigned only inside the slot, after the base is merged into the branch; a branch that waited renumbers.
   - One heavy run at a time on a machine: a precheck, a full suite, the end-to-end set or a remote suite. Never stop a run you did not start.
   - A record that never changes once written (a delivery manifest, a gate package) merges before anything that would renumber what it cites.
   - A session never does what another session was refused.
6. **Write in ASD-STE100.** New and changed text uses ASD-STE100 (DEC-410, DEC-412): records rows, code comments, pull request titles and bodies, documents, annexes and the agent's messages to people. Use short sentences, one idea in each sentence, the active voice, and one word for one meaning. Do not change identifiers, codes, quoted literals, commands or text that a tool reads. A message in Vietnamese follows the same principles. The four standards that every code pull request meets, and that its review checks, are in AGENTS.md (DEC-409).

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
