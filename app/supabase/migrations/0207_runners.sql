-- CyberOS SDD - schema v0, part 207: the runner contract, its work items, its spending and its caps (T-RUN01-01).
-- Sources: spec SPEC v0.23 §31 REQ-RUN-01 to REQ-RUN-08, AC-RUN-01, AC-91; REQ-CH-06 (a runner's caps and the clear of its stop
-- switch are session-only); REQ-AI-01 and REQ-AI-07 (the catalog and the shared budget); ADR-019 points 4 and 6; plan §29 and §6
-- rows RUN-01 (the API part), 91 (the runner's part) and CH-01 (the runner's session-only acts); DEC-248.
-- The number is provisional. The merge takes the next free number (tasks §37).
-- Security-sensitive (access rules and spending): review it at high effort.
--
-- runners            one row for each runner, one runner for each agent account (runners.agent_account is unique, so the API
--                    finds the runner from the caller's credential). S makes and changes it with set_runner: its name, its AI
--                    profile (an entry of S's catalog) and its daily and monthly caps in USD. S confirms, at each call that
--                    names a profile, that the provider's own spending limit on the runner's key is no higher than the daily
--                    cap (REQ-RUN-04). stop_set_at and stop_set_by hold the stop switch. last_seen_at is the last claim or
--                    heartbeat.
-- work_items         one row for each piece of work that S or a project's approver makes for an agent account (REQ-RUN-07):
--                    the project, the repository, its base branch, the approved task it serves and the instructions. A work
--                    item is heavy unless its maker marks it light. claimed_by is the runner that holds it, lease_until the
--                    end of its lease.
-- runner_spend       one row for each spending report of a runner, in USD. Append-only.
-- runner_spend_refused
--                    one row for each spending report that report_runner_spend refuses (security review of T-RUN01-01,
--                    budget integrity). The causes are: the stop switch is set, a cap is not set, the report is above the
--                    daily cap, or a cap is reached. The table is append-only. Each reader of the runner sees them.
-- runner_allowances  one row for each granted spending request that names a runner (ADR-019 point 4). The grant of the
--                    request writes it, by the trigger on request_grants. Append-only.
-- runner_write_refusals
--                    the write refusals of a runner that hold now (ADR-019 point 4), in this order: agent:runner_stopped,
--                    agent:runner_cap_reached, agent:runner_budget_reached. runner_write_refusal is the first of them, null
--                    when none holds. may_runner_write is true when it is null. runner_write_check gives both to the API
--                    reader before each write of a runner's agent account, except the two writes of ADR-019 point 4 (the
--                    spending report, and a spending request for the own runner at a cap or the shared budget).
--                    heartbeat_runner and report_work_item check each write refusal.
-- runner_refusals    the claim refusals of a runner that hold now (DEC-248 clause 2), in the order of agents.ts
--                    RUNNER_REFUSALS: agent:runner_stopped, agent:runner_caps_unset, agent:runner_profile_not_enabled,
--                    agent:runner_cap_reached, agent:runner_budget_reached. runner_refusal is the first of them, null when
--                    none holds. claim_work_item checks each claim refusal. The views show runner_refusal.
--                    A GOD act sets aside only the codes it names. So each guard asks god_set_aside for each refusal that
--                    holds, and the first refusal that the act does not name refuses the call.
-- runner_state       the one derived state of a runner (REQ-RUN-05; agents.ts RUNNER_STATES): stopped when the stop switch
--                    is set; paused_at_cap when runner_refusal gives another code; not_heard_from when the runner was not
--                    heard from for 15 minutes (agents.ts RUNNER_SILENT_MINUTES); else working.
-- work_item_state    the one derived state of a work item (agents.ts WORK_ITEM_STATES): a claimed, working or
--                    waiting_on_request item whose lease ended reads queued again. Else the stored state.
-- the caps           The day and the month are those of UTC. A cap is reached when the runner's spending of the day (of the
--                    month) is at or above the cap plus the allowances for that day (that month). The shared budget is
--                    reached when the period's reservations of the AI jobs plus all runners' spending of the period are at
--                    or above org_policy.cap_usd (REQ-RUN-04). reserve_allowance and allowance_status count the runners'
--                    spending of the period too.
-- set_runner         S only, session only (REQ-CH-06, ADR-017 point 4): p_channel last, approval_needs_session for any other
--                    channel. It makes the agent account's runner, or changes it.
-- set_runner_stop    S, or the approver of a project where the runner's agent account is a current member, sets the stop
--                    switch. Any channel: the stop does not widen authority.
-- clear_runner_stop  S only, session only (REQ-CH-06).
-- create_work_item   S, or the project's current approver. The agent account must be a current member of the project.
-- stop_work_item     S, or the project's current approver, stops a work item that is not done. The runner then loses it.
-- claim_work_item    the runner's agent account takes the oldest queued work item made for it, on a project where it is a
--                    current member, under a 15-minute lease. It takes a heavy item only while it holds no heavy item. Each
--                    claim refusal that holds refuses the claim. A GOD act sets aside only the refusals it names. With nothing
--                    to take, the claim answers status none.
-- heartbeat_runner   the runner reports that it lives. It renews the lease of each work item it holds in a project where its
--                    agent account is still a current member.
-- report_work_item   the runner reports the work item's progress and its state: working, waiting_on_request or done.
-- report_runner_spend
--                    the runner reports what it spent, before and after each model call (REQ-RUN-04). No runner refusal
--                    refuses the call, in any state of the runner (ADR-019 point 4, revision v0.30). A lost report would
--                    let the runner spend past its caps. A
--                    report counts against the caps and the shared budget only when four conditions hold. The stop switch
--                    is not set. Both caps are set. The amount is at most the daily cap. No cap is reached yet. Else the
--                    function records the report in runner_spend_refused and answers agent:runner_spend_refused. So no
--                    credential uses up the shared budget of the others (security review of T-RUN01-01). The report that reaches a
--                    cap still counts. So the counted spending of a UTC day is less than twice the daily cap, plus the
--                    day's allowance. The counted spending of a UTC month is less than the monthly cap plus the daily cap,
--                    plus the month's allowance. Spec REQ-RUN-04 states this bound (revision v0.30, R4).
-- runners_view, work_items_view
--                    S reads each runner and work item. A project's approver reads the work items of the project and the
--                    runners of the agent accounts that are current members of the project. An agent account reads its own
--                    runner and its own work items. Anyone else reads nothing.
-- the spending request
--                    A spending request may name a runner: {amount_usd, runner, day} or {amount_usd, runner, month}. The
--                    amount is from 0.0001 to 100000 USD with at most 4 decimals, the day is YYYY-MM-DD and the month is YYYY-MM, in UTC. A
--                    trigger on approval_requests refuses another shape of a subject that names a runner. A trigger on
--                    request_grants writes the allowance when S grants the request.
-- GOD               god_operations() declares the runner's acts (god.ts GOD_OPERATIONS; AC-89; REQ-AGT-03). Each guard
--                    that raises a rule code asks god_set_aside first, with the subject of its operation. So a GOD act that
--                    names agent:runner_stopped or agent:runner_cap_reached sets the refusal aside (ADR-019). The reads are
--                    declared outside (GOD_OUTSIDE_OPERATIONS.read). god_rule_texts() adds the new agent: codes.
--                    god_kind_names() names the five tables.
-- Privileges: no new function has EXECUTE for PUBLIC, anon or authenticated. The route functions have EXECUTE for service_role.
-- No client role and not the service role holds a privilege on the five tables: only the functions of this file write them.

