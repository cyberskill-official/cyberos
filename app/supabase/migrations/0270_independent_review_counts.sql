-- T-TEAM01-02 (revision v0.28, DEC-416 DB1-10 A; spec REQ-TEAM-05, AC-81; plan row 81; ADR-013 point 5). It closes db1-10-views-flag.
-- independent_review_ok is the one function that says which independent review counts. gate1_approve and gate2_accept read it, and so
-- does review_condition_met. This migration does two things:
-- 1. independent_review_ok gives the full answer. Before, its callers added the rule that only a one-person package counts such a
--    review. Now the function has that rule. For a decided subject it gives the review that the decision names in its label. So a new
--    member, a removed report or a new review does not change the answer about a recorded decision.
-- 2. revision_view, delivery_view and the trace (trace_revision and trace_submission; the exports carry it) give `counts` for each
--    independent review. They read it from independent_review_ok, and no view computes it again. The two views also give the setting
--    full_separation_required, which is one reason why no independent review counts.
-- No table changes, no stored row changes and no privilege changes. The gates accept and refuse as before: they read the function only
-- for a one-person package and before the decision. The bodies of part 2 change by patch, so that a change of another part to the same
-- function stays. When an anchor is not in a body exactly one time, the migration stops and changes nothing.

CREATE OR REPLACE FUNCTION public.independent_review_ok(p_kind text, p_subject uuid, p_sha text)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- The review that a gate counts for this exact digest, or null (DEC-416 DB1-10).
  -- A decided subject: the review that the decision names in its label. The label is a fact and does not change.
  -- An undecided subject: the newest valid review (the newest recorded_at, then the highest id), only while one person is counted.
  with s as (select r.package_id, d.id as decision, d.subject_sha256, d.team_label
               from package_revisions r left join decisions d on d.revision_id = r.id and d.gate = 1
              where p_kind = 'revision' and r.id = p_subject
             union all
             select x.package_id, d.id, d.subject_sha256, d.team_label
               from submissions x left join decisions d on d.submission_id = x.id and d.gate = 2
              where p_kind = 'delivery' and x.id = p_subject)
  select case when s.decision is not null then case when s.subject_sha256 = p_sha then try_uuid(s.team_label->>'independent_review_id') end
              when team_case(s.package_id)->>'case' = 'one' then
                (select r.id from independent_reviews_valid(p_kind, p_subject, p_sha) r order by r.recorded_at desc, r.id desc limit 1) end
    from s;
$function$;

create function counts_patch(p_fn text, p_old text, p_new text) returns void language plpgsql set search_path = public as $$
declare v_def text := pg_get_functiondef(p_fn::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '0270: the anchor "%" is not found exactly one time in %', left(p_old, 120), p_fn;
  end if;
  execute replace(v_def, p_old, p_new);
end $$;
revoke execute on function counts_patch(text, text, text) from public, anon, authenticated;

select counts_patch(t.fn, $a$'recorded_at', ir.recorded_at) order by ir.recorded_at, ir.id)$a$,
  format($a$'recorded_at', ir.recorded_at,
                          'counts', coalesce(ir.id = independent_review_ok(%s), false)) order by ir.recorded_at, ir.id)   -- 0270 (DEC-416)$a$, t.args))
  from (values
    ('revision_view(uuid, uuid, text)', $a$'revision', p_revision, (select content_sha256 from package_revisions where id = p_revision)$a$),
    ('delivery_view(uuid, uuid, text)', $a$'delivery', s.id, s.content_sha256$a$),
    ('trace_revision(uuid, uuid)', $a$'revision', p_revision, v_sha$a$),
    ('trace_submission(uuid, text, jsonb, jsonb)', $a$'delivery', s.id, s.content_sha256$a$)) t(fn, args);
select counts_patch('revision_view(uuid, uuid, text)', $a$    'team_case', team_case(v_package)->>'case',$a$, $a$    'team_case', team_case(v_package)->>'case',
    'full_separation_required', team_case(v_package)->'full_separation_required',   -- 0270: the page says why no independent review counts$a$);
select counts_patch('delivery_view(uuid, uuid, text)', $a$    'team_case', team_case(v.package_id)->>'case',$a$, $a$    'full_separation_required', team_case(v.package_id)->'full_separation_required',   -- 0270: the page says why no independent review counts
    'team_case', team_case(v.package_id)->>'case',$a$);

drop function counts_patch(text, text, text);
