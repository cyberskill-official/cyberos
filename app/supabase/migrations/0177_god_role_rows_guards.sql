-- CyberOS SDD - schema v0, part 177: the review fixes H-1, M-1 and M-2 of 0176 (T-GOD03-03; revision v0.29; DEC-430; spec SPEC v0.38
-- REQ-GOD-11; ADR-016 point 4; plan §24a; the security review of 0176). The rows of the GOD role became subjects of god_change and
-- god_delete in 0176. These guards keep the act's own mechanism, which is on the never list, in each of those rows.
-- Security-sensitive (access rules): reviewed at high effort. The number is provisional: it takes the next free number at merge.
--
-- H-1 god_holders           a service holding keeps the standing statement its grant approved. god_holders_service_statement
--                           also fires on an update of the holder or of the statement, and raises god:standing_statement_missing.
--                           god_holders stays a subject of a GOD change and delete.
-- M-1 god_acts_guard        a GOD change of another act's row changes only its request_id. A column of the act's own mechanism
--                           refuses with the never-list code that fits: god:act_not_proposed (state), god:statement_not_approved
--                           (what the approver approved), god:not_god_holder (holder), god:act_not_usable (use) and
--                           god:direction_missing (direction). A GOD delete of another act's row stays allowed (DEC-430).
-- M-2 god_direction_tokens  god_direction_tokens_fixed replaces 0176's god_direction_tokens_created_fixed: created_at refuses with
--                           god:token_created_fixed; the identity, the person, the session and the hash, and a revocation once
--                           made, refuse with god:direction_missing. A revocation and an earlier expiry are made as before.
-- Privileges: god_acts_changed and god_direction_tokens_fixed are granted to no role.

