---
id: REV-SDD-038
title: Revision v0.38 - change manifest (corrections that the v0.37 build found)
date: 2026-12-23
status: candidate 3, after review 2 of candidate 2 (0 high, 0 medium, 4 low, all in the question; fixed here), with item I made a text change and the measured facts of C, D and E; not reviewed again; no Gate 1 verdict. Until a verdict names this revision, the texts of revision v0.37 (DEC-551) govern, and no build work of this revision starts.
derives_from: the implementers' notes on the v0.37 build, as the coordinator reported them on 2026-12-23 (items A to I); REQ-AI-07 and DEC-323; ADR-015 point 2 and the manifest of revision v0.37 (R4, R8)
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/revision-v038-2026-12-23
---

# Revision v0.38 - corrections that the v0.37 build found

## 0. Id, versions and what governs until Gate 1

Id REV-SDD-038. Proposed versions: spec v0.47, tasks v0.52; plan stays v0.51 (no change to plan.md). ADR-015 point 2 changes. Proposed scope for the Gate 1 verdict: SDD-UI-01 and SDD-STATE-02 (item A), SDD-PILOT-01 (item B), SDD-OWNER-01 (items C to F), SDD-GOD-02 and SDD-GOD-03 (items G and H), only the parts that section 2 names. SDD-MOD-01 is not in the scope, for the reason that revision v0.37 gives: ADR-015 point 2 is a text of SDD-MOD-01, and T-OWNER01-03 builds its changes.

Each "Old" text in section 2 is quoted from the approved texts at f14981e57 (the texts of DEC-551). The code named is the v0.36 build at 047750a33 (schema.snapshot.sql, cited as :line), the fix replay-args-hash (migration 0230), the T-STATE02-08 build at ee682482c and the v0.37 build at 69ab88a2b (migration 0231). The PRG numbers of this revision are provisional.

This revision asks Stephen no question other than its Gate 1. Each item is a correction: the approved text is false, contradicts another approved text, or forbids a change that removes a wait and changes no rule.

## 1. The items

| # | Item | Text change? | Build task |
|---|---|---|---|
| A | An edited resend: the screen says "saved" also when the stored answer is not a success | Yes: the text says "saved" for each stored answer | T-STATE02-08 (no database change) |
| B | The refusal code of `mark_ready` on an out-of-date revision | Yes: the code named does not exist | T-PILOT01-13 |
| C | `set_maintenance` run as a GOD act takes ROW SHARE, then EXCLUSIVE | Yes: the text is silent, and the code can deadlock | T-OWNER01-03 |
| D | `create_direction_token` takes the owner lock before the window lock | Yes: T-OWNER01-03 contradicts ADR-015 point 2 | T-OWNER01-03 |
| E | Each sign-in takes the exclusive owner lock two times | Yes: the text forbids the check with no lock | T-OWNER01-03 |
| F | A caller with no right takes the exclusive lock before the refusal | Yes: the text forbids the check with no lock | T-OWNER01-03 |
| G | "Each reservation released" for a request already sent | Yes: contradicts REQ-AI-07 and DEC-323 | T-GOD03-11 |
| H | "The API answers `sdd:holding_revoked`" | Yes: the read of a request gives the stored reason bare; a refusing call answers the qualified code (REQ-UI-02) | T-GOD03-11 (no new code) |
| I | REQ-GOD-01 quotes the screen words of `holding_revoked` with the word "GOD", which AC-55 refuses on a screen | Yes: the spec quotes the words, so the new words need this revision | T-GOD03-11 (built at 967ab3a8b) |

## 2. The change

### A. An edited resend: what the screen says

Problem. REQ-UI-03 (7) and T-STATE02-08 say that after the conflict "the screen says that the first request was saved". A form keeps its request id until the server stores an answer, and the stored answer is often not a success. It can be a refusal: `create_inference_request` stores status `refused` with `sdd:allowance_cap` under the client's request id (:5266-5279), and `log_and_return` stores `agent:request_stale` (:14851). It can also be another status: `blocked` (`mark_ready`), `stale` (`approve_god_act`), `already_decided` (`gate1_approve`, `gate2_accept`), `conflict` (`save_draft_write`), `unchanged` (about 25 writers), `nothing` (`recover_owner`) and others (review 1, M-1). Then "saved" is false. Today only API clients meet this: the two forms that keep one id across an edit at 69ab88a2b (`SubmitForm.tsx`, `AdminActions.tsx` for the recovery imports) store only a success, and a refusal there stores nothing (review 1, L-4). A screen meets it when a form keeps its id across an edit.

