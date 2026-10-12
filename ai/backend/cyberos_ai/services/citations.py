"""Citations in answers (issue 2.4), checked against what the tools returned.

The agent is told to cite as "[Tên tài liệu](SPEC_ID)"; a model that cites "[SPC-4]" or "(SPC-4)" instead is citing
all the same, so those forms are checked too. A bare id there must look like a spec id (letters, then a hyphen- or
underscore-separated part ending in digits: SPC-4, SDD_CORE_002), so "[x]", "[1]" or "(HTTP 401)" are not citations.
"""

import re
from collections.abc import Sequence

from langchain_core.messages import AIMessage, BaseMessage, SystemMessage, ToolMessage

from cyberos_ai.tools.sdd_knowledge import sources_in

_LINK = re.compile(r"\[[^\]\n]+\]\(([A-Za-z0-9_.-]{1,64})\)")
_SPEC_ID = r"[A-Za-z][A-Za-z0-9]*(?:[-_][A-Za-z0-9]+)*[-_]\d+[A-Za-z0-9]*"
_BARE = re.compile(rf"[\[(]\s*({_SPEC_ID}(?:\s*[,;]\s*{_SPEC_ID})*)\s*[\])](?!\()")
# tools whose output names specs without their content: listing a spec is not reading it
NOT_EVIDENCE = {"list_sdd_specs"}


def cited_spec_ids(text: str) -> list[str]:
    """Spec ids the text cites: link targets, then ids standing alone in brackets or parentheses."""
    ids = _LINK.findall(text)
    for group in _BARE.findall(_LINK.sub("", text)):
        ids += re.split(r"\s*[,;]\s*", group)
    return list(dict.fromkeys(ids))


def unknown_citations(answer: AIMessage, context: Sequence[BaseMessage]) -> list[str]:
    """Spec ids the answer cites that nothing in the context backs: likely invented.

    Backing comes from tool results, the session summary and earlier answers (which were checked in their turn).
    The user's own messages are not backing: naming SPC-1 in a question does not make an answer about it true. Nor
    is the spec catalog: it lists ids, not what the specs say.
    """
    backing = [
        m
        for m in context
        if isinstance(m, (ToolMessage, SystemMessage, AIMessage))
        and m is not answer
        and not (isinstance(m, ToolMessage) and m.name in NOT_EVIDENCE)
    ]
    return [spec_id for spec_id in cited_spec_ids(str(answer.content)) if not any(_backs(m, spec_id) for m in backing)]


def _backs(message: BaseMessage, spec_id: str) -> bool:
    """A tool result backs the specs it returned (not one its text merely mentions); a summary or an earlier answer
    backs the ids it names, matched whole: SPC-12 does not back SPC-1."""
    if isinstance(message, ToolMessage):
        return spec_id in sources_in(str(message.content))
    return re.search(rf"(?<![\w.-]){re.escape(spec_id)}(?![\w-])", str(message.content)) is not None
