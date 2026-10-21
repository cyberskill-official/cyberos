---
id: PKB-04
title: Quy trình Quản trị Tri thức & Phê duyệt Đề xuất (Knowledge Governance & Approvals)
project: Personal-KB
owner: Ryan Truong
status: active
tags: [governance, approval, proposals, occ, human-gate, pkb]
---

# 1. Triết Lý Thiết Kế: Spec-as-Truth & Human Gatekeeper

Trong hệ thống Personal-KB, tài liệu đặc tả là **Chân lý Duy nhất (Source of Truth)**. Để đảm bảo kho tri thức không bị đầu độc dữ liệu (Data Poisoning), nhiễm prompt injection từ người dùng hoặc ảo giác từ LLM:

1. **AI Agent KHÔNG BAO GIỜ có quyền ghi trực tiếp vào tài liệu gốc.**
2. **AI Agent CHỈ ĐƯỢC PHÉP tạo đề xuất (Knowledge Proposal) ở trạng thái PENDING.**
3. **Mọi thay đổi tài liệu gốc bắt buộc phải qua cổng phê duyệt của Con người (Human Gatekeeper).**

---

# 2. Cơ Cấu Lưu Trữ Staging File-Based (Proposal Store)

Đề xuất cập nhật được lưu dưới dạng file JSON độc lập tại:
```
knowledge/proposals/PROP-{timestamp}-{hash}.json
```

### Cấu trúc bản ghi `KbProposal`:
- `id`: Mã định danh đề xuất (ví dụ: `PROP-20261019183946-7589dc`).
- `spec_id`: Mã tài liệu chịu ảnh hưởng (ví dụ: `PKB-01`).
- `title`: Tiêu đề tóm tắt nội dung đề xuất.
- `action`: Loại hành động (`UPDATE_SECTION` | `CREATE_DOCUMENT` | `REPLACE_DOCUMENT`).
- `section`: Tên tiêu đề mục (heading) cần bổ sung hoặc cập nhật.
- `proposed_content`: Nội dung Markdown mới đề xuất.
- `rationale`: Căn cứ / Lý do giải trình việc đề xuất.
- `base_hash`: SHA-256 hash của tài liệu gốc tại thời điểm tạo đề xuất (phục vụ OCC).
- `status`: Trạng thái (`PENDING` | `APPROVED` | `REJECTED`).
- `created_at`: Thời điểm tạo (ISO 8601 UTC).
- `reviewed_at`: Thời điểm duyệt hoặc từ chối.
- `reviewed_by`: Tên người thực hiện duyệt.
- `review_note`: Ghi chú phản hồi khi từ chối đề xuất.

---

# 3. Bảo Vệ An Toàn & Optimistic Concurrency Control (OCC)

### 3.1 Chống Tấn Công Path Traversal
Hàm `resolve_spec_path` kiểm tra bắt buộc regex `^[A-Za-z0-9_.-]{1,64}$` và xác thực đường dẫn tuyệt đối phải nằm trong thư mục `knowledge/`. Mọi nỗ lực truy cập vượt ra ngoài thư mục gốc (`../`) đều bị chặn và ném ngoại lệ bảo mật `ValueError`.

### 3.2 Cơ Chế Kiểm Soát Đồng Thời Lạc Quan (OCC)
- Khi đề xuất được tạo, hệ thống tính toán SHA-256 hash của file spec gốc và lưu vào `base_hash`.
- Khi người dùng bấm Phê duyệt (Approve), hệ thống kiểm tra lại SHA-256 hash hiện tại của file spec.
- Nếu hash hiện tại khác `base_hash`, điều đó có nghĩa là tài liệu đã bị ai đó chỉnh sửa trong thời gian chờ duyệt. Hệ thống sẽ chặn thao tác và cảnh báo `ProposalConflictError (HTTP 409 Conflict)` để tránh ghi đè mất dữ liệu (Lost Update).

---

# 4. Vòng Đời Đề Xuất & Tự Động Re-ingestion

```
[ AI Agent / User ]
       |
       v (propose_kb_update / POST /api/v1/proposals)
+-----------------------+
|  Trạng thái: PENDING  | <--- Xuất hiện trên trang Web /approvals
+-----------------------+
       |
       +------------------------------------+
       |                                    |
(Bấm Duyệt / Approve)              (Bấm Từ chối / Reject)
       |                                    |
       v                                    v
+-----------------------+          +-----------------------+
| Trạng thái: APPROVED  |          | Trạng thái: REJECTED  |
+-----------------------+          +-----------------------+
| 1. Ghi đè Markdown    |          | 1. Lưu lý do từ chối  |
| 2. Đóng chunk cũ      |          | 2. Phản hồi cho Agent |
| 3. Nhúng chunk mới    |          +-----------------------+
| 4. Update DocumentStore
+-----------------------+
```

Khi được Phê duyệt, hàm `store.approve()` tự động gọi bộ máy `ingestion`:
- Cập nhật toàn văn tài liệu vào `DocumentStore`.
- Đóng các chunk cũ liên quan bằng cách gán `valid_to = now()`.
- Sinh vector embedding cho nội dung mới và nạp vào pgvector ngay lập tức, **người dùng và AI Agent có thể truy vấn thông tin mới tức thì mà không cần restart server**.