Text:
- spec.md:325. Old: "is refused as a conflict (`core:invariant`) and changes nothing; the screen then says that the first request was saved and asks the person to reload the page, which shows what was saved. If the first request was not saved, the changed resend is recorded as usual." New: "is refused as a conflict (`core:invariant`) and changes nothing; the answer names this conflict apart from other conflicts and gives nothing of the stored answer. The screen then says that the server already answered the first request and that the changed request was not done, and asks the person to reload the page, which shows the current state (revision v0.38). If the server stored no answer for the first request, the changed resend is recorded as usual."
- tasks.md T-STATE02-08. Old: "on the conflict, the screen says that the first request was saved and asks for a reload." New: "on the conflict, the screen says that the server already answered the first request and that the changed request was not done, and asks for a reload; it does not say that the first request was saved, because the stored answer can be a refusal or another status (revision v0.38); the conflict answer gives nothing of the stored answer."
- tasks.md T-STATE02-08, AC-93. Old: "an edited resend after a lost answer that the server recorded is refused with the reload words, and one" New: "an edited resend after a lost answer that the server recorded is refused with the reload words, which say that the server already answered the first request and that the changed request was not done, also when the stored answer is a refusal, and one"

The way rejected (candidate 1): the conflict answer gives the stored status and reason to the same actor, and the screen says "saved" or "refused, with this reason". It is rejected because the stored statuses are many, so the screen would need words for each status, and the three replay functions would change (a database change). The sentence chosen is true for each status. The answer keeps its own field, `conflict: "request_id_reused"`, as built at ee682482c (app/src/ui/refusal.tsx:45-47); no database function changes, and A adds no migration.

### B. The refusal code of `mark_ready`

Problem. T-PILOT01-13 says that `mark_ready` refuses with `revision_out_of_date`, "the code that `gate1_approve` gives". `gate1_approve` gives `sdd:revision_superseded` (:6878); `revision_out_of_date` is the name of the function that reads the state.

Text: tasks.md T-PILOT01-13. Old: "`mark_ready` refuses an out-of-date revision with `revision_out_of_date`, the code that `gate1_approve` gives," New: "`mark_ready` refuses an out-of-date revision with `sdd:revision_superseded`, the code that `gate1_approve` gives (revision v0.38),"

### C. `set_maintenance` run as a GOD act

Problem. `set_maintenance` is a GOD operation (schema.snapshot.sql:9074). The act path takes ROW SHARE of `maintenance_windows` (`maintenance_guard`, or the explicit lock for an act that names `core:maintenance`, :3361) and the GOD record's lock, then runs `set_maintenance`, which asks for EXCLUSIVE (:16888). A writer that holds ROW SHARE and waits for the GOD record's lock then blocks the act, and the act blocks the writer: a deadlock, which Postgres ends by failing one of them. T-OWNER01-03 adds the owner lock (shared) between the two, which does not change this. The fault is older than v0.37. Measured on a real Postgres 17.12 (sdd/records/evidence/ops/local-realdb-2026-12-23/owner-lock-gaps-probe.txt at 7523677c0, gap 1): in a forced order, 5 of 5 rounds deadlocked (40P01); each time the approval was applied after about 1.03 s and `grant_god` was refused after about 1.0 s. With the two calls started at about the same time, 118 of 150 rounds deadlocked, with no other error. The control, the owner's own `set_maintenance` against the same writer, did not deadlock (one round: 23 ms and 19 ms). So the fault is proved.

