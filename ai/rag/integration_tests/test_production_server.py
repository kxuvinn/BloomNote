"""Production ASGI boundary, with no dotenv, sockets or cloud model calls."""
from dataclasses import replace
from datetime import date
from fnmatch import fnmatchcase
import json
from pathlib import Path

from fastapi.testclient import TestClient
import httpx
import pytest

from bloomnote_rag import azure
from bloomnote_rag.config import Settings
from bloomnote_rag.documents import all_chunks
from production_server import AUTH_HEADER, create_app

KEY = "local-test-token-not-a-real-secret"
HEADERS = {AUTH_HEADER: KEY}
BASE = Settings(mode="azure", openai_endpoint="https://fake.openai.azure.com",
                openai_api_key="fake", chat_deployment="fake", embedding_dimensions=3,
                search_endpoint="https://fake.search.windows.net", search_api_key="fake")


@pytest.fixture
def production(monkeypatch):
    monkeypatch.setenv("RAG_SERVICE_API_KEY", KEY)
    monkeypatch.setattr(Settings, "from_env", classmethod(lambda cls: BASE))
    chunk = next(c for c in all_chunks() if c.id == "rose-3")
    hit = {"id": chunk.id, "doc_id": chunk.doc_id, "doc_type": chunk.doc_type,
           "flower_id": chunk.flower_id, "doc_title": chunk.doc_title,
           "section": chunk.section, "content": chunk.text,
           "sources_json": json.dumps([{"title": s.title, "publisher": s.publisher, "url": s.url}
                                       for s in chunk.sources])}
    facts = {"calls": [], "items": ["첫 주제 [2].", "둘째 주제 [1]."], "format": "care_list"}

    def fake_post(url, headers, body, timeout, what):
        if url.endswith("/embeddings"):
            facts["calls"].append("embedding")
            return {"data": [{"index": 0, "embedding": [0.0, 0.0, 0.0]}]}
        if "search.post.search" in url:
            facts["calls"].append("search")
            return {"value": [hit]}
        assert url.endswith("/chat/completions")
        facts["calls"].append("gpt")
        facts["record_title_present"] = "테스트 꽃다발" in body["messages"][-1]["content"]
        assert body["response_format"]["type"] == "json_schema"
        return {"choices": [{"finish_reason": "stop", "message": {"content": json.dumps(
            {"format": facts["format"], "items": facts["items"]}, ensure_ascii=False)}}]}

    monkeypatch.setattr(azure, "_post", fake_post)
    with TestClient(create_app()) as client:
        yield client, facts


def test_authenticated_response_preserves_structure_sources_and_record_context(production):
    client, facts = production
    response = client.post("/api/chat", headers=HEADERS, json={"message": "관리법", "flower_ids": ["rose"],
        "received_date": "2026-12-01", "bouquet_title": "테스트 꽃다발"})
    assert response.status_code == 200
    body = response.json()
    assert body["answer"] == "- 첫 주제 [1].\n- 둘째 주제 [2]."
    assert all(set(s) == {"title", "publisher", "url"} for s in body["sources"])
    assert len(body["sources"]) == 2 and body["sources"][0]["publisher"]
    assert set(body) == {"answer", "sources", "resolved_flower_ids", "needs_clarification"}
    assert facts["record_title_present"] and facts["calls"] == ["embedding", "search", "gpt"]


@pytest.mark.parametrize("headers", [{}, {AUTH_HEADER: "wrong"}, {AUTH_HEADER: ""},
    [(AUTH_HEADER, KEY), (AUTH_HEADER, "wrong")]])
def test_authentication_precedes_validation_and_external_calls(production, headers):
    client, facts = production
    response = client.post("/api/chat", headers=headers, content="not-json-sensitive")
    assert response.status_code == 401
    assert response.json()["error_code"] == "UNAUTHORIZED"
    assert "sensitive" not in response.text and KEY not in response.text
    assert facts["calls"] == []


@pytest.mark.parametrize("extra", [{"debug": True}, {"debug": False}, {"_debug": True},
    {"history": []}, {"context": "sensitive"}, {"received_date": "private-invalid-date"}])
def test_development_options_and_invalid_input_are_rejected_without_echo(production, extra):
    client, facts = production
    response = client.post("/api/chat", headers=HEADERS, json={"message": "관리법", **extra})
    assert response.status_code == 422
    assert response.json()["error_code"] == "INVALID_REQUEST"
    assert "sensitive" not in response.text and "private-invalid-date" not in response.text
    assert facts["calls"] == []


@pytest.mark.parametrize("path", ["/chat", "/docs", "/redoc", "/openapi.json", "/docs/oauth2-redirect",
                                 "/debug", "/api/chat/"])
