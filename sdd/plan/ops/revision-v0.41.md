---
id: REV-SDD-041
title: Revision v0.41 - change manifest (answers that hold a secret; no count of pairing guesses by address)
date: 2026-12-24
status: candidate 1, not yet reviewed; waits for Stephen's answer to Q1 (section 5), then the independent review, then Gate 1. The PRG and DEC numbers of this branch are provisional until it merges. Pull request 734 and the repair of second-copy-false-refusal are not merged; this revision does not change a text of theirs.
derives_from: open items direction-token-answer-no-secret (PRG-4729), state02-approval-replay-reading (PRG-3635), pairing-rate-limit (PRG-4403, PRG-809); approved texts of DEC-560 (package ce1765208)
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/revision-v041-2026-12-24
---

# Revision v0.41 - answers that hold a secret; no count of pairing guesses by address

## 0. Id, versions and what governs until Gate 1

Id REV-SDD-041. Proposed versions: spec v0.50, tasks v0.55 (header, derives_from and one changelog row only); plan stays v0.52. Proposed scope for the Gate 1 verdict: SDD-UI-01, SDD-STATE-02, SDD-CH-01 and SDD-GOD-02, only the parts that section 2 names.

Each "Old" text in section 2 is quoted from the approved texts of DEC-560 (package ce1765208). The code named is the code at 835d739b7 (the head of the second-copy repair, which holds the head 6045885bb of pull request 734 and migration 0237).

No item changes the code. Each item makes the text say what the code does, except item C, which closes a limit that Stephen asked for in 2026-10 (PRG-809) and that was never built; item C needs his answer to Q1 before Gate 1.

## 1. The items

| # | Item | Text change? | Build task |
|---|---|---|---|
| A | A retry of a request for a direction token, a second copy included, never gets the token (direction-token-answer-no-secret, PRG-4729) | Yes: REQ-UI-03 (7) and AC-93 name this only for register and rotate of an identity | None: the code and its test do it (app/src/domain/godActs.ts createDirectionToken; app/tests/api/god_acts.test.ts:193) |
| B | A retry of the approval of a pairing gets 409 with no code, and the screen approves once more with a new id (state02-approval-replay-reading, PRG-3635) | Yes: REQ-UI-03 (7) says that a retry of the same id gets the first answer, with no exception for this route | None: app/src/app/connect/authorize/route.ts and app/src/app/connect/ConnectActions.tsx (approvalSettled, approveOnce) do it |
| C | No count of wrong pairing codes by the client's address (pairing-rate-limit, PRG-4403) | Yes, if Stephen chooses the recommended option of Q1: REQ-AI-08 says why no such count is kept | None for the recommended option; a new task for option 2 of Q1 |
| V | Versions and headers | Yes | None |

## 2. The change

### A. A direction token in a stored answer

Problem. REQ-UI-03 (7) says: "No log keeps a credential (REQ-GOD-02), so a retry of an identity's register or rotate gets the stored answer without the credential." It does not name the direction token (REQ-GOD-09), which has the same rule. The route makes the token, gives only its SHA-256 to `create_direction_token`, and puts the token in the answer only when the stored digest is the digest of this call's token (createDirectionToken in app/src/domain/godActs.ts: `token: token_sha256 === digest ? token : null`). So a retry of the same id gets 201 with `token` null. A second copy never gets the token either: in the path with a GOD act, `create_direction_token` reads the stored answer again after it locks the act's row (migration 0237), so a copy that waited gets the stored answer; in the other path the second copy takes no exclusive lock, clashes on the request id of `god_direction_tokens` and gets 503 `core:request_in_progress`, and its retry gets the stored answer. The test is app/tests/api/god_acts.test.ts:193 (`expect(again.body.token).toBeNull()`). No screen makes a direction token; the routes are API routes (app/src/app/api/v1/god/direction-tokens/route.ts), and My account lists the person's tokens with a revoke control (app/src/ui/DirectionTokens.tsx).

