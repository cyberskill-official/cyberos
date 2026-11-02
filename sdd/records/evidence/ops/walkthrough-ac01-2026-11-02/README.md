# AC-01 two-member walk-through, 2026-11-02 (T-READY01-01, DEC-198)

On cyberos-gate2.vercel.app (candidate app tree 090c16ba, staging branch, test records), Stephen (S, approver) and Demo (member, evidence reviewer), real Google accounts, 14:26 to 15:06 +07. Screenshots are theirs, numbered in order; SHA256SUMS covers every file.

- 00: staging public tables reset first (the suite's own reset): the test seed held both members' real addresses (finding W1).
- 01-07 J-01: Stephen's first sign-in admitted as S by the first-owner step; Demo signed in, admitted; project created, Demo added and designated evidence reviewer.
- 08-09 J-02 (Demo): discovery with AI unavailable, question answered, assumption confirmed, proposal applied, draft saved as version 3.
- 10-15 J-03: Stephen created package and revision #1 (digest 7e222fb1...), declared authored, marked ready; Demo reviewed (0 blocking, 1 non-blocking); Stephen approved Gate 1. No override.
- 16-18 J-04: Demo exported a handoff (may continue), reported progress, downloaded the task bundle; Stephen paused, resumed, exported the project archive. The three zips are here.
- 19-21 J-05: Stephen submitted the delivery as sole contributor; Demo reviewed, assessed AC-01 and AC-02 satisfied, raised a non-blocking finding; Stephen resolved it and accepted at Gate 2 (generated scope not applicable); a second package by Demo on the same capability, Gate 1 by Stephen, overlap reconciled by Stephen.
- 22-23 new session: after signing out and back in, the records persist with their attribution (member view of the capability page; Stephen's last actions).

Not walked by hand: the stale-save race (AC-08), covered by the automated suites. Findings (DEC-202, fixed after the first Gate 2): W1 wt-seed-emails, app/tests/db.ts seeds the members' real addresses (LSN-029) and collides with a real sign-in on staging; W2 wt-signout-reason, a failed users-row write leaves a session cookie and reads as an expired session; W3 wt-time-zone, some pages show UTC and others local time without saying which (AC-55); W4 wt-unit-path, Gate 2 accepted an absolute local path as a changed-unit name (screenshot 20).
