// Declared privilege catalog — the single authoritative allow-list of what PUBLIC, `anon` and `authenticated` may hold
// in schema public (ADR-008 §5, REQ-SEC-03, AC-39). The catalog sweep in privileges.test.ts imports this file and fails
// on any privilege or default privilege those grantees hold that is not declared here, and on any declared entry that
// the database does not hold. service_role is outside this catalog: it holds UPDATE and DELETE on every table (0011), and
// the immutability of history and log tables against it is enforced by triggers, not grants (0016 onward, 0039, 0056; TRUNCATE revoked and refused by a statement trigger since 0064,
// tests/audit4_immutability.test.ts, tests/audit4_history.test.ts). Change it only through a reviewed pull request; every entry names grantee, object,
// privilege and the reason it is granted. Migration 0025 (T-SEC01-05) re-grants exactly the non-platform entries.
//
// Object names:
//   table / view / sequence  public.<relation>
//   column                   public.<relation>.<column>
//   function                 public.<name>(<argument types>)       e.g. public.is_member_here(uuid)
//   default                  default:<owner role>:<schema | *>:<tables | sequences | functions>   (* = all schemas)

export type Grantee = "PUBLIC" | "anon" | "authenticated";
export type ObjectKind = "table" | "view" | "materialized view" | "foreign table" | "sequence" | "column" | "function" | "default";
export type CatalogEntry = {
  grantee: Grantee;
  kind: ObjectKind;
  object: string;
  /** Upper-case privilege name (SELECT, EXECUTE, USAGE, …). "*" only on platform entries: any privilege of that object. */
  privilege: string;
  reason: string;
  /** Set by the hosting platform outside our migrations' reach: tolerated when present, not required (PGlite has none). */
  platform?: true;
  /** The migration that grants it (non-platform entries); entries granted after 0025 are not re-granted by 0025 itself. */
  since?: string;
};

// ---------- authenticated: SELECT on member-scoped tables, filtered by each table's RLS policies ----------
// Pages read with the user's session under RLS (architecture §1; migration 0011, then the per-table grants of 0013,
// 0016, 0017, 0018, 0020, 0021, 0023, 0024; after the 0025 lockdown each new member-read table grants its own SELECT: 0027).
// Every table has row-level security (PRG-208); writes go only through
// the service role's transition functions. The four log/secret tables (request_log, object_access_log,
// allowance_reservations, pairing_codes) are deliberately absent (0011 revokes them).
const RLS_READ = "member-scoped read with the user's session; rows filtered by the table's RLS policies (architecture §1, 0011)";
const RLS_READ_TABLES: Array<[table: string, migration: string]> = [
  ["users", "0001"], ["projects", "0001"], ["memberships", "0001"], ["approver_assignments", "0001"], ["drafts", "0001"], ["draft_versions", "0001"],
  ["org_admins", "0002"],
  ["objects", "0003"], ["object_bindings", "0003"],
  ["conversations", "0004"], ["questions", "0004"], ["answers", "0004"], ["assumptions", "0004"], ["proposals", "0004"],
  ["org_policy", "0005"], ["profiles", "0005"], ["project_profiles", "0005"], ["context_selections", "0005"], ["inference_jobs", "0005"], ["project_settings", "0005"],
  ["packages", "0006"], ["package_revisions", "0006"], ["contributions", "0006"], ["reviews", "0006"], ["decisions", "0006"], ["authorizations", "0006"], ["progress_reports", "0006"],
  ["exports", "0007"], ["lessons", "0007"],
  ["coverage_units", "0009"], ["generation_contracts", "0009"], ["run_manifests", "0009"], ["proofs", "0009"],
  ["devices", "0010"],
  ["god_holders", "0013"], ["overrides", "0013"],
  ["deliveries", "0016"], ["submissions", "0016"], ["submission_declarations", "0016"], ["evidence_items", "0016"],
  ["assessments", "0017"], ["findings", "0017"], ["finding_resolutions", "0017"],
  ["submission_reviews", "0018"],
  ["capability_reconciliations", "0020"], ["releases", "0020"], ["release_items", "0020"],
  ["adapter_configs", "0021"], ["projections", "0021"],
  ["adapter_migrations", "0023"],
  ["handoffs", "0024"],
  ["evidence_reviewer_designations", "0027"],
  ["submission_runs", "0079"],
  ["review_finding_resolutions", "0083"],
];