The other answers that hold a secret, found by a search of app/src for the makers of random values (randomBytes, getRandomValues) and their callers:
- the credential of an identity's register and rotate: named by REQ-UI-03 (7) and AC-93;
- the direction token: item A;
- the one-time code of the approval of a pairing (`newPairingCode`, app/src/app/connect/authorize/route.ts): item B;
- the device token of a workstation pairing (`newToken`, app/src/app/api/v1/connector/pair/route.ts), the credential of a CLI pairing (`newPairedCredential`, redeem_pairing_code) and the code of a shell hand-over (`newCode`, app/src/app/auth/shell/finish/route.ts): each call takes no request id and uses a one-time code once. REQ-UI-03 (7) applies to a request with an id, so these need no exception; the new text says what happens after a lost answer, so that no reader looks for a replay.

Text:
- spec REQ-UI-03 (7). Old: "The screen then says that only the first answer carries the credential, that this answer did not arrive, and offers a rotation." New: "The screen then says that only the first answer carries the credential, that this answer did not arrive, and offers a rotation. (Revision v0.41) The same holds for a direction token (REQ-GOD-09), whose digest only is stored: a retry of a request that makes one, a second copy of that request included, never gets the token: it gets the stored answer with `token` null, or 503 `core:request_in_progress` while the first copy runs. No screen makes a direction token. A client that did not get the token makes a new one with a new request id, and the person can revoke on My account the token that did not arrive. The approval of a pairing (`/connect/authorize`, REQ-CH-03) has no stored answer to give again, because the database keeps only the hash of its one-time code: a retry of the same id is answered 409 with no code, and a second copy that arrives while the first copy runs can first get 503 `core:request_in_progress`. The screen then sends the approval once more with a new id, which makes a new pairing with a new code; the code of the first approval is never shown and ends unused at its expiry. Each other answer that holds a secret (the device token of a workstation pairing, the credential of a CLI pairing, the code of a shell hand-over) comes from a call that takes no request id and uses a one-time code once, so after a lost answer the person pairs or signs in again."
- spec AC-93. Old: "A retried register or rotate of an identity gets the stored answer without the credential, and the screen says that only the first answer, which did not arrive, carries the credential, and offers a rotation." New: the same sentence, then "A retried request for a direction token, a second copy included, never gets the token; a retried approval of a pairing gets 409 with no code, and the screen then sends the approval once more with a new id (revision v0.41)."

### B. The approval of a pairing

Problem. The route makes a new one-time code at each call and gives only its hash to `approve_pairing`. A replay of the same id answers the earlier pairing, which holds another code, so the route cannot redirect with a code the database holds. It answers 409 ("This request was already used for an earlier approval. Approve the pairing again.") and sends no code. The screen ends the intent on that 409 (`approvalSettled`) and sends once more with a new id (`approveOnce`), so the person presses once; a second 409 goes to the person. The first pairing's code was never shown and is never redeemed. The text of REQ-UI-03 (7) ("A retry of the same intent sends the same id, so the server gives its first answer again") has no exception for this route. The implementer found it in 2026-12 (PRG-3635) and gave it to the analyst. The words are in item A's new text (one paragraph for both, because both are answers that hold a secret).

### C. No count of pairing guesses by the client's address

Problem. In 2026-10 Stephen answered "Next batch (Recommended)" to a per-source pairing rate limit, which needs a database-backed counter (PRG-809). It was never built. Since migration 0065 the counter of migration 0048 counts wrong guesses for the whole organization and only adds a retry-after hint past 1000 in 10 minutes; a valid code always redeems (REQ-AI-08, P refinement of SPEC v0.5). No code reads a client address (a search of app/src for x-forwarded-for, x-real-ip and x-vercel-forwarded-for finds none). The address of a client is known to the application only from a header that the host's proxy writes; on a host that does not write it, a client can write any value, and a self-hosted installation (REQ-DIST) has a proxy that the operator chooses. A per-address count is thus safe only with a setting per host. The code space bounds the guesses: a code is 80 bits and valid for 10 minutes, so 1000 guesses a second for 10 minutes (600,000 guesses) find a given code with a chance of about 5 in 10^19.

Text (for the recommended option of Q1):
- spec REQ-AI-08, P refinement. Old: "Rate limiting the pairing route at the edge is not part of this refinement." New: "Rate limiting the pairing route at the edge is not part of this refinement. (Revision v0.41) No count by the client's address is kept: the application reads no client address that it can trust on every host (a header that names the address is written by the host's proxy, and on another host a client can write it), and the code space bounds the guesses: at 1000 guesses a second for the 10 minutes of a code, the chance to find it is less than 1 in 10^18. An operator can add a limit at the edge of the host."

