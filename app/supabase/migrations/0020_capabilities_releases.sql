-- CyberOS SDD — schema v0, part 20: target / accepted / deployed and overlap reconciliation (T-GUI04-04; spec v0.3 §4 "Capability
-- and release", REQ-J07-01, §13 "Target vs accepted vs deployed"; AC-30; constitution C-15; plan §3.1; Gate 1 DEC-061).
-- Release authority = the org admin S who is a current member of the project (Stephen's answer recorded at PRG-138).
-- Three separate facts, none derived from another:
--   target   = capabilities named by a package's current approved revision (Gate 1 intent);
--   accepted = capabilities named by the revision an exact Gate 2-accepted submission implements;
--   deployed = the latest release whose items include an accepted submission naming the capability.
-- A capability is an id listed in revision content `capabilities` (string or {id}). When more than one package has current intent
-- or an accepted delivery for one capability, the overlap is open until the designated approver reconciles that exact state
-- (state digest); any later approval or acceptance re-opens it. Reconciliation and releases may only name already-accepted
-- submissions: neither can manufacture acceptance, and nothing here writes decisions (C-15, AC-30).

create table if not exists capability_reconciliations (
  id                     uuid primary key default gen_random_uuid(),
  project_id             uuid not null references projects(id),
  capability_id          text not null,
  version                integer not null check (version >= 1),
  state_sha256           text not null check (state_sha256 ~ '^[0-9a-f]{64}$'),   -- the exact overlap state reconciled
  covers                 jsonb not null,                                          -- {target_revisions, accepted} at that state
  accepted_submission_id uuid references submissions(id),                         -- the current accepted capability, if any accepted
  rationale              text not null check (length(btrim(rationale)) > 0),
  actor_id               uuid not null references users(id),
  request_id             uuid not null unique,
  created_at             timestamptz not null default now(),
  unique (project_id, capability_id, version)
);

create table if not exists releases (
  id              uuid primary key default gen_random_uuid(),
  project_id      uuid not null references projects(id),
  seq             integer not null check (seq >= 1),
  version_label   text not null check (length(btrim(version_label)) > 0),
  deployed_ref    text not null check (length(btrim(deployed_ref)) > 0),    -- deployment id / commit actually deployed
  schema_version  text not null check (length(btrim(schema_version)) > 0),  -- e.g. the last applied migration
  config_sha256   text not null check (config_sha256 ~ '^[0-9a-f]{64}$'),   -- Supabase configuration snapshot digest (plan §3.1)
  note            text,
  actor_id        uuid not null references users(id),
  content_sha256  text not null,
  request_id      uuid not null unique,
  created_at      timestamptz not null default now(),
  unique (project_id, seq)
);

create table if not exists release_items (
  id            uuid primary key default gen_random_uuid(),
  release_id    uuid not null references releases(id),
  project_id    uuid not null references projects(id),
  submission_id uuid not null references submissions(id),
  unique (release_id, submission_id)
);

create index if not exists reconciliations_capability on capability_reconciliations (project_id, capability_id, version);
create index if not exists release_items_submission on release_items (submission_id);

drop trigger if exists reconciliations_immutable on capability_reconciliations;
create trigger reconciliations_immutable before update or delete on capability_reconciliations for each row execute function forbid_change();
drop trigger if exists releases_immutable on releases;
create trigger releases_immutable before update or delete on releases for each row execute function forbid_change();
drop trigger if exists release_items_immutable on release_items;
create trigger release_items_immutable before update or delete on release_items for each row execute function forbid_change();

alter table capability_reconciliations enable row level security;
alter table releases enable row level security;
alter table release_items enable row level security;
drop policy if exists reconciliations_member_read on capability_reconciliations;
create policy reconciliations_member_read on capability_reconciliations for select to authenticated using (is_current_member(project_id, auth.uid()));
drop policy if exists releases_member_read on releases;
create policy releases_member_read on releases for select to authenticated using (is_current_member(project_id, auth.uid()));
drop policy if exists release_items_member_read on release_items;
create policy release_items_member_read on release_items for select to authenticated using (is_current_member(project_id, auth.uid()));

-- Capability ids a revision names (malformed entries are ignored, never guessed).
create or replace function revision_capabilities(p_revision uuid) returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct c order by c), '{}') from (
    select case jsonb_typeof(x) when 'string' then x #>> '{}' when 'object' then x->>'id' end as c
      from package_revisions r, jsonb_array_elements(case jsonb_typeof(r.content->'capabilities') when 'array' then r.content->'capabilities' else '[]'::jsonb end) x
     where r.id = p_revision) t
  where c ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$';
