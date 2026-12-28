-- CyberOS SDD - schema v0, part 277: the general rule of 0275 for Gate 2 (REQ-GOD-05, REQ-GOD-04, REQ-CH-06; C-11, C-12).
-- It depends on 0275. The number is provisional: it is taken as the next free one at merge.
-- Security-sensitive (access rules): reviewed at high effort.
--
-- The rule. A GOD act that changes or deletes a record that Gate 2 reads names each code of Gate 2 that goes away with it. god_gate2_conditions() reads the
-- conditions of each delivery that the act can change, before the act and after it, and god_run_guarded() compares them, as it does for Gate 1.
-- For both gates the delete of a package or of a project is compared too: it can take a record of a revision or of a delivery that stays (project_delete_reaches).
-- gate2_delivery_codes() gives the conditions of a delivery, each one from the function that gate2_accept asks. Two functions of gate2_accept give parts
-- of their work to a function of their own, so that the gate and the rule read one definition: who can assess (assessment_person_refusal), and the
-- proof that counts for a run (generation_proof_newest).
--
-- A delivery that is accepted is compared too, as if no decision was there: an act can take the acceptance back later (0275 says the same for a revision).
-- p_undecided says it to the functions that read a decided delivery in another way.
--
-- What the caller states at the acceptance is no condition here: the fingerprint, the changed units, the version of the inventory, the cited run and
-- the acknowledged runs. The changed units are not known before the acceptance, so each generated unit of the project counts as changed.
--
-- Three rules for single acts. A file that a named run gets, and a run that a delivery gets, set C-12 aside while the project has a generated unit. A release item that gets another delivery names sdd:not_accepted while that delivery is not accepted (C-15), as record_release
-- does. A run that an accepted or overridden delivery names, and the run, the contract and the proof that an acceptance cites, stay as they are while the
-- acceptance or the override is there: first an act takes it back.
--
-- Rollback: this part is forward-only. To undo it, a later part puts the bodies of 0275 back and drops the new functions.

create function v0277_patch(p_fn text, p_old text, p_new text) returns void
language plpgsql set search_path = public as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0277: the anchor "%" is not found exactly one time in %', left(p_old, 120), p_fn;
  end if;
  execute replace(v_def, p_old, p_new);
end $$;
revoke all on function v0277_patch(text, text, text) from public, anon, authenticated, service_role;

-- Why this person's assessment does not count at Gate 2 while the delivery is not decided: the code, or null. The case is the case of the team now, and
-- the role is that of the time of the assessment (REQ-TEAM-02, REQ-TEAM-04, REQ-ACC-07, ADR-013 point 3).
create function assessment_person_refusal(p_submission uuid, p_assessor uuid, p_at timestamptz, p_case text) returns text
language sql stable security definer set search_path = public as $$
  select case
    when p_case = 'one' then case when p_assessor is distinct from approver_at(s.project_id, p_at) then 'team:assessor_not_allowed' end
    when p_case = 'two' then case when p_assessor is distinct from evidence_reviewer_at(s.project_id, p_at) or is_current_approver(s.project_id, p_assessor) then 'team:assessor_not_allowed' end
    when is_current_approver(s.project_id, p_assessor) then 'sdd:assessed_by_approver'
    when p_assessor = s.submitter_id or exists (select 1 from submission_declarations d where d.submission_id = s.id and d.human_id = p_assessor) then 'team:assessor_not_allowed' end
    from submissions s where s.id = p_submission
$$;
revoke all on function assessment_person_refusal(uuid, uuid, timestamptz, text) from public, anon, authenticated, service_role;
select v0277_patch('acceptance_blockers_unscoped(uuid)', 'if v_undecided and v_assessor is distinct from approver_at(s.project_id, v_at) then', 'if v_undecided and assessment_person_refusal(s.id, v_assessor, v_at, v_case) is not null then   -- 0277');
select v0277_patch('acceptance_blockers_unscoped(uuid)', 'if v_undecided and (v_assessor is distinct from evidence_reviewer_at(s.project_id, v_at) or is_current_approver(s.project_id, v_assessor)) then', 'if v_undecided and assessment_person_refusal(s.id, v_assessor, v_at, v_case) is not null then');
select v0277_patch('acceptance_blockers_unscoped(uuid)', 'elsif v_undecided and is_current_approver(s.project_id, v_assessor) then', $a$elsif v_undecided and assessment_person_refusal(s.id, v_assessor, v_at, v_case) = 'sdd:assessed_by_approver' then$a$);
select v0277_patch('acceptance_blockers_unscoped(uuid)', 'elsif v_undecided and (v_assessor = s.submitter_id or exists (select 1 from submission_declarations d where d.submission_id = s.id and d.human_id = v_assessor)) then', 'elsif v_undecided and assessment_person_refusal(s.id, v_assessor, v_at, v_case) is not null then');

-- The proof that counts, read as if the delivery has no decision. Three functions get p_undecided; their other callers see no change.
do $$
declare d_counted text := pg_get_functiondef('counted_proof(uuid, uuid)'::regprocedure); d_ok text := pg_get_functiondef('generation_proof_assessor_ok(uuid, uuid)'::regprocedure);
        d_person text := pg_get_functiondef('proof_person_refusal(uuid, uuid, uuid)'::regprocedure); x text[]; v text;
