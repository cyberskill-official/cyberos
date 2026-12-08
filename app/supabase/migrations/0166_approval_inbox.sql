-- CyberOS SDD - schema v0, part 166: the approval inbox, its requests and its grant records (T-AGT01-02).
-- Sources: spec SPEC v0.23 §31 REQ-INB-01 to REQ-INB-04; SPEC v0.28 REQ-INB-02 and REQ-INB-04 for the dangerous merge; AC-INB-01;
-- AC-91; ADR-019 points 2, 3 and 6; plan §29 and §6 rows INB-01 and 91, the inbox's part; DEC-248. DEC-456 gives the kind
-- acceptance, the stale dangerous merge and the change to the constitution; revision v0.27.3 writes its answers into ADR-019
-- points 2 and 3 and into T-AGT01-02.
-- The number is provisional. The merge takes the next free number (tasks §36).
-- Security-sensitive (access rules): review it at high effort. A change of this file is a dangerous change (governed_paths.py
-- GRANT_MIGRATION; REQ-MERGE-01).
--
-- approval_requests  one row for each request (ADR-019 point 2). Its kind and state are agents.ts's REQUEST_KINDS and
--                    REQUEST_STATES. Only the functions of this file write it. No client role and not the service role
--                    holds a privilege on it.
-- request_grants     one row for each grant or decline that grant_request and decline_request write (ADR-019 point 3).
--                    Append-only: triggers refuse an update, a delete and a truncate (forbid_change, forbid_truncate). A
--                    correction is a new row that cites a row of the same request (`corrects`). No function writes a
--                    correction yet.
-- subject            the subject of each kind and its digest (ADR-019 point 3; request_subject_sha256):
--                    gate1 {revision}: the revision's content digest. gate2 and acceptance {submission}: the delivery
--                    version's content digest. god_act {act}: the act's subject digest. dangerous_merge {repository,
--                    pull_request, head_sha}: the head commit's SHA, head_sha. approved_text_change {path, sha256, constitution?}: the
--                    file's SHA-256. spending {amount_usd, ...}, db_push, tag_release, open_choice, refused_action: the
--                    SHA-256 of the canonical form of the subject (god_canonical_json). raise_request stores each uuid
--                    in its canonical text form and the repository in lower case.
--                    Limit: for dangerous_merge and approved_text_change the digest is a field of the subject. The
--                    database cannot read the current head or file, so request_state never finds these two kinds
--                    stale. A new dangerous_merge request makes the earlier ones stale (DEC-456 Q2). Migration 0167 limits
--                    this to the same raiser's requests (revision v0.27.4, DEC-459 (1)), and a new approved_text_change
--                    request makes stale the same raiser's earlier ones for the same project and path (Q5).
-- request_state      the one derived state (DEC-248 clause 2): a pending request whose subject's current digest differs
--                    from its digest is `stale`. A pending request whose raiser can no longer raise it is `stale` too:
--                    an agent account that is not current, a person who is not admitted, or a raiser who is no longer a
--                    current member of the request's project. Else it is the stored state. The views, withdraw_request
--                    and request_decide call it.
-- the raiser's stale mark
--                    When a raiser stops passing the checks, triggers write the stale mark on its pending requests in the
--                    same transaction, so a request does not turn pending again when the facts come back: the end of an
--                    admission (users.admitted_at), the end of a membership (memberships.effective_to, for that project), the
--                    retirement of an identity, and the end of an agent account's credential.
--                    The credential's trigger is a constraint trigger, deferred to the commit. rotate_service_credential
--                    ends the old credential before it adds the new one, so at the commit the account is current and a
--                    rotation leaves its requests pending. A credential that had expired before it ended makes the requests
--                    stale: the account was not current from the expiry, and a rotation does not make them pending again.
--                    Limit: an agent account's credential that expires has no writer. request_state reads the request stale
--                    from that time, and request_decide records the stale mark when a grant or decline finds it.
--                    Revision v0.27.4 (Q7) writes the raiser cause of stale into REQ-INB-03, so this is no longer an
--                    open item.
-- who_grants         the one function that names the person who grants or declines a request (REQ-INB-04):
--                    gate1, gate2 and acceptance: the project's designated approver (DEC-456).
--                    god_act: the act's approver.
--                    spending, db_push, tag_release and dangerous_merge: S.
--                    approved_text_change: S when the subject marks a change to the constitution (DEC-456). Else the
--                    project's approver. raise_request refuses the path sdd/constitution.md, in its one spelling, without
--                    the mark, so a raiser cannot send a change to the constitution to the project's approver.
--                    open_choice and refused_action: the project's approver.
--                    S for the last three kinds when the request names no project.
--                    It names only a person, never an agent or service identity.
-- raise_request      open to an admitted person and to a current agent account. A request that names a project needs a
--                    current member of it. A god_act request needs a party to the act: its holder, the person directing
--                    it, or S. For an act on a project the party must also be a member (ADR-019 point 2).
--                    A request whose act is already recorded is closed at once, as its trigger closes it.
--                    The raise takes its locks in this order:
--                    1. the raiser's users row FOR KEY SHARE, before the admission check;
--                    2. a share lock on the act's record: for gate1, gate2 and acceptance the package, which each gate act
--                       locks for update; for god_act the god_acts row. So an act and a raise on the same subject run one
--                       after the other, and the second sees the first;
--                    3. the project's row FOR KEY SHARE, before the membership check.
--                    end_admission locks the users row FOR UPDATE. remove_member and remove_member_by_owner lock the
--                    project FOR UPDATE. So an end of the admission or of the membership comes fully before the raise or
--                    after it, and after it its trigger marks the new request stale.
--                    end_admission locks its projects FOR NO KEY UPDATE before the users row. FOR NO KEY UPDATE does not
--                    conflict with FOR KEY SHARE. So the two orders do not deadlock.
--                    Only a current agent account raises a dangerous_merge request (REQ-INB-02: its runner). A person
--                    gets 403 [core:merge_request_not_agent] before the subject's shape is read. The code is a fact,
--                    declared not a rule (god_not_a_rule_codes()): no GOD act sets it aside.
--                    A new dangerous_merge request makes each earlier pending dangerous_merge request for the same
--                    repository and pull request stale, in the same transaction (DEC-456 Q2; ADR-019 point 2 as revision
--                    v0.27.3 writes it). First it takes a transaction advisory lock on the repository and the pull
--                    request, so one raise for a pull request runs at a time.
-- withdraw_request   the raiser withdraws its own pending request.
-- grant_request, decline_request
--                    approvals (REQ-CH-06, ADR-017 point 4). Each takes p_channel last. Each refuses each channel but
--                    session first, [channel:approval_needs_session]. Then each tells a person who is not a party that
--                    the request does not exist. Each refuses a party who is not the person who_grants names
--                    [agent:not_request_granter]. It always refuses an agent account, and the raiser of the request,
--                    a person included: the raiser withdraws its request. The inbox does not list a request to its raiser.
--                    Migration 0167 refuses the raiser with agent:request_own_grant, after the who_grants check (Q6).
--                    A request that is not pending stays unchanged.
--                    grant_request never grants a request of an act kind: its act grants it, on the act's own screen.
--                    A stale request gets the stale mark. grant_request then refuses it [agent:request_stale], and
--                    decline_request leaves it unchanged.
--                    decline_request declines a request of any kind, an act kind included, with a decline record. It
--                    writes no verdict.
--                    No GOD act runs them: they are declared outside god_operations(). How a used GOD act sets aside
--                    their codes is open (agt01-inbox-setaside; revision v0.27.4 Q10). No GOD act ever sets aside
--                    agent:request_stale (REQ-INB-03): god_never_set_aside() holds it.
-- requests_view      the actor's inbox and raised lists. A closed request stays in the inbox of the person who decided it.
-- request_view       one request, for its raiser, the person who_grants names, and the person who decided it.
-- requests_waiting   the number of requests that wait for the actor, for the email notice (REQ-INB-05).
-- the act triggers   A Gate 1 approval closes the pending gate1 requests of the same revision and digest. A Gate 2
--                    acceptance closes the gate2 and acceptance requests of the same submission and digest (DEC-456 Q1).
--                    An applied GOD act grants its god_act requests. A cancelled act declines them. A stale act makes
--                    them stale. These write no grant record: the act's own record is the grant (ADR-019 point 3).
-- codes              god_rule_texts() adds three agent: codes of agents.ts (ADR-019 point 6). god_not_a_rule_codes() adds
--                    core:merge_request_not_agent.
--                    god_never_set_aside() adds agent:request_stale (REQ-INB-03). propose_god_act's list of
--                    the approval functions adds grant_request and decline_request (channels.ts APPROVAL_FUNCTIONS).
--                    god_owner_record_kinds() adds the two tables: no GOD act changes or deletes them. god_kind_names()
--                    names them.
-- Privileges: no new function has EXECUTE for PUBLIC, anon or authenticated. The route functions have EXECUTE for service_role.

