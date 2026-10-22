import pytest
from pydantic import AnyUrl

from cyberos_ai.mcp.server import create_mcp_server, setup_mcp_context
from cyberos_ai.services.memory_ports import SpecDocument
from cyberos_ai.services.retrieval import SearchResult
from cyberos_ai.tools.base import ToolContext


class DummyRetriever:
    async def search(self, query: str, as_of=None, project_id: str | None = None):
        if "ot" in query.lower():
            return [
                SearchResult(
                    text="Hệ số làm thêm giờ ngày lễ là 300%.",
                    score=0.89,
                    source="vector",
                    spec_ids=["SPC-PAYROLL-01"],
                    headings=["Quy định làm thêm giờ", "Hệ số lương OT"],
                )
            ]
        return []


class DummyDocuments:
    def __init__(self):
        self._docs = {
            "SPC-PAYROLL-01": SpecDocument(
                spec_id="SPC-PAYROLL-01",
                title="Quy trình Tính lương và Chế độ đãi ngộ",
                content=(
                    "---\nid: SPC-PAYROLL-01\ntitle: Quy trình Tính lương và Chế độ đãi ngộ\n"
                    "owner: CyberOS Core Team\nstatus: active\n---\n"
                    "# 1. Tổng quan\nQuy định làm thêm giờ..."
                ),
            ),
            "CYBER-GOTCHAS": SpecDocument(
                spec_id="CYBER-GOTCHAS",
                title="CyberOS Negative Constraints & Architecture Guardrails",
                content=(
                    "---\nid: CYBER-GOTCHAS\ntitle: CyberOS Negative Constraints\nproject: CyberOS\n---\n"
                    "# CyberOS Guardrails\n"
                    "## 1. Cross-Cutting\n"
                    "- **[FORBIDDEN] [NC-CYBER-001] [Tiền tệ & Số học chính xác]:**\n"
                    "  - CẤM dùng float, bắt buộc dùng Decimal.\n"
                    "## 5. SPC-PAYROLL-01: Payroll\n"
                    "- **[FORBIDDEN] [NC-CYBER-040] [Hardcode Tham số Lương]:**\n"
                    "  - CẤM hardcode hệ số làm thêm ca đêm 1.3.\n"
                    "- **[FORBIDDEN] [NC-CYBER-041] [Cân bằng Bảng lương]:**\n"
                    "  - CẤM sai số Net Pay khác 0.\n"
                ),
            ),
        }

    async def get(self, spec_id: str):
        return self._docs.get(spec_id)

    async def all(self):
        return list(self._docs.values())


@pytest.fixture
def mcp_context():
    ctx = ToolContext(retriever=DummyRetriever(), documents=DummyDocuments())
    setup_mcp_context(ctx)
    return ctx


async def test_mcp_search_knowledge_tool(mcp_context):
    server = create_mcp_server()
    res = await server.call_tool("search_knowledge", {"query": "Quy định OT"})
    assert not res.is_error
    content = res.content[0].text
    assert "SPC-PAYROLL-01" in content
    assert "Hệ số làm thêm giờ ngày lễ là 300%" in content
    assert "0.89" in content


async def test_mcp_get_spec_content_tool(mcp_context):
    server = create_mcp_server()
    res = await server.call_tool("get_spec_content", {"spec_id": "SPC-PAYROLL-01"})
    assert not res.is_error
    content = res.content[0].text
    assert "# SPC-PAYROLL-01 — Quy trình Tính lương và Chế độ đãi ngộ" in content
    assert "Quy định làm thêm giờ..." in content


async def test_mcp_get_spec_content_not_found(mcp_context):
    server = create_mcp_server()
    res = await server.call_tool("get_spec_content", {"spec_id": "NON_EXISTENT"})
    assert "Không tìm thấy" in res.content[0].text


