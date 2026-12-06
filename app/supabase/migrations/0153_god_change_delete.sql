-- CyberOS SDD - schema v0, part 153: GOD read, change and delete (T-GOD02-05; revision v0.26.5 and v0.26.3, DEC-370; DEC-402;
-- spec section 26 REQ-GOD-05, AC-GOD-02; ADR-016 point 4; plan section 24 rows GOD-02 and 89). The number is provisional: it is
-- taken as the next free one at merge (tasks section 34). It depends on 0148 (the act functions, god_dependents, god_kind_named),
-- 0150 to 0152 (god_set_aside and the guards). Functions it redefines keep their signatures, attributes and grants.
--
-- god_change          changes the named fields of the subject record. It runs only inside the applying act that names that
--                     subject, and calls maintenance_guard() first (DEC-386). The record's own triggers still ask god_set_aside.
-- god_delete          removes the subject record, the records of declared kinds that depend on it, and the files a removed
--                     attachment names that no row outside the delete still names, as god_dependents lists them for the
--                     statement. It runs only inside the applying act and calls maintenance_guard() first. It answers the
--                     storage paths of the removed files, so the caller can remove them from the store.
-- god_read            answers the subject record inside the applying act that names it, or inside the use of an applied read
--                     act in the same transaction (used_txid). Otherwise it answers nothing. Nothing is kept.
-- who is S            god_not_owner_cause answers the cause of god:not_owner, never set aside. propose_god_act refuses the act
--                     with that cause. approve_god_act makes the act stale when a cause came since the proposal. DEC-402 lifts
--                     the interim block: god_owner_record_kinds() keeps god_holders, org_admins and service_credentials. The
--                     users row of S, of a current holder or of an identity is refused. god_change and god_delete also never
--                     touch service_identities, installation_settings or shell_handovers, a users id, or an address other
--                     than the account's own sign-in address. A change of the address alone to that address is allowed on any
--                     person's row. admit_user as an act admits only an auth.users account under its own address.
-- grants              god_change, god_delete and god_read are granted to service_role only, as every declared operation is
--                     (god.ts GOD_OPERATIONS). Each checks its own act first, so a call outside its act changes and answers
--                     nothing. The helpers have no EXECUTE beyond the owner.

-- ---------------------------------------------------------------------------------------------------------------------------------
-- who is S: the refused rows (DEC-370, lifted by DEC-402). god_owner_record_kinds() keeps the kinds no act changes or deletes;
-- god_change_refused_kinds() adds the kinds god_change and god_delete never touch. god_not_owner_cause answers the cause, or null.

create or replace function god_owner_record_kinds() returns text[]
language sql immutable set search_path = public as $$
  select array['god_holders', 'org_admins', 'service_credentials']
$$;
revoke execute on function god_owner_record_kinds() from public, anon, authenticated, service_role;

create or replace function god_change_refused_kinds() returns text[]
language sql immutable set search_path = public as $$
  select array['service_identities', 'installation_settings', 'shell_handovers']
$$;
revoke execute on function god_change_refused_kinds() from public, anon, authenticated, service_role;

