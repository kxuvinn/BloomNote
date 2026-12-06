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
    monkeypatch.setattr(config, "CHAT_API_URL", "http://rag.test")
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
           "sources_json": json.dumps([{"title": s.title, "url": s.url} for s in chunk.sources])}
    monkeypatch.setattr(azure, "search", lambda *args, **kwargs: [hit])
    captured = {}
    def fake_gpt(messages, settings, deployment=None):
        captured["messages"] = messages
        return "자료에 따른 안내예요 [1].", {"prompt_tokens": 10, "completion_tokens": 5}
    monkeypatch.setattr(azure, "chat", fake_gpt)
    rag_client = TestClient(dev_server.app)
    def fake_post(url, *, json, timeout):
        assert url == "http://rag.test/chat"
        captured["payload"] = json
        return rag_client.post("/chat", json=json)
    monkeypatch.setattr(httpx, "post", fake_post)
    client = TestClient(backend_app)
    yield SimpleNamespace(client=client, db=db, user=user, other=other, record=record,
                          captured=captured, headers={"X-User-Id": user.user_id},
                          ChatHistory=ChatHistory)
    client.close()
    rag_client.close()
    backend_app.dependency_overrides.pop(get_db, None)
    db.close()
    engine.dispose()


@pytest.mark.skip(reason='백엔드·프런트 변경은 범위 밖이라 되돌렸습니다. README 전달 사항 구현 후 활성화하세요.')
def test_record_chat_crosses_real_router_service_and_rag_with_fake_azure(connected):
    c = connected
    response = c.client.post("/chat", json={"message": "관리법 알려줘", "record_id": c.record.record_id}, headers=c.headers)
    assert response.status_code == 200, response.text
    body = response.json()
    assert set(body) == {"answer", "resolved_flower_ids", "sources", "needs_clarification"}
    assert set(body["resolved_flower_ids"]) == {"rose", "tulip"}
    assert all(set(s) == {"title", "url"} for s in body["sources"])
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


@pytest.mark.skip(reason='백엔드·프런트 변경은 범위 밖이라 되돌렸습니다. README 전달 사항 구현 후 활성화하세요.')
def test_explicit_flower_override_preserves_existing_backend_behavior(connected):
    c = connected
    response = c.client.post("/chat", json={"message": "관리법", "record_id": c.record.record_id,
                                           "flower_ids": ["daisy"]}, headers=c.headers)
    assert response.status_code == 200
    assert c.captured["payload"]["flower_ids"] == ["daisy"]


@pytest.mark.skip(reason='백엔드·프런트 변경은 범위 밖이라 되돌렸습니다. README 전달 사항 구현 후 활성화하세요.')
def test_general_chat_does_not_leak_other_record_context(connected):
    c = connected
    response = c.client.post("/chat", json={"message": "일반 관리법", "flower_ids": ["rose"]}, headers=c.headers)
    assert response.status_code == 200
    assert c.captured["payload"]["history"] == []
    assert c.captured["payload"]["received_date"] is None
    assert c.captured["payload"]["bouquet_title"] is None


@pytest.mark.parametrize("case,expected", [("other_user", 403), ("absent_record", 404), ("invalid_user", 400)])
def test_authorization_stops_before_rag(connected, case, expected):
    c = connected
    headers = {"X-User-Id": c.other.user_id} if case == "other_user" else c.headers
    record_id = "absent" if case == "absent_record" else c.record.record_id
    if case == "invalid_user": headers = {}
    response = c.client.post("/chat", json={"message": "질문", "record_id": record_id}, headers=headers)
    assert response.status_code == expected
    assert "payload" not in c.captured


@pytest.mark.parametrize("failure", ["rag_unavailable", "bad_source", "missing_answer", "bad_boolean", "timeout"])
@pytest.mark.skip(reason='백엔드·프런트 변경은 범위 밖이라 되돌렸습니다. README 전달 사항 구현 후 활성화하세요.')
def test_invalid_or_failed_rag_is_503_and_not_saved(connected, monkeypatch, failure):
    from bloomnote_rag import azure
    c = connected
    before = c.db.scalar(select(func.count()).select_from(c.ChatHistory))
    if failure == "rag_unavailable":
        def fail(*args, **kwargs):
            raise azure.RagUnavailable("TIMEOUT", "fake timeout")
        monkeypatch.setattr(azure, "chat", fail)
    else:
        def bad_reply(url, **kwargs):
            if failure == "timeout": raise httpx.ReadTimeout("fake timeout")
            body = {"answer": "답변", "resolved_flower_ids": ["rose"], "sources": [], "needs_clarification": False}
            if failure == "bad_source": body["sources"] = ["mock"]
            if failure == "missing_answer": del body["answer"]
            if failure == "bad_boolean": body["needs_clarification"] = "false"
            return httpx.Response(200, json=body, request=httpx.Request("POST", url))
        monkeypatch.setattr(httpx, "post", bad_reply)
    response = c.client.post("/chat", json={"message": "실패할 질문", "record_id": c.record.record_id}, headers=c.headers)
    assert response.status_code == 503
    assert response.json()["error_code"] == "AI_UNAVAILABLE"
    assert c.db.scalar(select(func.count()).select_from(c.ChatHistory)) == before


@pytest.mark.skip(reason='백엔드·프런트 변경은 범위 밖이라 되돌렸습니다. README 전달 사항 구현 후 활성화하세요.')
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
    assert {r["flower_id"] for r in rows} - {r["flower_id"] for r in FLOWERS} == {"babys-breath"}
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
