-- CyberOS SDD - schema v0, part 149: the GOD record shown, read and checked (T-GOD02-06; spec SPEC v0.22 section 26 REQ-GOD-06,
-- REQ-GOD-07, REQ-GOD-08, AC-GOD-02 badge part, AC-GOD-03 readers and checks part; ADR-016 points 5 and 6; plan v0.27 section 6 rows
-- GOD-02 and GOD-03, section 24 state rule clause 2; R-56; DEC-248; revision v0.26.4, DEC-376: the nightly job's, the diagnostics' and
-- the 30-minute export's findings computed in application code, so this migration no longer holds their database helpers). The number is provisional: it is taken as the next free one at merge (tasks section 34). It depends on 0146 to
-- 0148, on record_handoff as 0109 left it, on export_task_bundle and export_project_archive (p_project, p_actor, p_request_id) as
-- 0127 left them and on export_review_bundle as 0128 left it (each changed line found exactly once, or the migration stops).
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
-- god_record         the service role's SELECT (revision v0.26.4 reading 3): the nightly job, the installer's diagnostics and the
--                       30-minute export read the rows plainly (every column's text form, ordered by seq) and compute every
--                       finding in application code (app/installer/god-anchor.mjs): each entry's digest, the chain, the backup, copy,
--                       restore and receipt rules. No database function gives them their answer; still append-only for every role.
-- god_record_check      the exports' check of the record (DEC-248 clause 2: the second, deliberate derivation, tested equal to the
--                       application's checkRecord): the GOD record export and the complete project archive pass the input the
--                       application computed (the anchor, its source, the backup it names, the lowest restore break
--                       (restore_unconfirmed or restore_receipt_not_contained), the lowest backup break (backup_not_contained,
--                       backup_regressed naming the earlier backup, or backup_not_held), the warnings, and store_unreadable when the
--                       store could not be read); it runs verify_god_chain against the anchor and answers the head, the anchor, the
--                       first entry that does not match (the lowest of the chain's, the restore's and the backup's) and why, and
--                       echoes the warnings and store_unreadable, so a manifest recording the check never states as clean what the
--                       job warns about. The service role's.
-- exports_god_record    BEFORE INSERT on exports: every export's manifest records the GOD record's head (`god_record.head`); the
--                       complete project archive's also records the check (`god_record` is god_record_check's answer, against the
--                       anchor its route passes in the transaction setting cyberos.god_anchor). The manifest's digest is computed
--                       again over the manifest with that block, so the export row holds the digest of the manifest it holds. The
--                       task bundle, the review bundle and the archive answer from the export row, so their answers carry that
--                       digest; their functions and the handoff's are changed so their request log entries carry it too (below).
-- export_task_bundle, export_review_bundle, export_project_archive (p_project, p_actor, p_request_id) redefined in place (the 0109
--                       way, as record_handoff): each takes the digest the trigger stored (`insert ... returning manifest_sha256`)
--                       and logs it, so the request log's digest is the one the export row, the answer and a retry's answer carry
--                       (F-033: the log holds the export id and the manifest digest; T-GOD02-06 CI fix).
-- record_handoff        redefined in place (the 0109 way: its stored definition, each changed line found exactly once): it takes the
--                       digest the trigger stored (`insert ... returning id, manifest_sha256`) and uses it for handoffs.manifest_sha256
--                       and for its answer, which its request log keeps; handoff_files and package_handoffs read that column.
-- export_project_archive (p_project, p_actor, p_request_id, p_god_anchor) the complete archive with the anchor its route read: sets
--                       cyberos.god_anchor for the transaction and runs the archive as before. The three-argument function is no
--                       longer the service role's: the four-argument one calls it as definer, so no caller archives without an anchor.
-- export_god_record     the GOD record export (`god-record`, the core's): for the owner and the holders, else `[god:not_god_holder]`
--                       with its export sentence; the manifest records the check against the anchor its route read, the file every
--                       entry as stored, so the chain can be verified outside the application. Not stored, not logged: it reads.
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
  v_bb_reason text := 'backup_not_contained'; v_bb_earlier text; v_bad bigint; v_first bigint; v_reason text; v_rb_reason text;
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
    if jsonb_typeof(p -> 'restore_break' -> 'seq') is distinct from 'number' or (p -> 'restore_break' ->> 'seq') !~ '^[1-9][0-9]{0,17}$' or coalesce(p -> 'restore_break' ->> 'reason', '') not in ('restore_unconfirmed', 'restore_receipt_not_contained') then
      raise exception 'ERR_UNPROCESSABLE: a restore break names the restore entry''s seq and the reason restore_unconfirmed or restore_receipt_not_contained' using errcode = 'P0001';
    end if;
    v_rb := (p -> 'restore_break' ->> 'seq')::bigint; v_rb_reason := p -> 'restore_break' ->> 'reason';
  elsif coalesce(jsonb_typeof(p -> 'restore_break'), 'null') <> 'null' then
    raise exception 'ERR_UNPROCESSABLE: a restore break names the restore entry''s seq and the reason restore_unconfirmed or restore_receipt_not_contained' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p -> 'backup_break') = 'object' then
    if jsonb_typeof(p -> 'backup_break' -> 'seq') is distinct from 'number' or (p -> 'backup_break' ->> 'seq') !~ '^[1-9][0-9]{0,17}$' or coalesce(p -> 'backup_break' ->> 'backup', '') !~ '^[a-z0-9-]{1,64}/[0-9]{8}T[0-9]{9}Z$' then
      raise exception 'ERR_UNPROCESSABLE: a backup break names the first entry that differs and the backup <identity>/<export id>' using errcode = 'P0001';
    end if;
    if coalesce(jsonb_typeof(p -> 'backup_break' -> 'bound'), 'boolean') <> 'boolean' then
      raise exception 'ERR_UNPROCESSABLE: a backup break names the first entry that differs and the backup <identity>/<export id>' using errcode = 'P0001';
    end if;
    -- a break where backups go back (review round 4, H1): the later backup's copy lacks an earlier backup's head, which it names
    if coalesce(p -> 'backup_break' ->> 'reason', 'backup_not_contained') not in ('backup_not_contained', 'backup_regressed', 'backup_not_held')
       or (coalesce(p -> 'backup_break' ->> 'reason', '') = 'backup_regressed') <> (coalesce(p -> 'backup_break' ->> 'earlier_backup', '') ~ '^[a-z0-9-]{1,64}/[0-9]{8}T[0-9]{9}Z$')
       or (coalesce(p -> 'backup_break' ->> 'reason', '') <> 'backup_regressed' and p -> 'backup_break' ? 'earlier_backup')
       -- the earlier backup sorts below the later one (review round 5, L-4)
       or (p -> 'backup_break' ->> 'earlier_backup') collate "C" >= (p -> 'backup_break' ->> 'backup') collate "C" then
      raise exception 'ERR_UNPROCESSABLE: a backup break is backup_not_contained, backup_not_held, or backup_regressed naming the earlier backup <identity>/<export id>' using errcode = 'P0001';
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
         or (w ->> 'reason') not in ('newest_backup_unusable', 'backup_unusable', 'restore_below_backup', 'retention_pinned', 'backup_not_chain',
                                     'restore_receipt_superseded', 'anchor_missing')) then
    raise exception 'ERR_UNPROCESSABLE: the warnings are a list of objects, each with a known reason' using errcode = 'P0001';
  end if;
  -- a check that could not read the store reports no backup, restore or receipt rule (reading 11): it names why, and passes no break
  if coalesce(jsonb_typeof(p -> 'store_unreadable'), 'null') not in ('null', 'string')
     or (p ? 'store_unreadable' and jsonb_typeof(p -> 'store_unreadable') = 'string' and (v_rb is not null or v_bb is not null or v_source <> 'none')) then
    raise exception 'ERR_UNPROCESSABLE: store_unreadable is a sentence, with no anchor and no restore or backup break' using errcode = 'P0001';
  end if;
  v_bad := verify_god_chain(v_seq, v_sha);   -- refuses a malformed digest itself
  v_first := least(v_bad, v_rb, v_bb);
  v_reason := case when v_first is null then null when v_first = v_bad then 'chain' when v_first = v_rb then v_rb_reason else v_bb_reason end;
  select * into h from god_record_head();
  return jsonb_build_object(
    'head', jsonb_build_object('seq', h.seq, 'entry_sha256', h.entry_sha256),
    'anchor', case when v_seq is null then null else jsonb_build_object('seq', v_seq, 'entry_sha256', v_sha) end,
    'anchor_source', v_source, 'backup', v_backup,
    'ok', v_first is null, 'first_bad_seq', v_first, 'reason', v_reason)
    || case when v_reason in ('backup_not_contained', 'backup_regressed', 'backup_not_held') then jsonb_build_object('break_backup', v_bb_name) else '{}'::jsonb end
    || case when v_reason = 'backup_regressed' then jsonb_build_object('break_earlier_backup', v_bb_earlier) else '{}'::jsonb end
    -- a backup's own copy of the record could not be read: the first bad entry is at or before this one (review round 3, M2)
    || case when v_reason in ('backup_not_contained', 'backup_regressed', 'backup_not_held') and v_bb_bound and v_first = v_bb then jsonb_build_object('first_bad_seq_bound', v_first) else '{}'::jsonb end
    || case when jsonb_array_length(coalesce(nullif(p -> 'warnings', 'null'::jsonb), '[]'::jsonb)) > 0 then jsonb_build_object('warnings', p -> 'warnings') else '{}'::jsonb end
    || case when jsonb_typeof(p -> 'store_unreadable') = 'string' then jsonb_build_object('store_unreadable', p -> 'store_unreadable') else '{}'::jsonb end;
end $$;
revoke execute on function god_record_check(jsonb) from public, anon, authenticated;
grant execute on function god_record_check(jsonb) to service_role;

-- the plain read of the record for the checks in application code (reading 3); the record stays append-only for every role (0146)
grant select on god_record to service_role;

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
    ($a$returning id into v_export;$a$, $a$returning id, manifest_sha256 into v_export, v_digest;   -- 0149: the digest the trigger stored$a$),
    ($a$p_previous, p_checkpoint, p_files, canonical_sha256(v_manifest), p_actor, p_request_id)$a$, $a$p_previous, p_checkpoint, p_files, v_digest, p_actor, p_request_id)$a$),
    ($a$'manifest_sha256', canonical_sha256(v_manifest), 'files', jsonb_array_length(p_files))$a$, $a$'manifest_sha256', v_digest, 'files', jsonb_array_length(p_files))$a$))
    as t(anchor, replacement)
  loop
    if (length(v_def) - length(replace(v_def, x.anchor, ''))) / length(x.anchor) <> 1 then
      raise exception '0149: anchor not found exactly once in %: %', v_fn, x.anchor;
    end if;
    v_def := replace(v_def, x.anchor, x.replacement);
  end loop;
  -- what is left of the old digest is the value the insert passes, which the trigger computes again
  if (length(v_def) - length(replace(v_def, 'canonical_sha256(v_manifest)', ''))) / length('canonical_sha256(v_manifest)') <> 1 then
    raise exception '0149: record_handoff still computes a digest other than the insert''s in %', v_fn;
  end if;
  execute v_def;
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;

