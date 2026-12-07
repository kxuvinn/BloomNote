from datetime import date, datetime, timedelta
from types import SimpleNamespace
import uuid

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool


@pytest.fixture
def connected(backend_app, monkeypatch):
    from app import config
    from app.db import Base, get_db
    from app.models import Bouquet, ChatHistory, Flower, FlowerRecord, User
    import dev_server
    from bloomnote_rag import answer, azure
    from bloomnote_rag.config import Settings
    from bloomnote_rag.documents import all_chunks

    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    db = Session(engine, expire_on_commit=False)
    user, other = User(user_id=str(uuid.uuid4())), User(user_id=str(uuid.uuid4()))
    flowers = [Flower(flower_id=f, name=f, name_en=f, meaning=f) for f in ("rose", "tulip")]
    bouquet = Bouquet(seller_id=user.user_id, flowers=flowers)
    record = FlowerRecord(user_id=user.user_id, bouquet=bouquet, title="졸업 선물",
                         received_date=date(2026, 12, 4))
    other_record = FlowerRecord(user_id=user.user_id, bouquet=bouquet, title="다른 기록")
    db.add_all([user, other, record, other_record])
    db.flush()
    now = datetime(2026, 12, 6)
    for i in range(3):
        db.add(ChatHistory(user_id=user.user_id, record_id=record.record_id,
                           question=f"질문{i}", answer=f"답변{i}", created_at=now + timedelta(seconds=i)))
    db.add_all([
        ChatHistory(user_id=other.user_id, record_id=record.record_id,
                    question="타인 비밀", answer="타인 답변", created_at=now + timedelta(seconds=20)),
        ChatHistory(user_id=user.user_id, record_id=other_record.record_id,
                    question="다른 기록 비밀", answer="다른 답변", created_at=now + timedelta(seconds=21)),
        ChatHistory(user_id=user.user_id, record_id=None,
                    question="일반 질문", answer="일반 답변", created_at=now + timedelta(seconds=22)),
    ])
    db.commit()

    def override_db():
        yield db
    backend_app.dependency_overrides[get_db] = override_db
    monkeypatch.setattr(config, "USE_MOCK", False)
    monkeypatch.setattr(config, "CHAT_API_URL", "http://127.0.0.1:8001")
    settings = Settings(mode="azure", openai_endpoint="https://example.openai.azure.com",
                        openai_api_key="fake", chat_deployment="fake",
                        search_endpoint="https://example.search.windows.net", search_api_key="fake")
    monkeypatch.setattr(dev_server, "answer", lambda *args, **kwargs:
                        answer(*args, settings=settings, today=date(2026, 12, 6), **kwargs))
    monkeypatch.setattr(azure, "embed", lambda *args: [[0.0] * 1536])
    chunk = next(c for c in all_chunks() if c.flower_id == "rose" and c.sources)
    import json
    hit = {"id": chunk.id, "doc_id": chunk.doc_id, "doc_type": chunk.doc_type,
           "flower_id": chunk.flower_id, "doc_title": chunk.doc_title,
           "section": chunk.section, "content": chunk.text,
           "sources_json": json.dumps([{"title": s.title, "publisher": s.publisher, "url": s.url}
                                       for s in chunk.sources])}
    monkeypatch.setattr(azure, "search", lambda *args, **kwargs: [hit])
    captured = {}
    def fake_gpt(messages, settings, deployment=None):
        captured["messages"] = messages
        return "자료에 따른 안내예요 [1].", {"prompt_tokens": 10, "completion_tokens": 5}
    monkeypatch.setattr(azure, "chat", fake_gpt)
    rag_client = TestClient(dev_server.app)
    async def fake_post(self, url, *, json):
        assert url == "http://127.0.0.1:8001/api/chat"
        captured["payload"] = json
        return rag_client.post("/api/chat", json=json)
    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)
    client = TestClient(backend_app)
    yield SimpleNamespace(client=client, db=db, user=user, other=other, record=record,
                          captured=captured, headers={"X-User-Id": user.user_id},
                          ChatHistory=ChatHistory)
    client.close()
    rag_client.close()
    backend_app.dependency_overrides.pop(get_db, None)
    db.close()
    engine.dispose()