create table approval_requests (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('gate1', 'gate2', 'acceptance', 'god_act', 'spending', 'db_push', 'tag_release',
                                     'approved_text_change', 'open_choice', 'refused_action', 'dangerous_merge')),
  project_id uuid references projects(id),
  subject jsonb not null check (jsonb_typeof(subject) = 'object'),
  subject_sha256 text not null check (subject_sha256 ~ '^[0-9a-f]{40}$' or subject_sha256 ~ '^[0-9a-f]{64}$'),
  reason text not null check (length(btrim(reason)) between 1 and 4000),
  if_granted text not null check (length(btrim(if_granted)) between 1 and 4000),
  if_declined text not null check (length(btrim(if_declined)) between 1 and 4000),
  raised_by uuid not null references users(id),
  raised_at timestamptz not null default now(),
  state text not null default 'pending' check (state in ('pending', 'granted', 'declined', 'withdrawn', 'stale')),
  closed_at timestamptz,
  constraint approval_requests_closed check ((state = 'pending') = (closed_at is null))
);
create index approval_requests_pending on approval_requests (kind, state) where state = 'pending';
alter table approval_requests enable row level security;
revoke all on approval_requests from public, anon, authenticated, service_role;

create table request_grants (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references approval_requests(id),
  decision text not null check (decision in ('granted', 'declined')),
  person uuid not null references users(id),
  at timestamptz not null default now(),
  corrects uuid,
  unique (request_id, id),
  -- a correction cites a grant or decline of the same request
  foreign key (request_id, corrects) references request_grants (request_id, id)
);
create unique index request_grants_one_first on request_grants (request_id) where corrects is null;
alter table request_grants enable row level security;
revoke all on request_grants from public, anon, authenticated, service_role;
create trigger request_grants_immutable before update or delete on request_grants for each row execute function forbid_change();
create trigger request_grants_no_truncate before truncate on request_grants for each statement execute function forbid_truncate();

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the subject's current digest, by kind (ADR-019 point 3); null when the subject's record no longer exists
create function request_subject_sha256(p_kind text, p_subject jsonb) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if p_kind = 'gate1' then
    return (select content_sha256 from package_revisions where id = try_uuid(p_subject->>'revision'));
  elsif p_kind in ('gate2', 'acceptance') then
    return (select content_sha256 from submissions where id = try_uuid(p_subject->>'submission'));
  elsif p_kind = 'god_act' then
    return (select subject_sha256 from god_acts where id = try_uuid(p_subject->>'act'));
  elsif p_kind = 'dangerous_merge' then
    return p_subject->>'head_sha';
  elsif p_kind = 'approved_text_change' then
    return p_subject->>'sha256';
  end if;
  return encode(sha256(convert_to(god_canonical_json(p_subject), 'UTF8')), 'hex');
