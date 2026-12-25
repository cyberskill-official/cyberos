# Questions to Stephen of 2026-12-25 as shown (evidence for DEC-576 to DEC-584)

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

## AskUserQuestion toolu_013eoSa9YgcPH5c47rtdUabV: shown 04:31:04, answered 09:19:28 +07 (21:31:04 UTC on 2026-12-24 and 02:19:28 UTC)

The question, the options and the answer are read from the coordinator session transcript.

### Question (Gate 1 v0.43): DEC-579, DEC-580

Gate 1 cho bản sửa đổi v0.43 (gói tại commit 9fa80c43e730ce4160997b87195ccbe55da80083; review độc lập: 0 lỗi nặng, 0 lỗi trung bình, 0 lỗi nhẹ). Bản này ghi các câu trả lời của bạn thành văn bản và sửa văn bản cho khớp với mã. Việc xây sau Gate 1 có đổi cơ sở dữ liệu. (1) Hiến chương đổi từ v0.16 sang v0.17, chỉ một câu của C-32; duyệt là bạn chấp nhận v0.17. Cũ: "The specification keeps two terms of the product outside a GOD act: the entitlement (D-070) and the cancel of a pending owner recovery (v0.16; DEC-427, DEC-429; D-082 of baseline v0.11)." Mới: "The specification keeps three terms of the product outside a GOD act: the entitlement (D-070), the cancel of a pending owner recovery (v0.16; DEC-427, DEC-429; D-082 of baseline v0.11) and the send of an improvement note (v0.17; DEC-578; D-082 of the next baseline delta)." Nghĩa là: quyền GOD không bao giờ gửi ghi chú góp ý. (2) Ghi chú góp ý: AI vẫn viết và xem trước; chỉ người đã đăng nhập tự bấm gửi trên trang web. (3) Cảnh báo tổ chức: bạn viết "lưu vào cyberos đầy đủ, tôi sẽ chuyển nó về private sau". Cách làm do chúng tôi đề ra: khi cyberos còn công khai, cảnh báo không đọc, không ghi và không tải lên gì. Vì vậy chưa có cảnh báo cho tới khi repo riêng tư, và repo phải riêng tư trước khi cấp quyền GOD. (4) Test ứng dụng chạy trên bốn máy. (5) Khi tắt kit: PR của người được miễn duyệt vẫn bị kiểm tra commit không phải của chính họ; bộ cài viết bốn file workflow. Văn bản ghi đúng điều mã đang làm, không đổi hành vi. (6) Một yêu cầu bạn đã từ chối chuyển thành "đã duyệt" khi sau đó bạn tự duyệt việc đó. (7) Kết nối AI từ xa (MCP): chỉ lưu khi có người duyệt. (8) Cài đặt: ba trường hợp (repo mới, repo có sẵn, repo đã cài một phần). Các giới hạn nằm ở phần "Hại" của lựa chọn Duyệt. Bạn có duyệt không?

Options:

- Duyệt (Recommended): Lợi: các câu trả lời của bạn thành văn bản; việc xây bắt đầu; hai việc còn nợ văn bản (test bốn máy, cảnh báo tổ chức) được đóng. Hại: (a) Chương trình đọc được ghi chú hoặc bản xem trước vẫn tự chép được nội dung ra ngoài; hệ thống không chặn được. (b) Kết nối AI từ xa chưa ai duyệt sẽ hết hạn sau 24 giờ. Tên ứng dụng có thể trông giống một tên thật, nên người duyệt phải xem cả tên và địa chỉ trên trang duyệt. (c) Tắt rồi bật lại SDD: không gửi bù thông báo cho thời gian tắt; lần đầu hệ thống xét lại một người sau khi bật, nó chỉ cập nhật số việc đang chờ của người đó, không gửi gì. (d) Chưa có cảnh báo tổ chức cho tới khi cyberos riêng tư. Trong lúc đó mỗi lần chạy kết thúc bình thường (xanh) với một dòng ghi chú, nhưng không kiểm tra gì. (e) Nếu sau này cyberos công khai lại, các cảnh báo cũ (tên thành viên, repo riêng, tên khách hàng) sẽ lộ; phải xoá hoặc chuyển chúng trước. (f) Quyền GOD không gửi được ghi chú; người giữ GOD tự gửi trên trang Ghi chú.
- Yêu cầu sửa: Lợi: bạn đổi một điểm trước khi xây. Hại: thêm một vòng soạn và review; các Gate 2 còn lại phải chờ.
- Từ chối: Lợi: hiến chương giữ v0.16. Hại: văn bản trái với câu trả lời của bạn và với mã; việc xây không bắt đầu.

Answer: Duyệt (Recommended)

