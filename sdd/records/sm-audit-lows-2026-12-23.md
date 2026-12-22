---
id: SM-AUDIT-LOWS-2026-12-23
kind: resolution-list
title: The 42 low defects of REC-AUDIT-005 section 2 - what is fixed, what stays as it is and what is open
date: 2026-12-23
status: living list of the item sm-audit-lows
derives_from: sdd/records/audit-2026-11-10-state-machines.md section 2 (REC-AUDIT-005); PRG-2832 (TOOL-14)
---

# The 42 low defects of REC-AUDIT-005 section 2

The list has each defect that section 2 of the audit rates L or L?. The base of the check is cef50d3e5. PRG-2832 put these defects into the item `sm-audit-lows`. The low notes of section 5 are not in this list.

## 1. Fixed in batch N2 (9)

All are in commit de7785b30.

| Defect | Now |
|---|---|
| connector-1#4 | a claim answer with no lease or no expiry gets default times |
| connector-1#10 | a missing runtime token ends the job as `runtime_error` and names the command to run |
| db-discovery-ai-2#8 | a failed AI request shows its detail |
| db-discovery-ai-3#6 | a credential store that does not answer is refused and is not read as empty |
| db-discovery-ai-4#2 | a second call with a request id that still runs answers 503 `core:request_in_progress` |
| db-storage-ops-1#1 | a storage failure answers 503 `core:storage_unavailable` |
| domain-1#1 | the same refusal for the bind and the download address; the server log has the cause since b0a7eae66 |
| domain-1#2 | a value that the database cannot read answers 422 `core:input_shape`; only the five codes of a request value since d23ace960 |
| ui-server-1#6 | the submit form of another package does not find the delivery |

## 2. Already fixed at the base (10)

| Defect | Evidence in the code |
|---|---|
| db-gates-1#10 | screen part; the audit leaves the server part as it is: `GATE1_OVERRIDE_RULES` and `GATE2_OVERRIDE_RULES` give the rules of each subject (app/src/domain/god.ts:16) |
| db-delivery-1#8 | the hint names the changed units and the rationale before the review (`toState` in ReviewActions.tsx) |
| db-delivery-2#9 | `useAction` keeps `busy` until the refreshed page is on the screen (app/src/ui/announce.tsx:201) |
| db-discovery-ai-1#11 | the draft page loads the open save conflict (`openConflict`, app/src/domain/drafts.ts:42), and "Continue from current" says that the conflict stays in the queue until the person saves (DraftEditor.tsx:96) |
| db-discovery-ai-2#7 | a 403 on a call about one job ends that job only, and the loop goes on (`endsJob`, app/connector/worker.ts:118); the audit proposed ERR_STALE instead |
| db-discovery-ai-3#3 | the state comes from the job (`openJob` in the discovery page and `job` in ContextAndRequest.tsx) |
| installer-scripts-1#10 | the procedure says "If verify or the deploy failed", and a verify failure prints the resume line (app/installer/upgrade.mjs:41 and :174) |
| tools-ci-1#4 | one token grammar with a guard before the token (`OPEN_ITEM_TOKEN`, sdd/tools/records_grammar.py:24) |
| tools-ci-2#0 | `--skip-app` counts as a skipped step (sdd/tools/precheck.sh:153) |
| ui-client-1#0 | each result is due, so a second result takes the focus also (`say`, app/src/ui/announce.tsx:100) |

## 3. Left as they are (21)

The audit decided "leave" for each of these. No code changed.

| Defect | Reason of the audit |
|---|---|
| connector-1#3 | a job that fails as `runtime_unavailable` is how REQ-AI-10 marks local assistance unavailable |
| db-delivery-1#1 | tracked as DEC-144 / F-051 |
| db-delivery-1#3 | no change (the audit gives no more reason) |
| db-delivery-1#5 | no change (the audit gives no more reason) |
| db-delivery-1#11 | intended, DEC-208 |
| db-discovery-ai-3#5 | no change (the audit gives no more reason) |
| db-discovery-ai-4#1 | no change until a migration replaces `request_log_project`; that migration then adds the missing id keys |
| db-gates-1#7 | intended, DEC-208: the loader keeps the original actors and times |
| db-storage-ops-1#0 | the specification permits an upload that is not bound, and the quota counts only open uploads of the last hour |
| db-storage-ops-1#5 | a tombstone is the only delete in the pilot; a delete by a member is new behaviour and needs Gate 1 |
| domain-1#4 | a new field changes the response envelope that the architecture fixes; that needs Gate 1 |
| installer-scripts-1#1 | the operator guide states this limit |
| installer-scripts-1#2 | the last line and the report already separate the cases |
| installer-scripts-1#8 | a migration file does not change after it is released (repository rule) |
| tools-ci-1#5 | tracked as DEC-155 |
| tools-ci-1#6 | tracked as DEC-155 |
| tools-ci-1#10 | no change (the audit gives no more reason) |
| tools-ci-2#3 | a documented maintainer procedure, PRG-715 |
| tools-ci-2#5 | the approved contracts pin the harness files by SHA-256; a change needs a contract revision and Gate 1 |
| x-agent-experience-1#0 | tracked as DEC-167 |
| x-agent-experience-1#2 | tracked as DEC-182 |

## 4. Open, for batch D1 (2)

The audit decided "fix-defect" for both. Each needs a migration. `sm-audit-lows` does not close before both are done.

| Defect | Now |
|---|---|
| db-gates-2#2 | `revision_view` gives no email for a reviewer or an actor. When the person leaves the project, the revision page shows the id |
| db-discovery-ai-2#5 | `inference_job_view` gives no reason for a maintenance window. The screen then says that no workstation is connected |

Batch D1 also has the parts of `sm-audit-lows` that are not in section 2 of the audit: the lows-triage row of `sm-audit-lows` (sdd/plan/ops/lows-triage-2026-12-17.md) names them.
