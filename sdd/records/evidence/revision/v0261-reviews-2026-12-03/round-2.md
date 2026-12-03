# Revision v0.26.1 - independent agent review, round 2 (confirmation)

Agent review - not a human review, not an approval. Reviewer: sdd-reviewer (separate agent, read-only), on 7eac94c92 against 79628615b and da3ef0246, build impl/sdd-mod-01 572aed501. Result: no high, 1 medium, 4 low. Round 1's M1 to M3 and L1 to L9 present in the approved text; PostgreSQL claims hold apart from M-1; the test obligations are buildable (service_role holds INSERT, UPDATE, DELETE on every table, 0011; asRole supports service_role; F-09 allows role changes in tests/db.ts).

## Medium

- M-1. TRUNCATE claim false for `deliveries`: schema.snapshot.sql:472 grants TRUNCATE on public.deliveries to service_role (0016:235 grant all; 0064 revoked only on tables with a BEFORE DELETE row trigger; 0073:7 "deliveries also keeps TRUNCATE"). deliveries is an SDD record kind (0144:85). Fix (a) restate: other roles denied by privilege except service_role on deliveries, which the guard refuses [module:sdd:off]; or (b) revoke it in 0144.

## Low

- L-1. Refusal checks outside the guard's test file expect [module:sdd:off] from login-role writes: tests/modules_off.test.ts:211, tests/installer/upgrade_modules.test.ts:137, tests/installer/backup_modules.test.ts:82 (its "restore's mark ended" assertion loses meaning). State that every such test moves to service_role, naming them.
- L-2. T-MOD01-03 files omit app/tests/db.ts (withSessions role option).
- L-3. The early GOD-lock rule binds SDD-GOD-02's end_admission change but only ADR-015 states it; add it to ADR-016 point 2 or T-GOD02-02.
- L-4. Plan row MOD-03 omits the case that the owner-session branch applies only while the table lists such a writer.
