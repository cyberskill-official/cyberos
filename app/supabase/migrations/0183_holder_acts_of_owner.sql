-- CyberOS SDD — schema v0, part 183: a GOD holder does the acts of S (T-GOD03-10; baseline v0.11 D-083, Q22 A, DEC-503; spec SPEC
-- v0.38 REQ-INB-04, REQ-CH-06, REQ-KEY-02, AC-GOD-07, AC-INB-01, AC-KEY-01, AC-RUN-01; ADR-019 points 2, 3 and 4; plan §24a).
-- Security-sensitive (access rules: who grants and who decides): reviewed at high effort.
--
-- holder_owner          S, when the actor is a current GOD holder who is not S (is_current_god with the reader's channel `p_via`,
--                       not is_org_admin) and S is an admitted person; else null. It is the one function that says for whom a
--                       holder acts. The helpers name the channel `p_via`: only the channel functions of channels.ts take
--                       `p_channel` (tests/channels_declaration.test.ts).
-- request_holder_owner  S, when holder_owner gives S and who_grants names S for the request, other than a request of kind
--                       god_act (its grant is the approval of the act, D-082); else null. The kinds gate1, gate2 and acceptance
--                       are included (REQ-INB-04).
-- approver_owner_for    S, when holder_owner gives S and S is the project's current approver; else null. A holder records
--                       S's gate verdict or acceptance only where S may record it.
-- agent_has_runner      true when the user is the agent account of a runner (ADR-019 point 4: runners.agent_account is unique,
--                       so the runner is found from the caller's credential). It reads `runners` only when that table exists:
--                       T-RUN01-01 adds it on another branch (reading of this task).
-- owner_act_runner_guard  raises `[agent:runner_owner_act]` for an agent account that has a runner. It refuses the acts of
--                       D-083 directly and by a GOD act, because the act runs the same function with its holder as the actor.
--                       No GOD act sets it aside: it is in god_never_set_aside() and asks no god_set_aside.
-- holder_id             a new column of decisions, request_grants and installation_decisions: the holder who recorded the
--                       act for S. The row's own person or actor is S (each record names S and the holder). Null for every
--                       other row. The decision journal hashes it under the new format cyberos/decision/v4 (src/ops/journal.ts).
-- request_decide        the party check and the granter check accept a current holder for a request that S grants, other
--                       than one of kind god_act. The granter check accepts the holder only for a grant, and an agent holder
--                       only by a GOD act that names channel:approval_needs_session. A decline stays with the person that
--                       who_grants names (agent:not_request_granter). The grant row names S as `person` and the holder as
--                       `holder_id`.
-- grant_request         refuses an agent account that has a runner, after the channel check.
-- request_view, requests_view, requests_waiting  list a request that S grants, other than one of kind god_act, also to a
--                       current holder; the inbox marks such an item `as_holder`. request_json gives each grant's holder_id.
--                       request_view and requests_view take the reader's channel, so a paired credential reads as no holder.
-- gate1_approve, gate2_accept  a current holder records S's verdict where S is the project's current approver: the checks
--                       run for S, the decision row names S as actor_id and the holder as holder_id, and the request log names
--                       the holder. The trigger of ADR-019 point 3 closes the gate request, as for S. An agent holder reaches
--                       them only by a GOD act that names channel:approval_needs_session (session-only, REQ-CH-06): the
--                       functions check that set-aside for an actor who is no person, so the default channel does not open them.
-- revision_view, delivery_view  the gate screens: a holder where S is the approver reads the screen, also when the holder is
--                       no member. The reader stays the reader: `for_owner` says that the reader records the verdict for S,
--                       `reader_member` whether the reader acts as a member, and the gate's review condition is S's, as the
--                       gate function decides for S.
-- set_member_keys       takes the reader's channel. core:not_owner accepts a current person holder on a channel other than
--                       paired. An agent holder passes it only by a GOD act that names core:not_owner. A holder's decision is
--                       recorded for S (actor_id and email of S) with holder_id. drop_provider_keys names the holder.
-- god_rule_texts        the sentence of agent:not_request_granter says what a holder may do (agents.ts AGENT_CODES).
-- god_never_set_aside   adds agent:runner_owner_act (god.ts GOD_STATUS_NEVER_CODES).
-- god_record             its operation check takes a digit, for the acts of gate1_approve and gate2_accept.
-- Privileges: the new functions have EXECUTE for no role beyond the owner, as who_grants. Patched functions keep their grants.

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the GOD record names an operation with a digit: gate1_approve and gate2_accept are declared operations (0150), and
-- 0146's check refused their names, so no act of them could apply. An act of them is how an agent holder records S's verdict.
alter table god_record drop constraint god_record_operation_check;
alter table god_record add constraint god_record_operation_check check (operation ~ '^[a-z][a-z0-9_]*$');

-- the columns
alter table decisions add column holder_id uuid references users(id);
alter table request_grants add column holder_id uuid references users(id);
alter table request_grants add constraint request_grants_holder_not_person check (holder_id is null or holder_id <> person);
alter table installation_decisions add column holder_id uuid references users(id);
alter table installation_decisions add constraint installation_decisions_holder_member_keys
  check (holder_id is null or (method in ('member-keys-allowed', 'member-keys-withdrawn') and holder_id is distinct from actor_id));

-- ---------------------------------------------------------------------------------------------------------------------------------
-- for whom a holder acts
create or replace function holder_owner(p_actor uuid, p_via text) returns uuid
language sql stable security definer set search_path = public as $$
  -- a paired credential is never GOD (ADR-017 point 2): is_current_god with the channel decides
  select case when p_actor is not null and not is_org_admin(p_actor) and is_current_god(p_actor, p_via) then
    (select o.user_id from org_admins o join users u on u.id = o.user_id
      where o.effective_to is null and u.kind = 'person' and is_admitted(o.user_id)
      order by o.effective_from desc limit 1) end
$$;
revoke all on function holder_owner(uuid, text) from public, anon, authenticated, service_role;

create or replace function request_holder_owner(r approval_requests, p_actor uuid, p_via text) returns uuid
language sql stable security definer set search_path = public as $$
  select x.v from (select holder_owner(p_actor, p_via) as v) x
   where r.kind <> 'god_act' and x.v is not null and who_grants(r.id) = x.v
$$;
revoke all on function request_holder_owner(approval_requests, uuid, text) from public, anon, authenticated, service_role;

create or replace function approver_owner_for(p_project uuid, p_actor uuid, p_via text) returns uuid
language sql stable security definer set search_path = public as $$
  select x.v from (select holder_owner(p_actor, p_via) as v) x where x.v is not null and is_current_approver(p_project, x.v)
$$;
revoke all on function approver_owner_for(uuid, uuid, text) from public, anon, authenticated, service_role;

-- the runner of an agent account (ADR-019 point 4). The table comes with T-RUN01-01; until then no account has a runner.
create or replace function agent_has_runner(p_user uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v boolean;
begin
  if p_user is null or to_regclass('public.runners') is null then return false; end if;
  execute 'select exists (select 1 from public.runners where agent_account = $1)' into v using p_user;
  return coalesce(v, false);
end $$;
revoke all on function agent_has_runner(uuid) from public, anon, authenticated, service_role;

create or replace function owner_act_runner_guard(p_actor uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if agent_has_runner(p_actor) then
    raise exception 'ERR_FORBIDDEN: [agent:runner_owner_act] This is refused because an agent account that has a runner does not do the acts of the organization owner: a gate verdict, an acceptance, the grant of a request or a decision on member keys. No GOD act sets this aside.' using errcode = 'P0001';
  end if;
end $$;
revoke all on function owner_act_runner_guard(uuid) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the grant and the decline (0166's text, with the holder's checks and record)
create or replace function request_decide(p_request uuid, p_decision text, p_actor uuid, p_request_id uuid, p_op text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; r approval_requests; v_state text; v_grant uuid; v_owner uuid; v_grant_owner uuid; v_person uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, p_op, p_actor); if v_resp is not null then return v_resp; end if;
  select * into r from approval_requests where id = p_request for update;
  if not found then   -- a fact: no such request (REQ-GOD-05, DEC-385)
    raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such request' using errcode = 'P0002';
  end if;
  -- S, when the actor is a current GOD holder and S grants this request, other than a god_act request (D-083; 0183)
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
  -- then never the person who asked, when the rule names that person later (revision v0.27.4 Q6)
  if r.raised_by = p_actor and not god_set_aside('agent:request_own_grant', 'approval_requests', p_request) then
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
end $$;
revoke all on function request_decide(uuid, text, uuid, uuid, text) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the reads: a current holder reads a request that S grants, other than one of kind god_act (REQ-INB-04)
create or replace function request_json(r approval_requests) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', r.id, 'kind', r.kind, 'project_id', r.project_id, 'subject', r.subject,
    'package_id', case when r.kind = 'gate1' then (select v.package_id from package_revisions v where v.id = try_uuid(r.subject->>'revision'))
                       when r.kind in ('gate2', 'acceptance') then (select s.package_id from submissions s where s.id = try_uuid(r.subject->>'submission')) end,
    'delivery_id', case when r.kind in ('gate2', 'acceptance') then (select s.delivery_id from submissions s where s.id = try_uuid(r.subject->>'submission')) end,
    'subject_sha256', r.subject_sha256, 'reason', r.reason, 'if_granted', r.if_granted, 'if_declined', r.if_declined,
    'raised_by', r.raised_by, 'raised_by_name', (select u.display_name from users u where u.id = r.raised_by),
    'raised_at', r.raised_at, 'state', request_state(r), 'closed_at', r.closed_at, 'granter', who_grants(r.id),
    'grants', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'decision', g.decision, 'person', g.person, 'holder_id', g.holder_id,
                                                            'at', g.at, 'corrects', g.corrects) order by g.at, g.id)
                          from request_grants g where g.request_id = r.id), '[]'::jsonb))
