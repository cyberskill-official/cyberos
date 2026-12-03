-- CyberOS SDD — schema v0, part 150: the GOD record shown, read and checked (T-GOD02-06; spec SPEC v0.18 §26 REQ-GOD-06,
-- REQ-GOD-07, REQ-GOD-08, AC-GOD-02 badge part, AC-GOD-03 readers and checks part; ADR-016 points 5 and 6; plan §6 rows GOD-02 and
-- GOD-03; R-56; DEC-248). The number is provisional: it is taken as the next free one at merge (tasks §34). It depends on 0146 to
-- 0148, and on record_handoff as 0109 left it (its changed lines are each found exactly once, or the migration stops).
--
-- god_acts.subject_project the project the act's subject is in, read when the act is proposed (a row of `projects` is its own
--                       project; a row of a table with a project_id column names it; anything else none), so an entry keeps its
--                       project after a GOD delete removes the subject (REQ-GOD-08: a project's members read the entries whose
--                       subject is in that project). Set by the BEFORE INSERT trigger god_acts_subject_project when the insert
--                       leaves it null; the restore of a backup loads it as it was. It is not one of the columns god_acts_guard
--                       lets change, so it never changes after the insert. The acts already stored get it here.
-- god_entry_project     the project an entry's subject is in: an act's, from its act; a carried override's, from the override row
--                       it was carried from; a correction's, the corrected entry's; none for a grant, a revocation, a credential
--                       or a restore, whose subjects are people, identities and backups.
-- god_entry_json        one entry as the readers get it: every field, the names of the people and identities it names
--                       (god_actor_name), and its project.
-- god_record_view       the whole record for the organization owner and every current GOD holder (is_current_god, which counts the
--                       owner), with its head; anyone else is refused `[god:not_god_holder]` with its reading sentence (god.ts).
--                       The screen /god and GET /api/v1/god/record read it.
-- god_entries_for_project the entries whose subject is in the project, for its current members and for the owner and the holders;
--                       anyone else gets not found, as every project read answers a non-member (DEC-160). The project's screens
--                       read it (the badge where the set-aside rule's evidence would have shown).
-- god_record_check      the one check of the record against an anchor (DEC-248 clause 2), as every caller runs it: the nightly job
--                       /api/v1/ops/god-check, the installer's diagnostics, the GOD record export and the complete project
--                       archive. Its argument is what the caller read outside the database (app/installer/god-anchor.mjs): the
--                       anchor (the newest backup manifest's head, or the head a confirmed restore entry cites), where it came
--                       from, the backup it names, a restore entry found unconfirmed (its cited manifest missing or naming
--                       another head), a backup of the installation whose head the record does not hold and no confirmed
--                       restore explains (backup_break, from god_record_uncontained), or a later backup whose own copy of the
--                       record lacks an earlier backup's head (backup_break with the reason backup_regressed and the earlier
--                       backup; review round 4, H1), and the warnings an operator must see. It
--                       runs verify_god_chain against the anchor and answers the head, the anchor, the first entry that does not
--                       match (the lowest of the chain's, the restore's and the backup's) and why, and echoes the warnings, so a
--                       manifest recording the check never states as clean what the job warns about. The service role's.
-- god_record_uncontained the heads (seq, entry_sha256) of the installation's backups that the record does not hold at that seq with
--                       that digest, one query over the pairs, each with the first entry at which the record is known to differ
--                       (the head's own seq, or the entry after the record's newest when the record ends before it). A head of
--                       0 with the zero digest (a backup of an empty record) is held. The service role's.
-- exports_god_record    BEFORE INSERT on exports: every export's manifest records the GOD record's head (`god_record.head`); the
--                       complete project archive's also records the check (`god_record` is god_record_check's answer, against the
--                       anchor its route passes in the transaction setting cyberos.god_anchor). The manifest's digest is computed
--                       again over the manifest with that block, so the export row holds the digest of the manifest it holds. The
--                       task bundle, the review bundle and the archive answer from the export row, so their answers carry that
--                       digest; their request log entries, written by the unchanged export functions, keep the digest of the manifest
--                       before the block. The handoff's function is changed for it (record_handoff below).
-- record_handoff        redefined in place (the 0109 way: its stored definition, each changed line found exactly once): it takes the
--                       digest the trigger stored (`insert ... returning id, manifest_sha256`) and uses it for handoffs.manifest_sha256
--                       and for its answer, which its request log keeps; handoff_files and package_handoffs read that column.
-- export_project_archive (p_project, p_actor, p_request_id, p_god_anchor) the complete archive with the anchor its route read: sets
--                       cyberos.god_anchor for the transaction and runs the archive as before. The three-argument function is no
--                       longer the service role's: the four-argument one calls it as definer, so no caller archives without an anchor.
-- export_god_record     the GOD record export (`god-record`, the core's): for the owner and the holders, else `[god:not_god_holder]`
--                       with its export sentence; the manifest records the check against the anchor its route read, the file every
--                       entry as stored, so the chain can be verified outside the application. Not stored, not logged: it reads.
-- god_restore_entries   the restore entries with what the check needs of each: its seq and digest (a backup that holds that pair is not
--                       explained by it), its statement and the fields the statement restates; no time, which the check never reads
--                       (review round 3, L5). The service role's.
-- god_record_first_difference the first entry at which the record differs from a backup's copy of it (the god_record file of a backup
--                       its manifest names, read and verified outside the database): the record from entry 1 compared with the
--                       given (seq, entry_sha256) list, up to its last; null when the record holds the whole list. The service
--                       role's (review round 3, M2).
-- god_record_copy_break the first entry at which a copy of the record is not a verified chain (review round 5, M1): its rows, each
--                       every column of the record as its text form, built typed per column with each column's input function, held
--                       from entry 1 as verify_god_chain holds the record (contiguous seqs, each prev_sha256 the digest before it, each
--                       entry_sha256 god_entry_sha256 of its row); null when it is one. The nightly check calls it for each backup's
--                       own copy, the 30-minute export for its own snapshot. The service role's.
-- record_god_restore   the restore's entry (REQ-GOD-06, REQ-GOD-07): app/installer/restore-export.mjs, connected as the database's
--                       owner, appends one entry of kind restore after a restore, citing the backup by its identity and export id,
--                       its manifest's SHA-256 and the head its manifest records, which must be the record's head as restored.
--                       Granted to no role.

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the subject's project on the act
alter table god_acts add column subject_project uuid;

create or replace function god_subject_project(p_kind text, p_id text) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  if p_kind = 'projects' then return try_uuid(p_id); end if;
  if p_kind is null or try_uuid(p_id) is null or not exists (
       select 1 from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relname = p_kind and c.relkind in ('r', 'p') and a.attname = 'project_id' and a.attnum > 0
          and not a.attisdropped and a.atttypid = 'uuid'::regtype)
     or not exists (
       select 1 from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relname = p_kind and a.attname = 'id' and a.attnum > 0 and not a.attisdropped
          and a.atttypid = 'uuid'::regtype) then
    return null;
  end if;
  execute format('select project_id from public.%I where id = $1', p_kind) into v using try_uuid(p_id);
  return v;
end $$;
revoke execute on function god_subject_project(text, text) from public, anon, authenticated, service_role;

create or replace function god_acts_subject_project() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.subject_project is null then new.subject_project := god_subject_project(new.subject_kind, new.subject_id); end if;
  return new;
end $$;
revoke execute on function god_acts_subject_project() from public, anon, authenticated, service_role;
create trigger god_acts_subject_project before insert on god_acts for each row execute function god_acts_subject_project();

-- the acts already stored: their subject read now (an act whose subject a GOD delete removed names no project)
alter table god_acts disable trigger god_acts_guard;
update god_acts set subject_project = god_subject_project(subject_kind, subject_id) where subject_project is null;
alter table god_acts enable always trigger god_acts_guard;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- an entry's project and its reading form
create or replace function god_entry_project(r god_record) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare e god_record := r; n integer := 0;
begin
  -- a correction is in the project of the entry it corrects (followed back through corrections, each citing an earlier entry)
  while e.entry_kind = 'correction' and e.cites_seq is not null and n < 1000 loop
    select * into e from god_record g where g.seq = e.cites_seq;
    if not found then return null; end if;
    n := n + 1;
  end loop;
  if e.act_id is not null then return (select a.subject_project from god_acts a where a.id = e.act_id); end if;
  if e.entry_kind = 'carried' and e.carried ->> 'table' = 'overrides' then return try_uuid(e.carried -> 'row' ->> 'project_id'); end if;
  return null;
end $$;
revoke execute on function god_entry_project(god_record) from public, anon, authenticated, service_role;

create or replace function god_entry_json(r god_record) returns jsonb
language sql stable security definer set search_path = public set "TimeZone" to 'UTC' as $$
  select jsonb_build_object(
    'seq', r.seq, 'id', r.id, 'entry_kind', r.entry_kind, 'act_id', r.act_id, 'operation', r.operation, 'rule_codes', to_jsonb(r.rule_codes),
    'approver_id', r.approver_id, 'approver', god_actor_name(r.approver_id),
    'holder_id', r.holder_id, 'holder', god_actor_name(r.holder_id), 'holder_kind', r.holder_kind,
    'granter_id', r.granter_id, 'granter', god_actor_name(r.granter_id),
    'occurred_at', r.occurred_at, 'subject_kind', r.subject_kind, 'subject_id', r.subject_id, 'subject_sha256', r.subject_sha256,
    'statement', r.statement, 'statement_sha256', r.statement_sha256, 'before_sha256', r.before_sha256, 'content_gone', r.content_gone,
    'cites_seq', r.cites_seq, 'carried', r.carried, 'project_id', god_entry_project(r),
    'prev_sha256', r.prev_sha256, 'entry_sha256', r.entry_sha256)
$$;
revoke execute on function god_entry_json(god_record) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the readers (REQ-GOD-08; ADR-016 point 6)
create or replace function god_record_view(p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare h record;
begin
  if p_actor is null or not is_current_god(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only the organization owner and a current GOD holder read the whole GOD record.' using errcode = 'P0001';
  end if;
  select * into h from god_record_head();
  return jsonb_build_object('head', jsonb_build_object('seq', h.seq, 'entry_sha256', h.entry_sha256),
    'entries', coalesce((select jsonb_agg(god_entry_json(g) order by g.seq) from god_record g), '[]'::jsonb));
end $$;
revoke execute on function god_record_view(uuid) from public, anon, authenticated;
grant execute on function god_record_view(uuid) to service_role;

create or replace function god_entries_for_project(p_project uuid, p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if p_actor is null or p_project is null or not (is_current_member(p_project, p_actor) or is_current_god(p_actor)) then
    raise exception 'ERR_NOT_FOUND' using errcode = 'P0002';   -- no existence probe (DEC-160), as every project read
  end if;
  return jsonb_build_object('project_id', p_project,
    'entries', coalesce((select jsonb_agg(god_entry_json(g) order by g.seq) from god_record g where god_entry_project(g) = p_project), '[]'::jsonb));
end $$;
revoke execute on function god_entries_for_project(uuid, uuid) from public, anon, authenticated;
grant execute on function god_entries_for_project(uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the check (REQ-GOD-07; ADR-016 point 5)
create or replace function god_record_check(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare h record; v_seq bigint; v_sha text; v_source text; v_backup text; v_rb bigint; v_bb bigint; v_bb_name text; v_bb_bound boolean := false;
  v_bb_reason text := 'backup_not_contained'; v_bb_earlier text; v_bad bigint; v_first bigint; v_reason text;
begin
  p := coalesce(p, '{}'::jsonb);
  if jsonb_typeof(p) <> 'object' then raise exception 'ERR_UNPROCESSABLE: the check takes an object' using errcode = 'P0001'; end if;
  v_source := coalesce(p ->> 'source', 'none');
  if v_source not in ('backup', 'restore', 'none') then
    raise exception 'ERR_UNPROCESSABLE: the anchor''s source is backup, restore or none' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p -> 'anchor') = 'object' then
    if jsonb_typeof(p -> 'anchor' -> 'seq') <> 'number' or (p -> 'anchor' ->> 'seq') !~ '^[0-9]+$' then
      raise exception 'ERR_UNPROCESSABLE: an anchor is a seq of 0 or more with its 64-hex digest, or neither' using errcode = 'P0001';
    end if;
    v_seq := (p -> 'anchor' ->> 'seq')::bigint; v_sha := p -> 'anchor' ->> 'entry_sha256';
  elsif p -> 'anchor' is not null and jsonb_typeof(p -> 'anchor') <> 'null' then
    raise exception 'ERR_UNPROCESSABLE: an anchor is a seq of 0 or more with its 64-hex digest, or neither' using errcode = 'P0001';
  end if;
  if (v_seq is null) <> (v_source = 'none') then
    raise exception 'ERR_UNPROCESSABLE: an anchor names its source, and the source none names no anchor' using errcode = 'P0001';
  end if;
  v_backup := p ->> 'backup';
  if v_backup is not null and v_backup !~ '^[a-z0-9-]{1,64}/[0-9]{8}T[0-9]{9}Z$' then
    raise exception 'ERR_UNPROCESSABLE: a backup is named <identity>/<export id>' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p -> 'restore_break') = 'object' then
    -- a seq is a JSON number of at most 18 digits (review round 5, L-4), so it always reads as a bigint
    if jsonb_typeof(p -> 'restore_break' -> 'seq') is distinct from 'number' or (p -> 'restore_break' ->> 'seq') !~ '^[1-9][0-9]{0,17}$' or p -> 'restore_break' ->> 'reason' is distinct from 'restore_unconfirmed' then
      raise exception 'ERR_UNPROCESSABLE: a restore break names the restore entry''s seq and the reason restore_unconfirmed' using errcode = 'P0001';
    end if;
    v_rb := (p -> 'restore_break' ->> 'seq')::bigint;
  elsif coalesce(jsonb_typeof(p -> 'restore_break'), 'null') <> 'null' then
    raise exception 'ERR_UNPROCESSABLE: a restore break names the restore entry''s seq and the reason restore_unconfirmed' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p -> 'backup_break') = 'object' then
    if jsonb_typeof(p -> 'backup_break' -> 'seq') is distinct from 'number' or (p -> 'backup_break' ->> 'seq') !~ '^[1-9][0-9]{0,17}$' or coalesce(p -> 'backup_break' ->> 'backup', '') !~ '^[a-z0-9-]{1,64}/[0-9]{8}T[0-9]{9}Z$' then
      raise exception 'ERR_UNPROCESSABLE: a backup break names the first entry that differs and the backup <identity>/<export id>' using errcode = 'P0001';
    end if;
    if coalesce(jsonb_typeof(p -> 'backup_break' -> 'bound'), 'boolean') <> 'boolean' then
      raise exception 'ERR_UNPROCESSABLE: a backup break names the first entry that differs and the backup <identity>/<export id>' using errcode = 'P0001';
    end if;
    -- a break where backups go back (review round 4, H1): the later backup's copy lacks an earlier backup's head, which it names
    if coalesce(p -> 'backup_break' ->> 'reason', 'backup_not_contained') not in ('backup_not_contained', 'backup_regressed')
       or (coalesce(p -> 'backup_break' ->> 'reason', '') = 'backup_regressed') <> (coalesce(p -> 'backup_break' ->> 'earlier_backup', '') ~ '^[a-z0-9-]{1,64}/[0-9]{8}T[0-9]{9}Z$')
       or (coalesce(p -> 'backup_break' ->> 'reason', '') <> 'backup_regressed' and p -> 'backup_break' ? 'earlier_backup')
       -- the earlier backup sorts below the later one (review round 5, L-4)
       or (p -> 'backup_break' ->> 'earlier_backup') collate "C" >= (p -> 'backup_break' ->> 'backup') collate "C" then
      raise exception 'ERR_UNPROCESSABLE: a backup break is backup_not_contained, or backup_regressed naming the earlier backup <identity>/<export id>' using errcode = 'P0001';
    end if;
    v_bb := (p -> 'backup_break' ->> 'seq')::bigint; v_bb_name := p -> 'backup_break' ->> 'backup';
    v_bb_bound := coalesce((p -> 'backup_break' ->> 'bound')::boolean, false);
    v_bb_reason := coalesce(p -> 'backup_break' ->> 'reason', 'backup_not_contained'); v_bb_earlier := p -> 'backup_break' ->> 'earlier_backup';
  elsif coalesce(jsonb_typeof(p -> 'backup_break'), 'null') <> 'null' then
    raise exception 'ERR_UNPROCESSABLE: a backup break names the first entry that differs and the backup <identity>/<export id>' using errcode = 'P0001';
  end if;
  if coalesce(jsonb_typeof(p -> 'warnings'), 'null') not in ('null', 'array') or exists (
      select 1 from jsonb_array_elements(case when jsonb_typeof(p -> 'warnings') = 'array' then p -> 'warnings' else '[]'::jsonb end) w
      where jsonb_typeof(w) <> 'object' or (w ->> 'reason') is null
         or (w ->> 'reason') not in ('newest_backup_unusable', 'backup_unusable', 'restore_below_backup', 'retention_pinned', 'backup_not_chain')) then
    raise exception 'ERR_UNPROCESSABLE: the warnings are a list of objects, each with a known reason' using errcode = 'P0001';
  end if;
  v_bad := verify_god_chain(v_seq, v_sha);   -- refuses a malformed digest itself
  v_first := least(v_bad, v_rb, v_bb);
  v_reason := case when v_first is null then null when v_first = v_bad then 'chain' when v_first = v_rb then 'restore_unconfirmed' else v_bb_reason end;
  select * into h from god_record_head();
  return jsonb_build_object(
    'head', jsonb_build_object('seq', h.seq, 'entry_sha256', h.entry_sha256),
    'anchor', case when v_seq is null then null else jsonb_build_object('seq', v_seq, 'entry_sha256', v_sha) end,
    'anchor_source', v_source, 'backup', v_backup,
    'ok', v_first is null, 'first_bad_seq', v_first, 'reason', v_reason)
    || case when v_reason in ('backup_not_contained', 'backup_regressed') then jsonb_build_object('break_backup', v_bb_name) else '{}'::jsonb end
    || case when v_reason = 'backup_regressed' then jsonb_build_object('break_earlier_backup', v_bb_earlier) else '{}'::jsonb end
    -- a backup's own copy of the record could not be read: the first bad entry is at or before this one (review round 3, M2)
    || case when v_reason in ('backup_not_contained', 'backup_regressed') and v_bb_bound and v_first = v_bb then jsonb_build_object('first_bad_seq_bound', v_first) else '{}'::jsonb end
    || case when jsonb_array_length(coalesce(nullif(p -> 'warnings', 'null'::jsonb), '[]'::jsonb)) > 0 then jsonb_build_object('warnings', p -> 'warnings') else '{}'::jsonb end;
end $$;
revoke execute on function god_record_check(jsonb) from public, anon, authenticated;
grant execute on function god_record_check(jsonb) to service_role;

-- every backup of the installation held against the record, in one query over the (seq, entry_sha256) pairs
create or replace function god_record_uncontained(p_heads jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(jsonb_typeof(p_heads), 'null') <> 'array' or exists (select 1 from jsonb_array_elements(p_heads) e
      where jsonb_typeof(e) <> 'object' or jsonb_typeof(e -> 'seq') is distinct from 'number' or (e ->> 'seq') !~ '^[0-9]+$'
         or jsonb_typeof(e -> 'entry_sha256') is distinct from 'string' or (e ->> 'entry_sha256') !~ '^[0-9a-f]{64}$') then
    raise exception 'ERR_UNPROCESSABLE: the heads are a list of a seq of 0 or more with its 64-hex digest' using errcode = 'P0001';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object('seq', x.seq, 'entry_sha256', x.sha,
             'first_bad_seq', case when x.seq = 0 then 1 else least(x.seq, (select coalesce(max(m.seq), 0) + 1 from god_record m)) end)
             order by x.seq, x.sha), '[]'::jsonb)
      from (select distinct (e ->> 'seq')::bigint as seq, e ->> 'entry_sha256' as sha from jsonb_array_elements(p_heads) e) x
      left join god_record g on g.seq = x.seq
     where not (x.seq = 0 and x.sha = repeat('0', 64)) and g.entry_sha256 is distinct from x.sha);
end $$;
revoke execute on function god_record_uncontained(jsonb) from public, anon, authenticated;
grant execute on function god_record_uncontained(jsonb) to service_role;

-- the first entry at which the record differs from a backup's verified copy of it (review round 3, M2)
create or replace function god_record_first_difference(p_entries jsonb) returns bigint
language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(jsonb_typeof(p_entries), 'null') <> 'array' or exists (select 1 from jsonb_array_elements(p_entries) e
      where jsonb_typeof(e) <> 'object' or jsonb_typeof(e -> 'seq') is distinct from 'number' or (e ->> 'seq') !~ '^[1-9][0-9]*$'
         or jsonb_typeof(e -> 'entry_sha256') is distinct from 'string' or (e ->> 'entry_sha256') !~ '^[0-9a-f]{64}$') then
    raise exception 'ERR_UNPROCESSABLE: the entries are a list of a seq of 1 or more with its 64-hex digest' using errcode = 'P0001';
  end if;
  -- the list aggregated once (review round 4, L1): a seq missing from it, or given more than once, differs there
  return (
    with b as (select (e ->> 'seq')::bigint as seq, e ->> 'entry_sha256' as sha from jsonb_array_elements(p_entries) e),
         c as (select seq, count(*) n, min(sha) sha from b group by seq),
         n as (select generate_series(1, coalesce((select max(seq) from b), 0)) as seq)
    select min(n.seq) from n
      left join c on c.seq = n.seq
      left join god_record g on g.seq = n.seq
     where g.entry_sha256 is null or c.n is distinct from 1 or c.sha is distinct from g.entry_sha256);
end $$;
revoke execute on function god_record_first_difference(jsonb) from public, anon, authenticated;
grant execute on function god_record_first_difference(jsonb) to service_role;

-- whether a copy of the record (a backup's god_record file, or the 30-minute export's own snapshot) is a verified chain (review
-- round 5, M1): each row built from its text forms with each column's input function, typed per column (never jsonb_populate_record,
-- which keeps the jsonb column carried as a JSON string and so gives another digest), then held as verify_god_chain holds the record
create or replace function god_record_copy_break(p_rows jsonb) returns bigint
language plpgsql stable security definer set search_path = public set "TimeZone" to 'UTC' set "DateStyle" to 'ISO, YMD' as $$
declare x jsonb; r god_record; v_at bigint; v_expect bigint := 1; v_prev text := repeat('0', 64);
  v_cols constant text[] := array['seq', 'id', 'entry_kind', 'act_id', 'operation', 'rule_codes', 'approver_id', 'holder_id', 'holder_kind',
    'granter_id', 'occurred_at', 'subject_kind', 'subject_id', 'subject_sha256', 'statement_sha256', 'statement', 'before_sha256',
    'content_gone', 'cites_seq', 'carried', 'prev_sha256', 'entry_sha256'];
