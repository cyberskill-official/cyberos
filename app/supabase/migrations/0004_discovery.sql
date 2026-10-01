-- CyberOS SDD — schema v0, part 4: guided discovery (architecture §2 discovery & source:
-- conversations, questions, answers, assumptions; proposals). Spec REQ-J02-01, REQ-J02-02, REQ-J02-05; AC-04.
-- One clarification question is presented at a time; answers and assumptions are preserved; applying a
-- proposal changes only a draft (through save_draft) and never approval. Manual path works with AI absent.

create table if not exists conversations (
  id         uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id),
  draft_id   uuid not null references drafts(id),
  intent     text not null default '',
  status     text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now(),
  created_by uuid not null references users(id)
);

create table if not exists questions (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations(id),
  project_id      uuid not null references projects(id),
  seq             integer not null,
  text            text not null,
  source          text not null default 'manual' check (source in ('manual', 'ai')),
  status          text not null default 'open' check (status in ('open', 'answered', 'skipped')),
  created_at      timestamptz not null default now(),
  created_by      uuid not null references users(id),
  unique (conversation_id, seq)
);

create table if not exists answers (
  id          uuid primary key default gen_random_uuid(),
  question_id uuid not null references questions(id),
  project_id  uuid not null references projects(id),
  text        text not null,
  created_at  timestamptz not null default now(),
  created_by  uuid not null references users(id)
);

create table if not exists assumptions (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations(id),
  project_id      uuid not null references projects(id),
  text            text not null,
  source          text not null default 'manual' check (source in ('manual', 'ai')),
  status          text not null default 'visible' check (status in ('visible', 'confirmed', 'retracted')),
  created_at      timestamptz not null default now(),
  created_by      uuid not null references users(id)
);

-- Editable proposals (from AI or a person). Applying one is a save_draft on the stated base version.
create table if not exists proposals (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations(id),
  project_id      uuid not null references projects(id),
  source          text not null default 'manual' check (source in ('manual', 'ai')),
  base_version    integer not null,
  content         jsonb not null,
  status          text not null default 'proposed' check (status in ('proposed', 'applied', 'conflicted', 'discarded')),
  applied_version integer,
  created_at      timestamptz not null default now(),
  created_by      uuid not null references users(id)
);

alter table conversations enable row level security;
alter table questions     enable row level security;
alter table answers       enable row level security;
alter table assumptions   enable row level security;
alter table proposals     enable row level security;
create policy conversations_member_read on conversations for select using (is_current_member(project_id, auth.uid()));
create policy questions_member_read     on questions     for select using (is_current_member(project_id, auth.uid()));
create policy answers_member_read       on answers       for select using (is_current_member(project_id, auth.uid()));
create policy assumptions_member_read   on assumptions   for select using (is_current_member(project_id, auth.uid()));
create policy proposals_member_read     on proposals     for select using (is_current_member(project_id, auth.uid()));

create or replace function start_conversation(p_project uuid, p_draft uuid, p_intent text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_id uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  if not is_current_member(p_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if not exists (select 1 from drafts where id = p_draft and project_id = p_project) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  insert into conversations (project_id, draft_id, intent, created_by) values (p_project, p_draft, p_intent, p_actor) returning id into v_id;
  v_resp := jsonb_build_object('status', 'started', 'conversation_id', v_id);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'start_conversation', p_actor, v_resp);
  return v_resp;
end $$;

-- Queue a clarification question. Only the lowest-seq open question is ever "current" (one at a time).
create or replace function ask_question(p_conversation uuid, p_text text, p_source text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid; v_seq integer; v_id uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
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

-- The single question presented now (or null), plus visible assumptions — what the GUI shows.
create or replace function current_question(p_conversation uuid, p_actor uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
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
                             from assumptions where conversation_id = p_conversation and status <> 'retracted'), '[]'::jsonb));
end $$;

