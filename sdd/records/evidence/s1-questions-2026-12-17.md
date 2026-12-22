# S1 questions as shown to Stephen, 2026-12-17 (evidence for DEC-540)

This file gives the 18 S1 questions of the lows triage (sdd/plan/ops/lows-triage-2026-12-17.md) exactly as Stephen saw them, with each option label and description, and the option he chose. The source is the coordinator session transcript of 2026-12-17: five AskUserQuestion calls with 4, 4, 4, 4 and 2 questions. The question and option texts and the answers are copied verbatim from the tool calls and their results; nothing else is copied from the transcript. The Vietnamese text is verbatim. Times are +07, from the transcript.

The questions were shown in five batches ("đợt"). Batch 1 holds Q1 to Q4, batch 2 holds Q5 to Q8, batch 3 holds Q9 to Q12, batch 4 holds Q13 to Q16 and batch 5 holds Q17 and Q18; the Q numbers are those of DEC-540 and of the annex section "S1 answers (DEC-540)". Each answer is the option marked "(Recommended)".

## Batch 1: shown 16:35:09, answered 16:35:33

### Q1 (Sổ nhật ký)

S1 đợt 1/5. Sổ nhật ký quyết định: khi sổ bị đứt (ví dụ sau một lần khôi phục dữ liệu hợp lệ), hiện không có cách nào đóng sự cố. Cảnh báo sẽ kêu mỗi đêm, và các quyết định sau đó không được ghi vào sổ. Bạn muốn đóng sự cố bằng cách nào?

Options:

- Mốc mới (Recommended): Một bản ghi sự cố cho phép sổ chạy tiếp từ một mốc mới. Lợi: cảnh báo dừng, sổ ghi tiếp. Hại: cần một migration bạn đẩy lên từng cơ sở dữ liệu.
- Chỉ quy trình tay: Lợi: không đổi mã. Hại: cảnh báo vẫn kêu mỗi đêm, người vận hành phải bỏ qua bằng tay.
- Để sau: Lợi: không tốn công bây giờ. Hại: một lần khôi phục hợp lệ là đủ gây cảnh báo vĩnh viễn.

Answer: Mốc mới (Recommended)

### Q2 (Nguồn gốc)

S1 đợt 1/5. Nguồn gốc khi nhập lại kho dự án: người quản trị S có thể tự khai 'nguồn gốc đã xác nhận', và hệ thống không kiểm tra lời khai này. Việc nhập chỉ lưu lời khai, không cấp quyền gì. Bạn có chấp nhận lời khai của S là đủ tin cậy?

Options:

- Chấp nhận, ghi rõ (Recommended): Lợi: không đổi mã; văn bản ghi rõ đây là lời khai của S. Hại: một lời khai sai vẫn đi vào hồ sơ nhập (nhưng không cho ai thêm quyền).
- Đối chiếu bản sao: Lợi: nguồn gốc được kiểm với bản sao lưu độc lập. Hại: thêm việc và một migration bạn đẩy lên.

Answer: Chấp nhận, ghi rõ (Recommended)

### Q3 (Địa chỉ)

S1 đợt 1/5. Địa chỉ trong bản phát hành cho khách: công cụ đã chặn tên miền và mã dự án của CyberSkill, nhưng chưa chặn địa chỉ bưu chính của công ty và các mail ngoài cyberskill.world (ví dụ mail cá nhân). Nếu lọt, người ngoài thấy thông tin của CyberSkill. Bạn muốn chặn đến đâu?

Options:

- Chặn địa chỉ đã biết (Recommended): Lợi: chặn địa chỉ bưu chính và các mail đã biết của CyberSkill, đúng ý ADR-009. Hại: một mail mới chưa có trong danh sách vẫn lọt.
- Chặn mọi mail: Lợi: không lọt mail nào. Hại: thư viện mã nguồn mở chứa rất nhiều mail tác giả, bản phát hành sẽ bị chặn sai liên tục.
- Giữ như hiện nay: Lợi: không tốn công. Hại: chấp nhận rủi ro lộ địa chỉ.

Answer: Chặn địa chỉ đã biết (Recommended)

### Q4 (Mã từ chối)

S1 đợt 1/5. Mã từ chối: khi trình cài đặt hoặc công cụ phát hành từ chối, nó chỉ in một câu văn, không có mã. Ứng dụng thì đã dùng mã lỗi. Mã giúp người vận hành của khách tra cứu và báo lỗi dễ hơn. Bạn muốn làm thế nào?

