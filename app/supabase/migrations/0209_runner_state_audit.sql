-- CyberOS SDD - schema v0, part 209: the state audit fixes of the runner contract (T-RUN01-04; state audit of 598bb4c6f, findings
-- L-1, L-2, L-3 and L-8; spec REQ-RUN-03 to REQ-RUN-07; ADR-019 point 4; DEC-248). The number is provisional: the merge gives it
-- the next free number. Security-sensitive (access rules and spending): review it at high effort.
--
-- runner_silent_interval, work_item_lease_interval
--                    the silent time of a runner and the lease of a work item, declared once (L-3). Each is 15 minutes, as
--                    agents.ts RUNNER_SILENT_MINUTES and WORK_ITEM_LEASE_MINUTES say. runner_state, claim_work_item,
--                    heartbeat_runner and report_work_item use them, and runners_view returns them in minutes. A test ties them
--                    to agents.ts.
-- runner_caps_reached
--                    one function decides whether a cap is reached (L-1): {day, month}, each true when the spending of the UTC
--                    period is at least its cap plus the allowances for the period. A cap that is not set is never reached.
--                    runner_refusals and report_runner_spend call it. runner_json returns it as caps_reached, and the runner
--                    reads the period of its spending request from it. It computes nothing itself.
-- report_runner_spend
--                    the runner reports what it spent, before and after each model call (REQ-RUN-04). No runner refusal
--                    refuses the call, in any state of the runner (ADR-019 point 4, revision v0.30). A lost report would let the
--                    runner spend past its caps. A report counts against the caps and the shared budget only when four
--                    conditions hold. The stop switch is not set. Both caps are set. The amount is at most the daily cap. No
--                    cap is reached yet (runner_caps_reached). Else the function records the report in runner_spend_refused.
--                    Then it answers agent:runner_spend_refused. So no credential uses up the shared budget of the others. The
--                    bound of migration 0207 does not change. This text replaces the comment of 0207 (L-8). A migration that
--                    is applied keeps its bytes.
-- report_work_item   as migration 0208. The refusal agent:lease_lost also names, in its detail, the work item's state
--                    (work_item_state) and whether the agent account is a current member of the project (L-2). The code and
--                    its sentence do not change.
-- runner_json        also gives caps_reached.
-- Privileges: as before. Each new function is granted to no role. The signatures do not change.

-- the silent time of a runner (REQ-RUN-05; agents.ts RUNNER_SILENT_MINUTES)
create function runner_silent_interval() returns interval
language sql immutable set search_path = public as $$ select interval '15 minutes' $$;
revoke execute on function runner_silent_interval() from public, anon, authenticated, service_role;

-- the lease of a work item (REQ-RUN-07; agents.ts WORK_ITEM_LEASE_MINUTES)
create function work_item_lease_interval() returns interval
language sql immutable set search_path = public as $$ select interval '15 minutes' $$;
revoke execute on function work_item_lease_interval() from public, anon, authenticated, service_role;

-- whether the runner's daily cap and its monthly cap are reached now (L-1): {day, month}
create function runner_caps_reached(r runners) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'day', coalesce((s->>'day_usd')::numeric >= r.daily_cap_usd + (s->>'day_allowance_usd')::numeric, false),
    'month', coalesce((s->>'month_usd')::numeric >= r.monthly_cap_usd + (s->>'month_allowance_usd')::numeric, false))
  from (select runner_spending(r) as s) x
$$;
revoke execute on function runner_caps_reached(runners) from public, anon, authenticated, service_role;

-- the claim refusals of a runner that hold now: a cap reached is runner_caps_reached's
create or replace function runner_refusals(r runners) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare s jsonb; v text[] := '{}';
begin
  if r.stop_set_at is not null then v := v || 'agent:runner_stopped'::text; end if;
  if r.daily_cap_usd is null or r.monthly_cap_usd is null then v := v || 'agent:runner_caps_unset'::text; end if;
  if r.profile_id is null or not coalesce((select p.enabled from profiles p where p.id = r.profile_id), false) then
    v := v || 'agent:runner_profile_not_enabled'::text;
  end if;
  s := runner_caps_reached(r);
  if (s->>'day')::boolean or (s->>'month')::boolean then
    v := v || 'agent:runner_cap_reached'::text;
  end if;
  if shared_ai_budget_reached() then v := v || 'agent:runner_budget_reached'::text; end if;
  return v;
