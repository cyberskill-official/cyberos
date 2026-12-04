-- CyberOS SDD — schema v0, part 145: module publication, one ordered stream of pointers (T-MOD01-05; spec SPEC v0.18 §24
-- REQ-MOD-02, REQ-MOD-04, REQ-MOD-07, REQ-MOD-08, AC-MOD-05; ADR-015, ADR-014 point 2, ADR-016 point 3 (lock order); plan §22 and
-- §6 row MOD-05; DEC-248).
--
-- module_events          the stream (ADR-015 point 1): seq, module, kind, time, actor, subject and the record's digest, and no
--                        column that holds content. Immutable (forbid_change, forbid_truncate; SDD-GOD-02 adds its one case to
--                        forbid_change, ADR-016). Row-level security on with no policy and no privilege for any client role or
--                        the service role: publish_event is its one writer and read_module_events its one reader. No foreign
--                        key: an event points to a record and stays when a GOD act removes it (ADR-016).
-- module_event_kinds()   the declaration's event kinds in the database (modules.ts, eventKinds of every entry): the module, the
--                        kind and its source as the file writes it (the record kind, the insert or change of state that
--                        publishes, the actor column and the stored digest column; or the function that publishes). Tested
--                        equal to the file (tests/module_events.test.ts). A function, not a table, so a backup and a restore
--                        carry no copy of the declaration (installer/restore-export.mjs needs no new case).
-- module_stream_readers() the declaration's stream readers in the database: one row per (publishing module, permitted reader),
--                        from each entry's streamReaders, the publisher's own list of the modules that may read its events
--                        (REQ-MOD-02). None in the first release (D-048), so the function returns no row; the test reader
--                        `probe` exists only inside tests/module_events_reader.test.ts. Tested equal to the file.
-- module_record_sha256   the digest an event carries where the record has no stored digest (REQ-MOD-08): the SHA-256 of the
--                        row's canonical form, the application's one canonical form canonical_sha256 (the row as jsonb, whose
--                        text form orders the keys); the row is read as jsonb in UTC with the export's settings
--                        (export_snapshot, 0091), so the digest does not depend on the session's time zone.
-- publish_event          the one writer of the stream (ADR-015 point 2): refuses a kind the declaration does not list for the
--                        module; takes the stream's advisory transaction lock `module:events`; then publishes nothing while a
--                        switchable module is off (module_state, the one state function, read under that lock; REQ-MOD-04), so a
--                        core writer's change to an off module's record is never published (REQ-MOD-07); the core is never off.
--                        Otherwise it sets seq to one above the maximum and inserts, so seq order is commit order and has no gap.
--                        No event of a module follows its module_switched(off): every writer of its record kinds holds the
--                        switch's lock shared from its first write to its commit (0144), and set_module_state takes that lock
--                        exclusively before it appends module_switched (review round 2, H1). Lock order, one order in every
--                        function (review round 3, M-A): the GOD record's lock first (ADR-016 point 3, when SDD-GOD-02 lands;
--                        nothing in 0143-0145 takes it), then `module:switch` (shared in module_record_guard and
--                        set_profile_enabled, exclusive in set_module_state), then `module:events` (publish_event) last. The
--                        record-kind guard fires before the publishing trigger, and set_module_state takes the switch's lock
--                        before it publishes, so both take the switch's before the stream's. Any function that takes the GOD
--                        record's lock takes it before its first write of a switchable module's record kind (where the guard
--                        takes the switch's lock) and before its first publish (where this function takes the stream's).
--                        Granted to no role: only the functions below call it, and the server cannot write an event of its own.
-- module_event_trigger   the publishing trigger: AFTER INSERT OR UPDATE, FOR EACH ROW, on every record kind an event kind of the
--                        declaration names (`<table>_publish`). For each kind declared on the table it publishes only the insert
--                        (with the declared column values) or the change of state the declaration names (a column changed to
--                        the value; a column changed from null), with the row's id as subject, its declared actor column and its
--                        stored digest or canonical digest; any other insert or update publishes nothing (ADR-015 point 2,
--                        revision v0.26). It reaches every writer of the record kind, the declared core writers included, and
--                        changes no audited function.
-- read_module_events     the one reader (ADR-015 point 3): the events of the modules whose declaration lists the reader, after
--                        a seq, in seq order, at most 1000 at a time; a reader no module lists is refused
--                        `[module:stream_not_permitted]`, and a listed reader that is a switchable module and is off is refused
--                        `[module:<reader>:off]` (code module_off, as the record-kind guard; review round 2, L7). Granted to the service role only, and no route calls it: no request
--                        reads the stream or grants a reader (REQ-MOD-07).
-- set_module_state       0143's definition with one addition: a change publishes `module_switched` (the core's, never off) with
--                        S as actor, the history row as subject and its canonical digest; an unchanged answer publishes nothing.
-- memberships.ended_by   who ended a membership, so membership_ended names its actor: a nullable column (no default; a foreign
--                        key to users as created_by has), which the range guard lets change once, from null, with effective_to;
--                        a check keeps it null while effective_to is (memberships_ended_by_with_end), and a trigger refuses to
--                        set it on a membership already ended (memberships_ended_by_once; review round 2, L5).
--                        end_admission (0144's definition), remove_member and remove_member_by_owner (0139's) set it to the
--                        acting user where they set effective_to; each is otherwise unchanged, and no other function ends a
--                        membership. A row ended before 0145 keeps ended_by null.
-- notice_people          0137's definition with one value more per person, member_from: the start of their earliest current
--                        membership, which the notice job reads to tell a person never reached who was reachable before SDD was
--                        switched on (T-MOD01-04; review round 2, M1).
--
-- The restore path (installer/restore-export.mjs) loads with session_replication_role = replica, under which the publishing
-- trigger does not fire: a restore publishes nothing and the restored stream is the backup's (REQ-MOD-06: nothing is replayed).

