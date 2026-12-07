"""Azure OpenAI(v1) · Azure AI Search REST 호출. SDK 없이 httpx만 사용합니다."""
from __future__ import annotations

import httpx
import math
import asyncio

from .config import Settings
from .budget import remaining
from .answer_format import RESPONSE_FORMAT, render_answer

SEARCH_API_VERSION = "2024-07-01"


class RagUnavailable(RuntimeError):
    """AI 호출 실패. 시간 초과는 504 AI_TIMEOUT, 나머지는 503 AI_UNAVAILABLE."""

    def __init__(self, code: str, message: str, *, usage: dict | None = None,
                 raw_answer: str | None = None):
        self.code = code
        self.usage = usage or {}
        self.raw_answer = raw_answer
        self.chunk_ids: list[str] = []
        super().__init__(message)


async def _post_async(url: str, headers: dict, body: dict, timeout: float) -> httpx.Response:
    # No retries. Both the per-call cap and request's remaining budget cover all I/O,
    # including a slowly streaming body. Cancellation closes the active connection.
    async with asyncio.timeout(timeout):
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=False) as client:
            return await client.post(url, headers=headers, json=body)


def _post(url: str, headers: dict, body: dict, timeout: float, what: str) -> dict:
    try:
        response = asyncio.run(_post_async(url, headers, body, remaining(timeout)))
        remaining(timeout)
    except (TimeoutError, httpx.TimeoutException):
        raise RagUnavailable("TIMEOUT", f"{what} 응답 시간이 초과됐어요.") from None
    except httpx.RequestError:
        raise RagUnavailable("UNREACHABLE", f"{what}에 연결할 수 없어요.") from None
    if response.status_code in (401, 403):
        raise RagUnavailable("AUTH", f"{what} 키 또는 권한을 확인해 주세요.")
    if response.status_code == 429:
        raise RagUnavailable("RATE_LIMIT", f"{what} 사용 한도에 걸렸어요. 잠시 후 다시 시도해 주세요.")
    if response.status_code >= 300:
        raise RagUnavailable("HTTP_ERROR", f"{what} 요청 실패 ({response.status_code})")
    return response.json() if response.content else {}


# ---------- Azure OpenAI ----------

def embed(texts: list[str], settings: Settings) -> list[list[float]]:
    vectors: list[list[float]] = []
    for start in range(0, len(texts), 64):
        batch = texts[start:start + 64]
        data = _post(
            f"{settings.openai_base}/embeddings",
            {"api-key": settings.openai_api_key},
            {"model": settings.embedding_deployment, "input": batch,
             "dimensions": settings.embedding_dimensions, "encoding_format": "float"},
            settings.timeout_seconds, "임베딩",
        )
        try:
            items = sorted(data["data"], key=lambda d: d["index"])
            if [item["index"] for item in items] != list(range(len(batch))):
                raise ValueError
            received = [item["embedding"] for item in items]
            validate_vectors(received, len(batch), settings.embedding_dimensions)
        except (KeyError, TypeError, ValueError):
            raise RagUnavailable("BAD_EMBEDDING", "임베딩 개수·차원·값이 설정과 맞지 않습니다.") from None
        vectors += received
    return vectors


def validate_vectors(vectors: list[list[float]], count: int, dimensions: int) -> None:
    if len(vectors) != count or any(
        len(v) != dimensions or any(isinstance(x, bool) or not isinstance(x, (int, float))
                                    or not math.isfinite(x) for x in v)
        for v in vectors
    ):
        raise ValueError("임베딩 개수·차원·값이 설정과 맞지 않습니다.")


def chat(messages: list[dict], settings: Settings, *, deployment: str | None = None) -> tuple[str, dict]:
    """(답변, 사용 토큰) 반환. 사용 토큰은 모델 비교 평가에 씁니다."""
    data = _post(
        f"{settings.openai_base}/chat/completions",
        {"api-key": settings.openai_api_key},
        {"model": deployment or settings.chat_deployment, "messages": messages,
         "temperature": 0.2, "max_tokens": settings.max_answer_tokens,
         "response_format": RESPONSE_FORMAT},
        settings.timeout_seconds, "GPT",
    )
    usage = data.get("usage", {}) if isinstance(data, dict) else {}
    try:
        choice = data["choices"][0]
        message = choice["message"]
        if not isinstance(choice, dict) or not isinstance(message, dict):
            raise TypeError
    except (KeyError, IndexError, TypeError):
        raise RagUnavailable("BAD_RESPONSE", "GPT 응답 형식이 예상과 달라요.",
                             usage=usage) from None
    if choice.get("finish_reason") == "length":
        raise RagUnavailable("INCOMPLETE_RESPONSE", "모델 응답이 완료되기 전에 길이 제한에 도달했어요.", usage=usage)
    if message.get("refusal") or choice.get("finish_reason") == "content_filter":
        raise RagUnavailable("MODEL_REFUSAL", "모델이 답변 생성을 거절했어요.", usage=usage)
    if choice.get("finish_reason") != "stop":
        raise RagUnavailable("BAD_RESPONSE", "모델 응답이 정상 완료되지 않았어요.", usage=usage)
    content = message.get("content")
    if not isinstance(content, str):
        raise RagUnavailable("BAD_RESPONSE", "모델의 구조화 응답을 읽을 수 없어요.", usage=usage)
    content = content.strip()
    if not content:
        raise RagUnavailable("EMPTY", "GPT가 빈 답변을 돌려줬어요.",
                             usage=usage, raw_answer=content)
    try:
        rendered = render_answer(content)
    except (ValueError, TypeError, RecursionError):
        # No plain-text fallback or second GPT call: malformed structure is a failure.
        raise RagUnavailable("STRUCTURED_OUTPUT_ERROR", "모델의 답변 구조를 검증하지 못했어요.",
                             usage=usage) from None
    return rendered, usage


