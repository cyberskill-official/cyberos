-- CyberOS SDD - schema v0, part 191: the replay of create_pairing_code, and no GOD record row that names a plain pairing code
-- (T-GOD03-04; revision v0.29; DEC-430, DEC-507; spec SPEC v0.38 REQ-GOD-05; plan §25; the review of ea4d103c1, findings L-1
-- and L-2). The number is provisional: it takes the next free number at merge. Security-sensitive (a pairing code is a key):
-- reviewed at high effort.
--
-- create_pairing_code  (L-1) 0186 keeps no code in the request log. Thus a replay of the same request returned
--                    {status: issued} with no code. The screen showed no code and no reason. The log now keeps
--                    {status: issued_before}. A replay answers that status. The screen tells the person to get a new code.
--                    The first answer stays {status: issued, code, expires_in_seconds}.
-- the check          (L-2) 0186 changed the key of pairing_codes to the code's SHA-256. A GOD act or a GOD record entry
--                    written before 0186 can name a pairing_codes row by its plain code. The check finds each god_acts row
--                    and each god_record row of kind pairing_codes whose subject id is not a SHA-256 digest. It takes the
--                    digest of that subject id. The migration stops only when the digest names a pairing_codes row that is
--                    not used and not expired. Such a code is a live key. A used or an expired code is not a key, so the
--                    migration goes on (the review of 2cb808ceb, L-1). The check reads subject_id only. A statement or a
--                    carried entry that quotes a plain code is not in its scope. The check runs only when the migration
--                    runs. It changes no row and no function.
-- Privileges: a patched function keeps its grants.

-- L-2: the check (tests/god_pairing_act.test.ts runs this block)
do $check$
begin
  if exists (select 1 from pairing_codes p
              where p.used_at is null and p.expires_at > now()
                and p.code_sha256 in (select encode(sha256(convert_to(x.subject_id, 'UTF8')), 'hex')
                                        from (select subject_id from god_acts where subject_kind = 'pairing_codes'
                                              union all select subject_id from god_record where subject_kind = 'pairing_codes') x
                                       where x.subject_id !~ '^[0-9a-f]{64}$')) then
    raise exception '0191: a GOD act or a GOD record entry names a pairing code by its plain code. The code is not used and not expired. Wait until the expires_at time of its pairing_codes row. Then run the migration again.';
  end if;
end $check$;

-- L-1: the request log keeps the status issued_before
do $patch$
declare v_def text := pg_get_functiondef('create_pairing_code(uuid, uuid, text)'::regprocedure);
        v_old text := $a$  perform log_and_return(p_request_id, 'create_pairing_code', p_actor, jsonb_build_object('status', 'issued', 'expires_in_seconds', 600));$a$;
        v_new text := $a$  -- a replay of the same request answers issued_before: the code is returned once (0191, the review of ea4d103c1, L-1)
  perform log_and_return(p_request_id, 'create_pairing_code', p_actor, jsonb_build_object('status', 'issued_before'));$a$;
begin
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0191: anchor not found exactly once in create_pairing_code';
  end if;
  execute replace(v_def, v_old, v_new);
end $patch$;
