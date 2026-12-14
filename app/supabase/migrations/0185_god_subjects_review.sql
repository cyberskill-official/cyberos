-- CyberOS SDD - schema v0, part 185: the review fixes of fc59262e5 for the subjects of a GOD change and delete (T-GOD03-03;
-- revision v0.29; DEC-427, DEC-430, DEC-507; spec SPEC v0.38 REQ-GOD-01, REQ-GOD-04, REQ-GOD-05, REQ-GOD-11; ADR-016 point 4;
-- AC-GOD-01, AC-GOD-04; plan §24a; the C-37 review of fc59262e5, findings H-2, M-1, M-2 and M-5). The number is provisional: it
-- takes the next free number at merge. Security-sensitive (who is S, who holds GOD): reviewed at high effort.
--
-- god_not_owner_cause  (H-2) the causes of god:not_owner that 0176 removed come back, each settable: an act that names
--                      god:not_owner on the record sets it aside (REQ-GOD-11, DEC-248). A GOD change or delete of a row of a
--                      holding, of the owner's role, of an identity or its credential, of a paired credential, a pairing
--                      authorization, an approval request or a request grant: holding-record. Of the installation settings:
--                      owner-settings. Of a sign-in handover: sign-in-handover. Of a change of who answers for an identity:
--                      answerable-change. Of the users row of S, of a current holder or of an identity: owner-row (a change of
--                      S's email included, REQ-GOD-04). A GOD change of a person's admitted_at or admitted_by: user-admission. A
--                      delete whose dependents include such a row: dependent. ADR-016 point 4 names each of these rows.
--                      user-id and user-email do not come back: REQ-GOD-05 says no GOD change is refused for a users row's id
--                      or email. Reading: these causes are for god_change and god_delete only. Another operation on such a row
--                      has its own guard, as 0176 left it.
-- god_change           (H-2) checks the cause when it applies, and asks god_set_aside, as god_delete does.
-- god_holders          (M-1) a GOD change that starts or ends a holding (effective_to), or moves its start (effective_from), needs
--                      god:not_owner, as a change of the holder or the granter does. A GOD change that starts, ends or moves a
--                      holding writes the grant entry and the revocation entry it makes (AC-GOD-01, REQ-GOD-01). The entry's
--                      approver is the act's approver.
--                      (M-2) a GOD change of the granter of an agent's or service identity's holding is refused
--                      god:standing_statement_missing: the granter approved the standing statement (plan §24a, AC-GOD-04).
-- god_change, god_delete  (M-5) a broken unique key, check or not-null rule fails the act with core:invariant, as a broken
--                      foreign key does (REQ-GOD-05).
-- Privileges: god_owner_record_kinds and god_is_owner_row are granted to no role. A patched or replaced function keeps its grants.

create function migration_0185_patch(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0185: anchor not found exactly once in %: %', p_fn, left(p_old, 120);
  end if;
  execute replace(v_def, p_old, p_new);
end $$;


-- ---------------------------------------------------------------------------------------------------------------------------------
-- H-2: the causes of god:not_owner
create function god_owner_record_kinds() returns text[]
language sql immutable set search_path = public as $$
  select array['god_holders', 'org_admins', 'service_identities', 'service_credentials', 'paired_credentials', 'pairing_authorizations',
               'approval_requests', 'request_grants']
$$;
revoke all on function god_owner_record_kinds() from public, anon, authenticated, service_role;

-- the users row of S, of a current holder or of an agent or service identity
create function god_is_owner_row(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_user is not null and (
    exists (select 1 from org_admins o where o.user_id = p_user and o.effective_to is null)
    or exists (select 1 from god_holders h where h.user_id = p_user and h.effective_to is null)
    or exists (select 1 from users u where u.id = p_user and u.kind = 'service'))
$$;
revoke all on function god_is_owner_row(uuid) from public, anon, authenticated, service_role;

create or replace function god_not_owner_cause(p_operation text, p_kind text, p_id text, p_args jsonb) returns text
language plpgsql stable security definer set search_path = public as $$
declare op record; v_id uuid := try_uuid(p_id); v_fields jsonb := coalesce(p_args->'p_fields', '{}'::jsonb); d jsonb; v_addr text;
begin
  select * into op from god_operations() o where o.name = p_operation;
  if op.name is null or op.change not in ('change', 'delete') then
    return null;
  end if;
  -- the rows of a holding and of who is S (ADR-016 point 4; 0185, the review of fc59262e5, H-2)
  if p_operation in ('god_change', 'god_delete') then
    if p_kind = any(god_owner_record_kinds()) then return 'holding-record'; end if;
    if p_kind = 'installation_settings' then return 'owner-settings'; end if;
    if p_kind = 'shell_handovers' then return 'sign-in-handover'; end if;
    if p_kind = 'service_identity_answerable_changes' then return 'answerable-change'; end if;
    if p_kind = 'users' and god_is_owner_row(v_id) then return 'owner-row'; end if;
  end if;
  -- admit_user as an act admits only an auth.users account, under that account's own address (revision v0.26.3)
  if p_operation = 'admit_user' then
    v_addr := god_sign_in_address(v_id);
    if v_addr is null or lower(btrim(coalesce(p_args->>'p_email', ''))) is distinct from v_addr
       or exists (select 1 from users u where u.id = v_id and lower(btrim(coalesce(u.email, ''))) is distinct from v_addr) then
      return 'admission-account';
    end if;
  end if;
  -- an admission starts only by admit_user and ends only by end_admission (revision v0.27.3, DEC-457)
  if p_kind = 'users' and p_operation = 'god_change' and v_fields ?| array['admitted_at', 'admitted_by'] then
    return 'user-admission';
  end if;
  -- a person whom an act or a direction token names (review of 7977ca3a9, database L-1; DEC-435)
  if p_kind = 'users' and p_operation = 'god_delete' and god_user_in_acts(v_id) then return 'act-party'; end if;
  -- a delete whose dependents include a row that a cause above names
  if p_operation = 'god_delete' and p_id is not null and god_kind_named(p_kind) then
    for d in select x from jsonb_array_elements(god_dependents(p_kind, p_id)) x loop
      if d->>'kind' = any(god_owner_record_kinds() || array['installation_settings', 'shell_handovers', 'service_identity_answerable_changes'])
         or (d->>'kind' = 'users' and (god_is_owner_row(try_uuid(d->>'key')) or god_user_in_acts(try_uuid(d->>'key')))) then
        return 'dependent';
      end if;
    end loop;
  end if;
  return null;
end $$;

create or replace function god_not_owner_cause_text(p_cause text) returns text
language sql immutable set search_path = public as $$
  select case p_cause
    when 'holding-record' then 'A holding, the organization owner''s record and the agents and credentials they name change through a grant, a revocation, a retirement or the end of an admission.'
    when 'owner-settings' then 'The installation settings hold the first owner''s address and the pending owner recovery, and they are not changed or deleted.'
    when 'sign-in-handover' then 'A sign-in handover starts a session as the person it names, and it is not changed or deleted.'
    when 'owner-row' then 'The record of the organization owner, of a GOD holder or of an agent or service identity is not changed or deleted.'
    when 'user-admission' then 'A change of a person''s record never changes their admission.'
    when 'answerable-change' then 'A change of the person who answers for an agent or service identity is kept as written, and it is not changed or deleted.'
    when 'admission-account' then 'Only a signed-in account is admitted, under that account''s own sign-in address.'
    when 'act-party' then 'A GOD act or a direction token names this person, so this person''s record is not deleted.'
    when 'dependent' then 'This delete would also delete a record that is not changed or deleted, as the statement lists it.'
  end
$$;

create or replace function god_raise_not_owner(p_cause text) returns void
language plpgsql immutable set search_path = public as $$
begin
  if p_cause = 'holding-record' then raise exception 'ERR_FORBIDDEN: [god:not_owner] A holding, the organization owner''s record and the agents and credentials they name change through a grant, a revocation, a retirement or the end of an admission.' using errcode = 'P0001'; end if;
  if p_cause = 'owner-settings' then raise exception 'ERR_FORBIDDEN: [god:not_owner] The installation settings hold the first owner''s address and the pending owner recovery, and they are not changed or deleted.' using errcode = 'P0001'; end if;
  if p_cause = 'sign-in-handover' then raise exception 'ERR_FORBIDDEN: [god:not_owner] A sign-in handover starts a session as the person it names, and it is not changed or deleted.' using errcode = 'P0001'; end if;
  if p_cause = 'owner-row' then raise exception 'ERR_FORBIDDEN: [god:not_owner] The record of the organization owner, of a GOD holder or of an agent or service identity is not changed or deleted.' using errcode = 'P0001'; end if;
  if p_cause = 'user-admission' then raise exception 'ERR_FORBIDDEN: [god:not_owner] A change of a person''s record never changes their admission.' using errcode = 'P0001'; end if;
  if p_cause = 'answerable-change' then raise exception 'ERR_FORBIDDEN: [god:not_owner] A change of the person who answers for an agent or service identity is kept as written, and it is not changed or deleted.' using errcode = 'P0001'; end if;
  if p_cause = 'admission-account' then raise exception 'ERR_FORBIDDEN: [god:not_owner] Only a signed-in account is admitted, under that account''s own sign-in address.' using errcode = 'P0001'; end if;
  if p_cause = 'act-party' then raise exception 'ERR_FORBIDDEN: [god:not_owner] A GOD act or a direction token names this person, so this person''s record is not deleted.' using errcode = 'P0001'; end if;
  if p_cause = 'dependent' then raise exception 'ERR_FORBIDDEN: [god:not_owner] This delete would also delete a record that is not changed or deleted, as the statement lists it.' using errcode = 'P0001'; end if;
  raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner grants or revokes GOD.' using errcode = 'P0001';
end $$;

-- god_change checks the cause when it applies (H-2)
select migration_0185_patch('god_change(text, text, jsonb, uuid, uuid)',
$a$declare v_cols text; v_rows int; v_con text; v_tab text; v_sha text;$a$,
$a$declare v_cols text; v_rows int; v_con text; v_tab text; v_sha text; v_cause text; v_state text; v_col text;$a$);
select migration_0185_patch('god_change(text, text, jsonb, uuid, uuid)',
$a$  select string_agg(format('%I', k), ', ' order by k) into v_cols from jsonb_object_keys(p_fields) k;$a$,
$a$  -- the cause is checked at proposal and at approval; here again, so no path changes a refused row unless the act names the code
  -- (0185, the review of fc59262e5, H-2)
  v_cause := god_not_owner_cause('god_change', p_kind, p_id, jsonb_build_object('p_fields', p_fields));
  if v_cause is not null and not god_set_aside('god:not_owner', p_kind, p_id) then
    perform god_raise_not_owner(v_cause);
  end if;
  select string_agg(format('%I', k), ', ' order by k) into v_cols from jsonb_object_keys(p_fields) k;$a$);


-- ---------------------------------------------------------------------------------------------------------------------------------
-- M-5: each constraint that a GOD change or delete breaks fails the act with core:invariant
select migration_0185_patch('god_change(text, text, jsonb, uuid, uuid)',
$a$  exception when foreign_key_violation then
    -- a database constraint that the change breaks is a fact, so the act fails and changes nothing (ADR-016 point 4)
    get stacked diagnostics v_con = constraint_name, v_tab = table_name;
    raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: the foreign key % of % does not hold after this change; nothing changed',
      v_con, coalesce(god_kind_names() ->> v_tab, v_tab) using errcode = 'P0001';$a$,
$a$  exception when foreign_key_violation or unique_violation or check_violation or not_null_violation then
    -- a database constraint that the change breaks (a foreign key, a unique key, a check, a not-null rule) is a fact, so the act
    -- fails and changes nothing (ADR-016 point 4, REQ-GOD-05; 0185, the review of fc59262e5, M-5)
    get stacked diagnostics v_state = returned_sqlstate, v_con = constraint_name, v_tab = table_name, v_col = column_name;
    raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: the % % of % does not hold after this change; nothing changed',
      case v_state when '23503' then 'foreign key' when '23505' then 'unique key' when '23514' then 'check' else 'not-null rule of' end,
      coalesce(nullif(v_con, ''), v_col), coalesce(god_kind_names() ->> v_tab, v_tab) using errcode = 'P0001';$a$);
select migration_0185_patch('god_delete(text, text, uuid, uuid)',
$a$        v_n int; v_con text; v_tab text;$a$,
$a$        v_n int; v_con text; v_tab text; v_state text; v_col text;$a$);
select migration_0185_patch('god_delete(text, text, uuid, uuid)',
$a$  exception when foreign_key_violation then
    -- a database constraint that the delete breaks is a fact, so the act fails and changes nothing (ADR-016 point 4)
    get stacked diagnostics v_con = constraint_name, v_tab = table_name;
    raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: the foreign key % of % does not hold after this delete; nothing changed',
      v_con, coalesce(god_kind_names() ->> v_tab, v_tab) using errcode = 'P0001';$a$,
$a$  exception when foreign_key_violation or unique_violation or check_violation or not_null_violation then
    -- a database constraint that the delete breaks is a fact, so the act fails and changes nothing (ADR-016 point 4, REQ-GOD-05;
    -- 0185, the review of fc59262e5, M-5)
    get stacked diagnostics v_state = returned_sqlstate, v_con = constraint_name, v_tab = table_name, v_col = column_name;
    raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: the % % of % does not hold after this delete; nothing changed',
      case v_state when '23503' then 'foreign key' when '23505' then 'unique key' when '23514' then 'check' else 'not-null rule of' end,
      coalesce(nullif(v_con, ''), v_col), coalesce(god_kind_names() ->> v_tab, v_tab) using errcode = 'P0001';$a$);


-- ---------------------------------------------------------------------------------------------------------------------------------
-- M-1 and M-2: a GOD change of a holding
create or replace function god_holders_service_statement() returns trigger
language plpgsql set search_path = public as $$
declare v_act boolean := false; v_approver uuid; v_old_live boolean; v_new_live boolean; v_moved boolean;
begin
  if tg_op = 'UPDATE' then
    v_act := god_applying_act_on('god_change', 'god_holders', old.id::text);
    v_moved := new.user_id is distinct from old.user_id;
    -- a move, a new granter, and under a GOD change a start, an end or a moved start of the holding: each is a grant or a revocation
    -- (reading 2; 0185, the review of fc59262e5, M-1)
    if v_moved or new.granted_by is distinct from old.granted_by
       or (v_act and (new.effective_to is distinct from old.effective_to or new.effective_from is distinct from old.effective_from)) then
      if not god_set_aside('god:not_owner', 'god_holders', old.id) then
        raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner grants or revokes GOD.' using errcode = 'P0001';
      end if;
    end if;
    if v_moved and (select kind from users where id = new.user_id) = 'person' and not is_admitted(new.user_id) then
      raise exception 'ERR_UNPROCESSABLE: [god:holder_not_admitted] Only an admitted person is granted GOD. Detail: holder must be an admitted human user' using errcode = 'P0001';
    end if;
    -- the granter of an identity's holding approved its standing statement (plan §24a, AC-GOD-04; 0185, the review of fc59262e5, M-2)
    if new.granted_by is distinct from old.granted_by and (select kind from users where id = new.user_id) = 'service' then
      raise exception 'ERR_UNPROCESSABLE: [god:standing_statement_missing] A grant of GOD to an agent or service identity needs the standing statement of the risks the organization owner approves with it. Detail: the granter of an identity''s holding is the person who approved its statement, and it does not change' using errcode = 'P0001';
    end if;
  end if;
  if (select kind from users where id = new.user_id) = 'service'
     and (new.standing_statement is null
          or (tg_op = 'UPDATE' and (new.user_id is distinct from old.user_id or new.standing_statement is distinct from old.standing_statement
                                    or new.standing_statement_sha256 is distinct from old.standing_statement_sha256))) then
    raise exception 'ERR_UNPROCESSABLE: [god:standing_statement_missing] A grant of GOD to an agent or service identity needs the standing statement of the risks the organization owner approves with it.' using errcode = 'P0001';
  end if;
  -- the grant and the revocation that a GOD change makes, each one entry (REQ-GOD-01, AC-GOD-01; M-1)
  if v_act then
    select a.approved_by into v_approver from god_acts a where a.id = nullif(current_setting('cyberos.god_act', true), '')::uuid;
    v_old_live := old.effective_to is null; v_new_live := new.effective_to is null;
    if v_old_live and (not v_new_live or v_moved) then
      perform god_holding_entry('revocation', 'god_change', old.user_id, old.granted_by, v_approver, 'god_holders', old.id);
    end if;
    if v_new_live and (not v_old_live or v_moved) then
      perform god_holding_entry('grant', 'god_change', new.user_id, new.granted_by, v_approver, 'god_holders', new.id);
    end if;
  end if;
  return new;
end $$;
drop trigger god_holders_service_statement on god_holders;
create trigger god_holders_service_statement
  before insert or update of user_id, granted_by, standing_statement, standing_statement_sha256, effective_to, effective_from on god_holders
  for each row execute function god_holders_service_statement();

drop function migration_0185_patch(text, text, text);
