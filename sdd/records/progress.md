---
id: REC-SDD-002
kind: progress-log
append_only: true
purpose: work status separate from approval (baseline §4 "Progress" dimension); the approved tasks file is never edited for status
---

# CyberOS progress log

Rules
- Append only; never edit or delete an earlier row. One row per status change or work session, newest last.
- Columns: ID · time (Asia/Saigon) · task or subject (use the tasks-file ID) · status (not started / in progress / blocked / reported complete) · reporter · evidence and notes.
- Reported completion is a report, never acceptance (C-15). Acceptance happens only by a Gate 2 entry in `decisions.md`.
- Open items are tracked with tokens inside the notes: `pending:<ID>` opens one, `resolves:<ID>` closes it. `sdd/tools/status.py` computes the open set from both logs.
- Agents starting a session append a row containing `session:start` with what they intend to work on; before stopping, a row containing `session:end` and `next:<recommended next step>`. That is the handoff. No `|` inside cells.

| ID | Time | Task / subject | Status | Reporter | Evidence and notes |
|---|---|---|---|---|---|
| PRG-001 | 2026-10-01 03:30 +07 | Bootstrap: open items seeded after Gate 1 (DEC-039) | in progress | Claude, under DEC-007 | Open at this point: pending:P03-2 (threshold values) pending:P03-6 (default profile) pending:P03-7 (re-evaluation cadence) pending:T-PLAN02-06-runner (export runner selection) pending:T-BOOT-06 (legacy main disposition) pending:README-licence pending:demo-permission (reduce cyberskill-demo to Read) pending:ollama-pull (gemma4:e4b not yet in `ollama list`) pending:IMPLEMENTER (who builds the first wave and where the code lives) pending:P02-4-extra-seat (taken up only when an engineer is named). Closed since the approved package: P02-1/3/4/5/7/8, P03-1/3/4/5, roster, custody. |
| PRG-002 | 2026-10-01 03:30 +07 | First wave (SDD-GUI-01, GUI-02 manual paths, GUI-03, PORT-01 core, proof slice) | not started | Claude, under DEC-007 | Authorized by DEC-039 against package `2da52a92`. Starts when the implementer is named (pending:IMPLEMENTER). Handoff bundle to be prepared from the approved revision. |
| PRG-003 | 2026-10-01 03:40 +07 | session:end — planning session that ran DEC-002…DEC-040 | reported complete | Claude, under DEC-007 | Everything committed; Gate 1 approved for package 2da52a92 (DEC-039). next: name the implementer and code location (pending:IMPLEMENTER), then prepare the first-wave handoff bundle from the approved revision; before evaluation runs pull gemma4:e4b (pending:ollama-pull); reduce cyberskill-demo to Read (pending:demo-permission). |
