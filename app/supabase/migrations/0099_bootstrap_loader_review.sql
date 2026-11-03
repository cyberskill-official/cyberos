-- CyberOS SDD — schema v0, part 99: the bootstrap loader after its independent review (PR #427, review 5749519357; T-READY01-02;
-- AC-19; DEC-208). 0098 stays as pushed to staging; this replaces bootstrap_at and bootstrap_load:
-- - a review's blocking count is at least the findings it lists as blocking, as record_review counts it (0083) (M1);
-- - evidence is loaded with its recorded result, and anything but pass refuses the acceptance (M2);
-- - Gate 2 loads the recorded assessments of the designated evidence reviewer (project.evidence_reviewer, loaded as an
--   evidence_reviewer_designations row with its time), who must be neither the approver, the submitter nor declared, assess every
--   criterion of the revision satisfied, between the delivery and the verdict and after the designation; the loader invents none (M3);
-- - a revision may name its predecessor (a new revision built on the approved one after an abandoned draft), and an approval still
--   replaces the current approved revision directly, as gate1_approve requires (M4);
-- - times: the records' own form "2026-10-01 03:18 +07" is read, nothing dated after the load, packages not before their project;
--   generated scope must be "not applicable" against an inventory version (the only statement the seed carries).
-- Follow-up review 5750000454: assessments are versioned in time order per criterion, and the latest must be satisfied (N1);
-- a revision is not dated before its package, nor a review before its revision.
-- tests/bootstrap_loader.test.ts.

create or replace function bootstrap_at(p text, p_where text) returns timestamptz
language plpgsql stable set search_path = public set timezone = 'UTC' as $$
begin
  if p is null or p !~ '^\d{4}-\d{2}-\d{2}[T ]([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,6})?)? ?(Z|[+-](0\d|1[0-4])(:?[0-5]\d)?)$' then
    raise exception 'ERR_UNPROCESSABLE: % needs a time in ISO 8601 with Z or an offset, not %', p_where, coalesce(p, '(none)') using errcode = 'P0001';
  end if;
  if p::timestamptz > now() then raise exception 'ERR_UNPROCESSABLE: % is dated in the future (%)', p_where, p using errcode = 'P0001'; end if;
  return p::timestamptz;
exception when invalid_datetime_format or datetime_field_overflow or invalid_time_zone_displacement_value then
  raise exception 'ERR_UNPROCESSABLE: % has an unreadable time %', p_where, p using errcode = 'P0001';
end $$;

