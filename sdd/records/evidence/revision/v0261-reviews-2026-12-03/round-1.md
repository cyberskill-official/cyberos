# Revision v0.26.1 - independent agent review, round 1

Agent review - not a human review, not an approval. Reviewer: sdd-reviewer (separate agent, read-only), on 79628615b against da3ef0246 and the build at impl/sdd-mod-01 572aed501. Result: no high, 3 medium, 9 low.

PostgreSQL facts in manifest section 2 and ADR-014 point 4 confirmed: SET ROLE and set_config('role', ...) are refused inside a security-definer function; a definer changes current_user, not the role setting; PostgREST sets role per request; neither authenticator nor service_role is a member of postgres; apply.mjs passes --db-url (the operator's login role, pooler or direct); src/ opens no direct connection. Versions consistent; no approved text still says the stream's lock is second.

## Medium

- M1. The existing backstop tests run as the login role (owner on staging, superuser on PGlite), not as service_role: app/tests/db/module_record_guard.test.ts lines 95-103, 105-115, 132, 154-158, 203, 253 (TRUNCATE), 426-435 (withSessions, tests/db.ts:197). Under the owner's-role rule they would be accepted. privileges.test.ts (F-09) allows role changes only inside asRole, unusable on withSessions; service_role holds no TRUNCATE privilege, so the TRUNCATE refusal (round 1 L2) can no longer refuse anyone. Fix: say the tests must move to service_role, one through a security-definer function; withSessions gains a role option inside the F-09 helper; restate the TRUNCATE case.
- M2. REQ-MOD-09 "no other writer can" contradicts ADR-014 point 4 and plan section 22 (owner's other sessions pass). Fix the sentence.
- M3. ADR-016 point 3 and plan section 24 are SDD-GOD-02's text; a verdict scoped to SDD-MOD-01 leaves GOD-02 under v0.26's wording. Name SDD-GOD-02 in scope, or state those passages bind it and add no work.

## Low

- L1. Superusers (supabase_admin) and owner-scheduled pg_cron jobs pass too; name them in the residual risk.
- L2. Plan row MOD-03's new case names no refusal code; write [module:sdd:off].
- L3. ADR-014 status line omits point 2.
- L4. ADR derives_from lines do not name DEC-361 and SPEC v0.19.
- L5. Plan row MOD-03 lists three core writers as if complete; add the upgrade (row MOD-04). Build: 0144 comment "REQ-MOD-09 names three".
- L6. DEC-248 clause 1: the owner-session branch does not read module_core_writers; state that it applies only while the declaration lists such a writer, and test it, or say the rows are a record only.
- L7. A function that appends a GOD entry after writing a declared kind (end_admission's revocation entry) would take the GOD lock last and can deadlock against approve_god_act; state "the GOD lock before the first write" in approved text.
- L8. Table ownership assumed: add a check that each guarded table's owner is the role migrations run as.
- L9. Manifest section 2 omits app/scripts/schema-snapshot.mjs from the direct connections.
