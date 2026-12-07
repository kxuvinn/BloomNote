"""Inspect only safe request fingerprints; never log prompts, source bodies or keys."""
from datetime import date
from hashlib import sha256
import json
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient


def digest(text):
    return sha256(text.encode()).hexdigest()


@pytest.fixture
def pipeline(monkeypatch):
    import dev_server
    from bloomnote_rag import chat, prompt
    from bloomnote_rag.config import Settings
    from bloomnote_rag.documents import all_chunks

    settings = Settings(mode="azure", openai_endpoint="https://fake.openai.azure.com",
                        openai_api_key="fake", chat_deployment="fake-chat", embedding_dimensions=3,
                        search_endpoint="https://fake.search.windows.net", search_api_key="fake")
    monkeypatch.setattr(Settings, "from_env", classmethod(lambda cls: settings))
    item = next(c for c in all_chunks() if c.id == "rose-3")
    hit = {"id": item.id, "doc_id": item.doc_id, "doc_type": item.doc_type,
           "flower_id": item.flower_id, "doc_title": item.doc_title,
           "section": item.section, "content": item.text,
           "sources_json": json.dumps([{"title": s.title, "publisher": s.publisher, "url": s.url}
                                       for s in item.sources])}
    facts = {"calls": [], "output": {}, "system_hash": ""}
    encode = json.dumps
    # Deliberately record hashes/counts/booleans only, even if a test fails.
    def require(condition, label):
        if not condition:
            raise AssertionError(label)
    root = Path(__file__).resolve().parents[1]
    require(Path(prompt.__file__).resolve() == root / "bloomnote_rag" / "prompt.py", "wrong prompt module")
    require(Path(chat.__file__).resolve() == root / "bloomnote_rag" / "chat.py", "wrong chat module")
    require(chat.build_messages is prompt.build_messages, "different message builder")
    client = TestClient(dev_server.app)

    async def fake_post(self, url, *, json, headers=None):
        if url == "http://127.0.0.1:8001/api/chat":
            facts["backend_history_absent"] = "history" not in json
            facts["record_fields_present"] = json.get("received_date") == "2026-12-01" and json.get("bouquet_title") == "test record"
            return client.post("/api/chat", json=json)
        if url.endswith("/embeddings"):
            facts["calls"].append("embedding")
            body = {"data": [{"index": 0, "embedding": [0.0, 0.0, 0.0]}]}
        elif "search.post.search" in url:
            facts["calls"].append("search")
            body = {"value": [hit]}
        elif url.endswith("/chat/completions"):
            facts["calls"].append("gpt")
            messages = json["messages"]
            system = messages[0]["content"]
            facts.update(system_hash=digest(system), roles=[m["role"] for m in messages],
                         system_count=sum(m["role"] == "system" for m in messages),
                         optional_detail_in_source="칼집" in messages[-1]["content"],
                         model=json["model"], max_tokens=json["max_tokens"], temperature=json["temperature"])
            require(facts["system_hash"] == digest(prompt.SYSTEM_PROMPT), "system prompt differs at final HTTP boundary")
            require(all(rule in system for rule in ("format=care_list", "짧은 항목 3~4개",
                    "상태를 질문했을 때만", "공백·목록 기호 포함 400자")), "format instructions missing at final HTTP boundary")
            require(json.get("response_format", {}).get("type") == "json_schema", "missing JSON Schema request")
            require(json["response_format"]["json_schema"]["strict"] is True, "non-strict schema request")
            body = {"choices": [{"finish_reason": "stop", "message": {"content": encode(facts["output"], ensure_ascii=False)}}],
                    "usage": {"total_tokens": 1}}
        else:
            raise AssertionError("unexpected HTTP target")
        return httpx.Response(200, json=body, request=httpx.Request("POST", url))

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)
    yield client, facts, settings
    client.close()


@pytest.mark.parametrize("path", ["/api/chat", "/chat"])
@pytest.mark.parametrize("output,expected,question", [
    ({"format": "care_list", "items": ["첫 주제 안내예요 [1].", "두 번째 주제 안내예요.", "세 번째 주제 안내예요."]},
     "- 첫 주제 안내예요 [1].\n- 두 번째 주제 안내예요.\n- 세 번째 주제 안내예요.", "장미 관리법"),
    ({"format": "text", "items": ["자연스러운 짧은 모사 답변이에요 [1]."]},
     "자연스러운 짧은 모사 답변이에요 [1].", "장미 꽃말"),
])
def test_final_model_request_has_schema_and_server_renders_public_string(pipeline, path, output, expected, question):
    client, facts, settings = pipeline
    facts["output"] = output
    response = client.post(path, json={"message": question, "flower_ids": ["rose"]})
    assert response.status_code == 200
    decoded = response.json()["answer"]
    assert digest(decoded) == digest(expected)
    assert decoded.count("\n") == expected.count("\n")
    assert facts["roles"] == ["system", "user"] and facts["system_count"] == 1
    assert facts["calls"] == ["embedding", "search", "gpt"]
    assert facts["optional_detail_in_source"] is True
    assert facts["model"] == settings.chat_deployment
    assert facts["max_tokens"] == settings.max_answer_tokens and facts["temperature"] == 0.2
    # JSON escapes newlines on the wire; decoded answer still contains real line breaks.
    if "\n" in decoded:
        assert "\\n" in response.text