$$;

-- Gate 2-accepted submissions of a project (the only source of "accepted").
create or replace function accepted_submissions(p_project uuid)
returns table (submission_id uuid, package_id uuid, revision_id uuid, decision_id uuid, decided_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, s.package_id, s.revision_id, d.id, d.decided_at
    from submissions s join decisions d on d.submission_id = s.id and d.gate = 2 and d.verdict = 'accept'
   where s.project_id = p_project;
$$;

-- The state of one capability: target intents, the latest accepted submission per package, the state digest, the current
-- accepted capability (determinate unless an overlap is open), whether an overlap is open, and the deployed release.
create or replace function capability_state(p_project uuid, p_capability text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_targets jsonb; v_accepted jsonb; v_target_ids text[]; v_acc_ids text[]; v_state text; v_pkgs integer; rec capability_reconciliations;
        v_current uuid; v_open boolean; v_deployed jsonb; v_acc_pkgs integer;
begin
  select coalesce(jsonb_agg(jsonb_build_object('package_id', p.id, 'package_title', p.title, 'revision_id', r.id, 'rev', r.rev, 'revision_sha256', r.content_sha256) order by p.created_at), '[]'::jsonb),
         coalesce(array_agg(r.id::text order by r.id::text), '{}')
    into v_targets, v_target_ids
    from packages p join package_revisions r on r.id = p.current_approved_revision
   where p.project_id = p_project and p_capability = any (revision_capabilities(r.id));

  with acc as (select a.*, row_number() over (partition by a.package_id order by a.decided_at desc, a.submission_id desc) rn
                 from accepted_submissions(p_project) a where p_capability = any (revision_capabilities(a.revision_id)))
  select coalesce(jsonb_agg(jsonb_build_object('submission_id', s.id, 'delivery_id', s.delivery_id, 'delivery_title', dl.title, 'version', s.version,
           'package_id', s.package_id, 'package_title', p.title, 'revision_id', s.revision_id, 'rev', r.rev, 'decision_id', acc.decision_id, 'decided_at', acc.decided_at,
           'content_sha256', s.content_sha256, 'intent_current', p.current_approved_revision = s.revision_id) order by acc.decided_at), '[]'::jsonb),
         coalesce(array_agg(s.id::text order by s.id::text), '{}'), count(distinct s.package_id)
    into v_accepted, v_acc_ids, v_acc_pkgs
    from acc join submissions s on s.id = acc.submission_id join deliveries dl on dl.id = s.delivery_id
         join packages p on p.id = s.package_id join package_revisions r on r.id = s.revision_id
   where acc.rn = 1;

  v_state := encode(sha256(convert_to('capability:' || p_capability || '|target:' || array_to_string(v_target_ids, ',') || '|accepted:' || array_to_string(v_acc_ids, ','), 'UTF8')), 'hex');
  select count(*) into v_pkgs from (select x->>'package_id' from jsonb_array_elements(v_targets) x union select x->>'package_id' from jsonb_array_elements(v_accepted) x) u;
  select * into rec from capability_reconciliations where project_id = p_project and capability_id = p_capability order by version desc limit 1;
  v_open := v_pkgs > 1 and (rec.id is null or rec.state_sha256 <> v_state);

  if v_acc_pkgs = 1 then v_current := (v_accepted->0->>'submission_id')::uuid;
  elsif v_acc_pkgs > 1 and not v_open then v_current := rec.accepted_submission_id;
  else v_current := null; end if;

  select jsonb_build_object('release_id', rl.id, 'seq', rl.seq, 'version_label', rl.version_label, 'deployed_ref', rl.deployed_ref, 'at', rl.created_at,
           'submissions', (select jsonb_agg(ri.submission_id order by ri.submission_id) from release_items ri where ri.release_id = rl.id
                            and p_capability = any (revision_capabilities((select s.revision_id from submissions s where s.id = ri.submission_id)))))
    into v_deployed
    from releases rl
   where rl.project_id = p_project
     and exists (select 1 from release_items ri join submissions s on s.id = ri.submission_id where ri.release_id = rl.id and p_capability = any (revision_capabilities(s.revision_id)))
   order by rl.seq desc limit 1;

  return jsonb_build_object('capability_id', p_capability, 'target', v_targets, 'accepted', v_accepted, 'state_sha256', v_state,
    'current_accepted_submission_id', v_current, 'overlap_open', v_open, 'overlap_packages', v_pkgs,
    'last_reconciliation', case when rec.id is null then null else jsonb_build_object('id', rec.id, 'version', rec.version, 'state_sha256', rec.state_sha256,
        'accepted_submission_id', rec.accepted_submission_id, 'rationale', rec.rationale, 'by', (select email from users where id = rec.actor_id), 'at', rec.created_at,
        'stale', rec.state_sha256 <> v_state) end,
    'deployed', v_deployed,
    'accepted_not_deployed', v_current is not null and not exists (select 1 from release_items ri where ri.submission_id = v_current),
    'intent_changed_since_acceptance', v_current is not null and exists (select 1 from submissions s join packages p on p.id = s.package_id
                                                                          where s.id = v_current and p.current_approved_revision <> s.revision_id),
    'deployed_differs_from_accepted', v_deployed is not null and v_current is not null and not (v_deployed->'submissions') @> to_jsonb(array[v_current]));
end $$;

-- All capabilities a project has any target intent or accepted delivery for.
create or replace function project_capabilities(p_project uuid) returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct c order by c), '{}') from (
    select unnest(revision_capabilities(p.current_approved_revision)) c from packages p where p.project_id = p_project and p.current_approved_revision is not null
    union select unnest(revision_capabilities(a.revision_id)) from accepted_submissions(p_project) a) t;
