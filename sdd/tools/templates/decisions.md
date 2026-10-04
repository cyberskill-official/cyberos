---
id: REC-@@UPPER@@-001
kind: decision-log
append_only: true
owner: @@OWNER@@
---

# @@TITLE@@ decision log

Rules
- Append only. Never edit or delete an earlier entry; correct by appending a new entry that cites the one it corrects.
- Every entry names the human actor, the time as entered, the exact subject (hash or commit where one exists) and the evidence it rests on.
- Gate verdicts carry tokens: `gate:1 verdict:approve subject:<commit> scope:SDD-<KEY>-nn,…` or `gate:2 verdict:accept|reject subject:<commit>`. Constitution adoption rows contain `CONSTITUTION v<x.y> — ADOPTED`.
- Decisions are written inside an analyst session (`session:start — analyst session …` in progress.md). Every DEC row is reflected in `standing.md` in the same session. A literal `|` inside a cell is written `\|`. Rows have 5 cells.

| ID | Time (local; UTC offset) | Decision or event | Actor | Exact subject / evidence |
|---|---|---|---|---|
