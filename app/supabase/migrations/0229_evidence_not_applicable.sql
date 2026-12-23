-- CyberOS SDD - schema v0, part 229: the result not_applicable apart from not_run (T-PILOT01-11; revision v0.36, DEC-546; plan
-- section 11 and section 6 row 51; AC-51). The number is provisional: the merge gives it the next free number.
--
-- evidence_items_result_check   also allows not_applicable. Before this migration, a result file's not-applicable was stored as
--                               not_run, so an old not_run can mean either value.
-- evidence_items.result_schema  marks the old rows: 1 on each row that exists when this migration runs, 2 on each later row. The
--                               column is added with the default 1, and then the default becomes 2, because the trigger
--                               evidence_immutable refuses an update. No submission digest includes the column.
-- submit_delivery               its check of the value also accepts not_applicable.
-- delivery_view, trace_submission  also return result_schema of each evidence item, so that the screens can name an old not_run
--                               as either value.
-- Each function is the definition in force before this migration (0156 for submit_delivery; 0227 for delivery_view; 0127 for
-- trace_submission) with only that change. Readers that do not change: export_snapshot takes each
-- column; bootstrap_load stores its rows with the default 2; review_bundle_file keeps its fields, because its digest is computed
-- again at each download. submission_blockers does not change: only pass is passing evidence (C-12).
-- Privileges: the signatures do not change, so each function keeps its grants.

alter table evidence_items drop constraint evidence_items_result_check;
alter table evidence_items add constraint evidence_items_result_check check (result in ('pass', 'fail', 'not_run', 'not_applicable'));
alter table evidence_items add column result_schema smallint not null default 1
  constraint evidence_items_result_schema_check check (result_schema in (1, 2));
alter table evidence_items alter column result_schema set default 2;