end $$;
revoke execute on function request_subject_sha256(text, jsonb) from public, anon, authenticated, service_role;

-- the one derived state (DEC-248 clause 2)
create function request_state(r approval_requests) returns text
language sql stable security definer set search_path = public as $$
  -- stale also when its raiser no longer passes the checks a new request passes
  select case when r.state = 'pending' and (request_subject_sha256(r.kind, r.subject) is distinct from r.subject_sha256
                or not (is_admitted(r.raised_by) or agent_account_current(r.raised_by))
                or (r.project_id is not null and not is_current_member(r.project_id, r.raised_by))) then 'stale'
              else r.state end
$$;
revoke execute on function request_state(approval_requests) from public, anon, authenticated, service_role;

-- the project's designated approver, a current member (is_current_approver); null when there is none
create function request_project_approver(p_project uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select a.user_id from approver_assignments a
   where a.project_id = p_project and a.effective_to is null and is_current_approver(p_project, a.user_id)
   order by a.effective_from desc limit 1
$$;
revoke execute on function request_project_approver(uuid) from public, anon, authenticated, service_role;

-- who grants or declines a request (REQ-INB-04; DEC-456): a person, never an agent or service identity; null when no one does
create function who_grants(p_request uuid) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare r approval_requests; v uuid; v_owner uuid;
begin
  select * into r from approval_requests where id = p_request;
  if not found then return null; end if;
  select o.user_id into v_owner from org_admins o where o.effective_to is null order by o.effective_from desc limit 1;
  if r.kind in ('gate1', 'gate2', 'acceptance') then
    v := request_project_approver(r.project_id);
  elsif r.kind = 'god_act' then
    select coalesce(a.directing_user_id, a.holder) into v from god_acts a
     where a.id = try_uuid(r.subject->>'act') and not a.unattended;
  elsif r.kind in ('spending', 'db_push', 'tag_release', 'dangerous_merge') then
    v := v_owner;
  elsif r.kind = 'approved_text_change' and coalesce((r.subject->'constitution') = 'true'::jsonb, false) then
    v := v_owner;   -- a change to the constitution (DEC-456 Q3)
  elsif r.project_id is not null then
    v := request_project_approver(r.project_id);
  else
    v := v_owner;
  end if;
  if v is null or not is_admitted(v) or not exists (select 1 from users where id = v and kind = 'person') then return null; end if;
  return v;
end $$;
revoke execute on function who_grants(uuid) from public, anon, authenticated, service_role;

-- a request as its raiser and its granter read it; package_id and delivery_id give the screen the link to a gate act's own screen
create function request_json(r approval_requests) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', r.id, 'kind', r.kind, 'project_id', r.project_id, 'subject', r.subject,
    'package_id', case when r.kind = 'gate1' then (select v.package_id from package_revisions v where v.id = try_uuid(r.subject->>'revision'))
                       when r.kind in ('gate2', 'acceptance') then (select s.package_id from submissions s where s.id = try_uuid(r.subject->>'submission')) end,
    'delivery_id', case when r.kind in ('gate2', 'acceptance') then (select s.delivery_id from submissions s where s.id = try_uuid(r.subject->>'submission')) end,
    'subject_sha256', r.subject_sha256, 'reason', r.reason, 'if_granted', r.if_granted, 'if_declined', r.if_declined,
    'raised_by', r.raised_by, 'raised_by_name', (select u.display_name from users u where u.id = r.raised_by),
    'raised_at', r.raised_at, 'state', request_state(r), 'closed_at', r.closed_at, 'granter', who_grants(r.id),
    'grants', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'decision', g.decision, 'person', g.person, 'at', g.at,
                                                            'corrects', g.corrects) order by g.at, g.id)
                          from request_grants g where g.request_id = r.id), '[]'::jsonb))
