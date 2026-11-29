-- CyberOS SDD — schema v0, part 140: the role letter in database sentences (T-TEAM01-11; DEC-335 answer 11, SPEC v0.17 REQ-TEAM-04 and
-- REQ-TEAM-11, plan §6 rows 70 and TEAM-03; tasks v0.22). Every sentence a database function raises or returns for a screen that named
-- the organization owner by the letter S or as "the release authority" now says "the organization owner", the glossary's words
-- (app/src/ui/terms.ts, whose "Organization owner" entry replaces both), the full-separation sentence of assessment_refusal included.
-- The functions are replaced in place from their current definitions (schema.snapshot.sql), with their signatures, so their grants
-- stay as they were; codes, outcomes and the order of checks are unchanged, only the words of each sentence. tests/team_wording_db
-- reads every sentence of the snapshot and finds any other.
--
-- add_catalog_profile (14 arguments)   "ERR_FORBIDDEN: only the organization owner adds a catalog entry (U-04)"
-- assessment_refusal                   full separation, no evidence reviewer: "… nobody can record assessments (the organization owner
--                                      designates one)."
-- bootstrap_load (two)                 "only the organization owner loads the seed"; "… designated by the organization owner after the
--                                      project was created"
-- bootstrap_load_view                  "only the organization owner sees the seed load"
-- designate_evidence_reviewer          "only the organization owner designates the evidence reviewer (DEC-073)"
-- grant_god, revoke_god                "only the organization owner grants GOD (DEC-045)", "… revokes GOD (DEC-045)"
-- import_project_archive               "only the organization owner runs a recovery import"
-- maintenance_guard                    "… The system is read-only until the organization owner ends it."
-- record_release                       "ERR_FORBIDDEN: not the organization owner"
-- select_project_profile               "only a profile the organization owner has enabled can be selected"
-- set_maintenance                      "only the organization owner starts or ends recovery (DEC-126)"
-- set_profile_enabled                  "only the organization owner enables or disables a profile (REQ-AI-01)"

CREATE OR REPLACE FUNCTION public.add_catalog_profile(p_name text, p_runtime text, p_route_class text, p_model_id text, p_model_digest text, p_tier text, p_evaluation_ref text, p_evaluation_sha256 text, p_evaluated_at timestamp with time zone, p_adapter text, p_endpoint text, p_est_cost_usd numeric, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'add_catalog_profile', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN: only the organization owner adds a catalog entry (U-04)' using errcode = 'P0001'; end if;
  if coalesce(btrim(p_name), '') = '' or coalesce(btrim(p_model_id), '') = '' then
    raise exception 'ERR_UNPROCESSABLE: a catalog entry needs a name and a model id' using errcode = 'P0001'; end if;
  if p_adapter is not null or p_endpoint is not null then   -- REQ-KEY-11: the adapter, and an HTTPS endpoint on its provider's host (0114)
    if p_route_class is distinct from 'cloud' then
      raise exception 'ERR_UNPROCESSABLE: only a cloud profile names an adapter and an endpoint' using errcode = 'P0001'; end if;
    if cloud_adapter_host(p_adapter) is null then
      raise exception 'ERR_UNPROCESSABLE: adapter_unknown: a cloud profile names an adapter of the registry' using errcode = 'P0001'; end if;
    if p_endpoint is null or p_endpoint !~ '^https://' then
      raise exception 'ERR_UNPROCESSABLE: endpoint_not_https: a cloud endpoint is https://' using errcode = 'P0001'; end if;
    if length(p_endpoint) > 500 or substring(p_endpoint from '^https://([^/?#]*)') is distinct from cloud_adapter_host(p_adapter) then
      raise exception 'ERR_UNPROCESSABLE: endpoint_wrong_host: the endpoint''s host must be %', cloud_adapter_host(p_adapter) using errcode = 'P0001'; end if;
    if p_runtime is distinct from 'cloud:' || p_adapter then
      raise exception 'ERR_UNPROCESSABLE: a cloud profile''s runtime is cloud:<adapter>' using errcode = 'P0001'; end if;
    -- DEC-318 (REQ-AI-07): what each request on the organization's key reserves against the shared cap; NaN and overflow refused
    if p_est_cost_usd is null or not (round(p_est_cost_usd, 4) > 0 and round(p_est_cost_usd, 4) < 100000000) then
      raise exception 'ERR_UNPROCESSABLE: estimate_required: a cloud profile needs its estimated cost per request in USD, above zero (DEC-318)' using errcode = 'P0001'; end if;
  else   -- a workstation entry, as 0100
    if p_runtime is null or p_runtime not in ('lmstudio', 'ollama') then
      raise exception 'ERR_UNPROCESSABLE: runtime must be lmstudio or ollama for a workstation profile (a cloud profile names its adapter and endpoint)' using errcode = 'P0001'; end if;
    if p_route_class is distinct from 'local' then
      raise exception 'ERR_UNPROCESSABLE: route class must be local for a workstation runtime' using errcode = 'P0001'; end if;
    if p_est_cost_usd is not null then
      raise exception 'ERR_UNPROCESSABLE: estimate_not_cloud: only a cloud profile takes an estimated cost per request' using errcode = 'P0001'; end if;
  end if;
  if p_tier is null or p_tier not in ('T1', 'T2') then   -- DEC-019: T2 for protected content, T1 for synthetic fixtures; T0 never, T3 reserved
    raise exception 'ERR_UNPROCESSABLE: tier must be T1 or T2 (DEC-019)' using errcode = 'P0001'; end if;
  if coalesce(btrim(p_evaluation_ref), '') = '' or p_evaluation_sha256 is null or p_evaluation_sha256 !~ '^[0-9a-f]{64}$' or p_evaluated_at is null then
    raise exception 'ERR_UNPROCESSABLE: a catalog entry needs its evaluation record: report path, its SHA-256 and the evaluation date (REQ-AI-03, AC-06)' using errcode = 'P0001'; end if;
  if exists (select 1 from profiles where name = p_name) then raise exception 'ERR_CONFLICT: a profile with this name exists' using errcode = 'P0001'; end if;
  begin
    insert into profiles (name, runtime, route_class, model_id, model_digest, tier, evaluation_ref, evaluation_sha256, evaluated_at, adapter, endpoint,
                          paid, est_cost_usd, created_by)
      values (p_name, p_runtime, p_route_class, p_model_id, p_model_digest, p_tier, p_evaluation_ref, p_evaluation_sha256, p_evaluated_at, p_adapter, p_endpoint,
              p_adapter is not null, coalesce(round(p_est_cost_usd, 4), 0), p_actor)
      returning id into v_id;
  exception when unique_violation then   -- a concurrent add of the same name
    raise exception 'ERR_CONFLICT: a profile with this name exists' using errcode = 'P0001';
  end;
  v_resp := jsonb_build_object('status', 'added', 'profile_id', v_id, 'enabled', false);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'add_catalog_profile', p_actor, v_resp);
  return v_resp;
