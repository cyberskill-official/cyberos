-- CyberOS SDD — schema v0, part 5: selected context, neutral inference request capture, profiles, allowance.
-- Source: spec REQ-J02-03, REQ-AI-02 (neutral request), REQ-AI-06 (context = current work + explicitly selected
-- authorized current-project references), REQ-AI-07 (reservations; cap; reset; reason), §13 states; AC-05, AC-07;
-- architecture §2 (context_selections, org_policy, profiles, inference_jobs, allowance_reservations), §7.
-- DEC-021: shared monthly cap USD 0 — any paid request is refused by design; no profile is enabled in this wave.

-- ---------- organization policy (one row) ----------
create table if not exists org_policy (
  id              integer primary key default 1 check (id = 1),
  cap_usd         numeric(12,4) not null default 0,          -- DEC-021
  reset_period    text not null default 'monthly' check (reset_period in ('monthly')),
  updated_at      timestamptz not null default now(),
  updated_by      uuid references users(id)
);
insert into org_policy (id) values (1) on conflict (id) do nothing;

-- ---------- profiles (catalog approved by S; eligibility selected by A) ----------
create table if not exists profiles (
  id            uuid primary key default gen_random_uuid(),
  name          text not null unique,
  runtime       text not null,                               -- lmstudio | ollama | cloud:<provider>
  route_class   text not null check (route_class in ('local', 'cloud')),
  model_id      text not null,
  model_digest  text,
  paid          boolean not null default false,
  est_cost_usd  numeric(12,4) not null default 0,            -- reservation per request for paid profiles
  tier          text,                                        -- assurance tier (DEC-019)
  enabled       boolean not null default false,              -- S enables after evaluation (ADR-005)
  created_at    timestamptz not null default now(),
  created_by    uuid references users(id)
);
create table if not exists project_profiles (
  project_id uuid not null references projects(id),
  profile_id uuid not null references profiles(id),
  selected_at timestamptz not null default now(),
  selected_by uuid not null references users(id),
  primary key (project_id, profile_id)
);

-- ---------- selected context ----------
create table if not exists context_selections (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations(id),
  project_id      uuid not null references projects(id),
  ref_type        text not null check (ref_type in ('draft', 'object')),
  ref_id          text not null,                             -- draft uuid or object sha256
  content_sha256  text not null,                             -- hash of the referenced content at selection time
  removed_at      timestamptz,
  created_at      timestamptz not null default now(),
  created_by      uuid not null references users(id)
);
create index if not exists context_selections_conv_idx on context_selections (conversation_id) where removed_at is null;

-- ---------- inference jobs (captured neutral request; no permission or decision effects) ----------
create table if not exists inference_jobs (
  id              uuid primary key default gen_random_uuid(),
  project_id      uuid not null references projects(id),
  conversation_id uuid not null references conversations(id),
  profile_id      uuid references profiles(id),
  status          text not null check (status in ('refused', 'queued', 'claimed', 'completed', 'expired', 'cancelled')),
  refusal_reason  text,
  request         jsonb not null,                            -- the neutral request as captured (REQ-AI-02)
  request_sha256  text not null,
  lease_until     timestamptz,
  expires_at      timestamptz,
  request_id      uuid not null unique,
  created_at      timestamptz not null default now(),
  created_by      uuid not null references users(id)
);

create table if not exists allowance_reservations (
  id          uuid primary key default gen_random_uuid(),
  job_id      uuid references inference_jobs(id),
  period      text not null,                                 -- YYYY-MM
  amount_usd  numeric(12,4) not null check (amount_usd >= 0),
  status      text not null check (status in ('reserved', 'settled', 'released')),
  request_id  uuid not null unique,
  created_at  timestamptz not null default now(),
  created_by  uuid not null references users(id)
);

alter table org_policy             enable row level security;
alter table profiles               enable row level security;
alter table project_profiles       enable row level security;
alter table context_selections     enable row level security;
alter table inference_jobs         enable row level security;
alter table allowance_reservations enable row level security;
create policy org_policy_read        on org_policy for select using (auth.uid() is not null);
create policy profiles_read          on profiles for select using (auth.uid() is not null);
create policy project_profiles_read  on project_profiles for select using (is_current_member(project_id, auth.uid()));
create policy context_member_read    on context_selections for select using (is_current_member(project_id, auth.uid()));
create policy jobs_member_read       on inference_jobs for select using (is_current_member(project_id, auth.uid()));
-- allowance_reservations: no direct access; summarized via allowance_status().

create or replace function current_period() returns text language sql stable as $$ select to_char(now() at time zone 'utc', 'YYYY-MM') $$;

