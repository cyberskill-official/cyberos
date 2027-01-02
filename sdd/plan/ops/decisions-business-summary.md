# Tóm tắt kinh doanh của mọi quyết định (DEC-001 đến DEC-887)

Tài liệu này viết lại các quyết định của dự án bằng ngôn ngữ kinh doanh, để bạn đọc và kiểm tra lại. Bản gốc có hiệu lực là sdd/records/decisions.md. Nếu hai bản khác nhau, bản gốc đúng. Bản này viết theo bản gốc ở commit ee23b8011, với DEC-512 đến DEC-525 thêm sau. Các DEC của các nhánh khác sẽ có số mới và có mục khi các nhánh đó được gộp. Mỗi DEC mới có một mục ở đây (DEC-515). Tài liệu này viết cho Stephen; "bạn" trong tài liệu là Stephen.

Cách đọc: "Quy tắc" thay đổi cách người, agent hoặc sản phẩm hoạt động. "Bảo mật" là một quy tắc thay đổi rủi ro về bí mật, quyền hoặc tài khoản. "Ghi nhận" là kết quả review, phán quyết hoặc sự kiện, không có quy tắc mới. "Kỹ thuật nội bộ" không có ảnh hưởng mà người dùng thấy được. Bạn có thể bỏ qua hai loại sau.

Số lượng: 583 quy tắc, 58 bảo mật, 198 ghi nhận, 48 kỹ thuật nội bộ. 468 mục còn hiệu lực, 232 mục là việc một lần đã xong, các mục còn lại đã được DEC sau sửa hoặc thay.

## Nên xem lại trước (128 mục)

Các mục này ảnh hưởng lớn đến khách hàng, tiền, bảo mật, nghĩa vụ pháp lý hoặc người nắm quyền.

- DEC-010 - Người duyệt và người review thứ hai
- DEC-011 - Xử lý khi dữ liệu hỏng được phát hiện muộn
- DEC-014 - Dữ liệu đặt tại Singapore
- DEC-017 - Duyệt chi tiền cho môi trường thử nghiệm
- DEC-018 - Ai chịu trách nhiệm khôi phục dữ liệu
- DEC-019 - Mức bảo đảm khi gửi dữ liệu cho AI trên máy cá nhân
- DEC-021 - Không chi tiền cho AI trả phí
- DEC-027 - Xuất dữ liệu mỗi 30 phút thay cho khôi phục theo thời điểm
- DEC-044 - Thiết kế vai trò GOD
- DEC-045 - Ai được cấp quyền GOD
- DEC-062 - Ai có quyền phát hành bản dùng thật
- DEC-066 - Cơ sở dữ liệu chính là môi trường chưa dùng thật; mỗi lần cập nhật phải xin phép
- DEC-067 - Demo là người review bằng chứng
- DEC-071 - Không mua gói bảo mật trả phí của GitHub
- DEC-072 - Chấp nhận các lựa chọn mặc định của bản sửa đổi v0.4
- DEC-073 - Chỉ admin tổ chức chỉ định người review bằng chứng
- DEC-078 - Phiên làm việc trên đám mây và khóa bí mật
- DEC-086 - PR của bạn không cần người duyệt; gom việc liên quan vào một PR
- DEC-097 - Kiểm soát quyền vào kho code
- DEC-099 - Chỉ tính lượt duyệt từ danh sách người được chỉ định
- DEC-103 - Kit SDD phân phối kín, không mã nguồn mở
- DEC-122 - Bốn quy tắc làm việc được ghi rõ
- DEC-123 - Trước khi chạy thử kit: giấy phép, quản lý khóa ký, token mới
- DEC-128 - Việc AI trả phí luôn trừ ngân sách theo ước tính
- DEC-130 - Hạ quyền team chính; giữ hai ngoại lệ
- DEC-153 - Bản thử của SDD ưu tiên giao diện web
- DEC-154 - Kết quả của agent trả về bằng file, người tải lên và nộp
- DEC-157 - SDD 1.0 là gói tự cài cho từng khách hàng
- DEC-159 - Bản thử có cơ sở dữ liệu riêng chứa dữ liệu thật
- DEC-162 - Các câu hỏi mở của nền tảng sản phẩm bản 0.3
- DEC-169 - Agent tự đưa việc của mình đến lúc merge
- DEC-174 - Mở rộng DEC-173 cho các thao tác cùng loại
- DEC-179 - Sao lưu và kiểm tra định kỳ chạy trong chính ứng dụng
- DEC-181 - Chủ sở hữu đầu tiên không tự động có quyền GOD
- DEC-192 - Điều khoản giấy phép quyết định sau, trước khi giao cho tổ chức ngoài
- DEC-201 - Chấp nhận thiếu một header bảo mật ở kho file
- DEC-220 - Định nghĩa "xong" của bản 1.0.0 và thứ tự công việc
- DEC-223 - Nhận diện thiết kế và điều kiện phân phối gói thiết kế
- DEC-224 - Luật sư soạn điều khoản giấy phép
- DEC-225 - Khóa ký bản phát hành giữ trong môi trường bảo vệ trên GitHub
- DEC-238 - Dừng đánh giá AI, AI tiếp tục tắt
- DEC-242 - Cách thiết lập môi trường ký bản phát hành
- DEC-245 - Bản thử cũng được ký bằng khóa chính thức
- DEC-246 - Ghi chú phát hành chỉ ghi mã và ngày của quyết định
- DEC-251 - Tạm dừng AI thì dừng mọi yêu cầu chưa xong
- DEC-252 - Mọi thành viên dự án được bỏ một đề xuất
- DEC-261 - Mỗi lúc chỉ có một owner, bàn giao trực tiếp
- DEC-262 - Bàn giao owner không tự chuyển quyền GOD
- DEC-263 - Khôi phục owner bằng lệnh cài đặt khi owner mất truy cập
- DEC-282 - Bạn tự cấp quyền GOD
- DEC-283 - Chế độ một người cho dự án CyberOS
- DEC-288 - Khóa AI: của tổ chức hoặc của từng thành viên
- DEC-299 - Agent soạn nháp giấy phép cho luật sư xem
- DEC-300 - Tám câu hỏi về khóa AI và ứng dụng vỏ bọc
- DEC-308 - Quy tắc duyệt theo số người trong dự án
- DEC-318 - Bắt buộc ước tính chi phí cho cấu hình AI đám mây
- DEC-322 - Đăng review của agent cho mọi PR do agent làm
- DEC-324 - Không tính tiền yêu cầu chưa tới nhà cung cấp
- DEC-329 - Bản phát hành đầu có hai module SDD và EVOLVE
- DEC-330 - Định hướng các module sau và ba nguyên tắc của BRAIN
- DEC-335 - Lô câu hỏi 2: EVOLVE chạy đầy đủ, tài khoản bot hợp nhất
- DEC-340 - Lô câu hỏi 3: dự án thí điểm, dừng hẳn và tắt bộ công cụ
- DEC-342 - Trả lời 10 câu hỏi đợt 4 về EVOLVE và tài khoản agent
- DEC-350 - Quyền GOD: toàn quyền trên mọi luật
- DEC-352 - Sổ ghi hành động GOD không ai sửa hay xoá được
- DEC-362 - Một người review rời công ty: ai duyệt thay đổi cấu hình GitHub
- DEC-366 - Tài khoản dịch vụ được nhận ở mọi đường gọi
- DEC-374 - Thông báo khi module có bản cập nhật
- DEC-379 - Đợt câu hỏi 8: góp ý, quyền truy cập cho agent và bản quyền module
- DEC-382 - Đợt câu hỏi 9: tài khoản agent, hộp duyệt và máy chạy agent
- DEC-402 - Mở khoá chặn đúng bằng phạm vi tài liệu cho phép
- DEC-419 - GOD vẫn được sửa và xoá bản ghi khoá và thiết bị của người dùng
- DEC-425 - Chỉ PR "nguy hiểm" của agent cần bạn duyệt
- DEC-426 - GOD đọc được khóa nhà cung cấp ở dạng mã hóa
- DEC-427 - GOD là chế độ nhà phát triển, bỏ mọi giới hạn
- DEC-429 - Giữ lại một số giới hạn của GOD
- DEC-436 - GOD không nối dữ liệu của dự án khác
- DEC-440 - Agent mất quyền sửa workflow
- DEC-443 - Chấp nhận rủi ro đường SSH của tài khoản admin
- DEC-448 - Sáu việc quan trọng chỉ làm được từ trình duyệt
- DEC-465 - Agent tự merge PR không nguy hiểm
- DEC-472 - Gia hạn ngoại lệ lỗ hổng phụ thuộc
- DEC-484 - Ba nhóm được bỏ qua luật kho cấu hình, không hạn
- DEC-485 - Người được bỏ qua merge mọi PR không cần duyệt thêm
- DEC-489 - Quyền bỏ qua ở chế độ "luôn luôn"
- DEC-497 - Tài khoản được cấp GOD có quyền ngang bạn
- DEC-498 - Câu trả lời cho các bước của task đọc lại cài đặt
- DEC-499 - Hai mươi câu trả lời về quyền GOD ngang bạn
- DEC-500 - Tắt quyền Actions tự duyệt PR và gỡ quyền bỏ qua nhánh chính
- DEC-503 - Mười một câu trả lời tiếp theo về quyền GOD
- DEC-505 - Ủy quyền thường trực cho agent
- DEC-507 - Bỏ các giới hạn GOD được thêm sau DEC-427
- DEC-512 - Câu trả lời cho 24 câu hỏi của bản sửa đổi v0.30
- DEC-513 - Gói giấy phép module được gộp nhưng chưa triển khai
- DEC-522 - Agent viết code của runner phải chạy tách riêng
- DEC-523 - Một phiên AI thứ hai kiểm tra thay đổi của runner trước khi tự gộp
- DEC-525 - Runner có khóa ký riêng
- DEC-534 - Chìa khóa GitHub của runner được sửa quy trình CI
- DEC-535 - Thay đổi bảo mật: runner được sửa CI của cyberos ngay bây giờ
- DEC-537 - Gate 2 của runner không cần chạy thử trên staging và chỉ cần đóng lỗi nhỏ của runner
- DEC-554 - Quang thành chủ sở hữu tổ chức trên GitHub
- DEC-577 - Cảnh báo tổ chức đặt đầy đủ trong cyberos
- DEC-628 - Soát toàn bộ văn bản khi viết lại theo ASD-STE100, và mọi lựa chọn về ý nghĩa do bạn quyết
- DEC-635 - Hướng đi: AI giữ GOD đủ như bản đã duyệt
- DEC-679 - Làm lại giao diện trước bản đầu 2026.12.1
- DEC-736 - Cấp trên thấy mọi số về từng người, có lịch sử và so sánh
- DEC-738 - Sản phẩm không có lời báo nào trước khi một người bị đọc hay bị đo
- DEC-741 - Không điểm nào về dữ liệu nhân viên chờ luật sư
- DEC-745 - Chữ trong nơi kín cũng được dùng để rút bài học
- DEC-755 - Bốn việc của người duyệt thành công tắc ở bản đầu
- DEC-761 - Bài học đầu tiên không chờ luật sư; tắt được nếu luật sư yêu cầu
- DEC-771 - Một agent độc lập kiểm sự kiện của mọi câu hỏi trước khi tới bạn
- DEC-779 - Ứng dụng Android có thông báo đẩy ở bản đầu, chỉ trong hệ thống của CyberSkill
- DEC-784 - Chỉ AI giữ GOD bị cấm đưa giá trị bí mật vào việc GOD
- DEC-798 - Hồ sơ duyệt luôn nói thật
- DEC-801 - Mã trên điện thoại của chủ giữ ba việc
- DEC-802 - Đặt, đổi hay bỏ người kế nhiệm cần mã trên điện thoại
- DEC-804 - Đặt lại chủ: máy chủ chỉ chuẩn bị, chủ xác nhận
- DEC-811 - Chủ là một người, luôn giữ GOD, chỉ chủ trao GOD
- DEC-816 - Chủ đặt người kế nhiệm trước; chỉ việc khôi phục trên máy chủ đưa người mới lên làm chủ
- DEC-819 - Chủ và người được trao GOD vào thay nhân viên thường
- DEC-823 - Chỉ chủ vào dưới tên người kế nhiệm
- DEC-825 - Sổ GOD giữ giá trị bí mật, AI đọc thấy bị che
- DEC-833 - Chủ hết quyền chỉ còn đường quay lại
- DEC-853 - Câu trả lời về GOD của người CyberSkill ở bản cài của khách đi vào bản sửa đổi sau
- DEC-854 - Cài hay đổi điện thoại của chủ cần đăng nhập và mã in sẵn
- DEC-862 - Đội CyberSkill dùng CHAT sớm, phần mềm chat cũ dừng cùng ngày
- DEC-866 - Bản dùng sớm chạy trên dự án Supabase chính; tin của đội chuyển sang trước bản phát hành đầu

## Tất cả quyết định, theo thứ tự

### DEC-001 - Chấp nhận bản mô tả sản phẩm v0.1
- Loại: Ghi nhận
- Trạng thái: Đã thay bằng DEC-046
- Chuyện gì: Bạn chấp nhận bản mô tả sản phẩm v0.1 chỉ để lập kế hoạch kỹ thuật chi tiết, chưa cho phép xây dựng, chi tiền hay triển khai.

### DEC-002 - Chọn cách sao lưu và khôi phục dữ liệu
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-027
- Chuyện gì: Công ty cần một cách sao lưu để khi có sự cố thì mất không quá 1 giờ dữ liệu.
- Đã quyết: Dùng tính năng khôi phục về một thời điểm bất kỳ trong 7 ngày, chép mỗi file đính kèm một lần sang kho lưu trữ riêng, và xuất toàn bộ dữ liệu mỗi ngày ra ngoài nhà cung cấp chính. Phần khôi phục theo thời điểm sau đó bị bỏ để tiết kiệm tiền (DEC-027).

### DEC-003 - Giữ bản gốc ở hai nơi
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bản mô tả sản phẩm đã chấp nhận phải được giữ nguyên vẹn, không ai sửa lén được.
- Đã quyết: Bản gốc được giữ trong kho mã riêng tư và có thêm một bản sao thứ hai do công ty kiểm soát. Bạn là người giữ, trừ khi bạn giao cho người khác.
- Nếu muốn đổi: Chỉ giữ trong kho mã. Lợi: ít việc hơn. Hại: mất kho mã hoặc mất tài khoản là mất luôn bản gốc.

### DEC-004 - Chuyển kho mã sang riêng tư
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn chuyển kho mã từ công khai sang riêng tư trước khi lưu tài liệu vào đó; hai bản sao công khai do người ngoài tạo từ trước đã bị tách ra và vẫn tồn tại.

### DEC-005 - Thứ tự làm việc và cách xếp tài liệu
- Loại: Kỹ thuật nội bộ
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn chọn lưu giữ bản gốc trước, sau đó dựng cấu trúc tài liệu, và duyệt cách xếp các thư mục tài liệu.

### DEC-006 - Đã lưu giữ bản gốc trên kho mã
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bản mô tả sản phẩm và hai bài review bên ngoài đã được lưu, đánh dấu và khóa không cho xóa hay ghi đè; bản sao thứ hai lúc đó còn chờ.

### DEC-007 - Agent AI tự làm cho đến khi cần bạn
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-081
- Chuyện gì: Bạn bảo agent AI "làm tiếp cho đến khi cần việc tay hoặc quyết định của tôi".
- Đã quyết: Agent AI được tự soạn tài liệu và lưu thay đổi trên máy. Việc đẩy mã lên, chi tiền, tạo hạ tầng, triển khai và mọi phán quyết duyệt vẫn là của bạn. Sau này agent được tự đẩy nhánh riêng của phiên làm việc trên đám mây (DEC-081).
- Nếu muốn đổi: Cho agent tự làm thêm việc, ví dụ tự triển khai. Lợi: nhanh hơn, bạn ít bị hỏi. Hại: công ty mất một điểm kiểm soát của con người trước khi thay đổi đến tay người dùng.

### DEC-008 - Bản nháp đầu tiên của các tài liệu dự án
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Agent AI soạn bản nháp bộ nguyên tắc, đặc tả, kế hoạch và danh sách việc, lưu trên máy, chưa có gì được duyệt.

### DEC-009 - Thông qua bộ nguyên tắc dự án v0.1
- Loại: Ghi nhận
- Trạng thái: Đã thay bằng DEC-047
- Chuyện gì: Bạn thông qua bộ nguyên tắc (constitution) v0.1 đúng như bản viết; đây là quyết định quản trị, chưa cho phép xây dựng.

### DEC-010 - Người duyệt và người review thứ hai
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-362
- Chuyện gì: Bạn chỉ đạo AI soạn đặc tả, nên bạn là người góp phần và không thể tự review công việc của mình.
- Đã quyết: Bạn là người duyệt dự án đầu tiên. Một thành viên khác phải review đúng gói việc mà bạn góp phần trước khi bạn duyệt. Sau này Demo (người review) nghỉ việc, và dự án chạy ở chế độ một người: Bạn dùng quyền GOD để bỏ qua bước review của người thứ hai.
- Nếu muốn đổi: Chỉ định một người review mới. Lợi: có người thứ hai kiểm tra trước khi duyệt. Hại: chậm hơn và cần thêm người.
- Nên xem lại: có

### DEC-011 - Xử lý khi dữ liệu hỏng được phát hiện muộn
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Mục tiêu "mất tối đa 1 giờ dữ liệu" cần nói rõ áp dụng cho loại sự cố nào.
- Đã quyết: Mục tiêu 1 giờ áp dụng cho sự cố nền tảng như hỏng đĩa, mất vùng máy chủ hay xóa nhầm. Nếu dữ liệu hỏng do lỗi và phát hiện muộn, công ty khôi phục về thời điểm trước sự cố, giữ bản hỏng ở chế độ chỉ đọc, đối chiếu bằng tay các bản ghi sau sự cố, và công khai phần đã mất. Chưa làm công cụ tự chạy lại thao tác trước khi dùng thật.
- Nếu muốn đổi: Xây công cụ tự chạy lại các thao tác sau sự cố. Lợi: mất ít dữ liệu hơn, ít việc tay. Hại: tốn công xây và khó làm đúng.
- Nên xem lại: có

### DEC-012 - Người review được ghi tạm
- Loại: Ghi nhận
- Trạng thái: Đã thay bằng DEC-013
- Chuyện gì: Bạn nêu tên "Demo" làm người review; ghi tạm vì cần xác nhận đây là một người khác, không phải tài khoản bạn dùng.

### DEC-013 - Xác nhận đội ngũ dự án đầu tiên
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-362
- Chuyện gì: Bạn xác nhận Demo là một đồng nghiệp thật, không phải tài khoản do bạn điều khiển.
- Đã quyết: Bạn là người duyệt và người giữ bản gốc; Demo là người review thứ hai. Demo review bằng tay gói Gate 1 đầu tiên cho đến khi có giao diện. Demo đã nghỉ việc và tài khoản đã bị xóa (DEC-362).

### DEC-014 - Dữ liệu đặt tại Singapore
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Cần chọn nơi đặt máy chủ cơ sở dữ liệu, file và các chức năng web.
- Đã quyết: Toàn bộ dữ liệu lưu tại vùng Singapore. Bạn không thấy nghĩa vụ phải lưu dữ liệu nội bộ ở nơi khác; đây chưa phải ý kiến pháp lý.
- Nếu muốn đổi: Đặt dữ liệu tại Việt Nam hoặc vùng khác. Lợi: đáp ứng nếu luật hoặc khách hàng yêu cầu lưu trong nước. Hại: nhà cung cấp có thể không có vùng đó, chi phí và tốc độ thay đổi.
- Nên xem lại: có

### DEC-015 - Công ty đã có sẵn một dự án cơ sở dữ liệu
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn cho biết công ty đã trả gói Pro của nhà cung cấp cơ sở dữ liệu và có sẵn một dự án cũ cùng tên đang có kết nối; agent không xem nội dung bên trong.

### DEC-016 - Tạo dự án cơ sở dữ liệu mới, xóa dự án cũ
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Cần quyết sản phẩm mới dùng lại dự án cũ hay tạo dự án mới.
- Đã quyết: Sản phẩm dùng một dự án mới, sạch, ở Singapore. Bạn tự xóa dự án cũ và dùng lại tên; việc xóa không đảo ngược được nên phải xuất dữ liệu cần giữ trước.

### DEC-017 - Duyệt chi tiền cho môi trường thử nghiệm
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-027
- Chuyện gì: Môi trường thử nghiệm cần trả tiền hằng tháng cho máy chủ, sao lưu và hosting.
- Đã quyết: Bạn duyệt khoảng 159 USD mỗi tháng cho các khoản đã liệt kê (cơ sở dữ liệu cỡ nhỏ, sao lưu, nhánh thử, hosting, một chỗ triển khai thêm, kho file). Mọi khoản khác, kể cả chi cho AI đám mây, phải được duyệt riêng. Khoản khôi phục theo thời điểm (khoảng 100 USD) sau đó bị bỏ.
- Nếu muốn đổi: Đặt một hạn mức chung mỗi tháng thay vì duyệt từng khoản. Lợi: ít phải hỏi bạn. Hại: dễ chi vượt nhu cầu mà không ai thấy.
- Nên xem lại: có

### DEC-018 - Ai chịu trách nhiệm khôi phục dữ liệu
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-692 (phần diễn tập: trước mỗi bản của ứng dụng CyberOS, mỗi quý, sau khi đổi gói dịch vụ hoặc vùng)
- Chuyện gì: Cần người phát hiện sự cố và chạy khôi phục khi mất dữ liệu.
- Đã quyết: Bạn là người chính, Demo là người dự phòng, trực trong giờ hành chính Sài Gòn và cố gắng ngoài giờ. Diễn tập khôi phục trước khi dùng thật, sau đó mỗi quý và sau mỗi thay đổi lớn. Demo đã nghỉ việc (DEC-362), nên hiện chưa có người dự phòng.
- Nếu muốn đổi: Chỉ định người dự phòng mới hoặc thuê ngoài. Lợi: không phụ thuộc một người. Hại: tốn tiền hoặc thời gian đào tạo.
- Nên xem lại: có

### DEC-019 - Mức bảo đảm khi gửi dữ liệu cho AI trên máy cá nhân
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Dữ liệu dự án có thể được gửi cho mô hình AI chạy trên máy trạm của nhân viên, nên cần mức kiểm soát tối thiểu.
- Đã quyết: Dữ liệu dự án được bảo vệ chỉ được gửi khi máy đạt mức T2: hệ thống tự kiểm tra AI chạy ngay trên máy và không nối ra đám mây, cộng thêm cam kết có chữ ký của chủ máy, làm lại khi đổi cấu hình. Dữ liệu thử giả lập chỉ cần mức T1. Mức cao nhất (thiết bị do công ty quản lý) để dành cho máy chủ dùng chung sau này.
- Nếu muốn đổi: Bắt buộc mức cao nhất ngay từ bây giờ. Lợi: an toàn hơn cho dữ liệu khách hàng. Hại: tốn tiền thiết bị và chậm việc thử nghiệm.
- Nên xem lại: có

### DEC-020 - Nhật ký AI trên máy trạm giữ tối đa 7 ngày
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Phần mềm AI trên máy trạm có thể lưu lại câu hỏi và câu trả lời có chứa dữ liệu dự án.
- Đã quyết: Phải tắt tính năng lưu hội thoại. Nhật ký hoặc bộ nhớ đệm có nội dung chỉ giữ tối đa 7 ngày, không chép sang ổ dùng chung. Mất hoặc lộ thiết bị phải báo như một sự cố.
- Nếu muốn đổi: Cấm hoàn toàn mọi nhật ký. Lợi: ít nguy cơ lộ hơn. Hại: khó điều tra lỗi, và một số phần mềm không tắt được nhật ký.

### DEC-021 - Không chi tiền cho AI trả phí
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-228; DEC-696 (hạn mức AI đám mây ở bản cài của CyberSkill); DEC-715 (lần đánh giá trả trong 200 USD mỗi tháng)
- Chuyện gì: Cần đặt trần chi tiêu cho AI trả phí và ngân sách đánh giá mô hình.
- Đã quyết: Trần chi AI trả phí là 0 USD mỗi tháng; mọi yêu cầu trả phí bị chặn, và chỉ đánh giá mô hình chạy trên máy. Cơ chế hạn mức vẫn được xây và thử với hạn mức 0. DEC-228 làm rõ trần này chỉ áp dụng cho AI bên trong sản phẩm, không áp dụng cho công cụ AI viết mã bên ngoài.
- Nếu muốn đổi: Cấp một ngân sách nhỏ cho AI đám mây. Lợi: chất lượng tốt hơn và so sánh được nhiều mô hình. Hại: tốn tiền, và dữ liệu đi ra ngoài công ty nên cần kiểm điều khoản nhà cung cấp.
- Nên xem lại: có

### DEC-022 - Đã tạo dự án mới và xóa dự án cũ
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn tạo dự án cơ sở dữ liệu mới ở Singapore và xóa dự án cũ; không có khóa hay mật khẩu nào được chia sẻ.

### DEC-023 - Hoãn bật khôi phục theo thời điểm để tiết kiệm
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-027
- Chuyện gì: Bạn muốn tắt tính năng khôi phục theo thời điểm trong lúc xây dựng để tiết kiệm khoảng 100 USD mỗi tháng.

### DEC-024 - Đã tạo kho lưu trữ file riêng tư
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn tạo kho file riêng tư ở Singapore trên gói hosting công ty đã trả sẵn, nên chi phí thêm trong lúc xây dựng giảm còn khoảng 39 USD mỗi tháng.

### DEC-025 - Agent soạn thêm tài liệu kế hoạch
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Agent AI tự soạn bản đề xuất kiến trúc, môi trường, sổ tay vận hành và tài liệu đánh giá; chưa có gì được chọn cho đến khi gói được duyệt.

### DEC-026 - Bạn xác nhận cấu hình và tắt hẳn khôi phục theo thời điểm
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn xác nhận cấu hình dự án mới (máy cỡ nhỏ, bật trần chi tiêu, cảnh báo chi tiêu) và nói tính năng khôi phục theo thời điểm sẽ tắt vĩnh viễn, nên phải quyết lại cách giữ mục tiêu mất tối đa 1 giờ.

### DEC-027 - Xuất dữ liệu mỗi 30 phút thay cho khôi phục theo thời điểm
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Không trả tiền cho tính năng khôi phục theo thời điểm, nhưng vẫn muốn giữ mục tiêu mất tối đa 1 giờ dữ liệu.
- Đã quyết: Hệ thống xuất toàn bộ cơ sở dữ liệu mỗi 30 phút sang kho file riêng tư, giữ 48 bản nửa giờ và 30 bản hằng ngày, cộng bản sao file đính kèm. Không chi khoản 100 USD mỗi tháng. Việc chạy định kỳ sau này dùng lịch chạy của hosting (DEC-179).
- Nếu muốn đổi: Bật tính năng khôi phục theo thời điểm. Lợi: khôi phục được tới vài giây trước sự cố, ít việc tự làm. Hại: thêm khoảng 100 USD mỗi tháng.
- Nên xem lại: có

### DEC-028 - Đặt bản sao thứ hai trên Google Drive
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn đặt bản sao thứ hai của bản gốc vào một thư mục Google Drive giới hạn quyền truy cập, làm xong việc lưu giữ ở hai nơi.

### DEC-029 - Chưa mua thêm chỗ triển khai
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Đã duyệt tiền cho một chỗ triển khai thêm trên hosting, nhưng chưa có kỹ sư nào cần.
- Đã quyết: Bạn là người duy nhất được triển khai; chỗ thêm chỉ mua khi có kỹ sư được chỉ định.
- Nếu muốn đổi: Mua chỗ thêm ngay. Lợi: người khác triển khai được khi bạn vắng. Hại: khoảng 20 USD mỗi tháng.

### DEC-030 - Kiểm kê máy trạm chạy AI
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Công ty ghi nhận hai máy trạm đủ mạnh với phần mềm và mô hình AI đã khai báo; còn thiếu máy cho đường chạy AI thứ hai, và ngôn ngữ đặc tả được giả định là tiếng Anh.

### DEC-031 - Chọn các mô hình AI để đánh giá
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Cần chọn những mô hình AI chạy trên máy sẽ được đánh giá.
- Đã quyết: Đánh giá hai mô hình trên hai máy trạm có sẵn và một mô hình gốc phổ biến trên đường chạy thứ hai để so sánh. Không đánh giá AI đám mây; giấy phép và nguồn gốc mô hình được ghi lại trước khi duyệt.

### DEC-032 - Kiểm tra bản sao thứ hai đạt
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn tải bản sao trên Drive về và kiểm tra dấu vân tay số khớp hoàn toàn, nên việc lưu giữ ở hai nơi đã có bằng chứng đầy đủ.

### DEC-033 - Gói Gate 1 đầu tiên sẵn sàng để review
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Gói tài liệu đầu tiên (nguyên tắc, đặc tả, kế hoạch, danh sách việc) được khóa ở một phiên bản chính xác để review trước cổng duyệt Gate 1 (cổng cho phép bắt đầu xây dựng); vì bạn góp phần nên Demo phải review trước.

### DEC-034 - Review đầu tiên không có bằng chứng đã đọc
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Demo đăng review "không có lỗi chặn" chỉ khoảng 1,5 phút sau khi gói được tạo, không có ghi chú nào cho thấy đã đọc 16 file.

### DEC-035 - Người review chưa thể thấy tài liệu
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Kiểm tra cho thấy lúc Demo review, gói tài liệu chưa được đẩy lên GitHub, nên câu "đã kiểm dấu vân tay" không thể đúng; tài khoản Demo cũng có quyền ghi, nhiều hơn mức cần.

### DEC-036 - Review phải có bằng chứng thật
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Review đầu tiên không chứng minh được người review đã đọc tài liệu.
- Đã quyết: Không chấp nhận review đó. Từ đây, tài liệu phải được công bố trước, rồi người review đọc lại, trả lời từng câu hỏi, ghi ít nhất một dòng nhận xét và nói rõ cách kiểm dấu vân tay; thời điểm sửa sau khi công bố là bằng chứng.
- Nếu muốn đổi: Chấp nhận review chỉ có kết luận. Lợi: nhanh hơn. Hại: review thành hình thức, công ty mất kiểm soát chéo.

### DEC-037 - Review đầu tiên vẫn sơ sài sau khi công bố
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Sau khi gói được công bố, Demo sửa review sau chưa đầy 3 phút, chỉ ghi "không có lỗi" cho từng câu, vẫn không cho thấy đã xem xét đủ sâu.

### DEC-038 - Bạn vẫn chấp nhận review đầu tiên
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Analyst đề nghị review lại có giới hạn thời gian, nhưng bạn là người duyệt nên chọn chấp nhận review của Demo dù không có bằng chứng xem xét tương xứng.

### DEC-039 - Gate 1 đầu tiên được duyệt
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt gói đầu tiên, cho phép xây đợt việc đầu (giao diện, cổng chính, bản thử tái tạo); không cho phép triển khai, chi thêm, bật AI hay dùng thật.

### DEC-040 - Trạng thái dự án đọc từ kho mã
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bạn muốn biết dự án đang ở đâu mà không cần file bàn giao sau mỗi phiên.
- Đã quyết: Một công cụ chỉ đọc tự tính trạng thái từ kho mã và hai sổ ghi (sổ quyết định và sổ tiến độ). Mỗi agent bắt đầu bằng việc chạy công cụ này và đọc các dòng cuối, và mỗi phiên ghi dòng mở và đóng.
- Nếu muốn đổi: Viết file bàn giao sau mỗi phiên. Lợi: dễ đọc cho người mới. Hại: dễ lệch với thực tế và trùng lặp.

### DEC-041 - Agent AI viết mã ngay trong kho mã này
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Cần chọn ai xây đợt việc đầu và mã đặt ở đâu.
- Đã quyết: Một agent AI viết mã (Codex, Cursor hoặc Claude Code) do bạn điều khiển sẽ xây. Mã nằm trong cùng kho mã, ở một thư mục và nhánh riêng, để bằng chứng nghiệm thu chỉ cần một mã phiên bản.
- Nếu muốn đổi: Thuê một kỹ sư người thật. Lợi: có người chịu trách nhiệm và hiểu sâu mã. Hại: tốn tiền lương và chậm hơn.

### DEC-042 - Cho phép cập nhật cấu trúc cơ sở dữ liệu chính (đợt 1)
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Cần chạy đăng nhập Google thật và thử giao diện trên cơ sở dữ liệu chính, lúc đó chưa có dữ liệu.
- Đã quyết: Bạn cho phép áp các thay đổi cấu trúc đã chạy tốt trên bản thử vào cơ sở dữ liệu chính; chỉ cấu trúc, không nạp dữ liệu, không triển khai.

### DEC-043 - Cho phép tạo dữ liệu thử giao diện trên cơ sở dữ liệu chính
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Cần ảnh chụp giao diện thật làm bằng chứng.
- Đã quyết: Agent được dùng phiên đăng nhập của bạn để tạo vài bản ghi thử có nhãn rõ ràng và xem các màn hình. Không được ra phán quyết, duyệt, đổi cấu trúc, triển khai hay chi tiền; các bản ghi thử ở lại vì lịch sử không bao giờ bị xóa.

### DEC-044 - Thiết kế vai trò GOD
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bạn muốn một vai trò cấp tổ chức tên GOD, được vượt qua quy tắc mà không phải xóa quy tắc.
- Đã quyết: GOD chỉ được vượt các quy tắc quy trình: cổng duyệt, bước review của người thứ hai, mức đủ bằng chứng, xin phép từng việc, kết nạp thành viên. GOD không được vượt các quy tắc toàn vẹn: AI không có quyền quyết, thứ tự sự kiện, không dựng lại lịch sử, lưu giữ bản gốc. Mỗi lần vượt được ghi lại, không sửa được và mọi người đều thấy.
- Nếu muốn đổi: Không có vai trò GOD. Lợi: kiểm soát chéo luôn giữ nguyên. Hại: khi chỉ có một người làm việc thì quy trình bị kẹt.
- Nên xem lại: có

### DEC-045 - Ai được cấp quyền GOD
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Cần quyết ai được trao và thu hồi vai trò GOD.
- Đã quyết: Có thể có nhiều người giữ GOD, nhưng chỉ chủ tổ chức (bạn) được cấp hoặc thu hồi; người giữ không tự cấp tiếp cho người khác. Bạn đã tự cấp GOD cho mình sau này (DEC-282).
- Nếu muốn đổi: Cho đa số người giữ GOD cùng quyết. Lợi: không phụ thuộc một người. Hại: chậm hơn và dễ tranh chấp quyền lực.
- Nên xem lại: có

### DEC-046 - Chấp nhận bản mô tả sản phẩm v0.2
- Loại: Ghi nhận
- Trạng thái: Đã thay bằng DEC-165
- Chuyện gì: Bạn chấp nhận bản mô tả sản phẩm v0.2, chỉ thêm vai trò GOD và các câu "trừ khi có quyết định vượt quy tắc của GOD được ghi lại", không bỏ câu nào.

### DEC-047 - Thông qua bộ nguyên tắc v0.2
- Loại: Ghi nhận
- Trạng thái: Đã thay bằng DEC-055
- Chuyện gì: Bạn thông qua bộ nguyên tắc v0.2, thêm vai trò GOD và các trường hợp GOD được vượt; chưa cho phép xây tính năng GOD.

### DEC-048 - Gói GOD sẵn sàng để review
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Gói sửa đổi v0.2 cho vai trò GOD được khóa phiên bản để Demo review trước khi bạn duyệt.

### DEC-049 - Review gói GOD chưa điền đủ
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Demo đăng review gói GOD nhưng các ô "đã đọc gì" và "kiểm dấu vân tay thế nào" vẫn còn chữ mẫu, nên chưa đạt quy trình của DEC-036.

### DEC-050 - Review gói GOD đã hoàn thành
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Demo bổ sung danh sách phần đã đọc, thời gian và cách kiểm dấu vân tay; kết quả khớp và bạn chấp nhận review này.

### DEC-051 - Gate 1 duyệt gói GOD
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt cho xây tính năng GOD, nhưng cấm cấp GOD cho ai hay ghi bất kỳ lần vượt nào trước khi tính năng được nghiệm thu ở Gate 2 (việc này xong ở DEC-207).

### DEC-052 - Đánh dấu phiên bản đã duyệt và dọn nhánh
- Loại: Kỹ thuật nội bộ
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Các phiên bản đã duyệt được gắn dấu cố định, hai review được đóng nhưng giữ lại làm bằng chứng, và các nhánh đã gộp được xóa.

### DEC-053 - Đổi nhánh mặc định, giữ sản phẩm cũ làm lịch sử
- Loại: Kỹ thuật nội bộ
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Nhánh mặc định của kho mã vẫn là sản phẩm cũ, nên bạn đổi tên nhánh cũ để giữ lịch sử, đặt nhánh mới làm mặc định và khóa không cho xóa hay ghi đè.

### DEC-054 - Một gói sửa đổi v0.3 cho màn hình nghiệm thu
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Lần nghiệm thu Gate 2 đầu tiên cần toàn bộ giao diện, gồm phần bàn giao chưa được duyệt, và đợt kiểm tra quy trình có nhiều chỗ cần sửa chữ.
- Đã quyết: Làm một gói sửa đổi v0.3 gồm các sửa chữ của đợt kiểm tra và thêm phần việc mới, đi theo trình tự: thông qua nguyên tắc, khóa phiên bản, Demo review, rồi bạn duyệt.

### DEC-055 - Thông qua bộ nguyên tắc v0.3
- Loại: Ghi nhận
- Trạng thái: Đã thay bằng DEC-074
- Chuyện gì: Bạn thông qua bộ nguyên tắc v0.3, chỉ sửa phần mở đầu để công nhận các quy tắc vận hành do chủ tổ chức thông qua; không đổi điều khoản nào.

### DEC-056 - Gói v0.3 sẵn sàng để review
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Gói sửa đổi v0.3 được khóa phiên bản, đề xuất thêm đợt việc thứ hai, và chờ Demo review.

### DEC-057 - Review v0.3 sơ sài, mẫu đã in sẵn kết quả
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Demo review 4 file với 1 phút mỗi file và không ghi cách kiểm dấu vân tay; mẫu review do analyst soạn lại in sẵn kết quả mong đợi, nên không chứng minh Demo đã tự kiểm.

### DEC-058 - Bằng chứng review bị sửa bằng tài khoản người duyệt
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Phần bằng chứng mới thêm vào review lại do tài khoản GitHub của bạn sửa, không phải tài khoản của Demo, nên không tính là bằng chứng của người review; Demo phải tự đăng bình luận.

### DEC-059 - Demo tự đăng bằng chứng kiểm tra
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Demo tự đăng bình luận có kết quả kiểm dấu vân tay khớp, nhưng vẫn không nêu phần nào đã đọc cho từng câu hỏi.

### DEC-060 - Chấp nhận review v0.3
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn chấp nhận review của Demo cho gói v0.3, ghi rõ các giới hạn: câu trả lời chung chung và chỉ bình luận riêng của Demo được tính là bằng chứng.

### DEC-061 - Gate 1 duyệt v0.3, đợt việc thứ hai
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt gói v0.3, cho xây phần bàn giao, màn hình tiếp tục công việc và nửa sau của tính năng GOD; vẫn cấm triển khai, chi thêm, bật AI và đổi cơ sở dữ liệu chính khi chưa xin phép riêng.

### DEC-062 - Ai có quyền phát hành bản dùng thật
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Tài liệu đã duyệt nói đến "bản phát hành được cho phép riêng" nhưng không nói ai có quyền đó.
- Đã quyết: Chỉ admin tổ chức đang là thành viên của dự án mới được ghi một lần phát hành. Người duyệt vẫn giữ quyền nghiệm thu Gate 2; hai quyền này tách nhau và không ai tự tạo ra quyền của người kia. Quyết định này không cho phép phát hành gì.
- Nếu muốn đổi: Cho người duyệt cũng được phát hành. Lợi: nhanh hơn, ít người hơn. Hại: một người vừa nghiệm thu vừa đưa ra cho khách hàng, mất kiểm soát chéo.
- Nên xem lại: có

### DEC-063 - Gate 1 mở rộng sang đợt việc thứ ba
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Trên cùng gói v0.3 không đổi, bạn cho xây thêm phần kết nối AI, sao lưu và diễn tập khôi phục, đánh giá mô hình và chuẩn bị nghiệm thu; các việc cần tiền, khóa bí mật, triển khai hay dùng thật vẫn phải xin phép riêng.

### DEC-064 - Cho phép cập nhật cơ sở dữ liệu chính (đợt 2)
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Ứng dụng chạy trên máy cần cơ sở dữ liệu chính có cấu trúc mới nhất.
- Đã quyết: Bạn cho áp các thay đổi cấu trúc đã chạy tốt trên bản thử vào cơ sở dữ liệu chính, chỉ cấu trúc, không nạp dữ liệu, không chạy kiểm thử trên đó.

### DEC-065 - Ủy quyền thường trực giữ cơ sở dữ liệu chính khớp bản thử
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-066
- Chuyện gì: Bạn cho phép mỗi thay đổi cấu trúc đã qua bản thử được áp ngay vào cơ sở dữ liệu chính mà không cần hỏi từng đợt.

### DEC-066 - Cơ sở dữ liệu chính là môi trường chưa dùng thật; mỗi lần cập nhật phải xin phép
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-866 (chỉ tới dòng quyết định của bản dùng sớm; sau khi dọn không dựng lại, trừ T-CHAT-23)
- Chuyện gì: Đợt kiểm tra quy trình thấy ủy quyền thường trực ở DEC-065 vi phạm quy tắc xin phép từng việc, và cơ sở dữ liệu chính chưa có trạng thái rõ.
- Đã quyết: Cơ sở dữ liệu chính chỉ chứa dữ liệu thử có nhãn cho đến khi dựng môi trường dùng thật bằng một lần chuyển đổi sạch; từ đó không giữ khóa của môi trường thật trên máy nhà phát triển. Mỗi lần đẩy thay đổi cấu trúc vào đó cần bạn cho phép rõ trong phiên, nêu tên file, và được ghi lại kèm dấu vân tay. Không nạp dữ liệu, không chạy kiểm thử trên đó, không triển khai.
- Nếu muốn đổi: Quay lại ủy quyền thường trực. Lợi: nhanh hơn, bạn ít bị hỏi. Hại: thay đổi vào cơ sở dữ liệu chính không còn có người kiểm từng lần.
- Nên xem lại: có

### DEC-067 - Demo là người review bằng chứng
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-362
- Chuyện gì: Cần một người tách khỏi bạn để kiểm bằng chứng kiểm thử.
- Đã quyết: Demo kiểm mỗi tiêu chí nghiệm thu có thử được không, và trước khi bạn nghiệm thu thì kiểm bằng chứng có thật sự chứng minh tiêu chí. Người điều khiển agent viết mã không bao giờ tự duyệt bằng chứng. Demo đã nghỉ, nên vai trò này đang trống và chế độ một người đang thay thế (DEC-362).
- Nếu muốn đổi: Chỉ định người review bằng chứng mới. Lợi: có lại kiểm soát chéo trước khi nghiệm thu. Hại: cần thêm người và thời gian.
- Nên xem lại: có

### DEC-068 - Chỉ người review bằng chứng được chấm tiêu chí
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-283
- Chuyện gì: Ứng dụng lúc đó cho bất kỳ thành viên nào chấm, nêu lỗi và đóng lỗi.
- Đã quyết: Chỉ người review bằng chứng được chỉ định mới được chấm tiêu chí của một bản giao, không bao giờ là người góp phần hay người nộp. Thành viên nào cũng được nêu lỗi; lỗi do người duyệt hoặc người nêu đóng. Ở chế độ một người, bạn dùng quyền GOD để vượt phần này (DEC-283).

### DEC-069 - Bạn đẩy mã, Demo duyệt yêu cầu gộp mã
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-087
- Chuyện gì: Bạn chọn cách: agent chỉ lưu trên máy, bạn đẩy mã và mở yêu cầu gộp mã (PR), Demo duyệt vì GitHub không cho tác giả tự duyệt.

### DEC-070 - Duyệt yêu cầu gộp mã phải ghi đã kiểm gì
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-077
- Chuyện gì: Các lần duyệt PR của Demo không nói đã kiểm gì, nên bạn bắt buộc mỗi lần duyệt phải có dòng "Đã kiểm:" và một kiểm tra tự động chặn gộp nếu thiếu.

### DEC-071 - Không mua gói bảo mật trả phí của GitHub
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: GitHub bán gói chặn lộ khóa bí mật và gói quét mã, tính phí theo mỗi người commit.
- Đã quyết: Chưa mua. Khóa bí mật được chặn bằng công cụ miễn phí trong bước kiểm tra bắt buộc và trước khi đẩy mã; quét mã dùng công cụ miễn phí. Công ty chấp nhận rủi ro: một khóa có thể lên GitHub trước khi bị chặn, khi đó phải đổi khóa. Xem lại khi dựng môi trường thật hoặc khi có người thứ hai commit.
- Nếu muốn đổi: Mua hai gói này. Lợi: chặn khóa bí mật trước khi lên GitHub và quét mã sâu hơn. Hại: tốn tiền theo số người commit.
- Nên xem lại: có

### DEC-072 - Chấp nhận các lựa chọn mặc định của bản sửa đổi v0.4
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bản sửa đổi v0.4 có nhiều câu hỏi mở về quy trình và chất lượng.
- Đã quyết: Không có người thiết kế riêng; người duyệt chấp nhận thiết kế màn hình, và người review bằng chứng kiểm từng màn hình qua ảnh chụp tự động. Lỗ hổng bảo mật nghiêm trọng phải sửa trong 7 ngày, mức cao trong 30 ngày, mức thấp xem hằng tháng. Bạn là người duy nhất commit; phiên đăng nhập hết hạn sau 7 ngày không dùng; mỗi tháng có một buổi xem lại quy trình.
- Nếu muốn đổi: Rút ngắn thời hạn sửa lỗ hổng. Lợi: khách hàng ít bị phơi nhiễm hơn. Hại: tốn công và có thể làm chậm việc khác.
- Nên xem lại: có

### DEC-073 - Chỉ admin tổ chức chỉ định người review bằng chứng
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Cần quyết ai chỉ định và thay người review bằng chứng của một dự án.
- Đã quyết: Chỉ admin tổ chức (S) được chỉ định và thay, giống như chỉ định người duyệt, để người duyệt không tự chọn người kiểm bằng chứng của mình. Với dự án đầu, bạn giữ cả hai vai nên thực tế chưa đổi.
- Nếu muốn đổi: Cho người duyệt tự chọn. Lợi: nhanh hơn. Hại: người duyệt chọn người kiểm chính mình, mất tính độc lập.
- Nên xem lại: có

### DEC-074 - Thông qua bộ nguyên tắc v0.4
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-081
- Chuyện gì: Bạn thông qua bộ nguyên tắc v0.4, thêm các quy tắc về vai trò, tiêu chuẩn review, kiểm soát bàn giao, bảo mật, agent được dùng, định nghĩa "xong" và xem lại quy trình hằng tháng; các quy tắc này được giữ ở các bản sau.

### DEC-075 - Gate 1 duyệt bản sửa đổi v0.4
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Sau khi Demo review và các lỗi tìm thấy đều được sửa, bạn duyệt v0.4, cho xây phần bảo mật, bằng chứng và chất lượng; không cho phép chi tiền, triển khai, phát hành hay dùng GOD.

### DEC-076 - Cách gộp 15 yêu cầu gộp mã nối tiếp nhau
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Để gộp 15 PR nối tiếp, bạn tạm tắt một quy tắc bảo vệ; trong khoảng gần 30 phút cả quy tắc PR bị gỡ và 10 PR được gộp chỉ với kiểm tra tự động, nên bài học là sau này mở từng PR một.

### DEC-077 - Duyệt yêu cầu gộp mã không cần ghi chú
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-087
- Chuyện gì: Bạn thấy yêu cầu dòng "Đã kiểm:" khi duyệt PR là quá chặt.
- Đã quyết: Một PR được gộp khi một người không phải tác giả duyệt đúng phiên bản mới nhất; ghi chú là tùy chọn. Review ở các cổng duyệt và review bằng chứng vẫn phải đủ sâu. Sau này PR của bạn không cần ai duyệt nữa (DEC-087).

### DEC-078 - Phiên làm việc trên đám mây và khóa bí mật
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-081
- Chuyện gì: Bạn muốn agent làm việc đầy đủ trong phiên trên đám mây và đưa toàn bộ biến môi trường vào đó.
- Đã quyết: Lúc đầu agent chỉ commit, bạn tự đẩy và mở PR; phần này sau đó được thay, agent được đẩy nhánh riêng của phiên (DEC-081). Môi trường đám mây cá nhân của bạn chứa mọi khóa, kể cả khóa của môi trường thật; ai dùng môi trường đó đều đọc được. Khóa thật chỉ được dùng cho việc mà phiên trên máy cũng được làm, và xem lại khi dựng môi trường thật.
- Nếu muốn đổi: Bỏ các khóa của môi trường thật khỏi môi trường đám mây. Lợi: giảm nguy cơ lộ khóa. Hại: phiên đám mây không làm được những việc cần khóa đó.
- Nên xem lại: có

### DEC-079 - Việc cơ sở dữ liệu chạy trên máy Mac của bạn
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Phiên AI trên đám mây không kết nối được tới cơ sở dữ liệu vì đường mạng bị giới hạn, và cách đi vòng đã bị hệ thống an toàn chặn.
- Đã quyết: Các việc cần cơ sở dữ liệu chạy trong một phiên trên máy Mac của bạn, điều khiển từ xa qua web hoặc ứng dụng. Phiên đó tuân theo mọi quy tắc của phiên trên máy, kể cả xin phép từng lần cập nhật cơ sở dữ liệu chính.
- Nếu muốn đổi: Thuê một máy chủ riêng cho agent. Lợi: không phụ thuộc máy bạn phải bật. Hại: tốn tiền và công quản lý, thêm một nơi giữ khóa.

### DEC-080 - Cho agent đẩy nhánh riêng của phiên đám mây
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-081
- Chuyện gì: Nút tạo PR không hiện khi agent chưa đẩy nhánh, nên bạn chọn sửa nguyên tắc để agent được đẩy nhánh của chính phiên đám mây đó.

### DEC-081 - Thông qua bộ nguyên tắc v0.5: agent được đẩy nhánh riêng
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-087
- Chuyện gì: Bạn thông qua bộ nguyên tắc v0.5: trong phiên đám mây agent được đẩy nhánh riêng của phiên, không bao giờ đẩy nhánh chính, nhánh khác hay dấu phiên bản, không ghi đè, không mở, duyệt hay gộp PR; duyệt PR không cần ghi chú.

### DEC-082 - Gate 1 duyệt bản sửa đổi v0.5
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Sau review của Demo không có lỗi, bạn duyệt v0.5; không thêm việc mới, chỉ cho quy tắc v0.5 áp dụng cho các việc đã được duyệt trước.

### DEC-083 - Chứng nhận máy trạm có hiệu lực 30 ngày
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Cần quyết bao lâu thì máy trạm chạy AI phải chứng nhận lại, và hai việc nhỏ về cập nhật cơ sở dữ liệu và khóa truy cập.
- Đã quyết: Chứng nhận mức T2 của máy trạm có hiệu lực tối đa 30 ngày, và mất hiệu lực ngay khi đổi cấu hình hay bị thu hồi. Các thay đổi cơ sở dữ liệu chính được gộp vào một lần xin phép sau. Bạn bật khóa truy cập cho phần mềm AI trên máy của mình.
- Nếu muốn đổi: Rút xuống 7 ngày. Lợi: phát hiện máy đổi cấu hình sớm hơn. Hại: chủ máy phải chứng nhận lại thường xuyên.

### DEC-084 - Ghi chứng nhận máy trạm và kết quả đánh giá trên cơ sở dữ liệu chính
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-235
- Chuyện gì: Cần chọn nơi ghi việc ghép máy trạm, chứng nhận và kết quả đánh giá AI.
- Đã quyết: Ghi trên cơ sở dữ liệu chính, qua ứng dụng chạy trên máy bạn, dưới dạng dữ liệu thử có nhãn và chỉ dùng dữ liệu giả lập. Sau này máy trạm và chứng nhận được ghi trên môi trường thử nghiệm thật thay vào đó (DEC-235).

### DEC-085 - Agent tự sửa mô tả PR; đánh giá AI chạy trên máy trạm
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Mô tả PR được tạo tự động đã sai bốn lần, và cần cách đánh giá AI khi chưa được bật mô hình nào.
- Đã quyết: Với PR từ nhánh của chính mình, agent tự sửa mô tả khi sai và báo bạn mỗi lần; không bao giờ đổi mã, kiểm tra hay phần duyệt, và không sửa PR của người khác. Việc đánh giá AI chạy bằng một lệnh trên máy trạm với dữ liệu giả lập, không cần máy chủ và không ghi gì lên cơ sở dữ liệu chính.
- Nếu muốn đổi: Agent phải hỏi trước mỗi lần sửa mô tả. Lợi: Bạn kiểm từng thay đổi. Hại: chậm và bạn bị hỏi nhiều hơn.


### DEC-086 - PR của bạn không cần người duyệt; gom việc liên quan vào một PR
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-097, DEC-169
- Chuyện gì: Kiểm tra lại cho thấy 54 PR đã merge đều có "duyệt" nhưng không ai thật sự xem nội dung. Việc duyệt chỉ làm chậm, không thêm an toàn.
- Đã quyết: PR do tài khoản của bạn mở sẽ merge khi các kiểm tra tự động đạt. Người duyệt chỉ cần khi bạn yêu cầu. PR của người khác vẫn cần một người khác duyệt. PR đổi code, công cụ hoặc cấu hình CI còn cần một agent AI độc lập review (chỉ là bằng chứng, không phải duyệt). Các việc của cùng một tính năng đi chung một nhánh và một PR, mỗi việc một commit.
- Nếu muốn đổi: Bắt buộc người thứ hai duyệt mọi PR, kể cả của bạn. Lợi: có hai người chịu trách nhiệm cho mỗi thay đổi. Hại: chậm hơn nhiều, và trước đây việc duyệt này chỉ là hình thức.
- Nên xem lại: có

### DEC-087 - Thông qua hiến chương bản 0.6
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn thông qua hiến chương bản 0.6, đưa quy tắc PR của DEC-086 vào văn bản chính thức.

### DEC-088 - Gate 1 duyệt bản sửa 0.6
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt Gate 1 cho bản sửa 0.6 (chỉ đổi cách kiểm soát giao hàng), sau khi Demo đã review.

### DEC-089 - Đánh giá AI đo đúng tính năng mà ứng dụng dùng
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bộ bài kiểm tra AI cũ giả định AI làm nhiều việc (hỏi câu, viết tiêu chí, chia việc). Thực tế ứng dụng chỉ dùng AI cho một việc: đề xuất sửa bản nháp.
- Đã quyết: Đánh giá AI chỉ đo việc đề xuất bản nháp, đúng như ứng dụng dùng. Một model AI được công nhận đạt khi chạy bộ đánh giá trên máy của người dùng, không cần môi trường xem trước trên cloud. Phần phía server được kiểm bằng test của ứng dụng.
- Nếu muốn đổi: Chỉ công nhận model khi chạy đánh giá trên môi trường cloud giống thật. Lợi: sát với cách khách hàng dùng hơn. Hại: phải dựng môi trường trước, chậm và tốn tiền.

### DEC-090 - Gate 1 duyệt bản sửa 0.7
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt Gate 1 cho bản sửa 0.7 (cách đánh giá AI theo DEC-089), sau khi Demo đã review.

### DEC-091 - Demo review đáp án chuẩn của bộ bài kiểm tra AI
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bộ bài kiểm tra AI mới cần một người kiểm tra đáp án chuẩn trước khi khóa lại. Quy trình nói người chấm không được là chủ máy đang kiểm tra (bạn).
- Đã quyết: Demo review đáp án chuẩn. Đây là một ngoại lệ có ghi lại so với quy trình. Người chấm các lần chạy thật sẽ được chọn sau.

### DEC-092 - Khóa bộ bài kiểm tra AI bản 0.2
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Demo đã review đáp án chuẩn và không thấy lỗi. Một tình huống (bản nháp đã cũ) khó đo bằng bài kiểm tra AI.
- Đã quyết: Bộ bài kiểm tra bị khóa, không sửa nữa. Muốn đổi thì làm một bộ mới (0.3) có review và khóa riêng. Tình huống bản nháp cũ được kiểm bằng test của ứng dụng.
- Nếu muốn đổi: Cho phép sửa nhỏ trực tiếp vào bộ đã khóa. Lợi: nhanh hơn khi thấy lỗi nhỏ. Hại: kết quả đánh giá cũ và mới không còn so sánh được, mất tính tin cậy.

### DEC-093 - Đề xuất AI sai cấu trúc bị từ chối
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: AI có thể trả về đề xuất không giữ đúng các trường và kiểu dữ liệu của bản nháp. Quy tắc gốc không nói phải làm gì.
- Đã quyết: Đề xuất AI sai cấu trúc bị từ chối, không lưu, việc AI đó kết thúc với lý do "kết quả không hợp lệ". Người dùng vẫn có thể sửa tay. Muốn thử lại thì gửi yêu cầu mới.
- Nếu muốn đổi: Lưu đề xuất sai nhưng đánh dấu và chặn nút áp dụng. Lợi: người dùng vẫn thấy được phần AI làm. Hại: dữ liệu rác nằm trong hệ thống, dễ bị áp dụng nhầm.

### DEC-094 - Thành viên chỉ được gửi đề xuất dạng "thủ công"
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Một thành viên có thể gửi nội dung tùy ý và tự gắn nhãn "do AI tạo", vượt qua kiểm tra cấu trúc. Như vậy nguồn gốc dữ liệu không đáng tin.
- Đã quyết: Thành viên chỉ được gửi đề xuất với nhãn "thủ công". Nhãn "AI" chỉ đến từ bộ kết nối AI, nơi có kiểm tra cấu trúc và ghi nguồn gốc. Giao diện không đổi.
- Nếu muốn đổi: Cho thành viên gắn nhãn "AI" nhưng kiểm cấu trúc. Lợi: linh hoạt hơn. Hại: không biết chắc nội dung nào thật sự do AI tạo.

### DEC-095 - Câu hỏi và giả định của thành viên cũng chỉ là "thủ công"
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: DEC-094 chỉ xử lý đề xuất. Câu hỏi và giả định vẫn cho thành viên tự gắn nhãn "AI".
- Đã quyết: Thành viên ghi câu hỏi và giả định chỉ với nhãn "thủ công". Nhãn "AI" trong phần khám phá yêu cầu chỉ đến từ bộ kết nối AI. Dữ liệu cũ không bị đụng.
- Nếu muốn đổi: Giữ nhãn "AI" cho câu hỏi và giả định. Lợi: không có. Hại: nguồn gốc dữ liệu lại không đáng tin như trước DEC-094.

### DEC-096 - PR chỉ đổi dòng trạng thái tự sinh không cần agent review
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Có PR chỉ cập nhật một đoạn trạng thái do công cụ tự sinh. Quy tắc cũ vẫn đòi agent review, dù kiểm tra tự động đã chứng minh đoạn đó đúng.
- Đã quyết: PR chỉ đổi đúng đoạn tự sinh đó thì miễn agent review. Mọi thay đổi khác, kể cả sửa tay đoạn đó, vẫn cần review.
- Nếu muốn đổi: Bỏ miễn trừ, review mọi PR. Lợi: quy tắc đơn giản, không ngoại lệ. Hại: tốn thời gian review thứ mà máy đã kiểm.

### DEC-097 - Kiểm soát quyền vào kho code
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-424
- Chuyện gì: Bạn muốn mọi người (người hoặc agent) trừ bạn phải sửa qua PR và cần người khác duyệt. Kiểm tra cho thấy chỉ một nhánh có bảo vệ, và người có quyền ghi có thể tự làm kiểm tra duyệt đi qua.
- Đã quyết: Thay đổi phần cấu hình CI phải có người sở hữu code duyệt (PR của bạn thì Demo duyệt), áp dụng sau bản sửa 0.8. Ngay bây giờ: khóa các tag lưu vết và nhánh cũ, không ai xóa hay sửa được. Thành viên mới chỉ được quyền đọc, không được quyền ghi, đến khi quy tắc mới chạy.
- Nếu muốn đổi: Dùng duyệt bắt buộc có sẵn của GitHub và cho bạn quyền vượt. Lợi: đơn giản, GitHub tự làm. Hại: quyền vượt cũng bỏ qua cả kiểm tra tự động.
- Nên xem lại: có

### DEC-098 - Agent nên có tài khoản GitHub riêng (về nguyên tắc)
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-145, DEC-389
- Chuyện gì: Mọi việc của agent chạy dưới tài khoản của bạn, nên GitHub coi đó là PR của bạn và merge không cần người duyệt.

### DEC-099 - Chỉ tính lượt duyệt từ danh sách người được chỉ định
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Hệ thống đếm lượt duyệt của bất kỳ ai khác tác giả, kể cả người chỉ có quyền đọc. Vậy một người ngoài có thể duyệt cho qua một PR.
- Đã quyết: Chỉ lượt duyệt của người trong danh sách cố định mới được tính. Danh sách đọc từ nhánh chính, nên một PR không thể tự thêm người duyệt cho mình. Áp dụng sau Gate 1 của bản 0.8. Bạn cũng yêu cầu kit SDD hỏi và kiểm các giá trị riêng của từng dự án (ai là người duyệt, ai giữ quyền cao nhất) khi cài.
- Nếu muốn đổi: Dùng tính năng người duyệt bắt buộc của GitHub. Lợi: không cần tự viết kiểm tra. Hại: phụ thuộc cấu trúc team của GitHub, hoặc Demo phải duyệt mọi PR của bạn.
- Nên xem lại: có

### DEC-100 - Danh sách người duyệt là bạn và Demo
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: DEC-099 ghi hai chi tiết mà bạn chưa chọn: ai trong danh sách và khi nào bắt đầu.
- Đã quyết: Danh sách gồm bạn và Demo, bắt đầu từ Gate 1 của bản 0.8. Trước đó, bất kỳ ai khác tác giả duyệt đều được tính.
- Nếu muốn đổi: Bật danh sách ngay. Lợi: đóng lỗ hổng sớm hơn. Hại: trái với văn bản hiến chương đang có hiệu lực.

### DEC-101 - Ưu tiên việc SDD trước
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-118
- Chuyện gì: Bạn muốn dùng SDD cho các dự án khác sớm nhất có thể, qua các kênh phân phối của CyberOS.
- Đã quyết: Việc SDD (kit, phân phối, kiểm tra quy trình, bản sửa 0.8) và việc đóng mọi phát hiện kiểm toán được làm trước. Một phát hiện chỉ tính là đã xử lý khi có bằng chứng.
- Nếu muốn đổi: Ưu tiên tính năng sản phẩm CyberOS trước. Lợi: sản phẩm ra sớm hơn. Hại: SDD chưa dùng được cho dự án khác.

### DEC-102 - Dự án ngoài chỉ có giao diện chỉ-đọc
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-166
- Chuyện gì: Câu hỏi là dự án ngoài cài kit SDD có được giao diện web riêng không.

### DEC-103 - Kit SDD phân phối kín, không mã nguồn mở
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-105
- Chuyện gì: Cần chọn cách đưa kit SDD ra ngoài CyberSkill. Bạn muốn sau này có thể thu tiền từ các module.
- Đã quyết: Kit không công khai. Mỗi dự án ngoài được cấp quyền riêng. Hồ sơ và code của CyberOS không bao giờ nằm trong bản phát hành. Cần có điều khoản khách hàng (giấy phép) trước khi giao cho dự án ngoài đầu tiên.
- Nếu muốn đổi: Mở mã nguồn (ví dụ giấy phép Apache). Lợi: dễ lan rộng, cộng đồng đóng góp. Hại: mất khả năng thu tiền và kiểm soát.
- Nên xem lại: có

### DEC-104 - Cách làm việc: hỏi quyết định kèm lựa chọn, làm theo lô và song song
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-168
- Chuyện gì: Bạn muốn agent hỏi quyết định một cách rõ ràng và làm việc nhanh hơn.
- Đã quyết: Mỗi quyết định được hỏi kèm các lựa chọn, ưu nhược điểm và một đề xuất. Các câu hỏi độc lập có thể hỏi cùng lúc. Việc làm theo lô (một PR mỗi lô, một commit mỗi việc) và song song khi có thể.
- Nếu muốn đổi: Hỏi từng câu một. Lợi: Bạn tập trung hơn. Hại: chậm hơn khi có nhiều câu độc lập.

### DEC-105 - Kit được cài từ kênh của CyberOS, không chép vào dự án
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-108, DEC-110
- Chuyện gì: Bạn muốn giữ mọi thứ trong CyberOS mà khách vẫn nhận cập nhật tự động "như Apple".
- Đã quyết: Mỗi bản kit được CyberOS ký số. Dự án chỉ lưu hồ sơ của mình và số phiên bản kit. Kit được tải về khi chạy, kiểm chữ ký rồi mới dùng, có token giấy phép. Một quy trình tự động mở PR khi có phiên bản mới. Cách này thay cho ý tưởng kho kit riêng ở DEC-103.
- Nếu muốn đổi: Gửi bản sao kit đã ký cho từng dự án. Lợi: không phụ thuộc kênh tải. Hại: code kín nằm trong mọi dự án, dự án công khai sẽ lộ code.

### DEC-106 - Dự án gam chạy thử kit SDD
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Cần một dự án thật để thử kit SDD. Dự án gam đang dùng phiên bản CyberOS cũ.
- Đã quyết: gam là dự án thử đầu tiên. Trước tiên dọn sạch phần CyberOS cũ và file thừa, rồi cài kit theo cách của DEC-105. Hồ sơ SDD của gam sẽ công khai vì gam công khai, còn kit vẫn kín. Điều kiện thêm ở DEC-123.
- Nếu muốn đổi: Chạy song song CyberOS cũ và SDD. Lợi: ít rủi ro gián đoạn. Hại: hai hệ thống chồng nhau, khó biết cái nào đúng.

### DEC-107 - Kit đăng trên kho gói của GitHub
- Loại: Kỹ thuật nội bộ
- Trạng thái: Đã sửa bởi DEC-110
- Chuyện gì: Chọn định dạng gói cho kit: một gói trên kho của GitHub, tải bằng một chương trình nhỏ không cần cài thêm công cụ.

### DEC-108 - Tên gói kit, bộ cài nhỏ, và chỉ bạn phát hành
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Cần chốt tên gói, cách bộ cài đến được dự án, và ai được phát hành phiên bản mới.
- Đã quyết: Gói tên "sdd-kit". Mỗi dự án lưu một file cài nhỏ chỉ để tải và kiểm chữ ký. Một phiên bản mới chỉ ra đời khi bạn gắn tag phát hành. Agent không bao giờ gắn tag.
- Nếu muốn đổi: Phát hành tự động sau mỗi lần merge. Lợi: nhanh, không cần bạn. Hại: mất bước kiểm soát của người, dễ phát hành bản lỗi.

### DEC-109 - Agent gợi ý tiêu đề, mô tả và lời nhắc review cho PR
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-169
- Chuyện gì: Bạn muốn khi đến lúc mở PR, agent gợi ý sẵn nội dung để bạn đỡ phải viết.
- Đã quyết: Agent đưa tiêu đề, mô tả lấy từ hồ sơ, và (khi cần agent review) lời nhắc sẵn cho phiên review. Lúc đó bạn vẫn tự mở PR. Sau này DEC-169 cho agent tự mở PR.

### DEC-110 - Dự án công khai đọc kit bằng token chỉ-đọc riêng
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Với dự án công khai, người ngoài có thể tạo bản sao và chạy quy trình để lấy kit kín và in ra công khai.
- Đã quyết: Dự án công khai chỉ đọc kit bằng một token chỉ-đọc lưu dạng bí mật, và người ngoài không bao giờ nhận được bí mật đó. Gói kit không cấp quyền trực tiếp cho dự án công khai. Dự án kín vẫn được cấp quyền trực tiếp.
- Nếu muốn đổi: Chuyển gam thành dự án kín. Lợi: đơn giản, không cần token. Hại: mất tính công khai của gam.

### DEC-111 - Xóa 18 bí mật cũ của CyberOS bản 1
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: 18 bí mật cũ (mật khẩu, khóa) của CyberOS bản 1 có thể bị lộ cho bất kỳ ai có quyền ghi. Quyết định: Bạn xem lại, đổi khóa nào còn dùng, rồi xóa.

### DEC-112 - Chỉ bạn được tạo, sửa, xóa tag phát hành kit
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Ai tạo được tag phát hành kit thì người đó ký được một bản kit. Hiện nhiều người có thể làm việc này.
- Đã quyết: Một quy tắc của GitHub khóa các tag phát hành kit. Chỉ một team có duy nhất bạn được vượt qua. Admin vẫn có thể đổi quy tắc này.
- Nếu muốn đổi: Không cho ai vượt, bạn tự thêm mình mỗi lần phát hành. Lợi: chặt hơn. Hại: thêm bước thủ công mỗi lần.

### DEC-113 - Chuyển 18 bí mật cũ vào môi trường bảo vệ
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-114
- Chuyện gì: Một phiên ghi nhận các bí mật còn dùng, nên đề xuất chuyển chúng vào khu bảo vệ thay vì xóa.

### DEC-114 - 18 bí mật cũ đã chết; DEC-111 hoàn tất, DEC-113 bị hủy
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Hai phiên ghi hai câu trả lời trái nhau. Bạn xác nhận các bí mật đã không còn dùng, nên việc xóa theo DEC-111 là xong.

### DEC-115 - gam cài kit với các giá trị đã chọn
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Khi cài kit cho gam, cần chốt vài giá trị. Tám nhân viên có quyền ghi ở gam có thể đọc token kit, tức là đọc được kit kín.
- Đã quyết: Chấp nhận rủi ro này, vì nhân viên là người trong công ty. Người ngoài vẫn không lấy được token. Demo là người review bằng chứng của gam. PR của bạn miễn duyệt như ở CyberOS. Kit được sửa để cho phép cả thư mục gốc là nơi chứa code.
- Nếu muốn đổi: Đặt token sau bước bạn duyệt mỗi lần chạy. Lợi: nhân viên không tự đọc được kit. Hại: mỗi lần chạy kiểm tra đều phải chờ bạn.

### DEC-116 - Dự án AI thử nghiệm tách ra kho riêng
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (việc chuyển kho đã thay bằng DEC-667, theo cách đọc của chúng tôi)
- Chuyện gì: Một kỹ sư làm một mảng AI (nhiều PR nháp) nằm ngoài quy trình SDD và chưa được duyệt kế hoạch.
- Đã quyết: Mảng AI là thử nghiệm, chuyển sang kho riêng, không merge vào CyberOS cho đến khi có bản sửa nền tảng và Gate 1 cho nó. Kiểm tra tự động từ chối mọi thay đổi ngoài các thư mục SDD quản lý. Không có ngoại lệ nào cho việc dùng AI trên cloud.
- Nếu muốn đổi: Giữ mảng AI trong kho CyberOS trên nhánh riêng. Lợi: kỹ sư làm tiếp dễ hơn. Hại: kỹ sư giữ quyền ghi trên CyberOS, trái với DEC-097.

### DEC-117 - Chỉ bạn và Demo giữ quyền ghi trên CyberOS
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-130 và DEC-668
- Chuyện gì: Kiểm tra cho thấy mười tài khoản có quyền ghi, nên quy tắc của DEC-097 thực ra chưa chạy. Quyết định: hạ mọi tài khoản khác xuống quyền phân loại (không ghi được).

### DEC-118 - Thứ tự đến Gate 2 đầu tiên
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Cần đặt các bước đến lần nghiệm thu (Gate 2) đầu tiên vào kế hoạch.
- Đã quyết: Thứ tự là: bản sửa 0.8 qua Gate 1, rồi môi trường xem trước (cần duyệt riêng), bản giao hàng tích hợp, Demo review bằng chứng, rồi Gate 2. Một việc nhập dữ liệu không nằm trong Gate 2 đầu tiên.

### DEC-119 - Duyệt điều kiện hoàn thành kiểm toán lần 4 và cho làm 4 lô sửa
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Kiểm toán lần 4 đề xuất điều kiện hoàn thành và bốn lô sửa (hồ sơ, bảo mật, giao diện, kiểm tra).
- Đã quyết: Bạn duyệt cả bốn lô. Mỗi sửa là một commit kèm test chứng minh lỗi. Không đẩy lên, không merge, không đổi cài đặt nếu bạn chưa cho phép từng việc.

### DEC-120 - File đính kèm lưu trong kho lưu trữ kín
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Tính năng đính kèm bằng chứng cần một nơi lưu file thật.
- Đã quyết: File lưu trong một kho kín của Supabase, chỉ thành viên dự án mới xem được. Làm trên môi trường thử trước, lên môi trường thật chỉ khi bạn cho phép. Không thêm chi phí.
- Nếu muốn đổi: Hoãn tính năng đính kèm. Lợi: ít việc trước mắt. Hại: chặn một tiêu chí nghiệm thu ở Gate 2.

### DEC-121 - Các lỗ hổng đặc tả của kiểm toán lần 4 vào bản sửa 0.8
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Kiểm toán lần 4 tìm ra vài chỗ đặc tả còn thiếu (trợ năng, giới hạn mã ghép nối, quyền đọc trước khi được nhận, trạng thái từ chối, kit là sản phẩm hay không).
- Đã quyết: Tất cả vào bản sửa 0.8, để một lần review và một Gate 1 giải quyết hết. Lỗi code không cần đổi văn bản thì sửa ngay.

### DEC-122 - Bốn quy tắc làm việc được ghi rõ
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-408 và DEC-670
- Chuyện gì: Kiểm toán thấy một số thói quen làm việc chưa được viết thành quy tắc.
- Đã quyết: (1) PR có agent review được merge khi không còn lỗi mức trung bình trở lên, lỗi nhỏ sửa ở PR sau. (2) Mọi thay đổi cài đặt GitHub, Supabase, Vercel phải có một dòng quyết định trước và một dòng xác nhận sau. (3) Phiên phân tích và phiên viết code là hai phiên khác nhau. (4) Demo review bằng chứng có hạn trước Gate 2.
- Nếu muốn đổi: Cho phép merge khi còn lỗi trung bình, có ghi lại. Lợi: nhanh hơn. Hại: lỗi thật có thể vào sản phẩm.
- Nên xem lại: có

### DEC-123 - Trước khi chạy thử kit: giấy phép, quản lý khóa ký, token mới
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-131
- Chuyện gì: Kiểm toán thấy kit chưa có điều khoản khách hàng, chưa có cách giữ và thu hồi khóa ký, và token đang dùng quá rộng.
- Đã quyết: Việc chạy thử ở gam chờ ba thứ: điều khoản giấy phép, quy trình giữ, đổi và thu hồi khóa ký, và token chỉ-đọc mới. Các sửa code của kit vào bản phát hành tiếp theo, chỉ bạn gắn tag.
- Nếu muốn đổi: Chạy thử ngay và sửa song song trước khi có khách ngoài. Lợi: thử sớm hơn. Hại: chạy khi chưa có giấy phép và chưa có cách thu hồi khóa nếu lộ.
- Nên xem lại: có

### DEC-124 - Xử lý các phát hiện kiểm toán lần 4 chưa sửa
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt cách xử lý từng phát hiện còn lại (hoãn, chấp nhận, hoặc sửa sau), mỗi cái có người chịu trách nhiệm và hạn.

### DEC-125 - Trừ ngân sách AI theo chi phí nhà cung cấp báo
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-128
- Chuyện gì: Khi việc AI xong, cần biết trừ ngân sách theo con số nào. Quyết định ban đầu: theo chi phí được báo, không có thì theo ước tính.

### DEC-126 - Cờ bảo trì khi đang khôi phục hệ thống
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-452
- Chuyện gì: Khi đang khôi phục dữ liệu, hệ thống cần ngừng nhận thay đổi.
- Đã quyết: Một cờ bảo trì cấp tổ chức nằm trong cơ sở dữ liệu. Khi bật, mọi thao tác ghi bị từ chối và giao diện hiện trạng thái chỉ-đọc. Bật và tắt không cần triển khai lại.
- Nếu muốn đổi: Dùng biến cấu hình lúc triển khai. Lợi: đơn giản. Hại: phải triển khai lại, và vẫn có đường ghi trực tiếp không bị chặn.

### DEC-127 - Bằng chứng có file đính kèm phải ghi đủ người làm, thời điểm, dấu vân tay
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bằng chứng có các trường người thực hiện, thời điểm quan sát và mã kiểm của kết quả. Chưa rõ khi nào bắt buộc.
- Đã quyết: Bắt buộc với bằng chứng có file đính kèm, tùy chọn với loại khác.
- Nếu muốn đổi: Bắt buộc với mọi bằng chứng. Lợi: hồ sơ đầy đủ hơn. Hại: phải sửa cơ sở dữ liệu và luồng làm việc hiện tại.

### DEC-128 - Việc AI trả phí luôn trừ ngân sách theo ước tính
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Theo DEC-125, nếu bộ kết nối báo chi phí bằng 0 thì việc AI trả phí không bị trừ ngân sách, tức là vượt được trần chi tiêu.
- Đã quyết: Việc AI trả phí luôn trừ ngân sách theo số ước tính. Chi phí được báo chỉ lưu để báo cáo. Model miễn phí vẫn được hoàn lại phần giữ chỗ.
- Nếu muốn đổi: Trừ theo chi phí thật nhưng có mức sàn. Lợi: số liệu sát thực tế hơn. Hại: phức tạp hơn và vẫn có kẽ hở nhỏ.
- Nên xem lại: có

### DEC-129 - Tạm giữ mảng AI tại chỗ chờ bạn review
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-667 (theo cách đọc của chúng tôi)
- Chuyện gì: Mảng AI của một kỹ sư (DEC-116) có thêm một PR rất lớn. Bạn muốn tự xem trước khi chuyển đi.
- Đã quyết: Chưa chuyển mảng AI sang kho riêng. Không phần nào được merge vào CyberOS trong lúc chờ. Kiểm tra tự động vẫn chặn mọi thay đổi của mảng này.
- Nếu muốn đổi: Chuyển ngay sang kho riêng. Lợi: kho CyberOS sạch ngay. Hại: chuyển trước khi bạn hiểu công việc của kỹ sư.

### DEC-130 - Hạ quyền team chính; giữ hai ngoại lệ
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-667 và DEC-668
- Chuyện gì: Khi thực hiện DEC-117, thấy hai người là chủ tổ chức trên GitHub (không hạ quyền được ở mức kho) và một kỹ sư cần quyền ghi cho mảng AI.
- Đã quyết: Team chính bị hạ xuống quyền phân loại. Kỹ sư mảng AI giữ quyền ghi. Hai chủ tổ chức giữ quyền admin. Cả hai ngoại lệ là rủi ro được chấp nhận, theo dõi đến khi quy tắc người sở hữu code chạy.
- Nếu muốn đổi: Hạ cả hai chủ tổ chức xuống thành viên thường. Lợi: chỉ bạn và Demo có quyền cao. Hại: hai người đó mất quyền quản trị tổ chức.
- Nên xem lại: có

### DEC-131 - Bản kit tiếp theo là 0.2.0; email liên hệ chung của công ty
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bản kit có đổi mẫu quy trình, nên theo quy tắc đánh số phải tăng số phiên bản phụ. Kit cũng cần một địa chỉ liên hệ đầu tiên.
- Đã quyết: Bản phát hành tên 0.2.0. Địa chỉ liên hệ là email chung của công ty. Chỉ bạn gắn tag.
- Nếu muốn đổi: Giữ số 0.1.3 và ghi ngoại lệ. Lợi: không đổi tài liệu. Hại: trái quy tắc đánh số của chính kit.

### DEC-132 - Gate 2 chỉ tính các lần chạy của người được khai báo
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-133, DEC-134
- Chuyện gì: Trước đây bất kỳ thành viên nào ghi một lần chạy cũng có thể chặn vĩnh viễn Gate 2 của người khác. Quyết định: chỉ tính lần chạy của người mà bản giao hàng khai báo.

### DEC-133 - Bản giao hàng tự nêu các lần chạy tạo ra nó
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-134, DEC-135
- Chuyện gì: Khi nộp, bản giao hàng nêu tên các lần chạy. Gate 2 tính cả các lần đó, và người vận hành cũng tính là người được khai báo.

### DEC-134 - Tính cả lần chạy của người nộp, chỉ tính trước lúc nộp
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-135, DEC-136
- Chuyện gì: Review thấy người nộp có thể né kiểm tra bằng cách khai báo người khác. Quyết định: tính cả lần chạy của người nộp, và chỉ những lần ghi trước lúc nộp.

### DEC-135 - Cách so khớp mã phiên bản giữa lần chạy và bản giao hàng
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-139
- Chuyện gì: Người nộp có thể viết mã phiên bản khác đi một chút để giấu lần chạy của mình. Quyết định: so khớp sau khi bỏ khoảng trắng, không phân biệt hoa thường, và chấp nhận mã rút gọn.

### DEC-136 - Lần chạy ngoài phạm vi không chặn, nhưng người duyệt phải xác nhận đã thấy
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Vẫn còn lần chạy của một thành viên không ai khai báo, có thể làm việc ngoài phạm vi đã duyệt mà không ai thấy.
- Đã quyết: Những lần chạy đó không chặn nghiệm thu. Nhưng người duyệt phải xác nhận từng lần trong quyết định nghiệm thu, nếu không thì bị từ chối. Quyết định Gate 2 ghi lại các lần đã xác nhận.
- Nếu muốn đổi: Tính mọi lần chạy, ai ghi cũng vậy. Lợi: không bỏ sót gì. Hại: một thành viên lại có thể chặn Gate 2 của người khác.

### DEC-137 - Chỉ chủ của bản giao hàng mới thêm phiên bản mới
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bất kỳ thành viên nào cũng có thể thêm phiên bản vào bản giao hàng của người khác, làm bản trước không nghiệm thu được.
- Đã quyết: Chỉ người tạo, người đã nộp, và người được khai báo mới thêm phiên bản. Người khác phải tạo bản giao hàng mới.
- Nếu muốn đổi: Cho phép cả người duyệt thêm phiên bản. Lợi: người duyệt cứu được bản giao hàng bị bỏ dở. Hại: thêm một người có thể làm xáo trộn bản giao hàng.

### DEC-138 - Giữ nguyên cách so khớp của DEC-135
- Loại: Ghi nhận
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bạn xác nhận mã rút gọn chỉ có chữ số vẫn được so khớp, vì loại bỏ chúng sẽ giấu một số lần chạy thật.

### DEC-139 - Mã phiên bản của lần chạy chỉ được chứa ký tự cơ bản
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-140
- Chuyện gì: Ký tự ẩn có thể làm hai mã trông giống nhau mà không khớp. Quyết định: khi ghi lần chạy, chỉ nhận chữ, số và ký hiệu cơ bản trên bàn phím.

### DEC-140 - Quy tắc ký tự cơ bản áp dụng cả cho bản giao hàng
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: DEC-139 chỉ chặn phía lần chạy. Người nộp vẫn có thể giấu lần chạy bằng ký tự ẩn trong mã của bản giao hàng.
- Đã quyết: Bản giao hàng cũng chỉ nhận mã phiên bản gồm ký tự cơ bản. Các bản đã nộp trước đó giữ nguyên.
- Nếu muốn đổi: Chấp nhận ký tự đặc biệt và ghi lại rủi ro. Lợi: linh hoạt hơn. Hại: lại mở đường giấu lần chạy.

### DEC-141 - Kiểm tra việc agent có tài khoản riêng trước bản sửa 0.8
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn chọn kiểm tra ngay chi phí và khả năng cho agent dùng tài khoản GitHub riêng, trước khi viết bản sửa 0.8.

### DEC-142 - Kit SDD là công cụ quy trình, chưa phải sản phẩm giao khách
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-165
- Chuyện gì: Kiểm toán hỏi kit là công cụ nội bộ hay sản phẩm. Quyết định: là công cụ quy trình, dùng ở gam là thử nghiệm, chưa giao tổ chức ngoài nào cho đến khi nền tảng sản phẩm được sửa.

### DEC-143 - Bản sửa 0.8 không tách phần hậu cần khỏi hiến chương
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-155
- Chuyện gì: Hồ sơ và hiến chương ngày càng dài. Bạn chọn không xử lý trong bản 0.8 để gói sửa nhỏ gọn.

### DEC-144 - Người chưa được nhận không đọc được chính sách tổ chức và danh mục model
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Người đã đăng nhập nhưng chưa được nhận vào tổ chức vẫn đọc được chính sách tổ chức và danh mục model AI. Cũng chưa rõ cách ghi một quyết định từ chối.
- Đã quyết: Hai loại dữ liệu đó được bảo vệ, người chưa được nhận không đọc được. "Yêu cầu sửa" không phải là một trạng thái lưu. Một quyết định từ chối được ghi vào nhật ký quyết định.
- Nếu muốn đổi: Cho mọi người đã đăng nhập đọc. Lợi: đơn giản. Hại: lộ thông tin cấu hình cho người chưa được nhận, kiểm toán không khuyến nghị.

### DEC-145 - Agent tạm dùng tài khoản của bạn
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-389
- Chuyện gì: Sau khi kiểm tra, bạn chọn để agent tiếp tục chạy dưới tài khoản của bạn, chấp nhận lỗ hổng, vì tài khoản riêng tốn phí và cần nhiều bước cài.

### DEC-146 - Sau thao tác làm mới màn hình, con trỏ quay về đúng chỗ
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Yêu cầu trợ năng nói con trỏ phải về "một phần tử xác định" nhưng không nói phần tử nào và không có cách kiểm.
- Đã quyết: Sau thao tác làm mới, con trỏ về nút vừa bấm. Nếu nút đó không còn, con trỏ về thông báo kết quả. Có test tự động kiểm điều này.
- Nếu muốn đổi: Bỏ yêu cầu về con trỏ, chỉ giữ nhãn và thông báo. Lợi: ít việc. Hại: người dùng trình đọc màn hình bị lạc sau mỗi thao tác.

### DEC-147 - Review của Demo cho bản 0.8 vẫn được tính
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Demo chép mã kiểm từ một báo cáo thay vì tự chạy. Bạn chấp nhận vì mã khớp với lần chạy của agent, và yêu cầu Demo tự chạy từ lần sau.

### DEC-148 - Thông qua hiến chương bản 0.7
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn thông qua hiến chương bản 0.7, đưa các quy tắc về duyệt, người sở hữu code, tách phiên và thay đổi cài đặt vào văn bản.

### DEC-149 - Gate 1 duyệt bản sửa 0.8
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt Gate 1 cho bản sửa 0.8, trả hết các khoản nợ đặc tả đang mở, sau khi Demo review không còn lỗi.

### DEC-150 - Bật yêu cầu người sở hữu code duyệt trên nhánh chính
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Đây là bước thực hiện DEC-097 trên cài đặt GitHub, sau khi file người sở hữu code và danh sách người duyệt đã vào.
- Đã quyết: PR đổi cấu hình CI cần một người sở hữu code khác tác giả duyệt (PR của bạn thì Demo duyệt). Mọi PR khác vẫn merge khi kiểm tra tự động đạt. Bạn tự đổi cài đặt, agent đọc lại để xác nhận.
- Nếu muốn đổi: Không bật. Lợi: Bạn không phải chờ Demo. Hại: ai có quyền ghi cũng sửa được cấu hình kiểm tra mà không ai duyệt.

### DEC-151 - Lượt duyệt cũ mất hiệu lực khi có commit mới
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Một lượt duyệt cho commit cũ vẫn còn tác dụng sau khi có người đẩy thêm thay đổi.
- Đã quyết: Khi có commit mới, các lượt duyệt cũ bị hủy. Thực tế chỉ ảnh hưởng PR đổi cấu hình CI và PR của người khác bạn.
- Nếu muốn đổi: Yêu cầu duyệt lại lần đẩy mới nhất. Lợi: chặt hơn nữa. Hại: có thể làm mọi PR của bạn phải chờ người khác duyệt.

### DEC-152 - Đẩy 47 file cập nhật cơ sở dữ liệu lên môi trường thật trong một lần
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Có 47 file cập nhật cơ sở dữ liệu cần đưa lên môi trường thật. Quyết định: đẩy một lần theo đúng thứ tự đã chạy ở môi trường thử, bạn cho phép riêng sau.

### DEC-153 - Bản thử của SDD ưu tiên giao diện web
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Cần chọn hướng cho bản thử: làm việc chính trên giao diện web hay trên kho code và agent.
- Đã quyết: Công việc thật chuyển vào ứng dụng web. Agent viết code nhận file bàn giao và trả kết quả theo DEC-154. Kho code chỉ giữ phần quy trình tối thiểu. Người review không biết code cũng tham gia được.
- Nếu muốn đổi: Ưu tiên kho code và agent. Lợi: hợp với lập trình viên, ít phải xây giao diện. Hại: người không biết code khó tham gia, và cần sửa nền tảng sản phẩm.
- Nên xem lại: có

### DEC-154 - Kết quả của agent trả về bằng file, người tải lên và nộp
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Cần chọn cách đưa kết quả của agent viết code vào hệ thống.
- Đã quyết: Agent tạo một file kết quả. Một người tải file lên form giao hàng, form tự điền sẵn, người đó kiểm và nộp bằng tài khoản của mình. Agent nộp trực tiếp qua API chờ đến sau khi sẵn sàng.
- Nếu muốn đổi: Cho agent nộp qua API bằng token giới hạn. Lợi: nhanh, không cần người thao tác. Hại: mất người chịu trách nhiệm, cần sửa nền tảng và review bảo mật.
- Nên xem lại: có

### DEC-155 - Giảm tải hồ sơ
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-408
- Chuyện gì: Hồ sơ dự án quá dài, mỗi phiên agent khó đọc hết.
- Đã quyết: Dòng tiến độ đã đóng được chuyển nguyên văn sang file lưu trữ theo tháng, kèm mã kiểm. Mỗi phiên ghi một dòng ở cuối. Mỗi dòng ngắn khoảng 400 ký tự. File trạng thái chỉ giữ hiện trạng. Lỗi nhỏ gom theo tháng (phần này sau đó bị DEC-408 thay). Mục tiêu dài hạn là đưa hồ sơ vào chính ứng dụng SDD.
- Nếu muốn đổi: Chỉ lưu trữ theo tháng. Lợi: ít thay đổi. Hại: mỗi tháng vẫn quá dài cho một phiên.

### DEC-156 - Gate 1 duyệt bản sửa 0.9
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt Gate 1 cho bản sửa 0.9, cho phép làm gói bản thử, sau khi Demo review không có lỗi chặn.

### DEC-157 - SDD 1.0 là gói tự cài cho từng khách hàng
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Cần định nghĩa mốc SDD 1.0: đủ để xây CyberOS và phân phối cho dự án khác.
- Đã quyết: SDD 1.0 là một bản phát hành có số phiên bản (ứng dụng web, cập nhật cơ sở dữ liệu, công cụ kit). Mỗi khách tự cài trên tài khoản cloud của mình, dữ liệu là của khách. Cài, nâng cấp và tạo admin đầu tiên không cần viết lệnh cơ sở dữ liệu. Có điều khoản giấy phép. Bản cloud dùng chung cho nhiều khách có thể làm sau 1.0.
- Nếu muốn đổi: Làm bản cloud dùng chung do CyberSkill vận hành. Lợi: khách dùng ngay, thu phí định kỳ dễ hơn. Hại: CyberSkill giữ dữ liệu của khách, phải lo bảo mật, vận hành và chi phí server.
- Nên xem lại: có

### DEC-158 - Cho phép dựng môi trường xem trước
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-159
- Chuyện gì: Cần một môi trường xem trước trên Vercel cho bản thử, nối với cơ sở dữ liệu thử, chỉ dữ liệu thử, không phát hành, không thêm chi phí.

### DEC-159 - Bản thử có cơ sở dữ liệu riêng chứa dữ liệu thật
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Công việc thử thật cần nơi lưu ổn định, không bị bộ test tự động xóa.
- Đã quyết: Bản thử dùng một nhánh cơ sở dữ liệu riêng, giữ lâu dài, chứa hồ sơ thật. Bộ test tự động không bao giờ chạy trên đó. Cập nhật chỉ khi bạn cho phép từng lần. Chi phí thêm khoảng 10 USD mỗi tháng.
- Nếu muốn đổi: Dùng chung cơ sở dữ liệu thử và tạm dừng test. Lợi: không tốn thêm. Hại: dữ liệu thật dễ bị test làm hỏng.
- Nên xem lại: có

### DEC-160 - Trang không được phép xem trả mã lỗi thật
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Cần chọn cách trả lời khi người đã đăng nhập mở một trang không được phép xem.
- Đã quyết: Người không phải thành viên dự án nhận lỗi "không tìm thấy", nên không biết dự án có tồn tại hay không. Thành viên thiếu quyền nhận lỗi "bị cấm". Người chưa đăng nhập vẫn thấy màn hình đăng nhập.
- Nếu muốn đổi: Luôn trả "không tìm thấy". Lợi: kín nhất. Hại: thành viên không biết là do thiếu quyền.

### DEC-161 - Gate 2 đầu tiên quyết thêm các tiêu chí 47 đến 56
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn chọn đưa các tiêu chí của gói bản thử vào cùng lần nghiệm thu Gate 2 đầu tiên.

### DEC-162 - Các câu hỏi mở của nền tảng sản phẩm bản 0.3
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bản nháp nền tảng 0.3 (phân phối SDD cho khách) còn nhiều câu hỏi mở.
- Đã quyết: Khách tự dùng tài khoản Supabase và Vercel của mình. Chỉ giao bản đã build, không giao mã nguồn. Chủ đầu tiên là email được cấu hình, khi đăng nhập lần đầu. Chỉ tài khoản Google công việc. Hợp đồng và quyền truy cập kênh nằm ngoài ứng dụng. Hỗ trợ hai phiên bản phụ mới nhất, sửa bảo mật cho cả hai. Khách tự nâng cấp và tự lo mục tiêu khôi phục. AI tắt mặc định, chỉ có hướng dẫn. Cài mới bắt đầu trống. Điều khoản giấy phép vẫn mở.
- Nếu muốn đổi: Ví dụ: chỉ hỗ trợ phiên bản mới nhất. Lợi: ít việc bảo trì. Hại: khách buộc phải nâng cấp liên tục.
- Nên xem lại: có

### DEC-163 - API cũng không tiết lộ dữ liệu có tồn tại hay không
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: DEC-160 chỉ áp dụng cho trang web, còn API vẫn có thể cho người ngoài biết một mục có tồn tại.
- Đã quyết: API trả "không tìm thấy" giống nhau cho người ngoài, dù mục có tồn tại hay không. Thành viên thiếu quyền vẫn nhận "bị cấm".
- Nếu muốn đổi: Giữ API như cũ. Lợi: ít việc. Hại: người ngoài dò được dự án nào tồn tại.

### DEC-164 - Gate 1 duyệt bản sửa 0.10
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt Gate 1 cho bản sửa 0.10 (chỉ sửa câu chữ và thêm tiêu chí cho Gate 2), Demo review không có lỗi.

### DEC-165 - Chấp nhận nền tảng sản phẩm bản 0.3
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn chấp nhận nền tảng sản phẩm 0.3, chỉ thêm phần phân phối SDD cho khách. Đây chưa phải là cho phép làm, chi tiền hay phát hành.

### DEC-166 - Tổ chức ngoài được tự cài SDD có giao diện đầy đủ
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Nền tảng 0.3 cho phép phân phối SDD, nên quyết định cũ ở DEC-102 cần thu hẹp lại.
- Đã quyết: Một tổ chức ngoài CyberSkill được tự cài SDD với giao diện tương tác đầy đủ, mỗi bản cài một tổ chức. Dự án chỉ dùng kit thì không có giao diện. Bản cloud dùng chung cho nhiều khách vẫn để sau, cần quyết định riêng.
- Nếu muốn đổi: Chỉ cho giao diện chỉ-đọc như DEC-102. Lợi: ít việc hỗ trợ. Hại: sản phẩm kém giá trị với khách.

### DEC-167 - Quy tắc bàn giao giữa các phiên
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Phiên sau, có thể trên máy khác, hay thiếu thông tin để làm tiếp.
- Đã quyết: Trước khi dừng, mỗi phiên ghi lại thứ phiên sau cần mà hồ sơ chưa có: nhánh hoặc PR, thứ tự bước tiếp, việc bị chặn và ai làm thay, lựa chọn chưa quyết, và ý muốn của bạn. Công cụ kiểm tra cảnh báo khi phiên kết thúc mà thiếu thông tin nhánh.
- Nếu muốn đổi: Chỉ ghi quy tắc, không có kiểm tra tự động. Lợi: ít việc. Hại: dễ quên, phiên sau lại thiếu thông tin.

### DEC-168 - Chế độ dẫn dắt: mỗi lần chỉ một bước cho bạn
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-333
- Chuyện gì: Bạn muốn mọi phiên (CyberOS và kit) đều dẫn bạn từng bước, và giải quyết việc cài máy mới.
- Đã quyết: Cuối mỗi câu trả lời, agent chỉ nêu một bước tiếp theo của bạn (một lệnh, một cú bấm, hoặc một quyết định). Quyết định là một câu hỏi có lựa chọn và đề xuất. Agent tự làm phần việc của mình giữa các bước. Máy mới chạy được toàn bộ kiểm tra sau một lệnh cài.

### DEC-169 - Agent tự đưa việc của mình đến lúc merge
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Trước đây agent không được mở hay merge PR, nên bạn phải làm nhiều bước tay.
- Đã quyết: Agent tự đẩy nhánh, mở PR dưới tài khoản của bạn, theo dõi kiểm tra tự động và sửa lỗi. Agent merge khi kiểm tra đạt, có agent review độc lập không còn lỗi trung bình trở lên, và Demo đã duyệt nếu đổi cấu hình CI. Agent không bao giờ đụng nhánh chính, tag, ghi đè lịch sử, tự duyệt, tự review hay đổi cài đặt. Đẩy cơ sở dữ liệu vẫn cần bạn cho phép.
- Nếu muốn đổi: Agent làm mọi thứ trừ bước merge. Lợi: Bạn vẫn là người quyết cuối cùng cho mỗi thay đổi. Hại: Bạn phải bấm merge cho từng PR, chậm hơn.
- Nên xem lại: có

### DEC-170 - Quyền của DEC-169 áp dụng cho mọi nơi agent chạy
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-176
- Chuyện gì: DEC-169 áp dụng cho mọi phiên bạn điều khiển dưới tài khoản GitHub của bạn (trên máy, điều khiển từ xa hay cloud). Phiên cloud ban đầu dùng một token riêng, sau đó DEC-176 đổi sang kết nối GitHub có sẵn của cloud.


### DEC-171 - Áp dụng hiến chương bản 0.8: agent AI tự đẩy và merge PR
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-285
- Chuyện gì: Hiến chương bản 0.7 chưa cho agent AI tự làm trọn các bước trên GitHub. Bạn muốn agent tự làm, trong mọi phiên do bạn điều khiển.
- Đã quyết: Bạn áp dụng hiến chương bản 0.8. Agent AI tự đẩy nhánh, mở PR, sửa lỗi kiểm tra, merge khi đủ điều kiện và xóa nhánh. Mỗi bước có đọc lại kết quả.

### DEC-172 - Gate 1 duyệt bản sửa đổi 0.11
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt gói tài liệu bản 0.11 sau khi reviewer độc lập kiểm tra và không thấy lỗi chặn.

### DEC-173 - Thiết bị kết nối không đoán được việc nào tồn tại
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-174
- Chuyện gì: Một thiết bị đã ghép nối có thể hỏi về một việc mà nó không giữ. Câu trả lời khác nhau làm lộ việc đó có tồn tại hay không.
- Đã quyết: Hệ thống trả cùng một câu trả lời "đã cũ" cho mọi việc mà thiết bị không giữ, dù việc đó có hay không. Hệ thống kiểm tra quyền giữ việc trước khi kiểm tra thành viên dự án.

### DEC-174 - Mở rộng DEC-173 cho các thao tác cùng loại
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Review sau DEC-173 thấy các thao tác báo kết quả và báo lỗi của thiết bị cũng có cùng lỗ hổng.
- Đã quyết: Mọi thao tác của thiết bị kết nối trả cùng câu trả lời "đã cũ" cho việc nó không giữ. Người ngoài không biết được việc nào có thật.
- Nếu muốn đổi: Trả lỗi rõ ràng "không tồn tại" hoặc "không có quyền". Lợi: dễ gỡ lỗi cho nhân viên kỹ thuật. Hại: thiết bị lạ có thể dò ra dữ liệu của khách hàng.
- Nên xem lại: có

### DEC-175 - Thao tác chỉ dành cho người duyệt giữ mã lỗi 403
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Một số thao tác chỉ người duyệt được làm. Với người ngoài dự án, chúng trả "cấm truy cập" thay vì "không tìm thấy".
- Đã quyết: Giữ nguyên, vì câu trả lời giống nhau cho dự án có thật và dự án không có, nên không lộ gì. Khi một thay đổi sau này chạm vào thao tác đó, thì chuyển sang "không tìm thấy".
- Nếu muốn đổi: Sửa ngay tất cả sang "không tìm thấy". Lợi: thống nhất với các chỗ khác. Hại: thêm việc ngay bây giờ mà không giảm rủi ro thật.

### DEC-176 - Phiên cloud dùng kết nối GitHub riêng, bỏ token chung
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Phiên agent AI chạy trên cloud từng dùng một token GitHub để thao tác. Token này là rủi ro nếu lộ.
- Đã quyết: Phiên cloud vào GitHub qua kết nối riêng do proxy cloud cấp. Bạn xóa token khỏi môi trường cloud. Bước nào proxy từ chối (ví dụ xóa nhánh) thì bạn tự làm.
- Nếu muốn đổi: Giữ token trong môi trường cloud. Lợi: agent tự làm được mọi bước. Hại: token lộ thì người khác có quyền vào kho mã của công ty.

### DEC-177 - Gõ "start" là đủ để bắt đầu phiên mới
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bạn phải dán một đoạn lệnh mở đầu dài ở mỗi phiên mới.
- Đã quyết: Tin nhắn đầu tiên chỉ có chữ "start" nghĩa là agent làm theo toàn bộ lệnh mở đầu trong hướng dẫn chung. Lệnh mở đầu chỉ nằm ở một chỗ.
- Nếu muốn đổi: Quay lại dán lệnh mỗi lần. Lợi: Bạn thấy rõ lệnh nào được chạy. Hại: tốn thời gian, dễ dán sai bản cũ.

### DEC-178 - Được sửa dòng tiến độ khi nhánh chưa merge
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Sổ ghi tiến độ là loại chỉ được thêm, không được sửa. Review tìm thấy dòng sai trên một nhánh chưa merge.
- Đã quyết: Dòng tiến độ trên nhánh chưa merge được sửa trước lần merge đầu, và việc sửa được ghi lại ở một dòng cùng nhánh. Khi đã vào nhánh chính thì chỉ được thêm, không sửa.
- Nếu muốn đổi: Không bao giờ sửa, chỉ thêm dòng đính chính. Lợi: lịch sử tuyệt đối không đổi. Hại: sổ có nhiều dòng sai và dòng đính chính, khó đọc hơn.

### DEC-179 - Sao lưu và kiểm tra định kỳ chạy trong chính ứng dụng
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Cần chạy định kỳ việc sao lưu dữ liệu 30 phút một lần, quét bản sao, kiểm tra sức khỏe và kiểm tra nhật ký hằng đêm.
- Đã quyết: Các việc này chạy bằng bộ hẹn giờ của nhà cung cấp hosting, trong chính bản triển khai của ứng dụng. Bản sao lưu vào kho file riêng tư. Không để mật khẩu cơ sở dữ liệu trên GitHub. Không phát sinh chi phí mới.
- Nếu muốn đổi: Chạy sao lưu bằng lịch của GitHub. Lợi: tách khỏi ứng dụng, dùng công cụ sao lưu chuẩn. Hại: phải để mật khẩu cơ sở dữ liệu trên GitHub, tăng rủi ro lộ dữ liệu khách hàng.
- Nên xem lại: có

### DEC-180 - Gate 1 duyệt bản sửa đổi 0.12 (gói phân phối)
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt bản 0.12, thêm gói công việc để phân phối sản phẩm cho tổ chức khác cài đặt.

### DEC-181 - Chủ sở hữu đầu tiên không tự động có quyền GOD
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Khi cài đặt mới, bước tạo chủ sở hữu đầu tiên có thể cho luôn quyền GOD (quyền cao nhất) hoặc không.
- Đã quyết: Chủ sở hữu đầu tiên chỉ nhận vai trò quản trị (S). Muốn có GOD, người đó tự cấp cho mình trên giao diện, như một hành động riêng có ghi lại, và chỉ khi việc cấp GOD đã được phép.
- Nếu muốn đổi: Cấp GOD ngay khi tạo chủ sở hữu đầu tiên. Lợi: đơn giản, ít bước. Hại: quyền cao nhất được trao mà không có hành động có chủ ý và dấu vết riêng.
- Nên xem lại: có

### DEC-182 - Review xong trên máy rồi mới đẩy lên, chỉ chạy kiểm tra một lần
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (câu "chưa chia test ra nhiều máy" được DEC-576 thay)
- Chuyện gì: Mỗi task chạy bộ kiểm tra tự động khoảng sáu lần, mất khoảng 40 phút chờ.
- Đã quyết: Agent review nhiều vòng trên máy cho đến khi không còn lỗi mức trung bình trở lên, rồi mới đẩy lên và mở PR. Bộ kiểm tra chỉ chạy một lần mỗi task. Dòng ghi chép và lỗi nhỏ đi cùng PR kế tiếp.
- Nếu muốn đổi: Đẩy lên sớm và review trên PR. Lợi: người khác thấy tiến độ sớm hơn. Hại: tốn thời gian chờ và chi phí chạy kiểm tra.

### DEC-183 - Cho phép tạo môi trường cài thử đầu tiên
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Cần một môi trường riêng để thử cài sản phẩm từ đầu.
- Đã quyết: Bạn tạo một cơ sở dữ liệu mới và một dự án hosting mới, gói miễn phí, chỉ chứa dữ liệu thử, không dùng cho việc khác. Không phát sinh chi phí.

### DEC-184 - Môi trường cài thử dùng bản dùng thử 14 ngày
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Gói hosting miễn phí có thể không chạy được việc hẹn giờ, và tài khoản đã có thẻ thanh toán.
- Đã quyết: Dự án cài thử chạy trong một nhóm riêng với bản dùng thử 14 ngày. Ngân sách tự dừng ở 1 USD. Bạn hạ gói hoặc xóa nhóm trước khi hết hạn để không bị tính tiền.

### DEC-185 - Khóa ký riêng cho bản thử
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-245
- Chuyện gì: Trình cài đặt từ chối mọi bản chưa được ký, mà khóa ký chính thức chưa có.
- Đã quyết: Bạn tạo một khóa riêng trên máy của mình, chỉ để ký bản thử cho môi trường thử. Agent không bao giờ giữ hay đọc phần bí mật của khóa.

### DEC-186 - Người ngoài nhóm cài thử, reviewer chỉ đánh giá
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Cần chứng minh một người ngoài nhóm cài được sản phẩm chỉ bằng hướng dẫn.
- Đã quyết: Một nhân viên IT không có vai trò trong dự án tự cài, chỉ dùng bản đã ký và hướng dẫn. Reviewer độc lập không cài mà chỉ đánh giá. Mọi câu hỏi chỉ được trả lời bằng cách chỉ vào hướng dẫn, và mỗi câu được ghi là chỗ thiếu của hướng dẫn.

### DEC-187 - Tài khoản đăng nhập và dự án Google riêng cho bài cài thử
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bài cài thử cần đăng nhập bằng Google mà không đụng vào hệ thống thật.
- Đã quyết: Người cài dùng tài khoản công việc của công ty. Đăng nhập thử dùng một dự án Google Cloud mới, chỉ cho bài thử này. Nếu cần thêm tài khoản trả phí thì phải có quyết định riêng.

### DEC-188 - Thêm người cài thử vào nhóm hosting, bạn quan sát
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-189
- Chuyện gì: Người cài thử cần quyền thành viên trong nhóm hosting, và cần một người quan sát ghi câu hỏi.
- Đã quyết: Người cài được thêm làm thành viên miễn phí trong thời gian dùng thử, rồi bị gỡ sau bài thử. Bạn quan sát, ghi câu hỏi, chỉ trả lời bằng cách chỉ vào hướng dẫn, không giải thích, không cầm bàn phím.

### DEC-189 - Người cài thử giữ quyền đến lần chạy lại
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Lần cài thử đầu dừng ở bước triển khai, cần chạy lại sau khi sửa.

### DEC-190 - Lần cài lại dùng cơ sở dữ liệu mới, giữ bằng chứng lần đầu
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Lần cài lại cần cơ sở dữ liệu trống, và dữ liệu lần đầu được giữ làm bằng chứng đến khi dọn dẹp.

### DEC-191 - Việc cần đọc lại từ dịch vụ ngoài phải có nguồn đọc
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Có việc mở được đóng lại chỉ dựa trên lời báo, không ai đọc lại sự thật từ GitHub, cơ sở dữ liệu hay hosting.
- Đã quyết: Việc nào cần đọc lại thì được đánh dấu khi mở. Khi đóng, phải ghi đọc ở đâu (ảnh chụp, API hay dòng lệnh) và dẫn kết quả. Công cụ kiểm tra từ chối đóng nếu thiếu. Thiếu đọc lại thì việc vẫn mở.
- Nếu muốn đổi: Chỉ giữ quy tắc viết, nhờ agent review phát hiện. Lợi: ít thủ tục hơn. Hại: dễ đóng việc dựa trên thông tin chưa kiểm chứng.

### DEC-192 - Điều khoản giấy phép quyết định sau, trước khi giao cho tổ chức ngoài
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-224 và DEC-299
- Chuyện gì: Sản phẩm chưa có điều khoản giấy phép cho tổ chức bên ngoài.
- Đã quyết: Điều khoản được đặt trước khi tổ chức bên ngoài đầu tiên nhận bản phát hành. Đến lúc đó bản phát hành chỉ có thông báo tạm, không cấp quyền gì, và chỉ dùng trong công ty và môi trường thử. Điều khoản do bạn hoặc luật sư quyết.
- Nếu muốn đổi: Đặt điều khoản ngay. Lợi: sẵn sàng bán sớm. Hại: tốn chi phí luật sư khi chưa có khách hàng.
- Nên xem lại: có

### DEC-193 - Kênh phát hành và khóa ký chính thức làm sau
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-220
- Chuyện gì: Kênh phát hành riêng, khóa ký chính thức và việc build tự động chưa cần ngay.
- Đã quyết: Các việc này làm cùng bản phát hành ra ngoài đầu tiên. Trong lúc chờ, môi trường thử dùng khóa ký bản thử.

### DEC-194 - Đánh giá mô hình AI làm sau Gate 2 đầu tiên
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Cần chọn làm đánh giá mô hình AI trước hay làm phần sẵn sàng cho Gate 2 trước.
- Đã quyết: Đánh giá AI làm sau Gate 2 đầu tiên. Đến lúc đó trợ giúp AI tắt mặc định và danh mục mô hình để trống.

### DEC-195 - Hai tiêu chí về AI chuyển sang Gate 2 sau
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Hai tiêu chí nghiệm thu về AI chỉ có thể chấm sau khi đánh giá AI xong.

### DEC-196 - Gate 2 đầu tiên gồm cả gói quyền GOD và bảo mật
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn chọn đưa bốn gói (quyền GOD, bảo mật, bằng chứng, chất lượng) vào Gate 2 đầu tiên.

### DEC-197 - Tiêu chí đọc dữ liệu xuất được chấm một phần
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Ở Gate 2 đầu tiên chỉ chấm phần đọc dữ liệu xuất, phần nhập phục hồi tin cậy được chấm sau.

### DEC-198 - Buổi đi thử của hai thành viên dùng bản xem trước riêng
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bản xem trước chính đang chứa dữ liệu thật của nhóm pilot, nên buổi đi thử dùng một bản xem trước riêng với dữ liệu thử và xóa sau Gate 2.

### DEC-199 - Bản 0.12 là chuẩn chấm mọi task ở Gate 2 đầu tiên
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Các task được duyệt ở nhiều bản khác nhau, nên cần chọn một bản làm chuẩn chấm.

### DEC-200 - Phần mã sinh tự động ghi là "không áp dụng"
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Ở Gate 2 đầu tiên mọi mã đều viết tay, nên phần mã sinh tự động ghi "không áp dụng" kèm một danh sách kiểm kê có dấu vân tay.

### DEC-201 - Chấp nhận thiếu một header bảo mật ở kho file
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-860 (với tệp của CHAT)
- Chuyện gì: Kho file của nhà cung cấp không gửi một header bảo mật, và ứng dụng không thêm được.
- Đã quyết: Chấp nhận và ghi là giới hạn đã biết. Rủi ro được chặn ở bước tải: file luôn tải về chứ không mở trên trình duyệt, file HTML bị từ chối, loại file phải khớp, link chỉ sống 60 giây.
- Nếu muốn đổi: Cho mọi lượt tải đi qua ứng dụng để thêm header. Lợi: đóng hẳn lỗ hổng. Hại: ứng dụng chịu thêm tải và chi phí, chậm hơn cho người dùng.
- Nên xem lại: có

### DEC-202 - Bốn lỗi giao diện sửa sau Gate 2 đầu tiên
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Buổi đi thử tìm bốn lỗi nhỏ (dữ liệu thử có email thật, thông báo sai, múi giờ lẫn lộn, tên đơn vị nhận đường dẫn máy); chúng được ghi lại và sửa sau Gate 2.

### DEC-203 - Ba task AI giao nhưng không chấm ở Gate 2 đầu tiên
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Ba task phụ thuộc tiêu chí AI chưa chấm được, nên chuyển sang Gate 2 sau.

### DEC-204 - Review bằng chứng cho Gate 2 đầu tiên
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Reviewer độc lập chấm 48 tiêu chí đều đạt, không có lỗi chặn; các bản review trước có trích dẫn sai không được tính.

### DEC-205 - Gate 1 duyệt bản sửa đổi 0.13
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt bản 0.13, ghi lại các quyết định về phạm vi Gate 2 đầu tiên vào tài liệu.

### DEC-206 - Review bằng chứng vẫn đúng cho bản giao thứ hai
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bản giao thứ hai chỉ đổi dòng bản sửa đổi chuẩn, nên reviewer xác nhận kết quả cũ vẫn đúng.

### DEC-207 - Gate 2 đầu tiên được chấp nhận
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn chấp nhận 55 task của bản giao đầu tiên dựa trên bằng chứng đã review; chấp nhận không có nghĩa là triển khai hay phát hành.

### DEC-208 - Công cụ nạp dữ liệu ban đầu riêng, giữ đúng người và thời gian
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Khi chuyển hồ sơ cũ của dự án vào hệ thống, cần giữ đúng ai làm gì và khi nào.
- Đã quyết: Dùng một công cụ nạp riêng, chỉ quản trị viên (S) chạy. Giữ người và thời gian gốc, ghi ai nạp và khi nào. Bản nháp và phán quyết không có bằng chứng không được coi là đã duyệt. Có màn hình xem nguồn gốc. Mỗi lần đẩy lên môi trường thử cần bạn cho phép.
- Nếu muốn đổi: Dùng lại công cụ nhập phục hồi có sẵn. Lợi: ít mã mới. Hại: mọi dữ liệu chỉ là "lời khai", mất giá trị làm bằng chứng.

### DEC-209 - Diễn tập phục hồi chạy một lần trên bản ứng viên thứ hai
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-220
- Chuyện gì: Diễn tập phục hồi dữ liệu nên chạy một lần sau khi có công cụ nạp, không chạy hai lần.

### DEC-210 - Môi trường diễn tập riêng, chi phí dưới 5 USD
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Diễn tập chạy trên môi trường riêng với dữ liệu giả và phục hồi vào một dự án tạm mới, tốn khoảng dưới 5 USD, xóa sau khi xong.

### DEC-211 - Thử nâng cấp không đụng bản xem trước có dữ liệu thật
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Phần thử nâng cấp chạy trên môi trường diễn tập, không bao giờ trên bản xem trước có dữ liệu pilot thật.

### DEC-212 - Diễn tập dùng chức năng phục hồi của trình cài đặt
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Diễn tập phục hồi bằng trình cài đặt với bản lưu đã ký, tạo lại tài khoản đăng nhập và file, thay vì làm tay.

### DEC-213 - Bằng chứng sinh mã dùng hai mô hình chạy trên máy
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-227
- Chuyện gì: Cần chứng minh mã có thể được sinh lại từ đặc tả bằng mô hình AI, mỗi lần thử tối đa hai ngày.
- Đã quyết: Dùng hai mô hình chạy trên máy của bạn, với dữ liệu giả hoặc công khai. Agent chỉ chuẩn bị, không tự sinh mã. Nếu cả hai thất bại thì chuyển sang agent trên cloud qua một bản sửa đổi.

### DEC-214 - Sửa ở công thức sinh, không sửa đặc tả
- Loại: Kỹ thuật nội bộ
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Một quy tắc về thông báo xung đột được sửa trong công thức sinh mã, thành một hợp đồng mới được duyệt.

### DEC-215 - Mã sinh tự động chỉ là bằng chứng, sản phẩm giữ mã viết tay
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Sau khi sinh được mã tự động, cần chọn có thay mã viết tay trong sản phẩm hay không.
- Đã quyết: Mã sinh tự động chỉ dùng làm bằng chứng. Sản phẩm giữ phần viết tay, đánh dấu là tạm thời và có liên kết tới bằng chứng.
- Nếu muốn đổi: Thay phần sản phẩm bằng mã sinh trước khi dùng thật. Lợi: sản phẩm khớp đúng với quy trình sinh. Hại: thêm rủi ro và thêm việc kiểm tra trước khi phát hành.

### DEC-216 - Hai phán quyết Gate 2 đóng phần việc sẵn sàng
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Một phán quyết cho kết quả sinh mã, một phán quyết cho bản ứng viên; sau này DEC-268 đọc "bản ứng viên" là bản số 3.

### DEC-217 - Reviewer độc lập kiểm tra việc bàn giao
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Việc bàn giao hệ thống cho dùng thật cần một người kiểm tra bên cạnh người duyệt.
- Đã quyết: Reviewer độc lập của dự án là người kiểm tra bàn giao, cùng bạn là người duyệt.
- Nếu muốn đổi: Bạn tự kiểm tra. Lợi: nhanh hơn. Hại: mất con mắt thứ hai độc lập.

### DEC-218 - Chưa đẩy thay đổi lên cơ sở dữ liệu chính
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-280; DEC-866 (sau khi dọn không dựng lại, trừ T-CHAT-23)
- Chuyện gì: Các thay đổi cơ sở dữ liệu chờ quyết định cách chuyển sang hệ thống thật (làm lại từ đầu hay dự án mới).

### DEC-219 - Công cụ nạp ban đầu không đi theo bản phát hành
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Công cụ nạp hồ sơ cũ chỉ phục vụ việc bàn giao của CyberOS.
- Đã quyết: Công cụ này không nằm trong gói phát hành cho khách hàng.
- Nếu muốn đổi: Đưa vào gói phát hành. Lợi: khách hàng chuyển dữ liệu cũ vào được. Hại: thêm một công cụ quyền cao phải bảo trì và bảo vệ.

### DEC-220 - Định nghĩa "xong" của bản 1.0.0 và thứ tự công việc
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-281 và DEC-673 (phần người ngoài cài thử, theo cách đọc của chúng tôi); DEC-862 (đội dùng CHAT trước Gate 2)
- Chuyện gì: Bạn muốn hoàn thiện sản phẩm cho đúng trước khi ai đó dựa vào nó.
- Đã quyết: Bản 1.0.0 xong khi mọi task được chấp nhận ở Gate 2, không còn việc mở mức trung bình trở lên, diễn tập phục hồi đạt, và một người ngoài cài thành công bản đã ký. Thứ tự: làm song song phần sẵn sàng, đánh giá AI, mã còn lại, giấy phép; rồi vòng giao diện; rồi đóng băng, diễn tập, Gate 2 cuối, phát hành và cài ngoài.
- Nếu muốn đổi: Cho pilot dùng thật trước, làm 1.0.0 song song. Lợi: người dùng có sản phẩm sớm hơn. Hại: phải diễn tập hai lần và có rủi ro dùng bản chưa hoàn thiện.
- Nên xem lại: có

### DEC-221 - Vòng giao diện chỉ đổi kiểu dáng, giữ hành vi
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Vòng giao diện đầu áp dụng hệ thống hình ảnh chung mà không đổi trạng thái hay câu chữ của màn hình.

### DEC-222 - Giao diện theo Hệ thống thiết kế CyberSkill
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Cần chọn ngôn ngữ thiết kế cho giao diện.
- Đã quyết: Giao diện theo Hệ thống thiết kế CyberSkill do bạn cung cấp. Agent chỉ áp dụng.
- Nếu muốn đổi: Agent tự đề xuất hệ thống và bạn duyệt. Lợi: không phụ thuộc gói nội bộ. Hại: sản phẩm không đồng bộ thương hiệu công ty.

### DEC-223 - Nhận diện thiết kế và điều kiện phân phối gói thiết kế
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-239 và DEC-293
- Chuyện gì: Gói thiết kế của công ty chỉ cho phép dùng nội bộ, chưa cho phép phân phối kèm sản phẩm.
- Đã quyết: Sản phẩm dùng nhận diện có sẵn của CyberOS. Trước bản phát hành ra ngoài đầu tiên, quyền dùng gói thiết kế phải cho phép phân phối kèm sản phẩm; việc này gộp vào điều khoản giấy phép.
- Nên xem lại: có

### DEC-224 - Luật sư soạn điều khoản giấy phép
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-299
- Chuyện gì: Điều khoản giấy phép cần sẵn sàng trước bản 1.0.0.
- Đã quyết: Thuê luật sư ngay. Một bộ điều khoản phủ sản phẩm, bộ công cụ cho khách hàng, quyền phân phối gói thiết kế và thông báo bên thứ ba. Agent chuẩn bị bản tóm tắt sự thật cho luật sư. (DEC-299 sau đó cho agent soạn bản nháp để luật sư xem.)
- Nếu muốn đổi: Dùng mẫu giấy phép có sẵn. Lợi: rẻ và nhanh. Hại: có thể không bảo vệ đúng mô hình kinh doanh của công ty.
- Nên xem lại: có

### DEC-225 - Khóa ký bản phát hành giữ trong môi trường bảo vệ trên GitHub
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-242
- Chuyện gì: Cần chỗ giữ khóa ký bản phát hành chính thức.
- Đã quyết: Bạn tạo khóa, giữ phần bí mật trong một môi trường bảo vệ chỉ bạn duyệt được, và giữ bản dự phòng trong trình quản lý mật khẩu. Hệ thống tự ký khi bạn duyệt. Agent không bao giờ giữ khóa. Đổi khóa hằng năm hoặc khi nghi ngờ lộ.
- Nên xem lại: có

### DEC-226 - Cho mô hình trên máy thêm vòng sửa lỗi
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Sau 12 lần thất bại, lần sinh mã thứ nhất được thử thêm một lần với nhiều vòng sửa hơn trước khi chuyển sang cloud.

### DEC-227 - Phương án dự phòng: hai mô hình Claude trên cloud
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Mô hình trên máy vẫn thất bại, nên sinh mã chuyển sang Claude trên cloud với hai mô hình khác nhau, bạn tự bấm chạy, chỉ dùng dữ liệu công khai hoặc giả.

### DEC-228 - Giới hạn cho việc sinh mã trên cloud
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Khi sinh mã trên cloud, mạng chỉ mở tới kho gói phần mềm, chi phí nằm trong gói Claude Team hiện có, và nhà cung cấp không dùng dữ liệu để huấn luyện.

### DEC-229 - Gate 1 duyệt bản sửa đổi 0.14
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt bản 0.14, ghi cách sinh mã trên cloud vào tài liệu kiến trúc.

### DEC-230 - Sửa công thức sinh, không sửa bài kiểm tra
- Loại: Kỹ thuật nội bộ
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Hai lần sinh mã trượt vì một khoảng trống trong công thức, nên công thức được làm rõ còn bài kiểm tra giữ nguyên và các lần trượt vẫn được ghi là trượt.

### DEC-231 - Gate 2 chấp nhận có điều kiện kết quả sinh mã
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn chấp nhận kết quả ba lần sinh mã, với điều kiện lần sau phiên cloud không chứa nội dung đồng bộ và ghi rõ mô hình thật sự được dùng.

### DEC-232 - Đóng băng bộ tiêu chuẩn đánh giá AI bản 0.1
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Cần ngưỡng điểm cố định để quyết mô hình AI nào đủ tốt.
- Đã quyết: Ngưỡng và quy tắc chấm được đóng băng như đề xuất. Đánh giá lại khi chất lượng giảm, sau sự cố, và ít nhất 90 ngày một lần cho mỗi mô hình đang bật. Thử nghiệm chỉ bằng tiếng Anh. Đổi gì cũng phải ra bản mới.
- Nếu muốn đổi: Đặt ngưỡng nghiêm hơn hoặc lỏng hơn. Lợi (nghiêm): khách hàng nhận câu trả lời AI đáng tin hơn. Hại (nghiêm): có thể không mô hình nào đạt, AI tắt lâu hơn.

### DEC-233 - Gửi khuôn dữ liệu cho mô hình chạy trên máy
- Loại: Kỹ thuật nội bộ
- Trạng thái: Còn hiệu lực
- Chuyện gì: Mô hình thử không trả đúng khuôn dữ liệu, nên bộ kết nối gửi kèm khuôn mẫu và vẫn kiểm tra lại kết quả.

### DEC-234 - Ba người chấm điểm đánh giá AI
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Cần người chấm điểm câu trả lời của AI mà không chấm máy của chính mình.
- Đã quyết: Người chấm là bạn, reviewer độc lập và một thành viên pilot chỉ làm việc chấm (liên hệ được ẩn). Mỗi mẫu đi tới hai người không sở hữu máy đó. Bạn phân xử, trừ mẫu từ máy của chính mình thì hai người kia cùng chấm lại.
- Nếu muốn đổi: Chỉ bạn và reviewer chấm hết. Lợi: ít người, nhanh hơn. Hại: có lúc người chấm chấm máy của chính mình, kém khách quan.

### DEC-235 - Ghi thiết bị đánh giá AI vào bản pilot
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Thiết bị và xác nhận của ba máy đánh giá cần một nơi ghi.
- Đã quyết: Chúng được ghi trên bản xem trước của pilot, nơi có dữ liệu thật, thành dòng dữ liệu thật. Bộ đánh giá không ghi kết quả lên máy chủ nào. Việc bật mô hình vẫn cần quyết định riêng.
- Nếu muốn đổi: Ghi trên hệ thống chính như dữ liệu thử có nhãn. Lợi: không trộn vào dữ liệu pilot. Hại: phải để khóa máy chủ chính trên máy cá nhân.

### DEC-236 - Đánh giá AI vòng 1: không mô hình nào đạt, thử lại
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-238
- Chuyện gì: Không mô hình nào đạt ngưỡng, nên AI vẫn tắt, sửa giới hạn thời gian của bộ kết nối rồi chọn mô hình mới để thử lại với cùng ngưỡng.

### DEC-237 - Sửa câu lệnh cho AI rồi chạy lại
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-238
- Chuyện gì: Câu lệnh gửi AI chưa bao giờ yêu cầu ghi điểm còn mở hay cấm bịa, nên được viết lại theo đặc tả rồi chạy lại với cùng ngưỡng.

### DEC-238 - Dừng đánh giá AI, AI tiếp tục tắt
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-257
- Chuyện gì: Sau khi sửa câu lệnh, các mô hình chạy trên máy vẫn không đạt ngưỡng trung thực về điểm còn mở.
- Đã quyết: Dừng lại, AI tắt. Không mô hình nào đủ chuẩn ở giai đoạn 1. Tiêu chí AI đi vào Gate 2 với kết quả "không đạt" kèm bằng chứng. Đánh giá lại khi có mô hình tốt hơn. Không hạ ngưỡng.
- Nếu muốn đổi: Thử một mô hình lớn hơn hoặc hạ ngưỡng. Lợi: khách hàng có tính năng AI sớm hơn. Hại: AI có thể bịa hoặc bỏ sót điểm quan trọng trong hồ sơ khách hàng.
- Nên xem lại: có

### DEC-239 - Vòng giao diện có task riêng và ghim phiên bản gói thiết kế
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-292
- Chuyện gì: Vòng giao diện cần task được duyệt, và gói thiết kế cần một phiên bản cố định.
- Đã quyết: Bản sửa đổi 0.15 thêm ba task giao diện. Gói thiết kế ghim đúng một phiên bản. Bản nhỏ hơn trong cùng dòng lớn được lấy bằng một dòng quyết định, chạy lại kiểm tra và chụp màn hình mới. Đổi dòng lớn thì cần bản sửa đổi. Không đổi giữa lúc đóng băng và lúc phát hành. Chỉ đúng tên gói thiết kế được phép đi kèm bản phát hành; mọi tham chiếu nội bộ khác vẫn bị chặn.

### DEC-240 - Gate 1 duyệt bản sửa đổi 0.15
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt bản 0.15, thêm gói công việc vòng giao diện.

### DEC-241 - Gate 2 chấp nhận vòng giao diện
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn chấp nhận vòng giao diện sau khi reviewer duyệt 44 ảnh chụp màn hình không có lỗi tương phản; bản phát hành ra ngoài vẫn chờ quyền phân phối gói thiết kế.

### DEC-242 - Cách thiết lập môi trường ký bản phát hành
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Gói GitHub hiện tại không cho bắt buộc người duyệt trên môi trường, nên cần cách khác để chỉ bạn phát hành được.
- Đã quyết: Tạo một nhóm riêng chỉ có bạn. Chỉ nhóm này được tạo nhãn phát hành, và chỉ nhãn phát hành mới chạm được tới khóa ký. Bạn tạo khóa trên máy, lưu vào môi trường và trình quản lý mật khẩu, rồi xóa file khóa. Agent không bao giờ giữ khóa. Khóa này thay khóa bản thử.
- Nếu muốn đổi: Dùng chung nhóm phát hành của bộ công cụ. Lợi: ít nhóm phải quản lý. Hại: người bảo trì bộ công cụ cũng ký được sản phẩm.
- Nên xem lại: có

### DEC-243 - Giữ phiên bản gói thiết kế, nâng một lần trước đóng băng
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-249
- Chuyện gì: Bản mới của gói thiết kế không đổi màn hình nào của ứng dụng, nên chỉ nâng một lần ngay trước khi đóng băng.

### DEC-244 - Gate 1 mở rộng phạm vi cho nhập phục hồi tin cậy
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn thêm task nhập phục hồi tin cậy vào phần việc được phép; mã của task đã được làm trước khi được phép, và sai lệch này được ghi lại.

### DEC-245 - Bản thử cũng được ký bằng khóa chính thức
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Có hai khóa (khóa bản thử và khóa chính thức) làm việc quản lý phức tạp.
- Đã quyết: Bản thử được ký tự động bằng khóa chính thức. Trình cài đặt chỉ tin khóa này. Khóa bản thử bị bỏ, và bạn xóa phần bí mật của nó. Bản thử vẫn được đánh dấu và chỉ dùng trong công ty và môi trường thử.
- Nếu muốn đổi: Giữ khóa riêng cho bản thử. Lợi: lộ khóa thử không ảnh hưởng bản chính thức. Hại: hai khóa phải giữ, trình cài đặt phức tạp hơn.
- Nên xem lại: có

### DEC-246 - Ghi chú phát hành chỉ ghi mã và ngày của quyết định
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Ghi chú phát hành đi kèm mọi bản cho khách hàng. Lần build đầu bị chặn vì tiêu đề một quyết định có địa chỉ email.
- Đã quyết: Ghi chú phát hành chỉ liệt kê mã và thời gian của quyết định, không có tiêu đề hay nội dung. Khách hàng không thấy tên người, địa chỉ hay lựa chọn nội bộ.
- Nếu muốn đổi: Viết ghi chú tay cho mỗi bản, bạn duyệt. Lợi: khách hàng hiểu thay đổi rõ hơn. Hại: tốn công và dễ lộ thông tin nội bộ do sơ suất.
- Nên xem lại: có

### DEC-247 - Bản thử được đánh số
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Nhãn phát hành không được di chuyển, nên một phiên bản cần nhiều bản thử.
- Đã quyết: Bản thử có số thứ tự (bản thử 1, 2, 3...). Bản đóng băng lấy số kế tiếp. Bản chính thức là 1.0.0. (DEC-325 sau đó cho xóa nhãn bị từ chối mà chưa phát hành gì.)
- Nếu muốn đổi: Chỉ có một bản thử duy nhất là bản đóng băng. Lợi: đơn giản. Hại: lỗi sau đó buộc phải ra 1.0.1 ngay.

### DEC-248 - Quy tắc trạng thái cho mọi thay đổi
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bạn muốn tìm mọi chỗ có nhiều trạng thái trong ứng dụng và làm tốt hơn cho người dùng, nhà phát triển và agent AI.
- Đã quyết: Mỗi thứ có nhiều trạng thái chỉ khai báo trạng thái ở một nơi. Mọi chỗ ghi đều qua cùng một kiểm tra. Màn hình luôn đọc trạng thái từ máy chủ, và lỗi nêu tên trạng thái. Nút bấm báo đang xử lý và báo khi thất bại. Thay đổi không được làm xấu trải nghiệm của ai. Rà soát toàn ứng dụng chạy trước mỗi Gate 2.
- Nếu muốn đổi: Đưa vào hiến chương. Lợi: ràng buộc mạnh nhất. Hại: đóng băng câu chữ chưa thử, khó sửa sau.

### DEC-249 - Nâng gói thiết kế lên 2.8.0
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-292
- Chuyện gì: Đây là lần nâng duy nhất trước đóng băng; các thay đổi không chạm phần ứng dụng dùng.

### DEC-250 - Một bản sửa đổi cho bảy khoảng trống của rà soát trạng thái
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Rà soát tìm bảy chỗ đặc tả chưa nói rõ, và bạn chọn gộp cả bảy vào một bản sửa đổi 0.16 trước khi viết mã.

### DEC-251 - Tạm dừng AI thì dừng mọi yêu cầu chưa xong
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Khi AI bị tạm dừng cho một dự án, chưa rõ các yêu cầu đang chờ hay đang chạy sẽ ra sao.
- Đã quyết: Yêu cầu đang chờ bị từ chối ngay với lý do "tạm dừng". Kết quả của yêu cầu đang chạy không được lưu và không tạo đề xuất. Cũng vậy khi mô hình bị tắt hoặc bỏ chọn.
- Nếu muốn đổi: Chỉ dừng yêu cầu chưa bắt đầu. Lợi: không phí công việc đang chạy dở. Hại: khách hàng có thể nhận kết quả AI sau khi họ đã ra lệnh dừng.
- Nên xem lại: có

### DEC-252 - Mọi thành viên dự án được bỏ một đề xuất
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Chưa có cách bỏ một đề xuất đang chờ hoặc đang xung đột.
- Đã quyết: Mọi thành viên hiện tại của dự án được bỏ đề xuất đang chờ hoặc xung đột. Đề xuất đã áp dụng thì không bỏ được. Việc bỏ ghi lại ai và khi nào.
- Nếu muốn đổi: Chỉ người tạo đề xuất hoặc người duyệt được bỏ. Lợi: ít người có thể xóa công sức của người khác. Hại: đề xuất kẹt lại khi người đó vắng mặt.
- Nên xem lại: có

### DEC-253 - Bằng chứng sinh lại ghi trên trang bàn giao
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Cần chọn nơi ghi bằng chứng rằng mã đã được sinh lại.
- Đã quyết: Ghi trên trang bàn giao, cạnh lần chạy liên quan. Mục nhắc việc "Lần chạy chờ bằng chứng" dẫn tới đó.
- Nếu muốn đổi: Giữ trên trang phạm vi mã sinh. Lợi: không đổi màn hình. Hại: người duyệt phải đi nhiều trang để thấy đủ thông tin.

### DEC-254 - Chấp nhận năm lựa chọn agent soạn cho bản 0.16
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Năm điểm trong bản 0.16 do agent soạn cần bạn xác nhận.
- Đã quyết: Giữ như bản soạn. Chỉ admin tổ chức xem được danh sách xác nhận máy. Phần do người không phải người duyệt viết trước quy tắc mới thì không được tính ở Gate 2. Mô hình bị tắt dừng yêu cầu như khi tạm dừng. Ghi đè chỉ đổi màn hình.
- Nếu muốn đổi: Xét từng điểm một. Lợi: Bạn kiểm soát từng chi tiết. Hại: chậm hơn.

### DEC-255 - Gate 1 duyệt bản sửa đổi 0.16
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt bản 0.16 cho các khoảng trống trạng thái; reviewer có một ghi chú không chặn và vài câu tóm tắt chưa chính xác, nhưng văn bản đã băm mới là bản có giá trị.

### DEC-256 - Địa chỉ hỗ trợ đến khách hàng qua giấy phép
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Mỗi khách hàng cần biết địa chỉ email hỗ trợ của công ty. Nhưng bản phát hành không được chứa thông tin riêng của CyberSkill.
- Đã quyết: Địa chỉ hỗ trợ nằm trong giấy phép (grant) mà mỗi khách hàng nhận. Hướng dẫn vận hành bảo khách hàng liên hệ người có tên trong giấy phép. Không đổi mã, không đổi đặc tả.
- Nếu muốn đổi: Đưa địa chỉ hỗ trợ thẳng vào tài liệu đi kèm bản phát hành. Lợi: khách hàng thấy ngay, không cần mở giấy phép. Hại: phải sửa công cụ đóng gói và nới quy tắc "không có thông tin CyberSkill trong bản phát hành".

### DEC-257 - Bản 1.0.0 chưa cho thêm cấu hình AI
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-300
- Chuyện gì: Owner của một cài đặt chưa có màn hình để tự thêm cấu hình AI. AI đang tắt, nên không mất tính năng nào; việc này được hoãn, sau đó DEC-300 cho owner thêm cấu hình AI đám mây ngay trong bản đầu.

### DEC-258 - Nghiệm thu gói sửa lỗi trạng thái
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn nghiệm thu (Cổng 2) gói sửa các lỗ hổng trạng thái mà đợt kiểm tra trạng thái tìm ra, sau khi người kiểm chứng Demo duyệt bằng chứng và không có lỗi nào đáng kể.

### DEC-259 - Việc bổ nhiệm owner sau được đưa vào bản sửa đổi
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Đợt kiểm tra tìm ra rằng hệ thống không có cách bổ nhiệm owner mới hoặc kết thúc vai trò owner. Bản sửa lỗi nhanh lại cho phép hai owner cùng cấp quyền GOD, trái với quy tắc.
- Đã quyết: Không sửa theo đường sửa lỗi nhanh. Phần mã đã viết bị gỡ bỏ trước khi hợp nhất. Việc này đi vào một bản sửa đổi đặc tả mới, qua Cổng 1, rồi mới viết mã.

### DEC-260 - Cho phép chuyển tiếp nhận xét của agent cho ba lô sửa lỗi
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Agent review độc lập không tự đăng nhận xét lên PR được. Cho ba lô sửa lỗi mức trung bình, phiên viết mã được phép đăng nguyên văn bản nhận xét của reviewer, có ghi rõ là chuyển tiếp.

### DEC-261 - Mỗi lúc chỉ có một owner, bàn giao trực tiếp
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Một cài đặt cần cách đổi owner (người đứng đầu tổ chức trong hệ thống). Nếu có nhiều owner, nhiều người có thể cấp quyền GOD.
- Đã quyết: Mỗi cài đặt luôn có đúng một owner. Owner hiện tại chỉ định một người đã được nhận vào làm owner kế tiếp, và vai trò của chính họ kết thúc trong cùng một thao tác có ghi lại. Không bao giờ có hai owner, cũng không bao giờ không có owner.
- Nếu muốn đổi: Cho phép nhiều owner cùng lúc, ai cũng bổ nhiệm hoặc kết thúc người khác, owner cuối cùng được bảo vệ. Lợi: không bị kẹt khi một người vắng mặt. Hại: phải sửa yêu cầu gốc và phải đặt luật ai được cấp GOD; nhiều người nắm quyền cao nhất hơn.
- Nên xem lại: có

### DEC-262 - Bàn giao owner không tự chuyển quyền GOD
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-782 (chủ cũ không còn GOD sau khi bàn giao)
- Chuyện gì: Khi đổi owner, cần biết quyền ghi đè (GOD) của owner cũ đi đâu.
- Đã quyết: Bàn giao chỉ đổi người làm owner. Owner cũ vẫn giữ GOD cho đến khi owner mới thu hồi. Owner mới chỉ có GOD khi có một lần cấp riêng, có ghi lại. Màn hình bàn giao cho thấy ai đang giữ GOD.
- Nếu muốn đổi: GOD của owner cũ tự hết khi bàn giao. Lợi: người đã rời vai trò không còn quyền cao nhất. Hại: có thể có lúc không ai giữ GOD, và owner cũ mất quyền ngay cả khi còn cần giúp.
- Nên xem lại: có

### DEC-263 - Khôi phục owner bằng lệnh cài đặt khi owner mất truy cập
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Nếu owner duy nhất không còn đăng nhập được, tổ chức bị kẹt. Trước đây chỉ owner mới bổ nhiệm được owner sau, qua giao diện.
- Đã quyết: Người vận hành cài đặt chạy một lệnh, ghi email của owner mới. Việc này được ghi lại với thời gian, cách làm, người vận hành và lý do. Người được nêu tên trở thành owner ở lần đăng nhập đã xác minh đầu tiên. Đây là ngoại lệ duy nhất so với câu "chỉ owner bổ nhiệm owner sau qua giao diện".
- Nếu muốn đổi: Chưa có cách khôi phục trong bản 1.0, chỉ ghi rõ giới hạn. Lợi: không có đường vòng nào để chiếm quyền owner. Hại: nếu owner mất truy cập, tổ chức phải sửa thẳng vào cơ sở dữ liệu.
- Nên xem lại: có

### DEC-264 - Tám chi tiết của cách bàn giao và khôi phục owner
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-835 (chỉ lệnh trên máy chủ dừng khôi phục chủ)
- Chuyện gì: Bản sửa đổi về owner có tám điểm do agent phân tích tự chọn.
- Đã quyết: Bạn chấp nhận cả tám. Chính: lệnh khôi phục chỉ có hiệu lực khi người mới đăng nhập và qua kiểm tra danh tính; yêu cầu khôi phục chờ hết hạn sau bảy ngày, owner hiện tại có thể hủy; lệnh bị từ chối với email ngoài miền đăng nhập; mọi người đang giữ GOD vẫn giữ; trong cài đặt riêng của CyberSkill thì không ai ngoài bạn được làm owner, và lệnh chỉ chạy khi bạn cho phép có ghi lại.
- Nếu muốn đổi: Xét lại từng điểm một. Lợi: Bạn kiểm soát từng chi tiết. Hại: chậm hơn, phải qua duyệt lại.

### DEC-265 - Duyệt bản sửa đổi về owner
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt (Cổng 1) bản sửa đổi về bàn giao và khôi phục owner, sau khi Demo xem xét và không có lỗi chặn; có hai ghi chú không chặn.

### DEC-266 - Yêu cầu khôi phục owner giữ nguyên như thiết kế
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-835 (chỉ lệnh trên máy chủ dừng khôi phục chủ)
- Chuyện gì: Demo lưu ý: một yêu cầu khôi phục owner đang chờ chỉ hiện ở màn hình quản trị, và lệnh không có nút hủy. Owner vừa bị khóa ngắn hạn có thể không thấy.
- Đã quyết: Giữ như thiết kế. Các bảo vệ vẫn còn: hết hạn sau bảy ngày, owner hủy được trên màn hình quản trị, bàn giao thì chấm dứt nó, và mọi thay đổi đều được ghi lại.
- Nếu muốn đổi: Thêm thông báo trong hàng việc của owner và thêm lệnh hủy. Lợi: owner khó bỏ sót một yêu cầu chiếm quyền. Hại: cần một bản sửa đổi mới và thêm thời gian.

### DEC-267 - Nghiệm thu gói owner sau owner đầu tiên
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn nghiệm thu (Cổng 2) tính năng bàn giao và khôi phục owner, sau khi Demo duyệt bằng chứng và không có lỗi nào.

### DEC-268 - Nghiệm thu trên bản đóng băng mới (ứng viên 3)
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bản đóng băng ứng viên 2 thiếu một bản sửa cho bộ cài đặt.
- Đã quyết: Bạn gắn nhãn một bản đóng băng mới (ứng viên 3) có bản sửa đó, và nghiệm thu dựa trên bản này.

### DEC-269 - Demo duyệt bằng chứng cho ứng viên 3
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Demo kiểm tra bằng chứng của gói giao hàng ứng viên 3, mọi tiêu chí đều đạt và không có lỗi chặn.

### DEC-270 - Nghiệm thu ứng viên 3
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn nghiệm thu (Cổng 2) gói giao hàng trên ứng viên 3; nghiệm thu không phải là triển khai hay phát hành.

### DEC-271 - Bước tiếp theo: nghiệm thu gói phân phối và nhập dữ liệu
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Cần chọn việc nào làm trước trên đường tới bản 1.0.0.
- Đã quyết: Làm nghiệm thu gói phân phối và gói nhập dữ liệu khôi phục trước. Việc chuyển hệ thống chính sang bản mới chờ sau.

### DEC-272 - Cho phép cài thử lần ba bên ngoài, không tốn tiền
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Gói phân phối còn thiếu bằng chứng cài đặt từ bên ngoài.
- Đã quyết: Bạn cho phép một lần cài thử mới bằng các tài khoản dịch vụ miễn phí hoặc dùng thử, chỉ dữ liệu thử, không tốn tiền. Jay cài, bạn quan sát, Demo đánh giá. Tài khoản dùng thử bị xóa trước khi hết hạn. Chi tiết tài khoản được sửa bởi DEC-273.

### DEC-273 - Tài khoản dùng thử dưới tài khoản cá nhân của bạn
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Tài khoản công ty không có bản dùng thử miễn phí, nên nhóm thử nghiệm được tạo dưới tài khoản cá nhân của bạn, vẫn không tốn tiền và xóa trước khi hết hạn.

### DEC-274 - Kiểm kê mã lần ba lấp khoảng trống bằng chứng
- Loại: Kỹ thuật nội bộ
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Một bản kiểm kê mã mới xác nhận các phần còn thiếu đều do người viết tay, nên phần "mã tự sinh" không áp dụng cho gói phân phối.

### DEC-275 - Bước kiểm tra trong quy trình phát hành được coi là đạt
- Loại: Kỹ thuật nội bộ
- Trạng thái: Còn hiệu lực
- Chuyện gì: Quy trình phát hành tự kiểm tra nội dung gói so với danh sách cho phép, và cách đọc này được coi là đạt yêu cầu; DEC-477 xác nhận nó vẫn đúng khi quy trình được tách thành nhiều bước.

### DEC-276 - Demo duyệt bằng chứng gói phân phối
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Demo kiểm tra bằng chứng của gói phân phối, mọi tiêu chí đạt, không có lỗi chặn, có ba ghi chú không chặn (thiếu sót trong hướng dẫn, nút khôi phục chưa có bước xác nhận).

### DEC-277 - Nghiệm thu gói phân phối
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn nghiệm thu (Cổng 2) gói phân phối trên ứng viên 3; các ghi chú không chặn của Demo vẫn mở.

### DEC-278 - Demo duyệt bằng chứng gói nhập dữ liệu khôi phục
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Demo kiểm tra bằng chứng của tính năng nhập dữ liệu khôi phục tin cậy, mọi tiêu chí đạt và không có lỗi nào.

### DEC-279 - Nghiệm thu gói nhập dữ liệu khôi phục
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn nghiệm thu (Cổng 2) tính năng nhập dữ liệu khôi phục tin cậy.

### DEC-280 - Hoàn tất 1.0.0 trước, chuyển hệ thống chính sau
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-281; DEC-866 (sau khi dọn không dựng lại, trừ T-CHAT-23)
- Chuyện gì: Sau các nghiệm thu, cần chọn thứ tự giữa phát hành 1.0.0 và chuyển hệ thống chính.
- Đã quyết: Làm xong, ký, công bố và cài đặt bên ngoài bản 1.0.0 trước. Việc chuyển hệ thống chính đến sau, từ bản phát hành đó. Lựa chọn này không tự kích hoạt phát hành.

### DEC-281 - Thêm tài liệu trực quan và đợt cải thiện giao diện vào 1.0.0
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-284
- Chuyện gì: Bạn thấy các màn hình hiện tại khó hiểu và muốn có tài liệu trực quan.
- Đã quyết: Trước bản đóng băng, thêm hai việc: một bộ tài liệu trực quan về những gì đang có (vẽ bằng công cụ umlimator, chỉ dùng làm tài liệu), và một đợt cải thiện giao diện cho dễ hiểu, dùng hệ thống thiết kế bản 3.x. Khóa tự mang (BYOK), lõi module và ứng dụng macOS/iOS dời sang sau.

### DEC-282 - Bạn tự cấp quyền GOD
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Quyền GOD (quyền ghi đè cao nhất) đã qua nghiệm thu nhưng chưa ai giữ. Cần người giữ để ghi các lần ghi đè.
- Đã quyết: Bạn, với vai trò owner, tự cấp GOD cho mình. Bạn là người giữ đầu tiên trong dự án CyberOS. Việc cấp GOD bên trong từng cài đặt của ứng dụng là một việc riêng.
- Nếu muốn đổi: Thêm một người giữ GOD thứ hai, hoặc không dùng GOD. Lợi: giảm phụ thuộc vào một người, hoặc giảm quyền tập trung. Hại: thêm người nắm quyền cao nhất; hoặc mất cách đi nhanh khi làm một mình.
- Nên xem lại: có

### DEC-283 - Chế độ một người cho dự án CyberOS
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (DEC-765: quy tắc riêng cho một người trong bản chuẩn; DEC-766: chế độ kết thúc khi Stephen ghi tên người thứ hai; cả hai sau bản sửa hiến chương)
- Chuyện gì: Bạn là người phát triển duy nhất. Hai cổng duyệt cần thêm người khác duyệt nên rất chậm, và bạn muốn triển khai liên tục.
- Đã quyết: Dự án chạy ở chế độ một người, dựa trên quyền GOD. Khi bạn ra phán quyết ở một cổng, cùng dòng đó ghi đè yêu cầu "người khác duyệt" và phần việc của người kiểm chứng, nêu rõ lý do. Vẫn giữ cả hai cổng, các bước kiểm tra tự động và review độc lập của agent. Chế độ này được ghi vào hiến chương mới.
- Nếu muốn đổi: Giữ yêu cầu người thứ hai duyệt. Lợi: có người khác soát lỗi và trách nhiệm được chia. Hại: chậm hơn nhiều, phụ thuộc lịch của người khác.
- Nên xem lại: có

### DEC-284 - Phạm vi 1.0.0 gồm cả BYOK và ứng dụng macOS/iOS
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-329
- Chuyện gì: Bạn đổi ý sau DEC-281, sau khi biết ước tính chỉ là vài tuần chứ không phải vài tháng.
- Đã quyết: Bản 1.0.0 có thêm: khóa AI tự mang (BYOK) và ứng dụng macOS, iOS. Tài liệu trực quan và đợt giao diện vẫn giữ. Lõi module với kênh API và MCP vẫn để sau 1.0.0.

### DEC-285 - Chấp nhận hiến chương bản 0.9
- Loại: Ghi nhận
- Trạng thái: Đã thay bằng DEC-316
- Chuyện gì: Bạn chấp nhận hiến chương bản 0.9, thêm chế độ một người, và ghi rằng dự án CyberOS chạy ở chế độ này từ nay.

### DEC-286 - Duyệt bản sửa đổi chế độ một người, có ghi đè
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt (Cổng 1) bản sửa đổi chứa chế độ một người, dùng GOD để ghi đè yêu cầu người khác duyệt, vì không có ai khác duyệt.

### DEC-287 - Ứng dụng macOS và iOS là vỏ bọc của ứng dụng web
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-864 (Mac bằng tệp dmg)
- Chuyện gì: Cần chọn cách làm ứng dụng macOS và iOS.
- Đã quyết: Ứng dụng là một lớp vỏ mỏng mở địa chỉ web của cài đặt mà người dùng nhập. Không viết lại màn hình. Phân phối trước bằng TestFlight hoặc phân phối nội bộ, vì App Store có thể từ chối ứng dụng dạng vỏ.
- Nếu muốn đổi: Viết ứng dụng gốc (native). Lợi: trải nghiệm tốt nhất, dễ lên App Store. Hại: mỗi màn hình viết thêm hai lần, thêm khoảng ba đến sáu tuần.

### DEC-288 - Khóa AI: của tổ chức hoặc của từng thành viên
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Cần quyết AI dùng khóa (key) của ai và ai trả tiền.
- Đã quyết: Mỗi cấu hình AI dùng khóa của tổ chức do owner giữ, hoặc khóa riêng của thành viên nếu owner cho phép. Khóa thành viên chỉ phục vụ chính người đó, mặc định tắt, không bắt buộc. Hạn mức chi tiêu chung chỉ tính khóa của tổ chức. Owner cho phép khóa thành viên là chấp nhận rằng hệ thống không kiểm tra cài đặt tài khoản riêng của thành viên.
- Nếu muốn đổi: Chỉ dùng khóa của tổ chức. Lợi: công ty kiểm soát mọi chi tiêu và cài đặt nhà cung cấp. Hại: công ty trả toàn bộ chi phí AI, thành viên không tự dùng được.
- Nên xem lại: có

### DEC-289 - Chấp nhận bản mô tả sản phẩm gốc 0.4
- Loại: Ghi nhận
- Trạng thái: Đã thay bằng DEC-313
- Chuyện gì: Bạn chấp nhận bản mô tả gốc (baseline) 0.4, thêm BYOK và ứng dụng vỏ bọc; đây không phải lệnh triển khai hay chi tiền.

### DEC-290 - Làm gọn thư mục hồ sơ
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Thư mục hồ sơ dự án đã khoảng 135 MB, phần lớn là tệp bằng chứng.
- Đã quyết: Làm gọn bằng bốn việc: đưa tệp bằng chứng ra kho lưu trữ riêng và chỉ giữ danh sách kèm mã băm; lưu trữ quyết định theo tháng; viết lại sổ đăng ký chỉ còn trạng thái hiện tại; gộp các báo cáo vận hành. Không viết lại lịch sử. Nơi lưu trữ và chi phí cần quyết định riêng; chưa có việc nào được bắt đầu.
- Nếu muốn đổi: Giữ mọi thứ trong kho mã như hiện tại. Lợi: không tốn công, không cần dịch vụ lưu trữ mới. Hại: kho mã tiếp tục phình to, chậm hơn khi tải về.

### DEC-291 - Duyệt bản sửa đổi đợt giao diện
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt (Cổng 1) đợt cải thiện giao diện ở chế độ một người, có ghi đè yêu cầu người khác duyệt.

### DEC-292 - Dùng hệ thống thiết kế bản 3.3.2
- Loại: Kỹ thuật nội bộ
- Trạng thái: Còn hiệu lực
- Chuyện gì: Đợt giao diện dùng đúng bản 3.3.2 của hệ thống thiết kế của công ty; bản mới hơn cần một quyết định riêng và không đổi giữa bản đóng băng và 1.0.0.

### DEC-293 - Bỏ kiểu giao diện cũ, dùng giao diện mặc định
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (DEC-708 thêm nền tối, mỗi người tự chọn)
- Chuyện gì: Hệ thống thiết kế bản 3 không còn các kiểu màu riêng cũ.
- Đã quyết: Ứng dụng dùng giao diện mặc định của hệ thống thiết kế, nền sáng. Tên nhận diện vẫn giữ, nhưng chỉ là tên. Ảnh màn hình chỉ khác về màu.
- Nếu muốn đổi: Tự dựng lại kiểu màu cũ trong ứng dụng. Lợi: giữ nét nhận diện cũ. Hại: thêm việc và phải tự bảo trì ngoài hệ thống thiết kế.

### DEC-294 - Dùng umlimator bản 0.44.0 cho tài liệu trực quan
- Loại: Kỹ thuật nội bộ
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bộ tài liệu trực quan được vẽ bằng umlimator bản 0.44.0, chỉ là công cụ tài liệu, không đi vào ứng dụng hay bản phát hành.

### DEC-295 - Ngoại lệ nhỏ cho số phiên bản dữ liệu xuất
- Loại: Kỹ thuật nội bộ
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Một hằng số trong phần xuất dữ liệu phải theo số thay đổi cơ sở dữ liệu mới nhất, nên được phép đổi dù quy tắc đợt giao diện cấm sửa phần lõi; bản sửa đổi sau đã ghi ngoại lệ này.

### DEC-296 - Tạm giữ ba từ cũ trên màn hình
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-314
- Chuyện gì: Ba từ cũ ("by S", "Admit", "Organization administration") được giữ trên màn hình vì có bài kiểm tra phụ thuộc vào chúng; sau đó DEC-314 cho thay chúng trong đợt "ngày đầu".

### DEC-297 - Duyệt bản sửa đổi ghi lại hai nợ đặc tả
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt (Cổng 1) bản sửa đổi chỉ viết lại hai quyết định trước vào đặc tả, ở chế độ một người.

### DEC-298 - Nghiệm thu đợt giao diện
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn nghiệm thu (Cổng 2) đợt cải thiện giao diện sau khi Demo duyệt bằng chứng.

### DEC-299 - Agent soạn nháp giấy phép cho luật sư xem
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Trước đây agent không được soạn các văn bản giấy phép. Bạn muốn có bản nháp để luật sư xem.
- Đã quyết: Agent soạn nháp điều khoản khách hàng, phụ lục bộ công cụ, quyền phân phối lại hệ thống thiết kế và các thông báo giấy phép. Mỗi bản ghi rõ là nháp, chưa có hiệu lực, không cấp quyền gì. Điều khoản cuối cùng vẫn do luật sư xem và bạn quyết.
- Nếu muốn đổi: Để luật sư soạn từ đầu. Lợi: ít rủi ro sai pháp lý từ bản nháp của máy. Hại: tốn thời gian và chi phí luật sư hơn.
- Nên xem lại: có

### DEC-300 - Tám câu hỏi về khóa AI và ứng dụng vỏ bọc
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-864 (Mac bằng tệp dmg, Android bằng tệp apk)
- Chuyện gì: Bản sửa đổi về khóa AI và ứng dụng có tám câu hỏi mở.
- Đã quyết: Theo khuyến nghị: owner được thêm cấu hình AI đám mây ngay trong 1.0.0, nhà cung cấp đầu tiên là Anthropic. Khi owner cho một thành viên rời, khóa của người đó bị xóa. Khóa thành viên bị từ chối thì yêu cầu thất bại, không tự chuyển sang khóa tổ chức. Tài khoản Apple là tài khoản tổ chức của CyberSkill nếu có số D-U-N-S. Phân phối qua TestFlight.
- Nếu muốn đổi: Khi khóa thành viên bị từ chối thì dùng khóa tổ chức thay. Lợi: người dùng ít bị gián đoạn. Hại: công ty trả tiền cho yêu cầu mà thành viên lẽ ra tự trả.
- Nên xem lại: có

### DEC-301 - Đợt "ngày đầu" cho người mới
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Người mới, ở bất kỳ vai trò nào, khó biết mình là ai, việc gì đang chờ mình và bước tiếp theo.
- Đã quyết: Trước 1.0.0 có một đợt cải thiện để người mới nhìn màn hình là hiểu. Hướng dẫn từng bước (tour) chỉ là phương án cuối. Đợt này đi qua bản mô tả gốc mới và hai cổng duyệt.
- Nếu muốn đổi: Dùng tour hướng dẫn ngay từ đầu. Lợi: làm nhanh hơn. Hại: màn hình vẫn khó hiểu khi không có tour.

### DEC-302 - EVOLVE là module thứ hai
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-329
- Chuyện gì: Bạn muốn chiến lược tự cải tiến (auto-evolve) thành một module của CyberOS.
- Đã quyết: EVOLVE thành module thứ hai: một gói có ký, có phiên bản, kho mã nào cũng cài được. Trong CyberOS, nó tuân theo luật CyberOS: chuẩn bị phát hành nhưng không gắn nhãn, sửa lỗi được nhưng đặc tả sai thì chỉ đề xuất. Thứ tự ban đầu (vòng đầy đủ sau 1.0.0) được DEC-329 thay.

### DEC-303 - Bảng chọn model và mức nỗ lực cho agent
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-351
- Chuyện gì: Bạn muốn agent không tốn công thừa.
- Đã quyết: Mỗi loại việc dùng một model và mức nỗ lực cố định: tìm kiếm và sửa máy móc dùng model nhỏ, mức thấp; viết mã theo việc đã duyệt dùng Opus mức trung bình; việc nhạy cảm bảo mật và review dùng Opus mức cao; đặc tả và điều phối dùng Fable mức cao. Việc thất bại hai lần thì lên một bậc. DEC-351 tinh chỉnh thêm theo độ khó.

### DEC-304 - Mỗi module cài như một thứ, bật tắt được
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-329
- Chuyện gì: Người dùng mới không nên phải chọn giữa cài bộ công cụ hay cài ứng dụng của một module.
- Đã quyết: Mỗi module độc lập, cài một lần là đủ. Phần trong kho mã luôn được cài; phần ứng dụng kết nối khi tổ chức có cài đặt CyberOS. Tắt module thì ẩn màn hình và dừng việc chạy nền, không xóa hồ sơ nào. DEC-329 cho làm việc này ngay trong bản đầu.

### DEC-305 - Đặt tên bản phát hành theo năm, tháng và số bản
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-372
- Chuyện gì: Bạn không muốn dùng kiểu số phiên bản 1.2.3 nữa.
- Đã quyết: Bản phát hành có tên theo năm, tháng và một số đếm tăng dần không bao giờ quay về 1, ví dụ 2027.1.1. DEC-372 mở rộng cách này cho mọi thứ, kể cả tài liệu, và bỏ tên "1.0.0".

### DEC-306 - Duyệt bản sửa đổi khóa AI và ứng dụng vỏ bọc
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt (Cổng 1) gói khóa AI và gói ứng dụng vỏ bọc ở chế độ một người; trong cài đặt riêng của CyberSkill, AI đám mây và khóa thành viên vẫn tắt.

### DEC-307 - Dọn hồ sơ một lần ở bản đóng băng
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bạn hỏi hồ sơ có cần đổi tên hoặc sắp xếp lại để mở rộng không.
- Đã quyết: Dọn một lần ở bản đóng băng, chỉ bằng cách lưu trữ và thêm, không viết lại lịch sử, không đổi tên. Mục đã đóng chuyển vào lưu trữ. Khi phát hành, nhánh làm việc thành nhánh mặc định. DEC-563 sửa một điểm: hiến chương chuyển ra thư mục chung ngay, bằng bản sửa đổi v0.42, không chờ sau bản phát hành.
- Nếu muốn đổi: Sắp xếp lại toàn bộ hồ sơ ngay. Lợi: gọn sớm hơn. Hại: rủi ro làm hỏng liên kết và dấu vết kiểm toán.

### DEC-308 - Quy tắc duyệt theo số người trong dự án
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Nhiều công ty chỉ có một người. Sản phẩm cần phục vụ cả một người lẫn nhóm.
- Đã quyết: Cả hai cổng luôn giữ. Một người: chính người đó duyệt và nghiệm thu, nhưng phải đính kèm một review độc lập (của agent hoặc người ngoài), và mọi phán quyết ghi rõ là không có người thứ hai duyệt. Hai người: người kia duyệt. Ba người trở lên: tách vai đầy đủ như hiện nay. Owner có thể bắt buộc tách vai đầy đủ.
- Nếu muốn đổi: Luôn bắt buộc tách vai đầy đủ. Lợi: kiểm soát chặt hơn. Hại: công ty một người không dùng được sản phẩm.
- Nên xem lại: có

### DEC-309 - Trả lời các câu hỏi của bản mô tả gốc 0.5
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bản nháp mô tả gốc 0.5 có tám câu hỏi đầu vào.
- Đã quyết: Mỗi màn hình và tiêu đề tab có số việc đang chờ, kèm email không chứa nội dung (tắt đến khi cấu hình). Ví dụ trong phần trợ giúp chỉ để đọc. Tab không dùng gom vào nút "Thêm". Mọi bản sửa đi vào bản mới nhất, hỗ trợ các bản của hai tháng gần nhất. Dự án một người phải có review độc lập trước cả hai cổng. Người rời đi vẫn được tính cho gói họ đã tham gia.
- Nếu muốn đổi: Hỗ trợ các bản cũ lâu hơn hai tháng. Lợi: khách hàng không phải cập nhật thường xuyên. Hại: công ty phải vá lỗi cho nhiều bản cùng lúc.

### DEC-310 - Định hướng: trợ lý trong sản phẩm sau này
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bạn cho biết CyberOS sẽ có một agent hướng dẫn người dùng bên trong sản phẩm.
- Đã quyết: Không làm trong 1.0.0. Nhưng đợt "ngày đầu" và các module khai báo thuật ngữ, bước và thao tác theo một dạng chung, để trợ lý sau này đọc lại. Hình dạng, cấu hình AI và quyền của trợ lý chưa quyết; trợ lý chỉ hướng dẫn, không quyết định.
- Nếu muốn đổi: Chưa chuẩn bị gì cho trợ lý. Lợi: đỡ việc bây giờ. Hại: sau này phải viết lại nội dung hướng dẫn lần hai.

### DEC-311 - Cho phép đẩy thay đổi cơ sở dữ liệu lên môi trường thử
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bạn muốn công việc chạy tự động và song song.
- Đã quyết: Các phiên làm gói khóa AI và gói ứng dụng được đẩy thay đổi cơ sở dữ liệu lên môi trường thử (staging) mà không hỏi từng lần, nhưng vẫn ghi lại. Môi trường thí điểm và chính vẫn cần bạn đồng ý từng lần. Không bao gồm bí mật, tài khoản hay chi tiền. Hết hiệu lực khi cả hai gói được nghiệm thu.
- Nếu muốn đổi: Hỏi bạn từng lần đẩy. Lợi: kiểm soát chặt. Hại: công việc chậm, phải chờ.

### DEC-312 - Tài khoản Apple là tài khoản tổ chức CyberSkill
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Ứng dụng macOS và iOS cần tài khoản nhà phát triển Apple.
- Đã quyết: Dùng tài khoản tổ chức của CyberSkill vì đã có số D-U-N-S. Việc đăng ký, phí hằng năm và chứng chỉ do bạn tự làm.
- Nếu muốn đổi: Dùng tài khoản cá nhân của bạn. Lợi: nhanh hơn. Hại: ứng dụng mang tên cá nhân, khó chuyển giao về sau.

### DEC-313 - Chấp nhận bản mô tả gốc 0.5
- Loại: Ghi nhận
- Trạng thái: Đã thay bằng DEC-341
- Chuyện gì: Bạn chấp nhận bản mô tả gốc 0.5 (đợt ngày đầu, tên bản phát hành, quy tắc duyệt theo số người); không phải lệnh triển khai.

### DEC-314 - Bảy câu hỏi của bản sửa đổi 0.23
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (DEC-765 đổi Q4, sau bản sửa hiến chương)
- Chuyện gì: Bản sửa đổi về ngày đầu, tên bản phát hành và quy tắc theo số người có bảy câu hỏi.
- Đã quyết: Email thông báo chỉ gửi qua giao thức thư chuẩn (SMTP). Bản xem trước và cài đặt riêng của CyberSkill gửi qua tài khoản Resend hiện có; bạn tự tạo và cài khóa. Người thử "phiên đầu" là nhân viên CyberSkill chưa từng dùng sản phẩm. Ba từ cũ được thay. Trong dự án hai người, review của người đã rời vẫn được tính. Người review bên ngoài của dự án một người chỉ nhận đúng mục cần review.
- Nếu muốn đổi: Cho người review bên ngoài xem toàn bộ dự án. Lợi: họ hiểu bối cảnh tốt hơn. Hại: lộ nhiều dữ liệu hơn cho người ngoài.

### DEC-315 - Kiểm tra bảo mật bằng công cụ của Cloudflare
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bạn muốn kiểm tra bảo mật sau khi xây xong gói khóa AI và gói ứng dụng.
- Đã quyết: Dùng kỹ năng kiểm tra bảo mật mã nguồn của Cloudflare, bạn tự cài cho tài khoản của mình, không đưa tệp bên thứ ba vào kho mã. Không kiểm tra hệ thống đang chạy. Không dùng công cụ Claude-BugHunter vì nó dành cho tấn công thử hệ thống bên ngoài và bảo agent không dừng chờ owner.
- Nếu muốn đổi: Thuê một bên kiểm tra bảo mật độc lập. Lợi: góc nhìn con người, có trách nhiệm pháp lý. Hại: tốn tiền và thời gian.

### DEC-316 - Chấp nhận hiến chương bản 0.10
- Loại: Ghi nhận
- Trạng thái: Đã thay bằng DEC-439
- Chuyện gì: Bạn chấp nhận hiến chương 0.10, thêm quy tắc duyệt theo số người trong dự án mà không bỏ cổng nào.

### DEC-317 - Duyệt bản sửa đổi ngày đầu, tên bản và quy tắc theo số người
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt (Cổng 1) ba gói việc mới ở chế độ một người; duyệt không khởi động chi tiêu nào.

### DEC-318 - Bắt buộc ước tính chi phí cho cấu hình AI đám mây
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Kiểm tra bảo mật tìm ra lỗi: yêu cầu AI đám mây trên khóa tổ chức có thể vượt hạn mức chi tiêu chung mà không bị tính.
- Đã quyết: Khi owner thêm cấu hình AI đám mây, phải nhập chi phí ước tính mỗi yêu cầu lớn hơn 0. Mỗi yêu cầu trên khóa tổ chức trừ trước số tiền đó vào hạn mức chung. Cấu hình đã có phải nhập ước tính trước khi dùng. Yêu cầu trên khóa thành viên không trừ.
- Nếu muốn đổi: Tắt hẳn yêu cầu AI đám mây trên khóa tổ chức. Lợi: không có rủi ro chi tiêu. Hại: tổ chức không dùng được AI đám mây bằng khóa chung.
- Nên xem lại: có

### DEC-319 - Đăng review của agent cho bốn PR không cần hỏi
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Cho bốn PR cụ thể, review độc lập của agent được đăng dưới tài khoản GitHub của bạn mà không hỏi từng lần; DEC-322 mở rộng cho mọi PR do agent làm.

### DEC-320 - Cho hợp nhất PR tên bản phát hành với ba lỗi trung bình còn mở
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Ba lỗi mức trung bình là khoảng trống trong văn bản đã duyệt, không phải lỗi mã, nên PR được hợp nhất và ba mục được giải quyết ở bản sửa đổi sau.

### DEC-321 - Giữ cách chọn bằng chứng tái tạo hiện tại
- Loại: Kỹ thuật nội bộ
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Văn bản đã duyệt mô tả sai cách hệ thống chọn bằng chứng tái tạo cho dự án từ ba người, nên giữ cách mã đang làm và bản sửa đổi sau viết lại văn bản.

### DEC-322 - Đăng review của agent cho mọi PR do agent làm
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-718 (rút phép)
- Chuyện gì: Bạn phải đồng ý từng lần để đăng review của agent lên PR, rất chậm.
- Đã quyết: Review độc lập của agent cho mọi PR do agent làm được đăng dưới tài khoản GitHub của bạn mà không hỏi, đến khi bạn rút lại. Nội dung nguyên văn, có tiêu đề "Agent review - không phải review của người, không phải phê duyệt". Phiên viết mã không bao giờ tự đăng review cho mình. Không bao gồm phê duyệt hay hợp nhất.
- Nếu muốn đổi: Dùng một tài khoản riêng cho agent để đăng. Lợi: không có gì đăng dưới tên bạn mà bạn không đọc. Hại: phải tạo và quản lý thêm một tài khoản.
- Nên xem lại: có

### DEC-323 - Tính tiền yêu cầu AI đã gửi khi nhà cung cấp có thể đã thu
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-324
- Chuyện gì: Một yêu cầu AI đã gửi rồi thất bại thì số tiền đã trừ trước phải xử lý ra sao.
- Đã quyết: Nếu nhà cung cấp có thể đã thu tiền (trả lời thành công, hoặc không rõ kết quả) thì tính vào hạn mức. Chỉ hoàn lại khi chính nhà cung cấp từ chối bằng lỗi. Khóa thành viên vẫn không trừ.

### DEC-324 - Không tính tiền yêu cầu chưa tới nhà cung cấp
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Có yêu cầu AI thất bại trước khi được gửi đi (không tìm thấy địa chỉ, bị từ chối kết nối, lỗi chứng chỉ).
- Đã quyết: Những yêu cầu này không tính vào hạn mức chung, tiền trừ trước được hoàn lại. Các lỗi khác (hết giờ chờ, mất kết nối giữa chừng, lỗi không xác định) vẫn tính theo ước tính.
- Nếu muốn đổi: Tính mọi lần gửi. Lợi: đơn giản, không bao giờ chi vượt. Hại: hạn mức bị trừ cho những yêu cầu không tốn tiền thật.
- Nên xem lại: có

### DEC-325 - Xóa và gắn lại nhãn phát hành bị từ chối
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Đôi khi một nhãn phát hành bị công cụ từ chối và không có gì được công bố.
- Đã quyết: Chủ kho mã xóa nhãn đó và đẩy lại với tên đúng, mỗi lần xóa đều được ghi lại. Nhãn đã có bản phát hành được công bố thì không bao giờ bị xóa hay dời.
- Nếu muốn đổi: Dùng nhãn ứng viên đánh số thay vì xóa. Lợi: không bao giờ xóa nhãn. Hại: nhiều nhãn hơn, công cụ phức tạp hơn.

### DEC-326 - Duyệt bản sửa đổi viết lại các nợ đặc tả
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt (Cổng 1) bản sửa đổi chỉ viết lại sáu quyết định trước vào văn bản, không thêm yêu cầu mới, ở chế độ một người.

### DEC-327 - Agent review đọc hướng dẫn thay người kiểm chứng
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Ở chế độ một người, không có người kiểm chứng đọc các tài liệu hướng dẫn mà gói việc đã thay đổi.
- Đã quyết: Review độc lập của agent đọc các hướng dẫn đó, đối chiếu với sản phẩm thật, và ghi phát hiện hoặc ghi "không có". Agent chỉ kiểm tra hướng dẫn có đúng không; việc người mới có hiểu không được kiểm tra bằng buổi thử với người thật.
- Nếu muốn đổi: Bạn tự đọc hướng dẫn. Lợi: một người thật đánh giá độ dễ hiểu. Hại: tốn thời gian của bạn.

### DEC-328 - Ba quy tắc làm việc cho agent
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-409
- Chuyện gì: Bạn hay dùng ba lời nhắc khi làm việc và muốn ghi thành quy tắc.
- Đã quyết: Ghi vào hướng dẫn agent: agent làm liên tục trong danh sách việc đã duyệt và chỉ dừng ở các điểm đã nêu (phán quyết cổng, đẩy cơ sở dữ liệu, chi tiền, phát hành, đổi văn bản đã duyệt); review và sửa lặp lại đến khi không còn lỗi trung bình trở lên; làm song song mặc định. DEC-409 biến chúng thành chuẩn cho mọi PR có thay đổi mã.

### DEC-329 - Bản phát hành đầu có hai module SDD và EVOLVE
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-671 (phạm vi bản đầu; phần còn lại giữ, theo cách đọc của chúng tôi)
- Chuyện gì: Bạn muốn bản phát hành đầu có hai module hoàn chỉnh.
- Đã quyết: Bản đầu gồm SDD và EVOLVE hoàn chỉnh: phần kho mã (gói có ký, vòng tự kiểm tra và sửa, nút dừng khẩn, trần chi tiêu, một dự án thí điểm thứ hai) và phần ứng dụng (màn hình EVOLVE và công tắc bật tắt từng module). Agent ước tính bản đầu dời sang tháng 2 hoặc tháng 3 năm 2027 thay vì tháng 1.
- Nếu muốn đổi: Chỉ làm phần kho mã của EVOLVE trong bản đầu. Lợi: phát hành sớm hơn khoảng ba đến bốn tuần. Hại: chưa có màn hình và công tắc module trong ứng dụng.
- Nên xem lại: có

### DEC-330 - Định hướng các module sau và ba nguyên tắc của BRAIN
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-699 (phần đầu của module theo dõi vào bản đầu) và DEC-743 (giờ giấc của một người được đo, không chờ luật sư)
- Chuyện gì: Bạn nêu hướng đi lâu dài: SDD là xương sống quy trình, EVOLVE để cải tiến, BRAIN lưu tri thức, sau đó OBSERVER (giám sát) và LUMI (trợ lý cho ban lãnh đạo).
- Đã quyết: BRAIN theo ba nguyên tắc: chỉ suy ra từ hồ sơ của SDD và mọi câu trả lời truy được nguồn, không tự quyết; tri thức công việc và hồ sơ cá nhân tách riêng từ lúc thu thập, hồ sơ cá nhân xóa được khi người đó rời đi, không dùng để huấn luyện model; BRAIN đề xuất, con người quyết. Thu thập tính cách, thói quen nhân viên cần luật sư xem luật dữ liệu cá nhân Việt Nam trước. Chưa cho phép làm module nào sau.
- Nếu muốn đổi: Cho BRAIN tự động làm một số việc ngay từ đầu. Lợi: tiết kiệm công sức nhanh hơn. Hại: rủi ro sai quyết định và rủi ro pháp lý về dữ liệu nhân viên.
- Nên xem lại: có

### DEC-331 - SDD đọc là "Spec-Driven Delivery"
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: SDD dành cho mọi vai trò, không chỉ người viết phần mềm.
- Đã quyết: SDD đọc là "Spec-Driven Delivery" thay vì "Development". Tên viết tắt, mã gói và nhãn giữ nguyên. Tên các module khác là tên tạm; mã của module là tên viết thường và không bao giờ đổi.
- Nếu muốn đổi: Giữ "Development". Lợi: không phải sửa tài liệu. Hại: người ngoài nghĩ sản phẩm chỉ cho lập trình viên.

### DEC-332 - Đẩy nhanh bản đầu, ai cũng tiếp tục được bằng lệnh "start"
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bạn muốn làm bản đầu nhanh nhất có thể và tiếp tục được ở máy khác, phiên khác hay agent khác.
- Đã quyết: Trạng thái công việc được lưu trong kho mã, trong một kế hoạch sống được cập nhật mỗi lần đổi. Tăng tốc bằng làm song song, hỏi bạn sớm, ít PR hơn nhưng lớn hơn. Không nới cổng, review hay quy tắc nào.
- Nếu muốn đổi: Giữ nhịp bình thường. Lợi: ít áp lực, ít rủi ro sót. Hại: bản đầu ra chậm hơn.

### DEC-333 - Hỏi bạn theo lô đến bản phát hành đầu
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Trước đây mỗi lần chỉ hỏi bạn một quyết định, rất chậm.
- Đã quyết: Đến bản phát hành đầu, câu hỏi được gom thành lô theo giai đoạn, mỗi câu có các lựa chọn, được mất và khuyến nghị. Bạn trả lời "theo khuyến nghị" hoặc nêu câu khác ý. Việc tay của bạn vẫn một việc mỗi lần. Mỗi lô được lưu trong kho mã.
- Nếu muốn đổi: Quay lại hỏi từng câu. Lợi: mỗi quyết định được cân nhắc kỹ hơn. Hại: chậm hơn nhiều.

### DEC-334 - Lô câu hỏi 1: hình dạng của EVOLVE
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-335
- Chuyện gì: Câu 1 đến 15 của lô 1 định hình EVOLVE và module.
- Đã quyết: Theo khuyến nghị: EVOLVE chạy theo lịch trên hệ thống CI; trần chi tiêu tính bằng USD theo vòng, tuần, tháng, chỉ owner được nâng; không gắn nhãn phát hành trừ khi dự án bật; owner bật tắt từng module cho mỗi cài đặt; màn hình EVOLVE chủ yếu chỉ đọc. Câu về dự án thí điểm thứ hai được DEC-335 đổi.

### DEC-335 - Lô câu hỏi 2: EVOLVE chạy đầy đủ, tài khoản bot hợp nhất
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-340
- Chuyện gì: Lô 2 có 12 câu hỏi cho EVOLVE và quy tắc tách vai.
- Đã quyết: Bản đầu chạy mọi việc chiến lược EVOLVE mô tả (chi phí gấp đôi, phát hành muộn hơn). Một tài khoản bot mở PR và tự hợp nhất khi có phê duyệt của người khác, kiểm tra đạt và review agent; không có thông tin đăng nhập của bạn trên CI. Bộ công cụ có một cài đặt để kiểm tra luôn đạt mà không kiểm, nghĩa là tắt cổng của một dự án bằng một dòng. Tạm bỏ dự án thí điểm thứ hai (DEC-340 đổi lại).
- Nên xem lại: có

### DEC-336 - Tách buổi thử "phiên đầu"
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Buổi thử "phiên đầu" với người mới cần người thật, nhưng bạn đang làm một mình.
- Đã quyết: Bạn tự đi thử bốn vai trên một cài đặt thử mới, đủ để nghiệm thu đợt ngày đầu. Buổi thử với nhân viên CyberSkill chưa từng dùng sản phẩm dời đến trước bản đóng băng phát hành và là điều kiện để phát hành.
- Nếu muốn đổi: Giữ buổi thử với người mới trước khi nghiệm thu. Lợi: thấy chỗ khó hiểu sớm. Hại: nghiệm thu phải chờ có người và lịch.

### DEC-337 - Duyệt bản sửa đổi 0.25
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt (Cổng 1) bản sửa đổi ghi lại các câu trả lời lô 1, lô 2 và việc tách buổi thử, ở chế độ một người.

### DEC-338 - Nghiệm thu gói tên bản phát hành
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn nghiệm thu (Cổng 2) gói đặt tên bản phát hành theo năm, tháng và số bản, ở chế độ một người.

### DEC-339 - Nghiệm thu gói khóa AI của thành viên và AI đám mây
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn nghiệm thu (Cổng 2) gói khóa AI của thành viên và cấu hình AI đám mây, ở chế độ một người; môi trường thí điểm và chính chưa được cập nhật.

### DEC-340 - Lô câu hỏi 3: dự án thí điểm, dừng hẳn và tắt bộ công cụ
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Lô 3 trả lời các câu còn lại về EVOLVE.
- Đã quyết: Dự án thí điểm thứ hai được dùng lại, nhưng mọi thay đổi chỉ vào một nhánh tích hợp, không bao giờ vào nhánh chính, nên không có gì được triển khai. Khi EVOLVE dừng thì không chạy gì, kể cả sửa khẩn; người tự làm bằng tay. PR tắt bộ công cụ theo quy tắc review hiện hành, kể cả tác giả được miễn, nên một owner được miễn có thể tự tắt bộ công cụ một mình.
- Nếu muốn đổi: PR tắt bộ công cụ luôn cần người khác phê duyệt. Lợi: không ai một mình tắt được cổng kiểm soát. Hại: dự án một người bị kẹt khi cần tắt.
- Nên xem lại: có


### DEC-341 - Chấp nhận bản mô tả sản phẩm v0.6
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn chấp nhận bản mô tả sản phẩm v0.6 (thêm phần lõi module, module EVOLVE và 16 đề xuất), chỉ để lập kế hoạch chi tiết, chưa cho phép xây, chi tiền hay phát hành.

### DEC-342 - Trả lời 10 câu hỏi đợt 4 về EVOLVE và tài khoản agent
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Module EVOLVE (vòng lặp agent AI tự sửa lỗi) cần các luật về ai duyệt, ai dừng và agent dùng tài khoản nào.
- Đã quyết: Agent AI có tài khoản GitHub riêng; tài khoản cá nhân của bạn chỉ bạn dùng. Chỉ bạn duyệt được một đợt sửa của vòng lặp trong CyberOS, và người duyệt chịu trách nhiệm. Chỉ bạn bật hoặc tắt nút dừng khẩn cấp; các việc chạy theo lịch cần một quyết định riêng bằng lời của bạn.
- Nếu muốn đổi: Cho thêm một người khác (ví dụ trưởng nhóm) duyệt các đợt sửa nhỏ. Lợi: Bạn bớt việc, vòng lặp chạy nhanh hơn. Hại: công ty phụ thuộc vào phán đoán của người khác, rủi ro lỗi lọt vào cao hơn.
- Nên xem lại: có

### DEC-343 - Ghi nhận bốn dòng test sửa ngoài phạm vi cho phép
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bốn dòng test bị sửa ngoài hai loại được phép; bạn chọn ghi nhận là sai lệch để xét khi nghiệm thu, không sửa lại.

### DEC-344 - Nghiệm thu gói luật review theo quy mô nhóm (chế độ một người)
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn nghiệm thu gói "luật review theo quy mô nhóm" với năm sai lệch đã nêu, bỏ qua phần người review thứ hai vì bạn là lập trình viên duy nhất.

### DEC-345 - Dựng bản cài tạm "daywalk" để thử bốn vai trò
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Cần một bản cài mới, dữ liệu giả, để người thật đi thử sản phẩm theo bốn vai trò.
- Đã quyết: Dựng một bản cài tạm riêng, chỉ dữ liệu giả, xoá sau khi xong. Công ty trả phí máy chủ theo giờ trong gói hiện có; bạn tự đổi cài đặt và duyệt từng lần đẩy dữ liệu.

### DEC-346 - Sửa lỗi đổi người duyệt không hỏi xác nhận
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-353
- Chuyện gì: Khi chủ tổ chức chọn người duyệt mới cho dự án, hệ thống thay người cũ ngay, không hỏi lại.
- Đã quyết: Sửa lỗi trước khi nghiệm thu: hệ thống hỏi xác nhận và nêu tên người bị thay. Việc "đi thử lại vai chủ tổ chức" sau đó được DEC-353 bỏ qua.

### DEC-347 - Rà soát giao diện toàn bộ màn hình
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bạn thấy giao diện rối và quá nhiều chữ giải thích, trên mọi màn hình, không chỉ các màn hình bạn chụp.
- Đã quyết: Màn hình vai trò dự án được làm lại ngay cùng bản sửa lỗi. Mọi điểm khác (17 thay đổi trên 16 màn hình, cắt khoảng 59 câu) vào một đợt làm lại giao diện trước khi chốt bản phát hành thử.
- Nếu muốn đổi: Làm lại giao diện ngay trước khi nghiệm thu gói đang làm. Lợi: người dùng thấy giao diện tốt sớm hơn. Hại: nghiệm thu và phát hành bị chậm lại.

### DEC-348 - Đính chính: người duyệt cũ vẫn là thành viên
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Đính chính DEC-346: thay người duyệt không làm người cũ mất tư cách thành viên; việc mất tư cách là do một thao tác xoá riêng.

### DEC-349 - Sửa lỗi dự án một người không có cách thêm thành viên
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-353
- Chuyện gì: Khi đi thử lại, màn hình vai trò dự án không có cách thêm thành viên, nên dự án một người bị kẹt.
- Đã quyết: Màn hình nói rõ dự án một người hoạt động thế nào và có đường dẫn để thêm người thứ hai, không đổi luật. Việc "đi thử lại" sau đó được DEC-353 bỏ qua.

### DEC-350 - Quyền GOD: toàn quyền trên mọi luật
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-357 (sau đó DEC-427 và DEC-429 sửa tiếp)
- Chuyện gì: Bạn muốn có một vai trò toàn quyền, cả trong sản phẩm lẫn trong kho mã của dự án.
- Đã quyết: Chủ tổ chức giữ quyền GOD và có thể trao cho bất kỳ ai, kể cả agent AI, và tự chịu trách nhiệm. Trước mỗi hành động mà luật thường cấm, hệ thống nêu rủi ro cho người duyệt; trách nhiệm thuộc về người duyệt và người giữ quyền. Bạn từ chối các giới hạn Claude đề xuất cho agent giữ quyền này (ví dụ việc không thể đảo ngược phải chờ chủ).
- Nên xem lại: có

### DEC-351 - EVOLVE: tắt dần vùng đã sạch và chọn model theo độ khó
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Vòng lặp EVOLVE kiểm tra mọi vùng mã mỗi vòng, tốn chi phí AI không cần thiết.
- Đã quyết: Vùng nào sạch hai lần liên tiếp thì tạm tắt, bật lại khi có file đổi hoặc có lỗi. Ba lần liên tiếp không sạch thì vòng lặp dừng và hỏi người. Model AI chọn theo độ khó công việc, thử model rẻ hơn khi ổn, ghi chi phí theo vai trò cho báo cáo tuần.
- Nếu muốn đổi: Giữ kiểm tra mọi vùng mỗi vòng. Lợi: ít bỏ sót lỗi hơn. Hại: chi phí AI cao hơn nhiều.

### DEC-352 - Sổ ghi hành động GOD không ai sửa hay xoá được
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-814 (ở sản phẩm, chủ sở hữu sửa hay xóa được một dòng)
- Chuyện gì: Cần biết hành động GOD có được sửa hay xoá chính sổ ghi các hành động GOD hay không.
- Đã quyết: Sổ ghi GOD chỉ được ghi thêm, kể cả với GOD. Mỗi dòng ghi hành động, người duyệt, người giữ quyền, thời gian, đối tượng và rủi ro đã nêu. DEC-427 từng định bỏ luật này, nhưng DEC-429 giữ lại.
- Nếu muốn đổi: Cho xoá nhưng để lại dấu "đã xoá bởi ai, lúc nào". Lợi: xoá được thông tin nhạy cảm ghi nhầm. Hại: không còn chứng minh đầy đủ ai chịu trách nhiệm việc gì.
- Nên xem lại: có

### DEC-353 - Dùng quyền GOD để không đi thử lại vai chủ tổ chức
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn dùng quyền GOD bỏ qua bước "đi thử lại" sau bản sửa lỗi, vì bản sửa đã qua test và nhiều vòng review, và lần đi thử của người mới vẫn chặn trước khi phát hành.

### DEC-354 - Cho merge một PR dù hai kiểm tra bắt buộc báo lỗi
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Một PR chỉ chứa hồ sơ bị chặn vì cảnh báo bảo mật thư viện mới công bố, không liên quan; bạn cho merge một lần bằng quyền admin, và lỗi thư viện được sửa ngay ở PR sau.

### DEC-355 - Nghiệm thu gói ngày đầu dùng tại bản đã sửa lỗi thư viện
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn chọn nghiệm thu tại bản mới nhất đã sửa lỗi thư viện, để sản phẩm giao không còn cảnh báo bảo mật mở.

### DEC-356 - Nghiệm thu gói "ngày đầu sử dụng" (chế độ một người)
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn nghiệm thu gói "ngày đầu sử dụng" với các sai lệch đã nêu; lần đi thử của người mới vẫn chặn trước khi phát hành.

### DEC-357 - Giới hạn của GOD: chỉ chủ trao quyền, luôn nêu rủi ro
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-427 (DEC-429 giữ lại một phần); DEC-809 (với người giữ GOD); DEC-813 và DEC-815 (ai được gỡ GOD)
- Chuyện gì: Cần luật khi agent AI giữ quyền GOD và hành động lúc không có người theo dõi.
- Đã quyết: Khi chủ (S) trao GOD cho agent, chủ duyệt sẵn một bản nêu rủi ro dùng chung; mỗi hành động của agent dẫn chiếu bản đó và ghi chủ là người duyệt. Chỉ chủ trao và thu hồi GOD; không hành động GOD nào được bỏ bước nêu rủi ro. DEC-427 sau đó bỏ cả các giới hạn bảo vệ chủ này.

### DEC-358 - Chấp nhận bản mô tả sản phẩm v0.7
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn chấp nhận bản mô tả sản phẩm v0.7, thêm quyền GOD và sổ ghi GOD, chỉ để lập kế hoạch.

### DEC-359 - Làm xong SDD trước, CHAT sau, không đặt ngày
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-407; DEC-697 (phần CHAT sau SDD)
- Chuyện gì: Cần chốt thứ tự ưu tiên giữa các module và cách lập kế hoạch.
- Đã quyết: Ưu tiên số một là làm xong module SDD nhanh nhất có thể. CHAT (nhắn tin giữa nhân viên, sau đó thêm trợ lý AI) là module mới, bắt đầu sau SDD; khi đó bạn mở các module khác song song. Kế hoạch chỉ là danh sách việc theo thứ tự, không ngày, không ước lượng số ngày. DEC-407 mở rộng phạm vi "xong SDD".

### DEC-360 - Duyệt Gate 1 bản sửa v0.26 (lõi module, GOD)
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt bộ tài liệu v0.26 (lõi module, tắt bộ công cụ, quyền GOD) để bắt đầu xây; bản hiến chương v0.11 đi kèm về sau không bao giờ được thông qua.

### DEC-361 - Cho phép bản nâng cấp ghi dữ liệu khi SDD đang tắt
- Loại: Kỹ thuật nội bộ
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bản nâng cấp của người vận hành sẽ hỏng khi module SDD tắt, nên bạn cho sửa ngay trong tài liệu để bản nâng cấp được ghi dữ liệu.

### DEC-362 - Một người review rời công ty: ai duyệt thay đổi cấu hình GitHub
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (DEC-767: không cần người duyệt bằng chứng thứ hai)
- Chuyện gì: Người giữ vai trò review bằng chứng và đồng chủ mã đã rời công ty, tài khoản đã xoá.
- Đã quyết: Bạn duyệt các PR đổi cấu hình GitHub do tài khoản agent mở. Hai thành viên khác (Justin, Ryan) vẫn là chủ mã dự phòng và duyệt thay khi tài khoản agent chưa sẵn sàng. Hiện không ai giữ vai trò review bằng chứng; bạn sẽ chỉ định người mới.
- Nếu muốn đổi: Chỉ định ngay một người review bằng chứng mới. Lợi: có người thứ hai kiểm tra trước khi nghiệm thu. Hại: tốn thời gian của người đó và chậm hơn.
- Nên xem lại: có

### DEC-363 - Ghi rủi ro của lần duyệt v0.26
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Ghi lại rủi ro của lần duyệt DEC-360: không có người thứ hai đọc, quyền GOD chạm vào mọi kiểm soát, và người review bằng chứng đã rời đi.

### DEC-364 - Duyệt Gate 1 bản sửa v0.26.1
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt bản sửa nhỏ v0.26.1 (bản nâng cấp được ghi khi module tắt, thứ tự khoá), chấp nhận rủi ro không có người đọc thứ hai.

### DEC-365 - Nhóm dùng CHAT qua ứng dụng iOS và macOS
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-862 (trình duyệt trước, mỗi ứng dụng vào khi phần của nó sẵn sàng)
- Chuyện gì: Bạn muốn nhân viên dùng CHAT trên điện thoại và máy Mac ngay khi CHAT xong.
- Đã quyết: Dùng ứng dụng iOS và macOS đã có trong đặc tả. Năm điểm còn mở (thông báo đẩy, lưu tin nháp, xem khi mất mạng, Android, thời điểm phát hành) sẽ quyết khi đặc tả CHAT.
- Nếu muốn đổi: Chỉ dùng bản web lúc đầu. Lợi: ít việc hơn. Hại: nhân viên khó dùng hằng ngày trên điện thoại.

### DEC-366 - Tài khoản dịch vụ được nhận ở mọi đường gọi
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Tài khoản dịch vụ (dùng cho agent) chưa rõ được dùng ở các đường gọi riêng của máy trạm và việc chạy theo lịch hay không.
- Đã quyết: Khoá của tài khoản dịch vụ được nhận ở mọi đường gọi, kể cả các đường đó. Trong lúc chờ tài liệu, các đường đó tạm từ chối.
- Nếu muốn đổi: Giữ các đường của máy trạm và lịch chạy ngoài phạm vi tài khoản dịch vụ. Lợi: bề mặt tấn công nhỏ hơn nếu lộ khoá. Hại: agent giữ GOD không làm được mọi việc.
- Nên xem lại: có

### DEC-367 - Tài khoản dịch vụ tự làm máy trạm của mình
- Loại: Kỹ thuật nội bộ
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bạn chọn cách để tài khoản dịch vụ giữ GOD tự làm máy trạm, và sửa phần mềm máy trạm để nhận dữ liệu việc từ chính nó.

### DEC-368 - Việc xếp hàng của tài khoản dịch vụ nhận dữ liệu khi nhận việc
- Loại: Kỹ thuật nội bộ
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bạn chọn cách giao dữ liệu cho việc của tài khoản dịch vụ: dữ liệu chỉ trả ra một lần, lúc nhận việc.

### DEC-369 - Duyệt Gate 1 bản sửa v0.26.2
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt bản sửa v0.26.2 (tài khoản dịch vụ trên mọi đường gọi), chấp nhận rủi ro bề mặt tấn công rộng hơn nếu lộ khoá.

### DEC-370 - Đợt câu hỏi 5: GOD không đổi được ai là chủ
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-427 (DEC-429 giữ lại một phần); DEC-782 (chỉ chủ hoặc người được trao GOD chỉ đạo AI giữ GOD)
- Chuyện gì: Cần luật để quyền GOD không lấy mất quyền của chủ tổ chức (S).
- Đã quyết: Không hành động GOD nào đổi được ai là chủ, hay bắt đầu, kết thúc một quyền GOD. Chỉ người chịu trách nhiệm cho agent hoặc chủ mới tạo được mã điều hướng cho agent. Khi khôi phục quyền chủ, mọi quyền GOD của chủ cũ kết thúc. DEC-427 sau đó bỏ các giới hạn này, DEC-429 giữ lại phần khôi phục chủ.

### DEC-371 - Hướng cho EVOLVE: cách cài chung và chia vùng
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Cần hướng cho bản EVOLVE: cách cài module vào một kho mã có sẵn hay mới, và cách chạy trên kho mã lớn hoặc phụ thuộc kho khác.
- Đã quyết: Mọi module dùng một cách cài chung: tự nhận dạng kho, báo cáo trước khi ghi, có cách gỡ. Kho mã chia thành các vùng không chồng nhau, mỗi vùng có trần chi phí tuần riêng, chung một trần tháng và một nút dừng. Kho khác mà kho này phụ thuộc chỉ được đọc, không tự đổi phá vỡ qua kho khác.
- Nếu muốn đổi: Một vùng duy nhất cho cả kho. Lợi: đơn giản hơn. Hại: kho lớn chạy chậm và khó kiểm soát chi phí.

### DEC-372 - Số phiên bản đổi sang dạng năm.tháng.số
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-373 (DEC-380 cho v0.8 và v0.27 giữ số cũ); DEC-863 (bản dựng bị bỏ dùng lại số)
- Chuyện gì: Bạn muốn mọi số phiên bản theo dạng năm.tháng.số (ví dụ 2027.1.5).
- Đã quyết: Áp dụng cho bản phát hành, bộ công cụ, ứng dụng và tài liệu. Mỗi thứ có bộ đếm riêng, chỉ tăng, không quay về 1. Chưa đổi gì cho đến khi có bản sửa tài liệu được duyệt.

### DEC-373 - Cách chuyển số phiên bản sang dạng mới
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Cần quyết cách chuyển từ số cũ sang dạng năm.tháng.số.
- Đã quyết: Bộ đếm tiếp tục từ số hiện tại, không bắt đầu lại. Phiên bản tài liệu lấy tháng viết; bản phát hành lấy tháng dựng bản thử đầu tiên. File, thẻ và hồ sơ cũ giữ số cũ.
- Nếu muốn đổi: Đếm lại từ 1 mỗi tháng. Lợi: số ngắn, dễ đọc. Hại: khó so sánh phiên bản cũ và mới.

### DEC-374 - Thông báo khi module có bản cập nhật
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bạn hỏi bên nhận module có tự được báo khi module gốc cập nhật không; hiện chưa có.
- Đã quyết: Mỗi module có việc chạy theo lịch mở PR cập nhật. Màn hình bảo trì có nút kiểm tra "có bản mới" đọc kênh phát hành riêng. Bản sửa tài liệu sẽ nói rõ gửi gì ra ngoài, gửi đi đâu và cách khách hàng tắt.
- Nếu muốn đổi: Không gửi gì ra ngoài bản cài, khách tự kiểm tra. Lợi: bảo vệ dữ liệu khách tốt nhất. Hại: khách dễ chạy bản cũ có lỗi.
- Nên xem lại: có

### DEC-375 - Duyệt Gate 1 bản sửa v0.26.3
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt bản sửa v0.26.3 (các trả lời của đợt câu hỏi 5 về GOD và chủ tổ chức) với tám cách hiểu đã nêu.

### DEC-376 - Đợt câu hỏi 7: xác nhận khôi phục từ bản sao lưu
- Loại: Kỹ thuật nội bộ
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn chọn cách xác nhận một lần khôi phục dữ liệu là hợp lệ bằng biên nhận lưu ngoài cơ sở dữ liệu, và cách kiểm tra sổ GOD hằng đêm.

### DEC-377 - Hướng nền tảng: góp ý module, CLI cho agent, CyberSkill bật tắt module
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bạn muốn làm ngay các phần nền tảng, không chờ bản 1.0.
- Đã quyết: Góp ý cải tiến module được thu ở nơi nhận và gửi về gốc để bạn quyết. Có một cổng CLI và MCP chung cho agent. Khách chỉ cài CyberOS; CyberSkill điều khiển module nào được bật theo gói khách mua, và bản cài có thể tự tải file quyền mới. Chi tiết quyết ở DEC-379.

### DEC-378 - Duyệt Gate 1 bản sửa v0.26.4
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt bản sửa v0.26.4 (biên nhận khôi phục và kiểm tra bản sao lưu), chấp nhận rủi ro người có cả hai quyền truy cập có thể giả một lần khôi phục.

### DEC-379 - Đợt câu hỏi 8: góp ý, quyền truy cập cho agent và bản quyền module
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Cần chi tiết cho góp ý module, cổng cho agent và cách CyberSkill bán quyền dùng module.
- Đã quyết: Góp ý chỉ rời bản cài khi một người tự gửi sau khi xem trước, đã lọc bí mật. Mỗi người, mỗi thiết bị có khoá riêng, chỉ có quyền của người đó; việc duyệt vẫn phải làm trong trình duyệt. Mọi module trừ lõi cần file quyền có chữ ký của CyberSkill; báo trước 30 ngày khi hết hạn, hết hạn thì module tắt; thanh toán ngoài ứng dụng. Việc tự tải file quyền mặc định tắt, chỉ gửi mã bản cài.
- Nếu muốn đổi: Không khoá module bằng file quyền. Lợi: khách cài dễ hơn, ít hỗ trợ. Hại: CyberSkill khó thu tiền theo module.
- Nên xem lại: có

### DEC-380 - Chấp nhận bản mô tả sản phẩm v0.8
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn chấp nhận bản mô tả sản phẩm v0.8 (kênh phân phối, góp ý, bản quyền module, số phiên bản mới, vùng EVOLVE), chỉ để lập kế hoạch.

### DEC-381 - Làm việc qua CyberOS, agent chạy suốt ngày đêm
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bạn muốn chuyển việc từ máy cá nhân sang CyberOS, với agent AI chạy suốt ngày đêm trên máy chủ.
- Đã quyết: Máy chạy agent dùng tài khoản agent, quyền tối thiểu, không bao giờ giữ GOD. Mỗi chỗ agent phải dừng trở thành một yêu cầu duyệt mà chỉ bạn cấp. Thuê máy chủ là chi tiền và chờ bạn duyệt. Chi tiết ở DEC-382.

### DEC-382 - Đợt câu hỏi 9: tài khoản agent, hộp duyệt và máy chạy agent
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Cần luật cụ thể cho tài khoản agent, hộp yêu cầu duyệt và máy chạy agent.
- Đã quyết: Tài khoản agent do chủ đăng ký, có người chịu trách nhiệm, quyền tối thiểu, không bao giờ duyệt việc người phải duyệt. Trong bản cài của CyberSkill, agent không bao giờ giữ GOD (khách vẫn được trao). Việc mới như chi tiền, đẩy dữ liệu, phát hành hay đổi tài liệu đã duyệt cần bạn cấp và được ghi lại. Máy chạy agent có trần chi tiêu ngày và tháng, có nút dừng, không giữ khoá cơ sở dữ liệu thật. DEC-497 (về sau) mở hướng trao GOD cho tài khoản agent nhưng chưa đổi gì.
- Nếu muốn đổi: Trao GOD cho tài khoản agent trong bản cài của CyberSkill. Lợi: agent tự làm được nhiều hơn, bạn bớt duyệt. Hại: một lỗi hoặc một lệnh độc hại agent đọc phải có thể gây hại lớn.
- Nên xem lại: có

### DEC-383 - Chấp nhận bản mô tả sản phẩm v0.9
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn chấp nhận bản mô tả sản phẩm v0.9 (tài khoản agent, hộp duyệt, máy chạy agent), chỉ để lập kế hoạch.

### DEC-384 - Duyệt Gate 1 bản sửa v0.27 (kênh, agent, bản quyền module)
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt bộ tài liệu v0.27 để xây sáu gói nền tảng; tài khoản agent chỉ có quyền thành viên, và chủ cấp các việc chi tiền, đẩy dữ liệu, phát hành.

### DEC-385 - Đợt câu hỏi 10: cách GOD gạt bỏ một luật
- Loại: Kỹ thuật nội bộ
- Trạng thái: Đã sửa bởi DEC-386
- Chuyện gì: Bạn chọn cách phân loại mọi lời từ chối của hệ thống (luật hay sự thật) để GOD biết luật nào gạt được, và chia việc xây thành ba phần.

### DEC-386 - GOD được hành động trong lúc bảo trì
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-387
- Chuyện gì: Trong lúc bảo trì (đang khôi phục dữ liệu), chưa rõ GOD có được hành động không.
- Đã quyết: Kiểm tra bảo trì là một luật như mọi luật khác, GOD được gạt bỏ; hành động ghi trong lúc này có thể mất khi khôi phục, và bản nêu rủi ro nói rõ điều đó.

### DEC-387 - Trong lúc bảo trì chỉ chạy hành động GOD có ghi rõ
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Review thấy một hành động GOD không nhắc tới bảo trì vẫn ghi vào dữ liệu đang bị khôi phục mà không cảnh báo.
- Đã quyết: Trong lúc bảo trì, chỉ hành động GOD nào ghi rõ là chạy trong lúc bảo trì mới được duyệt và dùng. Đề xuất và hủy vẫn làm được, nhưng có thể mất khi khôi phục.
- Nếu muốn đổi: Cấm mọi hành động GOD trong lúc bảo trì. Lợi: không mất dữ liệu ghi dở. Hại: không sửa được sự cố khẩn trong lúc bảo trì.

### DEC-388 - Duyệt Gate 1 bản sửa v0.26.5
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt bản sửa v0.26.5 (cách GOD gạt bỏ luật và luật lúc bảo trì), chấp nhận rủi ro phân loại sai khoảng 570 lời từ chối.

### DEC-389 - Agent làm việc bằng tài khoản agent riêng
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-444
- Chuyện gì: Trước đây agent dùng tài khoản GitHub của bạn.
- Đã quyết: Agent dùng tài khoản agent riêng, với khoá quyền giới hạn trong kho mã CyberOS, không có quyền admin. Máy của bạn vẫn dùng tài khoản của bạn. Khoá đầu tiên bị lộ qua ảnh chụp màn hình và đã thu hồi trước khi dùng. DEC-444 sau đó đổi cách agent đẩy mã.

### DEC-390 - Đặt kho cấu hình chung của tổ chức GitHub thành công khai
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn đặt kho cấu hình chung của tổ chức GitHub thành công khai để một kiểm tra bắt buộc chạy được; quyết định được ghi sau khi đã làm.

### DEC-391 - PR của agent không cần người duyệt
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-425 (DEC-423 tạm dừng luật này, DEC-424 và DEC-425 thay hẳn)
- Chuyện gì: Mỗi PR của tài khoản agent cần bạn duyệt, làm chậm công việc.
- Đã quyết: Tài khoản agent được miễn duyệt của người, áp dụng sau khi một việc xây nhất định xong. Thay đổi cấu hình GitHub vẫn cần chủ mã duyệt.

### DEC-392 - Mã cho các lời từ chối không phải luật
- Loại: Kỹ thuật nội bộ
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bạn chọn mỗi loại lời từ chối "không phải luật" có một mã riêng cho lõi và một mã riêng cho SDD.

### DEC-393 - Bàn giao quyền chủ không bao giờ là hành động GOD
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-427 (DEC-429 giữ lại một phần)
- Chuyện gì: Review thấy GOD có thể bàn giao quyền chủ tổ chức trong lúc bảo trì.
- Đã quyết: Việc bàn giao quyền chủ không bao giờ chạy như hành động GOD. Việc này cần một bản sửa tài liệu (v0.26.6).

### DEC-394 - Tách các file ngoài phạm vi sang việc tiếp theo
- Loại: Kỹ thuật nội bộ
- Trạng thái: Đã sửa bởi DEC-396
- Chuyện gì: Bạn chọn chuyển một số màn hình và đường gọi sang một việc tiếp theo; DEC-396 thu hẹp lại vì không gỡ ra được.

### DEC-395 - Bản sửa v0.26.6 gói các trả lời về bàn giao quyền chủ
- Loại: Kỹ thuật nội bộ
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn chọn gói DEC-393 và DEC-394 vào một bản sửa tài liệu, và việc xây liên quan chờ bản sửa đó được duyệt mới được merge.

### DEC-396 - Đính chính DEC-393 và DEC-394
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Claude đính chính số tài liệu bị ảnh hưởng và thu hẹp việc tách file vì không gỡ ra được; phần thu hẹp được bạn duyệt ở DEC-397.

### DEC-397 - Duyệt Gate 1 bản sửa v0.26.6
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt bản sửa v0.26.6: không hành động GOD nào đổi được ai là chủ; rủi ro là trong lúc bảo trì chủ không bàn giao được quyền.

### DEC-398 - Gắn mã cho các lời từ chối còn thiếu mã
- Loại: Kỹ thuật nội bộ
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn chọn gắn mã cho vài lời từ chối của lõi trong một việc xây sau, và nêu rõ các thay đổi màn hình đi kèm.

### DEC-399 - Lời từ chối của chính cơ chế GOD không bao giờ bị gạt bỏ
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Các bước của chính cơ chế GOD (đề xuất, duyệt, trao, thu hồi, mã điều hướng) có lời từ chối chưa có mã.
- Đã quyết: Lời từ chối của các bước này nằm trong danh sách "không bao giờ gạt bỏ", để GOD không tự phá cơ chế kiểm soát của chính nó.
- Nếu muốn đổi: Cho GOD gạt bỏ cả các lời từ chối này. Lợi: GOD thật sự không giới hạn. Hại: một hành động sai có thể phá bước nêu rủi ro và duyệt.

### DEC-400 - Bước chọn chủ đầu tiên được bảo vệ như quyền chủ
- Loại: Kỹ thuật nội bộ
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bạn xác nhận hai kiểm tra về việc ai trở thành chủ đầu tiên dùng cùng mã "không phải chủ" và không bao giờ bị gạt bỏ.

### DEC-401 - Tạm giữ khoá chặn GOD đổi các bản ghi về chủ và tài khoản
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-402
- Chuyện gì: Hệ thống đang tạm chặn mọi hành động GOD đổi bản ghi người dùng và tài khoản dịch vụ.
- Đã quyết: Giữ khoá chặn tạm thời; câu hỏi nên mở tới đâu được đưa cho bạn trước bước xây tiếp theo.

### DEC-402 - Mở khoá chặn đúng bằng phạm vi tài liệu cho phép
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Cần quyết GOD được làm gì với bản ghi người dùng và tài khoản dịch vụ.
- Đã quyết: GOD được nhận người mới, kết thúc tư cách của người thường, cho nghỉ tài khoản dịch vụ không giữ GOD, đổi khoá, và sửa hoặc xoá bản ghi người thường (trừ mã và email). Vẫn cấm mọi việc trên danh sách chủ, danh sách người giữ GOD, khoá dịch vụ, và bản ghi của chủ, người giữ GOD hay tài khoản dịch vụ.
- Nếu muốn đổi: Chỉ cho GOD đụng tới người, chặn tài khoản dịch vụ. Lợi: an toàn hơn cho tài khoản của agent. Hại: cần thêm bản sửa tài liệu và GOD bị giới hạn.
- Nên xem lại: có

### DEC-403 - Một luật chung cho mọi lời từ chối chưa có mã
- Loại: Kỹ thuật nội bộ
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bạn chọn một luật chung để phân loại mọi lời từ chối chưa có mã (về chủ, sự thật, cấu hình, hay luật gạt được).

### DEC-404 - Phân việc xử lý ba kiểm tra cho các phần xây
- Loại: Kỹ thuật nội bộ
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn chọn phần xây nào xử lý ba kiểm tra cụ thể, không cần bản sửa tài liệu.

### DEC-405 - Phần xây 04b chờ bản sửa v0.26.7 được duyệt
- Loại: Kỹ thuật nội bộ
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn chọn để một phần xây chờ bản sửa tài liệu v0.26.7 được duyệt rồi mới merge.

### DEC-406 - Duyệt Gate 1 bản sửa v0.26.7
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt bản sửa v0.26.7 (lời từ chối của cơ chế GOD không bao giờ gạt bỏ, luật chung cho lời từ chối chưa có mã); rủi ro là chuỗi lỗi trả về đổi và ứng dụng khách cũ có thể hỏng.

### DEC-407 - "Xong SDD" gồm cả bản v0.26 và v0.27
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-697 (phần CHAT sau SDD)
- Chuyện gì: Cần rõ "làm xong SDD" (DEC-359) gồm những gì.
- Đã quyết: Xong SDD nghĩa là các gói của v0.26 và sáu gói nền tảng của v0.27 đều được nghiệm thu, mỗi gói một lần. CHAT vẫn bắt đầu sau đó. Bản EVOLVE sau v0.27 không nằm trong phạm vi này. DEC-563 thêm vào phạm vi: bản sửa đổi chuyển hiến chương ra thư mục chung và việc xây của nó.
- Nếu muốn đổi: Chỉ tính v0.26 là xong SDD. Lợi: bắt đầu CHAT sớm hơn. Hại: các phần nền tảng (agent, bản quyền module) chưa xong khi mở module mới.

### DEC-408 - Sửa hết lỗi nhỏ trước khi đưa ra nghiệm thu
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Trước đây các lỗi nhỏ (low) được gom sửa hằng tháng.
- Đã quyết: PR chỉ merge khi không còn lỗi mức trung bình trở lên. Mỗi đợt việc sửa mọi lỗi nhỏ đang mở. Không đưa gói nào ra nghiệm thu khi còn lỗi nhỏ mở. DEC-411 và DEC-414 nói rõ cách áp dụng. DEC-566 giữ nguyên luật này cho các gói còn lại.
- Nếu muốn đổi: Sửa hết lỗi nhỏ trước mỗi lần merge. Lợi: chất lượng cao nhất. Hại: mỗi PR chậm hơn nhiều.

### DEC-409 - Bốn chuẩn bắt buộc cho mọi PR có đổi mã
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bạn muốn bốn chuẩn làm việc áp dụng cho mọi PR đổi mã mới, không chỉ mã đã có.
- Đã quyết: Mỗi PR đổi mã phải (1) giữ hoặc làm tốt hơn trải nghiệm của người dùng, lập trình viên và agent, (2) review và sửa đến khi hết lỗi, (3) làm song song theo gói, mỗi việc một commit, (4) viết chữ theo chuẩn ASD-STE100. Người review kiểm tra cả bốn.
- Nếu muốn đổi: Chỉ áp dụng cho gói lớn. Lợi: việc nhỏ đi nhanh hơn. Hại: chất lượng không đều.

### DEC-410 - Chuẩn viết ASD-STE100 cho mọi chữ mới và viết lại tài liệu
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bạn muốn tài liệu và cách agent nói chuyện với người dùng theo chuẩn tiếng Anh kỹ thuật đơn giản ASD-STE100.
- Đã quyết: Mọi chữ mới (hồ sơ, PR, tài liệu, tin nhắn của agent) theo ASD-STE100; tin tiếng Việt theo cùng nguyên tắc: câu ngắn, mỗi câu một ý. Một bản sửa viết lại toàn bộ tài liệu đã duyệt, không đổi nghĩa, có Gate 1 riêng. Bạn chọn viết lại tất cả ngay, không theo khuyến nghị chỉ áp dụng cho chữ mới.
- Nếu muốn đổi: Chỉ áp dụng cho chữ mới, không viết lại tài liệu cũ. Lợi: tiết kiệm nhiều công và ít rủi ro đổi nghĩa. Hại: tài liệu có hai kiểu viết.

### DEC-411 - Phạm vi xong SDD và cách áp luật lỗi nhỏ
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Cần làm rõ một số điểm của DEC-407, DEC-408 và DEC-409.
- Đã quyết: Xong SDD không gồm EVOLVE. Luật lỗi nhỏ áp dụng cho mọi lỗi nhỏ trong kho trước mỗi lần nghiệm thu; lỗi cần bạn tự làm thì được nêu trong câu hỏi nghiệm thu. Hiến chương sẽ ghi bốn chuẩn; bộ công cụ cho khách mang bốn chuẩn sau bản phát hành đầu.
- Nếu muốn đổi: Đưa EVOLVE vào phạm vi xong SDD. Lợi: có vòng lặp tự sửa sớm. Hại: CHAT và các module khác bắt đầu muộn hơn.

### DEC-412 - Cách làm bản viết lại theo ASD-STE100
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Cần chi tiết cho bản viết lại theo ASD-STE100.
- Đã quyết: Dùng bản ASD-STE100 chính thức (bạn tự xin từ tổ chức ASD). Có công cụ kiểm tra, lúc đầu chỉ cảnh báo. Chữ trên màn hình sản phẩm làm sau. Gộp chung với việc đổi số phiên bản, mỗi nhóm tài liệu một lần duyệt. Chú thích trong mã mới cũng theo chuẩn này.
- Nếu muốn đổi: Áp chuẩn cho cả chữ trên màn hình sản phẩm ngay. Lợi: khách thấy chữ rõ ràng sớm hơn. Hại: thêm việc trước khi xong SDD.

### DEC-413 - Gia hạn ngoại lệ cho một lỗ hổng trong công cụ phát triển
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-472
- Chuyện gì: Một thư viện chỉ dùng khi phát triển có lỗ hổng đã biết nhưng chưa có bản vá.
- Đã quyết: Gia hạn ngoại lệ 30 ngày, chỉ khi phần chạy thật của sản phẩm không có lỗ hổng cao hoặc nghiêm trọng; công cụ cảnh báo trước bảy ngày. DEC-472 gia hạn tiếp.

### DEC-414 - Đợt câu hỏi 11: lấp các khoảng trống trạng thái
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Lần kiểm tra thứ hai tìm ra 15 khoảng trống trong cách sản phẩm xử lý trạng thái và lỗi.
- Đã quyết: Lỗi nhỏ quyết định "để lại" thì đóng khi lý do được ghi. Các điểm khác gồm: khi hết phiên đăng nhập, màn hình nói rõ và có đường dẫn đăng nhập lại; chỉ chủ được sửa sổ GOD bằng một dòng đính chính; mã điều hướng agent sống tối đa 90 ngày; thành viên tự xoá khoá của mình được.
- Nếu muốn đổi: Cho mã điều hướng agent sống lâu hơn 90 ngày. Lợi: ít phải tạo lại. Hại: lộ mã thì bị dùng lâu hơn.

### DEC-415 - Duyệt Gate 1 bản sửa v0.26.8
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt bản sửa v0.26.8 (các khoảng trống của lần kiểm tra thứ hai, thêm màn hình "Tài khoản của tôi"); rủi ro là ứng dụng khách đọc mã lỗi cũ có thể hỏng.

### DEC-416 - Ba bản sửa nhỏ: nhãn "đã kết thúc", cờ review, kiểm tra quyền trước
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Lần kiểm tra tìm ra nhãn sai cho người đã kết thúc tư cách, và một lỗi để lộ cấu hình khoá.
- Đã quyết: Người đã kết thúc tư cách hiện nhãn "đã kết thúc" và vẫn được nhận lại. Việc review độc lập có được tính hay không là một cờ chung mọi màn hình đọc. Người chưa được nhận gọi đường khoá thì bị từ chối trước, không để lộ cấu hình.
- Nếu muốn đổi: Giữ thứ tự kiểm tra cũ. Lợi: không phải sửa. Hại: người ngoài đoán được cấu hình hệ thống.

### DEC-417 - Tải lại trang vẫn giữ báo cáo review đã gắn
- Loại: Kỹ thuật nội bộ
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Sau khi tải lại trang, biểu mẫu review đọc lại file báo cáo đã gắn từ máy chủ, không cần tải lên lại.

### DEC-418 - Người duyệt chỉ ghi review độc lập bằng file chính mình tải lên
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Tài liệu không nói người duyệt có được dùng file báo cáo người khác tải lên hay không.
- Đã quyết: Người duyệt chỉ ghi một review độc lập bằng file báo cáo do chính mình tải lên.
- Nếu muốn đổi: Cho dùng file của bất kỳ thành viên nào trong dự án. Lợi: tiện cho nhóm. Hại: khó biết người duyệt có thật sự đọc báo cáo không.

### DEC-419 - GOD vẫn được sửa và xoá bản ghi khoá và thiết bị của người dùng
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-811 và DEC-823 (đóng thông tin đăng nhập của người giữ GOD khác và người kế nhiệm)
- Chuyện gì: Review bảo mật thấy hành động GOD có thể sửa hoặc xoá thiết bị, mã ghép thiết bị và khoá nhà cung cấp AI của người dùng.
- Đã quyết: Giữ như đã xây; người duyệt từng hành động GOD là lớp bảo vệ. Không có bản sửa tài liệu.
- Nếu muốn đổi: Cấm GOD sửa các bản ghi khoá, hoặc chỉ cấm chuyển khoá sang người khác. Lợi: giảm rủi ro chiếm khoá của người dùng. Hại: GOD bị giới hạn và cần bản sửa tài liệu.
- Nên xem lại: có

### DEC-420 - GOD vẫn được đặt trực tiếp trạng thái nhận người
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Review bảo mật thấy hành động GOD có thể đặt thẳng ngày nhận và ngày kết thúc tư cách của một người thường.
- Đã quyết: Giữ như đã xây, không có bản sửa tài liệu.
- Nếu muốn đổi: Thêm ba trường này vào danh sách cấm. Lợi: lịch sử nhận người không bị sửa ngầm. Hại: GOD không sửa được dữ liệu sai ở đây.

### DEC-421 - Kết thúc tư cách thì khoá các dự án của người đó
- Loại: Kỹ thuật nội bộ
- Trạng thái: Đã sửa bởi DEC-451
- Chuyện gì: Bạn chọn cho bước kết thúc tư cách khoá các dự án của người đó, để không ai được chỉ định làm người duyệt đúng lúc tư cách kết thúc.

### DEC-422 - Chỉ tài khoản dịch vụ được giữ hành động xếp việc AI
- Loại: Kỹ thuật nội bộ
- Trạng thái: Đã thay bằng DEC-427
- Chuyện gì: Bạn chọn từ chối một người làm chủ hành động GOD xếp việc AI, chỉ tài khoản dịch vụ được; DEC-427 sau đó bỏ lời từ chối này.

### DEC-423 - Tạm dừng miễn duyệt cho PR của agent
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-439
- Chuyện gì: Review bảo mật thấy agent được miễn duyệt có thể tự sửa chính luật kiểm tra mà không người nào duyệt.
- Đã quyết: Dừng việc miễn duyệt của DEC-391; mỗi PR của agent vẫn cần bạn duyệt cho tới khi bản sửa tài liệu sau thiết kế lại. Luật này kết thúc khi PR thứ hai của gói đường merge cho agent được merge (DEC-439).

### DEC-424 - Sau Gate 1, agent tự làm và tự merge
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-425
- Chuyện gì: Bạn muốn sau khi chốt kế hoạch, việc triển khai được tự động hoàn toàn.
- Đã quyết: Agent tự làm, tự review đến khi hết lỗi và tự merge PR của mình, trừ thay đổi luật kiểm tra và cấu hình GitHub. Vẫn cần người: nghiệm thu, đẩy dữ liệu, chi tiền, phát hành, đổi tài liệu đã duyệt. Agent không bao giờ duyệt hay đổi cài đặt. DEC-425 sửa lại danh sách PR cần bạn duyệt.

### DEC-425 - Chỉ PR "nguy hiểm" của agent cần bạn duyệt
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Cần chốt PR nào của agent vẫn cần bạn duyệt.
- Đã quyết: Chỉ PR nguy hiểm cần bạn duyệt: đổi luật kiểm tra, cấu hình GitHub, công cụ kiểm tra bắt buộc, file cấu hình chính, tài liệu đã duyệt, hoặc ghi hành động của bạn (nghiệm thu, GOD, đẩy dữ liệu thật). Mọi PR khác tự merge khi qua kiểm tra. GitHub không ép buộc việc review độc lập; bạn chấp nhận rủi ro này. Luật áp dụng cho mọi dự án cài SDD có tài khoản agent.
- Nếu muốn đổi: Thêm một kiểm tra bắt buộc đọc biên bản review gắn với commit, hoặc một tài khoản review riêng. Lợi: GitHub tự chặn PR chưa review. Hại: tốn thêm công xây và chậm hơn.
- Nên xem lại: có


### DEC-426 - GOD đọc được khóa nhà cung cấp ở dạng mã hóa
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Người giữ quyền GOD có thể đọc dòng lưu khóa API của nhà cung cấp AI. Văn bản đã duyệt nói rằng không câu trả lời nào trả về khóa, kể cả dạng mã hóa.
- Đã quyết: Giữ như đã xây. GOD đọc được khóa ở dạng mã hóa. GOD không bao giờ đọc được khóa gốc, vì khóa giải mã nằm ngoài cơ sở dữ liệu. Văn bản sẽ được sửa cho khớp.
- Nếu muốn đổi: Không cho GOD đọc dòng khóa, hoặc trả dòng không có phần mã hóa. Lợi: ít dữ liệu nhạy cảm lộ ra hơn. Hại: GOD không còn làm được "mọi thứ" như bạn muốn.
- Nên xem lại: có

### DEC-427 - GOD là chế độ nhà phát triển, bỏ mọi giới hạn
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-429, DEC-430, DEC-507; DEC-811 (chỉ chủ trao GOD, không ai gỡ GOD của chủ)
- Chuyện gì: Kiểm tra cho thấy 25 giới hạn trên việc GOD được làm. Bạn nói GOD giống chế độ dev trong game: làm được mọi thứ.
- Đã quyết: Một bản sửa đổi bỏ mọi giới hạn, kể cả hai giới hạn bảo vệ owner (ai cấp hoặc thu quyền GOD, sổ ghi GOD chỉ được thêm). Khóa gốc vẫn không đọc được vì lý do kỹ thuật. DEC-429 sau đó giữ lại một số giới hạn.
- Nếu muốn đổi: Giữ hai giới hạn bảo vệ owner. Lợi: một hành động GOD sai không khóa được bạn ra ngoài. Hại: GOD không còn là quyền tuyệt đối.
- Nên xem lại: có

### DEC-428 - Ba câu trả lời về đường merge của agent
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-440
- Chuyện gì: Bản nháp về việc agent tự merge còn các câu hỏi mở.
- Đã quyết: Runner (máy chạy tự động) merge theo cùng luật với agent. Token của agent giữ quyền sửa workflow (DEC-440 sau đó bỏ quyền này). Khi một PR của tác giả được miễn duyệt có commit của tài khoản khác, PR đó cần một lượt duyệt.
- Nếu muốn đổi: Runner chỉ được đẩy nhánh, không được merge. Lợi: thêm một lớp kiểm soát của người. Hại: Bạn phải merge nhiều hơn.

### DEC-429 - Giữ lại một số giới hạn của GOD
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-814 (ở sản phẩm); DEC-809 (với người giữ GOD); DEC-835 (bỏ việc hủy khôi phục chủ)
- Chuyện gì: Sau khi các agent review hai bản nháp, bạn trả lời các câu hỏi còn mở.
- Đã quyết: Sổ ghi GOD chỉ được thêm, kể cả với GOD. Cơ chế của một hành động GOD (nêu rủi ro, duyệt, hết hạn, dùng một lần) vẫn giữ. GOD không hủy được việc khôi phục owner, và việc khôi phục thu quyền GOD của mọi tài khoản khác. GOD chỉ chạm vào bảng của ứng dụng. Các file quy định hành vi agent là thay đổi nguy hiểm, cần bạn duyệt.
- Nếu muốn đổi: Cho GOD sửa sổ ghi GOD và hủy việc khôi phục owner. Lợi: GOD thật sự không giới hạn. Hại: một hành động sai hoặc bị lạm dụng có thể xóa dấu vết và khóa owner.
- Nên xem lại: có

### DEC-430 - Ký commit, merge nguy hiểm của runner, dòng hành động GOD khác
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Còn ba câu hỏi mở trong hai bản nháp.
- Đã quyết: Mọi tác giả được miễn duyệt phải ký commit, kể cả bạn. Runner chỉ merge PR nguy hiểm khi owner đã cấp trong hộp duyệt và đã duyệt trên GitHub, cả hai cho đúng commit cuối. GOD được sửa hoặc xóa dòng của các hành động GOD khác, nhưng sổ ghi GOD vẫn chỉ được thêm.
- Nếu muốn đổi: Chỉ tài khoản agent phải ký. Lợi: Bạn không phải cài khóa ký. Hại: không chứng minh được commit mang tên bạn là của bạn.

### DEC-431 - Chấp nhận baseline v0.10
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn chấp nhận baseline sản phẩm v0.10 (thêm đường merge của agent) theo mã băm chính xác; đây chưa phải Gate 1.

### DEC-432 - Gate 1 duyệt bản sửa đổi v0.28
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt Gate 1 cho đường merge của agent ở chế độ một người, chấp nhận rủi ro là PR thường của agent được merge mà không người nào đọc.

### DEC-433 - GOD bỏ qua được luật "người chịu trách nhiệm phải được nhận vào"
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Mỗi danh tính dịch vụ (tài khoản máy) cần một người chịu trách nhiệm đã được nhận vào tổ chức. Hai chỗ kiểm luật này theo hai cách khác nhau.
- Đã quyết: Cả hai chỗ dùng một luật chung, và GOD được bỏ qua luật đó. Người đó vẫn phải tồn tại và phải là người thật.
- Nếu muốn đổi: GOD không bỏ qua được. Lợi: mọi tài khoản máy luôn có người thật đã được nhận chịu trách nhiệm. Hại: trái với hướng "GOD làm được mọi thứ".

### DEC-434 - Token của danh tính đã nghỉ thì không điều khiển được
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Token điều khiển của một danh tính dịch vụ đã nghỉ vẫn được coi là hợp lệ.
- Đã quyết: Token đó bị coi là không điều khiển được, nên đề xuất và lượt duyệt dùng nó đều bị từ chối.
- Nếu muốn đổi: Giữ như cũ. Lợi: không có. Hại: tài khoản đã nghỉ vẫn điều khiển được hành động GOD.

### DEC-435 - GOD không xóa được người còn có tên trong sổ GOD
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Khi GOD xóa một người mà sổ ghi GOD còn nhắc tên, hệ thống báo lỗi thô.
- Đã quyết: Việc xóa bị từ chối với một mã lỗi rõ ràng. Sổ ghi GOD giữ nguyên.
- Nếu muốn đổi: Xóa luôn các dòng liên quan. Lợi: GOD xóa được bất kỳ ai. Hại: mất dấu vết của các hành động GOD.

### DEC-436 - GOD không nối dữ liệu của dự án khác
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Một hành động GOD có thể trỏ tới bản ghi thuộc dự án khác.
- Đã quyết: Bản ghi của dự án khác được coi như không tồn tại, và GOD không bỏ qua được điều này. Như vậy không lộ mã của khách hàng khác. Bản ghi của gói khác trong cùng dự án thì GOD vẫn bỏ qua được.
- Nếu muốn đổi: Cho GOD bỏ qua. Lợi: GOD làm được mọi việc. Hại: dữ liệu giữa các khách hàng có thể bị trộn hoặc lộ.
- Nên xem lại: có

### DEC-437 - Người giữ GOD không là thành viên vẫn ghi được ngoại lệ
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-809 (với người giữ GOD; giữ nguyên với AI giữ GOD)
- Chuyện gì: Người giữ GOD không là thành viên dự án không ghi được ngoại lệ (override) cho một bài nộp, vì luật thành viên chặn lại.
- Đã quyết: Hành động GOD tự thêm việc bỏ qua luật thành viên, nên việc ghi ngoại lệ thành công.
- Nếu muốn đổi: Bắt người giữ GOD trở thành thành viên trước. Lợi: rõ ai thuộc dự án. Hại: thêm một bước thủ công.

### DEC-438 - Sửa lỗi ghi chép và xác nhận DEC-437 áp dụng cả cho người
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần); DEC-809 sửa phần chờ duyệt (với người giữ GOD)
- Chuyện gì: Sửa hai lỗi ghi chép của DEC-437, và bạn xác nhận DEC-437 áp dụng cho cả người giữ GOD (hành động của người vẫn phải chờ duyệt).

### DEC-439 - Thông qua hiến pháp v0.12
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn thông qua hiến pháp quy trình v0.12: PR thường của agent tự merge khi review độc lập không còn lỗi nào, PR nguy hiểm chờ bạn duyệt.

### DEC-440 - Agent mất quyền sửa workflow
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Thử nghiệm cho thấy một workflow trên nhánh chưa merge có thể tự tạo kết quả kiểm tra "đạt" giả.
- Đã quyết: Bạn tự bỏ quyền sửa workflow khỏi token của agent. Từ đó bạn tự commit và push mọi thay đổi workflow. Luật này giữ tới khi bản sửa đổi của DEC-479 xong phần thử nghiệm.
- Nếu muốn đổi: Chấp nhận rủi ro và trả quyền cho agent ngay. Lợi: Bạn bớt việc. Hại: agent có thể làm giả kết quả kiểm tra bắt buộc.
- Nên xem lại: có

### DEC-441 - GOD: quyền admin tổ chức bỏ qua luật nhánh chính
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-500
- Chuyện gì: Một PR của bạn sửa thư mục cấu hình GitHub cần một code owner khác duyệt.
- Đã quyết: Bạn thêm vai trò admin tổ chức vào danh sách được bỏ qua luật nhánh chính (chỉ qua PR), và giữ đăng nhập tài khoản admin của mình trên máy. Rủi ro đã nêu: một phiên agent có thể dùng tài khoản admin đó để vượt mọi luật.

### DEC-442 - Giữ quyền bỏ qua và ghi rõ đây là ngoại lệ
- Loại: Ghi nhận
- Trạng thái: Đã thay bằng DEC-500
- Chuyện gì: Bạn giữ quyền bỏ qua của DEC-441 và ghi rõ việc merge một PR không qua code owner là đi lệch hiến pháp.

### DEC-443 - Chấp nhận rủi ro đường SSH của tài khoản admin
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Khóa SSH của tài khoản admin GitHub của bạn trên máy không có mật khẩu, nên mọi phiên trên máy có thể push với quyền admin.
- Đã quyết: Bạn chấp nhận đây là rủi ro còn lại, vì hỏi mật khẩu mỗi lần push thì phiền. Luật cho agent vẫn là: không bao giờ dùng tài khoản của bạn.
- Nếu muốn đổi: Đặt mật khẩu hoặc Touch ID cho khóa. Lợi: agent không thể push với quyền admin. Hại: Bạn phải xác nhận mỗi lần push, ở mọi dự án.
- Nên xem lại: có

### DEC-444 - SSH của agent chỉ còn quyền đọc
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-446
- Chuyện gì: Tài khoản agent vẫn push được qua SSH, nên việc bỏ quyền workflow ở DEC-440 chỉ đóng một đường.
- Đã quyết: Khóa SSH của agent chỉ còn quyền đọc kho mã. Agent chỉ push qua HTTPS với token không có quyền workflow.
- Nếu muốn đổi: Bỏ hẳn SSH. Lợi: đơn giản hơn. Hại: agent tải mã chậm hoặc khó hơn.

### DEC-445 - GOD: một dòng thường trực cho quyền bỏ qua
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-500
- Chuyện gì: Mỗi lần merge bằng quyền bỏ qua có cần một dòng GOD riêng hay không.
- Đã quyết: Một dòng GOD thường trực che mọi lần merge bằng quyền bỏ qua, tới khi bạn gỡ quyền đó.

### DEC-446 - Sửa DEC-444: dùng khóa mới
- Loại: Kỹ thuật nội bộ
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: GitHub từ chối dùng lại khóa cũ, nên agent dùng một khóa mới chỉ đọc.

### DEC-447 - GOD: bổ sung mã commit cho DEC-441
- Loại: Kỹ thuật nội bộ
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: DEC-441 thiếu mã commit chính xác mà luật đòi, nên một dòng GOD mới bổ sung, quyết định không đổi.

### DEC-448 - Sáu việc quan trọng chỉ làm được từ trình duyệt
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Một token CLI hoặc MCP trên máy (thiết bị đã ghép) vẫn tạo được mã ghép mới, chuyển vai trò owner, bổ nhiệm người duyệt, nhận hoặc cho người nghỉ, bật tắt module. Token bị lấy cắp sẽ giữ được quyền.
- Đã quyết: Sáu việc này chỉ làm được trong phiên đăng nhập trình duyệt.
- Nếu muốn đổi: Chỉ khóa việc tạo mã ghép. Lợi: tiện hơn cho người dùng CLI. Hại: token bị lấy cắp vẫn chuyển được quyền.
- Nên xem lại: có

### DEC-449 - Chấp nhận mọi đề xuất Q1 đến Q7 của v0.27.1
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-507; DEC-835 (bỏ việc hủy khôi phục chủ)
- Chuyện gì: Bản sửa đổi v0.27.1 có bảy câu hỏi về các việc chỉ làm từ trình duyệt.
- Đã quyết: Thêm bốn việc chỉ làm từ trình duyệt: hủy khôi phục owner, tạo dự án, chỉ định người review bằng chứng, bật tách biệt đầy đủ. Chuyển vai trò owner luôn cần trình duyệt (DEC-507 sau đó cho GOD bỏ qua).
- Nếu muốn đổi: Không thêm bốn việc kia. Lợi: ít ma sát. Hại: token bị lấy cắp làm được nhiều hơn.

### DEC-450 - Gate 1 duyệt bản sửa đổi v0.27.1
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt Gate 1 cho mười việc chỉ làm từ trình duyệt, ở chế độ một người.

### DEC-451 - Thứ tự khóa khi cho một người nghỉ
- Loại: Kỹ thuật nội bộ
- Trạng thái: Còn hiệu lực
- Chuyện gì: Thứ tự khóa dữ liệu cũ khi cho một người nghỉ có thể gây kẹt; thứ tự mới tránh việc kẹt.

### DEC-452 - Thu hồi thiết bị được cả khi đang bảo trì
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-860 (khôi phục làm hết hiệu lực mọi khóa của bản sao lưu)
- Chuyện gì: Trong lúc bảo trì, không ai thu hồi được thiết bị đã ghép, nhưng thiết bị đó vẫn đọc được dữ liệu.
- Đã quyết: Người dùng và owner thu hồi được thiết bị cả khi đang bảo trì. Nếu khôi phục từ bản sao lưu cũ hơn, việc thu hồi bị mất, và hướng dẫn vận hành phải nói rõ.
- Nếu muốn đổi: Giữ luật mọi việc ghi đều bị chặn khi bảo trì. Lợi: luật đơn giản. Hại: thiết bị bị mất không chặn được kịp thời.

### DEC-453 - Đổi tên nhánh tích hợp thành main
- Loại: Kỹ thuật nội bộ
- Trạng thái: Còn hiệu lực
- Chuyện gì: Nhánh tích hợp đổi tên thành main; trong thời gian chuyển, mọi luật về main áp dụng cho cả hai tên. DEC-567: bạn làm các bước của mình ngay, song song với việc xây.

### DEC-454 - Gate 1 duyệt bản sửa đổi v0.27.2
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt Gate 1 cho việc thu hồi thiết bị khi bảo trì và việc đổi tên nhánh.

### DEC-455 - Thông qua hiến pháp v0.13
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn thông qua hiến pháp v0.13, chỉ thêm việc đổi tên nhánh thành main.

### DEC-456 - Ba luật của hộp duyệt
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-459
- Chuyện gì: Hộp duyệt (nơi owner cấp hoặc từ chối yêu cầu) còn ba chỗ chưa rõ.
- Đã quyết: Yêu cầu nghiệm thu tự đóng khi Gate 2 được ghi. Một yêu cầu merge nguy hiểm mới làm yêu cầu cũ hết hạn. Thay đổi hiến pháp thì chỉ owner (S) cấp.
- Nếu muốn đổi: Người duyệt dự án cũng cấp được thay đổi hiến pháp. Lợi: owner bớt việc. Hại: luật gốc của công ty đổi mà owner không duyệt.

### DEC-457 - GOD không sửa được ngày nhận người
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-507
- Chuyện gì: GOD có thể xóa thông tin "đã được nhận" của một người mà không qua bước cho nghỉ, nên thiết bị của người đó vẫn dùng được.
- Đã quyết: GOD không sửa được thông tin nhận người. Việc nhận và cho nghỉ chỉ đi qua đúng hai bước chính thức. DEC-507 sau đó nới một phần giới hạn này.
- Nếu muốn đổi: Cho GOD sửa, kèm thu hồi thiết bị tự động. Lợi: GOD làm được mọi thứ. Hại: dễ để lại thiết bị còn quyền.

### DEC-458 - Gate 1 duyệt bản sửa đổi v0.27.3
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt Gate 1 cho việc GOD không sửa ngày nhận người và các luật hộp duyệt.

### DEC-459 - Hộp duyệt: không tự duyệt yêu cầu của mình
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Hộp duyệt còn bốn câu hỏi.
- Đã quyết: Yêu cầu mới chỉ làm hết hạn yêu cầu cũ của cùng tài khoản. Không ai cấp được yêu cầu của chính mình. Giao diện có đường dẫn tới hộp duyệt. Không đăng ký được agent chạy không người giám sát.
- Nếu muốn đổi: Cho phép agent chạy không giám sát. Lợi: tự động hơn. Hại: không có người chịu trách nhiệm theo dõi.

### DEC-460 - Gate 1 duyệt bản sửa đổi v0.27.4
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt Gate 1 cho các luật hộp duyệt; GOD bỏ qua được luật "không tự duyệt" và "không agent không giám sát".

### DEC-461 - Hộp duyệt: người ngoài cuộc chỉ thấy "không tìm thấy"
- Loại: Kỹ thuật nội bộ
- Trạng thái: Còn hiệu lực
- Chuyện gì: Người không liên quan tới yêu cầu thì nhận câu trả lời "không tìm thấy", không có lý do, để không lộ yêu cầu.

### DEC-462 - Gate 1 duyệt bản sửa đổi v0.27.5
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt Gate 1 cho luật người ngoài cuộc của hộp duyệt và việc giữ các bước ghép thiết bị ngoài hành động GOD.

### DEC-463 - Thu hồi quyền thừa của tài khoản dịch vụ cơ sở dữ liệu
- Loại: Kỹ thuật nội bộ
- Trạng thái: Còn hiệu lực
- Chuyện gì: Tài khoản dịch vụ của cơ sở dữ liệu có bốn quyền thừa trên mọi bảng; một bản sửa lỗi thu hồi chúng.

### DEC-464 - Cho phép trước việc đẩy thay đổi lên staging
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (DEC-724: tới lần nghiệm thu cuối của bản đầu, gồm CHAT)
- Chuyện gì: Mỗi lần đẩy thay đổi cơ sở dữ liệu lên staging cần lời của bạn, nên công việc chậm.
- Đã quyết: Tới Gate 2, mọi lần đẩy lên staging được cho phép trước, nếu thay đổi đã merge, công cụ đã review, và có báo cáo sau mỗi lần. Production vẫn cần lời của bạn mỗi lần.
- Nếu muốn đổi: Hỏi mỗi lần như trước. Lợi: Bạn kiểm soát từng bước. Hại: chậm.
- Sau đó: DEC-575 giữ lời cho phép này tới Gate 2 cuối cùng của SDD, với cùng bốn điều kiện.

### DEC-465 - Agent tự merge PR không nguy hiểm
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-473
- Chuyện gì: Bạn muốn bớt việc merge.
- Đã quyết: Agent merge mọi PR không cần bạn duyệt khi CI xanh. PR nguy hiểm chờ bạn duyệt. Agent không bao giờ tự duyệt hay đổi cài đặt GitHub. DEC-473 giới hạn lại: chỉ PR của chính agent.
- Nếu muốn đổi: Bạn merge mọi PR. Lợi: kiểm soát hoàn toàn. Hại: Bạn thành nút thắt.
- Nên xem lại: có

### DEC-466 - Hỏi Gate 2 cho từng gói khi gói đó xong
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Có nên chờ mọi gói xong mới hỏi Gate 2 không.
- Đã quyết: Gói nào đã xong kiểm tra và chạy thử staging thì hỏi Gate 2 ngay.
- Nếu muốn đổi: Hỏi một lần cho tất cả. Lợi: Bạn xem một lần. Hại: gói xong sớm phải chờ.

### DEC-467 - Chưa đọc thử production trước Gate 2
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Có cần đọc thử production ngay không.
- Đã quyết: Việc đọc thử production chờ tới ngay trước lần đẩy lên production sau Gate 2. Bây giờ không truy cập production.
- Nếu muốn đổi: Đọc thử ngay. Lợi: phát hiện vấn đề sớm. Hại: thêm một lần chạm production.

### DEC-468 - Ba mã từ chối mới
- Loại: Kỹ thuật nội bộ
- Trạng thái: Còn hiệu lực
- Chuyện gì: Thêm mã từ chối cho agent không còn hiệu lực, việc AI cục bộ của agent không có GOD, và việc thu hồi thiết bị của người khác.

### DEC-469 - Hoãn việc GOD bỏ qua luật hộp duyệt
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-507
- Chuyện gì: GOD chưa bỏ qua được luật của hộp duyệt; việc này hoãn tới sau Gate 2, rồi DEC-507 chuyển nó sớm hơn.

### DEC-470 - Thu hồi quyền chạy một hàm nội bộ
- Loại: Kỹ thuật nội bộ
- Trạng thái: Còn hiệu lực
- Chuyện gì: Tài khoản dịch vụ có quyền chạy một hàm chuyển quyền admin mà không văn bản nào cho phép; quyền này bị thu hồi.

### DEC-471 - Tách bước test khỏi bước build khi phát hành kit
- Loại: Kỹ thuật nội bộ
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bước build và ký bản phát hành kit không còn chạy mã test, để mã test không chạm được vào khóa ký.

### DEC-472 - Gia hạn ngoại lệ lỗ hổng phụ thuộc
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Một lỗ hổng đã biết trong thư viện phụ thuộc có ngoại lệ sắp hết hạn.
- Đã quyết: Gia hạn ngoại lệ tới 2027-02-16 với cùng điều kiện cũ. PR này là thay đổi nguy hiểm, cần bạn duyệt.
- Nếu muốn đổi: Không gia hạn, buộc sửa lỗ hổng. Lợi: bớt rủi ro bảo mật. Hại: có thể chặn bản phát hành.
- Nên xem lại: có

### DEC-473 - Agent chỉ merge PR của chính mình
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: DEC-465 đọc theo chữ thì agent cũng merge PR của người khác, ví dụ PR cập nhật thư viện tự động.
- Đã quyết: Hiến pháp giữ nguyên: agent chỉ merge PR của chính nó.
- Nếu muốn đổi: Sửa hiến pháp cho agent merge PR của tác giả khác. Lợi: ít việc hơn. Hại: mã của bên thứ ba vào nhánh chính mà không người nào đọc.

### DEC-474 - Gate 1 duyệt bản sửa đổi v0.27.6
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt Gate 1 cho ba mã từ chối mới và một thông báo.

### DEC-475 - Tách bước test khi phát hành SDD
- Loại: Kỹ thuật nội bộ
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bản phát hành SDD cũng tách test khỏi build và ký, giống DEC-471.

### DEC-476 - Gộp thay đổi nguy hiểm để bớt lượt duyệt
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bạn phải duyệt quá nhiều PR nguy hiểm.
- Đã quyết: Gộp nhiều thay đổi nguy hiểm vào một PR, để một lượt duyệt che nhiều thay đổi. Luật duyệt không đổi.
- Nếu muốn đổi: Cho agent quyền bỏ qua, hoặc thu hẹp danh sách nguy hiểm. Lợi: ít duyệt hơn. Hại: ít kiểm soát hơn.

### DEC-477 - File danh mục quyền thành vùng nguy hiểm
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (DEC-720: sau khi sửa công cụ và văn bản, chỉ dòng cấp thêm quyền chờ Stephen)
- Chuyện gì: Kiểm tra phát hành đọc file danh mục quyền, nhưng file nằm trong thư mục test nên ai cũng sửa được như thay đổi thường.
- Đã quyết: File chuyển ra ngoài thư mục test và thành vùng nguy hiểm: mọi thay đổi cần bạn duyệt.
- Nếu muốn đổi: Giữ file ở thư mục test. Lợi: ít PR nguy hiểm. Hại: agent có thể đổi điều mà kiểm tra bắt buộc chấm.

### DEC-478 - Hai thay đổi phát hành vào nhánh bằng một commit của bạn
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Hai thay đổi workflow phát hành vào nhánh bằng một commit mới của bạn, để bạn là tác giả duy nhất.

### DEC-479 - Chuyển kiểm tra review lên cấp tổ chức
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Agent không có quyền workflow (DEC-440), nên bạn phải tự commit mọi thay đổi workflow.
- Đã quyết: Kiểm tra review chạy từ kho cấu hình của tổ chức, không từ nhánh của PR, nên không làm giả được. Sau Gate 1 và thử nghiệm, agent được trả lại quyền workflow và bạn chỉ còn duyệt.
- Nếu muốn đổi: Giữ DEC-440 như cũ. Lợi: an toàn đã biết. Hại: Bạn tiếp tục làm thủ công.

### DEC-480 - Gate 1 duyệt bản sửa đổi v0.28.1
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt Gate 1 cho việc chuyển hai kiểm tra bắt buộc lên cấp tổ chức, chấp nhận rủi ro R1 tới R7.

### DEC-481 - Luật của kho cấu hình tổ chức
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-485
- Chuyện gì: Kho cấu hình GitHub của tổ chức cần bộ luật bảo vệ.
- Đã quyết: Không cần lượt duyệt thường, nhưng cần code owner duyệt; lượt duyệt cũ mất khi có push mới; cấm xóa nhánh và cấm ghi đè lịch sử.
- Nếu muốn đổi: Đòi thêm một người duyệt. Lợi: an toàn hơn. Hại: chậm, vì công ty chỉ có một lập trình viên.

### DEC-482 - Bạn merge PR của mình trong kho cấu hình bằng quyền bỏ qua
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-486
- Chuyện gì: Bạn chọn dùng quyền bỏ qua thay vì nhờ code owner dự phòng duyệt, và mở một bản sửa đổi cho việc này.

### DEC-483 - Bạn duyệt PR chứa commit workflow của mình
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: PR do agent mở chứa commit workflow của bạn, nên bạn duyệt nó như đã làm với PR trước.

### DEC-484 - Ba nhóm được bỏ qua luật kho cấu hình, không hạn
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-485, DEC-489
- Chuyện gì: Cần chọn ai được bỏ qua luật của kho cấu hình tổ chức.
- Đã quyết: Ba nhóm: tài khoản của bạn, vai trò admin tổ chức, vai trò admin kho. Không có ngày hết hạn. Hai vai trò cho quyền này cả cho các owner và admin khác, không chỉ bạn.
- Nếu muốn đổi: Chỉ tài khoản của bạn. Lợi: không ai khác vượt được luật. Hại: nếu tài khoản đó gặp sự cố thì không ai thay.
- Nên xem lại: có

### DEC-485 - Người được bỏ qua merge mọi PR không cần duyệt thêm
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu hỏi là ai được merge PR nào bằng quyền bỏ qua.
- Đã quyết: Bất kỳ ai được bỏ qua đều merge được mọi PR trong kho cấu hình, không cần người thứ hai. Review của agent chỉ được yêu cầu, không bắt buộc. Việc kiểm tra diễn ra sau, trong buổi rà soát hằng tháng.
- Nếu muốn đổi: Giới hạn cho bạn, hoặc bắt buộc review của agent trước. Lợi: các kiểm tra bắt buộc của mọi PR không bị đổi lặng lẽ. Hại: chậm hơn.
- Nên xem lại: có

### DEC-486 - Gate 1 duyệt bản sửa đổi v0.28.2
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt Gate 1 cho quyền bỏ qua của kho cấu hình tổ chức, chấp nhận rủi ro không có người thứ hai review.

### DEC-487 - Thông qua hiến pháp v0.14
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn thông qua hiến pháp v0.14, thêm đoạn về quyền bỏ qua trong kho cấu hình tổ chức.

### DEC-488 - Tên ba nhóm được bỏ qua
- Loại: Kỹ thuật nội bộ
- Trạng thái: Đã sửa bởi DEC-489
- Chuyện gì: Ghi chính xác ba nhóm được bỏ qua và cách đọc lại để kiểm tra trước khi bật luật.

### DEC-489 - Quyền bỏ qua ở chế độ "luôn luôn"
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Tài khoản của bạn đã đổi chế độ bỏ qua từ "chỉ qua PR" sang "luôn luôn" mà không có dòng quyết định trước.
- Đã quyết: Giữ "luôn luôn" và sửa hiến pháp cho khớp. Người được bỏ qua giờ có thể push thẳng, ghi đè lịch sử hoặc xóa nhánh chính của kho cấu hình.
- Nếu muốn đổi: Trả về "chỉ qua PR". Lợi: mọi thay đổi đều để lại PR. Hại: sửa gấp chậm hơn.
- Nên xem lại: có

### DEC-490 - Kho cấu hình chỉ dùng merge commit
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Ba PR trong kho cấu hình đã merge kiểu gộp (squash), trái với hiến pháp.
- Đã quyết: Tắt kiểu gộp và kiểu rebase; chỉ dùng merge commit. Ba PR cũ để nguyên trong lịch sử.
- Nếu muốn đổi: Cho phép gộp. Lợi: lịch sử gọn. Hại: mất dấu từng commit.

### DEC-491 - Rà soát hằng tháng liệt kê mọi lần bỏ qua
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (DEC-722: sau bản sửa, agent đọc thay Stephen)
- Chuyện gì: Với chế độ "luôn luôn", có thể có hành động ngoài PR.
- Đã quyết: Buổi rà soát hằng tháng liệt kê mọi lần bỏ qua, kể cả push và xóa. Mỗi lần bỏ qua ngoài PR mở một việc cần xử lý. Ghi nhận này không chặn được hành động.
- Nếu muốn đổi: Chỉ ghi các lần merge. Lợi: ít việc. Hại: hành động ngoài PR không ai thấy.

### DEC-492 - Tiêu đề commit bắt đầu bằng mã task
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Hai commit trong kho cấu hình đặt mã task ở cuối.
- Đã quyết: Tiêu đề commit trong kho cấu hình bắt đầu bằng mã task, như hiến pháp nói. Commit cũ để nguyên.
- Nếu muốn đổi: Cho phép kiểu đặt tên phổ biến khác. Lợi: quen thuộc hơn. Hại: khó lần theo task.

### DEC-493 - Gate 1 duyệt bản sửa đổi v0.28.3
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt Gate 1 cho chế độ "luôn luôn", chỉ merge commit và rà soát hằng tháng, và tự đọc báo cáo luật vào ngày 15 mỗi tháng.

### DEC-494 - Thông qua hiến pháp v0.15
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn thông qua hiến pháp v0.15, chỉ đổi phần về kho cấu hình tổ chức.

### DEC-495 - Ghi nhận một thay đổi cài đặt sau khi đã làm
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Tài khoản của bạn đổi một bộ luật cấp tổ chức sang chỉ merge commit mà không có dòng quyết định trước; dòng này ghi lại sau.

### DEC-496 - Chấp nhận bốn lần bỏ qua cũ
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn chấp nhận bốn lần push vượt luật của một nhân viên vào ngày 2026-11-17, vì đó là việc cài workflow có chủ đích.

### DEC-497 - Tài khoản được cấp GOD có quyền ngang bạn
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-499, DEC-503; DEC-810 (giới hạn của người được trao GOD)
- Chuyện gì: Bạn muốn agent và mọi tài khoản được cấp GOD làm được mọi việc như mình.
- Đã quyết: Tài khoản được cấp GOD hành động với quyền ngang bạn: quyết định gate, sửa workflow, đổi cài đặt, duyệt PR nguy hiểm. Chỉ hỏi bạn khi tiêu tiền hoặc gặp mâu thuẫn logic. Luật này có hiệu lực sau DEC-511.
- Nếu muốn đổi: Chỉ agent được GOD, hoặc giữ một số việc cho bạn. Lợi: giữ một người kiểm soát cuối. Hại: Bạn lại thành nút thắt.
- Nên xem lại: có

### DEC-498 - Câu trả lời cho các bước của task đọc lại cài đặt
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-501 và DEC-752 (AI không có đường tắt)
- Chuyện gì: Task kiểm tra cài đặt GitHub có sáu câu hỏi.
- Đã quyết: Xóa bí mật khỏi ba môi trường nếu có. Bạn thêm tài khoản agent vào danh sách được vượt luật "chỉ owner sửa workflow".
- Nếu muốn đổi: Không cho agent vượt luật đó. Lợi: agent không sửa được workflow cấp tổ chức. Hại: Bạn phải làm thủ công.
- Nên xem lại: có

### DEC-499 - Hai mươi câu trả lời về quyền GOD ngang bạn
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-503, DEC-643, DEC-751 (thứ canh gác vẫn chờ bạn) và DEC-753 (AI không là chủ tổ chức)
- Chuyện gì: Bản sửa đổi v0.29 hỏi 20 câu để định nghĩa quyền GOD ngang bạn.
- Đã quyết: Quyền áp dụng cho cả cài đặt của CyberSkill và sản phẩm. Tài khoản được cấp là owner tổ chức, dùng token có hạn và không có quyền thanh toán. Giới hạn chi tiêu 200 USD mỗi tháng, trên mức đó phải hỏi bạn. Chỉ bạn cấp và thu GOD. Đẩy lên production và phát hành phải hỏi bạn. Luôn có ít nhất một owner là người thật không giữ GOD. Mỗi lần cấp hết hạn ở buổi rà soát hằng tháng nếu không gia hạn.
- Nếu muốn đổi: Giới hạn chi tiêu thấp hơn, hoặc không cho quyền owner tổ chức. Lợi: thiệt hại tối đa nhỏ hơn. Hại: agent phải hỏi nhiều hơn.
- Nên xem lại: có

### DEC-500 - Tắt quyền Actions tự duyệt PR và gỡ quyền bỏ qua nhánh chính
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Trước khi cấp GOD cho tài khoản khác, cần đóng hai đường vượt luật.
- Đã quyết: Tắt việc GitHub Actions tự tạo và duyệt PR. Gỡ quyền bỏ qua của admin tổ chức trên nhánh chính (DEC-441, DEC-445 hết hiệu lực). Sau đó PR của bạn sửa cấu hình cần một code owner khác duyệt.
- Nếu muốn đổi: Giữ quyền bỏ qua. Lợi: Bạn merge nhanh. Hại: mọi owner và tài khoản GOD sau này cũng vượt được luật.
- Nên xem lại: có

### DEC-501 - Kết quả đọc cài đặt GitHub
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Kết quả đọc cho thấy phần lớn cài đặt đã đúng, không môi trường nào có bí mật, và mở một việc mới là rà soát các ứng dụng bên thứ ba có quyền ghi rộng.

### DEC-502 - Dựng lại lịch sử nhánh một lần để xóa dữ liệu chưa che
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Hai commit chứa kết quả đọc chưa che hết thông tin, nên bạn cho dựng lại nhánh một lần; luật cấm ghi đè lịch sử vẫn giữ.

### DEC-503 - Mười một câu trả lời tiếp theo về quyền GOD
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-652 (Q25) và DEC-752 (Q27: đường tắt chỉ theo tên người)
- Chuyện gì: Bản sửa đổi v0.29 còn 11 câu hỏi sau DEC-499.
- Đã quyết: Ở mọi cài đặt sản phẩm, người giữ GOD làm được việc của owner và được ghi tên. Chỉ khoản phí mới tính vào 200 USD. Mỗi token hết hạn không muộn hơn buổi rà soát tháng sau. Một lần đọc định kỳ trạng thái tổ chức mở việc cho mỗi thay đổi. Code owner vẫn phải duyệt. Lượt duyệt GitHub của người giữ GOD không thay review độc lập.
- Nếu muốn đổi: Token sống lâu hơn. Lợi: ít phải tạo lại. Hại: token bị lộ dùng được lâu hơn.
- Nên xem lại: có

### DEC-504 - Thêm hai lần dựng lại nhánh, có ký
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Nhánh được dựng lại hai lần nữa để mọi commit có chữ ký và để công cụ quét bí mật không báo nhầm.

### DEC-505 - Ủy quyền thường trực cho agent
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bạn nói agent của mình có quyền GOD được ủy quyền làm mọi thứ, không cần hỏi.
- Đã quyết: Agent do bạn điều khiển hành động không cần xin phép, trừ ba trường hợp: tiêu tiền, mâu thuẫn logic, phá hủy không đảo ngược được. Agent không tự ghi quyết định gate hay câu trả lời nhân danh bạn. Đây chưa phải việc cấp GOD chính thức.
- Nếu muốn đổi: Agent hỏi trước mỗi việc quan trọng. Lợi: Bạn kiểm soát nhiều hơn. Hại: chậm.
- Nên xem lại: có

### DEC-506 - Dựng lại nhánh lần thứ ba theo ủy quyền
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Agent điều phối tự dựng lại nhánh chưa push lần thứ ba theo ủy quyền của DEC-505, để sửa một thông điệp commit bị công cụ quét bí mật báo nhầm.

### DEC-507 - Bỏ các giới hạn GOD được thêm sau DEC-427
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Các bản sửa đổi v0.27.1 tới v0.27.6 đã thêm giới hạn mới cho GOD sau khi bạn nói bỏ mọi giới hạn.
- Đã quyết: Các giới hạn đó cũng bị bỏ. Ví dụ: GOD được chuyển vai trò owner, được sửa dữ liệu hộp duyệt. Hủy việc khôi phục owner vẫn nằm ngoài GOD.
- Nếu muốn đổi: Giữ các giới hạn mới. Lợi: bảo vệ dữ liệu nhận người và hộp duyệt. Hại: trái với hướng GOD không giới hạn.
- Nên xem lại: có

### DEC-508 - Trả lời trước cho baseline, Gate 1 và hiến pháp v0.16
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn trả lời trước rằng sẽ chấp nhận baseline v0.11, duyệt Gate 1 và thông qua hiến pháp v0.16, nhưng các dòng chính thức phải chờ mã băm cuối.

### DEC-509 - Chấp nhận baseline v0.11
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn chấp nhận baseline sản phẩm v0.11 (quyền GOD ngang bạn và GOD là chế độ nhà phát triển) theo mã băm chính xác.

### DEC-510 - Gate 1 duyệt bản sửa đổi v0.29
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn duyệt Gate 1 cho quyền GOD ngang bạn và chế độ nhà phát triển, chấp nhận rủi ro là một hành động GOD có thể khóa owner ra ngoài và việc khôi phục owner là đường quay lại.

### DEC-511 - Thông qua hiến pháp v0.16
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn thông qua hiến pháp v0.16: tài khoản được cấp GOD làm việc của bạn, và GOD bỏ qua được mọi luật trừ vài ngoại lệ.

### DEC-512 - Câu trả lời cho 24 câu hỏi của bản sửa đổi v0.30
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-688 (phần kiểm tra lại sau)
- Chuyện gì: Khi xây sản phẩm, các nhóm tìm ra 24 chỗ mà văn bản chưa rõ hoặc mâu thuẫn: chi tiêu AI của runner, quyền GOD và owner, thiết bị đã ghép, giấy phép module, review và GitHub.
- Đã quyết: Bạn chọn phương án đề xuất cho mọi câu. Bạn nói một số câu quá kỹ thuật và bạn sẽ kiểm tra, chỉnh lại sau. Các câu trả lời vẫn có hiệu lực và việc xây tiếp tục. Phần "Bản sửa đổi v0.30 (Q1 đến Q24)" ở cuối tài liệu này giải thích từng câu.
- Nếu muốn đổi: Chọn lại từng câu bằng một DEC mới. Lợi: sửa đúng chỗ bạn thấy chưa hợp. Hại: câu nào đã xây thì phải sửa code.
- Nên xem lại: có

### DEC-513 - Gói giấy phép module được gộp nhưng chưa triển khai
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Gói giấy phép module (PR #701) đã xong code, nhưng hệ thống cấp giấy phép của công ty chưa sẵn sàng.
- Đã quyết: Gộp gói này sau khi đánh số lại hồ sơ. Không triển khai lên môi trường thử hoặc môi trường thật cho đến khi hệ thống cấp giấy phép sẵn sàng.
- Nếu muốn đổi: Triển khai ngay. Lợi: khách hàng có tính năng sớm hơn. Hại: chưa có nơi cấp giấy phép, nên module có thể bị khóa sai.
- Nên xem lại: có
- Sau đó: DEC-571 thu hẹp quy tắc này: staging được nhận phần giấy phép, với khóa thử của bộ test; môi trường thật vẫn chờ.

### DEC-514 - Cập nhật dấu kiểm của bộ chặn xuất khóa
- Loại: Kỹ thuật nội bộ
- Trạng thái: Đã thay bằng DEC-717 (bài kiểm thử bảo mật chờ Stephen duyệt)
- Chuyện gì: Một bài kiểm tra giữ dấu của đoạn code chặn việc xuất khóa AI. Khi đoạn code đó đổi, dấu phải đổi theo.
- Đã quyết: Agent cập nhật dấu sau khi một review độc lập không còn lỗi nào trên đúng commit đó.
- Nếu muốn đổi: Bạn tự cập nhật dấu. Lợi: thêm một lần người kiểm tra. Hại: chậm hơn.
- Nên xem lại: không

### DEC-515 - Câu hỏi cho bạn nêu lợi và hại, bằng lời kinh doanh
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Trước đây mỗi phương án chỉ nêu một điểm đánh đổi, và câu hỏi dùng nhiều từ kỹ thuật.
- Đã quyết: Mỗi phương án nêu cái lợi và cái hại. Câu hỏi dùng lời kinh doanh và logic thông thường. Chi tiết kỹ thuật nằm trong hồ sơ. Mỗi DEC mới có một mục trong tài liệu này.
- Nếu muốn đổi: Quay lại một dòng đánh đổi. Lợi: câu hỏi ngắn hơn. Hại: Bạn có ít thông tin hơn để quyết.
- Nên xem lại: không

### DEC-516 - Lần duyệt Gate 1 đầu của bản sửa đổi v0.30 đã rút lại
- Loại: Ghi nhận
- Trạng thái: Đã thay bằng DEC-517
- Chuyện gì: Bạn đã duyệt Gate 1 lúc 11:51. Trước khi gộp, kiểm tra tự động bắt đổi số các DEC mới, nên văn bản đã duyệt trỏ sai số.
- Đã quyết: Bạn chọn sửa số rồi duyệt lại. Văn bản mới chỉ khác bảy chỗ ghi số. Lần duyệt 11:51 không còn hiệu lực; Gate 1 mới là DEC-517.
- Nếu muốn đổi: Giữ số cũ và ghi bảng đổi số. Lợi: không phải duyệt lại. Hại: văn bản trỏ sai số mãi về sau.
- Nên xem lại: không

### DEC-517 - Gate 1 duyệt bản sửa đổi v0.30 (lần mới)
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Sau khi sửa bảy chỗ ghi số, văn bản của bản sửa đổi v0.30 cần bạn duyệt lại. Nội dung quy tắc không đổi.
- Đã quyết: Bạn duyệt Gate 1 trên văn bản mới, nên văn bản có hiệu lực. Các nhóm xây theo các câu trả lời Q1 đến Q24. Các mục mở ở nhánh của từng nhóm sẽ đóng khi nhóm đó gộp.
- Nếu muốn đổi: Sửa một câu trả lời bằng một DEC mới và một bản sửa đổi sau. Lợi: sửa đúng chỗ bạn thấy chưa hợp. Hại: phần đã xây phải sửa lại.
- Nên xem lại: không

### DEC-518 - Bạn xác nhận 13 đề xuất của baseline v0.11
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Khi chấp nhận baseline v0.11 (DEC-509), 13 đề xuất trong bản nháp được coi là chấp nhận cùng. Bạn chưa nói điều đó bằng lời của bạn.
- Đã quyết: Bạn nói "đồng ý đề xuất 1 đến 13". Văn bản baseline không đổi. Đây không phải một lần duyệt mới.
- Nếu muốn đổi: Bỏ một đề xuất bằng một DEC mới. Lợi: bỏ đúng điều bạn thấy chưa hợp. Hại: kế hoạch dựa trên đề xuất đó phải sửa.
- Nên xem lại: không

### DEC-519 - Người từng giữ quyền GOD vẫn giữ các dòng cũ hợp lệ
- Loại: Kỹ thuật nội bộ
- Trạng thái: Còn hiệu lực
- Chuyện gì: Khi một người mất quyền GOD, kiểm tra tự động báo lỗi cả các dòng họ đã ghi lúc còn quyền.
- Đã quyết: Sửa code ngay trong PR #702. Các dòng ghi trước ngày hết quyền vẫn hợp lệ. Các dòng ghi sau ngày đó bị báo lỗi. Bản sửa đổi v0.30 đã đưa quy tắc này vào văn bản đã duyệt (DEC-517).
- Nếu muốn đổi: Hoãn sang task sau. Lợi: PR #702 nhỏ hơn. Hại: kiểm tra tự động báo lỗi sai cho đến khi task sau xong.
- Nên xem lại: không

### DEC-520 - Ít PR hơn và chạy nhiều nhóm song song; vẫn sửa hết lỗi
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Có ba cách để làm nhanh hơn. Cách 1 để các lỗi nhỏ lại cho PR sau. Cách 2 gộp nhiều task vào một PR. Cách 3 chạy các nhóm độc lập cùng lúc.
- Đã quyết: Làm cách 2 và 3. Không làm cách 1: mỗi PR vẫn phải hết lỗi, kể cả lỗi nhỏ. Ba task T-MERGE01-19 đến -21 đi chung một PR, nên bạn duyệt ít lần hơn.
- Nếu muốn đổi: Làm cả cách 1. Lợi: gộp nhanh hơn. Hại: lỗi nhỏ tồn lại và dồn về sau.
- Nên xem lại: không

### DEC-521 - Bộ phận khóa nhật ký GOD được gọi thêm 3 công cụ đã kiểm tra
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực
- Chuyện gì: Lane GOD-03 thêm vào bộ phận khóa nhật ký hành động GOD một kiểm tra mới, để chặn việc sửa trái phép dòng hành động của người khác. Một bài kiểm tra an toàn chỉ cho bộ phận này gọi các công cụ trong một danh sách đã duyệt. Kiểm tra mới gọi thêm 3 công cụ, nên bài kiểm tra báo lỗi.
- Đã quyết: Thêm 3 công cụ vào danh sách đã duyệt. Mọi bộ phận khóa dùng chung một luật về những gì không bao giờ được bỏ qua. Một bản sửa nhỏ bỏ cách đọc dữ liệu mà bài kiểm tra cấm, và không đổi điều gì bị chặn hay được cho phép.
- Nếu muốn đổi: Viết lại để không gọi 3 công cụ. Lợi: bài kiểm tra không đổi. Hại: riêng nhật ký GOD không đọc danh sách "không bao giờ bỏ qua", nên một thay đổi sau này của danh sách đó có thể để lọt.
- Nên xem lại: không

### DEC-522 - Agent viết code của runner phải chạy tách riêng
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (văn bản đã duyệt nêu nó sau Gate 1 của bản sửa đổi v0.31)
- Chuyện gì: Runner là chương trình tự nhận việc và tự làm khi không có người. Bên trong nó, một agent AI viết code. Nếu agent chạy cùng tài khoản máy với runner, một agent bị nội dung xấu dắt mũi có thể lấy chìa khóa GitHub của runner. Khi đó nó có thể tự gộp thay đổi mà không qua kiểm tra, hoặc gửi yêu cầu dưới tên runner.
- Đã quyết: Bắt buộc tách. Agent chạy dưới một tài khoản máy riêng hoặc trong một container chỉ thấy thư mục làm việc của nó. Runner kiểm tra việc này khi khởi động và từ chối chạy nếu không tách được. Agent vẫn giữ khóa AI, vì nó tự gọi AI.
- Nếu muốn đổi: B chỉ khuyên trong hướng dẫn. Lợi: cài đặt dễ hơn, không thêm code. Hại: rủi ro chỉ được ghi lại, không được chặn. C dùng chìa khóa ngắn hạn. Lợi: chìa khóa bị lộ chỉ dùng được ít thời gian. Hại: trong thời gian đó agent vẫn làm được mọi việc, và phải quản lý thêm một ứng dụng GitHub.
- Nên xem lại: có (bảo mật)

### DEC-523 - Một phiên AI thứ hai kiểm tra thay đổi của runner trước khi tự gộp
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (văn bản đã duyệt nêu nó sau Gate 1 của bản sửa đổi v0.31)
- Chuyện gì: Runner được tự gộp một thay đổi không nguy hiểm chỉ khi một bài kiểm tra độc lập không thấy lỗi nào. Văn bản chưa nói ai kiểm tra và runner đọc kết quả thế nào, nên runner hiện không bao giờ tự gộp.
- Đã quyết: Runner mở một phiên AI mới, chưa thấy quá trình làm việc. Phiên này đọc thay đổi so với task. Kết quả được ghi lên PR theo đúng mẫu một dòng đã có cho tài khoản GOD (số lỗi cao, trung bình, thấp và mã commit đầy đủ). Runner chỉ bật tự gộp khi bình luận mới nhất theo mẫu đó, của chính tài khoản agent, báo 0 lỗi trên đúng commit cuối. Chi phí của phiên này tính vào hạn mức của runner.
- Nếu muốn đổi: B không bao giờ tự gộp. Lợi: một người xem mọi thay đổi. Hại: mất phần lớn lợi ích của runner, việc dồn lại chờ bạn. C dùng dịch vụ kiểm tra bên ngoài. Lợi: người kiểm tra là một hệ thống khác. Hại: thêm nhà cung cấp và chi phí, code rời khỏi hệ thống của bạn.
- Nên xem lại: có (code vào nhánh chính khi không có người)

### DEC-524 - Khi hết hạn mức, runner xin thêm đúng một hạn mức ngày
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (văn bản đã duyệt nêu nó sau Gate 1 của bản sửa đổi v0.31)
- Chuyện gì: Khi runner tiêu hết hạn mức ngày hoặc tháng, nó dừng và xin thêm tiền. Yêu cầu phải nêu chính xác số tiền, nhưng văn bản chưa nói số nào.
- Đã quyết: Runner xin đúng một hạn mức ngày của nó, cho kỳ đã chạm: hôm nay nếu chạm hạn mức ngày, tháng này nếu chạm hạn mức tháng. Không cần cài đặt mới.
- Nếu muốn đổi: B xin số mà agent ước tính. Lợi: thường chỉ một yêu cầu cho mỗi việc. Hại: ước tính hay sai, một agent bị dắt mũi có thể xin số rất lớn. C bạn đặt một mức xin cố định cho mỗi runner. Lợi: bạn kiểm soát hoàn toàn. Hại: thêm một cài đặt và một màn hình. D không nêu số, bạn điền khi duyệt. Lợi: linh hoạt. Hại: trái với luật yêu cầu phải nêu chính xác.
- Nên xem lại: không

### DEC-525 - Runner có khóa ký riêng
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (văn bản đã duyệt nêu nó sau Gate 1 của bản sửa đổi v0.31)
- Chuyện gì: Một commit không có chữ ký thì PR cần người duyệt. Runner cần ký commit để tự gộp được, nhưng văn bản chỉ nói runner giữ "chìa khóa của chính nó và khóa AI của nó".
- Đã quyết: Runner có một khóa ký riêng, chỉ nằm trên máy chạy runner, đăng ký cho tài khoản agent. Khi máy runner bị chiếm, bạn gỡ khóa này cùng lúc với thu hồi chìa khóa GitHub. Bạn cũng xác nhận rằng "chìa khóa của chính nó" trong bản mô tả sản phẩm bao gồm khóa ký này, nên không cần sửa bản mô tả sản phẩm. Bản sửa đổi v0.31 đề xuất thêm hai điều để bạn duyệt ở Gate 1: runner tự tạo mỗi commit ở nơi agent không sửa được, và runner không bao giờ làm việc dưới một tài khoản đang giữ quyền GOD trong kho mã mà nó làm việc: chìa khóa GitHub của runner không được vào kho mã nơi tài khoản đó giữ quyền GOD.
- Nếu muốn đổi: B dùng chung khóa với các phiên làm việc khác. Lợi: không có khóa mới. Hại: máy runner bị chiếm thì lộ khóa của mọi phiên. C runner không ký. Lợi: không có khóa trên máy runner. Hại: runner không bao giờ tự gộp được.
- Nên xem lại: có (bảo mật)

### DEC-526 - Runner tự cập nhật nhánh khi nhánh gốc thay đổi
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (văn bản đã duyệt nêu nó từ Gate 1 của bản sửa đổi v0.31, DEC-528)
- Chuyện gì: Khi nhánh gốc có thay đổi mới sau lần kiểm tra cuối, kết quả kiểm tra cũ không còn đúng. Văn bản cũ bảo runner chạy lại phần kiểm tra, nhưng việc đó cần một quyền ghi mà runner không được giữ.
- Đã quyết: Runner không có quyền chạy lại kiểm tra. Runner tự đưa nhánh của nó lên mới bằng một commit gộp có chữ ký của nó, rồi đẩy lên. Việc đẩy này chạy lại mọi kiểm tra bắt buộc. Trước khi đẩy, runner tắt tự động gộp và kiểm tra lại rằng nó đã tắt. Bản mới cần một lần review AI mới. Với PR nguy hiểm, bản mới cần bạn cấp lại và duyệt lại. Nếu hai bên sửa cùng một chỗ, runner dừng việc đó và báo lại.
- Nếu muốn đổi: B cho runner quyền chạy lại kiểm tra. Lợi: ít lần chạy CI hơn; lần duyệt của bạn vẫn giữ khi nhánh gốc đổi. Hại: chìa khóa bị lộ thì người khác có thể dừng, tắt hoặc chạy lại quy trình và xóa nhật ký. C runner dừng và nhờ người. Lợi: không có quyền mới. Hại: chậm, nhiều yêu cầu hơn trong hộp thư của bạn.
- Nên xem lại: không

### DEC-527 - Bạn duyệt bản kê thay đổi của bản sửa đổi v0.31
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bản sửa đổi v0.31 ghi các câu trả lời của bạn về runner thành câu chữ chính xác, cùng các cách đọc và các lựa chọn của analyst.
- Đã quyết: Bạn duyệt bản kê thay đổi. Bạn cũng xác nhận rằng khi tài khoản agent giữ quyền GOD trong cyberos, runner của CyberSkill không làm việc trong cyberos. Theo quy tắc C-13, sửa văn bản đã duyệt là một bản sửa đổi mới. Vì vậy khi các câu chữ được chép vào spec, plan, tasks và hai ADR, bạn duyệt Gate 1 một lần nữa trên đúng commit đó. Đến lúc đó văn bản cũ vẫn có hiệu lực, và nhóm runner chưa xây theo văn bản mới.
- Nếu muốn đổi: Sửa một điểm bằng một DEC mới trước lần duyệt văn bản. Lợi: chưa có phần nào được xây. Hại: thêm một vòng review.
- Nên xem lại: không

### DEC-528 - Gate 1 duyệt bản sửa đổi v0.31
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Các câu trả lời của bạn về runner (DEC-522 đến DEC-526) đã được chép vào spec, plan, tasks và hai ADR, với bảy chỗ sửa nhỏ về vị trí và dấu câu. Review độc lập không còn lỗi nào.
- Đã quyết: Bạn duyệt Gate 1 trên commit 6d20d0d75, nên văn bản mới có hiệu lực. Bảy mục mở của runner được đóng. Bước sau là xây code của runner theo văn bản này trong một PR mới, rồi viết hướng dẫn cho người vận hành.
- Nếu muốn đổi: Sửa một điểm bằng một DEC mới và một bản sửa đổi sau. Lợi: sửa đúng chỗ bạn thấy chưa hợp. Hại: phần đã xây phải sửa lại.
- Nên xem lại: không

### DEC-529 - Runner dừng và báo khi một kiểm tra bắt buộc bị lỗi
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (văn bản đã duyệt nêu nó từ Gate 1 của bản sửa đổi v0.32, DEC-530)
- Chuyện gì: Sau khi bật tự động gộp, runner giữ việc đó và chờ. Nếu một kiểm tra bắt buộc bị lỗi, GitHub không bao giờ gộp, và văn bản chưa nói khi nào việc đó kết thúc. Runner có thể chờ mãi.
- Đã quyết: Runner tắt tự động gộp và kiểm tra lại rằng nó đã tắt, dừng việc đó với một mã nêu tên kiểm tra bị lỗi, rồi nhận việc khác. Muốn thử lại thì một người tạo một việc mới. Mã này cần một bản sửa đổi nhỏ v0.32 và một lần duyệt Gate 1 sau. PR runner hiện tại được gộp trước, với một mục mở cho việc này.
- Nếu muốn đổi: B tắt tự động gộp và chờ người. Lợi: không có mã mới. Hại: runner bị giữ cho đến khi có người xử lý. C để runner tự sửa. Lợi: ít việc cho người hơn. Hại: agent có thể sửa sai hoặc lặp lại nhiều lần, tốn tiền AI.
- Nên xem lại: không

### DEC-530 - Gate 1 duyệt bản sửa đổi v0.32
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Quyết định của bạn về kiểm tra bắt buộc bị lỗi (DEC-529) đã được chép vào spec, plan và tasks. Không có chỗ sửa nhỏ nào. Review độc lập không còn lỗi nào.
- Đã quyết: Bạn duyệt Gate 1 trên commit e8f03ef95, nên văn bản mới có hiệu lực. Khi một kiểm tra bắt buộc bị lỗi trong lúc chờ tự động gộp, runner tắt tự động gộp, dừng việc với mã `required_check_failed` và nhận việc khác. Bước sau là xây code này trong PR runner tiếp theo; khi đó mục mở PRG-4007 được đóng.
- Nếu muốn đổi: Sửa bằng một DEC mới và một bản sửa đổi sau. Lợi: sửa đúng chỗ bạn thấy chưa hợp. Hại: thêm một vòng duyệt.
- Nên xem lại: không

### DEC-531 - Runner giữ việc khi bị dừng hoặc hết hạn mức
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (văn bản đã duyệt nêu nó từ Gate 1 của bản sửa đổi v0.33, DEC-536)
- Chuyện gì: Khi runner bị dừng hoặc hết hạn mức, hệ thống từ chối cả tín hiệu "tôi còn sống" của nó. Sau 15 phút, việc đang làm trở lại hàng chờ. Runner bỏ việc đó, rồi sau này nhận lại và chạy agent AI lần thứ hai, tốn tiền hai lần. Một PR đang chờ tự động gộp thì không còn ai theo dõi. Màn hình cũng không phân biệt được runner còn chạy hay đã chết.
- Đã quyết: Hệ thống luôn nhận tín hiệu "tôi còn sống", ở mọi trạng thái. Tín hiệu này chỉ ghi lại giờ và giữ việc, không làm gì khác. Khi bị dừng, runner giữ việc cho đến khi một người dừng việc đó hoặc lệnh dừng được gỡ, và chỉ làm một việc: tắt tự động gộp (DEC-533). Bản sửa đổi v0.33 đề xuất thêm, để bạn duyệt ở Gate 1: màn hình báo "không nghe thấy" cả khi runner đang dừng.
- Nếu muốn đổi: B hệ thống không trả việc về hàng chờ khi runner bị dừng. Lợi: tín hiệu vẫn bị từ chối như cũ. Hại: màn hình vẫn không biết runner còn sống. C giữ như cũ và ghi rằng việc trở lại hàng chờ sau 15 phút. Lợi: không đổi code. Hại: kết quả phụ thuộc vào việc bạn xử lý nhanh hay chậm, và agent có thể chạy lại.
- Nên xem lại: không

### DEC-532 - Runner kết thúc việc sau khi bạn duyệt hoặc từ chối yêu cầu của nó
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (văn bản đã duyệt nêu nó từ Gate 1 của bản sửa đổi v0.33, DEC-536)
- Chuyện gì: Khi agent cần một việc chỉ người làm được (ví dụ đẩy cơ sở dữ liệu), runner gửi yêu cầu vào hộp thư của bạn rồi chờ. Sau khi bạn duyệt hoặc từ chối, việc đó vẫn chờ mãi và chặn các việc lớn sau của runner.
- Đã quyết: Mỗi phút runner đọc lại yêu cầu. Khi bạn duyệt hoặc từ chối, runner kết thúc việc với một mã riêng. Lời của mã nói người cần làm gì tiếp, ví dụ: làm việc đã được duyệt, rồi tạo việc mới nếu cần làm thêm.
- Nếu muốn đổi: B runner kết thúc việc ngay khi gửi yêu cầu. Lợi: không có việc nào phải chờ. Hại: người phải nhớ tạo việc mới sau khi quyết định.
- Nên xem lại: không

### DEC-533 - Khi bị dừng, runner tắt tự động gộp
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (văn bản đã duyệt nêu nó từ Gate 1 của bản sửa đổi v0.33, DEC-536)
- Chuyện gì: Khi một người dừng một việc có PR đang bật tự động gộp, hoặc khi bật lệnh dừng runner, tự động gộp vẫn bật. GitHub có thể gộp PR đó mà không có runner nào theo dõi.
- Đã quyết: Trong cả hai trường hợp, runner tắt tự động gộp và kiểm tra lại rằng nó đã tắt. Đây là việc duy nhất runner làm trên GitHub khi bị dừng. Khi lệnh dừng được gỡ, runner chỉ bật lại tự động gộp khi đủ điều kiện như thường.
- Nếu muốn đổi: Để tự động gộp bật. Lợi: PR sạch vẫn được gộp khi runner dừng. Hại: một thay đổi bạn muốn dừng vẫn có thể vào nhánh chính.
- Nên xem lại: không

### DEC-534 - Chìa khóa GitHub của runner được sửa quy trình CI
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (khớp REQ-RUN-02; phần cyberos từ DEC-535; câu chữ REQ-MERGE-04 từ Gate 1 của v0.33, DEC-536)
- Chuyện gì: Câu hỏi còn mở từ DEC-440: runner riêng của CyberSkill có được quyền sửa quy trình CI (quyền Workflows) không.
- Đã quyết: Bạn chọn B, cho quyền (không phải lựa chọn được khuyên). Runner tự sửa được CI. Rủi ro: một agent bị dắt mũi có thể đẩy một quy trình đọc các bí mật của kho mã. PR sửa CI vẫn cần bạn cấp, bạn duyệt và một code owner duyệt. Có một chỗ vướng: DEC-440 nói chỉ bạn đẩy thay đổi CI của cyberos cho đến khi bài thử của T-MERGE01-18 xong, và runner dùng cùng tài khoản agent. Vì vậy quyền này áp dụng ngay cho các kho mã khác. Với cyberos, quyền chờ câu trả lời của bạn: trước hay sau T-MERGE01-18.
- Nếu muốn đổi: A không cho quyền. Lợi: không có rủi ro lộ bí mật qua CI. Hại: mọi thay đổi CI của runner phải nhờ người đẩy.
- Nên xem lại: có (bảo mật)

### DEC-535 - Thay đổi bảo mật: runner được sửa CI của cyberos ngay bây giờ
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực từ dòng này (hành động GOD của bạn); câu chữ trong spec có từ Gate 1 của bản sửa đổi v0.33, DEC-536
- Chuyện gì: DEC-440 nói chỉ bạn đẩy thay đổi CI của cyberos cho đến khi bài thử của T-MERGE01-18 xong. Runner dùng cùng tài khoản agent, nên quyền sửa CI cho runner trên cyberos trái với DEC-440.
- Đã quyết: Bạn chọn B, ngay bây giờ (không phải lựa chọn được khuyên). Đây là hành động GOD, bỏ qua DEC-440 và một câu của REQ-MERGE-04, chỉ cho chìa khóa của runner. Những điều giữ nguyên: chìa khóa của các phiên agent vẫn không có quyền sửa CI cho đến T-MERGE01-18; bạn vẫn tự đẩy mọi thay đổi CI không do runner làm; PR của runner sửa CI vẫn cần bạn cấp, bạn duyệt và một code owner duyệt. Bạn tự tạo hoặc mở rộng chìa khóa trên GitHub.
- Rủi ro: một agent bị dắt mũi có thể đẩy một quy trình CI chạy ngay khi đẩy, đọc và gửi đi các bí mật của cyberos trước mọi review. Bài thử xem GitHub có chặn kết quả kiểm tra giả hay không (T-MERGE01-17) chưa chạy.
- Cách hoàn tác: bạn gỡ quyền Workflows khỏi chìa khóa của runner rồi kiểm tra lại. Câu hỏi chưa nêu cách này, nên câu hỏi Gate 1 của bản sửa đổi v0.33 sẽ hỏi bạn xác nhận.
- Nếu muốn đổi: A chỉ cho quyền trên cyberos sau T-MERGE01-18. Lợi: không có quy trình CI nào chạy trên cyberos mà bạn chưa đẩy. Hại: runner chưa tự sửa CI của cyberos được.
- Nên xem lại: có (bảo mật)

## Bản sửa đổi v0.30 (Q1 đến Q24)

Phần này giải thích 24 câu hỏi của bản sửa đổi v0.30 bằng ngôn ngữ nghiệp vụ. Bạn đã chọn phương án đề xuất cho mọi câu (DEC-512). Phần này giúp bạn kiểm tra lại sau. Chi tiết kỹ thuật nằm trong sdd/plan/ops/revision-v0.30.md.

Mỗi câu có ba phần. "Chuyện gì" nói ai làm gì. "Đã chọn" nói điều gì xảy ra bây giờ. "Nếu muốn đổi" nói phương án khác, với cái lợi và cái hại. Câu nào ghi "Chỉ là cách ghi, không đổi hành vi" thì bạn có thể bỏ qua.

### DEC-536 - Gate 1 duyệt bản sửa đổi v0.33
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bốn câu trả lời của bạn về runner (DEC-531 đến DEC-534) và hành động GOD DEC-535 đã được chép vào spec, plan, tasks, ADR-019, AGENTS.md và hướng dẫn agent. Không có chỗ sửa nhỏ nào về câu chữ. Review độc lập đã chạy trên bản kê thay đổi và trên gói.
- Đã quyết: Bạn duyệt Gate 1 trên commit 956f2e8df, phạm vi SDD-RUN-01 và SDD-MERGE-01, nên văn bản mới có hiệu lực. Khi bị dừng, runner giữ việc; việc chờ yêu cầu của agent tự kết thúc sau khi bạn quyết; khi dừng, runner tắt tự động gộp; chìa khóa của runner được sửa CI, cả trên cyberos. Bạn cũng duyệt các lựa chọn của người phân tích, trong đó có cách hoàn tác quyền sửa CI: S gỡ quyền rồi đọc lại. Bước sau là xây code trong T-RUN01-01 đến T-RUN01-03. Việc S tạo chìa khóa của runner và đọc lại (run01-token-workflows) vẫn còn mở.
- Nếu muốn đổi: Sửa bằng một DEC mới và một bản sửa đổi sau. Lợi: sửa đúng chỗ bạn thấy chưa hợp. Hại: thêm một vòng duyệt.
- Nên xem lại: không

### DEC-537 - Gate 2 của runner không cần chạy thử trên staging và chỉ cần đóng lỗi nhỏ của runner
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (hành động GOD của bạn, chỉ cho Gate 2 của SDD-RUN-01; bạn xác nhận lại lúc 21:16)
- Chuyện gì: Quy tắc C-37 đòi một lần chạy thử trên staging sau mỗi đợt có thay đổi cơ sở dữ liệu, nhưng DEC-513 chặn staging cho đến khi công cụ ký giấy phép (entitlement-issuer) xong. DEC-411 đòi đóng mọi lỗi nhỏ còn mở trong cả kho trước mỗi Gate 2, mà có khoảng 65 đến 70 lỗi nhỏ cũ của các phần khác. Câu hỏi đầu nói runner không có lỗi nào, nhưng điều này bỏ sót hai thứ: lỗi nhỏ L-5 của lần kiểm tra trạng thái 598bb4c6f (khi một kiểm tra bắt buộc của PR nguy hiểm thất bại, runner chờ mãi) và lần kiểm tra trạng thái của mã v0.33 (1 cao, 3 trung bình, 7 thấp). Câu hỏi tiếp theo lúc 21:16 đã nói rõ điều này.
- Đã quyết: Bạn chọn A3 và B2 (cả hai là lựa chọn được khuyên). Gate 2 của runner đi tiếp không cần staging; bản kê giao hàng ghi rõ việc thiếu này, và lần chạy thử trên staging trở thành điều kiện trước bất kỳ bản phát hành nào có các thay đổi cơ sở dữ liệu của runner. Gate 2 này chỉ cần đóng lỗi nhỏ của runner, kể cả lỗi của lần kiểm tra trạng thái v0.33; việc phân loại lỗi nhỏ của cả kho chạy song song và phải xong trước bản phát hành thử kế tiếp. Các Gate 2 khác vẫn theo DEC-408 và DEC-411. Lúc 21:16 bạn giữ A3 và B2, và chọn cách sửa L-5: làm giống PR thường, tức runner rút yêu cầu dangerous_merge đang chờ của nó rồi dừng việc và nêu tên kiểm tra thất bại. Việc này cần bản sửa đổi nhỏ v0.34 và Gate 1 của nó, trước Gate 2 này.
- Rủi ro: thay đổi cơ sở dữ liệu của runner chưa chạy trên Postgres thật, nên một lỗi chỉ hiện ở đó sẽ chưa thấy cho đến lần chạy thử; lỗi nhỏ cũ của các phần khác vẫn mở sau Gate 2 này.
- Cách hoàn tác: một dòng GOD mới rút lại một hoặc cả hai câu trả lời trước phán quyết Gate 2 của runner.
- Nếu muốn đổi: A1 hoặc A2 chờ staging trước Gate 2. Lợi: thay đổi cơ sở dữ liệu được thử trên Postgres thật trước khi duyệt. Hại: Gate 2 chờ đến khi entitlement-issuer xong. B1 đóng mọi lỗi nhỏ của cả kho trước. Lợi: kho sạch trước Gate 2. Hại: Gate 2 chờ thêm một đợt sửa lớn.
- Nên xem lại: có (bỏ qua một quy tắc)

### DEC-538 - Gate 1 duyệt bản sửa đổi v0.34
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Cách sửa L-5 mà bạn chọn lúc 21:16 (DEC-537) và hai lựa chọn của người phân tích (G2, G3) đã được chép vào spec, plan và tasks. Không có chỗ sửa nhỏ nào về câu chữ. Review độc lập đã chạy trên bản kê thay đổi và trên gói, đến khi không còn lỗi.
- Đã quyết: Bạn duyệt Gate 1 trên commit 7fac84927, phạm vi SDD-RUN-01, nên văn bản mới có hiệu lực. Khi một kiểm tra bắt buộc của PR nguy hiểm thất bại, runner rút yêu cầu đang chờ và dừng việc; kiểm tra review-evidence chỉ tính sau khi bạn duyệt PR. Khi thiếu mã yêu cầu, runner chỉ lấy đúng một yêu cầu của chính nó từ lúc nhận việc, nếu không thì dừng việc và nêu lý do. Sau khi khởi động lại, runner tắt tự động gộp khi có nút dừng hoặc khi một người dừng việc, và chỉ tắt tự động gộp do chính nó bật.
- Rủi ro: một PR nguy hiểm có kiểm tra thất bại sẽ dừng ngay, nên người dùng phải tạo việc mới để làm lại; trong lúc không có runner nào chạy, GitHub vẫn có thể tự gộp một PR đang bật tự động gộp.
- Nếu muốn đổi: Sửa bằng một DEC mới và một bản sửa đổi sau. Lợi: sửa đúng chỗ bạn thấy chưa hợp. Hại: thêm một vòng duyệt.
- Nên xem lại: không

### DEC-539 - Nghiệm thu gói runner (chế độ một người)
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bạn nghiệm thu gói runner (SDD-RUN-01, bốn task) trên commit ec4423f24. CI đạt 4102 bài kiểm tra, không bài nào hỏng. Review độc lập của agent không còn lỗi, và các lỗi của hai lần kiểm tra trạng thái đã sửa xong.
- Đã quyết: Gói runner được nghiệm thu theo hai ngoại lệ của DEC-537: không chạy thử trên staging trước, và chỉ lỗi nhỏ của runner phải đóng. Vì dự án chỉ có một người, review của agent thay cho người review thứ hai. Đây không phải bản phát hành, và chưa có chi tiêu nào bắt đầu.
- Rủi ro: các migration của runner chưa chạy trên staging, nên phải chạy thử trước khi phát hành (run01-staging); runner của CyberSkill chưa có máy chạy và chưa có token, nên chưa chạy việc thật nào; khoảng 89 lỗi nhỏ ngoài runner vẫn mở cho đến khi được phân loại, hạn trước bản phát hành thử tiếp theo (lows-triage-rc).
- Nếu muốn đổi: Ghi một DEC mới để rút lại nghiệm thu, rồi làm lại Gate 2. Lợi: chặn gói nếu bạn thấy rủi ro. Hại: thêm một vòng review và CI.
- Nên xem lại: không

### DEC-540 - Câu trả lời của bạn cho 18 câu hỏi S1 về các lỗi nhỏ
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Việc phân loại lỗi nhỏ cần bạn quyết 11 điều và làm hoặc giao 7 việc. Ngày 17/12, từ khoảng 16:35 đến 16:47, bạn trả lời cả 18 câu và chọn phương án đề xuất ở mọi câu. Câu hỏi và các phương án đúng như bạn thấy nằm ở sdd/records/evidence/s1-questions-2026-12-17.md.
- Đã quyết: Khi sổ nhật ký bị đứt, một mốc mới gắn với bản ghi sự cố cho sổ chạy tiếp (một migration bạn đẩy lên). Lời khai nguồn gốc của S được coi là đủ tin cậy và văn bản ghi rõ điều đó. Bản phát hành chặn thêm các địa chỉ đã biết của CyberSkill. Mỗi lần từ chối mới hoặc được sửa có mã. Mỗi lần xóa thẻ phát hành bị từ chối được ghi thành một dòng hồ sơ. Trình cài đặt dừng khi dịch vụ đăng nhập lỗi tạm thời. Giá trị mail vẫn nằm trong tệp cấu hình, với lệnh gửi thư thử riêng. Ô phiên bản chính sách để trống và bắt buộc. Khóa khi đăng nhập và cài đặt duyệt thêm trên GitHub được giữ. ADR-009 được sửa theo mã. Việc cần làm: agent đã kiểm tra kho Blob (không gắn với Preview); agent dọn dữ liệu thử trên staging bằng khóa staging bạn đưa cho dùng một lần; agent gỡ hàm cũ trên staging và preview, việc này cần một kết nối cơ sở dữ liệu cho staging và một cho preview do bạn đưa cho dùng một lần (khóa staging không làm được việc này), với câu lệnh soạn sẵn trong mục "S1 answers (DEC-540)" của phụ lục phân loại lỗi nhỏ; ghi chú của analyst, không thuộc câu trả lời: bạn cũng có thể tự chạy câu lệnh đó; bạn chạy truy vấn chỉ đọc trên main, làm commit trong kho .github và gắn thẻ sdd-v1.0.0; kiểm tra H2 chạy lúc chuyển main, ngay trước khi 0102 lên main.
- Rủi ro: việc xóa trên staging không hoàn tác được, dù chỉ là dữ liệu thử; cách đọc DEC-513 ở đây hẹp hơn câu hỏi của DEC-537, vốn nói DEC-513 chặn mọi lần triển khai lên staging; cách đọc hẹp này không mở việc đẩy migration lên staging (từ 0174 trở đi có 0175_entitlement.sql, nên run01-staging vẫn bị chặn); việc gỡ hàm cũ đổi cấu trúc hai cơ sở dữ liệu ngoài migration; câu 1 thêm một migration bạn đẩy lên từng cơ sở dữ liệu; với câu 10, màn chẩn đoán không hiện số phiên bản đã cài; một lời khai sai của S vẫn vào hồ sơ nhập; một địa chỉ mới chưa có trong danh sách vẫn lọt; khóa đăng nhập có thể chậm khi nhiều người đăng nhập cùng lúc. Kho Blob chưa gắn với môi trường Production nào và chưa có tệp, nên chưa có bản sao lưu nào được ghi vào đó.
- Nếu muốn đổi: Ghi một DEC mới cho câu bạn muốn đổi, trước khi phần việc của câu đó được làm. Lợi: đổi đúng một câu. Hại: phần việc đó chờ thêm; việc xóa trên staging thì không đổi lại được sau khi đã làm.
- Nên xem lại: không

### DEC-541 - Việc tạm dừng là lượt của người duyệt dự án; việc AI lỗi giữ hạn 10 phút
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (văn bản đã duyệt nêu nó từ Gate 1 của bản sửa đổi v0.35, DEC-542)
- Chuyện gì: Bản sửa đổi v0.35 có hai câu hỏi. Ngày 22/12, lúc 23:59, bạn chọn phương án đề xuất ở cả hai câu. Nguyên văn câu hỏi và câu trả lời nằm trong sdd/records/evidence/rev035-questions-2026-12-22.md.
- Đã quyết: Khi một gói bị tạm dừng, người duyệt dự án thấy nó ở "Đến lượt bạn", vì họ là người cho gói chạy lại. Khi một bản sửa đổi bị chặn vì còn lỗi chặn chưa xử lý, người duyệt dự án cũng thấy nó ở "Đến lượt bạn", vì họ cùng người nêu lỗi xử lý các lỗi đó. Màn hình sẽ được sửa trong đợt N2. Câu hỏi đã nói sai một điểm: nó nói người duyệt dự án hoặc người nêu vấn đề hiện đều thấy việc này. Thực tế danh sách việc chỉ đưa hai việc này cho người duyệt dự án; người nêu lỗi không thấy gì. Quyết định này chỉ áp dụng cho người duyệt dự án. Nếu muốn người nêu lỗi cũng thấy, cần một câu hỏi mới. Một việc AI liên tục báo lỗi vẫn được thử lại cho đến khi hết hạn, tối đa 10 phút, không có giới hạn số lần thử. Văn bản hiện có đã nói việc hết hạn thì kết thúc, nên không cần sửa văn bản cho câu này.
- Rủi ro: số việc chờ trên khung màn hình và trong mail thông báo của người duyệt dự án sẽ tăng thêm các việc tạm dừng hoặc bị chặn; người nêu lỗi vẫn không thấy bản sửa đổi bị chặn; một việc AI hỏng có thể chạy lại khoảng 10 lần trước khi hết hạn và tốn lượt gọi AI.
- Nếu muốn đổi: Ghi một DEC mới và một bản sửa đổi sau, với Gate 1 riêng. Lợi: đổi được văn bản đã có hiệu lực. Hại: thêm một vòng soạn, review và duyệt.
- Nên xem lại: không

### DEC-542 - Gate 1 duyệt bản sửa đổi v0.35
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bản sửa đổi v0.35 chỉ sửa câu chữ. Nó ghi các quyết định bạn chọn ngày 17/12 (DEC-540) và ngày 22/12 (DEC-541), và sửa bốn chỗ văn bản chưa khớp với mã. Review độc lập chạy trên bốn bản (bản 2 đến bản 5), đến khi không còn lỗi. Câu hỏi Gate 1 không kể riêng từng lựa chọn của người phân tích trong mục 6 của bản kê; các lựa chọn đó nằm trong gói bạn duyệt.
- Đã quyết: Ngày 23/12 lúc 00:40, bạn duyệt Gate 1 trên commit bc0378e51 (chế độ một người), nên spec v0.44, plan v0.49 và tasks v0.49 có hiệu lực. Gói tạm dừng và bản sửa đổi bị chặn hiện ở "Đến lượt bạn" của người duyệt dự án; người nêu lỗi vẫn không thấy. Còn hai việc xây: migration mốc mới (đợt D1, bạn đẩy lên) và màn hình "Đến lượt bạn" (đợt N2 hoặc PR mã kế tiếp). Việc "phiên bản đã cài" chỉ xong phần cơ sở dữ liệu; phần bản ứng dụng đang chạy sau một lần nâng cấp triển khai thất bại vẫn mở.
- Rủi ro: số việc "Đến lượt bạn" và số trong mail báo của người duyệt sẽ tăng; người nêu lỗi không thấy bản sửa đổi bị chặn; migration mốc mới cần bạn đẩy lên từng cơ sở dữ liệu.
- Nếu muốn đổi: Sửa bằng một DEC mới và một bản sửa đổi sau. Lợi: sửa đúng chỗ bạn thấy chưa hợp. Hại: thêm một vòng duyệt.
- Nên xem lại: không

### DEC-543 - Ba repo bên ngoài: làm cả hai phần ngay, sau khi đọc lại kỹ
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Mình đề xuất viết lại vài quy tắc từ ba repo caveman, ponytail và i-have-adhd bằng lời của dự án, không cài repo nào: bốn quy tắc cho SDD và hai ý cho sản phẩm CyberOS. Ngày 23/12 lúc 01:00, bạn tự gõ câu trả lời: làm cả hai ngay, nhưng kiểm tra thật kỹ lại để không bỏ sót quy tắc hữu ích, dùng Fable ở mức high nếu cần. Nguyên văn nằm trong sdd/records/evidence/stephen-questions-2026-12-23.md.
- Đã quyết: Lần đọc thứ hai đã chạy bằng Fable ở mức high. Phần sản phẩm CyberOS thành bản sửa đổi v0.36, có Gate 1 riêng. Trong hai ý sản phẩm, quy tắc cho gói bàn giao nằm trong v0.36. Màn hình và mail không cần đổi: mỗi màn hình đã có một việc chính là bước kế tiếp (REQ-UI-03), và mail không chứa nội dung (REQ-DAY-06, ADR-012 điểm 4). Các quy tắc SDD đi trong một thay đổi riêng. Không cài repo bên ngoài nào.
- Rủi ro: thêm một bản sửa đổi và một Gate 1 trước bản 1.0; mỗi quy tắc thêm chữ vào mỗi phiên và mỗi gói bàn giao, và chữ quy tắc không phải lúc nào cũng đổi được cách agent làm.
- Nếu muốn đổi: Ghi một DEC mới và một bản sửa đổi sau, với Gate 1 riêng, tốt nhất trước khi T-PILOT01-12 được xây. Lợi: bớt việc trước bản 1.0. Hại: thêm một vòng duyệt, và phần sản phẩm được cải thiện muộn hơn.
- Nên xem lại: không

### DEC-544 - Nâng cấp lỗi khi đưa ứng dụng lên: báo cáo nói rõ
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (phần xây trong đợt D1)
- Chuyện gì: Khi nâng cấp đã sửa cơ sở dữ liệu nhưng đưa ứng dụng mới lên bị lỗi, ứng dụng cũ vẫn chạy ở chế độ chỉ đọc, và công cụ chẩn đoán không nói ứng dụng nào đang chạy. Ngày 23/12 lúc 01:00, bạn chọn phương án đề xuất. Nguyên văn nằm trong sdd/records/evidence/stephen-questions-2026-12-23.md.
- Đã quyết: Báo cáo nâng cấp nói rõ "ứng dụng cũ đang chạy, cơ sở dữ liệu đã ở bản mới". Công cụ chẩn đoán in lại nguyên văn và thời điểm của báo cáo đó, và nói rằng nó không thấy ứng dụng nào đang chạy lúc này (bản sửa đổi v0.36, mục R4). Như vậy hẹp hơn phương án bạn chọn. Cơ sở dữ liệu vẫn không ghi số phiên bản (giữ DEC-540 câu 10). Bản sửa đổi v0.36 sửa REQ-DIST-08 và dòng DIST-04 của kế hoạch, và thêm việc T-DIST01-13. Phần xây nằm trong đợt D1; việc "phiên bản đã cài" còn mở đến khi phần đó xong.
- Rủi ro: chỉ đúng khi người vận hành còn giữ tệp báo cáo của lần nâng cấp đó.
- Nếu muốn đổi: Ghi một DEC mới trước khi đợt D1 xây phần này. Lợi: chọn ghi vào cơ sở dữ liệu nếu bạn muốn chắc hơn. Hại: thêm một thay đổi cơ sở dữ liệu và một Gate 1.
- Nên xem lại: không

### DEC-545 - Tắt plugin không cần cho thư mục dự án
- Loại: Kỹ thuật nội bộ
- Trạng thái: Còn hiệu lực
- Chuyện gì: Máy của bạn bật 211 plugin cho Claude Code; đa số không liên quan tới CyberOS, và vài plugin chèn lời dặn trái với quy tắc dự án. Ngày 23/12 lúc 01:29, bạn chọn tắt chúng riêng cho thư mục dự án. Nguyên văn nằm trong sdd/records/evidence/stephen-questions-2026-12-23.md.
- Đã quyết: Chỉ giữ các plugin dự án cần, riêng cho thư mục dự án trên máy của bạn. Không tệp nào trong repo thay đổi.
- Rủi ro: một plugin cần cho việc nào đó sẽ tắt cho đến khi có người bật lại; mức tiết kiệm hạn mức chưa được đo.
- Nếu muốn đổi: Bật lại plugin cần dùng. Lợi: plugin sẵn sàng ngay. Hại: tốn hạn mức và agent nhận thêm lời dặn không liên quan.
- Nên xem lại: không

### DEC-546 - Kết quả bàn giao có thêm giá trị "chưa chạy"
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (văn bản đã duyệt nêu nó từ Gate 1 của bản sửa đổi v0.36, DEC-547)
- Chuyện gì: Khi agent bên ngoài trả kết quả về CyberOS, mỗi kiểm tra chỉ có ba giá trị: đạt, không đạt, không áp dụng. Agent không có cách nói thật là chưa chạy. Ngày 23/12 lúc 01:29, bạn chọn thêm giá trị "chưa chạy". Nguyên văn nằm trong sdd/records/evidence/stephen-questions-2026-12-23.md.
- Đã quyết: Tệp kết quả có một giá trị riêng cho kiểm tra chưa ai chạy. Bản sửa đổi v0.36 nói rõ phiên bản định dạng tệp, cách xử lý tệp cũ và dữ liệu đã lưu, và nghĩa của từng giá trị khi nộp và ở Gate 2: kiểm tra chưa chạy không bao giờ được tính là đạt. Lỗi mẫu kết quả và form nộp điền sẵn "đạt" được sửa riêng, dù bạn chọn gì.
- Rủi ro: phải đổi định dạng tệp kết quả và cơ sở dữ liệu; các dòng đã lưu từ trước không phân biệt được "không áp dụng" với "chưa chạy".
- Nếu muốn đổi: Ghi một DEC mới và một bản sửa đổi sau, với Gate 1 riêng, trước khi migration của T-PILOT01-11 được đẩy lên. Lợi: không đổi cơ sở dữ liệu. Hại: thêm một vòng duyệt, và người duyệt dễ bỏ sót kiểm tra chưa chạy.
- Nên xem lại: không

### DEC-547 - Gate 1 duyệt bản sửa đổi v0.36
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bản sửa đổi v0.36 đưa vào văn bản ba câu trả lời của bạn ngày 23/12: ba quy tắc làm việc trong gói bàn giao (DEC-543), công cụ chẩn đoán trích báo cáo nâng cấp (DEC-544), và giá trị "chưa chạy" cùng việc bỏ điền sẵn "đạt" (DEC-546). Review độc lập chạy qua bảy bản, đến khi không còn lỗi. Câu hỏi Gate 1 nêu sáu điều người dùng sẽ thấy và hai điểm khác với lựa chọn trước của bạn: màn hình và mail không đổi; công cụ chẩn đoán chỉ nói theo báo cáo nâng cấp lúc đó, không khẳng định ứng dụng nào đang chạy. Câu hỏi không kể riêng từng lựa chọn của người phân tích trong mục 6 của bản kê; các lựa chọn đó nằm trong gói bạn duyệt.
- Đã quyết: Ngày 23/12 lúc 03:16, bạn duyệt Gate 1 trên commit 5e97c0f73 (chế độ một người), nên spec v0.45, plan v0.50 và tasks v0.50 có hiệu lực. Bạn chấp nhận cả hai điểm khác nêu trên. Còn ba việc xây trong đợt D1: T-PILOT01-11 (có migration, PR cần bạn approve, lệnh đẩy lên production cần bạn cho phép riêng), T-PILOT01-12 và T-DIST01-13.
- Rủi ro: agent đang giữ gói bàn giao cũ phải xuất lại gói; người nộp phải tự chọn từng kết quả; chưa đẩy được lên staging cho đến khi việc entitlement-issuer xong (DEC-513).
- Nếu muốn đổi: Sửa bằng một DEC mới và một bản sửa đổi sau. Lợi: sửa đúng chỗ bạn thấy chưa hợp. Hại: thêm một vòng duyệt.
- Nên xem lại: không

### DEC-548 - Sáu câu trả lời cho bản sửa đổi v0.37
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (văn bản có hiệu lực khi Gate 1 của v0.37 duyệt; phần xây theo sau)
- Chuyện gì: Ngày 23/12 từ 11:52 đến 11:53, bạn trả lời sáu câu về bản sửa đổi v0.37. Nguyên văn nằm trong sdd/records/evidence/stephen-questions-2026-12-23.md.
- Đã quyết: (1) Khi bạn ngừng một tài khoản agent hoặc thu quyền GOD của ai đó, các việc AI đang chờ mà không thể chạy được nữa kết thúc ngay và ngân sách được trả lại. Đây là phương án bạn chọn, không phải phương án đề xuất. Lý do mới "quyền GOD đã bị thu lại" chỉ hiện cho việc của tài khoản agent. Với một người, chỉ các việc trong dự án mà người đó không phải thành viên mới kết thúc; việc trong dự án của chính họ giữ nguyên. (2) Khi chủ đang được đổi (bàn giao hoặc khôi phục), mọi việc ghi dữ liệu chờ một lát, rồi mới kiểm tra quyền; nếu một việc dài đang chạy, việc đổi chủ có thể bị từ chối với lời mời thử lại. (3) Sau khi người vận hành xác nhận một chỗ đứt của nhật ký quyết định, kiểm tra hằng đêm vẫn so các quyết định cũ và cảnh báo từng chỗ khác. (4) Chỉ người vận hành, bằng mật khẩu cơ sở dữ liệu, mới xác nhận được chỗ đứt. (5) Bản kế hoạch đã lỗi thời không đánh dấu sẵn sàng được nữa và không có nút chính. (6) Mỗi biểu mẫu giữ một mã yêu cầu cho việc của nó, cho đến khi máy chủ ghi câu trả lời cho việc đó (thành công, hoặc một lần từ chối mà máy chủ lưu lại; một chuỗi nhiều bước kết thúc ở bước cuối), hoặc đến khi bị từ chối vì xung đột. Khi một biểu mẫu đã sửa (kể cả khi chọn đối tượng khác) được gửi lại sau khi lần đầu đã lưu, hệ thống từ chối, nói rằng lần gửi đầu đã lưu, và mời tải lại trang.
- Rủi ro: câu (1) thêm một lý do từ chối mà người dùng đọc, và một PR nguy hiểm cần bạn approve; câu (2) và (4) mỗi câu cần một thay đổi cơ sở dữ liệu; câu (3) có thể lặp lại một cảnh báo mỗi đêm; câu (6) bắt người dùng nhập lại phần vừa sửa.
- Nếu muốn đổi: Ghi một DEC mới trước Gate 1 của v0.37. Lợi: đổi khi chưa xây. Hại: thêm một vòng soạn và review.
- Nên xem lại: không

### DEC-549 - Bốn câu về vận hành: duyệt phát hành, công cụ Vercel, chạy thử quy tắc agent, email trong DEC-058
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (mỗi phần có người làm và thời điểm riêng)
- Chuyện gì: Ngày 23/12 lúc 11:53 và 11:54, bạn trả lời bốn câu về vận hành. Nguyên văn nằm trong sdd/records/evidence/stephen-questions-2026-12-23.md.
- Đã quyết: (7) Mỗi lần phát hành dừng lại chờ bạn bấm duyệt trên GitHub, ngoài quy tắc tạo thẻ hiện có. Bạn đã bật lúc 12:33 ngày 23/12, và cài đặt đã được đọc lại; quản trị viên vẫn được phép bỏ qua bước này (chưa có quyết định về điểm đó). Các văn bản phát hành còn ghi "không có người duyệt" sẽ được sửa trước thẻ phát hành sau. (8) Agent được tải một lần từ npmjs, chỉ cho việc này, để khoá công cụ Vercel và mọi thư viện con của nó; mỗi lần nâng phiên bản thì cập nhật danh sách khoá. (9) Chưa chạy thử có trả tiền; agent soạn việc mẫu và ước tính chi phí rồi hỏi bạn trước. Đây là phương án bạn chọn, không phải phương án đề xuất. (10) Địa chỉ email cá nhân trong DEC-058 sẽ được che, chỉ cho lần sửa này. Không tệp nào khác trong kho mã có địa chỉ đó. Công cụ kiểm tra sổ quyết định hiện từ chối mọi sửa đổi trên một dòng đã merge, nên việc che chờ ngoại lệ của DEC-550.
- Rủi ro: thêm một lần bấm cho mỗi bản phát hành; một lần tải ngoài JFrog; chưa có số đo cho quy tắc agent; lịch sử kho mã vẫn giữ địa chỉ cũ, và việc che cần sửa một công cụ kiểm tra.
- Nếu muốn đổi: Ghi một DEC mới cho phần muốn đổi. Lợi: đổi riêng từng phần. Hại: phần đó làm muộn hơn.
- Nên xem lại: không

### DEC-550 - Che email trong DEC-058 bằng một ngoại lệ cho đúng một lần sửa
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (xây trong PR công cụ kế tiếp)
- Chuyện gì: Ngày 23/12 lúc 12:28, sau khi công cụ kiểm tra chặn việc che địa chỉ trong DEC-058, bạn chọn thêm một ngoại lệ cho đúng dòng này. Nguyên văn nằm trong sdd/records/evidence/stephen-questions-2026-12-23.md.
- Đã quyết: Công cụ kiểm tra sổ quyết định cho phép đúng một lần sửa dòng DEC-058, khớp chính xác nội dung trước và sau. Công cụ chỉ ghi mã băm SHA-256 của hai nội dung, không bao giờ ghi địa chỉ. Mọi sửa đổi khác trên một dòng đã merge vẫn bị chặn. Đây là phương án bạn chọn, không phải phương án đề xuất (đề xuất là để nguyên và đóng mục).
- Rủi ro: thêm một PR nguy hiểm cần bạn approve; một ngoại lệ trong công cụ kiểm tra là chỗ mà một thay đổi sau có thể nới rộng; lịch sử kho mã vẫn giữ địa chỉ.
- Nếu muốn đổi: Ghi một DEC mới trước PR công cụ kế tiếp. Lợi: không phải sửa công cụ. Hại: địa chỉ vẫn hiện ở một dòng.
- Nên xem lại: không

### DEC-551 - Gate 1 duyệt bản sửa đổi v0.37
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bản sửa đổi v0.37 đưa vào văn bản sáu câu trả lời của bạn sáng 23/12 (DEC-548) và sửa vài chỗ văn bản chưa khớp với mã. Review độc lập chạy qua tám bản. Lần review cuối còn một lỗi nhỏ, nằm trong chính câu hỏi Gate 1, và câu hỏi bạn đọc đã có bản sửa. Câu hỏi nêu sáu điều người dùng sẽ thấy, trong đó có điểm: với một người, phương án bạn chọn làm thêm rất ít so với phương án đề xuất. Câu hỏi không kể riêng từng lựa chọn của người phân tích trong mục 6 của bản kê; các lựa chọn đó nằm trong gói bạn duyệt.
- Đã quyết: Ngày 23/12 lúc 13:52, bạn duyệt Gate 1 trên commit bca1f7e45 (chế độ một người), nên spec v0.46, plan v0.51 và tasks v0.51 có hiệu lực. Còn năm việc xây: T-GOD03-11 và T-OWNER01-03 (hai PR nguy hiểm có migration, cần bạn approve, lệnh đẩy lên production cần bạn cho phép riêng), T-PLAN02-10 sau đợt D2, T-PILOT01-13 sau phần xây của v0.36, và T-STATE02-08 sau bản sửa cho mã yêu cầu dùng lại.
- Rủi ro: mọi việc ghi chờ một lát khi đổi chủ và khi dùng GOD sửa hoặc xoá thẳng dữ liệu; người dùng đôi khi phải tải lại trang và nhập lại; số PRG và DEC của nhánh này còn tạm cho đến khi nhánh được gộp.
- Nếu muốn đổi: Sửa bằng một DEC mới và một bản sửa đổi sau. Lợi: sửa đúng chỗ bạn thấy chưa hợp. Hại: thêm một vòng duyệt.
- Nên xem lại: không

### DEC-552 - Chạy thử quy tắc agent: 4 lần trước, trần 25 USD
- Loại: Quy tắc
- Trạng thái: Đã được DEC-555 thay (đợt chạy thử đã xong)
- Chuyện gì: Ngày 23/12 lúc 14:09, bạn chọn chạy thử nhỏ trước khi chạy đủ bài so quy tắc mới và cũ của agent. Nguyên văn nằm trong sdd/records/evidence/stephen-questions-2026-12-23.md.
- Đã quyết: Chạy 4 lần: 2 việc mẫu (ghi sổ tiến độ, và tìm dấu "chỗ làm tạm" trong công cụ kiểm tra), mỗi việc một lần với quy tắc cũ và một lần với quy tắc mới. Trần cứng 25 USD, hoặc phần hạn mức tương đương nếu chạy bằng gói thuê bao. Người điều phối chạy từng lần một; sau mỗi lần, người phân tích cộng chi phí thật. Sau 4 lần, mình báo bạn chi phí đo được và hỏi lại trước khi chạy thêm.
- Rủi ro: tốn đến 25 USD mà chưa có câu trả lời về quy tắc; thêm một câu hỏi cho bạn.
- Nếu muốn đổi: Ghi một DEC mới. Lợi: đổi số lần hoặc trần. Hại: phải hỏi lại.
- Nên xem lại: không

### DEC-553 - Gate 1 duyệt bản sửa đổi v0.38
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bản sửa đổi v0.38 sửa những chỗ văn bản v0.37 mà người xây thấy sai hoặc thiếu: lời trên màn hình khi gửi lại một biểu mẫu đã sửa, cách tính ngân sách cho việc AI đã gửi, thứ tự khoá khi bật bảo trì bằng GOD, đăng nhập không phải chờ, và câu trên màn hình không dùng chữ GOD. Review độc lập chạy qua ba bản. Lần đầu hỏi, câu hỏi quá dài nên công cụ không hiện; câu hỏi bạn đọc là bản rút gọn, bỏ vài chi tiết (chương trình gọi API, "mọi biểu mẫu nhưng hiếm", "không có thay đổi cơ sở dữ liệu mới"); bản dài nằm trong bản kê.
- Đã quyết: Ngày 23/12 lúc 16:16, bạn duyệt Gate 1 trên commit 710a93734 (chế độ một người), nên spec v0.47 và tasks v0.52 có hiệu lực. Không có việc xây mới; các sửa đổi đi vào bốn việc của v0.37 (T-STATE02-08, T-PILOT01-13, T-OWNER01-03, T-GOD03-11).
- Rủi ro: đôi khi một người vừa được trao quyền bị từ chối một lần; bật bảo trì bằng GOD chờ một việc ghi dài, và việc ghi mới chờ phía sau; số PRG và DEC của nhánh này còn tạm cho đến khi nhánh được gộp.
- Nếu muốn đổi: Sửa bằng một DEC mới và một bản sửa đổi sau. Lợi: sửa đúng chỗ bạn thấy chưa hợp. Hại: thêm một vòng duyệt.
- Nên xem lại: không


### DEC-554 - Quang thành chủ sở hữu tổ chức trên GitHub
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (đã quyết, chưa làm xong)
- Chuyện gì: Ngày 23/12 lúc 16:22 bạn viết "add this one as third owner" kèm hình tài khoản quang-luu-cyberskill. Lúc 16:24 bạn trả lời bằng lời của mình: "Chủ sở hữu tổ chức, cùng cấp với Ryan và Justin".
- Đã quyết: Quang thành chủ sở hữu tổ chức cyberskill-official, cùng cấp với Ryan và Justin. Theo cách hiểu của Claude (đã báo bạn): Quang cũng là người duyệt các thay đổi nhạy cảm (quy trình kiểm tra tự động) ở repo cyberos và repo .github, là người thứ tư tính cả bạn. Bạn tự nâng quyền trên GitHub; agent không đổi cài đặt nào của GitHub, chỉ thêm tên Quang vào danh sách người duyệt của repo cyberos. Việc chỉ xong khi đọc lại thấy đúng.
- Rủi ro: chủ sở hữu tổ chức sửa được mọi luật bảo vệ và danh sách được vượt luật, và gộp được PR bằng quyền vượt của tổ chức; nếu tài khoản này bị lộ thì có thêm một đường để đổi quy trình kiểm tra. Quang không mở cổng duyệt nào và không duyệt thay bạn: PR nguy hiểm của agent vẫn cần bạn duyệt.
- Nếu muốn đổi: Ghi một DEC mới và hạ quyền trên GitHub. Lợi: bớt một người giữ quyền cao. Hại: các PR nhạy cảm lại chỉ trông vào bạn, Justin và Ryan.
- Nên xem lại: có, sau lần đọc lại

### DEC-555 - Chạy đủ 70 lần ngay, trần 250 USD
- Loại: Quy tắc
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Sau đợt chạy thử, câu hỏi đầu (16:26) nói sai rằng cả hai bộ quy tắc đều không đạt ở việc khó, và bạn chọn dừng. Câu hỏi sửa lại (16:30) nói đúng: việc dễ thì cả hai đều đạt; việc khó thì quy tắc cũ đạt, quy tắc mới không đạt; mỗi ô chỉ có một lần chạy. Lúc 16:37 bạn trả lời: "Chạy đủ luôn bây giờ đi". Câu trả lời này thay câu trả lời "dừng" dựa trên số liệu sai.
- Đã quyết: Chạy đủ 70 lần mới ngay bây giờ (4 lần chạy thử không tính vào, vì bài chạy đủ cần đủ 7 việc mẫu cố định và thứ tự xáo trộn). Trần cứng 250 USD, tính cả 7,90 USD đã tiêu; ước tính khoảng 140 USD (60 tới 220 USD). Trước khi chạy, một agent mới làm phần việc mẫu T2, T3, T4, T6 và T7. Quy tắc mới vẫn giữ như đã duyệt trong lúc chạy. Kết quả: Đã chạy đủ 70 lần, tốn 95,61 USD tính cả đợt chạy thử. Quy tắc cũ đạt 29 trên 35 lần, quy tắc mới đạt 33 trên 35; khác biệt này có thể là ngẫu nhiên, nên chưa kết luận được quy tắc nào tốt hơn, theo chiều nào cũng vậy. Khác biệt lớn nhất trong bảng là dòng "Not checked:" trong báo cáo (5 trên 5 lần với quy tắc mới, 0 trên 5 với quy tắc cũ, không kiểm định), dòng mà chỉ quy tắc mới yêu cầu; ở việc khó T5 và ở hai cách đếm phụ, quy tắc cũ đạt hơn một lần, và quy tắc cũ tốn ít tiền hơn. Quy tắc mới vẫn giữ, vì đã được duyệt và đang có hiệu lực, và bài chạy thử không cho lý do nào để đổi. Chi tiết trong sdd/records/evidence/agent-rules-trial-2026-12-23.md.
- Rủi ro: tốn đến 250 USD hoặc phần hạn mức gói tương đương; máy bận hơn trong lúc làm SDD; khác biệt dưới khoảng 30 điểm phần trăm vẫn không thấy được.
- Nếu muốn đổi: Ghi một DEC mới để dừng giữa chừng. Lợi: không tốn thêm. Hại: kết quả không đủ để kết luận.
- Nên xem lại: không
### DEC-556 - Bấm lại sau khi trang được đọc lại: sửa hai nút ghi trùng
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (đã quyết, chưa xây xong)
- Chuyện gì: Khi câu trả lời của máy chủ bị mất rồi trang được đọc lại, lần bấm sau là một yêu cầu mới. Có 8 nút gây nhầm: hai nút ghi trùng (lưu cấu hình công cụ ngoài, thêm tài liệu vào ngữ cảnh AI), ba nút có thể ghi việc ngược lại, ba nút có thể báo từ chối dù việc đã xong. Ngày 23/12, trong khoảng 20:19 đến 20:46 (không ghi giờ chính xác), bạn chọn "Sửa hai nút ghi trùng (Recommended)".
- Đã quyết: Máy chủ thấy cấu hình hoặc tài liệu đã có thì trả lời bằng bản đã có và không ghi thêm. Văn bản nêu tên sáu nút còn lại là chấp nhận được. Bản sửa đổi v0.39 ghi văn bản; việc xây mới T-STATE02-09 là một PR nguy hiểm cần bạn duyệt.
- Rủi ro: sáu nút vẫn có thể gây nhầm trong trường hợp hiếm; người dùng sửa bằng một lần bấm hoặc tải lại trang.
- Nếu muốn đổi: Ghi một DEC mới và một bản sửa đổi sau. Lợi: sửa thêm các nút còn lại. Hại: việc lớn hơn vài lần.
- Nên xem lại: không

### DEC-557 - Từ chối ngay thêm hai trường hợp không có quyền
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (đã quyết, chưa xây xong)
- Chuyện gì: Bản v0.38 cho phép từ chối ngay một yêu cầu không có quyền làm việc GOD, theo một danh sách đóng. Khi xây có thêm hai trường hợp: yêu cầu duyệt kèm một việc GOD không còn dùng được (mã đã từ chối ngay), và tài khoản agent có quyền GOD nhưng không có lệnh cho phép của người phụ trách (hiện chờ khoảng 0,8 giây và làm việc ghi khác chờ). Ngày 23/12, trong khoảng 20:19 đến 20:46 (không ghi giờ chính xác), bạn chọn "Thêm cả hai (Recommended)".
- Đã quyết: Danh sách và văn bản nêu thêm hai trường hợp. Trường hợp đầu đã xây; việc xây mới T-OWNER01-04 làm trường hợp thứ hai, là một PR nguy hiểm cần bạn duyệt. Bản sửa đổi v0.39 ghi văn bản.
- Rủi ro: một agent vừa được cấp lệnh cho phép đúng lúc đó có thể bị từ chối một lần và phải thử lại.
- Nếu muốn đổi: Ghi một DEC mới và một bản sửa đổi sau. Lợi: danh sách ngắn hơn. Hại: các việc ghi lại phải chờ một yêu cầu không có quyền.
- Nên xem lại: không

### DEC-558 - Gate 1 duyệt bản sửa đổi v0.39
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bản sửa đổi v0.39 ghi hai câu trả lời của bạn tối 23/12 (DEC-556: hai nút không ghi trùng sau khi trang được đọc lại; DEC-557: từ chối ngay thêm hai trường hợp không có quyền) và quyết định về Quang (DEC-554, đã quyết, chưa kiểm tra lại trên GitHub). Review độc lập chạy qua ba bản, bản cuối 0 lỗi.
- Đã quyết: Ngày 24/12 lúc 00:05, bạn duyệt Gate 1 trên commit 121abaf0d (chế độ một người), nên spec v0.48, plan v0.52 và tasks v0.53 có hiệu lực. Việc xây mới: T-STATE02-09 và T-OWNER01-04, mỗi việc là một PR nguy hiểm cần bạn duyệt.
- Rủi ro: sáu nút vẫn có thể gây nhầm trong trường hợp hiếm; một agent vừa nhận lệnh cho phép có thể bị từ chối một lần; số PRG và DEC của nhánh này còn tạm cho đến khi nhánh được gộp.
- Nếu muốn đổi: Sửa bằng một DEC mới và một bản sửa đổi sau. Lợi: sửa đúng chỗ bạn thấy chưa hợp. Hại: thêm một vòng duyệt.
- Nên xem lại: không

### DEC-559 - Tải lại trang: màn hình chỉ mời bấm lại
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (đã quyết, chưa xây xong)
- Chuyện gì: Khi câu trả lời của máy chủ bị mất, màn hình mời bấm lại hoặc tải lại trang. Tải lại trang làm biểu mẫu quên lần gửi đầu, nên 30 nút có thể ghi bản thứ hai nếu người dùng nhập lại và bấm. Văn bản đã duyệt hứa biểu mẫu giữ mã lần gửi cho tới khi có câu trả lời, nhưng mã chưa làm vậy. Ngày 24/12 lúc 00:05, bạn chọn "Chỉ mời bấm lại (Recommended)".
- Đã quyết: Màn hình chỉ nói "hãy bấm lại", không mời tải lại trang. Văn bản ghi rằng tải lại trang kết thúc lần gửi, và sau khi tải lại thì người dùng xem bản đầu đã có chưa. Bản sửa đổi v0.40 ghi văn bản; việc xây là một câu trên màn hình và phép thử của nó.
- Rủi ro: ai tự tải lại trang rồi bấm vẫn có thể ghi bản thứ hai (nặng nhất: một mục sửa ở lại mãi trong sổ GOD, một việc AI tốn thêm tiền); một lời hứa của văn bản đã duyệt được sửa.
- Nếu muốn đổi: Ghi một DEC mới và một bản sửa đổi sau. Lợi: có thể cho trình duyệt nhớ lần gửi qua tải lại. Hại: đổi cơ chế chung của mọi biểu mẫu.
- Nên xem lại: không

### DEC-560 - Gate 1 duyệt bản sửa đổi v0.40
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bản sửa đổi v0.40 ghi câu trả lời của bạn lúc 00:05 ngày 24/12 về việc tải lại trang (DEC-559). Khi soạn, mình thấy thêm: rời màn hình cũng làm biểu mẫu quên lần gửi đầu, như tải lại trang; câu hỏi Gate 1 nói rõ điều này. Review độc lập chạy qua ba bản, bản cuối 0 lỗi.
- Đã quyết: Ngày 24/12, trong khoảng 00:38 đến 01:21 (không ghi giờ chính xác), bạn duyệt Gate 1 trên commit ce1765208 (chế độ một người), nên spec v0.49 và tasks v0.54 có hiệu lực. Khi câu trả lời của máy chủ bị mất, màn hình chỉ mời bấm lại; các nút mà lần bấm sau có thể là một yêu cầu mới vẫn mời tải lại. Việc xây: T-STATE02-10, một câu trên màn hình, một ghi chú trong mã và phép thử; không đổi cơ sở dữ liệu.
- Rủi ro: ai tải lại trang hoặc rời màn hình rồi bấm lại vẫn có thể ghi bản thứ hai; số PRG và DEC của nhánh này còn tạm cho đến khi nhánh được gộp.
- Nếu muốn đổi: Sửa bằng một DEC mới và một bản sửa đổi sau. Lợi: sửa đúng chỗ bạn thấy chưa hợp. Hại: thêm một vòng duyệt.
- Nên xem lại: không

### DEC-561 - Không giới hạn số lần đoán mã ghép theo địa chỉ mạng
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (văn bản có hiệu lực từ Gate 1 của bản sửa đổi v0.41, DEC-562)
- Chuyện gì: Khi ghép một máy trạm, người dùng nhập một mã dùng một lần, có hạn 10 phút. Tháng 10 bạn chọn để đợt sau làm giới hạn số lần đoán sai theo từng địa chỉ mạng; việc này chưa được làm. Máy chủ không biết chắc địa chỉ mạng của người gửi, và mã đủ dài nên đoán gần như không thể trúng. Ngày 24/12, trước 10:02, bạn chọn "Không làm, ghi rõ lý do (Recommended)".
- Đã quyết: Hệ thống không đếm số lần đoán sai theo địa chỉ mạng. Văn bản ghi lý do. Quyết định này thay câu trả lời tháng 10 và cách xử lý trong đợt dọn lỗi nhỏ ngày 17/12. Câu hỏi không nói rằng phương án còn lại cũng chặn cả mã đúng gửi từ một địa chỉ bị chặn; đó là thêm một điểm hại của phương án bạn không chọn.
- Rủi ro: một kẻ đoán mã từ một địa chỉ không bị làm chậm; chỉ độ dài của mã bảo vệ. Người quản trị có thể thêm giới hạn ở tầng mạng của nơi cài đặt.
- Nếu muốn đổi: Ghi một DEC mới và một bản sửa đổi sau. Lợi: chặn sớm một nguồn đoán nhiều. Hại: thêm việc xây và một cài đặt; mã đúng từ địa chỉ bị chặn cũng bị từ chối.
- Nên xem lại: không

### DEC-562 - Gate 1 duyệt bản sửa đổi v0.41
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bản sửa đổi v0.41 làm văn bản nói đúng điều mã đang làm với các câu trả lời chứa bí mật (mã cho phép của agent, mã ghép máy trạm, mã của lần duyệt ghép dòng lệnh), và ghi câu trả lời của bạn về việc đoán mã ghép (DEC-561). Review độc lập chạy qua năm bản, bản cuối 0 lỗi.
- Đã quyết: Ngày 24/12, lúc 11:22, bạn duyệt Gate 1 trên commit 4458ad526 (chế độ một người), nên spec v0.50 và tasks v0.55 có hiệu lực. Khi câu trả lời bị mất và lần đầu đã được ghi, lần gửi lại không nhận được bí mật: chương trình tạo mã mới, hoặc màn hình bảo người dùng lấy mã mới, hoặc màn hình tự duyệt lại một lần với yêu cầu mới. Không có việc xây; ba mục mở liên quan được đóng.
- Rủi ro: ai mất câu trả lời thì phải lấy mã mới hoặc ghép lại; kẻ đoán mã ghép từ một địa chỉ không bị làm chậm, chỉ độ dài của mã bảo vệ; số PRG và DEC của nhánh này còn tạm cho đến khi nhánh được gộp.
- Nếu muốn đổi: Sửa bằng một DEC mới và một bản sửa đổi sau. Lợi: sửa đúng chỗ bạn thấy chưa hợp. Hại: thêm một vòng duyệt.
- Nên xem lại: không

### DEC-563 - Quy tắc chung thuộc CyberOS, chuyển hiến chương ngay
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (bản sửa đổi v0.42 được duyệt ở DEC-565; việc chuyển xong khi PR của gói và việc xây được gộp)
- Chuyện gì: Mỗi module (SDD, EVOLVE, CHAT) có thể bật hoặc tắt riêng, nhưng hiến chương CyberOS, nơi giữ quy tắc chung, đang nằm trong thư mục của SDD. Ngày 24/12, lúc 11:22, bạn chọn "Cấp CyberOS, chuyển ngay", không phải phương án được đề xuất (chuyển sau bản phát hành đầu).
- Đã quyết: Quy tắc áp dụng cho mọi module thuộc CyberOS; quy tắc của một module thuộc module đó. Hiến chương chuyển ra một thư mục chung ngay, trước khi SDD xong, bằng bản sửa đổi v0.42 và một Gate 1 riêng. Cách chia, theo tin nhắn trước đó gửi bạn (không nằm trong câu hỏi): mọi module dùng hiến chương và phần lõi; cách viết, duyệt và nghiệm thu đặc tả thuộc SDD; vòng kiểm tra và sửa thuộc EVOLVE; tin nhắn thuộc CHAT; quy tắc cho mọi repo của công ty thuộc repo .github. Quyết định này sửa DEC-307 (thư mục riêng chỉ sau bản phát hành) và mở rộng phạm vi "xong SDD" của DEC-407.
- Rủi ro: SDD xong chậm hơn; việc chuyển phải sửa các công cụ kiểm tra và bộ kit.
- Nếu muốn đổi: Chuyển sau bản phát hành đầu. Lợi: SDD không chậm lại. Hại: hiến chương nằm trong thư mục SDD lâu hơn, và EVOLVE, CHAT có thể bắt đầu trước khi chuyển.
- Nên xem lại: không

### DEC-564 - Hiến chương đặt tại docs/constitution.md
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (văn bản có hiệu lực từ Gate 1 của bản sửa đổi v0.42, DEC-565; việc xây còn lại)
- Chuyện gì: Sau DEC-563, cần chọn thư mục mới cho hiến chương. Ngày 24/12, lúc 11:35, bạn chọn "Thư mục docs có sẵn (Recommended)".
- Đã quyết: Hiến chương chuyển nguyên văn sang docs/constitution.md, cạnh các bản baseline của sản phẩm. Mã CONST-SDD-001 và phiên bản 0.16 giữ nguyên. Không có thay đổi nào trong .github.
- Rủi ro: tên docs không nói rõ đây là quy tắc bắt buộc; hiến chương nằm chung với hướng dẫn và ghi chú phát hành.
- Nếu muốn đổi: Chuyển sang một thư mục mới riêng ở gốc repo. Lợi: tên nói rõ đây là quy tắc chung. Hại: phải đổi cấu hình kiểm tra trước và chuyển thêm một lần.
- Nên xem lại: không

### DEC-565 - Gate 1 duyệt bản sửa đổi v0.42
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bản sửa đổi v0.42 chuyển hiến chương CyberOS, nguyên văn, từ thư mục của SDD sang docs/constitution.md (DEC-563, DEC-564), và thêm gói việc SDD-CONST-01. Review độc lập chạy qua bốn lượt, lượt cuối 0 lỗi.
- Đã quyết: Ngày 24/12, khoảng 13:45 đến 13:52, bạn duyệt Gate 1 trên commit a5f7a0e81 (chế độ một người), nên tasks v0.56 và đoạn mới của ADR-006 có hiệu lực. Nội dung hiến chương, mã CONST-SDD-001 và phiên bản 0.16 không đổi; mọi thay đổi sau này trong hiến chương vẫn cần bạn duyệt. Việc còn lại: sửa bốn chỗ còn đọc chỗ cũ, trong cùng một PR với gói.
- Rủi ro: hộp duyệt của ứng dụng chỉ nhận ra hiến chương ở chỗ cũ, nên với dự án để hiến chương ở chỗ khác, yêu cầu đổi hiến chương có thể đến người duyệt của dự án (mục mở inbox-constitution-path); số PRG và DEC của nhánh này còn tạm cho đến khi nhánh được gộp.
- Nếu muốn đổi: Sửa bằng một DEC mới và một bản sửa đổi sau. Lợi: sửa đúng chỗ bạn thấy chưa hợp. Hại: thêm một vòng duyệt.
- Nên xem lại: không

### DEC-566 - Hết mọi lỗi nhỏ trong repo trước mỗi Gate 2
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Repo còn nhiều lỗi nhỏ cũ không thuộc gói nào đang chờ Gate 2. Với gói runner, bạn đã cho chỉ sửa lỗi của chính gói (DEC-537). Ngày 24/12, lúc 14:38, bạn chọn "Hết mọi lỗi trong repo", không phải phương án được đề xuất (chỉ lỗi của chính gói).
- Đã quyết: Luật cũ giữ nguyên: trước mỗi Gate 2 của các gói còn lại, mọi lỗi nhỏ đang mở trong repo phải đóng. Ngoại lệ của DEC-537 chỉ dành cho gói runner. Đợt sửa lỗi nhỏ phải xong trước câu hỏi Gate 2 kế tiếp, không chờ tới bản phát hành thử.
- Rủi ro: các Gate 2 còn lại chờ đợt sửa lỗi nhỏ, kể cả lỗi không liên quan tới gói.
- Nếu muốn đổi: Mỗi gói chỉ cần hết lỗi của chính nó. Lợi: gói nào xong thì xin Gate 2 ngay. Hại: lúc duyệt repo vẫn còn lỗi cũ, và các lỗi đó dồn lại trước bản phát hành.
- Nên xem lại: không

### DEC-567 - Làm ngay các việc GitHub của bạn trong SDD-MERGE-01
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (từng việc chờ bạn làm và được đọc lại)
- Chuyện gì: Còn một số việc chỉ bạn làm được trên GitHub: bật tự động merge, đổi tên nhánh chính thành main, thêm quy tắc cho repo .github, rồi trả lại cho agent quyền sửa workflow. Ngày 24/12, lúc 14:38, bạn chọn "Làm ngay", không phải phương án được đề xuất (sau các Gate 2).
- Đã quyết: Bạn làm các việc này ngay, song song với việc xây. Thứ tự, dòng quyết định trước và dòng đọc lại sau mỗi việc vẫn như tasks.md và DEC-122. Analyst đưa bạn danh sách từng bước, kèm việc kiểm tra trước, việc đọc lại sau, cách hoàn tác và thời điểm an toàn nhất để đổi tên nhánh.
- Rủi ro: bạn có nhiều việc cùng lúc; sau khi đổi tên nhánh và dọn tên cũ, các nhánh đang xây phải cập nhật lại.
- Nếu muốn đổi: Làm sau các Gate 2. Lợi: bạn chỉ tập trung vào Gate 2. Hại: bạn vẫn phải tự commit mỗi thay đổi workflow lâu hơn.
- Nên xem lại: không

### DEC-568 - Bật tự động merge
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (bạn đã bật; đã đọc lại ngày 25/12, PRG-4820)
- Chuyện gì: Theo câu trả lời "Làm ngay" (DEC-567), bạn bật "Allow auto-merge" của repo cyberos. Đây là dòng quyết định trước khi bạn làm.
- Đã quyết: Một PR thường của agent tự merge khi các kiểm tra đạt. PR nguy hiểm vẫn cần bạn duyệt. Các việc khác của bạn đã có dòng quyết định: DEC-490, DEC-500, DEC-503 Q31 và DEC-453.
- Rủi ro: PR thường merge mà bạn không thấy trước; kiểm tra tự động là hàng rào duy nhất.
- Nếu muốn đổi: Tắt lại. Lợi: bạn thấy mọi PR. Hại: agent phải chờ bạn hoặc tự merge từng PR.
- Nên xem lại: không

### DEC-569 - Thêm main vào quy tắc bảo vệ nhánh trước khi đổi tên
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (bạn đã thêm main; đã đọc lại ngày 25/12, PRG-4821)
- Chuyện gì: Văn bản đã duyệt nói bạn sửa quy tắc bảo vệ nhánh sau khi đổi tên. Hồ sơ không cho biết GitHub có tự đổi tên nhánh trong quy tắc hay không.
- Đã quyết: Bạn thêm tên main vào quy tắc trước khi đổi tên, và giữ tên cũ. Đây là một chỗ làm khác thứ tự đã duyệt, có ghi lý do.
- Rủi ro: không có; trước khi đổi tên, chưa có nhánh main nên quy tắc chưa có tác dụng.
- Nếu muốn đổi: Làm đúng thứ tự cũ. Lợi: theo đúng văn bản. Hại: có thể có một lúc nhánh main không được bảo vệ.
- Nên xem lại: không

### DEC-570 - Sửa cấu hình Dependabot sau khi đổi tên cũng được
- Loại: Kỹ thuật nội bộ
- Trạng thái: Còn hiệu lực (chờ PR)
- Chuyện gì: Cấu hình Dependabot ghi tên nhánh cũ. Việc bỏ dòng đó có thể vào PR đầu tiên sau khi đổi tên.
- Đã quyết: Trong lúc chờ, chỉ lần chạy hằng tuần kế tiếp của Dependabot hỏng và không mở PR. Cập nhật bảo mật vẫn chạy.
- Rủi ro: chậm một tuần các bản cập nhật thư viện thường.
- Nếu muốn đổi: Sửa trước khi đổi tên. Lợi: không có lần chạy hỏng. Hại: thêm một PR phải merge trước khi bạn đổi tên.
- Nên xem lại: không

### DEC-571 - Staging dùng khóa thử và giấy phép thử
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bảy gói còn lại cần chạy thử trên staging trước Gate 2, nhưng DEC-513 chặn mọi lần đưa phần giấy phép lên staging. Bộ test trên staging tự cài một khóa thử và một giấy phép thử.
- Đã quyết: Ngày 24/12, khoảng 15:25, bạn đồng ý theo thứ tự được gợi ý. Staging được nhận phần giấy phép, chỉ với khóa thử và giấy phép thử của bộ test. Khóa thử không bao giờ vào bản cài đặt hay bản phát hành. Môi trường thật và cài đặt của khách vẫn chờ công cụ cấp giấy phép. Mỗi lần đưa lên staging theo DEC-464.
- Rủi ro: staging giữ mãi khóa thử và giấy phép thử (không xóa được); khi có khóa thật, bộ test phải sửa một lần.
- Nếu muốn đổi: Giữ DEC-513 như cũ. Lợi: staging không có dữ liệu thử. Hại: không chạy thử được, nên các Gate 2 chờ hoặc đi không có staging.
- Nên xem lại: không

### DEC-572 - Thứ tự làm phần giấy phép, không làm module LICENSE
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bạn hỏi có nên làm module LICENSE cho CyberOS. Phần kiểm tra giấy phép đã có trong lõi; phần cấp giấy phép thuộc phía CyberSkill.
- Đã quyết: Không làm module LICENSE. Thứ tự: bây giờ dùng giấy phép thử trên staging; trước bản phát hành đầu tiên có giấy phép: một repo riêng tư, khóa thật và công cụ ký nhỏ nhất; khi có khách trả tiền: máy chủ tự gia hạn, quản lý khách và thanh toán. Máy chủ tự gia hạn được tách khỏi việc trước bản phát hành; người vận hành cài từng giấy phép bằng tay.
- Rủi ro: cho tới khi có máy chủ tự gia hạn, mỗi giấy phép mới phải được cài bằng tay.
- Nếu muốn đổi: Làm cả máy chủ tự gia hạn trước bản phát hành đầu tiên. Lợi: khách không phải cài giấy phép bằng tay. Hại: thêm việc trước khi bán được.
- Nên xem lại: không

### DEC-573 - Yêu cầu đã từ chối đổi thành "đã duyệt" khi việc được duyệt sau
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (bản sửa đổi v0.43 được duyệt ở DEC-579; chờ việc xây)
- Chuyện gì: Một agent xin bạn duyệt một việc, ví dụ một bản sửa đổi. Nếu bạn từ chối yêu cầu trong hộp duyệt rồi sau đó tự duyệt chính việc đó ở màn hình khác, yêu cầu vẫn ghi "đã từ chối" mãi, nên agent hiểu sai.
- Đã quyết: Ngày 24/12, lúc 17:56, bạn chọn "Chuyển thành "đã duyệt"" (phương án được đề xuất). Khi việc được duyệt sau đó, yêu cầu đổi theo kết quả thật. Lịch sử vẫn giữ lần từ chối.
- Rủi ro: một yêu cầu đã từ chối có thể đổi trạng thái về sau.
- Nếu muốn đổi: Giữ "đã từ chối" và ghi thêm trạng thái thật bên cạnh. Lợi: quyết định cũ không bao giờ đổi. Hại: phải đọc hai trạng thái; agent chỉ đọc trạng thái đầu vẫn hiểu sai.
- Nên xem lại: không

### DEC-574 - Chỉ người đã đăng nhập mới gửi ghi chú góp ý
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (bản sửa đổi v0.43 được duyệt ở DEC-579; chờ việc xây)
- Chuyện gì: Ghi chú góp ý được gửi ra ngoài hệ thống tới nơi làm ra module. Một công cụ hoặc agent mà thành viên cho phép làm việc thay cũng gửi được, và hồ sơ ghi là chính thành viên đó gửi, dù có thể chưa ai đọc nội dung.
- Đã quyết: Ngày 24/12, lúc 17:56, bạn chọn "Chỉ người đã đăng nhập" (phương án được đề xuất). Agent vẫn soạn và xem trước được, nhưng người đó phải tự bấm gửi trên trang web.
- Rủi ro: người quen làm qua công cụ trên máy phải mở trang web để gửi.
- Nếu muốn đổi: Cho agent gửi, hồ sơ ghi rằng ghi chú đi qua agent. Lợi: không đổi cách làm việc. Hại: nội dung có thể rời khỏi hệ thống mà chưa người nào đọc.
- Nên xem lại: không

### DEC-575 - Cho phép trước việc đẩy lên staging tới hết SDD
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (DEC-724: tới lần nghiệm thu cuối của bản đầu, gồm CHAT)
- Chuyện gì: DEC-464 cho phép trước mọi lần đẩy thay đổi cơ sở dữ liệu lên staging "cho tới Gate 2", với bốn điều kiện. Gate 2 đầu tiên đã qua, nên chưa rõ lời cho phép còn hiệu lực không.
- Đã quyết: Ngày 24/12, lúc 17:56, bạn chọn "Còn hiệu lực tới hết SDD" (phương án được đề xuất). Lời cho phép áp dụng tới Gate 2 cuối cùng của SDD, giữ nguyên bốn điều kiện. Production vẫn cần lời của bạn mỗi lần.
- Rủi ro: bạn chỉ biết sau khi staging đã thay đổi.
- Nếu muốn đổi: Hỏi bạn từng lần. Lợi: bạn quyết trước mọi thay đổi. Hại: mỗi phần còn lại phải chờ bạn trả lời.
- Nên xem lại: không

### DEC-576 - Chia test ứng dụng ra bốn máy
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (văn bản đã duyệt ở bản sửa đổi v0.43, DEC-579; còn bản chép sang repo .github)
- Chuyện gì: Test ứng dụng trên GitHub chạy trên một máy, giới hạn 15 phút. PR #736 bị dừng hai lần vì chạm giới hạn này, dù code không sai.
- Đã quyết: Ngày 25/12, lúc 02:41, bạn chọn "Chia bốn máy" (phương án được đề xuất). File test dài nhất chạy riêng một máy, các file còn lại chia ba máy, rồi một bước gộp kết quả thành một báo cáo. Quyết định này thay câu "chưa chia máy" của DEC-182. Bạn commit thay đổi workflow trong PR đầu tiên sau khi đổi tên nhánh, và chép bản mới sang repo .github.
- Rủi ro: dùng nhiều máy cùng lúc hơn; cho tới khi bạn chép bản mới sang repo .github, quy tắc ở đó vẫn chạy bản cũ, dừng ở 15 phút.
- Nếu muốn đổi: Giữ một máy, 25 phút. Lợi: thay đổi nhỏ nhất. Hại: mỗi PR vẫn chờ lâu, và giới hạn sẽ lại tới khi số test tăng.
- Nên xem lại: không

### DEC-577 - Cảnh báo tổ chức đặt đầy đủ trong cyberos
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (cảnh báo chỉ chạy khi cyberos là riêng tư; văn bản đã duyệt ở bản sửa đổi v0.43, DEC-579)
- Chuyện gì: CyberOS cần một cảnh báo tự động khi cài đặt bảo vệ của tổ chức trên GitHub bị đổi. Repo cyberos đang công khai, nên ai cũng đọc được cảnh báo đặt ở đó.
- Đã quyết: Ngày 25/12, lúc 02:41, bạn viết: "lưu vào cyberos đầy đủ, tôi sẽ chuyển nó về private sau". Cách làm: workflow được xây đầy đủ trong cyberos, nhưng khi repo còn công khai, nó không đọc, không ghi và không tải lên gì; nó hỏi GitHub repo có riêng tư không trước tiên. Nếu repo công khai, lần chạy kết thúc bình thường với một dòng ghi chú, không đọc gì; nếu không hỏi được, lần chạy báo lỗi. Cảnh báo bắt đầu chạy khi repo riêng tư, và việc đó phải xong trước khi cấp quyền GOD.
- Rủi ro: cho tới khi repo riêng tư, không có cảnh báo nào; việc chuyển repo về riêng tư có thể làm hỏng những thứ đang dựa vào việc repo công khai (danh sách cần kiểm tra trước); nếu sau này repo công khai lại, các cảnh báo cũ (tên thành viên, repo riêng, tên khách hàng) sẽ lộ, nên phải xoá hoặc chuyển chúng trước.
- Nếu muốn đổi: Tạo một repo riêng tư mới cho cảnh báo. Lợi: cảnh báo chạy ngay. Hại: thêm một repo và một khóa đọc.
- Nên xem lại: có

### DEC-578 - Quyền GOD không gửi ghi chú góp ý
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-809 (với người giữ GOD; giữ nguyên với AI giữ GOD); DEC-835 (bỏ việc hủy khôi phục chủ trong ứng dụng)
- Chuyện gì: Ghi chú góp ý là văn bản đi từ hệ thống của khách hàng ra ngoài. Câu hỏi: quyền GOD (AI làm thay bạn, có lúc không ai đọc trước) có được gửi ghi chú không.
- Đã quyết: Ngày 25/12, lúc 02:41, bạn chọn "Không cho gửi" (phương án được đề xuất). Việc gửi ghi chú là ngoại lệ thứ ba nằm ngoài quyền GOD, sau giấy phép và việc huỷ một yêu cầu khôi phục chủ sở hữu. Người có quyền GOD vẫn tự gửi khi đã đăng nhập. Một câu trong hiến chương (C-32) đổi theo, và bạn thấy câu cũ và câu mới khi duyệt v0.43.
- Rủi ro: không có ghi chú nào được gửi tự động.
- Nếu muốn đổi: Cho gửi khi có người đã đăng nhập duyệt từng lần. Lợi: quyền GOD vẫn gửi được. Hại: thêm văn bản, thêm một vòng review, và nội dung ghi chú nằm mãi trong hồ sơ GOD.
- Nên xem lại: không

### DEC-579 - Gate 1 duyệt bản sửa đổi v0.43
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bản sửa đổi v0.43 ghi các câu trả lời của bạn (DEC-573, DEC-574, DEC-576, DEC-577, DEC-578) thành văn bản và sửa văn bản cho khớp với mã, cho các gói SDD còn lại trước Gate 2. Review độc lập chạy nhiều lượt, lượt cuối 0 lỗi.
- Đã quyết: Ngày 25/12, lúc 09:19, bạn duyệt Gate 1 trên commit 9fa80c43e (chế độ một người). Spec v0.51, plan v0.53, tasks v0.57 và bảy ADR có hiệu lực. Cách làm của cảnh báo tổ chức trong văn bản thay cách hiểu cũ ở DEC-577: khi repo công khai, lần chạy kết thúc bình thường với một dòng ghi chú.
- Rủi ro: việc xây sau đó đổi cơ sở dữ liệu; nhánh ghi chú góp ý phải sửa để khớp văn bản.
- Nếu muốn đổi: Sửa bằng một DEC mới và một bản sửa đổi sau. Lợi: sửa đúng chỗ bạn thấy chưa hợp. Hại: thêm một vòng duyệt.
- Nên xem lại: không

### DEC-580 - Thông qua hiến chương v0.17
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Hiến chương v0.17 chỉ đổi một câu của C-32: việc gửi ghi chú góp ý là ngoại lệ thứ ba nằm ngoài quyền GOD.
- Đã quyết: Ngày 25/12, lúc 09:19, khi duyệt Gate 1 của bản sửa đổi v0.43, bạn thông qua hiến chương v0.17. Nó có hiệu lực khi PR mang quyết định này được gộp.
- Rủi ro: mốc chuẩn sản phẩm đã chấp nhận (D-082) vẫn ghi hai ngoại lệ cho tới lần cập nhật mốc sau.
- Nếu muốn đổi: Một bản hiến chương mới. Lợi: đổi đúng câu bạn muốn. Hại: thêm một lần duyệt.
- Nên xem lại: không

### DEC-581 - Người chịu trách nhiệm cho việc của một AI giữ quyền GOD
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (bản sửa đổi v0.44 được duyệt ở DEC-585; chờ việc xây)
- Chuyện gì: Một AI giữ quyền GOD có thể cấp quyền cho một AI khác, và AI thứ hai tự làm việc khi không có ai theo dõi. Hồ sơ đang ghi tên AI thứ nhất là người chịu trách nhiệm.
- Đã quyết: Ngày 25/12, lúc 09:26, bạn chọn "Người đã duyệt cấp quyền" (phương án được đề xuất): hồ sơ luôn ghi tên một người thật.
- Rủi ro: một người có thể chịu trách nhiệm cho một AI mà họ không trực tiếp cấp quyền.
- Nếu muốn đổi: Giữ tên AI đã cấp quyền. Lợi: không sửa mã. Hại: hồ sơ có thể ghi một AI không còn dùng.
- Nên xem lại: không

### DEC-582 - Gate 2 của gói GOD-02 sau khi có hai cảnh báo
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (bản sửa đổi v0.44 được duyệt ở DEC-585; chờ việc xây)
- Chuyện gì: Gói GOD-02 cần hai lời cảnh báo (việc có thể khóa bạn khỏi hệ thống, việc có thể xóa một phần lịch sử), do một việc của gói GOD-03 làm.
- Đã quyết: Ngày 25/12, lúc 09:26, bạn chọn "Sau khi có hai cảnh báo" (phương án được đề xuất).
- Rủi ro: GOD-02 chờ thêm một việc của GOD-03.
- Nếu muốn đổi: Duyệt ngay và ghi rõ phần thiếu. Lợi: sớm hơn. Hại: duyệt khi chưa có cảnh báo.
- Nên xem lại: không

### DEC-583 - Email ngắn khi AI tự dùng quyền GOD
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (bản sửa đổi v0.44 được duyệt ở DEC-585; chờ việc xây)
- Chuyện gì: Một AI có thể tự dùng quyền GOD lúc không có ai theo dõi; hiện không ai được báo.
- Đã quyết: Ngày 25/12, lúc 09:26, bạn chọn "Gửi email ngắn" (phương án được đề xuất): người chịu trách nhiệm và bạn nhận số việc và đường dẫn tới trang GOD.
- Rủi ro: người đã tắt email thông báo không nhận; khi tắt module SDD thì không có email. Phần thêm của chúng tôi: cứ 15 phút, phần kiểm tra sức khỏe báo cho người vận hành số việc AI tự làm bằng quyền GOD, dù email ở trạng thái nào.
- Nếu muốn đổi: Chỉ hiện số đếm trong ứng dụng. Lợi: không có gì ra ngoài. Hại: chỉ biết khi mở ứng dụng.
- Nên xem lại: không

### DEC-584 - Ngừng quyền bằng GOD thì kết thúc tất cả
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (bản sửa đổi v0.44 được duyệt ở DEC-585; chờ việc xây)
- Chuyện gì: Khi quyền GOD ngừng quyền truy cập của một người hoặc một AI, chỗ trong dự án, thiết bị và khóa AI của họ vẫn còn.
- Đã quyết: Ngày 25/12, lúc 09:26, bạn chọn "Kết thúc tất cả" (phương án được đề xuất): giống cách ngừng thông thường.
- Rủi ro: nếu ngừng nhầm, phải thêm lại vào dự án, ghép lại thiết bị và nhập lại khóa AI.
- Nếu muốn đổi: Chỉ kết thúc quyền GOD. Lợi: sửa nhầm nhanh. Hại: người được nhận lại có ngay quyền cũ mà không ai duyệt lại.
- Nên xem lại: không

### Chi tiêu AI và runner

Runner là máy chạy việc AI cho một tài khoản agent. Mỗi runner có hạn mức chi tiêu theo ngày và theo tháng, và có nút dừng.

#### Q3. Các lý do runner bị từ chối

Chỉ là cách ghi, không đổi hành vi.

Chuyện gì: hệ thống đã có bảy lý do mới để từ chối runner (bị dừng, chưa đặt hạn mức, hết hạn mức, hết ngân sách chung, và các lý do khác). Văn bản chưa liệt kê chúng.

Đã chọn: văn bản liệt kê bảy lý do và thứ tự kiểm tra. Hệ thống giữ nguyên.

Nếu muốn đổi: B coi hai lý do là "sự thật" mà không ai được bỏ qua. Lợi: chặt hơn. Hại: phải sửa code và sửa baseline. C gộp bớt lý do. Lợi: ít mã hơn. Hại: người xem không biết lý do thật.

#### Q4. Giới hạn của một báo cáo chi tiêu

Chuyện gì: runner tự báo số tiền đã tiêu. Một runner lỗi hoặc bị đánh cắp có thể báo một số rất lớn và làm hết ngân sách AI chung của cả công ty.

Đã chọn: một báo cáo lớn hơn hạn mức ngày của runner thì không tính và bị từ chối. Khi runner bị dừng, chưa có hạn mức hoặc đã hết hạn mức, báo cáo cũng không tính. S thấy các báo cáo bị từ chối trên màn hình runner. Bạn đã xác nhận đây là cách đọc baseline v0.9, không cần sửa baseline.

Nếu muốn đổi: B tính mọi báo cáo. Lợi: số liệu đầy đủ. Hại: một báo cáo sai có thể dừng mọi việc AI cả tháng. C giữ giới hạn nhưng ghi thêm vào baseline. Lợi: rõ ràng hơn. Hại: thêm một vòng duyệt baseline.

#### Q5a. Báo cáo chi tiêu của runner đang bị từ chối

Chuyện gì: runner bị dừng hoặc hết hạn mức vẫn có thể đã tiêu tiền trước đó và cần báo lại.

Đã chọn: hệ thống luôn nhận báo cáo và ghi lại, nhưng không tính khi runner đang bị từ chối. S vẫn thấy số tiền đã tiêu. Hệ thống giữ nguyên như đã xây.

Nếu muốn đổi: B vẫn tính khi runner bị dừng. Lợi: số liệu đủ. Hại: thông tin đăng nhập của runner đã dừng vẫn tiêu hết hạn mức. C từ chối hẳn. Lợi: đơn giản. Hại: S không thấy khoản tiền đã tiêu sau khi dừng.

#### Q5b. Runner xin thêm hạn mức khi đã hết

Chuyện gì: runner hết hạn mức thì mọi việc ghi đều bị từ chối, kể cả yêu cầu xin thêm tiền.

Đã chọn: khi hết hạn mức hoặc hết ngân sách chung, runner vẫn gửi được yêu cầu xin thêm tiền cho chính nó. Khi bị dừng bằng nút dừng thì không. Mọi yêu cầu khác vẫn bị từ chối. Cần sửa code nhỏ.

Nếu muốn đổi: B cho mọi loại yêu cầu, kể cả khi bị dừng. Lợi: linh hoạt. Hại: runner đã dừng vẫn làm đầy hộp thư. C không cho. Lợi: giữ nguyên code. Hại: một người phải tự gửi yêu cầu thay runner.

#### Q6. Quyền GOD và các quy tắc của runner

Chuyện gì: người có quyền GOD có thể bỏ qua quy tắc. Cần nói rõ GOD gỡ chặn runner bằng cách nào.

Đã chọn: GOD gỡ chặn runner bằng cách đổi trạng thái của runner (bỏ dừng, đặt hạn mức, duyệt yêu cầu tiền) hoặc đổi ngân sách chung. Không có cách tắt bước kiểm tra của runner. Hệ thống giữ nguyên. Bạn đã xác nhận cách này hợp với "mọi quy tắc" của D-082.

Nếu muốn đổi: B cho GOD tắt bước kiểm tra cho từng lần gọi. Lợi: nhanh hơn. Hại: thêm code ở mỗi lần gọi, khó kiểm soát. C ghi thêm vào baseline. Hại: thêm một vòng duyệt baseline.

### Quyền GOD và owner

GOD là quyền cao nhất. S là owner của tổ chức. Mỗi hành động GOD có người đề xuất (holder) và người duyệt (approver), và được ghi vào sổ GOD.

#### Q7. Hai hành động trên chính đường duyệt GOD

Chuyện gì: hai việc là duyệt một hành động GOD và tạo token chỉ đạo. Thường chúng chỉ làm được trong phiên trình duyệt. Quy tắc cho phép một hành động GOD đã duyệt gỡ giới hạn này, nhưng chưa nói hành động đó được chỉ ra thế nào.

Đã chọn: lời gọi phải nêu đúng hành động GOD đã duyệt. Hành động đó chỉ dùng được một lần, cho đúng người, đúng việc. Cần sửa code.

Nếu muốn đổi: B và C cấm hẳn hoặc đổi cách làm. Lợi: đơn giản hơn. Hại: trái với baseline và phải sửa baseline.

#### Q7, câu phụ: mã của thiết bị đã ghép

Chuyện gì: một thiết bị đã ghép (CLI hoặc MCP) không bao giờ có quyền GOD. Hệ thống có một mã cho việc này, nhưng không hành động nào cần bỏ qua mã đó.

Đã chọn: bỏ mã đó khỏi danh sách quy tắc được bỏ qua. Thiết bị đã ghép vẫn không có quyền GOD. Cần sửa code nhỏ.

Nếu muốn đổi: giữ mã trong danh sách. Lợi: không sửa code. Hại: danh sách có một mã mà không hành động nào dùng.

#### Q7, câu phụ: người không phải thành viên đọc dự án

Chỉ là cách ghi, không đổi hành vi.

Chuyện gì: một người không phải thành viên thì không đọc được dự án. Cần giữ hay bỏ quy tắc này cho hành động GOD.

Đã chọn: giữ như một quy tắc bình thường mà GOD bỏ qua được bằng một hành động đọc. Bạn đã xác nhận cách đọc đề xuất 12 của baseline v0.11.

Nếu muốn đổi: bỏ quy tắc. Hại: phải sửa code đọc.

#### Q17. Override của dự án khác

Chỉ là cách ghi, không đổi hành vi.

Chuyện gì: override là một ngoại lệ được duyệt cho một dự án. Một override của dự án khác không dùng được ở dự án này.

Đã chọn: đây là một sự thật, không phải quy tắc, nên GOD cũng không bỏ qua được. Đúng với quyết định trước (DEC-436).

Nếu muốn đổi: cho GOD bỏ qua. Hại: cần một quyết định mới trái với DEC-436.

#### Q18. Khi nào owner được hủy việc khôi phục owner

Chuyện gì: khi owner mất quyền truy cập, công ty có thể bắt đầu khôi phục owner. Owner hiện tại được hủy việc đó, trừ khi owner này có vai trò nhờ một hành động GOD. Việc chuyển giao owner cũng kết thúc việc khôi phục.

Đã chọn: hệ thống đếm từ lần khôi phục hoặc lần lập owner đầu tiên gần nhất. Nếu từ đó có hành động GOD thay đổi vai trò owner (không tính việc chỉ đọc), owner không được hủy. Việc chuyển giao không kết thúc việc khôi phục khi chuyển giao do GOD làm, hoặc sau một hành động GOD như vậy. Bạn đã xác nhận đây là quy tắc mới và cách đọc D-082. Cần sửa code.

Nếu muốn đổi: B giữ như đã xây. Lợi: không sửa code. Hại: một hành động chỉ đọc cũng chặn owner hủy, và một số trường hợp bị chặn sai.

#### Q21. Người có quyền GOD và có phần trong việc cần duyệt

Chuyện gì: người làm một việc không được tự duyệt việc đó. Quy tắc này cũng áp dụng cho người có quyền GOD.

Đã chọn: người có quyền GOD có phần trong việc thì bị từ chối như S. Trong dự án một người, một review độc lập thay thế được, nhưng chỉ khi người review không phải approver và không phải người có quyền GOD đó. Cần sửa code.

Nếu muốn đổi: A giữ như đã xây, review độc lập không thay thế được. Hại: dự án một người bị kẹt. C dùng một mã riêng. Hại: thêm mã. D không kiểm tra. Hại: trái nguyên tắc C-11.

#### Q22. Địa chỉ email của owner cần khôi phục đang ở tài khoản khác

Chuyện gì: việc khôi phục owner nêu một địa chỉ email. Một tài khoản khác có thể đang giữ địa chỉ đó. Khi đó người được khôi phục không đăng nhập được.

Đã chọn: trong cùng một bước khôi phục, hệ thống chuyển địa chỉ đó khỏi tài khoản kia, sang địa chỉ đăng nhập riêng của tài khoản kia, hoặc sang một địa chỉ không nhận thư. Hệ thống ghi một quyết định cho việc chuyển này, và GOD không sửa được quyết định đó. Tài khoản đăng nhập bằng chính địa chỉ đó thì không bị chuyển. Cần sửa code.

Nếu muốn đổi: B bỏ việc chuyển. Hại: trái quy tắc khôi phục. C giữ như đã xây. Hại: có bốn lỗi đã biết. D không chuyển tài khoản kia mà cho owner một địa chỉ tạm. Hại: owner không có địa chỉ thật để nhận thư.

#### Q23. Chuyển giao owner bằng hành động GOD

Chuyện gì: owner cũ có thể giữ quyền GOD sau khi chuyển giao. Cần nói ai là người cấp quyền đó khi việc chuyển giao do GOD làm. Cũng cần chặn các hành động GOD khác tự thêm bản ghi chuyển giao.

Đã chọn: owner cũ được ghi là người cấp. Chỉ hành động chuyển giao mới được thêm bản ghi chuyển giao. Cần sửa code nhỏ.

Nếu muốn đổi: B ghi người có quyền GOD là người cấp. Hại: sổ ghi sai nguồn gốc của quyền.

#### Q24. Ai được ghi là người duyệt

Chuyện gì: một hành động GOD có thể cấp, thu hồi hoặc sửa nhiều thứ. Mỗi việc có một dòng trong sổ GOD. Hiện tại dòng đó ghi người đề xuất là người duyệt.

Đã chọn: mọi dòng ghi đúng người đã duyệt hành động. Khi một agent làm việc, sổ ghi người chỉ đạo agent hoặc S, không ghi agent. Cần sửa code.

Nếu muốn đổi: B giữ người đề xuất. Lợi: ít code hơn. Hại: sổ có thể ghi một agent là người duyệt, mà quy tắc không cho agent duyệt.

### Thiết bị và đăng nhập

#### Q2. Các yêu cầu không đi qua cơ chế chung

Chỉ là cách ghi, không đổi hành vi.

Chuyện gì: hầu hết nút bấm đi qua một cơ chế chung chống bấm hai lần. Hai việc không đi qua: tải tệp lên kho và nút đăng xuất dự phòng cho trình duyệt không chạy script.

Đã chọn: văn bản nêu tên hai ngoại lệ này. Hệ thống giữ nguyên.

Nếu muốn đổi: B đưa việc tải tệp qua cơ chế chung. Hại: không có lợi thêm. C bỏ nút dự phòng. Hại: trình duyệt không chạy script không đăng xuất được.

#### Q8. Các bước ghép thiết bị

Chỉ là cách ghi, không đổi hành vi.

Chuyện gì: ghép thiết bị có bốn bước. Hai bước không có người thực hiện cụ thể, nên GOD không thể làm thay.

Đã chọn: chỉ hai bước có người thực hiện là việc GOD làm được. Hai bước còn lại giữ các kiểm tra của chúng.

Nếu muốn đổi: B thêm người thực hiện cho cả bốn bước. Hại: đổi thiết kế ghép thiết bị.

#### Q9. Cách đọc danh sách thiết bị

Chỉ là cách ghi, không đổi hành vi.

Chuyện gì: danh sách thiết bị được đọc qua các hàm riêng. Kế hoạch chưa nêu tên chúng.

Đã chọn: kế hoạch và task nêu tên chúng.

Nếu muốn đổi: B không ghi. Hại: một mục mở chặn bước nghiệm thu của gói CH-01.

#### Q10. Thiết bị tự thu hồi

Chuyện gì: lệnh đăng xuất của CLI thu hồi thông tin đăng nhập của chính nó.

Đã chọn: một thiết bị chỉ thu hồi được chính nó. Thu hồi thiết bị khác vẫn phải làm trong phiên trình duyệt. GOD không bỏ qua được giới hạn này.

Nếu muốn đổi: B cho GOD bỏ qua. Hại: một thiết bị có thể thu hồi các thiết bị khác của người đó. C chỉ cho thu hồi trong trình duyệt. Hại: thông tin bị sao chép vẫn còn hiệu lực sau khi đăng xuất.

### Giấy phép module

#### Q15. Các tệp của task thông báo hết hạn giấy phép

Chỉ là cách ghi, không đổi hành vi.

Chuyện gì: task này còn hai phần chưa làm: dòng email thông báo và phần cài đặt.

Đã chọn: thêm các tệp đó vào task. Nhóm làm task xây hai phần này.

Nếu muốn đổi: B tạo task mới. Hại: thêm một task. C bỏ hai phần. Hại: S chỉ thấy thông báo ở tab Modules.

#### Q16. Ghi nhật ký xuất dữ liệu khi giấy phép đã hết

Chỉ là cách ghi, không đổi hành vi.

Chuyện gì: khi giấy phép hết, S vẫn được xuất dữ liệu, và việc xuất phải được ghi nhật ký.

Đã chọn: văn bản nêu một loại ghi thứ ba chỉ giữ dòng nhật ký của S. Hệ thống giữ nguyên.

Nếu muốn đổi: B dùng loại ghi khác. Hại: các việc ghi khác cũng lọt qua khi giấy phép đã hết. C không cho xuất. Hại: trái quy tắc giấy phép.

#### Q16b. Khóa giấy phép đã thay

Chuyện gì: khi công ty thay khóa ký giấy phép, khóa cũ không được dùng lại.

Đã chọn: hệ thống giữ mỗi khóa một lần và từ chối khóa cũ. Cần sửa code nhỏ.

Nếu muốn đổi: B chỉ ghi trong văn bản. Hại: một bản phát hành có thể đưa khóa cũ trở lại, và các tệp nó đã ký lại được tin.

### Review và GitHub

#### Q1. Lý do từ chối của một quy tắc override

Chỉ là cách ghi, không đổi hành vi.

Chuyện gì: khi bị từ chối, màn hình hiện mã lý do. Năm quy tắc override cũ dùng mã ngắn, khác các mã mới.

Đã chọn: mã ngắn là đúng cho năm quy tắc này. Hệ thống giữ nguyên.

Nếu muốn đổi: B thêm tiền tố mới. Hại: sửa code và màn hình, và một quy tắc có hai mã. C không ghi. Hại: bước nghiệm thu của gói STATE-02 phải chờ.

#### Q11. Bản ghi của người từng có quyền GOD

Chuyện gì: một người từng giữ quyền GOD trong repo này. Cần biết bản ghi nào của họ vẫn hợp lệ sau khi quyền kết thúc.

Đã chọn: bản ghi chỉ hợp lệ khi được viết trước lúc quyền kết thúc. Khi không xác định được thời điểm đó, không bản ghi nào hợp lệ. Câu này xác nhận quyết định của coordinator đã đóng mục liên quan.

Nếu muốn đổi: B coi mọi bản ghi là không hợp lệ. Hại: hồ sơ cũ làm hỏng CI.

#### Q12. Bình luận review bị xóa

Chuyện gì: công cụ kiểm tra đọc các bình luận review trên GitHub. Nếu ai đó xóa bình luận báo lỗi, công cụ không thấy việc xóa.

Đã chọn: ghi đây là một rủi ro còn lại. Không sửa code.

Nếu muốn đổi: B đọc thêm lịch sử để thấy việc xóa. Lợi: an toàn hơn. Hại: thêm code và phải thử trước.

#### Q13. Bộ luật GitHub của tổ chức

Chỉ là cách ghi, không đổi hành vi.

Chuyện gì: tổ chức có một bộ luật chặn thay đổi các tệp workflow. Bộ luật này chỉ có hiệu lực với repo riêng tư. Repo hiện là công khai.

Đã chọn: văn bản ghi bộ luật, điều kiện của nó và rủi ro nếu repo đổi sang riêng tư.

Nếu muốn đổi: B không ghi. Hại: mục này vẫn mở.

#### Q14. Cách gọi lại một lần chạy CI

Chỉ là cách ghi, không đổi hành vi.

Chuyện gì: văn bản nói về việc chạy lại CI. Có hai cách gọi.

Đã chọn: không sửa văn bản. Một dòng ghi nhận cách đọc là đủ.

Nếu muốn đổi: B ghi cả hai cách. Hại: phải chờ nhóm đang giữ tệp AGENTS.md.

### Các câu còn lại

#### Q19. Quyền đối với khóa của thành viên

Chỉ là cách ghi, không đổi hành vi.

Chuyện gì: một dòng kế hoạch nói người có quyền GOD không được cho phép khóa của thành viên. Spec đã cho phép việc đó.

Đã chọn: kế hoạch theo spec.

Nếu muốn đổi: B không sửa. Hại: kế hoạch và spec mâu thuẫn.

#### Q20. Phạm vi một task GOD

Chỉ là cách ghi, không đổi hành vi.

Chuyện gì: task cuối của gói GOD-03 đã làm thêm bốn việc nhỏ mà văn bản chưa nêu.

Đã chọn: task nêu bốn việc và các tệp của chúng.

Nếu muốn đổi: B tạo task mới. Hại: thêm một task và thêm một vòng duyệt.

### DEC-585 - Gate 1 duyệt bản sửa đổi v0.44
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bản sửa đổi v0.44 ghi bốn câu trả lời của bạn (DEC-581 đến DEC-584) thành văn bản và sửa văn bản theo lần kiểm tra quyền GOD: người chịu trách nhiệm, email báo việc GOD, ngừng quyền, chuyển chủ sở hữu, kiểm tra cập nhật và khóa AI. Review độc lập chạy sáu lượt, lượt cuối 0 lỗi.
- Đã quyết: Ngày 25/12, lúc 12:29, bạn duyệt cả bốn phần của Gate 1 trên commit b6be986bf (chế độ một người). Spec v0.52, plan v0.54, tasks v0.58 và năm ADR có hiệu lực.
- Rủi ro: việc xây sau đó đổi cơ sở dữ liệu; mốc chuẩn sản phẩm (D-065, D-082) chờ lần cập nhật mốc sau.
- Nếu muốn đổi: Sửa bằng một DEC mới và một bản sửa đổi sau. Lợi: sửa đúng chỗ bạn thấy chưa hợp. Hại: thêm một vòng duyệt.
- Nên xem lại: không

### DEC-586 - Thông qua hiến chương v0.18
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Hiến chương v0.18 chỉ đổi một câu của C-32: một giá trị bí mật trong dữ liệu nhập của một việc GOD là điều thứ tư nằm ngoài quyền GOD.
- Đã quyết: Ngày 25/12, lúc 12:29, khi duyệt Gate 1 của bản sửa đổi v0.44, bạn thông qua hiến chương v0.18. Nó có hiệu lực khi PR mang quyết định này được gộp.
- Rủi ro: quyền GOD không lưu hay sửa khóa AI được nữa; khi bạn không đăng nhập được, không ai thay được khóa của tổ chức cho tới khi khôi phục chủ sở hữu.
- Nếu muốn đổi: Một bản hiến chương mới. Lợi: đổi đúng câu bạn muốn. Hại: thêm một lần duyệt.
- Nên xem lại: không

### DEC-587 - Agent chạy test trên staging và báo bạn
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Sau mỗi lần đưa thay đổi cơ sở dữ liệu lên staging, cần chạy toàn bộ test trên staging một lần. Quy tắc cũ ghi là bạn chạy.
- Đã quyết: Ngày 25/12, lúc 12:31, bạn chọn "Mình chạy, báo bạn" (phương án được đề xuất): agent chạy và báo kết quả cho bạn.
- Phần thêm của chúng tôi: câu hỏi không nói về production; production giữ quy tắc của DEC-575.
- Rủi ro: máy của bạn bận khoảng 75 phút mỗi lần chạy.
- Nếu muốn đổi: Bạn tự chạy. Lợi: bạn thấy kết quả đầu tiên. Hại: mỗi Gate 2 phải chờ bạn.
- Nên xem lại: không

### DEC-588 - Không sao lưu staging trước lần đưa lên 0174 đến 0239
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (chỉ cho lần đưa lên này)
- Chuyện gì: Sau lần đưa 66 thay đổi cơ sở dữ liệu lên staging, staging không quay lại bản cũ được. Staging chỉ có dữ liệu thử.
- Đã quyết: Ngày 25/12, lúc 12:31, bạn chọn "Không cần sao lưu" (phương án được đề xuất).
- Phần thêm của chúng tôi: câu hỏi nói "sau lần đưa lên này", nên chúng tôi hiểu là chỉ cho lần này; production và các lần sau giữ quy tắc cũ.
- Rủi ro: nếu staging hỏng không sửa được, bạn tạo một cơ sở dữ liệu thử mới trong Supabase và đưa lại địa chỉ.
- Nếu muốn đổi: Sao lưu trước. Lợi: đọc lại được dữ liệu thử cũ. Hại: cần một công cụ mới và lần đưa lên phải chờ.
- Nên xem lại: không

### DEC-589 - Ghi chú góp ý gửi bằng file qua email khi cyberos riêng tư
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (bản sửa đổi v0.45 được duyệt ở DEC-590; chờ việc xây và địa chỉ email của bạn)
- Chuyện gì: Khi repo cyberos riêng tư, khách hàng không mở được issue ở đó để gửi ghi chú góp ý.
- Đã quyết: Ngày 25/12, lúc 12:31, bạn chọn "File xuất, gửi qua email" (phương án được đề xuất).
- Phần thêm của chúng tôi: địa chỉ nhận góp ý là một giá trị bạn cho khi phát hành hoặc cài đặt, và không ghi trong repo. Đây là đề xuất của chúng tôi; bạn đã duyệt nó cùng Gate 1 của bản sửa đổi v0.45 (DEC-590).
- Rủi ro: khách phải tự gửi email; CyberSkill tự nhập góp ý vào hồ sơ; khách không thấy góp ý được xử lý tới đâu.
- Nếu muốn đổi: Một repo công khai chỉ nhận góp ý, hoặc một trang web riêng. Lợi: khách thấy tiến độ. Hại: góp ý công khai, hoặc thêm một dịch vụ phải chạy.
- Nên xem lại: khi có khách trả phí

### DEC-590 - Gate 1 duyệt bản sửa đổi v0.45
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bản sửa đổi v0.45 ghi đúng cách gửi ghi chú góp ý đã xây, cách gửi bằng email khi repo gốc riêng tư, giới hạn của cảnh báo tổ chức, và đóng ba mục mở cũ (hiến chương trong hộp duyệt, bộ kiểm tra của bảng việc GOD, lời báo rủi ro khi bỏ qua lỗi khóa AI). Review độc lập chạy hai lượt, lượt cuối 0 lỗi.
- Đã quyết: Ngày 25/12, lúc 14:03, bạn duyệt cả hai phần của Gate 1 trên commit c8f2be94a (chế độ một người). Phương án bạn chọn nói rằng địa chỉ email nhận góp ý không nằm trong repo.
- Rủi ro: việc xây phần hộp duyệt đổi cơ sở dữ liệu và là PR cần bạn duyệt; cảnh báo vẫn có thể bỏ sót một thay đổi danh sách được phép bỏ qua quy tắc.
- Nếu muốn đổi: Sửa bằng một DEC mới và một bản sửa đổi sau. Lợi: sửa đúng chỗ bạn thấy chưa hợp. Hại: thêm một vòng duyệt.
- Nên xem lại: không

### DEC-591 - Chấp nhận baseline v0.12
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Baseline v0.12 thêm ba câu vào v0.11, không bỏ câu nào: người chủ cũ không giữ quyền GOD khi không còn được nhận vào; hai điều nữa nằm ngoài quyền GOD (gửi ghi chú góp ý, giá trị bí mật trong việc GOD); giới hạn của cảnh báo tổ chức.
- Đã quyết: Ngày 25/12, lúc 14:03, bạn chấp nhận baseline v0.12 theo SHA-256 e32ec6de.... Đây không phải Gate 1.
- Rủi ro: một khóa gõ vào ô chữ tự do của việc GOD vẫn không bị bắt; cảnh báo vẫn có giới hạn đã ghi.
- Nếu muốn đổi: Một baseline mới. Lợi: đổi đúng câu bạn muốn. Hại: thêm một lần chấp nhận.
- Nên xem lại: không

### DEC-592 - Việc mạnh của S chỉ làm trong trình duyệt
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (bản sửa đổi v0.46 được duyệt ở DEC-594; chờ việc xây, trước Gate 2 của SDD-CH-01)
- Chuyện gì: Thiết bị ghép của bạn làm được một số việc mạnh mà danh sách "chỉ trong trình duyệt" bỏ sót: mở bảo trì, đổi khóa AI, thêm nhà cung cấp AI, khôi phục dự án, thêm hoặc bỏ thành viên, ghi bản phát hành.
- Đã quyết: Ngày 25/12, lúc 14:03, bạn chọn "Quy tắc, tắt được MCP" (phương án được đề xuất): mọi việc của bạn làm thay đổi ai được vào, một khóa bí mật, nơi dữ liệu được gửi tới, hoặc việc hệ thống có chạy hay không, chỉ làm trong trình duyệt; trong lúc bảo trì bạn vẫn tắt được MCP từ xa.
- Rủi ro: thêm một bước trong trình duyệt; công cụ hoặc AI đang làm các việc này qua thiết bị ghép phải đổi cách làm.
- Nếu muốn đổi: Giữ như hôm nay. Lợi: ít bước hơn. Hại: thiết bị bị lộ làm được các việc mạnh cho tới khi bạn thu hồi nó.
- Nên xem lại: không

### DEC-593 - Xuất dữ liệu sau khi giấy phép hết hạn
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-783 (dự án kín: chỉ người giữ nơi kín, hoặc bằng một việc GOD)
- Chuyện gì: Khi giấy phép SDD hết hạn, văn bản hứa S vẫn xuất được dữ liệu, nhưng bảng quyền chỉ cho người duyệt là thành viên dự án xuất.
- Đã quyết: Ngày 25/12, lúc 14:37, bạn chọn "Mọi dự án" (phương án được đề xuất): S xuất được mọi dự án, kể cả dự án S không thuộc về.
- Rủi ro: S đọc được nội dung của dự án S không thuộc về, chỉ trong trường hợp này; thành viên dự án không được hỏi trước; C-06 nằm trong hiến chương nên bạn phải chấp nhận lại hiến chương.
- Nếu muốn đổi: Chỉ dự án S duyệt. Lợi: dự án khác vẫn riêng tư với S. Hại: dự án khác chỉ ra được qua bản sao lưu toàn hệ thống.
- Nên xem lại: khi có khách hàng đầu tiên hết hạn giấy phép

### DEC-594 - Gate 1 duyệt bản sửa đổi v0.46
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bản sửa đổi v0.46 sửa câu sai về ghi chú góp ý cho khớp với ứng dụng, ghi các việc mạnh của bạn chỉ làm trong trình duyệt và việc tắt lúc bảo trì (DEC-592), việc xuất mọi dự án khi giấy phép hết hạn (DEC-593), việc tự chạy bị từ chối khi người chịu trách nhiệm không còn tài khoản, yêu cầu duyệt cho bản giao hàng cũ hiện "cũ", và quy tắc "không thứ gì dùng lại được khi được nhận lại". Review độc lập chạy sáu lượt, lượt cuối 0 lỗi.
- Đã quyết: Ngày 25/12, lúc 23:54, bạn chọn "Giữ ứng dụng, sửa văn bản" cho ghi chú, và duyệt hai phần còn lại của Gate 1 trên commit b9c1767c7 (chế độ một người). Cách hiểu "Kết thúc tất cả" của chúng tôi nay là văn bản đã duyệt.
- Rủi ro: thêm bốn việc xây, và ghép T-GOD02-10 đã xây; một số việc của bạn qua thiết bị ghép nay phải làm trong trình duyệt.
- Nếu muốn đổi: Sửa bằng một DEC mới và một bản sửa đổi sau. Lợi: sửa đúng chỗ bạn thấy chưa hợp. Hại: thêm một vòng duyệt.
- Nên xem lại: không

### DEC-595 - Chấp nhận hiến chương v0.19
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Hiến chương v0.19 chỉ đổi C-06 và C-07: khi giấy phép hết hạn, bạn xuất được dữ liệu của mọi dự án, kể cả dự án bạn không thuộc về; việc xuất không đọc gì khác của dự án và mỗi lần xuất được ghi lại.
- Đã quyết: Ngày 25/12, lúc 23:54, bạn chọn "Duyệt, nhận v0.19" cùng Gate 1 của v0.46. Hiến chương có hiệu lực khi PR chứa quyết định này được ghép.
- Rủi ro: một ngoại lệ cho quy tắc chỉ thành viên thấy nội dung.
- Nếu muốn đổi: Một hiến chương mới. Lợi: bỏ ngoại lệ. Hại: khách hết hạn chỉ lấy lại dữ liệu qua bản sao lưu toàn hệ thống.
- Nên xem lại: khi có khách hàng đầu tiên hết hạn giấy phép

### DEC-596 - Chấp nhận baseline v0.13
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Baseline v0.13 thêm bốn câu vào v0.12, không bỏ câu nào: việc cho thành viên dùng khóa AI riêng chỉ làm trong trình duyệt và bạn tắt được MCP từ xa lúc bảo trì (D-083); bạn xuất được mọi dự án khi giấy phép hết hạn, một ngoại lệ cho quy tắc thành viên (D-070, D-013, U-04).
- Đã quyết: Ngày 25/12, lúc 23:54, bạn chấp nhận baseline v0.13 theo SHA-256 30a4c565.... Đây không phải Gate 1. Tag baseline-v0.13-accepted do bạn tạo sau khi PR được ghép.
- Rủi ro: không có rủi ro mới ngoài hai quyết định DEC-592 và DEC-593.
- Nếu muốn đổi: Một baseline mới. Lợi: đổi đúng câu bạn muốn. Hại: thêm một lần chấp nhận.
- Nên xem lại: không

### DEC-597 - Không dùng JFrog nữa
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Trước đây mọi lần tải thư viện npm phải đi qua máy chủ JFrog của CyberSkill. Máy chủ đó cần được bật lại, nên staging bị dừng và mỗi lần tải trực tiếp từ npmjs phải xin phép riêng.
- Đã quyết: Ngày 26/12 lúc 00:30, bạn nhắn: "tôi không muốn dùng jfrog nữa". Cách hiểu của chúng tôi: thư viện tải thẳng từ npmjs cho mọi việc, như danh sách khoá và CI đã làm. Danh sách khoá với mã kiểm tra, bước kiểm tra lỗ hổng trong CI và một lần review cho mỗi thư viện mới hoặc nâng phiên bản vẫn bảo vệ. Agent chỉ cài theo danh sách khoá (npm ci) và không tải công cụ bằng npx.
- Lợi: bớt một bước có thể làm dừng việc; không cần bật lại máy chủ JFrog; không cần xin phép từng lần tải.
- Rủi ro: thư viện đến thẳng từ npmjs, không qua một bản sao riêng; nếu npmjs bị lỗi thì việc cài cũng dừng. Mã kiểm tra trong danh sách khoá vẫn chặn một gói bị đổi. Mọi gói trong ba danh sách khoá npm đều có mã; 25 gói còn thiếu đã được thêm ngày 26/12.
- Nếu muốn đổi: Dùng lại JFrog hoặc một bản sao khác. Lợi: một chỗ kiểm soát và lưu bản sao. Hại: thêm một máy chủ phải giữ chạy, và một bước có thể làm dừng việc.
- Nên xem lại: khi có khách cần mọi thư viện đi qua máy chủ riêng

### DEC-598 - Viết lại văn bản theo STE ngay, song song với việc xây
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Ngày 6/12 bạn chọn viết lại toàn bộ văn bản đã duyệt theo ASD-STE100 ngay. Việc này chưa bắt đầu. Chúng tôi đề xuất dời đến sau Gate 2 cuối.
- Đã quyết: Ngày 26/12 lúc 01:11, bạn chọn "Giữ lựa chọn cũ: làm ngay" (không phải phương án được đề xuất). Việc viết lại, cách đánh số phiên bản mới và bốn chuẩn mực trong C-37 chạy song song với việc xây SDD. Kế hoạch: sdd/plan/ops/revision-ste-plan-2026-12-26.md; C-37 đi trước, cùng bản sửa đổi v0.47.
- Rủi ro: nhiều câu hỏi Gate 1 (khoảng bảy) chạy cùng các Gate 2; một nhóm file phải chờ các nhánh đang xây trích nó.
- Nếu muốn đổi: Sau Gate 2 cuối. Lợi: ít câu hỏi lúc này. Hại: đến hết SDD văn bản cũ chưa theo STE.
- Nên xem lại: không

### DEC-599 - Soát bảo mật lại phần khóa AI và ứng dụng macOS, iOS
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực
- Chuyện gì: Các ghi chú tăng cường và một nghi vấn của lần soát ngày 28/11 đã mất, vì nơi lưu báo cáo không còn.
- Đã quyết: Ngày 26/12 lúc 01:11, bạn chọn "Soát bảo mật lại" (phương án được đề xuất). Một AI soát lại hai phần này trước Gate 2 cuối; ghi chú và nghi vấn được ghi vào hồ sơ. Bạn cài lại công cụ soát trước. Nghi vấn về ứng dụng macOS vẫn chờ bạn thử trên máy Mac (một AI không thử được).
- Rủi ro: thêm một lần soát, và có thể thêm việc sửa.
- Nếu muốn đổi: Chấp nhận mất. Lợi: không thêm việc. Hại: có thể còn một điểm yếu chưa ai biết.
- Nên xem lại: không

### DEC-600 - Soát năm chỗ trạng thái còn thiếu
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Hai lần soát trạng thái còn để lại năm chỗ chưa soát.
- Đã quyết: Ngày 26/12 lúc 01:11, bạn chọn "Soát năm chỗ trước Gate 2 cuối" (phương án được đề xuất). Một AI độc lập soát, chỉ đọc; lỗi tìm được sửa trước Gate 2 cuối.
- Rủi ro: thêm việc, và có thể thêm lỗi phải sửa trước Gate 2.
- Nếu muốn đổi: Coi lần soát thứ hai là đủ. Lợi: không thêm việc. Hại: một lỗi ở năm chỗ đó có thể đến tay khách.
- Nên xem lại: không

### DEC-601 - Thu hẹp quyền các ứng dụng bên ngoài trên GitHub
- Loại: Bảo mật
- Trạng thái: Đã xong (việc một lần; kết quả: DEC-619)
- Chuyện gì: Ba ứng dụng bên ngoài có quyền quản trị hoặc ghi bí mật, và khoảng mười hai ứng dụng có quyền sửa workflow, trên mọi repo của tổ chức.
- Đã quyết: Ngày 26/12 lúc 01:11, bạn chọn "Thu hẹp mỗi app" (phương án được đề xuất). AI lập danh sách; bạn giới hạn mỗi ứng dụng vào các repo nó dùng và gỡ ứng dụng không dùng; AI đọc lại sau đó.
- Rủi ro: vài bước của bạn trên GitHub; một ứng dụng bị thu hẹp quá có thể ngừng chạy ở repo nó cần.
- Nếu muốn đổi: Giữ như cũ. Lợi: không mất thời gian. Hại: rủi ro vẫn còn cho mọi repo.
- Nên xem lại: không

### DEC-602 - Chấp nhận quyền xóa bảng file của kho, thêm kiểm tra
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực
- Chuyện gì: Supabase tự cho người dùng ẩn danh và người đã đăng nhập quyền xóa sạch bảng ghi file của kho file. Mã của chúng ta không thu lại được quyền này. Hôm nay không ai dùng được nó qua cổng API.
- Đã quyết: Ngày 26/12 lúc 01:13, bạn chọn "Chấp nhận, thêm kiểm tra" (phương án được đề xuất). Một kiểm tra tự động báo lỗi nếu kho file bị mở ra qua cổng API.
- Rủi ro: quyền vẫn nằm đó; nếu nền tảng đổi cách hoạt động, cần xem lại.
- Nếu muốn đổi: Nhờ Supabase gỡ quyền. Lợi: có thể gỡ hẳn rủi ro. Hại: tốn thời gian của bạn, và Supabase có thể không đổi.
- Nên xem lại: khi Supabase đổi cách cấp quyền

### DEC-603 - Ghi chú phát hành chỉ ghi mã số
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Ghi chú phát hành vẫn ghi tên công việc và tên các mục đã đóng, và các tên này đôi khi có tên người.
- Đã quyết: Ngày 26/12 lúc 01:13, bạn chọn "Chỉ mã số" (phương án được đề xuất). Công việc và mục đã đóng chỉ ghi mã số. Bản sửa đổi v0.47 sửa dòng việc T-QUAL01-05 cho khớp.
- Rủi ro: khách khó hiểu mỗi thay đổi là gì nếu không có thêm mô tả.
- Nếu muốn đổi: Giữ như cũ. Lợi: dễ đọc hơn. Hại: tên người hoặc chi tiết nội bộ có thể ra ngoài.
- Nên xem lại: trước bản phát hành chính thức đầu tiên

### DEC-604 - Review các Gate của CyberOS đi qua ứng dụng
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (thời điểm do DEC-606 sửa)
- Chuyện gì: Review các Gate của chính CyberOS hiện nằm trên GitHub và trong các file review trong repo.
- Đã quyết: Ngày 26/12 lúc 01:13, bạn chọn "Chuyển vào ứng dụng ngay" (không phải phương án được đề xuất). Từ Gate 2 tiếp theo, nội dung review đi qua các ô review của ứng dụng. Việc này cần một bản cài chạy thật cho dự án này trước. Kế hoạch và các câu hỏi cho bạn: sdd/plan/ops/review-in-app-plan-2026-12-26.md. Văn bản tạo một vòng lặp: mọi Gate 2 còn lại chờ review trong ứng dụng, mà bản phát hành đầu tiên lại chờ các Gate 2 đó (DEC-329); câu hỏi Q0 hỏi cách bắt đầu. Quy tắc PR trên GitHub giữ nguyên.
- Rủi ro: trước DEC-606, mọi Gate 2 còn lại chờ bản cài và dữ liệu. Sau DEC-606, review chuyển vào ứng dụng khi bản cài đầu tiên của dự án CyberOS chạy, và các Gate 2 còn lại không chờ.
- Nếu muốn đổi: Giữ GitHub và file trong repo. Lợi: không thêm việc. Hại: ứng dụng chưa được dùng thật cho review của chính nó.
- Nên xem lại: không (đã trả lời ở DEC-606 đến DEC-609)

### DEC-605 - Giữ bốn mục cũ
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bốn mục cũ không có việc xây: màn hình chính sách tổ chức, đếm số lần chạy Gate, thử công cụ build nhanh hơn, và mục README-licence.
- Đã quyết: Ngày 26/12 lúc 01:13, bạn chọn "Giữ cả bốn" (không phải phương án được đề xuất). Cả bốn mục vẫn mở.
- Rủi ro: danh sách việc mở dài, và chúng có thể làm chậm Gate 2 cuối.
- Nếu muốn đổi: Đóng 2 và 4, (3) sau. Lợi: danh sách ngắn hơn. Hại: nếu CI vẫn chậm, phải mở lại việc tăng tốc.
- Nên xem lại: không

### DEC-606 - Review trên PR đến khi có bản cài
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Văn bản tạo một vòng lặp: mọi Gate 2 còn lại chờ review trong ứng dụng, mà bản phát hành đầu tiên lại chờ các Gate 2 đó.
- Đã quyết: Ngày 26/12 lúc 02:06, bạn chọn "Review trên PR đến khi có bản cài" (phương án được đề xuất). Review của AI vẫn là bình luận trên PR và file trong repo cho đến khi bản cài đầu tiên của dự án CyberOS chạy; từ đó mọi review vào ứng dụng. Các Gate 2 còn lại của SDD không chờ.
- Rủi ro: các Gate 2 của SDD có review nằm ngoài ứng dụng.
- Nếu muốn đổi: Làm xong việc cấp giấy phép và đẩy cập nhật lên production trước. Lợi: review vào bản cài thật sớm hơn. Hại: mọi Gate 2 còn lại chờ việc giấy phép và khoảng 150 lần đẩy cập nhật.
- Nên xem lại: khi bản cài đầu tiên của dự án CyberOS chạy

### DEC-607 - Thu hồi xác nhận máy chỉ trong trình duyệt
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bạn thu hồi được bản xác nhận của mọi máy chạy AI, và hôm nay một thiết bị ghép của bạn cũng làm được việc đó.
- Đã quyết: Ngày 26/12 lúc 02:06, bạn chọn "Chỉ trong trình duyệt" (phương án được đề xuất). Bạn thu hồi bản xác nhận của máy khác chỉ trong trình duyệt đã đăng nhập. Chủ máy vẫn tự thu hồi của máy mình. Bản sửa đổi v0.47 đã viết như vậy; việc xây nhỏ đến sau Gate 1 của nó.
- Rủi ro: khi có sự cố, bạn phải mở trình duyệt để thu hồi.
- Nếu muốn đổi: Cho thu hồi bằng mọi cách. Lợi: thu hồi nhanh hơn. Hại: một thiết bị ghép bị lộ làm ngừng được AI trên mọi máy.
- Nên xem lại: không

### DEC-608 - Nạp toàn bộ hồ sơ cũ của CyberOS vào ứng dụng
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-657
- Chuyện gì: Để review một Gate trong ứng dụng, ứng dụng cần gói việc, bản đã duyệt, phiên bản giao hàng và bằng chứng. Văn bản đã duyệt để việc nạp toàn bộ hồ sơ cũ ra ngoài bản 1.0.
- Đã quyết: Ngày 26/12 lúc 02:06, bạn chọn "Nạp toàn bộ hồ sơ ngay" (không phải phương án được đề xuất). Toàn bộ quyết định, công việc và các lần duyệt cũ, với người và thời điểm gốc, vào ứng dụng. Theo cách chúng tôi hiểu, việc nạp đến trước Gate đầu tiên được review trong ứng dụng, tức là ở bản cài đầu tiên của dự án CyberOS, và các Gate 2 còn lại của SDD không chờ. Bản cài của khách vẫn bắt đầu trống.
- Rủi ro: cần đổi văn bản gốc (baseline), một bản sửa đổi và một việc xây trước bản cài đầu tiên của dự án CyberOS.
- Nếu muốn đổi: Chỉ đưa phần review vào. Lợi: không đổi văn bản gốc. Hại: mỗi gói cần duyệt Gate 1 lại trong ứng dụng; một Gate nằm ở hai nơi.
- Nên xem lại: khi duyệt Gate 1 của bản sửa đổi về việc nạp

### DEC-609 - Bạn làm cả bốn bước của mỗi Gate trong ứng dụng (đổi bởi DEC-640 cho việc có bản ghi BA, từ dòng cấp quyền)
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Ở mỗi Gate trong ứng dụng có bốn bước: xuất gói cho người review độc lập, tải báo cáo lên, ghi review, rồi ra phán quyết.
- Đã quyết: Ngày 26/12 lúc 02:06, bạn chọn "Bạn làm" (phương án được đề xuất). Bạn đăng nhập và làm cả bốn bước; không dùng quyền GOD cho việc này.
- Rủi ro: khoảng bốn bước của bạn ở mỗi Gate.
- Nếu muốn đổi: Một AI giữ quyền GOD làm ba bước đầu. Lợi: một bước của bạn mỗi Gate. Hại: các AI làm ra sản phẩm cũng xử lý review của nó.
- Nên xem lại: không

### DEC-610 - Gate 1 duyệt bản sửa đổi v0.47
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bản sửa đổi v0.47 sửa những chỗ mà việc xây và các lần review tìm ra, cộng các câu trả lời của bạn (ghi chú phát hành chỉ ghi mã số, bốn chuẩn mực trong C-37).
- Đã quyết: Ngày 26/12 lúc 02:11, bạn chọn "Duyệt, nhận v0.20" (phương án được đề xuất) cho gói tại commit ee2399641. Review độc lập: 0 lỗi nặng, 0 trung bình, 0 nhẹ. Hai câu trả lời trong cùng lần hỏi (bằng chứng, tên người) hoàn tất các chỗ văn bản trỏ tới, nên không cần Gate 1 thứ hai.
- Rủi ro: không có rủi ro mới; các việc xây đến sau.
- Nếu muốn đổi: Không duyệt. Lợi: không có. Hại: các lỗi văn bản đã tìm ra vẫn còn.
- Nên xem lại: không

### DEC-611 - Chấp nhận hiến chương v0.20
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bốn chuẩn mực cho mỗi PR có code, và quy tắc không còn lỗi nhẹ nào mở khi ra bản Gate 2, đã áp dụng nhưng chưa nằm trong hiến chương.
- Đã quyết: Ngày 26/12 lúc 02:11, bạn chấp nhận hiến chương v0.20 cùng Gate 1 của v0.47. C-37 ghi các quy tắc này. Có hiệu lực khi PR mang quyết định này được ghép.
- Rủi ro: không có; các quy tắc này đã áp dụng.
- Nếu muốn đổi: Giữ chúng ngoài hiến chương. Lợi: không có. Hại: hiến chương nói ít hơn quy tắc đang áp dụng.
- Nên xem lại: không

### DEC-612 - Bản lưu trọn bộ dự án ghi tên và email công việc
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Các hồ sơ trong bản lưu trọn bộ dự án chỉ ghi mã số của người làm việc, nên người đọc ngoài ứng dụng không biết ai đã quyết.
- Đã quyết: Ngày 26/12 lúc 02:11, bạn chọn "Ghi tên và email công việc" (không phải phương án được đề xuất). Bản lưu ghi tên và email công việc của mỗi người trong hồ sơ. Đề xuất của chúng tôi cho việc xây (bản sửa đổi v0.48 ghi vào văn bản): một danh sách người, mỗi người một lần; hồ sơ vẫn ghi mã số; không có thông tin liên lạc khác; tài khoản AI không có email; người chưa có tên hiển thị chỉ có email; trước khi xuất, người xuất thấy một câu nói rằng file có tên và email công việc; chưa văn bản nào cho xóa một người, nên danh sách ghi tên và email lúc xuất. Ý kiến luật sư về dữ liệu cá nhân (mục brain-personal-data-law, R-41) có thể ảnh hưởng điểm này.
- Rủi ro: địa chỉ liên lạc đi theo mọi bản sao của bản lưu.
- Nếu muốn đổi: Chỉ ghi tên. Lợi: ít dữ liệu cá nhân hơn. Hại: hai người trùng tên khó phân biệt.
- Nên xem lại: khi có ý kiến luật sư về dữ liệu cá nhân (brain-personal-data-law, R-41) hoặc văn bản về việc xóa dữ liệu của một người

### DEC-613 - Chỉ mời người có bằng chứng được tính
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Khi bằng chứng đã ghi không được tính, ứng dụng mời cả người không ghi được bằng chứng có tính; họ bấm, rồi Gate 2 vẫn từ chối mà họ không biết vì sao.
- Đã quyết: Ngày 26/12 lúc 02:11, bạn chọn "Chỉ mời người tính được" (phương án được đề xuất). Chỉ người review bằng chứng có bằng chứng được tính được mời; trang giao hàng nói cần một người review bằng chứng khác.
- Rủi ro: không có rủi ro mới.
- Nếu muốn đổi: Mời mọi người review bằng chứng. Lợi: không có. Hại: Gate 2 từ chối mà người đó không biết vì sao.
- Nên xem lại: không

### DEC-614 - Quyền GOD không bỏ qua giới hạn 30 ngày của máy chạy AI
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-809 (với người giữ GOD; giữ nguyên với AI giữ GOD)
- Chuyện gì: Một việc dùng quyền GOD được phép bỏ qua giới hạn 30 ngày của bản xác nhận máy chạy AI, và ứng dụng trả lời rằng hạn dài hơn, nhưng thực tế bản xác nhận vẫn hết hạn sau 30 ngày.
- Đã quyết: Ngày 26/12 lúc 11:12, bạn chọn "Không bao giờ bỏ qua" (phương án được đề xuất). Giới hạn 30 ngày thành một ngoại lệ mà quyền GOD không bỏ qua được, giống giấy phép. Văn bản gốc (baseline v0.14) và hiến chương (v0.21) đổi theo, và bạn chấp nhận cả hai cùng Gate 1 của v0.48.
- Rủi ro: khi có sự cố, kể cả bạn cũng không kéo dài được hạn, mà phải cho máy xác nhận lại.
- Nếu muốn đổi: Cho GOD kéo dài hạn thật. Lợi: không đổi văn bản gốc. Hại: một máy có thể chạy AI lâu hơn 30 ngày mà không xác nhận lại.
- Nên xem lại: không

### DEC-615 - Gate 1 duyệt bản sửa đổi v0.48
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bản sửa đổi v0.48 sửa những chỗ mà hai lần soát trạng thái tìm ra (hạn 30 ngày của máy chạy AI, lý do kết thúc ghép máy, quyết định khi GOD kết thúc việc nhận một người, yêu cầu không ai duyệt được), cộng câu trả lời "Hạn 30 ngày" của bạn.
- Đã quyết: Ngày 26/12 lúc 12:08, bạn chọn "Duyệt, nhận v0.21 và v0.14" (phương án được đề xuất) cho gói tại commit 4031acbdb. Review độc lập: 0 lỗi nặng, 0 trung bình, 0 nhẹ. Câu trả lời "Xuất dữ liệu" trong cùng lần hỏi hoàn tất chỗ văn bản trỏ tới, nên không cần Gate 1 thứ hai.
- Rủi ro: không có rủi ro mới; các việc xây đến sau.
- Nếu muốn đổi: Không duyệt. Lợi: không có. Hại: các lỗi văn bản đã tìm ra vẫn còn.
- Nên xem lại: không

### DEC-616 - Chấp nhận hiến chương v0.21
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Hiến chương v0.21 chỉ đổi một câu của C-32: hạn 30 ngày của bản xác nhận máy chạy AI là điều thứ năm nằm ngoài quyền GOD.
- Đã quyết: Ngày 26/12 lúc 12:08, bạn chấp nhận hiến chương v0.21 cùng Gate 1 của v0.48. Có hiệu lực khi PR mang quyết định này được ghép.
- Rủi ro: không có rủi ro mới ngoài DEC-614.
- Nếu muốn đổi: Một hiến chương mới. Lợi: đổi đúng câu bạn muốn. Hại: thêm một lần chấp nhận.
- Nên xem lại: không

### DEC-617 - Chấp nhận baseline v0.14
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Baseline v0.14 thêm một câu vào D-082 của v0.13, không bỏ câu nào: không việc GOD nào kéo dài hạn 30 ngày của bản xác nhận máy chạy AI.
- Đã quyết: Ngày 26/12 lúc 12:08, bạn chấp nhận baseline v0.14 theo SHA-256 32ed43ae.... Đây không phải Gate 1. Tag baseline-v0.14-accepted do bạn tạo sau khi PR được ghép.
- Rủi ro: không có rủi ro mới ngoài DEC-614.
- Nếu muốn đổi: Một baseline mới. Lợi: đổi đúng câu bạn muốn. Hại: thêm một lần chấp nhận.
- Nên xem lại: không

### DEC-618 - Xuất dữ liệu của dự án bạn không thuộc về chỉ làm trong trình duyệt
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-783 (dự án kín: chỉ người giữ nơi kín, hoặc bằng một việc GOD)
- Chuyện gì: Khi giấy phép một mô-đun hết hạn, bạn xuất được mọi dự án, kể cả dự án bạn không phải thành viên (DEC-593). Một thiết bị ghép của bạn (công cụ dòng lệnh hoặc AI client) cũng xuất được.
- Đã quyết: Ngày 26/12 lúc 12:08, bạn chọn "Chỉ trong trình duyệt" (phương án được đề xuất). Việc xuất dự án bạn không thuộc về chỉ làm trong trình duyệt đã đăng nhập.
- Rủi ro: bạn phải mở trình duyệt để xuất; một công cụ không xuất thay bạn được.
- Nếu muốn đổi: Cho mọi cách. Lợi: nhanh hơn, công cụ xuất thay bạn được. Hại: một thiết bị ghép bị lộ lấy được dữ liệu của mọi dự án.
- Nên xem lại: không

### DEC-619 - Giữ các app GitHub như lần đọc 12:14
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực
- Chuyện gì: Theo DEC-601, mỗi app bên ngoài của tổ chức GitHub chỉ được ở các kho nó dùng, app không ai dùng thì gỡ. Bạn đã gỡ: từ 23 mục còn 7.
- Đã quyết: Ngày 26/12 lúc 12:14, bạn dán lần đọc mới và nhắn "tôi nghĩ vầy là ổn". Còn lại: vercel, cloudflare-workers-and-pages, claude và cs-team-portal-app trên mọi kho; cyberskill-commit-identity và cyberskill-plugins-sync trên một số kho; một mục không có tên.
- Rủi ro: bốn app trên mọi kho cũng tự có quyền trên mỗi kho mới. Mục không có tên chưa biết là app nào.
- Nếu muốn đổi: Giới hạn vercel và claude vào các kho chọn sẵn, tạm ngưng cloudflare-workers-and-pages và cs-team-portal-app nếu không dùng. Lợi: một app bị lộ chạm được ít kho hơn. Hại: mỗi kho mới cần thêm app bằng tay.
- Nên xem lại: không

### DEC-620 - Sổ quyết định và nhật ký nạp thành tệp kèm chỉ mục
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-657 (theo cách đọc của chúng tôi)
- Chuyện gì: Khi nạp hồ sơ cũ của CyberOS (DEC-608), khoảng 540 quyết định và khoảng 5.000 dòng nhật ký không có chỗ sẵn trong ứng dụng.
- Đã quyết: Ngày 26/12 lúc 12:38, bạn chọn "Tệp kèm chỉ mục" (phương án được đề xuất). Hai sổ nạp nguyên văn (địa chỉ email bị che: DEC-630) thành tệp đính kèm, cộng một chỉ mục nhỏ: mỗi mục có mã số, người làm, thời điểm gốc và chỗ trong tệp. Chỉ các file bằng chứng mà một phán quyết được nạp trỏ tới mới vào, sau khi quét bí mật và địa chỉ riêng.
- Rủi ro: các file ở lại kho mã ai cũng mở được khi kho còn công khai.
- Nếu muốn đổi: Danh sách Hồ sơ đầy đủ. Lợi: đọc từng mục ngay trên màn hình. Hại: thêm một màn hình và một bảng lớn phải xây.
- Nên xem lại: không

### DEC-621 - Người review cũ ghi là người trong hồ sơ cũ
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-657 (theo cách đọc của chúng tôi)
- Chuyện gì: Khoảng 26 phán quyết đầu có review của một người không còn là thành viên; bộ nạp chỉ ghi người đã được nhận vào bản cài.
- Đã quyết: Ngày 26/12 lúc 12:38, bạn chọn "Người trong hồ sơ cũ" (phương án được đề xuất): chỉ có tên như trong hồ sơ, không đăng nhập, không quyền, không email; chỉ bộ nạp nhận người này làm người review cũ.
- Rủi ro: một loại người mới; mỗi chỗ kiểm tra đăng nhập và thành viên phải được thử với loại này.
- Nếu muốn đổi: Tài khoản đã kết thúc. Lợi: không cần loại người mới. Hại: bản cài lưu email của người không còn là thành viên.
- Nên xem lại: không

### DEC-622 - Phán quyết cũ thiếu phần nạp như đã duyệt, có đánh dấu
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-657 (theo cách đọc của chúng tôi)
- Chuyện gì: 47 phán quyết Gate 1 một người không lưu file báo cáo review độc lập; 19 gói chỉ có phán quyết loại này.
- Đã quyết: Ngày 26/12 lúc 12:38, bạn chọn "Nạp, đánh dấu thiếu" (phương án được đề xuất). Phán quyết nạp như đã duyệt, với dấu ghi rõ phần thiếu. AC-19 đổi trong văn bản gốc v0.15, chỉ cho lần nạp của CyberOS; bạn chấp nhận cùng Gate 1 của v0.49.
- Rủi ro: ứng dụng có phán quyết không đủ theo quy tắc hôm nay, chỉ phân biệt bằng dấu.
- Nếu muốn đổi: Nạp như chưa duyệt. Lợi: đúng AC-19. Hại: 19 gói hiện như chưa từng được duyệt.
- Nên xem lại: không

### DEC-623 - Lần nạp sai lấy lại bằng khôi phục hoặc cài lại
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-657 (theo cách đọc của chúng tôi)
- Chuyện gì: Bộ nạp chạy một lần và hồ sơ không xóa được; một lần nạp sai cần một cách lấy lại.
- Đã quyết: Ngày 26/12 lúc 12:38, bạn chọn "Khôi phục hoặc cài lại" (phương án được đề xuất): trước việc đầu tiên sau lần nạp, khôi phục bản sao lưu làm ngay trước lần nạp hoặc cài lại bản trống, rồi nạp lại; sau đó chỉ sửa bằng quyết định mới.
- Rủi ro: cần bản sao lưu đúng lúc; khôi phục làm mất mọi việc làm sau bản sao lưu.
- Nếu muốn đổi: Lệnh gỡ nạp. Lợi: gỡ được bất cứ lúc nào. Hại: một lối xóa hồ sơ trong ứng dụng.
- Nên xem lại: không

### DEC-624 - Gate 1 duyệt bản sửa đổi v0.49
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Bản sửa đổi v0.49 đưa vào văn bản việc nạp hồ sơ cũ của CyberOS (DEC-608, DEC-620 đến DEC-623), việc xuất dữ liệu chỉ trong trình duyệt (DEC-618), chốt chặn hạn 30 ngày của máy chạy AI, hai câu về bản lưu dự án và một câu về lý do kết thúc của mã ghép máy cũ. Nó đổi ADR-013: mỗi phán quyết một người được nạp mang nhãn "Một người", và mang dấu "thiếu" khi không có review đã lưu.
- Đã quyết: Ngày 26/12 lúc 13:56, bạn chọn "Duyệt, nhận v0.22 và v0.15" (phương án được đề xuất) cho gói tại commit 244e7c4e9. Review độc lập: 0 lỗi nặng, 0 trung bình, 0 nhẹ.
- Rủi ro: một ADR đã duyệt và bài kiểm tra của nó đổi; một số phán quyết cũ hiện dấu "thiếu" cạnh nhãn.
- Nếu muốn đổi: Không duyệt. Lợi: ADR-013 và hiến chương không đổi. Hại: bộ nạp không xây được theo các câu trả lời của bạn, và phán quyết nạp không cho thấy một người đã làm.
- Nên xem lại: không

### DEC-625 - Chấp nhận hiến chương v0.22
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Hiến chương v0.22 sửa một câu của C-32 và thêm một câu: hồ sơ của CyberOS vào ứng dụng trước Gate đầu tiên được review ở đó, và mỗi phán quyết một người được nạp mang nhãn; việc nạp không ghi ngoại lệ GOD (override) nào.
- Đã quyết: Ngày 26/12 lúc 13:56, bạn chấp nhận hiến chương v0.22 cùng Gate 1 của v0.49. Có hiệu lực khi PR mang quyết định này được ghép.
- Rủi ro: không có rủi ro mới ngoài DEC-624.
- Nếu muốn đổi: Một hiến chương mới. Lợi: đổi đúng câu bạn muốn. Hại: thêm một lần chấp nhận.
- Nên xem lại: không

### DEC-626 - Chấp nhận baseline v0.15
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Baseline v0.15 thêm năm câu vào v0.14, không bỏ câu nào: riêng bản cài CyberOS nạp hồ sơ cũ của chính nó một lần, khách hàng vẫn bắt đầu trống, và AC-19 cho phép một phán quyết cũ thiếu một phần được nạp như đã duyệt, có dấu ghi phần thiếu.
- Đã quyết: Ngày 26/12 lúc 13:56, bạn chấp nhận baseline v0.15 trong gói 244e7c4e9 (SHA-256 4d17a6ba..., câu hỏi không ghi số này; sau đó bạn xác nhận đủ số này, DEC-629). Đây không phải Gate 1. Tag baseline-v0.15-accepted do bạn tạo sau khi PR được ghép.
- Rủi ro: các file ở lại kho mã đọc được khi kho còn công khai; một phán quyết có dấu không đủ theo quy tắc hôm nay.
- Nếu muốn đổi: Một baseline mới. Lợi: đổi đúng câu bạn muốn. Hại: thêm một lần chấp nhận, và việc nạp chờ.
- Nên xem lại: không

### DEC-627 - Người review cũ chỉ là một tên, và file đính kèm cũng chỉ mở trong trình duyệt
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (phần A đã thay bằng DEC-657, theo cách đọc của chúng tôi)
- Chuyện gì: Hai cách đọc của bản v0.49. (A) Người review cũ là một dòng chỉ có tên: không đăng nhập được, không có khóa, không có địa chỉ thật, nên không phải tài khoản. (B) Khi giấy phép mô-đun hết hạn, file đính kèm của dự án bạn không phải thành viên cũng chỉ mở trong trình duyệt.
- Đã quyết: Ngày 26/12 lúc 13:56, bạn chọn "Đồng ý A và B" (phương án được đề xuất). Bạn không thêm giới hạn cho hai việc GOD vẫn làm được với bản xác nhận máy chạy AI.
- Rủi ro: có thêm một loại dòng người cần kiểm tra ở mọi chỗ lọc người; bạn phải mở trình duyệt để lấy file; hai việc GOD đó vẫn làm được, có ghi lại, trong hạn 30 ngày.
- Nếu muốn đổi: Người review cũ vào một bảng riêng. Lợi: không có dòng người mới trong bảng người. Hại: việc xây lớn hơn.
- Nên xem lại: không

### DEC-628 - Soát toàn bộ văn bản khi viết lại theo ASD-STE100, và mọi lựa chọn về ý nghĩa do bạn quyết
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Khi viết lại theo ASD-STE100, agent (model fable, mức cao) soát toàn bộ tài liệu, quy luật, hiến chương, quy tắc và quyết định, để tìm chỗ phi logic và chỗ có thể gộp. Mỗi phát hiện thành một câu hỏi cho bạn, có ngữ cảnh, các lựa chọn với lợi và hại, và khuyến nghị kèm lý do.
- Đã quyết: Ngày 26/12 khoảng 14:01, bạn viết: "khi viết lại toàn bộ theo ASD-STE100, quét toàn bộ (dùng model fable, effor high) tài liệu, quy luật, hiến chương, quy tắc và quyết định (tôi có sót gì thì gợi ý nhé) hiện có để xem có gì phi logic không, có thể gộp nếu cần thiết không, và tôi muốn tự mình duyệt lại một lần toàn bộ nên hãy đặt câu hỏi (kèm ngữ cảnh), đưa ra các lựa chọn (kèm lợi và hại), rồi khuyến nghị của bạn (kèm lý do). Vì tôi là người khai sinh ra CyberOS nên tôi muốn mọi thứ sẽ phải tuân theo ý định của mình chứ không giao phó hoàn toàn việc quyết định cho bạn (AI, hay các agents khác)". Chỉ lời trên là ý của bạn. Đề xuất của chúng tôi, chờ bạn xác nhận: việc soát và câu trả lời của bạn đi trước việc viết lại; một thay đổi ý nghĩa có bản sửa đổi và Gate 1 riêng; việc viết lại sau đó không đổi ý nghĩa. Phạm vi soát (AGENTS.md, hiến chương, quyết định, sổ hiệu lực, văn bản gốc, đặc tả, kế hoạch, danh sách việc, ADR và các hướng dẫn) là đề xuất của agent điều phối gửi bạn. Quy tắc mới cho agent (mục 7 của "How agents work"): lựa chọn về ý nghĩa do bạn quyết, và cách đọc của agent ghi là "cách đọc của chúng tôi" cho đến khi bạn xác nhận.
- Rủi ro: thêm nhiều đợt câu hỏi cho bạn; việc viết lại bắt đầu muộn hơn. Quy tắc mới chạm quyền GOD bạn giao ngày 13/12 (DEC-505); quyết định này chưa nói chạm tới đâu, câu hỏi đó ở đợt đầu.
- Nếu muốn đổi: Viết lại trước, soát sau. Lợi: việc viết lại bắt đầu ngay. Hại: văn bản được viết lại hai lần khi bạn đổi ý nghĩa; người review khó phân biệt thay đổi câu chữ với thay đổi ý nghĩa.
- Nên xem lại: có

### DEC-629 - Xác nhận SHA-256 của baseline v0.15
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Câu hỏi chấp nhận baseline v0.15 trước đây chỉ ghi commit của gói, không ghi dấu kiểm tra nội dung (SHA-256) mà chính văn bản đòi.
- Đã quyết: Ngày 26/12 lúc 22:06, bạn chọn "Xác nhận SHA-256 này" (phương án được đề xuất) cho phần được chấp nhận có SHA-256 4d17a6ba... (485.212 byte). Điều kiện còn mở của DEC-626 đã xong.
- Rủi ro: không có rủi ro mới.
- Nếu muốn đổi: Chưa xác nhận. Lợi: bạn đọc lại văn bản trước. Hại: PR của bản sửa đổi v0.49 không ghép được.
- Nên xem lại: không

### DEC-630 - Nhật ký nạp với mọi địa chỉ email bị che
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-657 (theo cách đọc của chúng tôi)
- Chuyện gì: Nhật ký quyết định và nhật ký tiến độ có 25 chỗ ghi 4 địa chỉ email (của bạn, của người review trước đây, của giám khảo thứ ba, và hộp thư chung). Ba điều đã duyệt không cùng đúng được: bộ quét dừng khi gặp địa chỉ, nhật ký vào nguyên từng byte, và không lưu email của người không phải thành viên.
- Đã quyết: Ngày 26/12 lúc 22:06, bạn chọn "Che cả bốn địa chỉ" (phương án được đề xuất). Nhật ký vào ứng dụng là bản sao đã che mọi email, kèm SHA-256 và commit của bản gốc và danh sách chỗ đã che; điều này đổi việc nạp nguyên văn của DEC-620 cho các địa chỉ. Báo cáo và file bằng chứng vẫn giữ nguyên từng byte, như REQ-SRC-07 đã ghi. Văn bản đổi trong một bản sửa đổi nhỏ có Gate 1.
- Rủi ro: nhật ký trong ứng dụng không giống từng byte với bản gốc; ai cần địa chỉ phải mở kho mã.
- Nếu muốn đổi: Chỉ che hai địa chỉ của người không phải thành viên. Lợi: giữ nhiều văn bản gốc hơn. Hại: cần hai quy tắc, và mọi thành viên dự án đọc được địa chỉ của bạn.
- Nên xem lại: không

### DEC-631 - Năm phán quyết không ghi gói nạp theo cách đọc
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-657 (theo cách đọc của chúng tôi)
- Chuyện gì: Năm phán quyết Gate 1 cũ (DEC-082, 088, 090, 172, 286) không ghi gói việc nào, mà mỗi phán quyết nạp phải gắn với gói.
- Đã quyết: Ngày 26/12 lúc 22:06, bạn chọn "Theo cách đọc" (phương án được đề xuất): mỗi phán quyết áp cho mọi gói mà một phán quyết trước đã duyệt, tổng 81 mục duyệt. Cách đọc là của agent; bạn chọn phương án đó. Mỗi phán quyết nạp ghi rõ rằng dòng gốc không ghi gói và các gói là cách đọc của chúng tôi.
- Rủi ro: 81 mục duyệt dựa trên cách đọc; ở DEC-090 cách đọc này yếu.
- Nếu muốn đổi: Không gắn gói. Lợi: không ghi gì bạn chưa nói. Hại: 13 chấp nhận Gate 2 trỏ tới bản sửa đổi cũ hơn.
- Nên xem lại: không

### DEC-632 - Báo cáo review lưu trước khi duyệt thì được tính
- Loại: Quy tắc
- Trạng thái: Đã thay bằng DEC-657 (theo cách đọc của chúng tôi)
- Chuyện gì: Với 53 phán quyết cũ ở chế độ một người, cần một nguyên tắc: báo cáo review nào được tính.
- Đã quyết: Ngày 26/12 lúc 22:06, bạn chọn "Trước khi duyệt thì tính" (phương án được đề xuất). Báo cáo lưu trước khi duyệt được tính, cả khi vòng cuối đọc bản ngay trước các sửa lỗi nhẹ của chính vòng đó; trang của phán quyết ghi rõ bản đã đọc (lời của nhãn sẽ quyết trong bản sửa đổi nhỏ). Báo cáo viết sau khi duyệt không tính. Kết quả: 7 phán quyết có báo cáo, 43 mang dấu thiếu báo cáo, 3 mang dấu không có review. Câu trả lời của DEC-622 vẫn giữ.
- Rủi ro: các sửa cuối không ai review lại; ở 3 trong 4 trường hợp chúng đổi nội dung văn bản được duyệt.
- Nếu muốn đổi: Chỉ tính báo cáo trên đúng bản đã duyệt. Lợi: quy tắc đơn giản nhất. Hại: 4 phán quyết có review thật vẫn mang dấu thiếu.
- Nên xem lại: không

### DEC-633 - Hai câu trả lời của đợt GOD đầu chọn theo quán tính; từ nay hỏi từng câu có đánh số
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Ngày 26/12 lúc 23:15 bạn trả lời hai câu của đợt GOD đầu, rồi lúc 23:36 bạn viết rằng mình chọn theo quán tính, chưa đọc kỹ.
- Đã quyết: Bạn yêu cầu hỏi lại. Cách đọc của chúng tôi: hai câu trả lời đó không thành quyết định, và Câu 1 đến Câu 3 hỏi lại các ý đó. Từ nay câu hỏi về ý nghĩa được đánh số và hỏi từng câu cho đến hết; sau mỗi câu trả lời, các câu sau được tính lại; agent thêm câu khi cần để bạn không sót logic nào. Câu hỏi về giới hạn của ủy quyền vẫn mở; quy tắc của DEC-628 vẫn dùng, bạn chưa xác nhận.
- Rủi ro: nhiều lần hỏi hơn, mỗi lần một câu.
- Nếu muốn đổi: Hỏi theo đợt. Lợi: ít lần hỏi. Hại: dễ chọn theo quán tính.
- Nên xem lại: không

### DEC-634 - Lời ngày 13/12 là cấp quyền GOD
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Agent hiểu lời bạn ngày 13/12 (DEC-505) là giao việc; bạn chưa từng xác nhận cách hiểu đó.
- Đã quyết: Ngày 26/12 lúc 23:38, bạn chọn "Cấp quyền GOD" (không phải phương án được đề xuất). Ý của bạn lúc đó là cấp quyền GOD. Câu trả lời này không tự cấp quyền: chưa AI nào giữ GOD cho tới dòng cấp quyền.
- Rủi ro: không có rủi ro mới; cách đọc cũ trong DEC-505 được sửa.
- Nếu muốn đổi: Giao việc. Lợi: agent không bao giờ gạt được quy tắc. Hại: trái với ý bạn lúc đó.
- Nên xem lại: không

### DEC-635 - Hướng đi: AI giữ GOD đủ như bản đã duyệt
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu hỏi là từ nay AI có giữ quyền GOD trong kho mã CyberOS không, và giữ tới đâu.
- Đã quyết: Ngày 26/12 lúc 23:44, bạn viết ở ô "Other": "Cấp đủ như đã duyệt, vì trong quá trình làm việc agent đã phải qua quá trình BA (giãi thích ngữ cảnh và đặt câu hỏi, gợi ý lựa chọn kèm lợi hại, đưa ra khuyến nghị kèm lý do) với tôi rồi nên sau đó hoàn toàn có thể tự làm việc". Đây là hướng đi, chưa phải dòng cấp quyền: các bước của T-MERGE01-22 và dòng cấp quyền có mã god-grant làm trước; tới lúc đó không agent nào làm như người giữ GOD.
- Rủi ro: khi được cấp, AI ghi được phán quyết và quyết định thay bạn; bạn đọc lại sau.
- Nếu muốn đổi: Chỉ cấp để làm việc. Lợi: mọi quyết định vẫn là của bạn. Hại: nhiều việc chờ bạn hơn.
- Nên xem lại: có

### DEC-636 - Lựa chọn về ý nghĩa chưa qua bước BA thì hỏi bạn, việc khác vẫn chạy
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bản đã duyệt cho người giữ GOD ghi quyết định thay bạn cả về điều chưa từng hỏi; bạn chọn cấp đủ vì AI đã qua bước BA với bạn.
- Đã quyết: Ngày 27/12 lúc 00:07, bạn chọn "Hỏi, việc khác vẫn chạy" (phương án được đề xuất). Lựa chọn về ý nghĩa (đổi quy tắc, quyền của người dùng hay lời hứa với khách) mà bước BA chưa chốt thì người giữ GOD hỏi bạn; việc khác vẫn chạy. Điều bước BA đã chốt thì AI tự làm tới cùng. Văn bản GOD đã duyệt đổi trong một bản sửa đổi sau, có Gate 1.
- Rủi ro: agent tự phân biệt việc nào là lựa chọn về ý nghĩa; khi phân vân thì hỏi.
- Nếu muốn đổi: Tự quyết, báo lại. Lợi: không việc nào chờ. Hại: có lúc hệ thống chạy theo ý nghĩa bạn chưa duyệt.
- Nên xem lại: không

### DEC-637 - Buổi BA xong khi có bản ghi đủ câu
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Chưa văn bản nào nói một buổi BA xong lúc nào, để AI giữ GOD tự làm tiếp.
- Đã quyết: Ngày 27/12 lúc 00:11, bạn chọn "Có bản ghi đủ câu" (phương án được đề xuất). BA của một việc xong khi hồ sơ có tệp ghi từng câu hỏi như bạn đã thấy, câu trả lời bằng lời bạn, và dòng "không còn câu mở". AI giữ GOD chỉ tự làm trong phần tệp đó nói tới. Điều này hẹp hơn "cấp đủ như đã duyệt" ở Câu 2; văn bản GOD đã duyệt đổi trong một bản sửa đổi sau, có Gate 1.
- Rủi ro: thêm việc ghi; việc chưa có tệp thì chờ bạn.
- Nếu muốn đổi: Bạn nói "đủ" là xong. Lợi: bạn tự đóng từng buổi. Hại: thêm một bước của bạn ở mỗi việc.
- Nên xem lại: không

### DEC-638 - Trước Gate 1 của AI giữ GOD, review so văn bản với từng câu trả lời BA
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: AI giữ GOD ra Gate 1 thay bạn khi review độc lập báo 0 lỗi; chưa quy tắc nào bắt review so văn bản với câu trả lời BA của bạn.
- Đã quyết: Ngày 27/12 lúc 00:14, bạn chọn "Có, so từng điểm" (phương án được đề xuất). Bài review ghi mỗi điểm của văn bản đến từ câu trả lời nào của bạn; điểm không có câu trả lời, hoặc nói khác, được hỏi bạn trước Gate 1. Chỉ áp cho Gate 1. Văn bản đã duyệt đổi trong bản sửa đổi sau; chưa áp trước dòng cấp quyền.
- Rủi ro: mỗi bài review dài và tốn hơn; cần bản ghi BA.
- Nếu muốn đổi: Không, như đã duyệt. Lợi: nhanh. Hại: văn bản lệch ý bạn vẫn qua được với 0 lỗi.
- Nên xem lại: không

### DEC-639 - Với AI giữ GOD, bỏ hai điểm dừng mà bản ghi BA đã che
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bảy điểm dừng bạn chọn ngày 28/11 vẫn áp cho AI giữ GOD; bản đã duyệt lại cho AI ra phán quyết.
- Đã quyết: Ngày 27/12 lúc 00:32, bạn chọn "Bỏ hai điểm BA đã che" (phương án được đề xuất). Khi việc có bản ghi BA đủ câu: bỏ phán quyết Gate và đổi văn bản đã duyệt; chi tiền chỉ dừng khi vượt 200 USD một tháng. Bốn điểm kia giữ (đẩy cơ sở dữ liệu, phát hành, lựa chọn chưa định, việc đã bị từ chối); ban hành hiến chương vẫn là của bạn. Việc chưa có bản ghi vẫn dừng ở cả bảy. Văn bản đổi trong bản sửa đổi sau; chưa áp trước dòng cấp quyền.
- Rủi ro: bạn đọc phán quyết sau khi AI đã ra.
- Nếu muốn đổi: Giữ cả bảy. Lợi: mỗi phán quyết vẫn qua bạn. Hại: quyền bạn cho ở Câu 2 chỉ còn trên giấy.
- Nên xem lại: không

### DEC-640 - Trong ứng dụng, AI giữ GOD làm bốn bước ở mỗi Gate
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Ngày 26/12 lúc 02:06 bạn chọn tự làm cả bốn bước ở mỗi Gate trong ứng dụng (DEC-609); Câu 2 cho AI giữ GOD ra phán quyết thay bạn trong kho mã.
- Đã quyết: Ngày 27/12 lúc 00:34, bạn chọn "AI giữ GOD làm" (phương án được đề xuất). Với việc có bản ghi BA đủ câu, AI giữ GOD làm cả bốn bước thay bạn (xuất gói review, tải báo cáo lên, ghi review, ra phán quyết) khi review độc lập báo 0 lỗi; mọi việc được ghi là làm thay bạn. Điều này đổi DEC-609 cho loại việc đó, từ dòng cấp quyền và sau bản sửa đổi sau; tới lúc đó DEC-609 vẫn giữ.
- Rủi ro: các AI làm ra sản phẩm cũng nghiệm thu nó; bằng chứng yếu hơn của một người.
- Nếu muốn đổi: Bạn làm cả bốn bước. Lợi: review và phán quyết do một người giữ. Hại: việc chờ khi bạn vắng.
- Nên xem lại: không

### DEC-641 - Tới dòng cấp quyền, agent theo danh sách như người giữ GOD
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Tới khi có dòng cấp GOD, bốn nguồn quy tắc khác nhau nói agent khi nào phải hỏi bạn.
- Đã quyết: Ngày 27/12 lúc 00:36, bạn chọn "Danh sách như người giữ" (phương án được đề xuất). Agent tự làm, trừ các việc mà người giữ GOD cũng hỏi bạn trước và các điểm dừng còn lại sau Câu 6; không ghi phán quyết hay quyết định thay bạn; không gạt quy tắc. Danh sách ghi một lần trong AGENTS.md; muốn đổi phải có bạn duyệt. Câu hỏi về giới hạn của ủy quyền ngày 13/12 đã xong.
- Rủi ro: triển khai, đổi hệ thống thật, tạo hạ tầng và đổi cài đặt từ xa không còn chờ bạn, trừ khi rơi vào một dòng.
- Nếu muốn đổi: Theo quy tắc chung. Lợi: chặt nhất. Hại: nhiều câu hỏi nhất; trái lời bạn ngày 13/12.
- Nên xem lại: không

### DEC-642 - Agent phụ chỉ dùng GOD khi đề bài nêu tên
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Văn bản chỉ nói một agent phụ (phiên review) được dùng GOD; các agent phụ khác dùng chung tài khoản nhưng chưa có quy tắc.
- Đã quyết: Ngày 27/12 lúc 00:43, bạn chọn "Agent phụ được nêu tên" (phương án được đề xuất). Agent phụ chỉ dùng quyền GOD khi đề bài của phiên chính nêu rõ việc đó; agent phụ khác chuẩn bị, tìm rồi trả kết quả. Văn bản đổi trong bản sửa đổi sau; chưa áp trước dòng cấp quyền.
- Rủi ro: phiên chính tự xét agent nào được nêu; bạn không duyệt từng đề bài.
- Nếu muốn đổi: Chỉ phiên chính và ghi hồ sơ. Lợi: một nơi chịu trách nhiệm. Hại: phiên chính thành chỗ nghẽn.
- Nên xem lại: không

### DEC-643 - Cấp GOD không hết hạn hằng tháng; thu quyền là ngưng ngay
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bản đã duyệt cho lần cấp GOD hết ở buổi rà soát hằng tháng nếu bạn không gia hạn (đề xuất của agent ngày 12/12).
- Đã quyết: Ngày 27/12 lúc 00:48, bạn viết ở ô "Other": "tôi đang thắc mắc vì sao GOD phải hết hạn và cấp lại hàng tháng? Tôi muốn cấp là cấp, còn tháo (revoke) là ngưng ngay (nhưng vẫn có cơ chế ngăn không cho xoá khi đang còn gì chạy dang dở sẽ bịảnh hướng)". Lần cấp giữ tới khi bạn thu; thu là ngưng ngay, có cơ chế giữ việc đang dở. Văn bản đã duyệt và hiến chương đổi trong bản sửa đổi sau; hiến chương cần bạn ban hành.
- Rủi ro: quyền bị quên vẫn còn trong hồ sơ tới khi bạn thu.
- Nếu muốn đổi: Ngày hết hạn do máy kiểm. Lợi: quyền tự tắt. Hại: việc của AI dừng giữa chừng khi bạn gia hạn trễ.
- Nên xem lại: không

### DEC-644 - Thu GOD khi AI đang làm dở: ngưng ngay, giữ việc dở
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Văn bản cho bạn thu quyền ngay, nhưng không nói gì về việc AI đang làm dở.
- Đã quyết: Ngày 27/12 lúc 00:50, bạn chọn "Ngưng ngay, giữ việc dở" (phương án được đề xuất). AI mất quyền ngay, không làm thêm bước nào; việc dở được giữ và liệt kê; chưa xử lý hết danh sách thì chưa xoá được tài khoản AI; một bước đang ghi dữ liệu chạy xong hoặc hoàn lại rồi mới dừng. Văn bản đổi trong bản sửa đổi sau.
- Rủi ro: việc dở nằm chờ tới khi bạn giao người khác hoặc huỷ; phải xây thêm.
- Nếu muốn đổi: Bạn chọn mỗi lần thu. Lợi: linh hoạt. Hại: thêm một bước lúc gấp.
- Nên xem lại: không

### DEC-645 - Khi không liên lạc được với bạn, AI giữ GOD chỉ được khóa lại
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Chưa văn bản nào nói ai làm gì khi bạn vắng và có việc gấp; hướng dẫn cho khách hứa sửa lỗi bảo mật nghiêm trọng trong 7 ngày.
- Đã quyết: Ngày 27/12 lúc 00:52, bạn chọn "AI chỉ được khóa lại" (phương án được đề xuất). AI giữ GOD chỉ làm việc thu hẹp quyền và lấy lại được (thu một khóa, tắt một việc tự động, khóa một nhánh), rồi báo bạn ngay. Phát hành và chi tiền vẫn chờ bạn. Văn bản đổi trong bản sửa đổi sau.
- Rủi ro: AI tự xét thế nào là gấp; khóa nhầm thì việc dừng tới khi bạn về; bản sửa lỗi vẫn chờ.
- Nếu muốn đổi: Một người thứ hai. Lợi: bản sửa tới được khách khi bạn vắng. Hại: thêm một người giữ quyền mạnh.
- Nên xem lại: không

### DEC-646 - Ở sản phẩm, AI giữ GOD giữ quyền như đã duyệt
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-785, DEC-855 và DEC-856 (giới hạn của AI giữ GOD)
- Chuyện gì: Ở sản phẩm, chủ tổ chức cấp được GOD cho AI; khi đó AI ra được phán quyết, nghiệm thu và duyệt yêu cầu thay chủ.
- Đã quyết: Ngày 27/12 lúc 00:55, bạn chọn "Giữ như đã duyệt" (phương án được đề xuất). Chủ nào cấp GOD cho AI thì tự chịu trách nhiệm. Không sửa văn bản hay mã.
- Rủi ro: sau một lần cấp, AI quyết thay chủ ở bản cài đó; lời hứa rằng hai Gate do người quyết không còn đúng theo mặc định.
- Nếu muốn đổi: Mặc định tắt, chủ tự bật. Lợi: khách được bảo vệ sẵn. Hại: thêm một giới hạn bạn đã từ chối ngày 2/12.
- Nên xem lại: không

### DEC-647 - Ở sản phẩm, AI giữ GOD không cấp, không thu GOD và không đổi chủ
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-811 (với người)
- Chuyện gì: Ở sản phẩm, mọi bên giữ GOD, người hay AI, cấp và thu được GOD và đổi được chủ, kể cả đưa một AI lên làm chủ.
- Đã quyết: Ngày 27/12 lúc 00:58, bạn chọn "Người được, AI thì không" (phương án được đề xuất). Một AI hay việc tự động giữ GOD không cấp, không thu GOD, không đổi chủ, không thành chủ; ứng dụng từ chối ở mọi bản cài. Người giữ GOD vẫn làm được. Theo cách đọc của chúng tôi, điều này đổi một phần lời bạn ngày 2/12 và lựa chọn ngày 7/12 và 13/12. Cần một bản sửa đổi có Gate 1 và sửa mã.
- Rủi ro: một người giữ GOD vẫn khóa được chủ.
- Nếu muốn đổi: Giữ như hiện nay. Lợi: không sửa gì. Hại: một AI giữ GOD gỡ được chủ ở mọi khách.
- Nên xem lại: không

### DEC-648 - Ở sản phẩm, việc tự động giữ GOD không xóa hẳn và không đổi quyền truy cập khi chưa có người duyệt
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Ở sản phẩm, việc tự động giữ GOD (ví dụ việc chạy theo lịch) làm mọi việc GOD theo bản báo rủi ro đã duyệt lúc cấp, không chờ ai.
- Đã quyết: Ngày 27/12 lúc 01:02, bạn chọn "Xóa hẳn thì chờ người" (phương án được đề xuất). Việc tự động giữ GOD không xóa vĩnh viễn và không đổi quyền truy cập của ai; các việc đó chờ một người duyệt. Việc khác vẫn chạy ngay. Theo cách đọc của chúng tôi, điều này đổi lời bạn ngày 2/12 và lựa chọn ngày 3/12. Cần một bản sửa đổi có Gate 1 và sửa mã.
- Rủi ro: việc chạy đêm dừng ở các việc này tới khi có người duyệt.
- Nếu muốn đổi: Giữ như hiện nay. Lợi: việc tự động không bao giờ dừng. Hại: một việc bị văn bản xấu dẫn dắt xóa vĩnh viễn hoặc khóa người dùng trước khi ai kịp thấy.
- Nên xem lại: không

### DEC-649 - Kiểm tra danh tính commit của tổ chức đọc tới 1.000 commit
- Loại: Kỹ thuật nội bộ
- Trạng thái: Còn hiệu lực
- Chuyện gì: PR 752 có 466 commit, mà kiểm tra danh tính commit của tổ chức chỉ đọc 250 commit nên từ chối PR này.
- Đã quyết: Ngày 27/12 lúc 01:03, bạn chọn "Sửa kiểm tra" (phương án được đề xuất). Kiểm tra đọc đủ mọi commit, tối đa 1.000; quy tắc cho từng commit giữ nguyên. Bạn đã đẩy bản sửa; đó là PR 37 của kho .github, đã gộp lúc 02:46 ngày 27/12; sau đó PR 752 đã gộp.
- Rủi ro: đây là kiểm tra bắt buộc ở mọi kho mã; sai thì chặn hoặc cho qua nhầm ở khắp nơi.
- Nếu muốn đổi: Tách PR làm hai. Lợi: không đụng kiểm tra chung. Hại: phần đầu hỏng ít nhất 11 bài thử, phải sửa và soát lại; bạn duyệt hai lần.
- Nên xem lại: không

### DEC-650 - Sửa nghĩa và viết lại trong một gói cho mỗi nhóm; sau cùng chỉ giữ bản chuẩn hiện tại (phạm vi chưa định)
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 18 hỏi nên viết lại văn bản theo ASD-STE100 trước hay sau khi bạn trả lời các câu hỏi về nghĩa.
- Đã quyết: Ngày 27/12 lúc 01:09, bạn viết ở ô "Other": lựa chọn 4 ("Gộp vào một lần") phù hợp nhất. Vậy sửa nghĩa, gộp quy tắc và viết lại trong một gói cho mỗi nhóm; bỏ quy tắc "chỉ đổi chữ" và công cụ kiểm tra của nó, như lựa chọn đó nói. Ngoài ra, sau khi trả lời tất cả các câu hỏi, bạn muốn xóa toàn bộ lịch sử trước đây và chỉ giữ bản chuẩn duy nhất hiện tại, vì chưa phát hành phiên bản đầu tiên. Đây là hướng đi, phạm vi còn mở: Câu 18b hỏi "lịch sử" gồm những gì. Hiện chưa xóa gì; chỉ xóa khi mọi câu hỏi đã có câu trả lời (cách đọc của chúng tôi: và khi bản chuẩn đã được duyệt; theo DEC-651, trước khi xóa thật bạn nhận danh sách cụ thể và được hỏi lại).
- Rủi ro: xóa lịch sử thì không còn dấu vết vì sao một quy tắc có mặt.
- Nếu muốn đổi: Giữ lịch sử. Lợi: còn dấu vết mọi quyết định. Hại: sau này sửa lại phải quét mọi lần đổi ý.
- Nên xem lại: không

### DEC-651 - Xóa hồ sơ cũ khỏi kho mã, giữ git
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 18b hỏi lịch sử cũ bị xóa tới mức nào: hồ sơ (647 quyết định, hơn 4.200 dòng tiến độ, gần 4.800 tệp) và git (hơn 7.000 commit).
- Đã quyết: Ngày 27/12 lúc 01:15, bạn chọn "Xoá hồ sơ, giữ git" (phương án được đề xuất). Kho mã chỉ còn bản chuẩn; agent không đọc lịch sử git để tìm quy tắc. Trước khi xóa thật, bạn nhận danh sách cụ thể và được hỏi lại. Hiện chưa xóa gì. Phải đổi quy tắc giữ hồ sơ trong hiến chương và sửa công cụ đang đọc hồ sơ cũ.
- Rủi ro: hồ sơ cũ vẫn nằm trong git, ai đọc được kho thì xem được.
- Nếu muốn đổi: Kho mới, kho cũ khóa lại. Lợi: kho đang dùng sạch hoàn toàn. Hại: phải dựng lại cài đặt, khóa và kiểm tra GitHub.
- Nên xem lại: không

### DEC-652 - Khóa truy cập của AI sống tối đa 366 ngày, thu GOD thì thu khóa ngay
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực
- Chuyện gì: AI vào GitHub bằng khóa truy cập do bạn tạo; văn bản cũ cho khóa hết ở buổi rà soát tháng.
- Đã quyết: Ngày 27/12 lúc 01:21, bạn viết ở ô "Other": khóa tạo với thời hạn tối đa 366 ngày; nhắc trước khi hết 2 tuần, 1 tuần, 3 ngày, 1 ngày và khi đã hết; khi GOD bị thu thì khóa cũng bị thu ngay (tự động hoặc là bước bắt buộc trước khi thu). Theo cách đọc của chúng tôi: quyền ngưng ngay, còn việc thu chỉ xong khi mọi khóa đã bị thu.
- Rủi ro: khóa bị lộ sống tới khi hết hạn hoặc bị thu.
- Nếu muốn đổi: Hạn cố định 90 ngày. Lợi: khóa bị lộ tự chết sớm hơn. Hại: bạn tạo khóa mới khoảng bốn lần mỗi năm.
- Nên xem lại: không

### DEC-653 - Buổi rà soát tháng đọc lại các lần cấp GOD, không làm hết quyền
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (DEC-768: công cụ lập báo cáo tháng, sau bản sửa hiến chương)
- Chuyện gì: Lần cấp GOD không còn hết hạn (DEC-643); câu hỏi là buổi rà soát tháng còn làm gì với nó.
- Đã quyết: Ngày 27/12 lúc 01:24, bạn chọn "Đọc lại, không hết quyền" (phương án được đề xuất). Buổi rà soát liệt kê lần cấp và các dòng AI ghi thay bạn; bạn ghi một dòng "đã đọc". Quá một tháng chưa đọc thì công cụ cảnh báo ở mỗi phiên; không quyền nào dừng. Hiến chương và công cụ đổi trong bản sửa đổi sau.
- Rủi ro: cảnh báo không dừng được gì; việc đọc là của bạn mỗi tháng.
- Nếu muốn đổi: Chưa đọc thì AI tạm dừng. Lợi: việc đọc lại được máy giữ. Hại: gần với việc hết hạn mà bạn không muốn.
- Nên xem lại: không

### DEC-654 - Ở sản phẩm, AI giữ GOD không gạt được quy tắc "chỉ làm trong trình duyệt"
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Việc của chủ đổi quyền truy cập hoặc bí mật chỉ làm trong trình duyệt; theo văn bản, việc GOD gạt được quy tắc này.
- Đã quyết: Ngày 27/12 lúc 01:27, bạn chọn "AI không gạt được" (phương án được đề xuất). AI hay việc tự động giữ GOD không gạt được quy tắc này; người giữ GOD vẫn gạt được, có lời báo rủi ro. Theo cách đọc của chúng tôi, điều này đổi một phần lời bạn ngày 2/12 và 7/12 và lựa chọn ngày 13/12 và 25/12. Cần sửa văn bản và mã.
- Rủi ro: các việc này chờ một người.
- Nếu muốn đổi: Đúng như văn bản. Lợi: không sửa gì. Hại: một lần duyệt nhầm đủ để AI khóa người hay thêm tài khoản.
- Nên xem lại: không

### DEC-655 - Ở sản phẩm, chủ mới xác nhận từng quyền GOD sau bàn giao
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Sau khi chủ bàn giao vai trò, mọi quyền GOD còn giữ tới khi chủ mới thu; hồ sơ vẫn ghi người duyệt cũ.
- Đã quyết: Ngày 27/12 lúc 01:32, bạn chọn "Chủ mới xác nhận quyền" (phương án được đề xuất). Bàn giao giữ mọi quyền; ở lần đăng nhập đầu, chủ mới xác nhận hoặc thu từng quyền, và quyền được xác nhận ghi chủ mới là người duyệt. Cần xây thêm.
- Rủi ro: trước khi chủ mới xác nhận, quyền cũ vẫn chạy với người duyệt cũ.
- Nếu muốn đổi: Giữ như hiện nay. Lợi: không phải xây. Hại: chủ mới có thể không biết một AI đang giữ GOD.
- Nên xem lại: không

### DEC-656 - Giới hạn của GOD nằm trong một danh sách đóng
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Các giới hạn của GOD nằm rải ở nhiều văn bản; hiến chương đếm 7, cộng lại hơn 10.
- Đã quyết: Ngày 27/12 lúc 01:33, bạn chọn "Một danh sách đóng" (phương án được đề xuất). GOD gạt được mọi quy tắc, trừ các dòng của một danh sách duy nhất. Agent gộp danh sách; dòng nào là lời bạn thì nêu như sự việc, các dòng khác hỏi bạn từng câu.
- Rủi ro: bạn quyết lại các dòng không phải lời bạn.
- Nếu muốn đổi: Bỏ giới hạn không bắt buộc. Lợi: quy tắc một câu. Hại: người giữ GOD, kể cả AI, sửa được hồ sơ GOD.
- Nên xem lại: không

### DEC-657 - Không nạp hồ sơ cũ của CyberOS vào ứng dụng
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Ngày 26/12 bạn chọn nạp toàn bộ hồ sơ cũ vào bản cài của CyberSkill (DEC-608); ở Câu 18 và 18b bạn chọn xóa hồ sơ cũ khỏi kho mã.
- Đã quyết: Ngày 27/12 lúc 01:50, bạn chọn "Không nạp hồ sơ cũ" (phương án được đề xuất). Bản cài của CyberSkill bắt đầu từ bản chuẩn. Bản sửa đổi v0.50 được hủy, không hỏi Gate 1; việc T-V049-01 không gộp vào nhánh chính; các nhánh vẫn giữ, không xóa gì. Hiến chương (C-30, C-32) đổi sau và bạn ban hành lại.
- Rủi ro: ứng dụng không trả lời được "ai đã duyệt gì, khi nào" trước lần cắt.
- Nếu muốn đổi: Chỉ nạp lời nghiệm thu. Lợi: ứng dụng cho thấy việc nào đã được nghiệm thu thật. Hại: vẫn là lịch sử trong ứng dụng.
- Nên xem lại: không

### DEC-658 - Lần cắt diễn ra ngay khi bạn duyệt bản chuẩn
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: 15 gói việc của SDD đã duyệt và chưa nghiệm thu; chúng được xây theo văn bản hiện nay.
- Đã quyết: Ngày 27/12 lúc 01:51, bạn chọn "Ngay khi duyệt bản chuẩn" (phương án được đề xuất). Tệp bằng chứng của các gói đang chờ ở lại tới Gate 2 của chúng; một review so mỗi gói với bản chuẩn. Việc đang làm dở gộp xong trước lần cắt.
- Rủi ro: thêm một review cho mỗi gói đang chờ.
- Nếu muốn đổi: Sau Gate 2 cuối của SDD. Lợi: không so lại gói nào. Hại: văn bản cũ và các mâu thuẫn của nó vẫn điều khiển việc xây lâu hơn.
- Nên xem lại: không

### DEC-659 - Sau lần cắt, văn bản chỉ nêu quy tắc hiện tại
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Sổ quyết định chỉ thêm dòng; văn bản thêm câu mới mà không bỏ câu cũ.
- Đã quyết: Ngày 27/12 lúc 01:53, bạn chọn "Chỉ nêu quy tắc hiện tại" (phương án được đề xuất). Mỗi thay đổi sửa thẳng câu trong bản chuẩn và xóa câu cũ; một nhật ký ngắn ghi ai đổi gì, khi nào, theo câu trả lời nào; git giữ bản cũ. Phải sửa hiến chương và công cụ kiểm "chỉ thêm dòng".
- Rủi ro: muốn biết vì sao một quy tắc từng khác thì phải xem nhật ký.
- Nếu muốn đổi: Giữ sổ chỉ thêm dòng. Lợi: không sửa công cụ. Hại: vấn đề bạn nêu ở Câu 18 quay lại.
- Nên xem lại: không

### DEC-660 - Gộp 274 bước cấu trúc dữ liệu trước bản đầu
- Loại: Kỹ thuật nội bộ
- Trạng thái: Còn hiệu lực (DEC-866: tin của đội được xuất ra rồi nạp lại)
- Chuyện gì: Mỗi bản cài mới chạy 274 bước thay đổi cấu trúc dữ liệu; chưa khách nào có bản cài.
- Đã quyết: Ngày 27/12 lúc 01:54, bạn chọn "Gộp trước bản đầu" (phương án được đề xuất). Một cấu trúc khởi đầu thay 274 bước; một phép so sánh chứng minh kết quả giống hệt. Hai cơ sở dữ liệu của CyberSkill dựng lại, và bạn tự đẩy cơ sở dữ liệu chính.
- Rủi ro: nếu so sánh sót, một khác biệt nhỏ lọt vào bản đầu.
- Nếu muốn đổi: Giữ 274 bước. Lợi: không rủi ro khác biệt. Hại: khách cài lâu hơn.
- Nên xem lại: không

### DEC-661 - So phần quyền và bảo mật với mã trước khi viết bản chuẩn
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bản chuẩn sẽ viết từ văn bản và câu trả lời của bạn; lần rà soát này chưa đọc mã.
- Đã quyết: Ngày 27/12 lúc 01:56, bạn chọn "So phần quyền và bảo mật" (phương án được đề xuất). Các quy tắc về ai được làm gì (quyền cao nhất, phán quyết, lời duyệt, truy cập dữ liệu, khóa) được so với mã; phần còn lại dựa vào các phép thử đã có.
- Rủi ro: phần còn lại có thể còn chỗ văn bản khác mã.
- Nếu muốn đổi: So toàn bộ. Lợi: tìm được mọi chỗ khác nhau. Hại: việc lớn nhất; bản chuẩn chờ lâu hơn.
- Nên xem lại: không

### DEC-662 - Ở kho .github, chỉ người có tên giữ đường tắt; AI thì không
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực
- Chuyện gì: Ở kho .github, bạn, mọi chủ tổ chức và mọi quản trị kho gộp hay đẩy thẳng được, không cần ai duyệt.
- Đã quyết: Ngày 27/12 lúc 01:58, bạn chọn "Người giữ, AI thì không" (phương án được đề xuất). Đường tắt ghi theo tên: bạn và các chủ là người; bỏ hai vai trò, nên AI không có. Bạn đổi cài đặt sau dòng này. Như phương án nói, điều này đổi một phần lựa chọn 10/12.
- Rủi ro: một chủ là người bị chiếm vẫn gỡ được bước kiểm tra; chủ nào cũng sửa lại được danh sách.
- Nếu muốn đổi: Giữ như bạn đã chọn. Lợi: khi bạn vắng, một chủ khác sửa gấp được. Hại: tài khoản chủ bị chiếm hay AI bị dẫn sai gỡ được bước kiểm tra.
- Nên xem lại: không

### DEC-663 - Tắt quyền bỏ qua bước duyệt phát hành
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bước duyệt phát hành bật từ 23/12, nhưng cài đặt vẫn cho quản trị bỏ qua.
- Đã quyết: Ngày 27/12 lúc 02:00, bạn chọn "Tắt quyền bỏ qua" (phương án được đề xuất). Bạn tắt cài đặt đó ở bản phát hành của sản phẩm và của bộ công cụ; mỗi bản phát hành chờ bạn duyệt. Bạn đổi cài đặt sau dòng này.
- Rủi ro: khi bạn vắng, không ai phát hành được, kể cả bản vá bảo mật hứa trong 7 ngày.
- Nếu muốn đổi: Giữ, ghi là rủi ro. Lợi: một chủ khác phát hành được bản vá gấp. Hại: tài khoản chủ bị chiếm hay AI bị dẫn sai phát hành được bản mà khách cài.
- Nên xem lại: không

### DEC-664 - Kho cyberos tạm thời vẫn công khai
- Loại: Ghi nhận
- Trạng thái: Còn hiệu lực
- Chuyện gì: Kho cyberos công khai và không có giấy phép; bản đã duyệt đòi kho riêng tư trước lần cấp GOD cho AI.
- Đã quyết: Ngày 27/12 lúc 02:03, bạn viết ở ô "Other": hiện bạn chưa muốn chuyển kho thành riêng tư vì sẽ tốn rất nhiều chi phí chạy CI/CD, và các tính năng dự định bán cũng chưa xây. Theo cách đọc của chúng tôi, điều kiện đã duyệt cho lần cấp GOD chưa đổi; Câu 22b và 22c hỏi tiếp.
- Rủi ro: người ngoài vẫn đọc và chép được mã, sổ quyết định và các tệp có địa chỉ email.
- Nếu muốn đổi: Chuyển ngay sau khi kiểm. Lợi: người ngoài thôi đọc được mã. Hại: có thể tốn phí.
- Nên xem lại: không

### DEC-665 - Khóa GitHub của bạn cần chạm vân tay mỗi lần dùng
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực
- Chuyện gì: Khóa và đăng nhập của tài khoản GitHub của bạn nằm sẵn trên máy, không mật khẩu; chỉ quy tắc agent tự giữ ngăn lại.
- Đã quyết: Ngày 27/12 lúc 02:05, bạn chọn "Chạm tay mỗi lần dùng" (phương án được đề xuất). Khóa chuyển vào chip bảo mật của máy, mỗi lần dùng cần một chạm vân tay; đăng nhập sẵn ở dòng lệnh được gỡ, bạn duyệt trên trình duyệt. Bạn làm việc này; agent đưa một hướng dẫn ngắn.
- Rủi ro: thêm một chạm ở mỗi lần đẩy, ở mọi dự án trên máy.
- Nếu muốn đổi: Giữ như hiện nay. Lợi: không đổi gì. Hại: mọi lời duyệt mang tên bạn có thể do một phiên agent bị dẫn sai tạo ra.
- Nên xem lại: không

### DEC-666 - Bước kiểm tra chặn thay đổi mã của agent khi chưa có review độc lập
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Thay đổi thường của agent tự gộp khi kiểm tra tự động qua; không công cụ nào kiểm bài review có thật không.
- Đã quyết: Ngày 27/12 lúc 02:07, bạn chọn "Có, máy kiểm" (phương án được đề xuất). Bước kiểm tra chặn thay đổi mã của agent khi chưa có bài review độc lập cho đúng bản cuối. Đây là thay đổi nguy hiểm, cần lời duyệt của bạn.
- Rủi ro: chặn được sự quên, không chặn bài review giả cố ý.
- Nếu muốn đổi: Không, giữ là lời hứa. Lợi: gộp nhanh nhất. Hại: một phiên agent vội gộp được mã chưa ai review.
- Nên xem lại: không

### DEC-667 - Đóng phần việc ai/, không chuyển, không review
- Loại: Ghi nhận
- Trạng thái: Còn hiệu lực
- Chuyện gì: Phần việc ai/ chờ bạn review từ tháng 10; DEC-116 chuyển nó sang kho riêng, DEC-129 giữ nó chờ review.
- Đã quyết: Ngày 27/12 lúc 02:10, bạn viết ở ô "Other": [one clause not published], và các phần việc đó cũng không dùng lại được (một ý không công bố, vì kho mã công khai). Theo cách đọc của chúng tôi: đóng, không chuyển, không review. Lần đọc lúc 02:12: các yêu cầu gộp của phần việc đó đã đóng từ tháng 10 và 11; việc đọc quyền truy cập của kho đã xong.
- Rủi ro: không có.
- Nếu muốn đổi: Chuyển ngay, review sau. Lợi: phần việc còn nguyên. Hại: bạn tạo một kho mới.
- Nên xem lại: không

### DEC-668 - Chỉ người bạn nêu tên giữ quyền ghi trên cyberos
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (DEC-716: câu về người khác duyệt chỉ áp cho người Stephen nêu tên)
- Chuyện gì: Quy tắc cũ cấm tài khoản khác ghi "cho tới khi" một điều kiện đạt; điều kiện đạt ngày 16/10, chưa có quy tắc tiếp theo.
- Đã quyết: Ngày 27/12 lúc 02:12, bạn chọn "Chỉ người bạn nêu tên" (phương án được đề xuất). Chỉ tài khoản agent và người bạn nêu tên trong một dòng quyết định được ghi; mỗi thay đổi vẫn cần người khác duyệt; thành viên khác chỉ đọc và phân loại. Theo cách đọc của chúng tôi, hai chủ tổ chức giữ quyền quản trị theo vai trò.
- Rủi ro: chủ tổ chức chưa nêu tên vẫn có quyền quản trị theo vai trò.
- Nếu muốn đổi: Mở cho kỹ sư, qua duyệt. Lợi: nhóm góp mã được ngay. Hại: nhiều tài khoản phải bảo vệ hơn.
- Nên xem lại: không

### DEC-669 - Các ứng dụng gắn vào tổ chức: ổn, và xem mục không tên
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực
- Chuyện gì: Sau lần dọn ngày 26/12 còn 7 mục; bốn ứng dụng vẫn vào được mọi kho; một mục không có tên.
- Đã quyết: Ngày 27/12 lúc 02:13, bạn chọn "Ổn, và xem mục không tên" (phương án được đề xuất). Sáu ứng dụng có tên giữ như lần đọc 12:14. Bạn mở trang cài đặt một lần, xem mục không tên là gì; nếu không ai nhận thì gỡ.
- Rủi ro: bốn ứng dụng vẫn vào được mọi kho, kể cả kho mới.
- Nếu muốn đổi: Chưa xong, thu hẹp tiếp. Lợi: một khóa ứng dụng bị lộ chỉ chạm được vài kho. Hại: thêm thao tác cài đặt của bạn.
- Nên xem lại: không

### DEC-670 - Chỉ bốn loại cài đặt cần dòng ghi trước
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Quy tắc 12/10 (DEC-122) đòi một dòng trước và một dòng đọc lại sau cho mọi thay đổi cài đặt; quy tắc đã bị lỡ ít nhất bốn lần.
- Đã quyết: Ngày 27/12 lúc 02:16, bạn chọn "Ghi trước cho bốn loại" (phương án được đề xuất). Dòng ghi trước chỉ bắt buộc cho: kho công khai hay riêng tư; ai có đường tắt; các kiểm tra bắt buộc; vai trò chủ hoặc quản trị. Cài đặt khác chỉ cần dòng đọc lại sau.
- Rủi ro: duyệt phát hành, ứng dụng gắn vào tổ chức và quyền của token nằm ngoài bốn loại.
- Nếu muốn đổi: Giữ quy tắc cũ. Lợi: quy tắc chặt nhất. Hại: quy tắc đã bị lỡ nhiều lần.
- Nên xem lại: không

### DEC-671 - Bản đầu (2026.12.1) là SDD hoàn thiện; CHAT và EVOLVE xây song song sau đó
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-697 và DEC-699 (phạm vi bản đầu)
- Chuyện gì: Ngày 29/11 bạn chọn bản phát hành đầu gồm hai module SDD và EVOLVE (DEC-329); EVOLVE chưa có mã nào.
- Đã quyết: Ngày 27/12 lúc 02:24, bạn viết ở ô "Other": bạn đã đổi ý định; bản đầu (2026.12.1) là SDD hoàn thiện; bạn muốn gấp rút hoàn thiện trong vòng 1-2 ngày nữa; sau đó module CHAT và EVOLVE được xây song song tiếp. Thời gian là mong muốn của bạn, ghi bằng lời bạn. Điều này đổi phạm vi bản đầu của DEC-329; các phần khác của DEC-329 và thứ tự của DEC-359 giữ nguyên, CHAT và EVOLVE nay xây song song (theo cách đọc của chúng tôi).
- Rủi ro: bản đầu không có EVOLVE; văn bản đã duyệt về phạm vi bản đầu phải sửa.
- Nếu muốn đổi: Hai module, như đã chọn. Lợi: khách nhận sản phẩm trọn. Hại: khách đầu tiên đến muộn hơn.
- Nên xem lại: không

### DEC-672 - Kho cyberos chuyển riêng tư sau bản SDD; cảnh báo ở ngay trong cyberos
- Loại: Bảo mật
- Trạng thái: Đã sửa bởi DEC-750 (kho chuyển riêng tư khi bạn quyết, không theo bản SDD)
- Chuyện gì: Kho cyberos còn công khai (DEC-664); bản đã duyệt đòi cảnh báo tự động trước lần cấp GOD, và cảnh báo chỉ chạy khi kho riêng tư.
- Đã quyết: Ngày 27/12 lúc 02:33, bạn viết ở ô "Other": sau khi phát hành SDD bạn sẽ chuyển kho thành riêng tư, nên bạn vẫn muốn cảnh báo ngay trong cyberos. Cảnh báo giữ như đã xây (bạn xác nhận ở DEC-675), nên lần cấp GOD chờ tới khi kho riêng tư, sau bản SDD; câu này cũng trả lời Câu 22c. Việc kiểm 11 điểm và việc bạn chuyển kho còn mở.
- Rủi ro: tới lúc đó lần cấp GOD cho AI chưa làm được, và người ngoài vẫn đọc được kho.
- Nếu muốn đổi: Cảnh báo ở kho riêng nhỏ. Lợi: lần cấp không chờ. Hại: thêm một kho và một khóa đọc.
- Nên xem lại: không

### DEC-673 - Bản 2026.12.1 cho CyberSkill dùng trước
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bản 2026.12.1 chưa có điều khoản bản quyền, nên chưa cho khách quyền sử dụng; luật sư phải viết.
- Đã quyết: Ngày 27/12 lúc 02:37, bạn chọn "CyberSkill dùng trước" (phương án được đề xuất). Bản 2026.12.1 dành cho bản cài của CyberSkill và bản cài thử; khách đầu nhận một bản sau, có điều khoản. Theo cách đọc của chúng tôi, chỉ việc người ngoài cài thử (DEC-220) dời sang bản cho khách; các phần khác của DEC-220 không đổi.
- Rủi ro: chưa khách nào dùng được bản 2026.12.1; người ngoài thử hướng dẫn cài muộn hơn.
- Nếu muốn đổi: Cho khách đầu tiên. Lợi: một bản, một câu chuyện. Hại: chờ luật sư, một kênh giao riêng và một người ngoài cài thử.
- Nên xem lại: không

### DEC-674 - Bản thử 1 dựng trong tháng 12 trên mã hiện có; số văn bản đổi sau bản đầu
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-686 (phần số văn bản: số mới đến cùng bản chuẩn, trước bản đầu); DEC-863 (bản đầu tên 2027.1.1)
- Chuyện gì: Tên bản lấy tháng dựng bản thử đầu. Câu 30b hỏi hai lần: lần đầu (02:41, bạn chọn "Đổi số tài liệu trước") câu hỏi nói sai rằng bạn đã xếp việc đổi số trước bản thử đầu, và thiếu một lựa chọn; lần hai thay lần đầu.
- Đã quyết: Ngày 27/12 lúc 02:44, bạn chọn "Có, dựng trong tháng 12" (phương án được đề xuất). Bạn tạo nhãn sdd-v2026.12.1-candidate.1 trên mã hiện có và duyệt bước ký trước 07:00 ngày 1/1 giờ Việt Nam. Đây là dòng quyết định trước khi tạo nhãn; bản thử không phải bản phát hành. Số văn bản đổi sau bản đầu; bản đầu giữ số cũ.
- Rủi ro: lần chạy phải thành công, dựng lại sau 07:00 ngày 1/1 là mất tên 2026.12.1; bản thử 1 chưa bật được SDD; văn bản trong bản đầu giữ số cũ.
- Nếu muốn đổi: Đổi số trước. Lợi: một dạng số ở mọi nơi ngay từ bản đầu. Hại: bản đầu nhiều khả năng tên 2027.1.1.
- Nên xem lại: không

### DEC-675 - Cảnh báo bắt đầu khi kho cyberos riêng tư
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (DEC-750: kho riêng tư khi bạn quyết; cảnh báo bắt đầu lúc đó)
- Chuyện gì: Câu 22b đọc được hai cách, nên Câu 22d hỏi lại.
- Đã quyết: Ngày 27/12 lúc 02:45, bạn chọn "Từ khi kho riêng tư" (phương án được đề xuất). Cảnh báo ở lại cyberos như đã xây và bắt đầu khi kho riêng tư, sau bản đầu; AI nhận GOD sau đó. Tới lúc đó bạn tự duyệt và nghiệm thu mọi việc.
- Rủi ro: tới lúc đó không gì báo bạn khi cài đặt bảo vệ hay danh sách chủ tổ chức đổi.
- Nếu muốn đổi: Ngay bây giờ, bản rút gọn. Lợi: bạn được báo sớm; lần cấp GOD không chờ. Hại: người ngoài thấy là có thay đổi; phải sửa công cụ.
- Nên xem lại: không

### DEC-676 - Mỗi gói của bản đầu nhận một lời nghiệm thu riêng
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: 15 gói đã duyệt, chưa nghiệm thu (đếm 27/12). Ngày 9/12 bạn chọn: gói nào xong thì hỏi Gate 2 của nó ngay (DEC-466).
- Đã quyết: Ngày 27/12 lúc 03:12, bạn chọn "Mỗi gói một lời" (phương án được đề xuất). Lựa chọn 9/12 giữ nguyên. Tới sau bản đầu, mỗi lời nghiệm thu là của bạn. Theo cách đọc của chúng tôi, như lựa chọn nói: mã gộp sau một lời làm bằng chứng của nó cũ đi, nên các phép thử chạy lại trên bản thử đã chốt.
- Rủi ro: tới 15 lời nghiệm thu; các phép thử chạy lại trên bản thử đã chốt.
- Nếu muốn đổi: Một lời cho mọi gói. Lợi: bằng chứng thu một lần, trên đúng mã sẽ phát hành. Hại: một gói yếu chặn tất cả; trái lựa chọn 9/12.
- Nên xem lại: không

### DEC-677 - Bốn thay đổi về GOD vào bản kế tiếp, không vào bản đầu
- Loại: Bảo mật
- Trạng thái: Đã sửa bởi DEC-812 (với GOD)
- Chuyện gì: Ở Câu 14 tới 17 bạn chọn bốn thay đổi về GOD ở sản phẩm (DEC-648, DEC-654 tới DEC-656); chưa xây. Bản đầu chỉ tới bản cài của CyberSkill và bản cài thử (DEC-673).
- Đã quyết: Ngày 27/12 lúc 03:15, bạn chọn "Cả bốn ở bản kế tiếp" (phương án được đề xuất). Bản đầu giữ quy tắc GOD hiện nay; cả bốn thay đổi xong trước bản cho khách đầu. Như lựa chọn nói, tới bản kế tiếp bạn không cấp GOD cho việc tự động hay AI ở các bản cài đó.
- Rủi ro: nếu bạn vẫn cấp GOD cho việc tự động hay AI ở bản đầu, chúng xóa hẳn và đổi quyền truy cập được mà không ai duyệt.
- Nếu muốn đổi: Hai điểm nguy hiểm trước. Lợi: phần nguy hiểm đóng trước bản cài đầu tiên. Hại: hai bản sửa đổi; bản đầu muộn hơn.
- Nên xem lại: không

### DEC-678 - Làm lại toàn bộ giao diện của nền tảng
- Loại: Ghi nhận
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 30e hỏi bao nhiêu phần của đợt sửa giao diện (DEC-347) vào bản đầu.
- Đã quyết: Ngày 27/12 lúc 03:19, bạn viết ở ô "Other": bạn dự định làm lại toàn bộ UI/UX của nền tảng vì hiện tại vẫn rất khó sử dụng. Việc này mở rộng đợt sửa giao diện của DEC-281 và DEC-347 (cách đọc của chúng tôi). Lúc làm được hỏi ở Câu 30m (DEC-679).
- Rủi ro: bản đầu chờ việc làm lại giao diện.
- Nếu muốn đổi: Chỉ sửa điểm chặn việc chính. Lợi: bản đầu sớm hơn. Hại: bố cục rối và nhiều chữ giải thích vẫn còn.
- Nên xem lại: không

### DEC-679 - Làm lại giao diện trước bản đầu 2026.12.1
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-697 (phần phạm vi: thêm CHAT đơn giản)
- Chuyện gì: Bạn muốn làm lại toàn bộ giao diện (DEC-678) nhưng chưa nói lúc nào.
- Đã quyết: Ngày 27/12 lúc 03:23, bạn chọn "Trước bản đầu" (không phải phương án được đề xuất). Bản 2026.12.1 ra với giao diện mới, chỉ có SDD. Theo cách đọc của chúng tôi, lựa chọn này thay mong muốn 1-2 ngày ở Câu 29 (DEC-671); phạm vi của DEC-671 giữ nguyên. DEC-674 đặt hạn đổi số khi bản đầu còn dự kiến 1-2 ngày; lựa chọn đó chấp nhận văn bản trong bản đầu giữ số cũ. Bạn được hỏi lại ở Câu 30n. Một agent chuẩn bị các hướng thiết kế và bản mẫu để bạn chọn (đề xuất của chúng tôi).
- Rủi ro: không kịp 1-2 ngày; bạn phải chọn hướng thiết kế trước, rồi mọi màn hình đổi; CHAT và EVOLVE bắt đầu muộn hơn.
- Nếu muốn đổi: Ngay sau bản đầu. Lợi: bản đầu sớm; bạn góp ý từ việc dùng thật. Hại: đội CyberSkill dùng giao diện khó một thời gian.
- Nên xem lại: có

### DEC-680 - Chưa chọn hướng giao diện; nghiên cứu một hướng toàn diện; SDD cho mọi vai trò
- Loại: Ghi nhận
- Trạng thái: Đã sửa bởi DEC-709 (hướng giao diện đã chọn)
- Chuyện gì: Câu 30p đưa ba bản mẫu giao diện để chọn.
- Đã quyết: Ngày 27/12 lúc 11:05, bạn viết ở ô "Other": không chọn bản mẫu nào, bỏ qua lựa chọn 30/11; một agent nghiên cứu một hướng thiết kế toàn diện, không có hại hoặc khắc phục được về lâu dài, dùng kho design và DSAF để soát. Làm một phần CHAT đúng ý bạn; bạn còn muốn một CHAT MVP đơn giản cho nhóm nội bộ. Bạn không đồng ý rằng chỉ việc phần mềm mới liên kết sang SDD: SDD là khung chung cho mọi vai trò và mọi công ty. Điểm chưa giải quyết: DEC-671 xây CHAT sau bản đầu; sẽ hỏi bạn.
- Rủi ro: việc chọn hướng giao diện chờ kết quả nghiên cứu; CHAT MVP trước hay sau bản đầu chưa rõ.
- Nếu muốn đổi: Chọn một trong ba bản mẫu. Lợi: bắt đầu xây sớm hơn. Hại: mỗi bản mẫu có một điểm hại bạn đã thấy.
- Nên xem lại: không

### DEC-681 - Không sao lưu staging tới Gate 2 cuối của SDD
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Lần đưa các thay đổi cấu trúc mới lên staging cần quyết định có sao lưu không; lần 25/12 chỉ cho lần đó.
- Đã quyết: Ngày 27/12 lúc 11:10, bạn chọn "Không, tới Gate 2 cuối" (phương án được đề xuất). Không sao lưu staging cho lần này và mọi lần sau, tới Gate 2 cuối của SDD.
- Rủi ro: nếu staging hỏng không sửa được, bạn tạo một cơ sở dữ liệu thử mới và dữ liệu thử cũ mất; lỗi chỉ có trên staging vẫn có thể xảy ra.
- Nếu muốn đổi: Sao lưu trước. Lợi: đọc lại được dữ liệu thử cũ. Hại: cần một công cụ mới và một lần review; việc đưa lên phải chờ.
- Nên xem lại: không

### DEC-682 - Chuyển trang làm việc nội bộ sang CyberOS sau bản đầu
- Loại: Ghi nhận
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bạn hỏi có nên đưa trang làm việc nội bộ sang CyberOS không.
- Đã quyết: Ngày 27/12 lúc 11:19, bạn viết: việc chuyển toàn bộ làm sau bản đầu, khi mọi thứ đã hoàn chỉnh và sẵn sàng. Một phần lời bạn không công bố.
- Rủi ro: không có rủi ro mới.
- Nếu muốn đổi: Chuyển trước bản đầu. Lợi: dùng CyberOS cho việc nội bộ sớm hơn. Hại: bản đầu muộn hơn.
- Nên xem lại: không

### DEC-683 - Bản chuẩn và lần cắt hồ sơ cũ trước bản đầu
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 18 và 18d chọn một bản chuẩn duy nhất và cắt hồ sơ cũ khi duyệt bản chuẩn; chưa rõ trước hay sau bản đầu.
- Đã quyết: Ngày 27/12 lúc 13:07, bạn chọn "Trước bản đầu" (phương án được đề xuất). Bạn trả lời hết câu hỏi, duyệt bản chuẩn, lần cắt diễn ra, rồi mới chốt bản đầu, song song với lần làm lại giao diện. Công cụ viết ghi chú phát hành phải sửa trước lần cắt.
- Rủi ro: bản đầu chờ việc nào xong sau, giao diện mới hay bản chuẩn; mỗi gói chưa nghiệm thu so lại với bản chuẩn.
- Nếu muốn đổi: Sau bản đầu. Lợi: bản đầu không chờ các câu hỏi còn lại. Hại: bản đầu mang văn bản còn những câu đã bị thay.
- Nên xem lại: không

### DEC-684 - Một quy trình, ba độ sâu cho mọi loại việc
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Mọi việc đi một đường, hai lời duyệt cho từng gói; việc nhỏ và lớn tốn công như nhau.
- Đã quyết: Ngày 27/12 lúc 13:11, bạn chọn "Ba độ sâu" (phương án được đề xuất): nhẹ cho việc nhỏ, định kỳ cho việc lặp lại, đầy đủ cho việc rủi ro; người duyệt chọn độ sâu ở Gate 1; luật, lương, hợp đồng, dữ liệu riêng luôn đầy đủ. Cần thêm một câu vào hiến chương, bạn thông qua.
- Rủi ro: giới hạn của mỗi nhóm phải rõ, nếu không việc rủi ro đi đường nhẹ.
- Nếu muốn đổi: Chỉ định kỳ và đầy đủ. Lợi: không đổi hiến chương. Hại: việc nhỏ một lần vẫn nặng.
- Nên xem lại: không

### DEC-685 - Bản đầu có tất cả cho việc không phải phần mềm; giao diện theo vai trò và trợ lý tự cảnh báo
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 73 hỏi bản đầu phải làm được bao nhiêu cho việc không phải phần mềm.
- Đã quyết: Ngày 27/12 lúc 13:19, bạn chọn "Tất cả" (không phải phương án được đề xuất) và viết thêm: giao diện phải cho mỗi người thấy đúng việc theo vai trò; quản lý dự án nắm tình hình tổng thể; cấp C nắm toàn tổ chức mà không phải hỏi từng người (chỗ nghẽn, chỗ có nguy cơ, chỗ tối ưu được, chỗ dư nguồn lực); CyberOS là trợ lý cá nhân cho từng người, tự thông báo và cảnh báo, không chỉ chờ câu hỏi. So với DEC-671 và DEC-679, bản đầu thêm độ sâu nhẹ (cần câu hiến chương của DEC-684), loại việc quyết định và các yêu cầu trên. Phần trợ lý nằm trong bản đầu hay ở module sau chưa rõ (cách đọc của chúng tôi); hướng thiết kế mở rộng sẽ trả lời.
- Rủi ro: bản đầu chờ lâu nhất; không ai dùng thật trước khi xây xong.
- Nếu muốn đổi: Chữ, mẫu, hạn, lặp lại. Lợi: bản đầu sớm hơn. Hại: độ sâu nhẹ và loại việc quyết định vào bản sau.
- Nên xem lại: không

### DEC-686 - Văn bản nhận số mới cùng bản chuẩn, trước bản đầu
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Ngày 4/12 bạn chọn số dạng năm.tháng.số cho cả văn bản; lựa chọn ở Câu 30b nêu văn bản trong bản đầu giữ số cũ.
- Đã quyết: Ngày 27/12 lúc 13:32, bạn chọn "Cùng bản chuẩn" (phương án được đề xuất). Văn bản nhận số mới khi bạn duyệt bản chuẩn; cùng DEC-683, việc này diễn ra trước bản đầu. Phần của DEC-674 giữ số cũ trong bản đầu được thay; phần còn lại của DEC-674 giữ nguyên.
- Rủi ro: tới khi có bản chuẩn, văn bản giữ số cũ; khác lựa chọn ở Câu 30b.
- Nếu muốn đổi: Đổi riêng, ngay bây giờ. Lợi: mọi nơi một dạng số sớm nhất. Hại: mỗi tệp sửa hai lần; bạn duyệt thêm một bản sửa đổi.
- Nên xem lại: không

### DEC-687 - CyberOS là sản phẩm; SDD là module
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: "SDD" đang là tên của ứng dụng, một module, bộ công cụ cho kho mã và phương pháp; tệp phát hành và bản nháp hợp đồng gọi cả ứng dụng là "SDD".
- Đã quyết: Ngày 27/12 lúc 14:44, bạn chọn "CyberOS là sản phẩm" (phương án được đề xuất). Sản phẩm và ứng dụng tên CyberOS; SDD, EVOLVE và CHAT là module; bộ công cụ là "SDD kit"; phương pháp là "Spec-Driven Delivery". Tệp phát hành và bản nháp hợp đồng đổi theo. Theo cách đọc của chúng tôi, bản thử 1 và tiền tố nhãn sdd-v giữ tên.
- Rủi ro: phải đổi tên tệp phát hành và bản nháp hợp đồng; mã và hồ sơ cũ còn tên cũ.
- Nếu muốn đổi: SDD là sản phẩm. Lợi: không đổi tệp phát hành và hợp đồng. Hại: module SDD trùng tên sản phẩm; tên sai khi bán module khác.
- Nên xem lại: không

### DEC-688 - Loạt câu hỏi thay việc bạn đọc lại mọi quyết định cũ
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Hồ sơ có một việc của bạn: đọc lại mọi quyết định cũ, xếp trước một lời nghiệm thu của bản đầu.
- Đã quyết: Ngày 27/12 lúc 14:49, bạn chọn "Loạt câu hỏi này thay thế" (phương án được đề xuất). Việc đọc từng dòng thôi; loạt câu hỏi này và lần bạn duyệt bản chuẩn là lần kiểm lại; không lời nghiệm thu nào chờ.
- Rủi ro: một quyết định mà không câu hỏi nào chạm tới thì bạn chỉ gặp lại khi đọc bản chuẩn.
- Nếu muốn đổi: Vẫn đọc, trước lần cắt. Lợi: giữ đúng lời 14/12. Hại: bạn đọc hơn 670 dòng sắp rời kho mã.
- Nên xem lại: không

### DEC-689 - Ý định về quyền truy cập theo vai trò và cấp bậc
- Loại: Ghi nhận
- Trạng thái: Còn hiệu lực
- Chuyện gì: Một câu trả lời trước nói hiến chương chỉ cho thành viên của dự án xem nội dung dự án (C-07, D-013).
- Đã quyết: Ngày 27/12 lúc 14:47, bạn viết: người được gán vai trò thì theo quyền của vai trò đó; cấp cao hơn luôn thấy việc của cấp thấp hơn (ví dụ C level trên PM và team lead, trên engineer, QA, designer, BA); bạn nhờ kiểm lập luận này và hỏi có cơ chế phân quyền dễ tùy biến không. Đây là ý định, chưa phải quy tắc mới: C-07 và D-013 giữ hiệu lực tới khi bạn thông qua một bản sửa đổi.
- Rủi ro: tới khi có bản sửa đổi, quy tắc cũ vẫn áp dụng; cấp cao thấy mọi việc cấp thấp có thể gồm dữ liệu riêng của một người.
- Nếu muốn đổi: Giữ quy tắc hiện nay. Lợi: mỗi dự án chỉ người được gán thấy. Hại: quản lý cấp cao không thấy toàn tổ chức.
- Nên xem lại: không

### DEC-690 - Đồng ý cơ chế phân quyền được đề xuất, với điều kiện soi logic kỹ
- Loại: Ghi nhận
- Trạng thái: Đã sửa bởi DEC-799 (người giữ GOD mở nơi kín bằng một việc GOD)
- Chuyện gì: Sau DEC-689, agent điều phối đề xuất một cơ chế phân quyền.
- Đã quyết: Ngày 27/12 lúc 15:02, bạn viết: đồng ý với cơ chế phân quyền được khuyến nghị, nhưng phải soi logic thật kỹ để không bỏ sót rủi ro và trường hợp bất ngờ. Cơ chế: vai trò là một tập quyền tại một nơi (cả công ty, một mảng hoặc một dự án) và thấy mọi thứ bên dưới; thấy không có nghĩa là quyết, và không ai tự nghiệm thu việc mình làm; có không gian riêng (ví dụ bảng lương, dữ liệu cá nhân, hồ sơ pháp lý, khiếu nại về một lãnh đạo): lãnh đạo biết không gian đó tồn tại, chỉ người có tên trong danh sách đọc được nội dung; AI thấy tối đa những gì người giao việc thấy, khách chỉ thấy đúng dự án được mời; có vai trò dựng sẵn mà chủ sở hữu sao chép và tùy chỉnh được. Bảng rủi ro của agent điều phối thấy rằng chỉ việc cho biết một không gian riêng tồn tại cũng có thể làm lộ một người, nên điểm đó sẽ được hỏi lại bạn. Theo cách đọc của agent điều phối, sự đồng ý gồm bốn điều chỉnh của đề xuất đó, và chi tiết các ngoại lệ sẽ được hỏi lại. Chưa phải quy tắc: C-07 và D-013 giữ hiệu lực tới khi bạn thông qua bản sửa đổi.
- Rủi ro: một lỗ hổng trong logic phân quyền làm lộ dữ liệu; vì thế cần soi kỹ trước khi viết thành quy tắc.
- Nếu muốn đổi: Giữ quy tắc hiện nay. Lợi: không có rủi ro mới. Hại: quản lý cấp cao không thấy toàn tổ chức.
- Nên xem lại: không

### DEC-691 - GOD xóa một bản ghi: một việc, báo rõ trước thứ sẽ mất
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-809 (với người giữ GOD)
- Chuyện gì: Theo văn bản đã duyệt, GOD xóa một bản ghi thì xóa cả các bản ghi trỏ tới nó; lời báo kê từng dòng, không nói trong một câu thứ gì sẽ mất.
- Đã quyết: Ngày 27/12 lúc 15:19, bạn chọn "Một việc, báo rõ trước" (phương án được đề xuất). Ở sản phẩm, việc xóa vẫn là một việc GOD, nhưng lời báo rủi ro nói trong một câu thứ gì sẽ mất, bao nhiêu, và người duyệt gõ một từ xác nhận. Văn bản và mã đổi ở bản kế tiếp (Câu 30d); bản đầu như hiện nay.
- Rủi ro: việc tự động không đọc lời báo; ở bản đầu, bỏ một bản ghi sai vẫn có thể mất cả thứ dựa vào nó.
- Nếu muốn đổi: Từ chối, gỡ ra trước. Lợi: không mất gì ngoài ý muốn. Hại: hai việc thay vì một, và là một giới hạn mới của GOD.
- Nên xem lại: không

### DEC-692 - Diễn tập khôi phục trước mỗi bản và mỗi quý
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Ngày 1/10 bạn chọn diễn tập khôi phục trước khi dùng thật, mỗi quý, và sau mỗi thay đổi cấu trúc dữ liệu, gói dịch vụ hoặc vùng (DEC-018).
- Đã quyết: Ngày 27/12 lúc 15:25, bạn chọn "Trước mỗi bản, và mỗi quý" (phương án được đề xuất). Diễn tập trước mỗi bản phát hành của ứng dụng CyberOS (không phải SDD kit hay ứng dụng Apple), mỗi quý, và sau khi đổi gói dịch vụ hoặc vùng. Người thứ hai lúc bấm giờ là một agent, có báo cáo lưu lại. Một lần diễn tập trước bản 2026.12.1; văn bản kế hoạch sẽ theo.
- Rủi ro: một thay đổi cấu trúc làm hỏng khôi phục có thể lộ muộn tới một quý.
- Nếu muốn đổi: Diễn tập sau mỗi đợt thay đổi cấu trúc. Lợi: lỗi lộ sớm. Hại: rất nhiều lần diễn tập; công việc chậm.
- Nên xem lại: không

### DEC-693 - Giao diện mới có tiếng Việt và tiếng Anh, mỗi người tự chọn
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Văn bản đã duyệt ghi màn hình giữ tiếng Anh; lần làm lại giao diện viết lại mọi câu chữ trên màn hình.
- Đã quyết: Ngày 27/12 lúc 15:37, bạn chọn "Cả hai, mỗi người tự chọn" (phương án được đề xuất). Giao diện mới có tiếng Việt và tiếng Anh, mỗi người tự chọn; tiếng Việt đủ ở bản đầu, tiếng Anh đủ trước bản cho khách đầu. Câu "màn hình giữ tiếng Anh" trong văn bản đã duyệt sẽ sửa.
- Rủi ro: mỗi câu chữ viết và soát hai lần, cả về sau; lần làm lại dài hơn.
- Nếu muốn đổi: Chỉ tiếng Việt. Lợi: dễ nhất cho nhóm hiện nay. Hại: khách và người đọc tiếng Anh chờ một lần sửa sau, khi đó mọi màn hình mở ra lần nữa.
- Nên xem lại: không

### DEC-694 - Lời quy tắc trên màn hình: một dòng, bấm để đọc đủ
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Văn bản bạn duyệt ngày 19/11 đòi mọi lời quy tắc luôn hiện đủ trên màn hình; màn hình nghiệm thu có khoảng 515 chữ.
- Đã quyết: Ngày 27/12 lúc 15:45, bạn chọn "Một dòng, bấm để đọc đủ" (phương án được đề xuất). Mỗi lời quy tắc là một dòng ngắn, bấm vào thì hiện đủ; ở việc không hoàn tác được, lời vẫn hiện đủ. Bản sửa đổi mang danh sách các việc không hoàn tác được, bạn duyệt.
- Rủi ro: một người có thể bỏ lỡ một quy tắc vì không mở ra.
- Nếu muốn đổi: Hiện đủ như hiện nay. Lợi: không ai nói được là mình chưa được cho thấy. Hại: màn hình vẫn đầy chữ.
- Nên xem lại: không

### DEC-695 - Đánh giá AI được nghiệm thu trước bản đầu
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Ngày 3/11 bạn chọn: "xong" gồm cả việc đánh giá AI được nghiệm thu; việc đó còn dở.
- Đã quyết: Ngày 27/12 lúc 16:06, bạn chọn "Xong trước bản đầu" (phương án được đề xuất). Việc đánh giá AI được nghiệm thu trước bản đầu, song song với lần làm lại giao diện; Câu 61 hỏi trước (DEC-696).
- Rủi ro: nếu không mô hình nào đạt, bản đầu chờ bạn chọn lại; lần chạy có thể tốn tiền.
- Nếu muốn đổi: Sau bản đầu, AI tắt. Lợi: bản đầu không chờ mô hình nào đạt. Hại: bản đầu chưa có phần AI dùng được.
- Nên xem lại: không

### DEC-696 - Bản cài của CyberSkill dùng AI đám mây, hạn mức 200 USD mỗi tháng
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (DEC-715: lần đánh giá trả trong 200 USD)
- Chuyện gì: Ngày 1/10 bạn chọn hạn mức chung cho AI trả tiền là 0 USD (DEC-021); phần AI của SDD đang tắt ở CyberSkill.
- Đã quyết: Ngày 27/12 lúc 23:35, bạn chọn "Có, với hạn mức bạn đặt" (phương án được đề xuất). Bản cài của CyberSkill dùng AI đám mây trả tiền, hạn mức 200 USD mỗi tháng, ngoài hạn mức 200 USD chi mới của agent. Đảo lựa chọn 1/10. Hiến chương sửa trước; chưa chi gì trước khi bạn thông qua bản sửa đó.
- Rủi ro: nội dung dự án của CyberSkill tới một nhà cung cấp AI; chi tiền hằng tháng.
- Nếu muốn đổi: Không, giữ 0 USD. Lợi: không chi tiền; không dữ liệu nào rời máy. Hại: phần AI có thể tắt lâu dài ở CyberSkill.
- Nên xem lại: không

### DEC-697 - Bản đầu có SDD và toàn bộ CHAT đơn giản; EVOLVE vẫn sau
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-741 (không chờ luật sư)
- Chuyện gì: Ở Câu 29 bạn viết: bản đầu là SDD hoàn thiện, sau đó CHAT và EVOLVE (DEC-671); ngày 3/12 bạn chọn CHAT là module sau SDD (DEC-359).
- Đã quyết: Ngày 28/12 lúc 00:00, bạn chọn "Cả CHAT đơn giản ở bản đầu" (không phải phương án được đề xuất). Bản đầu có hai module: SDD và CHAT đơn giản; EVOLVE vẫn sau bản đầu. Đổi DEC-671, DEC-359 và điều lựa chọn ở Câu 30m nêu, chỉ phần CHAT. Cần văn bản CHAT bạn duyệt và luật sư xem trước bản đầu.
- Rủi ro: bản đầu chờ lâu nhất; tin nhắn giữa người với người cần luật sư xem trước.
- Nếu muốn đổi: Phần cạnh việc ở bản đầu. Lợi: bản đầu sớm hơn. Hại: nhóm chưa nhắn được ngoài việc.
- Nên xem lại: không

### DEC-698 - Người duyệt viết lý do bằng lời mình; số bằng chứng đã mở được ghi
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Ở Gate 2, người duyệt điền hai ô rồi bấm nút ở cuối trang; có thể nghiệm thu khi chưa mở bằng chứng nào.
- Đã quyết: Ngày 28/12 lúc 00:06, bạn chọn "Lý do bằng lời mình" (phương án được đề xuất). Người duyệt chọn kết quả rồi viết lý do bằng lời mình (ô không có câu mẫu); mẫu ghi số bằng chứng đã mở, và số đó được ghi cùng quyết định.
- Rủi ro: vẫn duyệt được mà không đọc; hiệu quả chưa đo.
- Nếu muốn đổi: Phải mở hết bằng chứng. Lợi: không ai nghiệm thu khi chưa mở bằng chứng. Hại: mở chưa phải là đọc; chậm trên điện thoại.
- Nên xem lại: không

### DEC-699 - Bản đầu có tình hình dự án, bản tin sáng và toàn cảnh, theo quy tắc
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-736 và DEC-742 (bảng số về từng người vào bản đầu)
- Chuyện gì: Chưa gì tự cảnh báo; hướng 29/11 (DEC-330) để module theo dõi về sau.
- Đã quyết: Ngày 28/12 lúc 00:15, bạn chọn "Có, cả ba, theo quy tắc" (phương án được đề xuất). Bản đầu có tình hình dự án, bản tin sáng và toàn cảnh, tính theo quy tắc từ hồ sơ, không có chữ do AI viết. Cùng DEC-697, phạm vi bản đầu rộng thêm; khác Câu 29 và hướng 29/11. Phần này là phần đầu của module theo dõi (cách đọc của agent thiết kế).
- Rủi ro: bản đầu muộn hơn; ai xem được gì ở toàn cảnh chờ quy tắc phân quyền mới; lúc đầu có cảnh báo sai.
- Nếu muốn đổi: Một phần, chỉ tình hình dự án. Lợi: thêm ít hơn. Hại: lãnh đạo vẫn hỏi từng người.
- Nên xem lại: không

### DEC-700 - Trợ lý chỉ ngắt lời khi có tín hiệu đỏ, tối đa ba lần mỗi ngày
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Thiết kế mới có ba mức tín hiệu và hai bản tin; các ngưỡng chưa đo.
- Đã quyết: Ngày 28/12 lúc 00:16, bạn chọn "Chỉ đỏ, tối đa ba mỗi ngày" (phương án được đề xuất). Trợ lý báo ngay chỉ khi có tín hiệu đỏ mà chính người đó gỡ được, trong giờ làm việc, nhiều nhất ba lần mỗi ngày; còn lại vào bản tin sáng hoặc bản tin tuần.
- Rủi ro: tín hiệu vàng chờ tới sáng hôm sau; tín hiệu đỏ thứ tư trong ngày cũng chờ.
- Nếu muốn đổi: Mọi tín hiệu, báo ngay. Lợi: không gì đến muộn. Hại: sau vài ngày người ta thôi đọc cảnh báo.
- Nên xem lại: không

### DEC-701 - CHAT đơn giản: người nhắn với người trước, AI sau
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Ngày 3/12 bạn chọn: nhắn tin giữa nhân viên trước, trợ lý AI sau (DEC-359); thiết kế mới cho AI vào CHAT ngay.
- Đã quyết: Ngày 28/12 lúc 00:30, bạn chọn "Người trước, AI sau" (phương án được đề xuất). CHAT đơn giản chỉ có người nhắn với người; AI không đọc, không viết trong cuộc trao đổi, nhưng vẫn báo tiến độ ở trang của việc và gửi yêu cầu vào danh sách việc chờ. AI vào CHAT ở bản sau.
- Rủi ro: chưa gọi được AI trong cuộc trao đổi.
- Nếu muốn đổi: AI tham gia ngay. Lợi: người và AI làm việc ở một nơi. Hại: thêm quy tắc AI được đọc gì; bản đầu muộn hơn.
- Nên xem lại: không

### DEC-702 - CHAT đơn giản có tin nhắn riêng giữa hai người ngay ở bản đầu
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-741 (không chờ luật sư; DEC-711: khi cần, người giữ GOD và chủ mở được tin riêng)
- Chuyện gì: CHAT đơn giản của bản đầu có ba nơi: trao đổi theo việc, phòng theo không gian, phòng chung cả công ty.
- Đã quyết: Ngày 28/12 lúc 00:32, bạn chọn "Có, ngay ở bản đầu" (không phải phương án được đề xuất). Bản đầu có thêm tin nhắn riêng giữa hai người. Cần quy tắc ai đọc, xuất, xóa và luật sư xem trước; tin riêng có kín với cấp trên không sẽ được hỏi.
- Rủi ro: tin riêng là dữ liệu cá nhân không gắn với việc; bản đầu muộn hơn.
- Nếu muốn đổi: Chưa, sau khi luật sư xem. Lợi: bản đầu không muộn thêm. Hại: nhóm vẫn dùng hai công cụ.
- Nên xem lại: không

### DEC-703 - Quy tắc không đến từ lời Stephen: chỉ hỏi các dòng đổi kết quả
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Bản nền ghi 71 đề xuất của agent là "được xác nhận" khi bạn chấp nhận cả bản; đặc tả và kế hoạch có thêm; các quyết định trước 17/12 ghi từ lời chuyển.
- Đã quyết: Ngày 28/12 lúc 00:57, bạn chọn "Hỏi các dòng đổi kết quả" (phương án được đề xuất). Các dòng được xếp loại; dòng nào đổi điều khách thấy, tiền, bảo mật hoặc pháp lý (chúng tôi hỏi cả dòng về quyền) thành một câu hỏi; dòng khác vào bản chuẩn với nhãn "đề xuất của agent, kỹ sư được đổi". Bạn xem trọn danh sách đã xếp một lần.
- Rủi ro: việc xếp loại do agent làm; số câu hỏi chưa biết.
- Nếu muốn đổi: Hỏi từng dòng. Lợi: không quy tắc nào vào bản chuẩn mà thiếu lời bạn. Hại: vài trăm câu hỏi, dễ trả lời theo quán tính.
- Nên xem lại: không

### DEC-704 - Giao diện mới lấy dạng hợp nhất D
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (DEC-707: ô lớn chỉ khi đang nghẽn)
- Chuyện gì: Ở lần hỏi đầu của Câu 89 bạn hỏi lại có cách nào chữa điểm hại của cả ba dạng; agent thiết kế dựng dạng D.
- Đã quyết: Ngày 28/12 lúc 01:24, bạn chọn "D, dạng hợp nhất" (phương án được đề xuất). Nền là Bảng sống, thêm hành trình một việc và kiểu xem theo thời gian; trang toàn cảnh có một ô lớn cho không gian cần để ý nhất và tới sáu ô nhỏ.
- Rủi ro: nhiều chữ hơn B; có thể chưa đủ sinh động; chưa ai dùng thử.
- Nếu muốn đổi: Bảng sống (B) như đã dựng. Lợi: ít chữ hơn, xây ít hơn. Hại: các điểm hại cũ còn nguyên.
- Nên xem lại: không

### DEC-705 - Nút "Hỏi" ghi câu hỏi cạnh việc, có nhãn
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Dạng D đặt nút "Hỏi" cạnh tên người đang được chờ, nhưng chưa thiết kế nút đó gửi gì.
- Đã quyết: Ngày 28/12 lúc 01:35, bạn chọn "Hỏi cạnh việc, có nhãn" (phương án được đề xuất). Nút mở cuộc trao đổi cạnh việc và ghi câu hỏi với nhãn "Hỏi theo vai trò"; thành viên đều thấy; người được hỏi được báo như khi được nhắc tên; câu hỏi không bao giờ là lời duyệt.
- Rủi ro: nhiều nút dễ thành sức ép từ cấp trên.
- Nếu muốn đổi: Không nút; mở việc rồi hỏi. Lợi: ít sức ép hơn. Hại: thêm một bước.
- Nên xem lại: không

### DEC-706 - Việc quá hạn là đỏ từ sau ngày hạn
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Hai bản thiết kế nói khác nhau về việc quá hạn; ở Câu 87 bạn chọn chỉ tín hiệu đỏ được ngắt lời.
- Đã quyết: Ngày 28/12 lúc 01:55, bạn chọn "Đỏ sau ngày hạn" (phương án được đề xuất). Vàng khi còn ba ngày làm việc mà việc chưa tới bước chứng minh; đỏ từ sau ngày hạn, ở mọi bước (cách đọc của chúng tôi).
- Rủi ro: hạn đặt ẩu gây báo động giả và dùng hết ba lần ngắt lời mỗi ngày.
- Nếu muốn đổi: Đỏ sau vài ngày quá hạn. Lợi: người ta có vài ngày tự gỡ. Hại: việc gấp thật bị báo muộn.
- Nên xem lại: không

### DEC-707 - Ô lớn chỉ khi đang nghẽn
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Ở trang mẫu D, ngày nào có không gian cần để ý cũng có ô lớn, dù chỉ có nguy cơ nhỏ.
- Đã quyết: Ngày 28/12 lúc 03:12, bạn chọn "Chỉ khi đang nghẽn" (phương án được đề xuất). Ô lớn chỉ cho không gian đang nghẽn (đỏ); ngày chỉ có nguy cơ (vàng) thì các không gian cần để ý là ô nhỏ.
- Rủi ro: ngày vàng không có chỗ nhìn trước; khác trang mẫu đã chọn.
- Nếu muốn đổi: Luôn có khi cần để ý. Lợi: luôn có một chỗ để nhìn trước. Hại: nguy cơ nhỏ trông như báo động.
- Nên xem lại: không

### DEC-708 - Giao diện có nền sáng và nền tối, mỗi người tự chọn
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Hồ sơ của lựa chọn 19/11 (DEC-293) ghi ứng dụng lấy diện mạo mặc định, nền sáng; bộ thiết kế của CyberSkill có cả hai nền.
- Đã quyết: Ngày 28/12 lúc 03:06, bạn chọn "Hai nền, mỗi người tự chọn" (phương án được đề xuất). Rộng hơn hồ sơ 19/11.
- Rủi ro: số ảnh màn hình phải soát gấp đôi; lần làm lại dài hơn.
- Nếu muốn đổi: Chỉ nền sáng. Lợi: bản đầu sớm hơn. Hại: thêm về sau thì soát lại mọi màn hình.
- Nên xem lại: không

### DEC-709 - Giao diện mới theo hướng "Việc ở giữa"
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Các câu bạn đã trả lời về giao diện dựa trên hướng này, nhưng chưa ai hỏi bạn về chính hướng đó; DEC-680 để ngỏ hướng giao diện.
- Đã quyết: Ngày 28/12 lúc 03:08, bạn chọn "Có, Việc ở giữa" (phương án được đề xuất). Mỗi việc một trang, ba lối vào, lời trao đổi cạnh việc; các câu đã trả lời về giao diện giữ nguyên.
- Rủi ro: phải xây nhiều nhất; ba giới hạn màn hình không sửa được; chưa ai dùng thử.
- Nếu muốn đổi: Bàn làm việc, CHAT riêng. Lợi: xây ít nhất. Hại: lời trao đổi xa việc và bằng chứng.
- Nên xem lại: không

### DEC-710 - Không thử trang mẫu dạng D với người không làm phần mềm trước khi xây
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Chưa ai dùng SDD cho một vai trò ngoài phát triển; ngày 29/11 một agent xếp việc thử sau bản đầu.
- Đã quyết: Ngày 28/12 lúc 03:10, bạn chọn "Không thử" (không phải phương án được đề xuất). Không có lần thử riêng; vấn đề lộ ra khi nhóm dùng.
- Rủi ro: có thể xây sai màn hình cho vai trò khác; lời "cho mọi vai trò" chưa có bằng chứng.
- Nếu muốn đổi: Thử trước khi xây. Lợi: thấy vấn đề thật trước khi xây. Hại: bản đầu muộn hơn.
- Nên xem lại: không

### DEC-711 - Khi cần, người giữ GOD và chủ mở được tin riêng; nút "Xóa" chỉ ẩn
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 80e hỏi tin riêng có kín với cấp trên và GOD không. Câu trả lời đầu bạn rút lại vì chọn nhầm; lần hỏi lại bạn chưa chọn phương án nào.
- Đã quyết: Ngày 28/12 lúc 02:42, bạn viết bằng lời mình (một số lời không công bố). Khi cần, người giữ GOD và chủ mở được tin riêng; hai người trong cuộc không được báo. Có một lối xóa thật. Nút trong CHAT vẫn ghi "Xóa" nhưng chỉ ẩn tin, không có dòng nhắc; tin đã ẩn vẫn còn. Hiến chương đã cho GOD đọc mọi thứ, và chủ cũng giữ GOD (D-065), nên không cần sửa hiến chương cho GOD và lần mở của chủ được ghi như một việc GOD (cách đọc của chúng tôi). Còn mở, mỗi điểm một câu hỏi: AI giữ GOD có mở được không; có ghi lý do khi mở không; ai được xóa thật và vì lý do gì; khi một người nghỉ thì sao.
- Rủi ro: người dùng tin là tin đã xóa và không biết tin bị đọc; luật sư chưa đọc.
- Nếu muốn đổi: Kín với mọi người khác. Lợi: có một nơi riêng. Hại: công ty không có lối vào khi có khiếu nại.
- Nên xem lại: không

### DEC-712 - Ứng dụng Mac và iPhone gửi thông báo đẩy khi được nhắc tên
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Văn bản đã duyệt ghi hai ứng dụng không có thông báo đẩy (D-037, D-040).
- Đã quyết: Ngày 28/12 lúc 02:00, bạn chọn "Đẩy khi được nhắc tên" (phương án được đề xuất). Hai ứng dụng gửi thông báo đẩy khi một người được nhắc tên, được hỏi hoặc nhận tin riêng; tin khác chỉ hiện dấu; mỗi người tắt được; lời báo không chứa nội dung tin. Sửa văn bản đã duyệt.
- Rủi ro: bản đầu muộn hơn, chưa ai ước lượng; lời báo qua dịch vụ của Apple với khóa của CyberSkill, cả ở bản cài của khách.
- Nếu muốn đổi: Như văn bản đã duyệt. Lợi: không thêm việc xây. Hại: câu hỏi gấp có thể nằm tới một giờ.
- Nên xem lại: không

### DEC-713 - Dữ liệu không bao giờ bị xóa; tin riêng dùng để học; trợ lý học cho từng vai trò
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-734 và DEC-745 (mọi chữ đã lưu, cả nơi kín, dùng để học); DEC-796 (chủ và người được trao GOD xóa thật)
- Chuyện gì: Câu 81 hỏi tin nhắn trong CHAT được giữ bao lâu. Bạn trả lời bằng một ý định và một câu hỏi lại, không chọn phương án nào.
- Đã quyết: Ngày 28/12 lúc 02:06, bạn viết: sau này trợ lý AI có kho kiến thức, tự học và tiến hóa, nên mỗi vai trò ngày càng giỏi hơn; khi thay người chỉ xóa thông tin cá nhân. Sau đó bạn viết thêm: tin riêng vẫn dùng để học (khác khuyến nghị của chúng tôi), và dữ liệu không bao giờ bị xóa, người chat xóa thì tin chỉ chuyển sang ẩn, để làm kho kinh nghiệm. Lối xóa thật của DEC-711 là ngoại lệ. Chưa quyết: việc GOD xóa (DEC-691) và hồ sơ cá nhân xóa được (DEC-330); theo cách đọc của chúng tôi, quy tắc nói về việc người dùng xóa trong CHAT, và sẽ hỏi bạn.
- Rủi ro: luật về dữ liệu cá nhân có thể đòi xóa thật; với nhóm nhỏ, bài học không nêu tên vẫn có thể khiến người ta đoán ra ai; luật sư chưa đọc.
- Nếu muốn đổi: Theo việc; còn lại 1 năm. Lợi: ít dữ liệu cá nhân hơn. Hại: không còn tư liệu cho kho kinh nghiệm.
- Nên xem lại: không

### DEC-714 - Cấp trên đọc bản nháp và cuộc trò chuyện với trợ lý riêng
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-737 (đọc cả điều viết trước, không báo)
- Chuyện gì: Thành viên của một không gian đọc mọi bản nháp ở đó; lãnh đạo ngoài không gian chưa đọc được gì; trợ lý riêng đến ở một bản sau.
- Đã quyết: Ngày 28/12 lúc 03:05, bạn chọn "Mở cả hai" (không phải phương án được đề xuất). Cấp trên đọc bản nháp chưa nộp và cuộc trò chuyện của cấp dưới với trợ lý riêng; phần trợ lý có hiệu lực khi trợ lý riêng có, sau khi luật sư đọc. Chưa có hiệu lực: C-07 và D-013 giữ tới khi bạn thông qua một bản sửa đổi.
- Rủi ro: người ta thôi hỏi trợ lý thật lòng; rủi ro pháp lý cao nhất.
- Nếu muốn đổi: Kín cả hai. Lợi: người ta viết nháp và hỏi thật trong CyberOS. Hại: lãnh đạo chỉ thấy kế hoạch yếu khi nó được nộp.
- Nên xem lại: không

### DEC-715 - Lần đánh giá AI trả trong 200 USD mỗi tháng
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 61 (DEC-696) đặt hạn mức 200 USD mỗi tháng cho AI đám mây nhưng không nói lần đánh giá có nằm trong đó không.
- Đã quyết: Ngày 28/12 lúc 18:20, bạn chọn "Trong 200 USD mỗi tháng" (phương án được đề xuất). Lần đánh giá trước bản đầu dùng hạn mức đó, không có khoản riêng. Khác lựa chọn 1/10 (DEC-021) tách ngân sách đánh giá.
- Rủi ro: lần chạy tốn hơn 200 USD thì dừng, chờ tháng sau, bản đầu muộn hơn.
- Nếu muốn đổi: Khoản riêng, một lần. Lợi: lần chạy không chờ tháng sau. Hại: chi thêm tới 200 USD.
- Nên xem lại: không

### DEC-716 - Thay đổi thường của agent tự gộp sau review
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Hai điều bạn chọn ngược nhau: 7 và 9/12 (qua lời chuyển) thay đổi thường của agent tự gộp; Câu 26 ghi mỗi thay đổi của người có quyền ghi vẫn cần người khác duyệt.
- Đã quyết: Ngày 28/12 lúc 02:44, bạn chọn "Agent tự gộp sau review" (phương án được đề xuất). Thay đổi thường của agent gộp khi có bài review độc lập không còn lỗi; thay đổi nguy hiểm chờ bạn. Câu về người khác duyệt của Câu 26 chỉ áp cho người bạn nêu tên.
- Rủi ro: mã thường vào sản phẩm mà không ai đọc; bài review do agent đăng.
- Nếu muốn đổi: Mỗi thay đổi cần một người. Lợi: mỗi thay đổi có một người đọc. Hại: việc dừng khi bạn vắng.
- Nên xem lại: không

### DEC-717 - Bài kiểm thử bảo mật là thay đổi nguy hiểm
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Ngày 14/12 (qua lời chuyển) bạn chọn agent tự đổi mã băm của bài chặn lộ khóa sau review không còn lỗi (DEC-514). Câu 102 để riêng điểm này.
- Đã quyết: Ngày 28/12 lúc 03:00, bạn chọn "Nguy hiểm, chờ bạn" (phương án được đề xuất). Các bài kiểm thử bảo mật vào danh sách nguy hiểm; thay đổi của agent ở đó chờ bạn duyệt. Đảo lựa chọn 14/12. Ở Câu 102 bạn chọn hỏi riêng từng điểm mà không ghi số, nên ba điểm của Câu 102 và bốn điểm của Câu 103 đều được hỏi riêng.
- Rủi ro: nhiều thay đổi chờ bạn hơn; kê thiếu bài nào thì bài đó lọt.
- Nếu muốn đổi: Chỉ bài chặn lộ khóa. Lợi: ít thay đổi chờ hơn. Hại: các bài kiểm thử bảo mật khác không chờ bạn.
- Nên xem lại: không

### DEC-718 - Rút phép đăng review của agent dưới tài khoản Stephen
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Ngày 28/11 bạn cho agent đăng bài review dưới tài khoản của bạn (DEC-322); hiến chương sau đó ghi tài khoản ấy của riêng bạn.
- Đã quyết: Ngày 28/12 lúc 03:01, bạn chọn "Rút phép 28/11" (phương án được đề xuất). Bài review của agent chỉ đăng dưới tài khoản agent, có dòng đầu ghi không phải người, không phải lời duyệt.
- Rủi ro: khi tài khoản agent không đăng được, bài review và thay đổi đó chờ.
- Nếu muốn đổi: Giữ phép 28/11. Lợi: còn đường dự phòng. Hại: người đọc dễ tưởng bạn đã đọc mã.
- Nên xem lại: không

### DEC-719 - Danh sách thay đổi nguy hiểm giữ đủ, cả thư viện
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Ở Câu 102 bạn tách ba điểm ra hỏi riêng; đây là điểm (1).
- Đã quyết: Ngày 28/12 lúc 19:33, bạn chọn "Giữ đủ, cả thư viện" (phương án được đề xuất). Mọi loại đang chạy, cả mọi thay đổi tệp kê thư viện, chờ Stephen duyệt.
- Rủi ro: mỗi lần cập nhật thư viện chờ Stephen, kể cả bản vá bảo mật khi Stephen vắng; lời duyệt dễ thành hình thức.
- Nếu muốn đổi: Chỉ thư viện mới chờ Stephen. Lợi: bản vá không chờ. Hại: một phiên bản bị cài mã độc vào được mà không người nào đọc.
- Nên xem lại: không

### DEC-720 - Danh mục quyền: chỉ dòng cấp thêm quyền chờ Stephen
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Ngày 10/12 (DEC-477) mỗi thay đổi danh mục quyền của agent chờ Stephen; đây là điểm (2) của Câu 102.
- Đã quyết: Ngày 28/12 lúc 19:35, bạn chọn "Chỉ dòng cấp thêm quyền" (không phải phương án được đề xuất). Thu bớt quyền, thêm bảng chưa cấp cho ai, đổi tên là thay đổi thường; không chắc thì vẫn chờ. Đảo một phần lựa chọn 10/12. Chưa có hiệu lực: tới khi sửa xong công cụ và văn bản, mọi thay đổi danh mục vẫn chờ Stephen.
- Rủi ro: công cụ nhận sai một dòng cấp quyền thì quyền mới lọt qua; phải sửa công cụ.
- Nếu muốn đổi: Mọi thay đổi chờ Stephen. Lợi: không quyền nào đổi mà Stephen không thấy. Hại: nhiều lần chờ, dễ duyệt theo quán tính.
- Nên xem lại: không

### DEC-721 - Công cụ không chắc thì thay đổi chờ Stephen
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Điểm (3) của Câu 102: công cụ xếp mỗi thay đổi của agent là thường hay nguy hiểm.
- Đã quyết: Ngày 28/12 lúc 19:36, bạn chọn "Không chắc thì chờ bạn" (phương án được đề xuất). Không chắc, hoặc không chắc mọi phần là của agent, thì là nguy hiểm, chờ Stephen.
- Rủi ro: có thay đổi vô hại chờ Stephen.
- Nếu muốn đổi: Agent review quyết. Lợi: ít việc chờ. Hại: agent có thể bị dẫn sai lại quyết việc nào cần người.
- Nên xem lại: không

### DEC-722 - Agent đọc các lần dùng đường tắt ở kho .github mỗi tháng
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Văn bản đã duyệt ghi Stephen đọc ngày 15 mỗi tháng; đây là điểm (2) của Câu 103.
- Đã quyết: Ngày 28/12 lúc 19:37, bạn chọn "Agent đọc, bạn xem kết quả" (phương án được đề xuất). Stephen cấp cho tài khoản agent quyền chỉ đọc; ngày 15 agent lập danh sách; mỗi lần dùng đường tắt ngoài một yêu cầu gộp mở một việc cho Stephen. Trước khi cấp, một agent kiểm GitHub có quyền chỉ đọc này không (đề xuất của chúng tôi). Chưa có hiệu lực: plan mục 31 và việc T-MERGE01-15 (Stephen đọc ngày 15) giữ nguyên tới khi Stephen duyệt bản sửa.
- Rủi ro: thêm một quyền cho tài khoản agent; agent lỡ thì Stephen không biết.
- Nếu muốn đổi: Stephen tự đọc như hiện nay. Lợi: không thêm quyền. Hại: Stephen vắng thì lần đọc lỡ.
- Nên xem lại: không

### DEC-723 - Người nêu hoặc người duyệt đóng lỗi chặn duyệt
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Đặc tả có đề xuất của agent về ai đóng một lỗi chặn; chưa ai hỏi Stephen riêng điểm này.
- Đã quyết: Ngày 28/12 lúc 19:38, bạn chọn "Người nêu hoặc người duyệt" (phương án được đề xuất). Có ghi lý do, ai đóng, lúc nào; như mã đã xây.
- Rủi ro: người duyệt đóng được lỗi về chính bản mình sắp duyệt.
- Nếu muốn đổi: Người nêu, hoặc người thứ ba. Lợi: người duyệt không tự gạt. Hại: dự án dưới ba người không có người thứ ba.
- Nên xem lại: không

### DEC-724 - Phép đẩy trước lên môi trường thử gồm CHAT của bản đầu
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Ngày 24/12 (DEC-575) phép đẩy trước kéo dài tới lần nghiệm thu cuối của SDD; CHAT nay thuộc bản đầu.
- Đã quyết: Ngày 28/12 lúc 19:44, bạn chọn "Gồm CHAT của bản đầu" (phương án được đề xuất). Bốn điều kiện như cũ; EVOLVE không gồm; môi trường thật không đổi.
- Rủi ro: Stephen biết một thay đổi sau khi môi trường thử đã đổi.
- Nếu muốn đổi: CHAT hỏi từng lần. Lợi: Stephen thấy từng thay đổi trước. Hại: bản đầu chậm hơn.
- Nên xem lại: không

### DEC-725 - AI giữ GOD cũng mở được tin riêng, sau bản đầu
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Ngày 28/12 Stephen viết người có quyền hạn (GOD, chủ) mở được tin riêng khi cần; GOD là quyền cao nhất, AI giữ được nó.
- Đã quyết: Ngày 28/12 lúc 19:47, bạn chọn "AI giữ GOD cũng mở được" (không phải phương án được đề xuất). Từ khi AI được đọc cuộc trao đổi (sau bản đầu, sau luật sư); AI không giữ lại gì đã đọc; mỗi lần mở vào hồ sơ GOD.
- Rủi ro: nội dung tin riêng tới nhà cung cấp AI, có thể ở nước ngoài; AI mở nhầm hay bị dẫn dắt thì chỉ hồ sơ GOD ghi lại, không ai được báo.
- Nếu muốn đổi: Chỉ người mở để đọc. Lợi: không tin riêng nào tới nhà cung cấp AI. Hại: thêm một giới hạn của GOD; không người giữ GOD nào có mặt thì việc mở chờ.
- Nên xem lại: không

### DEC-726 - Tên người đã rời đi khỏi tin nhắn khi người đó yêu cầu
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Stephen viết khi thay người chỉ xóa thông tin cá nhân, không xóa kinh nghiệm; lần hỏi đầu và lần hỏi thứ hai được rút lại.
- Đã quyết: Ngày 28/12 lúc 20:25, bạn chọn "Tên đi khi người đó yêu cầu" (không phải phương án được đề xuất). Tên ở lại; công ty gỡ tên khi người đã rời yêu cầu hoặc khi luật đòi; tin nhắn ở lại.
- Rủi ro: người không biết quyền của mình thì tên nằm mãi; mỗi yêu cầu là một việc tay của chủ; hẹp hơn lời Stephen 28/12.
- Nếu muốn đổi: Nội dung ở lại, tên đi. Lợi: đúng lời 28/12. Hại: khi có tranh chấp, tin nhắn không cho biết ai đã viết.
- Nên xem lại: không

### DEC-727 - Cấp trên đọc phòng trao đổi của một không gian
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-737 (cả điều viết trước khi có vai trò)
- Chuyện gì: Ở Câu 90 Stephen chọn cấp trên đọc cả bản nháp; mỗi không gian có một phòng trong CHAT.
- Đã quyết: Ngày 28/12 lúc 20:26, bạn chọn "Có, như cạnh việc" (phương án được đề xuất). Cấp trên đọc phòng như đọc cuộc trao đổi cạnh việc, từ ngày đầu. Chưa có hiệu lực tới khi Stephen nhận bản sửa văn bản đã duyệt.
- Rủi ro: nhóm không còn nơi nào của mình mà lãnh đạo không đọc; chuyện hằng ngày chuyển sang nơi khác.
- Nếu muốn đổi: Không, chỉ thành viên. Lợi: mỗi nhóm có một nơi cho chuyện hằng ngày. Hại: bản nháp mở mà phòng lại đóng.
- Nên xem lại: không

### DEC-728 - Bản đầu có đủ cơ chế phân quyền, cả trang sửa vai trò
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-746 (không có vai trò cấp trên chỉ đọc kết quả)
- Chuyện gì: Ngày 27/12 Stephen đồng ý cơ chế: bảy vai trò có sẵn, sao chép, bật tắt từng quyền.
- Đã quyết: Ngày 28/12 lúc 20:27, bạn chọn "Thêm trang sửa vai trò" (không phải phương án được đề xuất). Vai trò Điều hành và Người đọc; mảng với Trưởng mảng; không gian hạn chế; trang sửa vai trò. Chưa có hiệu lực tới khi Stephen nhận bản sửa văn bản đã duyệt.
- Rủi ro: phần lớn nhất, bản đầu muộn nhất; mỗi công tắc là một cách mới để đặt sai; 82 hàm ghi dữ liệu phải đổi (câu hỏi ghi 52; coordinator đã báo Stephen con số 82 trước khi ghi); bản thiết kế đã sửa đếm khoảng 88 hàm hiện có và 43 trên 48 chính sách đọc.
- Nếu muốn đổi: Hai vai trò, có nơi kín. Lợi: thay đổi nhỏ nhất. Hại: chưa có việc sao chép và bật tắt quyền.
- Nên xem lại: không

### DEC-729 - Ý định: AI theo từng loại việc, từng module và cho chính CyberOS
- Loại: Ghi nhận
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 108 về trình chạy việc không có lựa chọn nào; Stephen viết hai tin nhắn về cách cấu hình AI.
- Đã quyết: Ngày 28/12 lúc 20:34 và 20:41, Stephen viết: mỗi loại việc AI công ty bật hay tắt, chọn nguồn AI (đều là khóa riêng của công ty) và đặt hạn mức; công ty đã bật thì người dùng dùng được, nhân viên cũng gắn được agent của họ; cơ chế áp dụng cho từng module riêng và cho chính CyberOS. Chưa có hiệu lực tới khi Stephen nhận bản sửa văn bản đã duyệt.
- Rủi ro: phải xây trang cài đặt theo loại việc và máy chủ AI chung; phần nào vào bản đầu chưa quyết.
- Nếu muốn đổi: Giữ một nguồn AI chung cho mọi việc. Lợi: ít phải xây. Hại: không chỉnh được từng việc, từng module.
- Nên xem lại: không

### DEC-730 - Nhân viên gắn AI riêng sau khi công ty bật loại việc đó
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 108b hỏi trong tin nhắn: nhân viên có gắn được AI của họ khi công ty chưa cho phép không.
- Đã quyết: Ngày 28/12 lúc 20:41, Stephen chọn 1 (phương án được đề xuất). Công ty bật theo từng loại việc, rồi nhân viên mới gắn được AI của họ; giữ D-036 và DEC-288, nay theo từng loại việc.
- Rủi ro: nhân viên phải chờ công ty bật.
- Nếu muốn đổi: Nhân viên luôn gắn được. Lợi: tự do nhất. Hại: nội dung của khách có thể tới một tài khoản cá nhân mà công ty không kiểm tra được.
- Nên xem lại: không

### DEC-731 - Một trần AI chung, bên dưới là hạn mức từng module và từng loại việc
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 108 hỏi trong tin nhắn: có một trần chung cho mọi loại việc không.
- Đã quyết: Ngày 28/12 lúc 20:45, Stephen chọn 1 (phương án được đề xuất). Ở CyberSkill trần chung là 200 USD mỗi tháng (giữ DEC-696, DEC-715). Chưa có hiệu lực: trần vẫn là 0 USD (DEC-021) tới khi Stephen nhận bản sửa hiến chương cho AI đám mây.
- Rủi ro: các hạn mức cộng lại vượt trần thì việc chạy sau có thể dừng dù còn hạn mức riêng.
- Nếu muốn đổi: Chỉ có hạn mức riêng. Lợi: các việc không ảnh hưởng nhau. Hại: tổng tiền tăng mỗi lần bật thêm một việc; khác Câu 61.
- Nên xem lại: không

### DEC-732 - Máy chủ AI của công ty cho cả nhóm: sau bản đầu
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Công ty nối AI bằng khóa nhà cung cấp, hoặc từng người chạy mô hình trên máy mình; chưa có cách nối một máy chủ của công ty cho cả nhóm.
- Đã quyết: Ngày 28/12 lúc 23:41, bạn chọn "Sau bản đầu" (phương án được đề xuất). Xây sau bản đầu và trước bản cho khách đầu; nối một lần ở phần lõi CyberOS, module nào cũng dùng. Ở bản đầu "tự host" chỉ là máy của từng người.
- Rủi ro: ở bản đầu "tự host" hẹp hơn lời 28/12; CyberSkill không tự thử phần này ở bản đầu; văn bản đã duyệt phải sửa sau đó.
- Nếu muốn đổi: Ở bản đầu. Lợi: đủ lời 28/12 ngay; mô hình lớn trên máy chủ có thể đạt đánh giá. Hại: bản đầu muộn hơn; một lối gọi mới tới địa chỉ do chủ nhập, phải kiểm tra bảo mật kỹ.
- Nên xem lại: không

### DEC-733 - Bản đầu: hạn mức riêng cho hai loại việc AI đang có
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Chủ bật tắt từng mô hình AI và đặt một trần chung; chỉ trình chạy việc có hạn mức riêng. Bản đầu có hai loại việc dùng khóa công ty: AI trong SDD và lần đánh giá.
- Đã quyết: Ngày 28/12 lúc 23:43, bạn chọn "Hạn mức hai loại đang có" (phương án được đề xuất). Bản đầu có hạn mức riêng cho hai loại đó, dưới trần chung. Sau bản đầu, trước bản cho khách đầu: trang mỗi loại việc một dòng theo module, công tắc cho nhân viên gắn AI riêng theo loại việc, sổ chi tiêu về phần lõi.
- Rủi ro: lời 28/12 chờ; ở bản đầu chủ cho gắn AI riêng theo mô hình, chưa theo loại việc.
- Nếu muốn đổi: Cả trang ở bản đầu. Lợi: đủ lời 28/12 ngay; sẵn cho việc bán riêng một module. Hại: phần xây lớn nhất, bản đầu muộn nhất; mỗi công tắc là một cách mới để đặt sai.
- Nên xem lại: không

### DEC-734 - Công ty dùng mọi chữ đã lưu để rút bài học
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (DEC-761: bài học đầu tiên không chờ luật sư)
- Chuyện gì: Câu 80f hỏi công ty dùng tin nhắn để học tới đâu.
- Đã quyết: Ngày 28/12 lúc 20:26, bạn chọn "Rộng: công ty dùng mọi tin" (phương án được đề xuất). Công ty dùng mọi chữ đã lưu, cả tin riêng, tin đã xóa (đã ẩn), bản nháp và lời với trợ lý; không cần ai đồng ý. Nới về sau chỉ áp cho chữ viết sau đó. AI chỉ đọc tin sau bản đầu và sau luật sư (như câu hỏi ghi). Câu này cũng trả lời cách một bài học rời tin riêng: không cần đồng ý, như mọi chữ đã lưu.
- Rủi ro: nhóm nhỏ thì bài học vẫn chỉ ra người; người ta thôi viết thật; bài học đã rút không thu lại.
- Nếu muốn đổi: Hẹp: có lời đồng ý. Lợi: người ta vẫn viết thật. Hại: ít bài học hơn; nới về sau không áp cho tin cũ.
- Nên xem lại: không

### DEC-735 - Cấp trên thấy mọi số đo của không gian theo thời gian, có xếp hạng
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-845, DEC-846 và DEC-848
- Chuyện gì: Câu 96 hỏi lãnh đạo có thấy xu hướng của một không gian theo thời gian không.
- Đã quyết: Ngày 28/12 lúc 20:48, bạn chọn "Mọi số đo, có xếp hạng" (không phải phương án được đề xuất). Cấp trên thấy mọi số đo theo thời gian, kể cả xếp hạng các không gian và thời gian của từng bước. Chưa có hiệu lực tới khi bạn duyệt một bản sửa đổi.
- Rủi ro: xếp hạng khiến các nhóm giấu vấn đề; thời gian của một bước do một người giữ là số đo về chính người đó.
- Nếu muốn đổi: Xu hướng của không gian, không số về một người. Lợi: đáp lời ở Câu 73. Hại: nhóm ba người vẫn đoán được ai sau con số.
- Nên xem lại: không

### DEC-736 - Cấp trên thấy mọi số về từng người, có lịch sử và so sánh
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-845, DEC-846 và DEC-848
- Chuyện gì: Câu 95 hỏi lãnh đạo thấy gì về từng người trong một không gian.
- Đã quyết: Ngày 28/12 lúc 22:14, bạn chọn "Mọi số về từng người" (không phải phương án được đề xuất). Cấp trên thấy mọi số về một người, có lịch sử và so sánh người với người; mỗi người thấy điều hiện về mình. Chưa có hiệu lực tới khi bạn duyệt một bản sửa đổi.
- Rủi ro: đo người chứ không đo việc; thêm căng thẳng mà không thêm kết quả; rủi ro pháp lý cao nhất.
- Nếu muốn đổi: Có tên, hiện ngay, không bảng số theo người. Lợi: thấy nguy cơ ngay. Hại: lãnh đạo đọc tên trước người đó.
- Nên xem lại: có

### DEC-737 - Cấp trên đọc mọi thứ ngay khi có vai trò, cả điều viết trước đó
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 99 hỏi khi vai trò cấp trên bắt đầu, lãnh đạo có đọc điều đã viết trước đó không.
- Đã quyết: Ngày 28/12 lúc 23:16, bạn chọn "Mở ngay, không báo trước" (không phải phương án được đề xuất). Từ lúc có vai trò, cấp trên đọc mọi thứ trong không gian, cũ và mới, không báo trước; cũng vậy khi không gian chuyển sang mảng khác (đề xuất của chúng tôi, như câu hỏi ghi). Chưa có hiệu lực tới khi bạn duyệt một bản sửa đổi.
- Rủi ro: lời hứa cũ "chỉ thành viên đọc" vỡ trong một phút và không rút lại được.
- Nếu muốn đổi: Báo trước; mở cả cũ và mới. Lợi: lời hứa cũ kết thúc công khai. Hại: lời báo không giúp điều đã viết.
- Nên xem lại: không

### DEC-738 - Sản phẩm không có lời báo nào trước khi một người bị đọc hay bị đo
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-860 (một dòng báo sau khi khôi phục hay khôi phục chủ)
- Chuyện gì: Câu 99b hỏi sau Câu 99, lời báo nào còn lại.
- Đã quyết: Ngày 29/12 lúc 00:52, bạn chọn "Không lời báo nào" (không phải phương án được đề xuất). Không có lời báo ngày đầu, trước một vai trò mới, một lần chuyển mảng hay số về người; mỗi nơi chỉ ghi ai đọc được. Chưa có hiệu lực tới khi bạn duyệt một bản sửa đổi.
- Rủi ro: người ta không biết mình bị đọc, bị đo; rủi ro pháp lý cao nhất.
- Nếu muốn đổi: Chỉ lời báo ngày đầu. Lợi: giữ được Câu 80f và Câu 99. Hại: người vào từ lâu không được nhắc khi có người đọc mới.
- Nên xem lại: có

### DEC-739 - Không có lời báo, công ty vẫn dùng mọi chữ đã lưu để học
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (DEC-761: bài học đầu tiên không chờ luật sư)
- Chuyện gì: Câu 80i hỏi khi sản phẩm không có lời báo, công ty dùng chữ đã lưu để học tới đâu.
- Đã quyết: Ngày 29/12 lúc 02:25, bạn chọn 1 (phương án được đề xuất). Công ty vẫn dùng mọi chữ đã lưu; [one clause not published]. Luật sư đọc trước khi rút bài học đầu tiên (như câu hỏi ghi).
- Rủi ro: người ta hiểu "Xóa" là mất hẳn.
- Nếu muốn đổi: Người viết đồng ý từng bài học. Lợi: người ta vẫn viết thật. Hại: ít bài học; khác Câu 80f; người đã nghỉ thì không hỏi được.
- Nên xem lại: không

### DEC-740 - Ghi ngay các câu trả lời về nhân viên vào kho công khai
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 100b hỏi các câu trả lời về việc đọc và đo nhân viên được ghi vào kho mã lúc nào.
- Đã quyết: Ngày 30/12 lúc 15:48, bạn chọn 3 (không phải phương án được đề xuất): ghi ngay, kho vẫn công khai, không chờ luật sư. Một số câu vẫn được che (theo quyết định của điều phối).
- Rủi ro: đã đăng thì không rút lại được, trong khi luật sư chưa đọc.
- Nếu muốn đổi: Chỉ ghi khi kho đã riêng tư. Lợi: người ngoài không đọc được. Hại: phần quyền đọc, CHAT và số đo của bản đầu phải chờ.
- Nên xem lại: không

### DEC-741 - Không điểm nào về dữ liệu nhân viên chờ luật sư
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (DEC-761: bài học đầu tiên không chờ luật sư)
- Chuyện gì: Câu 100 hỏi điểm nào phải chờ luật sư đọc rồi mới được dùng.
- Đã quyết: Ngày 30/12 lúc 15:49, bạn chọn 3 (không phải phương án được đề xuất). Cả năm điểm chạy ngay: xem việc theo tên, số đo và so sánh từng người, cấp trên đọc việc và bản nháp, tin cạnh việc và trong phòng, tin riêng. Điểm nào cũng tắt được ngay nếu luật sư yêu cầu; luật sư vẫn đọc; bản đầu và năm điểm không chờ, nhưng bài học đầu tiên và việc AI đọc tin vẫn chờ luật sư. Theo cách hiểu của chúng tôi, việc mở tin riêng không báo và việc lưu tin cũng không còn giữ bản đầu lại (never-deleted-lawyer). Chưa có hiệu lực tới khi bạn duyệt một bản sửa đổi.
- Rủi ro: nếu luật sư thấy sai thì công ty đã sai suốt thời gian đó; điều đã đọc, đã đo không rút lại được.
- Nếu muốn đổi: Điểm 1, 2, 4, 5 chờ, điểm 3 chạy ngay. Lợi: chưa tin nào được lưu, chưa ai bị đo trước luật sư. Hại: chưa dùng được CHAT.
- Nên xem lại: có

### DEC-742 - Bảng số, lịch sử và so sánh từng người có ngay ở bản đầu
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-845, DEC-846 và DEC-848
- Chuyện gì: Câu 95f hỏi phần số về từng người có ở bản đầu hay sau.
- Đã quyết: Ngày 30/12 lúc 15:57, bạn chọn 1 (phương án được đề xuất): có ở bản đầu và bật luôn. Chưa có hiệu lực tới khi bạn duyệt một bản sửa đổi.
- Rủi ro: bản đầu muộn hơn; lúc đầu con số có thể gây hiểu sai về một người; rủi ro pháp lý bắt đầu ngay.
- Nếu muốn đổi: Sau bản đầu. Lợi: bản đầu không muộn thêm. Hại: điều chọn ở Câu 95 chờ thêm một bản.
- Nên xem lại: không

### DEC-743 - Số về từng người gồm cả giờ đăng nhập, đọc và viết
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 95d hỏi "mọi số" có gồm giờ giấc của một người không.
- Đã quyết: Ngày 30/12 lúc 15:58, bạn chọn 3 (không phải phương án được đề xuất): gồm cả giờ giấc, không chờ luật sư; xây sau bản đầu. Điều này khác câu trả lời ngày 29/11 (DEC-330).
- Rủi ro: người ta đăng nhập hay mở tin cho có; rủi ro pháp lý cao nhất trong ba lựa chọn.
- Nếu muốn đổi: Chỉ số về công việc. Lợi: không đo thói quen. Hại: hẹp hơn "mọi số".
- Nên xem lại: không

### DEC-744 - Mặc định đồng nghiệp không thấy số của nhau; chủ bật thêm được
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-846 (chủ không mở số của người khác cho vai trò thành viên)
- Chuyện gì: Câu 95b hỏi đồng nghiệp có thấy số và bảng so sánh của nhau không.
- Đã quyết: Ngày 30/12 lúc 15:59, bạn chọn 1 (phương án được đề xuất). Mặc định chỉ cấp trên, quản lý dự án và trưởng nhóm thấy; chủ bật thêm được cho một vai trò thành viên, xem trước ai sẽ thấy thêm. Chưa có hiệu lực tới khi bạn duyệt một bản sửa đổi.
- Rủi ro: bật nhầm một công tắc là cả nhóm thấy bảng xếp người.
- Nếu muốn đổi: Cả nhóm luôn thấy. Lợi: minh bạch nhất. Hại: người ta làm vì con số hơn là vì việc.
- Nên xem lại: không

### DEC-745 - Chữ trong nơi kín cũng được dùng để rút bài học
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 92b hỏi chữ viết trong nơi kín (lương, khiếu nại, pháp lý) có được dùng để học không.
- Đã quyết: Ngày 30/12 lúc 16:00, bạn chọn 2 (không phải phương án được đề xuất): dùng như mọi chữ khác. Phần rút bài học đến sau bản đầu (như câu hỏi ghi).
- Rủi ro: bài học mang nội dung ra ngoài danh sách và không thu lại được; nhóm nhỏ dễ đoán ra ai khiếu nại, lương của ai.
- Nếu muốn đổi: Không, nơi kín đứng ngoài. Lợi: khiếu nại và lương không lộ qua bài học. Hại: kinh nghiệm xử lý vụ việc không đến người làm sau.
- Nên xem lại: có

### DEC-746 - Cấp trên luôn đọc đủ, không có vai trò chỉ đọc kết quả
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 91e hỏi có vai trò cấp trên nào chỉ đọc kết quả không.
- Đã quyết: Ngày 30/12 lúc 16:04, bạn chọn 1 (phương án được đề xuất): cấp trên luôn đọc cả bản nháp và lời trao đổi; trình sửa vai trò không có công tắc cho hai phần này (cách hiểu của chúng tôi). Chưa có hiệu lực tới khi bạn duyệt một bản sửa đổi.
- Rủi ro: kiểm toán viên đọc cả bản nháp và phòng trao đổi mà họ không cần.
- Nếu muốn đổi: Chủ tắt được hai phần đó ở một vai trò chỉ đọc. Lợi: người chỉ cần kết quả không đọc chữ chưa xong. Hại: lãnh đạo có thể nhận nhầm vai trò thiếu.
- Nên xem lại: không

### DEC-747 - Mỗi người không thấy mình đứng thứ mấy; cấp trên thấy
- Loại: Quy tắc
- Trạng thái: Đã sửa bởi DEC-845, DEC-846 và DEC-848
- Chuyện gì: Câu 95e hỏi mỗi người có thấy vị trí của mình trong bảng so sánh không.
- Đã quyết: Ngày 30/12 lúc 16:04, bạn chọn 2 (không phải phương án được đề xuất), với lời "cấp trên thì thấy, ngang cấp không thấy". Mỗi người thấy số của mình và ai xem được số đó. Đây là mặc định: công tắc của Câu 95b (DEC-744) vẫn giữ (cách hiểu của chúng tôi, đã báo bạn ngày 30/12 lúc 16:05; bạn không đổi). Chưa có hiệu lực tới khi bạn duyệt một bản sửa đổi.
- Rủi ro: lãnh đạo biết một người đứng cuối mà chính họ không biết.
- Nếu muốn đổi: Thấy vị trí của mình. Lợi: họ thấy đủ điều lãnh đạo thấy. Hại: nhóm nhỏ đoán ra đồng nghiệp.
- Nên xem lại: không

### DEC-748 - Thêm người đọc thì không gửi tin, chỉ ghi một dòng
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 99c hỏi khi một nơi có thêm người đọc, thành viên có nhận tin không.
- Đã quyết: Ngày 30/12 lúc 16:04, bạn chọn 1 (phương án được đề xuất): không gửi tin; thêm một dòng trong hồ sơ và danh sách "Ai xem được". Chưa có hiệu lực tới khi bạn duyệt một bản sửa đổi.
- Rủi ro: thành viên chỉ biết khi tự mở ra xem.
- Nếu muốn đổi: Một dòng trong bản tin kế tiếp. Lợi: mọi người biết mà không phải tìm. Hại: khác hướng Câu 99b.
- Nên xem lại: không

### DEC-749 - Việc agent làm cộng vào số của người chịu trách nhiệm
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 97b hỏi số việc do agent của một người làm có cộng vào số của người đó không.
- Đã quyết: Ngày 30/12 lúc 16:10, bạn chọn 2 (không phải phương án được đề xuất): cộng vào, cả trong bảng so sánh (cách hiểu của chúng tôi), kèm ghi chú phần do agent làm. Chưa có hiệu lực tới khi bạn duyệt một bản sửa đổi.
- Rủi ro: so sánh người có agent với người không có thì lệch; số phồng lên theo số lần agent chạy.
- Nếu muốn đổi: Dòng riêng, không cộng. Lợi: thấy rõ phần của người và của agent. Hại: người giỏi giao việc cho agent trông như làm ít.
- Nên xem lại: không

### DEC-750 - Kho cyberos chuyển riêng tư khi bạn quyết định
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 22e hỏi khi nào kho cyberos chuyển sang riêng tư, vì bản đầu nay có thêm CHAT, bảng số về nhân viên [one clause not published].
- Đã quyết: Ngày 30/12 lúc 16:51, bạn trả lời bằng lời của mình (không phải một lựa chọn có sẵn): "22e khi tôi quyết định, vì hiện tại chưa đưa CyberOS vào sử dụng nên cũng chưa ai dùng". Kho chỉ chuyển riêng tư khi bạn quyết; bản phát hành SDD không còn đặt mốc (cách hiểu của chúng tôi). Theo cách hiểu của chúng tôi, lần cấp GOD cho AI cần cả hai điều: sau bản đầu (DEC-675) và kho đã riêng tư có cảnh báo, nay theo lời bạn.
- Rủi ro: các phần để bán và bảng số về nhân viên vẫn đọc và sao chép được khi kho còn công khai; đã bị sao chép thì không thu lại được.
- Nếu muốn đổi: Chuyển riêng tư ngay trước lần gộp đầu tiên của [one clause not published], CHAT hoặc bảng số. Lợi: các phần để bán không công khai. Hại: khoảng 180 đến 190 USD mỗi tháng cho các bước kiểm tra, và phải thay bước duyệt phát hành.
- Nên xem lại: không

### DEC-751 - Sau khi AI được cấp GOD ở kho mã, các thứ canh gác vẫn chờ bạn duyệt
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 109 hỏi sau khi AI được cấp GOD ở kho mã, thay đổi nguy hiểm nào của nó còn chờ bạn duyệt.
- Đã quyết: Ngày 30/12 lúc 16:56, bạn chọn 1 (phương án được đề xuất). Hiến chương, quy tắc, công cụ kiểm tra, cài đặt GitHub trong kho, kiểm thử bảo mật, thư viện, cấp quyền cơ sở dữ liệu, tệp cấu hình SDD, chỉ dẫn cho agent và dòng GOD vẫn chờ bạn. AI tự gộp hồ sơ công việc, và văn bản đã duyệt khi có đủ bản ghi hỏi đáp với bạn. Điều này hẹp hơn lựa chọn ngày 12/12 (DEC-499).
- Rủi ro: các việc này dừng khi bạn vắng.
- Nếu muốn đổi: Như đã chọn ngày 12/12. Lợi: việc không dừng khi bạn vắng. Hại: AI bị dẫn sai có thể nới bước kiểm tra rồi tự đăng review.
- Nên xem lại: không

### DEC-752 - Ở kho cyberos, chỉ người có tên giữ đường tắt; AI thì không
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 110 hỏi ở kho cyberos, ai được đi đường tắt qua ba bộ luật của GitHub (nhánh chính, các nhánh lâu dài, các tệp chạy bước kiểm tra).
- Đã quyết: Ngày 30/12 lúc 17:03, bạn chọn 1 (phương án được đề xuất): chỉ bạn và các chủ là người có đường tắt, như ở kho .github (DEC-662). Đổi lựa chọn ngày 12 và 13/12. Mỗi lần đổi danh sách có dòng quyết định trước (DEC-670).
- Rủi ro: bạn phải thêm tên khi có chủ mới; chưa biết bộ luật thứ ba có nhận tên người không, phải thử; một chủ tổ chức vẫn sửa lại được danh sách, nên đây là rào chắn chứ không phải khóa.
- Nếu muốn đổi: Giữ như ngày 12 và 13/12. Lợi: không phải đổi cài đặt. Hại: không có máy nào chặn AI bị dẫn sai.
- Nên xem lại: không

### DEC-753 - Trên GitHub, tài khoản AI giữ GOD không là chủ tổ chức
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 110b hỏi trên GitHub, tài khoản AI giữ GOD có là chủ tổ chức không.
- Đã quyết: Ngày 30/12 lúc 17:03, bạn chọn 1 (phương án được đề xuất): AI chỉ là thành viên, có quyền quản trị ở các kho nó làm. Đổi lựa chọn ngày 12/12 (DEC-499). Sau đó điều phối đọc cài đặt thật: năm bộ luật thuộc riêng kho cyberos, trong đó có bộ bảo vệ thẻ phát hành. Cách sửa của điều phối, đã báo bạn lúc 17:11 (cách hiểu của chúng tôi): trước lần cấp GOD, bạn chuyển các bộ luật bảo vệ thẻ lên cấp tổ chức, theo hướng dẫn của agent.
- Rủi ro: việc chỉ chủ tổ chức làm được (thêm thành viên, sửa bộ luật của tổ chức, thanh toán) chờ bạn; danh sách các việc này chưa đủ, agent thử trước lần cấp.
- Nếu muốn đổi: AI là chủ tổ chức, như ngày 12/12. Lợi: không việc nào chờ vì thiếu quyền. Hại: AI bị dẫn sai gỡ được bạn và sửa được danh sách đường tắt.
- Nên xem lại: không

### DEC-754 - Phong bì niêm phong để công ty chạy tiếp khi bạn vắng lâu
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 59 hỏi nếu bạn không làm việc được trong thời gian dài, ai mở được máy chủ và các tài khoản để công ty chạy tiếp.
- Đã quyết: Ngày 30/12 lúc 17:10, bạn chọn 1 (phương án được đề xuất): một phong bì niêm phong, chỉ mở sau 30 ngày không liên lạc được với bạn. Hồ sơ công khai chỉ ghi quy tắc. Agent viết hướng dẫn làm phong bì. Hạn trước bản đầu là cách hiểu của chúng tôi.
- Rủi ro: không ghi ở hồ sơ công khai.
- Nếu muốn đổi: không ghi ở hồ sơ công khai.
- Nên xem lại: không

### DEC-755 - Bốn việc của người duyệt thành công tắc ở bản đầu
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 91c hỏi trang sửa vai trò có cho chủ bật bốn việc của người duyệt (thành viên, cài đặt, xuất dữ liệu, quyền của tài khoản agent) cho vai trò khác không.
- Đã quyết: Ngày 30/12 lúc 15:50, bạn chọn 2 (không phải phương án được đề xuất): thành công tắc ngay ở bản đầu. Hiến chương sửa theo. Cách hiểu của chúng tôi, đã báo bạn lúc 17:22: người do người làm bản sửa đổi thêm vào không được tính là người đánh giá độc lập của bản đó; người đang đánh giá chỉ bị gỡ bởi người không làm phần nào của bản đó. Chưa có hiệu lực tới khi bạn duyệt một bản sửa đổi.
- Rủi ro: bản đầu muộn hơn; vai trò được bật tự thêm người đọc và tự xuất dữ liệu được.
- Nếu muốn đổi: Giữ ở người duyệt. Lợi: người quyết một việc không tự thêm người đọc. Hại: người duyệt vắng thì bốn việc chờ.
- Nên xem lại: có

### DEC-756 - Ở bản đầu, chỉ chủ làm các việc quản trị công ty
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 91d hỏi ngoài chủ, có người thứ hai làm được các việc quản trị công ty (nhận người, cho rời, bật tắt module, khóa AI, hạn mức) không.
- Đã quyết: Ngày 30/12 lúc 15:51, bạn chọn 1 (phương án được đề xuất). Vai trò "Quản trị hệ thống" vẫn hiện trên trang vai trò, kèm dòng "Có ở bản sau". Chưa có hiệu lực tới khi bạn duyệt một bản sửa đổi.
- Rủi ro: chỉ sáu trên bảy vai trò chạy ở bản đầu.
- Nếu muốn đổi: Có người thứ hai ngay ở bản đầu. Lợi: công ty không dừng khi chủ vắng. Hại: bản đầu muộn thêm; tài khoản đó bị lấy cắp thì kẻ lấy cắp đổi được khóa AI.
- Nên xem lại: không

### DEC-757 - Cấp trên biết một nơi kín tồn tại tùy theo loại
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 93 hỏi cấp trên có biết một nơi kín tồn tại không.
- Đã quyết: Ngày 30/12 lúc 15:53, bạn chọn 1 (phương án được đề xuất). Nơi kín về lương, nhân sự, pháp lý, thỏa thuận bảo mật thì cấp trên thấy là có. Vụ việc về một người (khiếu nại, kỷ luật, điều tra) thì ẩn. Chưa có hiệu lực tới khi bạn duyệt một bản sửa đổi.
- Rủi ro: chủ phải chọn đúng loại khi tạo; khác một phần điều bạn đồng ý ngày 27/12.
- Nếu muốn đổi: Cấp trên luôn biết là có. Lợi: không gì giấu được lãnh đạo. Hại: người khiếu nại có thể bị lộ.
- Nên xem lại: không

### DEC-758 - Trưởng mảng giao việc được ở mọi không gian thường của mảng
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 91f hỏi trưởng mảng có được giao việc ở một không gian của mảng khi không là thành viên ở đó không.
- Đã quyết: Ngày 30/12 lúc 15:56, bạn chọn 1 (phương án được đề xuất): giao việc, đặt hạn và thứ tự, trừ nơi kín. Chưa có hiệu lực tới khi bạn duyệt một bản sửa đổi.
- Rủi ro: hai người cùng điều một người; kế hoạch dự án có thể đổi mà người dẫn nó không quyết.
- Nếu muốn đổi: Chỉ thấy và đặt câu hỏi. Lợi: mỗi không gian có một nơi điều việc. Hại: việc nghẽn vẫn phải nhờ người khác.
- Nên xem lại: không

### DEC-759 - Khi hai người đặt khác nhau, theo lần đặt sau cùng và báo người đặt trước
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 91g hỏi khi trưởng mảng và người quản lý dự án đặt khác nhau cho cùng một việc, theo ai.
- Đã quyết: Ngày 30/12 lúc 15:57, bạn chọn 1 (phương án được đề xuất): theo lần đặt sau cùng, người đặt trước được báo; hồ sơ ghi ai đặt và lúc nào (cách hiểu của chúng tôi). Đề xuất của chúng tôi, đã báo bạn lúc 17:22: việc trễ chỉ tính cho một người từ lúc họ nhận việc hoặc nhận hạn mới; không đổi hạn thành một ngày đã qua; ngày nghỉ đã báo không tính. Chưa có hiệu lực tới khi bạn duyệt một bản sửa đổi.
- Rủi ro: hai người có thể đổi qua đổi lại; sản phẩm không nói ai có tiếng nói cuối.
- Nếu muốn đổi: Theo trưởng mảng. Lợi: có một tiếng nói cuối. Hại: người dẫn dự án không sửa được kế hoạch của mình.
- Nên xem lại: không

### DEC-760 - Chủ xuất một dự án thì hồ sơ dự án ghi một dòng
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 36 hỏi khi chủ xuất một dự án mà chủ không là thành viên, các thành viên có biết không.
- Đã quyết: Ngày 30/12 lúc 17:08, bạn chọn 1 (phương án được đề xuất): một dòng trong hồ sơ dự án (ai xuất, lúc nào, gồm gì), không gửi thông báo. Hồ sơ vẫn đọc được khi module đã tắt vì hết bản quyền (cách hiểu của chúng tôi). Chưa có hiệu lực tới khi bạn duyệt một bản sửa đổi.
- Rủi ro: không mở hồ sơ thì không biết.
- Nếu muốn đổi: Báo cho từng thành viên. Lợi: nhóm luôn biết. Hại: khác hướng "không báo" bạn đã chọn.
- Nên xem lại: không

### DEC-761 - Bài học đầu tiên không chờ luật sư; tắt được nếu luật sư yêu cầu
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 120 hỏi bài học đầu tiên rút từ chữ của nhân viên có chờ luật sư đọc trước không.
- Đã quyết: Ngày 30/12 lúc 17:41, bạn chọn 2 (không phải phương án được đề xuất): bài học chạy khi xây xong, tắt được nếu luật sư yêu cầu. AI mở hay đọc tin nhắn vào việc khác ngoài rút bài học vẫn chờ luật sư (cách hiểu của chúng tôi). Luật sư vẫn đọc việc dùng chữ đã lưu.
- Rủi ro: [các điểm lợi và hại không được công bố]
- Nếu muốn đổi: Chờ luật sư đọc trước. [các điểm lợi và hại không được công bố]
- Nên xem lại: có

### DEC-762 - Nới quy tắc đọc của cơ sở dữ liệu thì chờ bạn
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 123 hỏi khi agent sửa quy tắc "ai đọc được dòng nào" trong cơ sở dữ liệu, thay đổi đó có chờ bạn duyệt không.
- Đã quyết: Ngày 30/12 lúc 17:47, bạn chọn 1 (phương án được đề xuất): bỏ hoặc nới một quy tắc đọc, hoặc sửa một hàm trong danh sách đóng (thành viên, đăng nhập, bảo vệ chủ), thì chờ bạn. Không chắc thì chờ. Chỉ siết lại thì không chờ. Danh sách hàm là đề xuất của chúng tôi.
- Rủi ro: [các điểm lợi và hại không được công bố]
- Nếu muốn đổi: [các lựa chọn khác không được công bố]
- Nên xem lại: không

### DEC-763 - Cảnh báo bảo mật thư viện không làm dừng việc khác
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 125 hỏi khi một thư viện có cảnh báo bảo mật mới, việc khác có dừng không.
- Đã quyết: Ngày 30/12 lúc 17:53, bạn chọn 1 (phương án được đề xuất): bước kiểm chỉ chặn thay đổi thư viện thêm cảnh báo mới; mỗi ngày có một lần kiểm báo bạn các cảnh báo khác; bản vá vẫn chờ bạn (DEC-719). Chưa có hiệu lực tới khi bạn nhận bản sửa C-38; thời hạn vá 7 và 30 ngày của C-38 giữ nguyên (cách hiểu của chúng tôi).
- Rủi ro: [các điểm lợi và hại không được công bố]
- Nếu muốn đổi: [các lựa chọn khác không được công bố]
- Nên xem lại: không

### DEC-764 - Hiến chương giữ nguyên tắc; chi tiết vận hành ra văn bản riêng
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 54 hỏi có tách chi tiết vận hành khỏi hiến chương không.
- Đã quyết: Ngày 30/12 lúc 22:34, bạn chọn 1 (phương án được đề xuất): hiến chương giữ nguyên tắc, chi tiết sang văn bản vận hành. Mỗi lần sửa văn bản đó vẫn chờ bạn (DEC-751) nhưng không thành phiên bản hiến chương mới. Việc tách đi cùng bản chuẩn (cách hiểu của chúng tôi); agent đề xuất cách xếp, bạn duyệt một lần. Chưa có hiệu lực tới khi bạn nhận một bản sửa hiến chương (cách hiểu của chúng tôi).
- Rủi ro: mỗi quy tắc phải được xếp một lần; chi tiết vẫn chờ khi bạn vắng.
- Nếu muốn đổi: Giữ một văn bản. Lợi: không phải xếp. Hại: mỗi chi tiết nhỏ là một phiên bản hiến chương.
- Nên xem lại: không

### DEC-765 - Trường hợp một người có quy tắc riêng; mỗi phán quyết cần bài review lưu thành tệp
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 56 hỏi khi viết lại bản chuẩn, việc bạn làm một mình nên là quy tắc riêng hay vẫn ghi ngoại lệ ở từng phán quyết.
- Đã quyết: Ngày 30/12 lúc 22:36, bạn chọn 1 (phương án được đề xuất): bản chuẩn ghi trường hợp một người với quy tắc riêng; mỗi phán quyết Gate cần một bài review độc lập lưu thành tệp, thiếu thì công cụ từ chối. Điều này áp cả cho phán quyết của AI thay bạn (cách hiểu của chúng tôi). Đổi lựa chọn ngày 28/11 (DEC-314 Q4). Chưa có hiệu lực tới khi bạn nhận một bản sửa hiến chương (cách hiểu của chúng tôi). Tới khi đó, phán quyết vẫn ghi năm ngoại lệ.
- Rủi ro: phải sửa hiến chương và công cụ.
- Nếu muốn đổi: Giữ ngoại lệ ở từng phán quyết. Lợi: không sửa công cụ. Hại: ngoại lệ lặp mãi.
- Nên xem lại: không

### DEC-766 - Chế độ một người kết thúc khi bạn ghi tên người thứ hai
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 57 hỏi khi nào chế độ "một người" ở kho mã kết thúc.
- Đã quyết: Ngày 30/12 lúc 22:38, bạn chọn 1 (phương án được đề xuất): chỉ khi bạn ghi một dòng nêu tên người thứ hai và vai trò của họ. Đổi điều bạn chấp nhận ngày 19/11. Chưa có hiệu lực tới khi bạn nhận bản sửa hiến chương; tới khi đó C-32 vẫn áp dụng (cách hiểu của chúng tôi). Đề xuất của chúng tôi: công cụ nhắc bạn khi thấy commit của người khác, không tự đổi chế độ.
- Rủi ro: nếu bạn quên ghi, việc của hai người vẫn qua Gate theo quy tắc một người.
- Nếu muốn đổi: Công cụ tự kết thúc chế độ cho Gate có commit của người khác. Lợi: máy giữ. Hại: Gate đó phải dừng vì thiếu người review.
- Nên xem lại: không

### DEC-767 - Không cần người thứ hai đọc trước Gate, cả khi có khách
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 58 hỏi khi CyberSkill đã có khách, có cần một người thứ hai đọc trước mỗi Gate không.
- Đã quyết: Ngày 30/12 lúc 22:39, bạn chọn 1 (phương án được đề xuất): review độc lập của AI có bài lưu thành tệp (DEC-765) là bước kiểm; mỗi tháng bạn đọc lại các dòng AI ghi thay bạn (DEC-653). Mục "tìm người review mới" đóng. Tới khi bạn nhận bản sửa hiến chương, các ngoại lệ của chế độ một người (DEC-283) che các quy tắc đòi người thứ hai (cách hiểu của chúng tôi).
- Rủi ro: mọi lớp kiểm đều là AI và có thể sai cùng một kiểu; khách hỏi người thứ hai thì không có.
- Nếu muốn đổi: Một người thứ hai đọc trước mỗi bản phát hành tới khách. Lợi: có người thấy đúng thứ khách nhận. Hại: phải tìm người, mỗi bản chờ họ.
- Nên xem lại: không

### DEC-768 - Công cụ lập báo cáo quy trình đầu tháng; bạn đọc và ghi "đã đọc"
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 62 hỏi buổi rà soát quy trình hằng tháng là buổi bạn tự làm hay báo cáo do công cụ lập.
- Đã quyết: Ngày 30/12 lúc 22:40, bạn chọn 1 (phương án được đề xuất): ngày làm việc đầu tháng, công cụ lập báo cáo (số liệu, bài học quá hạn, biện pháp AI đề xuất, các dòng AI ghi thay bạn); bạn đọc và ghi một dòng "đã đọc"; trễ thì mỗi phiên agent nhắc. Chưa có hiệu lực tới khi có công cụ và bản sửa hiến chương; tới khi đó quy tắc hiện nay vẫn áp dụng (cách hiểu của chúng tôi).
- Rủi ro: phải xây và sửa hiến chương; lời nhắc không buộc được bạn đọc.
- Nếu muốn đổi: Giữ là buổi của bạn. Lợi: không đổi gì. Hại: không có gì báo khi trễ.
- Nên xem lại: không

### DEC-769 - Lời từ chối ở Gate được lưu như một phán quyết (sau bản đầu)
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 63 hỏi khi người duyệt nói "không" ở một Gate trong CyberOS, ứng dụng có lưu lời từ chối như một phán quyết không.
- Đã quyết: Ngày 30/12 lúc 22:41, bạn chọn 1 (phương án được đề xuất): lưu lời từ chối kèm lý do, người từ chối và thời điểm; xây sau bản đầu qua một bản sửa đổi văn bản đã duyệt. Điều này áp cả cho AI ra phán quyết thay chủ (cách hiểu của chúng tôi). Ở bản đầu chỉ sửa câu trỏ khách tới sổ quyết định của kho mã, nếu một bản sửa đổi trước bản đầu mang được (cách hiểu của chúng tôi).
- Rủi ro: phải sửa văn bản đã duyệt, xây và thử thêm một trạng thái.
- Nếu muốn đổi: Vẫn ghi thành lỗi. Lợi: không phải xây. Hại: không có bản ghi "đã từ chối".
- Nên xem lại: không

### DEC-770 - Đề xuất: một dòng nêu tên những người có quyền ghi và xác nhận người duyệt .github
- Loại: Ghi nhận
- Trạng thái: Đề xuất, chờ bạn xác nhận
- Chuyện gì: DEC-668 đòi nêu tên từng người có quyền ghi trong một dòng quyết định; người duyệt .github đã có ở DEC-362 và DEC-554.
- Đã quyết: Chưa quyết. Đề xuất của chúng tôi: bạn ghi một dòng liệt kê những người có quyền ghi vào cyberos và xác nhận người duyệt .github. Bạn xác nhận hoặc đổi.
- Rủi ro: không có.
- Nếu muốn đổi: Không ghi. Hại: khác DEC-668.
- Nên xem lại: không

### DEC-771 - Một agent độc lập kiểm sự kiện của mọi câu hỏi trước khi tới bạn
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 65 hỏi câu hỏi quan trọng có cần một agent độc lập kiểm lại các sự kiện trước khi tới bạn không.
- Đã quyết: Ngày 30/12 lúc 22:47, bạn chọn 2 (không phải phương án được đề xuất): kiểm mọi câu hỏi. Một lời duyệt thường của một PR hay một Gate không phải câu hỏi loại này, vì nó đã có review độc lập riêng (cách hiểu của chúng tôi). Người điều phối áp dụng ngay từ câu trả lời, như đã báo bạn; AGENTS.md ghi quy tắc này ở lần sửa kế tiếp; chưa có công cụ kiểm (cách hiểu của chúng tôi).
- Rủi ro: câu nhỏ cũng chậm và tốn phí; bạn chờ lâu hơn cả với việc vặt.
- Nếu muốn đổi: Chỉ kiểm câu hỏi quan trọng. Lợi: nhanh hơn với câu nhỏ. Hại: phải xét câu nào là quan trọng.
- Nên xem lại: có

### DEC-772 - Bản nền đã nhận được giữ bằng mã băm; bỏ yêu cầu nhãn
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 65b hỏi bản nền bạn đã chấp nhận được giữ nguyên bằng cách nào.
- Đã quyết: Ngày 30/12 lúc 22:49, bạn chọn 1 (phương án được đề xuất): giữ bằng mã băm trong bản ghi chấp nhận và trong sdd/sdd.toml, công cụ kiểm ở mỗi lần chạy; bỏ yêu cầu bạn tạo nhãn. Các nhãn đã có vẫn giữ (đã báo bạn sau câu trả lời); không ai xóa (cách hiểu của chúng tôi). Các mục mở về nhãn còn thiếu đóng lại. Quy tắc và dòng công cụ báo thiếu nhãn được sửa theo đường riêng (cách hiểu của chúng tôi).
- Rủi ro: mã băm nằm cùng kho mã; ai sửa được cả tệp lẫn tệp cấu hình thì qua được; thay đổi tệp cấu hình vẫn chờ bạn.
- Nếu muốn đổi: Bạn tạo các nhãn còn thiếu. Lợi: thêm một lớp ngoài tệp. Hại: tám việc tay, thêm một việc mỗi bản.
- Nên xem lại: không

### DEC-773 - Sửa chữ không đổi nghĩa được gom lại, bạn duyệt theo đợt
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Câu 55 hỏi sửa chữ không đổi nghĩa trong một văn bản đã duyệt thì ai duyệt.
- Đã quyết: Ngày 30/12 lúc 22:50, bạn chọn 1 (phương án được đề xuất): các lần sửa chữ vào bản sửa đổi kế tiếp, hoặc một đợt mỗi tháng; bạn duyệt đợt một lần, kèm bản so sánh. Một thay đổi còn nghi đổi nghĩa thì không phải sửa chữ (cách hiểu của chúng tôi).
- Rủi ro: bản so sánh dài, dễ duyệt theo quán tính; sửa chữ phải chờ tới đợt kế.
- Nếu muốn đổi: Giữ như hiện nay, bạn duyệt từng bản. Lợi: không đổi gì. Hại: rất nhiều câu hỏi nhỏ.
- Nên xem lại: không

### DEC-774 - Bản sửa đổi v0.52 đầu tiên được gửi lại
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần); DEC-819 sửa phần chuyển lời giao đăng nhập
- Chuyện gì: Bản v0.52 đầu tiên được gửi lại ở Gate 1; không phần nào của nó được duyệt.
- Đã quyết: Ngày 30/12 lúc 23:14, bạn chọn gửi lại. Một bản thứ hai đến Gate 1 mới (DEC-775).
- Rủi ro: không có rủi ro mới.
- Nếu muốn đổi: Không áp dụng; bản thứ hai đã được duyệt (DEC-775).
- Nên xem lại: không

### DEC-775 - Gate 1 duyệt bản sửa đổi v0.52, bản thứ hai
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Không việc GOD nào đổi người mà một lần đăng nhập đang mở trỏ tới, kể cả việc của chủ; GOD không sửa danh sách module ghi được gì; và (đề xuất của chúng tôi, bạn đã duyệt) chỉ việc GOD của một người mới đổi một tài khoản giữa người và AI, đăng ký, sửa, gỡ một tài khoản AI, hay cấp, đổi, gia hạn hoặc mở lại khóa của một AI; việc GOD của một AI chỉ rút ngắn hạn, chấm dứt hay xóa được chúng; không việc GOD nào, kể cả của chủ, ghép nối cho tài khoản khác hay chuyển một ghép nối; AI chỉ ghép nối được máy của chính nó, và với mã ghép nối, lời cho phép ghép nối hay thiết bị của bất kỳ tài khoản nào chỉ rút ngắn hạn, chấm dứt hay xóa; khóa của một AI mà tài khoản là người thì đã hết và không đổi được nữa; một AI có trình chạy việc không tự gỡ trình đó; không việc GOD nào đổi mã định danh của một tài khoản, kể cả việc của chủ. Lúc nâng cấp, mọi lần đăng nhập, mã và lời cho phép ghép nối đang mở hết hạn; ngay sau đó, nếu hồ sơ GOD có một việc GOD đụng tới đăng nhập, ghép nối, khóa hay mã định danh của tài khoản, mọi phiên, thiết bị và khóa đều chấm dứt, mọi người đăng nhập và ghép nối lại một lần, và mỗi AI chờ chủ cấp khóa mới.
- Đã quyết: Ngày 31/12 lúc 12:16, bạn chọn 1 (phương án được đề xuất): duyệt bản thứ hai, kèm hiến chương v0.23 và văn bản nền v0.16, cho gói tại commit 859037ad9.
- Rủi ro: một việc cần làm gấp với một lần đăng nhập hay một tài khoản AI phải chờ một người hoặc một bản phát hành.
- Nếu muốn đổi: Bỏ giới hạn cho AI. Lợi: AI giữ GOD tự lo tài khoản AI, khóa và ghép nối cho người khác khi bạn vắng. Hại: việc của AI được kiểm tra ít hơn.
- Nên xem lại: không

### DEC-776 - Xác nhận SHA-256 của bản nền v0.16
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Câu hỏi duyệt v0.52 chỉ nêu mã của bản sửa đổi, không nêu mã (SHA-256) của bản nền v0.16 hoàn chỉnh mà chính văn bản đòi.
- Đã quyết: Ngày 31/12 lúc 14:56, bạn trả lời "v0.16 xác nhận" (phương án được đề xuất) cho phần được chấp nhận có SHA-256 c18f6f32... (488.115 byte). Điều kiện còn mở của DEC-775 đã xong.
- Rủi ro: không có rủi ro mới.
- Nếu muốn đổi: Chưa xác nhận. Lợi: bạn đọc lại văn bản trước. Hại: PR của bản sửa đổi v0.52 không ghép được.
- Nên xem lại: không

### DEC-777 - Mã đăng nhập, mã canh giới hạn và mã kiểm chữ ký chờ bạn duyệt
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Ở kho cyberos, thay đổi của agent ở mã đăng nhập và phiên, mã canh giới hạn của GOD và của AI, mã kiểm chữ ký và phép thử của các mã này có chờ bạn duyệt không. Các mã này canh mọi quy tắc khác.
- Đã quyết: Ngày 1/1 lúc 03:29, bạn chọn 1 (phương án được đề xuất): các tệp này chờ bạn; làn nhanh chỉ nhận thay đổi ở đó khi bạn đã duyệt. Đây là quy tắc của kho mã, không thêm giới hạn nào cho GOD trong sản phẩm. Hai phần là cách đọc của người điều phối, không phải lời bạn: các tệp của trình cài mà bản nâng cấp chạy cũng chờ bạn; các hàm trong cơ sở dữ liệu về giới hạn của GOD, của AI và về giấy phép module cũng chờ bạn, như quy tắc đọc (DEC-762).
- Rủi ro: thêm khoảng 6 tới 8 trong 120 lần gộp của tháng 12 chờ bạn; bản sửa gấp cũng phải chờ.
- Nếu muốn đổi: Chỉ làn nhanh từ chối các tệp này. Lợi: không thêm gì chờ bạn hằng ngày. Hại: thay đổi đó vào bản phát hành thường kế tiếp, tới CyberSkill và khách, mà chưa người nào đọc.
- Nên xem lại: không

### DEC-778 - Bản đầu có ứng dụng cho macOS, iOS và Android
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực
- Chuyện gì: Ứng dụng cho Android, Windows và Linux có từ khi nào. Trước đó bản đầu chỉ có ứng dụng cho Mac và iPhone.
- Đã quyết: Ngày 1/1 lúc 02:59, bạn viết "bản đầu làm macos, ios và android", không theo đúng lựa chọn nào trong bốn lựa chọn. Windows và Linux có sau bản cho khách đầu tiên, tới lúc đó dùng trình duyệt: đó là cách đọc của chúng tôi, lần duyệt Gate 1 (DEC-780) xác nhận nó; đó không phải lời bạn.
- Rủi ro: bản đầu muộn hơn, vì Android chưa có văn bản và mã; bạn phải tạo tài khoản và khóa ở Google.
- Nếu muốn đổi: Android sau bản đầu, trước khách đầu tiên (lựa chọn được đề xuất lúc đó). Lợi: bản đầu không muộn thêm. Hại: người dùng Android ở CyberSkill chờ lâu hơn.
- Nên xem lại: không

### DEC-779 - Ứng dụng Android có thông báo đẩy ở bản đầu, chỉ trong hệ thống của CyberSkill
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực; văn bản được duyệt ở DEC-783
- Chuyện gì: Thông báo đẩy tới Android phải đi qua dịch vụ của Google, trong khi quy tắc hiện nay chỉ cho ứng dụng nối tới hệ thống và nơi đăng nhập.
- Đã quyết: Ngày 1/1 lúc 03:25, bạn chọn 1 (phương án được đề xuất): có thông báo đẩy, chỉ trong hệ thống của CyberSkill, cùng câu cố định như iPhone, không có nội dung tin. Văn bản của phần này dựa trên quy tắc thông báo đẩy của một bản sửa đổi chưa duyệt, nên nó đi cùng bản đó và quay lại bạn. Tới lúc đó phần này không được xây.
- Rủi ro: mã của Google nằm trong ứng dụng của mọi khách, dù ở khách nó tắt; khi bật, Google biết mã nhận dạng của bản cài, loại máy và giờ có thông báo; máy không có dịch vụ Google không nhận được; CyberSkill giữ thêm một khóa Google.
- Nếu muốn đổi: Chưa có thông báo đẩy, thêm ở bản sau. Lợi: ứng dụng nhỏ hơn, không sửa quy tắc kết nối. Hại: khi ứng dụng đóng, người dùng Android không thấy gì.
- Nên xem lại: có

### DEC-780 - Gate 1 duyệt bản sửa đổi v0.53: ứng dụng Android
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép); DEC-864 (Android bằng tệp apk, chưa dùng Google Play); đổi bởi DEC-871 (Google ký tệp apk)
- Chuyện gì: Đưa ứng dụng Android vào văn bản của sản phẩm: văn bản nền (dòng D-084), đặc tả phần 20, ADR-011, kế hoạch phần 18 và nhóm việc mới SDD-ANDR-01.
- Đã quyết: Ngày 1/1 lúc 14:46, bạn gõ "android chọn 1" (phương án được đề xuất): duyệt gói có SHA-256 fcc3601a..., cùng danh sách A và B, không loại điểm nào. Các cách đọc của hai danh sách là cách đọc được lần duyệt này xác nhận, không phải lời bạn. Phần thông báo đẩy chưa đưa vào (DEC-779). Phí 25 USD của Google Play chưa được duyệt; bạn quyết riêng. Bạn xác nhận mã SHA-256 của văn bản nền v0.17 đã ghép sau đó (DEC-781).
- Rủi ro: chưa có bản dựng Android nào và chưa thử gì trên máy thật, nên việc đầu tiên (T-ANDR-01) có thể dừng và quay lại bạn; các việc chỉ bạn làm được (điện thoại, tài khoản Google Play, tên gói, khóa tải lên, người thử) vẫn chờ bạn.
- Nếu muốn đổi: Gửi lại kèm điều cần đổi. Lợi: sửa được một điểm trước khi xây. Hại: ứng dụng Android chờ thêm một vòng.
- Nên xem lại: không

### DEC-781 - Xác nhận SHA-256 của văn bản nền v0.17
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Lần duyệt Gate 1 của ứng dụng Android nêu mã của gói, không nêu mã (SHA-256) của văn bản nền v0.17 đã ghép.
- Đã quyết: Ngày 1/1 lúc 17:30, bạn trả lời "v0.17 xác nhận" (phương án được đề xuất) cho văn bản có SHA-256 045898ab... (489.722 byte): v0.16 giữ nguyên chữ, thêm một dòng mới và ba câu nối thêm. Điều kiện còn mở của DEC-780 đã xong.
- Rủi ro: không có rủi ro mới.
- Nếu muốn đổi: Chưa xác nhận. Lợi: bạn đọc lại văn bản trước. Hại: PR của bản sửa đổi v0.53 không ghép được.
- Nên xem lại: không

### DEC-782 - Gate 1 duyệt bản sửa đổi v0.54: GOD
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Đưa các câu trả lời của bạn về GOD vào văn bản của sản phẩm: hiến chương v0.24, văn bản nền v0.18, đặc tả v0.61, kế hoạch v0.63, danh sách việc v0.67 và nhóm việc SDD-GOD-04.
- Đã quyết: Ngày 1/1 lúc 23:19, bạn gõ "thang GOD chọn 1" (phương án được đề xuất): duyệt gói đã khóa cùng danh sách A và B, không loại điểm nào. Các cách đọc của hai danh sách là cách đọc được lần duyệt này xác nhận, không phải lời bạn. Các câu trả lời mà văn bản dựa vào là DEC-784 đến DEC-858.
- Rủi ro: mã SHA-256 của văn bản nền v0.18 còn chờ bạn xác nhận; phần lớn mã của GOD chưa xây.
- Nếu muốn đổi: Gửi lại kèm điều cần đổi. Lợi: sửa được một điểm trước khi xây. Hại: phần GOD chờ thêm một vòng.
- Nên xem lại: không

### DEC-783 - Gate 1 duyệt bản sửa đổi v0.55: quyền truy cập, CHAT đơn giản và bản tin
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Đưa quyền truy cập theo vai trò, CHAT đơn giản và bản tin vào văn bản của sản phẩm: hiến chương v0.25, văn bản nền v0.19, đặc tả v0.62, kế hoạch v0.64, danh sách việc v0.68, nhóm việc SDD-ACCESS-01 và SDD-CHAT-01.
- Đã quyết: Ngày 2/1 lúc 00:52, bạn gõ "quyền truy cập chọn 1" (phương án được đề xuất): duyệt gói đã khóa cùng danh sách A và B, không loại điểm nào. Các cách đọc của hai danh sách là cách đọc được lần duyệt này xác nhận, không phải lời bạn.
- Rủi ro: mã SHA-256 của văn bản nền v0.19 còn chờ bạn xác nhận; phần mã của quyền truy cập và CHAT chưa xây.
- Nếu muốn đổi: Gửi lại kèm điều cần đổi. Lợi: sửa được một điểm trước khi xây. Hại: quyền truy cập và CHAT chờ thêm một vòng.
- Nên xem lại: không

### DEC-784 - Chỉ AI giữ GOD bị cấm đưa giá trị bí mật vào việc GOD
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Khi một việc GOD có giá trị bí mật trong một ô nhập đã khai báo, giá trị đó chỉ bị từ chối với AI giữ GOD. Việc của chủ sở hữu hay của người được trao GOD có giá trị như vậy vẫn chạy, và giá trị đó nằm lại trong dòng của việc.
- Đã quyết: Ngày 30/12 lúc 15:44, bạn chọn 2 (không phải phương án được đề xuất), lựa chọn 2 trong 2.
- Rủi ro: các điểm hại nằm ở trang Gate 1.
- Nếu muốn đổi: Cấm mọi người giữ GOD đưa giá trị bí mật vào việc GOD. Lợi: xem trang Gate 1. Hại: xem trang Gate 1.
- Nên xem lại: có

### DEC-785 - Tài khoản có máy chạy việc, hay đã làm một phần việc, không duyệt, không nhận, không cấp
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Một tài khoản gắn với máy chạy việc không đưa ra phán quyết, không nhận kết quả và không cấp yêu cầu nào, kể cả yêu cầu của chính nó, dù nó giữ GOD. Một tài khoản đã làm một phần của việc thì không làm các điều này cho việc đó.
- Đã quyết: Ngày 29/12 lúc 00:54, bạn chọn "Giữ: hai tài khoản" (phương án được đề xuất).
- Rủi ro: phải giữ hai tài khoản riêng, nên việc quản lý tài khoản nhiều hơn.
- Nếu muốn đổi: Cho tài khoản có máy chạy việc được duyệt khi nó giữ GOD. Lợi: ít tài khoản hơn. Hại: một tài khoản vừa làm vừa tự duyệt việc của mình.
- Nên xem lại: không

### DEC-786 - AI giữ GOD đổi trạng thái duyệt chỉ qua thao tác duyệt
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: AI giữ GOD chỉ đổi trạng thái của một lần duyệt, một lần nhận hay một yêu cầu qua thao tác duyệt, không đổi thẳng dữ liệu.
- Đã quyết: Ngày 29/12 lúc 01:24, bạn viết "tôi muốn đổi lựa chọn câu [n] thành lựa chọn đầu" (phương án 1, được đề xuất), thay cho câu trả lời đầu của bạn.
- Rủi ro: một số việc sửa nhanh của AI phải đi đường dài hơn.
- Nếu muốn đổi: Cho AI giữ GOD đổi thẳng trạng thái. Lợi: sửa nhanh hơn. Hại: hồ sơ duyệt có thể thay đổi mà không có lần duyệt thật.
- Nên xem lại: không

### DEC-787 - AI giữ GOD sửa nội dung đã duyệt bằng chuỗi việc nối nhau
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: AI giữ GOD chỉ sửa nội dung đã duyệt bằng các bước nối nhau: rút lần duyệt, sửa, duyệt lại. Mỗi bước nêu quy tắc mà nó gác sang một bên.
- Đã quyết: Ngày 27/12 lúc 15:08, bạn chọn "Nhiều việc nối nhau" (phương án được đề xuất).
- Rủi ro: mỗi lần sửa của AI tốn nhiều bước và nhiều dòng trong sổ hơn.
- Nếu muốn đổi: Cho AI giữ GOD sửa thẳng nội dung đã duyệt trong một bước. Lợi: nhanh hơn. Hại: khó thấy lần duyệt nào còn đúng với nội dung.
- Nên xem lại: không

### DEC-788 - Làn nhanh: mỗi lần nâng cấp ở bản cài của CyberSkill là một việc GOD của AI được trao GOD
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Ở bản cài của chính CyberSkill, mỗi lần nâng cấp lên bản phát hành làn nhanh, ký bằng khóa làn mà chỉ bản cài đó tin, là một việc GOD của tài khoản AI được trao GOD ở đó, và đi vào danh sách của chủ sở hữu. Một thay đổi thư viện nằm ngoài làn này.
- Đã quyết: Ngày 31/12 lúc 01:39, bạn chọn 1 trong 3 (phương án được đề xuất), ở dòng cuối của một tin nhắn gõ tay.
- Rủi ro: nếu khóa làn bị lộ, bản cài của CyberSkill có thể nhận một bản không đúng.
- Nếu muốn đổi: Để người làm mỗi lần nâng cấp làn nhanh. Lợi: có người kiểm từng lần. Hại: nâng cấp chậm hơn và phụ thuộc người rảnh.
- Nên xem lại: không

### DEC-789 - Bản làn nhanh không đổi cơ sở dữ liệu và đi đường ngắn
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Bản phát hành làn nhanh không có thay đổi cơ sở dữ liệu. Công cụ kiểm chữ ký, danh sách thay đổi và một bản sao lưu cũ nhất một ngày, đặt bản vào chỗ, kiểm là nó chạy, nếu không thì quay về bản cũ. Một thay đổi cơ sở dữ liệu đi đủ các bước.
- Đã quyết: Ngày 31/12 lúc 01:42, bạn gõ "[n] chọn 1" (phương án 1 trong 3, được đề xuất).
- Rủi ro: lỗi mà bước kiểm chạy không bắt được có thể tới người dùng nhanh hơn.
- Nếu muốn đổi: Cho mọi bản làn nhanh đi đủ các bước. Lợi: kiểm kỹ hơn. Hại: mỗi bản chậm hơn.
- Nên xem lại: không

### DEC-790 - Chủ sở hữu đọc chỉ dẫn cho AI của dự án theo vai trò
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Chủ sở hữu đọc chỉ dẫn cho AI trong một dự án chỉ khi là thành viên hay có vai trò cấp trên. Chỉ với vị trí chủ, họ thấy dự án, tài khoản AI, trạng thái và chi phí.
- Đã quyết: Ngày 29/12 lúc 01:26, bạn chọn "Theo vai trò, như cấp trên" (phương án được đề xuất).
- Rủi ro: chủ muốn đọc chỉ dẫn phải tự thêm mình vào dự án hay dùng vai trò cấp trên.
- Nếu muốn đổi: Cho chủ đọc mọi chỉ dẫn chỉ với vị trí chủ. Lợi: chủ thấy ngay. Hại: nội dung của dự án mở rộng hơn mức cần.
- Nên xem lại: không

### DEC-791 - Người giữ GOD không là thành viên đọc bản sửa và bàn giao
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Người giữ GOD không là thành viên đọc được các bản sửa và các lần bàn giao của một dự án thường mà người duyệt là chủ sở hữu, kể cả cái cũ, không cần việc GOD và không ghi lại.
- Đã quyết: Ngày 29/12 lúc 01:27, bạn chọn phương án thứ hai (không phải phương án được đề xuất).
- Rủi ro: các điểm hại nằm ở trang Gate 1.
- Nếu muốn đổi: Bắt mỗi lần đọc như vậy đi qua một việc GOD. Lợi: xem trang Gate 1. Hại: xem trang Gate 1.
- Nên xem lại: không

### DEC-792 - Người đã quyết một yêu cầu đọc lại khi còn là thành viên
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Người đã quyết một yêu cầu đọc lại được yêu cầu đó khi còn là thành viên của dự án, kể cả sau khi một người khác thành người duyệt. Khi họ rời dự án hay rời tổ chức thì không.
- Đã quyết: Ngày 29/12 lúc 01:29, bạn chọn "Đọc khi còn là thành viên" (phương án được đề xuất).
- Rủi ro: người đã rời không xem lại được quyết định cũ của mình khi có tranh chấp.
- Nếu muốn đổi: Cho người đã quyết đọc lại mãi. Lợi: họ luôn kiểm được việc mình đã làm. Hại: người đã rời vẫn thấy dữ liệu của công ty.
- Nên xem lại: không

### DEC-793 - AI giữ GOD xóa thật chỉ vì ba lý do
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Từ bản phát hành sau, AI giữ GOD xóa thật một hồ sơ chỉ vì ba lý do: luật hay lệnh yêu cầu, luật cấm giữ, hoặc một bí mật bị gửi nhầm.
- Đã quyết: Ngày 28/12 lúc 20:06, bạn chọn "Luật, hoặc bí mật gửi nhầm" (phương án được đề xuất).
- Rủi ro: dữ liệu rác hay trùng không xóa được bằng AI, nên sổ lớn dần.
- Nếu muốn đổi: Cho AI xóa thật vì lý do khác. Lợi: dọn dữ liệu dễ hơn. Hại: dễ mất hồ sơ cần giữ.
- Nên xem lại: không

### DEC-794 - Chủ hay người được trao GOD mở đọc rồi mới gỡ khi AI xóa thật
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Từ bản phát hành sau, lần xóa thật của AI giữ GOD vì một trong ba lý do chỉ đi một đường: chủ sở hữu, hay người được trao GOD, mở hồ sơ, đọc rồi gỡ.
- Đã quyết: Ngày 28/12 lúc 20:08, bạn chọn "Chủ mở đọc rồi mới gỡ" (phương án được đề xuất).
- Rủi ro: việc xóa theo lệnh của luật chờ tới khi chủ hay người được trao GOD rảnh.
- Nếu muốn đổi: Cho AI xóa ngay rồi báo chủ sau. Lợi: nhanh hơn. Hại: một lần xóa sai không lấy lại được.
- Nên xem lại: không

### DEC-795 - Xóa bằng GOD có hai cách: ẩn và gỡ
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Từ bản phát hành sau, xóa một hồ sơ công việc bằng GOD là một trong hai việc với mọi người giữ: ẩn, có thể hiện lại, và gỡ.
- Đã quyết: Ngày 28/12 lúc 21:02, bạn chọn "Ẩn; xóa thật chỉ theo câu [n]" (không phải phương án được đề xuất).
- Rủi ro: hồ sơ ẩn vẫn nằm trong hệ thống và vẫn chiếm chỗ.
- Nếu muốn đổi: Chỉ giữ một cách xóa. Lợi: đơn giản hơn. Hại: không còn đường hiện lại hồ sơ bị xóa nhầm.
- Nên xem lại: không

### DEC-796 - Bản đầu: AI giữ GOD không xóa gì
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Trong bản phát hành đầu, AI giữ GOD không xóa gì; chủ sở hữu và người được trao GOD xóa thật, không cần lý do; ẩn và gỡ có ở bản phát hành sau.
- Đã quyết: Ngày 30/12 lúc 15:46, bạn chọn 1 (phương án được đề xuất), lựa chọn 1 trong 2.
- Rủi ro: ở bản đầu, một lần xóa nhầm của người giữ GOD không lấy lại được.
- Nếu muốn đổi: Đưa ẩn và gỡ vào bản đầu. Lợi: có đường lấy lại từ đầu. Hại: bản đầu muộn hơn.
- Nên xem lại: không

### DEC-797 - AI giữ GOD ghi đè hồ sơ bằng việc GOD, sổ GOD giữ giá trị cũ
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: AI giữ GOD được ghi đè một hồ sơ bằng một lần đổi GOD. Dòng trong sổ GOD giữ mỗi giá trị cũ, chỉ mở được qua các bước kiểm của nơi chứa nó, cho tới khi chủ sở hữu sửa hay xóa dòng đó.
- Đã quyết: Ngày 30/12 lúc 16:19, bạn chọn 1 (phương án được đề xuất), lựa chọn 1 trong 3.
- Rủi ro: các điểm hại nằm ở trang Gate 1.
- Nếu muốn đổi: Không cho AI ghi đè, chỉ thêm chữ mới. Lợi: xem trang Gate 1. Hại: xem trang Gate 1.
- Nên xem lại: không

### DEC-798 - Hồ sơ duyệt luôn nói thật
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: AI giữ GOD đổi một lần duyệt đã ghi chỉ bằng một phán quyết mới ở giờ thật. Khi làm thay chủ sở hữu, phán quyết đó ghi tên chủ và tên chính nó. Nó không sửa, không ẩn và không xóa dòng phán quyết nào.
- Đã quyết: Ngày 29/12 lúc 01:23, bạn chọn "Hồ sơ luôn nói thật" (phương án được đề xuất).
- Rủi ro: mỗi lần đổi thêm một phán quyết mới, nên hồ sơ duyệt dài hơn.
- Nếu muốn đổi: Cho AI sửa thẳng dòng duyệt cũ. Lợi: hồ sơ gọn hơn. Hại: hồ sơ không còn cho thấy việc đã xảy ra lúc nào.
- Nên xem lại: có

### DEC-799 - Chủ và người giữ GOD mở không gian hạn chế bằng việc GOD
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Chủ sở hữu và mỗi người giữ GOD, kể cả AI giữ GOD, mở một không gian hạn chế bằng một việc GOD, có dòng trong sổ GOD, không có thông báo. AI giữ GOD không đọc lời trao đổi ở đó cho tới khi AI được phép đọc các cuộc trò chuyện.
- Đã quyết: Ngày 28/12 lúc 20:58, bạn chọn "Chủ và người giữ GOD" (phương án được đề xuất).
- Rủi ro: các điểm hại nằm ở trang Gate 1.
- Nếu muốn đổi: Chỉ chủ mở không gian hạn chế. Lợi: xem trang Gate 1. Hại: xem trang Gate 1.
- Nên xem lại: không

### DEC-800 - Không danh sách nào nêu người giữ GOD, không dòng cảnh báo về GOD trừ câu của DEC-826
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Không danh sách người đọc nào nêu tên người giữ GOD, và không dòng nào cảnh báo về GOD, trừ câu của DEC-826.
- Đã quyết: Ngày 30/12 lúc 16:06, bạn viết "1, và không cần có dòng cảnh báo về GOD tại bất cứ nơi đâu trong hệ thống" (phương án 1 trong 2, được đề xuất, có thêm lời).
- Rủi ro: các điểm hại nằm ở trang Gate 1.
- Nếu muốn đổi: Thêm một dòng nói rằng người giữ GOD đọc được mọi thứ. Lợi: xem trang Gate 1. Hại: xem trang Gate 1.
- Nên xem lại: không

### DEC-801 - Mã trên điện thoại của chủ giữ ba việc
- Loại: Bảo mật
- Trạng thái: Đã sửa bởi DEC-802 và DEC-858
- Chuyện gì: Mã trên điện thoại của chủ sở hữu giữ ba việc: tự nhận lại quyền, trao vị trí chủ, trao GOD. Ngoài DEC-802, chỉ khóa thiết bị đầu tiên và khóa khi mất hết khóa cần mã này (DEC-858).
- Đã quyết: Ngày 30/12 lúc 16:49, bạn viết "ok hiểu rồi, vậy [n] chọn 1" (phương án 1 trong 3, được đề xuất).
- Rủi ro: các điểm hại nằm ở trang Gate 1.
- Nếu muốn đổi: Bắt thêm việc khác cũng cần mã trên điện thoại. Lợi: xem trang Gate 1. Hại: xem trang Gate 1.
- Nên xem lại: có

### DEC-802 - Đặt, đổi hay bỏ người kế nhiệm cần mã trên điện thoại
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Đặt tên, đổi hay bỏ người kế nhiệm là việc thứ tư cần mã trên điện thoại của chủ sở hữu. Khi chủ chấm dứt việc nhận người kế nhiệm vào, người kế nhiệm bị bỏ, nên việc đó cũng cần mã.
- Đã quyết: Ngày 30/12 lúc 17:15, bạn chọn 1 (phương án được đề xuất), lựa chọn 1 trong 2.
- Rủi ro: mất điện thoại thì chủ không đổi được người kế nhiệm tới khi lấy lại mã.
- Nếu muốn đổi: Cho đổi người kế nhiệm chỉ với đăng nhập. Lợi: đổi nhanh hơn. Hại: ai chiếm được phiên đăng nhập của chủ có thể đặt mình làm người kế nhiệm.
- Nên xem lại: có

### DEC-803 - Khóa của AI hay tài khoản dịch vụ giữ GOD chỉ chủ đặt, khi trao GOD
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Chỉ chủ sở hữu đặt khóa của một AI giữ GOD hay một tài khoản dịch vụ giữ GOD, chỉ trong lần trao GOD, có mã trên điện thoại. Đổi khóa là một lần trao mới. Thiết bị riêng và khóa công cụ của một người thì không cần điều này.
- Đã quyết: Ngày 30/12 lúc 22:30, bạn gõ "[n] chọn 1" (phương án được đề xuất).
- Rủi ro: mỗi lần đổi khóa cần chủ và điện thoại của chủ.
- Nếu muốn đổi: Cho người giữ GOD tự đổi khóa. Lợi: đổi nhanh khi khóa bị lộ. Hại: ai chiếm được tài khoản có thể thay khóa mà chủ không biết.
- Nên xem lại: không

### DEC-804 - Đặt lại chủ: máy chủ chỉ chuẩn bị, chủ xác nhận
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Một lệnh trên máy chủ chỉ chuẩn bị việc đặt lại chủ sở hữu, có tên người vận hành, lý do và tài khoản. Nó có hiệu lực khi chủ đăng nhập và xác nhận, và hết hạn sau bảy ngày.
- Đã quyết: Ngày 31/12 lúc 02:19, bạn gõ "[n] chọn 1" (phương án 1 trong 4, được đề xuất).
- Rủi ro: nếu chủ không đăng nhập được thì việc đặt lại không xong.
- Nếu muốn đổi: Cho lệnh trên máy chủ có hiệu lực ngay. Lợi: cứu được khi chủ không vào được. Hại: người vận hành máy chủ đổi được chủ mà chủ không biết.
- Nên xem lại: có

### DEC-805 - Chỉ chủ và người giữ GOD đọc sổ GOD
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Chỉ chủ sở hữu và người giữ GOD đọc sổ GOD. Thành viên không đọc các dòng về dự án của mình.
- Đã quyết: Ngày 28/12 lúc 19:42, bạn chọn "Chỉ chủ và bên giữ GOD" (không phải phương án được đề xuất).
- Rủi ro: các điểm hại nằm ở trang Gate 1.
- Nếu muốn đổi: Cho thành viên đọc các dòng về dự án của mình. Lợi: xem trang Gate 1. Hại: xem trang Gate 1.
- Nên xem lại: không

### DEC-806 - Thành viên không có cách nào biết việc GOD gác quy tắc
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Thành viên không có cách nào biết một việc GOD đã gác một quy tắc sang bên: không trang, không lần đọc bằng công cụ, không bản xuất và không dòng hồ sơ nào mà thành viên đọc.
- Đã quyết: Ngày 28/12 lúc 21:06, bạn chọn "Không dấu nào" (không phải phương án được đề xuất).
- Rủi ro: các điểm hại nằm ở trang Gate 1.
- Nếu muốn đổi: Để lại một dấu nhỏ nơi quy tắc bị gác. Lợi: xem trang Gate 1. Hại: xem trang Gate 1.
- Nên xem lại: không

### DEC-807 - Đọc việc GOD hằng tháng, việc của AI báo ngay
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Mỗi tháng chủ sở hữu, hay người được trao GOD mà chủ chỉ định, đọc các việc GOD trong tháng và ghi lại lần đọc. Mỗi việc của AI giữ GOD chạy không người trông đi ngay vào danh sách của chủ.
- Đã quyết: Ngày 28/12 lúc 21:09, bạn chọn "Hằng tháng; AI thì ngay" (phương án được đề xuất).
- Rủi ro: việc GOD của người chỉ được xem mỗi tháng một lần, nên việc sai có thể nằm đó lâu.
- Nếu muốn đổi: Đọc hằng tuần. Lợi: bắt việc sai sớm hơn. Hại: tốn thời gian của chủ hơn.
- Nên xem lại: không

### DEC-808 - AI giữ GOD chạy không người trông ẩn hồ sơ ngay
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Từ bản phát hành sau, việc chạy không người trông của AI giữ GOD ẩn một hồ sơ ngay, không chờ người. Việc đó đi ngay vào danh sách của chủ sở hữu.
- Đã quyết: Ngày 29/12 lúc 00:42, bạn chọn "Không chờ; chủ thấy sau" (phương án được đề xuất).
- Rủi ro: một hồ sơ cần dùng có thể bị ẩn tới khi chủ xem và hiện lại.
- Nếu muốn đổi: Bắt AI chờ người đồng ý trước khi ẩn. Lợi: không ẩn nhầm. Hại: việc dọn chậm và cần người trông.
- Nên xem lại: không

### DEC-809 - Người giữ GOD là con người làm việc không cần duyệt, trong giới hạn của DEC-810
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Người giữ GOD là con người làm việc không cần lời nêu rủi ro và không cần bước duyệt, trong giới hạn của DEC-810; mỗi việc tự ghi dòng của nó. AI giữ GOD vẫn giữ hai bước đó và các giới hạn của nó.
- Đã quyết: Ngày 29/12 lúc 01:42, bạn chọn 1 trong 3 (phương án được đề xuất), kèm lời rằng GOD làm mọi việc không cần duyệt hay cảnh báo.
- Rủi ro: các điểm hại nằm ở trang Gate 1.
- Nếu muốn đổi: Bắt người giữ GOD nêu rủi ro trước các việc lớn. Lợi: xem trang Gate 1. Hại: xem trang Gate 1.
- Nên xem lại: không

### DEC-810 - Chủ làm mọi việc trừ phần đọc mà công tắc dữ liệu nhân viên đóng; người được trao GOD không sửa sổ GOD
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Chủ sở hữu làm mọi việc, trừ những lần đọc mà một công tắc dữ liệu nhân viên đóng lại. Với mọi người giữ GOD, một phân hệ chưa có giấy phép vẫn đóng, chỉ trừ việc xuất dữ liệu của nó, và không việc nào chặn được việc khôi phục quyền chủ. Người được trao GOD không bao giờ sửa sổ GOD.
- Đã quyết: Ngày 29/12 lúc 02:04, bạn chọn 1 trong 3 (phương án được đề xuất), chỉ cho người được trao GOD.
- Rủi ro: mọi việc sửa sổ GOD đều phải chờ chủ.
- Nếu muốn đổi: Cho chủ cũng không sửa sổ GOD. Lợi: không ai sửa được sổ GOD. Hại: chủ mất quyền sửa khi cần.
- Nên xem lại: không

### DEC-811 - Chủ là một người, luôn giữ GOD, chỉ chủ trao GOD
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Chủ sở hữu là một người và luôn giữ GOD. Chỉ chủ trao GOD. Ngoài chủ, không người giữ nào đổi trạng thái được bảo vệ của một người khác đang giữ GOD. Quyết định này đổi DEC-647 với người.
- Đã quyết: Ngày 29/12 lúc 01:50, bạn chọn 1 (phương án được đề xuất), lựa chọn 1 trong 3.
- Rủi ro: khi chủ vắng, không ai trao thêm GOD được.
- Nếu muốn đổi: Cho người được trao GOD cũng trao GOD. Lợi: công ty không phụ thuộc một người. Hại: quyền cao nhất lan ra mà chủ không kiểm.
- Nên xem lại: có

### DEC-812 - Ba loại người giữ GOD và giới hạn của AI giữ GOD có trong bản đầu
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Ba loại người giữ GOD và các giới hạn của AI giữ GOD có trong bản phát hành đầu. Quyết định này đổi DEC-677 với GOD.
- Đã quyết: Ngày 29/12 lúc 02:18, bạn chọn 3 (không phải phương án được đề xuất), lựa chọn 3 trong 3.
- Rủi ro: bản đầu có nhiều việc hơn, nên có thể muộn hơn.
- Nếu muốn đổi: Đưa một phần của GOD sang bản sau. Lợi: bản đầu sớm hơn. Hại: một số việc GOD chưa dùng được lúc đầu.
- Nên xem lại: không

### DEC-813 - AI giữ GOD tự bỏ GOD được
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: AI giữ GOD được tự bỏ GOD của mình, như người được trao GOD.
- Đã quyết: Ngày 29/12 lúc 02:21, bạn chọn 1 (phương án được đề xuất), lựa chọn 1 trong 2.
- Rủi ro: một AI có thể tự bỏ GOD giữa chừng và để việc dở dang.
- Nếu muốn đổi: Chỉ người mới bỏ GOD của AI. Lợi: việc của AI không dừng bất ngờ. Hại: AI không tự rút được khi nó thấy mình không nên giữ.
- Nên xem lại: không

### DEC-814 - Chỉ chủ sửa hay xóa dòng của sổ GOD
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Chỉ chủ sở hữu sửa hay xóa một dòng của sổ GOD, trong một phiên đã đăng nhập và không bằng việc GOD. Không người giữ nào khác và không việc nào làm được điều đó.
- Đã quyết: Ngày 29/12 lúc 02:11, bạn chọn 2 (không phải phương án được đề xuất), lựa chọn 2 trong 2.
- Rủi ro: các điểm hại nằm ở trang Gate 1.
- Nếu muốn đổi: Không ai sửa hay xóa dòng của sổ GOD. Lợi: xem trang Gate 1. Hại: xem trang Gate 1.
- Nên xem lại: không

### DEC-815 - Người được trao GOD chỉ bỏ GOD của AI
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Người được trao GOD bỏ được GOD của một AI giữ GOD, và không bỏ được GOD của người nào khác.
- Đã quyết: Ngày 29/12 lúc 02:17, bạn chọn 1 (phương án được đề xuất), lựa chọn 1 trong 2.
- Rủi ro: người được trao GOD làm sai thì chỉ chủ rút được GOD của họ.
- Nếu muốn đổi: Chỉ chủ bỏ GOD của AI. Lợi: ít người có quyền này hơn. Hại: AI làm sai phải chờ chủ mới dừng được.
- Nên xem lại: không

### DEC-816 - Chủ đặt người kế nhiệm trước; chỉ việc khôi phục trên máy chủ đưa người mới lên làm chủ
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Chủ sở hữu đặt tên người kế nhiệm trước khi cần, và đổi hay bỏ tên đó bất kỳ lúc nào. Chỉ việc khôi phục quyền chủ trên máy chủ mới đưa người kế nhiệm, hay một người khác do người vận hành chỉ định, lên làm chủ.
- Đã quyết: Ngày 29/12 lúc 02:21, bạn chọn 1 (phương án được đề xuất), lựa chọn 1 trong 3.
- Rủi ro: người vận hành máy chủ giữ bước cuối của việc chuyển chủ.
- Nếu muốn đổi: Cho việc chuyển chạy trong ứng dụng sau một thời gian chờ. Lợi: không cần người vận hành máy chủ. Hại: dễ bị lợi dụng hơn khi không có người kiểm.
- Nên xem lại: có

### DEC-817 - Chủ sửa hay xóa dòng sổ GOD thì không ghi gì về việc đó
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Khi chủ sở hữu sửa hay xóa một dòng của sổ GOD, việc đó không ghi gì về chính nó: không dòng, không biên nhận và không sự kiện.
- Đã quyết: Ngày 30/12 lúc 15:41, bạn trả lời cùng lúc duyệt một PR, và chọn 2 (không phải phương án được đề xuất), lựa chọn 2 trong 2.
- Rủi ro: các điểm hại nằm ở trang Gate 1.
- Nếu muốn đổi: Ghi một dòng cho mỗi lần chủ sửa hay xóa. Lợi: xem trang Gate 1. Hại: xem trang Gate 1.
- Nên xem lại: không

### DEC-818 - Không dòng nào hiện trên màn hình sau việc GOD của người
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Sau một việc GOD của chủ sở hữu hay của người được trao GOD, không dòng nào hiện trên màn hình; chỉ sổ GOD giữ việc đó.
- Đã quyết: Ngày 30/12 lúc 15:43, bạn chọn 2 (không phải phương án được đề xuất), lựa chọn 2 trong 2.
- Rủi ro: các điểm hại nằm ở trang Gate 1.
- Nếu muốn đổi: Hiện một dòng nhỏ sau mỗi việc GOD. Lợi: xem trang Gate 1. Hại: xem trang Gate 1.
- Nên xem lại: không

### DEC-819 - Chủ và người được trao GOD vào thay nhân viên thường
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Chủ sở hữu và người được trao GOD được dùng GOD để vào dưới tên một nhân viên thường; AI giữ GOD thì không. Không ai vào dưới tên chủ; ngoài chủ, không ai vào dưới tên người khác đang giữ GOD.
- Đã quyết: Ngày 30/12 lúc 15:47, bạn chọn 3 (không phải phương án được đề xuất), lựa chọn 3 trong 3.
- Rủi ro: việc làm dưới tên nhân viên có thể bị hiểu là việc của chính nhân viên đó.
- Nếu muốn đổi: Không cho ai vào dưới tên người khác. Lợi: mỗi việc luôn do đúng người làm. Hại: khó kiểm hay sửa lỗi theo đúng góc nhìn của nhân viên.
- Nên xem lại: có

### DEC-820 - Vào thay nhân viên thường không chờ phần còn lại
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Việc chủ sở hữu hay người được trao GOD vào dưới tên nhân viên thường không bị giữ lại chờ phần còn lại của GOD được xây xong. Theo phán quyết Gate 1 về bản sửa đổi v0.52, phần đăng nhập của việc này có sau, ở bước 2.
- Đã quyết: Ngày 30/12 lúc 15:54, bạn chọn 2 (không phải phương án được đề xuất), lựa chọn 2 trong 2.
- Rủi ro: việc này có thể chạy trước khi các phần kiểm đi kèm của GOD đã xong.
- Nếu muốn đổi: Giữ việc này lại tới khi mọi phần của GOD xong. Lợi: mọi phần kiểm có cùng lúc. Hại: phải chờ lâu hơn mới dùng được.
- Nên xem lại: không

### DEC-821 - Việc dưới tên nhân viên chỉ hiện tên đó, sổ GOD ghi người làm
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Việc làm dưới tên một nhân viên chỉ hiện tên nhân viên đó. Sổ GOD ghi một dòng cho mỗi việc như vậy, có tên người giữ GOD đã làm.
- Đã quyết: Ngày 30/12 lúc 16:17, bạn chọn 1 (phương án được đề xuất), lựa chọn 1 trong 3.
- Rủi ro: chỉ người đọc được sổ GOD mới biết ai thật sự làm việc đó.
- Nếu muốn đổi: Hiện cả hai tên ở mỗi việc. Lợi: ai cũng thấy việc do ai làm. Hại: người giữ GOD bị lộ khi làm thay.
- Nên xem lại: không

### DEC-822 - Chủ sửa sổ GOD thì mọi bản sao đổi theo
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Khi chủ sở hữu sửa hay xóa một dòng của sổ GOD, mỗi bản sao khác trong ứng dụng đổi hay mất theo. Các bản sao ngoài ứng dụng vẫn giữ nguyên, và khôi phục từ một bản sao lưu cũ hơn mang dòng đó trở lại.
- Đã quyết: Ngày 30/12 lúc 16:18, bạn chọn 1 (phương án được đề xuất), lựa chọn 1 trong 2.
- Rủi ro: một lần xóa nhầm mất ở mọi chỗ trong ứng dụng cùng lúc, và một lần khôi phục từ bản sao lưu cũ có thể mang lại dòng đã xóa.
- Nếu muốn đổi: Để các bản sao giữ nguyên. Lợi: còn đường tìm lại. Hại: sổ GOD và các bản sao nói khác nhau.
- Nên xem lại: không

### DEC-823 - Chỉ chủ vào dưới tên người kế nhiệm
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Chỉ chủ sở hữu được vào dưới tên người kế nhiệm đã đặt. Việc đặt người kế nhiệm kết thúc mỗi phiên đăng nhập đã chuyển, mỗi mã ghép đôi và mỗi thiết bị dưới tên đó. Bức tường của trạng thái được bảo vệ cũng che việc nhận người kế nhiệm vào và quyền vào của người đó.
- Đã quyết: Ngày 30/12 lúc 16:27, bạn chọn 1 (phương án được đề xuất), lựa chọn 1 trong 2.
- Rủi ro: người kế nhiệm mất các phiên đang dùng mỗi khi được đặt tên.
- Nếu muốn đổi: Giữ các phiên cũ của người kế nhiệm. Lợi: họ không phải đăng nhập lại. Hại: thiết bị cũ có thể vẫn dùng được tên có quyền kế nhiệm.
- Nên xem lại: có

### DEC-824 - Chủ sửa sổ GOD không cần mã trên điện thoại
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Khi chủ sở hữu sửa hay xóa một dòng của sổ GOD, không cần mã trên điện thoại.
- Đã quyết: Ngày 30/12 lúc 16:39, bạn chọn 1 (phương án được đề xuất), trong một tin nhắn gõ tay.
- Rủi ro: các điểm hại nằm ở trang Gate 1.
- Nếu muốn đổi: Bắt mã trên điện thoại cho mỗi lần sửa sổ GOD. Lợi: xem trang Gate 1. Hại: xem trang Gate 1.
- Nên xem lại: không

### DEC-825 - Sổ GOD giữ giá trị bí mật, AI đọc thấy bị che
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Sổ GOD giữ giá trị bí mật của một việc GOD cho người đọc. Mỗi lần AI giữ GOD đọc thì giá trị đó bị che.
- Đã quyết: Ngày 30/12 lúc 17:23, bạn chọn 1 (phương án được đề xuất), lựa chọn 1 trong 3.
- Rủi ro: các điểm hại nằm ở trang Gate 1.
- Nếu muốn đổi: Không giữ giá trị bí mật trong sổ GOD. Lợi: xem trang Gate 1. Hại: xem trang Gate 1.
- Nên xem lại: có

### DEC-826 - Màn hình duyệt việc GOD của AI có một câu nói rõ hậu quả
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Màn hình duyệt một việc GOD của AI giữ GOD giữ một câu nói điều gì đổi hay kết thúc, và với ai. Chỉ người duyệt thấy câu đó.
- Đã quyết: Ngày 30/12 lúc 22:32, bạn gõ "[n] chọn 1" (phương án được đề xuất).
- Rủi ro: nếu câu đó viết sai, người duyệt có thể duyệt điều họ không hiểu đúng.
- Nếu muốn đổi: Bỏ câu đó, chỉ hiện chi tiết. Lợi: màn hình gọn hơn. Hại: người duyệt phải tự đoán hậu quả.
- Nên xem lại: không

### DEC-827 - Lệnh trên máy chủ đóng băng người giữ GOD chờ chủ
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Một lệnh trên máy chủ, do người vận hành chạy, đóng băng một người được trao GOD hay một AI giữ GOD tới khi chủ sở hữu quyết. Có trong bản phát hành đầu.
- Đã quyết: Ngày 30/12 lúc 17:12, bạn chọn 1 (phương án được đề xuất), lựa chọn 1 trong 3.
- Rủi ro: người vận hành máy chủ có thể đóng băng một người giữ GOD khi không cần.
- Nếu muốn đổi: Chỉ chủ đóng băng trong ứng dụng. Lợi: ít người có quyền này hơn. Hại: khi chủ vắng thì không ai dừng được.
- Nên xem lại: không

### DEC-828 - Việc làm dưới tên nhân viên tính vào số của nhân viên đó
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Việc người giữ GOD làm dưới tên một nhân viên được tính vào các con số về nhân viên đó như việc của chính họ: không loại ra, không đánh dấu, không thông báo.
- Đã quyết: Ngày 30/12 lúc 17:40, bạn gõ "[n] chọn 2" (phương án 2 trong 3, không phải phương án được đề xuất).
- Rủi ro: con số của một nhân viên có thể cao hay thấp hơn phần việc thật của họ.
- Nếu muốn đổi: Loại các việc này khỏi con số của nhân viên. Lợi: số phản ánh đúng việc của họ. Hại: cần thêm dấu và thêm phần tính.
- Nên xem lại: không

### DEC-829 - AI giữ GOD nhận bàn giao của AI khác cùng một người
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: AI giữ GOD được nhận, bằng một việc GOD, một lần bàn giao do một tài khoản AI khác của cùng người làm, nếu nó không có máy chạy việc và không làm phần nào của việc đó. Sổ GOD có dòng đó, thành viên không thấy dấu nào.
- Đã quyết: Ngày 30/12 lúc 17:51, bạn chọn 2 (không phải phương án được đề xuất).
- Rủi ro: các điểm hại nằm ở trang Gate 1.
- Nếu muốn đổi: Bắt một người khác nhận các bàn giao này. Lợi: xem trang Gate 1. Hại: xem trang Gate 1.
- Nên xem lại: không

### DEC-830 - Người đọc thêm bằng GOD hiện như mọi người đọc
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Người đọc được thêm bằng một việc GOD có cùng dòng trong hồ sơ của nơi đó và trong danh sách người đọc như mọi người đọc khác, không có chữ nào về GOD.
- Đã quyết: Ngày 30/12 lúc 18:06, bạn gõ "[n] chọn 1", được hiểu là phương án 1 (được đề xuất) của câu hỏi đang mở, như đã báo bạn.
- Rủi ro: các điểm hại nằm ở trang Gate 1.
- Nếu muốn đổi: Ghi rõ người đọc nào được thêm bằng GOD. Lợi: xem trang Gate 1. Hại: xem trang Gate 1.
- Nên xem lại: không

### DEC-831 - Việc GOD của người đọc hằng tháng vào danh sách của chủ; chủ luôn đọc mọi việc GOD
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Các việc GOD của người đọc hằng tháng đã được chỉ định, kể cả việc làm dưới tên người khác, đi vào danh sách riêng của chủ sở hữu. Chủ đọc mọi việc GOD bất kỳ lúc nào.
- Đã quyết: Ngày 30/12 lúc 22:22, câu trả lời của bạn được hiểu là phương án 1 (được đề xuất) của câu hỏi đang mở, như đã báo bạn, kèm lời rằng chủ vẫn đọc mọi thứ.
- Rủi ro: không có rủi ro mới.
- Nếu muốn đổi: Chỉ người đọc hằng tháng đọc sổ. Lợi: ít người thấy sổ hơn. Hại: chủ mất quyền kiểm trực tiếp.
- Nên xem lại: không

### DEC-832 - Người đánh giá bằng chứng không tự nhận kết quả
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Trong dự án có từ hai người được tính trở lên, lần nhận kết quả thường từ chối người có đánh giá bằng chứng đang được tính.
- Đã quyết: Ngày 27/12 lúc 15:04, bạn chọn "Không, hai người khác nhau" (phương án được đề xuất).
- Rủi ro: dự án nhỏ có thể phải chờ người thứ hai mới nhận được kết quả.
- Nếu muốn đổi: Cho một người vừa đánh giá vừa nhận. Lợi: nhanh hơn. Hại: không còn mắt thứ hai.
- Nên xem lại: không

### DEC-833 - Chủ hết quyền chỉ còn đường quay lại
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Chủ sở hữu đã hết quyền vào chỉ giữ đường quay lại: tự nhận lại quyền và trao vị trí chủ, mỗi việc cần mã trên điện thoại. Mọi việc khác phải chờ, và chủ vẫn đọc được.
- Đã quyết: Ngày 27/12 lúc 15:06, bạn chọn "Chỉ lối quay lại" (phương án được đề xuất).
- Rủi ro: chủ hết quyền không làm được việc gì khác ngoài đọc, tới khi tự nhận lại quyền.
- Nếu muốn đổi: Cho chủ hết quyền vẫn giữ mọi quyền. Lợi: không phải làm bước nhận lại. Hại: việc hết quyền không còn ý nghĩa.
- Nên xem lại: có

### DEC-834 - Ở Gate 2, chỉ cho C-11, việc của tài khoản AI làm thay tính cho người chịu trách nhiệm
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Ở Gate 2, và chỉ cho C-11, việc của một tài khoản AI làm thay người được tính là đóng góp của người chịu trách nhiệm cho nó lúc làm việc. Gate 1 không đổi.
- Đã quyết: Ngày 28/12 lúc 20:51, bạn chọn "Có, tính cho người đó" (phương án được đề xuất).
- Rủi ro: người chịu trách nhiệm có thể bị tính cả việc sai của AI.
- Nếu muốn đổi: Tính việc của AI riêng. Lợi: số của người chỉ là việc của họ. Hại: việc của AI không gắn với ai.
- Nên xem lại: không

### DEC-835 - Chủ nhập thêm mã từ ứng dụng xác thực trên điện thoại
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Trước các việc do mã trên điện thoại giữ, chủ sở hữu nhập thêm một mã từ ứng dụng xác thực trên điện thoại, ngoài đăng nhập. Việc khôi phục quyền chủ chỉ dừng được trên máy chủ.
- Đã quyết: Ngày 28/12 lúc 20:54, bạn chọn "Xác minh lần hai" (phương án được đề xuất).
- Rủi ro: các điểm hại nằm ở trang Gate 1.
- Nếu muốn đổi: Chỉ cần đăng nhập. Lợi: xem trang Gate 1. Hại: xem trang Gate 1.
- Nên xem lại: không

### DEC-836 - Người được trao GOD không cần mã trên điện thoại
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Người được trao GOD không nhập mã trên điện thoại cho một việc GOD.
- Đã quyết: Ngày 29/12 lúc 02:19, bạn chọn 3 (không phải phương án được đề xuất), lựa chọn 3 trong 3.
- Rủi ro: các điểm hại nằm ở trang Gate 1.
- Nếu muốn đổi: Bắt người được trao GOD nhập mã trên điện thoại. Lợi: xem trang Gate 1. Hại: xem trang Gate 1.
- Nên xem lại: không

### DEC-837 - Không giới hạn số việc của AI giữ GOD chạy không người trông
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Không gì làm chậm hay dừng AI giữ GOD chạy không người trông theo số việc của nó. Trong bản phát hành đầu, danh sách riêng của chủ sở hữu và lần đọc hằng tháng xem lại các việc của nó.
- Đã quyết: Ngày 1/1 lúc 17:30, bạn gõ "[n] chọn 3" (phương án 3 trong 3, không phải phương án được đề xuất), kèm việc xem lại định kỳ mà bạn yêu cầu.
- Rủi ro: các điểm hại nằm ở trang Gate 1.
- Nếu muốn đổi: Đặt một mức số việc mà quá thì AI dừng. Lợi: xem trang Gate 1. Hại: xem trang Gate 1.
- Nên xem lại: không

### DEC-838 - Chủ vắng lâu không tự dừng AI giữ GOD; hướng dẫn bảo chủ đóng băng hay bỏ GOD trước
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Khi chủ sở hữu vắng lâu, không gì tự dừng AI giữ GOD chạy không người trông. Tài liệu hướng dẫn bảo chủ, trước khi vắng lâu, cho đóng băng AI đó hay bỏ GOD của nó.
- Đã quyết: Ngày 1/1 lúc 18:11, bạn gõ "[n] chọn 1" (phương án 1 trong 3, được đề xuất).
- Rủi ro: các điểm hại nằm ở trang Gate 1.
- Nếu muốn đổi: Dừng AI sau một thời gian chủ vắng. Lợi: xem trang Gate 1. Hại: xem trang Gate 1.
- Nên xem lại: không

### DEC-839 - Sau bản đầu, AI xem lại có thể tạm dừng một AI giữ GOD
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Sau bản phát hành đầu, qua một bản sửa đổi riêng, một AI xem lại tạm dừng việc chạy không người trông của một AI giữ GOD tới khi chủ sở hữu hay người được trao GOD cho chạy lại.
- Đã quyết: Ngày 1/1 lúc 18:06, bạn gõ "[n] chọn 2" (phương án 2 trong 3, không phải phương án được đề xuất).
- Rủi ro: các điểm hại nằm ở trang Gate 1.
- Nếu muốn đổi: AI xem lại chỉ báo, không dừng. Lợi: xem trang Gate 1. Hại: xem trang Gate 1.
- Nên xem lại: không

### DEC-840 - AI xem lại không giữ GOD, chỉ đọc việc không người điều khiển
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: AI xem lại không giữ GOD và chỉ đọc các dòng về việc mà một AI giữ GOD làm khi không có người điều khiển phiên.
- Đã quyết: Ngày 1/1 lúc 18:08, bạn gõ "[n] chọn 1" (phương án 1 trong 2, được đề xuất).
- Rủi ro: AI xem lại không thấy các việc làm trong phiên có người điều khiển.
- Nếu muốn đổi: Cho AI xem lại đọc mọi việc GOD. Lợi: thấy nhiều hơn. Hại: thêm một AI đọc được toàn bộ sổ GOD.
- Nên xem lại: không

### DEC-841 - Mỗi dự án nêu ai nhận khiếu nại; người nhận là một thiết lập đóng
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Trong bản phát hành đầu, chủ sở hữu mở một vụ việc về một người (người được trao GOD mở bằng một việc GOD). Mỗi dự án hiện một dòng nêu ai nhận khiếu nại, với một cách liên hệ ngoài CyberOS do chủ sở hữu điền. Ai nhận khiếu nại là một thiết lập đóng.
- Đã quyết: Ngày 30/12 lúc 15:55, bạn chọn 1 trong 2 (phương án được đề xuất); lời của bạn không được công bố.
- Rủi ro: nếu người nhận là chủ, khiếu nại về chính chủ không có nơi nhận khác.
- Nếu muốn đổi: Thêm một người nhận thứ hai. Lợi: người khiếu nại có lựa chọn. Hại: thêm người thấy nội dung khiếu nại.
- Nên xem lại: không

### DEC-842 - Chủ có công tắc cho đường dòng lệnh ghép đôi của AI riêng
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Chủ sở hữu có một công tắc cho đường dòng lệnh ghép đôi với AI riêng của một người. Lúc đầu tắt, bật cho một người hay một không gian.
- Đã quyết: Ngày 30/12 lúc 17:42, bạn chọn 1 (phương án được đề xuất), lựa chọn 1 trong 3.
- Rủi ro: khi bật, AI riêng của một người đọc được dữ liệu mà người đó đọc được.
- Nếu muốn đổi: Bật sẵn cho mọi người. Lợi: mọi người dùng ngay. Hại: dữ liệu ra ngoài qua AI mà chủ không chọn.
- Nên xem lại: không

### DEC-843 - Đưa một người ra khỏi phần so sánh tới một ngày kết thúc
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Người giữ một không gian hạn chế (cho các thành viên của nó), hay chủ sở hữu, đưa một người ra khỏi phần so sánh giữa các người tới một ngày kết thúc.
- Đã quyết: Ngày 30/12 lúc 22:24, bạn gõ "[n] chọn 1" (phương án được đề xuất).
- Rủi ro: dùng sai thì phần so sánh thiếu người và lệch.
- Nếu muốn đổi: Không cho đưa ai ra. Lợi: phần so sánh luôn đủ. Hại: người có lý do riêng vẫn bị so sánh.
- Nên xem lại: không

### DEC-844 - Trang riêng của người ngoài so sánh hiện cùng một câu với ngày kết thúc
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Trang riêng của một người đang ngoài phần so sánh không nêu trường hợp nào và luôn hiện cùng một câu với ngày kết thúc, không nêu lý do và không nêu ai làm.
- Đã quyết: Ngày 30/12 lúc 23:21, bạn gõ "[n] chọn 1" (phương án 1 trong 3, được đề xuất).
- Rủi ro: người xem không biết vì sao một người ngoài so sánh.
- Nếu muốn đổi: Hiện lý do. Lợi: rõ hơn. Hại: lộ chuyện riêng của người đó.
- Nên xem lại: không

### DEC-845 - Hai người cùng xem số không thấy số của nhau
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Hai người cùng xem được con số về các người trong một không gian không thấy số của nhau; chỉ vai trò cấp trên của không gian đó thấy. Các việc đang mở vẫn thấy được.
- Đã quyết: Ngày 30/12 lúc 22:26, bạn gõ "[n] chọn 1" (phương án được đề xuất).
- Rủi ro: cần thêm quy tắc về ai thấy gì, nên dễ đặt nhầm.
- Nếu muốn đổi: Cho hai người đó thấy số của nhau. Lợi: đơn giản hơn. Hại: người ngang cấp so với nhau.
- Nên xem lại: không

### DEC-846 - Chỉ vai trò cấp trên, quản lý dự án và trưởng nhóm thấy số của người khác
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Chỉ vai trò cấp trên, quản lý dự án và trưởng nhóm thấy con số của người khác. Trang vai trò không bao giờ trao quyền đó cho một vai trò thành viên khác hay một bản sao của vai trò đó; một việc GOD vẫn trao được.
- Đã quyết: Ngày 31/12 lúc 01:31, bạn gõ "[n] chọn 2" (phương án 2 trong 2, không phải phương án được đề xuất).
- Rủi ro: nhóm muốn tự so sánh công khai không làm được.
- Nếu muốn đổi: Cho trang vai trò trao quyền này cho vai trò khác. Lợi: nhóm nào muốn thì trao. Hại: dễ bị trao rộng và gây so đo.
- Nên xem lại: không

### DEC-847 - Người vắng từ nửa số ngày làm việc của tháng trở lên ra khỏi phần so sánh
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Một người ra khỏi phần so sánh của một tháng chỉ khi số ngày làm việc vắng đã báo bằng nửa số ngày làm việc của tháng đó trở lên. Mỗi vai trò thấy được con số của người đó thấy mỗi lần báo và giờ báo.
- Đã quyết: Ngày 31/12 lúc 01:34, bạn chọn 1 trong 3 (phương án được đề xuất), kèm một câu hỏi về các con số.
- Rủi ro: người vắng ít hơn nửa tháng vẫn bị so sánh với số thấp hơn.
- Nếu muốn đổi: Tính số theo tỷ lệ ngày có mặt. Lợi: công bằng hơn với người vắng ngắn. Hại: cách tính phức tạp hơn.
- Nên xem lại: không

### DEC-848 - So sánh năm con số theo từng cột, không xếp hạng chung
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Phần so sánh hiện năm con số, mỗi số một cột, trong cùng một độ sâu của công việc, không có hạng chung. Bên cạnh là các đóng góp ngoài việc chính của người đó, do trưởng nhóm đánh giá.
- Đã quyết: Ngày 31/12 lúc 02:53, bạn chọn 1 trong 3 (phương án được đề xuất), kèm lời rằng trọng số có sau bản phát hành.
- Rủi ro: người xem phải tự cân các cột, nên mỗi người đọc một kiểu.
- Nếu muốn đổi: Thêm một hạng chung. Lợi: dễ đọc nhanh. Hại: một con số che mất các mặt khác.
- Nên xem lại: không

### DEC-849 - Đóng góp ngoài việc chính là một dòng do vai trò thấy số của người đó xác nhận
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Một đóng góp ngoài việc chính là một dòng do chính người đó hay một đồng nghiệp viết, có lý do và đường dẫn nếu có. Một vai trò thấy được con số của người đó xác nhận dòng này; người viết, người được giúp và chính người đó thì không.
- Đã quyết: Ngày 31/12 lúc 02:54, bạn gõ "[n] chọn 1" (phương án 1 trong 3, được đề xuất).
- Rủi ro: dòng đóng góp phụ thuộc người viết và người xác nhận, nên có thể thiếu.
- Nếu muốn đổi: Để hệ thống tự ghi đóng góp. Lợi: không sót. Hại: chỉ thấy những gì hệ thống đo được.
- Nên xem lại: không

### DEC-850 - Vai trò điều phối luôn có quyền xem công việc, bản nháp, trao đổi và tình trạng
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Một vai trò có quyền điều phối luôn giữ các quyền xem các công việc, các bản nháp, lời trao đổi và tình trạng của công việc. Trang vai trò hiện mỗi quyền là luôn bật kèm lý do, và chủ sở hữu không tắt được.
- Đã quyết: Ngày 31/12 lúc 13:33, bạn gõ "[n] chọn 1" (phương án 1 trong 3, được đề xuất).
- Rủi ro: chủ không thu hẹp được các quyền xem này mà không bỏ cả quyền điều phối.
- Nếu muốn đổi: Cho chủ tắt các quyền xem đó. Lợi: chủ toàn quyền đặt. Hại: vai trò điều phối mà không thấy việc mình điều phối.
- Nên xem lại: không

### DEC-851 - AI giữ GOD xuất dự án hạn chế như dự án thường
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Khi phân hệ còn quyền dùng theo giấy phép, AI giữ GOD được xuất một dự án hạn chế bằng một việc GOD như một dự án thường. Việc này bị từ chối tới khi cách xuất đó được xây xong, và sau khi giấy phép hết hạn.
- Đã quyết: Ngày 1/1 lúc 22:29, bạn gõ "[n] chọn 1" (phương án 1 trong 3, được đề xuất).
- Rủi ro: các điểm hại nằm ở trang Gate 1.
- Nếu muốn đổi: Không cho AI xuất dự án hạn chế. Lợi: xem trang Gate 1. Hại: xem trang Gate 1.
- Nên xem lại: không

### DEC-852 - Chủ và người giữ GOD là con người đăng nhập bằng đường dẫn trong thư
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Chủ sở hữu và mỗi người giữ GOD là con người được đăng nhập bằng đường dẫn trong thư như mọi thành viên, ở nơi cách đó đang bật. Chỉ chủ đổi thiết lập đóng này; lúc cài nó tắt, trừ khi lệnh cài bật nó.
- Đã quyết: Ngày 1/1 lúc 03:07, bạn gõ "[n] chọn 1" (phương án 1 trong 3, được đề xuất).
- Rủi ro: các điểm hại nằm ở trang Gate 1.
- Nếu muốn đổi: Không cho người giữ GOD dùng cách đăng nhập này. Lợi: xem trang Gate 1. Hại: xem trang Gate 1.
- Nên xem lại: không

### DEC-853 - Câu trả lời về GOD của người CyberSkill ở bản cài của khách đi vào bản sửa đổi sau
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Câu trả lời của bạn đi vào bản sửa đổi về chủ gốc của CyberSkill, trước bản dựng đầu tiên cho khách. Tới lúc đó, văn bản đã duyệt giữ câu hiện nay (theo phán quyết của điều phối).
- Đã quyết: Ngày 1/1 lúc 20:48, bạn gõ "[n] chọn 3" (phương án 3 trong 3, không phải phương án được đề xuất).
- Rủi ro: các điểm hại nằm ở trang Gate 1.
- Nếu muốn đổi: Chọn lại một trong hai phương án còn lại. Lợi: xem trang Gate 1. Hại: xem trang Gate 1.
- Nên xem lại: có

### DEC-854 - Cài hay đổi điện thoại của chủ cần đăng nhập và mã in sẵn
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Mỗi lần cài hay đổi điện thoại của chủ sở hữu cần đăng nhập và một mã in sẵn. Khi trao vị trí chủ, chủ cũ nhận một mã in sẵn mới cho chủ mới.
- Đã quyết: Ngày 1/1 lúc 03:17, bạn gõ "[n] chọn 1" (phương án 1 trong 2, được đề xuất).
- Rủi ro: mất cả điện thoại lẫn mã in sẵn thì chủ khó lấy lại quyền.
- Nếu muốn đổi: Chỉ cần đăng nhập để đổi điện thoại. Lợi: dễ hơn khi mất mã in. Hại: ai chiếm được phiên đăng nhập có thể gắn điện thoại của mình.
- Nên xem lại: có

### DEC-855 - AI giữ GOD không sửa, ẩn hay xóa trắng lời của người
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: AI giữ GOD không bao giờ sửa, ẩn hay xóa trắng lời của một người, kể cả khi được duyệt; nó thêm lời của nó bên cạnh. Việc gỡ một lệnh dừng do người đặt phải chờ một người.
- Đã quyết: Ngày 1/1 lúc 03:33, bạn gõ "[n] chọn 2" (phương án 2 trong 3, không phải phương án được đề xuất).
- Rủi ro: lời sai của người vẫn nằm đó tới khi người sửa, và việc bị dừng chờ người.
- Nếu muốn đổi: Cho AI sửa lời của người, có ghi lại. Lợi: sửa lỗi nhanh hơn. Hại: người mất quyền với lời của mình.
- Nên xem lại: không

### DEC-856 - AI giữ GOD không cấp yêu cầu của mình hay có dính tới mình
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: AI giữ GOD không bao giờ cấp, kể cả bằng một việc GOD, một yêu cầu do nó nêu hay có nêu tài khoản của nó, máy chạy việc của nó, hay việc mà nó đã làm một phần. Một người giữ GOD khác, là người hay một tài khoản AI khác, cấp yêu cầu đó.
- Đã quyết: Ngày 1/1 lúc 03:35, bạn gõ "[n] chọn 1" (phương án 1 trong 3, được đề xuất).
- Rủi ro: yêu cầu của AI chờ tới khi có người giữ GOD khác rảnh.
- Nếu muốn đổi: Cho AI tự cấp, có ghi lại. Lợi: nhanh hơn. Hại: AI tự mở rộng quyền của mình.
- Nên xem lại: không

### DEC-857 - Người giữ GOD không dùng AI trong trình duyệt đã đăng nhập CyberOS
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Người giữ GOD không dùng công cụ AI nào trong trình duyệt đang đăng nhập CyberOS (một quy tắc của tài liệu hướng dẫn). Mỗi lần duyệt một việc của AI giữ GOD và mỗi mã điều khiển phiên mới cần bằng chứng của thiết bị: vân tay hay mã số cá nhân.
- Đã quyết: Ngày 1/1 lúc 03:41, bạn gõ "[n] chọn 2" (phương án 2 trong 3, không phải phương án được đề xuất).
- Rủi ro: người giữ GOD phải tách trình duyệt, và việc duyệt chậm hơn một bước.
- Nếu muốn đổi: Chỉ cần đăng nhập để duyệt. Lợi: duyệt nhanh hơn. Hại: một công cụ AI trong trình duyệt có thể duyệt thay người.
- Nên xem lại: không

### DEC-858 - Khóa thiết bị đầu tiên cần mã trên điện thoại của chủ
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Khóa thiết bị đầu tiên của một người, và khóa sau khi mất hết khóa, cần mã trên điện thoại của chủ sở hữu. Mỗi khóa sau đó cần một khóa đang có hiệu lực của chính người đó.
- Đã quyết: Ngày 1/1 lúc 20:52, bạn gõ "[n] chọn 1" (phương án 1 trong 3, được đề xuất).
- Rủi ro: mỗi người mới và mỗi người mất hết khóa phải chờ chủ.
- Nếu muốn đổi: Cho người đó tự thêm khóa đầu tiên qua đăng nhập. Lợi: không phải chờ chủ. Hại: ai chiếm được phiên đăng nhập có thể gắn thiết bị của mình.
- Nên xem lại: không

### DEC-859 - Xác nhận SHA-256 của văn bản nền v0.18 và v0.19
- Loại: Ghi nhận
- Trạng thái: Đã xong (việc một lần)
- Chuyện gì: Hai lần duyệt Gate 1 (DEC-782, DEC-783) nêu mã của gói, còn chờ bạn xác nhận mã (SHA-256) của văn bản nền v0.18 và v0.19 đã ghép.
- Đã quyết: Ngày 2/1 lúc 19:19, bạn trả lời "v0.18 và v0.19 xác nhận" cho hai văn bản có SHA-256 e37797f9... (512.412 byte) và 721e602c... (548.497 byte), là nội dung mà hai trang Gate 1 đã duyệt. Điều kiện còn mở của DEC-782 và DEC-783 đã xong.
- Rủi ro: không có rủi ro mới.
- Nếu muốn đổi: Chưa xác nhận. Lợi: bạn đọc lại văn bản trước. Hại: PR của hai bản sửa đổi v0.54 và v0.55 không ghép được.
- Nên xem lại: không

### DEC-860 - Duyệt Gate 1 bản sửa đổi v0.57: đội dùng CHAT sớm, có chữ định dạng, ảnh và video
- Loại: Ghi nhận
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Bản sửa đổi v0.57 sửa văn bản đã duyệt cho khớp lời bạn ngày 2/1: chữ định dạng, ảnh và video trong cuộc trò chuyện, đội dùng sớm trước Gate 2, cách phát ứng dụng Mac và Android, tên 2027.1.1 và giao diện "Nhịp ngày".
- Đã quyết: Ngày 2/1 lúc 19:21, bạn trả lời "v0.57 chọn 1" (phương án được đề xuất), không từ chối điểm nào. Các đề xuất của trang Gate được duyệt như trang nêu. Văn bản nền v0.20 chưa được nhận: bạn xác nhận mã SHA-256 của nó sau.
- Rủi ro: các điểm hại nằm ở trang Gate 1; bản dùng sớm chạy trước Gate 2.
- Nếu muốn đổi: Gửi lại, kèm điều cần đổi. Lợi: sửa được một điểm trước khi đội bắt đầu. Hại: đội chờ thêm một vòng.
- Nên xem lại: không

### DEC-861 - Tin nhắn có chữ định dạng; ảnh và video xem ngay trong cuộc trò chuyện
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Đội cần một khung chat đủ cho việc hằng ngày để bỏ hẳn phần mềm chat cũ.
- Đã quyết: Ngày 2/1 lúc 01:53, bạn viết "tôi muốn khung chat là một rich text hẳn hòi, gắn hình, video đều xem trực tiếp được". Trên trình duyệt và ba ứng dụng, tin có chữ định dạng, ảnh và video hiện ngay trong cuộc trò chuyện.
- Rủi ro: các điểm hại nằm ở trang Gate 1 (địa chỉ tệp dùng được một thời gian ngắn mà không cần đăng nhập).
- Nếu muốn đổi: Chỉ chữ thường và tệp tải về. Lợi: ít việc xây hơn. Hại: trái ý bạn, đội khó bỏ phần mềm cũ.
- Nên xem lại: không

### DEC-862 - Đội CyberSkill dùng CHAT sớm, phần mềm chat cũ dừng cùng ngày
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Đội dùng CHAT theo cách nào: song song với phần mềm cũ, chờ CHAT xong, hay bỏ phần mềm cũ ngay khi phần đầu chạy. Theo văn bản của DEC-860, một dòng quyết định sau đó cho bản cài của đội nhận bản ứng viên đã ký.
- Đã quyết: Ngày 2/1 lúc 01:50, bạn chọn 3 (không phải phương án được đề xuất). Đội dùng bản ứng viên đã ký trong hệ thống của CyberSkill, trước Gate 2 và trước bản phát hành đầu. Phần mềm cũ dừng đúng ngày đội bắt đầu trên trình duyệt. Lúc 01:49 bạn viết tin nhắn cũ không cần mang sang.
- Rủi ro: tin thật nằm trong một bản chưa nghiệm thu; CHAT hỏng là không còn chỗ nhắn khác; trong những ngày đầu điện thoại có thể chưa báo tin gấp.
- Nếu muốn đổi: Dùng song song rồi mới bỏ phần mềm cũ. Lợi: có đường lui. Hại: nhắn ở hai nơi một thời gian.
- Nên xem lại: có

### DEC-863 - Bản phát hành đầu tên 2027.1.1; một bản dựng chưa phát hành bỏ được
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Bản phát hành đầu trước đây mang tên 2026.12.1.
- Đã quyết: Ngày 2/1 lúc 01:23, bạn viết "release bản đầu tiên 2027.1.1". Tên này đúng khi bản thử đầu mới được dựng trong tháng 1/2027 (giờ UTC); nếu không, tên lấy tháng dựng bản đó (REQ-VER-04, duyệt ở DEC-860). Một bản dựng chưa phát hành được bỏ bằng một dòng quyết định nêu tên nó (đề xuất của chúng tôi, duyệt ở DEC-860). Các dòng cũ ghi 2026.12.1 nay chỉ bản phát hành này, và nhãn bản thử 2026.12.1-candidate.1 giữ nguyên như một bản thử bị bỏ (cách đọc của chúng tôi).
- Rủi ro: không có rủi ro mới.
- Nếu muốn đổi: Giữ tên 2026.12.1. Lợi: không phải sửa công cụ. Hại: tên không khớp tháng phát hành.
- Nên xem lại: không

### DEC-864 - Mac bằng tệp dmg, iPhone qua TestFlight, Android bằng tệp apk
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép); đổi bởi DEC-871 (Google ký tệp apk, bản dựng đi qua Google Play)
- Chuyện gì: Cách đưa ba ứng dụng tới người thử trong đội.
- Đã quyết: Ngày 2/1 lúc 01:23, bạn viết "macos file cài dmg, ios qua testflight, android qua file apk". Mac nhận tệp dmg; Android nhận tệp apk. Khóa do bạn giữ và việc chuyển sang Google Play sau này đã được nêu với bạn lúc 01:41; việc Apple kiểm tệp dmg là cách đọc của chúng tôi; cả hai được duyệt ở DEC-860.
- Rủi ro: mất khóa ký Android thì không cập nhật được ứng dụng đã cài.
- Nếu muốn đổi: Dùng Google Play. Lợi: cập nhật tự động. Hại: tốn phí và chờ duyệt.
- Nên xem lại: không

### DEC-865 - Giao diện CHAT "Nhịp ngày" (hướng B)
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Giao diện CHAT hiện tại trông cổ điển; bạn xem ba bản cạnh nhau: hiện tại, hướng A và hướng B.
- Đã quyết: Ngày 2/1 lúc 15:12, bạn chọn B (không phải phương án được đề xuất là kết hợp), với lời "tôi rất ấn tượng với giao diện track B, khi xây hãy lưu ý trau chuốt những chi tiết nhỏ nhặt nhất (như motion...)". Tin gom thành từng đợt, đợt đã đọc thu gọn, có biểu đồ của ngày, hai cách đọc, nhảy tới lần nhắc tên và nút "Trả lời".
- Rủi ro: phải làm quen một lần; nhiều việc xây hơn; phòng ít tin trông trống.
- Nếu muốn đổi: Kết hợp khung A với hai điểm hay nhất của B. Lợi: đội dùng quen ngay. Hại: ít khác biệt.
- Nên xem lại: không

### DEC-866 - Bản dùng sớm chạy trên dự án Supabase chính; tin của đội chuyển sang trước bản phát hành đầu
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: CHAT của đội chạy trên cơ sở dữ liệu nào, và tin của đội đi tiếp thế nào khi dựng lại cơ sở dữ liệu trước bản phát hành đầu.
- Đã quyết: Ngày 2/1 lúc 14:33, bạn viết "trước giờ CyberOS toàn là dữ liệu rác, không cần giữ gì cả". Lúc 14:36 bạn chọn 1 (phương án được đề xuất): xuất tin, dựng lại, nạp tin vào. Lúc 14:38 bạn chọn 2 (không phải phương án được đề xuất): dọn sạch dự án chính rồi dùng. Không làm bản sao là cách đọc của chúng tôi về lời bạn, duyệt ở DEC-860. Dòng này không cho phép bước nào: mỗi bước dọn, đổi khóa và dựng lại vẫn chờ một lời riêng của bạn. Sau khi dọn, không chạy lệnh xóa làm lại nào nữa, trừ lần dựng lại của T-CHAT-23.
- Rủi ro: dọn nhầm thì không có bản sao để lấy lại; trong lúc chuyển đội không có CHAT; tệp xuất chứa mọi tin, kể cả tin riêng.
- Nếu muốn đổi: Tạo dự án mới, trống. Lợi: không phải dọn. Hại: thêm khoảng 10 đến 15 USD mỗi tháng.
- Nên xem lại: có

### DEC-867 - Cho phép một dự án Supabase tạm để thử cách dọn và đổi khóa
- Loại: Ghi nhận
- Trạng thái: Đã xong (buổi thử chạy ngày 3/1; dự án và nhánh tạm đã xóa lúc 02:18)
- Chuyện gì: Trước khi dọn dự án chính, cần thử cách dọn và đổi khóa ở nơi không có dữ liệu thật.
- Đã quyết: Ngày 2/1 lúc 15:13, bạn trả lời "OK làm đi" cho câu hỏi lúc 15:08: một dự án Supabase tạm và một nhánh của nó, chỉ dữ liệu giả, tối đa 1 USD, xóa cả hai trong ngày. Dòng này không cho phép gì trên production, staging hay nhánh thử của đội.
- Rủi ro: tốn tối đa 1 USD; quên xóa thì dự án tạm còn lại.
- Nếu muốn đổi: Thử thẳng trên dự án chính. Lợi: không tốn thêm. Hại: thử sai thì hỏng nơi đội sắp dùng.
- Nên xem lại: không

### DEC-868 - Duyệt ở Gate 1 bản cuối của v0.57, có các câu sửa kéo theo
- Loại: Ghi nhận
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Sau khi bạn duyệt v0.57, bản công khai có năm chỗ khác lời, và mười một câu ở nơi khác phải sửa cho khớp; không dòng nào đổi quy tắc bạn đã duyệt.
- Đã quyết: Ngày 2/1 lúc 23:12, bạn trả lời "sửa thêm v0.57 đồng ý". Đây là lời duyệt Gate 1 cho bản cuối: năm chỗ khác lời và các câu sửa kéo theo được duyệt.
- Rủi ro: một câu sửa kéo theo đổi nghĩa mà không ai thấy; các bài đọc độc lập đã tìm điều này.
- Nếu muốn đổi: Bỏ các câu sửa kéo theo ra khỏi bản. Lợi: văn bản đúng như gói đã duyệt. Hại: các câu cũ nói khác văn bản mới.
- Nên xem lại: không

### DEC-869 - Xác nhận văn bản nền v0.20
- Loại: Ghi nhận
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép); văn bản nền v0.21 theo sau (DEC-880)
- Chuyện gì: Văn bản nền v0.20 chờ bạn xác nhận mã SHA-256 của nó sau lời duyệt v0.57.
- Đã quyết: Ngày 2/1 lúc 23:12, bạn trả lời "v0.20 xác nhận". Văn bản nền v0.20 được nhận với mã SHA-256 e5e4c8cb... (550371 byte).
- Rủi ro: không có rủi ro mới; nội dung là điều trang Gate 1 đã duyệt.
- Nếu muốn đổi: Chưa nhận v0.20. Lợi: không có. Hại: việc lập kế hoạch chi tiết còn dựa vào v0.19.
- Nên xem lại: không

### DEC-870 - Ba ứng dụng dùng lại tên kỹ thuật os.cyberskill.world
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Ứng dụng Android, iPhone và Mac cần một tên kỹ thuật cố định trước lần tải lên đầu; tên này không đổi được về sau.
- Đã quyết: Ngày 2/1 lúc 23:11, bạn viết "ứng dụng đã có sẵn ... từ trước khi đập di xây lại, chỉ cần tận dụng nó lại", kèm ảnh Play Console. Tên kỹ thuật của cả ba là os.cyberskill.world. Việc tên này dùng cho cả iPhone và Mac là cách đọc của chúng tôi, đã báo bạn lúc 23:14. Tên này chỉ là mã nhận dạng, không phải địa chỉ mà ứng dụng mở, nên quy tắc không gắn sẵn địa chỉ của CyberSkill vẫn giữ (cách đọc của chúng tôi).
- Rủi ro: không có rủi ro mới; tên đã có sẵn ở Google.
- Nếu muốn đổi: Đăng ký một tên mới. Lợi: không dính với bản cũ. Hại: không dùng lại được ứng dụng cũ.
- Nên xem lại: không

### DEC-871 - Tệp apk do Google ký và được gửi tay cho đội
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Ứng dụng cũ ở Google Play, và theo tài liệu cũ Google giữ khóa ký của nó; tệp ký bằng khóa khác không cài đè lên được. Ảnh Play Console của bạn ngày 3/1 lúc 01:38 xác nhận: khóa ký của ứng dụng đang dùng, tách khỏi khóa tải lên.
- Đã quyết: Ngày 3/1 lúc 01:22, bạn chọn 1 (phương án được đề xuất): Google ký tệp apk, tệp được gửi tay cho đội. Bạn tải bản lên Google Play và tải tệp đã ký về; điều này đã được báo bạn lúc 23:44 ngày 2/1, trước khi bạn trả lời. Vẫn không niêm yết công khai: ứng dụng cũ đang công khai trên Google Play, nên trang đó phải được gỡ xuống, ngay sau lần đầu tải tệp apk đã ký về (bạn duyệt thứ tự này lúc 01:52 ngày 3/1).
- Rủi ro: ứng dụng không tự cập nhật; bước tải tệp đã ký chưa ai thử.
- Nếu muốn đổi: Kênh thử nội bộ của Google Play. Lợi: bản mới tự tới máy. Hại: mỗi người cần một tài khoản Google trong danh sách.
- Nên xem lại: không

### DEC-872 - Những câu trong văn bản đã duyệt mà DEC-871 đổi
- Loại: Ghi nhận
- Trạng thái: Đã xong (văn bản đổi theo ở bản sửa đổi v0.56, DEC-877)
- Chuyện gì: Văn bản đã duyệt ghi khóa ký do bạn giữ và chưa dùng Google Play; DEC-871 đổi điều đó.
- Đã quyết: Các câu về khóa bạn giữ và về việc chưa dùng Google Play trong REQ-APP-07, văn bản nền (D-084), kế hoạch mục 18, ADR-011, T-ANDR-04, T-ANDR-06 và DEC-864 không còn áp dụng; ở T-ANDR-03, số phiên bản đầu phải lớn hơn 29752454 mà Google Play đã có; tệp apk, tệp dmg và TestFlight vẫn giữ. Cho tới khi văn bản đổi theo, không ai làm các phần đó của T-ANDR-04 và T-ANDR-06. Có thể phải xin Google đặt lại khóa tải lên; việc phải đặt lại là cách đọc của chúng tôi, vì lúc 23:20 ngày 2/1 bạn viết rằng thư mục của khóa cũ không còn. Bản sửa đổi v0.56 ghi điều này. Trang công khai được gỡ ngay sau lần đầu tải tệp apk đã ký về; bạn duyệt thứ tự này cùng bản sửa đổi lúc 01:52 ngày 3/1.
- Rủi ro: cho tới khi văn bản đổi theo, văn bản và quyết định nói khác nhau ở các câu trên; bản sửa đổi v0.56 (DEC-877) đã đổi văn bản.
- Nếu muốn đổi: Giữ khóa riêng như v0.57. Lợi: không sửa văn bản. Hại: không dùng lại được ứng dụng cũ.
- Nên xem lại: không

### DEC-873 - Máy chủ đưa cả sáu loại tệp, trên mọi cổng vào
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Ứng dụng Android không lưu được tệp do trang web tự tạo; cần một cách lưu chung cho mọi cổng vào.
- Đã quyết: Ngày 1/1 lúc 18:03, bạn chọn 3 (không phải phương án được đề xuất là 1), với lời "tôi muốn trải nghiệm của người dùng như nhau dù thông qua bất cứ cổng nào". Máy chủ tạo năm loại tệp nhỏ và bản lưu trữ đầy đủ, mỗi tệp ở một địa chỉ riêng; trình duyệt, Mac, iPhone và Android lưu bằng cùng các bước.
- Rủi ro: phải xây bản lưu trữ lớn ở máy chủ trước bản đầu; phép thử với kho tệp thật chưa chạy.
- Nếu muốn đổi: Chỉ năm loại nhỏ, bản lưu trữ mở trên trình duyệt. Lợi: ít việc xây hơn. Hại: trải nghiệm khác nhau giữa các cổng.
- Nên xem lại: không

### DEC-874 - AI giữ GOD tự chạy chỉ lấy được phần chữ
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Bản lưu trữ đầy đủ của dự án kèm mọi tệp đính kèm; cần quyết ai lấy được nó bằng một việc GOD.
- Đã quyết: Ngày 1/1 lúc 21:01, bạn chọn 1 (phương án được đề xuất). AI giữ GOD mà không người nào điều khiển chỉ nhận phần chữ. Chủ, người được cấp GOD, và AI giữ GOD khi một người như vậy duyệt việc đó, nhận bản đầy đủ.
- Rủi ro: tệp đã tải ra ngoài thì không lấy lại được.
- Nếu muốn đổi: Mọi việc GOD đều kèm tệp. Lợi: AI tự chạy làm được nhiều hơn. Hại: AI tự chạy lấy được mọi tệp mà không ai duyệt.
- Nên xem lại: không

### DEC-875 - Bản phát hành đầu có đủ sáu loại tệp
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Bản lưu trữ đầy đủ có thể tới gần 2 GB và cần một phép thử trước khi xây.
- Đã quyết: Ngày 1/1 lúc 21:05, bạn chọn 1 (phương án được đề xuất; agent thiết kế phần này khuyên chọn 2). Bản đầu chứa cả sáu loại tệp và chờ bản lưu trữ đầy đủ.
- Rủi ro: bản đầu chờ phần lớn nhất và chưa chắc nhất.
- Nếu muốn đổi: Năm loại nhỏ trước, bản lưu trữ ở bản sau. Lợi: bản đầu ra sớm hơn. Hại: trải nghiệm chưa như nhau ở bản đầu.
- Nên xem lại: không

### DEC-876 - Mã quyền truy cập và CHAT vào nhánh chính bằng ba PR
- Loại: Kỹ thuật nội bộ
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Hiến chương cho gom nhiều việc vào một PR, còn danh sách công việc ghi mỗi việc một PR.
- Đã quyết: Ngày 3/1 lúc 01:27, bạn chọn 1 (phương án được đề xuất): ba PR theo thứ tự, gồm nền quyền truy cập; máy chủ CHAT và khôi phục; màn hình và tệp. Ba PR không chứa bộ lọc và không chờ nó: bộ lọc có bản sửa đổi và PR riêng, chỉ vào cùng ngày đội bắt đầu nếu kịp.
- Rủi ro: giữa PR thứ nhất và thứ hai không có bản phát hành nào.
- Nếu muốn đổi: Một PR cho tất cả. Lợi: một lần duyệt. Hại: lần duyệt rất lớn.
- Nên xem lại: không

### DEC-877 - Duyệt Gate 1 bản sửa đổi v0.56: máy chủ đưa tệp, Google ký Android, ba PR
- Loại: Ghi nhận
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Bản sửa đổi v0.56 sửa văn bản đã duyệt cho khớp các lời của bạn: máy chủ đưa sáu loại tệp, Google ký ứng dụng Android, ba PR cho phần dùng sớm.
- Đã quyết: Ngày 3/1 lúc 01:52, bạn trả lời "v0.56 chọn 1" (phương án được đề xuất), không trừ điểm nào. Các điểm A1 tới A9 của trang được duyệt như trang nêu, kể cả ngoại lệ có hạn: trang công khai cũ trên Google Play được gỡ ngay sau lần đầu tải tệp apk đã ký về.
- Rủi ro: các điểm hại nằm ở trang Gate 1; phần lưu tệp chưa xây và chưa ai thử gửi tệp lớn.
- Nếu muốn đổi: Gửi lại, kèm điều cần đổi. Lợi: sửa được trước khi xây. Hại: CHAT chờ thêm một vòng.
- Nên xem lại: không

### DEC-878 - Dữ liệu CyberSkill khai với Apple cho ứng dụng iPhone và Mac
- Loại: Bảo mật
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Apple yêu cầu khai những loại dữ liệu mà ứng dụng thu thập trước khi phát.
- Đã quyết: Ngày 3/1 lúc 01:52, bạn chọn 1 (phương án được đề xuất): sáu loại (tên, email, tin nhắn, ảnh hoặc video, nội dung khác, mã người dùng) và "cách dùng ứng dụng". Mỗi loại gắn với người dùng, chỉ dùng cho chức năng của ứng dụng, không theo dõi. Mã thiết bị được khai thêm khi ứng dụng có thông báo đẩy.
- Rủi ro: có thể khai nhiều hơn mức Apple đòi; chưa biết Apple có đòi khai địa chỉ IP trong nhật ký đăng nhập không, và Apple làm gì khi lời khai thiếu hoặc sai.
- Nếu muốn đổi: Chỉ sáu loại. Lợi: trang khai ngắn hơn. Hại: thiếu một loại mà máy chủ có giữ.
- Nên xem lại: không

### DEC-879 - Số phiên bản Android cộng thêm một trăm triệu
- Loại: Kỹ thuật nội bộ
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Google Play đã có số phiên bản 29752454 của ứng dụng cũ; số của bản mới phải lớn hơn (điểm A5 của trang v0.56).
- Đã quyết: Lựa chọn của chúng tôi theo văn bản đã duyệt: mỗi số phiên bản cộng thêm 100000000. Số đầu của 2027.1.1 là 100001001. Số lớn nhất có thể là 2099999999, dưới giới hạn của Google.
- Rủi ro: số phiên bản khó đọc hơn.
- Nếu muốn đổi: Một số cộng thêm khác, trước lần tải lên đầu. Lợi: không có. Hại: sau lần tải lên đầu thì không hạ được.
- Nên xem lại: không

### DEC-880 - Xác nhận văn bản nền v0.21
- Loại: Ghi nhận
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Văn bản nền v0.21 chờ bạn xác nhận mã SHA-256 của nó sau lời duyệt v0.56.
- Đã quyết: Ngày 3/1 lúc 01:58, bạn trả lời "v0.21 xác nhận". Văn bản nền v0.21 được nhận với mã SHA-256 ceb1b7e2... (551303 byte).
- Rủi ro: không có rủi ro mới; nội dung là điều trang Gate 1 đã duyệt.
- Nếu muốn đổi: Chưa nhận v0.21. Lợi: không có. Hại: việc lập kế hoạch chi tiết còn dựa vào v0.20.
- Nên xem lại: không

### DEC-881 - Duyệt vài dòng sửa thêm của v0.56
- Loại: Ghi nhận
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Khi ghép chữ v0.56, người soát thấy vài dòng nằm ngoài bản đã duyệt cần ghi cho đủ.
- Đã quyết: Ngày 3/1 lúc 01:58, bạn trả lời "sửa thêm v0.56 đồng ý" (phương án được đề xuất). Bốn chỗ: bước thử Android ghi "Tệp apk đã ký"; yêu cầu về ứng dụng Android ghi thêm số quyết định; hai danh sách thay đổi; dòng trạng thái của mười tài liệu kiến trúc. Không dòng nào đổi quy tắc hay cách kiểm.
- Rủi ro: không có rủi ro mới.
- Nếu muốn đổi: Để các dòng này cho bản sửa đổi sau. Lợi: không có. Hại: văn bản chưa khớp nhau.
- Nên xem lại: không

### DEC-882 - Tìm kiếm và bộ lọc trong CHAT, kể cả các gợi ý thêm
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Bản dùng sớm của CHAT chưa có tìm kiếm; bạn hỏi cách lọc theo người, theo thời gian và theo loại tệp, cho cả CHAT và cho từng phòng.
- Đã quyết: Ngày 3/1 lúc 00:04, bạn nêu ý; lúc 01:14, bạn viết "về các ý của bạn cho CHAT rất hợp lý, triển khai tất cả (kể cả các gợi ý thêm)". Tìm và lọc trong một phòng và ở mọi nơi, bảng tệp và tìm theo chữ đều được làm.
- Rủi ro: nhiều việc xây hơn trước bản đầu.
- Nếu muốn đổi: Chỉ lọc trong một phòng. Lợi: ít việc hơn. Hại: không tìm được ở mọi nơi.
- Nên xem lại: không

### DEC-883 - Đội vào dùng trước, việc xây tìm kiếm vẫn tiếp tục trong ngày
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Ngày đội vào dùng cũng là ngày phần mềm chat cũ dừng; cần quyết tìm kiếm có phải xong trước ngày đó không.
- Đã quyết: Ngày 3/1 lúc 01:23, bạn chọn 3, rồi lúc 01:27 đổi sang 1 (phương án được đề xuất): đội vào trước; tìm kiếm vẫn được xây trong ngày, kịp thì đưa lên cùng. Lúc 01:28, bạn được báo rằng tìm kiếm có nhánh và PR riêng, không giữ chân ngày đội vào.
- Rủi ro: những ngày đầu có thể phải cuộn để tìm tin cũ.
- Nếu muốn đổi: Xong hết rồi đội mới vào. Lợi: ngày đầu đã tìm được. Hại: đội vào muộn hơn.
- Nên xem lại: không

### DEC-884 - Mọi bước tìm và lọc xong trước bản phát hành đầu
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Tìm kiếm không giữ chân ngày đội vào, nhưng cần quyết nó có phải xong trước bản 2027.1.1 không.
- Đã quyết: Ngày 3/1 lúc 02:02, bạn chọn 1 (phương án được đề xuất): mọi bước của tìm và lọc xong trước bản phát hành đầu 2027.1.1; ngày đội vào không chờ.
- Rủi ro: bản đầu chờ thêm phần tìm kiếm.
- Nếu muốn đổi: Chỉ lọc trong một phòng xong trước. Lợi: bản đầu ra sớm hơn. Hại: bản đầu chưa tìm được ở mọi nơi.
- Nên xem lại: không

### DEC-885 - Duyệt Gate 1 bản sửa đổi v0.58: tìm kiếm và bộ lọc trong CHAT
- Loại: Ghi nhận
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Bản sửa đổi v0.58 đưa tìm kiếm và bộ lọc vào văn bản đã duyệt, theo các lời của bạn ngày 3/1.
- Đã quyết: Ngày 3/1 lúc 02:16, bạn trả lời "tìm kiếm chọn 1" (phương án được đề xuất), không trừ điểm nào. Các điểm của danh sách A và B được duyệt như trang nêu. Tin nhắn gửi trang lúc 02:15 ghi rằng đã có một bản thử phía máy chủ, dù trang ghi "chưa có gì được xây". Văn bản đã duyệt có ghi rằng khi bật tìm kiếm, trong lúc tạo bảng chữ không ai gửi được tin, dù trang duyệt không nêu điều này. Sau lời duyệt, lúc 02:23, bạn được báo thời gian đo thử: 1,4 giây với khoảng 8.000 tin; con số này không nằm trong lời duyệt.
- Rủi ro: các điểm hại nằm ở trang Gate 1; thời gian trả lời với 200.000 tin chưa đo.
- Nếu muốn đổi: Gửi lại, kèm điều cần đổi. Lợi: sửa được trước khi xây. Hại: tìm kiếm chậm thêm một vòng.
- Nên xem lại: không

### DEC-886 - Nhóm kết quả tìm kiếm chỉ chia theo 20 phút và ngày mới
- Loại: Quy tắc
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Trang chia đợt theo các tin nó đã tải, còn máy chủ không biết cách chia đó, nên giờ đầu đợt trên kết quả và trên dòng trò chuyện có thể khác nhau.
- Đã quyết: Ngày 3/1 lúc 02:27, bạn chọn 1 (phương án được đề xuất): trong danh sách kết quả, một đợt chỉ theo khoảng nghỉ 20 phút và ngày mới, không cắt thêm; mỗi kết quả ghi giờ của chính tin đó. Điều này đổi một câu của REQ-CHAT-23.
- Rủi ro: ở buổi đông tin, giờ đầu đợt trên kết quả có thể khác giờ đầu đợt trên dòng trò chuyện.
- Nếu muốn đổi: Bỏ đợt trong danh sách kết quả. Lợi: không bao giờ lệch. Hại: khó thấy tin nào đi cùng nhau.
- Nên xem lại: không

### DEC-887 - Duyệt vài dòng sửa thêm của v0.58
- Loại: Ghi nhận
- Trạng thái: Còn hiệu lực (có hiệu lực khi PR mang quyết định này được ghép)
- Chuyện gì: Khi ghép chữ v0.58, người soát thấy vài dòng nằm ngoài bản đã duyệt cần ghi cho đủ.
- Đã quyết: Ngày 3/1 lúc 02:27, bạn trả lời "sửa thêm v0.58 đồng ý". Ba chỗ người dùng thấy: chữ tìm thấy có nền vàng nhạt và gạch chân; mỗi kết quả ghi giờ của chính tin đó; đợt rất dài được cắt nhiều lần, mỗi phần khoảng 40 tin. Các dòng còn lại về số thứ tự, thứ tự việc và phép thử không đổi điều gì người dùng thấy. Lúc 02:45, bạn viết "bức tranh ngày đồng ý" cho hai dòng nữa: số đếm trên bức tranh của ngày theo các đợt của cuộc trò chuyện, và một phép thử cho đợt hơn 40 tin. Bản sửa còn có một dòng gói việc trong danh sách công việc và vài ghi chú trong bản kê, không đặt quy tắc nào; bạn được báo điều này sau lời trả lời.
- Rủi ro: trong phòng có thể thấy hai đợt 30 và 12, còn danh sách kết quả ở mọi nơi gộp thành một nhóm 42; tổng vẫn bằng nhau.
- Nếu muốn đổi: Để các dòng này cho bản sửa đổi sau. Lợi: không có. Hại: văn bản chưa khớp nhau.
- Nên xem lại: không
