"""Offline wall-clock/cancellation checks against the real HTTP adapters."""
import asyncio
from dataclasses import replace
from datetime import date
from time import monotonic

import httpx
import pytest
from fastapi.testclient import TestClient

from bloomnote_rag import answer, azure
from bloomnote_rag.api import BackendChatRequest
from bloomnote_rag.config import Settings


BASE = Settings(mode="azure", openai_endpoint="https://example.openai.azure.com",
                openai_api_key="fake", chat_deployment="fake",
                search_endpoint="https://example.search.windows.net", search_api_key="fake",
                embedding_dimensions=3, timeout_seconds=1, total_timeout_seconds=0.3)


@pytest.mark.parametrize("slow_stage", ["embedding", "search", "gpt"])
def test_sequential_stages_share_budget_and_cancel_active_io(monkeypatch, slow_stage):
    calls, completed, cancelled, closed = [], [], [], []
    stages = ["embedding", "search", "gpt"]
    async def handler(request):
        stage = ("embedding" if request.url.path.endswith("embeddings") else
                 "search" if "search.post.search" in request.url.path else "gpt")
        calls.append(stage)
        try:
            await asyncio.sleep(1 if stage == slow_stage else 0.08)
            completed.append(stage)
        except asyncio.CancelledError:
            cancelled.append(stage)
            raise
        if stage == "embedding":
            body = {"data": [{"index": 0, "embedding": [0, 0, 0]}]}
        elif stage == "search":
            body = {"value": []}  # real retrieval supplements the bouquet from local documents
        else:
            body = {"choices": [{"message": {"content": "안내"}}]}
        return httpx.Response(200, json=body)
    original = httpx.AsyncClient
    class Client(original):
        async def aclose(self):
            closed.append(True)
            await super().aclose()
        async def __aexit__(self, *args):
            closed.append(True)
            return await super().__aexit__(*args)
    monkeypatch.setattr(httpx, "AsyncClient", lambda **kwargs:
                        Client(**kwargs, transport=httpx.MockTransport(handler)))
    started = monotonic()
    with pytest.raises(azure.RagUnavailable) as caught:
        answer("관리법", ["rose"], settings=BASE)
    elapsed = monotonic() - started
    assert caught.value.code == "TIMEOUT"
    assert 0.25 <= elapsed < 0.8
    assert calls == stages[:stages.index(slow_stage) + 1]
    assert cancelled == [slow_stage]
    assert slow_stage not in completed
    assert len(closed) == len(calls)


def test_per_call_limit_also_cancels(monkeypatch):
    cancelled = []
    async def slow_post(self, *args, **kwargs):
        try:
            await asyncio.sleep(1)
        finally:
            cancelled.append(True)
    monkeypatch.setattr(httpx.AsyncClient, "post", slow_post)
    original = httpx.AsyncClient
    monkeypatch.setattr(httpx, "AsyncClient", lambda **kwargs:
                        original(**kwargs, transport=httpx.MockTransport(lambda r: None)))
    started = monotonic()
    with pytest.raises(azure.RagUnavailable) as caught:
        answer("관리법", ["rose"], settings=replace(BASE, timeout_seconds=0.05))
    assert caught.value.code == "TIMEOUT" and cancelled == [True]
    assert monotonic() - started < 0.8


def test_exhausted_budget_does_not_start_next_http_call(monkeypatch):
    from bloomnote_rag import budget
    token = budget._deadline.set(monotonic() - 1)
    monkeypatch.setattr(httpx.AsyncClient, "post", lambda *a, **k: pytest.fail("late call"))
    try:
        with pytest.raises(azure.RagUnavailable) as caught:
            azure._post("https://example.test", {}, {}, 15, "test")
        assert caught.value.code == "TIMEOUT"
    finally:
        budget._deadline.reset(token)


def test_backend_whole_exchange_timeout_cancels_and_returns_504(backend_app, monkeypatch):
    from app import config
    from app.errors import ApiError
    from app.services import ai
    cancelled = []
    async def slow_post(self, *args, **kwargs):
        try:
            await asyncio.sleep(1)
        finally:
            cancelled.append(True)
    monkeypatch.setattr(httpx.AsyncClient, "post", slow_post)
    original = httpx.AsyncClient
    monkeypatch.setattr(httpx, "AsyncClient", lambda **kwargs:
                        original(**kwargs, transport=httpx.MockTransport(lambda r: None)))
    monkeypatch.setattr(config, "USE_MOCK", False)
    monkeypatch.setattr(config, "CHAT_API_URL", "http://127.0.0.1:8001")
    monkeypatch.setattr(config, "CHAT_TIMEOUT_SECONDS", 0.05)
    with pytest.raises(ApiError) as caught:
        ai.chat("관리법", [])
    assert (caught.value.status, caught.value.code) == (504, "AI_TIMEOUT")
    assert cancelled == [True]


def test_slow_streaming_body_is_cancelled_and_closed(monkeypatch):
    closed = []
    class Body(httpx.AsyncByteStream):
        async def __aiter__(self):
            for _ in range(100):
                await asyncio.sleep(0.02)
                yield b" "
        async def aclose(self):
            closed.append(True)
    original = httpx.AsyncClient
    transport = httpx.MockTransport(lambda r: httpx.Response(200, stream=Body()))
    monkeypatch.setattr(httpx, "AsyncClient", lambda **kwargs: original(**kwargs, transport=transport))
    started = monotonic()
    with pytest.raises(azure.RagUnavailable) as caught:
        answer("관리법", ["rose"], settings=replace(BASE, total_timeout_seconds=0.1))
    assert caught.value.code == "TIMEOUT" and closed == [True]
    assert monotonic() - started < 0.6


@pytest.mark.parametrize("value", ["invalid", "2026-02-30", "", "20261204", "2026-12-04T00:00:00", 123])
def test_bad_date_is_explicit_at_http_and_answer_boundaries(value):
    import dev_server
    with TestClient(dev_server.app) as client:
        for path in ("/chat", "/api/chat"):
            response = client.post(path, json={"message": "관리법", "received_date": value})
            assert response.status_code == 422
            assert response.json()["detail"][0]["loc"] == ["body", "received_date"]
    with pytest.raises(ValueError, match="received_date"):
        answer("관리법", received_date=value, settings=Settings())


def test_date_internal_and_json_types_and_old_payload():
    assert BackendChatRequest(message="관리법").received_date is None
    body = BackendChatRequest(message="관리법", received_date="2026-12-04")
    assert body.received_date == date(2026, 12, 4)
    assert body.model_dump(mode="json")["received_date"] == "2026-12-04"


def test_default_timeout_order_and_validation(backend_app):
    from app import config
    assert Settings().timeout_seconds == 15
    assert Settings().total_timeout_seconds == 25 < config.CHAT_TIMEOUT_SECONDS == 30
    for invalid in (0, -1, float("nan"), float("inf")):
        with pytest.raises(ValueError):
            Settings(total_timeout_seconds=invalid)
