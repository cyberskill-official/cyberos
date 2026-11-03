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

-- a recorded time: ISO 8601 with Z or an offset, read in UTC whatever the session's time zone (no "now", "infinity" or local times)
create or replace function bootstrap_at(p text, p_where text) returns timestamptz
language plpgsql stable set search_path = public set timezone = 'UTC' as $$
begin
  if p is null or p !~ '^\d{4}-\d{2}-\d{2}[T ]([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,6})?)?(Z|[+-](0\d|1[0-4])(:?[0-5]\d)?)$' then
    raise exception 'ERR_UNPROCESSABLE: % needs a time in ISO 8601 with Z or an offset, not %', p_where, coalesce(p, '(none)') using errcode = 'P0001';
  end if;
  return p::timestamptz;
exception when invalid_datetime_format or datetime_field_overflow or invalid_time_zone_displacement_value then
  raise exception 'ERR_UNPROCESSABLE: % has an unreadable time %', p_where, p using errcode = 'P0001';
end $$;

create or replace function bootstrap_prov(p_load uuid, p_project uuid, p_table text, p_row uuid, p_source text, p_actor uuid, p_at timestamptz, p_by uuid, p_now timestamptz)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform maintenance_guard();   -- every write function carries the guard first (DEC-126), this helper too
  insert into bootstrap_provenance (load_id, project_id, row_table, row_id, source_ref, original_actor, original_at, loaded_by, loaded_at)
  values (p_load, p_project, p_table, p_row, p_source, p_actor, p_at, p_by, p_now);
end $$;

