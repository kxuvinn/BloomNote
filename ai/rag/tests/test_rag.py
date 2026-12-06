"""Azure 호출 없이 도는 테스트. python -m pytest -q"""
from datetime import date

import pytest

from bloomnote_rag import answer, azure, chat
from bloomnote_rag.config import Settings
from bloomnote_rag.documents import all_chunks, find_flowers_in_text, flower_documents, load_documents
from bloomnote_rag.export_flowers import flower_records
from bloomnote_rag.retrieval import filter_expression

MOCK = Settings(mode="mock")


# ---------- 문서 ----------

def test_documents_parse_and_have_sources():
    docs = load_documents()
    assert {"rose", "tulip", "cut-flower-basics"} <= {d.id for d in docs}
    # 출처 없는 절은 "자료 없음"을 말하는 절만 허용
    for c in all_chunks():
        if not c.sources:
            assert "확인되지 않았다" in c.text, c.id


def test_flower_cards_have_three_care_items():
    for record in flower_records():
        assert record["meaning"] and record["features"], record["flower_id"]
        assert all(record["care"].values()), record["flower_id"]


def test_find_flowers_prefers_longer_names():
    assert find_flowers_in_text("빨간 장미랑 튤립") == ["rose", "tulip"]
    assert find_flowers_in_text("Roses and TULIPS") == ["rose", "tulip"]
    assert find_flowers_in_text("벚꽃 꽃말") == []


# ---------- 인용 번호 ----------

def test_renumber_keeps_only_used_sources_in_order():
    catalog = [{"title": f"S{i}", "url": f"https://x/{i}"} for i in range(1, 5)]
    text, used = chat.renumber_citations("가 [3]. 나 [1, 3]. 라 [3][3]", catalog)
    assert text == "가 [1]. 나 [2][1]. 라 [1]"
    assert [s["title"] for s in used] == ["S3", "S1"]


# ---------- 흐름 (mock) ----------

def test_general_question_without_flowers_gets_answer_not_clarification():
    result = answer("꽃다발을 오래 보관하려면 어떻게 해야 해?", [], settings=MOCK)
    assert result["needs_clarification"] is False
    assert result["sources"] and "[1]" in result["answer"]


def test_bouquet_question_covers_every_flower():
    result = answer("오래 보관하려면?", ["rose", "daisy", "tulip"], settings=MOCK, debug=True)
    flowers = {cid.split("-")[0] for cid in result["_debug"]["chunks"]}
    assert {"rose", "daisy", "tulip"} <= flowers
    assert result["resolved_flower_ids"] == ["rose", "daisy", "tulip"]


def test_recommended_chip_questions_do_not_ask_back():
    for q in ("드라이플라워로 만들 수 있어?", "시든 꽃잎은 어떻게 해?"):
        result = answer(q, ["rose", "tulip"], settings=MOCK)
        assert result["needs_clarification"] is False and result["answer"]


def test_mentioned_flower_is_added_to_bouquet():
    result = answer("튤립 꽃말은?", ["rose"], settings=MOCK)
    assert result["resolved_flower_ids"] == ["rose", "tulip"]


def test_days_since_received():
    assert chat._days_since("2026-12-01", date(2026, 12, 3)) == 3
    assert chat._days_since("2026-12-03", date(2026, 12, 3)) == 1
    assert chat._days_since("2026-12-05", date(2026, 12, 3)) is None
    with pytest.raises(ValueError, match="received_date"):
        chat._days_since("잘못된 날짜", date(2026, 12, 3))


def test_filter_expression():
    assert filter_expression([]) is None
    assert filter_expression(["rose"]) == "search.in(flower_id, 'rose,care,occasion', ',')"


# ---------- azure 모드 (호출을 가짜로 바꿔서) ----------

AZURE = Settings(mode="azure", openai_endpoint="https://x.openai.azure.com", openai_api_key="k",
                 chat_deployment="gpt-4.1-mini", search_endpoint="https://s.search.windows.net",
                 search_api_key="k")


def _fake_hits():
    by_id = {c.id: c for c in all_chunks()}
    import json
    return [{"id": c.id, "doc_id": c.doc_id, "doc_type": c.doc_type, "flower_id": c.flower_id,
             "doc_title": c.doc_title, "section": c.section, "content": c.text,
             "sources_json": json.dumps([{"title": s.title, "url": s.url, "publisher": s.publisher}
                                         for s in c.sources], ensure_ascii=False)}
            for c in (by_id["cut-flower-basics-2"], by_id["rose-3"])]


def test_azure_flow_sends_context_and_returns_cited_sources(monkeypatch):
    seen = {}
    monkeypatch.setattr(azure, "embed", lambda texts, s: [[0.0] * 3 for _ in texts])

    def fake_search(settings, *, text, vector, filter_expr, top):
        seen["filter"] = filter_expr
        return _fake_hits()

    def fake_chat(messages, settings, deployment=None):
        seen["prompt"] = messages[-1]["content"]
        return "매일 물을 갈아요 [1]. 단단한 줄기는 세로로 칼집을 내요 [5].", {"total_tokens": 10}

    monkeypatch.setattr(azure, "search", fake_search)
    monkeypatch.setattr(azure, "chat", fake_chat)
    result = answer("오래 보관하려면?", ["rose", "tulip"], received_date="2026-12-01",
                    settings=AZURE, today=date(2026, 12, 3), debug=True)

    assert seen["filter"] == "search.in(flower_id, 'rose,tulip,care,occasion', ',')"
    assert "받은 지 3일째" in seen["prompt"] and "장미, 튤립" in seen["prompt"]
    assert "[99]" not in result["answer"]
    urls = [s["url"] for s in result["sources"]]
    assert len(urls) == len(set(urls))
    assert len(urls) > 2  # 번호로 쓰지 않은 생성 문맥의 자료도 참고 목록에 남긴다.
    # 튤립은 검색 결과에 없었으므로 튤립 절이 보충되어야 함
    assert "튤립 - " in seen["prompt"]
    trace = result["_debug"]["retrieval"]
    assert trace["azure"] == ["cut-flower-basics-2", "rose-3"]
    assert trace["local_supplement"] == ["tulip-3"]
    assert result["_debug"]["chat_attempted"] is True


def test_azure_mode_requires_settings():
    with pytest.raises(ValueError):
        answer("장미 꽃말", [], settings=Settings(mode="azure"))


def test_recognition_flowers_all_have_documents():
    recognizable = {r["flower_id"] for r in flower_records() if r["recognizable"]}
    assert recognizable == {"rose", "tulip", "sunflower", "daisy", "gerbera", "carnation",
                            "chrysanthemum", "lily", "hydrangea", "freesia"}


def test_occasion_documents_match_record_reason_chips():
    occasions = {d.name for d in load_documents() if d.type == "occasion"}
    for chip in ("생일", "졸업", "기념일", "감사", "위로", "축하"):
        assert any(chip in name for name in occasions), chip
