<!-- BEGIN PERSONAL-KB GROUNDING RULES -->
## Quy tắc Tra cứu Tri thức & Trí nhớ Hệ thống (Personal Knowledge Base Grounding)

Toàn bộ thông số kiến trúc, quy trình nghiệp vụ và logic hệ thống (HRM-Core, MyNotch, CyberOS, v.v.) được quản lý tập trung tại kho tri thức **Personal-KB** (kết nối qua MCP Server `personal-kb` hoặc REST API `http://localhost:8000/api/v1/agent/tools/search`).

1. **Nguyên tắc Chân lý Duy nhất (Spec-as-Truth & Zero-Hallucination):**
   - TUYỆT ĐỐI KHÔNG tự bịa ra công thức tính lương, trạng thái đơn từ, mã lỗi API hoặc quy định hệ thống từ kiến thức chung của LLM.
   - MỌI khẳng định kỹ thuật/nghiệp vụ bắt buộc phải được đối soát từ nội dung tài liệu trả về. Nếu kho tri thức chưa có, BẮT BUỘC tuyên bố rõ: *"Hệ thống chưa có Spec quy định nội dung này"*, không được phỏng đoán.
2. **Quy tắc Tra cứu Trước khi Trả lời (Retrieve-Before-Answering):**
   - Khi người dùng hỏi về bất kỳ nghiệp vụ, công thức tính toán hoặc luồng quy trình của dự án nào: BẮT BUỘC gọi MCP tool `search_knowledge(query="...", project="...")` hoặc `get_spec_content(spec_id="...")` TRƯỚC TIÊN để nạp dữ liệu vào context trước khi trả lời.
   - Các mã dự án chính hiện có trong kho: `HRM-Core`, `MyNotch`, `Personal-KB`.
3. **Bắt buộc Trích dẫn Nguồn gốc (Citation Mandate):**
   - Mọi câu trả lời nghiệp vụ phải kèm mã Spec ID ở cuối câu hoặc đoạn (ví dụ: `[HR-M04]`, `[HR-M01]`, `[PKB-01]`).
4. **Phân quyền Bộ nhớ & Cơ chế Chống Trùng lặp (Memory Boundary & Deduplication):**
   - AI được toàn quyền đọc (`search_knowledge`, `get_spec_content`, `list_specs`).
   - AI TUYỆT ĐỐI KHÔNG tự ý chỉnh sửa file tài liệu gốc. Khi phát hiện thông tin mới cần lưu trữ hoặc người dùng yêu cầu cập nhật, AI chỉ được dùng tool `propose_knowledge_update` để tạo đề xuất chờ duyệt (PENDING) qua Human Gate.
   - Hệ thống tự động từ chối nếu có đề xuất trùng lặp đang chờ duyệt hoặc nội dung đã có trong tài liệu gốc. Agent BẮT BUỘC phải tra cứu kiểm tra trước khi tạo đề xuất.
5. **Quy tắc Kiểm tra Ràng buộc Phủ định (Reflective Guardrails First):**
   - TRƯỚC KHI viết mã nguồn, thiết kế database, hoặc triển khai hàm tính toán cho bất kỳ dự án nào (đặc biệt là tính lương, chấm công, nghỉ phép trong `HRM-Core`): BẮT BUỘC gọi MCP tool `recall_guardrails(project="...", topic="...")` để nạp các **Negative Constraints (Cấm kỵ kỹ thuật)** vào ngữ cảnh.
   - TUYỆT ĐỐI TUÂN THỦ 100% các điều cấm kỵ được gắn nhãn `[FORBIDDEN]` (ví dụ: cấm dùng `float` cho tiền tệ, cấm hardcode hệ số luật định, cấm hard delete nhân sự, cấm sửa công khi đã khóa sổ).
<!-- END PERSONAL-KB GROUNDING RULES -->
