Agent review - not a human review, not an approval.

Round 7 of impl/sdd-kitoff-01 (452740e6e, 6f81f3293, be27df39b on 0d7277dbc), by a separate agent (sdd-reviewer, high effort, acbcab83c68b10863). Six modules 354 OK on python 3.14.8; subset 89 OK on fallback and on 3.10. No way found to change sdd/sdd.toml beyond the off line without an approval.

High: none. Medium: none. Review loop ends.
Low
L1 a failed ls-tree drops NotRegular to "approval needed": map to ConfigUnfetched when the tree exists. Fix.
L2 the refusal's stated reason overclaims (git show reads a same-bytes symlink fine; the push gate, kit-update and local tools read the checkout): reword three texts. Fix.
L3 kit.md :253 should name sdd/sdd.toml with sdd/kit.py as re-encodable by .gitattributes. Fix.
L4 template header omits the not-a-regular-file refusal. Fix.
