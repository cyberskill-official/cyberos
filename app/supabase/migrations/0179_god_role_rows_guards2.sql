-- CyberOS SDD - schema v0, part 179: the review fixes of 0177, holding moves and token expiry (T-GOD03-03; revision v0.29; DEC-427,
-- DEC-430, DEC-507; spec SPEC v0.38 REQ-GOD-11; ADR-016 point 4; tasks §43; plan §24a; the security review of 0177).
-- Security-sensitive (access rules): reviewed at high effort. The number is provisional: it takes the next free number at merge.
--
-- god_holders           a GOD change of user_id or granted_by moves or re-attributes a holding, so it is a grant. It is refused
--                       with god:not_owner ("Only the organization owner grants or revokes GOD.") unless the act names
--                       god:not_owner on the holding, and with god:holder_not_admitted when the new holder is a person who is not
--                       admitted, as grant_god refuses. The standing-statement rule of 0177 stays for every kind.
--                       Reading: the security review suggested a refusal of every move, whatever the act names. That conflicts
--                       with the texts: tasks §43 (T-GOD03-03) and plan §24a make god_holders a subject of god_change, god:not_owner
--                       is settable (DEC-427, DEC-507), and REQ-GOD-11 lists the codes never set aside as "only these". So a move
--                       is a grant, under the code of a grant.
-- users_kind_fixed      a change of kind to service while the user holds GOD (a current holding) with no standing statement is
--                       refused with god:standing_statement_missing (never set aside). 0178's version is patched; its recovery
--                       check stays.
-- god_direction_tokens  a GOD change of expires_at only makes a live token end earlier: an extension, and any change of expires_at
--                       once the token has expired or is revoked, is refused with god:direction_missing. An extension makes a
--                       direction the person did not give, so the 90-day cap has no GOD change path. No function updates
--                       expires_at (revoke_direction_token sets revoked_at and revoked_by only).
-- Privileges: no function is new; a replaced or patched function keeps its grants.

-- a patch of one function: the anchor is found exactly once, or the migration stops. Dropped at the end of this migration.
create function migration_0179_patch(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0179: anchor not found exactly once in %: %', p_fn, left(p_old, 120);
  end if;
  execute replace(v_def, p_old, p_new);
end $$;


-- ---------------------------------------------------------------------------------------------------------------------------------
-- god_holders: a move or a re-attribution of a holding is a grant
create or replace function god_holders_service_statement() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' and (new.user_id is distinct from old.user_id or new.granted_by is distinct from old.granted_by) then
    if not god_set_aside('god:not_owner', 'god_holders', old.id) then
      raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner grants or revokes GOD.' using errcode = 'P0001';
    end if;
    if new.user_id is distinct from old.user_id and (select kind from users where id = new.user_id) = 'person' and not is_admitted(new.user_id) then
      raise exception 'ERR_UNPROCESSABLE: [god:holder_not_admitted] Only an admitted person is granted GOD. Detail: holder must be an admitted human user' using errcode = 'P0001';
    end if;
  end if;
  if (select kind from users where id = new.user_id) = 'service'
     and (new.standing_statement is null
          or (tg_op = 'UPDATE' and (new.user_id is distinct from old.user_id or new.standing_statement is distinct from old.standing_statement
                                    or new.standing_statement_sha256 is distinct from old.standing_statement_sha256))) then
    raise exception 'ERR_UNPROCESSABLE: [god:standing_statement_missing] A grant of GOD to an agent or service identity needs the standing statement of the risks the organization owner approves with it.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger god_holders_service_statement on god_holders;
create trigger god_holders_service_statement before insert or update of user_id, granted_by, standing_statement, standing_statement_sha256
  on god_holders for each row execute function god_holders_service_statement();


-- ---------------------------------------------------------------------------------------------------------------------------------
-- users_kind_fixed: a holder of GOD with no standing statement does not become an agent or service identity
select migration_0179_patch('users_kind_fixed()',
$a$raise exception 'ERR_FORBIDDEN: [god:not_owner] A person never becomes an agent or service identity, nor an identity a person.' using errcode = 'P0001'; end;
$a$,
$a$raise exception 'ERR_FORBIDDEN: [god:not_owner] A person never becomes an agent or service identity, nor an identity a person.' using errcode = 'P0001'; end;
    -- a current holding of an agent has its standing statement (0179, the review of 0177): never set aside
    if new.kind = 'service' and exists (select 1 from god_holders h where h.user_id = new.id and h.effective_to is null and h.standing_statement is null) then
      raise exception 'ERR_UNPROCESSABLE: [god:standing_statement_missing] A grant of GOD to an agent or service identity needs the standing statement of the risks the organization owner approves with it.' using errcode = 'P0001';
    end if;
$a$);


-- ---------------------------------------------------------------------------------------------------------------------------------
-- god_direction_tokens_fixed: the expiry is only made earlier, while the token is live
select migration_0179_patch('god_direction_tokens_fixed()',
$a$  if old.revoked_at is not null and (new.revoked_at is distinct from old.revoked_at or new.revoked_by is distinct from old.revoked_by) then$a$,
$a$  if new.expires_at is distinct from old.expires_at and (new.expires_at > old.expires_at or old.expires_at <= now() or old.revoked_at is not null) then
    raise exception 'ERR_FORBIDDEN: [god:direction_missing] An act of an agent that does not run unattended needs a valid direction token a signed-in person created for this session. Detail: a direction token''s expiry is only made earlier, while the token is live' using errcode = 'P0001';
  end if;
  if old.revoked_at is not null and (new.revoked_at is distinct from old.revoked_at or new.revoked_by is distinct from old.revoked_by) then$a$);

drop function migration_0179_patch(text, text, text);
