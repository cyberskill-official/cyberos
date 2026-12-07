-- CyberOS SDD - schema v0, part 162: the open lows of the state audit of SDD-GOD-02 (T-GOD02-08; L-2 and L-6; DEC-248 clauses 2
-- and 4; DEC-408). It depends on 0147, 0158 and 0161. The functions it redefines keep their signatures, attributes and grants. It
-- does not change god_acts_guard.
--
-- entry groups   god_entry_chain() gives each GOD record entry the root of its group. It also gives the subject that the entry
--                names after the corrections before it. god_entry_groups() reads that one chain. god_record_view and
--                god_entries_for_project send root_seq, chain_subject_kind and chain_subject_id with each entry. The screens use
--                these fields to group the corrections and to find the acts of a badge. They walk no chain of their own (audit L-2).
-- credential     service_credential_state() gives the state of an identity's credential: retired; ended; expired; else usable.
--                resolve_service_credential (the sign-in by a credential) and org_admin_view read it. org_admin_view sends the
--                state of each identity's newest credential. It also sends whether the answerable person is admitted now (audit L-6).


-- each entry's group root and the subject it names after the corrections before it (the one chain of the record's groups)
create or replace function god_entry_chain() returns table(seq bigint, root bigint, subject_kind text, subject_id text)
language sql stable security definer set search_path = public as $$
  with recursive chain(seq, root, kind, id) as (
    select g.seq, g.seq, g.subject_kind, g.subject_id from god_record g where not (g.entry_kind = 'correction' and g.cites_seq is not null)
    union all
    -- each correction's subject: the columns it corrects, else those of the entry it cites, as that entry reads after its own corrections
    select g.seq, c.root, coalesce(g.subject_kind, c.kind), coalesce(g.subject_id, c.id)
      from god_record g join chain c on g.cites_seq = c.seq where g.entry_kind = 'correction'
  )
  select c.seq, c.root, c.kind, c.id from chain c
$$;
revoke execute on function god_entry_chain() from public, anon, authenticated, service_role;

-- an entry as the screens read it: god_entry_json with its group's root and the subject it names after earlier corrections
create or replace function god_entry_view_json(r god_record, p_root bigint, p_subject_kind text, p_subject_id text) returns jsonb
language sql stable security definer set search_path = public as $$
  select god_entry_json(r) || jsonb_build_object('root_seq', coalesce(p_root, r.seq),
    'chain_subject_kind', p_subject_kind, 'chain_subject_id', p_subject_id)
$$;
revoke execute on function god_entry_view_json(god_record, bigint, text, text) from public, anon, authenticated, service_role;

-- the state of a service identity's credential, in this order: retired (its identity is retired); ended (rotated out or ended);
-- expired; else usable. Only a usable credential signs in (god.ts SERVICE_CREDENTIAL_STATES). Retirement ends the credential, so
-- retired comes first, or it would never occur (review of 7977ca3a9, database L-2)
create or replace function service_credential_state(p_ended_at timestamptz, p_expires_at timestamptz, p_retired_at timestamptz) returns text
language sql stable security definer set search_path = public as $$
  select case when p_retired_at is not null then 'retired'
              when p_ended_at is not null then 'ended'
              when p_expires_at is null or p_expires_at <= now() then 'expired'
              else 'usable' end
$$;
revoke execute on function service_credential_state(timestamptz, timestamptz, timestamptz) from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.god_entry_groups()
 RETURNS TABLE(seq bigint, root bigint, projects uuid[])
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with chain(seq, root, kind, id) as (select x.seq, x.root, x.subject_kind, x.subject_id from god_entry_chain() x
  ), places(root, project) as (
    select c.root, god_entry_project(r) from chain c join god_record r on r.seq = c.root where c.seq = c.root
    union
    select c.root, god_subject_project(c.kind, c.id)
      from chain c join god_record g on g.seq = c.seq
     where c.seq <> c.root and (g.subject_kind is not null or g.subject_id is not null)
  )
  select c.seq, c.root, coalesce((select array_agg(distinct p.project) from places p where p.root = c.root and p.project is not null), '{}'::uuid[])
    from chain c
$function$;

