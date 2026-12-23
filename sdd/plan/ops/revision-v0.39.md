---
id: REV-SDD-039
title: Revision v0.39 - change manifest (a second press after a new read, two more checks with no lock, the owner texts of DEC-554)
date: 2026-12-23
status: candidate 1, not approved; the texts of section 2 govern only after a Gate 1 verdict that names the package commit. The PRG and DEC numbers of this branch are provisional.
derives_from: Stephen's answers DEC-556 and DEC-557 (sdd/records/evidence/stephen-questions-2026-12-23.md); DEC-554; the open items stateful-new-read-exception (PRG-4610), agent-no-token-wait (PRG-4588), owner-quang-texts (PRG-4553) and pr364-n8-text (PRG-4401); the manifest of revision v0.38 (E, F)
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/revision-v039-2026-12-23
---

# Revision v0.39 - a second press after a new read, two more checks with no lock, and the owner texts

## 0. Id, versions and what governs until Gate 1

Id REV-SDD-039. Proposed versions: spec v0.48, plan v0.52, tasks v0.53. ADR-015 point 2 and ADR-007 point 10 change. Proposed scope for the Gate 1 verdict: SDD-UI-01 and SDD-STATE-02 (item A), SDD-OWNER-01 (item B), SDD-MERGE-01 (item C), only the parts that section 2 names. SDD-MOD-01 is not in the scope, for the reason that revision v0.37 gives: ADR-015 point 2 is a text of SDD-MOD-01, and T-OWNER01-03 and T-OWNER01-04 build its changes.

Each "Old" text in section 2 is quoted from the approved texts at 67db62565 (the texts of DEC-553). The code named is the code at 67db62565: app/supabase/schema.snapshot.sql (cited as :line, current after all migrations at that head), migration 0231_owner_lock.sql (cited as 0231:line) and the screens under app/src.

Stephen answered the two questions of items A and B before this revision (DEC-556, DEC-557). Item C applies DEC-554. Item D needs no choice. Item E needs a choice of Stephen: section 5 holds its question, and the item is not in this package.

## 1. The items

| # | Item | Text change? | Build task |
|---|---|---|---|
| A | A stateful call pressed again after a lost answer and a new read of the page (DEC-556, option "fix the two buttons that record twice") | Yes: REQ-UI-03 (7) and AC-93 say nothing is recorded twice and name no exception | New T-STATE02-09 (a migration); T-STATE02-08 (AC cell only) |
| B | Two more checks with no lock before the owner lock (DEC-557, option "add both") | Yes: the closed list of T-OWNER01-03 does not name them | T-OWNER01-03 (text only: the first check is built); new T-OWNER01-04 (the second) |
| C | The organization owners named in plan §31 item 4 and ADR-007 point 10 (DEC-554) | Yes: the texts name the owners of PRG-3394 only | None |
| D | pr364 N8: a split of the refusal `owner_identity_refusal` | No: settled by revision v0.37 section 7 | None (section 7) |
| E | A full reload drops the request id of every form | Needs a choice: section 5 | None in this package |

## 2. The change

### A. A stateful call pressed again after a new read

