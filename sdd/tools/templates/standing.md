---
id: REC-@@UPPER@@-003
kind: standing-register
status: living record — updated in the same session as any DEC row that changes what is in force; `python3 sdd/tools/status.py --check` fails when a decision in `decisions.md` is not listed here
purpose: what is in force now, so an arriving agent reads this instead of the whole decision log; the log stays the authority, this file only points at it
owner: @@OWNER@@
---

# Standing register — what is in force now

Rules
- Every decision id in `decisions.md` appears here exactly as written in the log, under a heading that says whether it is in force, done or superseded. The status tool enforces coverage.
- A line here never restates a decision; it names it and says what it means for the next session.
- `authorized-packages: SDD-<KEY>-nn, … — DEC-nnn` lines are machine-read by the status tool to mark the task board; one per Gate 1 verdict recorded without a `scope:` token.

## 1. Governing texts and custody

- Constitution @@CONST_ID@@ v0.1: drafted, not yet adopted.

## 2. Authorized work (gates)

- No Gate 1 verdict yet: nothing is authorized for implementation.

## 3. In force

## 4. Open decisions

## 5. Historical or superseded

## Change log

| Date | Change | By |
|---|---|---|
| @@DATE@@ | Register created by sdd/tools/sdd_init.py | @@OWNER@@ |
