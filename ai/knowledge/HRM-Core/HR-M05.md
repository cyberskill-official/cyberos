---
id: "HR-M05"
title: "Module 05 - Kiểm toán và Quyết toán Thuế Nhân sự (URD V1)"
owner: "Seleton-VN"
status: "APPROVED"
project: HRM-Core
---
# M05 URD V1 reordered — Markdown source mirror

> This file is generated from the supplied external DOCX. The original DOCX is intentionally not stored in this repository; this Markdown mirror, provenance and versioned assets are the repository evidence.

- Source ID: `SRC-M05-URD-V1-REORDERED`
- Origin: Project owner supplied reordered M05 URD; customer/official sign-off can xac nhan
- Source filename: `M05_URD_V1_reordered.docx`
- Original DOCX: external source under `Downloads/`; not stored in repo
- SHA-256: `293dd29b53738c8ceecb4b9628145024219cd168516d76c06b70e0124ed645c9`
- Top-level paragraphs: `1073`
- Top-level tables: `48`
- Embedded media files: `3`
- Image references: `3`
- Customer-confirmation markers: `9`
- Status: `Draft source / semantic reconciliation required`

## Embedded media

- [image1.png](assets-v1/image1.png)
- [image2.png](assets-v1/image2.png)
- [image3.png](assets-v1/image3.png)

## Document blocks

