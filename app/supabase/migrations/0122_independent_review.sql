-- CyberOS SDD — schema v0, part 122: the independent review (T-TEAM01-02; spec v0.15 §23 REQ-TEAM-05, AC-81 and AC-TEAM-01's record
-- checks; ADR-013 point 5; plan §21 and §6 rows 81 and TEAM-01; DEC-248).
--
-- independent_reviews        one record per independent review of a one-person package's exact subject (a revision, or a delivery
--                            version) by an agent or a person who is not the approver: its identity, what it examined and the report,
--                            uploaded through the existing stage and bind and listed by its verified SHA-256. Immutable (forbid_change,
--                            forbid_truncate); row-level security on with no policy and no client privilege; written only by
--                            record_independent_review.
-- record_independent_review  the approver's record, with ADR-013 point 5's checks in its order: the maintenance guard and replay; not
--                            found for a non-member (and an unknown subject); the package lock in share mode, ordered with the gates;
--                            ERR_FORBIDDEN for anyone but the current approver; [team:not_one_person_case] unless team_case is one;
--                            [team:independent_review_subject] unless the digest is the subject's (the revision's content_sha256, the
--                            version's submissions.content_sha256); [team:independent_review_incomplete] for an empty field or a report
--                            upload that is not bound to the package's project (object_uploads status bound, with a live binding of its
--                            verified SHA-256 in that project, as bind_attachment leaves it); [team:independent_review_names_actor] when
--                            the identity contains the actor's email or account id ignoring case, or their display name as whole words
--                            ignoring case (independent_review_names).
-- independent_review_ok      the id of the newest record for that exact subject and digest that passes the checks, or null; read by
--                            the gates (T-TEAM01-03, T-TEAM01-04). A record passed every check when written; the two that can change
--                            later are read again: its report still bound to the project, and its identity not naming the project's
--                            current approver. service_role only.
-- independent_review_names   the one test of whether an identity names a user (internal).
-- revision_view, delivery_view  add `team_case` (the package's case) and `independent_reviews` (a revision's; each delivery version's),
--                            each record with its kind, identity, what was examined, the report's SHA-256, who recorded it and when.
--                            Only keys are added; every existing key is as in the snapshot.
--
-- The advisory lock `team:separation` is the gates' (ADR-013 point 1): a record does not read the setting to decide a verdict, and
-- the gate re-reads the case under its own locks, so this function takes only the package lock.

create table independent_reviews (
  id               uuid primary key default gen_random_uuid(),
  project_id       uuid not null references projects(id),
  package_id       uuid not null references packages(id),
  subject_kind     text not null check (subject_kind in ('revision', 'delivery')),
  subject_id       uuid not null,
  subject_sha256   text not null check (subject_sha256 ~ '^[0-9a-f]{64}$'),
  reviewer_kind    text not null check (reviewer_kind in ('agent', 'person')),
  identity         text not null check (char_length(identity) between 1 and 300 and identity ~ '[^[:space:]]'),
  examined         text not null check (char_length(examined) between 1 and 4000 and examined ~ '[^[:space:]]'),
  report_upload_id uuid not null references object_uploads(id),
  report_sha256    text not null check (report_sha256 ~ '^[0-9a-f]{64}$'),
  recorded_by      uuid not null references users(id),
  recorded_at      timestamptz not null default clock_timestamp(),
  request_id       uuid not null unique
);
create index independent_reviews_subject on independent_reviews (subject_kind, subject_id, subject_sha256, recorded_at desc);
alter table independent_reviews enable row level security;
revoke all on independent_reviews from public, anon, authenticated;
revoke insert, update, delete, truncate on independent_reviews from service_role;
create trigger independent_reviews_immutable before update or delete on independent_reviews for each row execute function forbid_change();
create trigger independent_reviews_no_truncate before truncate on independent_reviews for each statement execute function forbid_truncate();

-- Whether an identity names a user (ADR-013 point 5): it contains their email address or account id, ignoring case, or their display
-- name as whole words, ignoring case. Whole words: both sides reduced to their runs of letters and digits, lower-cased, joined by one
-- space and padded, so the display name's words must appear in the identity as consecutive whole words ("Ann" does not name
-- "Annabel's agent"); no pattern character of either is interpreted. Internal: no EXECUTE beyond the owner.
create or replace function independent_review_names(p_identity text, p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select position(lower(u.email) in lower(p_identity)) > 0
      or position(lower(u.id::text) in lower(p_identity)) > 0
      or (w.name <> '' and position(' ' || w.name || ' ' in ' ' || btrim(lower(regexp_replace(p_identity, '[^[:alnum:]]+', ' ', 'g'))) || ' ') > 0)
  from users u cross join lateral (select btrim(lower(regexp_replace(coalesce(u.display_name, ''), '[^[:alnum:]]+', ' ', 'g'))) as name) w
  where u.id = p_user;
$$;
revoke execute on function independent_review_names(text, uuid) from public, anon, authenticated;

create or replace function record_independent_review(p_kind text, p_subject uuid, p_subject_sha256 text, p_reviewer_kind text, p_identity text,
  p_examined text, p_upload uuid, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid; v_package uuid; v_sha text; u object_uploads; v_id uuid; v_at timestamptz;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'record_independent_review', p_actor); if v_resp is not null then return v_resp; end if;
  if p_kind = 'revision' then
    select project_id, package_id, content_sha256 into v_project, v_package, v_sha from package_revisions where id = p_subject;
  elsif p_kind = 'delivery' then
    select project_id, package_id, content_sha256 into v_project, v_package, v_sha from submissions where id = p_subject;
  end if;
  if v_project is null or not is_current_member(v_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  perform 1 from packages where id = v_package for share;   -- ordered with a gate deciding this package (ADR-013 point 5; F-089)
  if not is_current_approver(v_project, p_actor) then
    raise exception 'ERR_FORBIDDEN: only the project approver records an independent review' using errcode = 'P0001';
  end if;
  if team_case(v_package)->>'case' <> 'one' then
    raise exception 'ERR_UNPROCESSABLE: [team:not_one_person_case] This is only for a package whose case is one person.' using errcode = 'P0001';
  end if;
  if p_subject_sha256 is distinct from v_sha then
    raise exception 'ERR_UNPROCESSABLE: [team:independent_review_subject] The independent review does not name this subject''s current digest.' using errcode = 'P0001';
  end if;
  select * into u from object_uploads where id = p_upload and project_id = v_project and status = 'bound';
  if coalesce(p_reviewer_kind, '') not in ('agent', 'person') or coalesce(p_identity, '') !~ '[^[:space:]]' or coalesce(p_examined, '') !~ '[^[:space:]]'
     or u.id is null or not exists (select 1 from objects o join object_bindings b on b.sha256 = o.sha256
                                     where o.sha256 = u.sha256 and b.project_id = v_project and b.tombstoned_at is null) then
    raise exception 'ERR_UNPROCESSABLE: [team:independent_review_incomplete] Every field of an independent review must be filled, with its report uploaded and verified for this project.' using errcode = 'P0001';
  end if;
  if char_length(p_identity) > 300 then raise exception 'ERR_UNPROCESSABLE: the identity is at most 300 characters' using errcode = 'P0001'; end if;
  if char_length(p_examined) > 4000 then raise exception 'ERR_UNPROCESSABLE: what was examined is at most 4000 characters' using errcode = 'P0001'; end if;
  if independent_review_names(p_identity, p_actor) then
    raise exception 'ERR_UNPROCESSABLE: [team:independent_review_names_actor] The independent reviewer''s identity names you; an independent review is by someone else.' using errcode = 'P0001';
  end if;
  insert into independent_reviews (project_id, package_id, subject_kind, subject_id, subject_sha256, reviewer_kind, identity, examined, report_upload_id, report_sha256, recorded_by, request_id)
    values (v_project, v_package, p_kind, p_subject, v_sha, p_reviewer_kind, p_identity, p_examined, u.id, u.sha256, p_actor, p_request_id) returning id, recorded_at into v_id, v_at;
  return log_and_return(p_request_id, 'record_independent_review', p_actor,
    jsonb_build_object('status', 'recorded', 'independent_review_id', v_id, 'report_sha256', u.sha256, 'recorded_at', v_at));
end $$;
revoke execute on function record_independent_review(text, uuid, text, text, text, text, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function record_independent_review(text, uuid, text, text, text, text, uuid, uuid, uuid) to service_role;

create or replace function independent_review_ok(p_kind text, p_subject uuid, p_sha text) returns uuid
language sql stable security definer set search_path = public as $$
  select r.id from independent_reviews r where r.subject_kind = p_kind and r.subject_id = p_subject and r.subject_sha256 = p_sha
    -- the checks that can change after the record was written, read again: the report still bound to the project (a tombstone
    -- ends it) and the identity not naming the project's current approver (one appointed after the record)
    and exists (select 1 from object_bindings b where b.sha256 = r.report_sha256 and b.project_id = r.project_id and b.tombstoned_at is null)
    and not exists (select 1 from approver_assignments a where a.project_id = r.project_id and a.effective_to is null and independent_review_names(r.identity, a.user_id))
  order by r.recorded_at desc, r.id desc limit 1;
$$;
revoke execute on function independent_review_ok(text, uuid, text) from public, anon, authenticated;
grant execute on function independent_review_ok(text, uuid, text) to service_role;

-- revision_view and delivery_view: the snapshot's definitions with keys added only (0122).
CREATE OR REPLACE FUNCTION public.revision_view(p_revision uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_project uuid; v_package uuid; v_content jsonb;
begin
  select project_id, package_id, content into v_project, v_package, v_content from package_revisions where id = p_revision;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  return jsonb_build_object(
    'revision', (select jsonb_build_object('id', id, 'package_id', package_id, 'project_id', project_id, 'rev', rev, 'status', status, 'predecessor_id', predecessor_id, 'content_sha256', content_sha256, 'ready_at', ready_at, 'created_at', created_at, 'created_by', created_by, 'out_of_date', revision_out_of_date(id)) from package_revisions where id = p_revision),
    'content', v_content,
    'is_approver', is_current_approver(v_project, p_actor),
    'is_god', is_current_god(p_actor),
    'actor_contributed', exists (select 1 from contributions where revision_id = p_revision and human_id = p_actor),
    'readiness_blockers', readiness_blockers(v_content, p_revision),
    'contributions', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'human_id', c.human_id, 'email', u.email, 'kind', c.kind, 'agent_label', c.agent_label)) from contributions c join users u on u.id = c.human_id where c.revision_id = p_revision), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(jsonb_build_object('id', rv.id, 'reviewer_id', rv.reviewer_id, 'examined', rv.examined, 'findings', rv.findings, 'blocking_count', rv.blocking_count, 'subject_sha256', rv.subject_sha256, 'at', rv.created_at,
        -- 0083 (REQ-J03-06): the review's findings, each with its resolution and whether this viewer may resolve it
        'items', coalesce((select jsonb_agg(jsonb_build_object('seq', f.seq, 'severity', f.severity, 'text', f.body,
                   'can_resolve', is_current_approver(v_project, p_actor) or rv.reviewer_id = p_actor,
                   'resolution', (select jsonb_build_object('text', x.resolution, 'by', (select email from users where id = x.actor_id), 'at', x.created_at)
                                    from review_finding_resolutions x where x.review_id = rv.id and x.seq = f.seq)) order by f.seq)
                   from review_findings_of(rv.id) f), '[]'::jsonb)) order by rv.created_at) from reviews rv where rv.revision_id = p_revision), '[]'::jsonb),
    'decisions', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'gate', gate, 'verdict', verdict, 'actor_id', actor_id, 'decided_at', decided_at, 'subject_sha256', subject_sha256, 'override_id', override_id, 'override', decision_override(id), 'rationale', rationale)) from decisions where revision_id = p_revision), '[]'::jsonb),
    'overrides', overrides_for_subject('revision', p_revision),
    'override_rules', to_jsonb(override_rules()),
    'current_approved_revision', (select current_approved_revision from packages where id = v_package),
    -- 0122 (REQ-TEAM-05, AC-81): the package's case and this revision's independent reviews
    'team_case', team_case(v_package)->>'case',
    'independent_reviews', coalesce((select jsonb_agg(jsonb_build_object('id', ir.id, 'kind', ir.reviewer_kind, 'identity', ir.identity, 'examined', ir.examined,
                          'report_sha256', ir.report_sha256, 'subject_sha256', ir.subject_sha256, 'recorded_by', (select email from users where id = ir.recorded_by),
                          'recorded_at', ir.recorded_at) order by ir.recorded_at, ir.id)
                          from independent_reviews ir where ir.subject_kind = 'revision' and ir.subject_id = p_revision), '[]'::jsonb),
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email) order by u.email) from memberships m join users u on u.id = m.user_id where m.project_id = v_project and m.effective_to is null), '[]'::jsonb));
end $function$;
GRANT EXECUTE ON FUNCTION public.revision_view(p_revision uuid, p_actor uuid) TO service_role;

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
    'team_case', team_case(v.package_id)->>'case',   -- 0122 (REQ-TEAM-05): the package's case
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
        'review_present', own_review_present(s.id),   -- 0109: the review Gate 2 counts (C-11)
        'reviews', coalesce((select jsonb_agg(jsonb_build_object('reviewer', (select email from users where id = sr.reviewer_id), 'examined', sr.examined, 'at', sr.created_at,
                          'subject_sha256', sr.subject_sha256) order by sr.created_at) from submission_reviews sr where sr.submission_id = s.id), '[]'::jsonb),
        'independent_reviews', coalesce((select jsonb_agg(jsonb_build_object('id', ir.id, 'kind', ir.reviewer_kind, 'identity', ir.identity, 'examined', ir.examined,
                          'report_sha256', ir.report_sha256, 'subject_sha256', ir.subject_sha256, 'recorded_by', (select email from users where id = ir.recorded_by),
                          'recorded_at', ir.recorded_at) order by ir.recorded_at, ir.id)
                          from independent_reviews ir where ir.subject_kind = 'delivery' and ir.subject_id = s.id), '[]'::jsonb),   -- 0122 (AC-81)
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
        'runs', coalesce((select jsonb_agg(sr.run_manifest_id order by sr.run_manifest_id) from submission_runs sr where sr.submission_id = s.id), '[]'::jsonb),
        -- 0107 (REQ-J05-08, AC-61): each run this version names, its proof by the evidence reviewer of that time, and whether this actor
        -- is offered the proof control (the current evidence reviewer, not the run's creator, while the run awaits a proof)
        'named_runs', coalesce((select jsonb_agg(jsonb_build_object('id', rm.id, 'kind', rm.kind, 'output_commit', rm.output_commit,
                          'recorded_by', (select email from users where id = rm.created_by),
                          'proof', (select jsonb_build_object('verdict', pf.verdict, 'assessor', (select email from users where id = pf.assessed_by), 'at', pf.created_at)
                                    from proofs pf where pf.id = rp.proof_id),
                          'can_prove', rp.proof_id is null and rm.created_by <> p_actor and is_current_evidence_reviewer(v.project_id, p_actor)) order by rm.created_at, rm.id)
                          from submission_runs sr join run_manifests rm on rm.id = sr.run_manifest_id cross join lateral (select run_reviewer_proof(rm.id) as proof_id) rp
                          where sr.submission_id = s.id), '[]'::jsonb)) order by s.version desc)
      from submissions s join package_revisions r on r.id = s.revision_id cross join lateral (select counted_scope_runs(s.id) as counted) cr
        cross join lateral (select scope_blockers(s.id, null, cr.counted) as blockers) sb where s.delivery_id = v.id), '[]'::jsonb));
end $function$;
GRANT EXECUTE ON FUNCTION public.delivery_view(p_delivery uuid, p_actor uuid) TO service_role;
