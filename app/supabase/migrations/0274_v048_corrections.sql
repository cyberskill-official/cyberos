-- CyberOS SDD - schema v0, part 274: the 30-day limit of a workstation confirmation stays outside a GOD act (state audit M-2; revision v0.48
-- item A; REQ-GOD-05; DEC-083), and each pairing records what ended it (state audit L-8; revision v0.48 item D; DEC-248 clauses 1 and 4).
-- It depends on 0268, 0269 and 0273. The number is provisional: it is taken as the next free one at merge.
-- Security-sensitive (access rules): reviewed at high effort.
--
-- The limit. record_attestation asked god_set_aside for sdd:attestation_too_long, stored the later expiry and answered it, and
-- current_attestation answered it too. attestation_ends_at and attestation_listing held the limit, so the workstation stopped after 30 days.
-- The code joins god_never_set_aside() and leaves god_rule_texts(). record_attestation refuses a later expiry, also in a GOD act, and it and
-- current_attestation answer attestation_ends_at. device_attestations_limit refuses a GOD change that extends the time. A row that a GOD act wrote before keeps its stored expiry, and each reader answers its end.
-- An act that names the code and still waits can never apply. It becomes stale here, as 0163 did for the acts of its kind.
--
-- The end cause. used_at with no credential_id had two causes: a refused redemption and the end of the admission. The same is true for
-- pairing_codes. end_cause is written where used_at is written.
-- Rollback: this part is forward-only. To undo it, a later part patches the bodies back and drops the two columns.

create function v0274_patch(p_fn text, p_old text, p_new text) returns void
language plpgsql set search_path = public as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0274: the anchor "%" is not found exactly one time in %', left(p_old, 120), p_fn;
  end if;
  execute replace(v_def, p_old, p_new);
end $$;
revoke all on function v0274_patch(text, text, text) from public, anon, authenticated, service_role;

-- ---------- item A: the limit ----------
select v0274_patch('god_never_set_aside()', $a$    ('sdd:holding_revoked'),   -- T-GOD03-11: a fact, not a rule$a$, $a$    ('sdd:holding_revoked'),   -- T-GOD03-11: a fact, not a rule
    -- 0274 (revision v0.48, constitution v0.21, C-32): the 30-day limit of a workstation confirmation (DEC-083)
    ('sdd:attestation_too_long'),$a$);
select v0274_patch('god_rule_texts()', $a$
    ('sdd:attestation_too_long', 'This is refused because a workstation confirmation is valid for at most 30 days. Give an earlier expiry.', 'What the act lets through stays recorded; this act does not undo it.'),$a$, '');
select v0274_patch('record_attestation(uuid, text, text, jsonb, timestamptz, uuid, uuid)', $a$
    if not god_set_aside('sdd:attestation_too_long', 'devices', p_device) then raise exception 'ERR_UNPROCESSABLE: [sdd:attestation_too_long] This is refused because a workstation confirmation is valid for at most 30 days. Give an earlier expiry. Detail: an attestation is valid at most 30 days (DEC-083)' using errcode = 'P0001'; end if;$a$, $a$
    raise exception 'ERR_UNPROCESSABLE: [sdd:attestation_too_long] This is refused because a workstation confirmation is valid for at most 30 days. Give an earlier expiry. Detail: an attestation is valid at most 30 days (DEC-083)' using errcode = 'P0001';   -- also in a GOD act (0274)$a$);
select v0274_patch('record_attestation(uuid, text, text, jsonb, timestamptz, uuid, uuid)', 'v_expires, p_request_id) returning id into v_id;',
  'v_expires, p_request_id) returning id, attestation_ends_at(attested_at, expires_at) into v_id, v_expires;');
select v0274_patch('current_attestation(uuid)', $a$'expires_at', a.expires_at)$a$, $a$'expires_at', attestation_ends_at(a.attested_at, a.expires_at))$a$);

