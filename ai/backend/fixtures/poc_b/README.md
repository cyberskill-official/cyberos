# Fixture PoC-B (mock)

Dữ liệu giả cho connector `fixture` (PoC-B, #297). Không phải tài liệu thật của dự án hay khách hàng nào.

- `manifest.yaml`: các tài liệu, id hiển thị, ACL, URL giả.
- `members.yaml`: thành viên của từng nhóm quyền (repo, nhóm Drive).
- Chuỗi `CANARY-7f3a9c2e51d4` chỉ có trong tài liệu hạn chế. Dùng để quét rò rỉ, không được xuất hiện trong câu trả lời,
  API, cache, tóm tắt phiên hay log của người không có quyền.

Thư mục này nằm ngoài `mock_data/` để không bao giờ bị ingest như một spec SDD công khai.