$$;
revoke execute on function request_json(approval_requests) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- raise a request: an admitted person or a current agent account (ADR-019 point 2)
create function raise_request(p_kind text, p_project uuid, p_subject jsonb, p_reason text, p_if_granted text, p_if_declined text,
  p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid := p_project; v_sha text; v_id uuid := gen_random_uuid(); v_stale integer := 0; r approval_requests;
  v_subject jsonb := p_subject; a god_acts; v_package uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'raise_request', p_actor); if v_resp is not null then return v_resp; end if;
  perform 1 from users where id = p_actor for key share;   -- before the admission check: the order of end_admission (0164)
  if p_actor is null or not (is_admitted(p_actor) or agent_account_current(p_actor)) then
    raise exception 'ERR_FORBIDDEN: [core:not_admitted] Only an admitted person does this: only an admitted person or a current agent account raises a request.' using errcode = 'P0001';
  end if;
  -- a runner under the agent account asks for its dangerous merge (REQ-INB-02): a person is refused before the subject is read
  if p_kind = 'dangerous_merge' and not agent_account_current(p_actor) then
    raise exception 'ERR_FORBIDDEN: [core:merge_request_not_agent] Only an agent account asks for a dangerous merge, for the pull request of its runner.' using errcode = 'P0001';
  end if;
  if p_kind is null or p_kind not in ('gate1', 'gate2', 'acceptance', 'god_act', 'spending', 'db_push', 'tag_release',
                                      'approved_text_change', 'open_choice', 'refused_action', 'dangerous_merge') then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the kind is not a request kind' using errcode = 'P0001';
  end if;
  if p_subject is null or jsonb_typeof(p_subject) <> 'object' or p_subject = '{}'::jsonb or octet_length(p_subject::text) > 16000 then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the subject is an object of at most 16000 bytes that names what the request is about' using errcode = 'P0001';
  end if;
  if coalesce(length(btrim(p_reason)), 0) not between 1 and 4000 or coalesce(length(btrim(p_if_granted)), 0) not between 1 and 4000
     or coalesce(length(btrim(p_if_declined)), 0) not between 1 and 4000 then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: give the reason and what happens if it is granted and if it is declined (1 to 4000 characters each)' using errcode = 'P0001';
  end if;
  -- the subject's shape by kind; for an act kind the project is the subject's
  if p_kind = 'gate1' then
    if p_subject - 'revision' <> '{}'::jsonb or try_uuid(p_subject->>'revision') is null then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a gate1 subject is {revision}' using errcode = 'P0001';
    end if;
    v_subject := jsonb_build_object('revision', (p_subject->>'revision')::uuid::text);   -- the canonical form the act triggers compare
    select project_id, package_id into v_project, v_package from package_revisions where id = (p_subject->>'revision')::uuid;
    if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist: no such revision' using errcode = 'P0002'; end if;
    perform 1 from packages where id = v_package for share;   -- after a Gate 1 act on the package, or before it
  elsif p_kind in ('gate2', 'acceptance') then
    if p_subject - 'submission' <> '{}'::jsonb or try_uuid(p_subject->>'submission') is null then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a gate2 or acceptance subject is {submission}' using errcode = 'P0001';
    end if;
    v_subject := jsonb_build_object('submission', (p_subject->>'submission')::uuid::text);
    select project_id, package_id into v_project, v_package from submissions where id = (p_subject->>'submission')::uuid;
    if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist: no such delivery version' using errcode = 'P0002'; end if;
    perform 1 from packages where id = v_package for share;   -- after a Gate 2 act on the package, or before it
  elsif p_kind = 'god_act' then
    if p_subject - 'act' <> '{}'::jsonb or try_uuid(p_subject->>'act') is null then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a god_act subject is {act}' using errcode = 'P0001';
    end if;
    v_subject := jsonb_build_object('act', (p_subject->>'act')::uuid::text);
    select * into a from god_acts where id = (p_subject->>'act')::uuid for share;   -- after a change of the act's state, or before it
    -- only a party to the act raises a request on it: its holder, the person directing it, or S; anyone else is told only that (DEC-160)
    if not found or not coalesce(p_actor = a.holder or p_actor = a.directing_user_id or is_org_admin(p_actor), false) then
      raise exception 'ERR_NOT_FOUND: [god:not_act_party] Only a GOD act''s holder, its approver and the organization owner see the act.' using errcode = 'P0002';
    end if;
    v_project := a.subject_project;
  elsif p_kind = 'dangerous_merge' then
    if p_subject - array['repository', 'pull_request', 'head_sha'] <> '{}'::jsonb
       or jsonb_typeof(p_subject->'repository') is distinct from 'string'
       or coalesce(length(btrim(p_subject->>'repository')), 0) not between 1 and 200
       or jsonb_typeof(p_subject->'pull_request') is distinct from 'number' or coalesce(p_subject->>'pull_request', '') !~ '^[1-9][0-9]{0,9}$'
       or coalesce(p_subject->>'head_sha', '') !~ '^([0-9a-f]{40}|[0-9a-f]{64})$' then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a dangerous_merge subject is {repository, pull_request, head_sha}, head_sha a commit SHA' using errcode = 'P0001';
    end if;
    -- one form of the repository's name, so a request for " Org/Repo" makes the requests for "org/repo" stale
    v_subject := jsonb_set(p_subject, '{repository}', to_jsonb(lower(btrim(p_subject->>'repository'))));
  elsif p_kind = 'approved_text_change' then
    if p_subject - array['path', 'sha256', 'constitution'] <> '{}'::jsonb
       or jsonb_typeof(p_subject->'path') is distinct from 'string'
       or coalesce(length(btrim(p_subject->>'path')), 0) not between 1 and 500 or coalesce(p_subject->>'sha256', '') !~ '^[0-9a-f]{64}$'
       or (p_subject ? 'constitution' and jsonb_typeof(p_subject->'constitution') is distinct from 'boolean')
       -- one form of the path: relative, with no space at an end, no empty, `.` or `..` part, no backslash and no control
       -- character; so the constitution's path has one spelling
       or p_subject->>'path' <> btrim(p_subject->>'path') or p_subject->>'path' !~ '^[^/\\[:cntrl:]]+(/[^/\\[:cntrl:]]+)*$'
       or p_subject->>'path' ~ '(^|/)\.\.?(/|$)'
       -- a change to sdd/constitution.md carries constitution: true, so who_grants names S (DEC-456 Q3): a raiser cannot send it
       -- to the project's approver. The mark is accepted on any other path: it only sends the request to S.
       or (lower(p_subject->>'path') = 'sdd/constitution.md' and (p_subject->'constitution') is distinct from 'true'::jsonb) then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: an approved_text_change subject is {path, sha256, constitution?}, the path relative with no . or .. part, and constitution true for sdd/constitution.md' using errcode = 'P0001';
    end if;
  elsif p_kind = 'spending' then
    if jsonb_typeof(p_subject->'amount_usd') is distinct from 'number' or (p_subject->>'amount_usd')::numeric <= 0 then
      raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a spending subject names amount_usd, above zero' using errcode = 'P0001';
    end if;
  end if;
  if p_kind in ('gate1', 'gate2', 'acceptance', 'god_act') and p_project is not null and p_project is distinct from v_project then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the project is the subject''s project' using errcode = 'P0001';
  end if;
  if v_project is not null then
    perform 1 from projects where id = v_project for key share;   -- before the membership check: remove_member locks it for update
    if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist: no such project' using errcode = 'P0002'; end if;
    if not is_current_member(v_project, p_actor) then
      raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002';
    end if;
  end if;
  v_sha := request_subject_sha256(p_kind, v_subject);
  if v_sha is null then raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: the subject has no digest' using errcode = 'P0002'; end if;
  if p_kind = 'dangerous_merge' then
    -- a new head for the same pull request: each earlier pending request for it is stale (DEC-456 Q2). The lock lets one call
    -- for a pull request run at a time, so the later call sees the request of the earlier call.
    perform pg_advisory_xact_lock(hashtextextended('inbox:merge:' || (v_subject->>'repository') || '#' || (v_subject->>'pull_request'), 0));
    update approval_requests set state = 'stale', closed_at = now()
     where kind = 'dangerous_merge' and state = 'pending'
       and subject->>'repository' = v_subject->>'repository' and subject->'pull_request' = v_subject->'pull_request';
    get diagnostics v_stale = row_count;
  end if;
  insert into approval_requests (id, kind, project_id, subject, subject_sha256, reason, if_granted, if_declined, raised_by)
  values (v_id, p_kind, v_project, v_subject, v_sha, btrim(p_reason), btrim(p_if_granted), btrim(p_if_declined), p_actor)
  returning * into r;
  -- an act that is already recorded closes its request at once, as its trigger would (ADR-019 point 3): the inbox shows no stop
  -- that is gone
  if (p_kind = 'gate1' and exists (select 1 from decisions d where d.gate = 1 and d.verdict = 'approve'
                                    and d.revision_id = (v_subject->>'revision')::uuid and d.subject_sha256 = v_sha))
     or (p_kind in ('gate2', 'acceptance') and exists (select 1 from decisions d where d.gate = 2 and d.verdict = 'accept'
                                    and d.submission_id = (v_subject->>'submission')::uuid and d.subject_sha256 = v_sha)) then
    update approval_requests set state = case when request_state(r) = 'stale' then 'stale' else 'granted' end, closed_at = now()
     where id = v_id returning * into r;
  elsif p_kind = 'god_act' and a.state in ('applied', 'cancelled', 'stale') then
    update approval_requests set state = case when request_state(r) = 'stale' then 'stale'
                                              else case a.state when 'applied' then 'granted' when 'cancelled' then 'declined' else 'stale' end end,
                                 closed_at = now() where id = v_id returning * into r;
  end if;
  return log_and_return(p_request_id, 'raise_request', p_actor,
    jsonb_build_object('status', 'raised', 'request', request_json(r), 'made_stale', v_stale));
