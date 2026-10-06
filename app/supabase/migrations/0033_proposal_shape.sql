-- CyberOS SDD — schema v0, part 33: an AI proposal keeps the draft's fields and types (finding DR-1 of EVAL-DRYRUN-2026-10-06,
-- C-33 bug path, PRG-455; spec REQ-AI-02 "output is validated ... before application", REQ-J02-01, data table "editable proposal
-- or explicit failure"; treatment chosen by Stephen in session 2026-10-06: refused as invalid_output). Redefines connector_result (0030).
-- 0028 checked only that a proposal is an object, and save_draft stores any JSON, so the GUI could apply a proposal whose lists
-- held objects or which dropped a field. The connector refuses such output as invalid_output (parseProposal); the server checks
-- the same rule on the posted result, against the draft at the job's base version, and refuses a mismatch (422), so nothing
-- with another shape is stored as a proposal whatever the client.
-- The rule (kept in step with proposalShapeIssues in app/connector/runtime.ts): the proposal keeps every field of the draft; it
-- adds only discovery fields; a discovery field has its type (title, intent: string; answered_questions: list of
-- {question, answer} strings; open_questions, assumptions, requirements, acceptance_criteria, plan_tasks, non_goals: list of
-- strings); any other field has the JSON type it has in the draft.

create or replace function proposal_shape_issues(p_proposal jsonb, p_draft jsonb) returns text[] language plpgsql immutable set search_path = public as $$
declare
  d jsonb := case when jsonb_typeof(p_draft) = 'object' then p_draft else '{}'::jsonb end;
  f constant jsonb := '{"title": "string", "intent": "string", "answered_questions": "qa[]", "open_questions": "string[]", "assumptions": "string[]",
    "requirements": "string[]", "acceptance_criteria": "string[]", "plan_tasks": "string[]", "non_goals": "string[]"}';
  v_out text[] := '{}'; k text; v jsonb; w text; x jsonb; i integer;
begin
  if jsonb_typeof(p_proposal) is distinct from 'object' then return array['proposal is not an object']; end if;
  for k in select key from jsonb_each(d) loop
    if not p_proposal ? k then v_out := v_out || format('missing %s', k); end if;
  end loop;
  for k, v in select key, value from jsonb_each(p_proposal) loop
    w := f->>k;
    if w = 'string' then
      if jsonb_typeof(v) <> 'string' then v_out := v_out || format('%s is %s %s, expected a string', k, case when jsonb_typeof(v) ~ '^[aeiou]' then 'an' else 'a' end, jsonb_typeof(v)); end if;
    elsif w is not null then
      if jsonb_typeof(v) <> 'array' then
        v_out := v_out || format('%s is %s %s, expected a list', k, case when jsonb_typeof(v) ~ '^[aeiou]' then 'an' else 'a' end, jsonb_typeof(v));
      else
        for x, i in select e, (n - 1)::integer from jsonb_array_elements(v) with ordinality t(e, n) loop
          if w = 'string[]' and jsonb_typeof(x) <> 'string' then
            v_out := v_out || format('%s[%s] is %s %s, expected a string', k, i, case when jsonb_typeof(x) ~ '^[aeiou]' then 'an' else 'a' end, jsonb_typeof(x));
          elsif w = 'qa[]' and not (jsonb_typeof(x) = 'object' and (select array_agg(key order by key) from jsonb_object_keys(x) key) = array['answer', 'question']
                                    and jsonb_typeof(x->'question') = 'string' and jsonb_typeof(x->'answer') = 'string') then
            v_out := v_out || format('%s[%s] is not {question, answer} strings', k, i);
          end if;
        end loop;
      end if;
    elsif not d ? k then v_out := v_out || format('unexpected field %s', k);
    elsif jsonb_typeof(v) <> jsonb_typeof(d->k) then
      v_out := v_out || format('%s is %s %s, expected %s %s', k, case when jsonb_typeof(v) ~ '^[aeiou]' then 'an' else 'a' end, jsonb_typeof(v),
                               case when jsonb_typeof(d->k) ~ '^[aeiou]' then 'an' else 'a' end, jsonb_typeof(d->k));
    end if;
  end loop;
  return v_out;