Problem. A screen call that can come back to the same body after a change of state (a toggle, a removal, a PUT or a DELETE) is marked `stateful` (app/src/ui/announce.tsx:140-142). Its version holds the page's read id (announce.tsx:179-180), so after a new read of the page the same press is a new intent with a new request id. The server then runs the act again. REQ-UI-03 (7) and the AC cell of T-STATE02-08 say that nothing is recorded twice. The T-STATE02-08 build listed the 35 stateful calls (sdd/records/evidence/state02/t08-stateful-second-press.md, PRG-4610). For 27 of them the server answers `unchanged` or the same row. Eight do not:
- Two record twice. `set_adapter_config` always inserts the generation max+1 (:16914), and a new generation makes a late projection of the old generation fail as stale (`sdd:adapter_config_changed`, REQ-ADP-04). `select_context` always inserts a row of `context_selections` (:16783); the table has no unique index on the reference, and the AI request reads every row that is not removed, so the same material goes to AI two times.
- Three can record the opposite act: the pause and the resume of a package's external work (PackageActions.tsx, keys `authorization-pause` and `authorization-resume`; `set_authorization` always inserts) and the resolution or the reopening of a delivery finding (ReviewActions.tsx, key `finding-resolution`, whose label and body follow the current status).
- Three can refuse an act that the first press did: `end_admission` (`core:admission_not_current`), `revoke_attestation` (`sdd:record_missing`, because it reads only rows that are not revoked) and `resolve_review_finding` (`sdd:finding_state`, "already in that state ... Reload the finding").

Stephen chose to fix the two that record twice on the server and to accept the other six (DEC-556).

Text:
- spec REQ-UI-03 (7), after "and asks the person to reload the page, which shows the current state (revision v0.38)." New: "(Revision v0.39, DEC-556) A call that can come back to the same body after a change of state (a toggle, a removal, a PUT or a DELETE) also ends its intent at a new read of the page, so after a lost answer and a new read the same press is a new request. The server does not record an identical adapter save or an identical context selection two times: `set_adapter_config` answers with the newest version, and writes nothing, when that version has the same settings, and `select_context` answers with the selection that is not removed and has the same reference and content fingerprint. Six calls keep this rule with no server change, and this is accepted: after the new read, the pause or the resume of a package's external work and the resolution or the reopening of a delivery finding can record the opposite act, because the button follows the state that the new read shows; the end of an admission, the revocation of a workstation attestation and the resolution of a revision finding can refuse an act that the first press did. None of the six makes a record that the person cannot see, and a reload shows the state."
- spec AC-93, after "keep no typed key after the send (added by SPEC v0.27)". New: ". After a lost answer and a new read of the page, a second identical adapter save and a second identical context selection record nothing new; the six calls that REQ-UI-03 (7) accepts are named (revision v0.39)".
- tasks T-STATE02-08, AC cell. Old: "a changed resend that names another target is refused in the same way, so nothing is recorded twice; a test lists the forms". New: "a changed resend that names another target is refused in the same way, so nothing is recorded twice, other than the six calls that REQ-UI-03 (7) accepts after a new read of the page (revision v0.39, DEC-556), and the two calls that T-STATE02-09 builds; a test lists the forms".
- tasks: a new row T-STATE02-09 after T-STATE02-08 (the migration of the two functions, the status `unchanged` on the adapter screen, a selection listed once on the context screen; AC-93 on PGlite), and the phase close of SDD-STATE-02 names T-STATE02-01 to -09.

### B. Two more checks with no lock before the owner lock

Problem. Revision v0.38 (E, F) lets five functions refuse a caller with no right before the owner lock, and the list in T-OWNER01-03 is closed (the static test of AC-64 holds it). The build found two cases outside the list:
- `approve_god_act` on a channel other than the session asks `god_act_usable_codes` for the used act before the locks (0231:874-877, from commit 263d5b68f, review H-1), so an act that is not usable is refused before the owner lock. The probes 2, 3 and 5 of v038-review2-no-right-probe.txt give 2 to 5 ms. The list does not name it.
- `propose_god_act` checks the direction token of an agent only on its locked path (:13259-13278, after `owner_lock` at :13149). An agent identity that holds GOD, does not run unattended and names no direction token waits for the owner lock: at a proposal of `god_delete` behind a long writer it was refused `core:owner_lock_busy` after 810 ms, and a `create_draft` of another person waited 713 ms (probe 13, PRG-4588). The right answer is `god:direction_missing`.

Stephen chose to add both (DEC-557). Both follow the rule of v0.38: the check can only refuse, the refusal writes nothing and is not stored under the request id, and the locked path makes the check again.