CREATE OR REPLACE FUNCTION public.submit_delivery(p_package uuid, p_delivery uuid, p_title text, p_revision uuid, p_revision_sha256 text, p_output_ref text, p_output_sha256 text, p_tool_label text, p_declarations jsonb, p_evidence jsonb, p_note text, p_actor uuid, p_request_id uuid, p_runs jsonb DEFAULT '[]'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_scope uuid[]; v_matching uuid[]; v_resp jsonb; v_project uuid; v_rev record; v_delivery uuid := p_delivery; v_version integer; v_id uuid; v_sha text;
        d jsonb; e jsonb; v_human uuid; v_criteria text[]; v_seen text[] := '{}'; rn jsonb; v_run uuid; v_commit text; v_runs uuid[] := '{}'; v_run_project uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'submit_delivery', p_actor); if v_resp is not null then return v_resp; end if;
  select project_id into v_project from packages where id = p_package;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside('C-06-membership', 'packages', p_package) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;

  -- exact references: an approved (or since superseded) revision of this package, at the digest the submitter saw
  select id, package_id, status, content_sha256, content into v_rev from package_revisions where id = p_revision;
  -- One answer for each case, so the answer discloses nothing (DEC-160; review of d94ec110a, M-A). No such revision and a revision
  -- of another project are facts of the data: no act sets them aside. A revision of another package of this project is the rule.
  if not found or (select project_id from packages where id = v_rev.package_id) is distinct from v_project then raise exception 'ERR_NOT_FOUND: [sdd:not_of_this_package] This is refused because the record named belongs to another package. Name a record of this package. Detail: revision not in this package' using errcode = 'P0002'; end if;
  if v_rev.package_id <> p_package then
    if not god_set_aside('sdd:not_of_this_package', 'packages', p_package) then raise exception 'ERR_NOT_FOUND: [sdd:not_of_this_package] This is refused because the record named belongs to another package. Name a record of this package. Detail: revision not in this package' using errcode = 'P0002'; end if;
  end if;
  if v_rev.status not in ('approved', 'superseded') then
    if not god_set_aside('sdd:revision_not_approved', 'packages', p_package) then raise exception 'ERR_UNPROCESSABLE: [sdd:revision_not_approved] This is refused because only a revision that passed Gate 1 is used here. Use the approved revision. Detail: revision % has not passed Gate 1; deliveries implement approved revisions only', p_revision using errcode = 'P0001'; end if;
  end if;
  if p_revision_sha256 is distinct from v_rev.content_sha256 then if not god_set_aside('sdd:subject_changed', 'packages', p_package) then raise exception 'ERR_STALE: [sdd:subject_changed] This is refused because the record changed after it was read: its fingerprint no longer matches. Reload it and try again. Detail: revision digest does not match' using errcode = 'P0001'; end if; end if;
  if p_output_ref is null or length(trim_commit(p_output_ref)) = 0 then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: outputRef (the delivered version) is required' using errcode = 'P0001'; end if;
  if not printable_ascii(trim_commit(p_output_ref)) then   -- DEC-140: checked and stored trimmed of every kind of whitespace (0081)
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: outputRef (the delivered version) holds a character other than printable ASCII and plain spaces (DEC-140)' using errcode = 'P0001';
  end if;
  if p_output_sha256 is not null and p_output_sha256 !~ '^[0-9a-f]{64}$' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: outputSha256 must be a 64-hex sha256' using errcode = 'P0001'; end if;

  -- declarations: admitted current members only; operator needs the agent it ran; no duplicates or contradictions
  if p_declarations is null or jsonb_typeof(p_declarations) <> 'array' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: declarations must be an array' using errcode = 'P0001'; end if;
  for d in select * from jsonb_array_elements(p_declarations) loop
    v_human := try_uuid(d->>'human_id');
    -- No human named, or no such user, is a fact of the data. No act sets it aside (review of 7977ca3a9, M-1).
    if v_human is null or not exists (select 1 from users where id = v_human) then raise exception 'ERR_UNPROCESSABLE: [sdd:person_not_admitted] This is refused because the person named must be an admitted person, not an agent or service identity. Name an admitted person. Detail: every declaration names a human (agent identity is not attribution)' using errcode = 'P0001'; end if;
    if not (is_admitted(v_human) and is_current_member(v_project, v_human)) then
      if not god_set_aside('sdd:person_not_member', 'packages', p_package) then raise exception 'ERR_UNPROCESSABLE: [sdd:person_not_member] This is refused because the person named must be a current member of the project. Add the person to the project first. Detail: declared human % is not an admitted current member of this project', v_human using errcode = 'P0001'; end if;
    end if;
    if coalesce(d->>'role', '') not in ('contributor', 'operator') then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: role must be contributor or operator' using errcode = 'P0001'; end if;
    if d->>'role' = 'operator' and nullif(btrim(coalesce(d->>'agent_label', '')), '') is null then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: an operator declaration names the agent or model that was operated' using errcode = 'P0001';
    end if;
    if (v_human::text || '/' || (d->>'role')) = any (v_seen) then
      raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: contradictory declarations: % is declared twice as %', v_human, d->>'role' using errcode = 'P0001';
    end if;
    v_seen := v_seen || (v_human::text || '/' || (d->>'role'));
  end loop;

  -- evidence: criteria of the revision only; attachments must already be bound to this project (stage → bind, spec §7)
  select coalesce(array_agg(x->>'id'), '{}') into v_criteria from jsonb_array_elements(coalesce(v_rev.content->'criteria', '[]'::jsonb)) x;
  if p_evidence is null or jsonb_typeof(p_evidence) <> 'array' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: evidence must be an array' using errcode = 'P0001'; end if;
  for e in select * from jsonb_array_elements(p_evidence) loop
    if not ((e->>'criterion_id') = any (v_criteria)) then
      if not god_set_aside('sdd:criterion_not_in_revision', 'packages', p_package) then raise exception 'ERR_UNPROCESSABLE: [sdd:criterion_not_in_revision] This is refused because the criterion named is not in the revision this work implements. Name a criterion of that revision. Detail: evidence names criterion % which is not in the approved revision', e->>'criterion_id' using errcode = 'P0001'; end if;
    end if;
    if coalesce(e->>'result', '') not in ('pass', 'fail', 'not_run', 'not_applicable') then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: result must be pass, fail, not_run or not_applicable' using errcode = 'P0001'; end if;
    if nullif(btrim(coalesce(e->>'summary', '')), '') is null then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: every evidence item has a summary' using errcode = 'P0001'; end if;
    if e->>'object_sha256' is not null and not exists (select 1 from object_bindings b where b.sha256 = e->>'object_sha256' and b.project_id = v_project and b.tombstoned_at is null) then
      if not god_set_aside('sdd:attachment_not_bound', 'packages', p_package) then raise exception 'ERR_UNPROCESSABLE: [sdd:attachment_not_bound] This is refused because the attachment named is not bound to this project. Upload and bind it first. Detail: attachment % is not bound to this project (upload and bind it first)', e->>'object_sha256' using errcode = 'P0001'; end if;
    end if;
  end loop;

  -- runs (DEC-133): the run manifests that produced this exact version, named by the submitter; each is a run of this project
  -- with the delivered output commit, so it existed before the submission; the list is part of the digest and immutable
  if p_runs is null or jsonb_typeof(p_runs) <> 'array' then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: runs must be an array of run manifest ids' using errcode = 'P0001'; end if;
  if jsonb_array_length(p_runs) > 100 then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: at most 100 runs are named per version' using errcode = 'P0001'; end if;
  for rn in select * from jsonb_array_elements(p_runs) loop
    v_run := case when jsonb_typeof(rn) = 'string' then try_uuid(rn #>> '{}') end;
    if v_run is null then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: every named run is a run manifest id' using errcode = 'P0001'; end if;
    if v_run = any (v_runs) then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: run % is named twice', v_run using errcode = 'P0001'; end if;
    select output_commit, project_id into v_commit, v_run_project from run_manifests where id = v_run;
    -- No such run and a run of another project are facts of the data, with one answer. No act sets them aside, so an act never
    -- binds a run of another tenant (security review of the fix round, existence across projects).
    if not found or v_run_project <> v_project then raise exception 'ERR_UNPROCESSABLE: [sdd:run_not_of_project] The run named is not a run manifest of this project. Detail: run % is not a run manifest of this project', v_run using errcode = 'P0001'; end if;
    if coalesce(norm_commit(v_commit), '') <> norm_commit(p_output_ref) then   -- DEC-135: equal after trimming and lower-casing (0081: any whitespace)
      if not god_set_aside('sdd:run_output_mismatch', 'packages', p_package) then raise exception 'ERR_UNPROCESSABLE: [sdd:run_output_mismatch] This is refused because the run produced another output than the delivered version. Name the runs that produced this version. Detail: run % produced output %, not the delivered version %', v_run, coalesce(v_commit, 'none'), trim_commit(p_output_ref) using errcode = 'P0001'; end if;
    end if;
    v_runs := v_runs || v_run;
  end loop;
  select coalesce(array_agg(r order by r::text), '{}') into v_runs from unnest(v_runs) r;

  -- the runs Gate 2 counts besides the named ones (DEC-134), fixed now: the submitter's and the declared humans' runs with the
  -- delivered output commit that are recorded (committed) when the submission is made (0081, scope-binding-lows: comparing
  -- transaction-start times let a run committed after the submission count, and missed one started after it but committed before)
  select coalesce(array_agg(r.id order by r.created_at, r.id), '{}') into v_scope from run_manifests r
   where r.project_id = v_project and same_commit(r.output_commit, p_output_ref)
     and (r.created_by = p_actor or r.created_by in (select try_uuid(x->>'human_id') from jsonb_array_elements(p_declarations) x));
  -- every run with the delivered output commit recorded by now, counted or not: the ones Gate 2 does not count and that worked out
  -- of scope are the ones the approver acknowledges (DEC-136, 0082)
  select coalesce(array_agg(r.id order by r.created_at, r.id), '{}') into v_matching from run_manifests r
   where r.project_id = v_project and same_commit(r.output_commit, p_output_ref);

  -- delivery identity and version
  if v_delivery is null then
    if p_title is null or length(btrim(p_title)) = 0 then raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a new delivery needs a title' using errcode = 'P0001'; end if;
    insert into deliveries (project_id, package_id, title, created_by) values (v_project, p_package, btrim(p_title), p_actor) returning id into v_delivery;
    v_version := 1;
  else
    perform 1 from deliveries where id = v_delivery and package_id = p_package for update;
    if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist: delivery not in this package' using errcode = 'P0002'; end if;
    if not delivery_owner(v_delivery, p_actor) then   -- DEC-137
      if not god_set_aside('sdd:not_delivery_owner', 'packages', p_package) then raise exception 'ERR_UNPROCESSABLE: [sdd:not_delivery_owner] This is refused because only the delivery''s creator, the submitters of its versions and the people they declared add a version to it. Start a new delivery instead. Detail: only the delivery''s owners (its creator, the submitters of its versions and the humans they declared) add a version to it; start a new delivery (DEC-137)' using errcode = 'P0001'; end if;
    end if;
    select coalesce(max(version), 0) + 1 into v_version from submissions where delivery_id = v_delivery;
  end if;

  v_sha := canonical_sha256(jsonb_build_object('delivery_id', v_delivery, 'version', v_version, 'package_id', p_package, 'revision_id', p_revision,
             'revision_sha256', p_revision_sha256, 'output_ref', trim_commit(p_output_ref), 'output_sha256', p_output_sha256, 'tool_label', p_tool_label,
             'note', p_note, 'submitter_id', p_actor, 'declarations', p_declarations, 'evidence', p_evidence, 'runs', to_jsonb(v_runs)));
  insert into submissions (delivery_id, project_id, package_id, version, revision_id, revision_sha256, output_ref, output_sha256, tool_label, note, submitter_id, content_sha256, request_id, scope_runs, matching_runs)
    values (v_delivery, v_project, p_package, v_version, p_revision, p_revision_sha256, trim_commit(p_output_ref), p_output_sha256, p_tool_label, p_note, p_actor, v_sha, p_request_id, v_scope, v_matching)
    returning id into v_id;
  insert into submission_declarations (submission_id, project_id, human_id, role, agent_label)
    select v_id, v_project, try_uuid(x->>'human_id'), x->>'role', nullif(btrim(coalesce(x->>'agent_label', '')), '') from jsonb_array_elements(p_declarations) x;
  insert into submission_runs (submission_id, project_id, run_manifest_id) select v_id, v_project, r from unnest(v_runs) r;
  insert into evidence_items (submission_id, project_id, criterion_id, result, summary, check_ref, object_sha256, performer, observed_at)
    select v_id, v_project, x->>'criterion_id', x->>'result', x->>'summary', x->>'check_ref', x->>'object_sha256', x->>'performer', (x->>'observed_at')::timestamptz
      from jsonb_array_elements(p_evidence) x;

  return log_and_return(p_request_id, 'submit_delivery', p_actor, jsonb_build_object('status', 'submitted', 'package_id', p_package, 'delivery_id', v_delivery,
    'submission_id', v_id, 'version', v_version, 'content_sha256', v_sha, 'blockers', submission_blockers(v_id)));
end $function$;

CREATE OR REPLACE FUNCTION public.delivery_view(p_delivery uuid, p_actor uuid, p_channel text DEFAULT 'session'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_owner uuid; v record; v_case text;
begin
  select * into v from deliveries where id = p_delivery;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  -- S, when the reader is a current GOD holder and S is the approver: the holder records S's acceptance here (D-083; 0185)
  v_owner := approver_owner_for(v.project_id, p_actor, p_channel);
  if not is_current_member(v.project_id, p_actor) and v_owner is null then if not god_set_aside_record('C-06-membership', 'deliveries', v.id) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  v_case := team_case(v.package_id)->>'case';   -- 0126: the proof shown and the proof control follow the package's case
  return jsonb_build_object(
    'delivery', jsonb_build_object('id', v.id, 'project_id', v.project_id, 'package_id', v.package_id, 'title', v.title, 'created_at', v.created_at),
    'package', (select jsonb_build_object('id', id, 'title', title, 'current_approved_revision', current_approved_revision) from packages where id = v.package_id),
    'is_approver', is_current_approver(v.project_id, p_actor), 'for_owner', v_owner is not null,
    'reader_member', is_current_member(v.project_id, p_actor),
    'can_add_version', delivery_owner(v.id, p_actor),   -- DEC-137
    'evidence_reviewer', current_evidence_reviewer(v.project_id),
    'is_evidence_reviewer', is_current_evidence_reviewer(v.project_id, p_actor),
    'is_god', is_current_god(p_actor, p_channel),
    'team_case', team_case(v.package_id)->>'case',   -- 0123 (REQ-TEAM-05): the package's case
    'override_rules', to_jsonb(override_rules()),
    'submissions', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.id, 'version', s.version, 'revision_id', s.revision_id, 'revision_rev', r.rev, 'revision_sha256', s.revision_sha256,
        'is_current_revision', s.revision_id = (select current_approved_revision from packages where id = v.package_id),
        'output_ref', s.output_ref, 'output_sha256', s.output_sha256, 'tool_label', s.tool_label, 'note', s.note,
        'submitter', (select email from users where id = s.submitter_id), 'content_sha256', s.content_sha256, 'at', s.created_at,
        'criteria', to_jsonb(revision_criteria(s.revision_id)),
        'declarations', coalesce((select jsonb_agg(jsonb_build_object('id', dd.id, 'email', u.email, 'role', dd.role, 'agent_label', dd.agent_label) order by dd.role, u.email)
                          from submission_declarations dd join users u on u.id = dd.human_id where dd.submission_id = s.id), '[]'::jsonb),
        'evidence', coalesce((select jsonb_agg(jsonb_build_object('id', ei.id, 'criterion_id', ei.criterion_id, 'result', ei.result, 'result_schema', ei.result_schema, 'summary', ei.summary, 'check_ref', ei.check_ref,
                          'object_sha256', ei.object_sha256, 'performer', ei.performer, 'observed_at', ei.observed_at) order by ei.criterion_id)
                          from evidence_items ei where ei.submission_id = s.id), '[]'::jsonb),
        'assessments', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'criterion_id', a.criterion_id, 'version', a.version, 'verdict', a.verdict, 'rationale', a.rationale,
                          'assessor', (select email from users where id = a.assessor_id), 'at', a.created_at,
                          'versions', (select count(*) from assessments h where h.submission_id = s.id and h.criterion_id = a.criterion_id)) order by a.criterion_id)
                          from assessments a where a.submission_id = s.id
                           and a.version = (select max(m.version) from assessments m where m.submission_id = s.id and m.criterion_id = a.criterion_id)), '[]'::jsonb),
        'findings', coalesce((select jsonb_agg(jsonb_build_object('id', fi.id, 'code', 'F-' || fi.seq, 'severity', fi.severity, 'criterion_id', fi.criterion_id, 'text', fi.text,
                          'raised_by', (select email from users where id = fi.raised_by), 'at', fi.created_at, 'status', finding_status(fi.id),
                          'can_resolve', fr.can_resolve,   -- the one rule (finding_resolver_refusals), once for each different raiser
                          'history', coalesce((select jsonb_agg(jsonb_build_object('version', fr.version, 'status', fr.status, 'rationale', fr.rationale,
                                       'by', (select email from users where id = fr.actor_id), 'at', fr.created_at) order by fr.version)
                                       from finding_resolutions fr where fr.finding_id = fi.id), '[]'::jsonb)) order by fi.seq)
                          from findings fi
                          join (select d.raised_by, cardinality(finding_resolver_refusals(s.project_id, d.raised_by, p_actor)) = 0 as can_resolve
                                  from (select distinct x.raised_by from findings x where x.submission_id = s.id) d offset 0) fr
                            on fr.raised_by is not distinct from fi.raised_by
                         where fi.submission_id = s.id), '[]'::jsonb),
        'approver_contributed', approver_contributed_to(s.id),
        'review_present', own_review_present(s.id),   -- 0109: the review Gate 2 counts (C-11)
        'review_condition_met', review_condition_met('delivery', s.id, coalesce(v_owner, p_actor), v_case)
          and holder_review_condition_met('delivery', s.id, case when v_owner is not null and v_owner <> p_actor then p_actor end),   -- 0132 (H-1): the gate's condition, by its case
        'reviews', coalesce((select jsonb_agg(jsonb_build_object('id', sr.id, 'reviewer', (select email from users where id = sr.reviewer_id), 'examined', sr.examined, 'at', sr.created_at,
                          'subject_sha256', sr.subject_sha256) order by sr.created_at) from submission_reviews sr where sr.submission_id = s.id), '[]'::jsonb),
        'independent_reviews', coalesce((select jsonb_agg(jsonb_build_object('id', ir.id, 'kind', ir.reviewer_kind, 'identity', ir.identity, 'examined', ir.examined,
                          'report_sha256', ir.report_sha256, 'subject_sha256', ir.subject_sha256, 'recorded_by', (select email from users where id = ir.recorded_by),
                          'recorded_at', ir.recorded_at) order by ir.recorded_at, ir.id)
                          from independent_reviews ir where ir.subject_kind = 'delivery' and ir.subject_id = s.id), '[]'::jsonb),   -- 0123 (AC-81)
        'decision', (select jsonb_build_object('id', d.id, 'verdict', d.verdict, 'actor', (select email from users where id = d.actor_id), 'decided_at', d.decided_at,
                          'subject_sha256', d.subject_sha256, 'override', decision_override(d.id), 'generated_scope', d.generated_scope, 'rationale', d.rationale,
                          'team_label', team_label_view(d.id)) from decisions d where d.submission_id = s.id and d.gate = 2),
        'overrides', overrides_for_subject('delivery', s.id),
        'override_count', (select count(*) from overrides o where o.subject_kind = 'delivery' and o.subject_id = s.id),
        'is_latest', s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id),
        'generated_scope', delivery_generated_scope(s.id, cr.counted),
        'assessment_refusal', assessment_refusal(s.id, p_actor),
        'blockers', submission_blockers(s.id),
        'acceptance_blockers', acceptance_blockers_unscoped(s.id) || sb.blockers,   -- 0081: scope_blockers once per version
        'scope_blockers', sb.blockers,
        'runs', coalesce((select jsonb_agg(sr.run_manifest_id order by sr.run_manifest_id) from submission_runs sr where sr.submission_id = s.id), '[]'::jsonb),
        -- 0107 (REQ-J05-08, AC-61): each run this version names, the proof that counts for it, and whether this actor is offered the
        -- proof control (0141: proof_offered, while the version has no proof that counts)
        'named_runs', coalesce((select jsonb_agg(jsonb_build_object('id', rm.id, 'kind', rm.kind, 'output_commit', rm.output_commit,
                          'recorded_by', (select email from users where id = rm.created_by),
                          'proof', (select jsonb_build_object('verdict', pf.verdict, 'assessor', (select email from users where id = pf.assessed_by), 'at', pf.created_at)
                                    from proofs pf where pf.id = rp.proof_id),
                          -- 0130 (state audit M-1): who may record is record_proof's rule (proof_write_rule), which proof_offered asks
                          -- 0133 (review R2-M-1): full separation, the evidence reviewer's newest proof when it is recorded but does not
                          -- count at Gate 2, with the reason generation_proof_assessor_ok refuses it where one of its checks names it
                          'uncounted_proof', case when rp.proof_id is null and rp.uncounted is not null then
                                       (select jsonb_build_object('verdict', pf.verdict, 'assessor', (select email from users where id = pf.assessed_by), 'at', pf.created_at,
                                          'reason', case when pf.assessed_by = s.submitter_id then 'submitter'
                                                         when exists (select 1 from submission_declarations d where d.submission_id = s.id and d.human_id = pf.assessed_by) then 'declared'
                                                         when not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
                                                              and is_current_approver(s.project_id, pf.assessed_by) then 'approver' end)
                                          from proofs pf where pf.id = rp.uncounted) end,
                          -- 0141 (T-TEAM01-12, DEC-335 answer 12): offered while this version has no proof that counts, by proof_offered
                          'can_prove', proof_offered(rm.id, s.id, p_actor)) order by rm.created_at, rm.id)
                          -- 0126 (REQ-TEAM-04): full separation, run_reviewer_proof (the creator's proof skipped); one and two people, counted_proof
                          from submission_runs sr join run_manifests rm on rm.id = sr.run_manifest_id
                          -- 0132 (review M-2): the proof shown is the one Gate 2 counts, in every case. 0141: run_reviewer_proof only names the
                          -- uncounted proof shown (full separation); it no longer decides the awaited proof or can_prove
                          cross join lateral (select counted_proof(rm.id, s.id) as proof_id,
                                                     case when v_case = 'full' then run_reviewer_proof(rm.id) end as uncounted) rp
                          where sr.submission_id = s.id), '[]'::jsonb)) order by s.version desc)
      from submissions s join package_revisions r on r.id = s.revision_id cross join lateral (select counted_scope_runs(s.id) as counted) cr
        cross join lateral (select scope_blockers(s.id, null, cr.counted) as blockers) sb where s.delivery_id = v.id), '[]'::jsonb));
