-- CyberOS SDD — schema v0, part 101: a machine path refused in the database too, and the bootstrap loader's review lows.
-- - wt-unit-path-sql (W4, DEC-202; PR #425 review 5748356193 low 4): gate2_accept refuses a changed unit that is a machine path
--   with the pattern parseGeneratedScope uses (src/domain/deliveries.ts MACHINE_PATH; tests/machine-paths.ts): absolute, UNC and
--   drive paths, ~/ and ~user/ home forms, URIs (one slash after the scheme is enough), ${…}, upper-case $VAR and %VAR% variables,
--   a .. segment; a repo alias like $lib/x and a name like "X: export" pass. Everything else in gate2_accept is as 0083 left it
--   (same signature, grant to service_role only, security definer, search_path public).
-- - pr427-review-lows (PR #427 reviews 5749519357, 5750000454, 5750134759; T-READY01-02; AC-19; DEC-208;
--   sdd/plan/ops/bootstrap-loader.md), bootstrap_load as 0099 left it, and:
--   a. two assessments of one criterion are "at one time" by their instant, not their spelling;
--   b. (L2) a review may carry the resolutions of its findings, loaded into review_finding_resolutions with provenance: by the member
--      who raised the finding or the approver (REQ-ACC-07), dated after the review, a blocking finding's not after the revision's
--      approval (a non-blocking one may be resolved later, as resolve_review_finding allows); a Gate 1
--      approval is refused only for an unresolved blocking finding (unresolved_blocking_findings), as gate1_approve does (0083);
--   c. (L3) a member and the approver may carry the time they joined ("from"; default the project's creation, not before it); no
--      loaded row is dated before its actor joined, and no decision before the approver was assigned;
--   d. (L4) delivery_view and package_view give the ids of evidence items, assessments and progress reports, so the GUI asks
--      bootstrap_provenance_of for each loaded one (REQ-SRC-07 (5)); otherwise as before (grants, security definer, search_path kept).
-- tests/gate2.test.ts, tests/bootstrap_loader.test.ts.

CREATE OR REPLACE FUNCTION public.gate2_accept(p_submission uuid, p_submission_sha256 text, p_actor uuid, p_request_id uuid, p_override uuid DEFAULT NULL::uuid, p_generated_scope jsonb DEFAULT NULL::jsonb, p_rationale text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; s submissions; v_current uuid; v_latest integer; v_existing record; v_block jsonb; v_dec uuid; v_rule text;
        v_changed text[]; v_version text; v_units text[]; v_applies boolean; v_contract uuid; v_run uuid; v_proof jsonb := '{}'::jsonb; v_gs_block jsonb := '[]'::jsonb; v_gs jsonb;
        v_ack_need uuid[]; v_ack uuid[]; v_missing text;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'gate2_accept', p_actor); if v_resp is not null then return v_resp; end if;
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(s.project_id, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;   -- before anything is disclosed (F-046)
  perform 1 from projects where id = s.project_id for no key update;           -- orders the authority checks with appointment and removal (F-089)
  perform 1 from packages where id = s.package_id for update;                    -- serializes with Gate 1 supersession and other Gate 2 calls
  select current_approved_revision into v_current from packages where id = s.package_id;

  select * into v_existing from decisions where submission_id = p_submission and gate = 2;
  if found then                                                                    -- the decision stands; a retry returns it (409 at the API)
    return log_and_return(p_request_id, 'gate2_accept', p_actor, jsonb_build_object('status', 'already_decided', 'decision_id', v_existing.id,
      'verdict', v_existing.verdict, 'actor_id', v_existing.actor_id, 'decided_at', v_existing.decided_at, 'package_id', s.package_id, 'override_id', v_existing.override_id,
      'generated_scope', v_existing.generated_scope));
  end if;
  if not is_current_approver(s.project_id, p_actor) then raise exception 'ERR_FORBIDDEN: not the current designated approver' using errcode = 'P0001'; end if;
  if p_submission_sha256 is distinct from s.content_sha256 then raise exception 'ERR_STALE: submission digest does not match' using errcode = 'P0001'; end if;
  if v_current is distinct from s.revision_id then
    raise exception 'ERR_STALE: the package''s approved revision has changed; this submission implements a superseded revision (AC-14)' using errcode = 'P0001';
  end if;
  select max(version) into v_latest from submissions where delivery_id = s.delivery_id;
  if v_latest <> s.version then
    raise exception 'ERR_STALE: version % of this delivery exists; only the latest version can be accepted (AC-17)', v_latest using errcode = 'P0001';
  end if;
  -- Never overridable (REQ-J05-04, C-32): actor, digest, superseded scope (C-14 ordering), latest version (AC-17), attribution (C-09),
  -- and work outside the approved revision's tasks (AC-29; scope is no process rule C-32 lets an override bypass; 0076).
  if not exists (select 1 from submission_declarations d where d.submission_id = p_submission and d.role = 'contributor') then
    raise exception 'ERR_UNPROCESSABLE: no accountable contributor declared (U-06, C-09); attribution is never overridden' using errcode = 'P0001';
  end if;
  if try_uuid(p_generated_scope->>'run_manifest_id') is not null
     and not exists (select 1 from run_manifests r where r.id = try_uuid(p_generated_scope->>'run_manifest_id') and r.project_id = s.project_id) then
    raise exception 'ERR_UNPROCESSABLE: the cited run is not a run manifest of this project; a run of another project is never cited (0078)' using errcode = 'P0001';
  end if;
  if try_uuid(p_generated_scope->>'run_manifest_id') is not null
     and not exists (select 1 from submission_runs sr where sr.submission_id = p_submission and sr.run_manifest_id = try_uuid(p_generated_scope->>'run_manifest_id')) then
    raise exception 'ERR_UNPROCESSABLE: the cited run is not one this version names; a delivery names the runs that produced it when it is submitted, and an acceptance cites one of them (DEC-133)' using errcode = 'P0001';
  end if;
  v_block := scope_blockers(p_submission, try_uuid(p_generated_scope->>'run_manifest_id'));   -- the run this acceptance cites, too (0077)
  if jsonb_array_length(v_block) > 0 then
    raise exception 'ERR_UNPROCESSABLE: not acceptable: %; scope is never overridden', (select string_agg(x, '; ') from jsonb_array_elements_text(v_block) x) using errcode = 'P0001';
  end if;
  -- DEC-136: a run of the delivered commit Gate 2 does not count, recorded by the submission, that worked out of scope never blocks,
  -- but the approver acknowledges each one; acknowledging is not an override (no override stands in for it) and does not count it
  v_ack_need := runs_to_acknowledge(p_submission, try_uuid(p_generated_scope->>'run_manifest_id'));
  if jsonb_typeof(p_generated_scope) = 'object' and p_generated_scope ? 'acknowledged_runs'
     and (jsonb_typeof(p_generated_scope->'acknowledged_runs') <> 'array'
          or exists (select 1 from jsonb_array_elements(p_generated_scope->'acknowledged_runs') x where jsonb_typeof(x) <> 'string' or try_uuid(x #>> '{}') is null)) then
    raise exception 'ERR_UNPROCESSABLE: acknowledged_runs is a list of run manifest ids (DEC-136)' using errcode = 'P0001';
  end if;
  if exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(p_generated_scope) = 'object' and jsonb_typeof(p_generated_scope->'acknowledged_runs') = 'array'
                                                      then p_generated_scope->'acknowledged_runs' else '[]'::jsonb end) x group by try_uuid(x) having count(*) > 1) then
    raise exception 'ERR_UNPROCESSABLE: a run is acknowledged once (DEC-136)' using errcode = 'P0001';
  end if;
  select coalesce(array_agg(distinct try_uuid(x)), '{}') into v_ack
    from jsonb_array_elements_text(case when jsonb_typeof(p_generated_scope) = 'object' and jsonb_typeof(p_generated_scope->'acknowledged_runs') = 'array'
                                        then p_generated_scope->'acknowledged_runs' else '[]'::jsonb end) x;
  select string_agg(x::text, ', ' order by x::text) into v_missing from unnest(v_ack_need) x where not x = any(v_ack);
  if v_missing is not null then
    raise exception 'ERR_UNPROCESSABLE: run(s) % of the delivered output worked on tasks outside the approved revision and are not counted (neither named nor recorded by the submitter or a declared human); the approver acknowledges each to accept (DEC-136)', v_missing using errcode = 'P0001';
  end if;
  select string_agg(x::text, ', ' order by x::text) into v_missing from unnest(v_ack) x where not x = any(v_ack_need);
  if v_missing is not null then
    raise exception 'ERR_UNPROCESSABLE: run(s) % need no acknowledgement; only uncounted out-of-scope runs of the delivered output are acknowledged (DEC-136)', v_missing using errcode = 'P0001';
  end if;
  -- The cited override, if any, must sit on this exact delivered version and name a rule Gate 2 checks (C-11 review, C-12 evidence).
  if p_override is not null then v_rule := gate_override_rule(p_override, 'delivery', p_submission, s.content_sha256, array['C-11', 'C-12']); end if;
  if v_rule is distinct from 'C-11' and approver_contributed_to(p_submission)
     and not exists (select 1 from submission_reviews r where r.submission_id = p_submission and r.subject_sha256 = s.content_sha256 and r.reviewer_id <> p_actor) then
    raise exception 'ERR_UNPROCESSABLE: review required — the approver contributed to this delivery (C-11, U-06 A)' using errcode = 'P0001';
  end if;
  -- AC-42: the decision states generated scope. Silence, a missing coverage-inventory version, a stale version (the inventory was
  -- reclassified since it was checked) and a statement that contradicts the inventory are refused whatever override is cited.
  if p_generated_scope is null or jsonb_typeof(p_generated_scope) <> 'object' then
    raise exception 'ERR_UNPROCESSABLE: a Gate 2 decision states generated scope (AC-42) — the units the delivery changes and the coverage-inventory version checked; a decision silent on generated scope cannot be recorded' using errcode = 'P0001';
  end if;
  if coalesce(jsonb_typeof(p_generated_scope->'changed_units'), '') <> 'array' or jsonb_array_length(p_generated_scope->'changed_units') = 0
     or exists (select 1 from jsonb_array_elements(p_generated_scope->'changed_units') x where jsonb_typeof(x) <> 'string' or btrim(x #>> '{}') = '') then
    raise exception 'ERR_UNPROCESSABLE: generated scope names the units the delivery changes (a non-empty list of paths or components)' using errcode = 'P0001';
  end if;
  -- W4 (DEC-202; 0101): a machine path would put the approver's file system into a permanent record and match no inventory unit;
  -- the same pattern as parseGeneratedScope (MACHINE_PATH), so the service role cannot record what the API refuses
  select x into v_missing from jsonb_array_elements_text(p_generated_scope->'changed_units') x
   where x ~ '^[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*(/|\\|~[A-Za-z0-9_.-]*([\\/]|[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$)|[A-Za-z]:[\\/]|[A-Za-z][A-Za-z0-9+.-]*:/|\$\{|\$[A-Z_][A-Z0-9_]*([\\/]|[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$)|%)|(^[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*|[\\/])\.\.([\\/]|[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$)' limit 1;
  if v_missing is not null then
    raise exception 'ERR_UNPROCESSABLE: generated scope names repository-relative paths (no leading /) or component names, not "%"%', left(v_missing, 80),
      case when v_missing ~ '^[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*~' then ' (a leading ~/ or ~user/ reads as a home directory, so a ~/ import alias is refused too: name the repository path it stands for)' else '' end
      using errcode = 'P0001';
  end if;
  if coalesce(jsonb_typeof(p_generated_scope->'applies'), '') <> 'boolean' then
    raise exception 'ERR_UNPROCESSABLE: generated scope states whether it applies (applies: true or false)' using errcode = 'P0001';
  end if;
  if coalesce(p_generated_scope->>'coverage_version', '') !~ '^[0-9a-f]{64}$' then
    raise exception 'ERR_UNPROCESSABLE: the generated-scope record names the coverage-inventory version it was checked against' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('coverage:' || s.project_id, 0));   -- serializes with recording/reclassifying a unit
  v_version := coverage_inventory_version(s.project_id);
  if p_generated_scope->>'coverage_version' <> v_version then
    raise exception 'ERR_STALE: the coverage inventory changed since version % was checked (a unit was recorded or reclassified); check generated scope against version %',
      p_generated_scope->>'coverage_version', v_version using errcode = 'P0001';
  end if;
  select array_agg(distinct btrim(x)) into v_changed from jsonb_array_elements_text(p_generated_scope->'changed_units') x;
  v_units := generated_units_changed(s.project_id, v_changed);
  v_applies := cardinality(v_units) > 0;
  if (p_generated_scope->>'applies')::boolean and not v_applies then
    raise exception 'ERR_UNPROCESSABLE: generated scope does not apply — none of the changed units is generated scope in coverage inventory %; record it as not applicable', v_version using errcode = 'P0001';
  elsif not (p_generated_scope->>'applies')::boolean and v_applies then
    raise exception 'ERR_UNPROCESSABLE: generated scope applies — the delivery changes generated unit(s) % of coverage inventory %; non-applicability cannot be recorded',
      array_to_string(v_units, ', '), v_version using errcode = 'P0001';
  end if;
  v_contract := try_uuid(p_generated_scope->>'contract_id'); v_run := try_uuid(p_generated_scope->>'run_manifest_id');
  if v_applies then
    v_proof := generated_scope_proof(p_submission, generated_changes(s.project_id, v_changed), v_contract, v_run); v_gs_block := v_proof->'blockers';
  end if;

  -- Evidence sufficiency (AC-16) and the generated-scope proof (AC-42) are what a GOD override of C-12 on this exact version stands in for.
  v_block := acceptance_blockers(p_submission) || v_gs_block;
  if jsonb_array_length(v_block) > 0 and v_rule is distinct from 'C-12' then
    raise exception 'ERR_UNPROCESSABLE: not acceptable: %', (select string_agg(x, '; ') from jsonb_array_elements_text(v_block) x) using errcode = 'P0001';
  end if;
  v_gs := jsonb_build_object('applies', v_applies,
    'condition', case when not v_applies then 'not_applicable' when jsonb_array_length(v_gs_block) = 0 then 'proof' else 'overridden' end,
    'coverage_version', v_version, 'changed_units', to_jsonb(v_changed), 'generated_units', to_jsonb(v_units), 'generated_changes', to_jsonb(generated_changes(s.project_id, v_changed)),
    'contract_id', case when v_applies then v_contract end, 'run_manifest_id', v_run, 'proof_id', v_proof->'proof_id',
    'override_id', case when jsonb_array_length(v_gs_block) > 0 then p_override end, 'overridden_conditions', v_gs_block,
    'acknowledged_runs', to_jsonb(v_ack_need));   -- DEC-136

  insert into decisions (project_id, package_id, revision_id, submission_id, gate, verdict, subject_sha256, actor_id, request_id, override_id, generated_scope, rationale)
    values (s.project_id, s.package_id, s.revision_id, p_submission, 2, 'accept', s.content_sha256, p_actor, p_request_id, p_override, v_gs, nullif(btrim(p_rationale), '')) returning id into v_dec;
  return log_and_return(p_request_id, 'gate2_accept', p_actor, jsonb_build_object('status', 'accepted', 'decision_id', v_dec, 'submission_id', p_submission,
    'package_id', s.package_id, 'subject_sha256', s.content_sha256, 'override_id', p_override, 'override_rule', v_rule,
    'overridden_blockers', case when v_rule = 'C-12' then v_block else '[]'::jsonb end, 'generated_scope', v_gs, 'rationale', nullif(btrim(p_rationale), '')));
end $function$;

create or replace function bootstrap_load(p_bundle jsonb, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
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
      raise exception 'ERR_UNPROCESSABLE: project.evidence_reviewer must be a member other than the approver, designated by S after the project was created' using errcode = 'P0001';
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
end $$;

-- d. (L4) the delivery page and the progress list show provenance per loaded submission, evidence item, assessment and progress report
-- (REQ-SRC-07 (5)): delivery_view and package_view as before, with the row ids bootstrap_provenance_of is asked for.
CREATE OR REPLACE FUNCTION public.delivery_view(p_delivery uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v record;
begin
  select * into v from deliveries where id = p_delivery;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v.project_id, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  return jsonb_build_object(
    'delivery', jsonb_build_object('id', v.id, 'project_id', v.project_id, 'package_id', v.package_id, 'title', v.title, 'created_at', v.created_at),
    'package', (select jsonb_build_object('id', id, 'title', title, 'current_approved_revision', current_approved_revision) from packages where id = v.package_id),
    'is_approver', is_current_approver(v.project_id, p_actor),
    'can_add_version', delivery_owner(v.id, p_actor),   -- DEC-137
    'evidence_reviewer', current_evidence_reviewer(v.project_id),
    'is_evidence_reviewer', is_current_evidence_reviewer(v.project_id, p_actor),
    'is_god', is_current_god(p_actor),
    'override_rules', to_jsonb(override_rules()),
    'submissions', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.id, 'version', s.version, 'revision_id', s.revision_id, 'revision_rev', r.rev, 'revision_sha256', s.revision_sha256,
        'is_current_revision', s.revision_id = (select current_approved_revision from packages where id = v.package_id),
        'output_ref', s.output_ref, 'output_sha256', s.output_sha256, 'tool_label', s.tool_label, 'note', s.note,
        'submitter', (select email from users where id = s.submitter_id), 'content_sha256', s.content_sha256, 'at', s.created_at,
        'criteria', to_jsonb(revision_criteria(s.revision_id)),
        'declarations', coalesce((select jsonb_agg(jsonb_build_object('email', u.email, 'role', dd.role, 'agent_label', dd.agent_label) order by dd.role, u.email)
                          from submission_declarations dd join users u on u.id = dd.human_id where dd.submission_id = s.id), '[]'::jsonb),
        'evidence', coalesce((select jsonb_agg(jsonb_build_object('id', ei.id, 'criterion_id', ei.criterion_id, 'result', ei.result, 'summary', ei.summary, 'check_ref', ei.check_ref,
                          'object_sha256', ei.object_sha256, 'performer', ei.performer, 'observed_at', ei.observed_at) order by ei.criterion_id)
                          from evidence_items ei where ei.submission_id = s.id), '[]'::jsonb),
        'assessments', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'criterion_id', a.criterion_id, 'version', a.version, 'verdict', a.verdict, 'rationale', a.rationale,
                          'assessor', (select email from users where id = a.assessor_id), 'at', a.created_at,
                          'versions', (select count(*) from assessments h where h.submission_id = s.id and h.criterion_id = a.criterion_id)) order by a.criterion_id)
                          from assessments a where a.submission_id = s.id
                           and a.version = (select max(m.version) from assessments m where m.submission_id = s.id and m.criterion_id = a.criterion_id)), '[]'::jsonb),
        'findings', coalesce((select jsonb_agg(jsonb_build_object('id', fi.id, 'code', 'F-' || fi.seq, 'severity', fi.severity, 'criterion_id', fi.criterion_id, 'text', fi.text,
                          'raised_by', (select email from users where id = fi.raised_by), 'at', fi.created_at, 'status', finding_status(fi.id),
                          'can_resolve', is_current_approver(fi.project_id, p_actor) or fi.raised_by = p_actor,
                          'history', coalesce((select jsonb_agg(jsonb_build_object('version', fr.version, 'status', fr.status, 'rationale', fr.rationale,
                                       'by', (select email from users where id = fr.actor_id), 'at', fr.created_at) order by fr.version)
                                       from finding_resolutions fr where fr.finding_id = fi.id), '[]'::jsonb)) order by fi.seq)
                          from findings fi where fi.submission_id = s.id), '[]'::jsonb),
        'approver_contributed', approver_contributed_to(s.id),
        'reviews', coalesce((select jsonb_agg(jsonb_build_object('reviewer', (select email from users where id = sr.reviewer_id), 'examined', sr.examined, 'at', sr.created_at,
                          'subject_sha256', sr.subject_sha256) order by sr.created_at) from submission_reviews sr where sr.submission_id = s.id), '[]'::jsonb),
        'decision', (select jsonb_build_object('id', d.id, 'verdict', d.verdict, 'actor', (select email from users where id = d.actor_id), 'decided_at', d.decided_at,
                          'subject_sha256', d.subject_sha256, 'override', decision_override(d.id), 'generated_scope', d.generated_scope, 'rationale', d.rationale) from decisions d where d.submission_id = s.id and d.gate = 2),
        'overrides', overrides_for_subject('delivery', s.id),
        'override_count', (select count(*) from overrides o where o.subject_kind = 'delivery' and o.subject_id = s.id),
        'is_latest', s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id),
        'generated_scope', delivery_generated_scope(s.id, cr.counted),
        'assessment_refusal', assessment_refusal(s.id, p_actor),
        'blockers', submission_blockers(s.id),
        'acceptance_blockers', acceptance_blockers_unscoped(s.id) || sb.blockers,   -- 0081: scope_blockers once per version
        'scope_blockers', sb.blockers,
        'runs', coalesce((select jsonb_agg(sr.run_manifest_id order by sr.run_manifest_id) from submission_runs sr where sr.submission_id = s.id), '[]'::jsonb)) order by s.version desc)
      from submissions s join package_revisions r on r.id = s.revision_id cross join lateral (select counted_scope_runs(s.id) as counted) cr
        cross join lateral (select scope_blockers(s.id, null, cr.counted) as blockers) sb where s.delivery_id = v.id), '[]'::jsonb));
