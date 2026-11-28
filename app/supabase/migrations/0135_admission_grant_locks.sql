-- CyberOS SDD — schema v0, part 135: no grant outlives an admission end (audit finding admission/end-admission-grant-race, low;
-- open item audit-admission-grant-race; spec §19 REQ-KEY-09, REQ-ACC-02). end_admission (0116) takes org_admins, then the person's
-- users row, for update, and then ends their memberships, GOD holding and devices. The functions that grant those read is_admitted
-- without a lock end_admission holds, so a grant that read admission while an end was still uncommitted inserted its row after the
-- end's updates had run: an open membership, approver assignment, GOD holding or device for a person no longer admitted, live
-- again on S's ordinary admit, and an owner who is not admitted. As 0119 did for save_provider_key, each now takes a lock the end
-- holds before it reads admission, so it waits for an end in flight, then sees it and refuses; an end that comes second waits for
-- the grant and then ends (or refuses for) what it granted.
--
-- add_member, appoint_approver, designate_evidence_reviewer
--     the subject's users row for share, after the project lock and before admission is read (again, for the two that checked it
--     before the lock). Order: projects, then users. end_admission locks no project, so the two cannot wait on each other.
-- create_project, grant_god
--     the subject's users row for share before admission is read; nothing is locked before it.
-- pair_device
--     the code's person's users row for share, after the pairing code's lock (end_admission does not lock pairing codes).
-- hand_over_org_admin
--     the current owner row (org_admins for update), the lock end_admission takes first, before admission is read. A users lock
--     here would deadlock: the handover then takes org_admins in move_org_admin while end_admission, holding org_admins, waits for
--     users. Order: installation_settings (the owner lock, as before), then org_admins, as move_org_admin already takes them.
--
-- SDD-TEAM-01's locks (ADR-013 point 1: the gates take the project for no key update, the package lock) are kept and come first;
-- none of those functions locks a users row, and the only functions that do (end_admission, save_provider_key) lock no project.
-- Each function is redefined from its current definition with only the anchored text changed; the block fails the migration unless
-- each anchor occurs exactly once (as 0066). Signatures and grants are unchanged. tests/audit4_races.test.ts (real database).

do $$
declare p record; v_def text;
begin
  for p in select * from (values
    (1, 'add_member(uuid, uuid, uuid, uuid)'::regprocedure,
     $a$  if not is_admitted(p_user) then raise exception 'ERR_UNPROCESSABLE: user is not admitted'$a$,
     $a$  perform 1 from users where id = p_user for share;                            -- waits for an admission end in flight (0135)
  if not is_admitted(p_user) then raise exception 'ERR_UNPROCESSABLE: user is not admitted'$a$),
    (2, 'appoint_approver(uuid, uuid, uuid, uuid)'::regprocedure,
     $a$  perform 1 from projects where id = p_project for update;
$a$,
     $a$  perform 1 from projects where id = p_project for update;
  perform 1 from users where id = p_user for share;                            -- waits for an admission end in flight (0135)
  if not is_admitted(p_user) then raise exception 'ERR_UNPROCESSABLE: approver must be an admitted user' using errcode = 'P0001'; end if;
$a$),
    (3, 'designate_evidence_reviewer(uuid, uuid, uuid, uuid)'::regprocedure,
     $a$  perform 1 from projects where id = p_project for update;                       -- serializes designations and approver appointments
$a$,
     $a$  perform 1 from projects where id = p_project for update;                       -- serializes designations and approver appointments
  perform 1 from users where id = p_user for share;                            -- waits for an admission end in flight (0135)
  if not is_admitted(p_user) then raise exception 'ERR_UNPROCESSABLE: the evidence reviewer must be an admitted user' using errcode = 'P0001'; end if;
$a$),
    (4, 'create_project(text, uuid, uuid, uuid)'::regprocedure,
     $a$  if not is_admitted(p_approver) then$a$,
     $a$  perform 1 from users where id = p_approver for share;                        -- waits for an admission end in flight (0135)
  if not is_admitted(p_approver) then$a$),
    (5, 'grant_god(uuid, uuid, uuid)'::regprocedure,
     $a$  if not is_admitted(p_user) then$a$,
     $a$  perform 1 from users where id = p_user for share;                            -- waits for an admission end in flight (0135)
  if not is_admitted(p_user) then$a$),
    (6, 'pair_device(text, text, text)'::regprocedure,
     $a$    if not is_admitted(v_user) then$a$,
     $a$    perform 1 from users where id = v_user for share;                          -- waits for an admission end in flight (0135)
    if not is_admitted(v_user) then$a$),
    (7, 'hand_over_org_admin(uuid, uuid, uuid)'::regprocedure,
     $a$  if not is_admitted(p_to) then$a$,
     $a$  perform 1 from org_admins where effective_to is null for update;           -- end_admission's first lock: waits for an end in flight (0135)
  if not is_admitted(p_to) then$a$)
  ) as t(n, fn, old, new)
  order by n
  loop
    v_def := pg_get_functiondef(p.fn);
    if (length(v_def) - length(replace(v_def, p.old, ''))) / length(p.old) <> 1 then
      raise exception '0135: anchor % not found exactly once in %', p.n, p.fn;
    end if;
    execute replace(v_def, p.old, p.new);
  end loop;
end $$;

-- Privileges: service_role only, as before (create or replace keeps them; stated, as since 0013).
revoke execute on function add_member(uuid, uuid, uuid, uuid), appoint_approver(uuid, uuid, uuid, uuid), designate_evidence_reviewer(uuid, uuid, uuid, uuid),
  create_project(text, uuid, uuid, uuid), grant_god(uuid, uuid, uuid), pair_device(text, text, text), hand_over_org_admin(uuid, uuid, uuid)
  from public, anon, authenticated;
grant execute on function add_member(uuid, uuid, uuid, uuid), appoint_approver(uuid, uuid, uuid, uuid), designate_evidence_reviewer(uuid, uuid, uuid, uuid),
  create_project(text, uuid, uuid, uuid), grant_god(uuid, uuid, uuid), pair_device(text, text, text), hand_over_org_admin(uuid, uuid, uuid)
  to service_role;
