-- CyberOS SDD — schema v0, part 81: the scope binding's review lows (scope-binding-lows, PRG-856 and the C-37 review of
-- afa50299, PRG-866; amends 0076, 0079).
-- - trim_commit / norm_commit: a commit reference is trimmed of every kind of leading and trailing whitespace (tabs, line breaks,
--   no-break and zero-width spaces, not only spaces); same_commit, the named-run check of submit_delivery and the proof's output
--   check use it, so whitespace around a commit no longer hides a run (DEC-135's rule, applied to all whitespace);
-- - run_manifest_shape: a run manifest is checked when it is written: its output commit is stored trimmed, and one that is empty or
--   holds anything but printable ASCII and plain spaces is refused (DEC-139; C-37 reviews of 7b6ecd62 and 8f82decb, low 1: a list
--   of forbidden invisible characters left gaps, and character classes depend on the database's locale); its task_scope must be
--   an object whose tasks, when given, is a list of task ids.
--   Until now any JSON was stored, and a task list that was not an array counted as no tasks, so as in scope;
-- - task_scope_ok: runs stored before this check with a task scope that is not such a list are out of scope wherever scope is
--   read (run_out_of_scope_tasks, scope_blockers, the trace), with their own blocker, instead of counting as in scope;
-- - submissions.scope_runs: submit_delivery fixes, at submission, the runs DEC-134 counts besides the named ones (the submitter's
--   and the declared humans' runs with the delivered output commit, as committed when the submission is made). counted_scope_runs
--   compared transaction-start times instead, which counted a run whose transaction began before the submission but committed
--   after it. Versions submitted before this migration (scope_runs null) keep the time comparison;
-- - acceptance_blockers_unscoped: acceptance_blockers without the scope part, so delivery_view computes scope_blockers once per
--   version instead of twice (acceptance_blockers is unchanged for its other callers).
-- Residual: a plain space inside a commit is allowed (DEC-139), and a hex commit with one inside stops being hex and matches only its
-- exact spelling (DEC-135's residual).
-- Unchanged on purpose: a hexadecimal reference of 7 or more characters matches as a prefix even when it is all digits, as DEC-135
-- states; a named run still needs the exact commit after trimming and lower-casing (DEC-135).

alter table submissions add column if not exists scope_runs uuid[];

create or replace function trim_commit(c text) returns text language sql immutable set search_path = public as $$
  select regexp_replace(c, '^[\s  ᠎ -‍    ⁠　﻿]+|[\s  ᠎ -‍    ⁠　﻿]+$', '', 'g');
$$;

create or replace function norm_commit(c text) returns text language sql immutable set search_path = public as $$
  select lower(trim_commit(c));
$$;

create or replace function same_commit(a text, b text) returns boolean language sql immutable set search_path = public as $$
  select case when a is null or b is null then false
              when norm_commit(a) = norm_commit(b) then true
              when norm_commit(a) ~ '^[0-9a-f]{7,64}$' and norm_commit(b) ~ '^[0-9a-f]{7,64}$'
                then starts_with(norm_commit(a), norm_commit(b)) or starts_with(norm_commit(b), norm_commit(a))
              else false end;
$$;

-- a commit reference DEC-139 and DEC-140 accept: not empty, and only printable ASCII and the plain space (code points 32 to 126),
-- checked by code point, not by a locale's character classes
create or replace function printable_ascii(t text) returns boolean language sql immutable set search_path = public as $$
  select coalesce(t <> '' and not exists (select 1 from regexp_split_to_table(t, '') ch where ascii(ch) not between 32 and 126), false);
$$;

-- a task scope Gate 2 can read: an object whose tasks, when present, is an array of strings
create or replace function task_scope_ok(ts jsonb) returns boolean language sql immutable set search_path = public as $$
  select coalesce(jsonb_typeof(ts) = 'object'
         and (not ts ? 'tasks'
              or (jsonb_typeof(ts->'tasks') = 'array' and not exists (select 1 from jsonb_array_elements(ts->'tasks') e where jsonb_typeof(e) <> 'string'))), false);
$$;

-- what the run lists show for a run whose task scope cannot be read (never a task id: task ids have no spaces)
create or replace function unreadable_task_scope() returns text language sql immutable set search_path = public as $$
  select 'unreadable task scope'::text;
$$;

create or replace function run_manifest_shape() returns trigger language plpgsql set search_path = public as $$
begin
  if new.output_commit is not null then
    new.output_commit := trim_commit(new.output_commit);
    -- DEC-139: printable ASCII and the plain space only (code points 32 to 126), checked by code point, not by a locale's classes
    if not printable_ascii(new.output_commit) then
      raise exception 'ERR_UNPROCESSABLE: the output commit is empty or holds a character other than printable ASCII and plain spaces (DEC-139)' using errcode = 'P0001';
    end if;
  end if;
  if not task_scope_ok(new.task_scope) then
    raise exception 'ERR_UNPROCESSABLE: task_scope must be an object whose tasks, when given, is a list of task ids' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists run_manifests_shape on run_manifests;
create trigger run_manifests_shape before insert on run_manifests for each row execute function run_manifest_shape();

create or replace function run_out_of_scope_tasks(p_run uuid, p_revision uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select case when not task_scope_ok(r.task_scope) then jsonb_build_array(unreadable_task_scope())
         else (select coalesce(jsonb_agg(t.task order by t.task), '[]'::jsonb)
                 from jsonb_array_elements_text(coalesce(r.task_scope->'tasks', '[]'::jsonb)) t(task)
                where not exists (select 1 from package_revisions pr cross join lateral jsonb_array_elements(coalesce(pr.content->'tasks', '[]'::jsonb)) rt
                                   where pr.id = p_revision and rt->>'id' = t.task)) end
    from run_manifests r where r.id = p_run;
$$;

create or replace function counted_scope_runs(p_submission uuid, p_cited_run uuid default null) returns uuid[] language plpgsql stable security definer set search_path = public as $$
declare s submissions; v_cited uuid; v_out uuid[];
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  v_cited := p_cited_run;
  if v_cited is null then
    select try_uuid(d.generated_scope->>'run_manifest_id') into v_cited from decisions d where d.submission_id = s.id and d.gate = 2;
  end if;
  select coalesce(array_agg(r.id order by r.created_at, r.id), '{}') into v_out from run_manifests r
   where r.project_id = s.project_id
     and (r.id = v_cited
          or exists (select 1 from submission_runs sr where sr.submission_id = s.id and sr.run_manifest_id = r.id)
          or r.id = any(s.scope_runs)                                     -- fixed at submission (0081)
          or (s.scope_runs is null                                        -- versions submitted before 0081
              and same_commit(r.output_commit, s.output_ref) and r.created_at <= s.created_at
              and (r.created_by = s.submitter_id
                   or exists (select 1 from submission_declarations d where d.submission_id = s.id and d.human_id = r.created_by))));
  return v_out;
end $$;

create or replace function scope_blockers(p_submission uuid, p_cited_run uuid default null) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s submissions; v_out jsonb := '[]'::jsonb; v_counted uuid[]; o record;
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  v_counted := counted_scope_runs(p_submission, p_cited_run);   -- once, not per row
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

-- acceptance_blockers (0076) without its scope part; acceptance_blockers = this || scope_blockers, as before
create or replace function acceptance_blockers_unscoped(p_submission uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s submissions; v_out jsonb; c text; v_verdict text; f record; a record;
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  v_out := submission_blockers(p_submission);
  foreach c in array revision_criteria(s.revision_id) loop
    select verdict into v_verdict from assessments where submission_id = p_submission and criterion_id = c order by version desc limit 1;
    if v_verdict is null then v_out := v_out || to_jsonb(format('criterion %s not yet assessed', c));
    elsif v_verdict <> 'satisfied' then v_out := v_out || to_jsonb(format('criterion %s assessed as not satisfied', c));
    end if;
  end loop;
  for f in select fi.seq, fi.text from findings fi where fi.submission_id = p_submission and fi.severity = 'blocking' and finding_status(fi.id) = 'open' order by fi.seq loop
    v_out := v_out || to_jsonb(format('blocking finding F-%s open: %s', f.seq, left(f.text, 120)));
  end loop;
  for a in select ei.criterion_id, ei.object_sha256 from evidence_items ei
            where ei.submission_id = p_submission and ei.object_sha256 is not null
              and not exists (select 1 from object_bindings b where b.sha256 = ei.object_sha256 and b.project_id = s.project_id and b.tombstoned_at is null)
            order by ei.criterion_id, ei.object_sha256 loop
    v_out := v_out || to_jsonb(format('criterion %s evidence attachment %s is no longer bound to this project (tombstoned or missing)', a.criterion_id, left(a.object_sha256, 12)));
  end loop;
  return v_out;
end $$;

create or replace function acceptance_blockers(p_submission uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  return acceptance_blockers_unscoped(p_submission) || scope_blockers(p_submission);
end $$;

CREATE OR REPLACE FUNCTION public.submit_delivery(p_package uuid, p_delivery uuid, p_title text, p_revision uuid, p_revision_sha256 text, p_output_ref text, p_output_sha256 text, p_tool_label text, p_declarations jsonb, p_evidence jsonb, p_note text, p_actor uuid, p_request_id uuid, p_runs jsonb DEFAULT '[]'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_scope uuid[]; v_resp jsonb; v_project uuid; v_rev record; v_delivery uuid := p_delivery; v_version integer; v_id uuid; v_sha text;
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
  if p_output_ref is null or length(btrim(p_output_ref)) = 0 then raise exception 'ERR_UNPROCESSABLE: outputRef (the delivered version) is required' using errcode = 'P0001'; end if;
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
      raise exception 'ERR_UNPROCESSABLE: run % produced output %, not the delivered version %', v_run, coalesce(v_commit, 'none'), btrim(p_output_ref) using errcode = 'P0001';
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

  -- delivery identity and version
  if v_delivery is null then
    if p_title is null or length(btrim(p_title)) = 0 then raise exception 'ERR_UNPROCESSABLE: a new delivery needs a title' using errcode = 'P0001'; end if;
    insert into deliveries (project_id, package_id, title, created_by) values (v_project, p_package, btrim(p_title), p_actor) returning id into v_delivery;
    v_version := 1;
  else
    perform 1 from deliveries where id = v_delivery and package_id = p_package for update;
    if not found then raise exception 'ERR_NOT_FOUND: delivery not in this package' using errcode = 'P0002'; end if;
    select coalesce(max(version), 0) + 1 into v_version from submissions where delivery_id = v_delivery;
  end if;

  v_sha := canonical_sha256(jsonb_build_object('delivery_id', v_delivery, 'version', v_version, 'package_id', p_package, 'revision_id', p_revision,
             'revision_sha256', p_revision_sha256, 'output_ref', btrim(p_output_ref), 'output_sha256', p_output_sha256, 'tool_label', p_tool_label,
             'note', p_note, 'submitter_id', p_actor, 'declarations', p_declarations, 'evidence', p_evidence, 'runs', to_jsonb(v_runs)));
  insert into submissions (delivery_id, project_id, package_id, version, revision_id, revision_sha256, output_ref, output_sha256, tool_label, note, submitter_id, content_sha256, request_id, scope_runs)
    values (v_delivery, v_project, p_package, v_version, p_revision, p_revision_sha256, btrim(p_output_ref), p_output_sha256, p_tool_label, p_note, p_actor, v_sha, p_request_id, v_scope)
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

CREATE OR REPLACE FUNCTION public.generated_scope_proof(p_submission uuid, p_units text[], p_contract uuid, p_run uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s submissions; k generation_contracts; r run_manifests; p proofs; u text; v_out jsonb := '[]'::jsonb; v_units text := array_to_string(p_units, ', ');
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if p_contract is null then
    return jsonb_build_object('proof_id', null, 'blockers', jsonb_build_array(format('generated scope (AC-42): the delivery changes generated unit(s) %s and no generation manifest is attached', v_units)));
  end if;
  select * into k from generation_contracts where id = p_contract and project_id = s.project_id and frozen_at is not null;
  if not found then
    return jsonb_build_object('proof_id', null, 'blockers', jsonb_build_array('generated scope (AC-42): the attached generation manifest is not a frozen generation contract of this project'));
  end if;
  if k.revision_id is distinct from s.revision_id then
    v_out := v_out || to_jsonb(format('generated scope (AC-42): generation contract %s v%s does not match the approved generation contract — it does not belong to the approved revision this delivery implements', k.name, k.version));
  end if;
  if p_run is null then
    return jsonb_build_object('proof_id', null, 'blockers', v_out || to_jsonb(format('generated scope (AC-42): no regeneration/check evidence attached for the exact delivered output %s', s.output_ref)));
  end if;
  select * into r from run_manifests where id = p_run and project_id = s.project_id;
  if not found then
    return jsonb_build_object('proof_id', null, 'blockers', v_out || to_jsonb('generated scope (AC-42): the attached regeneration run is not a run manifest of this project'::text));
  end if;
  if r.contract_id <> k.id or r.contract_sha256 <> k.contract_sha256 then
    v_out := v_out || to_jsonb(format('generated scope (AC-42): the regeneration evidence is for another configuration — run %s used another generation contract than the attached manifest %s v%s', r.id, k.name, k.version));
  end if;
  if coalesce(r.source_hashes->>'package', '') <> s.revision_sha256 then
    v_out := v_out || to_jsonb(format('generated scope (AC-42): the regeneration ran from another source — package digest %s is not the approved revision %s', coalesce(r.source_hashes->>'package', 'none'), s.revision_sha256));
  end if;
  if coalesce(norm_commit(r.output_commit), '') <> norm_commit(s.output_ref) then   -- DEC-135 (0081: any whitespace)
    v_out := v_out || to_jsonb(format('generated scope (AC-42): the regeneration evidence is for another output (%s), not the delivered output %s', coalesce(r.output_commit, 'none'), s.output_ref));
  else
    foreach u in array p_units loop
      if not exists (select 1 from jsonb_object_keys(r.output_hashes) o where units_overlap(o, u)) then
        v_out := v_out || to_jsonb(format('generated scope (AC-42): code-only patch — generated unit %s changed but the regeneration did not produce it', u));
      end if;
    end loop;
  end if;
  if exists (select 1 from jsonb_array_elements(r.results) x where x->>'outcome' is distinct from 'pass') then
    v_out := v_out || to_jsonb('generated scope (AC-42): not every approved deciding check of the regeneration passed'::text);
  end if;
  select * into p from proofs x where x.run_manifest_id = r.id and generation_proof_assessor_ok(x.id, p_submission) order by x.seq desc limit 1;
  if not found then
    v_out := v_out || to_jsonb('generated scope (AC-42): the regeneration checks lack an independent assessment (by the project''s evidence reviewer, who is neither a declared contributor nor the submitter)'::text);
  elsif p.verdict <> 'pass' then
    v_out := v_out || to_jsonb('generated scope (AC-42): the independent assessment of the regeneration failed'::text);
  end if;
  return jsonb_build_object('proof_id', case when jsonb_array_length(v_out) = 0 then p.id end, 'blockers', v_out);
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
        'generated_scope', delivery_generated_scope(s.id),
        'assessment_refusal', assessment_refusal(s.id, p_actor),
        'blockers', submission_blockers(s.id),
        'acceptance_blockers', acceptance_blockers_unscoped(s.id) || sb.blockers,   -- 0081: scope_blockers once per version
        'scope_blockers', sb.blockers,
        'runs', coalesce((select jsonb_agg(sr.run_manifest_id order by sr.run_manifest_id) from submission_runs sr where sr.submission_id = s.id), '[]'::jsonb)) order by s.version desc)
      from submissions s join package_revisions r on r.id = s.revision_id cross join lateral (select scope_blockers(s.id) as blockers) sb where s.delivery_id = v.id), '[]'::jsonb));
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
           'evidence', coalesce((select jsonb_agg(jsonb_build_object('result', ei.result, 'summary', ei.summary, 'check_ref', ei.check_ref,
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
                  'generated_scope', v_dec.generated_scope) end,
    'accepted', v_dec.id is not null and v_dec.verdict = 'accept' and v_dec.subject_sha256 = s.content_sha256,
    'acceptance_blockers', acceptance_blockers(s.id));
end $function$;

revoke execute on function printable_ascii(text), trim_commit(text), norm_commit(text), same_commit(text, text), task_scope_ok(jsonb), unreadable_task_scope(), run_manifest_shape(),
  run_out_of_scope_tasks(uuid, uuid), counted_scope_runs(uuid, uuid), scope_blockers(uuid, uuid), acceptance_blockers_unscoped(uuid), acceptance_blockers(uuid),
  submit_delivery(uuid, uuid, text, uuid, text, text, text, text, jsonb, jsonb, text, uuid, uuid, jsonb), generated_scope_proof(uuid, text[], uuid, uuid),
  delivery_view(uuid, uuid), trace_submission(uuid, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function printable_ascii(text), trim_commit(text), norm_commit(text), same_commit(text, text), task_scope_ok(jsonb), unreadable_task_scope(),
  run_out_of_scope_tasks(uuid, uuid), counted_scope_runs(uuid, uuid), scope_blockers(uuid, uuid), acceptance_blockers_unscoped(uuid), acceptance_blockers(uuid),
  submit_delivery(uuid, uuid, text, uuid, text, text, text, text, jsonb, jsonb, text, uuid, uuid, jsonb), generated_scope_proof(uuid, text[], uuid, uuid),
  delivery_view(uuid, uuid), trace_submission(uuid, text, jsonb, jsonb) to service_role;
