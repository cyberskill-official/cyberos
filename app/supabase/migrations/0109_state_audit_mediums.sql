-- CyberOS SDD — schema v0, part 109: medium findings of the state-machine audit, each a C-33 bug-path repair
-- (REC-AUDIT-005 section 2, sdd/records/audit-2026-11-10-state-machines.md; sm-mediums batch B). A function changed by one or two
-- exact replacements is patched from its current definition (each anchor must occur exactly once, else the migration fails), as
-- 0102 does; a short one is restated whole. Same signatures, security and settings; execute stays with service_role only.
--
-- - db-gates-1#0 (current_authorization; spec.md:142): a package with no authorization row is active. bootstrap_load writes
--   packages and no authorization row (create_package writes 'active'), so the function returned NULL and its readers disagreed:
--   the handoff functions read active, while the package page printed an empty "Authorization:", offered Resume for a package never
--   paused and hid the handoff form, and a task bundle recorded authorization null. One default in the one function fixes every
--   reader; the coalesces already in handoff_source, record_handoff and verify_handoff stay, now redundant. Exports already written
--   keep their manifests. tests/bootstrap_loader.test.ts.
-- - db-gates-1#2 (report_progress; spec.md:143): progress names a revision of its own package. Any revision id was linked (only the
--   foreign key checked it), so a member of one project could put a row in another project's revision trace and task bundles, and
--   an unknown id was an untagged foreign-key error (500). Asked after the membership check, so a non-member still learns nothing
--   (DEC-160); null stays allowed. Rows already written are kept. tests/gate1.test.ts.
-- - db-gates-1#3, db-delivery-2#2 (revision_out_of_date, gate1_approve; spec.md:145, :252, section 13): "out of date" is the gate's
--   own predicate. The label read predecessor <> current approved revision, a null current included, while gate1_approve refused
--   only when a current approved revision exists; so with nothing approved, a revision built on a draft was labelled out of date and
--   left the approver's queue, yet the gate accepted it. The function now asks for a current approved revision, and gate1_approve
--   calls it in place of its own formula, at the same point of its checks (the order of refusals is unchanged; the package row is
--   locked before, so both read the same current revision): one derivation (DEC-248 (2)). The revision page no longer offers
--   Approve on an out-of-date revision. tests/audit4_out_of_date.test.ts, tests/ui/gate1_out_of_date.test.ts.
-- - db-delivery-2#11 (resume_view; spec.md:252): a reviewer's "Review needed" and a member's "Readiness blockers" leave out-of-date
--   revisions out, as the approver's items already did: a revision that can never pass Gate 1 is not work. Shipped with the
--   predicate above, so only revisions the gate refuses leave. tests/audit4_out_of_date.test.ts.
-- - db-gates-1#11, integrity part only (org_admins): a person holds at most one current S row, as approver_current_uq and
--   memberships_one_current hold for their tables; the index on current rows is now unique. A database where one person already
--   holds two current rows stops this migration with a plain error naming how many people do (no ids, no emails), before the index
--   is built: end the duplicates first. Appointing and ending S is left to a specification revision (ending S is not in the
--   specification, and a second S could grant the GOD role). tests/first_owner.test.ts.
-- - db-gates-2#5 (create_inference_request; spec.md:247 "with reason"): a 'paused' refusal carries the pause's reason in force when
--   it was refused (paused_reason; null for any other answer), read in the statement that decides the refusal, so a page opened
--   before the pause shows that reason, not the settings it read at load. Responses logged earlier lack the key and the screen falls back for them only.
--   tests/connector_availability.test.ts, tests/ui/ai_paused.test.ts.
-- Already fixed, not repeated here: db-delivery-2#0 (the proof item counts only a proof by the evidence reviewer of that time:
-- run_reviewer_proof in resume_view, 0107).

create or replace function current_authorization(p_package uuid) returns text
language sql stable security definer set search_path = public as $$
  -- a package with no authorization row is active, the state create_package writes: bootstrap_load inserts packages without one (0109)
  select coalesce((select state from authorizations where package_id = p_package order by seq desc limit 1), 'active');
