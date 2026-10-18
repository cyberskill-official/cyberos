-- CyberOS SDD — schema v0, part 85: discovery history (T-PILOT01-02; REQ-J02-06, AC-48; amends 0004).
-- - assumptions.retracted_at: when an assumption was retracted; set_assumption_status stamps it on retraction (a repeated
--   retraction keeps the first time) and clears it when the assumption is confirmed again. Assumptions retracted before this
--   migration take, from request_log, the time of their first retraction since their last confirmation (what the function keeps);
--   one without such a row keeps null (time not recorded);
-- - current_question adds history: every answered question with its answer and every retracted assumption with its retraction
--   time, oldest first, beside the open question and the visible assumptions it already returned.

alter table assumptions add column if not exists retracted_at timestamptz;

update assumptions a set retracted_at = (select min(l.created_at) from request_log l
    where l.operation = 'set_assumption_status' and l.response->>'assumption_id' = a.id::text and l.response->>'status' = 'retracted'
      and l.created_at > coalesce((select max(c.created_at) from request_log c where c.operation = 'set_assumption_status'
        and c.response->>'assumption_id' = a.id::text and c.response->>'status' = 'confirmed'), '-infinity'))
  where a.status = 'retracted' and a.retracted_at is null;

create or replace function set_assumption_status(p_assumption uuid, p_status text, p_actor uuid, p_request_id uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'set_assumption_status', p_actor); if v_resp is not null then return v_resp; end if;
  select project_id into v_project from assumptions where id = p_assumption;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if p_status not in ('confirmed', 'retracted') then raise exception 'ERR_UNPROCESSABLE: status must be confirmed or retracted' using errcode = 'P0001'; end if;
  update assumptions set status = p_status,
    retracted_at = case when p_status = 'retracted' then coalesce(retracted_at, now()) end   -- 0085
    where id = p_assumption;
  v_resp := jsonb_build_object('status', p_status, 'assumption_id', p_assumption);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'set_assumption_status', p_actor, v_resp);
  return v_resp;
end $$;

create or replace function current_question(p_conversation uuid, p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_project uuid; v_q jsonb; v_open integer;
begin
  select project_id into v_project from conversations where id = p_conversation;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  select jsonb_build_object('question_id', id, 'seq', seq, 'text', text, 'source', source) into v_q
    from questions where conversation_id = p_conversation and status = 'open' order by seq limit 1;
  select count(*) into v_open from questions where conversation_id = p_conversation and status = 'open';
  return jsonb_build_object('question', v_q, 'remaining_open', v_open,
    'assumptions', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'text', text, 'status', status, 'source', source) order by created_at)
                             from assumptions where conversation_id = p_conversation and status <> 'retracted'), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(h.item order by h.at nulls first, h.ord) from (   -- 0085: answered and retracted, oldest first
        select an.created_at as at, q.seq as ord, jsonb_build_object('kind', 'answered', 'question_id', q.id, 'seq', q.seq, 'question', q.text,
                 'answer', an.text, 'source', q.source, 'at', an.created_at) as item
          from questions q join answers an on an.question_id = q.id where q.conversation_id = p_conversation
        union all
        select a.retracted_at, extract(epoch from a.created_at), jsonb_build_object('kind', 'retracted', 'id', a.id, 'text', a.text,
                 'source', a.source, 'at', a.retracted_at)
          from assumptions a where a.conversation_id = p_conversation and a.status = 'retracted') h), '[]'::jsonb));
end $$;

revoke execute on function set_assumption_status(uuid, text, uuid, uuid), current_question(uuid, uuid) from public, anon, authenticated;
grant execute on function set_assumption_status(uuid, text, uuid, uuid), current_question(uuid, uuid) to service_role;