begin
  foreach x slice 1 in array array[
    ['counted', 'p_submission uuid)', 'p_submission uuid, p_undecided boolean DEFAULT false)'],
    ['counted', 'where d.submission_id = s.id and d.gate = 2 order by d.decided_at desc limit 1;', 'where d.submission_id = s.id and d.gate = 2 and not p_undecided order by d.decided_at desc limit 1;   -- 0277'],
    ['counted', 'and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)', 'and (p_undecided or not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2))'],
    ['counted', 'generation_proof_assessor_ok(x.id, p_submission)', 'generation_proof_assessor_ok(x.id, p_submission, p_undecided)'],
    ['ok', 'p_submission uuid)', 'p_submission uuid, p_undecided boolean DEFAULT false)'],
    ['ok', 'counted_proof(v_run, p_submission)', 'counted_proof(v_run, p_submission, p_undecided)'],
    ['ok', 'proof_person_refusal(p.run_manifest_id, s.id, p.assessed_by)', 'proof_person_refusal(p.run_manifest_id, s.id, p.assessed_by, p_undecided)'],
    ['person', 'p_person uuid)', 'p_person uuid, p_undecided boolean DEFAULT false)'],
    ['person', 'when not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)', 'when (p_undecided or not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2))']] loop
    v := case x[1] when 'counted' then d_counted when 'ok' then d_ok else d_person end;
    if (length(v) - length(replace(v, x[2], ''))) / length(x[2]) <> 1 then raise exception '0277: the anchor "%" is not found exactly one time in %', x[2], x[1]; end if;
    v := replace(v, x[2], x[3]);
    if x[1] = 'counted' then d_counted := v; elsif x[1] = 'ok' then d_ok := v; else d_person := v; end if;
  end loop;
  drop function counted_proof(uuid, uuid); drop function generation_proof_assessor_ok(uuid, uuid); drop function proof_person_refusal(uuid, uuid, uuid);
  execute d_person; execute d_counted; execute d_ok;
end $$;
revoke all on function counted_proof(uuid, uuid, boolean), generation_proof_assessor_ok(uuid, uuid, boolean), proof_person_refusal(uuid, uuid, uuid, boolean) from public, anon, authenticated, service_role;
grant execute on function counted_proof(uuid, uuid, boolean), generation_proof_assessor_ok(uuid, uuid, boolean) to service_role;

-- The newest proof of this run that counts for this delivery; no row when none counts.
create function generation_proof_newest(p_run uuid, p_submission uuid, p_undecided boolean) returns setof proofs
language sql stable security definer set search_path = public as $$
  select x.* from proofs x where x.run_manifest_id = p_run and generation_proof_assessor_ok(x.id, p_submission, p_undecided) order by x.seq desc limit 1
$$;
revoke all on function generation_proof_newest(uuid, uuid, boolean) from public, anon, authenticated, service_role;
-- If the outputs of a run hold this unit.
create function run_produces_unit(p_output_hashes jsonb, p_unit text) returns boolean
language sql immutable set search_path = public as $$ select exists (select 1 from jsonb_object_keys(p_output_hashes) o where units_overlap(o, p_unit)) $$;
revoke all on function run_produces_unit(jsonb, text) from public, anon, authenticated, service_role;
select v0277_patch('generated_scope_proof(uuid, text[], uuid, uuid)', 'select * into p from proofs x where x.run_manifest_id = r.id and generation_proof_assessor_ok(x.id, p_submission) order by x.seq desc limit 1;', 'select * into p from generation_proof_newest(r.id, p_submission, false);   -- 0277');
select v0277_patch('generated_scope_proof(uuid, text[], uuid, uuid)', 'if not exists (select 1 from jsonb_object_keys(r.output_hashes) o where units_overlap(o, u)) then', 'if not run_produces_unit(r.output_hashes, u) then');

-- The codes of a review that is not there, for this person and this case of the team. gate_review_codes gives them when its condition is not met.
create function gate_review_missing_codes(p_kind text, p_subject uuid, p_approver uuid, p_case jsonb) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare v_other uuid; v_project uuid; v_out text[] := '{}';
begin
  if p_case->>'case' = 'one' then v_out := v_out || 'team:independent_review_missing'::text; end if;
  if p_case->>'case' = 'two' then
    v_project := case p_kind when 'revision' then (select r.project_id from package_revisions r where r.id = p_subject) else (select x.project_id from submissions x where x.id = p_subject) end;
    select x::uuid into v_other from jsonb_array_elements_text(p_case->'counted') x where x::uuid <> p_approver limit 1;
    if v_other is not null and not is_current_member(v_project, v_other) then v_out := v_out || 'team:other_person_not_member'::text; end if;
  end if;
  return v_out || 'C-11'::text;
end $$;
revoke all on function gate_review_missing_codes(text, uuid, uuid, jsonb) from public, anon, authenticated, service_role;
create or replace function gate_review_codes(p_kind text, p_subject uuid, p_approver uuid, p_case jsonb) returns text[]
language plpgsql stable security definer set search_path = public as $$
begin
  if review_condition_met(p_kind, p_subject, p_approver, p_case->>'case') then return '{}'; end if;
  return gate_review_missing_codes(p_kind, p_subject, p_approver, p_case);
end $$;

-- If C-11 asks for no review because of this person: the person is not declared on the delivery, or another person reviewed the exact version. For the current
-- approver this is review_condition_met with two or more persons, which reads the current approver only. Another person can become the approver later.
create function delivery_part_reviewed(p_submission uuid, p_person uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from submission_declarations d where d.submission_id = p_submission and d.human_id = p_person)
      or exists (select 1 from submissions s join submission_reviews r on r.submission_id = s.id and r.subject_sha256 = s.content_sha256
                   join users u on u.id = r.reviewer_id and u.kind = 'person' where s.id = p_submission and r.reviewer_id <> p_person)
$$;
revoke all on function delivery_part_reviewed(uuid, uuid) from public, anon, authenticated, service_role;

