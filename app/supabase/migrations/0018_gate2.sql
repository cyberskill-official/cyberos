-- CyberOS SDD — schema v0, part 18: Gate 2 — accept one exact delivery (T-GUI04-03; spec v0.3 §6 "Gate 2 accept", REQ-J05-03,
-- REQ-J06-01; AC-10 Gate 2 part, AC-14, AC-16, AC-17, AC-18; constitution C-11, C-12, C-14, C-15; Gate 1 DEC-061).
-- Only the current designated approver accepts, only the exact latest submission of a delivery, only while the package's approved
-- revision is still the one it implements, only with no acceptance blocker, and — when the approver contributed to the delivered
-- implementation — only after another member's review of that exact submission (U-06 A). One decision per submission; retries
-- return it; nothing accepts automatically. The GOD override of C-11/C-12 at Gate 2 is T-GOD-02b and is not wired here.

-- Decisions: a Gate 2 decision names the submission it accepts. One Gate 1 decision per revision stays; Gate 2 is one per submission.
alter table decisions add column if not exists submission_id uuid references submissions(id);
drop index if exists decisions_one_per_revision_gate;
create unique index if not exists decisions_gate1_one_per_revision on decisions (revision_id) where gate = 1;
create unique index if not exists decisions_gate2_one_per_submission on decisions (submission_id) where gate = 2;
alter table decisions drop constraint if exists decisions_gate2_names_submission;
alter table decisions add constraint decisions_gate2_names_submission check (gate = 1 or submission_id is not null);

-- Exact-subject review of a submission by a member other than the approver (C-11 at Gate 2): what was examined is mandatory.
create table if not exists submission_reviews (
  id             uuid primary key default gen_random_uuid(),
  submission_id  uuid not null references submissions(id),
  project_id     uuid not null references projects(id),
  reviewer_id    uuid not null references users(id),
  subject_sha256 text not null,
  examined       text not null check (length(btrim(examined)) > 0),
  request_id     uuid not null unique,
  created_at     timestamptz not null default now()
);
drop trigger if exists submission_reviews_immutable on submission_reviews;
create trigger submission_reviews_immutable before update or delete on submission_reviews for each row execute function forbid_change();
alter table submission_reviews enable row level security;
drop policy if exists submission_reviews_member_read on submission_reviews;
create policy submission_reviews_member_read on submission_reviews for select to authenticated using (is_current_member(project_id, auth.uid()));

-- Did the current approver contribute to (or operate an agent for) this delivered implementation? (C-09, U-06 A)
create or replace function approver_contributed_to(p_submission uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from submission_declarations d join submissions s on s.id = d.submission_id
                 join approver_assignments a on a.project_id = s.project_id and a.effective_to is null and a.user_id = d.human_id
                 where d.submission_id = p_submission);
$$;

create or replace function record_submission_review(p_submission uuid, p_submission_sha256 text, p_examined text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; s submissions; v_id uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  s := submission_for_review(p_submission, p_submission_sha256, p_actor);
  if is_current_approver(s.project_id, p_actor) then
    raise exception 'ERR_UNPROCESSABLE: the approver cannot review for C-11; another project member reviews' using errcode = 'P0001';
  end if;
  if nullif(btrim(coalesce(p_examined, '')), '') is null then
    raise exception 'ERR_UNPROCESSABLE: a review states what was examined (DEC-036)' using errcode = 'P0001';
  end if;
  insert into submission_reviews (submission_id, project_id, reviewer_id, subject_sha256, examined, request_id)
    values (p_submission, s.project_id, p_actor, s.content_sha256, btrim(p_examined), p_request_id) returning id into v_id;
  return log_and_return(p_request_id, 'record_submission_review', p_actor, jsonb_build_object('status', 'reviewed', 'review_id', v_id,
    'submission_id', p_submission, 'package_id', s.package_id));
end $$;

create or replace function gate2_accept(p_submission uuid, p_submission_sha256 text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; s submissions; v_current uuid; v_latest integer; v_existing record; v_block jsonb; v_dec uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select * into s from submissions where id = p_submission;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  perform 1 from packages where id = s.package_id for update;                    -- serializes with Gate 1 supersession and other Gate 2 calls
  select current_approved_revision into v_current from packages where id = s.package_id;

  select * into v_existing from decisions where submission_id = p_submission and gate = 2;
  if found then                                                                    -- the decision stands; a retry returns it (409 at the API)
    return log_and_return(p_request_id, 'gate2_accept', p_actor, jsonb_build_object('status', 'already_decided', 'decision_id', v_existing.id,
      'verdict', v_existing.verdict, 'actor_id', v_existing.actor_id, 'decided_at', v_existing.decided_at, 'package_id', s.package_id));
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
  if approver_contributed_to(p_submission)
     and not exists (select 1 from submission_reviews r where r.submission_id = p_submission and r.subject_sha256 = s.content_sha256 and r.reviewer_id <> p_actor) then
    raise exception 'ERR_UNPROCESSABLE: review required — the approver contributed to this delivery (C-11, U-06 A)' using errcode = 'P0001';
  end if;
  v_block := acceptance_blockers(p_submission);
  if jsonb_array_length(v_block) > 0 then
    raise exception 'ERR_UNPROCESSABLE: not acceptable: %', (select string_agg(x, '; ') from jsonb_array_elements_text(v_block) x) using errcode = 'P0001';
  end if;

  insert into decisions (project_id, package_id, revision_id, submission_id, gate, verdict, subject_sha256, actor_id, request_id)
    values (s.project_id, s.package_id, s.revision_id, p_submission, 2, 'accept', s.content_sha256, p_actor, p_request_id) returning id into v_dec;
  return log_and_return(p_request_id, 'gate2_accept', p_actor, jsonb_build_object('status', 'accepted', 'decision_id', v_dec, 'submission_id', p_submission,
    'package_id', s.package_id, 'subject_sha256', s.content_sha256));
end $$;

-- delivery_view, extended again: decision, reviews, whether the approver contributed, whether this is the latest version.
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
        'approver_contributed', approver_contributed_to(s.id),
        'reviews', coalesce((select jsonb_agg(jsonb_build_object('reviewer', (select email from users where id = sr.reviewer_id), 'examined', sr.examined, 'at', sr.created_at,
                          'subject_sha256', sr.subject_sha256) order by sr.created_at) from submission_reviews sr where sr.submission_id = s.id), '[]'::jsonb),
        'decision', (select jsonb_build_object('id', d.id, 'verdict', d.verdict, 'actor', (select email from users where id = d.actor_id), 'decided_at', d.decided_at,
                          'subject_sha256', d.subject_sha256) from decisions d where d.submission_id = s.id and d.gate = 2),
        'is_latest', s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id),
        'blockers', submission_blockers(s.id),
        'acceptance_blockers', acceptance_blockers(s.id)) order by s.version desc)
      from submissions s join package_revisions r on r.id = s.revision_id where s.delivery_id = v.id), '[]'::jsonb));
