# 1. Tổng quan

Quy trình giao hàng của cửa hàng mẫu. Đơn `CONFIRMED` được giao cho đơn vị vận chuyển trong ngày làm việc kế tiếp.

# 2. Trạng thái

- `SHIPPING`: đã bàn giao cho đơn vị vận chuyển.
- `DELIVERED`: khách đã ký nhận.
- `RETURNED`: giao thất bại 2 lần thì hoàn về kho.

# 3. Phí giao hàng

Miễn phí giao hàng cho đơn từ 500.000 VND trở lên; dưới mức này phí cố định 30.000 VND.
