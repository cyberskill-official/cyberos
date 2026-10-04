-- CyberOS SDD — schema v0, part 25: privilege lockdown (T-SEC01-05; spec v0.4 §12 REQ-SEC-03, AC-39; ADR-008 §4; REC-AUDIT-002 F-09,
-- PLAN-RW-001 E36; read-only checks PRG-208). Until now least privilege rested on hand-kept per-migration revoke lists: 0012 revoked
-- EXECUTE from PUBLIC only per schema, which cannot remove PostgreSQL's built-in default (EXECUTE to PUBLIC on every new function —
-- per-schema default privileges only add to the global ones), so the trigger function overrides_immutable() of 0013 stayed executable
-- by PUBLIC (hence anon and authenticated); 0011 gave authenticated a default SELECT on every future table.
-- This migration makes the privileges of PUBLIC, anon and authenticated in schema public equal the declared catalog
-- app/tests/privilege-catalog.ts (the single authoritative location; the catalog sweep in app/tests/privileges.test.ts fails on any
-- difference): it revokes everything from them, revokes their default privileges for the migration role (the role running this
-- file) both globally and in schema public, and re-grants exactly the catalog's entries. service_role is not touched.
-- Idempotent: it also converges a database that drifted (e.g. the SELECT on every table the remote test harness used to grant).
-- Applied to staging after merge; to main only under Stephen's per-push authorization (DEC-066).

-- 1. Everything held now: tables (with their column privileges), views, sequences, functions and procedures — trigger and
--    internal functions included (overrides_immutable() first among them).
revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all sequences in schema public from public, anon, authenticated;
revoke all on all routines in schema public from public, anon, authenticated;

-- 2. Default privileges of the migration role for objects created later. The global form is needed to remove the built-in
--    EXECUTE-to-PUBLIC default on functions (a per-schema revoke cannot); the migration role creates objects only in public.
alter default privileges revoke all on tables from public, anon, authenticated;
alter default privileges revoke all on sequences from public, anon, authenticated;
alter default privileges revoke all on functions from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from public, anon, authenticated;
alter default privileges in schema public revoke all on sequences from public, anon, authenticated;
alter default privileges in schema public revoke all on functions from public, anon, authenticated;

-- 3. Re-grant only what the catalog declares. From now on a new table readable by members needs its own
--    `grant select … to authenticated` and a catalog line with the reason; a new function needs nothing (service_role only).
-- authenticated: member-scoped reads under RLS (architecture §1; the four log/secret tables of 0011 stay excluded)
grant select on
  users, projects, memberships, approver_assignments, drafts, draft_versions,
  org_admins,
  objects, object_bindings,
  conversations, questions, answers, assumptions, proposals,
  org_policy, profiles, project_profiles, context_selections, inference_jobs, project_settings,
  packages, package_revisions, contributions, reviews, decisions, authorizations, progress_reports,
  exports, lessons,
  coverage_units, generation_contracts, run_manifests, proofs,
  devices,
  god_holders, overrides,
  deliveries, submissions, submission_declarations, evidence_items,
  assessments, findings, finding_resolutions,
  submission_reviews,
  capability_reconciliations, releases, release_items,
  adapter_configs, projections,
  adapter_migrations,
  handoffs
to authenticated;
-- authenticated: RLS policies evaluate is_current_member() as the calling role (0012)
grant execute on function is_current_member(uuid, uuid) to authenticated;