-- ---------- allowance (REQ-AI-07): reserve before any paid call; serialized on the policy row ----------
create or replace function reserve_allowance(p_job uuid, p_amount numeric, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_cap numeric; v_used numeric; v_id uuid; v_resp jsonb;
begin
  select response into v_resp from request_log where request_id = p_request_id; if found then return v_resp; end if;  -- retry never double-reserves
  select cap_usd into v_cap from org_policy where id = 1 for update;                                                   -- concurrent reservations serialize here
  select coalesce(sum(amount_usd), 0) into v_used from allowance_reservations where period = current_period() and status in ('reserved', 'settled');
  if p_amount > 0 and v_used + p_amount > v_cap then
    v_resp := jsonb_build_object('status', 'refused', 'reason', 'cap', 'cap_usd', v_cap, 'committed_usd', v_used, 'requested_usd', p_amount, 'period', current_period());
  else
    insert into allowance_reservations (job_id, period, amount_usd, status, request_id, created_by) values (p_job, current_period(), p_amount, 'reserved', p_request_id, p_actor) returning id into v_id;
    v_resp := jsonb_build_object('status', 'reserved', 'reservation_id', v_id, 'amount_usd', p_amount, 'cap_usd', v_cap, 'committed_usd', v_used + p_amount, 'period', current_period());
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'reserve_allowance', p_actor, v_resp);
  return v_resp;
end $$;

create or replace function settle_reservation(p_reservation uuid, p_final_status text, p_actual_usd numeric, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb;
begin
  select response into v_resp from request_log where request_id = p_request_id; if found then return v_resp; end if;
  if p_final_status not in ('settled', 'released') then raise exception 'ERR_UNPROCESSABLE: final status must be settled or released' using errcode = 'P0001'; end if;
  perform 1 from org_policy where id = 1 for update;
  update allowance_reservations set status = p_final_status, amount_usd = case when p_final_status = 'settled' then coalesce(p_actual_usd, amount_usd) else 0 end
    where id = p_reservation and status = 'reserved';
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  v_resp := jsonb_build_object('status', p_final_status, 'reservation_id', p_reservation);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'settle_reservation', p_actor, v_resp);
  return v_resp;
end $$;

-- What the GUI shows: cap, reset period, committed and reserved amounts (§13).
create or replace function allowance_status()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'cap_usd', (select cap_usd from org_policy where id = 1),
    'reset_period', (select reset_period from org_policy where id = 1),
    'period', current_period(),
    'reserved_usd', coalesce((select sum(amount_usd) from allowance_reservations where period = current_period() and status = 'reserved'), 0),
    'settled_usd',  coalesce((select sum(amount_usd) from allowance_reservations where period = current_period() and status = 'settled'), 0));
$$;

-- Project AI pause (A only; §13 "paused" state): requests are refused with reason 'paused'; manual workflow unaffected.
create table if not exists project_settings (
  project_id    uuid primary key references projects(id),
  ai_paused     boolean not null default false,
  paused_reason text,
  updated_at    timestamptz not null default now(),
  updated_by    uuid references users(id)
);
alter table project_settings enable row level security;
create policy project_settings_member_read on project_settings for select using (is_current_member(project_id, auth.uid()));

