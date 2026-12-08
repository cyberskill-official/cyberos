-- CyberOS SDD — schema v0, part 164: the agent account (T-AGT01-01; spec SPEC v0.23 §31 REQ-AGT-01 to REQ-AGT-03, AC-AGT-01; ADR-019
-- point 1; plan §29 and §6 rows AGT-01 and 91, the account's part; DEC-248). The number is provisional: it is taken as the next free
-- one at merge (tasks §36). Security-sensitive (access rules): reviewed at high effort.
--
-- service_identities.purpose  `agent` or `job` (app/src/domain/agents.ts, IDENTITY_PURPOSES). An agent account is an identity of
--                       purpose `agent`. Every identity registered before this migration is `job`, so none gains a right. The purpose
--                       is set at registration. No function changes it. No client role and not the service role holds a privilege
--                       on the table (0147).
-- register_service_identity  gains an overload that takes the purpose, between the unattended mark and the expiry. It takes
--                       p_channel last. The form without the purpose (0163) takes p_channel last too. The overload gives
--                       p_channel to that form. The overload makes the first checks of that form in the same order: the
--                       channel, the maintenance guard, the replay, who is S. Then it checks the purpose and runs the form
--                       without the purpose. The insert takes the purpose from a setting local to the transaction
--                       (service_identities_purpose_at_insert). The form without the purpose registers a `job` identity.
--                       A call of the overload with eight positional arguments also fits the form without the purpose.
--                       Postgres refuses that call as not unique. So call the overload with nine arguments or by name. SQL
--                       callers and tests give the channel. The application calls both forms by name (identities.ts): the
--                       overload when the Organization screen names a purpose (T-AGT01-03), else the form without it.
-- agent_account_current the one function that says whether a user is an agent account in the place of admission: an identity of
--                       purpose `agent`, not retired, with a current credential (not ended, not expired). is_current_member,
--                       add_member, the memberships trigger and inference_admitted read it.
-- is_current_member     0001's definition, with an unretired agent account with a current credential accepted in the place of
--                       admission (ADR-019 point 1). A person still needs admission.
-- add_member            an agent account is added by S or by the project's approver (REQ-AGT-02). S needs no membership of the
--                       project for it. A person is added as before, by the approver only. An agent account that is retired or has
--                       no current credential is refused `[sdd:person_not_admitted]`, as a user not admitted is.
-- role_holder_person_only  the memberships trigger lets a current agent account through. approver_assignments and
--                       evidence_reviewer_designations still refuse every service identity: appoint_approver and
--                       designate_evidence_reviewer refuse an agent account `[sdd:person_not_admitted]`, unchanged.
-- end of memberships    retiring an identity ends its current memberships in the same transaction. A trigger on
--                       service_identities.retired_at does it. The actor who retired it is ended_by. The trigger is a declared core
--                       writer (module_core_writers), so a retirement works also while the SDD module is off.
-- team_case_of          the one derivation of the case leaves out every service identity. An agent account is never among a
--                       project's people for §23 (REQ-AGT-01, AC-AGT-01).
-- review_condition_met, own_review_present, the gates' team label, resume_view
--                       a review by a service identity never counts (REQ-AGT-02: it never counts as a reviewer for REQ-TEAM rules).
--                       The label of gate1_approve and gate2_accept names persons only. My work keeps the item "Review needed"
--                       until a person reviews.
-- inference_admitted, inference_member
--                       ADR-016 point 1a's reading for a user of kind `service` becomes "a current member, or holds GOD" (ADR-019
--                       point 1): inference_member reads is_current_member or is_current_god; inference_admitted reads
--                       agent_account_current or is_current_god. The holding is read with the channel session, as 0163 reads it
--                       for another person. A `job` identity is never a member, so for it nothing changes.
-- Privileges: no new function has EXECUTE for PUBLIC, anon or authenticated. The two trigger functions have none for service_role.
-- agent_account_current has EXECUTE for service_role, because the memberships trigger runs as the writer. The service role's direct
-- write must reach the declared refusal. The overload has EXECUTE for service_role, as the form without the purpose has. Patched functions keep
-- their grants.
--
-- What this migration does not do:
-- - It adds no refusal by channel. 0163 (T-CH01-01) gives revoke_direction_token, correct_god_entry and set_answerable_person
--   `p_channel`. An agent account's credential signs in with the channel agent. Those functions refuse that channel by a
--   declared code: [channel:approval_needs_session], or [god:session_only] for S's acts. tests/api/agent_accounts.test.ts checks
--   this.
-- - connector_identity still needs GOD: an identity is its own connector only while it holds GOD. ADR-019 point 1 may ask for
--   "a current member, or holds GOD" there too. This is an open question for the analyst (pending agt01-analyst-m3-m5).

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the purpose
alter table service_identities add column purpose text not null default 'job' check (purpose in ('agent', 'job'));