-- The conditions of a delivery that do not depend on a person. Each cause that is a record has a mark of its own, "<code>#<cause>:<row>", so one cause does not
-- hide that another one goes (0275). The causes of each code:
--   sdd:revision_superseded: the one current approved revision; sdd:attribution_missing: no contributor (an absence);
--   sdd:version_superseded: each later version; sdd:runs_out_of_scope: each task of each run that the approver must acknowledge;
--   C-12: the two states above of the revision and of the contributor; for each criterion, no passing evidence, no assessment that says satisfied, and an
--     assessor who does not count; each open blocking finding, with its text; each attachment that is not bound; each task of a counted run outside the
--     revision; and while the project has a generated unit: each such unit, what is wrong with each named run or its contract, the missing proof of that
--     run, and each unit that the run did not make.
create function gate2_delivery_codes(p_submission uuid) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare x submissions; c text; r record; v_case text; v_verdict text; v_by uuid; v_at timestamptz; v_out text[]; v_block text[] := '{}'; v_counted uuid[];
        v_units text[]; v_wrong boolean; v_lacks boolean; v_seen boolean;   -- v_seen: the proof as generated_scope_proof reads it
        v_decided boolean := exists (select 1 from decisions d where d.submission_id = p_submission and d.gate = 2);
        c_no_run constant uuid := '00000000-0000-0000-0000-000000000000';   -- no cited run, and also not the run that a decision cites
begin
  select * into x from submissions where id = p_submission;
  if not found then return '{}'; end if;
  v_case := team_case(x.package_id)->>'case';
  v_out := gate_superseded_codes(2, x.id);
  if 'sdd:revision_superseded' = any(v_out) then v_block := v_block || 'C-12#superseded'::text; end if;
  if 'sdd:version_superseded' = any(v_out) then
    v_out := v_out || array(select 'sdd:version_superseded#version:' || y.id from submissions y where y.delivery_id = x.delivery_id and y.version > x.version);
  end if;
  if not exists (select 1 from submission_declarations d where d.submission_id = x.id and d.role = 'contributor') then
    v_out := v_out || 'sdd:attribution_missing'::text; v_block := v_block || 'C-12#attribution'::text;
  end if;

  foreach c in array revision_criteria(x.revision_id) loop
    if not exists (select 1 from evidence_items e where e.submission_id = x.id and e.criterion_id = c and e.result = 'pass') then v_block := v_block || ('C-12#evidence:' || c); end if;
    select t.verdict, t.assessor_id, t.created_at into v_verdict, v_by, v_at from assessments t where t.submission_id = x.id and t.criterion_id = c order by t.version desc limit 1;
    if v_verdict is distinct from 'satisfied' then v_block := v_block || ('C-12#verdict:' || c); end if;
    if v_verdict is not null and assessment_person_refusal(x.id, v_by, v_at, v_case) is not null then v_block := v_block || ('C-12#assessor:' || c); end if;
  end loop;
  v_block := v_block || array(select format('C-12#finding:%s:%s', f.id, md5(f.text)) from findings f where f.submission_id = x.id and f.severity = 'blocking' and finding_status(f.id) = 'open')
    || array(select 'C-12#attachment:' || e.id from evidence_items e where e.submission_id = x.id and e.object_sha256 is not null
               and not exists (select 1 from object_bindings b where b.sha256 = e.object_sha256 and b.project_id = x.project_id and b.tombstoned_at is null));

  -- a cause that a later part adds to acceptance_blockers_unscoped and not here. This mark shows it only while no other cause of C-12 above is there
  if v_block = '{}' and acceptance_blockers_unscoped(x.id) <> '[]'::jsonb then v_block := array['C-12#other']; end if;

  v_counted := counted_scope_runs(x.id, c_no_run);
  v_block := v_block || array(select format('C-12#scope:%s:%s', n, md5(t)) from unnest(v_counted) n cross join lateral jsonb_array_elements_text(run_out_of_scope_tasks(n, x.revision_id)) t);
  v_out := v_out || array(select format('sdd:runs_out_of_scope#run:%s:%s', n, md5(t)) from unnest(runs_to_acknowledge(x.id, c_no_run, v_counted)) n cross join lateral jsonb_array_elements_text(run_out_of_scope_tasks(n, x.revision_id)) t);

  -- the gate asks one cited run for each changed file. The files are not known here, so each generated unit counts as changed, and one good run takes no mark of
  -- another run or of a unit away
  v_units := array(select u from generated_scope_units(x.project_id) u);
  if cardinality(v_units) > 0 then
    v_block := v_block || array(select 'C-12#unit:' || u from unnest(v_units) u);
    for r in select m.id, m.project_id, m.contract_id, m.output_hashes from submission_runs n join run_manifests m on m.id = n.run_manifest_id where n.submission_id = x.id loop
      v_lacks := not exists (select 1 from generation_proof_newest(r.id, x.id, true) p where p.verdict = 'pass');
      v_seen := case when v_decided then exists (select 1 from generation_proof_newest(r.id, x.id, false) p where p.verdict = 'pass') else not v_lacks end;
      -- generated_scope_proof stops at a run of another project and at a contract that is not frozen; else it names the proof in one text of its own
      v_wrong := r.project_id <> x.project_id or coalesce(proof_contract_refusal(r.contract_id, x.id) = 'not_frozen', false)
        or jsonb_array_length(generated_scope_proof(x.id, '{}', r.contract_id, r.id)->'blockers') > case when v_seen then 0 else 1 end;
      v_block := v_block || case when v_wrong then array['C-12#run:' || r.id] else '{}' end || case when v_lacks then array['C-12#proof:' || r.id] else '{}' end
        || array(select format('C-12#output:%s:%s', r.id, u) from unnest(v_units) u where not run_produces_unit(r.output_hashes, u));
    end loop;
  end if;
  return v_out || v_block;
end $$;
revoke all on function gate2_delivery_codes(uuid) from public, anon, authenticated, service_role;

