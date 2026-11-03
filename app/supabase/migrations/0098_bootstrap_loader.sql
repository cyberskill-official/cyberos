-- CyberOS SDD — schema v0, part 98: the bootstrap loader (T-READY01-02; AC-19; REQ-SRC-07 (4)(5); DEC-208, DEC-219;
-- sdd/plan/ops/bootstrap-loader.md).
-- bootstrap_load(bundle, actor, request id) loads this product's seed (`sdd-seed/1`: project, people, packages with their revisions,
-- contributions, reviews, Gate 1 and Gate 2 decisions with their evidence, task progress) once, as S, through the service role.
-- The rows keep the recorded actors and times; every row written gets a bootstrap_provenance row (its source in the records, the
-- original actor and time, the loader and the load time). Drafts are never approved: a revision without a Gate 1 approval stays a
-- draft. A verdict without its evidence refuses the whole load, naming its source: a Gate 1 approval the approver contributed to
-- needs another member's review; a Gate 2 acceptance needs a delivery manifest digest, evidence with a report digest for every
-- criterion of its revision and a review by another member. One transaction: a refusal writes nothing. The same bundle again
-- returns the recorded result (safe retry); another bundle after a load is refused. CyberOS-only: not in the release (DEC-219).
-- Privileges: no client role reaches the tables or functions (tests/privilege-catalog.ts NO_CLIENT_ACCESS); the GUI reads
-- provenance through bootstrap_provenance_of, which answers only a current member of the row's project or S.
-- tests/bootstrap_loader.test.ts.

create table if not exists bootstrap_loads (
  id            uuid primary key default gen_random_uuid(),
  bundle_sha256 text not null unique check (bundle_sha256 ~ '^[0-9a-f]{64}$'),
  source_commit text not null,
  project_id    uuid not null references projects(id),
  loaded_by     uuid not null references users(id),
  loaded_at     timestamptz not null default now(),
  result        jsonb not null,
  request_id    uuid not null unique
);
create unique index if not exists bootstrap_loads_once on bootstrap_loads ((true));
alter table bootstrap_loads enable row level security;
revoke all on bootstrap_loads from public, anon, authenticated, service_role;
grant select on bootstrap_loads to service_role;
drop trigger if exists bootstrap_loads_immutable on bootstrap_loads;
create trigger bootstrap_loads_immutable before update or delete on bootstrap_loads for each row execute function forbid_change();
drop trigger if exists bootstrap_loads_no_truncate on bootstrap_loads;
create trigger bootstrap_loads_no_truncate before truncate on bootstrap_loads for each statement execute function forbid_truncate();

create table if not exists bootstrap_provenance (
  id             uuid primary key default gen_random_uuid(),
  load_id        uuid not null references bootstrap_loads(id) deferrable initially deferred,
  project_id     uuid not null references projects(id),
  row_table      text not null,
  row_id         uuid not null,
  source_ref     text not null check (length(btrim(source_ref)) > 0),
  original_actor uuid not null references users(id),
  original_at    timestamptz not null,
  loaded_by      uuid not null references users(id),
  loaded_at      timestamptz not null default now(),
  unique (row_table, row_id)
);
alter table bootstrap_provenance enable row level security;
revoke all on bootstrap_provenance from public, anon, authenticated, service_role;
grant select on bootstrap_provenance to service_role;
drop trigger if exists bootstrap_provenance_immutable on bootstrap_provenance;
create trigger bootstrap_provenance_immutable before update or delete on bootstrap_provenance for each row execute function forbid_change();
drop trigger if exists bootstrap_provenance_no_truncate on bootstrap_provenance;
create trigger bootstrap_provenance_no_truncate before truncate on bootstrap_provenance for each statement execute function forbid_truncate();

