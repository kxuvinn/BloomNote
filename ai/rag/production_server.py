"""Deployment-only ASGI factory. Never loads a dotenv file implicitly."""
from contextlib import asynccontextmanager
import hmac
import os

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import ConfigDict

from bloomnote_rag import RagUnavailable, answer
from bloomnote_rag.api import BackendChatRequest, BackendChatResponse, to_backend_response
from bloomnote_rag.config import Settings
from bloomnote_rag.documents import all_chunks
from bloomnote_rag.http_errors import unavailable_response

AUTH_HEADER = "X-RAG-API-Key"


class ProductionChatRequest(BackendChatRequest):
    # Reject debug (even false), history and unknown options before execution.
    model_config = ConfigDict(extra="forbid")


def create_app() -> FastAPI:
    @asynccontextmanager
    async def lifespan(app):
        key = os.environ.get("RAG_SERVICE_API_KEY", "").strip()
        if not key or not key.isascii() or any(not 33 <= ord(c) <= 126 for c in key):
            raise RuntimeError("RAG_SERVICE_API_KEY must be a nonempty ASCII token")
        settings = Settings.from_env()
        if settings.mode != "azure":
            raise RuntimeError("Deployment requires RAG_MODE=azure")
        settings.require_azure()
        if not all_chunks():
            raise RuntimeError("Deployment requires packaged knowledge documents")
        app.state.service_key = key.encode("ascii")
        app.state.rag_settings = settings
        try:
            yield
        finally:
            del app.state.service_key
            del app.state.rag_settings

    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None,
                  debug=False, redirect_slashes=False, lifespan=lifespan)

    @app.middleware("http")
    async def authenticate(request: Request, call_next):
        # Authenticate before body parsing/validation. Never echo the header.
        if request.url.path == "/api/chat":
            keys = request.headers.getlist(AUTH_HEADER)
            if len(keys) != 1 or not hmac.compare_digest(
                    keys[0].encode("utf-8"), request.app.state.service_key):
                return JSONResponse(status_code=401, content={
                    "error_code": "UNAUTHORIZED", "message": "서비스 인증이 필요합니다."})
        return await call_next(request)

    @app.exception_handler(RequestValidationError)
    async def invalid_request(request, exc):
        # FastAPI's default details echo rejected input (including debug/context).
        return JSONResponse(status_code=422, content={
            "error_code": "INVALID_REQUEST", "message": "요청 형식을 확인해 주세요. debug 및 개발 옵션은 지원하지 않습니다."})

    @app.get("/health")
    def health():
        return {"status": "ok"}

    @app.post("/api/chat", response_model=BackendChatResponse)
    def chat(body: ProductionChatRequest, request: Request):
        try:
            result = answer(body.message, body.flower_ids, received_date=body.received_date,
                            bouquet_title=body.bouquet_title, debug=False,
                            settings=request.app.state.rag_settings)
            return to_backend_response(result)
        except RagUnavailable as exc:
            return unavailable_response(exc)
        except Exception:
            # Do not log/return exception text, request data or model content.
            return JSONResponse(status_code=503, content={
                "error_code": "AI_UNAVAILABLE", "message": "AI 답변을 가져오지 못했어요. 잠시 후 다시 시도해 주세요."})

    return app
