---
id: REV-SDD-047
title: Revision v0.47 - change manifest (corrections that the builds and their reviews found, release notes by ids only, C-37 with the four standards)
date: 2026-12-26
status: draft, candidate 1, not reviewed. Not asked: the Gate 1 question is not sent to Stephen. The DEC and PRG numbers of this branch are provisional until it merges (DEC-178).
derives_from: V-4 of the review of e95dfa516 (god-membership-send-statement); agt01-acceptance-stale-text (S/wt-agt5, df522c6de); O-2 of the review of S/wt-s246 at bd75992e4; the review of S/wt-v45b at e95dfa516 (the approved list); Stephen's answers DEC-598 (C-37 now, c37-four-standards-text) and DEC-603 (release notes by ids only)
owner: Stephen Cheng (Gate 1, and adoption C-31 of constitution v0.20); Claude (analyst, draft)
branch: analyst/v0.47-2026-12-26
---

# Revision v0.47 - corrections that the builds and their reviews found, release notes by ids only, C-37 with the four standards

## 0. Id, versions and what governs until Gate 1

Id REV-SDD-047. Proposed versions: spec v0.55, plan v0.57, tasks v0.61, constitution v0.20. The branch starts from main 46a9eb131, so spec v0.54, plan v0.56, tasks v0.60 and constitution v0.19 govern until this Gate 1. Constitution v0.20 is adopted with this Gate 1 (C-31). This revision adds no scope: each item corrects a text that a build or its review showed to be wrong or incomplete, or records in approved text an answer that Stephen gave.

Proposed scope for the Gate 1 verdict, only the parts that section 2 names: SDD-KEYS-01 (item A, T-KEYS01-05), SDD-AGT-01 (items B and D; T-AGT01-02, T-AGT01-05), SDD-STATE-02 and SDD-TEAM-01 (item C, T-STATE02-04), SDD-QUAL-01 (item F, T-QUAL01-05), the constitution (item E), and the new task T-V047-01.

Each "Old" text is quoted from the texts at 46a9eb131, and occurs once there.

## 1. The items

| Item | What | Which side is wrong | Stephen's question | Task |
|---|---|---|---|---|
| A | A GOD act that sets aside the membership rule for an AI request: the statement does not say that the send still refuses | The text is incomplete; the build follows it | No | T-V047-01 |
| B | An acceptance request for an old version is stale too, and a stale request names its reason | The text; the build is right | No | None (built: df522c6de) |
| C | The proof control only for an evidence reviewer whose own proof can count | The text; the build follows it | Yes (section 5) | T-V047-01 |
| D | An approved-list entry that names no file | The text is incomplete | No | T-V047-01 |
| E | C-37 states the four standards and the lows rule | The constitution says less than the rules in force | Adoption of constitution v0.20 | None |
| F | Release notes by ids only | The text follows the old choice | No (DEC-603) | T-V047-01 |
| V | Versions and headers | - | No | None |

## 2. The change

### A. A GOD act that sets aside the membership rule for an AI request (V-4 of the review of e95dfa516; god-membership-send-statement, PRG-4958 on S/wt-v45b)

What the text says now: REQ-KEY-06 says that a GOD act that sets aside `sdd:key_invalid`, `sdd:ai_paused` or `sdd:profile_unavailable` does not make the send pass, because the check before the send reads them again, and that the statement says so. The row of T-KEYS01-05 (revision v0.45) marks each code that the check before the send reads again, less the codes that no GOD act sets aside. What the build does (S/wt-v45b, e95dfa516 and later): an act that sets aside `C-06-membership` for `create_inference_request` answers `queued`; then `cloud_job_refusal` reads the membership again and refuses with `sdd:requester_not_member`, which is on the never list of god.ts. The rule `C-06-membership` is not a code of `cloud_job_refusal`, so the mark rule of the task row does not reach it, and the statement does not say that the send refuses. Which side is wrong: the text is incomplete, and the build follows it. The smallest correction: one sentence in REQ-KEY-06 and one clause in the task row; the build adds the mark (T-V047-01). No question: the outcome is already the product's rule; only the warning is missing.

