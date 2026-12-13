-- CyberOS SDD - schema v0, part 180: every table of schema public a subject (T-GOD03-04; revision v0.29; DEC-427, DEC-429,
-- DEC-430, DEC-507; spec SPEC v0.38 REQ-GOD-05, REQ-GOD-11, AC-GOD-02; ADR-016 point 4; plan §24a and row GOD-02; baseline v0.11
-- D-082).
-- Security-sensitive (access rules): reviewed at high effort. The number is provisional: it takes the next free number at merge.
--
-- The subject model  a GOD read, change and delete name a row by its table and its primary key, of any type. A key of one column is
--                    the column's value as text, as to_jsonb gives it (a uuid in lower case, a number in digits). A key of more
--                    than one column is one JSON object of those columns, in god_canonical_json's form. god_row_id(kind, row)
--                    gives that text from a row; god_key_record(kind, id) reads it back into the typed key; god_key_canonical
--                    gives the canonical text of an id. The act's subject_id is always that canonical text (propose_god_act
--                    and god_subject_digest), so god_set_aside compares it as it is.
-- god_kind_named     names every table of schema public (relkind r or p) that has a primary key, other than god_record. A kind
--                    is a table name of schema public only: any other name (a table of auth or storage, "auth.users") is no
--                    kind, and god_subject_digest and propose_god_act refuse it with core:input_shape.
-- pairing_failures   had no primary key. Its unique index on the minute (at, not null) becomes its primary key, so an act can
--                    name its rows. No data changes.
-- god_read, god_change, god_delete
--                    take the key as text. Their uuid forms go: every caller passes text (god_run_operation passes the act's
--                    subject_id; material_content and use_god_read_act are patched). god_subject_row, god_subject_sha256,
--                    god_applying_act_on, god_dependents, god_delete_files and god_act_subject_lock take the key as text too.
--                    Their uuid forms go, and their callers that hold a uuid pass it as text (admit_user,
--                    queue_inference, god_operation_input). So each has one definition.
-- god_dependents     the walk follows every single-column foreign key to a column of the current row's table, so the rows of a
--                    kind keyed by user_id (service_identities) have their dependents listed. Each dependent's key is its
--                    god_row_id (before, a row with no id or seq column was keyed by its digest).
-- forbid_change      asks god_set_aside with the row's key, so core:record_immutable is settable on a table with no id column:
--                    the journal (trigger journal_immutable, named by its entry number seq), request_log, export_files,
--                    submission_runs and the module declaration tables.
-- god_kind_names     gets the plain names of the kinds that become nameable: the journal, the module tables and the failed
--                    pairing attempts (god.ts GOD_RECORD_KIND_NAMES).
-- The excepted rows of T-GOD03-02 and T-GOD03-03 do not change: god_record is never named, and the pending recovery's columns,
-- the owner-role decisions, a token's created_at and the act's own row refuse in their own triggers.
-- Privileges: the new helper functions are granted to no role. god_read, god_change and god_delete (text) are granted to
-- service_role, as their uuid forms were. A patched function keeps its grants.

-- ---------------------------------------------------------------------------------------------------------------------------------
-- a patch of one function: the anchor is found exactly p_count times, or the migration stops. Dropped at the end of this migration.
create function migration_0180_patch(p_fn text, p_old text, p_new text, p_count int default 1) returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> p_count then
    raise exception '0180: anchor not found exactly % times in %: %', p_count, p_fn, left(p_old, 120);
  end if;
  execute replace(v_def, p_old, p_new);
end $$;


-- ---------------------------------------------------------------------------------------------------------------------------------
-- pairing_failures: its unique minute becomes its primary key
alter table pairing_failures add constraint pairing_failures_minute primary key using index pairing_failures_minute;


-- ---------------------------------------------------------------------------------------------------------------------------------
-- the key of a kind: the columns of the primary key of a table of schema public, in the key's order; null for any other name
create function god_kind_key(p_kind text)
 returns text[]
 language sql
 stable
 set search_path to 'public'