<!-- DOCX_P0001 -->
HỆ THỐNG QUẢN LÝ NHÂN SỰ (HRM)
<!-- DOCX_P0002 -->
TÀI LIỆU ĐẶC TẢ YÊU CẦU NGƯỜI DÙNG
<!-- DOCX_P0003 -->
Module M05 — Chấm công, Đơn từ & Bảng công tháng
<!-- DOCX_P0004 -->
Sub-modules: M04.01 Quản lý Nghỉ phép · M04.02 Quản lý Làm thêm giờ · M04.03 Công tác Cá nhân
<!-- DOCX_TABLE_001 -->
| Dự án | Hệ thống Quản lý Nhân sự (HRM) |
| --- | --- |
| Module | M04 — Chấm công, Đơn từ & Bảng công tháng |
| Tài liệu | URD — Sub-modules M05.01 / M05.02 / M05.03 / M05.04 / M05.05 / M05.06 / M05.07 |
| Phiên bản | 1.0 (Draft) |
| Ngày | 2026-25-09 |
| Tác giả | BA |
| Trạng thái | Draft — chờ khách hàng confirm các mục [TBD] |
| Nguồn | HRM Requirements v1 §7.1–7.3; bộ câu hỏi Q-LEV-* / Q-OT-* / Q-TRV-*; phân tích team |
<!-- DOCX_P0006 -->
Bảo mật — chỉ phục vụ review nội bộ
<!-- DOCX_P0008 -->
Mục lục
<!-- DOCX_P0009 -->
1. GIỚI THIỆU 1
<!-- DOCX_P0010 -->
1.1. Mục đích 1
<!-- DOCX_P0011 -->
1.2. Quy ước tài liệu 2
<!-- DOCX_P0012 -->
1.3. Tài liệu tham chiếu 2
<!-- DOCX_P0013 -->
2. Actors & Quy tắc vận hành dùng chung 2
<!-- DOCX_P0014 -->
2.1. Actors dùng chung phân hệ Lương 2
<!-- DOCX_P0015 -->
2.2. Chuỗi thẩm tra Tài chính & Phê duyệt bảng lương (FIN Verification) 4
<!-- DOCX_P0016 -->
2.3. Phân quyền mức trường (Field-level Security) & Cơ chế ủy quyền (Delegation Restriction) 6
<!-- DOCX_P0017 -->
3. M05.01 — QUẢN LÝ LƯƠNG CƠ BẢN, PHỤ CẤP & ĐIỀU CHỈNH 7
<!-- DOCX_P0018 -->
3.1. Mục đích 7
<!-- DOCX_P0019 -->
3.2. Actors 8
<!-- DOCX_P0020 -->
3.3. Sơ đồ quy trình (Workflow Diagram) 8
<!-- DOCX_P0021 -->
3.4. Quy trình cập nhật & Hiệu lực (Effective-dated Management) 9
<!-- DOCX_P0022 -->
3.5. Use Cases chi tiết 9
<!-- DOCX_P0023 -->
3.5.1. Tra cứu danh sách phụ cấp toàn công ty 9
<!-- DOCX_P0024 -->
3.5.2. Tra cứu danh sách điều chỉnh lương 11
<!-- DOCX_P0025 -->
3.5.3. Xuất báo cáo lịch sử biến động thu nhập 12
<!-- DOCX_P0026 -->
3.5.4. Tra cứu danh sách thưởng toàn công ty 13
<!-- DOCX_P0027 -->
3.5.5. Cấu hình bảng tỷ lệ thưởng hiệu suất (A–E) 14
<!-- DOCX_P0028 -->
3.5.6. Kết xuất dữ liệu thưởng sang bảng tính lương 16
<!-- DOCX_P0029 -->
3.5.7. Tra cứu lịch sử tỷ giá và trần chính sách 16
<!-- DOCX_P0030 -->
3.5.8. Thiết lập & Điều chỉnh Lương cơ bản (Base Salary Records) 18
<!-- DOCX_P0031 -->
3.5.9. Khai báo & Cấu hình Phụ cấp nhân viên (Allowance Detail) 21
<!-- DOCX_P0032 -->
3.5.10. Kê khai điều chỉnh lương phát sinh (Salary Adjust Detail) 23
<!-- DOCX_P0033 -->
3.5.11. Tự động tính toán truy lĩnh/truy thu (Payback Engine) 25
<!-- DOCX_P0034 -->
3.6. Business Rules (M05.01) 26
<!-- DOCX_P0035 -->
3.7. Ma trận Email thông báo (M05.01) 27
<!-- DOCX_P0036 -->
3.8. Báo cáo phân hệ (M05.01) 27
<!-- DOCX_P0037 -->
3.9. Thiết lập 28
<!-- DOCX_P0038 -->
4. M05.02 — QUẢN LÝ TIỀN THƯỞNG (BONUS MANAGEMENT) 28
<!-- DOCX_P0039 -->
4.1. Mục đích 28
<!-- DOCX_P0040 -->
4.2. Actors 29
<!-- DOCX_P0041 -->
4.3. Sơ đồ quy trình (Workflow Diagram) 29
<!-- DOCX_P0042 -->
4.4. Quy trình xét thưởng & Duyệt chi 30
<!-- DOCX_P0043 -->
4.5. Use Cases chi tiết 30
<!-- DOCX_P0044 -->
4.5.1. Tra cứu & bóc tách thu nhập làm thêm giờ 30
<!-- DOCX_P0045 -->
4.5.2. Tính toán phụ cấp biển & làm việc ngoài giàn 31
<!-- DOCX_P0046 -->
4.5.3. Điều chỉnh số liệu ngoại lệ trước khi khóa sổ 32
<!-- DOCX_P0047 -->
4.5.4. Tính toán & Quản lý Thưởng tháng 13 (13th Salary Management) 34
<!-- DOCX_P0048 -->
4.5.5. Tính toán Thưởng hiệu suất năm (Performance Bonus) 36
<!-- DOCX_P0049 -->
4.5.6. Khai báo Thưởng đột xuất (Detail of Bonus) 38
<!-- DOCX_P0050 -->
4.6. Business Rules (M05.02) 40
<!-- DOCX_P0051 -->
4.7. Ma trận Email thông báo (M05.02) 41
<!-- DOCX_P0052 -->
4.8. Báo cáo phân hệ (M05.02) 42
<!-- DOCX_P0053 -->
4.9. Thiết lập (Settings - M05.02) 42
<!-- DOCX_P0054 -->
4.10. Phụ thuộc (Dependencies - M05.01 & M05.02) 42
<!-- DOCX_P0055 -->
5. M05.03 — QUẢN LÝ TỶ GIÁ & THAM SỐ TÍNH LƯƠNG (EXCHANGE RATE & PAYROLL PARAMETERS) 43
<!-- DOCX_P0056 -->
5.1. Mục đích 43
<!-- DOCX_P0057 -->
5.2. Actors 43
<!-- DOCX_P0058 -->
5.3. Sơ đồ quy trình (Workflow Diagram) 44
<!-- DOCX_P0059 -->
5.4. Quy trình cập nhật & Hiệu lực tham số 44
<!-- DOCX_P0060 -->
5.5. Use Cases chi tiết 45
<!-- DOCX_P0061 -->
5.5.1. HR Supervisor rà soát & xác nhận sơ bộ 45
<!-- DOCX_P0062 -->
5.5.2. HR Manager phê duyệt bảng lương cấp phòng ban 46
<!-- DOCX_P0063 -->
5.5.3. Finance PIC đối soát Trung tâm chi phí 46
<!-- DOCX_P0064 -->
5.5.4. General Manager phê duyệt lệnh chi ngân sách 47
<!-- DOCX_P0065 -->
5.5.5. Cập nhật & Quản lý Tỷ giá hối đoái (Exchange Rate Management) 49
<!-- DOCX_P0066 -->
5.5.6. Thiết lập Tham số tính lương & Ngày công chuẩn (PR Parameters Setting) 50
<!-- DOCX_P0067 -->
5.6. Business Rules (M05.03) 51
<!-- DOCX_P0068 -->
6. M05.04 — BẢNG TÍNH LƯƠNG HÀNG THÁNG (PAYROLL GENERATION & CALCULATION ENGINE) 52
<!-- DOCX_P0069 -->
6.1. Mục đích 52
<!-- DOCX_P0070 -->
6.2. Actors 53
<!-- DOCX_P0071 -->
6.3. Sơ đồ quy trình (Workflow Diagram) 53
<!-- DOCX_P0072 -->
6.4. Use Cases chi tiết 55
<!-- DOCX_P0073 -->
6.4.1. Tự động kết xuất phiếu lương điện tử hàng loạt 55
<!-- DOCX_P0074 -->
6.4.2. Giám sát tiến độ & trạng thái phát hành phiếu lương 56
<!-- DOCX_P0075 -->
6.4.3. Khởi tạo Kỳ tính lương & Nạp Timesheet Snapshot (Payroll Collection Initialization) 57
<!-- DOCX_P0076 -->
6.4.4. Chạy thuật toán tính lương tự động (Payroll Calculation Engine) 59
<!-- DOCX_P0077 -->
6.4.5. Khóa sổ dự thảo bảng lương (Lock Salary) 66
<!-- DOCX_P0078 -->
6.4.6. Cấu hình Thêm cột Thu nhập linh hoạt (Dynamic Payroll Columns) 67
<!-- DOCX_P0079 -->
6.5. Business Rules (M05.04) 69
<!-- DOCX_P0080 -->
6.6. Ma trận Email thông báo (M05.04) 70
<!-- DOCX_P0081 -->
6.7. Báo cáo phân hệ (M05.04) 71
<!-- DOCX_P0082 -->
6.8. Thiết lập (Settings - M05.04) 71
<!-- DOCX_P0083 -->
6.9. Phụ thuộc (Dependencies - M05.03 & M05.04) 72
<!-- DOCX_P0084 -->
7. M05.05 — THẨM ĐỊNH TÀI CHÍNH, KHÓA SỔ & DUYỆT CHI TRẢ (FIN VERIFICATION WORKFLOW & LOCKING) 72
<!-- DOCX_P0085 -->
7.1. Mục đích 72
<!-- DOCX_P0086 -->
7.2. Actors 74
<!-- DOCX_P0087 -->
7.3. Sơ đồ quy trình (Workflow Diagram) 74
<!-- DOCX_P0088 -->
7.4. Workflow duyệt & Ma trận trạng thái (State Machine) 75
<!-- DOCX_P0089 -->
7.5. Use Cases chi tiết 76
<!-- DOCX_P0090 -->
7.5.1. Kê khai thu nhập chịu thuế bổ sung ngoài bảng lương 76
<!-- DOCX_P0091 -->
7.5.2. Kết xuất báo cáo quyết toán & bù trừ kỳ lương 77
<!-- DOCX_P0092 -->
7.5.3. Xuất báo cáo quỹ lương & phân tích chi phí nhân sự 78
<!-- DOCX_P0093 -->
7.5.4. Finance Manager thực hiện FIN Verification 80
<!-- DOCX_P0094 -->
7.5.5. Mở khóa bảng lương có kiểm toán (Reopen Payroll) 83
<!-- DOCX_P0095 -->
8. M05.06 — QUẢN LÝ & PHÁT HÀNH PHIẾU LƯƠNG ĐIỆN TỬ (PAYSLIP MANAGEMENT & DISTRIBUTION) 84
<!-- DOCX_P0096 -->
8.1. Mục đích 84
<!-- DOCX_P0097 -->
8.2. Actors 85
<!-- DOCX_P0098 -->
8.3. Sơ đồ quy trình (Workflow Diagram) 85
<!-- DOCX_P0099 -->
8.4. Use Cases chi tiết 86
<!-- DOCX_P0100 -->
8.4.1. Gửi phiếu lương mã hóa qua Email nhân viên (Send Encrypted Payslip) 87
<!-- DOCX_P0101 -->
8.4.2. Nhân viên tra cứu & Tải phiếu lương cá nhân (My Payslip Portal) 88
<!-- DOCX_P0102 -->
9. M05.07 — QUYẾT TOÁN THUẾ TNCN CUỐI NĂM & BÁO CÁO PHÂN HỆ (YEAR-END PIT FINALIZATION & REPORTS) 89
<!-- DOCX_P0103 -->
9.1. Mục đích 89
<!-- DOCX_P0104 -->
9.2. Actors 90
<!-- DOCX_P0105 -->
9.3. Use Cases chi tiết 90
<!-- DOCX_P0106 -->
9.3.1. Khởi tạo & Tổng hợp Bảng quyết toán thuế TNCN năm 91
<!-- DOCX_P0107 -->
9.4. Business Rules (M05.05, M05.06 & M05.07) 92
<!-- DOCX_P0108 -->
9.5. Ma trận Email thông báo (M05.05 → M05.07) 93
<!-- DOCX_P0109 -->
9.6. Hệ thống Báo cáo Quản trị Phân hệ Lương (Payroll Reports Catalog) 94
<!-- DOCX_P0110 -->
10. PHỤ THUỘC HỆ THỐNG (DEPENDENCIES), CHUYỂN ĐỔI DỮ LIỆU & BẢO MẬT 95
<!-- DOCX_P0111 -->
10.1. Phụ thuộc giữa các Module trong hệ thống HRM 95
<!-- DOCX_P0112 -->
10.2. Kế hoạch Chuyển đổi dữ liệu từ hệ thống cũ (Data Migration from Old iHRP) 96
<!-- DOCX_P0115 -->
# GIỚI THIỆU
<!-- DOCX_P0116 -->
## Mục đích
<!-- DOCX_P0117 -->
Tài liệu Đặc tả Yêu cầu Người dùng (URD) này định nghĩa toàn bộ chức năng, màn hình, quy tắc tính toán và kiểm soát nghiệp vụ cho phân hệ M05 — Quản lý Tiền lương, Phụ cấp & Đãi ngộ (Payroll & Benefits) của Hệ thống HRM. Phân hệ chịu trách nhiệm:
<!-- DOCX_P0118 -->
Tiếp nhận và xử lý bản chụp bảng công đã niêm phong (Timesheet Snapshot) từ phân hệ M04.07 (bao gồm ngày làm việc chuẩn, ngày công offshore, giờ OT chi tiết theo hệ số, ngày nghỉ không lương, ngày công tác/đào tạo).
<!-- DOCX_P0119 -->
Quản lý toàn bộ lịch sử biến động lương cơ bản, các khoản phụ cấp thường xuyên/không thường xuyên, các khoản điều chỉnh cộng/trừ lương và cơ chế truy lĩnh/truy thu (Payback Calculation).
<!-- DOCX_P0120 -->
Quản lý các chương trình tiền thưởng: Thưởng tháng 13 (chi trả 2 đợt vào tháng 1 và tháng 8), Thưởng hiệu suất (Performance Bonus theo phân loại A/B/C/D/E) và Thưởng đột xuất (Special Bonus).
<!-- DOCX_P0121 -->
Tự động tính toán bảng lương hoàn chỉnh (cho các nhóm nhân sự National Direct Hire, Secondee, Expat), tự động quy đổi ngoại tệ theo tỷ giá hiệu lực, trích nộp bảo hiểm bắt buộc theo trần luật định, tính thuế TNCN theo biểu lũy tiến từng phần và Gross-up thuế theo quy định.
<!-- DOCX_P0122 -->
Vận hành chuỗi thẩm định tài chính nghiêm ngặt (FIN Verification Workflow) và khóa sổ lương.
<!-- DOCX_P0123 -->
Phát hành phiếu lương điện tử bảo mật (Payslip) qua email cá nhân và thực hiện quyết toán thuế TNCN cuối năm.
<!-- DOCX_P0124 -->
## Quy ước tài liệu
<!-- DOCX_P0125 -->
Cấu trúc mỗi Use Case tuân thủ tiêu chuẩn tài liệu M04: Giải thích → Mô tả (Actor, Trigger, Pre-conditions, Main Flow, Post-conditions, Exceptions) → Bảng Fields dữ liệu → Workflow áp dụng → Ràng buộc chính (Business Constraints).
<!-- DOCX_P0126 -->
Các ô/nội dung đánh dấu [TBD] hoặc màu đỏ thể hiện các điểm nghiệp vụ cần khách hàng/khối Tài chính xác nhận cuối cùng trước khi đóng băng thiết kế.
<!-- DOCX_P0127 -->
Mọi công thức toán học và làm tròn số đều được chuẩn hóa theo quy định kế toán Việt Nam và tài liệu mẫu Payroll_Sample.xlsx.
<!-- DOCX_P0128 -->
## Tài liệu tham chiếu
<!-- DOCX_P0129 -->
HRM Requirements v4 — HR prepared.docx, Mục 8 (Payroll Module) và Mục 9 (Data Migration).
<!-- DOCX_P0130 -->
Tài liệu phân tích M04 URD V4 (Sub-modules M04.01 → M04.08).
<!-- DOCX_P0131 -->
Bảng tính lương mẫu thực tế: Payroll_Sample.xlsx (Biểu tính lương nhân viên Direct Hire, tỷ giá, trần bảo hiểm và mã công tác).
<!-- DOCX_P0132 -->
Bộ câu hỏi xác nhận nghiệp vụ Q&A HRM 2026 (Q-LEV-, Q-OT-, Q-TMS-*).
<!-- DOCX_P0133 -->
Quy định pháp luật hiện hành: Bộ luật Lao động 2019, Luật Thuế TNCN, Luật BHXH và các văn bản hướng dẫn trần đóng bảo hiểm, mức giảm trừ gia cảnh.
<!-- DOCX_P0134 -->
# Actors & Quy tắc vận hành dùng chung
<!-- DOCX_P0135 -->
## Actors dùng chung phân hệ Lương
<!-- DOCX_P0136 -->
Kế thừa và chuẩn hóa từ hệ thống HRM dùng chung, các tác nhân tham gia trực tiếp vào phân hệ Lương gồm có:
<!-- DOCX_TABLE_002 -->
| STT | Actor | Vai trò & Trách nhiệm trong Phân hệ Lương (M05) |
| --- | --- | --- |
| 1 | Nhân viên (Employee/Staff) | Người nhận lương; xem và tra cứu lịch sử phiếu lương (Payslip) cá nhân; nhận email thông báo phiếu lương mã hóa. |
| 2 | Chuyên viên Lương (Payroll Specialist / HR Staff) | Khởi tạo kỳ lương; nạp Timesheet Snapshot; nhập phụ cấp/thưởng/điều chỉnh; kích hoạt tính toán lương; xuất dự thảo bảng lương; thực hiện Khóa lương (Lock Salary). |
| 3 | Giám sát Nhân sự (HR Supervisor / Section Head) | Cấp kiểm tra rà soát bước đầu dữ liệu tính lương nội bộ phòng Nhân sự trước khi trình Trưởng phòng. |
| 4 | Trưởng phòng Nhân sự (HR Manager / Admin Manager) | Thẩm định và ký duyệt bảng lương cấp phòng ban HR; phê duyệt mở khóa kỳ lương (Reopen); ban hành Payslip. |
| 5 | Chuyên viên Tài chính (Finance PIC / Cost Accountant) | Cán bộ phòng Tài chính đối soát số liệu lương với ngân sách dự án (Cost Center), bóc tách chi phí pháp nhân (HL JOC / HV JOC). |
| 6 | Phó phòng Tài chính (Deputy Finance Manager - DFM) | Thẩm định trung gian cấp quản lý Tài chính đối với toàn bộ số liệu bảng lương và nghĩa vụ thuế/bảo hiểm. |
| 7 | Trưởng phòng Tài chính (Finance Manager - FM) | Phê duyệt xác nhận tài chính chính thức (FIN Verification Approved), đóng băng nguồn ngân sách chi trả. |
| 8 | Tổng Giám đốc (General Manager - GM) | Cấp phê duyệt tối cao chi tiền lương và các đợt thưởng lớn của toàn công ty. |
| 9 | Bảng chấm công tháng (M04.07 Downstream Source) | Hệ thống thượng nguồn chuyển giao bản ghi dữ liệu công chốt (Timesheet Snapshot) sang để tính lương. |
| 10 | Hệ thống Nền tảng EAP & Identity | Cung cấp tài khoản xác thực, cấu hình mã trung tâm chi phí (Cost Center/OU) và quản trị chính sách bảo mật. |
<!-- DOCX_P0137 -->
## Chuỗi thẩm tra Tài chính & Phê duyệt bảng lương (FIN Verification)
<!-- DOCX_P0138 -->
Khác với các đơn từ hành chính thông thường (nghỉ phép, làm thêm giờ), quy trình phê duyệt Bảng tính lương hàng tháng áp dụng Họ luồng kiểm soát kép Liên phòng ban (HR & Finance Dual-Control Workflow):
<!-- DOCX_P0139 -->
![Embedded DOCX image image1.png](assets-v1/image1.png)
<!-- DOCX_P0140 -->
Ghi chú — cần khách hàng xác nhận: Bước GM: mục 2.2 ghi 'GM chi trả (nếu có thưởng lớn)', mục 7.3 lại vẽ GM là bước bắt buộc — cần chốt GM duyệt mọi kỳ lương hay chỉ kỳ có thưởng lớn/quyết toán năm.
<!-- DOCX_P0141 -->
Nguyên tắc phong tỏa (Sealing Rule): Ngay khi Chuyên viên Nhân sự bấm Lock Salary để gửi trình duyệt, toàn bộ bảng lương chuyển sang trạng thái Sealed / In Review. Hệ thống khóa cứng (Read-only) 100% các ô dữ liệu, không cho phép thêm/sửa/xóa bất kỳ dòng lương hay chỉ số nào.
<!-- DOCX_P0142 -->
Xử lý từ chối (Rejection / Return): Nếu bất kỳ cấp duyệt nào (từ HR Supervisor đến FM) phát hiện sai sót, approver bắt buộc phải nhập lý do từ chối (Rejection Reason). Bảng lương bị trả về trạng thái Draft / Rejected để HR kiểm tra lại và chạy lại tính toán từ đầu.
<!-- DOCX_P0143 -->
Chứng thư bắt buộc (Mandatory digital signature):
<!-- DOCX_P0144 -->
Căn cứ quy định an toàn hệ thống tài chính của dự án, mọi thao tác phê duyệt, thẩm định (Review / Approval) đối với Bảng lương tại các cấp: HR Manager, Finance Manager (FM) và Tổng Giám đốc (GM) bắt buộc phải được xác thực và đóng dấu bằng Chứng thư số (Digital Signature).
<!-- DOCX_P0145 -->
Hệ thống hỗ trợ tích hợp chữ ký số nội bộ (Internal CA) hoặc chứng thư số công cộng được cấp phép bởi Bộ Thông tin & Truyền thông (Government-licensed Public CA).
<!-- DOCX_P0146 -->
Ngay khi ký số thành công, file bảng lương tổng hợp và các lệnh chi ngân sách sẽ được niêm phong mật mã (Cryptographically Sealed), chống chối bỏ (Non-repudiation) và ngăn chặn mọi hành vi can thiệp trái phép vào cơ sở dữ liệu.
<!-- DOCX_P0147 -->
## Phân quyền mức trường (Field-level Security) & Cơ chế ủy quyền (Delegation Restriction)
<!-- DOCX_P0148 -->
Dữ liệu tiền lương là thông tin tối mật của tổ chức. Hệ thống HRM tuân thủ nghiêm ngặt chính sách bảo mật kế thừa từ tài liệu M04 và EAP Platform:
<!-- DOCX_P0149 -->
Ràng buộc cứng khi Ủy quyền (Delegation Security Restriction):
<!-- DOCX_P0150 -->
Khi một Quản lý (Line Manager, HR Manager...) thực hiện ủy quyền (Delegation) trên EAP cho cấp dưới duyệt thay công việc trong thời gian vắng mặt, người nhận ủy quyền được phép duyệt đơn Leave, OT, Travel thay cho sếp.
<!-- DOCX_P0151 -->
Hệ thống HRM bắt buộc phải CHẶN HOÀN TOÀN, KHÔNG CHO PHÉP người được ủy quyền truy cập vào bất kỳ màn hình nào thuộc phân hệ M05, cũng như giấu hoàn toàn các cột Lương (Salary), Phụ cấp (Allowance), Thưởng (Bonus) của các nhân sự khác.
<!-- DOCX_P0152 -->
Kiểm soát phân quyền theo vai trò (RBAC):
<!-- DOCX_P0153 -->
Nhân viên thông thường chỉ được xem duy nhất Phiếu lương cá nhân (My Payslip) của chính mình.
<!-- DOCX_P0154 -->
Line Manager thông thường không được xem bảng lương chi tiết của nhân viên cấp dưới (trừ trường hợp được phân quyền riêng bằng văn bản).
<!-- DOCX_P0155 -->
Chỉ có Chuyên viên Lương (Payroll Specialist), HR Manager và Ban Giám đốc/Kế toán trưởng mới có quyền truy cập bảng tổng hợp lương toàn công ty.
<!-- DOCX_P0156 -->
Nhật ký kiểm toán (Audit Trail): Mọi hành động mở xem bảng lương, xuất file Excel, chạy tính toán, sửa đổi phụ cấp hay nộp duyệt đều được ghi vết chi tiết (User ID, IP, Timestamp, Action, Old Value, New Value).
<!-- DOCX_P0157 -->
# M05.01 — QUẢN LÝ LƯƠNG CƠ BẢN, PHỤ CẤP & ĐIỀU CHỈNH
<!-- DOCX_P0158 -->
## Mục đích
<!-- DOCX_P0159 -->
Sub-module M05.01 quản lý việc thiết lập, theo dõi và lưu trữ toàn bộ hồ sơ thu nhập cố định và biến động của nhân viên:
<!-- DOCX_P0160 -->
Lương cơ bản (Base Salary Records): Quản lý mức lương cơ bản (tiền USD hoặc VND), theo dõi lịch sử điều chỉnh lương theo ngày hiệu lực (Effective Date), tỷ lệ tăng lương (% Increase) gắn liền với quyết định nhân sự.
<!-- DOCX_P0161 -->
Phụ cấp định kỳ & Thường xuyên (Allowance Management): Quản lý các khoản phụ cấp hàng tháng với 3 phương thức chi trả: Bằng tiền mặt cố định (Cash), Theo tỷ lệ % lương (% Salary) hoặc Theo hệ số (Coefficient); thiết lập tính chịu thuế TNCN (PIT) hay miễn thuế.
<!-- DOCX_P0162 -->
Cơ chế tính truy lĩnh/truy thu (Payback Calculation): Tự động tính toán số tiền chênh lệch lương/phụ cấp khi có quyết định ban hành muộn hoặc áp dụng hiệu lực hồi tố (Retroactive Effective Date) vào kỳ lương hiện tại.
<!-- DOCX_P0163 -->
Điều chỉnh lương phát sinh (Salary Adjustments): Kê khai các khoản phát sinh cộng thêm (Add) hoặc khấu trừ (Subtract) trực tiếp vào kỳ lương chỉ định (ví dụ: bồi thường thiết bị, phạt vi phạm, hoàn ứng, thanh toán đồng phục).
<!-- DOCX_P0164 -->
## Actors
<!-- DOCX_P0165 -->
Nhân viên, Chuyên viên Lương (Payroll Specialist), HR Manager, Phân hệ Hồ sơ Nhân sự (M02) và Bảng tính lương (M05.04) — xem Mục 2.1.
<!-- DOCX_P0166 -->
## Sơ đồ quy trình (Workflow Diagram)
<!-- DOCX_P0167 -->
![Embedded DOCX image image2.png](assets-v1/image2.png)
<!-- DOCX_P0168 -->
Quản lý Lương cơ bản, Phụ cấp & Điều chỉnh hồi tố
<!-- DOCX_P0169 -->
## Quy trình cập nhật & Hiệu lực (Effective-dated Management)
<!-- DOCX_P0170 -->
Mọi bản ghi Lương cơ bản và Phụ cấp đều được quản lý theo mốc thời gian chặt chẽ (Effective Date và End Date).
<!-- DOCX_P0171 -->
Hệ thống bảo toàn 100% dữ liệu lịch sử; tuyệt đối không ghi đè lên bản ghi cũ. Khi có mức lương/phụ cấp mới, bản ghi cũ được đóng mốc End Date tự động (bằng Effective Date mới - 1 ngày).
<!-- DOCX_P0172 -->
Nguyên tắc không tự động sửa bảng lương đã khóa: Mọi thay đổi về hồ sơ lương trong quá khứ không làm thay đổi trực tiếp số liệu của các bảng lương đã khóa (Sealed/Locked Payroll). Thay vào đó, chênh lệch được tổng hợp đưa vào mục Payback / Adjustment của kỳ lương mở tiếp theo.
<!-- DOCX_P0173 -->
## Use Cases chi tiết
<!-- DOCX_P0174 -->
Danh sách Use Cases
<!-- DOCX_TABLE_003 -->
| STT | Mã Use Case | Tên Use Case | Màn hình / Giao diện hiển thị |
| --- | --- | --- | --- |
| 1 | UC-SAL-01 | Thiết lập & Điều chỉnh Lương cơ bản (Base Salary Records) | Màn hình Quản lý Lương cơ bản (Base Salary Records) |
| 2 | UC-SAL-02 | Khai báo & Cấu hình Phụ cấp nhân viên (Allowance Detail) | Màn hình Chi tiết Phụ cấp (Allowance Detail) |
| 3 | UC-SAL-03 | Tra cứu danh sách phụ cấp toàn công ty | Màn hình Danh sách Phụ cấp (Allowance List) |
| 4 | UC-SAL-04 | Kê khai điều chỉnh lương phát sinh (Salary Adjust Detail) | Màn hình Điều chỉnh Lương (Salary Adjust Detail) |
| 5 | UC-SAL-05 | Tra cứu danh sách điều chỉnh lương | Màn hình Danh sách Điều chỉnh (Salary Adjust List) |
| 6 | UC-SAL-06 | Tự động tính toán truy lĩnh/truy thu (Payback Engine) | Hệ thống — Xử lý tự động ngầm |
| 7 | UC-SAL-07 | Xuất báo cáo lịch sử biến động thu nhập | Màn hình Tra cứu & Xuất báo cáo Excel |
<!-- DOCX_P0175 -->
### Thiết lập & Điều chỉnh Lương cơ bản (Base Salary Records)
<!-- DOCX_P0176 -->
Giải thích: Cho phép Chuyên viên Lương tạo mới hoặc cập nhật mức lương cơ bản của nhân viên khi tuyển dụng, chuyển ngạch, tăng lương định kỳ hoặc thăng chức. Hệ thống tự động tính toán số tiền chênh lệch và tỷ lệ tăng trưởng.
<!-- DOCX_P0177 -->
Mô tả:
<!-- DOCX_P0178 -->
Actor: Chuyên viên Lương (Payroll Specialist).
<!-- DOCX_P0179 -->
Trigger: Khi nhân viên mới vào làm, hoặc khi có Quyết định tăng lương/thăng chức được phê duyệt.
<!-- DOCX_P0180 -->
Điều kiện trước: Hồ sơ nhân viên đã tồn tại trên M02 ở trạng thái Active.
<!-- DOCX_P0181 -->
Luồng chính:
<!-- DOCX_P0182 -->
Người dùng tìm kiếm và chọn nhân viên (qua Emp ID, Tên, Phòng ban).
<!-- DOCX_P0183 -->
Hệ thống tải thông tin nhân sự và hiển thị mức lương cơ bản hiện tại (Current Salary).
<!-- DOCX_P0184 -->
Người dùng nhập Ngày hiệu lực (Effective Date).
<!-- DOCX_P0185 -->
Người dùng nhập Mức lương mới (New Salary) hoặc nhập Tỷ lệ tăng (Increase %).
<!-- DOCX_P0186 -->
Hệ thống tự động tính toán trường còn lại:
<!-- DOCX_P0187 -->
Increase (%)=New Salary-Current SalaryCurrent Salary×100
<!-- DOCX_P0188 -->
Người dùng chọn loại tiền tệ (USD hoặc VND), nhập số Quyết định, ngày ký và ghi chú (Note).
<!-- DOCX_P0189 -->
Bấm Save để lưu bản ghi.
<!-- DOCX_P0190 -->
Điều kiện sau: Bản ghi lương mới được lưu vào sổ cái lịch sử lương; hệ thống đóng mốc thời gian của bản ghi cũ.
<!-- DOCX_P0191 -->
Ngoại lệ: Mức lương mới ≤0 hoặc Ngày hiệu lực để trống → Báo lỗi validation và chặn lưu.
<!-- DOCX_TABLE_004 -->
| STT | Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả & Ràng buộc nghiệp vụ |
| --- | --- | --- | --- | --- |
| 1 | Employee Selector | Search/Dropdown | Có | Chọn nhân viên cần thao tác (hiển thị Emp ID, Tên, Dept, Chức vụ). |
| 2 | Current Salary | Currency | Hiển thị | Mức lương cơ bản đang áp dụng hiện tại (Read-only). |
| 3 | Currency | Dropdown | Có | Đơn vị tiền tệ (USD hoặc VND). |
| 4 | Effective Date | DatePicker | Có | Ngày bắt đầu áp dụng mức lương mới. |
| 5 | End Date | DatePicker | Không | Ngày hết hiệu lực (để trống nếu áp dụng vô thời hạn). |
| 6 | Increase (%) | Decimal (2) | Tùy chọn | Tỷ lệ phần trăm tăng lương so với mức hiện tại. |
| 7 | New Salary | Currency | Có | Mức lương cơ bản mới sau điều chỉnh. |
| 8 | Decision No / Sign Date | Textbox / Date | Tùy chọn | Số quyết định nâng lương và ngày ký ban hành. |
| 9 | Note | Textarea (500) | Không | Ghi chú lý do tăng lương (Thử việc, Thăng chức, Hàng năm...). |
| 10 | History Grid | Data Grid | Hiển thị | Bảng hiển thị các mốc lương trong quá khứ kèm % tăng và ghi chú. |
<!-- DOCX_P0192 -->
Workflow: Lưu trực tiếp bởi HR / Kế toán lương (dựa trên Quyết định đã có thẩm quyền ký).
<!-- DOCX_P0193 -->
Ràng buộc chính: Mọi sự thay đổi lương trước ngày 20 hàng tháng sẽ được áp dụng cho kỳ lương của tháng đó; thay đổi từ ngày 21 trở đi áp dụng vào kỳ sau kèm tính bù nếu có hiệu lực hồi tố.
<!-- DOCX_P0194 -->
### Khai báo & Cấu hình Phụ cấp nhân viên (Allowance Detail)
<!-- DOCX_P0195 -->
Giải thích: Cung cấp giao diện thiết lập các khoản phụ cấp hàng tháng gắn cho từng cá nhân (Phụ cấp xăng xe, điện thoại, chức vụ, ăn trưa, chứng chỉ...).
<!-- DOCX_P0196 -->
Mô tả:
<!-- DOCX_P0197 -->
Actor: Chuyên viên Lương (Payroll Specialist).
<!-- DOCX_P0198 -->
Luồng chính:
<!-- DOCX_P0199 -->
Chọn nhân viên cần gán phụ cấp.
<!-- DOCX_P0200 -->
Chọn Loại phụ cấp (Allowance Type).
<!-- DOCX_P0201 -->
Chọn Phương thức tính (Method): Tiền mặt cố định (Cash), Phần trăm theo lương (% Salary) hoặc Hệ số (Coefficient).
<!-- DOCX_P0202 -->
Nhập giá trị phụ cấp (Amount / Value).
<!-- DOCX_P0203 -->
Thiết lập khoảng thời gian: Từ tháng (From Month) đến tháng (To Month). Nếu để trống To Month, phụ cấp tự động gia hạn chi trả hàng tháng.
<!-- DOCX_P0204 -->
Thiết lập cờ chính sách: Có chịu thuế TNCN không (PIT Checked)? Có trả chung vào bảng lương không (Pay to Salary Checked)?
<!-- DOCX_P0205 -->
Bấm Save để cập nhật danh mục phụ cấp của nhân viên.
<!-- DOCX_P0206 -->
Fields
<!-- DOCX_TABLE_005 -->
| STT | Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả & Ràng buộc nghiệp vụ |
| --- | --- | --- | --- | --- |
| 1 | Emp ID / Name | Reference | Có | Mã định danh và họ tên nhân viên. |
| 2 | Allowance Type | Dropdown | Có | Danh mục loại phụ cấp (Mobile, Transport, Duty, Housing, Meal...). |
| 3 | Payment Method | Radio Group | Có | Cash (Số tiền cố định), % Salary (% Lương cơ bản), Coefficient (Hệ số). |
| 4 | Amount / Rate | Decimal / Currency | Có | Giá trị phụ cấp tương ứng với phương thức đã chọn. |
| 5 | From Month | MonthPicker (MM/YYYY) | Có | Tháng bắt đầu được hưởng phụ cấp. |
| 6 | To Month | MonthPicker (MM/YYYY) | Không | Tháng kết thúc (để trống = chi trả liên tục hàng tháng). |
| 7 | Is Taxable (PIT) | Checkbox | Có | Đánh dấu khoản phụ cấp có tính vào thu nhập chịu thuế TNCN hay không. |
| 8 | Pay to Payroll | Checkbox | Có | Mặc định tích chọn (Chi trả gộp vào phiếu lương hàng tháng). |
| 9 | Effective Date | DatePicker | Có | Ngày quyết định bắt đầu có hiệu lực tính tiền. |
| 10 | Sign Date | DatePicker | Có | Ngày ký văn bản phê duyệt phụ cấp. |
| 11 | Note | Textbox | Không | Ghi chú văn bản hoặc mục đích cấp phụ cấp. |
<!-- DOCX_P0207 -->
Ràng buộc chính:
<!-- DOCX_P0208 -->
Nếu chọn phương thức % Salary, số tiền phụ cấp thực nhận hàng tháng tự động biến thiên theo mức lương cơ bản của kỳ đó.
<!-- DOCX_P0209 -->
Nếu ngày ký (Sign Date) trễ hơn ngày bắt đầu hiệu lực (Effective Date), hệ thống tự động kích hoạt tính năng tính bù tiền phụ cấp (Payback).
<!-- DOCX_P0210 -->
### Tra cứu danh sách phụ cấp toàn công ty
<!-- DOCX_P0211 -->
Giải thích: Cho phép Chuyên viên Lương tra cứu, lọc và xem toàn bộ các khoản phụ cấp đang chi trả cho nhân viên trên toàn công ty theo nhiều tiêu chí. Kết quả hiển thị trên lưới dữ liệu hỗ trợ công tác đối soát trước khi chạy bảng lương và kiểm tra tính hợp lệ của dữ liệu phụ cấp, đồng thời xuất Excel phục vụ lưu trữ và kiểm toán.
<!-- DOCX_P0212 -->
Mô tả:
<!-- DOCX_P0213 -->
Actor: Chuyên viên Lương (Payroll Specialist), HR Manager.
<!-- DOCX_P0214 -->
Trigger: Cần kiểm tra, đối soát danh sách phụ cấp của một nhóm nhân viên hoặc toàn công ty trước kỳ lương, hoặc khi có yêu cầu báo cáo từ quản lý.
<!-- DOCX_P0215 -->
Điều kiện trước: Người dùng đã đăng nhập và được phân quyền truy cập màn hình phụ cấp.
<!-- DOCX_P0216 -->
Luồng chính:
<!-- DOCX_P0217 -->
Người dùng mở màn hình Danh sách Phụ cấp (Allowance List).
<!-- DOCX_P0218 -->
Nhập/Chọn các điều kiện lọc: Emp ID, Họ tên, Company (HL/HV), Corp, Department, Section, Trạng thái (Active/Termination/All), Loại phụ cấp, Từ tháng – Đến tháng.
<!-- DOCX_P0219 -->
Bấm Search — hệ thống truy vấn phía server và hiển thị kết quả lên lưới dữ liệu.
<!-- DOCX_P0220 -->
Lưới hiển thị các cột: Seq, Emp ID, Họ tên, Từ tháng, Đến tháng, Loại phụ cấp, Phương thức tính, Số tiền, Đơn vị, Trả vào lương (To PR), Chịu thuế (PIT).
<!-- DOCX_P0221 -->
Người dùng bấm chọn một dòng để xem chi tiết phụ cấp của nhân viên (chế độ read-only nếu không có quyền sửa).
<!-- DOCX_P0222 -->
Bấm Export Excel để kết xuất danh sách đang lọc; hệ thống ghi log kiểm toán thao tác export.
<!-- DOCX_P0223 -->
Điều kiện sau: Kết quả tra cứu hiển thị đúng điều kiện lọc; file Excel được sinh thành công; log export được ghi đầy đủ.
<!-- DOCX_P0224 -->
Ngoại lệ: Không có dữ liệu khớp điều kiện lọc → thông báo danh sách rỗng. Người dùng không đủ quyền → hệ thống chặn truy cập và ghi log.
<!-- DOCX_P0225 -->
Workflow: Không cần duyệt — chức năng tra cứu, chỉ xem và xuất.
<!-- DOCX_P0226 -->
Ràng buộc chính: Chỉ HR/Chuyên viên Lương được truy cập; dữ liệu phụ cấp của kỳ lương đã khóa sổ chỉ được xem, không sửa trực tiếp; mọi lượt export đều ghi audit.
<!-- DOCX_P0227 -->
Fields — Màn hình Danh sách Phụ cấp (Allowance List):
<!-- DOCX_TABLE_006 -->
| STT | Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả & Ràng buộc nghiệp vụ |
| --- | --- | --- | --- | --- |
| 1 | Emp ID | Textbox | Không | Lọc theo mã nhân viên |
| 2 | Full Name | Textbox | Không | Lọc theo họ tên nhân viên |
| 3 | Company | Dropdown | Không | Hoang Long / Hoan Vu / All |
| 4 | Corp | Dropdown | Không | Lọc theo tập đoàn (nếu áp dụng) |
| 5 | Department / Section | Dropdown | Không | Lọc theo phòng ban và bộ phận |
| 6 | Status | Dropdown | Không | Active / Termination / All |
| 7 | Allowance Type | Dropdown | Không | Danh mục loại phụ cấp từ M05.01 |
| 8 | From Month – To Month | MonthPicker | Không | Khoảng tháng hiệu lực của phụ cấp |
| 9 | Grid Output | Data Grid | Hiển thị | Seq, Emp ID, Full Name, From, To, Allowance type, Method, Amount, Units, To PR, PIT |
| 10 | Export Excel | Button | Thao tác | Kết xuất danh sách đang lọc; ghi audit |
| 11 | Xem chi tiết | Row click | Thao tác | Mở bản ghi phụ cấp (read-only theo quyền) |
<!-- DOCX_P0228 -->
### Kê khai điều chỉnh lương phát sinh (Salary Adjust Detail)
<!-- DOCX_P0229 -->
Giải thích: Nhập các khoản phát sinh đột xuất trong kỳ không thuộc lương hay phụ cấp cố định, bao gồm các khoản cộng thêm hoặc khấu trừ trực tiếp.
<!-- DOCX_P0230 -->
Mô tả:
<!-- DOCX_P0231 -->
Actor: Chuyên viên Lương (Payroll Specialist).
<!-- DOCX_P0232 -->
Luồng chính:
<!-- DOCX_P0233 -->
Chọn nhân viên phát sinh điều chỉnh.
<!-- DOCX_P0234 -->
Chọn hình thức điều chỉnh: Cộng vào lương (Add) hoặc Khấu trừ vào lương (Subtract).
<!-- DOCX_P0235 -->
Chọn Kỳ tính lương áp dụng (PR Month).
<!-- DOCX_P0236 -->
Chọn Loại điều chỉnh (Adjustment Type): Bồi thường tài sản, Khấu trừ đồng phục, Hoàn tạm ứng, Thưởng dự án nội bộ, Phạt thẻ an toàn...
<!-- DOCX_P0237 -->
Nhập số tiền (Amount) và ghi chú giải trình (Notes bắt buộc).
<!-- DOCX_P0238 -->
Thiết lập cờ chịu thuế (PIT Pay Checked): Xác định khoản cộng có tính thuế hoặc khoản trừ có được giảm trừ thu nhập chịu thuế hay không.
<!-- DOCX_P0239 -->
Lưu dữ liệu; số tiền tự động cập nhật vào cột Adjustment trên bảng lương kỳ tương ứng.
<!-- DOCX_P0240 -->
Fields
<!-- DOCX_TABLE_007 -->
| STT | Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả & Ràng buộc nghiệp vụ |
| --- | --- | --- | --- | --- |
| 1 | Emp ID / Name | Reference | Có | Thông tin nhân viên phát sinh điều chỉnh. |
| 2 | Action Type | Radio Group | Có | Add (Cộng thêm vào lương) hoặc Subtract (Khấu trừ khỏi lương). |
| 3 | Adjustment Type | Dropdown | Có | Danh mục loại điều chỉnh do HR cấu hình. |
| 4 | Amount | Currency | Có | Số tiền điều chỉnh (> 0). |
| 5 | Payroll Month | MonthPicker (MM/YYYY) | Có | Kỳ lương áp dụng khoản điều chỉnh này. |
| 6 | PIT Subject | Checkbox | Có | Đánh dấu có chịu thuế TNCN hay không. |
| 7 | Notes | Textarea (500) | Có | Diễn giải chi tiết lý do điều chỉnh để hiển thị trên Payslip. |
| 8 | Supporting Doc | File Upload | Tùy chọn | Đính kèm biên bản vi phạm / phiếu thu / tờ trình duyệt. |
<!-- DOCX_P0241 -->
### Tra cứu danh sách điều chỉnh lương
<!-- DOCX_P0242 -->
Giải thích: Cho phép Chuyên viên Lương tra cứu, lọc và xem toàn bộ các khoản điều chỉnh cộng/trừ phát sinh trên bảng lương theo từng kỳ, phục vụ đối soát số liệu trước khi khóa sổ và hỗ trợ truy vết nhanh khi có khiếu nại về lương.
<!-- DOCX_P0243 -->
Mô tả:
<!-- DOCX_P0244 -->
Actor: Chuyên viên Lương (Payroll Specialist), HR Manager.
<!-- DOCX_P0245 -->
Trigger: Cần rà soát các khoản điều chỉnh của kỳ lương hiện tại hoặc kiểm tra lịch sử điều chỉnh của một nhân viên cụ thể.
<!-- DOCX_P0246 -->
Điều kiện trước: Đã có dữ liệu điều chỉnh được khai báo qua UC-SAL-04; người dùng có quyền truy cập màn hình.
<!-- DOCX_P0247 -->
Luồng chính:
<!-- DOCX_P0248 -->
Người dùng mở màn hình Danh sách Điều chỉnh Lương.
<!-- DOCX_P0249 -->
Nhập/Chọn điều kiện lọc: Emp ID, Họ tên, Company, Corp, Department, Section, Hình thức (Add/Subtract), Loại điều chỉnh, Kỳ lương áp dụng (PR Month).
<!-- DOCX_P0250 -->
Bấm Search — hệ thống hiển thị kết quả lên lưới dữ liệu.
<!-- DOCX_P0251 -->
Lưới hiển thị: Seq, Emp ID, Họ tên, PR Month, Loại điều chỉnh, Add/Subtract, Số tiền, Chịu thuế (PIT), Ghi chú.
<!-- DOCX_P0252 -->
Người dùng chọn một dòng để xem chi tiết khoản điều chỉnh.
<!-- DOCX_P0253 -->
Bấm Export Excel để kết xuất danh sách đang lọc; ghi log export.
<!-- DOCX_P0254 -->
Điều kiện sau: Danh sách điều chỉnh hiển thị đúng điều kiện lọc; file Excel được sinh và log được ghi.
<!-- DOCX_P0255 -->
Ngoại lệ: Không có dữ liệu khớp điều kiện → thông báo rỗng. Thiếu quyền → chặn truy cập và ghi log.
<!-- DOCX_P0256 -->
Fields — Màn hình Danh sách Điều chỉnh Lương (Salary Adjust List):
<!-- DOCX_TABLE_008 -->
| STT | Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả & Ràng buộc nghiệp vụ |
| --- | --- | --- | --- | --- |
| 1 | Emp ID / Full Name | Textbox | Không | Lọc theo mã hoặc họ tên nhân viên |
| 2 | Company / Corp | Dropdown | Không | Lọc theo công ty và tập đoàn |
| 3 | Department / Section | Dropdown | Không | Lọc theo phòng ban, bộ phận |
| 4 | Add / Subtract | Dropdown | Không | Lọc theo hình thức cộng hoặc trừ |
| 5 | Adjustment Type | Dropdown | Không | Danh mục loại điều chỉnh từ Settings M05.01 |
| 6 | PR Month | MonthPicker | Không | Kỳ lương áp dụng khoản điều chỉnh |
| 7 | Grid Output | Data Grid | Hiển thị | Seq, Emp ID, Full Name, PR Month, Adjustment type, Add/Subtract, Amount, PIT, Note |
| 8 | Export Excel | Button | Thao tác | Kết xuất danh sách đang lọc; ghi audit |
<!-- DOCX_P0257 -->
Workflow: Không cần duyệt — chức năng tra cứu.
<!-- DOCX_P0258 -->
Ràng buộc chính: Khoản điều chỉnh thuộc kỳ lương đã khóa sổ chỉ được xem; mọi lượt export đều ghi audit.
<!-- DOCX_P0259 -->
### Tự động tính toán truy lĩnh/truy thu (Payback Engine)
<!-- DOCX_P0260 -->
Giải thích: Xử lý tự động bài toán chênh lệch thu nhập khi có quyết định nâng lương hoặc thay đổi định mức phụ cấp hồi tố về các tháng trong quá khứ.
<!-- DOCX_P0261 -->
Mô tả:
<!-- DOCX_P0262 -->
Actor: Hệ thống (Tự động chạy ngầm).
<!-- DOCX_P0263 -->
Trigger: Khi tạo kỳ lương mới hoặc khi nạp bản ghi Lương/Phụ cấp có Effective Month < Current PR Month.
<!-- DOCX_P0264 -->
Luồng chính:
<!-- DOCX_P0265 -->
Hệ thống quét các bản ghi Lương cơ bản và Phụ cấp có ngày hiệu lực phát sinh trong quá khứ nhưng ngày ký thuộc kỳ hiện tại.
<!-- DOCX_P0266 -->
Xác định danh sách các tháng cũ bị ảnh hưởng (M1,M2,…,Mk).
<!-- DOCX_P0267 -->
Với từng tháng cũ, hệ thống tính toán mức chênh lệch:
<!-- DOCX_P0268 -->
ΔAmount=Mức mới-Mức cũ đã chi trả
<!-- DOCX_P0269 -->
Xác định thuế TNCN phát sinh theo quy tắc doanh nghiệp:
<!-- DOCX_P0270 -->
Đối với Phụ cấp tăng hồi tố: Công ty chịu phần thuế tăng do phụ cấp hồi tố và chi trả vào tháng hiện tại.
<!-- DOCX_P0271 -->
Đối với Lương cơ bản tăng hồi tố: Nhân viên chịu phần thuế tăng tương ứng với mức lương truy lĩnh.
<!-- DOCX_P0272 -->
Tổng hợp toàn bộ số tiền chênh lệch ròng của các tháng cũ và đẩy tự động vào cột Payback / Adjustment của kỳ lương hiện tại.
<!-- DOCX_P0273 -->
Tạo bảng kê chi tiết bóc tách truy lĩnh từng tháng đính kèm phiếu lương của nhân viên.
<!-- DOCX_P0274 -->
Ràng buộc chính: Không bao giờ mở lại hoặc sửa đổi sổ cái các tháng cũ; toàn bộ số liệu điều chỉnh thể hiện bằng bút toán bù trừ tại kỳ hiện tại.
<!-- DOCX_P0275 -->
### Xuất báo cáo lịch sử biến động thu nhập
<!-- DOCX_P0276 -->
Giải thích: Cho phép xuất báo cáo lịch sử biến động thu nhập (lương cơ bản, phụ cấp, thưởng) của từng nhân viên hoặc toàn công ty theo khoảng thời gian, phục vụ đối soát nội bộ, kiểm toán độc lập và giải quyết khiếu nại của nhân viên.
<!-- DOCX_P0277 -->
Mô tả:
<!-- DOCX_P0278 -->
Actor: Chuyên viên Lương (Payroll Specialist), HR Manager, Kế toán trưởng.
<!-- DOCX_P0279 -->
Trigger: Có yêu cầu báo cáo lịch sử lương: kiểm toán định kỳ, khiếu nại nhân viên hoặc báo cáo quản trị.
<!-- DOCX_P0280 -->
Điều kiện trước: Dữ liệu lịch sử lương/phụ cấp/thưởng đã được lưu đầy đủ trên sổ cái; người dùng có quyền xuất báo cáo.
<!-- DOCX_P0281 -->
Luồng chính:
<!-- DOCX_P0282 -->
Người dùng mở màn hình Tra cứu & Xuất báo cáo biến động thu nhập.
<!-- DOCX_P0283 -->
Chọn loại báo cáo: Lịch sử Lương / Phụ cấp / Thưởng / Tổng hợp thu nhập.
<!-- DOCX_P0284 -->
Chọn phạm vi: một nhân viên hoặc toàn công ty; khoảng thời gian; phòng ban; công ty HL/HV.
<!-- DOCX_P0285 -->
Bấm Generate — hệ thống truy vấn dữ liệu lịch sử và hiển thị lưới kết quả.
<!-- DOCX_P0286 -->
Người dùng kiểm tra kết quả và chọn định dạng Excel hoặc PDF.
<!-- DOCX_P0287 -->
Bấm Export — file được sinh; hệ thống ghi log người xuất, thời điểm và phạm vi.
<!-- DOCX_P0288 -->
Điều kiện sau: Báo cáo được sinh đúng phạm vi yêu cầu; log kiểm toán được ghi đầy đủ.
<!-- DOCX_P0289 -->
Ngoại lệ: Dữ liệu lịch sử bị thiếu → cảnh báo phạm vi dữ liệu chưa đầy đủ. Khối lượng dữ liệu lớn → hệ thống chạy job nền và thông báo khi hoàn tất.
<!-- DOCX_P0290 -->
Fields — Màn hình Tra cứu & Xuất báo cáo biến động thu nhập:
<!-- DOCX_TABLE_009 -->
| STT | Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả & Ràng buộc nghiệp vụ |
| --- | --- | --- | --- | --- |
| 1 | Report Type | Dropdown | Có | Lịch sử Lương / Phụ cấp / Thưởng / Tổng hợp |
| 2 | Scope | Radio Group | Có | Một nhân viên hoặc toàn công ty |
| 3 | Emp ID / Name | Search | Theo phạm vi | Bắt buộc khi chọn phạm vi cá nhân |
| 4 | From Date – To Date | DatePicker | Có | Khoảng thời gian tra cứu |
| 5 | Department / Company | Dropdown | Không | Lọc theo phòng ban và công ty HL/HV |
| 6 | Grid Output | Data Grid | Hiển thị | Lịch sử các mốc thay đổi kèm ngày hiệu lực và % tăng |
| 7 | Export Excel / PDF | Button | Thao tác | Kết xuất báo cáo; ghi audit |
<!-- DOCX_P0291 -->
Workflow: Không cần duyệt — chức năng xuất báo cáo.
<!-- DOCX_P0292 -->
Ràng buộc chính: Báo cáo chứa dữ liệu nhạy cảm — chỉ người được phân quyền mới xuất; dữ liệu hiển thị theo snapshot đã chốt, không theo dữ liệu master hiện tại.
<!-- DOCX_P0293 -->
## Business Rules
<!-- DOCX_TABLE_010 -->
| Tên Quy tắc | Chi tiết Quy tắc Nghiệp vụ Chuẩn hóa |
| --- | --- |
| Mốc ngày tính lương (Salary Milestone) | Mốc tính lương hàng tháng được căn cứ vào ngày 20 hàng tháng. Các biến động nhân sự (tăng lương, ký mới) phát sinh sau ngày 20 sẽ được tính dồn vào kỳ kế tiếp. |
| Mốc đóng BHXH (SI Milestone) | Mốc chốt số liệu đóng BHXH là ngày 15 hàng tháng. Nếu hợp đồng lao động ký trước ngày 15, tính trọn tháng BHXH; ký sau ngày 15 chuyển đóng vào tháng sau. |
| Quy tắc tính Payback phụ cấp | Phụ cấp tăng hồi tố: Hệ thống tính chênh lệch từng tháng và cộng dồn vào kỳ hiện tại. Khoản thuế TNCN tăng do phụ cấp hồi tố do Công ty chi trả. |
| Quy tắc tính Payback lương | Lương tăng hồi tố: Chênh lệch lương cộng vào kỳ hiện tại. Khoản thuế TNCN tăng do lương tăng do Nhân viên chi trả (tính gộp vào thu nhập chịu thuế kỳ này). |
| Nhân viên thôi việc (Termination) | Nhân viên thôi việc vẫn nằm trên bảng lương của tháng thôi việc; lương được tính theo tỷ lệ số ngày làm việc thực tế căn cứ theo Timesheet Snapshot. |
| Thời gian thử việc (Probation) | Nhân viên thử việc vẫn được tính lương bình thường nhưng không trích đóng BHXH - BHYT - BHTN trong 2 tháng thử việc đầu tiên. |
<!-- DOCX_P0294 -->
## Ma trận Email thông báo
<!-- DOCX_TABLE_011 -->
| Sự kiện | To | CC |
| --- | --- | --- |
| Ban hành mốc Lương mới | Nhân viên được điều chỉnh | HR Manager, Chuyên viên Lương |
| Gán khoản Phụ cấp mới | Nhân viên liên quan | Chuyên viên Lương, Line Manager |
| Phát sinh khoản Khấu trừ/Cộng lương | Nhân viên liên quan | Chuyên viên Lương, kế toán trưởng |
<!-- DOCX_P0295 -->
## Báo cáo phân hệ
<!-- DOCX_P0296 -->
Lịch sử Lương cá nhân (Employee Salary History Report): Tra cứu toàn bộ các đợt tăng lương, ngày hiệu lực, % tăng và số quyết định của từng nhân sự.
<!-- DOCX_P0297 -->
Báo cáo Tổng hợp Phụ cấp toàn công ty (Allowance Summary Report): Danh sách các loại phụ cấp đang chi trả, phân loại chịu thuế/miễn thuế, lọc theo phòng ban và công ty (HL/HV).
<!-- DOCX_P0298 -->
Bảng kê Chi tiết Truy lĩnh / Truy thu (Payback Reconciliation Report): Báo cáo bóc tách chi tiết số tiền chênh lệch từng tháng cũ của các quyết định hồi tố.
<!-- DOCX_P0299 -->
## Thiết lập
<!-- DOCX_P0300 -->
Danh mục Loại phụ cấp (Allowance Master Catalog): HR Admin thiết lập mã, tên, phương thức tính mặc định và cờ chịu thuế TNCN.
<!-- DOCX_P0301 -->
Danh mục Loại điều chỉnh (Adjustment Types Catalog): Thiết lập danh mục các khoản phạt, bồi thường, hoàn ứng cho phép sử dụng trên hệ thống.
<!-- DOCX_P0302 -->
# M05.02 — QUẢN LÝ TIỀN THƯỞNG
<!-- DOCX_P0303 -->
## Mục đích
<!-- DOCX_P0304 -->
Sub-module M05.02 quản lý việc tính toán, thẩm định và chi trả các chế độ tiền thưởng trong năm cho nhân viên:
<!-- DOCX_P0305 -->
Lương tháng 13 (13th Month Salary): Đối với nhân viên Ký hợp đồng trực tiếp (Direct Hire), tiền thưởng tháng 13 được chia làm 2 đợt chi trả trong năm (Đợt 1 vào Bảng lương Tháng 1 và Đợt 2 vào Bảng lương Tháng 8). Tính toán tỷ lệ hưởng theo số tháng làm việc thực tế (Prorated).
<!-- DOCX_P0306 -->
Thưởng hiệu suất năm (Performance Bonus): Chi trả định kỳ mỗi năm 1 lần căn cứ vào kết quả đánh giá xếp loại cuối năm (Loại A, B, C, D, E) và thâm niên công tác (Seniority); tính trên thu nhập ròng Net Take Home.
<!-- DOCX_P0307 -->
Thưởng đặc biệt / Đột xuất (Special Bonus): Chi trả các khoản thưởng đột xuất theo dự án, thành tích đặc biệt với 3 phương thức: Tiền mặt, % Lương hoặc Hệ số; hỗ trợ tính toán theo cơ chế Net (Công ty nộp thuế) hoặc Gross (Nhân viên nộp thuế).
<!-- DOCX_P0308 -->
## Actors
<!-- DOCX_P0309 -->
Nhân viên, Chuyên viên Lương (Payroll Specialist), HR Manager, Finance Manager và Tổng Giám đốc (GM) — xem Mục 2.1.
<!-- DOCX_P0310 -->
## Sơ đồ quy trình (Workflow Diagram)
<!-- DOCX_P0311 -->
Quản lý Tiền thưởng
![Embedded DOCX image image3.png](assets-v1/image3.png)
<!-- DOCX_P0312 -->
## Quy trình xét thưởng & Duyệt chi
<!-- DOCX_P0313 -->
Lương tháng 13: Tự động tính toán khi Chuyên viên Lương khởi tạo Bảng lương Tháng 1 hoặc Tháng 8. Hệ thống quét ngày vào làm việc của nhân sự để xác định số tháng tính thưởng.
<!-- DOCX_P0314 -->
Thưởng hiệu suất (Performance Bonus): Thực hiện sau khi kỳ đánh giá hiệu suất năm hoàn tất. Phòng Nhân sự thiết lập bảng tỷ lệ thưởng theo từng loại xếp loại (A, B, C, D, E) và trình Tổng Giám đốc (GM) phê duyệt trước khi tính toán.
<!-- DOCX_P0315 -->
Thưởng đặc biệt (Special Bonus): Đơn vị đề xuất gửi danh sách khen thưởng kèm tờ trình; GM ký duyệt mới được phép nạp vào hệ thống để chi trả gộp vào kỳ lương tương ứng.
<!-- DOCX_P0316 -->
## Use Cases chi tiết
<!-- DOCX_P0317 -->
Danh sách Use Cases
<!-- DOCX_TABLE_012 -->
| STT | Mã Use Case | Tên Use Case | Màn hình / Giao diện hiển thị |
| --- | --- | --- | --- |
| 1 | UC-BON-01 | Tính toán & Quản lý Thưởng tháng 13 | Màn hình Thưởng tháng 13 (13th Salary) |
| 2 | UC-BON-02 | Tính toán Thưởng hiệu suất năm (Performance Bonus) | Màn hình Thưởng hiệu suất (Performance Bonus) |
| 3 | UC-BON-03 | Khai báo Thưởng đột xuất (Special Bonus Detail) | Màn hình Chi tiết Thưởng đột xuất (Detail of Bonus) |
| 4 | UC-BON-04 | Tra cứu danh sách thưởng toàn công ty | Màn hình Danh sách Thưởng (List of Bonus) |
| 5 | UC-BON-05 | Cấu hình Bảng tỷ lệ thưởng hiệu suất (A-E) | Màn hình Cấu hình Thưởng (Bonus Settings) |
| 6 | UC-BON-06 | Kết xuất dữ liệu thưởng sang Bảng tính lương | Hệ thống — Tự động đồng bộ sang M05.04 |
<!-- DOCX_P0318 -->
### Tính toán & Quản lý Thưởng tháng 13 (13th Salary Management)
<!-- DOCX_P0319 -->
Giải thích: Hệ thống tự động tính toán số tiền thưởng tháng 13 cho nhân viên Ký hợp đồng trực tiếp (National Direct Hire) theo 2 đợt trong năm (Tháng 1 và Tháng 8), căn cứ vào mức lương cơ bản gộp (Gross Basic Salary) và số tháng làm việc thực tế trong chu kỳ.
<!-- DOCX_P0320 -->
 Mô tả:
