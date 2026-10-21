---
id: PKB-GOTCHAS
title: "Personal-KB Agent Guardrails & Negative Constraints"
project: Personal-KB
memory_tier: reflective
status: APPROVED
author: "Senior Architect & QA Advisor"
version: "1.0.0"
last_updated: "2026-10-21"
---

# Personal-KB Agent Guardrails & Negative Constraints

Tài liệu này định nghĩa các **Ràng buộc phủ định (Negative Constraints)** và **Quy tắc an toàn (Guardrails)** áp dụng cho tất cả các AI Agent khi tương tác với kho tri thức Personal Knowledge Base (Personal-KB).

---

## 1. Ràng buộc Tác vụ & Phân quyền (Boundary & Permissions)

- **[FORBIDDEN] [NC-PKB-001] [Cấm Tự ý Sửa File Tài liệu Gốc]:**
  - **CẤM** AI Agent tự động ghi đè hoặc chỉnh sửa trực tiếp các file tài liệu Markdown trong thư mục `knowledge/`.
  - **BẮT BUỘC** mọi đề xuất bổ sung, sửa đổi tri thức phải thông qua công cụ MCP `propose_knowledge_update` để tạo đề xuất ở trạng thái `PENDING` chờ con người phê duyệt qua Web Portal (`/approvals`).

- **[FORBIDDEN] [NC-PKB-002] [Cấm Bịa đặt Nghiệp vụ (Spec-as-Truth)]:**
  - **CẤM** Agent tự suy đoán công thức tính lương, trạng thái đơn từ, mã lỗi API hoặc quy định hệ thống từ dữ liệu huấn luyện chung của mô hình LLM.
  - **BẮT BUỘC** trích dẫn nguồn mã Spec ID (ví dụ: `[HR-M04]`, `[HR-M01]`, `[PKB-01]`) ở mỗi khẳng định nghiệp vụ. Nếu kho tri thức chưa có quy định, Agent phải tuyên bố rõ: *"Hệ thống chưa có Spec quy định nội dung này"*.

---

## 2. Ràng buộc Hiệu quả Ngữ cảnh (Context & Token Efficiency)

- **[FORBIDDEN] [NC-PKB-010] [Cấm Nhồi nhét Tài liệu Thô (Context Bloat)]:**
  - **CẤM** dump toàn bộ tài liệu spec dài hàng ngàn dòng vào context của Agent khi người dùng chỉ hỏi về một logic hẹp hoặc cần kiểm tra ràng buộc.
  - **BẮT BUỘC** áp dụng **Luật Top-3 Hard Limit**: Chỉ inject tối đa 3 Negative Constraints hoặc 3 Chunks liên quan trực tiếp nhất đến tác vụ hiện tại để giữ Context Window luôn tinh gọn, chống Lost-in-the-Middle.

- **[FORBIDDEN] [NC-PKB-011] [Bảo vệ Thông tin Nhạy cảm]:**
  - **CẤM** hiển thị hoặc lưu trữ API keys, Supabase JWT Secrets, mật khẩu Database PostgreSQL hoặc Qdrant API keys vào response của chat hoặc nội dung tài liệu đề xuất.
