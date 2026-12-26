-- T-GOD03-06, revision v0.44 item I (REQ-GOD-03, REQ-GOD-04; plan section 6 row GOD-02). Provisional number.
-- 1. A GOD change that replaces or empties a value of another act's row, a direction token or a request-log row gets the risk
--    'auditChange', and its statement warns that the old value is gone. Before, only a delete had a warning on the audit trail.
--    Its third part does not say that a later act can change the value back: a rule of the record can refuse that act.
-- 2. The second risk of each standing statement names such a change too. A standing statement that was approved before this migration
--    stays as it was approved.
-- No table changes and no stored row changes. A waiting GOD change that gets the warning is stale: its holder proposes it again.
-- The two functions change by anchor, so a change of the same function by another migration before this one stays.

-- True when a GOD change replaces or empties a value of a row of the audit trail. A field that gets the value it has, and an empty field
-- that gets a value, lose nothing. A row that is not there has nothing to lose. A value of a wrong type gives true: the change will fail
-- later, and until then the approver sees the warning.
create function god_change_loses_audit_value(p_kind text, p_id text, p_fields jsonb) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v_loses boolean;
begin
  if p_kind is null or not (p_kind = any(god_audit_trail_kinds())) or p_fields is null or jsonb_typeof(p_fields) <> 'object' then return false; end if;
  execute format('select exists (select 1 from jsonb_object_keys($2) f
                                  where coalesce(jsonb_typeof(to_jsonb(t) -> f), ''null'') <> ''null'' and to_jsonb(t) -> f is distinct from to_jsonb(x) -> f)
                    from jsonb_populate_record(null::public.%1$I, $1) k join public.%1$I t on %2$s, lateral jsonb_populate_record(t, $2) x',
                 p_kind, god_key_match(p_kind)) into v_loses using god_key_record(p_kind, p_id), p_fields;
  return coalesce(v_loses, false);
exception when data_exception then return true;
end $$;
revoke all on function god_change_loses_audit_value(text, text, jsonb) from public, anon, authenticated, service_role;

create or replace function god_standing_risks() returns text
language sql immutable set search_path = public as $$
  select '- An act that the agent does with no person present can lock the organization owner out of the installation. The way back is the installer''s owner recovery, which the operator runs. It makes the person it names the only organization owner, and it ends every other holding of the override right.' || E'\n'
      || '- Such an act can delete override acts, direction tokens and entries of the request log, or replace or empty a value in them. The override record keeps its own entries, but the deleted rows and the old values are gone. The way back is a restore from a backup made before the act.'
$$;

do $$
declare a record; v_def text;
begin
  for a in select * from (values
    ('public.god_act_risks(text, text[], text, text, jsonb, jsonb)',
     $a$  return v_out;$a$,
     $b$  if p_operation = 'god_change' and god_change_loses_audit_value(p_kind, p_id, p_args->'p_fields') then   -- 0249
    v_out := v_out || 'auditChange'::text;
  end if;
  return v_out;$b$),
    ('public.god_statement(uuid, text, text[], text, text, text, jsonb, uuid, boolean, jsonb)',
     $a$  if 'auditLoss' = any(v_risks) then$a$,
     $b$  if 'auditChange' = any(v_risks) then
    v := v || 'Warning: this act replaces or empties a value in the audit trail: in an override act, a direction token or an entry of the request log. The old value is gone. The override record keeps this statement, which gives the new values, and the fingerprint of the whole row before the change, but no copy of the old value. The way back is a restore from a backup made before this act. A later act can write the old value again only when the rules of that record allow it and a person knows the value.' || E'\n';
  end if;
  if 'auditLoss' = any(v_risks) then$b$),
    ('public.god_statement(uuid, text, text[], text, text, text, jsonb, uuid, boolean, jsonb)',
     $a$         || case when v_ends is null or op.change = 'delete' then op.undo$a$,
     $b$         || case when p_operation = 'god_change' and 'auditChange' = any(v_risks) then 'The override record keeps no copy of the old value. The warning in part 2 names the way back.' || E'\n'   -- 0249
                 when v_ends is null or op.change = 'delete' then op.undo$b$)
  ) t(fn, old, new) loop
    v_def := pg_get_functiondef(a.fn::regprocedure);
    if (length(v_def) - length(replace(v_def, a.old, ''))) / length(a.old) <> 1 then
      raise exception 'god_change_warning: the anchor "%" of % is not there exactly one time', a.old, a.fn;
    end if;
    execute replace(v_def, a.old, a.new);
  end loop;
end $$;
