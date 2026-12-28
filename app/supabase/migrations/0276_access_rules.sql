-- CyberOS SDD - schema v0, part 276: who reads an approval request and a draft, and which columns of an AI request a member reads.
-- The number is provisional: it is taken as the next free one at merge.
-- Security-sensitive (access rules): reviewed at high effort.
--
-- Approval requests. request_view and requests_view give a request to the person whom the rule names now, and to a current GOD holder for the
-- requests of S. The person who raised it and each person who decided it also read it, while they have the rights that a raiser needs
-- (C-07; REQ-INB-04; REQ-ACC-02): request_person_current, the one function, which request_invalid also calls (DEC-248 clause 2).
-- Drafts. draft_view reads one draft for the actor, with the membership rule of save_draft. The browser, a paired credential and an agent
-- account use it (REQ-CH-03; REQ-AGT-02; ADR-017 point 1).
-- AI requests. authenticated has SELECT on the columns that do not tell whose AI key a request used, or its usage (REQ-KEY-10). The column
-- result holds the usage too, so it is closed with the four columns about the key. A column that a later migration adds is closed until that
-- migration grants it.
-- Rollback: this part is forward-only. To undo it, a later part writes the old bodies and the grant on the table back.

-- ---------- approval requests ----------
create function request_person_current(r approval_requests, p_person uuid) returns boolean
language sql stable security definer set search_path = public as $$
  -- the rights that the raiser of a request needs, and that a person who is not named by the rule needs to read it
  select (is_admitted(p_person) or agent_account_current(p_person))
     and (r.project_id is null or is_current_member(r.project_id, p_person))
$$;
revoke all on function request_person_current(approval_requests, uuid) from public, anon, authenticated, service_role;

create function v0276_patch(p_fn text, p_old text, p_new text) returns void
language plpgsql set search_path = public as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0276: the anchor "%" is not found exactly one time in %', left(p_old, 120), p_fn;
  end if;
  execute replace(v_def, p_old, p_new);
end $$;
revoke all on function v0276_patch(text, text, text) from public, anon, authenticated, service_role;

select v0276_patch('request_invalid(approval_requests)', $a$      or not (is_admitted(r.raised_by) or agent_account_current(r.raised_by))
      or (r.project_id is not null and not is_current_member(r.project_id, r.raised_by))$a$, $a$      or not request_person_current(r, r.raised_by)$a$);
select v0276_patch('request_view(uuid, uuid, text)', '(r.raised_by = p_actor or who_grants(r.id) = p_actor',
  '((r.raised_by = p_actor and request_person_current(r, p_actor)) or who_grants(r.id) = p_actor');
select v0276_patch('request_view(uuid, uuid, text)', 'or exists (select 1 from request_grants g where g.request_id = r.id and (g.person = p_actor or g.holder_id = p_actor))',
  'or (request_person_current(r, p_actor) and exists (select 1 from request_grants g where g.request_id = r.id and (g.person = p_actor or g.holder_id = p_actor)))');
select v0276_patch('requests_view(uuid, text)', 'also after another person became its granter. A current',
  E'also after another person became its granter. The person\n  -- who raised or decided a request reads it only while request_person_current is true (0276). A current');
select v0276_patch('requests_view(uuid, text)', '(r.raised_by = p_actor) as raised', '(r.raised_by = p_actor and request_person_current(r, p_actor)) as raised');
select v0276_patch('requests_view(uuid, text)', 'or exists (select 1 from request_grants g where g.request_id = r.id and (g.person = p_actor or g.holder_id = p_actor))',
  'or (request_person_current(r, p_actor) and exists (select 1 from request_grants g where g.request_id = r.id and (g.person = p_actor or g.holder_id = p_actor)))');
select v0276_patch('requests_view(uuid, text)', '(c.raised_by = p_actor or who_grants(c.id) = p_actor', '((c.raised_by = p_actor and request_person_current(c, p_actor)) or who_grants(c.id) = p_actor');
select v0276_patch('requests_view(uuid, text)', 'or exists (select 1 from request_grants g where g.request_id = c.id and (g.person = p_actor or g.holder_id = p_actor))',
  'or (request_person_current(c, p_actor) and exists (select 1 from request_grants g where g.request_id = c.id and (g.person = p_actor or g.holder_id = p_actor)))');
-- a withdrawal answers the text of the request. The request of a raiser with no current rights is stale already, so nothing is lost
select v0276_patch('withdraw_request(uuid, uuid, uuid)', '(p_actor is null or r.raised_by <> p_actor)', '(p_actor is null or r.raised_by <> p_actor or not request_person_current(r, p_actor))');

drop function v0276_patch(text, text, text);

-- ---------- drafts ----------
create function draft_view(p_project uuid, p_draft uuid, p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d drafts; c draft_versions; v_current jsonb;
begin
  if not is_current_member(p_project, p_actor) then
    if not god_set_aside_record('C-06-membership', 'drafts', p_draft) then raise exception 'ERR_NOT_FOUND: [C-06-membership] This needs an admitted member of the project.' using errcode = 'P0002'; end if;
  end if;
  select * into d from drafts where id = p_draft and project_id = p_project;
  if not found then raise exception 'ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.' using errcode = 'P0002'; end if;
  select jsonb_build_object('version', v.version, 'content', v.content, 'content_sha256', v.content_sha256, 'created_by', v.created_by, 'created_at', v.created_at)
    into v_current from draft_versions v where v.draft_id = d.id and v.kind = 'accepted' and v.version = d.current_version;
  -- the actor's save conflict still to reconcile: the newest one, with no later accepted save of the actor. resume_view has the
  -- same rule for its queue item (tests/ui/draft_conflict_rule.test.ts holds the two together)
  select * into c from draft_versions v where v.draft_id = d.id and v.created_by = p_actor and v.kind = 'conflict' order by v.created_at desc limit 1;
  if found and exists (select 1 from draft_versions v where v.draft_id = d.id and v.created_by = p_actor and v.kind = 'accepted' and v.created_at > c.created_at) then c := null; end if;
  return jsonb_build_object('id', d.id, 'project_id', d.project_id, 'title', d.title, 'current_version', d.current_version, 'current', v_current,
    'conflict', case when c.id is not null then jsonb_build_object('status', 'conflict',
      'current', jsonb_build_object('version', d.current_version, 'content', coalesce(v_current->'content', '{}'::jsonb)),
      'yours', jsonb_build_object('base_version', c.base_version, 'content', c.content, 'content_sha256', c.content_sha256)) end);
end $$;
revoke all on function draft_view(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function draft_view(uuid, uuid, uuid) to service_role;

-- ---------- AI requests ----------
revoke select on inference_jobs from authenticated;
grant select (id, project_id, conversation_id, profile_id, status, refusal_reason, request, request_sha256, lease_until, expires_at, request_id, created_at,
  created_by, device_id, result_proposal_id, result_stale, completed_at, failure, claim_id, attempts, availability, cancelled_at, identity_id,
  material_sha256, queue_act_id) on inference_jobs to authenticated;