Text:
- ADR-015 point 2. Old: "First the maintenance window's lock (`maintenance_windows`: ROW SHARE by `maintenance_guard`, EXCLUSIVE by `set_maintenance`)." New: "First the maintenance window's lock (`maintenance_windows`: ROW SHARE by `maintenance_guard`, EXCLUSIVE by `set_maintenance`). A transaction that takes the EXCLUSIVE mode takes it at this first place and never holds ROW SHARE before it; so a transaction that runs `set_maintenance` as a GOD act takes EXCLUSIVE at its start, in place of ROW SHARE, and chooses that mode from the operation alone (revision v0.38)."
- tasks.md T-OWNER01-03, one sentence after "`export_snapshot` writes nothing and takes only the maintenance half." (shared with E and F): "Revision v0.38 (ADR-015 point 2): `approve_god_act`, and `propose_god_act` on its path that applies the act at once, take the maintenance window's lock in EXCLUSIVE mode at their start for an act of `set_maintenance`, chosen from the operation as the mode of the owner lock is, so that no transaction holds ROW SHARE before EXCLUSIVE; such an act waits until a long write ends and new writes wait behind it, as for a direct `set_maintenance` (`use_god_act` never runs `set_maintenance` and keeps the shared modes); and ..." (the rest under E and F). The ADR-015 sentence also gets: "Such an act has no short wait: it waits until a long write ends, and new writes wait behind it, as for a direct `set_maintenance`."
- tasks.md T-OWNER01-03, AC-64. Old: "and a `set_maintenance` in the second session: no deadlock," New: "and a `set_maintenance` in the second session, and an act of `set_maintenance` against a writer that waits for the GOD record's lock: no deadlock,"

Which functions (review 1, M-2). `use_god_act` accepts no act of `set_maintenance`. `propose_god_act` runs it on its path that applies the act at once (an unattended service identity): window ROW SHARE (0231:917), the GOD record's lock (0231:1052), then `set_maintenance` asks for EXCLUSIVE. The reviewer counted 11 writers that take the window lock before the GOD record's lock (`connector_claim`, `end_admission`, `revoke_god` and others); with EXCLUSIVE first on both act paths and D fixed, every transaction takes the window lock first, and no cycle stays. Cost: such an act has no short wait and is never refused; it waits until a long write ends (for example an import), and new writes wait behind it. A direct `set_maintenance` has the same wait today.

### D. The lock order of `create_direction_token`

Measured (the same probe, gap 2, with the two locks taken by hand in this order, not by the function): no lasting deadlock; the second lock came after 759 ms, when the handover that waited behind it was refused as busy (`core:owner_lock_busy`, 808 ms). So the present order costs a wait and a refused handover, not a deadlock; the correction is for the one lock order and the static test.

Problem. T-OWNER01-03 says that `create_direction_token` calls the owner half first, in each path, and also that `use_god_act` takes the window lock and the owner lock before the GOD record's lock "also for its callers `create_direction_token`, ...". So on the path with an act, `create_direction_token` takes the owner lock, then the window lock: the other order from ADR-015 point 2. The code must follow ADR-015; the task text is wrong.

Text: tasks.md T-OWNER01-03. Old: "`cancel_god_act`, `create_direction_token`, `revoke_direction_token` and `revoke_paired_credential` call it first, in each path;" New: "`cancel_god_act`, `revoke_direction_token` and `revoke_paired_credential` call it first, in each path; `create_direction_token` takes the maintenance window's lock (ROW SHARE, with no maintenance check) and then the owner half at its start, in each path, so that the window's lock comes first also when it calls `use_god_act` (revision v0.38);"

AC-64's static test also fails on a function that takes the window's lock after the owner lock (text under F), so the build cannot make the same fault again.

### E and F. Checks with no lock before the owner lock

Problem E. Each sign-in calls `first_owner` and `recover_owner` (app/src/app/auth/callback/route.ts:73-79), and each takes the exclusive owner lock at its start. Behind a long writer, each sign-in can wait up to the short wait two times. Almost every sign-in has nothing to change: an owner was made long ago, and no owner recovery names the person. Measured (the same probe, gap 3): with no other write, both calls of a sign-in take 7 ms (median of 20). Behind one long write, a sign-in takes 1.6 s: `recover_owner` refused as busy after 806 ms and `first_owner` after 802 ms; a `create_draft` that starts in that time waits 801 ms. Five sign-ins at once behind the long write take about 1.63 s each.