$$;

-- The two reads take the request reader's channel (channels.ts ACTOR_GOD_FUNCTIONS): a paired credential is never GOD, so it
-- reads no request as a holder (ADR-017 point 2). The functions with the old arguments are dropped; the new ones have the same
-- grant.
drop function request_view(uuid, uuid);
create function request_view(p_request uuid, p_actor uuid, p_channel text default 'session') returns jsonb
language sql stable security definer set search_path = public as $$
  select request_json(r) from approval_requests r
   where r.id = p_request and p_actor is not null and (r.raised_by = p_actor or who_grants(r.id) = p_actor
          or (is_current_god(p_actor, p_channel) and request_holder_owner(r, p_actor, p_channel) is not null)
          or exists (select 1 from request_grants g where g.request_id = r.id and (g.person = p_actor or g.holder_id = p_actor)))
$$;
revoke all on function request_view(uuid, uuid, text) from public, anon, authenticated;
grant execute on function request_view(uuid, uuid, text) to service_role;

drop function requests_view(uuid);
create function requests_view(p_actor uuid, p_channel text default 'session') returns jsonb
language sql stable security definer set search_path = public as $$
  -- a closed request stays in the inbox of the person who decided it, also after another person became its granter. A current
  -- holder sees a request that S grants, other than one of kind god_act, marked as_holder (D-083; 0183). `god` asks once whether
  -- the reader holds GOD on this channel, so a reader who does not hold it costs no check for each request
  with me as (select is_current_god(p_actor, p_channel) as god),
  mine as (
    select r, (r.raised_by = p_actor) as raised,
           (r.raised_by <> p_actor and (who_grants(r.id) = p_actor or (me.god and request_holder_owner(r, p_actor, p_channel) is not null)
              or exists (select 1 from request_grants g where g.request_id = r.id and (g.person = p_actor or g.holder_id = p_actor)))) as inbox,
           (who_grants(r.id) is distinct from p_actor and me.god and request_holder_owner(r, p_actor, p_channel) is not null) as as_holder
      from approval_requests r, me
     where p_actor is not null and (r.state = 'pending' or r.id in (
       select c.id from approval_requests c where c.state <> 'pending' and (c.raised_by = p_actor or who_grants(c.id) = p_actor
              or (me.god and request_holder_owner(c, p_actor, p_channel) is not null)
              or exists (select 1 from request_grants g where g.request_id = c.id and (g.person = p_actor or g.holder_id = p_actor)))
        order by c.closed_at desc, c.id limit 100))
  )
  select jsonb_build_object(
    'inbox', coalesce((select jsonb_agg(request_json(m.r) || jsonb_build_object('as_holder', m.as_holder)
                                        order by (request_state(m.r) = 'pending') desc, (m.r).raised_at desc, (m.r).id)
                         from mine m where m.inbox), '[]'::jsonb),
    'raised', coalesce((select jsonb_agg(request_json(m.r) order by (m.r).raised_at desc, (m.r).id)
                          from mine m where m.raised), '[]'::jsonb))