end $$;
revoke execute on function raise_request(text, uuid, jsonb, text, text, text, uuid, uuid) from public, anon, authenticated;
grant execute on function raise_request(text, uuid, jsonb, text, text, text, uuid, uuid) to service_role;

-- the raiser withdraws its own pending request (REQ-INB-03)
create function withdraw_request(p_request uuid, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; r approval_requests;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'withdraw_request', p_actor); if v_resp is not null then return v_resp; end if;
  select * into r from approval_requests where id = p_request for update;
  if not found or p_actor is null or r.raised_by <> p_actor then
    raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such request of yours' using errcode = 'P0002';
  end if;
  if request_state(r) <> 'pending' then   -- the derived state (DEC-248 clause 2): a stale request is recorded stale, not withdrawn
    if r.state = 'pending' then update approval_requests set state = 'stale', closed_at = now() where id = p_request returning * into r; end if;
    return log_and_return(p_request_id, 'withdraw_request', p_actor, jsonb_build_object('status', 'unchanged', 'request', request_json(r)));
  end if;
  update approval_requests set state = 'withdrawn', closed_at = now() where id = p_request returning * into r;
  return log_and_return(p_request_id, 'withdraw_request', p_actor, jsonb_build_object('status', 'withdrawn', 'request', request_json(r)));
