-- CyberOS SDD — schema v0, part 17: per-criterion assessments, findings and resolutions with versioned history
-- (T-GUI04-02; spec v0.3 REQ-J05-02, §4 delivery group "declarations and assessments are versioned, never overwritten",
-- §6 "reviewer records criterion assessments against exact evidence"; AC-16; Gate 1 DEC-061).
-- Assessments and findings bind to one exact submission (its record digest). Every change is a new row: an assessment is
-- re-recorded as version n+1, a finding is resolved or reopened by appending a resolution. Nothing here accepts anything;
-- acceptance_blockers() is what Gate 2 (T-GUI04-03) will refuse on, and the GUI shows it now.

create table if not exists assessments (
  id            uuid primary key default gen_random_uuid(),
  submission_id uuid not null references submissions(id),
  project_id    uuid not null references projects(id),
  criterion_id  text not null,
  version       integer not null check (version >= 1),
  verdict       text not null check (verdict in ('satisfied', 'not_satisfied')),
  rationale     text not null check (length(btrim(rationale)) > 0),
  assessor_id   uuid not null references users(id),
  request_id    uuid not null unique,
  created_at    timestamptz not null default now(),
  unique (submission_id, criterion_id, version)
);

create table if not exists findings (
  id            uuid primary key default gen_random_uuid(),
  submission_id uuid not null references submissions(id),
  project_id    uuid not null references projects(id),
  seq           integer not null check (seq >= 1),            -- shown as F-<seq> within the submission
  severity      text not null check (severity in ('blocking', 'non_blocking')),
  criterion_id  text,                                        -- optional: the criterion it concerns
  text          text not null check (length(btrim(text)) > 0),
  raised_by     uuid not null references users(id),
  request_id    uuid not null unique,
  created_at    timestamptz not null default now(),
  unique (submission_id, seq)
);

create table if not exists finding_resolutions (
  id          uuid primary key default gen_random_uuid(),
  finding_id  uuid not null references findings(id),
  project_id  uuid not null references projects(id),
  version     integer not null check (version >= 1),
  status      text not null check (status in ('resolved', 'reopened')),
  rationale   text not null check (length(btrim(rationale)) > 0),
  actor_id    uuid not null references users(id),
  request_id  uuid not null unique,
  created_at  timestamptz not null default now(),
  unique (finding_id, version)
);

create index if not exists assessments_submission on assessments (submission_id, criterion_id, version desc);
create index if not exists findings_submission on findings (submission_id, seq);
create index if not exists resolutions_finding on finding_resolutions (finding_id, version desc);

drop trigger if exists assessments_immutable on assessments;
create trigger assessments_immutable before update or delete on assessments for each row execute function forbid_change();
drop trigger if exists findings_immutable on findings;
create trigger findings_immutable before update or delete on findings for each row execute function forbid_change();
drop trigger if exists resolutions_immutable on finding_resolutions;
create trigger resolutions_immutable before update or delete on finding_resolutions for each row execute function forbid_change();

alter table assessments enable row level security;
alter table findings enable row level security;
alter table finding_resolutions enable row level security;
drop policy if exists assessments_member_read on assessments;
create policy assessments_member_read on assessments for select to authenticated using (is_current_member(project_id, auth.uid()));
drop policy if exists findings_member_read on findings;
create policy findings_member_read on findings for select to authenticated using (is_current_member(project_id, auth.uid()));
drop policy if exists resolutions_member_read on finding_resolutions;
create policy resolutions_member_read on finding_resolutions for select to authenticated using (is_current_member(project_id, auth.uid()));

-- Current status of a finding: the latest resolution, or open.
create or replace function finding_status(p_finding uuid) returns text language sql stable security definer set search_path = public as $$
  select coalesce((select case status when 'resolved' then 'resolved' else 'open' end from finding_resolutions
                   where finding_id = p_finding order by version desc limit 1), 'open');
$$;