<!-- DOCX_P0321 -->
Actor: Chuyên viên Lương (Payroll Specialist).
<!-- DOCX_P0322 -->
Trigger: Khi lập bảng lương Tháng 1 hoặc Tháng 8 hàng năm.
<!-- DOCX_P0323 -->
Điều kiện trước: Nhân viên có hợp đồng lao động chính thức; mức lương cơ bản của kỳ đã được xác định.
<!-- DOCX_P0324 -->
Luồng chính:
<!-- DOCX_P0325 -->
Người dùng mở màn hình 13th Salary, chọn Năm tài chính và chọn Kỳ thưởng (Period: Jan hoặc Aug).
<!-- DOCX_P0326 -->
Người dùng bấm Calculate.
<!-- DOCX_P0327 -->
Hệ thống quét toàn bộ danh sách nhân viên Direct Hire còn hiệu lực làm việc:
<!-- DOCX_P0328 -->
Quy tắc Đợt 1 (Tháng 1): Dành cho nhân sự làm việc trước ngày 31/01. Mức thưởng tối đa = 50% mức lương cơ bản gộp.
<!-- DOCX_P0329 -->
Quy tắc Đợt 2 (Tháng 8): Dành cho nhân sự làm việc trước ngày 31/08. Mức thưởng tối đa = 50% mức lương cơ bản gộp.
<!-- DOCX_P0330 -->
Tính theo tỷ lệ làm việc (Proration): Nếu nhân viên không làm trọn vẹn cả năm, mức thưởng được chia theo tỷ lệ số tháng làm việc thực tế:
<!-- DOCX_P0331 -->
Bonus Amount=Gross Basic Salary2×Số tháng làm việc thực tế trong kỳ6 (hoặc 12)
<!-- DOCX_P0332 -->
Hệ thống hiển thị kết quả tính toán lên lưới dữ liệu (Grid).
<!-- DOCX_P0333 -->
Người dùng rà soát, có thể nhập ghi chú hoặc điều chỉnh số tiền nếu có ngoại lệ phê duyệt riêng.
<!-- DOCX_P0334 -->
Bấm Save để đóng băng dữ liệu thưởng tháng 13. Số tiền này tự động hiển thị trên cột 13th Bonus của bảng lương Tháng 1 và Tháng 8 (nằm ngay sau cột Allowance).
<!-- DOCX_TABLE_013 -->
| STT | Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả & Ràng buộc nghiệp vụ |
| --- | --- | --- | --- | --- |
| 1 | Year | Dropdown (YYYY) | Có | Năm tài chính tính thưởng. |
| 2 | Bonus Period | Radio Group | Có | Period 1 (Jan) hoặc Period 2 (Aug). |
| 3 | Filter Company | Dropdown | Tùy chọn | Lọc theo Hoang Long, Hoan Vu hoặc All. |
| 4 | Grid Kết quả tính | Data Grid | Hiển thị | Danh sách nhân viên và kết quả tính thưởng. |
| 5 | -- Emp ID / Full Name | Reference | Hiển thị | Mã nhân viên và họ tên. |
| 6 | -- Department / Division | Text | Hiển thị | Phòng ban công tác. |
| 7 | -- Start Date | Date | Hiển thị | Ngày bắt đầu làm việc chính thức. |
| 8 | -- Sum of Months | Decimal (1) | Tự tính | Số tháng làm việc tính thưởng trong chu kỳ. |
| 9 | -- Base Salary | Currency | Hiển thị | Mức lương cơ bản dùng làm căn cứ tính. |
| 10 | -- Amount | Currency | Có thể sửa | Số tiền thưởng tháng 13 được nhận. |
| 11 | -- Note | Textbox | Tùy chọn | Ghi chú điều chỉnh / lý do prorate. |
| 12 | Actions Buttons | Buttons | Thao tác | . |
<!-- DOCX_P0335 -->
### Tính toán Thưởng hiệu suất năm (Performance Bonus)
<!-- DOCX_P0336 -->
Giải thích: Cho phép tính tiền thưởng đánh giá hoàn thành nhiệm vụ hàng năm căn cứ trên xếp loại cuối năm (A, B, C, D, E) và thu nhập ròng thực tế (Net Take Home).
<!-- DOCX_P0337 -->
Mô tả:
<!-- DOCX_P0338 -->
Actor: Chuyên viên Lương (Payroll Specialist).
<!-- DOCX_P0339 -->
Trigger: Khi có kết quả xếp loại đánh giá KPI năm từ phân hệ M02.06.
<!-- DOCX_P0340 -->