-- an admitted user by email, or a refusal naming the email (the loader creates no user)
create or replace function bootstrap_person(p_email text, p_where text) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  select id into v from users where lower(email) = lower(btrim(coalesce(p_email, ''))) and admitted_at is not null;
  if v is null then
    raise exception 'ERR_UNPROCESSABLE: % names %, who is not an admitted user of this installation', p_where, coalesce(p_email, '(nobody)') using errcode = 'P0001';
  end if;
  return v;
end $$;

create or replace function bootstrap_at(p text, p_where text) returns timestamptz
language plpgsql immutable set search_path = public as $$
begin
  if p is null or btrim(p) = '' then raise exception 'ERR_UNPROCESSABLE: % has no time', p_where using errcode = 'P0001'; end if;
  return p::timestamptz;
exception when invalid_datetime_format or datetime_field_overflow then
  raise exception 'ERR_UNPROCESSABLE: % has an unreadable time %', p_where, p using errcode = 'P0001';
end $$;

create or replace function bootstrap_load(p_bundle jsonb, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_sha text; v_prev bootstrap_loads; v_load uuid := gen_random_uuid(); v_now timestamptz := now();
  v_proj uuid; v_pkg uuid; v_rev uuid; v_prev_rev uuid; v_cur uuid; v_dec uuid; v_del uuid; v_sub uuid;
  v_p jsonb; v_r jsonb; v_x jsonb; v_g jsonb; v_e jsonb; v_who uuid; v_at timestamptz; v_src text;
  v_content_sha text; v_approver uuid; v_contrib boolean; v_ok boolean; v_n jsonb := '{}'::jsonb;
  v_status text; v_crit text;
begin
  perform maintenance_guard();
  lock table bootstrap_loads in exclusive mode;   -- one load at a time; a second waits and then sees the first
  if p_bundle is null or jsonb_typeof(p_bundle) <> 'object' or p_bundle->>'schema' is distinct from 'sdd-seed/1' then
    raise exception 'ERR_UNPROCESSABLE: the seed bundle must be an object of schema sdd-seed/1' using errcode = 'P0001';
  end if;
  v_sha := canonical_sha256(p_bundle);
  select * into v_prev from bootstrap_loads limit 1;
  if v_prev.id is not null then
    if v_prev.bundle_sha256 = v_sha then return v_prev.result || jsonb_build_object('status', 'already-loaded'); end if;
    raise exception 'ERR_CONFLICT: the seed is already loaded (bundle %); a load happens once', left(v_prev.bundle_sha256, 12) using errcode = 'P0001';
  end if;
  if not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: only an organization admin (S) loads the seed' using errcode = 'P0001';
  end if;

  -- the project, its members and its approver, as recorded
  v_who := bootstrap_person(p_bundle#>>'{project,created_by}', 'project.created_by');
  v_at := bootstrap_at(p_bundle#>>'{project,created_at}', 'project');
  insert into projects (name, created_at, created_by) values (p_bundle#>>'{project,name}', v_at, v_who) returning id into v_proj;
  insert into bootstrap_provenance (load_id, project_id, row_table, row_id, source_ref, original_actor, original_at, loaded_by, loaded_at)
    values (v_load, v_proj, 'projects', v_proj, coalesce(p_bundle->>'source_commit', 'seed'), v_who, v_at, p_actor, v_now);
  for v_x in select * from jsonb_array_elements(coalesce(p_bundle#>'{project,members}', '[]'::jsonb)) loop
    insert into memberships (project_id, user_id, effective_from, created_by)
      values (v_proj, bootstrap_person(v_x #>> '{}', 'project.members'), v_at, v_who);
  end loop;
  v_approver := bootstrap_person(p_bundle#>>'{project,approver}', 'project.approver');
  insert into approver_assignments (project_id, user_id, effective_from, created_by) values (v_proj, v_approver, v_at, v_who);

  for v_p in select * from jsonb_array_elements(coalesce(p_bundle->'packages', '[]'::jsonb)) loop
    v_who := bootstrap_person(v_p->>'created_by', 'package ' || coalesce(v_p->>'key', '?'));
    v_at := bootstrap_at(v_p->>'created_at', 'package ' || coalesce(v_p->>'key', '?'));
    insert into packages (project_id, title, created_at, created_by) values (v_proj, v_p->>'title', v_at, v_who) returning id into v_pkg;
    insert into bootstrap_provenance (load_id, project_id, row_table, row_id, source_ref, original_actor, original_at, loaded_by, loaded_at)
      values (v_load, v_proj, 'packages', v_pkg, coalesce(v_p->>'key', 'seed'), v_who, v_at, p_actor, v_now);
    v_prev_rev := null; v_cur := null;
    for v_r in select * from jsonb_array_elements(coalesce(v_p->'revisions', '[]'::jsonb)) order by (value->>'rev')::int loop
      v_who := bootstrap_person(v_r->>'created_by', format('%s rev %s', v_p->>'key', v_r->>'rev'));
      v_at := bootstrap_at(v_r->>'created_at', format('%s rev %s', v_p->>'key', v_r->>'rev'));
      v_content_sha := canonical_sha256(v_r->'content');
      v_g := v_r->'gate1';
      if v_g is not null and jsonb_typeof(v_g) = 'object' and v_g->>'verdict' = 'approve' then
        v_src := coalesce(v_g->>'source', format('%s rev %s gate 1', v_p->>'key', v_r->>'rev'));
        -- C-11 as recorded: an approver who contributed needs another member's review of the same content
        v_contrib := exists (select 1 from jsonb_array_elements(coalesce(v_r->'contributions', '[]'::jsonb)) c
                             where lower(c->>'human') = lower(v_g->>'actor'));
        v_ok := exists (select 1 from jsonb_array_elements(coalesce(v_r->'reviews', '[]'::jsonb)) w
                        where lower(w->>'reviewer') <> lower(v_g->>'actor') and coalesce((w->>'blocking')::int, 0) = 0);
        if v_contrib and not v_ok then
          raise exception 'ERR_UNPROCESSABLE: the Gate 1 approval % has no review by another member, and its approver contributed: an unevidenced verdict is not loaded', v_src using errcode = 'P0001';
        end if;
        v_status := 'approved';
      else
        v_status := 'draft';
      end if;
      insert into package_revisions (package_id, project_id, rev, predecessor_id, content, content_sha256, status, created_at, created_by)
        values (v_pkg, v_proj, (v_r->>'rev')::int, v_prev_rev, v_r->'content', v_content_sha, v_status, v_at, v_who) returning id into v_rev;
      insert into bootstrap_provenance (load_id, project_id, row_table, row_id, source_ref, original_actor, original_at, loaded_by, loaded_at)
        values (v_load, v_proj, 'package_revisions', v_rev, format('%s rev %s', v_p->>'key', v_r->>'rev'), v_who, v_at, p_actor, v_now);
      for v_x in select * from jsonb_array_elements(coalesce(v_r->'contributions', '[]'::jsonb)) loop
        v_who := bootstrap_person(v_x->>'human', 'contribution ' || coalesce(v_x->>'source', '?'));
        insert into contributions (revision_id, project_id, human_id, kind, agent_label, subject_sha256, created_at, created_by)
          values (v_rev, v_proj, v_who, v_x->>'kind', nullif(v_x->>'agent_label', ''), v_content_sha, v_at, v_who) returning id into v_dec;
        insert into bootstrap_provenance (load_id, project_id, row_table, row_id, source_ref, original_actor, original_at, loaded_by, loaded_at)
          values (v_load, v_proj, 'contributions', v_dec, coalesce(v_x->>'source', 'seed'), v_who, v_at, p_actor, v_now);
      end loop;
      for v_x in select * from jsonb_array_elements(coalesce(v_r->'reviews', '[]'::jsonb)) loop
        v_who := bootstrap_person(v_x->>'reviewer', 'review ' || coalesce(v_x->>'source', '?'));
        v_at := bootstrap_at(v_x->>'at', 'review ' || coalesce(v_x->>'source', '?'));
        insert into reviews (revision_id, project_id, reviewer_id, subject_sha256, blocking_count, examined, created_at)
          values (v_rev, v_proj, v_who, v_content_sha, coalesce((v_x->>'blocking')::int, 0), v_x->>'examined', v_at) returning id into v_dec;
        insert into bootstrap_provenance (load_id, project_id, row_table, row_id, source_ref, original_actor, original_at, loaded_by, loaded_at)
          values (v_load, v_proj, 'reviews', v_dec, coalesce(v_x->>'source', 'seed'), v_who, v_at, p_actor, v_now);
      end loop;
      if v_status = 'approved' then
        v_who := bootstrap_person(v_g->>'actor', 'Gate 1 ' || v_src);
        v_at := bootstrap_at(v_g->>'at', 'Gate 1 ' || v_src);
        insert into decisions (project_id, package_id, revision_id, gate, verdict, subject_sha256, actor_id, decided_at, request_id, rationale)
          values (v_proj, v_pkg, v_rev, 1, 'approve', v_content_sha, v_who, v_at, gen_random_uuid(), nullif(btrim(coalesce(v_g->>'rationale', '')), ''))
          returning id into v_dec;
        insert into bootstrap_provenance (load_id, project_id, row_table, row_id, source_ref, original_actor, original_at, loaded_by, loaded_at)
          values (v_load, v_proj, 'decisions', v_dec, v_src, v_who, v_at, p_actor, v_now);
        if v_cur is not null then update package_revisions set status = 'superseded' where id = v_cur; end if;
        v_cur := v_rev;
      end if;
      v_prev_rev := v_rev;
    end loop;
    if v_cur is not null then update packages set current_approved_revision = v_cur where id = v_pkg; end if;

    -- Gate 2: the delivery, its one submission with its evidence, the reviewer's assessments, then the decision
    for v_g in select * from jsonb_array_elements(coalesce(v_p->'gate2', '[]'::jsonb)) loop
      v_src := coalesce(v_g->>'source', v_p->>'key' || ' gate 2');
      select id, content_sha256 into v_rev, v_content_sha from package_revisions where package_id = v_pkg and rev = (v_g->>'revision')::int and status in ('approved', 'superseded');
      if v_rev is null then
        raise exception 'ERR_UNPROCESSABLE: the Gate 2 acceptance % names a revision of % that is not approved', v_src, v_p->>'key' using errcode = 'P0001';
      end if;
      if coalesce(v_g#>>'{delivery,manifest_sha256}', '') !~ '^[0-9a-f]{64}$' or v_g->'review' is null
         or lower(coalesce(v_g#>>'{review,reviewer}', '')) = lower(coalesce(v_g->>'actor', ''))
         or exists (select 1 from jsonb_array_elements(coalesce((select content->'criteria' from package_revisions where id = v_rev), '[]'::jsonb)) c
                    where not exists (select 1 from jsonb_array_elements(coalesce(v_g->'evidence', '[]'::jsonb)) e
                                      where e->>'criterion_id' = c->>'id' and e->>'result' = 'pass' and coalesce(e->>'report_sha256', '') ~ '^[0-9a-f]{64}$')) then
        raise exception 'ERR_UNPROCESSABLE: the Gate 2 acceptance % lacks its evidence (a delivery manifest digest, passing evidence with a report digest for every criterion, a review by another member): an unevidenced verdict is not loaded', v_src using errcode = 'P0001';
      end if;
      v_who := bootstrap_person(v_g#>>'{delivery,submitter}', 'delivery of ' || v_src);
      v_at := bootstrap_at(v_g#>>'{delivery,submitted_at}', 'delivery of ' || v_src);
      insert into deliveries (project_id, package_id, title, created_at, created_by) values (v_proj, v_pkg, v_g#>>'{delivery,title}', v_at, v_who) returning id into v_del;
      insert into submissions (delivery_id, project_id, package_id, version, revision_id, revision_sha256, output_ref, tool_label, note, submitter_id, content_sha256, request_id, created_at)
        values (v_del, v_proj, v_pkg, 1, v_rev, v_content_sha, v_g#>>'{delivery,commit}', 'seed', 'manifest ' || (v_g#>>'{delivery,manifest_sha256}'), v_who,
                canonical_sha256(v_g->'delivery'), gen_random_uuid(), v_at) returning id into v_sub;
      insert into bootstrap_provenance (load_id, project_id, row_table, row_id, source_ref, original_actor, original_at, loaded_by, loaded_at)
        values (v_load, v_proj, 'deliveries', v_del, v_src, v_who, v_at, p_actor, v_now), (v_load, v_proj, 'submissions', v_sub, v_src, v_who, v_at, p_actor, v_now);
      for v_e in select * from jsonb_array_elements(v_g->'evidence') loop
        insert into evidence_items (submission_id, project_id, criterion_id, result, summary, check_ref)
          values (v_sub, v_proj, v_e->>'criterion_id', v_e->>'result', v_e->>'summary',
                  coalesce(v_e->>'check_ref', 'check') || ' report-sha256:' || (v_e->>'report_sha256')) returning id into v_dec;
        insert into bootstrap_provenance (load_id, project_id, row_table, row_id, source_ref, original_actor, original_at, loaded_by, loaded_at)
          values (v_load, v_proj, 'evidence_items', v_dec, v_src, v_who, v_at, p_actor, v_now);
      end loop;
      v_who := bootstrap_person(v_g#>>'{review,reviewer}', 'review of ' || v_src);
      v_at := bootstrap_at(v_g#>>'{review,at}', 'review of ' || v_src);
      for v_crit in select distinct e->>'criterion_id' from jsonb_array_elements(v_g->'evidence') e loop
        insert into assessments (submission_id, project_id, criterion_id, version, verdict, rationale, assessor_id, request_id, created_at)
          values (v_sub, v_proj, v_crit, 1, 'satisfied', 'as recorded in ' || coalesce(v_g#>>'{review,source}', 'the review'), v_who, gen_random_uuid(), v_at)
          returning id into v_dec;
        insert into bootstrap_provenance (load_id, project_id, row_table, row_id, source_ref, original_actor, original_at, loaded_by, loaded_at)
          values (v_load, v_proj, 'assessments', v_dec, coalesce(v_g#>>'{review,source}', v_src), v_who, v_at, p_actor, v_now);
      end loop;
      v_who := bootstrap_person(v_g->>'actor', 'Gate 2 ' || v_src);
      v_at := bootstrap_at(v_g->>'at', 'Gate 2 ' || v_src);
      insert into decisions (project_id, package_id, revision_id, gate, verdict, subject_sha256, actor_id, decided_at, request_id, submission_id, generated_scope, rationale)
        values (v_proj, v_pkg, v_rev, 2, 'accept', v_content_sha, v_who, v_at, gen_random_uuid(), v_sub, v_g->'generated_scope', nullif(btrim(coalesce(v_g->>'rationale', '')), ''))
        returning id into v_dec;
      insert into bootstrap_provenance (load_id, project_id, row_table, row_id, source_ref, original_actor, original_at, loaded_by, loaded_at)
        values (v_load, v_proj, 'decisions', v_dec, v_src, v_who, v_at, p_actor, v_now);
    end loop;
  end loop;

  -- tasks: reported progress, never acceptance
  for v_x in select * from jsonb_array_elements(coalesce(p_bundle->'tasks', '[]'::jsonb)) loop
    select id into v_pkg from packages where project_id = v_proj and id in (select row_id from bootstrap_provenance where row_table = 'packages' and source_ref = v_x->>'package' and load_id = v_load);
    if v_pkg is null then raise exception 'ERR_UNPROCESSABLE: task % names an unknown package %', v_x->>'id', v_x->>'package' using errcode = 'P0001'; end if;
    v_who := bootstrap_person(v_x->>'by', 'task ' || coalesce(v_x->>'id', '?'));
    v_at := bootstrap_at(v_x->>'at', 'task ' || coalesce(v_x->>'id', '?'));
    insert into progress_reports (package_id, project_id, task_ref, status, note, created_at, created_by)
      values (v_pkg, v_proj, v_x->>'id', v_x->>'status', v_x->>'note', v_at, v_who) returning id into v_dec;
    insert into bootstrap_provenance (load_id, project_id, row_table, row_id, source_ref, original_actor, original_at, loaded_by, loaded_at)
      values (v_load, v_proj, 'progress_reports', v_dec, coalesce(v_x->>'source', v_x->>'id'), v_who, v_at, p_actor, v_now);
  end loop;

  select coalesce(jsonb_object_agg(row_table, n), '{}'::jsonb) into v_n
    from (select row_table, count(*) as n from bootstrap_provenance where load_id = v_load group by row_table) t;
  insert into bootstrap_loads (id, bundle_sha256, source_commit, project_id, loaded_by, loaded_at, result, request_id)
    values (v_load, v_sha, coalesce(p_bundle->>'source_commit', ''), v_proj, p_actor, v_now,
            jsonb_build_object('status', 'loaded', 'project_id', v_proj, 'bundle_sha256', v_sha, 'rows', v_n), p_request_id);
  return jsonb_build_object('status', 'loaded', 'project_id', v_proj, 'bundle_sha256', v_sha, 'rows', v_n);
end $$;

-- provenance of one loaded row, for a current member of its project or S; null otherwise (the GUI's line on the record's page)
create or replace function bootstrap_provenance_of(p_project uuid, p_table text, p_row uuid, p_actor uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('source_ref', p.source_ref, 'original_actor', u.email, 'original_at', p.original_at,
                            'loaded_by', l.email, 'loaded_at', p.loaded_at)
    from bootstrap_provenance p join users u on u.id = p.original_actor join users l on l.id = p.loaded_by
   where p.project_id = p_project and p.row_table = p_table and p.row_id = p_row
     and (is_current_member(p_project, p_actor) or is_org_admin(p_actor));
$$;

-- the seed load as S sees it on the administration page: not loaded, or the load (digest, commit, rows per table, time, loader)
create or replace function bootstrap_load_view(p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN: only an organization admin (S) sees the seed load' using errcode = 'P0001'; end if;
  select jsonb_build_object('loaded', true, 'bundle_sha256', l.bundle_sha256, 'source_commit', l.source_commit, 'project', p.name,
                            'rows', l.result->'rows', 'loaded_at', l.loaded_at, 'loaded_by', u.email)
    into v from bootstrap_loads l join projects p on p.id = l.project_id join users u on u.id = l.loaded_by limit 1;
  return coalesce(v, jsonb_build_object('loaded', false));
end $$;

revoke all on function bootstrap_person(text, text) from public, anon, authenticated;
revoke all on function bootstrap_at(text, text) from public, anon, authenticated;
revoke all on function bootstrap_load(jsonb, uuid, uuid) from public, anon, authenticated;
revoke all on function bootstrap_provenance_of(uuid, text, uuid, uuid) from public, anon, authenticated;
revoke all on function bootstrap_load_view(uuid) from public, anon, authenticated;
grant execute on function bootstrap_load_view(uuid) to service_role;
grant execute on function bootstrap_load(jsonb, uuid, uuid) to service_role;
grant execute on function bootstrap_provenance_of(uuid, text, uuid, uuid) to service_role;