Options:

- Đặt mã từ nay (Recommended): Mỗi lần từ chối mới hoặc được sửa sẽ có mã, giống ứng dụng (quy tắc trạng thái DEC-248 yêu cầu). Lợi: dễ tra cứu. Hại: thêm một ít việc ở mỗi lần sửa.
- Giữ câu văn: Lợi: không đổi mã; chỉ ghi lý do vào hồ sơ. Hại: người vận hành chỉ có câu văn để tra.

Answer: Đặt mã từ nay (Recommended)

## Batch 2: shown 16:36:03, answered 16:37:21

### Q5 (Xóa thẻ)

S1 đợt 2/5. Xóa thẻ phát hành: khi một thẻ bị công cụ từ chối và chưa phát hành gì, bạn xóa thẻ rồi đẩy lại (DEC-325). Quyết định đó nói mỗi lần xóa phải được ghi lại, nhưng không nói ghi ở đâu. Bạn muốn ghi ở đâu?

Options:

- Một dòng hồ sơ (Recommended): Lợi: dùng sổ tiến độ đã có, công cụ kiểm tra đọc được. Hại: dòng này lẫn với các dòng khác.
- Tệp riêng cho thẻ: Lợi: mọi lần xóa nằm ở một chỗ. Hại: thêm một tệp và một quy tắc kiểm tra mới.
- Ghi trên GitHub: Lợi: nằm cạnh thẻ. Hại: nằm ngoài hồ sơ, công cụ kiểm tra không thấy.

Answer: Một dòng hồ sơ (Recommended)

### Q6 (Lỗi Auth)

S1 đợt 2/5. Lỗi đăng nhập tạm thời khi cài: nếu dịch vụ đăng nhập (Auth) báo lỗi tạm thời, trình cài đặt dừng lại trước khi ghi bất cứ thứ gì, và người vận hành phải chạy lại. Bạn có chấp nhận cách dừng an toàn này?

Options:

- Chấp nhận dừng (Recommended): Lợi: không bao giờ cài dở dang; chạy lại là xong. Hại: người vận hành phải chạy lại khi mạng chập chờn.
- Thử lại tự động: Lợi: ít phải chạy lại. Hại: thêm mã; một lỗi thật có thể bị che lâu hơn.

Answer: Chấp nhận dừng (Recommended)

### Q7 (Giá trị mail)

S1 đợt 2/5. Giá trị mail khi cài: đặc tả nói trình cài đặt hỏi các giá trị mail (máy chủ, tài khoản, mật khẩu, người gửi). Mã và quyết định kiến trúc ADR-012 lại đọc chúng từ tệp cấu hình, rồi dùng một lệnh riêng để gửi thư thử. Mail là tùy chọn. Bên nào đúng?

Options:

- Giữ lệnh riêng (Recommended): Lợi: không đổi mã; chỉ sửa một câu đặc tả trong bản sửa đổi tới. Hại: người vận hành phải nhớ chạy lệnh gửi thư thử.
- Trình cài đặt hỏi: Lợi: mọi giá trị được hỏi ở một chỗ. Hại: đổi mã trình cài đặt và kiểm thử lại.

Answer: Giữ lệnh riêng (Recommended)

### Q8 (Chính sách)

S1 đợt 2/5. Phiên bản chính sách: khi tạo bản sửa đổi mới, ô 'phiên bản chính sách' tự điền 'CONST-SDD-001 v0.7'. Đây là chính sách riêng của CyberSkill và đã cũ (bản hiện hành là v0.16). Ở cài đặt của khách, giá trị này sai. Ô này nên điền gì?

Options:

- Để trống, bắt buộc (Recommended): Lợi: người viết luôn chọn đúng chính sách của mình; không bao giờ cũ đi. Hại: thêm một bước nhập.
- Phiên bản hiện hành: Lợi: tiện cho CyberSkill. Hại: vẫn là chính sách của CyberSkill ở cài đặt của khách, và sẽ lại cũ.
- Giữ v0.7: Lợi: không đổi. Hại: dễ ghi sai phiên bản vào hồ sơ.

Answer: Để trống, bắt buộc (Recommended)

## Batch 3: shown 16:37:48, answered 16:38:05

### Q9 (Khóa login)