end $function$;

CREATE OR REPLACE FUNCTION public.assessment_refusal(p_submission uuid, p_actor uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case
    -- 0126 (REQ-TEAM-04): one and two people, the code's sentence; full separation, as written
    when tc.c <> 'full' then case team_actor_allowed(s.id, p_actor, 'assess', null)
      when 'no_evidence_reviewer' then 'No evidence reviewer is designated for this project.'
      when 'assessor_not_allowed' then 'The case of this package does not allow this person to record its assessments.' end
    when evidence_reviewer_at(s.project_id, now()) is null then 'No evidence reviewer is designated for this project; nobody can record assessments (the organization owner designates one).'
    when not is_current_evidence_reviewer(s.project_id, p_actor) then 'Only the project''s evidence reviewer records criterion assessments.'
    when is_current_approver(s.project_id, p_actor) then 'The approver does not assess the evidence it accepts.'
    when p_actor = s.submitter_id or exists (select 1 from submission_declarations d where d.submission_id = s.id and d.human_id = p_actor)
      then 'You are a declared contributor or the submitter of this delivery; the evidence reviewer assesses it.'
    end
  from submissions s cross join lateral (select team_case(s.package_id)->>'case' as c) tc where s.id = p_submission;
$function$;

CREATE OR REPLACE FUNCTION public.bootstrap_load(p_bundle jsonb, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_sha text; v_prev bootstrap_loads; v_load uuid := gen_random_uuid(); v_now timestamptz := now();
  v_proj uuid; v_pkg uuid; v_rev uuid; v_prev_rev uuid; v_prev_status text; v_cur uuid; v_id uuid; v_del uuid; v_sub uuid;
  v_p jsonb; v_r jsonb; v_x jsonb; v_g jsonb; v_who uuid; v_at timestamptz; v_src text; v_where text;
  v_sha_c text; v_approver uuid; v_members uuid[] := '{}'; v_n jsonb; v_status text; v_crit text[]; v_ev text[];
  v_keys text[] := '{}'; v_g1 jsonb; v_pred uuid; v_evrev uuid; v_proj_at timestamptz; v_ev_from timestamptz; v_expect int; v_reviewer uuid; v_submitter uuid; v_blockers jsonb; v_rev_at timestamptz;
  v_email text; v_appr_from timestamptz; v_res jsonb; v_res_by uuid; v_res_at timestamptz; v_rsrc text;
begin
  perform maintenance_guard();
  lock table bootstrap_loads in exclusive mode;   -- one load at a time; a second waits and then sees the first
  if not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: only the organization owner loads the seed' using errcode = 'P0001';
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
  -- a member is an email, or {email, from, source} with the time they joined (L3; default the project's creation, not before it)
  for v_x in select * from jsonb_array_elements(p_bundle#>'{project,members}') loop
    v_email := case when jsonb_typeof(v_x) = 'object' then v_x->>'email' else v_x #>> '{}' end;
    v_id := bootstrap_person(v_email, 'project.members');
    if v_id = any(v_members) then raise exception 'ERR_UNPROCESSABLE: project.members names % twice', v_email using errcode = 'P0001'; end if;
    v_members := v_members || v_id;
    v_at := case when jsonb_typeof(v_x) = 'object' and v_x ? 'from' then bootstrap_at(v_x->>'from', 'project.members ' || v_email) else v_proj_at end;
    if v_at < v_proj_at then raise exception 'ERR_UNPROCESSABLE: project.members % joined before the project was created', v_email using errcode = 'P0001'; end if;
    insert into memberships (project_id, user_id, effective_from, created_by) values (v_proj, v_id, v_at, v_who) returning id into v_id;
    perform bootstrap_prov(v_load, v_proj, 'memberships', v_id, coalesce(case when jsonb_typeof(v_x) = 'object' then v_x->>'source' end, 'project.members'), v_who, v_at, p_actor, v_now);
  end loop;
  if not (select created_by from projects where id = v_proj) = any(v_members) then raise exception 'ERR_UNPROCESSABLE: the project was created by a non-member' using errcode = 'P0001'; end if;
  -- the approver: an email, or {email, from, source} with the time of the assignment (L3; as a member's)
  v_x := p_bundle#>'{project,approver}';
  v_email := case when jsonb_typeof(v_x) = 'object' then v_x->>'email' else v_x #>> '{}' end;
  v_approver := bootstrap_person(v_email, 'project.approver');
  if not v_approver = any(v_members) then raise exception 'ERR_UNPROCESSABLE: the approver % is not a project member', v_email using errcode = 'P0001'; end if;
  v_appr_from := case when jsonb_typeof(v_x) = 'object' and v_x ? 'from' then bootstrap_at(v_x->>'from', 'project.approver') else v_proj_at end;
  if v_appr_from < v_proj_at then raise exception 'ERR_UNPROCESSABLE: the approver % is assigned before the project was created', v_email using errcode = 'P0001'; end if;
  if v_appr_from < (select effective_from from memberships where project_id = v_proj and user_id = v_approver) then
    raise exception 'ERR_UNPROCESSABLE: the approver % is assigned before joining the project', v_email using errcode = 'P0001';
  end if;
  insert into approver_assignments (project_id, user_id, effective_from, created_by) values (v_proj, v_approver, v_appr_from, v_who) returning id into v_id;
  perform bootstrap_prov(v_load, v_proj, 'approver_assignments', v_id, coalesce(case when jsonb_typeof(v_x) = 'object' then v_x->>'source' end, 'project.approver'), v_who, v_appr_from, p_actor, v_now);
  -- the evidence reviewer as designated by S (DEC-067, DEC-073): who assesses Gate 2 evidence
  if p_bundle#>'{project,evidence_reviewer}' is not null then
    v_evrev := bootstrap_person(p_bundle#>>'{project,evidence_reviewer,email}', 'project.evidence_reviewer');
    v_ev_from := bootstrap_at(p_bundle#>>'{project,evidence_reviewer,at}', 'project.evidence_reviewer');
    v_who := bootstrap_person(p_bundle#>>'{project,evidence_reviewer,by}', 'project.evidence_reviewer.by');
    if not v_evrev = any(v_members) or v_evrev = v_approver or not is_org_admin(v_who) or v_ev_from < v_proj_at then
      raise exception 'ERR_UNPROCESSABLE: project.evidence_reviewer must be a member other than the approver, designated by the organization owner after the project was created' using errcode = 'P0001';
    end if;
    if v_ev_from < (select effective_from from memberships where project_id = v_proj and user_id = v_evrev) then
      raise exception 'ERR_UNPROCESSABLE: project.evidence_reviewer is designated before joining the project' using errcode = 'P0001';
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
        -- L2: the recorded resolutions of its findings (numbered as review_findings_of numbers them), as resolve_review_finding
        -- records them (0083): by the member who raised the finding or the approver, once per finding, stating what resolved it
        if coalesce(jsonb_typeof(v_x->'resolutions'), 'array') <> 'array' then
          raise exception 'ERR_UNPROCESSABLE: review % : resolutions must be a list', v_src using errcode = 'P0001';
        end if;
        for v_res in select * from jsonb_array_elements(coalesce(v_x->'resolutions', '[]'::jsonb)) loop
          v_rsrc := coalesce(v_res->>'source', format('%s finding %s', v_src, v_res->>'seq'));
          if coalesce(v_res->>'seq', '') !~ '^\d{1,9}$' or not exists (select 1 from review_findings_of(v_del) f where f.seq = (v_res->>'seq')::int) then
            raise exception 'ERR_UNPROCESSABLE: the resolution % names no finding of review %', v_rsrc, v_src using errcode = 'P0001';
          end if;
          if exists (select 1 from review_finding_resolutions where review_id = v_del and seq = (v_res->>'seq')::int) then
            raise exception 'ERR_UNPROCESSABLE: review % resolves finding % twice; a resolution is never changed', v_src, v_res->>'seq' using errcode = 'P0001';
          end if;
          v_res_by := bootstrap_person(v_res->>'by', 'resolution ' || v_rsrc);
          v_res_at := bootstrap_at(v_res->>'at', 'resolution ' || v_rsrc);
          if v_res_by <> v_id and (v_res_by <> v_approver or v_res_at < v_appr_from) then
            raise exception 'ERR_UNPROCESSABLE: the resolution % is not by the member who raised the finding or the approver at its time (REQ-ACC-07)', v_rsrc using errcode = 'P0001';
          end if;
          if coalesce(btrim(v_res->>'resolution'), '') = '' then
            raise exception 'ERR_UNPROCESSABLE: the resolution % states what resolved the finding', v_rsrc using errcode = 'P0001';
          end if;
          if v_res_at < v_at then raise exception 'ERR_UNPROCESSABLE: the resolution % is dated before its review', v_rsrc using errcode = 'P0001'; end if;
          insert into review_finding_resolutions (review_id, seq, project_id, resolution, actor_id, request_id, created_at)
            values (v_del, (v_res->>'seq')::int, v_proj, btrim(v_res->>'resolution'), v_res_by, gen_random_uuid(), v_res_at) returning id into v_sub;
          perform bootstrap_prov(v_load, v_proj, 'review_finding_resolutions', v_sub, v_rsrc, v_res_by, v_res_at, p_actor, v_now);
        end loop;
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
        -- L2: only an unresolved blocking finding blocks, as gate1_approve (0083); a blocking finding's resolution is dated by the
        -- approval (a non-blocking one may come later, as resolve_review_finding allows)
        if exists (select 1 from review_finding_resolutions x join reviews rv on rv.id = x.review_id join lateral review_findings_of(rv.id) f on f.seq = x.seq
                    where rv.revision_id = v_rev and f.severity = 'blocking' and x.created_at > v_at) then
          raise exception 'ERR_UNPROCESSABLE: the Gate 1 approval % is dated before a resolution of a blocking finding on its revision', v_src using errcode = 'P0001';
        end if;
        if unresolved_blocking_findings(v_rev, v_sha_c) > 0 then
          raise exception 'ERR_UNPROCESSABLE: the Gate 1 approval % has an unresolved blocking finding (%): an unevidenced verdict is not loaded', v_src, unresolved_blocking_findings(v_rev, v_sha_c) using errcode = 'P0001';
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
      if exists (select 1 from jsonb_array_elements(v_g->'assessments') a group by a->>'criterion_id', bootstrap_at(a->>'at', 'assessment of ' || v_src) having count(*) > 1) then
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
        values (v_proj, v_pkg, v_rev, 2, 'accept', (select content_sha256 from submissions where id = v_sub), v_who, v_at, gen_random_uuid(), v_sub, v_g->'generated_scope', nullif(btrim(coalesce(v_g->>'rationale', '')), ''))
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

  -- L3: nobody acts before they joined the project, and no verdict is given before the approver was assigned; S designates the
  -- evidence reviewer as org admin, not as a member, so that row is left out
  select p.source_ref into v_src from bootstrap_provenance p join memberships m on m.project_id = v_proj and m.user_id = p.original_actor
   where p.load_id = v_load and p.row_table <> 'evidence_reviewer_designations' and p.original_at < m.effective_from order by p.original_at limit 1;
  if v_src is not null then raise exception 'ERR_UNPROCESSABLE: % is dated before its actor joined the project', v_src using errcode = 'P0001'; end if;
  select p.source_ref into v_src from decisions d join bootstrap_provenance p on p.row_table = 'decisions' and p.row_id = d.id
   where d.project_id = v_proj and d.decided_at < v_appr_from order by d.decided_at limit 1;
  if v_src is not null then raise exception 'ERR_UNPROCESSABLE: % is dated before its approver was assigned', v_src using errcode = 'P0001'; end if;

  select coalesce(jsonb_object_agg(row_table, n), '{}'::jsonb) into v_n
    from (select row_table, count(*) as n from bootstrap_provenance where load_id = v_load group by row_table) t;
  insert into bootstrap_loads (id, bundle_sha256, source_commit, project_id, loaded_by, loaded_at, result, request_id)
    values (v_load, v_sha, coalesce(p_bundle->>'source_commit', ''), v_proj, p_actor, v_now,
            jsonb_build_object('status', 'loaded', 'project_id', v_proj, 'bundle_sha256', v_sha, 'rows', v_n), p_request_id);
  return jsonb_build_object('status', 'loaded', 'project_id', v_proj, 'bundle_sha256', v_sha, 'rows', v_n);
end $function$;

CREATE OR REPLACE FUNCTION public.bootstrap_load_view(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v jsonb;
begin
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN: only the organization owner sees the seed load' using errcode = 'P0001'; end if;
  select jsonb_build_object('loaded', true, 'bundle_sha256', l.bundle_sha256, 'source_commit', l.source_commit, 'project', p.name,
                            'rows', l.result->'rows', 'loaded_at', l.loaded_at, 'loaded_by', u.email)
    into v from bootstrap_loads l join projects p on p.id = l.project_id join users u on u.id = l.loaded_by limit 1;
  return coalesce(v, jsonb_build_object('loaded', false));
end $function$;

CREATE OR REPLACE FUNCTION public.designate_evidence_reviewer(p_project uuid, p_user uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_prev uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'designate_evidence_reviewer', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: only the organization owner designates the evidence reviewer (DEC-073)' using errcode = 'P0001';
  end if;
  if not exists (select 1 from projects where id = p_project) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if p_user is null or not is_admitted(p_user) then raise exception 'ERR_UNPROCESSABLE: the evidence reviewer must be an admitted user' using errcode = 'P0001'; end if;
  perform 1 from projects where id = p_project for update;                       -- serializes designations and approver appointments
  perform 1 from users where id = p_user for share;                            -- waits for an admission end in flight (0135)
  if not is_admitted(p_user) then raise exception 'ERR_UNPROCESSABLE: the evidence reviewer must be an admitted user' using errcode = 'P0001'; end if;
  if not is_current_member(p_project, p_user) then
    raise exception 'ERR_UNPROCESSABLE: the evidence reviewer must be a current member of the project' using errcode = 'P0001';
  end if;
  if is_current_approver(p_project, p_user) then
    raise exception 'ERR_UNPROCESSABLE: the approver cannot be the evidence reviewer (REQ-ACC-07, DEC-073)' using errcode = 'P0001';
  end if;
  select user_id into v_prev from evidence_reviewer_designations where project_id = p_project and effective_to is null;
  if v_prev = p_user then
    return log_and_return(p_request_id, 'designate_evidence_reviewer', p_actor, jsonb_build_object('status', 'unchanged', 'project_id', p_project, 'evidence_reviewer_id', p_user));
  end if;
  update evidence_reviewer_designations set effective_to = now(), ended_by = p_actor where project_id = p_project and effective_to is null;
  insert into evidence_reviewer_designations (project_id, user_id, designated_by, request_id) values (p_project, p_user, p_actor, p_request_id);
  return log_and_return(p_request_id, 'designate_evidence_reviewer', p_actor,
    jsonb_build_object('status', 'designated', 'project_id', p_project, 'evidence_reviewer_id', p_user, 'previous_evidence_reviewer_id', v_prev));
end $function$;

CREATE OR REPLACE FUNCTION public.grant_god(p_user uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'grant_god', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN: only the organization owner grants GOD (DEC-045)' using errcode = 'P0001'; end if;
  perform 1 from users where id = p_user for share;                            -- waits for an admission end in flight (0135)
  if not is_admitted(p_user) then raise exception 'ERR_UNPROCESSABLE: holder must be an admitted human user' using errcode = 'P0001'; end if;
  if exists (select 1 from god_holders where user_id = p_user and effective_to is null) then
    v_resp := jsonb_build_object('status', 'unchanged', 'user_id', p_user);
  else
    insert into god_holders (user_id, granted_by) values (p_user, p_actor) returning id into v_id;
    v_resp := jsonb_build_object('status', 'granted', 'user_id', p_user, 'holder_id', v_id);
  end if;
  return log_and_return(p_request_id, 'grant_god', p_actor, v_resp);
end $function$;

CREATE OR REPLACE FUNCTION public.import_project_archive(p_project uuid, p_archive jsonb, p_identity_map jsonb, p_origin text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET "TimeZone" TO 'UTC'
AS $function$
declare
  -- lower case only, as every export writes ids: an upper-case spelling of a listed id is refused, not taken as a new record (review medium 2)
  c_uuid constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  c_sha  constant text := '^[0-9a-f]{64}$';
  v_resp jsonb; m jsonb; v_files jsonb; v_hist jsonb; v_objs jsonb; v_map jsonb := coalesce(p_identity_map, '{}'::jsonb);
  v_origin text := nullif(btrim(coalesce(p_origin, '')), ''); v_export uuid; v_msha text; ex exports; v_prov text;
  v_missing jsonb; r jsonb; k text; v jsonb; v_body jsonb; v_here text; v_status text; v_actor text; v_seq integer := 0;
  v_claims jsonb := '[]'::jsonb; v_paths text[] := '{}'; v_atts text[] := '{}'; v_rids uuid[] := '{}'; v_rid uuid; v_at timestamptz;
  v_log record; v_prior record; v_import uuid := gen_random_uuid(); v_complete boolean;
  v_actors jsonb := '{}'::jsonb;   -- archive actor id -> mapped user id (json null when unmapped)
  n_rec jsonb := jsonb_build_object('held', 0, 'differs', 0, 'claim', 0, 'claimed_before', 0, 'missing', 0);
  n_ev  jsonb := jsonb_build_object('present', 0, 'claimed_before', 0, 'claim', 0);
  n_att jsonb := jsonb_build_object('held', 0, 'bytes_verified', 0, 'missing', 0);
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'import_project_archive', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: only the organization owner runs a recovery import' using errcode = 'P0001';
  end if;
  perform 1 from projects where id = p_project;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;

  -- the archive: a project archive, manifest v1, of this project
  if p_archive is null or jsonb_typeof(p_archive) <> 'object' or jsonb_typeof(p_archive -> 'manifest') is distinct from 'object' then
    raise exception 'ERR_UNPROCESSABLE: the archive has no manifest' using errcode = 'P0001';
  end if;
  m := p_archive -> 'manifest';
  v_files := coalesce(p_archive -> 'files', '{}'::jsonb); v_hist := coalesce(p_archive -> 'history', '[]'::jsonb); v_objs := coalesce(p_archive -> 'objects', '{}'::jsonb);
  if jsonb_typeof(v_files) <> 'object' or jsonb_typeof(v_hist) <> 'array' or jsonb_typeof(v_objs) <> 'object' or jsonb_typeof(v_map) <> 'object' then
    raise exception 'ERR_UNPROCESSABLE: files and objects are objects by path, history is a list, the identity map is an object' using errcode = 'P0001';
  end if;
  if m ->> 'kind' is distinct from 'project-archive' then
    raise exception 'ERR_UNPROCESSABLE: only a project archive is recovered here (not a general importer); this is a %', coalesce(m ->> 'kind', 'file of no kind') using errcode = 'P0001';
  end if;
  if m ->> 'schemaVersion' is distinct from '1.0.0' then
    raise exception 'ERR_UNPROCESSABLE: manifest schema version % is not supported here (1.0.0)', coalesce(m ->> 'schemaVersion', '(none)') using errcode = 'P0001';
  end if;
  if jsonb_typeof(coalesce(m -> 'extensions', '{}'::jsonb)) <> 'object' then
    raise exception 'ERR_UNPROCESSABLE: manifest extensions are an object' using errcode = 'P0001';
  end if;
  for k, v in select key, value from jsonb_each(coalesce(m -> 'extensions', '{}'::jsonb)) loop
    if jsonb_typeof(v) = 'object' and v -> 'required' = 'true'::jsonb then
      raise exception 'ERR_UNPROCESSABLE: required extension % is unknown to this installation; the archive can be read but not imported', k using errcode = 'P0001';
    end if;
  end loop;
  if coalesce(m #>> '{project,id}', '') !~ c_uuid or coalesce(m #>> '{export,id}', '') !~ c_uuid then
    raise exception 'ERR_UNPROCESSABLE: the manifest names its project and its export by id' using errcode = 'P0001';
  end if;
  if (m #>> '{project,id}')::uuid <> p_project then
    raise exception 'ERR_UNPROCESSABLE: the archive is of another project (%); a recovery import restores an archive into its own project only', m #>> '{project,id}' using errcode = 'P0001';
  end if;
  v_export := (m #>> '{export,id}')::uuid; v_msha := canonical_sha256(m);

  -- duplicates: one import per archive and project (serialized per project)
  perform pg_advisory_xact_lock(hashtextextended('recovery-import:' || p_project, 0));
  if exists (select 1 from recovery_imports where project_id = p_project and (export_id = v_export or manifest_sha256 = v_msha)) then
    raise exception 'ERR_CONFLICT: this archive (export %) was already imported into this project', v_export using errcode = 'P0001';
  end if;

  -- provenance: the export recorded here with this manifest, or an origin S states
  select * into ex from exports where id = v_export;
  if found then
    if ex.kind <> 'project-archive' or ex.project_id <> p_project or ex.manifest_sha256 <> v_msha then
      raise exception 'ERR_UNPROCESSABLE: the manifest differs from the export recorded here under its id %; it is not that export', v_export using errcode = 'P0001';
    end if;
    v_prov := 'recorded-export';
  elsif v_origin is null then
    raise exception 'ERR_UNPROCESSABLE: no trusted provenance: export % is not recorded in this installation; state where the archive came from', v_export using errcode = 'P0001';
  else
    v_prov := 'operator-confirmed';
  end if;
  if v_origin is not null and (length(v_origin) > 500 or v_origin ~ '[\r\n]') then
    raise exception 'ERR_UNPROCESSABLE: the origin is one line of at most 500 characters' using errcode = 'P0001';
  end if;

  -- completeness report
  v_missing := m #> '{completeness,missing}';
  if jsonb_typeof(v_missing) is distinct from 'array' or jsonb_typeof(m #> '{completeness,complete}') is distinct from 'boolean'
     or exists (select 1 from jsonb_array_elements(v_missing) x where jsonb_typeof(x) <> 'string') then
    raise exception 'ERR_UNPROCESSABLE: the manifest has no completeness report (complete, missing)' using errcode = 'P0001';
  end if;
  v_complete := jsonb_array_length(v_missing) = 0;
  if (m #>> '{completeness,complete}')::boolean <> v_complete then
    raise exception 'ERR_UNPROCESSABLE: the completeness flag contradicts the list of missing objects' using errcode = 'P0001';
  end if;

  -- identity map: archive actor id -> an admitted user here
  for k, v in select key, value from jsonb_each(v_map) loop
    if jsonb_typeof(v) <> 'string' or v #>> '{}' !~ c_uuid or not is_admitted((v #>> '{}')::uuid) then
      raise exception 'ERR_UNPROCESSABLE: identity map: % is not an admitted user here', coalesce(v #>> '{}', 'null') using errcode = 'P0001';
    end if;
  end loop;

  -- records: each file against its manifest digest, or declared missing
  if jsonb_typeof(m -> 'records') is distinct from 'array' then
    raise exception 'ERR_UNPROCESSABLE: the manifest lists no records' using errcode = 'P0001';
  end if;
  for r in select x from jsonb_array_elements(m -> 'records') x loop
    if jsonb_typeof(r) <> 'object' or coalesce(r ->> 'type', '') not in ('package_revision', 'decision', 'review', 'draft_version', 'independent_review')
       or coalesce(r ->> 'id', '') !~ c_uuid or coalesce(r ->> 'sha256', '') !~ c_sha
       or r ->> 'path' is distinct from 'records/' || (r ->> 'type') || 's/' || (r ->> 'id') || '.json' then
      raise exception 'ERR_UNPROCESSABLE: a manifest record is not a package revision, decision, review, independent review or draft version with id, path and digest: %', left(r::text, 200) using errcode = 'P0001';
    end if;
    if (r ->> 'path') = any(v_paths) then
      raise exception 'ERR_CONFLICT: record % is listed twice', r ->> 'path' using errcode = 'P0001';
    end if;
    v_paths := v_paths || (r ->> 'path'); v_seq := v_seq + 1; v_body := null; v_actor := null;
    if v_files ? (r ->> 'path') then
      v_body := v_files -> (r ->> 'path');
      -- a record file is a JSON object: a scalar or an array is a named refusal, never an internal error (PR #363 review 6446637307 low 3)
      if jsonb_typeof(v_body) <> 'object' then
        raise exception 'ERR_UNPROCESSABLE: record file % is not a JSON object', r ->> 'path' using errcode = 'P0001';
      end if;
      if canonical_sha256(v_body) <> r ->> 'sha256' then
        raise exception 'ERR_UNPROCESSABLE: record file % does not match its manifest digest', r ->> 'path' using errcode = 'P0001';
      end if;
      v_here := case r ->> 'type'
        when 'package_revision' then (select content_sha256 from package_revisions where id = (r ->> 'id')::uuid and project_id = p_project)
        -- a decision or review row is compared on the fields the archived file carries: a column added after the export does not make it differ
        when 'decision' then (select canonical_sha256((select jsonb_object_agg(key, value) from jsonb_each(to_jsonb(d)) where v_body ? key))
                                from decisions d where d.id = (r ->> 'id')::uuid and d.project_id = p_project
                                 and not exists (select 1 from jsonb_object_keys(v_body) f where not to_jsonb(d) ? f))
        when 'review' then (select canonical_sha256((select jsonb_object_agg(key, value) from jsonb_each(to_jsonb(rv)) where v_body ? key))
                              from reviews rv where rv.id = (r ->> 'id')::uuid and rv.project_id = p_project
                               and not exists (select 1 from jsonb_object_keys(v_body) f where not to_jsonb(rv) ? f))
        -- 0127 (REQ-TEAM-06): an independent review is compared as a review is
        when 'independent_review' then (select canonical_sha256((select jsonb_object_agg(key, value) from jsonb_each(to_jsonb(ir)) where v_body ? key))
                              from independent_reviews ir where ir.id = (r ->> 'id')::uuid and ir.project_id = p_project
                               and not exists (select 1 from jsonb_object_keys(v_body) f where not to_jsonb(ir) ? f))
        when 'draft_version' then (select content_sha256 from draft_versions where id = (r ->> 'id')::uuid and project_id = p_project) end;
      if v_here = r ->> 'sha256' then v_status := 'held';
      elsif v_here is not null then v_status := 'differs';
      else
        select c.sha256 into v_prior from recovery_claims c
         where c.project_id = p_project and c.kind = 'record' and c.record_type = r ->> 'type' and c.record_id = r ->> 'id' and c.body is not null limit 1;
        if not found then v_status := 'claim';
        elsif v_prior.sha256 = r ->> 'sha256' then v_status := 'claimed-before';
        else raise exception 'ERR_CONFLICT: record % was imported before with other content', r ->> 'path' using errcode = 'P0001';
        end if;
      end if;
      v_actor := case r ->> 'type' when 'decision' then v_body ->> 'actor_id' when 'review' then v_body ->> 'reviewer_id' when 'independent_review' then v_body ->> 'recorded_by' end;
    elsif v_missing ? (r ->> 'id') or v_missing ? (r ->> 'path') then
      v_status := 'missing';
    else
      raise exception 'ERR_UNPROCESSABLE: record % is missing and not declared missing', r ->> 'path' using errcode = 'P0001';
    end if;
    n_rec := jsonb_set(n_rec, array[replace(v_status, '-', '_')], to_jsonb((n_rec ->> replace(v_status, '-', '_'))::int + 1));
    v_claims := v_claims || jsonb_build_object('seq', v_seq, 'kind', 'record', 'record_type', r ->> 'type', 'record_id', r ->> 'id', 'path', r ->> 'path',
                                               'sha256', r ->> 'sha256', 'body', v_body, 'claimed_actor', v_actor, 'status', v_status);
  end loop;
  for k in select jsonb_object_keys(v_files) loop
    if not (k = any(v_paths)) and k is distinct from m ->> 'trace' then
      raise exception 'ERR_UNPROCESSABLE: file % is not listed in the manifest', k using errcode = 'P0001';
    end if;
  end loop;

  -- attachments: held here by hash, or carried with matching bytes, or declared missing
  if jsonb_typeof(coalesce(m -> 'attachments', '[]'::jsonb)) <> 'array' then
    raise exception 'ERR_UNPROCESSABLE: manifest attachments are a list' using errcode = 'P0001';
  end if;
  for r in select x from jsonb_array_elements(coalesce(m -> 'attachments', '[]'::jsonb)) x loop
    if jsonb_typeof(r) <> 'object' or coalesce(r ->> 'sha256', '') !~ c_sha or r ->> 'path' is distinct from 'objects/' || (r ->> 'sha256')
       or jsonb_typeof(r -> 'present') is distinct from 'boolean' or (r ->> 'sha256') = any(v_atts) then
      raise exception 'ERR_UNPROCESSABLE: a manifest attachment is not an object digest with its path and presence, listed once: %', left(r::text, 200) using errcode = 'P0001';
    end if;
    v_atts := v_atts || (r ->> 'sha256'); v_seq := v_seq + 1;
    if (r ->> 'present')::boolean then
      if v_objs ? (r ->> 'path') and v_objs ->> (r ->> 'path') is distinct from r ->> 'sha256' then
        raise exception 'ERR_UNPROCESSABLE: attachment % does not match the digest of its bytes in the archive', r ->> 'sha256' using errcode = 'P0001';
      end if;
      if exists (select 1 from objects where sha256 = r ->> 'sha256') then v_status := 'held';
      elsif v_objs ? (r ->> 'path') then v_status := 'bytes-verified';
      else raise exception 'ERR_UNPROCESSABLE: attachment % is marked present but its bytes are missing and not declared missing', r ->> 'sha256' using errcode = 'P0001';
      end if;
    elsif v_missing ? (r ->> 'sha256') then v_status := 'missing';
    else raise exception 'ERR_UNPROCESSABLE: attachment % is marked absent but not declared missing', r ->> 'sha256' using errcode = 'P0001';
    end if;
    n_att := jsonb_set(n_att, array[replace(v_status, '-', '_')], to_jsonb((n_att ->> replace(v_status, '-', '_'))::int + 1));
    v_claims := v_claims || jsonb_build_object('seq', v_seq, 'kind', 'attachment', 'path', r ->> 'path', 'sha256', r ->> 'sha256', 'status', v_status);
  end loop;
  for k in select x from jsonb_array_elements_text(v_missing) x loop
    if not (k = any(v_atts) or k = any(v_paths) or exists (select 1 from jsonb_array_elements(m -> 'records') x where x ->> 'id' = k)) then
      raise exception 'ERR_UNPROCESSABLE: the completeness report lists % as missing, which the manifest does not list', k using errcode = 'P0001';
    end if;
  end loop;

  -- history: each event once, agreeing with this installation's log and with earlier imports
  for r in select x from jsonb_array_elements(v_hist) x loop
    if jsonb_typeof(r) <> 'object' or coalesce(r ->> 'request_id', '') !~ c_uuid or coalesce(btrim(r ->> 'operation'), '') = ''
       or length(r ->> 'operation') > 100 or (r ->> 'actor_id' is not null and r ->> 'actor_id' !~ c_uuid)
       or coalesce(r ->> 'at', '') !~ '^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d+)?([+-]\d{2}(:?\d{2})?|Z)$' then
      raise exception 'ERR_UNPROCESSABLE: a history event is not {at, operation, actor_id, request_id}: %', left(r::text, 200) using errcode = 'P0001';
    end if;
    v_rid := (r ->> 'request_id')::uuid;
    -- a time the pattern admits but the calendar does not (2026-02-30, 25:00) is a named refusal, not an internal error
    -- (PR #363 review 6446387074 low 6)
    begin v_at := (r ->> 'at')::timestamptz;
    exception when data_exception then   -- 22008 out of range, 22009 an offset such as +99:00, 22007 a format the pattern let through
      raise exception 'ERR_UNPROCESSABLE: a history event''s time is not a real time: %', left(r ->> 'at', 40) using errcode = 'P0001';
    end;
    if v_rid = any(v_rids) then
      raise exception 'ERR_CONFLICT: event % is listed twice in the history (duplicate event)', v_rid using errcode = 'P0001';
    end if;
    v_rids := v_rids || v_rid; v_seq := v_seq + 1;
    select operation, actor_id into v_log from request_log where request_id = v_rid;
    if found then
      if v_log.operation is distinct from r ->> 'operation' or v_log.actor_id::text is distinct from r ->> 'actor_id' then
        raise exception 'ERR_CONFLICT: event % contradicts this installation''s log', v_rid using errcode = 'P0001';
      end if;
      v_status := 'present';
    else
      select operation, claimed_actor into v_prior from recovery_claims where project_id = p_project and kind = 'event' and request_id = v_rid limit 1;
      if not found then v_status := 'claim';
      elsif v_prior.operation = r ->> 'operation' and v_prior.claimed_actor is not distinct from r ->> 'actor_id' then v_status := 'claimed-before';
      else raise exception 'ERR_CONFLICT: event % was imported before as another operation or actor', v_rid using errcode = 'P0001';
      end if;
    end if;
    n_ev := jsonb_set(n_ev, array[replace(v_status, '-', '_')], to_jsonb((n_ev ->> replace(v_status, '-', '_'))::int + 1));
    v_claims := v_claims || jsonb_build_object('seq', v_seq, 'kind', 'event', 'operation', r ->> 'operation', 'request_id', v_rid, 'claimed_at', v_at,
                                               'claimed_actor', r ->> 'actor_id', 'status', v_status);
  end loop;

  -- identity mapping: the identity map, else the same id when the export is recorded here and the id is an admitted user.
  -- The map names only actors of this archive; an actor this installation knows maps to itself or not at all, and any other maps to
  -- a different admitted user who is not also an actor of the archive, so no claim is relabelled onto someone else (review medium 1).
  for v_actor in select distinct a from (
      select x ->> 'claimed_actor' a from jsonb_array_elements(v_claims) x union all select m #>> '{export,actor}') s where a is not null loop
    v_actors := v_actors || jsonb_build_object(v_actor, 'null'::jsonb);
  end loop;
  for k, v in select key, value from jsonb_each(v_map) loop
    if not v_actors ? k then
      raise exception 'ERR_UNPROCESSABLE: identity map: % is not an actor of this archive', left(k, 100) using errcode = 'P0001';
    end if;
    if v #>> '{}' = k then continue; end if;   -- confirming an id as itself relabels nobody
    if exists (select 1 from users where id::text = k) then
      raise exception 'ERR_UNPROCESSABLE: identity map: % is a user of this installation and keeps its own id', k using errcode = 'P0001';
    end if;
    if v_actors ? (v #>> '{}') then
      raise exception 'ERR_UNPROCESSABLE: identity map: % is itself an actor of this archive; two actors cannot become one user', v #>> '{}' using errcode = 'P0001';
    end if;
  end loop;
  if (select count(distinct value) from jsonb_each(v_map)) <> (select count(*) from jsonb_each(v_map)) then
    raise exception 'ERR_UNPROCESSABLE: identity map: two archive actors map to the same user' using errcode = 'P0001';
  end if;
  for v_actor in select key from jsonb_each(v_actors) loop
    v_actors := v_actors || jsonb_build_object(v_actor, case
      when v_map ? v_actor then v_map -> v_actor
      when v_prov = 'recorded-export' and v_actor ~ c_uuid and is_admitted(v_actor::uuid) then to_jsonb(v_actor)
      else 'null'::jsonb end);
  end loop;

  v_resp := jsonb_build_object('status', 'imported', 'import_id', v_import, 'project_id', p_project, 'export_id', v_export, 'manifest_sha256', v_msha,
    'provenance', v_prov, 'complete', v_complete, 'records', n_rec, 'events', n_ev, 'attachments', n_att,
    'actors', jsonb_build_object(
      'mapped', coalesce((select jsonb_agg(key order by key) from jsonb_each(v_actors) where value <> 'null'::jsonb), '[]'::jsonb),
      'unmapped', coalesce((select jsonb_agg(key order by key) from jsonb_each(v_actors) where value = 'null'::jsonb), '[]'::jsonb)),
    'note', 'Imported assertions are claims: they grant no permission, role, approval or verdict here (REQ-EXP-04).');
  insert into recovery_imports (id, project_id, export_id, manifest, manifest_sha256, provenance, origin, identity_map, summary, complete, imported_by, request_id)
    values (v_import, p_project, v_export, m, v_msha, v_prov, v_origin, v_actors, v_resp, v_complete, p_actor, p_request_id);
  insert into recovery_claims (import_id, project_id, seq, kind, record_type, record_id, path, sha256, body, operation, request_id, claimed_at, claimed_actor, mapped_user_id, status)
    select v_import, p_project, (x ->> 'seq')::int, x ->> 'kind', x ->> 'record_type', x ->> 'record_id', x ->> 'path', x ->> 'sha256',
           case when jsonb_typeof(x -> 'body') = 'null' then null else x -> 'body' end, x ->> 'operation', (x ->> 'request_id')::uuid,
           (x ->> 'claimed_at')::timestamptz, x ->> 'claimed_actor', (v_actors ->> (x ->> 'claimed_actor'))::uuid, x ->> 'status'
      from jsonb_array_elements(v_claims) x;
  return log_and_return(p_request_id, 'import_project_archive', p_actor, v_resp);
end $function$;

CREATE OR REPLACE FUNCTION public.maintenance_guard()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare w record;
begin
  -- ROW SHARE until the caller's transaction ends: set_maintenance's EXCLUSIVE lock waits for this write to finish.
  lock table maintenance_windows in row share mode;
  select started_at into w from maintenance_windows where ended_at is null;
  if found then
    raise exception 'ERR_MAINTENANCE: Recovery in progress since %. The system is read-only until the organization owner ends it.',
      to_char(w.started_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI "UTC"') using errcode = 'P0001';
  end if;
end $function$;

CREATE OR REPLACE FUNCTION public.record_release(p_project uuid, p_version_label text, p_deployed_ref text, p_schema_version text, p_config_sha256 text, p_submissions jsonb, p_note text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_seq integer; v_id uuid; v_sub uuid; v_ids uuid[] := '{}'; v_sha text; x jsonb;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_release', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN: not the organization owner' using errcode = 'P0001'; end if;
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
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
end $function$;

CREATE OR REPLACE FUNCTION public.revoke_god(p_user uuid, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_n integer;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'revoke_god', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN: only the organization owner revokes GOD (DEC-045)' using errcode = 'P0001'; end if;
  update god_holders set effective_to = now(), revoked_by = p_actor where user_id = p_user and effective_to is null;
  get diagnostics v_n = row_count;
  -- recorded overrides are untouched by design (REQ-ACC-05): revocation governs subsequent actions only
  v_resp := jsonb_build_object('status', case when v_n > 0 then 'revoked' else 'unchanged' end, 'user_id', p_user);
  return log_and_return(p_request_id, 'revoke_god', p_actor, v_resp);
end $function$;

CREATE OR REPLACE FUNCTION public.select_project_profile(p_project uuid, p_profile uuid, p_selected boolean, p_default boolean, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    if not v_enabled then raise exception 'ERR_UNPROCESSABLE: only a profile the organization owner has enabled can be selected' using errcode = 'P0001'; end if;
    begin
      if p_default then update project_profiles set is_default = false where project_id = p_project and is_default and profile_id <> p_profile; end if;
      insert into project_profiles (project_id, profile_id, selected_by, is_default) values (p_project, p_profile, p_actor, p_default)
        on conflict (project_id, profile_id) do update set is_default = excluded.is_default;
    exception when unique_violation then   -- a concurrent "make default" took the one default slot first
      raise exception 'ERR_CONFLICT: another default was set at the same time; reload and try again' using errcode = 'P0001';
    end;
  else
    delete from project_profiles where project_id = p_project and profile_id = p_profile;
    perform expire_jobs();   -- REQ-AI-13: its queued requests in this project end refused now (0105)
  end if;
  v_resp := jsonb_build_object('status', case when p_selected then 'selected' else 'deselected' end, 'project_id', p_project, 'profile_id', p_profile,
    'default_profile_id', (select profile_id from project_profiles where project_id = p_project and is_default));
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'select_project_profile', p_actor, v_resp);
  return v_resp;
end $function$;

CREATE OR REPLACE FUNCTION public.set_maintenance(p_active boolean, p_reason text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; w maintenance_windows; v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN: only the organization owner starts or ends recovery (DEC-126)' using errcode = 'P0001'; end if;
  v_resp := replay(p_request_id, 'set_maintenance', p_actor); if v_resp is not null then return v_resp; end if;
  if p_active is null then raise exception 'ERR_UNPROCESSABLE: active must be true or false' using errcode = 'P0001'; end if;
  if p_active and v_reason is null then
    raise exception 'ERR_UNPROCESSABLE: a reason is required; it is shown to every user' using errcode = 'P0001';
  end if;
  lock table maintenance_windows in exclusive mode;
  select * into w from maintenance_windows where ended_at is null;
  if p_active then
    if found then
      v_resp := jsonb_build_object('status', 'unchanged', 'active', true, 'window_id', w.id, 'reason', w.reason, 'started_at', w.started_at);
    else
      insert into maintenance_windows (reason, started_by) values (v_reason, p_actor) returning * into w;
      v_resp := jsonb_build_object('status', 'set', 'active', true, 'window_id', w.id, 'reason', w.reason, 'started_at', w.started_at, 'started_by', w.started_by);
    end if;
  elsif not found then
    v_resp := jsonb_build_object('status', 'unchanged', 'active', false);
  else
    update maintenance_windows set ended_at = now(), ended_by = p_actor, end_reason = v_reason where id = w.id returning * into w;
    v_resp := jsonb_build_object('status', 'cleared', 'active', false, 'window_id', w.id, 'ended_at', w.ended_at, 'ended_by', w.ended_by);
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'set_maintenance', p_actor, v_resp);
  return v_resp;
end $function$;

CREATE OR REPLACE FUNCTION public.set_profile_enabled(p_profile uuid, p_enabled boolean, p_conditions_sha256 text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; v_prev boolean; v_text text := profile_conditions(); v_sha text := encode(sha256(convert_to(profile_conditions(), 'UTF8')), 'hex');
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_profile_enabled', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN: only the organization owner enables or disables a profile (REQ-AI-01)' using errcode = 'P0001'; end if;
  if p_enabled is null then raise exception 'ERR_UNPROCESSABLE: enabled must be true or false' using errcode = 'P0001'; end if;
  select enabled into v_prev from profiles where id = p_profile for update;
  if not found then raise exception 'ERR_NOT_FOUND: no such profile' using errcode = 'P0001'; end if;
  if p_enabled and exists (select 1 from profiles where id = p_profile and evaluation_sha256 is null) then
    raise exception 'ERR_UNPROCESSABLE: this profile has no evaluation record; add it to the catalog with its evaluation (REQ-AI-03, AC-06)' using errcode = 'P0001';
  end if;
  if p_enabled and p_conditions_sha256 is distinct from v_sha then
    raise exception 'ERR_UNPROCESSABLE: confirm the D-022 conditions as currently shown (no provider training, retention of 30 days or less) to enable a profile; reload the page if they changed' using errcode = 'P0001';
  end if;
  if v_prev = p_enabled then
    v_resp := jsonb_build_object('status', 'unchanged', 'profile_id', p_profile, 'enabled', p_enabled);
  else
    perform set_config('sdd.profile_enable', 'on', true);   -- profile_enable_guard lets this update through
    update profiles set enabled = p_enabled where id = p_profile;
    perform set_config('sdd.profile_enable', '', true);
    if not p_enabled then perform expire_jobs(); end if;   -- REQ-AI-13: its queued requests end refused now (0105)
    insert into profile_enablements (profile_id, enabled, conditions, conditions_sha256, actor_id, request_id)
      values (p_profile, p_enabled, case when p_enabled then v_text end,
              case when p_enabled then v_sha end, p_actor, p_request_id);
    v_resp := jsonb_build_object('status', case when p_enabled then 'enabled' else 'disabled' end, 'profile_id', p_profile, 'enabled', p_enabled,
                                 'conditions_sha256', case when p_enabled then v_sha end);
  end if;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'set_profile_enabled', p_actor, v_resp);
  return v_resp;
end $function$;