as $function$
  select array_agg(a.attname::text order by k.n)
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    join pg_index i on i.indrelid = c.oid and i.indisprimary
    cross join lateral unnest(i.indkey::int2[]) with ordinality k(attnum, n)
    join pg_attribute a on a.attrelid = c.oid and a.attnum = k.attnum
   where n.nspname = 'public' and c.relname = p_kind and c.relkind in ('r', 'p')
$function$;
revoke execute on function god_kind_key(text) from public, anon, authenticated, service_role;

-- the kinds an act names: every table of schema public with a primary key, other than the GOD record (god.ts
-- GOD_KINDS_NEVER_NAMED; DEC-430). T-GOD03-04: the key is of any type.
create or replace function god_kind_named(p_kind text)
 returns boolean
 language sql
 stable
 set search_path to 'public'
as $function$
  select p_kind is not null and p_kind not in ('god_record')
     and god_kind_key(p_kind) is not null
$function$;

-- a row's id as an act names it: the value of a one-column key, or the canonical JSON object of a key of more columns. Null when
-- the kind has no key, the row lacks a key column or a key value is not of its column's type. The key is read back into its
-- column types and written again in UTC, so a timestamp key (pairing_failures) has one text whatever the session's time zone.
-- Security definer, as every function that runs dynamic SQL (tests/db/module_record_guard.test.ts): it reads no table.
create function god_row_id(p_kind text, p_row jsonb)
 returns text
 language plpgsql
 stable security definer
 set search_path to 'public'
 set timezone to 'UTC'
as $function$
declare v_cols text[] := god_kind_key(p_kind); v jsonb;
begin
  if v_cols is null or p_row is null or jsonb_typeof(p_row) <> 'object' then return null; end if;
  begin
    execute format('select to_jsonb(k) from jsonb_populate_record(null::public.%I, $1) k', p_kind)
      into v using (select jsonb_object_agg(c, p_row->c) from unnest(v_cols) c);
  exception when data_exception then return null;
  end;
  if exists (select 1 from unnest(v_cols) c where coalesce(jsonb_typeof(v->c), 'null') = 'null') then return null; end if;
  if cardinality(v_cols) = 1 then return v->>v_cols[1]; end if;
  return god_canonical_json((select jsonb_object_agg(c, v->c) from unnest(v_cols) c));
end $function$;
revoke execute on function god_row_id(text, jsonb) from public, anon, authenticated, service_role;