create or replace function bootstrap_load(p_bundle jsonb, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_sha text; v_prev bootstrap_loads; v_load uuid := gen_random_uuid(); v_now timestamptz := now();
  v_proj uuid; v_pkg uuid; v_rev uuid; v_prev_rev uuid; v_prev_status text; v_cur uuid; v_id uuid; v_del uuid; v_sub uuid;
  v_p jsonb; v_r jsonb; v_x jsonb; v_g jsonb; v_who uuid; v_at timestamptz; v_src text; v_where text;
  v_sha_c text; v_approver uuid; v_members uuid[] := '{}'; v_n jsonb; v_status text; v_crit text[]; v_ev text[];
  v_keys text[] := '{}'; v_g1 jsonb; v_expect int; v_reviewer uuid; v_submitter uuid; v_blockers jsonb; v_rev_at timestamptz;
begin
  perform maintenance_guard();
  lock table bootstrap_loads in exclusive mode;   -- one load at a time; a second waits and then sees the first
  if not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: only an organization admin (S) loads the seed' using errcode = 'P0001';
  end if;
  if p_bundle is null or jsonb_typeof(p_bundle) <> 'object' or p_bundle->>'schema' is distinct from 'sdd-seed/1'
     or jsonb_typeof(p_bundle->'project') is distinct from 'object' or jsonb_typeof(p_bundle->'packages') is distinct from 'array'
     or coalesce(jsonb_typeof(p_bundle->'tasks'), 'array') <> 'array' or coalesce(btrim(p_bundle#>>'{project,name}'), '') = '' then
    raise exception 'ERR_UNPROCESSABLE: the seed bundle must be an object of schema sdd-seed/1 with a named project, a packages array and a tasks array' using errcode = 'P0001';
  end if;
  v_sha := canonical_sha256(p_bundle);
  select * into v_prev from bootstrap_loads limit 1;
  if v_prev.id is not null then
    if v_prev.bundle_sha256 = v_sha then return v_prev.result || jsonb_build_object('status', 'already-loaded'); end if;
    raise exception 'ERR_CONFLICT: the seed is already loaded (bundle %); a load happens once', left(v_prev.bundle_sha256, 12) using errcode = 'P0001';
  end if;

  -- the project, its members and its approver, as recorded; every person named below must be one of these members
  v_who := bootstrap_person(p_bundle#>>'{project,created_by}', 'project.created_by');
  v_at := bootstrap_at(p_bundle#>>'{project,created_at}', 'project');
  insert into projects (name, created_at, created_by) values (p_bundle#>>'{project,name}', v_at, v_who) returning id into v_proj;
  perform bootstrap_prov(v_load, v_proj, 'projects', v_proj, coalesce(p_bundle->>'source_commit', 'seed'), v_who, v_at, p_actor, v_now);
  if coalesce(jsonb_typeof(p_bundle#>'{project,members}'), '') <> 'array' then
    raise exception 'ERR_UNPROCESSABLE: project.members must list the members' using errcode = 'P0001';
  end if;
  for v_x in select * from jsonb_array_elements(p_bundle#>'{project,members}') loop
    v_id := bootstrap_person(v_x #>> '{}', 'project.members');
    if v_id = any(v_members) then raise exception 'ERR_UNPROCESSABLE: project.members names % twice', v_x #>> '{}' using errcode = 'P0001'; end if;
    v_members := v_members || v_id;
    insert into memberships (project_id, user_id, effective_from, created_by) values (v_proj, v_id, v_at, v_who) returning id into v_id;
    perform bootstrap_prov(v_load, v_proj, 'memberships', v_id, 'project.members', v_who, v_at, p_actor, v_now);
  end loop;
  if not (select created_by from projects where id = v_proj) = any(v_members) then raise exception 'ERR_UNPROCESSABLE: the project was created by a non-member' using errcode = 'P0001'; end if;
  v_approver := bootstrap_person(p_bundle#>>'{project,approver}', 'project.approver');
  if not v_approver = any(v_members) then raise exception 'ERR_UNPROCESSABLE: the approver % is not a project member', p_bundle#>>'{project,approver}' using errcode = 'P0001'; end if;
  insert into approver_assignments (project_id, user_id, effective_from, created_by) values (v_proj, v_approver, v_at, v_who) returning id into v_id;
  perform bootstrap_prov(v_load, v_proj, 'approver_assignments', v_id, 'project.approver', v_who, v_at, p_actor, v_now);

  for v_p in select * from jsonb_array_elements(p_bundle->'packages') loop
    if coalesce(btrim(v_p->>'key'), '') = '' or v_p->>'key' = any(v_keys) or coalesce(btrim(v_p->>'title'), '') = ''
       or jsonb_typeof(v_p->'revisions') is distinct from 'array' or coalesce(jsonb_typeof(v_p->'gate2'), 'array') <> 'array' then
      raise exception 'ERR_UNPROCESSABLE: a package needs a unique key, a title, a revisions array and a gate2 array (%)', coalesce(v_p->>'key', '(no key)') using errcode = 'P0001';
    end if;
    v_keys := v_keys || (v_p->>'key');
    v_who := bootstrap_person(v_p->>'created_by', 'package ' || (v_p->>'key'));
    if not v_who = any(v_members) then raise exception 'ERR_UNPROCESSABLE: package % was created by a non-member', v_p->>'key' using errcode = 'P0001'; end if;
    v_at := bootstrap_at(v_p->>'created_at', 'package ' || (v_p->>'key'));
    insert into packages (project_id, title, created_at, created_by) values (v_proj, v_p->>'title', v_at, v_who) returning id into v_pkg;
    perform bootstrap_prov(v_load, v_proj, 'packages', v_pkg, v_p->>'key', v_who, v_at, p_actor, v_now);
    v_prev_rev := null; v_prev_status := null; v_cur := null; v_g1 := '{}'::jsonb; v_expect := 1;
    for v_r in select * from jsonb_array_elements(v_p->'revisions') order by (value->>'rev')::int loop
      v_where := format('%s rev %s', v_p->>'key', v_r->>'rev');
      if (v_r->>'rev')::int is distinct from v_expect or jsonb_typeof(v_r->'content') is distinct from 'object' then
        raise exception 'ERR_UNPROCESSABLE: % : revisions are numbered 1, 2, … without gaps and each has its content', v_where using errcode = 'P0001';
      end if;
      v_expect := v_expect + 1;
      v_who := bootstrap_person(v_r->>'created_by', v_where);
      if not v_who = any(v_members) then raise exception 'ERR_UNPROCESSABLE: % was created by a non-member', v_where using errcode = 'P0001'; end if;
      v_rev_at := bootstrap_at(v_r->>'created_at', v_where);
      if v_prev_rev is not null and v_rev_at < (select created_at from package_revisions where id = v_prev_rev) then
        raise exception 'ERR_UNPROCESSABLE: % is dated before the revision it follows', v_where using errcode = 'P0001';
      end if;
      v_sha_c := canonical_sha256(v_r->'content');
      v_g := v_r->'gate1';
      if v_g is not null and jsonb_typeof(v_g) <> 'null' and v_g->>'verdict' is distinct from 'approve' then
        raise exception 'ERR_UNPROCESSABLE: % : only Gate 1 approvals are loaded (verdict %)', v_where, v_g->>'verdict' using errcode = 'P0001';
      end if;
      v_status := case when v_g is not null and jsonb_typeof(v_g) = 'object' then 'approved' else 'draft' end;
      -- gate1_approve's own rule: an approval replaces the current approved revision directly, never across a draft (ERR_STALE there)
      if v_status = 'approved' and v_cur is not null and v_prev_rev is distinct from v_cur then
        raise exception 'ERR_UNPROCESSABLE: % is approved over a draft, not over the current approved revision', v_where using errcode = 'P0001';
      end if;
      insert into package_revisions (package_id, project_id, rev, predecessor_id, content, content_sha256, status, created_at, created_by)
        values (v_pkg, v_proj, (v_r->>'rev')::int, v_prev_rev, v_r->'content', v_sha_c, 'draft', v_rev_at, v_who) returning id into v_rev;
      perform bootstrap_prov(v_load, v_proj, 'package_revisions', v_rev, v_where, v_who, v_rev_at, p_actor, v_now);
      for v_x in select * from jsonb_array_elements(coalesce(v_r->'contributions', '[]'::jsonb)) loop
        v_id := bootstrap_person(v_x->>'human', 'contribution ' || coalesce(v_x->>'source', v_where));
        if not v_id = any(v_members) then raise exception 'ERR_UNPROCESSABLE: contribution % names a non-member', coalesce(v_x->>'source', v_where) using errcode = 'P0001'; end if;
        insert into contributions (revision_id, project_id, human_id, kind, agent_label, subject_sha256, created_at, created_by)
          values (v_rev, v_proj, v_id, v_x->>'kind', nullif(v_x->>'agent_label', ''), v_sha_c, v_rev_at, v_id) returning id into v_del;
        perform bootstrap_prov(v_load, v_proj, 'contributions', v_del, coalesce(v_x->>'source', v_where), v_id, v_rev_at, p_actor, v_now);
      end loop;
      for v_x in select * from jsonb_array_elements(coalesce(v_r->'reviews', '[]'::jsonb)) loop
        v_src := coalesce(v_x->>'source', v_where || ' review');
        v_id := bootstrap_person(v_x->>'reviewer', 'review ' || v_src);
        if not v_id = any(v_members) then raise exception 'ERR_UNPROCESSABLE: review % names a non-member', v_src using errcode = 'P0001'; end if;
        if coalesce(v_x->>'blocking', '0') !~ '^\d+$' then raise exception 'ERR_UNPROCESSABLE: review % : blocking must be a count', v_src using errcode = 'P0001'; end if;
        v_at := bootstrap_at(v_x->>'at', 'review ' || v_src);
        insert into reviews (revision_id, project_id, reviewer_id, subject_sha256, findings, blocking_count, examined, created_at)
          values (v_rev, v_proj, v_id, v_sha_c, coalesce(v_x->'findings', '[]'::jsonb), (coalesce(v_x->>'blocking', '0'))::int, v_x->>'examined', v_at) returning id into v_del;
        perform bootstrap_prov(v_load, v_proj, 'reviews', v_del, v_src, v_id, v_at, p_actor, v_now);
      end loop;
      if v_status = 'approved' then
        v_src := coalesce(v_g->>'source', v_where || ' gate 1');
        v_who := bootstrap_person(v_g->>'actor', 'Gate 1 ' || v_src);
        v_at := bootstrap_at(v_g->>'at', 'Gate 1 ' || v_src);
        -- the evidence of a Gate 1 approval, as gate1_approve requires it: the designated approver, ready content with a declared
        -- contribution, no review with a blocking finding, and another member's review when the approver contributed (C-09, C-11)
        if v_who <> v_approver then raise exception 'ERR_UNPROCESSABLE: the Gate 1 approval % is not by the designated approver', v_src using errcode = 'P0001'; end if;
        if v_at < v_rev_at or v_at <= coalesce((select max((value)::timestamptz) from jsonb_each_text(v_g1)), '-infinity') then
          raise exception 'ERR_UNPROCESSABLE: the Gate 1 approval % is dated before its revision or before the package''s previous approval', v_src using errcode = 'P0001';
        end if;
        v_blockers := readiness_blockers(v_r->'content', v_rev);
        if jsonb_array_length(v_blockers) > 0 then
          raise exception 'ERR_UNPROCESSABLE: the Gate 1 approval % is on content that was not ready: %', v_src, v_blockers using errcode = 'P0001';
        end if;
        if exists (select 1 from reviews where revision_id = v_rev and blocking_count > 0) then
          raise exception 'ERR_UNPROCESSABLE: the Gate 1 approval % has a review with a blocking finding: an unevidenced verdict is not loaded', v_src using errcode = 'P0001';
        end if;
        if exists (select 1 from contributions where revision_id = v_rev and human_id = v_who)
           and not exists (select 1 from reviews where revision_id = v_rev and reviewer_id <> v_who and created_at <= v_at) then
          raise exception 'ERR_UNPROCESSABLE: the Gate 1 approval % has no review by another member dated by its time, and its approver contributed: an unevidenced verdict is not loaded', v_src using errcode = 'P0001';
        end if;
        update package_revisions set status = 'approved' where id = v_rev;
        insert into decisions (project_id, package_id, revision_id, gate, verdict, subject_sha256, actor_id, decided_at, request_id, rationale)
          values (v_proj, v_pkg, v_rev, 1, 'approve', v_sha_c, v_who, v_at, gen_random_uuid(), nullif(btrim(coalesce(v_g->>'rationale', '')), ''))
          returning id into v_id;
        perform bootstrap_prov(v_load, v_proj, 'decisions', v_id, v_src, v_who, v_at, p_actor, v_now);
        if v_cur is not null then update package_revisions set status = 'superseded' where id = v_cur; end if;
        v_cur := v_rev; v_g1 := v_g1 || jsonb_build_object(v_r->>'rev', v_at);
      end if;
      v_prev_rev := v_rev; v_prev_status := v_status;
    end loop;
    if v_cur is not null then update packages set current_approved_revision = v_cur where id = v_pkg; end if;

    -- Gate 2: the delivery, its submission with declarations, evidence and the evidence reviewer's review and assessments, then the
    -- decision; the product's own acceptance check (acceptance_blockers_unscoped) must pass on what was loaded
    for v_g in select * from jsonb_array_elements(coalesce(v_p->'gate2', '[]'::jsonb)) loop
      v_src := coalesce(v_g->>'source', v_p->>'key' || ' gate 2');
      v_at := bootstrap_at(v_g->>'at', 'Gate 2 ' || v_src);
      select id, content_sha256 into v_rev, v_sha_c from package_revisions where package_id = v_pkg and rev = (v_g->>'revision')::int and status in ('approved', 'superseded');
      -- current at the time of the verdict: approved before it, and no later revision approved by then (AC-14)
      if v_rev is null or (v_g1->>(v_g->>'revision'))::timestamptz >= v_at
         or exists (select 1 from jsonb_each_text(v_g1) e where e.key::int > (v_g->>'revision')::int and e.value::timestamptz <= v_at) then
        raise exception 'ERR_UNPROCESSABLE: the Gate 2 acceptance % names a revision of % that was not the current approved one at its time', v_src, v_p->>'key' using errcode = 'P0001';
      end if;
      v_who := bootstrap_person(v_g->>'actor', 'Gate 2 ' || v_src);
      v_submitter := bootstrap_person(v_g#>>'{delivery,submitter}', 'delivery of ' || v_src);
      v_reviewer := bootstrap_person(v_g#>>'{review,reviewer}', 'review of ' || v_src);
      v_crit := revision_criteria(v_rev);
      select coalesce(array_agg(distinct e->>'criterion_id'), '{}') into v_ev from jsonb_array_elements(coalesce(v_g->'evidence', '[]'::jsonb)) e;
      if v_who <> v_approver or not v_submitter = any(v_members) or not v_reviewer = any(v_members)
         or v_reviewer in (v_who, v_submitter) or coalesce(v_g#>>'{delivery,manifest_sha256}', '') !~ '^[0-9a-f]{64}$'
         or coalesce(btrim(v_g#>>'{review,examined}'), '') = '' or cardinality(v_crit) = 0
         or not (v_crit <@ v_ev and v_ev <@ v_crit)
         or exists (select 1 from jsonb_array_elements(v_g->'evidence') e where e->>'result' <> 'pass' or coalesce(e->>'report_sha256', '') !~ '^[0-9a-f]{64}$')
         or jsonb_typeof(v_g#>'{delivery,declarations}') is distinct from 'array' then
        raise exception 'ERR_UNPROCESSABLE: the Gate 2 acceptance % lacks its evidence (by the designated approver; a delivery manifest digest; declarations; passing evidence with a report digest for exactly the revision''s criteria; a review by a member who is neither the approver nor the submitter): an unevidenced verdict is not loaded', v_src using errcode = 'P0001';
      end if;
      v_rev_at := bootstrap_at(v_g#>>'{delivery,submitted_at}', 'delivery of ' || v_src);
      insert into deliveries (project_id, package_id, title, created_at, created_by) values (v_proj, v_pkg, v_g#>>'{delivery,title}', v_rev_at, v_submitter) returning id into v_del;
      insert into submissions (delivery_id, project_id, package_id, version, revision_id, revision_sha256, output_ref, tool_label, note, submitter_id, content_sha256, request_id, created_at)
        values (v_del, v_proj, v_pkg, 1, v_rev, v_sha_c, v_g#>>'{delivery,commit}', 'seed', 'manifest ' || (v_g#>>'{delivery,manifest_sha256}'), v_submitter,
                canonical_sha256(v_g->'delivery'), gen_random_uuid(), v_rev_at) returning id into v_sub;
      perform bootstrap_prov(v_load, v_proj, 'deliveries', v_del, v_src, v_submitter, v_rev_at, p_actor, v_now);
      perform bootstrap_prov(v_load, v_proj, 'submissions', v_sub, v_src, v_submitter, v_rev_at, p_actor, v_now);
      for v_x in select * from jsonb_array_elements(v_g#>'{delivery,declarations}') loop
        v_id := bootstrap_person(v_x->>'human', 'declaration of ' || v_src);
        if not v_id = any(v_members) then raise exception 'ERR_UNPROCESSABLE: a declaration of % names a non-member', v_src using errcode = 'P0001'; end if;
        insert into submission_declarations (submission_id, project_id, human_id, role, agent_label) values (v_sub, v_proj, v_id, v_x->>'role', nullif(v_x->>'agent_label', '')) returning id into v_del;
        perform bootstrap_prov(v_load, v_proj, 'submission_declarations', v_del, v_src, v_id, v_rev_at, p_actor, v_now);
      end loop;
      if exists (select 1 from submission_declarations where submission_id = v_sub and human_id = v_reviewer) then
        raise exception 'ERR_UNPROCESSABLE: the Gate 2 acceptance % is reviewed by a declared contributor or operator (REQ-ACC-07)', v_src using errcode = 'P0001';
      end if;
      for v_x in select * from jsonb_array_elements(v_g->'evidence') loop
        insert into evidence_items (submission_id, project_id, criterion_id, result, summary, check_ref)
          values (v_sub, v_proj, v_x->>'criterion_id', 'pass', v_x->>'summary', coalesce(v_x->>'check_ref', 'check') || ' report-sha256:' || (v_x->>'report_sha256')) returning id into v_del;
        perform bootstrap_prov(v_load, v_proj, 'evidence_items', v_del, v_src, v_submitter, v_rev_at, p_actor, v_now);
      end loop;
      if v_rev_at < (v_g1->>(v_g->>'revision'))::timestamptz
         or bootstrap_at(v_g#>>'{review,at}', 'review of ' || v_src) < v_rev_at or bootstrap_at(v_g#>>'{review,at}', 'review of ' || v_src) > v_at then
        raise exception 'ERR_UNPROCESSABLE: the Gate 2 acceptance % : its revision''s approval, delivery, review and verdict are not in that order in time', v_src using errcode = 'P0001';
      end if;
      v_rev_at := bootstrap_at(v_g#>>'{review,at}', 'review of ' || v_src);
      insert into submission_reviews (submission_id, project_id, reviewer_id, subject_sha256, examined, request_id, created_at)
        values (v_sub, v_proj, v_reviewer, (select content_sha256 from submissions where id = v_sub), v_g#>>'{review,examined}', gen_random_uuid(), v_rev_at) returning id into v_del;
      perform bootstrap_prov(v_load, v_proj, 'submission_reviews', v_del, coalesce(v_g#>>'{review,source}', v_src), v_reviewer, v_rev_at, p_actor, v_now);
      foreach v_src in array v_crit loop
        insert into assessments (submission_id, project_id, criterion_id, version, verdict, rationale, assessor_id, request_id, created_at)
          values (v_sub, v_proj, v_src, 1, 'satisfied', 'as recorded in ' || coalesce(v_g#>>'{review,source}', 'the review'), v_reviewer, gen_random_uuid(), v_rev_at)
          returning id into v_del;
        perform bootstrap_prov(v_load, v_proj, 'assessments', v_del, coalesce(v_g#>>'{review,source}', 'review'), v_reviewer, v_rev_at, p_actor, v_now);
      end loop;
      v_src := coalesce(v_g->>'source', v_p->>'key' || ' gate 2');
      update packages set current_approved_revision = v_rev where id = v_pkg;   -- the revision current at the verdict's time (checked above)
      v_blockers := acceptance_blockers_unscoped(v_sub);
      if jsonb_array_length(v_blockers) > 0 then
        raise exception 'ERR_UNPROCESSABLE: the Gate 2 acceptance % fails the acceptance check as loaded: %', v_src, v_blockers using errcode = 'P0001';
      end if;
      insert into decisions (project_id, package_id, revision_id, gate, verdict, subject_sha256, actor_id, decided_at, request_id, submission_id, generated_scope, rationale)
        values (v_proj, v_pkg, v_rev, 2, 'accept', v_sha_c, v_who, v_at, gen_random_uuid(), v_sub, v_g->'generated_scope', nullif(btrim(coalesce(v_g->>'rationale', '')), ''))
        returning id into v_id;
      perform bootstrap_prov(v_load, v_proj, 'decisions', v_id, v_src, v_who, v_at, p_actor, v_now);
    end loop;
    if v_cur is not null then update packages set current_approved_revision = v_cur where id = v_pkg; end if;
  end loop;

  -- tasks: reported progress, never acceptance
  for v_x in select * from jsonb_array_elements(coalesce(p_bundle->'tasks', '[]'::jsonb)) loop
    select row_id into v_pkg from bootstrap_provenance where load_id = v_load and row_table = 'packages' and source_ref = v_x->>'package';
    if v_pkg is null then raise exception 'ERR_UNPROCESSABLE: task % names an unknown package %', v_x->>'id', v_x->>'package' using errcode = 'P0001'; end if;
    v_who := bootstrap_person(v_x->>'by', 'task ' || coalesce(v_x->>'id', '?'));
    if not v_who = any(v_members) then raise exception 'ERR_UNPROCESSABLE: task % was reported by a non-member', v_x->>'id' using errcode = 'P0001'; end if;
    v_at := bootstrap_at(v_x->>'at', 'task ' || coalesce(v_x->>'id', '?'));
    insert into progress_reports (package_id, project_id, task_ref, status, note, created_at, created_by)
      values (v_pkg, v_proj, v_x->>'id', v_x->>'status', v_x->>'note', v_at, v_who) returning id into v_id;
    perform bootstrap_prov(v_load, v_proj, 'progress_reports', v_id, coalesce(v_x->>'source', v_x->>'id'), v_who, v_at, p_actor, v_now);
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
revoke all on function bootstrap_prov(uuid, uuid, text, uuid, text, uuid, timestamptz, uuid, timestamptz) from public, anon, authenticated;
revoke all on function bootstrap_load(jsonb, uuid, uuid) from public, anon, authenticated;
revoke all on function bootstrap_provenance_of(uuid, text, uuid, uuid) from public, anon, authenticated;
revoke all on function bootstrap_load_view(uuid) from public, anon, authenticated;
grant execute on function bootstrap_load_view(uuid) to service_role;
grant execute on function bootstrap_load(jsonb, uuid, uuid) to service_role;
grant execute on function bootstrap_provenance_of(uuid, text, uuid, uuid) to service_role;