create or replace function bootstrap_load(p_bundle jsonb, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_sha text; v_prev bootstrap_loads; v_load uuid := gen_random_uuid(); v_now timestamptz := now();
  v_proj uuid; v_pkg uuid; v_rev uuid; v_prev_rev uuid; v_prev_status text; v_cur uuid; v_id uuid; v_del uuid; v_sub uuid;
  v_p jsonb; v_r jsonb; v_x jsonb; v_g jsonb; v_who uuid; v_at timestamptz; v_src text; v_where text;
  v_sha_c text; v_approver uuid; v_members uuid[] := '{}'; v_n jsonb; v_status text; v_crit text[]; v_ev text[];
  v_keys text[] := '{}'; v_g1 jsonb; v_pred uuid; v_evrev uuid; v_proj_at timestamptz; v_ev_from timestamptz; v_expect int; v_reviewer uuid; v_submitter uuid; v_blockers jsonb; v_rev_at timestamptz;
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
  v_proj_at := v_at;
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
  -- the evidence reviewer as designated by S (DEC-067, DEC-073): who assesses Gate 2 evidence
  if p_bundle#>'{project,evidence_reviewer}' is not null then
    v_evrev := bootstrap_person(p_bundle#>>'{project,evidence_reviewer,email}', 'project.evidence_reviewer');
    v_ev_from := bootstrap_at(p_bundle#>>'{project,evidence_reviewer,at}', 'project.evidence_reviewer');
    v_who := bootstrap_person(p_bundle#>>'{project,evidence_reviewer,by}', 'project.evidence_reviewer.by');
    if not v_evrev = any(v_members) or v_evrev = v_approver or not is_org_admin(v_who) or v_ev_from < v_proj_at then
      raise exception 'ERR_UNPROCESSABLE: project.evidence_reviewer must be a member other than the approver, designated by S after the project was created' using errcode = 'P0001';
    end if;
    insert into evidence_reviewer_designations (project_id, user_id, effective_from, designated_by, request_id, created_at)
      values (v_proj, v_evrev, v_ev_from, v_who, gen_random_uuid(), v_ev_from) returning id into v_id;
    perform bootstrap_prov(v_load, v_proj, 'evidence_reviewer_designations', v_id, coalesce(p_bundle#>>'{project,evidence_reviewer,source}', 'project.evidence_reviewer'), v_who, v_ev_from, p_actor, v_now);
  end if;

  for v_p in select * from jsonb_array_elements(p_bundle->'packages') loop
    if coalesce(btrim(v_p->>'key'), '') = '' or v_p->>'key' = any(v_keys) or coalesce(btrim(v_p->>'title'), '') = ''
       or jsonb_typeof(v_p->'revisions') is distinct from 'array' or coalesce(jsonb_typeof(v_p->'gate2'), 'array') <> 'array' then
      raise exception 'ERR_UNPROCESSABLE: a package needs a unique key, a title, a revisions array and a gate2 array (%)', coalesce(v_p->>'key', '(no key)') using errcode = 'P0001';
    end if;
    v_keys := v_keys || (v_p->>'key');
    v_who := bootstrap_person(v_p->>'created_by', 'package ' || (v_p->>'key'));
    if not v_who = any(v_members) then raise exception 'ERR_UNPROCESSABLE: package % was created by a non-member', v_p->>'key' using errcode = 'P0001'; end if;
    v_at := bootstrap_at(v_p->>'created_at', 'package ' || (v_p->>'key'));
    if v_at < v_proj_at then raise exception 'ERR_UNPROCESSABLE: package % is dated before its project', v_p->>'key' using errcode = 'P0001'; end if;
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
      if v_rev_at < (select created_at from packages where id = v_pkg) then
        raise exception 'ERR_UNPROCESSABLE: % is dated before its package', v_where using errcode = 'P0001';
      end if;
      if v_prev_rev is not null and v_rev_at < (select created_at from package_revisions where id = v_prev_rev) then
        raise exception 'ERR_UNPROCESSABLE: % is dated before the revision it follows', v_where using errcode = 'P0001';
      end if;
      v_sha_c := canonical_sha256(v_r->'content');
      v_g := v_r->'gate1';
      if v_g is not null and jsonb_typeof(v_g) <> 'null' and v_g->>'verdict' is distinct from 'approve' then
        raise exception 'ERR_UNPROCESSABLE: % : only Gate 1 approvals are loaded (verdict %)', v_where, v_g->>'verdict' using errcode = 'P0001';
      end if;
      v_status := case when v_g is not null and jsonb_typeof(v_g) = 'object' then 'approved' else 'draft' end;
      -- the revision it was edited from: by default the one before, or as recorded (a new revision built on the approved one after an
      -- abandoned draft); gate1_approve's own rule: an approval replaces the current approved revision directly (ERR_STALE there)
      v_pred := v_prev_rev;
      if v_r ? 'predecessor' and jsonb_typeof(v_r->'predecessor') <> 'null' then
        select id into v_pred from package_revisions where package_id = v_pkg and rev = (v_r->>'predecessor')::int;
        if v_pred is null then raise exception 'ERR_UNPROCESSABLE: % names an unknown predecessor rev %', v_where, v_r->>'predecessor' using errcode = 'P0001'; end if;
      end if;
      if v_status = 'approved' and v_cur is not null and v_pred is distinct from v_cur then
        raise exception 'ERR_UNPROCESSABLE: % is approved over a draft, not over the current approved revision', v_where using errcode = 'P0001';
      end if;
      insert into package_revisions (package_id, project_id, rev, predecessor_id, content, content_sha256, status, created_at, created_by)
        values (v_pkg, v_proj, (v_r->>'rev')::int, v_pred, v_r->'content', v_sha_c, 'draft', v_rev_at, v_who) returning id into v_rev;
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
        if v_at < v_rev_at then raise exception 'ERR_UNPROCESSABLE: review % is dated before its revision', v_src using errcode = 'P0001'; end if;
        insert into reviews (revision_id, project_id, reviewer_id, subject_sha256, findings, blocking_count, examined, created_at)
          values (v_rev, v_proj, v_id, v_sha_c, coalesce(v_x->'findings', '[]'::jsonb),
                  -- as record_review counts it (0083): at least the findings listed as blocking
                  greatest((coalesce(v_x->>'blocking', '0'))::int, (select count(*)::int from jsonb_array_elements(case when jsonb_typeof(v_x->'findings') = 'array' then v_x->'findings' else '[]'::jsonb end) e
                                                                  where jsonb_typeof(e) = 'object' and e->>'severity' = 'blocking')),
                  v_x->>'examined', v_at) returning id into v_del;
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
         or exists (select 1 from jsonb_array_elements(v_g->'evidence') e where e->>'result' is distinct from 'pass' or coalesce(e->>'report_sha256', '') !~ '^[0-9a-f]{64}$')
         or v_g#>>'{generated_scope,condition}' is distinct from 'not_applicable' or coalesce(v_g#>>'{generated_scope,coverage_version}', '') !~ '^[0-9a-f]{64}$'
         or v_evrev is null or jsonb_typeof(v_g->'assessments') is distinct from 'array'
         or exists (select 1 from unnest(v_crit) c where coalesce((select a->>'verdict' from jsonb_array_elements(v_g->'assessments') a where a->>'criterion_id' = c
                                                                    order by bootstrap_at(a->>'at', 'assessment of ' || v_src) desc limit 1), '') <> 'satisfied')
         or exists (select 1 from jsonb_array_elements(v_g->'assessments') a where not a->>'criterion_id' = any(v_crit))
         or jsonb_typeof(v_g#>'{delivery,declarations}') is distinct from 'array' then
        raise exception 'ERR_UNPROCESSABLE: the Gate 2 acceptance % lacks its evidence (by the designated approver; a delivery manifest digest; declarations; passing evidence with a report digest for exactly the revision''s criteria; a review by a member who is neither the approver nor the submitter; the designated evidence reviewer''s satisfied assessment of every criterion; generated scope not applicable against an inventory version): an unevidenced verdict is not loaded', v_src using errcode = 'P0001';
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
          values (v_sub, v_proj, v_x->>'criterion_id', v_x->>'result', v_x->>'summary', coalesce(v_x->>'check_ref', 'check') || ' report-sha256:' || (v_x->>'report_sha256')) returning id into v_del;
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
      if v_evrev in (v_who, v_submitter) or exists (select 1 from submission_declarations where submission_id = v_sub and human_id = v_evrev) then
        raise exception 'ERR_UNPROCESSABLE: the Gate 2 acceptance % : the evidence reviewer is the approver, the submitter or declared (REQ-ACC-07)', v_src using errcode = 'P0001';
      end if;
      if exists (select 1 from jsonb_array_elements(v_g->'assessments') a group by a->>'criterion_id', a->>'at' having count(*) > 1) then
        raise exception 'ERR_UNPROCESSABLE: the Gate 2 acceptance % records two assessments of one criterion at one time', v_src using errcode = 'P0001';
      end if;
      for v_x in select value from jsonb_array_elements(v_g->'assessments') order by value->>'criterion_id', bootstrap_at(value->>'at', 'assessment of ' || v_src) loop
        v_at := bootstrap_at(v_x->>'at', 'assessment of ' || v_src);
        if v_at < (select created_at from submissions where id = v_sub) or v_at > bootstrap_at(v_g->>'at', 'Gate 2 ' || v_src) or v_at < v_ev_from then
          raise exception 'ERR_UNPROCESSABLE: the Gate 2 acceptance % : an assessment is dated outside its delivery and verdict, or before the reviewer was designated', v_src using errcode = 'P0001';
        end if;
        insert into assessments (submission_id, project_id, criterion_id, version, verdict, rationale, assessor_id, request_id, created_at)
          values (v_sub, v_proj, v_x->>'criterion_id', 1 + (select count(*) from assessments where submission_id = v_sub and criterion_id = v_x->>'criterion_id'),
                  v_x->>'verdict', v_x->>'rationale', v_evrev, gen_random_uuid(), v_at)
          returning id into v_del;
        perform bootstrap_prov(v_load, v_proj, 'assessments', v_del, coalesce(v_x->>'source', v_src), v_evrev, v_at, p_actor, v_now);
      end loop;
      v_at := bootstrap_at(v_g->>'at', 'Gate 2 ' || v_src);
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