end $function$;

CREATE OR REPLACE FUNCTION public.trace_submission(p_submission uuid, p_revision_sha256 text, p_tasks jsonb, p_task_ids jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s submissions; v_dec decisions; v_runs jsonb; v_criteria jsonb; v_run_ids uuid[]; v_counted uuid[];
begin
  select * into s from submissions where id = p_submission;
  if not found then return null; end if;
  select * into v_dec from decisions d where d.submission_id = s.id and d.gate = 2;
  -- the runs that produced this exact delivered output: same output commit in the project, or the run the decision cites
  v_counted := counted_scope_runs(s.id, null);   -- the runs Gate 2 counts (0078): in_scope agrees with the gate
  select coalesce(array_agg(r.id order by r.created_at, r.id), '{}') into v_run_ids from run_manifests r
   where r.project_id = s.project_id
     and (same_commit(r.output_commit, s.output_ref) or r.id = try_uuid(v_dec.generated_scope->>'run_manifest_id'));   -- DEC-135
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'contract_id', r.contract_id, 'output_commit', r.output_commit,
           'task_scope', r.task_scope, 'results', r.results, 'created_at', r.created_at,
           'all_checks_passed', not exists (select 1 from jsonb_array_elements(r.results) x where x->>'outcome' is distinct from 'pass'),
           'counted', r.id = any(v_counted), 'recorded_by', r.created_by,
           'out_of_scope_tasks', case when not task_scope_ok(r.task_scope) then jsonb_build_array(unreadable_task_scope())   -- 0081
             else coalesce((select jsonb_agg(t order by t) from jsonb_array_elements_text(coalesce(r.task_scope->'tasks', '[]'::jsonb)) t
             where not p_task_ids ? t), '[]'::jsonb) end) order by r.created_at, r.id), '[]'::jsonb)
    into v_runs from run_manifests r where r.id = any(v_run_ids);
  select coalesce(jsonb_agg(jsonb_build_object(
           'criterion_id', c->>'id', 'check', c->>'check',
           'tasks', coalesce((select jsonb_agg(t->>'id' order by t->>'id') from jsonb_array_elements(p_tasks) t
                               where jsonb_typeof(t->'criteria') = 'array' and t->'criteria' ? (c->>'id')), '[]'::jsonb),
           'evidence', coalesce((select jsonb_agg(jsonb_build_object('result', ei.result, 'result_schema', ei.result_schema, 'summary', ei.summary, 'check_ref', ei.check_ref,
                                   'object_sha256', ei.object_sha256, 'performer', ei.performer, 'observed_at', ei.observed_at) order by ei.id)
                                 from evidence_items ei where ei.submission_id = s.id and ei.criterion_id = c->>'id'), '[]'::jsonb),
           'assessment', (select jsonb_build_object('verdict', a.verdict, 'version', a.version, 'assessor_id', a.assessor_id, 'at', a.created_at)
                            from assessments a where a.submission_id = s.id and a.criterion_id = c->>'id' order by a.version desc limit 1),
           'run_results', coalesce((select jsonb_agg(jsonb_build_object('run_manifest_id', r.id, 'check', x->>'check', 'outcome', x->>'outcome', 'evidence', x->>'evidence')
                                      order by r.created_at, r.id, x->>'check')
                                    from run_manifests r cross join lateral jsonb_array_elements(r.results) x
                                    where r.id = any(v_run_ids) and x->>'criterion' = c->>'id'), '[]'::jsonb)) order by c->>'id'), '[]'::jsonb)
    into v_criteria from package_revisions pr cross join lateral jsonb_array_elements(coalesce(pr.content->'criteria', '[]'::jsonb)) c where pr.id = s.revision_id;
  return jsonb_build_object(
    'id', s.id, 'version', s.version, 'created_at', s.created_at,
    'is_latest', s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id),
    'output_ref', s.output_ref, 'output_sha256', s.output_sha256, 'content_sha256', s.content_sha256,
    'revision_sha256', s.revision_sha256, 'stale', s.revision_sha256 is distinct from p_revision_sha256,
    'criteria', v_criteria,
    'runs', v_runs,
    'in_scope', not exists (select 1 from jsonb_array_elements(v_runs) r where (r->>'counted')::boolean and jsonb_array_length(r->'out_of_scope_tasks') > 0),
    'decision', case when v_dec.id is null then null else jsonb_build_object('id', v_dec.id, 'gate', v_dec.gate, 'verdict', v_dec.verdict,
                  'actor_id', v_dec.actor_id, 'decided_at', v_dec.decided_at, 'subject_sha256', v_dec.subject_sha256, 'override_id', v_dec.override_id,
                  'generated_scope', v_dec.generated_scope, 'team_label', v_dec.team_label) end,
    'independent_reviews', coalesce((select jsonb_agg(jsonb_build_object('id', ir.id, 'subject_kind', ir.subject_kind, 'subject_id', ir.subject_id, 'subject_sha256', ir.subject_sha256, 'reviewer_kind', ir.reviewer_kind, 'identity', ir.identity, 'examined', ir.examined, 'report', jsonb_build_object('sha256', ir.report_sha256, 'path', 'objects/' || ir.report_sha256, 'present', false), 'recorded_by', ir.recorded_by, 'recorded_at', ir.recorded_at) order by ir.recorded_at, ir.id)
      from independent_reviews ir where ir.subject_kind = 'delivery' and ir.subject_id = s.id), '[]'::jsonb),   -- 0127
    'accepted', v_dec.id is not null and v_dec.verdict = 'accept',   -- 0109: the predicate accepted_submissions uses
    'acceptance_blockers', acceptance_blockers(s.id));
end $function$;
