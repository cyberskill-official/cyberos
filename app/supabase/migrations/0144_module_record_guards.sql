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
-- module_core_writers   the declared core writers (modules.ts, the core's coreWriters): the names a transaction may be marked with,
--                       so that a module's record kinds are written while it is off (ADR-014 point 4). Tested equal to the file.
--                       end_admission ends a person's admission, hand_over_org_admin is the owner's handover, and `restore` is the
--                       restore path (installer/restore-export.mjs, which marks its own load transaction; see below). Same
--                       protection as module_record_kinds.
-- module_write_allowed  the one function that says whether a write of a module's record kinds is accepted now: the module is on
--                       (module_state, the one state function), or the transaction is marked `cyberos.core_write = <name>` with a
--                       name module_core_writers lists. Any other name, or none, is refused. SDD-GOD-02 (migration 0149, T-GOD02)
--                       adds its one further case here and nowhere else: a GOD act that sets the switch aside is applying in the
--                       transaction (ADR-014 point 4, ADR-016).
-- module_record_guard   the trigger: BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE, FOR EACH STATEMENT, on every declared record
--                       kind of a switchable module (`<table>_module_guard`), so module_state is read once per statement. While
--                       the table's module is off and module_write_allowed refuses, it raises `ERR_UNPROCESSABLE:
--                       [module:<id>:off]` (code module_off; AC-85) and nothing is stored, so a request that passed the route's
--                       guard before S switched off stores nothing. A TRUNCATE passes in the staging reset only (as forbid_truncate).
--                       The core's record kinds carry no such trigger (ADR-014 point 6). Before it reads the state it takes the
--                       switch's advisory lock `module:switch` shared, held to commit (review round 2, H1): set_module_state takes
--                       it exclusively, so a switch waits until every transaction that has written a switchable module's record
--                       kind has ended, and a write after the switch waits for its commit and reads its result. A writer that
--                       passed the guard therefore commits before the switch takes effect, or is refused after it; never both.
--                       Lock order: `module:switch` before the stream's `module:events` (0145), in every function.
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
--
-- The core writers' flag. end_admission and hand_over_org_admin set `cyberos.core_write` to their own name with
-- set_config(..., true): the setting lasts until their transaction ends, and the route that calls them runs one function per
-- transaction (PostgREST). Both are granted to service_role only and set the flag themselves, after the maintenance guard; nothing
-- a route can call takes a flag as an argument, and the setting is not exposed through PostgREST, so no route sets it. The
-- restore path is the installer's script, which connects as the database's owner and loads every table in one transaction with
-- session_replication_role = replica, under which no ordinary trigger fires, this one included; it also marks that transaction
-- `restore` (set_config(..., true)) so its writes are a declared core writer's under any trigger mode. hand_over_org_admin writes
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
  does text not null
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

insert into module_core_writers (name, does) values
  ('end_admission', 'ending a person''s admission'),
  ('hand_over_org_admin', 'the organization owner''s handover'),
  ('restore', 'the restore of a backup');

-- written only by migrations: no row changes or goes, whatever the role (as the other immutable tables, 0064)
create trigger module_record_kinds_immutable before update or delete on module_record_kinds for each row execute function forbid_change();
create trigger module_record_kinds_no_truncate before truncate on module_record_kinds for each statement execute function forbid_truncate();
create trigger module_core_writers_immutable before update or delete on module_core_writers for each row execute function forbid_change();
create trigger module_core_writers_no_truncate before truncate on module_core_writers for each statement execute function forbid_truncate();

create or replace function module_write_allowed(p_module text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v_writer text := nullif(current_setting('cyberos.core_write', true), '');
begin
  if module_state(p_module) = 'on' then return true; end if;
  -- a transaction a declared core writer marked (ADR-014 point 4); an undeclared name is refused
  if v_writer is not null and exists (select 1 from module_core_writers where name = v_writer) then return true; end if;
  -- SDD-GOD-02 (migration 0149) adds here: a GOD act that sets the switch aside is applying in this transaction (ADR-016)
  return false;
end $$;
revoke execute on function module_write_allowed(text) from public, anon, authenticated;
grant execute on function module_write_allowed(text) to service_role;

create or replace function module_record_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_module text;
begin
  select module into v_module from module_record_kinds where record_kind = tg_table_name;
  if v_module is null then
    raise exception 'module_record_guard: % is not a declared record kind of a switchable module', tg_table_name;
  end if;
  -- TRUNCATE (review round 1, L2): no client role holds the privilege (0064), so only the database's owner reaches here; the
  -- staging reset (tests/db.ts) empties every table in one statement whatever the switch says, as forbid_truncate allows it
  if tg_op = 'TRUNCATE' and current_setting('cyberos.staging_reset', true) = 'on' then return null; end if;
  -- the switch's lock, shared, before the state is read and held to commit (review round 2, H1): set_module_state takes it
  -- exclusively, so a switch waits for every transaction that wrote a record kind of a switchable module, and a writer that comes
  -- after it waits for the switch's commit and reads its result. Lock order: the switch's lock before the stream's (0145)
  perform pg_advisory_xact_lock_shared(hashtextextended('module:switch', 0));
  if not module_write_allowed(v_module) then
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
-- (REQ-MOD-09 names three). Otherwise unchanged.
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
