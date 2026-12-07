-- CyberOS SDD - schema v0, part 157: GOD read, change and delete (T-GOD02-05; revision v0.26.5 and v0.26.3, DEC-370; DEC-402;
-- spec section 26 REQ-GOD-05, AC-GOD-02; ADR-016 point 4; plan section 24 rows GOD-02 and 89). It depends on 0148 (the act
-- functions, god_dependents, god_kind_named), 0150, 0151, 0154 and 0156 (god_set_aside and the guards). The functions that it
-- redefines keep their signatures, attributes and grants. The base merge renumbered it from 0153. It runs after 0152 to 0155 of
-- the app batch. expire_jobs keeps the change of 0154 (REC-AUDIT-006 DB1-7): when it refuses a queued job, it sets completed_at
-- to now().
--
-- god_change          changes the named fields of the subject record. It runs only inside the applying act that names that
--                     subject, and calls maintenance_guard() first (DEC-386). The record's own triggers still ask god_set_aside.
-- god_delete          removes the subject record and the records of declared kinds that depend on it. It also removes each
--                     file that a removed attachment names, when no row outside the delete still names that file.
--                     god_dependents lists these records and files for the statement. It runs only inside the applying act
--                     and calls maintenance_guard() first. It answers the
--                     storage paths of the removed files, so the caller can remove them from the store.
-- god_read            answers the subject record inside the applying act that names it, or inside the use of an applied read
--                     act in the same transaction (used_txid). Inside the use of an applied queue_inference act it answers a
--                     draft_versions row that connector_material names for that act's job. Otherwise it answers nothing.
--                     Nothing is kept.
-- delete's plan       god_delete_files lists the rows and files a delete removes (god_dependents reads it) and each file it keeps,
--                     with the rows that keep it. The statement names both.
-- queue_inference     the identity's queued inference (ADR-016 point 1a; revision v0.26.2, DEC-367 and DEC-368). Its digest is
--                     that of its inputs with the conversation. Its operation_input names each draft_versions row of the material
--                     with its digest, so approval computes them again. In its applying transaction it creates the request and,
--                     for a local job, stores material_sha256 and inference_jobs.queue_act_id. It answers the job id, no material.
--                     It refuses a holder that is not an agent or service identity [god:queue_holder_not_identity], and
--                     propose_god_act refuses that act at proposal with the same code (DEC-422).
-- the claim           connector_claim (the identity's form) uses the queuing act once, reads the material by god_read inside that
--                     use and answers material_text only when its SHA-256 is material_sha256. Else, or when the act cannot be
--                     used, or when the job has no queuing act, the job ends invalid_request and the claim answers none.
--                     expire_jobs ends a lapsed claim of such a job (lease_lapsed_used_act) in place of a requeue.
--                     create_inference_request refuses an identity a local job that needs an attestation
--                     [inference:identity_unattested]. identity_job_unattested is the one rule for that refusal: a local job
--                     that needs an attestation (profile_needs_attestation). The claim, create_inference_request and the
--                     queuing act's digest (needs_attestation) ask it. job_required_tier reads profile_required_tier.
-- the read act        use_god_act and the god_acts trigger accept an applied god_read act that carries a direction token of a
--                     holder of kind service. use_god_read_act uses it, reads the subject again and answers it only when its
--                     digest is the act's subject digest (revision v0.26.3, DEC-370).
-- who is S            god_not_owner_cause answers the cause of god:not_owner, never set aside. propose_god_act refuses the act
--                     with that cause. approve_god_act makes the act stale when a cause came since the proposal. DEC-402 lifts
--                     the interim block: god_owner_record_kinds() keeps god_holders, org_admins and service_credentials. The
--                     users row of S, of a current holder or of an identity is refused. god_change and god_delete also never
--                     touch service_identities, installation_settings or shell_handovers, a users id, or an address other
--                     than the account's own sign-in address. A change of the address alone to that address is allowed on any
--                     person's row. admit_user as an act admits only an auth.users account under its own address.
-- grants              god_change, god_delete, god_read and queue_inference are granted to service_role only, as every declared
--                     operation is (god.ts GOD_OPERATIONS). Each checks its own act first, so a call outside its act changes and
--                     answers nothing. use_god_read_act is granted to service_role only, as an act function the read route calls.
--                     The helpers have no EXECUTE beyond the owner.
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

-- god_read is defined with the identity's queued inference, below

-- ---------------------------------------------------------------------------------------------------------------------------------
-- god_set_aside: as 0156 wrote it (the never list from god_never_set_aside(), DEC-403), and for an applying god_delete act a row its statement lists as deleted with the subject counts as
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
-- the operations a GOD act runs: god_change, god_read and queue_inference join (god.ts GOD_OPERATIONS, tested equal)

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
    ('queue_inference', 'queue_inference', 'conversations', 'p_conversation', null, 'none',
     'Queues an AI job for this agent. The job is for the clarification conversation named as the subject. It runs on the AI profile named in the inputs. For a local job, the agent''s own workstation connector receives the content of the draft versions listed below when it claims the job. For a job on a cloud profile, the server sends that content to the profile''s provider. The project stores the result of the job as a proposal that names this agent. This act does not apply the proposal. The job lives ten minutes from the application of the act, as each job does.',
     'It is not undone by this act: the job is cancelled before it runs, as a new record; this one stays.'),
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
  -- only an agent or service identity queues its job by a GOD act (DEC-422). propose_god_act refuses the act of a person here.
  -- No act stays proposed.
  if p_operation = 'queue_inference' and not is_service_user(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:queue_holder_not_identity] Only an agent or service identity queues an AI job by a GOD act.' using errcode = 'P0001';
  end if;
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
  v_input := god_operation_input(p_operation, v_args, p_subject_id);
  -- a record of a declared kind is named by its id; the installation by its fixed id; a job route by its path
  v_sha := god_act_subject_sha256(p_operation, p_subject_kind, p_subject_id, v_input);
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
    v_input := god_operation_input(p_operation, v_args, p_subject_id);
    v_sha := god_act_subject_sha256(p_operation, p_subject_kind, p_subject_id, v_input);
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
  v_input := god_operation_input(a.operation, a.args, a.subject_id);
  v_sha := god_act_subject_sha256(a.operation, a.subject_kind, a.subject_id, v_input);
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

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the subject digest of a queuing act; the delete's plan with its kept files; the statement naming both


-- ---------------------------------------------------------------------------------------------------------------------------------
-- the identity's queued inference (ADR-016 point 1a; revision v0.26.2, DEC-367, DEC-368): the act's id on the job, the material's
-- rows named once, the material read by god_read inside the use of the queuing act, and the operation queue_inference

-- queue_act_id names the GOD act that queued the job. It has no foreign key, and needs none: god_acts_guard refuses each delete
-- and each truncate of god_acts, so the act stays. An id that names no act fails closed: use_god_act finds no act to use, and the
-- claim ends the job invalid_request. Only queue_inference writes the column, with the id of the act that applies in its transaction.
alter table inference_jobs add column queue_act_id uuid;
-- god_read finds the job of a queuing act by this column
create index inference_jobs_queue_act_id_idx on inference_jobs (queue_act_id) where queue_act_id is not null;

-- the tier a job on a profile needs: the profile's own tier, else T2, the default for protected content (REQ-AI-14). An unknown
-- profile also gives T2, so the answer fails closed. job_required_tier reads this function
create or replace function profile_required_tier(p_profile uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select p.tier from profiles p where p.id = p_profile), 'T2')
$$;
revoke execute on function profile_required_tier(uuid) from public, anon, authenticated, service_role;

