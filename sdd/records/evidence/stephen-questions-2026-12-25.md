# Questions to Stephen of 2026-12-25 as shown (evidence for DEC-576 to DEC-593)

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

## AskUserQuestion toolu_01Sf4MYWbnpTX7c6gDxwtGsY: shown 12:16:28, answered 12:29:25 +07 (05:16:28 and 05:29:25 UTC)

The Gate 1 of revision v0.44: four questions of one call, read from the coordinator session transcript.

### Question (G1 báo GOD): DEC-585

Gate 1 cho bản sửa đổi v0.44 (gói tại commit b6be986bf0e8b95a2a1c5b1e2f6fc9ee4af19b21; review độc lập: 0 lỗi nặng, 0 lỗi trung bình, 0 lỗi nhẹ), phần 1/4: báo việc GOD và người chịu trách nhiệm. Bản này ghi bốn câu trả lời sáng nay của bạn và sửa văn bản theo lần kiểm tra quyền GOD; việc xây đổi cơ sở dữ liệu. (1) Việc một AI tự làm bằng quyền GOD luôn ghi tên người đã duyệt cấp quyền; nếu đó là AI thì lần ngược tới một người thật, kể cả lần cấp đã có. (2) Gate 2 của GOD-02 chờ hai cảnh báo và các việc xây mới của bản này. (3) Khi một AI tự dùng quyền GOD, người chịu trách nhiệm và bạn nhận email ngắn (tối đa một email mỗi giờ): số việc, và đường dẫn tới trang GOD nếu người nhận mở được trang đó. Email không gửi khi người nhận tắt email thông báo, khi cài đặt email chưa xác minh, hoặc khi SDD tắt. Một AI giữ quyền GOD tự làm được cả ba việc đó, và cũng đổi được địa chỉ email của bạn để email đi nơi khác. Phần chúng tôi thêm, ngoài câu trả lời của bạn: cứ 15 phút, hệ thống đếm mọi việc AI tự làm bằng quyền GOD và báo số đó cho người vận hành, dù email ở trạng thái nào. Lời báo vào nhật ký máy chủ, và vào webhook nếu người vận hành đã cài. Phần này không thêm giới hạn nào cho quyền GOD. (4) Bạn hủy được việc GOD đang chờ của người đã mất quyền (trước đây nó kẹt). (5) Mỗi mục trong lịch sử GOD giữ dự án của nó, nên thành viên dự án vẫn đọc được khi việc gốc bị xóa. (6) Cảnh báo "xóa một phần lịch sử" nay cũng hiện khi một việc GOD sửa đè hoặc xóa trắng một giá trị trong lịch sử đó. Bạn có duyệt phần này không?

Options:

- Duyệt (Recommended): Lợi: văn bản khớp với câu trả lời của bạn; mỗi việc của AI có một người thật chịu trách nhiệm; người vận hành luôn biết số việc AI tự làm, kể cả khi email bị tắt; việc kẹt có lối ra. Hại: một người có thể chịu trách nhiệm cho một AI họ không trực tiếp cấp quyền; GOD-02 chờ thêm việc xây; người vận hành nhận lời báo cả cho việc đã có email, một việc có thể được báo hai lần, và không được báo nếu lần đếm lỡ hai lần chạy liền; chưa cài webhook thì lời báo chỉ nằm trong nhật ký máy chủ; việc xây đổi cơ sở dữ liệu.
- Từ chối: Lợi: văn bản giữ như v0.43. Hại: văn bản trái với câu trả lời của bạn; việc GOD đang chờ của người mất quyền vẫn kẹt; một AI có thể tắt email báo mà không ai biết; việc xây không bắt đầu.

Answer: Duyệt (Recommended)

### Question (G1 ngừng): DEC-585

Gate 1 cho bản sửa đổi v0.44, phần 2/4: ngừng quyền truy cập và chuyển quyền chủ sở hữu (cùng gói và cùng review với câu trước). (1) Khi quyền GOD được dùng để ngừng quyền truy cập của một người hoặc một AI, mọi thứ kết thúc giống cách ngừng thông thường; ngoài ra vai trò người duyệt dự án và người duyệt bằng chứng cũng kết thúc. Cách ngừng thông thường từ chối ngừng một người đang là người duyệt; phần kết thúc vai trò là cách chúng tôi hiểu lựa chọn "Kết thúc tất cả" của bạn. Ngừng nhầm một người: thêm lại vào dự án, giao lại vai trò, ghép lại thiết bị, nhập lại khóa AI. Ngừng nhầm một AI: cấp thông tin đăng nhập mới. Nếu chính bạn bị ngừng, khôi phục chủ sở hữu không trả lại những thứ đó. (2) Chuyển quyền chủ sở hữu: hôm nay người chủ cũ vẫn giữ quyền GOD sau khi chuyển. Nay, nếu người chủ cũ đã bị ngừng quyền truy cập, hoặc là một AI đã bị ngừng, thì họ không giữ quyền GOD; việc chuyển vẫn thực hiện, và kết quả ghi lý do. Nếu sau này họ được nhận lại, họ không tự có lại quyền GOD; phải cấp lại. (3) Nếu người chủ cũ là một AI chưa có văn bản rủi ro thường trực (văn bản AI phải có để giữ quyền GOD), việc chuyển vẫn bị từ chối như hôm nay; lối ra là cấp quyền kèm văn bản đó trước, hoặc khôi phục chủ sở hữu. (4) Câu "người chủ cũ giữ quyền GOD" nằm trong văn bản nền đã duyệt; lần cập nhật văn bản nền kế tiếp sẽ ghi hai trường hợp ở (2), và hồ sơ giữ một mục mở cho việc đó. Bạn có duyệt phần này không?

