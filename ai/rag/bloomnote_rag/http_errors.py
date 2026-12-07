"""Safe HTTP errors shared by development and deployment entry points."""
from fastapi.responses import JSONResponse

from .azure import RagUnavailable


def unavailable_response(exc: RagUnavailable) -> JSONResponse:
    if exc.code == "TIMEOUT":
        return JSONResponse(status_code=504, content={
            "error_code": "AI_TIMEOUT", "message": "AI 응답 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요."})
    return JSONResponse(status_code=503, content={
        "error_code": "AI_UNAVAILABLE", "message": "AI 답변을 가져오지 못했어요. 잠시 후 다시 시도해 주세요."})