$$;
revoke execute on function current_authorization(uuid) from public, anon, authenticated;
grant execute on function current_authorization(uuid) to service_role;

do $$
declare v_fn constant regprocedure := 'report_progress(uuid, uuid, text, text, text, uuid, uuid)'::regprocedure; v_def text;
  v_old constant text := $a$  insert into progress_reports (package_id, revision_id$a$;
  v_new constant text := $a$  if p_revision is not null and not exists (select 1 from package_revisions where id = p_revision and package_id = p_package) then
    raise exception 'ERR_NOT_FOUND: revision is not a revision of this package' using errcode = 'P0002';   -- 0109: never another package's trace
  end if;
  insert into progress_reports (package_id, revision_id$a$;
begin
  v_def := pg_get_functiondef(v_fn);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0109: anchor not found exactly once in %', v_fn;
  end if;
  execute replace(v_def, v_old, v_new);
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;

-- The one derivation of "out of date" (DEC-248 (2)): gate1_approve calls it for its ERR_STALE refusal, and every view labels or
-- filters by it. A revision is out of date only when a current approved revision exists and it does not build on it.
create or replace function revision_out_of_date(p_revision uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select r.status in ('draft', 'ready') and p.current_approved_revision is not null and r.predecessor_id is distinct from p.current_approved_revision
    from package_revisions r join packages p on p.id = r.package_id where r.id = p_revision
$$;
revoke execute on function revision_out_of_date(uuid) from public, anon, authenticated;
grant execute on function revision_out_of_date(uuid) to service_role;

do $$
declare v_fn constant regprocedure := 'gate1_approve(uuid, text, uuid, uuid, uuid, text)'::regprocedure; v_def text;
  v_old constant text := $a$if v_current is not null and v_pred is distinct from v_current then$a$;
  v_new constant text := $a$if revision_out_of_date(p_revision) then   -- the label's own function, read under the package lock (0109)$a$;
begin
  v_def := pg_get_functiondef(v_fn);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0109: anchor not found exactly once in %', v_fn;
  end if;
  execute replace(v_def, v_old, v_new);
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;

do $$
declare v_fn constant regprocedure := 'resume_view(uuid)'::regprocedure; v_def text; x record;
begin
  v_def := pg_get_functiondef(v_fn);
  for x in select * from (values
    ($a$where r.project_id = p.id and r.status = 'ready' and not is_current_approver(p.id, p_actor)$a$,
     $a$where r.project_id = p.id and r.status = 'ready' and not is_current_approver(p.id, p_actor) and not revision_out_of_date(r.id)   -- 0109$a$),
    ($a$where r.project_id = p.id and r.status = 'draft'$a$,
     $a$where r.project_id = p.id and r.status = 'draft' and not revision_out_of_date(r.id)   -- 0109$a$)) as t(anchor, replacement)
  loop
    if (length(v_def) - length(replace(v_def, x.anchor, ''))) / length(x.anchor) <> 1 then
      raise exception '0109: anchor not found exactly once in %: %', v_fn, x.anchor;
    end if;
    v_def := replace(v_def, x.anchor, x.replacement);
  end loop;
  execute v_def;
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;

do $$
declare v_fn constant regprocedure := 'create_inference_request(uuid, uuid, text, text, uuid, uuid)'::regprocedure; v_def text; x record;
begin
  v_def := pg_get_functiondef(v_fn);
  for x in select * from (values
    ($a$v_status text; v_reason text;$a$, $a$v_status text; v_reason text; v_paused_reason text;$a$),
    -- the refusal and the pause's reason in one statement (the helper is stable, so it reads that statement's snapshot): a resume
    -- or a new reason committed in between cannot pair a 'paused' refusal with another reason or none (0109)
    ($a$v_reason := inference_request_refusal(v_project, v_pid);$a$,
     $a$select inference_request_refusal(v_project, v_pid), (select paused_reason from project_settings where project_id = v_project)
    into v_reason, v_paused_reason;$a$),
    ($a$'allowance', allowance_status());$a$,
     $a$'allowance', allowance_status(),
    'paused_reason', case when v_reason = 'paused' then v_paused_reason end);   -- 0109$a$)) as t(anchor, replacement)
  loop
    if (length(v_def) - length(replace(v_def, x.anchor, ''))) / length(x.anchor) <> 1 then
      raise exception '0109: anchor not found exactly once in %: %', v_fn, x.anchor;
    end if;
    v_def := replace(v_def, x.anchor, x.replacement);
  end loop;
  execute v_def;
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;