-- the exports' request log keeps the digest the trigger stored (F-033): each export function takes it from its insert into exports
do $$
declare v_fn regprocedure; v_def text; x record;
begin
  foreach v_fn in array array['export_task_bundle(uuid, jsonb, uuid, uuid)'::regprocedure, 'export_review_bundle(text, uuid, uuid, uuid)'::regprocedure,
                              'export_project_archive(uuid, uuid, uuid)'::regprocedure] loop
    v_def := pg_get_functiondef(v_fn);
    for x in select * from (values
      ($a$declare v_resp jsonb;$a$, $a$declare v_resp jsonb; v_digest text;$a$),
      ($a$canonical_sha256(v_manifest), p_request_id, p_actor);$a$, $a$canonical_sha256(v_manifest), p_request_id, p_actor)
    returning manifest_sha256 into v_digest;   -- 0149: the digest the trigger stored$a$),
      ($a$'manifest_sha256', canonical_sha256(v_manifest)));$a$, $a$'manifest_sha256', v_digest));$a$))
      as t(anchor, replacement)
    loop
      if (length(v_def) - length(replace(v_def, x.anchor, ''))) / length(x.anchor) <> 1 then
        raise exception '0149: anchor not found exactly once in %: %', v_fn, x.anchor;
      end if;
      v_def := replace(v_def, x.anchor, x.replacement);
    end loop;
    -- what is left of the old digest is the value the insert passes, which the trigger computes again
    if (length(v_def) - length(replace(v_def, 'canonical_sha256(v_manifest)', ''))) / length('canonical_sha256(v_manifest)') <> 1 then
      raise exception '0149: % still computes a digest other than the insert''s', v_fn;
    end if;
    execute v_def;   -- create or replace keeps each function's grants (the three-argument archive's revoked above)
  end loop;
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