Options:

- Duyệt (Recommended): Lợi: hai cách ngừng cho cùng một kết quả; người đã nghỉ không còn quyền cũ nào tự sống lại, kể cả quyền GOD sau khi chuyển chủ sở hữu. Hại: ngừng nhầm phải làm lại từng phần, kể cả giao lại vai trò người duyệt; người chủ cũ đã nghỉ không còn quyền GOD sau khi chuyển; văn bản nền chờ một lần cập nhật sau.
- Từ chối: Lợi: văn bản giữ như v0.43. Hại: vai trò người duyệt và quyền GOD của người đã nghỉ có thể tự sống lại khi họ được nhận lại; việc xây không bắt đầu.

Answer: Duyệt (Recommended)

### Question (G1 cập nhật): DEC-585

Gate 1 cho bản sửa đổi v0.44, phần 3/4: kiểm tra cập nhật (cùng gói và cùng review). (1) Để báo "có bản mới", ứng dụng phải biết bản của chính nó. Trước đây (DEC-540) bạn chọn không ghi số bản vào cơ sở dữ liệu, để tránh một thay đổi cơ sở dữ liệu. Nay trình cài đặt ghi tên bản vào cấu hình máy chủ mỗi lần cài hoặc nâng cấp; cơ sở dữ liệu vẫn không ghi số bản. Nếu thiếu giá trị đó, màn hình chỉ hiện bản mới nhất và nói rằng không biết bản đang cài, không đoán. (2) Cài đặt của chính bạn (CyberSkill) được đưa lên từ GitHub qua Vercel, không qua trình cài đặt, nên không có giá trị đó: tab Bảo trì của bạn sẽ hiện rằng nó không biết bản đang cài. (3) Việc kiểm tra chạy mỗi ngày một lần ở phía máy chủ, khi bạn đã bật nó, và lưu kết quả lần gần nhất vào một bảng nhỏ mới. Trang Bảo trì chỉ đọc kết quả đã lưu, nên không bao giờ chậm vì nơi phát hành chậm. Nếu một lần kiểm tra lỗi, trang vẫn hiện kết quả tốt gần nhất, kèm giờ và lỗi. Khi bạn tắt kiểm tra, kết quả đã lưu bị xóa và không gì được gửi đi, kể cả khi một lần kiểm tra đang chạy dở. Bạn có duyệt phần kiểm tra cập nhật không?

Options:

- Duyệt (Recommended): Lợi: thông báo bản mới có cơ sở chắc chắn; trang Bảo trì luôn mở nhanh; cơ sở dữ liệu không ghi số bản. Hại: thêm một việc chạy hằng ngày và một bảng nhỏ (một thay đổi cơ sở dữ liệu); cài đặt của chính bạn, và mọi cài đặt không qua trình cài đặt, sẽ nói rằng không biết bản đang cài.
- Từ chối: Lợi: văn bản giữ như cũ. Hại: văn bản tự mâu thuẫn (cần biết bản đang cài nhưng không ghi ở đâu); việc xây T-ENT01-04 dừng.

Answer: Duyệt (Recommended)

### Question (G1 khóa AI): DEC-585, DEC-586

Gate 1 cho bản sửa đổi v0.44, phần 4/4: khóa AI, kèm hiến chương v0.18 (cùng gói và cùng review). (1) Một lỗi thật: khi một việc GOD lưu hoặc sửa khóa AI, khóa (dạng đã mã hóa, hoặc khóa thật nếu ai đó gõ nhầm) bị chép vào hồ sơ GOD, nhật ký yêu cầu và bản sao lưu, và hồ sơ GOD không xóa được. Bản này chặn việc đó: một việc GOD có khóa trong dữ liệu nhập bị từ chối trước khi ghi bất cứ gì, và lời từ chối không lặp lại khóa. Các ô chứa khóa luôn bị chặn; một khóa thật có dạng nhà cung cấp đã khai bị chặn ở mức cố gắng; khóa gõ vào ô chữ tự do (lý do, ghi chú) không được kiểm tra. Các ô chỉ chứa mã băm của một bí mật chỉ nhận đúng dạng mã băm, nên một bí mật dán nhầm vào đó cũng bị chặn. Một việc như vậy đã đề xuất từ trước sẽ hiện "không còn dùng được", kèm lý do. (2) Đây là một giới hạn mới cho quyền GOD, nên hiến chương đổi từ v0.17 sang v0.18, chỉ một câu của C-32. Câu mới: "The specification keeps four terms of the product outside a GOD act: the entitlement (D-070), the cancel of a pending owner recovery (v0.16; DEC-427, DEC-429; D-082 of baseline v0.11), the send of an improvement note (v0.17; DEC-578; D-082 of the next baseline delta) and a secret value in the inputs of a GOD act (v0.18; revision v0.44; D-082 of the next baseline delta)." Duyệt là bạn chấp nhận v0.18. (3) Khóa chỉ được lưu ở trang khóa, bởi người được phép: bạn cho khóa của tổ chức, mỗi thành viên cho khóa của mình. GOD vẫn xóa được khóa. Khi bạn không đăng nhập được, không ai thay được khóa của tổ chức cho tới khi khôi phục chủ sở hữu; GOD chỉ xóa được. (4) Sau khi khôi phục bản sao lưu, người vận hành xóa khóa AI trên bản khôi phục trước khi mở lại ứng dụng; lệnh chạy được cả khi khôi phục chưa xong. (5) Production chưa có khóa thật nào; staging chỉ có khóa thử. Sau khi xây, một lệnh chỉ đọc chạy trên staging và production, liệt kê các bản chép cũ trong cơ sở dữ liệu và không in khóa; các bản sao lưu và bản xuất cũ vẫn giữ bản chép của chúng. Bạn có duyệt phần này không?