Problem F. The lock mode follows the operation, so a caller who is no party to an act, or a caller of `set_maintenance` who is not the owner, takes the exclusive lock and waits before the refusal.

ADR-015 point 2 says that a function takes the owner lock "before it reads `is_org_admin`", and AC-64's test fails on a read before the lock. So the change needs text. A check with no lock is safe when it can only refuse or answer "nothing to change" and that answer writes nothing and is not stored under the request id: the answer is the one that the function gives when the change that it did not see commits just after it. The caller gets the answer of a moment earlier and can try again; nothing is written on an unlocked read. The checks keep their order, the maintenance check and the replay included, so a retry still gets its first answer and a sign-in in a maintenance window gets the same answer as today.

Text:
- ADR-015 point 2, after "and waits for it only a short time, then refuses with a request to try again." New: "Before its first lock, a function may make its checks with no lock, in the order that it makes them under its locks, and from them only refuse or answer that it has nothing to change, when that answer writes nothing and is not stored under the request id; it makes the checks again under its locks before it writes, and a check with no lock never lets a call write (revision v0.38). So a caller who is not the owner or is no party to an act can be refused before the owner lock, and a sign-in with no owner to make or to recover takes no exclusive lock."
- tasks.md T-OWNER01-03, the sentence of C continues: "and before its first lock a function may make its checks with no lock, in the order that it makes them under its locks (the maintenance check and the replay included), and only refuse or answer that it has nothing to change when that answer writes nothing and is not stored under the request id, then make them again under its locks before it writes: `first_owner` when an owner was ever made, `recover_owner` when no owner recovery names the person, `set_maintenance` for a caller who is not the owner and no GOD act sets that aside, `approve_god_act` for a caller who is no party to the act, and `propose_god_act` for a caller who is not a current GOD holder; this list is the whole list, and the static test of AC-64 holds it." (`use_god_act` is out: it takes only shared modes, 0231:689-750; `propose_god_act` has no act yet when it starts, so its refusal is `god:not_god_holder`, 0231:928; review 1, M-2 and L-3.)
- tasks.md T-OWNER01-03, AC-64. Old: "a test reads each database function that writes and fails on one that, on any path, takes a lock or reads `is_org_admin` directly or through a helper before the owner lock;" New: "a test reads each database function that writes and fails on one that, on any path, takes a lock or reads `is_org_admin` directly or through a helper before the owner lock, other than a check with no lock, in a function of the list above, that can only refuse or answer that nothing changes; it also fails on a function that takes the maintenance window's lock after the owner lock; a sign-in with nothing to change and a caller who is no party to an act do not wait behind a long writing function;" (review 1, L-2: the last clause is a second failure, not a second exception.) A static test cannot prove "can only refuse"; the closed list is its practical form.

### G. The reservation of a request already sent

Problem. REQ-GOD-01 and T-GOD03-11 say that a revocation and a retirement "release the reservation of each" ended request. A handed-out request, or a cloud request, can already be sent to a paid provider. REQ-AI-07 and DEC-323 say that a sent request settles; a release would let spend pass the cap. REQ-AI-13 (spec.md:757) already has the right words for a key that goes away.

Text:
- spec.md REQ-GOD-01 (:852). Old: "two kinds of queued or handed-out AI requests of the holder, and release the reservation of each:" New: "two kinds of queued or handed-out AI requests of the holder, and end the reservation of each, released when the request was not yet sent and otherwise as REQ-AI-07 says for a sent request (DEC-323; revision v0.38):"
- tasks.md T-GOD03-11. Old: "refused `holding_revoked` when `queue_act_id` names an act of the revoked holding; each reservation released;" New: "refused `holding_revoked` when `queue_act_id` names an act of the revoked holding; each reservation released when its request was not yet sent, and otherwise as REQ-AI-07 says for a sent request (DEC-323; revision v0.38);"
- tasks.md T-GOD03-11, AC-GOD-01. Old: "a retired identity's requests end `requester_not_member`; each reservation released |" New: "a retired identity's requests end `requester_not_member`; each reservation of a request not yet sent released, and a request already sent to a paid provider settled as REQ-AI-07 says |"