Text:
- sdd/specs/sdd-first-gui/spec.md. Old: "The statement of the risks of such an act says so for each of the three codes before its approval (REQ-GOD-04)." New: "The statement of the risks of such an act says so for each of the three codes before its approval (REQ-GOD-04). (P, revision v0.47) The same holds for a GOD act that sets aside `C-06-membership` for an AI request (`create_inference_request`): the request is queued, and the check before the send reads the membership again and refuses the request with `sdd:requester_not_member`, which no GOD act sets aside. The statement of the risks of such an act says so too."
- sdd/tasks/tasks.md. Old: "less the codes that no GOD act sets aside | T-KEYS01-02, T-KEYS01-03, T-KEYS01-04 |" New: "less the codes that no GOD act sets aside; (tasks v0.61, revision v0.47) the statement of an act that sets aside `C-06-membership` for `create_inference_request` also says that the send still refuses the request (`sdd:requester_not_member`), and a test holds it | T-KEYS01-02, T-KEYS01-03, T-KEYS01-04 |"

### B. An acceptance request for an old version, and the reason of a stale request (agt01-acceptance-stale-text, PRG-5016 on S/wt-agt5)

What the text says now: REQ-INB-03 and ADR-019 point 2 (revision v0.46 item F) make a request stale for `sdd:version_superseded` "for `gate2`" only. The row of T-AGT01-05 names `gate2` only and does not name a reason field. What the build does (S/wt-agt5, df522c6de, migration 0256): `gate2_accept` refuses an old version of a delivery for a request of kind `gate2` and of kind `acceptance`, so `gate_superseded_codes` gives `sdd:version_superseded` to both kinds; `request_json` gives `stale_code` (`sdd:revision_superseded`, `sdd:version_superseded`, or `agent:request_stale` for each other reason), and the inbox shows it. Which side is wrong: the text. Item F said "one rule: a gate request is stale when its subject is no longer the newest", and the words "for `gate2`" are narrower than that rule; an acceptance request for an old version can never be granted either. The reason field follows DEC-248 (a refusal and a state say why). The smallest correction: "for `gate2` and `acceptance`", one sentence on `stale_code` in REQ-INB-03 and ADR-019 point 2, and the task row with its files. No build. No question.

Text:
- sdd/specs/sdd-first-gui/spec.md. Old: "or, for `gate2`, a later version of the delivery exists (`sdd:version_superseded`; revision v0.46). One function gives this class of codes to the request and to the gate." New: "or, for `gate2` and `acceptance`, a later version of the delivery exists (`sdd:version_superseded`; revision v0.46; revision v0.47 names `acceptance`, because `gate2_accept` refuses an old version for both kinds). One function gives this class of codes to the request and to the gate. (P, revision v0.47) A stale request names its reason (`stale_code`): one of these two codes, or `agent:request_stale` for each other reason (its subject changed, or its raiser can no longer raise it). The inbox shows the reason."
- sdd/plan/adr/ADR-019-agent-account-inbox-runner.md. Old: "(`sdd:revision_superseded`, and for `gate2` `sdd:version_superseded`, revision v0.46);" New: "(`sdd:revision_superseded`, and for `gate2` and `acceptance` `sdd:version_superseded`, revision v0.46; `acceptance` named by revision v0.47); `request_json` gives `stale_code`, the reason of a stale request: one of these two codes, or `agent:request_stale` for each other reason (revision v0.47);"
- sdd/tasks/tasks.md. Old: "a `gate2` request reads stale when a later version of its delivery exists, and becomes granted when its act is recorded; a test of each | T-AGT01-01 | plan §6 row INB-01 | QA → A | app/supabase/migrations/*_request_newest_subject.sql, app/tests/api/approval_requests.test.ts |" New: "a `gate2` or `acceptance` request reads stale when a later version of its delivery exists, and becomes granted when its act is recorded; (tasks v0.61, revision v0.47) `request_json` gives `stale_code` and the inbox shows it; a test of each | T-AGT01-01 | plan §6 row INB-01 | QA → A | app/supabase/migrations/*_request_newest_subject.sql, app/src/domain/agents.ts, app/src/app/inbox/**, app/src/app/api/v1/requests/_inbox.ts, app/tests/api/act_request_state.test.ts, app/tests/ui/inbox.test.ts, docs/guide/approver.md, docs/guide/org-admin.md |"

### C. The proof control only where the reviewer's own proof can count (O-2 of the review of S/wt-s246 at bd75992e4)

What the text says now: AC-61, AC-TEAM-03 and REQ-TEAM-04 say that in full separation, when the recorded proof does not count, the current evidence reviewer who did not create the run is offered the proof control and the home item. Plan row 61 tests the case of an evidence reviewer who submitted the version and recorded a proof. What the build does (T-STATE02-04, migration 0254 on S/wt-s246): `proof_offered` follows the text, so an evidence reviewer who submitted the version (or is declared on it, or is now the approver) and has recorded no proof yet is offered a control whose proof Gate 2 does not count. Which side is wrong: the text. The control does nothing that counts, and Gate 2 then refuses for a reason that the person could not see. The smallest correction: the three spec places offer the control only to an evidence reviewer whose own proof can count for that version, and plan row 61 tests it; the delivery page says that another evidence reviewer must record the proof. This changes what a person sees, so section 5 has a question. AC-TEAM-03 belongs to SDD-TEAM-01, whose Gate 2 is recorded: the change narrows an offer and changes no gate outcome.