S1 đợt 3/5. Khóa khi đăng nhập: mỗi lần có người đăng nhập, hệ thống khóa riêng một bước để hai người không cùng trở thành chủ sở hữu đầu tiên. Với số người dùng nhỏ, chưa thấy chậm. Bạn muốn giữ hay đổi?

Options:

- Giữ khóa (Recommended): Lợi: không đổi gì; cách an toàn đã kiểm thử. Hại: nếu số người đăng nhập cùng lúc tăng nhiều, có thể chậm.
- Chỉ khóa lần đầu: Lợi: bỏ khóa sau khi đã có chủ sở hữu. Hại: cần một migration bạn đẩy lên và kiểm thử lại.

Answer: Giữ khóa (Recommended)

### Q10 (Số phiên bản)

S1 đợt 3/5. Số phiên bản đã cài: ADR-009 nói cơ sở dữ liệu ghi số phiên bản đã cài, và trình cài đặt so với số đó. Thực tế hệ thống không ghi số này. Trình cài đặt so danh sách migration thay vào đó, và vẫn chặn được việc cài đè bản cũ. Bạn muốn làm gì?

Options:

- Sửa văn bản ADR (Recommended): Lợi: không đổi cơ sở dữ liệu; mức bảo vệ như nhau. Hại: màn chẩn đoán không hiện số phiên bản đã cài.
- Thêm migration ghi số: Lợi: màn chẩn đoán hiện số phiên bản đã cài. Hại: một migration bạn đẩy lên từng cơ sở dữ liệu.

Answer: Sửa văn bản ADR (Recommended)

### Q11 (Duyệt thêm)

S1 đợt 3/5. Duyệt thêm trên GitHub: GitHub tự bật một cài đặt trên bộ quy tắc của nhánh chính: thay đổi không xác định được tác giả phải có thêm một lượt duyệt. Không ai yêu cầu cài đặt này, nhưng chưa thấy nó gây cản trở. Bạn muốn giữ hay gỡ?

Options:

- Giữ cài đặt (Recommended): Lợi: thêm một lớp bảo vệ khi có commit lạ. Hại: có thể đòi bạn duyệt thêm một lần ở vài PR.
- Gỡ cài đặt: Lợi: quy trình duyệt như trước. Hại: mất lớp bảo vệ đó; bạn tự gỡ trong cài đặt GitHub.

Answer: Giữ cài đặt (Recommended)

### Q12 (Kho Blob)

S1 đợt 3/5 (việc cần làm). Kho tệp trên Vercel: cần xác nhận kho cyberos-blob chỉ gắn với môi trường Production, không gắn Preview. Nếu gắn cả Preview, bản thử có thể đọc hoặc ghi vào bản sao lưu thật. Việc này chỉ xem, không đổi gì. Ai làm?

Options:

- Giao agent kiểm tra (Recommended): Lợi: bạn không mất thời gian; agent ghi kết quả vào hồ sơ. Hại: cần agent có quyền đọc Vercel; nếu không có, mình quay lại hỏi bạn.
- Bạn tự xem: Lợi: chắc chắn có quyền. Hại: bạn mở Vercel, vào Storage, chọn cyberos-blob, xem mục Projects (khoảng một phút).

Answer: Giao agent kiểm tra (Recommended)

## Batch 4: shown 16:38:33, answered 16:39:04

### Q13 (Dọn staging)

S1 đợt 4/5 (việc cần làm). Dọn staging: trên staging còn sáu tệp bằng chứng thử nghiệm cũ và các tài khoản thử 'e2e-pending'. Xóa cần khóa quản trị của staging và không hoàn tác được, nhưng chỉ là dữ liệu thử. DEC-513 chỉ chặn việc triển khai phần entitlement lên staging. Khi nào làm?

Options:

- Agent dọn ngay (Recommended): Agent xóa đúng sáu tệp và các tài khoản e2e-pending, ghi danh sách vào hồ sơ. Lợi: đóng hai việc tồn đọng; không chạm phần entitlement. Hại: xóa không hoàn tác được; bạn cần đưa khóa staging cho agent dùng một lần.
- Chờ mở staging: Lợi: không làm gì trên staging khi DEC-513 còn hiệu lực. Hại: hai việc treo đến khi entitlement-issuer đóng.
- Bạn tự dọn: Lợi: bạn kiểm soát trực tiếp. Hại: tốn thời gian của bạn; agent soạn sẵn lệnh.

Answer: Agent dọn ngay (Recommended)

### Q14 (Query main)