Text:
- tasks T-OWNER01-03, the closed list. Old: "`approve_god_act` for a caller who is no party to the act, and `propose_god_act` for a caller who is not a current GOD holder; this list is the whole list". New: "`approve_god_act` for a caller who is no party to the act and, on a channel other than the session, for a used act that is not usable (`god_act_usable_codes`), and `propose_god_act` for a caller who is not a current GOD holder and for an agent identity that does not run unattended and names no valid direction token (`god:direction_missing`) (revision v0.39, DEC-557; T-OWNER01-04 builds the last check); this list is the whole list".
- tasks T-OWNER01-03, AC-64. Old: "a sign-in with nothing to change and a caller who is no party to an act do not wait behind a long writing function;". New: "a sign-in with nothing to change, a caller who is no party to an act and an agent identity with no valid direction token at a proposal do not wait behind a long writing function;".
- tasks: a new row T-OWNER01-04 after T-OWNER01-03 (the check of a directed agent with no lock in `propose_god_act`; AC-64 on a real Postgres with two sessions), and the phase close of SDD-OWNER-01 names T-OWNER01-01 to -04. T-OWNER01-03 is reported complete (PRG-4631), so the new check is a new task.
- ADR-015 point 2. Old: "So a caller who is not the owner or is no party to an act can be refused before the owner lock,". New: "So a caller who is not the owner or is no party to an act, a call that names a used act that is not usable, and an agent that names no valid direction token can be refused before the owner lock (revision v0.39, DEC-557),".

### C. The organization owners (DEC-554)

Problem. DEC-554 makes quang-luu-cyberskill an organization owner at the same level as Ryan-LT and Justin-CyberSkill. Plan §31 item 4 (plan.md:801) and ADR-007 point 10 name the owners of the read of 2026-12-11 (PRG-3394) as the owners of today. The read-back stays with the item owner-quang-readback.

Text:
- plan.md §31 item 4, after "Stephen's read of 2026-12-11 lists only zintaen, Ryan-LT and Justin-CyberSkill as organization owners (PRG-3394)." New: "DEC-554 (2026-12-23) makes quang-luu-cyberskill an organization owner at the same level as Ryan-LT and Justin-CyberSkill; the read-back of owner-quang-readback records it (revision v0.39)."
- plan.md §31 item 4. Old: "Each holder today is an organization owner: zintaen, Ryan-LT and Justin-CyberSkill (PRG-3394)." New: "Each holder is an organization owner: zintaen, Ryan-LT and Justin-CyberSkill (PRG-3394), and quang-luu-cyberskill (DEC-554)."
- ADR-007 point 10. Old: "(today Ryan-LT and Justin-CyberSkill; PRG-3394)". New: "(Ryan-LT and Justin-CyberSkill, PRG-3394, and quang-luu-cyberskill from DEC-554; revision v0.39)". Old: "Today each holder is an organization owner (PRG-3394)." New: "Each holder is an organization owner (PRG-3394; DEC-554)."

### V. Versions and headers

Spec 0.47 to 0.48 (the paragraph "Decided for SPEC v0.48" after the one of v0.47, and one row of the source table); plan 0.51 to 0.52 (derives_from names spec v0.48); tasks 0.52 to 0.53 (derives_from names spec v0.48 and plan v0.52; one row of the changelog table).

## 3. Changes to the approved subject (applied in the package commit; they govern after its Gate 1 verdict)

| File | Items |
|---|---|
| sdd/specs/sdd-first-gui/spec.md | A, V |
| sdd/tasks/tasks.md | A, B, V |
| sdd/plan/plan.md | C, V |
| sdd/plan/adr/ADR-015-module-publication-stream.md | B |
| sdd/plan/adr/ADR-007-delivery-controls-and-evidence-custody.md | C |

Code: none in the package. Rows: DEC-556 and DEC-557 (the answers), progress rows for the candidate.