Options:

- Duyệt (Recommended): Lợi: không khóa AI nào bị chép vào nơi không xóa được; đúng quy tắc khóa không bao giờ bị sao chép. Hại: quyền GOD mất một việc (lưu hay sửa khóa AI) và hiến chương thêm một giới hạn; khi bạn không đăng nhập được, không ai thay được khóa của tổ chức; khóa gõ vào ô chữ tự do không bị bắt; bản chép cũ trên staging và trong bản sao lưu cũ vẫn còn (chỉ là khóa thử).
- Từ chối: Lợi: quyền GOD và hiến chương giữ nguyên. Hại: một khóa thật có thể bị chép mãi vào hồ sơ GOD và bản sao lưu; việc xây phần khóa không bắt đầu.

Answer: Duyệt (Recommended)

## AskUserQuestion toolu_01GzDTBcLbMdWSPf69bZTvpY: shown 12:30:35, answered 12:31:01 +07 (05:30:35 and 05:31:01 UTC)

Three questions of one call, read from the coordinator session transcript.

### Question (Test staging): DEC-587

Sau khi đưa 66 thay đổi cơ sở dữ liệu lên staging, cần chạy toàn bộ test trên staging một lần. Quy tắc đang ghi là bạn chạy, nhưng các lần gần đây mình đã chạy trong phiên của bạn. Từ nay ai chạy?

Options:

- Mình chạy, báo bạn (Recommended): Lợi: bạn không phải làm gì; mỗi gói đi tiếp ngay khi sẵn sàng. Hại: máy của bạn bận khoảng 75 phút mỗi lần; phải sửa một dòng trong quy tắc cho đúng thực tế.
- Bạn tự chạy: Lợi: quy tắc giữ nguyên; bạn thấy kết quả đầu tiên. Hại: mỗi Gate 2 còn lại phải chờ bạn chạy xong.

Answer: Mình chạy, báo bạn (Recommended)

### Question (Sao lưu): DEC-588

Sau lần đưa lên này, staging không quay lại bản cũ được. Staging chỉ có dữ liệu thử, và cả 66 thay đổi đã chạy thử trên bản sao ở máy, không lỗi. Bạn có chấp nhận không sao lưu trước không?

Options:

- Không cần sao lưu (Recommended): Lợi: không thêm việc; làm được ngay khi công cụ kiểm soát qua review. Hại: nếu staging hỏng không sửa được, bạn phải tạo một cơ sở dữ liệu thử mới trong Supabase và đưa lại địa chỉ.
- Sao lưu trước: Lợi: sau này vẫn đọc lại được dữ liệu thử cũ. Hại: cần một công cụ mới, phải review riêng, và việc đưa lên phải chờ; bản sao lưu cũng chỉ giữ dữ liệu thử.

Answer: Không cần sao lưu (Recommended)

### Question (Gửi góp ý): DEC-589

Khi repo cyberos chuyển sang riêng tư, khách hàng không mở được issue ở đó nữa. Hiện nay ghi chú góp ý về một module được gửi bằng một issue điền sẵn trên repo cyberos, hoặc bằng một file xuất ra. Sau khi cyberos riêng tư, khách hàng gửi góp ý bằng cách nào?

Options:

- File xuất, gửi qua email (Recommended): Lợi: phần xuất file đã xây xong; góp ý không công khai; không cần repo hay dịch vụ mới; đổi sang cách khác được khi có khách trả phí. Hại: khách phải tự gửi email; CyberSkill tự nhập góp ý vào hồ sơ; khách không thấy góp ý được xử lý tới đâu; cần một địa chỉ email nhận góp ý.
- Repo công khai chỉ nhận góp ý: Lợi: khách mở issue bằng một lần bấm như hôm nay và thấy tiến độ. Hại: mọi góp ý đều công khai; khách cần tài khoản GitHub; thêm một repo phải theo dõi.
- Cho khách vào repo riêng tư: Lợi: cách gửi giữ như hôm nay. Hại: khách đọc được toàn bộ mã nguồn CyberOS, trái với quyết định trước đây của bạn; phải quản lý quyền của từng khách.
- Trang web nhận góp ý riêng: Lợi: khách không cần GitHub; góp ý riêng tư; có thể báo tiến độ. Hại: phải xây, vận hành và bảo vệ một dịch vụ mới, ngoài phạm vi SDD hiện nay nên SDD xong chậm hơn.

Answer: File xuất, gửi qua email (Recommended)

## AskUserQuestion toolu_01NSbBvVX5tWok5STV4t6xjY: shown 13:39:29, answered 14:03:20 +07 (06:39:29 and 07:03:20 UTC)

Four questions of one call, read from the coordinator session transcript. The first question begins with a paragraph on pull request 740 that the coordinator added; it is part of the text as shown.

### Question (G1 góp ý): DEC-590