-- the one decision that a job on a profile needs an attested workstation (REQ-AI-14). A tier outside T0 to T3 also needs one,
-- so the answer fails closed
create or replace function profile_needs_attestation(p_profile uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select not coalesce(tier_rank(profile_required_tier(p_profile)) < tier_rank('T2'), false)
$$;
revoke execute on function profile_needs_attestation(uuid) from public, anon, authenticated, service_role;

-- the one decision that a job on a profile never runs on an agent or service identity: the job is local (a cloud job is the
-- server's, REQ-KEY-11) and needs an attested workstation, which no attestation of an identity gives. An unknown profile counts as
-- local, so the answer fails closed. The identity's claim, create_inference_request and the queuing act's digest ask this function
create or replace function identity_job_unattested(p_profile uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select p.route_class from profiles p where p.id = p_profile), 'local') <> 'cloud' and profile_needs_attestation(p_profile)
$$;
revoke execute on function identity_job_unattested(uuid) from public, anon, authenticated, service_role;

-- job_required_tier (0029) reads the tier from profile_required_tier: one definition for a job and for its profile
CREATE OR REPLACE FUNCTION public.job_required_tier(p_job uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select profile_required_tier(j.profile_id) from inference_jobs j where j.id = p_job
$function$;

-- the draft_versions rows connector_material names for a request of a project: the source draft's accepted version, then for each
-- selected context its accepted version (null for a context that is no draft, or a version that is not there). One definition for
-- connector_material, for god_read's check of a queuing act and for the queuing act's operation_input (DEC-248 clause 2)
create or replace function material_rows(p_project uuid, p_request jsonb) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'source', (select v.id from draft_versions v
                where v.draft_id = try_uuid(p_request->'source_draft'->>'draft_id') and v.project_id = p_project
                  and v.kind = 'accepted' and v.version = (p_request->'source_draft'->>'version')::integer
                order by v.id limit 1),
    'context', coalesce((select jsonb_agg(case when c->>'ref_type' = 'draft' then
                   to_jsonb((select v.id from draft_versions v
                              where v.draft_id = try_uuid(c->>'ref_id') and v.project_id = p_project
                                and v.kind = 'accepted' and v.content_sha256 = c->>'content_sha256' order by v.version desc limit 1))
                 end order by e.n)
                 from jsonb_array_elements(coalesce(p_request->'selected_context', '[]'::jsonb)) with ordinality e(c, n)), '[]'::jsonb))
$$;
revoke execute on function material_rows(uuid, jsonb) from public, anon, authenticated, service_role;

-- the same rows as one list of ids, source first, each once, no null
create or replace function material_row_ids(p_project uuid, p_request jsonb) returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(x.id order by x.n), '{}'::uuid[]) from (
    select distinct on (r.id) r.id, r.n from (
      select try_uuid(m->>'source') as id, 0::bigint as n from (select material_rows(p_project, p_request) as m) s
      union all
      select try_uuid(e.v #>> '{}'), e.n from (select material_rows(p_project, p_request) as m) s,
             jsonb_array_elements(s.m->'context') with ordinality e(v, n)) r
    where r.id is not null order by r.id, r.n) x
$$;
revoke execute on function material_row_ids(uuid, jsonb) from public, anon, authenticated, service_role;

-- the request create_inference_request would put on a job of the conversation now: its project, its draft's current version and
-- its live context selections, in the order create_inference_request reads them (the queuing act's operation_input)
create or replace function conversation_material_request(p_conversation uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('project_id', c.project_id,
    'source_draft', jsonb_build_object('draft_id', c.draft_id, 'version', d.current_version),
    'selected_context', coalesce((select jsonb_agg(jsonb_build_object('ref_type', s.ref_type, 'ref_id', s.ref_id, 'content_sha256', s.content_sha256)
                                                   order by s.created_at)
                                    from context_selections s where s.conversation_id = c.id and s.removed_at is null), '[]'::jsonb))
    from conversations c left join drafts d on d.id = c.draft_id where c.id = p_conversation
$$;
revoke execute on function conversation_material_request(uuid) from public, anon, authenticated, service_role;

-- one row's content for the material: read from its table, or by god_read inside the use of the queuing act (ADR-016 point 4)
create or replace function material_content(p_id uuid, p_read boolean, p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if p_id is null then return null; end if;
  if p_read then return god_read('draft_versions', p_id, p_actor)->'record'->'content'; end if;
  return (select v.content from draft_versions v where v.id = p_id);
end $$;
revoke execute on function material_content(uuid, boolean, uuid) from public, anon, authenticated, service_role;

-- a job's material, as connector_material answers it: read from the tables, or by god_read (p_read) inside the use of its queuing act
create or replace function connector_material_from(p_job uuid, p_read boolean, p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare j inference_jobs; v_rows jsonb; v_ctx jsonb;
begin
  select * into j from inference_jobs where id = p_job;
  if not found then return null; end if;
  v_rows := material_rows(j.project_id, j.request);
  select coalesce(jsonb_agg(jsonb_build_object('ref_type', c->>'ref_type', 'ref_id', c->>'ref_id', 'content_sha256', c->>'content_sha256',
           'content', case when c->>'ref_type' = 'draft' then material_content(try_uuid((v_rows->'context')->>((e.n - 1)::integer)), p_read, p_actor) end)
           order by e.n), '[]'::jsonb)
    into v_ctx from jsonb_array_elements(coalesce(j.request->'selected_context', '[]'::jsonb)) with ordinality e(c, n);
  return jsonb_build_object('source_draft', material_content(try_uuid(v_rows->>'source'), p_read, p_actor), 'selected_context', v_ctx);
end $$;
revoke execute on function connector_material_from(uuid, boolean, uuid) from public, anon, authenticated, service_role;

-- the material's exact JSON text (god_canonical_json: keys in byte order, no whitespace) and the SHA-256 of its UTF-8 bytes
create or replace function material_text_sha256(p_text text) returns text
language sql immutable set search_path = public as $$
  select encode(sha256(convert_to(p_text, 'UTF8')), 'hex')
$$;
revoke execute on function material_text_sha256(text) from public, anon, authenticated, service_role;

-- the queuing act's subject digest: the SHA-256 of its inputs (conversation, profile, operation, prompt version and the queue
-- command's request id) in the canonical form; any other operation's as before (ADR-016 point 1a)
create or replace function god_act_subject_sha256(p_operation text, p_kind text, p_id text, p_input jsonb) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if p_operation = 'queue_inference' and p_kind = 'conversations' and try_uuid(p_id) is not null then
    if not exists (select 1 from conversations c where c.id = try_uuid(p_id)) then return null; end if;
    return encode(sha256(convert_to(god_canonical_json(coalesce(p_input->'inputs', '{}'::jsonb)
                                                       || jsonb_build_object('p_conversation', try_uuid(p_id))), 'UTF8')), 'hex');
  end if;
  return god_act_subject_sha256(p_kind, p_id, p_input);
end $$;
revoke execute on function god_act_subject_sha256(text, text, text, jsonb) from public, anon, authenticated, service_role;

-- the operation's input with the subject: for queue_inference, each draft_versions row the job's material will name, with its
-- digest, so the statement lists them, approve_god_act computes them again (stale on a difference) and the entry keeps the
-- statement that names them, taken at application (ADR-016 point 1a)
create or replace function god_operation_input(p_operation text, p_args jsonb, p_subject_id text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb := god_operation_input(p_operation, p_args); v_req jsonb; i uuid;
begin
  if p_operation = 'queue_inference' and try_uuid(p_subject_id) is not null then
    v_req := conversation_material_request(try_uuid(p_subject_id));
    if v_req is not null then
      foreach i in array material_row_ids(try_uuid(v_req->>'project_id'), v_req) loop
        v := jsonb_set(v, '{reads}', (v->'reads') || jsonb_build_array(jsonb_build_object('arg', 'material', 'kind', 'draft_versions', 'id', i,
                                                                                         'sha256', god_subject_sha256('draft_versions', i))));
      end loop;
    end if;
  end if;
  return v;
end $$;
revoke execute on function god_operation_input(text, jsonb, text) from public, anon, authenticated, service_role;

-- queue_inference: inside the applying act that names the conversation, creates the request as create_inference_request does (its
-- membership refusal, and inference:identity_unattested, set aside by the act's codes) and, for a local job, stores the SHA-256 of
-- the material's exact JSON text and the act's id on the job. It answers the job's id and no material; a cloud job gets none ever
create or replace function queue_inference(p_conversation uuid, p_profile uuid, p_operation text, p_prompt_version text, p_queue_request_id uuid,
                                           p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_job uuid; v_act uuid := try_uuid(nullif(current_setting('cyberos.god_act', true), ''));
begin
  perform maintenance_guard();
  if not god_applying_act_on('queue_inference', 'conversations', p_conversation) then
    raise exception 'ERR_FORBIDDEN: [core:invariant] This would break an internal invariant of the records, which no act changes: queue_inference runs only inside the GOD act that names its conversation' using errcode = 'P0001';
  end if;
  if p_queue_request_id is null then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: name the request id the queue command gives' using errcode = 'P0001';
  end if;
  -- only an agent or service identity queues its job by this act (DEC-422). A person makes the request as a member, with no act
  if not is_service_user(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:queue_holder_not_identity] Only an agent or service identity queues an AI job by a GOD act.' using errcode = 'P0001';
  end if;
  v_resp := create_inference_request(p_conversation, p_profile, p_operation, p_prompt_version, p_actor, p_request_id);
  v_job := try_uuid(v_resp->>'job_id');
  if v_resp->>'status' = 'queued'
     and not exists (select 1 from inference_jobs j join profiles p on p.id = j.profile_id where j.id = v_job and p.route_class = 'cloud') then
    update inference_jobs set material_sha256 = material_text_sha256(god_canonical_json(connector_material_from(v_job, false, null))),
                              queue_act_id = v_act
     where id = v_job;
  end if;
  return jsonb_build_object('status', v_resp->>'status', 'reason', v_resp->'reason', 'job_id', v_job, 'queue_request_id', p_queue_request_id);
end $$;
revoke execute on function queue_inference(uuid, uuid, text, text, uuid, uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function queue_inference(uuid, uuid, text, text, uuid, uuid, uuid) to service_role;   -- declared an operation (god.ts GOD_OPERATIONS); it checks its act itself

-- the directed read act used at the identity's next request on it (POST /api/v1/god/acts/{id}/read; revision v0.26.3, DEC-370):
-- the act used once by use_god_act, the subject read again inside that use, returned only when its digest is the act's subject
-- digest. A digest that differs answers god:act_not_usable with nothing returned, and the act stays used. Nothing is kept
create or replace function use_god_read_act(p_act uuid, p_actor uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a god_acts; v jsonb;
begin
  select * into a from god_acts where id = p_act;
  -- an unknown act, or an act of another operation, answers as an act that cannot be used, so nothing tells them apart
  if not found or a.operation <> 'god_read' then
    raise exception 'ERR_FORBIDDEN: [god:act_not_usable] This GOD act cannot be used here: it is not applied, already used, too old, of another holder or subject, or its holder is no longer a current GOD holder.'
      using errcode = 'P0001';
  end if;
  perform use_god_act(p_act, 'god_read', a.subject_kind, a.subject_id, p_actor);
  v := god_read(a.subject_kind, try_uuid(a.subject_id), p_actor);
  perform set_config('cyberos.god_act', '', true);
  if v is null or v->>'sha256' is distinct from a.subject_sha256 then
    return jsonb_build_object('status', 'refused', 'reason', 'god:act_not_usable', 'act_id', p_act);
  end if;
  return jsonb_build_object('status', 'read', 'act_id', p_act, 'kind', a.subject_kind, 'id', a.subject_id, 'record', v->'record', 'sha256', v->>'sha256');
end $$;
revoke execute on function use_god_read_act(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function use_god_read_act(uuid, uuid) to service_role;

-- god_read: the subject record inside the act that names it (applying), or inside the use of an applied directed read act in this
-- transaction (used_txid); or, inside the use of an applied queue_inference act in this transaction, a draft_versions row the
-- material of that act's job names. Otherwise nothing. Its result goes only into the answer of the call that applies or uses the
-- act; nothing is kept, and the entry keeps only the subject's digest (review round 2, N3; ADR-016 point 4)
create or replace function god_read(p_kind text, p_id uuid, p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_row jsonb; v_act uuid := try_uuid(nullif(current_setting('cyberos.god_act', true), '')); a god_acts;
begin
  if v_act is null or p_id is null or not god_kind_named(p_kind) then return null; end if;
  select * into a from god_acts where id = v_act;
  if not found then return null; end if;
  -- coalesce: an unused act's used_txid is null, and a null condition must answer nothing, never fall through
  if not coalesce((a.operation = 'god_read' and a.subject_kind = p_kind and a.subject_id = p_id::text
           and ((a.state = 'applying' and a.applying_txid = txid_current()) or (a.state = 'applied' and a.used_txid = txid_current())))
          or (a.operation = 'queue_inference' and a.state = 'applied' and a.used_txid = txid_current() and p_kind = 'draft_versions'
              and exists (select 1 from inference_jobs j where j.queue_act_id = a.id and p_id = any(material_row_ids(j.project_id, j.request)))), false) then
    return null;
  end if;
  v_row := god_subject_row(p_kind, p_id);
  if v_row is null then return null; end if;
  return jsonb_build_object('kind', p_kind, 'id', p_id, 'record', v_row, 'sha256', god_subject_sha256(p_kind, p_id));
end $$;
revoke execute on function god_read(text, uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function god_read(text, uuid, uuid) to service_role;   -- declared an operation (god.ts GOD_OPERATIONS); it checks its act itself

CREATE OR REPLACE FUNCTION public.god_operation_extras()
 RETURNS TABLE(name text, reads jsonb, fixed jsonb)
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  values
    ('create_generation_contract', '{"p_revision":"package_revisions"}'::jsonb, '{}'::jsonb),
    ('create_inference_request', '{"p_profile":"profiles"}'::jsonb, '{}'::jsonb),
    ('export_review_bundle_delivery', '{}'::jsonb, '{"p_kind":"delivery"}'::jsonb),
    ('export_review_bundle_revision', '{}'::jsonb, '{"p_kind":"revision"}'::jsonb),
    ('queue_inference', '{"p_profile":"profiles"}'::jsonb, '{}'::jsonb),
    ('reconcile_capability', '{"p_accepted_submission":"submissions"}'::jsonb, '{}'::jsonb),
    ('record_independent_review_delivery', '{}'::jsonb, '{"p_kind":"delivery"}'::jsonb),
    ('record_independent_review_revision', '{}'::jsonb, '{"p_kind":"revision"}'::jsonb)
$function$;
CREATE OR REPLACE FUNCTION public.god_subject_digest(p_kind text, p_id text, p_actor uuid, p_operation text DEFAULT NULL::text, p_args jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v text; v_id text := p_id; op record; v_prof uuid; v_needs boolean;
begin
  if p_actor is null or not is_current_god(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act.' using errcode = 'P0001';
  end if;
  if p_kind = 'installation' then
    select * into op from god_operations() o where o.name = p_operation and o.subject_kind = 'installation';
    if not found then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the installation''s digest is that of an operation''s input: name an operation on the installation' using errcode = 'P0001';
    end if;
    if p_args is not null and jsonb_typeof(p_args) <> 'object' then raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the arguments are an object' using errcode = 'P0001'; end if;
    v := god_act_subject_sha256(p_kind, p_id, god_operation_input(p_operation, coalesce(p_args, '{}'::jsonb)));
  elsif p_kind = 'job_route' then
    v := god_act_subject_sha256(p_kind, p_id, null);
  elsif p_operation = 'queue_inference' and p_kind = 'conversations' then
    -- the queuing act's digest is that of its inputs with the conversation (ADR-016 point 1a)
    if p_args is not null and jsonb_typeof(p_args) <> 'object' then raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the arguments are an object' using errcode = 'P0001'; end if;
    v_id := try_uuid(p_id)::text;
    v := case when v_id is null then null
              else god_act_subject_sha256(p_operation, p_kind, v_id, god_operation_input(p_operation, coalesce(p_args, '{}'::jsonb), v_id)) end;
    -- a job that needs an attested workstation: the act names inference:identity_unattested too (ADR-016 point 1a). The profile is
    -- the one named, else the project's default, as create_inference_request takes it. The same rule decides it there
    v_prof := coalesce(try_uuid(p_args->>'p_profile'), (select pp.profile_id from conversations c
                         join project_profiles pp on pp.project_id = c.project_id and pp.is_default where c.id = try_uuid(v_id)));
    v_needs := exists (select 1 from profiles p where p.id = v_prof) and identity_job_unattested(v_prof);
  elsif not god_kind_named(p_kind) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a GOD act does not name a record of kind %', p_kind using errcode = 'P0001';
  else
    v_id := try_uuid(p_id)::text;
    v := case when v_id is null then null else god_subject_sha256(p_kind, v_id::uuid) end;
  end if;
  if v is null then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  return jsonb_build_object('subject_kind', p_kind, 'subject_id', v_id, 'subject_sha256', v)
         || case when v_needs is null then '{}'::jsonb else jsonb_build_object('needs_attestation', v_needs) end;
end $function$;
CREATE OR REPLACE FUNCTION public.god_delete_files(p_kind text, p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_out jsonb := '[]'::jsonb; v_queue jsonb := jsonb_build_array(jsonb_build_object('kind', p_kind, 'id', p_id));
        v_seen text[] := array[p_kind || ':' || p_id]; cur jsonb; fk record; r record; v_key text; v_obj record; v_gone uuid[];
        v_with jsonb; v_fks jsonb; v_files jsonb; v_kept text[] := '{}'; v_vals text[];
        v_keepers jsonb := '[]'::jsonb; v_rows jsonb; v_kept_files jsonb := '[]'::jsonb; v_by jsonb;
begin
  while jsonb_array_length(v_queue) > 0 loop
    cur := v_queue->0; v_queue := v_queue - 0;
    for fk in select cl.relname::text as kind, a.attname::text as col
                from pg_constraint c join pg_class cl on cl.oid = c.conrelid join pg_namespace n on n.oid = cl.relnamespace
                join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
                join pg_attribute ra on ra.attrelid = c.confrelid and ra.attnum = c.confkey[1]
                join pg_class rc on rc.oid = c.confrelid join pg_namespace rn on rn.oid = rc.relnamespace
               where c.contype = 'f' and cardinality(c.conkey) = 1 and n.nspname = 'public' and rn.nspname = 'public'
                 and rc.relname = cur->>'kind' and ra.attname = 'id'
                 and cl.relname not in ('god_record', 'god_acts', 'god_direction_tokens')
               order by 1, 2 loop
      -- in a fixed order, so the statement built again at approval reads the same list when nothing changed (review round 3, M3)
      for r in execute format('select j, sha from (select to_jsonb(t) as j, module_record_sha256(t) as sha from public.%I t where t.%I = $1) x'
                              || ' order by coalesce(j->>''id'', j->>''seq'', sha)', fk.kind, fk.col)
                 using (cur->>'id')::uuid loop
        v_key := coalesce(r.j->>'id', r.j->>'seq', r.sha);
        if (fk.kind || ':' || v_key) = any(v_seen) then continue; end if;
        v_seen := v_seen || (fk.kind || ':' || v_key);
        v_out := v_out || jsonb_build_array(jsonb_build_object('kind', fk.kind, 'key', v_key, 'sha256', r.sha));
        if god_kind_named(fk.kind) then v_queue := v_queue || jsonb_build_array(jsonb_build_object('kind', fk.kind, 'id', r.j->>'id')); end if;
      end loop;
    end loop;
  end loop;
  -- an attachment names a stored file, removed with it (ADR-016 point 4): the subject when it is an attachment, and every attachment
  -- among its dependents (review round 4, M-2). Every foreign key that references the stored files is read from the catalog
  -- (review round 5, M1), and each referencing kind either keeps the file or goes with it:
  --   - it goes with the file when its row is about the file alone: the foreign key is a single column, not null, the kind's only
  --     foreign key, and no foreign key references the kind, so removing its rows removes nothing else (object_mirror_log, the
  --     mirror job's log of the file);
  --   - any other referencing kind keeps the file: a row of it outside the delete (neither the subject nor a dependent) still names
  --     the file, so the file stays and is not listed (an attachment of another project, an evidence item, which also names its
  --     submission and project). Rows of such a kind inside the delete do not keep it.
  -- A file is listed when no row outside the delete keeps it, followed by the rows that go with it, each with its digest. Each file
  -- once and everything in a fixed order, so the statement built again at approval reads the same list when nothing changed. A
  -- pending delete of a file goes stale when the mirror job appends an object_mirror_log row for it meanwhile: the statement then
  -- lists one more row, and approve_god_act compares the statement whole.
  v_gone := case when p_kind = 'object_bindings' then array[p_id] else '{}'::uuid[] end
            || array(select (x->>'key')::uuid from jsonb_array_elements(v_out) x where x->>'kind' = 'object_bindings');
  -- the foreign keys to the stored files, read once (review round 6, L1)
  select coalesce(jsonb_agg(to_jsonb(x) order by x.kind, x.col, x.nsp), '[]'::jsonb) into v_fks
    from (select n.nspname::text as nsp, cl.relname::text as kind, a.attname::text as col, ra.attname::text as refcol,
                 (cardinality(c.conkey) = 1 and a.attnotnull
                  and (select count(*) from pg_constraint c2 where c2.conrelid = c.conrelid and c2.contype = 'f') = 1
                  and not exists (select 1 from pg_constraint c3 where c3.confrelid = c.conrelid and c3.contype = 'f')) as goes
            from pg_constraint c join pg_class cl on cl.oid = c.conrelid join pg_namespace n on n.oid = cl.relnamespace
            join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
            join pg_attribute ra on ra.attrelid = c.confrelid and ra.attnum = c.confkey[1]
            join pg_class rc on rc.oid = c.confrelid join pg_namespace rn on rn.oid = rc.relnamespace
           where c.contype = 'f' and rn.nspname = 'public' and rc.relname = 'objects') x;
  -- the files the removed attachments name, in a fixed order
  select coalesce(jsonb_agg(to_jsonb(o) order by o.storage_path, o.sha256), '[]'::jsonb) into v_files
    from objects o where o.sha256 in (select b.sha256 from object_bindings b where b.id = any(v_gone));
  -- the files a row outside the delete keeps, each kind that keeps a file checked for all the files in one query, as
  -- `<referenced column>=<value>`; a multi-column key is matched on its first column only, which errs towards keeping the file
  if jsonb_array_length(v_files) > 0 then
    for fk in select * from jsonb_to_recordset(v_fks) as k(nsp text, kind text, col text, refcol text, goes boolean) where not k.goes loop
      -- each keeping row with its kind and key, so the statement names the row that keeps a file
      execute format('select coalesce(jsonb_agg(x order by x->>''ref'', x->>''key''), ''[]'') from (select jsonb_build_object(''ref'', %L || ''='' || t.%I::text,'
                     || ' ''kind'', %L, ''key'', coalesce(to_jsonb(t)->>''id'', to_jsonb(t)->>''seq'', module_record_sha256(t))) as x from %I.%I t where t.%I::text = any($1)'
                     || ' and (%L || '':'' || coalesce(to_jsonb(t)->>''id'', to_jsonb(t)->>''seq'', module_record_sha256(t))) <> all($2)) s',
                     fk.refcol, fk.col, fk.kind, fk.nsp, fk.kind, fk.col, fk.kind)
        into v_rows using array(select f->>fk.refcol from jsonb_array_elements(v_files) f), v_seen;
      v_keepers := v_keepers || v_rows;
      v_kept := v_kept || array(select distinct x->>'ref' from jsonb_array_elements(v_rows) x);
    end loop;
  end if;
  for v_obj in select f as j, f->>'sha256' as sha256, f->>'storage_path' as storage_path
                 from jsonb_array_elements(v_files) with ordinality as e(f, n) order by e.n loop
    if exists (select 1 from jsonb_to_recordset(v_fks) as k(refcol text, goes boolean)
                where not k.goes and (k.refcol || '=' || (v_obj.j->>k.refcol)) = any(v_kept)) then
      select coalesce(jsonb_agg(distinct jsonb_build_object('kind', x->>'kind', 'key', x->>'key')), '[]'::jsonb) into v_by
        from jsonb_array_elements(v_keepers) x
       where exists (select 1 from jsonb_to_recordset(v_fks) as k(refcol text, goes boolean)
                      where not k.goes and x->>'ref' = k.refcol || '=' || (v_obj.j->>k.refcol));
      select coalesce(jsonb_agg(b order by b->>'kind', b->>'key'), '[]'::jsonb) into v_by from jsonb_array_elements(v_by) b;
      v_kept_files := v_kept_files || jsonb_build_array(jsonb_build_object('kind', 'objects', 'key', v_obj.storage_path, 'sha256', v_obj.sha256, 'kept_by', v_by));
      continue;
    end if;
    v_with := '[]'::jsonb;
    for fk in select * from jsonb_to_recordset(v_fks) as k(nsp text, kind text, col text, refcol text, goes boolean) where k.goes loop
      for r in execute format('select j, sha from (select to_jsonb(t) as j, module_record_sha256(t) as sha from %I.%I t where t.%I::text = $1) x'
                              || ' order by coalesce(j->>''id'', j->>''seq'', sha)', fk.nsp, fk.kind, fk.col)
                 using v_obj.j->>fk.refcol loop
        v_key := coalesce(r.j->>'id', r.j->>'seq', r.sha);
        if (fk.kind || ':' || v_key) = any(v_seen) then continue; end if;
        v_with := v_with || jsonb_build_array(jsonb_build_object('kind', fk.kind, 'key', v_key, 'sha256', r.sha));
      end loop;
    end loop;
    v_out := v_out || jsonb_build_array(jsonb_build_object('kind', 'objects', 'key', v_obj.storage_path, 'sha256', v_obj.sha256)) || v_with;
    v_seen := v_seen || array(select (x->>'kind') || ':' || (x->>'key') from jsonb_array_elements(v_with) x);
  end loop;
  return jsonb_build_object('removed', v_out, 'kept', v_kept_files);
end $function$;
revoke execute on function god_delete_files(text, uuid) from public, anon, authenticated, service_role;
CREATE OR REPLACE FUNCTION public.god_dependents(p_kind text, p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  -- the rows and files a delete removes, as god_delete_files lists them (one definition for the statement and god_delete)
  return god_delete_files(p_kind, p_id)->'removed';
end $function$;
CREATE OR REPLACE FUNCTION public.god_statement(p_holder uuid, p_operation text, p_rule_codes text[], p_kind text, p_id text, p_sha256 text, p_args jsonb, p_directing uuid, p_unattended boolean, p_input jsonb)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare op record; v text; c text; d jsonb; v_deps jsonb; v_row jsonb; v_project uuid; v_people text; v_kinds text[]; v_standing text;
        v_route text; v_sid uuid := try_uuid(p_id); v_plan jsonb;
begin
  select * into op from god_operations() o where o.name = p_operation;
  v := 'GOD act: ' || p_operation || ' on '
       || case p_kind when 'installation' then 'the installation' else p_kind || ' ' || p_id end
       || ', proposed by ' || god_statement_label(p_holder) || '.' || E'\n';
  if p_unattended then
    select h.standing_statement_sha256 into v_standing from god_holders h where h.user_id = p_holder and h.effective_to is null;
    v := v || 'Approver: No person directs this session: the organization owner approves it through the standing statement approved at the grant, and it applies at once.'
           || E'\n' || 'Standing statement fingerprint: ' || coalesce(v_standing, 'none') || '.' || E'\n';
  elsif p_directing is not null then
    v := v || 'Approver: The person directing this agent''s session approves it, in their own signed-in session. That person: '
           || god_statement_label(p_directing) || '.' || E'\n';
  else
    v := v || 'Approver: The holder approves it, in their own session.' || E'\n';
  end if;

  v := v || E'\n' || '1. The rules set aside' || E'\n';
  foreach c in array p_rule_codes loop
    v := v || '- ' || c || ': ' || (select rt.sentence from god_rule_texts() rt where rt.code = c) || E'\n';
  end loop;

  v := v || E'\n' || '2. What will change' || E'\n' || op.effect || E'\n';
  if p_kind = 'job_route' then
    select r.effect into v_route from god_job_routes() r where r.path = p_id;
    v := v || v_route || E'\n' || 'Subject: the scheduled job ' || p_id || ', fingerprint ' || p_sha256 || '.' || E'\n';
  elsif p_kind = 'installation' then
    v := v || 'Subject: the installation, fingerprint ' || p_sha256 || '.' || E'\n';
  else
    v := v || 'Subject: ' || p_kind || ' ' || p_id || ', fingerprint ' || p_sha256 || '.' || E'\n';
  end if;
  if p_args <> '{}'::jsonb then v := v || 'With: ' || god_canonical_json(p_args) || E'\n'; end if;   -- the canonical form, on one line
  if jsonb_array_length(coalesce(p_input->'reads', '[]'::jsonb)) > 0 then
    v := v || 'What it depends on, each named with its fingerprint:' || E'\n';
    for d in select x from jsonb_array_elements(p_input->'reads') x loop
      v := v || '- ' || (d->>'kind') || ' ' || god_one_line(coalesce(d->>'id', 'none')) || ': ' || coalesce(d->>'sha256', 'none') || E'\n';
    end loop;
  end if;
  -- an identity's local job that needs an attestation: the act sets the refusal aside, and no connector claims the job
  if p_operation = 'queue_inference' and 'inference:identity_unattested' = any(p_rule_codes) then
    v := v || 'The job needs an attested workstation, and no attestation covers an agent: no connector claims it, so it waits unclaimed and expires.' || E'\n';
  end if;
  if op.change = 'delete' then
    v_plan := god_delete_files(p_kind, v_sid); v_deps := v_plan->'removed';
    if jsonb_array_length(v_deps) = 0 then
      v := v || 'No other record depends on it.' || E'\n';
    else
      v := v || 'Also deleted, each named with its fingerprint:' || E'\n';
      for d in select x from jsonb_array_elements(v_deps) x loop
        v := v || '- ' || (d->>'kind') || ' ' || god_one_line(d->>'key') || ': ' || (d->>'sha256') || E'\n';
      end loop;
    end if;
    if jsonb_array_length(v_plan->'kept') > 0 then
      v := v || 'Kept, because another record still names it, each file with the records that keep it:' || E'\n';
      for d in select x from jsonb_array_elements(v_plan->'kept') x loop
        v := v || '- ' || (d->>'kind') || ' ' || god_one_line(d->>'key') || ': ' || (d->>'sha256') || ', kept by '
               || (select string_agg((k->>'kind') || ' ' || god_one_line(k->>'key'), ', ' order by e.n) from jsonb_array_elements(d->'kept_by') with ordinality e(k, n))
               || E'\n';
      end loop;
    end if;
  end if;

  v := v || E'\n' || '3. Can it be undone' || E'\n' || op.undo || E'\n';
  foreach c in array p_rule_codes loop
    v := v || '- ' || c || ': ' || (select rt.undo from god_rule_texts() rt where rt.code = c) || E'\n';
  end loop;

  -- who and what: the record kinds, and the people (the subject's project's current members, or the person the subject is); the
  -- installation and a job route are read from no table
  if p_kind in ('installation', 'job_route') then
    v_kinds := case when p_kind = 'installation' then array['installation'] else '{}'::text[] end;
  else
    execute format('select to_jsonb(t) from public.%I t where t.id = $1', p_kind) into v_row using v_sid;
    v_project := case when p_kind = 'projects' then v_sid else try_uuid(v_row->>'project_id') end;
    v_kinds := array[p_kind] || coalesce((select array_agg(distinct x->>'kind' order by x->>'kind') from jsonb_array_elements(coalesce(v_deps, '[]'::jsonb)) x), '{}');
  end if;
  -- each kind in plain words (god.ts GOD_RECORD_KIND_NAMES); a kind without one is refused, never written by its table name
  select k into c from unnest(v_kinds) k where not (god_kind_names() ? k) limit 1;
  if c is not null then raise exception '[core:invariant] This would break an internal invariant of the records, which no act changes: the record kind % has no plain name in god_kind_names() (god.ts GOD_RECORD_KIND_NAMES)', c; end if;
  if v_project is not null then
    select 'the current members of the project ' || coalesce(god_quote(p.name), 'named') || ': '
           || coalesce((select string_agg(god_statement_label(m.user_id), ', ' order by god_statement_label(m.user_id))
                          from memberships m where m.project_id = v_project and m.effective_to is null), 'none') into v_people
      from projects p where p.id = v_project;
  elsif p_kind = 'users' then
    v_people := 'the person or identity named: ' || coalesce(god_statement_label(v_sid), 'unknown');
  end if;
  v := v || E'\n' || '4. Who and what it affects' || E'\n'
         || 'Records: ' || coalesce(nullif(array_to_string(array(select distinct god_kind_names()->>k collate "C" from unnest(v_kinds) k order by 1), ', '), ''),
                                    'those the scheduled job writes, as said above') || '.' || E'\n'
         || 'People: ' || coalesce(v_people, 'no project''s members; the installation as a whole') || '.' || E'\n';

  v := v || E'\n' || '5. What the record keeps' || E'\n'
         || 'One entry naming this act, the rules it sets aside, the approver, the holder (for an agent, also the person who granted it the role), the time, the subject by its fingerprint, and this statement with its fingerprint. It keeps no copy of the content.' || E'\n';
  if op.change in ('change', 'delete') then
    v := v || 'The entry also keeps the fingerprint of what was there before, and says that the act deleted the content.' || E'\n';
  end if;
  if op.change = 'delete' then
    v := v || 'What stays: copies already outside the database stay as they are, the backups made before, the mirror of stored files and the exports made before.' || E'\n';
    if p_kind = 'decisions' then v := v || 'The chained copy of this decision in the decision journal stays.' || E'\n'; end if;
  end if;
  return v;
end $function$;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the directed read act's use, the identity's claim, the lapsed claim and the identity's request

CREATE OR REPLACE FUNCTION public.use_god_act(p_act uuid, p_operation text, p_subject_kind text, p_subject_id text, p_actor uuid)
 RETURNS text[]
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_codes text[];
begin
  -- never inside another act function's work: a flag already set on entry is refused (review round 8, A-L4)
  if coalesce(current_setting('cyberos.god_act_fn', true), '') <> '' then
    raise exception 'ERR_FORBIDDEN: [god:act_not_usable] This GOD act cannot be used here: it is used inside another GOD act''s work.'
      using errcode = 'P0001';
  end if;
  -- the GOD record's lock in its shared form, so a use and a grant, a revocation or an approval, which take it whole, follow one
  -- another (review round 8, A-L6)
  perform pg_advisory_xact_lock_shared(hashtextextended('god:record', 0));
  select a.rule_codes into v_codes from god_acts a
   where a.id = p_act and a.state = 'applied' and a.used_at is null
     -- each operation with its own subject kind (ADR-016 point 1a; review round 8, A-L5)
     and ((p_operation, p_subject_kind) in (('run_job', 'job_route'), ('queue_inference', 'conversations'), ('create_pairing_code', 'users'))
          -- a directed agent act's read, delivered at the identity's next request on it (revision v0.26.3, DEC-370)
          or (p_operation = 'god_read' and god_kind_named(p_subject_kind) and a.direction_token is not null and is_service_user(a.holder)))
     and a.operation = p_operation
     and a.holder = p_actor and a.subject_kind = p_subject_kind and a.subject_id = p_subject_id
     -- the rule-code condition: job:scheduler_only for run_job; none for the other two, whose codes are what the use sets aside
     and (p_operation <> 'run_job' or 'job:scheduler_only' = any(a.rule_codes))
     and a.decided_at > now() - god_act_use_window() and is_current_god(a.holder)
     -- the holding the act was approved under, still the holder's (a handover and back, or a revocation and a new grant, ends it)
     and god_holding_ref(a.holder) is not distinct from a.holder_ref
   for update;
  if v_codes is null then
    raise exception 'ERR_FORBIDDEN: [god:act_not_usable] This GOD act cannot be used here: it is not applied, already used, too old, of another holder or subject, or its holder is no longer a current GOD holder.'
      using errcode = 'P0001';
  end if;
  -- during an open window an act not naming core:maintenance is refused, writing nothing and leaving it unused (DEC-387)
  if not ('core:maintenance' = any(v_codes)) then perform maintenance_guard(); end if;
  perform set_config('cyberos.god_act_fn', 'use_god_act', true);   -- the act function of this transaction (N6, P3)
  update god_acts a set used_at = now(), used_txid = txid_current()
   where a.id = p_act and a.state = 'applied' and a.used_at is null and a.operation = p_operation
     and a.holder = p_actor and a.subject_kind = p_subject_kind and a.subject_id = p_subject_id
     and (p_operation <> 'run_job' or 'job:scheduler_only' = any(a.rule_codes))
     and (p_operation <> 'god_read' or (a.direction_token is not null and is_service_user(a.holder)))
     and a.decided_at > now() - god_act_use_window() and is_current_god(a.holder)
     and god_holding_ref(a.holder) is not distinct from a.holder_ref
  returning a.rule_codes into v_codes;
  perform set_config('cyberos.god_act_fn', '', true);
  if v_codes is null then
    raise exception 'ERR_FORBIDDEN: [god:act_not_usable] This GOD act cannot be used here: it is not applied, already used, too old, of another holder or subject, or its holder is no longer a current GOD holder.'
      using errcode = 'P0001';
  end if;
  -- a queuing act's or a directed read act's use names the act for the transaction, so god_read finds it (ADR-016 points 1a and 4;
  -- review round 8, A-L1; DEC-370)
  if p_operation in ('queue_inference', 'god_read') then perform set_config('cyberos.god_act', p_act::text, true); end if;
  return v_codes;
end $function$;
CREATE OR REPLACE FUNCTION public.god_acts_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare v_fn text := coalesce(current_setting('cyberos.god_act_fn', true), ''); v_ok boolean;
        v_fixed text[] := array['state', 'applying_txid', 'approved_by', 'decided_at', 'used_at', 'used_txid'];
begin
  if tg_op = 'DELETE' then
    raise exception 'ERR_UNPROCESSABLE: [core:invariant] This would break an internal invariant of the records, which no act changes: a GOD act is never deleted; it ends applied, cancelled or stale' using errcode = 'P0001';
  end if;
  if tg_op = 'INSERT' then
    -- the restore of a backup loads every act as it was, in any state (0144's declared core writer; ADR-014 point 4; review round 1,
    -- H1). An owner-session writer: the mark counts only when the session's role is a member of the table owner's role, never by its
    -- name alone (review round 2, H-A), and only while `restore` is a declared core writer (review round 3, L3). T-MOD01-03's
    -- rework puts its own owner-session check inline in module_write_allowed. At the merge with it, this guard stays a named second
    -- reader of the mark, stricter than that check (the mark as well as the owner's role), and tests/db/module_record_guard.test.ts
    -- names both readers.
    -- the declared writer is read inside, once the session is known to be the owner's: a client role reads no module_core_writers
    if current_setting('cyberos.core_write', true) = 'restore'
       and pg_has_role(coalesce(nullif(current_setting('role'), 'none'), session_user::text)::name,
                       (select c.relowner from pg_class c where c.oid = tg_relid), 'member') then
      if exists (select 1 from public.module_core_writers w where w.name = 'restore') then
        return new;
      end if;
    end if;
    if v_fn <> 'propose_god_act' or new.state <> 'proposed' or new.applying_txid is not null or new.approved_by is not null or new.decided_at is not null
       or new.used_at is not null or new.used_txid is not null then
      raise exception 'ERR_UNPROCESSABLE: [core:invariant] This would break an internal invariant of the records, which no act changes: a GOD act is proposed only by propose_god_act, as proposed' using errcode = 'P0001';
    end if;
    return new;
  end if;
  if (to_jsonb(new) - v_fixed) is distinct from (to_jsonb(old) - v_fixed) then
    raise exception 'ERR_UNPROCESSABLE: [core:invariant] This would break an internal invariant of the records, which no act changes: only a GOD act''s state changes, by the act functions' using errcode = 'P0001';
  end if;
  -- the one change to an applied act: use_god_act sets used_at, from null to now, with used_txid, on an applied run_job,
  -- queue_inference or create_pairing_code act, or a god_read act carrying a direction token of a holder of kind service, once,
  -- and nothing else (revision v0.26.2; ADR-016 points 1a and 3; DEC-368; revision v0.26.3, DEC-370)
  if v_fn = 'use_god_act' then
    if not (old.state = 'applied' and new.state = 'applied'
            and (old.operation in ('run_job', 'queue_inference', 'create_pairing_code')
                 or (old.operation = 'god_read' and old.direction_token is not null and is_service_user(old.holder)))
            and old.used_at is null and new.used_at = now() and new.used_txid = txid_current()
            and new.applying_txid is not distinct from old.applying_txid and new.approved_by is not distinct from old.approved_by
            and new.decided_at is not distinct from old.decided_at) then
      raise exception 'ERR_UNPROCESSABLE: [core:invariant] This would break an internal invariant of the records, which no act changes: an applied GOD act is used once, by use_god_act, and nothing else of it changes' using errcode = 'P0001';
    end if;
    return new;
  end if;
  if new.used_at is distinct from old.used_at or new.used_txid is distinct from old.used_txid then
    raise exception 'ERR_UNPROCESSABLE: [core:invariant] This would break an internal invariant of the records, which no act changes: an applied GOD act is used once, by use_god_act, and nothing else of it changes' using errcode = 'P0001';
  end if;
  v_ok := case v_fn
    when 'approve_god_act' then (old.state = 'proposed' and new.state in ('applying', 'stale')) or (old.state = 'applying' and new.state = 'applied')
    when 'propose_god_act' then old.unattended and ((old.state = 'proposed' and new.state = 'applying') or (old.state = 'applying' and new.state = 'applied'))
    when 'cancel_god_act'  then old.state = 'proposed' and new.state = 'cancelled'
    else false end;
  if not v_ok
     or (new.state = 'applying' and new.applying_txid is distinct from txid_current())
     or (old.state = 'applying' and old.applying_txid is distinct from txid_current())
     or (old.state <> 'proposed' and (new.applying_txid is distinct from old.applying_txid or new.approved_by is distinct from old.approved_by)) then
    raise exception 'ERR_UNPROCESSABLE: [core:invariant] This would break an internal invariant of the records, which no act changes: a GOD act''s state changes only along its declared transitions, by the act function that makes each' using errcode = 'P0001';
  end if;
  return new;
end $function$;
CREATE OR REPLACE FUNCTION public.connector_claim(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_job record; v_claim uuid := gen_random_uuid(); v_unusable boolean := false; v_text text;
begin
  perform maintenance_guard();
  -- the GOD record's lock in its shared form, right after maintenance_guard and before connector_identity and expire_jobs
  -- (ADR-015 point 2); its later use_god_act takes the same shared lock again, re-entrant (review rounds 9 and 10 of T-GOD02-03, A-M1)
  perform pg_advisory_xact_lock_shared(hashtextextended('god:record', 0));
  perform connector_identity(p_actor);
  perform expire_jobs();
  if exists (select 1 from inference_jobs where identity_id = p_actor and status = 'claimed' and lease_until > now()) then
    return jsonb_build_object('status', 'busy');   -- one active job per claimant
  end if;
  select j.* into v_job from inference_jobs j
    where j.status = 'queued' and j.expires_at > now() and j.created_by = p_actor           -- only the jobs it queued itself
      and inference_request_refusal(j.project_id, j.profile_id) is null                     -- REQ-AI-13
      and not exists (select 1 from profiles p where p.id = j.profile_id and p.route_class = 'cloud')   -- REQ-KEY-11: the server's
      and not identity_job_unattested(j.profile_id)                                         -- no attestation covers an identity (REQ-AI-14)
    order by j.created_at limit 1 for update skip locked;
  if not found then return jsonb_build_object('status', 'none'); end if;
  update inference_jobs set status = 'claimed', device_id = null, identity_id = p_actor, lease_until = now() + interval '60 seconds',
         claim_id = v_claim, attempts = attempts + 1 where id = v_job.id;
  -- a local job with no queuing act: no act covers the material, so the job ends invalid_request, nothing proposed
  if v_job.queue_act_id is null or v_job.material_sha256 is null then
    perform fail_held_job(v_job.id, jsonb_build_object('reason', 'invalid_request',
      'detail', 'no GOD act of this agent queued the job, so no material is handed out'), p_actor, 'connector_claim', gen_random_uuid());
    return jsonb_build_object('status', 'none');
  end if;
  -- the queuing act used once; an act that cannot be used ends the job as above. Any other refusal stops the claim whole
  begin
    perform use_god_act(v_job.queue_act_id, 'queue_inference', 'conversations', v_job.conversation_id::text, p_actor);
  exception when raise_exception then
    if position('[god:act_not_usable]' in sqlerrm) = 0 then raise; end if;
    v_unusable := true;
  end;
  if not v_unusable then
    -- each draft_versions row connector_material names, read by god_read inside that use, in the material's exact JSON text
    v_text := god_canonical_json(connector_material_from(v_job.id, true, p_actor));
    perform set_config('cyberos.god_act', '', true);
  end if;
  if v_unusable or v_text is null or material_text_sha256(v_text) is distinct from v_job.material_sha256 then
    perform fail_held_job(v_job.id, jsonb_build_object('reason', 'invalid_request',
      'detail', case when v_unusable then 'the GOD act that queued the job cannot be used'
                     else 'the material is not the material the GOD act queued' end), p_actor, 'connector_claim', gen_random_uuid());
    return jsonb_build_object('status', 'none');
  end if;
  -- the material only in this claim's answer, as its exact JSON text; nothing of it is kept
  return jsonb_build_object('status', 'claimed', 'job_id', v_job.id, 'claim_id', v_claim, 'attempt', v_job.attempts + 1, 'lease_seconds', 60,
    'expires_in_seconds', greatest(0, floor(extract(epoch from (v_job.expires_at - now()))))::integer,
    'request', v_job.request, 'request_sha256', v_job.request_sha256, 'material_sha256', v_job.material_sha256, 'material_text', v_text,
    'assurance', jsonb_build_object('required_tier', job_required_tier(v_job.id), 'attestation', null));
end $function$;
CREATE OR REPLACE FUNCTION public.expire_jobs()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare n integer; v_sent uuid[];
begin
  perform maintenance_guard();
  update inference_jobs set status = 'expired',
         availability = availability || jsonb_build_array(jsonb_build_object('at', now(), 'event', 'expired_waiting',
           'detail', case when exists (select 1 from profiles p where p.id = profile_id and p.route_class = 'cloud')
                            then 'the server did not send the job before it expired'
                          when exists (select 1 from users u where u.id = created_by and u.kind = 'service')
                            then 'the agent identity did not claim the job before it expired'
                          else 'no paired workstation took the job before it expired' end))
   where status = 'queued' and expires_at < now();
  get diagnostics n = row_count;
  -- DEC-323: the server's sends whose lease lapsed or expired: sent, outcome unknown; locked before they are ended or requeued
  select coalesce(array_agg(id), '{}') into v_sent from (select id from inference_jobs
    where status = 'claimed' and device_id is null and identity_id is null and (expires_at < now() or lease_until < now()) order by id for update) s;
  update inference_jobs set status = 'expired', lease_until = null, claim_id = null,
         availability = availability || jsonb_build_array(jsonb_build_object('at', now(), 'event', 'expired_running', 'device_id', device_id,
           'detail', case when device_id is not null then 'the job expired while a workstation held it'
                          when identity_id is not null then 'the job expired while the agent identity held it'
                          else 'the job expired while the server held it' end)
           || case when identity_id is not null then jsonb_build_object('identity_id', identity_id) else '{}'::jsonb end)
   where status = 'claimed' and expires_at < now();
  -- the queuing act was used at the claim, so the job is not queued again: its lapsed claim ends it (ADR-016 point 1a; DEC-368)
  update inference_jobs set status = 'expired', lease_until = null, claim_id = null,
         availability = availability || jsonb_build_array(jsonb_build_object('at', now(), 'event', 'lease_lapsed_used_act',
           'detail', case when identity_id is not null then 'the agent identity stopped renewing its lease; its GOD act was used at the claim, so the job is not queued again'
                          when device_id is not null then 'the workstation stopped renewing its lease; the GOD act that queued the job was used, so the job is not queued again'
                          else 'the server''s send ended without a result (stopped or timed out); the GOD act that queued the job was used, so the job is not queued again' end)
           || case when identity_id is not null then jsonb_build_object('identity_id', identity_id) else '{}'::jsonb end)
   where status = 'claimed' and lease_until < now() and expires_at >= now() and queue_act_id is not null;
  update inference_jobs set status = 'queued', device_id = null, identity_id = null, lease_until = null, claim_id = null,
         availability = availability || jsonb_build_array(jsonb_build_object('at', now(), 'event', 'lease_lapsed', 'device_id', device_id,
           'detail', case when device_id is not null then 'the workstation stopped renewing its lease (asleep, disconnected, runtime unloaded or stopped)'
                          when identity_id is not null then 'the agent identity stopped renewing its lease; the job waits for its next claim'
                          else 'the server''s send ended without a result (stopped or timed out); the job waits for the next send' end)
           || case when identity_id is not null then jsonb_build_object('identity_id', identity_id) else '{}'::jsonb end)
   where status = 'claimed' and lease_until < now() and expires_at >= now() and queue_act_id is null;
  update inference_jobs set status = 'refused', refusal_reason = inference_request_refusal(project_id, profile_id), expires_at = null, completed_at = now()
   where status = 'queued' and inference_request_refusal(project_id, profile_id) is not null;   -- REQ-AI-13: ended, never handed out (0105)
  perform settle_job_reservation(x, null) from unnest(v_sent) x;   -- DEC-323: settled at the estimate, before the releases below
  update allowance_reservations r set status = 'released', amount_usd = 0
    from inference_jobs j where r.job_id = j.id and j.status in ('expired', 'refused') and r.status = 'reserved';
  perform settle_job_reservation(j.id, j.result -> 'usage') from inference_jobs j       -- completed before 0058 (F-094)
    where j.status = 'completed' and exists (select 1 from allowance_reservations r where r.job_id = j.id and r.status = 'reserved');
  return n;
end $function$;
CREATE OR REPLACE FUNCTION public.create_inference_request(p_conversation uuid, p_profile uuid, p_operation text, p_prompt_version text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_project uuid; v_draft uuid; v_version integer; v_draft_sha text; v_ctx jsonb; v_req jsonb; v_req_sha text;
        v_pid uuid; v_pname text; v_pruntime text; v_proute text; v_pmodel text; v_ppaid boolean; v_pcost numeric; v_penabled boolean; v_peligible boolean;
        v_status text; v_reason text; v_paused_reason text; v_job uuid; v_reservation jsonb; v_amount numeric := 0; v_key jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'create_inference_request', p_actor); if v_resp is not null then return v_resp; end if;
  select c.project_id, c.draft_id into v_project, v_draft from conversations c where c.id = p_conversation and c.status = 'open';
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'conversations', p_conversation) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  perform 1 from conversations where id = p_conversation for no key update;      -- one request in flight, also under concurrency (F-091)

  select d.current_version, v.content_sha256 into v_version, v_draft_sha from drafts d
    left join draft_versions v on v.draft_id = d.id and v.kind = 'accepted' and v.version = d.current_version where d.id = v_draft;
  -- context = this conversation's live selections only (REQ-AI-06); nothing unselected, nothing from other projects can be here
  select coalesce(jsonb_agg(jsonb_build_object('ref_type', ref_type, 'ref_id', ref_id, 'content_sha256', content_sha256) order by created_at), '[]'::jsonb)
    into v_ctx from context_selections where conversation_id = p_conversation and removed_at is null;

  if p_profile is null then   -- the approver's default for the project (0100, AC-06); none: refused below
    select profile_id into p_profile from project_profiles where project_id = v_project and is_default;
  end if;
  if p_profile is not null then
    select p.id, p.name, p.runtime, p.route_class, p.model_id, p.paid, p.est_cost_usd, p.enabled, (pp.project_id is not null)
      into v_pid, v_pname, v_pruntime, v_proute, v_pmodel, v_ppaid, v_pcost, v_penabled, v_peligible
      from profiles p left join project_profiles pp on pp.profile_id = p.id and pp.project_id = v_project where p.id = p_profile;
  end if;
  -- no attestation covers an agent or service identity, so its local job that needs one would never run (T-GOD02-05)
  if v_pid is not null and is_service_user(p_actor) and identity_job_unattested(v_pid) then
    if not god_set_aside('inference:identity_unattested', 'conversations', p_conversation) then
      raise exception 'ERR_FORBIDDEN: [inference:identity_unattested] A job that needs an attested workstation never runs on an agent or service identity.' using errcode = 'P0001';
    end if;
  end if;
  select inference_request_refusal(v_project, v_pid), (select paused_reason from project_settings where project_id = v_project)
    into v_reason, v_paused_reason;   -- the creation conditions, read again at hand-out and result (0105)
  -- T-GOD02-04c (DEC-403): each condition is a rule of its own, asked of god_set_aside in turn, so setting one aside never hides
  -- the next. A profile is set aside only when one is named: a job always names its profile
  if v_reason = 'paused' and god_set_aside('sdd:ai_paused', 'conversations', p_conversation) then
    v_reason := case when not exists (select 1 from profiles p join project_profiles pp on pp.profile_id = p.id and pp.project_id = v_project
                                       where p.id = v_pid and p.enabled) then 'profile_unavailable' end;
  end if;
  if v_reason = 'profile_unavailable' and v_pid is not null and god_set_aside('sdd:profile_unavailable', 'conversations', p_conversation) then
    v_reason := null;
  end if;
  if v_reason is null and v_proute = 'cloud' then   -- REQ-KEY-01: the source, chosen once, looked up from the profile (0117)
    v_key := cloud_key_choice(v_pid, p_actor);
    v_reason := case when v_key is null then 'key_unavailable' when v_key->>'state' = 'invalid' then 'key_invalid' end;
    -- a key marked invalid is tried again only by an act naming sdd:key_invalid; with no key there is nothing to send
    if v_reason = 'key_invalid' and god_set_aside('sdd:key_invalid', 'conversations', p_conversation) then v_reason := null; end if;
  end if;
  if v_reason is not null then
    v_status := 'refused';
  else
    v_amount := case when v_ppaid and coalesce(v_key->>'source', '') <> 'member' then v_pcost else 0 end;
  end if;

  v_req := jsonb_build_object(
    'schema', 'neutral-request/v1', 'operation', p_operation, 'actor_id', p_actor, 'project_id', v_project,
    'conversation_id', p_conversation, 'source_draft', jsonb_build_object('draft_id', v_draft, 'version', v_version, 'content_sha256', v_draft_sha),
    'selected_context', v_ctx, 'prompt_version', p_prompt_version,
    'profile', case when v_pid is null then null else jsonb_build_object('id', v_pid, 'name', v_pname, 'runtime', v_pruntime, 'route_class', v_proute, 'model_id', v_pmodel) end,
    'required_capabilities', jsonb_build_array('structured_output'), 'limits', jsonb_build_object('max_output_tokens', 4096), 'timeout_seconds', 600,
    'cost_reservation_usd', v_amount);
  v_req_sha := encode(sha256(convert_to(v_req::text, 'UTF8')), 'hex');

  insert into inference_jobs (project_id, conversation_id, profile_id, status, refusal_reason, request, request_sha256, expires_at, request_id, created_by,
                              key_source, key_owner, key_id)
    values (v_project, p_conversation, v_pid, coalesce(v_status, 'queued'), v_reason, v_req, v_req_sha,
            case when v_status is null then now() + interval '10 minutes' end, p_request_id, p_actor,
            case when v_status is null then v_key->>'source' end, case when v_status is null then (v_key->>'owner')::uuid end,
            case when v_status is null then (v_key->>'key_id')::uuid end) returning id into v_job;

  if v_status is null and coalesce(v_key->>'source', '') <> 'member' then   -- REQ-KEY-05: a member's key reserves nothing
    v_reservation := reserve_allowance(v_job, v_amount, p_actor, gen_random_uuid());
    if v_reservation->>'status' = 'refused' then
      update inference_jobs set status = 'refused', refusal_reason = 'cap', expires_at = null, key_source = null, key_owner = null, key_id = null where id = v_job;
      v_status := 'refused'; v_reason := 'cap';
    end if;
  end if;

  v_resp := jsonb_build_object('status', coalesce(v_status, 'queued'), 'reason', inference_refusal_code(v_reason), 'job_id', v_job, 'request', v_req, 'request_sha256', v_req_sha, 'allowance', allowance_status(),
    'paused_reason', case when v_reason = 'paused' then v_paused_reason end,   -- 0109
    'key_source', case when v_status is null then v_key->>'source' end);         -- 0117
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'create_inference_request', p_actor, v_resp);
  return v_resp;
end $function$;

-- connector_material: the same answer, from the one definition of its rows
CREATE OR REPLACE FUNCTION public.connector_material(p_job uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  return connector_material_from(p_job, false, null);
end $function$;

-- the codes never set aside: god_never_set_aside() as 0156 wrote it, with god:queue_holder_not_identity (DEC-422)
CREATE OR REPLACE FUNCTION public.god_never_set_aside()
 RETURNS TABLE(code text)
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  values
    ('god:not_owner'),
    ('god:statement_not_approved'),
    ('god:god_record_append_only'),
    ('god:standing_statement_missing'),
    ('god:statement_stale'),
    ('god:not_god_holder'),
    ('god:direction_missing'),
    ('god:act_not_usable'),
    ('god:not_act_party'),
    ('god:act_not_proposed'),
    ('god:subject_stale'),
    ('god:holder_not_admitted'),
    ('god:statement_not_for_person'),
    ('god:identity_retired'),
    ('god:direction_not_admitted'),
    ('god:not_direction_maker'),
    ('god:identity_unattended'),
    ('god:credential_expired'),
    ('god:queue_holder_not_identity'),
    -- T-GOD02-04c: status-form codes that no declared operation answers, directly or through a function it calls (DEC-403)
    ('core:handover_used'),
    ('core:handover_expired'),
    ('core:handover_verifier'),
    ('sdd:pairing_invalid'),
    ('sdd:pairing_locked'),
    ('sdd:requester_not_member')
$function$;
