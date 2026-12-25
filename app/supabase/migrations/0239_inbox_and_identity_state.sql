-- T-AGT01-04 (the state audit of SDD-AGT-01, findings AGT-2 and AGT-4; spec REQ-GOD-02, REQ-AGT-01, REQ-INB-04; DEC-248 clauses 2, 3
-- and 4; ADR-019 points 1 to 3).
-- 1. org_admin_view gives the purpose of each identity (AGT-2). The Organization screen then names an agent account and a job identity
--    as what each one is.
-- 2. request_holder_may_grant is the one rule for a GOD holder's grant for S (AGT-4). The guard of the grant, the number of waiting
--    requests and the inbox's Grant control call it. Before, a holder saw a Grant control and got notices for a request that S raised,
--    and the guard refused each grant.
-- 3. requests_view gives holder_may_grant beside as_holder. The request stays in the holder's inbox (REQ-INB-04).
-- 4. project_members_json is the one list of a project's members for the screens. It says for each member whether it is a person or an
--    agent account, and what the account is. org_admin_view, project_admin_view and project_view give it. Before, the screens showed an
--    agent account as a member with an address.
-- 5. agent_accounts_to_add is the one list of the agent accounts that a project can add. org_admin_view gives it to S for each project,
--    and project_admin_view gives it to the project's approver (REQ-AGT-02). add_member makes its own checks, as before.
-- 6. revision_view gives as members only the current members who are admitted people. The two screens that read this list offer it as
--    the people who can be accountable, and declare_contribution and submit_delivery refuse each other member (is_admitted).
-- Each body below is a copy of the body in the schema snapshot of migration 0238, with the change that the comment above it names.
-- No table changes and no stored row changes.