## 4. The state rule (DEC-248) and the experience test

| Item | States touched | The five clauses | UX | DX | AX |
|---|---|---|---|---|---|
| A | An adapter configuration: the newest generation, the same or other settings; a context selection: present and not removed, or not | (1) the same request on the same state gives the same result; (4) `unchanged` is its own status, not prose | Better: no second identical version, no material sent to AI two times | Better: the text names the six accepted calls, so the build has no open deviation | Better: an API client that sends the same save or selection again gets the existing row |
| B | Party to an act; a used act usable or not; a direction token valid or not | (2) the check calls the same functions as under the lock; (3) the write still passes the lock | Better: other people do not wait for a request with no right | Same; the closed list and its static test name the two checks | Better: an agent gets `god:direction_missing` at once, not a request to try again |
| C | The set of organization owners | None (a fact of the text) | Same | Better: the text agrees with DEC-554 | Same |

None of the three experiences gets worse. The costs: in A, the six accepted calls stay as they are (a visible opposite act or a refusal of an act already done, corrected by one press or a reload); in B, a check with no lock can refuse an agent whose token was made a moment before, and the agent tries again.

## 5. Questions for Stephen

The questions of items A and B were asked and answered before this package (DEC-556, DEC-557). The Gate 1 question is in section 10. Item E needs a choice; its question is below and is not part of the Gate 1 question.

### E. A full reload drops the request id of every form (item reload-drops-intent)

Facts, from the code at 67db62565:
- A form keeps its request ids in a Map in component state (app/src/ui/outcomes.ts, `useIntentSend`). Nothing keeps them in the browser's storage (the only `sessionStorage` use of the screens is the draft text of DraftEditor.tsx:16-18). A full reload of the page drops the ids of every form.
- After a 2xx with no readable body, a form that is not stateful says RESULT_UNKNOWN (app/src/ui/refusal.tsx:62): "The server's answer did not arrive in full, so the result is not known; press the button again, or reload the page to see the current state." A press without a reload sends the same id, and the server gives its first answer. After a lost connection (status 0) the screen says "check your connection and try again", with the same id.
- After a full reload, the form is empty. If the person types the same content again and presses, the request has a new id.
- The SQL function of each form that is not stateful, read one by one in the snapshot at 67db62565. These 27 forms call a function that always inserts, so a second press with a new id makes a second record: `create_draft` (draft-create), `create_package` (package-create), `create_revision` (revision-create), `raise_finding` (finding-raise), `ask_question` (question-add), `record_assumption` (assumption-add), `propose` (proposal), `declare_contribution` (contribution), `submit_delivery` (submission, a new version), `create_inference_request` (inference-request: a new AI job, which can cost money), `record_lesson` (lesson), `record_review` and `record_submission_review` (review-record), `record_assessment` (assessment), `record_proof` (proof), `export_project_archive`, `export_review_bundle` and `export_task_bundle` (export), `record_handoff` (handoff-create; it refuses only a handoff that was continued), `record_release` (release-create), `record_coverage_unit` (coverage), `report_progress` (progress), `start_conversation` (discovery-start), `create_project` (project-create), `register_service_identity` (identity-register), `rotate_service_credential` (identity-credential: the second rotation replaces the credential of the first), `create_work_item` (work-item-create), `record_independent_review` (independent-review), `record_override` (override-record) and `record_attestation` (attestation: the second replaces the first).
- These refuse a second press or answer that nothing changed: `answer_question`, `apply_proposal`, `discard_proposal`, `cancel_inference_job`, `gate1_approve`, `gate2_accept`, `mark_ready`, `stop_work_item`, `revoke_direction_token`, `withdraw_request`, `cancel_god_act`, `approve_god_act`, `retire_service_identity`, `reconcile_capability`, `import_project_archive`, `create_pairing_code` (`issued_before`), `cancel_owner_recovery`, `apply_adapter_migration`, `rollback_adapter_migration`, `record_projection` (`unchanged`), `save_draft` (`expectedVersion`) and the upload's stage and bind.
- Not read for this item: `correct_god_entry`, `hand_over_org_admin`, `set_runner`, `add_catalog_profile`, `grant_request`, `decline_request` (their bodies call other functions), `record_migration_dry_run` and `authorize_object_access`.
- For most of the creating forms, a create of the same content two times is a valid act, so the server cannot tell a second intent from a repeat.

