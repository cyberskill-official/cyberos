# Questions to Stephen of 2026-12-24 afternoon as shown (evidence for DEC-564 and DEC-565, provisional numbers)

This file gives three questions exactly as Stephen saw them in one AskUserQuestion call of the coordinator session, with each option label and description, and his answer. Text is verbatim; nothing is translated or shortened. A line break inside a question or an option description is shown here as a new paragraph for the question and as one space for an option. The answer to the first question is text that Stephen typed in place of an option label; it is a question back, not a choice, so no decision is recorded for it.

## AskUserQuestion toolu_01Cc3eMSmDL6Yhwrjk7H8UGn: shown 14:04:48, answered 14:38:41 +07 (07:04:48 and 07:38:41 UTC)

### Question (Staging): no decision; its option A was wrong, see the note below

Mỗi gói cần một lần chạy thử trên staging trước khi bạn duyệt Gate 2. Bảy gói đang bị chặn ở bước này: mọi lần cập nhật staging từ nay đều kèm phần giấy phép sử dụng (entitlement), và bạn đã quyết định không đưa phần đó lên staging cho tới khi công cụ cấp giấy phép của CyberSkill làm xong (DEC-513). Công cụ đó nằm ở repo khác và chưa xong. Riêng gói runner, bạn đã cho qua Gate 2 không cần staging.

Bạn muốn làm thế nào?

Options:

- Đưa lên, chưa cấp giấy phép (Recommended): Sửa DEC-513 chỉ cho staging: đưa lên nhưng không cài giấy phép và không bật việc tự tải giấy phép. Production vẫn bị chặn. Lợi: các gói được chạy thử trên cơ sở dữ liệu thật trước Gate 2, nên lỗi lộ ra sớm. Hại: chưa thử được hết trên staging, vì khi không có giấy phép, một module đã tắt sẽ không bật lại được; phần giấy phép đã lên thì không dễ gỡ xuống; bạn có thể phải cấp quyền truy cập staging.
- Gate 2 không cần staging: Làm như gói runner cho cả bảy gói; chạy staging một lần trước bản phát hành. Lợi: không gói nào phải chờ; giữ nguyên DEC-513. Hại: bạn duyệt bảy gói khi chúng chưa chạy trên staging; lỗi chỉ lộ ra muộn, ngay trước bản phát hành.
- Chờ công cụ giấy phép: Làm xong công cụ cấp giấy phép rồi mới lên staging. Lợi: giữ nguyên quyết định cũ; staging giống bản thật nhất và thử được hết. Hại: bảy Gate 2 phải chờ một việc ở repo khác.

Answer: repo khác là repo nào vậy?

### Question (Lỗi nhẹ): DEC-564 (provisional)

Quy tắc hiện nay: khi xin Gate 2 cho một gói, cả repo không còn lỗi nhẹ nào mở. Repo còn nhiều lỗi nhẹ cũ không thuộc gói đang xin duyệt. Với gói runner, bạn đã chọn chỉ sửa lỗi của chính gói đó (DEC-537).

Bảy gói còn lại thì sao?

Options:

- Chỉ lỗi của chính gói (Recommended): Lợi: gói nào xong thì xin Gate 2 ngay; giống cách đã làm với runner. Các lỗi cũ vẫn phải xong trước bản phát hành. Hại: lúc bạn duyệt, repo vẫn còn lỗi nhẹ cũ; các lỗi đó dồn lại ngay trước bản phát hành.
- Hết mọi lỗi trong repo: Lợi: lúc bạn duyệt, repo không còn lỗi nhẹ nào; không cần ghi ngoại lệ. Hại: bảy Gate 2 phải chờ cả đợt sửa lỗi cũ, kể cả lỗi không liên quan.

Answer: Hết mọi lỗi trong repo

### Question (GitHub): DEC-565 (provisional)

Còn một số việc chỉ bạn làm được trên GitHub: bật tự động merge, đổi tên nhánh chính thành main, thêm quy tắc cho repo .github, rồi trả lại cho agent quyền sửa workflow. Các việc này không chặn Gate 2 của gói nào.

Bạn muốn làm khi nào?

Options:

- Sau các Gate 2 (Recommended): Lợi: bạn chỉ phải tập trung vào Gate 2; việc đổi tên nhánh không làm hỏng các nhánh đang xây song song. Hại: trong lúc đó bạn vẫn phải tự commit mỗi thay đổi workflow; quyền vượt quy tắc đang có trên GitHub tồn tại lâu hơn.
- Làm ngay: Lợi: bạn sớm không phải tự commit workflow; PR tự merge sớm hơn. Hại: bạn có nhiều việc cùng lúc; đổi tên nhánh chạm rất nhiều file, nên các nhánh đang xây phải cập nhật lại.

Answer: Làm ngay

## Note on the first question (Staging)

The bad point of its option A was wrong. It said that without an entitlement file only a module that is switched off cannot be switched on again. By migration 0175 (entitlement_state, module_status) and docs/guide/operator.md section 15, without a file that verifies every module except the core is not entitled (state `missing`), so SDD itself is off and only the core runs. A staging run without a file therefore cannot test the packages. The coordinator corrects this to Stephen and asks again, with his question on the repository of the entitlement issuer answered.