## AskUserQuestion toolu_01B2odt57grazAbMpktvZ4LK: shown 09:20:53, answered 09:26:10 +07 (02:20:53 and 02:26:10 UTC)

Four questions of one call, read from the coordinator session transcript.

### Question (Trách nhiệm): DEC-581

Một AI giữ quyền GOD có thể cấp quyền GOD cho một AI khác, và AI thứ hai có thể tự làm việc khi không có ai theo dõi. Mỗi việc như vậy ghi tên một người chịu trách nhiệm. Hiện nay hệ thống ghi tên AI thứ nhất, kể cả khi AI đó đã bị thu quyền. Nên ghi tên ai?

Options:

- Người đã duyệt cấp quyền (Recommended): Lợi: mỗi việc của AI luôn có một người thật chịu trách nhiệm; khi một người cấp quyền trực tiếp thì không có gì đổi. Hại: một người có thể chịu trách nhiệm cho việc của một AI mà họ không cấp quyền trực tiếp; cần sửa một chỗ trong cơ sở dữ liệu.
- Giữ tên AI đã cấp quyền: Lợi: không phải sửa mã; hồ sơ ghi đúng ai đã cấp quyền. Hại: hồ sơ có thể ghi một AI là bên chịu trách nhiệm, và AI đó có thể đã ngừng dùng, nên không còn ai để hỏi.

Answer: Người đã duyệt cấp quyền (Recommended)

### Question (GOD-02): DEC-582

Gói GOD-02 (quyền GOD) cần hai lời cảnh báo trước khi duyệt một việc của GOD: việc này có thể khóa bạn khỏi hệ thống, và việc này có thể xóa một phần lịch sử. Hai lời này thuộc một việc của gói GOD-03, chưa làm. Hiện một việc có thể khóa bạn vẫn chạy được mà không có cảnh báo. Xin duyệt Gate 2 của GOD-02 khi nào?

Options:

- Sau khi có hai cảnh báo (Recommended): Lợi: bạn duyệt GOD-02 đầy đủ, và cảnh báo có trước khi bạn duyệt. Hại: GOD-02 chờ thêm một việc của GOD-03.
- Ngay, ghi rõ phần thiếu: Lợi: GOD-02 được duyệt sớm hơn. Hại: bạn duyệt một gói còn thiếu cảnh báo; phần đó chỉ được xét khi duyệt GOD-03.
- Cùng lúc với GOD-03: Lợi: một lần duyệt cho cả hai. Hại: lần duyệt muộn nhất và lớn nhất; GOD-02 chờ cả gói GOD-03.

Answer: Sau khi có hai cảnh báo (Recommended)

### Question (Báo GOD): DEC-583

Một AI được bạn cho phép có thể tự dùng quyền GOD lúc không có ai theo dõi, ví dụ một việc chạy theo lịch. Hiện nay không ai được báo lúc đó; bạn chỉ thấy khi tự mở trang GOD. Có nên báo không?

Options:

- Gửi email ngắn (Recommended): Email cho người chịu trách nhiệm và cho bạn, chỉ có số việc đã chạy và đường dẫn tới trang GOD. Lợi: bạn biết trong khoảng 15 phút, và email không chứa chi tiết nên không lộ nội dung. Hại: thêm email; người đã tắt email thông báo sẽ không nhận; thêm một phần việc phải làm.
- Chỉ hiện số đếm trong ứng dụng: Lợi: không có email, không có gì đi ra ngoài. Hại: bạn chỉ biết khi mở ứng dụng.
- Không báo: Lợi: không phải làm gì. Hại: một việc chạy một mình có thể không ai thấy trong nhiều ngày.

Answer: Gửi email ngắn (Recommended)

### Question (Ngừng quyền): DEC-584

Khi quyền GOD được dùng để ngừng quyền truy cập của một người hoặc một AI, quyền GOD của họ đã kết thúc (vừa sửa). Nhưng chỗ trong dự án, thiết bị đã ghép và khóa AI của họ vẫn nằm trong hệ thống, và dùng lại được nếu sau này họ được nhận lại. Cách ngừng thông thường thì kết thúc tất cả. Văn bản hiện có hai câu trái nhau. Chọn cách nào?

Options:

- Kết thúc tất cả (Recommended): Lợi: hai cách ngừng cho cùng một kết quả; người đã nghỉ không còn quyền cũ nào tự sống lại. Hại: nếu dùng GOD ngừng nhầm một người, phải thêm lại họ vào dự án, ghép lại thiết bị và nhập lại khóa AI.
- Chỉ kết thúc quyền GOD: Lợi: sửa lỗi ngừng nhầm rất nhanh, mọi thứ trở lại như cũ. Hại: một người được nhận lại có ngay quyền dự án và thiết bị cũ mà không ai duyệt lại.

Answer: Kết thúc tất cả (Recommended)
