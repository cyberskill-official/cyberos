-- T-STATE02-06 (revision v0.26.8, R12; spec REQ-J05-02; AC-101). It closes finding L-1 of REC-AUDIT-006.
-- 1. Each blocker that acceptance_blockers returns starts with a declared code, `[sdd:<code>] <sentence>`, as a team-size blocker does
--    (`[team:<code>]`, 0126). The screens decide whose turn a blocker is by its code, never by its sentence, which holds free text: a
--    criterion's id, a finding, a run's name. The codes are in src/domain/deliveries.ts (ACCEPTANCE_BLOCKERS, tested equal). Where a
--    declared code says the same, the blocker has that code: revision_superseded, attribution_missing and attachment_not_bound.
--    The conditions and the sentences do not change, so Gate 2 blocks as before.
-- 2. package_deliveries gives the time of each delivery's latest version (latest_at). The stage of a package follows the delivery
--    whose version is the newest (pr566-review-lows L4). Before, it followed the delivery that was created last.
-- No table changes and no stored row changes. Each body is a copy of the body in the schema snapshot of migration 0239, with only these
-- changes.

CREATE OR REPLACE FUNCTION public.submission_blockers(p_submission uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s record; v_current uuid; v_content jsonb; v_out jsonb := '[]'::jsonb; c jsonb;
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  select current_approved_revision into v_current from packages where id = s.package_id;
  select content into v_content from package_revisions where id = s.revision_id;
  if v_current is distinct from s.revision_id then
    v_out := v_out || to_jsonb('[sdd:revision_superseded] out of date: submitted against a revision that is not the package''s current approved revision'::text);
  end if;
  if not exists (select 1 from submission_declarations d where d.submission_id = p_submission and d.role = 'contributor') then
    v_out := v_out || to_jsonb('[sdd:attribution_missing] no accountable contributor declared (U-06, C-09)'::text);
  end if;
  for c in select * from jsonb_array_elements(coalesce(v_content->'criteria', '[]'::jsonb)) loop
    if not exists (select 1 from evidence_items e where e.submission_id = p_submission and e.criterion_id = c->>'id') then
      v_out := v_out || to_jsonb(format('[sdd:evidence_missing] criterion %s has no evidence', c->>'id'));
    elsif not exists (select 1 from evidence_items e where e.submission_id = p_submission and e.criterion_id = c->>'id' and e.result = 'pass') then
      v_out := v_out || to_jsonb(format('[sdd:evidence_not_passing] criterion %s has no passing evidence', c->>'id'));
    end if;
  end loop;
  return v_out;
end $function$;

CREATE OR REPLACE FUNCTION public.acceptance_blockers_unscoped(p_submission uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s submissions; v_out jsonb; c text; v_verdict text; v_assessor uuid; v_undecided boolean; f record; a record;
        v_case text; v_at timestamptz; v_open boolean := false;
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  v_out := submission_blockers(p_submission);
  -- 0102: asked only while the version is undecided, so an accepted version reads the same after a later change of roles
  v_undecided := not exists (select 1 from decisions d where d.submission_id = p_submission and d.gate = 2);
  v_case := team_case(s.package_id)->>'case';   -- 0126 (REQ-TEAM-02): the case now, the gate's
  foreach c in array revision_criteria(s.revision_id) loop
    select verdict, assessor_id, created_at into v_verdict, v_assessor, v_at from assessments where submission_id = p_submission and criterion_id = c order by version desc limit 1;
    if v_verdict is null then v_out := v_out || to_jsonb(format('[sdd:criterion_not_assessed] criterion %s not yet assessed', c)); v_open := true;
    elsif v_verdict <> 'satisfied' then v_out := v_out || to_jsonb(format('[sdd:criterion_not_satisfied] criterion %s assessed as not satisfied', c));
    -- 0126 (REQ-TEAM-02, REQ-TEAM-04, ADR-013 point 3): the re-check by the case at the gate, while undecided, the designation read at
    -- the record's time. One person: the approver of that time. Two people: the evidence reviewer of that time, not the current approver.
    elsif v_case = 'one' then
      if v_undecided and v_assessor is distinct from approver_at(s.project_id, v_at) then
        v_out := v_out || to_jsonb(format('[team:assessor_not_allowed] The case of this package does not allow this person to record its assessments. Criterion %s: the person the case names assesses it again.', c)); v_open := true;
      end if;
    elsif v_case = 'two' then
      if v_undecided and (v_assessor is distinct from evidence_reviewer_at(s.project_id, v_at) or is_current_approver(s.project_id, v_assessor)) then
        v_out := v_out || to_jsonb(format('[team:assessor_not_allowed] The case of this package does not allow this person to record its assessments. Criterion %s: the person the case names assesses it again.', c)); v_open := true;
      end if;
    -- 0102 (REC-AUDIT-005 H8, REQ-ACC-07): record_assessment refuses the approver when an assessment is written; the approver may
    -- have been appointed since, so the same independence is asked again here, where the assessment is used
    elsif v_undecided and is_current_approver(s.project_id, v_assessor) then
      v_out := v_out || to_jsonb(format('[sdd:assessed_by_approver] criterion %s was assessed by the current approver; the evidence reviewer reassesses it (REQ-ACC-07)', c));
    -- 0126 (ADR-013 point 3): full separation's one fixed check, which no assessment record_assessment stores under it can fail
    elsif v_undecided and (v_assessor = s.submitter_id or exists (select 1 from submission_declarations d where d.submission_id = s.id and d.human_id = v_assessor)) then
      v_out := v_out || to_jsonb(format('[team:assessor_not_allowed] The case of this package does not allow this person to record its assessments. Criterion %s: the person the case names assesses it again.', c));
    end if;
  end loop;
  -- 0126 (REQ-ACC-07, REQ-TEAM-04): two people with no designation, while an assessment is still to be recorded, the gate names S
  if v_case = 'two' and v_undecided and v_open and evidence_reviewer_at(s.project_id, now()) is null then
    v_out := v_out || to_jsonb('[team:no_evidence_reviewer] No evidence reviewer is designated for this project. The organization owner designates a current member other than the approver as the evidence reviewer.'::text);
  end if;
  for f in select fi.seq, fi.text from findings fi where fi.submission_id = p_submission and fi.severity = 'blocking' and finding_status(fi.id) = 'open' order by fi.seq loop
    v_out := v_out || to_jsonb(format('[sdd:finding_open] blocking finding F-%s open: %s', f.seq, left(f.text, 120)));
  end loop;
  for a in select ei.criterion_id, ei.object_sha256 from evidence_items ei
            where ei.submission_id = p_submission and ei.object_sha256 is not null
              and not exists (select 1 from object_bindings b where b.sha256 = ei.object_sha256 and b.project_id = s.project_id and b.tombstoned_at is null)
            order by ei.criterion_id, ei.object_sha256 loop
    v_out := v_out || to_jsonb(format('[sdd:attachment_not_bound] criterion %s evidence attachment %s is no longer bound to this project (tombstoned or missing)', a.criterion_id, left(a.object_sha256, 12)));
  end loop;
  return v_out;
end $function$;

CREATE OR REPLACE FUNCTION public.scope_blockers(p_submission uuid, p_cited_run uuid DEFAULT NULL::uuid, p_counted uuid[] DEFAULT NULL::uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s submissions; v_out jsonb := '[]'::jsonb; v_counted uuid[]; o record;
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  v_counted := coalesce(p_counted, counted_scope_runs(p_submission, p_cited_run));   -- once, or as the caller computed it (0082)
  for o in select r.id, r.created_at, task_scope_ok(r.task_scope) as readable from run_manifests r where r.id = any(v_counted) order by r.created_at, r.id loop
    if not o.readable then
      v_out := v_out || to_jsonb(format('[sdd:run_scope_unreadable] %s records a task scope that is not a list of task ids, so its scope cannot be checked: unreadable scope cannot satisfy acceptance (AC-29)', run_name(o.id, p_submission)));
    else
      v_out := v_out || coalesce((select jsonb_agg(to_jsonb(format('[sdd:run_outside_revision] %s worked on task %s, outside the approved revision''s tasks: out-of-scope work cannot satisfy acceptance (AC-29)', run_name(o.id, p_submission), t)) order by t)
                                    from jsonb_array_elements_text(run_out_of_scope_tasks(o.id, s.revision_id)) t), '[]'::jsonb);
    end if;
  end loop;
  return v_out;
end $function$;

CREATE OR REPLACE FUNCTION public.package_deliveries(p_package uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_project uuid;
begin
  select project_id into v_project from packages where id = p_package;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then if not god_set_aside_record('C-06-membership', 'packages', p_package) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'title', d.title, 'created_at', d.created_at,
      'latest_at', (select max(s.created_at) from submissions s where s.delivery_id = d.id),   -- 0255: the stage follows the newest version
      'latest_version', (select max(version) from submissions s where s.delivery_id = d.id),
      'latest_blockers', (select submission_blockers(s.id) from submissions s where s.delivery_id = d.id order by s.version desc limit 1)) order by d.created_at desc)
    from deliveries d where d.package_id = p_package), '[]'::jsonb);
end $function$;
