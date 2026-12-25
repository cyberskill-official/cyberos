-- T-KEYS01-05 (revision v0.45, item F; REQ-KEY-06, REQ-GOD-04, ADR-010 point 4; open item god-key-invalid-send): the statement of the
-- risks of a GOD act that sets aside sdd:ai_paused, sdd:profile_unavailable or sdd:key_invalid says that the send still refuses the
-- request. The check before the send (cloud_job_refusal) reads these three rules again, after the act. The note of each code is the
-- note in god.ts (GOD_SEND_READS_AGAIN, GOD_UNDO_SEND_REFUSES); tests/god_acts.test.ts holds the two equal.
-- No rule changes. An act that names one of the codes and waits for its approval when this migration runs is stale, because its
-- statement is another text now: its holder proposes it again.
-- The change replaces the three rows in the live definition, and it stops when one of them is not there exactly one time.
do $m$
declare v_def text := pg_get_functiondef('god_rule_texts()'::regprocedure); v_old text; r record;
begin
  for r in select t.code, t.sentence, t.undo from unnest(array['sdd:ai_paused', 'sdd:profile_unavailable', 'sdd:key_invalid']) c left join god_rule_texts() t on t.code = c loop
    v_old := format('(%L, %L, %L)', r.code, r.sentence, r.undo);
    if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) is distinct from 1 then
      raise exception 'god_send_refuses_again: a row of god_rule_texts is not found exactly one time: %', v_old;
    end if;
    v_def := replace(v_def, v_old, format('(%L, %L, %L)', r.code, r.sentence, r.undo
      || ' The act lets the request be created. The check before the send reads this rule again, and it refuses the request while the rule applies.'));
  end loop;
  execute v_def;
end $m$;
