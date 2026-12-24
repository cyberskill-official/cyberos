---
id: REV-SDD-041
title: Revision v0.41 - change manifest (answers that hold a secret; no count of pairing guesses by address)
date: 2026-12-24
status: approved at Gate 1 (DEC-562, package 4458ad526, scope as section 0, in one-person mode with the overrides of DEC-283); the texts of section 2 of candidate 5. Spec v0.50 and tasks v0.55 govern from DEC-562; candidate 5 was reviewed at 85e65deaa to 0 high, 0 medium and 0 low, as the coordinator reports it. The PRG and DEC numbers of this branch are provisional until it merges. Pull request 734 is merged (9e9c1f239 on impl/first-wave); the repair of second-copy-false-refusal is not merged. This revision does not change a text of theirs.
derives_from: Stephen's answer DEC-561; open items direction-token-answer-no-secret (PRG-4729), state02-approval-replay-reading (PRG-3635), pairing-rate-limit (PRG-4403, PRG-809); approved texts of DEC-560 (package ce1765208)
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/revision-v041-2026-12-24
---

# Revision v0.41 - answers that hold a secret; no count of pairing guesses by address

## 0. Id, versions and what governs until Gate 1

Id REV-SDD-041. Proposed versions: spec v0.50, tasks v0.55 (header, derives_from and one changelog row only); plan stays v0.52. Proposed scope for the Gate 1 verdict, only the parts that section 2 names: SDD-UI-01, SDD-STATE-02, SDD-CH-01 and SDD-GOD-02 (items A and B), and SDD-AI-PORT-01 (the workstation pairing code of item A, and item C; the pairing tasks are T-AIPORT01-02).

Each "Old" text in section 2 is quoted from the approved texts of DEC-560 (package ce1765208). The code named is the code at 835d739b7 (the head of the second-copy repair, which holds the head 6045885bb of pull request 734 and migration 0237).

No item changes the code. Items A and B make the text say what the code does. Item C records Stephen's answer DEC-561: it closes a per-address limit that he chose in 2026-10 (PRG-809) and that was never built.

## 1. The items

| # | Item | Text change? | Build task |
|---|---|---|---|
| A | After the server records a direction token, a retry of the same id never gets the token; after the server records a workstation pairing code, a retry of the same id gets `issued_before` with no code; the other calls that give a secret take no request id (direction-token-answer-no-secret, PRG-4729) | Yes: REQ-UI-03 (7) and AC-93 name this only for register and rotate of an identity | None: the code and its tests do it (app/src/domain/godActs.ts createDirectionToken; app/tests/api/god_acts.test.ts:193; create_pairing_code, migration 0193; app/src/app/devices/DeviceActions.tsx) |
| B | After a recorded approval of a pairing, a retry gets 409 with no code, and the screen approves one more time with a new id (state02-approval-replay-reading, PRG-3635) | Yes: REQ-UI-03 (7) says that a retry of the same id gets the first answer, with no exception for this route | None: app/src/app/connect/authorize/route.ts and app/src/app/connect/ConnectActions.tsx (approvalSettled, approveOnce) do it |
| C | The application keeps no count of wrong pairing codes by the client's address (pairing-rate-limit, PRG-4403; DEC-561) | Yes: REQ-AI-08 says why | None |
| V | Versions and headers | Yes | None |

## 2. The change

### A. Answers that hold a secret

Problem. REQ-UI-03 (7) says: "No log keeps a credential (REQ-GOD-02), so a retry of an identity's register or rotate gets the stored answer without the credential." It names no other answer that holds a secret.

The direction token (REQ-GOD-09). The route makes the token and gives only its SHA-256 to `create_direction_token`. The route puts the token in the answer only when the stored digest is the digest of this call's token (createDirectionToken in app/src/domain/godActs.ts: `token: token_sha256 === digest ? token : null`). So a retry of the same id after the server recorded the token gets 201 with `token` null (test app/tests/api/god_acts.test.ts:193). If the server did not record the first request (a refusal, or a request that did not arrive), nothing is stored, and a retry makes a new token and returns it. A second copy after a recorded first copy does not get the token either. In the path where the call uses a GOD act (the call names a GOD act, and the channel is not a session or the expiry is past 90 days), `create_direction_token` reads the stored answer again after it locks the act's row (migration 0237), so a copy that waited gets the stored answer. In the other path, which includes a call that names a GOD act and does not need it, the second copy waits on the request id of `god_direction_tokens`, clashes when the first copy commits, and gets 503 `core:request_in_progress`; its retry gets the stored answer. No screen makes a direction token; the routes are API routes (app/src/app/api/v1/god/direction-tokens/route.ts). My account lists the person's tokens with a revoke control (app/src/ui/DirectionTokens.tsx).