-- A GOD change that names core:range_ended_once can change each other field of a row. A later attested_at moves the 30 days, and an expiry
-- after them has no effect, so the act would record an effect that it does not have. Both are refused, as record_attestation refuses them. No
-- GOD act adds a row, and a restore writes the rows as they were, so the guard is for a change only. attestation_ends_at holds the 30 days.
create function device_attestations_limit() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.attested_at > old.attested_at
     or (new.expires_at is distinct from old.expires_at and new.expires_at > attestation_ends_at(new.attested_at, new.expires_at)) then
    raise exception 'ERR_UNPROCESSABLE: [sdd:attestation_too_long] This is refused because a workstation confirmation is valid for at most 30 days. Give an earlier expiry. Detail: the time of a confirmation is never made later, and its expiry is at most 30 days after that time (DEC-083)' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function device_attestations_limit() from public, anon, authenticated, service_role;
create trigger device_attestations_limit before update on device_attestations for each row execute function device_attestations_limit();

-- the flag is the approval's: the guard of god_acts lets only approve_god_act write stale (0163)
do $$
begin
  perform set_config('cyberos.god_act_fn', 'approve_god_act', true);
  update god_acts set state = 'stale', decided_at = now() where state = 'proposed' and 'sdd:attestation_too_long' = any(rule_codes);
  perform set_config('cyberos.god_act_fn', '', true);
end $$;

-- ---------- item D: the cause of the end of a pairing ----------
alter table pairing_authorizations add column end_cause text;
alter table pairing_codes add column end_cause text;
update pairing_authorizations set end_cause = 'redeemed' where credential_id is not null;
-- pair_device writes the time of the code and of the new device in one transaction, so the two are equal
update pairing_codes c set end_cause = 'redeemed'
 where c.used_at is not null and exists (select 1 from devices d where d.user_id = c.user_id and d.paired_at = c.used_at);
alter table pairing_authorizations
  add constraint pairing_authorizations_end_cause_check check (end_cause = any (array['redeemed', 'refused', 'admission_ended'])),
  add constraint pairing_authorizations_ended check (end_cause is null or used_at is not null),
  add constraint pairing_authorizations_redeemed check ((end_cause is not distinct from 'redeemed') = (credential_id is not null));
alter table pairing_codes
  add constraint pairing_codes_end_cause_check check (end_cause = any (array['redeemed', 'admission_ended'])),
  add constraint pairing_codes_ended check (end_cause is null or used_at is not null);
comment on column pairing_authorizations.end_cause is
  'What ended this pairing: redeemed (a credential was issued), refused (a redemption failed its checks) or admission_ended (the admission of the person ended). Null while the pairing is open, and when it expired with no use: expires_at tells it. Null with used_at: the pairing ended before migration 0274, which recorded no cause, and a refused redemption and an ended admission cannot be told apart.';
comment on column pairing_codes.end_cause is
  'What ended this code: redeemed (a workstation was paired) or admission_ended (the admission of the person ended). Null while the code is open, and when it expired with no use: expires_at tells it. Null with used_at: the code ended before migration 0274, which recorded no cause, and no workstation of the person has the time of this code, so the cause cannot be told.';

-- the checks of redeem_pairing_code can refuse after this write; the credential changes the cause to redeemed
select v0274_patch('redeem_pairing_code(text, text, text, text, text)', 'set used_at = now() where id = a.id;', $a$set used_at = now(), end_cause = 'refused' where id = a.id;   -- redeemed below, with the credential$a$);
select v0274_patch('redeem_pairing_code(text, text, text, text, text)', 'set credential_id = v_id where id = a.id;', $a$set credential_id = v_id, end_cause = 'redeemed' where id = a.id;$a$);
select v0274_patch('pair_device(text, text, text)', 'update pairing_codes set used_at = now() where', $a$update pairing_codes set used_at = now(), end_cause = 'redeemed' where$a$);
select v0274_patch('end_admission_rights(uuid, uuid, text, uuid, uuid)', 'update pairing_authorizations set used_at = now() where', $a$update pairing_authorizations set used_at = now(), end_cause = 'admission_ended' where$a$);
select v0274_patch('end_admission_rights(uuid, uuid, text, uuid, uuid)', 'update pairing_codes c set used_at = now() where', $a$update pairing_codes c set used_at = now(), end_cause = 'admission_ended' where$a$);

drop function v0274_patch(text, text, text);