-- The conditions of these pairs of a delivery and a person, as god_gate_codes gives them for a revision. The causes of C-11 for a person:
--   as the approver, the plain C-11: no valid independent review while one person is counted, else no review of another person for the own part. The independent
--     reviews are read directly, because independent_review_ok gives the review of the decision for a decided delivery;
--   as a GOD holder (C-11#holder): each declaration, the submission, and each request for the acceptance (holder_review_condition_met). A declared person whose own
--     part has no review has these marks too, so the plain C-11 needs no mark for a declaration.
create function god_gate2_codes(p_pairs jsonb, p_rights boolean) returns table (delivery uuid, person uuid, approver boolean, codes text[])
language sql stable security definer set search_path = public as $$
  with pairs as materialized (select b.delivery, b.person, b.approver, x.package_id, x.project_id, x.submitter_id, x.content_sha256 as sha from jsonb_to_recordset(p_pairs) as b(delivery uuid, person uuid, approver boolean) join submissions x on x.id = b.delivery),
       cases as materialized (select k.package_id, team_case(k.package_id) as c from (select distinct p.package_id from pairs p) k),   -- one read for each package
       same as materialized (select k.delivery, gate2_delivery_codes(k.delivery) as c from (select distinct p.delivery from pairs p) k)
  select p.delivery, p.person, p.approver, s.c || case when p_rights then gate_right_codes(p.project_id, p.person) else '{}' end || o.own
         || case when holder_review_condition_met('delivery', p.delivery, p.person) then '{}'::text[] else array(
              select 'C-11#holder:contribution:' || d.id from submission_declarations d where d.submission_id = p.delivery and d.human_id = p.person
              union all select 'C-11#holder:submitted' where p.submitter_id = p.person
              union all select 'C-11#holder:request:' || q.id from approval_requests q where q.kind in ('gate2', 'acceptance') and q.subject->>'submission' = p.delivery::text and q.raised_by = p.person) end
    from pairs p join cases k using (package_id) join same s using (delivery)
         cross join lateral (select case when not p.approver then '{}'::text[] when case when k.c->>'case' = 'one' then exists (select 1 from independent_reviews_valid('delivery', p.delivery, p.sha))
                                                   else delivery_part_reviewed(p.delivery, p.person) end then '{}' else gate_review_missing_codes('delivery', p.delivery, p.person, k.c) end as own) o
$$;
revoke all on function god_gate2_codes(jsonb, boolean) from public, anon, authenticated, service_role;

-- The deliveries whose conditions a record of this kind can change. A decision is no condition (see the header).
create function god_gate2_scope(p_kind text, p_row jsonb) returns setof uuid
language plpgsql stable security definer set search_path = public as $$
declare v_id uuid; v_run uuid; v_contract uuid;
begin
  if p_kind = any(array['decisions', 'reviews', 'review_finding_resolutions']) then return; end if;
  -- the records that Gate 1 reads too: the revisions, the members and the persons of a package count for each delivery of the package
  return query select s.id from submissions s where s.package_id in (select r.package_id from package_revisions r where r.id in (select god_gate_scope(p_kind, p_row)));
  v_id := case p_kind
    when 'finding_resolutions' then (select f.submission_id from findings f where f.id = try_uuid(p_row->>'finding_id'))
    when 'independent_reviews' then case when p_row->>'subject_kind' = 'delivery' then try_uuid(p_row->>'subject_id') end
    when 'approval_requests' then try_uuid(p_row->'subject'->>'submission')
    else case when p_kind = any(array['assessments', 'submission_reviews', 'findings', 'submission_runs', 'evidence_items']) then try_uuid(p_row->>'submission_id') end end;
  if v_id is not null then return query select s.id from submissions s where s.id = v_id;
  elsif p_kind = 'submissions' then return query select s.id from submissions s where s.delivery_id = try_uuid(p_row->>'delivery_id');
  elsif p_kind = any(array['coverage_units', 'evidence_reviewer_designations']) then return query select s.id from submissions s where s.project_id = try_uuid(p_row->>'project_id');
  elsif p_kind = any(array['run_manifests', 'proofs', 'generation_contracts']) then
    -- generated_scope_units reads the time of the proof that a unit of the inventory names, for each delivery of the project
    if p_kind = 'proofs' then return query select s.id from submissions s where s.project_id in (select c.project_id from coverage_units c where c.last_proof_id = try_uuid(p_row->>'id')); end if;
    v_run := case p_kind when 'run_manifests' then try_uuid(p_row->>'id') when 'proofs' then try_uuid(p_row->>'run_manifest_id') end;
    if p_kind = 'generation_contracts' then v_contract := try_uuid(p_row->>'id'); end if;
    return query select s.id from submissions s
      where exists (select 1 from submission_runs n join run_manifests m on m.id = n.run_manifest_id where n.submission_id = s.id and (m.id = v_run or m.contract_id = v_contract))
         or v_run = any(s.scope_runs) or v_run = any(s.matching_runs)
         or (p_kind = 'run_manifests' and (s.scope_runs is null or s.matching_runs is null) and s.project_id = try_uuid(p_row->>'project_id') and same_commit(p_row->>'output_commit', s.output_ref));
  elsif p_kind = 'users' then
    return query select s.id from submissions s
      where exists (select 1 from submission_reviews v where v.submission_id = s.id and v.reviewer_id = try_uuid(p_row->>'id'))
         or exists (select 1 from independent_reviews i where i.subject_kind = 'delivery' and i.subject_id = s.id and independent_review_names(i.identity, try_uuid(p_row->>'id')));
  end if;
end $$;
revoke all on function god_gate2_scope(text, jsonb) from public, anon, authenticated, service_role;

-- If the act moves a delivery to another project. Then the codes of the right to decide there are compared too (god_act_moves).
create function god_act_moves_delivery(a god_acts) returns boolean
language sql immutable set search_path = public as $$ select coalesce(a.operation = 'god_change' and a.subject_kind = 'submissions' and a.args->'p_fields' ? 'project_id', false) $$;
revoke all on function god_act_moves_delivery(god_acts) from public, anon, authenticated, service_role;

-- If the delete of a project can take a record that belongs to a record of another project, or leave one there. Only an earlier act that moved a record makes such a
-- state. The list of all rows that go with a project takes long (measured: 3,615 rows, 40 s), so the rules of the two gates ask this first and make the list only for a yes.
-- The question has no list of tables: it reads each foreign key between two records that have a project, so a table of a later part is in it too. Four links have
-- no foreign key and are named here: the subject of a request, of an independent review and of an override, and the proof that a unit of the inventory names.
create function project_delete_reaches(p_project uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare fk record; v_yes boolean;
begin
  if p_project is null then return false; end if;
  for fk in select cl.relname::text as child, a.attname::text as col, rc.relname::text as parent, ra.attname::text as refcol
              from pg_constraint c join pg_class cl on cl.oid = c.conrelid join pg_class rc on rc.oid = c.confrelid
              join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1] join pg_attribute ra on ra.attrelid = c.confrelid and ra.attnum = c.confkey[1]
             where c.contype = 'f' and cardinality(c.conkey) = 1 and cl.relnamespace = 'public'::regnamespace and rc.relnamespace = 'public'::regnamespace
               and (select count(*) from pg_attribute x where x.attrelid = c.conrelid and x.attname = 'project_id' and not x.attisdropped) = 1
               and (select count(*) from pg_attribute x where x.attrelid = c.confrelid and x.attname = 'project_id' and not x.attisdropped) = 1
             order by 1, 2 loop
    execute format('select exists (select 1 from public.%I c join public.%I p on c.%I = p.%I where c.project_id is distinct from p.project_id and (c.project_id = $1 or p.project_id = $1))',
                   fk.child, fk.parent, fk.col, fk.refcol) into v_yes using p_project;
    if v_yes then return true; end if;
  end loop;
  return exists (
    select 1 from (
      -- one row for each record that a subject names: one request can name a revision and a delivery
      select q.project_id as own, s.project_id as other from approval_requests q join submissions s on s.id = try_uuid(q.subject->>'submission')
      union all select q.project_id, r.project_id from approval_requests q join package_revisions r on r.id = try_uuid(q.subject->>'revision')
      union all select i.project_id, s.project_id from independent_reviews i join submissions s on i.subject_kind = 'delivery' and s.id = i.subject_id
      union all select i.project_id, r.project_id from independent_reviews i join package_revisions r on i.subject_kind = 'revision' and r.id = i.subject_id
      union all select o.project_id, s.project_id from overrides o join submissions s on o.subject_kind = 'delivery' and s.id = o.subject_id
      union all select o.project_id, r.project_id from overrides o join package_revisions r on o.subject_kind = 'revision' and r.id = o.subject_id
      union all select u.project_id, f.project_id from coverage_units u join proofs f on f.id = u.last_proof_id) l
    where l.own is distinct from l.other and p_project in (l.own, l.other));
end $$;
revoke all on function project_delete_reaches(uuid) from public, anon, authenticated, service_role;

-- The conditions of each delivery that this act can change, for the persons that god_gate_conditions names for a revision: the approver of the project,
-- each person who has a part, and the holder of an act that moves the delivery. A delivery with no condition is not in the answer.
-- Measured limit (PGlite, one busy computer): one unit of the inventory, 200 deliveries with a named run each and no proof: the proposal takes 4.5 s, one view 2.3 s,
-- the approval 7 s. The time grows with the number of deliveries times their named runs. An act on a record of one delivery reads its package only.
create function god_gate2_conditions(a god_acts) returns table (delivery uuid, person uuid, approver boolean, codes text[])
language plpgsql stable security definer set search_path = public as $$
declare v_row jsonb; v_gone jsonb; v_ids uuid[];
begin
  if not coalesce(a.operation = any(array['god_change', 'god_delete']), false) or a.subject_kind = 'job_route' then return; end if;
  if a.operation = 'god_change' and (a.args->'p_fields') - (case a.subject_kind when 'packages' then array['title', 'created_by'] when 'users' then array['admitted_by', 'created_at'] else '{}' end) = '{}'::jsonb then return; end if;
  if a.operation = 'god_delete' and a.subject_kind = 'projects' and not project_delete_reaches(try_uuid(a.subject_id)) then return; end if;
  v_row := god_subject_row(a.subject_kind, a.subject_id);
  if v_row is null then return; end if;
  v_ids := array(select god_gate2_scope(a.subject_kind, v_row));
  if a.operation = 'god_change' then v_ids := v_ids || array(select god_gate2_scope(a.subject_kind, v_row || coalesce(a.args->'p_fields', '{}'::jsonb)));
  else
    -- a package or a project takes its deliveries along, and they need no comparison. It also takes runs that a delivery outside it names or matches, and that delivery stays
    v_gone := god_dependents(a.subject_kind, a.subject_id);
    v_ids := v_ids || array(select distinct g from jsonb_array_elements(v_gone) x
                              cross join lateral god_gate2_scope(x->>'kind', god_subject_row(x->>'kind', x->>'key')) g where god_kind_named(x->>'kind'));
    v_ids := array(select u from unnest(v_ids) u where u::text <> a.subject_id and not exists (select 1 from jsonb_array_elements(v_gone) x where x->>'kind' = 'submissions' and x->>'key' = u::text));
  end if;
  return query
    select g.* from god_gate2_codes((
      select jsonb_agg(jsonb_build_object('delivery', s.id, 'person', w.p, 'approver',
               exists (select 1 from approver_assignments z where z.project_id = s.project_id and z.effective_to is null and z.user_id = w.p)
               or exists (select 1 from submission_declarations d where d.submission_id = s.id and d.human_id = w.p)
               or not exists (select 1 from approver_assignments z where z.project_id = s.project_id and z.effective_to is null)))
        from submissions s cross join lateral (
          select a.holder as p where god_act_moves_delivery(a) union select z.user_id from approver_assignments z where z.project_id = s.project_id and z.effective_to is null
          union select s.submitter_id union select d.human_id from submission_declarations d where d.submission_id = s.id
          union select q.raised_by from approval_requests q where q.kind in ('gate2', 'acceptance') and q.subject->>'submission' = s.id::text) w
       where s.id = any(v_ids) and w.p is not null), god_act_moves_delivery(a)) g
     where cardinality(g.codes) > 0;
end $$;
revoke all on function god_gate2_conditions(god_acts) from public, anon, authenticated, service_role;

-- Gate 1 in the same way: the delete of a package or of a project is compared too.
select v0277_patch('god_gate_conditions(god_acts)', $a$  -- with a package or a project, each of its revisions goes too, so no condition stays
  if not coalesce(a.operation = 'god_change' or (a.operation = 'god_delete' and a.subject_kind <> all(array['packages', 'projects'])), false) or a.subject_kind = 'job_route' then return; end if;$a$,
  $a$  if not coalesce(a.operation = any(array['god_change', 'god_delete']), false) or a.subject_kind = 'job_route' then return; end if;
  if a.operation = 'god_delete' and a.subject_kind = 'projects' and not project_delete_reaches(try_uuid(a.subject_id)) then return; end if;   -- 0277$a$);
select v0277_patch('god_gate_conditions(god_acts)', 'declare v_row jsonb; v_ids uuid[]', 'declare v_row jsonb; v_gone jsonb; v_ids uuid[]');
select v0277_patch('god_gate_conditions(god_acts)', $a$    v_ids := v_ids || array(select distinct g from jsonb_array_elements(god_dependents(a.subject_kind, a.subject_id)) x
                              cross join lateral god_gate_scope(x->>'kind', god_subject_row(x->>'kind', x->>'key')) g where god_kind_named(x->>'kind'));$a$,
  $a$    v_gone := god_dependents(a.subject_kind, a.subject_id);
    v_ids := v_ids || array(select distinct g from jsonb_array_elements(v_gone) x
                              cross join lateral god_gate_scope(x->>'kind', god_subject_row(x->>'kind', x->>'key')) g where god_kind_named(x->>'kind'));
    -- 0277: a package or a project takes its revisions along, and they need no comparison. A revision that stays can lose a record that an earlier act moved
    if a.subject_kind = any(array['packages', 'projects']) then
      v_ids := array(select u from unnest(v_ids) u where not exists (select 1 from jsonb_array_elements(v_gone) x where x->>'kind' = 'package_revisions' and x->>'key' = u::text));
    end if;$a$);

-- The conditions of both gates that this act can change; null when there is none. A row has a revision or a delivery.
create function god_act_conditions(a god_acts) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_agg(x.c) from (select to_jsonb(r) as c from god_gate_conditions(a) r union all select to_jsonb(d) from god_gate2_conditions(a) d) x
$$;
revoke all on function god_act_conditions(god_acts) from public, anon, authenticated, service_role;
comment on column god_acts.gate_conditions is 'The conditions of Gate 1 and Gate 2 that a waiting direct act can change, at its proposal: revision or delivery, person, codes (0275, 0277).';

-- The operation of an act, and the comparison (0275). A revision or a delivery that the act deletes has no conditions after it. The two codes that 0275 does
-- not ask for apply to both gates: the codes of the team case while C-11 stays, and C-10 when the act completes the content.
create or replace function god_run_guarded(a god_acts, p_before jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_result jsonb; v_open jsonb; v_lost text[]; v_id uuid; v_fills boolean := false;
begin
  if a.operation = 'god_change' and a.subject_kind = any(array['package_revisions', 'submissions']) then
    v_id := try_uuid(a.args->'p_fields'->>'id');   -- the act can give the record a new id
    v_fills := a.subject_kind = 'package_revisions' and a.args->'p_fields' ? 'content' and exists (select 1 from package_revisions r where r.id::text = a.subject_id and unresolved_blocking_findings(r.id, r.content_sha256) = 0);
  end if;
  v_result := god_run_operation(a);
  if p_before is not null then
    -- only the pairs with a code that the act does not name are read again
    v_open := (select jsonb_agg(jsonb_build_object('was', coalesce(b.revision, b.delivery), 'revision', case when b.revision::text = a.subject_id then coalesce(v_id, b.revision) else b.revision end,
                                                   'delivery', case when b.delivery::text = a.subject_id then coalesce(v_id, b.delivery) else b.delivery end, 'person', b.person, 'approver', b.approver, 'codes', o.codes))
                 from jsonb_to_recordset(p_before) as b(revision uuid, delivery uuid, person uuid, approver boolean, codes text[])
                 cross join lateral (select array(select c from unnest(b.codes) c where split_part(c, '#', 1) <> all(a.rule_codes)) as codes) o where cardinality(o.codes) > 0);
    v_lost := array(select distinct split_part(c, '#', 1) from (
                      select o.codes, n.codes as after, v_fills and o.was::text = a.subject_id and r.content_sha256 = canonical_sha256(r.content) as filled from jsonb_to_recordset(v_open) as o(was uuid, revision uuid, person uuid, codes text[])
                        join god_gate_codes((select jsonb_agg(e) from jsonb_array_elements(v_open) e where e->>'revision' is not null), god_act_moves(a)) n on n.revision = o.revision and n.person = o.person
                        join package_revisions r on r.id = o.revision
                      union all
                      select o.codes, n.codes, false from jsonb_to_recordset(v_open) as o(delivery uuid, person uuid, codes text[])
                        join god_gate2_codes((select jsonb_agg(e) from jsonb_array_elements(v_open) e where e->>'delivery' is not null), god_act_moves_delivery(a)) n on n.delivery = o.delivery and n.person = o.person) k
                      cross join lateral unnest(k.codes) c
                     where not (c = any(k.after)) and not (c = 'C-10#content' and k.filled)
                       and not (c = any(array['team:independent_review_missing', 'team:other_person_not_member']) and 'C-11' = any(k.after)) order by 1);
    if cardinality(v_lost) > 0 then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: this change sets aside rules that the act does not name; name each of their codes too. Detail: %', array_to_string(v_lost, ', ') using errcode = 'P0001';
    end if;
  end if;
  return v_result;
end $$;
select v0277_patch('god_apply_act(uuid, uuid, bigint)', '(select jsonb_agg(to_jsonb(x)) from god_gate_conditions(a) x)', 'god_act_conditions(a)');
select v0277_patch('propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid, text)', $a$(select jsonb_agg(to_jsonb(x)) from god_gate_conditions(jsonb_populate_record(null::god_acts, jsonb_build_object(
              'holder', p_actor, 'operation', p_operation, 'args', v_args, 'subject_kind', p_subject_kind, 'subject_id', p_subject_id))) x) end)$a$,
  $a$god_act_conditions(jsonb_populate_record(null::god_acts, jsonb_build_object(
              'holder', p_actor, 'operation', p_operation, 'args', v_args, 'subject_kind', p_subject_kind, 'subject_id', p_subject_id))) end)$a$);