The workstation pairing code (REQ-AI-08). `create_pairing_code` makes the code in the database (gen_random_uuid) and takes a request id. It stores `{status: 'issued_before'}` under the id and returns the code only in the first answer (migration 0193). So a retry of the same id after the server recorded the code gets `issued_before` with no code. After `issued_before`, the devices screen says "This request got its code before. A code shows only once. Get a new code." (app/src/app/devices/DeviceActions.tsx:85). If the server did not record the first request, a retry makes a new code and returns it. A second copy that arrives while the first copy runs takes no exclusive lock after its replay, clashes on `request_log_pkey` and gets 503.

The search for answers that hold a secret: the makers of random values in app/src (randomBytes, getRandomValues) and their callers; each database function that returns a field that holds a secret (gen_random_uuid and the jsonb answers); app/cli, app/connector and app/installer (review 1, M-1, found the pairing code that the first search did not find). The result:
- the credential of an identity's register and rotate: named by REQ-UI-03 (7) and AC-93;
- the direction token and the workstation pairing code: item A;
- the one-time code of the approval of a pairing: item B;
- the device token of a workstation pairing (app/src/app/api/v1/connector/pair/route.ts), the credential of a CLI pairing (redeem_pairing_code) and the code of a shell hand-over (app/src/app/auth/shell/finish/route.ts): each call takes no request id and each is single use. REQ-UI-03 (7) applies to a request with an id, so these need no exception. The new text says what happens after a lost answer, so that no reader looks for a replay. The CLI, the workstation program and the installer make their own secrets on the local machine, or get them from these calls.

### B. The approval of a pairing

Problem. The route makes a new one-time code at each call and gives only its hash to `approve_pairing`. `approve_pairing` stores an answer with the pairing id and no code. A retry of the same id after a recorded approval gets that answer, which names the earlier pairing; that pairing holds another code. So the route cannot redirect with a code that the database holds. It answers 409 ("This request was already used for an earlier approval. Approve the pairing again.") and sends no code. If the first send was refused, nothing is stored, and a retry with the same id makes a new pairing and gets its code.

What the person does. After a lost answer, the intent stays in doubt and the screen asks for another press (DEC-559). That press sends the same id. If the server recorded the first approval, the route answers 409. The screen ends the intent on that 409 (`approvalSettled`) and sends one more time with a new id (`approveOnce`), so the person does not press again. A second 409 goes to the person. A second copy that arrives while the first copy runs clashes on `request_log_pkey` and gets 503; on a 503 the intent keeps its id, and the next press sends the same id. Nobody sees the first pairing's code, and it expires unused. REQ-UI-03 (7) ("A retry of the same intent sends the same id, so the server gives its first answer again") has no exception for this route. The implementer found it in 2026-12 (PRG-3635). Items A and B share one paragraph of REQ-UI-03 (7), because both are answers that hold a secret.

Text for items A and B:
- spec REQ-UI-03 (7). Old: "The screen then says that only the first answer carries the credential, that this answer did not arrive, and offers a rotation." New: the same sentence, then "(Revision v0.41) A direction token (REQ-GOD-09) has the same rule. The database keeps only the digest of the token. After the server records the token, a retry of the same id gets the stored answer, and that answer has no token (`token` is null). A second copy that arrives while the first copy runs can get 503 `core:request_in_progress`. If the server did not record the first request, a retry makes a new token and returns it. No screen makes a direction token. A client that did not get the token makes a new token with a new request id. The person can revoke on My account the token that did not arrive. The approval of a pairing (`/connect/authorize`, REQ-CH-03) stores an answer with no code, because the database keeps only the hash of the one-time code. After the server records the approval, a retry of the same id gets 409 and no code. The screen then sends the approval one more time with a new id. That send makes a new pairing with a new code. Nobody sees the code of the first approval, and it expires unused. A second copy that arrives while the first copy runs can get 503 `core:request_in_progress`. After a 503, the next press sends the same id. A request for a workstation pairing code (`create_pairing_code`, REQ-AI-08) also stores an answer with no code. After the server records the code, a retry of the same id gets the status `issued_before` and no code, and the screen tells the person to get a new code. A second copy that arrives while the first copy runs can get 503. If the server did not record the first request, a retry makes a new code and returns it. The other calls that give a secret take no request id, and each is single use: the device token of a workstation pairing, the credential of a CLI pairing, and the code of a shell hand-over. After a lost answer, the person pairs or signs in again."
- spec AC-93. Old: "A retried register or rotate of an identity gets the stored answer without the credential, and the screen says that only the first answer, which did not arrive, carries the credential, and offers a rotation." New: the same sentence, then "After the server records a direction token, a retry of the same id never gets the token. After a recorded approval of a pairing, a retry gets 409 with no code, and the screen then sends the approval one more time with a new id. After the server records a workstation pairing code, a retry of the same id gets `issued_before` with no code (revision v0.41)."

