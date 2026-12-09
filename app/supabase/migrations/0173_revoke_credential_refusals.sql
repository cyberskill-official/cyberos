-- CyberOS SDD — schema v0, part 173: the refusals of revoke_paired_credential (T-CH01-01 as revision v0.27.6 changed it; DEC-468 C1;
-- Gate 1 DEC-474, reading Q1 A; spec SPEC v0.34 REQ-CH-03, REQ-GOD-05, AC-89; ADR-017 point 4; plan §6 row 89).
-- Security-sensitive (access rules): reviewed at high effort.
--
-- revoke_paired_credential  this migration splits the one not-found raise of 0170 in the order of DEC-461: the fact first, then
--                       the rules (REQ-GOD-05, DEC-385):
--                       1. a credential that does not exist: `[core:record_missing]`, 404;
--                       2. an actor who is not admitted: `[core:not_admitted]`, 403;
--                       3. an actor who is neither the credential's person nor S: `[channel:not_credential_party]`, 404 with the
--                          code's sentence and no detail, as for a credential that does not exist (DEC-160).
--                       The function still makes no maintenance check (DEC-452) and writes its log through the helper that makes
--                       none. It reads the credential's person without a lock for the fact, then locks that person's users row
--                       before the admission check, and the credential last: the order of end_admission (0164).
--                       After the lock, it checks again that the credential exists: `[core:record_missing]`, 404. The paired
--                       credential's functions stay outside the GOD act (revision v0.27.5), so these guards do not call
--                       god_set_aside until a revision settles ch01-session-setaside-mechanism.
--                       The two rule codes stay settable (manifest v0.27.6, risk R2).
-- god_rule_texts        adds `channel:not_credential_party`. channels.ts declares it with its sentence and the clears text "The
--                       credential's person or the organization owner revokes it." and adds it to CHANNEL_RULE_CODES.
-- Privileges: unchanged. CREATE OR REPLACE keeps the grant of 0164 (service_role only).

create or replace function revoke_paired_credential(p_credential uuid, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_person uuid; c paired_credentials;
begin
  -- no maintenance_guard: a revocation also works during a maintenance window (DEC-452)
  v_resp := replay(p_request_id, 'revoke_paired_credential', p_actor); if v_resp is not null then return v_resp; end if;
  -- a fact: no such credential (REQ-GOD-05, DEC-385)
  select x.user_id into v_person from paired_credentials x where x.id = p_credential;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  -- the users row first, before the admission check and the credential: the order of end_admission (security review of 08ac048bb)
  perform 1 from users u where u.id = v_person for key share;
  -- a rule: only an admitted person revokes a credential
  if p_actor is null or not is_admitted(p_actor) then
    raise exception 'ERR_FORBIDDEN: [core:not_admitted] Only an admitted person does this.' using errcode = 'P0001';
  end if;
  -- a rule: a person who is not a party is told only that no such credential exists (DEC-160)
  if v_person <> p_actor and not is_org_admin(p_actor) then
    raise exception 'ERR_NOT_FOUND: [channel:not_credential_party] This is refused because only the credential''s person and the organization owner see it.' using errcode = 'P0002';
  end if;
  select * into c from paired_credentials where id = p_credential for update;
  -- a fact again: a delete between the read without a lock and this lock leaves no row (review L1 of 69655c9ca)
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if c.revoked_at is not null then
    v_resp := jsonb_build_object('status', 'unchanged', 'credential_id', c.id, 'state', 'revoked', 'revoked_at', c.revoked_at);
  else
    update paired_credentials set revoked_at = now(), revoked_by = p_actor where id = c.id;
    v_resp := jsonb_build_object('status', 'revoked', 'credential_id', c.id, 'state', 'revoked', 'revoked_at', now());
  end if;
  return god_log_and_return(p_request_id, 'revoke_paired_credential', p_actor, v_resp);   -- the helper makes no maintenance check
end $$;

do $patch$
declare
  v_def text;
  v_old constant text := $a$    ('channel:paired_not_god', 'A paired credential is never a GOD holding.', 'What the act lets through stays recorded; this act does not undo it.'),$a$;
  v_new constant text := $a$    ('channel:paired_not_god', 'A paired credential is never a GOD holding.', 'What the act lets through stays recorded; this act does not undo it.'),
    -- T-CH01-01 (revision v0.27.6, DEC-468 C1)
    ('channel:not_credential_party', 'This is refused because only the credential''s person and the organization owner see it.', 'What the act lets through stays recorded; this act does not undo it.'),$a$;
begin
  v_def := pg_get_functiondef('god_rule_texts()'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then raise exception '0173: anchor not found exactly once in god_rule_texts'; end if;
  execute replace(v_def, v_old, v_new);
end $patch$;
