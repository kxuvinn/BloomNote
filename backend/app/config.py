import os
import math
from urllib.parse import urlsplit
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()


def _env(name: str, default: str = "") -> str:
    return os.getenv(name) or default


USE_MOCK = _env("USE_MOCK", "true").lower() != "false"
DATABASE_URL = _env("DATABASE_URL", "sqlite:///./bloomnote.db")
# Azure Portal에서 복사한 postgresql:// 주소도 psycopg 드라이버로 연결되게 한다
for _prefix in ("postgresql://", "postgres://"):
    if DATABASE_URL.startswith(_prefix):
        DATABASE_URL = "postgresql+psycopg://" + DATABASE_URL[len(_prefix):]
QR_BASE_URL = _env("QR_BASE_URL", "http://localhost:8000/cards").rstrip("/")
UPLOAD_DIR = _env("UPLOAD_DIR", "uploads")
STORAGE_CONNECTION_STRING = _env("AZURE_STORAGE_CONNECTION_STRING")
STORAGE_CONTAINER = _env("AZURE_STORAGE_CONTAINER", "photos")
VISION_API_URL = _env("VISION_API_URL")
CHAT_API_URL = _env("CHAT_API_URL").rstrip("/")
RAG_SERVICE_API_KEY = _env("RAG_SERVICE_API_KEY").strip()


def validate_chat_settings(url: str, key: str) -> None:
    if not url:
        return
    endpoint = urlsplit(url)
    local_http = endpoint.scheme == "http" and endpoint.hostname in {"localhost", "127.0.0.1", "::1"}
    if (endpoint.scheme != "https" and not local_http) or not endpoint.hostname or endpoint.username or endpoint.password or endpoint.query or endpoint.fragment:
        raise ValueError("CHAT_API_URL requires HTTPS (HTTP is only allowed on loopback)")
    if endpoint.scheme == "https" and not key:
        raise ValueError("RAG_SERVICE_API_KEY is required for HTTPS RAG")
    if key and (not key.isascii() or any(not 33 <= ord(c) <= 126 for c in key)):
        raise ValueError("RAG_SERVICE_API_KEY must be an ASCII token")


if not USE_MOCK:
    validate_chat_settings(CHAT_API_URL, RAG_SERVICE_API_KEY)
# 이 파일이 있으면 /vision/predict/upload가 실제 모델을 쓴다 (USE_MOCK과 무관)
VISION_MODEL_PATH = _env("VISION_MODEL_PATH",
                         str(Path(__file__).resolve().parent.parent / "model" / "model.pt"))
CORS_ORIGINS = [o.strip() for o in _env("CORS_ORIGINS", "*").split(",")]

AI_TIMEOUT_SECONDS = 20
CHAT_TIMEOUT_SECONDS = float(_env("CHAT_TIMEOUT_SECONDS", "30"))
if not math.isfinite(CHAT_TIMEOUT_SECONDS) or CHAT_TIMEOUT_SECONDS <= 0:
    raise ValueError("CHAT_TIMEOUT_SECONDS must be finite and positive")
CONFIDENCE_THRESHOLD = 0.6
MAX_IMAGE_BYTES = 10 * 1024 * 1024