CREATE OR REPLACE FUNCTION public.god_entries_for_project(p_project uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if p_actor is null or p_project is null or not (is_current_member(p_project, p_actor) or is_current_god(p_actor)) then
    if not god_set_aside('core:not_project_reader', 'projects', p_project) then raise exception 'ERR_NOT_FOUND: [core:not_project_reader] This is refused because only a current member of the project or a GOD holder reads the project''s entries in the GOD record. Ask the organization owner to add you to the project.' using errcode = 'P0002'; end if;   -- no existence probe (DEC-160), as every project read
  end if;
  -- an entry and each correction that cites it are read together, in the project of the entry and in the project of each subject a
  -- correction names (revision v0.26.8, REQ-GOD-06, REQ-GOD-08): god_entry_groups gives each entry's group and its projects
  return jsonb_build_object('project_id', p_project,
    'entries', coalesce((select jsonb_agg(god_entry_view_json(g, c.root, c.subject_kind, c.subject_id) order by g.seq) from god_record g left join god_entry_chain() c on c.seq = g.seq
                          where g.seq in (select x.seq from god_entry_groups() x where p_project = any(x.projects))), '[]'::jsonb));
end $function$;

CREATE OR REPLACE FUNCTION public.god_record_view(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare h record;
begin
  if p_actor is null or not is_current_god(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only the organization owner and a current GOD holder read the whole GOD record.' using errcode = 'P0001';
  end if;
  select * into h from god_record_head();
  return jsonb_build_object('head', jsonb_build_object('seq', h.seq, 'entry_sha256', h.entry_sha256),
    'can_correct', is_org_admin(p_actor),   -- only the organization owner records a correction (revision v0.26.8)
    'entries', coalesce((select jsonb_agg(god_entry_view_json(g, c.root, c.subject_kind, c.subject_id) order by g.seq) from god_record g left join god_entry_chain() c on c.seq = g.seq), '[]'::jsonb));
end $function$;

CREATE OR REPLACE FUNCTION public.resolve_service_credential(p_credential_sha256 text)
 RETURNS TABLE(identity uuid, credential_sha256 text, usable boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select c.identity, c.credential_sha256, service_credential_state(c.ended_at, c.expires_at, s.retired_at) = 'usable'   -- one state (audit L-6)
    from service_credentials c join service_identities s on s.user_id = c.identity
   where c.credential_sha256 = p_credential_sha256;
$function$;

CREATE OR REPLACE FUNCTION public.org_admin_view(p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_org_admin(p_actor) then if not god_set_aside('core:not_owner', 'installation', god_installation_id()) then raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this.' using errcode = 'P0001'; end if; end if;
  return jsonb_build_object(
    'pending', coalesce((select jsonb_agg(jsonb_build_object('user_id', u.id, 'email', u.email, 'created_at', u.created_at) order by u.created_at, u.email)
                         from users u where u.kind = 'person' and u.admitted_at is null), '[]'::jsonb),
    'users', coalesce((select jsonb_agg(jsonb_build_object('user_id', u.id, 'email', u.email, 'admitted_at', u.admitted_at,
                         'is_god', is_current_god(u.id), 'is_org_admin', is_org_admin(u.id)) order by u.email)
                       from users u where u.kind = 'person' and u.admitted_at is not null), '[]'::jsonb),
    -- the service identities (0147, REQ-GOD-01, REQ-GOD-02): each an agent, with the person who answers for it, its unattended mark,
    -- its current credential's expiry and whether it holds GOD; a retired one is listed with when it was retired
    'identities', coalesce((select jsonb_agg(jsonb_build_object('user_id', s.user_id, 'name', s.name, 'kind', 'agent',
                         'answerable_user_id', s.answerable_user_id,
                         'answerable_email', (select email from users where id = s.answerable_user_id), 'unattended', s.unattended,
                         -- whether the answerable person is admitted now: an act may have set aside core:person_is_answerable or
                         -- core:answerable_not_admitted (audit L-6)
                         'answerable_admitted', is_admitted(s.answerable_user_id),
                         'created_at', s.created_at, 'retired_at', s.retired_at,
                         'credential_expires_at', (select c.expires_at from service_credentials c where c.identity = s.user_id and c.ended_at is null),
                         -- the current credential's state from the function the sign-in reads; null when it has none (audit L-6)
                         'credential_state', (select service_credential_state(c.ended_at, c.expires_at, s.retired_at) from service_credentials c
                                               where c.identity = s.user_id order by c.ended_at is null desc, c.created_at desc, c.id limit 1),
                         'is_god', is_current_god(s.user_id),
                         'standing_statement_sha256', (select g.standing_statement_sha256 from god_holders g where g.user_id = s.user_id and g.effective_to is null),
                         -- revision v0.26.8 (REQ-GOD-02, REQ-GOD-09): the changes of its answerable person, and its direction tokens with
                         -- their states; beside a token that is not valid, the proposed acts that carry it
                         'answerable_changes', coalesce((select jsonb_agg(jsonb_build_object('change_id', c.id,
                                                 'from_email', (select email from users where id = c.from_user),
                                                 'to_email', (select email from users where id = c.to_user),
                                                 'changed_by_email', (select email from users where id = c.changed_by), 'changed_at', c.changed_at)
                                                 order by c.changed_at desc, c.id)
                                               from service_identity_answerable_changes c where c.identity = s.user_id), '[]'::jsonb),
                         'tokens', coalesce((select jsonb_agg(direction_token_json(t.id) order by t.created_at desc, t.id)
                                    from god_direction_tokens t where t.identity = s.user_id), '[]'::jsonb))
                         order by s.retired_at nulls first, s.name, s.user_id)
                       from service_identities s), '[]'::jsonb),
    -- the projects are SDD's records: read only while SDD is on (0144, review round 2, L3); pending and users are the core's
    'projects', case when module_state('sdd') = 'on' then coalesce((select jsonb_agg(jsonb_build_object('project_id', p.id, 'name', p.name,
                         'approver', (select jsonb_build_object('user_id', a.user_id, 'email', u.email) from approver_assignments a join users u on u.id = a.user_id
                                       where a.project_id = p.id and a.effective_to is null limit 1),
                         'evidence_reviewer', current_evidence_reviewer(p.id),
                         'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email) order by u.email)
                                     from memberships m join users u on u.id = m.user_id where m.project_id = p.id and m.effective_to is null), '[]'::jsonb),
                         -- 0129 (REQ-TEAM-09): the current members' case and each higher-case package by identifier and reason, never its title
                         'team', (select jsonb_build_object('counted', jsonb_array_length(c->'counted'), 'case', c->>'case',
                                    'full_separation_required', c->'full_separation_required',
                                    'packages', coalesce((select jsonb_agg(e.h - 'title' order by e.n) from jsonb_array_elements(team_higher_packages(p.id)) with ordinality e(h, n)), '[]'::jsonb))
                                  from project_team_case(p.id) c))
                         order by p.created_at, p.id) from projects p), '[]'::jsonb) else '[]'::jsonb end);
end $function$;
