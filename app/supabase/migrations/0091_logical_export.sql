-- CyberOS SDD — schema v0, part 91: the 30-minute logical export reads the database in one consistent snapshot (T-PLAN02-06;
-- DEC-027, DEC-179; plan section 3.2 "Database: logical export every 30 minutes"; ADR-004; runbook sections 0 and 3).
--
-- export_snapshot   read: every table of schema public, in one statement, so every table is read from the same snapshot
--                   (a STABLE function runs all its queries under the snapshot of the calling statement; nothing written by a
--                   transaction committing meanwhile is seen in one table and missed in another). One object:
--                     snapshot_at   now() of the reading transaction (the recovery point of this export)
--                     server_version
--                     tables        one entry per table, by name: name, columns [{name, type}] in column order (attnum),
--                                   key (primary key columns, null without one), rows (each row an array of the columns'
--                                   text forms, null for NULL, in key order, or by the whole row's text form without a
--                                   key; byte order "C" for collatable columns, so the order does not depend on the
--                                   database's collation), omitted (rows deliberately not
--                                   exported, below)
--                     sequences     the sequences of schema public owned by a table column: name, table, column,
--                                   last_value (text) and is_called, so a restore continues each counter where it was
--                   Text forms are fixed by the function's own settings (UTC, ISO dates, postgres interval style, shortest
--                   exact floats, hex bytea), so the same rows give the same bytes on any server, and a restore that casts
--                   each text form back to its column type reproduces the value (scripts/restore-export.mjs).
--                   Not exported (no secret leaves the database): a pairing code still usable (unused and unexpired; 10 minutes,
--                   single use, 0010/0065) and the request_log response that carries it. After a restore the member issues
--                   a new code. Supabase Auth (schema auth) is not exported: users.id equals the auth user id and users.email
--                   is the identity, which is all a restore needs to re-create the auth users (runbook section 3).
--                   Read-only by construction (a STABLE function refuses any data-changing statement). Its dynamic reads
--                   (EXECUTE) make it a write function by 0060's definition, so it calls maintenance_guard() first like every
--                   other: no export runs while S has recovery in progress (the job also checks before it starts).
-- Service role only: EXECUTE revoked from PUBLIC, anon and authenticated. tests/logical_export.test.ts.

create or replace function export_snapshot() returns jsonb
language plpgsql stable security definer
set search_path = public
set timezone = 'UTC'
set datestyle = 'ISO, YMD'
set intervalstyle = 'postgres'
set extra_float_digits = '1'
set bytea_output = 'hex'
as $$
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
     where n.nspname = 'public' and c.relkind = 'S'
     order by c.relname collate "C"
  loop
    execute format('select last_value::text, is_called from public.%I', s.seq) into v_last, v_called;
    v_seqs := v_seqs || jsonb_build_object('name', s.seq, 'table', s.tbl, 'column', s.col, 'last_value', v_last, 'is_called', v_called);
  end loop;
  return jsonb_build_object('snapshot_at', now()::text, 'server_version', current_setting('server_version_num'),
                            'tables', to_jsonb(v_tables), 'sequences', to_jsonb(v_seqs));
end $$;

revoke execute on function export_snapshot() from public, anon, authenticated;
grant execute on function export_snapshot() to service_role;
