"""Source selection, metadata and mobile question handling without external I/O."""
from dataclasses import replace
from datetime import date
import json

import pytest

from bloomnote_rag import answer, azure, chat
from bloomnote_rag.api import to_backend_response
from bloomnote_rag.config import Settings
from bloomnote_rag.documents import Source, all_chunks, flower_documents
from bloomnote_rag.retrieval import _chunk_from_hit

SETTINGS = Settings(mode="azure", openai_endpoint="https://example.openai.azure.com",
                    openai_api_key="fake", chat_deployment="fake",
                    search_endpoint="https://example.search.windows.net", search_api_key="fake")


def chunks(count=7):
    base = next(c for c in all_chunks() if c.flower_id == "rose")
    return [replace(base, id=f"test-{i}", section="꽃말", sources=(
        Source(f"자료 {i}", f"https://example.test/{i}", f"기관 {i}"),)) for i in range(count)]


def run(monkeypatch, raw, items=None, **kwargs):
    calls = []
    monkeypatch.setattr(chat, "retrieve", lambda *args: items if items is not None else chunks())
    def fake_chat(messages, *args, **kwargs):
        calls.append(messages)
        return raw, {"total_tokens": 12}
    monkeypatch.setattr(azure, "chat", fake_chat)
    result = answer("꽃 관리법", settings=SETTINGS, **kwargs)
    assert len(calls) == 1  # no additional GPT call for citations or formatting
    return result


def test_only_cited_urls_remain_in_first_appearance_order(monkeypatch):
    result = run(monkeypatch, "첫 설명 [6].\n\n- 둘째 [2, 6].\n- 반복 [6][6].")
    assert result["answer"] == "첫 설명 [1].\n\n- 둘째 [2][1].\n- 반복 [1]."
    assert [s["url"] for s in result["sources"]] == ["https://example.test/5", "https://example.test/1"]
    assert result["sources"][0] == {"title": "자료 5", "publisher": "기관 5", "url": "https://example.test/5"}


def test_uncited_references_use_generated_chunk_order_not_all_catalog(monkeypatch):
    items = chunks()
    ranked = [items[4], items[1], items[4], items[6], items[2]]
    result = run(monkeypatch, "인용 번호 없이도 정상 안내예요.", ranked)
    assert [s["url"] for s in result["sources"]] == [f"https://example.test/{i}" for i in (4, 1, 6)]
    assert result["needs_clarification"] is False


@pytest.mark.parametrize("raw", ["확인된 자료가 없습니다.", chat.NO_EVIDENCE])
def test_no_evidence_does_not_receive_fallback_sources(monkeypatch, raw):
    assert run(monkeypatch, raw)["sources"] == []


def test_duplicate_urls_are_combined_before_numbers_are_assigned(monkeypatch):
    items = chunks(3)
    duplicate = replace(items[0], sources=(Source("다른 제목", items[0].sources[0].url, ""),))
    numbers, catalog = chat._number_sources([items[0], duplicate, items[1]])
    assert len(catalog) == 2 and numbers[items[1].sources[0].url] == 2
    result = run(monkeypatch, "설명 [2, 1, 2].", [items[0], duplicate, items[1]])
    assert result["answer"] == "설명 [1][2]."  # 같은 인용 묶음 안의 중복은 제거
    assert [s["url"] for s in result["sources"]] == [items[1].sources[0].url, items[0].sources[0].url]
    # Also preserve associations if an internal caller supplies a duplicate catalog.
    text, used = chat.renumber_citations("설명 [1, 2].", [catalog[0], catalog[0]])
    assert text == "설명 [1]." and len(used) == 1


def test_more_than_five_valid_citations_are_all_preserved_and_logged(monkeypatch, caplog):
    result = run(monkeypatch, "설명 [7, 6, 5, 4, 3, 2, 1].", debug=True)
    assert result["answer"] == "설명 [1][2][3][4][5][6][7]."
    assert [s["url"] for s in result["sources"]] == [f"https://example.test/{i}" for i in reversed(range(7))]
    assert result["_debug"]["citation_target_exceeded"] is True
    assert "count=7 target=5" in caplog.text
    assert "_debug" not in to_backend_response(result)


def test_missing_publisher_defaults_empty_and_later_metadata_can_fill_it():
    item = chunks(1)[0]
    missing = replace(item, sources=(replace(item.sources[0], publisher=""),))
    _, catalog = chat._number_sources([missing])
    assert catalog[0]["publisher"] == ""
    _, enriched = chat._number_sources([missing, item])
    assert enriched[0]["publisher"] == item.sources[0].publisher