create table module_events (
  seq           bigint primary key check (seq >= 1),
  module        text not null check (module in ('core', 'sdd', 'evolve')),   -- the declared module ids (modules.ts, MODULES)
  kind          text not null check (kind ~ '^[a-z][a-z0-9_]*$'),
  occurred_at   timestamptz not null default clock_timestamp(),
  actor_id      uuid,
  subject_id    uuid not null,
  record_sha256 text not null check (record_sha256 ~ '^[0-9a-f]{64}$')
);
alter table module_events enable row level security;
revoke all on module_events from public, anon, authenticated, service_role;
create trigger module_events_immutable before update or delete on module_events for each row execute function forbid_change();
create trigger module_events_no_truncate before truncate on module_events for each statement execute function forbid_truncate();

create or replace function module_event_kinds() returns table (module text, kind text, source jsonb)
language sql immutable set search_path = public as $$
  values
    ('core', 'module_switched', '{"fn": "set_module_state"}'::jsonb),
    ('sdd', 'revision_ready', '{"recordKind": "package_revisions", "on": {"column": "status", "to": "ready"}, "actor": "ready_by", "digest": "content_sha256"}'::jsonb),
    ('sdd', 'gate1_verdict', '{"recordKind": "decisions", "on": {"insert": true, "where": {"gate": 1}}, "actor": "actor_id"}'::jsonb),
    ('sdd', 'gate2_verdict', '{"recordKind": "decisions", "on": {"insert": true, "where": {"gate": 2}}, "actor": "actor_id"}'::jsonb),
    ('sdd', 'delivery_submitted', '{"recordKind": "submissions", "on": {"insert": true}, "actor": "submitter_id", "digest": "content_sha256"}'::jsonb),
    ('sdd', 'assessment_recorded', '{"recordKind": "assessments", "on": {"insert": true}, "actor": "assessor_id"}'::jsonb),
    ('sdd', 'regeneration_proof_recorded', '{"recordKind": "proofs", "on": {"insert": true}, "actor": "assessed_by"}'::jsonb),
    ('sdd', 'review_recorded', '{"recordKind": "reviews", "on": {"insert": true}, "actor": "reviewer_id"}'::jsonb),
    ('sdd', 'delivery_review_recorded', '{"recordKind": "submission_reviews", "on": {"insert": true}, "actor": "reviewer_id"}'::jsonb),
    ('sdd', 'independent_review_recorded', '{"recordKind": "independent_reviews", "on": {"insert": true}, "actor": "recorded_by"}'::jsonb),
    ('sdd', 'finding_raised', '{"recordKind": "findings", "on": {"insert": true}, "actor": "raised_by"}'::jsonb),
    ('sdd', 'finding_resolution_recorded', '{"recordKind": "finding_resolutions", "on": {"insert": true}, "actor": "actor_id"}'::jsonb),
    ('sdd', 'review_finding_resolved', '{"recordKind": "review_finding_resolutions", "on": {"insert": true}, "actor": "actor_id"}'::jsonb),
    ('sdd', 'release_recorded', '{"recordKind": "releases", "on": {"insert": true}, "actor": "actor_id", "digest": "content_sha256"}'::jsonb),
    ('sdd', 'membership_started', '{"recordKind": "memberships", "on": {"insert": true}, "actor": "created_by"}'::jsonb),
    ('sdd', 'membership_ended', '{"recordKind": "memberships", "on": {"column": "effective_to", "set": true}, "actor": "ended_by"}'::jsonb),
    ('sdd', 'approver_assigned', '{"recordKind": "approver_assignments", "on": {"insert": true}, "actor": "created_by"}'::jsonb),
    ('sdd', 'evidence_reviewer_designated', '{"recordKind": "evidence_reviewer_designations", "on": {"insert": true}, "actor": "designated_by"}'::jsonb),
    ('sdd', 'evidence_reviewer_ended', '{"recordKind": "evidence_reviewer_designations", "on": {"column": "effective_to", "set": true}, "actor": "ended_by"}'::jsonb)
