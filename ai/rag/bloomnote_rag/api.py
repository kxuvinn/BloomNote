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


class SourceResponse(BaseModel):
    model_config = ConfigDict(strict=True)
    title: str = Field(min_length=1)
    publisher: str = ""
    url: str = Field(min_length=1)


class _RagResponse(BaseModel):
    model_config = ConfigDict(strict=True)
    answer: str = Field(min_length=1)
    resolved_flower_ids: list[str]
    sources: list[SourceResponse]
    needs_clarification: bool


class BackendChatResponse(_RagResponse):
    pass


def to_backend_response(result: dict) -> dict:
    """번호와 배열 순서를 유지한 객체 출처를 반환하고 debug는 노출하지 않는다.

    인용이 없으면 생성 자료 중 최대 3개의 참고 목록이며 문장별 근거 검증을 뜻하지 않는다.
    """
    try:
        result = _RagResponse.model_validate(result)
    except ValidationError:
        raise RagUnavailable("BAD_RESPONSE", "RAG 응답을 기존 API 형식으로 변환할 수 없어요.") from None
    return BackendChatResponse(
        answer=result.answer, resolved_flower_ids=result.resolved_flower_ids,
        sources=result.sources,
        needs_clarification=result.needs_clarification,
    ).model_dump()
