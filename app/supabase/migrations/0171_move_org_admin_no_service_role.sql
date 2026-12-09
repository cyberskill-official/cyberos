-- CyberOS SDD — schema v0, part 171: service_role cannot call move_org_admin
-- (open item move-org-admin-grant, review low L4 of T-CH01-01, PRG-3072; Stephen's answer of 2026-12-09, batch 13 S1 A).
-- move_org_admin moves the owner role (S). It checks no actor itself. Its two callers check the actor under the owner lock:
-- hand_over_org_admin (0110) and recover_owner (0111). Both callers are SECURITY DEFINER, so they call move_org_admin as
-- the function owner. No route and no server code calls move_org_admin directly.
-- 0110 and 0111 granted EXECUTE on it to service_role. The service key holds service_role. Thus a server defect or a leaked
-- key could move S with no actor check. This migration revokes that grant. PUBLIC, anon and authenticated have no EXECUTE
-- since 0110. After this migration, only the function owner can call move_org_admin.
-- The statement is idempotent. tests/first_owner.test.ts (AC-64 block) and tests/audit4_maintenance.test.ts.

revoke execute on function move_org_admin(uuid, text, uuid, uuid) from service_role;