$$;

-- A reconciles one exact overlap state, naming the current accepted capability among the latest accepted per package (or none when
-- nothing is accepted yet). The state digest is the subject: a stale client is refused, never substituted.
create or replace function reconcile_capability(p_project uuid, p_capability text, p_state_sha256 text, p_accepted_submission uuid, p_rationale text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; st jsonb; v_version integer; v_id uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  if not is_current_approver(p_project, p_actor) then raise exception 'ERR_FORBIDDEN: not the current designated approver' using errcode = 'P0001'; end if;
  if coalesce(btrim(p_rationale), '') = '' then raise exception 'ERR_UNPROCESSABLE: rationale is required' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('capability:' || p_project || ':' || p_capability, 0));
  if not (p_capability = any (project_capabilities(p_project))) then raise exception 'ERR_NOT_FOUND: capability % has no intent or acceptance in this project', p_capability using errcode = 'P0002'; end if;
  st := capability_state(p_project, p_capability);
  if p_state_sha256 is distinct from st->>'state_sha256' then raise exception 'ERR_STALE: the capability state has changed; reload and reconcile the current state' using errcode = 'P0001'; end if;
  if not (st->>'overlap_open')::boolean then raise exception 'ERR_UNPROCESSABLE: no open overlap for % (one package, or this state is already reconciled)', p_capability using errcode = 'P0001'; end if;
  if jsonb_array_length(st->'accepted') > 0 then
    if p_accepted_submission is null or not exists (select 1 from jsonb_array_elements(st->'accepted') x where (x->>'submission_id')::uuid = p_accepted_submission) then
      raise exception 'ERR_UNPROCESSABLE: name one of the accepted deliveries of this capability; reconciliation cannot manufacture acceptance (C-15, AC-30)' using errcode = 'P0001';
    end if;
  elsif p_accepted_submission is not null then
    raise exception 'ERR_UNPROCESSABLE: nothing is accepted for this capability yet; reconciliation cannot manufacture acceptance (C-15, AC-30)' using errcode = 'P0001';
  end if;
  select coalesce(max(version), 0) + 1 into v_version from capability_reconciliations where project_id = p_project and capability_id = p_capability;
  insert into capability_reconciliations (project_id, capability_id, version, state_sha256, covers, accepted_submission_id, rationale, actor_id, request_id)
    values (p_project, p_capability, v_version, st->>'state_sha256',
            jsonb_build_object('target_revisions', (select coalesce(jsonb_agg(x->'revision_id'), '[]'::jsonb) from jsonb_array_elements(st->'target') x),
                               'accepted', (select coalesce(jsonb_agg(x->'submission_id'), '[]'::jsonb) from jsonb_array_elements(st->'accepted') x)),
            p_accepted_submission, btrim(p_rationale), p_actor, p_request_id) returning id into v_id;
  return log_and_return(p_request_id, 'reconcile_capability', p_actor, jsonb_build_object('status', 'reconciled', 'reconciliation_id', v_id, 'project_id', p_project,
    'capability_id', p_capability, 'version', v_version, 'state_sha256', st->>'state_sha256', 'accepted_submission_id', p_accepted_submission));
