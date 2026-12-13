-- CyberOS SDD - schema v0, part 176: the GOD role's own rows as subjects (T-GOD03-03; revision v0.29; DEC-427, DEC-429, DEC-430,
-- DEC-507; spec SPEC v0.38 REQ-GOD-05, REQ-GOD-11, REQ-DIST-15, AC-GOD-02; ADR-016 point 4; plan §24a and row GOD-02; baseline
-- v0.11 D-082).
-- Security-sensitive (access rules): reviewed at high effort. The number is provisional: it takes the next free number at merge.
--
-- god_kind_named        keeps out only god_record. Another act's row (god_acts) and a direction token (god_direction_tokens)
--                       are subjects of a GOD read, change and delete (DEC-430). god_kind_names() gives each its plain name.
-- god_not_owner_cause   loses the exclusions of god_change and god_delete: the holdings, org_admins, the credentials, the paired
--                       credential and the pairing authorization, the approval requests and their grants, service_identities,
--                       installation_settings, shell_handovers, service_identity_answerable_changes, and the users row of S, of a
--                       holder and of an identity, its id, its address and its admission included. It keeps admission-account
--                       (admit_user), act-party and dependent (a person whom an act or a token names; DEC-435). god_delete asks
--                       god_set_aside for those two. god_owner_record_kinds(), god_change_refused_kinds() and god_is_owner_row()
--                       go; range_end_guard asks god_set_aside for every table. service_identities (keyed by user_id) and
--                       installation_settings (a smallint id) have no uuid id, so god_kind_named does not name them yet: the
--                       subject model of T-GOD03-04 makes them nameable. Their triggers are ready for it.
-- god_change and        a foreign key that the change or the delete breaks is a fact: the act fails with core:invariant, which
-- god_delete            names the foreign key, and changes nothing. A GOD delete of a token that an act still names fails so,
--                       because god_dependents does not walk into god_acts.
-- god_acts_guard        a GOD change or delete of another act's row passes when the act names core:record_immutable on that row;
--                       without it the refusal is core:record_immutable. The act being applied never changes or deletes its own
--                       row (core:invariant).
-- god_direction_tokens  a change of created_at is refused with god:token_created_fixed, also by a GOD act: the 90-day cap counts
--                       from it.
-- installation_settings inside a GOD act, a change of the pending owner recovery's columns, or a delete of the row while they hold
--                       a value, is refused with god:recovery_cancel_not_owner.
-- installation_decisions inside a GOD act, a change or a delete of a decision of the first owner, of a handover or of the owner
--                       recovery is refused with god:recovery_cancel_not_owner, as 0175 refuses the change of a method, a time or a
--                       GOD act on every decision and the insert of a decision of the first owner or of the owner recovery.
-- revoke_direction_token names its token row as its subject (god_direction_tokens, p_token), so its guard asks god_set_aside
--                       on that row.
-- Privileges: the two new trigger functions are granted to no role. A patched or replaced function keeps its grants.

-- ---------------------------------------------------------------------------------------------------------------------------------
-- a patch of one function: the anchor is found exactly p_count times, or the migration stops. Dropped at the end of this migration.
create function migration_0176_patch(p_fn text, p_old text, p_new text, p_count int default 1) returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> p_count then
    raise exception '0176: anchor not found exactly % times in %: %', p_count, p_fn, left(p_old, 120);
  end if;
  execute replace(v_def, p_old, p_new);
end $$;


-- ---------------------------------------------------------------------------------------------------------------------------------
-- the kinds no act names: only the GOD record (god.ts GOD_KINDS_NEVER_NAMED; DEC-430). A kind is a table of schema public with a
-- uuid id; the subject model of T-GOD03-04 widens that.
create or replace function god_kind_named(p_kind text)
 returns boolean
 language sql
 stable
 set search_path to 'public'
as $function$
  select p_kind is not null and p_kind not in ('god_record')
     and exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
                   join pg_attribute a on a.attrelid = c.oid and a.attname = 'id' and not a.attisdropped
                  where n.nspname = 'public' and c.relname = p_kind and c.relkind = 'r' and a.atttypid = 'uuid'::regtype)
