-- T-AGT01-04 (the state audit of SDD-AGT-01, findings AGT-2 and AGT-4; spec REQ-GOD-02, REQ-AGT-01, REQ-INB-04; DEC-248 clauses 2, 3
-- and 4; ADR-019 points 1 to 3).
-- 1. org_admin_view gives the purpose of each identity (AGT-2). The Organization screen then names an agent account and a job identity
--    as what each one is.
-- 2. request_holder_may_grant is the one rule for a GOD holder's grant for S (AGT-4). The guard of the grant, the number of waiting
--    requests and the inbox's Grant control call it. Before, a holder saw a Grant control and got notices for a request that S raised,
--    and the guard refused each grant.
-- 3. requests_view gives holder_may_grant beside as_holder. The request stays in the holder's inbox (REQ-INB-04).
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
  -- grant, so it is refused too when S raised the request (0194, the review of ea4d103c1, M-4): request_holder_may_grant (0241)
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

-- The change: the purpose of each identity.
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
                         'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email) order by u.email)
                                     from memberships m join users u on u.id = m.user_id where m.project_id = p.id and m.effective_to is null), '[]'::jsonb),
                         -- 0129 (REQ-TEAM-09): the current members' case and each higher-case package by identifier and reason, never its title
                         'team', (select jsonb_build_object('counted', jsonb_array_length(c->'counted'), 'case', c->>'case',
                                    'full_separation_required', c->'full_separation_required',
                                    'packages', coalesce((select jsonb_agg(e.h - 'title' order by e.n) from jsonb_array_elements(team_higher_packages(p.id)) with ordinality e(h, n)), '[]'::jsonb))
                                  from project_team_case(p.id) c))
                         order by p.created_at, p.id) from projects p), '[]'::jsonb) else '[]'::jsonb end);
end $function$;
