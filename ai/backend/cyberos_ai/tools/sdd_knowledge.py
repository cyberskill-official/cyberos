"""The two core SDD tools (issue 2.2): search the memory fabric, or read one spec whole."""

from pydantic import BaseModel, Field

from cyberos_ai.tools.base import BaseAgentTool, ToolContext


class SearchArgs(BaseModel):
    query: str = Field(min_length=1, description="Câu hỏi hoặc từ khoá cần tra trong kho tài liệu SDD")


class SpecIdArgs(BaseModel):
    spec_id: str = Field(pattern=r"^[A-Za-z0-9_.-]{1,64}$", description="Mã tài liệu Spec, ví dụ SPC-2")


class SearchSddKnowledge(BaseAgentTool):
    name: str = "search_sdd_knowledge"
    description: str = (
        "Dùng công cụ này ĐẦU TIÊN khi người dùng hỏi về nghiệp vụ, logic hệ thống, quy trình hoặc cần tìm kiếm ID "
        "tài liệu Spec (SDD)."
    )
    args_schema: type[BaseModel] = SearchArgs

    async def run(self, args: SearchArgs, ctx: ToolContext) -> str:
        results = await ctx.retriever.search(args.query)
        if not results:
            return f"Không tìm thấy tài liệu SDD nào liên quan đến: {args.query}"
        lines = [f"Kết quả tra cứu SDD cho: {args.query}"]
        for i, r in enumerate(results, 1):
            where = f" {' > '.join(r.headings)}" if r.headings else ""
            lines.append(f"[{i}] ({', '.join(r.spec_ids)}, {r.source}, {r.score:.2f}){where}\n{r.text}")
        return "\n\n".join(lines)


class GetFullSpecContent(BaseAgentTool):
    name: str = "get_full_spec_content"
    description: str = (
        "Chỉ dùng khi ĐÃ BIẾT CHẮC CHẮN mã Spec ID (VD: SPC-123) và cần đọc nguyên văn 100% nội dung (Code, Table) của "
        "tài liệu đó để phân tích chuyên sâu."
    )
    args_schema: type[BaseModel] = SpecIdArgs

    async def run(self, args: SpecIdArgs, ctx: ToolContext) -> str:
        doc = await ctx.documents.get(args.spec_id)
        if doc is None:
            return f"Không tìm thấy spec {args.spec_id} trong kho SDD."
        return f"{doc.spec_id} — {doc.title}\n\n{doc.content}"
