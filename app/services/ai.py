"""1번(이미지 분류)·2번(RAG 챗봇) 호출부. USE_MOCK=true면 외부 호출이 전혀 없다."""
import httpx

from .. import config
from ..errors import ApiError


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
    candidates = sorted(candidates, key=lambda c: c["confidence"], reverse=True)
    top = candidates[0] if candidates else None
    confident = bool(top) and top["confidence"] >= config.CONFIDENCE_THRESHOLD
    return {
        "predicted_flower_id": top["flower_id"] if confident else None,
        "confidence": top["confidence"] if top else 0.0,
        "candidates": candidates,
    }


def chat(message: str, flower_ids: list[str]) -> dict:
    if config.USE_MOCK:
        return {
            "answer": "(테스트 응답) 줄기 끝을 사선으로 자르고, 물은 매일 갈아주세요.",
            "resolved_flower_ids": flower_ids,
            "sources": ["mock"],
            "needs_clarification": False,
        }
    data = _post(f"{config.CHAT_API_URL}/api/chat" if config.CHAT_API_URL else "",
                 {"message": message, "flower_ids": flower_ids})
    if "answer" not in data:
        raise _unavailable()
    return {
        "answer": data["answer"],
        "resolved_flower_ids": data.get("resolved_flower_ids", []),
        "sources": data.get("sources", []),
        "needs_clarification": data.get("needs_clarification", False),
    }