end $$;

-- resume_view (0015), with delivery items now that deliveries exist (T-GUI01-05: "delivery items added when SDD-GUI-04 records exist").
create or replace function resume_view(p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_projects jsonb; v_admission jsonb;
begin
  select coalesce(jsonb_agg(item order by name), '[]'::jsonb) into v_projects from (
    select p.name, jsonb_build_object(
      'project_id', p.id,
      'name', p.name,
      'is_approver', is_current_approver(p.id, p_actor),
      'waiting', coalesce((select jsonb_agg(w order by w->>'at' desc nulls last) from (
        -- approver: ready revisions without a Gate 1 decision
        select jsonb_build_object('kind', 'decide', 'label', 'Ready for your Gate 1 decision: ' || pk.title || ' — revision #' || r.rev,
               'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.ready_at) as w
          from package_revisions r join packages pk on pk.id = r.package_id
         where r.project_id = p.id and r.status = 'ready' and is_current_approver(p.id, p_actor)
           and not exists (select 1 from decisions d where d.revision_id = r.id and d.gate = 1)
        union all
        -- approver: reviews recorded on those revisions
        select jsonb_build_object('kind', 'review_recorded', 'label', 'Review recorded by ' || u.email || ' on ' || pk.title || ' — revision #' || r.rev
               || ' (blocking findings: ' || rv.blocking_count || ')',
               'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', rv.created_at)
          from reviews rv join package_revisions r on r.id = rv.revision_id join packages pk on pk.id = r.package_id join users u on u.id = rv.reviewer_id
         where r.project_id = p.id and r.status = 'ready' and is_current_approver(p.id, p_actor)
           and not exists (select 1 from decisions d where d.revision_id = r.id and d.gate = 1)
        union all
        -- approver: paused packages
        select jsonb_build_object('kind', 'paused', 'label', 'Paused: ' || pk.title, 'href', '/projects/' || p.id || '/packages/' || pk.id,
               'at', (select max(a.created_at) from authorizations a where a.package_id = pk.id))
          from packages pk
         where pk.project_id = p.id and is_current_approver(p.id, p_actor) and current_authorization(pk.id) = 'paused'
        union all
        -- reviewer: ready revisions the current approver contributed to, with no review yet (C-11)
        select jsonb_build_object('kind', 'review_needed', 'label', 'Review needed (approver contributed): ' || pk.title || ' — revision #' || r.rev,
               'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.ready_at)
          from package_revisions r join packages pk on pk.id = r.package_id
         where r.project_id = p.id and r.status = 'ready' and not is_current_approver(p.id, p_actor)
           and exists (select 1 from contributions c join approver_assignments aa on aa.user_id = c.human_id and aa.project_id = p.id and aa.effective_to is null
                        where c.revision_id = r.id)
           and not exists (select 1 from reviews rv where rv.revision_id = r.id)
        union all
        -- approver: latest submissions ready for a Gate 2 decision (current revision, no acceptance blocker, review present if required)
        select jsonb_build_object('kind', 'accept', 'label', 'Ready for your Gate 2 decision: ' || dl.title || ' — version ' || s.version,
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', s.created_at)
          from submissions s join deliveries dl on dl.id = s.delivery_id
         where s.project_id = p.id and is_current_approver(p.id, p_actor)
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
           and jsonb_array_length(acceptance_blockers(s.id)) = 0
           and (not approver_contributed_to(s.id) or exists (select 1 from submission_reviews r where r.submission_id = s.id and r.subject_sha256 = s.content_sha256))
        union all
        -- reviewer: latest submissions the approver contributed to, with no review yet (C-11 at Gate 2)
        select jsonb_build_object('kind', 'delivery_review_needed', 'label', 'Delivery review needed (approver contributed): ' || dl.title || ' — version ' || s.version,
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', s.created_at)
          from submissions s join deliveries dl on dl.id = s.delivery_id
         where s.project_id = p.id and not is_current_approver(p.id, p_actor)
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
           and approver_contributed_to(s.id)
           and not exists (select 1 from submission_reviews r where r.submission_id = s.id)
        union all
        -- member: the current open question of each open conversation they started
        select jsonb_build_object('kind', 'question', 'label', 'Open question: ' || left(q.text, 120),
               'href', '/projects/' || p.id || '/discovery/' || cv.id, 'at', q.created_at)
          from conversations cv
          join lateral (select * from questions q where q.conversation_id = cv.id and q.status = 'open' order by q.seq limit 1) q on true
         where cv.project_id = p.id and cv.status = 'open' and cv.created_by = p_actor
        union all
        -- member: conflict versions they authored that no later save of theirs on that draft has reconciled
        select jsonb_build_object('kind', 'conflict', 'label', 'Save conflict to reconcile: ' || d.title,
               'href', '/projects/' || p.id || '/drafts/' || d.id, 'at', dv.created_at)
          from draft_versions dv join drafts d on d.id = dv.draft_id
         where dv.project_id = p.id and dv.kind = 'conflict' and dv.created_by = p_actor
           and not exists (select 1 from draft_versions a where a.draft_id = dv.draft_id and a.kind = 'accepted'
                            and a.created_by = p_actor and a.created_at > dv.created_at)
        union all
        -- member: proposals not yet applied (theirs, or in conversations they started)
        select jsonb_build_object('kind', 'proposal', 'label', 'Proposal not applied (' || pr.status || ')',
               'href', '/projects/' || p.id || '/discovery/' || pr.conversation_id, 'at', pr.created_at)
          from proposals pr join conversations cv on cv.id = pr.conversation_id
         where pr.project_id = p.id and pr.status in ('proposed', 'conflicted')
           and (pr.created_by = p_actor or cv.created_by = p_actor)
        union all
        -- member: readiness blockers on draft revisions they created or contributed to
        select jsonb_build_object('kind', 'blockers', 'label', 'Readiness blockers (' || jsonb_array_length(readiness_blockers(r.content, r.id)) || '): '
               || pk.title || ' — revision #' || r.rev,
               'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.created_at)
          from package_revisions r join packages pk on pk.id = r.package_id
         where r.project_id = p.id and r.status = 'draft'
           and (r.created_by = p_actor or exists (select 1 from contributions c where c.revision_id = r.id and c.human_id = p_actor))
           and jsonb_array_length(readiness_blockers(r.content, r.id)) > 0
      ) items), '[]'::jsonb),
      'recent', coalesce((select jsonb_agg(jsonb_build_object('operation', l.operation, 'at', l.created_at) order by l.created_at desc)
                 from (select operation, created_at from request_log
                        where actor_id = p_actor and project_id = p.id order by created_at desc limit 5) l), '[]'::jsonb)
    ) as item
    from projects p
    where is_current_member(p.id, p_actor)
  ) s;

  -- S (organization admin): signed-in users not yet admitted. Administration data only — no project content (§3).
  if is_org_admin(p_actor) then
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'admission', 'label', 'Signed in, not yet admitted: ' || email, 'at', created_at)
                    order by created_at), '[]'::jsonb)
      into v_admission from users where admitted_at is null;
  else
    v_admission := '[]'::jsonb;
  end if;

  return jsonb_build_object('projects', v_projects, 'admission', v_admission);
end $$;

-- Privileges: service_role only (0012 default privileges; stated for the probes); member reads via RLS.
revoke execute on function approver_contributed_to(uuid), record_submission_review(uuid, text, text, uuid, uuid), gate2_accept(uuid, text, uuid, uuid),
  delivery_view(uuid, uuid), resume_view(uuid) from public, anon, authenticated;
grant execute on function approver_contributed_to(uuid), record_submission_review(uuid, text, text, uuid, uuid), gate2_accept(uuid, text, uuid, uuid),
  delivery_view(uuid, uuid), resume_view(uuid) to service_role;
revoke all on submission_reviews from anon;
grant select on submission_reviews to authenticated;
grant all on submission_reviews to service_role;