-- Whether a GOD holder may grant the request for p_owner. p_owner is the answer of request_holder_owner, null when the actor does not
-- act for S on this request. A person never grants their own request, so the holder does not grant for S a request that S raised.
-- For a gate or an acceptance, the gate's own rules govern the verdict (revision v0.27.4 Q6): the holder records it on the gate's own
-- screen, also when S raised the request.
create function request_holder_may_grant(r approval_requests, p_owner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_owner is not null and (r.raised_by is distinct from p_owner or r.kind in ('gate1', 'gate2', 'acceptance'))
$$;
revoke all on function request_holder_may_grant(approval_requests, uuid) from public, anon, authenticated, service_role;

-- The change: the own-grant refusal of a holder calls request_holder_may_grant. For a gate or an acceptance request that S raised, the
-- holder is now told that the gate's own act grants it (core:input_shape), as each other person who grants such a request is told.
CREATE OR REPLACE FUNCTION public.request_decide(p_request uuid, p_decision text, p_actor uuid, p_request_id uuid, p_op text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; r approval_requests; v_state text; v_grant uuid; v_owner uuid; v_grant_owner uuid; v_person uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, p_op, p_actor); if v_resp is not null then return v_resp; end if;
  select * into r from approval_requests where id = p_request for update;
  if not found then   -- a fact: no such request (REQ-GOD-05, DEC-385)
    raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such request' using errcode = 'P0002';
  end if;
  -- S, when the actor is a current GOD holder and S grants this request, other than a god_act request (D-083; 0185)
  -- the channel is session: grant_request and decline_request refuse every other channel before they call this function
  v_owner := request_holder_owner(r, p_actor, 'session');
  -- a rule: a person who is not a party is told only that no such request exists, as request_view tells them (DEC-160)
  if (p_actor is null or (r.raised_by <> p_actor and who_grants(p_request) is distinct from p_actor and v_owner is null))
     and not god_set_aside('agent:not_request_party', 'approval_requests', p_request) then
    raise exception 'ERR_NOT_FOUND: [agent:not_request_party] This is refused because only the person who raised the request and the person the rule names see it.' using errcode = 'P0002';
  end if;
  -- first the person the rule names, a person (revision v0.27.4 Q6). A current holder grants for S (D-083): a person holder, and an
  -- agent holder only by a GOD act that sets aside the session-only rule (REQ-CH-06). A decline stays with the person the rule names
  if p_decision = 'granted' and v_owner is not null
     and (exists (select 1 from users where id = p_actor and kind = 'person')
          or god_set_aside('channel:approval_needs_session', 'approval_requests', p_request)) then
    v_grant_owner := v_owner;
  end if;
  if (who_grants(p_request) is distinct from p_actor or not exists (select 1 from users where id = p_actor and kind = 'person'))
     and v_grant_owner is null
     and not god_set_aside('agent:not_request_granter', 'approval_requests', p_request) then
    raise exception 'ERR_FORBIDDEN: [agent:not_request_granter] This is refused because only the person that the rule names grants or declines this request. A GOD holder also grants a request of the organization owner, but not a GOD act request, and does not decline it. An agent account grants only as a GOD holder, by a GOD act.' using errcode = 'P0001';
  end if;
  -- then never the person who asked, when the rule names that person later (revision v0.27.4 Q6). A holder's grant for S is S's
  -- grant, so it is refused too when S raised the request (0194, the review of ea4d103c1, M-4): request_holder_may_grant (0239)
  if (r.raised_by = p_actor or (v_grant_owner is not null and not request_holder_may_grant(r, v_grant_owner)))
     and not god_set_aside('agent:request_own_grant', 'approval_requests', p_request) then
    -- the holder's case: S raised the request, and the holder grants it for S (0196, the review of 2cb808ceb, L-2)
    if r.raised_by is distinct from p_actor then
      raise exception 'ERR_FORBIDDEN: [agent:request_own_grant] This is refused because a person never grants or declines a request that the same person raised. Detail: the organization owner raised this request. The GOD holder grants it for the organization owner.' using errcode = 'P0001';
    end if;
    raise exception 'ERR_FORBIDDEN: [agent:request_own_grant] This is refused because a person never grants or declines a request that the same person raised.' using errcode = 'P0001';
  end if;
  if r.state <> 'pending' then   -- granted, declined, withdrawn or recorded stale: nothing changes
    return log_and_return(p_request_id, p_op, p_actor, jsonb_build_object('status', 'unchanged', 'request', request_json(r)));
  end if;
  if p_decision = 'granted' and r.kind in ('gate1', 'gate2', 'acceptance', 'god_act') then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a request of this kind is granted by its own act, on its own screen' using errcode = 'P0001';
  end if;
  v_state := request_state(r);
  if v_state = 'stale' then
    -- The subject changed. Commit the stale mark, then answer: a grant is refused (REQ-INB-03), a decline changes nothing more.
    update approval_requests set state = 'stale', closed_at = now() where id = p_request returning * into r;
    if p_decision = 'granted' then
      return log_and_return(p_request_id, p_op, p_actor, jsonb_build_object('status', 'refused', 'reason', 'agent:request_stale', 'request', request_json(r)));
    end if;
    return log_and_return(p_request_id, p_op, p_actor, jsonb_build_object('status', 'unchanged', 'request', request_json(r)));
  end if;
  -- a holder's grant is recorded for S, with the holder named (D-083)
  v_person := coalesce(v_grant_owner, p_actor);
  insert into request_grants (request_id, decision, person, holder_id)
    values (p_request, p_decision, v_person, case when v_person is distinct from p_actor then p_actor end) returning id into v_grant;
  update approval_requests set state = p_decision, closed_at = now() where id = p_request returning * into r;
  return log_and_return(p_request_id, p_op, p_actor, jsonb_build_object('status', p_decision, 'grant_id', v_grant, 'request', request_json(r)));
end $function$;

-- The change: a request that the holder cannot grant for S is not counted as one that waits for the holder.
CREATE OR REPLACE FUNCTION public.requests_waiting(p_actor uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select count(*)::integer from approval_requests r
   where p_actor is not null and r.state = 'pending' and r.raised_by <> p_actor
     and (who_grants(r.id) = p_actor or request_holder_may_grant(r, request_holder_owner(r, p_actor, 'session')))
     and request_state(r) = 'pending'
$function$;

-- The change: holder_may_grant for each request of the inbox. It is false when as_holder is false.
CREATE OR REPLACE FUNCTION public.requests_view(p_actor uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- a closed request stays in the inbox of the person who decided it, also after another person became its granter. A current
  -- holder sees a request that S grants, other than one of kind god_act, marked as_holder (D-083; 0185). `god` asks once whether
  -- the reader holds GOD on this channel, so a reader who does not hold it costs no check for each request
  with me as (select is_current_god(p_actor, p_channel) as god),
  mine as (
    select r, (r.raised_by = p_actor) as raised,
           (r.raised_by <> p_actor and (who_grants(r.id) = p_actor or (me.god and request_holder_owner(r, p_actor, p_channel) is not null)
              or exists (select 1 from request_grants g where g.request_id = r.id and (g.person = p_actor or g.holder_id = p_actor)))) as inbox,
           (who_grants(r.id) is distinct from p_actor and me.god and request_holder_owner(r, p_actor, p_channel) is not null) as as_holder,
           (who_grants(r.id) is distinct from p_actor and me.god
              and request_holder_may_grant(r, request_holder_owner(r, p_actor, p_channel))) as may_grant
      from approval_requests r, me
     where p_actor is not null and (r.state = 'pending' or r.id in (
       select c.id from approval_requests c where c.state <> 'pending' and (c.raised_by = p_actor or who_grants(c.id) = p_actor
              or (me.god and request_holder_owner(c, p_actor, p_channel) is not null)
              or exists (select 1 from request_grants g where g.request_id = c.id and (g.person = p_actor or g.holder_id = p_actor)))
        order by c.closed_at desc, c.id limit 100))
  )
  select jsonb_build_object(
    'inbox', coalesce((select jsonb_agg(request_json(m.r) || jsonb_build_object('as_holder', m.as_holder, 'holder_may_grant', m.may_grant)
                                        order by (request_state(m.r) = 'pending') desc, (m.r).raised_at desc, (m.r).id)
                         from mine m where m.inbox), '[]'::jsonb),
    'raised', coalesce((select jsonb_agg(request_json(m.r) order by (m.r).raised_at desc, (m.r).id)
                          from mine m where m.raised), '[]'::jsonb))
$function$;

-- The current members of a project, for the screens. p_project's caller makes the check of the reader. For a person, purpose and
-- not_current are null. For an agent account, name is its registered name, and not_current says why the application refuses it now.
create function project_members_json(p_project uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email, 'is_approver', is_current_approver(p_project, m.user_id),
           'kind', u.kind, 'name', s.name, 'purpose', s.purpose, 'not_current', agent_account_not_current_detail(m.user_id))
           order by u.kind = 'person' desc, coalesce(s.name, u.email), m.user_id), '[]'::jsonb)
    from memberships m join users u on u.id = m.user_id left join service_identities s on s.user_id = m.user_id
   where m.project_id = p_project and m.effective_to is null
$$;
revoke all on function project_members_json(uuid) from public, anon, authenticated, service_role;

-- The agent accounts that p_project can add now: current accounts with no membership here. The membership row decides, as in
-- add_member. A job identity, an account that is retired or has no current credential, and an account in the project are not in it. answerable_email is null when the
-- person who answers for the account is not admitted now: the approver then reads no address that candidates does not give.
create function agent_accounts_to_add(p_project uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('user_id', s.user_id, 'name', s.name, 'purpose', s.purpose,
           'answerable_email', case when is_admitted(s.answerable_user_id) then (select email from users where id = s.answerable_user_id) end) order by s.name, s.user_id), '[]'::jsonb)
    from service_identities s
   where agent_account_current(s.user_id)   -- true only for the purpose agent, not retired, with a credential that works now
     and not exists (select 1 from memberships m where m.project_id = p_project and m.user_id = s.user_id and m.effective_to is null)
