Agent review - not a human review, not an approval

Round 2 (confirmation) of revision v0.26 at cd9d74f6f, by the same separate agent as round 1 (sdd-reviewer), on the diff ae8c57482..cd9d74f6f. Stored by the main session; the per-finding confirmation is summarized, the new findings are kept as reported.

All 31 round-1 findings (H1-H5, M1-M16, L1-L10) are fixed; L7 uses the table's existing marks on purpose. No limit on GOD that Stephen declined has come back. The users.kind service rows, the direction token and the applying state are sound apart from N9, N5, and N6 and N7.

## New findings - Medium

N1. Core writers publish SDD events while SDD is off. ADR-015 point 4 still says a module that is off writes no declared record, "so its triggers publish nothing". Since H3's fix, `end_admission` ends `memberships` while SDD is off, and the `AFTER INSERT OR UPDATE` trigger then publishes an SDD membership event. That goes against REQ-MOD-04, AC-MOD-03 ("it publishes no event") and D-048. Fix: the publishing trigger skips when `module_state` is off (stated as such in ADR-015 point 4 and row MOD-03), or the core publishes its own declared kind for these writes.

N2. A legitimate restore makes the anchor check fail. `god-check` reads the anchor from the newest backup manifest (ADR-016 point 5). After a restore from an older backup, the restored record ends before that anchor, so every later check reports a break, and the restore path (`app/installer/restore-export.mjs`, replica mode) writes nothing to reset it. Fix: the restore records which backup it used, appends a GOD record entry (kind `restore`) citing that backup's anchor, and checks after it use the new anchor. Add a restore case to row GOD-03.

N3. `god_act_results` is a new store of record content that only ADR-016 point 4 mentions. Plan §24, tasks §34 and the migrations 0146 to 0150 do not name it, and no job deletes rows after the hour. It holds content read past membership, which proposal 3 tries to avoid. Fix: name the table, its migration, its cleanup, and a test in row GOD-02. Or return the result only in the response and keep nothing.

N4. Rotating a credential writes a revocation entry while the holding continues. The record would then say "revoked" while `is_current_god` is true. Fix: rotation is a separate entry kind (`credential`), or rotation re-records the grant in the same transaction. Say which in REQ-GOD-06.

## New findings - Low

N5. The spec binds the direction token to "that session" (spec.md:721), but ADR-016 point 3 binds it to a person, an identity and an expiry only. Align the two texts.

N6. Supabase grants `service_role` direct writes on tables. `god_acts.state` and `applying_txid` could be written outside `approve_god_act`. Fix: a trigger on `god_acts` that allows only the declared state changes, made by the act functions.

N7. REQ-GOD-11 (spec.md:723) still says "whether an applied act sets a rule aside", but ADR-016 point 4 answers yes only while the act is `applying`. Say "applying".

N8. Manifest §7 step 4 sets `god_risks_from_dec` to a decision row that does not exist yet. State that `status.py` accepts a row number beyond the log's last row and add that case to row 87, or set the key in the adoption's own change.

N9. The route wrapper may check admission before any database function runs; a refusal there is not a declared code, so no GOD act could set it aside. State in T-GOD02-02 that `_lib.ts` passes an identity's actor to the database function, whose own checks raise declared codes.