If Stephen chooses option 2 of Q1, candidate 2 replaces this text with a per-address count from a header that a setting of the installation names, a new task, and its tests.

### V. Versions and headers

Spec 0.49 to 0.50: the header, the paragraph "Decided for SPEC v0.50" after the one of v0.49, and one row of the source table (`| Revision v0.41 (SPEC v0.50) | REQ-UI-03; AC-93; REQ-AI-08 |`). Tasks 0.54 to 0.55: the header, derives_from names spec v0.50 (revision v0.41), and one changelog row. Plan stays 0.52.

## 3. Changes to the approved subject (applied in the package commit; they govern after its Gate 1 verdict)

| File | Items |
|---|---|
| sdd/specs/sdd-first-gui/spec.md | A, B, C, V |
| sdd/tasks/tasks.md | V |

Code: none. Rows: progress rows for the candidate.

## 4. The state rule (DEC-248) and the experience test

| Item | States touched | The five clauses | UX | DX | AX |
|---|---|---|---|---|---|
| A | The answer of a request id: stored with a digest, given again with no token | (4) the answer that a retry gets is named | Same: no screen makes a token | Better: the text says what the code does | Better: an agent's client knows that a retry gets no token and makes a new one |
| B | The intent of the approval of a pairing: ended by a 409 | (5) the end of the intent on a 409 is named | Same: the person presses once, as today | Better: the exception is in the text, not only in a code comment | Same |
| C | None: a count that is not kept | none | Same | Better: the open promise of PRG-809 ends with a reason | Same |

## 5. Questions for Stephen

Q1 (item C). Asked by the coordinator; the text below is the proposal.

Header: Đoán mã ghép

Question: Khi ghép một máy trạm, người dùng nhập một mã một lần gồm 20 ký tự, dùng được 10 phút. Tháng 10 bạn chọn "làm ở đợt sau" cho việc giới hạn số lần đoán mã theo từng địa chỉ mạng của người gửi. Việc này chưa được làm. Hôm nay máy chủ đếm số lần đoán sai của cả tổ chức và chỉ trả một lời nhắc "thử lại sau"; mã đúng luôn dùng được. Máy chủ không biết chắc địa chỉ mạng của người gửi: địa chỉ đó do máy chủ trung gian của nơi cài đặt ghi lại, và ở nơi cài đặt khác người gửi có thể tự ghi một địa chỉ giả. Mã có khoảng một triệu tỷ tỷ giá trị: đoán 1000 lần mỗi giây trong 10 phút thì cơ hội trúng nhỏ hơn 1 phần tỷ tỷ. Bạn muốn làm thế nào?

Options:
- Đóng việc này, ghi lý do vào văn bản (Recommended). Lợi: không có việc xây mới; không có cài đặt nào có thể làm sai; văn bản nói rõ vì sao không giới hạn theo địa chỉ; người quản trị vẫn có thể thêm giới hạn ở tầng mạng của nơi cài đặt. Hại: bỏ một việc bạn đã chọn trước đây; một kẻ đoán từ nhiều địa chỉ không bị chặn riêng, chỉ bị số giá trị của mã chặn.
- Xây giới hạn theo địa chỉ, có cài đặt cho từng nơi cài đặt. Lợi: chặn sớm một nguồn đoán nhiều; đúng lời hứa tháng 10. Hại: thêm một việc xây, một thay đổi cơ sở dữ liệu và một cài đặt; nếu cài đặt sai, một kẻ đoán có thể giả địa chỉ, hoặc nhiều người sau cùng một mạng có thể bị chặn chung; thêm một vòng soạn và review trước Gate 1.

## 6. What text cannot settle, and the analyst's choices

- Items A and B are one paragraph of REQ-UI-03 (7), because both are answers that hold a secret; the paragraph also names the calls with no request id, so that the list of such answers is complete in one place.
- Item B is stated as the code does it (one more send with a new id). The analyst did not propose a stored code, because the database keeps only hashes of secrets (ADR-017).
- The chance in item C is written as "less than 1 in 10^18", an upper bound that a reader can check, and not as an exact number.

## 7. Items reviewed and not included

