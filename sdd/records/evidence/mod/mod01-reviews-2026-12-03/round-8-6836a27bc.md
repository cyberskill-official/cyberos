Agent review - not a human review, not an approval.
Round 8 of impl/sdd-mod-01 at 6836a27bc, range 8836109e3..HEAD, against v0.26.1 texts, sdd-reviewer high effort. tsc clean; 8 files 141 passed 2 skipped; full suite 273 files, 2589 passed 31 skipped. Staging suite not run.
H1 function writers' marks untested: end_admission/handover/rpc harness run as the login (owner) role, so they pass by the owner branch; mutation removing the marks left 214 tests green. Fix: run them under service_role.
Medium none.
L1 41596c97a and 7d7fdfb30 fail guide_operator 1/37; fold the expectation into 41596c97a.
L2 nothing pins that no function sets the role setting; add a static schema scan.
Owner's-role check: no web path passes while SDD is off; role-choice mutations caught by 11-12 tests; service_role non-membership in the owner role proven only on staging.
