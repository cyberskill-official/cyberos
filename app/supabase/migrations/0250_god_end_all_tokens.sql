-- T-GOD02-16 (revision v0.46 item I; the analyst's reading of DEC-584; REQ-KEY-09, REQ-GOD-05): nothing that a person or an identity held
-- works again after a new admission, or after a later change clears `retired_at`.
-- 1. The end of a person (end_admission_rights) also ends the person's direction tokens and unused workstation pairing codes. The end of an
--    identity (end_identity_rights) also ends its direction tokens. Without this, a new admission made them valid again. These two
--    functions do the work for the ordinary ends and for the GOD changes (0245), so each end has the same effect.
-- 2. create_inference_request, create_pairing_code and create_direction_token lock the row of the person (or the identity) before they read
--    the admission. So a call that comes while an end runs waits for it, and then it is refused. Before, the row was written just after the
--    end, and the end did not see it. pair_device locks the users row before the row of the code, the order of the end, so the two do not
--    wait for each other in a circle. The ends lock these rows FOR UPDATE, and that holds KEY SHARE back.
-- 3. The statement of such an act names the direction tokens and the unused pairing codes (god.ts GOD_END_TEXT, GOD_OPERATIONS).
-- 4. A token or a code that is older than an end of its person or its identity ends now, also when a new admission or a later change came
--    after that end. The migration finds the ends in the decisions (`admission-ended`), in the stored answers of retire_service_identity,
--    and in the applied GOD changes of `admitted_at` and `retired_at` (the row of an identity that has a token cannot move and cannot be deleted).
--    A token or a code of a person who is not admitted now, or of an
--    identity that is retired now, ends also when no record shows the end. A token names the one who made the last such end, and else the
--    person of the token.
-- The organization owner role does not end (REQ-GOD-01), and the statement says so since 0245.

create function migration_0250_patch(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0250: the anchor is not found exactly one time in %: %', p_fn, left(p_old, 80);
  end if;
  execute replace(v_def, p_old, p_new);
end $$;

-- 1. the ends
select migration_0250_patch('end_admission_rights(uuid, uuid, text, uuid, uuid)',
  $a$  perform 1 from inference_jobs where created_by = p_user and status in ('queued', 'claimed') order by id for update;$a$,
  $a$  update pairing_codes set used_at = now() where user_id = p_user and used_at is null and expires_at > now();
  update god_direction_tokens set revoked_at = now(), revoked_by = p_actor where person = p_user and revoked_at is null;   -- 0250: a token never turns valid again
  perform 1 from inference_jobs where created_by = p_user and status in ('queued', 'claimed') order by id for update;$a$);
select migration_0250_patch('end_identity_rights(uuid, uuid, text, uuid)',
  $a$  -- the identity is no member and holds nothing now, so$a$,
  $a$  update god_direction_tokens set revoked_at = now(), revoked_by = p_actor where identity = p_identity and revoked_at is null;   -- 0250
  -- the identity is no member and holds nothing now, so$a$);

-- 2. the locks. They come before the look for the stored answer, so a second copy of a call that waits here gets the first answer. The row of
--    an identity comes before its users row, as in the ends of an identity.
select migration_0250_patch('create_inference_request(uuid, uuid, text, text, uuid, uuid)',
  $a$  perform maintenance_guard();
  v_resp := replay(p_request_id, 'create_inference_request', p_actor);$a$,
  $a$  perform maintenance_guard();
  perform 1 from service_identities where user_id = p_actor for key share;
  perform 1 from users where id = p_actor for key share;   -- 0250: before the admission check, as raise_request; waits for an end that runs
  v_resp := replay(p_request_id, 'create_inference_request', p_actor);$a$);
select migration_0250_patch('create_pairing_code(uuid, uuid, text)',
  $a$  v_resp := replay(p_request_id, 'create_pairing_code', p_actor);$a$,
  $a$  perform 1 from users where id = p_actor for key share;   -- 0250: before the admission check, as approve_pairing; waits for an end that runs
  v_resp := replay(p_request_id, 'create_pairing_code', p_actor);$a$);
select migration_0250_patch('create_direction_token(uuid, text, timestamptz, text, uuid, uuid, uuid, text)',
  $a$  v_resp := replay(p_request_id, 'create_direction_token', p_actor); if v_resp is not null then return v_resp; end if;
  -- its own refusals$a$,
  $a$  perform 1 from users where id = p_actor for key share;   -- 0250: before the admission check; waits for an end that runs
  v_resp := replay(p_request_id, 'create_direction_token', p_actor); if v_resp is not null then return v_resp; end if;
  -- its own refusals$a$);
select migration_0250_patch('pair_device(text, text, text)',
  $a$  select user_id into v_user from pairing_codes where code_sha256 = v_sha and used_at is null and expires_at > now() for update;$a$,
  $a$  perform 1 from users where id = v_user for share;   -- waits for an admission end in flight (0135); before the code's row, the order of the end (0250)
  select user_id into v_user from pairing_codes where code_sha256 = v_sha and used_at is null and expires_at > now() for update;$a$);
select migration_0250_patch('pair_device(text, text, text)',
  $a$    perform 1 from users where id = v_user for share;                          -- waits for an admission end in flight (0135)
$a$, '');

-- 3. the texts
select migration_0250_patch(f, 'the paired workstations, the paired CLI and MCP credentials and the open pairing approvals, the waiting AI requests',
  'the paired workstations and the unused pairing codes, the paired CLI and MCP credentials and the open pairing approvals, the direction tokens, the waiting AI requests')
  from unnest(array['god_end_texts()', 'god_operations()']) f;
select migration_0250_patch(f, 'its credentials, its memberships, its override right and its waiting AI requests',
  'its credentials, its memberships, its override right, its direction tokens and its waiting AI requests')
  from unnest(array['god_end_texts()', 'god_operations()']) f;

drop function migration_0250_patch(text, text, text);

-- 4. what ended before this migration
do $$
declare v_tokens int; v_codes int;
begin
  perform set_config('cyberos.core_write', 'end_admission_rights', true);   -- a declared core writer, so it works while SDD is off
  create temporary table ends_0250 on commit drop as
    select subject_user as who, decided_at as at, actor_id as made_by from installation_decisions where method = 'admission-ended'
    union all select try_uuid(response->>'identity_id'), created_at, actor_id from request_log
      where operation = 'retire_service_identity' and response->>'status' = 'retired'
    union all select try_uuid(subject_id), decided_at, holder from god_acts
      where state = 'applied' and operation = 'god_change'
        and ((subject_kind = 'users' and jsonb_typeof(args->'p_fields'->'admitted_at') = 'null')
             or (subject_kind = 'service_identities' and jsonb_typeof(args->'p_fields'->'retired_at') <> 'null'));
  update god_direction_tokens t set revoked_at = now(),
         revoked_by = coalesce((select e.made_by from ends_0250 e where e.who in (t.person, t.identity) and e.at >= t.created_at order by e.at desc limit 1), t.person)
   where t.revoked_at is null
     and (not is_admitted(t.person) or exists (select 1 from service_identities s where s.user_id = t.identity and s.retired_at is not null)
          or exists (select 1 from ends_0250 e where e.who in (t.person, t.identity) and e.at >= t.created_at));
  get diagnostics v_tokens = row_count;
  update pairing_codes c set used_at = now() where c.used_at is null and c.expires_at > now()
     and ((c.god_act_id is null and not is_admitted(c.user_id))   -- a GOD act may give a person who is not admitted a code
          or exists (select 1 from ends_0250 e where e.who = c.user_id and e.at >= c.created_at));
  get diagnostics v_codes = row_count;
  drop table ends_0250;
  perform set_config('cyberos.core_write', '', true);
  raise notice 'god_end_all_tokens: % direction token(s) and % pairing code(s) of ended persons and identities ended', v_tokens, v_codes;
end $$;