<!-- DOCX_P0341 -->
Luồng chính:
<!-- DOCX_P0342 -->
Chọn Tháng chi thưởng (Bonus Month: MM/YYYY).
<!-- DOCX_P0343 -->
Hệ thống tải danh sách nhân viên và tự động map Xếp loại đánh giá (Performance Type: A, B, C, D, E).
<!-- DOCX_P0344 -->
Hệ thống tự động gán Tỷ lệ thưởng (% Bonus) tương ứng với Type theo cấu hình Master List:
<!-- DOCX_P0345 -->
Loại A: Mặc định 100% (hoặc tỷ lệ HR cấu hình).
<!-- DOCX_P0346 -->
Ghi chú — cần khách hàng xác nhận: Bảng % thưởng hiệu suất theo loại A/B/C/D/E đang để trống — cần con số mặc định cụ thể từ khách hàng.
<!-- DOCX_P0347 -->
Loại B, C, D, E: Tỷ lệ giảm dần theo chính sách. (Cho phép HR điều chỉnh % Bonus trực tiếp trên bảng nếu được phê duyệt).
<!-- DOCX_P0348 -->
Hệ thống kiểm tra số tháng thâm niên trong năm (Seniority Months). Nếu chưa đủ 12 tháng làm việc, hệ thống tự động tính thưởng theo tỷ lệ thời gian:
<!-- DOCX_P0349 -->
Bonus Amount=Net Take Home Base×%Bonus×Thâm niên (tháng)12
<!-- DOCX_P0350 -->
Người dùng kiểm tra tổng tiền và bấm Save.
<!-- DOCX_TABLE_014 -->
| STT | Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả & Ràng buộc nghiệp vụ |
| --- | --- | --- | --- | --- |
| 1 | Bonus Month | MonthPicker (MM/YYYY) | Có | Tháng xuất chi tiền thưởng hiệu suất. |
| 2 | Grid Thưởng KPI | Data Grid | Hiển thị | Bảng chi tiết tính thưởng toàn công ty. |
| 3 | -- Emp ID / Full Name | Reference | Hiển thị | Thông tin nhân viên. |
| 4 | -- Department | Text | Hiển thị | Phòng ban. |
| 5 | -- Start Date | Date | Hiển thị | Ngày vào làm việc. |
| 6 | -- Performance Type | Dropdown (A, B, C, D, E) | Có | Xếp loại KPI (tự động load từ M02, cho phép sửa). |
| 7 | -- % Bonus | Percent | Có thể sửa | Tỷ lệ % thưởng theo xếp loại. |
| 8 | -- Net Take Home | Currency | Hiển thị | Mức thu nhập ròng cơ sở dùng để tính thưởng. |
| 9 | -- Seniority (Months) | Integer | Có thể sửa | Số tháng làm việc thực tế trong năm tài chính. |
| 10 | -- Bonus Amount | Currency | Tự tính | Số tiền thưởng hiệu suất thực nhận. |
<!-- DOCX_P0351 -->
### Khai báo Thưởng đột xuất (Detail of Bonus)
<!-- DOCX_P0352 -->
Giải thích: Khai báo các khoản thưởng dự án, thưởng an toàn giàn khoan, thưởng sáng kiến kỹ thuật cho từng cá nhân hoặc nhóm.
<!-- DOCX_P0353 -->
Mô tả:
<!-- DOCX_P0354 -->
Actor: Chuyên viên Lương (Payroll Specialist).
<!-- DOCX_P0355 -->
Luồng chính:
<!-- DOCX_P0356 -->
Chọn nhân viên được khen thưởng.
<!-- DOCX_P0357 -->
Chọn Loại thưởng (Bonus Type).
<!-- DOCX_P0358 -->
Chọn Phương thức thanh toán (Method: Cash / % Salary / Coefficient).
<!-- DOCX_P0359 -->
Nhập giá trị thưởng (Amount).
<!-- DOCX_P0360 -->
Chọn hình thức đóng thuế: Net (Công ty trả thuế thay) hoặc Gross (Nhân viên tự nộp thuế khấu trừ từ tiền thưởng).
<!-- DOCX_P0361 -->
Chọn Kỳ lương chi trả (PR Month) và Tháng tham chiếu (Ref Month).
<!-- DOCX_P0362 -->
Tích chọn cờ chịu thuế (PIT Checked) và cờ chi trả vào bảng lương (Pay to Salary Checked).
<!-- DOCX_P0363 -->
Bấm Save để lưu bản ghi.
<!-- DOCX_TABLE_015 -->
| STT | Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả & Ràng buộc nghiệp vụ |
| --- | --- | --- | --- | --- |
| 1 | Emp ID / Name | Reference | Có | Thông tin nhân sự được nhận thưởng. |
| 2 | Bonus Type | Dropdown | Có | Loại thưởng đột xuất, ví dụ: Project, Safety, Innovation,... |
| 3 | Payment Method | Radio Group | Có | Phương thức xác định giá trị thưởng: Cash (Tiền mặt), % Salary (% Lương), Coefficient (Hệ số). |
| 4 | Tax Treatment | Radio Group | Có | Cách xử lý thuế: Net (Công ty chịu/trả thuế thay) hoặc Gross (Nhân viên chịu thuế). |
| 5 | Amount | Currency | Có | Giá trị thưởng; phải > 0. Ý nghĩa giá trị phụ thuộc vào Payment Method. |
| 6 | Ref Month | MonthPicker (MM/YYYY) | Tùy chọn | Tháng ghi nhận thành tích hoặc phát sinh sự kiện được thưởng. |
| 7 | PR Month | MonthPicker (MM/YYYY) | Có | Kỳ lương thực hiện chi trả khoản thưởng. |
| 8 | PIT Subject | Checkbox | Có | Xác định khoản thưởng có thuộc đối tượng chịu thuế TNCN hay không. |
| 9 | Pay to Salary | Checkbox | Có | Xác định khoản thưởng có được chi trả/gộp vào phiếu lương hàng tháng hay không. |
| 10 | Remarks | Textarea (500) | Có | Trích lục quyết định khen thưởng hoặc lý do thưởng; tối đa 500 ký tự. |
<!-- DOCX_P0364 -->
### Tra cứu danh sách thưởng toàn công ty
<!-- DOCX_P0365 -->
Giải thích: Cho phép tra cứu, lọc và xem toàn bộ các khoản thưởng (thưởng tháng 13, thưởng hiệu suất, thưởng đột xuất) theo nhiều điều kiện, đối soát số liệu trước khi đẩy vào bảng lương và xuất Excel phục vụ lưu trữ, kiểm toán.
<!-- DOCX_P0366 -->
Mô tả:
<!-- DOCX_P0367 -->
Actor: Chuyên viên Lương (Payroll Specialist), Kế toán trưởng.
<!-- DOCX_P0368 -->
Trigger: Cần đối soát danh sách thưởng của kỳ hoặc kiểm tra lịch sử thưởng của nhân viên.
<!-- DOCX_P0369 -->
Điều kiện trước: Dữ liệu thưởng đã được khai báo qua UC-BON-01/02/03; người dùng có quyền truy cập.
<!-- DOCX_P0370 -->
Luồng chính:
<!-- DOCX_P0371 -->
Người dùng mở màn hình Danh sách Thưởng.
<!-- DOCX_P0372 -->
Nhập/Chọn điều kiện lọc: Emp ID, Họ tên, Company, Corp, Department, Section, Trạng thái, Từ ngày – Đến ngày, Loại thưởng, PR Month.
<!-- DOCX_P0373 -->
Bấm Search — hệ thống hiển thị kết quả lên lưới dữ liệu.
<!-- DOCX_P0374 -->
Lưới hiển thị: Seq, Ngày, Emp ID, Họ tên, Loại thưởng, Tháng tham chiếu (Ref Month), PR Month, Số tiền.
<!-- DOCX_P0375 -->
Người dùng chọn một dòng để xem chi tiết khoản thưởng.
<!-- DOCX_P0376 -->
Bấm Export Excel để kết xuất danh sách đang lọc; ghi log export.
<!-- DOCX_P0377 -->
Điều kiện sau: Kết quả tra cứu đúng điều kiện lọc; file Excel được sinh thành công.
<!-- DOCX_P0378 -->
Ngoại lệ: Không có dữ liệu → thông báo rỗng. Thiếu quyền → chặn truy cập.
<!-- DOCX_P0379 -->
Fields — Màn hình Danh sách Thưởng (List of Bonus):
<!-- DOCX_TABLE_016 -->
| STT | Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả & Ràng buộc nghiệp vụ |
| --- | --- | --- | --- | --- |
| 1 | Emp ID / Full Name | Textbox | Không | Lọc theo mã hoặc họ tên |
| 2 | Company / Corp | Dropdown | Không | Lọc theo công ty và tập đoàn |
| 3 | Department / Section | Dropdown | Không | Lọc theo phòng ban, bộ phận |
| 4 | Status | Dropdown | Không | Trạng thái nhân sự (Active/Termination/All) |
| 5 | From Date – To Date | DatePicker | Không | Khoảng ngày phát sinh thưởng |
| 6 | Bonus Type | Dropdown | Không | 13th / Performance / Special |
| 7 | PR Month | MonthPicker | Không | Kỳ lương chi trả khoản thưởng |
| 8 | Grid Output | Data Grid | Hiển thị | Seq, Date, Emp ID, Full Name, Bonus Type, Ref Month, PR Month, Amount |
| 9 | Export Excel | Button | Thao tác | Kết xuất danh sách đang lọc; ghi audit |
<!-- DOCX_P0380 -->
Workflow: Không cần duyệt — chức năng tra cứu.
<!-- DOCX_P0381 -->
Ràng buộc chính: Khoản thưởng đã đẩy vào bảng lương khóa sổ chỉ được xem; mọi lượt export đều ghi audit.
<!-- DOCX_P0382 -->
### Cấu hình bảng tỷ lệ thưởng hiệu suất (A–E)
<!-- DOCX_P0383 -->
Giải thích: Cho phép HR Manager thiết lập tỷ lệ % thưởng mặc định tương ứng với từng loại xếp loại A/B/C/D/E, có hiệu lực theo thời gian. Bảng cấu hình được quản lý theo phiên bản và ghi đầy đủ audit để đảm bảo truy vết khi thay đổi chính sách.
<!-- DOCX_P0384 -->
Mô tả:
<!-- DOCX_P0385 -->
Actor: HR Manager.
<!-- DOCX_P0386 -->
Trigger: Đầu năm tài chính hoặc khi có thay đổi chính sách thưởng hiệu suất.
<!-- DOCX_P0387 -->
Điều kiện trước: Danh mục xếp loại A–E đã có; HR Manager có quyền cấu hình thưởng.
<!-- DOCX_P0388 -->
Luồng chính:
<!-- DOCX_P0389 -->
Người dùng mở màn hình Cấu hình Thưởng (Bonus Settings).
<!-- DOCX_P0390 -->
Chọn năm tài chính áp dụng.
<!-- DOCX_P0391 -->
Nhập % Bonus cho từng loại A, B, C, D, E (hệ thống cảnh báo nếu giá trị bất thường: âm hoặc vượt 100%).
<!-- DOCX_P0392 -->
Nhập ngày hiệu lực và ghi chú thay đổi chính sách.
<!-- DOCX_P0393 -->
Bấm Save — hệ thống tạo phiên bản cấu hình mới và đóng hiệu lực phiên bản cũ.
<!-- DOCX_P0394 -->
Hệ thống ghi audit: người cấu hình, thời điểm, giá trị cũ và giá trị mới.
<!-- DOCX_P0395 -->
Điều kiện sau: Phiên bản cấu hình mới sẵn sàng áp dụng cho các đợt tính thưởng tiếp theo.
<!-- DOCX_P0396 -->
Ngoại lệ: Giá trị % không hợp lệ → chặn lưu và hiển thị lỗi từng dòng. Kỳ thưởng đang tính → cảnh báo cấu hình mới không ảnh hưởng kỳ đang chạy.
<!-- DOCX_P0397 -->
Fields — Màn hình Cấu hình Thưởng (Bonus Settings):
<!-- DOCX_TABLE_017 -->
| STT | Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả & Ràng buộc nghiệp vụ |
| --- | --- | --- | --- | --- |
| 1 | Year | Dropdown (YYYY) | Có | Năm tài chính áp dụng bảng tỷ lệ |
| 2 | Performance Type | Dropdown | Có | A, B, C, D, E |
| 3 | % Bonus | Percent | Có | Tỷ lệ % thưởng tương ứng từng loại |
| 4 | Effective Date | DatePicker | Có | Ngày bắt đầu áp dụng phiên bản cấu hình |
| 5 | Version | Số | Tự động | Tăng tự động mỗi lần lưu cấu hình mới |
| 6 | Note | Textbox | Không | Ghi chú thay đổi chính sách |
| 7 | Audit | Data Grid | Hiển thị | Người cấu hình, thời điểm, giá trị cũ/mới |
<!-- DOCX_P0398 -->
Ghi chú — cần khách hàng xác nhận: Cần khách cung cấp giá trị % thưởng cụ thể cho từng loại A/B/C/D/E (hiện đang để trống trong tài liệu).
<!-- DOCX_P0399 -->
Workflow: Không cần duyệt — cấu hình trực tiếp bởi HR Manager, có audit.
<!-- DOCX_P0400 -->
Ràng buộc chính: Kỳ thưởng đã tính dùng snapshot cấu hình tại thời điểm tính, không bị thay đổi theo phiên bản cấu hình sau này.
<!-- DOCX_P0401 -->
### Kết xuất dữ liệu thưởng sang bảng tính lương
<!-- DOCX_P0402 -->
Giải thích: Tự động đẩy các khoản thưởng đã duyệt (thưởng tháng 13, thưởng hiệu suất, thưởng đột xuất) vào cột thưởng tương ứng của bảng lương kỳ đã chỉ định (PR Month), đối chiếu tổng trước và sau khi đẩy để đảm bảo không sai lệch số liệu.
<!-- DOCX_P0403 -->
Mô tả:
<!-- DOCX_P0404 -->
Actor: Hệ thống (job nền); Chuyên viên Lương theo dõi kết quả đối soát.
<!-- DOCX_P0405 -->
Trigger: Khi bảng lương của PR Month được khởi tạo (UC-PRG-01) hoặc khi HR bấm đồng bộ dữ liệu thưởng.
<!-- DOCX_P0406 -->
Điều kiện trước: Khoản thưởng ở trạng thái đã phê duyệt; bảng lương kỳ ở trạng thái Draft.
<!-- DOCX_P0407 -->
Luồng chính:
<!-- DOCX_P0408 -->
Hệ thống quét danh sách thưởng đã duyệt có PR Month = kỳ lương hiện tại.
<!-- DOCX_P0409 -->
Kiểm tra bảng lương của kỳ chưa bị khóa sổ (Lock).
<!-- DOCX_P0410 -->
Đẩy số tiền thưởng vào cột Bonus / 13th Bonus của từng nhân viên.
<!-- DOCX_P0411 -->
Đối chiếu tổng số tiền đã đẩy với tổng danh sách thưởng.
<!-- DOCX_P0412 -->
Ghi log đối soát và thông báo kết quả cho Chuyên viên Lương.
<!-- DOCX_P0413 -->
Điều kiện sau: Dữ liệu thưởng có mặt trên bảng lương kỳ, sẵn sàng cho bước Calculate.
<!-- DOCX_P0414 -->
Ngoại lệ: Bảng lương đã Lock → không đẩy, cảnh báo cần mở khóa có phê duyệt. Chênh lệch tổng sau đối soát → dừng job và báo lỗi cho HR.
<!-- DOCX_P0415 -->
Workflow: Không cần duyệt — job tự động, có đối soát và log.
<!-- DOCX_P0416 -->
Ràng buộc chính: Chỉ đẩy khi bảng lương ở trạng thái Draft; mọi lần đẩy đều ghi log; số liệu đẩy giữ snapshot của khoản thưởng đã duyệt.
<!-- DOCX_P0417 -->
## Business Rules (M05.02)
<!-- DOCX_TABLE_018 -->
| Tên Quy tắc | Chi tiết Quy tắc Nghiệp vụ Chuẩn hóa |
| --- | --- |
| Chia đợt Thưởng tháng 13 | Tiền thưởng tháng 13 chia làm 2 đợt bằng nhau (50% vào kỳ lương Tháng 1 và 50% vào kỳ lương Tháng 8). Nhân viên vào làm sau đợt 1 sẽ được tính dồn phần thiếu vào đợt 2; nhân viên vào làm sau đợt 2 được tính prorate bảo lưu sang đợt 1 năm kế tiếp. |
| Quy tắc Thưởng Net vs. Gross | Thưởng theo cơ chế Gross: Tiền thưởng được cộng vào thu nhập chịu thuế; nhân viên tự khấu trừ tiền thuế phát sinh. Thưởng theo cơ chế Net: Số tiền nhân viên nhận đúng bằng số tiền thưởng công bố; hệ thống tự động Gross-up khoản thuế TNCN phát sinh và tính vào chi phí công ty chi trả. |
| Chu kỳ Thưởng hiệu suất | Thưởng hiệu suất (Performance Bonus) áp dụng nguyên tắc duy nhất 1 lần cho 1 năm tài chính (1 bonus for 1 year). Mức thưởng tính trên cơ sở thu nhập ròng Net Take Home. |
| Quyết toán thuế cho Tiền thưởng | Toàn bộ các khoản tiền thưởng (tháng 13, hiệu suất, thưởng nóng) chi trả trong năm dương lịch đều được cộng dồn vào Tổng thu nhập chịu thuế khi thực hiện Quyết toán thuế TNCN cuối năm (Year-end Tax Finalization). |
<!-- DOCX_P0418 -->
## Ma trận Email thông báo (M05.02)
<!-- DOCX_TABLE_019 -->
| Sự kiện phát sinh | Người nhận (To) | Người nhận (CC) |
| --- | --- | --- |
| Công bố Danh sách Thưởng tháng 13 | Toàn thể nhân viên đủ điều kiện | HR Manager, Ban Giám đốc |
| Thông báo Thưởng hiệu suất năm | Từng cá nhân nhân viên | Line Manager trực tiếp, HR |
| Phê duyệt Thưởng đột xuất | Nhân viên được thưởng | Kế toán trưởng, HR Specialist |
<!-- DOCX_P0420 -->
## Báo cáo phân hệ (M05.02)
<!-- DOCX_P0421 -->
Báo cáo Thưởng tháng 13 toàn công ty (13th Month Salary Distribution Report): Tổng hợp số tháng làm việc, mức lương cơ sở, số tiền thưởng đợt 1, đợt 2 và thuế TNCN khấu trừ.
<!-- DOCX_P0422 -->
Báo cáo Thưởng hiệu suất theo Xếp loại (Performance Bonus Summary by Grade): Báo cáo phân tích quỹ thưởng theo từng loại A/B/C/D/E, phân bổ theo từng phòng ban và pháp nhân (HL/HV).
<!-- DOCX_P0423 -->
Danh sách Thưởng đột xuất trong năm (Special Bonus Audit Report): Thống kê các khoản thưởng đột xuất theo quyết định, người phê duyệt và trạng thái chịu thuế.
<!-- DOCX_P0424 -->
## Thiết lập (Settings - M05.02)
<!-- DOCX_P0425 -->
Bảng cấu hình Tỷ lệ thưởng KPI (Performance Matrix Setting): Thiết lập tỷ lệ % thưởng mặc định ứng với từng loại xếp loại A, B, C, D, E.
<!-- DOCX_P0426 -->
Danh mục Loại thưởng đột xuất (Bonus Master Catalog): Định nghĩa danh sách các loại thưởng đặc biệt và chính sách thuế mặc định.
<!-- DOCX_P0427 -->
## Phụ thuộc (Dependencies - M05.01 & M05.02)
<!-- DOCX_P0428 -->
Phân hệ Hồ sơ Nhân sự (M02): Tiếp nhận thông tin nhân sự, loại hợp đồng (Direct Hire / Secondee / Expat), ngày vào làm, quá trình thâm niên và kết quả đánh giá KPI.
<!-- DOCX_P0429 -->
Nền tảng EAP & Approval (M01): Sử dụng dịch vụ thông báo email và chính sách chặn bảo mật đối với tài khoản nhận ủy quyền (Delegation).
<!-- DOCX_P0430 -->
Bảng tính lương hàng tháng (M05.04): Đóng vai trò là đầu vào (Input) trực tiếp cho việc tính Gross/Net và thuế TNCN kỳ lương.
<!-- DOCX_P0431 -->
# M05.03 — QUẢN LÝ TỶ GIÁ & THAM SỐ TÍNH LƯƠNG (EXCHANGE RATE & PAYROLL PARAMETERS)
<!-- DOCX_P0432 -->
## Mục đích
<!-- DOCX_P0433 -->
Quản lý tập trung các tham số nền tảng và tỷ giá hối đoái phục vụ việc tính toán lương, phụ cấp, trần bảo hiểm và nghĩa vụ thuế thu nhập cá nhân (TNCN):
<!-- DOCX_P0434 -->
Tỷ giá hối đoái hiệu lực (Effective Exchange Rate): Thiết lập và lưu trữ lịch sử tỷ giá USD/VND theo ngày hiệu lực (Effective Date). Tỷ giá có hiệu lực mới nhất tại ngày cuối cùng của kỳ tính lương sẽ được sử dụng làm căn cứ quy đổi lương cơ bản, phụ cấp và các khoản thu nhập ngoại tệ.
<!-- DOCX_P0435 -->
Tham số ngày công chuẩn (Standard Working Days): Cấu hình số ngày công chuẩn trong tháng (mặc định 22 ngày công chuẩn, tương đương 176 giờ), hỗ trợ hiệu chỉnh theo lịch làm việc thực tế của từng tháng.
<!-- DOCX_P0436 -->
Tham số Bảo hiểm Xã hội, Y tế & Thất nghiệp: Quản lý trần đóng BHXH/BHYT tối đa (Trần BHXH mặc định theo quy định hiện hành) và tỷ giá quy đổi đóng bảo hiểm riêng (Rate_SI).
<!-- DOCX_P0437 -->
Tham số Giảm trừ gia cảnh & Biểu thuế lũy tiến: Lưu trữ mức giảm trừ bản thân (11,000,000 VND/tháng) và giảm trừ người phụ thuộc đủ điều kiện (4,400,000 VND/người/tháng) theo dữ liệu thẩm định từ M02.
<!-- DOCX_P0438 -->
## Actors
<!-- DOCX_P0439 -->
Chuyên viên Lương (Payroll Specialist), Cán bộ Tài chính (Finance PIC), Trưởng phòng Tài chính (Finance Manager) và Trưởng phòng Nhân sự (HR Manager) — xem Mục 2.1.
<!-- DOCX_P0440 -->
## Sơ đồ quy trình (Workflow Diagram)
<!-- DOCX_P0441 -->
[Finance PIC / HR nhập Tỷ giá / Tham số mới]
<!-- DOCX_P0442 -->
│
<!-- DOCX_P0443 -->
▼
<!-- DOCX_P0444 -->
[Thiết lập Effective Date & Trần bảo hiểm / Ngày công]
<!-- DOCX_P0445 -->
│
<!-- DOCX_P0446 -->
▼
<!-- DOCX_P0447 -->
[Kiểm tra tính hợp lệ & Lưu vết lịch sử (Audit Trail)]
<!-- DOCX_P0448 -->
│
<!-- DOCX_P0449 -->
▼
<!-- DOCX_P0450 -->
[Phê duyệt áp dụng: Finance Manager (FM) Approve]
<!-- DOCX_P0451 -->
│
<!-- DOCX_P0452 -->
▼
<!-- DOCX_P0453 -->
[Tự động kích hoạt làm cơ sở quy đổi cho Bảng lương M05.04]
<!-- DOCX_P0454 -->
## Quy trình cập nhật & Hiệu lực tham số
<!-- DOCX_P0455 -->
Mọi tham số (tỷ giá, mức trần, ngày công) bắt buộc phải gắn mốc thời gian áp dụng (Effective Date).
<!-- DOCX_P0456 -->
Không cho phép chỉnh sửa đè (overwrite) giá trị trong quá khứ đã được sử dụng bởi các bảng lương đã khóa sổ (Locked/Verified). Thay đổi tham số giữa kỳ sẽ sinh ra một phiên bản tham số mới (Versioned Parameters).
<!-- DOCX_P0457 -->
## Use Cases chi tiết
<!-- DOCX_P0458 -->
Danh sách Use Cases
<!-- DOCX_TABLE_020 -->
| STT | Mã Use Case | Tên Use Case | Màn hình / Giao diện hiển thị |
| --- | --- | --- | --- |
| 1 | UC-PAR-01 | Cập nhật & Quản lý Tỷ giá hối đoái | Màn hình Quản lý Tỷ giá (Exchange Rate Management) |
| 2 | UC-PAR-02 | Thiết lập Tham số tính lương & Ngày công chuẩn | Màn hình Cấu hình Tham số Lương (PR Parameters Setting) |
| 3 | UC-PAR-03 | Tra cứu lịch sử biến động tỷ giá và trần chính sách | Màn hình Tra cứu Tham số & Lịch sử Tỷ giá |
<!-- DOCX_P0459 -->
### Cập nhật & Quản lý Tỷ giá hối đoái (Exchange Rate Management)
<!-- DOCX_P0460 -->
Giải thích: Cung cấp chức năng cho phép cán bộ Tài chính hoặc Nhân sự nhập tỷ giá hối đoái USD/VND khi có biến động thị trường hoặc công bố tỷ giá từ ngân hàng giao dịch.
<!-- DOCX_P0461 -->
Mô tả:
<!-- DOCX_P0462 -->
Actor: Finance PIC / HR Personnel.
<!-- DOCX_P0463 -->
Trigger: Khi có thông báo tỷ giá mới từ ngân hàng hoặc định kỳ cuối tháng trước khi chạy bảng lương.
<!-- DOCX_P0464 -->
Điều kiện trước: Người dùng được cấp quyền cấu hình tài chính/lương.
<!-- DOCX_P0465 -->
Luồng chính:
<!-- DOCX_P0466 -->
Người dùng mở màn hình Quản lý Tỷ giá.
<!-- DOCX_P0467 -->
Chọn cặp tiền tệ: USD → VND.
<!-- DOCX_P0468 -->
Nhập Tỷ giá quy đổi chung (Exchange Rate) và Ngày bắt đầu hiệu lực (Effective Date).
<!-- DOCX_P0469 -->
Nhập Tỷ giá hối đoái áp dụng riêng cho đóng Bảo hiểm (Rate_SI) nếu có quy định chuyên biệt.
<!-- DOCX_P0470 -->
Nhập ghi chú nguồn tỷ giá (Ngân hàng Vietcombank, Thông báo số...).
<!-- DOCX_P0471 -->
Bấm Save.
<!-- DOCX_P0472 -->
Điều kiện sau: Tỷ giá mới được lưu vào sổ cái tỷ giá; bảng lương kỳ mở sẽ tự động nạp tỷ giá này.
<!-- DOCX_P0473 -->
Ngoại lệ: Tỷ giá ≤0 → Báo lỗi và chặn lưu.
<!-- DOCX_TABLE_021 -->
| STT | Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả & Ràng buộc nghiệp vụ |
| --- | --- | --- | --- | --- |
| 1 | Currency Pair | Dropdown | Có | Cặp tiền tệ áp dụng; mặc định USD / VND. |
| 2 | Effective Date | DatePicker | Có | Ngày bắt đầu áp dụng tỷ giá. |
| 3 | Exchange Rate | Decimal (2) | Có | Tỷ giá quy đổi ngoại tệ sang VND, ví dụ 26,192.00 VND/USD. Giá trị phải > 0. |
| 4 | Rate_SI | Decimal (2) | Có | Tỷ giá sử dụng để quy đổi/xác định mức trần BHXH đối với thu nhập ngoại tệ. Giá trị phải > 0. |
| 5 | Source / Reference | Textbox | Có | Nguồn hoặc căn cứ công bố tỷ giá, ví dụ: VCB, VIB, Ngân hàng Nhà nước. |
| 6 | Remarks | Textbox | Tùy chọn | Ghi chú hoặc căn cứ văn bản liên quan đến việc áp dụng tỷ giá. |
<!-- DOCX_P0474 -->
### Thiết lập Tham số tính lương & Ngày công chuẩn (PR Parameters Setting)
<!-- DOCX_P0475 -->
Giải thích: Cấu hình các hằng số toán học dùng trong các công thức tính lương của kỳ.
<!-- DOCX_P0476 -->
Mô tả:
<!-- DOCX_P0477 -->
Actor: HR Administrator / Payroll Specialist.
<!-- DOCX_P0478 -->
Luồng chính:
<!-- DOCX_P0479 -->
Chọn Năm/Tháng kỳ lương cần cấu hình.
<!-- DOCX_P0480 -->
Nhập số Ngày công chuẩn (Standard Working Days) của tháng (mặc định 22 ngày). Hệ thống tự động tính số giờ công chuẩn của tháng:
<!-- DOCX_P0481 -->
Standard Working Hours=Standard Working Days×8 (mặc định 176 giờ)
<!-- DOCX_P0482 -->
Cập nhật Mức lương tối đa đóng BHXH/BHYT (Mức trần BHXH - Tran) theo quy định hiện hành.
<!-- DOCX_P0483 -->
Cập nhật tỷ lệ đóng Bảo hiểm bắt buộc:
<!-- DOCX_P0484 -->
Phần người lao động trích đóng: BHXH 8%, BHYT 1.5%, BHTN 1%.
<!-- DOCX_P0485 -->
Phần doanh nghiệp trích nộp: BHXH 17.5%, BHYT 3%, BHTN 1%.
<!-- DOCX_P0486 -->
Kinh phí Công đoàn (Trade Union): 2% quỹ lương đóng BHXH do công ty chi trả.
<!-- DOCX_P0487 -->
Lưu thiết lập để các công thức tính toán tự động nạp dữ liệu.
<!-- DOCX_P0488 -->
### Tra cứu lịch sử tỷ giá và trần chính sách
<!-- DOCX_P0489 -->
Giải thích: Cho phép xem lịch sử biến động của tỷ giá hối đoái, tỷ giá bảo hiểm (Rate_SI), trần BHXH và ngày công chuẩn theo thời gian hiệu lực; đồng thời đối chiếu xem từng kỳ lương đã áp dụng phiên bản tham số nào, phục vụ kiểm toán và giải trình khi có chênh lệch.
<!-- DOCX_P0490 -->
Mô tả:
<!-- DOCX_P0491 -->
Actor: Chuyên viên Lương (Payroll Specialist), Finance PIC.
<!-- DOCX_P0492 -->
Trigger: Cần đối chiếu tỷ giá/trần đã áp dụng cho một kỳ lương đã chốt hoặc kiểm tra lịch sử thay đổi tham số.
<!-- DOCX_P0493 -->
Điều kiện trước: Dữ liệu tham số có hiệu lực đã được lưu theo phiên bản qua UC-PAR-01/02.
<!-- DOCX_P0494 -->
Luồng chính:
<!-- DOCX_P0495 -->
Người dùng mở màn hình Tra cứu Tham số & Lịch sử Tỷ giá.
<!-- DOCX_P0496 -->
Chọn loại tham số: Tỷ giá USD/VND, Rate_SI, Trần BHXH, Ngày công chuẩn.
<!-- DOCX_P0497 -->
Chọn khoảng thời gian tra cứu.
<!-- DOCX_P0498 -->
Hệ thống hiển thị timeline các phiên bản kèm ngày hiệu lực, người nhập và nguồn tham chiếu.
<!-- DOCX_P0499 -->
Người dùng chọn một kỳ lương — hệ thống hiển thị phiên bản tham số đã áp dụng cho kỳ đó.
<!-- DOCX_P0500 -->
Bấm Xuất báo cáo đối chiếu để lưu hồ sơ kiểm toán.
<!-- DOCX_P0501 -->
Điều kiện sau: Thông tin tra cứu hiển thị đầy đủ theo dòng thời gian; báo cáo đối chiếu được xuất.
<!-- DOCX_P0502 -->
Ngoại lệ: Tham số chưa có lịch sử → hiển thị rỗng. Kỳ lương chưa chốt → hiển thị tham số hiệu lực mới nhất.
<!-- DOCX_P0503 -->
Fields — Màn hình Tra cứu Tham số & Lịch sử Tỷ giá:
<!-- DOCX_TABLE_022 -->
| STT | Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả & Ràng buộc nghiệp vụ |
| --- | --- | --- | --- | --- |
| 1 | Parameter Type | Dropdown | Có | Tỷ giá / Rate_SI / Trần BHXH / Ngày công chuẩn |
| 2 | From Date – To Date | DatePicker | Có | Khoảng thời gian tra cứu lịch sử |
| 3 | Timeline Grid | Data Grid | Hiển thị | Version, Effective Date, Value, Người nhập, Nguồn |
| 4 | Payroll Period | Dropdown | Không | Chọn kỳ lương để xem tham số đã áp dụng |
| 5 | Export | Button | Thao tác | Xuất báo cáo đối chiếu; ghi audit |
<!-- DOCX_P0504 -->
Workflow: Không cần duyệt — chức năng tra cứu.
<!-- DOCX_P0505 -->
Ràng buộc chính: Tham số đã được kỳ lương khóa sổ sử dụng chỉ được xem, không được chỉnh sửa hoặc xóa.
<!-- DOCX_P0506 -->
## Business Rules (M05.03)
<!-- DOCX_TABLE_023 -->
| Sự kiện phát sinh | Người nhận (To) | Người nhận (CC) |
| --- | --- | --- |
| Tên Quy tắc | Chi tiết Quy tắc Nghiệp vụ Chuẩn hóa |  |
| Tỷ giá chốt cuối tháng (Month-end Rate) | Tỷ giá quy đổi lương được chốt dựa trên tỷ giá có hiệu lực mới nhất tính đến ngày cuối cùng của kỳ tính lương đó (Effective exchange rate at the last day of the month). |  |
| Công thức quy đổi tiền lương (USD to VND) | Số tiền VND = RoundSố tiền USD×Exchange Rate,0 đối với VND, hoặc làm tròn 2 chữ số thập phân nếu lưu trữ trung gian. |  |
| Mức trần Bảo hiểm Xã hội | Mức đóng BHXH/BHYT tối đa bằng 20 lần mức lương cơ sở (mức trần cấu hình trong PR parameters, áp dụng trần khi lương vượt ngưỡng). |  |
<!-- DOCX_P0507 -->
# M05.04 — BẢNG TÍNH LƯƠNG HÀNG THÁNG (PAYROLL GENERATION & CALCULATION ENGINE)
<!-- DOCX_P0508 -->
## Mục đích
<!-- DOCX_P0509 -->
Sub-module M05.04 là trái tim xử lý của toàn bộ phân hệ M05, thực hiện tổng hợp dữ liệu, tự động tính toán thu nhập, các khoản khấu trừ và nghĩa vụ thuế cho toàn thể cán bộ nhân viên:
<!-- DOCX_P0510 -->
Thu thập bản chụp bảng công (Timesheet Snapshot Consumption): Tiếp nhận dữ liệu công đã được khóa sổ từ M04.07, bao gồm: Ngày làm việc thực tế, Ngày đi biển (Offshore Vessel/Mob/Demob/Travel Days), Số ngày cách ly/kẹt giàn, Giờ làm đêm ngày thường, Giờ làm thêm OT phân bổ chi tiết theo hệ số, Ngày làm việc vào ngày Lễ/Tết.
<!-- DOCX_P0511 -->
Tính toán chế độ Làm việc ngoài giàn khoan (Offshore Allowances): Tính toán phụ cấp đi biển không chịu thuế, phụ cấp di chuyển, chế độ cách ly y tế theo đơn giá ngày quy định.
<!-- DOCX_P0512 -->
Bóc tách và tính toán Làm thêm giờ (OT Calculation & Tax Separation): Tính toán tiền lương làm thêm giờ theo số giờ OT thực tế đã được Line Manager xác nhận (từ M04.02); bóc tách rạch ròi thành 2 cấu phần theo quy định của Luật Thuế TNCN:
<!-- DOCX_P0513 -->
Thu nhập làm thêm giờ chịu thuế (OT Taxable): Tương đương phần tiền lương trả theo giờ làm việc chuẩn 100%.
<!-- DOCX_P0514 -->
Thu nhập làm thêm giờ miễn thuế (OT Non-Taxable): Phần tiền lương trả cao hơn do làm thêm giờ (phần hệ số chênh lệch: +50%, +100%, +170%, +290%...) được miễn thuế TNCN tuyệt đối.
<!-- DOCX_P0515 -->
Tính toán Lương thực tế (Monthly Actual Salary): Tính toán lương thực tế theo ngày công chuẩn của tháng (khấu trừ các ngày nghỉ không hưởng lương Unpaid Leave đã được chốt trên Timesheet).
<!-- DOCX_P0516 -->
Khấu trừ Bảo hiểm bắt buộc (Social Insurances): Tự động tính toán các khoản trích nộp BHXH, BHYT, BHTN theo mức lương đóng bảo hiểm (có chặn trần tối đa) cho cả nhân viên và người sử dụng lao động.
<!-- DOCX_P0517 -->
Tính toán Thuế TNCN (Monthly PIT) & Gross-up: Tự động tính các khoản giảm trừ gia cảnh (bản thân và người phụ thuộc đủ điều kiện từ M02); áp dụng biểu thuế lũy tiến từng phần; xử lý cơ chế Gross-up thu nhập chịu thuế đối với các khoản thu nhập trả Net.
<!-- DOCX_P0518 -->
Xác định Thu nhập thực nhận (Net Received & Net Take Home): Tính toán số tiền cuối cùng chuyển khoản cho người lao động sau khi trừ thuế, bảo hiểm, kinh phí công đoàn và các khoản điều chỉnh hồi tố (Payback/Adjustment).
<!-- DOCX_P0519 -->
## Actors
<!-- DOCX_P0520 -->
Chuyên viên Lương (Payroll Specialist), HR Supervisor, Trưởng phòng Nhân sự (HR Manager), Bảng chấm công M04.07 và Phân hệ Hồ sơ Nhân sự M02 — xem Mục 2.1.
<!-- DOCX_P0521 -->
## Sơ đồ quy trình (Workflow Diagram)
<!-- DOCX_P0522 -->
[1. M04.07 HR Verify & Lock] ──► [Xuất Timesheet Snapshot]
<!-- DOCX_P0523 -->
│
<!-- DOCX_P0524 -->
▼
<!-- DOCX_P0525 -->
[2. HR Payroll nạp Timesheet Snapshot + Hồ sơ Lương M02]
<!-- DOCX_P0526 -->
│
<!-- DOCX_P0527 -->
▼
<!-- DOCX_P0528 -->
[3. Nạp Phụ cấp (M05.01) + Thưởng (M05.02) + Điều chỉnh]
<!-- DOCX_P0529 -->
│
<!-- DOCX_P0530 -->
▼
<!-- DOCX_P0531 -->
[4. KÍCH HOẠT PAYROLL CALCULATION ENGINE]
<!-- DOCX_P0532 -->
├── a. Tính Đơn giá ngày/giờ: Hourly Rate = Monthly LC Salary / 176
<!-- DOCX_P0533 -->
├── b. Tính Phụ cấp biển: Offshore Days x Đơn giá biển (Miễn thuế)
<!-- DOCX_P0534 -->
├── c. Tính OT: Bóc tách OT Chịu thuế (1.0x) và Miễn thuế (Hệ số - 1.0x)
<!-- DOCX_P0535 -->
├── d. Tính Lương thực tế: Monthly Salary x (Ngày thực làm / Ngày chuẩn)
<!-- DOCX_P0536 -->
├── e. Trích nộp Bảo hiểm bắt buộc: Áp trần Tran_SI (BHXH 8%, BHYT 1.5%, BHTN 1%)
<!-- DOCX_P0537 -->
├── f. Tính Thuế TNCN: Thu nhập chịu thuế - Giảm trừ gia cảnh - Bảo hiểm -> Biểu lũy tiến
<!-- DOCX_P0538 -->
└── g. Xác định Net Take Home: Gross Income - Bảo hiểm - PIT + Bù trừ hồi tố
<!-- DOCX_P0539 -->
│
<!-- DOCX_P0540 -->
▼
<!-- DOCX_P0541 -->
[5. HR Specialist kiểm tra & Bấm LOCK SALARY] ──► [Chuyển duyệt FIN Verification M05.05]
<!-- DOCX_P0542 -->
## Use Cases chi tiết
<!-- DOCX_P0543 -->
Danh sách Use Cases
<!-- DOCX_TABLE_024 -->
| STT | Mã Use Case | Tên Use Case | Màn hình / Giao diện hiển thị |
| --- | --- | --- | --- |
| 1 | UC-PRG-01 | Khởi tạo Kỳ tính lương & Nạp Timesheet Snapshot | Form Khởi tạo Bảng lương (Payroll Collection) |
| 2 | UC-PRG-02 | Chạy thuật toán tính lương tự động (Payroll Calculation Engine) | Màn hình Bảng tính lương chi tiết (Payroll Grid) |
| 3 | UC-PRG-03 | Tra cứu & Bóc tách Thu nhập làm thêm giờ (OT Breakdown & Tax Relief) | Pop-up Chi tiết Làm thêm giờ & Miễn thuế OT |
| 4 | UC-PRG-04 | Tính toán Phụ cấp biển & Làm việc ngoài giàn | Pop-up Phụ cấp Giàn khoan (Offshore Breakdown) |
| 5 | UC-PRG-05 | Điều chỉnh số liệu ngoại lệ trước khi khóa sổ | Form Kê khai Điều chỉnh trên Bảng lương |
| 6 | UC-PRG-06 | Khóa sổ dự thảo bảng lương (Lock Salary) | Màn hình Bảng lương (Nút Lock Salary) |
| 7 | UC-PRG-07 | Cấu hình Thêm cột Thu nhập linh hoạt (Dynamic Payroll Columns) | Form cấu hình cột bảng lương (Payroll columns setting) |
<!-- DOCX_P0544 -->
### Khởi tạo Kỳ tính lương & Nạp Timesheet Snapshot (Payroll Collection Initialization)
<!-- DOCX_P0545 -->
Giải thích: Cho phép Chuyên viên Lương tạo bảng lương cho một tháng làm việc của công ty (Hoang Long, Hoan Vu hoặc Chung), tự động kéo bản chụp dữ liệu công (Timesheet Snapshot) đã được phòng Nhân sự niêm phong tại M04.07.
<!-- DOCX_P0546 -->
Mô tả:
<!-- DOCX_P0547 -->
Actor: Chuyên viên Lương (Payroll Specialist).
<!-- DOCX_P0548 -->
Trigger: Định kỳ từ ngày 20 đến ngày 25 hàng tháng sau khi Timesheet tháng đã đạt trạng thái Verified/Locked.
<!-- DOCX_P0549 -->
Điều kiện trước: Bảng chấm công tháng tương ứng đã được HR Verify & Lock thành công trên M04.07; Tỷ giá hối đoái của tháng đã được nhập trên M05.03.
<!-- DOCX_P0550 -->
Luồng chính:
<!-- DOCX_P0551 -->
Người dùng mở màn hình Payroll Collection, chọn Tháng tính lương (Month: MM/YYYY) và chọn Công ty (Company: Hoang Long / Hoan Vu / All).
<!-- DOCX_P0552 -->
Bấm nút Create.
<!-- DOCX_P0553 -->
Hệ thống kiểm tra phiên bản Timesheet Snapshot:
<!-- DOCX_P0554 -->
Tải toàn bộ danh sách nhân viên có hợp đồng lao động đang hoạt động (Active) hoặc thôi việc trong tháng.
<!-- DOCX_P0555 -->
Đọc các chỉ số công chuẩn: Số ngày làm việc thực tế, số ngày nghỉ phép có lương, số ngày nghỉ không lương, số ngày công tác giàn khoan, số giờ làm thêm OT đã xác nhận thực tế.
<!-- DOCX_P0556 -->
Hệ thống đồng bộ mức Lương cơ bản hiện hành (M05.01), các khoản Phụ cấp cố định (M05.01), tiền Thưởng tháng 13/KPI (M05.02) và số người phụ thuộc giảm trừ gia cảnh (M02).
<!-- DOCX_P0557 -->
Tạo bảng nháp danh sách tính lương của kỳ ở trạng thái Draft.
<!-- DOCX_P0558 -->
Điều kiện sau: Kỳ lương nháp được thiết lập với đầy đủ dữ liệu thượng nguồn.
<!-- DOCX_P0559 -->
Ngoại lệ: Timesheet của tháng chưa được khóa sổ (chưa Locked) → Hệ thống cảnh báo: "Bảng công tháng MM/YYYY chưa hoàn tất khóa sổ. Không thể trích xuất Timesheet Snapshot!" và chặn thao tác.
<!-- DOCX_P0560 -->
### Chạy thuật toán tính lương tự động (Payroll Calculation Engine)
<!-- DOCX_P0561 -->
Giải thích: Kích hoạt toàn bộ công thức toán học tính lương, thuế, bảo hiểm và thu nhập thực nhận cho toàn thể nhân viên theo cấu trúc chuẩn của bảng lương dầu khí (Payroll_Sample.xlsx).
<!-- DOCX_P0562 -->
Mô tả:
<!-- DOCX_P0563 -->
Actor: Chuyên viên Lương (Payroll Specialist).
<!-- DOCX_P0564 -->
Luồng chính:
<!-- DOCX_P0565 -->
Người dùng bấm nút Calculate trên màn hình Bảng lương.
<!-- DOCX_P0566 -->
Hệ thống duyệt tuần tự từng nhân sự và thực hiện chuỗi thuật toán:
<!-- DOCX_P0567 -->
Bước 1: Tính Đơn giá ngày và Đơn giá giờ chuẩn:
<!-- DOCX_P0568 -->
Daily Rate (VND)=Monthly LC SalaryStandard Working Days (22)
<!-- DOCX_P0569 -->
Hourly Rate (Day-Shift)=Daily Rate8=Monthly LC Salary176
<!-- DOCX_P0570 -->
Additional Hour Rate (Night-Shift)=Hourly Rate×30%
<!-- DOCX_P0571 -->
Bước 2: Tính Phụ cấp làm việc ngoài giàn (Offshore Allowances):
<!-- DOCX_P0572 -->
Total Offshore Days=Offshore Vessel+Mob+Demob+Travel Days
<!-- DOCX_P0573 -->
Total Offshore Allowance=Total Offshore Days×Offshore Daily Allowance Rate
<!-- DOCX_P0574 -->
(Toàn bộ khoản phụ cấp đi biển này được phân loại là Không chịu thuế - Non-Taxable theo chính sách ngành).
<!-- DOCX_P0575 -->
Bước 3: Tính Tiền lương làm thêm giờ (Overtime Payment):
<!-- DOCX_P0576 -->
Hệ thống đọc số giờ OT thực tế đã được duyệt từ Timesheet Snapshot.
<!-- DOCX_P0577 -->
OT Allowance=Payable OT (Hours)×Hourly Rate×Hệ số OT
<!-- DOCX_P0578 -->
OT Taxable (Chịu thuế)=Payable OT (Hours)×Hourly Rate×1.0
<!-- DOCX_P0579 -->
OT Non-Taxable (Miễn thuế)=OT Allowance-OT Taxable
<!-- DOCX_P0580 -->
Bước 4: Tính Thu nhập gộp (Gross Income):
<!-- DOCX_P0581 -->
Monthly Actual Salary=Monthly LC Salary×Số ngày làm việc thực tế hưởng lươngNgày công chuẩn (22)
<!-- DOCX_P0582 -->
Gross Income=Monthly Actual Salary+Total Offshore Allowance+Total OT Allowance+Monthly Allowance+Other
<!-- DOCX_P0583 -->
Bước 5: Khấu trừ Giảm trừ gia cảnh (Tax Relief) & Bảo hiểm bắt buộc (SI):
<!-- DOCX_P0584 -->
Tax Relief=11,000,000+Số người phụ thuộc×4,400,000
<!-- DOCX_P0585 -->
Khấu trừ Bảo hiểm của người lao động (trên mức lương cơ sở nhưng không vượt trần Tran_SI):
<!-- DOCX_P0586 -->
SI (5% / 8%)=minMonthly Salary,Tran_SI×8%
<!-- DOCX_P0587 -->
HI (1% / 1.5%)=minMonthly Salary,Tran_SI×1.5%
<!-- DOCX_P0588 -->
BHTN (1%)=minMonthly Salary,Tran_BHTN×1%
<!-- DOCX_P0589 -->
Bước 6: Xác định Thu nhập tính thuế & Tính Thuế TNCN (Monthly PIT):
<!-- DOCX_P0590 -->
Taxable Income (Trước giảm trừ)=Gross Income-OT Non-Taxable-Offshore Allowance (Non-Tax)-Preventive Quarantine (Non-Tax)
<!-- DOCX_P0591 -->
Taxable Income after Tax Relief & SI=max0,Taxable Income-Tax Relief-Bảo hiểm NLĐ
<!-- DOCX_P0592 -->
Áp dụng Biểu thuế lũy tiến từng phần theo quy định của Luật Thuế TNCN để tính Monthly PIT.
<!-- DOCX_P0593 -->
Bước 7: Tính Thu nhập thực nhận (Net Take Home):
<!-- DOCX_P0594 -->
Net Received=Gross Income-Bảo hiểm NLĐ-Monthly PIT
<!-- DOCX_P0595 -->
Net Take Home=Net Received+Payback/Adjustment-Trade Union (1% / 489,120...)
<!-- DOCX_P0596 -->
Hiển thị bảng tổng hợp toàn bộ các cột lên lưới dữ liệu (Data Grid).
<!-- DOCX_P0597 -->
Tự động tính toán dòng Tổng cộng (Total Row) toàn công ty.
<!-- DOCX_TABLE_025 -->
| Ký hiệu | Tên cột hiển thị trên Bảng lương | Công thức / Quy tắc trích xuất dữ liệu | Bản chất nghiệp vụ |
| --- | --- | --- | --- |
| (a) | No. / Staff No. | Tự động sinh số thứ tự và mã định danh nhân viên. | Nhận diện nhân sự |
| (b) | Staff Name (Eng / VN) | Họ tên tiếng Anh và tiếng Việt lấy từ Hồ sơ M02. | Nhận diện nhân sự |
| (c) | Account Code / Department | Lấy mã tài khoản hạch toán chi phí và phòng ban của nhân viên. | Phân bổ ngân sách |
| (d) | Working Location | Giá trị Onshore hoặc Offshore. | Căn cứ tính chế độ |
| (e) | Position Category Code | Lấy mã/chức danh chuyên môn từ hồ sơ nhân sự. | Hồ sơ công việc |
| (f) | Monthly LC Salary (VND) | Mức lương cơ bản theo HĐLĐ, quy đổi sang VND. | Lương hợp đồng |
| (g) | Total Offshore Days | Vessel Days + Mob Days + Demob Days + Travel Days. | Dữ liệu Timesheet |
| (h) | Total Offshore Allowance | Total Offshore Days × Đơn giá phụ cấp đi biển. Mặc định không chịu thuế theo cấu hình nghiệp vụ. | Phụ cấp không thuế |
| (i) | Daily Rate (VND) | = Monthly LC Salary × 12 / 260 (khớp công thức Excel). | Đơn giá ngày công |
| (j) | Hourly Rate (Day-Shift) | = Monthly LC Salary × 12 / 2080 (khớp công thức Excel). | Đơn giá giờ làm việc |
| (k) | Additional Hour Rate (Night) | Hourly Rate × 30%. | Đơn giá trực đêm |
| (l) | Total OT (Hours) / Payable OT | Số giờ OT thực tế được Line Manager xác nhận từ Timesheet Snapshot M04. | Giờ làm thêm thực tế |
| (m) | OT Allowance | Tổng tiền OT tính theo các hệ số áp dụng: 1.5x, 2.0x, 2.7x, 3.0x, 3.9x. | Tổng tiền OT |
| (n) | OT (Taxable) | = Total OT Hours × Hourly Rate (Excel cột X × T — dùng giờ OT GỐC chưa nhân hệ số). | Cấu phần chịu thuế |
| (o) | OT (Non-Taxable) | OT Allowance - OT Taxable. | Cấu phần miễn thuế |
| (p) | Working on Public Holidays | Tiền lương làm việc vào ngày lễ Quốc gia, được phân tách thành phần chịu thuế và không chịu thuế theo quy tắc payroll. | Tiền lương ngày lễ |
| (q) | Monthly Allowance (Taxable) | Tổng các khoản phụ cấp thường xuyên chịu thuế trong kỳ, lấy từ M05.01. | Thu nhập chịu thuế |
| (r) | Monthly Actual Salary | = LC Salary × Actual Days / Standard Working Days của tháng (Excel mẫu dùng 23). | Lương theo công làm |
| (s) | Gross Income | Tổng thu nhập gộp của người lao động trong kỳ, bao gồm các khoản thu nhập được cấu hình trong payroll. | Thu nhập gộp |
| (t) | Dependent / Tax Relief | Số người phụ thuộc và tổng giảm trừ gia cảnh: 11.000.000 + N × 4.400.000. | Giảm trừ thuế |
| (u) | Social Insurances (SI/HI) | Theo tỷ lệ chốt với khách (hiện tài liệu: 8%/1.5%/1%; nguồn cũ: 5%/1%). Excel cột AP đang = 0 — chưa cài công thức, cần bổ sung. | Khấu trừ bảo hiểm — cần chốt tỷ lệ + cài Excel |
| (v) | Taxable Income after Relief | Thu nhập tính thuế sau khi loại trừ các khoản miễn thuế và trừ bảo hiểm, giảm trừ gia cảnh và các khoản giảm trừ hợp lệ khác. | Thu nhập tính thuế |
| (w) | Monthly PIT | Thuế TNCN phải khấu trừ trong tháng theo biểu thuế lũy tiến áp dụng. | Thuế TNCN phải nộp |
| (x) | Net Received | Gross Income - SI - PIT. | Thực nhận kỳ lương |
| (y) | Net Take Home | Net Received + Adjustment/Payback - Trade Union. | Chuyển khoản thực tế |
| (z) | Trade Union | Khoản đoàn phí công đoàn được khấu trừ theo chính sách/cấu hình áp dụng của doanh nghiệp. | Khấu trừ công đoàn |
| (f0) | Basic Salary (USD) | Dữ liệu nhập gốc theo HĐLĐ (USD). Dòng (f) VND = ROUND(Basic Salary USD × Rate, 2) | Lương hợp đồng gốc ngoại tệ |
| (S1) | Company Contribution SI | = IF(BasicUSD > Tran / Rate_SI, (Tran / Rate_SI) × 17.5%, BasicUSD × 17.5%) — tỷ lệ chốt theo câu hỏi #1 (nguồn cũ ghi 15%) | BHXH phần doanh nghiệp trích nộp |
| (S2) | Company Contribution HI | = BasicUSD × 3% — tỷ lệ chốt theo câu hỏi #1 (nguồn cũ ghi 2%) | BHYT phần doanh nghiệp trích nộp |
| (qq) | Gross-up for Taxable income | = PIT(Net) + Net (VND); PIT Payable = (Gross-up − Net) / Rate | Gộp thuế cho khoản trả Net — công ty chịu thuế thay nhân viên |
<!-- DOCX_P0599 -->
Ghi chú — cần khách hàng xác nhận: Xác nhận công thức Gross-up cụ thể cho khoản thu nhập trả Net (Excel mẫu chưa có).
<!-- DOCX_P0600 -->
=> Logic tính toán của UC-PRG-01/02:
<!-- DOCX_P0601 -->
Cơ chế ẩn trên Bảng lương (Disappear on Payroll):
<!-- DOCX_P0602 -->
Đối với nhân viên Ký hợp đồng trực tiếp (National Direct Hire), khi có quyết định nghỉ hưởng chế độ thai sản hợp lệ (ghi nhận từ M04.01 và M02), nhân viên sẽ tự động không hiển thị / ẩn hoàn toàn (Disappear) trên Bảng lương hàng tháng trong thời gian:
<!-- DOCX_P0603 -->
06 tháng đối với trường hợp sinh một con thông thường theo Luật Lao động.
<!-- DOCX_P0604 -->
Ghi chú — cần khách hàng xác nhận: Chính sách 'ẩn khỏi bảng lương' 6 tháng (sinh 1 con) / 7 tháng (sinh con thứ 2 trở lên) — Luật Lao động quy định 6 tháng; mức 7 tháng là chính sách nội bộ, cần xác nhận căn cứ và cách hiển thị lịch sử.
<!-- DOCX_P0605 -->
07 tháng đối với trường hợp sinh con thứ hai trở lên hoặc sinh đôi/sinh ba (căn cứ theo chính sách thai sản nội bộ của doanh nghiệp).
<!-- DOCX_P0606 -->
Bản chất tài chính: Suốt thời gian nghỉ thai sản nêu trên, người lao động được hưởng chế độ thai sản trực tiếp từ Quỹ Bảo hiểm Xã hội (SI Fund) chi trả. Doanh nghiệp không trích xuất quỹ lương JOC để chi trả lương và không trích nộp bảo hiểm tháng cho nhân sự đó trên bảng lương.
<!-- DOCX_P0607 -->
### Tra cứu & bóc tách thu nhập làm thêm giờ
<!-- DOCX_P0608 -->
Giải thích: Hiển thị chi tiết số giờ, hệ số, tiền làm thêm giờ chịu thuế và miễn thuế theo từng nhân viên trên bảng lương, đối chiếu với Timesheet Snapshot đã khóa và xuất báo cáo bóc tách phục vụ cơ quan thuế.
<!-- DOCX_P0609 -->
Mô tả:
<!-- DOCX_P0610 -->
Actor: Chuyên viên Lương (Payroll Specialist), Kế toán thuế.
<!-- DOCX_P0611 -->
Trigger: Cần kiểm tra chi tiết OT của một nhân viên hoặc lập báo cáo miễn thuế OT định kỳ.
<!-- DOCX_P0612 -->
Điều kiện trước: Bảng lương đã chạy tính toán; dữ liệu OT đến từ Timesheet Snapshot M04.07.
<!-- DOCX_P0613 -->
Luồng chính:
<!-- DOCX_P0614 -->
1. Người dùng mở bảng lương kỳ và chọn nhân viên cần kiểm tra.
<!-- DOCX_P0615 -->
2. Bấm mở popup OT Breakdown.
<!-- DOCX_P0616 -->
3. Hệ thống hiển thị: Tổng giờ OT, Payable OT, OT Allowance, OT Taxable (giờ gốc × đơn giá giờ), OT Non-Taxable (phần chênh theo hệ số), Night Shift Allowance.
<!-- DOCX_P0617 -->
4. Người dùng đối chiếu số giờ với Timesheet Snapshot (số giờ đã được Line Manager xác nhận).
<!-- DOCX_P0618 -->
5. Chọn phạm vi (cá nhân hoặc toàn công ty) và bấm Xuất báo cáo OT Tax Relief.
<!-- DOCX_P0619 -->
Điều kiện sau: Số liệu OT được bóc tách chính xác; báo cáo miễn thuế OT được xuất thành công.
<!-- DOCX_P0620 -->
Ngoại lệ: Số liệu OT trên payroll khác snapshot → hệ thống cảnh báo đối chiếu. Không có dữ liệu OT → popup hiển thị rỗng.
<!-- DOCX_P0621 -->
Workflow: Không cần duyệt — chức năng tra cứu và xuất báo cáo.
<!-- DOCX_P0622 -->
Ràng buộc chính: Số liệu OT lấy từ snapshot đã khóa của M04.07; không sửa tay số giờ trên bảng lương; phân loại taxable/non-taxable theo đúng quy tắc đã chốt.
<!-- DOCX_P0623 -->
Fields — Popup Chi tiết Làm thêm giờ & Miễn thuế OT:
<!-- DOCX_TABLE_026 -->
| STT | Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả & Ràng buộc nghiệp vụ |
| --- | --- | --- | --- | --- |
| 1 | Total OT Hours | Số (Giờ) | Hiển thị | Tổng giờ OT gốc từ snapshot |
| 2 | Payable OT Hours | Số (Giờ) | Hiển thị | Giờ OT đã nhân hệ số áp dụng |
| 3 | OT Allowance | Currency | Hiển thị | Tổng tiền OT theo hệ số |
| 4 | OT Taxable | Currency | Hiển thị | Giờ gốc × đơn giá giờ (phần chịu thuế) |
| 5 | OT Non-Taxable | Currency | Hiển thị | OT Allowance − OT Taxable (phần miễn thuế) |
| 6 | Night Shift Allowance | Currency | Hiển thị | Tiền trực đêm (30% đơn giá giờ) |
| 7 | Export OT Tax Relief | Button | Thao tác | Xuất báo cáo phục vụ cơ quan thuế; ghi audit |
<!-- DOCX_P0624 -->
### Tính toán phụ cấp biển & làm việc ngoài giàn
<!-- DOCX_P0625 -->
Giải thích: Tự động tính toán phụ cấp làm việc ngoài giàn theo số ngày Vessel/Mob/Demob/Travel và ngày cách ly được trả từ Timesheet Snapshot, áp dụng đơn giá cấu hình theo chức danh hoặc dự án. Khoản phụ cấp này được phân loại miễn thuế TNCN theo chính sách ngành.
<!-- DOCX_P0626 -->
Mô tả:
<!-- DOCX_P0627 -->
Actor: Hệ thống (Payroll Calculation Engine); Chuyên viên Lương kiểm tra kết quả.
<!-- DOCX_P0628 -->
Trigger: Khi chạy thuật toán tính lương tự động (UC-PRG-02).
<!-- DOCX_P0629 -->
Điều kiện trước: Timesheet Snapshot M04.07 có dữ liệu ngày biển và ngày cách ly; đơn giá phụ cấp đã được cấu hình.
<!-- DOCX_P0630 -->
Luồng chính:
<!-- DOCX_P0631 -->
1. Hệ thống đọc số ngày Vessel, Mob, Demob, Travel và Quarantine từ snapshot.
<!-- DOCX_P0632 -->
2. Xác định đơn giá phụ cấp biển theo chức danh/dự án có hiệu lực tại kỳ lương.
<!-- DOCX_P0633 -->
3. Tính Total Offshore Allowance = tổng số ngày × đơn giá.
<!-- DOCX_P0634 -->
4. Tách riêng tiền ngày cách ly được trả (paid quarantine, non-taxable).
<!-- DOCX_P0635 -->
5. Cộng vào cột Offshore Allowance của bảng lương.
<!-- DOCX_P0636 -->
6. Cho phép HR mở popup chi tiết để kiểm tra từng nhân viên.
<!-- DOCX_P0637 -->
Điều kiện sau: Số tiền phụ cấp biển chính xác trên bảng lương và được phân loại miễn thuế đúng quy định.
<!-- DOCX_P0638 -->
Ngoại lệ: Đơn giá chưa cấu hình cho chức danh → cảnh báo và để trống để HR xử lý thủ công. Số ngày biển không khớp snapshot → cảnh báo đối chiếu.
<!-- DOCX_P0639 -->
Workflow: Tự động trong engine — không cần duyệt riêng.
<!-- DOCX_P0640 -->
Ràng buộc chính: Phụ cấp biển mặc định miễn thuế TNCN; đơn giá được quản lý theo phiên bản có hiệu lực theo thời gian; không sửa tay trên bảng lương đã khóa.
<!-- DOCX_P0641 -->
Fields — Popup Phụ cấp Giàn khoan (Offshore Breakdown):
<!-- DOCX_TABLE_027 -->
| STT | Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả & Ràng buộc nghiệp vụ |
| --- | --- | --- | --- | --- |
| 1 | Vessel / Mob / Demob / Travel Days | Số (Ngày) | Hiển thị | Số ngày từng loại từ snapshot M04.07 |
| 2 | Paid Quarantine Days | Số (Ngày) | Hiển thị | Ngày cách ly được trả (non-taxable) |
| 3 | Daily Offshore Rate | Currency | Hiển thị | Đơn giá cấu hình theo chức danh/dự án |
| 4 | Total Offshore Allowance | Currency | Hiển thị | Tổng ngày × đơn giá |
| 5 | Tax Classification | Enum | Tự động | Non-taxable theo chính sách ngành |
| 6 | Breakdown Popup | Popup | Thao tác | Xem chi tiết từng loại ngày của nhân viên |
<!-- DOCX_P0642 -->
### Điều chỉnh số liệu ngoại lệ trước khi khóa sổ
<!-- DOCX_P0643 -->
Giải thích: Cho phép Chuyên viên Lương bổ sung các khoản thu nhập hoặc khấu trừ ngoài luồng chuẩn (ngoài lương, phụ cấp, thưởng đã khai báo) kèm lý do bắt buộc và phê duyệt của HR Manager, trước khi bấm Lock Salary.
<!-- DOCX_P0644 -->
Mô tả:
<!-- DOCX_P0645 -->
Actor: Chuyên viên Lương (Payroll Specialist); HR Manager phê duyệt ngoại lệ.
<!-- DOCX_P0646 -->
Trigger: Phát sinh khoản cần bù trừ thủ công không thuộc luồng chuẩn trước kỳ lương.
<!-- DOCX_P0647 -->
Điều kiện trước: Bảng lương kỳ đang ở trạng thái Draft.
<!-- DOCX_P0648 -->
Luồng chính:
<!-- DOCX_P0649 -->
1. Người dùng mở bảng lương kỳ và chọn nhân viên.
<!-- DOCX_P0650 -->
2. Thêm dòng điều chỉnh ngay trên bảng lương.
<!-- DOCX_P0651 -->
3. Nhập khoản điều chỉnh, số tiền và lý do bắt buộc.
<!-- DOCX_P0652 -->
4. Trình HR Manager duyệt ngoại lệ.
<!-- DOCX_P0653 -->
5. Sau khi duyệt, khoản điều chỉnh được tính vào kỳ lương và hiển thị trên phiếu lương của nhân viên.
<!-- DOCX_P0654 -->
Điều kiện sau: Khoản ngoại lệ được duyệt và đưa vào kết quả tính lương của kỳ; audit đầy đủ.
<!-- DOCX_P0655 -->
Ngoại lệ: Bảng lương đã Lock → chặn thao tác. Thiếu lý do → chặn trình duyệt. HR Manager từ chối → trả về kèm lý do.
<!-- DOCX_P0656 -->
Workflow: Duyệt 1 bước — HR Manager phê duyệt ngoại lệ.
<!-- DOCX_P0657 -->
Ràng buộc chính: Mọi điều chỉnh ngoài luồng phải có lý do, phê duyệt và audit; không áp dụng khi bảng lương đã khóa sổ.
<!-- DOCX_P0658 -->
Fields — Form Kê khai Điều chỉnh trên Bảng lương:
<!-- DOCX_TABLE_028 -->
| STT | Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả & Ràng buộc nghiệp vụ |
| --- | --- | --- | --- | --- |
| 1 | Emp ID / Name | Reference | Có | Nhân viên phát sinh điều chỉnh |
| 2 | Adjustment Item | Textbox | Có | Tên khoản điều chỉnh ngoài luồng |
| 3 | Amount | Currency | Có | Số tiền cộng thêm hoặc khấu trừ |
| 4 | Reason | Textarea (500) | Có | Lý do bắt buộc, hiển thị trên phiếu lương |
| 5 | Approver | Reference | Tự động | HR Manager duyệt ngoại lệ |
| 6 | Status | Enum | Tự động | Pending / Approved / Rejected |
<!-- DOCX_P0660 -->
### Khóa sổ dự thảo bảng lương (Lock Salary)
<!-- DOCX_P0661 -->
Giải thích: Sau khi chuyên viên Lương rà soát toàn bộ số liệu và bảng lương cân đối, bấm nút Lock Salary để đóng băng số liệu, ngăn chặn mọi can thiệp sửa đổi và kích hoạt chuỗi phê duyệt thẩm định tài chính (FIN Verification Workflow).
<!-- DOCX_P0662 -->
Mô tả:
<!-- DOCX_P0663 -->
Actor: Chuyên viên Lương (Payroll Specialist).
<!-- DOCX_P0664 -->
Điều kiện trước: Bảng lương đã được tính toán đầy đủ; các cảnh báo số liệu âm hoặc thiếu hồ sơ thuế đã được giải quyết.
<!-- DOCX_P0665 -->
Luồng chính:
<!-- DOCX_P0666 -->
Người dùng bấm nút Lock Salary trên thanh công cụ.
<!-- DOCX_P0667 -->
Hệ thống hiển thị Pop-up xác nhận niêm phong bảng lương:
<!-- DOCX_P0668 -->
Tổng số nhân sự trên bảng lương.
<!-- DOCX_P0669 -->
Tổng quỹ lương Gross và Tổng số tiền chuyển khoản Net Take Home.
<!-- DOCX_P0670 -->
Tổng nghĩa vụ thuế TNCN và Tổng tiền bảo hiểm trích nộp.
<!-- DOCX_P0671 -->
Người dùng nhập ghi chú tóm tắt đợt tính lương và bấm Confirm Lock.
<!-- DOCX_P0672 -->
Trạng thái bảng lương chuyển từ Draft sang Sealed / Pending HR Review.
<!-- DOCX_P0673 -->
Hệ thống khóa cứng (Read-only) toàn bộ giao diện bảng lương; không ai có thể sửa đổi trực tiếp dữ liệu.
<!-- DOCX_P0674 -->
Tự động gửi email thông báo cho Giám sát Nhân sự (HR Supervisor) để bắt đầu chuỗi kiểm tra thẩm định tài chính.
<!-- DOCX_P0675 -->
Điều kiện sau: Bảng lương bị đóng băng an toàn và đi vào quy trình FIN Verification (Sub-module M05.05).
<!-- DOCX_P0676 -->
### Cấu hình Thêm cột Thu nhập linh hoạt (Dynamic Payroll Columns)
<!-- DOCX_P0677 -->
Giải thích: Cung cấp tính năng cho phép HR Administrator/Payroll Specialist linh hoạt bổ sung thêm các cột phụ cấp, khoản thu nhập hoặc khấu trừ phát sinh ngoài danh mục 45 cột chuẩn mà không làm phá vỡ logic tính toán.
<!-- DOCX_P0678 -->
Mô tả:
<!-- DOCX_P0679 -->
Actor: HR Administrator / Chuyên viên Lương.
<!-- DOCX_P0680 -->
Trigger: Khi phát sinh khoản phụ cấp/chi trả mới cần theo dõi riêng trên bảng lương.
<!-- DOCX_P0681 -->
Luồng chính:
<!-- DOCX_P0682 -->
Người dùng mở giao diện Cấu hình Cột Bảng lương (Payroll Column Designer).
<!-- DOCX_P0683 -->
Chọn thêm cột mới: Nhập Mã cột (Column Code) và Tên hiển thị (Column Display Name).
<!-- DOCX_P0684 -->
Cấu hình bảng thuộc tính tính toán cho cột vừa tạo:
<!-- DOCX_P0685 -->
Tính thuế TNCN (Is Taxable - PIT): Tích chọn nếu khoản này phải cộng vào thu nhập chịu thuế; bỏ chọn nếu miễn thuế.
<!-- DOCX_P0686 -->
Tính đóng Bảo hiểm (Subject to SI/HI/UI): Đánh dấu có dùng làm căn cứ trích nộp BHXH, BHYT, BHTN hay không.
<!-- DOCX_P0687 -->
Tỷ lệ chi trả (Payment Rate): Thiết lập tỷ lệ hưởng thu nhập (100%, 150% hoặc hệ số quy định).
<!-- DOCX_P0688 -->
Thứ tự xuất hiện: Chọn vị trí hiển thị (trước hay sau cột Allowance hoặc Bonus).
<!-- DOCX_P0689 -->
Bấm Save & Apply.
<!-- DOCX_P0690 -->
Ràng buộc chính: Cột mới được thêm sẽ áp dụng cho kỳ lương đang mở hoặc các kỳ lương tương lai; không làm thay đổi cấu trúc dữ liệu của các kỳ lương đã khóa sổ (Locked).
<!-- DOCX_P0691 -->
## Business Rules (M05.04)
<!-- DOCX_TABLE_029 -->
| Tên Quy tắc | Chi tiết Quy tắc Nghiệp vụ Chuẩn hóa |
| --- | --- |
| Quy tắc làm tròn số học (Rounding Rules) | Tiền VND quy đổi làm tròn đến hàng đơn vị nguyên (Round to 0 decimal places). Các tỷ lệ giờ và hệ số trung gian giữ tối thiểu 2 chữ số thập phân. |
| Miễn thuế Thu nhập Làm thêm giờ (OT PIT Exemption) | Căn cứ Điều 9 Thông tư 111/2013/TT-BTC: Phần tiền lương trả cao hơn do làm việc ngoài giờ chuẩn được miễn thuế TNCN tuyệt đối. Công thức: OT Non-Taxable=Tiền lương OT thực nhận-Số giờ OT×Lương giờ chuẩn. |
| Phụ cấp đi biển không tính thuế | Tiền phụ cấp làm việc trực tiếp tại giàn khoan (Offshore Vessel/Mob/Demob/Travel Allowance) và tiền hỗ trợ cách ly y tế được xác định là thu nhập không chịu thuế TNCN (Non-Taxable Income) theo quy chế tài chính ngành dầu khí. |
| Quy tắc trần Bảo hiểm Xã hội & Y tế | Tiền lương tháng đóng BHXH, BHYT bắt buộc tối đa không vượt quá 20 lần mức lương cơ sở tại thời điểm tính lương (mức trần Tran_SI). Tiền đóng BHTN tối đa không quá 20 lần mức lương tối thiểu vùng. |
| Bảo mật và Niêm phong Bảng lương | Sau khi bấm Lock Salary, bảng lương lập tức chuyển sang chế độ bất biến (Immutable). Mọi phát hiện sai lệch sau bước khóa bảng chỉ có thể xử lý qua chức năng Return (từ chối để HR sửa lại từ đầu) hoặc xử lý truy thu/truy lĩnh ở kỳ lương tiếp theo (Payback Engine). |
| Quy định kỳ nghĩ thai sản (maternity leave tules) | Cơ chế ẩn trên Bảng lương (Disappear on Payroll): Đối với nhân viên Ký hợp đồng trực tiếp (National Direct Hire), khi có quyết định nghỉ hưởng chế độ thai sản hợp lệ (ghi nhận từ M04.01 và M02), nhân viên sẽ tự động không hiển thị / ẩn hoàn toàn (Disappear) trên Bảng lương hàng tháng trong thời gian: 06 tháng đối với trường hợp sinh một con thông thường theo Luật Lao động. 07 tháng đối với trường hợp sinh con thứ hai trở lên hoặc sinh đôi/sinh ba (căn cứ theo chính sách thai sản nội bộ của doanh nghiệp). Bản chất tài chính: Suốt thời gian nghỉ thai sản nêu trên, người lao động được hưởng chế độ thai sản trực tiếp từ Quỹ Bảo hiểm Xã hội (SI Fund) chi trả. Doanh nghiệp không trích xuất quỹ lương JOC để chi trả lương và không trích nộp bảo hiểm tháng cho nhân sự đó trên bảng lương. |
<!-- DOCX_P0692 -->
## Ma trận Email thông báo (M05.04)
<!-- DOCX_TABLE_030 -->
| Sự kiện phát sinh | Người nhận (To) | Người nhận (CC) |
| --- | --- | --- |
| Nạp Timesheet Snapshot thành công | Chuyên viên Lương (Payroll Specialist) | HR Administrator |
| Khóa bảng lương thành công (Lock Salary) | HR Supervisor | HR Manager, Chuyên viên Lương |
| Bảng lương bị trả về (Return / Reject) | Chuyên viên Lương | Cấp duyệt đã thao tác |
<!-- DOCX_P0693 -->
## Báo cáo phân hệ (M05.04)
<!-- DOCX_P0694 -->
Bảng thanh toán lương tổng hợp toàn công ty (Company Monthly Payroll Sheet): Kết xuất đầy đủ 45 cột chỉ số theo mẫu chuẩn Payroll_Sample.xlsx có chữ ký điện tử của người lập và cấp duyệt.
<!-- DOCX_P0695 -->
Báo cáo Chi tiết Bóc tách Làm thêm giờ & Miễn thuế (OT Breakdown & Tax Exemption Report): Chi tiết số giờ, hệ số, tiền lương OT chịu thuế và miễn thuế theo từng nhân sự và từng công ty (HL JOC / HV JOC) phục vụ cơ quan Thuế.
<!-- DOCX_P0696 -->
Báo cáo Trích nộp Bảo hiểm bắt buộc (Social & Health Insurance Summary): Báo cáo quỹ lương đóng bảo hiểm, phần người lao động trích đóng và nghĩa vụ nộp của doanh nghiệp.
<!-- DOCX_P0697 -->
Bảng phân bổ Chi phí Nhân sự theo Cost Center (Payroll Cost Allocation Report): Phân bổ tổng chi phí lương, phụ cấp, bảo hiểm theo từng đơn vị liên doanh (Hoang Long, Hoan Vu) và các đối tác liên kết (PVEP, SOCO, PTTEP).
<!-- DOCX_P0698 -->
## Thiết lập (Settings - M05.04)
<!-- DOCX_P0699 -->
Bảng công thức tính lương động (Payroll Formula Catalog): HR Admin thiết lập/kiểm tra công thức ánh xạ giữa các cột bảng lương với các mã dòng công từ Timesheet Snapshot M04.07.
<!-- DOCX_P0700 -->
Cấu hình Đơn giá Phụ cấp giàn khoan (Offshore Allowance Rates Setting): Thiết lập đơn giá phụ cấp biển theo ngày cho từng nhóm chức danh hoặc dự án.
<!-- DOCX_P0701 -->
## Phụ thuộc (Dependencies - M05.03 & M05.04)
<!-- DOCX_P0702 -->
Bảng chấm công tháng (M04.07): Phụ thuộc vào bản chụp dữ liệu công bất biến (Timesheet Snapshot) sau khi đạt trạng thái Verified/Locked.
<!-- DOCX_P0703 -->
Làm thêm giờ (M04.02): Phụ thuộc vào số giờ OT thực tế đã được Line Manager xác nhận (LM Verified) và HR Confirm.
<!-- DOCX_P0704 -->
Hồ sơ nhân viên & Người phụ thuộc (M02): Tiếp nhận thông tin mức lương hợp đồng, quá trình đóng BHXH và danh sách người phụ thuộc hợp lệ đã được phê duyệt giảm trừ gia cảnh.
<!-- DOCX_P0705 -->
Quản lý Lương & Phụ cấp (M05.01) & Thưởng (M05.02): Nhận số liệu các khoản phụ cấp hàng tháng, thưởng tháng 13, thưởng hiệu suất và các khoản điều chỉnh hồi tố Payback.
<!-- DOCX_P0706 -->
Kiểm toán & Bảo mật (M07): Ghi log truy vết mọi thao tác tính toán, xuất báo cáo và khóa bảng lương.
<!-- DOCX_P0707 -->
# M05.05 — THẨM ĐỊNH TÀI CHÍNH, KHÓA SỔ & DUYỆT CHI TRẢ (FIN VERIFICATION WORKFLOW & LOCKING)
<!-- DOCX_P0708 -->
## Mục đích
<!-- DOCX_P0709 -->
Quản lý chuỗi kiểm soát kép liên phòng ban giữa Khối Nhân sự và Khối Tài chính — Kế toán đối với toàn bộ số liệu bảng lương trước khi thực hiện chuyển khoản thanh toán cho người lao động:
<!-- DOCX_P0710 -->
Thẩm định chi phí & Phân bổ Trung tâm chi phí (Cost Center Reconciliation): Đối soát chi tiết quỹ lương, tiền làm thêm giờ (OT), phụ cấp biển và các khoản điều chỉnh theo từng pháp nhân độc lập (Hoang Long JOC, Hoan Vu JOC) và các đối tác liên quan (PVEP, SOCO, PTTEP).
<!-- DOCX_P0711 -->
Thẩm duyệt đa cấp Khối Tài chính (FIN Verification Chain): Vận hành chuỗi thẩm định chuyên môn: Chuyên viên Tài chính → Phó phòng Tài chính (DFM) → Trưởng phòng Tài chính (Finance Manager - FM duyệt FIN Verification).
<!-- DOCX_P0712 -->
Phê duyệt lệnh chi ngân sách cấp Lãnh đạo (Management Payment Approval): Tổng Giám đốc (GM) phê duyệt tối cao việc xuất quỹ chi trả tiền lương và các đợt tiền thưởng lớn toàn công ty.
<!-- DOCX_P0713 -->
Khóa sổ bất biến (Payroll Sealing & Locking): Niêm phong toàn diện bảng lương, đóng băng số liệu phục vụ kiểm toán nội bộ và hạch toán kế toán sang sổ cái tổng hợp (General Ledger).
<!-- DOCX_P0714 -->
Quy trình Mở lại bảng lương (Payroll Reopen Mechanism): Cơ chế mở khóa kiểm soát nghiêm ngặt khi phát sinh sai lệch trọng yếu cần khắc phục trước khi giải ngân.
<!-- DOCX_P0715 -->
Chức năng phân quyền Vai trò Thẩm định Lương (Assign FIN Verification Role):
<!-- DOCX_P0716 -->
Quản trị viên hệ thống có chức năng chỉ định (assign) tài khoản nhân sự thuộc phòng Tài chính đảm nhận vai trò FIN Payroll Verification Role.
<!-- DOCX_P0717 -->
Tài khoản áp dụng thực tế trên môi trường Staging/UAT: Được gán cố định cho tài khoản Trưởng phòng Tài chính t-fin-lm1 (Finance Line Manager).
<!-- DOCX_P0718 -->
Chỉ những người dùng được cấp vai trò này mới có thẩm quyền truy cập màn hình thẩm tra tài chính (FIN Check), xem bảng ma trận chi phí theo Cost Center/JOC và sử dụng Chứng thư số để bấm nút FIN Verify & Confirm.
<!-- DOCX_P0719 -->
## Actors
<!-- DOCX_P0720 -->
Chuyên viên Lương (Payroll Specialist), Giám sát Nhân sự (HR Supervisor), Trưởng phòng Nhân sự (HR Manager), Chuyên viên Tài chính (Finance PIC), Phó phòng Tài chính (DFM), Trưởng phòng Tài chính (Finance Manager - FM / Line Manager Tài chính t-fin-lm1), Tổng Giám đốc (GM t-gm) — xem Mục 2.1.
<!-- DOCX_P0721 -->
## Sơ đồ quy trình (Workflow Diagram)
<!-- DOCX_P0722 -->
[HR Lập Bảng Lương M05.04]
<!-- DOCX_P0723 -->
│
<!-- DOCX_P0724 -->
▼ (Bấm Lock Salary)
<!-- DOCX_P0725 -->
[1. HR Supervisor Review]
<!-- DOCX_P0726 -->
│ (Duyệt)
<!-- DOCX_P0727 -->
▼
<!-- DOCX_P0728 -->
[2. Admin / HR Manager Approve]
<!-- DOCX_P0729 -->
│ (Chuyển sang Khối Tài chính)
<!-- DOCX_P0730 -->
▼
<!-- DOCX_P0731 -->
[3. Finance PIC đối soát Cost Center (HL / HV)]
<!-- DOCX_P0732 -->
│ (Khớp số liệu)
<!-- DOCX_P0733 -->
▼
<!-- DOCX_P0734 -->
[4. Deputy Finance Manager (DFM) Thẩm định]
<!-- DOCX_P0735 -->
│ (Xác nhận)
<!-- DOCX_P0736 -->
▼
<!-- DOCX_P0737 -->
[5. Finance Manager (FM / t-fin-lm1) FIN VERIFICATION]
<!-- DOCX_P0738 -->
│
<!-- DOCX_P0739 -->
├── (Có thưởng lớn / Quyết toán năm) ──► [6. GM Approve]
<!-- DOCX_P0740 -->
│ │
<!-- DOCX_P0741 -->
▼ (Đạt trạng thái VERIFIED / APPROVED) ▼
<!-- DOCX_P0742 -->
[Niêm phong Sổ cái Lương ──► Phát hành Payslip (M05.06) ──► Chuyển khoản Ngân hàng]
<!-- DOCX_P0743 -->
## Workflow duyệt & Ma trận trạng thái (State Machine)
<!-- DOCX_P0744 -->
Chuỗi trạng thái kỳ lương:
<!-- DOCX_P0745 -->
Draft⟶Pending HR Review⟶HR Approved⟶Pending FIN Verification⟶FIN Verified⟶GM Approved⟶Disbursed (Đã chi trả)
<!-- DOCX_P0746 -->
Nguyên tắc từ chối (Rejection & Return): Bất kỳ cấp nào trong chuỗi từ chối phê duyệt bắt buộc phải nhập lý do từ chối (Rejection Comments). Bảng lương lập tức quay về trạng thái Rejected / Draft tại Chuyên viên Lương; toàn bộ các bước duyệt trước đó bị hủy bỏ và phải duyệt lại từ đầu sau khi hiệu chỉnh.
<!-- DOCX_P0747 -->
Nguyên tắc niêm phong (Freeze Rule): Khi ở trạng thái Pending FIN Verification trở đi, toàn bộ giao diện bảng lương chuyển sang chế độ Chỉ đọc (Read-only); các nút tính toán lại (Calculate) hoặc nhập bù bị vô hiệu hóa hoàn toàn.
<!-- DOCX_P0748 -->
Chứng thư bắt buộc (Mandatory Digital Signature):
<!-- DOCX_P0749 -->
- Căn cứ quy định an toàn hệ thống tài chính của dự án, mọi thao tác phê duyệt, thẩm định (Review / Approval) đối với Bảng lương tại các cấp: HR Manager, Finance Manager (FM) và Tổng Giám đốc (GM) bắt buộc phải được xác thực và đóng dấu bằng Chứng thư số (Digital Signature).
<!-- DOCX_P0750 -->
- Hệ thống hỗ trợ tích hợp chữ ký số nội bộ (Internal CA) hoặc chứng thư số công cộng được cấp phép bởi Bộ Thông tin & Truyền thông (Government-licensed Public CA).
<!-- DOCX_P0751 -->
- Ngay khi ký số thành công, file bảng lương tổng hợp và các lệnh chi ngân sách sẽ được niêm phong mật mã (Cryptographically Sealed), chống chối bỏ (Non-repudiation) và ngăn chặn mọi hành vi can thiệp trái phép vào cơ sở dữ liệu.
<!-- DOCX_P0753 -->
## Use Cases chi tiết
<!-- DOCX_P0754 -->
Danh sách Use Cases
<!-- DOCX_TABLE_031 -->
| STT | Mã Use Case | Tên Use Case | Màn hình / Giao diện hiển thị |
| --- | --- | --- | --- |
| 1 | UC-VER-01 | HR Supervisor rà soát & Xác nhận sơ bộ | Màn hình Rà soát Lương nội bộ HR |
| 2 | UC-VER-02 | HR Manager phê duyệt bảng lương cấp phòng ban | Màn hình Phê duyệt Lương HR Manager |
| 3 | UC-VER-03 | Finance PIC đối soát Trung tâm chi phí (Cost Center) | Màn hình Thẩm định Chi phí Tài chính (FIN Check) |
| 4 | UC-VER-04 | Finance Manager thực hiện FIN Verification | Màn hình Xác nhận Tài chính (FIN Verification) |
| 5 | UC-VER-05 | General Manager phê duyệt lệnh chi ngân sách | Màn hình Phê duyệt Lệnh chi lương GM |
| 6 | UC-VER-06 | Mở khóa bảng lương có kiểm toán (Reopen Payroll) | Pop-up Mở khóa Bảng lương (Reopen Dialog) |
<!-- DOCX_P0755 -->
### HR Supervisor rà soát & xác nhận sơ bộ
<!-- DOCX_P0756 -->
Giải thích: Cấp kiểm tra đầu tiên sau khi Chuyên viên Lương khóa sổ bảng lương: HR Supervisor rà soát tổng quát các chỉ số tổng, kiểm tra danh sách cảnh báo trước khi trình HR Manager phê duyệt.
<!-- DOCX_P0757 -->
Mô tả:
<!-- DOCX_P0758 -->
Actor: HR Supervisor (Giám sát Nhân sự).
<!-- DOCX_P0759 -->
Trigger: Nhận email thông báo 'Lock Salary thành công' từ hệ thống.
<!-- DOCX_P0760 -->
Điều kiện trước: Bảng lương ở trạng thái Sealed / Pending HR Review.
<!-- DOCX_P0761 -->
Luồng chính:
<!-- DOCX_P0762 -->
1. Người dùng mở màn hình Rà soát Lương nội bộ HR.
<!-- DOCX_P0763 -->
2. Kiểm tra các chỉ số tổng: tổng headcount, tổng Gross, tổng Net, tổng thuế TNCN, tổng bảo hiểm.
<!-- DOCX_P0764 -->
3. Kiểm tra danh sách cảnh báo (lương âm, thiếu hồ sơ thuế, chênh lệch OT).
<!-- DOCX_P0765 -->
4. Bấm Approve để chuyển bước HR Manager.
<!-- DOCX_P0766 -->
5. Hoặc bấm Reject kèm lý do bắt buộc — bảng lương quay về Draft.
<!-- DOCX_P0767 -->
Điều kiện sau: Bảng lương chuyển sang trạng thái Pending HR Manager hoặc bị trả về Draft.
<!-- DOCX_P0768 -->
Ngoại lệ: Reject → hệ thống hủy các bước đã duyệt và bảng về Draft để HR xử lý lại.
<!-- DOCX_P0769 -->
Workflow: Bước 1 của chuỗi FIN Verification (sau Lock Salary).
<!-- DOCX_P0770 -->
Ràng buộc chính: Chỉ rà soát chế độ read-only; mọi hành động approve/reject đều ghi audit kèm lý do.
<!-- DOCX_P0771 -->
Fields — Màn hình Rà soát Lương nội bộ HR:
<!-- DOCX_TABLE_032 -->
| STT | Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả & Ràng buộc nghiệp vụ |
| --- | --- | --- | --- | --- |
| 1 | Total Headcount | Số | Hiển thị | Tổng nhân sự trên bảng lương kỳ |
| 2 | Total Gross / Net | Currency | Hiển thị | Tổng quỹ lương gộp và thực nhận |
| 3 | Total PIT / SI | Currency | Hiển thị | Tổng thuế TNCN và bảo hiểm trích nộp |
| 4 | Warning List | Data Grid | Hiển thị | Các cảnh báo số liệu cần xử lý |
| 5 | Approve / Reject | Button Group | Thao tác | Reject bắt buộc nhập lý do |
<!-- DOCX_P0772 -->
### HR Manager phê duyệt bảng lương cấp phòng ban
<!-- DOCX_P0773 -->
Màn hình / UI: Màn hình Phê duyệt Lương HR Manager
<!-- DOCX_P0774 -->
Giải thích: HR Manager phê duyệt bảng lương ở cấp phòng ban trước khi chuyển giao cho khối Tài chính đối soát. Bước này bắt buộc xác thực bằng chữ ký số.
<!-- DOCX_P0775 -->
Mô tả:
<!-- DOCX_P0776 -->
Actor: HR Manager (Trưởng phòng Nhân sự).
<!-- DOCX_P0777 -->
Trigger: Nhận thông báo bảng lương đã được HR Supervisor xác nhận sơ bộ.
<!-- DOCX_P0778 -->
Điều kiện trước: Bảng lương ở trạng thái Pending HR Manager.
<!-- DOCX_P0779 -->
Luồng chính:
<!-- DOCX_P0780 -->
1. Người dùng mở màn hình Phê duyệt Lương HR Manager.
<!-- DOCX_P0781 -->
2. Kiểm tra bảng tổng hợp và các cảnh báo ngoại lệ đã xử lý.
<!-- DOCX_P0782 -->
3. Bấm Approve — hệ thống yêu cầu chữ ký số xác nhận.
<!-- DOCX_P0783 -->
4. Sau khi ký thành công, bảng lương chuyển sang Finance PIC đối soát.
<!-- DOCX_P0784 -->
5. Hoặc bấm Reject kèm lý do bắt buộc — bảng lương quay về Draft.
<!-- DOCX_P0785 -->
Điều kiện sau: Bảng lương chuyển sang khối Tài chính hoặc bị trả về Draft.
<!-- DOCX_P0786 -->
Ngoại lệ: Ký số thất bại → không chuyển bước, giữ nguyên trạng thái chờ.
<!-- DOCX_P0787 -->
Workflow: Bước 2 của chuỗi FIN Verification.
<!-- DOCX_P0788 -->
Ràng buộc chính: Chữ ký số bắt buộc tại bước này; không được sửa số liệu bảng lương trong quá trình duyệt.
<!-- DOCX_P0789 -->
Fields — Màn hình Phê duyệt Lương HR Manager:
<!-- DOCX_TABLE_033 -->
| STT | Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả & Ràng buộc nghiệp vụ |
| --- | --- | --- | --- | --- |
| 1 | Payroll Period | MonthPicker | Có | Kỳ lương cần phê duyệt |
| 2 | Summary Dashboard | Data Grid | Hiển thị | Headcount, Gross, Net, PIT, SI theo HL/HV |
| 3 | Digital Signature | Signature Control | Bắt buộc | Xác thực chữ ký số trước khi duyệt |
| 4 | Approve / Reject | Button Group | Thao tác | Reject bắt buộc nhập lý do |
<!-- DOCX_P0790 -->
### Finance PIC đối soát Trung tâm chi phí
<!-- DOCX_P0791 -->
Màn hình / UI: Màn hình Thẩm định Chi phí Tài chính (FIN Check)
<!-- DOCX_P0792 -->
Giải thích: Finance PIC đối soát chi phí lương theo Cost Center, bóc tách chi tiết cho Hoang Long JOC và Hoan Vu JOC trước khi trình Phó phòng Tài chính (DFM) thẩm định.
<!-- DOCX_P0793 -->
Mô tả:
<!-- DOCX_P0794 -->
Actor: Finance PIC (Chuyên viên Tài chính / Cost Accountant).
<!-- DOCX_P0795 -->
Trigger: Nhận thông báo bảng lương đã được HR Manager chuyển giao sang khối Tài chính.
<!-- DOCX_P0796 -->
Điều kiện trước: Bảng lương ở trạng thái Pending FIN Check; người dùng được gán vai trò FIN Payroll Verification.
<!-- DOCX_P0797 -->
Luồng chính:
<!-- DOCX_P0798 -->
1. Người dùng mở màn hình FIN Check, chọn kỳ lương và phạm vi công ty.
<!-- DOCX_P0799 -->
2. Xem bảng phân bổ chi phí theo Cost Center / Project Code.
<!-- DOCX_P0800 -->
3. Đối chiếu quỹ lương, tiền OT, phụ cấp theo HL JOC / HV JOC.
<!-- DOCX_P0801 -->
4. Xác nhận số liệu khớp — chuyển bước DFM thẩm định.
<!-- DOCX_P0802 -->
5. Hoặc trả về kèm biên bản sai lệch chi tiết.
<!-- DOCX_P0803 -->
Điều kiện sau: Kết quả đối soát được ghi nhận; bảng lương chuyển bước tiếp theo hoặc bị trả về khối HR.
<!-- DOCX_P0804 -->
Ngoại lệ: Số liệu lệch → trả về, bắt buộc ghi biên bản sai lệch chi tiết.
<!-- DOCX_P0805 -->
Workflow: Bước 3 của chuỗi FIN Verification.
<!-- DOCX_P0806 -->
Ràng buộc chính: Chỉ người được gán vai trò FIN Payroll Verification mới truy cập màn hình này.
<!-- DOCX_P0807 -->
Bảng Fields của màn hình FIN Check đã có sẵn trong tài liệu gốc — không chèn thêm.
<!-- DOCX_P0808 -->
### Finance Manager thực hiện FIN Verification
<!-- DOCX_P0809 -->
Giải thích: Trưởng phòng Tài chính (Finance Manager) thực hiện bước thẩm tra tài chính tối cao đối với toàn bộ số liệu bảng lương, nghĩa vụ trích nộp thuế TNCN và bảo hiểm bắt buộc của hai pháp nhân Hoang Long và Hoan Vu trước khi niêm phong chi trả.
<!-- DOCX_P0810 -->
Mô tả:
<!-- DOCX_P0811 -->
Actor: Trưởng phòng Tài chính (FM / tài khoản kiểm thử t-fin-lm1).
<!-- DOCX_P0812 -->
Trigger: Nhận email thông báo và thông báo trên hệ thống khi DFM hoàn tất thẩm định trung gian.
<!-- DOCX_P0813 -->
Điều kiện trước: Bảng lương đạt trạng thái Pending FM Verification.
<!-- DOCX_P0814 -->
Luồng chính:
<!-- DOCX_P0815 -->
Người dùng mở màn hình FIN Verification.
<!-- DOCX_P0816 -->
Chọn kỳ lương cần thẩm định (Month / Year / Company).
<!-- DOCX_P0817 -->
Hệ thống hiển thị bảng Dashboard đối soát tổng quan:
<!-- DOCX_P0818 -->
Tổng số lượng nhân sự hưởng lương trong kỳ.
<!-- DOCX_P0819 -->
Tổng quỹ lương Gross và Tổng số tiền chuyển khoản Net Take Home.
<!-- DOCX_P0820 -->
Tổng tiền làm thêm giờ (OT) phân bổ theo HL JOC và HV JOC.
<!-- DOCX_P0821 -->
Bảng kê phân bổ chi phí theo từng Cost Center / Project Code.
<!-- DOCX_P0822 -->
Báo cáo nghĩa vụ nộp BHXH - BHYT - BHTN và thuế TNCN.
<!-- DOCX_P0823 -->
FM kiểm tra tính khớp đúng số liệu:
<!-- DOCX_P0824 -->
Nếu đồng ý: Bấm nút FIN Verify & Confirm. Nhập ghi chú thẩm định và ký duyệt số bằng chữ ký điện tử hệ thống. Trạng thái chuyển thành FIN Verified.
<!-- DOCX_P0825 -->
Nếu không đồng ý: Bấm nút Reject / Return to HR. Bắt buộc nhập biên bản sai sót chi tiết. Trạng thái bảng lương chuyển về Rejected.
<!-- DOCX_P0826 -->
Điều kiện sau: Kỳ lương đạt trạng thái xác nhận tài chính chính thức; sẵn sàng chuyển sang bước GM duyệt lệnh chi hoặc phát hành phiếu lương.
<!-- DOCX_TABLE_034 -->
| STT | Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả & Ràng buộc nghiệp vụ |
| --- | --- | --- | --- | --- |
| 1 | Company Scope | Dropdown | Có | Phạm vi công ty đối soát: Hoang Long JOC, Hoan Vu JOC hoặc Both. |
| 2 | Target Payroll Month | MonthPicker (MM/YYYY) | Có | Tháng/năm của kỳ lương cần thực hiện đối soát. |
| 3 | Total Headcount | Integer | Hiển thị | Tổng số nhân sự có dữ liệu trên bảng lương của kỳ được chọn. |
| 4 | Total Gross Budget | Currency | Hiển thị | Tổng chi phí thu nhập gộp của toàn bộ nhân sự trong phạm vi đối soát. |
| 5 | Total Net Take Home | Currency | Hiển thị | Tổng số tiền thực tế phải chi trả/chuyển khoản cho người lao động. |
| 6 | Total PIT Liability | Currency | Hiển thị | Tổng số thuế TNCN phải khấu trừ/nộp cho cơ quan thuế của kỳ lương. |
| 7 | Total Insurance Fund | Currency | Hiển thị | Tổng nghĩa vụ bảo hiểm của kỳ, bao gồm phần người lao động và phần doanh nghiệp chịu. |
| 8 | Cost Center Matrix | Data Grid | Hiển thị | Bảng phân rã chi phí theo từng Account Code/Cost Center, phục vụ đối chiếu với ngân sách và hạch toán. |
| 9 | Audit Log History | Data Grid | Hiển thị | Lịch sử thao tác và phê duyệt của các cấp HR trước đó, bao gồm người thực hiện, thời điểm, hành động và trạng thái. |
| 10 | FM Verification Action | Button Group | Thao tác | FIN Verify để xác nhận kết quả đối soát; Reject yêu cầu nhập lý do từ chối trước khi thực hiện. |
<!-- DOCX_P0829 -->
### General Manager phê duyệt lệnh chi ngân sách
<!-- DOCX_P0830 -->
Giải thích: General Manager phê duyệt cuối cùng việc xuất quỹ chi trả lương và các đợt thưởng lớn trước khi niêm phong sổ cái và phát hành phiếu lương. Bước này bắt buộc xác thực bằng chữ ký số.
<!-- DOCX_P0831 -->
Mô tả:
<!-- DOCX_P0832 -->
Actor: General Manager (Tổng Giám đốc).
<!-- DOCX_P0833 -->
Trigger: Nhận trình duyệt từ Finance Manager khi kỳ lương có thưởng lớn hoặc quyết toán năm.
<!-- DOCX_P0834 -->
Điều kiện trước: Bảng lương ở trạng thái FIN Verified; phát sinh điều kiện cần GM phê duyệt lệnh chi.
<!-- DOCX_P0835 -->
Luồng chính:
<!-- DOCX_P0836 -->
1. Người dùng mở màn hình Phê duyệt Lệnh chi lương GM.
<!-- DOCX_P0837 -->
2. Xem tóm tắt quỹ lương, tổng Net Take Home và lệnh chi ngân sách.
<!-- DOCX_P0838 -->
3. Bấm Approve và thực hiện chữ ký số xác nhận.
<!-- DOCX_P0839 -->
4. Hệ thống niêm phong sổ cái lương và kích hoạt phát hành phiếu lương.
<!-- DOCX_P0840 -->
5. Hoặc bấm Reject kèm lý do — bảng lương quay về khối Tài chính/HR.
<!-- DOCX_P0841 -->
Điều kiện sau: Lệnh chi được phê duyệt; sổ cái lương được niêm phong; payslip sẵn sàng phát hành.
<!-- DOCX_P0842 -->
Ngoại lệ: Ký số thất bại → không phê duyệt, giữ nguyên trạng thái chờ.
<!-- DOCX_P0843 -->
Workflow: Bước cuối (có điều kiện) của chuỗi FIN Verification.
<!-- DOCX_P0844 -->
Ràng buộc chính: Chữ ký số bắt buộc; sau khi phê duyệt không được sửa đổi bảng lương (trừ Reopen có kiểm toán).
<!-- DOCX_P0845 -->
Fields — Màn hình Phê duyệt Lệnh chi lương GM:
<!-- DOCX_TABLE_035 -->
| STT | Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả & Ràng buộc nghiệp vụ |
| --- | --- | --- | --- | --- |
| 1 | Payment Request | Data Grid | Hiển thị | Tóm tắt quỹ lương và lệnh chi ngân sách |
| 2 | Total Net Take Home | Currency | Hiển thị | Tổng số tiền chuyển khoản nhân viên |
| 3 | Digital Signature | Signature Control | Bắt buộc | Xác thực chữ ký số trước khi duyệt |
| 4 | Approve / Reject | Button Group | Thao tác | Reject bắt buộc nhập lý do |
<!-- DOCX_P0846 -->
Ghi chú — cần khách hàng xác nhận: Cần xác nhận điều kiện kích hoạt bước GM: mọi kỳ lương hay chỉ kỳ có thưởng lớn/quyết toán năm.
<!-- DOCX_P0847 -->
### Mở khóa bảng lương có kiểm toán (Reopen Payroll)
<!-- DOCX_P0848 -->
Giải thích: Cung cấp thẩm quyền đặc biệt cho HR Manager hoặc Finance Manager mở khóa một kỳ lương đã bị khóa sổ khi phát hiện sai phạm nghiêm trọng cần điều chỉnh gấp.
<!-- DOCX_P0849 -->
Mô tả:
<!-- DOCX_P0850 -->
Actor: HR Manager / Finance Manager.
<!-- DOCX_P0851 -->
Điều kiện trước: Bảng lương đang ở trạng thái Locked hoặc FIN Verified nhưng chưa chuyển tiền qua ngân hàng (chưa Disbursed).
<!-- DOCX_P0852 -->
Luồng chính:
<!-- DOCX_P0853 -->
Người dùng tìm kiếm kỳ lương đã khóa, bấm nút Reopen Payroll.
<!-- DOCX_P0854 -->
Hệ thống hiển thị Pop-up cảnh báo bảo mật nghiêm trọng.
<!-- DOCX_P0855 -->
Bắt buộc nhập Lý do mở khóa (Reopen Reason, tối thiểu 50 ký tự) và đính kèm văn bản phê duyệt điều chỉnh của Ban Giám đốc.
<!-- DOCX_P0856 -->
Người dùng xác nhận mở khóa.
<!-- DOCX_P0857 -->
Hệ thống thu hồi toàn bộ các chữ ký phê duyệt trước đó, chuyển trạng thái về Draft.
<!-- DOCX_P0858 -->
Ghi vết toàn bộ hành động (User ID, IP, Thời gian, Lý do, File văn bản) vào Sổ nhật ký kiểm toán hệ thống (Audit Trail) và gửi email cảnh báo đỏ tới GM, FM, HR Manager.
<!-- DOCX_P0859 -->
Ràng buộc chính: Không cho phép Reopen đối với kỳ lương đã thực hiện chi trả qua ngân hàng thành công (Disbursed); các sai sót sau giải ngân bắt buộc phải xử lý bằng cơ chế truy thu/truy lĩnh (Payback Engine) ở kỳ lương tiếp theo.
<!-- DOCX_P0860 -->
# M05.06 — QUẢN LÝ & PHÁT HÀNH PHIẾU LƯƠNG ĐIỆN TỬ (PAYSLIP MANAGEMENT & DISTRIBUTION)
<!-- DOCX_P0861 -->
## Mục đích
<!-- DOCX_P0862 -->
Quản lý vòng đời sinh, đóng gói, bảo mật và phát hành Phiếu lương điện tử (Electronic Payslip) cho từng người lao động:
<!-- DOCX_P0863 -->
Tự động sinh Phiếu lương (Payslip Generation): Chuyển đổi dữ liệu từ dòng lương đã khóa của từng cá nhân thành biểu mẫu phiếu lương trực quan, bóc tách rành mạch: Lương cơ bản, Ngày công thực tế, Chi tiết làm thêm giờ (OT tách thuế / miễn thuế), Phụ cấp biển, Phụ cấp thường xuyên, Khoản khấu trừ bảo hiểm, Thuế TNCN và Số tiền thực nhận.
<!-- DOCX_P0864 -->
Bảo mật tệp đính kèm (PDF Encryption): Tự động sinh file PDF phiếu lương được đặt mật khẩu bảo vệ riêng cho từng cá nhân (mặc định định dạng mã hóa: 4 số cuối CCCD + Ngày tháng năm sinh) ngăn chặn lộ lọt thông tin thu nhập.
<!-- DOCX_P0865 -->
Ghi chú — cần khách hàng xác nhận: Quy tắc mật khẩu PDF '4 số cuối CCCD + ngày tháng năm sinh' tiềm ẩn rủi ro bảo mật dữ liệu cá nhân (PDPD). Đề xuất: mật khẩu ngẫu nhiên gửi qua kênh riêng (SMS/email thứ hai) — cần khách chốt.
<!-- DOCX_P0866 -->
Phát hành hàng loạt qua Email (Bulk Distribution): Hệ thống tự động gửi email thông báo kèm phiếu lương mã hóa tới email công ty/cá nhân của nhân viên theo lịch định sẵn.
<!-- DOCX_P0867 -->
Theo dõi trạng thái gửi nhận (Delivery Tracking): Giám sát trạng thái gửi phiếu lương (Sent, Delivered, Failed, Opened) và hỗ trợ gửi lại (Resend).
<!-- DOCX_P0868 -->
Cổng thông tin tra cứu tự phục vụ (Employee Self-Service - ESS): Nhân viên đăng nhập vào hệ thống HRM để xem và tải về lịch sử toàn bộ phiếu lương các tháng trong quá khứ.
<!-- DOCX_P0869 -->
## Actors
<!-- DOCX_P0870 -->
Nhân viên (Employee/Staff), Chuyên viên Lương (Payroll Specialist), HR Manager và Nền tảng gửi tin nhắn EAP (Notification Service) — xem Mục 2.1.
<!-- DOCX_P0871 -->
## Sơ đồ quy trình (Workflow Diagram)
<!-- DOCX_P0872 -->
[Bảng lương đạt trạng thái FIN VERIFIED / APPROVED]
<!-- DOCX_P0873 -->
│
<!-- DOCX_P0874 -->
▼
<!-- DOCX_P0875 -->
[HR bấm "Generate Payslips" ──► Tự động tạo bản ghi Payslip từng cá nhân]
<!-- DOCX_P0876 -->
│
<!-- DOCX_P0877 -->
▼
<!-- DOCX_P0878 -->
[Hệ thống mã hóa PDF cá nhân hóa (Password = CCCD + DOB)]
<!-- DOCX_P0879 -->
│
<!-- DOCX_P0880 -->
▼
<!-- DOCX_P0881 -->
[HR kiểm tra & bấm "Send Payslips via Email"]
<!-- DOCX_P0882 -->
│
<!-- DOCX_P0883 -->
├──► [Nhân viên nhận email kèm file PDF mã hóa]
<!-- DOCX_P0884 -->
│
<!-- DOCX_P0885 -->
▼
<!-- DOCX_P0886 -->
[Cập nhật trạng thái Delivery Tracking: Sent / Delivered]
<!-- DOCX_P0887 -->
│
<!-- DOCX_P0888 -->
▼
<!-- DOCX_P0889 -->
[Lưu trữ trên cổng My Payslip phục vụ nhân viên tự tra cứu]
<!-- DOCX_P0890 -->
## Use Cases chi tiết
<!-- DOCX_P0891 -->
Business Rules (M05.06):
<!-- DOCX_TABLE_036 -->
| Tên Quy tắc | Chi tiết Quy tắc Nghiệp vụ |
| --- | --- |
| Mã hóa PDF | PDF phiếu lương bắt buộc mã hóa (AES-256); quy tắc mật khẩu do khách chốt (đề xuất mật khẩu ngẫu nhiên thay vì CCCD+DOB). |
| Vòng đời gửi | Trạng thái: Sent → Delivered / Failed; Opened chỉ để tham khảo; Resend có audit. |
| Phân quyền | Nhân viên chỉ xem phiếu lương của chính mình; Payroll Specialist/HR Manager mới được gửi hàng loạt. |
| Lưu trữ | Payslip lưu trữ theo retention chốt với khách (đề xuất theo quy định kế toán 10 năm). |
<!-- DOCX_P0892 -->
Ma trận Email (M05.06):
<!-- DOCX_TABLE_037 -->
| Sự kiện phát sinh | Người nhận (To) | Người nhận (CC) |
| --- | --- | --- |
| Phát hành phiếu lương tháng | Từng nhân viên (email cá nhân) | Không CC (bảo mật) |
| Gửi phiếu lương thất bại | Payroll Specialist | HR Manager |
| Nhân viên yêu cầu gửi lại | Nhân viên yêu cầu | Payroll Specialist |
<!-- DOCX_P0893 -->
Danh sách Use Cases
<!-- DOCX_TABLE_038 -->
| STT | Mã Use Case | Tên Use Case | Màn hình / Giao diện hiển thị |
| --- | --- | --- | --- |
| 1 | UC-PSL-01 | Tự động kết xuất Phiếu lương điện tử hàng loạt | Màn hình Quản lý Phiếu lương (Payslip Distribution Center) |
| 2 | UC-PSL-02 | Gửi phiếu lương mã hóa qua Email nhân viên | Màn hình Quản lý Phiếu lương (Nút Send Email) |
| 3 | UC-PSL-03 | Giám sát tiến độ & Trạng thái phát hành phiếu lương | Bảng Delivery Tracking & Resend Queue |
| 4 | UC-PSL-04 | Nhân viên tra cứu & Tải phiếu lương cá nhân | Cổng tra cứu Phiếu lương của tôi (My Payslip Portal) |
<!-- DOCX_P0894 -->
### Tự động kết xuất phiếu lương điện tử hàng loạt
<!-- DOCX_P0895 -->
Giải thích: Sinh hàng loạt file PDF phiếu lương cho toàn bộ nhân viên từ bảng lương đã duyệt, đặt mật khẩu bảo vệ theo quy tắc đã chốt và lưu trữ phiên bản cho từng kỳ, đảm bảo dữ liệu phiếu lương giữ nguyên theo snapshot kỳ lương.
<!-- DOCX_P0896 -->
Mô tả:
<!-- DOCX_P0897 -->
Actor: Chuyên viên Lương (Payroll Specialist).
<!-- DOCX_P0898 -->
Trigger: Sau khi bảng lương đạt trạng thái FIN Verified / Approved.
<!-- DOCX_P0899 -->
Điều kiện trước: Bảng lương đã duyệt; mẫu phiếu lương (template) đã được cấu hình.
<!-- DOCX_P0900 -->
Luồng chính:
<!-- DOCX_P0901 -->
1. Người dùng mở Payslip Distribution Center và chọn kỳ lương cần kết xuất.
<!-- DOCX_P0902 -->
2. Bấm Generate Payslips.
<!-- DOCX_P0903 -->
3. Hệ thống sinh PDF cho từng nhân viên theo 5 khối chuẩn: thông tin chung, ngày giờ công, thu nhập, khấu trừ, thực nhận.
<!-- DOCX_P0904 -->
4. Hệ thống đặt mật khẩu bảo vệ theo quy tắc đã chốt với khách hàng.
<!-- DOCX_P0905 -->
5. Lưu trữ file và ghi log; hiển thị tiến độ sinh cho người dùng.
<!-- DOCX_P0906 -->
Điều kiện sau: Danh sách phiếu lương sẵn sàng phát hành; file PDF giữ snapshot dữ liệu của kỳ lương đã chốt.
<!-- DOCX_P0907 -->
Ngoại lệ: Bảng lương chưa duyệt → chặn sinh. Nhân viên thiếu email → đưa vào danh sách chờ xử lý riêng.
<!-- DOCX_P0908 -->
Workflow: Không cần duyệt — thao tác của Chuyên viên Lương, có ghi log.
<!-- DOCX_P0909 -->
Ràng buộc chính: PDF phiếu lương giữ snapshot kỳ lương đã chốt, không tái tính từ dữ liệu master; quy tắc mật khẩu theo cấu hình bảo mật đã chốt.
<!-- DOCX_P0910 -->
Fields — Màn hình Quản lý Phiếu lương (Payslip Distribution Center):
<!-- DOCX_TABLE_039 -->
| STT | Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả & Ràng buộc nghiệp vụ |
| --- | --- | --- | --- | --- |
| 1 | Payroll Period | MonthPicker | Có | Kỳ lương cần kết xuất phiếu lương |
| 2 | Generate Payslips | Button | Thao tác | Kích hoạt job sinh hàng loạt |
| 3 | Progress | Progress Bar | Hiển thị | Tiến độ sinh PDF |
| 4 | Payslip Grid | Data Grid | Hiển thị | Emp ID, Full Name, Status, File |
| 5 | Pending List | Data Grid | Hiển thị | Nhân viên thiếu email cần xử lý |
<!-- DOCX_P0911 -->
### Gửi phiếu lương mã hóa qua Email nhân viên (Send Encrypted Payslip)
<!-- DOCX_P0912 -->
Giải thích: Cung cấp tính năng gửi hàng loạt phiếu lương qua hòm thư điện tử của nhân viên với cơ chế mã hóa mật khẩu bảo vệ tệp tin đính kèm.
<!-- DOCX_P0913 -->
Mô tả:
<!-- DOCX_P0914 -->
Actor: Chuyên viên Lương (Payroll Specialist).
<!-- DOCX_P0915 -->
Trigger: Sau khi bảng lương được phê duyệt hoàn tất và sẵn sàng công bố.
<!-- DOCX_P0916 -->
Điều kiện trước: Bảng lương đạt trạng thái FIN Verified / Approved; danh sách Payslip đã được tạo.
<!-- DOCX_P0917 -->
Luồng chính:
<!-- DOCX_P0918 -->
Người dùng mở màn hình Payslip Distribution Center, chọn kỳ lương cần phát hành.
<!-- DOCX_P0919 -->
Chọn phạm vi gửi: Toàn công ty hoặc Lọc theo từng phòng ban.
<!-- DOCX_P0920 -->
Người dùng chọn mẫu Email template (Tiêu đề, nội dung hướng dẫn mở mật khẩu).
<!-- DOCX_P0921 -->
Bấm Dispatch Emails.
<!-- DOCX_P0922 -->
Hệ thống kích hoạt Background Worker:
<!-- DOCX_P0923 -->
Lấy file PDF phiếu lương của từng cá nhân.
<!-- DOCX_P0924 -->
Đặt mật khẩu mở file bằng thuật toán mã hóa AES-256.
<!-- DOCX_P0925 -->
Đẩy email vào hàng đợi gửi tin tự động.
<!-- DOCX_P0926 -->
Cập nhật trạng thái gửi thành công/thất bại theo thời gian thực.
<!-- DOCX_P0927 -->
Điều kiện sau: Nhân viên nhận được email thông báo phiếu lương; hệ thống ghi log kiểm toán.
<!-- DOCX_P0928 -->
### Giám sát tiến độ & trạng thái phát hành phiếu lương
<!-- DOCX_P0929 -->
Giải thích: Theo dõi trạng thái gửi phiếu lương (Sent, Delivered, Failed, Opened) theo thời gian thực và hỗ trợ gửi lại cho từng cá nhân với đầy đủ kiểm toán.
<!-- DOCX_P0930 -->
Mô tả:
<!-- DOCX_P0931 -->
Actor: Chuyên viên Lương (Payroll Specialist), HR Manager.
<!-- DOCX_P0932 -->
Trigger: Sau khi kích hoạt gửi email phiếu lương hàng loạt, cần giám sát kết quả phát hành.
<!-- DOCX_P0933 -->
Điều kiện trước: Đợt phát hành phiếu lương của kỳ đã được kích hoạt.
<!-- DOCX_P0934 -->
Luồng chính:
<!-- DOCX_P0935 -->
1. Người dùng mở bảng Delivery Tracking & Resend Queue.
<!-- DOCX_P0936 -->
2. Lọc theo kỳ lương, phòng ban và trạng thái gửi.
<!-- DOCX_P0937 -->
3. Xem danh sách gửi thất bại kèm lý do lỗi.
<!-- DOCX_P0938 -->
4. Chọn Resend cho nhân viên cụ thể.
<!-- DOCX_P0939 -->
5. Hệ thống ghi log resend: người thực hiện, thời điểm, lý do.
<!-- DOCX_P0940 -->
Điều kiện sau: Trạng thái phát hành được cập nhật đầy đủ; mọi lượt gửi lại đều được ghi log.
<!-- DOCX_P0941 -->
Ngoại lệ: Email nhân viên không tồn tại → chặn resend và cảnh báo cập nhật hồ sơ M02.
<!-- DOCX_P0942 -->
Workflow: Không cần duyệt — giám sát và thao tác gửi lại có audit.
<!-- DOCX_P0943 -->
Ràng buộc chính: Resend phải ghi audit; hệ thống không được gửi nhầm phiếu lương sang email của người khác.
<!-- DOCX_P0944 -->
Fields — Bảng Delivery Tracking & Resend Queue:
<!-- DOCX_TABLE_040 -->
| STT | Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả & Ràng buộc nghiệp vụ |
| --- | --- | --- | --- | --- |
| 1 | Filter Period / Dept | MonthPicker / Dropdown | Không | Lọc theo kỳ lương và phòng ban |
| 2 | Delivery Status | Dropdown | Không | Sent / Delivered / Failed / Opened |
| 3 | Tracking Grid | Data Grid | Hiển thị | Emp ID, Email, Status, Sent Time, Fail Reason |
| 4 | Resend | Button | Thao tác | Gửi lại phiếu lương; ghi audit |
<!-- DOCX_P0946 -->
### Nhân viên tra cứu & Tải phiếu lương cá nhân (My Payslip Portal)
<!-- DOCX_P0947 -->
Giải thích: Cho phép người lao động chủ động đăng nhập vào tài khoản cá nhân trên HRM để xem trực quan chi tiết phiếu lương hàng tháng và tải về file PDF.
<!-- DOCX_P0948 -->
Mô tả:
<!-- DOCX_P0949 -->
Actor: Mọi nhân viên (Employee / Staff).
<!-- DOCX_P0950 -->
Luồng chính:
<!-- DOCX_P0951 -->
Nhân viên đăng nhập vào hệ thống HRM, truy cập menu My Profile → My Payslip.
<!-- DOCX_P0952 -->
Chọn Năm và Tháng cần tra cứu.
<!-- DOCX_P0953 -->
Hệ thống hiển thị giao diện Phiếu lương điện tử (Read-only) gồm 5 khối thông tin chuẩn:
<!-- DOCX_P0954 -->
Khối 1: Thông tin chung: Mã NV, Họ tên, Chức vụ, Phòng ban, Nơi làm việc (Onshore / Offshore), Số tài khoản ngân hàng, Mã số thuế, Số người phụ thuộc.
<!-- DOCX_P0955 -->
Khối 2: Ngày giờ công (từ Timesheet): Số ngày làm việc chuẩn, Ngày thực làm, Ngày đi biển, Chi tiết giờ OT theo từng hệ số.
<!-- DOCX_P0956 -->
Khối 3: Thu nhập (Gross): Lương hợp đồng, Lương thực tế theo ngày công, Phụ cấp giàn khoan (miễn thuế), Tiền OT (tách rõ phần chịu thuế và phần miễn thuế), Phụ cấp chức vụ/điện thoại, Tiền thưởng (Tháng 13 / KPI nếu có).
<!-- DOCX_P0957 -->
Khối 4: Khấu trừ (Deductions): Trích nộp BHXH (8%), BHYT (1.5%), BHTN (1%), Thuế TNCN tạm khấu trừ trong tháng, Đoàn phí công đoàn.
<!-- DOCX_P0958 -->
Khối 5: Thực nhận cuối cùng (Net Take Home): Số tiền thực tế chi trả qua ngân hàng.
<!-- DOCX_P0959 -->
Nhân viên có thể bấm nút Download PDF để tải bản in có chèn ảnh chữ ký của Giám đốc Nhân sự.
<!-- DOCX_P0960 -->
Ràng buộc bảo mật: Nhân viên tuyệt đối không thể xem phiếu lương của người khác; hệ thống phân quyền chặt chẽ theo User ID phiên đăng nhập.
<!-- DOCX_P0961 -->
# M05.07 — QUYẾT TOÁN THUẾ TNCN CUỐI NĂM & BÁO CÁO PHÂN HỆ (YEAR-END PIT FINALIZATION & REPORTS)
<!-- DOCX_P0962 -->
## Mục đích
<!-- DOCX_P0963 -->
Quản lý nghiệp vụ quyết toán thuế thu nhập cá nhân hằng năm và cung cấp hệ thống báo cáo phục vụ quản trị, thanh tra thuế và kiểm toán độc lập:
<!-- DOCX_P0964 -->
Quyết toán thuế TNCN cuối năm (Year-End PIT Finalization):
<!-- DOCX_P0965 -->
Tự động tổng hợp thu nhập chịu thuế trọn năm của nhân viên làm việc đủ 12 tháng.
<!-- DOCX_P0966 -->
Căn cứ tính toán: Lũy kế Thu nhập chịu thuế 12 tháng + Tiền thưởng hiệu suất (Performance Bonus) năm hiện tại - Tiền thưởng hiệu suất năm trước.
<!-- DOCX_P0967 -->
Hỗ trợ bổ sung các khoản thu nhập chịu thuế ngoài bảng lương (phiếu voucher, quà tặng bằng hiện vật, thu nhập bổ sung do HR nhập tay).
<!-- DOCX_P0968 -->
Tự động tính toán số tiền thuế thừa (được hoàn lại) hoặc thiếu (phải nộp thêm); tự động đưa chênh lệch vào kỳ lương tháng 12 hoặc tháng 1 năm sau.
<!-- DOCX_P0969 -->
Bóc tách bảng thuế riêng cho nhân viên không làm việc đủ 12 tháng để cấp chứng từ khấu trừ thuế TNCN tự quyết toán.
<!-- DOCX_P0970 -->
Báo cáo chuyên sâu Phân hệ Lương: Cung cấp hệ thống báo cáo đa chiều phân tích quỹ lương, chi phí làm thêm giờ, biến động thu nhập theo phòng ban và đơn vị liên doanh.
<!-- DOCX_P0971 -->
## Actors
<!-- DOCX_P0972 -->
Chuyên viên Lương (Payroll Specialist), Kế toán Thuế (Tax Accountant), HR Manager, Finance Manager và Cơ quan Thuế — xem Mục 2.1.
<!-- DOCX_P0973 -->
## Use Cases chi tiết
<!-- DOCX_P0974 -->
Danh sách Use Cases
<!-- DOCX_TABLE_041 -->
| STT | Mã Use Case | Tên Use Case | Màn hình / Giao diện hiển thị |
| --- | --- | --- | --- |
| 1 | UC-TAX-01 | Khởi tạo & Tổng hợp Bảng quyết toán thuế TNCN năm | Màn hình Quyết toán Thuế TNCN (Year-End PIT Finalization) |
| 2 | UC-TAX-02 | Kê khai Thu nhập chịu thuế bổ sung ngoài bảng lương | Form Nhập Thu nhập chịu thuế ngoài bảng lương |
| 3 | UC-TAX-03 | Kết xuất Báo cáo quyết toán & Bù trừ kỳ lương | Bảng chốt Bù trừ Thuế cuối năm (PIT Adjustment) |
| 4 | UC-TAX-04 | Xuất Báo cáo Quỹ lương & Phân tích Chi phí nhân sự | Trung tâm Báo cáo Lương (Payroll Reporting Center) |
<!-- DOCX_P0975 -->
### Khởi tạo & Tổng hợp Bảng quyết toán thuế TNCN năm
<!-- DOCX_P0976 -->
Giải thích: Hệ thống tự động quét dữ liệu 12 kỳ lương trong năm tài chính để lập bảng đối soát quyết toán thuế TNCN cho nhân viên.
<!-- DOCX_P0977 -->
Mô tả:
<!-- DOCX_P0978 -->
Actor: Chuyên viên Lương / Kế toán Thuế.
<!-- DOCX_P0979 -->
Trigger: Định kỳ vào tháng 12 hàng năm hoặc tháng 1 năm kế tiếp.
<!-- DOCX_P0980 -->
Luồng chính:
<!-- DOCX_P0981 -->
Chọn Năm tính thuế (Tax Year: YYYY).
<!-- DOCX_P0982 -->
Bấm Generate Finalization.
<!-- DOCX_P0983 -->
Hệ thống phân loại danh sách nhân sự thành 2 nhóm:
<!-- DOCX_P0984 -->
Nhóm 1: Nhân sự đủ điều kiện ủy quyền quyết toán thay (Làm trọn vẹn 12 tháng tại công ty):
<!-- DOCX_P0985 -->
Tổng thu nhập chịu thuế trong năm:
<!-- DOCX_P0986 -->
Total Taxable Income=M=112Taxable SalaryM+Performance BonusNăm nay-Performance BonusNăm trước+Thu nhập ngoài lương
<!-- DOCX_P0987 -->
Thu nhập tính thuế bình quân tháng = Total Taxable Income/12.
<!-- DOCX_P0988 -->
Áp biểu thuế lũy tiến từng phần theo năm để xác định Tổng số thuế TNCN thực tế phải nộp cả năm.
<!-- DOCX_P0989 -->
Tính chênh lệch bù trừ:
<!-- DOCX_P0990 -->
PIT Finalization Adjustmen =Tổng thuế thực tế cả năm-M=112Thuế TNCN đã khấu trừ hàng tháng
<!-- DOCX_P0991 -->
Nhóm 2: Nhân sự không làm việc đủ 12 tháng trong năm tài chính:
<!-- DOCX_P0992 -->
Không thực hiện quyết toán thay.
<!-- DOCX_P0993 -->
Hệ thống trích xuất bảng tổng hợp thu nhập và số thuế đã khấu trừ riêng biệt để cấp Thư xác nhận thu nhập / Chứng từ khấu trừ thuế điện tử phục vụ người lao động tự đi quyết toán.
<!-- DOCX_P0994 -->
Hiển thị danh sách lên lưới dữ liệu quyết toán thuế.
<!-- DOCX_P0995 -->
Đẩy số tiền chênh lệch PIT Finalization Adjustment vào cột điều chỉnh thuế của bảng lương tháng chốt.
<!-- DOCX_P0996 -->
### Kê khai thu nhập chịu thuế bổ sung ngoài bảng lương
<!-- DOCX_P0997 -->
Giải thích: Cho phép nhập các khoản thu nhập chịu thuế phát sinh ngoài lương (phiếu voucher, quà tặng bằng hiện vật, thu nhập bổ sung) để cộng vào cơ sở tính quyết toán thuế TNCN cuối năm.
<!-- DOCX_P0998 -->
Mô tả:
<!-- DOCX_P0999 -->
Actor: Chuyên viên Lương (Payroll Specialist), Kế toán Thuế (Tax Accountant).
<!-- DOCX_P1000 -->
Trigger: Có phát sinh thu nhập ngoài bảng lương cần kê khai cho nhân viên.
<!-- DOCX_P1001 -->
Điều kiện trước: Nhân viên tồn tại trên M02; người dùng có quyền kê khai thu nhập.
<!-- DOCX_P1002 -->
Luồng chính:
<!-- DOCX_P1003 -->
1. Người dùng mở form Nhập thu nhập chịu thuế ngoài bảng lương.
<!-- DOCX_P1004 -->
2. Chọn nhân viên, loại thu nhập, giá trị và tháng phát sinh.
<!-- DOCX_P1005 -->
3. Đính kèm chứng từ (nếu có).
<!-- DOCX_P1006 -->
4. Bấm Lưu — khoản thu nhập được ghi nhận và cộng vào cơ sở quyết toán thuế.
<!-- DOCX_P1007 -->
Điều kiện sau: Khoản thu nhập bổ sung được ghi nhận và sẽ được cộng vào cơ sở quyết toán thuế cuối năm.
<!-- DOCX_P1008 -->
Ngoại lệ: Thiếu giá trị hoặc tháng phát sinh → chặn lưu và hiển thị lỗi.
<!-- DOCX_P1009 -->
Workflow: Không cần duyệt — kê khai bởi Kế toán Thuế/Chuyên viên Lương.
<!-- DOCX_P1010 -->
Ràng buộc chính: Mọi khoản kê khai phải kèm chứng từ và ghi audit; không được kê khai thay đổi lịch sử kỳ lương đã khóa.
<!-- DOCX_P1011 -->
Fields — Form Nhập Thu nhập chịu thuế ngoài bảng lương:
<!-- DOCX_TABLE_042 -->
| STT | Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả & Ràng buộc nghiệp vụ |
| --- | --- | --- | --- | --- |
| 1 | Emp ID / Name | Reference | Có | Nhân viên phát sinh thu nhập bổ sung |
| 2 | Income Type | Dropdown | Có | Voucher / Quà tặng hiện vật / Khác |
| 3 | Amount | Currency | Có | Giá trị thu nhập chịu thuế |
| 4 | Month | MonthPicker | Có | Tháng phát sinh thu nhập |
| 5 | Attachment | File | Không | Chứng từ liên quan |
| 6 | Audit | Data Grid | Hiển thị | Người nhập, thời điểm, lịch sử sửa |
<!-- DOCX_P1012 -->
### Kết xuất báo cáo quyết toán & bù trừ kỳ lương
<!-- DOCX_P1013 -->
Giải thích: Tính toán chênh lệch thuế TNCN cuối năm (nộp thêm hoặc được hoàn) cho người lao động làm đủ 12 tháng và đẩy kết quả bù trừ vào kỳ lương tháng 12 hoặc tháng 1 năm sau.
<!-- DOCX_P1014 -->
Mô tả:
<!-- DOCX_P1015 -->
Actor: Chuyên viên Lương (Payroll Specialist).
<!-- DOCX_P1016 -->
Trigger: Định kỳ tháng 12 hoặc tháng 1 năm sau sau khi hoàn tất tổng hợp quyết toán (UC-TAX-01).
<!-- DOCX_P1017 -->
Điều kiện trước: Đã hoàn tất 12 kỳ lương trong năm; UC-TAX-01 đã chạy tổng hợp dữ liệu.
<!-- DOCX_P1018 -->
Luồng chính:
<!-- DOCX_P1019 -->
1. Hệ thống tính tổng thuế phải nộp cả năm theo biểu thuế lũy tiến từng phần.
<!-- DOCX_P1020 -->
2. So sánh với tổng thuế đã khấu trừ trong năm.
<!-- DOCX_P1021 -->
3. Sinh bút toán nộp thêm/hoàn cho từng nhân viên.
<!-- DOCX_P1022 -->
4. Đẩy số chênh lệch vào cột điều chỉnh thuế của kỳ lương chốt.
<!-- DOCX_P1023 -->
5. Xuất bảng chốt bù trừ để trình HR Manager duyệt.
<!-- DOCX_P1024 -->
Điều kiện sau: Kết quả quyết toán sẵn sàng bù trừ vào kỳ lương chốt; bảng chốt được xuất để trình duyệt.
<!-- DOCX_P1025 -->
Ngoại lệ: Người không làm đủ 12 tháng → không quyết toán thay, hệ thống xuất chứng từ khấu trừ thuế để tự quyết toán.
<!-- DOCX_P1026 -->
Workflow: Trình HR Manager duyệt trước khi đẩy bù trừ vào kỳ lương.
<!-- DOCX_P1027 -->
Ràng buộc chính: Chỉ quyết toán thay cho người làm đủ 12 tháng; không ghi đè lịch sử thuế đã khấu trừ; mọi bút toán bù trừ ghi audit.
<!-- DOCX_P1028 -->
Fields — Bảng chốt Bù trừ Thuế cuối năm (PIT Adjustment):
<!-- DOCX_TABLE_043 -->
| STT | Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả & Ràng buộc nghiệp vụ |
| --- | --- | --- | --- | --- |
| 1 | Tax Year | Dropdown (YYYY) | Có | Năm tài chính quyết toán |
| 2 | Finalization Grid | Data Grid | Hiển thị | Emp ID, Thu nhập năm, Thuế phải nộp, Đã khấu trừ, Chênh lệch |
| 3 | Adjustment Column | Currency | Tự động | Số nộp thêm/hoàn đẩy vào kỳ lương chốt |
| 4 | Certificate List | Data Grid | Hiển thị | Chứng từ khấu trừ cho người không đủ 12 tháng |
| 5 | Approve | Button | Thao tác | HR Manager duyệt bảng bù trừ |
<!-- DOCX_P1029 -->
### Xuất báo cáo quỹ lương & phân tích chi phí nhân sự
<!-- DOCX_P1030 -->
Giải thích: Cung cấp hệ thống báo cáo đa chiều về quỹ lương, chi phí làm thêm giờ, biến động thu nhập theo phòng ban và đơn vị liên doanh, phục vụ quản trị và thanh tra thuế.
<!-- DOCX_P1031 -->
Mô tả:
<!-- DOCX_P1032 -->
Actor: HR Manager, Finance Manager.
<!-- DOCX_P1033 -->
Trigger: Yêu cầu báo cáo định kỳ hoặc đột xuất từ quản lý, kiểm toán hoặc cơ quan thuế.
<!-- DOCX_P1034 -->
Điều kiện trước: Dữ liệu bảng lương các kỳ đã được khóa sổ đầy đủ.
<!-- DOCX_P1035 -->
Luồng chính:
<!-- DOCX_P1036 -->
1. Người dùng mở Trung tâm Báo cáo Lương.
<!-- DOCX_P1037 -->
2. Chọn mẫu báo cáo (RPT-PAY-01 đến RPT-PAY-06).
<!-- DOCX_P1038 -->
3. Chọn kỳ lương, phòng ban và công ty cần báo cáo.
<!-- DOCX_P1039 -->
4. Xem bảng và đồ thị tổng hợp.
<!-- DOCX_P1040 -->
5. Xuất Excel/PDF; hệ thống ghi log export.
<!-- DOCX_P1041 -->
Điều kiện sau: Báo cáo được sinh đúng phạm vi và phân quyền; log export được ghi.
<!-- DOCX_P1042 -->
Ngoại lệ: Phạm vi không có dữ liệu → thông báo rỗng. Khối lượng lớn → chạy job nền và thông báo khi hoàn tất.
<!-- DOCX_P1043 -->
Workflow: Không cần duyệt — chức năng báo cáo.
<!-- DOCX_P1044 -->
Ràng buộc chính: Line Manager không được xem lương chi tiết của nhân viên cấp dưới; mọi lượt export đều ghi audit.
<!-- DOCX_P1045 -->
Fields — Trung tâm Báo cáo Lương (Payroll Reporting Center):
<!-- DOCX_TABLE_044 -->
| STT | Tên trường | Kiểu dữ liệu | Bắt buộc | Mô tả & Ràng buộc nghiệp vụ |
| --- | --- | --- | --- | --- |
| 1 | Report Template | Dropdown | Có | RPT-PAY-01..06 |
| 2 | Period / Dept / Company | Picker | Có | Phạm vi báo cáo |
| 3 | Dashboard | Chart/Grid | Hiển thị | Tổng hợp quỹ lương và biến động thu nhập |
| 4 | Export Excel / PDF | Button | Thao tác | Kết xuất báo cáo; ghi audit |
<!-- DOCX_P1047 -->
## Business Rules (M05.05, M05.06 & M05.07)
<!-- DOCX_TABLE_045 -->
| Tên Quy tắc | Chi tiết Quy tắc Nghiệp vụ Chuẩn hóa |
| --- | --- |
| Quy tắc Quyết toán người đủ 12 tháng | Chỉ thực hiện quyết toán thuế TNCN thay cho người lao động làm việc đủ 12 tháng trong năm tài chính tại doanh nghiệp. Đối với nhân sự vào làm giữa năm hoặc nghỉ việc trong năm, hệ thống xuất bảng kê thuế riêng và cấp chứng từ khấu trừ thuế. |
| Căn cứ xác định Thu nhập quyết toán | Thu nhập quyết toán thuế = Tổng thu nhập chịu thuế 12 tháng + Thưởng hiệu suất năm hiện tại - Thưởng hiệu suất năm trước được nhận trong năm. Các khoản voucher, quà tặng chịu thuế do HR kê khai bổ sung được cộng dồn vào thu nhập chịu thuế. |
| Bảo mật tệp tin Phiếu lương (PDF Security) | Mọi tệp tin PDF phiếu lương khi sinh ra và gửi qua email bắt buộc phải được mã hóa bảo mật (Encryption Enabled). Mật khẩu mở file được thiết lập tự động theo quy tắc cấu hình và được thông báo rõ trong nội dung email gửi nhân viên. |
| Bảo mật Ủy quyền duyệt (Delegation Policy) | Tuyệt đối chặn người được ủy quyền (Delegated User) truy cập vào Bảng lương, Danh sách phiếu lương và Cổng quyết toán thuế của các nhân sự khác. Mọi hành động thao tác trái quyền phải bị chặn ở tầng Gateway và ghi log kiểm toán bảo mật. |
<!-- DOCX_P1048 -->
## Ma trận Email thông báo (M05.05 → M05.07)
<!-- DOCX_TABLE_046 -->
| Sự kiện phát sinh | Người nhận (To) | Người nhận (CC) |
| --- | --- | --- |
| Trình phê duyệt FIN Verification | Finance Manager (t-fin-lm1) | DFM, HR Manager |
| FIN Verification được phê duyệt | HR Manager, Payroll Specialist | General Manager (t-gm), FM |
| Trả về bảng lương (FIN Rejected) | Payroll Specialist | HR Manager, DFM |
| Mở khóa bảng lương (Payroll Reopened) | GM, Finance Manager, HR Manager | Payroll Specialist, Kế toán trưởng |
| Phát hành Phiếu lương tháng (Payslip) | Từng nhân viên cá nhân | (Không CC để bảo mật) |
| Thông báo Kết quả Quyết toán thuế năm | Toàn thể nhân viên công ty | HR Manager, Kế toán Thuế |
<!-- DOCX_P1049 -->
## Hệ thống Báo cáo Quản trị Phân hệ Lương (Payroll Reports Catalog)
<!-- DOCX_TABLE_047 -->
| STT | Mã Báo cáo | Tên Báo cáo | Đối tượng xem | Mục đích & Nội dung nghiệp vụ |
| --- | --- | --- | --- | --- |
| 1 | RPT-PAY-01 | Bảng thanh toán lương tổng hợp (Master Payroll Sheet) | HR / FM / GM | Hiển thị 45 cột chỉ số chuẩn theo file mẫu Payroll_Sample.xlsx phục vụ lưu trữ kiểm toán. |
| 2 | RPT-PAY-02 | Bảng phân bổ Chi phí Nhân sự (Cost Allocation by JOC) | Kế toán chi phí / FM | Bóc tách chi phí lương, phụ cấp, OT chi tiết cho Hoang Long JOC, Hoan Vu JOC và các bên đối tác. |
| 3 | RPT-PAY-03 | Báo cáo Làm thêm giờ & Miễn thuế TNCN (OT Tax Relief) | Kế toán thuế / HR | Báo cáo chi tiết số giờ, hệ số, tiền lương OT chịu thuế và được miễn thuế phục vụ cơ quan Thuế. |
| 4 | RPT-PAY-04 | Báo cáo Trích nộp BHXH - BHYT - BHTN hàng tháng | HR / Kế toán lương | Báo cáo quỹ lương đóng bảo hiểm, phần người lao động chịu và phần doanh nghiệp đóng. |
| 5 | RPT-PAY-05 | Báo cáo Quyết toán thuế TNCN năm (Annual PIT Summary) | Kế toán thuế / FM | Bảng tổng hợp thu nhập chịu thuế, giảm trừ gia cảnh, số thuế đã nộp và số thuế bù trừ cuối năm. |
| 6 | RPT-PAY-06 | Báo cáo Danh sách Chuyển khoản Ngân hàng (Bank Transfer) | Thủ quỹ / Kế toán thanh toán | Danh sách Số tài khoản, Tên ngân hàng và số tiền Net Take Home xuất file định dạng ngân hàng. |
<!-- DOCX_P1051 -->
# PHỤ THUỘC HỆ THỐNG (DEPENDENCIES), CHUYỂN ĐỔI DỮ LIỆU & BẢO MẬT
<!-- DOCX_P1052 -->
## Phụ thuộc giữa các Module trong hệ thống HRM
<!-- DOCX_P1053 -->
Module M01 (Nền tảng dùng chung & Workflow Engine):
<!-- DOCX_P1054 -->
Sử dụng dịch vụ thông báo (Notification Hub) để bắn email phiếu lương mã hóa.
<!-- DOCX_P1055 -->
Sử dụng cơ chế lưu trữ bảo vệ (Protected Storage) để lưu các tệp tin PDF phiếu lương.
<!-- DOCX_P1056 -->
Kế thừa nguyên tắc State Machine bất biến (Immutable State Transitions).
<!-- DOCX_P1057 -->
Module M02 (Quản lý Hồ sơ Nhân sự - Master Data):
<!-- DOCX_P1058 -->
Cung cấp thông tin nhân sự: Mã NV, Họ tên, Đơn vị (OU/Dept), Chức danh, Loại nhân sự (Direct Hire, Secondee, Expat).
<!-- DOCX_P1059 -->
Cung cấp lịch sử biến động lương (Salary History) và phụ cấp thường xuyên.
<!-- DOCX_P1060 -->
Cung cấp danh sách người phụ thuộc hợp lệ đã được kiểm duyệt giảm trừ gia cảnh thuế TNCN.
<!-- DOCX_P1061 -->
Module M04 (Chấm công, Đơn từ & Bảng công tháng):
<!-- DOCX_P1062 -->
Là nguồn dữ liệu thượng nguồn sinh tử (Authoritative Source): Nhận bản chụp bảng công tháng (Timesheet Snapshot) sau khi đạt trạng thái Verified/Locked tại M04.07.
<!-- DOCX_P1063 -->
Nhận chi tiết số giờ làm thêm OT thực tế đã được Line Manager xác nhận (từ M04.02) để chia tách thuế.
<!-- DOCX_P1064 -->
Nhận số ngày công tác giàn khoan, số ngày di chuyển (Mob/Demob) từ M04.03/M04.04 để tính phụ cấp biển miễn thuế.
<!-- DOCX_P1065 -->
Nhận các ngày nghỉ không hưởng lương (Unpaid Leave) từ M04.01 để trừ lương thực tế.
<!-- DOCX_P1066 -->
Module M07 (Hệ thống Kiểm toán & Nhật ký - Audit Trail):
<!-- DOCX_P1067 -->
Bắt buộc ghi nhận log kiểm toán đối với mọi hành động: Khởi tạo bảng lương, bấm tính toán, khóa sổ (Lock), thẩm định tài chính (FIN Verify), mở khóa (Reopen) và phát hành phiếu lương.
<!-- DOCX_P1068 -->
## Kế hoạch Chuyển đổi dữ liệu từ hệ thống cũ (Data Migration from Old iHRP)
<!-- DOCX_P1069 -->
Căn cứ theo Mục 9 của tài liệu HRM Requirements v4, danh mục bảng dữ liệu chuyển đổi bao gồm:
<!-- DOCX_TABLE_048 -->
| STT | Data Entity | Phạm vi & Ràng buộc chuyển đổi sang HRM / M05 |
| --- | --- | --- |
| 1 | Staff Information | Chuyển đổi toàn bộ hồ sơ nhân sự, bao gồm mã nhân viên, thông tin định danh/CCCD và thông tin tài khoản ngân hàng. |
| 2 | Salary and Allowance History | Chuyển đổi toàn bộ lịch sử thay đổi lương và phụ cấp định kỳ, bao gồm giá trị, loại khoản thu nhập và ngày bắt đầu hiệu lực (Effective Date). |
| 3 | JD Library | Chuyển đổi thư viện Job Description (JD) của các vị trí/chức danh tiêu chuẩn trong tổ chức. |
| 4 | Staff Work Experience | Chuyển đổi quá trình công tác của nhân viên, bao gồm lịch sử điều chuyển phòng ban, thay đổi vị trí và thăng chức. |
| 5 | Staff Education Qualifications | Chuyển đổi hồ sơ bằng cấp, chứng chỉ nghề nghiệp và các chứng chỉ/chuyên môn liên quan đến lĩnh vực dầu khí. |
| 6 | Dependent Information | Chuyển đổi hồ sơ người phụ thuộc phục vụ tính giảm trừ gia cảnh thuế TNCN, bao gồm trạng thái và thông tin xác nhận của cơ quan thuế nếu có. |
| 7 | Timesheet | Chuyển đổi dữ liệu bảng công lịch sử của các năm tài chính trước, phục vụ tra cứu, đối soát và làm căn cứ nghiệp vụ khi cần. |
| 8 | Leave | Chuyển đổi số dư ngày nghỉ phép năm, phép bù và lịch sử sử dụng/nghỉ phép của nhân viên. |
| 9 | OT | Chuyển đổi dữ liệu làm thêm giờ lịch sử dưới dạng bảng tổng hợp theo tháng để phục vụ đối soát payroll. Không yêu cầu bóc tách hoặc khôi phục ngược thành từng đơn/transaction OT chi tiết. |