-- a patch of one function: the anchor is found exactly once, or the migration stops. Dropped at the end of this migration.
create function migration_0177_patch(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0177: anchor not found exactly once in %: %', p_fn, left(p_old, 120);
  end if;
  execute replace(v_def, p_old, p_new);
end $$;


-- ---------------------------------------------------------------------------------------------------------------------------------
-- H-1: god_holders. A GOD change of a holding (a subject from 0176) does not remove the standing statement of a service holding,
-- change it, or move the holding to an agent (god:standing_statement_missing, the act's own mechanism, on the never list).
create or replace function god_holders_service_statement() returns trigger
language plpgsql set search_path = public as $$
begin
  if (select kind from users where id = new.user_id) = 'service'
     and (new.standing_statement is null
          or (tg_op = 'UPDATE' and (new.user_id is distinct from old.user_id or new.standing_statement is distinct from old.standing_statement
                                    or new.standing_statement_sha256 is distinct from old.standing_statement_sha256))) then
    raise exception 'ERR_UNPROCESSABLE: [god:standing_statement_missing] A grant of GOD to an agent or service identity needs the standing statement of the risks the organization owner approves with it.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger god_holders_service_statement on god_holders;
create trigger god_holders_service_statement before insert or update of user_id, standing_statement, standing_statement_sha256 on god_holders
  for each row execute function god_holders_service_statement();


-- ---------------------------------------------------------------------------------------------------------------------------------
-- M-1: god_acts. Whether any of the named columns differs between two versions of an act's row; read only by god_acts_guard.
create function god_acts_changed(p_old god_acts, p_new god_acts, p_cols text[]) returns boolean
language sql immutable set search_path = public as $$
  select exists (select 1 from unnest(p_cols) c where to_jsonb(p_new) -> c is distinct from to_jsonb(p_old) -> c)
$$;
revoke execute on function god_acts_changed(god_acts, god_acts, text[]) from public, anon, authenticated, service_role;

select migration_0177_patch('god_acts_guard()',
$a$      if not god_set_aside('core:record_immutable', 'god_acts', old.id) then
        raise exception 'ERR_UNPROCESSABLE: [core:record_immutable] This is refused because these records are kept as written: an entry is never deleted, and what it records is never changed. Record a new entry instead. Detail: god_acts rows are immutable' using errcode = 'P0001';
      end if;
      return case when tg_op = 'DELETE' then old else new end;$a$,
$a$      if not god_set_aside('core:record_immutable', 'god_acts', old.id) then
        raise exception 'ERR_UNPROCESSABLE: [core:record_immutable] This is refused because these records are kept as written: an entry is never deleted, and what it records is never changed. Record a new entry instead. Detail: god_acts rows are immutable' using errcode = 'P0001';
      end if;
      -- a GOD change of another act's row changes no column of the act's own mechanism, which is on the never list (plan §24a;
      -- REQ-GOD-11; the review of 0176, M-1). Each group answers with the never-list code that fits. Only request_id changes.
      if tg_op = 'UPDATE' then
        if god_acts_changed(old, new, array['state', 'decided_at', 'applying_txid']) then
          raise exception 'ERR_CONFLICT: [god:act_not_proposed] Only a proposed GOD act is approved or cancelled. Detail: a GOD change of another act does not change its state' using errcode = 'P0001';
        end if;
        if god_acts_changed(old, new, array['id', 'approved_by', 'operation', 'args', 'operation_input', 'rule_codes', 'subject_kind', 'subject_id',
                                            'subject_sha256', 'subject_project', 'statement', 'statement_sha256', 'unattended']) then
          raise exception 'ERR_FORBIDDEN: [god:statement_not_approved] A GOD act runs only once its approver approves the statement of the risks, naming that statement''s fingerprint. Detail: a GOD change of another act does not change what its approver approved' using errcode = 'P0001';
        end if;
        if god_acts_changed(old, new, array['holder', 'holder_ref']) then
          raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act. Detail: a GOD change of another act does not change its holder' using errcode = 'P0001';
        end if;
        if god_acts_changed(old, new, array['used_at', 'used_txid', 'run_request_id', 'created_at']) then
          raise exception 'ERR_FORBIDDEN: [god:act_not_usable] This GOD act cannot be used here: it is not applied, already used, too old, of another holder or subject, or its holder is no longer a current GOD holder. Detail: a GOD change of another act does not change its use' using errcode = 'P0001';
        end if;
        if god_acts_changed(old, new, array['direction_token', 'session_id', 'directing_user_id']) then
          raise exception 'ERR_FORBIDDEN: [god:direction_missing] An act of an agent that does not run unattended needs a valid direction token a signed-in person created for this session. Detail: a GOD change of another act does not change its direction' using errcode = 'P0001';
        end if;
        if (to_jsonb(new) - 'request_id') is distinct from (to_jsonb(old) - 'request_id') then
          raise exception 'ERR_UNPROCESSABLE: [core:invariant] This would break an internal invariant of the records, which no act changes: a GOD change of another act changes only its request_id' using errcode = 'P0001';
        end if;
      end if;
      return case when tg_op = 'DELETE' then old else new end;$a$);


-- ---------------------------------------------------------------------------------------------------------------------------------
-- M-2: god_direction_tokens. A token keeps the time it was made (the 90-day cap counts from it), the identity, the person, the
-- session and the hash it names, and a revocation once made, also by a GOD act: the direction token is part of the act's own
-- mechanism (REQ-GOD-11, plan §24a). The trigger runs before god_direction_tokens_guard (the triggers fire by name).
drop trigger god_direction_tokens_created_fixed on god_direction_tokens;
drop function god_direction_tokens_created_fixed();
create function god_direction_tokens_fixed() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.created_at is distinct from old.created_at then
    raise exception 'ERR_FORBIDDEN: [god:token_created_fixed] The time when a direction token was made is never changed, also not by a GOD act.' using errcode = 'P0001';
  end if;
  if new.identity is distinct from old.identity or new.person is distinct from old.person or new.session_id is distinct from old.session_id
     or new.token_sha256 is distinct from old.token_sha256 then
    raise exception 'ERR_FORBIDDEN: [god:direction_missing] An act of an agent that does not run unattended needs a valid direction token a signed-in person created for this session. Detail: a direction token keeps the identity, the person, the session and the hash it names' using errcode = 'P0001';
  end if;
  if old.revoked_at is not null and (new.revoked_at is distinct from old.revoked_at or new.revoked_by is distinct from old.revoked_by) then
    raise exception 'ERR_FORBIDDEN: [god:direction_missing] An act of an agent that does not run unattended needs a valid direction token a signed-in person created for this session. Detail: a revoked direction token stays revoked' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function god_direction_tokens_fixed() from public, anon, authenticated, service_role;
create trigger god_direction_tokens_fixed before update on god_direction_tokens
  for each row execute function god_direction_tokens_fixed();

drop function migration_0177_patch(text, text, text);