-- an id read back into its typed key, as a JSON object of the key's columns (in UTC, as god_row_id): null for a kind no act names,
-- and for an id that is not of the key's shape (a value its column's type does not take; for a key of more columns, anything but
-- one JSON object of exactly those columns)
create function god_key_record(p_kind text, p_id text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
 set timezone to 'UTC'
as $function$
declare v_cols text[]; v_in jsonb; v jsonb;
begin
  if p_id is null or not god_kind_named(p_kind) then return null; end if;
  v_cols := god_kind_key(p_kind);
  if cardinality(v_cols) = 1 then
    v_in := jsonb_build_object(v_cols[1], p_id);
  else
    begin v_in := p_id::jsonb; exception when data_exception then return null; end;
    if jsonb_typeof(v_in) <> 'object'
       or (select array_agg(k order by k) from jsonb_object_keys(v_in) k) is distinct from (select array_agg(c order by c) from unnest(v_cols) c) then
      return null;
    end if;
  end if;
  begin
    execute format('select to_jsonb(k) from jsonb_populate_record(null::public.%I, $1) k', p_kind) into v using v_in;
  exception when data_exception then return null;
  end;
  if exists (select 1 from unnest(v_cols) c where coalesce(jsonb_typeof(v->c), 'null') = 'null') then return null; end if;
  return (select jsonb_object_agg(c, v->c) from unnest(v_cols) c);
end $function$;
revoke execute on function god_key_record(text, text) from public, anon, authenticated, service_role;

-- an id in its canonical form; null when it is not of the key's shape
create function god_key_canonical(p_kind text, p_id text)
 returns text
 language sql
 stable
 set search_path to 'public'
as $function$
  select god_row_id(p_kind, god_key_record(p_kind, p_id))
$function$;
revoke execute on function god_key_canonical(text, text) from public, anon, authenticated, service_role;

-- the condition that matches a row t of the kind to a key record k
create function god_key_match(p_kind text)
 returns text
 language sql
 stable
 set search_path to 'public'
as $function$
  select string_agg(format('t.%I = k.%I', c, c), ' and ' order by n) from unnest(god_kind_key(p_kind)) with ordinality u(c, n)
$function$;
revoke execute on function god_key_match(text) from public, anon, authenticated, service_role;


-- ---------------------------------------------------------------------------------------------------------------------------------
-- god_subject_row and god_subject_sha256: the row by its key of any type. The text forms replace the uuid forms (dropped below,
-- after their callers pass text): one definition of each, so the scans of the snapshot read the one body.
create function god_subject_row(p_kind text, p_id text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare v_key jsonb := god_key_record(p_kind, p_id); v_row jsonb;
begin
  if v_key is null then return null; end if;
  execute format('select to_jsonb(t) from public.%I t, jsonb_populate_record(null::public.%I, $1) k where %s', p_kind, p_kind, god_key_match(p_kind))
    into v_row using v_key;
  return v_row;
end $function$;
revoke execute on function god_subject_row(text, text) from public, anon, authenticated, service_role;


create function god_subject_sha256(p_kind text, p_id text)
 returns text
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare v text; v_key jsonb;
begin
  if not god_kind_named(p_kind) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a GOD act names a record of a declared kind by its id; % is not one', coalesce(p_kind, 'no kind') using errcode = 'P0001';
  end if;
  v_key := god_key_record(p_kind, p_id);
  if v_key is null then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a GOD act names a record of a declared kind by its id, the value of its primary key; a key of more than one column is one JSON object of those columns' using errcode = 'P0001';
  end if;
  execute format('select module_record_sha256(t) from public.%I t, jsonb_populate_record(null::public.%I, $1) k where %s', p_kind, p_kind, god_key_match(p_kind))
    into v using v_key;
  return v;
end $function$;
revoke execute on function god_subject_sha256(text, text) from public, anon, authenticated, service_role;

-- god_operation_input names each record it reads by a uuid argument: a missing or malformed one has no digest, as before
select migration_0180_patch('god_operation_input(text, jsonb)',
$a$god_subject_sha256(r.kind, try_uuid(p_args->>r.arg))$a$,
$a$god_subject_sha256(r.kind, try_uuid(p_args->>r.arg)::text)$a$);
select migration_0180_patch('god_operation_input(text, jsonb, text)',
$a$god_subject_sha256('draft_versions', i)$a$,
$a$god_subject_sha256('draft_versions', i::text)$a$);

-- god_act_subject_sha256: a record of a declared kind by its key of any type
select migration_0180_patch('god_act_subject_sha256(text, text, jsonb)',
$a$  if try_uuid(p_id) is null then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a GOD act names a record of a declared kind by its id' using errcode = 'P0001';
  end if;
  return god_subject_sha256(p_kind, try_uuid(p_id));$a$,
$a$  -- a record of a declared kind by its key of any type (T-GOD03-04); god_subject_sha256 refuses an id of another shape
  return god_subject_sha256(p_kind, p_id::text);$a$);


-- ---------------------------------------------------------------------------------------------------------------------------------
-- god_applying_act_on: the act's subject_id compared as text. The text form replaces the uuid form; its callers pass text.
create function god_applying_act_on(p_operation text, p_kind text, p_id text)
 returns boolean
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select exists (select 1 from god_acts a
                  where a.id = try_uuid(nullif(current_setting('cyberos.god_act', true), '')) and a.state = 'applying'
                    and a.applying_txid = txid_current() and a.operation = p_operation
                    and a.subject_kind = p_kind and a.subject_id = p_id)
$function$;
revoke execute on function god_applying_act_on(text, text, text) from public, anon, authenticated, service_role;

select migration_0180_patch('admit_user(uuid, text, uuid, uuid, text)',
$a$god_applying_act_on('admit_user', 'users', p_user)$a$,
$a$god_applying_act_on('admit_user', 'users', p_user::text)$a$);
select migration_0180_patch('queue_inference(uuid, uuid, text, text, uuid, uuid, uuid)',
$a$god_applying_act_on('queue_inference', 'conversations', p_conversation)$a$,
$a$god_applying_act_on('queue_inference', 'conversations', p_conversation::text)$a$);
drop function god_applying_act_on(text, text, uuid);


-- ---------------------------------------------------------------------------------------------------------------------------------
-- god_subject_project: the project_id of a row named by its key of any type
create or replace function god_subject_project(p_kind text, p_id text)
 returns uuid
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare v uuid; v_key jsonb;
begin
  if p_kind = 'projects' then return try_uuid(p_id); end if;
  if p_kind is null or p_id is null or not exists (
       select 1 from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relname = p_kind and c.relkind in ('r', 'p') and a.attname = 'project_id' and a.attnum > 0
          and not a.attisdropped and a.atttypid = 'uuid'::regtype) then
    return null;
  end if;
  v_key := god_key_record(p_kind, p_id);
  if v_key is null then return null; end if;
  execute format('select t.project_id from public.%I t, jsonb_populate_record(null::public.%I, $1) k where %s', p_kind, p_kind, god_key_match(p_kind))
    into v using v_key;
  return v;
end $function$;


-- ---------------------------------------------------------------------------------------------------------------------------------
-- god_act_subject_lock: the subject's row by its key of any type. The text form replaces the uuid form.
select migration_0180_patch('god_act_subject_lock(text, text, text, uuid, boolean)',
$a$p_kind text, p_id uuid, p_at_approval boolean)$a$,
$a$p_kind text, p_id text, p_at_approval boolean)$a$);
select migration_0180_patch('god_act_subject_lock(text, text, text, text, boolean)',
$a$where p.id in (select ms.project_id from memberships ms where ms.user_id = p_id and ms.effective_to is null)$a$,
$a$where p.id in (select ms.project_id from memberships ms where ms.user_id = try_uuid(p_id) and ms.effective_to is null)$a$);
select migration_0180_patch('god_act_subject_lock(text, text, text, text, boolean)',
$a$    execute format('select 1 from public.%I where id = $1 for ' || case when p_change = 'delete' or p_fn = 'end_admission' then 'update' else 'no key update' end,
                   p_kind) using p_id;$a$,
$a$    -- the row by its key of any type (T-GOD03-04)
    execute format('select 1 from public.%I t, jsonb_populate_record(null::public.%I, $1) k where %s for '
                   || case when p_change = 'delete' or p_fn = 'end_admission' then 'update' else 'no key update' end || ' of t',
                   p_kind, p_kind, god_key_match(p_kind)) using god_key_record(p_kind, p_id);$a$);