$$;
revoke execute on function module_event_kinds() from public, anon, authenticated, service_role;

create or replace function module_stream_readers() returns table (module text, reader text)
language sql immutable set search_path = public as $$
  select null::text, null::text where false   -- no module permits a reader in the first release (D-048)
$$;
revoke execute on function module_stream_readers() from public, anon, authenticated, service_role;

create or replace function module_record_sha256(p_row anyelement) returns text
language sql stable
set search_path = public set "TimeZone" to 'UTC' set "DateStyle" to 'ISO, YMD' set "IntervalStyle" to 'postgres'
set extra_float_digits to '1' set bytea_output to 'hex' as $$
  select canonical_sha256(to_jsonb(p_row))
$$;
revoke execute on function module_record_sha256(anyelement) from public, anon, authenticated, service_role;

create or replace function publish_event(p_module text, p_kind text, p_actor uuid, p_subject uuid, p_sha text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_seq bigint;
begin
  if not exists (select 1 from module_event_kinds() e where e.module = p_module and e.kind = p_kind) then
    raise exception 'ERR_UNPROCESSABLE: the module declaration lists no event kind % for module %', p_kind, p_module using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('module:events', 0));   -- held to commit: seq order is commit order
  -- a switchable module that is off publishes nothing, also for a declared core writer's change (REQ-MOD-04, REQ-MOD-07); read
  -- after the stream's lock (review round 2, H1), so no event of a module lands after its module_switched(off): the switch appends
  -- that event under the same lock, and a writer of the module's records holds the switch's shared lock (0144) until it commits
  if p_module <> 'core' and module_state(p_module) = 'off' then return null; end if;
  select coalesce(max(e.seq), 0) + 1 into v_seq from module_events e;
  insert into module_events (seq, module, kind, actor_id, subject_id, record_sha256) values (v_seq, p_module, p_kind, p_actor, p_subject, p_sha);
  return v_seq;
end $$;
revoke execute on function publish_event(text, text, uuid, uuid, text) from public, anon, authenticated, service_role;

create or replace function module_event_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
declare k record; v_new jsonb := to_jsonb(new); v_old jsonb; v_on jsonb; v_col text; v_hit boolean; v_declared boolean := false;
begin
  if tg_op = 'UPDATE' then v_old := to_jsonb(old); end if;
  for k in select e.module, e.kind, e.source from module_event_kinds() e where e.source->>'recordKind' = tg_table_name order by e.kind loop
    v_declared := true;
    v_on := k.source->'on';
    if v_on ? 'insert' then
      v_hit := tg_op = 'INSERT' and v_new @> coalesce(v_on->'where', '{}'::jsonb);
    elsif v_on ? 'to' then
      v_col := v_on->>'column';
      v_hit := tg_op = 'UPDATE' and v_new->>v_col = v_on->>'to' and (v_old->>v_col) is distinct from (v_new->>v_col);
    elsif v_on->'set' = 'true'::jsonb then
      v_col := v_on->>'column';
      v_hit := tg_op = 'UPDATE' and v_old->>v_col is null and v_new->>v_col is not null;
    else
      raise exception 'module_event_trigger: event kind % declares no insert or change of state', k.kind;
    end if;
    if v_hit then
      perform publish_event(k.module, k.kind, (v_new->>(k.source->>'actor'))::uuid, (v_new->>'id')::uuid,
        case when k.source ? 'digest' then v_new->>(k.source->>'digest') else module_record_sha256(new) end);
    end if;
  end loop;
  if not v_declared then
    raise exception 'module_event_trigger: % is not a record kind any declared event kind names', tg_table_name;
  end if;
  return null;