-- One current S row per person, as approver_current_uq and memberships_one_current do for their tables. Checked first, so a
-- database with duplicates stops here by name rather than on the index build; the message counts people and names nobody.
do $$
declare v_people integer;
begin
  select count(*) into v_people from (select 1 from org_admins where effective_to is null group by user_id having count(*) > 1) d;
  if v_people > 0 then
    raise exception '0109 org_admins_current_uq: % person(s) hold more than one current organization admin row (org_admins, effective_to is null); end the duplicates before this migration applies', v_people;
  end if;
end $$;
drop index org_admins_current_idx;
create unique index org_admins_current_uq on org_admins (user_id) where effective_to is null;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- sm-mediums batch B, slice 2 (REC-AUDIT-005 section 2: db-delivery-1, db-source-adapters-1, db-discovery-ai-1, installer-scripts-1).
-- - db-delivery-1#0 ("accepted"; spec section 6 Gate 2 row, DEC-144 spec.md:144): one predicate. 0102 already makes bootstrap_load
--   write the submission's digest on its Gate 2 decision; a decision an earlier load wrote keeps the revision's digest (immutable),
--   and trace_submission read "accepted" as verdict accept AND decision digest = submission digest, so the trace said false where
--   the delivery page, releases and handoffs said accepted. It now reads verdict = 'accept', as accepted_submissions and
--   handoff_source do; gate2_accept, the only live writer, always writes the submission's digest. decisions_gate2_is_acceptance
--   states DEC-144 ("the database records Gate 2 acceptance only"), so "a Gate 2 decision exists" (delivery_view, gate2_accept,
--   resume_view, counted_scope_runs) and "verdict accept" are the same set by declaration. NOT VALID: existing rows are not
--   scanned (every writer in every migration writes 'accept' at Gate 2). tests/bootstrap_loader.test.ts, tests/gate2.test.ts.
-- - db-delivery-1#2 (handoff_source; spec section 5 Delivery row): each open finding in a handoff says whether its version is
--   accepted and whether it is the latest, so an agent is not sent to fix an accepted or superseded version as if it were current.
--   Handoffs already recorded keep their stored files. tests/handoffs.test.ts.
-- - db-delivery-1#10 (own_review_present; spec section 6 Gate 2 "required own-work review", C-11): one function for "a review by
--   someone other than the current approver exists on this exact version". gate2_accept asked it inline (reviewer <> the acting
--   approver, who is the current approver there), while resume_view and the delivery page asked only whether any review exists; so a
--   member who reviewed and was then appointed approver saw Accept and a "Ready for your Gate 2 decision" item the gate refused,
--   and nobody else was offered the review. The gate (same refusal text), both resume items and delivery_view ('review_present',
--   read by the delivery page) now call it. tests/gate2.test.ts, tests/ui/delivery_gate2_states.test.ts.
-- - db-source-adapters-1#3 (record_handoff; REQ-HND-02 spec.md:188): a handoff chain never forks. A previous handoff that already
--   has a successor is refused 'ERR_STALE' (verify_handoff already stops a handoff with a successor). Checked under the package row
--   lock the function takes first, so two exports continuing one handoff serialize; a retried request id still replays. A guard,
--   not a unique index: rows already written may hold a fork and are left as they are. The panel's "continues" default follows the
--   newest handoff after an export. tests/handoffs.test.ts.
-- - db-source-adapters-1#5+6 (record_coverage_unit, record_proof; REQ-SRC-03): a re-recorded unit keeps its last proof link (read
--   from the unit's current version after the coverage lock; only last_proof_id is carried, never eligibility or provenance), and a
--   failing proof leaves a retired or unavailable unit as it was (an eligible one still becomes ineligible). The form already starts
--   from the unit's current version (0103). tests/source.test.ts.
-- Already fixed, not repeated here: db-discovery-ai-1#6 (discard_proposal, its route and the Discard control: 0106). Left by
-- decision: installer-scripts-1#9 (tracked as installer-release-version).