select migration_0180_patch('god_act_subject_lock(text, text, text, text, boolean)',
$a$  if p_fn = 'end_admission' and exists (select 1 from memberships ms where ms.user_id = p_id and ms.effective_to is null$a$,
$a$  if p_fn = 'end_admission' and exists (select 1 from memberships ms where ms.user_id = try_uuid(p_id) and ms.effective_to is null$a$);
select migration_0180_patch('approve_god_act(uuid, text, uuid, uuid, text)',
$a$                               case when a.subject_kind not in ('installation', 'job_route') then a.subject_id::uuid end, true);$a$,
$a$                               case when a.subject_kind not in ('installation', 'job_route') then a.subject_id end, true);$a$);
select migration_0180_patch('propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid, text)',
$a$    perform god_act_subject_lock(op.fn, op.change, case when v_table then p_subject_kind end, try_uuid(p_subject_id), false);$a$,
$a$    perform god_act_subject_lock(op.fn, op.change, case when v_table then p_subject_kind end, case when v_table then p_subject_id end, false);$a$);
drop function god_act_subject_lock(text, text, text, uuid, boolean);

-- propose_god_act: a record's id in its canonical form, of any key type (T-GOD03-04)
select migration_0180_patch('propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid, text)',
$a$  if v_table then p_subject_id := coalesce(try_uuid(p_subject_id)::text, p_subject_id); end if;$a$,
$a$  -- T-GOD03-04: a key of any type, in the form god_row_id gives (a key of more columns as one canonical JSON object); an id of
  -- another shape stays as named, and the digest below refuses it with core:input_shape
  if v_table then p_subject_id := coalesce(god_key_canonical(p_subject_kind, p_subject_id), try_uuid(p_subject_id)::text, p_subject_id); end if;$a$);