Text:
- sdd/specs/sdd-first-gui/spec.md. Old: "the control and the queue item are offered to the project's current evidence reviewer who did not create the run, a newly designated one included," New: "the control and the queue item are offered to the project's current evidence reviewer who did not create the run and whose own proof can count for that version (who did not submit it, is not declared on it and is not the approver; revision v0.47), a newly designated one included,"
- sdd/specs/sdd-first-gui/spec.md. Old: "the current evidence reviewer who did not create the run, a newly designated one included, is offered the control and the home item," New: "the current evidence reviewer who did not create the run and whose own proof can count for that version (revision v0.47), a newly designated one included, is offered the control and the home item,"
- sdd/specs/sdd-first-gui/spec.md. Old: "the current evidence reviewer who did not create the run, a newly designated one included, is offered the proof control and the queue item," New: "the current evidence reviewer who did not create the run and whose own proof can count for that version (revision v0.47), a newly designated one included, is offered the proof control and the queue item,"
- sdd/plan/plan.md. Old: "the files of this row are edited only as row TEAM-03 allows (T-TEAM01-12) |" New: "the files of this row are edited only as row TEAM-03 allows (T-TEAM01-12); (plan v0.57, revision v0.47) an evidence reviewer who submitted the version, is declared on it or is the approver is offered no control and no home item for it, also before recording a proof, and the delivery page says that another evidence reviewer must record it |"

### D. An approved-list entry that names no file (review of S/wt-v45b, e95dfa516)

What the text says now: ADR-019 point 2 and the row of T-AGT01-02 (revision v0.45 item C) say that the kit refuses an `[approved] paths` list in which no entry has the file name `constitution.md`. What the build does (`check_values` of sdd_config.py): it reads the names only, so an entry `docs/constitution.md` that names no file satisfies the check, while the real constitution at another path is not in the list and so is not approved text. The database rule (`raise_request`, 0254) reads the file name of each request's path, so a change to the real file still goes to S; the gap is in the list of approved texts. Which side is wrong: the text is incomplete. A check that refuses more than the text says would be a deviation, so the text needs one clause. The check cannot be in `check_values`, which reads the bytes of sdd.toml only (review_evidence.py calls it so); it goes in the kit's check of the repository. The smallest correction: one clause in ADR-019 point 2 and in the task row; the build is part of T-V047-01. No question.

Text:
- sdd/plan/adr/ADR-019-agent-account-inbox-runner.md. Old: "and the kit refuses a list in which no entry has that file name." New: "and the kit refuses a list in which no entry has that file name, or in which each entry with that file name names no file of the repository (revision v0.47)."
- sdd/tasks/tasks.md. Old: "refuses an `[approved] paths` list in which no entry has the file name `constitution.md`, in any case, and docs/guide/kit.md says so;" New: "refuses an `[approved] paths` list in which no entry has the file name `constitution.md`, in any case, and docs/guide/kit.md says so; (tasks v0.61, revision v0.47) the kit's check of the repository also refuses a list in which each entry with that file name names no file;"

### E. C-37 states the four standards and the lows rule (c37-four-standards-text; DEC-598)

What the text says now: C-37 says that a pull request merges with no finding of medium or higher open and that lower findings are tracked as open items and fixed in a later pull request. The four standards of every code pull request (DEC-409) and the rule that no low is open at a Gate 2 candidate (DEC-408) are working rules in AGENTS.md, docs/guide/agent.md and the agent definitions. Stephen agreed that C-37 states them, as a change of content apart from the STE rewrite (DEC-411 Q3 A), and on 2026-12-26 he kept the choice to do this now (DEC-598). What the build does: the reviews already check the four standards. Which side is wrong: the constitution is incomplete; it says less than the rules in force. The smallest correction: one paragraph in C-37, and constitution v0.20, adopted with this Gate 1 (C-31). No other clause changes.

