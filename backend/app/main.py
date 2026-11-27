import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from . import config, errors
from .init_db import init
from .routers import ai, bouquets, flowers, records, shops
from .schemas import ErrorOut, HealthOut


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        init()
    except Exception:
        # DB가 아직 준비되지 않아도 /health로 배포 상태는 확인할 수 있게 한다
        logging.exception("DB 초기화 실패. DATABASE_URL을 확인하세요.")
    yield


app = FastAPI(title="BloomNote API", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=config.CORS_ORIGINS,
                   allow_methods=["*"], allow_headers=["*"])
errors.register(app)

# 에러는 모두 { error_code, message } 이므로 OpenAPI 문서에도 공통으로 표시한다
# 설명 문구를 직접 적는다. 기본 문구는 파이썬 버전마다 달라서(예: 413) openapi.json이 PC마다 바뀌기 때문
ERROR_RESPONSES = {
    code: {"model": ErrorOut, "description": description}
    for code, description in (
        (400, "잘못된 요청"),
        (403, "권한 없음"),
        (404, "찾을 수 없음"),
        (409, "상태 충돌"),
        (413, "파일이 너무 큼"),
        (503, "AI 응답 실패"),
    )
}

for module in (shops, flowers, bouquets, records, ai):
    app.include_router(module.router, responses=ERROR_RESPONSES)

Path(config.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=config.UPLOAD_DIR), name="uploads")


@app.get("/health", tags=["상태"], response_model=HealthOut)
def health():
    return {"status": "ok", "use_mock": config.USE_MOCK}