async def test_mcp_list_specs_tool(mcp_context):
    server = create_mcp_server()
    res = await server.call_tool("list_specs", {})
    assert not res.is_error
    content = res.content[0].text
    assert "SPC-PAYROLL-01" in content
    assert "Quy trình Tính lương và Chế độ đãi ngộ" in content
    assert "CyberOS Core Team" in content


async def test_mcp_resource_read_spec(mcp_context):
    server = create_mcp_server()
    contents = await server.read_resource(AnyUrl("spec://SPC-PAYROLL-01"))
    assert len(contents) == 1
    assert "SPC-PAYROLL-01" in contents[0].content


async def test_mcp_verify_citation_valid(mcp_context):
    server = create_mcp_server()
    res = await server.call_tool("verify_citation", {"spec_id": "SPC-PAYROLL-01", "quote": "Quy định làm thêm giờ"})
    assert not res.is_error
    content = res.content[0].text
    assert "✅ XÁC THỰC THÀNH CÔNG" in content
    assert "SPC-PAYROLL-01" in content
    assert "1. Tổng quan" in content
    assert "view_url" in content


async def test_mcp_verify_citation_invalid_quote(mcp_context):
    server = create_mcp_server()
    args = {"spec_id": "SPC-PAYROLL-01", "quote": "Công thức tính tên lửa sao hoả"}
    res = await server.call_tool("verify_citation", args)
    assert not res.is_error
    content = res.content[0].text
    assert "⚠️ CẢNH BÁO" in content
    assert "Không tìm thấy" in content


async def test_mcp_verify_citation_spec_not_found(mcp_context):
    server = create_mcp_server()
    res = await server.call_tool("verify_citation", {"spec_id": "UNKNOWN", "quote": "some text"})
    assert "không tồn tại" in res.content[0].text


async def test_mcp_propose_knowledge_update_tool(mcp_context):
    import uuid
    unique_key = uuid.uuid4().hex[:8]
    server = create_mcp_server()
    payload = {
        "spec_id": "SPC-PAYROLL-01",
        "title": f"Bổ sung quy định mới {unique_key}",
        "section": f"Chế độ đặc thù {unique_key}",
        "proposed_content": f"Chính sách độc quyền {unique_key}.",
        "rationale": "Căn cứ thỏa ước lao động tập thể.",
    }

    # 1. First call creates proposal successfully
    res1 = await server.call_tool("propose_knowledge_update", payload)
    assert not res1.is_error
    content1 = res1.content[0].text
    assert "✅ ĐÃ TẠO ĐỀ XUẤT CẬP NHẬT TRI THỨC" in content1
    assert "SPC-PAYROLL-01" in content1
    assert unique_key in content1

    # 2. Duplicate call is rejected with duplicate warning
    res2 = await server.call_tool("propose_knowledge_update", payload)
    assert not res2.is_error
    content2 = res2.content[0].text
    assert "⚠️ TỪ CHỐI TẠO ĐỀ XUẤT (TRÙNG LẶP NỘI DUNG)" in content2


async def test_mcp_recall_guardrails_tool(mcp_context):
    server = create_mcp_server()
    # 1. Recall without topic
    res = await server.call_tool("recall_guardrails", {"project": "CyberOS"})
    assert not res.is_error
    content = res.content[0].text
    assert "ACTIVE GUARDRAILS & NEGATIVE CONSTRAINTS" in content
    assert "CYBER-GOTCHAS" in content
    assert "NC-CYBER-001" in content

    # 2. Recall with topic payroll
    res_topic = await server.call_tool("recall_guardrails", {"project": "CyberOS", "topic": "payroll"})
    assert not res_topic.is_error
    content_topic = res_topic.content[0].text
    assert "NC-CYBER-040" in content_topic
    assert "NC-CYBER-041" in content_topic
    assert "Hardcode Tham số Lương" in content_topic

    # 3. Recall with non-existent project
    res_empty = await server.call_tool("recall_guardrails", {"project": "UNKNOWN_PROJ"})
    assert "chưa có tài liệu Guardrails/Gotchas" in res_empty.content[0].text


