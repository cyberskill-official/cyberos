-- CyberOS SDD — schema v0, part 144: the module guard in the database (T-MOD01-03; spec SPEC v0.18 §24 REQ-MOD-04, REQ-MOD-05,
-- REQ-MOD-09, AC-MOD-03, AC-MOD-04, AC-85; ADR-014 points 1, 4 and 6; plan §22 and §6 rows MOD-03, MOD-04 and 85; DEC-248).
--
-- module_record_kinds   the record kinds of the switchable modules as the declaration lists them (app/src/domain/modules.ts,
--                       recordKinds), one row per table with the module that owns it, tested equal to the file
--                       (tests/db/module_record_guard.test.ts); the core's kinds are every other table, which the same test and
--                       tests/modules_declaration.test.ts hold to the file. Rows only a migration writes: immutable (forbid_change,
--                       forbid_truncate), no privilege for any client or the service role; read by module_record_guard. It holds
--                       no core kind, so the recovery export, which copies it, names no table that no copy may hold (provider_keys,
--                       0118).
-- module_core_writers   the declared core writers (modules.ts, the core's coreWriters), each with its kind (ADR-014 points 1 and
--                       4; revision v0.26.1): what may write a module's record kinds while it is off. Tested equal to the file.
--                       Kind `function`: end_admission ends a person's admission, hand_over_org_admin is the owner's handover; each
--                       marks its own transaction with its name. Kind `owner session`: `restore` (installer/restore-export.mjs)
--                       and `upgrade` (the upgrade's migrations, pushed by installer/apply.mjs through the Supabase CLI), accepted
--                       by the session's role, never by a name. Same protection as module_record_kinds.
-- module_write_allowed  the one function that says whether a write of a module's record kinds is accepted now: the module is on
--                       (module_state, the one state function); or the transaction is marked `cyberos.core_write = <name>` with a
--                       name module_core_writers lists with kind `function`; or, while the table lists a writer of kind
--                       `owner session`, the session's role is a member of the role that owns the guarded table. The session's
--                       role is the `role` setting, which SET ROLE sets, or the login role (session_user) when none is set; a
--                       security-definer function changes neither, and PostgreSQL refuses SET ROLE inside one. PostgREST logs in
--                       as authenticator and sets the role service_role for each request, and the deployed application holds no
--                       owner credential, so no request takes the owner's role; a name alone, `restore` or `upgrade` included, is
--                       refused like any other. Every other case is refused. SDD-GOD-02 (migration 0149, T-GOD02) adds its one
--                       further case here and nowhere else: a GOD act that sets the switch aside is applying in the transaction
--                       (ADR-014 point 4, ADR-016).
-- module_record_guard   the trigger: BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE, FOR EACH STATEMENT, on every declared record
--                       kind of a switchable module (`<table>_module_guard`), so module_state is read once per statement. While
--                       the table's module is off and module_write_allowed refuses, it raises `ERR_UNPROCESSABLE:
--                       [module:<id>:off]` (code module_off; AC-85) and nothing is stored, so a request that passed the route's
--                       guard before S switched off stores nothing. A TRUNCATE is a write like any other: the owner's role
--                       passes (forbid_truncate still applies where 0064 and 0073 put it), any other role is refused. The guard
--                       keeps no exit of its own for the staging suite's reset, which runs as the owner's role and passes by the
--                       owner-session way (revision v0.26.1).
--                       The core's record kinds carry no such trigger (ADR-014 point 6). Before it reads the state it takes the
--                       switch's advisory lock `module:switch` shared, held to commit (review round 2, H1): set_module_state takes
--                       it exclusively, so a switch waits until every transaction that has written a switchable module's record
--                       kind has ended, and a write after the switch waits for its commit and reads its result. A writer that
--                       passed the guard therefore commits before the switch takes effect, or is refused after it; never both.
--                       Lock order, one order in every function (review round 3, M-A): the GOD record's lock first (ADR-016
--                       point 3, when SDD-GOD-02 lands; nothing here takes it), then `module:switch` (shared here and in
--                       set_profile_enabled, exclusive in set_module_state), then the stream's `module:events` (publish_event,
--                       0145) last. Any function that takes the GOD record's lock takes it before its first write of a
--                       switchable module's record kind, since this trigger takes the switch's lock at that write.
-- module_readable       the read side: a restrictive SELECT policy for `authenticated` on every declared record kind
--                       (`<table>_module_readable`) that hides every row while the table's module is off, so a member's own
--                       session (PostgREST under row-level security) reads nothing of an off module. module_state decides.
-- device_token_valid    whether a device bearer token's hash names a device not revoked: the device routes sign in with it
--                       before the module guard says a module is off (app/src/app/api/_lib.ts), so an unknown token learns nothing.
-- set_profile_enabled   redefined: disabling a profile ends SDD's queued requests only while SDD is on (expire_jobs writes
--                       inference_jobs, an SDD kind), so S disables and enables a profile whatever the switch says. It reads the
--                       state under the switch's shared lock, as the guard does.
-- is_member_here        redefined (review round 2, L2): false while SDD is off (module_readable), so no policy or storage rule
--                       that calls it as the session reads SDD's memberships then.
-- resume_view,          redefined (review round 2, L3): the core's screens (My work, the Organization screen) read the
-- org_admin_view        admission and the people through them; their project parts are SDD's records and are read only while
--                       SDD is on (module_state), an empty list otherwise. Otherwise each is its latest definition, unchanged.
--
-- The core writers. end_admission and hand_over_org_admin set `cyberos.core_write` to their own name with set_config(..., true):
-- the setting lasts until their transaction ends, and the route that calls them runs one function per transaction (PostgREST).
-- Both are granted to service_role only and set the flag themselves, after the maintenance guard; nothing a route can call takes a
-- flag as an argument, and the setting is not exposed through PostgREST, so no route sets it. The restore and the upgrade are the
-- operator's scripts, which log in with the database password the operator holds as the role that owns the tables and set no
-- other role, so module_write_allowed accepts their writes by the owner's role (revision v0.26.1). The restore loads every table in
-- one transaction with session_replication_role = replica, under which no ordinary trigger fires, this one included, and marks
-- that transaction `restore`, which changes nothing the trigger decides. The upgrade's apply step pushes the release's migrations
-- through the pinned Supabase CLI, which opens its own transactions, so it sets no mark: its session's role is what is accepted.
-- The owner's other sessions (the provider's SQL editor, psql), a superuser's, and any job the owner schedules in the database pass
-- the same way; each can disable any trigger already (plan section 22, residual risks). hand_over_org_admin writes
-- no SDD record kind today (move_org_admin writes org_admins, installation_decisions and installation_settings, all the core's):
-- its flag is the approved text's (ADR-014 point 4) and changes nothing it does now. Both functions are otherwise their latest
-- definitions (end_admission of 0116, hand_over_org_admin of 0110 with the lock 0135 added): same signatures, grants, checks,
-- order and answers.

create table module_record_kinds (
  record_kind text primary key,
  module      text not null check (module in ('sdd', 'evolve'))   -- the switchable ids (0143's module_switches_module_check)
);
alter table module_record_kinds enable row level security;
revoke all on module_record_kinds from public, anon, authenticated, service_role;

create table module_core_writers (
  name text primary key,
  does text not null,
  kind text not null check (kind in ('function', 'owner session'))   -- how module_write_allowed accepts it (revision v0.26.1)
);
alter table module_core_writers enable row level security;
revoke all on module_core_writers from public, anon, authenticated, service_role;

insert into module_record_kinds (record_kind, module) values
  ('projects', 'sdd'), ('project_settings', 'sdd'), ('memberships', 'sdd'), ('approver_assignments', 'sdd'),
  ('evidence_reviewer_designations', 'sdd'), ('separation_settings', 'sdd'), ('drafts', 'sdd'), ('draft_versions', 'sdd'),
  ('conversations', 'sdd'), ('questions', 'sdd'), ('answers', 'sdd'), ('assumptions', 'sdd'), ('proposals', 'sdd'),
  ('context_selections', 'sdd'), ('packages', 'sdd'), ('package_revisions', 'sdd'), ('contributions', 'sdd'), ('reviews', 'sdd'),
  ('review_finding_resolutions', 'sdd'), ('independent_reviews', 'sdd'), ('overrides', 'sdd'), ('decisions', 'sdd'),
  ('authorizations', 'sdd'), ('handoffs', 'sdd'), ('projections', 'sdd'), ('generation_contracts', 'sdd'),
  ('run_manifests', 'sdd'), ('submission_runs', 'sdd'), ('submissions', 'sdd'), ('submission_declarations', 'sdd'),
  ('submission_reviews', 'sdd'), ('evidence_items', 'sdd'), ('assessments', 'sdd'), ('findings', 'sdd'),
  ('finding_resolutions', 'sdd'), ('proofs', 'sdd'), ('deliveries', 'sdd'), ('progress_reports', 'sdd'), ('lessons', 'sdd'),
  ('capability_reconciliations', 'sdd'), ('coverage_units', 'sdd'), ('releases', 'sdd'), ('release_items', 'sdd'),
  ('adapter_configs', 'sdd'), ('adapter_migrations', 'sdd'), ('exports', 'sdd'), ('journal', 'sdd'), ('bootstrap_loads', 'sdd'),
  ('bootstrap_provenance', 'sdd'), ('recovery_claims', 'sdd'), ('recovery_imports', 'sdd'), ('object_uploads', 'sdd'),
  ('object_bindings', 'sdd'), ('object_access_log', 'sdd'), ('devices', 'sdd'), ('device_attestations', 'sdd'),
  ('pairing_codes', 'sdd'), ('pairing_failures', 'sdd'), ('project_profiles', 'sdd'), ('inference_jobs', 'sdd'),
  ('allowance_reservations', 'sdd'), ('sent_notices', 'sdd'), ('notice_observations', 'sdd'), ('person_notice_settings', 'sdd');

insert into module_core_writers (name, does, kind) values
  ('end_admission', 'ending a person''s admission', 'function'),
  ('hand_over_org_admin', 'the organization owner''s handover', 'function'),
  ('restore', 'the restore of a backup', 'owner session'),
  ('upgrade', 'the upgrade''s migrations', 'owner session');

-- written only by migrations: no row changes or goes, whatever the role (as the other immutable tables, 0064)
create trigger module_record_kinds_immutable before update or delete on module_record_kinds for each row execute function forbid_change();
create trigger module_record_kinds_no_truncate before truncate on module_record_kinds for each statement execute function forbid_truncate();
create trigger module_core_writers_immutable before update or delete on module_core_writers for each row execute function forbid_change();
create trigger module_core_writers_no_truncate before truncate on module_core_writers for each statement execute function forbid_truncate();

create or replace function module_write_allowed(p_module text, p_table regclass) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  v_writer text := nullif(current_setting('cyberos.core_write', true), '');
  -- the session's role: the `role` setting SET ROLE sets ('none' when none is), else the login role; a security-definer function
  -- changes neither (revision v0.26.1)
  v_role name := coalesce(nullif(current_setting('role'), 'none'), session_user)::name;
begin
  if module_state(p_module) = 'on' then return true; end if;
  -- a transaction a declared function writer marked (ADR-014 point 4); any other name, an owner session's included, is refused
  if v_writer is not null and exists (select 1 from module_core_writers where name = v_writer and kind = 'function') then return true; end if;
  -- an owner-session writer (the restore, the upgrade): the session's role is a member of the role that owns the guarded table;
  -- the branch applies only while the declaration lists such a writer (DEC-248 clause 1)
  if exists (select 1 from module_core_writers where kind = 'owner session')
     and pg_has_role(v_role, (select relowner from pg_class where oid = p_table), 'MEMBER') then return true; end if;
  -- SDD-GOD-02 (migration 0149) adds here: a GOD act that sets the switch aside is applying in this transaction (ADR-016)
  return false;
end $$;
revoke execute on function module_write_allowed(text, regclass) from public, anon, authenticated;
grant execute on function module_write_allowed(text, regclass) to service_role;

create or replace function module_record_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_module text;
begin
  select module into v_module from module_record_kinds where record_kind = tg_table_name;
  if v_module is null then
    raise exception 'module_record_guard: % is not a declared record kind of a switchable module', tg_table_name;
  end if;
  -- TRUNCATE (review round 1, L2) is decided as any write: the owner's role passes by the owner-session way, the staging reset
  -- included, which runs as that role; no setting lets another role past (revision v0.26.1)
  -- the switch's lock, shared, before the state is read and held to commit (review round 2, H1): set_module_state takes it
  -- exclusively, so a switch waits for every transaction that wrote a record kind of a switchable module, and a writer that comes
  -- after it waits for the switch's commit and reads its result. Lock order (review round 3, M-A): the GOD record's lock first
  -- (ADR-016, when SDD-GOD-02 lands; a function that takes it does so before its first write of a switchable module's record
  -- kind, so before this), then this one, then the stream's `module:events` (publish_event, 0145) last
  perform pg_advisory_xact_lock_shared(hashtextextended('module:switch', 0));
  if not module_write_allowed(v_module, tg_relid) then
    raise exception 'ERR_UNPROCESSABLE: [module:%:off] this module is off on this installation; the organization owner switches it on, on the Organization screen''s Modules tab', v_module
      using errcode = 'P0001';
  end if;
  return null;
end $$;
revoke execute on function module_record_guard() from public, anon, authenticated;
grant execute on function module_record_guard() to service_role;

-- the read side (review round 1, H2): a member's own session reads some record kinds under row-level security (the drafts and
-- discovery screens, the drafts route); while the module is off, a restrictive policy hides every row of its kinds from that
-- session, so nothing of an off module is read past the route and screen guards
create or replace function module_readable(p_module text) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  return module_state(p_module) = 'on';
end $$;
revoke execute on function module_readable(text) from public, anon;
grant execute on function module_readable(text) to authenticated, service_role;

-- is_member_here (0047): the membership helper every member-read policy and the attachments' storage policy call as the session;
-- it answers false while SDD is off (review round 2, L2), so a session learns nothing of SDD's memberships through it either.
-- Otherwise unchanged: answers only for auth.uid(), granted to authenticated as before
create or replace function is_member_here(p_project uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select module_readable('sdd') and is_current_member(p_project, auth.uid());
$$;

do $$
declare t record;
begin
  for t in select record_kind, module from module_record_kinds order by record_kind loop
    execute format('create trigger %I before insert or update or delete or truncate on %I for each statement execute function module_record_guard()',
                   t.record_kind || '_module_guard', t.record_kind);
    execute format('create policy %I on %I as restrictive for select to authenticated using ((select module_readable(%L)))',
                   t.record_kind || '_module_readable', t.record_kind, t.module);
  end loop;
end $$;

-- the device routes' sign-in before the module guard answers (review round 1, M1): whether a bearer token's hash names a device
-- that is not revoked, read only; the routes' own functions answer an unknown token as before (`unknown or revoked device`)
create or replace function device_token_valid(p_token_hash text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from devices where token_hash = p_token_hash and revoked_at is null);
$$;
revoke execute on function device_token_valid(text) from public, anon, authenticated;
grant execute on function device_token_valid(text) to service_role;

-- set_profile_enabled (0140): disabling a profile ends its queued requests (expire_jobs, 0105), which writes inference_jobs, an
-- SDD record kind; with SDD off there are no SDD requests to end and the write would be refused, so S could not disable a
-- profile. It runs expire_jobs only while SDD is on (review round 1, H1); set_profile_enabled is not a declared core writer
-- (REQ-MOD-09 names four). Otherwise unchanged.
create or replace function set_profile_enabled(p_profile uuid, p_enabled boolean, p_conditions_sha256 text, p_actor uuid, p_request_id uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_prev boolean; v_text text := profile_conditions(); v_sha text := encode(sha256(convert_to(profile_conditions(), 'UTF8')), 'hex');
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_profile_enabled', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN: only the organization owner enables or disables a profile (REQ-AI-01)' using errcode = 'P0001'; end if;
  if p_enabled is null then raise exception 'ERR_UNPROCESSABLE: enabled must be true or false' using errcode = 'P0001'; end if;
  select enabled into v_prev from profiles where id = p_profile for update;
  if not found then raise exception 'ERR_NOT_FOUND: no such profile' using errcode = 'P0001'; end if;
  if p_enabled and exists (select 1 from profiles where id = p_profile and evaluation_sha256 is null) then
    raise exception 'ERR_UNPROCESSABLE: this profile has no evaluation record; add it to the catalog with its evaluation (REQ-AI-03, AC-06)' using errcode = 'P0001';
  end if;
  if p_enabled and p_conditions_sha256 is distinct from v_sha then
    raise exception 'ERR_UNPROCESSABLE: confirm the D-022 conditions as currently shown (no provider training, retention of 30 days or less) to enable a profile; reload the page if they changed' using errcode = 'P0001';
  end if;
  if v_prev = p_enabled then
    v_resp := jsonb_build_object('status', 'unchanged', 'profile_id', p_profile, 'enabled', p_enabled);
  else
    perform set_config('sdd.profile_enable', 'on', true);   -- profile_enable_guard lets this update through
    update profiles set enabled = p_enabled where id = p_profile;
    perform set_config('sdd.profile_enable', '', true);
    -- REQ-AI-13: its queued requests end refused now (0105); SDD's requests, so only while SDD is on (0144). The state is read
    -- under the switch's shared lock (review round 2, H1), as the record-kind guard reads it, so a switch cannot land between
    -- this read and expire_jobs's write
    if not p_enabled then
      perform pg_advisory_xact_lock_shared(hashtextextended('module:switch', 0));
      if module_state('sdd') = 'on' then perform expire_jobs(); end if;
    end if;
    insert into profile_enablements (profile_id, enabled, conditions, conditions_sha256, actor_id, request_id)
      values (p_profile, p_enabled, case when p_enabled then v_text end,
              case when p_enabled then v_sha end, p_actor, p_request_id);
    v_resp := jsonb_build_object('status', case when p_enabled then 'enabled' else 'disabled' end, 'profile_id', p_profile, 'enabled', p_enabled,
                                 'conditions_sha256', case when p_enabled then v_sha end);
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'set_profile_enabled', p_actor, v_resp);
  return v_resp;
end $$;

-- end_admission (0116): the core writer's flag after the maintenance guard; otherwise unchanged
create or replace function end_admission(p_user uuid, p_reason text, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_email text; v_admitted timestamptz; v_refusal text; v_decision uuid;
        v_members integer; v_god integer; v_devices integer; v_jobs integer; v_keys integer;
begin
  perform maintenance_guard();
  perform set_config('cyberos.core_write', 'end_admission', true);   -- a declared core writer (0144, ADR-014 point 4)
  v_resp := replay(p_request_id, 'end_admission', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_org_admin(p_actor) then return jsonb_build_object('status', 'refused', 'reason', 'not-owner'); end if;
  if p_reason is null or btrim(p_reason) = '' or length(p_reason) > 1000 then
    raise exception 'ERR_UNPROCESSABLE: give the reason for ending this admission (1 to 1000 characters)' using errcode = 'P0001';
  end if;
  perform 1 from org_admins where effective_to is null for update;   -- serializes with the owner moves (0110)
  select email, admitted_at into v_email, v_admitted from users where id = p_user for update;
  if not found then raise exception 'ERR_NOT_FOUND: no such person' using errcode = 'P0001'; end if;
  v_refusal := case
    when v_admitted is null then 'not-admitted'
    when is_org_admin(p_user) then 'owner'
    when exists (select 1 from approver_assignments a where a.user_id = p_user and a.effective_to is null and is_current_member(a.project_id, p_user)) then 'approver'
    when exists (select 1 from evidence_reviewer_designations e where e.user_id = p_user and e.effective_to is null) then 'evidence-reviewer'
    when is_current_god(p_user) and not exists (select 1 from god_holders g where g.effective_to is null and g.user_id <> p_user) then 'only-god-holder'
  end;
  if v_refusal is not null then return jsonb_build_object('status', 'refused', 'reason', v_refusal); end if;

  insert into installation_decisions (method, actor_id, email, request_id, reason, subject_user)
    values ('admission-ended', p_actor, v_email, p_request_id, btrim(p_reason), p_user) returning id into v_decision;
  update users set admitted_at = null, admitted_by = null where id = p_user;
  update memberships set effective_to = now() where user_id = p_user and effective_to is null;
  get diagnostics v_members = row_count;
  update god_holders set effective_to = now(), revoked_by = p_actor where user_id = p_user and effective_to is null;
  get diagnostics v_god = row_count;
  update devices set revoked_at = now() where user_id = p_user and revoked_at is null;
  get diagnostics v_devices = row_count;
  perform 1 from inference_jobs where created_by = p_user and status in ('queued', 'claimed') order by id for update;   -- job rows first, as cloud_fail
  update allowance_reservations r set status = 'settled'   -- DEC-323: the server's sends in flight may be at the provider
    from inference_jobs j where r.job_id = j.id and j.created_by = p_user and j.status = 'claimed' and j.device_id is null
     and r.status = 'reserved' and r.amount_usd > 0;
  update inference_jobs set status = 'refused', refusal_reason = 'requester_not_member', expires_at = null, lease_until = null, claim_id = null, completed_at = now()
   where created_by = p_user and status in ('queued', 'claimed');
  get diagnostics v_jobs = row_count;
  update allowance_reservations r set status = 'released', amount_usd = 0
    from inference_jobs j where r.job_id = j.id and j.created_by = p_user and j.status = 'refused' and r.status = 'reserved';
  v_keys := drop_provider_keys(array(select id from provider_keys where owner_kind = 'member' and owner_user = p_user order by id for update),
                               'admission_ended', p_actor, p_request_id);
  v_resp := jsonb_build_object('status', 'ended', 'user_id', p_user, 'decision_id', v_decision, 'memberships_ended', v_members, 'god_revoked', v_god > 0,
                               'devices_revoked', v_devices, 'requests_ended', v_jobs, 'keys_removed', v_keys);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'end_admission', p_actor, v_resp);
  return v_resp;
end $$;

-- hand_over_org_admin (0110, 0135): the core writer's flag after the maintenance guard; otherwise unchanged
create or replace function hand_over_org_admin(p_to uuid, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb;
begin
  perform maintenance_guard();
  perform set_config('cyberos.core_write', 'hand_over_org_admin', true);   -- a declared core writer (0144, ADR-014 point 4)
  -- the owner lock before any state is read: of two handovers by the same S at once, the second waits here, then finds it is no
  -- longer S and is refused
  lock table installation_settings in exclusive mode;
  v_resp := replay(p_request_id, 'hand_over_org_admin', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then return jsonb_build_object('status', 'refused', 'reason', 'not-owner'); end if;
  if p_to = p_actor then return jsonb_build_object('status', 'refused', 'reason', 'self'); end if;
  perform 1 from org_admins where effective_to is null for update;           -- end_admission's first lock: waits for an end in flight (0135)
  if not is_admitted(p_to) then return jsonb_build_object('status', 'refused', 'reason', 'not-admitted'); end if;
  v_resp := move_org_admin(p_to, 'handover', p_actor, p_request_id);
  if v_resp->>'status' <> 'moved' then return v_resp; end if;
  return log_and_return(p_request_id, 'hand_over_org_admin', p_actor, v_resp);
end $$;

-- resume_view (0136): the projects part only while SDD is on (review round 2, L3); otherwise unchanged
CREATE OR REPLACE FUNCTION public.resume_view(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_projects jsonb; v_admission jsonb;
begin
  -- the person's projects are SDD's records: read only while SDD is on (0144, review round 2, L3); the admission part is the core's
  if module_state('sdd') = 'on' then
  select coalesce(jsonb_agg(item order by name), '[]'::jsonb) into v_projects from (
    select p.name, jsonb_build_object(
      'project_id', p.id,
      'name', p.name,
      'is_approver', is_current_approver(p.id, p_actor),
      -- 0136 (REQ-DAY-01, T-DAY01-01): the person's roles, who holds the other roles (by name), and the case of the current members
      'is_evidence_reviewer', is_current_evidence_reviewer(p.id, p_actor),
      'approver', (select coalesce(nullif(u.display_name, ''), u.email) from approver_assignments aa join users u on u.id = aa.user_id
                    where aa.project_id = p.id and aa.effective_to is null and is_current_member(p.id, aa.user_id) order by aa.user_id limit 1),
      'evidence_reviewer', (select coalesce(nullif(u.display_name, ''), u.email) from evidence_reviewer_designations e join users u on u.id = e.user_id
                    where e.project_id = p.id and e.effective_to is null and is_current_evidence_reviewer(p.id, e.user_id) order by e.user_id limit 1),
      'project_team_case', project_team_case(p.id)->>'case',
      'waiting', coalesce((select jsonb_agg(w order by w->>'at' desc nulls last) from (
        -- approver: ready revisions without a Gate 1 decision; one with an unresolved blocking finding is blocked, not ready (0084, AC-47)
        select case when ub.n > 0
                 then jsonb_build_object('kind', 'blocked', 'label', 'Blocked — ' || ub.n || ' unresolved blocking finding' || case when ub.n = 1 then '' else 's' end
                        || ' (the raiser or you resolve each): ' || pk.title || ' — revision #' || r.rev,
                        'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.ready_at,
                        'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title,
                        'detail', ub.n || ' unresolved blocking finding' || case when ub.n = 1 then '' else 's' end || '; the raiser or you resolve each')
                 else jsonb_build_object('kind', 'decide', 'label', 'Ready for your Gate 1 decision: ' || pk.title || ' — revision #' || r.rev,
                        'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.ready_at,
                        'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title, 'detail', null,
                        'team_case', team_case(pk.id)->>'case') end as w   -- 0127 (REQ-TEAM-06): the case Gate 1 will apply
          from package_revisions r join packages pk on pk.id = r.package_id
          cross join lateral (select unresolved_blocking_findings(r.id, r.content_sha256) as n) ub
         where r.project_id = p.id and r.status = 'ready' and is_current_approver(p.id, p_actor) and not revision_out_of_date(r.id)
           and not exists (select 1 from decisions d where d.revision_id = r.id and d.gate = 1)
        union all
        -- approver: reviews recorded on those revisions
        select jsonb_build_object('kind', 'review_recorded', 'label', 'Review recorded by ' || u.email || ' on ' || pk.title || ' — revision #' || r.rev
               || ' (blocking findings: ' || rv.blocking_count || ')',
               'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', rv.created_at,
               'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title, 'detail', 'by ' || u.email || ', blocking findings: ' || rv.blocking_count)
          from reviews rv join package_revisions r on r.id = rv.revision_id join packages pk on pk.id = r.package_id join users u on u.id = rv.reviewer_id
         where r.project_id = p.id and r.status = 'ready' and is_current_approver(p.id, p_actor) and not revision_out_of_date(r.id)
           and not exists (select 1 from decisions d where d.revision_id = r.id and d.gate = 1)
        union all
        -- approver: paused packages
        select jsonb_build_object('kind', 'paused', 'label', 'Paused: ' || pk.title, 'href', '/projects/' || p.id || '/packages/' || pk.id,
               'at', (select max(a.created_at) from authorizations a where a.package_id = pk.id), 'subject', pk.title, 'package', pk.title, 'detail', null)
          from packages pk
         where pk.project_id = p.id and is_current_approver(p.id, p_actor) and current_authorization(pk.id) = 'paused'
        union all
        -- reviewer: ready revisions the current approver contributed to, with no review yet (C-11)
        select jsonb_build_object('kind', 'review_needed', 'label', 'Review needed (approver contributed): ' || pk.title || ' — revision #' || r.rev,
               'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.ready_at,
               'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title, 'detail', 'the project approver contributed to it')
          from package_revisions r join packages pk on pk.id = r.package_id
         where r.project_id = p.id and r.status = 'ready' and not is_current_approver(p.id, p_actor) and not revision_out_of_date(r.id)   -- 0109
           and exists (select 1 from contributions c join approver_assignments aa on aa.user_id = c.human_id and aa.project_id = p.id and aa.effective_to is null
                        where c.revision_id = r.id)
           and not exists (select 1 from reviews rv where rv.revision_id = r.id)
        union all
        -- approver: latest submissions ready for a Gate 2 decision (current revision, no acceptance blocker, review present if required)
        select jsonb_build_object('kind', 'accept', 'label', 'Ready for your Gate 2 decision: ' || dl.title || ' — version ' || s.version,
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', s.created_at,
               'subject', dl.title || ' — version ' || s.version, 'package', pk.title, 'detail', null,
               'team_case', tc.c)   -- 0127 (REQ-TEAM-06): the case Gate 2 will apply
          from submissions s join deliveries dl on dl.id = s.delivery_id join packages pk on pk.id = s.package_id
          cross join lateral (select team_case(s.package_id)->>'case' as c) tc
         where s.project_id = p.id and is_current_approver(p.id, p_actor)
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
           and jsonb_array_length(acceptance_blockers(s.id)) = 0
           -- 0127 (REQ-TEAM-03): one person, the independent review of the exact version in place of the own-work review (0109)
           and case when tc.c = 'one' then independent_review_ok('delivery', s.id, s.content_sha256) is not null
                    else (not approver_contributed_to(s.id) or own_review_present(s.id)) end
        union all
        -- reviewer: latest submissions the approver contributed to, with no review yet (C-11 at Gate 2)
        select jsonb_build_object('kind', 'delivery_review_needed', 'label', 'Delivery review needed (approver contributed): ' || dl.title || ' — version ' || s.version,
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', s.created_at,
               'subject', dl.title || ' — version ' || s.version, 'package', pk.title, 'detail', 'the project approver contributed to it')
          from submissions s join deliveries dl on dl.id = s.delivery_id join packages pk on pk.id = s.package_id
         where s.project_id = p.id and not is_current_approver(p.id, p_actor)
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
           and approver_contributed_to(s.id)
           and not own_review_present(s.id)   -- 0109
        union all
        -- evidence reviewer: latest undecided submissions this actor may assess with a criterion not yet assessed (0084, AC-47)
        select jsonb_build_object('kind', 'assess', 'label', 'Awaiting your assessment (' || ua.n || ' of ' || cardinality(revision_criteria(s.revision_id))
               || ' criteria not assessed): ' || dl.title || ' — version ' || s.version,
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', s.created_at,
               'subject', dl.title || ' — version ' || s.version, 'package', pk.title,
               'detail', ua.n || ' of ' || cardinality(revision_criteria(s.revision_id)) || ' criteria not assessed')
          from submissions s join deliveries dl on dl.id = s.delivery_id join packages pk on pk.id = s.package_id
          cross join lateral (select count(*)::integer as n from unnest(revision_criteria(s.revision_id)) c
                               where not exists (select 1 from assessments a where a.submission_id = s.id and a.criterion_id = c)) ua
         -- 0126 (REQ-J01-05, REQ-TEAM-04): on a one-person package the approver records them; assessment_refusal applies the case
         where s.project_id = p.id and (is_current_evidence_reviewer(p.id, p_actor) or team_case(s.package_id)->>'case' = 'one')
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
           and assessment_refusal(s.id, p_actor) is null and ua.n > 0
        union all
        -- evidence reviewer: runs the latest version of a delivery names while that version has no Gate 2 decision and no proof that
        -- counts (0141), offered as proof_offered says; the item opens that delivery page (0107, REQ-J05-08, AC-61)
        select jsonb_build_object('kind', 'proof', 'label', 'Run awaiting a proof: ' || rm.kind || ' run ' || left(rm.id::text, 8)
               || coalesce(' for ' || rm.output_commit, '') || ' — ' || nd.title || ' — version ' || nd.version,
               'href', '/projects/' || p.id || '/packages/' || nd.package_id || '/deliveries/' || nd.delivery_id, 'at', rm.created_at,
               'subject', nd.title || ' — version ' || nd.version, 'package', (select x.title from packages x where x.id = nd.package_id),
               'detail', rm.kind || ' run ' || left(rm.id::text, 8) || coalesce(' for ' || rm.output_commit, ''))
          from run_manifests rm
          cross join lateral (select s.id as submission_id, s.package_id, s.delivery_id, s.version, dl.title
                                from submission_runs sr join submissions s on s.id = sr.submission_id join deliveries dl on dl.id = s.delivery_id
                               where sr.run_manifest_id = rm.id
                                 and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
                                 and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
                                 -- review round 4 H-1: the newest such version for which proof_offered offers the proof, so a run named
                                 -- by two deliveries still yields the item of the one that awaits it
                                 and proof_offered(rm.id, s.id, p_actor)
                               order by s.created_at desc limit 1) nd
         -- 0126 (REQ-J01-05, REQ-TEAM-04), 0130 (state audit M-1): who may prove is record_proof's rule (proof_write_rule), which
         -- proof_offered asks; the proof awaited, in every case, is the one counted_proof counts (0141)
         where rm.project_id = p.id
           -- 0141 (T-TEAM01-12, DEC-335 answer 12): offered while that version has no proof that counts, by proof_offered (in nd), the
           -- function delivery_view's can_prove calls
        union all
        -- submitter: the latest assessment of each criterion on the latest undecided version of their deliveries (0084, AC-47)
        select jsonb_build_object('kind', 'assessment', 'label', 'Assessment on ' || dl.title || ' — version ' || s.version || ', ' || a.criterion_id || ': '
               || replace(a.verdict, '_', ' ') || ' — ' || left(a.rationale, 120),
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', a.created_at,
               'subject', dl.title || ' — version ' || s.version, 'package', pk.title,
               'detail', a.criterion_id || ': ' || replace(a.verdict, '_', ' ') || ' — ' || left(a.rationale, 120))
          from submissions s join deliveries dl on dl.id = s.delivery_id join packages pk on pk.id = s.package_id
          join lateral (select distinct on (x.criterion_id) x.* from assessments x where x.submission_id = s.id order by x.criterion_id, x.version desc) a on true
         where s.project_id = p.id and s.submitter_id = p_actor
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
        union all
        -- submitter: findings on the latest undecided version of their deliveries, with their status (0084, AC-47)
        select jsonb_build_object('kind', 'finding', 'label', 'Finding F-' || f.seq || ' (' || replace(f.severity, '_', '-') || ', ' || finding_status(f.id) || ') on '
               || dl.title || ' — version ' || s.version || ': ' || left(f.text, 120),
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', f.created_at,
               'subject', dl.title || ' — version ' || s.version, 'package', pk.title,
               'detail', 'F-' || f.seq || ', ' || replace(f.severity, '_', '-') || ', ' || finding_status(f.id) || ': ' || left(f.text, 120))
          from submissions s join deliveries dl on dl.id = s.delivery_id join packages pk on pk.id = s.package_id join findings f on f.submission_id = s.id
         where s.project_id = p.id and s.submitter_id = p_actor
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
        union all
        -- member: the current open question of each open conversation they started
        select jsonb_build_object('kind', 'question', 'label', 'Open question: ' || left(q.text, 120),
               'href', '/projects/' || p.id || '/discovery/' || cv.id, 'at', q.created_at,
               'subject', (select d.title from drafts d where d.id = cv.draft_id), 'package', null, 'detail', left(q.text, 120))
          from conversations cv
          join lateral (select * from questions q where q.conversation_id = cv.id and q.status = 'open' order by q.seq limit 1) q on true
         where cv.project_id = p.id and cv.status = 'open' and cv.created_by = p_actor
        union all
        -- member: conflict versions they authored that no later save of theirs on that draft has reconciled
        select jsonb_build_object('kind', 'conflict', 'label', 'Save conflict to reconcile: ' || d.title,
               'href', '/projects/' || p.id || '/drafts/' || d.id, 'at', dv.created_at, 'subject', d.title, 'package', null, 'detail', null)
          from draft_versions dv join drafts d on d.id = dv.draft_id
         where dv.project_id = p.id and dv.kind = 'conflict' and dv.created_by = p_actor
           and not exists (select 1 from draft_versions a where a.draft_id = dv.draft_id and a.kind = 'accepted'
                            and a.created_by = p_actor and a.created_at > dv.created_at)
        union all
        -- member: proposals not yet applied (theirs, or in conversations they started)
        select jsonb_build_object('kind', 'proposal', 'label', 'Proposal not applied (' || pr.status || ')',
               'href', '/projects/' || p.id || '/discovery/' || pr.conversation_id, 'at', pr.created_at,
               'subject', (select d.title from drafts d where d.id = cv.draft_id), 'package', null, 'detail', pr.status)
          from proposals pr join conversations cv on cv.id = pr.conversation_id
         where pr.project_id = p.id and pr.status in ('proposed', 'conflicted')
           and (pr.created_by = p_actor or cv.created_by = p_actor)
        union all
        -- member: readiness blockers on draft revisions they created or contributed to
        select jsonb_build_object('kind', 'blockers', 'label', 'Readiness blockers (' || jsonb_array_length(readiness_blockers(r.content, r.id)) || '): '
               || pk.title || ' — revision #' || r.rev,
               'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.created_at,
               'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title,
               'detail', jsonb_array_length(readiness_blockers(r.content, r.id)) || ' readiness blocker' || case when jsonb_array_length(readiness_blockers(r.content, r.id)) = 1 then '' else 's' end)
          from package_revisions r join packages pk on pk.id = r.package_id
         where r.project_id = p.id and r.status = 'draft' and not revision_out_of_date(r.id)   -- 0109
           and (r.created_by = p_actor or exists (select 1 from contributions c where c.revision_id = r.id and c.human_id = p_actor))
           and jsonb_array_length(readiness_blockers(r.content, r.id)) > 0
      ) items), '[]'::jsonb),
      -- member (REQ-J01-06, 0112): each package whose external work is allowed and whose current approved revision has no delivery yet,
      -- as work to hand off or deliver; a separate list, so the items above are as they were
      'in_progress', coalesce((select jsonb_agg(jsonb_build_object('kind', 'deliver', 'label', 'Approved, no delivery yet: ' || pk.title || ' — revision #' || r.rev,
               'href', '/projects/' || p.id || '/packages/' || pk.id,
               'at', (select max(d.decided_at) from decisions d where d.revision_id = r.id and d.gate = 1),
               'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title, 'detail', null,
               -- 0136 (REQ-DAY-03, T-DAY01-01): the latest handoff export and progress report of the package, or null
               'handoff', (select jsonb_build_object('at', h.created_at, 'by', (select email from users where id = h.created_by))
                             from handoffs h where h.package_id = pk.id order by h.created_at desc, h.id desc limit 1),
               'progress', (select jsonb_build_object('status', pr.status, 'at', pr.created_at, 'by', (select email from users where id = pr.created_by))
                             from progress_reports pr where pr.package_id = pk.id order by pr.created_at desc, pr.id desc limit 1)) order by pk.title)
          from packages pk join package_revisions r on r.id = pk.current_approved_revision
         where pk.project_id = p.id and current_authorization(pk.id) = 'active'
           and not exists (select 1 from submissions s where s.package_id = pk.id and s.revision_id = pk.current_approved_revision)), '[]'::jsonb),
      -- each last action links to the record it acted on (0084, REQ-J01-05)
      'recent', coalesce((select jsonb_agg(jsonb_build_object('operation', l.operation, 'at', l.created_at, 'href', record_href(p.id, l.response)) order by l.created_at desc)
                 from (select operation, created_at, response from request_log
                        where actor_id = p_actor and project_id = p.id order by created_at desc limit 5) l), '[]'::jsonb)
    ) as item
    from projects p
    where is_current_member(p.id, p_actor)
  ) s;
  else
    v_projects := '[]'::jsonb;
  end if;

  -- S (organization admin): signed-in users not yet admitted. Administration data only — no project content (§3).
  if is_org_admin(p_actor) then
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'admission', 'label', 'Signed in, not yet admitted: ' || email, 'at', created_at,
                    'subject', email, 'package', null, 'detail', null)
                    order by created_at), '[]'::jsonb)
      into v_admission from users where admitted_at is null;
  else
    v_admission := '[]'::jsonb;
  end if;

  return jsonb_build_object('projects', v_projects, 'admission', v_admission);
end $function$;

-- org_admin_view (0129): the projects part only while SDD is on (review round 2, L3); otherwise unchanged
CREATE OR REPLACE FUNCTION public.org_admin_view(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'pending', coalesce((select jsonb_agg(jsonb_build_object('user_id', u.id, 'email', u.email, 'created_at', u.created_at) order by u.created_at, u.email)
                         from users u where u.admitted_at is null), '[]'::jsonb),
    'users', coalesce((select jsonb_agg(jsonb_build_object('user_id', u.id, 'email', u.email, 'admitted_at', u.admitted_at,
                         'is_god', is_current_god(u.id), 'is_org_admin', is_org_admin(u.id)) order by u.email)
                       from users u where u.admitted_at is not null), '[]'::jsonb),
    -- the projects are SDD's records: read only while SDD is on (0144, review round 2, L3); pending and users are the core's
    'projects', case when module_state('sdd') = 'on' then coalesce((select jsonb_agg(jsonb_build_object('project_id', p.id, 'name', p.name,
                         'approver', (select jsonb_build_object('user_id', a.user_id, 'email', u.email) from approver_assignments a join users u on u.id = a.user_id
                                       where a.project_id = p.id and a.effective_to is null limit 1),
                         'evidence_reviewer', current_evidence_reviewer(p.id),
                         'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email) order by u.email)
                                     from memberships m join users u on u.id = m.user_id where m.project_id = p.id and m.effective_to is null), '[]'::jsonb),
                         -- 0129 (REQ-TEAM-09): the current members' case and each higher-case package by identifier and reason, never its title
                         'team', (select jsonb_build_object('counted', jsonb_array_length(c->'counted'), 'case', c->>'case',
                                    'full_separation_required', c->'full_separation_required',
                                    'packages', coalesce((select jsonb_agg(e.h - 'title' order by e.n) from jsonb_array_elements(team_higher_packages(p.id)) with ordinality e(h, n)), '[]'::jsonb))
                                  from project_team_case(p.id) c))
                         order by p.created_at, p.id) from projects p), '[]'::jsonb) else '[]'::jsonb end);
end $function$;