$$;
revoke all on function requests_view(uuid, text) from public, anon, authenticated;
grant execute on function requests_view(uuid, text) to service_role;

-- the count of the email notice: the notice job runs outside a route, so its channel is session (src/db/channel.ts)
create or replace function requests_waiting(p_actor uuid) returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::integer from approval_requests r
   where p_actor is not null and r.state = 'pending' and r.raised_by <> p_actor
     and (who_grants(r.id) = p_actor or request_holder_owner(r, p_actor, 'session') is not null)
     and request_state(r) = 'pending'
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the patches: each anchor is found the stated number of times, or the migration stops
do $patch$
declare
  v_def text;
  -- grant_request: the runner's refusal after the channel check
  g_old constant text := $a$  return request_decide(p_request, 'granted', p_actor, p_request_id, 'grant_request');$a$;
  g_new constant text := $a$  perform owner_act_runner_guard(p_actor);   -- ADR-019 point 4, D-083 (0183)
  return request_decide(p_request, 'granted', p_actor, p_request_id, 'grant_request');$a$;
  -- gate1_approve
  a1_old constant text := $a$declare v_resp jsonb; v_project uuid; v_package uuid; v_status text;$a$;
  a1_new constant text := $a$declare v_holder uuid; v_resp jsonb; v_project uuid; v_package uuid; v_status text;$a$;
  a2_old constant text := $a$  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'package_revisions', p_revision)$a$;
  a2_new constant text := $a$  perform owner_act_runner_guard(p_actor);   -- ADR-019 point 4, D-083 (0183)
  -- a current GOD holder records S's verdict where S is the approver: the checks below run for S, and the decision names both (D-083)
  -- An agent holder does it only by a GOD act that sets aside the session-only rule (REQ-CH-06)
  v_holder := p_actor;
  if exists (select 1 from users where id = p_actor and kind = 'person')
     or god_set_aside('channel:approval_needs_session', 'package_revisions', p_revision) then
    p_actor := coalesce(approver_owner_for(v_project, p_actor, p_channel), p_actor);
  end if;
  if p_actor is not distinct from v_holder then v_holder := null; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'package_revisions', p_revision)$a$;
  a3_old constant text := $a$log_and_return(p_request_id, 'gate1_approve', p_actor,$a$;
  a3_new constant text := $a$log_and_return(p_request_id, 'gate1_approve', coalesce(v_holder, p_actor),$a$;
  a4_old constant text := $a$  insert into decisions (project_id, package_id, revision_id, gate, verdict, subject_sha256, actor_id, request_id, override_id, rationale, team_label)$a$;
  a4_new constant text := $a$  insert into decisions (project_id, package_id, revision_id, gate, verdict, subject_sha256, actor_id, request_id, override_id, rationale, team_label, holder_id)$a$;
  a5_old constant text := $a$'reviewed_by', v_reviewed)) returning id into v_dec;$a$;
  a5_new constant text := $a$'reviewed_by', v_reviewed), v_holder) returning id into v_dec;$a$;
  -- gate2_accept
  b1_old constant text := $a$declare v_resp jsonb; s submissions;$a$;
  b1_new constant text := $a$declare v_holder uuid; v_resp jsonb; s submissions;$a$;
  b2_old constant text := $a$  if not is_current_member(s.project_id, p_actor) then if not god_set_aside('C-06-membership', 'submissions', p_submission)$a$;
  b2_new constant text := $a$  perform owner_act_runner_guard(p_actor);   -- ADR-019 point 4, D-083 (0183)
  -- a current GOD holder records S's acceptance where S is the approver: the checks below run for S, and the decision names both (D-083)
  -- An agent holder does it only by a GOD act that sets aside the session-only rule (REQ-CH-06)
  v_holder := p_actor;
  if exists (select 1 from users where id = p_actor and kind = 'person')
     or god_set_aside('channel:approval_needs_session', 'submissions', p_submission) then
    p_actor := coalesce(approver_owner_for(s.project_id, p_actor, p_channel), p_actor);
  end if;
  if p_actor is not distinct from v_holder then v_holder := null; end if;
  if not is_current_member(s.project_id, p_actor) then if not god_set_aside('C-06-membership', 'submissions', p_submission)$a$;
  b3_old constant text := $a$log_and_return(p_request_id, 'gate2_accept', p_actor,$a$;
  b3_new constant text := $a$log_and_return(p_request_id, 'gate2_accept', coalesce(v_holder, p_actor),$a$;
  b4_old constant text := $a$  insert into decisions (project_id, package_id, revision_id, submission_id, gate, verdict, subject_sha256, actor_id, request_id, override_id, generated_scope, rationale, team_label)$a$;
  b4_new constant text := $a$  insert into decisions (project_id, package_id, revision_id, submission_id, gate, verdict, subject_sha256, actor_id, request_id, override_id, generated_scope, rationale, team_label, holder_id)$a$;
  b5_old constant text := $a$'reviewed_by', v_reviewed)) returning id into v_dec;$a$;
  b5_new constant text := $a$'reviewed_by', v_reviewed), v_holder) returning id into v_dec;$a$;
  -- revision_view and delivery_view: the reader stays the reader. A holder where S is the approver passes the membership check,
  -- and the view gives for_owner, reader_member and the gate's review condition for S, as the gate function decides for S
  c1_old constant text := $a$declare v_project uuid; v_package uuid; v_content jsonb;$a$;
  c1_new constant text := $a$declare v_owner uuid; v_project uuid; v_package uuid; v_content jsonb;$a$;
  c2_old constant text := $a$  if not is_current_member(v_project, p_actor) then if not god_set_aside_record('C-06-membership', 'package_revisions', p_revision)$a$;
  c2_new constant text := $a$  -- S, when the reader is a current GOD holder and S is the approver: the holder records S's verdict here (D-083; 0183)
  v_owner := approver_owner_for(v_project, p_actor, p_channel);
  if not is_current_member(v_project, p_actor) and v_owner is null then if not god_set_aside_record('C-06-membership', 'package_revisions', p_revision)$a$;
  c3_old constant text := $a$'is_approver', is_current_approver(v_project, p_actor),$a$;
  c3_new constant text := $a$'is_approver', is_current_approver(v_project, p_actor), 'for_owner', v_owner is not null,
    'reader_member', is_current_member(v_project, p_actor),$a$;
  c4_old constant text := $a$review_condition_met('revision', p_revision, p_actor,$a$;
  c4_new constant text := $a$review_condition_met('revision', p_revision, coalesce(v_owner, p_actor),$a$;
  d1_old constant text := $a$declare v record; v_case text;$a$;
  d1_new constant text := $a$declare v_owner uuid; v record; v_case text;$a$;
  d2_old constant text := $a$  if not is_current_member(v.project_id, p_actor) then if not god_set_aside_record('C-06-membership', 'deliveries', v.id)$a$;
  d2_new constant text := $a$  -- S, when the reader is a current GOD holder and S is the approver: the holder records S's acceptance here (D-083; 0183)
  v_owner := approver_owner_for(v.project_id, p_actor, p_channel);
  if not is_current_member(v.project_id, p_actor) and v_owner is null then if not god_set_aside_record('C-06-membership', 'deliveries', v.id)$a$;
  d3_old constant text := $a$'is_approver', is_current_approver(v.project_id, p_actor),$a$;
  d3_new constant text := $a$'is_approver', is_current_approver(v.project_id, p_actor), 'for_owner', v_owner is not null,
    'reader_member', is_current_member(v.project_id, p_actor),$a$;
  d4_old constant text := $a$review_condition_met('delivery', s.id, p_actor, v_case)$a$;
  d4_new constant text := $a$review_condition_met('delivery', s.id, coalesce(v_owner, p_actor), v_case)$a$;
  -- set_member_keys
  e0_old constant text := $a$p_actor uuid, p_request_id uuid)$a$;
  e0_new constant text := $a$p_actor uuid, p_request_id uuid, p_channel text DEFAULT 'session'::text)$a$;
  e1_old constant text := $a$declare v_resp jsonb; v_email text;$a$;
  e1_new constant text := $a$declare v_owner uuid; v_for uuid; v_resp jsonb; v_email text;$a$;
  e2_old constant text := $a$  if (p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor)) and not god_set_aside('core:not_owner', 'profiles', p_profile) then$a$;
  e2_new constant text := $a$  perform owner_act_runner_guard(p_actor);   -- ADR-019 point 4, D-083 (0183)
  -- a current person holder decides for S; an agent holder only by a GOD act that names core:not_owner (REQ-KEY-02, D-083)
  -- the channel comes from the request reader: a paired credential is never GOD (ADR-017 point 2)
  v_owner := case when is_current_god(p_actor, p_channel) then holder_owner(p_actor, p_channel) end;
  if v_owner is not null and not is_org_admin(p_actor) then v_for := v_owner; end if;
  if (p_actor is null or not is_admitted(p_actor) or not is_org_admin(p_actor))
     and not (v_owner is not null and is_admitted(p_actor) and exists (select 1 from users where id = p_actor and kind = 'person'))
     and not god_set_aside('core:not_owner', 'profiles', p_profile) then$a$;
  e3_old constant text := $a$    select email into v_email from users where id = p_actor;
    insert into installation_decisions (method, actor_id, email, request_id, profile_id, statement_sha256)
      values (case when p_allowed then 'member-keys-allowed' else 'member-keys-withdrawn' end, p_actor, v_email, p_request_id, p_profile,
              case when p_allowed then v_sha end) returning id into v_decision;$a$;
  e3_new constant text := $a$    -- a holder's decision is S's, with the holder named (D-083)
    select email into v_email from users where id = coalesce(v_for, p_actor);
    insert into installation_decisions (method, actor_id, email, request_id, profile_id, statement_sha256, holder_id)
      values (case when p_allowed then 'member-keys-allowed' else 'member-keys-withdrawn' end, coalesce(v_for, p_actor), v_email, p_request_id, p_profile,
              case when p_allowed then v_sha end, case when v_for is not null then p_actor end) returning id into v_decision;$a$;
  -- the declared texts
  f_old constant text := $a$('agent:not_request_granter', 'This is refused because only the person the rule names grants or declines this request. An agent account never grants or declines a request.',$a$;
  f_new constant text := $a$('agent:not_request_granter', 'This is refused because only the person that the rule names grants or declines this request. A GOD holder also grants a request of the organization owner, but not a GOD act request, and does not decline it. An agent account grants only as a GOD holder, by a GOD act.',$a$;
  n_old constant text := $a$    ('agent:request_stale')$a$;
  n_new constant text := $a$    ('agent:request_stale'),
    -- T-GOD03-10 (D-083, ADR-019 point 4): an agent account that has a runner does none of the acts of S, also not by a GOD act
    ('agent:runner_owner_act')$a$;
begin
  -- one helper per function: every anchor of the list must be found exactly the number of times given
  v_def := pg_get_functiondef('grant_request(uuid, uuid, uuid, text)'::regprocedure);
  if (length(v_def) - length(replace(v_def, g_old, ''))) / length(g_old) <> 1 then raise exception '0183: anchor g not found exactly once in grant_request'; end if;
  execute replace(v_def, g_old, g_new);

  v_def := pg_get_functiondef('gate1_approve(uuid, text, uuid, uuid, uuid, text, text)'::regprocedure);
  if (length(v_def) - length(replace(v_def, a1_old, ''))) / length(a1_old) <> 1 then raise exception '0183: anchor a1 not found exactly once in gate1_approve'; end if;
  if (length(v_def) - length(replace(v_def, a2_old, ''))) / length(a2_old) <> 1 then raise exception '0183: anchor a2 not found exactly once in gate1_approve'; end if;
  if (length(v_def) - length(replace(v_def, a3_old, ''))) / length(a3_old) <> 2 then raise exception '0183: anchor a3 not found exactly twice in gate1_approve'; end if;
  if (length(v_def) - length(replace(v_def, a4_old, ''))) / length(a4_old) <> 1 then raise exception '0183: anchor a4 not found exactly once in gate1_approve'; end if;
  if (length(v_def) - length(replace(v_def, a5_old, ''))) / length(a5_old) <> 1 then raise exception '0183: anchor a5 not found exactly once in gate1_approve'; end if;
  execute replace(replace(replace(replace(replace(v_def, a1_old, a1_new), a2_old, a2_new), a3_old, a3_new), a4_old, a4_new), a5_old, a5_new);

  v_def := pg_get_functiondef('gate2_accept(uuid, text, uuid, uuid, uuid, jsonb, text, text)'::regprocedure);
  if (length(v_def) - length(replace(v_def, b1_old, ''))) / length(b1_old) <> 1 then raise exception '0183: anchor b1 not found exactly once in gate2_accept'; end if;
  if (length(v_def) - length(replace(v_def, b2_old, ''))) / length(b2_old) <> 1 then raise exception '0183: anchor b2 not found exactly once in gate2_accept'; end if;
  if (length(v_def) - length(replace(v_def, b3_old, ''))) / length(b3_old) <> 2 then raise exception '0183: anchor b3 not found exactly twice in gate2_accept'; end if;
  if (length(v_def) - length(replace(v_def, b4_old, ''))) / length(b4_old) <> 1 then raise exception '0183: anchor b4 not found exactly once in gate2_accept'; end if;
  if (length(v_def) - length(replace(v_def, b5_old, ''))) / length(b5_old) <> 1 then raise exception '0183: anchor b5 not found exactly once in gate2_accept'; end if;
  execute replace(replace(replace(replace(replace(v_def, b1_old, b1_new), b2_old, b2_new), b3_old, b3_new), b4_old, b4_new), b5_old, b5_new);

  v_def := pg_get_functiondef('revision_view(uuid, uuid, text)'::regprocedure);
  if (length(v_def) - length(replace(v_def, c1_old, ''))) / length(c1_old) <> 1 then raise exception '0183: anchor c1 not found exactly once in revision_view'; end if;
  if (length(v_def) - length(replace(v_def, c2_old, ''))) / length(c2_old) <> 1 then raise exception '0183: anchor c2 not found exactly once in revision_view'; end if;
  if (length(v_def) - length(replace(v_def, c3_old, ''))) / length(c3_old) <> 1 then raise exception '0183: anchor c3 not found exactly once in revision_view'; end if;
  if (length(v_def) - length(replace(v_def, c4_old, ''))) / length(c4_old) <> 1 then raise exception '0183: anchor c4 not found exactly once in revision_view'; end if;
  execute replace(replace(replace(replace(v_def, c1_old, c1_new), c2_old, c2_new), c3_old, c3_new), c4_old, c4_new);

  v_def := pg_get_functiondef('delivery_view(uuid, uuid, text)'::regprocedure);
  if (length(v_def) - length(replace(v_def, d1_old, ''))) / length(d1_old) <> 1 then raise exception '0183: anchor d1 not found exactly once in delivery_view'; end if;
  if (length(v_def) - length(replace(v_def, d2_old, ''))) / length(d2_old) <> 1 then raise exception '0183: anchor d2 not found exactly once in delivery_view'; end if;
  if (length(v_def) - length(replace(v_def, d3_old, ''))) / length(d3_old) <> 1 then raise exception '0183: anchor d3 not found exactly once in delivery_view'; end if;
  if (length(v_def) - length(replace(v_def, d4_old, ''))) / length(d4_old) <> 1 then raise exception '0183: anchor d4 not found exactly once in delivery_view'; end if;
  execute replace(replace(replace(replace(v_def, d1_old, d1_new), d2_old, d2_new), d3_old, d3_new), d4_old, d4_new);

  -- set_member_keys takes the request reader's channel (channels.ts ACTOR_GOD_FUNCTIONS): the function with the old arguments is
  -- dropped, and the new one has the same grant
  v_def := pg_get_functiondef('set_member_keys(uuid, boolean, text, uuid, uuid)'::regprocedure);
  if (length(v_def) - length(replace(v_def, e0_old, ''))) / length(e0_old) <> 1 then raise exception '0183: anchor e0 not found exactly once in set_member_keys'; end if;
  if (length(v_def) - length(replace(v_def, e1_old, ''))) / length(e1_old) <> 1 then raise exception '0183: anchor e1 not found exactly once in set_member_keys'; end if;
  if (length(v_def) - length(replace(v_def, e2_old, ''))) / length(e2_old) <> 1 then raise exception '0183: anchor e2 not found exactly once in set_member_keys'; end if;
  if (length(v_def) - length(replace(v_def, e3_old, ''))) / length(e3_old) <> 1 then raise exception '0183: anchor e3 not found exactly once in set_member_keys'; end if;
  drop function set_member_keys(uuid, boolean, text, uuid, uuid);
  execute replace(replace(replace(replace(v_def, e0_old, e0_new), e1_old, e1_new), e2_old, e2_new), e3_old, e3_new);
  revoke all on function set_member_keys(uuid, boolean, text, uuid, uuid, text) from public, anon, authenticated;
  grant execute on function set_member_keys(uuid, boolean, text, uuid, uuid, text) to service_role;

  v_def := pg_get_functiondef('god_rule_texts()'::regprocedure);
  if (length(v_def) - length(replace(v_def, f_old, ''))) / length(f_old) <> 1 then raise exception '0183: anchor f not found exactly once in god_rule_texts'; end if;
  execute replace(v_def, f_old, f_new);

  v_def := pg_get_functiondef('god_never_set_aside()'::regprocedure);
  if (length(v_def) - length(replace(v_def, n_old, ''))) / length(n_old) <> 1 then raise exception '0183: anchor n not found exactly once in god_never_set_aside'; end if;
  execute replace(v_def, n_old, n_new);
end $patch$;