Why it is a choice. REQ-UI-03 (7) says that a form keeps one request id until the server records its answer, and it does not say what a reload does. The stateful rule of DEC-556 is about a new read of the page for the calls that come back to the same body; it does not reach a create. Three ways are possible and each has a cost: words that ask the person to check before a press after a reload; ids kept across a reload; or a text that accepts the case. So the analyst does not choose.

The question (not yet asked; AskUserQuestion; Vietnamese, business language):

Header: Tải lại trang

Question: Khi câu trả lời của máy chủ bị mất, màn hình nói: bấm lại, hoặc tải lại trang. Bấm lại thì an toàn, vì máy chủ trả lại câu trả lời đầu. Nhưng tải lại trang làm biểu mẫu quên lần gửi đầu. Nếu sau đó người dùng nhập lại và bấm, 27 nút ghi mới (ví dụ tạo bản nháp, nêu một phát hiện, gửi bài nộp, gửi yêu cầu AI) sẽ ghi thêm một bản thứ hai, vì ghi hai bản giống nhau cũng là việc hợp lệ nên máy chủ không phân biệt được. Trường hợp này hiếm. Bạn muốn xử lý thế nào?

- Đổi lời trên màn hình (Recommended): Màn hình nói: hãy bấm lại trước; nếu đã tải lại trang, hãy xem bản đầu đã có chưa rồi mới bấm. Văn bản ghi rằng tải lại trang kết thúc lần gửi. Lợi: việc rất nhỏ, không đổi cơ sở dữ liệu, không thêm rủi ro. Hại: vẫn dựa vào người dùng; ai không đọc kỹ vẫn có thể tạo bản thứ hai, và với yêu cầu AI thì tốn thêm tiền.
- Nhớ lần gửi qua tải lại: Trình duyệt giữ mã của lần gửi chưa có câu trả lời trong tab đó, nên lần bấm sau khi tải lại vẫn được máy chủ nhận ra. Lợi: hết bản thứ hai trong cùng tab. Hại: đổi cơ chế chung của mọi biểu mẫu; nếu người dùng cố ý nhập nội dung khác sau khi tải lại, màn hình từ chối và mời tải lại, nên phải thêm cách bỏ lần gửi cũ; không giúp khi dùng tab hay máy khác.
- Giữ như hiện nay: Văn bản chỉ ghi rằng tải lại trang kết thúc lần gửi. Lợi: không tốn công. Hại: màn hình vẫn mời tải lại mà không nhắc kiểm tra, nên bản thứ hai có thể xuất hiện; với yêu cầu AI thì tốn thêm tiền.

## 6. What text cannot settle, and the analyst's choices

- A: "the same settings" of an adapter save compares the enabled flag, the declaration, the probe and the toolkit version, the four values that a generation stores. If the build finds that the screen sends a probe that changes at each read, so that a repeat is never the same, it reports a deviation and does not compare less on its own.
- A: `select_context` compares the reference type, the reference and the content fingerprint. A selection of the same reference with a changed content is a new selection, as today.
- A: the two server changes go in a new task (T-STATE02-09), because T-STATE02-08 has no database change and is built.
- B: the check of `approve_god_act` is built (0231:874-877), so B changes only its text; the check of `propose_god_act` is a new task (T-OWNER01-04), because T-OWNER01-03 is reported complete.
- C: the texts name DEC-554 and keep PRG-3394 as the read of its date; they do not copy a list of owners that the read-back can change again.