@pytest.mark.skip(reason='history 전달을 전제로 함. 대화 저장 정책 확정 후 연동.')
def test_record_chat_crosses_real_router_service_and_rag_with_fake_azure(connected):
    c = connected
    response = c.client.post("/chat", json={"message": "관리법 알려줘", "record_id": c.record.record_id}, headers=c.headers)
    assert response.status_code == 200, response.text
    body = response.json()
    assert set(body) == {"answer", "resolved_flower_ids", "sources", "needs_clarification"}
    assert set(body["resolved_flower_ids"]) == {"rose", "tulip"}
    assert all(set(s) == {"title", "publisher", "url"} for s in body["sources"])
    payload = c.captured["payload"]
    assert set(payload["flower_ids"]) == {"rose", "tulip"}
    assert payload["received_date"] == "2026-12-04"
    assert payload["bouquet_title"] == "졸업 선물"
    assert [t["content"] for t in payload["history"]] == ["질문1", "답변1", "질문2", "답변2"]
    prompt = c.captured["messages"][-1]["content"]
    assert "받은 지 3일째" in prompt and "졸업 선물" in prompt
    assert "튤립 - " in prompt  # Azure 검색에서 빠진 꽃은 로컬 문서로 보충됨.
    stored = list(c.db.scalars(select(c.ChatHistory).where(c.ChatHistory.question == "관리법 알려줘")))
    assert len(stored) == 1 and stored[0].sources == body["sources"]


def test_explicit_flower_override_preserves_existing_backend_behavior(connected):
    c = connected
    response = c.client.post("/chat", json={"message": "관리법", "record_id": c.record.record_id,
                                           "flower_ids": ["daisy"]}, headers=c.headers)
    assert response.status_code == 200
    assert c.captured["payload"]["flower_ids"] == ["daisy"]


@pytest.mark.skip(reason='main에서 history=[] 전달을 전제로 함. history 연동은 대화 저장 정책 확정 후 진행.')
def test_general_chat_does_not_leak_other_record_context(connected):
    c = connected
    response = c.client.post("/chat", json={"message": "일반 관리법", "flower_ids": ["rose"]}, headers=c.headers)
    assert response.status_code == 200
    assert c.captured["payload"]["history"] == []
    assert c.captured["payload"]["received_date"] is None
    assert c.captured["payload"]["bouquet_title"] is None


@pytest.mark.parametrize("case,expected", [("other_user", 403), ("absent_record", 404), ("invalid_user", 400)])
@pytest.mark.parametrize("message", ["질문", "받은 지 며칠째야?"])
def test_authorization_stops_before_rag(connected, case, expected, message):
    c = connected
    headers = {"X-User-Id": c.other.user_id} if case == "other_user" else c.headers
    record_id = "absent" if case == "absent_record" else c.record.record_id
    if case == "invalid_user": headers = {}
    response = c.client.post("/chat", json={"message": message, "record_id": record_id}, headers=headers)
    assert response.status_code == expected
    assert "payload" not in c.captured


@pytest.mark.parametrize("failure", ["rag_unavailable",
    "bad_source",
    "missing_answer",
    "bad_boolean",
    "timeout"])
def test_invalid_or_failed_rag_is_503_and_not_saved(connected, monkeypatch, failure):
    from bloomnote_rag import azure
    c = connected
    before = c.db.scalar(select(func.count()).select_from(c.ChatHistory))
    if failure == "rag_unavailable":
        def fail(*args, **kwargs):
            raise azure.RagUnavailable("TIMEOUT", "fake timeout")
        monkeypatch.setattr(azure, "chat", fail)
    else:
        async def bad_reply(self, url, **kwargs):
            if failure == "timeout": raise httpx.ReadTimeout("fake timeout")
            body = {"answer": "답변", "resolved_flower_ids": ["rose"], "sources": [], "needs_clarification": False}
            if failure == "bad_source": body["sources"] = [{"publisher": "기관", "url": "https://example.test"}]
            if failure == "missing_answer": del body["answer"]
            if failure == "bad_boolean": body["needs_clarification"] = "false"
            return httpx.Response(200, json=body, request=httpx.Request("POST", url))
        monkeypatch.setattr(httpx.AsyncClient, "post", bad_reply)
    response = c.client.post("/chat", json={"message": "실패할 질문", "record_id": c.record.record_id}, headers=c.headers)
    timed_out = failure in ("rag_unavailable", "timeout")
    assert response.status_code == (504 if timed_out else 503)
    assert response.json()["error_code"] == ("AI_TIMEOUT" if timed_out else "AI_UNAVAILABLE")
    assert c.db.scalar(select(func.count()).select_from(c.ChatHistory)) == before