-- god_subject_digest: a record by its key of any type, answered in its canonical form
select migration_0180_patch('god_subject_digest(text, text, uuid, text, jsonb, text)',
$a$    v_id := try_uuid(p_id)::text;
    v := case when v_id is null then null else god_subject_sha256(p_kind, v_id::uuid) end;$a$,
$a$    -- a record by its primary key of any type, in its canonical form (T-GOD03-04); god_subject_sha256 refuses another shape
    v_id := coalesce(god_key_canonical(p_kind, p_id), p_id);
    v := god_subject_sha256(p_kind, v_id);$a$);


-- ---------------------------------------------------------------------------------------------------------------------------------
-- god_delete_files and god_dependents: the text forms walk every single-column foreign key to a column of the current row's table.
-- The text forms replace the uuid forms.
select migration_0180_patch('god_delete_files(text, uuid)',
$a$god_delete_files(p_kind text, p_id uuid)$a$,
$a$god_delete_files(p_kind text, p_id text)$a$);
select migration_0180_patch('god_delete_files(text, text)',
$a$v_queue jsonb := jsonb_build_array(jsonb_build_object('kind', p_kind, 'id', p_id));$a$,
$a$v_queue jsonb := jsonb_build_array(jsonb_build_object('kind', p_kind, 'row', coalesce(god_subject_row(p_kind, p_id), '{}'::jsonb)));$a$);
select migration_0180_patch('god_delete_files(text, text)',
$a$    for fk in select cl.relname::text as kind, a.attname::text as col
                from pg_constraint c$a$,
$a$    -- every single-column foreign key to a column of the current row's table, of any type (T-GOD03-04): the rows of a kind keyed
    -- by user_id have their dependents, as the rows of a kind keyed by id have
    for fk in select cl.relname::text as kind, a.attname::text as col, ra.attname::text as refcol, format_type(a.atttypid, a.atttypmod) as coltype
                from pg_constraint c$a$);
select migration_0180_patch('god_delete_files(text, text)',
$a$                 and rc.relname = cur->>'kind' and ra.attname = 'id'$a$,
$a$                 and rc.relname = cur->>'kind'$a$);
select migration_0180_patch('god_delete_files(text, text)',
$a$      for r in execute format('select j, sha from (select to_jsonb(t) as j, module_record_sha256(t) as sha from public.%I t where t.%I = $1) x'
                              || ' order by coalesce(j->>''id'', j->>''seq'', sha)', fk.kind, fk.col)
                 using (cur->>'id')::uuid loop
        v_key := coalesce(r.j->>'id', r.j->>'seq', r.sha);$a$,
$a$      if cur->'row'->>fk.refcol is null then continue; end if;
      -- each row keyed as an act names it (god_row_id), else by its digest
      for r in execute format('select j, sha, k from (select to_jsonb(t) as j, module_record_sha256(t) as sha, god_row_id(%L, to_jsonb(t)) as k'
                              || ' from public.%I t where t.%I = $1::%s) x order by coalesce(k, sha)', fk.kind, fk.kind, fk.col, fk.coltype)
                 using cur->'row'->>fk.refcol loop
        v_key := coalesce(r.k, r.sha);$a$);
