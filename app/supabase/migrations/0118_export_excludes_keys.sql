-- CyberOS SDD — schema v0, part 118: no copy holds a provider key (T-KEYS01-07; spec v0.14 §19 REQ-KEY-08; AC-KEY-03 scan and restore
-- parts; ADR-010 point 6; plan §17 and §6 row KEY-03; DEC-306).
--
-- export_excluded_tables  the one declared list of the tables no copy may hold: provider_keys. The 30-minute recovery export
--                         (export_snapshot), the installer's backup fingerprint (installer/backup.mjs) and the restore's table
--                         comparison (installer/restore-export.mjs, scripts/restore-export.mjs step 2) all read it, so an export, a backup
--                         and a restore agree on the same set of tables, and a restore brings back no key.
-- export_snapshot         as 0091, reading every table of public except those (and their sequences).

create or replace function export_excluded_tables() returns text[]
language sql immutable security definer set search_path = public as $$ select array['provider_keys'] $$;
revoke execute on function export_excluded_tables() from public, anon, authenticated;
grant execute on function export_excluded_tables() to service_role;

create or replace function export_snapshot()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
 SET "TimeZone" TO 'UTC'
 SET "DateStyle" TO 'ISO, YMD'
 SET "IntervalStyle" TO 'postgres'
 SET extra_float_digits TO '1'
 SET bytea_output TO 'hex'
AS $function$
declare
  t record; s record;
  v_tables jsonb[] := '{}'; v_seqs jsonb[] := '{}';
  v_cols jsonb; v_vals text; v_key jsonb; v_order text; v_filter text; v_rows jsonb; v_total bigint; v_kept bigint;
  v_last text; v_called boolean;
begin
  perform maintenance_guard();
  for t in
    select c.oid, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition
       and c.relname <> all(export_excluded_tables())   -- no copy holds a provider key (0118, REQ-KEY-08)
     order by c.relname collate "C"
  loop
    select jsonb_agg(jsonb_build_object('name', a.attname, 'type', format_type(a.atttypid, a.atttypmod)) order by a.attnum),
           string_agg(format('%I::text', a.attname), ', ' order by a.attnum)
      into v_cols, v_vals
      from pg_attribute a
     where a.attrelid = t.oid and a.attnum > 0 and not a.attisdropped and a.attgenerated = '';
    select jsonb_agg(a.attname order by k.ord),
           string_agg(format('%I', a.attname) || case when a.attcollation <> 0 then ' collate "C"' else '' end, ', ' order by k.ord)
      into v_key, v_order
      from pg_index i
      cross join lateral unnest(i.indkey) with ordinality as k(attnum, ord)
      join pg_attribute a on a.attrelid = i.indrelid and a.attnum = k.attnum
     where i.indrelid = t.oid and i.indisprimary;
    if v_order is null then v_order := 'x::text collate "C"'; end if;   -- no primary key: the whole row's text form
    v_filter := case t.relname
      when 'pairing_codes' then 'not (x.used_at is null and x.expires_at > now())'
      when 'request_log' then 'not (x.operation = ''create_pairing_code'' and exists (select 1 from public.pairing_codes p '
                              'where p.code = x.response->>''code'' and p.used_at is null and p.expires_at > now()))'
      else 'true' end;
    execute format('select count(*), count(*) filter (where %s), '
                   'coalesce(jsonb_agg(to_jsonb(array[%s]::text[]) order by %s) filter (where %s), ''[]''::jsonb) from public.%I as x',
                   v_filter, coalesce(v_vals, ''), coalesce(v_order, '1'), v_filter, t.relname)
      into v_total, v_kept, v_rows;
    v_tables := v_tables || jsonb_build_object('name', t.relname, 'columns', coalesce(v_cols, '[]'::jsonb), 'key', v_key,
                                               'rows', v_rows, 'omitted', v_total - v_kept);
  end loop;
  for s in
    select c.relname as seq, tc.relname as tbl, a.attname as col
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      join pg_depend d on d.objid = c.oid and d.classid = 'pg_class'::regclass and d.refclassid = 'pg_class'::regclass and d.deptype in ('a', 'i')
      join pg_class tc on tc.oid = d.refobjid
      join pg_attribute a on a.attrelid = tc.oid and a.attnum = d.refobjsubid
     where n.nspname = 'public' and c.relkind = 'S' and tc.relname <> all(export_excluded_tables())
     order by c.relname collate "C"
  loop
    execute format('select last_value::text, is_called from public.%I', s.seq) into v_last, v_called;
    v_seqs := v_seqs || jsonb_build_object('name', s.seq, 'table', s.tbl, 'column', s.col, 'last_value', v_last, 'is_called', v_called);
  end loop;
  return jsonb_build_object('snapshot_at', now()::text, 'server_version', current_setting('server_version_num'),
                            'tables', to_jsonb(v_tables), 'sequences', to_jsonb(v_seqs));
end $function$;