def test_main_service_does_not_replace_prompt_or_flatten_lines(pipeline, backend_app, monkeypatch):
    from app import config
    from app.services import ai
    _, facts, _ = pipeline
    facts["output"] = {"format": "care_list", "items": ["첫 주제 [1].", "둘째 주제.", "셋째 주제."]}
    monkeypatch.setattr(config, "USE_MOCK", False)
    monkeypatch.setattr(config, "CHAT_API_URL", "http://127.0.0.1:8001")
    response = ai.chat("장미 관리법", ["rose"], received_date=date(2026, 12, 1), bouquet_title="test record")
    assert digest(response["answer"]) == digest("- 첫 주제 [1].\n- 둘째 주제.\n- 셋째 주제.")
    assert facts["backend_history_absent"] is True and facts["record_fields_present"] is True
    assert facts["roles"] == ["system", "user"] and facts["system_count"] == 1


def test_only_explicit_direct_chat_history_is_sent_at_lower_priority(pipeline):
    client, facts, _ = pipeline
    facts["output"] = {"format": "care_list", "items": ["첫 주제 [1].", "둘째 주제.", "셋째 주제."]}
    history = [{"role": "user", "content": "이전 질문"}, {"role": "assistant", "content": "이전 한 문단 답변"}]
    response = client.post("/chat", json={"message": "장미 관리법", "flower_ids": ["rose"], "history": history})
    assert response.status_code == 200
    assert facts["roles"] == ["system", "user", "assistant", "user"]
    assert facts["system_count"] == 1
    facts["calls"].clear()
    response = client.post("/api/chat", json={"message": "장미 관리법", "flower_ids": ["rose"], "history": history})
    assert response.status_code == 200
    assert facts["roles"] == ["system", "user"]


def test_structured_items_are_joined_before_citation_renumbering(pipeline):
    client, facts, _ = pipeline
    facts["output"] = {"format": "care_list", "items": ["첫 주제 [2].", "둘째 주제 [1].", "셋째 주제 [2]."]}
    response = client.post("/api/chat", json={"message": "장미 관리법", "flower_ids": ["rose"]})
    assert response.status_code == 200
    assert response.json()["answer"] == "- 첫 주제 [1].\n- 둘째 주제 [2].\n- 셋째 주제 [1]."
    assert len(response.json()["sources"]) == 2
    assert facts["calls"].count("gpt") == 1


@pytest.mark.parametrize("output", [{"format": "care_list", "items": []},
                                   {"format": "text", "items": []}])
def test_bad_structure_is_503_not_success_or_retry(pipeline, output):
    client, facts, _ = pipeline
    facts["output"] = output
    response = client.post("/api/chat", json={"message": "장미 관리법", "flower_ids": ["rose"]})
    assert response.status_code == 503
    assert response.json()["error_code"] == "AI_UNAVAILABLE"
    assert facts["calls"].count("gpt") == 1


def test_structured_no_evidence_keeps_empty_public_sources(pipeline):
    client, facts, _ = pipeline
    facts["output"] = {"format": "text", "items": ["확인된 자료가 없습니다."]}
    response = client.post("/api/chat", json={"message": "장미 관리법", "flower_ids": ["rose"]})
    assert response.status_code == 200
    assert response.json()["answer"] == "확인된 자료가 없습니다."
    assert response.json()["sources"] == []


@pytest.mark.parametrize("count", [1, 2, 3, 4, 5])
def test_valid_care_item_counts_are_200_without_extra_gpt_calls(pipeline, count, caplog):
    client, facts, _ = pipeline
    facts["output"] = {"format": "care_list", "items": [f"주제 {i} [1]." for i in range(count)]}
    response = client.post("/api/chat", json={"message": "관리법", "flower_ids": ["rose"]})
    assert response.status_code == 200
    assert response.json()["answer"] == "\n".join(f"- 주제 {i} [1]." for i in range(count))
    assert facts["calls"].count("gpt") == 1
    warnings = [r for r in caplog.records if r.name == "bloomnote_rag.answer_format"]
    assert len(warnings) == (0 if count in (3, 4) else 1)


@pytest.mark.parametrize("path", ["/chat", "/api/chat"])
@pytest.mark.parametrize("received,expected", [
    ("2026-12-07", "1일째"), ("2026-12-04", "4일째"), ("2026-11-01", "37일째"),
    (None, "받은 날짜를 입력"), ("2026-12-08", "미래"),
])
def test_record_only_http_responses_have_no_sources_or_external_calls(pipeline, monkeypatch, path, received, expected):
    from datetime import datetime, timezone
    from bloomnote_rag import chat

    class Clock:
        @classmethod
        def now(cls, tz):
            return datetime(2026, 12, 6, 15, 30, tzinfo=timezone.utc).astimezone(tz)

    monkeypatch.setattr(chat, "datetime", Clock)
    client, facts, _ = pipeline
    response = client.post(path, json={"message": "받은 지 며칠째야?", "received_date": received})
    assert response.status_code == 200
    assert expected in response.json()["answer"]
    assert response.json()["sources"] == []
    assert response.json()["needs_clarification"] is False
    assert facts["calls"] == []


@pytest.mark.parametrize("path", ["/chat", "/api/chat"])
@pytest.mark.parametrize("received", ["not-a-date", "2026-02-30", "2026-12-01T00:00:00", 123])
def test_invalid_record_date_is_422_before_external_calls(pipeline, path, received):
    client, facts, _ = pipeline
    response = client.post(path, json={"message": "받은 지 며칠째야?", "received_date": received})
    assert response.status_code == 422
    assert facts["calls"] == []
