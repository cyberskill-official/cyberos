Agent review - not a human review, not an approval

Round 3 (confirmation) of revision v0.26 at 13940fabe, by the same separate agent (sdd-reviewer), on the diff 81e7287bc..HEAD. Stored by the main session; per-finding confirmation summarized, new findings as reported.

All nine round-2 findings (N1-N9) are fixed. No declined limit on GOD has come back.

## New findings - Medium

P1. A forged `restore` entry reopens removal of the newest entries. ADR-016:22 (point 5) makes the anchor "the newer of the newest backup's head and the newest `restore` entry's". The `restore` entry is stored inside the database. Someone with direct database access (R-56's threat) can delete the newest entries, then append a correctly chained `restore` entry citing an older head; the check would pass, undoing the round-1 H4 fix. Fix: accept a `restore` entry as the anchor only when the backup manifest it cites exists outside the database and records the same head; then take the anchor from the newest backup made after that restore.

## New findings - Low

P2. "Newer" is undefined in ADR-016 point 5 (by sequence number a restore from an older backup gives a false break). Say "by time", or "the `restore` entry wins when it is later than the newest backup".

P3. The `god_acts` trigger allows changes "made by those functions", but no text says how a trigger recognises its caller (ADR-016 point 3, T-GOD02-03). Name the mechanism, for example a transaction-scoped flag only the act functions set, as ADR-014 point 4 does for core writers.

P4. While a module is off, a core writer's change (a membership ended by `end_admission`) is never published, and nothing replays it when the module is switched on (REQ-MOD-06). Consistent with D-048 and REQ-MOD-06 but unstated: one sentence in REQ-MOD-07 or R-41's residual risk in plan §22.
