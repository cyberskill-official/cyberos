-- T-STATE02-05 (revision v0.26.8, R10; spec REQ-MOD-02, REQ-MOD-09, REQ-DAY-05, REQ-GOD-05; AC-100; ADR-014 points 1 and 4): a person's
-- own settings while SDD is off. It closes finding C-10 of REC-AUDIT-006.
-- 1. turn_notices_off: the writer that only turns a person's own email notices off. It is a declared core writer, so the record-kind
--    trigger accepts its write while SDD is off. set_notice_setting stays SDD's writer of both values and is refused while SDD is off.
--    The removal of a person's own provider key needs no new writer: provider_keys is the core's record kind.
-- 2. god_operations() declares turn_notices_off (god.ts GOD_OPERATIONS). Its one refusal of a rule asks god_set_aside.
-- 3. record_notice_reach records one notice of a run one time (review low R3-L-1 of SDD-DAY-01). The notice job sends the record of a
--    sent notice again after a lost answer. The second copy has the same recipient, count, outcome and time, and adds no row.
-- 4. notice_people gives each person's admitted_at in place of member_from (0145). The notice job uses it to know a person whom it
--    never reached and who was admitted before SDD was switched on. That person gets no notice for the time before the switch, in a
--    project or not (REQ-MOD-06, ADR-014 point 5). member_from did not know a person who was in no project before the switch.
-- No table changes and no stored row changes, except the one new row of module_core_writers.

insert into module_core_writers (name, does, kind) values
  ('turn_notices_off', 'turning a person''s own email notices off', 'function');

-- The function takes no value and no person to change: it writes only "off", only for its actor. The route takes the actor from the
-- sign-in (REQ-DAY-05). Lock order: the person's users row, the setting's row, then module:switch, which the trigger takes (ADR-015
-- point 2). The first lock makes two copies of one request go one after the other, so the second copy gets the first answer.
create function turn_notices_off(p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_prev boolean;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'turn_notices_off', p_actor); if v_resp is not null then return v_resp; end if;
  perform 1 from users where id = p_actor for no key update;
  v_resp := replay(p_request_id, 'turn_notices_off', p_actor); if v_resp is not null then return v_resp; end if;   -- a second copy of this request that waited here gets the first answer
  if p_actor is null or not is_admitted(p_actor) then if not god_set_aside('core:not_admitted', 'users', p_actor) then raise exception 'ERR_FORBIDDEN: [core:not_admitted] Only an admitted person does this.' using errcode = 'P0001'; end if; end if;
  select email_on into v_prev from person_notice_settings where user_id = p_actor for update;
  if v_prev is false then
    return log_and_return(p_request_id, 'turn_notices_off', p_actor, jsonb_build_object('status', 'unchanged', 'email_on', false));
  end if;
  perform set_config('cyberos.core_write', 'turn_notices_off', true);   -- a declared core writer (0144, ADR-014 point 4), for the write below
  insert into person_notice_settings (user_id, email_on, updated_at, request_id) values (p_actor, false, now(), p_request_id)
    on conflict (user_id) do update set email_on = excluded.email_on, updated_at = excluded.updated_at, request_id = excluded.request_id;
  perform set_config('cyberos.core_write', '', true);   -- the mark ends with the write it is for
  return log_and_return(p_request_id, 'turn_notices_off', p_actor, jsonb_build_object('status', 'set', 'email_on', false));
end $$;
revoke execute on function turn_notices_off(uuid, uuid) from public, anon, authenticated;
grant execute on function turn_notices_off(uuid, uuid) to service_role;

do $patch$
declare v_def text;
  v_old constant text := $a$    ('set_profile_enabled', 'set_profile_enabled',$a$;
  v_new constant text := $a$    ('turn_notices_off', 'turn_notices_off', 'users', null, null, 'none',
     'Turns off the email notices of the person or identity named as the subject.',
     'It is not undone by this act: the notices are turned on again, as a new record; this one stays.'),
    ('set_profile_enabled', 'set_profile_enabled',$a$;
begin
  v_def := pg_get_functiondef('god_operations()'::regprocedure);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then raise exception '0238: anchor not found exactly once in god_operations'; end if;
  execute replace(v_def, v_old, v_new);
end $patch$;

-- The body is a copy of the body in the schema snapshot of migration 0237. The only change is the "not exists" of the insert.
CREATE OR REPLACE FUNCTION public.record_notice_reach(p_user uuid, p_count integer, p_advance boolean, p_recipient text DEFAULT NULL::text, p_outcome text DEFAULT NULL::text, p_now timestamp with time zone DEFAULT now())
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_at timestamptz := coalesce(p_now, now());
begin
  perform maintenance_guard();
  if p_user is null or p_count is null or p_count < 0 or p_advance is null or (p_outcome is null) <> (p_recipient is null) then
    raise exception 'ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: a reached person, a count, whether it is kept, and an outcome with its recipient or neither' using errcode = 'P0001';
  end if;
  if p_outcome is not null then
    -- the job reaches a person one time in a run, and p_now is the time of the run: an equal row is this notice, recorded already
    insert into sent_notices (recipient, count, outcome, sent_at)
      select lower(btrim(p_recipient)), p_count, p_outcome, v_at
       where not exists (select 1 from sent_notices n where n.recipient = lower(btrim(p_recipient)) and n.count = p_count
                            and n.outcome = p_outcome and n.sent_at = v_at);
  end if;
  insert into notice_observations (user_id, last_count, observed_at) values (p_user, case when p_advance then p_count else 0 end, v_at)
    on conflict (user_id) do update set observed_at = excluded.observed_at,
      last_count = case when p_advance then p_count else notice_observations.last_count end;
end $function$;

-- The body is a copy of the body in the schema snapshot of migration 0237. The only change is admitted_at in place of member_from.
CREATE OR REPLACE FUNCTION public.notice_people(p_now timestamp with time zone DEFAULT now())
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('user_id', u.id, 'email', lower(btrim(u.email)),
      'email_on', coalesce(s.email_on, true), 'last_count', coalesce(o.last_count, 0), 'observed_at', o.observed_at,
      'admitted_at', u.admitted_at,
      'sent_recently', exists (select 1 from sent_notices n where n.recipient = lower(btrim(u.email)) and n.outcome = 'sent'
                                 and n.sent_at > coalesce(p_now, now()) - interval '60 minutes'))
    order by o.observed_at asc nulls first, u.id), '[]'::jsonb)
  from users u left join person_notice_settings s on s.user_id = u.id left join notice_observations o on o.user_id = u.id
  where u.admitted_at is not null and u.email is not null;
$function$;