-- A waiting act (0275): a condition of either gate that is new since the proposal, of a revision or a delivery that was there at the proposal.
create or replace function god_act_new_condition(a god_acts) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from jsonb_to_recordset(god_act_conditions(a)) as n(revision uuid, delivery uuid, person uuid, codes text[]) cross join lateral unnest(n.codes) c
                  where split_part(c, '#', 1) <> all(a.rule_codes)
                    and coalesce((select r.created_at from package_revisions r where r.id = n.revision), (select s.created_at from submissions s where s.id = n.delivery)) <= a.created_at
                    and not exists (select 1 from jsonb_to_recordset(coalesce(a.gate_conditions, '[]'::jsonb)) as o(revision uuid, delivery uuid, person uuid, codes text[])
                                     where coalesce(o.revision, o.delivery) = coalesce(n.revision, n.delivery) and o.person = n.person
                                       and exists (select 1 from unnest(o.codes) p where regexp_replace(p, '(#[a-z]+):.*$', '\1') = regexp_replace(c, '(#[a-z]+):.*$', '\1'))))
$$;

-- A release item that gets another delivery, or goes to another release (C-15): the refusal of record_release.
select v0277_patch('god_act_unnamed_codes(text, text, text, jsonb, uuid, text[])', $a$  if not coalesce(p_operation = any(array['god_change', 'god_delete']), false)$a$,
  $a$  if p_operation = 'god_change' and p_kind = 'release_items' and v_fields ?| array['submission_id', 'project_id', 'release_id'] then   -- 0277
    v_row := god_subject_row(p_kind, p_id) || v_fields;
    return case when v_row is null or 'sdd:not_accepted' = any(p_codes) or exists (select 1 from accepted_submissions(try_uuid(v_row->>'project_id')) x where x.submission_id = try_uuid(v_row->>'submission_id'))
      then '{}'::text[] else array['sdd:not_accepted'] end;
  end if;
  -- the gate asks a run for each changed file, and a mark cannot show a file that is not there. So a file that a named run gets, and a run that a delivery gets,
  -- set C-12 aside while the project of the delivery has a generated unit
  if p_operation = 'god_change' and (p_kind = 'run_manifests' and v_fields ? 'output_hashes' or p_kind = 'submission_runs' and v_fields ?| array['submission_id', 'run_manifest_id']) then
    v_row := god_subject_row(p_kind, p_id);
    if v_row is null or 'C-12' = any(p_codes)
       or (case when p_kind = 'submission_runs' then v_row || v_fields = v_row
               when jsonb_typeof(v_fields->'output_hashes') = 'object' then not exists (select 1 from jsonb_object_keys(v_fields->'output_hashes') o where not coalesce(v_row->'output_hashes', '{}'::jsonb) ? o)
               else true end) then return '{}'; end if;   -- a value that is not of its type: the change itself fails
    return array(select 'C-12'::text where exists (
      select 1 from submissions s where s.id in (select n.submission_id from submission_runs n where p_kind = 'run_manifests' and n.run_manifest_id = try_uuid(p_id) union all select try_uuid((v_row || v_fields)->>'submission_id') where p_kind = 'submission_runs')
         and exists (select 1 from generated_scope_units(s.project_id))));
  end if;
  if not coalesce(p_operation = any(array['god_change', 'god_delete']), false)$a$);

