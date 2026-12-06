"""main API용 변환은 RAG 쪽에서만 수행한다. 외부 통신·DB 사용 없음."""
from copy import deepcopy

import pytest
from pydantic import ValidationError

from bloomnote_rag import azure
from bloomnote_rag.api import BackendChatRequest, to_backend_response


def result():
    return {"answer": "설명 [1]. 다른 설명 [2].", "resolved_flower_ids": ["rose", "tulip"],
            "sources": [{"title": "출처 A", "url": "https://example.org/a"},
                        {"title": "출처 B", "url": "https://example.org/b"}],
            "needs_clarification": False, "_debug": {"context": "internal"}}


def test_backend_conversion_preserves_source_order_urls_and_original_result():
    raw = result()
    before = deepcopy(raw)
    output = to_backend_response(raw)
    assert output["sources"] == ["[1] 출처 A | https://example.org/a", "[2] 출처 B | https://example.org/b"]
    assert output["answer"] == raw["answer"]
    assert output["resolved_flower_ids"] == ["rose", "tulip"]
    assert "_debug" not in output and raw == before


def test_empty_sources_stay_empty_without_fabricated_evidence():
    raw = result()
    raw.update(answer="확인된 자료가 없습니다.", sources=[])
    assert to_backend_response(raw)["sources"] == []


@pytest.mark.parametrize("changes", [{"sources": ["bad"]}, {"sources": [{"title": "s"}]},
                                      {"needs_clarification": "false"}, {"answer": ""}])
def test_invalid_internal_result_is_rejected(changes):
    raw = result()
    raw.update(changes)
    with pytest.raises(azure.RagUnavailable) as caught:
        to_backend_response(raw)
    assert caught.value.code == "BAD_RESPONSE"


def test_backend_request_matches_main_text_trimming_and_default_ids():
    body = BackendChatRequest(message="  질문  ")
    assert body.model_dump() == {"message": "질문", "flower_ids": [],
                                 "received_date": None, "bouquet_title": None}
    with pytest.raises(ValidationError):
        BackendChatRequest(message="   ")


def test_example_uses_same_response_conversion_without_database(monkeypatch):
    import backend_chat_example
    monkeypatch.setattr(backend_chat_example, "answer", lambda *args, **kwargs: result())
    output = backend_chat_example.chat_example("질문", ["rose"])
    assert output == to_backend_response(result())
    assert not hasattr(backend_chat_example, "router")