alter table decisions add constraint decisions_gate2_is_acceptance check (gate <> 2 or verdict = 'accept') not valid;

do $$
declare v_fn constant regprocedure := 'trace_submission(uuid, text, jsonb, jsonb)'::regprocedure; v_def text;
  v_old constant text := $a$'accepted', v_dec.id is not null and v_dec.verdict = 'accept' and v_dec.subject_sha256 = s.content_sha256,$a$;
  v_new constant text := $a$'accepted', v_dec.id is not null and v_dec.verdict = 'accept',   -- 0109: the predicate accepted_submissions uses$a$;
begin
  v_def := pg_get_functiondef(v_fn);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0109: anchor not found exactly once in %', v_fn;
  end if;
  execute replace(v_def, v_old, v_new);
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;

do $$
declare v_fn constant regprocedure := 'handoff_source(uuid, uuid)'::regprocedure; v_def text;
  v_old constant text := $a$'submission_id', f.submission_id, 'version', s.version, 'delivery_title', dl.title) order by f.created_at)$a$;
  v_new constant text := $a$'submission_id', f.submission_id, 'version', s.version, 'delivery_title', dl.title,
                'accepted', exists (select 1 from decisions d where d.submission_id = s.id and d.gate = 2 and d.verdict = 'accept'),   -- 0109
                'is_latest', s.version = (select max(x.version) from submissions x where x.delivery_id = s.delivery_id)) order by f.created_at)$a$;
begin
  v_def := pg_get_functiondef(v_fn);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0109: anchor not found exactly once in %', v_fn;
  end if;
  execute replace(v_def, v_old, v_new);
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;

-- The one derivation of "the own-contribution review is present" (DEC-248 (2), C-11): a review of this exact version by someone who
-- is not the project's current approver. gate2_accept, resume_view and delivery_view call it.
create or replace function own_review_present(p_submission uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from submissions s join submission_reviews r on r.submission_id = s.id and r.subject_sha256 = s.content_sha256
                 where s.id = p_submission and not is_current_approver(s.project_id, r.reviewer_id));
$$;
revoke execute on function own_review_present(uuid) from public, anon, authenticated;
grant execute on function own_review_present(uuid) to service_role;

do $$
declare v_fn constant regprocedure := 'gate2_accept(uuid, text, uuid, uuid, uuid, jsonb, text)'::regprocedure; v_def text;
  v_old constant text := $a$and not exists (select 1 from submission_reviews r where r.submission_id = p_submission and r.subject_sha256 = s.content_sha256 and r.reviewer_id <> p_actor) then$a$;
  v_new constant text := $a$and not own_review_present(p_submission) then   -- 0109: the acting approver is the current approver here$a$;
begin
  v_def := pg_get_functiondef(v_fn);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0109: anchor not found exactly once in %', v_fn;
  end if;
  execute replace(v_def, v_old, v_new);
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;

do $$
declare v_fn constant regprocedure := 'delivery_view(uuid, uuid)'::regprocedure; v_def text;
  v_old constant text := $a$'approver_contributed', approver_contributed_to(s.id),$a$;
  v_new constant text := $a$'approver_contributed', approver_contributed_to(s.id),
        'review_present', own_review_present(s.id),   -- 0109: the review Gate 2 counts (C-11)$a$;
begin
  v_def := pg_get_functiondef(v_fn);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0109: anchor not found exactly once in %', v_fn;
  end if;
  execute replace(v_def, v_old, v_new);
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;

