"""Model Context Protocol (MCP) server implementation for Personal-KB.

Exposes tools and resources for AI agents (Cursor, Claude Desktop, Antigravity, etc.)
over standard Model Context Protocol.
"""

import hashlib
import json
import logging
import re

from mcp.server.mcpserver import MCPServer

from cyberos_ai.services.chunking import parse_frontmatter
from cyberos_ai.tools.base import ToolContext

log = logging.getLogger(__name__)


def _normalize_ws(text: str) -> str:
    """Normalize whitespace and lowercase for reliable fuzzy/whitespace-tolerant quote matching."""
    return re.sub(r"\s+", " ", text).strip().lower()


def _find_heading(content: str, quote: str) -> str:
    """Find the nearest markdown heading above the quote occurrence."""
    norm_content = _normalize_ws(content)
    norm_quote = _normalize_ws(quote)
    idx = norm_content.find(norm_quote)
    if idx == -1:
        return "N/A"
    # Search backwards in raw content for the nearest header line (# ...)
    lines = content.splitlines()
    curr_heading = "Top of Document"
    running_len = 0
    for line in lines:
        stripped = line.strip()
        if stripped.startswith("#"):
            curr_heading = stripped.lstrip("#").strip()
        running_len += len(_normalize_ws(line)) + 1
        if running_len >= idx:
            break
    return curr_heading


class _MCPContextHolder:
    def __init__(self) -> None:
        self.ctx: ToolContext | None = None

    def get(self) -> ToolContext:
        if self.ctx is None:
            raise RuntimeError("MCP server ToolContext is not initialized. Call setup_mcp_context(ctx) first.")
        return self.ctx


_context_holder = _MCPContextHolder()


def setup_mcp_context(ctx: ToolContext) -> None:
    """Inject runtime ToolContext (retriever, documents) into the MCP server."""
    _context_holder.ctx = ctx


