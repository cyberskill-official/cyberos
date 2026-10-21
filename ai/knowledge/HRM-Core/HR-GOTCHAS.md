---
id: HR-GOTCHAS
title: "HRM-Core Negative Constraints & Architecture Guardrails"
project: HRM-Core
memory_tier: reflective
status: APPROVED
author: "Senior Architect & QA Advisor"
version: "1.0.0"
last_updated: "2026-10-21"
---

# HRM-Core Negative Constraints & Architecture Guardrails

Tài liệu này định nghĩa tập hợp các **Ràng buộc phủ định (Negative Constraints)** và **Cạm bẫy kiến trúc (Gotchas)** bắt buộc phải tuân thủ khi thiết kế, triển khai hoặc kiểm thử mã nguồn trong toàn bộ phân hệ HRM-Core.

> [!IMPORTANT]
> Toàn bộ các quy tắc gắn nhãn `[FORBIDDEN]` có mức độ ưu tiên cao nhất, vượt trên các khuyến nghị thông thường. Bất kỳ vi phạm nào đều bị QA Gate từ chối phê duyệt.

---

## 1. Ràng buộc Hệ thống Chung (Cross-Cutting Constraints)

- **[FORBIDDEN] [NC-HR-001] [Tiền tệ & Số học chính xác]:**
  - **CẤM** sử dụng kiểu số thực dấu phẩy động (`float`, `double`) để lưu trữ, tính toán tiền lương, bảo hiểm, thuế thu nhập hoặc các khoản phụ cấp.
  - **BẮT BUỘC** sử dụng kiểu số thập phân chính xác: `Decimal` (Python), `BigDecimal` (Java), hoặc `numeric(15,2)` (SQL/PostgreSQL).
  - Phương thức làm tròn tiền tệ luật định: Bắt buộc dùng `ROUND_HALF_UP` (hoặc cấu hình làm tròn theo quy chế công ty), không dùng banker's rounding (`ROUND_HALF_EVEN`) cho tính thuế và bảo hiểm.

- **[FORBIDDEN] [NC-HR-002] [Bảo mật Truy vấn SQL]:**
  - **CẤM** sử dụng raw SQL nối chuỗi (string concatenation hoặc format string) không tham số hóa khi truy vấn dữ liệu nhân sự, lương, chấm công.
  - **BẮT BUỘC** sử dụng Parameterized Query hoặc ORM Query Builder với bind parameters đầy đủ để ngăn chặn 100% SQL Injection.

- **[FORBIDDEN] [NC-HR-003] [Múi giờ & Thời gian]:**
  - **CẤM** hardcode múi giờ địa phương (như `+07:00` hay UTC) rải rác trong mã nguồn logic nghiệp vụ.
  - **BẮT BUỘC** toàn bộ cột thời gian trong database phải là `timestamptz` (Timestamp with Time Zone, lưu ở UTC). Mọi phép đổi múi giờ chỉ thực hiện tại Presentation Layer (Frontend / User Timezone Preference).

---

## 2. Phân hệ HR-M01: Quản lý Hồ sơ & Hợp đồng Nhân sự

- **[FORBIDDEN] [NC-HR-010] [Bảo toàn Lịch sử Nhân sự]:**
  - **CẤM** xóa cứng (Hard Delete / `DELETE FROM employees`) bất kỳ bản ghi nhân viên nào đã từng ký hợp đồng, phát sinh công hoặc nhận lương.
  - **BẮT BUỘC** sử dụng Soft Delete (`deleted_at IS NOT NULL`, `status = 'TERMINATED'`) để bảo toàn tính toàn vẹn kiểm toán (Audit Trail) phục vụ cơ quan Thuế và Bảo hiểm Xã hội.

- **[FORBIDDEN] [NC-HR-011] [Chồng lấn Hợp đồng]:**
  - **CẤM** tạo hợp đồng lao động mới có khoảng thời gian hiệu lực (`effective_from` -> `effective_to`) chồng lấn (overlapping) với một hợp đồng chính thức đang có hiệu lực của cùng một nhân viên trong cùng một pháp nhân.

---

## 3. Phân hệ HR-M02: Chấm công & Quản lý Ca kíp

