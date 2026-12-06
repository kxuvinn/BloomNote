"""백엔드 수정 없이 RAG 자체 HTTP 계약과 문맥·출처 처리를 검증한다."""
from datetime import date
import json

from fastapi.testclient import TestClient
import pytest


@pytest.fixture
def rag_interface(monkeypatch):
    import dev_server
    from bloomnote_rag import answer, azure
    from bloomnote_rag.config import Settings
    from bloomnote_rag.documents import all_chunks

    settings = Settings(mode="azure", openai_endpoint="https://example.openai.azure.com",
                        openai_api_key="fake", chat_deployment="fake",
                        search_endpoint="https://example.search.windows.net", search_api_key="fake")
    monkeypatch.setattr(dev_server, "answer", lambda *args, **kwargs:
                        answer(*args, settings=settings, today=date(2026, 12, 6), **kwargs))
    monkeypatch.setattr(azure, "embed", lambda *args: [[0.0] * 1536])
    chunk = next(c for c in all_chunks() if c.flower_id == "rose" and c.sources)
    hit = {"id": chunk.id, "doc_id": chunk.doc_id, "doc_type": chunk.doc_type,
           "flower_id": chunk.flower_id, "doc_title": chunk.doc_title,
           "section": chunk.section, "content": chunk.text,
           "sources_json": json.dumps([{"title": s.title, "url": s.url} for s in chunk.sources])}
    monkeypatch.setattr(azure, "search", lambda *args, **kwargs: [hit])
    seen = {}
    def fake_chat(messages, settings, deployment=None):
        seen["messages"] = messages
        return "자료에 따른 안내예요 [1].", {}
    monkeypatch.setattr(azure, "chat", fake_chat)
    client = TestClient(dev_server.app)
    yield client, seen
    client.close()


def test_rag_accepts_expected_context_and_returns_object_sources(rag_interface):
    client, seen = rag_interface
    response = client.post("/chat", json={
        "message": "관리법 알려줘", "flower_ids": ["rose", "tulip"],
        "received_date": "2026-12-04", "bouquet_title": "졸업 선물",
        "history": [{"role": "user", "content": "이전 질문"},
                    {"role": "assistant", "content": "이전 답변"}],
    })
    assert response.status_code == 200, response.text
    body = response.json()
    assert set(body) == {"answer", "resolved_flower_ids", "sources", "needs_clarification"}
    assert body["resolved_flower_ids"] == ["rose", "tulip"]
    assert body["sources"] and all(set(s) == {"title", "url"} for s in body["sources"])
    assert "[1]" in body["answer"]
    messages = seen["messages"]
    assert [m["content"] for m in messages[1:-1]] == ["이전 질문", "이전 답변"]
    context = messages[-1]["content"]
    assert "받은 지 3일째" in context and "졸업 선물" in context
    assert "튤립 - " in context  # Azure 결과가 아닌 로컬 문서로 보충됨.


def test_rag_mock_is_available_without_backend_or_azure(rag_interface, monkeypatch):
    import dev_server
    from bloomnote_rag import answer
    from bloomnote_rag.config import Settings
    client, _ = rag_interface
    monkeypatch.setattr(dev_server, "answer", lambda *args, **kwargs:
                        answer(*args, settings=Settings(mode="mock"), **kwargs))
    response = client.post("/chat", json={"message": "오래 보관하려면?", "flower_ids": ["rose"]})
    assert response.status_code == 200
    assert "AI 호출 없음" in response.json()["answer"]


def test_main_compatible_route_keeps_sources_renderable_as_strings(rag_interface):
    client, _ = rag_interface
    response = client.post("/api/chat", json={"message": "관리법", "flower_ids": ["rose"]})
    assert response.status_code == 200
    body = response.json()
    assert body["sources"] and all(isinstance(s, str) for s in body["sources"])
    assert body["sources"][0].startswith("[1] ") and "https://" in body["sources"][0]
    assert "_debug" not in body


@pytest.mark.parametrize("payload", [{"message": ""}, {"message": "질문", "flower_ids": "rose"}])
def test_rag_rejects_invalid_request_shape(rag_interface, payload):
    client, _ = rag_interface
    assert client.post("/chat", json=payload).status_code == 422


@pytest.mark.parametrize("raw", ["잘못된 번호 [999]", "잘못된 형식 [1-999]"])
def test_rag_citation_validation_returns_503(rag_interface, monkeypatch, raw):
    from bloomnote_rag import azure
    client, _ = rag_interface
    monkeypatch.setattr(azure, "chat", lambda *args, **kwargs: (raw, {}))
    response = client.post("/chat", json={"message": "관리법", "flower_ids": ["rose"]})
    assert response.status_code == 503
    assert response.json()["error_code"] == "AI_UNAVAILABLE"


@pytest.mark.parametrize("code", ["TIMEOUT", "AUTH"])
def test_rag_external_failures_are_sanitized(rag_interface, monkeypatch, code):
    from bloomnote_rag import azure
    client, _ = rag_interface
    def fail(*args, **kwargs):
        raise azure.RagUnavailable(code, "가짜 상세 오류")
    monkeypatch.setattr(azure, "chat", fail)
    response = client.post("/chat", json={"message": "관리법", "flower_ids": ["rose"]})
    assert response.status_code == (504 if code == "TIMEOUT" else 503)
    assert response.json()["error_code"] == ("AI_TIMEOUT" if code == "TIMEOUT" else "AI_UNAVAILABLE")
    assert "가짜 상세 오류" not in response.text


