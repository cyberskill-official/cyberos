-- CyberOS SDD — schema v0, part 82: the approver acknowledges uncounted out-of-scope runs (DEC-136, scope-unnamed-runs), and only
-- a delivery's owners add versions to it (DEC-137, delivery-version-owners); amends 0079 and 0081.
-- - submissions.matching_runs: submit_delivery fixes, at submission, every run with the delivered output commit recorded by then;
-- - runs_to_acknowledge: of those, the runs Gate 2 does not count (neither named, nor recorded by the submitter or a declared human,
--   nor cited) that worked on tasks outside the approved revision or have an unreadable task scope. Versions submitted before this
--   migration (matching_runs null) take the runs with the commit recorded no later than the submission;
-- - gate2_accept refuses an acceptance that does not acknowledge each of them, and one that acknowledges any other run, in
--   generated_scope.acknowledged_runs; the decision's generated-scope record keeps the acknowledged runs. It is checked beside
--   scope, before any override is weighed: no override stands in for it, and an acknowledged run is still not counted;
-- - delivery_generated_scope marks each run to acknowledge, so the Gate 2 panel asks for it;
-- - delivery_owner / submit_delivery: a version is added to an existing delivery only by its creator, the submitter of one of its
--   versions or a human one of its versions declares; anyone else starts a new delivery (refused with the reason, 422). The
--   latest-version rule of gate2_accept (AC-17) is unchanged; delivery_view says whether the viewer may add a version.
-- - submit_delivery refuses a delivered output reference that, trimmed, holds anything but printable ASCII and plain spaces
--   (DEC-140, extending DEC-139 to the delivery's side of the match: an invisible character there hid the submitter's run); the
--   reference is trimmed of every kind of whitespace (trim_commit) before the check and stored so, which equals btrim for a plain one.
-- - scope_blockers, runs_to_acknowledge and delivery_generated_scope take the counted runs when the caller has them, so delivery_view
--   computes counted_scope_runs once per version (C-37 review of 7b6ecd62, low 5); gate2_accept refuses a run acknowledged twice.

alter table submissions add column if not exists matching_runs uuid[];
drop function if exists scope_blockers(uuid, uuid);
drop function if exists delivery_generated_scope(uuid);

create or replace function scope_blockers(p_submission uuid, p_cited_run uuid default null, p_counted uuid[] default null) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s submissions; v_out jsonb := '[]'::jsonb; v_counted uuid[]; o record;
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  v_counted := coalesce(p_counted, counted_scope_runs(p_submission, p_cited_run));   -- once, or as the caller computed it (0082)
  for o in select r.id, r.created_at, task_scope_ok(r.task_scope) as readable from run_manifests r where r.id = any(v_counted) order by r.created_at, r.id loop
    if not o.readable then
      v_out := v_out || to_jsonb(format('run %s records a task scope that is not a list of task ids, so its scope cannot be checked: unreadable scope cannot satisfy acceptance (AC-29)', o.id));
    else
      v_out := v_out || coalesce((select jsonb_agg(to_jsonb(format('run %s worked on task %s, outside the approved revision''s tasks: out-of-scope work cannot satisfy acceptance (AC-29)', o.id, t)) order by t)
                                    from jsonb_array_elements_text(run_out_of_scope_tasks(o.id, s.revision_id)) t), '[]'::jsonb);
    end if;
  end loop;
  return v_out;
end $$;

create or replace function delivery_owner(p_delivery uuid, p_actor uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from deliveries where id = p_delivery and created_by = p_actor)
      or exists (select 1 from submissions x where x.delivery_id = p_delivery and x.submitter_id = p_actor)
      or exists (select 1 from submission_declarations d join submissions x on x.id = d.submission_id where x.delivery_id = p_delivery and d.human_id = p_actor);
$$;

create or replace function runs_to_acknowledge(p_submission uuid, p_cited_run uuid default null, p_counted uuid[] default null) returns uuid[] language plpgsql stable security definer set search_path = public as $$
declare s submissions; v_counted uuid[]; v_out uuid[];
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  v_counted := coalesce(p_counted, counted_scope_runs(p_submission, p_cited_run));
  select coalesce(array_agg(r.id order by r.created_at, r.id), '{}') into v_out from run_manifests r
   where r.project_id = s.project_id and not (r.id = any(v_counted))
     and (r.id = any(s.matching_runs)
          or (s.matching_runs is null and same_commit(r.output_commit, s.output_ref) and r.created_at <= s.created_at))
     and jsonb_array_length(run_out_of_scope_tasks(r.id, s.revision_id)) > 0;
  return v_out;