create table runners (
  id uuid primary key default gen_random_uuid(),
  agent_account uuid not null unique references service_identities(user_id),
  name text not null check (length(btrim(name)) between 1 and 200),
  profile_id uuid references profiles(id),
  daily_cap_usd numeric(12,4) check (daily_cap_usd > 0 and daily_cap_usd <> 'NaN'::numeric),
  monthly_cap_usd numeric(12,4) check (monthly_cap_usd > 0 and monthly_cap_usd <> 'NaN'::numeric),
  profile_limit_confirmed_at timestamptz,
  profile_limit_confirmed_by uuid references users(id),
  stop_set_at timestamptz,
  stop_set_by uuid references users(id),
  last_seen_at timestamptz,
  created_by uuid not null references users(id),
  created_at timestamptz not null default now(),
  constraint runners_stop check ((stop_set_at is null) = (stop_set_by is null)),
  constraint runners_profile_confirmed check ((profile_id is null) = (profile_limit_confirmed_at is null)
                                              and (profile_limit_confirmed_at is null) = (profile_limit_confirmed_by is null))
);
alter table runners enable row level security;
revoke all on runners from public, anon, authenticated, service_role;

create table work_items (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id),
  agent_account uuid not null references service_identities(user_id),
  repository text not null check (length(btrim(repository)) between 1 and 200),
  base_branch text not null check (length(btrim(base_branch)) between 1 and 200),
  task_ref text not null check (length(btrim(task_ref)) between 1 and 200),
  instructions text not null check (length(btrim(instructions)) between 1 and 16000),
  light boolean not null default false,
  state text not null default 'queued' check (state in ('queued', 'claimed', 'working', 'waiting_on_request', 'done', 'stopped')),
  claimed_by uuid references runners(id),
  lease_until timestamptz,
  progress text check (progress is null or length(progress) <= 4000),
  created_by uuid not null references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_by uuid references users(id),
  -- a held item has its runner and its lease; a queued or closed item has neither
  constraint work_items_held check ((state in ('claimed', 'working', 'waiting_on_request')) = (claimed_by is not null and lease_until is not null))
);
create index work_items_queue on work_items (agent_account, created_at) where state in ('queued', 'claimed', 'working', 'waiting_on_request');
create index work_items_project on work_items (project_id, created_at desc);
alter table work_items enable row level security;
revoke all on work_items from public, anon, authenticated, service_role;

create table runner_spend (
  id uuid primary key default gen_random_uuid(),
  runner_id uuid not null references runners(id),
  at timestamptz not null default now(),
  usd numeric(12,4) not null check (usd >= 0 and usd <= 100000 and usd <> 'NaN'::numeric),
  work_item_id uuid references work_items(id)
);
create index runner_spend_runner_at on runner_spend (runner_id, at);
create index runner_spend_at on runner_spend (at);
alter table runner_spend enable row level security;
revoke all on runner_spend from public, anon, authenticated, service_role;
create trigger runner_spend_immutable before update or delete on runner_spend for each row execute function forbid_change();
create trigger runner_spend_no_truncate before truncate on runner_spend for each statement execute function forbid_truncate();

create table runner_spend_refused (
  id uuid primary key default gen_random_uuid(),
  runner_id uuid not null references runners(id),
  at timestamptz not null default now(),
  usd numeric(12,4) not null check (usd >= 0 and usd <= 100000 and usd <> 'NaN'::numeric),
  work_item_id uuid references work_items(id),
  cause text not null check (cause in ('stopped', 'caps_unset', 'above_daily_cap', 'cap_reached'))
);
create index runner_spend_refused_runner_at on runner_spend_refused (runner_id, at);
alter table runner_spend_refused enable row level security;
revoke all on runner_spend_refused from public, anon, authenticated, service_role;
create trigger runner_spend_refused_immutable before update or delete on runner_spend_refused for each row execute function forbid_change();
create trigger runner_spend_refused_no_truncate before truncate on runner_spend_refused for each statement execute function forbid_truncate();

create table runner_allowances (
  runner_id uuid not null references runners(id),
  -- the key: one allowance for each granted request (T-GOD03-04: each table has a primary key, so a GOD act names its row)
  request_id uuid primary key references approval_requests(id),
  usd numeric(12,4) not null check (usd > 0 and usd <> 'NaN'::numeric),
  applies_to_day date,
  applies_to_month text check (applies_to_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  at timestamptz not null default now(),
  constraint runner_allowances_one_period check ((applies_to_day is null) <> (applies_to_month is null))
);
create index runner_allowances_runner on runner_allowances (runner_id);
alter table runner_allowances enable row level security;
revoke all on runner_allowances from public, anon, authenticated, service_role;
create trigger runner_allowances_immutable before update or delete on runner_allowances for each row execute function forbid_change();
create trigger runner_allowances_no_truncate before truncate on runner_allowances for each statement execute function forbid_truncate();

-- ---------------------------------------------------------------------------------------------------------------------------------
-- spending and the derived refusal and states (DEC-248 clause 2)

-- all runners' spending in a period of the shared budget (current_period(): the UTC month, YYYY-MM). A range on `at` lets the
-- index runner_spend_at serve the sum.
create function runner_spend_in_period(p_period text) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(usd), 0) from runner_spend
   where at >= (p_period || '-01')::timestamp at time zone 'utc'
     and at < ((p_period || '-01')::timestamp + interval '1 month') at time zone 'utc'
$$;
revoke execute on function runner_spend_in_period(text) from public, anon, authenticated, service_role;