create or replace function set_ai_pause(p_project uuid, p_paused boolean, p_reason text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  if not is_current_approver(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  insert into project_settings (project_id, ai_paused, paused_reason, updated_by) values (p_project, p_paused, p_reason, p_actor)
    on conflict (project_id) do update set ai_paused = excluded.ai_paused, paused_reason = excluded.paused_reason, updated_at = now(), updated_by = excluded.updated_by;
  v_resp := jsonb_build_object('status', case when p_paused then 'paused' else 'active' end, 'project_id', p_project);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'set_ai_pause', p_actor, v_resp);
  return v_resp;
end $$;

-- ---------- selected context (REQ-AI-06): only authorized current-project references, hashed at selection ----------
create or replace function select_context(p_conversation uuid, p_ref_type text, p_ref_id text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid; v_sha text; v_id uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select project_id into v_project from conversations where id = p_conversation and status = 'open';
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if p_ref_type = 'draft' then
    select v.content_sha256 into v_sha from drafts d join draft_versions v on v.draft_id = d.id and v.kind = 'accepted' and v.version = d.current_version
      where d.id = p_ref_id::uuid and d.project_id = v_project;
  elsif p_ref_type = 'object' then
    select o.sha256 into v_sha from objects o join object_bindings b on b.sha256 = o.sha256 and b.project_id = v_project and b.tombstoned_at is null
      where o.sha256 = p_ref_id;
  else
    raise exception 'ERR_UNPROCESSABLE: unknown ref_type' using errcode = 'P0001';
  end if;
  if v_sha is null then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;   -- not in this project (or no content yet): same answer as absent
  insert into context_selections (conversation_id, project_id, ref_type, ref_id, content_sha256, created_by)
    values (p_conversation, v_project, p_ref_type, p_ref_id, v_sha, p_actor) returning id into v_id;
  v_resp := jsonb_build_object('status', 'selected', 'selection_id', v_id, 'content_sha256', v_sha);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'select_context', p_actor, v_resp);
  return v_resp;
end $$;

create or replace function deselect_context(p_selection uuid, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select project_id into v_project from context_selections where id = p_selection;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  update context_selections set removed_at = now() where id = p_selection and removed_at is null;
  v_resp := jsonb_build_object('status', 'removed', 'selection_id', p_selection);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'deselect_context', p_actor, v_resp);
  return v_resp;
end $$;

-- ---------- neutral request (REQ-AI-02) composed server-side and captured; shown to the user (REQ-J02-03) ----------
-- Refusals are recorded as jobs with status 'refused' so the GUI can show the reason (§13): 'profile_unavailable' (423), 'cap' (402).
create or replace function create_inference_request(p_conversation uuid, p_profile uuid, p_operation text, p_prompt_version text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid; v_draft uuid; v_version integer; v_draft_sha text; v_ctx jsonb; v_req jsonb; v_req_sha text;
        v_pid uuid; v_pname text; v_pruntime text; v_proute text; v_pmodel text; v_ppaid boolean; v_pcost numeric; v_penabled boolean; v_peligible boolean;
        v_status text; v_reason text; v_job uuid; v_reservation jsonb; v_amount numeric := 0;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select c.project_id, c.draft_id into v_project, v_draft from conversations c where c.id = p_conversation and c.status = 'open';
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;

  select d.current_version, v.content_sha256 into v_version, v_draft_sha from drafts d
    left join draft_versions v on v.draft_id = d.id and v.kind = 'accepted' and v.version = d.current_version where d.id = v_draft;
  -- context = this conversation's live selections only (REQ-AI-06); nothing unselected, nothing from other projects can be here
  select coalesce(jsonb_agg(jsonb_build_object('ref_type', ref_type, 'ref_id', ref_id, 'content_sha256', content_sha256) order by created_at), '[]'::jsonb)
    into v_ctx from context_selections where conversation_id = p_conversation and removed_at is null;

  if p_profile is not null then
    select p.id, p.name, p.runtime, p.route_class, p.model_id, p.paid, p.est_cost_usd, p.enabled, (pp.project_id is not null)
      into v_pid, v_pname, v_pruntime, v_proute, v_pmodel, v_ppaid, v_pcost, v_penabled, v_peligible
      from profiles p left join project_profiles pp on pp.profile_id = p.id and pp.project_id = v_project where p.id = p_profile;
  end if;
  if exists (select 1 from project_settings where project_id = v_project and ai_paused) then
    v_status := 'refused'; v_reason := 'paused';
  elsif v_pid is null or not v_penabled or not v_peligible then
    v_status := 'refused'; v_reason := 'profile_unavailable';
  else
    v_amount := case when v_ppaid then v_pcost else 0 end;
  end if;

  v_req := jsonb_build_object(
    'schema', 'neutral-request/v1', 'operation', p_operation, 'actor_id', p_actor, 'project_id', v_project,
    'conversation_id', p_conversation, 'source_draft', jsonb_build_object('draft_id', v_draft, 'version', v_version, 'content_sha256', v_draft_sha),
    'selected_context', v_ctx, 'prompt_version', p_prompt_version,
    'profile', case when v_pid is null then null else jsonb_build_object('id', v_pid, 'name', v_pname, 'runtime', v_pruntime, 'route_class', v_proute, 'model_id', v_pmodel) end,
    'required_capabilities', jsonb_build_array('structured_output'), 'limits', jsonb_build_object('max_output_tokens', 4096), 'timeout_seconds', 600,
    'cost_reservation_usd', v_amount);
  v_req_sha := encode(sha256(convert_to(v_req::text, 'UTF8')), 'hex');

  insert into inference_jobs (project_id, conversation_id, profile_id, status, refusal_reason, request, request_sha256, expires_at, request_id, created_by)
    values (v_project, p_conversation, v_pid, coalesce(v_status, 'queued'), v_reason, v_req, v_req_sha,
            case when v_status is null then now() + interval '10 minutes' end, p_request_id, p_actor) returning id into v_job;

  if v_status is null then
    v_reservation := reserve_allowance(v_job, v_amount, p_actor, gen_random_uuid());
    if v_reservation->>'status' = 'refused' then
      update inference_jobs set status = 'refused', refusal_reason = 'cap', expires_at = null where id = v_job;
      v_status := 'refused'; v_reason := 'cap';
    end if;
  end if;

  v_resp := jsonb_build_object('status', coalesce(v_status, 'queued'), 'reason', v_reason, 'job_id', v_job, 'request', v_req, 'request_sha256', v_req_sha, 'allowance', allowance_status());
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'create_inference_request', p_actor, v_resp);
  return v_resp;
end $$;

revoke all on function reserve_allowance(uuid, numeric, uuid, uuid) from public;
revoke all on function settle_reservation(uuid, text, numeric, uuid, uuid) from public;
revoke all on function select_context(uuid, text, text, uuid, uuid) from public;
revoke all on function deselect_context(uuid, uuid, uuid) from public;
revoke all on function create_inference_request(uuid, uuid, text, text, uuid, uuid) from public;
revoke all on function set_ai_pause(uuid, boolean, text, uuid, uuid) from public;