end $$;
revoke execute on function withdraw_request(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function withdraw_request(uuid, uuid, uuid) to service_role;

-- grant or decline (ADR-019 point 3): one function, so both pass the same guard (DEC-248 clause 3)
create function request_decide(p_request uuid, p_decision text, p_actor uuid, p_request_id uuid, p_op text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; r approval_requests; v_state text; v_grant uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, p_op, p_actor); if v_resp is not null then return v_resp; end if;
  select * into r from approval_requests where id = p_request for update;
  -- a person who is not a party is told only that no such request exists, as request_view tells them (DEC-160)
  if not found or p_actor is null or (r.raised_by <> p_actor and who_grants(p_request) is distinct from p_actor) then
    raise exception 'ERR_NOT_FOUND: [core:record_missing] The record named does not exist: no such request' using errcode = 'P0002';
  end if;
  -- the raiser never grants or declines its own request, a person included: the raiser withdraws it
  if r.raised_by = p_actor or who_grants(p_request) is distinct from p_actor or not exists (select 1 from users where id = p_actor and kind = 'person') then
    raise exception 'ERR_FORBIDDEN: [agent:not_request_granter] This is refused because only the person the rule names grants or declines this request. An agent account never grants or declines a request.' using errcode = 'P0001';
  end if;
  if r.state <> 'pending' then   -- granted, declined, withdrawn or recorded stale: nothing changes
    return log_and_return(p_request_id, p_op, p_actor, jsonb_build_object('status', 'unchanged', 'request', request_json(r)));
  end if;
  if p_decision = 'granted' and r.kind in ('gate1', 'gate2', 'acceptance', 'god_act') then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: a request of this kind is granted by its own act, on its own screen' using errcode = 'P0001';
  end if;
  v_state := request_state(r);
  if v_state = 'stale' then
    -- The subject changed. Commit the stale mark, then answer: a grant is refused (REQ-INB-03), a decline changes nothing more.
    update approval_requests set state = 'stale', closed_at = now() where id = p_request returning * into r;
    if p_decision = 'granted' then
      return log_and_return(p_request_id, p_op, p_actor, jsonb_build_object('status', 'refused', 'reason', 'agent:request_stale', 'request', request_json(r)));
    end if;
    return log_and_return(p_request_id, p_op, p_actor, jsonb_build_object('status', 'unchanged', 'request', request_json(r)));
  end if;
  insert into request_grants (request_id, decision, person) values (p_request, p_decision, p_actor) returning id into v_grant;
  update approval_requests set state = p_decision, closed_at = now() where id = p_request returning * into r;
  return log_and_return(p_request_id, p_op, p_actor, jsonb_build_object('status', p_decision, 'grant_id', v_grant, 'request', request_json(r)));
end $$;
revoke execute on function request_decide(uuid, text, uuid, uuid, text) from public, anon, authenticated, service_role;

create function grant_request(p_request uuid, p_actor uuid, p_request_id uuid, p_channel text default 'session') returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  return request_decide(p_request, 'granted', p_actor, p_request_id, 'grant_request');
end $$;
revoke execute on function grant_request(uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function grant_request(uuid, uuid, uuid, text) to service_role;

create function decline_request(p_request uuid, p_actor uuid, p_request_id uuid, p_channel text default 'session') returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  return request_decide(p_request, 'declined', p_actor, p_request_id, 'decline_request');
end $$;
revoke execute on function decline_request(uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function decline_request(uuid, uuid, uuid, text) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the reads: a person's inbox (the requests who_grants names them for) and the requests the actor raised; one request for
-- either party. Anyone else gets nothing (REQ-INB-04). The lists hold every pending request and the 100 latest closed requests of the person.
create function requests_view(p_actor uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  -- a closed request stays in the inbox of the person who decided it, also after another person became its granter
  with mine as (
    select r, (r.raised_by = p_actor) as raised,
           (r.raised_by <> p_actor and (who_grants(r.id) = p_actor
              or exists (select 1 from request_grants g where g.request_id = r.id and g.person = p_actor))) as inbox
      from approval_requests r
     where p_actor is not null and (r.state = 'pending' or r.id in (
       select c.id from approval_requests c where c.state <> 'pending' and (c.raised_by = p_actor or who_grants(c.id) = p_actor
              or exists (select 1 from request_grants g where g.request_id = c.id and g.person = p_actor))
        order by c.closed_at desc, c.id limit 100))
  )
  select jsonb_build_object(
    'inbox', coalesce((select jsonb_agg(request_json(m.r) order by (request_state(m.r) = 'pending') desc, (m.r).raised_at desc, (m.r).id)
                         from mine m where m.inbox), '[]'::jsonb),
    'raised', coalesce((select jsonb_agg(request_json(m.r) order by (m.r).raised_at desc, (m.r).id)
                          from mine m where m.raised), '[]'::jsonb))
$$;
revoke execute on function requests_view(uuid) from public, anon, authenticated;
grant execute on function requests_view(uuid) to service_role;

-- the number of requests that wait for the person (REQ-INB-05): the email notice job reads it. The same rows as the inbox's
-- pending requests, by the derived state
create function requests_waiting(p_actor uuid) returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::integer from approval_requests r
   where p_actor is not null and r.state = 'pending' and r.raised_by <> p_actor and who_grants(r.id) = p_actor
     and request_state(r) = 'pending'
$$;
revoke execute on function requests_waiting(uuid) from public, anon, authenticated;
grant execute on function requests_waiting(uuid) to service_role;

create function request_view(p_request uuid, p_actor uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select request_json(r) from approval_requests r
   where r.id = p_request and p_actor is not null and (r.raised_by = p_actor or who_grants(r.id) = p_actor
          or exists (select 1 from request_grants g where g.request_id = r.id and g.person = p_actor))
$$;
revoke execute on function request_view(uuid, uuid) from public, anon, authenticated;
grant execute on function request_view(uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the act triggers (ADR-019 point 3; DEC-456 Q1): the act's own record closes the request of the same subject and digest
create function approval_requests_close_by_decision() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- a request that reads stale (its raiser no longer passes the checks) closes as stale, never granted
  if new.gate = 1 and new.verdict = 'approve' then
    update approval_requests q set state = case when request_state(q) = 'stale' then 'stale' else 'granted' end, closed_at = now()
     where kind = 'gate1' and state = 'pending' and subject->>'revision' = new.revision_id::text and subject_sha256 = new.subject_sha256;
  elsif new.gate = 2 and new.verdict = 'accept' and new.submission_id is not null then
    update approval_requests q set state = case when request_state(q) = 'stale' then 'stale' else 'granted' end, closed_at = now()
     where kind in ('gate2', 'acceptance') and state = 'pending' and subject->>'submission' = new.submission_id::text
       and subject_sha256 = new.subject_sha256;
  end if;
  return null;
end $$;
revoke execute on function approval_requests_close_by_decision() from public, anon, authenticated, service_role;
create trigger decisions_close_requests after insert on decisions for each row execute function approval_requests_close_by_decision();

create function approval_requests_close_by_god_act() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update approval_requests q set state = case when request_state(q) = 'stale' then 'stale'
                                             else case new.state when 'applied' then 'granted' when 'cancelled' then 'declined' else 'stale' end end,
                               closed_at = now()
   where kind = 'god_act' and state = 'pending' and subject->>'act' = new.id::text;
  return null;
end $$;
revoke execute on function approval_requests_close_by_god_act() from public, anon, authenticated, service_role;
create trigger god_acts_close_requests after update of state on god_acts for each row
  when (old.state is distinct from new.state and new.state in ('applied', 'cancelled', 'stale'))
  execute function approval_requests_close_by_god_act();

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the raiser's stale mark (DEC-248 clause 2): written in the transaction that ends a check, so a request never turns pending again
create function approval_requests_stale_by_raiser() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'memberships' then
    update approval_requests set state = 'stale', closed_at = now()
     where raised_by = new.user_id and project_id = new.project_id and state = 'pending';
  elsif tg_table_name = 'users' then
    update approval_requests set state = 'stale', closed_at = now()
     where raised_by = new.id and state = 'pending' and not agent_account_current(new.id);
  elsif tg_table_name = 'service_identities' then
    update approval_requests set state = 'stale', closed_at = now() where raised_by = new.user_id and state = 'pending';
  elsif tg_table_name = 'service_credentials' then
    -- at the commit (a deferred trigger): a rotation adds the new credential first. An ended credential that had expired
    -- was the account's one credential that had not ended, so the account was not current from its expiry.
    update approval_requests set state = 'stale', closed_at = now()
     where raised_by = new.identity and state = 'pending' and (old.expires_at <= now() or not agent_account_current(new.identity));
  end if;
  return null;
end $$;
revoke execute on function approval_requests_stale_by_raiser() from public, anon, authenticated, service_role;
create trigger memberships_stale_requests after update of effective_to on memberships for each row
  when (old.effective_to is null and new.effective_to is not null) execute function approval_requests_stale_by_raiser();
create trigger users_stale_requests after update of admitted_at on users for each row
  when (old.admitted_at is not null and new.admitted_at is null) execute function approval_requests_stale_by_raiser();
create trigger service_identities_stale_requests after update of retired_at on service_identities for each row
  when (old.retired_at is null and new.retired_at is not null) execute function approval_requests_stale_by_raiser();
create constraint trigger service_credentials_stale_requests after update of ended_at on service_credentials
  deferrable initially deferred for each row
  when (old.ended_at is null and new.ended_at is not null) execute function approval_requests_stale_by_raiser();

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the codes and the record kinds in the GOD declarations
do $patch$
declare v_def text;
  v_old constant text := $a$('channel:paired_not_god', 'A paired credential is never a GOD holding.', 'What the act lets through stays recorded; this act does not undo it.')$a$;
  v_new constant text := $a$('channel:paired_not_god', 'A paired credential is never a GOD holding.', 'What the act lets through stays recorded; this act does not undo it.'),
     -- T-AGT01-02 (ADR-019 point 6): the agent codes of agents.ts
     ('agent:not_request_granter', 'This is refused because only the person the rule names grants or declines this request. An agent account never grants or declines a request.', 'What the act lets through stays recorded; this act does not undo it.'),
     ('agent:runner_stopped', 'This is refused because the runner''s stop switch is set. The organization owner clears it.', 'What the act lets through stays recorded; this act does not undo it.'),
     ('agent:runner_cap_reached', 'This is refused because the runner reached its daily or monthly spending cap. The organization owner grants more by a spending request.', 'What the act lets through stays recorded; this act does not undo it.')$a$;
  v_old2 constant text := $a$"paired_credentials": "paired credentials",$a$;
  v_new2 constant text := $a$"paired_credentials": "paired credentials",
    "approval_requests": "approval requests",
    "request_grants": "grants and declines of approval requests",$a$;
  v_old3 constant text := $a$'set_full_separation'])$a$;
  v_new3 constant text := $a$'set_full_separation', 'grant_request', 'decline_request'])$a$;
  -- REQ-INB-03: nobody grants a stale request, also not by a GOD act (review of fc0215f11..a9d9b3aa4, M-A)
  v_old5 constant text := $a$('sdd:run_not_of_project', 'The run named is not a run manifest of this project.')$a$;
  v_new5 constant text := $a$('sdd:run_not_of_project', 'The run named is not a run manifest of this project.'),
     -- T-AGT01-02 (REQ-INB-02): only an agent account asks for a dangerous merge; a fact, so no act sets it aside
     ('core:merge_request_not_agent', 'Only an agent account asks for a dangerous merge, for the pull request of its runner.')$a$;
  v_old4 constant text := $a$('sdd:requester_not_member')$a$;
  v_new4 constant text := $a$('sdd:requester_not_member'),
    -- T-AGT01-02: a stale request is never granted (REQ-INB-03)
    ('agent:request_stale')$a$;
begin
  v_def := pg_get_functiondef('god_rule_texts()'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then raise exception '0166: anchor not found exactly once in god_rule_texts'; end if;
  execute replace(v_def, v_old, v_new);
  v_def := pg_get_functiondef('god_kind_names()'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old2, ''))) / length(v_old2) <> 1 then raise exception '0166: anchor not found exactly once in god_kind_names'; end if;
  execute replace(v_def, v_old2, v_new2);
  -- grant_request and decline_request are approvals (channels.ts APPROVAL_FUNCTIONS): propose_god_act's list names them
  v_def := pg_get_functiondef('propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid, text)'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old3, ''))) / length(v_old3) <> 1 then raise exception '0166: anchor not found exactly once in propose_god_act'; end if;
  execute replace(v_def, v_old3, v_new3);
  v_def := pg_get_functiondef('god_never_set_aside()'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old4, ''))) / length(v_old4) <> 1 then raise exception '0166: anchor not found exactly once in god_never_set_aside'; end if;
  execute replace(v_def, v_old4, v_new4);
  v_def := pg_get_functiondef('god_not_a_rule_codes()'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old5, ''))) / length(v_old5) <> 1 then raise exception '0166: anchor not found exactly once in god_not_a_rule_codes'; end if;
  execute replace(v_def, v_old5, v_new5);
end $patch$;

CREATE OR REPLACE FUNCTION public.god_owner_record_kinds()
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select array['god_holders', 'org_admins', 'service_credentials', 'paired_credentials', 'pairing_authorizations',
               'approval_requests', 'request_grants']
$function$;