-- the runner's spending of the UTC day and of the UTC month, and its room: the cap plus the allowances for that day or month.
-- Ranges on `at` let the index runner_spend_runner_at serve the sums.
create function runner_spending(r runners) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'day', (now() at time zone 'utc')::date, 'month', to_char(now() at time zone 'utc', 'YYYY-MM'),
    'day_usd', coalesce((select sum(s.usd) from runner_spend s where s.runner_id = r.id
                           and s.at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'
                           and s.at < (date_trunc('day', now() at time zone 'utc') + interval '1 day') at time zone 'utc'), 0),
    'month_usd', coalesce((select sum(s.usd) from runner_spend s where s.runner_id = r.id
                             and s.at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc'
                             and s.at < (date_trunc('month', now() at time zone 'utc') + interval '1 month') at time zone 'utc'), 0),
    'day_allowance_usd', coalesce((select sum(a.usd) from runner_allowances a where a.runner_id = r.id
                                     and a.applies_to_day = (now() at time zone 'utc')::date), 0),
    'month_allowance_usd', coalesce((select sum(a.usd) from runner_allowances a where a.runner_id = r.id
                                       and a.applies_to_month = to_char(now() at time zone 'utc', 'YYYY-MM')), 0),
    'daily_cap_usd', r.daily_cap_usd, 'monthly_cap_usd', r.monthly_cap_usd)
$$;
revoke execute on function runner_spending(runners) from public, anon, authenticated, service_role;

-- whether the organization's shared AI budget of the period is reached (REQ-RUN-04): the AI jobs' reservations and settlements
-- plus all runners' spending, against org_policy.cap_usd
create function shared_ai_budget_reached() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select sum(amount_usd) from allowance_reservations where period = current_period() and status in ('reserved', 'settled')), 0)
         + runner_spend_in_period(current_period())
         >= coalesce((select cap_usd from org_policy where id = 1), 0)
$$;
revoke execute on function shared_ai_budget_reached() from public, anon, authenticated, service_role;

-- the claim refusals of a runner that hold now (REQ-RUN-03, REQ-RUN-04, REQ-RUN-07), in the order of agents.ts RUNNER_REFUSALS.
-- An empty array when the runner may claim. A cap that is not set is never reached.
create function runner_refusals(r runners) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare s jsonb; v text[] := '{}';
begin
  if r.stop_set_at is not null then v := v || 'agent:runner_stopped'::text; end if;
  if r.daily_cap_usd is null or r.monthly_cap_usd is null then v := v || 'agent:runner_caps_unset'::text; end if;
  if r.profile_id is null or not coalesce((select p.enabled from profiles p where p.id = r.profile_id), false) then
    v := v || 'agent:runner_profile_not_enabled'::text;
  end if;
  s := runner_spending(r);
  if coalesce((s->>'day_usd')::numeric >= r.daily_cap_usd + (s->>'day_allowance_usd')::numeric, false)
     or coalesce((s->>'month_usd')::numeric >= r.monthly_cap_usd + (s->>'month_allowance_usd')::numeric, false) then
    v := v || 'agent:runner_cap_reached'::text;
  end if;
  if shared_ai_budget_reached() then v := v || 'agent:runner_budget_reached'::text; end if;
  return v;
end $$;
revoke execute on function runner_refusals(runners) from public, anon, authenticated, service_role;

-- the write refusals of a runner that hold now (ADR-019 point 4): the stop switch, a cap reached, the shared budget reached. They
-- are the claim refusals less a cap not set and a profile not enabled, which refuse a claim only.
create function runner_write_refusals(r runners) returns text[]
language sql stable security definer set search_path = public as $$
  select array_remove(array_remove(runner_refusals(r), 'agent:runner_caps_unset'), 'agent:runner_profile_not_enabled')
$$;
revoke execute on function runner_write_refusals(runners) from public, anon, authenticated, service_role;

-- the first claim refusal, null when the runner may claim (the views and runner_state show it)
create function runner_refusal(r runners) returns text
language sql stable security definer set search_path = public as $$
  select (runner_refusals(r))[1]
$$;
revoke execute on function runner_refusal(runners) from public, anon, authenticated, service_role;

-- the first write refusal, null when the runner may write
create function runner_write_refusal(r runners) returns text
language sql stable security definer set search_path = public as $$
  select (runner_write_refusals(r))[1]
$$;
revoke execute on function runner_write_refusal(runners) from public, anon, authenticated, service_role;

-- whether the runner may write (ADR-019 point 4; AC-91): runner_write_refusal is null. runner_write_check gives it to the API.
create function may_runner_write(p_runner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from runners r where r.id = p_runner and runner_write_refusal(r) is null)
$$;
revoke execute on function may_runner_write(uuid) from public, anon, authenticated, service_role;

-- the runner's state as CyberOS shows it (REQ-RUN-05)
create function runner_state(r runners) returns text
language sql stable security definer set search_path = public as $$
  select case when r.stop_set_at is not null then 'stopped'
              when runner_refusal(r) is not null then 'paused_at_cap'
              when r.last_seen_at is null or r.last_seen_at < now() - interval '15 minutes' then 'not_heard_from'
              else 'working' end
$$;
revoke execute on function runner_state(runners) from public, anon, authenticated, service_role;

-- the work item's state (REQ-RUN-07): a held item whose lease ended reads queued again
create function work_item_state(w work_items) returns text
language sql stable security definer set search_path = public as $$
  select case when w.state in ('claimed', 'working', 'waiting_on_request') and w.lease_until <= now() then 'queued' else w.state end
$$;
revoke execute on function work_item_state(work_items) from public, anon, authenticated, service_role;

-- the sentence of each refusal of this file, as agents.ts AGENT_CODES declares it (tests/api/runners.test.ts compares them)
create function runner_refusal_sentence(p_code text) returns text
language sql immutable set search_path = public as $$
  select case p_code
    when 'agent:runner_stopped' then 'This is refused because the runner''s stop switch is set. The organization owner clears it.'
    when 'agent:runner_cap_reached' then 'This is refused because the runner reached its daily or monthly spending cap. The organization owner grants more by a spending request.'
    when 'agent:runner_caps_unset' then 'This is refused because the runner''s daily or monthly spending cap is not set. The organization owner sets both caps.'
    when 'agent:runner_profile_not_enabled' then 'This is refused because the runner''s AI profile is not an enabled profile of the organization owner''s catalog. The organization owner enables it and names it for the runner.'
    when 'agent:runner_budget_reached' then 'This is refused because the organization''s shared AI budget for this month is reached. The organization owner raises the budget, or the runner waits for the next month.'
  end
$$;
revoke execute on function runner_refusal_sentence(text) from public, anon, authenticated, service_role;