-- the purpose the registration names, read from a setting local to the transaction; with none set, the column's default (`job`)
create or replace function service_identities_purpose_at_insert() returns trigger
language plpgsql set search_path = public as $$
declare v text := coalesce(current_setting('cyberos.identity_purpose', true), '');
begin
  if v <> '' then new.purpose := v; end if;
  return new;
end $$;
revoke execute on function service_identities_purpose_at_insert() from public, anon, authenticated, service_role;
create trigger service_identities_purpose_at_insert before insert on service_identities for each row execute function service_identities_purpose_at_insert();

create or replace function register_service_identity(p_name text, p_answerable uuid, p_unattended boolean, p_purpose text,
  p_expires_at timestamptz, p_credential_sha256 text, p_actor uuid, p_request_id uuid, p_channel text default 'session') returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_purpose text;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  -- the order of the form without the purpose: the channel (above), the maintenance guard, the replay, who is S, then the input
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'register_service_identity', p_actor);
  if v_resp is not null then
    return v_resp || jsonb_build_object('purpose', (select purpose from service_identities where user_id = (v_resp->>'identity_id')::uuid));
  end if;
  if p_actor is null or not is_org_admin(p_actor) then   -- who is S, never set aside (DEC-370 B1)
    raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner registers an agent or service identity, also not by a GOD act.' using errcode = 'P0001';
  end if;
  if p_purpose is null or p_purpose not in ('agent', 'job') then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the purpose is agent or job' using errcode = 'P0001';
  end if;
  perform set_config('cyberos.identity_purpose', p_purpose, true);
  begin
    v_resp := register_service_identity(p_name, p_answerable, p_unattended, p_expires_at, p_credential_sha256, p_actor, p_request_id,
                                        p_channel);
  exception when others then
    perform set_config('cyberos.identity_purpose', '', true);
    raise;
  end;
  perform set_config('cyberos.identity_purpose', '', true);
  -- a replay answers the logged answer: the purpose is read back from the identity it names
  select purpose into v_purpose from service_identities where user_id = (v_resp->>'identity_id')::uuid;
  return v_resp || jsonb_build_object('purpose', v_purpose);
end $$;
revoke execute on function register_service_identity(text, uuid, boolean, text, timestamptz, text, uuid, uuid, text) from public, anon, authenticated;
grant execute on function register_service_identity(text, uuid, boolean, text, timestamptz, text, uuid, uuid, text) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the agent account in the place of admission (ADR-019 point 1)
create or replace function agent_account_current(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from service_identities s join service_credentials c on c.identity = s.user_id
                 where s.user_id = p_user and s.purpose = 'agent'
                   and service_credential_state(c.ended_at, c.expires_at, s.retired_at) = 'usable');   -- one state (0162, audit L-6)
$$;
revoke execute on function agent_account_current(uuid) from public, anon, authenticated;
grant execute on function agent_account_current(uuid) to service_role;

