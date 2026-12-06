"""브라우저에서 /chat을 눌러 보는 테스트용 서버 (RAG 혼자 확인할 때만 사용).

    pip install fastapi uvicorn
    python -m uvicorn dev_server:app --port 8001
    → 브라우저에서 http://127.0.0.1:8001/docs 열기 → POST /chat → Try it out

실제 앱의 /chat은 메인 백엔드에 있습니다. 백엔드는 소유권 확인 후 꽃 ID·날짜·제목을 전달합니다.
/api/chat은 기존 백엔드 내부 호출 경로·문자열 출처 형식에 맞춘 호환 엔드포인트입니다.
/chat은 RAG 직접 검증용이며 날짜·제목·history와 객체 출처를 유지합니다. DB 접근은 없습니다.
RAG_MODE가 없으면 mock(Azure 호출 없음)으로 동작합니다.
"""
from fastapi import FastAPI
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from bloomnote_rag import RagUnavailable, answer
from bloomnote_rag.config import Settings
from bloomnote_rag.api import BackendChatRequest, BackendChatResponse, ReceivedDate, to_backend_response

app = FastAPI(title="BloomNote RAG 테스트 서버",
              description="RAG 직접 검증 /chat과 기존 main 내부 호출 호환 /api/chat. DB·인증 없음.")


class Turn(BaseModel):
    role: str = Field(examples=["user"])
    content: str = Field(examples=["장미 꽃말이 뭐야?"])


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1000, examples=["오래 보관하려면 어떻게 해?"])
    flower_ids: list[str] = Field(default_factory=list, examples=[["rose", "tulip"]],
                                  description="꽃다발 구성. AI 관리 탭에서 바로 묻는 질문이면 빈 배열")
    received_date: ReceivedDate = Field(default=None, examples=["2026-12-01"],
                                      description="받은 날짜 → 「받은 지 N일째」")
    bouquet_title: str | None = Field(default=None, examples=["졸업 축하 꽃다발"])
    history: list[Turn] = Field(default_factory=list, description="직전 대화 (최근 4개만 사용)")
    debug: bool = Field(default=False, description="true면 검색된 절과 GPT에 보낸 자료도 응답에 포함")


class Source(BaseModel):
    title: str
    url: str


class ChatResponse(BaseModel):
    answer: str
    resolved_flower_ids: list[str]
    sources: list[Source]
    needs_clarification: bool


@app.get("/health")
def health():
    return {"status": "ok", "rag_mode": Settings.from_env().mode}


@app.post("/chat", response_model=None,
          responses={200: {"model": ChatResponse}, 503: {"description": "AI_UNAVAILABLE"},
                     504: {"description": "AI_TIMEOUT"}})
def chat(body: ChatRequest):
    return _chat_reply(body)


@app.post("/api/chat", response_model=BackendChatResponse,
          responses={503: {"description": "AI_UNAVAILABLE"}, 504: {"description": "AI_TIMEOUT"}})
def backend_chat(body: BackendChatRequest):
    # main은 기록 조회를 맡는다. 이 경로에서 record_id로 DB에 접근하지 않는다.
    return _chat_reply(ChatRequest(**body.model_dump()), backend_format=True)


def _chat_reply(body: ChatRequest, *, backend_format: bool = False):
    try:
        result = answer(body.message, body.flower_ids, received_date=body.received_date,
                        bouquet_title=body.bouquet_title,
                        history=[t.model_dump() for t in body.history], debug=body.debug)
        return to_backend_response(result) if backend_format else result
    except RagUnavailable as exc:
        if exc.code == "TIMEOUT":
            return JSONResponse(status_code=504, content={
                "error_code": "AI_TIMEOUT", "message": "AI 응답 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요."})
        return JSONResponse(status_code=503, content={
            "error_code": "AI_UNAVAILABLE", "message": "AI 답변을 가져오지 못했어요. 잠시 후 다시 시도해 주세요."})
    except ValueError as exc:
        return JSONResponse(status_code=400, content={"error_code": "INVALID_REQUEST", "message": str(exc)})
