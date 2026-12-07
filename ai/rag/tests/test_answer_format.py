"""Schema, validation, failure handling and rendering without an external model."""
import json

import pytest

from bloomnote_rag import azure
from bloomnote_rag.answer_format import RESPONSE_FORMAT, render_answer
from bloomnote_rag.config import Settings


def encoded(kind="care_list", items=None):
    return json.dumps({"format": kind, "items": items if items is not None else ["첫 주제 [3]", "둘째 조건", "셋째 주제 [1]"]}, ensure_ascii=False)


def test_azure_supported_schema_subset_is_strict():
    schema = RESPONSE_FORMAT["json_schema"]
    assert schema["strict"] is True
    assert schema["schema"]["additionalProperties"] is False
    assert set(schema["schema"]["required"]) == set(schema["schema"]["properties"])
    assert "minItems" not in json.dumps(schema) and "maxItems" not in json.dumps(schema)


@pytest.mark.parametrize("count", [1, 2, 3, 4, 5])
def test_list_items_generate_exact_lines_without_rewriting_citations(count, caplog):
    items = [f"비공개 테스트 문구 {i} [3]" for i in range(count)]
    assert render_answer(encoded(items=items)) == "\n".join(f"- {item}" for item in items)
    warnings = [r for r in caplog.records if r.name == "bloomnote_rag.answer_format"]
    assert len(warnings) == (0 if count in (3, 4) else 1)
    if warnings:
        assert f"count={count}" in warnings[0].getMessage()
        assert "format=care_list" in warnings[0].getMessage()
        assert "비공개" not in warnings[0].getMessage()


def test_natural_text_and_no_evidence_remain_plain_strings():
    for text in ("짧은 꽃말 설명이에요 [1].", "확인된 자료가 없습니다.", "첫 문단.\n\n다음 문단."):
        assert render_answer(encoded("text", [text])) == text


def test_long_conditional_content_is_not_cut_or_dropped():
    item = "적용 조건일 때만 가능한 안내예요. " * 30
    rendered = render_answer(encoded(items=[item, "효과는 확실하지 않아요.", "세 번째 주제예요."]))
    assert len(rendered) > 400
    assert item.strip() in rendered and "확실하지 않아요" in rendered


@pytest.mark.parametrize("content", [
    "기존 평문을 구조화 실패의 대체 답변으로 쓰면 안 됨", "{", "[]", "null",
    '{"format":"other","items":["a"]}', '{"format":"text","items":[]}',
    '{"format":"text","items":["a","b"]}', '{"format":"text","items":[null]}',
    '{"format":"text","items":[" "]}', '{"format":"text","items":[1]}',
    '{"format":"text","items":["a"],"extra":true}',
    '{"format":"care_list","items":"a"}',
    '{"format":"care_list","items":[null]}',
    '{"format":"care_list","items":[42]}',
    encoded(items=[]), encoded(items=["a", " ", "c"]),
    encoded(items=["- already prefixed", "b", "c"]),
    encoded(items=["one\ntwo", "b", "c"]),
])
def test_malformed_or_inconsistent_output_is_not_repaired_or_accepted(content):
    with pytest.raises((ValueError, TypeError)):
        render_answer(content)


def test_rest_chat_requests_schema_and_returns_rendered_string(monkeypatch):
    calls = []
    def fake_post(url, headers, body, timeout, what):
        calls.append(body)
        return {"choices": [{"finish_reason": "stop", "message": {"content": encoded()}}], "usage": {"total_tokens": 9}}
    monkeypatch.setattr(azure, "_post", fake_post)
    text, usage = azure.chat([], Settings(chat_deployment="fake", max_answer_tokens=700))
    assert text == "- 첫 주제 [3]\n- 둘째 조건\n- 셋째 주제 [1]"
    assert usage == {"total_tokens": 9}
    assert len(calls) == 1 and calls[0]["response_format"] == RESPONSE_FORMAT
    assert calls[0]["max_tokens"] == 700


@pytest.mark.parametrize("choice,code", [
    ({"finish_reason": "length", "message": {"content": "{"}}, "INCOMPLETE_RESPONSE"),
    ({"finish_reason": "stop", "message": {"content": None, "refusal": "refused"}}, "MODEL_REFUSAL"),
    ({"finish_reason": "content_filter", "message": {"content": ""}}, "MODEL_REFUSAL"),
    ({"finish_reason": "tool_calls", "message": {"content": encoded()}}, "BAD_RESPONSE"),
    ({"finish_reason": "stop", "message": {"content": "plain text"}}, "STRUCTURED_OUTPUT_ERROR"),
    ({"finish_reason": "stop", "message": {"content": encoded(items=[])}}, "STRUCTURED_OUTPUT_ERROR"),
    ({"finish_reason": "stop", "message": {"content": ""}}, "EMPTY"),
])
def test_failure_is_explicit_preserves_usage_and_never_retries(monkeypatch, choice, code):
    calls = []
    def fake_post(*args):
        calls.append(True)
        return {"choices": [choice], "usage": {"total_tokens": 7}}
    monkeypatch.setattr(azure, "_post", fake_post)
    with pytest.raises(azure.RagUnavailable) as caught:
        azure.chat([], Settings())
    assert caught.value.code == code and caught.value.usage == {"total_tokens": 7}
    assert len(calls) == 1


def test_provider_rejecting_schema_is_not_retried_as_plain_text(monkeypatch):
    calls = []
    def fake_post(*args):
        calls.append(True)
        raise azure.RagUnavailable("HTTP_ERROR", "fake unsupported schema")
    monkeypatch.setattr(azure, "_post", fake_post)
    with pytest.raises(azure.RagUnavailable) as caught:
        azure.chat([], Settings())
    assert caught.value.code == "HTTP_ERROR" and len(calls) == 1


def test_existing_mock_mode_does_not_require_model_json(monkeypatch):
    from bloomnote_rag import answer
    def forbidden(*args, **kwargs):
        pytest.fail("mock mode must not call the model")
    monkeypatch.setattr(azure, "_post", forbidden)
    result = answer("장미 관리법", ["rose"], settings=Settings(mode="mock"))
    assert isinstance(result["answer"], str) and "AI 호출 없음" in result["answer"]
    assert result["needs_clarification"] is False
