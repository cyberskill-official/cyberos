-- CyberOS SDD — schema v0, part 172: the refusals of an agent account (T-AGT01-01 as revision v0.27.6 changed it; DEC-468 A1 and A2;
-- Gate 1 DEC-474, readings Q1 to Q3 A; spec SPEC v0.34 REQ-AGT-02, REQ-GOD-02; ADR-019 points 1 and 6; plan §6 rows AGT-01 and 91).
-- Security-sensitive (access rules): reviewed at high effort.
--
-- agent_account_not_current_detail  the one function that says why an agent account is not current: "the agent account is retired"
--                       or "the agent account has no current credential". It answers null for a current agent account and for a user
--                       that is not an agent account. It reads service_identities.retired_at and agent_account_current (0165), so
--                       the two causes and the state "current" come from one place.
-- add_member            add_member refuses an agent account that is retired or has no current credential with
--                       `[agent:account_not_current]`, 403, in the place of `[sdd:person_not_admitted]` (422). The detail names the
--                       cause (Q3 A). The guard asks god_set_aside for the new code, on the project, as the guard before it did.
-- role_holder_person_only  the memberships trigger refuses an agent account that is not current with the same code and detail.
--                       An act on the membership row or on its project sets it aside. The project is add_member's own subject,
--                       so a GOD act that names the code lets add_member add the account (review round 1, M1). Every other
--                       refusal of the trigger keeps `[core:not_admitted]`, set aside on the row only, as before: a `job`
--                       identity on memberships, and every service identity on approver_assignments and
--                       evidence_reviewer_designations.
-- create_inference_request  a local AI job (its profile's route is not `cloud`) of an agent account that holds no GOD is refused
--                       `[inference:agent_needs_god]`, 403 (DEC-468 A2, Q2 A). The guard comes after the membership check, when the
--                       named or default profile is known, and before `[inference:identity_unattested]`. With no profile the request
--                       is refused as before (`profile_unavailable`). A `job` identity, a person and the cloud path do not change.
--                       The GOD holding is read with the channel session, as inference_admitted reads it (0165).
-- job_held, job_renew   for an agent account that is neither a member nor a GOD holder, the second sentence of the refusal is "An
--                       agent account runs a cloud AI job only while it is a current member of the project or holds GOD." The code
--                       `[god:not_god_holder]` and the first sentence stay. A `job` identity keeps the message of 0147.
-- god_rule_texts        adds `agent:account_not_current` and `inference:agent_needs_god`. Both are settable rule codes (Q1 A):
--                       agents.ts AGENT_CODES and god.ts GOD_ROUTE_CODES declare them with these sentences.
-- Privileges: agent_account_not_current_detail has EXECUTE for service_role and for no client role, as agent_account_current: the
-- memberships trigger runs as the writer, and the service role's direct write must reach the declared refusal. Patched functions
-- keep their grants.

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the cause, read in one place
create or replace function agent_account_not_current_detail(p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when s.retired_at is not null then 'the agent account is retired'
              when not agent_account_current(p_user) then 'the agent account has no current credential' end
    from service_identities s where s.user_id = p_user and s.purpose = 'agent';
$$;
revoke execute on function agent_account_not_current_detail(uuid) from public, anon, authenticated;
grant execute on function agent_account_not_current_detail(uuid) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- add_member, job_held, job_renew and god_rule_texts: each anchor is found exactly once, or the migration stops
do $patch$
declare
  v_def text;
  v_old1 constant text := $a$if not god_set_aside('sdd:person_not_admitted', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:person_not_admitted] This is refused because the person named must be an admitted person, not an agent or service identity. Name an admitted person. Detail: the agent account is retired or has no current credential' using errcode = 'P0001'; end if;$a$;
  v_new1 constant text := $a$if not god_set_aside('agent:account_not_current', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [agent:account_not_current] This is refused because the agent account is retired or has no current credential. Detail: %', agent_account_not_current_detail(p_user) using errcode = 'P0001'; end if;$a$;   -- one line of add_member: no comment in it, or it hides the end of the line
  v_old2 constant text := $a$    if is_service_user(p_user) then
      raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act. An agent or service identity runs AI jobs only while it holds GOD.' using errcode = 'P0001';
    end if;$a$;
  v_new2 constant text := $a$    if is_service_user(p_user) then
      if exists (select 1 from service_identities where user_id = p_user and purpose = 'agent') then   -- 0172 (revision v0.27.6 part 5)
        raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act. An agent account runs a cloud AI job only while it is a current member of the project or holds GOD.' using errcode = 'P0001';
      end if;
      raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act. An agent or service identity runs AI jobs only while it holds GOD.' using errcode = 'P0001';
    end if;$a$;
  v_old3 constant text := $a$     ('agent:not_request_party', 'This is refused because only the person who raised the request and the person the rule names see it.', 'What the act lets through stays recorded; this act does not undo it.')$a$;
  v_new3 constant text := $a$     ('agent:not_request_party', 'This is refused because only the person who raised the request and the person the rule names see it.', 'What the act lets through stays recorded; this act does not undo it.'),
     -- T-AGT01-01 (revision v0.27.6, DEC-468 A1 and A2)
     ('agent:account_not_current', 'This is refused because the agent account is retired or has no current credential.', 'What the act lets through stays recorded; this act does not undo it.'),
     ('inference:agent_needs_god', 'A local AI job of an agent account runs only through a GOD act that the account holds.', 'What the act lets through stays recorded; this act does not undo it.')$a$;
begin
  v_def := pg_get_functiondef('add_member(uuid, uuid, uuid, uuid)'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old1, ''))) / length(v_old1) <> 1 then raise exception '0172: anchor 1 not found exactly once in add_member'; end if;
  execute replace(v_def, v_old1, v_new1);
  v_def := pg_get_functiondef('job_held(uuid, uuid, uuid, uuid, uuid)'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old2, ''))) / length(v_old2) <> 1 then raise exception '0172: anchor 2 not found exactly once in job_held'; end if;
  execute replace(v_def, v_old2, v_new2);
  v_def := pg_get_functiondef('job_renew(uuid, uuid, uuid, uuid, uuid, integer)'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old2, ''))) / length(v_old2) <> 1 then raise exception '0172: anchor 2 not found exactly once in job_renew'; end if;
  execute replace(v_def, v_old2, v_new2);
  v_def := pg_get_functiondef('god_rule_texts()'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old3, ''))) / length(v_old3) <> 1 then raise exception '0172: anchor 3 not found exactly once in god_rule_texts'; end if;
  execute replace(v_def, v_old3, v_new3);