# ---------- Azure AI Search ----------

def _search_url(settings: Settings, path: str) -> str:
    return f"{settings.search_endpoint}/{path}?api-version={SEARCH_API_VERSION}"


def search(settings: Settings, *, text: str, vector: list[float] | None,
           filter_expr: str | None, top: int) -> list[dict]:
    body: dict = {
        "search": text, "queryType": "simple", "searchMode": "any", "top": top,
        "select": "id,doc_id,doc_type,flower_id,doc_title,section,content,sources_json",
    }
    if vector is not None:
        body["vectorQueries"] = [{"kind": "vector", "vector": vector,
                                  "fields": "content_vector", "k": max(top * 2, 10)}]
    if filter_expr:
        body["filter"] = filter_expr
    data = _post(_search_url(settings, f"indexes('{settings.search_index}')/docs/search.post.search"),
                 {"api-key": settings.search_api_key}, body, settings.timeout_seconds, "Azure AI Search")
    return data.get("value", [])


def index_definition(settings: Settings) -> dict:
    searchable_ko = {"type": "Edm.String", "searchable": True, "analyzer": settings.search_analyzer}
    return {
        "name": settings.search_index,
        "fields": [
            {"name": "id", "type": "Edm.String", "key": True, "filterable": True},
            {"name": "doc_id", "type": "Edm.String", "filterable": True},
            {"name": "doc_type", "type": "Edm.String", "filterable": True, "facetable": True},
            {"name": "flower_id", "type": "Edm.String", "filterable": True, "facetable": True},
            {"name": "doc_title", **searchable_ko},
            {"name": "section", **searchable_ko},
            {"name": "content", **searchable_ko},
            {"name": "sources_json", "type": "Edm.String", "searchable": False},
            {"name": "content_vector", "type": "Collection(Edm.Single)", "searchable": True,
             "retrievable": False, "dimensions": settings.embedding_dimensions,
             "vectorSearchProfile": "default-profile"},
        ],
        "vectorSearch": {
            "algorithms": [{"name": "hnsw", "kind": "hnsw"}],
            "profiles": [{"name": "default-profile", "algorithm": "hnsw"}],
        },
    }


def require_index_target(settings: Settings, confirm_index: str) -> None:
    if settings.search_index != "bloomnote-rag" or confirm_index != settings.search_index:
        raise ValueError("이 프로젝트의 쓰기 대상은 bloomnote-rag만 허용합니다. 대상 이름을 명시적으로 확인해 주세요.")


def recreate_index(settings: Settings, *, confirm_index: str) -> None:
    require_index_target(settings, confirm_index)
    if not settings.search_admin_api_key:
        raise ValueError("인덱스 생성에는 AZURE_SEARCH_ADMIN_API_KEY가 필요합니다.")
    headers = {"api-key": settings.search_admin_api_key}
    url = _search_url(settings, f"indexes('{settings.search_index}')")
    with httpx.Client(timeout=60) as client:
        response = client.delete(url, headers=headers)
        if response.status_code not in (204, 404):
            raise RagUnavailable("HTTP_ERROR", f"인덱스 삭제 실패 ({response.status_code})")
        response = client.put(url, headers=headers, json=index_definition(settings))
        if response.status_code >= 300:
            raise RagUnavailable("HTTP_ERROR", f"인덱스 생성 실패 ({response.status_code})")


def upload(settings: Settings, documents: list[dict]) -> None:
    require_index_target(settings, settings.search_index)
    if not settings.search_admin_api_key:
        raise ValueError("업로드에는 AZURE_SEARCH_ADMIN_API_KEY가 필요합니다.")
    for start in range(0, len(documents), 100):
        batch = [{"@search.action": "mergeOrUpload", **d} for d in documents[start:start + 100]]
        data = _post(_search_url(settings, f"indexes('{settings.search_index}')/docs/search.index"),
                     {"api-key": settings.search_admin_api_key}, {"value": batch}, 60, "Azure AI Search 업로드")
        results = data.get("value", [])
        if (len(results) != len(batch) or any(r.get("status") is not True for r in results)
                or {r.get("key") for r in results} != {d["id"] for d in batch}):
            raise RagUnavailable("UPLOAD_FAILED", "업로드 응답의 성공 개수·문서 ID를 확인할 수 없습니다.")
