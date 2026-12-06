"""기존 main 백엔드·앱 계약에 맞추는 RAG 쪽 변환. DB·외부 통신 없음."""
from typing import Annotated
from datetime import date

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, StringConstraints, ValidationError

from .azure import RagUnavailable
from .dates import received_date_value

ReceivedDate = Annotated[date | None, BeforeValidator(received_date_value)]


class BackendChatRequest(BaseModel):
    # backend.app.schemas.ChatIn의 텍스트 규칙과 내부 HTTP 요청을 따른다.
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]
    flower_ids: list[str] = Field(default_factory=list)
    received_date: ReceivedDate = None
    bouquet_title: str | None = None


class BackendChatResponse(BaseModel):
    answer: str
    resolved_flower_ids: list[str]
    sources: list[str]  # 기존 frontend ChatAnswer와 Text 렌더링에 맞춘다.
    needs_clarification: bool


class _Source(BaseModel):
    model_config = ConfigDict(strict=True)
    title: str = Field(min_length=1)
    url: str = Field(min_length=1)


class _RagResponse(BaseModel):
    model_config = ConfigDict(strict=True)
    answer: str = Field(min_length=1)
    resolved_flower_ids: list[str]
    sources: list[_Source]
    needs_clarification: bool


def to_backend_response(result: dict) -> dict:
    """참고 자료를 기존 번호·제목·URL 문자열 형식으로 반환하며 debug는 노출하지 않는다.

    목록 번호는 표시용이며, 본문 번호 사용이나 문장별 근거 검증을 뜻하지 않는다.

    answer() 및 직접 /chat의 객체 출처와 평가 결과 형식은 변경하지 않는다.
    """
    try:
        result = _RagResponse.model_validate(result)
    except ValidationError:
        raise RagUnavailable("BAD_RESPONSE", "RAG 응답을 기존 API 형식으로 변환할 수 없어요.") from None
    return BackendChatResponse(
        answer=result.answer, resolved_flower_ids=result.resolved_flower_ids,
        sources=[f"[{i}] {s.title} | {s.url}" for i, s in enumerate(result.sources, 1)],
        needs_clarification=result.needs_clarification,
    ).model_dump()
