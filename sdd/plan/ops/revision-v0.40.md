---
id: REV-SDD-040
title: Revision v0.40 - change manifest (a form that leaves the screen ends its intent; the screen asks only for another press)
date: 2026-12-24
status: approved at Gate 1 (DEC-560, package ce1765208, scope as section 0, in one-person mode with the overrides of DEC-283); the texts of section 2 of candidate 3. Spec v0.49 and tasks v0.54 govern from DEC-560; candidate 3 was reviewed at 787c9db64 to 0 high, 0 medium and 0 low, as the coordinator reports it. The PRG and DEC numbers of this branch are provisional until it merges.
derives_from: Stephen's answer DEC-559 (sdd/records/evidence/stephen-questions-2026-12-23.md); revision v0.39 section 5 E (the facts and the options); DEC-558
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/revision-v040-2026-12-24
---

# Revision v0.40 - a form that leaves the screen ends its intent

## 0. Id, versions and what governs until Gate 1

Id REV-SDD-040. Proposed versions: spec v0.49, tasks v0.54; plan stays v0.52 (plan row 93 does not change; the test is in form_intent.test.ts, as for T-STATE02-08). Proposed scope for the Gate 1 verdict: SDD-UI-01 and SDD-STATE-02, only the parts that section 2 names.

Each "Old" text in section 2 is quoted from the approved texts of DEC-558 (package 121abaf0d). The code named is the code at 748b4d3fc (the same as at 67db62565 for app/).

Stephen answered the one question of this revision before it (DEC-559). That question named only a reload of the page. Section 2 shows that each other way a form leaves the screen has the same effect today; the Gate 1 question of section 10 says this plainly, so the verdict covers it.

## 1. The items

| # | Item | Text change? | Build task |
|---|---|---|---|
| A | A form that leaves the screen, a full reload included, ends its intent; after a lost answer a form whose next press sends the same id asks only for another press (DEC-559, option "Chỉ mời bấm lại") | Yes: REQ-UI-03 (7) says a form keeps its id until the server records its answer, with no case of a form that leaves the screen, and the T-STATE02-08 AC cell says nothing is recorded twice | New T-STATE02-10 (one screen text, one code comment and its test); T-STATE02-08 (description and AC cells) |

## 2. The change

### A. A form that leaves the screen ends its intent

Problem. A form keeps its request ids in the state of the component that holds the action hook: `useIntentSend` makes the id map once for each mount, `useState(() => intentSender(intentIds(rid), api))` (app/src/ui/announce.tsx:159-161; the map at app/src/ui/outcomes.ts:148-159). So each unmount of that component drops the ids. After a 2xx answer with no readable body, a form that keeps its id says RESULT_UNKNOWN (app/src/ui/refusal.tsx:62): "The server's answer did not arrive in full, so the result is not known; press the button again, or reload the page to see the current state." So the screen invites the reload. After a reload, a press is a new request, and 30 forms call a function that records each time (revision v0.39 section 5 E has the list). REQ-UI-03 (7) promises that a form keeps its id until the server records its answer, and names no case where the form leaves the screen. Stephen chose: the screen asks only for another press, and the text says that a full reload ends the intent (DEC-559).

What ends an intent today, checked in the code at 748b4d3fc (Next 15.5):
- A full reload of the page: all client state starts again.
- A move to another screen (another route, by a link, Back or Forward): the page component of the old route unmounts. A return to the screen mounts a new component with a new map.
- A tab that shows other forms in its place: the draft screen renders the editor or the discovery start by `discover ? ... : ...` (app/src/app/projects/[projectId]/drafts/[draftId]/page.tsx, the `tab=discover` branch), so a move between its Write and Discover tabs unmounts the form.
- A new sign-in, and a sign-out: each is a move to another screen.
- What does not end it: a new read of the page data (`router.refresh()`, announce.tsx:103) keeps client state, unless the screen draws that part again for a new state that the read shows (the next item has the example); a tab of the project screen (Work, People and settings, Records; its Capabilities and releases and Coverage tabs are other routes), of the package screen (Plan, Work, Deliveries, History) and of the Organization screen keeps all its panels on the page with the `hidden` attribute (app/src/app/projects/[projectId]/page.tsx, the `data-tab-panel` blocks; app/src/app/admin/page.tsx, `panel`), and Next keeps the state of a page when only the search parameters change (node_modules/next/dist/esm/client/components/layout-router.js: the state key leaves the search parameters out); a closed `<details>` keeps its children mounted.
- A part of a screen that the screen itself removes: the poll of an AI request removes the Cancel button when the request ends (app/src/app/projects/[projectId]/discovery/[conversationId]/ContextAndRequest.tsx:170-171 and :251); the hook stays in `ContextAndRequest`, and the cancel already asks only for a reload (:117). A row of a list whose component holds its own hook leaves the screen when a new read no longer lists it. The example of a part that the screen draws again is the device screen: `DeviceControls` is mounted with `key={a?.id ?? "none"}` (app/src/app/devices/page.tsx:78), so a read that shows a new or ended attestation mounts it again, and a device that the read shows as revoked loses `DeviceControls` and `AttestForm`; this screen reads the page again with no act of the person, on focus or when the browser tab becomes visible (DeviceActions.tsx:53) and at the deadline of a pairing code (DeviceActions.tsx:73). In each case a part is drawn again or removed only when the server state changed, so the screen then shows that state, and following the screen gives no second record.

