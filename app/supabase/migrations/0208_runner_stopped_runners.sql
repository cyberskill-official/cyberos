-- CyberOS SDD - schema v0, part 208: the runner reports the state stopped, and the runner view gives each write refusal
-- (T-RUN01-01; revision v0.31 "Codes"; spec REQ-RUN-07, REQ-MERGE-03, AC-RUN-01; ADR-019 point 4; DEC-248). The number is
-- provisional: the merge gives it the next free number. Security-sensitive (access rules and spending): review it at high effort.
--
-- report_work_item   takes the state stopped too. Revision v0.31 "Codes" names report_work_item with the state stopped for
--                    base_conflict, evidence_other_project and runner_login_holds_god. The function closes a stopped item as it
--                    closes a done item: the lease ends, claimed_by and lease_until become null, and closed_by names the runner's
--                    agent account. So the function refuses each later report of the runner for the item (agent:lease_lost),
--                    except a report under a GOD act that set agent:lease_lost aside for the item. No claim takes the item again,
--                    because a claim takes queued items only. As before, no function makes a stopped item queued again, except
--                    through such a report under a GOD act. Otherwise a person makes a new work item. The function checks the
--                    write refusals and the rule of the claim as before. The signature and the grants do not change.
-- runner_json        also gives write_refusals: each write refusal that holds now (runner_write_refusals), in its order. The
--                    runner reads it at a cap: it raises no spending request while the shared budget is reached too
--                    (budget_reached_no_request; revision v0.31 R3). write_refusal stays, the first of them, for each reader that
--                    reads it. The signature does not change.
-- Privileges: as before. report_work_item is granted to service_role only; runner_json to no role.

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
    raise exception 'ERR_CONFLICT: [agent:lease_lost] This is refused because the runner no longer holds the work item: its lease ended, it was stopped or it is done. The runner claims work again.' using errcode = 'P0001';
  end if;
  -- the runner holds the item it reports, also when a GOD act set agent:lease_lost aside. done and stopped end the lease: the
  -- runner loses the item, and no later report of the runner is taken for it (agent:lease_lost)
  update work_items set state = p_state, progress = coalesce(p_progress, progress), updated_at = now(),
         claimed_by = case when p_state in ('done', 'stopped') then null else r.id end,
         lease_until = case when p_state in ('done', 'stopped') then null else now() + interval '15 minutes' end,
         closed_by = case when p_state in ('done', 'stopped') then p_actor end
   where id = p_work_item returning * into w;
  update runners set last_seen_at = now() where id = r.id;
  return log_and_return(p_request_id, 'report_work_item', p_actor, jsonb_build_object('status', w.state, 'work_item', work_item_json(w)));
end $$;
revoke execute on function report_work_item(uuid, text, text, uuid, uuid) from public, anon, authenticated;
grant execute on function report_work_item(uuid, text, text, uuid, uuid) to service_role;

-- a runner, as the runner screens and the runner read it: also each write refusal that holds now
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
    'write_refusals', to_jsonb(runner_write_refusals(r)), 'spending', runner_spending(r),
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