def create_mcp_server() -> MCPServer:
    """Build and configure the MCPServer instance with tools and resources."""
    server = MCPServer(
        name="personal-kb",
        version="0.1.0",
        instructions="Personal Knowledge Base (Personal-KB) MCP Server for searching and reading system specs.",
    )

    @server.tool(
        name="search_knowledge",
        description=(
            "Tìm kiếm ngữ nghĩa và quan hệ trong kho tri thức tài liệu đặc tả nghiệp vụ (Personal-KB). "
            "Trả về các đoạn trích có điểm tương đồng cao nhất kèm tiêu đề mục và mã Spec ID. "
            "Có thể chỉ định 'project' để thu hẹp phạm vi tìm kiếm (ví dụ: 'HRM-Core', 'MyNotch', 'Personal-KB')."
        ),
    )
    async def search_knowledge(query: str, limit: int = 5, project: str = "") -> str:
        """Search knowledge base with hybrid retrieval."""
        ctx = _context_holder.get()
        if not query or not query.strip():
            return "Lỗi: Query không được để trống."

        proj_filter = project.strip() if project and project.strip() and project.strip().upper() != "ALL" else None
        try:
            results = await ctx.retriever.search(query.strip(), project_id=proj_filter)
        except TypeError:
            results = await ctx.retriever.search(query.strip())
        if not results:
            proj_info = f" trong dự án '{project}'" if proj_filter else ""
            return f"Không tìm thấy tài liệu nào liên quan đến: '{query}'{proj_info}"

        # Limit results if requested
        active_results = results[:limit]
        spec_ids = {spec_id for r in active_results for spec_id in r.spec_ids}
        titles: dict[str, str] = {}
        if ctx.documents:
            for s_id in sorted(spec_ids):
                try:
                    doc = await ctx.documents.get(s_id)
                    if doc and doc.title:
                        titles[s_id] = doc.title
                except Exception:
                    continue

        # Base frontend URL for clickable links
        frontend_url = "http://localhost:3000"
        if hasattr(ctx, "settings") and ctx.settings and getattr(ctx.settings, "frontend_base_url", None):
            frontend_url = ctx.settings.frontend_base_url.rstrip("/")

        lines = [f"Kết quả tra cứu cho query: '{query}' ({len(active_results)} kết quả):"]
        for i, r in enumerate(active_results, 1):
            where = f" > {' > '.join(r.headings)}" if r.headings else ""
            spec_names = ", ".join(f"{s} («{titles[s]}»)" if titles.get(s) else s for s in r.spec_ids)
            deep_links = ", ".join(f"{frontend_url}/specs/{s}" for s in r.spec_ids)
            resources = ", ".join(f"spec://{s}" for s in r.spec_ids)
            lines.append(
                f"[{i}] [{spec_names} | Nguồn: {r.source} | Điểm: {r.score:.2f}]{where}\n"
                f"Trích dẫn: {r.text}\n"
                f"🔗 Link xem nguồn: {deep_links} | 📦 Resource: {resources}"
            )

        return "\n\n".join(lines)

    @server.tool(
        name="verify_citation",
        description=(
            "Xác minh tính xác thực và nguồn gốc của một trích dẫn (quote/claim) đối chiếu với tài liệu Spec gốc. "
            "Kiểm tra xem nội dung trích dẫn có thực sự tồn tại trong tài liệu hay không, trích xuất heading chứa "
            "đoạn văn bản đó, trạng thái tài liệu và SHA-256 hash để làm bằng chứng kiểm toán (Audit Trail)."
        ),
    )
    async def verify_citation(spec_id: str, quote: str) -> str:
        """Verify citation snippet against the authoritative spec document."""
        ctx = _context_holder.get()
        s_id = spec_id.strip()
        q = quote.strip()
        if not s_id or not q:
            return "Lỗi: spec_id và quote không được để trống."

        doc = await ctx.documents.get(s_id)
        if doc is None:
            return f"❌ THẤT BẠI: Tài liệu '{s_id}' không tồn tại trong kho tri thức."

        meta, _ = parse_frontmatter(doc.content)
        status = meta.get("status") or "active"
        owner = meta.get("owner") or meta.get("author") or "N/A"
        content_hash = hashlib.sha256(doc.content.encode("utf-8")).hexdigest()

        matched = _normalize_ws(q) in _normalize_ws(doc.content)
        heading = _find_heading(doc.content, q) if matched else "N/A"

        frontend_url = "http://localhost:3000"
        if hasattr(ctx, "settings") and ctx.settings and getattr(ctx.settings, "frontend_base_url", None):
            frontend_url = ctx.settings.frontend_base_url.rstrip("/")
        view_url = f"{frontend_url}/specs/{s_id}"

        result = {
            "verified": matched,
            "spec_id": s_id,
            "title": doc.title or s_id,
            "status": status,
            "owner": owner,
            "section_heading": heading,
            "content_hash": content_hash,
            "view_url": view_url,
            "resource_uri": f"spec://{s_id}",
        }

        if matched:
            verdict = (
                f"✅ XÁC THỰC THÀNH CÔNG [HỢP LỆ]\n"
                f"- Tài liệu: {s_id} — {doc.title} (Trạng thái: {status})\n"
                f"- Mục chứa trích dẫn: {heading}\n"
                f"- Hash toàn vẹn (SHA-256): {content_hash[:16]}...\n"
                f"- Link xem trực tiếp: {view_url}\n"
                f"- Resource: spec://{s_id}"
            )
        else:
            verdict = (
                f"⚠️ CẢNH BÁO: Trích dẫn không tìm thấy trong tài liệu {s_id}!\n"
                f"- Tài liệu tồn tại: Có ({doc.title})\n"
                f"- Nội dung đối soát: Không tìm thấy đoạn trích '{q}' trong văn bản gốc.\n"
                f"- Link đối chiếu: {view_url}"
            )

        return verdict + "\n\n" + json.dumps(result, ensure_ascii=False, indent=2)

    @server.tool(
        name="get_spec_content",
        description=(
            "Đọc nguyên văn toàn bộ 100% nội dung (bảng biểu, quy tắc, code) của một tài liệu "
            "Spec Markdown theo spec_id (Ví dụ: HR-M01, HR-M02, SPC-1)."
        ),
    )
    async def get_spec_content(spec_id: str) -> str:
        """Get full spec markdown content."""
        ctx = _context_holder.get()
        s_id = spec_id.strip()
        if not s_id:
            return "Lỗi: spec_id không được để trống."

        doc = await ctx.documents.get(s_id)
        if doc is None:
            return f"Không tìm thấy tài liệu {s_id} trong kho tri thức."

        return f"# {doc.spec_id} — {doc.title}\n\n{doc.content}"

    @server.tool(
        name="list_specs",
        description=(
            "Liệt kê danh mục tất cả các tài liệu đặc tả (Spec) hiện có trong kho tri thức kèm mã ID, tiêu đề, "
            "dự án, tác giả/owner và trạng thái. Có thể lọc theo tham số 'project' (ví dụ: 'HRM-Core', 'MyNotch', 'Personal-KB')."
        ),
    )
    async def list_specs(project: str = "") -> str:
        """List all available specs in the knowledge base."""
        ctx = _context_holder.get()
        docs = await ctx.documents.all()
        if not docs:
            return "Kho tri thức hiện chưa có tài liệu nào."

        proj_filter = project.strip() if project and project.strip() and project.strip().upper() != "ALL" else None
        lines = [f"Danh mục tài liệu trong kho tri thức ({len(docs)} tài liệu):"]
        for doc in docs:
            meta, _ = parse_frontmatter(doc.content)
            owner = meta.get("owner") or meta.get("author") or "N/A"
            status = meta.get("status") or "active"
            doc_proj = meta.get("project") or meta.get("project_id") or ""
            if not doc_proj:
                stem = doc.spec_id.upper()
                if stem.startswith("HR-") or stem.startswith("HRM-"):
                    doc_proj = "HRM-Core"
                elif stem.startswith("MYNOTCH-"):
                    doc_proj = "MyNotch"
                else:
                    doc_proj = "Personal-KB"

            if proj_filter and doc_proj.lower() != proj_filter.lower():
                continue

            lines.append(f"- **{doc.spec_id}** [Dự án: {doc_proj}]: {doc.title or doc.spec_id} (Tác giả: {owner} | Trạng thái: {status})")

        return "\n".join(lines)

    @server.tool(
        name="recall_guardrails",
        description=(
            "Truy xuất các Ràng buộc phủ định (Negative Constraints) và Cạm bẫy kiến trúc (Gotchas) "
            "bắt buộc phải tuân thủ cho một dự án cụ thể ('HRM-Core', 'Personal-KB', 'MyNotch'). "
            "Dùng TRƯỚC KHI sinh mã nguồn, viết hàm tính toán, hoặc thiết kế schema/API. "
            "Có thể chỉ định 'topic' (ví dụ: 'payroll', 'timesheet', 'leave', 'employee', 'general') "
            "để thu hẹp phạm vi. Luôn áp dụng luật Top-3 Hard Limit để bảo vệ Context Window."
        ),
    )
    async def recall_guardrails(project: str, topic: str = "", limit: int = 3) -> str:
        """Recall top negative constraints and architectural guardrails for a project."""
        ctx = _context_holder.get()
        p = project.strip().upper()
        if not p:
            return "Lỗi: Tham số 'project' không được để trống (ví dụ: 'HRM-Core', 'Personal-KB')."

        # Determine target spec_id for guardrails
        target_spec_id = (
            "HR-GOTCHAS"
            if ("HR" in p or "HRM" in p)
            else "PKB-GOTCHAS"
            if ("PKB" in p or "PERSONAL" in p)
            else None
        )

        if not target_spec_id and ctx.documents:
            all_docs = await ctx.documents.all()
            for doc in all_docs:
                if "GOTCHA" in doc.spec_id.upper() or "GUARDRAIL" in doc.spec_id.upper():
                    meta, _ = parse_frontmatter(doc.content)
                    doc_proj = (meta.get("project") or meta.get("project_id") or "").upper()
                    if p in doc_proj or doc_proj in p:
                        target_spec_id = doc.spec_id
                        break

        if not target_spec_id:
            return f"Hiện tại chưa có tài liệu Guardrails/Gotchas được cấu hình cho dự án '{project}'."

        doc = await ctx.documents.get(target_spec_id)
        if not doc:
            return f"Không tìm thấy tài liệu guardrails '{target_spec_id}' trong kho tri thức."

        # Parse constraints from doc.content
        lines = doc.content.splitlines()
        constraints: list[dict[str, any]] = []
        current_section = "General"
        current_item: dict[str, any] | None = None

        for line in lines:
            stripped = line.strip()
            if stripped.startswith("## "):
                current_section = stripped.lstrip("#").strip()
            elif stripped.startswith("- **[FORBIDDEN]"):
                if current_item:
                    constraints.append(current_item)
                current_item = {
                    "section": current_section,
                    "header": stripped,
                    "body": [],
                }
            elif current_item and stripped.startswith("- "):
                current_item["body"].append(stripped)
            elif current_item and not stripped.startswith("#"):
                if stripped:
                    current_item["body"].append(stripped)

        if current_item:
            constraints.append(current_item)

        # Filter by topic if provided
        t = topic.strip().lower()
        topic_map = {
            "payroll": ["lương", "m04", "payroll", "thuế", "bảo hiểm", "decimal", "float", "nc-hr-04", "nc-hr-001"],
            "timesheet": ["chấm công", "m02", "timesheet", "ca đêm", "khóa sổ", "locked", "nc-hr-02"],
            "leave": ["phép", "m03", "leave", "nghỉ", "đơn", "nc-hr-03"],
            "employee": ["nhân sự", "hồ sơ", "m01", "hợp đồng", "delete", "soft delete", "nc-hr-01"],
            "general": ["chung", "cross-cutting", "sql", "float", "timezone", "nc-hr-00"],
        }

        scored_constraints: list[tuple[int, dict[str, any]]] = []
        if t:
            match_keywords = topic_map.get(t, [t])
            for c in constraints:
                score = 0
                sec_lower = c["section"].lower()
                hdr_lower = c["header"].lower()
                body_lower = " ".join(c["body"]).lower()

                for kw in match_keywords:
                    if kw in sec_lower:
                        score += 15
                    if kw in hdr_lower:
                        score += 10
                    if kw in body_lower:
                        score += 2

                if score > 0:
                    scored_constraints.append((score, c))

            scored_constraints.sort(key=lambda x: x[0], reverse=True)
            filtered = [c for _, c in scored_constraints]
        else:
            filtered = constraints

        if not filtered and t:
            filtered = constraints

        # Apply hard limit (default 3)
        max_items = max(1, min(limit, 5))
        selected = filtered[:max_items]

        out = [
            f"🛡️ [REFLECTIVE MEMORY] ACTIVE GUARDRAILS & NEGATIVE CONSTRAINTS",
            f"Dự án: {project} | Nguồn: {target_spec_id} | Chủ đề: {topic or 'Toàn dự án'}",
            f"Số lượng áp dụng: {len(selected)} (Áp dụng luật Top-3 Hard Limit để bảo vệ Context Window)\n",
        ]

        for idx, item in enumerate(selected, 1):
            out.append(f"[{idx}] {item['header']}")
            for b in item["body"]:
                out.append(f"    {b}")
            out.append("")

        out.append("⚠️ BẮT BUỘC: Mọi mã nguồn hoặc thiết kế phải tuân thủ 100% các điều cấm trên. Không vi phạm.")
        return "\n".join(out)

    @server.tool(
        name="recall_exemplar",
        description=(
            "Truy xuất Mã nguồn Mẫu Chuẩn mực (Golden Few-Shot Exemplar) phục vụ sinh code và triển khai. "
            "Dùng khi Agent cần viết code (tính lương, chấm công, viết MCP tool, v.v.) để tham chiếu "
            "mã nguồn mẫu chuẩn sản xuất (Production-Grade Code) thay vì tự suy đoán. "
            "Tham số: 'project' (ví dụ: 'HRM-Core', 'Personal-KB') và 'pattern' (ví dụ: 'payroll', 'timesheet', 'mcp')."
        ),
    )
    async def recall_exemplar(project: str, pattern: str = "") -> str:
        """Retrieve production-grade code exemplars for implementation guidance."""
        ctx = _context_holder.get()
        p = project.strip().upper()
        if not p:
            return "Lỗi: Tham số 'project' không được để trống (ví dụ: 'HRM-Core', 'Personal-KB')."

        target_spec_id = None
        pat = pattern.strip().lower()

        # Pattern mapping for HRM-Core
        if "HR" in p or "HRM" in p:
            if any(k in pat for k in ["payroll", "lương", "salary", "pit", "tax", "ex-001"]):
                target_spec_id = "HR-EX-001"
            elif any(k in pat for k in ["timesheet", "chấm công", "locked", "adjustment", "ca kíp", "ex-002"]):
                target_spec_id = "HR-EX-002"
            else:
                target_spec_id = "HR-EX-001"  # Default exemplar for HRM

        # Pattern mapping for Personal-KB
        elif "PERSONAL" in p or "PKB" in p:
            if any(k in pat for k in ["mcp", "tool", "server", "ex-001"]):
                target_spec_id = "PKB-EX-001"
            else:
                target_spec_id = "PKB-EX-001"

        if not target_spec_id and ctx.documents:
            all_docs = await ctx.documents.all()
            for doc in all_docs:
                if "EX-" in doc.spec_id.upper() or "EXEMPLAR" in doc.spec_id.upper():
                    meta, _ = parse_frontmatter(doc.content)
                    doc_proj = (meta.get("project") or meta.get("project_id") or "").upper()
                    if p in doc_proj or doc_proj in p:
                        target_spec_id = doc.spec_id
                        break

        if not target_spec_id:
            return f"Không tìm thấy Golden Exemplar nào cho dự án '{project}' với pattern '{pattern}'."

        doc = await ctx.documents.get(target_spec_id)
        if not doc:
            return f"Tài liệu Exemplar '{target_spec_id}' không tồn tại trong kho tri thức."

        meta, body = parse_frontmatter(doc.content)
        language = meta.get("language") or "python"

        # Extract code block if present
        code_match = re.search(r"```[a-zA-Z]*\n(.*?)```", body, re.DOTALL)
        code_content = code_match.group(1).strip() if code_match else body.strip()

        # Format clean, high-signal response
        lines = [
            f"📦 [GOLDEN EXEMPLAR] MÃ NGUỒN MẪU CHUẨN MỰC: {doc.title or target_spec_id}",
            f"- Mã tài liệu: {target_spec_id} | Dự án: {meta.get('project', project)} | Ngôn ngữ: {language}",
            f"- Tầng trí nhớ: Procedural Memory (Production Pattern)",
            f"",
            f"```{language}",
            code_content,
            f"```",
            f"",
            f"💡 HƯỚNG DẪN DÀNH CHO AGENT:",
            f"- Hãy đối chiếu logic, cấu trúc type hints và các ràng buộc phủ định trong đoạn code mẫu trên.",
            f"- Áp dụng trực tiếp vào giải pháp của bạn; không tự ý hạ cấp sang kiểu dữ liệu kém an toàn (như float).",
        ]
        return "\n".join(lines)

    @server.tool(
        name="propose_knowledge_update",
        description=(
            "Đề xuất cập nhật hoặc bổ sung tri thức mới vào tài liệu Spec (tạo proposal ở trạng thái PENDING cho con người duyệt). "
            "LƯU Ý QUAN TRỌNG: Hệ thống có cơ chế Chống trùng lặp (Deduplication). Nếu nội dung đã có trong tài liệu gốc "
            "hoặc đã có đề xuất tương tự đang chờ duyệt / đã duyệt, yêu cầu sẽ bị từ chối. "
            "Agent BẮT BUỘC nên gọi 'search_knowledge' hoặc 'get_spec_content' để kiểm tra trước xem nội dung đã có chưa."
        ),
    )
    async def propose_knowledge_update(
        spec_id: str,
        title: str,
        proposed_content: str,
        rationale: str,
        section: str = "",
    ) -> str:
        """Create a knowledge update proposal for human approval."""
        from cyberos_ai.services.proposals import DuplicateProposalError, ProposalStore
        store = ProposalStore()
        try:
            prop = store.create(
                spec_id=spec_id.strip(),
                title=title.strip(),
                section=section.strip(),
                proposed_content=proposed_content.strip(),
                rationale=rationale.strip(),
            )
            return (
                f"✅ ĐÃ TẠO ĐỀ XUẤT CẬP NHẬT TRI THỨC:\n"
                f"- Mã đề xuất: {prop.id}\n"
                f"- Tài liệu: {prop.spec_id}\n"
                f"- Tiêu đề: {prop.title}\n"
                f"- Mục cập nhật: {prop.section or 'Toàn văn'}\n"
                f"- Trạng thái: {prop.status} (Chờ phê duyệt tại giao diện /approvals)\n"
                f"- Lý do: {prop.rationale}"
            )
        except DuplicateProposalError as exc:
            return (
                f"⚠️ TỪ CHỐI TẠO ĐỀ XUẤT (TRÙNG LẶP NỘI DUNG):\n"
                f"- {exc}\n"
                f"- Hướng dẫn: Đề xuất này đã tồn tại hoặc đã được xử lý. Agent không cần lặp lại yêu cầu."
            )

    @server.resource(
        "spec://{spec_id}",
        mime_type="text/markdown",
        description="Đọc trực tiếp nội dung nguyên văn tài liệu spec qua URI scheme spec://{spec_id}",
    )
    async def read_spec_resource(spec_id: str) -> str:
        """Resource handler for spec://{spec_id}."""
        ctx = _context_holder.get()
        doc = await ctx.documents.get(spec_id)
        if doc is None:
            raise ValueError(f"Tài liệu {spec_id} không tồn tại.")
        return doc.content

    return server


_global_mcp_server: MCPServer | None = None


def get_mcp_server() -> MCPServer:
    """Get or create singleton MCPServer instance."""
    global _global_mcp_server
    if _global_mcp_server is None:
        _global_mcp_server = create_mcp_server()
    return _global_mcp_server