end $$;

-- S (current project member) records a deployed release. Items must be Gate 2-accepted submissions of this project: deployment
-- cannot manufacture acceptance (C-15, AC-30). Recording a release writes no decision and changes no acceptance.
create or replace function record_release(p_project uuid, p_version_label text, p_deployed_ref text, p_schema_version text, p_config_sha256 text,
                                          p_submissions jsonb, p_note text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_seq integer; v_id uuid; v_sub uuid; v_ids uuid[] := '{}'; v_sha text; x jsonb;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN: not the release authority (S)' using errcode = 'P0001'; end if;
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_FORBIDDEN: membership required to record a release for this project (C-07)' using errcode = 'P0001'; end if;
  if coalesce(btrim(p_version_label), '') = '' or coalesce(btrim(p_deployed_ref), '') = '' or coalesce(btrim(p_schema_version), '') = '' then
    raise exception 'ERR_UNPROCESSABLE: versionLabel, deployedRef and schemaVersion are required' using errcode = 'P0001';
  end if;
  if coalesce(p_config_sha256, '') !~ '^[0-9a-f]{64}$' then raise exception 'ERR_UNPROCESSABLE: configSha256 must be a SHA-256 hex digest' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_submissions) is distinct from 'array' then raise exception 'ERR_UNPROCESSABLE: submissions must be an array of ids' using errcode = 'P0001'; end if;
  for x in select * from jsonb_array_elements(p_submissions) loop
    begin v_sub := (x #>> '{}')::uuid; exception when others then raise exception 'ERR_UNPROCESSABLE: submissions must be an array of ids' using errcode = 'P0001'; end;
    if v_sub = any (v_ids) then raise exception 'ERR_UNPROCESSABLE: submission % is listed twice', v_sub using errcode = 'P0001'; end if;
    if not exists (select 1 from submissions s where s.id = v_sub and s.project_id = p_project) then raise exception 'ERR_NOT_FOUND: submission % is not in this project', v_sub using errcode = 'P0002'; end if;
    if not exists (select 1 from accepted_submissions(p_project) a where a.submission_id = v_sub) then
      raise exception 'ERR_UNPROCESSABLE: submission % has not been accepted at Gate 2; deployment cannot manufacture acceptance (C-15, AC-30)', v_sub using errcode = 'P0001';
    end if;
    v_ids := v_ids || v_sub;
  end loop;
  perform pg_advisory_xact_lock(hashtextextended('release:' || p_project, 0));
  select coalesce(max(seq), 0) + 1 into v_seq from releases where project_id = p_project;
  v_sha := canonical_sha256(jsonb_build_object('project_id', p_project, 'seq', v_seq, 'version_label', btrim(p_version_label), 'deployed_ref', btrim(p_deployed_ref),
    'schema_version', btrim(p_schema_version), 'config_sha256', p_config_sha256, 'submissions', (select coalesce(jsonb_agg(i order by i), '[]'::jsonb) from unnest(v_ids) i), 'note', p_note));
  insert into releases (project_id, seq, version_label, deployed_ref, schema_version, config_sha256, note, actor_id, content_sha256, request_id)
    values (p_project, v_seq, btrim(p_version_label), btrim(p_deployed_ref), btrim(p_schema_version), p_config_sha256, nullif(btrim(coalesce(p_note, '')), ''), p_actor, v_sha, p_request_id)
    returning id into v_id;
  insert into release_items (release_id, project_id, submission_id) select v_id, p_project, i from unnest(v_ids) i;
  return log_and_return(p_request_id, 'record_release', p_actor, jsonb_build_object('status', 'recorded', 'release_id', v_id, 'project_id', p_project, 'seq', v_seq,
    'content_sha256', v_sha, 'submissions', to_jsonb(v_ids)));
end $$;

-- The three views, separately, with overlap prompts and the release history (members only).
create or replace function capability_view(p_project uuid, p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'project', (select jsonb_build_object('id', id, 'name', name) from projects where id = p_project),
    'is_approver', is_current_approver(p_project, p_actor),
    'is_release_authority', is_org_admin(p_actor),
    'capabilities', coalesce((select jsonb_agg(capability_state(p_project, c) order by c) from unnest(project_capabilities(p_project)) c), '[]'::jsonb),
    'accepted_submissions', coalesce((select jsonb_agg(jsonb_build_object('submission_id', a.submission_id, 'delivery_title', dl.title, 'version', s.version,
        'package_title', p.title, 'decided_at', a.decided_at, 'capabilities', to_jsonb(revision_capabilities(a.revision_id))) order by a.decided_at desc)
        from accepted_submissions(p_project) a join submissions s on s.id = a.submission_id join deliveries dl on dl.id = s.delivery_id join packages p on p.id = a.package_id), '[]'::jsonb),
    'releases', coalesce((select jsonb_agg(jsonb_build_object('id', rl.id, 'seq', rl.seq, 'version_label', rl.version_label, 'deployed_ref', rl.deployed_ref,
        'schema_version', rl.schema_version, 'config_sha256', rl.config_sha256, 'note', rl.note, 'by', (select email from users where id = rl.actor_id), 'at', rl.created_at,
        'content_sha256', rl.content_sha256,
        'items', coalesce((select jsonb_agg(jsonb_build_object('submission_id', s.id, 'delivery_title', dl.title, 'version', s.version) order by dl.title, s.version)
                   from release_items ri join submissions s on s.id = ri.submission_id join deliveries dl on dl.id = s.delivery_id where ri.release_id = rl.id), '[]'::jsonb))
        order by rl.seq desc) from releases rl where rl.project_id = p_project), '[]'::jsonb),
    'reconciliations', coalesce((select jsonb_agg(jsonb_build_object('id', cr.id, 'capability_id', cr.capability_id, 'version', cr.version, 'state_sha256', cr.state_sha256,
        'accepted_submission_id', cr.accepted_submission_id, 'rationale', cr.rationale, 'by', (select email from users where id = cr.actor_id), 'at', cr.created_at)
        order by cr.capability_id, cr.version desc) from capability_reconciliations cr where cr.project_id = p_project), '[]'::jsonb));
end $$;

-- Privileges: service_role only for functions (0012 default privileges; stated for the probes); member reads via RLS.
revoke execute on function revision_capabilities(uuid), accepted_submissions(uuid), capability_state(uuid, text), project_capabilities(uuid),
  reconcile_capability(uuid, text, text, uuid, text, uuid, uuid), record_release(uuid, text, text, text, text, jsonb, text, uuid, uuid), capability_view(uuid, uuid)
  from public, anon, authenticated;
grant execute on function revision_capabilities(uuid), accepted_submissions(uuid), capability_state(uuid, text), project_capabilities(uuid),
  reconcile_capability(uuid, text, text, uuid, text, uuid, uuid), record_release(uuid, text, text, text, text, jsonb, text, uuid, uuid), capability_view(uuid, uuid)
  to service_role;
revoke all on capability_reconciliations, releases, release_items from anon;
grant select on capability_reconciliations, releases, release_items to authenticated;
grant all on capability_reconciliations, releases, release_items to service_role;