select migration_0180_patch('god_delete_files(text, text)',
$a$        if god_kind_named(fk.kind) then v_queue := v_queue || jsonb_build_array(jsonb_build_object('kind', fk.kind, 'id', r.j->>'id')); end if;$a$,
$a$        -- the stored files are walked below, from the attachments that name them
        if god_kind_named(fk.kind) and fk.kind <> 'objects' then v_queue := v_queue || jsonb_build_array(jsonb_build_object('kind', fk.kind, 'row', r.j)); end if;$a$);
-- the rows that keep a file and the rows that go with a file: keyed as god_row_id keys them, so god_delete_row and the walk's
-- v_seen agree (a row of another schema, or of a kind with no key, by its digest)
select migration_0180_patch('god_delete_files(text, text)',
$a$                     || ' ''kind'', %L, ''key'', coalesce(to_jsonb(t)->>''id'', to_jsonb(t)->>''seq'', module_record_sha256(t))) as x from %I.%I t where t.%I::text = any($1)'
                     || ' and (%L || '':'' || coalesce(to_jsonb(t)->>''id'', to_jsonb(t)->>''seq'', module_record_sha256(t))) <> all($2)) s',
                     fk.refcol, fk.col, fk.kind, fk.nsp, fk.kind, fk.col, fk.kind)$a$,
$a$                     || ' ''kind'', %L, ''key'', coalesce(case when %L = ''public'' then god_row_id(%L, to_jsonb(t)) end, module_record_sha256(t))) as x'
                     || ' from %I.%I t where t.%I::text = any($1)'
                     || ' and (%L || '':'' || coalesce(case when %L = ''public'' then god_row_id(%L, to_jsonb(t)) end, module_record_sha256(t))) <> all($2)) s',
                     fk.refcol, fk.col, fk.kind, fk.nsp, fk.kind, fk.nsp, fk.kind, fk.col, fk.kind, fk.nsp, fk.kind)$a$);
select migration_0180_patch('god_delete_files(text, text)',
$a$      for r in execute format('select j, sha from (select to_jsonb(t) as j, module_record_sha256(t) as sha from %I.%I t where t.%I::text = $1) x'
                              || ' order by coalesce(j->>''id'', j->>''seq'', sha)', fk.nsp, fk.kind, fk.col)
                 using v_obj.j->>fk.refcol loop
        v_key := coalesce(r.j->>'id', r.j->>'seq', r.sha);$a$,
$a$      for r in execute format('select j, sha, k from (select to_jsonb(t) as j, module_record_sha256(t) as sha,'
                              || ' case when %L = ''public'' then god_row_id(%L, to_jsonb(t)) end as k from %I.%I t where t.%I::text = $1) x'
                              || ' order by coalesce(k, sha)', fk.nsp, fk.kind, fk.nsp, fk.kind, fk.col)
                 using v_obj.j->>fk.refcol loop
        v_key := coalesce(r.k, r.sha);$a$);
select migration_0180_patch('god_delete_files(text, text)',
$a$  v_gone := case when p_kind = 'object_bindings' then array[p_id] else '{}'::uuid[] end$a$,
$a$  v_gone := case when p_kind = 'object_bindings' then array[try_uuid(p_id)] else '{}'::uuid[] end$a$);

drop function god_delete_files(text, uuid);

