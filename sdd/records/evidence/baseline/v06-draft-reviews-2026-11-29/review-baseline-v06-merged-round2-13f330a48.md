Merged-text round 2 fidelity review of /Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-a367a41da0f2a7504/docs/product/baseline-v0.6.md at 13f330a48. Read-only.

**Round 1 findings**
- Fixed: M3, L1, L2, L3.
- Fixed with a remainder: M1 (see M-1 below), M2 (see L-3), M4 (see L-1) and L4 (see H-1).

**Checks that passed**
- The subject read as status.py reads it is 365379 bytes, sha256 8e06a10d4b8d32cb…6c0da1. This matches the outer front matter and the merge note.
- Both `derives_from` lines give v0.5's subject sha 1f6a9bbf…a347 (197236 bytes), which is correct. The outer front matter follows v0.5's pre-acceptance pattern (b6419779b) and now names the tag.
- All 16 "Stephen to confirm" marks can be found, on proposals 6, 7, 12, 16, 18, 23, 24, 26, 29, 32, 33, 34, 35, 36, 37 and 38.
- The merge note's line numbers (l.134-152, 734, 856, 1499-1693, 1921-1960, 2009, 2011-2040, 2144-2163) are correct.
- The U-31 to U-58 intro is the draft's three paragraphs joined, which the merge note records.

**High**
- H-1. Line 549, the customer-organization row: the L4 removal left a period that v0.5 does not have. The cell reads "Receives CyberOS's records or other modules. |", where v0.5 has "…or other modules |". A character diff of all 35 changed v0.5 lines shows this is the only change that adds nothing from the draft and is not recorded. It goes against "Identical to accepted v0.5 except the additive deltas" and against the merge note ("nothing is appended there"). Fix: delete the period and re-hash.

**Medium**
- M-1. Line 1242: "the form that counts is named by the constitution revision (§10, item 8)". This points at the draft's §10, but merged §10 has no items. Round 1 missed it too. It is in the draft at line 713. Fix: "(`docs/product/baseline-v0.6-draft.md` §10, item 8)".

**Low**
- L-1. Line 46: the M4 sentence comes after "Three clauses depart from v0.5 …", so "Accepting this text confirms them" now reads as referring to the three clauses, not the sixteen proposals. Fix: move it directly after the "Sixteen proposals …" sentence, as in v0.5.
- L-2. Line 46: in a paragraph that lists baseline revisions v0.2 to v0.6, "as revision v0.25 already states" reads as a baseline revision. It is the specification revision (DEC-337). Fix: "as specification revision v0.25 already states (DEC-337; …)".
- L-3. Line 858: "(§6, at the end of this subsection)". The departures table is the `####` heading at line 1464, and proposals 1 to 38 follow it, so it is not at the end. Fix: `(§6, "Where v0.6 departs from the strategy 1.4.0")`, the same form as the "The loop" fixes.
- L-4. sdd/records/evidence/baseline/v06-merge-2026-11-29.md contradicts itself. Its "Not carried" paragraph still lists "the intro paragraphs of §4", but its table and the M3 fix now carry them. Fix: change that to "the intro paragraphs of §5 and §7".

Counts: high 1, medium 1, low 4.
