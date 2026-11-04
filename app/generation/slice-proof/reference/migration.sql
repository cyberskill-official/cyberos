-- Positive control of the deciding-check harness (not a generation output, never an input to a generator):
-- the product's hand-written draft slice (0001) reduced to the recipe's output contract.
create table request_log (
  request_id uuid primary key,
  response   jsonb not null,
  created_at timestamptz not null default now()
);

create table drafts (
  id              uuid primary key default gen_random_uuid(),
  project_id      uuid not null references projects(id),
  title           text not null default '',
  current_version integer not null default 0,
  created_at      timestamptz not null default now(),
  created_by      uuid not null references users(id)
);

create table draft_versions (
  id             uuid primary key default gen_random_uuid(),
  draft_id       uuid not null references drafts(id),
  project_id     uuid not null references projects(id),
  kind           text not null check (kind in ('accepted', 'conflict')),
  version        integer,
  base_version   integer not null,
  content        jsonb not null,
  content_sha256 text not null,
  request_id     uuid not null,
  created_at     timestamptz not null default now(),
  created_by     uuid not null references users(id)
);
create unique index draft_versions_accepted_uq on draft_versions (draft_id, version) where kind = 'accepted';

create function save_draft(p_project uuid, p_draft uuid, p_expected_version integer, p_content jsonb, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_current integer; v_current_content jsonb; v_sha text; v_resp jsonb;
begin
  select response into v_resp from request_log where request_id = p_request_id;
  if found then return v_resp; end if;
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0001'; end if;
  select current_version into v_current from drafts where id = p_draft and project_id = p_project for update;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  v_sha := encode(sha256(convert_to(p_content::text, 'UTF8')), 'hex');
  if p_expected_version = v_current then
    insert into draft_versions (draft_id, project_id, kind, version, base_version, content, content_sha256, request_id, created_by)
      values (p_draft, p_project, 'accepted', v_current + 1, p_expected_version, p_content, v_sha, p_request_id, p_actor);
    update drafts set current_version = v_current + 1 where id = p_draft;
    v_resp := jsonb_build_object('status', 'saved', 'version', v_current + 1, 'content_sha256', v_sha);
  else
    insert into draft_versions (draft_id, project_id, kind, version, base_version, content, content_sha256, request_id, created_by)
      values (p_draft, p_project, 'conflict', null, p_expected_version, p_content, v_sha, p_request_id, p_actor);
    select content into v_current_content from draft_versions where draft_id = p_draft and kind = 'accepted' and version = v_current;
    v_resp := jsonb_build_object('status', 'conflict',
      'current', jsonb_build_object('version', v_current, 'content', coalesce(v_current_content, '{}'::jsonb)),
      'yours', jsonb_build_object('base_version', p_expected_version, 'content', p_content));
  end if;
  insert into request_log (request_id, response) values (p_request_id, v_resp);
  return v_resp;
end $$;

alter table drafts         enable row level security;
alter table draft_versions enable row level security;
alter table request_log    enable row level security;
create policy drafts_member_read on drafts for select using (is_current_member(project_id, auth.uid()));
create policy draft_versions_member_read on draft_versions for select using (is_current_member(project_id, auth.uid()));
revoke all on function save_draft(uuid, uuid, integer, jsonb, uuid, uuid) from public, anon, authenticated;