create or replace function is_current_member(p_project uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from memberships m
    join users u on u.id = m.user_id
    where m.project_id = p_project and m.user_id = p_user
      and m.effective_to is null and (u.admitted_at is not null or agent_account_current(p_user))
  );
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- add_member: an agent account by S or the approver; a person by the approver, as before (REQ-AGT-02)
CREATE OR REPLACE FUNCTION public.add_member(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_agent boolean;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'add_member', p_actor); if v_resp is not null then return v_resp; end if;
  v_agent := exists (select 1 from service_identities where user_id = p_user and purpose = 'agent');
  if not (v_agent and p_actor is not null and is_org_admin(p_actor)) then
    if not is_current_member(p_project, p_actor) then if not god_set_aside('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
    perform 1 from projects where id = p_project for update;                     -- serializes membership changes on this project (F-099)
    if not is_current_approver(p_project, p_actor) then if not god_set_aside('sdd:not_approver', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver.' using errcode = 'P0001'; end if; end if;   -- under the lock (review4)
  else
    -- S adds an agent account to any project, a member of it or not (ADR-019 point 1)
    perform 1 from projects where id = p_project for update;                     -- serializes membership changes on this project (F-099)
    if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  end if;
  perform 1 from users where id = p_user for share;                              -- waits for an admission end in flight (0135)
  if v_agent then
    perform 1 from service_identities where user_id = p_user for share;           -- waits for a retirement in flight
    if not agent_account_current(p_user) then if not god_set_aside('sdd:person_not_admitted', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:person_not_admitted] This is refused because the person named must be an admitted person, not an agent or service identity. Name an admitted person. Detail: the agent account is retired or has no current credential' using errcode = 'P0001'; end if; end if;
  elsif not is_admitted(p_user) then if not god_set_aside('sdd:person_not_admitted', 'projects', p_project) then raise exception 'ERR_UNPROCESSABLE: [sdd:person_not_admitted] This is refused because the person named must be an admitted person, not an agent or service identity. Name an admitted person. Detail: user is not admitted' using errcode = 'P0001'; end if; end if;
  if is_current_member(p_project, p_user) then
    v_resp := jsonb_build_object('status', 'unchanged', 'project_id', p_project, 'user_id', p_user);
  else
    insert into memberships (project_id, user_id, created_by) values (p_project, p_user, p_actor);
    v_resp := jsonb_build_object('status', 'added', 'project_id', p_project, 'user_id', p_user);
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'add_member', p_actor, v_resp);
  return v_resp;
end $function$;

-- the memberships trigger lets a current agent account through; the two role tables still refuse every service identity
do $patch$
declare
  v_fn constant regprocedure := 'role_holder_person_only()'::regprocedure; v_def text;
  v_old constant text := $a$if exists (select 1 from users where id = new.user_id and kind = 'service') then$a$;
  v_new constant text := $a$if exists (select 1 from users where id = new.user_id and kind = 'service')
     and not (tg_table_name = 'memberships' and agent_account_current(new.user_id)) then   -- 0164: an agent account is a member (ADR-019 point 1)$a$;
  v_old2 constant text := $a$an agent or service identity holds no membership or project role.$a$;
  v_new2 constant text := $a$an agent or service identity holds no project role, and only a current agent account holds a membership.$a$;
begin
  v_def := pg_get_functiondef(v_fn);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1
     or (length(v_def) - length(replace(v_def, v_old2, ''))) / length(v_old2) <> 1 then
    raise exception '0164: anchor not found exactly once in %', v_fn;
  end if;
  execute replace(replace(v_def, v_old, v_new), v_old2, v_new2);
end $patch$;

-- the gates' team label and My work count persons only, as review_condition_met and own_review_present do (H2, M1 of the review
-- of T-AGT01-01). Each anchor is found by the function's name, whatever its arguments, so a later signature change keeps the patch.
do $patch$
declare
  r record; v_def text; v_n integer;
begin
  for r in select * from (values
      ('gate1_approve', $a$from reviews rv where rv.revision_id = p_revision and rv.subject_sha256 = v_sha and rv.reviewer_id <> p_actor order by 1$a$,
                        $a$from reviews rv join users ru on ru.id = rv.reviewer_id and ru.kind = 'person' where rv.revision_id = p_revision and rv.subject_sha256 = v_sha and rv.reviewer_id <> p_actor order by 1$a$),
      ('gate2_accept',  $a$select distinct r.reviewer_id from submission_reviews r$a$,
                        $a$select distinct r.reviewer_id from submission_reviews r join users ru on ru.id = r.reviewer_id and ru.kind = 'person'$a$),
      ('resume_view',   $a$and not exists (select 1 from reviews rv where rv.revision_id = r.id)$a$,
                        $a$and not exists (select 1 from reviews rv join users ru on ru.id = rv.reviewer_id and ru.kind = 'person' where rv.revision_id = r.id)$a$)
    ) as t(fn, old, new) loop
    v_n := 0;
    for v_def in select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'public' and p.proname = r.fn loop
      if position(r.old in v_def) > 0 then
        if (length(v_def) - length(replace(v_def, r.old, ''))) / length(r.old) <> 1 then
          raise exception '0164: anchor found more than once in %', r.fn;
        end if;
        execute replace(v_def, r.old, r.new);
        v_n := v_n + 1;
      end if;
    end loop;
    if v_n <> 1 then raise exception '0164: anchor of % found in % functions, not one', r.fn, v_n; end if;
  end loop;
