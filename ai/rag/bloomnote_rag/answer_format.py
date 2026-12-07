"""Internal model JSON contract; the public answer remains a string."""
import json
import logging

logger = logging.getLogger(__name__)


# Azure v1 supports this subset without minItems/maxItems. Nonempty items are
# required below; care-list cardinality is only a generation target.
RESPONSE_FORMAT = {
    "type": "json_schema",
    "json_schema": {
        "name": "bloomnote_answer",
        "strict": True,
        "schema": {
            "type": "object",
            "properties": {
                "format": {
                    "type": "string",
                    "enum": ["care_list", "text"],
                    "description": "전반적 관리법(특정 꽃 포함)은 care_list, 간단한 꽃말·단일 세부사항 질문·근거 없음 안내는 text",
                },
                "items": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "care_list는 주제별 짧은 항목 3~4개 목표(목록 기호·개행 없음). text는 자연스러운 본문 1개. 인용 번호와 적용 조건을 유지.",
                },
            },
            "required": ["format", "items"],
            "additionalProperties": False,
        },
    },
}


def render_answer(content: str) -> str:
    """Validate model-declared structure, then join entries without guessing splits.

    A 400-character body is a generation goal, not a truncation or rejection rule.
    Citation validation/renumbering happens later on the complete rendered string.
    """
    data = json.loads(content)
    if not isinstance(data, dict) or set(data) != {"format", "items"}:
        raise ValueError("invalid answer object")
    kind, items = data["format"], data["items"]
    if kind not in ("care_list", "text") or not isinstance(items, list):
        raise ValueError("invalid answer format")
    if not items:
        raise ValueError("empty answer items")
    if any(not isinstance(item, str) or not item.strip() for item in items):
        raise ValueError("empty or non-text answer item")
    if kind == "text":
        if len(items) != 1:
            raise ValueError("text requires one body")
        return items[0].strip()
    cleaned = [item.strip() for item in items]
    if any("\n" in item or "\r" in item or item.startswith("- ") for item in cleaned):
        raise ValueError("care_list items must not contain line breaks or list markers")
    if not 3 <= len(cleaned) <= 4:
        logger.warning("RAG answer item count outside target: format=care_list count=%d target=3-4", len(cleaned))
    return "\n".join(f"- {item}" for item in cleaned)