end $$;

CREATE OR REPLACE FUNCTION public.submit_delivery(p_package uuid, p_delivery uuid, p_title text, p_revision uuid, p_revision_sha256 text, p_output_ref text, p_output_sha256 text, p_tool_label text, p_declarations jsonb, p_evidence jsonb, p_note text, p_actor uuid, p_request_id uuid, p_runs jsonb DEFAULT '[]'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_scope uuid[]; v_matching uuid[]; v_resp jsonb; v_project uuid; v_rev record; v_delivery uuid := p_delivery; v_version integer; v_id uuid; v_sha text;
        d jsonb; e jsonb; v_human uuid; v_criteria text[]; v_seen text[] := '{}'; rn jsonb; v_run uuid; v_commit text; v_runs uuid[] := '{}';
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'submit_delivery', p_actor); if v_resp is not null then return v_resp; end if;
  select project_id into v_project from packages where id = p_package;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;

  -- exact references: an approved (or since superseded) revision of this package, at the digest the submitter saw
  select id, package_id, status, content_sha256, content into v_rev from package_revisions where id = p_revision;
  if not found or v_rev.package_id <> p_package then raise exception 'ERR_NOT_FOUND: revision not in this package' using errcode = 'P0002'; end if;
  if v_rev.status not in ('approved', 'superseded') then
    raise exception 'ERR_UNPROCESSABLE: revision % has not passed Gate 1; deliveries implement approved revisions only', p_revision using errcode = 'P0001';
  end if;
  if p_revision_sha256 is distinct from v_rev.content_sha256 then raise exception 'ERR_STALE: revision digest does not match' using errcode = 'P0001'; end if;
  if p_output_ref is null or length(trim_commit(p_output_ref)) = 0 then raise exception 'ERR_UNPROCESSABLE: outputRef (the delivered version) is required' using errcode = 'P0001'; end if;
  if not printable_ascii(trim_commit(p_output_ref)) then   -- DEC-140: checked and stored trimmed of every kind of whitespace (0081)
    raise exception 'ERR_UNPROCESSABLE: outputRef (the delivered version) holds a character other than printable ASCII and plain spaces (DEC-140)' using errcode = 'P0001';
  end if;
  if p_output_sha256 is not null and p_output_sha256 !~ '^[0-9a-f]{64}$' then raise exception 'ERR_UNPROCESSABLE: outputSha256 must be a 64-hex sha256' using errcode = 'P0001'; end if;

  -- declarations: admitted current members only; operator needs the agent it ran; no duplicates or contradictions
  if p_declarations is null or jsonb_typeof(p_declarations) <> 'array' then raise exception 'ERR_UNPROCESSABLE: declarations must be an array' using errcode = 'P0001'; end if;
  for d in select * from jsonb_array_elements(p_declarations) loop
    v_human := try_uuid(d->>'human_id');
    if v_human is null then raise exception 'ERR_UNPROCESSABLE: every declaration names a human (agent identity is not attribution)' using errcode = 'P0001'; end if;
    if not (is_admitted(v_human) and is_current_member(v_project, v_human)) then
      raise exception 'ERR_UNPROCESSABLE: declared human % is not an admitted current member of this project', v_human using errcode = 'P0001';
    end if;
    if coalesce(d->>'role', '') not in ('contributor', 'operator') then raise exception 'ERR_UNPROCESSABLE: role must be contributor or operator' using errcode = 'P0001'; end if;
    if d->>'role' = 'operator' and nullif(btrim(coalesce(d->>'agent_label', '')), '') is null then
      raise exception 'ERR_UNPROCESSABLE: an operator declaration names the agent or model that was operated' using errcode = 'P0001';
    end if;
    if (v_human::text || '/' || (d->>'role')) = any (v_seen) then
      raise exception 'ERR_UNPROCESSABLE: contradictory declarations: % is declared twice as %', v_human, d->>'role' using errcode = 'P0001';
    end if;
    v_seen := v_seen || (v_human::text || '/' || (d->>'role'));
  end loop;

  -- evidence: criteria of the revision only; attachments must already be bound to this project (stage → bind, spec §7)
  select coalesce(array_agg(x->>'id'), '{}') into v_criteria from jsonb_array_elements(coalesce(v_rev.content->'criteria', '[]'::jsonb)) x;
  if p_evidence is null or jsonb_typeof(p_evidence) <> 'array' then raise exception 'ERR_UNPROCESSABLE: evidence must be an array' using errcode = 'P0001'; end if;
  for e in select * from jsonb_array_elements(p_evidence) loop
    if not ((e->>'criterion_id') = any (v_criteria)) then
      raise exception 'ERR_UNPROCESSABLE: evidence names criterion % which is not in the approved revision', e->>'criterion_id' using errcode = 'P0001';
    end if;
    if coalesce(e->>'result', '') not in ('pass', 'fail', 'not_run') then raise exception 'ERR_UNPROCESSABLE: result must be pass, fail or not_run' using errcode = 'P0001'; end if;
    if nullif(btrim(coalesce(e->>'summary', '')), '') is null then raise exception 'ERR_UNPROCESSABLE: every evidence item has a summary' using errcode = 'P0001'; end if;
    if e->>'object_sha256' is not null and not exists (select 1 from object_bindings b where b.sha256 = e->>'object_sha256' and b.project_id = v_project and b.tombstoned_at is null) then
      raise exception 'ERR_UNPROCESSABLE: attachment % is not bound to this project (upload and bind it first)', e->>'object_sha256' using errcode = 'P0001';
    end if;
  end loop;

  -- runs (DEC-133): the run manifests that produced this exact version, named by the submitter; each is a run of this project
  -- with the delivered output commit, so it existed before the submission; the list is part of the digest and immutable
  if p_runs is null or jsonb_typeof(p_runs) <> 'array' then raise exception 'ERR_UNPROCESSABLE: runs must be an array of run manifest ids' using errcode = 'P0001'; end if;
  if jsonb_array_length(p_runs) > 100 then raise exception 'ERR_UNPROCESSABLE: at most 100 runs are named per version' using errcode = 'P0001'; end if;
  for rn in select * from jsonb_array_elements(p_runs) loop
    v_run := case when jsonb_typeof(rn) = 'string' then try_uuid(rn #>> '{}') end;
    if v_run is null then raise exception 'ERR_UNPROCESSABLE: every named run is a run manifest id' using errcode = 'P0001'; end if;
    if v_run = any (v_runs) then raise exception 'ERR_UNPROCESSABLE: run % is named twice', v_run using errcode = 'P0001'; end if;
    select output_commit into v_commit from run_manifests where id = v_run and project_id = v_project;
    if not found then raise exception 'ERR_UNPROCESSABLE: run % is not a run manifest of this project', v_run using errcode = 'P0001'; end if;
    if coalesce(norm_commit(v_commit), '') <> norm_commit(p_output_ref) then   -- DEC-135: equal after trimming and lower-casing (0081: any whitespace)
      raise exception 'ERR_UNPROCESSABLE: run % produced output %, not the delivered version %', v_run, coalesce(v_commit, 'none'), trim_commit(p_output_ref) using errcode = 'P0001';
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
    if p_title is null or length(btrim(p_title)) = 0 then raise exception 'ERR_UNPROCESSABLE: a new delivery needs a title' using errcode = 'P0001'; end if;
    insert into deliveries (project_id, package_id, title, created_by) values (v_project, p_package, btrim(p_title), p_actor) returning id into v_delivery;
    v_version := 1;
  else
    perform 1 from deliveries where id = v_delivery and package_id = p_package for update;
    if not found then raise exception 'ERR_NOT_FOUND: delivery not in this package' using errcode = 'P0002'; end if;
    if not delivery_owner(v_delivery, p_actor) then   -- DEC-137
      raise exception 'ERR_UNPROCESSABLE: only the delivery''s owners (its creator, the submitters of its versions and the humans they declared) add a version to it; start a new delivery (DEC-137)' using errcode = 'P0001';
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

CREATE OR REPLACE FUNCTION public.gate2_accept(p_submission uuid, p_submission_sha256 text, p_actor uuid, p_request_id uuid, p_override uuid DEFAULT NULL::uuid, p_generated_scope jsonb DEFAULT NULL::jsonb)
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
  if not is_current_member(s.project_id, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;   -- before anything is disclosed (F-046)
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

  insert into decisions (project_id, package_id, revision_id, submission_id, gate, verdict, subject_sha256, actor_id, request_id, override_id, generated_scope)
    values (s.project_id, s.package_id, s.revision_id, p_submission, 2, 'accept', s.content_sha256, p_actor, p_request_id, p_override, v_gs) returning id into v_dec;
  return log_and_return(p_request_id, 'gate2_accept', p_actor, jsonb_build_object('status', 'accepted', 'decision_id', v_dec, 'submission_id', p_submission,
    'package_id', s.package_id, 'subject_sha256', s.content_sha256, 'override_id', p_override, 'override_rule', v_rule,
    'overridden_blockers', case when v_rule = 'C-12' then v_block else '[]'::jsonb end, 'generated_scope', v_gs));
end $function$;

CREATE OR REPLACE FUNCTION public.delivery_generated_scope(p_submission uuid, p_counted uuid[] DEFAULT NULL::uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s submissions; v_ack uuid[];
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  v_ack := runs_to_acknowledge(s.id, null, p_counted);   -- DEC-136
  return jsonb_build_object(
    'coverage_version', coverage_inventory_version(s.project_id),
    'generated_units', coalesce((select jsonb_agg(c.unit order by c.unit) from current_coverage_units(s.project_id) c where c.classification = 'generated'), '[]'::jsonb),
    'contracts', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'version', k.version, 'contract_sha256', k.contract_sha256) order by k.name, k.version)
                  from generation_contracts k where k.project_id = s.project_id and k.revision_id = s.revision_id and k.frozen_at is not null), '[]'::jsonb),
    'runs', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'contract_id', r.contract_id, 'kind', r.kind, 'output_commit', r.output_commit, 'contract_sha256', r.contract_sha256,
                  'source_matches', coalesce(r.source_hashes->>'package', '') = s.revision_sha256,
                  'named', exists (select 1 from submission_runs sr where sr.submission_id = s.id and sr.run_manifest_id = r.id),
                  'to_acknowledge', r.id = any(v_ack),
                  'recorded_by', (select email from users where id = r.created_by),
                  'out_of_scope_tasks', run_out_of_scope_tasks(r.id, s.revision_id),
                  'outputs', (select coalesce(jsonb_agg(o order by o), '[]'::jsonb) from jsonb_object_keys(r.output_hashes) o),
                  'all_checks_passed', not exists (select 1 from jsonb_array_elements(r.results) x where x->>'outcome' is distinct from 'pass'),
                  'assessment', (select jsonb_build_object('verdict', p.verdict, 'assessor', (select email from users where id = p.assessed_by), 'at', p.created_at)
                                 from proofs p where p.run_manifest_id = r.id and generation_proof_assessor_ok(p.id, s.id) order by p.seq desc limit 1)) order by r.created_at)
                  from run_manifests r where r.project_id = s.project_id and same_commit(r.output_commit, s.output_ref)), '[]'::jsonb));   -- DEC-135
