-- CyberOS SDD - schema v0, part 159: the state audit's fixes of the GOD act (T-GOD02-08; spec REQ-GOD-04, REQ-GOD-05, REQ-DAY-04;
-- DEC-248 clauses 2 and 4). It depends on 0157 and 0158. The functions it redefines keep their signatures, attributes and grants.
-- It does not change god_acts_guard.
--
-- use state       god_act_use_state(act) gives the use state of an act. The states are none, used, lapsed, holding_changed and
--                 unused. none means that the act is not applied, or that no later request uses its operation. lapsed means
--                 that the use window ended. holding_changed means that the holding of the holder is not the holding at the
--                 approval. use_god_act uses an act only in the state unused. god_act_view returns used_at and use_state.
--                 (Audit M-1.)
-- approval state  god_act_approval_state(act, actor) gives the approval state of an act for one actor. The states are
--                 not_proposed, not_approver, token_not_valid, holding_changed and waits. god_act_awaits(act, actor) is true
--                 only in the state waits. god_act_view returns approval_state and can_approve from these functions. The My
--                 work item of resume_view uses god_act_awaits. approve_god_act keeps its refusals and their codes. It uses
--                 the state holding_changed to make the act stale. (Audit M-2; review round 1, M-1 and L-1.)
-- grants          the new functions have no EXECUTE beyond the owner.

create or replace function god_act_use_state(a god_acts) returns text
language sql stable security definer set search_path to 'public' as $$
  select case
    when a.state <> 'applied'
      or not (a.operation in ('queue_inference', 'create_pairing_code')
              or (a.operation = 'run_job' and 'job:scheduler_only' = any(a.rule_codes))
              or (a.operation = 'god_read' and a.direction_token is not null and is_service_user(a.holder))) then 'none'
    when a.used_at is not null then 'used'
    when a.decided_at <= now() - god_act_use_window() then 'lapsed'
    when not is_current_god(a.holder) or god_holding_ref(a.holder) is distinct from a.holder_ref then 'holding_changed'
    else 'unused' end
$$;
revoke execute on function god_act_use_state(god_acts) from public, anon, authenticated, service_role;

create or replace function god_act_approval_state(a god_acts, p_actor uuid) returns text
language sql stable security definer set search_path to 'public' as $$
  select case
    when a.state <> 'proposed' or a.unattended then 'not_proposed'
    when p_actor is null or p_actor is distinct from coalesce(a.directing_user_id, a.holder) or not is_admitted(p_actor) then 'not_approver'
    when a.direction_token is not null and direction_token_state(a.direction_token) is distinct from 'valid' then 'token_not_valid'
    when god_holding_ref(a.holder) is distinct from a.holder_ref then 'holding_changed'
    else 'waits' end
$$;
revoke execute on function god_act_approval_state(god_acts, uuid) from public, anon, authenticated, service_role;