-- The deliveries that name one of these runs, or whose acceptance cites one of these runs, contracts and proofs. deliveries_held() then takes those with an
-- acceptance or an override.
create function deliveries_citing(p_rows jsonb) returns uuid[]
language sql stable security definer set search_path = public as $$
  with g as materialized (select x->>'kind' as k, x->>'key' as key from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) x where x->>'kind' = any(array['run_manifests', 'generation_contracts', 'proofs']))
  select array_agg(distinct s.id) from (
    select n.submission_id as id from g join submission_runs n on g.k = 'run_manifests' and n.run_manifest_id = try_uuid(g.key)
    union all
    select d.submission_id from g join decisions d on d.gate = 2 and d.generated_scope->>(case g.k when 'run_manifests' then 'run_manifest_id' when 'proofs' then 'proof_id' else 'contract_id' end) = g.key) s
$$;
revoke all on function deliveries_citing(jsonb) from public, anon, authenticated, service_role;
select v0277_patch('god_change_one_step(text, text, text, jsonb, uuid)', 'v_held := deliveries_held(god_delivery_parts(v_gone), v_gone);', 'v_held := deliveries_held(god_delivery_parts(v_gone) || deliveries_citing(v_gone), v_gone);   -- 0277');
select v0277_patch('god_change_one_step(text, text, text, jsonb, uuid)', $a$coalesce(god_kind_named(p_kind) and p_kind <> all(array['projects', 'packages']), false)$a$,
  $a$coalesce(god_kind_named(p_kind) and (p_kind <> 'projects' or project_delete_reaches(try_uuid(p_id))), false)$a$);
