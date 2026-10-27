# 1. Tổng quan

Quy trình đặt hàng của cửa hàng mẫu. Đơn hàng mới ở trạng thái `NEW`, chuyển sang `CONFIRMED` khi kho xác nhận còn
hàng trong vòng 15 phút; quá hạn thì đơn tự huỷ (`CANCELLED`).

# 2. API

## 2.1 POST /api/v1/orders

Tạo đơn hàng. Bảng ghi: `orders`, `order_items`. Mỗi đơn có tối đa 50 dòng hàng.

# 3. Quy tắc

- Một khách hàng có tối đa 3 đơn `NEW` cùng lúc.
- Giá trên đơn được chốt tại thời điểm tạo đơn, không đổi khi bảng giá cập nhật.
