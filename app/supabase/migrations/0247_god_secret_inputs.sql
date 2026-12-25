-- T-GOD02-14 (REQ-GOD-05, REQ-KEY-08; AC-108; constitution v0.18 C-32; revision v0.44 item L): no input of a GOD act holds a secret value.
-- The inputs of an act stay in its row, in the request log, in the statement and in the GOD record, which is append-only.
-- 1. god_secret_fields() declares the fields once, in two kinds:
--      never    the ciphertext and the nonce of a key: a GOD act never carries them;
--      digest   the digest of a secret: only null or 64 lowercase hexadecimal characters.
--    A digest of content is not in the list. tests/god_acts.test.ts holds the two lists and fails for a digest that is in none.
-- 2. god_secret_inputs() gives the names of the fields of an act that hold a refused value. propose_god_act refuses the act before
--    it writes. The approval state of an act proposed before this migration is secret_in_input, so its approval makes it stale. The
--    installer's god-secret-scan asks the same function.
-- 3. The act of save_provider_key stays declared and is always refused: a key is saved on its own route only.
-- 4. devices.token_hash gets the check that the other digests of secrets have. A row that does not fit held a value that is no digest:
--    the device is revoked, and the SHA-256 of the row's id and the value replaces it. The device pairs again.
-- 5. god_change_readable() says if the fields of a GOD change can be read: an object whose names are all columns of the kind. In
--    another form, a value could pass the check of point 2 and stay in the act, and the act can never apply. So propose_god_act
--    refuses it with core:input_shape before it writes, and repeats no name and no value. The scan names an older act of that form.
-- Not checked: free text, such as a reason. The act route also refuses a whole string that has the shape of a provider key.

create function god_secret_fields() returns table(place text, owner text, field text, kind text)
language sql immutable set search_path = public as $$
  values
    ('column', 'provider_keys', 'ciphertext', 'never'),
    ('column', 'provider_keys', 'nonce', 'never'),
    ('input', 'save_provider_key', 'p_ciphertext', 'never'),
    ('input', 'save_provider_key', 'p_nonce', 'never'),
    ('column', 'devices', 'token_hash', 'digest'),
    ('column', 'god_direction_tokens', 'token_sha256', 'digest'),
    ('column', 'pairing_codes', 'code_sha256', 'digest'),
    ('column', 'pairing_authorizations', 'code_sha256', 'digest'),
    ('column', 'shell_handovers', 'code_hash', 'digest'),
    ('column', 'paired_credentials', 'hash', 'digest'),
    ('column', 'service_credentials', 'credential_sha256', 'digest'),
    ('column', 'installation_settings', 'mail_digest', 'digest'),
    ('input', 'approve_pairing', 'p_code_sha256', 'digest'),
    ('input', 'register_service_identity', 'p_credential_sha256', 'digest'),
    ('input', 'rotate_service_credential', 'p_credential_sha256', 'digest')
$$;
revoke all on function god_secret_fields() from public, anon, authenticated, service_role;

-- The fields of one act that hold a refused value, by name and never by value; empty when there is none. An act of save_provider_key
-- always gives a field: the one that it cannot be without.
create function god_secret_inputs(p_operation text, p_subject_kind text, p_args jsonb) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(f.field order by f.field),
                  case when p_operation = 'save_provider_key' then array['p_ciphertext'] else '{}'::text[] end)
    from (select case when p_operation = 'god_change' then p_args->'p_fields' else p_args end as v) i
    join god_secret_fields() f
      on case when p_operation = 'god_change' then f.place = 'column' and f.owner = p_subject_kind
              else f.place = 'input' and f.owner = p_operation end
   where jsonb_typeof(i.v) = 'object' and i.v ? f.field
     and (f.kind = 'never'
          or not (jsonb_typeof(i.v->f.field) = 'null'
                  or (jsonb_typeof(i.v->f.field) = 'string' and (i.v->>f.field) ~ '^[0-9a-f]{64}$')))
$$;
revoke all on function god_secret_inputs(text, text, jsonb) from public, anon, authenticated, service_role;

