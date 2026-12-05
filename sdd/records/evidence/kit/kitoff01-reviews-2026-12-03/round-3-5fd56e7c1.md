Agent review - not a human review, not an approval

Round 3 of SDD-KITOFF-01 at 5fd56e7c1 against da3ef0246, by a separate agent (sdd-reviewer, high effort). Seven tool test modules 366 OK with tomllib and with SDD_FORCE_TOML_FALLBACK=1; differential fuzz of four readers on 5,500 documents; probe repos for invalid UTF-8 and .gitattributes.

Verdicts: M1 partly resolved (H1, M1 below); M2 partly (test_sdd_config still in no CI job, M3); L1, L2, L3, L4 resolved; security items 1 and 2 resolved.

High
H1. review_evidence._git decodes with "replace" and pin_refusal re-encodes; a 0xFF byte in the off line's comment passes review-evidence with no approval while off, then kit.py install (strict UTF-8) fails every later run. Fix: read blobs as bytes, write_bytes, strict decode failure counts as a change; test.

Medium
M1. .gitattributes working-tree-encoding=UTF-16 for sdd/kit.py needs no approval while off; review-evidence installs from the checked-out working tree and then fails on every PR. Fix: install from git show HEAD copies.
M2. The separator refusal applies to every project under tomllib too (kit.py:207, sdd_config.py:467), refusing valid TOML (U+2028 in a string or comment); a kit update then bricks such a project. Guide sentence wrong. Fix: split on "\n" in rewrite_pin and _without_off_lines; refuse the characters only in the 3.10 fallback.
M3. test_sdd_config.py still runs in no CI job on this branch. Fix: star-import it in test_kit.py as on impl/sdd-god-02.

Low
L1. 3.10 fallbacks accept BOM, NUL, DEL in comments that tomllib refuses.
L2. pin_refusal judges with the release kit.py while later runs use the merged sdd/kit.py; guide should say a sdd/kit.py change is the approver's to check.
L3. kit.state --ref decodes with "replace"; strict decode wanted.
L4. No end-to-end test of a merged refused file followed by a real kit.py install.