select v0277_patch('god_change_one_step(text, text, text, jsonb, uuid)', $a$array['package_revisions', 'packages', 'decisions', 'submissions'] || c_parts)$a$, $a$array['package_revisions', 'packages', 'decisions', 'submissions', 'run_manifests', 'generation_contracts', 'proofs'] || c_parts)$a$);
select v0277_patch('god_change_one_step(text, text, text, jsonb, uuid)', $a$    if p_kind = 'packages' then
      po :=$a$,
  $a$    if p_kind = any(array['run_manifests', 'generation_contracts', 'proofs']) then   -- 0277: all but the request number and the notes
      v_new := case p_kind when 'run_manifests' then to_jsonb(jsonb_populate_record(jsonb_populate_record(null::run_manifests, v_row), v_fields))
                           when 'proofs' then to_jsonb(jsonb_populate_record(jsonb_populate_record(null::proofs, v_row), v_fields))
                           else to_jsonb(jsonb_populate_record(jsonb_populate_record(null::generation_contracts, v_row), v_fields)) end;
      if v_new - array['request_id', 'notes'] is distinct from v_row - array['request_id', 'notes'] then
        v_held := deliveries_held(deliveries_citing(jsonb_build_array(jsonb_build_object('kind', p_kind, 'key', p_id))), null);
      end if;
      return c_held || god_deliveries_text(v_held, p_holder);   -- null when no delivery is held
    end if;
    if p_kind = 'packages' then
      po :=$a$);