end $$;
revoke execute on function module_event_trigger() from public, anon, authenticated, service_role;

do $$
declare t record;
begin
  for t in select distinct e.source->>'recordKind' as record_kind from module_event_kinds() e where e.source ? 'recordKind' order by 1 loop
    execute format('create trigger %I after insert or update on %I for each row execute function module_event_trigger()',
                   t.record_kind || '_publish', t.record_kind);
  end loop;
end $$;

create or replace function read_module_events(p_reader text, p_after bigint, p_limit integer)
returns table (seq bigint, module text, kind text, occurred_at timestamptz, actor_id uuid, subject_id uuid, record_sha256 text)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare v_modules text[]; v_reader_state text;
begin
  select array_agg(r.module order by r.module) into v_modules from module_stream_readers() r where r.reader = p_reader;
  if v_modules is null then
    raise exception 'ERR_FORBIDDEN: [module:stream_not_permitted] The module declaration permits this reader to read no module''s events.' using errcode = 'P0001';
  end if;
  -- a reader that is a switchable module reads nothing while it is off (review round 2, L7): module_state decides, and a reader
  -- the state function does not know (ERR_NOT_FOUND) is not switchable, so never off
  begin v_reader_state := module_state(p_reader); exception when no_data_found then v_reader_state := null; end;
  if v_reader_state = 'off' then
    raise exception 'ERR_UNPROCESSABLE: [module:%:off] this module is off on this installation; the organization owner switches it on, on the Organization screen''s Modules tab', p_reader
      using errcode = 'P0001';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 1000 then
    raise exception 'ERR_UNPROCESSABLE: limit must be 1 to 1000' using errcode = 'P0001';
  end if;
  return query
    select e.seq, e.module, e.kind, e.occurred_at, e.actor_id, e.subject_id, e.record_sha256
      from module_events e where e.module = any(v_modules) and e.seq > coalesce(p_after, 0) order by e.seq limit p_limit;
end $$;
revoke execute on function read_module_events(text, bigint, integer) from public, anon, authenticated;
grant execute on function read_module_events(text, bigint, integer) to service_role;

-- set_module_state (0143): a change publishes module_switched; otherwise unchanged
create or replace function set_module_state(p_module text, p_state text, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_current text; s module_switches;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_module_state', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [module:not_owner] Only the organization owner switches a module on or off.' using errcode = 'P0001';
  end if;
  if p_state is null or p_state not in ('on', 'off') then
    raise exception 'ERR_UNPROCESSABLE: state must be on or off' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('module:switch', 0));
  v_current := module_state(p_module);   -- under the lock; ERR_NOT_FOUND for a module that is not switchable
  if v_current = p_state then
    return jsonb_build_object('status', 'unchanged', 'module', p_module, 'state', p_state);   -- writes nothing
  end if;
  insert into module_switches (module, state, set_by, request_id) values (p_module, p_state, p_actor, p_request_id) returning * into s;
  perform publish_event('core', 'module_switched', p_actor, s.id, module_record_sha256(s));   -- the core's event (0145, ADR-015 point 2)
  return log_and_return(p_request_id, 'set_module_state', p_actor,
    jsonb_build_object('status', 'set', 'module', s.module, 'state', s.state, 'set_at', s.set_at));
end $$;

-- memberships.ended_by: who ended the membership, set with effective_to by its three writers below (null on a row ended before
-- 0145, and on a current row); the range guard lets it change once, from null, as it does effective_to
alter table memberships add column ended_by uuid references users(id);
-- an actor names an end (review round 2, L5): no ended_by on a current membership
alter table memberships add constraint memberships_ended_by_with_end check (ended_by is null or effective_to is not null);
drop trigger memberships_guard on memberships;
create trigger memberships_guard before update or delete on memberships for each row execute function range_end_guard('effective_to', 'ended_by');

-- ended_by is written with the end, never after it (review round 2, L5): a membership already ended (its effective_to set, by a
-- writer before 0145 or by one of the three below) keeps the ended_by it was ended with, null included, so a later update cannot
-- name an actor for an end it did not make. The range guard above still refuses any other change.
create or replace function memberships_ended_by_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if old.effective_to is not null and new.ended_by is distinct from old.ended_by then
    raise exception 'ERR_UNPROCESSABLE: memberships rows are immutable; ended_by is set only with the end it names' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function memberships_ended_by_guard() from public, anon, authenticated;