S1 đợt 4/5 (việc cần làm). Truy vấn trên main: cần chạy một truy vấn chỉ đọc trên cơ sở dữ liệu chính (main) để xem có tên miền đăng nhập phụ nào không. Truy vấn không ghi gì, agent soạn sẵn câu lệnh. Ai chạy?

Options:

- Bạn chạy câu soạn sẵn (Recommended): Lợi: mọi thao tác trên main vẫn do bạn. Hại: bạn mất vài phút dán câu lệnh và gửi lại kết quả.
- Giao agent chạy: Lợi: bạn không phải làm. Hại: agent cần quyền kết nối main, dù chỉ đọc.
- Bỏ, đóng có lý do: Lợi: không tốn công. Hại: không biết chắc main có tên miền phụ.

Answer: Bạn chạy câu soạn sẵn (Recommended)

### Q15 (Hàm cũ)

S1 đợt 4/5 (việc cần làm). Hàm cũ: trên staging và preview còn một phiên bản cũ của hàm chọn chủ sở hữu đầu tiên. Không còn gì gọi nó, và main không có hàm này. Gỡ nó là một thay đổi nhỏ trên hai cơ sở dữ liệu thử. Làm thế nào?

Options:

- Agent gỡ bằng tay (Recommended): Lợi: nhanh; chỉ chạm hai cơ sở dữ liệu thử (staging cùng lúc với việc dọn staging). Hại: thay đổi nằm ngoài migration, phải ghi rõ vào hồ sơ.
- Đưa vào migration chung: Lợi: mọi cơ sở dữ liệu đi cùng một đường. Hại: chờ đợt migration sau.

Answer: Agent gỡ bằng tay (Recommended)

### Q16 (Repo .github)

S1 đợt 4/5 (việc cần làm). Repo cyberskill-official/.github có hai lỗi chữ nhỏ: dòng 9 của settings.yml thiếu động từ, và dòng 161 của docs/README.md ghi sai người sở hữu mã. settings.yml điều khiển cài đặt của cả tổ chức trên GitHub. Agent soạn sẵn một commit. Ai commit?

Options:

- Bạn commit một lần (Recommended): Lợi: một commit nhỏ, bạn xem rồi đẩy, giống quy tắc DEC-440 với tệp quy trình. Hại: mất của bạn vài phút.
- Giao agent commit: Lợi: bạn không phải làm. Hại: agent sửa tệp điều khiển cài đặt của tổ chức.
- Đóng, không sửa: Lợi: không tốn công. Hại: tài liệu tiếp tục sai.

Answer: Bạn commit một lần (Recommended)

## Batch 5: shown 16:39:19, answered 16:47:30

### Q17 (Thẻ v1.0.0)

S1 đợt 5/5 (việc cần làm). Thẻ sdd-v1.0.0: bản phát hành đầu tiên ra ngoài chỉ được gắn thẻ sau khi năm việc chặn đóng: ba dòng trong hướng dẫn, một bằng chứng và gốc tin cậy của trình cài đặt. Gắn thẻ sẽ chạy quy trình phát hành. Ai gắn thẻ?

Options:

- Bạn tự gắn thẻ (Recommended): Lợi: bản phát hành ra ngoài đầu tiên do chủ sở hữu quyết thời điểm. Hại: bạn chờ mình báo năm việc đã đóng, rồi làm một thao tác.
- Giao agent gắn thẻ: Lợi: không phải chờ bạn. Hại: một bước phát hành ra ngoài không qua tay bạn.
- Hoãn: Lợi: không vội. Hại: khách chưa có bản phát hành.

Answer: Bạn tự gắn thẻ (Recommended)

### Q18 (Kiểm H2)

S1 đợt 5/5 (việc cần làm). Kiểm dữ liệu trước migration 0102 trên main: trước khi 0102 lên main, cần kiểm các dòng đã nạp sẵn trên main. Nếu bỏ qua, dữ liệu cũ có thể không khớp quy tắc mới. Agent soạn câu kiểm tra (chỉ đọc). Khi nào làm?

Options:

- Làm lúc chuyển main (Recommended): Lợi: kiểm đúng lúc, ngay trước khi bạn đẩy 0102 lên main. Hại: việc treo đến đợt chuyển main.
- Giao agent chạy ngay: Lợi: bạn không phải làm, biết sớm. Hại: agent cần quyền đọc main; kết quả có thể cũ khi tới lúc đẩy.

Answer: Làm lúc chuyển main (Recommended)