### H. The reason of a refused request

Problem. REQ-GOD-01 says "the API answers `sdd:holding_revoked`". REQ-UI-02 and AC-92 say that each refusal of the API answers the qualified code, and a refusing call does (`create_inference_request` answers `sdd:allowance_cap`; app/src/domain/inference.ts:35-36 at 69ab88a2b). The read of the request (`inference_job_view`, :10718) gives the stored `refusal_reason` bare, for each reason. The text joins the two cases into one rule that is false for the read (review 1, M-3).

Text: spec.md REQ-GOD-01. Old: "and the API answers `sdd:holding_revoked`." New: "and the read of the request gives its stored reason `holding_revoked`, bare, as it gives each stored reason; a call that refuses answers the qualified code (REQ-UI-02) (revision v0.38)."

### I. The words of `holding_revoked` on the discovery screen

Problem. REQ-GOD-01 quotes the words that the discovery screen shows for `holding_revoked`, and they contain "GOD". AC-55 refuses that word on a screen. The build at 967ab3a8b shows other words (ContextAndRequest.tsx:43, tested in app/tests/ui/discovery_ai_available.test.ts:66). Because the spec quotes the words, the new words need this revision; candidate 1 called this a note only, which was wrong. No other approved text quotes them.

Text: spec.md REQ-GOD-01. Old: "in the words \"the GOD holding under which this request was queued was taken back, so nothing was proposed; a current holder can make the request again\"," New: "in the words \"the rule-override right under which this request was queued was taken back, so nothing was proposed; a current holder can make the request again\" (revision v0.38; AC-55: the word GOD is not on a screen),"

### V. Versions and headers

Spec 0.46 to 0.47 (the paragraph "Decided for SPEC v0.47" after the one of v0.46, and one row of the source table); tasks 0.51 to 0.52 (derives_from names spec v0.47; one row of the changelog table). Plan stays 0.51.

## 3. Changes to the approved subject (applied in the package commit; they govern after its Gate 1 verdict)

| File | Items |
|---|---|
| sdd/specs/sdd-first-gui/spec.md | A, G, H, I, V |
| sdd/plan/adr/ADR-015-module-publication-stream.md | C, E, F |
| sdd/tasks/tasks.md | A, B, C, D, E, F, G, V |

Code: none in the package. Rows: progress rows for the candidate. No DEC row before the Gate 1 verdict.

## 4. The state rule (DEC-248) and the experience test

| Item | States touched | The five clauses | UX | DX | AX |
|---|---|---|---|---|---|
| A | The stored answer of a request id: none, or stored (any status) | (4) the conflict is named in its own field, not prose; (5) the intent ends at the conflict | Better: the screen no longer says "saved" when it is false | Same: no database change | Better: an API client gets a true sentence |
| B | An out-of-date revision | (4) one code for one state at two acts | Same | Better: the task names a code that exists | Same |
| C | The maintenance window: open, closed | (3) one lock order for every writer | Same; writers wait a moment during the act | Better: no deadlock to debug | Same |
| D | The owner lock | (3) one lock order | Same | Better: the task agrees with ADR-015 | Same |
| E | The owner: none ever, current, recovery pending | (2) the checks call the same functions as under the lock; (3) the write still passes the lock | Better: a sign-in does not wait behind a long write | Same; the static test names the exception | Same |
| F | Party to an act; owner | (2), (3) as E | Better: a refusal comes at once | Same | Better: an agent with no right gets its refusal at once |
| G | A waiting AI request: not sent, sent | (3) the end of a revocation passes the settle rule of REQ-AI-07 | Same | Better: one settle rule | Same |
| I | The refusal reason `holding_revoked` on a screen | (4) the screen gives the state in plain words, the code in the detail | Better: no internal word on the screen | Same | Same |
| H | The refusal reason of a request | (4) the qualified code in a refusal, the stored reason in a read | Same | Better: the text agrees with REQ-UI-02 and the code | Same |

None of the three experiences gets worse. The costs: in E and F, a check with no lock can refuse a person who got the right a moment before, and that person tries again; in C, an act of `set_maintenance` waits for a long write and new writes wait behind it, as a direct `set_maintenance` does today.

