Agent review - not a human review, not an approval.

Round 6 of impl/sdd-kitoff-01 at 0d7277dbc (base da3ef0246), by a separate agent (sdd-reviewer, high effort, aaccc5539f094c62b). 352 tests per interpreter on python 3.14.8, SDD_FORCE_TOML_FALLBACK=1 and uv 3.10 offline. Round 5 M1, L1, L2 closed; L3, L4 text present.

High
H1. A type or mode change of sdd/sdd.toml (symlink with the same bytes, exec bit) passes with no approval while the kit is off (review_evidence.py:374-395 _guarded_in, only_off_changed :267), against REQ-KITOFF-03. Ruling: fix - read the tree entry mode/type; refuse a non-regular after entry as not a regular file; a mode change needs the approval; one test per mode.
Medium: none.
Low
L1. A directory or gitlink at sdd/sdd.toml gets the re-run message forever (fails closed). Ruling: fix with the entry type check, giving the H1 refusal.
L2. Template header sentence about deletion reads wrongly (review-evidence-installed.yml:22-23). Ruling: fix.
L3. Fallback (git before 2.38) judges head's file, not the landing file. Ruling: document in guarded_changes' docstring.