// ---------- platform defaults (Supabase) ----------
// The platform's own role supabase_admin keeps default privileges in schema public that grant anon and authenticated
// (PRG-208). They apply only to objects supabase_admin creates; our migrations run as the migration role (postgres),
// whose defaults 0025 revokes. The migration role cannot alter another role's defaults, so they are declared here,
// tolerated when present and never required.
const PLATFORM_DEFAULT = "Supabase platform default of supabase_admin (PRG-208); applies only to objects supabase_admin creates, not to our migrations; not alterable by the migration role";
const PLATFORM_DEFAULTS: CatalogEntry[] = (["tables", "sequences", "functions"] as const).flatMap((what) =>
  (["anon", "authenticated"] as const).map((grantee) => ({ grantee, kind: "default" as const, object: `default:supabase_admin:public:${what}`, privilege: "*", reason: PLATFORM_DEFAULT, platform: true as const })));

export const PRIVILEGE_CATALOG: readonly CatalogEntry[] = [
  ...RLS_READ_TABLES.map(([t, m]): CatalogEntry => ({ grantee: "authenticated", kind: "table", object: `public.${t}`, privilege: "SELECT", reason: `${RLS_READ}; granted since ${m}`, since: m })),
  { grantee: "authenticated", kind: "function", object: "public.is_member_here(uuid)", privilege: "EXECUTE",
    reason: "RLS policies evaluate is_member_here() as the calling role; security definer, stable, answers only for auth.uid() (0047, REC-AUDIT-004 F-037; replaces the 0012 grant on is_current_member(uuid, uuid), whose user argument was the caller's choice)", since: "0047" },
  { grantee: "authenticated", kind: "function", object: "public.module_readable(text)", privilege: "EXECUTE",
    reason: "the restrictive SELECT policy on every switchable module's record kind evaluates module_readable() as the calling role, so no member's session reads an off module's rows; security definer, stable, answers only whether a module is on (0144, T-MOD01-03)", since: "0144" },
  ...PLATFORM_DEFAULTS,
];

/** Tables `authenticated` may read under RLS (kept here, its one location). Migration 0025 re-grants those granted up to 0024;
 *  a table added after 0025 is granted by its own migration (`since`). */
export const RLS_READ_TABLE_NAMES: readonly string[] = RLS_READ_TABLES.map(([t]) => t);