begin
  if coalesce(jsonb_typeof(p_rows), 'null') <> 'array' or exists (select 1 from jsonb_array_elements(p_rows) e
      where jsonb_typeof(e) <> 'object' or not (e ?& v_cols) or jsonb_typeof(e -> 'seq') <> 'string' or (e ->> 'seq') !~ '^[1-9][0-9]{0,17}$'
         or exists (select 1 from jsonb_each(e) v where jsonb_typeof(v.value) not in ('string', 'null'))) then
    raise exception 'ERR_UNPROCESSABLE: the rows are a list of objects, each with every column of the GOD record as its text form or null, the seq a whole number of 1 or more' using errcode = 'P0001';
  end if;
  begin
    for x in select e from jsonb_array_elements(p_rows) e order by (e ->> 'seq')::bigint loop
      v_at := (x ->> 'seq')::bigint;
      if v_at <> v_expect then return least(v_at, v_expect); end if;                       -- a gap, or a seq given twice
      r.seq := v_at; r.id := (x ->> 'id')::uuid; r.entry_kind := x ->> 'entry_kind'; r.act_id := (x ->> 'act_id')::uuid;
      r.operation := x ->> 'operation'; r.rule_codes := (x ->> 'rule_codes')::text[]; r.approver_id := (x ->> 'approver_id')::uuid;
      r.holder_id := (x ->> 'holder_id')::uuid; r.holder_kind := x ->> 'holder_kind'; r.granter_id := (x ->> 'granter_id')::uuid;
      r.occurred_at := (x ->> 'occurred_at')::timestamptz; r.subject_kind := x ->> 'subject_kind'; r.subject_id := (x ->> 'subject_id')::uuid;
      r.subject_sha256 := x ->> 'subject_sha256'; r.statement_sha256 := x ->> 'statement_sha256'; r.statement := x ->> 'statement';
      r.before_sha256 := x ->> 'before_sha256'; r.content_gone := (x ->> 'content_gone')::boolean; r.cites_seq := (x ->> 'cites_seq')::bigint;
      r.carried := (x ->> 'carried')::jsonb; r.prev_sha256 := x ->> 'prev_sha256'; r.entry_sha256 := x ->> 'entry_sha256';
      if r.prev_sha256 is distinct from v_prev or r.entry_sha256 is distinct from god_entry_sha256(r) then return v_at; end if;
      v_prev := r.entry_sha256;
      v_expect := v_expect + 1;
    end loop;
  exception when data_exception then
    return v_at;                                                                             -- a text form its column's type does not read
  end;
  return null;