create function work_item_json(w work_items) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', w.id, 'project_id', w.project_id, 'agent_account', w.agent_account,
    'agent_account_name', (select s.name from service_identities s where s.user_id = w.agent_account),
    'repository', w.repository, 'base_branch', w.base_branch, 'task_ref', w.task_ref, 'instructions', w.instructions,
    'light', w.light, 'state', work_item_state(w), 'claimed_by', case when work_item_state(w) in ('claimed', 'working', 'waiting_on_request') then w.claimed_by end,
    'lease_until', case when work_item_state(w) in ('claimed', 'working', 'waiting_on_request') then w.lease_until end,
    'progress', w.progress, 'created_by', w.created_by, 'created_at', w.created_at, 'updated_at', w.updated_at, 'closed_by', w.closed_by)
$$;
revoke execute on function work_item_json(work_items) from public, anon, authenticated, service_role;

-- who manages a runner (REQ-RUN-07): S, or the approver of a project where the runner's agent account is a current member
create function runner_manager(r runners, p_actor uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_actor is not null and is_admitted(p_actor) and (is_org_admin(p_actor) or exists (
    select 1 from memberships m where m.user_id = r.agent_account and m.effective_to is null
       and is_current_member(m.project_id, r.agent_account) and is_current_approver(m.project_id, p_actor)))
$$;
revoke execute on function runner_manager(runners, uuid) from public, anon, authenticated, service_role;

-- who reads a runner: a manager of it, or its own agent account
create function runner_reader(r runners, p_actor uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_actor is not null and (runner_manager(r, p_actor) or (r.agent_account = p_actor and agent_account_current(p_actor)))
$$;
revoke execute on function runner_reader(runners, uuid) from public, anon, authenticated, service_role;

-- who reads a work item: S, the project's current approver, or its own agent account while it is a current member of the project
create function work_item_reader(w work_items, p_actor uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_actor is not null and ((is_admitted(p_actor) and (is_org_admin(p_actor) or is_current_approver(w.project_id, p_actor)))
                                  or (w.agent_account = p_actor and agent_account_current(p_actor) and is_current_member(w.project_id, p_actor)))
$$;
revoke execute on function work_item_reader(work_items, uuid) from public, anon, authenticated, service_role;

-- a runner, as the runner screens read it. current_work lists only the work items that p_actor reads (work_item_reader).
create function runner_json(r runners, p_actor uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', r.id, 'agent_account', r.agent_account,
    'agent_account_name', (select s.name from service_identities s where s.user_id = r.agent_account),
    'name', r.name, 'profile_id', r.profile_id, 'profile_name', (select p.name from profiles p where p.id = r.profile_id),
    'profile_enabled', coalesce((select p.enabled from profiles p where p.id = r.profile_id), false),
    'daily_cap_usd', r.daily_cap_usd, 'monthly_cap_usd', r.monthly_cap_usd,
    'profile_limit_confirmed_at', r.profile_limit_confirmed_at,
    'stop_set_at', r.stop_set_at, 'stop_set_by', r.stop_set_by, 'last_seen_at', r.last_seen_at,
    'state', runner_state(r), 'refusal', runner_refusal(r), 'write_refusal', runner_write_refusal(r), 'spending', runner_spending(r),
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

-- ---------------------------------------------------------------------------------------------------------------------------------
-- S's acts on a runner

-- S makes the agent account's runner, or changes it: its name, its profile and its caps. Session only (REQ-CH-06).
create function set_runner(p_agent_account uuid, p_name text, p_profile uuid, p_daily_cap_usd numeric, p_monthly_cap_usd numeric,
  p_provider_limit_confirmed boolean, p_actor uuid, p_request_id uuid, p_channel text default 'session') returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; r runners; v_new boolean := false;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_runner', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_org_admin(p_actor) or not is_admitted(p_actor) then
    if not god_set_aside('core:not_owner', 'users', p_agent_account) then
      raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this: only the organization owner sets a runner and its caps.' using errcode = 'P0001';
    end if;
  end if;
  if not exists (select 1 from service_identities s where s.user_id = p_agent_account and s.purpose = 'agent') then
    raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such agent account' using errcode = 'P0002';
  end if;
  if exists (select 1 from service_identities s where s.user_id = p_agent_account and s.retired_at is not null)
     and not god_set_aside('core:identity_retired', 'users', p_agent_account) then
    raise exception 'ERR_UNPROCESSABLE: [core:identity_retired] This is refused because this agent or service identity is retired, and a retired identity is never used again. Register a new identity instead.' using errcode = 'P0001';
  end if;
  if coalesce(length(btrim(p_name)), 0) not between 1 and 200
     or p_daily_cap_usd is null or p_daily_cap_usd <= 0 or p_daily_cap_usd = 'NaN'::numeric or p_daily_cap_usd >= 100000000
     or p_monthly_cap_usd is null or p_monthly_cap_usd <= 0 or p_monthly_cap_usd = 'NaN'::numeric or p_monthly_cap_usd >= 100000000
     or p_daily_cap_usd > p_monthly_cap_usd then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a runner has a name (1 to 200 characters) and a daily and a monthly cap in USD above zero and below 100000000, the daily cap no higher than the monthly cap' using errcode = 'P0001';
  end if;
  if p_profile is not null and not exists (select 1 from profiles p where p.id = p_profile) then
    raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such AI profile in the catalog' using errcode = 'P0002';
  end if;
  -- REQ-RUN-04: S names a profile for the runner only after confirming the provider's own limit on its key
  if p_profile is not null and p_provider_limit_confirmed is distinct from true
     and not god_set_aside('agent:runner_limit_not_confirmed', 'users', p_agent_account) then
    raise exception 'ERR_UNPROCESSABLE: [agent:runner_limit_not_confirmed] This is refused because the organization owner names an AI profile for a runner only after confirming that the provider''s own spending limit on the runner''s key is no higher than its daily cap. Confirm it.' using errcode = 'P0001';
  end if;
  select * into r from runners where agent_account = p_agent_account for update;
  if not found then
    insert into runners (agent_account, name, created_by) values (p_agent_account, btrim(p_name), p_actor) returning * into r;
    v_new := true;
  end if;
  update runners set name = btrim(p_name), profile_id = p_profile, daily_cap_usd = p_daily_cap_usd, monthly_cap_usd = p_monthly_cap_usd,
         profile_limit_confirmed_at = case when p_profile is null then null else now() end,
         profile_limit_confirmed_by = case when p_profile is null then null else p_actor end
   where id = r.id returning * into r;
  return log_and_return(p_request_id, 'set_runner', p_actor,
    jsonb_build_object('status', case when v_new then 'created' else 'changed' end, 'runner', runner_json(r, p_actor)));
end $$;
revoke execute on function set_runner(uuid, text, uuid, numeric, numeric, boolean, uuid, uuid, text) from public, anon, authenticated;
grant execute on function set_runner(uuid, text, uuid, numeric, numeric, boolean, uuid, uuid, text) to service_role;

-- S, or the approver of a project where the runner's agent account works, sets the stop switch (REQ-RUN-07)
create function set_runner_stop(p_runner uuid, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; r runners;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_runner_stop', p_actor); if v_resp is not null then return v_resp; end if;
  select * into r from runners where id = p_runner for update;
  if not found then
    raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such runner' using errcode = 'P0002';
  end if;
  if not runner_manager(r, p_actor) and not god_set_aside('agent:not_runner_manager', 'runners', p_runner) then
    -- anyone who does not read the runner gets not found, with the rule's code (DEC-160)
    if not runner_reader(r, p_actor) then
      raise exception 'ERR_NOT_FOUND: [agent:not_runner_manager] This is refused because only the organization owner, or the approver of a project where the runner''s agent account works, does this.' using errcode = 'P0002';
    end if;
    raise exception 'ERR_FORBIDDEN: [agent:not_runner_manager] This is refused because only the organization owner, or the approver of a project where the runner''s agent account works, does this.' using errcode = 'P0001';
  end if;
  if r.stop_set_at is not null then
    return log_and_return(p_request_id, 'set_runner_stop', p_actor, jsonb_build_object('status', 'unchanged', 'runner', runner_json(r, p_actor)));
  end if;
  update runners set stop_set_at = now(), stop_set_by = p_actor where id = p_runner returning * into r;
  return log_and_return(p_request_id, 'set_runner_stop', p_actor, jsonb_build_object('status', 'stopped', 'runner', runner_json(r, p_actor)));
end $$;
revoke execute on function set_runner_stop(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function set_runner_stop(uuid, uuid, uuid) to service_role;

-- S clears the stop switch. Session only (REQ-CH-06).
create function clear_runner_stop(p_runner uuid, p_actor uuid, p_request_id uuid, p_channel text default 'session') returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; r runners;
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'clear_runner_stop', p_actor); if v_resp is not null then return v_resp; end if;
  select * into r from runners where id = p_runner for update;
  if not found then
    raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such runner' using errcode = 'P0002';
  end if;
  if (not is_org_admin(p_actor) or not is_admitted(p_actor)) and not god_set_aside('core:not_owner', 'runners', p_runner) then
    -- anyone who does not read the runner gets not found, with the rule's code (DEC-160)
    if not runner_reader(r, p_actor) then
      raise exception 'ERR_NOT_FOUND: [core:not_owner] Only the organization owner does this: only the organization owner clears a runner''s stop switch.' using errcode = 'P0002';
    end if;
    raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this: only the organization owner clears a runner''s stop switch.' using errcode = 'P0001';
  end if;
  if r.stop_set_at is null then
    return log_and_return(p_request_id, 'clear_runner_stop', p_actor, jsonb_build_object('status', 'unchanged', 'runner', runner_json(r, p_actor)));
  end if;
  update runners set stop_set_at = null, stop_set_by = null where id = p_runner returning * into r;
  return log_and_return(p_request_id, 'clear_runner_stop', p_actor, jsonb_build_object('status', 'cleared', 'runner', runner_json(r, p_actor)));
end $$;
revoke execute on function clear_runner_stop(uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function clear_runner_stop(uuid, uuid, uuid, text) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- work items

-- S or the project's approver makes a work item for an agent account that is a current member of the project (REQ-RUN-07)
create function create_work_item(p_project uuid, p_agent_account uuid, p_repository text, p_base_branch text, p_task_ref text,
  p_instructions text, p_light boolean, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; w work_items; v_found boolean;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'create_work_item', p_actor); if v_resp is not null then return v_resp; end if;
  perform 1 from projects where id = p_project for key share;   -- before the membership checks: remove_member locks it for update
  v_found := found;
  -- a project that does not exist is never set aside
  if not v_found or p_actor is null or (not is_current_member(p_project, p_actor) and not is_org_admin(p_actor)) then
    if not (v_found and god_set_aside('C-06-membership', 'projects', p_project)) then
      raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002';
    end if;
  end if;
  if (not is_admitted(p_actor) or not (is_org_admin(p_actor) or is_current_approver(p_project, p_actor)))
     and not god_set_aside('agent:not_runner_manager', 'projects', p_project) then
    raise exception 'ERR_FORBIDDEN: [agent:not_runner_manager] This is refused because only the organization owner, or the approver of a project where the runner''s agent account works, does this.' using errcode = 'P0001';
  end if;
  if coalesce(length(btrim(p_repository)), 0) not between 1 and 200 or coalesce(length(btrim(p_base_branch)), 0) not between 1 and 200
     or coalesce(length(btrim(p_task_ref)), 0) not between 1 and 200 or coalesce(length(btrim(p_instructions)), 0) not between 1 and 16000
     or p_light is null then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a work item names the repository, its base branch and the approved task (1 to 200 characters each), gives the instructions (1 to 16000 characters) and says whether it is light' using errcode = 'P0001';
  end if;
  if not exists (select 1 from service_identities s where s.user_id = p_agent_account and s.purpose = 'agent')
     or not is_current_member(p_project, p_agent_account) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the agent account is a current agent account and a current member of the project' using errcode = 'P0001';
  end if;
  insert into work_items (project_id, agent_account, repository, base_branch, task_ref, instructions, light, created_by)
  values (p_project, p_agent_account, btrim(p_repository), btrim(p_base_branch), btrim(p_task_ref), btrim(p_instructions), p_light, p_actor)
  returning * into w;
  return log_and_return(p_request_id, 'create_work_item', p_actor, jsonb_build_object('status', 'created', 'work_item', work_item_json(w)));
end $$;
revoke execute on function create_work_item(uuid, uuid, text, text, text, text, boolean, uuid, uuid) from public, anon, authenticated;
grant execute on function create_work_item(uuid, uuid, text, text, text, text, boolean, uuid, uuid) to service_role;

-- S or the project's approver stops a work item that is not done. The runner that holds it loses it.
create function stop_work_item(p_work_item uuid, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; w work_items;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'stop_work_item', p_actor); if v_resp is not null then return v_resp; end if;
  select * into w from work_items where id = p_work_item for update;
  if not found then
    raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such work item' using errcode = 'P0002';
  end if;
  if (not is_admitted(p_actor) or not (is_org_admin(p_actor) or is_current_approver(w.project_id, p_actor)))
     and not god_set_aside('agent:not_runner_manager', 'work_items', p_work_item) then
    -- anyone who does not read the work item gets not found, with the rule's code (DEC-160)
    if not work_item_reader(w, p_actor) then
      raise exception 'ERR_NOT_FOUND: [agent:not_runner_manager] This is refused because only the organization owner, or the approver of a project where the runner''s agent account works, does this.' using errcode = 'P0002';
    end if;
    raise exception 'ERR_FORBIDDEN: [agent:not_runner_manager] This is refused because only the organization owner, or the approver of a project where the runner''s agent account works, does this.' using errcode = 'P0001';
  end if;
  if w.state in ('done', 'stopped') then
    return log_and_return(p_request_id, 'stop_work_item', p_actor, jsonb_build_object('status', 'unchanged', 'work_item', work_item_json(w)));
  end if;
  update work_items set state = 'stopped', claimed_by = null, lease_until = null, closed_by = p_actor, updated_at = now()
   where id = p_work_item returning * into w;
  return log_and_return(p_request_id, 'stop_work_item', p_actor, jsonb_build_object('status', 'stopped', 'work_item', work_item_json(w)));
end $$;
revoke execute on function stop_work_item(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function stop_work_item(uuid, uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the runner's own calls, under its agent account (ADR-019 point 4)

-- the caller's runner, locked for update; refused 404 for an actor with no runner
create function runner_of_actor(p_actor uuid) returns runners
language plpgsql security definer set search_path = public as $$
declare r runners;
begin
  select * into r from runners where agent_account = p_actor for update;
  if not found or p_actor is null or not agent_account_current(p_actor) then
    raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no runner for this agent account' using errcode = 'P0002';
  end if;
  return r;
end $$;
revoke execute on function runner_of_actor(uuid) from public, anon, authenticated, service_role;

-- the refusal of the runner, raised as its code and sentence. Each caller first asks god_set_aside with the code and the subject
-- of its operation (AC-89).
create function runner_refuse(p_code text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_code is null then return; end if;
  if p_code = 'agent:runner_stopped' then
    raise exception 'ERR_FORBIDDEN: [agent:runner_stopped] This is refused because the runner''s stop switch is set. The organization owner clears it.' using errcode = 'P0001';
  elsif p_code = 'agent:runner_caps_unset' then
    raise exception 'ERR_FORBIDDEN: [agent:runner_caps_unset] This is refused because the runner''s daily or monthly spending cap is not set. The organization owner sets both caps.' using errcode = 'P0001';
  elsif p_code = 'agent:runner_profile_not_enabled' then
    raise exception 'ERR_FORBIDDEN: [agent:runner_profile_not_enabled] This is refused because the runner''s AI profile is not an enabled profile of the organization owner''s catalog. The organization owner enables it and names it for the runner.' using errcode = 'P0001';
  elsif p_code = 'agent:runner_cap_reached' then
    raise exception 'ERR_FORBIDDEN: [agent:runner_cap_reached] This is refused because the runner reached its daily or monthly spending cap. The organization owner grants more by a spending request.' using errcode = 'P0001';
  elsif p_code = 'agent:runner_budget_reached' then
    raise exception 'ERR_FORBIDDEN: [agent:runner_budget_reached] This is refused because the organization''s shared AI budget for this month is reached. The organization owner raises the budget, or the runner waits for the next month.' using errcode = 'P0001';
  else
    raise exception 'ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: an unknown runner refusal' using errcode = 'P0001';
  end if;
end $$;
revoke execute on function runner_refuse(text) from public, anon, authenticated, service_role;

-- the API reader's check before each write of an agent account (T-RUN01-01; ADR-019 point 4): {runner, may_write, refusal}.
-- For an actor that has no runner, runner is null and may_write is true. Else may_write is may_runner_write, and refusal is
-- runner_write_refusal's code (null when the runner may write). It writes nothing.
create function runner_write_check(p_actor uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('runner', r.id, 'may_write', may_runner_write(r.id), 'refusal', runner_write_refusal(r))
                     from runners r where r.agent_account = p_actor),
                  jsonb_build_object('runner', null, 'may_write', true, 'refusal', null))
$$;
revoke execute on function runner_write_check(uuid) from public, anon, authenticated;
grant execute on function runner_write_check(uuid) to service_role;

-- the runner claims its next work item (REQ-RUN-07): the oldest queued one made for its agent account, on a project where the
-- account is a current member; a heavy one only while it holds no heavy one. status none when there is nothing to take.
create function claim_work_item(p_actor uuid, p_request_id uuid) returns jsonb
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
  update work_items set state = 'claimed', claimed_by = r.id, lease_until = now() + interval '15 minutes', updated_at = now()
   where id = w.id returning * into w;
  return log_and_return(p_request_id, 'claim_work_item', p_actor,
    jsonb_build_object('status', 'claimed', 'work_item', work_item_json(w), 'runner', runner_json(r, p_actor)));
end $$;
revoke execute on function claim_work_item(uuid, uuid) from public, anon, authenticated;
grant execute on function claim_work_item(uuid, uuid) to service_role;

-- the runner lives (every minute; REQ-RUN-07). It sets last_seen_at. It gives a new 15-minute lease to each work item it still
-- holds in a project where its account is a current member.
create function heartbeat_runner(p_actor uuid, p_request_id uuid) returns jsonb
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
  update work_items x set lease_until = now() + interval '15 minutes', updated_at = now()
   where x.claimed_by = r.id and work_item_state(x) in ('claimed', 'working', 'waiting_on_request') and is_current_member(x.project_id, p_actor);
  return log_and_return(p_request_id, 'heartbeat_runner', p_actor, jsonb_build_object('status', 'renewed', 'runner', runner_json(r, p_actor)));
end $$;
revoke execute on function heartbeat_runner(uuid, uuid) from public, anon, authenticated;
grant execute on function heartbeat_runner(uuid, uuid) to service_role;

-- the runner reports a work item it holds: its progress and its state (working, waiting_on_request or done)
create function report_work_item(p_work_item uuid, p_state text, p_progress text, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; r runners; w work_items; v_code text;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'report_work_item', p_actor); if v_resp is not null then return v_resp; end if;
  r := runner_of_actor(p_actor);
  if p_state is null or p_state not in ('working', 'waiting_on_request', 'done') or (p_progress is not null and length(p_progress) > 4000) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the state is working, waiting_on_request or done, and the progress is at most 4000 characters' using errcode = 'P0001';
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
  -- the runner holds the item it reports, also when a GOD act set agent:lease_lost aside
  update work_items set state = p_state, progress = coalesce(p_progress, progress), updated_at = now(),
         claimed_by = case when p_state = 'done' then null else r.id end,
         lease_until = case when p_state = 'done' then null else now() + interval '15 minutes' end,
         closed_by = case when p_state = 'done' then p_actor end
   where id = p_work_item returning * into w;
  update runners set last_seen_at = now() where id = r.id;
  return log_and_return(p_request_id, 'report_work_item', p_actor, jsonb_build_object('status', w.state, 'work_item', work_item_json(w)));
end $$;
revoke execute on function report_work_item(uuid, text, text, uuid, uuid) from public, anon, authenticated;
grant execute on function report_work_item(uuid, text, text, uuid, uuid) to service_role;

-- the runner reports what it spent (REQ-RUN-04), before and after each model call. No runner refusal refuses the call. The
-- answer gives may_write and the write refusal. runner_write_refusal decides both, as for the reader's check. So the runner
-- stops before its next call. Some reports do not count: a report while the stop switch is set or a cap is not set, a report
-- above the daily cap, and a report after a cap is reached. The function records each of them
-- in runner_spend_refused and answers status refused. So no credential uses up the shared budget of the others (security
-- review of T-RUN01-01). The header gives the bound that follows.
create function report_runner_spend(p_usd numeric, p_work_item uuid, p_actor uuid, p_request_id uuid) returns jsonb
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
  s := runner_spending(r);
  v_cause := case
    when r.stop_set_at is not null then 'stopped'
    when r.daily_cap_usd is null or r.monthly_cap_usd is null then 'caps_unset'
    when p_usd > r.daily_cap_usd then 'above_daily_cap'
    when (s->>'day_usd')::numeric >= r.daily_cap_usd + (s->>'day_allowance_usd')::numeric
      or (s->>'month_usd')::numeric >= r.monthly_cap_usd + (s->>'month_allowance_usd')::numeric then 'cap_reached' end;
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

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the reads

create function runners_view(p_actor uuid) returns jsonb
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
    'silent_minutes', 15, 'lease_minutes', 15)
$$;
revoke execute on function runners_view(uuid) from public, anon, authenticated;
grant execute on function runners_view(uuid) to service_role;

create function work_items_view(p_actor uuid, p_project uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('work_items', coalesce((select jsonb_agg(work_item_json(w) order by w.created_at desc, w.id)
    from (select w.* from work_items w where (p_project is null or w.project_id = p_project) and work_item_reader(w, p_actor)
           order by w.created_at desc, w.id limit 200) w), '[]'::jsonb))
$$;
revoke execute on function work_items_view(uuid, uuid) from public, anon, authenticated;
grant execute on function work_items_view(uuid, uuid) to service_role;

create function work_item_view(p_work_item uuid, p_actor uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select work_item_json(w) from work_items w where w.id = p_work_item and work_item_reader(w, p_actor)
$$;
revoke execute on function work_item_view(uuid, uuid) from public, anon, authenticated;
grant execute on function work_item_view(uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the spending request that names a runner (ADR-019 point 4)

-- the shape of a spending subject that names a runner, refused before the request is stored
create function approval_requests_runner_spending_shape() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_day date; v_amount numeric;
begin
  if new.kind = 'spending' and new.subject ? 'runner' then
    -- the amount is a number of USD from 0.0001 to 100000, with at most 4 decimals, as runner_allowances.usd holds it
    if jsonb_typeof(new.subject->'amount_usd') = 'number' then v_amount := (new.subject->>'amount_usd')::numeric; end if;
    -- a day that is not in the calendar (2026-02-30) is refused as a wrong shape, not as a database error
    if new.subject ? 'day' and jsonb_typeof(new.subject->'day') = 'string'
       and new.subject->>'day' ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' then
      begin v_day := (new.subject->>'day')::date; exception when others then v_day := null; end;
    end if;
    if new.subject - array['amount_usd', 'runner', 'day', 'month'] <> '{}'::jsonb
       or v_amount is null or v_amount < 0.0001 or v_amount > 100000 or scale(v_amount) > 4
       or try_uuid(new.subject->>'runner') is null or not exists (select 1 from runners r where r.id = try_uuid(new.subject->>'runner'))
       or (new.subject ? 'day') = (new.subject ? 'month')
       or (new.subject ? 'day' and (v_day is null or to_char(v_day, 'YYYY-MM-DD') <> new.subject->>'day'))
       or (new.subject ? 'month' and (jsonb_typeof(new.subject->'month') is distinct from 'string'
                                       or coalesce(new.subject->>'month', '') !~ '^[0-9]{4}-(0[1-9]|1[0-2])$')) then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a spending subject that names a runner is {amount_usd, runner, day} or {amount_usd, runner, month}, amount_usd from 0.0001 to 100000 with at most 4 decimals, day as YYYY-MM-DD and month as YYYY-MM in UTC' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
revoke execute on function approval_requests_runner_spending_shape() from public, anon, authenticated, service_role;
create trigger approval_requests_runner_spending before insert on approval_requests for each row
  execute function approval_requests_runner_spending_shape();

-- the grant of a spending request that names a runner writes its allowance, in the grant's transaction (ADR-019 point 4)
create function request_grants_runner_allowance() returns trigger
language plpgsql security definer set search_path = public as $$
declare q approval_requests;
begin
  if new.decision <> 'granted' or new.corrects is not null then return null; end if;
  select * into q from approval_requests where id = new.request_id;
  if q.kind = 'spending' and q.subject ? 'runner' then
    insert into runner_allowances (runner_id, request_id, usd, applies_to_day, applies_to_month)
    values ((q.subject->>'runner')::uuid, q.id, (q.subject->>'amount_usd')::numeric,
            case when q.subject ? 'day' then (q.subject->>'day')::date end, q.subject->>'month');
  end if;
  return null;
end $$;
revoke execute on function request_grants_runner_allowance() from public, anon, authenticated, service_role;
create trigger request_grants_runner_allowance after insert on request_grants for each row
  execute function request_grants_runner_allowance();

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the shared budget counts the runners' spending (REQ-RUN-04)

create or replace function allowance_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'cap_usd', (select cap_usd from org_policy where id = 1),
    'reset_period', (select reset_period from org_policy where id = 1),
    'period', current_period(),
    'reserved_usd', coalesce((select sum(amount_usd) from allowance_reservations where period = current_period() and status = 'reserved'), 0),
    'settled_usd',  coalesce((select sum(amount_usd) from allowance_reservations where period = current_period() and status = 'settled'), 0),
    'runner_usd', runner_spend_in_period(current_period()));
$$;

do $patch$
declare v_def text;
  v_old constant text := $a$from allowance_reservations where period = current_period() and status in ('reserved', 'settled');$a$;
  v_new constant text := $a$from allowance_reservations where period = current_period() and status in ('reserved', 'settled');
  v_used := v_used + runner_spend_in_period(current_period());   -- the runners' spending counts against the shared budget (REQ-RUN-04)$a$;
  v_old2 constant text := $a$('agent:runner_cap_reached', 'This is refused because the runner reached its daily or monthly spending cap. The organization owner grants more by a spending request.', 'What the act lets through stays recorded; this act does not undo it.'),$a$;
  v_new2 constant text := $a$('agent:runner_cap_reached', 'This is refused because the runner reached its daily or monthly spending cap. The organization owner grants more by a spending request.', 'What the act lets through stays recorded; this act does not undo it.'),
     -- T-RUN01-01: the runner's other refusals (agents.ts AGENT_CODES)
     ('agent:runner_caps_unset', 'This is refused because the runner''s daily or monthly spending cap is not set. The organization owner sets both caps.', 'What the act lets through stays recorded; this act does not undo it.'),
     ('agent:runner_profile_not_enabled', 'This is refused because the runner''s AI profile is not an enabled profile of the organization owner''s catalog. The organization owner enables it and names it for the runner.', 'What the act lets through stays recorded; this act does not undo it.'),
     ('agent:runner_budget_reached', 'This is refused because the organization''s shared AI budget for this month is reached. The organization owner raises the budget, or the runner waits for the next month.', 'What the act lets through stays recorded; this act does not undo it.'),
     ('agent:runner_limit_not_confirmed', 'This is refused because the organization owner names an AI profile for a runner only after confirming that the provider''s own spending limit on the runner''s key is no higher than its daily cap. Confirm it.', 'What the act lets through stays recorded; this act does not undo it.'),
     ('agent:not_runner_manager', 'This is refused because only the organization owner, or the approver of a project where the runner''s agent account works, does this.', 'What the act lets through stays recorded; this act does not undo it.'),
     ('agent:lease_lost', 'This is refused because the runner no longer holds the work item: its lease ended, it was stopped or it is done. The runner claims work again.', 'What the act lets through stays recorded; this act does not undo it.'),
     ('agent:runner_spend_refused', 'This is refused because a spending report counts only up to the runner''s daily cap, and not after a cap is reached or while a cap is not set. The report is recorded as refused, and each reader of the runner sees it.', 'What the act lets through stays recorded; this act does not undo it.'),$a$;
  v_old3 constant text := $a$"request_grants": "grants and declines of approval requests",$a$;
  v_new3 constant text := $a$"request_grants": "grants and declines of approval requests",
    "runners": "runners",
    "work_items": "work items",
    "runner_spend": "spending reports of runners",
    "runner_spend_refused": "refused spending reports of runners",
    "runner_allowances": "spending allowances of runners",$a$;
  v_old4 constant text := $a$'set_entitlement_fetch'])$a$;
  v_old5 constant text := $a$    ('submit_delivery', 'submit_delivery', 'packages', 'p_package', null, 'none',
     'Submits the delivered version below for the package named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.')$a$;
  -- the runner's acts (T-RUN01-01; god.ts GOD_OPERATIONS, tested equal). The runner's own acts name the holder's own record: a GOD
  -- holder runs them only as the runner's agent account.
  v_new5 constant text := $a$    ('submit_delivery', 'submit_delivery', 'packages', 'p_package', null, 'none',
     'Submits the delivered version below for the package named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.'),
    ('set_runner', 'set_runner', 'users', 'p_agent_account', null, 'none',
     'Sets the runner of the agent account named as the subject: its name, its AI profile and its daily and monthly caps below.',
     'It is not undone by this act: the runner is set again, as a new record; this one stays.'),
    ('set_runner_stop', 'set_runner_stop', 'runners', 'p_runner', null, 'none',
     'Sets the stop switch of the runner named as the subject.',
     'It is not undone by this act: the organization owner clears the stop switch, as a new record; this one stays.'),
    ('clear_runner_stop', 'clear_runner_stop', 'runners', 'p_runner', null, 'none',
     'Clears the stop switch of the runner named as the subject.',
     'It is not undone by this act: the stop switch is set again, as a new record; this one stays.'),
    ('create_work_item', 'create_work_item', 'projects', 'p_project', null, 'none',
     'Makes the work item below for the agent account named in the inputs, in the project named as the subject.',
     'It is not undone by this act: the work item is stopped, as a new record; this one stays.'),
    ('stop_work_item', 'stop_work_item', 'work_items', 'p_work_item', null, 'none',
     'Stops the work item named as the subject. The runner that holds it loses it.',
     'It cannot be undone in the application: a stopped work item stays stopped, and a new one is made instead.'),
    ('claim_work_item', 'claim_work_item', 'users', null, null, 'none',
     'Claims the next queued work item for the runner of the agent account named as the subject.',
     'It is not undone by this act: the runner reports the work item, or the work item is stopped, as a new record; this one stays.'),
    ('heartbeat_runner', 'heartbeat_runner', 'users', null, null, 'none',
     'Records that the runner of the agent account named as the subject lives, and renews the lease of each work item it holds.',
     'It is not undone by this act: a lease ends by itself 15 minutes after its last renewal; this record stays.'),
    ('report_work_item', 'report_work_item', 'work_items', 'p_work_item', null, 'none',
     'Reports the state and the progress below for the work item named as the subject.',
     'It is not undone by this act: the runner reports the work item again, as a new record; this one stays.'),
    ('report_runner_spend', 'report_runner_spend', 'users', null, null, 'none',
     'Records the spending below for the runner of the agent account named as the subject.',
     'It cannot be undone in the application: the record it adds is never changed or deleted, and stays.')$a$;
  v_new4 constant text := $a$'set_entitlement_fetch', 'set_runner', 'clear_runner_stop'])$a$;
begin
  v_def := pg_get_functiondef('reserve_allowance(uuid, numeric, uuid, uuid)'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then raise exception '0207: anchor not found exactly once in reserve_allowance'; end if;
  execute replace(v_def, v_old, v_new);
  v_def := pg_get_functiondef('god_rule_texts()'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old2, ''))) / length(v_old2) <> 1 then raise exception '0207: anchor not found exactly once in god_rule_texts'; end if;
  execute replace(v_def, v_old2, v_new2);
  v_def := pg_get_functiondef('god_kind_names()'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old3, ''))) / length(v_old3) <> 1 then raise exception '0207: anchor not found exactly once in god_kind_names'; end if;
  execute replace(v_def, v_old3, v_new3);
  -- set_runner and clear_runner_stop are approvals (channels.ts APPROVAL_FUNCTIONS): propose_god_act's list names them
  v_def := pg_get_functiondef('propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid, text)'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old4, ''))) / length(v_old4) <> 1 then raise exception '0207: anchor not found exactly once in propose_god_act'; end if;
  execute replace(v_def, v_old4, v_new4);
  v_def := pg_get_functiondef('god_operations()'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old5, ''))) / length(v_old5) <> 1 then raise exception '0207: anchor not found exactly once in god_operations'; end if;
  execute replace(v_def, v_old5, v_new5);
end $patch$;
