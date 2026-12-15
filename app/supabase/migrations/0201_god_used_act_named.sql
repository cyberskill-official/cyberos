-- CyberOS SDD - schema v0, part 201: the used GOD act of the act path is named by the call (T-GOD03-02; revision v0.30 R7, Q7 A
-- and Q7 (ii); DEC-512, DEC-517; spec REQ-GOD-11, AC-89; ADR-016 point 4; ADR-017 point 4; plan section 24a). The number is
-- provisional: it takes the next free number at merge. Security-sensitive (access rules): reviewed at high effort.
--
-- The rule (spec REQ-GOD-11, SPEC v0.39): approve_god_act and create_direction_token take the act as an argument (p_god_act) and
-- use it once, by use_god_act, in their own transaction. They use it only when it is applied and unused, its holder is the caller,
-- it names the code, and its subject is the call's own subject. For approve_god_act the subject is the act to approve (kind
-- god_acts). For create_direction_token it is the token's person (kind users), with the digest of the token's person, operation and
-- expiry. Then god_set_aside returns true for that code once.
--
-- god_used_act_operations  new: the two used-act operations, with their subject kind, effect and undo note. They are not declared
--                          operations: fn is null, so god_run_operation runs nothing for them (as for run_job). god.ts
--                          GOD_USED_ACT_OPERATIONS gives the same rows.
-- god_act_operations       new: god_operations() and god_used_act_operations() together. propose_god_act, approve_god_act and
--                          god_statement read it, so an act of a used-act operation is proposed, approved and stated.
-- god_direction_token_subject_sha256  new: the SHA-256 of the canonical JSON of the token's person, the operation and the expiry
--                          (UTC, microseconds). Null for an expiry that is not a time.
-- god_act_subject_sha256   (the operation form) the digest of create_direction_token on users is the token's digest.
-- god_subject_digest       gives that digest to the holder before the proposal.
-- propose_god_act          reads god_act_operations(). A used act of create_direction_token takes one argument, p_expires_at, a
--                          time; a used act of approve_god_act takes none.
-- use_god_act              takes the two pairs (approve_god_act, god_acts) and (create_direction_token, users), each only when the
--                          act names a code that the call raises. The use names the act for the transaction in the setting
--                          cyberos.god_used_act.
-- god_act_use_state, god_acts_guard  the two operations are usable once, as run_job, queue_inference and create_pairing_code are.
-- god_set_aside            also answers true for a code that the act used in this transaction names, on its subject.
-- approve_god_act, create_direction_token  take p_god_act. The old signatures are dropped. They use the named act and ask
--                          god_set_aside for a channel that is not a browser session. create_direction_token does the same for
--                          an expiry past 90 days. They clear cyberos.god_used_act after their guards, so the set-aside counts
--                          once. approve_god_act takes the owner lock and the GOD record's lock before the use, in the order of
--                          the approval (review of 50bfeead3, M-1).
-- god_rule_texts           channel:paired_not_god leaves the rule codes (Q7 (ii)): no function raises it, so an act that named it
--                          would set nothing aside. channels.ts CHANNEL_CODES keeps it.
-- No data changes. Privileges: no role runs the new functions (anon, authenticated and service_role included; review of
-- 50bfeead3, M-2). The two new signatures are granted to service_role, as the old ones were.