create function god_dependents(p_kind text, p_id text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
begin
  -- the rows and files a delete removes, as god_delete_files lists them (one definition for the statement and god_delete)
  return god_delete_files(p_kind, p_id)->'removed';
end $function$;
revoke execute on function god_dependents(text, text) from public, anon, authenticated, service_role;

drop function god_dependents(text, uuid);

-- god_delete_row: a dependent by the key god_row_id gave it; a kind with no key by its digest
create or replace function god_delete_row(p_kind text, p_key text)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_key jsonb;
begin
  if god_kind_key(p_kind) is null then
    execute format('delete from public.%I t where module_record_sha256(t) = $1', p_kind) using p_key;
    return;
  end if;
  v_key := god_key_record(p_kind, p_key);
  if v_key is null then
    raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: a dependent of % is not named by its key; nothing changed', p_kind using errcode = 'P0001';
  end if;
  execute format('delete from public.%I t using jsonb_populate_record(null::public.%I, $1) k where %s', p_kind, p_kind, god_key_match(p_kind)) using v_key;
end $function$;

-- god_not_owner_cause: a delete's dependents for a key of any type
select migration_0180_patch('god_not_owner_cause(text, text, text, jsonb)',
$a$  if p_operation = 'god_delete' and v_id is not null and god_kind_named(p_kind) then
    for d in select x from jsonb_array_elements(god_dependents(p_kind, v_id)) x loop$a$,
$a$  if p_operation = 'god_delete' and p_id is not null and god_kind_named(p_kind) then
    for d in select x from jsonb_array_elements(god_dependents(p_kind, p_id)) x loop$a$);

-- god_statement: the dependents and the row for a key of any type
select migration_0180_patch('god_statement(uuid, text, text[], text, text, text, jsonb, uuid, boolean, jsonb)',
$a$    v_plan := god_delete_files(p_kind, v_sid); v_deps := v_plan->'removed';$a$,
$a$    v_plan := god_delete_files(p_kind, p_id); v_deps := v_plan->'removed';$a$);
select migration_0180_patch('god_statement(uuid, text, text[], text, text, text, jsonb, uuid, boolean, jsonb)',
$a$    execute format('select to_jsonb(t) from public.%I t where t.id = $1', p_kind) into v_row using v_sid;$a$,
$a$    v_row := god_subject_row(p_kind, p_id);$a$);


-- ---------------------------------------------------------------------------------------------------------------------------------
-- god_read, god_change and god_delete: the key as text. The uuid forms go.
select migration_0180_patch('god_read(text, uuid, uuid)',
$a$god_read(p_kind text, p_id uuid, p_actor uuid)$a$,
$a$god_read(p_kind text, p_id text, p_actor uuid)$a$);
select migration_0180_patch('god_read(text, text, uuid)',
$a$a.subject_id = p_id::text$a$,
$a$a.subject_id = p_id$a$);
select migration_0180_patch('god_read(text, text, uuid)',
$a$and p_id = any(material_row_ids(j.project_id, j.request))$a$,
$a$and try_uuid(p_id) = any(material_row_ids(j.project_id, j.request))$a$);
drop function god_read(text, uuid, uuid);
revoke execute on function god_read(text, text, uuid) from public, anon, authenticated;
grant execute on function god_read(text, text, uuid) to service_role;
select migration_0180_patch('material_content(uuid, boolean, uuid)',
$a$god_read('draft_versions', p_id, p_actor)$a$,
$a$god_read('draft_versions', p_id::text, p_actor)$a$);
select migration_0180_patch('use_god_read_act(uuid, uuid)',
$a$god_read(a.subject_kind, try_uuid(a.subject_id), p_actor)$a$,
$a$god_read(a.subject_kind, a.subject_id, p_actor)$a$);

select migration_0180_patch('god_change(text, uuid, jsonb, uuid, uuid)',
$a$god_change(p_kind text, p_id uuid, p_fields jsonb, p_actor uuid, p_request_id uuid)$a$,
$a$god_change(p_kind text, p_id text, p_fields jsonb, p_actor uuid, p_request_id uuid)$a$);
select migration_0180_patch('god_change(text, text, jsonb, uuid, uuid)',
$a$declare v_cols text; v_rows int; v_con text; v_tab text;$a$,
$a$declare v_cols text; v_rows int; v_con text; v_tab text; v_sha text;$a$);
select migration_0180_patch('god_change(text, text, jsonb, uuid, uuid)',
$a$    execute format('update public.%I t set (%s) = (select %s from jsonb_populate_record(t, $2) x) where t.id = $1',
                   p_kind, v_cols, (select string_agg(format('x.%I', k), ', ' order by k) from jsonb_object_keys(p_fields) k))
      using p_id, p_fields;$a$,
$a$    -- the row by its key of any type (T-GOD03-04); the digest of the row as it is after the change, also when the key changed
    execute format('update public.%I t set (%s) = (select %s from jsonb_populate_record(t, $2) x) from jsonb_populate_record(null::public.%I, $1) k'
                   || ' where %s returning module_record_sha256(t)',
                   p_kind, v_cols, (select string_agg(format('x.%I', k), ', ' order by k) from jsonb_object_keys(p_fields) k), p_kind, god_key_match(p_kind))
      into v_sha using god_key_record(p_kind, p_id), p_fields;$a$);
select migration_0180_patch('god_change(text, text, jsonb, uuid, uuid)',
$a$'sha256', god_subject_sha256(p_kind, p_id));$a$,
$a$'sha256', v_sha);$a$);
drop function god_change(text, uuid, jsonb, uuid, uuid);
revoke execute on function god_change(text, text, jsonb, uuid, uuid) from public, anon, authenticated;
grant execute on function god_change(text, text, jsonb, uuid, uuid) to service_role;

