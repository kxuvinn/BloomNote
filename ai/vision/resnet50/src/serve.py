"""
꽃 분류 API 테스트 서버 (FastAPI). 팀원이 같은 요청·응답으로 바로 시험해 볼 수 있게 한다.
실제 백엔드에서는 같은 엔드포인트를 백엔드 FastAPI 앱 안에 넣으면 된다 (docs/classify_api.md).

실행
  pip install fastapi "uvicorn[standard]" python-multipart
  BLOOMNOTE_MODEL=runs/crimson_candle_j0cvwqk75h/artifacts/outputs/model.pt uvicorn src.serve:app --port 8000
  # 같은 와이파이의 휴대폰에서 시험하려면 --host 0.0.0.0 추가

시험
  curl -X POST http://localhost:8000/classify -F "file=@rose.jpg"
  브라우저: http://localhost:8000/docs  (사진을 올려 볼 수 있는 화면)
"""
from __future__ import annotations

import io
import os
import sys
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.concurrency import run_in_threadpool
from PIL import Image, UnidentifiedImageError

sys.path.insert(0, str(Path(__file__).resolve().parent))  # predict.py를 같은 폴더에서 찾는다
from predict import FlowerClassifier  # noqa: E402

_HERE = Path(__file__).resolve().parent
# 모델 위치: 환경변수 BLOOMNOTE_MODEL > serve.py 옆의 model.pt (팀원에게 넘긴 폴더) > 학습 결과 폴더
MODEL_PATH = os.environ.get("BLOOMNOTE_MODEL") or (
    str(_HERE / "model.pt") if (_HERE / "model.pt").exists() else "runs/crimson_candle_j0cvwqk75h/artifacts/outputs/model.pt")
MAX_BYTES = 10 * 1024 * 1024  # 10MB

app = FastAPI(title="BloomNote 꽃 분류 API", version="1.0")
clf = FlowerClassifier(MODEL_PATH)  # 서버 시작 시 1번만 불러온다


@app.get("/health")
def health():
    """서버와 모델이 살아 있는지, 어떤 꽃을 구분하는지."""
    return {"status": "ok", "model": Path(MODEL_PATH).name,
            "classes": [{"label": c, "name_ko": k} for c, k in zip(clf.classes, clf.classes_ko)]}


@app.post("/classify")
async def classify(
    file: UploadFile = File(..., description="꽃 사진 (jpg, png, webp 등)"),
    top_k: int = Query(3, ge=1, le=10, description="돌려받을 후보 수"),
    threshold: float = Query(0.6, ge=0.0, le=1.0, description="(단일 분류 모델만) 1등 확률이 이 값 미만이면 needs_review=true. 다중 라벨은 model.pt 안의 꽃별 기준값을 쓴다"),
):
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="빈 파일입니다.")
    if len(data) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="사진이 10MB를 넘습니다.")
    try:
        image = Image.open(io.BytesIO(data))
        image.load()
    except (UnidentifiedImageError, OSError):
        raise HTTPException(status_code=400, detail="사진 파일로 읽을 수 없습니다.")
    # 예측은 CPU를 쓰는 동기 작업이라 스레드에서 돌린다 (async 안에서 바로 부르면 그동안 다른 요청이 모두 멈춤)
    return await run_in_threadpool(clf.predict, image, top_k=top_k, threshold=threshold)
