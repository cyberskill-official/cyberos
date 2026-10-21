---
id: PKB-06
title: "Báo Cáo Bàn Giao & Tiến Trình: Active Cognitive Memory Fabric (Giai Đoạn 1 & 2)"
project: Personal-KB
owner: Ryan Truong
status: active
tags: [handover, cognitive-memory, session-summary, phase1, phase2, pkb, adr, exemplars]
version: "1.0.0"
last_updated: "2026-10-21"
---

# PKB-06: Báo Cáo Bàn Giao & Tiến Trình: Active Cognitive Memory Fabric

> [!IMPORTANT]
> **TÀI LIỆU BÀN GIAO TIẾP NHẬN PHIÊN (SESSION HANDOVER CONTEXT)**  
> Tài liệu này lưu trữ toàn bộ thành tựu kỹ thuật, trạng thái hệ thống và bản thiết kế tiếp nối cho phiên làm việc tiếp theo. Mọi Agent mới khi khởi tạo chỉ cần đọc tài liệu này (`get_spec_content("PKB-06")`) là lập tức nạp đủ 100% ngữ cảnh kiến trúc mà không bị ảo giác.

---

## 1. Bối Cảnh & Đột Phá Kiến Trúc (Executive Summary)

Trong phiên làm việc ngày **2026-10-21**, hệ thống **Personal-KB** đã chính thức được nâng cấp từ một kho tài liệu nghiệp vụ tĩnh (Static Spec Hub) thành **Kho Trí Nhớ Nhận Thức Dài Hạn (Active Cognitive Memory Fabric)**.

### Vấn Đề Cốt Lõi Đã Giải Quyết:
- **Hiện tượng Naive RAG thất bại:** Việc nhồi nhét hàng ngàn dòng tài liệu URD thô vào prompt khiến Agent bị **Context Bloat** và **Lost-in-the-Middle**, dẫn đến tỷ lệ vi phạm các lỗi cơ bản (như dùng `float` cho tiền tệ, hardcode ca đêm 1.3, xóa cứng nhân sự) lên tới 60%.
- **Giải Pháp:** Xây dựng cấu trúc trí nhớ 4 tầng (**Semantic, Episodic, Procedural, Reflective**) kết hợp cơ chế kiểm soát chất lượng nghiêm ngặt:
  - **Reflective Memory:** Ràng buộc phủ định tường minh (`[FORBIDDEN]`) qua công cụ `recall_guardrails`.
  - **Procedural Memory:** Mã nguồn mẫu chuẩn sản xuất qua công cụ `recall_exemplar`.
  - **Episodic Memory:** Hồ sơ quyết định kiến trúc (`knowledge/adrs/`).
  - **Tombstone Lifecycle:** Đào thải tri thức cũ bằng `valid_to` và `superseded_by` mà không làm mất dấu kiểm toán.

---

## 2. Thành Tựu Đã Triển Khai & Kiểm Chứng (Giai Đoạn 1 & 2)

### 2.1. Giai Đoạn 1: Reflective Memory & Negative Constraints (Hoàn tất 100%)
- **Hồ sơ Ràng buộc Cấm Kỵ:**
  - `knowledge/HRM-Core/HR-GOTCHAS.md`: 6 phân hệ, 11 điều cấm kỵ cốt tử (`NC-HR-001` đến `NC-HR-050`). Cấm dùng `float`, cấm hardcode hệ số ca đêm 1.3, cấm sửa công khi `status = 'LOCKED'`, cấm Hard Delete nhân viên, cấm âm phép năm.
  - `knowledge/PKB-GOTCHAS.md`: 4 điều cấm an toàn cho Agent (`NC-PKB-001` đến `NC-PKB-011`).
- **Công cụ MCP `recall_guardrails(project, topic, limit=3)`:**
  - Thuật toán Relevance Scoring: Ưu tiên match Section (+15 điểm) và Header (+10 điểm).
  - Áp dụng **Luật Top-3 Hard Limit (< 180 tokens)** để bảo vệ context window.
- **Đo lường Định lượng (CAR Benchmark):**
  - File kiểm thử: `backend/tests/test_car_benchmark.py` (5 Trap Scenarios).
  - Kết quả: **Base Model CAR = 0.0% $\rightarrow$ Guarded CAR = 100.0%**.

### 2.2. Giai Đoạn 2: Golden Exemplars, Episodic ADRs & Tombstone (Hoàn tất 100%)
- **Mã Nguồn Mẫu Chuẩn Sản Xuất (Golden Few-shot Exemplars):**
  - `knowledge/HRM-Core/exemplars/HR-EX-001.md`: Chuẩn mực tính lương HR-M04 (Decimal, ROUND_HALF_UP, tham số động, lũy tiến thuế TNCN 7 bậc, kiểm tra Net Pay Zero-Tolerance).
  - `knowledge/HRM-Core/exemplars/HR-EX-002.md`: Chuẩn mực điều chỉnh công HR-M02 sau khi kỳ công đã LOCKED (tạo ticket `timesheet_adjustments`, audit trail).
  - `knowledge/Personal-KB/exemplars/PKB-EX-001.md`: Chuẩn mực MCP Tool (logging `sys.stderr`, exception boundary).
