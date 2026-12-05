Agent review - not a human review, not an approval

Round 4 of SDD-MOD-01 at 2dada487b (delta 5c8521890..2dada487b), by a separate agent (sdd-reviewer, high effort). Whole vitest 2606 tests: 2575 passed, 31 skipped, 0 failed; 9 touched files 150 passed, 2 skipped; tsc and eslint clean.
Round 3 items M-A, L-A, L-B, L-C, L-D, L-E fixed; lock behaviour unchanged (SQL delta comments only).
High: none.
Medium
M-1. CORE_TERMS gives the core "Organization owner" and "Organization", but REQ-MOD-02 (P) says SDD owns help's glossary terms and "Help lists the terms of a module only while it is on" (spec.md:687; AC-MOD-01; ADR-014 point 3).
Low
L-1. The SDD-off end-of-admission refusal is two sentences with three remedies (membership.ts:136-141, refusal.tsx REMEDY); REQ-UI-02 / AC-55 one sentence.
L-2. help/page.tsx:52,67 decides "unread" itself instead of hiddenWhy.
L-3. help/page.tsx:60 purpose line names packages and stages while the journey is hidden.