create or replace function god_act_awaits(a god_acts, p_actor uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select god_act_approval_state(a, p_actor) = 'waits'
$$;
revoke execute on function god_act_awaits(god_acts, uuid) from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.use_god_act(p_act uuid, p_operation text, p_subject_kind text, p_subject_id text, p_actor uuid)
 RETURNS text[]
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_codes text[];
begin
  -- never inside another act function's work: a flag already set on entry is refused (review round 8, A-L4)
  if coalesce(current_setting('cyberos.god_act_fn', true), '') <> '' then
    raise exception 'ERR_FORBIDDEN: [god:act_not_usable] This GOD act cannot be used here: it is used inside another GOD act''s work.'
      using errcode = 'P0001';
  end if;
  -- the GOD record's lock in its shared form, so a use and a grant, a revocation or an approval, which take it whole, follow one
  -- another (review round 8, A-L6)
  perform pg_advisory_xact_lock_shared(hashtextextended('god:record', 0));
  select a.rule_codes into v_codes from god_acts a
   where a.id = p_act and god_act_use_state(a) = 'unused'   -- applied, not used, in its window, its holding current (audit M-1)
     -- each operation with its own subject kind (ADR-016 point 1a; review round 8, A-L5)
     and ((p_operation, p_subject_kind) in (('run_job', 'job_route'), ('queue_inference', 'conversations'), ('create_pairing_code', 'users'))
          -- a directed agent act's read, delivered at the identity's next request on it (revision v0.26.3, DEC-370)
          or (p_operation = 'god_read' and god_kind_named(p_subject_kind) and a.direction_token is not null and is_service_user(a.holder)))
     and a.operation = p_operation
     and a.holder = p_actor and a.subject_kind = p_subject_kind and a.subject_id = p_subject_id
     -- the rule-code condition: job:scheduler_only for run_job; none for the other two, whose codes are what the use sets aside
     and (p_operation <> 'run_job' or 'job:scheduler_only' = any(a.rule_codes))
   for update;
  if v_codes is null then
    raise exception 'ERR_FORBIDDEN: [god:act_not_usable] This GOD act cannot be used here: it is not applied, already used, too old, of another holder or subject, or its holder is no longer a current GOD holder.'
      using errcode = 'P0001';
  end if;
  -- during an open window an act not naming core:maintenance is refused, writing nothing and leaving it unused (DEC-387)
  if not ('core:maintenance' = any(v_codes)) then perform maintenance_guard(); end if;
  perform set_config('cyberos.god_act_fn', 'use_god_act', true);   -- the act function of this transaction (N6, P3)
  update god_acts a set used_at = now(), used_txid = txid_current()
   where a.id = p_act and god_act_use_state(a) = 'unused' and a.operation = p_operation
     and a.holder = p_actor and a.subject_kind = p_subject_kind and a.subject_id = p_subject_id
  returning a.rule_codes into v_codes;
  perform set_config('cyberos.god_act_fn', '', true);
  if v_codes is null then
    raise exception 'ERR_FORBIDDEN: [god:act_not_usable] This GOD act cannot be used here: it is not applied, already used, too old, of another holder or subject, or its holder is no longer a current GOD holder.'
      using errcode = 'P0001';
  end if;
  -- a queuing act's or a directed read act's use names the act for the transaction, so god_read finds it (ADR-016 points 1a and 4;
  -- review round 8, A-L1; DEC-370)
  if p_operation in ('queue_inference', 'god_read') then perform set_config('cyberos.god_act', p_act::text, true); end if;
  return v_codes;
end $function$;

CREATE OR REPLACE FUNCTION public.god_act_view(p_act uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare a god_acts; v_approver uuid; v_seq bigint; v_state text;
begin
  select * into a from god_acts where id = p_act;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  v_approver := case when a.unattended then a.approved_by else coalesce(a.directing_user_id, a.holder) end;
  if p_actor is null or (p_actor is distinct from a.holder and p_actor is distinct from v_approver and not is_org_admin(p_actor)) then
    raise exception 'ERR_NOT_FOUND: [god:not_act_party] Only a GOD act''s holder, its approver and the organization owner see the act.' using errcode = 'P0002';
  end if;
  select g.seq into v_seq from god_record g where g.entry_kind = 'act' and g.act_id = a.id;
  v_state := case when a.direction_token is not null then direction_token_state(a.direction_token) end;   -- revision v0.26.8
  return jsonb_build_object('act_id', a.id, 'state', a.state, 'operation', a.operation, 'rule_codes', to_jsonb(a.rule_codes),
    'subject_kind', a.subject_kind, 'subject_id', a.subject_id, 'subject_sha256', a.subject_sha256,
    'statement', a.statement, 'statement_sha256', a.statement_sha256,
    'holder_id', a.holder, 'holder', god_actor_name(a.holder), 'holder_kind', (select kind from users where id = a.holder),
    'approver_id', v_approver, 'approver', god_actor_name(v_approver), 'directed', a.directing_user_id is not null,
    'session_id', a.session_id, 'unattended', a.unattended, 'approved_by', a.approved_by,
    'created_at', a.created_at, 'decided_at', a.decided_at, 'entry_seq', v_seq, 'direction_token_state', v_state,
    -- each a boolean, never null: an act with no directing person or no approver yet answers false (review round 6, L2)
    -- a directed act is approved only while its token is valid; the organization owner cancels it once the token is not valid
    -- the one function that says if the act waits for this actor's approval. My work uses it too (audit M-2)
    'can_approve', god_act_awaits(a, p_actor), 'approval_state', god_act_approval_state(a, p_actor),
    'used_at', a.used_at, 'use_state', god_act_use_state(a),   -- audit M-1
    'can_cancel', coalesce(a.state = 'proposed' and (p_actor = a.holder or p_actor = a.directing_user_id
                           or (is_org_admin(p_actor) and v_state is distinct from 'valid' and v_state is not null)), false));
end $function$;

CREATE OR REPLACE FUNCTION public.resume_view(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_projects jsonb; v_admission jsonb; v_god jsonb := '[]'::jsonb;
begin
  -- the person's projects are SDD's records: read only while SDD is on (0144, review round 2, L3); the admission part is the core's
  if module_state('sdd') = 'on' then
  select coalesce(jsonb_agg(item order by name), '[]'::jsonb) into v_projects from (
    select p.name, jsonb_build_object(
      'project_id', p.id,
      'name', p.name,
      'is_approver', is_current_approver(p.id, p_actor),
      -- 0136 (REQ-DAY-01, T-DAY01-01): the person's roles, who holds the other roles (by name), and the case of the current members
      'is_evidence_reviewer', is_current_evidence_reviewer(p.id, p_actor),
      'approver', (select coalesce(nullif(u.display_name, ''), u.email) from approver_assignments aa join users u on u.id = aa.user_id
                    where aa.project_id = p.id and aa.effective_to is null and is_current_member(p.id, aa.user_id) order by aa.user_id limit 1),
      'evidence_reviewer', (select coalesce(nullif(u.display_name, ''), u.email) from evidence_reviewer_designations e join users u on u.id = e.user_id
                    where e.project_id = p.id and e.effective_to is null and is_current_evidence_reviewer(p.id, e.user_id) order by e.user_id limit 1),
      'project_team_case', project_team_case(p.id)->>'case',
      'waiting', coalesce((select jsonb_agg(w order by w->>'at' desc nulls last) from (
        -- approver: ready revisions without a Gate 1 decision; one with an unresolved blocking finding is blocked, not ready (0084, AC-47)
        select case when ub.n > 0
                 then jsonb_build_object('kind', 'blocked', 'label', 'Blocked — ' || ub.n || ' unresolved blocking finding' || case when ub.n = 1 then '' else 's' end
                        || ' (the raiser or you resolve each): ' || pk.title || ' — revision #' || r.rev,
                        'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.ready_at,
                        'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title,
                        'detail', ub.n || ' unresolved blocking finding' || case when ub.n = 1 then '' else 's' end || '; the raiser or you resolve each')
                 else jsonb_build_object('kind', 'decide', 'label', 'Ready for your Gate 1 decision: ' || pk.title || ' — revision #' || r.rev,
                        'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.ready_at,
                        'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title, 'detail', null,
                        'team_case', team_case(pk.id)->>'case') end as w   -- 0127 (REQ-TEAM-06): the case Gate 1 will apply
          from package_revisions r join packages pk on pk.id = r.package_id
          cross join lateral (select unresolved_blocking_findings(r.id, r.content_sha256) as n) ub
         where r.project_id = p.id and r.status = 'ready' and is_current_approver(p.id, p_actor) and not revision_out_of_date(r.id)
           and not exists (select 1 from decisions d where d.revision_id = r.id and d.gate = 1)
        union all
        -- approver: reviews recorded on those revisions
        select jsonb_build_object('kind', 'review_recorded', 'label', 'Review recorded by ' || u.email || ' on ' || pk.title || ' — revision #' || r.rev
               || ' (blocking findings: ' || rv.blocking_count || ')',
               'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', rv.created_at,
               'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title, 'detail', 'by ' || u.email || ', blocking findings: ' || rv.blocking_count)
          from reviews rv join package_revisions r on r.id = rv.revision_id join packages pk on pk.id = r.package_id join users u on u.id = rv.reviewer_id
         where r.project_id = p.id and r.status = 'ready' and is_current_approver(p.id, p_actor) and not revision_out_of_date(r.id)
           and not exists (select 1 from decisions d where d.revision_id = r.id and d.gate = 1)
        union all
        -- approver: paused packages
        select jsonb_build_object('kind', 'paused', 'label', 'Paused: ' || pk.title, 'href', '/projects/' || p.id || '/packages/' || pk.id,
               'at', (select max(a.created_at) from authorizations a where a.package_id = pk.id), 'subject', pk.title, 'package', pk.title, 'detail', null)
          from packages pk
         where pk.project_id = p.id and is_current_approver(p.id, p_actor) and current_authorization(pk.id) = 'paused'
        union all
        -- reviewer: ready revisions the current approver contributed to, with no review yet (C-11)
        select jsonb_build_object('kind', 'review_needed', 'label', 'Review needed (approver contributed): ' || pk.title || ' — revision #' || r.rev,
               'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.ready_at,
               'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title, 'detail', 'the project approver contributed to it')
          from package_revisions r join packages pk on pk.id = r.package_id
         where r.project_id = p.id and r.status = 'ready' and not is_current_approver(p.id, p_actor) and not revision_out_of_date(r.id)   -- 0109
           and exists (select 1 from contributions c join approver_assignments aa on aa.user_id = c.human_id and aa.project_id = p.id and aa.effective_to is null
                        where c.revision_id = r.id)
           and not exists (select 1 from reviews rv where rv.revision_id = r.id)
        union all
        -- approver: latest submissions ready for a Gate 2 decision (current revision, no acceptance blocker, review present if required)
        select jsonb_build_object('kind', 'accept', 'label', 'Ready for your Gate 2 decision: ' || dl.title || ' — version ' || s.version,
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', s.created_at,
               'subject', dl.title || ' — version ' || s.version, 'package', pk.title, 'detail', null,
               'team_case', tc.c)   -- 0127 (REQ-TEAM-06): the case Gate 2 will apply
          from submissions s join deliveries dl on dl.id = s.delivery_id join packages pk on pk.id = s.package_id
          cross join lateral (select team_case(s.package_id)->>'case' as c) tc
         where s.project_id = p.id and is_current_approver(p.id, p_actor)
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
           and jsonb_array_length(acceptance_blockers(s.id)) = 0
           -- 0127 (REQ-TEAM-03): one person, the independent review of the exact version in place of the own-work review (0109)
           and case when tc.c = 'one' then independent_review_ok('delivery', s.id, s.content_sha256) is not null
                    else (not approver_contributed_to(s.id) or own_review_present(s.id)) end
        union all
        -- reviewer: latest submissions the approver contributed to, with no review yet (C-11 at Gate 2)
        select jsonb_build_object('kind', 'delivery_review_needed', 'label', 'Delivery review needed (approver contributed): ' || dl.title || ' — version ' || s.version,
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', s.created_at,
               'subject', dl.title || ' — version ' || s.version, 'package', pk.title, 'detail', 'the project approver contributed to it')
          from submissions s join deliveries dl on dl.id = s.delivery_id join packages pk on pk.id = s.package_id
         where s.project_id = p.id and not is_current_approver(p.id, p_actor)
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
           and approver_contributed_to(s.id)
           and not own_review_present(s.id)   -- 0109
        union all
        -- evidence reviewer: latest undecided submissions this actor may assess with a criterion not yet assessed (0084, AC-47)
        select jsonb_build_object('kind', 'assess', 'label', 'Awaiting your assessment (' || ua.n || ' of ' || cardinality(revision_criteria(s.revision_id))
               || ' criteria not assessed): ' || dl.title || ' — version ' || s.version,
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', s.created_at,
               'subject', dl.title || ' — version ' || s.version, 'package', pk.title,
               'detail', ua.n || ' of ' || cardinality(revision_criteria(s.revision_id)) || ' criteria not assessed')
          from submissions s join deliveries dl on dl.id = s.delivery_id join packages pk on pk.id = s.package_id
          cross join lateral (select count(*)::integer as n from unnest(revision_criteria(s.revision_id)) c
                               where not exists (select 1 from assessments a where a.submission_id = s.id and a.criterion_id = c)) ua
         -- 0126 (REQ-J01-05, REQ-TEAM-04): on a one-person package the approver records them; assessment_refusal applies the case
         where s.project_id = p.id and (is_current_evidence_reviewer(p.id, p_actor) or team_case(s.package_id)->>'case' = 'one')
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
           and assessment_refusal(s.id, p_actor) is null and ua.n > 0
        union all
        -- evidence reviewer: runs the latest version of a delivery names while that version has no Gate 2 decision and no proof that
        -- counts (0141), offered as proof_offered says; the item opens that delivery page (0107, REQ-J05-08, AC-61)
        select jsonb_build_object('kind', 'proof', 'label', 'Run awaiting a proof: ' || rm.kind || ' run ' || left(rm.id::text, 8)
               || coalesce(' for ' || rm.output_commit, '') || ' — ' || nd.title || ' — version ' || nd.version,
               'href', '/projects/' || p.id || '/packages/' || nd.package_id || '/deliveries/' || nd.delivery_id, 'at', rm.created_at,
               'subject', nd.title || ' — version ' || nd.version, 'package', (select x.title from packages x where x.id = nd.package_id),
               'detail', rm.kind || ' run ' || left(rm.id::text, 8) || coalesce(' for ' || rm.output_commit, ''))
          from run_manifests rm
          cross join lateral (select s.id as submission_id, s.package_id, s.delivery_id, s.version, dl.title
                                from submission_runs sr join submissions s on s.id = sr.submission_id join deliveries dl on dl.id = s.delivery_id
                               where sr.run_manifest_id = rm.id
                                 and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
                                 and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
                                 -- review round 4 H-1: the newest such version for which proof_offered offers the proof, so a run named
                                 -- by two deliveries still yields the item of the one that awaits it
                                 and proof_offered(rm.id, s.id, p_actor)
                               order by s.created_at desc limit 1) nd
         -- 0126 (REQ-J01-05, REQ-TEAM-04), 0130 (state audit M-1): who may prove is record_proof's rule (proof_write_rule), which
         -- proof_offered asks; the proof awaited, in every case, is the one counted_proof counts (0141)
         where rm.project_id = p.id
           -- 0141 (T-TEAM01-12, DEC-335 answer 12): offered while that version has no proof that counts, by proof_offered (in nd), the
           -- function delivery_view's can_prove calls
        union all
        -- submitter: the latest assessment of each criterion on the latest undecided version of their deliveries (0084, AC-47)
        select jsonb_build_object('kind', 'assessment', 'label', 'Assessment on ' || dl.title || ' — version ' || s.version || ', ' || a.criterion_id || ': '
               || replace(a.verdict, '_', ' ') || ' — ' || left(a.rationale, 120),
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', a.created_at,
               'subject', dl.title || ' — version ' || s.version, 'package', pk.title,
               'detail', a.criterion_id || ': ' || replace(a.verdict, '_', ' ') || ' — ' || left(a.rationale, 120))
          from submissions s join deliveries dl on dl.id = s.delivery_id join packages pk on pk.id = s.package_id
          join lateral (select distinct on (x.criterion_id) x.* from assessments x where x.submission_id = s.id order by x.criterion_id, x.version desc) a on true
         where s.project_id = p.id and s.submitter_id = p_actor
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
        union all
        -- submitter: findings on the latest undecided version of their deliveries, with their status (0084, AC-47)
        select jsonb_build_object('kind', 'finding', 'label', 'Finding F-' || f.seq || ' (' || replace(f.severity, '_', '-') || ', ' || finding_status(f.id) || ') on '
               || dl.title || ' — version ' || s.version || ': ' || left(f.text, 120),
               'href', '/projects/' || p.id || '/packages/' || s.package_id || '/deliveries/' || dl.id, 'at', f.created_at,
               'subject', dl.title || ' — version ' || s.version, 'package', pk.title,
               'detail', 'F-' || f.seq || ', ' || replace(f.severity, '_', '-') || ', ' || finding_status(f.id) || ': ' || left(f.text, 120))
          from submissions s join deliveries dl on dl.id = s.delivery_id join packages pk on pk.id = s.package_id join findings f on f.submission_id = s.id
         where s.project_id = p.id and s.submitter_id = p_actor
           and s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)
           and not exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2)
        union all
        -- member: the current open question of each open conversation they started
        select jsonb_build_object('kind', 'question', 'label', 'Open question: ' || left(q.text, 120),
               'href', '/projects/' || p.id || '/discovery/' || cv.id, 'at', q.created_at,
               'subject', (select d.title from drafts d where d.id = cv.draft_id), 'package', null, 'detail', left(q.text, 120))
          from conversations cv
          join lateral (select * from questions q where q.conversation_id = cv.id and q.status = 'open' order by q.seq limit 1) q on true
         where cv.project_id = p.id and cv.status = 'open' and cv.created_by = p_actor
        union all
        -- member: conflict versions they authored that no later save of theirs on that draft has reconciled
        select jsonb_build_object('kind', 'conflict', 'label', 'Save conflict to reconcile: ' || d.title,
               'href', '/projects/' || p.id || '/drafts/' || d.id, 'at', dv.created_at, 'subject', d.title, 'package', null, 'detail', null)
          from draft_versions dv join drafts d on d.id = dv.draft_id
         where dv.project_id = p.id and dv.kind = 'conflict' and dv.created_by = p_actor
           and not exists (select 1 from draft_versions a where a.draft_id = dv.draft_id and a.kind = 'accepted'
                            and a.created_by = p_actor and a.created_at > dv.created_at)
        union all
        -- member: proposals not yet applied (theirs, or in conversations they started)
        select jsonb_build_object('kind', 'proposal', 'label', 'Proposal not applied (' || pr.status || ')',
               'href', '/projects/' || p.id || '/discovery/' || pr.conversation_id, 'at', pr.created_at,
               'subject', (select d.title from drafts d where d.id = cv.draft_id), 'package', null, 'detail', pr.status)
          from proposals pr join conversations cv on cv.id = pr.conversation_id
         where pr.project_id = p.id and pr.status in ('proposed', 'conflicted')
           and (pr.created_by = p_actor or cv.created_by = p_actor)
        union all
        -- member: readiness blockers on draft revisions they created or contributed to
        select jsonb_build_object('kind', 'blockers', 'label', 'Readiness blockers (' || jsonb_array_length(readiness_blockers(r.content, r.id)) || '): '
               || pk.title || ' — revision #' || r.rev,
               'href', '/projects/' || p.id || '/packages/' || pk.id || '/revisions/' || r.id, 'at', r.created_at,
               'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title,
               'detail', jsonb_array_length(readiness_blockers(r.content, r.id)) || ' readiness blocker' || case when jsonb_array_length(readiness_blockers(r.content, r.id)) = 1 then '' else 's' end)
          from package_revisions r join packages pk on pk.id = r.package_id
         where r.project_id = p.id and r.status = 'draft' and not revision_out_of_date(r.id)   -- 0109
           and (r.created_by = p_actor or exists (select 1 from contributions c where c.revision_id = r.id and c.human_id = p_actor))
           and jsonb_array_length(readiness_blockers(r.content, r.id)) > 0
      ) items), '[]'::jsonb),
      -- member (REQ-J01-06, 0112): each package whose external work is allowed and whose current approved revision has no delivery yet,
      -- as work to hand off or deliver; a separate list, so the items above are as they were
      'in_progress', coalesce((select jsonb_agg(jsonb_build_object('kind', 'deliver', 'label', 'Approved, no delivery yet: ' || pk.title || ' — revision #' || r.rev,
               'href', '/projects/' || p.id || '/packages/' || pk.id,
               'at', (select max(d.decided_at) from decisions d where d.revision_id = r.id and d.gate = 1),
               'subject', pk.title || ' — revision #' || r.rev, 'package', pk.title, 'detail', null,
               -- 0136 (REQ-DAY-03, T-DAY01-01): the latest handoff export and progress report of the package, or null
               'handoff', (select jsonb_build_object('at', h.created_at, 'by', (select email from users where id = h.created_by))
                             from handoffs h where h.package_id = pk.id order by h.created_at desc, h.id desc limit 1),
               'progress', (select jsonb_build_object('status', pr.status, 'at', pr.created_at, 'by', (select email from users where id = pr.created_by))
                             from progress_reports pr where pr.package_id = pk.id order by pr.created_at desc, pr.id desc limit 1)) order by pk.title)
          from packages pk join package_revisions r on r.id = pk.current_approved_revision
         where pk.project_id = p.id and current_authorization(pk.id) = 'active'
           and not exists (select 1 from submissions s where s.package_id = pk.id and s.revision_id = pk.current_approved_revision)), '[]'::jsonb),
      -- each last action links to the record it acted on (0084, REQ-J01-05)
      'recent', coalesce((select jsonb_agg(jsonb_build_object('operation', l.operation, 'at', l.created_at, 'href', record_href(p.id, l.response)) order by l.created_at desc)
                 from (select operation, created_at, response from request_log
                        where actor_id = p_actor and project_id = p.id order by created_at desc limit 5) l), '[]'::jsonb)
    ) as item
    from projects p
    where is_current_member(p.id, p_actor)
  ) s;
  -- revision v0.26.8 (REQ-GOD-09, REQ-J01-06): each GOD act that waits for this person's approval, an SDD item: a directed act only
  -- while its token is valid, and a person holder's own proposed act. The item names the operation and the subject, not a project,
  -- and links to the statement
  select coalesce(jsonb_agg(jsonb_build_object('kind', 'god_act', 'label', 'Approve or cancel the override act: ' || x.subject,
                  'href', '/god/acts/' || x.id, 'at', x.created_at, 'subject', x.subject, 'package', null, 'detail', null)
                  order by x.created_at, x.id), '[]'::jsonb)
    into v_god
    from (select a.id, a.created_at,
                 replace(a.operation, '_', ' ') || ' on ' || coalesce(god_kind_names() ->> a.subject_kind,
                   case when a.subject_kind = 'job_route' then 'a scheduled job' else a.subject_kind end)
                 -- the subject itself: a project by its name, a person by their address, any other record by its id
                 || ' ' || coalesce(case a.subject_kind when 'projects' then (select p.name from projects p where p.id::text = a.subject_id)
                                                        when 'users' then (select u.email from users u where u.id::text = a.subject_id) end,
                                    a.subject_id) as subject
            from god_acts a
           where a.state = 'proposed' and god_act_awaits(a, p_actor)) x;   -- the function that can_approve uses (audit M-2)
  else
    v_projects := '[]'::jsonb;
  end if;

  -- S (organization admin): signed-in users not yet admitted. Administration data only — no project content (§3).
  if is_org_admin(p_actor) then
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'admission', 'label', 'Signed in, not yet admitted: ' || email, 'at', created_at,
                    'subject', email, 'package', null, 'detail', null)
                    order by created_at), '[]'::jsonb)
      into v_admission from users where kind = 'person' and admitted_at is null;
  else
    v_admission := '[]'::jsonb;
  end if;

  return jsonb_build_object('projects', v_projects, 'admission', v_admission, 'god_acts', v_god);