Open items whose owner is the analyst or that are due "the next revision", read at 835d739b7 (status.py, section "Open items"):
- Taken: direction-token-answer-no-secret (A), state02-approval-replay-reading (B), pairing-rate-limit (C).
- pr493-review-lows (owner implementer, due after the analyst writes the DEC row): the DEC row exists, DEC-549 Q8, with its business summary; the work is the open item vercel-cli-lockfile (owner implementer, due the next change of the sdd-release workflow). The analyst closes pr493-review-lows as carried by vercel-cli-lockfile (a row of this branch). No text change.
- god-key-invalid-send: due batch D1 of the lows triage, which decides it or closes it; revision v0.35 already states the check of a key in the state invalid. Waits for D1.
- Due at a Gate 2 (sm-audit-gaps, agt01-gate2-known-gap, ent01-03-files-conflict, ent01-row-trigger-writer, sm2-revision, sm2-before-gate2, ver01-shell-part, dotgithub-readme-codeowners): each closes at the Gate 2 that it names.
- Due at the monthly review 2026-12 (day01-review-lows, kitfollow-review-lows, keys01-delivery-lows, keys-reset-serving-interval, audit-hardening-notes, state-audit-standing, dotgithub-squash-20-22-24): the monthly review.
- Due at the frozen candidate or the release candidate (records-tidy-at-candidate, flaky-secret-scan-test, ux-round, p2-draft-json, calver-revision, lows-triage-rc): those points.
- Due with another revision or module (EVOLVE: evolve-first-round, rev-v027-evolve, d022-terms-read, evo-area-model, v027-evolve-directions; CHAT: chat-module, chat-app-push, chat-app-drafts, chat-app-offline, chat-app-android, chat-app-timing; STE: ste-revision, c37-four-standards-text, ste-product-text-revision; constitution v0.11: demo-left-texts; baseline: baseline-later-owners-sentence): those revisions.
- Due after the first release or after sdd-v1.0.0 (kit-model-table, sdd-non-dev-role-trial, kit-four-standards-setting): after that point.
- Other due points (owner-quang-readback: before the next pull request that changes /.github/; constitution-c21-c23-cloud: before a cloud profile in CyberSkill's own installation; kit-release-note-tool3: the next kit release; god02-mod01-merge-point and mod01-publish-event-grant: their merges): those points.

## 8. Path to governing and the build work (ordered, no dates; DEC-359)

1. Stephen's answer to Q1, recorded as a DEC row with its business summary.
2. If he chooses option 2: candidate 2 with the text, a new task and its tests.
3. An independent review of the newest candidate to 0 high, 0 medium and 0 low.
4. The Gate 1 question of section 10 to Stephen, naming the package commit.
5. Build: none for the recommended options; the open items of A, B and C close at the Gate 1 verdict.

## 9. Review history

- Candidate 1 (this text): not yet reviewed.

## 10. The Gate 1 question (Vietnamese; draft, asked after Q1 and the review)

Header: Gate 1 v0.41

Gate 1 cho bản sửa đổi v0.41 (gói tại commit <PACKAGE>; review độc lập: <REVIEW>). Bản này chỉ sửa văn bản, không đổi mã. (1) Khi câu trả lời bị mất và một chương trình gửi lại yêu cầu tạo mã cho phép của agent, máy chủ trả lại câu trả lời đầu nhưng không có mã; chương trình tạo mã mới, và bạn có thể thu hồi mã cũ ở trang tài khoản. (2) Khi bạn duyệt ghép một máy và câu trả lời bị mất, màn hình tự gửi duyệt lại một lần với một yêu cầu mới, nên bạn chỉ bấm một lần; mã của lần duyệt đầu không bao giờ được dùng. (3) Các bí mật khác (mã của máy trạm, khoá của dòng lệnh, mã đăng nhập ứng dụng) chỉ có trong câu trả lời đầu; khi mất, bạn ghép hoặc đăng nhập lại. (4) <Q1> Bạn có duyệt không?

- Duyệt (Recommended): Lợi: văn bản nói đúng điều mã làm; không có việc xây. Hại: nếu ở câu Q1 bạn chọn đóng việc giới hạn theo địa chỉ, một lời hứa từ tháng 10 được đóng.
- Yêu cầu sửa: Lợi: bạn có thể đổi một điểm trước khi văn bản có hiệu lực. Hại: thêm một vòng soạn và review.
- Từ chối: Lợi: văn bản giữ nguyên. Hại: văn bản vẫn không nói các trường hợp này, nên người đọc có thể tìm một câu trả lời lặp lại mà mã không có.
