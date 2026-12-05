-- CyberOS SDD — schema v0, part 148: the GOD act and the statement of the risks (T-GOD02-03; spec SPEC v0.18 §26 REQ-GOD-04,
-- REQ-GOD-05, REQ-GOD-09, REQ-GOD-11, AC-GOD-02 statement and states part, AC-GOD-04; ADR-016 point 3; plan §24 and §6 rows GOD-02
-- and GOD-04; DEC-248). The number is provisional: it is taken as the next free one at merge (tasks §34). Migrations 0146 to 0149
-- and the set-aside migration (T-GOD02-04a) reach the pilot and main databases under one authorization, never one of them alone
-- (0146's header).
--
-- god_direction_tokens  one row per direction token a signed-in, admitted person creates for one session of a service identity not
--                       marked unattended (REQ-GOD-09): bound to that person, that identity, one session id and an expiry; only
--                       the token's SHA-256 is stored, the token itself is shown once by the route that made it
--                       (app/src/domain/godActs.ts). No grant to any client role.
-- god_acts              one row per GOD act (REQ-GOD-04, REQ-GOD-05): the subject's id as text (a record's uuid; revision v0.26.2,
--                       ADR-016 point 1a), when and in which transaction an applied act was used (used_at, used_txid, set once by
--                       use_god_act) and the inputs of an operation that keeps them (operation_input, T-GOD02-05's queue_inference);
--                       the holder and the holding it was proposed under (`owner:`
--                       and the org_admins row's id while S holds GOD as S, so a handover and back makes an earlier act stale; else
--                       the god_holders row's id), the operation and its arguments, the rule codes it
--                       sets aside (a set, at least one), the exact subject by kind, id and digest, the statement of the risks and
--                       its digest, for a directed act the token, the session id and the person directing it, whether it was
--                       unattended, its state (god.ts's GOD_ACT_STATES), the transaction that applied it, the approver, the request,
--                       the request id its operation runs under (run_request_id, drawn at random when the act is proposed and in no
--                       answer or view: every UUID is a form a client may send as its own request id, so an id derived from the act's
--                       id, a version 5 UUID of a fixed namespace included, could be sent by its holder before the approval and spend
--                       the operation's replay; review round 1, L4) and the times. No grant to any client role.
-- god_acts_guard        the trigger on god_acts (BEFORE INSERT, UPDATE or DELETE, ENABLE ALWAYS): a row is inserted only by
--                       propose_god_act and only as proposed, or by the restore of a backup, the declared core writer `restore`
--                       (cyberos.core_write, 0144; ADR-014 point 4; review round 1, H1), which loads acts in any state: the mark
--                       counts only in a session whose role (the role setting, else session_user) is a member of the table owner's
--                       role, never by its name alone (ADR-014 point 4, an owner-session writer; review round 2, H-A); it is never
--                       deleted; an update changes only state, applying_txid,
--                       approved_by and decided_at, and only along god.ts's GOD_ACT_TRANSITIONS, each made by the act function
--                       that the transaction-scoped flag `cyberos.god_act_fn` names: approve_god_act (proposed to applying or stale,
--                       applying to applied), propose_god_act for an unattended act (proposed to applying, applying to applied) and
--                       cancel_god_act (proposed to cancelled); and on an applied run_job, queue_inference or create_pairing_code
--                       act, used_at from null to now with used_txid = txid_current(), once, by use_god_act (revision v0.26.2),
--                       the one change to an applied act. Each act function sets the flag with set_config(..., true) for its
--                       own transaction and clears it before it returns, so a write after it in the same transaction is refused;
--                       no other function or route sets it (review rounds 2 and 3, N6, P3; review round 1, L3). Applying is stamped
--                       with txid_current() and becomes applied only in that same transaction. So a direct write cannot set an
--                       act's state or applying_txid: the service role holds no privilege on the table, and the owner's write is
--                       refused by this guard, with one exception: a session of the owner's role that marks its transaction
--                       `restore` inserts an act in any state, as the restore of a backup must. That is the residual risk ADR-014
--                       point 4 accepts for an owner-session writer: whoever holds the database owner's role can already change
--                       any table and its triggers, so the guard does not stand against that role (review round 2, L-a).
-- god_rule_texts()      the rule codes a GOD act may name, each with its plain sentence and undo note: god.ts's godRuleCodes()
--                       (tested equal, tests/god_acts.test.ts). The codes never set aside (god.ts GOD_NEVER_SET_ASIDE) are not
--                       among them: an act naming one is refused with that code.
-- god_operations()      the operations a GOD act may run: god.ts's GOD_OPERATIONS (tested equal). god_delete's runner comes with
--                       T-GOD02-05; until then its approval is refused as not available and changes nothing.
-- god_subject_sha256    the exact subject's digest: the record of a kind (a table of schema public with a uuid id; never the GOD
--                       record, an act or a token) by its id, read as module_record_sha256 reads a record (0145). Null when gone.
-- god_subject_digest    the service role's read of that digest for a current GOD holder, so a holder's client names it.
-- god_holding_ref       the holding an actor holds GOD by now: `owner:` and the current org_admins row's id while S, else its current
--                       god_holders row's id, else null.
-- god_owner_record_kinds the record kinds of the holdings and of the owner, people and agents (god.ts GOD_OWNER_RECORD_KINDS): no GOD
--                       act changes or deletes one; they change only through a grant, a revocation, a retirement or the end of an
--                       admission (refused `[god:not_owner]`, review round 1, M2). Interim, pending an analyst decision between
--                       REQ-GOD-05 (every declared-code refusal may be set aside) and REQ-GOD-01 (only S grants and revokes GOD).
-- god_dependents        for a delete, the records that depend on the subject, each with its kind, key and digest: every row of
--                       schema public whose single-column foreign key names a listed record's id, followed to their own
--                       dependents, and for each attachment (object_bindings) the delete removes, the subject or a dependent,
--                       the stored file it names when no row outside the delete keeps it, through any foreign key to the files,
--                       followed by the rows that go with the file (object_mirror_log), each with its digest (ADR-016 point 4;
--                       review round 4, M-2; review round 5, M1). Never the GOD record, an act or a token. The foreign keys to
--                       the files are read once, and each kind that keeps a file is checked for all the files in one query
--                       (review round 6, L1); evidence_object indexes evidence_items (object_sha256) for that check.
-- god_one_line          a stored free-text value (a name, a label, a storage path) as the statement writes it: each run of control
--                       characters, a line break included, becomes one space, so a value never starts a line of its own, and no
--                       name can put a heading into the statement (review round 6, M1); each run of format and direction characters
--                       too, so no name reorders or hides the text around it (review round 7, L2). A project's name is written
--                       between double quotes, as text, never as an SQL literal (review round 7, L1), each double quote in it
--                       written twice, so a name cannot close the quotes and add text that reads as the statement's own.
--                       A person's or an identity's name is quoted the same way (god_quote, through god_statement_label), the
--                       marker " (an agent)" outside the quotes, each typographic double quote made a plain one first (review
--                       rounds 8, A-L3, and 9, A-L2 and A-L6). god_quote's list of quote lookalikes is frozen as it is and is
--                       defence in depth only: no such list can be complete. The control is the screen's structural bound, which
--                       splits each name line at the exact quoting god_quote writes and shows each name as written, its inner
--                       quotes still doubled, in its own span: the bound covers the markup (a name stays inside its span), the
--                       direction (its text isolated in <bdi>) and a visible edge (the span outlined), and a line that does not
--                       parse is reported missing (review rounds 11, B-L1 and B-L2, and 12, M1 and L1). The residual is accepted:
--                       inside one name, a character that looks like a quote still reads as one. The value lines (part 2's With
--                       line and each dependent's key) are plain text with no name bound; the screen only isolates their free
--                       text in <bdi> (review round 12, L3).
-- god_kind_names()      each record kind the statement may name (any subject kind, any kind god_dependents may list) with its name in
--                       plain words: god.ts's GOD_RECORD_KIND_NAMES (tested equal, and tested to cover every kind the foreign keys
--                       reach). A kind without one is refused when the statement is built, never written by its table name (review
--                       round 6, L4; REQ-GOD-04).
-- god_statement         builds the statement of the risks from the declared texts (REQ-GOD-04): who proposes and who approves,
--                       then the five parts of god.ts's GOD_STATEMENT_PARTS: each rule set aside with its sentence; what will
--                       change (the operation's effect, the subject and its digest, the arguments, for a delete each dependent
--                       with its digest); whether and how it can be undone (the operation's note and each rule's); who and what it
--                       affects (the record kinds, and the people: the subject project's current members, or the person named);
--                       what the GOD record will keep, and for a delete what stays (copies outside the database; a decision's
--                       chained copy in the journal).
-- create_direction_token a token for one session of an identity not marked unattended, made by the person who answers for that
--                       identity (service_identities.answerable_user_id) or by S, each signed in and admitted; anyone else is refused
--                       `[core:not_owner]` (review round 1, M4). Interim, pending an analyst decision on who may direct an identity.
-- propose_god_act       a current GOD holder proposes (else `[god:not_god_holder]`): the operation, the rule codes, the exact subject
--                       and its digest as the holder saw it, the arguments. An identity not marked unattended carries a valid
--                       direction token for its own session id (else `[god:direction_missing]`, nothing stored); the act waits for
--                       the token's person. An identity marked unattended carries none and its act is applied at once under the
--                       standing statement, S approver of record, its entry citing the grant's entry, which carries the standing
--                       statement and its digest (REQ-GOD-03); for it the GOD record's lock is taken first, then the subject's row,
--                       and the holding and the subject's digest are read again under them (review round 1, M1, L1). A person's
--                       act waits for that person. A change or delete of a holding's or the owner's record kind is refused
--                       `[god:not_owner]` (god_owner_record_kinds).
-- approve_god_act       the GOD record's lock first (ADR-016 point 3; the stream's lock is taken after it, by append_god_entry),
--                       then the act's row, then the subject's row (review round 1, M1); the approver checked (the holder for a
--                       person's act, the directing person for an agent's, each an admitted person; else
--                       `[god:statement_not_approved]`) and the statement's digest named (else the same code); the holding, the
--                       subject's digest and the statement built again checked, else the act becomes stale (`statement_stale`)
--                       and nothing else changes; then applying with applying_txid = txid_current() and `cyberos.god_act` naming
--                       the act for the transaction while the operation runs as the holder, the entry appended and the act
--                       applied, all in one transaction. A refusal raised by the operation rolls everything back: the act stays proposed.
-- cancel_god_act        the holder or the directing person cancels a proposed act: it changes nothing else and adds no entry.
-- god_act_view          the act as its holder, its approver and S read it, with what the reader may do.
-- god_canonical_json    the canonical form of an act's inputs (revision v0.26.2; ADR-016 point 1a): keys in byte order, no whitespace,
--                       each string as JSON writes it with the C1 controls, the line and paragraph separators and the format and
--                       direction characters also escaped. The statement's With line writes an act's arguments in it, so the
--                       statement propose_god_act builds and the one approve_god_act builds again compare equal. The canonical
--                       form and any digest of it are computed in SQL only; no client or connector computes them (review round 8,
--                       A-L8). Linear in the text's length (review round 8, A-M2).
-- use_god_act           an applied act used once where no act can be applying (revision v0.26.2; ADR-016 points 1a, 3 and 4;
--                       DEC-368): one conditional update sets used_at and used_txid = txid_current() on an act applied, of the
--                       operation its caller names (run_job, queue_inference or create_pairing_code), not used yet, of the caller
--                       as holder and the subject the caller names, carrying job:scheduler_only for run_job, decided within the
--                       last 15 minutes (god_act_use_window), its holder a current GOD holder by the holding the act was
--                       proposed under (holder_ref, as approve_god_act checks it); each operation only with its own subject kind
--                       (run_job with job_route, queue_inference with conversations, create_pairing_code with users); it returns
--                       the act's rule codes, and for queue_inference names the act in `cyberos.god_act` for the transaction. It
--                       takes the GOD record's advisory lock in its shared form first, so it serializes with grants, revocations
--                       and approvals, which take it whole, and it refuses a call made while another act function's flag is set.
--                       No row matched is `[god:act_not_usable]`. No maintenance check of its own. Its callers (the job gate,
--                       pair_device, the identity's claim) and the operations run_job, queue_inference and the pairing act come
--                       with T-GOD02-04a and -05, and run_job waits on an analyst answer on its GOD record entry's subject; until then
--                       no act it accepts is made but by a fixture. Following ADR-015 point 2, a caller calls use_god_act, or takes
--                       pg_advisory_xact_lock_shared on god:record itself, before its first row lock or write: the identity's claim
--                       takes the shared lock right after maintenance_guard, before connector_identity and expire_jobs, and its
--                       later use_god_act takes the same shared lock again, re-entrant (review rounds 9 and 10, A-M1). The subject
--                       kinds are the table names god_kind_names() uses ('conversations', 'users'), which ADR-016 point 1a writes
--                       as `conversation` and `user`; the analyst is asked to align the ADR (review round 9, A-M2). A flag set on
--                       entry is refused under act_not_usable with its own sentence, that the act is used inside another GOD act's
--                       work (A-L4).

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the tables
create table god_direction_tokens (
  id            uuid primary key default gen_random_uuid(),
  token_sha256  text not null unique check (token_sha256 ~ '^[0-9a-f]{64}$'),
  identity      uuid not null references service_identities(user_id),
  person        uuid not null references users(id),
  session_id    text not null check (session_id ~ '^[A-Za-z0-9._:-]{1,200}$'),
  expires_at    timestamptz not null,
  request_id    uuid not null unique,
  created_at    timestamptz not null default now(),
  constraint god_direction_tokens_expiry check (expires_at > created_at)
);
alter table god_direction_tokens enable row level security;
revoke all on god_direction_tokens from public, anon, authenticated, service_role;

create table god_acts (
  id                 uuid primary key default gen_random_uuid(),
  holder             uuid not null references users(id),
  holder_ref         text not null,
  operation          text not null check (operation ~ '^[a-z][a-z0-9_]*$'),
  args               jsonb not null default '{}'::jsonb check (jsonb_typeof(args) = 'object'),
  rule_codes         text[] not null check (cardinality(rule_codes) >= 1),
  subject_kind       text not null,
  subject_id         text not null,
  subject_sha256     text not null check (subject_sha256 ~ '^[0-9a-f]{64}$'),
  statement          text not null,
  statement_sha256   text not null check (statement_sha256 ~ '^[0-9a-f]{64}$'),
  direction_token    uuid references god_direction_tokens(id),
  session_id         text,
  directing_user_id  uuid references users(id),
  unattended         boolean not null default false,
  state              text not null default 'proposed' check (state in ('proposed', 'applying', 'applied', 'cancelled', 'stale')),
  applying_txid      bigint,
  approved_by        uuid references users(id),
  request_id         uuid not null unique,
  run_request_id     uuid not null unique default gen_random_uuid(),
  created_at         timestamptz not null default now(),
  decided_at         timestamptz,
  used_at            timestamptz,
  used_txid          bigint,
  operation_input    jsonb check (operation_input is null or jsonb_typeof(operation_input) = 'object'),
  constraint god_acts_used check ((used_at is null) = (used_txid is null) and (used_at is null or state = 'applied')),
  constraint god_acts_statement_digest check (statement_sha256 = encode(sha256(convert_to(statement, 'UTF8')), 'hex')),
  constraint god_acts_direction check ((direction_token is null) = (session_id is null) and (session_id is null) = (directing_user_id is null)),
  constraint god_acts_unattended_undirected check (not (unattended and direction_token is not null)),
  constraint god_acts_applied_by check ((state in ('applying', 'applied')) = (applying_txid is not null and approved_by is not null)),
  constraint god_acts_decided check ((state in ('proposed', 'applying')) = (decided_at is null))
);
create index god_acts_holder on god_acts (holder, created_at);
create index god_acts_directing on god_acts (directing_user_id, created_at) where directing_user_id is not null;
-- the check that an evidence item keeps a stored file a delete would remove (god_dependents; review round 6, L1)
create index if not exists evidence_object on evidence_items (object_sha256);
alter table god_acts enable row level security;
revoke all on god_acts from public, anon, authenticated, service_role;

-- only the act functions change an act's state, along the declared transitions (review rounds 2 and 3, N6, P3)
create or replace function god_acts_guard() returns trigger
language plpgsql set search_path = public as $$
declare v_fn text := coalesce(current_setting('cyberos.god_act_fn', true), ''); v_ok boolean;
        v_fixed text[] := array['state', 'applying_txid', 'approved_by', 'decided_at', 'used_at', 'used_txid'];
begin
  if tg_op = 'DELETE' then
    raise exception 'ERR_UNPROCESSABLE: a GOD act is never deleted; it ends applied, cancelled or stale' using errcode = 'P0001';
  end if;
  if tg_op = 'INSERT' then
    -- the restore of a backup loads every act as it was, in any state (0144's declared core writer; ADR-014 point 4; review round 1,
    -- H1). An owner-session writer: the mark counts only when the session's role is a member of the table owner's role, never by its
    -- name alone (review round 2, H-A), and only while `restore` is a declared core writer (review round 3, L3). T-MOD01-03's
    -- rework puts its own owner-session check inline in module_write_allowed. At the merge with it, this guard stays a named second
    -- reader of the mark, stricter than that check (the mark as well as the owner's role), and tests/db/module_record_guard.test.ts
    -- names both readers.
    -- the declared writer is read inside, once the session is known to be the owner's: a client role reads no module_core_writers
    if current_setting('cyberos.core_write', true) = 'restore'
       and pg_has_role(coalesce(nullif(current_setting('role'), 'none'), session_user::text)::name,
                       (select c.relowner from pg_class c where c.oid = tg_relid), 'member') then
      if exists (select 1 from public.module_core_writers w where w.name = 'restore') then
        return new;
      end if;
    end if;
    if v_fn <> 'propose_god_act' or new.state <> 'proposed' or new.applying_txid is not null or new.approved_by is not null or new.decided_at is not null
       or new.used_at is not null or new.used_txid is not null then
      raise exception 'ERR_UNPROCESSABLE: a GOD act is proposed only by propose_god_act, as proposed' using errcode = 'P0001';
    end if;
    return new;
  end if;
  if (to_jsonb(new) - v_fixed) is distinct from (to_jsonb(old) - v_fixed) then
    raise exception 'ERR_UNPROCESSABLE: only a GOD act''s state changes, by the act functions' using errcode = 'P0001';
  end if;
  -- the one change to an applied act: use_god_act sets used_at, from null to now, with used_txid, on an applied run_job,
  -- queue_inference or create_pairing_code act, once, and nothing else (revision v0.26.2; ADR-016 points 1a and 3; DEC-368)
  if v_fn = 'use_god_act' then
    if not (old.state = 'applied' and new.state = 'applied' and old.operation in ('run_job', 'queue_inference', 'create_pairing_code')
            and old.used_at is null and new.used_at = now() and new.used_txid = txid_current()
            and new.applying_txid is not distinct from old.applying_txid and new.approved_by is not distinct from old.approved_by
            and new.decided_at is not distinct from old.decided_at) then
      raise exception 'ERR_UNPROCESSABLE: an applied GOD act is used once, by use_god_act, and nothing else of it changes' using errcode = 'P0001';
    end if;
    return new;
  end if;
  if new.used_at is distinct from old.used_at or new.used_txid is distinct from old.used_txid then
    raise exception 'ERR_UNPROCESSABLE: an applied GOD act is used once, by use_god_act, and nothing else of it changes' using errcode = 'P0001';
  end if;
  v_ok := case v_fn
    when 'approve_god_act' then (old.state = 'proposed' and new.state in ('applying', 'stale')) or (old.state = 'applying' and new.state = 'applied')
    when 'propose_god_act' then old.unattended and ((old.state = 'proposed' and new.state = 'applying') or (old.state = 'applying' and new.state = 'applied'))
    when 'cancel_god_act'  then old.state = 'proposed' and new.state = 'cancelled'
    else false end;
  if not v_ok
     or (new.state = 'applying' and new.applying_txid is distinct from txid_current())
     or (old.state = 'applying' and old.applying_txid is distinct from txid_current())
     or (old.state <> 'proposed' and (new.applying_txid is distinct from old.applying_txid or new.approved_by is distinct from old.approved_by)) then
    raise exception 'ERR_UNPROCESSABLE: a GOD act''s state changes only along its declared transitions, by the act function that makes each' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function god_acts_guard() from public, anon, authenticated, service_role;
create trigger god_acts_guard before insert or update or delete on god_acts for each row execute function god_acts_guard();
alter table god_acts enable always trigger god_acts_guard;
-- TRUNCATE refused as 0064's forbid_truncate refuses it, with its one exemption: the staging suite's reset (app/tests/db.ts, remote
-- mode) truncates every public table with cascade, as the migration role with cyberos.staging_reset on, and the cascade reaches these
-- acts through their foreign keys to users (review round 3, H1). No client role and not the service role is exempt.
create or replace function god_acts_no_truncate() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_setting('cyberos.staging_reset', true) = 'on' and current_user::text not in ('anon', 'authenticated', 'service_role') then
    return null;
  end if;
  raise exception 'ERR_UNPROCESSABLE: a GOD act is never deleted; it ends applied, cancelled or stale' using errcode = 'P0001';
end $$;
revoke execute on function god_acts_no_truncate() from public, anon, authenticated, service_role;
create trigger god_acts_no_truncate before truncate on god_acts for each statement execute function god_acts_no_truncate();

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the declared texts (god.ts; tested equal)
create or replace function god_rule_texts() returns table (code text, sentence text, undo text)
language sql immutable set search_path = public as $$
  values
    ('C-10', 'Gate 1 approves a revision only when it is ready: its specification, criteria, plan and tasks complete and its blocking items resolved.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('C-11', 'When the approver contributed to the exact subject of a gate, another project member reviews that exact subject first.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('C-12', 'Acceptance needs every required criterion satisfied by evidence for the exact delivered version, no unresolved blocking finding, and the required review.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('C-26', 'A consequential action needs an authorization for that action.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('C-06-membership', 'This needs an admitted member of the project.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:independent_review_missing', 'No independent review of this exact subject is recorded.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:independent_review_subject', 'The independent review does not name this subject''s current fingerprint.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:independent_review_incomplete', 'Every field of an independent review must be filled, with its report uploaded and verified for this project.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:independent_review_names_actor', 'The independent reviewer''s identity names you; an independent review is by someone else.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:not_one_person_case', 'This is only for a package whose case is one person.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:other_person_not_member', 'The other counted person must review this subject, and they are not a current member.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:no_evidence_reviewer', 'No evidence reviewer is designated for this project.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:assessor_not_allowed', 'The case of this package does not allow this person to record its assessments.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:proof_not_allowed', 'The case of this package does not allow this person to record the regeneration proof.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:removal_lowers_case', 'This removal would lower the case the project''s current members make.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('team:not_owner', 'Only the organization owner may do this: turn "Require full separation" on or off, or remove a member on the organization screen.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('module:module_off', 'This module is off on this installation.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('module:not_owner', 'Only the organization owner switches a module on or off.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('module:stream_not_permitted', 'The module declaration permits this reader to read no module''s events.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:not_owner', 'Only the organization owner does this.', 'What the act lets through stays recorded; this act does not undo it.'),
    ('core:not_admitted', 'Only an admitted person does this.', 'What the act lets through stays recorded; this act does not undo it.')
$$;
revoke execute on function god_rule_texts() from public, anon, authenticated, service_role;

create or replace function god_operations()
returns table (name text, fn text, subject_kind text, id_arg text, kind_arg text, change text, effect text, undo text)
language sql immutable set search_path = public as $$
  values
    ('gate2_accept', 'gate2_accept', 'submissions', 'p_submission', null, 'none',
     'Records the delivery acceptance of the delivered version named as the subject.',
     'A recorded verdict is never changed; it is not undone, and only a later act can add to the record.'),
    ('god_delete', 'god_delete', null, 'p_id', 'p_kind', 'delete',
     'Deletes the subject record and every record listed below that depends on it.',
     'It cannot be undone in the application: the GOD record keeps only fingerprints, so the content comes back only by restoring a backup made before the act.'),
    ('grant_god', 'grant_god', 'users', 'p_user', null, 'none',
     'Grants GOD to the person or identity named as the subject.',
     'The organization owner revokes the grant, which is a new entry; the grant''s entry stays.'),
    ('revoke_god', 'revoke_god', 'users', 'p_user', null, 'none',
     'Revokes GOD from the person or identity named as the subject.',
     'The organization owner grants it again, which is a new entry; the revocation''s entry stays.')
$$;
revoke execute on function god_operations() from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the subject, the holding and a delete's dependents
create or replace function god_kind_named(p_kind text) returns boolean
language sql stable set search_path = public as $$
  select p_kind is not null and p_kind not in ('god_record', 'god_acts', 'god_direction_tokens')
     and exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
                   join pg_attribute a on a.attrelid = c.oid and a.attname = 'id' and not a.attisdropped
                  where n.nspname = 'public' and c.relname = p_kind and c.relkind = 'r' and a.atttypid = 'uuid'::regtype)
$$;
revoke execute on function god_kind_named(text) from public, anon, authenticated, service_role;

-- each record kind the statement may name, in plain words (god.ts GOD_RECORD_KIND_NAMES, tested equal): every kind a GOD act may
-- name as its subject and every kind god_dependents may list, read from the foreign keys (tested to cover them; review round 6, L4)
create or replace function god_kind_names() returns jsonb
language sql immutable set search_path = public as $$
  select '{
    "adapter_configs": "toolkit export settings",
    "adapter_migrations": "toolkit export upgrades",
    "allowance_reservations": "AI allowance reservations",
    "answers": "answers to clarification questions",
    "approver_assignments": "approver assignments",
    "assessments": "evidence assessments",
    "assumptions": "assumptions",
    "authorizations": "external work settings",
    "bootstrap_loads": "starting record imports",
    "bootstrap_provenance": "origins of imported starting records",
    "capability_reconciliations": "capability reconciliations",
    "context_selections": "selected context",
    "contributions": "contributions",
    "conversations": "clarification conversations",
    "coverage_units": "source coverage units",
    "decisions": "decisions",
    "deliveries": "deliveries",
    "device_attestations": "workstation confirmations",
    "devices": "workstations",
    "draft_versions": "draft versions",
    "drafts": "drafts",
    "evidence_items": "evidence items",
    "evidence_reviewer_designations": "evidence reviewer designations",
    "export_files": "kept export files",
    "export_runs": "export runs",
    "exports": "exports",
    "finding_resolutions": "finding resolutions",
    "findings": "findings",
    "generation_contracts": "generation contracts",
    "god_holders": "GOD holdings",
    "handoffs": "handoffs for a coding agent",
    "independent_reviews": "independent reviews",
    "inference_jobs": "AI jobs",
    "installation_decisions": "installation decisions",
    "installation_settings": "installation settings",
    "lessons": "lessons",
    "maintenance_windows": "maintenance windows",
    "memberships": "project memberships",
    "mirror_parity_runs": "mirror comparison runs",
    "module_switches": "module switches",
    "notice_observations": "notice observations",
    "object_access_log": "the access log of stored files",
    "object_bindings": "attachments",
    "object_mirror_log": "the mirror log of stored files",
    "object_uploads": "stored file uploads",
    "objects": "stored files",
    "org_admins": "organization owner records",
    "org_policy": "organization policy",
    "overrides": "rule overrides",
    "package_revisions": "revisions",
    "packages": "packages",
    "pairing_codes": "workstation pairing codes",
    "person_notice_settings": "notice settings of people",
    "profile_enablements": "AI profile enablements",
    "profiles": "AI profiles",
    "progress_reports": "progress reports",
    "project_profiles": "AI profiles of projects",
    "project_settings": "project settings",
    "projections": "toolkit exports",
    "projects": "projects",
    "proofs": "proofs",
    "proposals": "proposals",
    "provider_key_events": "AI key events",
    "provider_keys": "AI keys",
    "questions": "clarification questions",
    "recovery_claims": "recovery claims",
    "recovery_imports": "recovery imports",
    "release_items": "release items",
    "releases": "releases",
    "request_log": "the request log",
    "review_finding_resolutions": "review finding resolutions",
    "reviews": "reviews",
    "run_manifests": "run manifests",
    "sent_notices": "sent notices",
    "separation_settings": "separation settings",
    "service_credentials": "agent credentials",
    "service_identities": "agent identities",
    "shell_handovers": "sign-in handovers",
    "submission_declarations": "delivered version declarations",
    "submission_reviews": "delivered version reviews",
    "submission_runs": "runs named by delivered versions",
    "submissions": "delivered versions",
    "users": "people and agents"
  }'::jsonb
$$;
revoke execute on function god_kind_names() from public, anon, authenticated, service_role;

create or replace function god_subject_sha256(p_kind text, p_id uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare v text;
begin
  if not god_kind_named(p_kind) then
    raise exception 'ERR_UNPROCESSABLE: a GOD act names a record of a declared kind by its id; % is not one', coalesce(p_kind, 'no kind') using errcode = 'P0001';
  end if;
  execute format('select module_record_sha256(t) from public.%I t where t.id = $1', p_kind) into v using p_id;
  return v;
end $$;
revoke execute on function god_subject_sha256(text, uuid) from public, anon, authenticated, service_role;

create or replace function god_subject_digest(p_kind text, p_id uuid, p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v text;
begin
  if p_actor is null or not is_current_god(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act.' using errcode = 'P0001';
  end if;
  v := god_subject_sha256(p_kind, p_id);
  if v is null then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  return jsonb_build_object('subject_kind', p_kind, 'subject_id', p_id, 'subject_sha256', v);
end $$;
revoke execute on function god_subject_digest(text, uuid, uuid) from public, anon, authenticated;
grant execute on function god_subject_digest(text, uuid, uuid) to service_role;

create or replace function god_holding_ref(p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when not is_current_god(p_user) then null
              when is_org_admin(p_user) then 'owner:' || (select o.id::text from org_admins o where o.user_id = p_user and o.effective_to is null)
              else (select h.id::text from god_holders h where h.user_id = p_user and h.effective_to is null order by h.effective_from desc limit 1) end
$$;
revoke execute on function god_holding_ref(uuid) from public, anon, authenticated, service_role;

-- the holdings' and the owner's record kinds, and the people and agents they name: no GOD act changes or deletes one (god.ts
-- GOD_OWNER_RECORD_KINDS; review round 1, M2). Interim and fail-closed, pending an analyst decision between REQ-GOD-05 (every
-- declared-code refusal may be set aside) and REQ-GOD-01 (only S grants and revokes GOD): until it is recorded, these records change
-- only through a grant, a revocation, a retirement or the end of an admission.
create or replace function god_owner_record_kinds() returns text[]
language sql immutable set search_path = public as $$
  select array['god_holders', 'org_admins', 'users', 'service_identities', 'service_credentials']
$$;
revoke execute on function god_owner_record_kinds() from public, anon, authenticated, service_role;

create or replace function god_dependents(p_kind text, p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_out jsonb := '[]'::jsonb; v_queue jsonb := jsonb_build_array(jsonb_build_object('kind', p_kind, 'id', p_id));
        v_seen text[] := array[p_kind || ':' || p_id]; cur jsonb; fk record; r record; v_key text; v_obj record; v_gone uuid[];
        v_with jsonb; v_fks jsonb; v_files jsonb; v_kept text[] := '{}'; v_vals text[];
begin
  while jsonb_array_length(v_queue) > 0 loop
    cur := v_queue->0; v_queue := v_queue - 0;
    for fk in select cl.relname::text as kind, a.attname::text as col
                from pg_constraint c join pg_class cl on cl.oid = c.conrelid join pg_namespace n on n.oid = cl.relnamespace
                join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
                join pg_attribute ra on ra.attrelid = c.confrelid and ra.attnum = c.confkey[1]
                join pg_class rc on rc.oid = c.confrelid join pg_namespace rn on rn.oid = rc.relnamespace
               where c.contype = 'f' and cardinality(c.conkey) = 1 and n.nspname = 'public' and rn.nspname = 'public'
                 and rc.relname = cur->>'kind' and ra.attname = 'id'
                 and cl.relname not in ('god_record', 'god_acts', 'god_direction_tokens')
               order by 1, 2 loop
      -- in a fixed order, so the statement built again at approval reads the same list when nothing changed (review round 3, M3)
      for r in execute format('select j, sha from (select to_jsonb(t) as j, module_record_sha256(t) as sha from public.%I t where t.%I = $1) x'
                              || ' order by coalesce(j->>''id'', j->>''seq'', sha)', fk.kind, fk.col)
                 using (cur->>'id')::uuid loop
        v_key := coalesce(r.j->>'id', r.j->>'seq', r.sha);
        if (fk.kind || ':' || v_key) = any(v_seen) then continue; end if;
        v_seen := v_seen || (fk.kind || ':' || v_key);
        v_out := v_out || jsonb_build_array(jsonb_build_object('kind', fk.kind, 'key', v_key, 'sha256', r.sha));
        if god_kind_named(fk.kind) then v_queue := v_queue || jsonb_build_array(jsonb_build_object('kind', fk.kind, 'id', r.j->>'id')); end if;
      end loop;
    end loop;
  end loop;
  -- an attachment names a stored file, removed with it (ADR-016 point 4): the subject when it is an attachment, and every attachment
  -- among its dependents (review round 4, M-2). Every foreign key that references the stored files is read from the catalog
  -- (review round 5, M1), and each referencing kind either keeps the file or goes with it:
  --   - it goes with the file when its row is about the file alone: the foreign key is a single column, not null, the kind's only
  --     foreign key, and no foreign key references the kind, so removing its rows removes nothing else (object_mirror_log, the
  --     mirror job's log of the file);
  --   - any other referencing kind keeps the file: a row of it outside the delete (neither the subject nor a dependent) still names
  --     the file, so the file stays and is not listed (an attachment of another project, an evidence item, which also names its
  --     submission and project). Rows of such a kind inside the delete do not keep it.
  -- A file is listed when no row outside the delete keeps it, followed by the rows that go with it, each with its digest. Each file
  -- once and everything in a fixed order, so the statement built again at approval reads the same list when nothing changed. A
  -- pending delete of a file goes stale when the mirror job appends an object_mirror_log row for it meanwhile: the statement then
  -- lists one more row, and approve_god_act compares the statement whole.
  v_gone := case when p_kind = 'object_bindings' then array[p_id] else '{}'::uuid[] end
            || array(select (x->>'key')::uuid from jsonb_array_elements(v_out) x where x->>'kind' = 'object_bindings');
  -- the foreign keys to the stored files, read once (review round 6, L1)
  select coalesce(jsonb_agg(to_jsonb(x) order by x.kind, x.col, x.nsp), '[]'::jsonb) into v_fks
    from (select n.nspname::text as nsp, cl.relname::text as kind, a.attname::text as col, ra.attname::text as refcol,
                 (cardinality(c.conkey) = 1 and a.attnotnull
                  and (select count(*) from pg_constraint c2 where c2.conrelid = c.conrelid and c2.contype = 'f') = 1
                  and not exists (select 1 from pg_constraint c3 where c3.confrelid = c.conrelid and c3.contype = 'f')) as goes
            from pg_constraint c join pg_class cl on cl.oid = c.conrelid join pg_namespace n on n.oid = cl.relnamespace
            join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
            join pg_attribute ra on ra.attrelid = c.confrelid and ra.attnum = c.confkey[1]
            join pg_class rc on rc.oid = c.confrelid join pg_namespace rn on rn.oid = rc.relnamespace
           where c.contype = 'f' and rn.nspname = 'public' and rc.relname = 'objects') x;
  -- the files the removed attachments name, in a fixed order
  select coalesce(jsonb_agg(to_jsonb(o) order by o.storage_path, o.sha256), '[]'::jsonb) into v_files
    from objects o where o.sha256 in (select b.sha256 from object_bindings b where b.id = any(v_gone));
  -- the files a row outside the delete keeps, each kind that keeps a file checked for all the files in one query, as
  -- `<referenced column>=<value>`; a multi-column key is matched on its first column only, which errs towards keeping the file
  if jsonb_array_length(v_files) > 0 then
    for fk in select * from jsonb_to_recordset(v_fks) as k(nsp text, kind text, col text, refcol text, goes boolean) where not k.goes loop
      execute format('select coalesce(array_agg(distinct %L || ''='' || t.%I::text), ''{}'') from %I.%I t where t.%I::text = any($1)'
                     || ' and (%L || '':'' || coalesce(to_jsonb(t)->>''id'', to_jsonb(t)->>''seq'', module_record_sha256(t))) <> all($2)',
                     fk.refcol, fk.col, fk.nsp, fk.kind, fk.col, fk.kind)
        into v_vals using array(select f->>fk.refcol from jsonb_array_elements(v_files) f), v_seen;
      v_kept := v_kept || v_vals;
    end loop;
  end if;
  for v_obj in select f as j, f->>'sha256' as sha256, f->>'storage_path' as storage_path
                 from jsonb_array_elements(v_files) with ordinality as e(f, n) order by e.n loop
    if exists (select 1 from jsonb_to_recordset(v_fks) as k(refcol text, goes boolean)
                where not k.goes and (k.refcol || '=' || (v_obj.j->>k.refcol)) = any(v_kept)) then continue; end if;
    v_with := '[]'::jsonb;
    for fk in select * from jsonb_to_recordset(v_fks) as k(nsp text, kind text, col text, refcol text, goes boolean) where k.goes loop
      for r in execute format('select j, sha from (select to_jsonb(t) as j, module_record_sha256(t) as sha from %I.%I t where t.%I::text = $1) x'
                              || ' order by coalesce(j->>''id'', j->>''seq'', sha)', fk.nsp, fk.kind, fk.col)
                 using v_obj.j->>fk.refcol loop
        v_key := coalesce(r.j->>'id', r.j->>'seq', r.sha);
        if (fk.kind || ':' || v_key) = any(v_seen) then continue; end if;
        v_with := v_with || jsonb_build_array(jsonb_build_object('kind', fk.kind, 'key', v_key, 'sha256', r.sha));
      end loop;
    end loop;
    v_out := v_out || jsonb_build_array(jsonb_build_object('kind', 'objects', 'key', v_obj.storage_path, 'sha256', v_obj.sha256)) || v_with;
    v_seen := v_seen || array(select (x->>'kind') || ':' || (x->>'key') from jsonb_array_elements(v_with) x);
  end loop;
  return v_out;
end $$;
revoke execute on function god_dependents(text, uuid) from public, anon, authenticated, service_role;

-- the canonical form of an act's inputs (revision v0.26.2; ADR-016 point 1a): JSON with each object's keys in the byte order of
-- their UTF-8, no whitespace, arrays in their order, numbers, true, false and null as jsonb writes them, and each string as JSON
-- writes it (to_json) with god_hidden_class's characters, the ones god_one_line removes, also written as \uXXXX (lowercase
-- hexadecimal), so the text is on one line, holds no character that reorders or hides the text around it, and is the same for the
-- same inputs whatever the order they were given in. propose_god_act and approve_god_act write an act's arguments in it on the
-- statement's With line (god_statement), so the statement built again at approval compares equal; T-GOD02-05's
-- queue_inference digests its inputs (god_acts.operation_input) in it.
-- the characters a stored text never shows as itself (review round 9, A-L3): the C1 controls (U+007F to U+009F), the Unicode line
-- and paragraph separators, every format character (general category Cf) and every Default_Ignorable_Code_Point, as Unicode 17
-- lists them. One class, so god_one_line (each run one space) and god_canonical_json_string (each an escape) treat the same set
-- (tests/god_acts.test.ts holds the two equal, and equal to the Unicode properties, over planes 0, 1 and 14).
create or replace function god_hidden_class() returns text
language sql immutable set search_path = public as $$
  select '\u007f-\u009f\u00ad\u034f\u0600-\u0605\u061c\u06dd\u070f\u0890-\u0891\u08e2\u115f-\u1160\u17b4-\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff0-\ufffb\U000110bd\U000110cd\U00013430-\U0001343f\U0001bca0-\U0001bca3\U0001d173-\U0001d17a\U000e0000-\U000e0fff'::text
$$;
revoke execute on function god_hidden_class() from public, anon, authenticated, service_role;

-- one character as a JSON escape: \uXXXX in lowercase hexadecimal, a character above U+FFFF as its UTF-16 surrogate pair
create or replace function god_json_escape_char(c text) returns text
language sql immutable strict set search_path = public as $$
  select case when ascii(c) < 65536 then '\u' || lpad(to_hex(ascii(c)), 4, '0')
              else '\u' || to_hex(55296 + ((ascii(c) - 65536) >> 10)) || '\u' || to_hex(56320 + ((ascii(c) - 65536) & 1023)) end
$$;
revoke execute on function god_json_escape_char(text) from public, anon, authenticated, service_role;

-- linear in the text's length: one pass over its characters, only when it holds one to escape (review round 8, A-M2)
create or replace function god_canonical_json_string(p text) returns text
language sql immutable strict set search_path = public as $$
  select case when x.v !~ ('[' || god_hidden_class() || ']') then x.v
              else (select string_agg(case when t.c ~ ('[' || god_hidden_class() || ']') then god_json_escape_char(t.c) else t.c end, '' order by t.n)
                      from regexp_split_to_table(x.v, '') with ordinality t(c, n)) end
    from (select to_json(p)::text as v) x
$$;
revoke execute on function god_canonical_json_string(text) from public, anon, authenticated, service_role;

create or replace function god_canonical_json(p jsonb) returns text
language plpgsql immutable strict set search_path = public as $$
begin
  return case jsonb_typeof(p)
    when 'object' then '{' || coalesce((select string_agg(god_canonical_json_string(e.k) || ':' || god_canonical_json(e.v), ',' order by convert_to(e.k, 'UTF8'))
                                          from jsonb_each(p) e(k, v)), '') || '}'
    when 'array' then '[' || coalesce((select string_agg(god_canonical_json(e.v), ',' order by e.n) from jsonb_array_elements(p) with ordinality e(v, n)), '') || ']'
    when 'string' then god_canonical_json_string(p #>> '{}')
    else p::text end;
end $$;
revoke execute on function god_canonical_json(jsonb) from public, anon, authenticated, service_role;

-- a stored free-text value as the statement writes it: on one line, each run of control characters (a line break included, and the
-- Unicode line and paragraph separators) one space, so no name starts a line or puts a heading into the statement (review round 6, M1),
-- and each run of god_hidden_class's characters too (the C1 controls, every format character and every default-ignorable one), so
-- no name reorders or hides the text around it (review rounds 7, L2, 8, A-L2, and 9, A-L3). The C0 controls are named by code
-- (U+0001 to U+001F; U+007F is in god_hidden_class), never by [[:cntrl:]], so the result does not depend on the database's locale
-- (review round 10, A-L2)
create or replace function god_one_line(p_text text) returns text
language sql immutable set search_path = public as $$
  select regexp_replace(p_text, '[\u0001-\u001f' || god_hidden_class() || ']+', ' ', 'g')
$$;
revoke execute on function god_one_line(text) from public, anon, authenticated, service_role;

-- a stored name as the statement quotes it: on one line, between double quotes, each typographic double quote and its lookalikes
-- (U+201C to U+201F, U+2033, U+02BA, U+301D to U+301F, U+275D, U+275E, U+3003, U+FF02; review round 9, A-L2; U+02DD, U+05F4,
-- U+2036, U+2E42, U+2760, U+1F676 to U+1F678; review round 10, A-L5) made a plain one and each double quote in it written twice,
-- so a name cannot close the quotes and add text that reads as the statement's own (review rounds 7 and 8, A-L3)
create or replace function god_quote(p_text text) returns text
language sql immutable strict set search_path = public as $$
  select '"' || replace(translate(god_one_line(p_text), E'\u201c\u201d\u201e\u201f\u2033\u02ba\u301d\u301e\u301f\u275d\u275e\u3003\uff02\u02dd\u05f4\u2036\u2e42\u2760\U0001f676\U0001f677\U0001f678', '"""""""""""""""""""""'), '"', '""') || '"'
$$;
revoke execute on function god_quote(text) from public, anon, authenticated, service_role;

-- a person's or an identity's name, on one line: god_act_view returns it as the holder and the approver, and the screen marks an
-- identity by holder_kind (review round 9, A-L7)
create or replace function god_actor_name(p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select god_one_line(case when u.kind = 'service' then coalesce((select s.name from service_identities s where s.user_id = u.id), u.display_name)
                           else coalesce(nullif(btrim(u.display_name), ''), u.email) end)
    from users u where u.id = p_user
$$;
revoke execute on function god_actor_name(uuid) from public, anon, authenticated, service_role;

-- a person or an identity as the statement names it: the name quoted (god_quote), an identity marked after the quotes
create or replace function god_statement_label(p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select god_quote(god_actor_name(p_user)) || case when u.kind = 'service' then ' (an agent)' else '' end from users u where u.id = p_user
$$;
revoke execute on function god_statement_label(uuid) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the statement of the risks, from the declared texts (REQ-GOD-04)
create or replace function god_statement(p_holder uuid, p_operation text, p_rule_codes text[], p_kind text, p_id uuid, p_sha256 text,
                                         p_args jsonb, p_directing uuid, p_unattended boolean) returns text
language plpgsql stable security definer set search_path = public as $$
declare op record; v text; c text; d jsonb; v_deps jsonb; v_row jsonb; v_project uuid; v_people text; v_kinds text[]; v_standing text;
begin
  select * into op from god_operations() o where o.name = p_operation;
  v := 'GOD act: ' || p_operation || ' on ' || p_kind || ' ' || p_id || ', proposed by ' || god_statement_label(p_holder) || '.' || E'\n';
  if p_unattended then
    select h.standing_statement_sha256 into v_standing from god_holders h where h.user_id = p_holder and h.effective_to is null;
    v := v || 'Approver: No person directs this session: the organization owner approves it through the standing statement approved at the grant, and it applies at once.'
           || E'\n' || 'Standing statement fingerprint: ' || coalesce(v_standing, 'none') || '.' || E'\n';
  elsif p_directing is not null then
    v := v || 'Approver: The person directing this agent''s session approves it, in their own signed-in session. That person: '
           || god_statement_label(p_directing) || '.' || E'\n';
  else
    v := v || 'Approver: The holder approves it, in their own session.' || E'\n';
  end if;

  v := v || E'\n' || '1. The rules set aside' || E'\n';
  foreach c in array p_rule_codes loop
    v := v || '- ' || c || ': ' || (select rt.sentence from god_rule_texts() rt where rt.code = c) || E'\n';
  end loop;

  v := v || E'\n' || '2. What will change' || E'\n' || op.effect || E'\n'
         || 'Subject: ' || p_kind || ' ' || p_id || ', fingerprint ' || p_sha256 || '.' || E'\n';
  if p_args <> '{}'::jsonb then v := v || 'With: ' || god_canonical_json(p_args) || E'\n'; end if;   -- the canonical form, on one line
  if op.change = 'delete' then
    v_deps := god_dependents(p_kind, p_id);
    if jsonb_array_length(v_deps) = 0 then
      v := v || 'No other record depends on it.' || E'\n';
    else
      v := v || 'Also deleted, each named with its fingerprint:' || E'\n';
      for d in select x from jsonb_array_elements(v_deps) x loop
        v := v || '- ' || (d->>'kind') || ' ' || god_one_line(d->>'key') || ': ' || (d->>'sha256') || E'\n';
      end loop;
    end if;
  end if;

  v := v || E'\n' || '3. Can it be undone' || E'\n' || op.undo || E'\n';
  foreach c in array p_rule_codes loop
    v := v || '- ' || c || ': ' || (select rt.undo from god_rule_texts() rt where rt.code = c) || E'\n';
  end loop;

  -- who and what: the record kinds, and the people (the subject's project's current members, or the person the subject is)
  execute format('select to_jsonb(t) from public.%I t where t.id = $1', p_kind) into v_row using p_id;
  v_project := case when p_kind = 'projects' then p_id else try_uuid(v_row->>'project_id') end;
  v_kinds := array[p_kind] || coalesce((select array_agg(distinct x->>'kind' order by x->>'kind') from jsonb_array_elements(coalesce(v_deps, '[]'::jsonb)) x), '{}');
  -- each kind in plain words (god.ts GOD_RECORD_KIND_NAMES); a kind without one is refused, never written by its table name
  select k into c from unnest(v_kinds) k where not (god_kind_names() ? k) limit 1;
  if c is not null then raise exception 'the record kind % has no plain name in god_kind_names() (god.ts GOD_RECORD_KIND_NAMES)', c; end if;
  if v_project is not null then
    select 'the current members of the project ' || coalesce(god_quote(p.name), 'named') || ': '
           || coalesce((select string_agg(god_statement_label(m.user_id), ', ' order by god_statement_label(m.user_id))
                          from memberships m where m.project_id = v_project and m.effective_to is null), 'none') into v_people
      from projects p where p.id = v_project;
  elsif p_kind = 'users' then
    v_people := 'the person or identity named: ' || coalesce(god_statement_label(p_id), 'unknown');
  end if;
  v := v || E'\n' || '4. Who and what it affects' || E'\n'
         || 'Records: ' || array_to_string(array(select distinct god_kind_names()->>k collate "C" from unnest(v_kinds) k order by 1), ', ') || '.' || E'\n'
         || 'People: ' || coalesce(v_people, 'no project''s members; the installation as a whole') || '.' || E'\n';

  v := v || E'\n' || '5. What the record keeps' || E'\n'
         || 'One entry naming this act, the rules it sets aside, the approver, the holder (for an agent, also the person who granted it the role), the time, the subject by its fingerprint, and this statement with its fingerprint. It keeps no copy of the content.' || E'\n';
  if op.change in ('change', 'delete') then
    v := v || 'The entry also keeps the fingerprint of what was there before, and says that the act deleted the content.' || E'\n';
  end if;
  if op.change = 'delete' then
    v := v || 'What stays: copies already outside the database stay as they are, the backups made before, the mirror of stored files and the exports made before.' || E'\n';
    if p_kind = 'decisions' then v := v || 'The chained copy of this decision in the decision journal stays.' || E'\n'; end if;
  end if;
  return v;
end $$;
revoke execute on function god_statement(uuid, text, text[], text, uuid, text, jsonb, uuid, boolean) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- an act function's return: the flag naming it cleared first, so nothing after it in the same transaction writes an act's state
-- (review round 1, L3). A raise needs no clearing: the setting made in the rolled-back (sub)transaction goes with it.
create or replace function god_act_fn_done(p_resp jsonb) returns jsonb
language plpgsql set search_path = public as $$
begin
  perform set_config('cyberos.god_act_fn', '', true);
  return p_resp;
end $$;
revoke execute on function god_act_fn_done(jsonb) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- running an act: the operation as the holder, the entry, applied; inside the caller's transaction and lock
create or replace function god_run_operation(a god_acts) returns jsonb
language plpgsql security definer set search_path = public as $$
declare op record; v_args jsonb; v_list text; v_result jsonb;
begin
  select * into op from god_operations() o where o.name = a.operation;
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = op.fn) then
    raise exception 'ERR_UNPROCESSABLE: the operation % is not available on this installation yet; nothing changed', a.operation using errcode = 'P0001';
  end if;
  -- the operation's request id: the act's own, drawn at random at proposal and in no answer or view, so nobody spends it first (L4)
  -- an operation already sent under that id (the id is in the logical exports' request log) is refused, not replayed as the act's
  -- result: the act's operation runs once, fresh, or not at all (review round 2, L-b)
  if exists (select 1 from request_log where request_id = a.run_request_id) then
    raise exception 'ERR_CONFLICT: the request id of this GOD act''s operation was already used; nothing changed. Propose the act again.' using errcode = 'P0001';
  end if;
  v_args := a.args || jsonb_build_object(op.id_arg, a.subject_id, 'p_actor', a.holder, 'p_request_id', a.run_request_id);
  if op.kind_arg is not null then v_args := v_args || jsonb_build_object(op.kind_arg, a.subject_kind); end if;
  select string_agg(format('%I => %L', k, case jsonb_typeof(v) when 'null' then null when 'string' then v #>> '{}' else v::text end), ', ' order by k)
    into v_list from jsonb_each(v_args) e(k, v);
  execute format('select to_jsonb(%I(%s))', op.fn, v_list) into v_result;
  return v_result;
end $$;
revoke execute on function god_run_operation(god_acts) from public, anon, authenticated, service_role;

create or replace function god_apply_act(p_act uuid, p_approver uuid, p_cites_seq bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a god_acts; op record; v_result jsonb; v_seq bigint; v_granter uuid;
begin
  update god_acts set state = 'applying', applying_txid = txid_current(), approved_by = p_approver where id = p_act returning * into a;
  perform set_config('cyberos.god_act', p_act::text, true);    -- the act applying in this transaction (god_set_aside reads it, T-GOD02-04)
  v_result := god_run_operation(a);
  select * into op from god_operations() o where o.name = a.operation;
  select h.granted_by into v_granter from god_holders h where h.id::text = a.holder_ref;
  v_seq := append_god_entry('act', jsonb_strip_nulls(jsonb_build_object(
    'act_id', a.id, 'operation', a.operation, 'rule_codes', to_jsonb(a.rule_codes), 'approver_id', p_approver,
    'holder_id', a.holder, 'holder_kind', (select kind from users where id = a.holder), 'granter_id', v_granter,
    'subject_kind', a.subject_kind, 'subject_id', a.subject_id, 'subject_sha256', a.subject_sha256,
    'statement', a.statement, 'statement_sha256', a.statement_sha256,
    'before_sha256', case when op.change in ('change', 'delete') then a.subject_sha256 end,
    'content_gone', op.change = 'delete', 'cites_seq', p_cites_seq)));
  update god_acts set state = 'applied', decided_at = now() where id = p_act;
  perform set_config('cyberos.god_act', '', true);
  return jsonb_build_object('status', 'applied', 'act_id', p_act, 'state', 'applied', 'entry_seq', v_seq, 'approved_by', p_approver,
                            'result', v_result);
end $$;
revoke execute on function god_apply_act(uuid, uuid, bigint) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the direction token (REQ-GOD-09): a signed-in, admitted person's, for one session of an identity not marked unattended
create or replace function create_direction_token(p_identity uuid, p_session_id text, p_expires_at timestamptz, p_token_sha256 text,
                                                  p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; s service_identities; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'create_direction_token', p_actor); if v_resp is not null then return v_resp; end if;
  if p_actor is null or not is_admitted(p_actor) then
    raise exception 'ERR_FORBIDDEN: [core:not_admitted] Only an admitted person does this.' using errcode = 'P0001';
  end if;
  select * into s from service_identities where user_id = p_identity for share;
  if not found or s.retired_at is not null then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  -- the person who answers for the identity, or S (review round 1, M4). Interim and fail-closed, pending an analyst decision on who
  -- may direct an identity's session (REQ-GOD-09 says only "a signed-in person")
  if p_actor is distinct from s.answerable_user_id and not is_org_admin(p_actor) then
    raise exception 'ERR_FORBIDDEN: [core:not_owner] Only the organization owner does this: the owner, or the person who answers for the identity, makes its direction tokens.' using errcode = 'P0001';
  end if;
  if s.unattended then
    raise exception 'ERR_UNPROCESSABLE: this identity runs unattended; no person directs its sessions' using errcode = 'P0001';
  end if;
  if p_session_id is null or p_session_id !~ '^[A-Za-z0-9._:-]{1,200}$' then
    raise exception 'ERR_UNPROCESSABLE: name the session: 1 to 200 letters, digits, dots, colons, underscores or hyphens' using errcode = 'P0001';
  end if;
  if p_expires_at is null or p_expires_at <= now() then
    raise exception 'ERR_UNPROCESSABLE: the direction token needs an expiry in the future' using errcode = 'P0001';
  end if;
  if p_token_sha256 is null or p_token_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'ERR_UNPROCESSABLE: the token fingerprint must be 64 lowercase hexadecimal characters' using errcode = 'P0001';
  end if;
  insert into god_direction_tokens (token_sha256, identity, person, session_id, expires_at, request_id)
    values (p_token_sha256, p_identity, p_actor, p_session_id, p_expires_at, p_request_id) returning id into v_id;
  v_resp := jsonb_build_object('status', 'created', 'token_id', v_id, 'identity_id', p_identity, 'session_id', p_session_id, 'expires_at', p_expires_at);
  perform log_and_return(p_request_id, 'create_direction_token', p_actor, v_resp);   -- the digest only in this call's answer
  return v_resp || jsonb_build_object('token_sha256', p_token_sha256);
end $$;
revoke execute on function create_direction_token(uuid, text, timestamptz, text, uuid, uuid) from public, anon, authenticated;
grant execute on function create_direction_token(uuid, text, timestamptz, text, uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- propose (REQ-GOD-04, REQ-GOD-05, REQ-GOD-09)
create or replace function propose_god_act(p_operation text, p_rule_codes jsonb, p_subject_kind text, p_subject_id text,
                                           p_subject_sha256 text, p_args jsonb, p_direction_token_sha256 text, p_session_id text,
                                           p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; op record; v_codes text[]; c text; v_never text; v_args jsonb := coalesce(p_args, '{}'::jsonb); k text;
        v_sha text; v_kind text; s service_identities; t god_direction_tokens; v_unattended boolean := false; v_statement text;
        v_id uuid; v_ref text; v_owner uuid; v_grant_seq bigint; v_applied jsonb; v_sid uuid := try_uuid(p_subject_id);
begin
  perform maintenance_guard();
  perform set_config('cyberos.god_act_fn', 'propose_god_act', true);   -- the act function of this transaction (N6, P3)
  v_resp := replay(p_request_id, 'propose_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;
  if p_actor is null or not is_current_god(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act.' using errcode = 'P0001';
  end if;
  select * into op from god_operations() o where o.name = p_operation;
  if not found then raise exception 'ERR_UNPROCESSABLE: % is not an operation a GOD act runs', coalesce(p_operation, 'no operation') using errcode = 'P0001'; end if;
  -- the rule codes: a set of declared codes, at least one; a code no act sets aside is refused with that code (U-60 A, D-066)
  if p_rule_codes is null or jsonb_typeof(p_rule_codes) <> 'array' or jsonb_array_length(p_rule_codes) = 0
     or exists (select 1 from jsonb_array_elements(p_rule_codes) x where jsonb_typeof(x) <> 'string') then
    raise exception 'ERR_UNPROCESSABLE: name every rule code the act sets aside, at least one' using errcode = 'P0001';
  end if;
  select array_agg(x order by n) into v_codes from (select x, min(n) as n from jsonb_array_elements_text(p_rule_codes) with ordinality e(x, n) group by x) d;
  if cardinality(v_codes) <> jsonb_array_length(p_rule_codes) then
    raise exception 'ERR_UNPROCESSABLE: a rule code is named once' using errcode = 'P0001';
  end if;
  foreach c in array v_codes loop
    v_never := case c
      when 'god:not_owner' then '[god:not_owner] Only the organization owner grants or revokes GOD, also not by a GOD act.'
      when 'god:statement_not_approved' then '[god:statement_not_approved] A GOD act runs only once its approver approves the statement of the risks, naming that statement''s fingerprint.'
      when 'god:god_record_append_only' then '[god:god_record_append_only] A GOD record entry is never changed or deleted, also not by a GOD act.' end;
    if v_never is not null then raise exception 'ERR_FORBIDDEN: %', v_never using errcode = 'P0001'; end if;
    if not exists (select 1 from god_rule_texts() rt where rt.code = c) then
      raise exception 'ERR_UNPROCESSABLE: % is not a declared rule code', c using errcode = 'P0001';
    end if;
  end loop;
  -- the subject: of the operation's kind, its digest as the holder saw it
  if op.subject_kind is not null and p_subject_kind is distinct from op.subject_kind then
    raise exception 'ERR_UNPROCESSABLE: % acts on a record of kind %', p_operation, op.subject_kind using errcode = 'P0001';
  end if;
  -- no act changes or deletes a holding's or the owner's record, or the people and agents they name (review round 1, M2). Interim
  -- and fail-closed, pending an analyst decision between REQ-GOD-05 and REQ-GOD-01 (god_owner_record_kinds)
  if op.change in ('change', 'delete') and p_subject_kind = any(god_owner_record_kinds()) then
    raise exception 'ERR_FORBIDDEN: [god:not_owner] Only the organization owner grants or revokes GOD, also not by a GOD act. Holdings and owner records change only through a grant, a revocation, a retirement or the end of an admission.' using errcode = 'P0001';
  end if;
  -- a record of a declared kind is named by its id (god_acts.subject_id is text: revision v0.26.2, ADR-016 point 1a)
  if v_sid is null then
    raise exception 'ERR_UNPROCESSABLE: a GOD act names a record of a declared kind by its id' using errcode = 'P0001';
  end if;
  v_sha := god_subject_sha256(p_subject_kind, v_sid);
  if v_sha is null then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  if p_subject_sha256 is distinct from v_sha then
    raise exception 'ERR_STALE: the subject fingerprint does not match the record as it is now; read it again' using errcode = 'P0001';
  end if;
  -- the arguments: the operation's own parameters, never its actor, its request, its subject or its kind
  if jsonb_typeof(v_args) <> 'object' then raise exception 'ERR_UNPROCESSABLE: the arguments are an object' using errcode = 'P0001'; end if;
  for k in select jsonb_object_keys(v_args) loop
    if k in ('p_actor', 'p_request_id', op.id_arg, coalesce(op.kind_arg, ''))
       or not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                       where n.nspname = 'public' and p.proname = op.fn and k = any(p.proargnames)) then
      raise exception 'ERR_UNPROCESSABLE: % is not an argument of %', k, p_operation using errcode = 'P0001';
    end if;
  end loop;
  -- directed or unattended (REQ-GOD-09): decided by facts the agent cannot set
  select kind into v_kind from users where id = p_actor;
  if v_kind = 'service' then
    select * into s from service_identities where user_id = p_actor;
    v_unattended := s.unattended;
    if v_unattended then
      if p_direction_token_sha256 is not null or p_session_id is not null then
        raise exception 'ERR_UNPROCESSABLE: this identity runs unattended, where no person directs the session; it carries no direction token' using errcode = 'P0001';
      end if;
    else
      select * into t from god_direction_tokens d
       where d.token_sha256 = p_direction_token_sha256 and d.identity = p_actor and d.session_id = p_session_id and d.expires_at > now()
         and is_admitted(d.person);
      if not found then
        raise exception 'ERR_FORBIDDEN: [god:direction_missing] An act of an agent that does not run unattended needs a valid direction token a signed-in person created for this session.' using errcode = 'P0001';
      end if;
    end if;
  elsif p_direction_token_sha256 is not null or p_session_id is not null then
    raise exception 'ERR_UNPROCESSABLE: a direction token goes with an act of an agent; a person approves their own act' using errcode = 'P0001';
  end if;
  if v_unattended then perform pg_advisory_xact_lock(hashtextextended('god:record', 0)); end if;   -- the GOD record's lock first
  -- the holding as it is now, under the lock for an act applied here (review round 1, L1)
  v_ref := god_holding_ref(p_actor);
  if v_ref is null then
    raise exception 'ERR_FORBIDDEN: [god:not_god_holder] Only a current GOD holder proposes a GOD act.' using errcode = 'P0001';
  end if;
  if v_unattended then
    -- the subject's row next, then its digest read again: what the standing statement covers is the record as it is now (M1)
    -- FOR NO KEY UPDATE, not FOR UPDATE, for any operation but a delete: it does not conflict with the FOR KEY SHARE a foreign key's
    -- insert takes in another transaction. An ordinary gate2_accept on the same submission locks the package FOR UPDATE, then takes
    -- KEY SHARE on the submission by inserting its decision; the act's own gate2_accept takes the package after this lock on the
    -- submission. With FOR UPDATE here the two orders would deadlock; with FOR NO KEY UPDATE the ordinary one passes and the act
    -- waits for its package (review rounds 2, M-A, and 3, L1). A transaction never conflicts with its own locks, so the act's own
    -- insert is not the reason. A delete takes FOR UPDATE, so no foreign-key insert naming the subject comes between the
    -- dependents its statement lists and the delete (review round 3, M3; as in approve_god_act)
    execute format('select 1 from public.%I where id = $1 for ' || case when op.change = 'delete' then 'update' else 'no key update' end,
                   p_subject_kind) using v_sid;
    v_sha := god_subject_sha256(p_subject_kind, v_sid);
    if v_sha is null then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;   -- deleted between the reads (L-d)
    if v_sha is distinct from p_subject_sha256 then
      raise exception 'ERR_STALE: the subject fingerprint does not match the record as it is now; read it again' using errcode = 'P0001';
    end if;
  end if;
  v_statement := god_statement(p_actor, p_operation, v_codes, p_subject_kind, v_sid, v_sha, v_args, t.person, v_unattended);
  insert into god_acts (holder, holder_ref, operation, args, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256,
                        direction_token, session_id, directing_user_id, unattended, request_id)
    values (p_actor, v_ref, p_operation, v_args, v_codes, p_subject_kind, v_sid::text, v_sha, v_statement,
            encode(sha256(convert_to(v_statement, 'UTF8')), 'hex'), t.id, t.session_id, t.person, v_unattended, p_request_id)
    returning id into v_id;
  v_resp := jsonb_build_object('status', 'proposed', 'act_id', v_id, 'state', 'proposed', 'operation', p_operation, 'rule_codes', to_jsonb(v_codes),
    'subject_kind', p_subject_kind, 'subject_id', v_sid, 'subject_sha256', v_sha, 'statement', v_statement,
    'statement_sha256', encode(sha256(convert_to(v_statement, 'UTF8')), 'hex'),
    'approver_id', case when v_unattended then null else coalesce(t.person, p_actor) end);
  if v_unattended then
    -- applied at once under the standing statement, the organization owner approver of record; the entry cites the grant's entry,
    -- which carries the standing statement and its digest (REQ-GOD-03, REQ-GOD-04)
    select o.user_id into v_owner from org_admins o where o.effective_to is null;
    select max(g.seq) into v_grant_seq from god_record g where g.entry_kind = 'grant' and g.subject_kind = 'god_holders' and g.subject_id::text = v_ref;
    v_applied := god_apply_act(v_id, v_owner, v_grant_seq);
    v_resp := v_resp || (v_applied - 'result');
    perform log_and_return(p_request_id, 'propose_god_act', p_actor, v_resp);   -- the operation's result only in this call's answer
    return god_act_fn_done(v_resp || jsonb_build_object('result', v_applied->'result'));
  end if;
  return god_act_fn_done(log_and_return(p_request_id, 'propose_god_act', p_actor, v_resp));
end $$;
revoke execute on function propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid) from public, anon, authenticated;
grant execute on function propose_god_act(text, jsonb, text, text, text, jsonb, text, text, uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- approve (REQ-GOD-04): the GOD record's lock first; approver, holding, subject fingerprint and a delete's statement checked
-- again, else stale
create or replace function approve_god_act(p_act uuid, p_statement_sha256 text, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; a god_acts; op record; v_approver uuid; v_applied jsonb; v_sha text;
begin
  perform maintenance_guard();
  perform set_config('cyberos.god_act_fn', 'approve_god_act', true);   -- the act function of this transaction (N6, P3)
  v_resp := replay(p_request_id, 'approve_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;
  perform pg_advisory_xact_lock(hashtextextended('god:record', 0));      -- the GOD record's lock first (ADR-016 point 3)
  select * into a from god_acts where id = p_act for update;
  if not found then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  v_approver := coalesce(a.directing_user_id, a.holder);
  if p_actor is null or (p_actor is distinct from v_approver and p_actor is distinct from a.holder and not is_org_admin(p_actor)) then
    raise exception 'ERR_NOT_FOUND' using errcode = 'P0002';   -- not the act's holder, approver or S: nothing disclosed (DEC-160)
  end if;
  if a.state <> 'proposed' then
    raise exception 'ERR_CONFLICT: this GOD act is %; only a proposed act is approved', a.state using errcode = 'P0001';
  end if;
  if p_actor is distinct from v_approver or not is_admitted(p_actor) then
    raise exception 'ERR_FORBIDDEN: [god:statement_not_approved] A GOD act runs only once its approver approves the statement of the risks, naming that statement''s fingerprint. Its approver approves it, signed in themselves.' using errcode = 'P0001';
  end if;
  if p_statement_sha256 is distinct from a.statement_sha256 then
    raise exception 'ERR_UNPROCESSABLE: [god:statement_not_approved] A GOD act runs only once its approver approves the statement of the risks, naming that statement''s fingerprint. The fingerprint named is not this statement''s.' using errcode = 'P0001';
  end if;
  select * into op from god_operations() o where o.name = a.operation;
  -- the subject's row, after the GOD record's lock and the act's (review round 1, M1): nobody changes it between the fingerprint
  -- read below and the operation.
  -- A delete takes it FOR UPDATE, which also waits for and then holds off every foreign-key insert naming the subject (FOR KEY
  -- SHARE), so the dependents read below are the ones the delete meets (review round 3, M3). Any other operation takes FOR NO KEY
  -- UPDATE: an ordinary gate2_accept on the same submission locks the package FOR UPDATE, then takes KEY SHARE on the submission by
  -- inserting its decision, while the act's own gate2_accept takes the package after this lock on the submission; FOR UPDATE here
  -- would let the two deadlock (review rounds 2, M-A, and 3, L1). A transaction never conflicts with its own locks, so the act's
  -- own insert is not the reason.
  execute format('select 1 from public.%I where id = $1 for ' || case when op.change = 'delete' then 'update' else 'no key update' end,
                 a.subject_kind) using a.subject_id::uuid;
  v_sha := god_subject_sha256(a.subject_kind, a.subject_id::uuid);
  -- the holding, the subject and the statement as they are now (spec section 6, REQ-GOD-05): changed since the statement, the act
  -- is stale and nothing else changes. A subject gone since the statement is a change like any other (review round 3, M1).
  -- The statement is built again for every operation and compared whole (review round 4, M-1): every line of it, the people it
  -- names (the project's current members, or the person the subject is) and their labels, the approver it names, and for a delete
  -- its dependents, each with its fingerprint, and the stored files it removes (review round 3, M3). This comes before the
  -- operation runs, so a stale delete answers stale even while god_delete is not yet on the installation.
  if god_holding_ref(a.holder) is distinct from a.holder_ref or v_sha is null or v_sha is distinct from a.subject_sha256
     or god_statement(a.holder, a.operation, a.rule_codes, a.subject_kind, a.subject_id::uuid, v_sha, a.args,
                      a.directing_user_id, a.unattended) is distinct from a.statement then
    update god_acts set state = 'stale', decided_at = now() where id = p_act;
    return god_act_fn_done(log_and_return(p_request_id, 'approve_god_act', p_actor, jsonb_build_object('status', 'stale', 'act_id', p_act,
      'state', 'stale', 'reason', 'statement_stale')));
  end if;
  v_applied := god_apply_act(p_act, p_actor, null);
  perform log_and_return(p_request_id, 'approve_god_act', p_actor, v_applied - 'result');   -- the operation's result only in this answer
  return god_act_fn_done(v_applied);
end $$;
revoke execute on function approve_god_act(uuid, text, uuid, uuid) from public, anon, authenticated;
grant execute on function approve_god_act(uuid, text, uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- cancel: changes nothing else and adds no entry (REQ-GOD-04)
create or replace function cancel_god_act(p_act uuid, p_actor uuid, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_resp jsonb; a god_acts;
begin
  perform maintenance_guard();
  perform set_config('cyberos.god_act_fn', 'cancel_god_act', true);   -- the act function of this transaction (N6, P3)
  v_resp := replay(p_request_id, 'cancel_god_act', p_actor); if v_resp is not null then return god_act_fn_done(v_resp); end if;
  select * into a from god_acts where id = p_act for update;
  if not found or p_actor is null or (p_actor is distinct from a.holder and p_actor is distinct from a.directing_user_id) then
    raise exception 'ERR_NOT_FOUND' using errcode = 'P0002';
  end if;
  if a.state <> 'proposed' then
    raise exception 'ERR_CONFLICT: this GOD act is %; only a proposed act is cancelled', a.state using errcode = 'P0001';
  end if;
  update god_acts set state = 'cancelled', decided_at = now() where id = p_act;
  return god_act_fn_done(log_and_return(p_request_id, 'cancel_god_act', p_actor, jsonb_build_object('status', 'cancelled', 'act_id', p_act, 'state', 'cancelled')));
end $$;
revoke execute on function cancel_god_act(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function cancel_god_act(uuid, uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- use (revision v0.26.2; ADR-016 points 1a, 3 and 4; DEC-368): an applied act used once where no act can be applying, by one
-- conditional update, so of two concurrent uses one matches and the other is refused
create or replace function god_act_use_window() returns interval
language sql immutable set search_path = public as $$
  select interval '15 minutes'   -- god.ts's, compared by the declaration test (T-GOD02-04)
$$;
revoke execute on function god_act_use_window() from public, anon, authenticated, service_role;

create or replace function use_god_act(p_act uuid, p_operation text, p_subject_kind text, p_subject_id text, p_actor uuid) returns text[]
language plpgsql security definer set search_path = public as $$
declare v_codes text[];
begin
  -- no maintenance check of its own: the job gate makes the job's 503 checks before it, and pair_device and the claim make theirs
  -- never inside another act function's work: a flag already set on entry is refused (review round 8, A-L4)
  if coalesce(current_setting('cyberos.god_act_fn', true), '') <> '' then
    raise exception 'ERR_FORBIDDEN: [god:act_not_usable] This GOD act cannot be used here: it is used inside another GOD act''s work.'
      using errcode = 'P0001';
  end if;
  -- the GOD record's lock in its shared form, so a use and a grant, a revocation or an approval, which take it whole, follow one
  -- another (review round 8, A-L6)
  perform pg_advisory_xact_lock_shared(hashtextextended('god:record', 0));
  perform set_config('cyberos.god_act_fn', 'use_god_act', true);   -- the act function of this transaction (N6, P3)
  update god_acts a set used_at = now(), used_txid = txid_current()
   where a.id = p_act and a.state = 'applied' and a.used_at is null
     -- each operation with its own subject kind (ADR-016 point 1a; review round 8, A-L5)
     and (p_operation, p_subject_kind) in (('run_job', 'job_route'), ('queue_inference', 'conversations'), ('create_pairing_code', 'users'))
     and a.operation = p_operation
     and a.holder = p_actor and a.subject_kind = p_subject_kind and a.subject_id = p_subject_id
     -- the rule-code condition: job:scheduler_only for run_job; none for the other two, whose codes are what the use sets aside
     and (p_operation <> 'run_job' or 'job:scheduler_only' = any(a.rule_codes))
     and a.decided_at > now() - god_act_use_window() and is_current_god(a.holder)
     -- the holding the act was approved under, still the holder's: a handover and back, or a revocation and a new grant, ends it,
     -- as approve_god_act makes such an act stale
     and god_holding_ref(a.holder) is not distinct from a.holder_ref
  returning a.rule_codes into v_codes;
  perform set_config('cyberos.god_act_fn', '', true);
  if v_codes is null then
    raise exception 'ERR_FORBIDDEN: [god:act_not_usable] This GOD act cannot be used here: it is not applied, already used, too old, of another holder or subject, or its holder is no longer a current GOD holder.'
      using errcode = 'P0001';
  end if;
  -- a queuing act's use names the act for the transaction, so god_read finds it (ADR-016 points 1a and 4; review round 8, A-L1)
  if p_operation = 'queue_inference' then perform set_config('cyberos.god_act', p_act::text, true); end if;
  return v_codes;
end $$;
revoke execute on function use_god_act(uuid, text, text, text, uuid) from public, anon, authenticated;
grant execute on function use_god_act(uuid, text, text, text, uuid) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- the act as its holder, its approver and S read it (the statement screen reads its state from here)
create or replace function god_act_view(p_act uuid, p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare a god_acts; v_approver uuid; v_seq bigint;
begin
  select * into a from god_acts where id = p_act;
  if not found or p_actor is null then raise exception 'ERR_NOT_FOUND' using errcode = 'P0002'; end if;
  v_approver := case when a.unattended then a.approved_by else coalesce(a.directing_user_id, a.holder) end;
  if p_actor is distinct from a.holder and p_actor is distinct from v_approver and not is_org_admin(p_actor) then
    raise exception 'ERR_NOT_FOUND' using errcode = 'P0002';
  end if;
  select g.seq into v_seq from god_record g where g.entry_kind = 'act' and g.act_id = a.id;
  return jsonb_build_object('act_id', a.id, 'state', a.state, 'operation', a.operation, 'rule_codes', to_jsonb(a.rule_codes),
    'subject_kind', a.subject_kind, 'subject_id', a.subject_id, 'subject_sha256', a.subject_sha256,
    'statement', a.statement, 'statement_sha256', a.statement_sha256,
    'holder_id', a.holder, 'holder', god_actor_name(a.holder), 'holder_kind', (select kind from users where id = a.holder),
    'approver_id', v_approver, 'approver', god_actor_name(v_approver), 'directed', a.directing_user_id is not null,
    'session_id', a.session_id, 'unattended', a.unattended, 'approved_by', a.approved_by,
    'created_at', a.created_at, 'decided_at', a.decided_at, 'entry_seq', v_seq,
    -- each a boolean, never null: an act with no directing person or no approver yet answers false (review round 6, L2)
    'can_approve', coalesce(a.state = 'proposed' and p_actor = v_approver and is_admitted(p_actor), false),
    'can_cancel', coalesce(a.state = 'proposed' and (p_actor = a.holder or p_actor = a.directing_user_id), false));
end $$;
revoke execute on function god_act_view(uuid, uuid) from public, anon, authenticated;
grant execute on function god_act_view(uuid, uuid) to service_role;
