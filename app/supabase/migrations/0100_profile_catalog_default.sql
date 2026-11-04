-- CyberOS SDD — schema v0, part 100: catalog entries carry their evaluation, the approver selects a project's profiles and its
-- default, and a request without a profile uses that default (T-PLAN03-09; spec REQ-AI-01, REQ-AI-03, REQ-AI-04, AC-06; plan §4.9
-- rule 5; U-04). Until now a catalog entry and a project's selection existed only by SQL, and the GUI sends no profile, so no
-- request could reach a profile even after one is enabled. Nothing is enabled here: the catalog stays empty until S adds an entry,
-- and an entry stays disabled until S enables it (0095, 0096).
--
-- profiles              gains evaluation_ref (the stored evaluation report's path), evaluation_sha256 and evaluated_at: the evaluation
--                       record AC-06 asks for per enabled profile (plan §4.10).
-- project_profiles      gains is_default; at most one default per project (partial unique index).
-- add_catalog_profile   S only (maintenance_guard first; replay). Inserts a disabled, unpaid workstation entry (lmstudio or ollama; no
--                       cloud entry while the cap is USD 0, DEC-021) with its evaluation record, which
--                       is required (REQ-AI-03: evaluated against thresholds fixed before the runs, before it can be enabled).
-- set_profile_enabled   as in 0096, and an enable refuses a profile without an evaluation record (an entry inserted by SQL). The
--                       check is that the record exists; whether it shows an eligible verdict is S's judgement when adding the entry.
-- select_project_profile  A only (the project's current approver; a non-member gets ERR_NOT_FOUND, DEC-160). Selects or deselects an enabled profile for the project; with
--                       p_default it becomes the project's default (the previous default is cleared); deselecting the default clears
--                       it. Selecting a disabled profile is refused; deselecting always works (it turns AI off, never on).
-- project_profiles_view  members only: enabled catalog entries with the project's selection and default (the project page).
-- create_inference_request  when no profile is given, the project's default is used; with no default the request is refused
--                       profile_unavailable as before (never a silent substitute: the default is the approver's explicit choice).
-- Privileges: EXECUTE on the three new functions revoked from PUBLIC, anon and authenticated, granted to service_role; the privilege
-- catalog declares them client-inaccessible (tests/privilege-catalog.ts NO_CLIENT_ACCESS). tests/profile_catalog_default.test.ts.

alter table profiles add column if not exists evaluation_ref text;
alter table profiles add column if not exists evaluation_sha256 text check (evaluation_sha256 ~ '^[0-9a-f]{64}$');
alter table profiles add column if not exists evaluated_at timestamptz;
alter table project_profiles add column if not exists is_default boolean not null default false;
create unique index if not exists project_profiles_one_default on project_profiles (project_id) where is_default;

create or replace function add_catalog_profile(p_name text, p_runtime text, p_route_class text, p_model_id text, p_model_digest text, p_tier text,
  p_evaluation_ref text, p_evaluation_sha256 text, p_evaluated_at timestamptz, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'add_catalog_profile', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN: only S adds a catalog entry (U-04)' using errcode = 'P0001'; end if;
  if coalesce(btrim(p_name), '') = '' or coalesce(btrim(p_model_id), '') = '' then
    raise exception 'ERR_UNPROCESSABLE: a catalog entry needs a name and a model id' using errcode = 'P0001'; end if;
  -- Workstation runtimes only: a cloud entry needs its own cap, budget and cost (DEC-021: USD 0, no evaluation budget).
  if p_runtime is null or p_runtime not in ('lmstudio', 'ollama') then
    raise exception 'ERR_UNPROCESSABLE: runtime must be lmstudio or ollama (a cloud profile needs its own cap and budget, DEC-021)' using errcode = 'P0001'; end if;
  if p_route_class is distinct from 'local' then
    raise exception 'ERR_UNPROCESSABLE: route class must be local for a workstation runtime' using errcode = 'P0001'; end if;
  if p_tier is null or p_tier not in ('T1', 'T2') then   -- DEC-019: T2 for protected content, T1 for synthetic fixtures; T0 never, T3 reserved
    raise exception 'ERR_UNPROCESSABLE: tier must be T1 or T2 (DEC-019)' using errcode = 'P0001'; end if;
  if coalesce(btrim(p_evaluation_ref), '') = '' or p_evaluation_sha256 is null or p_evaluation_sha256 !~ '^[0-9a-f]{64}$' or p_evaluated_at is null then
    raise exception 'ERR_UNPROCESSABLE: a catalog entry needs its evaluation record: report path, its SHA-256 and the evaluation date (REQ-AI-03, AC-06)' using errcode = 'P0001'; end if;
  if exists (select 1 from profiles where name = p_name) then raise exception 'ERR_CONFLICT: a profile with this name exists' using errcode = 'P0001'; end if;
  begin
    insert into profiles (name, runtime, route_class, model_id, model_digest, tier, evaluation_ref, evaluation_sha256, evaluated_at, created_by)
      values (p_name, p_runtime, p_route_class, p_model_id, p_model_digest, p_tier, p_evaluation_ref, p_evaluation_sha256, p_evaluated_at, p_actor)
      returning id into v_id;
  exception when unique_violation then   -- a concurrent add of the same name
    raise exception 'ERR_CONFLICT: a profile with this name exists' using errcode = 'P0001';
  end;
  v_resp := jsonb_build_object('status', 'added', 'profile_id', v_id, 'enabled', false);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'add_catalog_profile', p_actor, v_resp);
  return v_resp;
end $$;

-- set_profile_enabled (0096): an enable also needs the evaluation record. The block fails the migration unless the anchor occurs once.
do $$
declare v_def text; v_old text := $a$  if p_enabled and p_conditions_sha256 is distinct from v_sha then$a$;
begin
  v_def := pg_get_functiondef('set_profile_enabled(uuid, boolean, text, uuid, uuid)'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then raise exception '0100: anchor not found exactly once in set_profile_enabled'; end if;
  execute replace(v_def, v_old, $a$  if p_enabled and exists (select 1 from profiles where id = p_profile and evaluation_sha256 is null) then
    raise exception 'ERR_UNPROCESSABLE: this profile has no evaluation record; add it to the catalog with its evaluation (REQ-AI-03, AC-06)' using errcode = 'P0001';
  end if;
$a$ || v_old);
end $$;

create or replace function select_project_profile(p_project uuid, p_profile uuid, p_selected boolean, p_default boolean, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_enabled boolean;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'select_project_profile', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;   -- DEC-160
  if not is_current_approver(p_project, p_actor) then raise exception 'ERR_FORBIDDEN: only the designated approver selects the project''s profiles (U-04)' using errcode = 'P0001'; end if;
  if p_selected is null or p_default is null then raise exception 'ERR_UNPROCESSABLE: selected and default must be true or false' using errcode = 'P0001'; end if;
  if p_default and not p_selected then raise exception 'ERR_UNPROCESSABLE: only a selected profile can be the default' using errcode = 'P0001'; end if;
  select enabled into v_enabled from profiles where id = p_profile;
  if not found then raise exception 'ERR_NOT_FOUND: no such profile' using errcode = 'P0001'; end if;
  if p_selected then
    if not v_enabled then raise exception 'ERR_UNPROCESSABLE: only a profile S has enabled can be selected' using errcode = 'P0001'; end if;
    begin
      if p_default then update project_profiles set is_default = false where project_id = p_project and is_default and profile_id <> p_profile; end if;
      insert into project_profiles (project_id, profile_id, selected_by, is_default) values (p_project, p_profile, p_actor, p_default)
        on conflict (project_id, profile_id) do update set is_default = excluded.is_default;
    exception when unique_violation then   -- a concurrent "make default" took the one default slot first
      raise exception 'ERR_CONFLICT: another default was set at the same time; reload and try again' using errcode = 'P0001';
    end;
  else
    delete from project_profiles where project_id = p_project and profile_id = p_profile;
  end if;
  v_resp := jsonb_build_object('status', case when p_selected then 'selected' else 'deselected' end, 'project_id', p_project, 'profile_id', p_profile,
    'default_profile_id', (select profile_id from project_profiles where project_id = p_project and is_default));
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'select_project_profile', p_actor, v_resp);
  return v_resp;
end $$;

-- project_profiles_view: members read the enabled catalog entries with this project's selection and default; a selected profile S
-- has since disabled stays listed so the approver can deselect it.
create or replace function project_profiles_view(p_project uuid, p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;   -- DEC-160
  return jsonb_build_object('is_approver', is_current_approver(p_project, p_actor),
    'profiles', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'runtime', p.runtime, 'model_id', p.model_id, 'enabled', p.enabled,
                  'selected', pp.profile_id is not null, 'is_default', coalesce(pp.is_default, false)) order by p.name)
                from profiles p left join project_profiles pp on pp.profile_id = p.id and pp.project_id = p_project
                where p.enabled or pp.profile_id is not null), '[]'::jsonb));
end $$;

-- create_inference_request (0005 as rewritten by 0036, 0044, 0063): no profile given → the project's default.
do $$
declare v_def text; v_old text := $a$  if p_profile is not null then$a$;
begin
  v_def := pg_get_functiondef('create_inference_request(uuid, uuid, text, text, uuid, uuid)'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then raise exception '0100: anchor not found exactly once in create_inference_request'; end if;
  execute replace(v_def, v_old, $a$  if p_profile is null then   -- the approver's default for the project (0100, AC-06); none: refused below
    select profile_id into p_profile from project_profiles where project_id = v_project and is_default;
  end if;
$a$ || v_old);
end $$;

revoke execute on function add_catalog_profile(text, text, text, text, text, text, text, text, timestamptz, uuid, uuid), select_project_profile(uuid, uuid, boolean, boolean, uuid, uuid),
  project_profiles_view(uuid, uuid) from public, anon, authenticated;
grant execute on function add_catalog_profile(text, text, text, text, text, text, text, text, timestamptz, uuid, uuid), select_project_profile(uuid, uuid, boolean, boolean, uuid, uuid),
  project_profiles_view(uuid, uuid) to service_role;
revoke execute on function set_profile_enabled(uuid, boolean, text, uuid, uuid), create_inference_request(uuid, uuid, text, text, uuid, uuid) from public, anon, authenticated;
grant execute on function set_profile_enabled(uuid, boolean, text, uuid, uuid), create_inference_request(uuid, uuid, text, text, uuid, uuid) to service_role;