// ---------- declared client-inaccessible: no client role holds anything on these (service role only) ----------
// Objects whose absence from the catalog above is a requirement, not an omission: no PUBLIC, anon or authenticated privilege
// may be declared for them (the sweep then fails any grant), and their own tests assert it with has_*_privilege.
export type NoClientEntry = { kind: "table" | "function"; object: string; reason: string; since: string };
export const NO_CLIENT_ACCESS: readonly NoClientEntry[] = [
  { kind: "table", object: "public.installation_settings", since: "0094",
    reason: "the installation's first owner's email, readable by no client role (ADR-009 Decision 4, REQ-DIST-07); written only by set_first_owner_email" },
  { kind: "table", object: "public.installation_decisions", since: "0094",
    reason: "the first-owner decision (actor, time, method); history, written only by first_owner (REQ-DIST-07, AC-DIST-08)" },
  { kind: "function", object: "public.first_owner(uuid, uuid, text)", since: "0094",
    reason: "called by the sign-in callback as the service role only (app/src/app/auth/callback/route.ts); a client call would choose its own actor" },
  { kind: "function", object: "public.set_first_owner_email(text)", since: "0094",
    reason: "written by the installer as the service role only (T-DIST01-05); no client configures the first owner" },
  { kind: "table", object: "public.profile_enablements", since: "0095",
    reason: "history of profile enable and disable with the D-022 conditions S confirmed (REQ-DIST-08); written only by set_profile_enabled" },
  { kind: "function", object: "public.profile_conditions()", since: "0095",
    reason: "the D-022 conditions text, read by set_profile_enabled and profile_catalog_view as the service role" },
  { kind: "function", object: "public.set_profile_enabled(uuid, boolean, text, uuid, uuid)", since: "0095",
    reason: "S's transition, called by the route as the service role (per-call check); a client call would choose its own actor" },
  { kind: "function", object: "public.profile_catalog_view(uuid)", since: "0095",
    reason: "S's read of the catalog, called by the admin page as the service role (per-call check)" },
  { kind: "function", object: "public.add_catalog_profile(text, text, text, text, text, text, text, text, timestamp with time zone, uuid, uuid)", since: "0100",
    reason: "S adds a catalog entry with its evaluation record, called by the route as the service role (per-call check); a client call would choose its own actor" },
  { kind: "function", object: "public.select_project_profile(uuid, uuid, boolean, boolean, uuid, uuid)", since: "0100",
    reason: "the approver's selection of a project's profiles and default, called by the route as the service role (per-call check)" },
  { kind: "function", object: "public.project_profiles_view(uuid, uuid)", since: "0100",
    reason: "the project page's AI profiles, read by the server as the service role for a member (per-call check)" },
  { kind: "table", object: "public.bootstrap_loads", since: "0098",
    reason: "the one seed load (bundle digest, loader, result); history, written only by bootstrap_load (AC-19, DEC-208)" },
  { kind: "table", object: "public.bootstrap_provenance", since: "0098",
    reason: "provenance of every loaded row; history, written only by bootstrap_load, read by members through bootstrap_provenance_of" },
  { kind: "function", object: "public.bootstrap_load(jsonb, uuid, uuid)", since: "0098",
    reason: "S loads the seed once through the service role (app/scripts/bootstrap-load.mjs); a client call would choose its own actor" },
  { kind: "function", object: "public.bootstrap_provenance_of(uuid, text, uuid, uuid)", since: "0098",
    reason: "the GUI's provenance line, read by the server as the service role for a member or S" },
  { kind: "function", object: "public.bootstrap_load_view(uuid)", since: "0098",
    reason: "the seed load on the administration page, read by the server as the service role for S" },
  { kind: "function", object: "public.bootstrap_person(text, text)", since: "0098",
    reason: "resolves a recorded actor's email inside bootstrap_load" },
  { kind: "function", object: "public.bootstrap_prov(uuid, uuid, text, uuid, text, uuid, timestamp with time zone, uuid, timestamp with time zone)", since: "0098",
    reason: "writes one provenance row inside bootstrap_load" },
  { kind: "function", object: "public.bootstrap_at(text, text)", since: "0098",
    reason: "reads a recorded time inside bootstrap_load" },
  { kind: "function", object: "public.owner_identity_refusal(uuid, text)", since: "0110",
    reason: "the first owner's identity checks, read inside first_owner and move_org_admin; reads auth.users and auth.identities" },
  { kind: "function", object: "public.move_org_admin(uuid, text, uuid, uuid)", since: "0110",
    reason: "the one move of the owner role, called inside hand_over_org_admin (and the recovered sign-in); it checks no actor itself" },
  { kind: "function", object: "public.hand_over_org_admin(uuid, uuid, uuid)", since: "0110",
    reason: "S's handover of the owner role, called by the route as the service role (per-call check); a client call would choose its own actor" },
  { kind: "function", object: "public.owner_recovery_pending()", since: "0111",
    reason: "the pending owner recovery and its email, read inside the owner-recovery functions; reads installation_settings" },
  { kind: "function", object: "public.start_owner_recovery(text, text, text, uuid)", since: "0111",
    reason: "the operator's installer command only (with the database credentials); no route or client starts an owner recovery" },
  { kind: "function", object: "public.cancel_owner_recovery(uuid, uuid, uuid)", since: "0111",
    reason: "S's cancel, called by the route as the service role (per-call check); a client call would choose its own actor" },
  { kind: "function", object: "public.recover_owner(uuid, uuid)", since: "0111",
    reason: "the recovered sign-in, called by the sign-in callback as the service role; a client call would choose its own actor" },
  { kind: "function", object: "public.owner_recovery_view(uuid)", since: "0111",
    reason: "the administration screen's read of the pending owner recovery, S only, through the page loader as the service role" },
  { kind: "function", object: "public.owner_recovery_status()", since: "0111",
    reason: "the installer diagnostics' read: whether an owner recovery is pending, its time and method" },
  { kind: "table", object: "public.provider_keys", since: "0113",
    reason: "provider key ciphertexts (ADR-010 point 1, REQ-KEY-08): no client or service role privilege; read and written only by the security definer functions below" },
  { kind: "table", object: "public.provider_key_events", since: "0113",
    reason: "the key history (REQ-KEY-10); append-only, written only by the key functions" },
  { kind: "function", object: "public.save_provider_key(uuid, uuid, text, text, text, integer, uuid, uuid)", since: "0113",
    reason: "the owner's save or replacement, called by the key routes as the service role (per-call check); a client call would choose its own actor" },
  { kind: "function", object: "public.remove_provider_key(uuid, text, uuid, text, uuid, uuid)", since: "0113",
    reason: "the owner's or S's removal, called by the key routes as the service role (per-call check)" },
  { kind: "function", object: "public.mark_provider_key_invalid(uuid, uuid)", since: "0113",
    reason: "the server sender's mark after a provider's authentication failure; no client marks a key" },
  { kind: "function", object: "public.provider_key_secret(uuid)", since: "0113",
    reason: "the one function that returns a ciphertext (ADR-010 point 3): the server sender and the operator's keys rotate only" },
  { kind: "function", object: "public.rotate_provider_key(uuid, integer, text, text, integer)", since: "0113",
    reason: "the operator's keys rotate command only (installer/keys.mjs)" },
  { kind: "function", object: "public.reset_provider_keys(text, uuid)", since: "0113",
    reason: "the operator's keys reset command only (installer/keys.mjs): after a restore or a lost key-encryption key" },
  { kind: "function", object: "public.profile_key_provider(uuid)", since: "0113",
    reason: "the provider of a cloud profile, read inside the key functions" },
  { kind: "function", object: "public.member_keys_allowed(uuid)", since: "0113",
    reason: "whether S allows member keys for a profile, read inside the key functions" },
  { kind: "function", object: "public.set_member_keys(uuid, boolean, text, uuid, uuid)", since: "0115",
    reason: "S allows or withdraws member keys for a profile, called by the route as the service role (per-call check); a client call would choose its own actor" },
  { kind: "function", object: "public.member_keys_statement()", since: "0115",
    reason: "the statement S reads before allowing member keys, read by set_member_keys and the AI tab's view" },
  { kind: "function", object: "public.provider_keys_admin_view(uuid)", since: "0115",
    reason: "S's AI tab: each cloud profile's organization key state and member-key permission, through the page loader as the service role (per-call check)" },
  { kind: "function", object: "public.my_provider_keys_view(uuid)", since: "0115",
    reason: "a person's own key slots and history (My AI keys), through the page loader as the service role (per-call check)" },
  { kind: "function", object: "public.member_keys_offered()", since: "0115",
    reason: "whether the frame links My AI keys: read by the server for the signed-in person" },
  { kind: "function", object: "public.end_admission(uuid, text, uuid, uuid)", since: "0116",
    reason: "S ends a person's admission, called by the route as the service role (per-call check); a client call would choose its own actor" },
  { kind: "function", object: "public.provider_keys_status()", since: "0119",
    reason: "the installer diagnostics' read: per key-encryption-key version, the rows' slots and saved times, never a key" },
  { kind: "table", object: "public.separation_settings", since: "0122",
    reason: "\"Require full separation\" history (REQ-TEAM-07, ADR-013 point 8); append-only, written only by set_full_separation" },
  { kind: "function", object: "public.team_case_of(uuid[])", since: "0122",
    reason: "the one derivation of the case from a counted set and the setting (ADR-013 point 1); read only inside team_case and project_team_case" },
  { kind: "function", object: "public.team_case(uuid)", since: "0122",
    reason: "a package's case (REQ-TEAM-01), read by the gates and views as the service role; it names counted people, so no client reads it" },
  { kind: "function", object: "public.project_team_case(uuid)", since: "0122",
    reason: "the case the project's current members make (REQ-TEAM-08, REQ-TEAM-09), read inside the functions as the service role" },
  { kind: "function", object: "public.set_full_separation(boolean, uuid, uuid)", since: "0122",
    reason: "S turns full separation on or off, called by the route as the service role (per-call check); a client call would choose its own actor" },
  { kind: "function", object: "public.separation_view(uuid)", since: "0122",
    reason: "S's read of the setting and its history, through the admin page loader as the service role (per-call check)" },
  { kind: "table", object: "public.independent_reviews", since: "0123",
    reason: "independent reviews of one-person packages (REQ-TEAM-05, ADR-013 point 5); immutable, written only by record_independent_review" },
  { kind: "function", object: "public.independent_review_names(text, uuid)", since: "0123",
    reason: "whether an identity names a user (ADR-013 point 5); read only inside record_independent_review and independent_review_ok" },
  { kind: "function", object: "public.record_independent_review(text, uuid, text, text, text, text, uuid, uuid, uuid)", since: "0123",
    reason: "the approver records an independent review, called by the routes as the service role (per-call check); a client call would choose its own actor" },
  { kind: "function", object: "public.independent_review_ok(text, uuid, text)", since: "0123",
    reason: "the newest independent review a gate counts (ADR-013 point 5), read inside the gates as the service role" },
  { kind: "function", object: "public.remove_member_by_owner(uuid, uuid, uuid, uuid)", since: "0124",
    reason: "S removes a member on the project identifier (REQ-TEAM-08), called by the route as the service role (per-call check); a client call would choose its own actor" },
  { kind: "function", object: "public.team_actor_allowed(uuid, uuid, text, uuid)", since: "0126",
    reason: "who may assess or prove in the one- and two-person cases (ADR-013 point 3), read inside the functions and views as the service role" },
  { kind: "function", object: "public.counted_proof(uuid, uuid)", since: "0126",
    reason: "the proof of a run Gate 2 counts by the case (ADR-013 point 3), read inside the gate path and the views as the service role" },
  { kind: "function", object: "public.team_label_view(uuid)", since: "0127",
    reason: "a verdict's label with the names it shows (REQ-TEAM-06), read inside the views as the service role" },
  { kind: "function", object: "public.trace_label_names(uuid, uuid)", since: "0139",
    reason: "the names a revision's trace labels list (REQ-TEAM-06, review EV1-01), read by the revision and capabilities pages as the service role through trace_revision's member check" },
  { kind: "function", object: "public.review_bundle_file(text, uuid)", since: "0128",
    reason: "the review bundle's one file (ADR-013 point 7), read inside export_review_bundle and its response as the service role" },
  { kind: "function", object: "public.export_review_bundle(text, uuid, uuid, uuid)", since: "0128",
    reason: "the approver of a one-person package exports a review bundle (REQ-TEAM-05), called by the route as the service role (per-call check); a client call would choose its own actor" },
  { kind: "function", object: "public.export_review_bundle_response(uuid, uuid)", since: "0128",
    reason: "the review bundle's answer from the stored export (ADR-013 point 7), read inside export_review_bundle as the service role" },
  { kind: "function", object: "public.team_higher_packages(uuid)", since: "0129",
    reason: "the packages whose case is higher than the current members' (REQ-TEAM-09), read only inside project_team_statement and org_admin_view" },
  { kind: "function", object: "public.project_team_statement(uuid, uuid)", since: "0129",
    reason: "a member's statement of the project's case (REQ-TEAM-09), through the page loader as the service role (per-call check)" },
  { kind: "function", object: "public.proof_write_rule(uuid, uuid)", since: "0130",
    reason: "who may record a proof of a run now (ADR-013 point 3), read inside record_proof and proof_offered as the service role" },
  { kind: "function", object: "public.proof_offered(uuid, uuid, uuid)", since: "0141",
    reason: "whether the proof control and queue item are offered to an actor for a run and version (REQ-TEAM-04, T-TEAM01-12), read inside delivery_view and resume_view as the service role" },
  { kind: "function", object: "public.review_condition_met(text, uuid, uuid, text)", since: "0132",
    reason: "whether the own-contribution review condition holds by the case (REQ-TEAM-03), read inside the gates and delivery_view and revision_view as the service role" },
  { kind: "table", object: "public.person_notice_settings", since: "0137",
    reason: "each person's email-notice setting (REQ-DAY-05, ADR-012 point 2); written only by set_notice_setting" },
  { kind: "table", object: "public.notice_observations", since: "0137",
    reason: "the notice job's kept count and last reach of each person (ADR-012 point 3); written only by record_notice_reach" },
  { kind: "table", object: "public.sent_notices", since: "0137",
    reason: "the sent-notice record (REQ-DAY-06, AC-78): recipient addresses; immutable, written only by record_notice_reach, read by no client role" },
  { kind: "function", object: "public.set_notice_setting(boolean, uuid, uuid)", since: "0137",
    reason: "a person's own setting, called by PUT /api/v1/me/notices as the service role; a client call would choose its own actor" },
  { kind: "function", object: "public.notice_setting_view(uuid)", since: "0137",
    reason: "My work's read of the person's setting and whether mail is verified, through the page loader as the service role" },
  { kind: "function", object: "public.notice_mail_settings()", since: "0137",
    reason: "the notice job's read of the verified mail settings and their digest" },
  { kind: "function", object: "public.record_mail_state(text, timestamp with time zone)", since: "0137",
    reason: "the notice job's content-free state at each run (ADR-012 point 5)" },
  { kind: "function", object: "public.notice_people(timestamp with time zone)", since: "0137",
    reason: "the notice job's list of admitted people with their addresses, settings and kept counts" },
  { kind: "function", object: "public.record_notice_reach(uuid, integer, boolean, text, text, timestamp with time zone)", since: "0137",
    reason: "the notice job's record of one reached person and its attempt (sent_notices)" },
  { kind: "function", object: "public.record_mail_verification(text, integer, text, text, text, text, jsonb)", since: "0137",
    reason: "the operator's installer command notices verify only (installer/notices.mjs), after the provider accepted its test message" },
  { kind: "function", object: "public.mail_status()", since: "0137",
    reason: "the installer diagnostics' read of the mail verification time and the job's state, never a setting" },
  { kind: "table", object: "public.module_switches", since: "0143",
    reason: "the module switch's history (REQ-MOD-03, ADR-014 point 2); append-only, read only by module_status and written only by set_module_state" },
  { kind: "function", object: "public.module_status(text)", since: "0143",
    reason: "the one place that decides a module's state, with the time of its newest switch (DEC-248 clause 2; ADR-014 point 5), read by the notice job as the service role" },
  { kind: "function", object: "public.module_state(text)", since: "0143",
    reason: "module_status's state column, read by the pages and the guard as the service role" },
  { kind: "function", object: "public.set_module_state(text, text, uuid, uuid)", since: "0143",
    reason: "S switches a module on or off, called by the route as the service role (per-call check); a client call would choose its own actor" },
  { kind: "table", object: "public.module_record_kinds", since: "0144",
    reason: "the switchable modules' declared record kinds, equal to app/src/domain/modules.ts (DEC-248 clause 1); immutable, read only by the module guard" },
  { kind: "table", object: "public.module_core_writers", since: "0144",
    reason: "the declared core writers with their kinds, equal to modules.ts's coreWriters (ADR-014 point 4); immutable, read only by module_write_allowed" },
  { kind: "function", object: "public.module_write_allowed(text, regclass)", since: "0144",
    reason: "the one acceptance of a write to a module's record kinds (on, a declared function writer's transaction, or the owner's session); read by the module guard trigger" },
  { kind: "function", object: "public.device_token_valid(text)", since: "0144",
    reason: "the module guard's sign-in of a device route (a token hash names a device not revoked), called as the service role before the state is told" },
  { kind: "table", object: "public.module_events", since: "0145",
    reason: "the modules' stream of pointers (REQ-MOD-07, ADR-015 point 1); immutable, written only by publish_event and read only by read_module_events" },
  { kind: "function", object: "public.publish_event(text, text, uuid, uuid, text)", since: "0145",
    reason: "the stream's one writer, called only by the publishing trigger and set_module_state; not even the service role's, so the server writes no event of its own" },
  { kind: "function", object: "public.read_module_events(text, bigint, integer)", since: "0145",
    reason: "the stream's one reader under the declared readers (REQ-MOD-07); the service role's, called by no route; a client call would choose its own reader" },
  { kind: "function", object: "public.module_event_kinds()", since: "0145",
    reason: "the declaration's event kinds in the database, equal to modules.ts (DEC-248 clause 1); read by publish_event and the publishing trigger" },
  { kind: "function", object: "public.module_stream_readers()", since: "0145",
    reason: "the declaration's stream readers in the database, equal to modules.ts (none in the first release); read only by read_module_events" },
];
