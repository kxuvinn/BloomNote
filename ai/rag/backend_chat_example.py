"""RAG 쪽 main 호환 변환 예시. 메인 백엔드의 라우터가 아닙니다.

기존 main: app.routers.ai → app.services.ai → CHAT_API_URL + /api/chat.
이 예시는 해당 HTTP 경계와 같은 입출력을 로컬 함수로 보여 줍니다.
DB 의존성·record_id 조회·대화 저장·새 API 라우터는 만들지 않습니다.
실제 main은 소유권을 확인한 기록의 날짜·제목도 전달합니다. history는 아직 연동하지 않습니다.
"""
from bloomnote_rag import answer
from datetime import date
from bloomnote_rag.api import BackendChatRequest, to_backend_response
from bloomnote_rag.config import Settings


def chat_example(message: str, flower_ids: list[str] | None = None,
                 *, received_date: date | str | None = None, bouquet_title: str | None = None,
                 settings: Settings | None = None) -> dict:
    """현재 main과 동일한 최소 입력 → 문자열 출처 응답. 실제 호출 조건은 settings에 따름."""
    body = BackendChatRequest(message=message, flower_ids=flower_ids or [],
                              received_date=received_date, bouquet_title=bouquet_title)
    return to_backend_response(answer(body.message, body.flower_ids, received_date=body.received_date,
                                      bouquet_title=body.bouquet_title, settings=settings))