end $function$;

CREATE OR REPLACE FUNCTION public.package_view(p_package uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_project uuid;
begin
  select project_id into v_project from packages where id = p_package;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  return jsonb_build_object(
    'package', (select jsonb_build_object('id', id, 'project_id', project_id, 'title', title, 'current_approved_revision', current_approved_revision) from packages where id = p_package),
    'is_approver', is_current_approver(v_project, p_actor),
    'is_god', is_current_god(p_actor),
    'authorization', current_authorization(p_package),
    'authorization_history', coalesce((select jsonb_agg(jsonb_build_object('state', state, 'reason', reason, 'by', created_by, 'at', created_at) order by seq desc) from authorizations where package_id = p_package), '[]'::jsonb),
    'revisions', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'rev', r.rev, 'status', r.status, 'predecessor_id', r.predecessor_id, 'content_sha256', r.content_sha256, 'created_at', r.created_at, 'created_by', r.created_by, 'out_of_date', revision_out_of_date(r.id),
                  'override_count', (select count(*) from overrides o where o.subject_kind = 'revision' and o.subject_id = r.id),
                  'decision_override', (select decision_override(d.id) from decisions d where d.revision_id = r.id and d.gate = 1)) order by r.rev desc) from package_revisions r where r.package_id = p_package), '[]'::jsonb),
    'overrides', coalesce((select jsonb_agg(x order by x->>'at') from (
                  select x from package_revisions r, jsonb_array_elements(overrides_for_subject('revision', r.id)) x where r.package_id = p_package
                  union all
                  select x from submissions s2, jsonb_array_elements(overrides_for_subject('delivery', s2.id)) x where s2.package_id = p_package) o), '[]'::jsonb),
    'override_count', ((select count(*) from overrides o join package_revisions r on r.id = o.subject_id and o.subject_kind = 'revision' where r.package_id = p_package) + (select count(*) from overrides o join submissions s2 on s2.id = o.subject_id and o.subject_kind = 'delivery' where s2.package_id = p_package)),
    'progress', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'task_ref', task_ref, 'status', status, 'note', note, 'by', created_by, 'at', created_at, 'revision_id', revision_id) order by created_at desc) from progress_reports where package_id = p_package), '[]'::jsonb),
    'exports', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'manifest_sha256', manifest_sha256, 'at', created_at, 'by', created_by) order by created_at desc) from exports where project_id = v_project), '[]'::jsonb),
    'lessons', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'text', text, 'status', status) order by created_at desc) from lessons where package_id = p_package), '[]'::jsonb));
end $function$;
