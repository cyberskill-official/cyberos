"""Citations in answers (issue 2.4): "[Tên tài liệu](SPEC_ID)" links, checked against what the tools returned."""

import re
from collections.abc import Sequence

from langchain_core.messages import AIMessage, BaseMessage, SystemMessage, ToolMessage

_CITATION = re.compile(r"\[[^\]\n]+\]\(([A-Za-z0-9_.-]{1,64})\)")


def cited_spec_ids(text: str) -> list[str]:
    return list(dict.fromkeys(_CITATION.findall(text)))


def unknown_citations(answer: AIMessage, context: Sequence[BaseMessage]) -> list[str]:
    """Spec ids the answer cites that nothing in the context backs: likely invented.

    Backing comes from tool results, the session summary and earlier answers (which were checked in their turn).
    The user's own messages are not backing: naming SPC-1 in a question does not make an answer about it true.
    """
    backing = (ToolMessage, SystemMessage, AIMessage)
    seen = "\n".join(str(m.content) for m in context if isinstance(m, backing) and m is not answer)
    return [spec_id for spec_id in cited_spec_ids(str(answer.content)) if spec_id not in seen]
