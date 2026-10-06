-- CyberOS SDD — schema v0, part 35: members file discovery records as manual; source 'ai' is the connector's (DEC-094 for
-- proposals; the in-session choice of PRG-486 for questions and assumptions; open items member-ai-source-proposals and
-- member-ai-source-other). Redefines propose, ask_question and record_assumption (0004).
-- The three functions stored the source the caller gave, and the members' routes passed source "ai" through, so a member could
-- file any content labelled as AI output: for a proposal outside the shape check of 0033 (DEC-093) and with self-declared
-- provenance. Each now refuses any source other than 'manual' (ERR_UNPROCESSABLE, 422), whatever the client; the routes refuse
-- "ai" first. The only writer of source 'ai' is connector_result (0033), which inserts proposals directly and checks their
-- shape. Existing rows are not touched; the tables' check constraints (0004) still allow 'ai' for the connector's proposals.

create or replace function propose(p_conversation uuid, p_base_version integer, p_content jsonb, p_source text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid; v_id uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  if p_source is distinct from 'manual' then raise exception 'ERR_UNPROCESSABLE: source must be manual; AI output comes only from the connector' using errcode = 'P0001'; end if;
  select project_id into v_project from conversations where id = p_conversation and status = 'open';
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  insert into proposals (conversation_id, project_id, source, base_version, content, created_by)
    values (p_conversation, v_project, p_source, p_base_version, p_content, p_actor) returning id into v_id;
  v_resp := jsonb_build_object('status', 'proposed', 'proposal_id', v_id);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'propose', p_actor, v_resp);
  return v_resp;
end $$;

create or replace function ask_question(p_conversation uuid, p_text text, p_source text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid; v_seq integer; v_id uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  if p_source is distinct from 'manual' then raise exception 'ERR_UNPROCESSABLE: source must be manual; AI output comes only from the connector' using errcode = 'P0001'; end if;
  select project_id into v_project from conversations where id = p_conversation and status = 'open';
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  perform 1 from conversations where id = p_conversation for update;
  select coalesce(max(seq), 0) + 1 into v_seq from questions where conversation_id = p_conversation;
  insert into questions (conversation_id, project_id, seq, text, source, created_by) values (p_conversation, v_project, v_seq, p_text, p_source, p_actor) returning id into v_id;
  v_resp := jsonb_build_object('status', 'queued', 'question_id', v_id, 'seq', v_seq);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'ask_question', p_actor, v_resp);
  return v_resp;
end $$;

create or replace function record_assumption(p_conversation uuid, p_text text, p_source text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid; v_id uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  if p_source is distinct from 'manual' then raise exception 'ERR_UNPROCESSABLE: source must be manual; AI output comes only from the connector' using errcode = 'P0001'; end if;
  select project_id into v_project from conversations where id = p_conversation;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  insert into assumptions (conversation_id, project_id, text, source, created_by) values (p_conversation, v_project, p_text, p_source, p_actor) returning id into v_id;
  v_resp := jsonb_build_object('status', 'recorded', 'assumption_id', v_id);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'record_assumption', p_actor, v_resp);
  return v_resp;
end $$;

-- Privileges: service_role only (0012 default privileges; every new or redefined function stated, as since 0013).
revoke execute on function propose(uuid, integer, jsonb, text, uuid, uuid), ask_question(uuid, text, text, uuid, uuid),
  record_assumption(uuid, text, text, uuid, uuid) from public, anon, authenticated;
grant execute on function propose(uuid, integer, jsonb, text, uuid, uuid), ask_question(uuid, text, text, uuid, uuid),
  record_assumption(uuid, text, text, uuid, uuid) to service_role;