Text:
- docs/constitution.md. Old: "lower findings are tracked as open items and fixed in a later pull request (DEC-122)." New: "lower findings are tracked as open items and fixed in a later pull request (DEC-122). Under v0.20 (DEC-408, DEC-409, DEC-411, DEC-598): no Gate 2 candidate goes out while a low finding is open in the repository; a later batch fixes every low that is open when it starts. Four standards apply to every pull request that changes code (`app/`, `sdd/tools/`, `.github/` or another implementation path), and its independent agent review checks each of them on the diff: (1) the state rule (DEC-248), and the change makes the experience of users, developers and agents better or keeps it, never worse; (2) review, fix and repeat: no finding of medium or higher open at the merge, and no low open at a Gate 2 candidate; (3) parallel and batched work: one package, one branch, one pull request, one commit for each task; (4) ASD-STE100 for new and changed text, a miss being a low finding."
- docs/constitution.md. Old: "status: draft for Stephen's adoption (C-31) with revision v0.46 (REV-SDD-046) and its Gate 1; v0.19 changes only C-06 and C-07:" New: "status: draft for Stephen's adoption (C-31) with revision v0.47 (REV-SDD-047) and its Gate 1; v0.20 changes only C-37: it states the four standards of every code pull request and the rule that no low finding is open at a Gate 2 candidate (DEC-408, DEC-409, DEC-411 Q3 A, DEC-598); v0.19 governs until v0.20 is adopted; whether it is adopted is derived from sdd/records/decisions.md, never from this header. v0.19 (revision v0.46, REV-SDD-046, adopted DEC-595) changes only C-06 and C-07:"

### F. Release notes by ids only (DEC-603; release-notes-names)

What the text says now: the row of T-QUAL01-05 says that the release note lists each task with its title in tasks.md, and the open items closed. What the tool does (`sdd/tools/release_notes.py`): it gives the task title and the slug of each closed item; a title or a slug can name a person (PRG-1801). Stephen chose ids only (DEC-603). Which side is wrong: the text follows the old choice. The smallest correction: the task row names a task by its id and its PRG row, and a closed item by the row that closes it; the build is part of T-V047-01.

Text:
- sdd/tasks/tasks.md. Old: "the tasks bound to commits in the range (task id, its title in this file, the PRG row), the decisions recorded, the migrations added and the open items closed" New: "the tasks bound to commits in the range (task id and the PRG row; tasks v0.61, revision v0.47, DEC-603: never its title), the decisions recorded, the migrations added and the open items closed (by the PRG or DEC row that closes each one, never its name, because a name can name a person; DEC-603)"

### A, C, D and F. The build of the corrections

One task builds the four corrections that need code, on the branches that hold the code where they exist, and the tool fix of section 6 that needs no text.