end $$;
revoke execute on function god_record_copy_break(jsonb) from public, anon, authenticated;
grant execute on function god_record_copy_break(jsonb) to service_role;

create or replace function god_restore_entries() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('seq', g.seq, 'entry_sha256', g.entry_sha256, 'statement', g.statement,
           'subject_sha256', g.subject_sha256, 'cites_seq', coalesce(g.cites_seq, 0), 'prev_sha256', g.prev_sha256) order by g.seq), '[]'::jsonb)
    from god_record g where g.entry_kind = 'restore'
$$;
revoke execute on function god_restore_entries() from public, anon, authenticated;
grant execute on function god_restore_entries() to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- every export's manifest records the head; the complete archive's the check (REQ-GOD-07)
create or replace function exports_god_record() returns trigger
language plpgsql security definer set search_path = public as $$
declare h record;
begin
  if new.kind = 'project-archive' then
    new.manifest := new.manifest || jsonb_build_object('god_record',
      god_record_check(coalesce(nullif(current_setting('cyberos.god_anchor', true), '')::jsonb, '{"source": "none"}'::jsonb)));
  else
    select * into h from god_record_head();
    new.manifest := new.manifest || jsonb_build_object('god_record',
      jsonb_build_object('head', jsonb_build_object('seq', h.seq, 'entry_sha256', h.entry_sha256)));
  end if;
  new.manifest_sha256 := canonical_sha256(new.manifest);
  return new;