-- The locks of gate2_accept, before the row: the project and the package of each delivery whose conditions the record can change. A unit of the inventory and
-- a designation belong to a project, so the project is locked, and the inventory for a unit and for a proof that a unit names. A delete takes the locks of the
-- runs, the contracts and the proofs that go with it.
select v0277_patch('god_act_delivery_lock(text, text, text, jsonb)', $a$array['decisions', 'submissions', 'submission_declarations', 'evidence_items', 'submission_runs']) then return; end if;$a$,
  $a$array['decisions', 'submissions', 'submission_declarations', 'evidence_items', 'submission_runs', 'release_items',
                                              'assessments', 'submission_reviews', 'findings', 'finding_resolutions', 'run_manifests', 'proofs', 'generation_contracts', 'coverage_units', 'evidence_reviewer_designations']) then return; end if;$a$);
select v0277_patch('god_act_delivery_lock(text, text, text, jsonb)', 'v_parts uuid[]; v_project uuid;', $a$v_parts uuid[]; v_project uuid; v_projects uuid[] := '{}'; v_gone jsonb := '[]'::jsonb;$a$);
select v0277_patch('god_act_delivery_lock(text, text, text, jsonb)', $a$then v_parts := god_delivery_parts(god_dependents(p_kind, p_id)); end if;$a$, $a$then
    v_gone := god_dependents(p_kind, p_id);
    v_parts := god_delivery_parts(v_gone) || (select array_agg(distinct g) from jsonb_array_elements(v_gone) x cross join lateral god_gate2_scope(x->>'kind', god_subject_row(x->>'kind', x->>'key')) g   -- 0277
                                                where x->>'kind' = any(array['run_manifests', 'proofs', 'generation_contracts']));
  end if;$a$);
select v0277_patch('god_act_delivery_lock(text, text, text, jsonb)', $a$  select array_agg(x.package_id) into v_packages from ($a$,
  $a$  -- 0277: the projects whose inventory the act changes. A unit also reads the time of the proof that it names, so a change or a delete of that proof counts
  if p_kind = any(array['coverage_units', 'evidence_reviewer_designations']) then v_projects := array[try_uuid(v_row->>'project_id'), try_uuid(p_args->'p_fields'->>'project_id')]; end if;
  v_projects := v_projects || array(select distinct c.project_id from coverage_units c where c.last_proof_id = case when p_kind = 'proofs' then try_uuid(p_id) end
                                       or c.last_proof_id in (select try_uuid(x->>'key') from jsonb_array_elements(v_gone) x where x->>'kind' = 'proofs'));
  select array_agg(x.package_id) into v_packages from ($a$);
select v0277_patch('god_act_delivery_lock(text, text, text, jsonb)', 'perform 1 from projects p where p.id in (select k.project_id from packages k where k.id = any(v_packages)) order by p.id for no key update;',
  'perform 1 from projects p where p.id = any(v_projects) or p.id in (select k.project_id from packages k where k.id = any(v_packages)) order by p.id for no key update;');
select v0277_patch('god_act_delivery_lock(text, text, text, jsonb)', $a$    union select r.package_id from package_revisions r where p_kind = 'decisions'$a$,
  $a$    union select s.package_id from submissions s where p_kind = any(array['assessments', 'submission_reviews', 'findings', 'finding_resolutions', 'run_manifests', 'proofs', 'generation_contracts'])   -- 0277
                                                    and s.id in (select god_gate2_scope(p_kind, v_row) union select god_gate2_scope(p_kind, v_row || coalesce(p_args->'p_fields', '{}'::jsonb)))
    union select r.package_id from package_revisions r where p_kind = 'decisions'$a$);
select v0277_patch('god_act_delivery_lock(text, text, text, jsonb)', $a$    for v_project in select distinct k.project_id from packages k where k.id = any(v_packages) order by 1 loop
      perform pg_advisory_xact_lock(hashtextextended('coverage:' || v_project, 0));
    end loop;
  end if;$a$, $a$    for v_project in select distinct k.project_id from packages k where k.id = any(v_packages) order by 1 loop
      perform pg_advisory_xact_lock(hashtextextended('coverage:' || v_project, 0));
    end loop;
  elsif p_kind <> 'evidence_reviewer_designations' then   -- 0277
    for v_project in select distinct u from unnest(v_projects) u where u is not null order by 1 loop
      perform pg_advisory_xact_lock(hashtextextended('coverage:' || v_project, 0));
    end loop;
  end if;$a$);

drop function v0277_patch(text, text, text);
