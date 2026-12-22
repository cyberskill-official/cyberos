# Questions to Stephen of 2026-12-23 as shown (evidence for DEC-543 to DEC-546)

This file gives four questions exactly as Stephen saw them, with each option label and description, and his answer. The source is the coordinator session transcript of 2026-12-23: two AskUserQuestion calls, each with two questions. The times are +07 on 2026-12-23 (UTC on 2026-12-22 in the transcript). The text below is verbatim; nothing is translated or shortened. The answer to the first question is text that Stephen typed in place of an option label.

## AskUserQuestion toolu_01RmSBtAeyh3aP3pRBTzkvda: shown 00:56:24, answered 01:00:41 +07 (17:56:24 and 18:00:41 UTC)

### Question (Ba repo): DEC-543

Ba repo caveman, ponytail, i-have-adhd: mình đề xuất viết lại vài quy tắc bằng lời của mình, không cài repo nào. Bốn quy tắc cho SDD: (1) làm thay đổi nhỏ nhất mà vẫn đủ, không cắt bảo mật và kiểm tra; (2) mỗi lỗi review phải có tình huống cụ thể và hậu quả; (3) ghi sổ các chỗ làm tạm và khi nào phải nâng cấp; (4) báo cáo nêu phần chưa kiểm tra. Hai ý cho sản phẩm CyberOS: màn hình và mail mở đầu bằng việc cần làm; gói bàn giao cho agent bên ngoài kèm quy tắc (1). Bạn muốn làm thế nào?

Options:

- SDD ngay, CyberOS sau (Recommended): Bốn quy tắc SDD vào đợt D1, hai ý CyberOS để sau bản 1.0. Lợi: các agent dùng quy tắc sớm, không làm chậm bản 1.0. Hại: đợt D1 lớn thêm một chút; sản phẩm được cải thiện muộn hơn.
- Làm cả hai ngay: Lợi: quy trình và sản phẩm cùng được cải thiện sớm. Hại: phải có thêm một bản sửa đổi và một Gate 1, nên bản 1.0 ra chậm hơn.
- Để tất cả sau 1.0: Lợi: không thêm việc trước bản 1.0. Hại: các agent tiếp tục làm việc mà chưa có các quy tắc này trong phần còn lại của bản 1.0.

Answer: Làm cả hai ngay, nhưng tôi muốn kiểm tra thật kỹ lại để tránh bỏ sót những quy tắc hữu ích, dùng Fable high nếu cần thiết

### Question (Nâng cấp lỗi): DEC-544

Khi nâng cấp đã sửa cơ sở dữ liệu nhưng đưa ứng dụng mới lên bị lỗi, ứng dụng cũ vẫn chạy ở chế độ chỉ đọc. Hiện công cụ chẩn đoán gửi cho hỗ trợ chỉ cho thấy phía cơ sở dữ liệu, không nói ứng dụng nào đang chạy. Bạn muốn làm gì?

Options:

- Báo cáo nói rõ (Recommended): Báo cáo nâng cấp và công cụ chẩn đoán nói 'ứng dụng cũ đang chạy, cơ sở dữ liệu đã ở bản mới'. Lợi: hỗ trợ hiểu tình trạng ngay, không phải sửa cơ sở dữ liệu. Hại: chỉ đúng khi người vận hành còn giữ tệp báo cáo của lần nâng cấp đó.
- Ghi vào cơ sở dữ liệu: Lợi: thông tin nằm cùng dữ liệu, không phụ thuộc tệp báo cáo. Hại: cần thêm một thay đổi cơ sở dữ liệu, một bản sửa đổi văn bản và một lần duyệt Gate 1.
- Giữ như hiện tại: Đóng mục này với lý do: văn bản đã nói ứng dụng cũ tiếp tục chạy. Lợi: không thêm việc. Hại: hỗ trợ có thể hiểu nhầm bản đang chạy khi xử lý sự cố.

Answer: Báo cáo nói rõ (Recommended)

## AskUserQuestion toolu_01DFQWm8aajZYVNrfX7byPnc: shown 01:27:17, answered 01:29:32 +07 (18:27:17 and 18:29:32 UTC)

### Question (Plugin): DEC-545

Máy của bạn đang bật 211 plugin cho Claude Code. Đa số không liên quan tới CyberOS (quảng cáo, SAP, thanh toán...), nhưng mỗi phiên và mỗi agent phụ đều có thể phải đọc phần giới thiệu của chúng, và vài plugin còn chèn lời dặn trái với quy tắc của dự án. Đây có lẽ là chỗ tốn hạn mức nhiều nhất, nhưng mình chưa đo. Bạn có muốn tắt chúng riêng cho thư mục dự án này không?

Options:

- Tắt cho dự án này (Recommended): Chỉ giữ các plugin dự án cần; các dự án khác giữ nguyên. Lợi: đỡ tốn hạn mức, agent ít bị nhiễu. Hại: chỉ có tác dụng đầy đủ từ phiên mở lại; khi cần một plugin đã tắt thì phải bật lại.
- Giữ nguyên: Lợi: mọi plugin luôn sẵn sàng. Hại: tiếp tục tốn hạn mức và agent tiếp tục nhận lời dặn không liên quan.

Answer: Tắt cho dự án này (Recommended)

### Question (Chưa chạy): DEC-546

Khi agent bên ngoài trả kết quả về CyberOS, mỗi kiểm tra chỉ có ba giá trị: đạt, không đạt, không áp dụng. Agent không có cách nói thật là 'chưa chạy kiểm tra này'. Có nên thêm giá trị 'chưa chạy' không? (Dù bạn chọn gì, mình vẫn sửa lỗi mẫu kết quả và form nộp đang điền sẵn 'đạt'.)

Options:

- Thêm 'chưa chạy' (Recommended): Lợi: người duyệt thấy rõ kiểm tra nào chưa ai chạy; agent không phải chọn đại một giá trị sai. Hại: phải đổi định dạng tệp kết quả và cơ sở dữ liệu, và nằm trong Gate 1 của bản sửa đổi v0.36.
- Giữ ba giá trị: Lợi: không đổi cơ sở dữ liệu, làm xong sớm hơn. Hại: 'không áp dụng' và 'chưa chạy' tiếp tục bị gộp, người duyệt dễ bỏ sót kiểm tra chưa chạy.

Answer: Thêm 'chưa chạy' (Recommended)