PR #740 đã xanh và review sạch lỗi: bạn approve được trên GitHub, tại https://github.com/cyberskill-official/cyberos/pull/740 (commit 3784844f5).

Gate 1 cho bản sửa đổi v0.45 (gói tại commit c8f2be94ab6c9f841f084b2d37fcb13a8082c5fd; review độc lập: 0 lỗi nặng, 0 lỗi trung bình, 0 lỗi nhẹ), phần 1/2: ghi chú góp ý và cảnh báo tổ chức. Việc xây của phần này không đổi cơ sở dữ liệu. (1) Văn bản ghi đúng điều ứng dụng đang làm: khi xem một ghi chú có lộ nội dung dự án không, ứng dụng chỉ so với các dự án mà ghi chú nêu tên và người viết đọc được, nên một dòng chép từ dự án khác không bị báo. Ứng dụng coi mọi file là nội dung dự án, kể cả file của chính module, nên đôi khi báo thừa. (2) Theo câu trả lời của bạn (DEC-589): khi repo gốc của module riêng tư, nút gửi cho ra file xuất và địa chỉ email nhận góp ý. Phần này là đề xuất của chúng tôi, bạn chưa quyết: địa chỉ đó do bạn đặt khi phát hành và khi cài đặt, không ghi trong repo. Chưa có địa chỉ thì hệ thống bảo khách hỏi người vận hành. (3) Cảnh báo tổ chức dùng khóa chỉ đọc, nên không thấy hết. Bộ quy tắc không áp dụng cho repo nào nó đọc được thì nó không thấy, và bộ quy tắc đang tắt có thể không thấy. Khi một bộ quy tắc biến khỏi lần đọc (bị xóa, bị tắt hoặc thôi áp dụng), cảnh báo vẫn báo. Nó không đọc được danh sách được phép bỏ qua quy tắc: nó chỉ báo một bộ quy tắc "đã đổi" khi GitHub ghi giờ sửa mới. Nếu đổi danh sách đó mà GitHub không ghi giờ mới, cảnh báo không thấy. Lần thử khóa của bạn trước khi cấp quyền sẽ cho biết. Bạn có duyệt phần này không?

Options:

- Duyệt (Recommended): Lợi: văn bản khớp với mã; khách vẫn gửi được góp ý khi repo riêng tư; địa chỉ email không nằm trong repo, kể cả khi repo còn công khai; ai đọc văn bản cũng biết cảnh báo không thấy gì. Hại: khách phải tự gửi email và không thấy tiến độ; bạn đặt địa chỉ ở mỗi bản phát hành và mỗi lần cài đặt; cảnh báo vẫn có thể bỏ sót một thay đổi danh sách được phép bỏ qua quy tắc.
- Duyệt, ghi địa chỉ trong repo: Lợi: địa chỉ nằm một chỗ, ít việc cấu hình hơn. Hại: khi repo còn công khai, ai cũng đọc được địa chỉ và có thể gửi thư rác tới đó; đổi địa chỉ cần một commit; chúng tôi phải viết lại mục này trước khi xây.
- Từ chối: Lợi: văn bản giữ như v0.44. Hại: văn bản vẫn khác mã; khi cyberos riêng tư, khách chỉ có file xuất mà không biết gửi tới đâu; văn bản vẫn hứa cảnh báo thấy mọi thay đổi, điều nó không làm được.


Answer: Duyệt (Recommended)

### Question (G1 mục mở): DEC-590

Gate 1 cho bản sửa đổi v0.45 (cùng gói c8f2be94ab6c9f841f084b2d37fcb13a8082c5fd), phần 2/2: ba mục mở cũ. (1) Hộp duyệt: hôm nay ứng dụng chỉ nhận ra hiến chương ở chỗ cũ sdd/constitution.md; bản v0.43 hứa thêm docs/constitution.md nhưng chưa xây. Quy tắc mới, một câu thay cho danh sách đường dẫn: mọi file tên constitution.md (chữ hoa hay thường như nhau), ở thư mục nào cũng vậy, là hiến chương, và yêu cầu đổi file đó luôn đến bạn. Bộ công cụ SDD từ chối cấu hình của một dự án không có file nào tên như vậy trong danh sách văn bản đã duyệt. Thứ tự trong danh sách không có nghĩa gì; chỉ dự án không có file constitution.md trong danh sách phải sửa. Hai trường hợp vẫn đến người duyệt của dự án: yêu cầu nêu thư mục chứa hiến chương thay vì nêu file, và dự án dùng bộ công cụ cũ hơn. Việc xây có một thay đổi cơ sở dữ liệu nhỏ, và vì nó đổi phần quyết định ai duyệt, PR đó cần bạn duyệt. (2) Văn bản ghi rõ điều mã đang làm: mỗi bảng có bộ kiểm tra riêng quyết định ai được ghi vào; bảng việc GOD chỉ nhận bản khôi phục khi có đủ dấu, vai trò chủ sở hữu và tên trong danh sách. Không đổi mã. (3) Khi một việc GOD bỏ qua lỗi "khóa AI không hợp lệ" (hoặc "AI tạm dừng", "hồ sơ AI không dùng được"), yêu cầu AI vẫn bị từ chối lúc gửi đi. Lời báo rủi ro trước khi duyệt việc GOD đó sẽ nói rõ điều này, để người duyệt không tưởng việc đó có tác dụng. Bạn có duyệt phần này không?

Options:

- Duyệt (Recommended): Lợi: thay đổi tới file hiến chương đến bạn, file đặt ở thư mục nào cũng vậy; ba mục mở đóng lại; người duyệt việc GOD thấy đúng hậu quả. Hại: hai trường hợp nêu trên vẫn đến người duyệt của dự án; một file tên constitution.md mà không phải hiến chương (ví dụ bản chuyển sang Spec Kit) cũng đến bạn, thêm việc duyệt; một dự án đang đặt hiến chương ở file tên khác phải đổi tên file; thêm một PR cần bạn duyệt.
- Từ chối: Lợi: không thêm việc xây và không thêm PR cần bạn duyệt. Hại: dự án đặt hiến chương ở chỗ khác vẫn có thể gửi yêu cầu đổi hiến chương tới người duyệt của dự án thay vì bạn; lời báo rủi ro của việc GOD vẫn thiếu; ba mục mở vẫn mở.


Answer: Duyệt (Recommended)

### Question (Baseline): DEC-591

Chấp nhận baseline v0.12 (SHA-256 e32ec6de538d8f305a8ddc376947a843320e62a44d96019d401c6ca3d1a45523, 481.846 byte; review độc lập: 0 lỗi nặng, 0 lỗi trung bình, 0 lỗi nhẹ). Baseline là văn bản gốc của sản phẩm; chấp nhận nó không phải Gate 1 và không cho phép xây gì. Bản này chỉ thêm ba câu, không bỏ câu nào. (1) D-065: khi chuyển vai trò chủ sở hữu, nếu người chủ cũ không còn được nhận vào hoặc là một AI đã ngừng, người đó không giữ quyền GOD. Việc chuyển vẫn diễn ra vì đó là lối ra. Được nhận lại sau này không trả lại quyền GOD; chỉ một lần cấp mới trả lại. Bạn đã duyệt điều này ở Gate 1 v0.44, câu 2. (2) D-082: thêm hai điều quyền GOD không làm được: gửi ghi chú góp ý (chỉ người đã đăng nhập tự bấm gửi, DEC-578), và đưa một giá trị bí mật vào việc GOD (hiến chương v0.18): việc đó bị từ chối trước khi ghi gì khi giá trị nằm ở một ô đã khai báo là bí mật; một khóa gõ vào ô chữ tự do thì không bị bắt. (3) R-74: cảnh báo tổ chức dùng khóa chỉ đọc. Bộ quy tắc không áp dụng cho repo nào nó đọc được thì nó không thấy, bộ quy tắc đang tắt có thể không thấy, và khi một bộ quy tắc biến khỏi lần đọc thì cảnh báo vẫn báo. Nó thấy một thay đổi danh sách được phép bỏ qua quy tắc chỉ khi GitHub ghi giờ sửa mới; nếu không, không ai được báo về thay đổi đó. Câu này đúng dù lần thử khóa của bạn cho kết quả nào, nên không cần chờ lần thử. Bạn có chấp nhận không?

Options:

- Chấp nhận (Recommended): Lợi: baseline khớp với hiến chương v0.18 và các bản sửa đổi đã duyệt; ba mục mở về baseline đóng lại; rủi ro của cảnh báo được ghi đúng mức. Hại: baseline ghi thành văn một giới hạn của cảnh báo mà hiện chưa có cách khắc phục; một khóa gõ vào ô chữ tự do của việc GOD vẫn không bị bắt; quyền GOD có thêm hai điều không làm được.
- Chưa chấp nhận: Lợi: baseline giữ như v0.11. Hại: hiến chương và đặc tả trỏ tới một baseline chưa có; ba mục mở còn mở; R-74 nói ít hơn điều cảnh báo thật sự thấy.


Answer: Chấp nhận (Recommended)

### Question (Máy ghép): DEC-592

Thiết bị ghép là một máy hoặc một ứng dụng AI (ví dụ một trợ lý qua MCP từ xa) mà bạn đã cho đăng nhập thay bạn, không cần trình duyệt. Hôm nay một số việc mạnh đã chỉ làm được trong trình duyệt đã đăng nhập: duyệt cổng, cấp quyền GOD, nhận người, chuyển chủ sở hữu, bật MCP từ xa và các việc tương tự. Lần kiểm tra SDD-CH-01 thấy danh sách đó còn thiếu: thiết bị ghép của bạn mở và đóng được bảo trì (đã thử), và theo mã, nó cũng lưu hoặc xóa được khóa AI của tổ chức, cho thành viên dùng khóa riêng, thêm hoặc bật một nhà cung cấp AI (tức là nơi dữ liệu dự án được gửi tới), khôi phục một dự án từ bản lưu, thêm hoặc bỏ thành viên dự án và ghi một bản phát hành. Nếu thiết bị đó bị lộ, người cầm nó làm được các việc này cho tới khi bạn thu hồi nó. Đề xuất một quy tắc thay cho danh sách: mọi việc của bạn làm thay đổi ai được vào, một khóa bí mật, nơi dữ liệu được gửi tới, hoặc việc hệ thống có chạy hay không, chỉ làm được trong trình duyệt đã đăng nhập. Thu hồi vẫn làm được như hôm nay: trong trình duyệt, hoặc một thiết bị tự thu hồi chính nó. Bật hay tắt MCP từ xa hôm nay đã chỉ làm được trong trình duyệt. Một AI giữ quyền GOD vẫn làm được các việc này qua một việc GOD có lời báo rủi ro. Riêng CH-9: hôm nay trong lúc bảo trì bạn không tắt được MCP từ xa; quy tắc này không tự sửa điều đó, nên lựa chọn bên dưới nói rõ. Đây chỉ là quyết định; văn bản vào bản sửa đổi sau, trước Gate 2 của SDD-CH-01, và v0.45 không chờ nó. Bạn chọn cách nào?

