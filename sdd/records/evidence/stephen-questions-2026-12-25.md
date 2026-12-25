# Questions to Stephen of 2026-12-25 as shown (evidence for DEC-576 to DEC-578)

This file gives four questions exactly as Stephen saw them in one AskUserQuestion call of the coordinator session, with each option label and description, and his answer. Text is verbatim; nothing is translated or shortened. The answer to the second question is text that Stephen typed in place of an option label. The answer to the fourth question is a fact (the Vercel Production Branch), not a decision.

## AskUserQuestion toolu_01DeaWz96bJ5L5o1bBRBrMFH: shown 02:38:57, answered 02:41:47 +07 (19:38:57 and 19:41:47 UTC on 2026-12-24)

### Question (Test CI): DEC-576

Nhóm test ứng dụng trên GitHub hiện chạy trên một máy, giới hạn 15 phút. PR #736 đã bị dừng hai lần vì chạm giới hạn này, dù code không sai. Nên xử lý thế nào?

Options:

- Chia bốn máy (Recommended): Lợi: mỗi PR chờ ít hơn, còn nhiều chỗ khi số test tăng, hết cảnh phải bấm chạy lại. Hại: dùng nhiều máy cùng lúc hơn, thay quyết định cũ là chưa chia máy (DEC-182), và bạn phải chạy một lệnh để commit thay đổi workflow.
- Giữ một máy, 25 phút: Lợi: thay đổi nhỏ nhất, dễ hiểu. Hại: mỗi PR vẫn chờ lâu, số test tăng thì sẽ lại chạm giới hạn, và bạn vẫn phải commit một thay đổi workflow.

Answer: Chia bốn máy (Recommended)

### Question (Cảnh báo): DEC-577

CyberOS cần một cảnh báo tự động khi cài đặt bảo vệ của tổ chức trên GitHub bị thay đổi. Repo cyberos là công khai, nên ai cũng đọc được cảnh báo đặt ở đó. Đặt cảnh báo ở đâu?

Options:

- Repo riêng tư mới (Recommended): Lợi: cảnh báo ghi đủ chi tiết để xử lý ngay, người ngoài không đọc được. Hại: bạn phải tạo thêm một repo riêng tư và một khóa đọc cho nó.
- Trong cyberos, ghi tối thiểu: Lợi: không cần repo mới. Hại: chỉ ghi được loại và số lượng, bạn phải tự vào GitHub tìm chi tiết, và người ngoài vẫn biết là vừa có thay đổi.

Answer: lưu vào cyberos đầy đủ, tôi sẽ chuyển nó về private sau

### Question (GOD gửi): DEC-578

Ghi chú góp ý là văn bản được gửi từ hệ thống của khách hàng ra ngoài. Quyền GOD (AI làm thay bạn, có lúc không ai đọc trước) có được gửi ghi chú này không? Trước đó bạn đã chọn: chỉ người đã đăng nhập mới được gửi.

Options:

- Không cho gửi (Recommended): Lợi: khớp với lựa chọn trước của bạn, không có nội dung nào ra ngoài khi chưa có người đọc, nội dung đã viết sẵn. Hại: sửa một câu trong hiến chương để thêm ngoại lệ thứ ba cho quyền GOD; bạn sẽ thấy câu này khi duyệt v0.43.
- Cho, khi có người duyệt: Lợi: quyền GOD vẫn làm được việc này nếu một người đã đăng nhập duyệt từng lần. Hại: thêm văn bản, thêm một vòng review và một việc phải làm, và nội dung ghi chú nằm mãi trong hồ sơ GOD.

Answer: Không cho gửi (Recommended)

### Question (Vercel): no decision; a fact for the rename checklist

Trước khi đổi tên nhánh chính từ impl/first-wave thành main, cần biết Vercel đang đưa nhánh nào lên production (Vercel > dự án > Settings > Git > Production Branch). Ở đó đang ghi gì?

Options:

- impl/first-wave: Sau khi đổi tên trên GitHub, bạn cần đổi ngay mục này thành main, nếu không bản mới sẽ không lên production.
- main: Bạn không cần đổi gì trên Vercel sau khi đổi tên.
- Chưa xem: Việc đổi tên chờ tới khi bạn xem được mục này. Các việc khác vẫn tiếp tục.

Answer: impl/first-wave
