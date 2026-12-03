"""브라우저에서 /chat을 눌러 보는 테스트용 서버 (RAG 혼자 확인할 때만 사용).

    pip install fastapi uvicorn
    python -m uvicorn dev_server:app --port 8001
    → 브라우저에서 http://127.0.0.1:8001/docs 열기 → POST /chat → Try it out

실제 앱이 쓰는 /chat은 백엔드 서버에 있습니다. 백엔드는 record_id로 꽃 구성·받은 날짜를 DB에서 찾지만,
이 테스트 서버는 DB가 없으므로 flower_ids · received_date를 요청에 직접 넣습니다.
RAG_MODE가 없으면 mock(Azure 호출 없음)으로 동작합니다.
"""
from fastapi import FastAPI
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from bloomnote_rag import RagUnavailable, answer
from bloomnote_rag.config import Settings

app = FastAPI(title="BloomNote RAG 테스트 서버",
              description="RAG만 따로 확인하는 용도. 응답 형식은 백엔드 /chat과 같습니다.")


class Turn(BaseModel):
    role: str = Field(examples=["user"])
    content: str = Field(examples=["장미 꽃말이 뭐야?"])


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1000, examples=["오래 보관하려면 어떻게 해?"])
    flower_ids: list[str] = Field(default_factory=list, examples=[["rose", "tulip"]],
                                  description="꽃다발 구성. AI 관리 탭에서 바로 묻는 질문이면 빈 배열")
    received_date: str | None = Field(default=None, examples=["2026-12-01"],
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
          responses={200: {"model": ChatResponse}, 503: {"description": "AI_UNAVAILABLE"}})
def chat(body: ChatRequest):
    try:
        return answer(body.message, body.flower_ids, received_date=body.received_date,
                      bouquet_title=body.bouquet_title,
                      history=[t.model_dump() for t in body.history], debug=body.debug)
    except RagUnavailable:
        return JSONResponse(status_code=503, content={
            "error_code": "AI_UNAVAILABLE", "message": "AI 답변을 가져오지 못했어요. 잠시 후 다시 시도해 주세요."})
    except ValueError as exc:
        return JSONResponse(status_code=400, content={"error_code": "INVALID_REQUEST", "message": str(exc)})