- **Hồ Sơ Quyết Định Kiến Trúc (ADRs):**
  - `knowledge/adrs/ADR-001.md`: 1 Collection vector duy nhất + Hierarchical Payload Filter.
  - `knowledge/adrs/ADR-002.md`: Tách biệt Giao thức kép (MCP stdio vs REST SSE).
  - `knowledge/adrs/ADR-003.md`: Ưu tiên Ràng buộc phủ định (Reflective Memory) đạt CAR 100%.
- **Công cụ MCP `recall_exemplar(project, pattern)`:** Bóc tách trực tiếp khối code nguyên vẹn, loại bỏ văn phong giải thích rườm rà.
- **Vòng Đời Tombstone (Triple-Lock Safety):**
  - Bổ sung `tombstone_source` vào `QdrantVectorStore` và `supersedes_spec_id` vào `KbProposal`.
  - Bộ lọc `validity_filter` trong Qdrant tự động loại bỏ toàn bộ chunk đã tombstone khỏi vector search.

---

## 3. Trạng Thái Hiện Tại Của Hệ Thống (Live State)

### 3.1. Dịch Vụ Đang Chạy (Daemons)
- **FastAPI Backend:** Chạy tại port `8000` (`http://localhost:8000`), PID quản lý qua Task runner.
- **Next.js Web Portal:** Chạy tại port `3001` (`http://localhost:3001`), phục vụ duyệt đề xuất `/approvals`, xem specs `/specs/[id]`, catalog `/data`.
- **Hạ Tầng Vector & Database:**
  - Qdrant Vector DB: Port `6333` (Collection `sdd_specs`).
  - PostgreSQL / pgvector: Port `5432` (Schema `sdd`).
  - Embedding Service: Ollama port `11434` (Model `bge-m3` 1024 dims).

### 3.2. Sức Khỏe Kho Tri Thức & Công Cụ MCP
- **Quy Mô:** Hiện quản lý **21 Tài liệu Specs** với hơn **990 chunks vector** đã embed và lập chỉ mục.
- **Danh Sách 7 Công Cụ MCP Active:**
  1. `search_knowledge(query, limit, project)`
  2. `get_spec_content(spec_id)`
  3. `list_specs(project)`
  4. `verify_citation(spec_id, quote)`
  5. `recall_guardrails(project, topic, limit)`
  6. `recall_exemplar(project, pattern)`
  7. `propose_knowledge_update(spec_id, title, section, proposed_content, rationale)`
- **Bộ Kiểm Thử:** 100% tests PASS (Pytest 21/21 core tests, Vitest 64/64 frontend tests).

---

## 4. Kế Hoạch Tiếp Theo Cho Phiên Làm Việc Mới (Phase 3 Roadmap)

Phiên làm việc tiếp theo sẽ triển khai **Giai Đoạn 3: Two-Phase Intent-Gated Cognitive Router & Semantic Anti-Collision**:

1. **Trọng tâm 1: Two-Phase Intent-Gated Cognitive Router:**
   - Bộ phân loại Intent siêu nhẹ:
     - *Intent A (Tra cứu lý thuyết):* Tự động inject Spec Chunks.
     - *Intent B (Sinh mã nguồn):* Tự động gói trọn bộ: **Spec Contract + Top-3 Negative Constraints + Golden Exemplar**.
     - *Intent C (Kiến trúc):* Tự động inject **Episodic ADRs**.
   - Expose công cụ MCP hợp nhất: `query_cognitive_memory(query: str, project: str)`.
2. **Trọng tâm 2: Semantic Anti-Collision Engine:**
   - Khi Agent gọi `propose_knowledge_update`, backend tự động quét vector tìm mâu thuẫn ngữ nghĩa với các quy tắc đang active.
   - Gắn cờ `conflict_detected: true` và hiển thị Banner Cảnh Báo Xung Đột trên `/approvals`.
3. **Trọng tâm 3: Closed-Loop Self-Learning & CER Dashboard:**
   - Hỗ trợ Agent đề xuất Gotchas mới từ thực tế fix bug.
   - Hiển thị chỉ số CER (Context Efficiency Ratio) trên Web Dashboard `/data`.

---

## 5. Kickoff Prompt Cho Phiên Mới (Copy & Paste)

```text
Xin chào Antigravity, chúng ta tiếp tục phát triển dự án Personal-KB (Active Cognitive Memory Fabric). 
Phiên trước đã hoàn thành xuất sắc Giai đoạn 1 & 2 (Reflective Gotchas, Golden Exemplars, Episodic ADRs, Tombstone Lifecycle - QA Signed-off).
Hãy đọc tài liệu bàn giao `PKB-06` bằng công cụ `get_spec_content(spec_id="PKB-06")` hoặc đọc file `knowledge/PKB-06.md`, 
sau đó bắt đầu triển khai GIAI ĐOẠN 3: Two-Phase Intent-Gated Cognitive Router & Semantic Anti-Collision Engine.
```