def test_indexed_publisher_survives_retrieval_catalog_and_api():
    item = chunks(1)[0]
    hit = {"id": item.id, "doc_id": item.doc_id, "doc_type": item.doc_type,
           "flower_id": item.flower_id, "doc_title": item.doc_title,
           "section": item.section, "content": item.text,
           "sources_json": json.dumps([{"title": s.title, "publisher": s.publisher, "url": s.url}
                                       for s in item.sources])}
    _, catalog = chat._number_sources([_chunk_from_hit(hit)])
    output = to_backend_response({"answer": "안내 [1]", "sources": catalog,
        "resolved_flower_ids": ["rose"], "needs_clarification": False})
    assert output["sources"] == catalog
    assert catalog[0]["title"] == "자료 0" and catalog[0]["publisher"] == "기관 0"


@pytest.mark.parametrize("question", ["장미 꽃말", "압화 만드는 법", "장미 관리법", "물은?", "장미빛"])
def test_short_intent_questions_are_not_bare_flower_questions(question):
    assert chat._bare_flower_id(question) is None


def test_bare_flower_detection_uses_all_document_aliases():
    for fid, doc in flower_documents().items():
        for alias in {doc.name, *doc.aliases}:
            assert chat._bare_flower_id(f"  {alias.upper()}? ") == fid


@pytest.mark.parametrize("question,bare", [("장미", True), ("ROSES!", True),
    ("빨간 장미", True), ("장미 꽃말", False), ("물은?", False), ("압화 만드는 법", False)])
def test_question_scope_and_real_record_context_reach_prompt(monkeypatch, question, bare):
    seen = {}
    items = chunks(1) + [replace(chunks(1)[0], id="care", section="관리", flower_id="tulip")]
    def fake_retrieve(query, ids, settings):
        seen.update(query=query, ids=ids)
        return items
    monkeypatch.setattr(chat, "retrieve", fake_retrieve)
    def fake_chat(messages, *args, **kwargs):
        seen["messages"] = messages
        return "자료에 따른 안내예요.\n\n다른 주제예요.", {}
    monkeypatch.setattr(azure, "chat", fake_chat)
    result = answer(question, ["rose", "tulip"], received_date="2026-12-01",
        bouquet_title="기록 제목", today=date(2026, 12, 3), settings=SETTINGS, debug=True)
    prompt = seen["messages"][-1]["content"]
    assert ("<질문 유형>꽃 이름만</질문 유형>" in prompt) is bare
    assert prompt.endswith(f"<질문>\n{question}\n</질문>")
    assert "기록 제목" in prompt and "받은 지 3일째" in prompt
    assert seen["ids"] == (["rose"] if bare else ["rose", "tulip"])
    assert len(result["_debug"]["chunks"]) == (1 if bare else 2)
    assert len(seen["messages"]) == 2 and result["needs_clarification"] is False
    assert "\n\n" in result["answer"]  # no mechanical cutting or paragraph flattening


def test_explicit_direct_rag_history_is_not_replaced_by_a_bare_name_assumption(monkeypatch):
    seen = {}
    monkeypatch.setattr(chat, "retrieve", lambda *args: chunks(1))
    def fake_chat(messages, *args, **kwargs):
        seen["messages"] = messages
        return "자료에 따른 안내예요.", {}
    monkeypatch.setattr(azure, "chat", fake_chat)
    answer("장미", settings=SETTINGS, history=[{"role": "user", "content": "관리할 꽃을 말할게요"}])
    assert seen["messages"][1]["content"] == "관리할 꽃을 말할게요"
    assert "<질문 유형>" not in seen["messages"][-1]["content"]


def test_bare_flower_can_use_local_meaning_when_remote_hits_only_contain_care(monkeypatch):
    seen = {}
    care = next(c for c in all_chunks() if c.id == "rose-3")
    meaning = next(c for c in all_chunks() if c.id == "rose-1")
    monkeypatch.setattr(chat, "retrieve", lambda *args: [replace(care, origin="azure")])
    def fake_chat(messages, *args, **kwargs):
        seen["context"] = messages[-1]["content"]
        return "자료에 따른 대표 정보예요 [1].", {}
    monkeypatch.setattr(azure, "chat", fake_chat)
    result = answer("장미", settings=SETTINGS, debug=True)
    assert meaning.text in seen["context"] and care.text not in seen["context"]
    assert result["_debug"]["retrieval"]["local_supplement"] == [meaning.id]
    assert result["sources"] and result["needs_clarification"] is False