Options:

- Quy tắc, tắt được MCP (Recommended): Lợi: một thiết bị bị lộ không mở bảo trì, không đổi khóa AI, không gửi dữ liệu tới nơi khác và không thêm người được; quy tắc tự áp dụng cho việc mới, không cần sửa danh sách; trong lúc sửa hệ thống, bạn vẫn đóng được cửa MCP từ xa. Hại: các việc này cần thêm một bước trong trình duyệt; một công cụ hoặc AI đang làm các việc này qua thiết bị ghép sẽ bị từ chối và phải đổi cách làm; thêm việc xây và kiểm tra trước Gate 2 của SDD-CH-01.
- Quy tắc, CH-9 giữ nguyên: Lợi: như trên, và ít việc xây hơn một chút. Hại: trong lúc bảo trì, MCP từ xa vẫn mở; bạn chỉ thu hồi được từng thiết bị hoặc phải kết thúc bảo trì trước.
- Giữ như hôm nay: Lợi: không thêm bước trong trình duyệt; không thêm việc xây. Hại: một thiết bị ghép bị lộ làm được các việc mạnh trên cho tới khi bạn thu hồi nó; danh sách phải được sửa mỗi khi có việc mạnh mới; MCP từ xa vẫn không tắt được lúc bảo trì.


Answer: Quy tắc, tắt được MCP (Recommended)

## AskUserQuestion toolu_01QXRAc8ji7rP1oSibqw5JpE: shown 14:04:22, answered 14:37:10 +07 (07:04:22 and 07:37:10 UTC)

One question, read from the coordinator session transcript. The question begins with a paragraph that the coordinator added (that the four answers were received, and that pull request 740 waits for approval); it is part of the text as shown.

### Question (Xuất khi hết): DEC-593

Mình đã nhận bốn câu trả lời. Còn một câu cuối, và PR #740 vẫn đang chờ bạn approve trên GitHub.

Khi giấy phép SDD hết hạn, SDD tắt, nhưng văn bản đã duyệt hứa rằng chủ tổ chức (S) vẫn xuất được dữ liệu, để khách luôn có lối ra (REQ-ENT-05, AC-ENT-01, theo baseline v0.8). Lần kiểm tra SDD-ENT-01 thấy hai chỗ: không màn hình nào đưa nút xuất lúc đó, và S không thuộc một dự án thì bị từ chối như thể dự án không tồn tại. Hai văn bản đã duyệt nói khác nhau: REQ-ENT-05 nói S xuất "dữ liệu của nó", không nói phải là thành viên; bảng quyền và C-06 nói chỉ người duyệt của dự án xuất trọn bộ dự án, và vẫn phải là thành viên. REQ-ENT-05 chỉ nói nó khác quy tắc "module tắt", không nói nó khác quy tắc thành viên. Vì vậy chưa văn bản nào quyết điều này, và cần bạn chọn. Dù chọn cách nào, việc xây sau đó thêm một danh sách dự án có nút xuất trên tab Modules khi SDD hết hạn. Bản sao lưu của người vận hành vẫn giữ mọi dữ liệu trong mọi trường hợp. Sau khi hết hạn, S xuất dự án nào?

Options:

- Mọi dự án (Recommended): Lợi: lối ra của khách luôn mở, đúng lời hứa của REQ-ENT-05; không cần người duyệt của từng dự án còn ở đó; mỗi lần xuất được ghi lại. Riêng tư: S đọc được nội dung của dự án mà S không thuộc về, chỉ trong trường hợp này; các thành viên dự án không được hỏi trước. Hại: một ngoại lệ mới cho quy tắc thành viên; bảng quyền cần một câu thêm ở bản sửa đổi sau, và C-06 nằm trong hiến chương, nên bạn phải chấp nhận lại hiến chương.
- Chỉ dự án S duyệt: Lợi: quy tắc thành viên giữ nguyên; dự án S không thuộc về vẫn riêng tư với S. Hại: dự án khác chỉ ra được qua bản sao lưu toàn hệ thống của người vận hành, không theo từng dự án; người duyệt của dự án đó cũng không tự xuất được vì SDD đã tắt; REQ-ENT-05 là văn bản nền (baseline), nên cần thêm một câu ở baseline, rồi sửa REQ-ENT-05 và AC-ENT-01 cho khớp.

Answer: Mọi dự án (Recommended)

## AskUserQuestion toolu_01QJ49pYxmwyZReViDGvKHkb: shown 15:59:50, answered 23:54:57 +07 (08:59:50 and 16:54:57 UTC)

Four questions in one call, read from the question file that the coordinator used. That file is the prepared Gate 1 file of revision v0.46 with two changes of words. In questions 3 and 4 "S" is written "bạn", with the same substance. Question 2 point (1) replaces "Phần này đã xây trên một nhánh; review chưa xong." with "Phần này đã xây và đã review, chưa ghép.", because the review of T-GOD02-10 had ended.

### Question (G1 ghi chú): DEC-594