end $$;
revoke execute on function exports_god_record() from public, anon, authenticated, service_role;
create trigger exports_god_record before insert on exports for each row execute function exports_god_record();

create or replace function export_project_archive(p_project uuid, p_actor uuid, p_request_id uuid, p_god_anchor jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('cyberos.god_anchor', coalesce(p_god_anchor, '{"source": "none"}'::jsonb)::text, true);
  return export_project_archive(p_project, p_actor, p_request_id);
end $$;
revoke execute on function export_project_archive(uuid, uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function export_project_archive(uuid, uuid, uuid, jsonb) to service_role;
-- the three-argument archive only through the four-argument one (it runs as definer): no caller archives without the anchor's setting
revoke execute on function export_project_archive(uuid, uuid, uuid) from public, anon, authenticated, service_role;

-- the handoff's digest is the one the trigger stored (AC-53): record_handoff takes it from its insert into exports
do $$
declare v_fn constant regprocedure := 'record_handoff(uuid, text, jsonb, text, text, text, text, uuid, jsonb, jsonb, uuid, uuid)'::regprocedure; v_def text; x record;
begin
  v_def := pg_get_functiondef(v_fn);
  for x in select * from (values
    ($a$v_id uuid; v_prev handoffs;$a$, $a$v_id uuid; v_prev handoffs; v_digest text;$a$),
    ($a$returning id into v_export;$a$, $a$returning id, manifest_sha256 into v_export, v_digest;   -- 0150: the digest the trigger stored$a$),
    ($a$p_previous, p_checkpoint, p_files, canonical_sha256(v_manifest), p_actor, p_request_id)$a$, $a$p_previous, p_checkpoint, p_files, v_digest, p_actor, p_request_id)$a$),
    ($a$'manifest_sha256', canonical_sha256(v_manifest), 'files', jsonb_array_length(p_files))$a$, $a$'manifest_sha256', v_digest, 'files', jsonb_array_length(p_files))$a$))
    as t(anchor, replacement)
  loop
    if (length(v_def) - length(replace(v_def, x.anchor, ''))) / length(x.anchor) <> 1 then
      raise exception '0150: anchor not found exactly once in %: %', v_fn, x.anchor;
    end if;
    v_def := replace(v_def, x.anchor, x.replacement);
  end loop;
  -- what is left of the old digest is the value the insert passes, which the trigger computes again
  if (length(v_def) - length(replace(v_def, 'canonical_sha256(v_manifest)', ''))) / length('canonical_sha256(v_manifest)') <> 1 then
    raise exception '0150: record_handoff still computes a digest other than the insert''s in %', v_fn;
  end if;
  execute v_def;
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;