select migration_0180_patch('god_delete(text, uuid, uuid, uuid)',
$a$god_delete(p_kind text, p_id uuid, p_actor uuid, p_request_id uuid)$a$,
$a$god_delete(p_kind text, p_id text, p_actor uuid, p_request_id uuid)$a$);
select migration_0180_patch('god_delete(text, text, uuid, uuid)',
$a$v_cause := god_not_owner_cause('god_delete', p_kind, p_id::text, '{}'::jsonb);$a$,
$a$v_cause := god_not_owner_cause('god_delete', p_kind, p_id, '{}'::jsonb);$a$);
select migration_0180_patch('god_delete(text, text, uuid, uuid)',
$a$    execute format('delete from public.%I where id = $1', p_kind) using p_id;$a$,
$a$    -- the row by its key of any type (T-GOD03-04)
    execute format('delete from public.%I t using jsonb_populate_record(null::public.%I, $1) k where %s', p_kind, p_kind, god_key_match(p_kind))
      using god_key_record(p_kind, p_id);$a$);
drop function god_delete(text, uuid, uuid, uuid);
revoke execute on function god_delete(text, text, uuid, uuid) from public, anon, authenticated;
grant execute on function god_delete(text, text, uuid, uuid) to service_role;


-- every caller passes text now: the uuid forms go
drop function god_subject_row(text, uuid);
drop function god_subject_sha256(text, uuid);


-- ---------------------------------------------------------------------------------------------------------------------------------
-- forbid_change: the row's key of any type, so core:record_immutable is settable on the journal (journal_immutable) and on every
-- other table with no id column (T-GOD03-04)
select migration_0180_patch('forbid_change()',
$a$v_aside := god_set_aside('core:record_immutable', tg_table_name::text, to_jsonb(old) ->> 'id');$a$,
$a$v_aside := god_set_aside('core:record_immutable', tg_table_name::text, god_row_id(tg_table_name::text, to_jsonb(old)));$a$);


-- ---------------------------------------------------------------------------------------------------------------------------------
-- god_kind_names: the plain names of the kinds that become nameable (god.ts GOD_RECORD_KIND_NAMES)
select migration_0180_patch('god_kind_names()',
$a$    "lessons": "lessons",$a$,
$a$    "journal": "the decision journal",
    "lessons": "lessons",$a$);
select migration_0180_patch('god_kind_names()',
$a$    "module_switches": "module switches",$a$,
$a$    "module_core_writers": "declared writers of module records",
    "module_events": "module record events",
    "module_record_kinds": "record kinds of modules",
    "module_switches": "module switches",$a$);
select migration_0180_patch('god_kind_names()',
$a$    "pairing_codes": "workstation pairing codes",$a$,
$a$    "pairing_codes": "workstation pairing codes",
    "pairing_failures": "failed workstation pairing attempts",$a$);

drop function migration_0180_patch(text, text, text, int);