end $function$;

CREATE OR REPLACE FUNCTION public.approve_god_act(p_act uuid, p_statement_sha256 text, p_actor uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_resp jsonb; a god_acts; op record; v_approver uuid; v_applied jsonb; v_sha text; v_input jsonb; v_state text;
begin
  perform set_config('cyberos.god_act_fn', 'approve_god_act', true);   -- the act function of this transaction (N6, P3)
  v_resp := replay(p_request_id, 'approve_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));      -- the GOD record's lock first (ADR-016 point 3)
  select * into a from god_acts where id = p_act for update;
  if not found then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  v_approver := coalesce(a.directing_user_id, a.holder);
  -- not the act's holder, approver or S: nothing disclosed (DEC-160), the code in the message only (revision v0.26.7, DEC-399)
  if p_actor is null or (p_actor is distinct from v_approver and p_actor is distinct from a.holder and not is_org_admin(p_actor)) then
    raise exception 'ERR_NOT_FOUND: [god:not_act_party] Only a GOD act''s holder, its approver and the organization owner see the act.' using errcode = 'P0002';
  end if;
  if a.state <> 'proposed' then
    raise exception 'ERR_CONFLICT: [god:act_not_proposed] Only a proposed GOD act is approved or cancelled. Detail: this GOD act is %; only a proposed act is approved', a.state using errcode = 'P0001';
  end if;
  if p_actor is distinct from v_approver or not is_admitted(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:statement_not_approved] A GOD act runs only once its approver approves the statement of the risks, naming that statement''s fingerprint. Its approver approves it, signed in themselves.' using errcode = 'P0001';
  end if;
  if p_statement_sha256 is distinct from a.statement_sha256 then
    raise exception 'ERR_UNPROCESSABLE: [god:statement_not_approved] A GOD act runs only once its approver approves the statement of the risks, naming that statement''s fingerprint. The fingerprint named is not this statement''s.' using errcode = 'P0001';
  end if;
  -- a directed act's token is valid at the approval too (revision v0.26.8): refused, the act stays proposed, and the organization owner
  -- may cancel it. The GOD record's lock, held here, serializes this check with a revocation, an end of admission and a change of
  -- the identity's answerable person
  if a.direction_token is not null then
    v_state := direction_token_state(a.direction_token);
    if v_state is distinct from 'valid' then
      raise exception 'ERR_FORBIDDEN: [god:direction_missing] An act of an agent that does not run unattended needs a valid direction token a signed-in person created for this session. Detail: the direction token is %', v_state using errcode = 'P0001';
    end if;
  end if;
  -- during an open window an act not naming core:maintenance is refused, writing nothing and leaving it proposed (DEC-387)
  if not ('core:maintenance' = any(a.rule_codes)) then perform maintenance_guard(); end if;
  select * into op from god_operations() o where o.name = a.operation;
  -- the subject's row, after the GOD record's lock and the act's (review round 1, M1): FOR UPDATE for a delete, FOR NO KEY UPDATE
  -- for any other operation (review rounds 2, M-A, and 3, L1 and M3); the installation and a job route are no row
  if a.subject_kind not in ('installation', 'job_route') then
    execute format('select 1 from public.%I where id = $1 for ' || case when op.change = 'delete' then 'update' else 'no key update' end,
                   a.subject_kind) using a.subject_id::uuid;
  end if;
  -- the operation's input as it is now: a record it depends on changed since the proposal makes the act stale (DEC-385 S2)
  v_input := god_operation_input(a.operation, a.args, a.subject_id);
  v_sha := god_act_subject_sha256(a.operation, a.subject_kind, a.subject_id, v_input);
  -- the holding, the subject, the operation's input and the statement as they are now (spec section 6, REQ-GOD-05): changed since
  -- the statement, the act is stale and nothing else changes (review rounds 3, M1 and M3, and 4, M-1)
  -- the holding from god_act_approval_state, the function that can_approve and My work use (review round 1, L-1). After the
  -- refusals above, its state is holding_changed or waits; any state but waits makes the act stale
  if god_act_approval_state(a, p_actor) <> 'waits' or v_sha is null or v_sha is distinct from a.subject_sha256
     or v_input is distinct from a.operation_input
     or god_not_owner_cause(a.operation, a.subject_kind, a.subject_id, a.args) is not null   -- came under who is S since the proposal (DEC-370)
     or god_statement(a.holder, a.operation, a.rule_codes, a.subject_kind, a.subject_id, v_sha, a.args,
                      a.directing_user_id, a.unattended, v_input) is distinct from a.statement then
    update god_acts set state = 'stale', decided_at = now() where id = p_act;
    return god_act_fn_done(god_log_and_return(p_request_id, 'approve_god_act', p_actor, jsonb_build_object('status', 'stale', 'act_id', p_act,
      'state', 'stale', 'reason', 'statement_stale')));
  end if;
  v_applied := god_apply_act(p_act, p_actor, null);
  perform god_log_and_return(p_request_id, 'approve_god_act', p_actor, v_applied - 'result');   -- the operation's result only in this answer
  return god_act_fn_done(v_applied);
end $function$;
