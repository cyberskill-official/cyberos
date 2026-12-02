Agent review - not a human review, not an approval

Round 4 (confirmation) of revision v0.26 at f0ff8043a, by the same separate agent (sdd-reviewer), on the diff 08fc4783b..HEAD. Stored by the main session.

All four round-3 findings (P1-P4) are fixed. Nothing new at high or medium.

## New finding - Low

Q1. Spec.md:719 contradicts the plan and the ADR on what happens once a newer backup exists. The spec says checks use the `restore` entry as anchor "only while it is later in time than the newest backup and the backup manifest it cites exists ... and otherwise report a break". Read literally, the first backup taken after a legitimate restore makes that restore no longer the latest, so the "otherwise" branch reports a false break. Plan row GOD-03 (plan.md:346) and ADR-016 point 5 say the newer backup's head becomes the anchor instead. Fix: reword the end of that spec sentence to "...the cited manifest exists with the same newest entry; once a newer backup exists, its head is the anchor; a `restore` entry whose cited manifest is missing or records another head is a break".

Main session note: Q1 fixed in the commit that stores this report, with the reviewer's wording.
