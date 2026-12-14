-- CyberOS SDD - schema v0, part 186: the review fixes of fc59262e5 for the subject keys of a GOD act (T-GOD03-04; revision v0.29;
-- DEC-430, DEC-507; spec SPEC v0.38 REQ-GOD-05; plan §25; the C-37 review of fc59262e5, finding H-6, and the audit of the write
-- functions). The number is provisional: it takes the next free number at merge. Security-sensitive (a pairing code is a key):
-- reviewed at high effort.
--
-- pairing_codes      (H-6) the table keeps the SHA-256 of a pairing code, never the code (plan §25: a paired credential is never
--                    logged; REQ-GOD-05: a key's plain form is a fact). The column code becomes code_sha256, its primary key. An
--                    act on a pairing_codes row, its entry and its statement name the digest, so the GOD record holds no live code.
-- create_pairing_code  stores the digest and returns the plain code once. Its request_log copy keeps no code. Thus a replay of
--                    the same request returns no code, and the person asks for a new code. The GUI sends a new request id at
--                    each click.
-- pair_device        hashes the code that it takes, after the code is normalized, and finds the row by the digest.
-- export_snapshot    a create_pairing_code response that an earlier version logged with its code is omitted while that code is
--                    live, found by the code's digest.
-- god_act_subject_lock, god_delete_files  0180 recreated them and kept EXECUTE for service_role, which the earlier forms did not
--                    have. Only database functions call them, so no role gets EXECUTE (the maintenance audit of write functions).
-- redeem_pairing_code takes the digest of a code already (0163), and it is not changed.
-- Privileges: a patched function keeps its grants.

create function migration_0186_patch(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0186: anchor not found exactly once in %: %', p_fn, left(p_old, 120);
  end if;
  execute replace(v_def, p_old, p_new);
end $$;


-- ---------------------------------------------------------------------------------------------------------------------------------
-- the two functions that only database functions call
revoke execute on function god_act_subject_lock(text, text, text, text, boolean), god_delete_files(text, text)
  from public, anon, authenticated, service_role;


-- ---------------------------------------------------------------------------------------------------------------------------------
-- H-6: a pairing code is kept as its SHA-256
update pairing_codes set code = encode(sha256(convert_to(code, 'UTF8')), 'hex');
alter table pairing_codes rename column code to code_sha256;
alter table pairing_codes rename constraint pairing_codes_pkey to pairing_codes_code_sha256_pkey;
alter table pairing_codes add constraint pairing_codes_code_sha256_check check (code_sha256 ~ '^[0-9a-f]{64}$');

select migration_0186_patch('create_pairing_code(uuid, uuid, text)',
$a$  insert into pairing_codes (code, user_id, expires_at, god_act_id) values (v_code, p_actor, now() + interval '10 minutes', v_act);
  return log_and_return(p_request_id, 'create_pairing_code', p_actor, jsonb_build_object('status', 'issued', 'code', v_code, 'expires_in_seconds', 600));$a$,
$a$  -- the table keeps the code's digest; the code is returned once, and the request log keeps no code (0186, the review of
  -- fc59262e5, H-6)
  insert into pairing_codes (code_sha256, user_id, expires_at, god_act_id)
    values (encode(sha256(convert_to(v_code, 'UTF8')), 'hex'), p_actor, now() + interval '10 minutes', v_act);
  perform log_and_return(p_request_id, 'create_pairing_code', p_actor, jsonb_build_object('status', 'issued', 'expires_in_seconds', 600));
  return jsonb_build_object('status', 'issued', 'code', v_code, 'expires_in_seconds', 600);$a$);

select migration_0186_patch('pair_device(text, text, text)',
$a$        c_ceiling constant integer := 1000; c_window constant interval := interval '10 minutes';
begin$a$,
$a$        c_ceiling constant integer := 1000; c_window constant interval := interval '10 minutes';
        v_sha text := encode(sha256(convert_to(v_code, 'UTF8')), 'hex');   -- the row is found by the code's digest (0186, H-6)
begin$a$);
select migration_0186_patch('pair_device(text, text, text)',
$a$  select user_id, god_act_id into v_user, v_act from pairing_codes where code = v_code and used_at is null and expires_at > now();$a$,
$a$  select user_id, god_act_id into v_user, v_act from pairing_codes where code_sha256 = v_sha and used_at is null and expires_at > now();$a$);
select migration_0186_patch('pair_device(text, text, text)',
$a$  select user_id into v_user from pairing_codes where code = v_code and used_at is null and expires_at > now() for update;$a$,
$a$  select user_id into v_user from pairing_codes where code_sha256 = v_sha and used_at is null and expires_at > now() for update;$a$);
select migration_0186_patch('pair_device(text, text, text)',
$a$    update pairing_codes set used_at = now() where code = v_code;$a$,
$a$    update pairing_codes set used_at = now() where code_sha256 = v_sha;$a$);

select migration_0186_patch('export_snapshot()',
$a$                              'where p.code = x.response->>''code'' and p.used_at is null and p.expires_at > now()))'$a$,
$a$                              'where p.code_sha256 = encode(sha256(convert_to(x.response->>''code'', ''UTF8'')), ''hex'') '
                              'and p.used_at is null and p.expires_at > now()))'$a$);

drop function migration_0186_patch(text, text, text);
