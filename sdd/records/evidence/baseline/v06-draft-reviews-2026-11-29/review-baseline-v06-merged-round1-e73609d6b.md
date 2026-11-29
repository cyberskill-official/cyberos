Fidelity review of docs/product/baseline-v0.6.md at e73609d6b, merged-text round 1. Line numbers below are file lines in /Users/anhtrinh/Projects/cyberos/.claude/worktrees/agent-a367a41da0f2a7504/docs/product/baseline-v0.6.md.

**Checks that passed**
- (1) Line diff of the two subjects: every v0.5 line is kept or only added to. Only `version`, the inner `derives_from` and the title change.
- (2) Every inserted line can be found word for word in the draft, apart from heading levels. The exceptions are four connective lines (46, 736, 1499, 1921) and the two pointer sentences in L4. All draft pieces are carried: §2 rows, §3, §4 rows, §5, §6 and §7 rows.
- (4) The subject is 363861 bytes, SHA-256 ced24fc786f0…908008, which matches the header. The v0.5 subject SHA-256 (1f6a9bbf…a347, 197236 bytes, read the way status.py reads it) is correct in both `derives_from` lines. Status is not accepted, and the inner status is `pending-acceptance`.
- (5) Proposals 1 to 38 are contiguous (lines 1499-1693). All 16 marks are present: 6, 7, 12, 16, 18, 23, 24, 26, 29, 32, 33, 34, 35, 36, 37, 38.

**High:** none.

**Medium**
- M1. References to sections of the draft that were not carried now point at the wrong section of the merged text:
  - "§10" means the draft's §10 (what the later revision must change). In the merged text §10 is "Decision closure and readiness inputs", which has no items. Places: 1048 "(§10, item 6)"; 1092 "(§10)" (item 6); 1257 "(§10)" (item 8); 1281 "C-33 (§10)" (item 7); 1287 "§10 lists what that revision must state"; 1294 "(§10)" (items 6, 8a); 1582 "(§10)" (item 14); 1926 and 1959 "(§10, item 19)"; 2151 "(DEC-329; §10)"; 2158 "(§10, item 6; D-062)".
  - "§9" means the draft's §9 (remains open). Places: 1462 "§9, point 5"; 1475 "(§9)" (point 4); 1691 "(§9 point 4)".
  - 139 (D-051 row) "Nothing exists of this today (§1)" means the draft's §1 facts table.
  - Fix: write each as "`baseline-v0.6-draft.md` §10, item N", "§9, point N" or "§1".
- M2. References to the draft's §3 now point at merged §3 (People). Fixes:
  - 858 "(§3)": change to "(§6, at the end of this subsection)".
  - 1204-1205 and 1346 "(§3, the loop)": change to "(§6, "The loop")".
  - 2035 (U-58 row) "as §3 says": change to "as §6, "The loop" says".
- M3. The rows U-31 to U-58 (around 2008-2035) have 3 cells but sit under §10's 4-column header (ID | Question | Options | Recommendation and answer), so the answer appears in the Options column. The draft's §4 intro paragraphs were dropped. They named the batch files and the DEC each batch was answered under (DEC-334, DEC-335, DEC-340), and quoted batch 2's and batch 3's answers. Most rows now carry no source. Fix: put the three intro paragraphs before U-31 as one bold-led paragraph, in the manner of the v0.3 "**U-07 to U-19 …**" paragraph, and start a new table there headed `| ID | Question | Answer |`.
- M4. Nothing in the subject says that acceptance confirms the 16 proposals. v0.5's revision paragraph has "Accepting this text confirms them; to change one, Stephen says so before accepting, and the text is changed and re-hashed". The v0.6 paragraph (46) leaves that sentence out, and the draft §5 intro ("accepting the merged text confirms them") was not carried. Fix: add v0.5's sentence to the v0.6 revision paragraph.

**Low**
- L1. Line 46 lists "U-27 (§2)", but the U-27 row is in §10 (line 2004). Fix: move U-27 into the §10 group.
- L2. "this draft" in carried text now reads as the baseline: 834 "this draft's (proposals 3 and 4)", 858 "Where this draft and DEC-334 differ", 1308 "this draft follows U-36 A", 1629-1630 "this draft carries that point forward". Fix: change to "this revision" (or "v0.6").
- L3. The outer front matter (line 6) leaves out the tag in `derives_from`, unlike v0.5's merged pattern. The tag `baseline-v0.5-accepted` exists. Fix: add ", tag baseline-v0.5-accepted". The outer `revision_scope` also leaves out DEC-336, which the inner one names; add it.
- L4. The pointer sentences appended to §6's customer-organization row (549) and to the release-exclusions bullet (565), "Under v0.6 "other modules" reads as the D-028 clause says", are not draft text. The D-028 clause (line 116) already covers both places. The placement note records them, so either keep them and say so in the draft, or drop them.

Counts: high 0, medium 4, low 4.