end $patch$;

-- retiring an identity ends its memberships in the same transaction (ADR-019 point 1)
create or replace function service_identity_retired_memberships() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- a declared core writer (0144, ADR-014 point 4): a retirement ends memberships also while the SDD module is off
  perform set_config('cyberos.core_write', 'service_identity_retired_memberships', true);
  update memberships set effective_to = now(), ended_by = new.retired_by where user_id = new.user_id and effective_to is null;
  return new;
end $$;
revoke execute on function service_identity_retired_memberships() from public, anon, authenticated, service_role;
insert into module_core_writers (name, does, kind) values ('service_identity_retired_memberships', 'the end of a retired identity''s memberships', 'function');
create trigger service_identities_retired_memberships after update of retired_at on service_identities for each row
  when (old.retired_at is null and new.retired_at is not null) execute function service_identity_retired_memberships();

-- ---------------------------------------------------------------------------------------------------------------------------------
-- §23: persons only in the count and in the reviews that count (REQ-AGT-01, REQ-AGT-02)
create or replace function team_case_of(p_counted uuid[]) returns jsonb
language sql stable security definer set search_path = public as $$
  with s as (select coalesce((select required from separation_settings order by effective_from desc limit 1), false) as required),
       p as (select array(select x from unnest(coalesce(p_counted, '{}'::uuid[])) x
                          where not exists (select 1 from users u where u.id = x and u.kind = 'service')
                          order by x) as counted)   -- 0164: an agent account is never among the people
  select jsonb_build_object(
    'case', case when s.required or cardinality(p.counted) >= 3 then 'full'
                 when cardinality(p.counted) = 2 then 'two' else 'one' end,
    'counted', to_jsonb(p.counted),
    'full_separation_required', s.required)
  from s, p;
$$;

create or replace function review_condition_met(p_kind text, p_subject uuid, p_actor uuid, p_case text) returns boolean
 language plpgsql stable security definer set search_path = public as $$
declare v_sha text;
begin
  if p_kind = 'revision' then
    select content_sha256 into v_sha from package_revisions where id = p_subject;
    if not found then return false; end if;
    if p_case = 'one' then return independent_review_ok('revision', p_subject, v_sha) is not null; end if;
    return not (exists (select 1 from contributions where revision_id = p_subject and human_id = p_actor)
                and not exists (select 1 from reviews rv join users u on u.id = rv.reviewer_id and u.kind = 'person'   -- 0164: persons only
                                where rv.revision_id = p_subject and rv.subject_sha256 = v_sha and rv.reviewer_id <> p_actor));
  elsif p_kind = 'delivery' then
    select content_sha256 into v_sha from submissions where id = p_subject;
    if not found then return false; end if;
    if p_case = 'one' then return independent_review_ok('delivery', p_subject, v_sha) is not null; end if;
    return not (approver_contributed_to(p_subject) and not own_review_present(p_subject));   -- 0109: the current approver's
  end if;
  return false;
end $$;

create or replace function own_review_present(p_submission uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from submissions s join submission_reviews r on r.submission_id = s.id and r.subject_sha256 = s.content_sha256
                 join users u on u.id = r.reviewer_id and u.kind = 'person'   -- 0164: persons only
                 where s.id = p_submission and not is_current_approver(s.project_id, r.reviewer_id));
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- ADR-016 point 1a's reading for a service user: a current member, or holds GOD (ADR-019 point 1)
create or replace function inference_admitted(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case when is_service_user(p_user) then agent_account_current(p_user) or is_current_god(p_user, 'session') else is_admitted(p_user) end;
$$;

create or replace function inference_member(p_project uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case when is_service_user(p_user) then is_current_member(p_project, p_user) or is_current_god(p_user, 'session')
              else is_current_member(p_project, p_user) end;
$$;
