"""건조 질문의 검색·보충 및 생성 문맥을 외부 호출 없이 검사한다."""
from dataclasses import replace

import pytest

from bloomnote_rag import answer, azure, chat
from bloomnote_rag.config import Settings
from bloomnote_rag.documents import all_chunks, flower_documents
from bloomnote_rag import retrieval


@pytest.mark.parametrize("question", [
    "꽃다발을 드라이플라워로 만들고 싶어", "꽃을 말려 보관하는 방법은?",
    "압화로 남길 수 있어?", "꽃 건조 방법 알려줘", "How can I dry these flowers?",
])
def test_local_preservation_search_excludes_fresh_care_and_gifts(question):
    chunks = retrieval.retrieve(question, ["rose", "hydrangea"], Settings(mode="mock"))
    assert chunks
    assert all(c.doc_id == "keep-as-memory" for c in chunks)
    assert {"rose-3", "hydrangea-3", "anniversary-2"}.isdisjoint(c.id for c in chunks)


def test_recorded_c6_hits_do_not_add_fresh_flower_care_to_generated_context(monkeypatch):
    by_id = {c.id: c for c in all_chunks()}
    hit_ids = ["rose-3", "keep-as-memory-2", "cut-flower-basics-1",
               "keep-as-memory-4", "anniversary-2", "rose-4"]
    hits = [replace(by_id[cid], origin="azure") for cid in hit_ids]
    monkeypatch.setattr(retrieval, "azure_search", lambda *args: hits)
    monkeypatch.setattr(Settings, "require_azure", lambda *args, **kwargs: None)
    seen = {}

    def fake_chat(messages, *args, **kwargs):
        seen["context"] = messages[-1]["content"]
        return "확인된 일반 건조 방법을 안내해요. 꽃별 적합성은 현재 자료에서 확인되지 않아요.", {}

    monkeypatch.setattr(azure, "chat", fake_chat)
    result = answer("꽃다발 드라이플라워 만드는 법", ["rose", "hydrangea"],
                    settings=Settings(mode="azure"), debug=True)
    assert result["_debug"]["chunks"] == ["keep-as-memory-2", "keep-as-memory-4"]
    assert result["_debug"]["retrieval"]["local_supplement"] == []
    assert by_id["hydrangea-3"].text not in seen["context"]
    assert by_id["rose-3"].text not in seen["context"]
    assert by_id["keep-as-memory-2"].text in seen["context"]
    _, expected = chat._number_sources(
        [by_id["keep-as-memory-2"], by_id["keep-as-memory-4"]])
    assert result["sources"] == expected[:3]


def test_irrelevant_hits_do_not_trigger_gpt_or_fresh_care_fallback(monkeypatch):
    fresh = [c for c in all_chunks() if c.id in {"rose-3", "hydrangea-3"}]
    monkeypatch.setattr(retrieval, "azure_search", lambda *args: fresh)
    monkeypatch.setattr(Settings, "require_azure", lambda *args, **kwargs: None)
    monkeypatch.setattr(azure, "chat", lambda *args, **kwargs: pytest.fail("무관한 자료로 GPT 호출"))
    result = answer("말려서 보관하는 법", ["rose", "hydrangea"], settings=Settings(mode="azure"), debug=True)
    assert result["sources"] == []
    assert result["_debug"]["chunks"] == [] and result["_debug"]["chat_attempted"] is False


def test_flower_specific_preservation_section_can_still_be_supplemented(monkeypatch):
    flowers = flower_documents()
    dry = replace(flowers["tulip"].chunks[0], id="test-drying-section", section="건조 보존 방법")
    flowers = {**flowers, "tulip": replace(flowers["tulip"], chunks=(dry,))}
    monkeypatch.setattr(retrieval, "flower_documents", lambda: flowers)
    monkeypatch.setattr(retrieval, "azure_search", lambda *args: [])
    assert retrieval.retrieve("압화 만드는 방법", ["tulip"], Settings(mode="azure")) == [dry]


@pytest.mark.parametrize("question", ["수국이 축 처졌어", "건조한 방에서 수국이 시들어요"])
def test_fresh_care_questions_keep_flower_supplementation(monkeypatch, question):
    monkeypatch.setattr(retrieval, "azure_search", lambda *args: [])
    chunks = retrieval.retrieve(question, ["hydrangea"], Settings(mode="azure"))
    assert [c.id for c in chunks] == ["hydrangea-3"]