$function$;

-- the plain names of the two new kinds (god.ts GOD_RECORD_KIND_NAMES)
select migration_0176_patch('god_kind_names()',
$a$    "god_holders": "GOD holdings",$a$,
$a$    "god_acts": "GOD acts",
    "god_direction_tokens": "direction tokens",
    "god_holders": "GOD holdings",$a$);


-- ---------------------------------------------------------------------------------------------------------------------------------
-- the causes of god:not_owner that stay (god.ts GOD_NOT_OWNER_CAUSES): the admission of an account by an act, and a person whom an
-- act or a direction token names, as the subject of a delete or among its dependents (DEC-435). Each is settable: an act that names
-- god:not_owner passes the proposal, and god_delete asks god_set_aside. Every other row of schema public is a subject of a GOD change
-- and delete (DEC-427, DEC-430, DEC-507); the excepted rows refuse in their own triggers.
create or replace function god_not_owner_cause(p_operation text, p_kind text, p_id text, p_args jsonb)
 returns text
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare op record; v_id uuid := try_uuid(p_id); d jsonb; v_addr text;
begin
  select * into op from god_operations() o where o.name = p_operation;
  if op.name is null or op.change not in ('change', 'delete') then
    return null;
  end if;
  -- admit_user as an act admits only an auth.users account, under that account's own address (revision v0.26.3)
  if p_operation = 'admit_user' then
    v_addr := god_sign_in_address(v_id);
    if v_addr is null or lower(btrim(coalesce(p_args->>'p_email', ''))) is distinct from v_addr
       or exists (select 1 from users u where u.id = v_id and lower(btrim(coalesce(u.email, ''))) is distinct from v_addr) then
      return 'admission-account';
    end if;
  end if;
  -- a person whom an act or a direction token names (review of 7977ca3a9, database L-1; DEC-435): the delete would fail on the
  -- foreign keys of those records, which god_dependents does not walk into
  if p_kind = 'users' and p_operation = 'god_delete' and god_user_in_acts(v_id) then return 'act-party'; end if;
  -- a delete whose dependents include such a person
  if p_operation = 'god_delete' and v_id is not null and god_kind_named(p_kind) then
    for d in select x from jsonb_array_elements(god_dependents(p_kind, v_id)) x loop
      if d->>'kind' = 'users' and god_user_in_acts(try_uuid(d->>'key')) then
        return 'dependent';
      end if;
    end loop;
  end if;
  return null;
end $function$;

create or replace function god_not_owner_cause_text(p_cause text)
 returns text
 language sql
 immutable
 set search_path to 'public'
as $function$
  select case p_cause
    when 'admission-account' then 'Only a signed-in account is admitted, under that account''s own sign-in address.'
    when 'act-party' then 'A GOD act or a direction token names this person, so this person''s record is not deleted.'
    when 'dependent' then 'This delete would also delete the record of a person whom a GOD act or a direction token names, as the statement lists it.'
  end
$function$;

create or replace function god_raise_not_owner(p_cause text)
 returns void
 language plpgsql
 immutable
 set search_path to 'public'
as $function$
begin
  if p_cause = 'admission-account' then raise exception 'ERR_FORBIDDEN: [god:not_owner] Only a signed-in account is admitted, under that account''s own sign-in address.' using errcode = 'P0001'; end if;
  if p_cause = 'act-party' then raise exception 'ERR_FORBIDDEN: [god:not_owner] A GOD act or a direction token names this person, so this person''s record is not deleted.' using errcode = 'P0001'; end if;
  if p_cause = 'dependent' then raise exception 'ERR_FORBIDDEN: [god:not_owner] This delete would also delete the record of a person whom a GOD act or a direction token names, as the statement lists it.' using errcode = 'P0001'; end if;
  raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner grants or revokes GOD.' using errcode = 'P0001';
end $function$;