def test_development_paths_are_not_registered(production, path):
    client, facts = production
    for method in (client.get, client.post):
        assert method(path, follow_redirects=False).status_code == 404
    assert {r.path for r in client.app.routes} == {"/health", "/api/chat"}
    assert facts["calls"] == []


def test_health_is_public_minimal_and_does_not_query_external_services(production):
    client, facts = production
    assert client.get("/health").json() == {"status": "ok"}
    assert facts["calls"] == []


@pytest.mark.parametrize("received,expected", [(date(2026, 11, 1), "일째"), (None, "날짜를 입력")])
def test_record_only_response_has_no_sources_or_external_calls(production, received, expected):
    client, facts = production
    response = client.post("/api/chat", headers=HEADERS, json={"message": "받은 지 며칠째야?",
        "received_date": received.isoformat() if received else None})
    assert response.status_code == 200 and expected in response.json()["answer"]
    assert response.json()["sources"] == [] and facts["calls"] == []


@pytest.mark.parametrize("failure,status,code", [(azure.RagUnavailable("TIMEOUT", "sensitive"), 504, "AI_TIMEOUT"),
    (azure.RagUnavailable("AUTH", "sensitive"), 503, "AI_UNAVAILABLE"),
    (ValueError("private/path sensitive"), 503, "AI_UNAVAILABLE"),
    (RuntimeError("private/path sensitive"), 503, "AI_UNAVAILABLE")])
def test_internal_failures_have_safe_existing_http_errors(production, monkeypatch, failure, status, code):
    client, _ = production
    def fail(*args, **kwargs):
        raise failure
    monkeypatch.setattr("production_server.answer", fail)
    response = client.post("/api/chat", headers=HEADERS, json={"message": "관리법"})
    assert response.status_code == status and response.json()["error_code"] == code
    assert "sensitive" not in response.text and "private/path" not in response.text


def test_response_adapter_drops_internal_fields(production, monkeypatch):
    client, _ = production
    monkeypatch.setattr("production_server.answer", lambda *a, **k: {
        "answer": "안내", "resolved_flower_ids": [], "sources": [], "needs_clarification": False,
        "_debug": {"context": "sensitive"}, "context": "sensitive"})
    response = client.post("/api/chat", headers=HEADERS, json={"message": "질문"})
    assert response.status_code == 200
    assert "sensitive" not in response.text and "_debug" not in response.text


@pytest.mark.parametrize("key,settings,error", [("", BASE, "RAG_SERVICE_API_KEY"),
    ("bad token", BASE, "RAG_SERVICE_API_KEY"), (KEY, Settings(), "RAG_MODE=azure"),
    (KEY, replace(BASE, openai_api_key=""), "AZURE_OPENAI_API_KEY")])
def test_bad_deployment_configuration_fails_at_startup(monkeypatch, key, settings, error):
    monkeypatch.setenv("RAG_SERVICE_API_KEY", key)
    monkeypatch.setattr(Settings, "from_env", classmethod(lambda cls: settings))
    with pytest.raises((RuntimeError, ValueError), match=error):
        with TestClient(create_app()):
            pytest.fail("invalid configuration must never serve requests")


def test_backend_sends_service_key_without_changing_payload_or_public_contract(production, backend_app, monkeypatch):
    from app import config
    from app.services import ai
    client, _ = production
    monkeypatch.setattr(config, "USE_MOCK", False)
    monkeypatch.setattr(config, "CHAT_API_URL", "https://rag.example.test")
    monkeypatch.setattr(config, "RAG_SERVICE_API_KEY", KEY)
    captured = {}
    async def forward(self, url, *, json, headers):
        assert url == "https://rag.example.test/api/chat"
        assert headers == HEADERS
        captured.update(json)
        return client.post("/api/chat", json=json, headers=headers)
    monkeypatch.setattr(httpx.AsyncClient, "post", forward)
    result = ai.chat("받은 지 며칠째야?", ["rose"], received_date=date(2026, 11, 1), bouquet_title="테스트 꽃다발")
    assert result["sources"] == []
    assert captured == {"message": "받은 지 며칠째야?", "flower_ids": ["rose"],
                        "received_date": "2026-11-01", "bouquet_title": "테스트 꽃다발"}


@pytest.mark.parametrize("url,key,valid", [("https://rag.example.test", KEY, True),
    ("https://rag.example.test", "", False), ("http://rag.example.test", KEY, False),
    ("http://127.0.0.1:8001", "", True), ("http://localhost:8001", KEY, True),
    ("https://user:password@rag.example.test", KEY, False),
    ("https://rag.example.test?key=secret", KEY, False), ("https://rag.example.test", "bad token", False)])
def test_backend_connection_settings_require_https_and_server_only_key(backend_app, url, key, valid):
    from app.config import validate_chat_settings
    if valid:
        validate_chat_settings(url, key)
    else:
        with pytest.raises(ValueError):
            validate_chat_settings(url, key)


