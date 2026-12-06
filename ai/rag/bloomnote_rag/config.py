"""환경변수 설정. 키는 코드·문서에 적지 않고 .env / App Service 설정으로만 넣습니다."""
from __future__ import annotations

import os
import math
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
DOCUMENTS_DIR = Path(os.getenv("RAG_DOCUMENTS_DIR", ROOT / "documents"))


def _env(name: str, default: str = "") -> str:
    return os.getenv(name, default).strip()


def load_env_file(path: str) -> None:
    """명시한 파일만 로딩. 기존 프로세스 환경변수를 우선하며 값을 출력하지 않음."""
    from dotenv import load_dotenv

    if not Path(path).is_file():
        raise ValueError("지정한 환경설정 파일이 없습니다.")
    load_dotenv(path, override=False, interpolate=False, encoding="utf-8-sig")


@dataclass(frozen=True)
class Settings:
    # mock: Azure 호출 없이 로컬 키워드 검색 + 템플릿 답변 (개발용, 비용 0)
    # azure: Azure AI Search 하이브리드 검색 + Azure OpenAI 답변
    mode: str = "mock"

    openai_endpoint: str = ""
    openai_api_key: str = field(default="", repr=False)
    chat_deployment: str = ""
    embedding_deployment: str = "text-embedding-3-small"
    embedding_dimensions: int = 1536

    search_endpoint: str = ""
    search_api_key: str = field(default="", repr=False)
    search_admin_api_key: str = field(default="", repr=False)
    search_index: str = "bloomnote-rag"
    search_analyzer: str = "ko.microsoft"

    top_k: int = 6
    max_answer_tokens: int = 700
    timeout_seconds: float = 15.0
    total_timeout_seconds: float = 25.0

    def __post_init__(self) -> None:
        if self.mode not in ("mock", "azure"):
            raise ValueError("RAG_MODE는 mock 또는 azure여야 합니다.")
        if self.embedding_dimensions < 1 or self.top_k < 1 or self.max_answer_tokens < 1:
            raise ValueError("임베딩 차원, 검색 개수, 최대 답변 토큰은 양수여야 합니다.")
        if not math.isfinite(self.timeout_seconds) or self.timeout_seconds <= 0:
            raise ValueError("응답 제한 시간은 유한한 양수여야 합니다.")
        if not math.isfinite(self.total_timeout_seconds) or self.total_timeout_seconds <= 0:
            raise ValueError("전체 응답 제한 시간은 유한한 양수여야 합니다.")

    @classmethod
    def from_env(cls) -> "Settings":
        mode = _env("RAG_MODE", "mock").lower()
        if mode not in ("mock", "azure"):
            raise ValueError("RAG_MODE는 mock 또는 azure여야 합니다.")
        return cls(
            mode=mode,
            openai_endpoint=_env("AZURE_OPENAI_ENDPOINT").rstrip("/"),
            openai_api_key=_env("AZURE_OPENAI_API_KEY"),
            chat_deployment=_env("AZURE_OPENAI_CHAT_DEPLOYMENT"),
            embedding_deployment=_env("AZURE_OPENAI_EMBEDDING_DEPLOYMENT", "text-embedding-3-small"),
            embedding_dimensions=int(_env("AZURE_OPENAI_EMBEDDING_DIMENSIONS", "1536")),
            search_endpoint=_env("AZURE_SEARCH_ENDPOINT").rstrip("/"),
            search_api_key=_env("AZURE_SEARCH_API_KEY"),
            search_admin_api_key=_env("AZURE_SEARCH_ADMIN_API_KEY"),
            search_index=_env("AZURE_SEARCH_INDEX", "bloomnote-rag"),
            search_analyzer=_env("AZURE_SEARCH_ANALYZER", "ko.microsoft"),
            top_k=int(_env("RAG_TOP_K", "6")),
            max_answer_tokens=int(_env("RAG_MAX_ANSWER_TOKENS", "700")),
            timeout_seconds=float(_env("RAG_TIMEOUT_SECONDS", "15")),
            total_timeout_seconds=float(_env("RAG_TOTAL_TIMEOUT_SECONDS", "25")),
        )

    def require_azure(self, *, indexing: bool = False) -> None:
        required = [
            ("AZURE_OPENAI_ENDPOINT", self.openai_endpoint),
            ("AZURE_OPENAI_API_KEY", self.openai_api_key),
            ("AZURE_OPENAI_EMBEDDING_DEPLOYMENT", self.embedding_deployment),
            ("AZURE_SEARCH_ENDPOINT", self.search_endpoint),
        ]
        if indexing:
            required.append(("AZURE_SEARCH_ADMIN_API_KEY", self.search_admin_api_key))
        else:
            required.extend([
                ("AZURE_OPENAI_CHAT_DEPLOYMENT", self.chat_deployment),
                ("AZURE_SEARCH_API_KEY", self.search_api_key),
            ])
        missing = [name for name, value in required if not value]
        if missing:
            raise ValueError("RAG_MODE=azure에 필요한 설정이 없습니다: " + ", ".join(missing))
        for name, endpoint, paths in (
            ("AZURE_OPENAI_ENDPOINT", self.openai_endpoint, ("", "/openai/v1")),
            ("AZURE_SEARCH_ENDPOINT", self.search_endpoint, ("",)),
        ):
            url = urlsplit(endpoint)
            if (url.scheme != "https" or not url.hostname or url.username or url.password
                    or url.query or url.fragment or url.path.rstrip("/") not in paths):
                raise ValueError(f"{name}의 HTTPS 리소스 주소 형식을 확인해 주세요.")

    @property
    def openai_base(self) -> str:
        # v1 API: 날짜형 api-version 없이 /openai/v1/... 로 호출합니다.
        return self.openai_endpoint.rstrip("/").removesuffix("/openai/v1") + "/openai/v1"
