---
id: SPC-PAYROLL-01
title: Quy trình Tính lương và Chế độ đãi ngộ (Dữ liệu Mock)
project: CyberOS-Mock
status: APPROVED
owner: CyberOS Core Team
---

# SPC-PAYROLL-01 — Quy trình Tính lương và Chế độ đãi ngộ

## 1. Nguyên tắc cốt lõi
- Mọi phép toán liên quan đến tiền tệ, lương, thuế, bảo hiểm bắt buộc phải sử dụng số học chính xác (kiểu `Decimal`), tuyệt đối không dùng số thực (`float`).
- Quy tắc làm tròn số: làm tròn bán phần lên (`ROUND_HALF_UP`) đến hàng đơn vị đồng.

## 2. Tiền lương và Thời gian làm việc
- Lương tháng tiêu chuẩn căn cứ theo hợp đồng lao động và số ngày công chuẩn trong tháng (22 ngày công, 8 giờ/ngày).
- Công thức đơn giá tiền lương giờ:
  $$\text{Đơn giá giờ} = \frac{\text{Lương cơ bản}}{22 \times 8}$$

## 3. Chế độ Làm thêm giờ (Overtime)
- Làm thêm ngày thường: 150% đơn giá tiền lương giờ.
- Làm thêm ngày nghỉ hàng tuần: 200% đơn giá tiền lương giờ.
- Làm thêm ngày nghỉ lễ, tết: 300% đơn giá tiền lương giờ.
- Làm việc vào ban đêm (22h - 06h): cộng thêm hệ số phụ cấp ban đêm theo tham số quy định tại `payroll_parameters` (mặc định 30%), không được hardcode trong mã nguồn.
- Phụ cấp ban đêm cộng vào hệ số của loại giờ tương ứng:
  - Giờ làm việc bình thường vào ban đêm (trong ca, không phải làm thêm): 100% + 30% = **130%** đơn giá giờ.
  - Giờ **làm thêm** vào ban đêm của ngày thường: 150% + 30% = **180%** đơn giá giờ.
  - Giờ làm thêm vào ban đêm của ngày nghỉ hàng tuần / ngày lễ, tết: lấy hệ số làm thêm của ngày đó cộng 30% (230% / 330%).
- Ví dụ: đơn giá giờ 125,000 VND, 2 giờ làm thêm vào ban đêm của ngày thường → 2 × 125,000 × 180% = 450,000 VND.

## 4. Kỷ luật và Xử phạt
- **Nghiêm cấm** hành vi phạt tiền, cắt trừ tiền lương thay cho việc xử lý kỷ luật lao động (tuân thủ quy định pháp luật lao động hiện hành).
- Mọi khoản truy thu hoặc khấu trừ phải có căn cứ pháp lý và thỏa thuận bằng văn bản.

## 5. Các khoản trích nộp theo lương
- Bảo hiểm xã hội (BHXH): 8% mức lương đóng bảo hiểm (tối đa không quá 20 lần mức lương cơ sở theo quy định).
- Bảo hiểm y tế (BHYT): 1.5% mức lương đóng bảo hiểm (tối đa không quá 20 lần mức lương cơ sở).
- Bảo hiểm thất nghiệp (BHTN): 1% mức lương đóng bảo hiểm (tối đa không quá 20 lần mức lương tối thiểu vùng).

## 6. Giảm trừ gia cảnh và Thuế TNCN
- Giảm trừ bản thân: 11,000,000 VND / tháng.
- Giảm trừ người phụ thuộc: 4,400,000 VND / người / tháng (áp dụng cho người phụ thuộc đã đăng ký hợp lệ).
- Thuế thu nhập cá nhân tính theo biểu lũy tiến từng phần theo quy định.

## 7. Các tham số luật định áp dụng (Statutory Ceilings)
- Mức lương cơ sở: 2,340,000 VND / tháng.
  - Mức trần đóng BHXH (20 lần lương cơ sở): 46,800,000 VND.
  - Mức trần đóng BHYT (20 lần lương cơ sở): 46,800,000 VND.
- Mức lương tối thiểu vùng I: 4,960,000 VND / tháng.
  - Mức trần đóng BHTN (20 lần lương tối thiểu vùng I): 99,200,000 VND.

## 8. Biểu thuế Lũy tiến từng phần Thuế TNCN
Thu nhập tính thuế (TNTT) = Thu nhập chịu thuế - Các khoản bảo hiểm bắt buộc - Giảm trừ gia cảnh.
- Bậc 1: Đến 5,000,000 VND: 5% (hoặc công thức nhanh: TNTT * 5%).
- Bậc 2: Trên 5,000,000 đến 10,000,000 VND: 10% (công thức nhanh: TNTT * 10% - 250,000 VND).
- Bậc 3: Trên 10,000,000 đến 18,000,000 VND: 15% (công thức nhanh: TNTT * 15% - 750,000 VND).
- Bậc 4: Trên 18,000,000 đến 32,000,000 VND: 20% (công thức nhanh: TNTT * 20% - 1,650,000 VND).
- Bậc 5: Trên 32,000,000 đến 52,000,000 VND: 25% (công thức nhanh: TNTT * 25% - 3,250,000 VND).
- Bậc 6: Trên 52,000,000 đến 80,000,000 VND: 30% (công thức nhanh: TNTT * 30% - 5,850,000 VND).
- Bậc 7: Trên 80,000,000 VND: 35% (công thức nhanh: TNTT * 35% - 9,850,000 VND).