-- ---------------------------------------------------------------------------------------------------------------------------------
-- range_end_guard asks god_set_aside for every table: the holdings and the owner's record are subjects (DEC-427, DEC-430)
select migration_0176_patch('range_end_guard()',
$a$  -- the owner's records (god_holders, org_admins) are never set aside here, while the interim block of god_owner_record_kinds stands
$a$,
$a$  -- every table is a subject: an act that names the code on the row sets it aside, the holdings and the owner's record included
  -- (0176, revision v0.29)
$a$);
select migration_0176_patch('range_end_guard()',
$a$if tg_table_name::text <> all(god_owner_record_kinds()) then v_aside := god_set_aside('core:record_immutable', tg_table_name::text, to_jsonb(old) ->> 'id'); end if;$a$,
$a$v_aside := god_set_aside('core:record_immutable', tg_table_name::text, to_jsonb(old) ->> 'id');$a$);
select migration_0176_patch('range_end_guard()',
$a$if tg_table_name::text <> all(god_owner_record_kinds()) then v_aside := god_set_aside('core:range_ended_once', tg_table_name::text, to_jsonb(old) ->> 'id'); end if;$a$,
$a$v_aside := god_set_aside('core:range_ended_once', tg_table_name::text, to_jsonb(old) ->> 'id');$a$, 2);