end $patch$;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the memberships trigger: an agent account that is not current gets its own code (0165's text, with that branch added)
create or replace function role_holder_person_only() returns trigger
language plpgsql set search_path = public as $$
declare v_detail text;
begin
  if exists (select 1 from users where id = new.user_id and kind = 'service')
     and not (tg_table_name = 'memberships' and agent_account_current(new.user_id)) then   -- 0165: an agent account is a member (ADR-019 point 1)
    if tg_table_name = 'memberships' then v_detail := agent_account_not_current_detail(new.user_id); end if;
    if v_detail is not null then   -- 0172 (DEC-468 A1): an agent account that is retired or has no current credential
      -- an act on the membership row, or on its project (add_member's subject), sets it aside (review round 1, M1)
      <<god_aside>> begin if coalesce(current_setting('cyberos.god_act', true), '') <> '' then if god_set_aside('agent:account_not_current', tg_table_name::text, (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end ->> 'id')) then exit god_aside; end if; end if;
        <<god_aside>> begin if coalesce(current_setting('cyberos.god_act', true), '') <> '' then if god_set_aside('agent:account_not_current', 'projects', new.project_id::text) then exit god_aside; end if; end if; raise exception 'ERR_FORBIDDEN: [agent:account_not_current] This is refused because the agent account is retired or has no current credential. Detail: %', v_detail using errcode = 'P0001'; end;
      end;
    else
      <<god_aside>> begin if coalesce(current_setting('cyberos.god_act', true), '') <> '' then if god_set_aside('core:not_admitted', tg_table_name::text, (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end ->> 'id')) then exit god_aside; end if; end if; raise exception 'ERR_FORBIDDEN: [core:not_admitted] Only an admitted person does this: an agent or service identity holds no project role, and only a current agent account holds a membership.' using errcode = 'P0001'; end;
    end if;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- create_inference_request: the new guard, after the profile is known and before inference:identity_unattested
do $patch$
declare
  v_def text;
  v_old constant text := $a$  -- no attestation covers an agent or service identity, so its local job that needs one would never run (T-GOD02-05)$a$;
  v_new constant text := $a$  -- 0172 (DEC-468 A2): an agent account without GOD cannot claim a local job. This guard refuses the job, so it does not wait until it expires
  if v_pid is not null and v_proute <> 'cloud' and exists (select 1 from service_identities where user_id = p_actor and purpose = 'agent')
     and not is_current_god(p_actor, 'session') then
    if not god_set_aside('inference:agent_needs_god', 'conversations', p_conversation) then
      raise exception 'ERR_FORBIDDEN: [inference:agent_needs_god] A local AI job of an agent account runs only through a GOD act that the account holds.' using errcode = 'P0001';
    end if;
  end if;
  -- no attestation covers an agent or service identity, so its local job that needs one would never run (T-GOD02-05)$a$;
begin
  v_def := pg_get_functiondef('create_inference_request(uuid, uuid, text, text, uuid, uuid)'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then raise exception '0172: anchor not found exactly once in create_inference_request'; end if;
  execute replace(v_def, v_old, v_new);
end $patch$;
