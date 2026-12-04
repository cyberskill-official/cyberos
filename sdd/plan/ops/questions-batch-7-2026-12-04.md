# Questions batch 7: T-GOD02-06 (the GOD record shown, read and checked), 2026-12-04

Analyst session of 2026-12-04, branch `analyst/settle-god02-questions-2026-12-04`, from analyst-handoff-5 (implementer commit 0498c4d42, branch impl/sdd-god-02-06, migration `0150_god_record_read.sql`, not yet merged). Part A settles what the approved text already allows, as clarifications. Part B asks Stephen about what changes the approved text (REQ-GOD-07, R-56, the retention in the plan's database backup row and ADR-004, T-GOD02-06). Nothing in part B changes until a revision states it and passes Gate 1. Answer "as recommended" or name the exceptions (DEC-333).

## Part A. Clarifications within the approved text (no Gate 1)

A1 (handoff item 2, project of an entry). Confirmed. REQ-GOD-08 lets a project's members read "the entries whose subject is in that project". Storing the project on the act when it is proposed (`god_acts.subject_project`) keeps that answer after a GOD delete of the subject, which reading the subject at view time could not. A subject with no uuid `project_id` that is not itself a project belongs to no project and shows only on `/god`. A correction follows the entry it cites, and a carried override uses its row's `project_id`.

A2 (item 3, who sees what). Confirmed. A non-holder's whole-record read answers 403 with its sentence, since the `/god` screen's existence is no secret; a non-member's project-entries read answers 404, as every project read does (REQ-GOD-08 names no other answer).

A3 (item 4, badges). Confirmed as the places REQ-GOD-08 and the badge row of spec section 2 name: the project's Records tab list, and a delivery version and its acceptance, matched by `subject_id` against the version id or the acceptance decision id. A badge elsewhere would need a revision.

A4 (items 5 and 11, the manifest's GOD block). Confirmed: a `BEFORE INSERT` trigger on `exports` adds the block, `manifest_sha256` is recomputed, and `record_handoff` is redefined in 0150 to take the stored digest, so AC-53's handoff digest stays right. The `request_log` replay digest stays the digest of the manifest before the block; this holds on one condition, which T-GOD02-06's review checks: a replay compares it only with a replay's own digest, and nothing reads it as the stored manifest's digest. The completion row states that 0150 redefines `record_handoff`.

A5 (item 6, the GOD record export). Confirmed. T-GOD02-06 asks for an export of the record for S and holders; a GET of the raw rows plus a manifest, stored nowhere and not written to `request_log`, is a read and meets it. Its manifest still states the chain result (REQ-GOD-07).

A6 (item 7, restore integrity). Confirmed as the approved text's rules made exact: the restore entry cites `<identity>/<export id>` with `subject_sha256` equal to the manifest's SHA-256; `record_god_restore` requires the current head to equal the manifest's head (`seq` = head + 1); the anchor confirms an entry only when that manifest is in the store with that digest and head. Part B question G1 may add a receipt to these.

A7 (item 8, the god-check job). Confirmed: 19:30 UTC, an info heartbeat on each clean run, 500 on a break, a notifier failure reported without hiding the check's result, and the diagnostics reading the Blob store only when `BLOB_READ_WRITE_TOKEN` is set (without it they say the outside comparison was not made, never that the chain is clean against an anchor).

A8 (item 9, `god_dependents` reading `module_switches`). Allowed. DEC-248 clause 2 and ADR-014 point 2 make `module_state` the one function that derives a module's state; `god_dependents` lists rows whose `set_by` names a user and decides nothing about any module's state. The guard's named exception is the right form. Since `module_switches` is append-only, a GOD delete of such a user still keeps those rows (REQ-GOD-05's "what stays"), which the statement must name.

The completion row's deviation (row GOD-03's usable `run_job` act through T-GOD02-04's shared gate, only the refusal tested until it lands) needs no ruling; it closes when T-GOD02-04 merges.

## Part B. Questions for Stephen

### G1. How a legitimate restore is confirmed outside the database (handoff items 1, 10, 17)

Approved text (REQ-GOD-07): a `restore` entry is the anchor while it is later in time than the newest backup and the manifest it cites exists outside the database with the same head. Review found two faults. Time is set by whoever writes the database, so a forged restore entry citing a real older backup can move the anchor back and hide later entries. A legitimate restore, a forged one, and a record rewritten and put back all leave the same evidence in the database and the store, so the check cannot tell them apart from those two places alone.

- A (recommended): a restore receipt outside the database. `restore-export.mjs` writes the restore entry's `seq` and digest to the Blob store at restore time, with the operator's token. A restore explains only backups made before its receipt; a restore entry without a receipt is `restore_unconfirmed` (critical). The 30-minute export honours a receipted restore, so a legitimate in-place restore raises no critical alert. A forged restore now needs both database and Blob store write access.
- B: an acknowledgement the operator gives in the app. Weaker: the acknowledgement is stored in the database, which the database owner can write.
- C: keep the approved rule (a break until the next backup). The review showed this lets the anchor move back on the database's word alone, so it is not offered as safe.

### G2. Hold every kept backup against the record (handoff items 13, 14, 15, 16)

Approved text compares the record with the newest backup only, and with the restore anchor chosen by time. Review found the database owner can delete or rewrite entries a backup already holds and let the next backup make the check clean again, or shape the one export snapshot so the newest backup moves the anchor back. The build now does the following; the question is whether the spec says it.

- A (recommended): restate REQ-GOD-07, AC-GOD-03 and R-56 as built. The anchor is chosen by entry number, never by time. Every kept backup is held against the record and each later backup's own verified copy must hold every earlier backup's head (else `backup_not_contained` or `backup_regressed`, naming the first differing entry read from the backup's own records file), unless a confirmed restore explains it. The 30-minute export checks its own snapshot against the previous head and against the record, and verifies its snapshot's digests. Retention (the plan's database backup row and ADR-004) keeps every manifest a restore cites, and every backup the newest copy does not hold until an operator resolves the break, warning when more than 4 backups are kept only for this. R-56 says what stays open: entries the owner keeps out of every backup from the first one, and entries added after the newest backup, can still be removed undetected.
- B: keep "the newest backup" and accept the attack in R-56. Simpler, but a database owner could hide a deletion inside 30 minutes.

Within G2, should the nightly check also remember the head it last saw? Recommended: no. A head the job remembered would live in the database or the store; the 30-minute backups already write the head outside the database every 30 minutes, so a nightly memory adds no evidence they lack.

### G3. Trusting the checking functions (handoff item 12)

The job and the diagnostics call `verify_god_chain` and `god_record_check`, which a database owner can replace, just as they can disable the triggers (ADR-016 point 5 and R-56 accept owner power).

- A (recommended): the job and the diagnostics verify the chain in application code from the raw rows, recomputing each digest from the same canonical form, and compare with the head read from the Blob store; the SQL functions stay for the exports. A replaced function then cannot make the check say clean.
- B: compare the functions' definitions with the release's digest. Cheaper, but checks the code that checks, not the record.
- C: accept it under owner power, stated in R-56.

## What the revision then carries

If answered as recommended: revision v0.26.4, scope SDD-GOD-02 (T-GOD02-06), restating REQ-GOD-07, AC-GOD-03, R-56, ADR-016 point 5, the retention in the plan's database backup row and ADR-004, and T-GOD02-06 (the receipt in `restore-export.mjs`, the application-code chain check, the file list). Part A needs no revision. Reviewed until nothing of medium or higher is open, then Gate 1.