end $$;
revoke execute on function runner_refusals(runners) from public, anon, authenticated, service_role;

-- the runner's state as CyberOS shows it (REQ-RUN-05): the silent time is runner_silent_interval's
create or replace function runner_state(r runners) returns text
language sql stable security definer set search_path = public as $$
  select case when r.stop_set_at is not null then 'stopped'
              when runner_refusal(r) is not null then 'paused_at_cap'
              when r.last_seen_at is null or r.last_seen_at < now() - runner_silent_interval() then 'not_heard_from'
              else 'working' end
$$;
revoke execute on function runner_state(runners) from public, anon, authenticated, service_role;

-- the claim: the lease is work_item_lease_interval's
create or replace function claim_work_item(p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; r runners; w work_items; v_heavy boolean; v_code text;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'claim_work_item', p_actor); if v_resp is not null then return v_resp; end if;
  r := runner_of_actor(p_actor);   -- the runner's row locked: one claim of a runner at a time
  -- each claim refusal that holds: an act sets aside only the codes it names
  foreach v_code in array runner_refusals(r) loop
    if not god_set_aside(v_code, 'users', p_actor) then perform runner_refuse(v_code); end if;
  end loop;
  update runners set last_seen_at = now() where id = r.id returning * into r;
  -- only the heavy items of the projects where the account is still a current member count (the heartbeat renews only those)
  v_heavy := exists (select 1 from work_items x where x.claimed_by = r.id and not x.light
                       and work_item_state(x) in ('claimed', 'working', 'waiting_on_request') and is_current_member(x.project_id, p_actor));
  select * into w from work_items x
   where x.agent_account = p_actor and work_item_state(x) = 'queued' and is_current_member(x.project_id, p_actor)
     and (x.light or not v_heavy)
   order by x.created_at, x.id limit 1 for update skip locked;
  if not found then
    return log_and_return(p_request_id, 'claim_work_item', p_actor, jsonb_build_object('status', 'none', 'runner', runner_json(r, p_actor)));
  end if;
  update work_items set state = 'claimed', claimed_by = r.id, lease_until = now() + work_item_lease_interval(), updated_at = now()
   where id = w.id returning * into w;
  return log_and_return(p_request_id, 'claim_work_item', p_actor,
    jsonb_build_object('status', 'claimed', 'work_item', work_item_json(w), 'runner', runner_json(r, p_actor)));
end $$;
revoke execute on function claim_work_item(uuid, uuid) from public, anon, authenticated;
grant execute on function claim_work_item(uuid, uuid) to service_role;

-- the heartbeat: the lease is work_item_lease_interval's
create or replace function heartbeat_runner(p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; r runners; v_code text;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'heartbeat_runner', p_actor); if v_resp is not null then return v_resp; end if;
  r := runner_of_actor(p_actor);
  -- each write refusal that holds (ADR-019 point 4): an act sets aside only the codes it names
  foreach v_code in array runner_write_refusals(r) loop
    if not god_set_aside(v_code, 'users', p_actor) then perform runner_refuse(v_code); end if;
  end loop;
  update runners set last_seen_at = now() where id = r.id returning * into r;
  -- the heartbeat does not renew a work item of a project the account left, so its lease ends
  update work_items x set lease_until = now() + work_item_lease_interval(), updated_at = now()
   where x.claimed_by = r.id and work_item_state(x) in ('claimed', 'working', 'waiting_on_request') and is_current_member(x.project_id, p_actor);
  return log_and_return(p_request_id, 'heartbeat_runner', p_actor, jsonb_build_object('status', 'renewed', 'runner', runner_json(r, p_actor)));
end $$;
revoke execute on function heartbeat_runner(uuid, uuid) from public, anon, authenticated;
grant execute on function heartbeat_runner(uuid, uuid) to service_role;

