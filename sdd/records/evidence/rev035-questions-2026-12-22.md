# Revision v0.35 questions as shown to Stephen, 2026-12-22 (evidence for DEC-541)

This file gives the two questions of section 5 of revision v0.35 candidate 1 (sdd/plan/ops/revision-v0.35.md) exactly as Stephen saw them, with each option label and description, and the option he chose. The source is the coordinator session transcript of 2026-12-22: one AskUserQuestion call (tool use toolu_0192rKK4UUDJV7wjMgeettFL), shown at 23:57:30 +07 and answered at 23:59:04 +07 (16:57:30 and 16:59:04 UTC in the transcript). The text below is verbatim; nothing is translated or shortened.

One point of the first question is not true of the work queue as built: the queue gives the paused item and the blocked item only to the project approver, so a raiser does not see them under any group. DEC-541 and section 4 of the manifest state this reading.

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