do $$
declare v_fn constant regprocedure := 'resume_view(uuid)'::regprocedure; v_def text; x record;
begin
  v_def := pg_get_functiondef(v_fn);
  for x in select * from (values
    ($a$and (not approver_contributed_to(s.id) or exists (select 1 from submission_reviews r where r.submission_id = s.id and r.subject_sha256 = s.content_sha256))$a$,
     $a$and (not approver_contributed_to(s.id) or own_review_present(s.id))   -- 0109$a$),
    ($a$and not exists (select 1 from submission_reviews r where r.submission_id = s.id)$a$,
     $a$and not own_review_present(s.id)   -- 0109$a$)) as t(anchor, replacement)
  loop
    if (length(v_def) - length(replace(v_def, x.anchor, ''))) / length(x.anchor) <> 1 then
      raise exception '0109: anchor not found exactly once in %: %', v_fn, x.anchor;
    end if;
    v_def := replace(v_def, x.anchor, x.replacement);
  end loop;
  execute v_def;
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;

do $$
declare v_fn constant regprocedure := 'record_handoff(uuid, text, jsonb, text, text, text, text, uuid, jsonb, jsonb, uuid, uuid)'::regprocedure; v_def text;
  v_old constant text := $a$raise exception 'ERR_UNPROCESSABLE: the previous handoff must belong to this package' using errcode = 'P0001'; end if;$a$;
  v_new constant text := $a$raise exception 'ERR_UNPROCESSABLE: the previous handoff must belong to this package' using errcode = 'P0001'; end if;
    if exists (select 1 from handoffs where previous_id = p_previous) then   -- 0109: a chain never forks (REQ-HND-02)
      raise exception 'ERR_STALE: a later handoff already continues from this one; continue from the latest' using errcode = 'P0001';
    end if;$a$;
begin
  v_def := pg_get_functiondef(v_fn);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0109: anchor not found exactly once in %', v_fn;
  end if;
  execute replace(v_def, v_old, v_new);
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;

do $$
declare v_fn constant regprocedure := 'record_coverage_unit(uuid, text, text, text, jsonb, text, uuid, uuid)'::regprocedure; v_def text; x record;
begin
  v_def := pg_get_functiondef(v_fn);
  for x in select * from (values
    ($a$insert into coverage_units (project_id, unit, classification, rationale, provenance, eligibility, created_by)$a$,
     $a$insert into coverage_units (project_id, unit, classification, rationale, provenance, eligibility, last_proof_id, created_by)$a$),
    ($a$coalesce(p_eligibility, 'eligible'), p_actor) returning id into v_id;$a$,
     $a$coalesce(p_eligibility, 'eligible'),
            -- 0109 (REQ-SRC-03): the unit keeps its last proof link; read after the coverage lock, from its current version
            (select last_proof_id from coverage_units where project_id = p_project and unit = p_unit order by seq desc limit 1), p_actor) returning id into v_id;$a$))
    as t(anchor, replacement)
  loop
    if (length(v_def) - length(replace(v_def, x.anchor, ''))) / length(x.anchor) <> 1 then
      raise exception '0109: anchor not found exactly once in %: %', v_fn, x.anchor;
    end if;
    v_def := replace(v_def, x.anchor, x.replacement);
  end loop;
  execute v_def;
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;

do $$
declare v_fn constant regprocedure := 'record_proof(uuid, text, text, jsonb, uuid, uuid)'::regprocedure; v_def text;
  v_old constant text := $a$case when p_verdict = 'pass' then v_cu.eligibility else 'ineligible' end$a$;
  v_new constant text := $a$case when p_verdict = 'pass' or v_cu.eligibility in ('retired', 'unavailable') then v_cu.eligibility else 'ineligible' end /* 0109 */$a$;
begin
  v_def := pg_get_functiondef(v_fn);
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception '0109: anchor not found exactly once in %', v_fn;
  end if;
  execute replace(v_def, v_old, v_new);
  execute format('revoke execute on function %s from public, anon, authenticated; grant execute on function %s to service_role', v_fn, v_fn);
end $$;