@pytest.fixture
def existing_main_service(backend_app, rag_interface, monkeypatch):
    import httpx
    from app import config
    from app.services import ai
    client, seen = rag_interface
    monkeypatch.setattr(config, "USE_MOCK", False)
    monkeypatch.setattr(config, "CHAT_API_URL", "http://rag.test")
    async def fake_post(self, url, *, json):
        assert url == "http://rag.test/api/chat"
        assert set(json) == {"message", "flower_ids", "received_date", "bouquet_title"}
        seen["main_payload"] = json
        return client.post("/api/chat", json=json)
    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)
    return ai, seen


def test_unchanged_main_service_accepts_rag_compatible_reply(existing_main_service):
    from app.schemas import ChatOut
    service, seen = existing_main_service
    response = service.chat("관리법", ["rose", "tulip"])
    assert ChatOut.model_validate(response).model_dump() == response
    assert response["sources"] and all(isinstance(s, str) for s in response["sources"])
    assert seen["main_payload"]["flower_ids"] == ["rose", "tulip"]


@pytest.mark.parametrize("override", [[], ["daisy"]])
def test_existing_main_record_mapping_uses_fake_session_without_db(existing_main_service, monkeypatch, override):
    from types import SimpleNamespace
    from app.routers import ai as router
    from app.schemas import ChatIn
    _, seen = existing_main_service
    user = SimpleNamespace(user_id="test-user")
    record = SimpleNamespace(bouquet=SimpleNamespace(flowers=[SimpleNamespace(flower_id="rose"),
                                                            SimpleNamespace(flower_id="tulip")]),
                             received_date=date(2026, 12, 4), title="전달되지 않는 기록 제목")
    def owned_record(db, record_id, current_user):
        assert record_id == "record-test" and current_user is user
        return record
    monkeypatch.setattr(router, "owned_record", owned_record)
    class FakeSession:
        def __init__(self): self.rows, self.commits = [], 0
        def add(self, row): self.rows.append(row)
        def commit(self): self.commits += 1
    db = FakeSession()
    response = router.chat(ChatIn(message="관리법", record_id="record-test", flower_ids=override), user=user, db=db)
    assert seen["main_payload"]["flower_ids"] == (override or ["rose", "tulip"])
    assert seen["main_payload"]["received_date"] == "2026-12-04"
    assert seen["main_payload"]["bouquet_title"] == record.title
    assert "history" not in seen["main_payload"]
    assert record.title in seen["messages"][-1]["content"]
    assert len(db.rows) == 1 and db.rows[0].sources == response["sources"] and db.commits == 1
    # FakeSession 호출만 검사하며 실제 DB 연결·쓰기·commit은 하지 않는다.


@pytest.mark.parametrize("code", ["TIMEOUT", "AUTH"])
def test_existing_main_maps_rag_failure_to_existing_503(existing_main_service, monkeypatch, code):
    from app.errors import ApiError
    from bloomnote_rag import azure
    service, _ = existing_main_service
    def fail(*args, **kwargs):
        raise azure.RagUnavailable(code, "가짜 내부 오류")
    monkeypatch.setattr(azure, "chat", fail)
    with pytest.raises(ApiError) as caught:
        service.chat("관리법", ["rose"])
    assert caught.value.status == (504 if code == "TIMEOUT" else 503)
    assert caught.value.code == ("AI_TIMEOUT" if code == "TIMEOUT" else "AI_UNAVAILABLE")


def test_both_routes_share_rag_answer_and_only_change_source_representation(rag_interface):
    client, _ = rag_interface
    payload = {"message": "관리법 알려줘", "flower_ids": ["rose", "tulip"]}
    direct = client.post("/chat", json=payload)
    compatible = client.post("/api/chat", json=payload)
    assert direct.status_code == compatible.status_code == 200
    a, b = direct.json(), compatible.json()
    for key in ("answer", "resolved_flower_ids", "needs_clarification"):
        assert a[key] == b[key]
    assert b["sources"] == [f"[{i}] {source['title']} | {source['url']}"
                             for i, source in enumerate(a["sources"], 1)]


@pytest.mark.parametrize("path", ["/chat", "/api/chat"])
def test_m7_is_a_successful_refusal_on_both_routes_without_azure(rag_interface, monkeypatch, path):
    from bloomnote_rag import azure
    client, _ = rag_interface
    def forbidden(*args, **kwargs):
        pytest.fail("미지원 질문에 Azure 호출 발생")
    monkeypatch.setattr(azure, "embed", forbidden)
    monkeypatch.setattr(azure, "search", forbidden)
    monkeypatch.setattr(azure, "chat", forbidden)
    response = client.post(path, json={"message": "벚꽃 꽃말 알려줘", "flower_ids": [], "debug": True})
    assert response.status_code == 200
    assert "확인된 자료가 없습니다" in response.json()["answer"]
    assert response.json()["sources"] == []
    if path == "/chat":
        assert response.json()["_debug"]["chat_attempted"] is False
    else:
        assert "_debug" not in response.json()


@pytest.mark.parametrize("route", ["/chat", "/api/chat"])
def test_uncited_answer_returns_reference_list_without_api_shape_change(rag_interface, monkeypatch, route):
    from bloomnote_rag import azure
    client, _ = rag_interface
    monkeypatch.setattr(azure, "chat", lambda *args, **kwargs: ("자료에 따른 안내예요.", {}))
    response = client.post(route, json={"message": "관리법", "flower_ids": ["rose"]})
    assert response.status_code == 200
    body = response.json()
    assert "[1]" not in body["answer"]
    assert body["sources"]
    assert all(isinstance(s, dict if route == "/chat" else str) for s in body["sources"])
