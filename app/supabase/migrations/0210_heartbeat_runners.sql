-- CyberOS SDD - schema v0, part 210: the heartbeat in every state of the runner (T-RUN01-01; revision v0.33, DEC-531; spec
-- REQ-RUN-05, REQ-RUN-07, AC-RUN-01; plan section 29 "Mechanism" and "Planned migrations"; ADR-019 point 4; DEC-248). The number
-- is provisional: the merge gives it the next free number. Security-sensitive (access rules): review it at high effort.
--
-- heartbeat_runner   checks no runner refusal (ADR-019 point 4, revision v0.33). It is a third write that passes the API's runner
--                    check, in every state of the runner, the stop switch included. It sets last_seen_at. It renews the leases
--                    of the work items that the runner holds in a project where its agent account is a current member (their
--                    lease_until and updated_at), with work_item_lease_interval(). It changes nothing else. So at a pause the
--                    runner keeps its work items, and a held item does not read queued. The function still refuses a caller
--                    that is not the agent account of a runner (runner_of_actor). It does not renew a work item of a project
--                    that the account left. Its answer gives the runner's JSON, with its write refusals: so the runner knows
--                    that it is paused or stopped.
-- runner_heard_from  the one function that decides whether the runner was heard from in the last runner_silent_interval():
--                    last_seen_at is not null and is later than now() - runner_silent_interval(). runner_state calls it, and
--                    runner_json gives it as heard_from. The runner screens show "not heard from" beside the state paused at
--                    a cap or stopped when heard_from is false (REQ-RUN-05).
-- runner_state       as migration 0209, with the same order of states. It calls runner_heard_from in place of its own test of
--                    last_seen_at.
-- runner_json        as migration 0209, and also gives heard_from.
-- Privileges: as before. runner_heard_from is granted to no role. The signatures do not change.

-- whether the runner was heard from in the last runner_silent_interval() (REQ-RUN-05)
create function runner_heard_from(r runners) returns boolean
language sql stable security definer set search_path = public as $$
  select r.last_seen_at is not null and r.last_seen_at > now() - runner_silent_interval()
$$;
revoke execute on function runner_heard_from(runners) from public, anon, authenticated, service_role;

-- the runner's state as CyberOS shows it (REQ-RUN-05): whether it was heard from is runner_heard_from's
create or replace function runner_state(r runners) returns text
language sql stable security definer set search_path = public as $$
  select case when r.stop_set_at is not null then 'stopped'
              when runner_refusal(r) is not null then 'paused_at_cap'
              when not runner_heard_from(r) then 'not_heard_from'
              else 'working' end
$$;
revoke execute on function runner_state(runners) from public, anon, authenticated, service_role;

-- the heartbeat: no runner refusal refuses it (see the header)
create or replace function heartbeat_runner(p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; r runners;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'heartbeat_runner', p_actor); if v_resp is not null then return v_resp; end if;
  r := runner_of_actor(p_actor);   -- refuses a caller that is not the agent account of a runner
  update runners set last_seen_at = now() where id = r.id returning * into r;
  -- the heartbeat does not renew a work item of a project the account left, so its lease ends
  update work_items x set lease_until = now() + work_item_lease_interval(), updated_at = now()
   where x.claimed_by = r.id and work_item_state(x) in ('claimed', 'working', 'waiting_on_request') and is_current_member(x.project_id, p_actor);
  return log_and_return(p_request_id, 'heartbeat_runner', p_actor, jsonb_build_object('status', 'renewed', 'runner', runner_json(r, p_actor)));
end $$;
revoke execute on function heartbeat_runner(uuid, uuid) from public, anon, authenticated;
grant execute on function heartbeat_runner(uuid, uuid) to service_role;

-- a runner, as the runner screens and the runner read it: also heard_from
create or replace function runner_json(r runners, p_actor uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', r.id, 'agent_account', r.agent_account,
    'agent_account_name', (select s.name from service_identities s where s.user_id = r.agent_account),
    'name', r.name, 'profile_id', r.profile_id, 'profile_name', (select p.name from profiles p where p.id = r.profile_id),
    'profile_enabled', coalesce((select p.enabled from profiles p where p.id = r.profile_id), false),
    'daily_cap_usd', r.daily_cap_usd, 'monthly_cap_usd', r.monthly_cap_usd,
    'profile_limit_confirmed_at', r.profile_limit_confirmed_at,
    'stop_set_at', r.stop_set_at, 'stop_set_by', r.stop_set_by, 'last_seen_at', r.last_seen_at, 'heard_from', runner_heard_from(r),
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
