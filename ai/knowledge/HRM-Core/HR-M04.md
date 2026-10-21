---
id: "HR-M04"
title: "Module 04 - Quản lý Tiền lương và Phúc lợi (URD V5)"
owner: "Seleton-VN"
status: "APPROVED"
project: HRM-Core
---
# M04 — Time Attendance and Monthly Timesheet URD V5 — Markdown source mirror

> This file is generated from the supplied external DOCX. The original DOCX is intentionally not stored in this repository; this Markdown mirror, provenance and versioned assets are the repository evidence.

- Source ID: `SRC-M04-URD-V5`
- Origin: Project owner supplied updated detailed URD; customer/official sign-off cần xác nhận
- Source filename: `M04_URD_V5.docx`
- Original DOCX: external source under `Downloads/`; not stored in repo
- SHA-256: `d21d56a4f052c4138b17477e241120bb79b19693f6c1f7d2f425981e391c0dc4`
- Top-level paragraphs: `1732`
- Top-level tables: `91`
- Embedded media files: `8`
- Image references: `8`
- Customer-confirmation markers: `41`
- Status: `Draft source / semantic reconciliation required`

## Embedded media

- [image1.png](assets-v5/image1.png)
- [image2.png](assets-v5/image2.png)
- [image3.png](assets-v5/image3.png)
- [image4.png](assets-v5/image4.png)
- [image5.png](assets-v5/image5.png)
- [image6.png](assets-v5/image6.png)
- [image7.png](assets-v5/image7.png)
- [image8.png](assets-v5/image8.png)

## Document blocks

<!-- DOCX_P0002 -->
HỆ THỐNG QUẢN LÝ NHÂN SỰ (HRM)
<!-- DOCX_P0003 -->
TÀI LIỆU ĐẶC TẢ YÊU CẦU NGƯỜI DÙNG
<!-- DOCX_P0004 -->
Module M04 — Chấm công, Đơn từ & Bảng công tháng
<!-- DOCX_P0005 -->
Sub-modules: M04.01 Quản lý Nghỉ phép · M04.02 Quản lý Làm thêm giờ · M04.03 Công tác Cá nhân
<!-- DOCX_TABLE_001 -->
| Dự án | Hệ thống Quản lý Nhân sự (HRM) |
| --- | --- |
| Module | M04 — Chấm công, Đơn từ & Bảng công tháng |
| Tài liệu | URD — Sub-modules M04.01 / M04.02 / M04.03 |
| Phiên bản | 1.0 (Draft) |
| Ngày | 2026-08-08 |
| Tác giả | Nguyen Duy |
| Trạng thái | Draft — chờ khách hàng confirm các mục [TBD] |
| Nguồn | HRM Requirements v4 §7.1–7.3; bộ câu hỏi Q-LEV-* / Q-OT-* / Q-TRV-*; phân tích team |
<!-- DOCX_P0007 -->
Bảo mật — chỉ phục vụ review nội bộ
<!-- DOCX_P0009 -->
# Mục lục
<!-- DOCX_P0010 -->
Mục lục 2
<!-- DOCX_P0011 -->
1. Giới thiệu 5
<!-- DOCX_P0012 -->
1.1 Mục đích 5
<!-- DOCX_P0013 -->
1.2 Quy ước tài liệu 5
<!-- DOCX_P0014 -->
1.3 Tài liệu tham chiếu 5
<!-- DOCX_P0015 -->
2. Actors & Workflow dùng chung 6
<!-- DOCX_P0016 -->
2.1 Actors dùng chung 6
<!-- DOCX_P0017 -->
2.2 Hai họ workflow duyệt 6
<!-- DOCX_P0018 -->
2.3 Cấu trúc tổ chức, làm đơn hộ & ủy quyền 7
<!-- DOCX_P0019 -->
3. M04.01 — Quản lý Nghỉ phép 8
<!-- DOCX_P0020 -->
3.1 Mục đích 8
<!-- DOCX_P0021 -->
3.2 Actors 8
<!-- DOCX_P0022 -->
3.3 Sơ đồ Workflow 8
<!-- DOCX_P0023 -->
3.4 Workflow duyệt 8
<!-- DOCX_P0024 -->
3.5 Use Cases 9
<!-- DOCX_P0025 -->
3.5.1 Tạo đơn nghỉ phép (Create Leave Application) 9
<!-- DOCX_P0026 -->
3.5.2 Submit đơn nghỉ phép 11
<!-- DOCX_P0027 -->
3.5.3 Rút đơn nghỉ phép (Recall) 11
<!-- DOCX_P0028 -->
3.5.4 Sửa lại đơn bị từ chối/hủy (Revise) 11
<!-- DOCX_P0029 -->
3.5.5 Tạo đơn hủy nghỉ (Leave Cancellation) 12
<!-- DOCX_P0030 -->
3.5.6 Xem balance & entitlement nghỉ phép 12
<!-- DOCX_P0031 -->
3.5.7 Xem lịch sử nghỉ & lịch nghỉ phòng ban 13
<!-- DOCX_P0032 -->
3.5.8 Xuất form nghỉ phép PDF 13
<!-- DOCX_P0033 -->
3.5.9 Duyệt / Từ chối đơn nghỉ phép 13
<!-- DOCX_P0034 -->
3.5.10 Duyệt / Từ chối đơn hủy nghỉ 14
<!-- DOCX_P0035 -->
3.5.11 Duyệt carry-over phép tồn 14
<!-- DOCX_P0036 -->
3.5.12 Cut-off phép chưa dùng 14
<!-- DOCX_P0037 -->
3.5.13 Cấu hình loại phép & policy 15
<!-- DOCX_P0038 -->
3.5.14 Quản lý entitlement nghỉ phép 15
<!-- DOCX_P0039 -->
3.5.15 Quản lý job carry-over & forfeit 15
<!-- DOCX_P0040 -->
3.5.16 Xem báo cáo nghỉ phép 15
<!-- DOCX_P0041 -->
3.5.17 Gửi email thông báo 16
<!-- DOCX_P0042 -->
3.5.18 Ghi nhận phép đã duyệt vào Bảng công tháng 16
<!-- DOCX_P0043 -->
3.5.19 Tự động cộng entitlement theo thâm niên 16
<!-- DOCX_P0044 -->
3.6 Business Rules 17
<!-- DOCX_P0045 -->
3.7 Ma trận Email thông báo 18
<!-- DOCX_P0046 -->
3.8 Báo cáo 18
<!-- DOCX_P0047 -->
3.9 Thiết lập (Settings) 19
<!-- DOCX_P0048 -->
3.10 Phụ thuộc 19
<!-- DOCX_P0049 -->
4. M04.02 — Quản lý Làm thêm giờ 20
<!-- DOCX_P0050 -->
4.1 Mục đích 20
<!-- DOCX_P0051 -->
4.2 Actors 20
<!-- DOCX_P0052 -->
4.3 Sơ đồ Workflow 20
<!-- DOCX_P0053 -->
4.4 Workflow duyệt 20
<!-- DOCX_P0054 -->
4.5 Use Cases 21
<!-- DOCX_P0055 -->
4.5.1 Tạo đơn OT 21
<!-- DOCX_P0056 -->
4.5.2 Submit đơn OT 23
<!-- DOCX_P0057 -->
4.5.3 Rút đơn OT (Recall) 23
<!-- DOCX_P0058 -->
4.5.4 Hủy đơn OT (Cancel) 23
<!-- DOCX_P0059 -->
4.5.5 Xem danh sách / lịch sử đơn OT 24
<!-- DOCX_P0060 -->
4.5.6 Xem giờ OT tích lũy 24
<!-- DOCX_P0061 -->
4.5.7 Xuất form OT PDF 24
<!-- DOCX_P0062 -->
4.5.8 Duyệt / Từ chối đơn OT (Full Level) 24
<!-- DOCX_P0063 -->
4.5.9 HR Verify & Confirm đơn OT 25
<!-- DOCX_P0064 -->
4.5.10 Kiểm tra hạn mức OT 25
<!-- DOCX_P0065 -->
4.5.11 Tính hệ số & tiền OT 25
<!-- DOCX_P0066 -->
4.5.12 Gửi email thông báo 25
<!-- DOCX_P0067 -->
4.5.13 Ghi nhận OT đã duyệt vào Bảng công tháng 25
<!-- DOCX_P0068 -->
4.5.14 Cung cấp breakdown OT cho Phân hệ Lương 26
<!-- DOCX_P0069 -->
4.5.15 Cấu hình bảng hệ số OT 26
<!-- DOCX_P0070 -->
4.5.16 Cấu hình hạn mức OT 26
<!-- DOCX_P0071 -->
4.5.17 Xem báo cáo OT 26
<!-- DOCX_P0072 -->
4.6 Business Rules 27
<!-- DOCX_P0073 -->
4.7 Ma trận Email thông báo 28
<!-- DOCX_P0074 -->
4.8 Báo cáo 28
<!-- DOCX_P0075 -->
4.9 Thiết lập (Settings) 28
<!-- DOCX_P0076 -->
4.10 Phụ thuộc 29
<!-- DOCX_P0077 -->
5. M04.03 — Công tác Cá nhân 30
<!-- DOCX_P0078 -->
5.1 Mục đích 30
<!-- DOCX_P0079 -->
5.2 Actors 30
<!-- DOCX_P0080 -->
5.3 Sơ đồ Workflow 30
<!-- DOCX_P0081 -->
5.4 Workflow duyệt 31
<!-- DOCX_P0082 -->
5.5 Use Cases 31
<!-- DOCX_P0083 -->
5.5.1 Tạo đơn công tác 31
<!-- DOCX_P0084 -->
5.5.2 Submit đơn công tác 33
<!-- DOCX_P0085 -->
5.5.3 Rút đơn công tác (Recall) 33
<!-- DOCX_P0086 -->
5.5.4 Hủy đơn công tác (Cancel) 33
<!-- DOCX_P0087 -->
5.5.5 Khai báo nhu cầu hậu cần 34
<!-- DOCX_P0088 -->
5.5.6 Xem danh sách / lịch sử đơn công tác 34
<!-- DOCX_P0089 -->
5.5.7 Xuất form công tác PDF / Email 34
<!-- DOCX_P0090 -->
5.5.8 Duyệt / Từ chối đơn công tác 34
<!-- DOCX_P0091 -->
5.5.9 Kiểm tra ngày công tác 35
<!-- DOCX_P0092 -->
5.5.10 Phân loại ngày Onshore / Offshore / Business 35
<!-- DOCX_P0093 -->
5.5.11 Gửi email thông báo 35
<!-- DOCX_P0094 -->
5.5.12 Ghi nhận ngày công tác đã duyệt vào Bảng công tháng 35
<!-- DOCX_P0095 -->
5.5.13 Kiểm tra chứng chỉ offshore 35
<!-- DOCX_P0096 -->
5.5.14 Quản lý bảo hiểm & chi phí chuyến đi (PIC) 36
<!-- DOCX_P0097 -->
5.5.15 Cấu hình phụ cấp & policy công tác 36
<!-- DOCX_P0098 -->
5.5.16 Xem báo cáo công tác 36
<!-- DOCX_P0099 -->
5.6 Business Rules 36
<!-- DOCX_P0100 -->
5.7 Ma trận Email thông báo 37
<!-- DOCX_P0101 -->
5.8 Báo cáo 37
<!-- DOCX_P0102 -->
5.9 Thiết lập (Settings) 38
<!-- DOCX_P0103 -->
5.10 Phụ thuộc 38
<!-- DOCX_P0106 -->
# Giới thiệu
<!-- DOCX_P0107 -->
## Mục đích
<!-- DOCX_P0108 -->
Tài liệu này định nghĩa yêu cầu người dùng cho 3 sub-module đầu của module M04 — Chấm công, Đơn từ & Bảng công tháng:
<!-- DOCX_P0109 -->
M04.01 — Quản lý Nghỉ phép: đơn nghỉ phép, hạn mức phép năm, chuyển phép tồn (carry-over), hủy nghỉ, phê duyệt và ghi nhận vào bảng công tháng.
<!-- DOCX_P0110 -->
M04.02 — Quản lý Làm thêm giờ (OT): đơn OT (ca ngày/ca đêm), bảng hệ số OT, kiểm soát hạn mức, luồng duyệt Full Level, HR review và ghi nhận vào bảng công tháng.
<!-- DOCX_P0111 -->
M04.03 — Công tác Cá nhân: đơn đi công tác, mục đích chuyến đi / Cost Owner (HL, HV, HLHV), phân loại onshore/offshore, nhu cầu hậu cần, luồng duyệt Full Level và ghi nhận vào bảng công tháng.
<!-- DOCX_P0112 -->
Ghi chú: màn hình chính của app hiển thị 4 nút chức năng — Travel, Overtime, Training, Timesheet; bảng công tháng hiển thị các dòng man-hour: Normal Working (HL, HV, Project), Offshore, Related Parties, Others (Annual Leave, Sick, Unpaid, Standby) và dòng Overtime ở dưới cùng. Chi tiết đầy đủ thuộc phạm vi Bảng công tháng (M04.07).
<!-- DOCX_P0113 -->
## Quy ước tài liệu
<!-- DOCX_P0114 -->
Mỗi sub-module được cấu trúc: Purpose → Actors → Workflow Diagram → Approval Workflow → Use Cases (mỗi use case 1 mục riêng, kèm mô tả, field, workflow và ràng buộc) → Business Rules → Email Notifications → Reports → Settings → Dependencies.
<!-- DOCX_P0115 -->
Mỗi use case là một mục tự chứa: Giải thích (use case là gì, phục vụ ai), Mô tả (actor, trigger, điều kiện trước, luồng chính, điều kiện sau, ngoại lệ), Fields (field của màn hình/form thuộc use case đó), Workflow (chuỗi duyệt riêng, hoặc "không cần duyệt" với các UC xem/xuất), và Constraints (ràng buộc chính viết bằng lời văn).
<!-- DOCX_P0116 -->
Các dòng ghi chú màu đỏ đánh dấu những điểm cần khách hàng xác nhận. Khi đã xác nhận, chỉ cần sửa đúng dòng ghi chú đó.
<!-- DOCX_P0117 -->
## Tài liệu tham chiếu
<!-- DOCX_TABLE_002 -->
| Tài liệu |
| --- |
| HRM Requirements v4 — HR prepared.pdf, Mục 7.1–7.3 |
| Bộ câu hỏi khách hàng — Quản lý Nghỉ phép / Làm thêm giờ / Công tác |
| Phân tích team — hr/docs/requirements/04-time-and-attendance/ (nghỉ phép, OT, công tác) |
| Workflow duyệt To Line Manager & Full Level (module dùng chung M01) |
| Yêu cầu Bảng công tháng (module dùng chung M04) |
| Yêu cầu Module Lương (module dùng chung M05) |
<!-- DOCX_P0119 -->
# Actors & Workflow dùng chung
<!-- DOCX_P0120 -->
## Actors dùng chung
<!-- DOCX_TABLE_003 -->
| STT | Actor | Vai trò |
| --- | --- | --- |
| 1 | Nhân viên (Employee/Staff) | Tạo và submit đơn nghỉ phép / OT / công tác; recall, revise, cancel; xem dữ liệu của mình |
| 2 | Supervisor / Group Leader | Người duyệt cấp đầu (nếu có) cho nhân viên thuộc quyền |
| 3 | Deputy Line Manager (DLM) | Cấp duyệt tiếp theo, tùy theo reporting line |
| 4 | Line Manager (LM) | Cấp duyệt; cấp cuối của workflow To Line Manager |
| 5 | Deputy General Manager (DGM) | Cấp duyệt cho originator cấp cao |
| 6 | General Manager (GM) | Cấp duyệt cuối của workflow Full Level |
| 7 | HR (Administrator / Manager) | Review/reject OT; cấu hình policy, entitlement, rate, limits; chạy job; xem báo cáo; duyệt carry-over / cut-off |
| 8 | Bảng công tháng | Hệ thống ngoài nhận dữ liệu auto-post từ các đơn đã duyệt |
| 9 | Phân hệ Lương | Hệ thống ngoài nhận số liệu nghỉ phép / OT / phụ cấp để tính lương |
| 10 | PIC Hậu cần | (Công tác) cập nhật chi phí hậu cần / bảo hiểm du lịch trên đơn — vai trò cần khách hàng xác nhận |
<!-- DOCX_P0121 -->
## Approved workflow
<!-- DOCX_TABLE_004 -->
| Họ | Chuỗi duyệt | Áp dụng cho |
| --- | --- | --- |
| To Line Manager | Originator → Supervisor (nếu có) → DLM (nếu có) → LM; originator cấp cao bắt đầu cao hơn (DLM→LM→DGM→GM; LM→DGM→GM; DGM→GM) | M04.01 Nghỉ phép |
| Full Level | Originator → Supervisor (nếu có) → DLM (nếu có) → LM → DGM → GM (Final Approve); điểm bắt đầu theo cấp originator; theo policy phải duyệt tới Management | M04.02 OT, M04.03 Công tác |
<!-- DOCX_P0122 -->
Ghi chú — cần khách hàng xác nhận: trường hợp GM đồng thời là người tạo đơn có được tự duyệt không, và cơ chế ủy quyền duyệt khi Line Manager đi vắng.
<!-- DOCX_P0123 -->
Quy tắc chung: reject ở bất kỳ cấp nào → đơn về trạng thái Rejected tại originator; originator có thể revise (hệ thống clone thành bản draft mới liên kết bản cũ); duyệt ở cấp cao nhất = Final Approve → dữ liệu được ghi vào bảng công tháng.
<!-- DOCX_P0124 -->
## Cấu trúc tổ chức, làm đơn hộ & ủy quyền
<!-- DOCX_P0125 -->
Cấu trúc tổ chức (ảnh hưởng chuỗi duyệt và phân bổ chi phí)
<!-- DOCX_P0126 -->
Mỗi phòng ban có một Trưởng phòng (LM) và hai thư ký (phó phòng); vị trí Phó Tổng (DGM) có thể có tối đa hai người.
<!-- DOCX_P0127 -->
Tổ chức có các đơn vị gọi là GR (còn gọi là organization unit — OU), nằm dưới phòng Kế toán (FIN); mỗi đơn vị có cờ phân biệt GR vs. phòng ban thường (VD loại OU: FIN, MAN, GR).
<!-- DOCX_P0128 -->
Phân bổ chi phí/phụ cấp đôi khi theo cá nhân (Per) và đôi khi theo OU, tùy tình huống.
<!-- DOCX_P0129 -->
Làm đơn hộ (on-behalf)
<!-- DOCX_P0130 -->
Thư ký — hoặc bất kỳ nhân viên nào — có thể tạo và submit đơn hộ người khác; người tạo thực tế luôn được lưu lại (audit trail) để truy vết.
<!-- DOCX_P0131 -->
Mặc định thư ký của sếp được phép làm hộ; UI không cần hiển thị avatar của sếp.
<!-- DOCX_P0132 -->
Email khi làm đơn hộ: TO = người được làm hộ (sếp/người nhờ); CC = người thực hiện (thư ký/người làm giúp).
<!-- DOCX_P0133 -->
Ủy quyền — hai loại
<!-- DOCX_P0134 -->
Ủy quyền chức năng: gán từng chức năng cho người khác (mặc định ủy quyền toàn bộ; giới hạn chi tiết sẽ làm sau).
<!-- DOCX_P0135 -->
Ủy quyền pháp lý: chuyển thẩm quyền ký (giá trị pháp lý).
<!-- DOCX_P0136 -->
Mọi thao tác do người được ủy quyền thực hiện đều được ghi lại (audit).
<!-- DOCX_P0137 -->
Khi một Quản lý (ví dụ Admin Manager / Line Manager) thực hiện Ủy quyền (Delegation) trên EAP cho nhân viên cấp dưới duyệt thay trong thời gian vắng mặt:
<!-- DOCX_P0138 -->
Quyền hạn được phép: Người được ủy quyền được phép đăng nhập và phê duyệt các đơn xin Nghỉ phép (Leave), đơn Làm thêm giờ (OT), đơn Công tác (Travel) thay cho Quản lý.
<!-- DOCX_P0139 -->
Ràng buộc chặn bảo mật: Hệ thống HRM bắt buộc phải chặn tuyệt đối, không cho người được ủy quyền truy cập vào thông tin Lương và Phụ cấp (Salary & Allowance information) của nhân sự khác, vì chính sách bảo mật này do ứng dụng HRM quản lý (permissions are defined in application's rules/policies).
<!-- DOCX_P0140 -->
Audit Trail: Mọi hành động của người nhận ủy quyền phải được hệ thống ghi log rõ ràng dưới định danh: User B on behalf of User A.
<!-- DOCX_P0141 -->
Chuyển người duyệt (reassignment)
<!-- DOCX_P0142 -->
Nếu người duyệt nghỉ việc, admin có thể chuyển quyền duyệt sang người khác (chuyển vĩnh viễn); toàn bộ đơn đang chờ duyệt của người cũ được chuyển sang người duyệt mới.
<!-- DOCX_P0143 -->
Khác với ủy quyền tạm thời khi người duyệt nghỉ phép.
<!-- DOCX_P0144 -->
Ghi chú — cần khách hàng xác nhận: khi phòng có hai DGM, cả hai cùng duyệt hay chỉ cần một người duyệt; luồng "GM duyệt → quay về LM phòng đó xác nhận/ghi nhận" đã chốt cho đơn nghỉ phép— có áp dụng cho OT/công tác hay không vẫn cần xác nhận.
<!-- DOCX_P0146 -->
# M04.01 — Quản lý Nghỉ phép
<!-- DOCX_P0147 -->
## Mục đích
<!-- DOCX_P0148 -->
Quản lý toàn bộ vòng đời đơn nghỉ phép: đơn nhiều ngày (Sáng 4h / Chiều 4h / Cả ngày 8h), một loại phép mỗi đơn, hạn mức phép theo năm (Expat 28 ngày, NS/NDH 15 ngày, +1 ngày mỗi 5 năm thâm niên), carry-over và forfeit, hủy nghỉ, phê duyệt theo workflow To Line Manager, ghi nhận phép đã duyệt vào bảng công tháng, báo cáo và thiết lập.
<!-- DOCX_P0149 -->
Quy tắc then chốt: phép chỉ được ghi nhận/trừ vào bảng công tháng sau khi được Final Approve ở cấp cao nhất; mọi thay đổi sau khi đã ghi phải qua cơ chế đảo bút toán (reversal/correction), không xóa trực tiếp.
<!-- DOCX_P0150 -->
## Actors
<!-- DOCX_P0151 -->
Nhân viên, các cấp duyệt (Supervisor, DLM, LM, DGM, GM), HR, Bảng công tháng và Phân hệ Lương — xem Mục 2.1.
<!-- DOCX_P0152 -->
## Sơ đồ Workflow
<!-- DOCX_P0153 -->
![Embedded DOCX image image1.png](assets-v5/image1.png)
<!-- DOCX_P0154 -->
Hình 1: Luồng duyệt đơn nghỉ phép
<!-- DOCX_P0155 -->
## Workflow duyệt
<!-- DOCX_P0156 -->
Workflow To Line Manager; điểm bắt đầu theo cấp originator:
<!-- DOCX_TABLE_005 -->
| Cấp originator | Chuỗi duyệt |
| --- | --- |
| Nhân viên thường | Supervisor (nếu có) → DLM (nếu có) → Line Manager |
| Supervisor / Group Leader | DLM (nếu có) → Line Manager |
| Deputy Line Manager | LM → DGM → GM |
| Line Manager | DGM → GM |
| DGM | GM |
<!-- DOCX_P0157 -->
Approve → chuyển approver kế tiếp; Reject (bắt buộc nhập lý do) → đơn về Rejected tại originator.
<!-- DOCX_P0158 -->
Recall cho phép bất kỳ lúc nào trước final approval.
<!-- DOCX_P0159 -->
Final Approve → Approved → auto-post vào Bảng công tháng.
<!-- DOCX_P0160 -->
Khi người duyệt cuối là GM (đơn của cấp DLM/LM), sau khi GM duyệt hệ thống gửi thông báo quay về LM phòng đó xác nhận/ghi nhận (luồng cấu hình được).
<!-- DOCX_P0161 -->
Leave Cancellation đi cùng workflow To Line Manager như đơn xin nghỉ.
<!-- DOCX_P0162 -->
Approver được resolve theo reporting line tại thời điểm submit.
<!-- DOCX_P0163 -->
Làm đơn hộ, ủy quyền (hai loại) và chuyển người duyệt — xem Mục 2.3; áp dụng cho mọi workflow đơn trong module này.
<!-- DOCX_P0164 -->
State machine: `Draft → Submitted → In Review (từng cấp) → Approved / Rejected; Recalled → Draft; Cancelled (sau approved, qua Leave Cancellation)`.
<!-- DOCX_P0165 -->
## Use Cases
<!-- DOCX_P0166 -->
19 use case dưới đây quy về một số ít màn hình — nhiều use case dùng chung 1 màn hình (nút/trạng thái khác nhau), còn các use case hệ thống thì không có màn hình:
<!-- DOCX_TABLE_006 -->
| STT | Use cases | Màn hình / UI |
| --- | --- | --- |
| 1 | Tạo đơn | Form đơn nghỉ phép (nút thay đổi theo trạng thái đơn) |
| 2 | Submit | Form đơn nghỉ phép (nút thay đổi theo trạng thái đơn) |
| 3 | Recall | Form đơn nghỉ phép (nút thay đổi theo trạng thái đơn) |
| 4 | Revise | Form đơn nghỉ phép (nút thay đổi theo trạng thái đơn) |
| 5 | Tạo đơn hủy nghỉ | Form hủy nghỉ |
| 6 | Xem balance | Màn hình Leave Balance (cũng hiển thị ngay trong form) |
| 7 | Xem lịch sử / lịch phòng ban | Màn hình Leave History + Departmental Calendar |
| 8 | Xuất PDF | Nút trên mọi màn hình list/detail |
| 9 | Duyệt/Từ chối đơn | Màn hình danh sách chờ duyệt dùng chung (lọc theo loại) |
| 10 | Duyệt/Từ chối đơn hủy | Màn hình danh sách chờ duyệt dùng chung (lọc theo loại) |
| 11 | Duyệt carry-over | Màn hình Carry-over (HR) |
| 12 | Cut-off | Nút trên màn hình Entitlement |
| 13 | Cấu hình loại phép/policy | Màn hình Leave Settings (HR) |
| 14 | Quản lý entitlement | Màn hình Entitlement (HR) |
| 15 | Job carry-over & forfeit | Job nền + màn hình xem preview |
| 16 | Xem báo cáo | Màn hình báo cáo Leave History + Departmental |
| 17 | Email | Hệ thống — không có màn hình |
| 18 | Ghi bảng công | Hệ thống — không có màn hình |
| 19 | Tích lũy phép | Hệ thống — không có màn hình |
<!-- DOCX_P0167 -->
→ 10 màn hình tổng cộng (Nhân viên 5 · Approver 1 · HR/Admin 4) + 3 use case hệ thống nền.
<!-- DOCX_P0168 -->
### Tạo đơn nghỉ phép (Create Leave Application)
<!-- DOCX_P0169 -->
Giải thích: Nhân viên soạn đơn nghỉ phép cho một hoặc nhiều ngày (có thể không liên tục) của một loại phép, chọn buổi Sáng/Chiều/Cả ngày cho từng ngày; hệ thống hiển thị balance của loại phép đã chọn.
<!-- DOCX_P0170 -->
Mô tả:
<!-- DOCX_P0171 -->
Actor: Nhân viên
<!-- DOCX_P0172 -->
Trigger: Nhân viên cần nghỉ phép; chọn "Leave Application → New".
<!-- DOCX_P0173 -->
Điều kiện trước: Nhân viên tồn tại trong hệ thống; có entitlement hợp lệ cho loại phép đã chọn; ngày nghỉ nằm trong phạm vi cho phép (không nghỉ ngày quá khứ — xem ghi chú đỏ bên dưới).
<!-- DOCX_P0174 -->
Luồng chính:
<!-- DOCX_P0175 -->
Chọn Year (mặc định năm hiện tại).
<!-- DOCX_P0176 -->
Chọn Leave Type → hệ thống hiển thị Total Entitlement / Taken / Balance.
<!-- DOCX_P0177 -->
Nhập From/To date hoặc chọn ngày trên lịch.
<!-- DOCX_P0178 -->
Với từng ngày chọn Full Day (8h) / Morning (4h) / Afternoon (4h).
<!-- DOCX_P0179 -->
Hệ thống tính tổng giờ/ngày và kiểm tra balance.
<!-- DOCX_P0180 -->
Nhập Reason (bắt buộc); đính kèm chứng từ nếu loại phép yêu cầu.
<!-- DOCX_P0181 -->
Lưu Draft hoặc Submit.
<!-- DOCX_P0182 -->
Điều kiện sau: Draft được lưu; khi Submit, đơn vào workflow và balance được reserve.
<!-- DOCX_P0183 -->
Ngoại lệ: Balance không đủ → cảnh báo và chặn submit; trường hợp balance âm — xem ghi chú đỏ bên dưới. Trùng với đơn khác đang Submitted → cảnh báo/chặn — xem ghi chú đỏ bên dưới.
<!-- DOCX_P0184 -->
Làm đơn hộ: đơn có thể được thư ký (hoặc nhân viên khác) tạo hộ người xin nghỉ; người tạo thực tế luôn được lưu.
<!-- DOCX_P0185 -->
Ghi chú — cần khách hàng xác nhận: khung giờ cụ thể của buổi sáng/chiều (theo schedule của công ty) và việc cho phép nghỉ ngày quá khứ. Balance có được phép âm không (nghỉ trước khi đủ phép), và cách xử lý khi hai đơn trùng ngày.
<!-- DOCX_P0186 -->
Fields — Form đơn nghỉ phép:
<!-- DOCX_TABLE_007 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Year | Số (YYYY) | Có | Mặc định năm hiện tại; phép của năm nay không dùng cho năm sau |
| 2 | Leave Type | Dropdown | Có | Một đơn chỉ một loại phép; danh sách lọc theo policy |
| 3 | Total Entitlement | Số (ngày) | Hiển thị | Entitlement của loại phép trong năm |
| 4 | Total Taken (trước đơn này) | Số (ngày) | Hiển thị | Số ngày đã dùng |
| 5 | Balance | Số (ngày) | Hiển thị | Entitlement − Taken − Reserved |
| 6 | From Date | Ngày | Có | Ngày bắt đầu |
| 7 | To Date | Ngày | Có | Phải ≥ From Date |
| 8 | Chi tiết ngày nghỉ | Grid (Date, Period, Hours) | Có | Từng dòng: Full Day / Morning / Afternoon; ngày không liên tục được phép |
| 9 | Tổng ngày / Tổng giờ | Số | Tự tính | Đơn vị tối thiểu 4 giờ |
| 10 | Reason | Text (500) | Có | Lý do nghỉ |
| 11 | Attachment (chứng từ) | File | Theo loại phép | Bắt buộc/tùy chọn theo cấu hình loại phép |
| 12 | Số điện thoại liên hệ | Chuỗi | Không | Tùy chọn |
| 13 | Remarks | Text | Không | Ghi chú thêm |
| 14 | Status | Enum | Tự động | Draft, Submitted, In Review, Approved, Rejected, Cancelled, Recalled |
| 15 | Liên kết bản trước | Reference | Tự động | Hiển thị khi đơn là bản revise clone (3.5.4) |
| 16 | Người tạo / Tạo hộ (On-behalf) | Reference | Tự động | Người tạo thực tế luôn được lưu (audit); mặc định thư ký được tạo hộ cho sếP. |
<!-- DOCX_P0187 -->
Workflow: Không cần duyệt khi tạo — lưu Draft hoặc Submit qua 3.5.2 (chuỗi To Line Manager, Mục 3.4).
<!-- DOCX_P0188 -->
Ràng buộc chính:
<!-- DOCX_P0189 -->
Đơn vị tối thiểu 4 giờ; một đơn chỉ một loại phép; nhiều ngày không liên tục được phép nhưng duyệt/từ chối toàn bộ cùng lúc; balance phải đủ; ngày nghỉ kiểm tra theo lịch lễ/cuối tuần. Cơ chế khấu trừ phép trong Quý 1 (FIFO Deduction Logic):
<!-- DOCX_P0190 -->
Đối với các đơn nghỉ phép phát sinh trong khoảng thời gian từ ngày 01/01 đến hết ngày 31/03 của năm tài chính, hệ thống tự động áp dụng cơ chế khấu trừ ưu tiên: cấn trừ vào Quỹ phép tồn năm trước đã được duyệt (Carry-over Balance) trước.
<!-- DOCX_P0191 -->
Chỉ khi số dư phép tồn năm trước đã cấn trừ hết (về 0), hệ thống mới bắt đầu trừ tiếp vào Quỹ phép năm hiện tại (Current Year Entitlement).
<!-- DOCX_P0192 -->
Trường hợp đơn nghỉ phép bị từ chối (Rejected) hoặc hủy (Cancelled) trong Quý 1, số ngày nghỉ đã giữ/trừ sẽ được hoàn trả chính xác vào đúng quỹ phép ban đầu theo tỷ lệ đã trừ.
<!-- DOCX_P0193 -->
### Submit đơn nghỉ phép
<!-- DOCX_P0194 -->
Giải thích: Kiểm tra và nộp đơn nháp vào workflow duyệt; reserve balance phép.
<!-- DOCX_P0195 -->
Mô tả:
<!-- DOCX_P0196 -->
Actor: Nhân viên
<!-- DOCX_P0197 -->
Luồng chính:
<!-- DOCX_P0198 -->
Bấm Submit trên đơn nháp (hoặc ngay sau khi tạo).
<!-- DOCX_P0199 -->
Hệ thống validate toàn bộ ràng buộc. 3. Balance được reserve cho số giờ của đơn.
<!-- DOCX_P0200 -->
Resolve approver đầu tiên theo reporting line tại thời điểm submit.
<!-- DOCX_P0201 -->
Trạng thái → Submitted; email tới next approver (CC originator).
<!-- DOCX_P0202 -->
Điều kiện sau: Chờ duyệt; balance bị reserve; không sửa trực tiếp — chỉ Recall hoặc chờ duyệt.
<!-- DOCX_P0203 -->
Ngoại lệ: Validate fail → giữ Draft, hiển thị lỗi. Không có approver hợp lệ → chặn submit.
<!-- DOCX_P0204 -->
Ghi chú — cần khách hàng xác nhận: balance được reserve lúc submit hay chỉ khi final approve, và cách xử lý khi nhiều đơn nộp cùng lúc.
<!-- DOCX_P0205 -->
Workflow: Vào chuỗi To Line Manager (Mục 3.4).
<!-- DOCX_P0206 -->
Ràng buộc chính: Đơn phải qua toàn bộ kiểm tra trước khi nộp; balance được reserve khi submit và giải phóng khi đơn bị reject/cancel/recall.
<!-- DOCX_P0207 -->
### Rút đơn nghỉ phép (Recall)
<!-- DOCX_P0208 -->
Giải thích: Rút lại đơn đã submit nhưng chưa được duyệt ở cấp cao nhất.
<!-- DOCX_P0209 -->
Mô tả
<!-- DOCX_P0210 -->
Actor: Nhân viên
<!-- DOCX_P0211 -->
Điều kiện: Trạng thái Submitted/In Review và chưa final approve.
<!-- DOCX_P0212 -->
Luồng chính:
<!-- DOCX_P0213 -->
Chọn đơn → Recall.
<!-- DOCX_P0214 -->
Đơn về Draft/Recalled.
<!-- DOCX_P0215 -->
Giải phóng reserve balance.
<!-- DOCX_P0216 -->
Email cho các approver đã tham gia.
<!-- DOCX_P0217 -->
Ngoại lệ: Đã final approve → không cho Recall; phải dùng Leave Cancellation (3.5.5).
<!-- DOCX_P0218 -->
Workflow: Không cần duyệt — hiệu lực ngay.
<!-- DOCX_P0219 -->
Ràng buộc chính: chỉ được rút đơn trước final approval.
<!-- DOCX_P0220 -->
### Sửa lại đơn bị từ chối/hủy (Revise)
<!-- DOCX_P0221 -->
Giải thích: Tái sử dụng đơn bị Rejected/Cancelled bằng cách clone thành bản Draft mới liên kết bản cũ.
<!-- DOCX_P0222 -->
Mô tả:
<!-- DOCX_P0223 -->
Actor: Nhân viên
<!-- DOCX_P0224 -->
Luồng chính:
<!-- DOCX_P0225 -->
Chọn đơn Rejected/Cancelled → Revise.
<!-- DOCX_P0226 -->
Hệ thống clone thành Draft mới với dữ liệu cũ.
<!-- DOCX_P0227 -->
Liên kết bản mới với bản cũ (previous version) để đối chiếu.
<!-- DOCX_P0228 -->
Nhân viên chỉnh sửa và Submit lại → đơn mới đi qua workflow từ đầu.
<!-- DOCX_P0229 -->
Điều kiện sau: Lịch sử bản cũ giữ nguyên; bản mới có version reference.
<!-- DOCX_P0230 -->
Workflow: Clone → nộp lại chạy lại toàn bộ chuỗi duyệt (Mục 3.4).
<!-- DOCX_P0231 -->
Ràng buộc chính: bản cũ không bao giờ bị ghi đè; đơn sửa lại luôn chạy workflow từ đầu.
<!-- DOCX_P0232 -->
### Tạo đơn hủy nghỉ (Leave Cancellation)
<!-- DOCX_P0233 -->
Giải thích: Hủy buổi sáng/chiều/cả ngày của một hoặc nhiều ngày trong đơn nghỉ đã được duyệt.
<!-- DOCX_P0234 -->
Mô tả
<!-- DOCX_P0235 -->
Actor: Nhân viên
<!-- DOCX_P0236 -->
Trigger: Đã được duyệt nghỉ nhưng không thể nghỉ như kế hoạch.
<!-- DOCX_P0237 -->
Điều kiện trước: Đơn nguồn ở trạng thái Approved.
<!-- DOCX_P0238 -->
Luồng chính:
<!-- DOCX_P0239 -->
Chọn đơn Approved → Cancel Leave (hoặc tạo Leave Cancellation mới).
<!-- DOCX_P0240 -->
Loại phép cố định theo đơn nguồn.
<!-- DOCX_P0241 -->
Nhập From–To; hệ thống tự tính số ngày/giờ hủy được.
<!-- DOCX_P0242 -->
Chọn period theo từng ngày.
<!-- DOCX_P0243 -->
Nhập lý do, Submit.
<!-- DOCX_P0244 -->
Nhân viên nhập lý do hủy, bấm xác nhận Cancel. Hệ thống lập tức chuyển trạng thái đơn sang Cancelled (hoặc Partial Cancelled nếu chỉ hủy một số ngày) mà không yêu cầu cấp Quản lý phải bấm phê duyệt lại.
<!-- DOCX_P0245 -->
Hệ thống tự động hoàn trả số dư phép (release balance), tạo bút toán đảo trên bảng công tháng nếu đã ghi nhận, và gửi email thông báo (Notification) đến toàn bộ các cấp duyệt đã từng tham gia phê duyệt đơn ban đầu để nắm thông tin.
<!-- DOCX_P0246 -->
Ngoại lệ: Hủy sau khi payroll lock — xem ghi chú đỏ bên dưới.
<!-- DOCX_P0247 -->
Ghi chú — cần khách hàng xác nhận: việc có được hủy nghỉ sau khi kỳ lương đã khóa không.
<!-- DOCX_P0248 -->
Fields — Form hủy nghỉ:
<!-- DOCX_TABLE_008 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Đơn nghỉ nguồn | Reference | Có | Đơn Approved cần hủy |
| 2 | Leave Type | Dropdown | Có | Tự động từ đơn nguồn; cùng loại phép |
| 3 | From Date / To Date | Ngày | Có | Khoảng ngày hủy; tổng tự tính |
| 4 | Period theo từng ngày | Full Day / Morning / Afternoon | Có | Hủy theo buổi từng ngày |
| 5 | Reason | Text | Có | Lý do hủy |
| 6 | Status | Enum | Tự động | Như đơn nghỉ phép |
| 7 | Người tạo / Tạo hộ (On-behalf) | Reference | Tự động | Người tạo thực tế được lưu (audit); mặc định thư ký tạo hộ cho sếp — xem 2.3 |
<!-- DOCX_P0249 -->
Workflow: Không cần duyệt lại — chuyển trạng thái trực tiếp và gửi email thông báo.
<!-- DOCX_P0250 -->
Ràng buộc chính: chỉ hủy được ngày của đơn đã duyệt; loại phép khi hủy phải khớp đơn nguồn.
<!-- DOCX_P0251 -->
### Xem balance & entitlement nghỉ phép
<!-- DOCX_P0252 -->
Giải thích: Hiển thị entitlement, taken và balance theo loại phép, theo năm; hiển thị khi chọn loại phép và dưới dạng màn hình riêng.
<!-- DOCX_P0253 -->
Mô tả
<!-- DOCX_P0254 -->
Actor: Nhân viên
<!-- DOCX_P0255 -->
Luồng chính:
<!-- DOCX_P0256 -->
Mở màn hình Leave Balance.
<!-- DOCX_P0257 -->
Chọn năm/loại phép.
<!-- DOCX_P0258 -->
Xem Entitlement / Taken / Balance (kể cả phần reserve).
<!-- DOCX_P0259 -->
Fields:
<!-- DOCX_TABLE_009 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Year | Dropdown (YYYY) | Có | Mặc định hiển thị năm hiện tại. |
| 2 | Leave Type | Dropdown | Có | Chọn loại phép cần tra cứu. |
| 3 | Total Entitlement | Số (Ngày) | Hiển thị | Tổng số ngày phép được hưởng trong năm đó. |
| 4 | Total Taken | Số (Ngày) | Hiển thị | Tổng số ngày phép đã sử dụng (đã duyệt). |
| 5 | Reserved | Số (Ngày) | Hiển thị | Số ngày phép đang bị tạm giữ (Đơn đang chờ duyệt). |
| 6 | Balance | Số (Ngày) | Hiển thị | Số dư phép thực tế khả dụng (Entitlement − Taken − Reserved). |
| 7 | Carry-over Balance (Phép tồn Q1) | Số (Ngày) | Hiển thị | Số ngày phép năm cũ đã được HR Manager phê duyệt chuyển sang Quý 1 (Có hiệu lực đến hết ngày 31/03). Trường này hiển thị số 0 nếu hết hạn hoặc không có phép tồn. |
| 8 | Current Year Entitlement (Phép năm hiện tại) | Số (Ngày) | Hiển thị | Hạn mức phép tiêu chuẩn của năm tài chính hiện tại (không bao gồm phép tồn) |
<!-- DOCX_P0261 -->
Workflow: Không cần duyệt — chỉ xem.
<!-- DOCX_P0262 -->
Ràng buộc chính:
<!-- DOCX_P0263 -->
Balance hiển thị luôn phản ánh các đơn đang chờ (đã reserve).
<!-- DOCX_P0264 -->
Trong khoảng thời gian Quý 1 (từ 01/01 đến 31/03), giao diện hiển thị số dư phép phải bóc tách rõ hai thành phần: Quỹ phép tồn chuyển sang (Carry-over Balance) và Quỹ phép năm mới (Current Year Entitlement). Sau ngày 31/03, trường Carry-over Balance tự động đặt về 0 do job Forfeit đã xử lý.
<!-- DOCX_P0266 -->
### Xem lịch sử nghỉ & lịch nghỉ phòng ban
<!-- DOCX_P0267 -->
Giải thích: Xem lịch sử nghỉ của bản thân theo năm; xem ngày nghỉ/loại nghỉ của toàn bộ nhân viên cùng phòng ban theo tháng.
<!-- DOCX_P0268 -->
Mô tả
<!-- DOCX_P0269 -->
Actor: Nhân viên / Quản lý / HR
<!-- DOCX_P0270 -->
Luồng chính:
<!-- DOCX_P0271 -->
Lọc theo From–To, Leave Type, Status.
<!-- DOCX_P0272 -->
Xem grid (Emp ID, Name, From/To, Type, Taken, Status — link chi tiết).
<!-- DOCX_P0273 -->
Lịch phòng ban: chọn tháng/năm và phòng ban; hiển thị ngày nghỉ + loại nghỉ của mọi nhân viên.
<!-- DOCX_P0274 -->
Ghi chú — cần khách hàng xác nhận: quyền riêng tư của lịch phòng ban — chỉ hiển thị trạng thái "bận" hay hiển thị cả loại nghỉ và lý do cho đồng nghiệp.
<!-- DOCX_P0275 -->
Fields
<!-- DOCX_TABLE_010 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Filter: From Date – To Date | DatePicker | Tùy chọn | Lọc theo khoảng thời gian nghỉ. |
| 2 | Filter: Leave Type | Dropdown | Tùy chọn | Lọc danh sách theo loại phép. |
| 3 | Filter: Status | Dropdown | Tùy chọn | Lọc theo trạng thái đơn (Draft, Submitted, Approved...). |
| 4 | Grid Danh sách Lịch sử | Data Grid | Hiển thị | Các cột: Emp ID, Full Name, From Date, To Date, Leave Type, Leave Taken, Status. (Bấm vào để xem chi tiết đơn). |
| 5 | Filter: Month/Year (Cho Lịch) | Dropdown | Có | Chọn tháng/năm để xem lịch phòng ban. |
| 6 | Filter: Department (Cho Lịch) | Dropdown | Có | Chọn phòng ban cần xem. |
| 7 | Calendar Lịch phòng ban | Data Matrix Grid | Hiển thị | Lưới hiển thị trạng thái nghỉ / loại nghỉ của mọi nhân viên trong phòng ban theo từng ngày trong tháng. |
<!-- DOCX_P0276 -->
Workflow: Không cần duyệt — chỉ xem.
<!-- DOCX_P0277 -->
Ràng buộc chính:
<!-- DOCX_P0278 -->
Mọi nhân viên (All staff) đều có quyền truy cập vào chức năng Departmental Calendar để xem lịch nghỉ của các đồng nghiệp trong cùng phòng ban (Primary Department) nhằm phối hợp công việc.
<!-- DOCX_P0279 -->
Ràng buộc bảo mật dữ liệu riêng tư: Khi một nhân viên xem lịch của đồng nghiệp khác, hệ thống chỉ hiển thị: Họ tên, Ngày nghỉ, Buổi nghỉ (Sáng/Chiều/Cả ngày) và Loại phép chung (Annual, Sick, Comp...).
<!-- DOCX_P0280 -->
Hệ thống bắt buộc phải ẩn hoàn toàn (Mask/Hide): Lý do xin nghỉ chi tiết (Reason), Tệp chứng từ đính kèm (Medical/Attachment) và Số dư ngày phép (Balance) của đồng nghiệp. Các thông tin này chỉ hiển thị với chính chủ đơn, Line Manager trực tiếp và nhân sự phòng HR.
<!-- DOCX_P0281 -->
### Xuất form nghỉ phép PDF
<!-- DOCX_P0282 -->
Giải thích: Xuất đơn nghỉ phép/hủy nghỉ dạng PDF.
<!-- DOCX_P0283 -->
Mô tả
<!-- DOCX_P0284 -->
Actor: Nhân viên / HR
<!-- DOCX_P0285 -->
Luồng chính:
<!-- DOCX_P0286 -->
Mở chi tiết đơn → Export PDF.
<!-- DOCX_P0287 -->
PDF sinh ra với dữ liệu hiện tại và chữ ký.
<!-- DOCX_P0288 -->
Ghi chú — cần khách hàng xác nhận: template PDF và các chữ ký hiển thị trên form.
<!-- DOCX_P0289 -->
Workflow: Không cần duyệt.
<!-- DOCX_P0290 -->
Ràng buộc chính: PDF hiển thị dữ liệu hiện tại và chữ ký do HR cấu hình.
<!-- DOCX_P0291 -->
### Duyệt / Từ chối đơn nghỉ phép
<!-- DOCX_P0292 -->
Giải thích: Các cấp duyệt xem xét và quyết định; toàn bộ đơn được duyệt hoặc từ chối cùng lúc.
<!-- DOCX_P0293 -->
Mô tả
<!-- DOCX_P0294 -->
Actor: Supervisor / DLM / LM / DGM / GM (theo cấp originator và reporting line)
<!-- DOCX_P0295 -->
Trigger: Email thông báo hoặc mở danh sách chờ duyệt.
<!-- DOCX_P0296 -->
Luồng chính:
<!-- DOCX_P0297 -->
Mở danh sách chờ duyệt (lọc: From–To, Leave Type, Status).
<!-- DOCX_P0298 -->
Xem chi tiết (ngày, loại phép, giờ, lý do, attachment).
<!-- DOCX_P0299 -->
Approve → chuyển approver kế tiếp (hoặc Final Approve ở cấp cuối).
<!-- DOCX_P0300 -->
Reject → bắt buộc lý do; đơn → Rejected, trả originator.
<!-- DOCX_P0301 -->
Điều kiện sau: Final approve → Approved, giải phóng reserve, chốt balance, auto-post bảng công. Reject → giải phóng reserve; originator có thể Revise (3.5.4).
<!-- DOCX_P0302 -->
Fields
<!-- DOCX_TABLE_011 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Filter: From Date – To Date | DatePicker | Tùy chọn | Lọc đơn theo khoảng thời gian nộp hoặc nghỉ. |
| 2 | Filter: Leave Type | Dropdown | Tùy chọn | Lọc danh sách chờ duyệt theo loại phép. |
| 3 | Filter: Status | Dropdown | Tùy chọn | Lọc trạng thái đơn (Submitted, In Review). |
| 4 | Grid Danh sách Chờ duyệt | Data Grid | Hiển thị | Danh sách nhân viên cấp dưới chờ duyệt. |
| 5 | -- Select | Checkbox | Tùy chọn | Chọn nhiều đơn để Approve/Reject hàng loạt. |
| 6 | -- Emp ID / Full Name | Reference | Hiển thị | Mã NV và Họ tên nhân viên (link mở xem chi tiết đơn). |
| 7 | -- Department | Text | Hiển thị | Phòng ban của nhân viên. |
| 8 | -- From Date – To Date | Text | Hiển thị | Khoảng ngày xin nghỉ. |
| 9 | -- Leave Type | Text | Hiển thị | Phân loại phép. |
| 10 | -- Leave Taken | Số (Ngày) | Hiển thị | Số ngày xin nghỉ của đơn. |
| 11 | -- Status | Enum | Hiển thị | Trạng thái hiện tại. |
| 12 | Actions Buttons | Buttons | Thao tác | Nút Approve / Reject. |
| 13 | Rejection Comment | Textarea | Có khi Reject | Bắt buộc nhập lý do từ chối phê duyệt. |
<!-- DOCX_P0303 -->
Workflow: Chuỗi To Line Manager (Mục 3.4).
<!-- DOCX_P0304 -->
Ràng buộc chính: người duyệt không được duyệt đơn do chính mình tạo; đơn bị từ chối luôn trả về originator kèm lý do.
<!-- DOCX_P0305 -->
### Duyệt / Từ chối đơn hủy nghỉ
<!-- DOCX_P0306 -->
Giải thích: Các cấp duyệt quyết định đơn hủy nghỉ; workflow tương tự đơn nghỉ.
<!-- DOCX_P0307 -->
Mô tả
<!-- DOCX_P0308 -->
Actor: Supervisor / DLM / LM / DGM / GM (theo cấp originator và reporting line)
<!-- DOCX_P0309 -->
Luồng chính:
<!-- DOCX_P0310 -->
Mở danh sách đơn hủy.
<!-- DOCX_P0311 -->
Xem chi tiết (đơn nguồn, ngày, giờ, lý do).
<!-- DOCX_P0312 -->
Approve/Reject; khi được duyệt hệ thống hoàn balance và đảo bút toán bảng công (nếu đã ghi).
<!-- DOCX_P0313 -->
Workflow: Cùng workflow To Line Manager như đơn xin nghỉ.
<!-- DOCX_P0314 -->
Ràng buộc chính: đơn hủy chỉ có hiệu lực sau khi chính nó được duyệt.
<!-- DOCX_P0315 -->
### Duyệt carry-over phép tồn
<!-- DOCX_P0316 -->
Giải thích: HR Manager phê duyệt chuyển phép tồn (Annual/Compensation chưa dùng) sang Quý 1 năm sau.
<!-- DOCX_P0317 -->
Mô tả
<!-- DOCX_P0318 -->
Actor: HR Manager
<!-- DOCX_P0319 -->
Luồng chính:
<!-- DOCX_P0320 -->
Mở danh sách carry-over (do 3.5.15 chuẩn bị).
<!-- DOCX_P0321 -->
Rà soát số ngày vs. hạn mức.
<!-- DOCX_P0322 -->
Approve/Reject. 4. Số đã duyệt thành balance dùng được trong Q1; gửi thông báo.
<!-- DOCX_P0323 -->
Fields — Màn hình Carry-over: Employee, Năm nguồn, Remaining Leave (A), Forward Leave (B) — tối đa theo policy, sửa được; kết quả forfeit (C = A − B); ràng buộc (B + C) ≤ A.
<!-- DOCX_TABLE_012 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Employee | Reference | Hiển thị | Mã NV và Họ tên nhân viên có phép tồn. |
| 2 | Source Year (Năm nguồn) | Số (YYYY) | Hiển thị | Năm tài chính của quỹ phép. |
| 3 | Remaining Leave (A) | Số (Ngày) | Hiển thị | Tổng số phép chưa sử dụng của năm nguồn. |
| 4 | Forward Leave (B) | Số (Ngày) | Có thể sửa | Số ngày phép duyệt chuyển sang Q1 năm sau (Tối đa theo hạn mức). |
| 5 | Forfeited Leave (C) | Số (Ngày) | Tự tính | Số ngày phép bị hủy bỏ (Công thức: C = A − B). Ràng buộc: (B + C) ≤ A. |
| 6 | HR Actions | Buttons | Thao tác | Nút Approve / Reject danh sách chuyển phép tồn. |
<!-- DOCX_P0324 -->
Workflow: HR Manager duyệt.
<!-- DOCX_P0325 -->
Lưu ý: Số ngày Phép năm (Annual Leave) và Phép nghỉ bù (Compensation Leave) còn tồn từ năm trước bắt buộc phải được phê duyệt (subject for approval / do HR Manager duyệt) mới được chuyển sang sử dụng trong Quý 1 của năm tiếp theo
<!-- DOCX_P0326 -->
Ràng buộc chính: hạn mức carry-over — NDH/Expat tối đa 10 ngày; NS toàn bộ balance — xem ghi chú đỏ tại 3.5.15.
<!-- DOCX_P0327 -->
### Cut-off phép chưa dùng
<!-- DOCX_P0328 -->
Giải thích: HR Manager cắt bỏ (forfeit) phép chưa dùng kèm lý do, phê duyệt và thông báo; có thể hoàn tác.
<!-- DOCX_P0329 -->
Mô tả
<!-- DOCX_P0330 -->
Actor: HR Manager
<!-- DOCX_P0331 -->
Luồng chính:
<!-- DOCX_P0332 -->
Chọn nhân viên và loại phép.
<!-- DOCX_P0333 -->
Nhập số ngày cắt và lý do.
<!-- DOCX_P0334 -->
Nộp duyệt; khi duyệt, balance bị xóa và nhân viên được thông báo.
<!-- DOCX_P0335 -->
Ghi chú — cần khách hàng xác nhận: việc cut-off có yêu cầu lý do và phê duyệt không, và có thể hoàn tác được không.
<!-- DOCX_P0336 -->
Workflow: HR Manager duyệt.
<!-- DOCX_P0337 -->
Ràng buộc chính: cut-off được ghi nhận kèm lý do và thông báo; balance bị giảm vĩnh viễn sau khi duyệt.
<!-- DOCX_P0338 -->
### Cấu hình loại phép & policy
<!-- DOCX_P0339 -->
Giải thích: HR thêm/sửa loại phép và điều chỉnh policy (số ngày entitlement) có effective date.
<!-- DOCX_P0340 -->
Mô tả
<!-- DOCX_P0341 -->
Actor: HR Administrator
<!-- DOCX_P0342 -->
Luồng chính:
<!-- DOCX_P0343 -->
Thêm/sửa loại phép (mã, tên, nhóm nhân sự áp dụng, có hưởng lương, có yêu cầu chứng từ).
<!-- DOCX_P0344 -->
Điều chỉnh policy với effective date/version.
<!-- DOCX_P0345 -->
Workflow: Không cần duyệt (cấu hình quản trị).
<!-- DOCX_P0346 -->
Ràng buộc chính: mọi thay đổi policy đều có effective date; không ảnh hưởng các đơn đã xử lý trước ngày đó.
<!-- DOCX_P0347 -->
### Quản lý entitlement nghỉ phép
<!-- DOCX_P0348 -->
Giải thích:
<!-- DOCX_P0349 -->
Chế độ 1 — Cập nhật hàng loạt dạng Bảng (Batch Grid Mode): Dành cho đợt review toàn công ty vào dịp cuối năm hoặc đầu năm mới. Hệ thống hiển thị bảng dữ liệu (Data Grid) danh sách toàn thể nhân viên kèm các cột loại phép; HR có thể nhập sửa nhanh con số trực tiếp trên từng ô của lưới và bấm Save All.
<!-- DOCX_P0350 -->
Chế độ 2 — Biểu mẫu đơn lẻ (Single Form Mode): Dành cho trường hợp tiếp nhận nhân viên mới onboard giữa năm hoặc có quyết định điều chỉnh chính sách cục bộ cho từng cá nhân cụ thể.
<!-- DOCX_P0351 -->
Mô tả
<!-- DOCX_P0352 -->
Actor: HR Administrator
<!-- DOCX_P0353 -->
Luồng chính:
<!-- DOCX_P0354 -->
Chọn nhân viên/năm/loại phép.
<!-- DOCX_P0355 -->
Xem entitlement mặc định (theo policy) và lịch sử.
<!-- DOCX_P0356 -->
Điều chỉnh số ngày; effective date.
<!-- DOCX_P0357 -->
Lưu.
<!-- DOCX_P0358 -->
Fields
<!-- DOCX_TABLE_013 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Year | Dropdown (YYYY) | Có | Năm cấu hình quỹ phép. |
| 2 | Employee | Reference | Có | Chọn nhân viên cần thiết lập / điều chỉnh. |
| 3 | Leave Type | Dropdown | Có | Chọn loại phép áp dụng. |
| 4 | Entitlement Days | Số (Ngày) | Có | Số ngày phép được hưởng theo thiết lập (hoặc điều chỉnh tay). |
| 5 | Effective Date / Version | DatePicker | Có | Ngày bắt đầu có hiệu lực của quỹ phép này. |
| 6 | History Grid | Data Grid | Hiển thị | Bảng lưu vết lịch sử các lần điều chỉnh quỹ phép của nhân viên. |
<!-- DOCX_P0359 -->
Workflow: Không cần duyệt (quản trị).
<!-- DOCX_P0360 -->
Ràng buộc chính: entitlement được định nghĩa theo năm và theo loại phép; thay đổi giữa năm theo quy tắc quy đổi — xem ghi chú đỏ bên dưới.
<!-- DOCX_P0361 -->
Ghi chú — cần khách hàng xác nhận: cách prorate entitlement khi nhân viên vào/ra giữa năm, và cách tính lại khi nhân viên đổi loại hợp đồng giữa năm (VD: NDH 15 ngày → Expat 28 ngày).
<!-- DOCX_P0362 -->
### Quản lý job carry-over & forfeit
<!-- DOCX_P0363 -->
Giải thích: Job cuối năm tính đề xuất carry-over (HR Manager duyệt theo 3.5.11) và job forfeit 01/04 đối với balance Q1 chưa dùng hết.
<!-- DOCX_P0364 -->
Mô tả
<!-- DOCX_P0365 -->
Actor: HR Administrator (chạy job) / HR Manager (duyệt)
<!-- DOCX_P0366 -->
Luồng chính:
<!-- DOCX_P0367 -->
Cuối năm: tính số ngày Annual/Compensation còn lại.
<!-- DOCX_P0368 -->
Đề xuất: NDH/Expat tối đa 10 ngày; NS chuyển toàn bộ sang Q1.
<!-- DOCX_P0369 -->
HR Manager duyệt danh sách.
<!-- DOCX_P0370 -->
01/04: job forfeit tự động hủy carry-over Q1 chưa dùng, có preview + audit.
<!-- DOCX_P0371 -->
Thông báo tới nhân viên liên quan.
<!-- DOCX_P0372 -->
Ngoại lệ: Vượt hạn mức → chỉ chuyển tối đa hạn mức.
<!-- DOCX_P0373 -->
Lưu ý: Số ngày Phép năm (Annual Leave) và Phép nghỉ bù (Compensation Leave) còn tồn từ năm trước bắt buộc phải được phê duyệt (subject for approval / do HR Manager duyệt) mới được chuyển sang sử dụng trong Quý 1 của năm tiếp theo.
<!-- DOCX_P0374 -->
Workflow: Carry-over phải qua HR Manager duyệt; forfeit là job tự động.
<!-- DOCX_P0375 -->
Ràng buộc chính: carry-over chưa dùng sau 31/03 bị forfeit từ 01/04; đơn trong Q1 ưu tiên dùng phép tồn trước.
<!-- DOCX_P0376 -->
### Xem báo cáo nghỉ phép
<!-- DOCX_P0377 -->
Giải thích: Báo cáo Leave History (entitlement/taken/balance theo nhân viên) và Departmental Leave.
<!-- DOCX_P0378 -->
Mô tả
<!-- DOCX_P0379 -->
Actor: Nhân viên (của mình), Quản lý/HR (nhân viên cấp dưới)
<!-- DOCX_P0380 -->
Luồng chính:
<!-- DOCX_P0381 -->
Chọn loại báo cáo.
<!-- DOCX_P0382 -->
Áp bộ lọc.
<!-- DOCX_P0383 -->
Xem/xuất PDF.
<!-- DOCX_P0384 -->
Fields
<!-- DOCX_TABLE_014 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Filter: Year / From–To Date | DatePicker | Có | Khoảng thời gian tra cứu báo cáo. |
| 2 | Filter: Department | Multi-Select | Tùy chọn | Chọn một hoặc nhiều phòng ban. |
| 3 | Filter: Leave Type | Dropdown | Tùy chọn | Lọc dữ liệu theo loại phép. |
| 4 | Filter: Status | Dropdown | Tùy chọn | Lọc theo trạng thái đơn nghỉ. |
| 5 | Grid Output: Leave History | Data Grid | Hiển thị | Danh sách chi tiết: Entitlement, Taken, Balance theo từng nhân viên. |
| 6 | Grid Output: Dept Leave | Data Grid | Hiển thị | Báo cáo bảng phân loại (type) và thời lượng (duration) nghỉ theo tháng của phòng ban. |
| 7 | Export Actions | Buttons | Thao tác | Nút Export PDF, Export Excel. |
<!-- DOCX_P0385 -->
Workflow: Không cần duyệt.
<!-- DOCX_P0386 -->
Ràng buộc chính: báo cáo lọc theo quyền xem (dữ liệu của mình hay của team).
<!-- DOCX_P0387 -->
### Gửi email thông báo
<!-- DOCX_P0388 -->
Giải thích: Hệ thống gửi thông báo cho các sự kiện submit/approve/reject/final approve/recall/cancel theo ma trận (Mục 3.7).
<!-- DOCX_P0389 -->
Mô tả
<!-- DOCX_P0390 -->
Actor: Hệ thống
<!-- DOCX_P0391 -->
Luồng chính:
<!-- DOCX_P0392 -->
Tại mỗi sự kiện workflow, resolve người nhận theo ma trận và gửi email.
<!-- DOCX_P0393 -->
Workflow: Tự động.
<!-- DOCX_P0394 -->
Ràng buộc chính: người nhận theo Mục 3.7.
<!-- DOCX_P0395 -->
### Ghi nhận phép đã duyệt vào Bảng công tháng
<!-- DOCX_P0396 -->
Giải thích: Sau final approval, số giờ nghỉ đã duyệt được tự động ghi vào bảng công tháng của nhân viên kèm source tracking.
<!-- DOCX_P0397 -->
Mô tả
<!-- DOCX_P0398 -->
Actor: Hệ thống
<!-- DOCX_P0399 -->
Luồng chính:
<!-- DOCX_P0400 -->
Final approval của đơn nghỉ hoặc đơn hủy.
<!-- DOCX_P0401 -->
Ghi giờ vào bảng công tháng theo đúng ngày/period.
<!-- DOCX_P0402 -->
Lưu tham chiếu nguồn để chống ghi trùng và truy vết.
<!-- DOCX_P0403 -->
Ngoại lệ: Bảng công đã lock/payroll consume → không ghi trực tiếp; dùng correction/reopen có quyền — xem ghi chú đỏ bên dưới.
<!-- DOCX_P0404 -->
Ghi chú — cần khách hàng xác nhận: cách xử lý khi bảng công đã khóa hoặc lương đã tiêu thụ dữ liệu (bút toán điều chỉnh hay quy trình mở lại bảng công).
<!-- DOCX_P0405 -->
Workflow: Tự động sau final approval.
<!-- DOCX_P0406 -->
Ràng buộc chính: chỉ phép đã final approve mới được ghi; mỗi bản ghi giữ tham chiếu nguồn.
<!-- DOCX_P0407 -->
### Đồng bộ Quỹ phép đầu năm & Điều chỉnh thâm niên thủ công
<!-- DOCX_P0408 -->
Giải thích: Đầu năm tài chính mới, hệ thống hỗ trợ sao chép định mức phép từ năm trước sang năm sau; nhân sự phòng HR sẽ rà soát và tự điều chỉnh số ngày phép cho các nhân sự có thay đổi thâm niên. Tạm thời chưa kích hoạt tính năng tự động tính thâm niên trên phần mềm..
<!-- DOCX_P0409 -->
Mô tả
<!-- DOCX_P0410 -->
Actor: Hệ thống (tự động sao chép cơ sở), HR Administrator / HR Manager (rà soát và sửa đổi).
<!-- DOCX_P0411 -->
Trigger: Bắt đầu năm tài chính mới (01/01) hoặc khi HR kích hoạt đợt thiết lập quỹ phép mới.
<!-- DOCX_P0412 -->
Luồng chính:
<!-- DOCX_P0413 -->
Hệ thống thực hiện sao chép (sync/clone) định mức ngày phép của từng nhân viên từ năm cũ sang năm mới.
<!-- DOCX_P0414 -->
Cán bộ HR mở màn hình Quản lý Quỹ phép (dạng bảng lưới hàng loạt) để rà soát danh sách toàn công ty.
<!-- DOCX_P0415 -->
Đối với các nhân sự đạt mốc thâm niên (hoặc có thay đổi loại hợp đồng/chính sách), HR trực tiếp cập nhật lại con số Entitlement tương ứng.
<!-- DOCX_P0416 -->
HR lưu dữ liệu; hệ thống ghi nhận lịch sử thay đổi (Audit Trail).
<!-- DOCX_P0417 -->
Ghi chú lộ trình: Cơ chế tự động tính toán thâm niên theo công thức (+1 ngày mỗi 5 năm) sẽ được phân tích và phát triển bổ sung ở giai đoạn tiếp theo sau khi chốt hoàn chỉnh với khách hàng.
<!-- DOCX_P0418 -->
## Business Rules
<!-- DOCX_TABLE_015 -->
| Rule | Chi tiết |
| --- | --- |
| Đơn vị nghỉ tối thiểu | Đơn vị nhỏ nhất = 4 giờ (Sáng/Chiều); mặc định Cả ngày = 8 giờ |
| Ghi nhận bảng công | Phép chỉ ghi vào bảng công tháng sau Final Approve; lưu tham chiếu nguồn chống ghi trùng |
| Một loại phép/đơn | Một đơn chỉ chứa đúng một loại phép |
| Nhiều ngày không liên tục | Một đơn có thể gồm nhiều ngày không liên tục (VD: 17/10 full, 18/10 sáng, 20/10 chiều); duyệt/từ chối toàn bộ cùng lúc |
| Recall | Được rút đơn bất kỳ lúc nào trước final approval; sau đó phải dùng Leave Cancellation |
| Reserve balance | Khi Submit, balance bị reserve cho tới khi đơn được xử lý; giải phóng khi Reject/Cancel/Recall; không có thời gian hết hạn reserve — xem ghi chú đỏ tại 3.5.2 |
| Hiển thị balance | Chọn loại phép hiển thị Entitlement / Taken / Balance |
| Kiểm tra balance | Balance không đủ → cảnh báo/chặn submit |
| Cuối tuần/ngày lễ | Ngày nghỉ kiểm tra theo lịch đặc biệt; xem ghi chú đỏ tại 3.5.1 |
| Revise | Đơn bị reject/cancel được clone thành draft mới liên kết bản cũ |
| Leave Cancellation | Hủy sáng/chiều/cả ngày của một số hoặc toàn bộ ngày trong đơn đã duyệt; cùng loại phép; khi hủy hệ thống tự động hoàn lại phép, đảo bút toán bảng công và gửi email thông báo cho các cấp quản lý liên quan, không yêu cầu chạy lại quy trình phê duyệt. |
| Hạn mức carry-over | NDH/Expat: tối đa 10 ngày chuyển sang Q1 năm sau; NS: toàn bộ balance sang Q1 — xem ghi chú đỏ tại 3.5.15 |
| Forfeit | Carry-over chưa dùng sau 31/03 bị forfeit từ 01/04; carry-over bắt buộc qua duyệt (HR Manager) |
| Cut-off | HR được cut-off phép chưa dùng; cần lý do/phê duyệt/thông báo; có thể hoàn tác — xem ghi chú đỏ tại 3.5.12 |
| Chứng từ | Nộp lúc submit hay bổ sung sau; quá hạn chứng từ có thể chuyển đơn sang nghỉ không lương — xem ghi chú đỏ bên dưới |
| Entitlement theo loại nhân sự | Expat: 28 ngày home leave; NS & NDH: 15 ngày; prorate khi vào/ra giữa năm — xem ghi chú đỏ tại 3.5.14 |
| Thâm niên | +1 ngày mỗi 5 năm (thời gian làm việc hay đóng BHXH) — xem ghi chú đỏ tại 3.5.15 |
| Compensation Leave | Onshore làm offshore: 3 ngày offshore = 1 ngày nghỉ bù; làm cuối tuần/ngày lễ: 1 ngày = 1 ngày; có thể cộng dồn cả 2 rule; dùng trong 2 tuần sau chuyến offshore — xem ghi chú đỏ bên dưới |
| Nghỉ không lương / BHXH | Nghỉ không lương liên kết bảng công & lương (khấu trừ); nghỉ do Quỹ BHXH chi trả theo Luật BHXH Việt Nam — xem ghi chú đỏ bên dưới |
| Nghỉ ốm | ≤3 ngày: chỉ PVEP Secondee & National DH, tối đa 10 ngày/năm tích lũy (Công ty trả); >3 ngày: BHXH trả — xem ghi chú đỏ bên dưới |
| Ranh giới năm & Tiêu thụ phép tồn | Phép của năm hiện tại không dùng cho năm sau trừ khi được duyệt carry-over. Đối với các đơn phát sinh trong Quý 1 (từ 01/01 đến 31/03), hệ thống bắt buộc ưu tiên cấn trừ vào Quỹ phép tồn đã duyệt (Carry-over Balance) trước theo nguyên tắc FIFO; khi quỹ phép tồn đã dùng hết (số dư = 0) mới trừ vào quỹ phép của năm hiện tại. Toàn bộ số phép tồn chưa sử dụng sẽ tự động hết hạn và bị xóa bỏ (Forfeited) vào lúc 00:00 ngày 01/04. |
| Nghỉ hiếu hỉ | Kết hôn/tang của bản thân, cha mẹ, cha mẹ vợ/chồng, vợ/chồng, con; PVEP secondee & NDH theo Bộ luật Lao động; số ngày hưởng lương/chứng từ — xem ghi chú đỏ bên dưới |
| Nghỉ giàn khoan | Nhân viên offshore: roster 3 tuần làm / 3 tuần nghỉ (HR có thể chỉnh 4/4) — xem ghi chú đỏ bên dưới |
| Khi nghỉ việc | Phép năm/phép bù chưa dùng → cash-out; balance âm trừ vào kỳ lương cuối — xem ghi chú đỏ bên dưới |
| Làm tròn | Quy tắc làm tròn phép tích lũy (0.5 hay 1.0); dùng phép khi dư 0.25 ngày — xem ghi chú đỏ bên dưới |
| Ủy quyền | Cơ chế ủy quyền khi Line Manager vắng; người được ủy quyền không duyệt đơn do mình tạo — xem ghi chú đỏ tại Mục 2.2 |
| Chống trùng lịch | Kiểm tra overlap giữa các đơn đang Submitted/Approved trên cùng time slice — xem ghi chú đỏ tại 3.5.1 |
<!-- DOCX_P0419 -->
Lưu ý: Số ngày Phép năm (Annual Leave) và Phép nghỉ bù (Compensation Leave) còn tồn từ năm trước bắt buộc phải được phê duyệt (subject for approval / do HR Manager duyệt) mới được chuyển sang sử dụng trong Quý 1 của năm tiếp theo.
<!-- DOCX_P0420 -->
## 3.7 Ma trận Email thông báo
<!-- DOCX_TABLE_016 -->
| Sự kiện | To | CC |
| --- | --- | --- |
| Submit | Next approver | Originator |
| Approve — chuyển cấp | Next approver | Originator + approver vừa hành động |
| Reject | Originator | Toàn bộ approver đã tham gia |
| Final Approve | Originator | Toàn bộ approver đã tham gia |
| Recall | Originator | Toàn bộ approver đã tham gia |
| Cancel | Originator | Toàn bộ approver đã tham gia |
| Carry-over duyệt / forfeit | Originator (nhân viên liên quan) | HR (theo cấu hình) |
| Làm đơn hộ | TO: người được làm hộ | CC: người tạo thực tế (thư ký/người làm giúp) — xem 2.3 |
<!-- DOCX_P0421 -->
## 3.8 Báo cáo
<!-- DOCX_TABLE_017 -->
| STT | Báo cáo | Người xem | Nội dung |
| --- | --- | --- | --- |
| 1 | My Leave List | Nhân viên | Danh sách đơn nghỉ của bản thân theo năm |
| 2 | Leave History | LM / HR | Entitlement, Taken, Balance theo loại phép từng staff + bảng type/duration theo tháng |
| 3 | Departmental Leave | Tất cả nhân viên | Ngày nghỉ + loại nghỉ của nhân viên cùng phòng ban theo tháng — ghi chú quyền riêng tư tại 3.5.7 |
| 4 | Xuất PDF | Theo quyền | Form đơn nghỉ PDF — ghi chú template tại 3.5.8 |
<!-- DOCX_P0422 -->
## 3.9 Thiết lập (Settings)
<!-- DOCX_TABLE_018 -->
| STT | Chức năng | Người thao tác | Mô tả |
| --- | --- | --- | --- |
| 1 | Quản lý Leave Type | HR Administrator | Thêm/sửa/khóa loại phép; thuộc tính: mã, tên, nhóm áp dụng, hưởng lương, yêu cầu chứng từ |
| 2 | Leave Policy / Entitlement | HR Administrator | Điều chỉnh số ngày khi policy đổi; effective date/version |
| 3 | Cut-off | HR Manager | Cắt phép chưa dùng (xem 3.5.12) |
| 4 | Cấu hình carry-over | HR Administrator | Hạn mức carry-over, hạn dùng Q1 |
<!-- DOCX_P0423 -->
## 3.10 Phụ thuộc
<!-- DOCX_P0424 -->
Workflow To Line Manager và dịch vụ thông báo (M01 dùng chung); loại nhân sự, nature of employment, thâm niên, reporting line (M02 dùng chung); bảng công tháng (auto-post, reversal); lịch đặc biệt; phân hệ lương (khấu trừ không lương/BHXH, cash-out); migration dữ liệu lịch sử; audit trail cho mọi hành động duyệt.
<!-- DOCX_P0425 -->
# M04.02 — Quản lý Làm thêm giờ
<!-- DOCX_P0426 -->
## Mục đích
<!-- DOCX_P0427 -->
Quản lý toàn bộ vòng đời đơn làm thêm giờ (OT): ca ngày (06:00–22:00) / ca đêm (22:00–06:00 hôm sau, tính cho ngày bắt đầu), đơn vị tối thiểu 1 giờ, chính sách đăng ký trước khi làm, bảng hệ số OT có effective date, kiểm soát hạn mức (ngày/tháng/năm theo Onshore/Offshore), luồng duyệt Full Level với yêu cầu bắt buộc duyệt tới Management, HR review & reject, ghi nhận OT đã duyệt vào bảng công tháng, báo cáo và thiết lập.
<!-- DOCX_P0428 -->
Ghi chú — cần khách hàng xác nhận: tài liệu nguồn mâu thuẫn về hạn mức Onshore — 40 giờ/tháng (mục OT) so với 40 giờ/tuần (mục Bảng công); cần chốt quy tắc cuối cùng.
<!-- DOCX_P0429 -->
## Actors
<!-- DOCX_P0430 -->
Nhân viên, các cấp duyệt (Full Level), HR, Bảng công tháng và Phân hệ Lương — xem Mục 2.1.
<!-- DOCX_P0431 -->
## Sơ đồ Workflow
<!-- DOCX_P0432 -->
![Embedded DOCX image image2.png](assets-v5/image2.png)
<!-- DOCX_P0433 -->
Luồng duyệt đơn OT
<!-- DOCX_P0434 -->
## Workflow duyệt
<!-- DOCX_P0435 -->
Workflow Full Level:
<!-- DOCX_TABLE_019 -->
| Bước | Cấp |
| --- | --- |
| 1 | Originator (cấp thấp nhất theo vị trí) |
| 2 | Supervisor (nếu có) |
| 3 | DLM (nếu có) |
| 4 | LM |
| 5 | DGM |
| 6 | GM — Final Approve (theo policy phải duyệt tới Management) |
| 7 | HR Verify & Confirm — kiểm tra policy/hạn mức trước khi OT được tự động ghi vào bảng công |
<!-- DOCX_P0436 -->
Ghi chú — cần khách hàng xác nhận: OT có thể dừng duyệt ở Line Manager cho một số công ty/số tiền hay không; HR có được sửa giờ/hệ số khi xác nhận không; và cách xử lý sai lệch phát hiện tại bước HR xác nhận (bút toán điều chỉnh hay trả về).
<!-- DOCX_P0437 -->
Làm đơn hộ, ủy quyền (hai loại) và chuyển người duyệt — xem Mục 2.3; áp dụng cho mọi workflow đơn trong module này.
<!-- DOCX_P0438 -->
Reject ở bất kỳ cấp nào → Rejected → originator có thể Revise (clone) và nộp lại.
<!-- DOCX_P0439 -->
Trạng thái: `Draft → Submitted → In Review → Approved (Final) / Rejected / Recalled / Cancelled → Pending Verification → Verifie`.
<!-- DOCX_P0440 -->
## Use Cases
<!-- DOCX_P0441 -->
17 use case dưới đây quy về một số ít màn hình — nhiều use case dùng chung 1 màn hình, còn các use case hệ thống thì không có màn hình:
<!-- DOCX_TABLE_020 -->
| STT | Use cases | Màn hình / UI |
| --- | --- | --- |
| 1 | Tạo đơn | Form đơn OT (nút thay đổi theo trạng thái đơn) |
| 2 | Submit | Form đơn OT (nút thay đổi theo trạng thái đơn) |
| 3 | Recall | Form đơn OT (nút thay đổi theo trạng thái đơn) |
| 4 | Cancel | Form đơn OT (nút thay đổi theo trạng thái đơn) |
| 5 | Xem danh sách/lịch sử | Màn hình danh sách/lịch sử OT (kèm panel giờ tích lũy) |
| 6 | Giờ tích lũy | Màn hình danh sách/lịch sử OT (kèm panel giờ tích lũy) |
| 7 | Xuất PDF | Nút trên mọi màn hình list/detail |
| 8 | Duyệt/Từ chối | Màn hình danh sách duyệt OT |
| 9 | HR Verify & Confirm | Màn hình danh sách xác nhận của HR |
| 10 | Kiểm tra hạn mức | Hệ thống — không có màn hình |
| 11 | Tính hệ số | Hệ thống — không có màn hình |
| 12 | Email | Hệ thống — không có màn hình |
| 13 | Ghi bảng công | Hệ thống — không có màn hình |
| 14 | Breakdown sang Lương | Hệ thống — không có màn hình |
| 15 | Cấu hình bảng hệ số | Màn hình OT Settings (HR) |
| 16 | Cấu hình hạn mức | Màn hình OT Settings (HR) |
| 17 | Xem báo cáo | Màn hình báo cáo OT tháng + tích lũy |
<!-- DOCX_P0442 -->
→ 6 màn hình tổng cộng (Nhân viên 2 · Approver 1 · HR 3) + 5 use case hệ thống.
<!-- DOCX_P0443 -->
### Tạo đơn OT
<!-- DOCX_P0444 -->
Giải thích: Nhân viên đăng ký làm thêm giờ cho một ngày và ca cụ thể; hệ thống tính giờ, áp bảng hệ số và kiểm tra hạn mức.
<!-- DOCX_P0445 -->
Mô tả
<!-- DOCX_P0446 -->
Actor: Nhân viên
<!-- DOCX_P0447 -->
Trigger: Nhân viên cần làm việc ngoài giờ chuẩn.
<!-- DOCX_P0448 -->
Điều kiện trước: OT phải đăng ký trước khi làm (trường hợp khẩn cấp/ngược thời gian — xem ghi chú đỏ bên dưới); nhân viên không thuộc nhóm bị chặn (mang thai từ tháng 7 / nuôi con <12 tháng — xem ghi chú đỏ bên dưới); không trùng lịch với đơn nghỉ/OT/công tác cùng time slice.
<!-- DOCX_P0449 -->
Luồng chính:
<!-- DOCX_P0450 -->
Chọn Company (Hoang Long / Hoan Vu) — bắt buộc.
<!-- DOCX_P0451 -->
Chọn Date.
<!-- DOCX_P0452 -->
Chọn Shift: Day (06:00–22:00) hoặc Night (22:00–06:00 hôm sau).
<!-- DOCX_P0453 -->
Nhập OT From/To time; giờ tự tính (min 1h).
<!-- DOCX_P0454 -->
Ca xuyên đêm được tách tự động và tính cho ngày bắt đầu.
<!-- DOCX_P0455 -->
Hệ thống xác định loại ngày (workday/weekend/ngày lễ) và hiển thị hệ số OT.
<!-- DOCX_P0456 -->
Hệ thống kiểm tra hạn mức; vượt → cảnh báo/chặn — xem ghi chú đỏ bên dưới.
<!-- DOCX_P0457 -->
Nhập Work Description (bắt buộc).
<!-- DOCX_P0458 -->
Lưu Draft hoặc Submit.
<!-- DOCX_P0459 -->
Điều kiện sau: Draft được lưu; khi Submit vào workflow Full Level.
<!-- DOCX_P0460 -->
Ngoại lệ: Ca đêm trùng ngày lễ → loại ngày theo ngày bắt đầu — xem ghi chú đỏ bên dưới.
<!-- DOCX_P0461 -->
Làm đơn hộ: đơn có thể được thư ký (hoặc nhân viên khác) tạo hộ người làm OT; người tạo thực tế luôn được lưu (xem 2.3).
<!-- DOCX_P0462 -->
Ghi chú — cần khách hàng xác nhận: cho phép đơn OT khẩn cấp/ngược thời gian không và SLA review của HR; bảng hệ số chính xác (nhất là ca đêm ngày thường không có OT ngày, nguồn ghi dấu "???") và ngày hiệu lực; hành vi khi vượt hạn mức (chặn, cảnh báo hay exception approval); múi giờ ghi giờ OT (GMT+7 hay giờ giàn khoan/lịch thực tế).
<!-- DOCX_P0463 -->
Fields — Form đơn OT:
<!-- DOCX_TABLE_021 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Company | Dropdown (HL/HV) | Có | OT ghi theo từng công ty; chọn cost center — xem ghi chú đỏ bên dưới |
| 2 | Date | Ngày | Có | Ngày làm OT; ca đêm tính cho ngày bắt đầu |
| 3 | Shift | Day / Night | Có | Day 06:00–22:00; Night 22:00–06:00 |
| 4 | OT From Time | Giờ (HH:mm) | Có | Giờ bắt đầu; đơn vị 1h |
| 5 | OT To Time | Giờ (HH:mm) | Có | Giờ kết thúc; xử lý xuyên đêm |
| 6 | OT Hours | Số nguyên | Tự tính | Tối thiểu 1 |
| 7 | Day Type | Enum | Tự động | Workday/Weekend/Public Holiday theo lịch đặc biệt; ca đêm theo ngày bắt đầu |
| 8 | OT Rate | Số | Tự động | Bảng hệ số |
| 9 | OT Amount (preview) | Tiền tệ | Tự động | Hours × Rate × Lương cơ bản/176 — divisor/làm tròn, xem ghi chú đỏ bên dưới |
| 10 | Work Description | Text (500) | Có | Mô tả công việc |
| 11 | OT tích lũy (tháng/năm) | Số | Hiển thị | Giờ đã dùng vs. hạn mức |
| 12 | Reason (nếu vượt hạn mức) | Text | Theo cấu hình | Exception approval — xem ghi chú đỏ trên |
| 13 | Attachment | File | Không | Chứng từ nếu cần |
| 14 | Status | Enum | Tự động | Draft, Submitted, In Review, Approved, Rejected, Recalled, Cancelled |
| 15 | Employee | Reference | Tự động | Người tạo đơn |
| 16 | Người tạo / Tạo hộ (On-behalf) | Reference | Tự động | Người tạo thực tế luôn được lưu (audit); mặc định thư ký được tạo hộ cho sếp — xem 2.3 |
| 17 | Actual OT Hours (Số giờ OT thực tế) | Số | Không | cho phép nhân viên nhập sau khi ca OT kết thúc. |
| 18 | LM Verification Status / Comment | Text | Không | Ghi nhận kết quả xác nhận của Line Manager (Verified / Rejected kèm nhận xét). |
<!-- DOCX_P0464 -->
Workflow: Không cần duyệt khi tạo; submit qua 4.5.2 (chuỗi Full Level, Mục 4.4).
<!-- DOCX_P0465 -->
Ràng buộc chính: OT phải đăng ký trước khi làm; công ty (HL/HV) bắt buộc; ca đêm tính cho ngày bắt đầu; hạn mức ngày/tháng/năm được kiểm tra.
<!-- DOCX_P0466 -->
### Submit đơn OT
<!-- DOCX_P0467 -->
Giải thích: Kiểm tra và nộp đơn OT; phải thực hiện trước khi làm việc.
<!-- DOCX_P0468 -->
Mô tả
<!-- DOCX_P0469 -->
Actor: Nhân viên
<!-- DOCX_P0470 -->
Luồng chính:
<!-- DOCX_P0471 -->
Bấm Submit.
<!-- DOCX_P0472 -->
Hệ thống validate hạn mức và quy tắc.
<!-- DOCX_P0473 -->
Resolve approver đầu tiên; trạng thái → Submitted; email tới next approver.
<!-- DOCX_P0474 -->
Workflow: Chuỗi Full Level (Mục 4.4).
<!-- DOCX_P0475 -->
Ràng buộc chính: nộp trước khi làm việc; hạn mức được kiểm tra khi nộp.
<!-- DOCX_P0476 -->
### Rút đơn OT (Recall)
<!-- DOCX_P0477 -->
Giải thích: Rút đơn OT đã submit trước khi final approval.
<!-- DOCX_P0478 -->
Mô tả
<!-- DOCX_P0479 -->
Actor: Nhân viên
<!-- DOCX_P0480 -->
Luồng chính:
<!-- DOCX_P0481 -->
Chọn đơn đã submit → Recall.
<!-- DOCX_P0482 -->
Trạng thái → Draft/Recalled; email cho approver đã tham gia.
<!-- DOCX_P0483 -->
Workflow: Không cần duyệt — hiệu lực ngay.
<!-- DOCX_P0484 -->
Ràng buộc chính: chỉ rút trước final approval.
<!-- DOCX_P0485 -->
### Hủy đơn OT (Cancel)
<!-- DOCX_P0486 -->
Giải thích: Hủy đơn OT đã được duyệt; hệ thống tạo bút toán đảo thay vì xóa bản ghi.
<!-- DOCX_P0487 -->
Mô tả
<!-- DOCX_P0488 -->
Actor: Nhân viên
<!-- DOCX_P0489 -->
Luồng chính:
<!-- DOCX_P0490 -->
Chọn đơn Approved → Cancel.
<!-- DOCX_P0491 -->
Nhập lý do.
<!-- DOCX_P0492 -->
Hệ thống tạo bút toán đảo.
<!-- DOCX_P0493 -->
Email các bên; đảo bảng công/lương nếu đã tiêu thụ.
<!-- DOCX_P0494 -->
Ghi chú — cần khách hàng xác nhận: việc hủy đơn OT đã duyệt có cần phê duyệt không, và hệ thống tạo bản ghi đảo ngược hay xóa hẳn bản ghi.
<!-- DOCX_P0495 -->
Workflow: Duyệt khi hủy — xem ghi chú đỏ trên.
<!-- DOCX_P0496 -->
Ràng buộc chính: OT bị hủy không bao giờ bị xóa âm thầm; dữ liệu đã ghi vào bảng công/lương được đảo bút toán.
<!-- DOCX_P0497 -->
### Xem danh sách / lịch sử đơn OT
<!-- DOCX_P0498 -->
Giải thích: Danh sách đơn OT theo năm kèm bộ lọc.
<!-- DOCX_P0499 -->
Mô tả
<!-- DOCX_P0500 -->
Actor: Nhân viên / HR
<!-- DOCX_P0501 -->
Luồng chính:
<!-- DOCX_P0502 -->
Người dùng chọn màn hình Danh sách đơn OT.
<!-- DOCX_P0503 -->
Cập nhật các tiêu chí lọc (Từ ngày - Đến ngày, Công ty, Trạng thái đơn).
<!-- DOCX_P0504 -->
Hệ thống truy xuất và hiển thị danh sách các đơn OT thỏa mãn điều kiện lọc lên lưới dữ liệu (Grid).
<!-- DOCX_P0505 -->
Người dùng bấm vào Mã đơn (OT Request No) để mở xem form chi tiết của đơn OT đó (Bao gồm thông tin ca, số giờ, hệ số và lịch sử duyệt).
<!-- DOCX_P0506 -->
Fields:
<!-- DOCX_TABLE_022 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Filter: From Date – To Date | DatePicker | Tùy chọn | Lọc danh sách theo khoảng thời gian làm OT. |
| 2 | Filter: Company | Dropdown | Tùy chọn | Lọc theo công ty đăng ký OT (HL / HV). |
| 3 | Filter: Status | Dropdown | Tùy chọn | Lọc theo trạng thái đơn (Draft, Submitted, Approved, Rejected...). |
| 4 | Grid Danh sách đơn OT | Data Grid | Hiển thị | Bảng kết quả danh sách các đơn OT. |
| 5 | -- OT Request No | Reference | Hiển thị | Mã đơn OT (Bấm vào để link tới màn hình chi tiết đơn). |
| 6 | -- Emp ID / Name | Text | Hiển thị | Mã nhân viên và Họ tên. |
| 7 | -- Department | Text | Hiển thị | Phòng ban của nhân viên. |
| 8 | -- Date | Ngày | Hiển thị | Ngày thực hiện OT. |
| 9 | -- Shift | Enum | Hiển thị | Ca làm OT (Day Shift / Night Shift). |
| 10 | -- OT Hours | Số (Giờ) | Hiển thị | Số giờ OT đăng ký. |
| 11 | -- Rate | Số | Hiển thị | Hệ số OT áp dụng (1.5, 2.0, 3.0...). |
| 12 | -- Description | Text | Hiển thị | Mô tả công việc làm thêm giờ. |
| 13 | -- Status | Enum | Hiển thị | Trạng thái hiện tại của đơn OT. |
<!-- DOCX_P0508 -->
Workflow: Không cần duyệt — chỉ xem.
<!-- DOCX_P0509 -->
### Xem giờ OT tích lũy
<!-- DOCX_P0510 -->
Giải thích: Hiển thị giờ OT tích lũy trong tháng/năm so với hạn mức.
<!-- DOCX_P0511 -->
Mô tả
<!-- DOCX_P0512 -->
Actor: Nhân viên
<!-- DOCX_P0513 -->
Luồng chính:
<!-- DOCX_P0514 -->
Người dùng chọn Tháng và Năm cần tra cứu.
<!-- DOCX_P0515 -->
Hệ thống tổng hợp số giờ OT (Đã duyệt + Đang chờ duyệt) của nhân viên trong tháng và trong năm đó.
<!-- DOCX_P0516 -->
Hệ thống truy xuất hạn mức OT tối đa (Max hours) quy định cho nhân viên đó.
<!-- DOCX_P0517 -->
Hệ thống hiển thị các chỉ số so sánh: Tổng số giờ đã dùng, Số giờ còn lại (Remaining) so với hạn mức tháng và năm.
<!-- DOCX_P0518 -->
Cảnh báo hiển thị màu cam/đỏ nếu số giờ tích lũy sắp đạt hoặc đã vượt ngưỡng hạn mức.
<!-- DOCX_P0519 -->
Fields:
<!-- DOCX_TABLE_023 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Filter: Month / Year | Dropdown | Có | Tháng và Năm cần tra cứu giờ tích lũy. |
| 2 | Monthly Accumulated Hours | Số (Giờ) | Hiển thị | Tổng giờ OT đã dùng (Approved + Pending) trong tháng. |
| 3 | Monthly Cap Limit | Số (Giờ) | Hiển thị | Hạn mức OT tối đa trong tháng (VD: 40 giờ). |
| 4 | Monthly Remaining Hours | Số (Giờ) | Hiển thị | Số giờ OT còn lại trong tháng (Cap - Accumulated). |
| 5 | Yearly Accumulated Hours | Số (Giờ) | Hiển thị | Tổng giờ OT đã dùng (Approved + Pending) trong năm. |
| 6 | Yearly Cap Limit | Số (Giờ) | Hiển thị | Hạn mức OT tối đa trong năm (VD: 200 giờ / 300 giờ). |
| 7 | Yearly Remaining Hours | Số (Giờ) | Hiển thị | Số giờ OT còn lại trong năm. |
<!-- DOCX_P0520 -->
Workflow: Không cần duyệt — chỉ xem.
<!-- DOCX_P0521 -->
### Xuất form OT PDF
<!-- DOCX_P0522 -->
Giải thích: Xuất đơn OT dạng PDF.
<!-- DOCX_P0523 -->
Mô tả
<!-- DOCX_P0524 -->
Actor: Nhân viên / HR
<!-- DOCX_P0525 -->
Luồng chính:
<!-- DOCX_P0526 -->
Mở chi tiết đơn → Export PDF.
<!-- DOCX_P0527 -->
Workflow: Không cần duyệt.
<!-- DOCX_P0528 -->
Ràng buộc chính: template PDF theo dịch vụ tài liệu dùng chung.
<!-- DOCX_P0529 -->
### Duyệt / Từ chối đơn OT (Full Level)
<!-- DOCX_P0530 -->
Giải thích: Các cấp duyệt xem xét và quyết định kế hoạch đăng ký trước theo workflow Full Level (policy yêu cầu duyệt tới Management/GM); sau khi hoàn thành công việc, Line Manager xác nhận số giờ làm thêm thực tế trước khi chuyển HR đối soát.
<!-- DOCX_P0531 -->
Mô tả
<!-- DOCX_P0532 -->
Actor: Supervisor → DLM → LM → DGM → GM (điểm bắt đầu theo cấp originator) đối với duyệt kế hoạch; Line Manager xác nhận giờ thực tế.
<!-- DOCX_P0533 -->
Luồng chính:
<!-- DOCX_P0534 -->
Duyệt kế hoạch trước ca làm (Pre-approval):
<!-- DOCX_P0535 -->
Mở danh sách chờ duyệt (lọc: ngày, công ty, trạng thái).
<!-- DOCX_P0536 -->
Xem chi tiết (ngày, ca, giờ OT, hệ số, mô tả, giờ tích lũy).
<!-- DOCX_P0537 -->
Approve → chuyển cấp; Reject (có lý do) → Rejected.
<!-- DOCX_P0538 -->
Final approve tại GM → Pre-Approved (nhân viên được phép thực hiện công việc OT).
<!-- DOCX_P0539 -->
Khai báo và Xác nhận giờ thực tế sau ca làm (Actual Verification):
<!-- DOCX_P0540 -->
Sau khi hoàn thành công việc OT, nhân viên vào lại đơn mở chức năng "Khai báo giờ thực tế", nhập giờ bắt đầu/kết thúc thực tế (bước nhảy tối thiểu 1 giờ), tóm tắt kết quả công việc và bấm nộp.
<!-- DOCX_P0541 -->
Line Manager mở danh sách chờ xác nhận giờ thực tế, đối soát số giờ thực tế so với kế hoạch: Nếu đồng ý → Bấm Verify Actual Hours → Đơn chuyển sang bước HR Verify & Confirm trước khi auto-post vào bảng công tháng và phân hệ lương. Nếu không đồng ý → Bấm Reject (bắt buộc nhập lý do) → Trả về để nhân viên điều chỉnh lại số giờ thực tế.
<!-- DOCX_P0542 -->
Lưu ý: Lưu ý: policy yêu cầu kế hoạch OT phải duyệt tới Management/GM (muốn dừng ở LM phải điều chỉnh policy/authorization); số giờ ghi nhận vào Bảng công tháng (M04.07) và tính lương (M05) bắt buộc căn cứ trên số giờ OT thực tế đã được Line Manager xác nhận.
<!-- DOCX_P0543 -->
Fields — Grid danh sách duyệt: Select, Emp ID, Name, Department, Date, Shift, Planned OT Hours, Actual OT Hours (sau khi nộp thực tế), Accumulated, Status (link chi tiết).
<!-- DOCX_P0544 -->
Workflow: Full Level (Mục 4.4) cho duyệt kế hoạch ban đầu → Line Manager Verification cho số giờ thực tế sau ca làm.
<!-- DOCX_P0545 -->
Ràng buộc chính: Theo policy kế hoạch phải duyệt tới Management; sau khi hoàn thành công việc nhân viên bắt buộc phải nộp số giờ thực tế để Line Manager xác nhận; reject ở bất kỳ bước nào luôn trả đơn về originator kèm lý do.
<!-- DOCX_P0546 -->
### HR Verify & Confirm đơn OT
<!-- DOCX_P0547 -->
Giải thích: HR xác nhận đơn OT sau khi duyệt management, trước khi OT được tự động ghi vào bảng công; kiểm tra policy và hạn mức.
<!-- DOCX_P0548 -->
Mô tả
<!-- DOCX_P0549 -->
Actor: HR
<!-- DOCX_P0550 -->
Luồng chính:
<!-- DOCX_P0551 -->
Mở danh sách xác nhận OT.
<!-- DOCX_P0552 -->
Xem chi tiết (hạn mức, policy, công ty).
<!-- DOCX_P0553 -->
Xác nhận → auto-post; sai lệch → điều chỉnh/trả về (xem ghi chú đỏ tại 4.4).
<!-- DOCX_P0554 -->
Workflow: Bước HR xác nhận sau duyệt management, trước auto-post.
<!-- DOCX_P0555 -->
Ràng buộc chính: HR xác nhận trước khi ghi bảng công; quyền sửa giờ/hệ số — xem ghi chú đỏ tại 4.4.
<!-- DOCX_P0556 -->
### Kiểm tra hạn mức OT
<!-- DOCX_P0557 -->
Giải thích: Hệ thống áp hạn mức khi tạo/submit đơn.
<!-- DOCX_P0558 -->
Mô tả
<!-- DOCX_P0559 -->
Actor: Hệ thống (tự động)
<!-- DOCX_P0560 -->
Quy tắc: Onshore tối đa 40h/tháng, 200h/năm (mâu thuẫn 40h/tuần — xem ghi chú đỏ tại 4.1); mỗi ngày tối đa 4h ngày thường, 12h ngày nghỉ/lễ. Offshore tối đa 40h/tháng, 300h/năm, 2h/ngày.
<!-- DOCX_P0561 -->
Hành vi: vượt → chặn/cảnh báo/exception — xem ghi chú đỏ tại 4.5.1.
<!-- DOCX_P0562 -->
Workflow: Tự động.
<!-- DOCX_P0563 -->
Ràng buộc chính: hạn mức kiểm tra khi nộp; số tích lũy cập nhật theo tháng và năm.
<!-- DOCX_P0564 -->
### Tính hệ số & tiền OT
<!-- DOCX_P0565 -->
Giải thích: Tính hệ số và số tiền theo bảng hệ số có hiệu lực.
<!-- DOCX_P0566 -->
Mô tả
<!-- DOCX_P0567 -->
Actor: Hệ thống
<!-- DOCX_P0568 -->
Công thức: OT Amount = OT Hours × bảng hệ số; hệ số áp trên Lương cơ bản/176 — xem ghi chú đỏ tại 4.5.1.
<!-- DOCX_P0569 -->
Workflow: Tự động.
<!-- DOCX_P0570 -->
Ràng buộc chính: bảng hệ số có effective date, không hard-code.
<!-- DOCX_P0571 -->
### Gửi email thông báo
<!-- DOCX_P0572 -->
Giải thích: Thông báo theo ma trận sự kiện (Mục 4.7).
<!-- DOCX_P0573 -->
Mô tả
<!-- DOCX_P0574 -->
Actor: Hệ thống
<!-- DOCX_P0575 -->
Workflow: Tự động.
<!-- DOCX_P0576 -->
### Ghi nhận OT đã duyệt vào Bảng công tháng
<!-- DOCX_P0577 -->
Giải thích: Giờ OT đã duyệt được tự động thêm vào bảng công tháng.
<!-- DOCX_P0578 -->
Mô tả
<!-- DOCX_P0579 -->
Actor: Hệ thống
<!-- DOCX_P0580 -->
Luồng chính:
<!-- DOCX_P0581 -->
Sau final approval và HR xác nhận, ghi giờ vào bảng công tháng kèm tham chiếu nguồn.
<!-- DOCX_P0582 -->
Workflow: Tự động.
<!-- DOCX_P0583 -->
Ràng buộc chính: chỉ giờ đã duyệt mới được ghi.
<!-- DOCX_P0584 -->
### Cung cấp breakdown OT cho Phân hệ Lương
<!-- DOCX_P0585 -->
Giải thích: Cung cấp breakdown giờ/hệ số/số tiền cho Lương để tính lương và thu nhập chịu thuế TNCN — xem ghi chú đỏ bên dưới.
<!-- DOCX_P0586 -->
Mô tả
<!-- DOCX_P0587 -->
Actor: Hệ thống
<!-- DOCX_P0588 -->
Fields: Breakdown giờ và hệ số theo từng đơn, theo công ty, theo nhân viên cho kỳ lương.
<!-- DOCX_P0589 -->
Ghi chú — cần khách hàng xác nhận: Breakdown cụ thể (giờ + hệ số) chuyển sang phân hệ lương để phục vụ tính phần thu nhập miễn thuế TNCN.
<!-- DOCX_P0590 -->
Workflow: Tự động tại đầu vào lương.
<!-- DOCX_P0591 -->
Ràng buộc chính: Breakdown phân biệt giờ và hệ số theo từng công ty.
<!-- DOCX_P0592 -->
### Cấu hình bảng hệ số OT
<!-- DOCX_P0593 -->
Giải thích: HR duy trì bảng hệ số OT có effective date (không hard-code).
<!-- DOCX_P0594 -->
Mô tả
<!-- DOCX_P0595 -->
Actor: HR Administrator
<!-- DOCX_P0596 -->
Fields: Loại ngày × ca × hệ số; effective date; version.
<!-- DOCX_P0597 -->
Workflow: Không cần duyệt (cấu hình).
<!-- DOCX_P0598 -->
Ràng buộc chính: mọi thay đổi đều có effective date.
<!-- DOCX_P0599 -->
### Cấu hình hạn mức OT
<!-- DOCX_P0600 -->
Giải thích: HR cấu hình hạn mức OT, cờ apply-before-working và cờ HR review.
<!-- DOCX_P0601 -->
Mô tả
<!-- DOCX_P0602 -->
Actor: HR Administrator
<!-- DOCX_P0603 -->
Fields: Max giờ/tháng, /năm, /ngày theo Onshore/Offshore; Apply-before-working; bật HR review; hành vi vượt hạn mức (cảnh báo/chặn).
<!-- DOCX_P0604 -->
Workflow: Không cần duyệt (cấu hình).
<!-- DOCX_P0605 -->
Ràng buộc chính: hạn mức có effective date và theo vị trí làm việc (Onshore/Offshore).
<!-- DOCX_P0606 -->
### Xem báo cáo OT
<!-- DOCX_P0607 -->
Giải thích: Báo cáo OT tháng và tích lũy với bộ lọc và xuất PDF.
<!-- DOCX_P0608 -->
Mô tả
<!-- DOCX_P0609 -->
Actor: HR / Quản lý
<!-- DOCX_P0610 -->
Luồng chính:
<!-- DOCX_P0611 -->
Chọn loại báo cáo.
<!-- DOCX_P0612 -->
Áp bộ lọc (Month/from-to, loại nhân viên, công ty, phòng ban).
<!-- DOCX_P0613 -->
Xem/xuất PDF.
<!-- DOCX_P0614 -->
Workflow: Không cần duyệt — chỉ xem.
<!-- DOCX_P0615 -->
## Business Rules
<!-- DOCX_TABLE_024 -->
| Rule | Chi tiết |
| --- | --- |
| Định nghĩa OT | OT = khoảng thời gian làm việc ngoài giờ làm việc chuẩn |
| Ghi nhận theo công ty | OT ghi theo từng công ty: Hoang Long hoặc Hoan Vu; nguồn phân loại — xem ghi chú đỏ bên dưới |
| Ca làm việc | Ca ngày: 06:00–22:00; ca đêm: 22:00–06:00 hôm sau |
| Đơn vị tối thiểu | Đơn vị nhỏ nhất = 1 giờ |
| Bảng hệ số | Nhân viên Offshore làm việc vượt quá ca làm việc tiêu chuẩn (3 tuần hoặc 4 tuần) sẽ được hưởng chế độ làm thêm giờ (OT) căn cứ theo quy định của Bộ luật Lao động (entitled OT as per Labor Code) |
| Xuyên đêm (cross-midnight) | Ca đêm 22:00–06:00 tính cho ngày bắt đầu; loại ngày theo ngày bắt đầu |
| Hạn mức Onshore | Onshore tối đa 40h/tháng, 200h/năm — mâu thuẫn 40h/tuần, xem ghi chú đỏ tại 4.1 |
| Đăng ký trước khi làm | Đơn OT trước khi làm việc; HR có quyền review & reject |
| Max ngày Onshore | Tối đa 4h ngày thường; tối đa 12h ngày nghỉ/lễ |
| Hạn mức Offshore | Offshore tối đa 40h/tháng, 300h/năm, 2h/ngày |
| Auto-post | Dữ liệu giờ OT chỉ được tự động ghi vào Bảng công tháng và chuyển sang tính lương sau khi đơn đạt trạng thái Verified (tức là số giờ thực tế đã được Line Manager xác nhận), chứ không lấy theo số giờ đăng ký dự kiến ban đầu. |
| Cấp duyệt | Policy yêu cầu OT duyệt tới Management/GM (Full Level) |
| Approved vs. actual | Sau khi ca làm thêm kết thúc, nhân viên vào lại đơn OT đã Approved để điền số giờ làm thực tế và bấm nộp; đơn chuyển lên Line Manager phê duyệt/xác nhận (Verification). |
| Phụ cấp liên quan | Offshore đi đào tạo/công tác trong time-off: 100% lương cơ bản; offshore làm onshore trong time-off: 150% lương giờ (max 8h/ngày); làm quá shift chuẩn 3/4 tuần: OT theo BLLĐ; onshore làm offshore cuối tuần: 200% lương ngày, ngày lễ: 300% — phân định OT/phụ cấp tránh trả trùng — xem ghi chú đỏ bên dưới |
| Extended working day | Quy đổi làm thêm giờ theo quy định của BLLĐ đối với thời gian làm việc vượt ca tiêu chuẩn 3-4 tuần. |
| Báo cáo tích lũy | Accumulated OT theo tháng + tổng năm; lọc Month/from-to/loại nhân viên/công ty/phòng ban |
| Lao động đặc biệt | Mang thai (tháng 7+) / nuôi con (<12 tháng): chặn OT hay exception — xem ghi chú đỏ bên dưới |
| OT nhóm | Giám sát tạo OT nhóm với phân bổ giờ khác nhau; 1 người vượt hạn → chặn cá nhân hay reject cả nhóm — xem ghi chú đỏ bên dưới |
| Timezone | Giờ OT ghi theo GMT+7 hay giờ giàn khoan/lịch thực tế — xem ghi chú đỏ tại 4.5.1 |
| Tách quỹ lương OT | Quỹ lương OT theo pháp nhân; cost center khác công ty; hạn mức theo cá nhân hay công ty — xem ghi chú đỏ tại 4.5.1 |
| An toàn lao động | Giới hạn số ngày OT liên tiếp (VD: ≤7 ngày liên tiếp trên giàn) — xem ghi chú đỏ bên dưới |
| Ủy quyền & làm đơn hộ | Hai loại ủy quyền (chức năng/pháp lý); tạo đơn hộ có lưu người tạo thực (audit); admin chuyển người duyệt khi người duyệt nghỉ việc — xem Mục 2.3 |
<!-- DOCX_P0616 -->
Ghi chú — cần khách hàng xác nhận: cách xác định công ty OT (HL/HV) theo employer, project/cost center hay nơi làm việc; phân loại phụ cấp offshore/onshore để tránh trả trùng; thời điểm bắt đầu extended working day (liên hệ "ngày 29" trên bảng công); quy tắc chặn với lao động mang thai/nuôi con nhỏ; hành vi OT nhóm khi 1 người vượt hạn mức; giới hạn số ngày OT liên tiếp; và việc có tích hợp dữ liệu attendance/roster để kiểm tra giờ thực tế không.
<!-- DOCX_P0617 -->
## Ma trận Email thông báo
<!-- DOCX_TABLE_025 -->
| Sự kiện | To | CC |
| --- | --- | --- |
| Submit | Next approver | Originator |
| Approve — chuyển cấp | Next approver | Originator + approver vừa hành động |
| Reject | Originator | Toàn bộ approver đã tham gia |
| Final Approve | Originator | Toàn bộ approver đã tham gia |
| Recall | Originator | Toàn bộ approver đã tham gia |
| Cancel | Originator | Toàn bộ approver đã tham gia |
| HR reviewed/rejected | Originator | HR Manager, HR personnel |
| Làm đơn hộ | TO: người được làm hộ | CC: người tạo thực tế (thư ký/người làm giúp) — xem 2.3 |
<!-- DOCX_P0618 -->
## Báo cáo
<!-- DOCX_TABLE_026 -->
| STT | Báo cáo | Người xem | Nội dung |
| --- | --- | --- | --- |
| 1 | My OT Application List | Nhân viên / HR | Đơn OT theo năm |
| 2 | Monthly OT Report | Quản lý / HR | Ngày, ca, giờ OT, mô tả theo từng staff trong tháng |
| 3 | Accumulated OT Report | Quản lý / HR | Tổng tháng + năm của mọi staff; lọc Month/from-to/loại nhân viên/công ty/phòng ban |
| 4 | Xuất PDF | Theo quyền | Form đơn OT PDF |
| 5 | OT Breakdown → Lương | HR / Lương | Breakdown giờ + hệ số + tiền — xem ghi chú đỏ tại 4.5.14 |
<!-- DOCX_P0619 -->
## Thiết lập (Settings)
<!-- DOCX_TABLE_027 -->
| STT | Chức năng | Người thao tác | Mô tả |
| --- | --- | --- | --- |
| 1 | Bảng hệ số OT | HR Administrator | Hệ số theo loại ngày & ca, effective date |
| 2 | Hạn mức OT | HR Administrator | Max giờ/tháng, /năm, /ngày theo Onshore/Offshore |
| 3 | Apply-before-working | HR Administrator | Bắt buộc đăng ký trước khi làm |
| 4 | HR Review | HR Administrator | Bật/tắt HR review & reject |
| 5 | Cấu hình exception | HR Administrator | Cảnh báo/chặn/exception khi vượt hạn mức |
<!-- DOCX_P0620 -->
## Phụ thuộc
<!-- DOCX_P0621 -->
Workflow Full Level và dịch vụ thông báo (M01 dùng chung); loại nhân viên (Onshore/Offshore), công ty, phòng ban, lương cơ bản (M02 dùng chung); bảng công tháng (auto-post, reversal); lịch đặc biệt; phân hệ lương (tiền OT, breakdown TNCN); migration; audit trail.
<!-- DOCX_P0622 -->
# M04.03 — Công tác Cá nhân
<!-- DOCX_P0623 -->
## Mục đích
<!-- DOCX_P0624 -->
Quản lý toàn bộ vòng đời đơn công tác cá nhân: khoảng ngày liên tục, mục đích chuyến đi / Cost Owner (HL, HV, HLHV), phân loại ngày onshore/offshore/business để hưởng đúng phụ cấp, khai báo nhu cầu hậu cần (Passport, Visa, Vé máy bay, Xe/Tàu cao tốc, Khách sạn, Allowance days), luồng duyệt Full Level, ghi nhận ngày công tác đã duyệt vào bảng công tháng, xử lý hủy (hủy toàn bộ chuyến đi — phải tạo đơn mới), báo cáo và thiết lập.
<!-- DOCX_P0625 -->
## Actors
<!-- DOCX_P0626 -->
Nhân viên, các cấp duyệt (Full Level), HR, Bảng công tháng và PIC Hậu cần — xem Mục 2.1.
<!-- DOCX_P0627 -->
## Workflow duyệt
<!-- DOCX_P0628 -->
Workflow Full Level — chuỗi tương tự Mục 4.4 (Supervisor → DLM → LM → DGM → GM Final Approve); không có bước HR trong luồng chính (HR phụ trách cấu hình/báo cáo).
<!-- DOCX_P0629 -->
Cancel sau khi submit/approve hủy toàn bộ chuyến đi; nhân viên phải tạo Travel Request mới — đơn đã duyệt không bao giờ sửa trực tiếp.
<!-- DOCX_P0630 -->
Làm đơn hộ, ủy quyền (hai loại) và chuyển người duyệt — xem Mục 2.3; áp dụng cho mọi workflow đơn trong module này.
<!-- DOCX_P0631 -->
Trạng thái: `Draft → Submitted → In Review → Approved (Final) / Rejected / Recalled / Cancelled`.
<!-- DOCX_P0632 -->
## Sơ đồ Workflow
<!-- DOCX_P0633 -->
![Embedded DOCX image image3.png](assets-v5/image3.png)
<!-- DOCX_P0634 -->
Hình 3 — Luồng duyệt đơn công tác
<!-- DOCX_P0635 -->
## Use Cases
<!-- DOCX_P0636 -->
16 use case dưới đây quy về một số ít màn hình — nhiều use case dùng chung 1 màn hình, còn các use case hệ thống thì không có màn hình:
<!-- DOCX_TABLE_028 -->
| STT | Use cases | Màn hình / UI |
| --- | --- | --- |
| 1 | Tạo đơn | Form đơn công tác (nút thay đổi theo trạng thái; hậu cần = checkbox trên form) |
| 2 | Submit | Tạo đơn |
| 3 | Recall | Tạo đơn |
| 4 | Cancel | Tạo đơn |
| 5 | Hậu cần | Tạo đơn |
| 6 | Xem danh sách/lịch sử | Màn hình danh sách/lịch sử công tác |
| 7 | Xuất PDF / Email | Nút trên mọi màn hình list/detail |
| 8 | Duyệt/Từ chối | Màn hình danh sách duyệt công tác |
| 9 | Kiểm tra ngày | Hệ thống — không có màn hình |
| 10 | Phân loại ngày | Hệ thống — không có màn hình |
| 11 | Email | Hệ thống — không có màn hình |
| 12 | Ghi bảng công | Hệ thống — không có màn hình |
| 13 | Kiểm tra chứng chỉ | Hệ thống — không có màn hình |
| 14 | Quản lý bảo hiểm & chi phí | Phần cập nhật trên chi tiết đơn đã duyệt (PIC) |
| 15 | Cấu hình phụ cấp/policy | Màn hình Travel Settings (HR) |
| 16 | Xem báo cáo | Màn hình báo cáo công tác (lọc staff/dept/year/company) |
<!-- DOCX_P0637 -->
→ 6 màn hình tổng cộng (Nhân viên 2 · Approver 1 · HR 2 · PIC 1) + 5 use case hệ thống.
<!-- DOCX_P0638 -->
### Tạo đơn công tác
<!-- DOCX_P0639 -->
Giải thích: Nhân viên đăng ký chuyến công tác với mục đích/cost owner, khoảng ngày liên tục, phân loại ngày và nhu cầu hậu cần.
<!-- DOCX_P0640 -->
Mô tả
<!-- DOCX_P0641 -->
Actor: Nhân viên
<!-- DOCX_P0642 -->
Trigger: Nhân viên cần đi công tác (onshore/offshore, trong nước/nước ngoài).
<!-- DOCX_P0643 -->
Điều kiện trước: Nhân viên tồn tại; đi offshore: chứng chỉ còn hiệu lực (Offshore Medical + BOSIET/HUET — xem ghi chú đỏ bên dưới); không trùng lịch.
<!-- DOCX_P0644 -->
Luồng chính:
<!-- DOCX_P0645 -->
Chọn Travel Purpose / Cost Owner: HL, HV hoặc HLHV.
<!-- DOCX_P0646 -->
Nhập From–To Date (khoảng ngày liên tục).
<!-- DOCX_P0647 -->
Hệ thống validate: ngày liên tục, loại trừ cuối tuần/alternative day-off/ngày lễ.
<!-- DOCX_P0648 -->
Phân loại từng ngày Onshore / Offshore / Business.
<!-- DOCX_P0649 -->
Khai báo Logistics Needs.
<!-- DOCX_P0650 -->
Nhập Reason/Purpose (bắt buộc).
<!-- DOCX_P0651 -->
Chuyến đi phục vụ đồng thời HL JOC & HV JOC: khai báo 50/50 hoặc tỷ lệ tay — xem ghi chú đỏ bên dưới.
<!-- DOCX_P0652 -->
Kiểm tra chứng chỉ cho chuyến offshore.
<!-- DOCX_P0653 -->
Lưu Draft hoặc Submit.
<!-- DOCX_P0654 -->
Điều kiện sau: Draft được lưu; khi Submit vào workflow Full Level.
<!-- DOCX_P0655 -->
Ngoại lệ: Cần làm việc vào cuối tuần/lễ → hệ thống nhắc tạo đơn OT riêng. Chứng chỉ hết hạn → cảnh báo (soft) hoặc chặn (hard) theo cấu hình.
<!-- DOCX_P0656 -->
Làm đơn hộ: đơn có thể được thư ký (hoặc nhân viên khác) tạo hộ người đi công tác; người tạo thực tế luôn được lưu (xem 2.3).
<!-- DOCX_P0657 -->
Lưu ý:
<!-- DOCX_P0658 -->
Khi nhân viên Onshore được điều động đi công tác ra ngoài giàn, những ngày làm việc ngoài giàn phải được ghi nhận trên Timesheet là Làm việc ngoài giàn (Offshore working) thay vì công tác (Business travel).
<!-- DOCX_P0659 -->
Chế độ phụ cấp: Nhân viên được hưởng Phụ cấp làm việc ngoài giàn (Offshore allowance) thay vì phụ cấp công tác thông thường (Business allowance).
<!-- DOCX_P0660 -->
Fields — Form đơn công tác:
<!-- DOCX_TABLE_029 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Travel Purpose / Cost Owner | Dropdown (HL/HV/HLHV) | Có | Phân biệt mục đích chuyến đi theo công ty |
| 2 | Company | Dropdown (HL/HV) | Có | Công ty của chuyến đi |
| 3 | From Date | Ngày | Có | Ngày bắt đầu |
| 4 | To Date | Ngày | Có | ≥ From Date |
| 5 | Chi tiết ngày công tác | Grid | Có | Ngày liên tục; loại trừ cuối tuần/alternative day-off/ngày lễ |
| 6 | Day Classification | Enum (Business/Offshore/Onshore/Standby) | Tự động | Phân loại từng ngày; Standby — xem ghi chú đỏ bên dưới |
| 7 | Allowance Days | Số | Tự tính | Số ngày hưởng phụ cấp; cơ sở tính — xem ghi chú đỏ bên dưới |
| 8 | Reason / Purpose of Trip | Text (500) | Có | Mô tả mục đích |
| 9 | Passport required | Checkbox | Không | Nhu cầu hậu cần |
| 10 | Visa required | Checkbox | Không | Nhu cầu hậu cần |
| 11 | Air ticket required | Checkbox | Không | Nhu cầu hậu cần |
| 12 | Car / Hydrofoil required | Checkbox | Không | Nhu cầu hậu cần |
| 13 | Accommodation required | Checkbox + số ngày | Không | Số đêm lưu trú |
| 14 | Allowance days (nhập tay) | Số | Không | Ghi đè nếu cần |
| 15 | Tỷ lệ phân bổ (HL + HV) | Số (%) | Theo trường hợp | 50/50 hoặc nhập tay — xem ghi chú đỏ bên dưới |
| 16 | Bảo hiểm du lịch (nước ngoài) | Reference/Note | Không | PIC cập nhật chi phí — xem ghi chú đỏ bên dưới |
| 17 | Attachment | File | Không | Hộ chiếu/visa/chứng từ liên quan |
| 18 | Status | Enum | Tự động | Draft, Submitted, In Review, Approved, Rejected, Recalled, Cancelled |
| 19 | Người tạo / Tạo hộ (On-behalf) | Reference | Tự động | Người tạo thực tế luôn được lưu (audit); mặc định thư ký được tạo hộ cho sếp — xem 2.3 |
<!-- DOCX_P0661 -->
Ghi chú — cần khách hàng xác nhận: cơ sở tính allowance days (travel day, work day, night stay hay segment) và cách ghi phụ cấp vào lương; quy tắc Standby khi chuyến ra giàn bị hoãn tại sân bay/cảng (mã công và mức phụ cấp); các mục hậu cần là cờ đơn thuần hay workflow đặt chỗ; quy tắc phân bổ 50/50 hay tỷ lệ tay cho chuyến phục vụ 2 JOC; và việc quản lý bảo hiểm du lịch cho chuyến nước ngoài.
<!-- DOCX_P0662 -->
Workflow: Không cần duyệt khi tạo; submit qua 5.5.2 (Full Level, Mục 5.4).
<!-- DOCX_P0663 -->
Ràng buộc chính: một mục đích mỗi đơn; ngày liên tục loại trừ ngày không làm việc; làm việc các ngày đó phải tạo đơn OT riêng.
<!-- DOCX_P0664 -->
### Submit đơn công tác
<!-- DOCX_P0665 -->
Giải thích: Kiểm tra ngày, chứng chỉ và nộp đơn vào workflow.
<!-- DOCX_P0666 -->
Mô tả
<!-- DOCX_P0667 -->
Actor: Nhân viên
<!-- DOCX_P0668 -->
Luồng chính:
<!-- DOCX_P0669 -->
Bấm Submit.
<!-- DOCX_P0670 -->
Hệ thống validate (ngày liên tục, loại trừ lễ, chứng chỉ).
<!-- DOCX_P0671 -->
Resolve approver đầu tiên; trạng thái → Submitted.
<!-- DOCX_P0672 -->
Workflow: Chuỗi Full Level (Mục 5.4).
<!-- DOCX_P0673 -->
Ràng buộc chính: ngày và chứng chỉ được kiểm tra trước khi nộp.
<!-- DOCX_P0674 -->
### Rút đơn công tác (Recall)
<!-- DOCX_P0675 -->
Giải thích: Rút đơn đã submit trước khi final approval.
<!-- DOCX_P0676 -->
Mô tả
<!-- DOCX_P0677 -->
Actor: Nhân viên
<!-- DOCX_P0678 -->
Luồng chính:
<!-- DOCX_P0679 -->
Chọn đơn đã submit → Recall.
<!-- DOCX_P0680 -->
Trạng thái → Draft/Recalled; email cho approver đã tham gia.
<!-- DOCX_P0681 -->
Workflow: Không cần duyệt — hiệu lực ngay.
<!-- DOCX_P0682 -->
### Hủy đơn công tác (Cancel)
<!-- DOCX_P0683 -->
Giải thích: Hủy toàn bộ chuyến đi; đơn đã duyệt không được sửa — phải tạo Travel Request mới.
<!-- DOCX_P0684 -->
Mô tả
<!-- DOCX_P0685 -->
Actor: Nhân viên
<!-- DOCX_P0686 -->
Luồng chính:
<!-- DOCX_P0687 -->
Chọn đơn (Submitted hoặc Approved) → Cancel.
<!-- DOCX_P0688 -->
Xác nhận: hủy toàn bộ chuyến đi — không hủy một phần ngày.
<!-- DOCX_P0689 -->
Tạo Travel Request mới nếu vẫn cần đi.
<!-- DOCX_P0690 -->
Hệ thống xử lý reversal: đặt chỗ/hậu cần, bảng công, phụ cấp.
<!-- DOCX_P0691 -->
Email các bên.
<!-- DOCX_P0692 -->
Ghi chú — cần khách hàng xác nhận: việc hủy đơn công tác có cần phê duyệt không, và cách đảo đặt chỗ, bảng công, phụ cấp (kèm liên kết đơn thay thế).
<!-- DOCX_P0693 -->
Workflow: Hủy — phê duyệt, xem ghi chú đỏ trên.
<!-- DOCX_P0694 -->
Ràng buộc chính: chuyến bị hủy không bao giờ giữ lại một phần; chuyến mới phải tạo đơn mới.
<!-- DOCX_P0695 -->
### Khai báo nhu cầu hậu cần
<!-- DOCX_P0696 -->
Giải thích: Đánh dấu các dịch vụ hỗ trợ chuyến đi trên đơn (checkbox + số ngày).
<!-- DOCX_P0697 -->
Mô tả
<!-- DOCX_P0698 -->
Actor: Nhân viên
<!-- DOCX_P0699 -->
Luồng chính:
<!-- DOCX_P0700 -->
Trên đơn, tick Passport/Visa/Vé máy bay/Xe/Tàu cao tốc/Khách sạn (số ngày)/Allowance days.
<!-- DOCX_P0701 -->
Hệ thống lưu dưới dạng hạng mục của đơn.
<!-- DOCX_P0702 -->
Fields: Như dòng 9–14 của Form đơn công tác (5.5.1).
<!-- DOCX_P0703 -->
Workflow: Không cần duyệt (thông tin trên đơn).
<!-- DOCX_P0704 -->
Ràng buộc chính: khai báo tại thời điểm tạo đơn; không thay đổi sau final approval.
<!-- DOCX_P0705 -->
### Xem danh sách / lịch sử đơn công tác
<!-- DOCX_P0706 -->
Giải thích: Danh sách đơn công tác theo năm kèm bộ lọc.
<!-- DOCX_P0707 -->
Mô tả
<!-- DOCX_P0708 -->
Actor: Nhân viên / HR
<!-- DOCX_P0709 -->
Fields: Bộ lọc From–To, Staff, Department, Year, Company, Status; grid: Request No, Emp ID, Name, Company, Purpose, From/To, Allowance Days, Status (link chi tiết).
<!-- DOCX_P0710 -->
Workflow: Không cần duyệt — chỉ xem.
<!-- DOCX_P0711 -->
### Xuất form công tác PDF / Email
<!-- DOCX_P0712 -->
Giải thích: Xuất form công tác dạng PDF hoặc gửi email.
<!-- DOCX_P0713 -->
Mô tả
<!-- DOCX_P0714 -->
Actor: Nhân viên / HR
<!-- DOCX_P0715 -->
Luồng chính:
<!-- DOCX_P0716 -->
Mở chi tiết đơn → Export PDF / Email.
<!-- DOCX_P0717 -->
Ghi chú — cần khách hàng xác nhận: template PDF/email và các chữ ký hiển thị.
<!-- DOCX_P0718 -->
Workflow: Không cần duyệt.
<!-- DOCX_P0719 -->
Ràng buộc chính: template PDF theo dịch vụ tài liệu dùng chung.
<!-- DOCX_P0720 -->
### Duyệt / Từ chối đơn công tác
<!-- DOCX_P0721 -->
Giải thích: Các cấp duyệt xem xét và quyết định theo workflow Full Level.
<!-- DOCX_P0722 -->
Mô tả
<!-- DOCX_P0723 -->
Actor: Supervisor → DLM → LM → DGM → GM (điểm bắt đầu theo cấp originator)
<!-- DOCX_P0724 -->
Luồng chính:
<!-- DOCX_P0725 -->
Mở danh sách chờ duyệt.
<!-- DOCX_P0726 -->
Xem chi tiết (ngày, mục đích, phân loại, allowance days, hậu cần).
<!-- DOCX_P0727 -->
Approve → chuyển cấp; Reject (có lý do) → Rejected.
<!-- DOCX_P0728 -->
Final approve tại GM → Approved → auto-post.
<!-- DOCX_P0729 -->
Fields — Grid danh sách duyệt: Select, Emp ID, Name, Department, Company, Purpose (HL/HV/HLHV), From–To, Allowance Days, Status (link chi tiết).
<!-- DOCX_P0730 -->
Workflow: Full Level (Mục 5.4).
<!-- DOCX_P0731 -->
Ràng buộc chính: toàn bộ đơn được duyệt hoặc từ chối cùng lúc; reject trả đơn về originator.
<!-- DOCX_P0732 -->
### Kiểm tra ngày công tác
<!-- DOCX_P0733 -->
Giải thích: Hệ thống kiểm tra khoảng ngày liên tục và loại trừ ngày không làm việc.
<!-- DOCX_P0734 -->
Mô tả
<!-- DOCX_P0735 -->
Actor: Hệ thống (tự động)
<!-- DOCX_P0736 -->
Quy tắc: Ngày liên tục; loại trừ cuối tuần/alternative day-off/ngày lễ; làm việc các ngày đó → cần đơn OT riêng.
<!-- DOCX_P0737 -->
Workflow: Tự động.
<!-- DOCX_P0738 -->
Ràng buộc chính: khoảng ngày liên tục; loại trừ ngày không làm việc.
<!-- DOCX_P0739 -->
### Phân loại ngày Onshore / Offshore / Business
<!-- DOCX_P0740 -->
Giải thích: Phân loại từng ngày công tác để áp đúng loại phụ cấp.
<!-- DOCX_P0741 -->
Mô tả
<!-- DOCX_P0742 -->
Actor: Hệ thống (tự động)
<!-- DOCX_P0743 -->
Quy tắc: Ngày đầu trước khi demobilization → Business allowance; các ngày sau làm việc offshore → Offshore allowance; onshore đi offshore: phân biệt "offshore working" vs. "business trip"; ngày chờ chuyến bị hoãn tại sân bay/cảng → mã Standby trên bảng công.
<!-- DOCX_P0744 -->
Workflow: Tự động.
<!-- DOCX_P0745 -->
Ràng buộc chính: phân loại theo từng ngày và quyết định loại phụ cấp.
<!-- DOCX_P0746 -->
### Gửi email thông báo
<!-- DOCX_P0747 -->
Giải thích: Thông báo theo ma trận sự kiện (Mục 5.7).
<!-- DOCX_P0748 -->
Mô tả
<!-- DOCX_P0749 -->
Actor: Hệ thống
<!-- DOCX_P0750 -->
Workflow: Tự động.
<!-- DOCX_P0751 -->
### Ghi nhận ngày công tác đã duyệt vào Bảng công tháng
<!-- DOCX_P0752 -->
Giải thích: Ngày công tác đã duyệt được tự động ghi vào bảng công tháng kèm source tracking.
<!-- DOCX_P0753 -->
Mô tả
<!-- DOCX_P0754 -->
Actor: Hệ thống
<!-- DOCX_P0755 -->
Luồng chính:
<!-- DOCX_P0756 -->
Sau final approval, ghi từng ngày công tác vào bảng công tháng kèm tham chiếu nguồn.
<!-- DOCX_P0757 -->
Workflow: Tự động.
<!-- DOCX_P0758 -->
Ràng buộc chính: chỉ ngày công tác đã duyệt mới được ghi.
<!-- DOCX_P0759 -->
### Kiểm tra chứng chỉ offshore
<!-- DOCX_P0760 -->
Giải thích: Kiểm tra hiệu lực Offshore Medical + BOSIET/HUET trước khi duyệt chuyến offshore.
<!-- DOCX_P0761 -->
Mô tả
<!-- DOCX_P0762 -->
Actor: Hệ thống (tự động khi tạo/submit chuyến offshore)
<!-- DOCX_P0763 -->
Hành vi: chứng chỉ hết hạn → cảnh báo hoặc chặn theo cấu hình; có thể đính kèm Giấy miễn trừ (Waiver) do Ban Giám đốc phê duyệt để tiếp tục — xem ghi chú đỏ tại 5.5.1.
<!-- DOCX_P0764 -->
Workflow: Tự động.
<!-- DOCX_P0765 -->
Ràng buộc chính: chứng chỉ phải còn hiệu lực cho toàn bộ thời gian offshore của chuyến đi.
<!-- DOCX_P0766 -->
### Quản lý bảo hiểm & chi phí chuyến đi (PIC)
<!-- DOCX_P0767 -->
Giải thích: PIC Hậu cần cập nhật bảo hiểm du lịch và chi phí hậu cần trên đơn.
<!-- DOCX_P0768 -->
Mô tả
<!-- DOCX_P0769 -->
Actor: PIC Hậu cần — vai trò cần khách hàng xác nhận
<!-- DOCX_P0770 -->
Luồng chính:
<!-- DOCX_P0771 -->
Mở đơn đã duyệt.
<!-- DOCX_P0772 -->
Cập nhật chi phí/trạng thái/vendor/attachment.
<!-- DOCX_P0773 -->
Bảo hiểm du lịch cho chuyến nước ngoài — xem ghi chú đỏ tại 5.5.1.
<!-- DOCX_P0774 -->
Workflow: PIC cập nhật sau duyệt — cần xác nhận.
<!-- DOCX_P0775 -->
Ràng buộc chính: cập nhật chi phí không làm thay đổi ngày công tác đã duyệt.
<!-- DOCX_P0776 -->
### Cấu hình phụ cấp & policy công tác
<!-- DOCX_P0777 -->
Giải thích: HR cấu hình loại/mức phụ cấp và cài đặt kiểm tra chứng chỉ.
<!-- DOCX_P0778 -->
Mô tả
<!-- DOCX_P0779 -->
Actor: HR Administrator
<!-- DOCX_P0780 -->
Fields: Policy phụ cấp (Business/Offshore mức, điều kiện); bật/tắt kiểm tra chứng chỉ, cảnh báo/chặn; loại chuyến (onshore/offshore, trong nước/nước ngoài); policy Standby.
<!-- DOCX_P0781 -->
Workflow: Không cần duyệt (cấu hình).
<!-- DOCX_P0782 -->
Ràng buộc chính: mọi thay đổi đều có effective date.
<!-- DOCX_P0783 -->
### Xem báo cáo công tác
<!-- DOCX_P0784 -->
Giải thích: Báo cáo đơn công tác với bộ lọc và xuất PDF.
<!-- DOCX_P0785 -->
Mô tả
<!-- DOCX_P0786 -->
Actor: HR / Quản lý
<!-- DOCX_P0787 -->
Luồng chính:
<!-- DOCX_P0788 -->
Chọn báo cáo.
<!-- DOCX_P0789 -->
Lọc theo Staff / Department / Year / Company.
<!-- DOCX_P0790 -->
Xem/xuất PDF.
<!-- DOCX_P0791 -->
Workflow: Không cần duyệt — chỉ xem.
<!-- DOCX_P0792 -->
## Business Rules
<!-- DOCX_TABLE_030 -->
| Rule | Chi tiết |
| --- | --- |
| Mục đích / Cost Owner | Đơn công tác phải phân biệt rõ mục đích chuyến đi cho HL, HV hoặc HLHV — xem ghi chú đỏ tại 5.5.1 |
| Ghi nhận bảng công | Ngày công tác đã duyệt tự động ghi vào bảng công tháng (lưu tham chiếu nguồn) |
| Ngày liên tục | Đơn ghi nhận các ngày liên tục; mỗi ngày là một day segment |
| Loại trừ ngày nghỉ/lễ | Ngày công tác loại trừ day-off (cuối tuần/alternative day-off) và ngày lễ; làm việc các ngày đó → đơn OT riêng bắt buộc |
| Phân loại phụ cấp | Onshore đi offshore: ngày đầu trước demobilization → Business allowance, các ngày sau làm việc → Offshore allowance — xem ghi chú đỏ tại 5.5.1 |
| Nhu cầu hậu cần | Cờ trên đơn: Passport, Visa, Vé máy bay, Xe/Tàu cao tốc, Khách sạn (số ngày), Allowance days — xem ghi chú đỏ tại 5.5.1 |
| Hủy toàn bộ chuyến | Hủy Travel Request = hủy toàn bộ chuyến đi; phải tạo Travel Request mới; đơn đã duyệt không bao giờ sửa |
| Reversal | Khi hủy: đảo đặt chỗ, bảng công, phụ cấp; liên kết đơn thay thế — xem ghi chú đỏ tại 5.5.4 |
| Ghi ngày nghỉ/lễ | Các ngày cuối tuần (weekend) và ngày lễ (public holidays) rơi vào khoảng thời gian công tác vẫn không tính giờ làm việc bình thường (8h) trên Bảng công Timesheet. Tuy nhiên, nhân viên VẪN ĐƯỢC HƯỞNG TIỀN PHỤ CẤP CÔNG TÁC (Travel Allowance) cho những ngày này (Staff still receive travel allowances for those days). Cập nhật trường Allowance Days: Công thức tính số ngày hưởng phụ cấp tính trên toàn bộ các ngày của đợt công tác (bao gồm cả ngày nghỉ tuần và ngày lễ). |
| Standby | Chờ chuyến ra giàn bị hoãn tại sân bay/cảng (1–2 ngày) → mã Standby trên bảng công (dòng Others); mức phụ cấp — xem ghi chú đỏ tại 5.5.1 |
| Chứng chỉ offshore | Chuyến offshore yêu cầu Offshore Medical + BOSIET/HUET còn hiệu lực; hết hạn → cảnh báo/chặn; có thể đính kèm Giấy miễn trừ (Waiver) do Ban Giám đốc phê duyệt để tiếp tục — xem ghi chú đỏ tại 5.5.1 |
| Phân bổ chi phí 2 JOC | Chuyến phục vụ đồng thời HL JOC & HV JOC: phân bổ phụ cấp/hậu cần 50/50 hoặc tỷ lệ tay — xem ghi chú đỏ tại 5.5.1 |
| Bảo hiểm du lịch | Chuyến nước ngoài: quản lý mua bảo hiểm du lịch; PIC cập nhật chi phí |
| Chống trùng lịch | Không trùng lịch với nghỉ/OT/công tác trên cùng time slice |
| Ngoài scope | Per diem / tạm ứng / expense claim không thuộc scope — xem ghi chú đỏ bên dưới |
| Ủy quyền & làm đơn hộ | Hai loại ủy quyền (chức năng/pháp lý); tạo đơn hộ có lưu người tạo thực (audit); admin chuyển người duyệt khi người duyệt nghỉ việc — xem Mục 2.3 |
<!-- DOCX_P0793 -->
Lưu ý: Khi nhân viên Onshore được điều động đi công tác ra ngoài giàn, những ngày làm việc ngoài giàn phải được ghi nhận trên Timesheet là Làm việc ngoài giàn (Offshore working) thay vì công tác (Business travel). Chế độ phụ cấp: Nhân viên được hưởng Phụ cấp làm việc ngoài giàn (Offshore allowance) thay vì phụ cấp công tác thông thường (Business allowance)..
<!-- DOCX_P0794 -->
## Ma trận Email thông báo
<!-- DOCX_TABLE_031 -->
| Sự kiện | To | CC |
| --- | --- | --- |
| Submit | Next approver | Originator |
| Approve — chuyển cấp | Next approver | Originator + approver vừa hành động |
| Reject | Originator | Toàn bộ approver đã tham gia |
| Final Approve | Originator | Toàn bộ approver đã tham gia |
| Recall | Originator | Toàn bộ approver đã tham gia |
| Cancel | Originator | Toàn bộ approver đã tham gia |
| Chứng chỉ hết hạn (alert) | Originator + LM | HR |
| Làm đơn hộ | TO: người được làm hộ | CC: người tạo thực tế (thư ký/người làm giúp) — xem 2.3 |
<!-- DOCX_P0795 -->
## Báo cáo
<!-- DOCX_TABLE_032 -->
| STT | Báo cáo | Người xem | Nội dung |
| --- | --- | --- | --- |
| 1 | My Travel Request List | Nhân viên | Đơn công tác của bản thân theo năm |
| 2 | Travel Request Report | HR / Quản lý | Lọc Staff / Department / Year / Company; trạng thái |
| 3 | Xuất PDF / Email | Theo quyền | Form công tác PDF; template — xem ghi chú đỏ tại 5.5.7 |
| 4 | Tổng hợp phụ cấp → Lương | HR / Lương | Allowance days theo nhân viên/tháng — xem ghi chú đỏ tại 5.5.1 |
<!-- DOCX_P0796 -->
## Thiết lập (Settings)
<!-- DOCX_TABLE_033 -->
| STT | Chức năng | Người thao tác | Mô tả |
| --- | --- | --- | --- |
| 1 | Policy phụ cấp | HR Administrator | Loại/mức phụ cấp Business/Offshore; điều kiện |
| 2 | Kiểm tra chứng chỉ | HR Administrator | Bật/tắt; cảnh báo vs. chặn |
| 3 | Loại chuyến | HR Administrator | Onshore/offshore, trong nước/nước ngoài (ảnh hưởng bảo hiểm) |
| 4 | Policy Standby | HR Administrator | Ghi nhận & phụ cấp Standby |
<!-- DOCX_P0797 -->
## Phụ thuộc
<!-- DOCX_P0798 -->
Workflow Full Level và dịch vụ thông báo (M01 dùng chung); loại nhân viên, công ty (HL/HV), phòng ban, reporting line và bằng cấp/chứng chỉ (Offshore Medical/BOSIET/HUET) (M02 dùng chung); bảng công tháng (ngày công tác, standby, reversal); lịch đặc biệt; công tác nhóm (ghi đè theo participant); phân hệ lương (phụ cấp công tác/offshore); migration; audit trail.
<!-- DOCX_P0799 -->
# M04.04 — Công tác nhóm
<!-- DOCX_P0800 -->
## Mục đích
<!-- DOCX_P0801 -->
Quản lý toàn bộ vòng đời đơn công tác nhóm dành cho nhiều nhân viên tham gia trong cùng một chuyến đi:
<!-- DOCX_P0802 -->
Cho phép một người khởi tạo (Originator / Thư ký / Trưởng nhóm) tạo đơn cho danh sách nhiều người tham gia (Participants).
<!-- DOCX_P0803 -->
Cơ chế duyệt gộp (Merged Approval Graph): Tự động hợp nhất luồng duyệt theo sơ đồ báo cáo (Reporting Line) của tất cả người tham gia; mỗi Trưởng phòng/Quản lý chỉ duyệt đúng 1 lần cho tất cả nhân viên thuộc quyền quản lý của mình trong danh sách.
<!-- DOCX_P0804 -->
Cơ chế “All-or-nothing” Rejection: Nếu bất kỳ Quản lý nào từ chối (Reject) đơn nhóm, toàn bộ yêu cầu công tác nhóm sẽ bị Reject và chuyển về cho người tạo.
<!-- DOCX_P0805 -->
Tự động phân tách và ghi nhận số ngày công tác đã duyệt vào Bảng công tháng (M04.07) của từng cá nhân tham gia (Participant).
<!-- DOCX_P0806 -->
Quản lý hậu cần nhóm, phụ cấp, bảo hiểm du lịch và xuất file PDF chỉ chứa chữ ký của Trưởng phòng (LM), DGM, GM.
<!-- DOCX_P0807 -->
## Actors
<!-- DOCX_P0808 -->
Nhân viên (Participants), Originator (Người tạo đơn/Thư ký), các cấp duyệt (Supervisor/Group Leader, DLM, LM, DGM, GM), HR, Bảng công tháng và PIC Hậu cần — xem Mục 2.1.
<!-- DOCX_P0809 -->
## Sơ đồ Workflow
<!-- DOCX_P0810 -->
![Embedded DOCX image image4.png](assets-v5/image4.png)
<!-- DOCX_P0811 -->
Hình 2: Luồng duyệt đơn công tác nhóm
<!-- DOCX_P0812 -->
## Workflow duyệt
<!-- DOCX_P0813 -->
Workflow duyệt đơn công tác nhóm áp dụng họ luồng Generic Full Level nhưng được hợp nhất theo sơ đồ cây tổ chức (Organization Unit Hierarchy Merged Workflow) của tất cả các nhân viên tham gia (Participants) có tên trong đơn:
<!-- DOCX_P0814 -->
Cấp Tổ/Nhóm: Tất cả các Group/Tổ liên quan đến danh sách Participant trong đơn phải thực hiện duyệt hoàn tất trước.
<!-- DOCX_P0815 -->
Cấp Phòng ban: Sau khi các Group duyệt xong, đơn chuyển lên cấp Phòng ban. Tất cả các Phó phòng (DLM) và Trưởng phòng (LM) của các phòng ban liên quan phải duyệt. Trong trường hợp phòng ban có nhiều DLM, tất cả các DLM trong phòng ban đó đều bắt buộc phải bấm duyệt mới đủ điều kiện chuyển cấp.
<!-- DOCX_P0816 -->
Cấp Ban Lãnh đạo: Sau khi tất cả các Phòng ban liên quan đã duyệt xong, đơn mới chuyển lên Ban Lãnh Đạo để Phó Tổng Giám đốc (DGM) và Tổng Giám đốc (GM) thực hiện Final Approve.
<!-- DOCX_P0817 -->
Trình tự xử lý và các quy tắc vận hành luồng duyệt:
<!-- DOCX_P0818 -->
Xác định Phòng ban duyệt: Luồng duyệt của từng Participant luôn được căn cứ dựa trên Primary Department được gán trong thông tin nhân sự (kế thừa từ liên kết Staff <-> Departments). Ràng buộc hệ thống: Mọi nhân viên bắt buộc phải được gán 1 Primary Department, nếu chưa thiết lập hệ thống sẽ chặn không cho lưu hồ sơ.
<!-- DOCX_P0819 -->
Bỏ qua vị trí trống (Vacant Skip): Nếu ở bất kỳ cấp duyệt nào (Group, DLM) bị trống nhân sự đảm nhận, hệ thống tự động bỏ qua cấp đó và chuyển đơn thẳng lên cấp quản lý cao hơn tiếp theo trong chuỗi báo cáo.
<!-- DOCX_P0820 -->
Cơ chế "All-or-Nothing" Rejection: Chỉ cần có 1 Approver bất kỳ ở bất kỳ cấp nào bấm Reject → Toàn bộ Group Travel Request lập tức chuyển sang trạng thái Rejected và chấm dứt luồng duyệt.
<!-- DOCX_P0821 -->
Quy trình Duyệt lại từ đầu khi Return/Revision: Khi đơn bị Reject hoặc Return, Originator sử dụng chức năng Revise (Clone) để tạo bản nháp mới. Khi Originator Submit lại đơn mới này, đơn bắt buộc phải chạy lại quy trình phê duyệt từ bước đầu tiên (từ cấp Group/Tổ).
<!-- DOCX_P0822 -->
Hủy đơn đã duyệt (Cancel): Chỉ Originator mới có quyền gửi yêu cầu hủy đơn công tác nhóm. Việc hủy đơn nhóm sẽ hủy toàn bộ chuyến đi của tất cả các thành viên. Đơn công tác nhóm đã Final Approve không cho phép chỉnh sửa thông tin trực tiếp; nếu có thay đổi về lịch trình hoặc danh sách người đi, Originator bắt buộc phải hủy đơn cũ và khởi tạo một Group Travel Request mới.
<!-- DOCX_P0823 -->
Trạng thái đơn: Draft → Submitted → In Review → Approved (Final) / Rejected / Recalled / Cancelled
<!-- DOCX_P0824 -->
## Use cases
<!-- DOCX_P0825 -->
14 use case dưới đây quy về một số ít màn hình — nhiều use case dùng chung 1 màn hình, còn các use case hệ thống thì không có màn hình:
<!-- DOCX_TABLE_034 -->
| STT | Tên Use Case | Màn hình / UI hiển thị |
| --- | --- | --- |
| 1 | Tạo đơn công tác nhóm (Create Group Travel) | Form đơn công tác nhóm (nút/tab thay đổi theo trạng thái) |
| 2 | Submit đơn công tác nhóm | Form đơn công tác nhóm |
| 3 | Rút đơn công tác nhóm (Recall) | Form đơn công tác nhóm / Màn hình danh sách đơn |
| 4 | Hủy đơn công tác nhóm (Cancel Group Travel) | Form đơn công tác nhóm (Pop-up Hủy) |
| 5 | Khai báo nhu cầu hậu cần & phụ cấp nhóm | Tab/Checkbox Hậu cần trên Form |
| 6 | Xem danh sách / lịch sử đơn công tác nhóm | Màn hình danh sách/lịch sử công tác nhóm |
| 7 | Xuất form công tác nhóm PDF / Email | Nút "Export PDF" / "Email" trên màn hình chi tiết |
| 8 | Duyệt / Từ chối đơn công tác nhóm | Màn hình danh sách duyệt công tác nhóm |
| 9 | Kiểm tra chứng chỉ offshore nhóm | Hệ thống — không có màn hình |
| 10 | Quản lý bảo hiểm & chi phí chuyến đi nhóm (PIC) | Phần cập nhật trên chi tiết đơn đã duyệt (PIC) |
| 11 | Gửi email thông báo | Hệ thống — không có màn hình |
| 12 | Tự động phân tách & Ghi nhận vào Bảng công tháng | Hệ thống — không có màn hình |
| 13 | Cấu hình phụ cấp & policy công tác nhóm | Màn hình Group Travel Settings (HR) |
| 14 | Xem báo cáo công tác nhóm | Màn hình báo cáo công tác nhóm |
<!-- DOCX_P0826 -->
→ 6 màn hình tổng cộng (Nhân viên 2 · Approver 1 · HR 2 · PIC 1) + 3 use case hệ thống.
<!-- DOCX_P0827 -->
### Tạo đơn công tác nhóm
<!-- DOCX_P0828 -->
Giải thích: Originator khởi tạo chuyến công tác cho một nhóm nhân viên, nhập lộ trình liên tục, mục đích/cost owner, danh sách người đi và nhu cầu hậu cần.
<!-- DOCX_P0829 -->
Mô tả:
<!-- DOCX_P0830 -->
Actor: Originator (Nhân viên, Thư ký, Trưởng nhóm).
<!-- DOCX_P0831 -->
Trigger: Bấm chọn "Group Travel Request → Add New".
<!-- DOCX_P0832 -->
Điều kiện trước: Không trùng lịch với các đơn xin nghỉ/OT/công tác khác của các Participant trên cùng time slice. Nếu đi Offshore: chứng chỉ (BOSIET/HUET/Medical) của tất cả Participant phải còn hiệu lực hoặc có Giấy miễn trừ (Waiver).
<!-- DOCX_P0833 -->
Luồng chính:
<!-- DOCX_P0834 -->
Chọn Travel Purpose / Cost Owner: HL, HV, hoặc HLHV.
<!-- DOCX_P0835 -->
Nhập From Date và To Date (khoảng ngày liên tục). Hệ thống tự động loại trừ cuối tuần/Public Holiday/Alternative Day-off khỏi ngày hưởng phụ cấp.
<!-- DOCX_P0836 -->
Thêm danh sách Participants: Chọn nhân viên tham gia (hỗ trợ chọn khác phòng ban/công ty). Hệ thống căn cứ theo Primary Department của từng Participant để sinh luồng duyệt.
<!-- DOCX_P0837 -->
Phân loại ngày cho từng Participant (Onshore/Offshore/Business Trip/Standby) trên Grid chi tiết.
<!-- DOCX_P0838 -->
Khai báo nhu cầu Logistics nhóm.
<!-- DOCX_P0839 -->
Nhập Reason/Purpose (bắt buộc).
<!-- DOCX_P0840 -->
Lưu Draft hoặc Submit.
<!-- DOCX_P0841 -->
Điều kiện sau: Draft được lưu; khi Submit vào workflow Full Level gộp phân cấp.
<!-- DOCX_P0842 -->
Ngoại lệ: Có Participant bị hết hạn chứng chỉ mà không có Waiver → Cảnh báo/chặn submit. Có Participant bị trùng lịch → Cảnh báo/chặn submit.
<!-- DOCX_P0843 -->
Fields — Form Đơn công tác nhóm:
<!-- DOCX_TABLE_035 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Group Request No | Chuỗi | Tự động | Mã đơn tự động sinh |
| 2 | Travel Purpose / Cost Owner | Dropdown (HL/HV/HLHV) | Có | Phân biệt mục đích/đơn vị chịu chi phí |
| 3 | Company | Dropdown (HL/HV) | Có | Công ty chủ quản chuyến đi |
| 4 | From Date / To Date | Ngày | Có | Khoảng thời gian liên tục |
| 5 | Reason / Purpose | Text (500) | Có | Mô tả mục đích chuyến đi nhóm |
| 6 | Danh sách Participant | Grid Multi-Select | Có | Emp ID, Name, Primary Dept, Position, Certificate Status |
| 7 | Phân loại ngày cá nhân | Grid | Tự động/Sửa | Lịch chi tiết từng thành viên (Business/Offshore/Onshore/Standby) |
| 8 | Passport required | Checkbox | Không | Nhu cầu hậu cần |
| 9 | Visa required | Checkbox | Không | Nhu cầu hậu cần |
| 10 | Air ticket required | Checkbox | Không | Nhu cầu hậu cần |
| 11 | Car / Hydrofoil required | Checkbox | Không | Nhu cầu hậu cần |
| 12 | Accommodation required | Checkbox + Số ngày | Không | Số đêm lưu trú nhóm |
| 13 | Allowance Days | Số | Tự tính/Sửa | Số ngày hưởng phụ cấp (đã trừ ngày nghỉ/lễ) |
| 14 | Tỷ lệ phân bổ (HL + HV) | Số (%) | Tùy chọn | 50/50 hoặc nhập tay [TBD: Cần confirm quy tắc phân bổ mặc định] |
| 15 | Attachment | File | Tùy chọn | Chương trình công tác nhóm, Waiver chứng chỉ |
| 16 | Status | Enum | Tự động | Draft, Submitted, In Review, Approved, Rejected, Recalled, Cancelled |
| 17 | Người tạo / Tạo hộ (On-behalf) | Reference | Tự động | Lưu audit trail người tạo thực tế — xem Mục 2.3 |
<!-- DOCX_P0844 -->
Workflow: Không cần duyệt khi tạo; submit qua UC-GTR-02 (chuỗi Full Level gộp phân cấp). Ràng buộc chính: Một mục đích chi phí mỗi đơn; ngày liên tục loại trừ ngày nghỉ/lễ; Participant bắt buộc phải có Primary Department.
<!-- DOCX_P0845 -->
### Submit đơn công tác nhóm
<!-- DOCX_P0846 -->
Giải thích: Kiểm tra chứng chỉ, trùng lịch và nộp đơn nhóm vào luồng duyệt gộp phân cấp.
<!-- DOCX_P0847 -->
Mô tả:
<!-- DOCX_P0848 -->
Actor: Originator.
<!-- DOCX_P0849 -->
Luồng chính:
<!-- DOCX_P0850 -->
Bấm Submit.
<!-- DOCX_P0851 -->
Hệ thống validate: Primary Department của từng Participant, trùng lịch, hiệu lực chứng chỉ giàn.
<!-- DOCX_P0852 -->
Hệ thống sinh cây duyệt gộp phân cấp (Organization Unit Merged Approval Graph).
<!-- DOCX_P0853 -->
Trạng thái → Submitted; email tới các Approvers cấp Group đầu tiên (CC cho tất cả Participants).
<!-- DOCX_P0854 -->
Ngoại lệ: Có Participant hết hạn chứng chỉ không có Waiver → Chặn submit.
<!-- DOCX_P0855 -->
Workflow: Chuỗi Full Level gộp phân cấp (Mục 5.4).
<!-- DOCX_P0856 -->
### Rút đơn công tác nhóm (Recall)
<!-- DOCX_P0857 -->
Giải thích: Originator rút lại đơn công tác nhóm đã submit trước khi đạt Final Approve.
<!-- DOCX_P0858 -->
Mô tả:
<!-- DOCX_P0859 -->
Actor: Originator.
<!-- DOCX_P0860 -->
Luồng chính:
<!-- DOCX_P0861 -->
Mở đơn đã submit → Recall.
<!-- DOCX_P0862 -->
Đơn về Draft/Recalled.
<!-- DOCX_P0863 -->
Email cho tất cả Approvers đã/đang tham gia và tất cả Participants.
<!-- DOCX_P0864 -->
Workflow: Không cần duyệt — hiệu lực ngay.
<!-- DOCX_P0865 -->
### Hủy đơn công tác nhóm (Cancel Group Travel)
<!-- DOCX_P0866 -->
Giải thích: Hủy toàn bộ chuyến công tác nhóm đã Approve; hệ thống tạo bút toán đảo thay vì xóa bản ghi.
<!-- DOCX_P0867 -->
Mô tả:
<!-- DOCX_P0868 -->
Actor: Originator.
<!-- DOCX_P0869 -->
Luồng chính:
<!-- DOCX_P0870 -->
Chọn đơn nhóm Approved → Cancel Group Travel.
<!-- DOCX_P0871 -->
Hệ thống hiển thị Pop-up xác nhận hủy.
<!-- DOCX_P0872 -->
Bắt buộc nhập lý do hủy.
<!-- DOCX_P0873 -->
Đơn chuyển sang luồng duyệt Hủy.
<!-- DOCX_P0874 -->
Sau khi duyệt Hủy: hệ thống thực hiện reversal, xóa ngày công tác trên Bảng công tháng (M04.07) của TẤT CẢ Participants và hủy các yêu cầu hậu cần.
<!-- DOCX_P0875 -->
Hủy đơn nhóm sẽ hủy toàn bộ chuyến đi; muốn điều chỉnh phải tạo đơn mới.
<!-- DOCX_P0876 -->
Fields — Pop-up Xác nhận Hủy đơn nhóm:
<!-- DOCX_TABLE_036 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Group Request No | Chuỗi | Hiển thị | Mã đơn công tác nhóm cần hủy |
| 2 | Cancel Reason | Textarea (500) | Có | Lý do hủy chuyến đi công tác nhóm |
| 3 | Replacement Request Ref | Reference | Tùy chọn | Mã đơn công tác mới thay thế (nếu có) [TBD: Cần confirm link đơn thay thế] |
<!-- DOCX_P0877 -->
Workflow: Phê duyệt khi hủy.
<!-- DOCX_P0878 -->
### Khai báo nhu cầu hậu cần & phụ cấp nhóm
<!-- DOCX_P0879 -->
Giải thích: Đánh dấu nhu cầu vé, phòng, xe, visa trên đơn cho cả nhóm.
<!-- DOCX_P0880 -->
Mô tả:
<!-- DOCX_P0881 -->
Actor: Originator.
<!-- DOCX_P0882 -->
Luồng chính:
<!-- DOCX_P0883 -->
Tick các checkbox Passport, Visa, Vé máy bay, Xe/Tàu cao tốc, Khách sạn (số ngày lưu trú), Allowance days trên Form đơn.
<!-- DOCX_P0884 -->
Fields: Đã nằm trong Bảng Fields của tạo đơn công tác nhóm (6.5.1) (các dòng 8–13).
<!-- DOCX_P0885 -->
Workflow: Không cần duyệt (thông tin trên đơn)
<!-- DOCX_P0886 -->
### Xem danh sách / lịch sử đơn công tác nhóm
<!-- DOCX_P0887 -->
Giải thích: Xem danh sách đơn công tác nhóm do bản thân tạo hoặc có tên tham gia.
<!-- DOCX_P0888 -->
Mô tả:
<!-- DOCX_P0889 -->
Actor: Tất cả nhân viên / HR.
<!-- DOCX_P0890 -->
Fields — Bộ lọc tìm kiếm (Filter Fields):
<!-- DOCX_TABLE_037 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | From Date / To Date | DatePicker | Tùy chọn | Lọc khoảng thời gian chuyến đi |
| 2 | Participant / Staff | Dropdown/Search | Tùy chọn | Tìm kiếm theo nhân viên tham gia |
| 3 | Department | Dropdown | Tùy chọn | Lọc theo phòng ban |
| 4 | Company | Dropdown (HL/HV) | Tùy chọn | Lọc theo công ty chủ quản |
| 5 | Purpose / Cost Owner | Dropdown | Tùy chọn | HL, HV, HLHV |
| 6 | Status | Dropdown | Tùy chọn | All, Draft, Submitted, In Review, Approved, Rejected, Recalled, Cancelled |
<!-- DOCX_P0891 -->
Fields — Bảng dữ liệu kết quả (Data Grid Columns):
<!-- DOCX_TABLE_038 -->
| STT | Field | Kiểu | Mô tả / Ràng buộc |
| --- | --- | --- | --- |
| 1 | Group Request No | Link/Reference | Mã đơn công tác nhóm (bấm vào xem chi tiết) |
| 2 | Purpose / Cost Owner | Text | HL JOC / HV JOC / HLHV JOCs |
| 3 | From Date – To Date | Text | Thời gian diễn ra chuyến đi |
| 4 | Originator / Organizer | Text | Họ tên người tạo đơn |
| 5 | Total Participants | Số | Tổng số thành viên tham gia |
| 6 | Allowance Days | Số | Số ngày tính phụ cấp công tác nhóm |
| 7 | Status | Enum | Trạng thái hiện tại của đơn |
| 8 | Actions | Icon Buttons | View, Edit (Draft), Recall, Cancel, Export PDF |
<!-- DOCX_P0892 -->
Workflow: Không cần duyệt — chỉ xem.
<!-- DOCX_P0893 -->
### Xuất form công tác nhóm PDF / Email
<!-- DOCX_P0894 -->
Giải thích: Xuất form đơn công tác nhóm ra file PDF hoặc gửi email.
<!-- DOCX_P0895 -->
Mô tả:
<!-- DOCX_P0896 -->
Actor: Nhân viên / HR.
<!-- DOCX_P0897 -->
Ràng buộc Chữ ký PDF: File PDF xuất ra từ đơn nhóm chỉ hiển thị chữ ký của Department Managers (LM), DGM và GM.
<!-- DOCX_P0898 -->
Workflow: Không cần duyệt.
<!-- DOCX_P0899 -->
### Duyệt / Từ chối đơn công tác nhóm
<!-- DOCX_P0900 -->
Giải thích: Các cấp duyệt xem xét danh sách nhân viên thuộc quyền và quyết định.
<!-- DOCX_P0901 -->
Mô tả:
<!-- DOCX_P0902 -->
Actor: Group Leader → DLMs → LM → DGM → GM (theo thứ tự phân cấp Organization Unit).
<!-- DOCX_P0903 -->
Luồng chính:
<!-- DOCX_P0904 -->
Mở danh sách chờ duyệt nhóm.
<!-- DOCX_P0905 -->
Xem chi tiết chuyến đi và danh sách Participant (hệ thống highlight cấp dưới trực tiếp).
<!-- DOCX_P0906 -->
Nếu chọn Approve: Tất cả nhân viên cấp dưới thuộc Quản lý đó được duyệt và chuyển cấp tiếp theo.
<!-- DOCX_P0907 -->
Nếu chọn Reject: Bắt buộc nhập lý do → TOÀN BỘ đơn nhóm bị chuyển sang trạng thái Rejected.
<!-- DOCX_P0908 -->
Ngoại lệ: Phòng có nhiều DLM → Tất cả DLM đều phải bấm Approve. Vị trí trống → Tự động nhảy cấp.
<!-- DOCX_P0909 -->
Fields — Grid danh sách duyệt:
<!-- DOCX_TABLE_039 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Select | Checkbox | Tùy chọn | Chọn đơn để phê duyệt hàng loạt |
| 2 | Group Request No | Reference | Hiển thị | Mã đơn công tác nhóm (link xem chi tiết) |
| 3 | Purpose / Cost Owner | Text | Hiển thị | HL, HV, hoặc HLHV |
| 4 | Dates | Text | Hiển thị | Từ ngày – Đến ngày |
| 5 | Participants Under Manager | Text | Hiển thị | Danh sách cấp dưới thuộc quyền quản lý của Approver |
| 6 | Status | Enum | Hiển thị | Trạng thái hiện tại của đơn |
<!-- DOCX_P0910 -->
Workflow: Full Level gộp phân cấp (Mục 5.4).
<!-- DOCX_P0911 -->
### Kiểm tra chứng chỉ offshore nhóm
<!-- DOCX_P0912 -->
Giải thích: Tự động kiểm tra BOSIET/HUET/Medical của tất cả Participant khi nộp đơn nhóm đi offshore.
<!-- DOCX_P0913 -->
Mô tả:
<!-- DOCX_P0914 -->
Actor: Hệ thống (tự động).
<!-- DOCX_P0915 -->
Hành vi: Chứng chỉ hết hạn → Cảnh báo hoặc chặn; cho phép đính kèm Giấy miễn trừ (Waiver) do Ban Giám đốc phê duyệt.
<!-- DOCX_P0916 -->
Workflow: Tự động.
<!-- DOCX_P0917 -->
### Quản lý bảo hiểm & chi phí chuyến đi nhóm (PIC)
<!-- DOCX_P0918 -->
Giải thích: PIC Hậu cần cập nhật thông tin bảo hiểm du lịch, phòng, xe cho đoàn công tác.
<!-- DOCX_P0919 -->
Mô tả:
<!-- DOCX_P0920 -->
Actor: PIC Hậu cần.
<!-- DOCX_P0921 -->
Luồng chính:
<!-- DOCX_P0922 -->
Mở đơn nhóm đã Approve → Cập nhật thông tin chi phí, trạng thái đặt vé/khách sạn, bảo hiểm du lịch chuyến nước ngoài.
<!-- DOCX_P0923 -->
Fields — Màn hình cập nhật của PIC:
<!-- DOCX_TABLE_040 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Group Request No | Chuỗi | Hiển thị | Mã đơn công tác nhóm đã Approve |
| 2 | Logistics Status | Dropdown | Có | Pending, In Progress, Completed, Cancelled |
| 3 | Travel Insurance No | Textbox | Tùy chọn | Số hợp đồng/thẻ Bảo hiểm du lịch (chuyến nước ngoài) |
| 4 | Total Logistics Cost | Currency | Tùy chọn | Tổng chi phí hậu cần thực tế (Vé, Phòng, Xe) |
| 5 | Vendor / Provider Info | Textbox | Tùy chọn | Thông tin đại lý vé máy bay / khách sạn |
| 6 | Booking Attachments | File Upload | Tùy chọn | File mặt vé, xác nhận đặt phòng, chứng thư bảo hiểm |
| 7 | PIC Remarks | Textarea | Tùy chọn | Ghi chú của cán bộ hậu cần |
<!-- DOCX_P0924 -->
Workflow: PIC cập nhật sau duyệt.
<!-- DOCX_P0925 -->
### Gửi email thông báo
<!-- DOCX_P0926 -->
Giải thích: Thông báo theo ma trận sự kiện công tác nhóm (Mục 5.7).
<!-- DOCX_P0927 -->
Mô tả:
<!-- DOCX_P0928 -->
Actor: Hệ thống.
<!-- DOCX_P0929 -->
Workflow: Tự động.
<!-- DOCX_P0930 -->
### Xem báo cáo công tác nhóm (Group Travel Summary Report)
<!-- DOCX_P0931 -->
Giải thích: Sau Final Approve, hệ thống tự động tách lịch công tác và chèn vào Bảng công tháng (M04.07) của TẤT CẢ Participants.
<!-- DOCX_P0932 -->
Mô tả:
<!-- DOCX_P0933 -->
Actor: Hệ thống.
<!-- DOCX_P0934 -->
Luồng chính:
<!-- DOCX_P0935 -->
Sau GM Final Approve, quét danh sách Participant → Tự động ghi số ngày công tác vào Bảng công tháng của từng người kèm tham chiếu nguồn.
<!-- DOCX_P0936 -->
Workflow: Tự động sau Final Approve.
<!-- DOCX_P0937 -->
### Cấu hình phụ cấp & policy công tác nhóm (Group Travel Settings)
<!-- DOCX_P0938 -->
Giải thích: HR cấu hình policy phụ cấp, tham số nhóm và cờ kiểm tra chứng chỉ.
<!-- DOCX_P0939 -->
Mô tả:
<!-- DOCX_P0940 -->
Actor: HR Administrator.
<!-- DOCX_P0941 -->
Fields — Màn hình Cấu hình HR:
<!-- DOCX_TABLE_041 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Company | Dropdown | Có | HL JOC / HV JOC |
| 2 | Effective Date | DatePicker | Có | Ngày bắt đầu áp dụng chính sách cấu hình |
| 3 | Business Allowance Rate | Currency/Day | Có | Mức phụ cấp công tác Business Onshore / ngày |
| 4 | Offshore Allowance Rate | Currency/Day | Có | Mức phụ cấp công tác Offshore / ngày |
| 5 | Standby Allowance Rate | Currency/Day | Có | Mức phụ cấp chờ chuyến bay/tàu ra giàn |
| 6 | Enable Offshore Cert Check | Toggle/Checkbox | Có | Bật/Tắt tự động kiểm tra BOSIET/HUET/Medical |
| 7 | Cert Expiry Handling | Radio | Có | Warning Only (Soft) vs. Block Submit (Hard) |
| 8 | Require Waiver Attachment | Checkbox | Có | Bắt buộc đính kèm Waiver khi chứng chỉ hết hạn |
<!-- DOCX_P0942 -->
Workflow: Không cần duyệt (cấu hình).
<!-- DOCX_P0943 -->
### Xem báo cáo công tác nhóm (Group Travel Summary Report)
<!-- DOCX_P0944 -->
Giải thích: Báo cáo công tác nhóm theo cá nhân, người tạo, và báo cáo tổng hợp.
<!-- DOCX_P0945 -->
Mô tả:
<!-- DOCX_P0946 -->
Actor: HR / Quản lý / Nhân viên.
<!-- DOCX_P0947 -->
Fields — Bộ lọc & Bảng dữ liệu Báo cáo:
<!-- DOCX_TABLE_042 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Year / Month | Dropdown | Có | Năm/Tháng báo cáo |
| 2 | Department | Multi-Select | Tùy chọn | Chọn một hoặc nhiều phòng ban |
| 3 | Company / Cost Owner | Dropdown | Tùy chọn | HL, HV, HLHV |
| 4 | Trip Type | Dropdown | Tùy chọn | Domestic, International, Offshore |
| 5 | Grid Output | Data Grid | Hiển thị | Group Req No, Purpose, Department, Originator, Total Participants, Total Allowance Days, Logistics Status, Status |
| 6 | Export Actions | Buttons | Thao tác | Export Excel, Export PDF |
<!-- DOCX_P0948 -->
Workflow: Không cần duyệt — chỉ xem.
<!-- DOCX_P0949 -->
## Business Rules
<!-- DOCX_TABLE_043 -->
| Tên Quy tắc | Chi tiết Quy tắc Nghiệp vụ |
| --- | --- |
| Cost Owner Selection | Mọi đơn công tác nhóm phải chỉ định rõ mục đích chi phí cho HL JOC, HV JOC hoặc HLHV JOCs. |
| Organization Unit Merged Approval | Đơn nhóm duyệt theo cấp cây tổ chức: Các Group (is_department = true) duyệt hết → Các DLM & LM phòng ban (parent_id <> NULL) duyệt hết → DGM & GM (parent_id = NULL) duyệt. Mỗi Quản lý duyệt ĐÚNG 1 LẦN cho các cấp dưới của mình. |
| All-or-Nothing Rejection | Chỉ cần 1 Approver chọn Reject, toàn bộ yêu cầu công tác nhóm bị Cancel/Reject ngay lập tức. |
| Re-approval from Start on Return | Đơn nhóm bị Reject/Return khi Originator Revise (Clone) và Submit lại bắt buộc phải duyệt lại từ bước đầu tiên (từ cấp Group). |
| Multiple DLMs Approval | Nếu phòng ban có nhiều DLM (Phó phòng), tất cả các DLM trong phòng đó đều phải bấm duyệt mới đủ điều kiện chuyển cấp. |
| Vacant Approver Skip | Vị trí duyệt bị trống → Tự động bỏ qua và nhảy lên cấp quản lý cao hơn tiếp theo. |
| Primary Department Flow | Luồng duyệt của cá nhân đi theo Primary Department trong liên kết Staff <-> Departments. Ràng buộc: Mọi Staff bắt buộc phải có 1 Primary Department. |
| Individual Auto-posting | Dữ liệu sau Final Approve tự động phân tách và chèn vào Bảng công tháng (M04.07) của từng Participant. |
| No Direct Editing | Đơn nhóm đã Final Approve không cho sửa trực tiếp; muốn đổi ngày/người phải Cancel chuyến cũ và Raise đơn mới. |
| Weekend / Holiday Exclusion | Tự động trừ ngày nghỉ/lễ khỏi ngày tính phụ cấp công tác nhóm; làm việc ngày nghỉ/lễ phải nộp đơn OT cá nhân riêng. |
| Offshore Certificate Validation | Participant đi Offshore phải có BOSIET/HUET và Khám sức khỏe giàn (Medical) còn hiệu lực hoặc có Waiver. |
| PDF Signatures Filtering | File PDF xuất ra từ đơn nhóm chỉ hiển thị chữ ký của Department Managers (LM), DGM và GM. |
<!-- DOCX_P0950 -->
## Ma trận Email thông báo
<!-- DOCX_TABLE_044 -->
| Event | To | CC |
| --- | --- | --- |
| Submit | Tất cả Next Approvers ở cấp Group đầu tiên | Originator + Tất cả Participants |
| Approve — chuyển cấp | Next Approver ở cấp tiếp theo | Originator + Approver vừa bấm duyệt + Participants thuộc quyền approver đó |
| Reject | Originator | Tất cả Participants + Tất cả Approvers đã tham gia |
| Final Approve | Originator | Tất cả Participants + Tất cả Approvers đã tham gia + PIC Hậu cần |
| Recall | Originator | Tất cả Approvers đã tham gia + Tất cả Participants |
| Cancel Trip | Originator | Tất cả Approvers + Tất cả Participants + PIC Hậu cần |
| Làm đơn hộ | người được làm hộ | người tạo thực tế (thư ký/người làm giúp) — xem Mục 2.3 |
<!-- DOCX_P0951 -->
## Báo cáo
<!-- DOCX_TABLE_045 -->
| STT | Báo cáo | Người xem | Nội dung |
| --- | --- | --- | --- |
| 1 | My Group Travel Applications | Originator | Danh sách đơn công tác nhóm do bản thân tạo ra trong năm |
| 2 | My Participated Group Travel List | Nhân viên | Danh sách các chuyến công tác nhóm mà bản thân có tên tham gia |
| 3 | Group Travel Summary Report | Quản lý / HR | Báo cáo tổng hợp tình hình công tác nhóm toàn công ty; lọc Company, Dept, Year, Status, Cost Owner |
| 4 | Xuất PDF | Theo quyền | Form đơn công tác nhóm PDF — chỉ hiển thị chữ ký LM, DGM, GM |
<!-- DOCX_P0952 -->
## Thiết lập (Setting)
<!-- DOCX_TABLE_046 -->
| STT | Chức năng | Người thao tác | Mô tả |
| --- | --- | --- | --- |
| 1 | Policy phụ cấp nhóm | HR Administrator | Loại/mức phụ cấp Business/Offshore cho nhóm |
| 2 | HRM/AM Positions | HR Administrator | Định nghĩa vị trí Hành chính/Hậu cần nhận thông tin đơn nhóm |
| 3 | Cấu hình Group Travel | HR Administrator | Cấu hình các tham số công tác nhóm [TBD: Cần confirm thuộc Q-GRP-008: HR cấu hình cụ thể tham số gì] |
<!-- DOCX_P0953 -->
## Phụ thuộc
<!-- DOCX_P0954 -->
Workflow Full Level gộp và dịch vụ thông báo (M01 dùng chung); thông tin nhân sự, Primary Department, reporting line, chứng chỉ giàn khoan (BOSIET/HUET/Medical) (M02 dùng chung); bảng công tháng (M04.07 — auto-post từng cá nhân, reversal); công tác cá nhân (M04.03); phân hệ lương (phụ cấp công tác nhóm); audit trail
<!-- DOCX_P0955 -->
# M04.05 — Đào tạo cá nhân
<!-- DOCX_P0956 -->
## Mục đích
<!-- DOCX_P0957 -->
Quản lý toàn bộ vòng đời đơn xin đi đào tạo cá nhân của nhân viên (bao gồm các khóa đào tạo nội bộ, bên ngoài, trong nước hoặc nước ngoài):
<!-- DOCX_P0958 -->
Cho phép nhân viên đăng ký tham gia đào tạo với các thông tin chủ đề, đơn vị tổ chức, khoảng thời gian liên tục và các nhu cầu hậu cần đi kèm.
<!-- DOCX_P0959 -->
Quy trình phê duyệt Generic Full Level + HR Review: Đơn phải đi qua luồng duyệt đầy đủ các cấp đến Ban Giám đốc (GM Final Approve), sau đó chuyển sang bộ phận HR để thực hiện bước HR Review.
<!-- DOCX_P0960 -->
Quy tắc HR Review linh hoạt: Bất kỳ một nhân sự nào thuộc bộ phận HR đều có thể mở đơn và bấm HR Reviewed để hoàn tất luồng (chỉ cần 1 người HR Review là đạt, không chỉ định cố định hay bắt buộc là LM của HR).
<!-- DOCX_P0961 -->
Phụ cấp Đào tạo Offshore: Nhân viên Offshore đi đào tạo trong thời gian nghỉ ca được tự động hưởng phụ cấp = 100% lương cơ bản.
<!-- DOCX_P0962 -->
Tự động ghi nhận số ngày/giờ đào tạo đã duyệt vào Bảng công tháng (M04.07).
<!-- DOCX_P0963 -->
## Actors
<!-- DOCX_P0964 -->
Nhân viên (Originator/Staff), các cấp duyệt (Supervisor/Group Leader, DLM, LM, DGM, GM), HR Reviewer (1 nhân sự HR bất kỳ), Bảng công tháng và PIC Hậu cần — xem Mục 2.1.
<!-- DOCX_P0965 -->
## Sơ đồ Workflow
<!-- DOCX_P0966 -->
![Embedded DOCX image image5.png](assets-v5/image5.png)
<!-- DOCX_P0967 -->
Hình 3:Luồng đào tạo các nhân
<!-- DOCX_P0968 -->
## Workflow duyệt
<!-- DOCX_P0969 -->
Workflow duyệt đơn đào tạo cá nhân áp dụng họ luồng Generic Full Level kết hợp bước HR Review ở cuối luồng:
<!-- DOCX_P0970 -->
Chuỗi duyệt cấp Quản lý (Generic Full Level):
<!-- DOCX_P0971 -->
Originator → Supervisor (nếu có) → Phó phòng (DLM) → Trưởng phòng (LM) → Phó Tổng (DGM) → Tổng Giám đốc (GM Final Approve).
<!-- DOCX_P0972 -->
Trong trường hợp phòng ban có nhiều DLM, tất cả các DLM trong phòng ban đó đều bắt buộc phải bấm duyệt mới đủ điều kiện chuyển cấp.
<!-- DOCX_P0973 -->
Bước HR Review (HR Manager Review):
<!-- DOCX_P0974 -->
Sau khi GM bấm Final Approve, đơn chuyển sang trạng thái Pending HR Review.
<!-- DOCX_P0975 -->
Bất kỳ một nhân sự nào thuộc bộ phận HR (HR Personnel / HR Admin / HR Manager) đều có quyền vào xem đơn và bấm nút HR Reviewed để hoàn tất đơn. Ngay khi 1 người HR bấm Review xong, đơn chuyển trạng thái hoàn tất (HR Reviewed) và hệ thống tự động chèn ngày đào tạo vào Bảng công tháng (M04.07).
<!-- DOCX_P0976 -->
Trình tự xử lý và các quy tắc vận hành luồng duyệt:
<!-- DOCX_P0977 -->
Xác định Phòng ban duyệt: Luồng duyệt của Originator luôn được căn cứ dựa trên Primary Department được gán trong thông tin nhân sự (kế thừa từ liên kết Staff <-> Departments). Ràng buộc hệ thống: Mọi nhân viên bắt buộc phải được gán 1 Primary Department, nếu chưa thiết lập hệ thống sẽ chặn không cho lưu hồ sơ.
<!-- DOCX_P0978 -->
Bỏ qua vị trí trống (Vacant Skip): Nếu ở bất kỳ cấp duyệt nào (Group, DLM) bị trống nhân sự đảm nhận, hệ thống tự động bỏ qua cấp đó và chuyển đơn thẳng lên cấp quản lý cao hơn tiếp theo trong chuỗi báo cáo.
<!-- DOCX_P0979 -->
Quy trình Duyệt lại từ đầu khi Return/Revision: Khi đơn bị bất kỳ Quản lý nào hoặc HR bấm Reject/Return, đơn về trạng thái Rejected/Draft. Khi Originator sử dụng chức năng Revise (Clone) để chỉnh sửa và Submit lại đơn mới, đơn bắt buộc phải chạy lại quy trình phê duyệt từ bước đầu tiên (từ Supervisor/DLM).
<!-- DOCX_P0980 -->
Hủy đơn đào tạo đã duyệt (Cancel): Hủy đơn đào tạo đã duyệt sẽ hủy toàn bộ đợt đào tạo; đơn đã duyệt không cho phép chỉnh sửa thông tin trực tiếp. Nếu có thay đổi về thời gian hoặc khóa học, Originator bắt buộc phải gửi Đơn hủy đào tạo và khởi tạo một Training Request mới.
<!-- DOCX_P0981 -->
Trạng thái đơn: Draft → Submitted → In Review → GM Approved → Pending HR Review → HR Reviewed / Approved / Rejected / Recalled / Cancelled.
<!-- DOCX_P0982 -->
## Use cases
<!-- DOCX_P0983 -->
13 use case dưới đây quy về một số ít màn hình — nhiều use case dùng chung 1 màn hình, còn các use case hệ thống thì không có màn hình:
<!-- DOCX_TABLE_047 -->
| STT | Tên Use Case | Màn hình / UI hiển thị |
| --- | --- | --- |
| 1 | Tạo đơn đào tạo cá nhân (Create Training Request) | Form đơn đào tạo cá nhân (nút/tab thay đổi theo trạng thái) |
| 2 | Submit đơn đào tạo cá nhân | Form đơn đào tạo cá nhân |
| 3 | Rút đơn đào tạo cá nhân (Recall) | Form đơn đào tạo cá nhân / Màn hình danh sách đơn |
| 4 | Hủy đơn đào tạo cá nhân (Cancel Training Request) | Form đơn đào tạo cá nhân (Pop-up Hủy) |
| 5 | Khai báo nhu cầu hậu cần & phụ cấp đào tạo | Tab/Checkbox Hậu cần trên Form |
| 6 | Xem danh sách / lịch sử đơn đào tạo cá nhân | Màn hình danh sách/lịch sử đào tạo cá nhân |
| 7 | Xuất form đào tạo cá nhân PDF / Email | Nút "Export PDF" / "Email" trên màn hình chi tiết |
| 8 | Duyệt / Từ chối đơn đào tạo cá nhân (Full Level) | Màn hình danh sách duyệt đào tạo |
| 9 | HR Review đơn đào tạo cá nhân | Màn hình danh sách chờ HR Review |
| 10 | Gửi email thông báo | Hệ thống — không có màn hình |
| 11 | Tự động Ghi nhận vào Bảng công tháng | Hệ thống — không có màn hình |
| 12 | Cấu hình phụ cấp & policy đào tạo | Màn hình Training Settings (HR) |
| 13 | Xem báo cáo đào tạo cá nhân | Màn hình báo cáo đào tạo cá nhân |
<!-- DOCX_P0984 -->
→ 6 màn hình tổng cộng (Nhân viên 2 · Approver 1 · HR 2 · PIC 1) + 2 use case hệ thống.
<!-- DOCX_P0985 -->
### Tạo đơn đào tạo cá nhân (Create Training Request)
<!-- DOCX_P0986 -->
Giải thích: Nhân viên khởi tạo đơn xin tham gia khóa đào tạo cá nhân, nhập thông tin khóa học, khoảng thời gian liên tục và nhu cầu hậu cần.
<!-- DOCX_P0987 -->
Mô tả:
<!-- DOCX_P0988 -->
Actor: Nhân viên (Staff/Originator).
<!-- DOCX_P0989 -->
Trigger: Bấm chọn "Training Request → Add New".
<!-- DOCX_P0990 -->
Điều kiện trước: Không trùng lịch với các đơn xin nghỉ/OT/công tác khác trên cùng time slice.
<!-- DOCX_P0991 -->
Luồng chính:
<!-- DOCX_P0992 -->
Nhập Course Name / Topic (Tên khóa học / Chủ đề).
<!-- DOCX_P0993 -->
Nhập Training Provider / Venue (Đơn vị tổ chức / Địa điểm).
<!-- DOCX_P0994 -->
Nhập From Date và To Date (khoảng thời gian liên tục). Hệ thống tự động loại trừ cuối tuần/Public Holiday/Alternative Day-off khỏi ngày đào tạo tiêu chuẩn.
<!-- DOCX_P0995 -->
Nếu Nhân viên là lao động Offshore: Hệ thống tự động kích hoạt cờ Offshore Training Allowance (Hưởng phụ cấp = 100% lương cơ bản).
<!-- DOCX_P0996 -->
Khai báo nhu cầu Logistics (Passport, Visa, Vé máy bay, Xe/Tàu cao tốc, Khách sạn, Allowance days).
<!-- DOCX_P0997 -->
Nhập Reason / Objective (Mục đích đào tạo).
<!-- DOCX_P0998 -->
Lưu Draft hoặc Submit.
<!-- DOCX_P0999 -->
Điều kiện sau: Draft được lưu; khi Submit vào workflow Full Level.
<!-- DOCX_P1000 -->
Ngoại lệ: Có lịch trùng đơn khác trên cùng time slice → Cảnh báo/chặn submit.
<!-- DOCX_P1001 -->
Fields — Form Đơn đào tạo cá nhân:
<!-- DOCX_TABLE_048 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Training Request No | Chuỗi | Tự động | Mã đơn tự động sinh |
| 2 | Course Name / Topic | Textbox | Có | Tên khóa học hoặc chủ đề đào tạo [TBD: Q-TRN-001 - Cần confirm bổ sung field budget/cost] |
| 3 | Training Provider / Venue | Textbox | Có | Đơn vị cung cấp dịch vụ đào tạo / Địa điểm tổ chức |
| 4 | From Date / To Date | Ngày | Có | Khoảng thời gian đào tạo liên tục |
| 5 | Reason / Objective | Text (500) | Có | Mục đích / Mục tiêu của khóa đào tạo |
| 6 | Offshore Training Allowance | Checkbox | Tự động | Tự động tick nếu là nhân viên Offshore (Hưởng 100% lương cơ bản) |
| 7 | Passport required | Checkbox | Không | Nhu cầu hậu cần |
| 8 | Visa required | Checkbox | Không | Nhu cầu hậu cần |
| 9 | Air ticket required | Checkbox | Không | Nhu cầu hậu cần |
| 10 | Car / Hydrofoil required | Checkbox | Không | Nhu cầu hậu cần |
| 11 | Accommodation required | Checkbox + Số ngày | Không | Số đêm lưu trú |
| 12 | Allowance Days | Số | Tự tính/Sửa | Số ngày hưởng phụ cấp (đã trừ ngày nghỉ/lễ) |
| 13 | Attachment | File | Tùy chọn | Thông báo chiêu sinh, chương trình đào tạo |
| 14 | Status | Enum | Tự động | Draft, Submitted, In Review, GM Approved, Pending HR Review, HR Reviewed, Rejected, Recalled, Cancelled |
| 15 | Người tạo / Tạo hộ (On-behalf) | Reference | Tự động | Lưu audit trail người tạo thực tế — xem Mục 2.3 |
<!-- DOCX_P1002 -->
Workflow: Không cần duyệt khi tạo; submit qua UC-TRN-02 (chuỗi Full Level + HR Review). Ràng buộc chính: Ngày đào tạo liên tục loại trừ ngày nghỉ/lễ; Originator bắt buộc phải có Primary Department.
<!-- DOCX_P1003 -->
### Submit đơn đào tạo cá nhân
<!-- DOCX_P1004 -->
Giải thích: Kiểm tra trùng lịch và nộp đơn đào tạo cá nhân vào luồng duyệt Full Level.
<!-- DOCX_P1005 -->
Mô tả:
<!-- DOCX_P1006 -->
Actor: Nhân viên.
<!-- DOCX_P1007 -->
Luồng chính:
<!-- DOCX_P1008 -->
Bấm Submit.
<!-- DOCX_P1009 -->
Hệ thống validate: Primary Department của Originator, trùng lịch.
<!-- DOCX_P1010 -->
Trạng thái → Submitted; email tới Approver đầu tiên (Supervisor/DLM/LM).
<!-- DOCX_P1011 -->
Workflow: Chuỗi Full Level (Mục 7.4).
<!-- DOCX_P1012 -->
### Rút đơn đào tạo cá nhân (Recall)
<!-- DOCX_P1013 -->
Giải thích: Nhân viên rút lại đơn đào tạo đã submit trước khi GM bấm Final Approve.
<!-- DOCX_P1014 -->
Mô tả:
<!-- DOCX_P1015 -->
Actor: Nhân viên.
<!-- DOCX_P1016 -->
Luồng chính:
<!-- DOCX_P1017 -->
Mở đơn đã submit → Recall.
<!-- DOCX_P1018 -->
Đơn về Draft/Recalled.
<!-- DOCX_P1019 -->
Email cho tất cả Approvers đã/đang tham gia.
<!-- DOCX_P1020 -->
Workflow: Không cần duyệt — hiệu lực ngay.
<!-- DOCX_P1021 -->
### Hủy đơn đào tạo cá nhân (Cancel Training Request)
<!-- DOCX_P1022 -->
Giải thích: Hủy toàn bộ đợt đào tạo cá nhân đã được duyệt; hệ thống tạo bút toán đảo thay vì xóa bản ghi.
<!-- DOCX_P1023 -->
Mô tả:
<!-- DOCX_P1024 -->
Actor: Nhân viên.
<!-- DOCX_P1025 -->
Luồng chính:
<!-- DOCX_P1026 -->
Chọn đơn đào tạo Approved / HR Reviewed → Cancel Training Request.
<!-- DOCX_P1027 -->
Hệ thống hiển thị Pop-up xác nhận hủy.
<!-- DOCX_P1028 -->
Bắt buộc nhập lý do hủy.
<!-- DOCX_P1029 -->
Đơn chuyển sang luồng duyệt Hủy.
<!-- DOCX_P1030 -->
Sau khi duyệt Hủy: hệ thống thực hiện reversal, xóa số ngày đào tạo trên Bảng công tháng (M04.07) và hủy yêu cầu hậu cần/phụ cấp.
<!-- DOCX_P1031 -->
Hủy đơn đào tạo sẽ hủy toàn bộ đợt đào tạo; muốn học lại phải tạo đơn mới.
<!-- DOCX_P1032 -->
Fields — Pop-up Xác nhận Hủy đơn đào tạo:
<!-- DOCX_TABLE_049 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Training Request No | Chuỗi | Hiển thị | Mã đơn đào tạo cá nhân cần hủy |
| 2 | Cancel Reason | Textarea (500) | Có | Lý do hủy đợt đào tạo cá nhân |
| 3 | Replacement Request Ref | Reference | Tùy chọn | Mã đơn đào tạo mới thay thế (nếu có) |
<!-- DOCX_P1033 -->
Workflow: Phê duyệt khi hủy.
<!-- DOCX_P1034 -->
### Khai báo nhu cầu hậu cần & phụ cấp đào tạo
<!-- DOCX_P1035 -->
Giải thích: Đánh dấu nhu cầu vé, phòng, xe, visa trên đơn đào tạo cá nhân.
<!-- DOCX_P1036 -->
Mô tả:
<!-- DOCX_P1037 -->
Actor: Nhân viên.
<!-- DOCX_P1038 -->
Luồng chính:
<!-- DOCX_P1039 -->
Tick các checkbox Passport, Visa, Vé máy bay, Xe/Tàu cao tốc, Khách sạn (số ngày lưu trú), Allowance days trên Form đơn.
<!-- DOCX_P1040 -->
Fields: Đã nằm trong Bảng Fields của tạo đơn đào tạo cá nhân (7.5.1) (các dòng 7–12).
<!-- DOCX_P1041 -->
Workflow: Không cần duyệt (thông tin trên đơn).
<!-- DOCX_P1042 -->
### Xem danh sách / lịch sử đơn đào tạo cá nhân
<!-- DOCX_P1043 -->
Giải thích: Xem danh sách đơn đào tạo do bản thân cá nhân tạo trong năm.
<!-- DOCX_P1044 -->
Mô tả:
<!-- DOCX_P1045 -->
Actor: Tất cả nhân viên / HR.
<!-- DOCX_P1046 -->
Fields — Bộ lọc tìm kiếm (Filter Fields):
<!-- DOCX_TABLE_050 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | From Date / To Date | DatePicker | Tùy chọn | Lọc khoảng thời gian đào tạo |
| 2 | Course Name | Textbox/Search | Tùy chọn | Tìm kiếm theo tên khóa học |
| 3 | Department | Dropdown | Tùy chọn | Lọc theo phòng ban |
| 4 | Company | Dropdown (HL/HV) | Tùy chọn | Lọc theo công ty chủ quản |
| 5 | Status | Dropdown | Tùy chọn | All, Draft, Submitted, In Review, GM Approved, Pending HR Review, HR Reviewed, Rejected, Recalled, Cancelled |
<!-- DOCX_P1047 -->
Fields — Bảng dữ liệu kết quả (Data Grid Columns):
<!-- DOCX_TABLE_051 -->
| STT | Field | Kiểu | Mô tả / Ràng buộc |
| --- | --- | --- | --- |
| 1 | Training Request No | Link/Reference | Mã đơn đào tạo cá nhân (bấm vào xem chi tiết) |
| 2 | Course Name / Topic | Text | Tên khóa học / Chủ đề đào tạo |
| 3 | Training Provider | Text | Đơn vị tổ chức đào tạo |
| 4 | From Date – To Date | Text | Thời gian diễn ra khóa học |
| 5 | Offshore Allowance | Checkbox | Đánh dấu nếu có hưởng phụ cấp đào tạo Offshore 100% |
| 6 | Status | Enum | Trạng thái hiện tại của đơn |
| 7 | Actions | Icon Buttons | View, Edit (Draft), Recall, Cancel, Export PDF |
<!-- DOCX_P1048 -->
Workflow: Không cần duyệt — chỉ xem.
<!-- DOCX_P1049 -->
### Xuất form đào tạo cá nhân PDF / Email
<!-- DOCX_P1050 -->
Giải thích: Xuất form đơn đào tạo cá nhân ra file PDF hoặc gửi email.
<!-- DOCX_P1051 -->
Mô tả:
<!-- DOCX_P1052 -->
Actor: Nhân viên / HR.
<!-- DOCX_P1053 -->
Workflow: Không cần duyệt.
<!-- DOCX_P1054 -->
### Duyệt / Từ chối đơn đào tạo cá nhân (Full Level)
<!-- DOCX_P1055 -->
Giải thích: Các cấp quản lý xem xét đơn đào tạo cá nhân và quyết định theo luồng Full Level đến GM.
<!-- DOCX_P1056 -->
Mô tả:
<!-- DOCX_P1057 -->
Actor: Supervisor → DLMs → LM → DGM → GM (Full Level).
<!-- DOCX_P1058 -->
Luồng chính:
<!-- DOCX_P1059 -->
Mở danh sách chờ duyệt đào tạo.
<!-- DOCX_P1060 -->
Xem chi tiết khóa học, thời gian, phụ cấp, hậu cần.
<!-- DOCX_P1061 -->
Bấm Approve → Chuyển cấp duyệt tiếp theo (GM duyệt sẽ chuyển sang trạng thái Pending HR Review).
<!-- DOCX_P1062 -->
Bấm Reject → Bắt buộc nhập lý do → Đơn chuyển sang Rejected.
<!-- DOCX_P1063 -->
Ngoại lệ: Phòng có nhiều DLM → Tất cả DLM đều phải bấm Approve. Vị trí trống → Tự động nhảy cấp.
<!-- DOCX_P1064 -->
Fields — Grid danh sách duyệt:
<!-- DOCX_TABLE_052 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Select | Checkbox | Tùy chọn | Chọn đơn để phê duyệt hàng loạt |
| 2 | Training Request No | Reference | Hiển thị | Mã đơn đào tạo (link xem chi tiết) |
| 3 | Employee Name | Text | Hiển thị | Họ tên nhân viên đăng ký đào tạo |
| 4 | Course Name | Text | Hiển thị | Tên khóa học / Chủ đề |
| 5 | Dates | Text | Hiển thị | Từ ngày – Đến ngày |
| 6 | Status | Enum | Hiển thị | Trạng thái hiện tại của đơn |
<!-- DOCX_P1065 -->
Workflow: Full Level (Mục 7.4).
<!-- DOCX_P1066 -->
### HR Review đơn đào tạo cá nhân
<!-- DOCX_P1067 -->
Giải thích: Nhân sự thuộc phòng HR thực hiện Review đơn đào tạo sau khi GM đã bấm Final Approve.
<!-- DOCX_P1068 -->
Mô tả:
<!-- DOCX_P1069 -->
Actor: HR Reviewer (Bất kỳ 1 nhân sự nào thuộc bộ phận HR).
<!-- DOCX_P1070 -->
Luồng chính:
<!-- DOCX_P1071 -->
Mở danh sách "Pending HR Review".
<!-- DOCX_P1072 -->
Xem thông tin khóa học và kết quả duyệt của Ban Giám đốc.
<!-- DOCX_P1073 -->
Bấm HR Reviewed → Đơn hoàn tất (HR Reviewed), hệ thống tự động chèn ngày đào tạo vào Bảng công tháng (M04.07) và tính phụ cấp cho nhân viên Offshore (nếu có).
<!-- DOCX_P1074 -->
Nếu bấm Reject → Bắt buộc nhập lý do → Đơn về Rejected (khi Originator Revise bắt buộc phải duyệt lại từ cấp 1).
<!-- DOCX_P1075 -->
Fields — Grid danh sách chờ HR Review:
<!-- DOCX_TABLE_053 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Training Request No | Reference | Hiển thị | Mã đơn đào tạo cá nhân cần Review |
| 2 | Employee Name | Text | Hiển thị | Họ tên nhân viên |
| 3 | Course Name | Text | Hiển thị | Tên khóa học |
| 4 | GM Approval Date | DatePicker | Hiển thị | Ngày Tổng Giám đốc bấm duyệt |
| 5 | HR Review Action | Buttons | Thao tác | Nút HR Reviewed / Reject |
<!-- DOCX_P1076 -->
Workflow: HR Review (Mục 7.4)
<!-- DOCX_P1077 -->
### Gửi email thông báo
<!-- DOCX_P1078 -->
Giải thích: Thông báo theo ma trận sự kiện đào tạo cá nhân (Mục 7.7).
<!-- DOCX_P1079 -->
Mô tả:
<!-- DOCX_P1080 -->
Actor: Hệ thống.
<!-- DOCX_P1081 -->
Workflow: Tự động.
<!-- DOCX_P1082 -->
### Tự động Ghi nhận vào Bảng công tháng
<!-- DOCX_P1083 -->
Giải thích: Sau khi đơn đạt trạng thái HR Reviewed, hệ thống tự động chèn số ngày/giờ đào tạo vào Bảng công tháng (M04.07) của nhân viên.
<!-- DOCX_P1084 -->
Mô tả:
<!-- DOCX_P1085 -->
Actor: Hệ thống.
<!-- DOCX_P1086 -->
Luồng chính:
<!-- DOCX_P1087 -->
Sau khi HR bấm Review thành công → Ghi ngày đào tạo vào Bảng công tháng kèm tham chiếu nguồn Training Request No.
<!-- DOCX_P1088 -->
Workflow: Tự động sau HR Review.
<!-- DOCX_P1089 -->
### Cấu hình phụ cấp & policy đào tạo
<!-- DOCX_P1090 -->
Giải thích: HR cấu hình policy phụ cấp đào tạo Offshore và các vị trí nhận thông tin.
<!-- DOCX_P1091 -->
Mô tả:
<!-- DOCX_P1092 -->
Actor: HR Administrator.
<!-- DOCX_P1093 -->
Fields — Màn hình Cấu hình HR:
<!-- DOCX_TABLE_054 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Company | Dropdown | Có | HL JOC / HV JOC |
| 2 | Effective Date | DatePicker | Có | Ngày áp dụng chính sách cấu hình |
| 3 | Offshore Training Rate | Percent | Có | Mức phụ cấp đào tạo Offshore (% lương cơ bản, mặc định 100%) |
| 4 | HRM/AM Positions | Multi-Select | Có | Định nghĩa các vị trí HR/Admin nhận thông tin đơn đào tạo |
<!-- DOCX_P1094 -->
Workflow: Không cần duyệt (cấu hình)
<!-- DOCX_P1095 -->
### Xem báo cáo đào tạo cá nhân
<!-- DOCX_P1096 -->
Giải thích: Báo cáo danh sách đơn đào tạo cá nhân theo khoảng thời gian, phòng ban, trạng thái.
<!-- DOCX_P1097 -->
Mô tả:
<!-- DOCX_P1098 -->
Actor: HR / Quản lý / Nhân viên.
<!-- DOCX_P1099 -->
Fields — Bộ lọc & Bảng dữ liệu Báo cáo:
<!-- DOCX_TABLE_055 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Year / Month | Dropdown | Có | Năm/Tháng báo cáo |
| 2 | Department | Multi-Select | Tùy chọn | Chọn phòng ban |
| 3 | Employee | Dropdown/Search | Tùy chọn | Chọn nhân viên cụ thể |
| 4 | Status | Dropdown | Tùy chọn | All, GM Approved, HR Reviewed, Rejected, Cancelled |
| 5 | Grid Output | Data Grid | Hiển thị | Training Req No, Employee, Course Name, Provider, Dates, Offshore Allowance, Status |
| 6 | Export Actions | Buttons | Thao tác | Export Excel, Export PDF |
<!-- DOCX_P1100 -->
Workflow: Không cần duyệt — chỉ xem.
<!-- DOCX_P1101 -->
## Business Rules
<!-- DOCX_TABLE_056 -->
| Tên Quy tắc | Chi tiết Quy tắc Nghiệp vụ |
| --- | --- |
| Weekend / Holiday Exclusion | Theo chính sách nhân sự của HLHV, các khóa đào tạo hoặc chuyến công tác diễn ra vào ngày cuối tuần hoặc ngày nghỉ lễ không áp dụng chi trả tiền làm thêm giờ (without OT payment), mà chỉ giải quyết chế độ phụ cấp theo quy định. |
| Full Level + HR Review | Đơn đào tạo bắt buộc phải đi qua toàn bộ các cấp duyệt Quản lý (Supervisor → DLM → LM → DGM → GM) và kết thúc tại bước HR Review. |
| Any HR Personnel Review | Bước HR Review không chỉ định đích danh cá nhân nào, bất kỳ 1 nhân sự nào thuộc bộ phận HR đều có thể bấm Review để hoàn tất đơn. |
| Multiple DLMs Approval | Nếu phòng ban có nhiều DLM (Phó phòng), tất cả các DLM trong phòng đó đều phải bấm duyệt mới đủ điều kiện chuyển cấp. |
| Vacant Approver Skip | Vị trí duyệt bị trống → Tự động bỏ qua và nhảy lên cấp quản lý cao hơn tiếp theo. |
| Primary Department Flow | Luồng duyệt của cá nhân luôn đi theo Primary Department trong thông tin nhân sự. Ràng buộc: Mọi Staff bắt buộc phải có 1 Primary Department. |
| Re-approval from Start on Return | Khi đơn bị bất kỳ Quản lý nào hoặc HR Reject/Return, khi Originator Revise (Clone) và Submit lại, đơn bắt buộc phải duyệt lại từ bước đầu tiên (Supervisor/DLM). |
| Offshore Training Allowance | Nhân viên Offshore tham gia đào tạo trong thời gian nghỉ ca được tự động tính phụ cấp = 100% lương cơ bản. |
| Auto-posting to Timesheet | Đơn sau khi đạt trạng thái HR Reviewed sẽ tự động chèn số ngày/giờ đào tạo vào Bảng công tháng (M04.07). |
| No Direct Editing | Đơn đào tạo đã HR Reviewed không cho sửa trực tiếp; muốn thay đổi thời gian/khóa học phải Cancel đơn cũ và Raise đơn mới. |
<!-- DOCX_P1102 -->
## Ma trận Email thông báo
<!-- DOCX_TABLE_057 -->
| Event | To | CC |
| --- | --- | --- |
| Submit | Next Approver (Supervisor/DLM/LM) | Originator |
| Approve — chuyển cấp | Next Approver ở cấp tiếp theo | Originator + Approver vừa bấm duyệt |
| Final Approve (GM) | HR Manager (bộ phận HR) | Originator + Tất cả Approvers đã tham gia |
| HR Reviewed | Originator | HR Manager + Tất cả nhân viên HR + Logistics PIC |
| Reject (Quản lý / HR) | Originator | Tất cả Approvers đã tham gia |
| Recall / Cancel | Originator | Tất cả Approvers đã tham gia + Bộ phận HR |
| Làm đơn hộ | người được làm hộ | người tạo thực tế (thư ký/người làm giúp) — xem Mục 2.3 |
<!-- DOCX_P1103 -->
## Báo cáo
<!-- DOCX_TABLE_058 -->
| STT | Báo cáo | Người xem | Nội dung |
| --- | --- | --- | --- |
| 1 | My Training Request List | Nhân viên | Danh sách các đơn đào tạo cá nhân của bản thân trong năm |
| 2 | Training Summary Report | Quản lý / HR | Báo cáo tổng hợp tình hình đào tạo cá nhân toàn công ty; lọc Department, Year, Status, Employee |
| 3 | Xuất PDF / Email | Theo quyền | Form đơn đào tạo cá nhân PDF |
<!-- DOCX_P1104 -->
## Thiết lập (Setting)
<!-- DOCX_TABLE_059 -->
| STT | Chức năng | Người thao tác | Mô tả |
| --- | --- | --- | --- |
| 1 | Policy phụ cấp đào tạo | HR Administrator | Cấu hình mức % phụ cấp đào tạo Offshore (mặc định 100% lương cơ bản) |
| 2 | HRM/AM Positions | HR Administrator | Cấu hình định danh các vị trí HR/Admin nhận đơn sau GM Approve |
| 3 | HR Roles | HR Administrator | Phân quyền vai trò HR Reviewer cho các tài khoản phòng HR |
<!-- DOCX_P1105 -->
## Phụ thuộc
<!-- DOCX_P1106 -->
Workflow Full Level và dịch vụ thông báo (M01 dùng chung); thông tin nhân sự, Primary Department, reporting line, phân loại Onshore/Offshore (M02 dùng chung); bảng công tháng (M04.07 — auto-post, reversal); đào tạo nhóm (M06); phân hệ lương (phụ cấp đào tạo Offshore 100%); audit trail.
<!-- DOCX_P1107 -->
# M04.06 — Đào tạo nhóm
<!-- DOCX_P1108 -->
## Mục đích
<!-- DOCX_P1109 -->
Quản lý toàn bộ vòng đời đơn xin đi đào tạo nhóm dành cho nhiều nhân viên cùng tham gia trong một khóa học hoặc chương trình đào tạo:
<!-- DOCX_P1110 -->
Cho phép người khởi tạo (Originator / Thư ký / Trưởng nhóm / HR) tạo đơn cho danh sách nhiều người tham gia (Participants).
<!-- DOCX_P1111 -->
Cơ chế duyệt gộp phân cấp (Organization Unit Hierarchy Merged Workflow): Tự động hợp nhất luồng duyệt theo sơ đồ báo cáo từ cấp Group (Tổ/Nhóm) → Department (Phòng ban) → Management (Ban Lãnh Đạo). Mỗi Quản lý chỉ duyệt đúng 1 lần cho tất cả nhân viên thuộc quyền quản lý của mình trong danh sách.
<!-- DOCX_P1112 -->
Cơ chế "All-or-Nothing" Rejection: Nếu bất kỳ Quản lý nào từ chối (Reject), toàn bộ yêu cầu đào tạo nhóm sẽ bị Reject và chuyển về cho người tạo.
<!-- DOCX_P1113 -->
Bước HR Review: Sau khi GM bấm Final Approve, đơn chuyển sang bộ phận HR để thực hiện bước HR Review. Bất kỳ 1 nhân sự nào thuộc HR đều có thể vào Review để hoàn tất đơn.
<!-- DOCX_P1114 -->
Phụ cấp Đào tạo Offshore Nhóm: Các Participant thuộc nhóm lao động Offshore đi đào tạo trong thời gian nghỉ ca được tự động hưởng phụ cấp = 100% lương cơ bản.
<!-- DOCX_P1115 -->
Tự động phân tách và ghi nhận số ngày/giờ đào tạo đã duyệt vào Bảng công tháng (M04.07) của từng cá nhân tham gia (Participant).
<!-- DOCX_P1116 -->
## Actors
<!-- DOCX_P1117 -->
Nhân viên (Participants), Originator (Người tạo đơn/Thư ký/HR), các cấp duyệt (Supervisor/Group Leader, DLM, LM, DGM, GM), HR Reviewer (1 nhân sự HR bất kỳ), Bảng công tháng và PIC Hậu cần — xem Mục 2.1.
<!-- DOCX_P1118 -->
## Sơ đồ Workflow
<!-- DOCX_P1119 -->
![Embedded DOCX image image6.png](assets-v5/image6.png)
<!-- DOCX_P1120 -->
Hình 4:Luồng đào tạo nhóm
<!-- DOCX_P1121 -->
## Workflow duyệt
<!-- DOCX_P1122 -->
Workflow duyệt đơn đào tạo nhóm áp dụng họ luồng Generic Full Level hợp nhất theo sơ đồ cây tổ chức (Organization Unit Hierarchy Merged Workflow) kết hợp bước HR Review ở cuối luồng:
<!-- DOCX_P1123 -->
Cấp Tổ/Nhóm (Group Level — is_department = true): Tất cả các Group/Tổ liên quan đến danh sách Participant trong đơn phải thực hiện duyệt hoàn tất trước.
<!-- DOCX_P1124 -->
Cấp Phòng ban (Department Level — parent_id <> NULL): Sau khi các Group duyệt xong, đơn chuyển lên cấp Phòng ban. Tất cả các Phó phòng (DLM) và Trưởng phòng (LM) của các phòng ban liên quan phải duyệt. Trong trường hợp phòng ban có nhiều DLM, tất cả các DLM trong phòng ban đó đều bắt buộc phải bấm duyệt mới đủ điều kiện chuyển cấp.
<!-- DOCX_P1125 -->
Cấp Ban Lãnh đạo (Management Level — parent_id = NULL): Sau khi tất cả các Phòng ban liên quan đã duyệt xong, đơn mới chuyển lên Ban Lãnh Đạo để Phó Tổng Giám đốc (DGM) và Tổng Giám đốc (GM) thực hiện Final Approve.
<!-- DOCX_P1126 -->
Bước HR Review (HR Manager Review):
<!-- DOCX_P1127 -->
Sau khi GM bấm Final Approve, đơn chuyển sang trạng thái Pending HR Review.
<!-- DOCX_P1128 -->
Bất kỳ một nhân sự nào thuộc bộ phận HR (HR Personnel / HR Admin / HR Manager) đều có quyền vào xem đơn và bấm nút HR Reviewed để hoàn tất đơn. Ngay khi 1 người HR bấm Review xong, đơn chuyển trạng thái hoàn tất (HR Reviewed) và hệ thống tự động phân tách chèn ngày đào tạo vào Bảng công tháng (M04.07) của từng Participant.
<!-- DOCX_P1129 -->
Trình tự xử lý và các quy tắc vận hành luồng duyệt:
<!-- DOCX_P1130 -->
Xác định Phòng ban duyệt: Luồng duyệt của từng Participant luôn được căn cứ dựa trên Primary Department được gán trong thông tin nhân sự (kế thừa từ liên kết Staff <-> Departments). Ràng buộc hệ thống: Mọi nhân viên bắt buộc phải được gán 1 Primary Department, nếu chưa thiết lập hệ thống sẽ chặn không cho lưu hồ sơ.
<!-- DOCX_P1131 -->
Bỏ qua vị trí trống (Vacant Skip): Nếu ở bất kỳ cấp duyệt nào (Group, DLM) bị trống nhân sự đảm nhận, hệ thống tự động bỏ qua cấp đó và chuyển đơn thẳng lên cấp quản lý cao hơn tiếp theo trong chuỗi báo cáo.
<!-- DOCX_P1132 -->
Cơ chế "All-or-Nothing" Rejection: Chỉ cần có 1 Approver bất kỳ ở bất kỳ cấp nào (kể cả HR Review) bấm Reject → Toàn bộ Group Training Request lập tức chuyển sang trạng thái Rejected và chấm dứt luồng duyệt.
<!-- DOCX_P1133 -->
Quy trình Duyệt lại từ đầu khi Return/Revision: Khi đơn bị Reject hoặc Return, Originator sử dụng chức năng Revise (Clone) để tạo bản nháp mới. Khi Originator Submit lại đơn mới này, đơn bắt buộc phải chạy lại quy trình phê duyệt từ bước đầu tiên (từ cấp Group/Tổ).
<!-- DOCX_P1134 -->
Hủy đơn đã duyệt (Cancel): Chỉ Originator mới có quyền gửi yêu cầu hủy đơn đào tạo nhóm. Việc hủy đơn nhóm sẽ hủy toàn bộ đợt đào tạo của tất cả các thành viên. Đơn đào tạo nhóm đã HR Reviewed không cho phép chỉnh sửa thông tin trực tiếp; nếu có thay đổi về thời gian, khóa học hoặc danh sách người đi, Originator bắt buộc phải hủy đơn cũ và khởi tạo một Group Training Request mới.
<!-- DOCX_P1135 -->
Trạng thái đơn: Draft → Submitted → In Review → GM Approved → Pending HR Review → HR Reviewed / Approved / Rejected / Recalled / Cancelled
<!-- DOCX_P1136 -->
## Use cases
<!-- DOCX_P1137 -->
13 use case dưới đây quy về một số ít màn hình — nhiều use case dùng chung 1 màn hình, còn các use case hệ thống thì không có màn hình:
<!-- DOCX_TABLE_060 -->
| STT | Tên Use Case | Màn hình / UI hiển thị |
| --- | --- | --- |
| 1 | Tạo đơn đào tạo nhóm (Create Group Training Request) | Form đơn đào tạo nhóm (nút/tab thay đổi theo trạng thái) |
| 2 | Submit đơn đào tạo nhóm | Form đơn đào tạo nhóm |
| 3 | Rút đơn đào tạo nhóm (Recall) | Form đơn đào tạo nhóm / Màn hình danh sách đơn |
| 4 | Hủy đơn đào tạo nhóm (Cancel Group Training Request) | Form đơn đào tạo nhóm (Pop-up Hủy) |
| 5 | Khai báo nhu cầu hậu cần & phụ cấp đào tạo nhóm | Tab/Checkbox Hậu cần trên Form |
| 6 | Xem danh sách / lịch sử đơn đào tạo nhóm | Màn hình danh sách/lịch sử đào tạo nhóm |
| 7 | Xuất form đào tạo nhóm PDF / Email | Nút "Export PDF" / "Email" trên màn hình chi tiết |
| 8 | Duyệt / Từ chối đơn đào tạo nhóm | Màn hình danh sách duyệt đào tạo nhóm |
| 9 | HR Review đơn đào tạo nhóm | Màn hình danh sách chờ HR Review nhóm |
| 10 | Gửi email thông báo | Hệ thống — không có màn hình |
| 11 | Tự động phân tách & Ghi nhận vào Bảng công tháng | Hệ thống — không có màn hình |
| 12 | Cấu hình phụ cấp & policy đào tạo nhóm | Màn hình Group Training Settings (HR) |
| 13 | Xem báo cáo đào tạo nhóm | Màn hình báo cáo đào tạo nhóm |
<!-- DOCX_P1138 -->
→ 6 màn hình tổng cộng (Nhân viên 2 · Approver 1 · HR 2 · PIC 1) + 2 use case hệ thống.
<!-- DOCX_P1139 -->
### Tạo đơn đào tạo nhóm (Create Group Training Request)
<!-- DOCX_P1140 -->
Giải thích: Originator khởi tạo chuyến đào tạo cho một nhóm nhân viên, nhập thông tin khóa học, khoảng thời gian liên tục, danh sách người tham gia và nhu cầu hậu cần.
<!-- DOCX_P1141 -->
Mô tả:
<!-- DOCX_P1142 -->
Actor: Originator (Nhân viên, Thư ký, Trưởng nhóm, HR).
<!-- DOCX_P1143 -->
Trigger: Bấm chọn "Group Training Request → Add New".
<!-- DOCX_P1144 -->
Điều kiện trước: Không trùng lịch với các đơn xin nghỉ/OT/công tác khác của các Participant trên cùng time slice.
<!-- DOCX_P1145 -->
Luồng chính:
<!-- DOCX_P1146 -->
Nhập Course Name / Topic (Tên khóa học / Chủ đề).
<!-- DOCX_P1147 -->
Nhập Training Provider / Venue (Đơn vị tổ chức / Địa điểm).
<!-- DOCX_P1148 -->
Nhập From Date và To Date (khoảng thời gian liên tục). Hệ thống tự động loại trừ cuối tuần/Public Holiday/Alternative Day-off khỏi ngày đào tạo tiêu chuẩn.
<!-- DOCX_P1149 -->
Thêm danh sách Participants: Chọn nhân viên tham gia (hỗ trợ chọn khác phòng ban/công ty). Hệ thống căn cứ theo Primary Department của từng Participant để sinh luồng duyệt.
<!-- DOCX_P1150 -->
Đối với các Participant là lao động Offshore: Hệ thống tự động kích hoạt cờ Offshore Training Allowance (Hưởng phụ cấp = 100% lương cơ bản cho các ngày đào tạo).
<!-- DOCX_P1151 -->
Khai báo nhu cầu Logistics nhóm (Passport, Visa, Vé máy bay, Xe/Tàu cao tốc, Khách sạn, Allowance days).
<!-- DOCX_P1152 -->
Nhập Reason / Objective (Mục đích đào tạo nhóm).
<!-- DOCX_P1153 -->
Lưu Draft hoặc Submit.
<!-- DOCX_P1154 -->
Điều kiện sau: Draft được lưu; khi Submit vào workflow Full Level gộp phân cấp.
<!-- DOCX_P1155 -->
Ngoại lệ: Có Participant bị trùng lịch → Cảnh báo/chặn submit.
<!-- DOCX_P1156 -->
Fields — Form Đơn đào tạo nhóm:
<!-- DOCX_TABLE_061 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Group Training Request No | Chuỗi | Tự động | Mã đơn tự động sinh |
| 2 | Course Name / Topic | Textbox | Có | Tên khóa học hoặc chủ đề đào tạo nhóm [TBD: Cần confirm bổ sung field budget/cost nhóm] |
| 3 | Training Provider / Venue | Textbox | Có | Đơn vị cung cấp dịch vụ đào tạo / Địa điểm tổ chức |
| 4 | From Date / To Date | Ngày | Có | Khoảng thời gian đào tạo liên tục |
| 5 | Reason / Objective | Text (500) | Có | Mục đích / Mục tiêu của khóa đào tạo nhóm |
| 6 | Danh sách Participant | Grid Multi-Select | Có | Emp ID, Name, Primary Dept, Position, Offshore Allowance Flag |
| 7 | Passport required | Checkbox | Không | Nhu cầu hậu cần |
| 8 | Visa required | Checkbox | Không | Nhu cầu hậu cần |
| 9 | Air ticket required | Checkbox | Không | Nhu cầu hậu cần |
| 10 | Car / Hydrofoil required | Checkbox | Không | Nhu cầu hậu cần |
| 11 | Accommodation required | Checkbox + Số ngày | Không | Số đêm lưu trú nhóm |
| 12 | Allowance Days | Số | Tự tính/Sửa | Số ngày hưởng phụ cấp (đã trừ ngày nghỉ/lễ) |
| 13 | Attachment | File | Tùy chọn | Thông báo chiêu sinh, chương trình đào tạo nhóm |
| 14 | Status | Enum | Tự động | Draft, Submitted, In Review, GM Approved, Pending HR Review, HR Reviewed, Rejected, Recalled, Cancelled |
| 15 | Người tạo / Tạo hộ (On-behalf) | Reference | Tự động | Lưu audit trail người tạo thực tế — xem Mục 2.3 |
<!-- DOCX_P1157 -->
Workflow: Không cần duyệt khi tạo; submit qua đào tạo nhóm (8.5.2) (chuỗi Full Level gộp phân cấp + HR Review).
<!-- DOCX_P1158 -->
Ràng buộc chính: Ngày đào tạo liên tục loại trừ ngày nghỉ/lễ; Participant bắt buộc phải có Primary Department.
<!-- DOCX_P1159 -->
### Submit đơn đào tạo nhóm
<!-- DOCX_P1160 -->
Giải thích: Kiểm tra trùng lịch và nộp đơn đào tạo nhóm vào luồng duyệt gộp phân cấp.
<!-- DOCX_P1161 -->
Mô tả:
<!-- DOCX_P1162 -->
Actor: Originator.
<!-- DOCX_P1163 -->
Luồng chính:
<!-- DOCX_P1164 -->
Bấm Submit.
<!-- DOCX_P1165 -->
Hệ thống validate: Primary Department của từng Participant, trùng lịch.
<!-- DOCX_P1166 -->
Hệ thống sinh cây duyệt gộp phân cấp (Organization Unit Merged Approval Graph).
<!-- DOCX_P1167 -->
Trạng thái → Submitted; email tới các Approvers cấp Group đầu tiên (CC cho tất cả Participants).
<!-- DOCX_P1168 -->
Workflow: Chuỗi Full Level gộp phân cấp (Mục 8.4).
<!-- DOCX_P1169 -->
### Rút đơn đào tạo nhóm (Recall)
<!-- DOCX_P1170 -->
Giải thích: Originator rút lại đơn đào tạo nhóm đã submit trước khi GM bấm Final Approve.
<!-- DOCX_P1171 -->
Mô tả:
<!-- DOCX_P1172 -->
Actor: Originator.
<!-- DOCX_P1173 -->
Luồng chính:
<!-- DOCX_P1174 -->
Mở đơn đã submit → Recall.
<!-- DOCX_P1175 -->
Đơn về Draft/Recalled.
<!-- DOCX_P1176 -->
Email cho tất cả Approvers đã/đang tham gia và tất cả Participants.
<!-- DOCX_P1177 -->
Workflow: Không cần duyệt — hiệu lực ngay
<!-- DOCX_P1178 -->
### Hủy đơn đào tạo nhóm (Cancel Group Training Request)
<!-- DOCX_P1179 -->
Giải thích: Hủy toàn bộ đợt đào tạo nhóm đã được duyệt; hệ thống tạo bút toán đảo thay vì xóa bản ghi.
<!-- DOCX_P1180 -->
Mô tả:
<!-- DOCX_P1181 -->
Actor: Originator.
<!-- DOCX_P1182 -->
Luồng chính:
<!-- DOCX_P1183 -->
Chọn đơn đào tạo nhóm Approved / HR Reviewed → Cancel Group Training Request.
<!-- DOCX_P1184 -->
Hệ thống hiển thị Pop-up xác nhận hủy.
<!-- DOCX_P1185 -->
Bắt buộc nhập lý do hủy.
<!-- DOCX_P1186 -->
Đơn chuyển sang luồng duyệt Hủy.
<!-- DOCX_P1187 -->
Sau khi duyệt Hủy: hệ thống thực hiện reversal, xóa số ngày đào tạo trên Bảng công tháng (M04.07) của TẤT CẢ Participants và hủy các yêu cầu hậu cần/phụ cấp.
<!-- DOCX_P1188 -->
Hủy đơn đào tạo nhóm sẽ hủy toàn bộ chuyến đi của cả nhóm; muốn học lại phải tạo đơn mới.
<!-- DOCX_P1189 -->
Fields — Pop-up Xác nhận hủy đơn đào tạo nhóm:
<!-- DOCX_TABLE_062 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Group Training Request No | Chuỗi | Hiển thị | Mã đơn đào tạo nhóm cần hủy |
| 2 | Cancel Reason | Textarea (500) | Có | Lý do hủy đợt đào tạo nhóm |
| 3 | Replacement Request Ref | Reference | Tùy chọn | Mã đơn đào tạo mới thay thế (nếu có) |
<!-- DOCX_P1190 -->
Workflow: Phê duyệt khi hủy.
<!-- DOCX_P1191 -->
### Khai báo nhu cầu hậu cần & phụ cấp đào tạo nhóm
<!-- DOCX_P1192 -->
Giải thích: Đánh dấu nhu cầu vé, phòng, xe, visa trên đơn đào tạo nhóm.
<!-- DOCX_P1193 -->
Mô tả:
<!-- DOCX_P1194 -->
Actor: Originator.
<!-- DOCX_P1195 -->
Luồng chính:
<!-- DOCX_P1196 -->
Tick các checkbox Passport, Visa, Vé máy bay, Xe/Tàu cao tốc, Khách sạn (số ngày lưu trú), Allowance days trên Form đơn.
<!-- DOCX_P1197 -->
Fields: Đã nằm trong Bảng Fields của đào tạo nhóm (8.5.1) (các dòng 7–12).
<!-- DOCX_P1198 -->
Workflow: Không cần duyệt (thông tin trên đơn).
<!-- DOCX_P1199 -->
### Xem danh sách / lịch sử đơn đào tạo nhóm
<!-- DOCX_P1200 -->
Giải thích: Xem danh sách đơn đào tạo nhóm do bản thân tạo hoặc có tên tham gia.
<!-- DOCX_P1201 -->
Mô tả:
<!-- DOCX_P1202 -->
Actor: Tất cả nhân viên / HR.
<!-- DOCX_P1203 -->
Fields — Bộ lọc tìm kiếm (Filter Fields):
<!-- DOCX_TABLE_063 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | From Date / To Date | DatePicker | Tùy chọn | Lọc khoảng thời gian đào tạo nhóm |
| 2 | Course Name | Textbox/Search | Tùy chọn | Tìm kiếm theo tên khóa học |
| 3 | Participant / Staff | Dropdown/Search | Tùy chọn | Tìm kiếm theo nhân viên tham gia |
| 4 | Department | Dropdown | Tùy chọn | Lọc theo phòng ban |
| 5 | Company | Dropdown (HL/HV) | Tùy chọn | Lọc theo công ty chủ quản |
| 6 | Status | Dropdown | Tùy chọn | All, Draft, Submitted, In Review, GM Approved, Pending HR Review, HR Reviewed, Rejected, Recalled, Cancelled |
<!-- DOCX_P1204 -->
Fields — Bảng dữ liệu kết quả (Data Grid Columns):
<!-- DOCX_TABLE_064 -->
| STT | Field | Kiểu | Mô tả / Ràng buộc |
| --- | --- | --- | --- |
| 1 | Group Training Request No | Link/Reference | Mã đơn đào tạo nhóm (bấm vào xem chi tiết) |
| 2 | Course Name / Topic | Text | Tên khóa học / Chủ đề đào tạo |
| 3 | Training Provider | Text | Đơn vị tổ chức đào tạo |
| 4 | From Date – To Date | Text | Thời gian diễn ra khóa học |
| 5 | Originator / Organizer | Text | Họ tên người tạo đơn nhóm |
| 6 | Total Participants | Số | Tổng số thành viên tham gia |
| 7 | Status | Enum | Trạng thái hiện tại của đơn |
| 8 | Actions | Icon Buttons | View, Edit (Draft), Recall, Cancel, Export PDF |
<!-- DOCX_P1205 -->
Workflow: Không cần duyệt — chỉ xem.
<!-- DOCX_P1206 -->
### Xuất form đào tạo nhóm PDF / Email
<!-- DOCX_P1207 -->
Giải thích: Xuất form đơn đào tạo nhóm ra file PDF hoặc gửi email.
<!-- DOCX_P1208 -->
Mô tả:
<!-- DOCX_P1209 -->
Actor: Nhân viên / HR.
<!-- DOCX_P1210 -->
Ràng buộc Chữ ký PDF: File PDF xuất ra từ đơn nhóm chỉ hiển thị chữ ký của Department Managers (LM), DGM và GM.
<!-- DOCX_P1211 -->
Workflow: Không cần duyệt.
<!-- DOCX_P1212 -->
### Duyệt / Từ chối đơn đào tạo nhóm
<!-- DOCX_P1213 -->
Giải thích: Các cấp quản lý xem xét danh sách nhân viên thuộc quyền và quyết định theo luồng gộp phân cấp.
<!-- DOCX_P1214 -->
Mô tả:
<!-- DOCX_P1215 -->
Actor: Group Leader → DLMs → LM → DGM → GM (theo thứ tự phân cấp Organization Unit).
<!-- DOCX_P1216 -->
Luồng chính:
<!-- DOCX_P1217 -->
Mở danh sách chờ duyệt đào tạo nhóm.
<!-- DOCX_P1218 -->
Xem chi tiết khóa học và danh sách Participant (hệ thống highlight cấp dưới trực tiếp).
<!-- DOCX_P1219 -->
Nếu chọn Approve: Tất cả nhân viên cấp dưới thuộc Quản lý đó được duyệt và chuyển cấp tiếp theo (GM duyệt sẽ chuyển sang Pending HR Review).
<!-- DOCX_P1220 -->
Nếu chọn Reject: Bắt buộc nhập lý do → TOÀN BỘ đơn nhóm bị chuyển sang trạng thái Rejected.
<!-- DOCX_P1221 -->
Ngoại lệ: Phòng có nhiều DLM → Tất cả DLM đều phải bấm Approve. Vị trí trống → Tự động nhảy cấp.
<!-- DOCX_P1222 -->
Fields — Grid danh sách duyệt:
<!-- DOCX_TABLE_065 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Select | Checkbox | Tùy chọn | Chọn đơn để phê duyệt hàng loạt |
| 2 | Group Training Request No | Reference | Hiển thị | Mã đơn đào tạo nhóm (link xem chi tiết) |
| 3 | Course Name | Text | Hiển thị | Tên khóa học / Chủ đề |
| 4 | Dates | Text | Hiển thị | Từ ngày – Đến ngày |
| 5 | Participants Under Manager | Text | Hiển thị | Danh sách cấp dưới thuộc quyền quản lý của Approver |
| 6 | Status | Enum | Hiển thị | Trạng thái hiện tại của đơn |
<!-- DOCX_P1223 -->
Workflow: Full Level gộp phân cấp (Mục 8.4).
<!-- DOCX_P1224 -->
### HR Review đơn đào tạo nhóm
<!-- DOCX_P1225 -->
Giải thích: Nhân sự thuộc phòng HR thực hiện Review đơn đào tạo nhóm sau khi GM đã bấm Final Approve.
<!-- DOCX_P1226 -->
Mô tả:
<!-- DOCX_P1227 -->
Actor: HR Reviewer (Bất kỳ 1 nhân sự nào thuộc bộ phận HR).
<!-- DOCX_P1228 -->
Luồng chính:
<!-- DOCX_P1229 -->
Mở danh sách "Pending HR Review" đơn nhóm.
<!-- DOCX_P1230 -->
Xem thông tin khóa học và kết quả duyệt của Ban Giám đốc.
<!-- DOCX_P1231 -->
Bấm HR Reviewed → Đơn hoàn tất (HR Reviewed), hệ thống tự động phân tách và chèn ngày đào tạo vào Bảng công tháng (M04.07) của từng Participant, đồng thời tính phụ cấp cho nhân viên Offshore (nếu có).
<!-- DOCX_P1232 -->
Nếu bấm Reject → Bắt buộc nhập lý do → TOÀN BỘ đơn nhóm về Rejected (khi Originator Revise bắt buộc phải duyệt lại từ cấp 1).
<!-- DOCX_P1233 -->
Fields — Grid danh sách chờ HR Review nhóm:
<!-- DOCX_TABLE_066 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Group Training Request No | Reference | Hiển thị | Mã đơn đào tạo nhóm cần Review |
| 2 | Course Name | Text | Hiển thị | Tên khóa học nhóm |
| 3 | Total Participants | Số | Hiển thị | Tổng số nhân viên tham gia |
| 4 | GM Approval Date | DatePicker | Hiển thị | Ngày Tổng Giám đốc bấm duyệt |
| 5 | HR Review Action | Buttons | Thao tác | Nút HR Reviewed / Reject |
<!-- DOCX_P1234 -->
Workflow: HR Review (Mục 8.4)
<!-- DOCX_P1235 -->
### Gửi email thông báo
<!-- DOCX_P1236 -->
Giải thích: Thông báo theo ma trận sự kiện đào tạo nhóm (Mục 8.7).
<!-- DOCX_P1237 -->
Mô tả:
<!-- DOCX_P1238 -->
Actor: Hệ thống.
<!-- DOCX_P1239 -->
Workflow: Tự động.
<!-- DOCX_P1240 -->
### Tự động phân tách & Ghi nhận vào Bảng công tháng
<!-- DOCX_P1241 -->
Giải thích: Sau khi đơn nhóm đạt trạng thái HR Reviewed, hệ thống tự động tách lịch đào tạo và chèn vào Bảng công tháng (M04.07) của TẤT CẢ Participants.
<!-- DOCX_P1242 -->
Mô tả:
<!-- DOCX_P1243 -->
Actor: Hệ thống.
<!-- DOCX_P1244 -->
Luồng chính:
<!-- DOCX_P1245 -->
Sau khi HR bấm Review thành công → Quét danh sách Participant → Tự động ghi số ngày đào tạo vào Bảng công tháng của từng người kèm tham chiếu nguồn Group Training Request No.
<!-- DOCX_P1246 -->
Workflow: Tự động sau HR Review.
<!-- DOCX_P1247 -->
### Cấu hình phụ cấp & policy đào tạo nhóm
<!-- DOCX_P1248 -->
Giải thích: HR cấu hình policy phụ cấp đào tạo nhóm và các vị trí nhận thông tin.
<!-- DOCX_P1249 -->
Mô tả:
<!-- DOCX_P1250 -->
Actor: HR Administrator.
<!-- DOCX_P1251 -->
Fields — Màn hình Cấu hình HR:
<!-- DOCX_TABLE_067 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Company | Dropdown | Có | HL JOC / HV JOC |
| 2 | Effective Date | DatePicker | Có | Ngày áp dụng chính sách cấu hình |
| 3 | Offshore Training Rate | Percent | Có | Mức phụ cấp đào tạo Offshore (% lương cơ bản, mặc định 100%) |
| 4 | HRM/AM Positions | Multi-Select | Có | Định nghĩa các vị trí HR/Admin nhận thông tin đơn nhóm |
| 5 | Group Training Parameters | Text/Setting | Tùy chọn | Cấu hình các tham số đào tạo nhóm [TBD: Cần confirm thuộc đào tạo Nhóm: HR cấu hình cụ thể tham số gì] |
<!-- DOCX_P1253 -->
### Xem báo cáo đào tạo nhóm
<!-- DOCX_P1254 -->
Giải thích: Báo cáo danh sách đơn đào tạo nhóm theo khoảng thời gian, phòng ban, người tạo, trạng thái.
<!-- DOCX_P1255 -->
Mô tả:
<!-- DOCX_P1256 -->
Actor: HR / Quản lý / Nhân viên.
<!-- DOCX_P1257 -->
Fields — Bộ lọc & Bảng dữ liệu Báo cáo:
<!-- DOCX_TABLE_068 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Year / Month | Dropdown | Có | Năm/Tháng báo cáo |
| 2 | Department | Multi-Select | Tùy chọn | Chọn phòng ban |
| 3 | Course Name | Textbox/Search | Tùy chọn | Tìm kiếm tên khóa học |
| 4 | Status | Dropdown | Tùy chọn | All, GM Approved, HR Reviewed, Rejected, Cancelled |
| 5 | Grid Output | Data Grid | Hiển thị | Group Training Req No, Course Name, Provider, Dates, Organizer, Total Participants, Status |
| 6 | Export Actions | Buttons | Thao tác | Export Excel, Export PDF |
<!-- DOCX_P1258 -->
Workflow: Không cần duyệt — chỉ xem.
<!-- DOCX_P1259 -->
## Business Rules
<!-- DOCX_TABLE_069 -->
| Tên Quy tắc | Chi tiết Quy tắc Nghiệp vụ |
| --- | --- |
| Organization Unit Merged Approval | Đơn nhóm duyệt theo cấp cây tổ chức: Các Group (is_department = true) duyệt hết → Các DLM & LM phòng ban (parent_id <> NULL) duyệt hết → DGM & GM (parent_id = NULL) duyệt → HR Review. Mỗi Quản lý duyệt ĐÚNG 1 LẦN cho các cấp dưới của mình. |
| All-or-Nothing Rejection | Chỉ cần 1 Approver chọn Reject (ở bất kỳ cấp nào kể cả HR Review), toàn bộ yêu cầu đào tạo nhóm bị Cancel/Reject ngay lập tức. |
| Any HR Personnel Review | Bước HR Review không chỉ định đích danh cá nhân nào, bất kỳ 1 nhân sự nào thuộc bộ phận HR đều có thể bấm Review để hoàn tất đơn. |
| Re-approval from Start on Return | Đơn nhóm bị Reject/Return khi Originator Revise (Clone) và Submit lại bắt buộc phải duyệt lại từ bước đầu tiên (từ cấp Group). |
| Multiple DLMs Approval | Nếu phòng ban có nhiều DLM (Phó phòng), tất cả các DLM trong phòng đó đều phải bấm duyệt mới đủ điều kiện chuyển cấp. |
| Vacant Approver Skip | Vị trí duyệt bị trống → Tự động bỏ qua và nhảy lên cấp quản lý cao hơn tiếp theo. |
| Primary Department Flow | Luồng duyệt của cá nhân đi theo Primary Department trong liên kết Staff <-> Departments. Ràng buộc: Mọi Staff bắt buộc phải có 1 Primary Department. |
| Individual Auto-posting | Dữ liệu sau khi HR Reviewed tự động phân tách và chèn vào Bảng công tháng (M04.07) của từng Participant. |
| Offshore Training Allowance | Các Participant là nhân viên Offshore đi đào tạo nhóm trong thời gian nghỉ ca được tự động tính phụ cấp = 100% lương cơ bản. |
| Weekend / Holiday OT Separated | Ngày đào tạo nhóm tự động trừ cuối tuần/lễ. Nếu khóa học diễn ra vào cuối tuần/lễ, nhân viên không được tự động tính OT mà phải nộp đơn OT cá nhân riêng (theo policy HLHV). |
| No Direct Editing | Đơn đào tạo nhóm đã HR Reviewed không cho sửa trực tiếp; muốn thay đổi thời gian/khóa học/người đi phải Cancel đơn cũ và Raise đơn mới. |
| PDF Signatures Filtering | File PDF xuất ra từ đơn nhóm chỉ hiển thị chữ ký của Department Managers (LM), DGM và GM. |
<!-- DOCX_P1260 -->
## Ma trận Email thông báo
<!-- DOCX_TABLE_070 -->
| Event | To | CC |
| --- | --- | --- |
| Submit | Tất cả Next Approvers ở cấp Group đầu tiên | Originator + Tất cả Participants |
| Approve — chuyển cấp | Next Approver ở cấp tiếp theo | Originator + Approver vừa bấm duyệt + Participants thuộc quyền approver đó |
| Final Approve (GM) | HR Manager (bộ phận HR) | Originator + Tất cả Participants + Tất cả Approvers đã tham gia |
| HR Reviewed | Originator | Tất cả Participants + HR Manager + Tất cả nhân viên HR + Logistics PIC |
| Reject (Quản lý / HR) | Originator | Tất cả Participants + Tất cả Approvers đã tham gia |
| Recall / Cancel Trip | Originator | Tất cả Approvers + Tất cả Participants + Bộ phận HR + PIC Hậu cần |
| Làm đơn hộ | người được làm hộ | người tạo thực tế (thư ký/người làm giúp) — xem Mục 2.3 |
<!-- DOCX_P1261 -->
## Báo cáo
<!-- DOCX_TABLE_071 -->
| STT | Báo cáo | Người xem | Nội dung |
| --- | --- | --- | --- |
| 1 | My Group Training Applications | Originator | Danh sách đơn đào tạo nhóm do bản thân tạo ra trong năm |
| 2 | My Participated Group Training List | Nhân viên | Danh sách các khóa đào tạo nhóm mà bản thân có tên tham gia |
| 3 | Group Training Summary Report | Quản lý / HR | Báo cáo tổng hợp tình hình đào tạo nhóm toàn công ty; lọc Department, Year, Status, Course Name |
| 4 | Xuất PDF | Theo quyền | Form đơn đào tạo nhóm PDF — chỉ hiển thị chữ ký LM, DGM, GM |
<!-- DOCX_P1262 -->
## Thiết lập (Setting)
<!-- DOCX_TABLE_072 -->
| STT | Chức năng | Người thao tác | Mô tả |
| --- | --- | --- | --- |
| 1 | Policy phụ cấp đào tạo nhóm | HR Administrator | Cấu hình mức % phụ cấp đào tạo Offshore nhóm (mặc định 100% lương cơ bản) |
| 2 | HRM/AM Positions | HR Administrator | Định nghĩa vị trí Hành chính/Hậu cần/HR nhận thông tin đơn nhóm |
| 3 | Cấu hình Group Training | HR Administrator | Cấu hình các tham số đào tạo nhóm [TBD: Cần confirm thuộc đào tạo Nhóm: HR cấu hình cụ thể tham số gì] |
<!-- DOCX_P1263 -->
## Phụ thuộc
<!-- DOCX_P1264 -->
Workflow Full Level gộp và dịch vụ thông báo (M01 dùng chung); thông tin nhân sự, Primary Department, reporting line, phân loại Onshore/Offshore (M02 dùng chung); bảng công tháng (M04.07 — auto-post từng cá nhân, reversal); đào tạo cá nhân (M04.05); phân hệ lương (phụ cấp đào tạo Offshore 100%); audit trail.
<!-- DOCX_P1265 -->
# M04.07 — Bảng chấm công tháng
<!-- DOCX_P1266 -->
## Mục đích
<!-- DOCX_P1267 -->
Quản lý toàn bộ quy trình lập, tổng hợp, xác nhận, phê duyệt và chốt dữ liệu giờ công hàng tháng của nhân viên phục vụ công tác quản trị và tính lương:
<!-- DOCX_P1268 -->
Tự động đồng bộ dữ liệu (Auto-posting): Hệ thống tự động thu thập và điền số ngày/giờ công đã được phê duyệt ở cấp cao nhất từ các phân hệ đơn từ: Nghỉ phép (M04.01), Làm thêm giờ OT (M04.02), Công tác cá nhân/nhóm (M04.03, M04.04), Đào tạo cá nhân/nhóm (M04.05, M04.06) vào bảng công của từng nhân viên.
<!-- DOCX_P1269 -->
Kê khai linh hoạt theo vị trí làm việc: Hỗ trợ nhập và tính toán giờ công Onshore tiêu chuẩn (8 giờ/ngày, 08:00–17:00) và ngày công Offshore tiêu chuẩn (12 giờ/ngày, ca ngày/ca đêm).
<!-- DOCX_P1270 -->
Phân bổ chi phí pháp nhân: Cho phép bóc tách và phân loại giờ làm việc cho Hoang Long (HL JOC), Hoan Vu (HV JOC), dự án chung (HLHV JOCs) hoặc các đối tác liên quan (PVEP, SOCO, PTTEP).
<!-- DOCX_P1271 -->
Chuỗi phê duyệt To Line Manager & HR Verify: Bảng công được phê duyệt bởi Quản lý trực tiếp (Supervisor → DLM → LM), sau đó Phòng HR thực hiện kiểm tra toàn diện (HR Verify) và khóa sổ kỳ công (Freeze/Lock) để chuyển dữ liệu chuẩn (Snapshot) sang Phân hệ Lương (M05).
<!-- DOCX_P1272 -->
Quản lý danh mục dòng công (Row Catalog Management): HR có chức năng cấu hình Bật/Ẩn các dòng loại công (Enable/Unhide) áp dụng cho từng nhân viên/phòng ban; báo cáo và bản in PDF chỉ hiển thị những dòng có phát sinh số liệu.
<!-- DOCX_P1273 -->
## Actors
<!-- DOCX_P1274 -->
Nhân viên, các cấp duyệt (Supervisor, DLM, LM, DGM, GM), HR và Phân hệ Lương — xem Mục 2.1.
<!-- DOCX_P1275 -->
## Sơ đồ Workflow
<!-- DOCX_P1276 -->
![Embedded DOCX image image7.png](assets-v5/image7.png)
<!-- DOCX_P1277 -->
Hình 5:Luồng đào tạo chấm công
<!-- DOCX_P1278 -->
## Workflow duyệt
<!-- DOCX_P1279 -->
Quy trình phê duyệt Bảng chấm công tháng và luồng To Line Manager Approval Workflow, kết thúc bằng bước HR Verify & Khóa sổ công:
<!-- DOCX_P1280 -->
Khởi tạo & Đồng bộ: Hàng ngày hoặc định kỳ cuối tháng, hệ thống tự động ghi nhận các đơn Nghỉ phép, Làm thêm giờ, Công tác, Đào tạo đã đạt Final Approve vào bảng công của nhân viên. Nhân viên kiểm tra, nhập số giờ cho các dòng công còn lại và bấm Submit.
<!-- DOCX_P1281 -->
Chuỗi duyệt cấp Quản lý (To Line Manager Approval): Điểm bắt đầu phụ thuộc vào cấp bậc của Originator:
<!-- DOCX_P1282 -->
Nhân viên thường: Originator → Supervisor (nếu có) → DLM (nếu có) → Line Manager (Phê duyệt cuối).
<!-- DOCX_P1283 -->
Nhóm trưởng (Group Leader): Group Leader → DLM (nếu có) → Line Manager.
<!-- DOCX_P1284 -->
Phó phòng (DLM): DLM → Line Manager → DGM → GM (Phê duyệt cuối).
<!-- DOCX_P1285 -->
Trưởng phòng (LM): LM → DGM → GM (Phê duyệt cuối).
<!-- DOCX_P1286 -->
Phó Tổng Giám đốc (DGM): DGM → GM (Phê duyệt cuối).
<!-- DOCX_P1287 -->
Tổng Giám đốc (GM): GM → Reviewing / Approved.
<!-- DOCX_P1288 -->
Bước HR Kiểm tra & Khóa sổ (HR Verify & Lock):
<!-- DOCX_P1289 -->
Sau khi Line Manager (hoặc GM đối với cấp cao) phê duyệt (LM Approved), bảng công được chuyển đến phòng Nhân sự.
<!-- DOCX_P1290 -->
Cán bộ HR rà soát tổng thể bảng công toàn công ty. Khi dữ liệu hợp lệ, HR bấm nút Verify Timesheet → Trạng thái chuyển thành Verified / Locked.
<!-- DOCX_P1291 -->
Tại trạng thái Locked, bảng công bị niêm phong hoàn toàn, không ai (kể cả nhân viên hay quản lý) có thể chỉnh sửa trực tiếp. Hệ thống tự động kết xuất dữ liệu Snapshot công tháng chuyển sang Phân hệ Lương (M05).
<!-- DOCX_P1292 -->
Trình tự xử lý và các quy tắc vận hành luồng duyệt:
<!-- DOCX_P1293 -->
Xác định Phòng ban duyệt: Luồng duyệt bảng công của nhân viên luôn đi theo Primary Department được thiết lập trong thông tin nhân sự.
<!-- DOCX_P1294 -->
Xử lý Nhiều Phó phòng (Multiple DLMs): Nếu phòng ban có nhiều DLM, tất cả các DLM trong phòng ban đó đều bắt buộc phải bấm duyệt mới đủ điều kiện chuyển lên Line Manager.
<!-- DOCX_P1295 -->
Bỏ qua vị trí trống (Vacant Skip): Nếu bất kỳ cấp duyệt nào (Supervisor, DLM) bị trống nhân sự, hệ thống tự động bỏ qua và chuyển đơn thẳng lên cấp quản lý cao hơn tiếp theo.
<!-- DOCX_P1296 -->
Khi Quản lý hoặc HR từ chối/trả về bảng công chuyển về trạng thái Rejected / Draft kèm lý do. Nhân viên chỉnh sửa số liệu và bấm Submit lại → Bảng công bắt buộc phải chạy lại quy trình phê duyệt từ bước đầu tiên.
<!-- DOCX_P1297 -->
Cơ chế Mở lại bảng công (Reopen): Khi bảng công đã bị khóa (Locked), nếu phát sinh sai lệch đặc biệt cần sửa chữa, chỉ có HR Manager mới có thẩm quyền thực hiện Reopen kèm lý do bắt buộc và lưu vết kiểm toán (Audit Log).
<!-- DOCX_P1298 -->
Trạng thái bảng công: Draft → Submitted → In Review (Supervisor/DLM/LM) → LM Approved → Verified / Locked → Reopened.
<!-- DOCX_P1299 -->
## User cases
<!-- DOCX_P1300 -->
20 use case dưới đây quy về một số ít màn hình — nhiều use case dùng chung 1 màn hình, còn các use case hệ thống thì không có màn hình:
<!-- DOCX_TABLE_073 -->
| STT | Tên Use Case | Màn hình / UI hiển thị |
| --- | --- | --- |
| 1 | Xem Bảng chấm công tháng cá nhân | Màn hình danh sách / chi tiết Bảng chấm công. |
| 2 | Kê khai & Chỉnh sửa Bảng chấm công tháng cá nhân | Form Kê khai & Chấm công tháng. |
| 3 | Tự động đồng bộ dữ liệu từ các đơn nguồn đã duyệt | Hệ thống — không có màn hình. |
| 4 | Kiểm tra trùng / conflict trên time slice | Hệ thống — không có màn hình. |
| 5 | Reversal khi đơn bị hủy (tạo bút toán đảo) | Hệ thống — không có màn hình. |
| 6 | Điều chỉnh (Correction) dòng đã post | Form Kê khai & Chấm công tháng (Popup/Grid điều chỉnh). |
| 7 | Submit Bảng chấm công tháng | Form Kê khai & Chấm công tháng (Nút Submit). |
| 8 | Rút Bảng chấm công tháng | Form Kê khai & Chấm công tháng / Màn hình danh sách (Nút Recall). |
| 9 | Phê duyệt / Từ chối Bảng chấm công tháng | Màn hình danh sách duyệt bảng công của Quản lý. |
| 10 | HR Kiểm tra & Xác nhận Bảng chấm công | Màn hình HR Xác nhận & Khóa công toàn công ty. |
| 11 | Mở lại Bảng chấm công đã khóa | Form Pop-up Mở khóa Bảng chấm công. |
| 12 | Cấu hình Bật / Ẩn các dòng loại công | Màn hình Cấu hình Danh mục Dòng công. |
| 13 | Extended Working Day | Form Kê khai & Chấm công tháng (Dòng công `OFF_EXTEND`) / Hệ thống. |
| 14 | Standby | Form Kê khai & Chấm công tháng (Dòng công `STANDBY`) / Hệ thống. |
| 15 | Giờ làm việc theo công ty (HL/HV/đối tác) | Form Kê khai & Chấm công tháng (Nhóm dòng `Business` & `Non-HVJOC`). |
| 16 | Trích xuất Snapshot Bảng công chuyển sang Phân hệ Lương | Hệ thống — không có màn hình. |
| 17 | Xuất Bảng chấm công tháng PDF /Excel | Nút "Export PDF" / "Export Excel" trên màn hình chi tiết. |
| 18 | Gửi email thông báo bảng công | Hệ thống — không có màn hình. |
| 19 | Xem báo cáo tổng hợp chấm công | Màn hình Báo cáo Tổng hợp Chấm công. |
<!-- DOCX_P1301 -->
→ 6 màn hình tổng cộng (Nhân viên 2 · Approver 1 · HR 2) + 1 Pop-up + 6 use case hệ thống nền.
<!-- DOCX_P1302 -->
### Xem Bảng chấm công tháng cá nhân.
<!-- DOCX_P1303 -->
Giải thích: Nhân viên tra cứu và xem chi tiết bảng chấm công cá nhân theo từng tháng trong năm, theo dõi tiến trình phê duyệt và các chỉ số tổng hợp công mà không làm thay đổi dữ liệu (áp dụng cho mọi trạng thái bảng công: Draft, Submitted, In Review, LM Approved, Verified/Locked).
<!-- DOCX_P1304 -->
Mô tả:
<!-- DOCX_P1305 -->
Actor: Nhân viên (xem của mình), Quản lý / HR (xem của nhân viên cấp dưới hoặc toàn công ty theo phân quyền).
<!-- DOCX_P1306 -->
Trigger: Nhân viên mở bảng công của một tháng; Quản lý / HR mở bảng công của nhân viên từ danh sách chờ duyệt hoặc danh sách quản lý.
<!-- DOCX_P1307 -->
Luồng chính:
<!-- DOCX_P1308 -->
Chọn Năm (Year) và Tháng (Month) cần tra cứu (mặc định tháng hiện tại).
<!-- DOCX_P1309 -->
Hệ thống hiển thị danh sách/chi tiết bảng công của nhân viên tương ứng với kỳ chọn.
<!-- DOCX_P1310 -->
Nhân viên xem ma trận lưới 31 ngày (chế độ chỉ đọc — Read-only):
<!-- DOCX_P1311 -->
Các dòng công thường Onshore (HL, HV, Combined, Business Trip, Training).
<!-- DOCX_P1312 -->
Các dòng công Offshore (Ca ngày, Ca đêm, Extended working, Kẹt giàn, Cách ly).
<!-- DOCX_P1313 -->
Các dòng nghỉ phép (Phép năm, Nghỉ bù, Nghỉ ốm, Việc riêng, Nghỉ không lương).
<!-- DOCX_P1314 -->
Dòng làm thêm giờ Overtime ở dưới cùng.
<!-- DOCX_P1315 -->
Xem các panel chỉ số tổng hợp: Tổng giờ làm việc bình thường, Tổng ngày công giàn khoan, Tổng giờ OT, Tổng ngày nghỉ phép.
<!-- DOCX_P1316 -->
Xem lịch sử luồng duyệt (Approval History): Trạng thái hiện tại, cấp đang giữ đơn, ý kiến phê duyệt/từ chối.
<!-- DOCX_P1317 -->
Nếu bảng công đang ở trạng thái cho phép chỉnh sửa (Draft, Rejected, Reopened), hệ thống cung cấp nút chuyển hướng Edit Timesheet để mở sang kê khai & chỉnh sửa bảng chấm công cá nhân.
<!-- DOCX_P1318 -->
Điều kiện sau: Grid hiển thị dữ liệu hiện tại; không thay đổi dữ liệu.
<!-- DOCX_P1319 -->
Ngoại lệ: Tháng đã lock → chỉ xem, không sửa; không có dòng enabled → cảnh báo.
<!-- DOCX_P1320 -->
Fields — Màn hình Tra cứu & Xem Bảng công:
<!-- DOCX_TABLE_074 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Filter Year / Month | Dropdown | Có | Năm và Tháng cần tra cứu bảng công |
| 2 | Employee ID / Name | Text | Hiển thị | Mã nhân viên và Họ tên nhân viên |
| 3 | Primary Department | Text | Hiển thị | Phòng ban chính của nhân viên |
| 4 | Grid Ma trận Chấm công (View Mode) | Data Matrix Grid | Hiển thị | Lưới 31 cột ngày × Danh mục dòng công (Chỉ đọc — Read-only) |
| 5 | Total Normal Hours | Số (Giờ) | Hiển thị | Tổng số giờ làm việc bình thường trong tháng |
| 6 | Total Offshore Days | Số (Ngày) | Hiển thị | Tổng số ngày công làm việc thực tế tại giàn khoan |
| 7 | Total OT Hours | Số (Giờ) | Hiển thị | Tổng số giờ OT đã duyệt trong tháng |
| 8 | Total Leave Days | Số (Ngày) | Hiển thị | Tổng số ngày nghỉ phép các loại |
| 9 | Description | Text | Hiển thị | Loại công. |
<!-- DOCX_P1321 -->
Workflow: Không cần duyệt — Chức năng tra cứu chỉ đọc.
<!-- DOCX_P1322 -->
### Kê khai & Chỉnh sửa Bảng chấm công tháng cá nhân.
<!-- DOCX_P1323 -->
Giải thích: Cung cấp giao diện tương tác cho phép nhân viên kê khai số giờ làm việc thực tế hàng ngày cho các dòng công cho phép nhập tay (HL, HV, Đối tác, Giàn khoan) và lưu tạm bản nháp.
<!-- DOCX_P1324 -->
Mô tả:
<!-- DOCX_P1325 -->
Actor: Nhân viên (Employee/Staff).
<!-- DOCX_P1326 -->
Trigger: Nhân viên cần khai báo giờ cho một dòng không auto-post (VD: normal working của một ngày).
<!-- DOCX_P1327 -->
Điều kiện trước: Bảng công của tháng đang ở trạng thái cho phép chỉnh sửa: Draft, Rejected hoặc Reopened (Bảng công đã Submitted, LM Approved hoặc Locked không được phép mở màn hình này).
<!-- DOCX_P1328 -->
Luồng chính:
<!-- DOCX_P1329 -->
Mở màn hình Kê khai & Chấm công tháng.
<!-- DOCX_P1330 -->
Hệ thống tải dữ liệu đã tự động đồng bộ (Auto-post) từ các đơn nguồn đã duyệt: Nghỉ phép (M04.01), OT (M04.02), Công tác (M04.03, M04.04), Đào tạo (M04.05, M04.06). Các ô này được khóa bảo vệ (Read-only), nhân viên không thể sửa tay trực tiếp.
<!-- DOCX_P1331 -->
Nhân viên nhập số giờ làm việc thực tế cho các ô thuộc dòng cho phép nhập tay:
<!-- DOCX_P1332 -->
Giờ Onshore: Nhập giờ làm việc phân bổ cho Hoang Long (NORM_HL), Hoan Vu (NORM_HV), Dự án chung (NORM_COMB), hoặc Đối tác (CHG_PVEP, CHG_SOCO, CHG_PTTEP), Giờ Outing.
<!-- DOCX_P1333 -->
Giờ Offshore: Nhập giờ Ca ngày (OFF_DAY), Ca đêm (OFF_NIGHT), Kéo dài (OFF_EXTEND), Kẹt giàn (OFF_STRAND), Cách ly (OFF_QUARAN).
<!-- DOCX_P1334 -->
Hệ thống kiểm tra ràng buộc tức thời (Real-time Validation):
<!-- DOCX_P1335 -->
Cảnh báo nếu tổng giờ làm việc thường trong ngày của Onshore vượt quá 8 giờ/ngày.
<!-- DOCX_P1336 -->
Cảnh báo nếu tổng giờ làm việc Offshore vượt quá 12 giờ/ngày.
<!-- DOCX_P1337 -->
Hệ thống tự động tính toán lại các ô Tổng cộng hàng dọc (từng ngày) và Tổng cộng hàng ngang (từng loại công).
<!-- DOCX_P1338 -->
Nhân viên bấm Save Draft để lưu dữ liệu tạm thời (chưa gửi duyệt) hoặc bấm Submit để nộp bảng công.
<!-- DOCX_P1339 -->
Điều kiện sau: Dữ liệu bảng công được lưu ở trạng thái Draft.
<!-- DOCX_P1340 -->
Ngoại lệ: Vi phạm giới hạn giờ tối đa trong ngày → Hệ thống đánh dấu ô màu đỏ và hiển thị thông báo lỗi.
<!-- DOCX_P1341 -->
Ghi chú — cần khách hàng xác nhận: đơn vị nhập giờ nhỏ nhất (giả định 0,5h), và ý nghĩa chính xác của "cuối tuần/alternative day-off/public holiday là optional" (bỏ trống được hay vẫn phải phân loại).
<!-- DOCX_P1342 -->
Fields — Form Kê khai Bảng chấm công tháng:
<!-- DOCX_TABLE_075 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Target Month / Year | Dropdown | Có | Tháng và Năm kê khai bảng công |
| 2 | Employee Info Header | Text | Hiển thị | Mã NV, Họ tên, Primary Dept, Phân loại nhân viên (Onshore/Offshore) |
| 3 | Grid Ma trận Chấm công (Edit Mode) | Editable Matrix Grid | Có | Lưới 31 cột ngày × Danh mục dòng công cho phép nhập (Xem chi tiết bảng phân loại dòng ở Mục 8.6) |
| 4 | -- Autofill Cells | Numeric Cells | Khóa (Read-only) | Các ô tự động đồng bộ từ đơn Nghỉ phép, OT, Công tác, Đào tạo (Không sửa tay) |
| 5 | -- Manual Input Cells | Numeric Textbox | Có thể sửa | Các ô cho phép nhập số giờ (Bước nhảy 0.5h hoặc 1h; Onshore max 8h/ngày, Offshore max 12h/ngày) |
| 6 | -- Daily Total Calculation Row | Numeric Row | Tự tính | Dòng tính tổng số giờ của tất cả các loại công trong từng ngày |
| 7 | Total Working Hours | Số (Giờ) | Tự tính | Tổng số giờ làm việc trong tháng |
| 8 | Total Offshore Days | Số (Ngày) | Tự tính | Tổng số ngày công làm việc tại giàn khoan |
| 9 | Total OT Hours | Số (Giờ) | Tự tính | Tổng số giờ làm thêm OT đã duyệt |
| 10 | Employee Notes | Textarea (500) | Tùy chọn | Ghi chú / Giải trình của nhân viên gửi cấp quản lý |
<!-- DOCX_P1343 -->
Workflow: Không cần duyệt — lưu Draft hoặc nộp qua tự động đồng bộ dữ liệu.
<!-- DOCX_P1344 -->
Ràng buộc chính: Tổng giờ làm việc thường Onshore ≤ 8h/ngày; Offshore ≤ 12h/ngày; ô tự động đồng bộ bị khóa không cho sửa trực tiếp; không ghi trùng lịch trên cùng time slice.
<!-- DOCX_P1345 -->
### Tự động đồng bộ dữ liệu từ các đơn nguồn đã duyệt.
<!-- DOCX_P1346 -->
Giải thích: Hệ thống tự động trích xuất các đơn Nghỉ phép, OT, Công tác, Đào tạo đã đạt trạng thái Approved (hoặc HR Reviewed) ở cấp cao nhất để điền chính xác số giờ/ngày vào bảng công của nhân viên.
<!-- DOCX_P1347 -->
Mô tả:
<!-- DOCX_P1348 -->
Actor: Hệ thống (Tự động).
<!-- DOCX_P1349 -->
Trigger: Khi có một đơn từ bất kỳ thuộc M04.01–M04.06 (Leave/OT/Travel/Training) được Final Approve hoặc khi nhân viên mở bảng công tháng.
<!-- DOCX_P1350 -->
Luồng chính:
<!-- DOCX_P1351 -->
Hệ thống quét tất cả các sự kiện đơn từ đã duyệt thuộc về nhân viên trong tháng:
<!-- DOCX_P1352 -->
Nghỉ phép (M04.01): Lấy số giờ (4h/8h) và map chính xác vào các dòng: Phép năm (Annual Leave), Nghỉ ốm (Sick Leave), Nghỉ bù (Compensation Leave), Việc riêng (Compassionate Leave), Nghỉ không lương (Unpaid Leave), Nghỉ chế độ BHXH.
<!-- DOCX_P1353 -->
Làm thêm giờ (M04.02): Lấy số giờ OT đã duyệt ghi vào dòng Overtime dưới đáy bảng công.
<!-- DOCX_P1354 -->
Công tác (M04.03, M04.04): Lấy các ngày công tác ghi vào dòng Business Trip (Onshore) hoặc Offshore Hours (Offshore) tương ứng với Cost Owner (HL/HV).
<!-- DOCX_P1355 -->
Đào tạo (M04.05, M04.06): Lấy các ngày đào tạo ghi vào dòng Training Hours.
<!-- DOCX_P1356 -->
Ghi nhận mã định danh nguồn (Source Reference ID) cho từng ô công để phục vụ truy vết và chống ghi trùng.
<!-- DOCX_P1357 -->
Khóa ô dữ liệu (Read-only) trên màn hình bảng công để ngăn chặn việc chỉnh sửa thủ công.
<!-- DOCX_P1358 -->
Ngoại lệ: Sự kiện trùng → bỏ qua (idempotent); tháng đã lock → không post trực tiếp, chuyển correction; đơn nguồn bị hủy sau khi post → reversal.
<!-- DOCX_P1359 -->
Ghi chú — cần khách hàng xác nhận: dữ liệu auto-post có được sửa trực tiếp trên bảng công không (đề xuất: KHÔNG — sửa tại nguồn hoặc qua correction), và khi sửa nguồn sau khi đã post thì xử lý truy thu thế nào.
<!-- DOCX_P1360 -->
Workflow: Tự động.
<!-- DOCX_P1361 -->
Ràng buộc chính: mỗi source post 1 lần; mọi bản ghi truy vết được về đơn nguồn.
<!-- DOCX_P1362 -->
### Kiểm tra trùng / conflict trên time slice
<!-- DOCX_P1363 -->
Giải thích: Cùng một khung giờ không được trùng 2 loại công (VD: vừa nghỉ phép vừa công tác); các dòng loại trừ lẫn nhau được validate.
<!-- DOCX_P1364 -->
Mô tả
<!-- DOCX_P1365 -->
Actor: Hệ thống
<!-- DOCX_P1366 -->
Trigger: Một sự kiện auto-post hoặc nhập tay chạm vào time slice có thể đã có dòng khác.
<!-- DOCX_P1367 -->
Điều kiện trước: Danh mục dòng công định nghĩa quy tắc loại trừ.
<!-- DOCX_P1368 -->
Luồng chính:
<!-- DOCX_P1369 -->
Hệ thống kiểm tra ngày/khung giờ đích với các bản ghi hiện có (auto-post + nhập tay).
<!-- DOCX_P1370 -->
Nếu trùng lẫn → áp hành vi theo cấu hình: cảnh báo (lưu kèm cờ) hoặc chặn (từ chối bản ghi).
<!-- DOCX_P1371 -->
Conflict được ghi vào audit trail.
<!-- DOCX_P1372 -->
Điều kiện sau: Bản ghi được chấp nhận (kèm cảnh báo) hoặc bị từ chối kèm thông báo.
<!-- DOCX_P1373 -->
Ngoại lệ: Thứ tự ưu tiên khi 2 nguồn approved trùng nhau — xem note đỏ.
<!-- DOCX_P1374 -->
Ghi chú — cần khách hàng xác nhận: thứ tự ưu tiên dữ liệu (source precedence) khi 2 nguồn trùng, và hành vi cảnh báo vs. chặn.
<!-- DOCX_P1375 -->
Workflow: Tự động.
<!-- DOCX_P1376 -->
Ràng buộc chính: không ghi trùng lịch trên cùng time slice.
<!-- DOCX_P1377 -->
### Reversal khi đơn bị hủy (tạo bút toán đảo)
<!-- DOCX_P1378 -->
Giải thích: Khi đơn nguồn bị cancel/reversal sau khi đã post, hệ thống tạo bút toán đảo trên bảng công — không xóa dấu vết.
<!-- DOCX_P1379 -->
Mô tả
<!-- DOCX_P1380 -->
Actor: Hệ thống
<!-- DOCX_P1381 -->
Trigger: Sự kiện cancel/reversal từ sub-module nguồn (M04.01–06) sau khi dữ liệu đã post.
<!-- DOCX_P1382 -->
Điều kiện trước: Bản ghi nguồn tồn tại trên bảng công.
<!-- DOCX_P1383 -->
Luồng chính:
<!-- DOCX_P1384 -->
Hệ thống nhận sự kiện reversal kèm tham chiếu nguồn.
<!-- DOCX_P1385 -->
Xác định bản ghi đã post và tạo bút toán đảo trên cùng dòng/ngày.
<!-- DOCX_P1386 -->
Ghi audit và tính lại tổng.
<!-- DOCX_P1387 -->
Điều kiện sau: Hiệu ứng ròng bằng 0; bản ghi gốc và bút toán đảo đều giữ trong lịch sử.
<!-- DOCX_P1388 -->
Ngoại lệ: Kỳ đã lock → reversal chuyển correction hoặc xử lý kỳ sau — xem note đỏ.
<!-- DOCX_P1389 -->
Workflow: Tự động.
<!-- DOCX_P1390 -->
Ràng buộc chính: Bút toán đảo hiển thị trong audit trail.
<!-- DOCX_P1391 -->
### Điều chỉnh (Correction) dòng đã post
<!-- DOCX_P1392 -->
Giải thích: Để sửa dữ liệu đã post (sai nguồn, sai giờ), nhân viên/HR không sửa trực tiếp — tạo correction entry có duyệt.
<!-- DOCX_P1393 -->
Mô tả
<!-- DOCX_P1394 -->
Actor: Nhân viên (đề xuất) / HR (bắt buộc sau lock)
<!-- DOCX_P1395 -->
Trigger: Dữ liệu đã post bị sai (sai giờ, sai dòng, nguồn được sửa).
<!-- DOCX_P1396 -->
Điều kiện trước: Bản ghi cần sửa tồn tại; quyền correction của người thao tác được cấu hình.
<!-- DOCX_P1397 -->
Luồng chính:
<!-- DOCX_P1398 -->
Chọn dòng đã post → "Đề xuất điều chỉnh".
<!-- DOCX_P1399 -->
Nhập giá trị mới + lý do.
<!-- DOCX_P1400 -->
Hệ thống validate thay đổi (conflict, hạn mức).
<!-- DOCX_P1401 -->
Nộp duyệt theo workflow cấu hình (LM/HR tùy giai đoạn).
<!-- DOCX_P1402 -->
Khi duyệt, hệ thống ghi adjustment entry; bản gốc giữ nguyên.
<!-- DOCX_P1403 -->
Điều kiện sau: Correction được áp dụng; bản gốc và bản điều chỉnh cùng nằm trong lịch sử.
<!-- DOCX_P1404 -->
Ngoại lệ: Sau payroll lock → correction thanh toán ở kỳ sau/off-cycle (xem note đỏ); correction bị từ chối → giữ dữ liệu gốc.
<!-- DOCX_P1405 -->
Fields — form correction: Dòng, Ngày, Giá trị cũ (read-only), Giá trị mới, Lý do, Trạng thái duyệt.
<!-- DOCX_P1406 -->
Ghi chú — cần khách hàng xác nhận: ai được phép correction (staff/HR), workflow duyệt correction, và điều chỉnh sau payroll lock được thanh toán ở kỳ nào.
<!-- DOCX_P1407 -->
Workflow: Duyệt theo giai đoạn correction — xem note đỏ.
<!-- DOCX_P1408 -->
Ràng buộc chính: bản ghi gốc không bao giờ bị ghi đè.
<!-- DOCX_P1409 -->
### Submit Bảng chấm công tháng.
<!-- DOCX_P1410 -->
Giải thích: Nhân viên kiểm tra tính hợp lệ toàn diện của bảng công và nộp vào quy trình phê duyệt.
<!-- DOCX_P1411 -->
Mô tả:
<!-- DOCX_P1412 -->
Actor: Nhân viên.
<!-- DOCX_P1413 -->
Trigger: Nhân viên hoàn tất nhập/kiểm tra bảng công và muốn nộp.
<!-- DOCX_P1414 -->
Điều kiện trước: Tháng đang mở; dòng bắt buộc đủ; không còn conflict; chưa quá hạn nộp (hoặc cho phép nộp muộn theo cấu hình).
<!-- DOCX_P1415 -->
Luồng chính:
<!-- DOCX_P1416 -->
Nhân viên mở bảng công tháng đã hoàn thiện số liệu → Bấm nút Submit.
<!-- DOCX_P1417 -->
Hệ thống thực hiện kiểm tra các điều kiện hợp lệ (Validation Rules):
<!-- DOCX_P1418 -->
Kiểm tra tổng giờ làm việc từng ngày (không vượt 8h/ngày thường Onshore; không vượt 12h/ngày Offshore).
<!-- DOCX_P1419 -->
Kiểm tra không trùng lặp lịch giữa các loại công xung đột.
<!-- DOCX_P1420 -->
Kiểm tra trần giờ làm thêm OT trong tháng (không vượt quá 40 giờ/tháng).
<!-- DOCX_P1421 -->
Bảng chấm công tháng (kể cả có giờ Onshore hay Offshore) đều đi thống nhất theo Generic To Line Manager Approval Workflow (Nhân viên → Supervisor nếu có → DLM nếu có → Line Manager duyệt → HR Verify & Lock).
<!-- DOCX_P1422 -->
Điều kiện sau: Bảng công chuyển read-only với nhân viên.
<!-- DOCX_P1423 -->
Ngoại lệ: Dữ liệu vi phạm ràng buộc (vượt giờ, thiếu công) → Hệ thống chặn submit và hiển thị danh sách lỗi chi tiết.
<!-- DOCX_P1424 -->
Ghi chú — cần khách hàng xác nhận: hạn nộp, nhắc hạn, xử lý nộp muộn (chặn hay nộp kèm lý do), và có được submit trước khi tháng kết thúc không.
<!-- DOCX_P1425 -->
Workflow: Vào chuỗi phê duyệt.
<!-- DOCX_P1426 -->
Ràng buộc chính: hợp lệ và không conflict trước khi nộp.
<!-- DOCX_P1427 -->
### Rút Bảng chấm công tháng.
<!-- DOCX_P1428 -->
Giải thích: Nhân viên chủ động rút lại bảng công đã nộp để chỉnh sửa lại số liệu khi bảng công chưa được Line Manager duyệt.
<!-- DOCX_P1429 -->
Mô tả:
<!-- DOCX_P1430 -->
Actor: Nhân viên.
<!-- DOCX_P1431 -->
Trigger: Nhân viên phát hiện sai sót sau khi nộp và trước final approval.
<!-- DOCX_P1432 -->
Điều kiện trước: Bảng công đang ở trạng thái Submitted, các cấp duyệt (Approvers) đã tham gia, hoặc In Review (chưa đạt LM Approved và chưa Locked).
<!-- DOCX_P1433 -->
Luồng chính:
<!-- DOCX_P1434 -->
Nhân viên mở bảng công đã nộp và bấm Recall.
<!-- DOCX_P1435 -->
Hệ thống yêu cầu nhập lý do rút.
<!-- DOCX_P1436 -->
Bảng công về trạng thái Draft; nhân viên sửa và nộp lại.
<!-- DOCX_P1437 -->
Email thông báo cho các approver đã tham gia.
<!-- DOCX_P1438 -->
Điều kiện sau: Trạng thái = Draft; dữ liệu sửa lại được.
<!-- DOCX_P1439 -->
Ngoại lệ: Đã final approve → không rút được; phải dùng correction
<!-- DOCX_P1440 -->
Workflow: Không cần duyệt — có hiệu lực ngay.
<!-- DOCX_P1441 -->
### Phê duyệt / Từ chối Bảng chấm công tháng.
<!-- DOCX_P1442 -->
Giải thích: Các cấp quản lý trực tiếp rà soát và phê duyệt bảng chấm công tháng của nhân viên cấp dưới theo chuỗi To Line Manager.
<!-- DOCX_P1443 -->
Mô tả:
<!-- DOCX_P1444 -->
Actor: Supervisor → DLMs → Line Manager (hoặc DGM/GM đối với cấp quản lý).
<!-- DOCX_P1445 -->
Trigger: Email thông báo hoặc danh sách chờ duyệt hiển thị bảng công.
<!-- DOCX_P1446 -->
Điều kiện trước: Bảng công ở trạng thái Submitted (và Certified nếu có giờ offshore).
<!-- DOCX_P1447 -->
Luồng chính:
<!-- DOCX_P1448 -->
Quản lý mở màn hình danh sách chờ duyệt chấm công (TS_Approve_Timesheet).
<!-- DOCX_P1449 -->
Nếu đồng ý → Bấm Approve → Đơn chuyển lên cấp duyệt tiếp theo; tại cấp Trưởng phòng (LM), đơn chuyển sang trạng thái LM Approved và gửi sang phòng HR.
<!-- DOCX_P1450 -->
Nếu không đồng ý → Bấm Reject → Bắt buộc nhập lý do từ chối → Bảng công chuyển về Rejected tại nhân viên.
<!-- DOCX_P1451 -->
Điều kiện sau: Final Approve → trạng thái Approved → chuyển HR verify; Reject → Returned kèm lý do.
<!-- DOCX_P1452 -->
Ngoại lệ: Phòng có nhiều DLM → Tất cả DLM đều phải bấm Approve. Cấp duyệt bị trống → Tự động nhảy cấp.
<!-- DOCX_P1453 -->
Fields — Màn hình Quản lý Duyệt Bảng chấm công:
<!-- DOCX_TABLE_076 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Filter Month / Year | Dropdown | Có | Tháng và Năm kỳ công cần duyệt |
| 2 | Filter Department | Dropdown | Tùy chọn | Lọc theo phòng ban |
| 3 | Filter Status | Dropdown | Tùy chọn | Submitted, In Review, LM Approved, Rejected |
| 4 | Grid Danh sách Chờ duyệt | Data Grid | Hiển thị | Danh sách nhân viên cấp dưới chờ duyệt |
| 5 | -- Select Checkbox | Checkbox | Tùy chọn | Chọn nhiều bảng công để duyệt hàng loạt |
| 6 | -- Employee ID / Name | Reference | Hiển thị | Mã NV và Họ tên (link mở bảng công chi tiết) |
| 7 | -- Normal Work Hours | Số (Giờ) | Hiển thị | Tổng giờ làm việc bình thường |
| 8 | -- Offshore Hours / Days | Số | Hiển thị | Tổng giờ và ngày làm việc Offshore |
| 9 | -- OT Hours | Số (Giờ) | Hiển thị | Tổng giờ làm thêm OT |
| 10 | -- Leave Hours | Số (Giờ) | Hiển thị | Tổng giờ nghỉ phép |
| 11 | -- Approval Status | Enum | Hiển thị | Trạng thái phê duyệt hiện tại |
| 12 | Rejection Comment | Textarea | Có khi Reject | Lý do từ chối phê duyệt |
<!-- DOCX_P1454 -->
Workflow: Chuỗi To Line Manager (Mục 8.4).
<!-- DOCX_P1455 -->
Ràng buộc chính: toàn bộ bảng công được duyệt hoặc từ chối cùng lúc.
<!-- DOCX_P1456 -->
### HR Kiểm tra & Xác nhận Bảng chấm công.
<!-- DOCX_P1457 -->
Giải thích: Cán bộ HR rà soát bảng chấm công của toàn bộ nhân viên trong công ty sau khi Line Manager đã duyệt, bấm Xác nhận (Verify) để niêm phong/khóa bảng công và chuyển sang tính lương.
<!-- DOCX_P1458 -->
Mô tả:
<!-- DOCX_P1459 -->
Actor: HR Administrator / HR Manager.
<!-- DOCX_P1460 -->
Trigger: Bảng công đạt trạng thái Approved.
<!-- DOCX_P1461 -->
Điều kiện trước: Bảng công đã final approve.
<!-- DOCX_P1462 -->
Luồng chính:
<!-- DOCX_P1463 -->
HR mở màn hình HR Verify Timesheet.
<!-- DOCX_P1464 -->
Hệ thống hiển thị danh sách bảng công toàn công ty đã đạt trạng thái LM Approved.
<!-- DOCX_P1465 -->
HR thực hiện đối soát tổng thể: số nhân viên đã nộp/chưa nộp, tổng giờ công chuẩn, tổng giờ OT, đối chiếu với danh sách nghỉ phép/chế độ BHXH.
<!-- DOCX_P1466 -->
Nếu dữ liệu chính xác → HR bấm nút Verify & Lock Timesheet (hỗ trợ Verify theo phòng ban hoặc toàn công ty) → Trạng thái chuyển thành Verified / Locked.
<!-- DOCX_P1467 -->
Hệ thống tự động đóng băng bảng công và kích hoạt UC-TMS-10 để kết xuất Snapshot sang Phân hệ Lương (M05).
<!-- DOCX_P1468 -->
Nếu phát hiện sai sót → HR bấm Reject / Return to Staff kèm lý do chi tiết để nhân viên làm lại.
<!-- DOCX_P1469 -->
Điều kiện sau: Bảng công đã xác nhận được đưa vào cutoff; tổng chốt.
<!-- DOCX_P1470 -->
Ngoại lệ: Sai lệch — cách xử lý cần xác nhận.
<!-- DOCX_P1471 -->
Ghi chú — cần khách hàng xác nhận: HR có được trả về bảng công sau final approval không, và xử lý sai lệch thế nào.
<!-- DOCX_P1472 -->
Fields — Màn hình HR Xác nhận & Khóa công:
<!-- DOCX_TABLE_077 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Company | Dropdown | Có | Hoang Long JOC / Hoan Vu JOC / HLHV |
| 2 | Month / Year | Dropdown | Có | Tháng/Năm kỳ công đối soát |
| 3 | Department | Multi-Select | Tùy chọn | Chọn một hoặc nhiều phòng ban |
| 4 | Verification Status | Dropdown | Tùy chọn | Pending HR Verify, Verified/Locked, All |
| 5 | Summary Dashboard Panel | KPI Cards | Hiển thị | Tổng nhân sự; Đã nộp; Chưa nộp; Đã duyệt LM; Đã Verified |
| 6 | Grid Bảng công Toàn công ty | Data Grid | Hiển thị | Chi tiết bảng công từng nhân sự |
| 7 | -- Select Checkbox | Checkbox | Tùy chọn | Chọn để Verify hàng loạt |
| 8 | -- Employee ID / Name | Reference | Hiển thị | Mã NV và Họ tên |
| 9 | -- Department / Position | Text | Hiển thị | Phòng ban và Chức vụ |
| 10 | -- Standard Working Days | Số (Ngày) | Hiển thị | Ngày công chuẩn của tháng (Mặc định 22 ngày) |
| 11 | -- Actual Worked Days | Số (Ngày) | Hiển thị | Ngày làm việc thực tế |
| 12 | -- Offshore Days | Số (Ngày) | Hiển thị | Ngày công Offshore |
| 13 | -- Total OT Hours | Số (Giờ) | Hiển thị | Tổng giờ OT |
| 14 | -- Unpaid / Sick Leave Days | Số (Ngày) | Hiển thị | Số ngày nghỉ không lương / ốm đau BHXH |
| 15 | -- Line Manager Approved Date | DateTime | Hiển thị | Thời điểm Line Manager phê duyệt |
| 16 | HR Action Buttons | Buttons | Thao tác | Nút Verify & Lock / Nút Return to Staff / Nút Send Reminder |
<!-- DOCX_P1473 -->
Workflow: Bước kiểm soát cuối cùng trước Phân hệ Lương (Mục 8.4).
<!-- DOCX_P1474 -->
Ràng buộc chính: chỉ bảng công đã xác nhận mới được chốt kỳ.
<!-- DOCX_P1475 -->
### Mở lại Bảng chấm công đã khóa.
<!-- DOCX_P1476 -->
Giải thích: Cho phép HR Manager mở khóa một bảng chấm công đã ở trạng thái Locked khi có yêu cầu điều chỉnh đặc biệt được phê duyệt.
<!-- DOCX_P1477 -->
Mô tả:
<!-- DOCX_P1478 -->
Actor: HR Manager.
<!-- DOCX_P1479 -->
Trigger: Phát sinh sai sót số liệu sau khi bảng công đã bị khóa hoặc có quyết định điều chỉnh công tác/nghỉ phép hồi tố.
<!-- DOCX_P1480 -->
Điều kiện trước: Với cutoff: bảng công đã verify của tháng sẵn sàng. Với reopen: người thao tác có quyền HR Manager.
<!-- DOCX_P1481 -->
Luồng chính:
<!-- DOCX_P1482 -->
HR Manager tìm kiếm bảng công đã khóa (Locked) → Bấm nút Reopen Timesheet.
<!-- DOCX_P1483 -->
Hệ thống hiển thị Pop-up yêu cầu xác nhận.
<!-- DOCX_P1484 -->
Bắt buộc nhập Lý do mở lại (Reopen Reason) và đính kèm văn bản phê duyệt điều chỉnh (nếu có).
<!-- DOCX_P1485 -->
Hệ thống chuyển trạng thái bảng công từ Locked về Reopened / Draft.
<!-- DOCX_P1486 -->
Ghi nhận toàn bộ thông tin người mở, thời gian, lý do vào Nhật ký kiểm toán (Audit Trail) và gửi email thông báo cho Nhân viên, Line Manager và bộ phận Tính lương.
<!-- DOCX_P1487 -->
Sau khi chỉnh sửa, bảng công phải thực hiện quy trình nộp và duyệt lại từ đầu.
<!-- DOCX_P1488 -->
Điều kiện sau: Trạng thái kỳ thay đổi theo state machine (3.5.23); mọi chuyển tiếp được audit.
<!-- DOCX_P1489 -->
Ngoại lệ: Reopen không đủ quyền → chặn; reopen sau khi lương đã chốt → delta xử lý kỳ sau (3.5.25).
<!-- DOCX_P1490 -->
Ghi chú — cần khách hàng xác nhận: ai sở hữu cutoff/reopen, snapshot version nào chuyển cho lương, và correction sau khi lương tiêu thụ được thanh toán ở kỳ nào.
<!-- DOCX_P1491 -->
Fields — Pop-up Mở khóa Bảng chấm công:
<!-- DOCX_TABLE_078 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Employee ID / Name | Text | Hiển thị | Thông tin nhân viên được mở khóa |
| 2 | Month / Year | Text | Hiển thị | Kỳ công được mở khóa |
| 3 | Reopen Reason | Textarea (500) | Có | Lý do mở khóa bảng công [TBD: Q-TMS-028 - Cần confirm cấp phê duyệt bổ sung cho việc Reopen] |
| 4 | Supporting Document | File Upload | Tùy chọn | Văn bản / Email phê duyệt điều chỉnh hồi tố |
| 5 | Notify Payroll Flag | Checkbox | Có (Mặc định tick) | Tự động gửi cảnh báo hủy Snapshot sang Phân hệ Lương |
<!-- DOCX_P1492 -->
Workflow: Phê duyệt Reopen bởi HR Manager.
<!-- DOCX_P1493 -->
Ràng buộc chính: lock không thể mở nếu không qua reopen có audit.
<!-- DOCX_P1494 -->
### Cấu hình Bật / Ẩn các dòng loại công.
<!-- DOCX_P1495 -->
Giải thích: Cho phép cán bộ HR quản lý danh mục các dòng công trên hệ thống, bật/tắt (ẩn/hiện) các dòng loại công áp dụng cho từng nhân viên, nhóm đối tượng hoặc phòng ban.
<!-- DOCX_P1496 -->
Mô tả:
<!-- DOCX_P1497 -->
Actor: HR Administrator.
<!-- DOCX_P1498 -->
Trigger: Nhân viên mới vào, nhóm thay đổi, hoặc cần dùng dòng mới.
<!-- DOCX_P1499 -->
Điều kiện trước: Danh mục dòng tồn tại; quyền HR Administrator.
<!-- DOCX_P1500 -->
Luồng chính:
<!-- DOCX_P1501 -->
HR mở màn hình Timesheet Row Configuration.
<!-- DOCX_P1502 -->
Chọn đối tượng áp dụng: Toàn công ty, Theo Phòng ban, hoặc Theo Nhóm nhân sự (Onshore Staff / Offshore Staff / Secondee / Direct Hire).
<!-- DOCX_P1503 -->
Hệ thống hiển thị danh sách toàn bộ các dòng loại công có sẵn trong Master Catalog.
<!-- DOCX_P1504 -->
HR tick chọn Enable (Hiện) hoặc bỏ chọn Disable (Ẩn) các dòng loại công tương ứng.
<!-- DOCX_P1505 -->
Bấm Save Configuration → Hệ thống cập nhật giao diện bảng chấm công của nhân viên theo đúng cấu hình mới.
<!-- DOCX_P1506 -->
Điều kiện sau: Grid của nhân viên chỉ hiển thị dòng enabled (3.5.1).
<!-- DOCX_P1507 -->
Ngoại lệ: Thay đổi giữa kỳ — hiệu lực hồi tố cần xác nhận.
<!-- DOCX_P1508 -->
Ghi chú — cần khách hàng xác nhận: dòng mặc định bật theo loại nhân sự, và thay đổi giữa kỳ có áp hồi tố không.
<!-- DOCX_P1509 -->
Fields — Màn hình Cấu hình Danh mục Dòng công
<!-- DOCX_TABLE_079 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Target Scope | Dropdown | Có | All Company / By Department / By Employee Category |
| 2 | Target Value | Dropdown | Theo Scope | Chọn phòng ban hoặc nhóm nhân sự cụ thể |
| 3 | Grid Danh mục Dòng công | Data Grid | Có | Bảng danh mục chi tiết các dòng |
| 4 | -- Row Code / Name | Text | Hiển thị | Mã và Tên dòng công (VD: NORMAL_HL, OFFSHORE_NIGHT...) |
| 5 | -- Category Group | Text | Hiển thị | Nhóm: Business, Non-HVJOC, Others, Overtime |
| 6 | -- Is Visible / Enabled | Toggle | Có | Bật = Hiển thị trên Form; Tắt = Ẩn khỏi Form nhân viên |
| 7 | -- Is Autofill Only | Checkbox | Hiển thị | Đánh dấu dòng chỉ nhận dữ liệu tự động từ đơn từ, không cho gõ tay |
| 8 | -- Max Daily Hours Cap | Số (Giờ) | Có | Giới hạn giờ tối đa cho phép nhập trong ngày (8h/12h/24h) |
<!-- DOCX_P1510 -->
Workflow: Không cần duyệt (Cấu hình Quản trị).
<!-- DOCX_P1511 -->
Ràng buộc chính: dòng bị tắt ẩn khỏi nhập mới nhưng giữ lịch sử dữ liệu.
<!-- DOCX_P1512 -->
### Extended Working Day
<!-- DOCX_P1513 -->
Giải thích: Từ ngày thứ 29 làm việc liên tục offshore, dòng Extended Working được tính (hệ số 2.0 theo bảng hệ số OT).
<!-- DOCX_P1514 -->
Mô tả
<!-- DOCX_P1515 -->
Actor: Hệ thống
<!-- DOCX_P1516 -->
Trigger: Nhân viên đạt ngày thứ 29 làm việc liên tục offshore.
<!-- DOCX_P1517 -->
Điều kiện trước: Roster/ngày làm offshore được ghi nhận; cấu hình lịch tồn tại (3.5.14).
<!-- DOCX_P1518 -->
Luồng chính:
<!-- DOCX_P1519 -->
Hệ thống đếm số ngày làm việc liên tục offshore.
<!-- DOCX_P1520 -->
Từ ngày 29, ngày được phân loại Extended Working.
<!-- DOCX_P1521 -->
Giờ được validate theo chuẩn 12h offshore; hệ số OT áp theo bảng hệ số.
<!-- DOCX_P1522 -->
Điều kiện sau: Dòng Extended Working được điền và hiển thị trong grid.
<!-- DOCX_P1523 -->
Ngoại lệ: Cách đếm (ngày lịch hay ngày làm) — xem note đỏ.
<!-- DOCX_P1524 -->
Ghi chú — cần khách hàng xác nhận: cách đếm 29 ngày (ngày lịch hay ngày làm việc).
<!-- DOCX_P1525 -->
Workflow: Tự động.
<!-- DOCX_P1526 -->
Ràng buộc chính: đếm liên tục theo đợt offshore; về bờ reset bộ đếm.
<!-- DOCX_P1527 -->
### Standby
<!-- DOCX_P1528 -->
Giải thích: Ngày chờ chuyến ra giàn bị hoãn tại cảng/sân bay (1–2 ngày) được auto-post từ Travel Request vào dòng Others/Standby trên bảng công.
<!-- DOCX_P1529 -->
Mô tả
<!-- DOCX_P1530 -->
Actor: Hệ thống (auto-post từ M04.03/04) / Manager nhập tay — xem note đỏ
<!-- DOCX_P1531 -->
Trigger: Đơn công tác ghi nhận khoảng chờ do chuyến bị hoãn (theo xử lý Standby của M04.03).
<!-- DOCX_P1532 -->
Điều kiện trước: Khoảng chờ được xác nhận trên đơn công tác.
<!-- DOCX_P1533 -->
Luồng chính:
<!-- DOCX_P1534 -->
Hệ thống nhận khoảng chờ từ sub-module công tác.
<!-- DOCX_P1535 -->
Post ngày chờ vào dòng Others/Standby của bảng công.
<!-- DOCX_P1536 -->
Tính lại tổng; mức phụ cấp áp theo cấu hình.
<!-- DOCX_P1537 -->
Điều kiện sau: Ngày Standby hiển thị trên bảng công và được tính phụ cấp.
<!-- DOCX_P1538 -->
Ngoại lệ: Nhập tay bởi Manager khi thiếu đơn nguồn — cần xác nhận.
<!-- DOCX_P1539 -->
Ghi chú — cần khách hàng xác nhận: mức phụ cấp standby và quyền nhập tay.
<!-- DOCX_P1540 -->
Workflow: Tự động (có nhập tay dự phòng).
<!-- DOCX_P1541 -->
Ràng buộc chính: ngày standby không phải ngày làm việc chuẩn; chỉ hưởng phụ cấp theo cấu hình.
<!-- DOCX_P1542 -->
### Giờ làm việc theo công ty (HL/HV/đối tác)
<!-- DOCX_P1543 -->
Giải thích: Xác định giờ làm việc theo công ty (HL, HV, đối tác khác) theo employer/location/project/cost center; một ngày có thể split nhiều công ty.
<!-- DOCX_P1544 -->
Mô tả
<!-- DOCX_P1545 -->
Actor: HR Administrator (cấu hình) / Hệ thống (split)
<!-- DOCX_P1546 -->
Trigger: Nhân viên làm việc cho nhiều công ty/đối tác trong kỳ, hoặc mapping công ty thay đổi.
<!-- DOCX_P1547 -->
Điều kiện trước: Mapping công ty được cấu hình.
<!-- DOCX_P1548 -->
Luồng chính:
<!-- DOCX_P1549 -->
HR định nghĩa mapping (employer/location/project → công ty).
<!-- DOCX_P1550 -->
Khi nhập, hệ thống tách giờ của ngày theo công ty.
<!-- DOCX_P1551 -->
Grid hiển thị dòng theo công ty; tổng tính theo công ty.
<!-- DOCX_P1552 -->
Điều kiện sau: Giờ được gán đúng công ty cho payroll.
<!-- DOCX_P1553 -->
Ngoại lệ: Ngày không có mapping → chặn hoặc gán công ty mặc định — cần xác nhận.
<!-- DOCX_P1554 -->
Ghi chú — cần khách hàng xác nhận: quy tắc split (theo ngày hay theo giờ) và cách xử lý công ty đối tác.
<!-- DOCX_P1555 -->
Workflow: Không cần duyệt (cấu hình).
<!-- DOCX_P1556 -->
Ràng buộc chính: mỗi giờ gán đúng một công ty.
<!-- DOCX_P1557 -->
### Trích xuất Snapshot Bảng công chuyển sang Phân hệ Lương.
<!-- DOCX_P1558 -->
Giải thích: Sau khi bảng công được HR Verify thành công, hệ thống tự động đóng gói toàn bộ dữ liệu giờ công, ngày công và phụ cấp thành một bản ghi bất biến (Immutable Snapshot) chuyển sang Phân hệ Lương (M05).
<!-- DOCX_P1559 -->
Mô tả:
<!-- DOCX_P1560 -->
Actor: Hệ thống (Tự động).
<!-- DOCX_P1561 -->
Luồng chính:
<!-- DOCX_P1562 -->
Kích hoạt tự động ngay sau khi UC-TMS-07 hoàn tất.
<!-- DOCX_P1563 -->
Hệ thống tổng hợp các chỉ số công chuẩn của từng nhân viên:
<!-- DOCX_P1564 -->
Số ngày làm việc thực tế hưởng lương (Actual Worked Days).
<!-- DOCX_P1565 -->
Số ngày công làm việc tại giàn khoan (Offshore Days).
<!-- DOCX_P1566 -->
Tổng số giờ làm thêm OT và chi tiết breakdown theo hệ số (1.5, 2.0, 2.1, 2.7, 3.0, 3.9).
<!-- DOCX_P1567 -->
Số ngày nghỉ không hưởng lương (Unpaid Leave Days) để trừ lương.
<!-- DOCX_P1568 -->
Số ngày nghỉ ốm/thai sản hưởng trợ cấp BHXH.
<!-- DOCX_P1569 -->
Số ngày hưởng phụ cấp công tác Business/Offshore.
<!-- DOCX_P1570 -->
Ghi dữ liệu vào bảng trung gian tích hợp Payroll_Timesheet_Snapshot có đánh phiên bản (Version) và đóng dấu thời gian (Timestamp).
<!-- DOCX_P1571 -->
Gửi tín hiệu thông báo cho Phân hệ Lương sẵn sàng tính lương kỳ mới.
<!-- DOCX_P1572 -->
Workflow: Tự động nền.
<!-- DOCX_P1573 -->
### Xuất Bảng chấm công tháng PDF / Excel.
<!-- DOCX_P1574 -->
Giải thích: Cho phép xuất dữ liệu bảng chấm công tháng của nhân viên hoặc phòng ban ra định dạng file PDF để in ấn/lưu trữ hoặc file Excel để báo cáo.
<!-- DOCX_P1575 -->
Mô tả:
<!-- DOCX_P1576 -->
Actor: Nhân viên / Quản lý / HR.
<!-- DOCX_P1577 -->
Trigger: Cần báo cáo hoặc form ký cho review/duyệt/lưu trữ.
<!-- DOCX_P1578 -->
Điều kiện trước: Quyền xem báo cáo được cấu hình.
<!-- DOCX_P1579 -->
Ràng buộc Định dạng In ấn PDF:
<!-- DOCX_P1580 -->
Chỉ hiển thị dòng có dữ liệu: File PDF xuất ra tự động loại bỏ (ẩn hoàn toàn) tất cả các dòng loại công không có phát sinh số liệu trong tháng của nhân viên để đảm bảo bảng in gọn gàng, trực quan.
<!-- DOCX_P1581 -->
Chèn Chữ ký Điện tử Trực quan: File PDF tự động chèn ảnh chữ ký cá nhân (M04.08) của Nhân viên lập bảng và Trưởng phòng Line Manager duyệt.
<!-- DOCX_P1582 -->
Điều kiện sau: File được tải về; không thay đổi dữ liệu.
<!-- DOCX_P1583 -->
Ngoại lệ: Template thay đổi — cần xác nhận.
<!-- DOCX_P1584 -->
Fields — bộ lọc: tháng/nhân viên/phòng ban/công ty/trạng thái; template PDF/Excel.
<!-- DOCX_P1585 -->
Workflow: Không cần duyệt.
<!-- DOCX_P1586 -->
Ràng buộc chính: chỉ dòng có dữ liệu; xuất read-only.
<!-- DOCX_P1587 -->
### Gửi email thông báo bảng công.
<!-- DOCX_P1588 -->
Giải thích: Tự động gửi email thông báo cho các sự kiện phát sinh trong vòng đời bảng chấm công tháng (Nhắc nộp công, báo Quản lý duyệt, thông báo HR xác nhận, thông báo từ chối).
<!-- DOCX_P1589 -->
Mô tả:
<!-- DOCX_P1590 -->
Actor: Hệ thống.
<!-- DOCX_P1591 -->
Luồng chính:
<!-- DOCX_P1592 -->
Căn cứ theo ma trận sự kiện tại Mục 8.7 để gửi email chính xác đến người nhận (To) và người liên quan (CC).
<!-- DOCX_P1593 -->
Workflow: Tự động
<!-- DOCX_P1594 -->
### Xem báo cáo tổng hợp chấm công.
<!-- DOCX_P1595 -->
Giải thích: Cung cấp các biểu mẫu báo cáo tổng hợp tình hình chấm công toàn công ty, lọc theo nhiều tiêu chí linh hoạt.
<!-- DOCX_P1596 -->
Mô tả:
<!-- DOCX_P1597 -->
Actor: HR Administrator / HR Manager / Quản lý.
<!-- DOCX_P1598 -->
Fields — Báo cáo Tổng hợp Chấm công
<!-- DOCX_TABLE_080 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Filter Company | Dropdown | Có | HL JOC / HV JOC / All |
| 2 | Filter Month / Year | Dropdown | Có | Tháng và Năm báo cáo |
| 3 | Filter Department | Multi-Select | Tùy chọn | Chọn một hoặc nhiều phòng ban |
| 4 | Filter Employee Category | Dropdown | Tùy chọn | Onshore / Offshore / Direct Hire / Secondee |
| 5 | Grid Báo cáo Tổng hợp | Data Grid | Hiển thị | Bảng tổng hợp công toàn công ty |
| 6 | -- Employee ID / Name | Text | Hiển thị | Mã NV và Họ tên nhân viên |
| 7 | -- Department / Position | Text | Hiển thị | Phòng ban và Chức danh |
| 8 | -- Total Normal Hours | Số (Giờ) | Hiển thị | Tổng giờ làm việc thường |
| 9 | -- Total Offshore Days | Số (Ngày) | Hiển thị | Tổng ngày công giàn khoan |
| 10 | -- Total OT Hours | Số (Giờ) | Hiển thị | Tổng giờ làm thêm OT |
| 11 | -- Total Leave Days | Số (Ngày) | Hiển thị | Tổng ngày nghỉ phép các loại |
| 12 | -- Timesheet Status | Enum | Hiển thị | Trạng thái hiện tại của bảng công |
| 13 | Export Actions | Buttons | Thao tác | Export Excel, Export PDF |
<!-- DOCX_P1599 -->
Workflow: Không cần duyệt — chỉ xem.
<!-- DOCX_P1600 -->
## Business Rules
<!-- DOCX_P1601 -->
### Danh mục Phân loại Dòng công
<!-- DOCX_P1602 -->
Dữ liệu bảng chấm công tháng được tổ chức theo 4 nhóm cấu trúc chuẩn:
<!-- DOCX_TABLE_081 -->
| Nhóm Dòng (Category) | Mã Loại Công (Row Code) | Tên Loại Công Hiển Thị | Cơ Chế Ghi Nhận | Mô Tả & Ràng Buộc Nghiệp Vụ |
| --- | --- | --- | --- | --- |
| 1. Business (Giờ làm việc thường) | NORM_HL | Hoang Long Normal Hours | Nhập tay | Giờ làm việc bình thường phân bổ cho Hoang Long JOC |
| 1. Business (Giờ làm việc thường) | NORM_HV | Hoan Vu Normal Hours | Nhập tay | Giờ làm việc bình thường phân bổ cho Hoan Vu JOC |
| 1. Business (Giờ làm việc thường) | NORM_COMB | Combined Group Normal Hours | Nhập tay | Giờ làm việc cho các công việc/dự án dùng chung HLHV |
| 1. Business (Giờ làm việc thường) | TRV_BIZ | Travelling / Business Trip | Auto-post | Ngày công tác Onshore (tự động từ `M04.03`, `M04.04`) |
| 1. Business (Giờ làm việc thường) | TRN_HOURS | Training Hours | Auto-post | Ngày tham gia đào tạo (tự động từ `M04.05`, `M04.06`) |
| 1. Business (Giờ làm việc thường) | RELOC_HOURS | Relocation (Mob / Demob) | Auto/Nhập tay | Giờ di chuyển điều động / giải tỏa giàn khoan |
| 2. Offshore (Giờ giàn khoan) | OFF_DAY | Offshore Day Shift | Nhập tay | Ca ngày làm việc tại giàn khoan (tiêu chuẩn 12h/ngày) |
| 2. Offshore (Giờ giàn khoan) | OFF_NIGHT | Offshore Night Shift | Nhập tay | Ca đêm ngoài giàn (18:00–06:00 sáng hôm sau) |
| 2. Offshore (Giờ giàn khoan) | OFF_EXTEND | Extended Working Offshore | Nhập/Auto | Làm việc kéo dài từ ngày thứ 29 liên tục ở giàn khoan (hệ số 2.0) |
| 2. Offshore (Giờ giàn khoan) | OFF_STRAND | Offshore Stranded | Nhập tay | Ngày kẹt lại giàn khoan do thời tiết/phương tiện |
| 2. Offshore (Giờ giàn khoan) | OFF_QUARAN | Quarantine Days | Nhập tay | Ngày cách ly y tế phục vụ công tác ngoài giàn |
| 3. Non-HVJOC Business (Đối tác) | CHG_PVEP | Chargeable to PV / PVEP | Nhập tay | Giờ công phân bổ cho đối tác PVEP |
| 3. Non-HVJOC Business (Đối tác) | CHG_SOCO | Chargeable to SOCO | Nhập tay | Giờ công phân bổ cho đối tác SOCO |
| 3. Non-HVJOC Business (Đối tác) | CHG_PTTEP | Chargeable to PTTEP | Nhập tay | Giờ công phân bổ cho đối tác PTTEP |
| 4. Others (Nghỉ phép & Chế độ) | LEV_ANNUAL | Annual Leave | Auto-post | Nghỉ phép năm (tự động từ `M04.01`) |
| 4. Others (Nghỉ phép & Chế độ) | LEV_SICK | Sick Leave (JOC / SI) | Auto-post | Nghỉ ốm đau (<3 ngày công ty trả, >3 ngày BHXH trả) |
| 4. Others (Nghỉ phép & Chế độ) | LEV_COMP | Compensation Leave | Auto-post | Nghỉ bù do làm việc ngoài giờ / Offshore |
| 4. Others (Nghỉ phép & Chế độ) | LEV_COMPASS | Compassionate Leave | Auto-post | Nghỉ việc riêng hưởng nguyên lương (Hiếu, hỉ) |
| 4. Others (Nghỉ phép & Chế độ) | LEV_UNPAID | Non-paid Leave | Auto-post | Nghỉ không hưởng lương (trừ lương trên Payroll) |
| 4. Others (Nghỉ phép & Chế độ) | LEV_OFFSHORE | Offshore Leave (3/3 or 4/4) | Auto/Nhập tay | Ngày nghỉ ca tiêu chuẩn của nhân viên giàn khoan |
| 4. Others (Nghỉ phép & Chế độ) | HOLIDAY_PUB | Public Holidays Hours | Tự động | Giờ nghỉ ngày lễ Quốc gia theo lịch đặc biệt (`M04.08`) |
| 4. Others (Nghỉ phép & Chế độ) | STANDBY | Standby Hours | Nhập/Auto | Chờ chuyến bay/tàu ra giàn bị hoãn tại sân bay/cảng |
| 5. Overtime (Làm thêm giờ) | OT_HOURS | Overtime (OT) | Auto-post | Giờ làm thêm ngoài giờ (tự động từ `M04.02`, hiển thị ở dòng dưới cùng) |
<!-- DOCX_P1603 -->
### Bảng Quy tắc Nghiệp vụ Chi tiết
<!-- DOCX_TABLE_082 -->
| Tên Quy tắc | Chi tiết Quy tắc Nghiệp vụ |
| --- | --- |
| Onshore Standard Schedule | Ngày làm việc Onshore tiêu chuẩn = 8 giờ/ngày (khung giờ làm việc chuẩn: 08:00 – 17:00, không bao gồm 1 giờ nghỉ trưa 12:00–13:00). Bất kỳ giờ làm việc nào ngoài khung này đều phải được đăng ký qua đơn OT (M04.02). |
| Offshore Standard Schedule | Ngày làm việc Offshore tiêu chuẩn tại giàn khoan = 12 giờ/ngày. Ca đêm giàn khoan tính từ 18:00 đến 06:00 sáng hôm sau. Khung giờ 22:00 đến 06:00 sáng làm việc ngoài giờ chuẩn được tính OT ca đêm. |
| Daily Total Hours Cap | Tổng số giờ làm việc thường (Normal Working Hours) trong một ngày của nhân viên Onshore không được vượt quá 8 giờ/ngày. Đối với Offshore không vượt quá 12 giờ/ngày. |
| Auto-post Locking | Tất cả các ô dữ liệu được đồng bộ tự động từ các đơn từ đã duyệt (Leave, OT, Travel, Training) đều bị khóa sửa (Read-only) trên giao diện bảng công. Nhân viên không được phép gõ đè số giờ lên các ô này. |
| Full DLMs Approval | Nếu phòng ban của nhân viên có nhiều Phó phòng (DLM), tất cả các DLM trong phòng ban đó đều phải bấm Approve thì bảng công mới đủ điều kiện chuyển lên Trưởng phòng (LM). |
| Vacant Approver Skip | Nếu vị trí Quản lý trong chuỗi duyệt bị trống (không có nhân sự gán chức danh), hệ thống tự động bỏ qua và chuyển bảng công lên cấp quản lý cao hơn tiếp theo. |
| Re-approval on Rejection | Khi bảng công bị quản lý hoặc HR từ chối/trả về, sau khi nhân viên chỉnh sửa số liệu và Submit lại, bảng công bắt buộc phải thực hiện phê duyệt lại từ bước đầu tiên. |
| Timesheet Freezing / Lock | Sau khi HR bấm Verify Timesheet, bảng công chuyển sang trạng thái Verified / Locked và bị đóng băng hoàn toàn. Không ai được phép chỉnh sửa số liệu trực tiếp. |
| Reopen Authority | Chỉ có HR Manager mới có quyền mở khóa bảng công (Reopen Timesheet). Hành động Reopen bắt buộc phải nhập lý do và được ghi nhận đầy đủ vào Audit Trail. |
| Print Filter Rule | Khi xuất file PDF hoặc in bảng chấm công, hệ thống chỉ hiển thị các dòng loại công có phát sinh dữ liệu (giờ > 0); các dòng trống hoàn toàn tự động bị ẩn đi. |
| Overtime Authority Sync | Dòng Overtime trên bảng chấm công chỉ ghi nhận các giờ OT đã được Ban Giám đốc (Management) phê duyệt Final Approve từ phân hệ M04.02. |
| Extended Offshore Working | Chế độ làm việc kéo dài Offshore (Extended working day = 2.0 × lương giờ) chỉ được áp dụng bắt đầu từ ngày làm việc thứ 29 liên tục ngoài giàn khoan. |
<!-- DOCX_P1604 -->
## Ma trận Email thông báo
<!-- DOCX_TABLE_083 -->
| Event | To | CC |
| --- | --- | --- |
| Nhắc nộp bảng công (Cut-off Reminder) | Toàn bộ nhân viên chưa nộp bảng công tháng | HR Administrator |
| Quản lý Approve — Chuyển cấp | Next Approver ở cấp tiếp theo | Nhân viên + Approver vừa duyệt |
| Line Manager Final Approve | Phòng Nhân sự (HR Personnel / HR Admin) | Nhân viên + Line Manager |
| Quản lý Reject bảng công | Nhân viên (Originator) | Tất cả Approvers đã tham gia duyệt |
| HR Verify & Lock thành công | Nhân viên (Originator) | Line Manager + Cán bộ Tính lương (Payroll PIC) |
| Reopen bảng công | Nhân viên + Line Manager | HR Manager + Cán bộ Tính lương |
| Làm đơn hộ | TO: Người được làm hộ | CC: Người thực hiện tạo hộ — xem Mục 2.3 |
<!-- DOCX_P1605 -->
## Báo cáo
<!-- DOCX_TABLE_084 -->
| Tên Báo Cáo | Người xem | Nội dung Báo cáo |
| --- | --- | --- |
| Individual Monthly Timesheet | Nhân viên / LM / HR | Bảng chấm công chi tiết 31 ngày của từng nhân viên; hỗ trợ xuất file PDF có chữ ký |
| Staff Timesheet Summation | Quản lý / HR | Báo cáo tổng hợp số ngày làm việc, giờ công thường, ngày Offshore, giờ OT của toàn bộ nhân viên theo phòng ban/tháng |
| Offshore Man-hours Report | LM / HR | Báo cáo chi tiết số giờ ca ngày, ca đêm, extended working, kẹt giàn ngoài Offshore từng tháng |
| Unsubmitted Timesheet Reminder List | HR Administrator | Danh sách các nhân viên chưa nộp bảng công tháng trước thời điểm Cut-off |
| Timesheet Snapshot to Payroll Export | HR / Payroll Team | Bảng tổng hợp các chỉ số công tháng chuẩn phục vụ import trực tiếp vào Bảng lương M05 |
<!-- DOCX_P1606 -->
## Thiết lập
<!-- DOCX_TABLE_085 -->
| Chức năng Cấu hình | Người thao tác | Mô tả Chi tiết Cấu hình |
| --- | --- | --- |
| Cấu hình Danh mục Dòng công | HR Administrator | Bật/Ẩn các dòng loại công (Enable/Unhide rows) áp dụng cho từng nhân viên/phòng ban (Xem UC-TMS-09) |
| Tham số Ngày công Chuẩn | HR Administrator | Thiết lập số ngày công chuẩn trong tháng (Mặc định 22 ngày) |
| Thời hạn chốt công (Cut-off Date) | HR Administrator | Thiết lập ngày chốt nộp công hàng tháng (Mặc định ngày 20 hàng tháng hoặc ngày do HR cấu hình) |
| Cấu hình Email nhắc nhở tự động | HR Administrator | Thiết lập lịch chạy job tự động gửi email nhắc nộp bảng công trước ngày Cut-off |
<!-- DOCX_P1607 -->
## Phụ thuộc
<!-- DOCX_P1608 -->
Các Module phụ thuộc:
<!-- DOCX_P1609 -->
Module Phê duyệt & Thông báo dùng chung (M01): Sử dụng chuỗi duyệt To Line Manager, dịch vụ gửi Email thông báo tự động.
<!-- DOCX_P1610 -->
Module Quản lý Nhân sự (M02): Tiếp nhận thông tin Mã NV, Họ tên, Primary Department, Vị trí chức danh, Phân loại nhân viên (Onshore/Offshore/Direct Hire/Secondee).
<!-- DOCX_P1611 -->
Các Phân hệ Đơn từ nguồn (M04.01 – M04.06): Tiếp nhận dữ liệu tự động đồng bộ (Auto-posting) từ các đơn Nghỉ phép, Làm thêm giờ OT, Công tác cá nhân/nhóm, Đào tạo cá nhân/nhóm đã đạt Final Approve.
<!-- DOCX_P1612 -->
Phân hệ Lịch Ngày Đặc biệt (M04.08): Tiếp nhận dữ liệu ngày nghỉ lễ Quốc gia (Public Holidays), ngày nghỉ bù/làm bù để hiển thị màu.
<!-- DOCX_P1613 -->
Phân hệ Tính Lương (M05): Cung cấp bản ghi Snapshot giờ công, ngày công giàn khoan, giờ OT và ngày nghỉ trừ lương sau khi HR Verify & Lock.
<!-- DOCX_P1614 -->
Kiểm toán Hệ thống (M07 - Audit Trail): Lưu vết toàn bộ lịch sử nộp, phê duyệt của Quản lý, xác nhận của HR và thao tác Reopen bảng công.
<!-- DOCX_P1615 -->
# M04.08 — Ngày đặc biệt
<!-- DOCX_P1616 -->
## Mục đích
<!-- DOCX_P1617 -->
Quản lý lịch thời gian làm việc, cấu hình các ngày nghỉ lễ, ngày làm bù và ngày nghỉ bù hằng năm phục vụ hệ thống chấm công và tính lương:
<!-- DOCX_P1618 -->
Quản lý Lịch ngày đặc biệt (Special Days Management): Cho phép nhân sự HR khai báo và định nghĩa trước danh sách các ngày lễ chính thức trong năm (Public Holidays), các ngày làm việc bù (Alternative Workdays) và ngày nghỉ bù (Alternative Day-off). Mọi thiết lập hoặc thay đổi danh sách ngày đặc biệt bắt buộc phải được phê duyệt bởi HR Manager trước khi chính thức áp dụng vào hệ thống tính công.
<!-- DOCX_P1619 -->
## Actors
<!-- DOCX_P1620 -->
Nhân viên, HR (Administrator / Manager) — xem Mục 2.1.
<!-- DOCX_P1621 -->
## Sơ đồ Workflow
<!-- DOCX_P1622 -->
![Embedded DOCX image image8.png](assets-v5/image8.png)
<!-- DOCX_P1623 -->
Hình 6:Luồng duyệt ngày đặc biệt
<!-- DOCX_P1624 -->
## Workflow duyệt
<!-- DOCX_P1625 -->
Quy trình phê duyệt và ban hành lịch ngày đặc biệt tuân thủ theo nguyên tắc kiểm soát nội bộ của phòng HR:
<!-- DOCX_P1626 -->
Khởi tạo & Trình duyệt Lịch (Special Days Approval):
<!-- DOCX_P1627 -->
Cán bộ HR soạn thảo danh sách các ngày đặc biệt cho năm tài chính mới (Public Holidays, Alternative Workdays, Alternative Day-off) và bấm Submit.
<!-- DOCX_P1628 -->
Đơn được chuyển đến HR Manager để xem xét toàn bộ lịch trình và chính sách ngày nghỉ.
<!-- DOCX_P1629 -->
Phê duyệt ban hành:
<!-- DOCX_P1630 -->
HR Manager bấm Approve → Lịch chính thức được ban hành (Published) và đồng bộ vào toàn bộ hệ thống tính công, nghỉ phép và OT.
<!-- DOCX_P1631 -->
Nếu có sai sót, HR Manager bấm Reject kèm lý do để HR Administrator chỉnh sửa và nộp lại.
<!-- DOCX_P1632 -->
Trạng thái lịch ngày đặc biệt: Draft → Submitted → Approved (Published) / Rejected.
<!-- DOCX_P1633 -->
## User cases
<!-- DOCX_P1634 -->
5 use case dưới đây quy về 2 màn hình chính cùng các tính năng nền của hệ thống:
<!-- DOCX_TABLE_086 -->
| STT | Tên Use Case | Màn hình / UI hiển thị |
| --- | --- | --- |
| 1 | Khai báo Lịch ngày đặc biệt trong năm (Create Special Days Calendar) | Màn hình Quản lý Ngày đặc biệt. |
| 2 | Phê duyệt Lịch ngày đặc biệt (Approve Special Days) | Màn hình Phê duyệt Lịch HR. |
| 3 | Cập nhật & Quản lý Chữ ký cá nhân (Upload Personal Signature Image) | Trang Hồ sơ cá nhân — Tab Chữ ký số. |
| 4 | Áp dụng Lịch đặc biệt vào kiểm tra ngày công & hệ số OT | Hệ thống — không có màn hình |
| 5 | Xem danh sách Lịch ngày đặc biệt & Lịch làm việc năm | Lịch trực quan toàn hệ thống |
<!-- DOCX_P1635 -->
→ 3 màn hình/giao diện chính + 3 use case hệ thống nền.
<!-- DOCX_P1636 -->
### Xem danh sách Lịch ngày đặc biệt & Lịch làm việc năm
<!-- DOCX_P1637 -->
Giải thích: Cho phép toàn thể nhân viên và HR tra cứu lịch nghỉ lễ, ngày làm bù trực quan theo dạng lịch tháng/năm/công ty/location.
<!-- DOCX_P1638 -->
Mô tả:
<!-- DOCX_P1639 -->
Actor: Tất cả Actors.
<!-- DOCX_P1640 -->
Trigger: Người dùng cần tra cứu ngày lễ, ngày làm bù hoặc ngày nghỉ bù.
<!-- DOCX_P1641 -->
Điều kiện trước: Lịch đã publish cho năm yêu cầu.
<!-- DOCX_P1642 -->
Luồng chính:
<!-- DOCX_P1643 -->
Người dùng chọn năm/công ty/location.
<!-- DOCX_P1644 -->
Lịch hiển thị từng ngày kèm loại (màu đỏ cho ngày lễ...).
<!-- DOCX_P1645 -->
Người dùng chuyển tháng/năm hoặc xuất lịch.
<!-- DOCX_P1646 -->
Điều kiện sau: Lịch được hiển thị; không thay đổi dữ liệu.
<!-- DOCX_P1647 -->
Ngoại lệ: Năm chưa publish → lịch trống kèm thông báo.
<!-- DOCX_P1648 -->
Fields: Year, Company, Location, lịch tháng; mỗi ngày hiển thị day type.
<!-- DOCX_P1649 -->
Ghi chú — cần khách hàng xác nhận: phạm vi lịch (company/location/employee/roster) và timezone sử dụng
<!-- DOCX_P1650 -->
Workflow: Không cần duyệt — chỉ xem.
<!-- DOCX_P1651 -->
### Khai báo Lịch ngày đặc biệt trong năm
<!-- DOCX_P1652 -->
Giải thích: Cán bộ HR thực hiện định nghĩa danh sách các ngày lễ chính thức, ngày làm việc bù và ngày nghỉ bù cho năm tài chính (từng ngày hoặc hàng loạt).
<!-- DOCX_P1653 -->
Ghi chú — cần khách hàng xác nhận: có báo lỗi khi chọn ngày lễ trùng với ngày đã tồn tại trước đó không.
<!-- DOCX_P1654 -->
Mô tả:
<!-- DOCX_P1655 -->
Actor: HR Administrator.
<!-- DOCX_P1656 -->
Trigger: Có ngày lễ/ngày làm bù/ngày nghỉ bù mới, hoặc danh sách cần chỉnh sửa.
<!-- DOCX_P1657 -->
Điều kiện trước: Quyền HR Administrator; năm đã khai báo.
<!-- DOCX_P1658 -->
Luồng chính:
<!-- DOCX_P1659 -->
Chọn Năm/Công ty cần thiết lập.
<!-- DOCX_P1660 -->
Thêm mới/chỉnh sửa các dòng sự kiện ngày đặc biệt:
<!-- DOCX_P1661 -->
Public Holiday (Ngày lễ Quốc gia): Nhập Ngày, Tên ngày lễ (VD: Tết Dương lịch, Giỗ Tổ, 30/4, 1/2, Quốc Khánh 2/9).
<!-- DOCX_P1662 -->
Alternative Workday (Ngày làm việc bù): Khai báo ngày làm bù cho dịp nghỉ lễ.
<!-- DOCX_P1663 -->
Alternative Day-off (Ngày nghỉ bù): Khai báo ngày nghỉ bù tương ứng.
<!-- DOCX_P1664 -->
Nhập ghi chú giải trình (Remarks) cho đợt khai báo.
<!-- DOCX_P1665 -->
Bấm Submit for Approval để gửi cho HR Manager phê duyệt.
<!-- DOCX_P1666 -->
Điều kiện sau: Lịch được chuyển sang trạng thái chờ duyệt (Submitted).
<!-- DOCX_P1667 -->
Ngoại lệ: Ngày đã tồn tại cùng loại → cảnh báo trùng.
<!-- DOCX_P1668 -->
Fields — Form Khai báo Lịch ngày đặc biệt:
<!-- DOCX_TABLE_087 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Calendar Year | Số (YYYY) | Có | Năm áp dụng lịch ngày đặc biệt |
| 2 | Company | Dropdown | Có | Danh sách công ty. |
| 3 | Grid Danh sách Ngày đặc biệt | Data Grid | Không | Bảng kê chi tiết các ngày trong năm |
| 4 | -- Event Date | Ngày | Có | Ngày cụ thể phát sinh sự kiện |
| 5 | -- Event Type | Dropdown | Có | Public Holiday, Alternative Workday, Alternative Day-off |
| 6 | -- Event Name / Description | Textbox | Có | Tên ngày lễ hoặc nội dung giải trình |
| 7 | Submitter Remarks | Textarea | Tùy chọn | Ghi chú chung của cán bộ HR lập lịch |
| 8 | Status | Enum | Tự động | Draft, Submitted, Approved (Published), Rejected |
<!-- DOCX_P1669 -->
Workflow: Không cần duyệt khi tạo — cần HR Manager duyệt.
<!-- DOCX_P1670 -->
### Phê duyệt Lịch ngày đặc biệt
<!-- DOCX_P1671 -->
Giải thích: Trưởng phòng HR xem xét và phê duyệt danh sách lịch ngày lễ/làm bù do HR Administrator trình lên.
<!-- DOCX_P1672 -->
Mô tả:
<!-- DOCX_P1673 -->
Actor: HR Manager.
<!-- DOCX_P1674 -->
Trigger: Có một bản chờ duyệt (Waiting For Approved).
<!-- DOCX_P1675 -->
Điều kiện trước: Quyền HR Manager.
<!-- DOCX_P1676 -->
Luồng chính:
<!-- DOCX_P1677 -->
Mở danh sách chờ duyệt lịch.
<!-- DOCX_P1678 -->
Rà soát danh sách các ngày lễ, ngày làm bù trong năm và impact preview (đơn/bảng công bị ảnh hưởng).
<!-- DOCX_P1679 -->
Bấm Approve → Lịch chính thức được ban hành (Approved / Published), tự động cập nhật vào hệ thống chấm công và OT.
<!-- DOCX_P1680 -->
Hoặc bấm Reject → Bắt buộc nhập lý do từ chối → Trả về HR Administrator để chỉnh sửa.
<!-- DOCX_P1681 -->
Ngoại lệ: Ảnh hưởng quá lớn → HR Manager từ chối, yêu cầu lên lại kế hoạch.
<!-- DOCX_P1682 -->
Workflow: Phê duyệt ban hành bởi HR Manager.
<!-- DOCX_P1683 -->
Ràng buộc chính: không publish nếu chưa duyệt.
<!-- DOCX_P1684 -->
### Xem ảnh hưởng (Impact Preview)
<!-- DOCX_P1685 -->
Giải thích: Trước khi publish thay đổi lịch, hệ thống hiển thị các đơn/bảng công bị ảnh hưởng (đơn nghỉ trúng ngày chuyển từ lễ sang làm việc, OT trúng ngày nghỉ bù mới...) để HR Manager quyết định.
<!-- DOCX_P1686 -->
Mô tả
<!-- DOCX_P1687 -->
Actor: HR Administrator/HR Manager.
<!-- DOCX_P1688 -->
Luồng chính:
<!-- DOCX_P1689 -->
Hệ thống quét kỳ ảnh hưởng để tìm đơn/bảng công tham chiếu các ngày thay đổi.
<!-- DOCX_P1690 -->
Liệt kê ảnh hưởng theo loại (Leave/OT/Travel/Training/Timesheet), số lượng, người liên quan.
<!-- DOCX_P1691 -->
HR Manager xem và quyết định (duyệt, từ chối, hoặc điều chỉnh).
<!-- DOCX_P1692 -->
Điều kiện sau: HR Manager có đầy đủ bức tranh ảnh hưởng trước khi quyết định.
<!-- DOCX_P1693 -->
Ngoại lệ: Không ảnh hưởng → preview hiển thị "không có bản ghi bị ảnh hưởng".
<!-- DOCX_P1694 -->
Fields: danh sách ảnh hưởng theo loại, số lượng, người liên quan.
<!-- DOCX_P1695 -->
Workflow: Không cần duyệt — hỗ trợ phân tích.
<!-- DOCX_P1696 -->
Ràng buộc chính: preview chỉ đọc.
<!-- DOCX_P1697 -->
### Revise Rejected Request
<!-- DOCX_P1698 -->
Giải thích: Chức năng Revise chỉ khả dụng khi đơn ở trạng thái Từ chối (Rejected). Hệ thống không mở lại hay đổi trạng thái trực tiếp của đơn cũ, mà sẽ sao chép (Clone) toàn bộ nội dung sang một đơn mới hoàn toàn, đồng thời giữ liên kết tham chiếu về đơn bị từ chối trước đó để phục vụ việc tra cứu và đối chiếu lý do từ chối.
<!-- DOCX_P1699 -->
Mô tả:
<!-- DOCX_P1700 -->
Actor: Người tạo đơn / HR Staff, hệ thống (tự động nhân bản và thiết lập liên kết tham chiếu).
<!-- DOCX_P1701 -->
Điều kiện tiên quyết (Pre-conditions): Đơn đang ở trạng thái Rejected (bị từ chối bởi bất kỳ cấp phê duyệt nào trong luồng duyệt).
<!-- DOCX_P1702 -->
Luồng chính (Main Flow):
<!-- DOCX_P1703 -->
Người tạo đơn mở đơn bị từ chối và bấm nút Revise.
<!-- DOCX_P1704 -->
Hệ thống tự động tạo một đơn mới:
<!-- DOCX_P1705 -->
Kế thừa/sao chép toàn bộ thông tin chi tiết từ đơn bị từ chối.
<!-- DOCX_P1706 -->
Cấp mã đơn mới (hoặc đánh số phiên bản mới).
<!-- DOCX_P1707 -->
Hệ thống tự động gán trường liên kết trỏ về mã đơn bị từ chối trước đó.
<!-- DOCX_P1708 -->
Người tạo đơn tiến hành điều chỉnh nội dung (dựa trên lý do từ chối của cấp duyệt).
<!-- DOCX_P1709 -->
Người tạo đơn bấm Submit để gửi đơn mới vào quy trình phê duyệt lại từ đầu.
<!-- DOCX_P1710 -->
Điều kiện sau (Post-conditions): Đơn bị từ chối (bản cũ) được giữ nguyên trạng thái Rejected, đóng băng và chỉ đọc (Read-only) để lưu vết lịch sử kiểm toán (Audit Trail).
<!-- DOCX_P1711 -->
Ràng buộc chính (Business Rules & Constraints):
<!-- DOCX_P1712 -->
Nút Revise bị ẩn/vô hiệu hóa ở tất cả các trạng thái khác (chỉ hiển thị khi trạng thái là Rejected).
<!-- DOCX_P1713 -->
Tuyệt đối không xóa, không ghi đè dữ liệu lên đơn cũ nhằm bảo toàn toàn vẹn dữ liệu lịch sử phê duyệt.
<!-- DOCX_P1714 -->
### Áp dụng Lịch đặc biệt vào kiểm tra ngày công & hệ số OT
<!-- DOCX_P1715 -->
Giải thích: Hệ thống tự động đối chiếu ngày làm việc thực tế của nhân viên với Lịch ngày đặc biệt đã được phê duyệt để xác định chính xác loại ngày (Workday, Weekend, Public Holiday) phục vụ tính toán tiền OT và đơn từ.
<!-- DOCX_P1716 -->
Mô tả:
<!-- DOCX_P1717 -->
Actor: Hệ thống (Tự động).
<!-- DOCX_P1718 -->
Luồng chính:
<!-- DOCX_P1719 -->
Khi nhân viên tạo đơn OT (M04.02) hoặc kê khai chấm công (M04.07), hệ thống tra cứu ngày tương ứng trong Lịch ngày đặc biệt để áp dụng hệ số lương OT chuẩn (1.5x, 2.0x, 3.0x).
<!-- DOCX_P1720 -->
Workflow: Tự động nền.
<!-- DOCX_P1721 -->
## Business Rules
<!-- DOCX_TABLE_088 -->
| Tên Quy tắc | Chi tiết Quy tắc Nghiệp vụ |
| --- | --- |
| Mandatory HR Manager Approval | Mọi lịch ngày đặc biệt (Public Holidays, Alternative Workdays/Days-off) do HR Administrator khai báo bắt buộc phải được HR Manager phê duyệt ban hành mới có hiệu lực tác động đến hệ thống tính công. |
| Effective Date Binding | Lịch ngày đặc biệt được quản lý theo năm tài chính (Calendar Year); khi đã được phê duyệt, mọi thay đổi giữa năm bắt buộc phải lập bản bổ sung và qua phê duyệt lại. |
| Impact preview | Sửa ngày đã dùng → hiển thị ảnh hưởng trước khi publish — xem note đỏ 4.5.5 |
| Revise | Xem được vesion cũ (bảng revise sẽ thấy được toàn bộ dữ liệu cũ), không xóa bảng cũ. |
<!-- DOCX_P1722 -->
## Ma trận Email thông báo
<!-- DOCX_TABLE_089 -->
| Event | To | CC |
| --- | --- | --- |
| Submit Lịch ngày đặc biệt | HR Manager | HR Administrator |
| Approve Lịch ngày đặc biệt (Published) | Toàn bộ nhân viên công ty (Thông báo lịch nghỉ lễ) | Bộ phận HR + Ban Giám đốc |
| Reject Lịch ngày đặc biệt | HR Administrator | HR Manager |
<!-- DOCX_P1723 -->
## Báo cáo
<!-- DOCX_TABLE_090 -->
| Tên Báo Cáo | Người xem | Nội dung Báo cáo |
| --- | --- | --- |
| Annual Special Days Calendar | Tất cả nhân viên | Lịch tổng hợp ngày nghỉ lễ, ngày làm bù trong năm theo dạng danh sách hoặc lịch tháng trực quan |
| Holiday Working List Report | HR / Quản lý | Danh sách thống kê các nhân sự phải làm việc vào các ngày lễ (Public Holidays) phục vụ chi trả phụ cấp lễ. |
<!-- DOCX_P1724 -->
## Thiết lập
<!-- DOCX_TABLE_091 -->
| Chức năng Cấu hình | Người thao tác | Mô tả Chi tiết Cấu hình |
| --- | --- | --- |
| Quản lý Lịch ngày đặc biệt | HR Administrator / Manager | Khai báo, chỉnh sửa và phê duyệt lịch ngày lễ hằng năm |
<!-- DOCX_P1725 -->
Ghi chú — cần khách hàng xác nhận: có được thêm loại ngày đặc biệt mới ngoài 3 loại định nghĩa sẵn không.
<!-- DOCX_P1726 -->
## Phụ thuộc
<!-- DOCX_P1727 -->
Các Module phụ thuộc:
<!-- DOCX_P1728 -->
Module Phê duyệt & Thông báo dùng chung (M01): Sử dụng chuỗi duyệt đơn giản cho HR Manager và dịch vụ gửi Email thông báo ban hành lịch lễ.
<!-- DOCX_P1729 -->
Toàn bộ Phân hệ Chấm công & Đơn từ (M04.01 – M04.07): Cung cấp dữ liệu Lịch ngày đặc biệt để xác định ngày làm việc/ngày nghỉ, tính hệ số OT chính xác và cung cấp ảnh chữ ký cá nhân cho tính năng xuất file PDF.
<!-- DOCX_P1730 -->
Quản lý Hồ sơ Nhân sự (M02): Liên kết trực tiếp với thông tin tài khoản nhân viên để lưu trữ tệp ảnh chữ ký cá nhân (Profile) và phân quyền quản trị.