The calls whose next press can be a new request keep the reload words (RESULT_UNKNOWN_RELOAD, refusal.tsx:63), each use found by a search of app/src for the constant and for `reloadOnly`:
- a stateful call (`stateful: true`, keyed by the state it read; DEC-556): announce.tsx:203-205 and :219, and refusal.tsx:68 for a screen that words its own refusal;
- a promise call, which sends a new id each time (announce.tsx:215 and :219): the key saves of app/src/app/keys/KeyActions.tsx:16 and app/src/app/admin/AdminActions.tsx:580 (AdminActions.tsx:492 passes a refusal made on the screen, with no request);
- the cancel of an AI request (ContextAndRequest.tsx:117): the read after the cancel can remove the Cancel button, so another press is not possible.

The words after a lost connection (status 0, "check your connection and try again") already ask for another press with the same id and stay.

Text:
- spec REQ-UI-03 (7). Old: "(a success, or a refusal that the server stores under the id; a chain of steps ends at its last step) or the conflict below ends it;". New: "(a success, or a refusal that the server stores under the id; a chain of steps ends at its last step) or the conflict below ends it, and only while the form stays on the screen: a form that leaves the screen ends it (revision v0.40, DEC-559);".
- spec REQ-UI-03 (7), after "None of the six makes a record that the person cannot see, and a reload shows the state." New: "(Revision v0.40, DEC-559) After a 2xx answer with no readable body, a form whose next press sends the same id asks only for another press, which gets the first answer; it does not ask for a reload. A call whose next press can be a new request asks only for a reload, as before: a call that the screen keys by the state that it read (revision v0.39), a call that sends a new id each time (the key saves), and the cancel of an AI request, whose button the screen can remove. A form keeps its intent while it stays on the screen: a new read of the page data keeps it, unless the screen draws that part again for a new state that the read shows, and a tab of a screen that keeps all its tabs on the page keeps it too. A form that leaves the screen ends its intent: a full reload of the page, a move to another screen, a tab that shows other forms in its place, or a new sign-in. Leaving the screen thus has the same effect as a reload. No screen tells the person to check; a person who reloads or comes back can check whether the first record is there before they press again. A press after the form left the screen is a new request, and a form whose act records each time can then record a second time; this is accepted."
- spec AC-93, after "the six calls that REQ-UI-03 (7) accepts are named (revision v0.39)". New: ". After a 2xx answer with no readable body, a form whose next press sends the same id asks only for another press and does not ask for a reload, and a call whose next press can be a new request (a call keyed by the state it read, a key save, the cancel of an AI request) still asks for a reload; a form that leaves the screen ends its intent (revision v0.40)".
- tasks T-STATE02-08, description cell. Old: "a chain of steps ends at its last step) or by the conflict; on the conflict,". New: "a chain of steps ends at its last step) or by the conflict, and ended also when the form leaves the screen (a full reload of the page, a move to another screen, a tab that shows other forms in its place; revision v0.40, DEC-559); on the conflict,".
- tasks T-STATE02-08, AC cell. Old: "and, until T-STATE02-09 is built, the adapter save and the context selection; a test lists the forms". New: "and, until T-STATE02-09 is built, the adapter save and the context selection; a form that leaves the screen ends its intent, so this holds while the form stays on the screen (revision v0.40, DEC-559); a test lists the forms".
- tasks: a new row T-STATE02-10 after T-STATE02-09 (the new words of RESULT_UNKNOWN; the reload words stay for the three kinds of call above, each named; the comment at refusal.tsx:60 names REQ-UI-03 (7) and AC-93 in place of "no approved text names this case"; a test that the words ask for another press, do not contain "reload", and that the next press gets the first answer, and that each of the three kinds of call still shows the reload words), and the phase close of SDD-STATE-02 names T-STATE02-01 to -10.