-- the users row of S, of a current holder or of an agent or service identity
create or replace function god_is_owner_row(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_user is not null and (
    exists (select 1 from org_admins o where o.user_id = p_user and o.effective_to is null)
    or exists (select 1 from god_holders h where h.user_id = p_user and h.effective_to is null)
    or exists (select 1 from users u where u.id = p_user and u.kind = 'service'))
$$;
revoke execute on function god_is_owner_row(uuid) from public, anon, authenticated, service_role;

-- the account's present sign-in address, lowered and trimmed; null when there is no auth.users account
create or replace function god_sign_in_address(p_user uuid) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  return (select nullif(lower(btrim(coalesce(au.email, ''))), '') from auth.users au where au.id = p_user);
end $$;
revoke execute on function god_sign_in_address(uuid) from public, anon, authenticated, service_role;

-- the cause of god:not_owner for an act, or null (god.ts GOD_NOT_OWNER_CAUSES): asked at proposal, and again at approval, where a
-- cause makes the act stale (revision v0.26.3, DEC-370; DEC-402)
create or replace function god_not_owner_cause(p_operation text, p_kind text, p_id text, p_args jsonb) returns text
language plpgsql stable security definer set search_path = public as $$
declare op record; v_id uuid := try_uuid(p_id); v_fields jsonb := coalesce(p_args->'p_fields', '{}'::jsonb); d jsonb;
        v_addr text;
begin
  select * into op from god_operations() o where o.name = p_operation;
  if op.name is null or op.change not in ('change', 'delete') then
    return null;
  end if;
  if p_kind = any(god_owner_record_kinds()) then return 'holding-record'; end if;
  if p_operation in ('god_change', 'god_delete') then
    if p_kind = 'service_identities' then return 'holding-record'; end if;
    if p_kind = 'installation_settings' then return 'owner-settings'; end if;
    if p_kind = 'shell_handovers' then return 'sign-in-handover'; end if;
  end if;
  -- admit_user as an act admits only an auth.users account, under that account's own address (revision v0.26.3)
  if p_operation = 'admit_user' then
    v_addr := god_sign_in_address(v_id);
    if v_addr is null or lower(btrim(coalesce(p_args->>'p_email', ''))) is distinct from v_addr
       or exists (select 1 from users u where u.id = v_id and lower(btrim(coalesce(u.email, ''))) is distinct from v_addr) then
      return 'admission-account';
    end if;
  end if;
  if p_kind = 'users' and p_operation = 'god_change' then
    if v_fields ? 'id' then return 'user-id'; end if;
    if v_fields ? 'email' then
      v_addr := god_sign_in_address(v_id);
      if v_addr is null or jsonb_typeof(v_fields->'email') <> 'string' or v_fields->>'email' is distinct from v_addr then
        return 'user-email';
      end if;
      -- a change of the email alone, to the account's own address, is allowed on any person's row, S's and a holder's included
      if (select count(*) from jsonb_object_keys(v_fields)) = 1 then return null; end if;
    end if;
  end if;
  if p_kind = 'users' and god_is_owner_row(v_id) then return 'owner-row'; end if;
  -- a delete whose dependents include a refused row
  if p_operation = 'god_delete' and v_id is not null and god_kind_named(p_kind) then
    for d in select x from jsonb_array_elements(god_dependents(p_kind, v_id)) x loop
      if d->>'kind' = any(god_owner_record_kinds() || god_change_refused_kinds())
         or (d->>'kind' = 'users' and god_is_owner_row(try_uuid(d->>'key'))) then
        return 'dependent';
      end if;
    end loop;
  end if;
  return null;
end $$;
revoke execute on function god_not_owner_cause(text, text, text, jsonb) from public, anon, authenticated, service_role;

-- the sentence of a cause raised at proposal (god.ts GOD_NOT_OWNER_CAUSES, tested equal)
create or replace function god_not_owner_cause_text(p_cause text) returns text
language sql immutable set search_path = public as $$
  select case p_cause
    when 'holding-record' then 'A holding, the organization owner''s record and the agents and credentials they name change only through a grant, a revocation, a retirement or the end of an admission, also not by a GOD act.'
    when 'owner-settings' then 'The installation settings hold the first owner''s address and the pending owner recovery, and they are not changed or deleted, also not by a GOD act.'
    when 'sign-in-handover' then 'A sign-in handover starts a session as the person it names, and it is not changed or deleted, also not by a GOD act.'
    when 'owner-row' then 'The record of the organization owner, of a GOD holder or of an agent or service identity is not changed or deleted, except a person''s address to their own sign-in address, also not by a GOD act.'
    when 'user-id' then 'A person''s id is never changed, also not by a GOD act.'
    when 'user-email' then 'A person''s address changes only to that account''s own sign-in address, also not by a GOD act.'
    when 'admission-account' then 'Only a signed-in account is admitted, under that account''s own sign-in address, also not by a GOD act.'
    when 'dependent' then 'This delete would also delete a record that is not changed or deleted, as the statement names it, also not by a GOD act.'
  end
$$;
revoke execute on function god_not_owner_cause_text(text) from public, anon, authenticated, service_role;

-- raises god:not_owner with the cause's sentence, one literal raise per cause, so the schema scan reads each (never set aside)
create or replace function god_raise_not_owner(p_cause text) returns void
language plpgsql immutable set search_path = public as $$
begin
  if p_cause = 'holding-record' then raise exception 'ERR_FORBIDDEN: [god:not_owner] A holding, the organization owner''s record and the agents and credentials they name change only through a grant, a revocation, a retirement or the end of an admission, also not by a GOD act.' using errcode = 'P0001'; end if;
  if p_cause = 'owner-settings' then raise exception 'ERR_FORBIDDEN: [god:not_owner] The installation settings hold the first owner''s address and the pending owner recovery, and they are not changed or deleted, also not by a GOD act.' using errcode = 'P0001'; end if;
  if p_cause = 'sign-in-handover' then raise exception 'ERR_FORBIDDEN: [god:not_owner] A sign-in handover starts a session as the person it names, and it is not changed or deleted, also not by a GOD act.' using errcode = 'P0001'; end if;
  if p_cause = 'owner-row' then raise exception 'ERR_FORBIDDEN: [god:not_owner] The record of the organization owner, of a GOD holder or of an agent or service identity is not changed or deleted, except a person''s address to their own sign-in address, also not by a GOD act.' using errcode = 'P0001'; end if;
  if p_cause = 'user-id' then raise exception 'ERR_FORBIDDEN: [god:not_owner] A person''s id is never changed, also not by a GOD act.' using errcode = 'P0001'; end if;
  if p_cause = 'user-email' then raise exception 'ERR_FORBIDDEN: [god:not_owner] A person''s address changes only to that account''s own sign-in address, also not by a GOD act.' using errcode = 'P0001'; end if;
  if p_cause = 'admission-account' then raise exception 'ERR_FORBIDDEN: [god:not_owner] Only a signed-in account is admitted, under that account''s own sign-in address, also not by a GOD act.' using errcode = 'P0001'; end if;
  if p_cause = 'dependent' then raise exception 'ERR_FORBIDDEN: [god:not_owner] This delete would also delete a record that is not changed or deleted, as the statement names it, also not by a GOD act.' using errcode = 'P0001'; end if;
  raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner grants or revokes GOD, also not by a GOD act.' using errcode = 'P0001';
end $$;
revoke execute on function god_raise_not_owner(text) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the applying act's subject, read by god_change, god_delete and god_read (each runs only inside the act that names its subject)

create or replace function god_applying_act_on(p_operation text, p_kind text, p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from god_acts a
                  where a.id = try_uuid(nullif(current_setting('cyberos.god_act', true), '')) and a.state = 'applying'
                    and a.applying_txid = txid_current() and a.operation = p_operation
                    and a.subject_kind = p_kind and a.subject_id = p_id::text)
$$;
revoke execute on function god_applying_act_on(text, text, uuid) from public, anon, authenticated, service_role;

-- god_change: changes the named fields of the subject record, inside the act that names it (ADR-016 point 4)
create or replace function god_change(p_kind text, p_id uuid, p_fields jsonb, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_cols text; v_cause text; v_rows int;
begin
  perform maintenance_guard();
  if not god_applying_act_on('god_change', p_kind, p_id) then
    raise exception 'ERR_FORBIDDEN: [core:invariant] This would break an internal invariant of the records, which no act changes: god_change runs only inside the GOD act that names its subject' using errcode = 'P0001';
  end if;
  if not god_kind_named(p_kind) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a GOD change names a record of a declared kind' using errcode = 'P0001';
  end if;
  if p_fields is null or jsonb_typeof(p_fields) <> 'object' or p_fields = '{}'::jsonb then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: name the fields to change, at least one' using errcode = 'P0001';
  end if;
  -- the cause is checked at proposal and at approval; here again, so no path changes a refused row
  v_cause := god_not_owner_cause('god_change', p_kind, p_id::text, jsonb_build_object('p_fields', p_fields));
  if v_cause is not null then
    perform god_raise_not_owner(v_cause);
  end if;
  if exists (select 1 from jsonb_object_keys(p_fields) k
              where not exists (select 1 from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
                                 where n.nspname = 'public' and c.relname = p_kind and a.attname = k and a.attnum > 0 and not a.attisdropped
                                   and a.attgenerated = '')) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a field named is not one of the record' using errcode = 'P0001';
  end if;
  select string_agg(format('%I', k), ', ' order by k) into v_cols from jsonb_object_keys(p_fields) k;
  execute format('update public.%I t set (%s) = (select %s from jsonb_populate_record(t, $2) x) where t.id = $1',
                 p_kind, v_cols, (select string_agg(format('x.%I', k), ', ' order by k) from jsonb_object_keys(p_fields) k))
    using p_id, p_fields;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  return jsonb_build_object('status', 'changed', 'kind', p_kind, 'id', p_id, 'sha256', god_subject_sha256(p_kind, p_id));
end $$;
revoke execute on function god_change(text, uuid, jsonb, uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function god_change(text, uuid, jsonb, uuid, uuid) to service_role;   -- declared an operation (god.ts GOD_OPERATIONS); it checks its act itself

-- god_delete: removes the subject record, the records of declared kinds that depend on it and the files a removed attachment names
-- that no row outside the delete still names, with the rows that exist only for such a file, in the order the statement lists them
-- (god_dependents), so what is removed is what the approver approved
create or replace function god_delete(p_kind text, p_id uuid, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_deps jsonb; v_rows jsonb := '[]'::jsonb; v_files jsonb := '[]'::jsonb; d jsonb; v_cause text; v_in_files boolean := false;
        v_n int;
begin
  perform maintenance_guard();
  if not god_applying_act_on('god_delete', p_kind, p_id) then
    raise exception 'ERR_FORBIDDEN: [core:invariant] This would break an internal invariant of the records, which no act changes: god_delete runs only inside the GOD act that names its subject' using errcode = 'P0001';
  end if;
  if not god_kind_named(p_kind) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a GOD delete names a record of a declared kind' using errcode = 'P0001';
  end if;
  v_cause := god_not_owner_cause('god_delete', p_kind, p_id::text, '{}'::jsonb);
  if v_cause is not null then
    perform god_raise_not_owner(v_cause);
  end if;
  v_deps := god_dependents(p_kind, p_id);
  -- the rows the statement lists, so their own rules may be set aside by this act as its subject's are (god_set_aside below)
  perform set_config('cyberos.god_delete_rows', v_deps::text, true);
  -- the records first, deepest last found removed first; the files and the rows that go with them come after every record
  for d in select x from jsonb_array_elements(v_deps) x loop
    if d->>'kind' = 'objects' then v_in_files := true; end if;
    if v_in_files then v_files := v_files || jsonb_build_array(d); else v_rows := jsonb_build_array(d) || v_rows; end if;
  end loop;
  for d in select x from jsonb_array_elements(v_rows) x loop
    perform god_delete_row(d->>'kind', d->>'key');
  end loop;
  execute format('delete from public.%I where id = $1', p_kind) using p_id;
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  -- a file's own rows, then the file
  for d in select x from jsonb_array_elements(v_files) x where x->>'kind' <> 'objects' loop
    perform god_delete_row(d->>'kind', d->>'key');
  end loop;
  for d in select x from jsonb_array_elements(v_files) x where x->>'kind' = 'objects' loop
    delete from objects where storage_path = d->>'key';
  end loop;
  perform set_config('cyberos.god_delete_rows', '', true);
  return jsonb_build_object('status', 'deleted', 'kind', p_kind, 'id', p_id, 'removed', v_deps,
    'files', coalesce((select jsonb_agg(x->>'key') from jsonb_array_elements(v_files) x where x->>'kind' = 'objects'), '[]'::jsonb));
end $$;
revoke execute on function god_delete(text, uuid, uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function god_delete(text, uuid, uuid, uuid) to service_role;   -- declared an operation (god.ts GOD_OPERATIONS); it checks its act itself

-- one row of a dependent kind, named as god_dependents names it: its id, its seq, or the digest of its content
create or replace function god_delete_row(p_kind text, p_key text) returns void
language plpgsql security definer set search_path = public as $$
declare v_has_id boolean; v_has_seq boolean;
begin
  select exists (select 1 from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
                  where n.nspname = 'public' and c.relname = p_kind and a.attname = 'id' and a.attnum > 0 and not a.attisdropped),
         exists (select 1 from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
                  where n.nspname = 'public' and c.relname = p_kind and a.attname = 'seq' and a.attnum > 0 and not a.attisdropped)
    into v_has_id, v_has_seq;
  if v_has_id then
    execute format('delete from public.%I t where t.id::text = $1', p_kind) using p_key;
  elsif v_has_seq then
    execute format('delete from public.%I t where t.seq::text = $1', p_kind) using p_key;
  else
    execute format('delete from public.%I t where module_record_sha256(t) = $1', p_kind) using p_key;
  end if;
end $$;
revoke execute on function god_delete_row(text, text) from public, anon, authenticated, service_role;

-- the subject row as JSON, by its declared kind (no EXECUTE beyond the owner): god_read's one dynamic read, kept out of the functions
-- a route may call, so the maintenance sweep reads god_read as the read it is
create or replace function god_subject_row(p_kind text, p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_row jsonb;
begin
  if not god_kind_named(p_kind) then return null; end if;
  execute format('select to_jsonb(t) from public.%I t where t.id = $1', p_kind) into v_row using p_id;
  return v_row;
end $$;
revoke execute on function god_subject_row(text, uuid) from public, anon, authenticated, service_role;

-- god_read: the subject record, read inside the act that names it (applying) or inside the use of an applied read act in this
-- transaction (used_txid); otherwise nothing. Its result goes only into the answer of the call that applies or uses the act;
-- nothing is kept, and the entry keeps only the subject's digest (review round 2, N3)
create or replace function god_read(p_kind text, p_id uuid, p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_row jsonb; v_act uuid := try_uuid(nullif(current_setting('cyberos.god_act', true), ''));
begin
  if v_act is null or not god_kind_named(p_kind) then return null; end if;
  if not exists (select 1 from god_acts a
                  where a.id = v_act and a.operation = 'god_read' and a.subject_kind = p_kind and a.subject_id = p_id::text
                    and ((a.state = 'applying' and a.applying_txid = txid_current())
                         or (a.state = 'applied' and a.used_txid = txid_current()))) then
    return null;
  end if;
  v_row := god_subject_row(p_kind, p_id);
  if v_row is null then return null; end if;
  return jsonb_build_object('kind', p_kind, 'id', p_id, 'record', v_row, 'sha256', god_subject_sha256(p_kind, p_id));
end $$;
revoke execute on function god_read(text, uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function god_read(text, uuid, uuid) to service_role;   -- declared an operation (god.ts GOD_OPERATIONS); it checks its act itself

-- ---------------------------------------------------------------------------------------------------------------------------------
-- god_set_aside: as 0152 wrote it (the never list from god_never_set_aside(), DEC-403), and for an applying god_delete act a row its statement lists as deleted with the subject counts as
-- the subject (ADR-016 point 4: the delete removes each listed row; question Q8). god_delete names the list for its own transaction;
-- only god_apply_act makes an act applying, so only god_delete reaches this branch. An objects row is matched by its sha256.

create or replace function god_set_aside(p_code text, p_kind text, p_id text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v_act uuid := try_uuid(nullif(current_setting('cyberos.god_act', true), '')); a god_acts; v_rows jsonb;
begin
  if v_act is null or p_code is null or p_kind is null or p_id is null
     or exists (select 1 from god_never_set_aside() n where n.code = p_code)
     or exists (select 1 from god_not_a_rule_codes() n where n.code = p_code) then
    return false;
  end if;
  select * into a from god_acts where id = v_act and state = 'applying' and applying_txid = txid_current() and p_code = any(rule_codes);
  if not found then return false; end if;
  if a.subject_kind = p_kind and a.subject_id = p_id then return true; end if;
  if a.operation = 'god_delete' then
    begin v_rows := nullif(current_setting('cyberos.god_delete_rows', true), '')::jsonb; exception when others then return false; end;
    return coalesce(jsonb_typeof(v_rows) = 'array' and exists (select 1 from jsonb_array_elements(v_rows) x
                     where x->>'kind' = p_kind and (x->>'key' = p_id or (p_kind = 'objects' and x->>'sha256' = p_id))), false);
  end if;
  return false;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the operations a GOD act runs: god_change and god_read join (god.ts GOD_OPERATIONS, tested equal)

CREATE OR REPLACE FUNCTION public.god_operations()
 RETURNS TABLE(name text, fn text, subject_kind text, id_arg text, kind_arg text, change text, effect text, undo text)
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  values
    ('add_catalog_profile', 'add_catalog_profile', 'installation', null, null, 'none',
     'Adds an AI profile to the installation''s catalog, with the inputs below, not yet enabled.',
     'It is not undone by this act: the organization owner disables the profile, as a new record; this one stays.'),
    ('add_member', 'add_member', 'projects', 'p_project', null, 'none',
     'Adds the person named in the inputs as a member of the project named as the subject.',
     'It is not undone by this act: the member is removed later, as a new record; this one stays.'),
    ('admit_user', 'admit_user', 'users', 'p_user', null, 'change',
     'Admits the person named as the subject, under the address given in the inputs.',
     'The record changes in place: the admission is ended by ending it on the Organization screen; the GOD record keeps the fingerprint of what was there before.'),
    ('answer_question', 'answer_question', 'questions', 'p_question', null, 'none',
     'Records the answer below to the clarification question named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('apply_adapter_migration', 'apply_adapter_migration', 'projects', 'p_project', null, 'none',
     'Upgrades the project''s toolkit export, named in the inputs, to the version given, in the project named as the subject.',
     'It is not undone by this act: the upgrade is rolled back, as a new record; this one stays.'),
    ('apply_proposal', 'apply_proposal', 'proposals', 'p_proposal', null, 'change',
     'Applies the proposal named as the subject to its draft, with the content below, as a new draft version.',
     'The record changes in place: the draft keeps every earlier version, and a later save puts other content back; the GOD record keeps the fingerprint of what was there before.'),
    ('appoint_approver', 'appoint_approver', 'projects', 'p_project', null, 'none',
     'Makes the person named in the inputs the approver of the project named as the subject, ending the current approver''s assignment.',
     'It is not undone by this act: another approver is appointed, as a new record; this one stays.'),
    ('ask_question', 'ask_question', 'conversations', 'p_conversation', null, 'none',
     'Adds the question below to the clarification conversation named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('authorize_object_access', 'authorize_object_access', 'projects', 'p_project', null, 'none',
     'Lets the stored file named in the inputs, of the project named as the subject, be read, and records the read.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('bind_attachment', 'bind_attachment', 'object_uploads', 'p_upload', null, 'change',
     'Attaches the stored file of the upload named as the subject, after its size and fingerprint are verified.',
     'The record changes in place: the upload stays bound; the GOD record keeps the fingerprint of what was there before.'),
    ('cancel_inference_job', 'cancel_inference_job', 'inference_jobs', 'p_job', null, 'change',
     'Cancels the AI job named as the subject.',
     'The record changes in place: a cancelled job does not run again; a new request queues a new job; the GOD record keeps the fingerprint of what was there before.'),
    ('cancel_owner_recovery', 'cancel_owner_recovery', 'installation', null, null, 'none',
     'Cancels the pending recovery of the organization owner, named in the inputs by its decision.',
     'It is not undone by this act: a new recovery is started, as a new record; this one stays.'),
    ('create_draft', 'create_draft', 'projects', 'p_project', null, 'none',
     'Creates a draft with the title below in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('create_generation_contract', 'create_generation_contract', 'projects', 'p_project', null, 'none',
     'Freezes a generation contract with the inputs below for the revision named in them, in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('create_inference_request', 'create_inference_request', 'conversations', 'p_conversation', null, 'none',
     'Queues an AI job for the clarification conversation named as the subject, on the AI profile named in the inputs.',
     'It is not undone by this act: the job is cancelled before it runs, as a new record; this one stays.'),
    ('create_package', 'create_package', 'projects', 'p_project', null, 'none',
     'Creates a package with the title below in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('create_pairing_code', 'create_pairing_code', 'users', null, null, 'none',
     'Issues a pairing code for a workstation of the person or identity named as the subject, valid for ten minutes and redeemed once.',
     'It is not undone by this act: an unused code expires after ten minutes, and a workstation paired with it is revoked on its own.'),
    ('create_project', 'create_project', 'installation', null, null, 'none',
     'Creates a project with the name below on the installation, its approver the person named in the inputs.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('create_revision', 'create_revision', 'packages', 'p_package', null, 'none',
     'Creates a revision with the content below in the package named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('declare_contribution', 'declare_contribution', 'package_revisions', 'p_revision', null, 'none',
     'Declares the contribution below to the revision named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('deselect_context', 'deselect_context', 'context_selections', 'p_selection', null, 'change',
     'Removes the selected context named as the subject from its conversation.',
     'The record changes in place: the context is selected again by a new selection; the GOD record keeps the fingerprint of what was there before.'),
    ('designate_evidence_reviewer', 'designate_evidence_reviewer', 'projects', 'p_project', null, 'none',
     'Designates the person named in the inputs as the evidence reviewer of the project named as the subject.',
     'It is not undone by this act: another evidence reviewer is designated, as a new record; this one stays.'),
    ('discard_proposal', 'discard_proposal', 'proposals', 'p_proposal', null, 'change',
     'Discards the proposal named as the subject, so it is never applied.',
     'The record changes in place: a discarded proposal is not applied again; the GOD record keeps the fingerprint of what was there before.'),
    ('end_admission', 'end_admission', 'users', 'p_user', null, 'change',
     'Ends the admission of the person named as the subject, with the reason below, and ends their memberships and roles.',
     'The record changes in place: the person is admitted again on the Organization screen; the GOD record keeps the fingerprint of what was there before.'),
    ('export_project_archive', 'export_project_archive', 'projects', 'p_project', null, 'none',
     'Exports the complete archive of the project named as the subject.',
     'It cannot be undone: the archive made leaves the database with whoever receives it, and its export is recorded.'),
    ('export_review_bundle_delivery', 'export_review_bundle', 'submissions', 'p_subject', null, 'none',
     'Exports the review bundle of the delivered version named as the subject.',
     'It cannot be undone: the bundle made leaves the database with whoever receives it, and its export is recorded.'),
    ('export_review_bundle_revision', 'export_review_bundle', 'package_revisions', 'p_subject', null, 'none',
     'Exports the review bundle of the revision named as the subject.',
     'It cannot be undone: the bundle made leaves the database with whoever receives it, and its export is recorded.'),
    ('export_task_bundle', 'export_task_bundle', 'package_revisions', 'p_revision', null, 'none',
     'Exports the task bundle of the tasks named below, of the revision named as the subject.',
     'It cannot be undone: the bundle made leaves the database with whoever receives it, and its export is recorded.'),
    ('gate1_approve', 'gate1_approve', 'package_revisions', 'p_revision', null, 'none',
     'Records the Gate 1 approval of the revision named as the subject.',
     'A recorded verdict is never changed; it is not undone, and only a later act can add to the record.'),
    ('gate2_accept', 'gate2_accept', 'submissions', 'p_submission', null, 'none',
     'Records the delivery acceptance of the delivered version named as the subject.',
     'A recorded verdict is never changed; it is not undone, and only a later act can add to the record.'),
    ('god_change', 'god_change', null, 'p_id', 'p_kind', 'change',
     'Changes the fields given in the inputs of the subject record, and nothing else of it.',
     'The record changes in place: a later act can change it back; the GOD record keeps the fingerprint of what was there before.'),
    ('god_delete', 'god_delete', null, 'p_id', 'p_kind', 'delete',
     'Deletes the subject record and every record listed below that depends on it.',
     'It cannot be undone in the application: the GOD record keeps only fingerprints, so the content comes back only by restoring a backup made before the act.'),
    ('god_read', 'god_read', null, 'p_id', 'p_kind', 'none',
     'Reads the subject record and returns it only in the answer to the holder and the approver; nothing of it is kept.',
     'Nothing changes: the record is only read, and the GOD record keeps only its fingerprint.'),
    ('import_project_archive', 'import_project_archive', 'projects', 'p_project', null, 'none',
     'Imports the archive below into the project named as the subject, mapping the people as given.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('mark_ready', 'mark_ready', 'package_revisions', 'p_revision', null, 'change',
     'Marks the revision named as the subject ready for Gate 1.',
     'The record changes in place: a ready revision is superseded only by a new revision; the GOD record keeps the fingerprint of what was there before.'),
    ('propose', 'propose', 'conversations', 'p_conversation', null, 'none',
     'Stores the content below as a proposal in the clarification conversation named as the subject, never applied by this act.',
     'It is not undone by this act: the proposal is discarded, as a new record; this one stays.'),
    ('raise_finding', 'raise_finding', 'submissions', 'p_submission', null, 'none',
     'Raises the finding below against the delivered version named as the subject.',
     'It is not undone by this act: the finding is resolved, as a new record; this one stays.'),
    ('reconcile_capability', 'reconcile_capability', 'projects', 'p_project', null, 'none',
     'Records the capability reconciliation below in the project named as the subject, naming the accepted delivered version given.',
     'It is not undone by this act: a later reconciliation of the capability is recorded, as a new record; this one stays.'),
    ('record_assessment', 'record_assessment', 'submissions', 'p_submission', null, 'none',
     'Records the evidence assessment below of the delivered version named as the subject.',
     'It is not undone by this act: a later assessment of the criterion is recorded, as a new record; this one stays.'),
    ('record_assumption', 'record_assumption', 'conversations', 'p_conversation', null, 'none',
     'Records the assumption below in the clarification conversation named as the subject.',
     'It is not undone by this act: its status is set, as a new record; this one stays.'),
    ('record_attestation', 'record_attestation', 'devices', 'p_device', null, 'none',
     'Records the confirmation below of the workstation named as the subject.',
     'It is not undone by this act: the confirmation is revoked, as a new record; this one stays.'),
    ('record_coverage_unit', 'record_coverage_unit', 'projects', 'p_project', null, 'none',
     'Records the source coverage unit below in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_handoff', 'record_handoff', 'package_revisions', 'p_revision', null, 'none',
     'Records a handoff for a coding agent of the tasks below, of the revision named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_independent_review_delivery', 'record_independent_review', 'submissions', 'p_subject', null, 'none',
     'Records the independent review below of the delivered version named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_independent_review_revision', 'record_independent_review', 'package_revisions', 'p_subject', null, 'none',
     'Records the independent review below of the revision named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_lesson', 'record_lesson', 'projects', 'p_project', null, 'none',
     'Records the lesson below in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_migration_dry_run', 'record_migration_dry_run', 'projects', 'p_project', null, 'none',
     'Records the trial run below of a toolkit export upgrade in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_override', 'record_override', 'projects', 'p_project', null, 'none',
     'Records an override of the rule named below on the revision or delivered version named in the inputs, in the project named as the subject.',
     'A recorded override is never changed or deleted; it cannot be undone, and the record keeps it with its rationale.'),
    ('record_projection', 'record_projection', 'package_revisions', 'p_revision', null, 'none',
     'Records the toolkit export below of the revision named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_proof', 'record_proof', 'run_manifests', 'p_run', null, 'none',
     'Records the regeneration proof below for the run named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_release', 'record_release', 'projects', 'p_project', null, 'none',
     'Records the release below in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_review', 'record_review', 'package_revisions', 'p_revision', null, 'none',
     'Records the review below of the revision named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_run_manifest', 'record_run_manifest', 'generation_contracts', 'p_contract', null, 'none',
     'Records the run manifest below under the generation contract named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('record_submission_review', 'record_submission_review', 'submissions', 'p_submission', null, 'none',
     'Records the review below of the delivered version named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('register_service_identity', 'register_service_identity', 'installation', null, null, 'none',
     'Registers the agent identity below on the installation and issues its credential.',
     'It is not undone by this act: the identity is retired, as a new record; this one stays.'),
    ('remove_member', 'remove_member', 'projects', 'p_project', null, 'none',
     'Ends the membership of the person named in the inputs in the project named as the subject.',
     'It is not undone by this act: the person is added again, as a new record; this one stays.'),
    ('remove_member_by_owner', 'remove_member_by_owner', 'projects', 'p_project', null, 'none',
     'Ends, as the organization owner, the membership of the person named in the inputs in the project named as the subject.',
     'It is not undone by this act: the person is added again, as a new record; this one stays.'),
    ('remove_provider_key', 'remove_provider_key', 'profiles', 'p_profile', null, 'none',
     'Removes the AI key named in the inputs from the AI profile named as the subject.',
     'It is not undone by this act: a key is saved again, as a new record; this one stays.'),
    ('report_progress', 'report_progress', 'packages', 'p_package', null, 'none',
     'Records the progress report below in the package named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('resolve_finding', 'resolve_finding', 'findings', 'p_finding', null, 'none',
     'Records the resolution below of the finding named as the subject.',
     'It is not undone by this act: the finding is reopened, as a new record; this one stays.'),
    ('resolve_review_finding', 'resolve_review_finding', 'reviews', 'p_review', null, 'none',
     'Records the resolution below of a finding of the review named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('retire_service_identity', 'retire_service_identity', 'service_identities', 'p_identity', null, 'change',
     'Retires the agent identity named as the subject, ending its credential and any GOD holding.',
     'The record changes in place: a retired identity is not brought back; a new identity is registered; the GOD record keeps the fingerprint of what was there before.'),
    ('revoke_attestation', 'revoke_attestation', 'device_attestations', 'p_attestation', null, 'change',
     'Revokes the workstation confirmation named as the subject.',
     'The record changes in place: the workstation is confirmed again by a new confirmation; the GOD record keeps the fingerprint of what was there before.'),
    ('revoke_device', 'revoke_device', 'devices', 'p_device', null, 'change',
     'Revokes the workstation named as the subject, so its token is refused.',
     'The record changes in place: the workstation is paired again as a new one; the GOD record keeps the fingerprint of what was there before.'),
    ('rollback_adapter_migration', 'rollback_adapter_migration', 'projects', 'p_project', null, 'none',
     'Rolls back the latest toolkit export upgrade named in the inputs, in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('rotate_service_credential', 'rotate_service_credential', 'service_identities', 'p_identity', null, 'change',
     'Ends the credential of the agent identity named as the subject and issues a new one.',
     'The record changes in place: the ended credential is never accepted again; the GOD record keeps the fingerprint of what was there before.'),
    ('run_job', null, 'job_route', null, null, 'none',
     'Lets the agent run the scheduled job named as the subject once, within fifteen minutes of the approval.',
     'A run cannot be undone: what the job sends or writes stays sent or written.'),
    ('save_draft', 'save_draft', 'drafts', 'p_draft', null, 'change',
     'Saves the content below as a new version of the draft named as the subject.',
     'The record changes in place: the draft keeps every earlier version, and a later save puts other content back; the GOD record keeps the fingerprint of what was there before.'),
    ('save_provider_key', 'save_provider_key', 'profiles', 'p_profile', null, 'none',
     'Saves the AI key below for the AI profile named as the subject.',
     'It is not undone by this act: the key is removed, as a new record; this one stays.'),
    ('select_context', 'select_context', 'conversations', 'p_conversation', null, 'none',
     'Selects the context named below for the clarification conversation named as the subject.',
     'It is not undone by this act: the context is removed, as a new record; this one stays.'),
    ('select_project_profile', 'select_project_profile', 'projects', 'p_project', null, 'none',
     'Selects or deselects, as given, the AI profile named in the inputs for the project named as the subject.',
     'It is not undone by this act: the selection is changed again, as a new record; this one stays.'),
    ('set_adapter_config', 'set_adapter_config', 'projects', 'p_project', null, 'none',
     'Sets the toolkit export settings below for the project named as the subject.',
     'It is not undone by this act: the settings are set again, as a new record; this one stays.'),
    ('set_ai_pause', 'set_ai_pause', 'projects', 'p_project', null, 'none',
     'Pauses or resumes, as given, AI work in the project named as the subject.',
     'It is not undone by this act: it is paused or resumed again, as a new record; this one stays.'),
    ('set_assumption_status', 'set_assumption_status', 'assumptions', 'p_assumption', null, 'change',
     'Sets the status below on the assumption named as the subject.',
     'The record changes in place: the status is set again; the GOD record keeps the fingerprint of what was there before.'),
    ('set_authorization', 'set_authorization', 'packages', 'p_package', null, 'none',
     'Sets the external work setting of the package named as the subject to the state below.',
     'It is not undone by this act: the setting is changed again, as a new record; this one stays.'),
    ('set_full_separation', 'set_full_separation', 'installation', null, null, 'none',
     'Turns "Require full separation" on or off for the installation, as given.',
     'It is not undone by this act: it is turned the other way, as a new record; this one stays.'),
    ('set_maintenance', 'set_maintenance', 'installation', null, null, 'none',
     'Starts or ends the installation''s maintenance window, as given, with the reason below.',
     'It is not undone by this act: the window is ended or started again, as a new record; this one stays.'),
    ('set_member_keys', 'set_member_keys', 'profiles', 'p_profile', null, 'none',
     'Allows or stops members'' own AI keys for the AI profile named as the subject, as given.',
     'It is not undone by this act: it is changed again, as a new record; this one stays.'),
    ('set_module_state', 'set_module_state', 'installation', null, null, 'none',
     'Switches the module named below on or off on the installation, as given.',
     'It is not undone by this act: it is switched the other way, as a new record; this one stays.'),
    ('set_notice_setting', 'set_notice_setting', 'users', null, null, 'none',
     'Turns the email notices of the person or identity named as the subject on or off, as given.',
     'It is not undone by this act: it is turned the other way, as a new record; this one stays.'),
    ('set_profile_enabled', 'set_profile_enabled', 'profiles', 'p_profile', null, 'none',
     'Enables or disables, as given, the AI profile named as the subject.',
     'It is not undone by this act: it is enabled or disabled again, as a new record; this one stays.'),
    ('stage_attachment', 'stage_attachment', 'projects', 'p_project', null, 'none',
     'Stages an upload of the stored file described below in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('start_conversation', 'start_conversation', 'projects', 'p_project', null, 'none',
     'Starts a clarification conversation with the intent below in the project named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('submit_delivery', 'submit_delivery', 'packages', 'p_package', null, 'none',
     'Submits the delivered version below for the package named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.')
$function$;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- propose_god_act and approve_god_act ask god_not_owner_cause in place of the interim owner-kinds block

CREATE OR REPLACE FUNCTION public.propose_god_act(p_operation text, p_rule_codes jsonb, p_subject_kind text, p_subject_id text, p_subject_sha256 text, p_args jsonb, p_direction_token_sha256 text, p_session_id text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; op record; v_codes text[]; c text; v_args jsonb := coalesce(p_args, '{}'::jsonb); k text;
        v_sha text; v_kind text; s service_identities; t god_direction_tokens; v_unattended boolean := false; v_statement text;
        v_id uuid; v_ref text; v_owner uuid; v_grant_seq bigint; v_applied jsonb; v_input jsonb; v_fixed jsonb;
        v_table boolean := coalesce(p_subject_kind, '') not in ('installation', 'job_route'); v_cause text;
begin
  perform set_config('cyberos.god_act_fn', 'propose_god_act', true);   -- the act function of this transaction (N6, P3)
  v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;
  -- a record's id in its canonical form (lowercase, hyphenated), so the act, its entry and every comparison with an id read from a
  -- table agree (review round 2, H-b); a job route's path and the installation's id stay as named
  if v_table then p_subject_id := coalesce(try_uuid(p_subject_id)::text, p_subject_id); end if;
  if p_actor is null or not is_current_god(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act.' using errcode = 'P0001';
  end if;
  select * into op from god_operations() o where o.name = p_operation;
  if not found then raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the operation % is not one a GOD act runs', coalesce(p_operation, 'named none') using errcode = 'P0001'; end if;
  -- the rule codes: a set of declared codes, at least one; a code no act sets aside is refused with that code (U-60 A, D-066)
  if p_rule_codes is null or jsonb_typeof(p_rule_codes) <> 'array' or jsonb_array_length(p_rule_codes) = 0
     or exists (select 1 from jsonb_array_elements(p_rule_codes) x where jsonb_typeof(x) <> 'string') then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: name every rule code the act sets aside, at least one' using errcode = 'P0001';
  end if;
  select array_agg(x order by n) into v_codes from (select x, min(n) as n from jsonb_array_elements_text(p_rule_codes) with ordinality e(x, n) group by x) d;
  if cardinality(v_codes) <> jsonb_array_length(p_rule_codes) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a rule code is named once' using errcode = 'P0001';
  end if;
  foreach c in array v_codes loop
    -- the three never-set-aside codes of U-60 A and the record raised as literals with their own code, so the schema scan reads
    -- them (review round 7, M1); every other code of the never list (god_never_set_aside(): god.ts GOD_NEVER_SET_ASIDE and
    -- GOD_STATUS_NEVER_CODES; revision v0.26.7, DEC-403) refused below as one no act sets aside
    if c = 'god:not_owner' then
      raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner grants or revokes GOD, also not by a GOD act.' using errcode = 'P0001';
    elsif c = 'god:statement_not_approved' then
      raise exception 'ERR_FORBIDDEN: [god:statement_not_approved] A GOD act runs only once its approver approves the statement of the risks, naming that statement''s fingerprint.' using errcode = 'P0001';
    elsif c = 'god:god_record_append_only' then
      raise exception 'ERR_FORBIDDEN: [god:god_record_append_only] A GOD record entry is never changed or deleted, also not by a GOD act.' using errcode = 'P0001';
    elsif exists (select 1 from god_never_set_aside() n where n.code = c) then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the rule code % is never set aside by a GOD act', c using errcode = 'P0001';
    end if;
    -- the caller's value after a fixed phrase, so it never takes the error's place (review round 7, L4)
    if not exists (select 1 from god_rule_texts() rt where rt.code = c) then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the rule code % is not declared', c using errcode = 'P0001';
    end if;
  end loop;
  -- the subject: of the operation's kind, its digest as the holder saw it
  if op.subject_kind is not null and p_subject_kind is distinct from op.subject_kind then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the operation % acts on a record of kind %', p_operation, op.subject_kind using errcode = 'P0001';
  end if;
  -- a delete names a record: the installation and a job route are none (review round 1, L2)
  if op.change = 'delete' and p_subject_kind in ('installation', 'job_route') then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the operation % deletes a record; the installation and a scheduled job are no record', p_operation using errcode = 'P0001';
  end if;
  -- who is S (revision v0.26.3, DEC-370; DEC-402): a holding, the owner's record, the agents and credentials they name, the users
  -- row of S, of a holder or of an identity, and for god_change and god_delete the installation settings and the sign-in handovers,
  -- a users id and an address other than the account's own; a delete whose dependents include one. Never set aside.
  v_cause := god_not_owner_cause(p_operation, p_subject_kind, p_subject_id, v_args);
  if v_cause is not null then
    perform god_raise_not_owner(v_cause);
  end if;
  -- an operation on the actor's own record (no id argument on users): its subject is the holder (DEC-385 S2)
  if p_subject_kind = 'users' and op.id_arg is null and p_subject_id is distinct from p_actor::text then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the operation % acts on its actor''s own record; name the holder as its subject', p_operation using errcode = 'P0001';
  end if;
  -- the arguments: the operation's own parameters, never its actor, its request, its subject, its kind or a fixed argument
  if jsonb_typeof(v_args) <> 'object' then raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the arguments are an object' using errcode = 'P0001'; end if;
  select x.fixed into v_fixed from god_operation_extras() x where x.name = p_operation;
  for k in select jsonb_object_keys(v_args) loop
    if k in ('p_actor', 'p_request_id', coalesce(op.id_arg, ''), coalesce(op.kind_arg, '')) or coalesce(v_fixed ? k, false) or op.fn is null
       or not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                       where n.nspname = 'public' and p.proname = op.fn and k = any(p.proargnames)) then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the argument % is not one of %', k, p_operation using errcode = 'P0001';
    end if;
  end loop;
  -- an override names the rule it records among the act's codes (review round 3, L3); record_override checks it again when applied
  if p_operation = 'record_override' and not coalesce(v_args->>'p_rule' = any(v_codes), false) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the rule an override records is among the act''s rule codes' using errcode = 'P0001';
  end if;
  -- the operation's input: its arguments, and each record its effect depends on with its content digest (DEC-385 S2)
  v_input := god_operation_input(p_operation, v_args);
  -- a record of a declared kind is named by its id; the installation by its fixed id; a job route by its path
  v_sha := god_act_subject_sha256(p_subject_kind, p_subject_id, v_input);
  if v_sha is null then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  -- the digest as the holder saw it, for every kind: the installation's that of the act's inputs, a job route's its path's (M1)
  if p_subject_sha256 is distinct from v_sha then
    raise exception 'ERR_STALE: [god:subject_stale] The subject fingerprint does not match the record as it is now. Detail: the subject fingerprint does not match the record as it is now; read it again' using errcode = 'P0001';
  end if;
  -- directed or unattended (REQ-GOD-09): decided by facts the agent cannot set
  select kind into v_kind from users where id = p_actor;
  if v_kind = 'service' then
    select * into s from service_identities where user_id = p_actor;
    v_unattended := s.unattended;
    if v_unattended then
      if p_direction_token_sha256 is not null or p_session_id is not null then
        raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: this identity runs unattended, where no person directs the session; it carries no direction token' using errcode = 'P0001';
      end if;
    else
      select * into t from god_direction_tokens d
       where d.token_sha256 = p_direction_token_sha256 and d.identity = p_actor and d.session_id = p_session_id and d.expires_at > now()
         and is_admitted(d.person);
      if not found then
        raise exception 'ERR_FORBIDDEN: [god:direction_missing] An act of an agent that does not run unattended needs a valid direction token a signed-in person created for this session.' using errcode = 'P0001';
      end if;
    end if;
  elsif p_direction_token_sha256 is not null or p_session_id is not null then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a direction token goes with an act of an agent; a person approves their own act' using errcode = 'P0001';
  end if;
  if v_unattended then perform pg_advisory_xact_lock(hashtextextended('god:record', 0)); end if;   -- the GOD record's lock first
  -- the holding as it is now, under the lock for an act applied here (review round 1, L1)
  v_ref := god_holding_ref(p_actor);
  if v_ref is null then
    raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act.' using errcode = 'P0001';
  end if;
  -- an act applied at once is applied only if it names core:maintenance during an open window: maintenance_guard's own refusal,
  -- before any write (DEC-387)
  if v_unattended and not ('core:maintenance' = any(v_codes)) then perform maintenance_guard(); end if;
  if v_unattended then
    -- the subject's row next, then its digest read again: what the standing statement covers is the record as it is now (M1).
    -- FOR NO KEY UPDATE for any operation but a delete, FOR UPDATE for a delete (review rounds 2, M-A, and 3, L1 and M3)
    if v_table then
      execute format('select 1 from public.%I where id = $1 for ' || case when op.change = 'delete' then 'update' else 'no key update' end,
                     p_subject_kind) using try_uuid(p_subject_id);
    end if;
    v_input := god_operation_input(p_operation, v_args);
    v_sha := god_act_subject_sha256(p_subject_kind, p_subject_id, v_input);
    if v_sha is null then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;   -- deleted between the reads (L-d)
    if v_sha is distinct from p_subject_sha256 then
      raise exception 'ERR_STALE: [god:subject_stale] The subject fingerprint does not match the record as it is now. Detail: the subject fingerprint does not match the record as it is now; read it again' using errcode = 'P0001';
    end if;
  end if;
  v_statement := god_statement(p_actor, p_operation, v_codes, p_subject_kind, p_subject_id, v_sha, v_args, t.person, v_unattended, v_input);
  insert into god_acts (holder, holder_ref, operation, args, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256,
                        direction_token, session_id, directing_user_id, unattended, request_id, operation_input)
    values (p_actor, v_ref, p_operation, v_args, v_codes, p_subject_kind, p_subject_id, v_sha, v_statement,
            encode(sha256(convert_to(v_statement, 'UTF8')), 'hex'), t.id, t.session_id, t.person, v_unattended, p_request_id, v_input)
    returning id into v_id;
  v_resp := jsonb_build_object('status', 'proposed', 'act_id', v_id, 'state', 'proposed', 'operation', p_operation, 'rule_codes', to_jsonb(v_codes),
    'subject_kind', p_subject_kind, 'subject_id', p_subject_id, 'subject_sha256', v_sha, 'statement', v_statement,
    'statement_sha256', encode(sha256(convert_to(v_statement, 'UTF8')), 'hex'),
    'approver_id', case when v_unattended then null else coalesce(t.person, p_actor) end);
  if v_unattended then
    -- applied at once under the standing statement, the organization owner approver of record; the entry cites the grant's entry,
    -- which carries the standing statement and its digest (REQ-GOD-03, REQ-GOD-04)
    select o.user_id into v_owner from org_admins o where o.effective_to is null;
    select max(g.seq) into v_grant_seq from god_record g where g.entry_kind = 'grant' and g.subject_kind = 'god_holders' and g.subject_id::text = v_ref;
    v_applied := god_apply_act(v_id, v_owner, v_grant_seq);
    v_resp := v_resp || (v_applied - 'result');
    perform god_log_and_return(p_request_id, 'propose_god_act', p_actor, v_resp);   -- the operation's result only in this call's answer
    return god_act_fn_done(v_resp || jsonb_build_object('result', v_applied->'result'));
  end if;
  return god_act_fn_done(god_log_and_return(p_request_id, 'propose_god_act', p_actor, v_resp));
end $function$;
CREATE OR REPLACE FUNCTION public.approve_god_act(p_act uuid, p_statement_sha256 text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; a god_acts; op record; v_approver uuid; v_applied jsonb; v_sha text; v_input jsonb;
begin
  perform set_config('cyberos.god_act_fn', 'approve_god_act', true);   -- the act function of this transaction (N6, P3)
  v_resp := replay(p_request_id, 'approve_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));      -- the GOD record's lock first (ADR-016 point 3)
  select * into a from god_acts where id = p_act for update;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  v_approver := coalesce(a.directing_user_id, a.holder);
  -- not the act's holder, approver or S: nothing disclosed (DEC-160), the code in the message only (revision v0.26.7, DEC-399)
  if p_actor is null or (p_actor is distinct from v_approver and p_actor is distinct from a.holder and not is_org_admin(p_actor)) then
    raise exception 'ERR_NOT_FOUND: [god:not_act_party] Only a GOD act''s holder, its approver and the organization owner see the act.' using errcode = 'P0002';
  end if;
  if a.state <> 'proposed' then
    raise exception 'ERR_CONFLICT: [god:act_not_proposed] Only a proposed GOD act is approved or cancelled. Detail: this GOD act is %; only a proposed act is approved', a.state using errcode = 'P0001';
  end if;
  if p_actor is distinct from v_approver or not is_admitted(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:statement_not_approved] A GOD act runs only once its approver approves the statement of the risks, naming that statement''s fingerprint. Its approver approves it, signed in themselves.' using errcode = 'P0001';
  end if;
  if p_statement_sha256 is distinct from a.statement_sha256 then
    raise exception 'ERR_UNPROCESSABLE: [god:statement_not_approved] A GOD act runs only once its approver approves the statement of the risks, naming that statement''s fingerprint. The fingerprint named is not this statement''s.' using errcode = 'P0001';
  end if;
  -- during an open window an act not naming core:maintenance is refused, writing nothing and leaving it proposed (DEC-387)
  if not ('core:maintenance' = any(a.rule_codes)) then perform maintenance_guard(); end if;
  select * into op from god_operations() o where o.name = a.operation;
  -- the subject's row, after the GOD record's lock and the act's (review round 1, M1): FOR UPDATE for a delete, FOR NO KEY UPDATE
  -- for any other operation (review rounds 2, M-A, and 3, L1 and M3); the installation and a job route are no row
  if a.subject_kind not in ('installation', 'job_route') then
    execute format('select 1 from public.%I where id = $1 for ' || case when op.change = 'delete' then 'update' else 'no key update' end,
                   a.subject_kind) using a.subject_id::uuid;
  end if;
  -- the operation's input as it is now: a record it depends on changed since the proposal makes the act stale (DEC-385 S2)
  v_input := god_operation_input(a.operation, a.args);
  v_sha := god_act_subject_sha256(a.subject_kind, a.subject_id, v_input);
  -- the holding, the subject, the operation's input and the statement as they are now (spec section 6, REQ-GOD-05): changed since
  -- the statement, the act is stale and nothing else changes (review rounds 3, M1 and M3, and 4, M-1)
  if god_holding_ref(a.holder) is distinct from a.holder_ref or v_sha is null or v_sha is distinct from a.subject_sha256
     or v_input is distinct from a.operation_input
     or god_not_owner_cause(a.operation, a.subject_kind, a.subject_id, a.args) is not null   -- came under who is S since the proposal (DEC-370)
     or god_statement(a.holder, a.operation, a.rule_codes, a.subject_kind, a.subject_id, v_sha, a.args,
                      a.directing_user_id, a.unattended, v_input) is distinct from a.statement then
    update god_acts set state = 'stale', decided_at = now() where id = p_act;
    return god_act_fn_done(god_log_and_return(p_request_id, 'approve_god_act', p_actor, jsonb_build_object('status', 'stale', 'act_id', p_act,
      'state', 'stale', 'reason', 'statement_stale')));
  end if;
  v_applied := god_apply_act(p_act, p_actor, null);
  perform god_log_and_return(p_request_id, 'approve_god_act', p_actor, v_applied - 'result');   -- the operation's result only in this answer
  return god_act_fn_done(v_applied);
end $function$;