@pytest.mark.parametrize("wrong_key,status,code", [(True, 503, "AI_UNAVAILABLE"), (False, 504, "AI_TIMEOUT")])
def test_backend_preserves_safe_authentication_and_timeout_failures(production, backend_app, monkeypatch, wrong_key, status, code):
    from app import config
    from app.errors import ApiError
    from app.services import ai
    client, facts = production
    monkeypatch.setattr(config, "USE_MOCK", False)
    monkeypatch.setattr(config, "CHAT_API_URL", "https://rag.example.test")
    monkeypatch.setattr(config, "RAG_SERVICE_API_KEY", "wrong" if wrong_key else KEY)
    def timeout(*args, **kwargs):
        raise azure.RagUnavailable("TIMEOUT", "sensitive")
    monkeypatch.setattr("production_server.answer", timeout)
    async def forward(self, url, *, json, headers):
        return client.post("/api/chat", json=json, headers=headers)
    monkeypatch.setattr(httpx.AsyncClient, "post", forward)
    with pytest.raises(ApiError) as caught:
        ai.chat("관리법", [])
    assert caught.value.status == status and caught.value.code == code
    assert "sensitive" not in caught.value.message
    assert facts["calls"] == []


def test_missing_packaged_documents_fail_startup(monkeypatch):
    monkeypatch.setenv("RAG_SERVICE_API_KEY", KEY)
    monkeypatch.setattr(Settings, "from_env", classmethod(lambda cls: BASE))
    monkeypatch.setattr("production_server.all_chunks", lambda: [])
    with pytest.raises(RuntimeError, match="knowledge documents"):
        with TestClient(create_app()):
            pytest.fail("missing documents must fail startup")


def test_container_recipe_uses_runtime_dependencies_and_explicit_payload():
    root = Path(__file__).resolve().parents[1]
    recipe = (root / "Dockerfile").read_text(encoding="utf-8")
    assert "COPY . " not in recipe and "--reload" not in recipe
    assert "USER rag" in recipe and '"production_server:create_app"' in recipe
    assert '"--factory"' in recipe
    for item in ("production_server.py", "bloomnote_rag/", "documents/", "requirements-runtime.txt"):
        assert f"COPY {item}" in recipe and (root / item).exists()
    ignore = (root / ".dockerignore").read_text(encoding="utf-8").splitlines()
    assert "**" in ignore
    runtime = (root / "requirements-runtime.txt").read_text(encoding="utf-8")
    assert "fastapi==0.165.0" in runtime and "pytest" not in runtime


def _context_includes(path, rules):
    """Static model of our */** patterns and parent matches, not a Docker build.

    Moby matches parent directories too; trailing slashes are not directory-only.
    Only the small syntax subset used in this repository is supported here.
    """
    def matches(pattern, parts):
        if not pattern:
            return not parts
        if pattern[0] == "**":
            return matches(pattern[1:], parts) or bool(parts and matches(pattern, parts[1:]))
        return bool(parts and fnmatchcase(parts[0], pattern[0]) and matches(pattern[1:], parts[1:]))

    parts, included = path.split("/"), True
    for line in rules:
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        include = line.startswith("!")
        pattern = line.removeprefix("!").strip("/").split("/")
        assert not any(char in line for char in "?[]\\"), "extend static model for new syntax"
        if any(matches(pattern, parts[:end]) for end in range(1, len(parts) + 1)):
            included = include
    return included


@pytest.mark.parametrize("path", [".env", ".env.azure", ".venv/Lib/helper.py", "logs/service.log",
    "eval/results/answer.json", "dev_server.py", "bloomnote_rag/.env", "bloomnote_rag/debug.log",
    "bloomnote_rag/credentials.key", "bloomnote_rag/__pycache__/chat.pyc",
    "bloomnote_rag/.venv/helper.py", "bloomnote_rag/temp.txt", "documents/care/.env",
    "documents/care/debug.log", "documents/care/results/answer.md", "documents/unknown/answer.md"])
def test_context_rules_exclude_synthetic_sensitive_and_development_paths(path):
    root = Path(__file__).resolve().parents[1]
    rules = (root / ".dockerignore").read_text(encoding="utf-8").splitlines()
    assert not _context_includes(path, rules)


def test_context_rules_keep_all_required_modules_and_twenty_one_documents():
    root = Path(__file__).resolve().parents[1]
    rules = (root / ".dockerignore").read_text(encoding="utf-8").splitlines()
    modules = list((root / "bloomnote_rag").glob("*.py"))
    documents = [p for group in ("flowers", "care", "occasions")
                 for p in (root / "documents" / group).glob("*.md")]
    assert len(documents) == 21
    required = modules + documents + [root / "production_server.py", root / "requirements-runtime.txt"]
    assert all(_context_includes(p.relative_to(root).as_posix(), rules) for p in required)
