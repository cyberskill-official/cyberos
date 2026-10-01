-- CyberOS SDD — schema v0, part 2: organization role S, admission, project creation, approver appointment,
-- membership management. Source: spec §2 permission matrix, REQ-ACC-02..04, REQ-J01-02, AC-03;
-- architecture §2 (people & policy), §3 (admin routes). Package 2da52a92 (DEC-039).

-- S (organization) is a role held by users listed here with an open effective range. The bootstrap row for
-- Stephen is inserted at provisioning (T-PLAN02-04) once his auth user id exists; never hard-coded here.
create table if not exists org_admins (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references users(id),
  effective_from timestamptz not null default now(),
  effective_to   timestamptz,
  created_at     timestamptz not null default now(),
  created_by     uuid references users(id)
);
create index if not exists org_admins_current_idx on org_admins (user_id) where effective_to is null;
alter table org_admins enable row level security;
create policy org_admins_self_read on org_admins for select using (user_id = auth.uid());

create or replace function is_org_admin(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from org_admins where user_id = p_user and effective_to is null);
$$;

create or replace function is_current_approver(p_project uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from approver_assignments where project_id = p_project and user_id = p_user and effective_to is null)
     and is_current_member(p_project, p_user);
$$;

create or replace function is_admitted(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from users where id = p_user and admitted_at is not null);
$$;

-- Replay helper: returns the recorded response for a request id, or null.
create or replace function replay(p_request_id uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select response from request_log where request_id = p_request_id;
$$;

-- ---------- S: admit user (spec §2 row 1; administration exposes no project content) ----------
create or replace function admit_user(p_user uuid, p_email text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  insert into users (id, email, admitted_at, admitted_by) values (p_user, p_email, now(), p_actor)
    on conflict (id) do update set admitted_at = coalesce(users.admitted_at, now()), admitted_by = coalesce(users.admitted_by, excluded.admitted_by);
  v_resp := jsonb_build_object('status', 'admitted', 'user_id', p_user);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'admit_user', p_actor, v_resp);
  return v_resp;
end $$;

-- ---------- S: create project with its initial approver (REQ-J01-02: grants nothing broader) ----------
create or replace function create_project(p_name text, p_approver uuid, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_id uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if not is_admitted(p_approver) then raise exception 'ERR_UNPROCESSABLE: approver must be an admitted user' using errcode = 'P0001'; end if;
  insert into projects (name, created_by) values (p_name, p_actor) returning id into v_id;
  insert into memberships (project_id, user_id, created_by) values (v_id, p_approver, p_actor);
  insert into approver_assignments (project_id, user_id, created_by) values (v_id, p_approver, p_actor);
  v_resp := jsonb_build_object('status', 'created', 'project_id', v_id, 'approver_id', p_approver);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'create_project', p_actor, v_resp);
  return v_resp;
end $$;

-- ---------- S: appoint / replace approver (REQ-ACC-02: never without a valid active approver; history kept) ----------
create or replace function appoint_approver(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_prev uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if not exists (select 1 from projects where id = p_project) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_admitted(p_user) then raise exception 'ERR_UNPROCESSABLE: approver must be an admitted user' using errcode = 'P0001'; end if;
  perform 1 from projects where id = p_project for update;
  select user_id into v_prev from approver_assignments where project_id = p_project and effective_to is null;
  if v_prev = p_user then
    v_resp := jsonb_build_object('status', 'unchanged', 'project_id', p_project, 'approver_id', p_user);
  else
    update approver_assignments set effective_to = now() where project_id = p_project and effective_to is null;
    if not is_current_member(p_project, p_user) then
      insert into memberships (project_id, user_id, created_by) values (p_project, p_user, p_actor);
    end if;
    insert into approver_assignments (project_id, user_id, created_by) values (p_project, p_user, p_actor);
    v_resp := jsonb_build_object('status', 'appointed', 'project_id', p_project, 'approver_id', p_user, 'previous_approver_id', v_prev);
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'appoint_approver', p_actor, v_resp);
  return v_resp;
end $$;

-- ---------- A: add an already-admitted member to own project ----------
create or replace function add_member(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  if not is_current_approver(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if not is_admitted(p_user) then raise exception 'ERR_UNPROCESSABLE: user is not admitted' using errcode = 'P0001'; end if;
  if is_current_member(p_project, p_user) then
    v_resp := jsonb_build_object('status', 'unchanged', 'project_id', p_project, 'user_id', p_user);
  else
    insert into memberships (project_id, user_id, created_by) values (p_project, p_user, p_actor);
    v_resp := jsonb_build_object('status', 'added', 'project_id', p_project, 'user_id', p_user);
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'add_member', p_actor, v_resp);
  return v_resp;
end $$;

-- ---------- A: remove a member (future access only; attribution untouched; approver cannot be removed) ----------
create or replace function remove_member(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_n integer;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  if not is_current_approver(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if exists (select 1 from approver_assignments where project_id = p_project and user_id = p_user and effective_to is null) then
    raise exception 'ERR_UNPROCESSABLE: the current approver cannot be removed; appoint a replacement first' using errcode = 'P0001';
  end if;
  update memberships set effective_to = now() where project_id = p_project and user_id = p_user and effective_to is null;
  get diagnostics v_n = row_count;
  v_resp := jsonb_build_object('status', case when v_n > 0 then 'removed' else 'unchanged' end, 'project_id', p_project, 'user_id', p_user);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'remove_member', p_actor, v_resp);
  return v_resp;
end $$;

revoke all on function admit_user(uuid, text, uuid, uuid) from public;
revoke all on function create_project(text, uuid, uuid, uuid) from public;
revoke all on function appoint_approver(uuid, uuid, uuid, uuid) from public;
revoke all on function add_member(uuid, uuid, uuid, uuid) from public;
revoke all on function remove_member(uuid, uuid, uuid, uuid) from public;