$$;
revoke all on function agent_accounts_to_add(uuid) from public, anon, authenticated, service_role;

-- The changes: the purpose of each identity, and for each project its members and the agent accounts that it can add.
CREATE OR REPLACE FUNCTION public.org_admin_view(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_org_admin(p_actor) then if not god_set_aside('core:not_owner', 'installation', god_installation_id()) then raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001'; end if; end if;
  return jsonb_build_object(
    'pending', coalesce((select jsonb_agg(jsonb_build_object('user_id', u.id, 'email', u.email, 'created_at', u.created_at) order by u.created_at, u.email)
                         from users u where u.kind = 'person' and u.admitted_at is null), '[]'::jsonb),
    'users', coalesce((select jsonb_agg(jsonb_build_object('user_id', u.id, 'email', u.email, 'admitted_at', u.admitted_at,
                         'is_god', is_current_god(u.id, 'session'), 'is_org_admin', is_org_admin(u.id)) order by u.email)
                       from users u where u.kind = 'person' and u.admitted_at is not null), '[]'::jsonb),
    -- the service identities (0147, REQ-GOD-01, REQ-GOD-02): each an agent, with the person who answers for it, its unattended mark,
    -- its current credential's expiry and whether it holds GOD; a retired one is listed with when it was retired
    'identities', coalesce((select jsonb_agg(jsonb_build_object('user_id', s.user_id, 'name', s.name, 'kind', 'agent', 'purpose', s.purpose,
                         'answerable_user_id', s.answerable_user_id,
                         'answerable_email', (select email from users where id = s.answerable_user_id), 'unattended', s.unattended,
                         -- whether the answerable person is admitted now: an act may have set aside core:person_is_answerable or
                         -- core:answerable_not_admitted (audit L-6)
                         'answerable_admitted', is_admitted(s.answerable_user_id),
                         'created_at', s.created_at, 'retired_at', s.retired_at,
                         'credential_expires_at', (select c.expires_at from service_credentials c where c.identity = s.user_id and c.ended_at is null),
                         -- the current credential's state from the function the sign-in reads; null when it has none (audit L-6)
                         'credential_state', (select service_credential_state(c.ended_at, c.expires_at, s.retired_at) from service_credentials c
                                               where c.identity = s.user_id order by c.ended_at is null desc, c.created_at desc, c.id limit 1),
                         'is_god', is_current_god(s.user_id, 'session'),
                         'standing_statement_sha256', (select g.standing_statement_sha256 from god_holders g where g.user_id = s.user_id and g.effective_to is null),
                         -- revision v0.26.8 (REQ-GOD-02, REQ-GOD-09): the changes of its answerable person, and its direction tokens with
                         -- their states; beside a token that is not valid, the proposed acts that carry it
                         'answerable_changes', coalesce((select jsonb_agg(jsonb_build_object('change_id', c.id,
                                                 'from_email', (select email from users where id = c.from_user),
                                                 'to_email', (select email from users where id = c.to_user),
                                                 'changed_by_email', (select email from users where id = c.changed_by), 'changed_at', c.changed_at)
                                                 order by c.changed_at desc, c.id)
                                               from service_identity_answerable_changes c where c.identity = s.user_id), '[]'::jsonb),
                         'tokens', coalesce((select jsonb_agg(direction_token_json(t.id) order by t.created_at desc, t.id)
                                    from god_direction_tokens t where t.identity = s.user_id), '[]'::jsonb))
                         order by s.retired_at nulls first, s.name, s.user_id)
                       from service_identities s), '[]'::jsonb),
    -- the projects are SDD's records: read only while SDD is on (0144, review round 2, L3); pending and users are the core's
    'projects', case when module_state('sdd') = 'on' then coalesce((select jsonb_agg(jsonb_build_object('project_id', p.id, 'name', p.name,
                         'approver', (select jsonb_build_object('user_id', a.user_id, 'email', u.email) from approver_assignments a join users u on u.id = a.user_id
                                       where a.project_id = p.id and a.effective_to is null limit 1),
                         'evidence_reviewer', current_evidence_reviewer(p.id),
                         'members', project_members_json(p.id),
                         'agent_accounts', agent_accounts_to_add(p.id),
                         -- 0129 (REQ-TEAM-09): the current members' case and each higher-case package by identifier and reason, never its title
                         'team', (select jsonb_build_object('counted', jsonb_array_length(c->'counted'), 'case', c->>'case',
                                    'full_separation_required', c->'full_separation_required',
                                    'packages', coalesce((select jsonb_agg(e.h - 'title' order by e.n) from jsonb_array_elements(team_higher_packages(p.id)) with ordinality e(h, n)), '[]'::jsonb))
                                  from project_team_case(p.id) c))
                         order by p.created_at, p.id) from projects p), '[]'::jsonb) else '[]'::jsonb end);
end $function$;

-- The changes: the members, and the agent accounts that the project can add.
CREATE OR REPLACE FUNCTION public.project_admin_view(p_project uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_current_approver(p_project, p_actor) then if not god_set_aside_record('sdd:not_approver', 'projects', p_project) then raise exception 'ERR_FORBIDDEN: [sdd:not_approver] This is refused because only the project''s designated approver does this. Ask the approver, or ask the organization owner to appoint a new approver.' using errcode = 'P0001'; end if; end if;
  return jsonb_build_object(
    'members', project_members_json(p_project),
    'agent_accounts', agent_accounts_to_add(p_project),
    'candidates', coalesce((select jsonb_agg(jsonb_build_object('user_id', u.id, 'email', u.email) order by u.email) from users u
                 where u.admitted_at is not null and not is_current_member(p_project, u.id)), '[]'::jsonb),
    'ai', coalesce((select jsonb_build_object('paused', s.ai_paused, 'reason', s.paused_reason, 'updated_at', s.updated_at,
                 'updated_by', (select email from users where id = s.updated_by)) from project_settings s where s.project_id = p_project),
                 jsonb_build_object('paused', false, 'reason', null, 'updated_at', null, 'updated_by', null)));
end $function$;

-- The change: the members.
CREATE OR REPLACE FUNCTION public.project_view(p_project uuid, p_actor uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_current_member(p_project, p_actor) then if not god_set_aside_record('C-06-membership', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  return jsonb_build_object(
    'project', (select jsonb_build_object('id', id, 'name', name) from projects where id = p_project),
    'is_approver', is_current_approver(p_project, p_actor),
    'is_god', is_current_god(p_actor, p_channel),
    'approver_id', (select user_id from approver_assignments where project_id = p_project and effective_to is null),
    'members', project_members_json(p_project),
    'drafts', coalesce((select jsonb_agg(jsonb_build_object('draft_id', draft_id, 'title', title, 'current_version', current_version, 'updated_at', updated_at)) from project_drafts(p_project, p_actor)), '[]'::jsonb),
    'conversations', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'draft_id', draft_id, 'intent', intent, 'status', status) order by created_at desc) from conversations where project_id = p_project), '[]'::jsonb),
    'packages', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'title', p.title, 'current_approved_revision', p.current_approved_revision, 'authorization', current_authorization(p.id),
                  'revisions', (select count(*) from package_revisions r where r.package_id = p.id),
                  'override_count', ((select count(*) from overrides o join package_revisions r on r.id = o.subject_id and o.subject_kind = 'revision' where r.package_id = p.id) + (select count(*) from overrides o join submissions s2 on s2.id = o.subject_id and o.subject_kind = 'delivery' where s2.package_id = p.id)),
                  'decision_override', (select decision_override(d.id) from decisions d where d.revision_id = p.current_approved_revision and d.gate = 1)) order by p.created_at) from packages p where p.project_id = p_project), '[]'::jsonb),
    'override_count', (select count(*) from overrides where project_id = p_project),
    'overrides', overrides_for_project(p_project));
