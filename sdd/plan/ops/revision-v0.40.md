---
id: REV-SDD-040
title: Revision v0.40 - change manifest (a full reload ends the intent; the screen asks only for another press)
date: 2026-12-24
status: candidate 1, not approved; the texts of section 2 govern only after a Gate 1 verdict that names the package commit. The PRG and DEC numbers of this branch are provisional.
derives_from: Stephen's answer DEC-559 (sdd/records/evidence/stephen-questions-2026-12-23.md); revision v0.39 section 5 E (the facts and the options); DEC-558
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/revision-v040-2026-12-24
---

# Revision v0.40 - a full reload ends the intent

## 0. Id, versions and what governs until Gate 1

Id REV-SDD-040. Proposed versions: spec v0.49, tasks v0.54; plan stays v0.52 (plan row 93 names the test file and does not change). Proposed scope for the Gate 1 verdict: SDD-UI-01 and SDD-STATE-02, only the parts that section 2 names.

Each "Old" text in section 2 is quoted from the approved texts of DEC-558 (package 121abaf0d). The code named is the code at 748b4d3fc (the same as at 67db62565 for app/).

Stephen answered the one question of this revision before it (DEC-559). This revision asks him no question other than its Gate 1.

## 1. The items

| # | Item | Text change? | Build task |
|---|---|---|---|
| A | A full reload ends the intent of a form; after a lost answer the screen asks only for another press (DEC-559, option "Chỉ mời bấm lại") | Yes: REQ-UI-03 (7) says a form keeps its id until the server records its answer, with no reload case, and the T-STATE02-08 AC cell says nothing is recorded twice | New T-STATE02-10 (one screen text and its test); T-STATE02-08 (AC cell only) |

## 2. The change

### A. A full reload ends the intent

Problem. A form keeps its request ids in component state (app/src/ui/outcomes.ts:148-159), so a full reload of the page drops them. After a 2xx answer with no readable body, a form that keeps its id says RESULT_UNKNOWN (app/src/ui/refusal.tsx:62): "The server's answer did not arrive in full, so the result is not known; press the button again, or reload the page to see the current state." So the screen invites the reload. After a reload, a press is a new request, and 30 forms call a function that records each time (revision v0.39 section 5 E has the list). REQ-UI-03 (7) promises that a form keeps its id until the server records its answer, and names no reload case. Stephen chose: the screen asks only for another press, and the text says that a full reload ends the intent (DEC-559).

The words after a cut 2xx answer of a stateful call or a promise call (RESULT_UNKNOWN_RELOAD, refusal.tsx:63, announce.tsx:219) stay: a stateful call ends its intent at a new read anyway (DEC-556), and the promise form makes a new id for each send. The words after a lost connection (status 0, "check your connection and try again") already ask for another press with the same id and stay.

Text:
- spec REQ-UI-03 (7). Old: "(a success, or a refusal that the server stores under the id; a chain of steps ends at its last step) or the conflict below ends it;". New: "(a success, or a refusal that the server stores under the id; a chain of steps ends at its last step), or the conflict below or a full reload of the page ends it (revision v0.40, DEC-559);".
- spec REQ-UI-03 (7), after "None of the six makes a record that the person cannot see, and a reload shows the state." New: "(Revision v0.40, DEC-559) After a 2xx answer with no readable body, a form that keeps its id asks only for another press, which gets the first answer; it does not ask for a reload. A full reload of the page ends the intent of every form. So after a reload the person first looks whether the first record is there. A press after a reload is a new request, and a form whose act records each time can then record a second time; this is accepted."
- spec AC-93, after "the six calls that REQ-UI-03 (7) accepts are named (revision v0.39)". New: ". After a 2xx answer with no readable body, a form that keeps its id asks only for another press and does not ask for a reload (revision v0.40)".
- tasks T-STATE02-08, AC cell. Old: "and, until T-STATE02-09 is built, the adapter save and the context selection; a test lists the forms". New: "and, until T-STATE02-09 is built, the adapter save and the context selection; a full reload of the page ends the intent, so this holds within one load of the page (revision v0.40, DEC-559); a test lists the forms".
- tasks: a new row T-STATE02-10 after T-STATE02-09 (the new words of RESULT_UNKNOWN; a test that the words ask for another press, do not contain "reload", and that the next press gets the first answer; RESULT_UNKNOWN_RELOAD stays), and the phase close of SDD-STATE-02 names T-STATE02-01 to -10.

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
| A | The intent of a form: open with an id, in doubt after a lost answer, ended | (5) the end of an intent is named: an answer, the conflict, or a full reload | Better: the screen no longer invites the step that makes a second record; the person who follows the screen gets the first answer | Better: the text says what the code does at a reload | Same: an API client keeps its own id |