-- ---------------------------------------------------------------------------------------------------------------------------------
-- god_change: no cause of god:not_owner is left for a change; a broken foreign key is a fact, answered with core:invariant
create or replace function god_change(p_kind text, p_id uuid, p_fields jsonb, p_actor uuid, p_request_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_cols text; v_rows int; v_con text; v_tab text;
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
  -- every row of a named kind is a subject (DEC-427, DEC-430, DEC-507; 0176): the rows a GOD act does not change refuse in their own
  -- triggers (the GOD record, the pending owner recovery, the decisions of the owner's role, a token's created_at, the act's own row)
  if exists (select 1 from jsonb_object_keys(p_fields) k
              where not exists (select 1 from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
                                 where n.nspname = 'public' and c.relname = p_kind and a.attname = k and a.attnum > 0 and not a.attisdropped
                                   and a.attgenerated = '')) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a field named is not one of the record' using errcode = 'P0001';
  end if;
  select string_agg(format('%I', k), ', ' order by k) into v_cols from jsonb_object_keys(p_fields) k;
  begin
    execute format('update public.%I t set (%s) = (select %s from jsonb_populate_record(t, $2) x) where t.id = $1',
                   p_kind, v_cols, (select string_agg(format('x.%I', k), ', ' order by k) from jsonb_object_keys(p_fields) k))
      using p_id, p_fields;
    get diagnostics v_rows = row_count;
  exception when foreign_key_violation then
    -- a database constraint that the change breaks is a fact, so the act fails and changes nothing (ADR-016 point 4)
    get stacked diagnostics v_con = constraint_name, v_tab = table_name;
    raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: the foreign key % of % does not hold after this change; nothing changed',
      v_con, coalesce(god_kind_names() ->> v_tab, v_tab) using errcode = 'P0001';
  end;
  if v_rows = 0 then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  return jsonb_build_object('status', 'changed', 'kind', p_kind, 'id', p_id, 'sha256', god_subject_sha256(p_kind, p_id));
end $function$;

-- god_delete: the causes that stay (act-party, dependent) ask god_set_aside; a broken foreign key is a fact, answered with
-- core:invariant (a token that an act still names: god_dependents does not walk into god_acts)
create or replace function god_delete(p_kind text, p_id uuid, p_actor uuid, p_request_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_deps jsonb; v_rows jsonb := '[]'::jsonb; v_files jsonb := '[]'::jsonb; d jsonb; v_cause text; v_in_files boolean := false;
        v_n int; v_con text; v_tab text;
begin
  perform maintenance_guard();
  if not god_applying_act_on('god_delete', p_kind, p_id) then
    raise exception 'ERR_FORBIDDEN: [core:invariant] This would break an internal invariant of the records, which no act changes: god_delete runs only inside the GOD act that names its subject' using errcode = 'P0001';
  end if;
  if not god_kind_named(p_kind) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a GOD delete names a record of a declared kind' using errcode = 'P0001';
  end if;
  -- the cause is checked at proposal and at approval; here again, so no path deletes a refused row unless the act names the code
  v_cause := god_not_owner_cause('god_delete', p_kind, p_id::text, '{}'::jsonb);
  if v_cause is not null and not god_set_aside('god:not_owner', p_kind, p_id) then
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
  begin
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
  exception when foreign_key_violation then
    -- a database constraint that the delete breaks is a fact, so the act fails and changes nothing (ADR-016 point 4)
    get stacked diagnostics v_con = constraint_name, v_tab = table_name;
    raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: the foreign key % of % does not hold after this delete; nothing changed',
      v_con, coalesce(god_kind_names() ->> v_tab, v_tab) using errcode = 'P0001';
  end;
  perform set_config('cyberos.god_delete_rows', '', true);
  return jsonb_build_object('status', 'deleted', 'kind', p_kind, 'id', p_id, 'removed', v_deps,
    'files', coalesce((select jsonb_agg(x->>'key') from jsonb_array_elements(v_files) x where x->>'kind' = 'objects'), '[]'::jsonb));
end $function$;

-- the helpers of the exclusions go: nothing calls them now
drop function god_owner_record_kinds();
drop function god_change_refused_kinds();
drop function god_is_owner_row(uuid);


-- ---------------------------------------------------------------------------------------------------------------------------------
-- god_acts: a GOD change or delete of another act's row (DEC-430). The act that applies names that row as its subject and names
-- core:record_immutable on it; else the refusal is core:record_immutable, the code the act names. The act being applied never
-- changes or deletes its own row. Every other write keeps the rules of 0148 and later.
select migration_0176_patch('god_acts_guard()',
$a$declare v_fn text := coalesce(current_setting('cyberos.god_act_fn', true), ''); v_ok boolean;
        v_fixed text[] := array['state', 'applying_txid', 'approved_by', 'decided_at', 'used_at', 'used_txid'];
begin
$a$,
$a$declare v_fn text := coalesce(current_setting('cyberos.god_act_fn', true), ''); v_ok boolean;
        v_fixed text[] := array['state', 'applying_txid', 'approved_by', 'decided_at', 'used_at', 'used_txid'];
        v_act god_acts;
begin
  -- a GOD change or delete of an act's row (DEC-430; 0176, revision v0.29): only by the act that applies in this transaction with
  -- god_change or god_delete on that row
  if tg_op in ('UPDATE', 'DELETE') then
    select * into v_act from god_acts g
     where g.id = try_uuid(nullif(current_setting('cyberos.god_act', true), '')) and g.state = 'applying'
       and g.applying_txid = txid_current() and g.subject_kind = 'god_acts' and g.subject_id = old.id::text
       and g.operation = case tg_op when 'UPDATE' then 'god_change' else 'god_delete' end;
    if found then
      if v_act.id = old.id then
        raise exception 'ERR_UNPROCESSABLE: [core:invariant] This would break an internal invariant of the records, which no act changes: the GOD act being applied does not change or delete its own row' using errcode = 'P0001';
      end if;
      if not god_set_aside('core:record_immutable', 'god_acts', old.id) then
        raise exception 'ERR_UNPROCESSABLE: [core:record_immutable] This is refused because these records are kept as written: an entry is never deleted, and what it records is never changed. Record a new entry instead. Detail: god_acts rows are immutable' using errcode = 'P0001';
      end if;
      return case when tg_op = 'DELETE' then old else new end;
    end if;
  end if;
$a$);


-- ---------------------------------------------------------------------------------------------------------------------------------
-- god_direction_tokens.created_at never changes, also by a GOD act: the 90-day cap of the token counts from it (god.ts GOD_CODES
-- token_created_fixed; on the never list). The trigger runs before god_direction_tokens_guard (the triggers fire by name).
create function god_direction_tokens_created_fixed() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.created_at is distinct from old.created_at then
    raise exception 'ERR_FORBIDDEN: [god:token_created_fixed] The time when a direction token was made is never changed, also not by a GOD act.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function god_direction_tokens_created_fixed() from public, anon, authenticated, service_role;
create trigger god_direction_tokens_created_fixed before update on god_direction_tokens
  for each row execute function god_direction_tokens_created_fixed();


-- ---------------------------------------------------------------------------------------------------------------------------------
-- installation_settings: inside a GOD act, the pending owner recovery's columns do not change, and the row is not deleted while
-- they hold a value (ADR-016 point 4; REQ-DIST-15). No function that a GOD act runs changes them: a handover by a GOD act keeps a
-- pending recovery (0175). The other columns are a subject of a GOD change and delete.
create function installation_settings_recovery_fixed() returns trigger
language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('cyberos.god_act', true), '') <> ''
     and ((tg_op = 'DELETE' and (old.owner_recovery_email is not null or old.owner_recovery_started_at is not null
                                 or old.owner_recovery_decision_id is not null))
          or (tg_op = 'UPDATE' and (new.owner_recovery_email is distinct from old.owner_recovery_email
                                    or new.owner_recovery_started_at is distinct from old.owner_recovery_started_at
                                    or new.owner_recovery_decision_id is distinct from old.owner_recovery_decision_id))) then
    raise exception 'ERR_FORBIDDEN: [god:recovery_cancel_not_owner] A GOD act does not change or delete the pending owner recovery in the installation settings.' using errcode = 'P0001';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke execute on function installation_settings_recovery_fixed() from public, anon, authenticated, service_role;
create trigger installation_settings_god_recovery_fixed before update or delete on installation_settings
  for each row execute function installation_settings_recovery_fixed();


-- ---------------------------------------------------------------------------------------------------------------------------------
-- installation_decisions: the decisions that the recovery and the cancel's chain read (the first owner, each handover, each step of
-- the owner recovery) refuse a GOD change or delete, also when the act names core:record_immutable (ADR-016 point 4; REQ-DIST-15).
-- 0175's refusals stay: the method, the time and the GOD act of every decision, and the insert of a decision of the first owner or
-- of the owner recovery. Another decision is deleted, as before, by an act that names core:record_immutable on it.
create or replace function installation_decisions_owner_fixed() returns trigger
language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('cyberos.god_act', true), '') = '' then return case when tg_op = 'DELETE' then old else new end; end if;
  if (tg_op = 'INSERT' and new.method in ('first-owner', 'owner-recovery-started', 'owner-recovery-cancelled', 'owner-recovery-sign-in'))
     or (tg_op in ('UPDATE', 'DELETE')
         and old.method in ('first-owner', 'handover', 'owner-recovery-started', 'owner-recovery-cancelled', 'owner-recovery-sign-in'))
     or (tg_op = 'UPDATE' and (new.method is distinct from old.method or new.decided_at is distinct from old.decided_at
                               or new.god_act_id is distinct from old.god_act_id)) then
    raise exception 'ERR_FORBIDDEN: [god:recovery_cancel_not_owner] A GOD act does not change or delete a decision of the first owner, of a handover or of the owner recovery. It does not change the method, the time or the GOD act of a decision, and it adds no decision of the first owner or of the owner recovery.' using errcode = 'P0001';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;


-- ---------------------------------------------------------------------------------------------------------------------------------
-- revoke_direction_token: its subject is the token row (0175 named the installation, as no act could name a token yet)
select migration_0176_patch('revoke_direction_token(uuid, uuid, uuid, text)',
$a$and not god_set_aside('god:not_token_revoker', 'installation', god_installation_id()) then$a$,
$a$and not god_set_aside('god:not_token_revoker', 'god_direction_tokens', p_token) then$a$);
select migration_0176_patch('god_operations()',
$a$    ('revoke_direction_token', 'revoke_direction_token', 'installation', null, null, 'none',
     'Revokes the direction token named in the inputs, so no act carries it again.',
     'It cannot be undone: a revoked direction token stays revoked. The person who directs the agent makes a new token.'),$a$,
$a$    ('revoke_direction_token', 'revoke_direction_token', 'god_direction_tokens', 'p_token', null, 'change',
     'Revokes the direction token named as the subject, so no act carries it again.',
     'The record changes in place: a revoked direction token stays revoked, and the person who directs the agent makes a new token; the GOD record keeps the fingerprint of what was there before.'),$a$);

drop function migration_0176_patch(text, text, text, int);