end $function$;

-- The change: the members are admitted people, by the rule of the refusal (is_admitted).
CREATE OR REPLACE FUNCTION public.revision_view(p_revision uuid, p_actor uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_owner uuid; v_project uuid; v_package uuid; v_content jsonb; v_sha text; v_open jsonb; v_open_n integer;
begin
  select project_id, package_id, content, content_sha256 into v_project, v_package, v_content, v_sha from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  -- S, when the reader is a current GOD holder and S is the approver: the holder records S's verdict here (D-083; 0185)
  v_owner := approver_owner_for(v_project, p_actor, p_channel);
  if not is_current_member(v_project, p_actor) and v_owner is null then if not god_set_aside_record('C-06-membership', 'package_revisions', p_revision) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  -- the open blocking findings of the current text, read one time: the count and blocks_gate1 of each item come from this list.
  -- The list is a jsonb object with one key "review id:seq" for each finding, so each item finds its key by a lookup.
  select count(*)::integer, coalesce(jsonb_object_agg(o.review_id::text || ':' || o.seq, true), '{}'::jsonb) into v_open_n, v_open
    from open_blocking_findings(p_revision, v_sha) o;
  return jsonb_build_object(
    'revision', (select jsonb_build_object('id', id, 'package_id', package_id, 'project_id', project_id, 'rev', rev, 'status', status, 'predecessor_id', predecessor_id, 'content_sha256', content_sha256, 'ready_at', ready_at, 'created_at', created_at, 'created_by', created_by, 'out_of_date', revision_out_of_date(id)) from package_revisions where id = p_revision),
    'content', v_content,
    'is_approver', is_current_approver(v_project, p_actor), 'for_owner', v_owner is not null,
    'reader_member', is_current_member(v_project, p_actor),
    'is_god', is_current_god(p_actor, p_channel),
    'actor_contributed', exists (select 1 from contributions where revision_id = p_revision and human_id = p_actor),
    'review_condition_met', review_condition_met('revision', p_revision, coalesce(v_owner, p_actor), team_case(v_package)->>'case')
      and holder_review_condition_met('revision', p_revision, case when v_owner is not null and v_owner <> p_actor then p_actor end),   -- 0132 (M-1): the gate's condition
    'readiness_blockers', readiness_blockers(v_content, p_revision),
    'unresolved_blocking_findings', v_open_n,   -- the count of unresolved_blocking_findings: the rows of open_blocking_findings
    'contributions', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'human_id', c.human_id, 'email', u.email, 'kind', c.kind, 'agent_label', c.agent_label)) from contributions c join users u on u.id = c.human_id where c.revision_id = p_revision), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(jsonb_build_object('id', rv.id, 'reviewer_id', rv.reviewer_id, 'reviewer_email', (select email from users where id = rv.reviewer_id), 'examined', rv.examined, 'findings', rv.findings, 'blocking_count', rv.blocking_count, 'subject_sha256', rv.subject_sha256, 'at', rv.created_at,
        -- 0083 (REQ-J03-06): the review's findings, each with its resolution and whether this viewer may resolve it
        'items', coalesce((select jsonb_agg(jsonb_build_object('seq', f.seq, 'severity', f.severity, 'text', f.body,
                   'can_resolve', cr.can_resolve,   -- the one rule (finding_resolver_refusals), for each different raiser
                   'raiser_can_resolve', cr.raiser_can_resolve,   -- whether the raiser may resolve it now (the same rule, the raiser as actor)
                   'blocks_gate1', v_open ? (rv.id::text || ':' || f.seq),   -- the finding stops Gate 1 of the current text (open_blocking_findings)
                   'resolution', (select jsonb_build_object('id', x.id, 'text', x.resolution, 'by', (select email from users where id = x.actor_id), 'at', x.created_at)
                                    from review_finding_resolutions x where x.review_id = rv.id and x.seq = f.seq)) order by f.seq)
                   from review_findings_of(rv.id) f), '[]'::jsonb)) order by rv.created_at) from reviews rv
        join (select d.reviewer_id, cardinality(finding_resolver_refusals(v_project, d.reviewer_id, p_actor)) = 0 as can_resolve,
                     cardinality(finding_resolver_refusals(v_project, d.reviewer_id, d.reviewer_id)) = 0 as raiser_can_resolve
                from (select distinct x.reviewer_id from reviews x where x.revision_id = p_revision) d offset 0) cr   -- offset 0: two calls for each raiser, one for the reader and one for the raiser
          on cr.reviewer_id is not distinct from rv.reviewer_id
       where rv.revision_id = p_revision), '[]'::jsonb),
    'decisions', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'gate', gate, 'verdict', verdict, 'actor_id', actor_id, 'actor_email', (select u.email from users u where u.id = decisions.actor_id), 'decided_at', decided_at, 'subject_sha256', subject_sha256, 'override_id', override_id, 'override', decision_override(id), 'rationale', rationale,
                    'team_label', team_label_view(id))) from decisions where revision_id = p_revision), '[]'::jsonb),
    'overrides', overrides_for_subject('revision', p_revision),
    'override_rules', to_jsonb(override_rules()),
    'current_approved_revision', (select current_approved_revision from packages where id = v_package),
    -- 0123 (REQ-TEAM-05, AC-81): the package's case and this revision's independent reviews
    'team_case', team_case(v_package)->>'case',
    'independent_reviews', coalesce((select jsonb_agg(jsonb_build_object('id', ir.id, 'kind', ir.reviewer_kind, 'identity', ir.identity, 'examined', ir.examined,
                          'report_sha256', ir.report_sha256, 'subject_sha256', ir.subject_sha256, 'recorded_by', (select email from users where id = ir.recorded_by),
                          'recorded_at', ir.recorded_at) order by ir.recorded_at, ir.id)
                          from independent_reviews ir where ir.subject_kind = 'revision' and ir.subject_id = p_revision), '[]'::jsonb),
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email) order by u.email) from memberships m join users u on u.id = m.user_id where m.project_id = v_project and m.effective_to is null and is_admitted(m.user_id)), '[]'::jsonb));
end $function$;
