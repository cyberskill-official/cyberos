-- CyberOS SDD — schema v0, part 34: an empty object is not a {question, answer} pair (finding 1 of the agent review on PR #257,
-- PRG-468, open item pr257-review-findings; rule of DEC-093, follow-up of 0033). Redefines proposal_shape_issues (0033).
-- 0033 compared the sorted keys of an answered_questions item with array['answer', 'question']; for {} the aggregate over no keys
-- is NULL, the comparison NULL and the item passed, while the connector's rule (proposalShapeIssues in app/connector/runtime.ts)
-- refuses it. The keys of an item are now compared as an empty list when it has none, so {} is an issue in both rules. Nothing
-- else in the rule changes; connector_result (0033) calls the function by name and is unchanged.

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
          elsif w = 'qa[]' and not (jsonb_typeof(x) = 'object' and coalesce((select array_agg(key order by key) from jsonb_object_keys(x) key), '{}') = array['answer', 'question']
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

-- Privileges: service_role only (0012 default privileges; every new or redefined function stated, as since 0013).
revoke execute on function proposal_shape_issues(jsonb, jsonb) from public, anon, authenticated;
grant execute on function proposal_shape_issues(jsonb, jsonb) to service_role;