end $function$;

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
  if not is_current_member(v.project_id, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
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
        'evidence', coalesce((select jsonb_agg(jsonb_build_object('criterion_id', ei.criterion_id, 'result', ei.result, 'summary', ei.summary, 'check_ref', ei.check_ref,
                          'object_sha256', ei.object_sha256, 'performer', ei.performer, 'observed_at', ei.observed_at) order by ei.criterion_id)
                          from evidence_items ei where ei.submission_id = s.id), '[]'::jsonb),
        'assessments', coalesce((select jsonb_agg(jsonb_build_object('criterion_id', a.criterion_id, 'version', a.version, 'verdict', a.verdict, 'rationale', a.rationale,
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
                          'subject_sha256', d.subject_sha256, 'override', decision_override(d.id), 'generated_scope', d.generated_scope) from decisions d where d.submission_id = s.id and d.gate = 2),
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

revoke execute on function delivery_owner(uuid, uuid), runs_to_acknowledge(uuid, uuid, uuid[]), scope_blockers(uuid, uuid, uuid[]),
  submit_delivery(uuid, uuid, text, uuid, text, text, text, text, jsonb, jsonb, text, uuid, uuid, jsonb), gate2_accept(uuid, text, uuid, uuid, uuid, jsonb),
  delivery_generated_scope(uuid, uuid[]), delivery_view(uuid, uuid) from public, anon, authenticated;
grant execute on function delivery_owner(uuid, uuid), runs_to_acknowledge(uuid, uuid, uuid[]), scope_blockers(uuid, uuid, uuid[]),
  submit_delivery(uuid, uuid, text, uuid, text, text, text, text, jsonb, jsonb, text, uuid, uuid, jsonb), gate2_accept(uuid, text, uuid, uuid, uuid, jsonb),
  delivery_generated_scope(uuid, uuid[]), delivery_view(uuid, uuid) to service_role;