-- Answer only the current question; answering a later one out of order is refused (one at a time).
create or replace function answer_question(p_question uuid, p_text text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid; v_conv uuid; v_current uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select project_id, conversation_id into v_project, v_conv from questions where id = p_question;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  perform 1 from conversations where id = v_conv for update;
  select id into v_current from questions where conversation_id = v_conv and status = 'open' order by seq limit 1;
  if v_current is distinct from p_question then
    raise exception 'ERR_UNPROCESSABLE: not the current question' using errcode = 'P0001';
  end if;
  insert into answers (question_id, project_id, text, created_by) values (p_question, v_project, p_text, p_actor);
  update questions set status = 'answered' where id = p_question;
  v_resp := jsonb_build_object('status', 'answered', 'question_id', p_question);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'answer_question', p_actor, v_resp);
  return v_resp;
end $$;

create or replace function record_assumption(p_conversation uuid, p_text text, p_source text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid; v_id uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select project_id into v_project from conversations where id = p_conversation;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  insert into assumptions (conversation_id, project_id, text, source, created_by) values (p_conversation, v_project, p_text, p_source, p_actor) returning id into v_id;
  v_resp := jsonb_build_object('status', 'recorded', 'assumption_id', v_id);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'record_assumption', p_actor, v_resp);
  return v_resp;
end $$;

create or replace function set_assumption_status(p_assumption uuid, p_status text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select project_id into v_project from assumptions where id = p_assumption;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if p_status not in ('confirmed', 'retracted') then raise exception 'ERR_UNPROCESSABLE: status must be confirmed or retracted' using errcode = 'P0001'; end if;
  update assumptions set status = p_status where id = p_assumption;
  v_resp := jsonb_build_object('status', p_status, 'assumption_id', p_assumption);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'set_assumption_status', p_actor, v_resp);
  return v_resp;
end $$;

-- Record an editable proposal (manual or AI). It changes nothing until applied.
create or replace function propose(p_conversation uuid, p_base_version integer, p_content jsonb, p_source text, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid; v_id uuid;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select project_id into v_project from conversations where id = p_conversation and status = 'open';
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  insert into proposals (conversation_id, project_id, source, base_version, content, created_by)
    values (p_conversation, v_project, p_source, p_base_version, p_content, p_actor) returning id into v_id;
  v_resp := jsonb_build_object('status', 'proposed', 'proposal_id', v_id);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'propose', p_actor, v_resp);
  return v_resp;
end $$;

-- Apply a proposal (optionally edited first: p_content overrides) = save_draft on its base version.
-- A stale proposal yields the same conflict as any stale save (REQ-J02-04); approval is never touched.
create or replace function apply_proposal(p_proposal uuid, p_content jsonb, p_actor uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_project uuid; v_draft uuid; v_base integer; v_content jsonb; v_status text; v_save jsonb;
begin
  v_resp := replay(p_request_id); if v_resp is not null then return v_resp; end if;
  select p.project_id, c.draft_id, p.base_version, p.content, p.status into v_project, v_draft, v_base, v_content, v_status
    from proposals p join conversations c on c.id = p.conversation_id where p.id = p_proposal;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if not is_current_member(v_project, p_actor) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;
  if v_status <> 'proposed' then raise exception 'ERR_UNPROCESSABLE: proposal already %', v_status using errcode = 'P0001'; end if;
  v_save := save_draft(v_project, v_draft, v_base, coalesce(p_content, v_content), p_actor, gen_random_uuid());
  if v_save->>'status' = 'saved' then
    update proposals set status = 'applied', applied_version = (v_save->>'version')::integer where id = p_proposal;
  else
    update proposals set status = 'conflicted' where id = p_proposal;
  end if;
  v_resp := jsonb_build_object('proposal_id', p_proposal, 'proposal_status', case when v_save->>'status' = 'saved' then 'applied' else 'conflicted' end) || v_save;
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'apply_proposal', p_actor, v_resp);
  return v_resp;
end $$;

revoke all on function start_conversation(uuid, uuid, text, uuid, uuid) from public;
revoke all on function ask_question(uuid, text, text, uuid, uuid) from public;
revoke all on function current_question(uuid, uuid) from public;
revoke all on function answer_question(uuid, text, uuid, uuid) from public;
revoke all on function record_assumption(uuid, text, text, uuid, uuid) from public;
revoke all on function set_assumption_status(uuid, text, uuid, uuid) from public;
revoke all on function propose(uuid, integer, jsonb, text, uuid, uuid) from public;
revoke all on function apply_proposal(uuid, jsonb, uuid, uuid) from public;