-- True when the fields of a GOD change can be read (point 5), and for every other operation. A kind that is no table gives true: the
-- checks of the subject refuse it. An empty object gives true: it holds no value, and the approval refuses it.
create function god_change_readable(p_operation text, p_subject_kind text, p_args jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select case when p_operation is distinct from 'god_change' or not coalesce(god_kind_named(p_subject_kind), false) then true
              when coalesce(jsonb_typeof(p_args->'p_fields'), '') <> 'object' then false
              else not exists (select 1 from jsonb_object_keys(p_args->'p_fields') k
                                where not exists (select 1 from pg_attribute a where a.attrelid = to_regclass(format('public.%I', p_subject_kind))
                                                   and a.attname = k and a.attnum > 0 and not a.attisdropped and a.attgenerated = '')) end
$$;
revoke all on function god_change_readable(text, text, jsonb) from public, anon, authenticated, service_role;

-- the code is never set aside: an act that set it aside would carry the value
do $$
declare v_def text; a record; v_new text;
begin
  for a in select * from (values
    ('god_never_set_aside',
     $a$    ('god:owner_identity_unattended'),$a$,
     $b$    ('god:owner_identity_unattended'),
    -- T-GOD02-14 (0247): the product keeps a secret value out of the inputs of an act (constitution v0.18, C-32)
    ('god:secret_in_input'),$b$),
    ('propose_god_act',
     $a$  -- the rule codes: a set of declared codes, at least one;$a$,
     $b$  -- the fields of a change can be read, so the check after this one sees each value (0247): before any write, and no name is repeated
  if not god_change_readable(p_operation, p_subject_kind, v_args) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the fields to change are an object, and each name is a field of the record' using errcode = 'P0001';
  end if;
  -- no input holds a secret value (0247): before any write, and the field is named, never its value
  if cardinality(god_secret_inputs(p_operation, p_subject_kind, v_args)) > 0 then
    raise exception 'ERR_UNPROCESSABLE: [god:secret_in_input] An input of this GOD act holds a secret value, or a value that is no fingerprint in a field for the fingerprint of a secret. Detail: %', array_to_string(god_secret_inputs(p_operation, p_subject_kind, v_args), ', ') using errcode = 'P0001';
  end if;
  -- the rule codes: a set of declared codes, at least one;$b$),
    ('god_act_approval_state',
     $a$    else 'waits' end$a$,
     $b$    when cardinality(god_secret_inputs(a.operation, a.subject_kind, a.args)) > 0 then 'secret_in_input'   -- proposed before 0247
    else 'waits' end$b$),
    ('god_act_stale_reason',
     $a$  v_input := god_operation_input(a.operation, a.args, a.subject_id);$a$,
     $b$  if cardinality(god_secret_inputs(a.operation, a.subject_kind, a.args)) > 0 then return 'secret_in_input'; end if;   -- 0247
  v_input := god_operation_input(a.operation, a.args, a.subject_id);$b$),
    ('approve_god_act',
     $a$'state', 'stale', 'reason', 'statement_stale')$a$,
     $b$'state', 'stale', 'reason', god_act_stale_reason(a, p_actor))$b$)
  ) t(fn, old, new) loop
    select pg_get_functiondef(p.oid) into strict v_def from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = a.fn;
    if (length(v_def) - length(replace(v_def, a.old, ''))) / length(a.old) <> 1 then
      raise exception 'god_secret_inputs: the anchor of % is not there exactly one time', a.fn;
    end if;
    execute replace(v_def, a.old, a.new);
  end loop;
end $$;

-- the devices whose stored value is no digest: revoked, and the value is gone from the table
do $$
declare v_revoked int; v_replaced int;
begin
  select count(*) filter (where revoked_at is null), count(*) into v_revoked, v_replaced from devices where token_hash !~ '^[0-9a-f]{64}$';
  update devices set revoked_at = coalesce(revoked_at, now()), token_hash = encode(sha256(convert_to(id::text || token_hash, 'UTF8')), 'hex')
   where token_hash !~ '^[0-9a-f]{64}$';
  raise notice 'god_secret_inputs: % device(s) revoked; the stored value of % device(s) replaced', v_revoked, v_replaced;
end $$;
alter table devices add constraint devices_token_hash_check check (token_hash ~ '^[0-9a-f]{64}$');