@pytest.mark.skip(reason='mock 출처를 빈 객체 배열로 바꾸는 전제. 이번에는 기존 문자열 출처를 유지.')
def test_mock_sources_are_an_empty_object_array(connected, monkeypatch):
    from app import config
    c = connected
    monkeypatch.setattr(config, "USE_MOCK", True)
    response = c.client.post("/chat", json={"message": "질문"}, headers=c.headers)
    assert response.status_code == 200
    assert response.json()["sources"] == [] and "payload" not in c.captured


def test_backend_seed_projection_fits_models_without_database_updates(backend_app):
    from app.models import Flower
    from app.schemas import FlowerOut
    from app.seed import FLOWERS
    from bloomnote_rag.export_flowers import backend_flower_records, flower_records
    rows = backend_flower_records()
    fields = set(Flower.__table__.columns.keys())
    assert len(rows) == 12
    assert {r["flower_id"] for r in rows} == {r["flower_id"] for r in FLOWERS}
    for row in rows:
        assert set(row) == fields
        Flower(**row)  # 매핑 생성만 검사. DB 저장·커밋 없음.
        assert FlowerOut.model_validate(row).model_dump() == row
        for col in Flower.__table__.columns:
            limit = getattr(col.type, "length", None)
            if limit is not None: assert len(row[col.name]) <= limit
    assert "care" in flower_records()[0] and "recognizable" in flower_records()[0]


def test_chat_openapi_contract_is_unchanged(backend_app):
    import json
    from pathlib import Path
    shared = Path(__file__).resolve().parents[3] / "shared" / "openapi.json"
    stored = json.loads(shared.read_text(encoding="utf-8"))
    current = backend_app.openapi()
    for name in ("ChatIn", "ChatOut"):
        assert current["components"]["schemas"][name] == stored["components"]["schemas"][name]
    assert current["paths"]["/chat"] == stored["paths"]["/chat"]


def test_record_context_reaches_answer_without_history_or_source_change(connected, monkeypatch):
    import dev_server
    original = dev_server.answer
    seen = {}
    def capture(*args, **kwargs):
        seen.update(kwargs)
        return original(*args, **kwargs)
    monkeypatch.setattr(dev_server, "answer", capture)
    c = connected
    response = c.client.post("/chat", json={"message": "관리법 알려줘", "record_id": c.record.record_id,
        "received_date": "1999-01-01", "bouquet_title": "untrusted"}, headers=c.headers)
    assert response.status_code == 200, response.text
    assert c.captured["payload"]["received_date"] == "2026-12-04"
    assert c.captured["payload"]["bouquet_title"] == "졸업 선물"
    assert "history" not in c.captured["payload"]
    assert seen["received_date"] == date(2026, 12, 4)
    assert seen["bouquet_title"] == "졸업 선물"
    prompt = c.captured["messages"][-1]["content"]
    assert "받은 지 3일째" in prompt and "졸업 선물" in prompt
    assert all(set(s) == {"title", "publisher", "url"} for s in response.json()["sources"])
    assert c.record.received_date == date(2026, 12, 4) and c.record.title == "졸업 선물"


def test_general_and_undated_record_have_no_invented_context(connected):
    c = connected
    c.record.received_date = None
    c.record.title = ""
    c.db.commit()
    for extra in ({}, {"record_id": c.record.record_id}):
        response = c.client.post("/chat", json={"message": "관리법", **extra}, headers=c.headers)
        assert response.status_code == 200
        payload = c.captured["payload"]
        assert payload["received_date"] is None
        assert payload["bouquet_title"] == ("" if extra else None)
        assert "history" not in payload