### V. Versions and headers

Spec 0.48 to 0.49 (the paragraph "Decided for SPEC v0.49" after the one of v0.48, and one row of the source table); tasks 0.53 to 0.54 (derives_from names spec v0.49; one row of the changelog table). Plan stays 0.52.

## 3. Changes to the approved subject (applied in the package commit; they govern after its Gate 1 verdict)

| File | Items |
|---|---|
| sdd/specs/sdd-first-gui/spec.md | A, V |
| sdd/tasks/tasks.md | A, V |

Code: none in the package. Rows: progress rows for the candidate. DEC-559 is recorded before this revision.

## 4. The state rule (DEC-248) and the experience test

| Item | States touched | The five clauses | UX | DX | AX |
|---|---|---|---|---|---|
| A | The intent of a form: open with an id, in doubt after a lost answer, ended | (5) the end of an intent is named: an answer, the conflict, or the form leaving the screen (a full reload, a move to another screen, a tab that shows other forms, a new sign-in) | Better: the screen no longer invites the step that makes a second record; the person who follows the screen gets the first answer | Better: the text says what the code does when a form leaves the screen | Same: an API client keeps its own id |

The cost: a person who reloads or leaves the screen and then presses again can record a second time (the worst cases: a lasting correction in the GOD record, a second AI job). Stephen accepted it for a reload (DEC-559); the Gate 1 question asks him to accept it for the other ways too.

## 5. Questions for Stephen

None other than the Gate 1 question of section 10. Its item (2) states the wider fact of section 2 (a form that leaves the screen) as part of the verdict, so a separate question is not needed.

## 6. What text cannot settle, and the analyst's choices

- The new words keep the first part of RESULT_UNKNOWN and drop "or reload the page to see the current state". The analyst did not add words that tell the person to look at the list, because the screen with the words is the page itself; the text puts the check after a reload on the person and says that no screen asks for it.
- The rule is stated by its effect (a form that leaves the screen) and names the known ways, not a list of components, so a new screen is covered without a new revision.
- T-STATE02-10 is a new task, because T-STATE02-08 is built. It changes no database function, so its pull request is not dangerous by its code; the approved texts need this Gate 1.

## 7. Items reviewed and not included

- Option 2 of the question of revision v0.39 section 5 E (ids kept across a reload) is not taken (DEC-559). The same holds for ids kept when a form leaves the screen in another way: that is the same store, and the Gate 1 question offers it through "Yêu cầu sửa".

## 8. Path to governing and the build work (ordered, no dates; DEC-359)

1. An independent review of the newest candidate to 0 high, 0 medium and 0 low.
2. The Gate 1 question of section 10 to Stephen, naming the package commit.
3. Build, after Gate 1: T-STATE02-10, one screen text in app/src/ui/refusal.tsx:62, the comment at refusal.tsx:60, and the test (app/tests/ui/form_intent.test.ts:214 checks the words today); the tests that compare with the constant (form_intent.test.ts:211, 213, 347, 348, 356; action_lost_answer.test.ts:129) follow it. T-STATE02-08: only its text cells change; the code already ends the intent when the form leaves the screen.

## 9. Review history