- **[FORBIDDEN] [NC-HR-020] [Khóa sổ Kỳ công]:**
  - **CẤM** thực hiện lệnh UPDATE hoặc DELETE trực tiếp trên bảng `timesheet_records` một khi kỳ công đã ở trạng thái Khóa sổ (`status = 'LOCKED'`).
  - **BẮT BUỘC:** Mọi sai sót phát hiện sau khóa sổ phải được xử lý thông qua **Phiếu Điều chỉnh Công (Timesheet Adjustment Ticket)** và phải được cấp Quản lý trực tiếp cùng HR phê duyệt.

- **[FORBIDDEN] [NC-HR-021] [Công Ca Đêm Hợp lệ]:**
  - **CẤM** ghi nhận phụ cấp ca đêm nếu không có dữ liệu Check-in / Check-out thực tế hoặc dữ liệu GPS/Bio-metric hợp lệ nằm trong khung giờ 22:00 - 06:00 sáng hôm sau theo quy định Điều 106 Bộ luật Lao động 2019.

---

## 4. Phân hệ HR-M03: Nghỉ phép & Quản lý Đơn từ

- **[FORBIDDEN] [NC-HR-030] [Số dư Ngày phép]:**
  - **CẤM** phê duyệt đơn nghỉ phép có hưởng lương (Annual Leave) nếu số ngày xin nghỉ lớn hơn số dư phép khả dụng (`available_balance < requested_days`).
  - Trường hợp nhân viên xin nghỉ vượt quá số dư phép, bắt buộc phải chọn loại đơn Nghỉ không lương (`UNPAID_LEAVE`) hoặc được Tổng Giám đốc duyệt ngoại lệ bằng văn bản.

- **[FORBIDDEN] [NC-HR-031] [Đơn hồi tố quá hạn]:**
  - **CẤM** nộp đơn nghỉ phép có ngày bắt đầu trong quá khứ quá 03 ngày làm việc mà không có xác nhận lý do bất khả kháng (ốm đau cấp cứu có giấy viện phí) được HR xác thực.

---

## 5. Phân hệ HR-M04: Tính lương, Thuế TNCN & Bảo hiểm Xã hội

- **[FORBIDDEN] [NC-HR-040] [Hardcode Tham số Lương]:**
  - **CẤM** hardcode các tham số và tỷ lệ luật định trong code:
    - Hệ số làm thêm ca đêm (1.3 theo BLLĐ 2019).
    - Hệ số làm thêm ngày nghỉ hàng tuần (2.0), ngày lễ tết (3.0).
    - Mức giảm trừ gia cảnh bản thân (11,000,000 VNĐ) và người phụ thuộc (4,400,000 VNĐ).
    - Tỷ lệ đóng BHXH (8%), BHYT (1.5%), BHTN (1%) phía người lao động.
  - **BẮT BUỘC** đọc toàn bộ các tham số này từ bảng cấu hình `payroll_parameters` theo phiên bản có hiệu lực tương ứng với kỳ lương đang tính toán.

- **[FORBIDDEN] [NC-HR-041] [Cân bằng Bảng lương Zero-Tolerance]:**
  - **CẤM** chuyển trạng thái bảng lương (`payroll_runs`) sang `PAID` nếu tổng Net Pay không khớp tuyệt đối với công thức:
    $$\text{Net Pay} = \text{Gross Pay} - \text{Total Deductions (BHXH + BHYT + BHTN + Thuế TNCN)} + \text{Phụ cấp không tính thuế}$$
  - Dung sai cho phép là **0 VNĐ (Zero Tolerance)**. Bất kỳ sai lệch nào do làm tròn đều phải được phản ánh vào tài khoản điều chỉnh chênh lệch làm tròn (Rounding Variance Adjustment).

---

## 6. Phân hệ HR-M05: Đánh giá Hiệu suất & Quản trị Mục tiêu (KPI)

- **[FORBIDDEN] [NC-HR-050] [Sửa đổi Tiêu chí KPI giữa kỳ]:**
  - **CẤM** sửa đổi trọng số (weights) hoặc công thức tính toán của các mục tiêu KPI sau khi kỳ đánh giá đã kích hoạt (Active) và nhân viên đã bắt đầu ghi nhận kết quả, trừ khi có phê duyệt tái cơ cấu từ HR Director.