Text:
- sdd/tasks/tasks.md. Old: "| T-AGT01-05 | A gate request whose subject is no longer the newest (revision v0.46 item F): one function gives the codes of this class (`sdd:revision_superseded`, `sdd:version_superseded`) to `request_state` and to the gate's guard; a `gate2` or `acceptance` request reads stale when a later version of its delivery exists, and becomes granted when its act is recorded; (tasks v0.61, revision v0.47) `request_json` gives `stale_code` and the inbox shows it; a test of each | T-AGT01-01 | plan §6 row INB-01 | QA → A | app/supabase/migrations/*_request_newest_subject.sql, app/src/domain/agents.ts, app/src/app/inbox/**, app/src/app/api/v1/requests/_inbox.ts, app/tests/api/act_request_state.test.ts, app/tests/ui/inbox.test.ts, docs/guide/approver.md, docs/guide/org-admin.md |
" New: "| T-AGT01-05 | A gate request whose subject is no longer the newest (revision v0.46 item F): one function gives the codes of this class (`sdd:revision_superseded`, `sdd:version_superseded`) to `request_state` and to the gate's guard; a `gate2` or `acceptance` request reads stale when a later version of its delivery exists, and becomes granted when its act is recorded; (tasks v0.61, revision v0.47) `request_json` gives `stale_code` and the inbox shows it; a test of each | T-AGT01-01 | plan §6 row INB-01 | QA → A | app/supabase/migrations/*_request_newest_subject.sql, app/src/domain/agents.ts, app/src/app/inbox/**, app/src/app/api/v1/requests/_inbox.ts, app/tests/api/act_request_state.test.ts, app/tests/ui/inbox.test.ts, docs/guide/approver.md, docs/guide/org-admin.md |
| T-V047-01 | The corrections of revision v0.47 that need a build: the statement mark of item A in `god.ts` and its test (on the branch of T-KEYS01-05 before it merges); `proof_offered` of item C and its tests (on the branch of T-STATE02-04 before it merges); the check of item D in the kit and its test; `release_notes.py` of item F and its tests; and, with no new text, the file name of the constitution compared with Unicode case folding in the database rule and in the kit, so that `conſtitution.md` (U+017F) is the constitution as it is on a disk that folds case | T-KEYS01-05, T-STATE02-04, T-AGT01-02, T-QUAL01-05 | plan §6 rows KEY-02, 61, INB-01 | QA → A | app/src/domain/god.ts, app/supabase/migrations/*_v047_corrections.sql, app/tests/**, sdd/tools/sdd_config.py, sdd/tools/test_sdd_config.py, sdd/tools/release_notes.py, sdd/tools/test_release_notes.py, docs/guide/kit.md |
"

## 3. Changes to the approved subject

| File | Items |
|---|---|
| sdd/specs/sdd-first-gui/spec.md | A, B, C, V |
| sdd/plan/plan.md | C, V |
| sdd/tasks/tasks.md | A, B, D, F, the new task T-V047-01, V |
| sdd/plan/adr/ADR-019-agent-account-inbox-runner.md | B, D, V |
| docs/constitution.md | E (C-37), V |

## 4. The state rule (DEC-248)

| Item | States touched | Clauses |
|---|---|---|
| A | None: the statement of an act gets one more mark | (1) the mark comes from the list of codes that the check before the send reads again |
| B | When a gate request is stale, and why | (1) one function gives the class of codes to the request and to the gate; (2) `stale_code` says why |
| C | Who is offered the proof control | (1) `proof_offered` and the Gate 2 count read the same rule of who can prove |
| D | None: a check of the kit | none |
| E | None: the constitution | none |
| F | None: the text of a tool's output | none |

## 5. Questions for Stephen

Draft, not sent. One question for item C, and the adoption of constitution v0.20 with the Gate 1 of this revision.

Item C (draft): "Khi bằng chứng đã ghi không được tính (tách hẳn vai trò), ứng dụng mời người review bằng chứng ghi bằng chứng. Hiện ứng dụng mời cả người không ghi được bằng chứng có tính, ví dụ người đã nộp phiên bản đó. Người đó bấm, rồi Gate 2 vẫn từ chối mà họ không biết vì sao. Chúng tôi đề xuất chỉ mời người có bằng chứng được tính, và trang giao hàng nói cần một người review bằng chứng khác." Options: "Chỉ mời người tính được (Recommended)": Lợi: không ai làm việc vô ích, và lý do hiện rõ. Hại: một việc xây nhỏ, và sửa ba câu của văn bản đã duyệt. "Giữ như cũ": Lợi: không thêm việc. Hại: người không ghi được bằng chứng có tính vẫn thấy nút, và Gate 2 từ chối sau đó.

Constitution v0.20: the Gate 1 question names C-37's new paragraph in plain words: the four standards for every pull request that changes code, and no low finding open at a Gate 2 candidate. These rules are in force today as working rules (DEC-408, DEC-409); v0.20 writes them in the constitution, as Stephen chose (DEC-411 Q3 A, DEC-598).

## 6. Items reviewed and not included

- The long s (U+017F) in the name of the constitution file: the approved text says "in any case", and the database (`lower(... collate "C")`, 0254) and the kit (`str.lower()` in `sdd_config.names_constitution`) do not fold the long s, while full case folding makes it "s". The text is right; the fix is a tool fix only, in T-V047-01.
- An organization owner who is not admitted and has an old `god_holders` row: a fault of the build or of the data; the text is right. No text change. A read-only query on staging and on production decides whether such a row exists; the repair is part of T-GOD02-16.
- The readings of the build of T-CH01-07: each follows the text; no change.
- The direction token of T-GOD02-16: the text already says that "Not directable" is derived; no change.
- The other analyst rows of the builds: revisions v0.43 to v0.46 cover them.

## 7. Path to governing and the build work (ordered, no dates; DEC-359)

1. An independent review of this candidate to 0 high, 0 medium and 0 low.
2. The Gate 1 question to Stephen, naming the package commit, with the adoption of constitution v0.20.
3. Build after Gate 1: T-V047-01 (items A, C, D, F and the long s). The mark of item A goes on the branch of T-KEYS01-05 and the control of item C on the branch of T-STATE02-04 if they have not merged; item B is built. Items E and V need no build.
4. After the adoption: the STE rewrite of the constitution (DEC-598, sdd/plan/ops/revision-ste-plan-2026-12-26.md) starts from v0.20.

## 8. Review history

- Candidate 1: items A to F and V.