### C. No count of pairing guesses by the client's address

Problem. In 2026-10 Stephen answered "Next batch (Recommended)" to a per-source pairing rate limit, which needs a database-backed counter (PRG-809). It was never built. The lows triage of 2026-12-17 (sdd/plan/ops/lows-triage-2026-12-17.md, row pairing-rate-limit: "fix, D1, counter table migration (size M)") gave it to batch D1; DEC-540 did not approve that disposition, and DEC-561 replaces it. Since migration 0065 the counter of migration 0048 counts wrong guesses for the whole organization. Past 1000 in a rolling 10 minutes it answers a wrong guess with a retry-after hint, and a valid code always redeems (REQ-AI-08, P refinement of SPEC v0.5; AC-46). No code reads a client address: a search of app/src for x-forwarded-for, x-real-ip and x-vercel-forwarded-for finds none. The application knows a client's address only from a header that the host's proxy writes. On a host that does not write it, a client can write any value. A self-hosted installation (REQ-DIST) has a proxy that the operator chooses. The code space bounds the guesses. A code is 80 bits and lives 10 minutes; migration 0065 gives the bound for K open codes: P <= G * K / 2^80. With K = 1000 and 10,000 guesses a second for 10 minutes (G = 6e6), P <= 5e-15. Nothing limits the rate of guesses.

Stephen answered Q1 with option 1 (DEC-561).

Text:
- spec REQ-AI-08, P refinement. Old: "Rate limiting the pairing route at the edge is not part of this refinement." New: the same sentence, then "(Revision v0.41, DEC-561) The application keeps no count by the client's address. It cannot trust a client address on every host: the host's proxy writes the header that names the address, and on another host a client can write that header. The code space bounds the guesses. With 1000 open codes and 10,000 guesses a second, the chance to find any open code in its 10 minutes is at most 5 in 10^15 (migration 0065). An operator can add a limit at the edge of the host."

### V. Versions and headers

Spec 0.49 to 0.50: the header, the paragraph "Decided for SPEC v0.50" after the one of v0.49, and one row of the source table (`| Revision v0.41 (SPEC v0.50) | REQ-UI-03; AC-93; REQ-AI-08 |`). Tasks 0.54 to 0.55: the header, derives_from names spec v0.50 (revision v0.41), and one changelog row. Plan stays 0.52.

## 3. Changes to the approved subject (applied in the package commit; they govern after its Gate 1 verdict)

| File | Items |
|---|---|
| sdd/specs/sdd-first-gui/spec.md | A, B, C, V |
| sdd/tasks/tasks.md | V |

Code: none. Rows: progress rows for the candidate. DEC-561 is recorded before this candidate.

## 4. The state rule (DEC-248) and the experience test

| Item | States touched | The five clauses | UX | DX | AX |
|---|---|---|---|---|---|
| A | The answer of a request id: stored with no secret, given again with no secret | (4) the answer that a retry gets is named | Same: the devices screen already says "Get a new code"; no screen makes a token | Better: the text says what the code does | Better: an agent's client knows that a retry gets no token and makes a new one |
| B | The intent of the approval of a pairing: in doubt after a lost answer, ended by a 409 | (5) the end of the intent on a 409 is named, and the 503 that keeps it | Same: after a lost answer the person presses one more time, as today; after the 409 the screen sends again by itself | Better: the exception is in the text, not only in a code comment | Same |
| C | None: a count that is not kept | none | Same | Better: the open promise of PRG-809 ends with a reason | Same |

## 5. Questions for Stephen

Q1 (item C), answered: "Không làm, ghi rõ lý do (Recommended)" (DEC-561). Section 9 records what the question as asked said and did not say.

No other question before the Gate 1 question of section 10.

## 6. What text cannot settle, and the analyst's choices

