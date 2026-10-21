---
id: "HR-M02"
title: "Module 02 - Quản lý Chấm công và Ca làm việc (URD V2)"
owner: "Seleton-VN"
status: "APPROVED"
project: HRM-Core
---
# M02 Staff Management URD V2 — Markdown source mirror

> This file is generated from the supplied external DOCX. The original DOCX is intentionally not stored in this repository; this Markdown mirror, provenance and versioned assets are the repository evidence.

- Source ID: `SRC-M02-URD-V2`
- Origin: Project owner supplied detailed URD; customer/official sign-off cần xác nhận
- Source filename: `M02_URD_V2.docx`
- Original DOCX: external source under `Downloads/`; not stored in repo
- SHA-256: `eaf2861546f460acb5b2814c6bcc70a54b03d1a19aa0af1528ef691057191cbf`
- Top-level paragraphs: `1674`
- Top-level tables: `104`
- Embedded media files: `7`
- Image references: `7`
- Customer-confirmation markers: `88`
- Status: `Draft source / semantic reconciliation required`

## Embedded media

- [image1.png](assets-v2/image1.png)
- [image2.png](assets-v2/image2.png)
- [image3.png](assets-v2/image3.png)
- [image4.png](assets-v2/image4.png)
- [image5.png](assets-v2/image5.png)
- [image6.png](assets-v2/image6.png)
- [image7.png](assets-v2/image7.png)

## Document blocks

<!-- DOCX_P0002 -->
HỆ THỐNG QUẢN LÝ NHÂN SỰ (HRM)
<!-- DOCX_P0003 -->
TÀI LIỆU ĐẶC TẢ YÊU CẦU NGƯỜI DÙNG
<!-- DOCX_P0004 -->
Module M02 — Quản lý Nhân sự & Hồ sơ Nhân viên
<!-- DOCX_P0005 -->
Sub-modules: M02.01 Năng lực chung · M02.02 Hồ sơ & Employment · M02.03 Hợp đồng · M02.04 Người phụ thuộc · M02.05 History/Transfer · M02.06 Trình độ/Performance/Ethics · M02.07 Compensation
<!-- DOCX_TABLE_001 -->
| Dự án | Hệ thống Quản lý Nhân sự (HRM) |
| --- | --- |
| Module | M02 — Quản lý Nhân sự & Hồ sơ Nhân viên |
| Tài liệu | URD — Sub-modules M02.01 đến M02.07 |
| Phiên bản | 1.0 (Draft) |
| Ngày | 2026-09-05 |
| Tác giả | BA |
| Trạng thái | Draft — các dòng ghi chú màu đỏ cần khách hàng xác nhận |
| Nguồn | HRM Requirements v4; phân tích team hr/docs/requirements/02-staff-management/; bộ câu hỏi M02 |
<!-- DOCX_P0007 -->
Bảo mật — chỉ phục vụ review nội bộ
<!-- DOCX_P0010 -->
Mục lục
<!-- DOCX_P0011 -->
1. Giới thiệu 1
<!-- DOCX_P0012 -->
1.1. Mục đích 1
<!-- DOCX_P0013 -->
1.2. Quy ước tài liệu 3
<!-- DOCX_P0014 -->
1.3. Tài liệu tham chiếu 4
<!-- DOCX_P0015 -->
2. Actors và Khái niệm dùng chung 4
<!-- DOCX_P0016 -->
2.1. Actors dùng chung 4
<!-- DOCX_P0017 -->
2.2. OU và assignment 6
<!-- DOCX_P0018 -->
2.3. Nguyên tắc dùng chung 8
<!-- DOCX_P0019 -->
3. M02.01 — Phạm vi màn hình dùng chung 10
<!-- DOCX_P0020 -->
3.1. Mục đích 10
<!-- DOCX_P0021 -->
3.2. Actors 10
<!-- DOCX_P0022 -->
3.3. Sơ đồ 11
<!-- DOCX_P0023 -->
3.4. Use Cases 11
<!-- DOCX_P0024 -->
3.4.1. Tạo mới record Staff Management 13
<!-- DOCX_P0025 -->
3.4.2. Xem chi tiết record Staff Management 15
<!-- DOCX_P0026 -->
3.4.3. Sửa record Staff Management 17
<!-- DOCX_P0027 -->
3.4.4. Xóa record Staff Management 19
<!-- DOCX_P0028 -->
3.4.5. Clone record Staff Management 21
<!-- DOCX_P0029 -->
3.4.6. Archive và Khôi phục record 22
<!-- DOCX_P0030 -->
3.5. Business Rules 24
<!-- DOCX_P0031 -->
3.6. Email Notifications 26
<!-- DOCX_P0032 -->
3.7. Báo cáo 26
<!-- DOCX_P0033 -->
3.8. Settings 27
<!-- DOCX_P0034 -->
3.9. Phụ thuộc 27
<!-- DOCX_P0035 -->
4. M02.02 — Hồ sơ và Employment 28
<!-- DOCX_P0036 -->
4.1. Mục đích 28
<!-- DOCX_P0037 -->
4.2. Actors 28
<!-- DOCX_P0038 -->
4.3. Sơ đồ 29
<!-- DOCX_P0039 -->
4.4. Luồng onboarding và transfer và termination 29
<!-- DOCX_P0040 -->
4.5. Use Cases 30
<!-- DOCX_P0041 -->
4.5.1. Tạo employee và onboarding 31
<!-- DOCX_P0042 -->
4.5.2. Tab General 33
<!-- DOCX_P0043 -->
4.5.3. Tab Identification 35
<!-- DOCX_P0044 -->
4.5.4. Tab Contact 36
<!-- DOCX_P0045 -->
4.5.5. Tab Medical 38
<!-- DOCX_P0046 -->
4.5.6. Employment info 40
<!-- DOCX_P0047 -->
4.5.7. Gán OU và assignment và reporting line 42
<!-- DOCX_P0048 -->
4.5.8. Quản lý employment status và history 44
<!-- DOCX_P0049 -->
4.5.9. Chuyển department giữ snapshot cũ 46
<!-- DOCX_P0050 -->
4.5.10. Termination và Archive giữ quan hệ workflow và payroll 48
<!-- DOCX_P0051 -->
4.5.11. Tìm kiếm và lọc hồ sơ 50
<!-- DOCX_P0052 -->
4.5.12. Xem tổng quan hồ sơ 52
<!-- DOCX_P0053 -->
4.5.13. Duplicate detection 54
<!-- DOCX_P0054 -->
4.6. Business Rules 55
<!-- DOCX_P0055 -->
4.7. Email Notifications 58
<!-- DOCX_P0056 -->
4.8. Báo cáo 58
<!-- DOCX_P0057 -->
4.9. Settings 59
<!-- DOCX_P0058 -->
4.10. Phụ thuộc 60
<!-- DOCX_P0059 -->
5. M02.03 — Hợp đồng lao động 60
<!-- DOCX_P0060 -->
5.1. Mục đích 60
<!-- DOCX_P0061 -->
5.2. Actors 60
<!-- DOCX_P0062 -->
5.3. Sơ đồ 61
<!-- DOCX_P0063 -->
5.4. Use Cases 61
<!-- DOCX_P0064 -->
5.4.1. Tạo draft hợp đồng 63
<!-- DOCX_P0065 -->
5.4.2. Sửa draft hợp đồng 65
<!-- DOCX_P0066 -->
5.4.3. Clone contract thành draft mới 66
<!-- DOCX_P0067 -->
5.4.4. Upload bản ký và finalize và lock 68
<!-- DOCX_P0068 -->
5.4.5. Correction và unlock có audit 69
<!-- DOCX_P0069 -->
5.4.6. Reminder 90 và 60 và 30 và 7 ngày 71
<!-- DOCX_P0070 -->
5.4.7. Expiration tự động và thủ công 73
<!-- DOCX_P0071 -->
5.4.8. Tra cứu current contract 74
<!-- DOCX_P0072 -->
5.4.9. Báo cáo toàn bộ contract kèm filter 75
<!-- DOCX_P0073 -->
5.4.10. Xem timeline contract 77
<!-- DOCX_P0074 -->
5.5. Business Rules 78
<!-- DOCX_P0075 -->
5.6. Email Notifications 80
<!-- DOCX_P0076 -->
5.7. Báo cáo 80
<!-- DOCX_P0077 -->
5.8. Settings 81
<!-- DOCX_P0078 -->
5.9. Phụ thuộc 81
<!-- DOCX_P0079 -->
6. M02.04 — Người phụ thuộc 81
<!-- DOCX_P0080 -->
6.1. Mục đích 81
<!-- DOCX_P0081 -->
6.2. Actors 82
<!-- DOCX_P0082 -->
6.3. 6.3 Sơ đồ 82
<!-- DOCX_P0083 -->
6.4. Use Cases 82
<!-- DOCX_P0084 -->
6.4.1. Tạo dependent 84
<!-- DOCX_P0085 -->
6.4.2. Sửa dependent 86
<!-- DOCX_P0086 -->
6.4.3. Xóa và kết thúc dependent 87
<!-- DOCX_P0087 -->
6.4.4. Eligibility tax và insurance effective-dated 89
<!-- DOCX_P0088 -->
6.4.5. Checklist supporting docs kèm expiry 91
<!-- DOCX_P0089 -->
6.4.6. Dedup trùng giữa các employee 92
<!-- DOCX_P0090 -->
6.4.7. Emergency contact 94
<!-- DOCX_P0091 -->
6.4.8. Export payroll và tax và insurance 95
<!-- DOCX_P0092 -->
6.5. Business Rules 97
<!-- DOCX_P0093 -->
6.6. Email Notifications 98
<!-- DOCX_P0094 -->
6.7. Báo cáo 99
<!-- DOCX_P0095 -->
6.8. Settings 99
<!-- DOCX_P0096 -->
6.9. Phụ thuộc 100
<!-- DOCX_P0097 -->
7. M02.05 — Work History, Transfer và Promotion 100
<!-- DOCX_P0098 -->
7.1. Mục đích 100
<!-- DOCX_P0099 -->
7.2. Actors 100
<!-- DOCX_P0100 -->
7.3. Sơ đồ 101
<!-- DOCX_P0101 -->
7.4. Use Cases 101
<!-- DOCX_P0102 -->
7.4.1. Tạo history row from và to snapshot 103
<!-- DOCX_P0103 -->
7.4.2. Decision metadata và attachment 105
<!-- DOCX_P0104 -->
7.4.3. Atomic multi-dimension change tại effective date 106
<!-- DOCX_P0105 -->
7.4.4. Approval và correction và versioning 108
<!-- DOCX_P0106 -->
7.4.5. Timeline và report 110
<!-- DOCX_P0107 -->
7.4.6. Tra cứu Post Category mapping 111
<!-- DOCX_P0108 -->
7.4.7. Xử lý future-dated 113
<!-- DOCX_P0109 -->
7.4.8. Overlap check 114
<!-- DOCX_P0110 -->
7.5. Business Rules 115
<!-- DOCX_P0111 -->
7.6. Email Notifications 117
<!-- DOCX_P0112 -->
7.7. Báo cáo 117
<!-- DOCX_P0113 -->
7.8. Settings 118
<!-- DOCX_P0114 -->
7.9. Phụ thuộc 118
<!-- DOCX_P0115 -->
8. M02.06 — Trình độ, Performance và Ethics 119
<!-- DOCX_P0116 -->
8.1. Mục đích 119
<!-- DOCX_P0117 -->
8.2. Actors 119
<!-- DOCX_P0118 -->
8.3. Sơ đồ 120
<!-- DOCX_P0119 -->
8.4. Use Cases 120
<!-- DOCX_P0120 -->
8.4.1. Qualification & License Records 122
<!-- DOCX_P0121 -->
8.4.2. Thiết lập Mục tiêu & Đánh giá Hiệu suất Định kỳ (Annual KPI & Performance Review) 124
<!-- DOCX_P0122 -->
8.4.3. Xem Xếp loại & Lịch sử Đánh giá Hiệu suất (Overall Rating & Performance History) 126
<!-- DOCX_P0123 -->
8.4.4. Lập Kế hoạch Cải thiện (PIP) & Đề xuất Thăng chức (PIP & Promotion Recommendation) 128
<!-- DOCX_P0124 -->
8.4.5. Ghi nhận Vi phạm & Quyết định Kỷ luật (Form Violation & Disciplinary Record) 130
<!-- DOCX_P0125 -->
8.4.6. Xem Lịch sử Vi phạm & Báo cáo Thống kê Kỷ luật (Violation History & Disciplinary Statistics) 132
<!-- DOCX_P0126 -->
8.5. Business Rules 133
<!-- DOCX_P0127 -->
8.6. Email Notifications 135
<!-- DOCX_P0128 -->
8.7. Báo cáo 135
<!-- DOCX_P0129 -->
8.8. Settings 136
<!-- DOCX_P0130 -->
8.9. Phụ thuộc 136
<!-- DOCX_P0131 -->
9. M02.07 — Lịch sử Compensation 136
<!-- DOCX_P0132 -->
9.1. Mục đích 136
<!-- DOCX_P0133 -->
9.2. Actors 137
<!-- DOCX_P0134 -->
9.3. Sơ đồ 137
<!-- DOCX_P0135 -->
9.4. Use Cases 138
<!-- DOCX_P0136 -->
9.4.1. Salary history 139
<!-- DOCX_P0137 -->
9.4.2. Revision và promotion và merit và market và annual 141
<!-- DOCX_P0138 -->
9.4.3. Allowance và bonus history 143
<!-- DOCX_P0139 -->
9.4.4. Currency và exchange 144
<!-- DOCX_P0140 -->
9.4.5. Approval và salary letter và reason taxonomy 146
<!-- DOCX_P0141 -->
9.4.6. Snapshot API cho payroll period 148
<!-- DOCX_P0142 -->
9.4.7. Backdated và future-dated test 149
<!-- DOCX_P0143 -->
9.5. Business Rules 151
<!-- DOCX_P0144 -->
9.6. Email Notifications 153
<!-- DOCX_P0145 -->
9.7. Báo cáo 153
<!-- DOCX_P0146 -->
9.8. Settings 153
<!-- DOCX_P0147 -->
9.9. Phụ thuộc 154
<!-- DOCX_P0149 -->
# Giới thiệu
<!-- DOCX_P0150 -->
## Mục đích
<!-- DOCX_P0151 -->
Tài liệu này định nghĩa yêu cầu người dùng cho toàn bộ module M02 — Staff Management, gồm 7 sub-modules:
<!-- DOCX_P0152 -->
M02.01 — Năng lực màn hình dùng chung: các năng lực áp dụng cho mọi màn hình Staff Management như tạo, xem, sửa, xóa, clone, archive và khôi phục, in, xuất Excel, xuất PDF, upload và download attachment, tìm kiếm và lọc, phân quyền theo field và theo action, audit.
<!-- DOCX_P0153 -->
M02.02 — Hồ sơ và Employment: hồ sơ cá nhân của nhân viên từ general, identification, contact, medical đến employment info, gán đơn vị và reporting line, employment status và history, onboarding, transfer nội bộ, termination và archive.
<!-- DOCX_P0154 -->
M02.03 — Hợp đồng lao động: vòng đời hợp đồng từ draft, sửa, clone thành draft mới, upload bản ký và finalize và lock, correction và unlock có audit, reminder trước hạn, expiration, tra cứu current contract, báo cáo và timeline.
<!-- DOCX_P0155 -->
M02.04 — Người phụ thuộc: quản lý người phụ thuộc gồm relationship, thông tin định danh, eligibility cho tax và insurance theo effective date, checklist supporting documents, emergency contact, dedup, export phục vụ payroll và tax và insurance.
<!-- DOCX_P0156 -->
M02.05 — Work History, Transfer và Promotion: theo dõi quá trình transfer và promotion và các thay đổi công việc dưới dạng history rows có from và to snapshot, decision metadata, atomic multi-dimension change tại effective date, approval và correction và versioning, timeline và report, xử lý future-dated và overlap.
<!-- DOCX_P0157 -->
M02.06 — Trình độ, Performance và Ethics: qualification records, career development placeholder, annual KPI, mid-year và year-end review, competency và behavior và 360, overall rating và history, PIP, promotion recommendation, ethics case và violation và investigation và disciplinary với quyền cực hạn chế.
<!-- DOCX_P0158 -->
M02.07 — Lịch sử Compensation: salary history, revision và promotion và merit và market và annual review, allowance và bonus history, currency và exchange, approval và salary letter và reason taxonomy, snapshot API cho payroll period, backdated và future-dated, boundary với payroll.
<!-- DOCX_P0160 -->
Module M02 quản lý hồ sơ nhân viên xuyên suốt lifecycle từ thời điểm chính thức tiếp nhận vào tổ chức:
<!-- DOCX_P0161 -->
Giai đoạn Tuyển dụng & Tiền tuyển dụng (Recruitment & Pre-employment): Thuộc phạm vi phân hệ M03 riêng biệt; M02 trong giai đoạn này chỉ tiếp nhận gói dữ liệu bàn giao (hand-off package) của ứng viên đã hoàn tất thủ tục để kích hoạt hồ sơ.
<!-- DOCX_P0162 -->
Onboarding: Tạo hồ sơ nhân viên (Employee Master), gán mã định danh duy nhất (Employee ID), liên kết mã bảng lương (Payroll ID), gán đơn vị (Primary OU), vị trí, chức danh, tạo quan hệ việc làm đầu tiên và hợp đồng lao động đầu tiên.
<!-- DOCX_P0163 -->
Employment: Duy trì hồ sơ cá nhân, thông tin việc làm, tuyến báo cáo (reporting line), địa điểm làm việc (work location), lịch làm việc (roster/calendar) và phân bổ chế độ chính sách.
<!-- DOCX_P0164 -->
Transfer và Promotion: Theo dõi và cập nhật biến động phòng ban, tổ nhóm, chức danh, cấp bậc (grade), nhóm chức danh (post category), ngạch công việc theo ngày hiệu lực (effective date) kèm quyết định bổ nhiệm/điều chuyển.
<!-- DOCX_P0165 -->
Salary Revision: Lưu trữ lịch sử điều chỉnh lương, phụ cấp, tiền thưởng theo ngày hiệu lực có phê duyệt và thư thông báo lương.
<!-- DOCX_P0166 -->
Performance Review: Ghi nhận mục tiêu KPI hàng năm, kết quả đánh giá 2 kỳ (Mid-year/Year-end), xếp loại tổng hợp (Overall rating), kế hoạch cải thiện (PIP) và đề xuất thăng chức.
<!-- DOCX_P0167 -->
Training: Ghi nhận bằng cấp chuyên môn, giấy phép nghề nghiệp và chứng chỉ đào tạo an toàn giàn khoan.
<!-- DOCX_P0168 -->
Contract Renewal: Theo dõi thời hạn, tự động nhắc hạn hợp đồng (90, 60, 30, 7 ngày), gia hạn và ký mới hợp đồng.
<!-- DOCX_P0169 -->
Termination: Chấm dứt quan hệ lao động, kích hoạt sự kiện thôi việc (Leaver event) để thu hồi quyền truy cập, bảo toàn lịch sử công tác và dữ liệu bảng lương.
<!-- DOCX_P0170 -->
Archive: Lưu trữ hồ sơ nhân viên đã thôi việc ở trạng thái chỉ đọc (Read-only), tuyệt đối không xóa vật lý (No hard-delete)."
<!-- DOCX_P0171 -->
Vai trò của employee aggregate trong toàn hệ thống:
<!-- DOCX_P0172 -->
Là aggregate trung tâm mà mọi module khác tham chiếu tới.
<!-- DOCX_P0173 -->
Cung cấp dữ liệu cho M01 gồm approval routing, notification recipient, attachment và export, org chart resolver và snapshot tại thời điểm submit.
<!-- DOCX_P0174 -->
Cung cấp dữ liệu cho M03 gồm position và JD và recruitment, chuyển candidate thành employee, kiểm tra biên chế và điều kiện tuyển.
<!-- DOCX_P0175 -->
Cung cấp dữ liệu cho M04 gồm reporting line, employee type và nature of employment, calendar và policy assignment, employment state tại từng ngày công.
<!-- DOCX_P0176 -->
Cung cấp dữ liệu cho M05 gồm employment state, contract, salary và allowance history, bank và tax và insurance data, dependent eligibility cho payroll và thuế.
<!-- DOCX_P0177 -->
Cung cấp schema đích cho M06 gồm migration staff và dependent, legacy IDs, effective history, attachments.
<!-- DOCX_P0178 -->
Phụ thuộc vào M07 cho security và RBAC và audit, và phụ thuộc vào master data gồm company, corp, location, department, group và team, position, post category và title, grade, employee và contract type, nationality.
<!-- DOCX_P0179 -->
Ghi chú — cần khách hàng xác nhận: lifecycle cuối cùng có một hay hai bước termination, archive xảy ra khi nào và có offboarding workflow riêng không, sự khác nhau giữa resigned và withdrawal và inactive và terminated trên báo cáo và payroll.
<!-- DOCX_P0180 -->
Ghi chú — cần khách hàng xác nhận: pre-employment cần các bước và checklist và approver nào, có cho phép tạo employee ở trạng thái dự kiến trước ngày joining chính thức không và quyền xem các hồ sơ pre-employment thuộc về ai.
<!-- DOCX_P0181 -->
## Quy ước tài liệu
<!-- DOCX_P0182 -->
Mỗi sub-module được cấu trúc: Mục đích → Actors → Sơ đồ → Trạng thái và phân quyền → Use Cases (mỗi use case một mục riêng, kèm giải thích, mô tả, fields, workflow và ràng buộc) → Business Rules → Email Notifications → Reports → Settings → Dependencies.
<!-- DOCX_P0183 -->
Mỗi use case là một mục tự chứa: Giải thích (use case là gì, phục vụ ai, giá trị gì), Mô tả (actor, trigger, điều kiện trước, luồng chính, điều kiện sau, ngoại lệ), Fields (field của màn hình và form thuộc use case đó), Workflow (chuỗi duyệt riêng, hoặc không cần duyệt với các use case xem và xuất), và Ràng buộc chính (ràng buộc viết bằng lời văn).
<!-- DOCX_P0184 -->
Các dòng ghi chú màu đỏ đánh dấu những điểm cần khách hàng xác nhận. Khi đã xác nhận, chỉ cần sửa đúng dòng ghi chú đó mà không phải sửa toàn bộ tài liệu.
<!-- DOCX_P0185 -->
Mọi danh sách master như grade, employment status, employee type, contract type, relationship, reason đều do HR quản trị, có effective date và version, không hard-code trong code.
<!-- DOCX_P0186 -->
Mọi thay đổi có hiệu lực theo ngày đều tuân thủ nguyên tắc effective-dated history, snapshot bất biến tại thời điểm submit, field-level permission cho dữ liệu nhạy cảm, archive thay cho hard-delete khi đã phát sinh workflow và timesheet và payroll.
<!-- DOCX_P0187 -->
Tài liệu này không dùng mã số cho câu hỏi hay rule hay use case, mọi tham chiếu chỉ dùng số mục như 3.5.1 hay 4.5.3 để dễ đọc với người dùng nghiệp vụ.
<!-- DOCX_P0188 -->
## Tài liệu tham chiếu
<!-- DOCX_TABLE_002 -->
| Tài liệu |
| --- |
| Tổng quan module Staff Management — lifecycle, sub-modules, dependency vào và cung cấp dữ liệu cho |
| Năng lực màn hình dùng chung — create edit view delete clone archive print export attachment search filter |
| Hồ sơ Employee Profile và Employment — general identification contact medical employment OU assignment status history |
| Quản lý Labor Contract — basic info status reminder upload lock clone report |
| Quản lý Dependent — relationship eligibility supporting documents dedup payroll handoff |
| Work History Transfer Promotion — history rows decision metadata organization from to mapping rule |
| Qualification Performance Ethics — education certification career development appraisal ethics case |
| Compensation History — salary allowance currency approval salary letter boundary với payroll |
| Bộ câu hỏi nghiệp vụ Staff Management — common capabilities, profile employment, contracts, dependents, history, talents, compensation |
| Ma trận phụ thuộc tính lương payroll — dependent eligibility ảnh hưởng thuế và payroll |
| Workflow duyệt và dịch vụ thông báo và attachment và export dùng chung |
| Yêu cầu bảo mật phân quyền và audit |
| Yêu cầu migration dữ liệu nhân sự và người phụ thuộc |
<!-- DOCX_P0189 -->
# Actors và Khái niệm dùng chung
<!-- DOCX_P0190 -->
## Actors dùng chung
<!-- DOCX_TABLE_003 -->
| STT | Actor | Vai trò trong |
| --- | --- | --- |
| 1 | Employee (Nhân viên) | Xem hồ sơ của mình, cập nhật một số contact và address trong phạm vi cho phép, xem contract và salary letter của mình, khai dependent, xem timeline work history, xem qualification và performance của mình |
| 2 | HR Staff | Tạo và cập nhật hồ sơ, quản lý employment info, quản lý contract draft, quản lý dependent, quản lý work history rows, quản lý qualification, chuẩn bị báo cáo, upload attachment theo phân quyền field |
| 3 | HR Manager | Duyệt các thay đổi quan trọng, duyệt termination, duyệt correction và unlock, duyệt salary revision, duyệt ethics case ở mức được phép, quản trị master list, xử lý duplicate và data quality |
| 4 | HR Administrator | Quản trị hệ thống nhân sự, cấu hình master data, quản lý delete và archive và restore, quản lý export nhạy cảm, quản lý retention, chạy job reminder và expiration, xử lý migration |
| 5 | Line Manager | Xem hồ sơ nhân viên thuộc quyền, xác nhận transfer và promotion, đánh giá performance, đề xuất PIP và promotion, xem báo cáo team, không xem medical và compensation chi tiết nếu không được phân quyền |
| 6 | GM và DGM | Phê duyệt các thay đổi cấp cao, ký decision, ký contract với vai trò signee, duyệt ethics và disciplinary ở mức cao nhất, xem báo cáo toàn công ty |
| 7 | FIN (Tài chính) | Sử dụng employment và compensation snapshot cho payroll input, đối chiếu cost center, không sửa hồ sơ nhân sự, chỉ xem các field phục vụ tính lương và thuế và bảo hiểm |
| 8 | Hệ thống Identity | Sở hữu temporal OU và role và Primary, cung cấp org chart resolver, nhận leaver event để thu hồi assignment và access theo effective date |
| 9 | Module M01 dùng chung | Cung cấp approval, notification, attachment, export dùng chung cho M02 |
| 10 | Phân hệ Payroll | Nhận employment state, contract, salary và allowance history, bank và tax và insurance data, dependent eligibility, giữ snapshot và rule version cho kỳ đã sealed |
<!-- DOCX_P0191 -->
## OU và assignment
<!-- DOCX_P0192 -->
Khái niệm Organization Unit:
<!-- DOCX_P0193 -->
Organization hierarchy dùng một khái niệm chung là Organization Unit, gọi tắt là OU, mỗi OU có parent OU và discriminator để biết OU là Department hay Group.
<!-- DOCX_P0194 -->
Cách lưu enum hay field vật lý là quyết định thiết kế sau khi business taxonomy được chốt, tài liệu này chỉ chốt hành vi nghiệp vụ.
<!-- DOCX_P0195 -->
Mã OU, title và user cụ thể là master data, không hard-code vào approval engine hay vào báo cáo.
<!-- DOCX_P0196 -->
Cây OU chuẩn:
<!-- DOCX_P0197 -->
MAN là protected root với Code và Name là MAN và Management, không được xóa hay đổi parent, chỉ HR Administrator được sửa tên hiển thị.
<!-- DOCX_P0198 -->
ADM và FIN là managed OU, là con của MAN theo cấu hình, có thể đổi parent khi tái cấu trúc nhưng phải có effective date và approval.
<!-- DOCX_P0199 -->
Group phải nằm dưới Department, không hard-code mọi Group dưới FIN, mỗi Group có Department cha rõ ràng.
<!-- DOCX_P0200 -->
Corp, Location, Company là các chiều tổ chức phối hợp với OU để tạo thành from và to snapshot trong work history, không thay thế OU.
<!-- DOCX_P0201 -->
Cardinality của assignment quản lý:
<!-- DOCX_TABLE_004 -->
| Role | Cardinality | Phạm vi | Ghi chú |
| --- | --- | --- | --- |
| GM Head | Tối đa một effective tại một thời điểm | MAN root | Chỉ một GM effective, khi bổ nhiệm mới phải set validTo cho người cũ |
| DGM | Một đến nhiều người | MAN root | Có thể có một hoặc nhiều DGM, mọi workflow dùng All khi cần duyệt tới DGM |
| Line Manager | Tối đa một effective tại một thời điểm | Mỗi Department | Mỗi Department chỉ một LM effective |
| Deputy Line Manager | Một đến nhiều người | Mỗi Department | Department có thể có một hoặc nhiều DLM |
| Group Leader | Tối đa một effective tại một thời điểm | Mỗi Group | Mỗi Group chỉ một Group Leader effective |
| Deputy Group Leader | Một đến nhiều người | Mỗi Group | Group có thể có một hoặc nhiều deputy |
| Secretary | Không đến nhiều người | Department và Group | Role độc lập 0 đến N, không đồng nhất với DLM hay Deputy Group Leader, không còn rule đúng hai secretary |
<!-- DOCX_P0202 -->
Quy tắc assignment:
<!-- DOCX_P0203 -->
Mọi assignment của GM và DGM và LM và DLM và Secretary và Group Leader đều có validFrom, validTo, scope OU, trạng thái và audit ai tạo và ai sửa và khi nào.
<!-- DOCX_P0204 -->
Overlap vượt cardinality phải bị chặn hoặc báo ambiguity, không lấy ngẫu nhiên một người để duyệt hay báo cáo.
<!-- DOCX_P0205 -->
Secretary là role độc lập, một user có thể giữ role khác ở OU khác, nhưng chỉ một effective role trong mỗi user và OU assignment.
<!-- DOCX_P0206 -->
Nhánh Group đi theo Group Leader, sau đó tới DLM của Department cha, sau đó tới LM, sau đó tới DGM, sau đó tới GM, không có Supervisor riêng cho các luồng đã chốt.
<!-- DOCX_P0207 -->
Reference tới cá nhân dùng typed target là PER, reference tới đơn vị dùng typed target là OU, workflow definition chỉ dùng OU và role selector và snapshot dữ liệu thực sự dùng khi submit.
<!-- DOCX_P0208 -->
Primary OU và Activity OU:
<!-- DOCX_P0209 -->
Mỗi employee có Primary OU tại mỗi thời điểm, dùng để resolve approval route khi submit, dùng để xác định visibility và cost allocation mặc định.
<!-- DOCX_P0210 -->
Mỗi ngày làm việc và mỗi dòng ledger có Activity OU hiệu lực theo từng ngày, dùng cho báo cáo và ledger, không dùng Primary hiện tại để suy ngược quá khứ.
<!-- DOCX_P0211 -->
Khi nhân viên chuyển Department, request đã submit giữ Approval OU cũ, request mới dùng Primary OU mới, activity ledger và report dùng Activity OU hiệu lực theo từng ngày, request spanning transfer không split và không reroute.
<!-- DOCX_P0212 -->
Temporary assignment, acting role, secondment và dual reporting line được lưu rõ là employee master hay history event, ảnh hưởng routing và calendar và cost center và payroll phải được định nghĩa trước khi dùng.
<!-- DOCX_P0213 -->
Ghi chú — cần khách hàng xác nhận: cây OU chuẩn cuối cùng có cho phép parent child cấu hình tự do không, ADM và FIN có luôn là con của MAN không, Group có trường hợp nào trực thuộc MAN không và ai approve tái cấu trúc OU.
<!-- DOCX_P0214 -->
Ghi chú — cần khách hàng xác nhận: khi một phòng có nhiều DGM thì workflow cần tất cả cùng duyệt hay chỉ cần một người duyệt, và khi MAN có nhiều DGM thì báo cáo và routing dùng All hay dùng người được chỉ định theo OU.
<!-- DOCX_P0215 -->
Ghi chú — cần khách hàng xác nhận: secretary có được tạo và submit thay cho sếp trên mọi màn hình M02 không, phạm vi secretary theo department hay theo cá nhân sếp, và mọi thao tác làm hộ có bắt buộc lưu người thực hiện để audit không.
<!-- DOCX_P0216 -->
## Nguyên tắc dùng chung
<!-- DOCX_P0217 -->
Nguyên tắc effective-dated history:
<!-- DOCX_P0218 -->
Mọi thay đổi về company và employer, employment type và start date, onshore và offshore, work location, timezone và roster, company và department và position và grade và cost center và location và manager và work schedule đều phải lưu thành history có effective date, không ghi đè.
<!-- DOCX_P0219 -->
List hiển thị giá trị current hay giá trị tại as-of date phải được định nghĩa theo từng màn hình, future-dated và expired record được phân biệt bằng màu và filter và export riêng.
<!-- DOCX_P0220 -->
HRM sở hữu effective-dated employment profile, Identity sở hữu temporal OU và role và Primary, hai nguồn được resolve và snapshot cùng thời điểm submit, snapshot là bất biến.
<!-- DOCX_P0221 -->
Historical request và report và PDF và ledger không live join sang department hay employee profile hay calendar hay policy hiện tại, mọi bản in lại phải tái dựng từ snapshot đã lưu.
<!-- DOCX_P0222 -->
Nguyên tắc snapshot bất biến:
<!-- DOCX_P0223 -->
Tại thời điểm submit, hệ thống snapshot employee và company và position và nature of employment, OU và role, employment state, contract version, salary version, policy version.
<!-- DOCX_P0224 -->
Bản ghi đã có payroll và workflow lịch sử không được ghi đè im lặng, mọi sửa phải tạo correction và version mới, giữ bản cũ để truy vết.
<!-- DOCX_P0225 -->
Payroll đã sealed phải giữ snapshot và rule version, không tính lại theo history bị sửa sau này trừ khi tạo payback hay adjustment rõ ràng.
<!-- DOCX_P0226 -->
Khi nhiều employment event cùng effective date, thứ tự Join và Rehire và Transfer và Promotion và Contract và Salary và Termination phải được định nghĩa, downstream nhận đúng snapshot theo thứ tự đã chốt.
<!-- DOCX_P0227 -->
Nguyên tắc field-level permission:
<!-- DOCX_P0228 -->
Personal và medical và compensation và disciplinary là dữ liệu nhạy cảm, quyền xem và sửa và export phải tách biệt theo field group, không dùng chung một quyền xem hồ sơ.
<!-- DOCX_P0229 -->
Bank account và national ID và medical và family data phải được encrypt và mask, HR và payroll và manager và employee nhìn thấy các field khác nhau, export có che dữ liệu theo role.
<!-- DOCX_P0230 -->
Export chứa dữ liệu cá nhân hay compensation phải ghi audit ai export và khi nào và bao nhiêu record và với lý do gì, field nhạy cảm phải mask hay watermark hay encrypt hoặc yêu cầu approval.
<!-- DOCX_P0231 -->
Quyền cần tách đến action View và Create và Edit và Delete và Import và Export và Approve, và phạm vi self và team và department và company và all company, field nhạy cảm có permission riêng.
<!-- DOCX_P0232 -->
Nguyên tắc archive thay hard-delete:
<!-- DOCX_P0233 -->
Delete thực tế là soft-delete hay deactivate hay void, record đã được contract hay timesheet hay payroll tham chiếu không bao giờ được xóa vật lý.
<!-- DOCX_P0234 -->
Với hồ sơ đã tham gia workflow hay timesheet hay payroll nên dùng archive hay inactive thay vì xóa vật lý, chỉ HR Administrator được delete và phải có audit.
<!-- DOCX_P0235 -->
Termination và archive phải giữ quan hệ tới contract, request, timesheet, payroll và audit, leaver event thu hồi assignment và access theo effective date nhưng không thay đổi route và action snapshot đã có.
<!-- DOCX_P0236 -->
Delegation và reassignment là deferred, request mới resolve theo dữ liệu mới, request đang chạy giữ snapshot cũ.
<!-- DOCX_P0237 -->
Ghi chú — cần khách hàng xác nhận: danh mục đầy đủ và owner của grade, employment status, employee type, category, nature, contract type, ai được thêm và sửa và khóa master list và có effective date cho master không.
<!-- DOCX_P0238 -->
Ghi chú — cần khách hàng xác nhận: delete là hard delete hay soft delete, record nào chỉ được archive, clone sao chép field và document nào, ai được restore và có cần approval cho restore không.
<!-- DOCX_P0239 -->
Ghi chú — cần khách hàng xác nhận: ai được xem và sửa và export từng nhóm personal, identification, medical, compensation và disciplinary data, field nào phải mask và watermark và encrypt hoặc yêu cầu reason và approval và audit download.
<!-- DOCX_P0240 -->
Chính sách Ủy quyền từ nền tảng Enterprise Application Platform (EAP Delegation Policy):
<!-- DOCX_P0241 -->
Cơ chế xác thực và ủy quyền được quản lý tập trung tại EAP Platform. Khi Quản lý (ví dụ: Line Manager) vắng mặt và thiết lập ủy quyền cho cấp dưới (Delegated User) trên EAP, hệ thống HRM tiếp nhận thông tin phiên làm việc có gắn cờ ủy quyền khi người dùng đăng nhập.
<!-- DOCX_P0242 -->
Chức năng được ủy quyền: Cán bộ được ủy quyền được phép thay mặt người ủy quyền thực hiện xem xét và phê duyệt/từ chối các đơn từ phát sinh (Đơn xin nghỉ phép, Đơn làm thêm giờ OT, Đơn công tác, Đơn đào tạo).
<!-- DOCX_P0243 -->
Ràng buộc bảo mật dữ liệu lương & phụ cấp (Salary & Allowance Restriction): Hệ thống HRM chặn hoàn toàn quyền truy cập của người nhận ủy quyền vào các thông tin nhạy cảm của nhân sự thuộc quyền, bao gồm: Lương cơ bản (Base Salary), Lịch sử lương (Salary History), Bảng lương (Payroll) và các khoản Phụ cấp chi tiết (Allowance).
<!-- DOCX_P0244 -->
Nhật ký kiểm toán (Audit Trail): Mọi thao tác do người nhận ủy quyền thực hiện trong HRM phải được ghi vết rõ ràng dưới định danh: [User B] on behalf of [User A] kèm thời điểm và hành động cụ thể.
<!-- DOCX_P0245 -->
# M02.01 — Phạm vi màn hình dùng chung
<!-- DOCX_P0246 -->
## Mục đích
<!-- DOCX_P0247 -->
Sub-module M02.01 định nghĩa các phạm vi áp dụng cho mọi màn hình Staff Management, bảo đảm mọi danh sách và chi tiết trong M02 dùng chung một pattern về tạo, xem, sửa, xóa, clone, archive và khôi phục, in, xuất Excel, xuất PDF, upload và download attachment, tìm kiếm và lọc, phân quyền và audit. Mục tiêu là người dùng chỉ cần học một lần là dùng được mọi màn hình hồ sơ, hợp đồng, người phụ thuộc, work history, trình độ, performance, ethics và compensation. Mọi năng lực chung đều tôn trọng field-level permission, ghi audit cho thay đổi và xóa và archive và export và download, hỗ trợ server-side filter và sort và page cho dataset lớn, hỗ trợ Unicode tên Việt và Anh và dữ liệu nhiều company.
<!-- DOCX_P0248 -->
Ghi chú — cần khách hàng xác nhận: các năng lực chung này có áp dụng nguyên văn cho payroll và các module khác không hay chỉ giới hạn trong Staff Management, nếu mở rộng thì phạm vi và lộ trình mở rộng ra sao.
<!-- DOCX_P0249 -->
## Actors
<!-- DOCX_P0250 -->
Nhân viên, Line Manager, HR (Staff, Manager, Administrator) và Hệ thống Nền tảng dùng chung — xem Mục 2.1.
<!-- DOCX_P0251 -->
## Sơ đồ
<!-- DOCX_P0252 -->
![Embedded DOCX image image1.png](assets-v2/image1.png)
<!-- DOCX_P0253 -->
Năng lực màn hình dùng chung
<!-- DOCX_P0254 -->
## Use Cases
<!-- DOCX_P0255 -->
6 use case dưới đây quy về một số ít màn hình dùng chung, nhiều use case dùng chung một màn hình list và detail với nút và trạng thái khác nhau, các use case hệ thống thì không có màn hình riêng:
<!-- DOCX_TABLE_005 -->
| Use cases | Màn hình và UI |
| --- | --- |
| Tạo mới, Xem chi tiết, Sửa | Màn hình list và detail dùng chung với nút tạo và sửa theo quyền |
| Xóa, Clone, Archive và Khôi phục | Nút trên màn hình list và detail, có hộp thoại xác nhận và lý do |
<!-- DOCX_P0256 -->
Trạng thái và phân quyền
<!-- DOCX_TABLE_006 -->
| Trạng thái | Ý nghĩa | Ai chuyển | Ghi chú |
| --- | --- | --- | --- |
| Draft | Vừa tạo, chưa có hiệu lực hoàn chỉnh | HR Staff | Có thể sửa tự do trong phạm vi quyền |
| Active | Đang có hiệu lực | HR Staff, HR Manager | Hiển thị trên list mặc định |
| Inactive | Tạm ngưng hiệu lực nhưng vẫn giữ lịch sử | HR Staff, HR Manager | Không hiển thị mặc định, vẫn tra cứu được |
| Archived | Đã lưu trữ, chỉ đọc | HR Staff, HR Manager, HR Administrator | Muốn dùng lại phải restore |
| Deleted | Đã xóa mềm, chờ purge theo retention nếu có | HR Administrator | Chỉ HR Administrator được chuyển tới và restore |
<!-- DOCX_P0257 -->
Ma trận phân quyền theo action và phạm vi:
<!-- DOCX_TABLE_007 -->
| Action | Self | Team | Department | Company | All company |
| --- | --- | --- | --- | --- | --- |
| View | Employee xem của mình | Line Manager xem team | HR Staff xem department được giao | HR Manager xem company | HR Administrator xem toàn bộ |
| Create | Employee khai dependent và qualification của mình | Không áp dụng | HR Staff tạo trong department | HR Manager tạo trong company | HR Administrator tạo toàn bộ |
| Edit | Employee sửa contact giới hạn | Không áp dụng | HR Staff sửa trong department | HR Manager sửa trong company | HR Administrator sửa toàn bộ |
| Delete | Không được | Không được | Không được | Không được | Chỉ HR Administrator |
| Archive và Restore | Không được | Không được | HR Staff archive trong department | HR Manager duyệt archive nhạy cảm | HR Administrator restore |
| Export | Export hồ sơ của mình | Export team đã mask | Export department theo quyền field | Export company cần reason | Export toàn bộ cần approval và audit |
| Attachment upload và download | Upload của mình | Xem của team đã mask | Upload và download theo quyền | Duyệt download nhạy cảm | Quản trị retention |
<!-- DOCX_P0258 -->
Ghi chú — cần khách hàng xác nhận: permission cần tách đến action view và create và edit và delete và import và export và approve và phạm vi self và team và department và company và all company ra sao, field nhạy cảm có permission riêng không và ai duyệt cấp quyền.
<!-- DOCX_P0259 -->
### Tạo mới record Staff Management
<!-- DOCX_P0260 -->
Giải thích: HR Staff tạo mới một record trong bất kỳ màn hình Staff Management nào như hồ sơ, hợp đồng, dependent, work history, qualification, compensation. Use case này phục vụ HR Staff nhập liệu onboarding và bổ sung hồ sơ hàng ngày. Giá trị là mọi màn hình dùng chung một cách tạo, một cách validate và một cách ghi audit.
<!-- DOCX_P0261 -->
Mô tả
<!-- DOCX_P0262 -->
Actor: HR Staff, HR Manager
<!-- DOCX_P0263 -->
Trigger: Người dùng chọn nút tạo mới trên màn hình list của Staff Management.
<!-- DOCX_P0264 -->
Điều kiện trước: Người dùng đã đăng nhập, có quyền create trên phạm vi tương ứng, master data cần thiết đã có, template import nếu dùng bulk đã đúng version.
<!-- DOCX_P0265 -->
Luồng chính:
<!-- DOCX_P0266 -->
Người dùng mở màn hình list và chọn tạo mới.
<!-- DOCX_P0267 -->
Hệ thống hiển thị form trống với giá trị mặc định theo loại record và company.
<!-- DOCX_P0268 -->
Người dùng nhập các field bắt buộc và tùy chọn theo hướng dẫn trên form.
<!-- DOCX_P0269 -->
Hệ thống validate định dạng, bắt buộc, uniqueness, effective date ngay khi nhập và khi lưu.
<!-- DOCX_P0270 -->
Người dùng đính kèm file nếu nghiệp vụ yêu cầu.
<!-- DOCX_P0271 -->
Người dùng chọn lưu nháp hoặc lưu chính thức.
<!-- DOCX_P0272 -->
Hệ thống lưu record, sinh mã nếu có, ghi audit ai tạo và khi nào.
<!-- DOCX_P0273 -->
Hệ thống hiển thị màn hình chi tiết của record vừa tạo kèm thông báo thành công.
<!-- DOCX_P0274 -->
Điều kiện sau: Record mới ở trạng thái active hoặc draft theo loại, xuất hiện trên list, có audit tạo mới, attachment liên kết đúng record.
<!-- DOCX_P0275 -->
Ngoại lệ: Thiếu field bắt buộc thì chặn lưu và chỉ rõ field lỗi. Trùng uniqueness thì cảnh báo và gợi ý record trùng. Mất mạng khi lưu thì giữ dữ liệu trên form và cho lưu lại.
<!-- DOCX_P0276 -->
Fields — Form tạo mới dùng chung:
<!-- DOCX_TABLE_008 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Loại record | Dropdown | Có | Hồ sơ, hợp đồng, dependent, history, qualification, compensation |
| 2 | Company | Dropdown | Có | Company sở hữu record, lọc theo quyền |
| 3 | Mã record | Chuỗi | Tự động | Sinh theo rule, duy nhất, không tái sử dụng |
| 4 | Tên và mô tả | Chuỗi | Có | Tên hiển thị, hỗ trợ Unicode Việt và Anh |
| 5 | Effective date | Ngày | Theo loại | Ngày bắt đầu hiệu lực, không cho ngày vô lý |
| 6 | Trạng thái | Enum | Tự động | Mặc định active hoặc draft theo loại |
| 7 | Người sở hữu | Reference | Tự động | Employee liên kết nếu có |
| 8 | Ghi chú | Text | Không | Ghi chú nội bộ, không in trên letter chính thức |
| 9 | Attachment | File | Theo loại | File đính kèm ban đầu nếu có |
| 10 | Lý do tạo | Text | Theo cấu hình | Bắt buộc với record nhạy cảm |
| 11 | Người tạo | Reference | Tự động | Lưu người tạo thực tế để audit |
| 12 | Ngày tạo | Ngày giờ | Tự động | Thời điểm tạo theo giờ hệ thống |
<!-- DOCX_P0277 -->
Workflow: Không cần duyệt khi tạo, trừ các loại nhạy cảm có cấu hình maker checker thì chuyển sang chờ duyệt sau khi lưu.
<!-- DOCX_P0278 -->
Ràng buộc chính: Mọi màn hình dùng chung pattern tạo và validate, mã sinh ra là duy nhất và không tái sử dụng, validate toàn bộ trước khi lưu, ghi audit đầy đủ, tôn trọng quyền create theo phạm vi.
<!-- DOCX_P0279 -->
### Xem chi tiết record Staff Management
<!-- DOCX_P0280 -->
Giải thích: Người dùng xem chi tiết một record Staff Management với đầy đủ field, history, attachment, audit theo quyền của mình. Use case phục vụ HR Staff tra cứu hàng ngày, Line Manager xem team, Employee xem của mình. Giá trị là mọi thông tin hiển thị đúng theo as-of date và đúng mask theo role.
<!-- DOCX_P0281 -->
Mô tả
<!-- DOCX_P0282 -->
Actor: Employee, HR Staff, HR Manager, HR Administrator, Line Manager
<!-- DOCX_P0283 -->
Trigger: Người dùng chọn một dòng trên list hoặc mở link chi tiết từ báo cáo và email.
<!-- DOCX_P0284 -->
Điều kiện trước: Record tồn tại và chưa bị purge, người dùng có quyền view trên phạm vi chứa record, field nhạy cảm đã cấu hình mask.
<!-- DOCX_P0285 -->
Luồng chính:
<!-- DOCX_P0286 -->
Người dùng tìm record trên list hoặc mở link trực tiếp.
<!-- DOCX_P0287 -->
Hệ thống kiểm tra quyền view theo role và phạm vi và field.
<!-- DOCX_P0288 -->
Hệ thống tải chi tiết record kèm history effective và attachment metadata.
<!-- DOCX_P0289 -->
Hệ thống áp mask cho field nhạy cảm mà người dùng không được xem chi tiết.
<!-- DOCX_P0290 -->
Hệ thống hiển thị tabs theo loại record như general, employment, history, attachment, audit.
<!-- DOCX_P0291 -->
Người dùng chuyển tab, xem timeline, mở attachment được phép.
<!-- DOCX_P0292 -->
Hệ thống ghi audit xem chi tiết với record nhạy cảm.
<!-- DOCX_P0293 -->
Người dùng có thể chuyển sang sửa, clone, in, export nếu có quyền.
<!-- DOCX_P0294 -->
Điều kiện sau: Người dùng xem được đúng dữ liệu được phép, không lộ field bị cấm, audit xem đã ghi với dữ liệu nhạy cảm.
<!-- DOCX_P0295 -->
Ngoại lệ: Không có quyền thì hiển thị thông báo từ chối và không lộ dữ liệu. Record archived thì hiển thị banner chỉ đọc. Attachment bị xóa thì hiển thị trạng thái thiếu file.
<!-- DOCX_P0296 -->
Ghi chú — cần khách hàng xác nhận: các list cần hiển thị current value hay value tại as-of date, future-dated và expired record được phân biệt và filter và export thế nào, kết quả list có phụ thuộc effective date và quyền tại thời điểm xem không.
<!-- DOCX_P0297 -->
Fields — Màn hình chi tiết dùng chung:
<!-- DOCX_TABLE_009 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Header record | Hiển thị | Hiển thị | Mã, tên, company, trạng thái, effective date |
| 2 | Tabs nội dung | Tabs | Hiển thị | Tabs theo loại record, ẩn tab không có quyền |
| 3 | Field chi tiết | Đa kiểu | Hiển thị | Hiển thị theo column catalog, mask nếu nhạy cảm |
| 4 | Timeline history | Timeline | Hiển thị | Các version effective từ cũ tới mới |
| 5 | Panel attachment | List file | Hiển thị | Tên file, loại, version, người upload |
| 6 | Panel audit | List | Hiển thị | Ai sửa và khi nào, chỉ HR xem chi tiết |
| 7 | Banner trạng thái | Banner | Hiển thị | Draft, archived, deleted, future-dated, expired |
| 8 | Nút hành động | Nút | Hiển thị | Sửa, clone, archive, in, export theo quyền |
| 9 | As-of date | Ngày | Tùy chọn | Xem state tại ngày quá khứ nếu được cấu hình |
| 10 | Ngôn ngữ hiển thị | Dropdown | Tùy chọn | Việt và Anh cho tên và label chính |
<!-- DOCX_P0298 -->
Workflow: Không cần duyệt, chỉ xem, mọi chuyển trạng thái từ màn hình xem phải đi qua use case tương ứng.
<!-- DOCX_P0299 -->
Ràng buộc chính: Hiển thị đúng quyền field, mask dữ liệu nhạy cảm, archived và future-dated và expired phải có banner phân biệt, audit xem với dữ liệu nhạy cảm, không live join sang master hiện tại khi xem bản lịch sử.
<!-- DOCX_P0300 -->
### Sửa record Staff Management
<!-- DOCX_P0301 -->
Giải thích: HR Staff cập nhật thông tin của record Staff Management khi có thay đổi nghiệp vụ như đổi contact, đổi employment, đính chính sai sót. Use case phục vụ duy trì dữ liệu đúng và đủ hàng ngày. Giá trị là mọi sửa đều có validate, có effective date khi cần và có audit before và after.
<!-- DOCX_P0302 -->
Mô tả
<!-- DOCX_P0303 -->
Actor: HR Staff, HR Manager
<!-- DOCX_P0304 -->
Trigger: Người dùng chọn sửa trên màn hình chi tiết hoặc trên dòng list.
<!-- DOCX_P0305 -->
Điều kiện trước: Record ở trạng thái cho sửa, người dùng có quyền edit trên phạm vi và field, record không bị lock bởi finalize hay payroll sealed nếu không có quyền correction.
<!-- DOCX_P0306 -->
Luồng chính:
<!-- DOCX_P0307 -->
Người dùng mở record và chọn sửa.
<!-- DOCX_P0308 -->
Hệ thống khóa optimistic lock bằng version để chống ghi đè song song.
<!-- DOCX_P0309 -->
Hệ thống hiển thị form sửa với dữ liệu hiện tại và chỉ rõ field nào được sửa.
<!-- DOCX_P0310 -->
Người dùng sửa field, cập nhật effective date nếu là thay đổi có hiệu lực.
<!-- DOCX_P0311 -->
Hệ thống validate bắt buộc, định dạng, uniqueness, overlap effective period.
<!-- DOCX_P0312 -->
Người dùng xác nhận lưu, nhập lý do nếu là field nhạy cảm.
<!-- DOCX_P0313 -->
Hệ thống lưu version mới, giữ bản cũ khi là history effective, ghi audit before và after.
<!-- DOCX_P0314 -->
Hệ thống hiển thị chi tiết sau sửa kèm thông báo thành công.
<!-- DOCX_P0315 -->
Điều kiện sau: Dữ liệu mới có hiệu lực theo effective date, bản cũ còn truy vết được, audit đã ghi, downstream chưa bị rewrite im lặng.
<!-- DOCX_P0316 -->
Ngoại lệ: Hai người sửa cùng record thì người lưu sau nhận cảnh báo version và phải tải lại để merge. Record đã dùng trong payroll locked thì chặn sửa trực tiếp và hướng sang correction. Mất quyền giữa chừng thì chặn lưu và báo rõ.
<!-- DOCX_P0317 -->
Ghi chú — cần khách hàng xác nhận: khi hai người sửa cùng record thì dùng optimistic lock và version warning hay last-write-wins, cách merge và audit before và after ra sao, field nào bắt buộc nhập lý do khi sửa.
<!-- DOCX_P0318 -->
Fields — Form sửa dùng chung:
<!-- DOCX_TABLE_010 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Mã record | Chuỗi | Hiển thị | Không cho sửa mã sau khi sinh |
| 2 | Các field nghiệp vụ | Đa kiểu | Theo loại | Chỉ field được phân quyền mới sửa được |
| 3 | Effective date | Ngày | Theo loại | Ngày hiệu lực của thay đổi, bắt buộc với history |
| 4 | End date | Ngày | Tùy chọn | Ngày kết thúc hiệu lực nếu có |
| 5 | Lý do sửa | Text | Theo cấu hình | Bắt buộc với correction và dữ liệu nhạy cảm |
| 6 | Version | Số | Tự động | Tăng mỗi lần lưu để chống concurrent edit |
| 7 | Attachment bổ sung | File | Tùy chọn | Evidence cho thay đổi nếu cần |
| 8 | Người sửa | Reference | Tự động | Lưu người sửa thực tế |
| 9 | Ngày sửa | Ngày giờ | Tự động | Thời điểm lưu |
| 10 | Trạng thái sau sửa | Enum | Tự động | Giữ hoặc chuyển theo rule loại record |
<!-- DOCX_P0319 -->
Workflow: Không cần duyệt với sửa thông thường, chuyển sang chờ duyệt nếu là correction nhạy cảm có cấu hình maker checker.
<!-- DOCX_P0320 -->
Ràng buộc chính: Không sửa mã, không ghi đè history đã dùng trong payroll và workflow, concurrent edit phải có version warning, field nhạy cảm cần lý do và audit, effective period không overlap vô lý.
<!-- DOCX_P0321 -->
### Xóa record Staff Management
<!-- DOCX_P0322 -->
Giải thích: HR Administrator xóa record Staff Management khi nhập nhầm ngay từ đầu và chưa phát sinh downstream. Use case chỉ dùng cho trường hợp đặc biệt vì nguyên tắc chung là archive thay hard-delete. Giá trị là ngăn mất lịch sử workflow và timesheet và payroll do xóa nhầm.
<!-- DOCX_P0323 -->
Mô tả
<!-- DOCX_P0324 -->
Actor: HR Administrator
<!-- DOCX_P0325 -->
Trigger: HR Administrator chọn xóa trên màn hình chi tiết hoặc list sau khi xác minh nhập nhầm.
<!-- DOCX_P0326 -->
Điều kiện trước: Người dùng là HR Administrator, record được xác định là nhập nhầm và chưa tham chiếu bởi downstream quan trọng, đã kiểm tra duplicate và history.
<!-- DOCX_P0327 -->
Luồng chính:
<!-- DOCX_P0328 -->
HR Administrator mở record cần xóa và chọn xóa.
<!-- DOCX_P0329 -->
Hệ thống kiểm tra tham chiếu tới contract, request, timesheet, payroll, attachment, audit.
<!-- DOCX_P0330 -->
Hệ thống cảnh báo nếu record đã có tham chiếu và đề xuất archive thay vì xóa.
<!-- DOCX_P0331 -->
HR Administrator nhập lý do xóa và xác nhận hai bước.
<!-- DOCX_P0332 -->
Hệ thống chuyển record sang trạng thái deleted mềm, ẩn khỏi list mặc định.
<!-- DOCX_P0333 -->
Hệ thống ghi audit xóa gồm ai xóa, khi nào, lý do, snapshot trước xóa.
<!-- DOCX_P0334 -->
Hệ thống thông báo cho owner dữ liệu nếu có cấu hình.
<!-- DOCX_P0335 -->
Việc purge vật lý nếu có chỉ chạy theo retention policy đã duyệt.
<!-- DOCX_P0336 -->
Điều kiện sau: Record không còn trên list thường, vẫn khôi phục được trong thời gian retention, audit xóa đầy đủ, downstream không bị gãy tham chiếu.
<!-- DOCX_P0337 -->
Ngoại lệ: Record đã tham chiếu downstream thì chặn xóa vật lý và hướng sang archive. Không phải HR Administrator thì ẩn nút xóa. Purge khi hết retention cần approval riêng.
<!-- DOCX_P0338 -->
Ghi chú — cần khách hàng xác nhận: delete thực tế là soft-delete hay deactivate hay void, record đã được contract và timesheet và payroll tham chiếu có bao giờ được xóa vật lý không và ai được restore, retention bao lâu thì purge.
<!-- DOCX_P0339 -->
Fields — Hộp thoại xóa:
<!-- DOCX_TABLE_011 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Mã và tên record | Hiển thị | Hiển thị | Xác nhận đúng record cần xóa |
| 2 | Tham chiếu downstream | List | Hiển thị | Liệt kê contract, request, payroll liên quan |
| 3 | Lý do xóa | Text | Có | Bắt buộc, tối thiểu độ dài theo cấu hình |
| 4 | Xác nhận hai bước | Checkbox | Có | Tick xác nhận đã kiểm tra tham chiếu |
| 5 | Người xóa | Reference | Tự động | HR Administrator thực hiện |
| 6 | Ngày xóa | Ngày giờ | Tự động | Thời điểm xóa mềm |
| 7 | Đề xuất archive | Link | Hiển thị | Hướng sang archive khi không nên xóa |
| 8 | Thời hạn restore | Ngày | Tự động | Hạn khôi phục theo retention |
| 9 | Audit snapshot | Text | Tự động | Snapshot trước xóa để phục hồi |
| 10 | Phê duyệt purge | Reference | Theo cấu hình | Người duyệt purge vật lý nếu có |
<!-- DOCX_P0340 -->
Workflow: Xóa mềm hiệu lực ngay bởi HR Administrator, purge vật lý nếu có cần approval và retention policy.
<!-- DOCX_P0341 -->
Ràng buộc chính: Chỉ HR Administrator được xóa, ưu tiên archive thay xóa, record có downstream không xóa vật lý, mọi xóa đều có lý do và audit và khả năng restore trong retention.
<!-- DOCX_P0342 -->
### Clone record Staff Management
<!-- DOCX_P0343 -->
Giải thích: HR Staff nhân bản một record có sẵn thành record mới để tái sử dụng dữ liệu như tạo employment tương tự, tạo contract renewal từ contract cũ, tạo history row mới từ row cũ. Use case giúp nhập liệu nhanh và giảm sai sót. Giá trị là clone có chọn lọc, không sao chép bừa bãi dữ liệu nhạy cảm và chữ ký.
<!-- DOCX_P0344 -->
Mô tả
<!-- DOCX_P0345 -->
Actor: HR Staff, HR Manager
<!-- DOCX_P0346 -->
Trigger: Người dùng chọn clone trên màn hình chi tiết của record nguồn.
<!-- DOCX_P0347 -->
Điều kiện trước: Record nguồn tồn tại và người dùng có quyền view nguồn và create loại đích, rule clone cho loại record đã được cấu hình.
<!-- DOCX_P0348 -->
Luồng chính:
<!-- DOCX_P0349 -->
Người dùng mở record nguồn và chọn clone.
<!-- DOCX_P0350 -->
Hệ thống hiển thị form clone với dữ liệu nguồn đã điền sẵn.
<!-- DOCX_P0351 -->
Hệ thống tự bỏ trống các field không được sao chép như mã, identifier nhạy cảm, approval và signature.
<!-- DOCX_P0352 -->
Người dùng chỉnh effective date và các field khác cho record mới.
<!-- DOCX_P0353 -->
Hệ thống validate uniqueness và effective period của record mới.
<!-- DOCX_P0354 -->
Người dùng xác nhận tạo, nhập lý do nếu cấu hình yêu cầu.
<!-- DOCX_P0355 -->
Hệ thống lưu record mới với liên kết tới record nguồn để truy vết.
<!-- DOCX_P0356 -->
Hệ thống hiển thị chi tiết record mới.
<!-- DOCX_P0357 -->
Điều kiện sau: Record mới là độc lập, có mã mới, có link tới nguồn, không chia sẻ attachment nhạy cảm nếu rule cấm, audit ghi rõ clone từ đâu.
<!-- DOCX_P0358 -->
Ngoại lệ: Record nguồn archived vẫn clone được nhưng banner cảnh báo. Field nhạy cảm bị chặn sao chép thì để trống và yêu cầu nhập lại. Trùng mã thì sinh mã mới.
<!-- DOCX_P0359 -->
Ghi chú — cần khách hàng xác nhận: clone sao chép field và document nào, document nhạy cảm và approval và signature và identifiers có được sao chép không, liên kết renewal và version giữa nguồn và đích hiển thị ra sao.
<!-- DOCX_P0360 -->
Fields — Form clone:
<!-- DOCX_TABLE_012 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Record nguồn | Reference | Hiển thị | Link tới record nguồn để đối chiếu |
| 2 | Các field sao chép | Đa kiểu | Hiển thị | Điền sẵn từ nguồn, được sửa |
| 3 | Các field không sao chép | Đa kiểu | Trống | Mã, identifier, signature để trống bắt nhập lại |
| 4 | Mã mới | Chuỗi | Tự động | Sinh mới, không tái sử dụng mã cũ |
| 5 | Effective date mới | Ngày | Có | Ngày hiệu lực của record mới |
| 6 | Lý do clone | Text | Theo cấu hình | Bắt buộc với renewal và correction |
| 7 | Attachment kế thừa | List file | Tùy chọn | Chỉ sao chép khi rule cho phép |
| 8 | Liên kết version | Reference | Tự động | Đánh dấu bản mới liên kết bản cũ |
| 9 | Người clone | Reference | Tự động | Lưu người thực hiện |
| 10 | Ngày clone | Ngày giờ | Tự động | Thời điểm clone |
<!-- DOCX_P0361 -->
Workflow: Không cần duyệt khi clone, record mới đi theo vòng đời riêng của loại đó.
<!-- DOCX_P0362 -->
Ràng buộc chính: Không sao chép document nhạy cảm và approval và signature và identifiers nếu chưa có rule riêng, mã mới duy nhất, giữ liên kết nguồn để truy vết, validate lại toàn bộ như tạo mới.
<!-- DOCX_P0363 -->
### Archive và Khôi phục record
<!-- DOCX_P0364 -->
Giải thích: HR Staff lưu trữ record hết hiệu lực như nhân viên nghỉ việc, hợp đồng hết hạn, dependent hết eligibility, thay vì xóa. Khi cần dùng lại thì khôi phục. Use case bảo đảm lịch sử không mất mà list hàng ngày vẫn gọn. Giá trị là archive có kiểm soát, khôi phục có audit, không ảnh hưởng workflow và payroll đã phát sinh.
<!-- DOCX_P0365 -->
Mô tả
<!-- DOCX_P0366 -->
Actor: HR Staff, HR Manager, HR Administrator
<!-- DOCX_P0367 -->
Trigger: Người dùng chọn archive trên record hết hiệu lực hoặc chọn restore trên record archived.
<!-- DOCX_P0368 -->
Điều kiện trước: Record đã hết hiệu lực hoặc có quyết định lưu trữ, người dùng có quyền archive và restore trên phạm vi, downstream đã chốt không còn phụ thuộc active.
<!-- DOCX_P0369 -->
Luồng chính:
<!-- DOCX_P0370 -->
Người dùng mở record và chọn archive.
<!-- DOCX_P0371 -->
Hệ thống kiểm tra record còn request đang chạy hay payroll mở liên quan không.
<!-- DOCX_P0372 -->
Người dùng nhập lý do archive và ngày hiệu lực lưu trữ.
<!-- DOCX_P0373 -->
Hệ thống chuyển trạng thái sang archived, ẩn khỏi list mặc định, giữ nguyên history và attachment.
<!-- DOCX_P0374 -->
Hệ thống ghi audit archive và thông báo cho owner nếu cấu hình.
<!-- DOCX_P0375 -->
Khi cần dùng lại, người có quyền mở record archived và chọn restore.
<!-- DOCX_P0376 -->
Hệ thống kiểm tra trùng mã và overlap effective khi restore.
<!-- DOCX_P0377 -->
Hệ thống chuyển về active hoặc inactive và ghi audit restore.
<!-- DOCX_P0378 -->
Điều kiện sau: Record archived chỉ đọc, vẫn tra cứu và báo cáo được, restore tạo version audit rõ ràng, downstream cũ không đổi.
<!-- DOCX_P0379 -->
Ngoại lệ: Record còn request đang chạy thì cảnh báo và yêu cầu xử lý xong mới archive. Restore trùng mã thì sinh mã mới hoặc yêu cầu đổi. Không có quyền restore thì ẩn nút.
<!-- DOCX_P0380 -->
Fields — Hộp thoại archive và restore:
<!-- DOCX_TABLE_013 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Mã và tên record | Hiển thị | Hiển thị | Xác nhận đúng record |
| 2 | Lý do archive | Text | Có | Bắt buộc, phân loại theo catalog |
| 3 | Ngày archive | Ngày | Có | Ngày hiệu lực lưu trữ |
| 4 | Người archive | Reference | Tự động | Lưu người thực hiện |
| 5 | Trạng thái trước archive | Enum | Tự động | Để biết khi restore về đâu |
| 6 | Lý do restore | Text | Có | Bắt buộc khi khôi phục |
| 7 | Kiểm tra trùng khi restore | List | Tự động | Cảnh báo trùng mã và overlap |
| 8 | Ngày restore | Ngày giờ | Tự động | Thời điểm khôi phục |
| 9 | Người restore | Reference | Tự động | Chỉ HR Administrator với loại nhạy cảm |
| 10 | Thông báo liên quan | List | Tự động | Danh sách người được thông báo |
<!-- DOCX_P0381 -->
Workflow: Archive hiệu lực ngay sau khi nhập lý do, restore với loại nhạy cảm cần HR Manager hoặc HR Administrator duyệt.
<!-- DOCX_P0382 -->
Ràng buộc chính: Ưu tiên archive thay xóa, archived là chỉ đọc, restore phải kiểm tra trùng và overlap, mọi archive và restore đều có lý do và audit.
<!-- DOCX_P0383 -->
## Business Rules
<!-- DOCX_TABLE_014 -->
| Rule | Chi tiết |
| --- | --- |
| Phạm vi áp dụng | Các năng lực chung áp dụng cho mọi màn hình Staff Management, không tự động mở rộng sang payroll hay module khác nếu chưa được confirm |
| Shared pattern | Mọi list và detail dùng chung pattern list và detail, server-side filter và sort và page, column catalog thống nhất |
| Permission matrix | Permission tách đến action và phạm vi self và team và department và company và all company, field nhạy cảm có permission riêng |
| Field-level và mask | Personal và medical và compensation và disciplinary phải mask theo role, export phải che dữ liệu theo cấu hình |
| Audit | Mọi thay đổi và xóa và archive và export và download file nhạy cảm đều ghi audit ai và khi nào và before và after |
| Delete và archive | Delete chỉ dành cho HR Administrator, ưu tiên archive và inactive thay xóa vật lý, record đã tham chiếu downstream không xóa vật lý |
| Clone chọn lọc | Clone không sao chép document nhạy cảm và approval và signature và identifiers nếu chưa có rule riêng, giữ link nguồn |
| Export job | Dataset lớn phải chạy export job nền, có link tải lại, có SLA và audit, column catalog do HR Administrator quản trị |
| Attachment | Upload và download theo catalog và quyền, quét file độc hại, giữ version, expiry có reminder, download nhạy cảm có watermark |
| Search và filter | Hỗ trợ Employee ID, Employee Name, Company, Department, Position, Grade, Employment Status, Employee Type, Nationality, Contract Type, Joining date và year |
| Unicode và multi-company | Hỗ trợ Unicode tên Việt và Anh, tìm kiếm không dấu nếu cấu hình, dữ liệu nhiều company lọc theo quyền |
| As-of và future | List phân biệt current và future-dated và expired, filter riêng, export riêng, không lấy ngẫu nhiên khi overlap |
| Concurrent edit | Hai người sửa cùng record phải có version warning và merge và audit, không last-write-wins im lặng |
| Bulk import | Bulk import và update dùng template và version, validate toàn bộ trước commit hay partial success phải được chốt, có error file và retry và chống duplicate |
| Data quality | Có control total và dashboard cho duplicate, missing mandatory, invalid effective period, orphan attachment, failed integration, có owner và SLA xử lý |
| Saved view | List hỗ trợ filter, saved view, sort, pagination và as-of date, kết quả phụ thuộc effective date và quyền tại thời điểm xem |
| In và PDF | Bản in và PDF tái dựng từ snapshot, có mã tra cứu, mask theo quyền, template theo company và language |
| Retention | Attachment và audit và export log giữ theo retention policy, purge cần approval |
<!-- DOCX_P0384 -->
Ghi chú — cần khách hàng xác nhận: bulk import và update dùng template và version nào, validate toàn bộ trước commit hay cho partial success, cách tải error file và retry và tránh tạo duplicate ra sao.
<!-- DOCX_P0385 -->
Ghi chú — cần khách hàng xác nhận: bộ control total và data-quality dashboard nào cần có cho duplicate và missing mandatory data và invalid effective period và orphan attachment và failed integration, owner xử lý và SLA là gì.
<!-- DOCX_P0386 -->
## Email Notifications
<!-- DOCX_TABLE_015 -->
| Sự kiện | To | CC |
| --- | --- | --- |
| Tạo record mới | Owner dữ liệu và HR phụ trách | HR Manager theo cấu hình |
| Sửa record nhạy cảm | HR Manager | Người sửa và owner |
| Xóa mềm | HR Administrator và owner | HR Manager |
| Archive và restore | Owner và HR phụ trách | HR Manager |
| Export nhạy cảm | Người export | HR Manager và bảo mật |
| Upload attachment bắt buộc còn thiếu | Employee liên quan | HR phụ trách |
| Expiry document sắp hết hạn | Employee và HR phụ trách | HR Manager |
| Job export lớn hoàn thành | Người yêu cầu | Không |
| Phát hiện duplicate | HR phụ trách data quality | HR Manager |
| Orphan attachment và failed integration | HR Administrator | HR Manager |
<!-- DOCX_P0387 -->
## Báo cáo
<!-- DOCX_TABLE_016 -->
| STT | Báo cáo | Người xem | Nội dung |
| --- | --- | --- | --- |
| 1 | Danh sách record theo loại | HR Staff, HR Manager | Mã, tên, company, department, trạng thái, effective date, link chi tiết |
| 2 | Báo cáo data quality | HR Manager, HR Administrator | Duplicate, thiếu mandatory, invalid period, orphan attachment, failed integration |
| 3 | Báo cáo audit thay đổi | HR Manager, HR Administrator | Ai tạo và sửa và xóa và archive và export, before và after |
| 4 | Báo cáo export log | HR Administrator, bảo mật | Ai export và download gì, bao nhiêu record, lý do, thời điểm |
| 5 | Báo cáo attachment expiry | HR Staff, Employee | Document sắp hết hạn theo loại và owner |
<!-- DOCX_P0388 -->
## Settings
<!-- DOCX_TABLE_017 -->
| STT | Chức năng | Người thao tác | Mô tả |
| --- | --- | --- | --- |
| 1 | Quản trị permission matrix | HR Administrator | Cấu hình action và phạm vi và field nhạy cảm |
| 2 | Quản trị column catalog | HR Administrator | Cấu hình cột list và export cho từng loại record |
| 3 | Quản trị document catalog | HR Administrator | Cấu hình loại attachment, mandatory, expiry, retention |
| 4 | Cấu hình export job | HR Administrator | Ngưỡng job, SLA, retention link tải, watermark và encrypt |
| 5 | Cấu hình data quality rules | HR Manager | Rule duplicate, mandatory, period, owner và SLA |
<!-- DOCX_P0389 -->
## Phụ thuộc
<!-- DOCX_P0390 -->
Phụ thuộc vào master data gồm company, corp, location, department, group và team, position, post category và title, grade, employee và contract type, nationality.
<!-- DOCX_P0391 -->
Phụ thuộc vào bảo mật và RBAC và audit để áp field-level permission và ghi audit.
<!-- DOCX_P0392 -->
Phụ thuộc vào dịch vụ approval, notification, attachment và export dùng chung.
<!-- DOCX_P0393 -->
Cung cấp pattern dùng chung cho M02.02 đến M02.07, cung cấp audit và export log cho báo cáo quản trị.
<!-- DOCX_P0394 -->
Liên quan migration staff và dependent cho schema đích và legacy IDs và effective history và attachments.
<!-- DOCX_P0396 -->
# M02.02 — Hồ sơ và Employment
<!-- DOCX_P0397 -->
## Mục đích
<!-- DOCX_P0398 -->
Sub-module M02.02 quản lý hồ sơ cá nhân và employment của nhân viên từ khi onboarding tới khi termination và archive, gồm general information, identification, contact, medical, employment information, gán OU và assignment và reporting line, employment status và history, chuyển department, termination và archive, tìm kiếm và lọc, xem 360, duplicate detection, export hồ sơ. Mục tiêu là mỗi employee có một aggregate duy nhất, mọi thay đổi đều effective-dated, snapshot bất biến phục vụ workflow và payroll và timesheet, field nhạy cảm được bảo vệ, termination và archive không làm mất lịch sử.
<!-- DOCX_P0399 -->
## Actors
<!-- DOCX_P0400 -->
Nhân viên, Line Manager, Ban Giám đốc (GM, DGM), HR, Hệ thống Identity và Phân hệ Lương (Payroll) — xem Mục 2.1.
<!-- DOCX_P0401 -->
## Sơ đồ
<!-- DOCX_P0402 -->
![Embedded DOCX image image2.png](assets-v2/image2.png)
<!-- DOCX_P0403 -->
Hồ sơ và Employment
<!-- DOCX_P0404 -->
## Luồng onboarding và transfer và termination
<!-- DOCX_P0405 -->
Onboarding:
<!-- DOCX_P0406 -->
Candidate trúng tuyển được chuyển thành employee, sinh Employee ID duy nhất, gắn Payroll ID, tạo general và identification và contact ban đầu.
<!-- DOCX_P0407 -->
HR Staff gán company, department, team và group, position, job grade, employment type, category, nature, reporting line, effective date, probation, confirmation date, official start date, retirement date nếu có.
<!-- DOCX_P0408 -->
Hệ thống gán Primary OU tại effective date, snapshot org và employment để workflow đầu tiên resolve đúng.
<!-- DOCX_P0409 -->
Profile completeness gate có thể chặn contract hay timesheet hay payroll hay payslip nếu thiếu mandatory, exception phải được phê duyệt và theo dõi.
<!-- DOCX_P0410 -->
Transfer nội bộ:
<!-- DOCX_P0411 -->
Khi nhân viên chuyển Department, HR tạo work history row và cập nhật assignment mới tại effective date, giữ snapshot cũ cho request đã submit.
<!-- DOCX_P0412 -->
Request đã submit giữ Approval OU cũ, request mới dùng Primary OU mới, activity ledger và report dùng Activity OU hiệu lực theo từng ngày.
<!-- DOCX_P0413 -->
Transfer có thể kèm promotion và salary revision và contract amendment nhưng mỗi record giữ vòng đời riêng và liên kết với nhau.
<!-- DOCX_P0414 -->
Termination và Archive:
<!-- DOCX_P0415 -->
Termination cần notice date, last working day, payroll last date, benefit end date và reason, future termination được cancel và change có kiểm soát sau khi downstream đã chuẩn bị final pay.
<!-- DOCX_P0416 -->
Leaver event thu hồi assignment và access theo effective date nhưng không thay đổi route và action snapshot đã có, delegation và reassignment là deferred.
<!-- DOCX_P0417 -->
Archive sau termination giữ quan hệ tới contract, request, timesheet, payroll và audit, không xóa vật lý, phục vụ tra cứu và migration.
<!-- DOCX_P0418 -->
Ghi chú — cần khách hàng xác nhận: join và rehire và return-from-break được phân biệt ra sao, rehire dùng employee ID cũ hay mã mới, reset service date và leave và seniority hay nối liên tục theo rule nào.
<!-- DOCX_P0419 -->
Ghi chú — cần khách hàng xác nhận: chuyển company và legal entity thì giữ cùng person ID nhưng tạo employment mới hay chuyển record, contract và leave balance và dependent và history và payroll YTD nào được carry.
<!-- DOCX_P0420 -->
## Use Cases
<!-- DOCX_P0421 -->
13 use case dưới đây quy về các màn hình hồ sơ employee với tabs và các màn hình danh sách:
<!-- DOCX_TABLE_018 -->
| Use cases | Màn hình và UI |
| --- | --- |
| Tạo employee và onboarding, Tab General, Identification, Contact | Màn hình employee detail với tabs General và Identification và Contact |
| Medical, Employment info, Gán OU và reporting line | Tabs Medical và Employment, panel OU assignment |
| Quản lý status và history, Chuyển department, Termination và Archive | Tab History, form transfer, form termination |
| Tìm kiếm và lọc | Màn hình employee list với filter |
| Xem tổng quan hồ sơ, Duplicate detection | Xem tổng quan hồ sơ, Banner duplicate trên detail |
<!-- DOCX_P0422 -->
### Tạo employee và onboarding
<!-- DOCX_P0423 -->
Giải thích: HR Staff tạo hồ sơ employee mới khi nhận việc, từ candidate chuyển sang hoặc nhập trực tiếp cho rehire và return-from-break. Use case phục vụ onboarding hàng loạt đầu năm và lẻ tẻ trong năm. Giá trị là mỗi person có aggregate duy nhất, mã duy nhất, employment đầu tiên effective-dated, sẵn sàng cho contract và workflow và payroll.
<!-- DOCX_P0424 -->
Mô tả
<!-- DOCX_P0425 -->
Actor: HR Staff, HR Manager
<!-- DOCX_P0426 -->
Trigger: Có quyết định tuyển dụng hoặc candidate trúng tuyển cần chuyển thành employee.
<!-- DOCX_P0427 -->
Điều kiện trước: Candidate hoặc thông tin đầu vào đã đủ mandatory theo employee type và nationality, company và department và position đích đã có, rule sinh mã đã cấu hình.
<!-- DOCX_P0428 -->
Luồng chính:
<!-- DOCX_P0429 -->
HR Staff chọn tạo employee mới hoặc chuyển từ candidate.
<!-- DOCX_P0430 -->
Hệ thống sinh Employee ID duy nhất và gợi ý Payroll ID theo rule company.
<!-- DOCX_P0431 -->
HR Staff nhập họ tên tiếng Anh và tiếng Việt, gender, date và place of birth, nationality, ethnicity, religion tùy chọn, marital status, photo.
<!-- DOCX_P0432 -->
HR Staff nhập employment đầu tiên gồm company, department, group, position, grade, type, category, nature, reporting line, effective date, probation, confirmation, official start.
<!-- DOCX_P0433 -->
Hệ thống validate mandatory theo nationality và employee type, kiểm tra duplicate.
<!-- DOCX_P0434 -->
Hệ thống gán Primary OU và snapshot org và employment tại effective date.
<!-- DOCX_P0435 -->
HR Staff upload photo và giấy tờ ban đầu, lưu hồ sơ.
<!-- DOCX_P0436 -->
Hệ thống ghi audit, kiểm tra completeness gate, thông báo cho Line Manager và Identity.
<!-- DOCX_P0437 -->
Điều kiện sau: Employee mới ở trạng thái active hoặc pre-employment theo cấu hình, xuất hiện trên list, sẵn sàng tạo contract và gán calendar, audit đầy đủ.
<!-- DOCX_P0438 -->
Ngoại lệ: Trùng duplicate thì cảnh báo và yêu cầu merge hoặc xác nhận tạo mới. Thiếu mandatory thì chặn và chỉ rõ field. Candidate đã chuyển rồi thì chặn chuyển lần hai.
<!-- DOCX_P0439 -->
Ghi chú — cần khách hàng xác nhận: quy tắc sinh Employee ID và Payroll ID theo company là gì, có tái sử dụng hoặc đổi ID khi transfer không, person ID sinh theo company hay toàn group.
<!-- DOCX_P0440 -->
Ghi chú — cần khách hàng xác nhận: full name English và Vietnamese cấu trúc ra sao, field nào bắt buộc theo nationality và employee type, preferred name xử lý thế nào.
<!-- DOCX_P0441 -->
Fields — Form tạo employee:
<!-- DOCX_TABLE_019 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Employee ID | Chuỗi | Tự động | Duy nhất, không tái sử dụng |
| 2 | Payroll ID | Chuỗi | Có | Theo rule company, duy nhất |
| 3 | Họ tên tiếng Anh | Chuỗi | Có | Hỗ trợ Unicode, thứ tự first và last theo cấu hình |
| 4 | Họ tên tiếng Việt | Chuỗi | Theo nationality | Bắt buộc với national, tùy chọn với expat |
| 5 | Gender | Dropdown | Có | Theo master list |
| 6 | Date of Birth | Ngày | Có | Kiểm tra tuổi lao động |
| 7 | Place of Birth | Chuỗi | Có | Nơi sinh theo giấy tờ |
| 8 | Nationality | Dropdown | Có | Quyết định mandatory identification |
| 9 | Ethnicity | Dropdown | Theo cấu hình | Dân tộc |
| 10 | Religion | Dropdown | Không | Tôn giáo tùy chọn |
| 11 | Marital Status | Dropdown | Có | Tình trạng hôn nhân |
| 12 | Photo | File | Theo cấu hình | Ảnh chân dung theo chuẩn |
| 13 | Company ban đầu | Dropdown | Có | Company sở hữu employment đầu tiên |
| 14 | Effective date | Ngày | Có | Ngày joining chính thức |
| 15 | Nguồn tuyển | Reference | Tự động | Link candidate nếu chuyển từ recruitment |
| 16 | Người tạo | Reference | Tự động | HR Staff thực hiện |
<!-- DOCX_P0442 -->
Workflow: Không cần duyệt khi tạo, completeness gate có thể chặn downstream tới khi đủ mandatory.
<!-- DOCX_P0443 -->
Ràng buộc chính: Employee ID duy nhất và không tái sử dụng, mandatory theo nationality và employee type, duplicate phải xử lý trước khi lưu chính thức, Primary OU gán ngay tại effective date, audit đầy đủ.
<!-- DOCX_P0444 -->
### Tab General
<!-- DOCX_P0445 -->
Giải thích: Tab General hiển thị và sửa thông tin chung của employee gồm tên, gender, birth, nationality, ethnicity, religion, marital status, photo. Use case phục vụ HR Staff duy trì hồ sơ và Employee xem của mình. Giá trị là một nơi duy nhất cho general, có validate và mask phù hợp.
<!-- DOCX_P0446 -->
Mô tả
<!-- DOCX_P0447 -->
Actor: HR Staff, Employee, Line Manager
<!-- DOCX_P0448 -->
Trigger: Người dùng mở employee detail và chọn tab General.
<!-- DOCX_P0449 -->
Điều kiện trước: Employee tồn tại, người dùng có quyền view, quyền edit giới hạn theo field.
<!-- DOCX_P0450 -->
Luồng chính:
<!-- DOCX_P0451 -->
Người dùng mở employee và chọn tab General.
<!-- DOCX_P0452 -->
Hệ thống tải general hiện tại và áp mask nếu cần.
<!-- DOCX_P0453 -->
Người dùng xem photo, tên Anh và Việt, gender, birth, nationality và các field khác.
<!-- DOCX_P0454 -->
Nếu có quyền edit, người dùng chọn sửa và cập nhật field được phép.
<!-- DOCX_P0455 -->
Hệ thống validate định dạng ngày sinh, bắt buộc theo nationality.
<!-- DOCX_P0456 -->
Người dùng lưu, nhập lý do nếu sửa field quan trọng.
<!-- DOCX_P0457 -->
Hệ thống lưu version, ghi audit before và after.
<!-- DOCX_P0458 -->
Hệ thống hiển thị lại tab với dữ liệu mới.
<!-- DOCX_P0459 -->
Điều kiện sau: General đúng và đủ, audit đã ghi, downstream dùng tên mới từ effective date của thay đổi.
<!-- DOCX_P0460 -->
Ngoại lệ: Đổi nationality làm thay đổi mandatory identification thì cảnh báo bổ sung. Sửa tên sau khi đã ký contract thì yêu cầu evidence. Không có quyền edit thì chỉ xem.
<!-- DOCX_P0461 -->
Fields — Tab General:
<!-- DOCX_TABLE_020 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Employee ID | Hiển thị | Hiển thị | Không sửa |
| 2 | Họ tên tiếng Anh | Chuỗi | Có | First và Last theo cấu hình |
| 3 | Họ tên tiếng Việt | Chuỗi | Theo nationality | Có dấu đầy đủ |
| 4 | Gender | Dropdown | Có | Theo master |
| 5 | Date of Birth | Ngày | Có | Kiểm tra tuổi |
| 6 | Place of Birth | Chuỗi | Có | Theo giấy tờ |
| 7 | Nationality | Dropdown | Có | Ảnh hưởng mandatory |
| 8 | Ethnicity | Dropdown | Theo cấu hình | Dân tộc |
| 9 | Religion | Dropdown | Không | Tùy chọn |
| 10 | Marital Status | Dropdown | Có | Độc thân, kết hôn và các giá trị khác |
| 11 | Photo | File | Theo cấu hình | Chuẩn ảnh, có version |
| 12 | Preferred name | Chuỗi | Không | Tên thường gọi nếu có |
<!-- DOCX_P0462 -->
Workflow: Sửa general thông thường không cần duyệt, đổi nationality và tên pháp lý cần HR Manager duyệt.
<!-- DOCX_P0463 -->
Ràng buộc chính: Tên hỗ trợ Unicode Việt và Anh, mandatory theo nationality, đổi tên pháp lý cần evidence, photo theo chuẩn và có version, audit đầy đủ.
<!-- DOCX_P0464 -->
### Tab Identification
<!-- DOCX_P0465 -->
Giải thích: Tab Identification quản lý citizen ID, passport, tax code, social insurance number, health insurance number, work permit cho expat, visa. Use case phục vụ HR Staff nhập và gia hạn giấy tờ tùy thân, Employee xem của mình. Giá trị là mỗi giấy tờ có issue và expiry và place, có reminder, có phân quyền cực hạn chế.
<!-- DOCX_P0466 -->
Mô tả
<!-- DOCX_P0467 -->
Actor: HR Staff, HR Manager, Employee
<!-- DOCX_P0468 -->
Trigger: Người dùng mở tab Identification để xem hoặc cập nhật giấy tờ.
<!-- DOCX_P0469 -->
Điều kiện trước: Employee tồn tại, catalog giấy tờ theo nationality đã có, người dùng có quyền view và edit identification.
<!-- DOCX_P0470 -->
Luồng chính:
<!-- DOCX_P0471 -->
Người dùng mở tab Identification.
<!-- DOCX_P0472 -->
Hệ thống hiển thị citizen ID, passport, tax, SI, HI, work permit, visa kèm issue và expiry.
<!-- DOCX_P0473 -->
Người dùng kiểm tra hạn và trạng thái còn hiệu lực hay sắp hết hạn.
<!-- DOCX_P0474 -->
Nếu có quyền, người dùng thêm hoặc sửa giấy tờ, nhập số, nơi cấp, ngày cấp, ngày hết hạn.
<!-- DOCX_P0475 -->
Hệ thống validate uniqueness số giấy tờ, định dạng, quan hệ cấp và hết hạn.
<!-- DOCX_P0476 -->
Người dùng upload bản scan làm evidence.
<!-- DOCX_P0477 -->
Hệ thống lưu, đặt reminder expiry, ghi audit.
<!-- DOCX_P0478 -->
Hệ thống cảnh báo nếu thiếu giấy tờ bắt buộc theo nationality và employee type.
<!-- DOCX_P0479 -->
Điều kiện sau: Giấy tờ đầy đủ và còn hạn, reminder đã đặt, audit đã ghi, payroll và insurance dùng số mới từ effective date.
<!-- DOCX_P0480 -->
Ngoại lệ: Trùng số giấy tờ với employee khác thì chặn và gợi ý duplicate. Hết hạn thì banner đỏ và chặn downstream nếu cấu hình. Không có quyền thì mask số.
<!-- DOCX_P0481 -->
Ghi chú — cần khách hàng xác nhận: citizen ID và passport và tax và SI và HI và work permit và visa cần field issue và expiry và place và reminder nào, format và uniqueness và expiry validation ra sao, field nào encrypt và mask.
<!-- DOCX_P0482 -->
Fields — Tab Identification:
<!-- DOCX_TABLE_021 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Citizen ID number | Chuỗi | Theo nationality | Duy nhất, kiểm tra định dạng |
| 2 | Citizen ID issue date | Ngày | Theo loại | Ngày cấp |
| 3 | Citizen ID issue place | Chuỗi | Theo loại | Nơi cấp |
| 4 | Passport number | Chuỗi | Theo nationality | Duy nhất, có hạn |
| 5 | Passport issue và expiry | Ngày | Theo loại | Quan hệ cấp trước hết hạn |
| 6 | Tax Code | Chuỗi | Có | Mã số thuế duy nhất |
| 7 | Social Insurance Number | Chuỗi | Có | Số BHXH duy nhất |
| 8 | Health Insurance Number | Chuỗi | Có | Số BHYT |
| 9 | Work Permit | Chuỗi | Với expat | Giấy phép lao động, có hạn |
| 10 | Visa | Chuỗi | Với expat | Thị thực, có hạn |
| 11 | Evidence scan | File | Có | Bản scan mỗi giấy tờ |
| 12 | Reminder expiry | Ngày | Tự động | Nhắc trước hạn theo cấu hình |
| 13 | Trạng thái hiệu lực | Hiển thị | Tự động | Còn hạn, sắp hết, hết hạn |
| 14 | Người cập nhật | Reference | Tự động | Lưu để audit |
<!-- DOCX_P0483 -->
Workflow: Cập nhật identification thông thường không duyệt, cấp mới work permit và visa cần HR Manager duyệt.
<!-- DOCX_P0484 -->
Ràng buộc chính: Số giấy tờ duy nhất, issue và expiry hợp lệ, mandatory theo nationality và employee type, mask và encrypt theo quyền, expiry có reminder, audit đầy đủ.
<!-- DOCX_P0485 -->
### Tab Contact
<!-- DOCX_P0486 -->
Giải thích: Tab Contact quản lý permanent, temporary và mailing address, mobile, home phone, personal email, company email, emergency contact và relationship và phone. Use case phục vụ Employee tự cập nhật contact trong phạm vi cho phép và HR Staff duy trì đầy đủ. Giá trị là contact luôn mới, emergency contact sẵn sàng khi cần, thay đổi nhạy cảm có evidence và approval.
<!-- DOCX_P0487 -->
Mô tả
<!-- DOCX_P0488 -->
Actor: Employee, HR Staff
<!-- DOCX_P0489 -->
Trigger: Employee chuyển nhà hoặc đổi số, HR cần bổ sung emergency contact.
<!-- DOCX_P0490 -->
Điều kiện trước: Employee tồn tại, người dùng có quyền view và edit contact, catalog address và validation đã có.
<!-- DOCX_P0491 -->
Luồng chính:
<!-- DOCX_P0492 -->
Người dùng mở tab Contact.
<!-- DOCX_P0493 -->
Hệ thống hiển thị ba địa chỉ và các số và email và emergency contact.
<!-- DOCX_P0494 -->
Người dùng chọn sửa field được phép như mobile, address, personal email.
<!-- DOCX_P0495 -->
Hệ thống validate định dạng phone và email, kiểm tra trùng company email.
<!-- DOCX_P0496 -->
Với thay đổi quan trọng như emergency contact, hệ thống yêu cầu evidence hoặc approval.
<!-- DOCX_P0497 -->
Người dùng lưu thay đổi kèm effective date.
<!-- DOCX_P0498 -->
Hệ thống lưu history contact, ghi audit.
<!-- DOCX_P0499 -->
Hệ thống thông báo cho HR nếu employee tự sửa.
<!-- DOCX_P0500 -->
Điều kiện sau: Contact mới có hiệu lực, emergency contact đầy đủ, audit đã ghi, notification dùng contact mới.
<!-- DOCX_P0501 -->
Ngoại lệ: Company email trùng thì chặn. Employee sửa field bị cấm thì ẩn. Thiếu emergency contact thì cảnh báo completeness.
<!-- DOCX_P0502 -->
Ghi chú — cần khách hàng xác nhận: personal contact và address và bank và tax và social-insurance và emergency-contact field nào employee tự sửa, thay đổi nào cần evidence và approval và four-eyes và effective date.
<!-- DOCX_P0503 -->
Fields — Tab Contact:
<!-- DOCX_TABLE_022 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Permanent Address | Text | Có | Địa chỉ thường trú đầy đủ |
| 2 | Temporary Address | Text | Tùy chọn | Địa chỉ tạm trú |
| 3 | Mailing Address | Text | Có | Địa chỉ nhận thư, mặc định copy permanent |
| 4 | Mobile | Chuỗi | Có | Số di động, validate định dạng |
| 5 | Home Phone | Chuỗi | Không | Số nhà nếu có |
| 6 | Personal Email | Chuỗi | Có | Email cá nhân duy nhất |
| 7 | Company Email | Chuỗi | Có | Email công ty duy nhất |
| 8 | Emergency Contact name | Chuỗi | Có | Người liên hệ khẩn cấp |
| 9 | Emergency Relationship | Dropdown | Có | Quan hệ với employee |
| 10 | Emergency Phone | Chuỗi | Có | Số khẩn cấp, kiểm tra khác mobile |
| 11 | Effective date | Ngày | Có | Ngày hiệu lực contact mới |
| 12 | Evidence | File | Theo cấu hình | Bằng chứng khi đổi quan trọng |
<!-- DOCX_P0504 -->
Workflow: Employee tự sửa contact thường hiệu lực ngay, đổi emergency contact và bank cần HR duyệt.
<!-- DOCX_P0505 -->
Ràng buộc chính: Phone và email đúng định dạng và duy nhất, emergency contact bắt buộc và phải khác chính employee, thay đổi quan trọng cần evidence và approval, audit đầy đủ.
<!-- DOCX_P0506 -->
### Tab Medical
<!-- DOCX_P0507 -->
Giải thích: Tab Medical quản lý blood group, allergy, chronic disease, disability, health check result, last medical check date. Use case phục vụ HR theo dõi sức khỏe và bố trí công việc offshore và roster phù hợp. Giá trị là dữ liệu sức khỏe được bảo vệ ở mức cao nhất, chỉ role được phép mới xem và sửa và export.
<!-- DOCX_P0508 -->
Mô tả
<!-- DOCX_P0509 -->
Actor: HR Staff, HR Manager
<!-- DOCX_P0510 -->
Trigger: Có kết quả khám sức khỏe định kỳ hoặc employee khai allergy và chronic và disability.
<!-- DOCX_P0511 -->
Điều kiện trước: Employee tồn tại, người dùng có quyền medical riêng, catalog blood và allergy và disability đã có.
<!-- DOCX_P0512 -->
Luồng chính:
<!-- DOCX_P0513 -->
Người có quyền mở tab Medical.
<!-- DOCX_P0514 -->
Hệ thống kiểm tra quyền medical và ghi audit xem.
<!-- DOCX_P0515 -->
Hệ thống hiển thị blood group, allergy, chronic, disability, health check result, last check date đã mask nếu cần.
<!-- DOCX_P0516 -->
Người có quyền sửa cập nhật kết quả khám mới và ngày khám.
<!-- DOCX_P0517 -->
Hệ thống validate ngày khám không tương lai vô lý, kết quả theo catalog.
<!-- DOCX_P0518 -->
Người dùng upload health check result scan.
<!-- DOCX_P0519 -->
Hệ thống lưu version medical, ghi audit chi tiết.
<!-- DOCX_P0520 -->
Hệ thống cảnh báo nếu kết quả ảnh hưởng roster offshore.
<!-- DOCX_P0521 -->
Điều kiện sau: Medical mới nhất đã lưu, audit xem và sửa đầy đủ, roster và assignment cân nhắc yếu tố sức khỏe.
<!-- DOCX_P0522 -->
Ngoại lệ: Không có quyền medical thì ẩn toàn tab. Export medical cần approval riêng. Kết quả bất thường thì chỉ HR Manager và y tế xem chi tiết.
<!-- DOCX_P0523 -->
Ghi chú — cần khách hàng xác nhận: medical và ID và tax và insurance là field nhạy cảm, quyền xem và sửa và export tách biệt ra sao, bank và national ID và medical và family data được encrypt và mask thế nào và export có che dữ liệu không.
<!-- DOCX_P0524 -->
Fields — Tab Medical:
<!-- DOCX_TABLE_023 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Blood Group | Dropdown | Tùy chọn | Nhóm máu |
| 2 | Allergy | Text | Tùy chọn | Dị ứng đã biết |
| 3 | Chronic Disease | Text | Tùy chọn | Bệnh mãn tính |
| 4 | Disability | Dropdown và Text | Tùy chọn | Khuyết tật và mô tả |
| 5 | Health Check Result | Dropdown và Text | Theo đợt khám | Kết quả khám, đạt và lưu ý |
| 6 | Last Medical Check Date | Ngày | Có khi có kết quả | Ngày khám gần nhất |
| 7 | Next Check Due | Ngày | Tự động | Hạn khám tiếp theo |
| 8 | Evidence scan | File | Có | Kết quả khám scan |
| 9 | Ghi chú y tế | Text | Không | Chỉ y tế và HR Manager xem |
| 10 | Audit xem | Tự động | Tự động | Ghi ai xem medical khi nào |
<!-- DOCX_P0525 -->
Workflow: Cập nhật medical cần quyền riêng, không cần duyệt nhưng ghi audit nặng, export cần approval.
<!-- DOCX_P0526 -->
Ràng buộc chính: Tab medical quyền cực hạn chế, Line Manager và Employee thường không xem chi tiết, mọi xem và sửa và export đều audit, evidence khám phải lưu, không dùng medical cho mục đích phân biệt đối xử.
<!-- DOCX_P0527 -->
### Employment info
<!-- DOCX_P0528 -->
Giải thích: Quản lý company, department, team và group, position, job grade, employment type, employee category, nature of employment, reporting line, effective date, probation, confirmation date, official start date, retirement date. Use case là trung tâm của employment, phục vụ HR Staff duy trì và Line Manager tra cứu. Giá trị là mọi assignment đều effective-dated và snapshot cho workflow và payroll.
<!-- DOCX_P0529 -->
Mô tả
<!-- DOCX_P0530 -->
Actor: HR Staff, HR Manager, Line Manager
<!-- DOCX_P0531 -->
Trigger: Onboarding, hết thử việc, điều chỉnh position và grade, đổi nature, đến tuổi nghỉ hưu.
<!-- DOCX_P0532 -->
Điều kiện trước: Employee tồn tại, master company và department và position và grade và type đã có, người dùng có quyền edit employment.
<!-- DOCX_P0533 -->
Luồng chính:
<!-- DOCX_P0534 -->
Người dùng mở tab Employment.
<!-- DOCX_P0535 -->
Hệ thống hiển thị employment hiện tại và history effective.
<!-- DOCX_P0536 -->
Người dùng tạo thay đổi mới với effective date như xác nhận chính thức, đổi position, đổi nature.
<!-- DOCX_P0537 -->
Hệ thống validate probation và confirmation và official start và retirement hợp lệ.
<!-- DOCX_P0538 -->
Hệ thống kiểm tra overlap và gap effective period.
<!-- DOCX_P0539 -->
Người dùng upload decision nếu thay đổi cần quyết định.
<!-- DOCX_P0540 -->
Hệ thống lưu history mới, cập nhật current assignment tại effective date, snapshot cho downstream.
<!-- DOCX_P0541 -->
Hệ thống thông báo cho manager mới và Identity và payroll.
<!-- DOCX_P0542 -->
Điều kiện sau: Employment mới có hiệu lực đúng ngày, history cũ còn nguyên, downstream nhận snapshot mới cho request mới.
<!-- DOCX_P0543 -->
Ngoại lệ: Probation và confirmation vô lý thì chặn. Overlap effective thì chặn hoặc yêu cầu precedence. Backdated sau payroll lock thì chuyển sang correction.
<!-- DOCX_P0544 -->
Ghi chú — cần khách hàng xác nhận: probation và confirmation và official start và retirement và termination effective-date rules là gì, confirmation trễ thì employment tính từ ngày nào.
<!-- DOCX_P0545 -->
Fields — Tab Employment:
<!-- DOCX_TABLE_024 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Company | Dropdown | Có | Company sở hữu employment |
| 2 | Department | Dropdown | Có | Department hiện tại |
| 3 | Team và Group | Dropdown | Theo cấu trúc | Group trực thuộc department |
| 4 | Position | Dropdown | Có | Vị trí công việc |
| 5 | Job Grade | Dropdown | Có | Cấp bậc theo master |
| 6 | Employment Type | Dropdown | Có | Expat secondee, PVEP secondee, national direct hire và các giá trị khác |
| 7 | Employee Category | Dropdown | Có | Theo master đã chốt |
| 8 | Nature of Employment | Dropdown | Có | Onshore, offshore và các giá trị khác |
| 9 | Reporting Line | Reference | Có | Quản lý trực tiếp tại effective date |
| 10 | Effective Date | Ngày | Có | Ngày hiệu lực employment này |
| 11 | Probation | Ngày và số tháng | Theo loại | Thời gian thử việc |
| 12 | Confirmation Date | Ngày | Khi xác nhận | Ngày chính thức |
| 13 | Official Start Date | Ngày | Có | Ngày tính thâm niên chính thức |
| 14 | Retirement Date | Ngày | Khi có | Ngày nghỉ hưu dự kiến |
| 15 | Work location | Dropdown | Có | Nơi làm việc hiệu lực |
| 16 | Timezone và Roster | Dropdown | Có | Múi giờ và ca và roster |
<!-- DOCX_P0546 -->
Workflow: Thay đổi employment thường cần HR Manager duyệt, xác nhận chính thức cần Line Manager xác nhận thử việc.
<!-- DOCX_P0547 -->
Ràng buộc chính: Mọi thay đổi có effective date, không ghi đè history, probation và confirmation và retirement hợp lệ, reporting line effective-dated để workflow lịch sử không đổi theo manager hiện tại.
<!-- DOCX_P0548 -->
### Gán OU và assignment và reporting line
<!-- DOCX_P0549 -->
Giải thích: Gán employee vào OU, xác định Primary OU, gán các assignment quản lý như GM và DGM và LM và DLM và Group Leader và Secretary, xác định reporting line cho approval. Use case phục vụ HR Staff sau onboarding và sau mỗi transfer. Giá trị là approval routing luôn resolve đúng người tại thời điểm submit, overlap vượt cardinality bị chặn.
<!-- DOCX_P0550 -->
Mô tả
<!-- DOCX_P0551 -->
Actor: HR Staff, HR Manager
<!-- DOCX_P0552 -->
Trigger: Onboarding mới, transfer, bổ nhiệm quản lý, tái cấu trúc OU.
<!-- DOCX_P0553 -->
Điều kiện trước: OU tree và discriminator đã có, employee tồn tại, cardinality rule đã cấu hình, người được gán còn active.
<!-- DOCX_P0554 -->
Luồng chính:
<!-- DOCX_P0555 -->
HR Staff mở panel OU assignment của employee.
<!-- DOCX_P0556 -->
Hệ thống hiển thị Primary OU hiện tại và các assignment quản lý effective.
<!-- DOCX_P0557 -->
HR Staff chọn OU mới, chọn role assignment, nhập validFrom và validTo.
<!-- DOCX_P0558 -->
Hệ thống kiểm tra cardinality GM một, DGM một đến nhiều, LM một, DLM một đến nhiều, Group Leader một, Secretary không đến nhiều.
<!-- DOCX_P0559 -->
Hệ thống kiểm tra overlap effective trong cùng OU và role.
<!-- DOCX_P0560 -->
HR Staff xác nhận, nhập lý do và decision nếu bổ nhiệm.
<!-- DOCX_P0561 -->
Hệ thống lưu assignment mới, cập nhật Primary OU tại effective date, snapshot cho workflow.
<!-- DOCX_P0562 -->
Hệ thống thông báo cho manager cũ và mới và Identity.
<!-- DOCX_P0563 -->
Điều kiện sau: Primary OU mới có hiệu lực đúng ngày, assignment cũ giữ validTo, cardinality không vi phạm, workflow mới resolve đúng.
<!-- DOCX_P0564 -->
Ngoại lệ: Overlap vượt cardinality thì chặn và báo ambiguity. Gán người đã nghỉ việc thì chặn. Tái cấu trúc OU chưa duyệt thì chặn gán.
<!-- DOCX_P0565 -->
Fields — Panel OU assignment:
<!-- DOCX_TABLE_025 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Employee | Reference | Hiển thị | Người được gán |
| 2 | Primary OU | Dropdown OU | Có | OU chính tại effective date |
| 3 | Role assignment | Dropdown | Có | GM, DGM, LM, DLM, Group Leader, Secretary |
| 4 | Scope OU | Dropdown OU | Có | OU mà role có hiệu lực |
| 5 | ValidFrom | Ngày | Có | Ngày bắt đầu assignment |
| 6 | ValidTo | Ngày | Tùy chọn | Ngày kết thúc, trống là còn hiệu lực |
| 7 | Trạng thái | Enum | Tự động | Effective, future, expired |
| 8 | Decision | Reference | Theo loại | Quyết định bổ nhiệm nếu có |
| 9 | Lý do | Text | Có | Lý do gán và thay đổi |
| 10 | Người gán | Reference | Tự động | HR thực hiện |
| 11 | Audit | Tự động | Tự động | Lịch sử gán và thu hồi |
| 12 | Cảnh báo overlap | Hiển thị | Tự động | Báo khi vượt cardinality |
<!-- DOCX_P0566 -->
Workflow: Gán thường cần HR Manager duyệt, bổ nhiệm GM và LM cần GM và DGM duyệt theo phân cấp.
<!-- DOCX_P0567 -->
Ràng buộc chính: Cardinality phải giữ, overlap vượt bị chặn không lấy ngẫu nhiên, typed PER cho cá nhân và OU cho đơn vị, Code OU và title là master data không hard-code, snapshot tại submit là bất biến.
<!-- DOCX_P0568 -->
### Quản lý employment status và history
<!-- DOCX_P0569 -->
Giải thích: Theo dõi mọi thay đổi employment như promotion, transfer, rotation, secondment, acting position và trạng thái active và inactive và resigned và withdrawal dưới dạng history effective. Use case phục vụ HR tra cứu quá khứ và tái dựng state tại bất kỳ as-of date nào. Giá trị là không mất lịch sử, không ghi đè, báo cáo và payroll dùng đúng state từng ngày.
<!-- DOCX_P0570 -->
Mô tả
<!-- DOCX_P0571 -->
Actor: HR Staff, HR Manager
<!-- DOCX_P0572 -->
Trigger: Có sự kiện employment mới hoặc cần tra cứu history.
<!-- DOCX_P0573 -->
Điều kiện trước: Employee tồn tại, catalog status change đã có, người dùng có quyền view và edit history.
<!-- DOCX_P0574 -->
Luồng chính:
<!-- DOCX_P0575 -->
Người dùng mở tab History của employee.
<!-- DOCX_P0576 -->
Hệ thống hiển thị timeline status từ joining tới hiện tại theo effective date.
<!-- DOCX_P0577 -->
Người dùng chọn một row để xem from và to snapshot.
<!-- DOCX_P0578 -->
Nếu có sự kiện mới, người dùng tạo history row với effective date, end date, status change, lý do.
<!-- DOCX_P0579 -->
Hệ thống validate không overlap trong cùng dimension nếu chỉ có một assignment chính.
<!-- DOCX_P0580 -->
Hệ thống lưu row mới, giữ các row cũ bất biến.
<!-- DOCX_P0581 -->
Hệ thống cập nhật current state tại ngày hiện tại từ row effective mới nhất.
<!-- DOCX_P0582 -->
Hệ thống ghi audit và thông báo cho payroll nếu ảnh hưởng tính lương.
<!-- DOCX_P0583 -->
Điều kiện sau: History đầy đủ và có thứ tự, current state đúng, audit đầy đủ, có thể tái dựng as-of bất kỳ.
<!-- DOCX_P0584 -->
Ngoại lệ: Overlap trong cùng dimension thì chặn hoặc yêu cầu precedence. Sửa row đã dùng trong payroll locked thì chuyển sang correction version. Future-dated row được edit và cancel tới trước effective date.
<!-- DOCX_P0585 -->
Ghi chú — cần khách hàng xác nhận: company và department và position và grade và cost center và location và manager và work schedule cần lưu effective-dated history thế nào, có cho gap và overlap và future-dated change không.
<!-- DOCX_P0586 -->
Ghi chú — cần khách hàng xác nhận: khi nhiều employment event cùng effective date thì thứ tự join và rehire và transfer và promotion và contract và salary và termination nào thắng và downstream nhận snapshot nào.
<!-- DOCX_P0587 -->
Fields — Tab History:
<!-- DOCX_TABLE_026 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Effective Date | Ngày | Có | Ngày hiệu lực của row |
| 2 | End Date | Ngày | Tùy chọn | Ngày kết thúc hiệu lực |
| 3 | Status Change | Dropdown | Có | Promotion, transfer, rotation, secondment, acting và trạng thái |
| 4 | From snapshot | Hiển thị | Tự động | Giá trị trước thay đổi |
| 5 | To snapshot | Đa field | Có | Giá trị sau thay đổi |
| 6 | Lý do | Text | Có | Lý do thay đổi |
| 7 | Source request | Reference | Tùy chọn | Request nguồn nếu có |
| 8 | Document | File | Theo loại | Decision và evidence |
| 9 | Người tạo row | Reference | Tự động | HR thực hiện |
| 10 | Trạng thái row | Enum | Tự động | Current, future, expired, corrected |
| 11 | Version | Số | Tự động | Version của row |
| 12 | Audit | Tự động | Tự động | Lịch sử tạo và correction |
<!-- DOCX_P0588 -->
Workflow: Tạo history thường cần HR Manager duyệt, correction sau payroll lock cần exception approval.
<!-- DOCX_P0589 -->
Ràng buộc chính: Periods không overlap trong cùng dimension nếu chỉ một assignment chính, sửa sau payroll phải tạo correction version không ghi đè, future-dated xử lý rõ edit và cancel, tái dựng as-of phải giải thích source event.
<!-- DOCX_P0590 -->
### Chuyển department giữ snapshot cũ
<!-- DOCX_P0591 -->
Giải thích: Thực hiện chuyển nhân viên từ department này sang department khác, có thể kèm đổi group, position, manager, cost center. Use case phục vụ tái cấu trúc và luân chuyển. Giá trị là request đã submit giữ Approval OU cũ, request mới dùng Primary OU mới, ledger dùng Activity OU từng ngày, không split và không reroute request spanning transfer.
<!-- DOCX_P0592 -->
Mô tả
<!-- DOCX_P0593 -->
Actor: HR Staff, HR Manager, Line Manager
<!-- DOCX_P0594 -->
Trigger: Có quyết định điều chuyển hoặc tái cấu trúc OU.
<!-- DOCX_P0595 -->
Điều kiện trước: Employee đang active, department đích còn biên chế, manager đích đã rõ, effective date đã chốt, decision đã ký nếu cần.
<!-- DOCX_P0596 -->
Luồng chính:
<!-- DOCX_P0597 -->
HR Staff mở form chuyển department của employee.
<!-- DOCX_P0598 -->
Hệ thống hiển thị from snapshot gồm OU, position, manager, cost center hiện tại.
<!-- DOCX_P0599 -->
HR Staff nhập to gồm department và group mới, position, manager, cost center, effective date.
<!-- DOCX_P0600 -->
Hệ thống kiểm tra cardinality và overlap và biên chế đích.
<!-- DOCX_P0601 -->
HR Staff đính kèm decision và nhập lý do.
<!-- DOCX_P0602 -->
HR Manager và manager cũ và mới xác nhận theo workflow.
<!-- DOCX_P0603 -->
Hệ thống cập nhật Primary OU mới tại effective date, tạo history row, snapshot cho downstream.
<!-- DOCX_P0604 -->
Hệ thống thông báo cho employee, manager cũ và mới, Identity, payroll.
<!-- DOCX_P0605 -->
Điều kiện sau: Primary mới hiệu lực đúng ngày, history có đủ from và to, request cũ giữ OU cũ, ledger mới dùng OU mới.
<!-- DOCX_P0606 -->
Ngoại lệ: Department đích hết biên chế thì cảnh báo. Effective date trong kỳ payroll locked thì cần exception. Hủy future transfer trước effective date thì revert Primary dự kiến.
<!-- DOCX_P0607 -->
Fields — Form chuyển department:
<!-- DOCX_TABLE_027 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Employee | Reference | Hiển thị | Người chuyển |
| 2 | From Department | Hiển thị | Tự động | Department nguồn từ snapshot |
| 3 | To Department | Dropdown | Có | Department đích |
| 4 | From và To Group | Dropdown | Theo cấu trúc | Group nguồn và đích |
| 5 | From và To Position | Dropdown | Có | Position trước và sau |
| 6 | From và To Manager | Reference | Có | Manager trước và sau |
| 7 | From và To Cost Center | Dropdown | Có | Cost center trước và sau |
| 8 | Effective Date | Ngày | Có | Ngày chuyển chính thức |
| 9 | Decision | Reference và File | Theo loại | Quyết định điều chuyển |
| 10 | Lý do | Text | Có | Lý do chuyển |
| 11 | Xác nhận manager | Checkbox | Theo workflow | Manager cũ và mới xác nhận |
| 12 | Thông báo | List | Tự động | Danh sách người nhận thông báo |
<!-- DOCX_P0608 -->
Workflow: Chuyển department cần HR Manager duyệt kèm xác nhận của manager cũ và mới.
<!-- DOCX_P0609 -->
Ràng buộc chính: Giữ snapshot cũ cho request đã submit, Primary mới chỉ dùng cho request mới, ledger dùng Activity OU từng ngày, transfer nhiều dimension trong một transaction phải atomic.
<!-- DOCX_P0610 -->
### Termination và Archive giữ quan hệ workflow và payroll
<!-- DOCX_P0611 -->
Giải thích: Kết thúc employment khi nghỉ việc, hết hợp đồng không tái ký, withdrawal, và sau đó archive hồ sơ. Use case phục vụ HR xử lý leaver đúng ngày và giữ lịch sử. Giá trị là thu hồi assignment và access đúng effective date mà không làm mất route và action snapshot đã có, không gãy tham chiếu payroll và timesheet.
<!-- DOCX_P0612 -->
Mô tả
<!-- DOCX_P0613 -->
Actor: HR Staff, HR Manager
<!-- DOCX_P0614 -->
Trigger: Có đơn nghỉ việc được duyệt, quyết định chấm dứt, hết hạn không gia hạn.
<!-- DOCX_P0615 -->
Điều kiện trước: Employee đang active, termination reason đã rõ, notice date và last working day đã chốt, final pay chưa chốt hoặc đã có plan xử lý.
<!-- DOCX_P0616 -->
Luồng chính:
<!-- DOCX_P0617 -->
HR Staff mở form termination của employee.
<!-- DOCX_P0618 -->
HR Staff nhập notice date, last working day, payroll last date, benefit end date, reason.
<!-- DOCX_P0619 -->
Hệ thống kiểm tra request đang chạy, contract active, payroll mở, access cần thu hồi.
<!-- DOCX_P0620 -->
HR Manager duyệt termination.
<!-- DOCX_P0621 -->
Hệ thống chuyển employment sang terminated tại effective date, tạo leaver event cho Identity.
<!-- DOCX_P0622 -->
Identity thu hồi assignment và access theo effective date, request mới resolve theo dữ liệu mới, request cũ giữ snapshot.
<!-- DOCX_P0623 -->
HR Staff kiểm tra final pay và bàn giao, sau đó archive hồ sơ với lý do.
<!-- DOCX_P0624 -->
Hệ thống giữ quan hệ tới contract, request, timesheet, payroll, audit và cho tra cứu archived.
<!-- DOCX_P0625 -->
Điều kiện sau: Employment terminated đúng ngày, access đã thu hồi, hồ sơ archived chỉ đọc, lịch sử còn nguyên để audit và migration.
<!-- DOCX_P0626 -->
Ngoại lệ: Future termination bị cancel sau khi downstream đã chuẩn bị final pay thì phải reverse có kiểm soát. Termination trong kỳ payroll locked cần exception approval. Thiếu bàn giao thì cảnh báo nhưng không chặn nếu có override duyệt.
<!-- DOCX_P0627 -->
Ghi chú — cần khách hàng xác nhận: termination cần notice date và last working day và payroll last date và benefit end date và reason nào, future termination được cancel và change sau khi downstream đã chuẩn bị final pay ra sao.
<!-- DOCX_P0628 -->
Fields — Form termination và archive:
<!-- DOCX_TABLE_028 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Employee | Reference | Hiển thị | Người nghỉ việc |
| 2 | Notice Date | Ngày | Có | Ngày báo nghỉ |
| 3 | Last Working Day | Ngày | Có | Ngày làm việc cuối |
| 4 | Payroll Last Date | Ngày | Có | Ngày tính lương cuối |
| 5 | Benefit End Date | Ngày | Có | Ngày kết thúc phúc lợi |
| 6 | Reason | Dropdown và Text | Có | Lý do nghỉ theo catalog |
| 7 | Decision và evidence | File | Theo loại | Quyết định chấm dứt |
| 8 | Bàn giao | Checklist | Theo cấu hình | Tài sản và công việc bàn giao |
| 9 | Leaver event | Tự động | Tự động | Event gửi Identity thu hồi access |
| 10 | Archive reason | Text | Có khi archive | Lý do lưu trữ |
| 11 | Archive date | Ngày | Có khi archive | Ngày lưu trữ |
| 12 | Người duyệt | Reference | Tự động | HR Manager duyệt |
<!-- DOCX_P0629 -->
Workflow: Termination cần HR Manager duyệt, archive sau termination hiệu lực ngay khi đủ bàn giao hoặc override duyệt.
<!-- DOCX_P0630 -->
Ràng buộc chính: Termination giữ quan hệ tới contract và request và timesheet và payroll và audit, thu hồi access theo effective date nhưng không đổi snapshot đã có, archive thay hard-delete, future termination cancel có kiểm soát.
<!-- DOCX_P0631 -->
### Tìm kiếm và lọc hồ sơ
<!-- DOCX_P0632 -->
Giải thích: Tìm kiếm và lọc employee theo Employee ID, Employee Name, Company, Department, Position, Grade, Employment Status, Employee Type, Nationality, Contract Type, Joining date và year. Use case phục vụ HR tra cứu hàng ngày và Line Manager tìm team. Giá trị là server-side filter và sort và page nhanh, hỗ trợ Unicode, đúng quyền.
<!-- DOCX_P0633 -->
Mô tả
<!-- DOCX_P0634 -->
Actor: HR Staff, HR Manager, Line Manager, Employee
<!-- DOCX_P0635 -->
Trigger: Người dùng mở employee list và nhập điều kiện tìm.
<!-- DOCX_P0636 -->
Điều kiện trước: Người dùng có quyền view phạm vi, master filter đã có, dữ liệu đã index.
<!-- DOCX_P0637 -->
Luồng chính:
<!-- DOCX_P0638 -->
Người dùng mở employee list.
<!-- DOCX_P0639 -->
Người dùng nhập ID hoặc tên hoặc chọn company, department, position.
<!-- DOCX_P0640 -->
Người dùng chọn grade, status, type, nationality, contract, joining.
<!-- DOCX_P0641 -->
Hệ thống áp quyền phạm vi và filter server-side.
<!-- DOCX_P0642 -->
Hệ thống trả kết quả có sort và page, highlight future và expired.
<!-- DOCX_P0643 -->
Người dùng mở chi tiết, lưu saved view nếu cần.
<!-- DOCX_P0644 -->
Hệ thống ghi audit search với filter nhạy cảm nếu cấu hình.
<!-- DOCX_P0645 -->
Người dùng export từ kết quả nếu có quyền.
<!-- DOCX_P0646 -->
Điều kiện sau: Kết quả đúng filter và đúng quyền, saved view dùng lại được, export từ kết quả giữ nguyên filter.
<!-- DOCX_P0647 -->
Ngoại lệ: Không có kết quả thì gợi ý nới filter. Filter nhạy cảm vượt quyền thì chặn. Dữ liệu lớn thì page không treo.
<!-- DOCX_P0648 -->
Ghi chú — cần khách hàng xác nhận: list và search phải hỗ trợ filter và saved view và sort và pagination và as-of date nào, kết quả có phụ thuộc effective date và quyền tại thời điểm xem không, SLA search với dữ liệu nhiều company là gì.
<!-- DOCX_P0649 -->
Fields — Bộ lọc employee list:
<!-- DOCX_TABLE_029 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Employee ID | Chuỗi | Tùy chọn | Tìm chính xác hoặc gần đúng |
| 2 | Employee Name | Chuỗi | Tùy chọn | Việt và Anh, hỗ trợ không dấu |
| 3 | Company | Dropdown | Tùy chọn | Lọc theo quyền |
| 4 | Department | Dropdown | Tùy chọn | Theo OU tree |
| 5 | Position | Dropdown | Tùy chọn | Vị trí |
| 6 | Grade | Dropdown | Tùy chọn | Assistant, officer, senior, supervisor, line manager, GM và DGM |
| 7 | Employment Status | Dropdown | Tùy chọn | Active, inactive, resigned, withdrawal và các giá trị khác |
| 8 | Employee Type | Dropdown | Tùy chọn | Expat secondee, PVEP secondee, national direct hire |
| 9 | Nationality | Dropdown | Tùy chọn | Quốc tịch |
| 10 | Contract Type | Dropdown | Tùy chọn | Loại hợp đồng hiện tại |
| 11 | Joining date và year | Ngày và Số | Tùy chọn | Ngày và năm joining |
| 12 | Saved view | Dropdown | Tùy chọn | View đã lưu của người dùng |
| 13 | As-of date | Ngày | Tùy chọn | Xem state tại ngày quá khứ |
| 14 | Sort và page | Option | Tự động | Sort nhiều cột, page server-side |
<!-- DOCX_P0650 -->
Workflow: Không cần duyệt, chỉ tìm và xem.
<!-- DOCX_P0651 -->
Ràng buộc chính: Server-side filter và sort và page, Unicode Việt và Anh, filter theo quyền, future và expired phân biệt rõ, saved view theo người dùng, SLA search phải được chốt.
<!-- DOCX_P0652 -->
### Xem tổng quan hồ sơ
<!-- DOCX_P0653 -->
Giải thích: Xem toàn cảnh một employee trên một màn hình gồm general, employment, contract current, dependent, work history timeline, qualification, performance gần nhất, compensation current, attachment completeness. Use case phục vụ HR Manager và Line Manager ra quyết định transfer và promotion và review. Giá trị là một nơi thấy hết mà vẫn mask field nhạy cảm theo role.
<!-- DOCX_P0654 -->
Mô tả
<!-- DOCX_P0655 -->
Actor: HR Staff, HR Manager, Line Manager
<!-- DOCX_P0656 -->
Trigger: Người dùng chọn xem 360 từ employee detail.
<!-- DOCX_P0657 -->
Điều kiện trước: Employee tồn tại, người dùng có quyền 360, các sub-module đã có dữ liệu.
<!-- DOCX_P0658 -->
Luồng chính:
<!-- DOCX_P0659 -->
Người dùng mở employee và chọn xem 360.
<!-- DOCX_P0660 -->
Hệ thống kiểm tra quyền từng khối general, contract, compensation, medical, ethics.
<!-- DOCX_P0661 -->
Hệ thống tải snapshot current của từng khối, không live join lịch sử sai ngày.
<!-- DOCX_P0662 -->
Hệ thống hiển thị header employee kèm Primary OU và manager và status.
<!-- DOCX_P0663 -->
Hệ thống hiển thị timeline work history và contract và salary tóm tắt.
<!-- DOCX_P0664 -->
Người dùng mở rộng từng khối để xem chi tiết nếu có quyền.
<!-- DOCX_P0665 -->
Hệ thống mask khối nhạy cảm và ghi audit xem 360.
<!-- DOCX_P0666 -->
Người dùng in hoặc export 360 nếu có quyền.
<!-- DOCX_P0667 -->
Điều kiện sau: Toàn cảnh đúng quyền, audit đã ghi, sẵn sàng cho quyết định.
<!-- DOCX_P0668 -->
Ngoại lệ: Khối không có quyền thì hiển thị khóa và không lộ dữ liệu. Dữ liệu thiếu thì cảnh báo completeness. Tải nặng thì lazy load từng khối.
<!-- DOCX_P0669 -->
Fields — Màn hình 360:
<!-- DOCX_TABLE_030 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Header employee | Hiển thị | Hiển thị | Mã, tên, company, department, position, status |
| 2 | Khối General | Tóm tắt | Hiển thị | Tên, birth, nationality, contact cơ bản |
| 3 | Khối Employment | Tóm tắt | Hiển thị | OU, manager, type, nature, effective |
| 4 | Khối Contract current | Tóm tắt | Hiển thị | Loại, thời hạn, trạng thái |
| 5 | Khối Dependent | Số lượng | Hiển thị | Số dependent và eligibility tóm tắt |
| 6 | Khối Work history | Timeline | Hiển thị | Các mốc transfer và promotion |
| 7 | Khối Qualification | List | Hiển thị | Bằng cấp và expiry |
| 8 | Khối Performance | Tóm tắt | Hiển thị | Rating gần nhất |
| 9 | Khối Compensation | Tóm tắt | Theo quyền | Lương current đã mask nếu cần |
| 10 | Khối Medical | Cảnh báo | Theo quyền | Chỉ cảnh báo roster nếu được phép |
| 11 | Completeness | Phần trăm | Tự động | Phần trăm mandatory đã đủ |
| 12 | Audit xem | Tự động | Tự động | Ghi ai xem 360 khi nào |
<!-- DOCX_P0670 -->
Workflow: Không cần duyệt, chỉ xem tổng hợp.
<!-- DOCX_P0671 -->
Ràng buộc chính: Mỗi khối áp quyền riêng, medical và compensation và ethics mask nặng, dữ liệu từ snapshot đúng ngày, audit xem 360, lazy load để nhanh.
<!-- DOCX_P0672 -->
### Duplicate detection
<!-- DOCX_P0673 -->
Giải thích: Phát hiện trùng employee theo national ID, passport, tax, insurance, email, tên và birth, và hướng dẫn merge và correct. Use case phục vụ HR Manager giữ data quality khi onboarding và migration. Giá trị là ngăn hai hồ sơ cho cùng một person, xử lý trùng có audit, không mất history.
<!-- DOCX_P0674 -->
Mô tả
<!-- DOCX_P0675 -->
Actor: HR Staff, HR Manager
<!-- DOCX_P0676 -->
Trigger: Tạo employee mới, import bulk, migration, job data quality chạy định kỳ.
<!-- DOCX_P0677 -->
Điều kiện trước: Rule duplicate đã cấu hình, người dùng có quyền xử lý duplicate, dữ liệu đã chuẩn hóa.
<!-- DOCX_P0678 -->
Luồng chính:
<!-- DOCX_P0679 -->
Hệ thống kiểm tra trùng khi tạo và khi import và theo job định kỳ.
<!-- DOCX_P0680 -->
Hệ thống liệt kê candidate trùng kèm score và field trùng.
<!-- DOCX_P0681 -->
HR Staff mở so sánh side by side hai hồ sơ.
<!-- DOCX_P0682 -->
HR Manager quyết định merge hay giữ hai hồ sơ riêng hay correct field.
<!-- DOCX_P0683 -->
Nếu merge, hệ thống giữ person chính, chuyển employment và history và attachment sang, giữ legacy IDs.
<!-- DOCX_P0684 -->
Hệ thống ghi audit merge gồm before và after và người duyệt.
<!-- DOCX_P0685 -->
Hệ thống thông báo cho owner dữ liệu và downstream nếu ID thay đổi.
<!-- DOCX_P0686 -->
Job theo dõi duplicate tồn đọng và SLA xử lý.
<!-- DOCX_P0687 -->
Điều kiện sau: Không còn duplicate sai, merge giữ đủ history và legacy IDs, audit đầy đủ.
<!-- DOCX_P0688 -->
Ngoại lệ: Hai person trùng tên nhưng khác giấy tờ thì đánh dấu không trùng. Merge nhầm thì unmerge có kiểm soát nếu còn snapshot. Import bulk trùng thì vào error file.
<!-- DOCX_P0689 -->
Ghi chú — cần khách hàng xác nhận: duplicate detection theo ID và passport và tax và email và quy trình merge và unmerge hai hồ sơ ra sao, national ID và passport và email nào dùng detect chính và ngưỡng score thế nào.
<!-- DOCX_P0690 -->
Fields — Màn hình duplicate:
<!-- DOCX_TABLE_031 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Rule detect | Hiển thị | Hiển thị | Các key dùng detect |
| 2 | Candidate trùng | List | Hiển thị | Mã, tên, giấy tờ, score |
| 3 | So sánh side by side | Hiển thị | Hiển thị | Từng field hai bên |
| 4 | Quyết định | Dropdown | Có | Merge, giữ riêng, correct |
| 5 | Person chính | Reference | Khi merge | Hồ sơ giữ lại |
| 6 | Legacy IDs | List | Tự động | IDs cũ được giữ |
| 7 | Lý do merge | Text | Có | Bắt buộc |
| 8 | Người duyệt merge | Reference | Tự động | HR Manager duyệt |
| 9 | Audit merge | Tự động | Tự động | Before và after |
| 10 | SLA xử lý | Ngày | Tự động | Hạn xử lý duplicate |
<!-- DOCX_P0691 -->
Workflow: Phát hiện tự động, merge và unmerge cần HR Manager duyệt.
<!-- DOCX_P0692 -->
Ràng buộc chính: Key detect phải chốt, merge giữ history và legacy IDs, unmerge chỉ khi còn snapshot, audit đầy đủ, bulk trùng vào error file.
<!-- DOCX_P0693 -->
## Business Rules
<!-- DOCX_TABLE_032 -->
| Rule | Chi tiết |
| --- | --- |
| Mã duy nhất | Employee ID duy nhất và không tái sử dụng, Payroll ID duy nhất theo rule company |
| Aggregate duy nhất | Mỗi person một aggregate, rehire và return-from-break phải phân biệt và giữ lịch sử |
| Mandatory theo loại | Field bắt buộc theo nationality và employee type, preferred name và legal name rõ ràng |
| Giấy tờ có hạn | Mọi giấy tờ có issue và expiry và place, uniqueness, reminder, mandatory theo loại |
| Contact và emergency | Emergency contact bắt buộc và khác employee, company email duy nhất, thay đổi quan trọng cần evidence và approval |
| Medical bảo vệ | Medical quyền riêng, encrypt và mask, mọi xem và sửa và export đều audit, không dùng phân biệt đối xử |
| Effective-dated | Company và department và position và grade và cost center và location và manager và schedule đều effective-dated, không ghi đè |
| Snapshot bất biến | Submit snapshot org và employment và contract và salary và policy, historical không live join master hiện tại |
| Primary và Activity | Request đã submit giữ Approval OU cũ, request mới dùng Primary mới, ledger dùng Activity OU từng ngày, spanning không split và không reroute |
| Cardinality | GM tối đa một, DGM một đến nhiều, LM một, DLM một đến nhiều, Group Leader một, Secretary không đến nhiều, overlap vượt bị chặn |
| Typed reference | PER cho cá nhân, OU cho đơn vị, workflow definition chỉ dùng OU và role selector |
| Status history | Promotion, transfer, rotation, secondment, acting và active và inactive và resigned và withdrawal theo master, periods không overlap vô lý |
| Transfer atomic | Transfer nhiều dimension trong một transaction phải atomic, cập nhật current assignment tại effective date |
| Termination giữ quan hệ | Termination và archive giữ quan hệ tới contract, request, timesheet, payroll, audit, thu hồi access theo effective date |
| Backdated và future | Backdated sau lock cần exception và delta và reversal, future được edit và cancel tới trước effective date |
| Duplicate | Detect theo national ID và passport và tax và insurance và email, merge giữ legacy IDs và audit, unmerge có kiểm soát |
| Completeness gate | Profile completeness score hoặc mandatory gate có thể chặn contract và timesheet và payroll và payslip, exception có phê duyệt và theo dõi |
| Temporary và acting | Temporary, acting, secondment, dual reporting lưu rõ master hay event, ảnh hưởng routing và calendar và cost và payroll phải định nghĩa |
| Cross-company | Chuyển company giữ person ID nhưng tạo employment mới, carry contract và leave và dependent và history và payroll YTD phải chốt |
| Đồng bộ | Identity và employee master đồng bộ với Auth, directory, timekeeping, payroll, external source qua API và event và file, có owner và retry và idempotency và reconciliation |
| Migration | Migration giữ person-employment-assignment mapping, effective history, attachments, legacy IDs, duplicate và invalid period có sign-off |
| Golden lifecycle | UAT phải cover new join, concurrent assignment, rehire, cross-company transfer, future change bị hủy, backdated correction, termination sau payroll cutoff |
| Quyền field | Personal và contact và bank và tax và insurance và emergency field nào employee tự sửa phải chốt, thay đổi nào cần four-eyes |
| Document catalog | Document catalog, mandatory theo type, expiry reminder, replacement và version, quét mã độc, retention, access phải chốt |
| Master owner | Grade, status, type, category, nature, contract type có owner và effective version, không hard-code |
<!-- DOCX_P0694 -->
Ghi chú — cần khách hàng xác nhận: một employee có thể có nhiều assignment và company và manager đồng thời không, primary assignment xác định thế nào, concurrent assignment thì quyền và self-service và payroll theo record nào.
<!-- DOCX_P0695 -->
Ghi chú — cần khách hàng xác nhận: backdated correction cho org và position và status sau khi timesheet và payroll đã lock được phép đến kỳ nào, ai approve và hệ thống tạo delta và reversal thay vì rewrite lịch sử thế nào.
<!-- DOCX_P0696 -->
Ghi chú — cần khách hàng xác nhận: profile completeness score hoặc mandatory-data gate nào chặn contract và timesheet và payroll hay payslip, exception được phê duyệt và theo dõi ra sao.
<!-- DOCX_P0697 -->
Ghi chú — cần khách hàng xác nhận: migration phải giữ person-employment-assignment mapping và effective history và attachments và legacy IDs nào, duplicate và invalid period được xử lý và sign-off bởi ai.
<!-- DOCX_P0698 -->
## Email Notifications
<!-- DOCX_TABLE_033 -->
| Sự kiện | To | CC |
| --- | --- | --- |
| Tạo employee mới | HR phụ trách và Line Manager | HR Manager |
| Cập nhật employment | Employee và manager mới | HR phụ trách |
| Thiếu mandatory gate | HR phụ trách | HR Manager |
| Giấy tờ sắp hết hạn | Employee | HR phụ trách |
| Transfer department | Employee, manager cũ và mới | HR Manager, Identity, payroll |
| Termination duyệt | Employee, manager, Identity | HR Manager, FIN, payroll |
| Archive hồ sơ | HR phụ trách | HR Manager |
| Phát hiện duplicate | HR data quality | HR Manager |
| Backdated correction | HR Manager và payroll | HR Administrator |
| Completeness exception duyệt | Người xin exception | HR Manager |
<!-- DOCX_P0699 -->
## Báo cáo
<!-- DOCX_TABLE_034 -->
| STT | Báo cáo | Người xem | Nội dung |
| --- | --- | --- | --- |
| 1 | Danh sách employee | HR, Line Manager | Mã, tên Anh và Việt, company, department, position, grade, status, type, joining, link chi tiết |
| 2 | Headcount theo OU | HR Manager, GM | Số lượng theo company và department và group, active và inactive |
| 3 | Sắp hết hạn giấy tờ | HR Staff, Employee | Citizen ID, passport, visa, work permit sắp hết hạn |
| 4 | Transfer và termination | HR Manager | From và to, effective date, reason, decision |
| 5 | Data quality hồ sơ | HR Manager | Thiếu mandatory, duplicate, invalid period, orphan attachment |
| 6 | Tái dựng as-of | HR Manager, kiểm toán | State tại ngày quá khứ kèm source event |
<!-- DOCX_P0700 -->
## Settings
<!-- DOCX_TABLE_035 -->
| STT | Chức năng | Người thao tác | Mô tả |
| --- | --- | --- | --- |
| 1 | Rule sinh mã | HR Administrator | Cấu hình Employee ID và Payroll ID theo company |
| 2 | Master employment | HR Administrator | Grade, status, type, category, nature, contract type, nationality |
| 3 | OU tree và cardinality | HR Administrator | Parent, discriminator, cardinality GM và DGM và LM và DLM và Group Leader và Secretary |
| 4 | Validation matrix | HR Manager | Mandatory theo nationality và employee type |
| 5 | Completeness gate | HR Manager | Score và gate chặn downstream và exception |
| 6 | Document catalog | HR Administrator | Loại giấy tờ, mandatory, expiry, retention |
| 7 | Duplicate rules | HR Manager | Key detect, score, SLA xử lý |
<!-- DOCX_P0701 -->
## Phụ thuộc
<!-- DOCX_P0702 -->
Phụ thuộc master data tổ chức và bảo mật và RBAC và audit.
<!-- DOCX_P0703 -->
Phụ thuộc attachment cho photo và ID và work permit và visa.
<!-- DOCX_P0704 -->
Cung cấp employee aggregate cho recruitment chuyển candidate, cho timesheet reporting line và calendar, cho payroll employment và contract và salary và bank và tax và insurance, cho migration schema đích.
<!-- DOCX_P0705 -->
Liên quan Identity cho temporal OU và role và Primary và org chart resolver và snapshot, liên quan workflow và notification và export dùng chung.
<!-- DOCX_P0706 -->
Migration cần giữ mapping và history và legacy ID và sign-off.
<!-- DOCX_P0707 -->
# M02.03 — Hợp đồng lao động
<!-- DOCX_P0708 -->
## Mục đích
<!-- DOCX_P0709 -->
Sub-module M02.03 quản lý toàn bộ vòng đời hợp đồng lao động từ draft, sửa, clone thành draft mới, upload bản ký và finalize và lock, correction và unlock có audit, reminder trước hạn 90 và 60 và 30 và 7 ngày, expiration, tra cứu current contract, báo cáo toàn bộ contract kèm filter, xem timeline contract. Mục tiêu là mỗi employee có thể có nhiều hợp đồng nhưng tại mỗi thời điểm chỉ một current rõ ràng nếu policy không cho overlap, bản ký là bất biến, mọi correction đều versioned, payroll và employment dùng đúng contract snapshot.
<!-- DOCX_P0710 -->
## Actors
<!-- DOCX_P0711 -->
Nhân viên, Line Manager, Người ký có thẩm quyền (GM, DGM, HR Manager), HR và Phân hệ Lương (Payroll) — xem Mục 2.1.
<!-- DOCX_P0712 -->
## Sơ đồ
<!-- DOCX_P0713 -->
![Embedded DOCX image image3.png](assets-v2/image3.png)
<!-- DOCX_P0714 -->
Hợp đồng lao động
<!-- DOCX_P0715 -->
## Use Cases
<!-- DOCX_P0716 -->
10 use case dưới đây quy về màn hình contract list và detail và timeline:
<!-- DOCX_TABLE_036 -->
| Use cases | Màn hình và UI |
| --- | --- |
| Tạo draft, Sửa draft, Clone thành draft | Form contract draft |
| Upload bản ký và finalize và lock, Correction và unlock | Panel signed document và lock trên detail |
| Reminder Expiration | Job và banner expiring, màn hình theo dõi |
| Tra cứu current contract, Báo cáo toàn bộ contract, Timeline contract | Màn hình tra cứu, báo cáo, timeline |
<!-- DOCX_P0717 -->
Trạng thái và phân quyền
<!-- DOCX_TABLE_037 -->
| Trạng thái | Ý nghĩa | Ai chuyển | Ghi chú |
| --- | --- | --- | --- |
| Draft | Đang soạn, chưa ký | HR Staff | Sửa tự do |
| Pending Sign | Chờ ký | HR Staff | Không sửa nội dung chính |
| Active | Đang hiệu lực | HR Manager sau finalize | Bản ký đã lock |
| Expiring | Sắp hết hạn trong cửa sổ reminder | Hệ thống | Vẫn active nhưng cảnh báo |
| Expired | Đã hết hạn | Hệ thống hoặc HR chốt | Chỉ đọc, chờ renewal hoặc close |
| Inactive | Ngưng hiệu lực không phải hết hạn | HR Manager | Chỉ đọc |
| Terminated | Chấm dứt trước hạn | HR Manager | Cần reason và evidence |
| Locked | Đã finalize bản ký | Hệ thống | Muốn sửa phải unlock và correction |
<!-- DOCX_P0718 -->
Phân quyền:
<!-- DOCX_P0719 -->
HR Staff được tạo và sửa draft trong company được giao, upload bản scan, không unlock bản đã lock.
<!-- DOCX_P0720 -->
HR Manager được finalize và lock, duyệt unlock và correction, duyệt renewal và early termination.
<!-- DOCX_P0721 -->
HR Administrator quản trị catalog và template và number, xem audit, export nhạy cảm cần approval.
<!-- DOCX_P0722 -->
Employee chỉ xem contract của mình, salary và clause mask nếu cấu hình.
<!-- DOCX_P0723 -->
Authorized Signatory ký theo signing order, không sửa nội dung sau khi ký.
<!-- DOCX_P0724 -->
Ghi chú — cần khách hàng xác nhận: status active và expired và inactive được tự động hay HR chuyển thủ công, có thêm draft và pending signed và terminated không và điều kiện chuyển mỗi trạng thái là gì.
<!-- DOCX_P0725 -->
### Tạo draft hợp đồng
<!-- DOCX_P0726 -->
Giải thích: HR Staff tạo draft hợp đồng mới cho employee từ trắng hoặc từ template theo company và language và type. Use case phục vụ onboarding, renewal, chuyển loại hợp đồng. Giá trị là draft có đủ field, number dự kiến, effective validation, sẵn sàng trình ký.
<!-- DOCX_P0727 -->
Mô tả
<!-- DOCX_P0728 -->
Actor: HR Staff
<!-- DOCX_P0729 -->
Trigger: Cần ký mới, gia hạn, chuyển từ probation sang chính thức.
<!-- DOCX_P0730 -->
Điều kiện trước: Employee tồn tại và active, contract type catalog đã có, template theo company và language và type đã có, người dùng có quyền create.
<!-- DOCX_P0731 -->
Luồng chính:
<!-- DOCX_P0732 -->
HR Staff mở contract list của employee và chọn tạo mới.
<!-- DOCX_P0733 -->
Hệ thống gợi ý contract type phù hợp theo legal entity và employee type.
<!-- DOCX_P0734 -->
HR Staff chọn template, hệ thống điền clause và placeholder.
<!-- DOCX_P0735 -->
HR Staff nhập contract number dự kiến hoặc để hệ thống sinh, nhập type, start và end và effective và signing dates, probation và renewal metadata nếu thuộc contract.
<!-- DOCX_P0736 -->
Hệ thống điền employee và company và position và nature tại thời điểm ký từ snapshot.
<!-- DOCX_P0737 -->
Hệ thống validate quan hệ start và end và signing và probation và effective.
<!-- DOCX_P0738 -->
HR Staff lưu draft.
<!-- DOCX_P0739 -->
Hệ thống ghi audit và hiển thị draft để sửa tiếp.
<!-- DOCX_P0740 -->
Điều kiện sau: Draft đã lưu với number dự kiến, chưa hiệu lực, sẵn sàng sửa và trình ký.
<!-- DOCX_P0741 -->
Ngoại lệ: Thiếu template thì báo và cho tạo thủ công có duyệt. Number trùng thì gợi ý số mới. Ngày vô lý thì chặn.
<!-- DOCX_P0742 -->
Ghi chú — cần khách hàng xác nhận: danh sách đầy đủ contract fields tham chiếu hệ thống cũ, contract types và mẫu hợp đồng là gì, mỗi loại probation và definite và indefinite và service và consultant có mandatory field và rule nào.
<!-- DOCX_P0743 -->
Ghi chú — cần khách hàng xác nhận: contract number được sinh theo company và type và year nào, draft và void và cancel có giữ number không, có cho nhập legacy number và uniqueness toàn group hay từng company.
<!-- DOCX_P0744 -->
Fields — Form draft contract:
<!-- DOCX_TABLE_038 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Employee | Reference | Có | Người được ký |
| 2 | Contract Number | Chuỗi | Có | Sinh theo rule hoặc nhập legacy, duy nhất |
| 3 | Contract Type | Dropdown | Có | Theo catalog legal entity và employee type |
| 4 | Template | Dropdown | Có | Theo company và language và type |
| 5 | Start Date | Ngày | Có | Ngày bắt đầu hiệu lực |
| 6 | End Date | Ngày | Theo loại | Indefinite thì trống |
| 7 | Effective Date | Ngày | Có | Ngày hiệu lực pháp lý |
| 8 | Signing Date | Ngày | Có | Ngày ký dự kiến |
| 9 | Probation dates | Ngày | Theo loại | Thử việc nếu có trong contract |
| 10 | Employee snapshot | Hiển thị | Tự động | Company, position, nature tại thời điểm ký |
| 11 | Salary basis | Tiền tệ | Theo loại | Lương ghi trên contract nếu có |
| 12 | Clause editable | Text | Theo template | Điều khoản được sửa |
| 13 | Trạng thái | Enum | Tự động | Draft |
| 14 | Người tạo | Reference | Tự động | HR Staff |
| 15 | Version | Số | Tự động | Version draft |
| 16 | Ghi chú | Text | Không | Ghi chú nội bộ |
<!-- DOCX_P0745 -->
Workflow: Không cần duyệt khi tạo draft, trình ký đi qua approval và signature chain riêng.
<!-- DOCX_P0746 -->
Ràng buộc chính: Template theo company và language và type, number duy nhất, ngày start và end và signing và effective và probation hợp lệ, snapshot employee tại ký là bất biến sau finalize.
<!-- DOCX_P0747 -->
### Sửa draft hợp đồng
<!-- DOCX_P0748 -->
Giải thích: HR Staff chỉnh draft trước khi trình ký khi có thay đổi lương, position, location, schedule, clause. Use case giúp draft đúng trước khi ký, tránh phải correction sau lock. Giá trị là sửa draft tự do nhưng vẫn versioned và audit.
<!-- DOCX_P0749 -->
Mô tả
<!-- DOCX_P0750 -->
Actor: HR Staff
<!-- DOCX_P0751 -->
Trigger: Draft cần bổ sung hoặc đính chính trước ký.
<!-- DOCX_P0752 -->
Điều kiện trước: Contract ở draft hoặc pending sign chưa ký, người dùng có quyền edit, template version còn hiệu lực.
<!-- DOCX_P0753 -->
Luồng chính:
<!-- DOCX_P0754 -->
Người dùng mở draft và chọn sửa.
<!-- DOCX_P0755 -->
Hệ thống hiển thị form với dữ liệu hiện tại và template version.
<!-- DOCX_P0756 -->
Người dùng sửa field, đổi template nếu cần, cập nhật clause editable.
<!-- DOCX_P0757 -->
Hệ thống validate lại ngày và number và mandatory theo type.
<!-- DOCX_P0758 -->
Người dùng lưu, hệ thống tăng version draft.
<!-- DOCX_P0759 -->
Hệ thống ghi audit before và after.
<!-- DOCX_P0760 -->
Nếu draft đã trình ký thì thông báo cho approver ký lại từ đầu.
<!-- DOCX_P0761 -->
Hệ thống hiển thị draft mới nhất.
<!-- DOCX_P0762 -->
Điều kiện sau: Draft đúng và mới nhất, version tăng, audit đầy đủ, sẵn sàng trình ký lại nếu đã trình.
<!-- DOCX_P0763 -->
Ngoại lệ: Draft đã ký thì chặn sửa và hướng sang correction. Đổi type làm đổi mandatory thì yêu cầu bổ sung. Concurrent edit thì version warning.
<!-- DOCX_P0764 -->
Fields — Form sửa draft:
<!-- DOCX_TABLE_039 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Contract Number | Chuỗi | Hiển thị | Giữ number dự kiến, không đổi bừa |
| 2 | Các field contract | Đa kiểu | Theo loại | Sửa trong phạm vi draft |
| 3 | Template version | Hiển thị | Tự động | Version template đang dùng |
| 4 | Clause editable | Text | Theo template | Chỉ clause cho phép mới sửa |
| 5 | Lý do sửa | Text | Theo cấu hình | Bắt buộc nếu đã trình ký |
| 6 | Version draft | Số | Tự động | Tăng mỗi lần lưu |
| 7 | Người sửa | Reference | Tự động | Lưu audit |
| 8 | Ngày sửa | Ngày giờ | Tự động | Thời điểm sửa |
| 9 | Trạng thái trình ký | Hiển thị | Tự động | Cần trình lại hay chưa |
| 10 | Audit | Tự động | Tự động | Before và after |
<!-- DOCX_P0765 -->
Workflow: Sửa draft không duyệt, nếu đã trình ký thì trình lại từ đầu.
<!-- DOCX_P0766 -->
Ràng buộc chính: Chỉ sửa khi chưa ký, giữ number, version draft tăng, đổi type phải bổ sung mandatory, audit đầy đủ.
<!-- DOCX_P0767 -->
### Clone contract thành draft mới
<!-- DOCX_P0768 -->
Giải thích: HR Staff clone một contract có sẵn thành draft mới cho renewal hoặc ký tiếp. Use case giúp renewal nhanh, giữ liên kết renewal và version. Giá trị là không nhập lại từ đầu, không sao chép chữ ký cũ, rõ đâu là bản gốc và bản renewal.
<!-- DOCX_P0769 -->
Mô tả
<!-- DOCX_P0770 -->
Actor: HR Staff
<!-- DOCX_P0771 -->
Trigger: Contract sắp hết hạn cần renewal hoặc cần ký tiếp với điều chỉnh nhẹ.
<!-- DOCX_P0772 -->
Điều kiện trước: Contract nguồn tồn tại, người dùng có quyền create, rule clone đã cấu hình.
<!-- DOCX_P0773 -->
Luồng chính:
<!-- DOCX_P0774 -->
Người dùng mở contract nguồn và chọn clone thành draft.
<!-- DOCX_P0775 -->
Hệ thống tạo draft mới điền sẵn type, position, salary basis, clause từ nguồn.
<!-- DOCX_P0776 -->
Hệ thống bỏ trống number mới, signer, sign date, signed document, lock metadata.
<!-- DOCX_P0777 -->
Người dùng nhập start và end mới, điều chỉnh salary và clause nếu cần.
<!-- DOCX_P0778 -->
Hệ thống validate không overlap nếu policy cấm và gợi ý renewal chain.
<!-- DOCX_P0779 -->
Người dùng lưu draft mới.
<!-- DOCX_P0780 -->
Hệ thống liên kết renewal giữa nguồn và đích, ghi audit.
<!-- DOCX_P0781 -->
Hệ thống hiển thị draft mới để trình ký.
<!-- DOCX_P0782 -->
Điều kiện sau: Draft renewal độc lập, có link nguồn, chưa ký, sẵn sàng trình ký.
<!-- DOCX_P0783 -->
Ngoại lệ: Nguồn chưa finalize mà clone thì cảnh báo. Overlap bị cấm thì chặn. Template nguồn đã cũ thì gợi ý template mới.
<!-- DOCX_P0784 -->
Ghi chú — cần khách hàng xác nhận: clone contract sao chép field và attachment nào và liên kết renewal và version ra sao, signed document và signature có được sao chép không.
<!-- DOCX_P0785 -->
Fields — Form clone contract:
<!-- DOCX_TABLE_040 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Contract nguồn | Reference | Hiển thị | Link nguồn |
| 2 | Field kế thừa | Đa kiểu | Hiển thị | Type, position, salary, clause điền sẵn |
| 3 | Contract Number mới | Chuỗi | Có | Sinh mới, không dùng lại số cũ |
| 4 | Start và End mới | Ngày | Có | Thời hạn renewal |
| 5 | Salary basis mới | Tiền tệ | Theo loại | Điều chỉnh nếu cần |
| 6 | Template mới | Dropdown | Có | Template hiện hành |
| 7 | Renewal link | Reference | Tự động | Liên kết nguồn và đích |
| 8 | Lý do renewal | Text | Có | Bắt buộc |
| 9 | Người clone | Reference | Tự động | Lưu audit |
| 10 | Ngày clone | Ngày giờ | Tự động | Thời điểm clone |
<!-- DOCX_P0786 -->
Workflow: Không duyệt khi clone, draft mới đi trình ký riêng.
<!-- DOCX_P0787 -->
Ràng buộc chính: Không sao chép signature và signed document và lock, number mới duy nhất, giữ renewal link, validate overlap.
<!-- DOCX_P0788 -->
### Upload bản ký và finalize và lock
<!-- DOCX_P0789 -->
Giải thích: Sau khi ký tay hoặc ký số, HR Staff upload bản final signed, trình finalize, hệ thống lock contract để thành source of truth pháp lý. Use case bảo đảm bản ký bất biến, có signer và sign date và version. Giá trị là chống sửa lén sau ký, payroll và audit dùng đúng bản.
<!-- DOCX_P0790 -->
Mô tả
<!-- DOCX_P0791 -->
Actor: HR Staff, HR Manager, Authorized Signatory
<!-- DOCX_P0792 -->
Trigger: Contract đã ký xong cần lưu bản chính thức.
<!-- DOCX_P0793 -->
Điều kiện trước: Draft đã đủ approver và chữ ký theo signing order, file scan rõ ràng, người dùng có quyền finalize.
<!-- DOCX_P0794 -->
Luồng chính:
<!-- DOCX_P0795 -->
HR Staff mở draft đã ký và chọn upload bản ký.
<!-- DOCX_P0796 -->
Hệ thống kiểm tra định dạng file, dung lượng, quét mã độc.
<!-- DOCX_P0797 -->
HR Staff nhập signer, sign date, signed document version.
<!-- DOCX_P0798 -->
HR Manager kiểm tra đối chiếu draft và bản ký.
<!-- DOCX_P0799 -->
HR Manager duyệt finalize.
<!-- DOCX_P0800 -->
Hệ thống chuyển sang active hoặc hiệu lực theo effective date, khóa toàn bộ field chính.
<!-- DOCX_P0801 -->
Hệ thống lưu lock metadata gồm ai lock và khi nào và version.
<!-- DOCX_P0802 -->
Hệ thống thông báo cho employee và payroll và lưu audit.
<!-- DOCX_P0803 -->
Điều kiện sau: Contract locked bất biến, bản ký là chính thức, downstream dùng snapshot này.
<!-- DOCX_P0804 -->
Ngoại lệ: File mờ hoặc thiếu chữ ký thì từ chối finalize. Sai signer order thì yêu cầu ký lại. Ký số lỗi thì retry và ghi evidence.
<!-- DOCX_P0805 -->
Ghi chú — cần khách hàng xác nhận: upload final signed contract sẽ khóa field nào, ai được unlock và correct và có cần approval và digital signature không, approval và signature chain gồm employee và manager và HR và legal và authorized signatory nào và signing order và e-sign level và refusal và expiry và re-sign ra sao.
<!-- DOCX_P0806 -->
Fields — Panel finalize và lock:
<!-- DOCX_TABLE_041 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Signed document | File | Có | Bản ký chính thức, quét sạch |
| 2 | Signed version | Số | Tự động | Version bản ký |
| 3 | Signer | Reference | Có | Người ký có thẩm quyền |
| 4 | Sign date | Ngày | Có | Ngày ký thực tế |
| 5 | Post title of signee | Chuỗi | Có | Chức danh người ký |
| 6 | Signing order evidence | List | Tự động | Thứ tự ký và timestamp |
| 7 | Finalize approval | Reference | Có | HR Manager duyệt |
| 8 | Lock metadata | Tự động | Tự động | Ai lock, khi nào, version |
| 9 | Effective state | Enum | Tự động | Active hoặc future active |
| 10 | Audit | Tự động | Tự động | Toàn bộ finalize |
| 11 | Template version giữ | Hiển thị | Tự động | Version template của bản ký |
| 12 | Watermark | Tự động | Theo cấu hình | Khi download bản ký |
<!-- DOCX_P0807 -->
Workflow: HR Manager duyệt finalize, hiệu lực ngay và lock.
<!-- DOCX_P0808 -->
Ràng buộc chính: Bản ký lock toàn bộ field chính, ký phải đủ order, ký số có timestamp evidence, template version của bản ký được giữ, download có watermark và audit.
<!-- DOCX_P0809 -->
### Correction và unlock có audit
<!-- DOCX_P0810 -->
Giải thích: Sửa lỗi của contract đã lock bằng correction version thay vì ghi đè, có unlock có kiểm soát. Use case xử lý sai sót sau ký như sai ngày, sai salary, sai position. Giá trị là bản cũ bất biến, bản correction rõ ràng, payroll sealed không bị rewrite lén.
<!-- DOCX_P0811 -->
Mô tả
<!-- DOCX_P0812 -->
Actor: HR Staff, HR Manager
<!-- DOCX_P0813 -->
Trigger: Phát hiện sai sót trên bản đã lock cần đính chính.
<!-- DOCX_P0814 -->
Điều kiện trước: Contract đã locked, lỗi đã xác minh, người dùng có quyền xin unlock, payroll liên quan đã rõ sealed hay mở.
<!-- DOCX_P0815 -->
Luồng chính:
<!-- DOCX_P0816 -->
HR Staff mở contract locked và chọn xin correction.
<!-- DOCX_P0817 -->
HR Staff nhập field cần sửa, giá trị đúng, lý do, evidence.
<!-- DOCX_P0818 -->
HR Manager duyệt unlock có thời hạn.
<!-- DOCX_P0819 -->
Hệ thống mở lock tạm thời cho field được duyệt.
<!-- DOCX_P0820 -->
HR Staff sửa và upload document mới mang revision và number mới nếu là amendment.
<!-- DOCX_P0821 -->
HR Manager duyệt correction.
<!-- DOCX_P0822 -->
Hệ thống tạo version mới bất biến, giữ bản cũ, lock lại.
<!-- DOCX_P0823 -->
Hệ thống ghi audit unlock và correction và thông báo payroll nếu ảnh hưởng lương.
<!-- DOCX_P0824 -->
Điều kiện sau: Version mới là chính thức, bản cũ còn truy vết, audit unlock đầy đủ, payroll xử lý delta nếu cần.
<!-- DOCX_P0825 -->
Ngoại lệ: Backdated sau payroll lock cần exception và payback. Unlock hết hạn mà chưa sửa xong thì lock lại. Từ chối thì giữ bản cũ.
<!-- DOCX_P0826 -->
Ghi chú — cần khách hàng xác nhận: amendment và versioning cho salary và position và location và schedule hoặc clause hoạt động thế nào, bản cũ có immutable không và document mới mang revision và number nào, backdated contract và amendment sau payroll lock được phép không và ai approve exception và effective delta trả và thu ở kỳ nào.
<!-- DOCX_P0827 -->
Fields — Form correction:
<!-- DOCX_TABLE_042 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Contract locked | Reference | Hiển thị | Bản cần correction |
| 2 | Field cần sửa | List | Có | Chỉ field được duyệt mới mở |
| 3 | Giá trị cũ | Hiển thị | Tự động | Từ bản lock |
| 4 | Giá trị mới | Đa kiểu | Có | Giá trị đính chính |
| 5 | Lý do correction | Text | Có | Bắt buộc chi tiết |
| 6 | Evidence | File | Có | Bằng chứng đính chính |
| 7 | Unlock approval | Reference | Có | HR Manager duyệt unlock |
| 8 | Unlock expiry | Ngày giờ | Tự động | Hạn mở lock |
| 9 | Revision và number mới | Chuỗi | Theo loại | Với amendment |
| 10 | Correction approval | Reference | Có | Duyệt bản mới |
| 11 | Version mới | Số | Tự động | Version sau correction |
| 12 | Audit | Tự động | Tự động | Unlock và correction |
<!-- DOCX_P0828 -->
Workflow: HR Manager duyệt unlock rồi duyệt correction, hai bước tách biệt.
<!-- DOCX_P0829 -->
Ràng buộc chính: Không ghi đè bản lock, unlock có thời hạn và phạm vi field, amendment có revision mới, backdated sau lock cần exception và payback, audit đầy đủ.
<!-- DOCX_P0830 -->
### Reminder 90 và 60 và 30 và 7 ngày
<!-- DOCX_P0831 -->
Giải thích: Hệ thống tự động nhắc trước khi contract hết hạn ở các mốc 90, 60, 30, 7 ngày để HR kịp renewal. Use case phục vụ HR không sót hợp đồng. Giá trị là reminder có retry và escalation và recipient matrix rõ ràng.
<!-- DOCX_P0832 -->
Mô tả
<!-- DOCX_P0833 -->
Actor: Hệ thống, HR Staff, HR Manager, Line Manager
<!-- DOCX_P0834 -->
Trigger: Job hàng ngày quét contract active sắp hết hạn.
<!-- DOCX_P0835 -->
Điều kiện trước: Contract active có end date, recipient matrix đã cấu hình, template reminder đã có.
<!-- DOCX_P0836 -->
Luồng chính:
<!-- DOCX_P0837 -->
Job chạy hàng ngày quét end date trừ 90 và 60 và 30 và 7.
<!-- DOCX_P0838 -->
Hệ thống lập danh sách contract chạm mốc và chưa renewal.
<!-- DOCX_P0839 -->
Hệ thống gửi reminder cho HR phụ trách và Line Manager và employee theo matrix.
<!-- DOCX_P0840 -->
Hệ thống tạo task theo dõi renewal cho HR.
<!-- DOCX_P0841 -->
Nếu gửi lỗi thì retry theo cấu hình.
<!-- DOCX_P0842 -->
Nếu quá hạn không xử lý thì escalate lên HR Manager.
<!-- DOCX_P0843 -->
Hệ thống ghi log reminder.
<!-- DOCX_P0844 -->
Dashboard expiring cập nhật số lượng.
<!-- DOCX_P0845 -->
Điều kiện sau: Mọi contract sắp hết hạn đều được nhắc đúng mốc, có task theo dõi, log đầy đủ.
<!-- DOCX_P0846 -->
Ngoại lệ: Contract không có end date thì bỏ qua. Gửi lỗi nhiều lần thì báo HR Administrator. Đã renewal thì dừng nhắc.
<!-- DOCX_P0847 -->
Ghi chú — cần khách hàng xác nhận: reminder 90 và 60 và 30 và 7 ngày gửi cho ai, theo calendar day hay working day, retry và escalation thế nào, ai chịu trách nhiệm khi contract hết hạn chưa xử lý.
<!-- DOCX_P0848 -->
Fields — Cấu hình reminder:
<!-- DOCX_TABLE_043 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Các mốc | Số | Có | 90, 60, 30, 7 ngày |
| 2 | Recipient matrix | List | Có | HR, manager, employee theo mốc |
| 3 | Template | Dropdown | Có | Theo language |
| 4 | Calendar basis | Option | Có | Calendar day hay working day |
| 5 | Retry | Số | Có | Số lần retry và khoảng cách |
| 6 | Escalation | List | Có | Lên HR Manager khi quá hạn |
| 7 | Task renewal | Tự động | Tự động | Task gán HR phụ trách |
| 8 | Log | Tự động | Tự động | Lịch sử gửi và retry |
| 9 | Dashboard | Hiển thị | Tự động | Số expiring theo mốc |
| 10 | Dừng nhắc | Tự động | Tự động | Khi đã renewal hoặc terminated |
<!-- DOCX_P0849 -->
Workflow: Job tự động, escalation lên HR Manager khi quá hạn.
<!-- DOCX_P0850 -->
Ràng buộc chính: Đủ 4 mốc, calendar basis phải chốt, retry và escalation rõ, log đầy đủ, không nhắc contract không end date.
<!-- DOCX_P0851 -->
### Expiration tự động và thủ công
<!-- DOCX_P0852 -->
Giải thích: Chuyển contract hết hạn sang expired đúng ngày, phân biệt job tự động và HR chốt thủ công. Use case bảo đảm current contract luôn đúng. Giá trị là không còn active quá hạn, renewal chain rõ ràng.
<!-- DOCX_P0853 -->
Mô tả
<!-- DOCX_P0854 -->
Actor: Hệ thống, HR Manager
<!-- DOCX_P0855 -->
Trigger: End date đã qua hoặc HR chốt expired thủ công.
<!-- DOCX_P0856 -->
Điều kiện trước: Rule expiration đã chốt, contract active đã qua end date hoặc có quyết định close.
<!-- DOCX_P0857 -->
Luồng chính:
<!-- DOCX_P0858 -->
Job hàng ngày phát hiện contract qua end date.
<!-- DOCX_P0859 -->
Hệ thống kiểm tra đã có renewal active chưa.
<!-- DOCX_P0860 -->
Nếu rule là tự động thì chuyển sang expired và cập nhật current.
<!-- DOCX_P0861 -->
Nếu rule là thủ công thì tạo task cho HR chốt.
<!-- DOCX_P0862 -->
HR Manager xem xét và chốt expired hoặc gia hạn khẩn.
<!-- DOCX_P0863 -->
Hệ thống cập nhật current contract của employee.
<!-- DOCX_P0864 -->
Hệ thống thông báo cho employee và payroll.
<!-- DOCX_P0865 -->
Hệ thống ghi audit expiration.
<!-- DOCX_P0866 -->
Điều kiện sau: Không còn active quá hạn, current đúng, audit đầy đủ.
<!-- DOCX_P0867 -->
Ngoại lệ: Có renewal future thì current chuyển mượt. Không có renewal thì cảnh báo tuyển và payroll. Expired nhầm thì correction có duyệt.
<!-- DOCX_P0868 -->
Fields — Màn hình expiration:
<!-- DOCX_TABLE_044 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Contract sắp hết | Reference | Hiển thị | Mã và end date |
| 2 | Renewal liên quan | Reference | Hiển thị | Draft hoặc active kế tiếp |
| 3 | Mode | Option | Có | Tự động hay thủ công |
| 4 | Ngày expiration | Ngày | Tự động | Bằng end date |
| 5 | Người chốt | Reference | Khi thủ công | HR Manager |
| 6 | Lý do | Text | Khi thủ công | Lý do chốt |
| 7 | Current sau expiration | Reference | Tự động | Contract current mới |
| 8 | Thông báo | List | Tự động | Employee và payroll |
| 9 | Audit | Tự động | Tự động | Job hay thủ công |
| 10 | Task follow-up | Tự động | Tự động | Task renewal nếu chưa có |
<!-- DOCX_P0869 -->
Workflow: Job tự động hoặc HR Manager chốt thủ công theo rule.
<!-- DOCX_P0870 -->
Ràng buộc chính: Mode phải chốt, không active quá hạn, current luôn xác định, audit rõ job hay thủ công.
<!-- DOCX_P0871 -->
### Tra cứu current contract
<!-- DOCX_P0872 -->
Giải thích: Tra cứu hợp đồng hiện hành của từng employee đang làm việc, lọc theo employee type. Use case phục vụ HR và Line Manager và payroll kiểm tra nhanh ai đang dùng loại hợp đồng nào. Giá trị là current được chọn theo rule duy nhất, không mơ hồ khi overlap.
<!-- DOCX_P0873 -->
Mô tả
<!-- DOCX_P0874 -->
Actor: HR Staff, HR Manager, Line Manager, FIN
<!-- DOCX_P0875 -->
Trigger: Người dùng mở tra cứu current contract và lọc.
<!-- DOCX_P0876 -->
Điều kiện trước: Rule chọn current đã chốt, contract data đầy đủ, người dùng có quyền view.
<!-- DOCX_P0877 -->
Luồng chính:
<!-- DOCX_P0878 -->
Người dùng mở màn hình current contract.
<!-- DOCX_P0879 -->
Người dùng lọc theo employee type và company và department.
<!-- DOCX_P0880 -->
Hệ thống áp rule chọn một current cho mỗi employee.
<!-- DOCX_P0881 -->
Hệ thống hiển thị mã, type, thời hạn, trạng thái, end date.
<!-- DOCX_P0882 -->
Người dùng mở chi tiết để xem bản ký.
<!-- DOCX_P0883 -->
Người dùng export nếu có quyền.
<!-- DOCX_P0884 -->
Hệ thống mask salary và clause theo quyền.
<!-- DOCX_P0885 -->
Hệ thống ghi audit tra cứu nhạy cảm.
<!-- DOCX_P0886 -->
Điều kiện sau: Mỗi employee một current rõ ràng, tra cứu nhanh, audit đầy đủ.
<!-- DOCX_P0887 -->
Ngoại lệ: Overlap mà policy cấm thì cảnh báo và yêu cầu xử lý. Không có current thì liệt kê riêng. Không quyền salary thì mask.
<!-- DOCX_P0888 -->
Ghi chú — cần khách hàng xác nhận: có cho phép contract overlap không, cách chọn current contract và xử lý amendment và annex ra sao, renewal là extend cùng contract hay amendment hay contract mới.
<!-- DOCX_P0889 -->
Fields — Màn hình current contract:
<!-- DOCX_TABLE_045 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Employee | Reference | Hiển thị | Mã và tên |
| 2 | Current contract | Reference | Hiển thị | Mã current |
| 3 | Contract Type | Hiển thị | Hiển thị | Loại hiện hành |
| 4 | Employee Type filter | Dropdown | Tùy chọn | Lọc theo type |
| 5 | Start và End | Ngày | Hiển thị | Thời hạn current |
| 6 | Trạng thái | Enum | Hiển thị | Active hoặc expiring |
| 7 | Days to expiry | Số | Tự động | Số ngày còn lại |
| 8 | Salary basis | Tiền tệ | Theo quyền | Mask nếu cần |
| 9 | Link detail | Link | Hiển thị | Mở bản ký |
| 10 | Audit tra cứu | Tự động | Tự động | Với dữ liệu nhạy cảm |
<!-- DOCX_P0890 -->
Workflow: Không duyệt, chỉ tra cứu.
<!-- DOCX_P0891 -->
Ràng buộc chính: Rule current duy nhất, overlap bị chặn nếu policy cấm, amendment và annex liên kết rõ, mask theo quyền.
<!-- DOCX_P0892 -->
### Báo cáo toàn bộ contract kèm filter
<!-- DOCX_P0893 -->
Giải thích: Báo cáo danh sách mọi contract của từng staff và danh sách toàn bộ contract lọc theo employee type, time period, contract type và các contract form fields. Use case phục vụ HR quản trị và kiểm toán. Giá trị là một báo cáo duy nhất mà lọc được mọi chiều, export có mask và phân quyền company và department.
<!-- DOCX_P0894 -->
Mô tả
<!-- DOCX_P0895 -->
Actor: HR Staff, HR Manager, kiểm toán
<!-- DOCX_P0896 -->
Trigger: Người dùng mở báo cáo contract và chọn filter.
<!-- DOCX_P0897 -->
Điều kiện trước: Dữ liệu contract đầy đủ, column catalog báo cáo đã có, người dùng có quyền report phạm vi.
<!-- DOCX_P0898 -->
Luồng chính:
<!-- DOCX_P0899 -->
Người dùng chọn báo cáo theo staff hoặc toàn bộ.
<!-- DOCX_P0900 -->
Người dùng lọc employee type, time period, contract type, form fields.
<!-- DOCX_P0901 -->
Hệ thống áp quyền company và department.
<!-- DOCX_P0902 -->
Hệ thống trả list có sort và page.
<!-- DOCX_P0903 -->
Người dùng xem tổng hợp expiring, unsigned, overlap và gap.
<!-- DOCX_P0904 -->
Người dùng export Excel và PDF nếu có quyền.
<!-- DOCX_P0905 -->
Hệ thống mask và watermark file nhạy cảm.
<!-- DOCX_P0906 -->
Hệ thống ghi audit report và export.
<!-- DOCX_P0907 -->
Điều kiện sau: Báo cáo đúng filter và quyền, export sẵn sàng, audit đầy đủ.
<!-- DOCX_P0908 -->
Ngoại lệ: Filter rộng quá thì yêu cầu chia nhỏ. Không quyền company thì ẩn. Dữ liệu thiếu thì cảnh báo.
<!-- DOCX_P0909 -->
Ghi chú — cần khách hàng xác nhận: report và export contract cần cột và data masking và access theo company và department thế nào, dashboard cần expiring và unsigned và probation due và overlap và gap và amendment pending nào.
<!-- DOCX_P0910 -->
Fields — Bộ lọc báo cáo contract:
<!-- DOCX_TABLE_046 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Phạm vi | Option | Có | Theo staff hay toàn bộ |
| 2 | Employee Type | Dropdown | Tùy chọn | Lọc type |
| 3 | Time Period | Từ ngày đến ngày | Tùy chọn | Lọc theo start và end và signing |
| 4 | Contract Type | Dropdown | Tùy chọn | Lọc loại |
| 5 | Form fields | Đa field | Tùy chọn | Các field form làm filter |
| 6 | Company và Department | Dropdown | Theo quyền | Phạm vi xem |
| 7 | Trạng thái | Dropdown | Tùy chọn | Active, expired, terminated |
| 8 | Cột báo cáo | List | Hiển thị | Theo catalog |
| 9 | Tổng hợp | Số | Hiển thị | Expiring, unsigned, overlap |
| 10 | Export | Nút | Tùy chọn | Excel và PDF có mask |
<!-- DOCX_P0911 -->
Workflow: Không duyệt, chỉ báo cáo.
<!-- DOCX_P0912 -->
Ràng buộc chính: Filter đầy đủ type và period và contract type và form fields, phân quyền company và department, mask nhạy cảm, audit export.
<!-- DOCX_P0913 -->
### Xem timeline contract
<!-- DOCX_P0914 -->
Giải thích: Xem timeline toàn bộ hợp đồng của một employee từ đầu tới hiện tại gồm draft, active, renewal, amendment, expired, terminated. Use case giúp HR kể câu chuyện hợp đồng liền mạch. Giá trị là phát hiện gap và overlap, đối chiếu với employment và salary.
<!-- DOCX_P0915 -->
Mô tả
<!-- DOCX_P0916 -->
Actor: HR Staff, HR Manager, Employee
<!-- DOCX_P0917 -->
Trigger: Người dùng mở timeline trên contract detail của employee.
<!-- DOCX_P0918 -->
Điều kiện trước: Employee có ít nhất một contract, người dùng có quyền view.
<!-- DOCX_P0919 -->
• Luồng chính:
<!-- DOCX_P0920 -->
Người dùng mở employee và chọn timeline contract.
<!-- DOCX_P0921 -->
Hệ thống tải mọi contract sắp xếp theo start date.
<!-- DOCX_P0922 -->
Hệ thống vẽ timeline gồm draft, active, expired, terminated, renewal link.
<!-- DOCX_P0923 -->
Hệ thống đánh dấu gap không contract và overlap cấm.
<!-- DOCX_P0924 -->
Người dùng chọn một đoạn để xem chi tiết bản ký.
<!-- DOCX_P0925 -->
Người dùng so với employment và salary cùng period.
<!-- DOCX_P0926 -->
Hệ thống mask salary theo quyền.
<!-- DOCX_P0927 -->
Người dùng in timeline nếu cần.
<!-- DOCX_P0928 -->
Điều kiện sau: Timeline liền mạch, gap và overlap lộ rõ, sẵn sàng xử lý.
<!-- DOCX_P0929 -->
Ngoại lệ: Legacy contract thiếu ngày thì hiển thị riêng và yêu cầu bổ sung. Không quyền salary thì ẩn số.
<!-- DOCX_P0930 -->
Fields — Màn hình timeline:
<!-- DOCX_TABLE_047 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Employee | Reference | Hiển thị | Người được xem |
| 2 | Timeline | Timeline | Hiển thị | Các đoạn contract theo thời gian |
| 3 | Renewal link | Line | Hiển thị | Nối nguồn và renewal |
| 4 | Gap marker | Hiển thị | Tự động | Khoảng không contract |
| 5 | Overlap marker | Hiển thị | Tự động | Chồng lấn bị cấm |
| 6 | Detail on click | Popup | Hiển thị | Chi tiết đoạn được chọn |
| 7 | So sánh employment | Hiển thị | Tùy chọn | Đối chiếu cùng period |
| 8 | Salary overlay | Hiển thị | Theo quyền | Mask nếu cần |
| 9 | In timeline | Nút | Tùy chọn | In bản timeline |
| 10 | Audit xem | Tự động | Tự động | Với nhạy cảm |
<!-- DOCX_P0931 -->
Workflow: Không duyệt, chỉ xem.
<!-- DOCX_P0932 -->
Ràng buộc chính: Timeline từ dữ liệu bất biến, gap và overlap hiển thị rõ, legacy thiếu ngày xử lý riêng, mask theo quyền.
<!-- DOCX_P0933 -->
## Business Rules
<!-- DOCX_TABLE_048 -->
| Rule | Chi tiết |
| --- | --- |
| Nhiều contract | Một employee có thể có nhiều hợp đồng nhưng current duy nhất theo rule nếu policy cấm overlap |
| Overlap | Không cho active contract overlap nếu policy không cho phép, amendment và annex liên kết rõ |
| Number duy nhất | Contract number duy nhất theo rule company và type và year, legacy number giữ khi migration |
| Ngày hợp lệ | Start và end và effective và signing và probation validation chặt, indefinite không end date, future contract chưa ký quản lý riêng |
| Template | Template theo company và language và type, clause nào editable phải chốt, ai approve template version phải chốt, bản ký giữ template version |
| Probation | Probation pass và fail và extend cần form và approver và effective date, fail thì termination hay workflow riêng phải chốt |
| Suspension và termination | Suspension, early termination, mutual termination, rescind before start có state và reason và evidence, ảnh hưởng status và access và leave và final payroll phải chốt |
| Salary source | Salary và allowance trong contract là source of truth cho payroll hay chỉ snapshot phải chốt, khác nhau thì source ưu tiên và reconcile phải chốt |
| Lock | Sau upload final signed thì lock toàn bộ field chính, unlock cần approval và audit và thời hạn |
| Correction version | Mọi correction tạo version mới, giữ bản cũ immutable, document mới mang revision và number mới |
| Backdated | Backdated sau payroll lock cần exception approval, delta trả và thu ở kỳ chốt, document disclosure phải chốt |
| Quyền xem | Ai được xem salary và clause và attachment phải chốt, masking và watermark và retention và legal hold và audit cho hết hạn và terminated phải chốt |
| Reminder | Đủ mốc 90 và 60 và 30 và 7, calendar hay working day phải chốt, retry và escalation và owner phải chốt |
| Expiration mode | Expired do job tự động hay HR chốt thủ công phải chốt, không active quá hạn |
| Golden cases | Sign-off gồm probation-to-official, renewal, amendment salary hồi tố, overlapping bị chặn, e-sign failure, early termination, migrated legacy |
<!-- DOCX_P0934 -->
Ghi chú — cần khách hàng xác nhận: salary và allowance trong contract là source of truth cho payroll hay chỉ document snapshot, khi hai nguồn khác nhau thì source nào ưu tiên và reconcile ra sao.
<!-- DOCX_P0935 -->
Ghi chú — cần khách hàng xác nhận: probation pass và fail và extend cần form và approver và effective date nào, nếu fail thì tự tạo termination hay workflow riêng.
<!-- DOCX_P0936 -->
Ghi chú — cần khách hàng xác nhận: ai được xem salary và clause và attachment của contract, masking và download watermark và retention và legal hold và audit cho hợp đồng đã hết hạn và terminated là gì.
<!-- DOCX_P0937 -->
## Email Notifications
<!-- DOCX_TABLE_049 -->
| Sự kiện | To | CC |
| --- | --- | --- |
| Draft trình ký | Approver ký tiếp theo | HR tạo và employee |
| Ký xong một bước | Người ký tiếp theo | HR và employee |
| Finalize và lock | Employee | HR Manager, payroll |
| Sắp hết hạn 90 và 60 và 30 và 7 | HR phụ trách, Line Manager | HR Manager, employee |
| Expired | HR phụ trách, employee | HR Manager, payroll |
| Xin unlock và correction | HR Manager | HR xin |
| Correction duyệt | HR, employee | Payroll nếu ảnh hưởng lương |
| Early termination | HR Manager, employee | Legal, payroll, Identity |
<!-- DOCX_P0938 -->
## Báo cáo
<!-- DOCX_TABLE_050 -->
| STT | Báo cáo | Người xem | Nội dung |
| --- | --- | --- | --- |
| 1 | Mọi contract của từng staff | HR | Toàn bộ contract theo timeline của một employee |
| 2 | Current contract của current staff | HR, Line Manager | Current lọc employee type |
| 3 | Toàn bộ contract | HR Manager, kiểm toán | Lọc employee type, time period, contract type, form fields |
| 4 | Expiring và unsigned | HR | Sắp hết hạn, chưa ký, probation due |
| 5 | Overlap và gap | HR Manager | Chồng lấn cấm và khoảng trống |
<!-- DOCX_P0939 -->
## Settings
<!-- DOCX_TABLE_051 -->
| STT | Chức năng | Người thao tác | Mô tả |
| --- | --- | --- | --- |
| 1 | Contract type catalog | HR Administrator | Loại theo legal entity và employee type, mandatory và rule |
| 2 | Number rule | HR Administrator | Sinh theo company và type và year, uniqueness, legacy |
| 3 | Template quản trị | HR Administrator | Template theo company và language và type, clause editable, version approval |
| 4 | Reminder matrix | HR Manager | Mốc, recipient, calendar basis, retry, escalation |
| 5 | Expiration mode | HR Manager | Tự động hay thủ công |
| 6 | Signing chain | HR Manager | Approver, order, e-sign level, evidence |
<!-- DOCX_P0940 -->
## Phụ thuộc
<!-- DOCX_P0941 -->
Phụ thuộc employee profile và employment để lấy snapshot ký.
<!-- DOCX_P0942 -->
• Phụ thuộc attachment và notification và chữ ký số nếu ký trong hệ thống.
<!-- DOCX_P0943 -->
• Cung cấp contract snapshot cho payroll và employment state và salary basis.
<!-- DOCX_P0944 -->
• Liên quan probation workflow và termination và renewal chain.
<!-- DOCX_P0945 -->
• Migration legacy contract cần giữ number và history và bản ký và sign-off golden cases.
<!-- DOCX_P0946 -->
# M02.04 — Người phụ thuộc
<!-- DOCX_P0947 -->
## Mục đích
<!-- DOCX_P0948 -->
Sub-module M02.04 quản lý người phụ thuộc của employee gồm relationship, thông tin định danh, eligibility cho tax và insurance theo effective date, checklist supporting documents, emergency contact, dedup trùng giữa các employee, export phục vụ payroll và tax và insurance. Mục tiêu là mỗi dependent có hồ sơ rõ ràng, eligibility đúng ngày để tính giảm trừ và bảo hiểm, evidence đầy đủ, không khai trùng để trục lợi, dữ liệu chuyển payroll đúng cut-off tháng.
<!-- DOCX_P0949 -->
## Actors
<!-- DOCX_P0950 -->
Nhân viên, HR (Staff, Manager, Tax Reviewer) và Phân hệ Lương (Payroll) — xem Mục 2.1.
<!-- DOCX_P0951 -->
## 6.3 Sơ đồ
<!-- DOCX_P0952 -->
![Embedded DOCX image image4.png](assets-v2/image4.png)
<!-- DOCX_P0953 -->
M02.04 — Người phụ thuộc
<!-- DOCX_P0954 -->
## Use Cases
<!-- DOCX_P0955 -->
8 use case dưới đây quy về màn hình dependent list và detail:
<!-- DOCX_TABLE_052 -->
| Use cases | Màn hình và UI |
| --- | --- |
| Tạo dependent, Sửa dependent, Xóa và kết thúc dependent | Form dependent |
| Eligibility tax và insurance, Checklist supporting docs | Panel eligibility, checklist document |
| Dedup trùng, Emergency contact, Export payroll và tax và insurance | Banner duplicate, panel emergency, nút export |
<!-- DOCX_P0956 -->
Trạng thái và phân quyền
<!-- DOCX_TABLE_053 -->
| Trạng thái | Ý nghĩa | Ai chuyển | Ghi chú |
| --- | --- | --- | --- |
| Draft | Vừa khai, chưa đủ evidence | Employee, HR Staff | Bổ sung tiếp |
| Pending Review | Chờ HR và tax duyệt | Hệ thống sau khi đủ evidence | Không tính giảm trừ vội |
| Eligible | Đủ điều kiện tax và insurance | HR và Tax Reviewer | Tính payroll từ effective-from |
| Suspended | Tạm ngưng do thiếu evidence hoặc hết hạn | Hệ thống, HR | Không tính tới khi bổ sung |
| Ended | Kết thúc do reject, expired, deceased, hết eligible | HR | Giữ history, payroll adjust |
| Archived | Lưu trữ sau ended lâu ngày | HR | Chỉ đọc |
<!-- DOCX_P0957 -->
Phân quyền:
<!-- DOCX_P0958 -->
Employee được create và edit dependent của mình tới pending, không tự duyệt eligible.
<!-- DOCX_P0959 -->
HR Staff được kiểm tra evidence, yêu cầu bổ sung, chuyển pending.
<!-- DOCX_P0960 -->
HR và Tax Reviewer duyệt eligible ảnh hưởng thuế theo maker checker.
<!-- DOCX_P0961 -->
Manager không xem chi tiết dependent trừ emergency contact được phép.
<!-- DOCX_P0962 -->
Auditor xem có mask sức khỏe và thu nhập.
<!-- DOCX_P0963 -->
Ghi chú — cần khách hàng xác nhận: employee tự create và edit và end dependent đến trạng thái nào, HR và tax reviewer nào approve và maker-checker có bắt buộc cho thay đổi ảnh hưởng thuế không.
<!-- DOCX_P0964 -->
### Tạo dependent
<!-- DOCX_P0965 -->
Giải thích: Employee hoặc HR Staff khai người phụ thuộc mới gồm relationship, họ tên, gender, year of birth, status dead và alive, blood type, ID, passport, address, contact, telephone, occupation, workplace, note. Use case phục vụ khai newborn, spouse, parent, brother và sister. Giá trị là mỗi dependent có hồ sơ chuẩn, sẵn sàng duyệt eligibility.
<!-- DOCX_P0966 -->
Mô tả
<!-- DOCX_P0967 -->
Actor: Employee, HR Staff
<!-- DOCX_P0968 -->
Trigger: Có dependent mới cần khai như newborn, kết hôn, đón parent.
<!-- DOCX_P0969 -->
Điều kiện trước: Employee tồn tại và active, relationship master đã có, người khai có quyền create.
<!-- DOCX_P0970 -->
Luồng chính:
<!-- DOCX_P0971 -->
Người khai mở dependent list của employee và chọn tạo mới.
<!-- DOCX_P0972 -->
Hệ thống hiển thị form với relationship gồm parent, brother và sister, wife và husband, child.
<!-- DOCX_P0973 -->
Người khai nhập last name, first name, gender, year of birth, status dead và alive, blood type.
<!-- DOCX_P0974 -->
Người khai nhập ID number và issue date, passport number và issue và effective và expiry dates nếu có.
<!-- DOCX_P0975 -->
Người khai nhập address, contact, telephone, occupation, workplace, note và others.
<!-- DOCX_P0976 -->
Hệ thống validate mandatory theo relationship, định dạng ID và passport.
<!-- DOCX_P0977 -->
Người khai lưu draft.
<!-- DOCX_P0978 -->
Hệ thống ghi audit và chuyển sang bổ sung evidence.
<!-- DOCX_P0979 -->
Điều kiện sau: Dependent draft đã lưu, sẵn sàng bổ sung evidence và xin eligibility.
<!-- DOCX_P0980 -->
Ngoại lệ: Thiếu mandatory theo relationship thì chặn. Trùng ID với dependent khác thì cảnh báo dedup. Year of birth vô lý thì chặn.
<!-- DOCX_P0981 -->
Ghi chú — cần khách hàng xác nhận: relationship và status master đầy đủ và field bắt buộc theo từng relationship là gì, mỗi dependent type cần field và evidence nào.
<!-- DOCX_P0982 -->
Fields — Form tạo dependent:
<!-- DOCX_TABLE_054 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Employee | Reference | Hiển thị | Người khai |
| 2 | Relationship | Dropdown | Có | Parent, brother và sister, wife và husband, child |
| 3 | Last Name | Chuỗi | Có | Họ |
| 4 | First Name | Chuỗi | Có | Tên |
| 5 | Gender | Dropdown | Có | Giới tính |
| 6 | Year of Birth | Số | Có | Năm sinh, kiểm tra hợp lý |
| 7 | Status Dead và Alive | Dropdown | Có | Còn sống hay đã mất |
| 8 | Blood Type | Dropdown | Tùy chọn | Nhóm máu |
| 9 | ID number | Chuỗi | Theo loại | Số ID, duy nhất để dedup |
| 10 | ID issue date | Ngày | Theo loại | Ngày cấp ID |
| 11 | Passport number | Chuỗi | Tùy chọn | Số passport |
| 12 | Passport issue và effective và expiry | Ngày | Tùy chọn | Hạn passport |
| 13 | Address | Text | Có | Địa chỉ dependent |
| 14 | Contact và Telephone | Chuỗi | Có | Liên hệ |
| 15 | Occupation | Chuỗi | Tùy chọn | Nghề nghiệp |
| 16 | Workplace | Chuỗi | Tùy chọn | Nơi làm việc |
| 17 | Note và Others | Text | Không | Ghi chú thêm |
| 18 | Người khai và ngày khai | Tự động | Tự động | Audit |
<!-- DOCX_P0983 -->
Workflow: Không duyệt khi tạo, chuyển sang bổ sung evidence và xin eligibility.
<!-- DOCX_P0984 -->
Ràng buộc chính: Mandatory theo relationship, ID và passport kiểm tra định dạng, year of birth hợp lý, audit đầy đủ.
<!-- DOCX_P0985 -->
### Sửa dependent
<!-- DOCX_P0986 -->
Giải thích: Cập nhật thông tin dependent khi đổi address, contact, occupation, workplace, ID, passport, status. Use case giữ hồ sơ đúng. Giá trị là sửa có effective date khi ảnh hưởng eligibility, có audit, không mất evidence cũ.
<!-- DOCX_P0987 -->
Mô tả
<!-- DOCX_P0988 -->
Actor: Employee, HR Staff
<!-- DOCX_P0989 -->
Trigger: Dependent đổi nơi ở, đổi số, đổi giấy tờ, đổi status.
<!-- DOCX_P0990 -->
Điều kiện trước: Dependent tồn tại chưa ended, người sửa có quyền edit, thay đổi ảnh hưởng thuế đã rõ cần duyệt hay không.
<!-- DOCX_P0991 -->
Luồng chính:
<!-- DOCX_P0992 -->
Người dùng mở dependent detail và chọn sửa.
<!-- DOCX_P0993 -->
Hệ thống hiển thị dữ liệu hiện tại và lịch sử effective.
<!-- DOCX_P0994 -->
Người dùng sửa field, cập nhật ID và passport mới nếu đổi.
<!-- DOCX_P0995 -->
Hệ thống validate mandatory và định dạng và dedup.
<!-- DOCX_P0996 -->
Nếu ảnh hưởng eligibility thì chuyển sang pending review.
<!-- DOCX_P0997 -->
Người dùng upload evidence mới nếu đổi giấy tờ.
<!-- DOCX_P0998 -->
Hệ thống lưu version, ghi audit before và after.
<!-- DOCX_P0999 -->
Hệ thống thông báo cho HR và tax nếu cần duyệt.
<!-- DOCX_P1000 -->
Điều kiện sau: Dữ liệu mới đúng, version tăng, eligibility review lại nếu cần.
<!-- DOCX_P1001 -->
Ngoại lệ: Đổi sang deceased thì chuyển sang ended có kiểm soát. Concurrent edit thì version warning. Không quyền sửa field nhạy cảm thì ẩn.
<!-- DOCX_P1002 -->
Fields — Form sửa dependent:
<!-- DOCX_TABLE_055 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Mã dependent | Hiển thị | Hiển thị | Không sửa |
| 2 | Các field dependent | Đa kiểu | Theo loại | Sửa trong quyền |
| 3 | Effective date thay đổi | Ngày | Theo loại | Bắt buộc nếu ảnh hưởng eligibility |
| 4 | Lý do sửa | Text | Theo cấu hình | Bắt buộc với nhạy cảm |
| 5 | Evidence mới | File | Theo loại | Khi đổi giấy tờ |
| 6 | Review flag | Tự động | Tự động | Cần duyệt lại hay không |
| 7 | Version | Số | Tự động | Tăng mỗi lần lưu |
| 8 | Người sửa | Reference | Tự động | Audit |
| 9 | Ngày sửa | Ngày giờ | Tự động | Thời điểm sửa |
| 10 | Trạng thái sau sửa | Enum | Tự động | Draft, pending, eligible, suspended |
<!-- DOCX_P1003 -->
Workflow: Sửa thường hiệu lực ngay, sửa ảnh hưởng thuế cần HR và tax duyệt.
<!-- DOCX_P1004 -->
Ràng buộc chính: Không sửa mã, ảnh hưởng eligibility phải review lại, evidence mới versioned, audit đầy đủ.
<!-- DOCX_P1005 -->
### Xóa và kết thúc dependent
<!-- DOCX_P1006 -->
Giải thích: Xóa draft nhập nhầm hoặc kết thúc dependent khi reject, expired, deceased, hết eligible. Use case phân biệt xóa mềm draft và ended có payroll adjust. Giá trị là không mất history, payroll adjust đúng ngày end-effect, có employee acknowledgement khi cần.
<!-- DOCX_P1007 -->
Mô tả
<!-- DOCX_P1008 -->
Actor: Employee, HR Staff, HR Manager
<!-- DOCX_P1009 -->
Trigger: Nhập nhầm cần xóa, dependent mất, hết tuổi student, authority reject, hết eligible.
<!-- DOCX_P1010 -->
Điều kiện trước: Dependent tồn tại, lý do ended rõ, payroll liên quan đã rõ locked hay mở, người dùng có quyền.
<!-- DOCX_P1011 -->
Luồng chính:
<!-- DOCX_P1012 -->
Người dùng mở dependent và chọn xóa hoặc kết thúc.
<!-- DOCX_P1013 -->
Hệ thống kiểm tra đã eligible và đã tính payroll chưa.
<!-- DOCX_P1014 -->
Người dùng nhập lý do ended, ngày end-effect, evidence như giấy chứng tử hoặc quyết định reject.
<!-- DOCX_P1015 -->
HR duyệt ended nếu ảnh hưởng thuế.
<!-- DOCX_P1016 -->
Hệ thống chuyển sang ended, giữ history, dừng eligibility từ end-effect.
<!-- DOCX_P1017 -->
Hệ thống tính payroll adjustment và recovery nếu đã tính thừa.
<!-- DOCX_P1018 -->
Hệ thống ghi audit và thông báo employee.
<!-- DOCX_P1019 -->
Draft nhập nhầm chưa payroll thì xóa mềm có audit.
<!-- DOCX_P1020 -->
Điều kiện sau: Dependent ended đúng ngày, payroll adjust rõ, history còn nguyên.
<!-- DOCX_P1021 -->
Ngoại lệ: Backdate end-effect sau payroll locked cần exception. Deceased cần evidence. Xóa dependent đã payroll thì chặn xóa và hướng sang ended.
<!-- DOCX_P1022 -->
Ghi chú — cần khách hàng xác nhận: khi dependent bị reject và expired và deceased hoặc không còn eligible thì ngày end-effect và payroll adjustment và recovery được xác định thế nào, có cần employee acknowledgement không.
<!-- DOCX_P1023 -->
Fields — Form kết thúc dependent:
<!-- DOCX_TABLE_056 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Mã dependent | Hiển thị | Hiển thị | Xác nhận đúng người |
| 2 | Loại kết thúc | Dropdown | Có | Xóa draft, reject, expired, deceased, hết eligible |
| 3 | Ngày end-effect | Ngày | Có | Ngày dừng eligibility |
| 4 | Lý do | Text | Có | Bắt buộc chi tiết |
| 5 | Evidence | File | Theo loại | Chứng tử, reject file |
| 6 | Payroll adjust | Tiền tệ | Tự động | Số cần thu và trả |
| 7 | Người duyệt | Reference | Khi ảnh hưởng thuế | HR và tax |
| 8 | Acknowledgement | Checkbox | Theo cấu hình | Employee xác nhận |
| 9 | Audit | Tự động | Tự động | Ai ended khi nào |
| 10 | Retention | Ngày | Tự động | Hạn lưu sau ended |
<!-- DOCX_P1024 -->
Workflow: Xóa draft hiệu lực ngay, ended ảnh hưởng thuế cần HR và tax duyệt.
<!-- DOCX_P1025 -->
Ràng buộc chính: Phân biệt xóa draft và ended, end-effect rõ, payroll adjust có kỳ, evidence bắt buộc với deceased và reject, audit đầy đủ.
<!-- DOCX_P1026 -->
### Eligibility tax và insurance effective-dated
<!-- DOCX_P1027 -->
Giải thích: Xác định khoảng thời gian dependent đủ điều kiện tax deduction và eligible for insurance, với approval và evidence tương ứng. Use case là trung tâm để payroll tính đúng. Giá trị là eligibility theo ngày, có matrix theo child và spouse và parent, có backdate và recalculation rõ ràng.
<!-- DOCX_P1028 -->
Mô tả
<!-- DOCX_P1029 -->
Actor: HR Staff, HR và Tax Reviewer, Employee
<!-- DOCX_P1030 -->
Trigger: Dependent đủ evidence cần xin eligibility hoặc thay đổi điều kiện như vượt tuổi, thu nhập, học tập, disability, residency.
<!-- DOCX_P1031 -->
Điều kiện trước: Dependent có đủ field và evidence, matrix eligibility đã cấu hình, người duyệt có quyền.
<!-- DOCX_P1032 -->
Luồng chính:
<!-- DOCX_P1033 -->
HR Staff mở panel eligibility của dependent.
<!-- DOCX_P1034 -->
Hệ thống gợi ý eligible for insurance và tax dependent deduction và dependent status từ rule.
<!-- DOCX_P1035 -->
HR Staff nhập effective-from và to dự kiến, đính kèm evidence.
<!-- DOCX_P1036 -->
HR và Tax Reviewer kiểm tra age, income, study, disability, residency.
<!-- DOCX_P1037 -->
Reviewer duyệt hoặc yêu cầu bổ sung hoặc reject có lý do.
<!-- DOCX_P1038 -->
Hệ thống lưu eligibility effective, tạo version.
<!-- DOCX_P1039 -->
Hệ thống chuyển dữ liệu sang payroll theo cut-off tháng.
<!-- DOCX_P1040 -->
Hệ thống nhắc trước khi hết eligible và ghi audit.
<!-- DOCX_P1041 -->
Điều kiện sau: Eligibility đúng ngày, payroll dùng đúng, audit đầy đủ.
<!-- DOCX_P1042 -->
Ngoại lệ: Authority reject thì chuyển suspended và yêu cầu correct và retry. Backdate quá hạn thì cần exception. Hết eligible thì ended có adjust.
<!-- DOCX_P1043 -->
Ghi chú — cần khách hàng xác nhận: eligibility cho insurance và tax deduction dựa trên rule và effective period và approval và evidence nào, relationship và eligibility matrix cho child và spouse và parent và dependent khác gồm age và income và study và disability và residency condition và ngày bắt đầu và kết thúc nào.
<!-- DOCX_P1044 -->
Ghi chú — cần khách hàng xác nhận: tax deduction effective-from và to dựa trên ngày phát sinh hay ngày đăng ký hay ngày authority accept hay payroll period, cho backdate bao lâu và recalculation kỳ cũ thế nào.
<!-- DOCX_P1045 -->
Fields — Panel eligibility:
<!-- DOCX_TABLE_057 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Eligible for Insurance | Checkbox | Có | Đủ bảo hiểm hay không |
| 2 | Tax Dependent Deduction | Checkbox | Có | Được giảm trừ thuế hay không |
| 3 | Dependent Status | Dropdown | Có | Trạng thái eligibility |
| 4 | Effective-from | Ngày | Có | Ngày bắt đầu đủ điều kiện |
| 5 | Effective-to | Ngày | Tùy chọn | Ngày kết thúc, trống là còn hiệu lực |
| 6 | Age check | Số | Tự động | Tuổi tại effective |
| 7 | Income và Study và Disability | Đa field | Theo loại | Điều kiện matrix |
| 8 | Residency | Dropdown | Theo loại | Điều kiện cư trú |
| 9 | Evidence | File | Có | Bằng chứng đủ điều kiện |
| 10 | Reviewer | Reference | Tự động | HR và tax duyệt |
| 11 | Quyết định | Dropdown | Có | Duyệt, bổ sung, reject |
| 12 | Lý do reject | Text | Khi reject | Bắt buộc |
| 13 | Payroll cut-off | Ngày | Tự động | Kỳ payroll áp dụng |
| 14 | Audit | Tự động | Tự động | Ai duyệt khi nào |
<!-- DOCX_P1046 -->
Workflow: Maker checker bắt buộc với thay đổi ảnh hưởng thuế, Employee khai, HR chuẩn bị, Tax duyệt.
<!-- DOCX_P1047 -->
Ràng buộc chính: Eligibility effective-dated, matrix age và income và study và disability và residency phải chốt, backdate và recalculation phải chốt, authority reject có correct và retry, audit đầy đủ.
<!-- DOCX_P1048 -->
### Checklist supporting docs kèm expiry
<!-- DOCX_P1049 -->
Giải thích: Quản lý birth certificate, citizen ID, passport, medical insurance của dependent theo checklist, theo dõi expiry và reminder. Use case bảo đảm không thiếu giấy tờ khi quyết toán. Giá trị là checklist theo dependent type, missing evidence chặn eligibility, translated và notarized copy quản lý rõ.
<!-- DOCX_P1050 -->
Mô tả
<!-- DOCX_P1051 -->
Actor: Employee, HR Staff
<!-- DOCX_P1052 -->
Trigger: Khai mới, gia hạn giấy tờ, job quét expiry.
<!-- DOCX_P1053 -->
Điều kiện trước: Checklist theo dependent type đã cấu hình, người dùng có quyền upload.
<!-- DOCX_P1054 -->
Luồng chính:
<!-- DOCX_P1055 -->
Hệ thống hiển thị checklist birth certificate, citizen ID, passport, medical insurance của dependent.
<!-- DOCX_P1056 -->
Người dùng upload từng document, nhập issue và expiry.
<!-- DOCX_P1057 -->
Hệ thống quét mã độc, lưu version, đánh dấu đủ và thiếu.
<!-- DOCX_P1058 -->
Hệ thống đặt reminder trước expiry và escalation khi quá hạn.
<!-- DOCX_P1059 -->
Nếu missing evidence thì chặn chuyển sang eligible.
<!-- DOCX_P1060 -->
Người dùng bổ sung bản dịch và công chứng nếu là giấy tờ nước ngoài.
<!-- DOCX_P1061 -->
HR xác nhận checklist đủ.
<!-- DOCX_P1062 -->
Hệ thống ghi audit và cập nhật eligibility.
<!-- DOCX_P1063 -->
Điều kiện sau: Checklist đủ, expiry được nhắc, eligibility chỉ duyệt khi đủ evidence.
<!-- DOCX_P1064 -->
Ngoại lệ: Giấy tờ hết hạn thì suspended eligibility. Bản dịch thiếu công chứng thì yêu cầu bổ sung. File lỗi thì chặn.
<!-- DOCX_P1065 -->
Ghi chú — cần khách hàng xác nhận: supporting documents bắt buộc và expiry và reminder và retention và access là gì, mỗi dependent type cần evidence nào và document expiry và missing evidence và translated và notarized copy và reminder và escalation xử lý ra sao.
<!-- DOCX_P1066 -->
Fields — Checklist document:
<!-- DOCX_TABLE_058 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Birth Certificate | File | Theo loại | Giấy khai sinh, bắt buộc với child |
| 2 | Citizen ID | File | Theo loại | CCCD nếu có |
| 3 | Passport | File | Tùy chọn | Hộ chiếu |
| 4 | Medical Insurance | File | Theo loại | BHYT |
| 5 | Issue và Expiry | Ngày | Theo loại | Hạn từng giấy tờ |
| 6 | Translated copy | File | Khi nước ngoài | Bản dịch |
| 7 | Notarized copy | File | Khi yêu cầu | Bản công chứng |
| 8 | Trạng thái đủ thiếu | Hiển thị | Tự động | Đủ, thiếu, hết hạn |
| 9 | Reminder | Ngày | Tự động | Nhắc trước expiry |
| 10 | Người xác nhận | Reference | Tự động | HR xác nhận đủ |
<!-- DOCX_P1067 -->
Workflow: Upload hiệu lực ngay, HR xác nhận đủ mới cho eligibility.
<!-- DOCX_P1068 -->
Ràng buộc chính: Checklist theo type, missing chặn eligible, expiry có reminder và escalation, bản dịch và công chứng rõ, retention và access phải chốt.
<!-- DOCX_P1069 -->
### Dedup trùng giữa các employee
<!-- DOCX_P1070 -->
Giải thích: Kiểm tra một dependent bị khai bởi nhiều employee như hai vợ chồng cùng công ty khai cùng con, hoặc một employee khai trùng. Use case chống trục lợi giảm trừ. Giá trị là phát hiện sớm, block hoặc warning hoặc workflow resolve rõ ràng.
<!-- DOCX_P1071 -->
Mô tả
<!-- DOCX_P1072 -->
Actor: HR Staff, HR Manager
<!-- DOCX_P1073 -->
Trigger: Khai mới, job dedup định kỳ, authority trả trùng.
<!-- DOCX_P1074 -->
Điều kiện trước: Uniqueness key đã chốt như national ID và birth certificate và passport, dữ liệu đã chuẩn hóa.
<!-- DOCX_P1075 -->
Luồng chính:
<!-- DOCX_P1076 -->
Hệ thống kiểm tra trùng khi khai và theo job.
<!-- DOCX_P1077 -->
Hệ thống liệt kê dependent trùng kèm employee khai và score.
<!-- DOCX_P1078 -->
HR Staff mở so sánh hai khai báo.
<!-- DOCX_P1079 -->
HR Manager quyết định giữ một khai, chia custody, hoặc yêu cầu declaration.
<!-- DOCX_P1080 -->
Hệ thống chặn eligibility thứ hai tới khi resolve.
<!-- DOCX_P1081 -->
Hệ thống ghi audit resolve.
<!-- DOCX_P1082 -->
Hệ thống thông báo cho cả hai employee.
<!-- DOCX_P1083 -->
Trường hợp custody thay đổi hoặc claim ở công ty khác thì yêu cầu evidence đặc biệt.
<!-- DOCX_P1084 -->
Điều kiện sau: Mỗi dependent chỉ một khai eligible tại một thời điểm, conflict đã resolve có audit.
<!-- DOCX_P1085 -->
Ngoại lệ: Spouse cùng công ty thì chỉ một người được giảm trừ con. Chuyển dependent giữa hai employee cần declaration. Khai ở công ty khác cần cam kết không trùng.
<!-- DOCX_P1086 -->
Ghi chú — cần khách hàng xác nhận: có kiểm tra một dependent được khai bởi nhiều employee không, xử lý spouse cùng công ty thế nào, dependent uniqueness dùng national ID và birth certificate và passport nào và khi trùng thì block hay warning hay workflow resolve, custody thay đổi và chuyển giữa hai employee cần declaration và conflict rule nào.
<!-- DOCX_P1087 -->
Fields — Màn hình dedup dependent:
<!-- DOCX_TABLE_059 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Key dedup | Hiển thị | Hiển thị | ID, birth cert, passport dùng detect |
| 2 | Candidate trùng | List | Hiển thị | Dependent và employee khai |
| 3 | So sánh | Hiển thị | Hiển thị | Side by side |
| 4 | Quyết định | Dropdown | Có | Giữ một, chia custody, bổ sung declaration |
| 5 | Declaration | File | Theo loại | Cam kết không trùng |
| 6 | Custody evidence | File | Khi custody | Quyết định custody |
| 7 | Người resolve | Reference | Tự động | HR Manager |
| 8 | Ngày resolve | Ngày giờ | Tự động | Thời điểm resolve |
| 9 | Chặn eligibility | Tự động | Tự động | Khóa khai thứ hai |
| 10 | Audit | Tự động | Tự động | Resolve log |
<!-- DOCX_P1088 -->
Workflow: Phát hiện tự động, HR Manager resolve, chặn eligibility thứ hai.
<!-- DOCX_P1089 -->
Ràng buộc chính: Key phải chốt, spouse cùng công ty chỉ một người giảm trừ, custody và claim công ty khác cần evidence, audit đầy đủ.
<!-- DOCX_P1090 -->
### Emergency contact
<!-- DOCX_P1091 -->
Giải thích: Quản lý emergency contact của employee, cho phép vừa là dependent vừa là emergency contact hay không, số lượng contact ưu tiên. Use case phục vụ liên hệ khẩn cấp khi tai nạn và ốm. Giá trị là luôn có ít nhất một contact gọi được, phân biệt dependent và contact.
<!-- DOCX_P1092 -->
Mô tả
<!-- DOCX_P1093 -->
Actor: Employee, HR Staff
<!-- DOCX_P1094 -->
Trigger: Onboarding, đổi số khẩn cấp, rà soát định kỳ.
<!-- DOCX_P1095 -->
Điều kiện trước: Employee tồn tại, dependent list đã có, người dùng có quyền edit contact.
<!-- DOCX_P1096 -->
Luồng chính:
<!-- DOCX_P1097 -->
Người dùng mở panel emergency contact của employee.
<!-- DOCX_P1098 -->
Hệ thống hiển thị contact hiện tại kèm priority.
<!-- DOCX_P1099 -->
Người dùng chọn dependent có sẵn làm emergency hoặc tạo contact ngoài dependent.
<!-- DOCX_P1100 -->
Người dùng nhập name, relationship, phone, priority.
<!-- DOCX_P1101 -->
Hệ thống validate phone khác employee và ít nhất một contact active.
<!-- DOCX_P1102 -->
Hệ thống lưu, ghi audit.
<!-- DOCX_P1103 -->
Hệ thống kiểm tra định kỳ contact còn gọi được.
<!-- DOCX_P1104 -->
Khi khẩn cấp, HR và manager xem được contact dù không xem hết dependent.
<!-- DOCX_P1105 -->
Điều kiện sau: Ít nhất một emergency active, audit đầy đủ, sẵn sàng gọi.
<!-- DOCX_P1106 -->
Ngoại lệ: Xóa contact cuối thì chặn. Phone trùng employee thì chặn. Dependent deceased thì yêu cầu đổi contact.
<!-- DOCX_P1107 -->
Ghi chú — cần khách hàng xác nhận: emergency contact có bắt buộc là dependent không, một employee được bao nhiêu contact ưu tiên, một người có thể vừa là dependent vừa là emergency contact hay không.
<!-- DOCX_P1108 -->
Fields — Panel emergency contact:
<!-- DOCX_TABLE_060 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Contact name | Chuỗi | Có | Tên người liên hệ |
| 2 | Relationship | Dropdown | Có | Quan hệ |
| 3 | Phone | Chuỗi | Có | Số gọi khẩn cấp |
| 4 | Priority | Số | Có | Thứ tự ưu tiên 1, 2, 3 |
| 5 | Là dependent | Checkbox | Hiển thị | Link dependent nếu có |
| 6 | Dependent link | Reference | Tùy chọn | Nối tới dependent |
| 7 | Trạng thái active | Checkbox | Có | Còn gọi được hay không |
| 8 | Người cập nhật | Reference | Tự động | Audit |
| 9 | Ngày cập nhật | Ngày giờ | Tự động | Thời điểm cập nhật |
| 10 | Kiểm tra định kỳ | Ngày | Tự động | Lần rà soát gần nhất |
<!-- DOCX_P1109 -->
Workflow: Cập nhật hiệu lực ngay, không duyệt.
<!-- DOCX_P1110 -->
Ràng buộc chính: Ít nhất một active, phone khác employee, dependent và contact phân biệt rõ, audit đầy đủ.
<!-- DOCX_P1111 -->
### Export payroll và tax và insurance
<!-- DOCX_P1112 -->
Giải thích: Xuất dữ liệu dependent phục vụ payroll và tax và insurance theo cut-off tháng, gồm ai eligible, effective-from và to, evidence status. Use case nối M02 với M05. Giá trị là payroll chỉ tính người đủ điều kiện đúng kỳ, có reconciliation với authority.
<!-- DOCX_P1113 -->
Mô tả
<!-- DOCX_P1114 -->
Actor: HR Staff, FIN, payroll
<!-- DOCX_P1115 -->
Trigger: Chốt payroll tháng, quyết toán thuế, đối chiếu bảo hiểm.
<!-- DOCX_P1116 -->
Điều kiện trước: Eligibility đã duyệt, cut-off tháng đã chốt, người export có quyền.
<!-- DOCX_P1117 -->
Luồng chính:
<!-- DOCX_P1118 -->
Người dùng chọn kỳ payroll và loại export tax và insurance.
<!-- DOCX_P1119 -->
Hệ thống lấy dependent eligible tại cut-off, kèm effective-from và to.
<!-- DOCX_P1120 -->
Hệ thống loại suspended và ended trước cut-off.
<!-- DOCX_P1121 -->
Hệ thống sinh file Excel theo mẫu payroll và tax.
<!-- DOCX_P1122 -->
Hệ thống mask sức khỏe và thu nhập nhạy cảm.
<!-- DOCX_P1123 -->
Người dùng tải file, hệ thống ghi audit.
<!-- DOCX_P1124 -->
Nếu cần sinh file gửi authority thì mapping code và submit và chờ acknowledgement.
<!-- DOCX_P1125 -->
Khi authority reject thì correct và retry và reconcile.
<!-- DOCX_P1126 -->
Điều kiện sau: File đúng kỳ và đúng eligible, audit đầy đủ, authority acknowledgement được theo dõi.
<!-- DOCX_P1127 -->
Ngoại lệ: Backdate sau cut-off thì vào kỳ sau hoặc recalculation. Authority reject thì correct. Vượt cut-off thì chặn.
<!-- DOCX_P1128 -->
Ghi chú — cần khách hàng xác nhận: dữ liệu dependent nào chuyển sang payroll và tax và insurance và cut-off theo tháng ra sao, có cần sinh tax-registration file gửi authority không và mapping code và submit và acknowledgement và reject và correct và retry và reconciliation thế nào.
<!-- DOCX_P1129 -->
Fields — Tùy chọn export dependent:
<!-- DOCX_TABLE_061 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Kỳ payroll | Tháng | Có | Kỳ cần export |
| 2 | Loại export | Dropdown | Có | Payroll, tax, insurance, authority file |
| 3 | Cut-off | Ngày giờ | Tự động | Thời điểm chốt kỳ |
| 4 | Eligible list | List | Tự động | Người đủ điều kiện tại cut-off |
| 5 | Effective-from và to | Ngày | Hiển thị | Khoảng hiệu lực |
| 6 | Evidence status | Hiển thị | Hiển thị | Đủ hay thiếu |
| 7 | Mask nhạy cảm | Tự động | Tự động | Theo role |
| 8 | Authority mapping | List | Khi gửi authority | Code mapping |
| 9 | Acknowledgement | Hiển thị | Khi gửi | Accept hay reject |
| 10 | Audit export | Tự động | Tự động | Ai export khi nào |
<!-- DOCX_P1130 -->
Workflow: Export hiệu lực ngay, gửi authority cần submit và acknowledgement.
<!-- DOCX_P1131 -->
Ràng buộc chính: Chỉ eligible tại cut-off được tính, suspended và ended loại ra, backdate có recalculation rõ, authority file có mapping và retry và reconcile, audit đầy đủ.
<!-- DOCX_P1132 -->
## Business Rules
<!-- DOCX_TABLE_062 -->
| Rule | Chi tiết |
| --- | --- |
| Relationship master | Parent, brother và sister, wife và husband, child và dependent status theo master, mandatory theo relationship |
| Eligibility effective | Eligible for insurance, tax deduction, dependent status đều effective-dated, có approval và evidence |
| Matrix | Age, income, study, disability, residency theo matrix child và spouse và parent, ngày bắt đầu và kết thúc rõ |
| Maker checker | Thay đổi ảnh hưởng thuế bắt buộc maker checker, employee khai, HR chuẩn bị, tax duyệt |
| Backdate | Backdate cho bao lâu và recalculation kỳ cũ phải chốt, sau lock cần exception |
| End-effect | Reject, expired, deceased, hết eligible có end-effect và payroll adjust và recovery, có acknowledgement khi cần |
| Dedup | Uniqueness theo national ID và birth cert và passport, spouse cùng công ty chỉ một người giảm trừ, custody cần declaration |
| Emergency | Emergency có thể là dependent hoặc ngoài, số lượng priority phải chốt, ít nhất một active |
| Evidence | Birth cert, citizen ID, passport, medical insurance theo checklist type, missing chặn eligible, translated và notarized rõ |
| Expiry | Evidence expiry có reminder và escalation, hết hạn thì suspended |
| Quyền nhạy cảm | Sức khỏe và disability và thu nhập phân loại nhạy cảm, employee và HR và tax và manager và auditor thấy khác nhau, export mask |
| Authority file | Sinh file gửi authority có mapping và submit và acknowledgement và reject và correct và retry và reconcile nếu áp dụng |
| Notification | Nhắc trước evidence và eligibility expiry, khi approved và rejected, khi tax deduction thay đổi, recipient và template và language phải chốt |
| Migration | Giữ legacy ID, effective history, authority registration status, attachment, record thiếu ID và evidence import ở trạng thái chờ |
| Golden cases | Sign-off gồm newborn backdate, student vượt tuổi, disabled dependent, duplicate cross-employee, rejected authority file, end-effect hồi tố, payroll đã lock |
<!-- DOCX_P1133 -->
Ghi chú — cần khách hàng xác nhận: field sức khỏe và disability và thu nhập của dependent được phân loại nhạy cảm ra sao, employee và HR và tax và manager và auditor được xem và mask và export gì.
<!-- DOCX_P1134 -->
Ghi chú — cần khách hàng xác nhận: migration dependent cần giữ legacy ID và effective history và authority registration status và attachment nào, record thiếu national ID và evidence được import ở trạng thái gì.
<!-- DOCX_P1135 -->
## Email Notifications
<!-- DOCX_TABLE_063 -->
| Sự kiện | To | CC |
| --- | --- | --- |
| Khai dependent mới | HR phụ trách | Employee khai |
| Yêu cầu bổ sung evidence | Employee | HR phụ trách |
| Eligibility duyệt | Employee | HR, payroll |
| Eligibility reject | Employee | HR phụ trách, tax reviewer |
| Sắp hết evidence và eligibility | Employee, HR phụ trách | HR Manager |
| Dedup phát hiện | HR phụ trách | HR Manager, cả hai employee |
| Ended và payroll adjust | Employee | HR, payroll |
| Authority accept và reject | HR phụ trách | HR Manager, tax |
<!-- DOCX_P1136 -->
## Báo cáo
<!-- DOCX_TABLE_064 -->
| STT | Báo cáo | Người xem | Nội dung |
| --- | --- | --- | --- |
| 1 | Dependent theo employee | HR | Relationship, năm sinh, status, eligibility, evidence |
| 2 | Eligible tax và insurance | HR, FIN | Effective-from và to, evidence, cut-off kỳ |
| 3 | Sắp hết hạn | HR, Employee | Evidence và eligibility sắp hết |
| 4 | Dedup tồn đọng | HR Manager | Trùng cross-employee chưa resolve |
| 5 | Payroll handoff | FIN, payroll | File kỳ, acknowledgement authority |
<!-- DOCX_P1137 -->
## Settings
<!-- DOCX_TABLE_065 -->
| STT | Chức năng | Người thao tác | Mô tả |
| --- | --- | --- | --- |
| 1 | Relationship master | HR Administrator | Relationship, status, mandatory theo type |
| 2 | Eligibility matrix | HR Manager | Age, income, study, disability, residency, period |
| 3 | Checklist document | HR Administrator | Loại, mandatory, expiry, retention, access |
| 4 | Cut-off payroll | HR Manager và FIN | Cut-off tháng cho dependent handoff |
| 5 | Authority mapping | HR Administrator | Code mapping gửi authority nếu có |
<!-- DOCX_P1138 -->
## Phụ thuộc
<!-- DOCX_P1139 -->
Phụ thuộc employee profile để gắn dependent vào đúng person.
<!-- DOCX_P1140 -->
Phụ thuộc attachment và notification và audit.
<!-- DOCX_P1141 -->
Cung cấp eligibility cho payroll và thuế và bảo hiểm theo cut-off.
<!-- DOCX_P1142 -->
Liên quan ma trận phụ thuộc tính lương cho ảnh hưởng thuế.
<!-- DOCX_P1143 -->
Migration mapping từ hệ thống cũ cần giữ legacy IDs và history và attachments.
<!-- DOCX_P1144 -->
# M02.05 — Work History, Transfer và Promotion
<!-- DOCX_P1145 -->
## Mục đích
<!-- DOCX_P1146 -->
Sub-module M02.05 theo dõi quá trình transfer và promotion và các thay đổi công việc của nhân viên dưới dạng history rows có from và to snapshot, decision metadata kèm attachment, atomic multi-dimension change tại effective date, approval và correction và versioning, timeline và report, tra cứu post category mapping, xử lý future-dated, overlap check. Mục tiêu là mọi thay đổi tổ chức đều có vết, current assignment luôn tái dựng được, backdated sau payroll lock được kiểm soát, history là ledger tin cậy cho workflow và payroll và kiểm toán.
<!-- DOCX_P1147 -->
## Actors
<!-- DOCX_P1148 -->
Nhân viên, Line Manager cũ và mới, Ban Giám đốc (GM, DGM), HR, Hệ thống Identity và Phân hệ Lương (Payroll) — xem Mục 2.1.
<!-- DOCX_P1149 -->
## Sơ đồ
<!-- DOCX_P1150 -->
![Embedded DOCX image image5.png](assets-v2/image5.png)
<!-- DOCX_P1151 -->
Work History Transfer Promotion
<!-- DOCX_P1152 -->
## Use Cases
<!-- DOCX_P1153 -->
8 use case dưới đây quy về màn hình history list và detail và timeline:
<!-- DOCX_TABLE_066 -->
| Use cases | Màn hình và UI |
| --- | --- |
| Tạo history row from và to, Decision metadata và attachment | Form history row, panel decision |
| Atomic multi-dimension change, Approval và correction và versioning | Form multi-dimension, màn hình duyệt và correction |
| Timeline và report, Tra cứu post category mapping | Màn hình timeline, tra cứu mapping |
| Xử lý future-dated, Overlap check | Banner future, màn hình overlap |
<!-- DOCX_P1154 -->
Trạng thái và phân quyền
<!-- DOCX_TABLE_067 -->
| Trạng thái | Ý nghĩa | Ai chuyển | Ghi chú |
| --- | --- | --- | --- |
| Draft | Row vừa tạo chưa duyệt | HR Staff | Sửa tự do |
| Pending Approval | Chờ duyệt | Hệ thống sau submit | Không áp effective vội |
| Effective | Đang hiệu lực | Hệ thống tại effective date sau duyệt | Cập nhật current |
| Future | Đã duyệt nhưng chưa tới effective | Hệ thống | Được edit và cancel tới trước effective |
| Corrected | Đã correction bằng version mới | HR Manager | Bản cũ giữ nguyên |
| Cancelled | Hủy future trước effective | HR Manager | Revert dự kiến |
<!-- DOCX_P1155 -->
Phân quyền:
<!-- DOCX_P1156 -->
HR Staff tạo và sửa draft trong phạm vi, không tự duyệt.
<!-- DOCX_P1157 -->
HR Manager duyệt và resolve overlap và precedence, duyệt backdated và correction.
<!-- DOCX_P1158 -->
Manager cũ và mới xác nhận, không sửa row.
<!-- DOCX_P1159 -->
Employee xem của mình, acknowledge khi cần.
<!-- DOCX_P1160 -->
Auditor xem có audit.
<!-- DOCX_P1161 -->
Ghi chú — cần khách hàng xác nhận: heading nguồn là work experience nhưng nội dung thực tế chủ yếu là internal transfer và promotion và organization history, vậy tên nghiệp vụ cuối cùng là gì, có cần tách external work experience và internal history thành hai sub-module không.
<!-- DOCX_P1163 -->
### Tạo history row from và to snapshot
<!-- DOCX_P1164 -->
Giải thích: HR Staff tạo một history row ghi lại thay đổi công việc với effective date bắt buộc, end date, status change, organization from và to. Use case là viên gạch của toàn bộ history. Giá trị là mỗi row có from và to đầy đủ để tái dựng, current assignment cập nhật đúng ngày.
<!-- DOCX_P1165 -->
Mô tả
<!-- DOCX_P1166 -->
Actor: HR Staff
<!-- DOCX_P1167 -->
Trigger: Có transfer, promotion, rotation, secondment, acting, grade và manager và cost-center change.
<!-- DOCX_P1168 -->
Điều kiện trước: Employee tồn tại, catalog event đã có, from snapshot lấy từ current, người tạo có quyền.
<!-- DOCX_P1169 -->
Luồng chính:
<!-- DOCX_P1170 -->
HR Staff mở history list của employee và chọn tạo row.
<!-- DOCX_P1171 -->
Hệ thống điền from gồm corp, location, company, department, group, post category, post title, leave level, job code, nature.
<!-- DOCX_P1172 -->
HR Staff nhập to cho các dimension thay đổi, giữ nguyên dimension không đổi.
<!-- DOCX_P1173 -->
HR Staff nhập effective date bắt buộc, end date, status change, reason, source request.
<!-- DOCX_P1174 -->
Hệ thống validate mandatory theo event type và quan hệ effective và end.
<!-- DOCX_P1175 -->
HR Staff lưu draft row.
<!-- DOCX_P1176 -->
Hệ thống ghi audit và chuyển sang gắn decision và duyệt.
<!-- DOCX_P1177 -->
Sau duyệt, hệ thống áp to thành current tại effective date.
<!-- DOCX_P1178 -->
Điều kiện sau: Row draft đầy đủ from và to, sẵn sàng duyệt, chưa đổi current vội.
<!-- DOCX_P1179 -->
Ngoại lệ: Thiếu mandatory theo event thì chặn. Effective vô lý thì chặn. From sai do concurrent thì cảnh báo tải lại.
<!-- DOCX_P1180 -->
Ghi chú — cần khách hàng xác nhận: event taxonomy chính thức gồm transfer và promotion và demotion và temporary assignment và acting và secondment và grade và manager và cost-center change nào, event nào tạo record employment mới, mỗi event cần proposed và effective và end date và old và new values và reason và source request và document và approver nào.
<!-- DOCX_P1181 -->
Fields — Form history row:
<!-- DOCX_TABLE_068 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Employee | Reference | Hiển thị | Người có history |
| 2 | Event type | Dropdown | Có | Transfer, promotion, rotation, secondment, acting và các giá trị khác |
| 3 | Effective Date | Ngày | Có | Ngày hiệu lực bắt buộc |
| 4 | End Date | Ngày | Tùy chọn | Ngày kết thúc nếu temporary và acting |
| 5 | Status Change | Dropdown | Có | Thay đổi trạng thái kèm theo |
| 6 | From Corp và Location và Company | Hiển thị | Tự động | Nguồn từ snapshot |
| 7 | To Corp và Location và Company | Dropdown | Theo event | Đích sau thay đổi |
| 8 | From/To Department và Group | Dropdown | Theo event | Department và group trước và sau |
| 9 | From/To Post Category | Dropdown | Có | Nhóm chức danh (tự động lọc/load theo Job Level được chọn). |
| 10 | From / To Post Title | Dropdown | Có | Chức danh công việc trước và sau biến động |
| 11 | From/To Leave Level | Dropdown | Có | Cấp bậc nghỉ phép (Leave level) áp dụng chính sách phép tương ứng. |
| 12 | From /To Job Code | Chuỗi | Có | Mã định danh công việc (Job Code) chuẩn hóa. |
| 13 | From/To Nature Employtment | Dropdown | Có | Tính chất làm việc: Trên bờ (Onshore) hoặc Ngoài giàn khoan (Offshore). |
| 14 | Reason | Text | Có | Lý do thay đổi |
| 15 | Source request | Reference | Tùy chọn | Request nguồn |
| 16 | Người tạo | Reference | Tự động | HR Staff |
| 17 | Trạng thái row | Enum | Tự động | Draft, pending, effective, future |
<!-- DOCX_P1182 -->
Workflow: Tạo draft không duyệt, submit sang duyệt ở 7.5.4.
<!-- DOCX_P1183 -->
Ràng buộc chính: Effective bắt buộc, mandatory theo event, from từ snapshot không nhập tay, to đầy đủ dimension đổi, audit đầy đủ.
<!-- DOCX_P1184 -->
### Decision metadata và attachment
<!-- DOCX_P1185 -->
Giải thích: Gắn cờ is decision và lưu decision number, signing date, signee, post title of signee, attached file, note cho history row có quyết định. Use case bảo đảm mọi bổ nhiệm và điều chuyển quan trọng đều có quyết định. Giá trị là decision truy vết được, file bất biến, ký đúng thẩm quyền.
<!-- DOCX_P1186 -->
Mô tả
<!-- DOCX_P1187 -->
Actor: HR Staff, Signee
<!-- DOCX_P1188 -->
Trigger: History row cần quyết định như promotion, transfer cross-company, bổ nhiệm.
<!-- DOCX_P1189 -->
Điều kiện trước: Row đã tạo, catalog decision đã có, signee còn hiệu lực, người gắn có quyền.
<!-- DOCX_P1190 -->
Luồng chính:
<!-- DOCX_P1191 -->
HR Staff mở row và tick is decision.
<!-- DOCX_P1192 -->
Hệ thống yêu cầu decision number, signing date, signee, post title of signee.
<!-- DOCX_P1193 -->
HR Staff nhập metadata và upload attached file quyết định.
<!-- DOCX_P1194 -->
Hệ thống validate decision number duy nhất, signing date không sau effective vô lý, signee đúng thẩm quyền.
<!-- DOCX_P1195 -->
Signee ký duyệt decision.
<!-- DOCX_P1196 -->
Hệ thống lưu decision version bất biến, link vào row.
<!-- DOCX_P1197 -->
Hệ thống ghi audit.
<!-- DOCX_P1198 -->
8Row sẵn sàng duyệt hiệu lực.
<!-- DOCX_P1199 -->
Điều kiện sau: Row có decision hợp lệ, file đã lưu version, sẵn sàng áp effective.
<!-- DOCX_P1200 -->
Ngoại lệ: Thiếu decision khi event bắt buộc thì chặn duyệt. Decision number trùng thì chặn. File mờ thì từ chối.
<!-- DOCX_P1201 -->
Ghi chú — cần khách hàng xác nhận: khi nào is decision bắt buộc, decision number và signatory và attachment validation ra sao, employee có cần acknowledge hoặc ký decision letter trước effective date không.
<!-- DOCX_P1202 -->
Fields — Panel decision:
<!-- DOCX_TABLE_069 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Is Decision | Checkbox | Có | Có quyết định hay không |
| 2 | Decision Number | Chuỗi | Khi tick | Duy nhất, theo rule |
| 3 | Signing Date | Ngày | Khi tick | Ngày ký quyết định |
| 4 | Signee | Reference | Khi tick | Người ký |
| 5 | Post Title of Signee | Chuỗi | Khi tick | Chức danh người ký |
| 6 | Attached File | File | Khi tick | File quyết định bất biến |
| 7 | Note | Text | Tùy chọn | Ghi chú quyết định |
| 8 | Decision version | Số | Tự động | Version quyết định |
| 9 | Ký duyệt | Reference | Khi tick | Signee duyệt |
| 10 | Audit | Tự động | Tự động | Ai gắn khi nào |
<!-- DOCX_P1203 -->
Workflow: Decision cần signee duyệt trước khi row duyệt hiệu lực.
<!-- DOCX_P1204 -->
Ràng buộc chính: Event bắt buộc decision thì không duyệt thiếu, number duy nhất, signee đúng thẩm quyền, file bất biến, audit đầy đủ.
<!-- DOCX_P1205 -->
### Atomic multi-dimension change tại effective date
<!-- DOCX_P1206 -->
Giải thích: Một transaction transfer và promotion có thể thay đổi nhiều dimension như company, department, group, post category, post title, job code, nature, manager, cost center cùng lúc và phải atomic. Use case bảo đảm hoặc đổi hết hoặc không đổi gì tại effective date. Giá trị là current không dở dang, downstream nhận snapshot nhất quán.
<!-- DOCX_P1207 -->
Mô tả
<!-- DOCX_P1208 -->
Actor: HR Staff, HR Manager
<!-- DOCX_P1209 -->
Trigger: Quyết định đổi đồng thời nhiều dimension như vừa chuyển department vừa promotion vừa đổi cost center.
<!-- DOCX_P1210 -->
Điều kiện trước: Row đã đủ from và to mọi dimension, decision đã có nếu cần, effective date đã chốt.
<!-- DOCX_P1211 -->
Luồng chính:
<!-- DOCX_P1212 -->
HR Staff nhập to cho mọi dimension trong cùng một row.
<!-- DOCX_P1213 -->
Hệ thống kiểm tra tính nhất quán như post category khớp post title, group thuộc department đích.
<!-- DOCX_P1214 -->
HR Staff submit transaction.
<!-- DOCX_P1215 -->
HR Manager duyệt toàn bộ transaction.
<!-- DOCX_P1216 -->
Tại effective date, hệ thống áp tất cả dimension cùng lúc trong một transaction.
<!-- DOCX_P1217 -->
Hệ thống cập nhật current assignment và reporting line và cost center.
<!-- DOCX_P1218 -->
Hệ thống snapshot cho workflow và payroll và timesheet mới.
<!-- DOCX_P1219 -->
Hệ thống ghi audit atomic và thông báo các bên.
<!-- DOCX_P1220 -->
Điều kiện sau: Mọi dimension mới hiệu lực cùng ngày, không dở dang, snapshot nhất quán.
<!-- DOCX_P1221 -->
Ngoại lệ: Một dimension lỗi thì rollback toàn bộ. Promotion kèm salary mà salary reject thì các record còn lại rollback theo rule. Thiếu mapping thì chặn.
<!-- DOCX_P1222 -->
Ghi chú — cần khách hàng xác nhận: một transaction có thay đổi nhiều organization dimension thì effective date cập nhật current assignment và reporting line lúc nào, promotion và demotion có tự tạo salary adjustment và contract amendment và approval phụ thuộc không và nếu một bước reject và cancel thì các record còn lại rollback thế nào.
<!-- DOCX_P1223 -->
Fields — Form multi-dimension:
<!-- DOCX_TABLE_070 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Danh sách dimension | List | Hiển thị | Mọi dimension trong transaction |
| 2 | From từng dimension | Hiển thị | Tự động | Giá trị cũ |
| 3 | To từng dimension | Đa kiểu | Có | Giá trị mới |
| 4 | Consistency check | Hiển thị | Tự động | Báo khớp và không khớp |
| 5 | Effective Date chung | Ngày | Có | Một ngày cho cả transaction |
| 6 | Salary link | Reference | Theo loại | Salary adjustment kèm theo |
| 7 | Contract link | Reference | Theo loại | Contract amendment kèm theo |
| 8 | Rollback rule | Hiển thị | Tự động | Rollback khi một bước lỗi |
| 9 | Người duyệt | Reference | Tự động | HR Manager duyệt cả gói |
| 10 | Audit atomic | Tự động | Tự động | Log áp và rollback |
<!-- DOCX_P1224 -->
Workflow: Duyệt cả gói một lần, áp atomic tại effective date.
<!-- DOCX_P1225 -->
Ràng buộc chính: Atomic tất cả dimension, consistency phải pass, rollback khi lỗi, salary và contract liên kết rõ, audit đầy đủ.
<!-- DOCX_P1226 -->
### Approval và correction và versioning
<!-- DOCX_P1227 -->
Giải thích: Duyệt history row theo workflow và approver từng loại, và sửa bản ghi đã có payroll và workflow lịch sử bằng correction và version chứ không ghi đè im lặng. Use case giữ ledger tin cậy. Giá trị là history immutable, correction minh bạch, backdated có exception và delta.
<!-- DOCX_P1228 -->
Mô tả
<!-- DOCX_P1229 -->
Actor: HR Staff, HR Manager, Line Manager
<!-- DOCX_P1230 -->
Trigger: Row draft cần duyệt, row effective phát hiện sai cần correction.
<!-- DOCX_P1231 -->
Điều kiện trước: Row đủ decision nếu bắt buộc, approver theo event và company và value đã rõ, payroll liên quan đã rõ locked hay mở.
<!-- DOCX_P1232 -->
Luồng chính:
<!-- DOCX_P1233 -->
HR Staff submit row draft sang pending.
<!-- DOCX_P1234 -->
Approver theo loại duyệt như manager xác nhận, HR Manager duyệt, GM duyệt cấp cao.
<!-- DOCX_P1235 -->
Hệ thống chuyển sang effective hoặc future theo effective date.
<!-- DOCX_P1236 -->
Khi cần correction, HR Staff tạo correction từ row cũ với lý do và evidence.
<!-- DOCX_P1237 -->
HR Manager duyệt correction.
<!-- DOCX_P1238 -->
Hệ thống tạo replacement version mới, giữ bản cũ, link correction.
<!-- DOCX_P1239 -->
Nếu backdated sau timesheet và payroll lock thì tạo delta và correction ledger và exception approval.
<!-- DOCX_P1240 -->
Hệ thống ghi audit và thông báo downstream.
<!-- DOCX_P1241 -->
Điều kiện sau: Row duyệt đúng người, correction versioned, bản cũ còn truy vết, delta rõ.
<!-- DOCX_P1242 -->
Ngoại lệ: Reject thì trả về draft có lý do. Backdated vượt phạm vi thì chặn. Correction không evidence thì chặn.
<!-- DOCX_P1243 -->
Ghi chú — cần khách hàng xác nhận: loại status change đầy đủ và workflow và approver cho từng loại là gì, có cho sửa history đã được payroll và workflow dùng không và correction và version và backdated impact xử lý ra sao, history là event ledger immutable hay snapshot row có thể sửa và correction phải tạo reversal và replacement version hay update trực tiếp.
<!-- DOCX_P1244 -->
Fields — Màn hình duyệt và correction:
<!-- DOCX_TABLE_071 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Row cần duyệt | Reference | Hiển thị | Link row |
| 2 | Approver chain | List | Tự động | Theo event và company và value |
| 3 | Quyết định duyệt | Dropdown | Có | Duyệt, reject, yêu cầu bổ sung |
| 4 | Lý do reject | Text | Khi reject | Bắt buộc |
| 5 | Correction từ bản cũ | Reference | Khi correction | Link bản cũ |
| 6 | Lý do correction | Text | Khi correction | Bắt buộc |
| 7 | Evidence correction | File | Khi correction | Bằng chứng |
| 8 | Exception approval | Reference | Khi backdated lock | Người duyệt exception |
| 9 | Delta ledger | Tiền tệ và ngày | Khi backdated | Chênh lệch và kỳ trả |
| 10 | Version mới | Số | Tự động | Replacement version |
| 11 | Audit | Tự động | Tự động | Duyệt và correction |
| 12 | Thông báo | List | Tự động | Downstream liên quan |
<!-- DOCX_P1245 -->
Workflow: Duyệt theo chain event, correction cần HR Manager duyệt, backdated lock cần exception.
<!-- DOCX_P1246 -->
Ràng buộc chính: Approver theo loại, reject có lý do, correction versioned không ghi đè, backdated có delta và ledger, audit đầy đủ.
<!-- DOCX_P1247 -->
### Timeline và report
<!-- DOCX_P1248 -->
Giải thích: Xem timeline work history của employee và báo cáo tái dựng state tại bất kỳ as-of date nào kèm source event. Use case phục vụ HR, kiểm toán, manager ra quyết định. Giá trị là một timeline kể hết transfer và promotion, export và audit và retention rõ ràng.
<!-- DOCX_P1249 -->
Mô tả
<!-- DOCX_P1250 -->
Actor: HR Staff, HR Manager, kiểm toán
<!-- DOCX_P1251 -->
Trigger: Cần xem quá trình, cần báo cáo as-of, cần export.
<!-- DOCX_P1252 -->
Điều kiện trước: History rows đầy đủ, người xem có quyền, as-of date hợp lệ.
<!-- DOCX_P1253 -->
Luồng chính:
<!-- DOCX_P1254 -->
Người dùng mở timeline của employee.
<!-- DOCX_P1255 -->
Hệ thống tải rows sắp xếp theo effective date.
<!-- DOCX_P1256 -->
Hệ thống vẽ timeline from và to từng đoạn.
<!-- DOCX_P1257 -->
Người dùng chọn as-of date để tái dựng state.
<!-- DOCX_P1258 -->
Hệ thống hiển thị state tại as-of kèm source event giải thích.
<!-- DOCX_P1259 -->
Người dùng lọc theo event và company và period để báo cáo.
<!-- DOCX_P1260 -->
Người dùng export Excel và PDF có audit.
<!-- DOCX_P1261 -->
Hệ thống áp retention cho history và attachment.
<!-- DOCX_P1262 -->
Điều kiện sau: Timeline đúng, as-of tái dựng được, báo cáo sẵn sàng.
<!-- DOCX_P1263 -->
Ngoại lệ: Gap thì đánh dấu. Row thiếu decision bắt buộc thì cảnh báo. Export lớn thì job.
<!-- DOCX_P1264 -->
Ghi chú — cần khách hàng xác nhận: report phải tái dựng employee state tại bất kỳ as-of date nào và giải thích source event nào, export và audit và retention yêu cầu gì, notification và document nào sinh cho employee và old và new manager và HR và payroll và IT và finance và nếu effective date đổi thì revision và recall ra sao.
<!-- DOCX_P1265 -->
Fields — Màn hình timeline và report:
<!-- DOCX_TABLE_072 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Employee | Reference | Hiển thị | Người được xem |
| 2 | Timeline | Timeline | Hiển thị | Các row theo thời gian |
| 3 | As-of date | Ngày | Tùy chọn | Ngày tái dựng |
| 4 | State at as-of | Hiển thị | Tự động | State và source event |
| 5 | Filter event | Dropdown | Tùy chọn | Loại event |
| 6 | Filter period | Từ ngày đến ngày | Tùy chọn | Khoảng thời gian |
| 7 | Export | Nút | Tùy chọn | Excel và PDF |
| 8 | Audit xem | Tự động | Tự động | Với nhạy cảm |
| 9 | Retention | Ngày | Tự động | Hạn lưu |
| 10 | Gap marker | Hiển thị | Tự động | Khoảng trống |
<!-- DOCX_P1266 -->
Workflow: Không duyệt, chỉ xem và báo cáo.
<!-- DOCX_P1267 -->
Ràng buộc chính: Tái dựng as-of có source, gap hiển thị, export audit, retention phải chốt.
<!-- DOCX_P1268 -->
### Tra cứu Post Category mapping
<!-- DOCX_P1269 -->
Giải thích: Tra cứu mapping khi user chọn job level và post title thì hệ thống load post category, gồm leave level, job code, nature. Use case bảo đảm chọn đúng category và title. Giá trị là mapping chuẩn duy nhất, không chọn lệch gây sai leave và payroll.
<!-- DOCX_P1270 -->
Mô tả
<!-- DOCX_P1271 -->
Actor: HR Staff
<!-- DOCX_P1272 -->
Trigger: Nhập to cho row cần chọn post title và job level.
<!-- DOCX_P1273 -->
Điều kiện trước: Mapping post category và post title và job level và code đã cấu hình, người dùng có quyền.
<!-- DOCX_P1274 -->
Luồng chính:
<!-- DOCX_P1275 -->
Người dùng chọn job level và post title dự kiến.
<!-- DOCX_P1276 -->
Hệ thống load post category tương ứng.
<!-- DOCX_P1277 -->
Hệ thống điền leave level và job code và nature gợi ý.
<!-- DOCX_P1278 -->
Người dùng kiểm tra và xác nhận hoặc chọn mapping khác được phép.
<!-- DOCX_P1279 -->
Hệ thống validate mapping chuẩn.
<!-- DOCX_P1280 -->
Hệ thống lưu mapping vào row.
<!-- DOCX_P1281 -->
Hệ thống ghi audit mapping.
<!-- DOCX_P1282 -->
Báo cáo dùng mapping này cho leave và payroll.
<!-- DOCX_P1283 -->
Điều kiện sau: Mapping đúng chuẩn, row sẵn sàng duyệt.
<!-- DOCX_P1284 -->
Ngoại lệ: Mapping thiếu thì chặn và yêu cầu HR Administrator bổ sung. Chọn lệch chuẩn thì cảnh báo. Mapping đổi version thì row cũ giữ version cũ.
<!-- DOCX_P1285 -->
Ghi chú — cần khách hàng xác nhận: leave level và post category và post title và job level và code mapping chuẩn là gì, hệ thống load post category khi user chọn job level và post title theo rule nào.
<!-- DOCX_P1286 -->
Fields — Tra cứu mapping:
<!-- DOCX_TABLE_073 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Job Level | Dropdown | Có | Cấp job |
| 2 | Post Title | Dropdown | Có | Chức danh |
| 3 | Post Category load | Dropdown | Tự động | Category tương ứng |
| 4 | Leave Level | Dropdown | Tự động | Mức leave |
| 5 | Job Code | Chuỗi | Tự động | Mã job |
| 6 | Nature gợi ý | Dropdown | Tự động | Nature tương ứng |
| 7 | Mapping version | Hiển thị | Tự động | Version mapping dùng |
| 8 | Override | Checkbox | Theo quyền | Chọn khác chuẩn có duyệt |
| 9 | Lý do override | Text | Khi override | Bắt buộc |
| 10 | Audit | Tự động | Tự động | Ai mapping khi nào |
<!-- DOCX_P1287 -->
Workflow: Chọn tự động, override cần HR Manager duyệt.
<!-- DOCX_P1288 -->
Ràng buộc chính: Ràng buộc nghiệp vụ tự động tải Post Category (Job Level to Post Category Mapping):
<!-- DOCX_P1290 -->
Khi người dùng chọn Cấp bậc công việc (Job Level) trên giao diện điều chuyển/bổ nhiệm, hệ thống tự động lọc và tải danh mục Nhóm chức danh (Post Category) tương ứng với Job Level đó (System will load Post Category when user chooses Job level).
<!-- DOCX_P1291 -->
Hệ thống tự động gán ngầm định Mức nghỉ phép (Leave Level) và gợi ý Tính chất làm việc (Nature of Employment: Onshore/Offshore) gắn liền với Post Category đã chọn để đảm bảo tính đồng bộ dữ liệu với chính sách phép (M04) và bảng lương (M05).
<!-- DOCX_P1292 -->
### Xử lý future-dated
<!-- DOCX_P1293 -->
Giải thích: Quản lý event effective trong tương lai như bổ nhiệm tháng sau, transfer quý tới, cho edit và cancel tới trước effective date. Use case giúp lên kế hoạch nhân sự. Giá trị là future không đổi current vội, request đang chạy và downstream provisioning đã tạo được re-evaluate và reverse có kiểm soát.
<!-- DOCX_P1294 -->
Mô tả
<!-- DOCX_P1295 -->
Actor: HR Staff, HR Manager
<!-- DOCX_P1296 -->
Trigger: Có quyết định hiệu lực tương lai cần nhập trước.
<!-- DOCX_P1297 -->
Điều kiện trước: Effective tương lai hợp lệ, decision đã ký nếu cần, người dùng có quyền tạo future.
<!-- DOCX_P1298 -->
Luồng chính:
<!-- DOCX_P1299 -->
HR Staff tạo row với effective tương lai.
<!-- DOCX_P1300 -->
Hệ thống duyệt và chuyển sang future, chưa đổi current.
<!-- DOCX_P1301 -->
Hệ thống hiển thị banner future trên employee và OU đích.
<!-- DOCX_P1302 -->
Tới trước effective, HR được edit và cancel future.
<!-- DOCX_P1303 -->
Nếu effective đổi thì tạo revision và recall notification cũ.
<!-- DOCX_P1304 -->
Request đang chạy tới effective thì re-evaluate routing.
<!-- DOCX_P1305 -->
Downstream provisioning đã tạo thì reverse hoặc cập nhật.
<!-- DOCX_P1306 -->
Tại effective date, hệ thống tự áp thành effective và cập nhật current.
<!-- DOCX_P1307 -->
Điều kiện sau: Future quản lý rõ, current chỉ đổi đúng ngày, revision có audit.
<!-- DOCX_P1308 -->
Ngoại lệ: Cancel sau khi đã provision thì cần reverse checklist. Effective đổi nhiều lần thì giữ revision history. Tới effective mà decision chưa ký thì chặn áp.
<!-- DOCX_P1309 -->
Ghi chú — cần khách hàng xác nhận: future-dated event được edit và cancel đến lúc nào, request đang chạy và downstream provisioning đã tạo phải re-evaluate và reverse ra sao, nếu effective date đổi thì revision và recall thế nào.
<!-- DOCX_P1310 -->
Fields — Quản lý future:
<!-- DOCX_TABLE_074 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Effective tương lai | Ngày | Có | Ngày hiệu lực tới |
| 2 | Trạng thái future | Enum | Tự động | Future đã duyệt |
| 3 | Banner future | Hiển thị | Tự động | Cảnh báo trên employee |
| 4 | Edit future | Nút | Theo quyền | Sửa tới trước effective |
| 5 | Cancel future | Nút | Theo quyền | Hủy tới trước effective |
| 6 | Revision | Số | Tự động | Mỗi lần đổi effective |
| 7 | Recall notification | Tự động | Tự động | Thu hồi thông báo cũ |
| 8 | Provisioning link | List | Tự động | Provisioning đã tạo |
| 9 | Reverse checklist | Checklist | Khi cancel | Thu hồi provisioning |
| 10 | Auto apply | Tự động | Tự động | Áp tại effective date |
<!-- DOCX_P1311 -->
Workflow: Duyệt future như thường, edit và cancel tới trước effective không cần duyệt lại nặng, đổi effective cần duyệt.
<!-- DOCX_P1312 -->
Ràng buộc chính: Future không đổi current vội, edit và cancel có hạn, đổi effective là revision, provisioning reverse có checklist, auto apply đúng ngày.
<!-- DOCX_P1313 -->
### Overlap check
<!-- DOCX_P1314 -->
Giải thích: Kiểm tra history periods không overlap trong cùng dimension nếu chỉ có một assignment chính, và khi nhiều event cùng effective date hoặc period overlap thì block, merge hay cho HR quyết định precedence. Use case giữ current duy nhất. Giá trị là không ambiguity, không lấy ngẫu nhiên.
<!-- DOCX_P1315 -->
Mô tả
<!-- DOCX_P1316 -->
Actor: Hệ thống, HR Staff, HR Manager
<!-- DOCX_P1317 -->
Trigger: Tạo và duyệt row, job quét định kỳ.
<!-- DOCX_P1318 -->
Điều kiện trước: Rule overlap và precedence đã cấu hình, rows hiện tại đầy đủ.
<!-- DOCX_P1319 -->
Luồng chính:
<!-- DOCX_P1320 -->
Hệ thống kiểm tra overlap khi tạo và khi duyệt và theo job.
<!-- DOCX_P1321 -->
Hệ thống liệt kê rows overlap cùng dimension và cùng period.
<!-- DOCX_P1322 -->
Hệ thống gợi ý block hoặc merge hoặc precedence.
<!-- DOCX_P1323 -->
HR Manager xem so sánh và quyết định precedence.
<!-- DOCX_P1324 -->
Hệ thống áp precedence, cập nhật current theo thứ tự thắng.
<!-- DOCX_P1325 -->
Hệ thống ghi audit quyết định.
<!-- DOCX_P1326 -->
Downstream nhận snapshot theo precedence.
<!-- DOCX_P1327 -->
Job theo dõi overlap tồn đọng.
<!-- DOCX_P1328 -->
Điều kiện sau: Không còn overlap sai, precedence rõ, audit đầy đủ.
<!-- DOCX_P1329 -->
Ngoại lệ: Concurrent assignment hợp lệ thì cho overlap có đánh dấu primary. Overlap do backdated thì cần exception. Không quyết được thì escalate.
<!-- DOCX_P1330 -->
Ghi chú — cần khách hàng xác nhận: nếu nhiều event cùng effective date hoặc effective period overlap thì hệ thống áp dụng thứ tự nào, block hay merge hay cho HR quyết định precedence, transfer nội bộ và cross-company khác nhau thế nào về employee ID và contract và leave balance và seniority và tax và YTD và cost center và access.
<!-- DOCX_P1331 -->
Fields — Màn hình overlap:
<!-- DOCX_TABLE_075 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Rows overlap | List | Hiển thị | Các row chồng lấn |
| 2 | Dimension | Hiển thị | Hiển thị | Dimension bị overlap |
| 3 | Period | Từ ngày đến ngày | Hiển thị | Khoảng chồng |
| 4 | Đề xuất | Dropdown | Tự động | Block, merge, precedence |
| 5 | So sánh | Hiển thị | Hiển thị | Side by side |
| 6 | Precedence quyết | Dropdown | Có | Row thắng |
| 7 | Lý do | Text | Có | Bắt buộc |
| 8 | Người quyết | Reference | Tự động | HR Manager |
| 9 | Snapshot sau precedence | Hiển thị | Tự động | Current sau quyết |
| 10 | Audit | Tự động | Tự động | Quyết định overlap |
<!-- DOCX_P1332 -->
Workflow: Phát hiện tự động, HR Manager quyết precedence.
<!-- DOCX_P1333 -->
Ràng buộc chính: Cùng dimension chính không overlap, concurrent hợp lệ phải đánh dấu primary, precedence rõ và audit, downstream theo precedence.
<!-- DOCX_P1334 -->
## Business Rules
<!-- DOCX_TABLE_076 -->
| Rule | Chi tiết |
| --- | --- |
| Tên nghiệp vụ | Chốt có tách external work experience và internal history không, tên cuối cùng là gì |
| Event taxonomy | Transfer, promotion, demotion, temporary, acting, secondment, grade và manager và cost-center change rõ, event nào tạo employment mới rõ |
| Mandatory theo event | Mỗi event có proposed và effective và end date, old và new, reason, source, document, approver, field bắt buộc theo type |
| Atomic | Nhiều dimension một transaction phải atomic, áp cùng effective date |
| Decision bắt buộc | Khi nào is decision bắt buộc rõ, number và signatory và attachment validate chặt |
| Mapping chuẩn | Leave level, post category, post title, job level và code mapping duy nhất, load tự động |
| Approval chain | Workflow và approval chain thay đổi theo event và company và value, employee acknowledge khi cần |
| Immutable ledger | History là ledger immutable, correction tạo reversal và replacement version, không update trực tiếp |
| Backdated | Backdated sau timesheet và payroll lock trong phạm vi cho phép, cần exception, delta payroll, correction ledger |
| Future | Future được edit và cancel tới trước effective, đổi effective là revision, provisioning reverse có checklist |
| Overlap | Cùng dimension chính không overlap, nhiều event cùng date có precedence, block hay merge phải chốt |
| Cross-company | Transfer nội bộ và cross-company khác về ID, contract, leave, seniority, tax YTD, cost, access phải chốt |
| Temporary và acting | Temporary và acting có end date bắt buộc, acting allowance, routing tạm, hết hạn tự revert field phải chốt |
| Secondment | Secondment và rotation giữ home và host, calendar và timesheet và travel và approval và payroll owner phải chốt |
| Notification | Sinh cho employee, old và new manager, HR, payroll, IT, finance, đổi effective thì revision và recall |
| As-of | Tái dựng state tại as-of có source event, export và audit và retention phải chốt |
| Golden cases | Chain transfer sang promotion, overlapping future, acting expiry, cross-company move, backdate sau payroll, cancel đã provision phải có expected state |
<!-- DOCX_P1335 -->
Ghi chú — cần khách hàng xác nhận: temporary và acting assignment có end date bắt buộc và acting allowance và approver và routing tạm thời không, khi hết hạn hệ thống tự revert field nào.
<!-- DOCX_P1336 -->
Ghi chú — cần khách hàng xác nhận: secondment và rotation giữ home company và position và host company và cost owner ra sao, calendar và timesheet và travel và approval và payroll do bên nào sở hữu.
<!-- DOCX_P1337 -->
Ghi chú — cần khách hàng xác nhận: golden cases gồm chain transfer sang promotion và overlapping future events và acting expiry và cross-company move và backdate sau payroll và cancel event đã provision phải cho expected state nào.
<!-- DOCX_P1338 -->
## Email Notifications
<!-- DOCX_TABLE_077 -->
| Sự kiện | To | CC |
| --- | --- | --- |
| Tạo row mới | HR Manager duyệt | HR tạo |
| Duyệt và áp effective | Employee, manager mới | HR, payroll, IT, finance |
| Reject và bổ sung | HR tạo | Employee nếu cần |
| Correction duyệt | HR, payroll nếu backdated | HR Manager |
| Future sắp tới effective | HR phụ trách, manager mới | Employee |
| Future bị cancel và đổi date | Các bên đã notified | HR Manager |
| Overlap cần precedence | HR Manager | HR tạo |
| Backdated exception | Người duyệt exception | HR, payroll |
<!-- DOCX_P1339 -->
## Báo cáo
<!-- DOCX_TABLE_078 -->
| STT | Báo cáo | Người xem | Nội dung |
| --- | --- | --- | --- |
| 1 | Timeline theo employee | HR, manager | From và to, effective, decision, version |
| 2 | Transfer và promotion kỳ | HR Manager | Theo company và period và event |
| 3 | As-of state | HR, kiểm toán | State tại ngày kèm source event |
| 4 | Overlap tồn đọng | HR Manager | Rows overlap chưa resolve |
| 5 | Future sắp effective | HR | Future 30 ngày tới |
<!-- DOCX_P1340 -->
## Settings
<!-- DOCX_TABLE_079 -->
| STT | Chức năng | Người thao tác | Mô tả |
| --- | --- | --- | --- |
| 1 | Event catalog | HR Administrator | Event taxonomy, mandatory, approver |
| 2 | Decision rule | HR Manager | Khi bắt buộc, number rule, thẩm quyền ký |
| 3 | Mapping catalog | HR Administrator | Post category, title, job level, code, leave level |
| 4 | Overlap và precedence | HR Manager | Rule block, merge, precedence |
| 5 | Future và backdated policy | HR Manager | Hạn edit và cancel, exception, delta |
<!-- DOCX_P1341 -->
## Phụ thuộc
<!-- DOCX_P1342 -->
Phụ thuộc employee profile và OU assignment và reporting line.
<!-- DOCX_P1343 -->
Phụ thuộc approval và notification và attachment.
<!-- DOCX_P1344 -->
Cung cấp history cho payroll và timesheet và kiểm toán và migration.
<!-- DOCX_P1345 -->
Liên quan salary adjustment và contract amendment khi promotion và transfer.
<!-- DOCX_P1346 -->
Migration cần giữ effective history và decision file và legacy IDs.
<!-- DOCX_P1347 -->
# M02.06 — Trình độ, Performance và Ethics
<!-- DOCX_P1348 -->
## Mục đích
<!-- DOCX_P1349 -->
Sub-module M02.06 — Trình độ, Performance và Ethics: Quản lý bằng cấp, chứng chỉ an toàn chuyên môn; thiết lập mục tiêu và đánh giá hiệu suất định kỳ (Annual KPI, Mid-year & Year-end Review); xem kết quả xếp loại và lịch sử đánh giá (Overall Rating); lập kế hoạch cải thiện hiệu suất (PIP) và đề xuất thăng chức; ghi nhận vi phạm và lưu trữ quyết định kỷ luật (Disciplinary Record).
<!-- DOCX_P1350 -->
## Actors
<!-- DOCX_P1351 -->
Nhân viên, Line Manager, Ban Giám đốc (GM, DGM), HR (Staff, Manager) và Phân hệ Lương (Payroll) — xem Mục 2.1.
<!-- DOCX_P1352 -->
## Sơ đồ
<!-- DOCX_P1353 -->
![Embedded DOCX image image6.png](assets-v2/image6.png)
<!-- DOCX_P1354 -->
Trình độ Performance Ethics
<!-- DOCX_P1355 -->
## Use Cases
<!-- DOCX_P1356 -->
6 use case dưới đây quy về màn hình qualification, performance, ethics:
<!-- DOCX_TABLE_080 -->
| Use cases | Màn hình và UI |
| --- | --- |
| Qualification records và expiry, Career placeholder. | Màn hình qualification |
| Annual KPI & Performance Review | Form KPI và review |
| Overall Rating & Performance History | Form competency, màn hình rating history |
| IP & Promotion Recommendation | Form PIP, form promotion recommendation |
| Violation History & Disciplinary Statistics | Xem Lịch sử Vi phạm & Báo cáo Thống kê Kỷ luật |
<!-- DOCX_P1357 -->
Trạng thái và phân quyền
<!-- DOCX_TABLE_081 -->
| Trạng thái | Ý nghĩa | Ai chuyển | Ghi chú |
| --- | --- | --- | --- |
| Draft qualification | Vừa khai chưa verify | Employee | Chờ evidence |
| Verified qualification | Đã verifier duyệt | Verifier | Dùng cho bổ nhiệm |
| Expired qualification | Hết hạn | Hệ thống | Cần renewal |
| Goal setting | Đang set KPI | Employee và manager | Chưa review |
| Mid-year | Đang mid review | Reviewer | Có feedback giữa kỳ |
| Year-end | Đang final review | Reviewer | Chờ calibrate |
| Calibrated | Đã calibrate | Calibrator | Chờ final approve |
| Final rating | Đã final | Final approver | Snapshot sang bonus và promotion |
| PIP open và closed | PIP đang mở và đã đóng | Manager, HR | Có due date |
| Ethics open, investigating, closed | Case mở, điều tra, đóng | Committee | Confidential |
<!-- DOCX_P1358 -->
Phân quyền:
<!-- DOCX_P1359 -->
Qualification verifier riêng, employee không tự verify.
<!-- DOCX_P1360 -->
Performance visibility theo giai đoạn, chưa tới giai đoạn thì ẩn.
<!-- DOCX_P1361 -->
360 anonymous, chỉ tổng hợp, không lộ ai chấm ai.
<!-- DOCX_P1362 -->
Ethics giới hạn need-to-know, manager và employee và auditor thấy phần khác nhau, attachment encrypt và mask và legal hold.
<!-- DOCX_P1363 -->
Ghi chú — cần khách hàng xác nhận: career development bao gồm chức năng nào và có nằm trong MVP 2 tháng không, nếu ngoài MVP thì placeholder gồm gì và workshop khi nào.
<!-- DOCX_P1364 -->
Ghi chú — cần khách hàng xác nhận: business ethics case lifecycle và actor và confidentiality và legal retention và outcome taxonomy là gì, disciplinary và grievance và ethics declaration và conflict-of-interest là các workflow riêng nào.
<!-- DOCX_P1365 -->
### Qualification & License Records
<!-- DOCX_P1366 -->
Giải thích: Cho phép nhân viên hoặc cán bộ Nhân sự cập nhật hồ sơ trình độ học vấn, chứng chỉ chuyên môn, giấy phép hành nghề, chứng chỉ đào tạo, ngoại ngữ, tin học; đồng thời theo dõi thời hạn hiệu lực và nhắc hạn gia hạn chứng chỉ (đặc biệt các chứng chỉ an toàn phục vụ đi biển/giàn khoan như BOSIET, HUET, Offshore Medical).
<!-- DOCX_P1367 -->
Mô tả:
<!-- DOCX_P1368 -->
Actor: Nhân viên (tự khai), Cán bộ Nhân sự (HR Staff/Admin).
<!-- DOCX_P1369 -->
Trigger: Nhân viên được tuyển dụng mới, hoàn thành khóa học/chứng chỉ mới, hoặc chứng chỉ chuyên môn sắp hết hạn.
<!-- DOCX_P1370 -->
Điều kiện trước: Hồ sơ nhân viên đã tồn tại trên hệ thống; danh mục phân loại chứng chỉ đã được thiết lập.
<!-- DOCX_P1371 -->
Luồng chính:
<!-- DOCX_P1372 -->
Người dùng mở tab Trình độ & Bằng cấp (Qualifications) trên hồ sơ nhân viên và chọn "Thêm mới".
<!-- DOCX_P1373 -->
Chọn Loại trình độ: Bằng cấp học vấn (Education), Chứng chỉ chuyên môn (Certification), Giấy phép hành nghề (Professional License), Chứng chỉ đào tạo (Training Certificate), Trình độ Ngoại ngữ (Language), Kỹ năng Tin học (Computer Skill), Thành viên hiệp hội (Professional Membership).
<!-- DOCX_P1374 -->
Nhập tên bằng cấp/chứng chỉ, đơn vị cấp (Issuer), chuyên ngành/lĩnh vực (Field), xếp loại/cấp độ (Level), ngày cấp (Issue Date), ngày hết hạn (Expiry Date — nếu có).
<!-- DOCX_P1375 -->
Tải lên tệp đính kèm bản quét (Scan/PDF) bằng cấp/chứng chỉ làm bằng chứng.
<!-- DOCX_P1376 -->
Bấm "Lưu" → Bản ghi chuyển sang trạng thái Active (hoặc Pending Verify nếu cấu hình duyệt hồ sơ).
<!-- DOCX_P1377 -->
Nếu chứng chỉ có thời hạn (Expiry Date), hệ thống tự động thiết lập lịch nhắc hạn trước 60 ngày, 30 ngày và 7 ngày tới nhân viên và HR phụ trách.
<!-- DOCX_P1378 -->
Điều kiện sau: Bản ghi bằng cấp/chứng chỉ được lưu vết vào hồ sơ nhân viên; tệp chứng chỉ được lưu trữ an toàn; hệ thống kích hoạt cảnh báo khi chứng chỉ hết hạn.
<!-- DOCX_P1379 -->
Ngoại lệ: Ngày hết hạn nhỏ hơn ngày cấp → Hệ thống chặn lưu và thông báo lỗi logic thời gian.
<!-- DOCX_P1380 -->
Ghi chú — cần khách hàng xác nhận: schema cho education và certification và license và language và skill và membership và proof và expiry reminder là gì, catalog gồm type và issuer và level và field và issue và expiry date và mandatory-by-position nào và ai quản trị catalog và effective version.
<!-- DOCX_P1381 -->
Ghi chú — cần khách hàng xác nhận: employee tự khai qualification và certificate cần evidence gì, verifier nào approve và xử lý duplicate và fraud và expired và nhắc renewal ra sao.
<!-- DOCX_P1382 -->
Fields — Form qualification:
<!-- DOCX_TABLE_082 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Employee | Reference | Hiển thị | Người sở hữu |
| 2 | Type | Dropdown | Có | Education, certification, license, training, language, computer, membership |
| 3 | Tên qualification | Chuỗi | Có | Tên bằng và chứng chỉ |
| 4 | Issuer | Chuỗi | Có | Đơn vị cấp |
| 5 | Level | Dropdown | Theo loại | Cấp độ |
| 6 | Field | Chuỗi | Theo loại | Chuyên ngành |
| 7 | Issue Date | Ngày | Có | Ngày cấp |
| 8 | Expiry Date | Ngày | Theo loại | Ngày hết hạn |
| 9 | Evidence | File | Có | Bằng scan |
| 10 | Mandatory-by-position | Hiển thị | Tự động | Bắt buộc cho position nào |
| 11 | Verifier | Reference | Tự động | Người verify |
| 12 | Quyết định verify | Dropdown | Có | Duyệt, bổ sung, reject |
| 13 | Reminder renewal | Ngày | Tự động | Nhắc trước expiry |
| 14 | Trạng thái | Enum | Tự động | Draft, verified, expired, rejected |
<!-- DOCX_P1383 -->
Workflow: Employee khai -> verifier duyệt ->hệ thống nhắc renewal.
<!-- DOCX_P1384 -->
Ràng buộc chính: Chứng chỉ hết hạn sẽ tự động chuyển trạng thái sang Expired và kích hoạt cảnh báo vi phạm điều kiện an toàn khi nhân viên được chỉ định đi làm việc ngoài giàn khoan (Offshore).
<!-- DOCX_P1385 -->
### Thiết lập Mục tiêu & Đánh giá Hiệu suất Định kỳ (Annual KPI & Performance Review)
<!-- DOCX_P1386 -->
Giải thích: Cho phép thiết lập bảng mục tiêu KPI hằng năm và thực hiện đánh giá hiệu suất định kỳ theo 2 đợt (Sơ kết giữa năm — Mid-year Review và Đánh giá cuối năm — Year-end Review), kết hợp đánh giá năng lực & hành vi cơ bản (Competency & Behavior).
<!-- DOCX_P1387 -->
Mô tả:
<!-- DOCX_P1388 -->
Actor: Nhân viên (Self-review), Trưởng phòng / Quản lý trực tiếp (Line Manager).
<!-- DOCX_P1389 -->
Trigger: Đầu năm tài chính (Mở kỳ giao chỉ tiêu KPI) hoặc đến kỳ đánh giá giữa năm / cuối năm do HR thông báo.
<!-- DOCX_P1390 -->
Điều kiện trước: Nhân viên đang ở trạng thái công tác chính thức (Active); Quản lý trực tiếp đã được định danh trên hệ thống.
<!-- DOCX_P1391 -->
Luồng chính:
<!-- DOCX_P1392 -->
Thiết lập KPI đầu năm: Nhân viên và Line Manager cùng tạo danh sách các mục tiêu KPI (Tên mục tiêu, Tỷ trọng %, Chỉ tiêu giao). Hệ thống kiểm tra tổng tỷ trọng các mục tiêu phải bằng 100%. Line Manager bấm "Xác nhận KPI".
<!-- DOCX_P1393 -->
Đánh giá giữa kỳ (Mid-year Review): Đến kỳ giữa năm, Nhân viên mở form tự chấm tiến độ thực hiện (Self-score) kèm giải trình sơ bộ. Line Manager nhập điểm đánh giá (Manager-score) và ghi nhận xét điều chỉnh định hướng cho 6 tháng cuối năm.
<!-- DOCX_P1394 -->
Đánh giá cuối năm (Year-end Review):
<!-- DOCX_P1395 -->
Nhân viên tự chấm điểm hoàn thành KPI cả năm và tự đánh giá các tiêu chí Năng lực & Hành vi (thang điểm 1–5).
<!-- DOCX_P1396 -->
Đơn chuyển đến Line Manager. Line Manager chấm điểm chính thức cho từng mục tiêu KPI và từng tiêu chí Hành vi/Năng lực, kèm nhận xét tổng quan.
<!-- DOCX_P1397 -->
Line Manager bấm "Hoàn tất đánh giá" → Hệ thống tính toán điểm trung bình có trọng số và đề xuất mức xếp loại tổng hợp.
<!-- DOCX_P1398 -->
Điều kiện sau: Phiếu đánh giá hoàn tất và lưu vết vào kỳ đánh giá; điểm số sẵn sàng chuyển sang bước chốt xếp loại tổng quan.
<!-- DOCX_P1399 -->
Ngoại lệ: Tổng tỷ trọng KPI khác 100% → Hệ thống chặn xác nhận và cảnh báo đỏ.
<!-- DOCX_P1400 -->
Ghi chú — cần khách hàng xác nhận: performance cycle theo company và employee group nào, goal-setting và mid-year và final review và calibration và acknowledgement có state và deadline nào, goal và KPI source và weight và target và unit và formula được version thế nào và tổng weight validation và thay goal giữa cycle và proration join và transfer ra sao.
<!-- DOCX_P1401 -->
Fields — Form annual KPI:
<!-- DOCX_TABLE_083 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Cycle | Dropdown | Có | Năm và nhóm áp dụng |
| 2 | Employee | Reference | Hiển thị | Người được set |
| 3 | Goal name | Chuỗi | Có | Tên mục tiêu |
| 4 | Source | Dropdown | Có | JD, company target, manager giao |
| 5 | Weight | Số | Có | Tỉ trọng, tổng 100 |
| 6 | Target | Số và Text | Có | Mục tiêu đo được |
| 7 | Unit | Chuỗi | Có | Đơn vị đo |
| 8 | Formula | Text | Có | Công thức tính |
| 9 | Due date | Ngày | Có | Hạn hoàn thành |
| 10 | Version | Số | Tự động | Version goals |
| 11 | Người set | Reference | Tự động | Employee và manager |
| 12 | Người duyệt goals | Reference | Có | Manager duyệt |
| 13 | Proration | Số | Khi join và transfer | Tỉ lệ tính theo thời gian |
| 14 | Change log | Tự động | Tự động | Thay goal giữa cycle |
<!-- DOCX_P1402 -->
Workflow: Line Manager đánh giá → HR Manager rà soát và chốt kết quả (Finalize).
<!-- DOCX_P1403 -->
Ràng buộc chính: Sau khi HR chốt kết quả năm, điểm số và mức xếp loại không thể chỉnh sửa trực tiếp trên giao diện.
<!-- DOCX_P1404 -->
### Xem Xếp loại & Lịch sử Đánh giá Hiệu suất (Overall Rating & Performance History)
<!-- DOCX_P1405 -->
Giải thích: Tổng hợp kết quả đánh giá cuối năm thành mức xếp hạng chung (Overall Rating) của nhân viên và lưu trữ vào sổ cái lịch sử đánh giá hằng năm (Performance History) phục vụ xét thưởng hiệu suất và tăng lương định kỳ.
<!-- DOCX_P1406 -->
Mô tả:
<!-- DOCX_P1407 -->
Actor: Nhân viên (xem của mình), Line Manager (xem cấp dưới), HR Staff/Manager (xem toàn công ty).
<!-- DOCX_P1408 -->
Trigger: Sau khi phiếu đánh giá cuối năm (Year-end Review) được Line Manager hoàn tất và HR xác nhận.
<!-- DOCX_P1409 -->
Điều kiện trước: Phiếu đánh giá của năm đã hoàn thành đầy đủ điểm số.
<!-- DOCX_P1410 -->
Luồng chính:
<!-- DOCX_P1411 -->
Hệ thống tự động tính điểm trung bình quy đổi từ điểm KPI và điểm Hành vi theo công thức cấu hình.
<!-- DOCX_P1412 -->
Căn cứ trên thang xếp loại (Rating Scale), hệ thống gán mức xếp hạng tổng hợp tương ứng: Loại A (Xuất sắc), Loại B (Tốt), Loại C (Đạt yêu cầu), Loại D (Cần cải thiện), Loại E (Không đạt).
<!-- DOCX_P1413 -->
HR Manager rà soát bảng xếp hạng toàn công ty và bấm "Chốt kết quả năm (Finalize Rating)".
<!-- DOCX_P1414 -->
Kết quả chính thức được ghi nhận vào tab Lịch sử Đánh giá (Performance History) trên hồ sơ cá nhân của nhân viên.
<!-- DOCX_P1415 -->
Hệ thống gửi thông báo kết quả chính thức cho nhân viên.
<!-- DOCX_P1416 -->
Dữ liệu xếp loại chính thức này được xuất thành bản chụp (Snapshot) sẵn sàng cung cấp sang Phân hệ Lương (M05) để phục vụ tính toán Thưởng hiệu suất (Performance Bonus) theo loại A/B/C/D/E.
<!-- DOCX_P1417 -->
Điều kiện sau: Kết quả xếp loại trở thành bất biến (Read-only); lịch sử nhiều năm hiển thị trực quan dưới dạng biểu đồ/danh sách.
<!-- DOCX_P1418 -->
Ngoại lệ: Có điều chỉnh xếp loại đặc biệt từ Ban Giám đốc → HR Manager thực hiện cập nhật kèm ghi chú lý do bắt buộc và lưu vết kiểm toán (Audit Trail).
<!-- DOCX_P1419 -->
Ghi chú — cần khách hàng xác nhận: ai set KPI và self-review và review và calibrate và final approve, visibility theo giai đoạn thế nào, performance cycle và forms và sections và scoring và weights và rating scale là gì.
<!-- DOCX_P1420 -->
Fields — Form review:
<!-- DOCX_TABLE_084 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Cycle và phase | Hiển thị | Hiển thị | Mid hay year-end |
| 2 | Từng goal | Hiển thị | Hiển thị | Từ annual KPI |
| 3 | Self score | Số | Có | Tự chấm |
| 4 | Self evidence | File và Text | Có | Bằng chứng |
| 5 | Reviewer score | Số | Có | Manager chấm |
| 6 | Reviewer comment | Text | Có | Feedback |
| 7 | Mid rating | Số | Tự động | Điểm giữa kỳ |
| 8 | Final score | Số | Tự động | Điểm cuối kỳ |
| 9 | Visibility | Tự động | Tự động | Ẩn hiện theo giai đoạn |
| 10 | Deadline | Ngày | Tự động | Hạn từng phase |
| 11 | Người review | Reference | Tự động | Reviewer |
| 12 | Audit | Tự động | Tự động | Ai chấm khi nào |
<!-- DOCX_P1421 -->
Workflow: Line Manager đánh giá → HR Manager rà soát và chốt kết quả (Finalize).
<!-- DOCX_P1422 -->
Ràng buộc chính: Sau khi HR chốt kết quả năm, điểm số và mức xếp loại không thể chỉnh sửa trực tiếp trên giao diện.
<!-- DOCX_P1423 -->
### Lập Kế hoạch Cải thiện (PIP) & Đề xuất Thăng chức (PIP & Promotion Recommendation)
<!-- DOCX_P1424 -->
Giải thích: Cung cấp biểu mẫu quản trị dành cho Line Manager nhằm lập Kế hoạch Cải thiện Hiệu suất (Performance Improvement Plan — PIP) cho nhân viên có kết quả không đạt, hoặc lập Đề xuất Thăng chức (Promotion Recommendation) cho nhân sự có thành tích xuất sắc.
<!-- DOCX_P1425 -->
Mô tả:
<!-- DOCX_P1426 -->
Actor: Line Manager (người lập đề xuất), HR Manager (người rà soát), Ban Giám đốc (DGM/GM — phê duyệt thăng chức).
<!-- DOCX_P1427 -->
Trigger: Phát sinh sau kỳ đánh giá cuối năm (Nhân viên xếp loại D/E cần cải thiện hoặc xếp loại A xứng đáng thăng chức), hoặc theo nhu cầu điều động đột xuất.
<!-- DOCX_P1428 -->
Điều kiện trước: Nhân viên đã có kết quả đánh giá hiệu suất trên hệ thống.
<!-- DOCX_P1429 -->
Luồng chính đối với Kế hoạch Cải thiện (PIP):
<!-- DOCX_P1430 -->
Line Manager chọn nhân viên có hiệu suất kém → Chọn "Lập Kế hoạch Cải thiện (New PIP)".
<!-- DOCX_P1431 -->
Nhập các nội dung: Thiếu sót/Lỗ hổng hiệu suất (Performance Gaps), Mục tiêu cải thiện cụ thể, Biện pháp hỗ trợ/đào tạo, Thời hạn hoàn thành (thông thường 30, 60 hoặc 90 ngày).
<!-- DOCX_P1432 -->
Gửi phiếu cho HR Manager xác nhận và chuyển cho Nhân viên ký xác nhận cam kết.
<!-- DOCX_P1433 -->
Hết thời hạn, Line Manager vào cập nhật Kết luận PIP: Đạt (kết thúc PIP) hoặc Không đạt (chuyển sang xem xét điều chuyển hoặc xử lý chấm dứt hợp đồng).
<!-- DOCX_P1434 -->
Luồng chính đối với Đề xuất Thăng chức (Promotion Recommendation):
<!-- DOCX_P1435 -->
Line Manager chọn nhân viên xuất sắc → Chọn "Lập Đề xuất Thăng chức".
<!-- DOCX_P1436 -->
Chọn Vị trí/Cấp bậc đề xuất mới (To Position / Job Grade), nhập căn cứ thành tích và năng lực.
<!-- DOCX_P1437 -->
Bấm "Nộp phê duyệt" → Chuyển lên HR Manager kiểm tra biên chế/điều kiện và chuyển tiếp Ban Giám đốc (GM) phê duyệt.
<!-- DOCX_P1438 -->
Sau khi GM phê duyệt, hệ thống tự động thiết lập liên kết sẵn sàng để kích hoạt sự kiện Điều chuyển & Bổ nhiệm trong Sub-module Work History (M02.05).
<!-- DOCX_P1439 -->
Điều kiện sau: Hồ sơ PIP hoặc Đề xuất Thăng chức được lưu trữ có căn cứ rõ ràng, phục vụ ra quyết định nhân sự minh bạch.
<!-- DOCX_P1440 -->
Ghi chú — cần khách hàng xác nhận: rating scale và rounding và forced distribution hay calibration rule nào áp dụng, ai được override và phải lưu reason và before và after và approval nào, performance result nào được gửi sang bonus và promotion và salary và gửi draft hay final snapshot và cutoff nào và correction sau payroll xử lý thế nào.
<!-- DOCX_P1441 -->
Fields — Màn hình overall rating:
<!-- DOCX_TABLE_085 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | KPI score | Số | Tự động | Từ annual KPI |
| 2 | Competency score | Số | Tự động | Từ competency và 360 |
| 3 | Overall dự kiến | Số | Tự động | Tính theo weight |
| 4 | Calibration adjust | Số | Khi calibrate | Điều chỉnh |
| 5 | Reason override | Text | Khi adjust | Bắt buộc |
| 6 | Before và After | Số | Tự động | Trước và sau calibrate |
| 7 | Rating scale | Dropdown | Hiển thị | Thang cuối cùng |
| 8 | Final rating | Dropdown và Số | Có | Rating chốt |
| 9 | History | Timeline | Tự động | Các năm trước |
| 10 | Acknowledge | Checkbox | Có | Employee xác nhận |
| 11 | Dispute | Text | Tùy chọn | Khiếu nại trong hạn |
| 12 | Snapshot sang bonus | Reference | Tự động | Snapshot final |
<!-- DOCX_P1442 -->
Workflow:PIP: Line Manager lập → HR Manager xác nhận → Nhân viên cam kết. Thăng chức: Line Manager lập → HR Manager rà soát → Ban Giám đốc (GM) phê duyệt.
<!-- DOCX_P1443 -->
Ràng buộc chính: Nhân sự đang trong thời gian áp dụng PIP chưa kết luận không được phép đưa vào danh sách đề xuất thăng chức hoặc tăng lương merit.
<!-- DOCX_P1444 -->
### Ghi nhận Vi phạm & Quyết định Kỷ luật (Form Violation & Disciplinary Record)
<!-- DOCX_P1445 -->
Giải thích: Cung cấp biểu mẫu chuẩn để cán bộ Nhân sự (HR Staff) ghi nhận các trường hợp nhân viên vi phạm nội quy, quy chuẩn đạo đức kinh doanh (Business Ethics) và lưu trữ các Quyết định xử lý kỷ luật chính thức của công ty.
<!-- DOCX_P1446 -->
Mô tả:
<!-- DOCX_P1447 -->
Actor: Cán bộ Nhân sự (HR Staff), Trưởng phòng Nhân sự (HR Manager).
<!-- DOCX_P1448 -->
Trigger: Khi có biên bản xử lý vi phạm lao động, kết luận thanh tra/điều tra hoặc quyết định xử lý kỷ luật từ Ban Giám đốc.
<!-- DOCX_P1449 -->
Điều kiện trước: Hồ sơ nhân viên vi phạm đã tồn tại; tài liệu biên bản vi phạm đã được ký biên bản hiện trường.
<!-- DOCX_P1450 -->
Luồng chính:
<!-- DOCX_P1451 -->
HR Staff mở màn hình Kỷ luật & Đạo đức kinh doanh, chọn "Thêm mới vụ việc vi phạm".
<!-- DOCX_P1452 -->
Chọn nhân viên vi phạm, ngày phát sinh vụ việc, phân loại hành vi vi phạm (theo danh mục chuẩn: Vi phạm an toàn lao động, Vi phạm bảo mật thông tin, Xung đột lợi ích, Gian lận chấm công, Không tuân thủ quy trình vận hành...).
<!-- DOCX_P1453 -->
Nhập tóm tắt diễn biến vụ việc và kết luận thẩm tra/điều tra (Investigation summary).
<!-- DOCX_P1454 -->
Nếu đã có Quyết định kỷ luật chính thức:
<!-- DOCX_P1455 -->
Nhập Số quyết định kỷ luật, Ngày ký, Người ký quyết định.
<!-- DOCX_P1456 -->
Chọn Hình thức kỷ luật: Khiển trách bằng văn bản, Kéo dài thời hạn nâng lương (không quá 6 tháng), Cách chức, Sa thải (theo Bộ luật Lao động).
<!-- DOCX_P1457 -->
Nhập Thời hạn hiệu lực kỷ luật (Từ ngày – Đến ngày).
<!-- DOCX_P1458 -->
Tải lên bản quét Quyết định kỷ luật có đóng dấu (PDF).
<!-- DOCX_P1459 -->
Bấm "Lưu hồ sơ" → Hồ sơ chuyển cho HR Manager rà soát xác nhận.
<!-- DOCX_P1460 -->
Điều kiện sau: Bản ghi vi phạm và quyết định kỷ luật được lưu vào hồ sơ nhân viên; tự động chặn quyền xét thăng chức trong thời hạn chịu kỷ luật.
<!-- DOCX_P1461 -->
Ngoại lệ: Thiếu tệp đính kèm quyết định kỷ luật khi chọn hình thức xử lý chính thức → Hệ thống cảnh báo và yêu cầu đính kèm văn bản chứng thực.
<!-- DOCX_P1462 -->
Ghi chú — cần khách hàng xác nhận: PIP và promotion recommendation có workflow và due date và document template nào, employee comment và acknowledge và dispute kết quả performance hoặc disciplinary decision đến thời hạn nào và refusal và no-response và appeal escalation ra sao.
<!-- DOCX_P1463 -->
Fields — Form PIP:
<!-- DOCX_TABLE_086 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Employee | Reference | Hiển thị | Người vào PIP |
| 2 | Gap | Text | Có | Khoảng cách performance |
| 3 | Mục tiêu PIP | List | Có | Mục tiêu đo được |
| 4 | Hỗ trợ | Text | Có | Training, mentoring |
| 5 | Due date | Ngày | Có | Hạn PIP |
| 6 | Template | Dropdown | Có | Mẫu PIP |
| 7 | Acknowledge | Checkbox | Có | Employee xác nhận |
| 8 | Tiến độ | List | Cập nhật | Check-in định kỳ |
| 9 | Kết luận | Dropdown | Khi đóng | Đạt, extend, chuyển xử lý |
| 10 | Người duyệt | Reference | Tự động | HR duyệt |
| 11 | Document | File | Có | PIP letter |
| 12 | Audit | Tự động | Tự động | Toàn bộ PIP |
<!-- DOCX_P1464 -->
Workflow: HR Staff lập biên bản ghi nhận → HR Manager kiểm tra và xác nhận lưu hồ sơ. Ràng buộc chính: Dữ liệu vi phạm kỷ luật là thông tin mật (Confidential); chỉ những tài khoản có vai trò HR Administrator, HR Manager hoặc Ban Giám đốc mới có quyền truy cập xem thông tin chi tiết.
<!-- DOCX_P1465 -->
### Xem Lịch sử Vi phạm & Báo cáo Thống kê Kỷ luật (Violation History & Disciplinary Statistics)
<!-- DOCX_P1466 -->
Giải thích: Cung cấp màn hình hiển thị toàn bộ lịch sử vi phạm kỷ luật của từng nhân viên (nằm trong tab hồ sơ nội bộ) và báo cáo thống kê tình hình chấp hành kỷ luật toàn công ty cho bộ phận Quản lý Nhân sự.
<!-- DOCX_P1467 -->
Mô tả:
<!-- DOCX_P1468 -->
Actor: HR Staff, HR Manager, Ban Giám đốc (DGM/GM).
<!-- DOCX_P1469 -->
Trigger: Khi nhân sự được xem xét quy hoạch bổ nhiệm, tái ký hợp đồng lao động, hoặc định kỳ lập báo cáo tuân thủ quản trị nội bộ.
<!-- DOCX_P1470 -->
Điều kiện trước: Dữ liệu vi phạm đã được cập nhật qua Use Case 8.5.5.
<!-- DOCX_P1471 -->
Luồng chính:
<!-- DOCX_P1472 -->
Xem lịch sử cá nhân: Khi mở hồ sơ nhân sự, cán bộ HR được phân quyền mở tab "Lịch sử Kỷ luật & Vi phạm" để tra cứu toàn bộ các lần vi phạm trong quá khứ của nhân viên đó (Bao gồm các án kỷ luật đã hết thời hiệu và đang còn thời hiệu).
<!-- DOCX_P1473 -->
Báo cáo thống kê toàn công ty: HR Manager mở màn hình "Báo cáo Thống kê Kỷ luật & Tuân thủ":
<!-- DOCX_P1474 -->
Thiết lập bộ lọc: Khoảng thời gian (Từ năm – Đến năm), Phòng ban, Công ty (Hoang Long / Hoan Vu), Phân loại vi phạm.
<!-- DOCX_P1475 -->
Hệ thống trích xuất bảng tổng hợp số liệu: Tổng số vụ việc, Tỷ lệ theo từng hình thức kỷ luật, Danh sách nhân sự đang trong thời hạn chấp hành kỷ luật.
<!-- DOCX_P1476 -->
Hỗ trợ xuất dữ liệu báo cáo ra định dạng file Excel hoặc file PDF có đóng dấu Watermark bảo mật phục vụ các cuộc họp Ban Lãnh đạo.
<!-- DOCX_P1477 -->
Điều kiện sau: Dữ liệu thống kê hiển thị chính xác theo bộ lọc; lịch sử tra cứu được ghi vết đầy đủ vào nhật ký kiểm toán (Audit Trail).
<!-- DOCX_P1478 -->
Fields — Form promotion recommendation:
<!-- DOCX_TABLE_087 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Employee | Reference | Hiển thị | Người đề xuất |
| 2 | From position và grade | Hiển thị | Tự động | Hiện tại |
| 3 | To position và grade | Dropdown | Có | Đích đề xuất |
| 4 | Final rating | Hiển thị | Tự động | Rating làm căn cứ |
| 5 | Readiness | Text | Có | Sẵn sàng và thành tích |
| 6 | Tenure check | Hiển thị | Tự động | Thâm niên |
| 7 | Qualification check | Hiển thị | Tự động | Đủ chứng chỉ chưa |
| 8 | Due date | Ngày | Có | Hạn xử lý đề xuất |
| 9 | Template | Dropdown | Có | Mẫu đề xuất |
| 10 | Approver chain | List | Tự động | HR, GM |
| 11 | Links | Reference | Tự động | History, salary, contract |
| 12 | Acknowledge | Checkbox | Có | Employee xác nhận |
<!-- DOCX_P1479 -->
Workflow: Không cần phê duyệt — Chức năng xem và kết xuất báo cáo thống kê quản trị. Ràng buộc chính: Tự động ẩn toàn bộ dữ liệu lịch sử kỷ luật đối với các tài khoản người dùng thông thường và Line Manager không có thẩm quyền kiểm toán.
<!-- DOCX_P1480 -->
## Business Rules
<!-- DOCX_TABLE_088 -->
| Rule | Chi tiết |
| --- | --- |
| Qualification catalog | Type, issuer, level, field, issue và expiry, mandatory-by-position, owner catalog, effective version phải chốt |
| Verify | Employee khai, verifier duyệt, duplicate và fraud và expired xử lý rõ, renewal nhắc |
| Skill scale | Proficiency scale, assessor role, self và manager và certified rating phân biệt và expire và version rõ |
| Career ngoài MVP | Lộ trình phát triển sự nghiệp (Career Development) nằm ngoài phạm vi MVP |
| Cycle | Cycle theo company và employee group, goal, mid, final, calibration, acknowledgement có state và deadline rõ |
| Goal version | Goal source, weight, target, unit, formula versioned, tổng weight 100, thay giữa cycle có duyệt, proration join và transfer rõ |
| Scoring | Forms, sections, scoring, weights, rating scale phải chốt, visibility theo giai đoạn |
| Snapshot bonus | Result nào sang bonus và promotion và salary, draft hay final snapshot, cutoff, correction sau payroll phải chốt |
| PIP | Workflow, due date, template phải chốt, acknowledge và dispute có hạn, refusal xử lý rõ |
| Promotion link | Promotion recommendation link history và salary và contract, rollback đồng bộ khi reject |
| Ethics taxonomy | Category, severity, investigation, appeal, closure state phải chốt, disciplinary và grievance và declaration và conflict là workflow riêng hay chung phải chốt |
| Confidential | Need-to-know, manager và employee và auditor thấy khác nhau, encrypt và mask và legal hold, retention pháp lý |
| Reward | Reward và recognition category, value, approver, publication consent, tax và payroll treatment, link bonus hay history phải chốt |
| Dispute | Employee comment và acknowledge và dispute trong hạn, refusal và no-response và appeal escalation phải chốt |
| Migration | Giữ cycle và result và goal history, certificates và attachments, open disciplinary cases, open workflow resume hay read-only phải chốt |
| Golden talent | Sign-off gồm certificate expiry, transfer giữa cycle, calibration override, disputed rating, confidential investigation, appeal, bonus snapshot đã khóa |
<!-- DOCX_P1481 -->
Ghi chú — cần khách hàng xác nhận: performance rating có tự động đưa sang promotion và performance bonus không và override quyền nào, migration giữ cycle và result và goal history và certificates và attachments và open disciplinary cases nào và open workflow được resume hay import read-only.
<!-- DOCX_P1482 -->
Ghi chú — cần khách hàng xác nhận: reward và recognition record cần category và value và approver và publication consent và tax và payroll treatment nào, có liên kết bonus hay chỉ history.
<!-- DOCX_P1483 -->
## Email Notifications
<!-- DOCX_TABLE_089 -->
| Sự kiện | To | CC |
| --- | --- | --- |
| Qualification cần verify | Verifier | Employee |
| Certificate sắp hết hạn | Employee | HR phụ trách, manager |
| Mở goal-setting | Employee, manager | HR |
| Mid và final deadline | Employee, reviewer | HR |
| Calibrate và final | Calibrator, final approver | HR |
| Final rating có | Employee | Manager, HR |
| PIP mở và đóng | Employee, manager | HR |
| Promotion recommendation | HR Manager, GM | Manager đề xuất, employee |
| Ethics case mở và kết luận | Committee, investigator | HR Manager giới hạn |
| Overdue review và case | Người phụ trách | HR Manager |
<!-- DOCX_P1484 -->
## Báo cáo
<!-- DOCX_TABLE_090 -->
| STT | Báo cáo | Người xem | Nội dung |
| --- | --- | --- | --- |
| 1 | Qualification gap và expiry | HR, manager | Thiếu mandatory, sắp hết hạn |
| 2 | Performance completion | HR | Tỉ lệ self, review, calibrate, final theo cycle |
| 3 | Calibration spread | Calibrator, GM | Phân bố rating, override log |
| 4 | PIP tracking | HR, manager | PIP open, due date, kết luận |
| 5 | Ethics statistics | Committee, GM | Violation, investigation, disciplinary, overdue đã ẩn danh |
<!-- DOCX_P1485 -->
## Settings
<!-- DOCX_TABLE_091 -->
| STT | Chức năng | Người thao tác | Mô tả |
| --- | --- | --- | --- |
| 1 | Qualification catalog | HR Administrator | Type, issuer, level, mandatory-by-position, version |
| 2 | Performance cycle | HR Manager | Cycle, phase, deadline, visibility, scale |
| 3 | Calibration rule | HR Manager | Rounding, distribution, override approver |
| 4 | PIP và promotion template | HR Manager | Template, workflow, due date |
| 5 | Ethics policy | Committee và HR Manager | Category, severity, confidentiality, retention, legal hold |
<!-- DOCX_P1486 -->
## Phụ thuộc
<!-- DOCX_P1487 -->
Phụ thuộc employee profile để gắn qualification và performance và ethics vào đúng person.
<!-- DOCX_P1488 -->
Phụ thuộc approval và notification và attachment và chữ ký.
<!-- DOCX_P1489 -->
Cung cấp rating snapshot cho bonus và promotion và salary.
<!-- DOCX_P1490 -->
Liên quan work history khi promotion và transfer giữa cycle.
<!-- DOCX_P1491 -->
Migration cần giữ history và attachments và open cases và sign-off golden cases.
<!-- DOCX_P1492 -->
# M02.07 — Lịch sử Compensation
<!-- DOCX_P1493 -->
## Mục đích
<!-- DOCX_P1494 -->
Sub-module M02.07 lưu hồ sơ và history đã được phê duyệt về salary, salary revision, promotion salary, merit increase, market adjustment, annual review, allowance revision, bonus history, currency history, exchange rate, approval workflow, salary letter, salary change reason theo effective date. Mục tiêu là M02 là nơi lưu history đã duyệt, M05 dùng history này làm payroll input, áp công thức và taxability và payback và snapshot theo payroll period, payroll đã sealed giữ snapshot và rule version, không tính lại theo history bị sửa sau này trừ khi tạo payback và adjustment.
<!-- DOCX_P1495 -->
## Actors
<!-- DOCX_P1496 -->
Nhân viên, Line Manager, Ban Giám đốc (GM, DGM), HR và Phân hệ Lương (Payroll) — xem Mục 2.1.
<!-- DOCX_P1497 -->
## Sơ đồ
<!-- DOCX_P1498 -->
![Embedded DOCX image image7.png](assets-v2/image7.png)
<!-- DOCX_P1499 -->
Lịch sử Compensation
<!-- DOCX_P1500 -->
## Use Cases
<!-- DOCX_P1501 -->
7 use case dưới đây quy về màn hình compensation history và salary letter và snapshot:
<!-- DOCX_TABLE_092 -->
| Use cases | Màn hình và UI |
| --- | --- |
| Salary history, Revision và promotion và merit và market và annual | Form revision, panel history |
| Allowance và bonus history, Currency và exchange | Panel allowance và bonus, panel currency |
| Approval và salary letter và reason taxonomy, Snapshot API cho payroll period | Màn hình duyệt, salary letter, snapshot query |
| Backdated và future-dated test | Form backdate và future, màn hình boundary |
<!-- DOCX_P1502 -->
Trạng thái và phân quyền
<!-- DOCX_TABLE_093 -->
| Trạng thái | Ý nghĩa | Ai chuyển | Ghi chú |
| --- | --- | --- | --- |
| Draft revision | Đề xuất chưa duyệt | HR Staff | Sửa tự do |
| Pending Approval | Chờ duyệt | Hệ thống sau submit | Không áp vội |
| Approved future | Đã duyệt nhưng chưa tới effective | HR Manager | Chờ tới ngày mới áp |
| Effective | Đang hiệu lực | Hệ thống tại effective date | Current payroll dùng |
| Superseded | Bị version mới thay thế | Hệ thống | Giữ để truy vết |
| Corrected | Đã correction bằng version mới | HR Manager | Bản cũ giữ, delta payback |
<!-- DOCX_P1503 -->
Phân quyền:
<!-- DOCX_P1504 -->
HR Staff chuẩn bị trong phạm vi, không tự duyệt salary mình.
<!-- DOCX_P1505 -->
HR Manager duyệt và ký letter, duyệt backdated và future.
<!-- DOCX_P1506 -->
Employee xem current và letter của mình, không xem người khác.
<!-- DOCX_P1507 -->
Manager xem tổng hợp team đã mask nếu cần, không xem chi tiết từng component nhạy cảm vượt quyền.
<!-- DOCX_P1508 -->
Payroll xem snapshot kỳ, không sửa history.
<!-- DOCX_P1509 -->
Ghi chú — cần khách hàng xác nhận: salary revision và promotion và merit và market và annual review khác nhau về workflow và salary basis thế nào, mỗi loại cần approver và evidence và effective rule nào.
<!-- DOCX_P1510 -->
### Salary history
<!-- DOCX_P1511 -->
Giải thích: Lưu và xem effective-dated salary history của employee gồm base salary, grade và step, recurring allowance, one-time component, bonus target, total package theo từng version. Use case là sổ cái lương đã duyệt. Giá trị là mọi thay đổi có from và to, before và after, ai duyệt, khi nào hiệu lực.
<!-- DOCX_P1512 -->
Mô tả
<!-- DOCX_P1513 -->
Actor: HR Staff, HR Manager, Employee, FIN
<!-- DOCX_P1514 -->
Trigger: Cần xem lương hiện tại và quá khứ, cần đối chiếu payroll, cần kiểm toán.
<!-- DOCX_P1515 -->
Điều kiện trước: Employee tồn tại, component catalog đã có, người xem có quyền.
<!-- DOCX_P1516 -->
•Luồng chính:
<!-- DOCX_P1517 -->
Người dùng mở compensation history của employee.
<!-- DOCX_P1518 -->
Hệ thống tải versions sắp xếp theo effective-from.
<!-- DOCX_P1519 -->
Hệ thống hiển thị base salary, grade và step, recurring allowance, one-time, bonus target, total package từng version.
<!-- DOCX_P1520 -->
Người dùng chọn một version để xem before và after, absolute và phần trăm change, compa-ratio, currency, reason, approver, effective date.
<!-- DOCX_P1521 -->
Hệ thống mask component nhạy cảm theo role.
<!-- DOCX_P1522 -->
Người dùng lọc theo component và period.
<!-- DOCX_P1523 -->
Người dùng export có audit nếu được phép.
<!-- DOCX_P1524 -->
Hệ thống ghi audit xem history nhạy cảm.
<!-- DOCX_P1525 -->
Điều kiện sau: History đầy đủ và mask đúng, sẵn sàng đối chiếu payroll.
<!-- DOCX_P1526 -->
Ngoại lệ: Component chỉ hiện ở payroll history thì đánh dấu không hiện ở M02. Thiếu version thì cảnh báo gap. Không quyền thì mask.
<!-- DOCX_P1527 -->
Ghi chú — cần khách hàng xác nhận: compensation history gồm base salary và grade và step và recurring allowance và one-time component và bonus target và total package nào, component nào chỉ hiện ở payroll history, mỗi component cần effective-from và to và currency và amount và rate và formula và frequency và source request và version và approval nào và có cho gap và overlap không.
<!-- DOCX_P1528 -->
Fields — Màn hình salary history:
<!-- DOCX_TABLE_094 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Employee | Reference | Hiển thị | Người được xem |
| 2 | Version | Số | Hiển thị | Version history |
| 3 | Effective-from | Ngày | Hiển thị | Ngày bắt đầu version |
| 4 | Effective-to | Ngày | Hiển thị | Ngày kết thúc, trống là current |
| 5 | Base Salary | Tiền tệ | Hiển thị | Lương cơ bản version này |
| 6 | Grade và Step | Dropdown | Hiển thị | Cấp và bậc |
| 7 | Recurring Allowance | Tiền tệ | Hiển thị | Phụ cấp hàng kỳ |
| 8 | One-time Component | Tiền tệ | Hiển thị | Khoản một lần |
| 9 | Bonus Target | Tiền tệ | Hiển thị | Target bonus |
| 10 | Total Package | Tiền tệ | Tự động | Tổng package |
| 11 | Before và After | Tiền tệ | Tự động | Trước và sau thay đổi |
| 12 | Absolute và phần trăm change | Số | Tự động | Mức tăng tuyệt đối và tỉ lệ |
| 13 | Compa-ratio | Số | Tự động | So với midpoint grade |
| 14 | Currency | Dropdown | Hiển thị | Tiền tệ version |
| 15 | Reason | Dropdown và Text | Hiển thị | Lý do thay đổi |
| 16 | Approver | Reference | Hiển thị | Người duyệt |
| 17 | Source request | Reference | Hiển thị | Request nguồn |
| 18 | Audit xem | Tự động | Tự động | Ai xem khi nào |
<!-- DOCX_P1529 -->
Workflow: Không duyệt, chỉ xem history đã duyệt.
<!-- DOCX_P1530 -->
Ràng buộc chính: Effective-dated từng component, gap và overlap phải chốt, before và after rõ, mask theo role, audit xem nhạy cảm.
<!-- DOCX_P1531 -->
### Revision và promotion và merit và market và annual
<!-- DOCX_P1532 -->
Giải thích: Thực hiện các loại điều chỉnh gồm salary revision chung, promotion salary khi thăng chức, merit increase theo performance, market adjustment theo thị trường, annual review định kỳ. Use case phân biệt workflow và salary basis từng loại. Giá trị là đúng người duyệt, đúng basis, đúng effective, có letter.
<!-- DOCX_P1533 -->
Mô tả
<!-- DOCX_P1534 -->
Actor: HR Staff, HR Manager, Line Manager, GM
<!-- DOCX_P1535 -->
Trigger: Tới kỳ annual, có promotion, performance tốt cần merit, thị trường biến động cần market adjust.
<!-- DOCX_P1536 -->
Điều kiện trước: Employee active, final rating đã có nếu merit, promotion đã duyệt nếu promotion salary, market data đã có nếu market adjust, budget đã chốt.
<!-- DOCX_P1537 -->
Luồng chính:
<!-- DOCX_P1538 -->
HR Staff chọn loại revision và employee.
<!-- DOCX_P1539 -->
Hệ thống hiển thị salary basis hiện tại và budget còn lại.
<!-- DOCX_P1540 -->
HR Staff nhập amount và rate và formula mới, effective date, reason.
<!-- DOCX_P1541 -->
Hệ thống validate basis theo loại và tổng weight budget.
<!-- DOCX_P1542 -->
Line Manager và HR Manager duyệt theo workflow loại.
<!-- DOCX_P1543 -->
GM duyệt với vượt budget hoặc cấp cao.
<!-- DOCX_P1544 -->
Hệ thống tạo version mới future hoặc effective, sinh salary letter.
<!-- DOCX_P1545 -->
Hệ thống thông báo employee acknowledge và payroll chuẩn bị snapshot.
<!-- DOCX_P1546 -->
Điều kiện sau: Version mới đã duyệt, letter sẵn sàng, payroll nhận snapshot đúng kỳ.
<!-- DOCX_P1547 -->
Ngoại lệ: Vượt budget thì cần duyệt vượt. Thiếu rating cho merit thì chặn. Promotion chưa duyệt history thì chặn promotion salary.
<!-- DOCX_P1548 -->
Fields — Form revision:
<!-- DOCX_TABLE_095 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Loại revision | Dropdown | Có | Revision, promotion, merit, market, annual |
| 2 | Employee | Reference | Hiển thị | Người được điều chỉnh |
| 3 | Salary basis hiện tại | Tiền tệ | Hiển thị | Basis trước điều chỉnh |
| 4 | Amount mới | Tiền tệ | Có | Số mới |
| 5 | Rate và Formula | Text | Theo loại | Tỉ lệ và công thức |
| 6 | Frequency | Dropdown | Có | Hàng tháng, hàng năm |
| 7 | Effective Date | Ngày | Có | Ngày hiệu lực |
| 8 | Reason taxonomy | Dropdown và Text | Có | Lý do theo catalog |
| 9 | Budget check | Hiển thị | Tự động | Còn budget hay vượt |
| 10 | Approver chain | List | Tự động | Theo loại và value |
| 11 | Salary letter link | Reference | Tự động | Letter sinh ra |
| 12 | Acknowledge | Checkbox | Có | Employee xác nhận |
| 13 | Version mới | Số | Tự động | Version sau duyệt |
| 14 | Audit | Tự động | Tự động | Ai đề xuất và duyệt |
<!-- DOCX_P1549 -->
Workflow: Duyệt theo loại và value, vượt budget lên GM.
<!-- DOCX_P1550 -->
Ràng buộc chính: Workflow và basis khác nhau theo loại phải chốt, merit cần rating, promotion cần history duyệt, market cần data, budget kiểm soát, audit đầy đủ.
<!-- DOCX_P1551 -->
### Allowance và bonus history
<!-- DOCX_P1552 -->
Giải thích: Lưu allowance revision và bonus history theo effective date, phân biệt chi tiết nhập allowance và retroactive pay nằm ở M05. Use case bảo đảm phụ cấp và bonus có vết. Giá trị là allowance và bonus đúng ngày, đúng frequency, đúng source, payroll không nhập trùng.
<!-- DOCX_P1553 -->
Mô tả
<!-- DOCX_P1554 -->
Actor: HR Staff, HR Manager
<!-- DOCX_P1555 -->
Trigger: Điều chỉnh phụ cấp, ghi nhận bonus target và actual.
<!-- DOCX_P1556 -->
Điều kiện trước: Allowance catalog đã có, bonus rule đã chốt, boundary M02 và M05 đã rõ.
<!-- DOCX_P1557 -->
Luồng chính:
<!-- DOCX_P1558 -->
HR Staff mở allowance và bonus history của employee.
<!-- DOCX_P1559 -->
HR Staff chọn allowance cần revision hoặc bonus cần ghi.
<!-- DOCX_P1560 -->
HR Staff nhập amount, frequency, effective-from và to, source request.
<!-- DOCX_P1561 -->
Hệ thống validate không overlap cùng allowance nếu cấm.
<!-- DOCX_P1562 -->
HR Manager duyệt.
<!-- DOCX_P1563 -->
Hệ thống lưu version effective, phân biệt M02 history và M05 input.
<!-- DOCX_P1564 -->
Retroactive pay nếu có thì tạo ở M05 theo snapshot M02.
<!-- DOCX_P1565 -->
Hệ thống ghi audit và thông báo payroll.
<!-- DOCX_P1566 -->
Điều kiện sau: Allowance và bonus history đúng, M05 nhận đúng input.
<!-- DOCX_P1567 -->
Ngoại lệ: Nhập trùng M02 và M05 thì cảnh báo. Overlap cấm thì chặn. Backdate thì sang payback.
<!-- DOCX_P1568 -->
Ghi chú — cần khách hàng xác nhận: allowance history cần field và rule nào ngoài allowance input của payroll, bonus history gồm target và actual và payout date và taxability ra sao và ai duyệt.
<!-- DOCX_P1569 -->
Fields — Panel allowance và bonus:
<!-- DOCX_TABLE_096 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Allowance type | Dropdown | Có | Loại phụ cấp |
| 2 | Amount | Tiền tệ | Có | Số phụ cấp |
| 3 | Frequency | Dropdown | Có | Hàng tháng, một lần |
| 4 | Effective-from và to | Ngày | Có | Khoảng hiệu lực |
| 5 | Bonus type | Dropdown | Theo bonus | Target, actual |
| 6 | Payout date | Ngày | Theo bonus | Ngày chi |
| 7 | Taxability | Dropdown | Tự động | Chịu thuế hay không |
| 8 | Source request | Reference | Có | Nguồn đề xuất |
| 9 | Người duyệt | Reference | Có | HR Manager |
| 10 | Version | Số | Tự động | Version history |
| 11 | Boundary flag | Hiển thị | Tự động | M02 history hay M05 input |
| 12 | Audit | Tự động | Tự động | Ai tạo khi nào |
<!-- DOCX_P1570 -->
Workflow: HR Manager duyệt, retroactive tạo ở M05.
<!-- DOCX_P1571 -->
Ràng buộc chính: Boundary M02 và M05 rõ, không nhập trùng, overlap phải chốt, taxability rõ, audit đầy đủ.
<!-- DOCX_P1572 -->
### Currency và exchange
<!-- DOCX_P1573 -->
Giải thích: Quản lý currency history và exchange rate cho compensation multi-currency như expat nhận một phần ngoại tệ. Use case bảo đảm so sánh và báo cáo đúng tiền. Giá trị là mỗi version lưu transaction currency, base currency, FX rate và source và date, rounding rõ.
<!-- DOCX_P1574 -->
Mô tả
<!-- DOCX_P1575 -->
Actor: HR Staff, FIN
<!-- DOCX_P1576 -->
Trigger: Chi trả ngoại tệ, điều chỉnh FX, báo cáo group cần quy đổi.
<!-- DOCX_P1577 -->
Điều kiện trước: Currency catalog đã có, FX source đã chốt, employee có package ngoại tệ.
<!-- DOCX_P1578 -->
Luồng chính:
<!-- DOCX_P1579 -->
HR Staff mở currency panel của version compensation.
<!-- DOCX_P1580 -->
HR Staff nhập transaction currency và amount.
<!-- DOCX_P1581 -->
Hệ thống lấy FX rate theo source và date.
<!-- DOCX_P1582 -->
Hệ thống tính base currency amount và lưu cả hai.
<!-- DOCX_P1583 -->
FIN review rate nếu biến động lớn.
<!-- DOCX_P1584 -->
Hệ thống lưu history currency bất biến.
<!-- DOCX_P1585 -->
Báo cáo so sánh theo currency đã chốt và rounding đã chốt.
<!-- DOCX_P1586 -->
Hệ thống ghi audit FX.
<!-- DOCX_P1587 -->
Điều kiện sau: Mỗi version đủ transaction và base và rate, báo cáo quy đổi đúng.
<!-- DOCX_P1588 -->
Ngoại lệ: FX source lỗi thì dùng rate gần nhất có cảnh báo. Rate biến động vượt ngưỡng thì cần duyệt. Sai currency thì correction version.
<!-- DOCX_P1589 -->
Ghi chú — cần khách hàng xác nhận: multi-currency compensation lưu transaction currency và base currency và FX rate và source và date nào, history và report so sánh theo currency nào và rounding ra sao.
<!-- DOCX_P1590 -->
Fields — Panel currency:
<!-- DOCX_TABLE_097 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Transaction Currency | Dropdown | Có | Tiền tệ chi trả |
| 2 | Transaction Amount | Tiền tệ | Có | Số ngoại tệ |
| 3 | Base Currency | Dropdown | Có | Tiền tệ báo cáo |
| 4 | FX Rate | Số | Tự động | Tỉ giá tại date |
| 5 | FX Source | Dropdown | Có | Nguồn tỉ giá |
| 6 | FX Date | Ngày | Có | Ngày lấy tỉ giá |
| 7 | Base Amount | Tiền tệ | Tự động | Số quy đổi |
| 8 | Rounding | Option | Tự động | Làm tròn đã chốt |
| 9 | Reviewer | Reference | Khi biến động | FIN review |
| 10 | Audit FX | Tự động | Tự động | Rate history |
<!-- DOCX_P1591 -->
Workflow: Tự động lấy rate, biến động lớn cần FIN review.
<!-- DOCX_P1592 -->
Ràng buộc chính: Đủ transaction và base và rate và source và date, rounding phải chốt, báo cáo theo currency đã chốt, audit FX.
<!-- DOCX_P1593 -->
### Approval và salary letter và reason taxonomy
<!-- DOCX_P1594 -->
Giải thích: Duyệt salary adjustment, sinh salary letter theo mẫu, ai ký và gửi, có cần digital signature và password không, reason taxonomy và audit, secure attachment. Use case ra văn bản pháp lý cho employee. Giá trị là letter đúng template và version, ký đúng người, download có watermark.
<!-- DOCX_P1595 -->
Mô tả
<!-- DOCX_P1596 -->
Actor: HR Staff, HR Manager, Authorized Signatory, Employee
<!-- DOCX_P1597 -->
Trigger: Revision đã đủ thông tin cần duyệt và phát letter.
<!-- DOCX_P1598 -->
Điều kiện trước: Revision đã nhập đủ, template letter theo company và language và type đã có, reason catalog đã có.
<!-- DOCX_P1599 -->
Luồng chính:
<!-- DOCX_P1600 -->
HR Staff submit revision sang pending.
<!-- DOCX_P1601 -->
Approver duyệt theo chain, kiểm tra basis và budget và reason.
<!-- DOCX_P1602 -->
Hệ thống sinh salary letter từ template với before và after và effective date.
<!-- DOCX_P1603 -->
Authorized signatory ký letter tay hoặc ký số.
<!-- DOCX_P1604 -->
Hệ thống lưu letter version, gắn vào compensation version.
<!-- DOCX_P1605 -->
Hệ thống gửi letter cho employee có password nếu cấu hình.
<!-- DOCX_P1606 -->
Employee acknowledge nhận letter.
<!-- DOCX_P1607 -->
Hệ thống ghi audit và watermark khi download.
<!-- DOCX_P1608 -->
Điều kiện sau: Letter đã ký là chính thức, gắn đúng version, audit đầy đủ.
<!-- DOCX_P1609 -->
Ngoại lệ: Template thiếu thì chặn. Ký số lỗi thì retry. Gửi nhầm người thì thu hồi và audit.
<!-- DOCX_P1610 -->
Ghi chú — cần khách hàng xác nhận: salary letter mẫu nào và ai ký và gửi và có cần digital signature và password không, salary letter và approval và contract attachment nào liên kết với mỗi version và document revision và signature và download watermark và retention rule là gì.
<!-- DOCX_P1611 -->
Fields — Màn hình approval và letter:
<!-- DOCX_TABLE_098 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Revision cần duyệt | Reference | Hiển thị | Link revision |
| 2 | Approver chain | List | Tự động | Theo loại và value |
| 3 | Quyết định | Dropdown | Có | Duyệt, reject, bổ sung |
| 4 | Reason taxonomy | Dropdown và Text | Có | Lý do theo catalog |
| 5 | Template letter | Dropdown | Có | Theo company và language và type |
| 6 | Letter content | Hiển thị | Tự động | Before, after, effective |
| 7 | Signer | Reference | Có | Người ký |
| 8 | Signature | File và e-sign | Có | Ký tay scan hoặc ký số |
| 9 | Gửi letter | Option | Có | Email có password nếu cần |
| 10 | Acknowledge | Checkbox | Có | Employee xác nhận |
| 11 | Watermark download | Tự động | Tự động | Khi tải letter |
| 12 | Retention | Ngày | Tự động | Hạn lưu letter |
<!-- DOCX_P1612 -->
Workflow: Approver duyệt revision rồi signer ký letter, hai bước liên tiếp.
<!-- DOCX_P1613 -->
Ràng buộc chính: Template phải chốt, reason taxonomy phải chốt, ký đúng thẩm quyền, gửi có password nếu nhạy cảm, download watermark, retention phải chốt.
<!-- DOCX_P1614 -->
### Snapshot API cho payroll period
<!-- DOCX_P1615 -->
Giải thích: Cung cấp API và query snapshot compensation cho payroll period gồm compensation snapshot và policy version để rerun và explain. Use case nối M02 và M05. Giá trị là payroll kỳ nào dùng snapshot kỳ đó, history correction không rewrite kỳ đã closed.
<!-- DOCX_P1616 -->
Mô tả
<!-- DOCX_P1617 -->
Actor: Payroll, FIN, kiểm toán
<!-- DOCX_P1618 -->
Trigger: Chốt payroll period cần lấy input, cần rerun giải thích payslip.
<!-- DOCX_P1619 -->
Điều kiện trước: History đã duyệt đầy đủ, payroll period và cutoff đã chốt, quyền gọi API đã cấp.
<!-- DOCX_P1620 -->
Luồng chính:
<!-- DOCX_P1621 -->
Payroll gọi snapshot với payroll period và employee list.
<!-- DOCX_P1622 -->
2. Hệ thống resolve effective version tại cutoff của kỳ.
<!-- DOCX_P1623 -->
3. Hệ thống trả base, allowance, bonus target, currency, FX, reason, approver, version, policy version.
<!-- DOCX_P1624 -->
4. Payroll lưu snapshot vào kỳ sealed.
<!-- DOCX_P1625 -->
5. Khi cần rerun, hệ thống dùng snapshot đã lưu để explain, không lấy history mới.
<!-- DOCX_P1626 -->
6. History correction sau sealed không đổi kỳ cũ, chỉ tạo payback kỳ sau.
<!-- DOCX_P1627 -->
7. Kiểm toán query snapshot bất kỳ kỳ nào để đối chiếu.
<!-- DOCX_P1628 -->
8. Hệ thống ghi audit snapshot access.
<!-- DOCX_P1629 -->
Điều kiện sau: Mỗi kỳ có snapshot bất biến, rerun giải thích được, audit đầy đủ.
<!-- DOCX_P1630 -->
• Ngoại lệ: Gọi sai period thì báo. History thiếu tại cutoff thì cảnh báo. Snapshot đã sealed thì chỉ đọc.
<!-- DOCX_P1631 -->
Ghi chú — cần khách hàng xác nhận: payroll phải giữ compensation snapshot và policy version nào để rerun và explain, history correction không được rewrite kỳ đã closed bằng cơ chế nào, approved salary adjustment và contract amendment hay payroll result là canonical source và nếu amounts khác nhau thì history hiển thị nguồn nào và reconciliation owner là ai.
<!-- DOCX_P1632 -->
Fields — Snapshot query:
<!-- DOCX_TABLE_099 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Payroll Period | Tháng | Có | Kỳ cần snapshot |
| 2 | Cutoff | Ngày giờ | Tự động | Thời điểm chốt kỳ |
| 3 | Employee list | List | Có | Người cần lấy |
| 4 | Base snapshot | Tiền tệ | Tự động | Base tại cutoff |
| 5 | Allowance snapshot | Tiền tệ | Tự động | Allowance tại cutoff |
| 6 | Bonus snapshot | Tiền tệ | Tự động | Bonus tại cutoff |
| 7 | Currency và FX snapshot | Hiển thị | Tự động | Tiền và tỉ giá tại cutoff |
| 8 | Policy version | Hiển thị | Tự động | Version policy dùng tính |
| 9 | Sealed flag | Checkbox | Tự động | Kỳ đã sealed hay chưa |
| 10 | Audit access | Tự động | Tự động | Ai gọi khi nào |
<!-- DOCX_P1633 -->
Workflow: Query tự động, sealed kỳ là bất biến.
<!-- DOCX_P1634 -->
Ràng buộc chính: Snapshot tại cutoff, sealed giữ snapshot và policy version, correction không rewrite closed, canonical source phải chốt, audit đầy đủ.
<!-- DOCX_P1635 -->
### Backdated và future-dated test
<!-- DOCX_P1636 -->
Giải thích: Xử lý backdated correction tạo version và reversal hay sửa record cũ, chênh lệch trả và thu ở kỳ nào, history trước correction còn truy xuất không, và future-dated change hiển thị cho ai và cancel và supersede tới lúc nào. Use case bảo đảm điều chỉnh đúng kỳ. Giá trị là không rewrite closed payslip, future quản lý rõ.
<!-- DOCX_P1637 -->
Mô tả
<!-- DOCX_P1638 -->
Actor: HR Staff, HR Manager, Payroll
<!-- DOCX_P1639 -->
• Trigger: Phát hiện lương sai kỳ cũ cần hồi tố, có quyết định tăng hiệu lực tương lai.
<!-- DOCX_P1640 -->
• Điều kiện trước: Kỳ ảnh hưởng đã rõ sealed hay mở, exception approver đã rõ, future rule đã chốt.
<!-- DOCX_P1641 -->
• Luồng chính:
<!-- DOCX_P1642 -->
HR Staff tạo backdated correction với effective cũ, giá trị đúng, lý do, evidence.
<!-- DOCX_P1643 -->
2. HR Manager duyệt exception.
<!-- DOCX_P1644 -->
3. Hệ thống tạo version và reversal, giữ record cũ.
<!-- DOCX_P1645 -->
4. Hệ thống tính chênh lệch và đưa vào payback kỳ sau.
<!-- DOCX_P1646 -->
5. History trước correction vẫn truy xuất được.
<!-- DOCX_P1647 -->
6. Với future, HR tạo change hiệu lực tương lai, hệ thống hiển thị cho role được phép.
<!-- DOCX_P1648 -->
7. Tới trước effective thì được cancel và supersede.
<!-- DOCX_P1649 -->
8. Payroll snapshot đã lấy mà future đổi thì reversal và delta có kiểm soát.
<!-- DOCX_P1650 -->
Điều kiện sau: Backdated có payback rõ kỳ, future quản lý rõ, audit đầy đủ.
<!-- DOCX_P1651 -->
• Ngoại lệ: Backdated vượt phạm vi thì chặn. Future đổi sau khi payroll đã snapshot thì cần reversal. Không evidence thì chặn.
<!-- DOCX_P1652 -->
Ghi chú — cần khách hàng xác nhận: backdated compensation change tác động sealed payroll bằng payback và adjustment và version nào, backdated correction tạo version và reversal hay sửa record cũ và chênh lệch được trả và thu ở kỳ nào và lịch sử trước correction có còn truy xuất được không, future-dated compensation change được hiển thị cho ai và có thể cancel và supersede đến lúc nào và payroll snapshot đã lấy thì cần reversal và delta ra sao.
<!-- DOCX_P1653 -->
Fields — Form backdated và future:
<!-- DOCX_TABLE_100 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả và Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Loại adjust | Dropdown | Có | Backdated hay future |
| 2 | Effective | Ngày | Có | Ngày hiệu lực hồi tố hoặc tương lai |
| 3 | Giá trị cũ | Tiền tệ | Tự động | Từ version cũ |
| 4 | Giá trị mới | Tiền tệ | Có | Giá trị đúng |
| 5 | Chênh lệch | Tiền tệ | Tự động | Số cần payback |
| 6 | Kỳ payback | Tháng | Tự động | Kỳ trả và thu |
| 7 | Evidence | File | Có | Bằng chứng hồi tố |
| 8 | Exception approval | Reference | Khi sealed | Người duyệt exception |
| 9 | Future visibility | List | Khi future | Role được thấy future |
| 10 | Cancel và supersede hạn | Ngày | Khi future | Hạn hủy và thay thế |
| 11 | Version và reversal | Số | Tự động | Version mới và reversal link |
| 12 | Audit | Tự động | Tự động | Toàn bộ adjust |
<!-- DOCX_P1654 -->
Workflow: Backdated sealed cần exception, future cancel tới trước effective.
<!-- DOCX_P1655 -->
Ràng buộc chính: Không rewrite closed, version và reversal rõ, payback đúng kỳ, future visibility và cancel phải chốt, audit đầy đủ.
<!-- DOCX_P1656 -->
## Business Rules
<!-- DOCX_TABLE_101 -->
| Rule | Chi tiết |
| --- | --- |
| History đã duyệt | M02 lưu history đã duyệt theo effective date, chưa duyệt không tính payroll |
| Component | Base, grade và step, recurring allowance, one-time, bonus target, total package rõ, component chỉ ở payroll phải đánh dấu |
| Effective từng component | Mỗi component có effective-from và to, currency, amount và rate và formula, frequency, source, version, approval, gap và overlap phải chốt |
| Revision phân loại | Revision, promotion, merit, market, annual khác workflow và basis, merit cần rating, promotion cần history, market cần data |
| Allowance boundary | Allowance history ở M02, allowance input và retroactive ở M05, không nhập trùng |
| Multi-currency | Transaction currency, base currency, FX rate và source và date rõ, báo cáo theo currency đã chốt, rounding đã chốt |
| Mask | Compensation mask theo field và role, employee và manager và HR và payroll và auditor thấy current và future và historical khác nhau |
| Letter | Salary letter theo template company và language và type, signer, signature, password, watermark, retention phải chốt |
| Snapshot sealed | Payroll giữ snapshot và policy version để rerun và explain, history correction không rewrite closed |
| Payback | Backdated tạo version và reversal, chênh lệch trả và thu ở kỳ chốt, history trước correction còn truy xuất |
| Future | Future hiển thị cho role đã chốt, cancel và supersede tới trước effective, snapshot đã lấy thì reversal và delta |
| Canonical | Canonical source giữa adjustment và amendment và payroll result phải chốt, khác nhau thì reconciliation owner xử lý |
| Report | Before và after, absolute và phần trăm, compa-ratio, currency, reason, approver, effective date, ai export, audit download phải chốt |
| Migration | Lấy opening current hay toàn history phải chốt, legacy component và currency và source thiếu thì map và default và sign-off phải chốt |
| Golden compensation | Promotion kèm salary, future increase bị hủy, backdate sau payroll, concurrent hai currency, correction không rewrite closed payslip phải có expected |
<!-- DOCX_P1657 -->
Ghi chú — cần khách hàng xác nhận: compensation data được mask theo field và role nào, employee và manager và HR và payroll và auditor thấy current và future và historical values khác nhau ra sao, report cần before và after amount và absolute và phần trăm change và compa-ratio và currency và reason và approver và effective date nào và ai được export và audit download.
<!-- DOCX_P1658 -->
Ghi chú — cần khách hàng xác nhận: migration lấy opening current record hay toàn effective history, legacy component và currency và source thiếu dữ liệu được map và default và sign-off thế nào, golden cases gồm promotion kèm salary và future increase bị hủy và backdate sau payroll và concurrent assignment hai currency và correction không rewrite closed payslip phải cho kết quả nào.
<!-- DOCX_P1659 -->
## Email Notifications
<!-- DOCX_TABLE_102 -->
| Sự kiện | To | CC |
| --- | --- | --- |
| Đề xuất revision | HR Manager duyệt | HR tạo |
| Duyệt revision | Employee, payroll | HR, manager |
| Salary letter phát hành | Employee | HR |
| Backdated exception | Người duyệt exception | HR, payroll |
| Future sắp effective | HR, payroll | Employee, manager |
| Snapshot kỳ sealed | Payroll, FIN | HR Manager |
| Payback tạo | Employee, payroll | HR, FIN |
| Boundary chênh lệch | Reconciliation owner | HR Manager, payroll |
<!-- DOCX_P1660 -->
## Báo cáo
<!-- DOCX_TABLE_103 -->
| STT | Báo cáo | Người xem | Nội dung |
| --- | --- | --- | --- |
| 1 | Salary history theo employee | HR, kiểm toán | Version, before và after, reason, approver, effective |
| 2 | Revision kỳ | HR Manager, GM | Theo loại revision, budget, effective |
| 3 | Allowance và bonus | HR, FIN | Frequency, effective, taxability |
| 4 | Multi-currency | FIN | Transaction và base, FX, rounding |
| 5 | Boundary đối chiếu | Kiểm toán, FIN | History và snapshot và payroll result và payback |
<!-- DOCX_P1661 -->
## Settings
<!-- DOCX_TABLE_104 -->
| STT | Chức năng | Người thao tác | Mô tả |
| --- | --- | --- | --- |
| 1 | Component catalog | HR Administrator | Base, allowance, bonus, frequency, taxability |
| 2 | Reason taxonomy | HR Manager | Lý do thay đổi lương |
| 3 | Letter template | HR Administrator | Mẫu theo company và language và type, signer, password |
| 4 | FX source | FIN | Nguồn tỉ giá, rounding, ngưỡng review |
| 5 | Boundary và canonical | HR Manager và FIN | Boundary M02 và M05, canonical source, reconciliation owner |
<!-- DOCX_P1662 -->
## Phụ thuộc
<!-- DOCX_P1663 -->
Phụ thuộc workflow và document và signature dùng chung.
<!-- DOCX_P1664 -->
Phụ thuộc employee profile và work history khi promotion và transfer.
<!-- DOCX_P1665 -->
Cung cấp snapshot cho payroll input và calculation.
<!-- DOCX_P1666 -->
Liên quan contract salary basis đối chiếu canonical.
<!-- DOCX_P1667 -->
Danh mục Di chuyển Dữ liệu Lịch sử từ hệ thống cũ (iHRP Data Migration Scope), đóng vai trò là cấu trúc lược đồ đích (Destination Schema) để tiếp nhận toàn bộ các bảng dữ liệu lịch sử được chuyển đổi từ hệ thống iHRP bao gồm:
<!-- DOCX_P1668 -->
Thông tin nhân sự (Staff information): Toàn bộ hồ sơ nhân viên hiện tại và nhân viên đã nghỉ việc (archive).
<!-- DOCX_P1669 -->
Lịch sử Lương & Phụ cấp (Salary and Allowance history): Dữ liệu các đợt điều chỉnh lương, mức phụ cấp theo từng thời kỳ.
<!-- DOCX_P1670 -->
Thư viện bản mô tả công việc (JD library): Thư viện mẫu bản mô tả công việc theo từng vị trí chức danh.
<!-- DOCX_P1671 -->
Quá trình công tác (Staff work experience / Working record): Lịch sử điều chuyển, bổ nhiệm, luân chuyển công việc.
<!-- DOCX_P1672 -->
Trình độ & Bằng cấp chuyên môn (Staff education qualifications): Bằng cấp học vấn, chứng chỉ an toàn, giấy phép hành nghề.
<!-- DOCX_P1673 -->
Thông tin người phụ thuộc (Dependent information): Hồ sơ thân nhân đăng ký giảm trừ gia cảnh thuế TNCN."
