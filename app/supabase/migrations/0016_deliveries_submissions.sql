-- CyberOS SDD — schema v0, part 16: result form — deliveries, immutable submissions, declarations, evidence
-- (T-GUI04-01; spec v0.3 REQ-J05-01, §4 delivery group, §6 "Submit delivery/evidence", §7 stage → bind; AC-15; Gate 1 DEC-061).
-- A submission records exact identifiers (package, approved revision and its digest, delivered output reference), the
-- accountable human contributors and agent operators separately from the submitter and the tool, per-criterion evidence and
-- protected attachments that must already be bound to the project. Submitting never modifies approved content and never
-- accepts anything (C-15): assessments and findings are T-GUI04-02, Gate 2 is T-GUI04-03. A changed delivered version is a
-- new identifiable submission (version n+1); earlier submissions stay as they were (correction history).

create table if not exists deliveries (
  id         uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id),
  package_id uuid not null references packages(id),
  title      text not null check (length(btrim(title)) > 0),
  created_at timestamptz not null default now(),
  created_by uuid not null references users(id)
);

create table if not exists submissions (
  id              uuid primary key default gen_random_uuid(),
  delivery_id     uuid not null references deliveries(id),
  project_id      uuid not null references projects(id),
  package_id      uuid not null references packages(id),
  version         integer not null check (version >= 1),
  revision_id     uuid not null references package_revisions(id),   -- the approved revision this delivery claims to implement
  revision_sha256 text not null,                                     -- its exact digest as the submitter saw it
  output_ref      text not null check (length(btrim(output_ref)) > 0), -- delivered version, e.g. a commit id
  output_sha256   text check (output_sha256 is null or output_sha256 ~ '^[0-9a-f]{64}$'),
  tool_label      text,                                              -- tool identity: informational, never attribution
  note            text,
  submitter_id    uuid not null references users(id),                -- who uploaded; not by itself a contributor (C-09)
  content_sha256  text not null,                                     -- digest of the whole submission record
  request_id      uuid not null unique,
  created_at      timestamptz not null default now(),
  unique (delivery_id, version)
);

create table if not exists submission_declarations (
  id            uuid primary key default gen_random_uuid(),
  submission_id uuid not null references submissions(id),
  project_id    uuid not null references projects(id),
  human_id      uuid not null references users(id),
  role          text not null check (role in ('contributor', 'operator')),  -- operator = the human who ran an agent
  agent_label   text,                                                         -- the agent/model, recorded separately
  unique (submission_id, human_id, role)
);

create table if not exists evidence_items (
  id            uuid primary key default gen_random_uuid(),
  submission_id uuid not null references submissions(id),
  project_id    uuid not null references projects(id),
  criterion_id  text not null,
  result        text not null check (result in ('pass', 'fail', 'not_run')),   -- claimed by the submitter; assessment is separate
  summary       text not null check (length(btrim(summary)) > 0),
  check_ref     text,                                                          -- the deciding check that produced it
  object_sha256 text references objects(sha256),                               -- protected attachment, bound to this project
  performer     text,
  observed_at   timestamptz
);

create index if not exists submissions_delivery on submissions (delivery_id, version);
create index if not exists evidence_submission on evidence_items (submission_id);
create index if not exists declarations_submission on submission_declarations (submission_id);

-- Immutable records: no update or delete, whatever the role (correction = a new submission version).
create or replace function forbid_change() returns trigger language plpgsql as $$
begin raise exception 'ERR_UNPROCESSABLE: % rows are immutable', tg_table_name using errcode = 'P0001'; end $$;
drop trigger if exists submissions_immutable on submissions;
create trigger submissions_immutable before update or delete on submissions for each row execute function forbid_change();
drop trigger if exists declarations_immutable on submission_declarations;
create trigger declarations_immutable before update or delete on submission_declarations for each row execute function forbid_change();
drop trigger if exists evidence_immutable on evidence_items;
create trigger evidence_immutable before update or delete on evidence_items for each row execute function forbid_change();

alter table deliveries enable row level security;
alter table submissions enable row level security;
alter table submission_declarations enable row level security;
alter table evidence_items enable row level security;
drop policy if exists deliveries_member_read on deliveries;
create policy deliveries_member_read on deliveries for select to authenticated using (is_current_member(project_id, auth.uid()));
drop policy if exists submissions_member_read on submissions;
create policy submissions_member_read on submissions for select to authenticated using (is_current_member(project_id, auth.uid()));
drop policy if exists declarations_member_read on submission_declarations;
create policy declarations_member_read on submission_declarations for select to authenticated using (is_current_member(project_id, auth.uid()));
drop policy if exists evidence_member_read on evidence_items;
create policy evidence_member_read on evidence_items for select to authenticated using (is_current_member(project_id, auth.uid()));