def test_record_care_uses_same_authorized_context(connected):
    c = connected
    response = c.client.get(f"/records/{c.record.record_id}/care", headers=c.headers)
    assert response.status_code == 200
    assert c.captured["payload"]["received_date"] == "2026-12-04"
    assert c.captured["payload"]["bouquet_title"] == "졸업 선물"
    assert "받은 지 3일째" in c.captured["messages"][-1]["content"]


def test_legacy_strings_mock_and_mixed_sources_remain_compatible_without_rewriting_history(connected, monkeypatch):
    from app.schemas import CareOut, ChatOut
    c = connected
    old_row = c.db.scalars(select(c.ChatHistory)).first()
    old_row.sources = ["[1] 과거 자료 | https://example.test/old"]
    c.db.commit()
    before = list(old_row.sources)
    legacy = "[1] 기관 · 과거 자료 | https://example.test/legacy"
    sources = [legacy, "mock", {"title": "새 자료", "publisher": "기관", "url": "https://example.test/new"},
               {"title": "기존 객체", "url": "https://example.test/object"}]
    async def mixed_reply(self, url, **kwargs):
        return httpx.Response(200, json={"answer": "안내 [1]", "resolved_flower_ids": ["rose"],
            "sources": sources, "needs_clarification": False}, request=httpx.Request("POST", url))
    monkeypatch.setattr(httpx.AsyncClient, "post", mixed_reply)
    response = c.client.post("/chat", json={"message": "관리법"}, headers=c.headers)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["sources"][:3] == sources[:3]
    assert body["sources"][3] == {**sources[3], "publisher": ""}
    assert ChatOut.model_validate(body).model_dump() == body
    assert CareOut(care=body["answer"], sources=body["sources"]).model_dump()["sources"] == body["sources"]
    c.db.refresh(old_row)
    assert old_row.sources == before


def test_old_record_age_uses_authorized_db_date_and_skips_search_and_gpt(connected, monkeypatch):
    from bloomnote_rag import azure, chat
    c = connected
    c.record.received_date = date(2026, 11, 1)
    c.db.commit()
    def forbidden(*args, **kwargs):
        pytest.fail("record-date answer must not use documents or GPT")
    monkeypatch.setattr(chat, "retrieve", forbidden)
    monkeypatch.setattr(chat, "flower_documents", forbidden)
    monkeypatch.setattr(azure, "embed", forbidden)
    monkeypatch.setattr(azure, "chat", forbidden)
    response = c.client.post("/chat", json={"message": "받은 지 얼마나 됐어?", "record_id": c.record.record_id,
        "received_date": "2026-12-06"}, headers=c.headers)
    assert response.status_code == 200, response.text
    assert "36일째" in response.json()["answer"]
    assert response.json()["sources"] == []
    assert c.captured["payload"]["received_date"] == "2026-11-01"
    assert c.record.received_date == date(2026, 11, 1)
    stored = c.db.scalars(select(c.ChatHistory).where(c.ChatHistory.question == "받은 지 얼마나 됐어?")).one()
    assert stored.sources == []


def test_direct_record_keeps_rag_context_and_owner_checks_after_main_merge(connected):
    c = connected
    created = c.client.post("/records/direct", headers=c.headers, json={
        "flower_ids": ["rose"], "title": "개인 꽃다발 기록", "received_date": "2026-12-04"})
    assert created.status_code == 201
    record_id = created.json()["record_id"]
    response = c.client.post("/chat", headers=c.headers, json={"message": "관리법", "record_id": record_id})
    assert response.status_code == 200
    assert c.captured["payload"] == {
        "message": "관리법", "flower_ids": ["rose"],
        "received_date": "2026-12-04", "bouquet_title": "개인 꽃다발 기록"}
    context = c.captured["messages"][-1]["content"]
    assert "개인 꽃다발 기록" in context and "받은 지 3일째" in context
    assert response.json()["sources"] and isinstance(response.json()["sources"][0], dict)
    c.captured.clear()
    denied = c.client.post("/chat", headers={"X-User-Id": c.other.user_id},
                           json={"message": "관리법", "record_id": record_id})
    assert denied.status_code == 403 and not c.captured