## 7. Items reviewed and not included

- pr364 N8 (pr364-n8-text, PRG-4401). Revision v0.37 section 7 already reviewed it: `owner_identity_refusal` has four causes (`not-a-person`, `unverified`, `other-email`, `other-identity`; the T-GOD02-04b row of tasks.md lists them), and in each pair of checks that one cause covers, the remedy that the person sees is the same (god.ts:367 and after). A split changes nothing that a person can do. No text change and no question; a progress row closes the item as kept by design.
- E: a full reload drops the request id of every form. It needs Stephen's choice (section 5). A progress row opens it as reload-drops-intent.

## 8. Path to governing and the build work (ordered, no dates; DEC-359)

1. An independent review of the newest candidate to 0 high, 0 medium and 0 low.
2. The Gate 1 question of section 10 to Stephen, naming the package commit. The question of item E can go in the same AskUserQuestion call as a second question.
3. Build, after Gate 1:
   - T-STATE02-09 (A): one migration of `set_adapter_config` and `select_context`, the status `unchanged` on the adapter screen, a selection listed once; AC-93 on PGlite. One dangerous pull request (Stephen approves its head and pushes the migration, DEC-066).
   - T-STATE02-08 (A): only its AC cell changes; no new code.
   - T-OWNER01-04 (B): one migration of `propose_god_act` with the check of a directed agent before the owner lock; the AC-64 case and the static test. One dangerous pull request. It can share the pull request of T-STATE02-09 if both are ready together.
   - C: no build. The read-back stays with owner-quang-readback.

## 9. Review history

- Candidate 1: not reviewed yet.

## 10. The Gate 1 question (Vietnamese, as it will be asked)

Header: Gate 1 v0.39

Gate 1 cho bản sửa đổi v0.39 (gói tại commit [package commit]; review độc lập: [kết quả review]). Bản này ghi hai câu trả lời của bạn tối nay và sửa văn bản theo quyết định Quang làm chủ sở hữu tổ chức. (1) Nếu mất câu trả lời rồi trang được đọc lại, bấm lại nút lưu cấu hình công cụ ngoài hoặc nút thêm tài liệu vào ngữ cảnh AI không tạo bản trùng: máy chủ trả lời bằng bản đã có. Văn bản nêu tên sáu nút còn lại là chấp nhận được: ba nút có thể ghi việc ngược lại, ba nút có thể báo từ chối dù việc đã xong. (2) Hai trường hợp được từ chối ngay, không làm ai chờ: yêu cầu duyệt kèm một việc GOD không còn dùng được (mã đã làm vậy), và tài khoản agent có quyền GOD nhưng không có lệnh cho phép của người phụ trách. (3) Văn bản ghi Quang là chủ sở hữu tổ chức, cùng cấp với Ryan và Justin. (4) Có hai việc xây mới, mỗi việc có một thay đổi cơ sở dữ liệu, nên cần bạn duyệt PR. Câu hỏi về việc tải lại trang là câu riêng, không thuộc gói này. Bạn có duyệt không?

- Duyệt (Recommended): Lợi: hết ghi trùng ở hai nút gây tốn tiền AI hoặc hỏng việc xuất; agent không có quyền không làm người khác chờ; văn bản đúng với danh sách chủ sở hữu. Hại: sáu nút vẫn có thể gây nhầm trong trường hợp hiếm; có thêm hai PR nguy hiểm cần bạn duyệt.
- Yêu cầu sửa: Lợi: bạn đổi hoặc bỏ một điểm trước khi xây. Hại: thêm một vòng soạn và review; hai việc xây phải chờ.
- Từ chối: Lợi: văn bản giữ nguyên. Hại: văn bản vẫn trái với hai câu trả lời của bạn và với quyết định về Quang; hai nút vẫn có thể ghi trùng.
