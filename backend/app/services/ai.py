"""1번(이미지 분류)·2번(RAG 챗봇) 호출부. USE_MOCK=true면 외부 호출이 전혀 없다."""
import asyncio
from datetime import date

import httpx
from pydantic import ValidationError

from .. import config
from ..errors import ApiError
from ..schemas import ChatOut
from . import vision


def _unavailable() -> ApiError:
    return ApiError(503, "AI_UNAVAILABLE", "AI 서비스에 연결할 수 없습니다. 잠시 후 다시 시도해주세요.")


def _post(url: str, payload: dict) -> dict:
    if not url:
        raise _unavailable()
    try:
        response = httpx.post(url, json=payload, timeout=config.AI_TIMEOUT_SECONDS)
        response.raise_for_status()
        return response.json()
    except (httpx.HTTPError, ValueError):
        raise _unavailable()


def predict(image_url: str) -> dict:
    if config.USE_MOCK:
        candidates = [
            {"flower_id": "rose", "confidence": 0.92},
            {"flower_id": "tulip", "confidence": 0.41},
        ]
    else:
        # 1번 팀원 포맷이 확정되면 여기만 고치면 된다
        candidates = _post(config.VISION_API_URL, {"image_url": image_url}).get("candidates", [])
    return summarize(candidates)


def predict_upload(data: bytes, known_ids: set[str]) -> dict:
    if not vision.model_available():
        if config.USE_MOCK:
            return predict("")
        raise _unavailable()
    result = vision.classify(data)
    # DB에 있는 꽃만 돌려준다. 확률은 모델 값 그대로 둔다 (다시 나누면 확신이 부풀려진다).
    # 몇 송이를 "있다"고 볼지는 모델이 정한다(꽃별 기준값). 여기서 0.6으로 다시 거르지 않는다.
    detected = [f for f in result["flowers"] if f in known_ids]
    candidates = [c for c in result["ranked"] if c["flower_id"] in known_ids][:max(3, len(detected))]
    # 가장 확실한 꽃이 DB에 없는 꽃이면 predicted_flower_id는 비운다 (DB에 있는 다른 꽃으로 대신하지 않는다)
    best = result["flowers"][0] if result["flowers"] else None
    return {
        "predicted_flower_id": best if best in known_ids else None,
        "predicted_flower_ids": detected,
        "confidence": candidates[0]["confidence"] if candidates else 0.0,
        "candidates": candidates,
    }


def summarize(candidates: list[dict]) -> dict:
    candidates = sorted(candidates, key=lambda c: c["confidence"], reverse=True)
    top = candidates[0] if candidates else None
    confident = bool(top) and top["confidence"] >= config.CONFIDENCE_THRESHOLD
    return {
        "predicted_flower_id": top["flower_id"] if confident else None,
        "predicted_flower_ids": [top["flower_id"]] if confident else [],
        "confidence": top["confidence"] if top else 0.0,
        "candidates": candidates,
    }


def _chat_timeout() -> ApiError:
    return ApiError(504, "AI_TIMEOUT", "AI 응답 시간이 초과되었습니다. 잠시 후 다시 시도해주세요.")


async def _chat_post(url: str, payload: dict) -> dict:
    # Bound the whole exchange, including body reads; cancellation closes HTTP I/O.
    try:
        config.validate_chat_settings(url, config.RAG_SERVICE_API_KEY)
        options = {"json": payload}
        if config.RAG_SERVICE_API_KEY:
            options["headers"] = {"X-RAG-API-Key": config.RAG_SERVICE_API_KEY}
        async with asyncio.timeout(config.CHAT_TIMEOUT_SECONDS):
            async with httpx.AsyncClient(timeout=config.CHAT_TIMEOUT_SECONDS, follow_redirects=False) as client:
                response = await client.post(url, **options)
                if response.status_code == 504:
                    raise _chat_timeout()
                response.raise_for_status()
                return response.json()
    except (TimeoutError, httpx.TimeoutException):
        raise _chat_timeout() from None
    except (httpx.HTTPError, ValueError):
        raise _unavailable() from None


def chat(message: str, flower_ids: list[str], *, received_date: date | None = None,
         bouquet_title: str | None = None) -> dict:
    if config.USE_MOCK:
        return {
            "answer": "(테스트 응답) 줄기 끝을 사선으로 자르고, 물은 매일 갈아주세요.",
            "resolved_flower_ids": flower_ids,
            "sources": ["mock"],
            "needs_clarification": False,
        }
    if not config.CHAT_API_URL:
        raise _unavailable()
    data = asyncio.run(_chat_post(f"{config.CHAT_API_URL}/api/chat", {
        "message": message, "flower_ids": flower_ids,
        "received_date": received_date.isoformat() if received_date is not None else None,
        "bouquet_title": bouquet_title,
    }))
    if not isinstance(data, dict) or "answer" not in data:
        raise _unavailable()
    result = {
        "answer": data["answer"],
        "resolved_flower_ids": data.get("resolved_flower_ids", []),
        "sources": data.get("sources", []),
        "needs_clarification": data.get("needs_clarification", False),
    }
    try:
        return ChatOut.model_validate(result, strict=True).model_dump()
    except ValidationError:
        raise _unavailable() from None