create or replace function export_god_record(p_actor uuid, p_god_anchor jsonb) returns jsonb
language plpgsql security definer set search_path = public set "TimeZone" to 'UTC' as $$
declare v_id uuid := gen_random_uuid(); v_check jsonb; v_entries jsonb; v_manifest jsonb;
begin
  if p_actor is null or not is_current_god(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only the organization owner and a current GOD holder export the GOD record.' using errcode = 'P0001';
  end if;
  v_check := god_record_check(p_god_anchor);
  select coalesce(jsonb_agg(to_jsonb(g) order by g.seq), '[]'::jsonb) into v_entries from god_record g;
  v_manifest := jsonb_build_object(
    'schemaVersion', '1.0.0', 'kind', 'god-record',
    'export', jsonb_build_object('id', v_id, 'instance', 'cyberos-core', 'actor', p_actor, 'at', now(), 'scope', jsonb_build_object('record', 'god_record', 'complete', true)),
    'records', jsonb_build_array(jsonb_build_object('type', 'god_record', 'id', v_id, 'version', v_check -> 'head' ->> 'entry_sha256',
                                                    'path', 'records/god_record.json', 'sha256', canonical_sha256(v_entries),
                                                    'entries', jsonb_array_length(v_entries))),
    'god_record', v_check,
    'note', 'Every entry as stored, its chain digests included, so the chain can be verified outside the application (REQ-GOD-07).');
  return jsonb_build_object('status', 'exported', 'export_id', v_id, 'manifest', v_manifest, 'manifest_sha256', canonical_sha256(v_manifest),
                            'files', jsonb_build_object('records/god_record.json', v_entries));
end $$;
revoke execute on function export_god_record(uuid, jsonb) from public, anon, authenticated;
grant execute on function export_god_record(uuid, jsonb) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the restore's entry (REQ-GOD-06 kind restore; REQ-GOD-07)
create or replace function record_god_restore(p_backup text, p_manifest_sha256 text, p_head_seq bigint, p_head_sha256 text) returns bigint
language plpgsql security definer set search_path = public as $$
declare h record;
begin
  if p_backup is null or p_backup !~ '^[a-z0-9-]{1,64}/[0-9]{8}T[0-9]{9}Z$' then
    raise exception 'ERR_UNPROCESSABLE: a backup is named <identity>/<export id>' using errcode = 'P0001';
  end if;
  if p_manifest_sha256 is null or p_manifest_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'ERR_UNPROCESSABLE: the backup''s manifest SHA-256 is 64 hex characters' using errcode = 'P0001';
  end if;
  -- the record's lock first, so the head read is the head the entry follows
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));
  select * into h from god_record_head();
  if p_head_seq is null or p_head_sha256 is null or h.seq <> p_head_seq or h.entry_sha256 <> p_head_sha256 then
    raise exception 'ERR_CONFLICT: the GOD record''s head is % (%), not the head the backup''s manifest records', h.seq, h.entry_sha256 using errcode = 'P0001';
  end if;
  return append_god_entry('restore', jsonb_build_object(
    'operation', 'restore', 'subject_kind', 'backup', 'subject_sha256', p_manifest_sha256, 'cites_seq', nullif(p_head_seq, 0),
    'statement', format('Restored from the backup %s (manifest SHA-256 %s), whose newest GOD record entry is %s (%s).',
                        p_backup, p_manifest_sha256, p_head_seq, p_head_sha256)));
end $$;
revoke execute on function record_god_restore(text, text, bigint, text) from public, anon, authenticated, service_role;
