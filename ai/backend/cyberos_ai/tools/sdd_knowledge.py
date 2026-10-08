"""The two core SDD tools (issue 2.2): search the memory fabric, or read one spec whole."""

import re

from pydantic import BaseModel, Field

from cyberos_ai.services.chunking import parse_frontmatter
from cyberos_ai.tools.base import BaseAgentTool, ToolContext

# A query covering several points matches every chunk only in part: the re-ranker scores them all below its threshold
# and the search finds nothing (a 6-step scenario scored 0.28; each of its points alone 0.66-0.87).
MAX_QUERY_CHARS = 200
SPLIT_QUERY = (
    "Lỗi: câu truy vấn dài {n} ký tự và gồm nhiều ý nên không tra cứu chính xác được (tối đa {max} ký tự). "
    'Hãy tách thành từng ý và gọi lại với một câu ngắn cho mỗi ý, ví dụ "IPN VNPay gửi 2 lần"; khi đã biết mã spec, '
    "đọc nguyên văn bằng get_full_spec_content."
)


class SearchArgs(BaseModel):
    query: str = Field(
        min_length=1,
        description="Một ý cần tra, viết ngắn (dưới 15 từ). Câu hỏi nhiều ý thì tra từng ý, mỗi lần một câu ngắn",
    )


class SpecIdArgs(BaseModel):
    spec_id: str = Field(pattern=r"^[A-Za-z0-9_.-]{1,64}$", description="Mã tài liệu Spec, ví dụ SPC-2")


class SearchSddKnowledge(BaseAgentTool):
    name: str = "search_sdd_knowledge"
    description: str = (
        "Dùng công cụ này ĐẦU TIÊN khi người dùng hỏi về nghiệp vụ, logic hệ thống, quy trình hoặc cần tìm kiếm ID "
        "tài liệu Spec (SDD)."
    )
    args_schema: type[BaseModel] = SearchArgs
    status: str = "🔍 Đang tìm kiếm trong kho Spec: “{query}”..."

    async def run(self, args: SearchArgs, ctx: ToolContext) -> str:
        if len(args.query) > MAX_QUERY_CHARS:
            return SPLIT_QUERY.format(n=len(args.query), max=MAX_QUERY_CHARS)
        results = await ctx.retriever.search(args.query)
        if not results:
            return f"Không tìm thấy tài liệu SDD nào liên quan đến: {args.query}"
        titles = await _titles(ctx, {spec_id for r in results for spec_id in r.spec_ids})
        lines = [f"Kết quả tra cứu SDD cho: {args.query}"]
        for i, r in enumerate(results, 1):
            where = f" {' > '.join(r.headings)}" if r.headings else ""
            specs = ", ".join(f"{s} «{titles[s]}»" if titles.get(s) else s for s in r.spec_ids)
            lines.append(f"[{i}] ({specs}, {r.source}, {r.score:.2f}){where}\n{r.text}")
        return "\n\n".join(lines)


class GetFullSpecContent(BaseAgentTool):
    name: str = "get_full_spec_content"
    description: str = (
        "Chỉ dùng khi ĐÃ BIẾT CHẮC CHẮN mã Spec ID (VD: SPC-123) và cần đọc nguyên văn 100% nội dung (Code, Table) của "
        "tài liệu đó để phân tích chuyên sâu."
    )
    args_schema: type[BaseModel] = SpecIdArgs
    status: str = "📄 Đang đọc tài liệu {spec_id}..."

    async def run(self, args: SpecIdArgs, ctx: ToolContext) -> str:
        doc = await ctx.documents.get(args.spec_id)
        if doc is None:
            return f"Không tìm thấy spec {args.spec_id} trong kho SDD."
        return f"{doc.spec_id} — {doc.title}\n\n{doc.content}"


class NoArgs(BaseModel):
    pass


MAX_CATALOG = 200


class ListSddSpecs(BaseAgentTool):
    """The spec catalog. With five tool calls per question, a scenario across many flows cannot search each step and
    read each spec; listing the specs once lets the agent read the ones that matter."""

    name: str = "list_sdd_specs"
    description: str = (
        "Liệt kê mã, tên và người viết của mọi tài liệu Spec (SDD) trong kho, không kèm nội dung. Dùng khi câu hỏi "
        "là một kịch bản nhiều bước hoặc trải rộng nhiều luồng nghiệp vụ, để chọn các spec cần đọc nguyên văn bằng "
        "get_full_spec_content."
    )
    args_schema: type[BaseModel] = NoArgs
    status: str = "📚 Đang xem danh mục tài liệu Spec..."

    async def run(self, args: NoArgs, ctx: ToolContext) -> str:
        docs = await ctx.documents.all()
        if not docs:
            return "Kho SDD chưa có tài liệu nào."
        lines = [
            f"Danh mục tài liệu SDD ({len(docs)}). Đây chỉ là danh mục: muốn biết nội dung, đọc spec bằng "
            "get_full_spec_content."
        ]
        for doc in docs[:MAX_CATALOG]:
            owner = parse_frontmatter(doc.content)[0].get("owner")
            lines.append(f"- {doc.spec_id}: {doc.title or doc.spec_id}" + (f" (người viết: {owner})" if owner else ""))
        if len(docs) > MAX_CATALOG:
            lines.append(f"… và {len(docs) - MAX_CATALOG} spec khác: tra cứu bằng search_sdd_knowledge.")
        return "\n".join(lines)


async def _titles(ctx: ToolContext, spec_ids: set[str]) -> dict[str, str]:
    """Document titles for citations ("[Tên tài liệu](SPEC_ID)"); best effort: a missing title leaves the bare id."""
    if ctx.documents is None:
        return {}
    titles = {}
    for spec_id in sorted(spec_ids):
        try:
            doc = await ctx.documents.get(spec_id)
        except Exception:
            continue
        if doc and doc.title:
            titles[spec_id] = doc.title
    return titles


_FULL_SPEC_HEAD = re.compile(r"^([A-Za-z0-9_.-]{1,64}) — (.+)$", re.MULTILINE)
_SEARCH_SOURCES = re.compile(r"^\[\d+\] \((.+), (?:vector|graph), [0-9.]+\)", re.MULTILINE)
_SEARCH_SPEC = re.compile(r"([A-Za-z0-9_.-]{1,64})(?: «([^»]+)»)?")


def sources_in(tool_output: str) -> dict[str, str]:
    """{spec id: title} the output of either tool above names, read back from the text the tools wrote."""
    head = _FULL_SPEC_HEAD.match(tool_output)
    if head:
        return {head.group(1): head.group(2).strip()}
    sources: dict[str, str] = {}
    for listed in _SEARCH_SOURCES.findall(tool_output):
        for spec_id, title in _SEARCH_SPEC.findall(listed):
            sources.setdefault(spec_id, title or spec_id)
    return sources