Gate 1 cho bản sửa đổi v0.46 (gói tại commit b9c1767c7da5956eec9a732884bea4b327f92b44; review độc lập: 0 lỗi nặng, 0 lỗi trung bình, 0 lỗi nhẹ), phần 1/3: ghi chú góp ý. Một câu bạn đã duyệt ở v0.45 là sai. Câu đó nói: khi xem một ghi chú có lộ nội dung dự án không, ứng dụng chỉ so với dự án mà ghi chú nêu tên. Thực tế ứng dụng so với ba nhóm dự án: dự án của ghi chú; mọi dự án mà người đang xem là thành viên; và các dự án của người viết, khi chưa ai khác sửa ghi chú. Vì vậy ứng dụng báo nhiều hơn câu đó nói, và ít dòng chép từ dự án khác lọt ra hơn. Dòng chép từ một dự án ngoài ba nhóm này vẫn không bị báo. Chúng tôi đề xuất giữ ứng dụng như hiện nay và sửa văn bản cho đúng. Văn bản cũng ghi thêm điều ứng dụng đã làm mà chưa văn bản nào ghi: ghi chú có ký tự có thể giấu chữ trên màn hình thì bị từ chối; ký tự không hiện ra được bỏ đi trước khi so, được đếm trong bản xem trước, và vẫn đi theo ghi chú; khi không ai biết phiên bản module, người viết ghi chữ "unknown". Việc này không cần xây gì. Bạn chọn cách nào?

Options:

- Giữ ứng dụng, sửa văn bản (Recommended): Lợi: văn bản khớp với ứng dụng; ứng dụng chặn được nhiều dòng chép từ dự án khác hơn; không cần xây gì. Hại: đôi khi ứng dụng báo một dòng mà người viết thấy là vô hại, và người viết phải sửa ghi chú trước khi gửi; người viết không biết dòng đó thuộc dự án nào, vì ứng dụng không nói tên dự án.
- Sửa ứng dụng theo câu cũ: Lợi: ứng dụng ít báo thừa hơn. Hại: một dòng chép từ dự án khác mà người xem đọc được sẽ không bị báo và có thể rời khỏi hệ thống; cần một việc xây và một PR thay đổi cơ sở dữ liệu.


Answer: Giữ ứng dụng, sửa văn bản (Recommended)

### Question (G1 quyền): DEC-594

Gate 1 cho bản sửa đổi v0.46 (cùng gói b9c1767c7), phần 2/3: quyền GOD, thiết bị ghép và yêu cầu duyệt. (1) Theo DEC-581: khi người chịu trách nhiệm cho việc tự chạy của một AI giữ quyền GOD không còn tài khoản, việc đó bị từ chối; bạn thu hồi quyền của AI đó rồi cấp lại. Việc có người duyệt thì không bị từ chối. Bạn đọc và xuất được hồ sơ GOD trong trình duyệt, kể cả khi quyền GOD của bạn bị thu hồi, để thấy và hủy việc đang chờ. Phần này đã xây và đã review, chưa ghép. (2) Theo câu trả lời của bạn (DEC-592): mọi việc của bạn làm thay đổi ai được vào, một khóa bí mật, nơi dữ liệu được gửi tới, hoặc việc hệ thống có chạy hay không, chỉ làm được trong trình duyệt đã đăng nhập. Câu hỏi lúc đó có nêu việc cho thành viên dùng khóa AI riêng. Điều câu hỏi chưa nêu: baseline đã chấp nhận (D-083) và văn bản hiện nay (REQ-KEY-02) nói việc đó không cần trình duyệt. Quy tắc chỉ áp dụng cho việc của bạn: thành viên vẫn tự lưu khóa riêng như hôm nay, và người duyệt vẫn thêm người vào dự án như hôm nay. Nếu bạn duyệt quy tắc đầy đủ, baseline v0.13 (câu hỏi 4) thêm một câu cho D-083. (3) Quy tắc mới: trong lúc bảo trì, bạn tắt được MCP từ xa, việc kiểm tra bản cập nhật và việc tải giấy phép; bật thì vẫn bị từ chối. Hôm nay việc tắt bị từ chối. Văn bản đã hứa tắt hai việc sau "bất cứ lúc nào". (4) Một yêu cầu duyệt Gate 2 cho một phiên bản giao hàng cũ hiện vẫn hiện "đang chờ", dù không ai duyệt được nó theo cách thường. Quy tắc mới: yêu cầu nào mà đối tượng không còn là bản mới nhất thì hiện "cũ". (5) Email nhắc việc: khi một module vừa bật lại mà không đọc được số việc của một người, hệ thống chưa ghi lần nhắc đó và thử lại ở lần chạy sau. Ứng dụng đã làm vậy; chỉ sửa văn bản. (6) Theo cách chúng tôi hiểu "Kết thúc tất cả" (DEC-584): khi một người hoặc một AI bị ngừng, không thứ gì họ từng giữ dùng lại được khi họ được nhận lại, ví dụ thẻ chỉ đạo, mã ghép máy chưa dùng và yêu cầu AI còn chờ; vai trò chủ tổ chức vẫn giữ. Cần một việc xây. Bạn có duyệt phần này không?

Options:

- Duyệt (Recommended): Lợi: một thiết bị ghép bị lộ không làm được các việc mạnh; bạn luôn thấy hồ sơ GOD để hủy việc đang chờ; trong lúc sửa hệ thống bạn vẫn đóng được các kết nối ra ngoài; hộp duyệt không giữ yêu cầu không ai duyệt được. Hại: thêm một bước trong trình duyệt cho các việc mạnh; công cụ hoặc AI đang làm các việc này qua thiết bị ghép phải đổi cách làm; thêm ba việc xây.
- Duyệt, khóa thành viên như cũ: Lợi: D-083 giữ nguyên, không cần câu baseline cho nó; việc cho thành viên dùng khóa riêng vẫn làm được từ thiết bị ghép. Hại: quy tắc có một ngoại lệ; một thiết bị ghép bị lộ vẫn cho thành viên dùng khóa riêng, tức là cho dữ liệu dự án đi tới tài khoản nhà cung cấp của thành viên, cho tới khi bạn thu hồi thiết bị.
- Từ chối: Lợi: không thêm việc xây. Hại: câu trả lời DEC-592 chưa vào văn bản, nên SDD-CH-01 chưa qua Gate 2 được; hồ sơ GOD và yêu cầu duyệt vẫn như hiện nay.


Answer: Duyệt (Recommended)

### Question (G1 xuất): DEC-594, DEC-595

Gate 1 cho bản sửa đổi v0.46 (cùng gói b9c1767c7), phần 3/3: xuất dữ liệu khi giấy phép hết hạn, và hiến chương v0.19. Theo câu trả lời của bạn (DEC-593): khi giấy phép hết hạn, bạn xuất được dữ liệu của mọi dự án, kể cả dự án bạn không thuộc về. Tab Modules liệt kê các dự án, mỗi dự án có nút xuất, và mỗi lần xuất được ghi lại. Bạn không đọc được gì khác của dự án đó. Lúc trả lời bạn đã biết bạn đọc được nội dung của dự án bạn không thuộc về. Điều câu hỏi chưa nêu: hiến chương đã chấp nhận (C-07: chỉ thành viên thấy nội dung, kể cả bạn) và baseline (D-013, U-04) nói ngược lại. Nên C-07 cũng có thêm một ngoại lệ, không chỉ C-06 (chỉ người duyệt xuất trọn bộ dự án). Baseline v0.13 (câu hỏi 4) thêm câu cho D-070, D-013 và U-04. Hiến chương lên v0.19, và bạn chấp nhận nó cùng Gate 1 này. Bạn có duyệt và chấp nhận hiến chương v0.19 không?

Options:

- Duyệt, nhận v0.19 (Recommended): Lợi: lối ra của khách luôn mở như REQ-ENT-05 hứa; hiến chương khớp với câu trả lời của bạn. Hại: bạn đọc được dữ liệu của dự án bạn không thuộc về, trong trường hợp này; thành viên dự án không được hỏi trước; thêm một việc xây.
- Giữ C-07, chỉ dự án bạn là thành viên: Lợi: quy tắc thành viên giữ nguyên, C-07 và baseline không có ngoại lệ; bạn không đọc nội dung của dự án bạn không thuộc về. Hại: đổi câu trả lời DEC-593; dự án bạn không thuộc về chỉ ra được qua bản sao lưu toàn hệ thống của người vận hành; người duyệt của dự án đó cũng không tự xuất được vì SDD đã tắt.
- Từ chối: Lợi: hiến chương giữ v0.18. Hại: câu trả lời DEC-593 chưa vào văn bản; khi giấy phép hết hạn, bạn vẫn bị từ chối ở dự án bạn không thuộc về, và chưa có nút xuất.


Answer: Duyệt, nhận v0.19 (Recommended)

### Question (Baseline): DEC-596

Chấp nhận baseline v0.13 (SHA-256 30a4c5656bde3779393d0b47cccc44e6363df9cd4d3a54f9c81944d4b6b5c98a, 483.143 byte; review độc lập: 0 lỗi nặng, 0 lỗi trung bình, 0 lỗi nhẹ). Baseline là văn bản gốc của sản phẩm; chấp nhận nó không phải Gate 1 và không cho phép xây gì. Bản này chỉ thêm bốn câu, không bỏ câu nào. (1) D-083: việc cho thành viên dùng khóa AI riêng chỉ làm trong trình duyệt, như mọi việc của bạn làm thay đổi ai được vào, một khóa bí mật, nơi dữ liệu được gửi tới, hoặc việc hệ thống có chạy hay không; bạn tắt được MCP từ xa lúc bảo trì (DEC-592). Hôm nay D-083 nói việc khóa thành viên không cần trình duyệt. (2) D-070, D-013 và U-04: khi giấy phép hết hạn, bạn xuất được mọi dự án, kể cả dự án bạn không thuộc về; đây là một ngoại lệ cho bạn với quy tắc thành viên (DEC-593). Hôm nay U-04 nói quy tắc thành viên giữ nguyên. Nếu ở câu hỏi 2 hoặc 3 bạn chọn giữ quy tắc cũ, chúng tôi bỏ câu baseline tương ứng và hỏi lại câu này. Bạn có chấp nhận không?

Options:

- Chấp nhận (Recommended): Lợi: baseline khớp với hai câu trả lời DEC-592 và DEC-593 và với hiến chương v0.19; bản sửa đổi v0.46 dựa trên câu đã chấp nhận. Hại: baseline ghi thêm một ngoại lệ cho quy tắc thành viên.
- Chưa chấp nhận: Lợi: baseline giữ như v0.12. Hại: v0.46 và hiến chương v0.19 nói khác baseline ở hai chỗ; hai câu trả lời của bạn chỉ dựa trên hồ sơ quyết định.


Answer: Chấp nhận (Recommended)