create function migration_0201_patch(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0201: anchor not found exactly once in %: %', p_fn, left(p_old, 120);
  end if;
  execute replace(v_def, p_old, p_new);
end $$;

-- the two used-act operations (REQ-GOD-11, SPEC v0.39): not declared operations, so fn is null and god_run_operation runs nothing
create function god_used_act_operations()
 returns table(name text, fn text, subject_kind text, id_arg text, kind_arg text, change text, effect text, undo text)
 language sql
 immutable
 set search_path to 'public'
as $function$
  values
    ('approve_god_act', null::text, 'god_acts', null::text, null::text, 'none',
     'Lets the holder approve the GOD act named as the subject once, with a credential, outside a signed-in browser session. The holder uses this act within fifteen minutes of its approval.',
     'It is not undone by this act: the approval it lets through applies the act named as the subject, and that act''s own entry stays.'),
    ('create_direction_token', null::text, 'users', null::text, null::text, 'none',
     'Lets the holder named as the subject make one direction token with the expiry below. The rule codes below name what the act lets through: a credential, an expiry past 90 days, or both. The holder uses this act within fifteen minutes of its approval.',
     'It is not undone by this act: the token is revoked on the Organization screen, or it lapses at its expiry.')
$function$;

create function god_act_operations()
 returns table(name text, fn text, subject_kind text, id_arg text, kind_arg text, change text, effect text, undo text)
 language sql
 immutable
 set search_path to 'public'
as $function$
  select * from god_operations() union all select * from god_used_act_operations()
$function$;

-- the digest of a direction token that is not made yet: its person, the operation and its expiry (REQ-GOD-11, SPEC v0.39)
create function god_direction_token_subject_sha256(p_person uuid, p_expires_at text)
 returns text
 language plpgsql
 stable
 set search_path to 'public'
as $function$
declare v timestamptz;
begin
  if p_person is null or p_expires_at is null then return null; end if;
  begin v := p_expires_at::timestamptz; exception when others then return null; end;
  if v is null or not isfinite(v) then return null; end if;
  return encode(sha256(convert_to(god_canonical_json(jsonb_build_object('person', p_person, 'operation', 'create_direction_token',
    'expires_at', to_char(v at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'))), 'UTF8')), 'hex');
end $function$;
revoke execute on function god_used_act_operations() from public, anon, authenticated, service_role;
revoke execute on function god_act_operations() from public, anon, authenticated, service_role;
revoke execute on function god_direction_token_subject_sha256(uuid, text) from public, anon, authenticated, service_role;

select migration_0201_patch('god_act_subject_sha256(text,text,text,jsonb)',
$a$  return god_act_subject_sha256(p_kind, p_id, p_input);
end $a$,
$a$  -- a direction token that is not made yet (revision v0.30, R7): the digest of its person, the operation and its expiry
  if p_operation = 'create_direction_token' and p_kind = 'users' then
    if not exists (select 1 from users u where u.id = try_uuid(p_id)) then return null; end if;
    return god_direction_token_subject_sha256(try_uuid(p_id), p_input->'inputs'->>'p_expires_at');
  end if;
  return god_act_subject_sha256(p_kind, p_id, p_input);
end $a$);

select migration_0201_patch('god_subject_digest(text,text,uuid,text,jsonb,text)',
$a$  elsif not god_kind_named(p_kind) then$a$,
$a$  elsif p_operation = 'create_direction_token' and p_kind = 'users' then
    -- a used act of create_direction_token (revision v0.30, R7): the token's person, the operation and the expiry in the arguments
    if p_args is not null and jsonb_typeof(p_args) <> 'object' then raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the arguments are an object' using errcode = 'P0001'; end if;
    v_id := try_uuid(p_id)::text;
    v := case when v_id is null then null
              else god_act_subject_sha256(p_operation, p_kind, v_id, god_operation_input(p_operation, coalesce(p_args, '{}'::jsonb), v_id)) end;
  elsif not god_kind_named(p_kind) then$a$);

-- propose_god_act: the used-act operations are read with the declared ones
select migration_0201_patch('propose_god_act(text,jsonb,text,text,text,jsonb,text,text,uuid,uuid,text)',
$a$  select * into op from god_operations() o where o.name = p_operation;$a$,
$a$  select * into op from god_act_operations() o where o.name = p_operation;   -- the used-act operations too (revision v0.30, R7)$a$);
select migration_0201_patch('propose_god_act(text,jsonb,text,text,text,jsonb,text,text,uuid,uuid,text)',
$a$    if k in ('p_actor', 'p_request_id', 'p_channel', coalesce(op.id_arg, ''), coalesce(op.kind_arg, '')) or coalesce(v_fixed ? k, false) or op.fn is null
       or not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                       where n.nspname = 'public' and p.proname = op.fn and k = any(p.proargnames)) then$a$,
$a$    -- a used act of create_direction_token takes its expiry only (revision v0.30, R7); any other operation with no function, none
    if k in ('p_actor', 'p_request_id', 'p_channel', coalesce(op.id_arg, ''), coalesce(op.kind_arg, '')) or coalesce(v_fixed ? k, false)
       or (op.fn is null and not (p_operation = 'create_direction_token' and k = 'p_expires_at'))
       or not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                       where n.nspname = 'public' and p.proname = coalesce(op.fn, p_operation) and k = any(p.proargnames)) then$a$);
select migration_0201_patch('propose_god_act(text,jsonb,text,text,text,jsonb,text,text,uuid,uuid,text)',
$a$  -- an override names the rule it records among the act's codes$a$,
$a$  -- a used act of create_direction_token names the token's expiry, a time (revision v0.30, R7)
  if p_operation = 'create_direction_token' and op.fn is null
     and (not (v_args ? 'p_expires_at') or god_direction_token_subject_sha256(p_actor, v_args->>'p_expires_at') is null) then
    raise exception 'ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: name the direction token''s expiry (p_expires_at), a date and time' using errcode = 'P0001';
  end if;
  -- an override names the rule it records among the act's codes$a$);

-- approve_god_act reads an act's operation from the same list
select migration_0201_patch('approve_god_act(uuid,text,uuid,uuid,text)',
$a$  select * into op from god_operations() o where o.name = a.operation;$a$,
$a$  select * into op from god_act_operations() o where o.name = a.operation;   -- the used-act operations too (revision v0.30, R7)$a$);

select migration_0201_patch('god_statement(uuid,text,text[],text,text,text,jsonb,uuid,boolean,jsonb)',
$a$  select * into op from god_operations() o where o.name = p_operation;$a$,
$a$  select * into op from god_act_operations() o where o.name = p_operation;   -- the used-act operations too (revision v0.30, R7)$a$);

-- use_god_act: the two pairs of the act path, each only when the act names a code that the call raises
select migration_0201_patch('use_god_act(uuid,text,text,text,uuid)',
$a$     and ((p_operation, p_subject_kind) in (('run_job', 'job_route'), ('queue_inference', 'conversations'), ('create_pairing_code', 'users'))$a$,
$a$     and ((p_operation, p_subject_kind) in (('run_job', 'job_route'), ('queue_inference', 'conversations'), ('create_pairing_code', 'users'),
                                            -- the act path's used acts, named by the call (revision v0.30, R7)
                                            ('approve_god_act', 'god_acts'), ('create_direction_token', 'users'))$a$);
select migration_0201_patch('use_god_act(uuid,text,text,text,uuid)',
$a$     -- the rule-code condition: job:scheduler_only for run_job; none for the other two, whose codes are what the use sets aside$a$,
$a$     -- the rule-code condition: job:scheduler_only for run_job; a code that the call raises for the two used acts of the act path;
     -- none for queue_inference and create_pairing_code, whose codes are what the use sets aside$a$);
select migration_0201_patch('use_god_act(uuid,text,text,text,uuid)',
$a$     and (p_operation <> 'run_job' or 'job:scheduler_only' = any(a.rule_codes))
   for update;$a$,
$a$     and (p_operation <> 'run_job' or 'job:scheduler_only' = any(a.rule_codes))
     -- an act of the act path names a code that its call raises (revision v0.30, R7)
     and (p_operation <> 'approve_god_act' or 'channel:approval_needs_session' = any(a.rule_codes))
     and (p_operation <> 'create_direction_token' or a.rule_codes && array['channel:approval_needs_session', 'god:direction_expiry_too_far'])
   for update;$a$);
select migration_0201_patch('use_god_act(uuid,text,text,text,uuid)',
$a$  if p_operation in ('queue_inference', 'god_read') then perform set_config('cyberos.god_act', p_act::text, true); end if;$a$,
$a$  if p_operation in ('queue_inference', 'god_read') then perform set_config('cyberos.god_act', p_act::text, true); end if;
  -- a used act of the act path names the act for the transaction, so god_set_aside finds it; the calling function clears the
  -- setting after its guards (revision v0.30, R7)
  if p_operation in ('approve_god_act', 'create_direction_token') then perform set_config('cyberos.god_used_act', p_act::text, true); end if;$a$);

select migration_0201_patch('god_act_use_state(god_acts)',
$a$      or not (a.operation in ('queue_inference', 'create_pairing_code')$a$,
$a$      or not (a.operation in ('queue_inference', 'create_pairing_code', 'approve_god_act', 'create_direction_token')$a$);

select migration_0201_patch('god_acts_guard()',
$a$            and (old.operation in ('run_job', 'queue_inference', 'create_pairing_code')$a$,
$a$            and (old.operation in ('run_job', 'queue_inference', 'create_pairing_code', 'approve_god_act', 'create_direction_token')$a$);

-- god_set_aside: a code that the act used in this transaction names, on its subject (revision v0.30, R7)
select migration_0201_patch('god_set_aside(text,text,text)',
$a$begin
  if v_act is null or p_code is null or p_kind is null or p_id is null$a$,
$a$begin
  -- the used act of the act path, used in this transaction (revision v0.30, R7): use_god_act names it in cyberos.god_used_act for
  -- its two used-act operations only, and the calling function clears the setting after its guards, so the set-aside counts once.
  -- This text names no function in a literal: the walk of keys_export_denylist.test.ts follows each such name.
  if p_code is not null and p_kind is not null and p_id is not null
     and not exists (select 1 from god_never_set_aside() n where n.code = p_code)
     and not exists (select 1 from god_not_a_rule_codes() n where n.code = p_code)
     and exists (select 1 from god_acts u
                  where u.id = try_uuid(nullif(current_setting('cyberos.god_used_act', true), '')) and u.state = 'applied'
                    and u.used_txid = txid_current()
                    and p_code = any(u.rule_codes) and u.subject_kind = p_kind and u.subject_id = p_id) then
    return true;
  end if;
  if v_act is null or p_code is null or p_kind is null or p_id is null$a$);

-- approve_god_act: the new argument p_god_act, and the channel guard that uses it
do $$
declare v_def text := pg_get_functiondef('approve_god_act(uuid,text,uuid,uuid,text)'::regprocedure);
        v_sig text := $s$p_request_id uuid, p_channel text DEFAULT 'session'::text)$s$;
        v_old text := $o$begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  perform set_config('cyberos.god_act_fn', 'approve_god_act', true);$o$;
        v_new text := $n$begin
  if p_channel is distinct from 'session' and p_god_act is null then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;
  -- The channel guard above comes first (REQ-CH-06; ADR-017 point 4). A channel that is not a browser session is refused at
  -- once when the call names no used GOD act. Only a used act named by the call sets the code aside, once (revision v0.30,
  -- R7; spec REQ-GOD-11).
  -- Then the owner lock and the GOD record's lock, in one place, on every path that goes on. The condition of the owner lock is
  -- read once. The use of a used act below takes the GOD record's lock in its shared form, so it comes after both locks. Thus
  -- no path takes the GOD record's lock and then the owner lock (reviews of 50bfeead3, M-1, and of 0693992d5, L-A).
  -- An act of hand_over_org_admin takes the owner lock before the GOD record's lock (0177). hand_over_org_admin and
  -- move_org_admin take the two locks in this order. Without this order, the act holds god:record and waits for
  -- installation_settings, and a handover holds installation_settings and waits for god:record (review of e10bed65c, M1).
  -- Only a party of a proposed act takes the owner lock (review of c5448bb62, low 1). The checks under the GOD record's lock
  -- below do not change.
  if exists (select 1 from god_acts g join god_operations() o on o.name = g.operation
              where g.id = p_act and o.fn = 'hand_over_org_admin' and g.state = 'proposed' and p_actor is not null
                and (p_actor = coalesce(g.directing_user_id, g.holder) or p_actor = g.holder or is_org_admin(p_actor))) then
    lock table installation_settings in exclusive mode;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));      -- the GOD record's lock first (ADR-016 point 3)
  if p_channel is distinct from 'session' then
    -- The used act: its holder is the caller, it names the code, and its subject is the act to approve. A replay of the same
    -- request answers as before and uses nothing.
    v_resp := replay(p_request_id, 'approve_god_act', p_actor); if v_resp is not null then return v_resp; end if;
    perform use_god_act(p_god_act, 'approve_god_act', 'god_acts', p_act::text, p_actor);
    if not god_set_aside('channel:approval_needs_session', 'god_acts', p_act::text) then
      raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
    end if;
    perform set_config('cyberos.god_used_act', '', true);   -- the set-aside counts once
  end if;
  perform set_config('cyberos.god_act_fn', 'approve_god_act', true);$n$;
        v_locks text := $l$  -- An act of hand_over_org_admin takes the owner lock before the GOD record's lock (0177; before it, cancel_owner_recovery's act
  -- did). hand_over_org_admin and move_org_admin
  -- take the two locks in this order. Without this order, the act holds god:record and waits for installation_settings. Then a
  -- handover holds installation_settings and waits for god:record (review of e10bed65c, M1).
  -- Only a party of a proposed act takes the owner lock (review of c5448bb62, low 1). The checks under the GOD record's lock
  -- below do not change.
  if exists (select 1 from god_acts g join god_operations() o on o.name = g.operation
              where g.id = p_act and o.fn = 'hand_over_org_admin' and g.state = 'proposed' and p_actor is not null
                and (p_actor = coalesce(g.directing_user_id, g.holder) or p_actor = g.holder or is_org_admin(p_actor))) then
    lock table installation_settings in exclusive mode;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));      -- the GOD record's lock first (ADR-016 point 3)
$l$;
begin
  if (length(v_def) - length(replace(v_def, v_sig, ''))) / length(v_sig) <> 1 or (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1
     or (length(v_def) - length(replace(v_def, v_locks, ''))) / length(v_locks) <> 1 then
    raise exception '0201: an anchor of approve_god_act is not found exactly once';
  end if;
  -- the lock block moves to the start of the body (v_new); its old place keeps a pointer
  v_def := replace(replace(replace(v_def, v_locks, $p$  -- the owner lock and the GOD record's lock are taken at the start of the body (revision v0.30)
$p$), v_sig, $s$p_request_id uuid, p_god_act uuid DEFAULT NULL::uuid, p_channel text DEFAULT 'session'::text)$s$), v_old, v_new);
  drop function approve_god_act(uuid, text, uuid, uuid, text);
  execute v_def;
end $$;
revoke all on function approve_god_act(uuid, text, uuid, uuid, uuid, text) from public;
grant execute on function approve_god_act(uuid, text, uuid, uuid, uuid, text) to service_role;

-- create_direction_token: the new argument p_god_act, the channel guard and the 90-day limit that use it
do $$
declare v_def text := pg_get_functiondef('create_direction_token(uuid,text,timestamptz,text,uuid,uuid,text)'::regprocedure);
        v_sig text := $s$p_request_id uuid, p_channel text DEFAULT 'session'::text)$s$;
        v_old1 text := $o$begin
  if p_channel is distinct from 'session' then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;$o$;
        v_new1 text := $n$begin
  if p_god_act is not null and (p_channel is distinct from 'session' or p_expires_at > direction_token_expiry(now(), 'infinity'::timestamptz)) then
    -- a channel that is not a browser session (REQ-CH-06) and an expiry past 90 days: only a used GOD act named by the call sets
    -- either code aside, once (revision v0.30, R7; spec REQ-GOD-11). The act's holder is the caller, it names the code, and its
    -- subject is the token's person, with the digest of the token's person, the operation and the expiry. A replay of the same
    -- request answers as before and uses nothing.
    v_resp := replay(p_request_id, 'create_direction_token', p_actor); if v_resp is not null then return v_resp; end if;
    perform use_god_act(p_god_act, 'create_direction_token', 'users', p_actor::text, p_actor);
    if (select a.subject_sha256 from god_acts a where a.id = p_god_act)
       is distinct from god_direction_token_subject_sha256(p_actor, p_expires_at::text) then
      raise exception 'ERR_FORBIDDEN: [god:act_not_usable] This GOD act cannot be used here: it is not applied, already used, too old, of another holder or subject, or its holder is no longer a current GOD holder. Detail: the act names another expiry' using errcode = 'P0001';
    end if;
  end if;
  if p_channel is distinct from 'session' and not god_set_aside('channel:approval_needs_session', 'users', p_actor) then
    raise exception 'ERR_FORBIDDEN: [channel:approval_needs_session] An approval is given only in the person''s signed-in browser session, never with a credential.' using errcode = 'P0001';
  end if;$n$;
        v_old2 text := $o$  if p_expires_at > direction_token_expiry(now(), 'infinity'::timestamptz) then
    raise exception 'ERR_UNPROCESSABLE: [god:direction_expiry_too_far] A direction token lasts at most 90 days from when it is made.' using errcode = 'P0001';
  end if;$o$;
        v_new2 text := $n$  if p_expires_at > direction_token_expiry(now(), 'infinity'::timestamptz)
     and not god_set_aside('god:direction_expiry_too_far', 'users', p_actor) then
    raise exception 'ERR_UNPROCESSABLE: [god:direction_expiry_too_far] A direction token lasts at most 90 days from when it is made.' using errcode = 'P0001';
  end if;
  perform set_config('cyberos.god_used_act', '', true);   -- the set-aside counts once (revision v0.30, R7)$n$;
begin
  if (length(v_def) - length(replace(v_def, v_sig, ''))) / length(v_sig) <> 1 or (length(v_def) - length(replace(v_def, v_old1, ''))) / length(v_old1) <> 1
     or (length(v_def) - length(replace(v_def, v_old2, ''))) / length(v_old2) <> 1 then
    raise exception '0201: an anchor of create_direction_token is not found exactly once';
  end if;
  v_def := replace(replace(replace(v_def, v_sig, $s$p_request_id uuid, p_god_act uuid DEFAULT NULL::uuid, p_channel text DEFAULT 'session'::text)$s$),
                           v_old1, v_new1), v_old2, v_new2);
  drop function create_direction_token(uuid, text, timestamptz, text, uuid, uuid, text);
  execute v_def;
end $$;
revoke all on function create_direction_token(uuid, text, timestamptz, text, uuid, uuid, uuid, text) from public;
grant execute on function create_direction_token(uuid, text, timestamptz, text, uuid, uuid, uuid, text) to service_role;

-- channel:paired_not_god leaves the rule codes (revision v0.30, Q7 (ii)): no function raises it
select migration_0201_patch('god_rule_texts()',
$a$    ('channel:paired_not_god', 'A paired credential is never a GOD holding.', 'What the act lets through stays recorded; this act does not undo it.'),
$a$, '');

drop function migration_0201_patch(text, text, text);
