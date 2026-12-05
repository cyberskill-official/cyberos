-- CyberOS SDD — schema v0, part 146: the GOD record, append-only and chained (T-GOD02-01; spec SPEC v0.18 §26 REQ-GOD-06,
-- REQ-GOD-07, REQ-GOD-11, AC-GOD-03 record part, AC-88, AC-89 declaration part; ADR-016 point 5, ADR-015 point 2; plan §24 and §6
-- rows GOD-03, 88 and 89; DEC-248). The number is provisional: it is taken as the next free one at merge (tasks §34).
-- Migrations 0146 to 0149 and the set-aside migration (T-GOD02-04a) reach the pilot and main databases under one authorization,
-- never 0146 alone (review round 1, M1): a grant, revocation or override recorded after 0146 and before 0147's writers and the
-- set-aside migration's (T-GOD02-04a) append their entries would otherwise reach no entry, since the carried entries are written
-- only here.
--
-- god_record            one row per entry (REQ-GOD-06): seq (gap-free, from 1), an id (the subject of the entry's event in the
--                       stream), the entry kind, the act, operation and rule codes, the approver, the holder and its kind, the
--                       person who granted an agent the role, the time, the exact subject by digest, the statement and its digest,
--                       the digest of what was there before and whether the act deleted the content, the entry a correction or a
--                       restore cites, the record a carried entry was carried from, and the chain (prev_sha256, entry_sha256).
--                       The entry kinds and holder kinds are god.ts's GOD_ENTRY_KINDS and GOD_HOLDER_KINDS (tested equal,
--                       tests/god_declaration.test.ts). No foreign key: an entry names people and records that a GOD act may
--                       later remove, and it stays. Row-level security on with no policy and no privilege for any client role or
--                       the service role: append_god_entry is its one writer; its readers come with T-GOD02-06.
-- god_record_append_only the trigger function of the two triggers that refuse every change, deletion and TRUNCATE, always:
--                       `ERR_UNPROCESSABLE: [god:god_record_append_only] <sentence>`. It never calls a set-aside function, so no
--                       GOD act opens it (D-066, U-60 A). Both are ENABLE ALWAYS, so they fire also under
--                       session_replication_role = replica, the restore's load mode (which only inserts into this table).
--                       TRUNCATE is refused also in the staging reset, which leaves the table as it is (tests/db.ts). A change by
--                       the database's owner with the triggers disabled is not prevented; the chain finds it (R-56).
-- god_entry_canonical   the canonical form of an entry: its declared fields by name, the entry's own digest excluded, read in UTC
--                       with the export's settings (as module_record_sha256, 0145), so the digest depends neither on the session's
--                       time zone nor on a column a later migration adds.
-- god_entry_sha256      the SHA-256 of that form (canonical_sha256, the application's one canonical digest).
-- append_god_entry      the one writer (DEC-248 clause 3): takes the GOD record's advisory transaction lock `god:record` first
--                       (ADR-015 point 2, ADR-016 points 2, 3 and 5), sets seq to one above the newest (no gap: the lock is held
--                       to commit), prev_sha256 to the newest entry's digest (the zero digest for the first), computes
--                       entry_sha256, inserts, and publishes `god_record_entry` (the core's, never off) with the entry's id as
--                       subject and its digest, so the stream's lock `module:events` is taken after the GOD record's. A function
--                       that appends an entry takes the GOD record's lock before its first write of a declared record kind (the
--                       module guard takes `module:switch` there, 0144); nothing in this migration writes one. Granted to no role.
-- god_record_head       the newest entry's seq and digest, (0, the zero digest) while the record is empty: what every export's
--                       manifest writes outside the database (T-GOD02-06). The service role's.
-- verify_god_chain      the one check of the record's integrity (DEC-248 clause 2) against an anchor (seq and digest written
--                       outside the database, or null for none): the first seq that does not match, null when the chain holds.
--                       It answers the first missing number of a gap; the first entry whose prev_sha256 is not the previous
--                       entry's digest or whose digest is not its own; the anchor's seq when the entry there has another digest;
--                       and the first missing number when the record ends before the anchor (its newest entries removed). An
--                       anchor at seq 0 names the empty record, whose digest is the zero digest: any other digest there is
--                       reported as 1 (review round 1, L5). The service role's.
-- module_event_kinds()  0145's definition with the core's `god_record_entry` (source: the function append_god_entry), so
--                       publish_event accepts it (modules.ts, the core's eventKinds).
--
-- The carried entries (REQ-GOD-06, AC-88): before any new entry, every grant and every revocation of god_holders and every row of
-- overrides becomes one entry of kind `carried`, in time order (a grant at its effective_from, a revocation at its effective_to,
-- an override at its created_at; at the same time a grant first, then an override, then a revocation, then by the row's id),
-- each through append_god_entry, with its fields as recorded: the operation (`grant`, `revocation`, `record_override`), the
-- holder (a person: only people could hold GOD before SPEC v0.18), the person who granted or revoked it or who recorded the
-- override as approver, the override's rule as its one rule code and its subject by digest, the statement god.ts declares
-- (GOD_CARRIED_STATEMENT: not recorded before SPEC v0.18) with no statement digest, and the whole source row (`carried`: the
-- table and the row as jsonb in UTC). No existing row is rewritten. carry_god_history is dropped once it has run.

create table god_record (
  seq              bigint primary key check (seq >= 1),
  id               uuid not null unique,
  entry_kind       text not null check (entry_kind in ('grant', 'revocation', 'act', 'correction', 'carried', 'credential', 'restore')),
  act_id           uuid,
  operation        text check (operation ~ '^[a-z][a-z_]*$'),
  rule_codes       text[] not null default '{}',
  approver_id      uuid,
  holder_id        uuid,
  holder_kind      text check (holder_kind in ('person', 'service')),
  granter_id       uuid,
  occurred_at      timestamptz not null,
  subject_kind     text,
  subject_id       uuid,
  subject_sha256   text check (subject_sha256 ~ '^[0-9a-f]{64}$'),
  statement_sha256 text check (statement_sha256 ~ '^[0-9a-f]{64}$'),
  statement        text,
  before_sha256    text check (before_sha256 ~ '^[0-9a-f]{64}$'),
  content_gone     boolean not null default false,
  cites_seq        bigint check (cites_seq >= 1 and cites_seq < seq),
  carried          jsonb,
  prev_sha256      text not null check (prev_sha256 ~ '^[0-9a-f]{64}$'),
  entry_sha256     text not null check (entry_sha256 ~ '^[0-9a-f]{64}$'),
  constraint god_record_carried_from check ((entry_kind = 'carried') = (carried is not null))
);
alter table god_record enable row level security;
revoke all on god_record from public, anon, authenticated, service_role;

create or replace function god_record_append_only() returns trigger
language plpgsql set search_path = public as $$
begin
  raise exception 'ERR_UNPROCESSABLE: [god:god_record_append_only] A GOD record entry is never changed or deleted, also not by a GOD act.'
    using errcode = 'P0001';
end $$;
revoke execute on function god_record_append_only() from public, anon, authenticated, service_role;
create trigger god_record_no_change before update or delete on god_record for each row execute function god_record_append_only();
create trigger god_record_no_truncate before truncate on god_record for each statement execute function god_record_append_only();
alter table god_record enable always trigger god_record_no_change;
alter table god_record enable always trigger god_record_no_truncate;

create or replace function god_entry_canonical(r god_record) returns jsonb
language sql stable
set search_path = public set "TimeZone" to 'UTC' set "DateStyle" to 'ISO, YMD' set "IntervalStyle" to 'postgres'
set extra_float_digits to '1' set bytea_output to 'hex' as $$
  select jsonb_build_object(
    'seq', r.seq, 'id', r.id, 'entry_kind', r.entry_kind, 'act_id', r.act_id, 'operation', r.operation, 'rule_codes', to_jsonb(r.rule_codes),
    'approver_id', r.approver_id, 'holder_id', r.holder_id, 'holder_kind', r.holder_kind, 'granter_id', r.granter_id,
    'occurred_at', r.occurred_at, 'subject_kind', r.subject_kind, 'subject_id', r.subject_id, 'subject_sha256', r.subject_sha256,
    'statement_sha256', r.statement_sha256, 'statement', r.statement, 'before_sha256', r.before_sha256, 'content_gone', r.content_gone,
    'cites_seq', r.cites_seq, 'carried', r.carried, 'prev_sha256', r.prev_sha256)
$$;
revoke execute on function god_entry_canonical(god_record) from public, anon, authenticated, service_role;

create or replace function god_entry_sha256(r god_record) returns text
language sql stable set search_path = public as $$
  select canonical_sha256(god_entry_canonical(r))
$$;
revoke execute on function god_entry_sha256(god_record) from public, anon, authenticated, service_role;

-- module_event_kinds (0145): the core's god_record_entry added; otherwise unchanged
create or replace function module_event_kinds() returns table (module text, kind text, source jsonb)
language sql immutable set search_path = public as $$
  values
    ('core', 'module_switched', '{"fn": "set_module_state"}'::jsonb),
    ('core', 'god_record_entry', '{"fn": "append_god_entry"}'::jsonb),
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

create or replace function append_god_entry(p_entry_kind text, p_entry jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare r god_record; v_seq bigint; v_prev text;
begin
  -- the GOD record's lock, the first of the three (ADR-015 point 2): held to commit, so seq has no gap and follows commit order
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));
  r := jsonb_populate_record(null::god_record, coalesce(p_entry, '{}'::jsonb));
  select g.seq, g.entry_sha256 into v_seq, v_prev from god_record g order by g.seq desc limit 1;
  r.seq := coalesce(v_seq, 0) + 1;
  r.prev_sha256 := coalesce(v_prev, repeat('0', 64));
  r.id := gen_random_uuid();
  r.entry_kind := p_entry_kind;
  r.occurred_at := coalesce(r.occurred_at, clock_timestamp());
  r.rule_codes := coalesce(r.rule_codes, '{}'::text[]);
  r.content_gone := coalesce(r.content_gone, false);
  r.entry_sha256 := god_entry_sha256(r);
  insert into god_record select r.*;
  -- the core's event, never off; the stream's lock is taken here, after the GOD record's
  perform publish_event('core', 'god_record_entry', coalesce(r.approver_id, r.holder_id), r.id, r.entry_sha256);
  return r.seq;
end $$;
revoke execute on function append_god_entry(text, jsonb) from public, anon, authenticated, service_role;

create or replace function god_record_head() returns table (seq bigint, entry_sha256 text)
language sql stable security definer set search_path = public as $$
  select coalesce(max(g.seq), 0)::bigint,
         coalesce((select h.entry_sha256 from god_record h order by h.seq desc limit 1), repeat('0', 64))
    from god_record g
$$;
revoke execute on function god_record_head() from public, anon, authenticated;
grant execute on function god_record_head() to service_role;

create or replace function verify_god_chain(p_anchor_seq bigint, p_anchor_sha256 text) returns bigint
language plpgsql stable security definer set search_path = public as $$
declare r god_record; v_expect bigint := 1; v_prev text := repeat('0', 64);
begin
  if (p_anchor_seq is null) <> (p_anchor_sha256 is null) or p_anchor_seq < 0 or p_anchor_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'ERR_UNPROCESSABLE: an anchor is a seq of 0 or more with its 64-hex digest, or neither' using errcode = 'P0001';
  end if;
  if p_anchor_seq = 0 and p_anchor_sha256 <> repeat('0', 64) then return 1; end if;           -- seq 0 names the empty record
  for r in select * from god_record g order by g.seq loop
    if r.seq <> v_expect then return v_expect; end if;                                    -- a gap: the first missing number
    if r.prev_sha256 <> v_prev or r.entry_sha256 <> god_entry_sha256(r) then return r.seq; end if;
    if r.seq = p_anchor_seq and r.entry_sha256 <> p_anchor_sha256 then return r.seq; end if;   -- not the entry the anchor names
    v_prev := r.entry_sha256;
    v_expect := v_expect + 1;
  end loop;
  if p_anchor_seq >= v_expect then return v_expect; end if;                               -- the record ends before the anchor
  return null;
end $$;
revoke execute on function verify_god_chain(bigint, text) from public, anon, authenticated;
grant execute on function verify_god_chain(bigint, text) to service_role;

-- the carried entries, once, in time order, before any new entry (AC-88); the function is dropped once it has run
create or replace function carry_god_history() returns integer
language plpgsql set search_path = public set "TimeZone" to 'UTC' set "DateStyle" to 'ISO, YMD' as $$
declare c record; n integer := 0;
begin
  if exists (select 1 from god_record) then
    raise exception 'carry_god_history: the GOD record already has entries; the carried entries come first';
  end if;
  for c in
    select x.* from (
      select h.effective_from as at, 0 as ord, h.id as src, 'grant' as op, h.user_id as holder, h.granted_by as approver,
             h.granted_by as granter, null::text as rule, null::text as skind, null::uuid as sid, null::text as ssha,
             jsonb_build_object('table', 'god_holders', 'row', to_jsonb(h)) as source
        from god_holders h
      union all
      select o.created_at, 1, o.id, 'record_override', o.actor_id, o.actor_id, null::uuid, o.rule_id, o.subject_kind, o.subject_id,
             o.subject_sha256, jsonb_build_object('table', 'overrides', 'row', to_jsonb(o))
        from overrides o
      union all
      select h.effective_to, 2, h.id, 'revocation', h.user_id, h.revoked_by, h.granted_by, null, null, null, null,
             jsonb_build_object('table', 'god_holders', 'row', to_jsonb(h))
        from god_holders h where h.effective_to is not null
    ) x order by x.at, x.ord, x.src
  loop
    perform append_god_entry('carried', jsonb_build_object(
      'operation', c.op, 'holder_id', c.holder, 'holder_kind', 'person', 'approver_id', c.approver, 'granter_id', c.granter,
      'occurred_at', c.at, 'rule_codes', case when c.rule is null then '[]'::jsonb else jsonb_build_array(c.rule) end,
      'subject_kind', c.skind, 'subject_id', c.sid, 'subject_sha256', c.ssha,
      'statement', 'Not recorded: the statement of the risks was not recorded before SPEC v0.18.', 'carried', c.source));
    n := n + 1;
  end loop;
  return n;
end $$;
select carry_god_history();
drop function carry_god_history();
