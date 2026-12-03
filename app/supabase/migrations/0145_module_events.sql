-- CyberOS SDD — schema v0, part 145: module publication, one ordered stream of pointers (T-MOD01-05; spec SPEC v0.18 §24
-- REQ-MOD-02, REQ-MOD-04, REQ-MOD-07, REQ-MOD-08, AC-MOD-05; ADR-015, ADR-014 point 2, ADR-016 point 3 (lock order); plan §22 and
-- §6 row MOD-05; DEC-248).
--
-- module_events          the stream (ADR-015 point 1): seq, module, kind, time, actor, subject and the record's digest, and no
--                        column that holds content. Immutable (forbid_change, forbid_truncate; SDD-GOD-02 adds its one case to
--                        forbid_change, ADR-016). Row-level security on with no policy and no privilege for any client role or
--                        the service role: publish_event is its one writer and read_module_events its one reader. No foreign
--                        key: an event points to a record and stays when a GOD act removes it (ADR-016). The actor is null only
--                        for a kind whose record does not say who changed it (membership_ended; app/src/domain/modules.ts).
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
--                        module; publishes nothing while a switchable module is off (module_state, the one state function;
--                        REQ-MOD-04), so a core writer's change to an off module's record is never published (REQ-MOD-07); the
--                        core is never off. Otherwise it takes the stream's advisory transaction lock `module:events`, sets seq
--                        to one above the maximum and inserts, so seq order is commit order and has no gap. Lock order (ADR-015
--                        point 2, ADR-016 point 3): a transaction that will append a GOD record entry takes the GOD record's
--                        lock first, before its first write of a record kind below (the trigger takes the stream's lock at that
--                        write), so the stream's is always second; nothing here takes the GOD record's lock. Granted to no
--                        role: only the functions below call it, and the server cannot write an event of its own.
-- module_event_trigger   the publishing trigger: AFTER INSERT OR UPDATE, FOR EACH ROW, on every record kind an event kind of the
--                        declaration names (`<table>_publish`). For each kind declared on the table it publishes only the insert
--                        (with the declared column values) or the change of state the declaration names (a column changed to
--                        the value; a column changed from null), with the row's id as subject, its declared actor column and its
--                        stored digest or canonical digest; any other insert or update publishes nothing (ADR-015 point 2,
--                        revision v0.26). It reaches every writer of the record kind, the declared core writers included, and
--                        changes no audited function.
-- read_module_events     the one reader (ADR-015 point 3): the events of the modules whose declaration lists the reader, after
--                        a seq, in seq order, at most 1000 at a time; a reader no module lists is refused
--                        `[module:stream_not_permitted]`. Granted to the service role only, and no route calls it: no request
--                        reads the stream or grants a reader (REQ-MOD-07).
-- set_module_state       0143's definition with one addition: a change publishes `module_switched` (the core's, never off) with
--                        S as actor, the history row as subject and its canonical digest; an unchanged answer publishes nothing.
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
    ('sdd', 'membership_ended', '{"recordKind": "memberships", "on": {"column": "effective_to", "set": true}, "actor": null}'::jsonb),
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
  -- a switchable module that is off publishes nothing, also for a declared core writer's change (REQ-MOD-04, REQ-MOD-07)
  if p_module <> 'core' and module_state(p_module) = 'off' then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended('module:events', 0));   -- held to commit: seq order is commit order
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
declare v_modules text[];
begin
  select array_agg(r.module order by r.module) into v_modules from module_stream_readers() r where r.reader = p_reader;
  if v_modules is null then
    raise exception 'ERR_FORBIDDEN: [module:stream_not_permitted] The module declaration permits this reader to read no module''s events.' using errcode = 'P0001';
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
