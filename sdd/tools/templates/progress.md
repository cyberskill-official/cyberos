---
id: REC-@@UPPER@@-002
kind: progress-log
append_only: true
purpose: work status separate from approval; the approved tasks file is never edited for status
---

# @@TITLE@@ progress log

Rules
- Append only; never edit or delete an earlier row. One row per status change or work session, newest last. Rows have 6 cells; a literal `|` inside a cell is written `\|`.
- Columns: ID · time (`date '+%Y-%m-%d %H:%M %z'`) · task or subject (`task:<T-ID>` for task status) · status (not started / in progress / blocked / reported complete) · reporter · evidence and notes.
- Reported completion is a report, never acceptance. A task row reported complete names `files:`, `deviations:` and `docs:`; a later row binds it to its commit and names the checks run: `commit:<sha> for:<T-ID> checks:<suite: files/tests passed>`.
- Open items: `pending:<ID>` opens one (name an owner and a due point), `resolves:<ID>` closes the same id.
- Sessions: a row with `session:start` (say `analyst session` or `implementer session`) and, before stopping, a row with `session:end` and `next:<recommended next step>`. That is the handoff. The subject cell begins with the marker (`session:start - …`); a marker later in a row opens or closes nothing, and a change of session kind needs a `session:end` first.

| ID | Time | Task or subject | Status | Reporter | Evidence and notes |
|---|---|---|---|---|---|
| PRG-001 | @@NOW@@ | session:start — analyst session: repository scaffolded with sdd_init.py | in progress | @@OWNER@@ | Kit scaffold: constitution, specification, plan, tasks, records, AGENTS.md, README.md, tools and CI template. |
| PRG-002 | @@NOW@@ | session:end — scaffold in place | reported complete | @@OWNER@@ | `python3 sdd/tools/status.py --check` passes on the scaffold. next: draft sdd/constitution.md and record its adoption in decisions.md, then the specification |