end $$;

create or replace function connector_result(p_token_hash text, p_job uuid, p_claim uuid, p_result jsonb, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; v_dev record; v_job inference_jobs; v_base integer; v_current integer; v_draft uuid; v_proposal uuid; v_key text; v_issues text[];
begin
  select * into v_dev from devices where token_hash = p_token_hash and revoked_at is null;
  if not found then raise exception 'ERR_FORBIDDEN: unknown or revoked device' using errcode = 'P0001'; end if;
  v_resp := connector_replay(p_request_id, 'connector_result', v_dev.user_id, p_job); if v_resp is not null then return v_resp; end if;
  if p_result is null or jsonb_typeof(p_result) <> 'object' then raise exception 'ERR_UNPROCESSABLE: result must be an object' using errcode = 'P0001'; end if;
  if jsonb_path_exists(p_result, 'lax $.**.tool_calls') or jsonb_path_exists(p_result, 'lax $.**.function_call')
     or jsonb_path_exists(p_result, 'lax $.** ? (@.type == "tool_use" || @.type == "tool_call" || @.type == "function_call")') then
    raise exception 'ERR_UNPROCESSABLE: tool-call outputs are rejected (inference only)' using errcode = 'P0001';
  end if;
  for v_key in select jsonb_object_keys(p_result) loop
    if v_key not in ('proposal', 'usage', 'observed', 'warnings') then raise exception 'ERR_UNPROCESSABLE: unknown result field %', v_key using errcode = 'P0001'; end if;
  end loop;
  if jsonb_typeof(p_result->'proposal') is distinct from 'object' then raise exception 'ERR_UNPROCESSABLE: proposal must be an object' using errcode = 'P0001'; end if;
  v_job := connector_held_job(v_dev.id, v_dev.user_id, p_job, p_claim);
  perform check_result_assurance(p_job, v_dev.id, coalesce(p_result->'observed', '{}'::jsonb));
  v_draft := (v_job.request->'source_draft'->>'draft_id')::uuid; v_base := (v_job.request->'source_draft'->>'version')::integer;
  -- DR-1: the proposal keeps the shape of the draft it was made from (the content the connector received, 0028 connector_material).
  v_issues := proposal_shape_issues(p_result->'proposal', connector_material(p_job)->'source_draft');
  if cardinality(v_issues) > 0 then
    raise exception 'ERR_UNPROCESSABLE: invalid_output: proposal does not match the draft''s fields: %',
      array_to_string(v_issues[1:10], '; ') || case when cardinality(v_issues) > 10 then format('; and %s more', cardinality(v_issues) - 10) else '' end using errcode = 'P0001';
  end if;
  select current_version into v_current from drafts where id = v_draft;
  insert into proposals (conversation_id, project_id, source, base_version, content, created_by)
    values (v_job.conversation_id, v_job.project_id, 'ai', v_base, p_result->'proposal', v_dev.user_id) returning id into v_proposal;
  update inference_jobs set status = 'completed', result = p_result, result_proposal_id = v_proposal, result_stale = (v_current <> v_base), completed_at = now(), lease_until = null where id = p_job;
  v_resp := jsonb_build_object('status', 'stored', 'job_id', p_job, 'proposal_id', v_proposal, 'stale_draft', v_current <> v_base, 'applied', false,
                               'assurance_tier', p_result->'observed'->'assurance'->>'tier');
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'connector_result', v_dev.user_id, v_resp);
  return v_resp;
end $$;

-- Privileges: service_role only (0012 default privileges; every new or redefined function stated, as since 0013).
revoke execute on function proposal_shape_issues(jsonb, jsonb), connector_result(text, uuid, uuid, jsonb, uuid) from public, anon, authenticated;
grant execute on function proposal_shape_issues(jsonb, jsonb), connector_result(text, uuid, uuid, jsonb, uuid) to service_role;
