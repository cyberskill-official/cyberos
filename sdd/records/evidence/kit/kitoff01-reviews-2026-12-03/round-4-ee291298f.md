Agent review - not a human review, not an approval.
Round 4 of impl/sdd-kitoff-01 at ee291298f against da3ef0246, sdd-reviewer high effort. test_kit, test_kit_off, test_sdd_config, test_review_evidence, test_kit_release, test_status: python3 347 OK; fallback 347 OK (1 skipped); 3.10 347 OK (2 skipped). Current base passes.
High none.
M1 while off, a PR can merge a broken [review] (pin_refusal covers only kit.py-refused files); then every run fails. Ruling: refuse it like pin_refusal.
M2 adopting PR with a base sdd.toml is judged by the base's [review], texts say the PR's own lists. Ruling: base blob decides whenever the base has sdd/sdd.toml (no self-exemption); correct kit.md 179/202/206 and the template header; test base-has-sdd.toml-no-kit.py.
M3 guide calls "exempt author not an approver" a problem; sdd_config makes it a note; misnamed subtest.
L1 REVIEW_PROBLEM matches echoed values outside [review]; anchor it. L2 _blob treats any git failure as absent. L3 template error unclear when base has kit.py but no sdd.toml.
