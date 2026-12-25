# @@TITLE@@

This repository is run with Spec-Driven Development (SDD): the records under `sdd/` say what is decided, approved and done; agents derive status from them and never from a handoff note.

## Where things are

- `sdd/constitution.md` — governing constraints.
- `sdd/specs/@@SLUG@@/spec.md` — the specification set.
- `sdd/plan/plan.md` and `sdd/plan/adr/` — engineering plan and architecture decision records.
- `sdd/tasks/tasks.md` — bounded tasks per work package, with their deciding checks.
- The files above form the **approved subject** once a Gate 1 verdict names a commit; approval state is derived from the gate rows, never read from a file header.
- `sdd/records/decisions.md` — append-only decision log (the authority); `sdd/records/standing.md` — what is in force now; `sdd/records/progress.md` — append-only progress log.
- `sdd/sdd.toml` — kit configuration read by the tools; `sdd/tools/` — `status.py` (read-only status derivation and `--check`), `sdd_docs.py` (generated status blocks), `sdd_init.py` (the kit).
- `.github/workflows/sdd-gate.yml` — the `gate` check: records check, generated-docs check and the read-only view on every push and pull request; `.github/workflows/review-evidence.yml` — the `review-evidence` check on approvals. The kit's guide, for setup, configuration, CI and troubleshooting, is `.sdd/kit/docs/guide/kit.md` once the kit is installed.

Derived status (regenerated from the logs by `python3 sdd/tools/sdd_docs.py --write`; never edit by hand):

@@STATUS_BLOCK@@

Lifecycle: **Constitution → Specification → Plan → Tasks → Gate 1 → external implementation → Gate 2 → separately authorized release.** Nothing is implemented, provisioned, deployed or paid for unless the decision log says so.

## Arrival protocol — every new session, any agent, no handoff file

0. If `sdd/kit.py` exists, the kit is installed, not committed: run `python3 sdd/kit.py install` first, and again after any pull that changes `[kit]` in `sdd/sdd.toml` (the records check warns when the installed kit does not match the pin).
1. Run `python3 sdd/tools/status.py` (read-only) and read all of its output: git state, custody, latest decisions, gate verdicts, approved-content drift, standing-register coverage, task board, open items, sessions and the last `next:`. `--check` exits non-zero on failures (CI runs it).
2. Read `sdd/records/standing.md` and the progress rows since the last `session:end`. Decisions the log resolves are settled; do not re-ask them.
3. If the tool reports a failed integrity check or approved-content drift, stop and report. If it reports a possibly live session, coordinate before writing: one writing session per clone.
4. Append a `session:start` row to `sdd/records/progress.md` (say `analyst session` or `implementer session`); append rows as work progresses; before stopping append `session:end` with `next:<step>`, then commit. The subject cell begins with the marker (`session:start - …`); a marker later in a row opens or closes nothing, and a change of session kind needs a `session:end` first. **Hand-over:** a later session, possibly on another machine, knows only what the records say, so before you stop record what it needs that they do not show: in `next:`, the branch (by its full name) or pull request (written `PR #n`) the work is on and the order of the next steps; as `pending:` items, an action that was blocked and who does it instead, and an option offered but not yet decided; as a decision row, a working preference to keep. `status.py` warns when a session ends off the working branch without naming it or a pull request.
5. Continue from the task board, the open items or the last `next:`, or ask exactly one question.

**Guided mode.** Work with the person you work for one step at a time: end every reply with the single next step that is theirs — a command, a click, a push or merge, or one decision — and nothing else asked of them at once. A decision comes as one question with its options, the main trade-off of each and a recommendation. Work you can do yourself (in batches, with parallel sub-agents) runs between their steps.

Copy-ready kickoff prompt for a fresh session (any agent, any clone or cloud checkout):

```text
Work in the root of your clone of this repository (the directory that contains AGENTS.md), on its
working branch (implementation.branch in sdd/sdd.toml). Read AGENTS.md; if sdd/kit.py exists, run
`python3 sdd/kit.py install`; run `python3 sdd/tools/status.py` and read its whole output, then read
sdd/records/standing.md and the progress rows since the last session:end it shows. Report the current
status in a few lines, then continue from the last next: or the highest-priority open item within your
authority, guiding me one step at a time (one next step or one decision per reply). Do not re-ask resolved decisions, edit approved files, push, deploy, provision or
spend without my explicit authorization.
```

Conventions the status tool depends on:

- Approved subject (immutable once a Gate 1 names it): `sdd/constitution.md`, `sdd/specs/**`, `sdd/plan/plan.md`, `sdd/plan/architecture.md`, `sdd/plan/adr/**`, `sdd/tasks/**`. Living records: `sdd/records/**`, `sdd/plan/ops/**`, `sdd/plan/eval/**`.
- Gate rows: `gate:1 verdict:approve subject:<commit> scope:SDD-<KEY>-nn,…` or `gate:2 verdict:accept|reject subject:<commit>`.
- Task rows: `task:<T-ID>` in the subject cell and the status in the status cell; completed tasks name `files:`, `deviations:`, `docs:` and are bound later by `commit:<sha> for:<T-ID>`.
- Open items: `pending:<ID>` with an owner and a due point; `resolves:<ID>` closes the same id.
- Timestamps come from the clock: `date '+%Y-%m-%d %H:%M %z'`. A literal `|` inside a cell is written `\|`. Decision rows have 5 cells, progress rows 6. IDs are sequential (`DEC-nnn`, `PRG-nnn`).
- Every DEC row is reflected in `sdd/records/standing.md` in the same session; decisions are written only inside analyst sessions.

## Rules

- Append to the logs; never edit or delete an earlier entry. Never edit an approved file: a change is a new revision needing renewed Gate 1.
- Consequential actions (push, merge, deploy, spend, provision, delete) need explicit authorization from the owner for that action.
- The one standing authorization the kit brings: the owner who installs `.github/workflows/kit-update.yml` (installed projects) authorizes that workflow, and nothing else, to push a new `sdd-kit/…` branch holding a verified kit update, to open a pull request from it, and to delete that branch when the pull request cannot be opened. It never merges: its author is `github-actions[bot]`, which can never be exempt from approval, so a person approves every new `sdd/kit.py` before it merges.
- When input is needed, ask exactly one question with options and a recommendation.
- Keep going inside what the owner approved and authorized: within an approved task list, work task after task without asking, and stop only at a gate verdict, an action the owner must authorize (the consequential actions above, merging included), a change to an approved file, a choice the approved text does not settle, or an action that was refused.
- Review, fix, repeat: an independent review of each change to code, tools or workflows repeats on the fixed version until a round finds nothing of medium or higher, lows going to a named open item; before a package is offered to Gate 2 its full test sets pass, in one run each, on the final version.
- Parallel work, one merge at a time: independent pieces may run in parallel; log-entry and migration numbers are fixed just before a branch merges, after the base is merged into it, and a branch that waited renumbers its own entries not yet merged (that is not editing an earlier entry); one heavy run (a full test set, a precheck) at a time on a machine.
- When the kit or a module makes the work harder, write a module-improvement note: `python3 sdd/tools/sdd_note.py write --place PLACE --problem TEXT --proposal TEXT --evidence TEXT`. The note stays in the repository, and it is not a finding. Only a person sends it. The kit's guide says how, under "Module-improvement notes".
- Report as a finding any place that decides or shows a state (a status, a stage, a setting) apart from the place where that state is declared.
- Where the choice is the agent's, prefer what improves the user's, the developer's and the agent's experience together, and say when one gives way; such a choice never changes approved behaviour.