-- Shared guard: the submission exists, the actor is a current member, and the actor saw this exact record.
create or replace function submission_for_review(p_submission uuid, p_submission_sha256 text, p_actor uuid) returns submissions
language plpgsql stable security definer set search_path = public as $$
declare s submissions;
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(s.project_id, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if p_submission_sha256 is distinct from s.content_sha256 then raise exception 'ERR_STALE: submission digest does not match' using errcode = 'P0001'; end if;
  return s;
end $$;

create or replace function revision_criteria(p_revision uuid) returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(x->>'id'), '{}') from package_revisions r, jsonb_array_elements(coalesce(r.content->'criteria', '[]'::jsonb)) x where r.id = p_revision;
$$;

create or replace function record_assessment(p_submission uuid, p_submission_sha256 text, p_criterion text, p_verdict text, p_rationale text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; s submissions; v_version integer; v_id uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  s := submission_for_review(p_submission, p_submission_sha256, p_actor);
  if not (p_criterion = any (revision_criteria(s.revision_id))) then
    raise exception 'ERR_UNPROCESSABLE: criterion % is not in the revision this submission implements', p_criterion using errcode = 'P0001';
  end if;
  if coalesce(p_verdict, '') not in ('satisfied', 'not_satisfied') then raise exception 'ERR_UNPROCESSABLE: verdict must be satisfied or not_satisfied' using errcode = 'P0001'; end if;
  if nullif(btrim(coalesce(p_rationale, '')), '') is null then raise exception 'ERR_UNPROCESSABLE: an assessment states its rationale against the evidence' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('assessment:' || p_submission || ':' || p_criterion, 0));
  select coalesce(max(version), 0) + 1 into v_version from assessments where submission_id = p_submission and criterion_id = p_criterion;
  insert into assessments (submission_id, project_id, criterion_id, version, verdict, rationale, assessor_id, request_id)
    values (p_submission, s.project_id, p_criterion, v_version, p_verdict, btrim(p_rationale), p_actor, p_request_id) returning id into v_id;
  return log_and_return(p_request_id, 'record_assessment', p_actor, jsonb_build_object('status', 'assessed', 'assessment_id', v_id, 'submission_id', p_submission,
    'package_id', s.package_id, 'criterion_id', p_criterion, 'version', v_version, 'verdict', p_verdict));
end $$;

create or replace function raise_finding(p_submission uuid, p_submission_sha256 text, p_severity text, p_criterion text, p_text text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; s submissions; v_seq integer; v_id uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  s := submission_for_review(p_submission, p_submission_sha256, p_actor);
  if coalesce(p_severity, '') not in ('blocking', 'non_blocking') then raise exception 'ERR_UNPROCESSABLE: severity must be blocking or non_blocking' using errcode = 'P0001'; end if;
  if p_criterion is not null and not (p_criterion = any (revision_criteria(s.revision_id))) then
    raise exception 'ERR_UNPROCESSABLE: criterion % is not in the revision this submission implements', p_criterion using errcode = 'P0001';
  end if;
  if nullif(btrim(coalesce(p_text, '')), '') is null then raise exception 'ERR_UNPROCESSABLE: a finding needs text' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('finding:' || p_submission, 0));
  select coalesce(max(seq), 0) + 1 into v_seq from findings where submission_id = p_submission;
  insert into findings (submission_id, project_id, seq, severity, criterion_id, text, raised_by, request_id)
    values (p_submission, s.project_id, v_seq, p_severity, p_criterion, btrim(p_text), p_actor, p_request_id) returning id into v_id;
  return log_and_return(p_request_id, 'raise_finding', p_actor, jsonb_build_object('status', 'raised', 'finding_id', v_id, 'code', 'F-' || v_seq,
    'submission_id', p_submission, 'package_id', s.package_id, 'severity', p_severity));
end $$;