- Candidate 1 (package f4a6ba0a2, head 415fa9fef), review 1: 0 high, 2 medium, 5 low. M-1: the new sentence "it does not ask for a reload" was too wide; the stateful calls, the promise calls and the cancel of an AI request keep the reload words (each named in section 2). M-2: the ids live for one mount of the component, so a move to another screen and a tab that shows other forms end the intent too; the rule now names a form that leaves the screen, and the Gate 1 question says it plainly. L-1: the check after a reload is the person's choice; no screen asks for it. L-2: the T-STATE02-08 description cell names the new end. L-3: T-STATE02-10 changes the comment at refusal.tsx:60. L-4: section 0 no longer says that plan row 93 names the test file. L-5: the Gate 1 question names the buttons that still ask for a reload. All fixed in candidate 2.
- Candidate 2 (package 893870774, head 83ea05f6f), review 2: 0 high, 0 medium, 6 low; the seven earlier findings fixed. L-1: a new read keeps the intent unless the screen draws that part again for a new state (the device screen is the example in section 2). L-2: the Gate 1 question names the project tabs that stay on the page, and the package tabs. L-3: the Gate 1 question names all the buttons that still ask for a reload, by kind. L-4: the T-STATE02-10 acceptance cell tests all three kinds. L-5 and L-6: rows PRG-4687 and PRG-4688 corrected in place (DEC-178; numbered PRG-4657 and PRG-4658 before the merge of the build branch). All fixed in candidate 3.
- Candidate 3 (package ce1765208): review 3 of the records head 787c9db64, 0 high, 0 medium, 0 low, as the coordinator reports it.

## 10. The Gate 1 question (Vietnamese, as Stephen saw it)

Header: Gate 1 v0.40. Asked by AskUserQuestion toolu_01AZFZyMBeqtprKHdFuL16hT, shown 00:38:01 +07 on 2026-12-24 and answered between 00:38 and 01:21 +07 (exact time not recorded); the answer: Duyệt (Recommended). The text below is the text as asked; <PACKAGE> stood for ce1765208e751f4affb03a463dcad8769c0c3692 and <REVIEW> for "0 lỗi cao, 0 trung bình, 0 nhỏ".

Gate 1 cho bản sửa đổi v0.40 (gói tại commit <PACKAGE>; review độc lập: <REVIEW>). Bản này ghi câu trả lời của bạn lúc 00:05 về việc tải lại trang. (1) Khi câu trả lời của máy chủ bị mất, màn hình chỉ nói "hãy bấm lại", không mời tải lại trang; bấm lại thì máy chủ trả lại câu trả lời đầu. Các nút đổi một trạng thái theo điều màn hình đã đọc (bật/tắt, thêm hoặc bớt, cấp hoặc thu quyền, lưu cấu hình), nút lưu khoá và nút huỷ yêu cầu AI vẫn mời tải lại, như hôm nay, vì lần bấm sau của chúng có thể là một yêu cầu mới. (2) Điều mới bạn cần biết: không chỉ tải lại trang, mà rời màn hình (sang màn hình khác, chuyển giữa hai thẻ Write và Discover của bản nháp, hoặc đăng nhập lại) cũng làm biểu mẫu quên lần gửi đầu. Mã hôm nay đã như vậy. Văn bản chấp nhận cả hai: sau đó, bấm là một yêu cầu mới và có thể ghi bản thứ hai. Đổi giữa các thẻ Work, People and settings và Records của trang dự án, các thẻ của trang gói và của trang tổ chức, hoặc khi trang tự đọc lại dữ liệu, thì biểu mẫu không quên, trừ khi trang vẽ lại phần đó cho một trạng thái mới. (3) Việc xây là một câu trên màn hình, một ghi chú trong mã và phép thử; không đổi cơ sở dữ liệu. Bạn có duyệt không?

- Duyệt (Recommended): Lợi: màn hình không còn mời bước làm ghi bản thứ hai; văn bản nói đúng điều mã làm khi tải lại trang hoặc rời màn hình; việc xây rất nhỏ. Hại: ai tải lại trang hoặc rời màn hình rồi bấm lại vẫn có thể ghi bản thứ hai (nặng nhất: một mục sửa ở lại mãi trong sổ GOD, một việc AI tốn thêm tiền); một lời hứa của văn bản đã duyệt được thu hẹp.
- Yêu cầu sửa: Lợi: bạn có thể đòi biểu mẫu nhớ lần gửi khi rời màn hình, hoặc đổi câu trên màn hình, trước khi xây. Hại: thêm một vòng soạn và review; nhớ lần gửi qua các màn hình là việc xây lớn hơn; việc xây phải chờ.
- Từ chối: Lợi: văn bản giữ lời hứa cũ. Hại: văn bản vẫn trái với câu trả lời của bạn và với mã; màn hình vẫn mời tải lại trang, nên bản thứ hai vẫn có thể xuất hiện.