- Items A and B are one paragraph of REQ-UI-03 (7), because both are answers that hold a secret. The paragraph also names the calls with no request id, so that the list of such answers is complete in one place.
- Item B is stated as the code does it (one more send with a new id after a 409). The analyst did not propose a stored code, because the database keeps only hashes of secrets (ADR-017).
- The bound in item C is the one of migration 0065 for 1000 open codes, so that a reader can check it against the code's own header.

## 7. Items reviewed and not included

Open items whose owner is the analyst or that are due "the next revision", read at 835d739b7 (status.py, section "Open items"):
- Taken: direction-token-answer-no-secret (A), state02-approval-replay-reading (B), pairing-rate-limit (C).
- pr493-review-lows (owner implementer, due after the analyst writes the DEC row): the DEC row exists, DEC-549 Q8, with its business summary; the work is the open item vercel-cli-lockfile (owner implementer, due the next change of the sdd-release workflow). The analyst closed pr493-review-lows as carried by vercel-cli-lockfile (PRG-4749). No text change.
- god-key-invalid-send: due batch D1 of the lows triage, which decides it or closes it; revision v0.35 already states the check of a key in the state invalid. Waits for D1.
- Due at a Gate 2 (sm-audit-gaps, agt01-gate2-known-gap, agt01-inbox-setaside, ent01-03-files-conflict, ent01-row-trigger-writer, sm2-revision, sm2-before-gate2, ver01-shell-part, dotgithub26-l2, dotgithub-readme-codeowners): each closes at the Gate 2 or the Gate 2 candidate that it names.
- Due at the monthly review 2026-12 (day01-review-lows, kitfollow-review-lows, keys01-delivery-lows, keys-reset-serving-interval, audit-hardening-notes, state-audit-standing, dotgithub-squash-20-22-24): the monthly review.
- Due at the frozen candidate or the release candidate (records-tidy-at-candidate, flaky-secret-scan-test, ux-round, p2-draft-json, calver-revision, lows-triage-rc): those points.
- Due with another revision or module (EVOLVE: evolve-first-round, rev-v027-evolve, d022-terms-read, evo-area-model, v027-evolve-directions; CHAT: chat-module, chat-app-push, chat-app-drafts, chat-app-offline, chat-app-android, chat-app-timing; STE: ste-revision, c37-four-standards-text, ste-product-text-revision; constitution v0.11: demo-left-texts; baseline: baseline-later-owners-sentence): those revisions.
- Due after the first release or after sdd-v1.0.0 (kit-model-table, sdd-non-dev-role-trial, kit-four-standards-setting): after that point.
- Other due points (owner-quang-readback: before the next pull request that changes /.github/; constitution-c21-c23-cloud: before a cloud profile in CyberSkill's own installation; kit-release-note-tool3: the next kit release; god02-mod01-merge-point and mod01-publish-event-grant: their merges): those points.

## 8. Path to governing and the build work (ordered, no dates; DEC-359)

1. An independent review of the newest candidate to 0 high, 0 medium and 0 low.
2. The Gate 1 question of section 10 to Stephen, naming the package commit.
3. Build: none. The open items of A, B and C close at the Gate 1 verdict.

## 9. Review history

- Candidate 1 (package 213173be3, head 9fff21644), review 1: 0 high, 4 medium, 7 low.
  - M-1: `create_pairing_code` takes a request id, and its retry gets `issued_before` with no code; now in REQ-UI-03 (7), AC-93, section 2 A and the Gate 1 question, and the sentence on the other calls is true.
  - M-2: after a lost answer the person presses one more time; only after the 409 does the screen send again by itself; section 4 B and the Gate 1 question say so.
  - M-3: Q1 is answered (DEC-561), so the branch for option 2 is removed. Option 2 would also have changed REQ-AI-08 ("A valid outstanding code always redeems") and AC-46: a per-address count either refuses a lookup from that address, a valid code included, or does nothing against a guesser. Q1 as asked did not say that a valid code from a blocked address would be refused; that was one more disadvantage of option 2, which Stephen did not choose (DEC-561 records it).
  - M-4: SDD-AI-PORT-01 is in the scope.
  - L-1: the text says when a 503 comes and that after a 503 the next press sends the same id. L-2: the 409 comes after a recorded approval; a refused first send stores nothing. L-3: the bound is for 1000 open codes, and nothing limits the rate. L-4: section 2 C names the row of the lows triage that DEC-561 replaces. L-5: agt01-inbox-setaside and dotgithub26-l2 are in section 7. L-6: the shell hand-over is single use, with no one-time code from the person. L-7: the new sentences are shorter and active.
- Candidate 2 (package d7b5a97b7, head 309455f0e), review 2: 0 high, 0 medium, 1 low. L-1: a retry of a workstation pairing code gets no code only after the server recorded the code; a retry after a request that did not arrive, or that the server refused, makes a new code. The same condition is now in each new sentence: the direction token, AC-93, the paragraph "Decided for SPEC v0.50", section 1, section 2 A and the Gate 1 question. The Gate 1 question no longer says "sáng nay".
- Candidate 3 (package 2dea4ea0f, head 1b02a8c5f), review 3: 0 high, 0 medium, 1 low, in the manifest only. L-1: in section 2 A the sentence on a first request that the server did not record stood before the sentence on the devices screen, so "then" pointed to the wrong case. The sentence on the screen now starts "After `issued_before`", and the other sentence comes after it.
- Candidate 4 (package 83dea188b, head ae0638a75), review 4: 0 high, 0 medium, 1 low, in the manifest only. L-1: in section 2 A "In the path with a GOD act" was wider than the code. In migration 0237, `create_direction_token` uses the GOD act only when the call names one and the channel is not a session or the expiry is past 90 days. The sentence now names that condition, and "In the other path" includes a call that names a GOD act and does not need it.
- Candidate 5 (package 4458ad526): review 5 of the records head 85e65deaa, 0 high, 0 medium, 0 low, as the coordinator reports it.

## 10. The Gate 1 question (Vietnamese, as Stephen saw it)

Header: Gate 1 v0.41. Asked by AskUserQuestion toolu_016Deq7QHSRCkPff1426fs7G, shown 11:00:41 +07 on 2026-12-24 and answered 11:22:14 +07; the answer: Duyệt (Recommended) (DEC-562). The text below is the text as asked; the coordinator reworded some words of the analyst's draft and filled in the package commit and the review result.

Gate 1 cho bản sửa đổi đặc tả v0.41 (gói tại commit 4458ad5260de1d5a5cd6ce864174875be02050ea; review độc lập: 0 lỗi nặng, 0 trung bình, 0 nhẹ). Bản này chỉ sửa văn bản, không đổi code.

(1) Khi câu trả lời bị mất và một chương trình gửi lại yêu cầu tạo mã cho phép của agent: nếu lần đầu đã được ghi, máy chủ trả lại câu trả lời đầu nhưng không kèm mã. Chương trình tạo mã mới, và bạn có thể thu hồi mã cũ ở trang tài khoản.

(2) Khi bạn duyệt ghép dòng lệnh và câu trả lời bị mất, bạn bấm lại một lần. Nếu lần duyệt đầu đã được ghi, màn hình tự gửi lại với một yêu cầu mới, nên bạn không phải bấm thêm. Mã của lần duyệt đầu không bao giờ được dùng.

(3) Khi bạn lấy mã ghép máy trạm và câu trả lời bị mất, bạn bấm lại. Nếu lần đầu đã được ghi, máy chủ không cho mã và màn hình bảo bạn lấy mã mới.

(4) Các bí mật khác (khóa của máy trạm sau khi ghép, khóa của dòng lệnh, mã đăng nhập ứng dụng) chỉ có trong câu trả lời đầu. Khi mất, bạn ghép hoặc đăng nhập lại.

(5) Theo câu trả lời của bạn về việc đoán mã ghép, hệ thống không giới hạn số lần đoán mã theo địa chỉ mạng. Văn bản ghi lý do: máy chủ không biết chắc địa chỉ của người gửi, và mã đủ dài nên đoán gần như không thể trúng.

Bạn có duyệt không?

Options:

- Duyệt (Recommended): Lợi: văn bản nói đúng điều code đang làm; không có việc xây thêm; việc giới hạn theo địa chỉ được đóng như bạn đã chọn. Hại: ai mất câu trả lời thì phải lấy mã mới hoặc ghép lại; kẻ đoán mã từ một địa chỉ không bị làm chậm, chỉ có độ dài của mã bảo vệ.
- Yêu cầu sửa: Lợi: bạn có thể đổi một điểm trước khi văn bản có hiệu lực. Hại: thêm một vòng soạn và review; văn bản cũ vẫn có hiệu lực trong lúc chờ.
- Từ chối: Lợi: văn bản giữ nguyên. Hại: văn bản vẫn không nói các trường hợp này, và việc giới hạn theo địa chỉ vẫn mở dù bạn đã chọn không làm.