The cost: a person who reloads on his own and presses again can record a second time (the worst cases: a lasting correction in the GOD record, a second AI job). Stephen accepted it (DEC-559).

## 5. Questions for Stephen

None other than the Gate 1 question of section 10.

## 6. What text cannot settle, and the analyst's choices

- The new words keep the first part of RESULT_UNKNOWN and drop "or reload the page to see the current state". The analyst did not add words that tell the person to look at the list, because the screen with the words is the page itself; the text puts the check after a reload on the person.
- T-STATE02-10 is a new task, because T-STATE02-08 is built. It changes no database function, so its pull request is not dangerous by its code; the approved texts need this Gate 1.

## 7. Items reviewed and not included

- Option 2 of the question of revision v0.39 section 5 E (ids kept across a reload) is not taken (DEC-559).

## 8. Path to governing and the build work (ordered, no dates; DEC-359)

1. An independent review of the newest candidate to 0 high, 0 medium and 0 low.
2. The Gate 1 question of section 10 to Stephen, naming the package commit.
3. Build, after Gate 1: T-STATE02-10, one screen text in app/src/ui/refusal.tsx:62 and its test (app/tests/ui/form_intent.test.ts:214 checks the words today); the tests that compare with the constant (form_intent.test.ts:211, 213, 347, 348, 356; action_lost_answer.test.ts:129) follow it. T-STATE02-08: only its AC cell changes.

## 9. Review history

- Candidate 1: not reviewed yet.

## 10. The Gate 1 question (Vietnamese, as it will be asked)

Header: Gate 1 v0.40. The text is in gate1-v040.json and below; <PACKAGE> and <REVIEW> take the package commit and the review result.

Gate 1 cho bản sửa đổi v0.40 (gói tại commit <PACKAGE>; review độc lập: <REVIEW>). Bản này chỉ ghi câu trả lời của bạn lúc 00:05 về việc tải lại trang. (1) Khi câu trả lời của máy chủ bị mất, màn hình chỉ nói "hãy bấm lại", không mời tải lại trang; bấm lại thì máy chủ trả lại câu trả lời đầu. (2) Văn bản đã duyệt được sửa: tải lại trang kết thúc lần gửi của mọi biểu mẫu, và sau khi tải lại thì người dùng xem bản đầu đã có chưa. (3) Việc xây là một câu trên màn hình và phép thử của nó; không đổi cơ sở dữ liệu. Bạn có duyệt không?

- Duyệt (Recommended): Lợi: màn hình không còn mời bước làm ghi bản thứ hai; văn bản nói đúng điều mã làm khi tải lại trang; việc xây rất nhỏ. Hại: ai tự tải lại trang rồi bấm vẫn có thể ghi bản thứ hai (nặng nhất: một mục sửa ở lại mãi trong sổ GOD, một việc AI tốn thêm tiền); một lời hứa của văn bản đã duyệt được sửa.
- Yêu cầu sửa: Lợi: bạn đổi câu trên màn hình hoặc văn bản trước khi xây. Hại: thêm một vòng soạn và review; việc xây phải chờ.
- Từ chối: Lợi: văn bản giữ lời hứa cũ. Hại: văn bản vẫn trái với câu trả lời của bạn và với mã; màn hình vẫn mời tải lại trang, nên bản thứ hai vẫn có thể xuất hiện.
