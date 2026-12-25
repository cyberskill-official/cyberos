# Questions to Stephen of 2026-12-25 as shown (evidence for DEC-576 to DEC-589)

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
