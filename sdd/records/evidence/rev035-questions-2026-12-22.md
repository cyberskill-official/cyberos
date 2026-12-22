# Revision v0.35 questions as shown to Stephen, 2026-12-22 (evidence for DEC-541 and DEC-542)

This file gives the two questions of section 5 of revision v0.35 candidate 1 (sdd/plan/ops/revision-v0.35.md) exactly as Stephen saw them, with each option label and description, and the option he chose. The source is the coordinator session transcript of 2026-12-22: one AskUserQuestion call (tool use toolu_0192rKK4UUDJV7wjMgeettFL), shown at 23:57:30 +07 and answered at 23:59:04 +07 (16:57:30 and 16:59:04 UTC in the transcript). The text below is verbatim; nothing is translated or shortened.

## Question 1 (Việc tạm dừng): pr566-review-lows L3

Bản sửa đổi v0.35, câu 1/2. Khi một gói bị tạm dừng hoặc một việc bị chặn, người phải xử lý (người duyệt dự án, hoặc người nêu vấn đề) hiện chỉ thấy nó ở mục 'để bạn biết', không ở mục 'Đến lượt bạn'. Vì vậy họ dễ bỏ sót việc của chính mình. Bạn muốn hiện nó ở đâu?

Options:

- Đến lượt bạn (Recommended): Lợi: người cần làm thấy ngay việc của mình; đúng với định nghĩa 'Đến lượt bạn' trong đặc tả. Hại: phải sửa một yêu cầu trong đặc tả và màn hình My work.
- Giữ như hiện nay: Lợi: không tốn công. Hại: việc của người duyệt vẫn nằm ngoài 'Đến lượt bạn', dễ bị bỏ sót.

Answer: Đến lượt bạn (Recommended)

## Question 2 (Giới hạn thử): sm-batch-a-review-lows H1

Bản sửa đổi v0.35, câu 2/2. Khi một việc AI liên tục báo lỗi, máy trạm nhận lại nó khoảng mỗi phút một lần, cho đến khi việc hết hạn (tối đa 10 phút). Hiện không có giới hạn số lần thử. Bạn muốn làm gì?

Options:

- Giữ hạn 10 phút (Recommended): Lợi: không đổi gì; thời gian lãng phí đã có giới hạn. Hại: một việc hỏng có thể chạy lại khoảng 10 lần, tốn máy và có thể tốn lượt gọi AI.
- Giới hạn số lần thử: Ví dụ dừng sau 3 lần. Lợi: dừng sớm hơn, đỡ tốn máy và lượt gọi AI. Hại: thêm một kết quả mới vào đặc tả và một migration bạn đẩy lên từng cơ sở dữ liệu.

Answer: Giữ hạn 10 phút (Recommended)

## Gate 1 of revision v0.35: shown 2026-12-23 00:38:41, answered 00:40:24 +07

The source is the same coordinator session transcript: one AskUserQuestion call (tool use toolu_012UKCcmsZYLeMSCymNt3o4J), shown at 00:38:41 +07 and answered at 00:40:24 +07 on 2026-12-23 (17:38:41 and 17:40:24 UTC on 2026-12-22 in the transcript). The text below is verbatim. The verdict is DEC-542.

### Question (Gate 1 v0.35)

Gate 1 cho bản sửa đổi v0.35 (gói tại commit bc0378e51, đã review độc lập 0/0/0, chế độ một người như các lần Gate 1 trước). Bản này chỉ sửa câu chữ:

1. Ghi các quyết định bạn đã chọn: mốc mới để đóng sự cố sổ nhật ký; nguồn gốc kho nhập lại là lời khai của S; giá trị mail đọc từ tệp cấu hình hoặc môi trường; không ghi số phiên bản đã cài.
2. Gói tạm dừng và việc bị chặn hiện ở 'Đến lượt bạn' của người duyệt dự án. Người nêu vấn đề vẫn không thấy hai loại việc này (câu hỏi trước của mình đã nói sai là họ đang thấy).
3. Sửa bốn chỗ văn bản chưa khớp với mã đang chạy: đường dẫn tệp của trình cài đặt, số mục trích dẫn, cách kết thúc yêu cầu AI khi báo lỗi hoặc khóa có vấn đề, nơi đọc trạng thái bật/tắt module.

Bạn có duyệt không?

Options:

- Duyệt (Recommended): Lợi: văn bản đúng với mã và với quyết định của bạn; được làm tiếp migration mốc mới và màn hình 'Đến lượt bạn'. Hại: số việc 'Đến lượt bạn' và số trong mail báo của người duyệt sẽ tăng; migration mốc mới sau này cần bạn đẩy lên từng cơ sở dữ liệu.
- Chưa duyệt: Lợi: văn bản hiện hành giữ nguyên để bạn xem kỹ hơn. Hại: văn bản vẫn lệch với mã; migration mốc mới và màn hình 'Đến lượt bạn' phải chờ.

Answer: Duyệt (Recommended)