-- What would keep this submission from being accepted (read by the GUI now and by Gate 2 in T-GUI04-03). Adds no gate.
create or replace function submission_blockers(p_submission uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s record; v_current uuid; v_content jsonb; v_out jsonb := '[]'::jsonb; c jsonb;
begin
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  select current_approved_revision into v_current from packages where id = s.package_id;
  select content into v_content from package_revisions where id = s.revision_id;
  if v_current is distinct from s.revision_id then
    v_out := v_out || to_jsonb('out of date: submitted against a revision that is not the package''s current approved revision'::text);
  end if;
  if not exists (select 1 from submission_declarations d where d.submission_id = p_submission and d.role = 'contributor') then
    v_out := v_out || to_jsonb('no accountable contributor declared (U-06, C-09)'::text);
  end if;
  for c in select * from jsonb_array_elements(coalesce(v_content->'criteria', '[]'::jsonb)) loop
    if not exists (select 1 from evidence_items e where e.submission_id = p_submission and e.criterion_id = c->>'id') then
      v_out := v_out || to_jsonb(format('criterion %s has no evidence', c->>'id'));
    elsif not exists (select 1 from evidence_items e where e.submission_id = p_submission and e.criterion_id = c->>'id' and e.result = 'pass') then
      v_out := v_out || to_jsonb(format('criterion %s has no passing evidence', c->>'id'));
    end if;
  end loop;
  return v_out;
end $$;

create or replace function submit_delivery(
  p_package uuid, p_delivery uuid, p_title text, p_revision uuid, p_revision_sha256 text, p_output_ref text, p_output_sha256 text,
  p_tool_label text, p_declarations jsonb, p_evidence jsonb, p_note text, p_actor uuid, p_request_id uuid
) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid; v_rev record; v_delivery uuid := p_delivery; v_version integer; v_id uuid; v_sha text;
        d jsonb; e jsonb; v_human uuid; v_criteria text[]; v_seen text[] := '{}';
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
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
             'note', p_note, 'submitter_id', p_actor, 'declarations', p_declarations, 'evidence', p_evidence));
  insert into submissions (delivery_id, project_id, package_id, version, revision_id, revision_sha256, output_ref, output_sha256, tool_label, note, submitter_id, content_sha256, request_id)
    values (v_delivery, v_project, p_package, v_version, p_revision, p_revision_sha256, btrim(p_output_ref), p_output_sha256, p_tool_label, p_note, p_actor, v_sha, p_request_id)
    returning id into v_id;
  insert into submission_declarations (submission_id, project_id, human_id, role, agent_label)
    select v_id, v_project, try_uuid(x->>'human_id'), x->>'role', nullif(btrim(coalesce(x->>'agent_label', '')), '') from jsonb_array_elements(p_declarations) x;
  insert into evidence_items (submission_id, project_id, criterion_id, result, summary, check_ref, object_sha256, performer, observed_at)
    select v_id, v_project, x->>'criterion_id', x->>'result', x->>'summary', x->>'check_ref', x->>'object_sha256', x->>'performer', (x->>'observed_at')::timestamptz
      from jsonb_array_elements(p_evidence) x;

  return log_and_return(p_request_id, 'submit_delivery', p_actor, jsonb_build_object('status', 'submitted', 'package_id', p_package, 'delivery_id', v_delivery,
    'submission_id', v_id, 'version', v_version, 'content_sha256', v_sha, 'blockers', submission_blockers(v_id)));
end $$;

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
        'declarations', coalesce((select jsonb_agg(jsonb_build_object('email', u.email, 'role', dd.role, 'agent_label', dd.agent_label) order by dd.role, u.email)
                          from submission_declarations dd join users u on u.id = dd.human_id where dd.submission_id = s.id), '[]'::jsonb),
        'evidence', coalesce((select jsonb_agg(jsonb_build_object('criterion_id', ei.criterion_id, 'result', ei.result, 'summary', ei.summary, 'check_ref', ei.check_ref,
                          'object_sha256', ei.object_sha256, 'performer', ei.performer, 'observed_at', ei.observed_at) order by ei.criterion_id)
                          from evidence_items ei where ei.submission_id = s.id), '[]'::jsonb),
        'blockers', submission_blockers(s.id)) order by s.version desc)
      from submissions s join package_revisions r on r.id = s.revision_id where s.delivery_id = v.id), '[]'::jsonb));
end $$;

create or replace function package_deliveries(p_package uuid, p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_project uuid;
begin
  select project_id into v_project from packages where id = p_package;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'title', d.title, 'created_at', d.created_at,
      'latest_version', (select max(version) from submissions s where s.delivery_id = d.id),
      'latest_blockers', (select submission_blockers(s.id) from submissions s where s.delivery_id = d.id order by s.version desc limit 1)) order by d.created_at desc)
    from deliveries d where d.package_id = p_package), '[]'::jsonb);
end $$;

-- Privileges: service_role only for functions (0012 default privileges; stated for the probes); member reads via RLS.
revoke execute on function forbid_change(), submission_blockers(uuid), delivery_view(uuid, uuid), package_deliveries(uuid, uuid),
  submit_delivery(uuid, uuid, text, uuid, text, text, text, text, jsonb, jsonb, text, uuid, uuid) from public, anon, authenticated;
grant execute on function submission_blockers(uuid), delivery_view(uuid, uuid), package_deliveries(uuid, uuid),
  submit_delivery(uuid, uuid, text, uuid, text, text, text, text, jsonb, jsonb, text, uuid, uuid) to service_role;
revoke all on deliveries, submissions, submission_declarations, evidence_items from anon;
grant select on deliveries, submissions, submission_declarations, evidence_items to authenticated;
grant all on deliveries, submissions, submission_declarations, evidence_items to service_role;
