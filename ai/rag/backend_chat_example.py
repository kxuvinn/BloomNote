"""백엔드(FastAPI)의 POST /chat에 붙이는 예시. 이름은 백엔드 코드에 맞게 바꾸세요.

- `def`(async 아님)로 두면 FastAPI가 스레드풀에서 돌려서, AI 호출 중에도 다른 요청이 막히지 않습니다.
- 요청·응답 형식은 API 명세 H1과 같습니다. sources만 [{title, url}] 객체 배열로 바뀝니다 (명세 🔧 항목).
"""
from fastapi import APIRouter, Depends, Header
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from bloomnote_rag import RagUnavailable, answer

router = APIRouter()


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1000)
    record_id: str | None = None
    flower_ids: list[str] = Field(default_factory=list)


@router.post("/chat")
def chat(body: ChatRequest, x_user_id: str = Header(...), db=Depends(lambda: None)):  # db 의존성은 백엔드 것 사용
    flower_ids, received_date, title, history = body.flower_ids, None, None, []

    if body.record_id:
        record = get_record(db, body.record_id, x_user_id)        # 없으면 404, 남의 것이면 403 (기존 R3와 같게)
        flower_ids = [f.flower_id for f in record.flowers]
        received_date = record.received_date                        # date 또는 'YYYY-MM-DD'
        title = record.title
        history = recent_chat_turns(db, x_user_id, body.record_id)  # [{"role": "user"/"assistant", "content": ...}] 최근 2턴

    try:
        result = answer(body.message, flower_ids,
                        received_date=received_date, bouquet_title=title, history=history)
    except RagUnavailable as exc:
        return JSONResponse(status_code=503, content={
            "error_code": "AI_UNAVAILABLE", "message": "AI 답변을 가져오지 못했어요. 잠시 후 다시 시도해 주세요."})

    save_chat_history(db, x_user_id, body.record_id, body.message, result["answer"], result["sources"])
    return result


# ↓ 백엔드에 이미 있는 함수/쿼리로 바꾸세요 (예시용 자리 표시)
def get_record(db, record_id, user_id): ...
def recent_chat_turns(db, user_id, record_id, limit=4): return []
def save_chat_history(db, user_id, record_id, question, answer_text, sources): ...