create or replace function resolve_finding(p_finding uuid, p_status text, p_rationale text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; f findings; v_current text; v_version integer; v_id uuid; v_package uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select * into f from findings where id = p_finding;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(f.project_id, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if coalesce(p_status, '') not in ('resolved', 'reopened') then raise exception 'ERR_UNPROCESSABLE: status must be resolved or reopened' using errcode = 'P0001'; end if;
  if nullif(btrim(coalesce(p_rationale, '')), '') is null then raise exception 'ERR_UNPROCESSABLE: a resolution states its rationale' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('resolution:' || p_finding, 0));
  v_current := finding_status(p_finding);
  if (p_status = 'resolved' and v_current = 'resolved') or (p_status = 'reopened' and v_current = 'open') then
    raise exception 'ERR_UNPROCESSABLE: finding F-% is already %', f.seq, v_current using errcode = 'P0001';
  end if;
  select coalesce(max(version), 0) + 1 into v_version from finding_resolutions where finding_id = p_finding;
  insert into finding_resolutions (finding_id, project_id, version, status, rationale, actor_id, request_id)
    values (p_finding, f.project_id, v_version, p_status, btrim(p_rationale), p_actor, p_request_id) returning id into v_id;
  select package_id into v_package from submissions where id = f.submission_id;
  return log_and_return(p_request_id, 'resolve_finding', p_actor, jsonb_build_object('status', p_status, 'resolution_id', v_id, 'finding_id', p_finding,
    'code', 'F-' || f.seq, 'package_id', v_package, 'version', v_version));
end $$;

-- Everything that would keep this exact submission from acceptance (Gate 2 refuses on any of these; the GOD override of
-- C-12 is decided there, not here). Adds no gate.
create or replace function acceptance_blockers(p_submission uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s submissions; v_out jsonb; c text; v_verdict text; f record;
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
  return v_out;
end $$;

-- delivery_view, extended: per submission the current assessment of each criterion (with version history count), findings with
-- status and resolution history, and the acceptance blockers. Replaces the 0016 definition; keys of 0016 are unchanged.
create or replace function delivery_view(p_delivery uuid, p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v record;
begin
  select * into v from deliveries where id = p_delivery;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v.project_id, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'delivery', jsonb_build_object('id', v.id, 'project_id', v.project_id, 'package_id', v.package_id, 'title', v.title, 'created_at', v.created_at),
    'package', (select jsonb_build_object('id', id, 'title', title, 'current_approved_revision', current_approved_revision) from packages where id = v.package_id),
    'is_approver', is_current_approver(v.project_id, p_actor),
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
                          'history', coalesce((select jsonb_agg(jsonb_build_object('version', fr.version, 'status', fr.status, 'rationale', fr.rationale,
                                       'by', (select email from users where id = fr.actor_id), 'at', fr.created_at) order by fr.version)
                                       from finding_resolutions fr where fr.finding_id = fi.id), '[]'::jsonb)) order by fi.seq)
                          from findings fi where fi.submission_id = s.id), '[]'::jsonb),
        'blockers', submission_blockers(s.id),
        'acceptance_blockers', acceptance_blockers(s.id)) order by s.version desc)
      from submissions s join package_revisions r on r.id = s.revision_id where s.delivery_id = v.id), '[]'::jsonb));
end $$;

-- Privileges: service_role only (0012 default privileges; stated for the probes); member reads via RLS.
revoke execute on function finding_status(uuid), submission_for_review(uuid, text, uuid), revision_criteria(uuid),
  record_assessment(uuid, text, text, text, text, uuid, uuid), raise_finding(uuid, text, text, text, text, uuid, uuid),
  resolve_finding(uuid, text, text, uuid, uuid), acceptance_blockers(uuid), delivery_view(uuid, uuid) from public, anon, authenticated;
grant execute on function finding_status(uuid), submission_for_review(uuid, text, uuid), revision_criteria(uuid),
  record_assessment(uuid, text, text, text, text, uuid, uuid), raise_finding(uuid, text, text, text, text, uuid, uuid),
  resolve_finding(uuid, text, text, uuid, uuid), acceptance_blockers(uuid), delivery_view(uuid, uuid) to service_role;
revoke all on assessments, findings, finding_resolutions from anon;
grant select on assessments, findings, finding_resolutions to authenticated;
grant all on assessments, findings, finding_resolutions to service_role;
