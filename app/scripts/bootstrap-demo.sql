-- One-off bootstrap of Demo (DEC-013 roster: reviewer demo@cyberskill.world) — pending:two-member-loop, pending:god-revision-gate1.
-- Run in the Supabase SQL editor of the MAIN project AFTER (1) Stephen has run bootstrap-s.sql and (2) Demo has signed in once
-- (the auth callback creates Demo's users row). Idempotent: safe to re-run. Contains no secrets.
-- Uses the real governed functions so the request_log records Stephen as the acting S / approver.
do $$
declare v_stephen uuid; v_demo uuid; v_project uuid; v_r jsonb;
begin
  select id into v_stephen from users where email = 'thai-anh.trinh@cyberskill.world';
  if v_stephen is null then raise exception 'run bootstrap-s.sql first: no users row for thai-anh.trinh@cyberskill.world'; end if;
  select id into v_demo from users where email = 'demo@cyberskill.world';
  if v_demo is null then raise exception 'Demo must sign in once first: no users row for demo@cyberskill.world'; end if;
  select id into v_project from projects where name = 'CyberOS — SDD (first project)';
  if v_project is null then raise exception 'first project missing: run bootstrap-s.sql first'; end if;

  -- S admits Demo (admission is separate from authentication, REQ-ACC-01)
  v_r := admit_user(v_demo, 'demo@cyberskill.world', v_stephen, '00000000-0000-4000-8000-00000000d001');
  raise notice 'admit_user: %', v_r;
  -- A (Stephen) adds Demo as a member of the first project (membership required for review, D-006)
  v_r := add_member(v_project, v_demo, v_stephen, '00000000-0000-4000-8000-00000000d002');
  raise notice 'add_member: %', v_r;
  raise notice 'bootstrap-demo ok: demo = %, project = %', v_demo, v_project;
end $$;