-- the runner reports a work item it holds (as 0208); agent:lease_lost names the state and the membership in its detail
create or replace function report_work_item(p_work_item uuid, p_state text, p_progress text, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; r runners; w work_items; v_code text;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'report_work_item', p_actor); if v_resp is not null then return v_resp; end if;
  r := runner_of_actor(p_actor);
  if p_state is null or p_state not in ('working', 'waiting_on_request', 'done', 'stopped') or (p_progress is not null and length(p_progress) > 4000) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the state is working, waiting_on_request, done or stopped, and the progress is at most 4000 characters' using errcode = 'P0001';
  end if;
  select * into w from work_items where id = p_work_item for update;
  if not found or w.agent_account <> p_actor then
    raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such work item' using errcode = 'P0002';
  end if;
  -- each write refusal that holds (ADR-019 point 4): an act sets aside only the codes it names
  foreach v_code in array runner_write_refusals(r) loop
    if not god_set_aside(v_code, 'work_items', p_work_item) then perform runner_refuse(v_code); end if;
  end loop;
  -- the rule of the claim, checked again where the item is used (DEC-248 clause 3): the runner holds it under a lease that has
  -- not ended, and its account is still a current member of the project
  if (w.claimed_by is distinct from r.id or work_item_state(w) not in ('claimed', 'working', 'waiting_on_request')
      or not is_current_member(w.project_id, p_actor)) and not god_set_aside('agent:lease_lost', 'work_items', p_work_item) then
    -- the detail names the work item's state and the membership, so the runner and a screen tell a person's stop from a lease
    -- that ended (state audit L-2 of 598bb4c6f); errors.ts reads it and the API answer carries both as fields
    raise exception 'ERR_CONFLICT: [agent:lease_lost] This is refused because the runner no longer holds the work item: its lease ended, it was stopped or it is done. The runner claims work again. Detail: the work item is %; the agent account is a current member: %',
      work_item_state(w), case when is_current_member(w.project_id, p_actor) then 'yes' else 'no' end using errcode = 'P0001';
  end if;
  -- the runner holds the item it reports, also when a GOD act set agent:lease_lost aside. done and stopped end the lease: the
  -- runner loses the item, and no later report of the runner is taken for it (agent:lease_lost)
  update work_items set state = p_state, progress = coalesce(p_progress, progress), updated_at = now(),
         claimed_by = case when p_state in ('done', 'stopped') then null else r.id end,
         lease_until = case when p_state in ('done', 'stopped') then null else now() + work_item_lease_interval() end,
         closed_by = case when p_state in ('done', 'stopped') then p_actor end
   where id = p_work_item returning * into w;
  update runners set last_seen_at = now() where id = r.id;
  return log_and_return(p_request_id, 'report_work_item', p_actor, jsonb_build_object('status', w.state, 'work_item', work_item_json(w)));
end $$;
revoke execute on function report_work_item(uuid, text, text, uuid, uuid) from public, anon, authenticated;
grant execute on function report_work_item(uuid, text, text, uuid, uuid) to service_role;

-- the runner reports what it spent (see the header)
create or replace function report_runner_spend(p_usd numeric, p_work_item uuid, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; r runners; s jsonb; v_cause text;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'report_runner_spend', p_actor); if v_resp is not null then return v_resp; end if;
  r := runner_of_actor(p_actor);
  if p_usd is null or p_usd < 0 or p_usd = 'NaN'::numeric or p_usd > 100000 then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the amount is in USD, from 0 to 100000' using errcode = 'P0001';
  end if;
  if p_work_item is not null and not exists (select 1 from work_items w where w.id = p_work_item and w.agent_account = p_actor) then
    raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such work item' using errcode = 'P0002';
  end if;
  s := runner_caps_reached(r);
  v_cause := case
    when r.stop_set_at is not null then 'stopped'
    when r.daily_cap_usd is null or r.monthly_cap_usd is null then 'caps_unset'
    when p_usd > r.daily_cap_usd then 'above_daily_cap'
    when (s->>'day')::boolean or (s->>'month')::boolean then 'cap_reached' end;
  -- a GOD act that names agent:runner_spend_refused lets the report count (AC-89)
  if v_cause is not null and not god_set_aside('agent:runner_spend_refused', 'users', p_actor) then
    insert into runner_spend_refused (runner_id, usd, work_item_id, cause) values (r.id, p_usd, p_work_item, v_cause);
    update runners set last_seen_at = now() where id = r.id returning * into r;
    return log_and_return(p_request_id, 'report_runner_spend', p_actor,
      jsonb_build_object('status', 'refused', 'reason', 'agent:runner_spend_refused', 'cause', v_cause,
                         'may_write', runner_write_refusal(r) is null, 'refusal', runner_write_refusal(r), 'runner', runner_json(r, p_actor)));
  end if;
  insert into runner_spend (runner_id, usd, work_item_id) values (r.id, p_usd, p_work_item);
  update runners set last_seen_at = now() where id = r.id returning * into r;
  return log_and_return(p_request_id, 'report_runner_spend', p_actor,
    jsonb_build_object('status', 'recorded', 'may_write', runner_write_refusal(r) is null, 'refusal', runner_write_refusal(r), 'runner', runner_json(r, p_actor)));
