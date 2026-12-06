"""백엔드 통합 검사는 .env·외부 네트워크·실제 DB를 사용하지 않는다."""
import socket
import sys
from pathlib import Path

import httpx
import pytest

RAG_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAG_ROOT))
sys.path.insert(0, str(RAG_ROOT.parents[1] / "backend"))


@pytest.fixture(autouse=True)
def block_external_network(monkeypatch):
    connect = socket.socket.connect

    def local_socketpair_only(sock, address):
        # Windows asyncio의 내부 socketpair만 허용. HTTP 전송은 아래에서 별도 차단.
        if isinstance(address, tuple) and address[0] in ("127.0.0.1", "::1"):
            return connect(sock, address)
        pytest.fail("통합 테스트에서 외부 네트워크 호출 발생")

    def reject_http(*args, **kwargs):
        pytest.fail("HTTP는 ASGI 또는 가짜 응답으로 대체해야 합니다")

    monkeypatch.setattr(socket.socket, "connect", local_socketpair_only)
    monkeypatch.setattr(httpx.HTTPTransport, "handle_request", reject_http)
    async def reject_async_http(*args, **kwargs):
        pytest.fail("Async HTTP must use ASGI or a fake response")
    monkeypatch.setattr(httpx.AsyncHTTPTransport, "handle_async_request", reject_async_http)


@pytest.fixture(scope="session")
def backend_app(tmp_path_factory):
    import os
    from unittest.mock import patch

    temporary = tmp_path_factory.mktemp("backend-isolated")
    safe_env = {
        "DATABASE_URL": "sqlite:///:memory:", "USE_MOCK": "true",
        "UPLOAD_DIR": str(temporary), "AZURE_STORAGE_CONNECTION_STRING": "",
        "VISION_MODEL_PATH": str(temporary / "absent-model.pt"),
        "CHAT_API_URL": "", "VISION_API_URL": "", "RAG_MODE": "mock",
    }
    # 테스트 프로세스에서만 dotenv 자동 탐색을 막는다.
    with patch.dict(os.environ, safe_env):
        with patch("dotenv.load_dotenv", return_value=False):
            from app.main import app
        yield app