create trigger memberships_ended_by_once before update on memberships for each row execute function memberships_ended_by_guard();

-- end_admission (0116, 0144): ended_by set with effective_to; otherwise unchanged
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
  update memberships set effective_to = now(), ended_by = p_actor where user_id = p_user and effective_to is null;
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

-- remove_member (0124, 0130, 0139): ended_by set with effective_to; otherwise unchanged
CREATE OR REPLACE FUNCTION public.remove_member(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_n integer; v_current jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'remove_member', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  perform 1 from projects where id = p_project for update;                       -- serializes with appoint_approver and add_member (F-088)
  if not is_current_approver(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;   -- under the lock (review4)
  if exists (select 1 from approver_assignments where project_id = p_project and user_id = p_user and effective_to is null) then
    raise exception 'ERR_UNPROCESSABLE: the current approver cannot be removed; appoint a replacement first' using errcode = 'P0001';
  end if;
  v_current := project_team_case(p_project)->'counted';                         -- the current members, under the lock (REQ-TEAM-08)
  if v_current ? p_user::text and jsonb_array_length(v_current) in (2, 3) then
    raise exception 'ERR_UNPROCESSABLE: [team:removal_lowers_case] This removal would lower the case the project''s current members make. Only the organization owner makes it, from the Organization screen.' using errcode = 'P0001';
  end if;
  update memberships set effective_to = now(), ended_by = p_actor where project_id = p_project and user_id = p_user and effective_to is null;
  get diagnostics v_n = row_count;
  update evidence_reviewer_designations set effective_to = now(), ended_by = p_actor   -- a designation never outlives membership (F-047)
   where project_id = p_project and user_id = p_user and effective_to is null;
  v_resp := jsonb_build_object('status', case when v_n > 0 then 'removed' else 'unchanged' end, 'project_id', p_project, 'user_id', p_user);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'remove_member', p_actor, v_resp);
  return v_resp;
end $function$;

-- remove_member_by_owner (0124, 0130, 0139): ended_by set with effective_to; otherwise unchanged
CREATE OR REPLACE FUNCTION public.remove_member_by_owner(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_n integer;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'remove_member_by_owner', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [team:not_owner] Only the organization owner may do this: turn "Require full separation" on or off, or remove a member from the Organization screen.' using errcode = 'P0001';
  end if;
  perform 1 from projects where id = p_project for update;                       -- the lock remove_member takes (ADR-013 point 1)
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if exists (select 1 from approver_assignments where project_id = p_project and user_id = p_user and effective_to is null) then
    raise exception 'ERR_UNPROCESSABLE: the current approver cannot be removed; appoint a replacement first' using errcode = 'P0001';
  end if;
  update memberships set effective_to = now(), ended_by = p_actor where project_id = p_project and user_id = p_user and effective_to is null;
  get diagnostics v_n = row_count;
  update evidence_reviewer_designations set effective_to = now(), ended_by = p_actor   -- a designation never outlives membership (F-047)
   where project_id = p_project and user_id = p_user and effective_to is null;
  return log_and_return(p_request_id, 'remove_member_by_owner', p_actor,
    jsonb_build_object('status', case when v_n > 0 then 'removed' else 'unchanged' end, 'project_id', p_project, 'user_id', p_user));
end $function$;

-- notice_people (0137): each person also with member_from, the start of their earliest current membership (null for a person in
-- no project), so the notice job tells a person never reached who was reachable before SDD was switched on from one added after
-- it (T-MOD01-04, review round 2, M1; REQ-MOD-06, ADR-014 point 5). Otherwise unchanged: same signature, order and grant.
create or replace function notice_people(p_now timestamptz default now()) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('user_id', u.id, 'email', lower(btrim(u.email)),
      'email_on', coalesce(s.email_on, true), 'last_count', coalesce(o.last_count, 0), 'observed_at', o.observed_at,
      'member_from', (select min(m.effective_from) from memberships m where m.user_id = u.id and m.effective_to is null),
      'sent_recently', exists (select 1 from sent_notices n where n.recipient = lower(btrim(u.email)) and n.outcome = 'sent'
                                 and n.sent_at > coalesce(p_now, now()) - interval '60 minutes'))
    order by o.observed_at asc nulls first, u.id), '[]'::jsonb)
  from users u left join person_notice_settings s on s.user_id = u.id left join notice_observations o on o.user_id = u.id
  where u.admitted_at is not null and u.email is not null;
$$;