## 5. Questions for Stephen

None other than the Gate 1 question of section 10.

## 6. What text cannot settle, and the analyst's choices

- A: the analyst chose one sentence for each stored status over words for each status (section 2, A, the way rejected).
- C: the analyst chose "EXCLUSIVE from the start" over "no GOD act of `set_maintenance`", because S's direct `set_maintenance` takes the same lock today, so the act adds no new wait.
- E and F: the list of functions that use the exception is closed, and the static test of AC-64 holds it; another function needs a new revision.

## 7. Items reviewed and not included

- The v0.46 paragraph "Decided for SPEC v0.46" says "the screen asks for a reload"; that stays true and does not change.

## 8. Path to governing and the build work (ordered, no dates; DEC-359)

1. An independent review of the newest candidate to 0 high, 0 medium and 0 low.
2. The Gate 1 question of section 10 to Stephen, naming the package commit.
3. Build, after Gate 1, inside the v0.37 tasks (no new task, and no new dangerous pull request):
   - T-STATE02-08 (A): only the screen words and AC-93; the conflict field `request_id_reused` of ee682482c stays; no database change.
   - T-PILOT01-13 (B): the code `sdd:revision_superseded`.
   - T-OWNER01-03 (C, D, E, F): EXCLUSIVE window lock at the start for an act of `set_maintenance` in `approve_god_act` and on the path of `propose_god_act` that applies the act at once; the lock order of `create_direction_token`; the checks with no lock in the five functions of the list; AC-64 with the new cases and the static test. It stays one dangerous pull request (Stephen approves its head and pushes the migration, DEC-066). The probe of 7523677c0 (owner-lock-gaps-probe.txt) is in its evidence; the build turns gap 1 into the AC-64 case that must give no deadlock.
   - T-GOD03-11 (G, H): a sent request settles as REQ-AI-07 says (the build already does, 0232:96-102); the read keeps the bare stored reason (no code for H); the screen words of I are built at 967ab3a8b. It stays one dangerous pull request.

## 9. Review history

- Review 1 of candidate 1 (independent agent review of head 3e9fe1f68): 0 high, 3 medium, 5 low. M-1: the stored answer is often neither a success nor a refusal; the coordinator chose one true sentence over the status (A). M-2: C named `use_god_act`, which never runs `set_maintenance`, and missed `propose_god_act` on its path that applies the act at once; the act's wait is now stated. M-3: H disagreed with REQ-UI-02 and AC-92. L-1: three references (A, B, E). L-2: the AC-64 sentence could read as a second exception. L-3: `propose_god_act` refuses a caller who is not a GOD holder. L-4: today only API clients meet A. L-5: the question put A and B into the wrong pull requests; A now adds no migration.
- Review 2 of candidate 2 (independent agent review of head 5923a97cc): 0 high, 0 medium, 4 low, all in the question. Q-1: after T-STATE02-08 each form can meet the conflict, not only API programs. Q-2: the build already settles a sent request, so (2) changes only the text; "đã gửi" means sent by the server on the organization's key. Q-3: two special sign-ins still take the exclusive lock. Q-4: a deadlock is not "stuck"; Postgres cancels one side. The approved texts have no finding. The coordinator found that item I is a text change (the spec quotes the words).
- Candidate 3 (this commit): not reviewed.

## 10. The Gate 1 question (Vietnamese; the package commit and the review result are filled in when it is asked)

Header: Gate 1 v0.38.

Question:

