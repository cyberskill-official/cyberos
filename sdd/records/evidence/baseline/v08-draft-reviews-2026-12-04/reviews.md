# Baseline v0.8 draft: agent review rounds, 2026-12-04

Independent agent review (sdd-reviewer), read-only, of docs/product/baseline-v0.8-draft.md and the merged text built by merge_v08.py.

Round 1 (commit f24c943c4, subject 7b8e772e): 5 high, 8 medium, 12 low. Main finding: v0.7 sentences outside the D-rows still stated the opposite of v0.8 (licence checks out of the application, no call to CyberSkill, SDD on by default, GOD with no excluded rule beyond two, EVOLVE one loop per repository), and D-073 carried stale counter numbers. Fixed in candidate 2 by clauses on each sentence and v0.8 proposals 7 to 13.

Round 2 (commit c30a1c163, subject cd2d0959): 1 high, 3 medium, 3 low. The direction token gloss was wrong against REQ-GOD-09; proposal 10 departed from U-50 A and DEC-379 E3 A without saying so; D-073 departed from DEC-373's named numbers without saying so; a release cannot carry a per-installation file. Fixed in candidate 3.

Round 3 (commit 2cbaa43b0, subject 381a2830ed596611edeeae064f26abf56670cf2a1ad122e2429963607189d62d, 411750 bytes): no finding. The reviewer re-ran the merge script on a fresh copy each round; the output matched byte for byte and the additive check passed.