end $$;
revoke execute on function report_runner_spend(numeric, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function report_runner_spend(numeric, uuid, uuid, uuid) to service_role;

-- a runner, as the runner screens and the runner read it: also caps_reached
create or replace function runner_json(r runners, p_actor uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', r.id, 'agent_account', r.agent_account,
    'agent_account_name', (select s.name from service_identities s where s.user_id = r.agent_account),
    'name', r.name, 'profile_id', r.profile_id, 'profile_name', (select p.name from profiles p where p.id = r.profile_id),
    'profile_enabled', coalesce((select p.enabled from profiles p where p.id = r.profile_id), false),
    'daily_cap_usd', r.daily_cap_usd, 'monthly_cap_usd', r.monthly_cap_usd,
    'profile_limit_confirmed_at', r.profile_limit_confirmed_at,
    'stop_set_at', r.stop_set_at, 'stop_set_by', r.stop_set_by, 'last_seen_at', r.last_seen_at,
    'state', runner_state(r), 'refusal', runner_refusal(r), 'write_refusal', runner_write_refusal(r),
    'write_refusals', to_jsonb(runner_write_refusals(r)), 'spending', runner_spending(r), 'caps_reached', runner_caps_reached(r),
    -- the refused spending reports of the UTC month. Each reader of the runner sees them (security review of T-RUN01-01).
    'refused_spend', (select jsonb_build_object('month_count', count(*), 'month_usd', coalesce(sum(x.usd), 0), 'last_at', max(x.at))
                        from runner_spend_refused x where x.runner_id = r.id
                         and x.at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc'),
    'current_work', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'project_id', w.project_id, 'task_ref', w.task_ref,
                                                                 'state', work_item_state(w), 'light', w.light, 'lease_until', w.lease_until)
                                               order by w.created_at, w.id)
                                from work_items w where w.claimed_by = r.id and work_item_state(w) in ('claimed', 'working', 'waiting_on_request')
                                 and work_item_reader(w, p_actor)),
                             '[]'::jsonb))
$$;
revoke execute on function runner_json(runners, uuid) from public, anon, authenticated, service_role;

-- the runners view: the silent time and the lease from their functions
create or replace function runners_view(p_actor uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'runners', coalesce((select jsonb_agg(runner_json(r, p_actor) order by r.name, r.id) from runners r where runner_reader(r, p_actor)), '[]'::jsonb),
    'can_set_runners', coalesce(is_org_admin(p_actor) and is_admitted(p_actor), false),
    -- for S's form: each agent account that is not retired, and each profile of the catalog
    'agent_accounts', case when coalesce(is_org_admin(p_actor) and is_admitted(p_actor), false) then
      coalesce((select jsonb_agg(jsonb_build_object('id', s.user_id, 'name', s.name) order by s.name, s.user_id)
                  from service_identities s where s.purpose = 'agent' and s.retired_at is null), '[]'::jsonb) else '[]'::jsonb end,
    'profiles', case when coalesce(is_org_admin(p_actor) and is_admitted(p_actor), false) then
      coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'enabled', p.enabled) order by p.name, p.id)
                  from profiles p), '[]'::jsonb) else '[]'::jsonb end,
    -- for the work item form: the projects where the actor makes work items (S: each project; else the projects it approves),
    -- each with its agent accounts that are current members
    'projects', coalesce((select jsonb_agg(jsonb_build_object('id', pr.id, 'name', pr.name,
        'agent_accounts', coalesce((select jsonb_agg(jsonb_build_object('id', s.user_id, 'name', s.name) order by s.name, s.user_id)
                                      from service_identities s where s.purpose = 'agent' and s.retired_at is null
                                       and is_current_member(pr.id, s.user_id)), '[]'::jsonb)) order by pr.created_at, pr.id)
      from projects pr where coalesce(is_admitted(p_actor) and (is_org_admin(p_actor) or is_current_approver(pr.id, p_actor)), false)),
      '[]'::jsonb),
    'silent_minutes', (extract(epoch from runner_silent_interval()) / 60)::int,
    'lease_minutes', (extract(epoch from work_item_lease_interval()) / 60)::int)
$$;
revoke execute on function runners_view(uuid) from public, anon, authenticated;
grant execute on function runners_view(uuid) to service_role;