Gate 1 cho bản sửa đổi v0.38 (gói tại commit <package>, review độc lập <kết quả>). Bản này chỉ sửa những chỗ văn bản v0.37 mà người xây thấy sai hoặc thiếu; không có câu hỏi mới. Người dùng sẽ thấy: (1) Nếu mạng làm mất câu trả lời của lần gửi đầu, rồi người dùng sửa biểu mẫu và gửi lại, hệ thống từ chối lần gửi lại. Màn hình nói: hệ thống đã trả lời lần gửi đầu, lần gửi đã sửa không được thực hiện, hãy tải lại trang để xem tình trạng hiện tại. Màn hình không nói "đã lưu" nữa, vì lần gửi đầu có thể đã bị từ chối. Sau khi xây xong phần này, mọi biểu mẫu đều có thể gặp trường hợp đó, nhưng hiếm, vì nó chỉ xảy ra khi mất câu trả lời. Chương trình gọi API nhận cùng lời từ chối này. (2) Sửa một câu bạn đã duyệt ở v0.37: khi bạn thu quyền GOD hoặc ngừng một tài khoản, việc AI mà máy chủ đã gửi tới nhà cung cấp trả phí bằng khoá của tổ chức vẫn được tính vào ngân sách AI chung theo mức ước tính, như mọi việc đã gửi; chỉ việc chưa gửi mới được trả lại ngân sách. Bản đang xây đã làm như vậy, nên người dùng không thấy gì khác; chỉ văn bản được sửa cho khớp. (3) Một lần đăng nhập bình thường không còn phải chờ khi có một việc ghi dài đang chạy, và không còn làm việc ghi của người khác phải chờ. Hai lần đăng nhập đặc biệt vẫn có thể chờ khoảng một giây và đôi khi phải đăng nhập lại: lần đăng nhập đầu tiên của chủ sở hữu trên một bản cài mới, và lần đăng nhập của người đang được khôi phục quyền chủ. Người không có quyền bật hoặc tắt bảo trì, và người không liên quan tới một việc GOD, bị từ chối ngay, không phải chờ. (4) Bật hoặc tắt chế độ bảo trì bằng quyền GOD không còn có thể rơi vào tình trạng hai bên chờ nhau với việc ghi của người khác. Lỗi này đã được xác nhận trên cơ sở dữ liệu thật: khi hai việc như vậy chạy gần như cùng lúc, thường một trong hai bị huỷ sau khoảng một giây. Nếu một việc ghi dài đang chạy, việc bật hoặc tắt đó chờ đến khi nó xong, và việc ghi mới của mọi người chờ phía sau, như khi bạn tự bật hôm nay. (5) Khi một việc AI đang chờ kết thúc vì quyền dùng để xếp nó đã bị thu lại, màn hình hội thoại ghi (bằng tiếng Anh) rằng quyền vượt quy tắc dùng để xếp việc này đã bị thu lại, nên không có đề xuất nào, và người đang giữ quyền có thể gửi lại; chữ GOD không xuất hiện ở đó. (6) Các chỗ khác chỉ sửa tên mã lỗi hoặc thứ tự khoá, người dùng không thấy gì khác. Không có PR nguy hiểm mới và không có thay đổi cơ sở dữ liệu mới: điểm (2) đến (5) đi vào hai PR nguy hiểm đã có của v0.37; điểm (1) chỉ đổi lời trên màn hình. Bạn có duyệt không?

Options:

- Duyệt (Recommended): Lợi: màn hình không còn nói sai "đã lưu"; văn bản khớp với cách tính ngân sách AI mà bản đang xây đã làm; đăng nhập bình thường và các lần từ chối không phải chờ; bật bảo trì bằng GOD không làm hỏng việc ghi của người khác. Hại: đôi khi một người vừa được trao quyền đúng lúc đó bị từ chối một lần và phải thử lại; khi bật bảo trì bằng GOD trong lúc có việc ghi dài, việc đó và các việc ghi mới phải chờ; hai PR của v0.37 có thêm việc.
- Yêu cầu sửa: Lợi: bạn bỏ hoặc đổi một điểm, ví dụ giữ việc chờ ở điểm (3) để không ai bị từ chối nhầm. Hại: thêm một vòng soạn và review; người xây phải dừng ở các chỗ này trong lúc đó.
- Từ chối: Lợi: văn bản v0.37 giữ nguyên. Hại: màn hình vẫn có thể nói sai "đã lưu"; văn bản vẫn nói trả lại ngân sách cho cả việc máy chủ đã gửi, trái với bản đang xây, nên người xây phải sửa mã theo văn bản (khi đó chi tiêu AI có thể vượt trần) hoặc dừng; chỗ hai bên có thể chờ nhau rồi một việc bị huỷ vẫn còn; màn hình đang xây dùng câu chưa được duyệt.
